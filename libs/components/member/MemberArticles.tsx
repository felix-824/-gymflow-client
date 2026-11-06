import React, { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Button, Pagination } from '@mui/material';
import CommunityCard from '../common/CommunityCard';
import { GET_BOARD_ARTICLES } from '../../../apollo/user/query';
import { LIKE_TARGET_BOARD_ARTICLE } from '../../../apollo/user/mutation';
import { BoardArticles } from '../../types/board-article/board-article';
import { Messages } from '../../config';
import { publicMemberId } from '../../public-member';
import { sweetErrorHandling } from '../../sweetAlert';

const MemberArticles = ({ memberId }: { memberId: string }) => {
	const [page, setPage] = useState(1);
	const [liking, setLiking] = useState(false);
	const limit = 6;
	const [likeTargetBoardArticle] = useMutation(LIKE_TARGET_BOARD_ARTICLE);
	const { data, loading, error, refetch } = useQuery<{ getBoardArticles: BoardArticles }>(GET_BOARD_ARTICLES, {
		variables: { input: { page, limit, sort: 'createdAt', direction: 'DESC', search: { memberId } } },
		skip: !publicMemberId(memberId),
		fetchPolicy: 'network-only',
		notifyOnNetworkStatusChange: true,
	});
	const articles = data?.getBoardArticles?.list ?? [];
	const total = data?.getBoardArticles?.metaCounter?.[0]?.total ?? 0;
	const likeArticleHandler = async (event: React.MouseEvent, user: { _id?: string }, id: string) => {
		event.stopPropagation();
		if (liking || !id) return;
		try {
			if (!user._id) throw new Error(Messages.error2);
			setLiking(true);
			await likeTargetBoardArticle({ variables: { input: id } });
			await refetch();
		} catch (err) {
			await sweetErrorHandling(err);
		} finally {
			setLiking(false);
		}
	};
	return (
		<section className="public-member-content" aria-labelledby="member-articles-title" aria-busy={loading}>
			<h2 id="member-articles-title">Articles</h2>
			{loading ? <p className="public-member-state" role="status">Loading articles…</p> : error ? (
				<div className="public-member-state" role="alert"><p>We couldn’t load these articles.</p><Button onClick={() => void refetch().catch(() => undefined)}>Try again</Button></div>
			) : articles.length === 0 ? <p className="public-member-state">No public articles to show yet.</p> : (
				<>
					<div className="public-member-articles">{articles.map(article => <CommunityCard key={article._id} boardArticle={article} likeArticleHandler={likeArticleHandler} variant="member" busy={liking} />)}</div>
					{total > limit && <Pagination className="public-member-pagination" page={page} count={Math.ceil(total / limit)} onChange={(_, value) => setPage(value)} aria-label="Articles pages" />}
				</>
			)}
		</section>
	);
};

export default MemberArticles;
