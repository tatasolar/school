# Web frontend deployment

This app is the academy website. The standalone support widget is built and deployed from `popat_ai_support`; the Gemini/MySQL API is a separate service in `popat_ai_support/backend`.

1. Copy `.env.example` to `.env.docker` and fill in the Firebase web config, PocketBase server credentials, SMTP2GO sender/API settings, and widget URLs. This separate file avoids overwriting the existing custom `.env`. `VITE_*` values are public build-time settings; never put service-account keys or other secrets in them.
2. Put the Firebase Admin service-account JSON in `firebase-admin.json`, or set `FIREBASE_ADMIN_CREDENTIALS_FILE` to its path. Keep this file private and out of Git/ZIPs.
3. Run `docker compose --env-file .env.docker up --build` from this folder. The website listens on `http://localhost:3000`.

The SMTP2GO sender must be verified with SMTP2GO. Use a no-reply address and configure that mailbox/domain to reject or discard incoming mail; a `Reply-To` header alone cannot prevent replies.

Enable the Email/Password and Google providers in Firebase Authentication and add the website's host to Firebase's authorized domains. Firebase Admin endpoints also require a service-account JSON file; a Firebase project ID alone is not sufficient.
