import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { Button, IconButton, Pagination } from '@mui/material';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import { useMutation, useReactiveVar } from '@apollo/client';
import { LIKE_TARGET_MEMBER, SUBSCRIBE, UNSUBSCRIBE } from '../../../apollo/user/mutation';
import { authErrorVar, authReadyVar, userVar } from '../../../apollo/store';
import { getAuthSessionId } from '../../auth';
import { REACT_APP_API_URL } from '../../config';
import { PublicMember } from '../../types/member/member';
import { MeFollowed } from '../../types/follow/follow';
import { MeLiked } from '../../types/program/program';

export interface MemberPeopleProps {
	memberId: string;
	embedded?: boolean;
	onChange?: () => Promise<unknown>;
}

interface PersonEntry {
	id: string;
	person?: PublicMember;
	meFollowed?: MeFollowed[];
	meLiked?: MeLiked[];
}

function PersonRow({ entry, disabled, reconcile, onPending }: { entry: PersonEntry; disabled: boolean; reconcile: () => Promise<unknown>; onPending: (id: string, pending: boolean) => void }) {
	const { t } = useTranslation('member');
	const viewer = useReactiveVar(userVar);
	const ready = useReactiveVar(authReadyVar);
	const authError = useReactiveVar(authErrorVar);
	const router = useRouter();
	const [subscribe] = useMutation(SUBSCRIBE);
	const [unsubscribe] = useMutation(UNSUBSCRIBE);
	const [likeMember] = useMutation(LIKE_TARGET_MEMBER);
	const [pending, setPending] = useState(false);
	const [feedback, setFeedback] = useState('');
	const [failedImage, setFailedImage] = useState('');
	const lock = useRef(false);
	const mounted = useRef(false);
	const session = getAuthSessionId();
	useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
	const person = entry.person;
	if (!person) return <li className="member-person-row"><p>{t('Member unavailable')}</p></li>;
	const self = person._id === viewer._id;
	const followed = Boolean(entry.meFollowed?.some(value => value.myFollowing && value.followerId === viewer._id && value.followingId === person._id));
	const liked = Boolean(entry.meLiked?.some(value => value.myFavorite && value.memberId === viewer._id));
	const name = person.memberFullName?.trim() || person.memberNick;
	const configuredImage = person.memberImage?.trim();
	const image = configuredImage ? /^https?:\/\//i.test(configuredImage) ? configuredImage : `${REACT_APP_API_URL}/${configuredImage.replace(/^\//, '')}` : '';
	const current = () => mounted.current && userVar()._id === viewer._id && getAuthSessionId() === session;
	const act = async (kind: 'follow' | 'like') => {
		if (lock.current || disabled || !ready || authError || (kind === 'follow' && self)) return;
		if (!viewer._id) { setFeedback(t('Sign in required')); return; }
		lock.current = true;
		onPending(entry.id, true);
		setPending(true);
		setFeedback('');
		let applied = false;
		try {
			await (kind === 'like' ? likeMember : followed ? unsubscribe : subscribe)({ variables: { input: person._id }, context: { handleErrorLocally: true } });
			applied = true;
			if (current()) await reconcile();
		} catch {
			if (current()) setFeedback(t(applied ? 'Saved refresh error' : 'Member update error'));
		} finally {
			lock.current = false;
			onPending(entry.id, false);
			if (current()) setPending(false);
		}
	};
	return (
		<li className="member-person-row" data-person-id={person._id}>
			<Link passHref className="member-person-identity" href={self ? { pathname: '/mypage', query: { memberId: person._id } } : { pathname: '/member', query: { memberId: person._id } }}>
				<Image unoptimized src={image && image !== failedImage ? image : '/img/profile/defaultUser.svg'} width={56} height={56} alt="" onError={() => setFailedImage(image)} />
				<div className="member-person-copy">
					<strong>{name}</strong>
					<p>{t(person.memberType === 'TRAINER' ? 'Trainer' : 'Member')}{name !== person.memberNick ? ` · @${person.memberNick}` : ''}</p>
					<div className="member-person-counts">
						{typeof person.memberFollowers === 'number' && <span>{t('Followers count', { value: person.memberFollowers.toLocaleString() })}</span>}
						{typeof person.memberFollowings === 'number' && <span>{t('Following count', { value: person.memberFollowings.toLocaleString() })}</span>}
					</div>
				</div>
			</Link>
			<div className="member-person-actions" aria-busy={pending}>
				<IconButton type="button" aria-label={t(liked ? 'Unlike member' : 'Like member', { name })} aria-pressed={liked} disabled={disabled || pending || !ready || Boolean(authError)} onClick={() => void act('like')}>
					{liked ? <FavoriteIcon /> : <FavoriteBorderIcon />}
				</IconButton>
				{typeof person.memberLikes === 'number' && <span>{person.memberLikes.toLocaleString()}</span>}
				{!self && <Button className={followed ? 'member-person-unfollow' : 'member-person-follow'} variant={followed ? 'outlined' : 'contained'} disableElevation disabled={disabled || pending || !ready || Boolean(authError)} aria-label={t(followed ? 'Unfollow member' : 'Follow member', { name })} aria-busy={pending} onClick={() => void act('follow')}>
					{t(pending ? 'Updating' : followed ? 'Unfollow' : 'Follow')}
				</Button>}
			</div>
			{feedback && <p className="member-person-feedback" role="alert">{feedback}{!viewer._id && <Link href={{ pathname: '/account/join', query: { referrer: router.asPath } }}> {t('Sign in')}</Link>}</p>}
		</li>
	);
}

interface MemberPeopleListProps extends MemberPeopleProps {
	direction: 'followers' | 'followings';
	rows?: PersonEntry[];
	total: number;
	page: number;
	onPage: (page: number) => void;
	loading: boolean;
	error: boolean;
	refetch: () => Promise<unknown>;
}

const MemberPeopleList = ({ memberId, embedded, onChange, direction, rows, total, page, onPage, loading, error, refetch }: MemberPeopleListProps) => {
	const { t } = useTranslation('member');
	const viewer = useReactiveVar(userVar);
	const [pendingRows, setPendingRows] = useState<string[]>([]);
	const pending = useRef(new Set<string>());
	const mounted = useRef(false);
	useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
	const onPending = (id: string, busy: boolean) => {
		if (busy) pending.current.add(id); else pending.current.delete(id);
		if (mounted.current) setPendingRows(Array.from(pending.current));
	};
	const title = t(direction === 'followers' ? 'Followers' : 'Following');
	const Heading = embedded ? 'h2' : 'h1';
	const lastPage = Math.max(1, Math.ceil(total / 5));
	useEffect(() => { if (!loading && !error && rows && page > lastPage) onPage(lastPage); }, [loading, error, rows, page, lastPage, onPage]);
	const reconcile = async () => { await refetch(); await onChange?.(); };
	return (
		<section className="member-people" aria-label={title} aria-busy={loading}>
			<header className="member-people-heading">
				<Heading>{title}</Heading>
				{!embedded && <p>{t(direction === 'followers' ? memberId === viewer._id ? 'Your followers description' : 'Member followers description' : memberId === viewer._id ? 'Your following description' : 'Member following description')}</p>}
			</header>
			{!embedded && <nav className="member-people-navigation" aria-label={t('Follow lists')}>
				{(['followers', 'followings'] as const).map(value => <Link key={value} href={{ pathname: '/mypage', query: { ...(memberId !== viewer._id ? { memberId } : {}), category: value } }} aria-current={value === direction ? 'page' : undefined}>{t(value === 'followers' ? 'Followers' : 'Following')}</Link>)}
			</nav>}
			{loading && <p className="member-people-state" role="status">{t(direction === 'followers' ? 'Loading followers' : 'Loading following')}</p>}
			{error && <div className="member-people-state" role="alert"><p>{t('List error')}</p><Button disabled={loading} onClick={() => void refetch().catch(() => undefined)}>{t('Try again')}</Button></div>}
			{rows && <ul className="member-people-list">{rows.map(entry => <PersonRow key={entry.id} entry={entry} disabled={loading || error || page > lastPage} reconcile={reconcile} onPending={onPending} />)}</ul>}
			{!loading && !error && rows && rows.length === 0 && page <= lastPage && <p className="member-people-state">{t(direction === 'followers' ? 'Followers empty' : 'Following empty')}</p>}
			{rows && total > 5 && <Pagination className="member-people-pagination" count={lastPage} page={Math.min(page, lastPage)} disabled={loading || error || pendingRows.length > 0} siblingCount={0} boundaryCount={1} aria-label={t(direction === 'followers' ? 'Followers pages' : 'Following pages')} getItemAriaLabel={(type, value, selected) => type === 'page' ? t(selected ? 'Current page' : 'Go to page', { page: value }) : t(type === 'previous' ? 'Previous page' : 'Next page')} onChange={(_, value) => { if (!pending.current.size) onPage(value); }} />}
		</section>
	);
};

export default MemberPeopleList;
