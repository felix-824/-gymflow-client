import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslation } from 'next-i18next';

export interface HomeHeroVideoSource {
	src: `/video/${string}`;
	type: 'video/webm' | 'video/mp4';
}

const poster = '/img/fiber/strength-barbell.webp';
const noVideo: readonly HomeHeroVideoSource[] = [];
const motionLabels = {
	en: { pause: 'Pause background video', play: 'Play background video' },
	kr: { pause: '배경 동영상 일시 정지', play: '배경 동영상 재생' },
	ru: { pause: 'Приостановить фоновое видео', play: 'Воспроизвести фоновое видео' },
};
type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };

const HomeHeroMedia = ({ sources = noVideo }: { sources?: readonly HomeHeroVideoSource[] }) => {
	const { i18n } = useTranslation('common');
	const locale = i18n?.resolvedLanguage ?? i18n?.language;
	const labels = motionLabels[locale as keyof typeof motionLabels] ?? motionLabels.en;
	const video = useRef<HTMLVideoElement>(null);
	const [eligible, setEligible] = useState(false);
	const [failed, setFailed] = useState(false);
	const [ready, setReady] = useState(false);
	const [paused, setPaused] = useState(false);
	const sourceKey = sources.map((source) => source.src).join('|');

	useEffect(() => {
		if (!sourceKey) return;
		const media = window.matchMedia('(min-width: 960px) and (prefers-reduced-motion: no-preference)');
		const connection = (navigator as Navigator & { connection?: Connection }).connection;
		const update = () => {
			const allowed = media.matches && !connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType ?? '');
			setEligible(allowed);
			if (!allowed) { setReady(false); setPaused(false); }
		};
		setFailed(false);
		update();
		media.addEventListener('change', update);
		connection?.addEventListener('change', update);
		return () => {
			media.removeEventListener('change', update);
			connection?.removeEventListener('change', update);
		};
	}, [sourceKey]);

	useEffect(() => {
		if (!eligible || failed || !video.current) return;
		const element = video.current;
		if (paused) element.pause();
		else void element.play()?.catch(() => setFailed(true));
		return () => element.pause();
	}, [eligible, failed, paused, sourceKey]);

	return <>
		<div className="home-hero-photo" aria-hidden={true}>
			<Image src={poster} alt="" fill priority sizes="(max-width: 767px) 100vw, (max-width: 1199px) 75vw, 60vw" />
			{eligible && !failed && sources.length > 0 && <video
				key={sourceKey}
				ref={video}
				className={`home-hero-video${ready ? ' is-ready' : ''}`}
				poster={poster}
				muted autoPlay loop playsInline preload="none" controls={false} tabIndex={-1} aria-hidden={true}
				onPlaying={() => setReady(true)}
				onError={() => setFailed(true)}
			>
				{sources.map((source) => <source key={source.src} src={source.src} type={source.type} />)}
			</video>}
		</div>
		{eligible && !failed && ready && <button
			type="button"
			className="home-hero-motion-control"
			aria-label={paused ? labels.play : labels.pause}
			onClick={() => setPaused((value) => !value)}
		>{paused ? labels.play : labels.pause}</button>}
	</>;
};

export default HomeHeroMedia;
