/// <reference types="vite/client" />

interface Window {
	PopatConfig?: {
		apiUrl?: string;
		supabaseUrl?: string;
		supabaseAnonKey?: string;
		getFirebaseIdToken?: () => Promise<string>;
	};
}

interface ImportMetaEnv {
	readonly VITE_FIREBASE_API_KEY?: string;
	readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
	readonly VITE_FIREBASE_PROJECT_ID?: string;
	readonly VITE_FIREBASE_APP_ID?: string;
	readonly VITE_CHAT_WIDGET_SCRIPT_URL?: string;
	readonly VITE_CHAT_API_URL?: string;
	readonly VITE_SUPPORT_SUPABASE_URL?: string;
	readonly VITE_SUPPORT_SUPABASE_ANON_KEY?: string;
}

type HorizonsBannerAttrs = {
	src: string;
	'template-redirect-url': string;
	'template-main-text'?: string;
	'template-cta-text'?: string;
	'template-theme'?: string;
};

declare module 'virtual:horizons-banner' {
	export const bannerAttrs: HorizonsBannerAttrs | null;
	export const isDev: boolean;
}

declare module 'virtual:horizons-runtime';
declare module 'virtual:horizons-edit-mode';
declare module 'virtual:horizons-iframe-route-restoration';
declare module 'virtual:horizons-pocketbase-auth';
declare module 'virtual:session-journal-client';
