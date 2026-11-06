import React from 'react';
import { NextPage } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import withLayoutBasic from '../../libs/components/layout/LayoutBasic';
import { serverSideTranslations } from 'next-i18next/serverSideTranslations';

export const getStaticProps = async ({ locale }: any) => ({
	props: { ...(await serverSideTranslations(locale, ['common'])) },
});

const About: NextPage = () => (
	<div id="about-page">
		<div className="about-container">
			<section className="about-intro" aria-labelledby="about-title">
				<div className="about-intro-copy">
					<p className="about-eyebrow">ABOUT GYMFLOW</p>
					<h1 id="about-title">Your fitness journey, all in one place.</h1>
					<p>Discover gyms, connect with expert trainers, and find programs built around your goals.</p>
					<Link passHref className="about-primary-link" href="/program">
						Explore programs <ArrowForwardRoundedIcon aria-hidden="true" />
					</Link>
				</div>
				<Image
					className="about-training-image"
					src="/img/fiber/strength-dumbbells.webp"
					alt="Strength training with dumbbells in a gym"
					width={1200}
					height={800}
					sizes="(max-width: 767px) 100vw, 50vw"
					priority
				/>
			</section>
			<section className="about-next-step" aria-labelledby="about-next-title">
				<h2 id="about-next-title">Your next step starts here.</h2>
				<div className="about-content">
					<div className="about-overview">
						<p>
							Explore personal training, group classes, yoga, Pilates and more. Compare the price, duration and
							participant capacity for each session.
						</p>
						<p>
							Choose a program by category, location and training format. Save your favorites and discover the trainers
							behind each program.
						</p>
						<p>Trainers can publish programs, edit their details, and pause or resume availability from My Page.</p>
						<Link passHref className="about-text-link" href="/trainer">
							Meet trainers <ArrowForwardRoundedIcon aria-hidden="true" />
						</Link>
					</div>
					<div className="about-details">
						<div className="about-detail">
							<h3>Programs with clear details</h3>
							<p>Prices are shown in KRW per session, with session duration and capacity.</p>
						</div>
						<div className="about-detail">
							<h3>A community for sharing</h3>
							<p>Read fitness articles, discuss them with comments and follow other members.</p>
						</div>
						<div className="about-detail">
							<h3>Support when you need it</h3>
							<div>
								<p>Visit our FAQ to learn about accounts, programs and trainer tools.</p>
								<Link passHref className="about-text-link" href="/help">
									Read the FAQ <ArrowForwardRoundedIcon aria-hidden="true" />
								</Link>
							</div>
						</div>
					</div>
				</div>
			</section>
		</div>
	</div>
);
export default withLayoutBasic(About);
