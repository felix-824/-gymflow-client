// Actual Community, closing and Footer components; controlled hook responses, no API/database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
function load(file, mocks, cache = new Map()) {
	file = path.resolve(base, file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	if (cache.has(file)) return cache.get(file);
	const module = { exports: {} }; cache.set(file, module.exports);
	const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
		module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
	} }).outputText;
	const localRequire = (name) => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		return load(fs.existsSync(target) ? target : fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx', mocks, cache);
	};
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(localRequire, module, module.exports);
	return module.exports;
}
async function main() {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
	for (const key of ['window', 'document', 'HTMLElement', 'DocumentFragment', 'Image']) global[key] = dom.window[key];
	Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
	const React = require('react'), { createRoot } = require('react-dom/client'), { flushSync } = require('react-dom');
	const mui = require('@mui/material'), apollo = require('@apollo/client');
	const i18n = require('i18next').createInstance();
	const resources = Object.fromEntries(['en', 'kr', 'ru'].map((locale) => [locale, Object.fromEntries(['common', 'gyms'].map((ns) => [ns, JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, ns + '.json'), 'utf8'))]))]));
	await i18n.init({ resources, lng: 'en', defaultNS: 'common', initImmediate: false });
	let user = {}, locale = 'en', mobile = false, mode = 'ready', current, checks = 0;
	const inquiries = [], retries = [];
	const article = (id, category) => ({ _id: id, articleCategory: category, articleTitle: 'Story ' + id,
		articleImage: '', articleViews: 21, articleLikes: 5, articleComments: 2,
		memberData: { memberNick: 'QA Writer' }, createdAt: '2026-10-30T00:00:00.000Z' });
	const news = article('news', 'NEWS'), story = article('story', 'FREE'), tip = article('tip', 'TIP');
	const responses = {
		ready: { NEWS: { getBoardArticles: { list: [news, tip, article('unsupported', 'DELETE')] } }, FREE: { getBoardArticles: { list: [story, news] } } },
		empty: { NEWS: { getBoardArticles: { list: [] } }, FREE: { getBoardArticles: { list: [] } } },
	};
	const mocks = {
		'next/link': { __esModule: true, default: ({ href, passHref, children, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children) },
		'next/image': { __esModule: true, default: ({ fill, priority, ...props }) => React.createElement('img', props) },
		'next-i18next': { useTranslation: (ns = 'common') => ({ t: i18n.getFixedT(locale, ns), i18n }) },
		'../hooks/useDeviceDetect': { __esModule: true, default: () => mobile ? 'mobile' : 'desktop' },
		'@mui/material': { ...mui, useMediaQuery: () => mobile },
		'@apollo/client': { ...apollo, useReactiveVar: () => user, useQuery: (query, options) => {
			const category = options.variables.input.search.articleCategory;
			inquiries.push(JSON.parse(JSON.stringify(options.variables.input)));
			assert.equal(options.fetchPolicy, 'network-only'); assert.equal(options.notifyOnNetworkStatusChange, true);
			const data = responses[mode]?.[category];
			React.useEffect(() => { if (data) options.onCompleted(data); }, [data]);
			return { loading: mode === 'loading', error: mode === 'error' ? new Error('controlled failure') : undefined,
				refetch: async () => { retries.push(category); } };
		} },
	};
	const Footer = load('libs/components/Footer.tsx', mocks).default;
	const Closing = load('libs/components/homepage/FinalCta.tsx', mocks).default;
	const Community = load('libs/components/homepage/CommunityBoards.tsx', mocks).default;
	const root = createRoot(document.getElementById('root')), theme = mui.createTheme();
	const render = (element) => { current = element ?? current; flushSync(() => root.render(React.createElement(mui.ThemeProvider, { theme }, React.cloneElement(current)))); };
	const wait = async (condition) => { for (let n = 0; n < 100; n++) { if (condition()) return; await new Promise((done) => setTimeout(done, 10)); } assert.fail('Timed out waiting for Home ending'); };
	const pass = (name) => { checks++; console.log('PASS FD-1C ' + name); };
	try {
		for (locale of ['en', 'kr', 'ru']) {
			await i18n.changeLanguage(locale);
			render(React.createElement(Community)); await wait(() => document.querySelectorAll('article').length === 3);
			assert.deepEqual([...document.querySelectorAll('article h3')].map((e) => e.textContent), ['Story news', 'Story story', 'Story tip']);
			assert.deepEqual([...document.querySelectorAll('article a')].map((e) => e.getAttribute('href')), [
				'/community/detail?articleCategory=NEWS&id=news', '/community/detail?articleCategory=FREE&id=story', '/community/detail?articleCategory=TIP&id=tip',
			]);
			assert.equal(document.querySelector('.home-community-view-all').getAttribute('href'), '/community?articleCategory=FREE');
			assert.equal(document.querySelectorAll('.home-community-stats > span').length, 9);
			assert.equal(document.querySelectorAll('time').length, 3);
			assert(inquiries.some((input) => input.limit === 6 && input.search.articleCategory === 'NEWS'));
			assert(inquiries.some((input) => input.limit === 3 && input.search.articleCategory === 'FREE'));
			pass(locale + ' real Community merge/filter/limit, article links, dates and engagement metadata');
			render(React.createElement(Closing));
			const closing = document.querySelector('.home-final-cta');
			assert(document.getElementById(closing.getAttribute('aria-labelledby')));
			assert.equal(closing.querySelectorAll('h2 span').length, 2);
			assert.equal(closing.querySelectorAll('a,button,input,video').length, 0);
			assert.equal(closing.querySelector('img').alt, '');
			assert.equal(closing.querySelector('img').getAttribute('loading'), 'lazy');
			assert.equal(closing.querySelector('img').getAttribute('src'), '/img/discovery/trainers-coaching.webp');
			assert(!closing.textContent.includes('Home final CTA.'));
			pass(locale + ' localized semantic brand closing, lazy decorative still and no duplicate discovery actions/video');
			for (const role of ['GUEST', 'USER', 'TRAINER', 'ADMIN']) for (mobile of [false, true]) {
				user = role === 'GUEST' ? {} : { _id: 'qa', memberType: role, memberStatus: 'ACTIVE' };
				for (const variant of ['home', 'programs', 'default']) {
					render(React.createElement(Footer, { variant }));
					const hrefs = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
					for (const href of ['/', '/program', '/gym', '/trainer', '/help', role === 'ADMIN' ? '/_admin' : '/mypage']) assert(hrefs.includes(href));
					assert(hrefs.includes(variant === 'home' ? '/community?articleCategory=FREE' : '/community'));
					assert(!document.querySelector('form,input'));
					assert(document.body.textContent.includes('© GymFlow'));
					assert([...document.querySelectorAll('nav')].every((nav) => nav.getAttribute('aria-label') || document.getElementById(nav.getAttribute('aria-labelledby'))));
				}
			}
			pass(locale + ' Home/programs/default Footer destinations, account roles, mobile variants and semantic navigation');
		}
		locale = 'en'; mobile = false; user = {}; await i18n.changeLanguage(locale);
		mode = 'loading'; render(React.createElement(Community));
		assert.equal(document.querySelector('.home-community-content').getAttribute('aria-busy'), 'true');
		assert(document.querySelector('[role="status"]')); pass('Community loading shell remains accessible');
		mode = 'error'; render(); assert(document.querySelector('[role="alert"]'));
		flushSync(() => document.querySelector('button').click()); await wait(() => retries.length === 2);
		assert.deepEqual(retries.sort(), ['FREE', 'NEWS']); pass('Community error Retry refetches both existing category requests');
		mode = 'empty'; render(); await wait(() => document.querySelectorAll('article').length === 0);
		assert(document.querySelector('[role="status"]')); assert(!document.querySelector('[role="alert"]'));
		pass('Community completed empty state remains intact');
		console.log(checks + ' Home ending behavior groups passed.');
	} finally { flushSync(() => root.unmount()); dom.window.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
