import React, { useEffect, useRef, useState } from 'react';
import type { NextPage } from 'next';
import { useRouter } from 'next/router';
import { adminCommunityLabels } from '../../../libs/admin-community-labels';
import withAdminLayout from '../../../libs/components/layout/LayoutAdmin';
import { Button, MenuItem, Tab, Tabs } from '@mui/material';
import Select from '@mui/material/Select';
import TablePagination from '@mui/material/TablePagination';
import CommunityArticleList from '../../../libs/components/admin/community/CommunityArticleList';
import { AllBoardArticlesInquiry } from '../../../libs/types/board-article/board-article.input';
import { BoardArticle } from '../../../libs/types/board-article/board-article';
import { BoardArticleCategory, BoardArticleStatus } from '../../../libs/enums/board-article.enum';
import { confirmationDialogLabels, sweetConfirmAlert } from '../../../libs/sweetAlert';
import { BoardArticleUpdate } from '../../../libs/types/board-article/board-article.update';
import { useMutation, useQuery } from '@apollo/client';
import { REMOVE_BOARD_ARTICLE_BY_ADMIN, UPDATE_BOARD_ARTICLE_BY_ADMIN } from '../../../apollo/admin/mutation';
import { GET_ALL_BOARD_ARTICLES_BY_ADMIN } from '../../../apollo/admin/query';

type ArticleRead = { list: BoardArticle[]; metaCounter: { total: number }[] };
const validRead = (read: ArticleRead | undefined): read is ArticleRead =>
	read != null &&
	Array.isArray(read.list) &&
	Array.isArray(read.metaCounter) &&
	(read.metaCounter.length === 0 || (Number.isInteger(read.metaCounter[0].total) && read.metaCounter[0].total >= 0));

const AdminCommunity: NextPage = ({ initialInquiry }: any) => {
	const router = useRouter();
	const labels = adminCommunityLabels(router.locale);
	const [anchorEl, setAnchorEl] = useState<any>([]);
	const [communityInquiry, setCommunityInquiry] = useState<AllBoardArticlesInquiry>(initialInquiry);
	const inquiryKey = JSON.stringify(communityInquiry);
	const currentKey = useRef(inquiryKey);
	currentKey.current = inquiryKey;
	const mounted = useRef(true);
	const moderationLock = useRef(false);
	const readLock = useRef(false);
	const [moderating, setModerating] = useState(false);
	const [refreshing, setRefreshing] = useState(false);
	const [needsRefresh, setNeedsRefresh] = useState(false);
	const [snapshot, setSnapshot] = useState<{ key: string; read: ArticleRead } | null>(null);
	const [feedback, setFeedback] = useState<'success' | 'acknowledged' | 'uncertain' | 'notSent' | null>(null);
	const value = communityInquiry.search.articleStatus ?? 'ALL';
	const searchType = communityInquiry.search.articleCategory ?? 'ALL';

	/** APOLLO REQUESTS **/
	const [updateBoardArticleByAdmin] = useMutation(UPDATE_BOARD_ARTICLE_BY_ADMIN);
	const [removeBoardArticleByAdmin] = useMutation(REMOVE_BOARD_ARTICLE_BY_ADMIN);

	const query = useQuery(GET_ALL_BOARD_ARTICLES_BY_ADMIN, {
		// Only network reads may replace the authoritative snapshot, not mutation cache broadcasts.
		fetchPolicy: 'no-cache',
		variables: { input: communityInquiry },
		notifyOnNetworkStatusChange: true,
		context: { handleErrorLocally: true },
	});
	const read = query.data?.getAllBoardArticlesByAdmin as ArticleRead | undefined;
	const matchingQuery = JSON.stringify(query.variables?.input) === inquiryKey;
	const reading = query.loading || refreshing || !matchingQuery;
	const readFailed = !reading && (Boolean(query.error) || !validRead(read));
	const matchingSnapshot = snapshot?.key === inquiryKey ? snapshot.read : null;
	const articles = matchingSnapshot?.list ?? [];
	const articleTotal = matchingSnapshot?.metaCounter[0]?.total ?? 0;
	const controlsDisabled = moderating || reading;
	const moderationDisabled = controlsDisabled || readFailed || needsRefresh || !matchingSnapshot;

	/** LIFECYCLES **/
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);
	useEffect(() => {
		if (query.loading || query.error || !matchingQuery || !validRead(read)) return;
		setSnapshot({ key: inquiryKey, read });
		const lastPage = Math.max(1, Math.ceil((read.metaCounter[0]?.total ?? 0) / communityInquiry.limit));
		if (communityInquiry.page > lastPage) {
			setCommunityInquiry((current) =>
				JSON.stringify(current) === inquiryKey ? { ...current, page: lastPage } : current,
			);
		}
	}, [read, query.loading, query.error, matchingQuery, inquiryKey, communityInquiry.limit, communityInquiry.page]);

	const changeInquiry = (inquiry: AllBoardArticlesInquiry) => {
		if (moderationLock.current) return;
		currentKey.current = JSON.stringify(inquiry);
		menuIconCloseHandler();
		setFeedback(null);
		setNeedsRefresh(false);
		setCommunityInquiry(inquiry);
	};

	// All manual recovery is read-only. Never pass a captured inquiry back into refetch.
	const refreshList = async () => {
		if (readLock.current) return false;
		readLock.current = true;
		const key = currentKey.current;
		setRefreshing(true);
		try {
			const result = await query.refetch();
			if (!mounted.current || currentKey.current !== key) return false;
			if (result.error || result.errors?.length || !validRead(result.data?.getAllBoardArticlesByAdmin)) return false;
			setNeedsRefresh(false);
			setFeedback((current) => (current === 'acknowledged' ? 'success' : current));
			return true;
		} catch {
			return false;
		} finally {
			readLock.current = false;
			if (mounted.current) setRefreshing(false);
		}
	};

	/** HANDLERS **/
	const changePageHandler = async (event: unknown, newPage: number) => {
		changeInquiry({ ...communityInquiry, page: newPage + 1 });
	};

	const changeRowsPerPageHandler = async (event: React.ChangeEvent<HTMLInputElement>) => {
		changeInquiry({ ...communityInquiry, limit: parseInt(event.target.value, 10), page: 1 });
	};

	const menuIconClickHandler = (e: any, index: number) => {
		if (moderationLock.current || readLock.current || moderationDisabled) return;
		const tempAnchor = anchorEl.slice();
		tempAnchor[index] = e.currentTarget;
		setAnchorEl(tempAnchor);
	};

	const menuIconCloseHandler = () => {
		setAnchorEl([]);
	};

	const tabChangeHandler = async (event: any, newValue: string) => {
		const { articleStatus, ...search } = communityInquiry.search;
		changeInquiry({
			...communityInquiry,
			page: 1,
			search: { ...search, ...(newValue === 'ALL' ? {} : { articleStatus: newValue as BoardArticleStatus }) },
		});
	};

	const searchTypeHandler = async (newValue: string) => {
		const { articleCategory, ...search } = communityInquiry.search;
		changeInquiry({
			...communityInquiry,
			page: 1,
			search: { ...search, ...(newValue === 'ALL' ? {} : { articleCategory: newValue as BoardArticleCategory }) },
		});
	};

	const moderateArticle = async (id: string, updateData?: BoardArticleUpdate) => {
		if (moderationLock.current || readLock.current || moderationDisabled || currentKey.current !== inquiryKey) return;
		moderationLock.current = true;
		setModerating(true);
		menuIconCloseHandler();
		const key = currentKey.current;
		const current = () => mounted.current && currentKey.current === key;
		try {
			if (!updateData) {
				try {
					if (!(await sweetConfirmAlert(labels.confirmRemove, confirmationDialogLabels(router.locale)))) return;
				} catch {
					if (current()) setFeedback('notSent');
					return;
				}
			}
			if (!current()) return;
			setFeedback(null);
			let acknowledged = false;
			try {
				const result = updateData
					? await updateBoardArticleByAdmin({ variables: { input: updateData }, context: { handleErrorLocally: true } })
					: await removeBoardArticleByAdmin({ variables: { input: id }, context: { handleErrorLocally: true } });
				const receipt = updateData ? result.data?.updateBoardArticleByAdmin : result.data?.removeBoardArticleByAdmin;
				acknowledged =
					!result.errors?.length &&
					receipt?._id === id &&
					receipt.articleStatus === (updateData?.articleStatus ?? BoardArticleStatus.DELETE);
			} catch {
				// A backend counter update or lost response can fail after the article write.
				// Without a reliable receipt, neither failure nor success of that write is proven.
			}
			if (!current()) return;
			setNeedsRefresh(true);
			if (!acknowledged) {
				setFeedback('uncertain');
				return;
			}
			const refreshed = await refreshList();
			if (current()) setFeedback(refreshed ? 'success' : 'acknowledged');
		} finally {
			moderationLock.current = false;
			if (mounted.current) setModerating(false);
		}
	};
	const updateArticleHandler = (updateData: BoardArticleUpdate) => moderateArticle(updateData._id, updateData);
	const removeArticleHandler = (id: string) => moderateArticle(id);

	return (
		<div className="content admin-community">
			<h1>{labels.title}</h1>
			<div className="table-wrap" aria-busy={reading || moderating}>
				<Tabs
					value={value}
					onChange={tabChangeHandler}
					aria-label={labels.tabsLabel}
					variant="fullWidth"
					className="article-tabs"
				>
					<Tab value="ALL" label={labels.all} disabled={moderating} />
					{Object.values(BoardArticleStatus).map((status) => (
						<Tab key={status} value={status} label={labels.statuses[status]} disabled={moderating} />
					))}
				</Tabs>
				<div className="article-filters">
					<label htmlFor="admin-article-category">{labels.category}</label>
					<Select
						disabled={moderating}
						id="admin-article-category"
						value={searchType}
						onChange={(event) => searchTypeHandler(event.target.value)}
						inputProps={{ 'aria-label': labels.category }}
						MenuProps={{ className: 'admin-community-menu' }}
					>
						<MenuItem value="ALL">{labels.allCategories}</MenuItem>
						{Object.values(BoardArticleCategory).map((category) => (
							<MenuItem value={category} key={category}>
								{labels.categories[category]}
							</MenuItem>
						))}
					</Select>
				</div>
				{(reading || moderating) && (
					<p className="article-read-status" role="status">
						{moderating ? labels.moderating : matchingSnapshot ? labels.refreshing : labels.loading}
					</p>
				)}
				{(readFailed || needsRefresh || feedback) && (
					<div className="article-recovery" role={feedback === 'success' && !readFailed ? 'status' : 'alert'}>
						<p>
							{feedback === 'notSent'
								? labels.moderationNotSent
								: feedback === 'uncertain'
								? labels.uncertain
								: feedback === 'acknowledged'
								? labels.completedStale
								: readFailed || needsRefresh
								? matchingSnapshot
									? labels.stale
									: labels.loadError
								: labels.moderationSuccess}
						</p>
						{(readFailed || needsRefresh || feedback === 'uncertain') && (
							<Button
								disabled={controlsDisabled}
								onClick={() => {
									if (!moderationLock.current) void refreshList();
								}}
							>
								{matchingSnapshot ? labels.refreshList : labels.retryLoading}
							</Button>
						)}
					</div>
				)}
				{matchingSnapshot && (
					<CommunityArticleList
						articles={articles}
						disabled={moderationDisabled}
						anchorEl={anchorEl}
						menuIconClickHandler={menuIconClickHandler}
						menuIconCloseHandler={menuIconCloseHandler}
						updateArticleHandler={updateArticleHandler}
						removeArticleHandler={removeArticleHandler}
					/>
				)}
				<TablePagination
					rowsPerPageOptions={[10, 20, 40, 60]}
					component="div"
					count={articleTotal}
					rowsPerPage={communityInquiry.limit}
					SelectProps={{ disabled: controlsDisabled }}
					backIconButtonProps={{ disabled: controlsDisabled || communityInquiry.page <= 1 }}
					nextIconButtonProps={{
						disabled: controlsDisabled || communityInquiry.page * communityInquiry.limit >= articleTotal,
					}}
					page={Math.min(communityInquiry.page - 1, Math.max(0, Math.ceil(articleTotal / communityInquiry.limit) - 1))}
					onPageChange={changePageHandler}
					onRowsPerPageChange={changeRowsPerPageHandler}
					labelRowsPerPage={labels.rowsPerPage}
					labelDisplayedRows={({ from, to, count }) =>
						labels.pagination
							.replace('{{from}}', String(from))
							.replace('{{to}}', String(to))
							.replace('{{total}}', String(count))
					}
					getItemAriaLabel={(type) => (type === 'previous' ? labels.previousPage : labels.nextPage)}
				/>
			</div>
		</div>
	);
};

AdminCommunity.defaultProps = {
	initialInquiry: {
		page: 1,
		limit: 10,
		sort: 'createdAt',
		direction: 'DESC',
		search: {},
	},
};

export default withAdminLayout(AdminCommunity);
