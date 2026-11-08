/** Detail reads handle only the exact public unavailable messages for their operation. */
export type DetailOperation = 'program' | 'gym' | 'member' | 'trainer' | 'article';

export function normalizeDetailId(value: unknown): string | null {
	return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value) ? value.toLowerCase() : null;
}

export function matchesDetailId(value: unknown, id: string | null): boolean {
	return Boolean(id && normalizeDetailId(value) === id);
}

export function detailErrorState(error: unknown, operation: DetailOperation): 'unavailable' | 'error' {
	const failure = error as { networkError?: unknown; graphQLErrors?: { message?: unknown }[] } | null;
	const message = {
		program: 'Program not found',
		gym: 'Gym not found',
		member: 'No data found!',
		trainer: 'No data found!',
		article: 'No data found!',
	}[operation];
	return failure &&
		!failure.networkError &&
		Array.isArray(failure.graphQLErrors) &&
		failure.graphQLErrors.length > 0 &&
		failure.graphQLErrors.every((item) => item?.message === message)
		? 'unavailable'
		: 'error';
}
