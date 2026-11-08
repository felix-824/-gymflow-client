import React from 'react';
import { NextPage } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import { useTranslation } from 'next-i18next';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';

export const getStaticProps = async ({ locale }: any) => ({
	props: { ...(await serverSideTranslations(locale, ['common', 'about'])) },
});

const About: NextPage = () => {
	const { t } = useTranslation('about');
	return (
		<div id="about-page">
			<div className="about-container">
				<section className="about-intro" aria-labelledby="about-title">
					<div className="about-intro-copy">
						<p className="about-eyebrow">{t('Eyebrow')}</p>
						<h1 id="about-title">{t('Title')}</h1>
						<p>{t('Intro')}</p>
						<Link passHref className="about-primary-link" href="/program">
							{t('Explore programs')} <ArrowForwardRoundedIcon aria-hidden="true" />
						</Link>
					</div>
					<Image
						className="about-training-image"
						src="/img/fiber/strength-dumbbells.webp"
						alt={t('Image alt')}
						width={1200}
						height={800}
						sizes="(max-width: 767px) 100vw, 50vw"
						priority
					/>
				</section>
				<section className="about-next-step" aria-labelledby="about-next-title">
					<h2 id="about-next-title">{t('Next title')}</h2>
					<div className="about-content">
						<div className="about-overview">
							<p>{t('Programs overview')}</p>
							<p>{t('Discovery overview')}</p>
							<p>{t('Trainer overview')}</p>
							<Link passHref className="about-text-link" href="/trainer">
								{t('Meet trainers')} <ArrowForwardRoundedIcon aria-hidden="true" />
							</Link>
						</div>
						<div className="about-details">
							<div className="about-detail">
								<h3>{t('Program details title')}</h3>
								<p>{t('Program details copy')}</p>
							</div>
							<div className="about-detail">
								<h3>{t('Community title')}</h3>
								<p>{t('Community copy')}</p>
							</div>
							<div className="about-detail">
								<h3>{t('Support title')}</h3>
								<div>
									<p>{t('Support copy')}</p>
									<Link passHref className="about-text-link" href="/help">
										{t('Read FAQ')} <ArrowForwardRoundedIcon aria-hidden="true" />
									</Link>
								</div>
							</div>
						</div>
					</div>
				</section>
			</div>
		</div>
	);
};
export default withLayoutBasic(About);
