import React from 'react';
import Image from 'next/image';
import { useTranslation } from 'next-i18next';

const closingCopy = {
	en: {
		first: 'Built for your goals.',
		second: 'Stronger together.',
		description: 'A place for your training, your progress, and the stories you share.',
	},
	kr: {
		first: '나의 목표를 향해.',
		second: '함께 더 강하게.',
		description: '나의 운동과 성장, 함께 나누는 이야기로 다음 걸음을 이어가세요.',
	},
	ru: {
		first: 'Для ваших целей.',
		second: 'Сильнее вместе.',
		description: 'Тренировки, личный прогресс и истории, которыми хочется делиться.',
	},
};

const FinalCta = () => {
	const { i18n } = useTranslation('common');
	const language = i18n.resolvedLanguage || i18n.language;
	const copy = closingCopy[language as keyof typeof closingCopy] ?? closingCopy.en;

	return (
		<section className="home-final-cta" aria-labelledby="home-final-cta-title">
			<Image
				className="home-closing-image"
				src="/img/discovery/trainers-coaching.webp"
				alt=""
				fill
				sizes="100vw"
				loading="lazy"
			/>
			<div className="home-final-cta-inner">
				<header className="home-final-cta-heading">
					<p className="home-closing-brand">GymFlow</p>
					<h2 id="home-final-cta-title">
						<span>{copy.first}</span>
						<span className="home-closing-emphasis">{copy.second}</span>
					</h2>
				</header>
				<p className="home-final-cta-description">{copy.description}</p>
			</div>
		</section>
	);
};

export default FinalCta;
