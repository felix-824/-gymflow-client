import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslation } from 'next-i18next';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';

type DiscoveryBannerVariant = 'programs' | 'gyms' | 'trainers';

const bannerImages: Record<DiscoveryBannerVariant, string> = {
	programs: '/img/discovery/programs-training.webp',
	gyms: '/img/discovery/gyms-interior.webp',
	trainers: '/img/discovery/trainers-coaching.webp',
};

const bannerCopy = {
	en: {
		home: 'Home',
		breadcrumb: 'Breadcrumb',
		programs: {
			label: 'Programs',
			title: 'Training Programs',
			description: 'Structured workouts for every goal, from building strength to improving flexibility.',
		},
		gyms: {
			label: 'Gyms',
			title: 'Find Your Gym',
			description: 'Discover gyms with great facilities, professional equipment, and a motivating atmosphere.',
		},
		trainers: {
			label: 'Trainers',
			title: 'Train with Experts',
			description: 'Find trainers who fit your goals, style, and training needs.',
		},
	},
	kr: {
		home: '홈',
		breadcrumb: '현재 위치',
		programs: {
			label: '프로그램',
			title: '나를 위한 트레이닝',
			description: '근력 향상부터 유연성까지, 목표에 맞는 체계적인 운동 프로그램을 만나보세요.',
		},
		gyms: {
			label: '운동 시설',
			title: '나에게 맞는 운동 공간',
			description: '전문 운동 장비와 쾌적한 시설, 운동에 집중할 수 있는 공간을 찾아보세요.',
		},
		trainers: {
			label: '트레이너',
			title: '전문가와 함께하는 운동',
			description: '나의 목표와 운동 스타일에 맞는 트레이너를 만나보세요.',
		},
	},
	ru: {
		home: 'Главная',
		breadcrumb: 'Навигационная цепочка',
		programs: {
			label: 'Программы',
			title: 'Программы тренировок',
			description: 'Продуманные тренировки для ваших целей: от развития силы до улучшения гибкости.',
		},
		gyms: {
			label: 'Залы',
			title: 'Найдите свой зал',
			description: 'Откройте для себя залы с профессиональным оборудованием и вдохновляющей атмосферой.',
		},
		trainers: {
			label: 'Тренеры',
			title: 'Тренируйтесь с экспертами',
			description: 'Найдите тренера, который подходит вашим целям, стилю и потребностям.',
		},
	},
};

const DiscoveryPageBanner = ({ variant }: { variant: DiscoveryBannerVariant }) => {
	const { i18n } = useTranslation('common');
	const language = i18n.resolvedLanguage || i18n.language;
	const copy = bannerCopy[language as keyof typeof bannerCopy] ?? bannerCopy.en;
	const content = copy[variant];

	return (
		<div className={`discovery-page-banner discovery-page-banner--${variant}`}>
			<Image className="discovery-banner-image" src={bannerImages[variant]} alt="" fill priority sizes="100vw" />
			<div className="discovery-banner-inner">
				<p className="discovery-banner-label">{content.label}</p>
				{/* The existing listing keeps its single h1 and section heading hierarchy. */}
				<p className="discovery-banner-title">{content.title}</p>
				<p className="discovery-banner-description">{content.description}</p>
				<nav className="discovery-banner-breadcrumb" aria-label={copy.breadcrumb}>
					<ol>
						<li>
							<Link href="/">{copy.home}</Link>
						</li>
						<li>
							<ChevronRightRoundedIcon aria-hidden="true" />
							<span aria-current="page">{content.label}</span>
						</li>
					</ol>
				</nav>
			</div>
		</div>
	);
};

export default DiscoveryPageBanner;
