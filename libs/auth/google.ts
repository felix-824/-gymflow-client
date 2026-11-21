import { REACT_APP_API_URL } from '../config';

export type GoogleCompletionError =
	| 'GOOGLE_NICK_TAKEN'
	| 'GOOGLE_PHONE_TAKEN'
	| 'GOOGLE_IDENTITY_LINKED'
	| 'GOOGLE_EXPIRED'
	| 'GOOGLE_INPUT'
	| 'GOOGLE_FAILED';
const codes: GoogleCompletionError[] = [
	'GOOGLE_NICK_TAKEN',
	'GOOGLE_PHONE_TAKEN',
	'GOOGLE_IDENTITY_LINKED',
	'GOOGLE_EXPIRED',
	'GOOGLE_INPUT',
];

export async function googleAccountRequest(
	action: 'onboarding' | 'complete',
	input?: { memberNick: string; memberPhone: string },
): Promise<{ redirect?: string }> {
	const response = await fetch(REACT_APP_API_URL + '/auth/google/' + action, {
		method: action === 'complete' ? 'POST' : 'GET',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', 'Apollo-Require-Preflight': 'true' },
		...(input ? { body: JSON.stringify(input) } : {}),
	});
	const result = await response.json();
	if (!response.ok)
		throw Object.assign(new Error('Google sign-in could not be completed'), {
			code: codes.includes(result.code) ? result.code : 'GOOGLE_FAILED',
		});
	return result;
}

export function googleCompletionError(error: unknown): GoogleCompletionError {
	const code = (error as { code?: GoogleCompletionError })?.code;
	return code && codes.includes(code) ? code : 'GOOGLE_FAILED';
}

// Completion redirects may target only the current frontend origin and the existing join page.
export function googleCompletionRedirect(value: unknown, origin: string): string {
	if (typeof value !== 'string') throw new Error('Invalid Google completion');
	const url = new URL(value);
	if (
		url.origin !== origin ||
		!/^\/(?:kr\/|ru\/)?account\/join$/.test(url.pathname) ||
		url.searchParams.get('oauth') !== 'success'
	)
		throw new Error('Invalid Google completion');
	return url.toString();
}
