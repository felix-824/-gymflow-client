import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';

export interface HomeHeroVideoSource {
	src: `/video/${string}`;
	type: 'video/webm' | 'video/mp4';
}

const poster = '/img/fiber/strength-barbell.webp';
const videoPoster = '/video/home-hero-6388432-poster.webp';
const videoMedia = '(min-width: 960px) and (prefers-reduced-motion: no-preference)';
const noVideo: readonly HomeHeroVideoSource[] = [];
type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };

const HomeHeroMedia = ({ sources = noVideo }: { sources?: readonly HomeHeroVideoSource[] }) => {
	const video = useRef<HTMLVideoElement>(null);
	const [eligible, setEligible] = useState<boolean>();
	const [failed, setFailed] = useState(false);
	const [ready, setReady] = useState(false);
	const sourceKey = sources.map((source) => source.src).join('|');
	// The browser selects the matching scene before hydration; static modes retain the approved still.
	const cinematic = sources.length > 0 && eligible !== false;

	useEffect(() => {
		if (!sourceKey) return;
		const media = window.matchMedia(videoMedia);
		const connection = (navigator as Navigator & { connection?: Connection }).connection;
		const update = () => {
			const allowed = media.matches && !connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType ?? '');
			setEligible(allowed);
			if (!allowed) setReady(false);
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
		void element.play()?.catch(() => setFailed(true));
		return () => element.pause();
	}, [eligible, failed, sourceKey]);

	return <>
		<div className={`home-hero-photo${cinematic ? ' home-hero-photo--video' : ''}`} aria-hidden={true}>
			<picture>
				{cinematic && <source media={videoMedia} srcSet={videoPoster} type="image/webp" />}
				<Image src={poster} alt="" fill priority sizes="(max-width: 767px) 100vw, (max-width: 1199px) 75vw, 60vw" />
			</picture>
			{eligible && !failed && sources.length > 0 && <video
				key={sourceKey}
				ref={video}
				className={`home-hero-video${ready ? ' is-ready' : ''}`}
				poster={videoPoster}
				muted autoPlay loop playsInline preload="none" controls={false} tabIndex={-1} aria-hidden={true}
				onPlaying={() => setReady(true)}
				onError={() => setFailed(true)}
			>
				{sources.map((source) => <source key={source.src} src={source.src} type={source.type} />)}
			</video>}
		</div>
	</>;
};

export default HomeHeroMedia;
