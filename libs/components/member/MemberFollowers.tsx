import React, { useState } from 'react';
import { useQuery, useReactiveVar } from '@apollo/client';
import { GET_MEMBER_FOLLOWERS } from '../../../apollo/user/query';
import { authErrorVar, authReadyVar, userVar } from '../../../apollo/store';
import { getAuthSessionId } from '../../auth';
import { publicMemberId } from '../../public-member';
import { Followers } from '../../types/follow/follow';
import MemberPeopleList, { MemberPeopleProps } from './MemberPeopleList';

function FollowersContent(props: MemberPeopleProps & { ready: boolean; authError: string }) {
	const [page, setPage] = useState(1);
	const { data, loading, error, refetch } = useQuery<{ getMemberFollowers: Followers }>(GET_MEMBER_FOLLOWERS, {
		variables: { input: { page, limit: 5, search: { followingId: props.memberId } } },
		skip: !props.ready || Boolean(props.authError) || !publicMemberId(props.memberId),
		fetchPolicy: 'no-cache',
		notifyOnNetworkStatusChange: true,
		context: { handleErrorLocally: true, queryDeduplication: false },
	});
	const result = data?.getMemberFollowers;
	const waiting = !props.ready || loading;
	return <MemberPeopleList {...props} direction="followers" page={page} onPage={setPage} loading={waiting} error={Boolean(props.authError || error || (!waiting && !result))} rows={result?.list.map(row => ({ id: row._id, person: row.followerData, meFollowed: row.meFollowed, meLiked: row.meLiked }))} total={result?.metaCounter?.[0]?.total ?? 0} refetch={() => refetch()} />;
}

const MemberFollowers = (props: MemberPeopleProps) => {
	const viewer = useReactiveVar(userVar);
	const ready = useReactiveVar(authReadyVar);
	const authError = useReactiveVar(authErrorVar);
	return <FollowersContent key={`${props.memberId}:${viewer._id}:${getAuthSessionId()}:${ready}:${authError}`} {...props} ready={ready} authError={authError} />;
};

export default MemberFollowers;
