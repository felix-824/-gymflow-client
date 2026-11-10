import React, { useEffect } from 'react';
import { useRouter } from 'next/router';
import { NextPage } from 'next';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import MyPrograms from '../../libs/components/mypage/MyPrograms';
import MyFavorites from '../../libs/components/mypage/MyFavorites';
import RecentlyVisited from '../../libs/components/mypage/RecentlyVisited';
import AddProgram from '../../libs/components/mypage/AddNewProgram';
import MyProfile from '../../libs/components/mypage/MyProfile';
import TrainerApplication from '../../libs/components/mypage/TrainerApplication';
import MyArticles from '../../libs/components/mypage/MyArticles';
import { useReactiveVar } from '@apollo/client';
import { userVar, authReadyVar, authErrorVar } from '../../apollo/store';
import WriteArticle from '../../libs/components/mypage/WriteArticle';
import EditArticle from '../../libs/components/mypage/EditArticle';
import TrainerSchedule from '../../libs/components/mypage/TrainerSchedule';
import MyBookings from '../../libs/components/mypage/MyBookings';
import TrainerReservations from '../../libs/components/mypage/TrainerReservations';
import TrainerDashboard from '../../libs/components/mypage/TrainerDashboard';
import TrainerGymAccess from '../../libs/components/mypage/TrainerGymAccess';
import { TrainerWorkspaceHeader, TrainerWorkspaceNavigation } from '../../libs/components/mypage/TrainerWorkspaceNavigation';
import { trainerReservationsAccess } from '../../libs/trainer-reservations';
import { myBookingsAccess } from '../../libs/my-bookings';
import { getJwtToken, updateUserInfo } from '../../libs/auth';
import { Button } from '@mui/material';
import { i18n, useTranslation } from 'next-i18next';
import Link from 'next/link';
import MemberFollowPage from '../../libs/components/mypage/MemberFollowPage';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import { adminMyPageRedirect, isActiveAdmin } from '../../libs/admin-workspace';
import { adminWorkspaceLabels } from '../../libs/admin-workspace-labels';
import { isMyPageCategory } from '../../libs/my-page';
import { recentlyVisitedLabels } from '../../libs/recently-visited-labels';

function MyPageRecovery() {
	const router = useRouter();
	const labels = recentlyVisitedLabels(router.locale);
	const user = useReactiveVar(userVar);
	const ready = useReactiveVar(authReadyVar);
	const error = useReactiveVar(authErrorVar);
	const signedIn = Boolean(user._id && user.memberStatus === 'ACTIVE');
	return <div id="my-page-recovery" className="account-history-page">
		{!ready || !router.isReady ? <p className="history-state" role="status">{labels.restoring}</p> : error ? (
			<div className="history-state" role="alert"><p>{labels.sessionError}</p><Button onClick={() => void updateUserInfo()}>{labels.retry}</Button></div>
		) : !signedIn ? (
			<div className="history-state"><h1>{labels.account}</h1><p>{labels.signInCopy}</p>
				<Link className="history-action" href={{ pathname: '/account/join', query: { referrer: '/mypage?category=myProfile' } }}>{labels.signIn}</Link>
			</div>
		) : (
			<div className="history-state"><h1>{labels.unavailableTitle}</h1><p>{labels.unavailableCopy}</p>
				<Link className="history-action" href={isActiveAdmin(user) ? '/_admin' : '/mypage?category=myProfile'}>{isActiveAdmin(user) ? labels.admin : labels.profile}</Link>
			</div>
		)}
	</div>;
}

export const getStaticProps = async ({ locale }: any) => {
	if (process.env.NODE_ENV === 'development') await i18n?.reloadResources(locale, ['trainer-application', 'trainer-gym-access', 'gyms', 'reservation-venue', 'trainer-profile', 'member', 'auth-errors']);
	return {
		props: {
			...(await serverSideTranslations(locale, ['common', 'trainer-application', 'trainer-gym-access', 'gyms', 'reservation-venue', 'trainer-profile', 'member', 'auth-errors'])),
		},
	};
};

const MyPage: NextPage = () => {
	const { t } = useTranslation('common');
	const user = useReactiveVar(userVar);
const authReady = useReactiveVar(authReadyVar);
const authError = useReactiveVar(authErrorVar);
	const router = useRouter();
	const category: any = router.query?.category ?? 'myProfile';
	const invalidCategory = !isMyPageCategory(router.query.category);
	const adminEntry = adminMyPageRedirect(category, user);
	useEffect(() => {
		if (router.isReady && authReady && !authError && adminEntry) void router.replace('/_admin');
	}, [router, authReady, authError, adminEntry]);

	/** LIFECYCLES **/
	useEffect(() => {
		if (!invalidCategory && category !== 'recentlyVisited' && router.isReady && category !== 'followers' && category !== 'followings' && category !== 'gymAccess' && category !== 'trainerApplication' && category !== 'writeArticle' && category !== 'editArticle' && category !== 'myArticles' && category !== 'myProfile' && category !== 'myFavorites' && category !== 'myBookings' && category !== 'trainerReservations' && category !== 'trainerDashboard' && authReady && !authError && !user._id) router.push('/').then();
	}, [user, authReady, authError, router, category, invalidCategory]);

	if (adminEntry) {
		const labels = adminWorkspaceLabels(router.locale);
		return authReady && authError ? <>
			<p role="alert">{labels.session}</p>
			<Link href="/account/join?referrer=%2F_admin">{labels.signIn}</Link>
		</> : <p role="status">{labels.loading}</p>;
	}
	if (category === 'writeArticle') return <WriteArticle />;
	if (category === 'editArticle') return <EditArticle />;
	if (category === 'myArticles') return <MyArticles />;
	if (category === 'myPrograms') return <MyPrograms />;
	if (category === 'myFavorites') return <MyFavorites />;
	if (category === 'recentlyVisited') return <RecentlyVisited />;
	if (category === 'myBookings') return <MyBookings />;
	if (category === 'trainerApplication') return <TrainerApplication />;
	if (category === 'trainerReservations') return <TrainerReservations />;
	if (category === 'trainerDashboard') return <TrainerDashboard />;
	if (category === 'gymAccess') return <TrainerGymAccess />;
	if (category === 'myProfile' && user.memberType === 'TRAINER') {
		const access = trainerReservationsAccess(authReady && router.isReady, authError, user);
		return <div className="trainer-profile-workspace">
			<TrainerWorkspaceHeader active="Profile" />
			{access === 'ready' ? <MyProfile key={user._id} trainerWorkspace /> : (
				<div className="trainer-profile-access" role={access === 'error' ? 'alert' : 'status'}>
					<p>{t(access === 'initializing' || access === 'error' ? `MyBookings.${access}` : `Trainer reservations.${access}`)}</p>
					{access === 'error' && <Button onClick={() => void updateUserInfo(getJwtToken())}>{t('MyBookings.Retry')}</Button>}
				</div>
			)}
			<TrainerWorkspaceNavigation active="Profile" mobile />
		</div>;
	}
	if (category === 'myProfile' && (user.memberType === 'USER' || !user._id)) {
		const access = myBookingsAccess(authReady && router.isReady, authError, user);
		return access === 'ready' ? (
			<MyProfile key={user._id} userProfile />
		) : (
			<div className="user-profile-access" role={access === 'error' ? 'alert' : 'status'}>
				<h1>{t('User profile.Title')}</h1>
				<p>{t(`MyBookings.${access}`)}</p>
				{access === 'error' && (
					<Button onClick={() => void updateUserInfo(getJwtToken())}>{t('MyBookings.Retry')}</Button>
				)}
				{access === 'guest' && (
					<Link href={{ pathname: '/account/join', query: { referrer: '/mypage?category=myProfile' } }}>
						{t('Login')} / {t('Register')}
					</Link>
				)}
			</div>
		);
	}

	if (category === 'followers' || category === 'followings') return <MemberFollowPage direction={category} />;
	if (invalidCategory) return <MyPageRecovery />;

	if (authError) {
		const messages: Record<string, string> = {
			'Could not restore your session. Please retry.': 'Session restoration failed',
			'Could not confirm sign out. Please retry.': 'Sign out confirmation failed',
			'Signed out. Please reload to finish clearing your session.': 'Session clearing failed',
			'Signed out. Could not open Home. Please retry navigation.': 'Home navigation failed',
		};
		const key = Object.prototype.hasOwnProperty.call(messages, authError) ? messages[authError] : 'Session error';
		return <p role='alert'>{t('auth-errors:' + key, { nsSeparator: ':' })}</p>;
	}
if (!authReady || !user._id) return <p>{t('member:Loading account', { nsSeparator: ':' })}</p>;
if (category === 'trainerSchedule') {
	return user.memberType === 'TRAINER' ? <TrainerSchedule key={user._id} /> : (
		<div className="schedule-content" role="alert">
			<p>{t('Trainer schedule.Trainer only')}</p>
			<Link passHref href="/mypage">{t('Trainer schedule.Back to my page')}</Link>
		</div>
	);
}
if (category === 'addProgram') return <AddProgram />;
return <MyPageRecovery />;
};

export default withLayoutBasic(MyPage);
