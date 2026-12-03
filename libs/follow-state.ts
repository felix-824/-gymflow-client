import { initializeApollo } from '../apollo/client';
import { GET_MY_MEMBER } from '../apollo/user/query';
import { authErrorVar, authReadyVar, userVar } from '../apollo/store';
import { getAuthGeneration, getAuthSessionId } from './auth';
import { OwnerMember } from './types/member/member';

let refreshSequence = 0;

// This owner read never records a profile View. Apply only authoritative social
// counters so a background refresh cannot replace profile fields or form drafts.
export async function refreshFollowViewer(): Promise<void> {
	const viewer = userVar();
	const session = getAuthSessionId();
	const generation = getAuthGeneration();
	const sequence = ++refreshSequence;
	if (!authReadyVar() || authErrorVar() || !viewer._id) throw new Error('Follow viewer unavailable');
	const { data } = await initializeApollo().query<{ getMyMember: OwnerMember }>({
		query: GET_MY_MEMBER,
		fetchPolicy: 'no-cache',
		context: { handleErrorLocally: true, queryDeduplication: false },
	});
	const member = data?.getMyMember;
	if (generation !== getAuthGeneration() || session !== getAuthSessionId() || userVar()._id !== viewer._id ||
		!authReadyVar() || authErrorVar() || !member || member._id !== viewer._id ||
		member.memberType !== viewer.memberType || member.memberStatus !== 'ACTIVE' ||
		!Number.isInteger(member.memberFollowers) || member.memberFollowers! < 0 ||
		!Number.isInteger(member.memberFollowings) || member.memberFollowings! < 0) {
		throw new Error('Follow viewer changed or receipt unavailable');
	}
	if (sequence === refreshSequence)
		userVar({ ...userVar(), memberFollowers: member.memberFollowers, memberFollowings: member.memberFollowings });
}
