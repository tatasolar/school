import { getApp, getApps, initializeApp } from 'firebase/app';
import {
	getAuth,
	GoogleAuthProvider,
	createUserWithEmailAndPassword,
	getRedirectResult,
	signInWithEmailAndPassword,
	signInWithPopup,
	signInWithRedirect,
	signOut,
	type User,
} from 'firebase/auth';

const firebaseConfig = {
	apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
	authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
	projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
	appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const getFirebaseAuth = () => {
	if (typeof window === 'undefined') {
		throw new Error('Google sign-in is only available in a browser.');
	}

	if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId || !firebaseConfig.appId) {
		throw new Error('Firebase is not configured for this deployment.');
	}

	const app = getApps().some(existing => existing.name === 'academy-auth')
		? getApp('academy-auth')
		: initializeApp(firebaseConfig, 'academy-auth');

	return getAuth(app);
};

export const beginGoogleSignIn = async (): Promise<User | null> => {
	const auth = getFirebaseAuth();
	const provider = new GoogleAuthProvider();
	provider.setCustomParameters({ prompt: 'select_account' });
	const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
		|| window.matchMedia('(pointer: coarse)').matches;

	if (isMobile) {
		await signInWithRedirect(auth, provider);
		return null;
	}

	try {
		return (await signInWithPopup(auth, provider)).user;
	} catch (error) {
		if (
			typeof error === 'object'
			&& error !== null
			&& 'code' in error
			&& error.code === 'auth/popup-blocked'
		) {
			await signInWithRedirect(auth, provider);
			return null;
		}

		throw error;
	}
};

export const completeGoogleRedirect = () => getRedirectResult(getFirebaseAuth());

export const createFirebaseEmailAccount = (email: string, password: string) =>
	createUserWithEmailAndPassword(getFirebaseAuth(), email, password);

export const signInWithFirebaseEmail = (email: string, password: string) =>
	signInWithEmailAndPassword(getFirebaseAuth(), email, password);

export const signOutFirebase = async () => {
	const app = getApps().find(existing => existing.name === 'academy-auth');
	if (app) {
		await signOut(getAuth(app));
	}
};
