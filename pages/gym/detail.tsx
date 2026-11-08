import React from 'react';
import { NextPage } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@apollo/client';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import GymVenue from '../../libs/components/gym/GymVenue';
import { GymDetailSkeleton, GymUnavailable } from '../../libs/components/gym/GymDetailStates';
import { GET_GYM } from '../../apollo/user/query';
import { Gym } from '../../libs/types/gym/gym';
import { detailErrorState, matchesDetailId, normalizeDetailId } from '../../libs/detail-request';
import DetailRequestState from '../../libs/components/common/DetailRequestState';

export const getStaticProps = async ({ locale }: { locale?: string }) => ({
	props: { ...(await serverSideTranslations(locale ?? 'en', ['common', 'gyms', 'detail-recovery'])) },
});

const GymRead = ({ gymId }: { gymId: string }) => {
	const { t } = useTranslation('gyms');
	const { data, loading, error, refetch } = useQuery<{ getGym: Gym | null }>(GET_GYM, {
		variables: { gymId },
		fetchPolicy: 'network-only',
		notifyOnNetworkStatusChange: true,
		context: { handleErrorLocally: true },
	});
	if (loading) return <GymDetailSkeleton />;
	const missing = error && detailErrorState(error, 'gym') === 'unavailable';
	if (error && !missing)
		return (
			<DetailRequestState
				state="error"
				title={t('detail.error')}
				onRetry={() => refetch({ gymId })}
				backHref="/gym"
				backLabel={t('detail.back')}
			/>
		);
	const gym = data?.getGym;
	if (error || !gym || !matchesDetailId(gym._id, gymId))
		return <div role="status"><GymUnavailable /></div>;
	return <GymVenue key={gym._id} gym={gym} />;
};

const GymDetail: NextPage = () => {
	const router = useRouter();
	const { t } = useTranslation('gyms');
	const id = normalizeDetailId(router.query.id);
	return (
		<>
			<Head>
				<title>{t('detail.title')} | GymFlow</title>
			</Head>
			<div id="gym-detail-page">
				<div className="gym-detail-container">
					<Link href="/gym" passHref className="gym-detail-back">
						<ArrowBackRoundedIcon aria-hidden="true" />
						{t('detail.back')}
					</Link>
					{!router.isReady ? (
						<GymDetailSkeleton />
					) : id ? (
						<GymRead key={id} gymId={id} />
					) : (
						<div role="status"><GymUnavailable /></div>
					)}
				</div>
			</div>
		</>
	);
};

export default withLayoutBasic(GymDetail);
