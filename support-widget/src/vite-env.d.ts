/// <reference types="vite/client" />

interface Window {
  PopatConfig?: {
    apiUrl?: string;
    getFirebaseIdToken?: () => Promise<string>;
  };
}

interface ImportMetaEnv {
  readonly VITE_CHAT_API_URL?: string;
}
