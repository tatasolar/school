/*
# BrandMart AI Support - Full Schema

## Overview
Creates all tables required for the AI-powered customer support chat system.

## New Tables

### agents
Admin/support agents who manage chat conversations.
- id: uuid primary key
- email: unique agent email (used for login)
- name: display name
- avatar_url: optional profile picture
- is_online: tracks agent presence
- created_at: timestamp

### conversations
Chat sessions initiated by website visitors.
- id: uuid primary key
- visitor_id: anonymous visitor identifier (cookie-based)
- visitor_name: collected visitor name
- visitor_email: collected visitor email
- visitor_phone: collected visitor phone
- status: open | assigned | resolved | locked
- assigned_agent_id: FK to agents (nullable)
- message_count: total messages exchanged
- payment_prompt_shown: whether the $5 prompt has been shown
- is_locked: whether the chat is fully locked (after 20 msgs)
- ticket_id: unique ticket reference
- created_at: timestamp
- updated_at: timestamp

### messages
Individual chat messages.
- id: uuid primary key
- conversation_id: FK to conversations
- sender_type: visitor | agent | ai | system
- sender_name: display name of sender
- content: message text
- created_at: timestamp

### widget_configs
Per-tenant widget configuration.
- id: uuid primary key
- business_name: company display name
- welcome_message: greeting shown in widget
- ai_enabled: whether AI auto-responses are on
- upi_payment_link: UPI deep-link for payment
- created_at: timestamp

## Security
- RLS enabled on all tables
- All policies use TO anon, authenticated (no sign-in wall for visitors)
- Agents use Supabase Auth; visitor access via anon key
*/

-- Agents table
CREATE TABLE IF NOT EXISTS agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT 'Support Agent',
  avatar_url text,
  is_online boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE agents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agents_select" ON agents;
CREATE POLICY "agents_select" ON agents FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "agents_insert" ON agents;
CREATE POLICY "agents_insert" ON agents FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "agents_update" ON agents;
CREATE POLICY "agents_update" ON agents FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "agents_delete" ON agents;
CREATE POLICY "agents_delete" ON agents FOR DELETE
TO anon, authenticated USING (true);

-- Conversations table
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL,
  visitor_name text,
  visitor_email text,
  visitor_phone text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'assigned', 'resolved', 'locked')),
  assigned_agent_id uuid REFERENCES agents(id) ON DELETE SET NULL,
  message_count integer NOT NULL DEFAULT 0,
  payment_prompt_shown boolean NOT NULL DEFAULT false,
  is_locked boolean NOT NULL DEFAULT false,
  ticket_id text UNIQUE NOT NULL DEFAULT 'TKT-' || upper(substring(gen_random_uuid()::text, 1, 8)),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "conversations_select" ON conversations;
CREATE POLICY "conversations_select" ON conversations FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "conversations_insert" ON conversations;
CREATE POLICY "conversations_insert" ON conversations FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "conversations_update" ON conversations;
CREATE POLICY "conversations_update" ON conversations FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "conversations_delete" ON conversations;
CREATE POLICY "conversations_delete" ON conversations FOR DELETE
TO anon, authenticated USING (true);

-- Messages table
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_type text NOT NULL CHECK (sender_type IN ('visitor', 'agent', 'ai', 'system')),
  sender_name text NOT NULL DEFAULT 'Visitor',
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "messages_select" ON messages;
CREATE POLICY "messages_select" ON messages FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "messages_insert" ON messages;
CREATE POLICY "messages_insert" ON messages FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "messages_update" ON messages;
CREATE POLICY "messages_update" ON messages FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "messages_delete" ON messages;
CREATE POLICY "messages_delete" ON messages FOR DELETE
TO anon, authenticated USING (true);

-- Widget configs table
CREATE TABLE IF NOT EXISTS widget_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name text NOT NULL DEFAULT 'BrandMart Support',
  welcome_message text NOT NULL DEFAULT 'Hi! How can we help you today?',
  ai_enabled boolean NOT NULL DEFAULT true,
  upi_payment_link text NOT NULL DEFAULT 'upi://pay?pa=brandmart@upi&pn=BrandMart&am=1&cu=INR',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE widget_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "widget_configs_select" ON widget_configs;
CREATE POLICY "widget_configs_select" ON widget_configs FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "widget_configs_insert" ON widget_configs;
CREATE POLICY "widget_configs_insert" ON widget_configs FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "widget_configs_update" ON widget_configs;
CREATE POLICY "widget_configs_update" ON widget_configs FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "widget_configs_delete" ON widget_configs;
CREATE POLICY "widget_configs_delete" ON widget_configs FOR DELETE
TO anon, authenticated USING (true);

-- Seed default widget config
INSERT INTO widget_configs (business_name, welcome_message, ai_enabled, upi_payment_link)
SELECT 'BrandMart Support', 'Hi! Welcome to BrandMart. How can we help you today?', true, 'upi://pay?pa=brandmart@upi&pn=BrandMart&am=1&cu=INR'
WHERE NOT EXISTS (SELECT 1 FROM widget_configs LIMIT 1);

-- Index for fast conversation lookup by visitor
CREATE INDEX IF NOT EXISTS idx_conversations_visitor_id ON conversations(visitor_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at DESC);
