import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import useDeviceDetect from '../../hooks/useDeviceDetect';
import { Stack, Typography } from '@mui/material';
import { BoardArticle } from '../../types/board-article/board-article';
import Moment from 'react-moment';
import { REACT_APP_API_URL } from '../../config';
import { useReactiveVar } from '@apollo/client';
import { userVar } from '../../../apollo/store';
import IconButton from '@mui/material/IconButton';
import RemoveRedEyeIcon from '@mui/icons-material/RemoveRedEye';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';

interface CommunityCardProps {
	boardArticle: BoardArticle;
	likeArticleHandler: any;
	size?: string;
	variant?: 'default' | 'member';
	busy?: boolean;
}

const CommunityCard = (props: CommunityCardProps) => {
	const { boardArticle, size = 'normal', likeArticleHandler } = props;
	const device = useDeviceDetect();
	const router = useRouter();
	const user = useReactiveVar(userVar);
	if (props.variant === 'member') return <MemberCommunityCard {...props} />;
	const imagePath: string = boardArticle?.articleImage
		? `${REACT_APP_API_URL}/${boardArticle?.articleImage}`
		: '/img/community/communityImg.png';

	/** HANDLERS **/
	const chooseArticleHandler = (e: React.SyntheticEvent, boardArticle: BoardArticle) => {
		router.push(
			{
				pathname: '/community/detail',
				query: { articleCategory: boardArticle?.articleCategory, id: boardArticle?._id },
			},
			undefined,
			{ shallow: true },
		);
	};

	const goMemberPage = (id: string) => {
		if (id === user?._id) router.push('/mypage');
		else router.push(`/member?memberId=${id}`);
	};

	if (device === 'mobile') {
		return <div>COMMUNITY CARD MOBILE</div>;
	} else {
		return (
			<Stack
				sx={{ width: size === 'small' ? '285px' : '317px' }}
				className="community-general-card-config"
				onClick={(e) => chooseArticleHandler(e, boardArticle)}
			>
				<Stack className="image-box">
					<img src={imagePath} alt="" className="card-img" />
				</Stack>
				<Stack className="desc-box" sx={{ marginTop: '-20px' }}>
					<Stack>
						<Typography
							className="desc"
							onClick={(e) => {
								e.stopPropagation();
								goMemberPage(boardArticle?.memberData?._id as string);
							}}
						>
							{boardArticle?.memberData?.memberNick}
						</Typography>
						<Typography className="title">{boardArticle?.articleTitle}</Typography>
					</Stack>
					<Stack className={'buttons'}>
						<IconButton color={'default'}>
							<RemoveRedEyeIcon />
						</IconButton>
						<Typography className="view-cnt">{boardArticle?.articleViews}</Typography>
						<IconButton color={'default'} onClick={(e: any) => likeArticleHandler (e, user, boardArticle?._id)}>
							{boardArticle?.meLiked && boardArticle?.meLiked[0]?.myFavorite ? (
								<FavoriteIcon color={'primary'} />
							) : (
								<FavoriteBorderIcon />
							)}
						</IconButton>
						<Typography className="view-cnt">{boardArticle?.articleLikes}</Typography>
					</Stack>
				</Stack>
				<Stack className="date-box">
					<Moment className="month" format={'MMMM'}>
						{boardArticle?.createdAt}
					</Moment>
					<Typography className="day">
						<Moment format={'DD'}>{boardArticle?.createdAt}</Moment>
					</Typography>
				</Stack>
			</Stack>
		);
	}
};

const MemberCommunityCard = ({ boardArticle, likeArticleHandler, busy }: CommunityCardProps) => {
	const { t } = useTranslation('member');
	const user = useReactiveVar(userVar);
	const router = useRouter();
	const [failedImage, setFailedImage] = useState('');
	const image = boardArticle.articleImage ? `${REACT_APP_API_URL}/${boardArticle.articleImage}` : '';
	const detail = { pathname: '/community/detail', query: { articleCategory: boardArticle.articleCategory, id: boardArticle._id } };
	const author = boardArticle.memberData;
	const liked = Boolean(boardArticle.meLiked?.[0]?.myFavorite);
	const date = new Date(boardArticle.createdAt);
	return (
		<article className={`public-member-article${image && image !== failedImage ? ' has-image' : ''}`}>
			{image && image !== failedImage && (
				<Link passHref href={detail} className="public-member-article-image" aria-label={boardArticle.articleTitle}>
					<Image unoptimized src={image} alt="" loading="lazy" width={160} height={120} onError={() => setFailedImage(image)} />
				</Link>
			)}
			<div className="public-member-article-body">
				<div className="public-member-article-meta">
					<span>{t('Categories.' + boardArticle.articleCategory, { defaultValue: boardArticle.articleCategory.replace(/_/g, ' ') })}</span>
					{!Number.isNaN(date.getTime()) && <time dateTime={date.toISOString()}>{date.toLocaleDateString(router.locale === 'kr' ? 'ko' : router.locale ?? 'en', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })}</time>}
				</div>
				<h3><Link href={detail}>{boardArticle.articleTitle}</Link></h3>
				<div className="public-member-article-footer">
					{author && <Link href={author._id === user._id ? '/mypage' : { pathname: '/member', query: { memberId: author._id } }} className="public-member-article-author">{author.memberNick}</Link>}
					<span>{t('Article views', { value: boardArticle.articleViews.toLocaleString() })}</span>
					<IconButton type="button" aria-label={t(liked ? 'Unlike article' : 'Like article', { title: boardArticle.articleTitle })} aria-pressed={liked} disabled={busy} onClick={(event) => likeArticleHandler(event, user, boardArticle._id)}>
						{liked ? <FavoriteIcon /> : <FavoriteBorderIcon />}
					</IconButton>
					<span>{boardArticle.articleLikes.toLocaleString()}</span>
				</div>
			</div>
		</article>
	);
};

export default CommunityCard;
