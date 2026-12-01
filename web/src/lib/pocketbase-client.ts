import PocketBase from 'pocketbase';

const POCKETBASE_API_URL = '/hcgi/platform';

const pocketbaseClient = new PocketBase(POCKETBASE_API_URL);

function createGoogleOAuthClient() {
	if (typeof window === 'undefined') {
		throw new Error('Google sign-in is only available in a browser.');
	}

	return new PocketBase(window.location.origin);
}

export default pocketbaseClient;

export { createGoogleOAuthClient, pocketbaseClient, POCKETBASE_API_URL };
