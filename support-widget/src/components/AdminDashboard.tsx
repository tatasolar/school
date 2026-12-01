import { useState, useEffect, useCallback, useRef } from 'react';
import {
  supabase,
  Conversation,
  Message,
  Agent,
  QuickResponse,
  WidgetConfig,
  updateTypingStatus,
} from '../lib/supabase';
import { playNotificationSound } from '../lib/sound';

type StatusFilter = 'all' | 'open' | 'assigned' | 'locked' | 'resolved';

export default function AdminDashboard() {
  const [session, setSession] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [agentName, setAgentName] = useState('');
  const [authError, setAuthError] = useState('');

  // Dashboard state
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [agent, setAgent] = useState<Agent | null>(null);
  const [config, setConfig] = useState<WidgetConfig | null>(null);
  const [quickResponses, setQuickResponses] = useState<QuickResponse[]>([]);
  const [activeTab, setActiveTab] = useState<'chats' | 'settings' | 'responses'>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [visitorTyping, setVisitorTyping] = useState(false);
  const [showQuickResponses, setShowQuickResponses] = useState(false);
  const [stats, setStats] = useState({ total: 0, open: 0, assigned: 0, locked: 0, resolved: 0, messages: 0 });
  const [newResponseTitle, setNewResponseTitle] = useState('');
  const [newResponseContent, setNewResponseContent] = useState('');
  const [editingResponse, setEditingResponse] = useState<QuickResponse | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const playedMessageIds = useRef<Set<string>>(new Set());
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auth
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setAuthLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  // Load agent profile
  useEffect(() => {
    if (!session?.user?.email) return;
    (async () => {
      const { data } = await supabase
        .from('agents')
        .select('*')
        .eq('email', session.user.email)
        .maybeSingle();

      if (data) {
        setAgent(data as Agent);
        await supabase.from('agents').update({ is_online: true }).eq('id', data.id);
      } else {
        const { data: newAgent } = await supabase
          .from('agents')
          .insert({
            email: session.user.email,
            name: session.user.email.split('@')[0],
            is_online: true,
          })
          .select('*')
          .single();
        if (newAgent) setAgent(newAgent as Agent);
      }
    })();
  }, [session?.user?.email]);

  // Load conversations
  const loadConversations = useCallback(async () => {
    const { data } = await supabase
      .from('conversations')
      .select('*')
      .order('updated_at', { ascending: false });
    const convs = (data as Conversation[]) || [];
    setConversations(convs);

    // Compute stats
    setStats({
      total: convs.length,
      open: convs.filter((c) => c.status === 'open').length,
      assigned: convs.filter((c) => c.status === 'assigned').length,
      locked: convs.filter((c) => c.status === 'locked').length,
      resolved: convs.filter((c) => c.status === 'resolved').length,
      messages: convs.reduce((sum, c) => sum + c.message_count, 0),
    });
  }, []);

  useEffect(() => {
    if (!session) return;
    loadConversations();

    const channel = supabase
      .channel('conversations-list')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        () => loadConversations()
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new as Message;
          if (newMsg.sender_type === 'visitor' && !playedMessageIds.current.has(newMsg.id)) {
            playedMessageIds.current.add(newMsg.id);
            playNotificationSound();
          }
          loadConversations();
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [session, loadConversations]);

  // Load messages for selected conversation
  useEffect(() => {
    if (!selectedConv) return;
    setVisitorTyping(false);
    (async () => {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', selectedConv.id)
        .order('created_at', { ascending: true });
      setMessages((data as Message[]) || []);
      (data as Message[] || []).forEach((m) => playedMessageIds.current.add(m.id));
    })();

    const channel = supabase
      .channel(`admin-messages-${selectedConv.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${selectedConv.id}` },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          if (newMsg.sender_type === 'visitor' && !playedMessageIds.current.has(newMsg.id)) {
            playedMessageIds.current.add(newMsg.id);
            playNotificationSound();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversations', filter: `id=eq.${selectedConv.id}` },
        (payload) => {
          const updated = payload.new as Conversation;
          setSelectedConv(updated);
          setVisitorTyping(updated.visitor_typing);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [selectedConv?.id]);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, visitorTyping]);

  // Load widget config + quick responses
  useEffect(() => {
    if (!session) return;
    (async () => {
      const { data: cfg } = await supabase.from('widget_configs').select('*').limit(1).maybeSingle();
      if (cfg) setConfig(cfg as WidgetConfig);

      const { data: qr } = await supabase.from('quick_responses').select('*').order('title');
      setQuickResponses((qr as QuickResponse[]) || []);
    })();
  }, [session]);

  const handleAuth = async () => {
    setAuthError('');
    setAuthLoading(true);

    if (isSignUp) {
      if (!agentName.trim()) {
        setAuthError('Please enter your name');
        setAuthLoading(false);
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: password,
      });
      if (error) {
        setAuthError(error.message);
        setAuthLoading(false);
        return;
      }
      if (data.user) {
        await supabase.from('agents').insert({
          email: email.trim(),
          name: agentName.trim(),
          is_online: true,
        });
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password,
      });
      if (error) {
        setAuthError(error.message);
      }
    }
    setAuthLoading(false);
  };

  const handleSignOut = async () => {
    if (agent) {
      await supabase.from('agents').update({ is_online: false }).eq('id', agent.id);
    }
    await supabase.auth.signOut();
    setAgent(null);
    setSelectedConv(null);
  };

  // Agent typing handler
  const handleAgentTyping = (value: string) => {
    setInput(value);
    if (!selectedConv) return;

    if (!typingTimeoutRef.current) {
      updateTypingStatus(selectedConv.id, 'agent', true);
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      updateTypingStatus(selectedConv.id, 'agent', false);
      typingTimeoutRef.current = null;
    }, 2000);
  };

  const handleSend = async () => {
    if (!input.trim() || !selectedConv || !agent) return;

    const msg = input.trim();
    setInput('');
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    updateTypingStatus(selectedConv.id, 'agent', false);

    await supabase.from('messages').insert({
      conversation_id: selectedConv.id,
      sender_type: 'agent',
      sender_name: agent.name,
      content: msg,
    });

    await supabase.from('conversations').update({
      message_count: selectedConv.message_count + 1,
      assigned_agent_id: agent.id,
      status: selectedConv.status === 'open' ? 'assigned' : selectedConv.status,
      updated_at: new Date().toISOString(),
    }).eq('id', selectedConv.id);
  };

  const handleQuickResponse = async (qr: QuickResponse) => {
    if (!selectedConv || !agent) return;
    setShowQuickResponses(false);

    await supabase.from('messages').insert({
      conversation_id: selectedConv.id,
      sender_type: 'agent',
      sender_name: agent.name,
      content: qr.content,
    });

    await supabase.from('conversations').update({
      message_count: selectedConv.message_count + 1,
      assigned_agent_id: agent.id,
      status: selectedConv.status === 'open' ? 'assigned' : selectedConv.status,
      updated_at: new Date().toISOString(),
    }).eq('id', selectedConv.id);
  };

  const handleResolve = async () => {
    if (!selectedConv) return;
    await supabase.from('conversations').update({
      status: 'resolved',
      updated_at: new Date().toISOString(),
    }).eq('id', selectedConv.id);
  };

  const handleUnlock = async () => {
    if (!selectedConv) return;
    await supabase.from('conversations').update({
      is_locked: false,
      status: 'open',
      payment_prompt_shown: false,
      message_count: 0,
      updated_at: new Date().toISOString(),
    }).eq('id', selectedConv.id);
  };

  const updateConfig = async (field: string, value: string | boolean) => {
    if (!config) return;
    const { data } = await supabase
      .from('widget_configs')
      .update({ [field]: value })
      .eq('id', config.id)
      .select('*')
      .single();
    if (data) setConfig(data as WidgetConfig);
  };

  // Quick response CRUD
  const handleSaveResponse = async () => {
    if (!newResponseTitle.trim() || !newResponseContent.trim()) return;

    if (editingResponse) {
      const { data } = await supabase
        .from('quick_responses')
        .update({ title: newResponseTitle, content: newResponseContent })
        .eq('id', editingResponse.id)
        .select('*')
        .single();
      if (data) {
        setQuickResponses((prev) => prev.map((r) => (r.id === data.id ? data : r)));
      }
    } else {
      const { data } = await supabase
        .from('quick_responses')
        .insert({ title: newResponseTitle, content: newResponseContent })
        .select('*')
        .single();
      if (data) setQuickResponses((prev) => [...prev, data as QuickResponse]);
    }

    setNewResponseTitle('');
    setNewResponseContent('');
    setEditingResponse(null);
  };

  const handleEditResponse = (qr: QuickResponse) => {
    setEditingResponse(qr);
    setNewResponseTitle(qr.title);
    setNewResponseContent(qr.content);
  };

  const handleDeleteResponse = async (id: string) => {
    await supabase.from('quick_responses').delete().eq('id', id);
    setQuickResponses((prev) => prev.filter((r) => r.id !== id));
  };

  // Filter conversations
  const filteredConversations = conversations.filter((c) => {
    const matchesSearch =
      !searchQuery ||
      c.visitor_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.ticket_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.visitor_email?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-yellow-50 flex items-center justify-center">
        <div className="text-green-600 font-semibold animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-yellow-50 to-green-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-green-500 to-yellow-400 flex items-center justify-center mx-auto mb-4 shadow-lg">
              <svg className="w-9 h-9 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-800">Agent Support Admin</h1>
            <p className="text-gray-500 mt-1">Agent login to manage live chats</p>
          </div>

          <div className="bg-white rounded-2xl shadow-xl p-6 border border-green-100">
            <div className="space-y-4">
              {isSignUp && (
                <input
                  type="text"
                  placeholder="Your name"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all"
                />
              )}
              <input
                type="email"
                placeholder="Agent email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all"
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleAuth(); }}
                className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all"
              />
              {authError && (
                <div className="text-red-500 text-sm bg-red-50 rounded-lg px-4 py-2">{authError}</div>
              )}
              <button
                onClick={handleAuth}
                disabled={authLoading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-green-500 to-yellow-400 text-white font-semibold shadow-md hover:shadow-lg transition-all disabled:opacity-50"
              >
                {authLoading ? 'Please wait...' : isSignUp ? 'Create Agent Account' : 'Sign In'}
              </button>
              <div className="text-center">
                <button
                  onClick={() => { setIsSignUp(!isSignUp); setAuthError(''); }}
                  className="text-sm text-green-600 hover:text-green-700 font-medium"
                >
                  {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
                </button>
              </div>
            </div>
          </div>

          <div className="text-center mt-4">
            <a href="#" className="text-sm text-gray-400 hover:text-gray-600">← Back to site</a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      {/* Top Bar */}
      <header className="bg-gradient-to-r from-green-500 to-yellow-400 px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <h1 className="text-white font-bold text-lg">Agent Support Dashboard</h1>
        </div>
        <div className="flex items-center gap-4">
          {agent && (
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-300 animate-pulse"></span>
              <span className="text-white text-sm font-medium">{agent.name}</span>
            </div>
          )}
          <button
            onClick={handleSignOut}
            className="text-white/80 hover:text-white text-sm font-medium transition-colors"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* Stats Bar */}
      <div className="bg-white border-b border-gray-200 px-6 py-3 flex gap-6 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
            <svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 20l1.3-3.9C3.5 14.9 3 13.5 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-gray-800">{stats.total}</div>
            <div className="text-[10px] text-gray-400 uppercase">Total</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
            <span className="w-2 h-2 rounded-full bg-green-500"></span>
          </div>
          <div>
            <div className="text-lg font-bold text-green-600">{stats.open}</div>
            <div className="text-[10px] text-gray-400 uppercase">Open</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-yellow-100 flex items-center justify-center">
            <span className="w-2 h-2 rounded-full bg-yellow-500"></span>
          </div>
          <div>
            <div className="text-lg font-bold text-yellow-600">{stats.assigned}</div>
            <div className="text-[10px] text-gray-400 uppercase">Assigned</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center">
            <svg className="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-red-600">{stats.locked}</div>
            <div className="text-[10px] text-gray-400 uppercase">Locked</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-gray-600">{stats.resolved}</div>
            <div className="text-[10px] text-gray-400 uppercase">Resolved</div>
          </div>
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
            <svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-bold text-gray-800">{stats.messages}</div>
            <div className="text-[10px] text-gray-400 uppercase">Messages</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-200 px-6 flex gap-1 shrink-0">
        <button
          onClick={() => setActiveTab('chats')}
          className={`px-4 py-3 font-medium text-sm border-b-2 transition-all ${
            activeTab === 'chats' ? 'border-green-500 text-green-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Live Chats
        </button>
        <button
          onClick={() => setActiveTab('responses')}
          className={`px-4 py-3 font-medium text-sm border-b-2 transition-all ${
            activeTab === 'responses' ? 'border-green-500 text-green-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Quick Responses
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-3 font-medium text-sm border-b-2 transition-all ${
            activeTab === 'settings' ? 'border-green-500 text-green-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Widget Settings
        </button>
      </div>

      {activeTab === 'chats' && (
        <div className="flex-1 flex overflow-hidden">
          {/* Conversations List */}
          <div className="w-80 border-r border-gray-200 bg-white overflow-y-auto shrink-0 flex flex-col">
            <div className="p-4 border-b border-gray-100 space-y-3">
              <h2 className="font-bold text-gray-800">Conversations</h2>
              <input
                type="text"
                placeholder="Search by name, email, or ticket..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:border-green-400 focus:ring-1 focus:ring-green-200 outline-none text-sm"
              />
              <div className="flex gap-1 flex-wrap">
                {(['all', 'open', 'assigned', 'locked', 'resolved'] as StatusFilter[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setStatusFilter(f)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                      statusFilter === f
                        ? 'bg-green-500 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="divide-y divide-gray-50 flex-1 overflow-y-auto">
              {filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-sm">
                  {conversations.length === 0
                    ? 'No conversations yet. They will appear here when visitors start chatting.'
                    : 'No conversations match your filters.'}
                </div>
              ) : (
                filteredConversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => setSelectedConv(conv)}
                    className={`w-full text-left p-4 hover:bg-green-50 transition-colors ${
                      selectedConv?.id === conv.id ? 'bg-green-50 border-l-4 border-green-500' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-gray-800 text-sm truncate">
                        {conv.visitor_name || 'Anonymous'}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                        conv.status === 'open' ? 'bg-green-100 text-green-700' :
                        conv.status === 'assigned' ? 'bg-yellow-100 text-yellow-700' :
                        conv.status === 'locked' ? 'bg-red-100 text-red-700' :
                        'bg-gray-100 text-gray-600'
                      }`}>
                        {conv.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-400">{conv.ticket_id}</span>
                      <span className="text-xs text-gray-400">{conv.message_count} msgs</span>
                    </div>
                    <div className="text-xs text-gray-400 mt-1">
                      {new Date(conv.updated_at).toLocaleString()}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Chat Panel */}
          <div className="flex-1 flex flex-col bg-gray-50">
            {selectedConv ? (
              <>
                <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between shrink-0">
                  <div>
                    <h3 className="font-bold text-gray-800">
                      {selectedConv.visitor_name || 'Anonymous'}
                    </h3>
                    <div className="text-xs text-gray-400 flex gap-3">
                      <span>{selectedConv.ticket_id}</span>
                      {selectedConv.visitor_email && <span>{selectedConv.visitor_email}</span>}
                      {selectedConv.visitor_phone && <span>{selectedConv.visitor_phone}</span>}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {selectedConv.is_locked && (
                      <button
                        onClick={handleUnlock}
                        className="px-3 py-1.5 rounded-lg bg-green-100 text-green-700 text-sm font-medium hover:bg-green-200 transition-all"
                      >
                        Unlock Chat
                      </button>
                    )}
                    <button
                      onClick={handleResolve}
                      className="px-3 py-1.5 rounded-lg bg-yellow-100 text-yellow-700 text-sm font-medium hover:bg-yellow-200 transition-all"
                    >
                      Resolve
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.sender_type === 'agent' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[70%] px-4 py-2.5 rounded-2xl text-sm ${
                          msg.sender_type === 'agent'
                            ? 'bg-gradient-to-br from-green-500 to-green-600 text-white rounded-br-sm'
                            : msg.sender_type === 'system'
                            ? 'bg-yellow-100 text-yellow-800 rounded-bl-sm border border-yellow-200'
                            : msg.sender_type === 'ai'
                            ? 'bg-green-50 text-green-800 rounded-bl-sm border border-green-100'
                            : 'bg-white text-gray-800 rounded-bl-sm border border-gray-200 shadow-sm'
                        }`}
                      >
                        {msg.sender_type !== 'agent' && msg.sender_type !== 'visitor' && (
                          <div className="text-xs font-semibold mb-0.5 opacity-70">{msg.sender_name}</div>
                        )}
                        <p className="break-words whitespace-pre-wrap">{msg.content}</p>
                        <div className={`text-[10px] mt-1 ${msg.sender_type === 'agent' ? 'text-white/60' : 'text-gray-400'}`}>
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Visitor typing indicator */}
                  {visitorTyping && (
                    <div className="flex justify-start">
                      <div className="bg-white border border-gray-200 shadow-sm px-4 py-3 rounded-2xl rounded-bl-sm">
                        <div className="flex gap-1">
                          <span className="w-2 h-2 rounded-full bg-green-400 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                          <span className="w-2 h-2 rounded-full bg-green-400 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                          <span className="w-2 h-2 rounded-full bg-green-400 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Quick Responses Dropdown */}
                {showQuickResponses && (
                  <div className="absolute bottom-20 left-80 w-72 bg-white rounded-xl shadow-2xl border border-gray-200 max-h-64 overflow-y-auto z-10">
                    <div className="p-3 border-b border-gray-100">
                      <h4 className="font-semibold text-gray-700 text-sm">Quick Responses</h4>
                    </div>
                    <div className="divide-y divide-gray-50">
                      {quickResponses.length === 0 ? (
                        <div className="p-4 text-center text-gray-400 text-sm">No quick responses yet.</div>
                      ) : (
                        quickResponses.map((qr) => (
                          <button
                            key={qr.id}
                            onClick={() => handleQuickResponse(qr)}
                            className="w-full text-left p-3 hover:bg-green-50 transition-colors"
                          >
                            <div className="font-medium text-gray-800 text-sm">{qr.title}</div>
                            <div className="text-xs text-gray-400 truncate">{qr.content}</div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}

                <div className="border-t border-gray-200 p-4 bg-white shrink-0 relative">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowQuickResponses(!showQuickResponses)}
                      className="w-10 h-10 rounded-xl bg-green-50 text-green-600 flex items-center justify-center hover:bg-green-100 transition-all shrink-0"
                      title="Quick responses"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                    </button>
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => handleAgentTyping(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                      placeholder="Type your reply..."
                      className="flex-1 px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all text-sm"
                    />
                    <button
                      onClick={handleSend}
                      disabled={!input.trim()}
                      className="px-5 py-3 rounded-xl bg-gradient-to-r from-green-500 to-yellow-400 text-white font-medium shadow-md hover:shadow-lg transition-all disabled:opacity-50"
                    >
                      Send
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-gray-400">
                <div className="text-center">
                  <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 20l1.3-3.9C3.5 14.9 3 13.5 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  <p>Select a conversation to start chatting</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Responses Tab */}
      {activeTab === 'responses' && (
        <div className="flex-1 overflow-y-auto p-8">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Quick Responses</h2>

            {/* Add/Edit form */}
            <div className="bg-white rounded-2xl shadow-md border border-green-100 p-6 mb-6">
              <h3 className="font-semibold text-gray-800 mb-4">
                {editingResponse ? 'Edit Response' : 'Add New Response'}
              </h3>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Title (e.g. Greeting)"
                  value={newResponseTitle}
                  onChange={(e) => setNewResponseTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all"
                />
                <textarea
                  placeholder="Response content..."
                  value={newResponseContent}
                  onChange={(e) => setNewResponseContent(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2.5 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all resize-none"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSaveResponse}
                    disabled={!newResponseTitle.trim() || !newResponseContent.trim()}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-green-500 to-yellow-400 text-white font-medium shadow-md hover:shadow-lg transition-all disabled:opacity-50"
                  >
                    {editingResponse ? 'Update' : 'Add Response'}
                  </button>
                  {editingResponse && (
                    <button
                      onClick={() => { setEditingResponse(null); setNewResponseTitle(''); setNewResponseContent(''); }}
                      className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-600 font-medium hover:bg-gray-50 transition-all"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* List */}
            <div className="space-y-3">
              {quickResponses.length === 0 ? (
                <div className="text-center text-gray-400 py-8">No quick responses yet. Add one above.</div>
              ) : (
                quickResponses.map((qr) => (
                  <div key={qr.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex items-start justify-between">
                    <div className="flex-1">
                      <h4 className="font-semibold text-gray-800 text-sm mb-1">{qr.title}</h4>
                      <p className="text-gray-500 text-sm">{qr.content}</p>
                    </div>
                    <div className="flex gap-2 ml-4">
                      <button
                        onClick={() => handleEditResponse(qr)}
                        className="p-2 rounded-lg text-green-600 hover:bg-green-50 transition-all"
                        title="Edit"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleDeleteResponse(qr.id)}
                        className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-all"
                        title="Delete"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settings Tab */}
      {activeTab === 'settings' && (
        <div className="flex-1 overflow-y-auto p-8">
          <div className="max-w-2xl mx-auto">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Widget Settings</h2>
            <div className="bg-white rounded-2xl shadow-md border border-green-100 p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Business Name</label>
                <input
                  type="text"
                  value={config?.business_name || ''}
                  onChange={(e) => updateConfig('business_name', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Welcome Message</label>
                <textarea
                  value={config?.welcome_message || ''}
                  onChange={(e) => updateConfig('welcome_message', e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2.5 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">UPI Payment Link</label>
                <input
                  type="text"
                  value={config?.upi_payment_link || ''}
                  onChange={(e) => updateConfig('upi_payment_link', e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all font-mono text-sm"
                />
                <p className="text-xs text-gray-400 mt-1">This deep-link is used for the $1 "continue chatting" payment and the $5 premium prompt.</p>
              </div>
              <div className="flex items-center gap-3">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config?.ai_enabled || false}
                    onChange={(e) => updateConfig('ai_enabled', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-green-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-green-500 peer-checked:to-yellow-400"></div>
                </label>
                <span className="text-sm font-medium text-gray-700">Enable AI Auto-Responses (Gemini RAG)</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
