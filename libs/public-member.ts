import { MemberType } from './enums/member.enum';

export type PublicMemberCategory = 'programs' | 'articles' | 'followers' | 'followings';

export function publicMemberId(value: unknown): string | null {
	return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value) ? value.toLowerCase() : null;
}

export function publicMemberCategory(value: unknown, role: MemberType): PublicMemberCategory {
	if (value === 'articles' || value === 'followers' || value === 'followings') return value;
	if (value === 'programs' && role === MemberType.TRAINER) return value;
	return role === MemberType.TRAINER ? 'programs' : 'articles';
}
