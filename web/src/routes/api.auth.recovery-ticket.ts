import { randomBytes } from 'node:crypto';
import { apiError, json, readJsonBody, withApi } from '@/lib/api.server';

const AGENT_WHATSAPP = '917001699081';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') {
		return apiError(405, 'Method not allowed');
	}

	const body = await readJsonBody<{ email?: unknown }>(request);
	const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

	if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
		return apiError(400, 'Enter a valid account email address.');
	}

	const reference = randomBytes(8).toString('hex').toUpperCase();
	const message = [
		'Hello, I need help recovering access to my Solar Academy account.',
		`Account email: ${email}`,
		`Support request reference: ${reference}`,
		`Academy: ${new URL(request.url).origin}`,
		'Please verify my identity before assisting. This reference does not grant account access or reset my password.',
	].join('\n');
	const whatsappUrl = new URL(`https://wa.me/${AGENT_WHATSAPP}`);
	whatsappUrl.searchParams.set('text', message);

	return json({ reference, whatsappUrl: whatsappUrl.toString() });
});
