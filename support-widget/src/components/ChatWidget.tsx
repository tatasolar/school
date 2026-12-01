import { useState, useEffect, useRef, useCallback } from 'react';
import {
  supabase,
  Message,
  Conversation,
  WidgetConfig,
  callGeminiRag,
  getGeminiChatUsage,
  updateTypingStatus,
  submitOfflineMessage,
} from '../lib/supabase';
import { playNotificationSound } from '../lib/sound';

const VISITOR_ID_KEY = 'popat_visitor_id';

function getOrCreateVisitorId(): string {
  let id = localStorage.getItem(VISITOR_ID_KEY);
  if (!id) {
    id = 'vis_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
    localStorage.setItem(VISITOR_ID_KEY, id);
  }
  return id;
}

type WidgetView = 'pre-form' | 'chat' | 'offline' | 'offline-success';

export default function ChatWidget({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const [isOpen, setIsOpen] = useState(initiallyOpen);
  const [config, setConfig] = useState<WidgetConfig | null>(null);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<WidgetView>('pre-form');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dailyQuestionsRemaining, setDailyQuestionsRemaining] = useState<number | null>(null);
  const [unreadBadge, setUnreadBadge] = useState(0);
  const [agentTyping, setAgentTyping] = useState(false);
  const [error, setError] = useState('');
  const [offlineMessage, setOfflineMessage] = useState('');
  const [offlineTicket, setOfflineTicket] = useState('');
  const [agentOnline, setAgentOnline] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visitorId = getOrCreateVisitorId();

  const refreshUsage = useCallback(async () => {
    try {
      const usage = await getGeminiChatUsage();
      setDailyQuestionsRemaining(usage.remaining);
      setError('');
    } catch (usageError) {
      setError(usageError instanceof Error
        ? usageError.message
        : 'Could not load today’s AI question allowance.');
    }
  }, []);

  // Load widget config + agent presence
  useEffect(() => {
    (async () => {
      const { data: cfg } = await supabase
        .from('widget_configs')
        .select('*')
        .limit(1)
        .maybeSingle();
      if (cfg) setConfig(cfg as WidgetConfig);

      // Check if any agent is online
      const { count } = await supabase
        .from('agents')
        .select('*', { count: 'exact', head: true })
        .eq('is_online', true);
      setAgentOnline((count ?? 0) > 0);
    })();
  }, []);

  // Load or create conversation
  const loadOrCreateConversation = useCallback(async () => {
    const { data: existing } = await supabase
      .from('conversations')
      .select('*')
      .eq('visitor_id', visitorId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      const conv = existing as Conversation;
      setConversation(conv);
      const { data: msgs } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conv.id)
        .order('created_at', { ascending: true });
      setMessages((msgs as Message[]) || []);
      setView('chat');
    }
  }, [visitorId]);

  // Subscribe to messages + conversation updates
  useEffect(() => {
    if (!conversation) return;

    const channel = supabase
      .channel(`messages-${conversation.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversation.id}` },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          if (newMsg.sender_type !== 'visitor' && !isOpen) {
            setUnreadBadge((b) => b + 1);
            playNotificationSound();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversations', filter: `id=eq.${conversation.id}` },
        (payload) => {
          const updated = payload.new as Conversation;
          setConversation(updated);
          setAgentTyping(updated.agent_typing);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [conversation?.id, isOpen]);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, agentTyping]);

  // Typing indicator handler
  const handleTyping = (value: string) => {
    setInput(value);
    if (!conversation) return;

    if (!typingTimeoutRef.current) {
      updateTypingStatus(conversation.id, 'visitor', true);
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      updateTypingStatus(conversation.id, 'visitor', false);
      typingTimeoutRef.current = null;
    }, 2000);
  };

  const handleStartChat = async () => {
    if (!name.trim()) return;
    setLoading(true);
    setError('');

    const { data: existing } = await supabase
      .from('conversations')
      .select('*')
      .eq('visitor_id', visitorId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      setConversation(existing as Conversation);
      const { data: msgs } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', existing.id)
        .order('created_at', { ascending: true });
      setMessages((msgs as Message[]) || []);
      setView('chat');
      void refreshUsage();
      setLoading(false);
      return;
    }

    const { data: conv, error: convError } = await supabase
      .from('conversations')
      .insert({
        visitor_id: visitorId,
        visitor_name: name.trim(),
        visitor_email: email.trim() || null,
        visitor_phone: phone.trim() || null,
      })
      .select('*')
      .single();

    if (convError) {
      setError('Could not start chat. Please try again.');
      setLoading(false);
      return;
    }

    setConversation(conv as Conversation);

    await supabase.from('messages').insert({
      conversation_id: conv.id,
      sender_type: 'system',
      sender_name: config?.business_name || 'Agent Support',
      content: config?.welcome_message || 'Hi! How can we help you today?',
    });

    setView('chat');
    void refreshUsage();
    setLoading(false);
  };

  const handleSend = async () => {
    if (!input.trim() || !conversation) return;

    const userMessage = input.trim();
    setInput('');
    setError('');

    // Stop typing indicator
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    updateTypingStatus(conversation.id, 'visitor', false);

    setLoading(true);

    // Insert visitor message
    const { error: msgError } = await supabase.from('messages').insert({
      conversation_id: conversation.id,
      sender_type: 'visitor',
      sender_name: name || 'Visitor',
      content: userMessage,
    });

    if (msgError) {
      setError('Failed to send message. Please try again.');
      setLoading(false);
      return;
    }

    const updates: Partial<Pick<Conversation, 'message_count' | 'updated_at'>> = {
      message_count: conversation.message_count + 1,
      updated_at: new Date().toISOString(),
    };
    await supabase.from('conversations').update(updates).eq('id', conversation.id);

    // Get AI response if enabled
    if (config?.ai_enabled) {
      try {
        const result = await callGeminiRag(userMessage, conversation.id);
        setDailyQuestionsRemaining(result.remaining);
        const { error: answerError } = await supabase.from('messages').insert({
          conversation_id: conversation.id,
          sender_type: 'ai',
          sender_name: 'Gemini AI',
          content: result.answer,
        });

        if (answerError) throw answerError;

        const { data: updatedConv } = await supabase
          .from('conversations')
          .select('*')
          .eq('id', conversation.id)
          .single();
        if (updatedConv) setConversation(updatedConv as Conversation);
      } catch (requestError) {
        const message = requestError instanceof Error
          ? requestError.message
          : 'The AI assistant could not complete this request.';
        setError(message);
        await supabase.from('messages').insert({
          conversation_id: conversation.id,
          sender_type: 'system',
          sender_name: 'System',
          content: message,
        });
      }
    }

    setLoading(false);
  };

  const handleOfflineSubmit = async () => {
    if (!name.trim() || !email.trim() || !offlineMessage.trim()) return;
    setLoading(true);
    setError('');

    try {
      const ticketId = await submitOfflineMessage(
        name.trim(),
        email.trim(),
        offlineMessage.trim()
      );
      setOfflineTicket(ticketId);
      setView('offline-success');
    } catch {
      setError('Failed to submit. Please try again.');
    }
    setLoading(false);
  };

  const handleOpen = () => {
    setIsOpen(true);
    setUnreadBadge(0);
    if (!conversation && view === 'pre-form') {
      // stay on pre-form
    } else if (conversation) {
      loadOrCreateConversation();
    }
  };

  return (
    <>
      {/* Chat Toggle Button */}
      {!isOpen && (
        <button
          onClick={handleOpen}
          className="fixed bottom-6 right-6 z-50 w-16 h-16 rounded-full bg-gradient-to-br from-green-500 to-yellow-400 shadow-xl hover:shadow-2xl transition-all hover:scale-110 flex items-center justify-center group overflow-hidden"
          aria-label="Open chat"
        >
          <img src={`${import.meta.env.BASE_URL}AI_agent.svg`} alt="Open chat" className="w-8 h-8 object-contain" />
          {unreadBadge > 0 && (
            <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center animate-bounce">
              {unreadBadge}
            </span>
          )}
          <span className="absolute inset-0 rounded-full bg-green-400 opacity-30 animate-ping group-hover:opacity-0"></span>
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-[calc(100vw-3rem)] sm:w-96 h-[600px] max-h-[calc(100vh-3rem)] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border-2 border-green-200 animate-slide-up">
          {/* Header */}
          <div className="bg-gradient-to-r from-green-500 to-yellow-400 px-5 py-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-white/20 flex items-center justify-center overflow-hidden">
                <img src={`${import.meta.env.BASE_URL}AI_agent.svg`} alt="AI Agent" className="w-8 h-8 object-contain" />
              </div>
              <div>
                <h3 className="text-white font-bold text-lg leading-tight">{config?.business_name || 'Agent Support'}</h3>
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${agentOnline ? 'bg-green-300 animate-pulse' : 'bg-gray-300'}`}></span>
                  <span className="text-white/90 text-xs">{agentOnline ? 'Online · AI Powered' : 'Away · Leave a message'}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {view === 'chat' && !agentOnline && (
                <button
                  onClick={() => setView('offline')}
                  className="text-white/80 hover:text-white transition-colors p-1 text-xs font-medium"
                  title="Leave a message"
                >
                  Offline
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                className="text-white/80 hover:text-white transition-colors p-1"
                aria-label="Close chat"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto bg-gradient-to-b from-green-50/50 to-yellow-50/50">
            {/* Pre-form */}
            {view === 'pre-form' && (
              <div className="p-4 space-y-4">
                <div className="text-center py-6">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-green-100 to-yellow-100 flex items-center justify-center mx-auto mb-4 overflow-hidden">
                  <img src={`${import.meta.env.BASE_URL}AI_agent.svg`} alt="AI agent" className="w-12 h-12 object-contain" />
                </div>
                  <h3 className="font-bold text-gray-800 text-lg mb-1">Welcome to {config?.business_name || 'Agent Support'}!</h3>
                  <p className="text-gray-500 text-sm">{config?.welcome_message || 'How can we help you today?'}</p>
                </div>
                <div className="space-y-3">
                  <input
                    type="text"
                    placeholder="Your name *"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all text-gray-700"
                  />
                  <input
                    type="email"
                    placeholder="Email (optional)"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all text-gray-700"
                  />
                  <input
                    type="tel"
                    placeholder="Phone (optional)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all text-gray-700"
                  />
                  <button
                    onClick={handleStartChat}
                    disabled={!name.trim() || loading}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-green-500 to-yellow-400 text-white font-semibold shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? 'Starting...' : 'Start Chat'}
                  </button>
                  {!agentOnline && (
                    <button
                      onClick={() => setView('offline')}
                      className="w-full py-2.5 rounded-xl border border-green-200 text-green-700 font-medium hover:bg-green-50 transition-all text-sm"
                    >
                      Leave a message instead
                    </button>
                  )}
                </div>
                {error && <div className="text-red-500 text-sm bg-red-50 rounded-lg px-4 py-2">{error}</div>}
              </div>
            )}

            {/* Chat messages */}
            {view === 'chat' && (
              <div className="p-4 space-y-3">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender_type === 'visitor' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm ${
                        msg.sender_type === 'visitor'
                          ? 'bg-gradient-to-br from-green-500 to-green-600 text-white rounded-br-sm'
                          : msg.sender_type === 'system'
                          ? 'bg-yellow-100 text-yellow-800 rounded-bl-sm border border-yellow-200'
                          : msg.sender_type === 'ai'
                          ? 'bg-green-50 text-green-800 rounded-bl-sm border border-green-100'
                          : 'bg-white text-gray-800 rounded-bl-sm border border-gray-200 shadow-sm'
                      }`}
                    >
                      {msg.sender_type !== 'visitor' && (
                        <div className="text-xs font-semibold mb-0.5 opacity-70">{msg.sender_name}</div>
                      )}
                      <p className="break-words whitespace-pre-wrap">{msg.content}</p>
                      <div className={`text-[10px] mt-1 ${msg.sender_type === 'visitor' ? 'text-white/60' : 'text-gray-400'}`}>
                        {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                ))}

                {/* Agent typing indicator */}
                {agentTyping && (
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

                {/* Loading indicator */}
                {loading && !agentTyping && (
                  <div className="flex justify-start">
                    <div className="bg-green-50 border border-green-100 px-4 py-3 rounded-2xl rounded-bl-sm">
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
            )}

            {/* Offline form */}
            {view === 'offline' && (
              <div className="p-4 space-y-4">
                <div className="text-center py-4">
                  <div className="w-14 h-14 rounded-full bg-yellow-100 flex items-center justify-center mx-auto mb-3">
                    <svg className="w-7 h-7 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <h3 className="font-bold text-gray-800 text-lg">Leave a Message</h3>
                  <p className="text-gray-500 text-sm mt-1">We'll get back to you as soon as possible.</p>
                </div>
                <div className="space-y-3">
                  <input
                    type="text"
                    placeholder="Your name *"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all text-gray-700"
                  />
                  <input
                    type="email"
                    placeholder="Email *"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all text-gray-700"
                  />
                  <textarea
                    placeholder="Your message *"
                    value={offlineMessage}
                    onChange={(e) => setOfflineMessage(e.target.value)}
                    rows={4}
                    className="w-full px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all text-gray-700 resize-none"
                  />
                  {error && <div className="text-red-500 text-sm bg-red-50 rounded-lg px-4 py-2">{error}</div>}
                  <div className="flex gap-2">
                    <button
                      onClick={() => setView('pre-form')}
                      className="flex-1 py-3 rounded-xl border border-gray-200 text-gray-600 font-medium hover:bg-gray-50 transition-all"
                    >
                      Back
                    </button>
                    <button
                      onClick={handleOfflineSubmit}
                      disabled={!name.trim() || !email.trim() || !offlineMessage.trim() || loading}
                      className="flex-1 py-3 rounded-xl bg-gradient-to-r from-green-500 to-yellow-400 text-white font-semibold shadow-md hover:shadow-lg transition-all disabled:opacity-50"
                    >
                      {loading ? 'Sending...' : 'Send Message'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Offline success */}
            {view === 'offline-success' && (
              <div className="p-4 flex flex-col items-center justify-center h-full text-center">
                <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="font-bold text-gray-800 text-lg mb-2">Message Sent!</h3>
                <p className="text-gray-500 text-sm mb-2">We'll get back to you soon.</p>
                {offlineTicket && (
                  <p className="text-gray-400 text-xs mb-4">Your ticket: <span className="font-mono font-bold text-green-600">{offlineTicket}</span></p>
                )}
                <button
                  onClick={() => { setView('pre-form'); setOfflineMessage(''); setOfflineTicket(''); }}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-green-500 to-yellow-400 text-white font-medium shadow-md hover:shadow-lg transition-all"
                >
                  Done
                </button>
              </div>
            )}
          </div>

          {/* Input Area */}
          {view === 'chat' && (
            <div className="border-t border-green-100 p-3 bg-white shrink-0">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => handleTyping(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                  placeholder="Type your message..."
                  disabled={loading}
                  className="flex-1 px-4 py-3 rounded-xl border border-green-200 focus:border-green-400 focus:ring-2 focus:ring-green-200 outline-none transition-all text-sm text-gray-700"
                />
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || loading}
                  className="w-11 h-11 rounded-xl bg-gradient-to-br from-green-500 to-yellow-400 text-white flex items-center justify-center shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  aria-label="Send message"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </button>
              </div>
              <div className="mt-1.5 text-center text-[11px] text-gray-400">
                {dailyQuestionsRemaining === null
                  ? '15 AI questions per day for each verified account'
                  : `${dailyQuestionsRemaining} AI question${dailyQuestionsRemaining === 1 ? '' : 's'} remaining today`}
              </div>
              {error && <div className="mt-1.5 text-xs text-red-500">{error}</div>}
            </div>
          )}
        </div>
      )}
    </>
  );
}
