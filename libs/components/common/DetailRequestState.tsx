import React, { useRef, useState } from 'react';
import Link, { LinkProps } from 'next/link';
import { Box, Button, Typography } from '@mui/material';
import { useTranslation } from 'next-i18next';

interface DetailRequestStateProps {
	state: 'loading' | 'invalid' | 'unavailable' | 'error';
	title: string;
	description?: string;
	onRetry?: () => Promise<unknown>;
	backHref: LinkProps['href'];
	backLabel: string;
}

const DetailRequestState = ({ state, title, description, onRetry, backHref, backLabel }: DetailRequestStateProps) => {
	const { t } = useTranslation('detail-recovery');
	const pending = useRef(false);
	const [retrying, setRetrying] = useState(false);
	const retry = async () => {
		if (!onRetry || pending.current) return;
		pending.current = true;
		setRetrying(true);
		try {
			await onRetry();
		} catch {
			// The query keeps the localized recovery state available after another failure.
		} finally {
			pending.current = false;
			setRetrying(false);
		}
	};
	return (
		<Box
			component="section"
			className="detail-request-state"
			role={state === 'error' ? 'alert' : 'status'}
			aria-busy={state === 'loading' || retrying}
			sx={{
				width: '100%',
				minWidth: 0,
				boxSizing: 'border-box',
				textAlign: 'center',
				color: '#17191f',
				px: { xs: 2, sm: 3 },
				pt: 5,
				pb: { xs: 'calc(128px + env(safe-area-inset-bottom, 0px))', md: 6 },
				overflowWrap: 'anywhere',
				'& h1': { fontSize: { xs: '1.5rem', sm: '1.875rem' }, fontWeight: 600, mb: 2 },
				'& p': { maxWidth: '60ch', mx: 'auto', mb: 3 },
				'& .detail-request-actions': { display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 2 },
				'& button, & a': {
					minHeight: 44,
					boxSizing: 'border-box',
					px: 2,
					py: 1,
					display: 'inline-flex',
					alignItems: 'center',
					justifyContent: 'center',
					whiteSpace: 'normal',
				},
				'& a': { color: 'inherit', textDecoration: 'underline', textUnderlineOffset: '3px' },
				'& button': { color: '#a53425' },
				'& button:focus-visible, & a:focus-visible': { outline: '2px solid currentColor', outlineOffset: 3 },
				'@media (prefers-reduced-motion: reduce)': { '& button, & a': { transition: 'none' } },
			}}
		>
			<Typography component="h1">{title}</Typography>
			{description && <Typography>{description}</Typography>}
			<div className="detail-request-actions">
				{state === 'error' && onRetry && (
					<Button type="button" onClick={() => void retry()} disabled={retrying} aria-busy={retrying} disableRipple>
						{t(retrying ? 'retrying' : 'retry')}
					</Button>
				)}
				<Link href={backHref}>{backLabel}</Link>
			</div>
		</Box>
	);
};

export default DetailRequestState;
