import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { Button } from '@mui/material';
import { useReactiveVar } from '@apollo/client';
import { authErrorVar, authReadyVar, userVar } from '../../../apollo/store';
import { getAuthSessionId, updateUserInfo } from '../../auth';
import { publicMemberId } from '../../public-member';
import MemberFollowers from '../member/MemberFollowers';
import MemberFollowings from '../member/MemberFollowings';
import MemberSocialCounts from '../member/MemberSocialCounts';
import UserAccountNavigation from './UserAccountNavigation';

const MemberFollowPage = ({ direction }: { direction: 'followers' | 'followings' }) => {
	const { t } = useTranslation('member');
	const router = useRouter();
	const viewer = useReactiveVar(userVar);
	const ready = useReactiveVar(authReadyVar);
	const authError = useReactiveVar(authErrorVar);
	const memberId = publicMemberId(router.query.memberId === undefined ? viewer._id : router.query.memberId);
	return (
		<div id="member-follow-account">
			<Link className="member-people-back" href="/mypage">{t('My account')}</Link>
			{ready && !authError && viewer._id && viewer.memberType === 'USER' && <UserAccountNavigation active="My Network" />}
			{ready && !authError && memberId === viewer._id && <MemberSocialCounts key={`social:${viewer._id}:${getAuthSessionId()}`} />}
			{!ready || !router.isReady ? <p className="member-people-state" role="status">{t('Loading account')}</p> : authError ? (
				<div className="member-people-state" role="alert"><p>{t('Session error')}</p><Button onClick={() => void updateUserInfo()}>{t('Try again')}</Button></div>
			) : !viewer._id ? <div className="member-people-state"><p>{t('Account sign in')}</p><Link href={{ pathname: '/account/join', query: { referrer: `/mypage?category=${direction}` } }}>{t('Sign in')}</Link></div> : !memberId ? (
				<p className="member-people-state" role="alert">{t('Member not found')}</p>
			) : direction === 'followers' ? <MemberFollowers memberId={memberId} /> : <MemberFollowings memberId={memberId} />}
		</div>
	);
};

export default MemberFollowPage;
