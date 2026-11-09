import React, { useEffect } from 'react';
import { NextPage } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@apollo/client';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import MemberMenu from '../../libs/components/member/MemberMenu';
import MemberPrograms from '../../libs/components/member/MemberPrograms';
import MemberArticles from '../../libs/components/member/MemberArticles';
import MemberFollowers from '../../libs/components/member/MemberFollowers';
import MemberFollowings from '../../libs/components/member/MemberFollowings';
import { GET_MEMBER } from '../../apollo/user/query';
import { PublicMember } from '../../libs/types/member/member';
import { MemberType } from '../../libs/enums/member.enum';
import { publicMemberCategory, publicMemberId } from '../../libs/public-member';
import { detailErrorState, matchesDetailId } from '../../libs/detail-request';
import DetailRequestState from '../../libs/components/common/DetailRequestState';

export const getStaticProps = async ({ locale }: { locale: string }) => ({
	props: { ...(await serverSideTranslations(locale, ['common', 'detail-recovery', 'member'])) },
});

const MemberPage: NextPage = () => {
	const router = useRouter();
	const memberId = publicMemberId(router.query.memberId);
	return <MemberRead key={memberId ?? 'invalid'} memberId={memberId} />;
};

const MemberRead = ({ memberId }: { memberId: string | null }) => {
	const router = useRouter();
	const { t } = useTranslation('detail-recovery');
	const { t: memberT } = useTranslation('member');
	const { data, loading, error, refetch } = useQuery<{ getMember: PublicMember }>(GET_MEMBER, {
		variables: { input: memberId },
		skip: !router.isReady || !memberId,
		fetchPolicy: 'network-only',
		notifyOnNetworkStatusChange: true,
		context: { handleErrorLocally: true },
	});
	const member = matchesDetailId(data?.getMember?._id, memberId) ? data?.getMember : undefined;
	const category = member ? publicMemberCategory(router.query.category, member.memberType) : null;

	useEffect(() => {
		if (router.isReady && member && !error && router.query.category !== category) {
			void router.replace({ pathname: '/member', query: { ...router.query, category } }, undefined, { shallow: true });
		}
	}, [router, member, category, error]);

	const categories = member ? [
		...(member.memberType === MemberType.TRAINER ? [{ key: 'programs', label: 'Programs' }] : []),
		{ key: 'articles', label: 'Articles' },
		{ key: 'followers', label: 'Followers' },
		{ key: 'followings', label: 'Following' },
	] : [];
	const requestState = !memberId ? 'invalid' : error ? detailErrorState(error, 'member') : 'unavailable';

	return (
		<div id="public-member-page">
			<div className="public-member-container">
				<Link className="public-member-back" href="/community">
					{t('community')}
				</Link>
				{!router.isReady || (memberId && loading && !member) ? (
					<DetailRequestState
						state="loading"
						title={t('profileLoading')}
						backHref="/community"
						backLabel={t('community')}
					/>
				) : !memberId || error || !member ? (
					<DetailRequestState
						state={requestState}
						title={t(
							requestState === 'invalid' ? 'invalid' : requestState === 'error' ? 'error' : 'profileUnavailable',
						)}
						description={t(
							requestState === 'invalid'
								? 'invalidDescription'
								: requestState === 'error'
								? 'errorDescription'
								: 'profileUnavailableDescription',
						)}
						onRetry={memberId ? () => refetch({ input: memberId }) : undefined}
						backHref="/community"
						backLabel={t('community')}
					/>
				) : (
					<>
						<MemberMenu key={'identity:' + member._id} member={member} refreshing={loading} onFollowChange={() => refetch({ input: member._id })} />
						<nav className="public-member-tabs" aria-label={memberT('Member content')}>
							{categories.map(({ key, label }) => (
								<Link key={key} href={{ pathname: '/member', query: { memberId: member._id, category: key } }} scroll={false} aria-current={category === key ? 'page' : undefined}>
									{memberT(label)}
								</Link>
							))}
						</nav>
						{category === 'programs' && <MemberPrograms key={'programs:' + member._id} memberId={member._id} />}
						{category === 'articles' && <MemberArticles key={'articles:' + member._id} memberId={member._id} />}
						{category === 'followers' && <MemberFollowers memberId={member._id} embedded onChange={() => refetch({ input: member._id })} />}
						{category === 'followings' && <MemberFollowings memberId={member._id} embedded onChange={() => refetch({ input: member._id })} />}
					</>
				)}
			</div>
		</div>
	);
};

export default withLayoutBasic(MemberPage);
