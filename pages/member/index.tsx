import React, { useEffect } from 'react';
import { NextPage } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@apollo/client';
import { Button } from '@mui/material';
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

export const getStaticProps = async ({ locale }: { locale: string }) => ({
	props: { ...(await serverSideTranslations(locale, ['common'])) },
});

const MemberPage: NextPage = () => {
	const router = useRouter();
	const memberId = publicMemberId(router.query.memberId);
	const { data, loading, error, refetch } = useQuery<{ getMember: PublicMember }>(GET_MEMBER, {
		variables: { input: memberId },
		skip: !router.isReady || !memberId,
		fetchPolicy: 'network-only',
		notifyOnNetworkStatusChange: true,
	});
	const member = data?.getMember?._id === memberId ? data.getMember : undefined;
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

	return (
		<div id="public-member-page">
			<div className="public-member-container">
				<Link className="public-member-back" href="/community">Community</Link>
				{!router.isReady || (memberId && loading && !member) ? (
					<div className="public-member-state" role="status"><p>Loading profile…</p></div>
				) : !memberId || error || !member ? (
					<div className="public-member-state" role={error ? 'alert' : 'status'}>
						<h1>Profile unavailable</h1>
						<p>{error?.networkError ? 'We couldn’t load this profile. Please try again.' : 'This profile could not be found or is no longer available.'}</p>
						{memberId && error && <Button onClick={() => void refetch().catch(() => undefined)}>Try again</Button>}
					</div>
				) : (
					<>
						<MemberMenu key={'identity:' + member._id} member={member} refreshing={loading} onFollowChange={() => refetch({ input: member._id })} />
						<nav className="public-member-tabs" aria-label="Member content">
							{categories.map(({ key, label }) => (
								<Link key={key} href={{ pathname: '/member', query: { memberId: member._id, category: key } }} scroll={false} aria-current={category === key ? 'page' : undefined}>
									{label}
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
