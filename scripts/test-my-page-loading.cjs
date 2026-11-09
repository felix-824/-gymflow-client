// Actual My Page parent and access helpers with inert child markers. No HTTP/database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
const locales = ['en', 'kr', 'ru'];
const readCopy = (locale, namespace) => JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8'));
const expected = { en: 'Loading account…', kr: '계정 불러오는 중…', ru: 'Загрузка аккаунта…' };
let checks = 0;
const pass = name => { checks++; console.log('PASS ' + name); };
const leaves = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) =>
	typeof value === 'object' ? leaves(value, prefix + key + '.') : [[prefix + key, value]]);

async function main() {
	const resources = Object.fromEntries(locales.map(locale => [locale, { common: readCopy(locale, 'common'), member: readCopy(locale, 'member') }]));
	const baseline = leaves(resources.en.member);
	for (const locale of locales) {
		const translated = leaves(resources[locale].member);
		assert.deepEqual(translated.map(([key]) => key), baseline.map(([key]) => key));
		for (const [index, [, value]] of translated.entries()) {
			const parameters = text => [...text.matchAll(/{{\s*([^{}]+?)\s*}}/g)].map(match => match[1]).sort();
			assert.deepEqual(parameters(value), parameters(baseline[index][1]));
		}
		assert.equal(resources[locale].member['Loading account'], expected[locale]);
	}
	pass('existing member JSON parses with EN/KR/RU nested-key/interpolation parity and exact loading text');
	const i18n = require('i18next').createInstance();
	await i18n.init({ resources, lng: 'en', ns: ['common', 'member'], defaultNS: 'common', fallbackLng: false, initImmediate: false });
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/mypage' });
	const globals = ['window', 'document', 'HTMLElement', 'DocumentFragment', 'navigator', 'IS_REACT_ACT_ENVIRONMENT', 'fetch'];
	const previous = Object.fromEntries(globals.map(name => [name, Object.getOwnPropertyDescriptor(global, name)]));
	for (const name of globals.filter(name => !['fetch', 'IS_REACT_ACT_ENVIRONMENT'].includes(name)))
		Object.defineProperty(global, name, { configurable: true, value: dom.window[name] });
	global.IS_REACT_ACT_ENVIRONMENT = true;
	global.fetch = async () => { throw new Error('Live HTTP is forbidden in My Page loading tests'); };
	const React = require('react'), { createRoot } = require('react-dom/client'), { act } = require('react-dom/test-utils');
	const { renderToStaticMarkup } = require('react-dom/server');
	const apollo = require('@apollo/client');
	const guest = { _id: '', memberType: '', memberStatus: '' };
	const trainer = { _id: 'a'.repeat(24), memberType: 'TRAINER', memberStatus: 'ACTIVE' };
	const store = { userVar: apollo.makeVar(guest), authReadyVar: apollo.makeVar(false), authErrorVar: apollo.makeVar('') };
	const navigation = [], mountedChildren = [], namespaceRequests = [];
	const router = { locale: 'en', isReady: true, query: {}, pathname: '/mypage', asPath: '/mypage',
		push: async href => { navigation.push({ method: 'push', href }); return true; },
		replace: async href => { navigation.push({ method: 'replace', href }); return true; },
	};
	const child = name => ({ __esModule: true, default: function ChildMarker(props) {
		React.useEffect(() => { mountedChildren.push(name); }, []);
		return React.createElement('section', { 'data-child': name, 'data-user-profile': props.userProfile, 'data-trainer-profile': props.trainerWorkspace });
	} });
	const mocks = {
		'next/router': { useRouter: () => router },
		'next/link': { __esModule: true, default: function TestLink({ href, children, passHref, ...props }) {
			return React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children);
		} },
		'next-i18next': { useTranslation: (namespace = 'common') => ({ t: i18n.getFixedT(router.locale, namespace), i18n }), i18n },
		'next-i18next/serverSideTranslations': { serverSideTranslations: async (locale, namespaces) => {
			namespaceRequests.push({ locale, namespaces });
			return { _nextI18Next: { initialI18nStore: { [locale]: Object.fromEntries(namespaces.map(namespace => [namespace, readCopy(locale, namespace)])) } } };
		} },
		'@apollo/client': { useReactiveVar: apollo.useReactiveVar,
			useQuery: () => { throw new Error('Parent loading guard must not execute a query'); },
			useMutation: () => { throw new Error('Parent loading guard must not execute a mutation'); },
		},
		'@mui/material': { Button: 'button' },
		'../../apollo/store': store,
		'../../libs/auth': { getJwtToken: () => '', updateUserInfo: () => { throw new Error('Unexpected auth request'); } },
		'../../libs/components/layout/LayoutBasic': { __esModule: true, default: Component => Component },
		'../../libs/components/mypage/TrainerWorkspaceNavigation': {
			TrainerWorkspaceHeader: function HeaderMarker() { return React.createElement('header'); },
			TrainerWorkspaceNavigation: function NavigationMarker() { return React.createElement('nav'); },
		},
	};
	function load(file, cache = new Map()) {
		file = path.resolve(base, file);
		if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
		if (cache.has(file)) return cache.get(file);
		const module = { exports: {} }; cache.set(file, module.exports);
		const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
			module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
		} }).outputText;
		vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
			if (Object.hasOwn(mocks, name)) return mocks[name];
			if (name.startsWith('../../libs/components/')) return child(name.split('/').at(-1));
			if (!name.startsWith('.')) return require(name);
			const target = path.resolve(path.dirname(file), name);
			return load(fs.existsSync(target) && fs.statSync(target).isFile() ? target :
				fs.existsSync(target + '.ts') ? target + '.ts' : fs.existsSync(target + '.tsx') ? target + '.tsx' : path.join(target, 'index.ts'), cache);
		}, module, module.exports);
		return module.exports;
	}
	let root;
	try {
		const page = load('pages/mypage/index.tsx'), Page = page.default;
		root = createRoot(document.getElementById('root'));
		const render = async ({ locale = 'en', query = {}, ready = false, user = guest, error = '', routerReady = true } = {}) => {
			await act(async () => root.render(null));
			navigation.length = 0; mountedChildren.length = 0;
			router.locale = locale; router.query = query; router.isReady = routerReady;
			await act(async () => {
				store.userVar(user); store.authReadyVar(ready); store.authErrorVar(error);
				root.render(React.createElement(Page));
			});
		};
		const checkLoading = locale => {
			assert.equal(document.getElementById('root').textContent, expected[locale]);
			assert.equal(document.querySelector('[data-child]'), null);
			assert.deepEqual(mountedChildren, []);
			assert(!document.body.textContent.includes('Loading profile'));
			assert(!document.body.textContent.includes('member:Loading account'));
		};
		for (const locale of locales) {
			const props = await page.getStaticProps({ locale });
			assert.equal(namespaceRequests.at(-1).locale, locale);
			assert(namespaceRequests.at(-1).namespaces.includes('member'));
			assert.equal(props.props._nextI18Next.initialI18nStore[locale].member['Loading account'], expected[locale]);
			pass(locale + ' existing My Page namespace request supplies real member loading copy');
			for (const query of [{ category: 'trainerSchedule' }, { category: 'addProgram' }, { category: 'addProgram', programId: 'b'.repeat(24) }]) {
				const label = query.category + (query.programId ? ' edit' : '');
				for (const user of [guest, trainer]) {
					await render({ locale, query, user });
					checkLoading(locale);
					assert.deepEqual(navigation, []);
					assert.equal(renderToStaticMarkup(React.createElement(Page)), '<p>' + expected[locale] + '</p>');
				}
				await render({ locale, query, ready: true });
				checkLoading(locale);
				assert.deepEqual(navigation, [{ method: 'push', href: '/' }]);
				pass(locale + ' ' + label + ': pending auth, missing identity, SSR and existing guest redirect');
				await render({ locale, query, ready: true, user: trainer });
				const name = query.category === 'trainerSchedule' ? 'TrainerSchedule' : 'AddNewProgram';
				assert.deepEqual(mountedChildren, [name]);
				assert.equal(document.querySelector('[data-child]').getAttribute('data-child'), name);
				assert.deepEqual(router.query, query);
				assert.deepEqual(navigation, []);
				pass(locale + ' ' + label + ': ready TRAINER hands off to the existing child without changing query/navigation');
				const error = 'Could not restore your session. Please retry.';
				await render({ locale, query, error });
				assert.equal(document.querySelector('[role="alert"]').textContent, error);
				assert.equal(document.getElementById('root').textContent, error);
				assert.deepEqual(mountedChildren, []);
				assert.deepEqual(navigation, []);
				pass(locale + ' ' + label + ': deferred raw error retains precedence over loading and suppresses redirects');
			}
			for (const memberType of ['USER', 'ADMIN']) {
				await render({ locale, query: { category: 'trainerSchedule' }, ready: true, user: { ...trainer, memberType } });
				assert.equal(document.querySelector('[role="alert"] p').textContent, resources[locale].common['Trainer schedule']['Trainer only']);
				assert.equal(document.querySelector('a').getAttribute('href'), '/mypage');
				assert.deepEqual(mountedChildren, []);
				assert.deepEqual(navigation, []);
			}
			await render({ locale, query: { category: 'myProfile' }, ready: true, user: { ...trainer, memberType: 'USER' } });
			assert.equal(document.querySelector('[data-user-profile]').getAttribute('data-user-profile'), 'true');
			await render({ locale, query: { category: 'myProfile' }, ready: true, user: { ...trainer, memberType: 'ADMIN' } });
			assert.deepEqual(navigation, [{ method: 'replace', href: '/_admin' }]);
			assert.deepEqual(mountedChildren, []);
			await render({ locale, query: { category: 'myProfile' }, ready: true, routerReady: false, user: { ...trainer, memberType: 'ADMIN' } });
			assert.deepEqual(navigation, []);
			pass(locale + ' existing Schedule role restriction, USER Profile handoff and router-gated ADMIN redirect');
		}
		await render({ query: { category: 'addProgram' } });
		for (const locale of ['kr', 'ru', 'en']) {
			router.locale = locale;
			await act(async () => root.render(React.createElement(Page)));
			checkLoading(locale);
			assert.deepEqual(navigation, []);
		}
		pass('mounted parent follows EN/KR/RU locale changes through the existing member namespace');
	} finally {
		if (root) await act(async () => root.unmount());
		dom.window.close();
		for (const [name, descriptor] of Object.entries(previous)) {
			if (descriptor) Object.defineProperty(global, name, descriptor); else delete global[name];
		}
	}
	console.log(checks + ' My Page loading checks passed. No HTTP/database access.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
