{\rtf1}/*
# Add increment_message_count RPC function

## Overview
Creates a PostgreSQL function that atomically increments the message_count 
column on a conversation. This is used by the edge function after AI responses
to avoid race conditions.

## New Functions
- increment_message_count(conv_id uuid): increments conversations.message_count by 1
  and updates updated_at to now(). Returns the new count.
*/

CREATE OR REPLACE FUNCTION increment_message_count(conv_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_count integer;
BEGIN
  UPDATE conversations
  SET message_count = message_count + 1,
      updated_at = now()
  WHERE id = conv_id
  RETURNING message_count INTO new_count;
  
  RETURN new_count;
END;
$$;

GRANT EXECUTE ON FUNCTION increment_message_count(uuid) TO anon, authenticated;
