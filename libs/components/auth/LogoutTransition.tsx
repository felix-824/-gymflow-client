import React, { ReactNode } from 'react';
import { useReactiveVar } from '@apollo/client';
import { useRouter } from 'next/router';
import Image from 'next/image';
import { GlobalStyles } from '@mui/material';
import { styled } from '@mui/material/styles';
import { logoutInProgressVar } from '../../../apollo/store';
import { adminWorkspaceLabels } from '../../admin-workspace-labels';

const TransitionSurface = styled('main')({
	position: 'fixed',
	inset: 0,
	width: '100%',
	height: '100%',
	'@supports (height: 100dvh)': { height: '100dvh' },
	display: 'flex',
	overflow: 'auto',
	boxSizing: 'border-box',
	padding:
		'max(24px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left))',
	backgroundColor: '#f7f8fa',
	color: '#12151d',
	'& .logout-transition-content': { margin: 'auto', maxWidth: '100%', textAlign: 'center' },
	'& .logout-transition-brand': {
		display: 'flex',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 8,
		marginBottom: 24,
	},
	'& .logout-transition-brand span': { fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.4 },
	'& .logout-transition-status': { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 },
	'& .logout-transition-status p': {
		margin: 0,
		minWidth: 0,
		fontSize: 16,
		lineHeight: 1.5,
		color: '#4b535e',
		overflowWrap: 'anywhere',
	},
	'& .logout-transition-progress': {
		width: 20,
		height: 20,
		flexShrink: 0,
		borderRadius: '50%',
		border: '2px solid #dce0e6',
		borderTopColor: '#eb6753',
		animation: 'gymflow-logout-spin 1s linear infinite',
		'@media (prefers-reduced-motion: reduce)': { animation: 'none' },
	},
	'@keyframes gymflow-logout-spin': { to: { transform: 'rotate(360deg)' } },
});

const LogoutTransition = ({ children }: { children: ReactNode }) => {
	const loggingOut = useReactiveVar(logoutInProgressVar);
	const router = useRouter();
	if (loggingOut)
		return (
			<>
				<GlobalStyles
					styles={{ 'html:has(.logout-transition), body:has(.logout-transition)': { overflow: 'hidden' } }}
				/>
				<TransitionSurface className="logout-transition" aria-busy="true">
					<div className="logout-transition-content">
						<div className="logout-transition-brand">
							<Image src="/img/logo/gymflow-mark.svg" alt="" width={36} height={36} unoptimized />
							<span>GymFlow</span>
						</div>
						<div className="logout-transition-status">
							<span className="logout-transition-progress" aria-hidden="true" />
							<p role="status">{adminWorkspaceLabels(router.locale).loggingOut}</p>
						</div>
					</div>
				</TransitionSurface>
			</>
		);
	return <>{children}</>;
};

export default LogoutTransition;
