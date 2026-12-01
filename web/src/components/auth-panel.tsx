import { useState, type FormEvent } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { imageAssets } from '@/data/image-assets';
import { useAuth } from '@/hooks/use-auth';
import { beginGoogleSignIn } from '@/lib/firebase.client';

export function AuthPanel({ onClose }: { onClose: () => void }) {
	const auth = useAuth();
	const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState('');
	const [verificationEmail, setVerificationEmail] = useState('');
	const [recoveryEmail, setRecoveryEmail] = useState('');
	const [recoveryUrl, setRecoveryUrl] = useState('');

	async function signInWithGoogle() {
		setBusy(true);
		setMessage('');

		try {
			const firebaseUser = await beginGoogleSignIn();

			if (firebaseUser) {
				await auth.loginWithGoogleUser(firebaseUser);
				onClose();
			}
		} catch (error) {
			if (
				typeof error === 'object'
				&& error !== null
				&& 'code' in error
				&& error.code === 'auth/unauthorized-domain'
			) {
				setMessage(
					`Google sign-in is not enabled for ${window.location.hostname}. Add this exact host to Firebase Console → Authentication → Settings → Authorized domains.`,
				);
			} else {
				setMessage(error instanceof Error ? error.message : 'Google sign-in could not be completed.');
			}
		} finally {
			setBusy(false);
		}
	}

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const email = String(form.get('email'));
		const password = String(form.get('password'));
		setBusy(true);
		setMessage('');

		try {
			if (mode === 'signup') {
				await auth.signup(email, password);
				setVerificationEmail(email);
				const sent = await auth.requestVerificationEmail();
				setMessage(sent
					? 'Account created. Check your inbox to verify your email before signing in.'
					: 'This email is already verified. You can sign in.');
			} else {
				await auth.login(email, password);
				onClose();
			}
		} catch (error) {
			if (
				typeof error === 'object'
				&& error !== null
				&& 'code' in error
				&& error.code === 'auth/email-already-in-use'
			) {
				setMessage('An account with this email already exists. Sign in, or use Forgot password to contact the support agent.');
			} else if (
				mode === 'login'
				&& error instanceof Error
				&& error.message.toLowerCase().includes('verify your email')
			) {
				setVerificationEmail(email);
				setMessage(error.message);
			} else {
				setMessage(error instanceof Error ? error.message : 'Unable to continue. Please try again.');
			}
		} finally {
			setBusy(false);
		}
	}

	async function createRecoveryRequest(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setMessage('');
		setRecoveryUrl('');

		try {
			const response = await fetch('/api/auth/recovery-ticket', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ email: recoveryEmail }),
			});
			const result = await response.json() as { whatsappUrl?: string; error?: string };

			if (!response.ok || !result.whatsappUrl) {
				throw new Error(result.error ?? 'Could not prepare the WhatsApp recovery request.');
			}

			setRecoveryUrl(result.whatsappUrl);
			setMessage('Your recovery request is ready. The reference does not sign you in; the agent will verify your identity before helping.');
		} catch (error) {
			setMessage(error instanceof Error ? error.message : 'Could not prepare the WhatsApp recovery request.');
		} finally {
			setBusy(false);
		}
	}

	async function resendVerification() {
		setBusy(true);
		setMessage('');

		try {
			const sent = await auth.requestVerificationEmail();
			setMessage(sent
				? 'A new verification email was sent. Check your inbox and spam folder.'
				: 'This email is already verified. You can sign in.');
		} catch (error) {
			setMessage(error instanceof Error
				? `Could not send the verification email: ${error.message}`
				: 'Could not send the verification email. Check the SMTP settings and try again.');
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop">
			<section className="auth-panel glass" role="dialog" aria-modal="true" aria-label="Academy account">
				<button className="close" aria-label="Close" onClick={onClose}><X size={20} /></button>
				<img className="auth-logo" src={imageAssets.logo.src} alt="Tata Power Solar rooftop authorized channel partner" />
				<h2>
					{mode === 'signup'
						? 'Your solar journey starts here.'
						: mode === 'reset'
							? 'Contact an agent for help.'
							: 'Welcome to the academy.'}
				</h2>
				<p>
					{mode === 'reset'
						? 'Enter your account email to prepare a WhatsApp recovery request. The agent will verify your identity; this does not create a sign-in or password-reset link.'
						: 'One account. Five experts. A new way to learn.'}
				</p>

				{mode === 'reset' ? (
					<>
						<form onSubmit={event => void createRecoveryRequest(event)}>
							<label>
								Email address
								<input
									name="recoveryEmail"
									type="email"
									required
									autoComplete="email"
									maxLength={254}
									value={recoveryEmail}
									onChange={event => setRecoveryEmail(event.target.value)}
									placeholder="you@example.com"
								/>
							</label>
							<button className="primary" disabled={busy}>
								{busy ? 'Preparing request…' : 'Prepare WhatsApp request'}
							</button>
						</form>
						{recoveryUrl && (
							<a className="primary whatsapp-contact" href={recoveryUrl} target="_blank" rel="noreferrer">
								Contact agent on WhatsApp <ArrowUpRight size={17} />
							</a>
						)}
					</>
				) : (
					<form onSubmit={event => void submit(event)}>
						<label>
							Email address
							<input name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
						</label>
						<label>
							Password
							<input
								name="password"
								type="password"
								minLength={8}
								required
								autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
								placeholder="At least 8 characters"
							/>
						</label>
						<button className="primary" disabled={busy}>
							{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
						</button>
						<div className="auth-divider"><span>or continue with</span></div>
						<button className="google-signin" type="button" disabled={busy} onClick={() => void signInWithGoogle()}>
							<svg aria-hidden="true" viewBox="0 0 24 24">
								<path fill="#4285F4" d="M21.35 12.23c0-.72-.06-1.42-.18-2.1H12v3.97h5.24a4.48 4.48 0 0 1-1.95 2.94v2.45h3.16c1.85-1.7 2.9-4.2 2.9-7.26Z" />
								<path fill="#34A853" d="M12 21.75c2.64 0 4.85-.88 6.46-2.38l-3.16-2.45c-.88.59-2 .94-3.3.94-2.54 0-4.7-1.72-5.47-4.04H3.27v2.53A9.75 9.75 0 0 0 12 21.75Z" />
								<path fill="#FBBC05" d="M6.53 13.82a5.86 5.86 0 0 1 0-3.64V7.65H3.27a9.75 9.75 0 0 0 0 8.7l3.26-2.53Z" />
								<path fill="#EA4335" d="M12 6.14c1.44 0 2.73.5 3.75 1.49l2.82-2.82C16.84 3.2 14.63 2.25 12 2.25a9.75 9.75 0 0 0-8.73 5.4l3.26 2.53C7.3 7.86 9.46 6.14 12 6.14Z" />
							</svg>
							Continue with Google
						</button>
					</form>
				)}

				{message && <p role="status">{message}</p>}
				{verificationEmail && mode !== 'reset' && (
					<button className="verification-resend" type="button" disabled={busy} onClick={() => void resendVerification()}>
						{busy ? 'Sending…' : 'Resend verification email'}
					</button>
				)}
				<div className="button-row">
					{mode !== 'reset' ? (
						<>
							<button
								onClick={() => {
									setMode(mode === 'signup' ? 'login' : 'signup');
									setMessage('');
								}}
							>
								{mode === 'signup' ? 'Already a member? Sign in' : 'Create an account'}
							</button>
							<button onClick={() => { setMode('reset'); setMessage(''); }}>Forgot password?</button>
						</>
					) : (
						<button onClick={() => { setMode('login'); setMessage(''); }}>Back to sign in</button>
					)}
				</div>
				<small className="account-access-note">New accounts include 15 days of access from registration.</small>
			</section>
		</div>
	);
}
