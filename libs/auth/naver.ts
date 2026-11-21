import { REACT_APP_API_URL } from '../config';
export { googleCompletionRedirect as naverCompletionRedirect } from './google';

export type NaverCompletionError =
	| 'NAVER_NICK_TAKEN' | 'NAVER_PHONE_TAKEN' | 'NAVER_IDENTITY_LINKED'
	| 'NAVER_EXPIRED' | 'NAVER_INPUT' | 'NAVER_FAILED';
const codes: NaverCompletionError[] = [
	'NAVER_NICK_TAKEN', 'NAVER_PHONE_TAKEN', 'NAVER_IDENTITY_LINKED', 'NAVER_EXPIRED', 'NAVER_INPUT',
];
export async function naverAccountRequest(
	action: 'onboarding' | 'complete', input?: { memberNick: string; memberPhone: string },
): Promise<{ redirect?: string }> {
	const response = await fetch(REACT_APP_API_URL + '/auth/naver/' + action, {
		method: action === 'complete' ? 'POST' : 'GET', credentials: 'include',
		headers: { 'Content-Type': 'application/json', 'Apollo-Require-Preflight': 'true' },
		...(input ? { body: JSON.stringify(input) } : {}),
	});
	const result = await response.json();
	if (!response.ok) throw Object.assign(new Error('Naver sign-in could not be completed'), {
		code: codes.includes(result.code) ? result.code : 'NAVER_FAILED',
	});
	return result;
}
export function naverCompletionError(error: unknown): NaverCompletionError {
	const code = (error as { code?: NaverCompletionError })?.code;
	return code && codes.includes(code) ? code : 'NAVER_FAILED';
}
