import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export interface Agent {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  is_online: boolean;
  created_at: string;
}

export interface Conversation {
  id: string;
  visitor_id: string;
  visitor_name: string | null;
  visitor_email: string | null;
  visitor_phone: string | null;
  status: 'open' | 'assigned' | 'resolved' | 'locked';
  assigned_agent_id: string | null;
  message_count: number;
  payment_prompt_shown: boolean;
  is_locked: boolean;
  visitor_typing: boolean;
  agent_typing: boolean;
  ticket_id: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_type: 'visitor' | 'agent' | 'ai' | 'system';
  sender_name: string;
  content: string;
  created_at: string;
}

export interface WidgetConfig {
  id: string;
  business_name: string;
  welcome_message: string;
  ai_enabled: boolean;
  upi_payment_link: string;
  created_at: string;
}

export interface QuickResponse {
  id: string;
  title: string;
  content: string;
  created_at: string;
}

export interface AppSetting {
  id: string;
  key: string;
  value: string;
  created_at: string;
  updated_at: string;
}

export type ChatUsage = {
  used: number;
  remaining: number;
  limit: number;
};

export type RagAnswer = ChatUsage & {
  answer: string;
  cached: boolean;
  sources: { title: string; source: string }[];
};

function isRagSource(value: unknown): value is RagAnswer['sources'][number] {
  return typeof value === 'object'
    && value !== null
    && 'title' in value
    && typeof value.title === 'string'
    && 'source' in value
    && typeof value.source === 'string';
}

export async function callGeminiRag(
  question: string,
  conversationId: string
): Promise<RagAnswer> {
  const apiUrl = import.meta.env.VITE_CHAT_API_URL || window.PopatConfig?.apiUrl;
  const getFirebaseIdToken = window.PopatConfig?.getFirebaseIdToken;

  if (!apiUrl || !getFirebaseIdToken) {
    throw new Error('Sign in through the academy website to use the AI assistant.');
  }

  const token = await getFirebaseIdToken();
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/api/chat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ question, conversationId }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: string; used?: number; remaining?: number; limit?: number } | null;
    throw new Error(data?.error || `AI service error (${response.status})`);
  }

  const result: unknown = await response.json();
  if (
    typeof result !== 'object'
    || result === null
    || !('answer' in result)
    || typeof result.answer !== 'string'
    || !('used' in result)
    || typeof result.used !== 'number'
    || !('remaining' in result)
    || typeof result.remaining !== 'number'
    || !('limit' in result)
    || typeof result.limit !== 'number'
    || !('cached' in result)
    || typeof result.cached !== 'boolean'
    || !('sources' in result)
    || !Array.isArray(result.sources)
    || !result.sources.every(isRagSource)
  ) {
    throw new Error('AI service returned an invalid response.');
  }
  return {
    answer: result.answer,
    used: result.used,
    remaining: result.remaining,
    limit: result.limit,
    cached: result.cached,
    sources: result.sources,
  };
}

export async function getGeminiChatUsage(): Promise<ChatUsage> {
  const apiUrl = import.meta.env.VITE_CHAT_API_URL || window.PopatConfig?.apiUrl;
  const getFirebaseIdToken = window.PopatConfig?.getFirebaseIdToken;

  if (!apiUrl || !getFirebaseIdToken) {
    throw new Error('Sign in through the academy website to use the AI assistant.');
  }

  const token = await getFirebaseIdToken();
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/api/chat/usage`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const result: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message = typeof result === 'object'
      && result !== null
      && 'error' in result
      && typeof result.error === 'string'
      ? result.error
      : `AI service error (${response.status})`;
    throw new Error(message);
  }

  if (
    typeof result !== 'object'
    || result === null
    || !('used' in result)
    || typeof result.used !== 'number'
    || !('remaining' in result)
    || typeof result.remaining !== 'number'
    || !('limit' in result)
    || typeof result.limit !== 'number'
  ) {
    throw new Error('AI service returned invalid usage information.');
  }

  return { used: result.used, remaining: result.remaining, limit: result.limit };
}

// Helper to update typing status
export async function updateTypingStatus(
  conversationId: string,
  who: 'visitor' | 'agent',
  isTyping: boolean
): Promise<void> {
  const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mistral-chat?action=typing`;
  try {
    await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ conversationId, who, isTyping }),
    });
  } catch {
    // typing status is non-critical
  }
}

// Helper to submit offline message
export async function submitOfflineMessage(
  name: string,
  email: string,
  message: string
): Promise<string> {
  const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mistral-chat?action=offline`;
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name, email, message }),
  });

  if (!response.ok) throw new Error('Failed to submit message');
  const data = await response.json();
  return data.ticketId || '';
}
