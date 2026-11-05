import React from 'react';
import Link from 'next/link';
import { useTranslation } from 'next-i18next';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import HomeHeroMedia, { HomeHeroVideoSource } from './HomeHeroMedia';

const HomeHero = ({ videoSources }: { videoSources?: readonly HomeHeroVideoSource[] }) => {
	const { t, i18n } = useTranslation('common');
	const title = t('Home hero.Title');
	const language = (i18n?.resolvedLanguage ?? i18n?.language ?? 'en').split('-')[0];
	const description = language === 'en'
		? 'Discover exceptional gyms, expert trainers, and programs designed around your goals.'
		: t('Home hero.Description');

	return (
		<section className="home-hero" aria-labelledby="home-hero-title">
			<HomeHeroMedia sources={videoSources} />
			<div className="home-hero-inner">
				<div className="home-hero-copy">
					<h1 id="home-hero-title">{title === 'Find your stronger self.'
						? <><span>Find your</span>{' '}<span>stronger self.</span></> : title}</h1>
					<p>{description}</p>
					<div className="home-hero-actions">
						<Link href="/program" passHref className="home-hero-primary">
							{t('Home hero.Explore Programs')}
							<ArrowForwardRoundedIcon aria-hidden={true} />
						</Link>
						<Link href="/trainer" passHref className="home-hero-secondary">
							{t('Home hero.Find Trainers')}
						</Link>
					</div>
				</div>
			</div>
		</section>
	);
};

export default HomeHero;
