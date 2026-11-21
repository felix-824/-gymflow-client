import { Stack, Box, useMediaQuery } from '@mui/material';
import Link from 'next/link';
import Image from 'next/image';
import moment from 'moment';
import { useTranslation } from 'next-i18next';
import useDeviceDetect from '../hooks/useDeviceDetect';
import { useReactiveVar } from '@apollo/client';
import { userVar } from '../../apollo/store';
import { isActiveAdmin } from '../admin-workspace';
import { adminWorkspaceLabels } from '../admin-workspace-labels';
import AppleIcon from '@mui/icons-material/Apple';
import InstagramIcon from '@mui/icons-material/Instagram';
import YouTubeIcon from '@mui/icons-material/YouTube';
import TelegramIcon from '@mui/icons-material/Telegram';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import LocationOnRoundedIcon from '@mui/icons-material/LocationOnRounded';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import enFooter from '../../public/locales/en/footer.json';
import krFooter from '../../public/locales/kr/footer.json';
import ruFooter from '../../public/locales/ru/footer.json';

const Footer = ({ variant = 'default' }: { variant?: 'default' | 'programs' | 'home' }) => {
	const { t, i18n } = useTranslation('common');
	const user = useReactiveVar(userVar);
	const admin = isActiveAdmin(user);
	const accountHref = admin ? '/_admin' : '/mypage';
	const accountLabel = admin ? adminWorkspaceLabels(i18n?.language).workspace : t('My Page');
	const { t: gymT } = useTranslation('gyms');
	const device = useDeviceDetect();
	const mobile = useMediaQuery('(max-width:767px)') || device === 'mobile';
	if (variant === 'home') {
		const language = i18n.resolvedLanguage || i18n.language;
		const copy = language === 'kr' ? krFooter : language === 'ru' ? ruFooter : enFooter;
		const backToTopHandler = () => {
			window.scrollTo({
				top: 0,
				behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
			});
		};
		return (
			<footer className="home-footer">
				<div className="home-footer-inner">
					<div className="home-footer-main">
						<div className="home-footer-brand">
							<Link href="/" passHref className="home-footer-logo" aria-label={t('Program navigation.GymFlow home')}>
								<Image src="/img/logo/gymflow-mark.svg" width={48} height={48} alt="" />
								<span>GymFlow</span>
							</Link>
							<p>{t('Home footer.Description')}</p>
							<div className="home-footer-contact">
								<span>
									<LocationOnRoundedIcon aria-hidden="true" />
									{copy.location}
								</span>
								<Link href="/help" passHref>
									<MailOutlineRoundedIcon aria-hidden="true" />
									{copy.helpCenter}
								</Link>
							</div>
						</div>
						<nav className="home-footer-links" aria-labelledby="home-footer-explore-title">
							<h2 id="home-footer-explore-title">{t('Home footer.Explore')}</h2>
							<Link href="/program" passHref>
								{t('Programs')}
							</Link>
							<Link href="/gym" passHref>
								{gymT('navigation')}
							</Link>
							<Link href="/trainer" passHref>
								{t('Trainers')}
							</Link>
							<Link href="/community?articleCategory=FREE" passHref>
								{t('Community')}
							</Link>
						</nav>
						<nav className="home-footer-links" aria-labelledby="home-footer-support-title">
							<h2 id="home-footer-support-title">{t('Home footer.Support')}</h2>
							<Link href={accountHref} passHref>
								{accountLabel}
							</Link>
							<Link href="/help" passHref>
								{copy.help}
							</Link>
							<Link href="/about" passHref>
								{t('About GymFlow')}
							</Link>
						</nav>
						<div className="home-footer-connect">
							<section className="home-footer-app" aria-labelledby="home-footer-app-title">
								<h2 id="home-footer-app-title">
									{copy.appPrefix}
									<span>GymFlow</span>
									{copy.appSuffix}
								</h2>
								<p>{copy.appDescription}</p>
								<div className="home-footer-stores" aria-describedby="home-footer-app-status">
									<div className="home-footer-store" role="img" aria-label={`App Store — ${copy.comingSoon}`}>
										<AppleIcon aria-hidden="true" />
										<span>
											<small>{copy.appStoreCaption}</small>
											<strong>App Store</strong>
										</span>
									</div>
									<div className="home-footer-store" role="img" aria-label={`Google Play — ${copy.comingSoon}`}>
										<svg viewBox="0 0 24 26" aria-hidden="true">
											<path fill="#32bbff" d="M1 1 14 13 1 25Z" />
											<path fill="#00d26a" d="m1 1 16 9-3 3Z" />
											<path fill="#ffce00" d="m14 13 3-3 6 3-6 3Z" />
											<path fill="#ff5353" d="m1 25 13-12 3 3Z" />
										</svg>
										<span>
											<small>{copy.googlePlayCaption}</small>
											<strong>Google Play</strong>
										</span>
									</div>
								</div>
								<p id="home-footer-app-status" className="home-footer-status">
									{copy.comingSoon}
								</p>
							</section>
							<section className="home-footer-social" aria-labelledby="home-footer-social-title">
								<div className="home-footer-social-heading">
									<h2 id="home-footer-social-title">{copy.follow}</h2>
									<span className="home-footer-status">{copy.comingSoon}</span>
								</div>
								<ul aria-label={`${copy.follow} — ${copy.comingSoon}`}>
									<li>
										<span title={`Instagram — ${copy.comingSoon}`}>
											<InstagramIcon aria-hidden="true" />
											<span className="home-footer-sr-only">Instagram</span>
										</span>
									</li>
									<li>
										<span title={`YouTube — ${copy.comingSoon}`}>
											<YouTubeIcon aria-hidden="true" />
											<span className="home-footer-sr-only">YouTube</span>
										</span>
									</li>
									<li>
										<span title={`TikTok — ${copy.comingSoon}`}>
											<svg viewBox="0 0 24 24" aria-hidden="true">
												<path
													fill="currentColor"
													d="M16 2h-4v13.6a2.8 2.8 0 1 1-2.4-2.8V8.7a7 7 0 1 0 6.4 7V8.4a9.3 9.3 0 0 0 5 1.5V6a5 5 0 0 1-5-4Z"
												/>
											</svg>
											<span className="home-footer-sr-only">TikTok</span>
										</span>
									</li>
									<li>
										<span title={`Telegram — ${copy.comingSoon}`}>
											<TelegramIcon aria-hidden="true" />
											<span className="home-footer-sr-only">Telegram</span>
										</span>
									</li>
									<li>
										<span title={`LinkedIn — ${copy.comingSoon}`}>
											<LinkedInIcon aria-hidden="true" />
											<span className="home-footer-sr-only">LinkedIn</span>
										</span>
									</li>
								</ul>
							</section>
						</div>
					</div>
					<div className="home-footer-bottom">
						<span>
							© GymFlow {moment().year()}. {copy.rights}
						</span>
						<div className="home-footer-legal" role="group" aria-label={copy.policies}>
							<span>{copy.terms}</span>
							<span aria-hidden="true">·</span>
							<span>{copy.privacy}</span>
							<small className="home-footer-status">{copy.comingSoon}</small>
						</div>
						<button className="home-footer-top" type="button" onClick={backToTopHandler} aria-label={copy.backToTop}>
							<ArrowUpwardRoundedIcon aria-hidden="true" />
						</button>
					</div>
				</div>
			</footer>
		);
	}
	if (variant === 'programs') {
		return (
			<Stack className={'programs-footer'}>
				<Box component={'div'} className={'programs-footer-inner'}>
					<Box component={'div'} className={'programs-footer-brand'}>
						<Link href={'/'} passHref className={'programs-brand'} aria-label={t('Program navigation.GymFlow home')}>
							<Image src={'/img/logo/gymflow-mark.svg'} width={32} height={32} alt={''} />
							<span>GymFlow</span>
						</Link>
						<p>{t('Find Your Program')}</p>
						<span>{t('Fitness for your goals')}</span>
					</Box>
					{[
						{
							label: 'Programs',
							links: [
								['/program', 'Program Search'],
								['/gym', 'Gyms'],
								['/trainer', 'Trainers'],
							],
						},
						{
							label: 'Community',
							links: [
								['/community', 'Community'],
								['/mypage', 'My Page'],
							],
						},
						{
							label: 'CS',
							links: [
								['/about', 'About GymFlow'],
								['/help', 'FAQs'],
							],
						},
					].map(({ label, links }) => (
						<Box component={'nav'} key={label} className={'programs-footer-links'} aria-label={t(label)}>
							<strong>{t(label)}</strong>
							{links
								.filter(([href]) => !mobile || href !== '/about')
								.map(([href, text]) => (
									<Link key={href} href={href === '/mypage' ? accountHref : href}>
										{href === '/gym' ? gymT('navigation') : href === '/mypage' ? accountLabel : t(text)}
									</Link>
								))}
						</Box>
					))}
					<Box component={'div'} className={'programs-footer-bottom'}>
						<span>© GymFlow {moment().year()}</span>
					</Box>
				</Box>
			</Stack>
		);
	}
	return (
		<Stack className="footer-container">
			<Stack className="main">
				<Stack className="left">
					<Box component="div" className="footer-box">
						<Link href="/">
							<img src="/img/logo/logoWhite.svg" alt="GymFlow" className={'logo gymflow-logo'} />
						</Link>
					</Box>
					<Box component="div" className="footer-box">
						<p>{t('Find Your Program')}</p>
						<span>{t('Fitness for your goals')}</span>
					</Box>
				</Stack>
				<Stack className="right">
					<Box component="div" className="bottom">
						<div>
							<strong>{t('Programs')}</strong>
							<Link href="/program">{t('Program Search')}</Link>
							<Link href="/gym">{gymT('navigation')}</Link>
							<Link href="/trainer">{t('Trainers')}</Link>
						</div>
						<div>
							<strong>{t('Community')}</strong>
							<Link href="/community">{t('Community')}</Link>
							<Link href={accountHref}>{accountLabel}</Link>
						</div>
						<div>
							<strong>{t('CS')}</strong>
							{!mobile && <Link href="/about">{t('About GymFlow')}</Link>}
							<Link href="/help">{t('FAQs')}</Link>
						</div>
					</Box>
				</Stack>
			</Stack>
			<Stack className="second">
				<span>© GymFlow {moment().year()}</span>
			</Stack>
		</Stack>
	);
};
export default Footer;
