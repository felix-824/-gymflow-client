import { isActiveAdmin } from './admin-workspace';
import type { UserProfile } from './types/customJwtPayload';

export function safeAuthDestination(referrer: unknown): string {
	if (typeof referrer !== 'string' || !referrer.startsWith('/') || referrer.startsWith('//')) return '/';
	// Backslashes/control characters can turn an apparent local URL into an external destination.
	if (
		/[\\\u0000-\u001f\u007f]/.test(referrer) ||
		/%(?:5c|0[0-9a-f]|1[0-9a-f]|7f)/i.test(referrer) ||
		/^\/%2f/i.test(referrer)
	)
		return '/';
	return referrer;
}

export function roleAuthDestination(referrer: unknown, user: Partial<UserProfile>): string {
	const destination = safeAuthDestination(referrer);
	if (!isActiveAdmin(user)) return destination;
	// URL parsing normalizes dot segments before checking the Admin path boundary.
	const pathname = new URL(destination, 'https://gymflow.invalid').pathname;
	return pathname === '/_admin' || pathname.startsWith('/_admin/') ? destination : '/_admin';
}

export function authErrorMessage(error: unknown, connectionMessage: string, fallback: string): string {
	const failure = error as {
		networkError?: unknown;
		message?: string;
		graphQLErrors?: { message?: string; extensions?: { originalError?: { message?: string | string[] } } }[];
	} | null;
	const messages = failure?.graphQLErrors?.flatMap((item) => {
		const validation = item.extensions?.originalError?.message;
		return validation ? (Array.isArray(validation) ? validation : [validation]) : item.message ? [item.message] : [];
	});
	if (messages?.length) return messages.join(' ');
	if (failure?.networkError) return connectionMessage;
	return failure?.message || fallback;
}

export function accountAuthErrorKind(error: unknown): 'network' | 'credentials' | 'duplicate' | 'unknown' {
	const failure = error as {
		networkError?: unknown;
		message?: string;
		graphQLErrors?: { message?: string; extensions?: { originalError?: { message?: string | string[] } } }[];
	} | null;
	if (failure?.networkError) return 'network';
	const messages = failure?.graphQLErrors?.flatMap((item) => {
		const validation = item.extensions?.originalError?.message;
		return validation ? (Array.isArray(validation) ? validation : [validation]) : item.message ? [item.message] : [];
	});
	const candidates = messages?.length ? messages : failure?.message ? [failure.message] : [];
	if (candidates.length && candidates.every((message) =>
		message === 'Wrong password, try again!' || message === 'No member with that member nick!',
	)) return 'credentials';
	if (candidates.length && candidates.every((message) => message === 'Already used member nick or phone!'))
		return 'duplicate';
	return 'unknown';
}

export function accountAuthErrorMessage(
	error: unknown,
	connectionMessage: string,
	fallback: string,
	messages: Partial<Record<'credentials' | 'duplicate', string>> = {},
): string {
	const kind = accountAuthErrorKind(error);
	return kind === 'network' ? connectionMessage : kind === 'unknown' ? fallback : messages[kind] || fallback;
}
