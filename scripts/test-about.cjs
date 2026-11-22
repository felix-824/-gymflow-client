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
const resources = Object.fromEntries(['en', 'kr', 'ru'].map((locale) => [locale,
	Object.fromEntries(['common', 'about'].map((namespace) => [namespace,
		JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8')),
	])),
]));
const i18n = require('i18next').createInstance();
i18n.init({ resources, lng: 'en', ns: ['common', 'about'], defaultNS: 'common', initImmediate: false });
let width = 1440, device = 'desktop', user = { _id: '', memberType: '', memberStatus: '' }, checks = 0;
const router = { pathname: '/about', query: {}, locale: 'en' };
const mocks = {
	'next/router': { useRouter: () => router },
	'next/head': { __esModule: true, default: () => null },
	'next/link': { __esModule: true, default: ({ href, passHref, children, ...props }) => React.createElement('a', { ...props, href }, children) },
	'next/image': { __esModule: true, default: ({ priority, ...props }) => React.createElement('img', props) },
	'next-i18next': { useTranslation: (namespace) => ({ t: i18n.getFixedT(router.locale, namespace ?? 'common'), i18n }) },
	'next-i18next/serverSideTranslations': require('next-i18next/serverSideTranslations'),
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
const aboutPage = load('pages/about/index.tsx');
const About = aboutPage.default;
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
async function main() {
	const paragraphKeys = ['Intro', 'Programs overview', 'Discovery overview', 'Trainer overview', 'Program details copy', 'Community copy', 'Support copy'];
	assert.deepEqual(paragraphKeys.map((key) => resources.en.about[key]), paragraphs);
	assert.equal(resources.en.about.Title, 'Your fitness journey, all in one place.');
	for (const locale of ['en', 'kr', 'ru']) {
		router.locale = locale;
		const copy = resources[locale].about;
		assert.deepEqual(Object.keys(copy).sort(), Object.keys(resources.en.about).sort());
		for (const [key, value] of Object.entries(copy)) {
			assert.equal(typeof value, 'string');
			assert(value.trim());
			assert.deepEqual((value.match(/{{[^}]+}}/g) ?? []).sort(), (resources.en.about[key].match(/{{[^}]+}}/g) ?? []).sort());
			if (locale !== 'en') assert.notEqual(value, resources.en.about[key], key + ' must be translated');
		}
		const props = await aboutPage.getStaticProps({ locale });
		const bundles = props.props._nextI18Next.initialI18nStore[locale];
		assert(bundles.common);
		assert.deepEqual(bundles.about, copy);
		for (width of [1440, 1024, 768, 390]) {
			device = width === 390 ? 'mobile' : 'desktop';
			const dom = new JSDOM(renderToStaticMarkup(React.createElement(Wrapped)));
			const doc = dom.window.document, page = doc.querySelector('#about-page');
			assert(page && doc.querySelector('main #about-page'));
			assert.equal(page.querySelectorAll('h1').length, 1);
			assert.equal(page.querySelector('.about-eyebrow').textContent, copy.Eyebrow);
			assert.equal(page.querySelector('h1').textContent, copy.Title);
			assert.deepEqual([...page.querySelectorAll('p:not(.about-eyebrow)')].map((p) => p.textContent.replace(/\s+/g, ' ').trim()), paragraphKeys.map((key) => copy[key]));
			assert(!page.textContent.includes('MOBILE'));
			assert.deepEqual([...page.querySelectorAll('a')].map((a) => a.getAttribute('href')), ['/program', '/trainer', '/help']);
			const linkLabels = [...page.querySelectorAll('a')].map((link) => {
				const label = link.cloneNode(true);
				label.querySelectorAll('style').forEach((style) => style.remove());
				return label.textContent.trim();
			});
			assert.deepEqual(linkLabels, [copy['Explore programs'], copy['Meet trainers'], copy['Read FAQ']]);
			assert.deepEqual([...page.querySelectorAll('h2,h3')].map((h) => h.textContent), [
				copy['Next title'], copy['Program details title'], copy['Community title'], copy['Support title'],
			]);
			for (const section of page.querySelectorAll('section')) assert(doc.getElementById(section.getAttribute('aria-labelledby')));
			assert(doc.querySelector('#pc-wrap.about-layout.program-discovery-layout'));
			assert(doc.querySelector('[data-header="programs"]') && doc.querySelector('.home-footer-shell [data-footer]'));
			assert(doc.querySelector('[data-bottom-navigation]'));
			assert(!doc.querySelector('.header-basic'));
			const image = page.querySelector('img');
			assert.equal(image.getAttribute('src'), '/img/fiber/strength-dumbbells.webp');
			assert.equal(image.getAttribute('alt'), copy['Image alt']);
			assert(fs.existsSync(path.join(base, 'public', image.getAttribute('src'))));
			if (locale !== 'en') {
				for (const text of [resources.en.about.Title, ...paragraphs]) assert(!page.textContent.includes(text));
			}
			dom.window.close();
			pass(locale + ' / ' + width + ': translated headings, guidance, CTAs/alt; preserved structure, destinations, image and public shell');
		}
	}
	if (process.argv.includes('--compare-head')) {
		const file = 'libs/components/layout/LayoutBasic.tsx';
		const original = execFileSync('git', ['show', 'HEAD:' + file], { cwd: base, encoding: 'utf8' });
		const before = load(file, { [path.resolve(base, file)]: original }).default;
		const content = () => React.createElement('div', { id: 'unrelated-content' }, 'Preserved page');
		const cases = ['/program', '/program/detail', '/gym', '/gym/detail', '/trainer', '/trainer/detail', '/community', '/community/detail', '/help', '/account/join', '/member', '/cs'];
		for (const category of [undefined, 'myProfile', 'myBookings', 'myFavorites', 'writeArticle', 'editArticle', 'myArticles', 'trainerApplication', 'trainerDashboard', 'myPrograms', 'addProgram', 'gymAccess', 'trainerReservations', 'trainerSchedule', 'followers', 'followings']) cases.push(['/mypage', category]);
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
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
