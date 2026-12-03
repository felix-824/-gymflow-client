import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@mui/material';
import { useReactiveVar } from '@apollo/client';
import { useTranslation } from 'next-i18next';
import { authErrorVar, authReadyVar, userVar } from '../../../apollo/store';
import { getAuthSessionId } from '../../auth';
import { refreshFollowViewer } from '../../follow-state';

const MemberSocialCounts = () => {
	const { t } = useTranslation('member');
	const viewer = useReactiveVar(userVar);
	const ready = useReactiveVar(authReadyVar);
	const authError = useReactiveVar(authErrorVar);
	const session = getAuthSessionId();
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState(false);
	const mounted = useRef(false);
	const lock = useRef(false);
	const refresh = useCallback(async () => {
		if (lock.current) return;
		lock.current = true;
		setLoading(true);
		const current = () => mounted.current && userVar()._id === viewer._id && getAuthSessionId() === session;
		try { await refreshFollowViewer(); if (current()) setError(false); }
		catch { if (current()) setError(true); }
		finally { lock.current = false; if (current()) setLoading(false); }
	}, [viewer._id, session]);
	useEffect(() => {
		mounted.current = true;
		if (ready && !authError && viewer._id) void refresh();
		return () => { mounted.current = false; };
	}, [refresh, ready, authError, viewer._id]);
	if (!ready || authError || !viewer._id) return null;
	return <div className="member-social-summary" aria-busy={loading}>
		<nav className="member-social-counts" aria-label={t('Member statistics')}>
			{([{ category: 'followers', label: 'Followers', value: viewer.memberFollowers },
				{ category: 'followings', label: 'Following', value: viewer.memberFollowings }]).map(({ category, label, value }) => (
				<Link passHref key={category} href={{ pathname: '/mypage', query: { category } }}>
					<span>{t(label)}</span><strong>{typeof value === 'number' ? value.toLocaleString() : '—'}</strong>
				</Link>
			))}
		</nav>
		{error && <div className="member-social-error" role="alert"><span>{t('Could not confirm follow state')}</span><Button disabled={loading} onClick={() => void refresh()}>{t('Refresh state')}</Button></div>}
	</div>;
};

export default MemberSocialCounts;
