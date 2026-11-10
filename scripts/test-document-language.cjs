// Actual Document/App rendering with an in-memory router. No API/database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup, renderToString } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const { HeadManagerContext } = require('next/dist/shared/lib/head-manager-context.shared-runtime');
const base = path.resolve(__dirname, '..');
const locales = ['en', 'kr', 'ru'];
const expectedDescriptions = {
	en: 'Discover gyms, connect with expert trainers, and find programs built around your goals.',
	kr: '운동 시설을 둘러보고 전문 트레이너를 만나 나의 목표에 맞는 프로그램을 찾아보세요.',
	ru: 'Открывайте спортивные залы, знакомьтесь с опытными тренерами и находите программы для своих целей.',
};
const helpTitles = { en: 'Help Center | GymFlow', kr: '도움말 센터 | GymFlow', ru: 'Центр помощи | GymFlow' };
const resources = Object.fromEntries(locales.map(locale => [locale, Object.fromEntries(['about', 'help'].map(namespace =>
	[namespace, JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8'))]))]));
const i18n = require('i18next').createInstance();
i18n.init({ resources, lng: 'en', ns: ['about', 'help'], initImmediate: false });
const language = locale => locales.includes(locale) ? locale : 'en';
let checks = 0, restores = 0;
let router, device = 'desktop', contentBlocked = false;
const pass = name => { checks++; console.log('PASS ' + name); };
const fragment = ({ children }) => React.createElement(React.Fragment, null, children);
const empty = { __esModule: true, default: () => null };
const mocks = {
	'next/document': {
		Html: props => React.createElement('html', props), Head: props => React.createElement('head', props),
		Main: () => React.createElement('main'), NextScript: () => React.createElement('script'),
	},
	'@mui/material/styles': { ThemeProvider: fragment, createTheme: () => ({}) },
	'@mui/material': { CssBaseline: () => null, Stack: ({ children }) => React.createElement('div', null, children),
		Accordion: fragment, AccordionDetails: fragment, AccordionSummary: fragment, useMediaQuery: () => false },
	'next-i18next': { appWithTranslation: component => component,
		useTranslation: namespace => ({ t: i18n.getFixedT(language(router.locale), namespace), i18n }) },
	'next-i18next/serverSideTranslations': require('next-i18next/serverSideTranslations'),
	'next/link': { __esModule: true, default: ({ passHref, children, ...props }) => React.createElement('a', props, children) },
	'@apollo/client': { ApolloProvider: fragment },
	'../libs/auth': { updateUserInfo: async () => { restores++; }, handleAuthStorage: () => {} },
	'../apollo/client': { useApollo: () => ({}) },
	'../libs/components/auth/LogoutTransition': { __esModule: true, default: ({ children }) => contentBlocked ? null : children },
	'../scss/MaterialTheme': { light: {} },
	'../../hooks/useDeviceDetect': { __esModule: true, default: () => device },
	'../program/ProgramsNavigation': { ProgramsHeader: () => null },
	'../Footer': empty,
	'../homepage/HomeHero': empty,
	'../../libs/components/layout/LayoutBasic': { __esModule: true, default: Component => Component },
};
function load(file, override) {
	file = path.resolve(base, file);
	const source = override ?? fs.readFileSync(file, 'utf8');
	const code = ts.transpileModule(source, { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
	const module = { exports: {} };
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (name.endsWith('.scss') || name.startsWith('swiper/css')) return {};
		if (name.startsWith('@mui/icons-material/')) return empty;
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		if (target.endsWith('.json')) return JSON.parse(fs.readFileSync(target, 'utf8'));
		return load(fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx');
	}, module, module.exports);
	return module.exports;
}
function readPages() {
	const Home = load('libs/components/layout/LayoutHome.tsx').default(() => React.createElement('main', { 'data-home': true }, 'Fixture'));
	return { home: Home, help: load('pages/help/index.tsx').default };
}
function checkDescription(document, locale) {
	const descriptions = document.querySelectorAll('meta[name="description"]');
	assert.equal(descriptions.length, 1);
	assert.equal(descriptions[0].content, expectedDescriptions[language(locale)]);
	assert(!descriptions[0].content.includes(' | '));
}
function appTree(App, Component, manager) {
	return React.createElement(HeadManagerContext.Provider, { value: manager },
		React.createElement(App, { Component, pageProps: {}, router }));
}
function serverPage(App, Document, Component, locale, route) {
	router = { locale, asPath: route, events: new EventEmitter() };
	const manager = { mountedInstances: new Set(), updateHead: head => { manager.head = head; } };
	const body = renderToString(appTree(App, Component, manager));
	const dom = new JSDOM(renderToStaticMarkup(React.createElement(Document, { locale })));
	// Match Next's SSR markers so its real client head manager reconciles these tags.
	const head = manager.head.map(element => React.cloneElement(element, { 'data-next-head': '' }));
	dom.window.document.head.insertAdjacentHTML('afterbegin', renderToStaticMarkup(React.createElement(React.Fragment, null, head)));
	dom.window.document.body.innerHTML = '<div id="root">' + body + '</div>';
	const html = dom.serialize();
	dom.window.close();
	return html;
}
async function main() {
	const { documentLanguage } = load('libs/document-language.ts');
	const Document = load('pages/_document.tsx').default;
	const originalSource = execFileSync('git', ['show', 'HEAD:pages/_document.tsx'], { cwd: base, encoding: 'utf8' });
	const OriginalDocument = load('pages/_document.tsx', originalSource).default;
	for (const [locale, expected] of [['en', 'en'], ['kr', 'ko'], ['ru', 'ru']]) {
		assert.equal(documentLanguage(locale), expected);
		let first;
		for (let request = 0; request < 2; request++) {
			const html = renderToStaticMarkup(React.createElement(Document, { locale }));
			const dom = new JSDOM(html);
			assert.equal(dom.window.document.documentElement.lang, expected);
			assert.equal(dom.window.document.querySelector('meta[name="description"]'), null);
			const original = new JSDOM(renderToStaticMarkup(React.createElement(OriginalDocument, { locale })));
			original.window.document.querySelector('meta[name="description"]')?.remove();
			assert.equal(dom.window.document.documentElement.outerHTML, original.window.document.documentElement.outerHTML);
			original.window.close();
			if (request) assert.equal(html, first); else first = html;
			dom.window.close();
		}
		pass(locale + ': actual Document SSR/refresh language, structure and all metadata except the removed static description remain unchanged');
	}
	for (const locale of [undefined, 'unsupported']) assert.equal(documentLanguage(locale), 'en');
	pass('missing/unsupported document locale safely defaults to English');
	const App = load('pages/_app.tsx').default;
	const pages = readPages(), fixtures = [];
	for (const locale of [...locales, undefined, 'unsupported']) {
		for (const [page, Component] of Object.entries(pages)) {
			const route = page === 'home' ? '/' : '/help';
			const html = serverPage(App, Document, Component, locale, route);
			const dom = new JSDOM(html);
			checkDescription(dom.window.document, locale);
			assert.equal(dom.window.document.documentElement.lang, documentLanguage(locale));
			assert.equal(dom.window.document.title, page === 'home' ? 'GymFlow' : helpTitles[language(locale)]);
			dom.window.close();
			fixtures.push({ locale, page, route, html });
		}
		pass(String(locale) + ': actual App SSR uses one exact localized description with unchanged Home/Help titles');
	}
	assert.equal(restores, 0, 'SSR does not restore auth or require a browser');
	for (const locale of locales) {
		device = 'mobile';
		const dom = new JSDOM(serverPage(App, Document, pages.home, locale, '/'));
		checkDescription(dom.window.document, locale);
		assert.equal(dom.window.document.title, 'GymFlow');
		dom.window.close();
	}
	device = 'desktop';
	pass('mobile Home layout retains the brand title and locale-specific shared description');
	for (const locale of locales) {
		assert.equal(resources[locale].about.Intro, expectedDescriptions[locale]);
		assert.deepEqual(Object.keys(resources[locale].about).sort(), Object.keys(resources.en.about).sort());
		for (const [key, value] of Object.entries(resources[locale].about)) {
			const parameters = text => [...text.matchAll(/{{\s*([^{}]+?)\s*}}/g)].map(match => match[1]).sort();
			assert.deepEqual(parameters(value), parameters(resources.en.about[key]));
		}
	}
	pass('existing EN/KR/RU about JSON parses with exact Intro values, key parity and interpolation parity');
	// Separate processes mirror Next's separate server/client bundles: next/head chooses
	// its effect implementation when first imported, before or after window exists.
	process.stdout.write(execFileSync(process.execPath, [__filename, '--client'], {
		cwd: base, input: JSON.stringify(fixtures), encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
	}));
	if (process.argv.includes('--ssr')) {
		for (const [locale, expected] of [['en', 'en'], ['kr', 'ko'], ['ru', 'ru']]) {
			const response = await fetch('http://127.0.0.1:3000' + (locale === 'en' ? '' : '/' + locale) + '/help', { signal: AbortSignal.timeout(30000) });
			assert.equal(response.status, 200);
			const html = await response.text();
			const dom = new JSDOM(html);
			assert.equal(dom.window.document.documentElement.lang, expected);
			checkDescription(dom.window.document, locale);
			assert.equal(dom.window.document.title, helpTitles[locale]);
			dom.window.close();
			pass(locale + ': running Next server direct Help HTML has correct language, description and title');
		}
	}
	console.log(checks + ' server document/metadata checks passed.');
}
async function clientMain() {
	const fixtures = JSON.parse(fs.readFileSync(0, 'utf8'));
	const { documentLanguage } = load('libs/document-language.ts');
	for (const fixture of fixtures) {
		const dom = new JSDOM(fixture.html, { url: 'http://localhost' + fixture.route });
		Object.assign(global, { window: dom.window, document: dom.window.document,
			HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
		global.fetch = async () => { throw new Error('Live HTTP is forbidden in client metadata tests'); };
		const { hydrateRoot } = require('react-dom/client');
		const act = React.act || require('react-dom/test-utils').act;
		const manager = require('next/dist/client/head-manager').default();
		const App = load('pages/_app.tsx').default, pages = readPages();
		router = { locale: fixture.locale, asPath: fixture.route, events: new EventEmitter() };
		const events = router.events, previousRestores = restores, hydrationErrors = [];
		let root;
		try {
			checkDescription(document, router.locale);
			await act(async () => { root = hydrateRoot(document.getElementById('root'), appTree(App, pages[fixture.page], manager), {
				onRecoverableError: error => hydrationErrors.push(error),
			}); });
			assert.deepEqual(hydrationErrors, []);
			checkDescription(document, router.locale);
			assert.equal(document.documentElement.lang, documentLanguage(router.locale));
			assert.equal(document.title, fixture.page === 'home' ? 'GymFlow' : helpTitles[language(router.locale)]);
			assert.equal(restores, previousRestores + 1);
			assert.equal(events.listenerCount('routeChangeComplete'), 1);
			pass(String(fixture.locale) + ' ' + fixture.page + ': real next/head hydration preserves one description/title, document language and one auth restoration');
			if (fixture.locale === 'en' && fixture.page === 'home') {
				for (const locale of ['kr', 'ru', 'en']) {
					router.locale = locale; router.asPath = '/';
					// Next rerenders App and assigns the raw route locale before routeChangeComplete.
					document.documentElement.lang = locale;
					await act(async () => {
						root.render(appTree(App, pages.home, manager));
						events.emit('routeChangeComplete', '/');
					});
					checkDescription(document, locale);
					assert.equal(document.title, 'GymFlow');
					assert.equal(document.documentElement.lang, documentLanguage(locale));
					router.asPath = '/help'; document.documentElement.lang = locale;
					await act(async () => {
						root.render(appTree(App, pages.help, manager));
						events.emit('routeChangeComplete', '/help');
					});
					checkDescription(document, locale);
					assert.equal(document.title, helpTitles[locale]);
					assert.equal(document.documentElement.lang, documentLanguage(locale));
					router.asPath = '/about'; document.documentElement.lang = locale;
					await act(async () => events.emit('routeChangeComplete', '/about'));
					assert.equal(document.documentElement.lang, documentLanguage(locale));
					checkDescription(document, locale);
					assert.equal(events.listenerCount('routeChangeComplete'), 1);
					assert.equal(restores, previousRestores + 1);
					pass(locale + ': mounted App locale switch, Home-to-Help title/navigation and ordinary route event preserve metadata without repeating auth restoration');
				}
				contentBlocked = true;
				await act(async () => root.render(appTree(App, pages.home, manager)));
				assert.equal(document.querySelector('[data-home], #help-page'), null);
				checkDescription(document, router.locale);
				assert.equal(restores, previousRestores + 1);
				contentBlocked = false;
				pass('shared managed description remains available outside blocked auth-dependent page content');
			}
		} finally {
			contentBlocked = false;
			if (root) await act(async () => root.unmount());
			assert.equal(events.listenerCount('routeChangeComplete'), 0);
			assert.equal(manager.mountedInstances.size, 0);
			dom.window.close();
		}
	}
	pass('all document-language subscriptions and managed Head instances are removed on unmount');
	console.log(checks + ' client document/metadata checks passed. No API/database access.');
}
(process.argv.includes('--client') ? clientMain() : main()).catch(error => { console.error(error); process.exitCode = 1; });
