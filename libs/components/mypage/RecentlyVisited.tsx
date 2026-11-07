import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Button, Pagination } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import { useApolloClient, useReactiveVar } from '@apollo/client';
import { GET_VISITED } from '../../../apollo/user/query';
import { authErrorVar, authReadyVar, userVar } from '../../../apollo/store';
import { getAuthSessionId, updateUserInfo } from '../../auth';
import { recentlyVisitedLabels } from '../../recently-visited-labels';
import { Programs } from '../../types/program/program';
import ProgramCard from '../program/ProgramCard';

const historyLimit = 6;

function HistoryContent({ memberId, sessionId }: { memberId: string; sessionId: string }) {
	const router = useRouter();
	const labels = recentlyVisitedLabels(router.locale);
	const client = useApolloClient();
	const [result, setResult] = useState<Programs | null>(null);
	const [page, setPage] = useState(1);
	const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
	const mounted = useRef(false);
	const request = useRef(0);
	const pageRef = useRef(1);
	const reading = useRef(false);
	const activeAccount = useCallback(
		() =>
			mounted.current &&
			authReadyVar() &&
			!authErrorVar() &&
			userVar()._id === memberId &&
			userVar().memberStatus === 'ACTIVE' &&
			getAuthSessionId() === sessionId,
		[memberId, sessionId],
	);

	/** APOLLO REQUESTS **/
	const readHistory = useCallback(
		async (requestedPage = pageRef.current) => {
			if (!activeAccount() || reading.current) return;
			const sequence = ++request.current;
			reading.current = true;
			setResult(null);
			setState('loading');
			try {
				let nextPage = requestedPage;
				while (activeAccount() && sequence === request.current) {
					// Match Favorites: read the server without caching/deduplicating private account results.
					const response = await client.query<{ getVisited: Programs }>({
						query: GET_VISITED,
						variables: { input: { page: nextPage, limit: historyLimit } },
						fetchPolicy: 'no-cache',
						context: { queryDeduplication: false, handleErrorLocally: true },
					});
					if (!activeAccount() || sequence !== request.current) return;
					const next = response.data?.getVisited;
					if (!next || !Array.isArray(next.list)) throw new Error('Missing history result');
					const total = next.metaCounter?.[0]?.total ?? 0;
					const lastPage = Math.max(1, Math.ceil(total / historyLimit));
					if (nextPage > lastPage) {
						nextPage = lastPage;
						continue;
					}
					pageRef.current = nextPage;
					setPage(nextPage);
					setResult(next);
					setState('ready');
					return;
				}
			} catch {
				if (activeAccount() && sequence === request.current) setState('error');
			} finally {
				if (sequence === request.current) reading.current = false;
			}
		},
		[activeAccount, client],
	);

	/** LIFECYCLES **/
	useEffect(() => {
		mounted.current = true;
		void readHistory();
		return () => {
			mounted.current = false;
			reading.current = false;
			request.current += 1;
		};
	}, [readHistory]);

	const total = result?.metaCounter?.[0]?.total ?? 0;
	return (
		<section className="history-collection" aria-label={labels.title} aria-busy={state === 'loading'}>
			{state === 'loading' ? (
				<p className="history-state" role="status">
					{labels.loading}
				</p>
			) : state === 'error' ? (
				<div className="history-state" role="alert">
					<h2>{labels.errorTitle}</h2>
					<p>{labels.errorCopy}</p>
					<Button onClick={() => void readHistory()}>{labels.retry}</Button>
				</div>
			) : result && result.list.length === 0 ? (
				<div className="history-state history-empty">
					<HistoryOutlinedIcon aria-hidden="true" />
					<h2>{labels.emptyTitle}</h2>
					<p>{labels.emptyCopy}</p>
					<Link passHref className="history-action" href="/program">
						{labels.explore}
						<ArrowForwardRoundedIcon />
					</Link>
				</div>
			) : result ? (
				<>
					<p className="history-count" aria-live="polite">
						{(total === 1 ? labels.countOne : labels.countOther).replace('{count}', String(total))}
					</p>
					<div className="history-program-grid">
						{result.list.map((program) => (
							<ProgramCard key={program._id} program={program} variant="discovery" />
						))}
					</div>
					{total > historyLimit && (
						<Pagination
							className="history-pagination"
							count={Math.ceil(total / historyLimit)}
							page={page}
							siblingCount={0}
							boundaryCount={1}
							aria-label={labels.pagination}
							onChange={(_, value) => void readHistory(value)}
							getItemAriaLabel={(type, value, selected) =>
								type === 'page'
									? (selected ? labels.currentPage : labels.page).replace('{page}', String(value))
									: labels[type]
							}
						/>
					)}
				</>
			) : null}
		</section>
	);
}

const RecentlyVisited = () => {
	const router = useRouter();
	const labels = recentlyVisitedLabels(router.locale);
	const user = useReactiveVar(userVar);
	const ready = useReactiveVar(authReadyVar);
	const authError = useReactiveVar(authErrorVar);
	const sessionId = getAuthSessionId();
	const initializing = !ready || !router.isReady;
	const signedIn = Boolean(user._id && user.memberStatus === 'ACTIVE');
	return (
		<div id="recently-visited-page" className="account-history-page">
			<Link passHref className="history-back" href="/mypage">
				<ArrowBackRoundedIcon />
				{labels.account}
			</Link>
			<header className="history-heading">
				<h1>{labels.title}</h1>
				<p>{labels.description}</p>
			</header>
			{initializing ? (
				<p className="history-state" role="status">
					{labels.restoring}
				</p>
			) : authError ? (
				<div className="history-state" role="alert">
					<p>{labels.sessionError}</p>
					<Button onClick={() => void updateUserInfo()}>{labels.retry}</Button>
				</div>
			) : !signedIn ? (
				<div className="history-state">
					<p>{labels.signInCopy}</p>
					<Link
						className="history-action"
						href={{ pathname: '/account/join', query: { referrer: '/mypage?category=recentlyVisited' } }}
					>
						{labels.signIn}
					</Link>
				</div>
			) : (
				<HistoryContent key={`${user._id}:${sessionId}`} memberId={user._id} sessionId={sessionId} />
			)}
		</div>
	);
};

export default RecentlyVisited;
