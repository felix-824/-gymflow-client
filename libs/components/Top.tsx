import React, { useCallback, useEffect, useRef } from 'react';
import { useState } from 'react';
import { useRouter, withRouter, NextRouter } from 'next/router';
import { useTranslation } from 'next-i18next';
import { logOut } from '../auth';
import { Stack, Box, useMediaQuery } from '@mui/material';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import { alpha, styled } from '@mui/material/styles';
import Menu, { MenuProps } from '@mui/material/Menu';
import AccountCircleOutlinedIcon from '@mui/icons-material/AccountCircleOutlined';
import { CaretDown } from 'phosphor-react';
import useDeviceDetect from '../hooks/useDeviceDetect';
import Link from 'next/link';
import { useReactiveVar } from '@apollo/client';
import { userVar } from '../../apollo/store';
import { Logout } from '@mui/icons-material';
import { REACT_APP_API_URL } from '../config';
import { motion, useReducedMotion } from 'framer-motion';
import { ProgramsHeader } from './program/ProgramsNavigation';
import GlobalProgramSearch from './GlobalProgramSearch';
import { isActiveAdmin } from '../admin-workspace';
import { adminWorkspaceLabels } from '../admin-workspace-labels';

const MotionStack = motion.create(Stack);

const DefaultTop = () => {
	const device = useDeviceDetect();
	const mobileViewport = useMediaQuery('(max-width:767px)');
	const user = useReactiveVar(userVar);
	const { t, i18n } = useTranslation('common');
	const { t: gymT } = useTranslation('gyms');
	const router = useRouter();
	const admin = isActiveAdmin(user);
	const accountLabel = admin ? adminWorkspaceLabels(router.locale).workspace : t('My Page');
	const isHome = router.pathname === '/';
	const shouldReduceMotion = useReducedMotion();
	const NavbarContent = isHome ? MotionStack : Stack;
	const [motionReady, setMotionReady] = useState(false);
	const [searchHeight, setSearchHeight] = useState(0);
	const [anchorEl2, setAnchorEl2] = useState<null | HTMLElement>(null);
	const lang = router.locale === 'kr' || router.locale === 'ru' ? router.locale : 'en';
	const drop = Boolean(anchorEl2);
	const [colorChange, setColorChange] = useState(false);
	const [anchorEl, setAnchorEl] = React.useState<any | HTMLElement>(null);
	let open = Boolean(anchorEl);
	const [bgColor, setBgColor] = useState<boolean>(false);
	const [logoutAnchor, setLogoutAnchor] = React.useState<null | HTMLElement>(null);
	const logoutOpen = Boolean(logoutAnchor);

	/** LIFECYCLES **/
	useEffect(() => {
		setMotionReady(true);
	}, []);

	useEffect(() => {
		switch (router.pathname) {
			case '/program/detail':
				setBgColor(true);
				break;
			default:
				setBgColor(false);
				break;
		}
	}, [router]);
	useEffect(() => {
		const changeNavbarColor = () => setColorChange(window.scrollY >= 50);
		changeNavbarColor();
		window.addEventListener('scroll', changeNavbarColor, { passive: true });
		return () => window.removeEventListener('scroll', changeNavbarColor);
	}, []);

	/** HANDLERS **/
	const langClick = (e: any) => {
		setAnchorEl2(e.currentTarget);
	};

	const langClose = () => {
		setAnchorEl2(null);
	};

	const langChoice = useCallback(
		async (e: any) => {
			const nextLocale = e.currentTarget.id;
			if (!['en', 'kr', 'ru'].includes(nextLocale)) return;
			localStorage.setItem('locale', nextLocale);
			setAnchorEl2(null);
			await router.push(router.asPath, router.asPath, { locale: nextLocale });
		},
		[router],
	);

	const handleClose = () => {
		setAnchorEl(null);
	};

	const handleHover = (event: any) => {
		if (anchorEl !== event.currentTarget) {
			setAnchorEl(event.currentTarget);
		} else {
			setAnchorEl(null);
		}
	};

	const StyledMenu = styled((props: MenuProps) => (
		<Menu
			elevation={0}
			anchorOrigin={{
				vertical: 'bottom',
				horizontal: 'right',
			}}
			transformOrigin={{
				vertical: 'top',
				horizontal: 'right',
			}}
			{...props}
		/>
	))(({ theme }) => ({
		'& .MuiPaper-root': {
			top: '109px',
			borderRadius: 6,
			marginTop: theme.spacing(1),
			minWidth: 160,
			color: theme.palette.mode === 'light' ? 'rgb(55, 65, 81)' : theme.palette.grey[300],
			boxShadow:
				'rgb(255, 255, 255) 0px 0px 0px 0px, rgba(0, 0, 0, 0.05) 0px 0px 0px 1px, rgba(0, 0, 0, 0.1) 0px 10px 15px -3px, rgba(0, 0, 0, 0.05) 0px 4px 6px -2px',
			'& .MuiMenu-list': {
				padding: '4px 0',
			},
			'& .MuiMenuItem-root': {
				'& .MuiSvgIcon-root': {
					fontSize: 18,
					color: theme.palette.text.secondary,
					marginRight: theme.spacing(1.5),
				},
				'&:active': {
					backgroundColor: alpha(theme.palette.primary.main, theme.palette.action.selectedOpacity),
				},
			},
		},
	}));

	if (device === 'mobile' && admin)
		return (
			<div className="programs-header-scope">
				<ProgramsHeader />
			</div>
		);
	if (device == 'mobile') {
		return (
			<Stack className={'top'}>
				<GlobalProgramSearch />
				<Link href={'/'}>
					<div>{t('Home')}</div>
				</Link>
				<Link href={'/program'}>
					<div>{t('Programs')}</div>
				</Link>
				<Link href={'/gym'} passHref>
					<div>{gymT('navigation')}</div>
				</Link>
				<Link href={'/trainer'}>
					<div> {t('Trainers')} </div>
				</Link>
				<Link href={'/community?articleCategory=FREE'}>
					<div> {t('Community')} </div>
				</Link>
			</Stack>
		);
	} else {
		return (
			<Stack className={'navbar'}>
				<Stack
					className={`navbar-main ${isHome ? 'home-navbar' : ''} ${colorChange ? 'transparent' : ''} ${
						bgColor ? 'transparent' : ''
					}`}
				>
					<NavbarContent
						className={'container'}
						{...(isHome
							? {
									initial: false as const,
									animate:
										motionReady && shouldReduceMotion === false
											? { opacity: [0, 1], y: [-6, 0] }
											: { opacity: 1, y: 0 },
									transition: { duration: shouldReduceMotion ? 0 : 0.32, ease: 'easeOut' as const },
							  }
							: {})}
					>
						<Box component={'div'} className={'logo-box'}>
							<Link href={'/'}>
								<img src="/img/logo/logoWhite.svg" alt="GymFlow" className={'gymflow-logo'} />
							</Link>
						</Box>
						<Box component={'div'} className={'router-box'}>
							<Link href={'/'}>
								<div>{t('Home')}</div>
							</Link>
							<Link href={'/program'}>
								<div>{t('Programs')}</div>
							</Link>
							<Link href={'/gym'} passHref>
								<div>{gymT('navigation')}</div>
							</Link>
							<Link href={'/trainer'}>
								<div> {t('Trainers')} </div>
							</Link>
							<Link href={'/community?articleCategory=FREE'}>
								<div> {t('Community')} </div>
							</Link>
							{user?._id && (
								<Link href={admin ? '/_admin' : '/mypage'}>
									<div> {accountLabel} </div>
								</Link>
							)}
							{!mobileViewport && (
								<Link href={'/help'}>
									<div> {t('CS')} </div>
								</Link>
							)}
						</Box>
						<Box component={'div'} className={'user-box global-search-utilities'}>
							<GlobalProgramSearch onDesktopHeightChange={setSearchHeight} />
							{user?._id ? (
								<>
									<button
										type="button"
										className={'login-user'}
										aria-label={accountLabel}
										aria-controls="basic-menu"
										aria-expanded={logoutOpen}
										onClick={(event) => setLogoutAnchor(event.currentTarget)}
										style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer' }}
									>
										<img
											src={
												user?.memberImage ? `${REACT_APP_API_URL}/${user?.memberImage}` : '/img/profile/defaultUser.svg'
											}
											alt=""
										/>
									</button>

									<Menu
										id="basic-menu"
										anchorEl={logoutAnchor}
										open={logoutOpen}
										onClose={() => {
											setLogoutAnchor(null);
										}}
										sx={{ mt: '5px' }}
									>
										{admin && (
											<MenuItem component={Link} href="/_admin" onClick={() => setLogoutAnchor(null)}>
												{accountLabel}
											</MenuItem>
										)}
										<MenuItem onClick={() => logOut()}>
											<Logout fontSize="small" style={{ color: 'blue', marginRight: '10px' }} />
											{admin ? adminWorkspaceLabels(router.locale).logout : t('Program navigation.Logout')}
										</MenuItem>
									</Menu>
								</>
							) : (
								<Link href={'/account/join'}>
									<div className={'join-box'}>
										<AccountCircleOutlinedIcon />
										<span>
											{t('Login')} / {t('Register')}
										</span>
									</div>
								</Link>
							)}

							<div className={'lan-box'}>
								<Button
									disableRipple
									id="default-language-button"
									className="btn-lang"
									aria-label={t('Program navigation.Language', { locale: lang.toUpperCase() })}
									aria-haspopup="menu"
									aria-expanded={drop}
									aria-controls={drop ? 'default-language-menu' : undefined}
									onClick={langClick}
									endIcon={<CaretDown size={14} color="#616161" weight="fill" />}
								>
									<Box component={'div'} className={'flag'}>
										<img src={`/img/flag/lang${lang}.png`} alt="" />
									</Box>
								</Button>

								<StyledMenu
									id="default-language-menu"
									anchorEl={anchorEl2}
									open={drop}
									onClose={langClose}
									MenuListProps={{ 'aria-labelledby': 'default-language-button' }}
									sx={{ position: 'absolute' }}
								>
									<MenuItem
										disableRipple
										onClick={langChoice}
										id="en"
										role="menuitemradio"
										aria-checked={lang === 'en'}
										selected={lang === 'en'}
									>
										<img
											className="img-flag"
											src={'/img/flag/langen.png'}
											alt=""
										/>
										{t('Program navigation.en')}
									</MenuItem>
									<MenuItem
										disableRipple
										onClick={langChoice}
										id="kr"
										role="menuitemradio"
										aria-checked={lang === 'kr'}
										selected={lang === 'kr'}
									>
										<img
											className="img-flag"
											src={'/img/flag/langkr.png'}
											alt=""
										/>
										{t('Program navigation.kr')}
									</MenuItem>
									<MenuItem
										disableRipple
										onClick={langChoice}
										id="ru"
										role="menuitemradio"
										aria-checked={lang === 'ru'}
										selected={lang === 'ru'}
									>
										<img
											className="img-flag"
											src={'/img/flag/langru.png'}
											alt=""
										/>
										{t('Program navigation.ru')}
									</MenuItem>
								</StyledMenu>
							</div>
						</Box>
					</NavbarContent>
				</Stack>
				<div className="global-program-search-space" style={{ height: searchHeight }} aria-hidden={true} />
			</Stack>
		);
	}
};

const Top = ({ variant = 'default' }: { router: NextRouter; variant?: 'default' | 'programs' }) => {
	const router = useRouter();
	const tabletViewport = useMediaQuery('(min-width:768px) and (max-width:1199px)');
	const tabletHeader = tabletViewport && (router.pathname === '/program/detail' || router.pathname === '/trainer');
	if (variant === 'programs') return <ProgramsHeader />;
	if (tabletHeader)
		return (
			<div className="programs-header-scope">
				<ProgramsHeader />
			</div>
		);
	return <DefaultTop />;
};

export default withRouter(Top);
