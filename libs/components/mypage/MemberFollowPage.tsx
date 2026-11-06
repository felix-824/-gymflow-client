import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Button } from '@mui/material';
import { useReactiveVar } from '@apollo/client';
import { authErrorVar, authReadyVar, userVar } from '../../../apollo/store';
import { updateUserInfo } from '../../auth';
import { publicMemberId } from '../../public-member';
import MemberFollowers from '../member/MemberFollowers';
import MemberFollowings from '../member/MemberFollowings';

const MemberFollowPage = ({ direction }: { direction: 'followers' | 'followings' }) => {
	const router = useRouter();
	const viewer = useReactiveVar(userVar);
	const ready = useReactiveVar(authReadyVar);
	const authError = useReactiveVar(authErrorVar);
	const memberId = publicMemberId(router.query.memberId === undefined ? viewer._id : router.query.memberId);
	return (
		<div id="member-follow-account">
			<Link className="member-people-back" href="/mypage">My account</Link>
			{!ready || !router.isReady ? <p className="member-people-state" role="status">Loading account…</p> : authError ? (
				<div className="member-people-state" role="alert"><p>We couldn’t restore your session.</p><Button onClick={() => void updateUserInfo()}>Try again</Button></div>
			) : !viewer._id ? <div className="member-people-state"><p>Please sign in to view your account.</p><Link href={{ pathname: '/account/join', query: { referrer: `/mypage?category=${direction}` } }}>Sign in</Link></div> : !memberId ? (
				<p className="member-people-state" role="alert">This member could not be found.</p>
			) : direction === 'followers' ? <MemberFollowers memberId={memberId} /> : <MemberFollowings memberId={memberId} />}
		</div>
	);
};

export default MemberFollowPage;
