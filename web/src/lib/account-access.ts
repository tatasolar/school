export class AccountAccessManager {
	static readonly accessDays = 15;
	static readonly accessDurationMs = AccountAccessManager.accessDays * 24 * 60 * 60 * 1000;

	static expiresAt(created: string | Date | undefined): number | null {
		if (!created) {
			return null;
		}

		const createdAt = typeof created === 'string' ? Date.parse(created) : created.getTime();

		return Number.isFinite(createdAt) ? createdAt + AccountAccessManager.accessDurationMs : null;
	}

	static hasAccess(created: string | Date | undefined, now = Date.now()): boolean {
		const expiry = AccountAccessManager.expiresAt(created);

		return expiry !== null && now < expiry;
	}

	static isExpired(created: string | Date | undefined, now = Date.now()): boolean {
		const expiry = AccountAccessManager.expiresAt(created);

		return expiry === null || now >= expiry;
	}
}

export const ACCOUNT_ACCESS_DAYS = AccountAccessManager.accessDays;
export const ACCOUNT_ACCESS_MS = AccountAccessManager.accessDurationMs;

export function hasAccountAccess(created: string | Date | undefined): boolean {
	return AccountAccessManager.hasAccess(created);
}
