/*
# Add app_settings table, typing status column, and quick responses

## Overview
1. Creates a generic `app_settings` key-value table for storing secrets/config that edge functions can read (e.g. MISTRAL_API_KEY).
2. Adds `visitor_typing` and `agent_typing` boolean columns to `conversations` for live typing indicators.
3. Seeds the Mistral API key into app_settings.
4. Adds `quick_responses` table for agent canned responses.

## New Tables

### app_settings
- id: uuid PK
- key: text UNIQUE (e.g. 'MISTRAL_API_KEY')
- value: text
- created_at: timestamp
- updated_at: timestamp

### quick_responses
- id: uuid PK
- title: short label
- content: full response text
- created_at: timestamp

## Modified Tables

### conversations
- Added `visitor_typing` boolean DEFAULT false
- Added `agent_typing` boolean DEFAULT false

## Security
- RLS enabled on both new tables with anon+authenticated CRUD (shared config data)
*/

-- app_settings table
CREATE TABLE IF NOT EXISTS app_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_select" ON app_settings;
CREATE POLICY "app_settings_select" ON app_settings FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "app_settings_insert" ON app_settings;
CREATE POLICY "app_settings_insert" ON app_settings FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "app_settings_update" ON app_settings;
CREATE POLICY "app_settings_update" ON app_settings FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "app_settings_delete" ON app_settings;
CREATE POLICY "app_settings_delete" ON app_settings FOR DELETE
TO anon, authenticated USING (true);

-- quick_responses table
CREATE TABLE IF NOT EXISTS quick_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE quick_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "quick_responses_select" ON quick_responses;
CREATE POLICY "quick_responses_select" ON quick_responses FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "quick_responses_insert" ON quick_responses;
CREATE POLICY "quick_responses_insert" ON quick_responses FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "quick_responses_update" ON quick_responses;
CREATE POLICY "quick_responses_update" ON quick_responses FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "quick_responses_delete" ON quick_responses;
CREATE POLICY "quick_responses_delete" ON quick_responses FOR DELETE
TO anon, authenticated USING (true);

-- Add typing columns to conversations
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS visitor_typing boolean NOT NULL DEFAULT false;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS agent_typing boolean NOT NULL DEFAULT false;

-- Seed Mistral API key
INSERT INTO app_settings (key, value)
VALUES ('YOUR_MISTRAL_API_KEY', 'YOUR_MISTRAL_API_KEY')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- Seed default quick responses
INSERT INTO quick_responses (title, content)
VALUES
  ('Greeting', 'Hello! Welcome to BrandMart. How can I help you today?'),
  ('Order Status', 'Could you please provide your order number so I can check the status for you?'),
  ('Refund Policy', 'Our refund policy allows returns within 30 days of purchase. Would you like me to help you initiate a refund?'),
  ('Shipping Info', 'Standard shipping takes 3-5 business days. Express shipping is available for an additional fee.'),
  ('Transfer to Human', 'I''ll transfer you to a human agent who can assist you further. Please hold on for a moment.'),
  ('Thank You', 'Thank you for contacting BrandMart! Is there anything else I can help you with?')
ON CONFLICT DO NOTHING;
