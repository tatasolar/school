import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { AccountAccessManager } from '@/lib/account-access';
import {
	completeGoogleRedirect,
	createFirebaseEmailAccount,
	getFirebaseAuth,
	signInWithFirebaseEmail,
	signOutFirebase,
} from '@/lib/firebase.client';
import pb from '@/lib/pocketbase-client';

const EXPIRED_ACCOUNT_KEY = 'academy-access-expired';

function getFirebaseErrorCode(error: unknown): string {
	return typeof error === 'object'
		&& error !== null
		&& 'code' in error
		&& typeof error.code === 'string'
		? error.code
		: '';
}

async function exchangeFirebaseIdentity(firebaseUser: FirebaseUser): Promise<{
	token: string;
	record: NonNullable<typeof pb.authStore.record>;
}> {
	const idToken = await firebaseUser.getIdToken();
	const response = await fetch('/api/auth/firebase', {
		method: 'POST',
		headers: { Authorization: `Bearer ${idToken}` },
	});
	const body = await response.json() as {
		token?: string;
		record?: typeof pb.authStore.record;
		error?: string;
	};

	if (!response.ok || !body.token || !body.record) {
		if (response.status === 404) {
			throw new Error('404 - The Academy page could not be found.');
		}
		throw new Error(body.error ?? 'Firebase sign-in could not be completed.');
	}

	return { token: body.token, record: body.record };
}

/**
 * Firebase owns student credentials and verification. A verified Firebase
 * identity is exchanged for a PocketBase session because the academy's records
 * still use PocketBase collection rules.
 *
 * The JWT is persisted in localStorage, which the server cannot read, so the
 * session is filled in after hydration. Render on `isLoading` (a spinner, a
 * skeleton) instead of the signed-out state, or a signed-in visitor sees a
 * "Sign in" button flash on every page load.
 */
export function useAuth() {
	const [user, setUser] = useState<typeof pb.authStore.record>(null);
	const [isLoading, setIsLoading] = useState(true);
	const [isExpired, setIsExpired] = useState(false);
	const [authError, setAuthError] = useState('');

	useEffect(() => {
		let alive = true;

		if (window.localStorage.getItem(EXPIRED_ACCOUNT_KEY) === 'true') {
			setIsExpired(true);
		}

		const syncUser = (record: typeof pb.authStore.record) => {
			if (record && !AccountAccessManager.hasAccess(record.created)) {
				window.localStorage.setItem(EXPIRED_ACCOUNT_KEY, 'true');
				setIsExpired(true);
				pb.authStore.clear();
				setUser(null);

				return;
			}

			if (record) {
				window.localStorage.removeItem(EXPIRED_ACCOUNT_KEY);
				setIsExpired(false);
			}

			setUser(record);
		};

		const unsubscribe = pb.authStore.onChange((_token, record) => syncUser(record));

		const completeRedirect = async () => {
			try {
				const result = await completeGoogleRedirect();
				const firebaseUser = result?.user ?? getFirebaseAuth().currentUser;

				if (firebaseUser?.emailVerified && alive && !pb.authStore.isValid) {
					const session = await exchangeFirebaseIdentity(firebaseUser);
					const record = session.record;
					if (!AccountAccessManager.hasAccess(record.created)) {
						window.localStorage.setItem(EXPIRED_ACCOUNT_KEY, 'true');
						setIsExpired(true);
						return;
					}

					window.localStorage.removeItem(EXPIRED_ACCOUNT_KEY);
					setIsExpired(false);
					pb.authStore.save(session.token, record);
				}
			} catch (error) {
				if (alive) {
					setAuthError(error instanceof Error ? error.message : 'Google sign-in could not be completed.');
				}
			} finally {
				if (alive) {
					setIsLoading(false);
				}
			}
		};

		syncUser(pb.authStore.record);
		void completeRedirect();

		return () => {
			alive = false;
			unsubscribe();
		};
	}, []);

	useEffect(() => {
		if (!user?.created) {
			return;
		}

		const expiresAt = AccountAccessManager.expiresAt(user.created);
		if (expiresAt === null) {
			return;
		}

		const timeout = window.setTimeout(() => {
			window.localStorage.setItem(EXPIRED_ACCOUNT_KEY, 'true');
			setIsExpired(true);
			pb.authStore.clear();
		}, Math.max(0, expiresAt - Date.now()));

		return () => window.clearTimeout(timeout);
	}, [user]);

	const markExpired = useCallback(() => {
		window.localStorage.setItem(EXPIRED_ACCOUNT_KEY, 'true');
		setIsExpired(true);
		pb.authStore.clear();
	}, []);

	const loginWithFirebaseUser = useCallback(async (firebaseUser: FirebaseUser) => {
		if (!firebaseUser.emailVerified) {
			throw new Error('Please verify your email address before signing in.');
		}

		let session: Awaited<ReturnType<typeof exchangeFirebaseIdentity>>;
		try {
			session = await exchangeFirebaseIdentity(firebaseUser);
		} catch (error) {
			if (error instanceof Error && error.message.startsWith('404 -')) {
				markExpired();
			}
			throw error;
		}

		if (!AccountAccessManager.hasAccess(session.record.created)) {
			markExpired();
			throw new Error('404 - The Academy page could not be found.');
		}

		window.localStorage.removeItem(EXPIRED_ACCOUNT_KEY);
		setIsExpired(false);
		setAuthError('');
		pb.authStore.save(session.token, session.record);
		return session.record;
	}, [markExpired]);

	const requestVerificationEmail = useCallback(async () => {
		const firebaseUser = getFirebaseAuth().currentUser;
		if (!firebaseUser || !firebaseUser.email) {
			throw new Error('Sign in to the email/password account before requesting verification.');
		}

		const idToken = await firebaseUser.getIdToken(true);
		const response = await fetch('/api/auth/verification-email', {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${idToken}`,
				'Content-Type': 'application/json',
			},
		});
		const result = await response.json() as { sent?: boolean; message?: string; error?: string };
		if (!response.ok) {
			throw new Error(result.error ?? 'Could not send the verification email.');
		}
		return result.sent === true;
	}, []);

	return useMemo(
		() => ({
			user,
			isAuthed: Boolean(user),
			isLoading,
			isExpired,
			authError,
			markExpired,
			loginWithGoogleUser: loginWithFirebaseUser,
			requestVerificationEmail,
			login: async (email: string, password: string) => {
				let credential;
				try {
					credential = await signInWithFirebaseEmail(email, password);
				} catch (error) {
					if (!['auth/user-not-found', 'auth/invalid-credential', 'auth/wrong-password'].includes(getFirebaseErrorCode(error))) {
						throw error;
					}

					let legacySession;
					try {
						legacySession = await pb.collection('users').authWithPassword(email, password);
					} catch (legacyError) {
						if (
							typeof legacyError === 'object'
							&& legacyError !== null
							&& 'status' in legacyError
							&& legacyError.status === 400
						) {
							throw new Error('The email address or password is incorrect.');
						}
						throw legacyError;
					}

					if (!AccountAccessManager.hasAccess(legacySession.record.created)) {
						markExpired();
						throw new Error('404 - The Academy page could not be found.');
					}

					try {
						await createFirebaseEmailAccount(email, password);
						try {
							await requestVerificationEmail();
						} catch (sendError) {
							const detail = sendError instanceof Error ? ` ${sendError.message}` : '';
							throw new Error(`Your existing account has moved to Firebase, but its verification email could not be sent. Please verify your email address and try resending.${detail}`);
						}
						throw new Error('Your existing account has moved to Firebase. Please verify your email address using the email we sent, then sign in again.');
					} finally {
						pb.authStore.clear();
					}
				}

				await credential.user.reload();
				if (!credential.user.emailVerified) {
					throw new Error('Please verify your email address before signing in.');
				}
				return loginWithFirebaseUser(credential.user);
			},
			signup: async (email: string, password: string) => {
				const credential = await createFirebaseEmailAccount(email, password);
				return credential.user;
			},
			logout: async () => {
				pb.authStore.clear();
				await signOutFirebase();
			},
		}),
		[user, isLoading, isExpired, authError, markExpired, loginWithFirebaseUser, requestVerificationEmail],
	);
}

export default useAuth;
