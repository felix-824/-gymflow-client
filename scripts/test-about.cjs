// About content and shared-shell isolation. No API requests or application-data writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const mui = require('@mui/material');
const base = path.resolve(__dirname, '..');
let width = 1440, device = 'desktop', user = { _id: '', memberType: '', memberStatus: '' }, checks = 0;
const router = { pathname: '/about', query: {}, locale: 'en' };
const mocks = {
	'next/router': { useRouter: () => router },
	'next/head': { __esModule: true, default: () => null },
	'next/link': { __esModule: true, default: ({ href, passHref, children, ...props }) => React.createElement('a', { ...props, href }, children) },
	'next/image': { __esModule: true, default: ({ priority, ...props }) => React.createElement('img', props) },
	'next-i18next': { useTranslation: () => ({ t: (key) => key, i18n: { language: router.locale } }) },
	'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
	'@mui/material': { ...mui, useMediaQuery: () => width < 768 },
	'@apollo/client': { useReactiveVar: () => user },
	'../../../apollo/store': { userVar: {} },
	'../../hooks/useDeviceDetect': { __esModule: true, default: () => device },
	'../Top': { __esModule: true, default: ({ variant = 'default' }) => React.createElement('header', { 'data-header': variant }) },
	'../Footer': { __esModule: true, default: ({ variant = 'default' }) => React.createElement('div', { 'data-footer': variant }) },
	'../program/ProgramsNavigation': { ProgramsBottomNavigation: () => React.createElement('nav', { 'data-bottom-navigation': true }) },
	'../../libs/components/layout/LayoutBasic': { __esModule: true, default: (Component) => Component },
};
function load(file, overrides = {}, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const source = overrides[file] ?? fs.readFileSync(file, 'utf8');
	const code = ts.transpileModule(source, { fileName: file, compilerOptions: {
		module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
	} }).outputText;
	const module = { exports: {} };
	cache.set(file, module.exports);
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(
		(name) => {
			if (Object.hasOwn(mocks, name)) return mocks[name];
			if (name.startsWith('swiper/css')) return {};
			if (!name.startsWith('.')) return require(name);
			const target = path.resolve(path.dirname(file), name);
			return load(fs.existsSync(target) ? target : fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx', overrides, cache);
		}, module, module.exports,
	);
	return module.exports;
}
const pass = (message) => { checks++; console.log('PASS ' + message); };
const About = load('pages/about/index.tsx').default;
const layout = load('libs/components/layout/LayoutBasic.tsx').default;
const Wrapped = layout(About);
const paragraphs = [
	'Discover gyms, connect with expert trainers, and find programs built around your goals.',
	'Explore personal training, group classes, yoga, Pilates and more. Compare the price, duration and participant capacity for each session.',
	'Choose a program by category, location and training format. Save your favorites and discover the trainers behind each program.',
	'Trainers can publish programs, edit their details, and pause or resume availability from My Page.',
	'Prices are shown in KRW per session, with session duration and capacity.',
	'Read fitness articles, discuss them with comments and follow other members.',
	'Visit our FAQ to learn about accounts, programs and trainer tools.',
];
for (width of [1440, 1024, 390]) {
	device = width === 390 ? 'mobile' : 'desktop';
	const dom = new JSDOM(renderToStaticMarkup(React.createElement(Wrapped)));
	const doc = dom.window.document, page = doc.querySelector('#about-page');
	assert(page && doc.querySelector('main #about-page'));
	assert.equal(page.querySelectorAll('h1').length, 1);
	assert.equal(page.querySelector('h1').textContent, 'Your fitness journey, all in one place.');
	assert.deepEqual([...page.querySelectorAll('p:not(.about-eyebrow)')].map((p) => p.textContent.replace(/\s+/g, ' ').trim()), paragraphs);
	assert(!page.textContent.includes('MOBILE'));
	assert.deepEqual([...page.querySelectorAll('a')].map((a) => a.getAttribute('href')), ['/program', '/trainer', '/help']);
	assert.deepEqual([...page.querySelectorAll('h2,h3')].map((h) => h.textContent), [
		'Your next step starts here.', 'Programs with clear details', 'A community for sharing', 'Support when you need it',
	]);
	for (const section of page.querySelectorAll('section')) assert(doc.getElementById(section.getAttribute('aria-labelledby')));
	assert(doc.querySelector('#pc-wrap.about-layout.program-discovery-layout'));
	assert(doc.querySelector('[data-header="programs"]') && doc.querySelector('footer [data-footer="programs"]'));
	assert(doc.querySelector('[data-bottom-navigation]'));
	assert(!doc.querySelector('.header-basic'));
	const image = page.querySelector('img');
	assert.equal(image.getAttribute('src'), '/img/fiber/strength-dumbbells.webp');
	assert(image.getAttribute('alt') && fs.existsSync(path.join(base, 'public', image.getAttribute('src'))));
	dom.window.close();
	pass(width + ': one real content tree, preserved copy/links, semantic headings, reused image and modern public shell');
}
if (process.argv.includes('--compare-head')) {
	const file = 'libs/components/layout/LayoutBasic.tsx';
	const original = execFileSync('git', ['show', 'HEAD:' + file], { cwd: base, encoding: 'utf8' });
	const before = load(file, { [path.resolve(base, file)]: original }).default;
	const content = () => React.createElement('div', { id: 'unrelated-content' }, 'Preserved page');
	const cases = ['/program', '/program/detail', '/gym', '/gym/detail', '/trainer', '/trainer/detail', '/community', '/community/detail', '/help', '/account/join', '/member', '/cs'];
	for (const category of [undefined, 'myProfile', 'myBookings', 'myFavorites', 'writeArticle', 'editArticle', 'myArticles', 'trainerApplication', 'trainerDashboard', 'myPrograms', 'addProgram', 'gymAccess', 'trainerReservations', 'trainerSchedule', 'recentlyVisited', 'followers', 'followings']) cases.push(['/mypage', category]);
	let comparisons = 0;
	for (const role of ['', 'USER', 'TRAINER', 'ADMIN']) {
		user = { _id: role ? 'a'.repeat(24) : '', memberType: role, memberStatus: 'ACTIVE' };
		for (const entry of cases) {
			const [pathname, category] = Array.isArray(entry) ? entry : [entry, undefined];
			router.pathname = pathname; router.query = category ? { category } : {};
			for (width of [1440, 1024, 390]) {
				device = width === 390 ? 'mobile' : 'desktop';
				assert.equal(renderToStaticMarkup(React.createElement(layout(content))), renderToStaticMarkup(React.createElement(before(content))), pathname + ' ' + category + ' ' + role + ' ' + width);
				comparisons++;
			}
		}
	}
	pass(comparisons + ' unrelated route/role/device shared-shell renders are identical to HEAD');
}
console.log(checks + ' About content/layout groups passed. Browser checks verify actual geometry separately.');
