# Support widget frontend

This folder builds the standalone support dashboard and serves `dist/embed.js` for the academy website to embed. The Gemini API and MySQL database are deployed separately from `backend/`.

1. Copy `.env.example` to `.env.docker` and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_CHAT_API_URL`.
2. Run `docker compose --env-file .env.docker up --build`.
3. The frontend is served on `http://localhost:5173`; the embed script is available at `/embed.js`.

Configure the academy website's `VITE_CHAT_WIDGET_SCRIPT_URL` to the public HTTPS URL for this `/embed.js` script. Configure the API's `CORS_ORIGINS` for the academy website and widget origins.

Before exposing this frontend publicly, replace the current Supabase policies that grant anonymous users broad CRUD access to conversations and messages. The widget currently uses the Supabase anon key for live-agent chat, so production-safe access requires server-side mediation or an authenticated ownership model; simply disabling anonymous policies will break that chat flow.
