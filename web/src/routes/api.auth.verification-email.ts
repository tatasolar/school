import { apiError, json, withApi } from '@/lib/api.server';
import { getFirebaseAdminAuth } from '@/lib/firebase-admin.server';
import verificationTemplate from '@/verification-email.html?raw';

const escapeHtml = (value: string) => value
	.replace(/&/g, '&amp;')
	.replace(/</g, '&lt;')
	.replace(/>/g, '&gt;')
	.replace(/"/g, '&quot;')
	.replace(/'/g, '&#039;');

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') {
		return apiError(405, 'Method not allowed');
	}

	const authorization = request.headers.get('authorization') ?? '';
	const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
	if (!token || token.length > 8192) {
		return apiError(401, 'A valid Firebase sign-in token is required.');
	}

	let identity;
	try {
		identity = await getFirebaseAdminAuth().verifyIdToken(token, true);
	} catch {
		return apiError(401, 'Firebase sign-in could not be verified.');
	}

	if (
		identity.firebase?.sign_in_provider !== 'password'
		|| typeof identity.email !== 'string'
	) {
		return apiError(403, 'Email verification can only be sent for an email/password account.');
	}
	if (identity.email_verified) {
		return json({ sent: false, message: 'This email address is already verified.' });
	}

	const apiKey = process.env.SMTP2GO_API_KEY || process.env.Smtp2go || process.env['Email-api'];
	const sender = process.env.SMTP2GO_FROM;
	const continueUrl = process.env.FIREBASE_VERIFY_CONTINUE_URL || 'http://localhost:3000/verify-email';
	if (!apiKey || !sender) {
		return apiError(503, 'Email verification is not configured. Set SMTP2GO_API_KEY and SMTP2GO_FROM on the server.');
	}

	const firebase = getFirebaseAdminAuth();
	const generatedLink = await firebase.generateEmailVerificationLink(identity.email, {
		url: continueUrl,
		handleCodeInApp: true,
	});
	const generatedUrl = new URL(generatedLink);
	const nestedLink = generatedUrl.searchParams.get('link');
	const actionUrl = nestedLink ? new URL(nestedLink) : generatedUrl;
	const oobCode = actionUrl.searchParams.get('oobCode');
	if (!oobCode) {
		throw new Error('Firebase did not return an email verification action code.');
	}

	const verificationUrl = new URL(continueUrl);
	verificationUrl.searchParams.set('mode', 'verifyEmail');
	verificationUrl.searchParams.set('oobCode', oobCode);
	const safeEmail = escapeHtml(identity.email);
	const htmlBody = verificationTemplate
		.replaceAll('{{VERIFY_URL}}', escapeHtml(verificationUrl.toString()))
		.replaceAll('{{EMAIL}}', safeEmail);
	const textBody = `Confirm your email address (${identity.email}) by opening this link: ${verificationUrl.toString()}\n\nIf you did not create this account, ignore this email.`;
	const emailApiUrl = process.env.SMTP2GO_API_URL || 'https://api.smtp2go.com/v3/email/send';
	const emailResponse = await fetch(emailApiUrl, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'X-Smtp2go-Api-Key': apiKey,
		},
		body: JSON.stringify({
			sender,
			to: [identity.email],
			subject: 'Verify your email address',
			html_body: htmlBody,
			text_body: textBody,
			custom_headers: [{ header: 'Reply-To', value: sender }],
		}),
		signal: AbortSignal.timeout(15000),
	});

	if (!emailResponse.ok) {
		return apiError(502, 'The verification email could not be sent. Check the SMTP2GO sender and API configuration.');
	}

	const result = await emailResponse.json() as { data?: { succeeded?: number } };
	if (typeof result.data?.succeeded === 'number' && result.data.succeeded < 1) {
		return apiError(502, 'SMTP2GO did not accept the verification email.');
	}

	return json({ sent: true });
});
