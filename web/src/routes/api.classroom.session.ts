import { json, withApi } from '@/lib/api.server';
import { createOrContinueClassroomSession } from '@/lib/classroom-session.server';
import { resolveChatUserId } from '@/lib/integrated-ai.server';

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') {
		return json({ error: 'Method not allowed' }, { status: 405 });
	}

	const userId = await resolveChatUserId(request);

	if (!userId) {
		return json({ error: 'Sign in to begin a classroom session.' }, { status: 401 });
	}

	const { session, cookie } = createOrContinueClassroomSession(request, userId);
	const headers = new Headers();

	if (cookie) {
		headers.append('Set-Cookie', cookie);
	}

	return json({ startedAt: session.startedAt, expiresAt: session.expiresAt }, { headers });
});
