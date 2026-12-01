import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const getFirebaseAdminAuth = () => {
	const projectId = process.env.FIREBASE_PROJECT_ID || 'tpscl-4b366';
	const app = getApps().find(existing => existing.name === 'academy-auth-admin')
		?? initializeApp({ projectId }, 'academy-auth-admin');

	return getAuth(app);
};
