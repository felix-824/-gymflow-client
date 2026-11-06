import React, { useState } from 'react';
import { useQuery, useReactiveVar } from '@apollo/client';
import { GET_MEMBER_FOLLOWINGS } from '../../../apollo/user/query';
import { authErrorVar, authReadyVar, userVar } from '../../../apollo/store';
import { getAuthSessionId } from '../../auth';
import { publicMemberId } from '../../public-member';
import { Followings } from '../../types/follow/follow';
import MemberPeopleList, { MemberPeopleProps } from './MemberPeopleList';

function FollowingsContent(props: MemberPeopleProps & { ready: boolean; authError: string }) {
	const [page, setPage] = useState(1);
	const { data, loading, error, refetch } = useQuery<{ getMemberFollowings: Followings }>(GET_MEMBER_FOLLOWINGS, {
		variables: { input: { page, limit: 5, search: { followerId: props.memberId } } },
		skip: !props.ready || Boolean(props.authError) || !publicMemberId(props.memberId),
		fetchPolicy: 'no-cache',
		notifyOnNetworkStatusChange: true,
		context: { handleErrorLocally: true, queryDeduplication: false },
	});
	const result = data?.getMemberFollowings;
	const waiting = !props.ready || loading;
	return <MemberPeopleList {...props} direction="followings" page={page} onPage={setPage} loading={waiting} error={Boolean(props.authError || error || (!waiting && !result))} rows={result?.list.map(row => ({ id: row._id, person: row.followingData, meFollowed: row.meFollowed, meLiked: row.meLiked }))} total={result?.metaCounter?.[0]?.total ?? 0} refetch={() => refetch()} />;
}

const MemberFollowings = (props: MemberPeopleProps) => {
	const viewer = useReactiveVar(userVar);
	const ready = useReactiveVar(authReadyVar);
	const authError = useReactiveVar(authErrorVar);
	return <FollowingsContent key={`${props.memberId}:${viewer._id}:${getAuthSessionId()}:${ready}:${authError}`} {...props} ready={ready} authError={authError} />;
};

export default MemberFollowings;
