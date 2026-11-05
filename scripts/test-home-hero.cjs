// Hero-only semantics and optional media lifecycle; no network/API/database access.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ts = require('typescript'), { JSDOM } = require('jsdom');
const base = path.resolve(__dirname, '..');
let checks = 0;
const pass = message => { checks++; console.log('PASS ' + message); };
async function main() {
	const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
	const globals = ['window','document','navigator','HTMLElement','HTMLMediaElement','Event','IS_REACT_ACT_ENVIRONMENT'];
	const previous = Object.fromEntries(globals.map(key => [key, Object.getOwnPropertyDescriptor(global, key)]));
	for (const key of globals.filter(key => key !== 'IS_REACT_ACT_ENVIRONMENT')) Object.defineProperty(global, key, { configurable: true, value: dom.window[key] });
	global.IS_REACT_ACT_ENVIRONMENT = true;
	const React = require('react'), { createRoot } = require('react-dom/client'), { act } = require('react-dom/test-utils');
	const copy = JSON.parse(fs.readFileSync(path.join(base, 'public/locales/en/common.json'), 'utf8'));
	const connection = new window.EventTarget(); connection.saveData = false; connection.effectiveType = '4g';
	Object.defineProperty(navigator, 'connection', { value: connection, configurable: true });
	let width = 1440, reduced = false, blocked = false, plays = 0, pauses = 0;
	const media = new window.EventTarget(); Object.defineProperty(media, 'matches', { get: () => width >= 960 && !reduced });
	window.matchMedia = query => { assert(query.includes('960px') && query.includes('prefers-reduced-motion')); return media; };
	window.HTMLMediaElement.prototype.play = function () { plays++; return blocked ? Promise.reject(new Error('Autoplay blocked')) : Promise.resolve(); };
	window.HTMLMediaElement.prototype.pause = function () { pauses++; };
	const cache = new Map();
	function load(file) {
		file = path.resolve(base, file); if (cache.has(file)) return cache.get(file);
		const module = { exports: {} }; cache.set(file, module.exports);
		const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
			module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
		} }).outputText;
		vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })((name) => {
			if (name === 'next-i18next') return { useTranslation: () => ({ t: key => key.split('.').reduce((value, part) => value[part], copy), i18n: { resolvedLanguage: 'en' } }) };
			if (name === 'next/link') return { __esModule: true, default: ({ children, passHref, ...props }) => React.createElement('a', props, children) };
			if (name === 'next/image') return { __esModule: true, default: ({ fill, priority, ...props }) => React.createElement('img', props) };
			return name.startsWith('.') ? load(path.resolve(path.dirname(file), name) + '.tsx') : require(name);
		}, module, module.exports); return module.exports;
	}
	const Hero = load('libs/components/homepage/HomeHero.tsx').default;
	const sources = [{ src: '/video/home-hero.webm', type: 'video/webm' }, { src: '/video/home-hero.mp4', type: 'video/mp4' }];
	const root = createRoot(document.getElementById('root'));
	const render = props => act(async () => { root.render(React.createElement(Hero, props)); });
	const change = () => act(async () => { media.dispatchEvent(new window.Event('change')); connection.dispatchEvent(new window.Event('change')); });
	const poster = () => document.querySelector('.home-hero-photo img');
	try {
		await render();
		assert.equal(document.querySelectorAll('h1').length, 1); assert.equal(document.querySelector('h1').textContent, copy['Home hero'].Title);
		assert.equal(document.querySelector('.home-hero-copy p').textContent, 'Discover exceptional gyms, expert trainers, and programs designed around your goals.');
		assert.deepEqual([...document.querySelectorAll('h1 span')].map(span => span.textContent), ['Find your', 'stronger self.']);
		assert.deepEqual([...document.querySelectorAll('.home-hero-actions a')].map(a => a.textContent), ['Explore Programs', 'Find Trainers']);
		assert.deepEqual([...document.querySelectorAll('.home-hero-actions a')].map(a => a.getAttribute('href')), ['/program','/trainer']);
		assert.equal(poster().getAttribute('src'), '/img/fiber/strength-barbell.webp'); assert.equal(poster().alt, '');
		assert(!document.querySelector('video, source, button, form')); assert.equal(plays, 0);
		pass('Default hero preserves heading/copy/CTA routes and poster with no video element or media request');
		for (const [label, w, motion, saver, speed] of [
			['390px mobile',390,false,false,'4g'], ['tablet',768,false,false,'4g'],
			['reduced motion',1440,true,false,'4g'], ['data saver',1440,false,true,'4g'], ['slow connection',1440,false,false,'2g'],
		]) {
			width = w; reduced = motion; connection.saveData = saver; connection.effectiveType = speed;
			await render({ videoSources: sources }); await change();
			assert(!document.querySelector('video, source')); assert(poster());
			pass(label + ' retains static poster even when video sources are configured');
		}
		width = 1440; reduced = false; connection.saveData = false; connection.effectiveType = '4g'; await change();
		let video = document.querySelector('video'); assert(video); assert(video.muted && video.autoplay && video.loop && video.playsInline);
		assert.equal(video.getAttribute('poster'), '/video/home-hero-6388432-poster.webp');
		assert.equal(document.querySelector('picture source').getAttribute('srcset'), video.getAttribute('poster'));
		assert.equal(video.controls, false); assert.equal(video.tabIndex, -1); assert.equal(video.getAttribute('aria-hidden'), 'true'); assert.equal(video.preload, 'none');
		assert.deepEqual([...video.querySelectorAll('source')].map(source => source.getAttribute('src')), sources.map(source => source.src));
		assert(poster()); assert(!document.querySelector('button'));
		pass('Eligible desktop loads local muted inline looping media behind an always-mounted poster, with no native controls');
		await act(async () => { video.dispatchEvent(new window.Event('playing')); });
		assert(video.classList.contains('is-ready'));
		assert(!document.querySelector('button, [role="button"], [title]'));
		pass('Playing decorative media introduces no button, tooltip or playback UI');
		const beforePause = pauses; reduced = true; await change(); assert(!document.querySelector('video, source, button')); assert(pauses > beforePause);
		pass('Enabling reduced motion during playback pauses and removes the video');
		reduced = false; await change(); video = document.querySelector('video');
		await act(async () => { video.dispatchEvent(new window.Event('error')); });
		assert(!document.querySelector('video, button')); assert(poster());
		pass('Unavailable/unsupported video gracefully retains the poster');
		blocked = true;
		await render({ videoSources: [{ src: '/video/another-hero.mp4', type: 'video/mp4' }] });
		assert(!document.querySelector('video, button')); assert(poster());
		pass('Rejected autoplay gracefully retains the poster without an unhandled rejection');
	} finally {
		await act(async () => root.unmount()); dom.window.close();
		for (const key of globals) { if (previous[key]) Object.defineProperty(global, key, previous[key]); else delete global[key]; }
	}
	console.log(checks + ' Home hero checks passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
