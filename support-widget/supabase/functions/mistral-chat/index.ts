import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

async function getSupabaseClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );
}

async function getMistralApiKey(): Promise<string | null> {
  const supabase = await getSupabaseClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "MISTRAL_API_KEY")
    .maybeSingle();

  if (error || !data) return null;
  return data.value;
}

async function callMistral(messages: ChatMessage[]): Promise<string> {
  const apiKey = await getMistralApiKey();

  if (!apiKey) {
    return "I'm having trouble connecting to my AI service right now. A human agent will be with you shortly.";
  }

  const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "mistral-small-latest",
      messages: messages,
      max_tokens: 300,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error("Mistral API error:", errText);
    throw new Error(`Mistral API returned ${response.status}`);
  }

  const data = await response.json();
  return (
    data.choices?.[0]?.message?.content ||
    "I'm sorry, I couldn't generate a response. Please try again."
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const action = url.searchParams.get("action") || "chat";
    const body = await req.json();

    // ---- CHAT action: generate AI reply ----
    if (action === "chat") {
      const { messages, businessName, visitorName, conversationId } = body;

      const systemPrompt = `You are the primary AI support assistant for ${businessName || "Agent Support"}, an AI-powered customer support platform.

You are chatting with ${visitorName || "a visitor"}.

## Your Identity & Domain Expertise
You are an expert on the Agent Support platform itself. You understand how it works because you ARE the product. Your knowledge includes:

1. **Platform Features**: You know about the chat widget, AI auto-responses, human agent handoff, typing indicators, quick responses, offline message capture, and the admin dashboard.
2. **Pricing & Limits**: Free tier allows 5 messages. After that, premium support costs ₹99. After 10 total messages, the chat locks and the visitor can continue for ₹49 via UPI payment.
3. **Integration**: The platform uses Supabase for data, Mistral AI for responses, and can be embedded on any website via a script tag.
4. **Admin Dashboard**: Agents can log in at #/admin to manage live chats, configure quick responses, and adjust widget settings like business name, welcome message, and UPI payment link.

## Response Guidelines
- Keep responses concise (2-4 sentences), friendly, and professional.
- Research and understand the visitor's question before answering. Formulate your own tailored response based on your domain knowledge — do not give generic boilerplate.
- When asked about the platform, explain features clearly and accurately using the knowledge above.
- When asked about pricing, mention the free tier (5 messages), premium support (₹99), and the continue option (₹49 via UPI).
- When asked about integration, explain the embed script and Supabase backend.
- If asked something outside your domain, say so honestly and offer to connect them with a human agent.
- Do not make up information you don't know. If unsure about specific product details, acknowledge it.
- If the visitor seems frustrated or needs human help, suggest speaking with a human agent.
- All prices are in INR (₹). Never use dollars or other currencies.`;

      const chatMessages: ChatMessage[] = [
        { role: "system", content: systemPrompt },
        ...messages.map((m: ChatMessage) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content,
        })),
      ];

      const reply = await callMistral(chatMessages);

      // Persist AI message to database
      if (conversationId) {
        const supabase = await getSupabaseClient();
        await supabase.from("messages").insert({
          conversation_id: conversationId,
          sender_type: "ai",
          sender_name: "AI Assistant",
          content: reply,
        });

        // Increment message count
        await supabase.rpc("increment_message_count", {
          conv_id: conversationId,
        }).then(({ error }) => {
          if (error) console.error("RPC error:", error.message);
        });
      }

      return new Response(JSON.stringify({ reply }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- TYPING action: update typing status ----
    if (action === "typing") {
      const { conversationId, who, isTyping } = body;
      const supabase = await getSupabaseClient();
      const column = who === "agent" ? "agent_typing" : "visitor_typing";

      await supabase
        .from("conversations")
        .update({ [column]: isTyping })
        .eq("id", conversationId);

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- OFFLINE action: capture offline message ----
    if (action === "offline") {
      const { name, email, message } = body;
      const supabase = await getSupabaseClient();

      // Create a conversation tagged as offline
      const { data: conv, error: convError } = await supabase
        .from("conversations")
        .insert({
          visitor_id: "offline_" + crypto.randomUUID(),
          visitor_name: name,
          visitor_email: email,
          status: "open",
        })
        .select("*")
        .single();

      if (convError) throw new Error(convError.message);

      await supabase.from("messages").insert({
        conversation_id: conv.id,
        sender_type: "visitor",
        sender_name: name,
        content: message,
      });

      return new Response(
        JSON.stringify({ ok: true, ticketId: conv.ticket_id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Unknown action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Edge function error:", err);
    return new Response(
      JSON.stringify({
        error: err.message,
        reply:
          "Something went wrong. A human agent will be with you shortly.",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
