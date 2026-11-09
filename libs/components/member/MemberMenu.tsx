import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslation } from 'next-i18next';
import { useMutation, useReactiveVar } from '@apollo/client';
import { Button } from '@mui/material';
import { SUBSCRIBE, UNSUBSCRIBE } from '../../../apollo/user/mutation';
import { authReadyVar, userVar } from '../../../apollo/store';
import { PublicMember } from '../../types/member/member';
import { MemberType } from '../../enums/member.enum';
import { REACT_APP_API_URL } from '../../config';
import { sweetErrorHandling, sweetTopSmallSuccessAlert } from '../../sweetAlert';

interface MemberMenuProps {
	member: PublicMember;
	refreshing: boolean;
	onFollowChange: () => Promise<unknown>;
}

const MemberMenu = ({ member, refreshing, onFollowChange }: MemberMenuProps) => {
	const { t } = useTranslation('member');
	const user = useReactiveVar(userVar);
	const authReady = useReactiveVar(authReadyVar);
	const [busy, setBusy] = useState(false);
	const [failedImage, setFailedImage] = useState('');
	const [subscribe] = useMutation(SUBSCRIBE);
	const [unsubscribe] = useMutation(UNSUBSCRIBE);
	const self = user._id === member._id;
	const followed = Boolean(member.meFollowed?.[0]?.myFollowing);
	const name = member.memberFullName?.trim() || member.memberNick;
	const configuredImage = member.memberImage?.trim();
	const image = configuredImage
		? /^https?:\/\//i.test(configuredImage) ? configuredImage : `${REACT_APP_API_URL}/${configuredImage.replace(/^\//, '')}`
		: '';
	const counts = [
		{ category: 'followers', label: 'Followers', value: member.memberFollowers },
		{ category: 'followings', label: 'Following', value: member.memberFollowings },
		{ category: 'articles', label: 'Articles', value: member.memberArticles },
		...(member.memberType === MemberType.TRAINER ? [{ category: 'programs', label: 'Programs', value: member.memberPrograms }] : []),
	];

	const changeFollow = async () => {
		if (busy || refreshing || self) return;
		try {
			if (!user._id) throw new Error(t('Sign in required'));
			setBusy(true);
			await (followed ? unsubscribe : subscribe)({ variables: { input: member._id }, context: { handleErrorLocally: true } });
			await onFollowChange();
			await sweetTopSmallSuccessAlert(t(followed ? 'Unfollowed' : 'Followed'), 800);
		} catch (err) {
			await sweetErrorHandling({ message: t(user._id ? 'Member update error' : 'Sign in required') });
		} finally {
			setBusy(false);
		}
	};

	return (
		<header className="public-member-identity">
			<div className="public-member-person">
				<Image unoptimized className="public-member-avatar" src={image && image !== failedImage ? image : '/img/profile/defaultUser.svg'} onError={() => setFailedImage(image)} alt={t('Profile photo', { name })} width={104} height={104} />
				<div className="public-member-name">
					<p className="public-member-role">{t(member.memberType === MemberType.TRAINER ? 'Trainer' : 'Member')}</p>
					<h1>{name}</h1>
					{name !== member.memberNick && <p className="public-member-handle">@{member.memberNick}</p>}
				</div>
				<div className="public-member-action">
					{self ? <Link href="/mypage" className="public-member-account">{t('My account')}</Link> : (
						<Button className={followed ? 'public-member-unfollow' : 'public-member-follow'} variant={followed ? 'outlined' : 'contained'} disableElevation disabled={!authReady || busy || refreshing} aria-busy={busy} onClick={() => void changeFollow()}>
							{t(busy ? 'Updating' : followed ? 'Unfollow' : 'Follow')}
						</Button>
					)}
				</div>
			</div>
			{member.memberDesc?.trim() && <p className="public-member-bio">{member.memberDesc.trim()}</p>}
			<nav className="public-member-counts" aria-label={t('Member statistics')}>
				{counts.map(({ category, label, value }) => (
					<Link passHref key={category} href={{ pathname: '/member', query: { memberId: member._id, category } }} scroll={false}>
						{typeof value === 'number' && <strong>{value.toLocaleString()}</strong>}<span>{t(label)}</span>
					</Link>
				))}
			</nav>
		</header>
	);
};

export default MemberMenu;
