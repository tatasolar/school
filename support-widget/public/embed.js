/**
 * Agent Support Chat Widget - Standalone Embed Script
 *
 * Usage on any external website:
 *   <script src="https://your-app-domain/embed.js" async></script>
 *
 * The script creates a standalone widget that connects to the same Supabase backend.
 * It does NOT require React or any build step on the host page.
 */

(function () {
  // ---- Configuration (injected at build time or override via window.PopatConfig) ----
  const SUPABASE_URL = (window.PopatConfig && window.PopatConfig.supabaseUrl) || '__SUPABASE_URL__';
  const SUPABASE_ANON_KEY = (window.PopatConfig && window.PopatConfig.supabaseAnonKey) || '__SUPABASE_ANON_KEY__';
  const CHAT_API_URL = window.PopatConfig && window.PopatConfig.apiUrl;
  const EDGE_FUNCTION_URL = SUPABASE_URL + '/functions/v1/mistral-chat';

  const VISITOR_ID_KEY = 'popat_visitor_id';

  // ---- Tiny Supabase REST helper (no SDK needed) ----
  async function supabaseRequest(table, method, body, query) {
    let url = SUPABASE_URL + '/rest/v1/' + table;
    if (query) url += '?' + query;
    const headers = {
      'apikey': SUPABASE_ANON_KEY,
      'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    };
    if (method !== 'GET') headers['Prefer'] = 'return=representation';
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error('Supabase error: ' + res.status);
    return res.json();
  }

  function getOrCreateVisitorId() {
    let id = localStorage.getItem(VISITOR_ID_KEY);
    if (!id) {
      id = 'vis_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
      localStorage.setItem(VISITOR_ID_KEY, id);
    }
    return id;
  }

  // ---- Sound ----
  let audioCtx;
  function playTlikTlik() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      [[2200, 800, 0], [1800, 600, 0.1]].forEach(function (cfg) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(cfg[0], now + cfg[2]);
        osc.frequency.exponentialRampToValueAtTime(cfg[1], now + cfg[2] + 0.05);
        gain.gain.setValueAtTime(0.0001, now + cfg[2]);
        gain.gain.exponentialRampToValueAtTime(0.3, now + cfg[2] + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + cfg[2] + 0.06);
        osc.start(now + cfg[2]); osc.stop(now + cfg[2] + 0.07);
      });
    } catch (e) {}
  }

  // ---- State ----
  let config = null;
  let conversation = null;
  let messages = [];
  let isOpen = false;
  let view = 'pre-form';
  let loading = false;
  let name = '';
  let email = '';
  let phone = '';
  let dailyQuestionsRemaining = null;
  let chatError = '';
  let unreadBadge = 0;
  let agentTyping = false;
  let agentOnline = false;
  let realtimeChannel = null;
  let typingTimeout = null;
  const visitorId = getOrCreateVisitorId();

  // ---- Realtime via SSE (Supabase realtime doesn't support raw SSE easily, so we poll) ----
  let pollInterval = null;

  function startPolling() {
    if (pollInterval) clearInterval(pollInterval);
    pollInterval = setInterval(async function () {
      if (!conversation) return;
      try {
        const msgs = await supabaseRequest('messages', 'GET', null, 'conversation_id=eq.' + conversation.id + '&order=created_at.asc');
        const newMsgs = msgs.filter(function (m) { return !messages.some(function (o) { return o.id === m.id; }); });
        if (newMsgs.length > 0) {
          messages = messages.concat(newMsgs);
          newMsgs.forEach(function (m) {
            if (m.sender_type !== 'visitor' && !isOpen) {
              unreadBadge++;
              playTlikTlik();
            }
          });
          render();
        }
        // Check conversation updates
        const convs = await supabaseRequest('conversations', 'GET', null, 'id=eq.' + conversation.id);
        if (convs && convs[0]) {
          conversation = convs[0];
          agentTyping = conversation.agent_typing;
          render();
        }
      } catch (e) {}
    }, 3000);
  }

  // ---- API helpers ----
  async function callAI(question, conversationId) {
    const getFirebaseIdToken = window.PopatConfig && window.PopatConfig.getFirebaseIdToken;
    if (!CHAT_API_URL || !getFirebaseIdToken) {
      throw new Error('Sign in through the academy website to use the AI assistant.');
    }

    const token = await getFirebaseIdToken();
    const res = await fetch(CHAT_API_URL.replace(/\/$/, '') + '/api/chat', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ question: question, conversationId: conversationId }),
    });
    const data = await res.json().catch(function () { return null; });
    if (!res.ok) {
      const error = new Error(data && data.error ? data.error : 'AI service error: ' + res.status);
      error.status = res.status;
      throw error;
    }
    if (!data || typeof data.answer !== 'string' || typeof data.remaining !== 'number') {
      throw new Error('AI service returned an invalid response.');
    }
    return data;
  }

  async function refreshChatUsage() {
    const getFirebaseIdToken = window.PopatConfig && window.PopatConfig.getFirebaseIdToken;
    if (!CHAT_API_URL || !getFirebaseIdToken) {
      chatError = 'Sign in through the academy website to use the AI assistant.';
      render();
      return;
    }

    try {
      const token = await getFirebaseIdToken();
      const res = await fetch(CHAT_API_URL.replace(/\/+$/, '') + '/api/chat/usage', {
        headers: { 'Authorization': 'Bearer ' + token },
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || typeof data.remaining !== 'number') {
        throw new Error(data && data.error ? data.error : 'Could not load today’s AI question allowance.');
      }
      dailyQuestionsRemaining = data.remaining;
      chatError = '';
    } catch (e) {
      chatError = e instanceof Error ? e.message : 'Could not load today’s AI question allowance.';
    }
    render();
  }

  async function updateTyping(convId, who, isTyping) {
    try {
      await fetch(EDGE_FUNCTION_URL + '?action=typing', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ conversationId: convId, who: who, isTyping: isTyping }),
      });
    } catch (e) {}
  }

  // ---- Init ----
  async function init() {
    try {
      const cfgs = await supabaseRequest('widget_configs', 'GET', null, 'limit=1');
      if (cfgs && cfgs[0]) config = cfgs[0];
    } catch (e) {}

    try {
      const agents = await supabaseRequest('agents', 'GET', null, 'is_online=eq.true&limit=1');
      agentOnline = agents && agents.length > 0;
    } catch (e) {}

    // Check for existing conversation
    try {
      const convs = await supabaseRequest('conversations', 'GET', null, 'visitor_id=eq.' + visitorId + '&order=created_at.desc&limit=1');
      if (convs && convs[0]) {
        conversation = convs[0];
        const msgs = await supabaseRequest('messages', 'GET', null, 'conversation_id=eq.' + conversation.id + '&order=created_at.asc');
        messages = msgs || [];
        view = 'chat';
        startPolling();
      }
    } catch (e) {}

    render();
  }

  // ---- Actions ----
  async function startChat() {
    if (!name.trim()) return;
    loading = true; render();
    try {
      const convs = await supabaseRequest('conversations', 'GET', null, 'visitor_id=eq.' + visitorId + '&order=created_at.desc&limit=1');
      if (convs && convs[0]) {
        conversation = convs[0];
        const msgs = await supabaseRequest('messages', 'GET', null, 'conversation_id=eq.' + conversation.id + '&order=created_at.asc');
        messages = msgs || [];
        view = 'chat';
        startPolling();
        void refreshChatUsage();
        render(); loading = false; return;
      }
      const newConv = await supabaseRequest('conversations', 'POST', {
        visitor_id: visitorId,
        visitor_name: name.trim(),
        visitor_email: email.trim() || null,
        visitor_phone: phone.trim() || null,
      });
      conversation = newConv[0];
      await supabaseRequest('messages', 'POST', {
        conversation_id: conversation.id,
        sender_type: 'system',
        sender_name: config ? config.business_name : 'Agent Support',
        content: config ? config.welcome_message : 'Hi! How can we help you today?',
      });
      messages = [];
      view = 'chat';
      startPolling();
      void refreshChatUsage();
    } catch (e) {
      alert('Could not start chat. Please try again.');
    }
    loading = false; render();
  }

  async function sendMessage() {
    if (!input.trim() || !conversation) return;
    const userMessage = input.trim();
    input = '';
    if (typingTimeout) { clearTimeout(typingTimeout); typingTimeout = null; }
    updateTyping(conversation.id, 'visitor', false);
    loading = true; render();

    const newCount = conversation.message_count + 1;
    try {
      await supabaseRequest('messages', 'POST', {
        conversation_id: conversation.id,
        sender_type: 'visitor',
        sender_name: name || 'Visitor',
        content: userMessage,
      });

      const updates = { message_count: newCount, updated_at: new Date().toISOString() };
      await supabaseRequest('conversations', 'PATCH', updates, 'id=eq.' + conversation.id);

      if (config && config.ai_enabled) {
        try {
          const result = await callAI(userMessage, conversation.id);
          dailyQuestionsRemaining = result.remaining;
          chatError = '';
          await supabaseRequest('messages', 'POST', {
            conversation_id: conversation.id,
            sender_type: 'ai',
            sender_name: 'Gemini AI',
            content: result.answer,
          });
          await supabaseRequest('conversations', 'PATCH', {
            message_count: newCount + 1,
            updated_at: new Date().toISOString(),
          }, 'id=eq.' + conversation.id);
          const convs = await supabaseRequest('conversations', 'GET', null, 'id=eq.' + conversation.id);
          if (convs[0]) conversation = convs[0];
        } catch (e) {
          if (e && e.status === 429) dailyQuestionsRemaining = 0;
          chatError = e instanceof Error ? e.message : 'The AI assistant could not complete this request.';
          await supabaseRequest('messages', 'POST', {
            conversation_id: conversation.id,
            sender_type: 'system',
            sender_name: 'System',
            content: chatError,
          });
        }
      }
    } catch (e) {
      alert('Failed to send message.');
    }
    loading = false; render();
  }

  // ---- Rendering ----
  let input = '';

  function render() {
    let root = document.getElementById('popat-widget-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'popat-widget-root';
      document.body.appendChild(root);
    }

    if (!isOpen) {
      root.innerHTML = '<button id="bm-toggle" style="position:fixed;bottom:24px;right:24px;z-index:99999;width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,#16a34a,#eab308);border:none;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,0.2);display:flex;align-items:center;justify-content:center;transition:transform 0.2s;" onmouseover="this.style.transform=\'scale(1.1)\'" onmouseout="this.style.transform=\'scale(1)\'">' +
        '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 20l1.3-3.9C3.5 14.9 3 13.5 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        (unreadBadge > 0 ? '<span style="position:absolute;top:-4px;right:-4px;width:24px;height:24px;border-radius:50%;background:#ef4444;color:white;font-size:12px;font-weight:bold;display:flex;align-items:center;justify-content:center;">' + unreadBadge + '</span>' : '') +
        '</button>';
      document.getElementById('bm-toggle').addEventListener('click', function () { isOpen = true; unreadBadge = 0; render(); });
      return;
    }

    const businessName = config ? config.business_name : 'Agent Support';
    const welcomeMsg = config ? config.welcome_message : 'Hi! How can we help you today?';

    let html = '<div style="position:fixed;bottom:24px;right:24px;z-index:99999;width:' + (window.innerWidth < 420 ? 'calc(100vw - 48px)' : '384px') + ';height:600px;max-height:calc(100vh - 48px);background:white;border-radius:16px;box-shadow:0 16px 48px rgba(0,0,0,0.25);display:flex;flex-direction:column;overflow:hidden;border:2px solid #16a34a;font-family:system-ui,sans-serif;">';

    // Header
    html += '<div style="background:linear-gradient(135deg,#16a34a,#eab308);padding:16px 20px;display:flex;align-items:center;justify-content:between;flex-shrink:0;">';
    html += '<div style="display:flex;align-items:center;gap:12px;flex:1;">';
    html += '<div style="width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 20l1.3-3.9C3.5 14.9 3 13.5 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
    html += '<div><div style="color:white;font-weight:bold;font-size:18px;">' + escapeHtml(businessName) + '</div>';
    html += '<div style="display:flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:50%;background:' + (agentOnline ? '#86efac' : '#d1d5db') + ';' + (agentOnline ? 'animation:blink 1s infinite;' : '') + '"></span><span style="color:rgba(255,255,255,0.9);font-size:12px;">' + (agentOnline ? 'Online · AI Powered' : 'Away · Leave a message') + '</span></div></div>';
    html += '</div>';
    html += '<button id="bm-close" style="background:none;border:none;cursor:pointer;color:rgba(255,255,255,0.8);padding:4px;"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
    html += '</div>';

    // Content
    html += '<div id="bm-content" style="flex:1;overflow-y:auto;background:linear-gradient(180deg,rgba(240,253,244,0.5),rgba(254,252,232,0.5));">';

    if (view === 'pre-form') {
      html += '<div style="padding:16px;">';
      html += '<div style="text-align:center;padding:24px 0;">';
      html += '<div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,#dcfce7,#fef9c3);display:flex;align-items:center;justify-content:center;margin:0 auto 16px;"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
      html += '<div style="font-weight:bold;color:#1f2937;font-size:18px;margin-bottom:4px;">Welcome to ' + escapeHtml(businessName) + '!</div>';
      html += '<div style="color:#6b7280;font-size:14px;">' + escapeHtml(welcomeMsg) + '</div>';
      html += '</div>';
      html += '<div style="display:flex;flex-direction:column;gap:12px;">';
      html += '<input id="bm-name" type="text" placeholder="Your name *" value="' + escapeHtml(name) + '" style="width:100%;padding:12px 16px;border-radius:12px;border:1px solid #bbf7d0;outline:none;font-size:14px;box-sizing:border-box;" />';
      html += '<input id="bm-email" type="email" placeholder="Email (optional)" value="' + escapeHtml(email) + '" style="width:100%;padding:12px 16px;border-radius:12px;border:1px solid #bbf7d0;outline:none;font-size:14px;box-sizing:border-box;" />';
      html += '<input id="bm-phone" type="tel" placeholder="Phone (optional)" value="' + escapeHtml(phone) + '" style="width:100%;padding:12px 16px;border-radius:12px;border:1px solid #bbf7d0;outline:none;font-size:14px;box-sizing:border-box;" />';
      html += '<button id="bm-start" style="padding:12px;border-radius:12px;background:linear-gradient(135deg,#16a34a,#eab308);color:white;font-weight:600;border:none;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.1);" ' + (loading ? 'disabled' : '') + '>' + (loading ? 'Starting...' : 'Start Chat') + '</button>';
      if (!agentOnline) {
        html += '<button id="bm-offline" style="padding:10px;border-radius:12px;border:1px solid #bbf7d0;color:#16a34a;font-weight:500;background:white;cursor:pointer;">Leave a message instead</button>';
      }
      html += '</div></div>';
    } else if (view === 'chat') {
      html += '<div style="padding:16px;">';
      messages.forEach(function (msg) {
        const isVisitor = msg.sender_type === 'visitor';
        const bg = isVisitor ? 'linear-gradient(135deg,#16a34a,#15803d)' :
          msg.sender_type === 'system' ? '#fef9c3' :
          msg.sender_type === 'ai' ? '#f0fdf4' : 'white';
        const color = isVisitor ? 'white' : msg.sender_type === 'system' ? '#854d0e' : msg.sender_type === 'ai' ? '#166534' : '#1f2937';
        const border = msg.sender_type === 'system' ? '1px solid #fde68a' : msg.sender_type === 'ai' ? '1px solid #bbf7d0' : isVisitor ? 'none' : '1px solid #e5e7eb';
        html += '<div style="display:flex;justify-content:' + (isVisitor ? 'flex-end' : 'flex-start') + ';margin-bottom:12px;">';
        html += '<div style="max-width:75%;padding:10px 16px;border-radius:16px;' + (isVisitor ? 'border-bottom-right-radius:4px;' : 'border-bottom-left-radius:4px;') + 'background:' + bg + ';color:' + color + ';border:' + border + ';font-size:14px;">';
        if (!isVisitor) html += '<div style="font-size:11px;font-weight:600;margin-bottom:2px;opacity:0.7;">' + escapeHtml(msg.sender_name) + '</div>';
        html += '<div style="word-break:break-word;white-space:pre-wrap;">' + escapeHtml(msg.content) + '</div>';
        html += '<div style="font-size:10px;margin-top:4px;color:' + (isVisitor ? 'rgba(255,255,255,0.6)' : '#9ca3af') + ';">' + new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</div>';
        html += '</div></div>';
      });

      if (agentTyping || loading) {
        html += '<div style="display:flex;justify-content:flex-start;margin-bottom:12px;"><div style="background:white;border:1px solid #e5e7eb;padding:12px 16px;border-radius:16px;border-bottom-left-radius:4px;display:flex;gap:4px;">';
        html += '<span style="width:8px;height:8px;border-radius:50%;background:#4ade80;animation:bm-bounce 1s infinite;animation-delay:0ms;"></span>';
        html += '<span style="width:8px;height:8px;border-radius:50%;background:#4ade80;animation:bm-bounce 1s infinite;animation-delay:150ms;"></span>';
        html += '<span style="width:8px;height:8px;border-radius:50%;background:#4ade80;animation:bm-bounce 1s infinite;animation-delay:300ms;"></span>';
        html += '</div></div>';
      }

      html += '</div>';
    }

    html += '</div>'; // end content

    // Input
    if (view === 'chat') {
      html += '<div style="border-top:1px solid #dcfce7;padding:12px;background:white;flex-shrink:0;">';
      html += '<div style="display:flex;gap:8px;">';
      html += '<input id="bm-input" type="text" placeholder="Type your message..." value="' + escapeHtml(input) + '" style="flex:1;padding:12px 16px;border-radius:12px;border:1px solid #bbf7d0;outline:none;font-size:14px;" ' + (loading ? 'disabled' : '') + ' />';
      html += '<button id="bm-send" style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#16a34a,#eab308);border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;" ' + (!input.trim() || loading ? 'disabled' : '') + '><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><path d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
      html += '</div>';
      html += '<div style="text-align:center;font-size:11px;color:#9ca3af;margin-top:6px;">' +
        (dailyQuestionsRemaining === null
          ? '15 AI questions per day for each verified account'
          : dailyQuestionsRemaining + ' AI question' + (dailyQuestionsRemaining === 1 ? '' : 's') + ' remaining today') +
        '</div>';
      if (chatError) html += '<div role="alert" style="text-align:center;font-size:12px;color:#dc2626;margin-top:6px;">' + escapeHtml(chatError) + '</div>';
      html += '</div>';
    }

    html += '</div>'; // end widget

    // Add CSS animations
    if (!document.getElementById('bm-styles')) {
      var style = document.createElement('style');
      style.id = 'bm-styles';
      style.textContent = '@keyframes bm-bounce{0%,80%,100%{transform:scale(0)}40%{transform:scale(1)}}@keyframes blink{0%,100%{opacity:1}50%{opacity:0.4}}';
      document.head.appendChild(style);
    }

    root.innerHTML = html;

    // Bind events
    var closeBtn = document.getElementById('bm-close');
    if (closeBtn) closeBtn.addEventListener('click', function () { isOpen = false; render(); });

    var startBtn = document.getElementById('bm-start');
    if (startBtn) {
      startBtn.addEventListener('click', function () {
        name = document.getElementById('bm-name').value;
        email = document.getElementById('bm-email').value;
        phone = document.getElementById('bm-phone').value;
        startChat();
      });
    }

    var offlineBtn = document.getElementById('bm-offline');
    if (offlineBtn) offlineBtn.addEventListener('click', function () { view = 'offline'; render(); });

    var sendBtn = document.getElementById('bm-send');
    var inputEl = document.getElementById('bm-input');
    if (sendBtn && inputEl) {
      sendBtn.addEventListener('click', sendMessage);
      inputEl.addEventListener('input', function (e) {
        input = e.target.value;
        if (conversation) {
          if (!typingTimeout) updateTyping(conversation.id, 'visitor', true);
          if (typingTimeout) clearTimeout(typingTimeout);
          typingTimeout = setTimeout(function () {
            updateTyping(conversation.id, 'visitor', false);
            typingTimeout = null;
          }, 2000);
        }
      });
      inputEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); sendMessage(); }
      });
      inputEl.focus();
    }

  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }

  // Start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
