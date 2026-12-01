import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { applyActionCode } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase.client';

type VerificationState = 'pending' | 'success' | 'error';

export default function VerifyEmail() {
	const location = useLocation();
	const [state, setState] = useState<VerificationState>('pending');
	const [message, setMessage] = useState('Confirming your email address…');

	useEffect(() => {
		const params = new URLSearchParams(location.search);
		const token = params.get('oobCode');

		if (!token || params.get('mode') !== 'verifyEmail') {
			setState('error');
			setMessage('This verification link is incomplete or invalid. Request a new email from the sign-in form.');
			return;
		}

		let active = true;
		setState('pending');
		setMessage('Confirming your email address…');
		applyActionCode(getFirebaseAuth(), token)
			.then(() => {
				if (active) {
					setState('success');
					setMessage('Your email is verified. Sign in to continue to your academy account.');
				}
			})
			.catch(() => {
				if (active) {
					setState('error');
					setMessage('This verification link is invalid or expired. Request a new verification email and try again.');
				}
			});

		return () => {
			active = false;
		};
	}, [location.search]);

	return (
		<main className="verification-page">
			<section className="verification-card glass" aria-live="polite">
				<span className="eyebrow">TATA POWER SOLAR ACADEMY</span>
				<h1>{state === 'success' ? 'Email verified' : state === 'error' ? 'Verification link issue' : 'Verifying your email'}</h1>
				<p>{message}</p>
				{state !== 'pending' && <Link className="primary" to="/">Return to the academy</Link>}
			</section>
		</main>
	);
}
