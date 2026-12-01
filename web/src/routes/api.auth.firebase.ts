import { randomBytes } from 'node:crypto';
import { apiError, json, withApi } from '@/lib/api.server';
import { getFirebaseAdminAuth } from '@/lib/firebase-admin.server';
import pocketbaseAdmin from '@/lib/pocketbase-client.server';
import { AccountAccessManager } from '@/lib/account-access';

type AcademyUser = {
	id: string;
	email: string;
	created: string;
	verified: boolean;
	[key: string]: unknown;
};

const findAcademyUser = async (email: string): Promise<AcademyUser | null> => {
	const result = await pocketbaseAdmin.listRecords<AcademyUser>('users', {
		filter: pocketbaseAdmin.filter('email = {:email}', { email }),
		perPage: 1,
	});

	return result.items[0] ?? null;
};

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
		return apiError(401, 'Google sign-in could not be verified. Please try again.');
	}

	if (
		!['google.com', 'password'].includes(identity.firebase?.sign_in_provider ?? '')
		|| identity.email_verified !== true
		|| typeof identity.email !== 'string'
	) {
		return apiError(403, 'Continue with a verified Google or email/password account.');
	}

	const email = identity.email.trim().toLowerCase();
	let record = await findAcademyUser(email);

	if (!record) {
		const password = randomBytes(32).toString('base64url');

		try {
			record = await pocketbaseAdmin.createRecord<AcademyUser>('users', {
				email,
				password,
				passwordConfirm: password,
				verified: true,
			});
		} catch (error) {
			record = await findAcademyUser(email);

			if (!record) {
				throw error;
			}
		}
	}

	const expiresAt = AccountAccessManager.expiresAt(record.created);

	if (expiresAt === null || expiresAt <= Date.now()) {
		return apiError(404, 'The Academy page could not be found.');
	}

	if (!record.verified) {
		record = await pocketbaseAdmin.updateRecord<AcademyUser>('users', record.id, { verified: true });
	}

	const durationSeconds = Math.floor((expiresAt - Date.now()) / 1000);
	const impersonated = await pocketbaseAdmin.impersonateRecord<AcademyUser>(
		'users',
		record.id,
		durationSeconds,
	);

	const adminUid = process.env.FIREBASE_ADMIN_UID?.trim();
	const isGoogleAdmin = Boolean(adminUid)
		&& identity.uid === adminUid
		&& identity.firebase?.sign_in_provider === 'google.com';

	return json({ token: impersonated.token, record: impersonated.record, isAdmin: isGoogleAdmin });
});
