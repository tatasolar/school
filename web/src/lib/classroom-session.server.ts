import { createHmac, timingSafeEqual } from 'node:crypto';
import { apiError } from '@/lib/api.server';

export const CLASSROOM_SESSION_MS = 60 * 60 * 1000;
const COOKIE_NAME = 'academy_classroom_session';
const COOKIE_PATH = '/api/';

type SessionPayload = {
	userId: string;
	startedAt: number;
	expiresAt: number;
};

const sessionSecret = (): string => {
	const secret = process.env.PB_ENCRYPTION_KEY;

	if (!secret) {
		throw new Error('PB_ENCRYPTION_KEY is required to secure classroom sessions.');
	}

	return secret;
};

const signatureFor = (payload: string): string =>
	createHmac('sha256', sessionSecret()).update(payload).digest('base64url');

const readCookie = (request: Request): string | null => {
	const cookieHeader = request.headers.get('cookie') ?? '';
	const cookie = cookieHeader.split(';').map(item => item.trim()).find(item => item.startsWith(`${COOKIE_NAME}=`));

	if (!cookie) return null;

	try {
		return decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1));
	} catch {
		return null;
	}
};

const decodeSession = (token: string): SessionPayload | null => {
	const [encodedPayload, providedSignature, ...extra] = token.split('.');

	if (!encodedPayload || !providedSignature || extra.length > 0) {
		return null;
	}

	const expected = Buffer.from(signatureFor(encodedPayload), 'base64url');
	const actual = Buffer.from(providedSignature, 'base64url');

	if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
		return null;
	}

	try {
		const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as Partial<SessionPayload>;

		if (
			typeof payload.userId !== 'string'
			|| !Number.isSafeInteger(payload.startedAt)
			|| !Number.isSafeInteger(payload.expiresAt)
			|| Number(payload.expiresAt) - Number(payload.startedAt) !== CLASSROOM_SESSION_MS
		) {
			return null;
		}

		return payload as SessionPayload;
	} catch {
		return null;
	}
};

export const createOrContinueClassroomSession = (request: Request, userId: string) => {
	const existing = readCookie(request);
	const existingPayload = existing ? decodeSession(existing) : null;

	if (existingPayload?.userId === userId && existingPayload.expiresAt > Date.now()) {
		return { session: existingPayload, cookie: null };
	}

	const startedAt = Date.now();
	const session = { userId, startedAt, expiresAt: startedAt + CLASSROOM_SESSION_MS };
	const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
	const token = `${payload}.${signatureFor(payload)}`;
	const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
	const secure = forwardedProto === 'https' || new URL(request.url).protocol === 'https:';
	const cookie = [
		`${COOKIE_NAME}=${encodeURIComponent(token)}`,
		`Max-Age=${Math.floor(CLASSROOM_SESSION_MS / 1000)}`,
		`Path=${COOKIE_PATH}`,
		'HttpOnly',
		'SameSite=Strict',
		...(secure ? ['Secure'] : []),
	].join('; ');

	return { session, cookie };
};

export const assertActiveClassroomSession = (request: Request, userId: string): SessionPayload => {
	const token = readCookie(request);
	const session = token ? decodeSession(token) : null;

	if (!session || session.userId !== userId) {
		throw apiError(409, 'Start a classroom session before chatting.');
	}

	if (session.expiresAt <= Date.now()) {
		throw apiError(410, 'Today’s AI tutoring session has concluded. The AI chat is unavailable until the next session.');
	}

	return session;
};
