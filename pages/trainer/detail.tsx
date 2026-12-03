import React, { ChangeEvent, useRef, useState } from 'react';
import { NextPage } from 'next';
import { Button, Pagination, Stack } from '@mui/material';
import Link from 'next/link';
import { useTranslation } from 'next-i18next';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import PersonAddAltRoundedIcon from '@mui/icons-material/PersonAddAltRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useReactiveVar } from '@apollo/client';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import ProgramCard from '../../libs/components/program/ProgramCard';
import { Program } from '../../libs/types/program/program';
import { PublicMember } from '../../libs/types/member/member';
import { ProgramsInquiry } from '../../libs/types/program/program.input';
import { authReadyVar, userVar } from '../../apollo/store';
import { GET_MEMBER, GET_PROGRAMS } from '../../apollo/user/query';
import { LIKE_TARGET_PROGRAM, SUBSCRIBE, UNSUBSCRIBE } from '../../apollo/user/mutation';
import { Messages, REACT_APP_API_URL } from '../../libs/config';
import { sweetMixinErrorAlert, sweetTopSmallSuccessAlert } from '../../libs/sweetAlert';
import { formatterStr } from '../../libs/utils';
import { detailErrorState, matchesDetailId, normalizeDetailId } from '../../libs/detail-request';
import DetailRequestState from '../../libs/components/common/DetailRequestState';

export const getStaticProps = async ({ locale }: any) => ({
	props: { ...(await serverSideTranslations(locale, ['common', 'detail-recovery'])) },
});

const TrainerDetail: NextPage = () => {
	const router = useRouter();
	const trainerId = normalizeDetailId(router.query.trainerId);
	return <TrainerRead key={trainerId ?? 'invalid'} trainerId={trainerId} />;
};

const TrainerRead = ({ trainerId }: { trainerId: string | null }) => {
	const { t } = useTranslation('common');
	const { t: recovery } = useTranslation('detail-recovery');
	const router = useRouter();
	const authReady = useReactiveVar(authReadyVar);
	const user = useReactiveVar(userVar);
	const validTrainerId = Boolean(trainerId);
	const [failedImage, setFailedImage] = useState('');
	const [page, setPage] = useState(1);
	const pendingFollow = useRef(false);
	const [followPending, setFollowPending] = useState(false);
	const searchFilter: ProgramsInquiry = { page, limit: 9, search: { memberId: trainerId ?? undefined } };
	const [likeTargetProgram] = useMutation(LIKE_TARGET_PROGRAM);
	const [subscribe] = useMutation(SUBSCRIBE);
	const [unsubscribe] = useMutation(UNSUBSCRIBE);

	/** APOLLO REQUESTS **/
	const {
		data,
		loading,
		error,
		refetch: getMemberRefetch,
	} = useQuery(GET_MEMBER, {
		fetchPolicy: 'network-only',
		variables: { input: trainerId },
		skip: !router.isReady || !validTrainerId,
		notifyOnNetworkStatusChange: true,
		context: { handleErrorLocally: true },
	});
	const trainer: PublicMember | null = matchesDetailId(data?.getMember?._id, trainerId) ? data.getMember : null;
	const following = Boolean(trainer?.meFollowed?.[0]?.myFollowing);
	const {
		loading: programsLoading,
		error: programsError,
		data: programsData,
		refetch: getProgramsRefetch,
	} = useQuery(GET_PROGRAMS, {
		fetchPolicy: 'network-only',
		variables: { input: searchFilter },
		skip: !trainer || trainer.memberType !== 'TRAINER' || Boolean(error),
		notifyOnNetworkStatusChange: true,
		context: { handleErrorLocally: true },
	});
	const trainerPrograms: Program[] = programsLoading || programsError ? [] : programsData?.getPrograms?.list ?? [];
	const programTotal = programsLoading || programsError ? 0 : programsData?.getPrograms?.metaCounter?.[0]?.total ?? 0;

	/** HANDLERS **/
	const followMemberHandler = async () => {
		if (!authReady || loading || !trainer || trainerId === user._id || pendingFollow.current) return;
		let submitted = false;
		try {
			if (!user._id) throw new Error(Messages.error2);
			pendingFollow.current = true;
			setFollowPending(true);
			submitted = true;
			await (following ? unsubscribe : subscribe)({ variables: { input: trainerId } });
			await getMemberRefetch();
			await sweetTopSmallSuccessAlert(
				t(following ? 'Trainer discovery.Unfollowed' : 'Trainer discovery.Followed'),
				800,
			);
		} catch (err: any) {
			if (submitted) await getMemberRefetch().catch(() => undefined);
			void sweetMixinErrorAlert(err.message);
		} finally {
			pendingFollow.current = false;
			setFollowPending(false);
		}
	};
	const likeProgramHandler = async (member: { _id: string }, id: string) => {
		try {
			if (!member._id) throw new Error('Please login first!');
			await likeTargetProgram({ variables: { input: id } });
			await getProgramsRefetch();
		} catch (err: any) {
			await sweetMixinErrorAlert(err.message);
		}
	};
	const programPaginationChangeHandler = (_: ChangeEvent<unknown>, value: number) => setPage(value);
	const breadcrumb = (
		<nav className="trainer-detail-breadcrumb" aria-label={t('Trainer detail.Back to trainers')}>
			<Link href="/trainer" passHref>
				<ArrowBackRoundedIcon aria-hidden={true} fontSize="small" />
				{t('Trainers')}
			</Link>
		</nav>
	);
	const pending = !router.isReady || (validTrainerId && loading && !trainer);
	const requestState = pending
		? 'loading'
		: !validTrainerId
		? 'invalid'
		: error
		? detailErrorState(error, 'trainer')
		: 'unavailable';
	if (pending || error || !trainer || trainer.memberType !== 'TRAINER') {
		return (
			<Stack className="trainer-detail-page">
				<div className="trainer-detail-container">
					{breadcrumb}
					<DetailRequestState
						state={requestState}
						title={
							requestState === 'loading'
								? t('Trainer detail.Loading')
								: requestState === 'invalid'
								? recovery('invalid')
								: requestState === 'error'
								? t('Trainer detail.Error')
								: t('Trainer detail.Unavailable')
						}
						description={!validTrainerId && !pending ? recovery('invalidDescription') : undefined}
						onRetry={trainerId ? () => getMemberRefetch({ input: trainerId }) : undefined}
						backHref="/trainer"
						backLabel={t('Trainer detail.Back to trainers')}
					/>
				</div>
			</Stack>
		);
	}
	const name = trainer.memberFullName?.trim() || trainer.memberNick;
	const image = trainer.memberImage ? `${REACT_APP_API_URL}/${trainer.memberImage}` : '';
	const stats = [
		{ label: t('Trainer discovery.Programs'), value: trainer.memberPrograms, category: null },
		{ label: t('Trainer discovery.Followers'), value: trainer.memberFollowers ?? 0, category: 'followers' },
		{ label: t('Trainer detail.Following'), value: trainer.memberFollowings ?? 0, category: 'followings' },
		{ label: t('Trainer detail.Profile views'), value: trainer.memberViews, category: null },
	];

	return (
		<Stack className="trainer-detail-page">
			<Stack className="container trainer-detail-container">
				{breadcrumb}
				<section className="trainer-detail-hero" aria-labelledby="trainer-detail-title">
					<img
						className="trainer-detail-image"
						src={image && failedImage !== image ? image : '/img/profile/defaultUser.svg'}
						alt={name}
						width={240}
						height={260}
						onError={() => setFailedImage(image)}
					/>
					<div className="trainer-detail-identity">
						<h1 id="trainer-detail-title">{name}</h1>
						{trainer.memberNick && <p className="trainer-detail-nickname">{trainer.memberNick}</p>}
						{trainerId !== user._id && (
							<Button
								className="trainer-detail-follow"
								aria-pressed={following}
								aria-busy={followPending}
								aria-label={t(following ? 'Trainer discovery.Unfollow trainer' : 'Trainer discovery.Follow trainer', {
									name,
								})}
								disabled={followPending || loading || !authReady}
								onClick={() => void followMemberHandler()}
							>
								{following ? <CheckRoundedIcon aria-hidden={true} /> : <PersonAddAltRoundedIcon aria-hidden={true} />}
								<span>{t(following ? 'Trainer discovery.Following' : 'Trainer discovery.Follow')}</span>
							</Button>
						)}
						<dl className="trainer-detail-stats">
							{stats.map(({ label, value, category }) => (
								<div key={label}>
									<dt>{label}</dt>
									<dd>{category ? <Link className="trainer-social-link" aria-label={`${label}: ${formatterStr(value)}`} href={{ pathname: '/member', query: { memberId: trainer._id, category } }}>{formatterStr(value)}</Link> : formatterStr(value)}</dd>
								</div>
							))}
						</dl>
					</div>
				</section>
				<section className="trainer-detail-about" aria-labelledby="trainer-about-title">
					<h2 id="trainer-about-title">{t('Trainer detail.About')}</h2>
					<p>{trainer.memberDesc?.trim() || t('Trainer detail.Empty about')}</p>
				</section>
				<Stack
					component="section"
					className="trainer-home-list trainer-detail-programs"
					aria-labelledby="trainer-programs-title"
				>
					<h2 id="trainer-programs-title">{t('Trainer detail.Programs by trainer', { name })}</h2>
					{programsLoading && (
						<p role="status" aria-busy="true">
							{recovery('programsLoading')}
						</p>
					)}
					{programsError && !programsLoading && (
						<DetailRequestState
							state="error"
							title={recovery('programsError')}
							description={recovery('errorDescription')}
							onRetry={() => getProgramsRefetch({ input: searchFilter })}
							backHref="/trainer"
							backLabel={recovery('backToTrainers')}
						/>
					)}
					<Stack className="trainer-detail-program-grid">
						{trainerPrograms.map((program) => (
							<ProgramCard
								program={program}
								likeProgramHandler={likeProgramHandler}
								variant="discovery"
								key={program._id}
							/>
						))}
					</Stack>
					<Stack className="pagination">
						{programTotal > 0 ? (
							<>
								<Pagination
									aria-label={t('Program results.Pagination')}
									page={page}
									count={Math.ceil(programTotal / searchFilter.limit)}
									onChange={programPaginationChangeHandler}
									shape="circular"
									color="primary"
									getItemAriaLabel={(type, value, selected) =>
										type === 'page'
											? t(selected ? 'Trainer discovery.Current page' : 'Trainer discovery.Go to page', { page: value })
											: t(type === 'previous' ? 'Trainer discovery.Previous' : 'Trainer discovery.Next')
									}
								/>
								<span>{t('Program results.Count', { total: programTotal })}</span>
							</>
						) : (
							!programsLoading &&
							!programsError && (
								<div className="no-data">
									<p>{t('Program results.Empty title')}</p>
								</div>
							)
						)}
					</Stack>
				</Stack>
			</Stack>
		</Stack>
	);
};

export default withLayoutBasic(TrainerDetail);
