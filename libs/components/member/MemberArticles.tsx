import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Button, Pagination } from '@mui/material';
import { useTranslation } from 'next-i18next';
import CommunityCard from '../common/CommunityCard';
import { GET_BOARD_ARTICLES } from '../../../apollo/user/query';
import { LIKE_TARGET_BOARD_ARTICLE } from '../../../apollo/user/mutation';
import { BoardArticles } from '../../types/board-article/board-article';
import { publicMemberId } from '../../public-member';
import { sweetErrorHandling } from '../../sweetAlert';

const MemberArticles = ({ memberId }: { memberId: string }) => {
	const { t } = useTranslation('member');
	const [page, setPage] = useState(1);
	const [liking, setLiking] = useState(false);
	const limit = 6;
	const [likeTargetBoardArticle] = useMutation(LIKE_TARGET_BOARD_ARTICLE);
	const { data, loading, error, refetch } = useQuery<{ getBoardArticles: BoardArticles }>(GET_BOARD_ARTICLES, {
		variables: { input: { page, limit, sort: 'createdAt', direction: 'DESC', search: { memberId } } },
		skip: !publicMemberId(memberId),
		fetchPolicy: 'network-only',
		context: { handleErrorLocally: true },
		notifyOnNetworkStatusChange: true,
	});
	const articles = data?.getBoardArticles?.list ?? [];
	const total = data?.getBoardArticles?.metaCounter?.[0]?.total ?? 0;
	const likeArticleHandler = async (event: React.MouseEvent, user: { _id?: string }, id: string) => {
		event.stopPropagation();
		if (liking || !id) return;
		try {
			if (!user._id) throw new Error(t('Sign in required'));
			setLiking(true);
			await likeTargetBoardArticle({ variables: { input: id }, context: { handleErrorLocally: true } });
			await refetch();
		} catch (err) {
			await sweetErrorHandling({ message: t(user._id ? 'Article update error' : 'Sign in required') });
		} finally {
			setLiking(false);
		}
	};
	return (
		<section className="public-member-content" aria-labelledby="member-articles-title" aria-busy={loading}>
			<h2 id="member-articles-title">{t('Articles')}</h2>
			{loading ? <p className="public-member-state" role="status">{t('Loading articles')}</p> : error ? (
				<div className="public-member-state" role="alert"><p>{t('Articles error')}</p><Button onClick={() => void refetch().catch(() => undefined)}>{t('Try again')}</Button></div>
			) : articles.length === 0 ? <p className="public-member-state">{t('Articles empty')}</p> : (
				<>
					<div className="public-member-articles">{articles.map(article => <CommunityCard key={article._id} boardArticle={article} likeArticleHandler={likeArticleHandler} variant="member" busy={liking} />)}</div>
					{total > limit && <Pagination className="public-member-pagination" page={page} count={Math.ceil(total / limit)} onChange={(_, value) => setPage(value)} aria-label={t('Articles pages')} getItemAriaLabel={(type, value, selected) => type === 'page' ? t(selected ? 'Current page' : 'Go to page', { page: value }) : t(type === 'previous' ? 'Previous page' : 'Next page')} />}
				</>
			)}
		</section>
	);
};

export default MemberArticles;
