// Actual My Page parent and access helpers with inert child markers. No HTTP/database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
const locales = ['en', 'kr', 'ru'];
const readCopy = (locale, namespace) => JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8'));
const expected = { en: 'Loading account…', kr: '계정 불러오는 중…', ru: 'Загрузка аккаунта…' };
const authStates = [
	{ value: 'Could not restore your session. Please retry.', key: 'Session restoration failed' },
	{ value: 'Could not confirm sign out. Please retry.', key: 'Sign out confirmation failed' },
	{ value: 'Signed out. Please reload to finish clearing your session.', key: 'Session clearing failed' },
	{ value: 'Signed out. Could not open Home. Please retry navigation.', key: 'Home navigation failed' },
];
const expectedAuth = {
	en: {
		'Session restoration failed': 'Could not restore your session. Please retry.',
		'Sign out confirmation failed': 'Could not confirm sign out. Please retry.',
		'Session clearing failed': 'Signed out. Please reload to finish clearing your session.',
		'Home navigation failed': 'Signed out. Could not open Home. Please retry navigation.',
		'Session error': "We couldn't confirm your session. Please try again.",
	},
	kr: {
		'Session restoration failed': '세션을 복원하지 못했습니다. 다시 시도해 주세요.',
		'Sign out confirmation failed': '로그아웃을 확인하지 못했습니다. 다시 시도해 주세요.',
		'Session clearing failed': '로그아웃되었습니다. 세션 정리를 완료하려면 페이지를 새로고침해 주세요.',
		'Home navigation failed': '로그아웃되었습니다. 홈으로 이동하지 못했습니다. 다시 이동해 주세요.',
		'Session error': '세션 상태를 확인하지 못했습니다. 다시 시도해 주세요.',
	},
	ru: {
		'Session restoration failed': 'Не удалось восстановить сеанс. Повторите попытку.',
		'Sign out confirmation failed': 'Не удалось подтвердить выход. Повторите попытку.',
		'Session clearing failed': 'Вы вышли из аккаунта. Перезагрузите страницу, чтобы завершить очистку сеанса.',
		'Home navigation failed': 'Вы вышли из аккаунта. Не удалось открыть главную страницу. Повторите переход.',
		'Session error': 'Не удалось проверить ваш сеанс. Повторите попытку.',
	},
};
const unexpectedErrors = ['Unexpected backend/session diagnostic: 503', '__proto__', 'constructor', 'toString'];
const parameters = text => [...text.matchAll(/{{\s*([^{}]+?)\s*}}/g)].map(match => match[1]).sort();
let checks = 0;
const pass = name => { checks++; console.log('PASS ' + name); };
const leaves = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) =>
	typeof value === 'object' ? leaves(value, prefix + key + '.') : [[prefix + key, value]]);

async function main() {
	const resources = Object.fromEntries(locales.map(locale => [locale, {
		common: readCopy(locale, 'common'), member: readCopy(locale, 'member'), 'auth-errors': readCopy(locale, 'auth-errors'),
	}]));
	const baseline = leaves(resources.en.member);
	for (const locale of locales) {
		const translated = leaves(resources[locale].member);
		assert.deepEqual(translated.map(([key]) => key), baseline.map(([key]) => key));
		for (const [index, [, value]] of translated.entries()) {
			assert.deepEqual(parameters(value), parameters(baseline[index][1]));
		}
		assert.equal(resources[locale].member['Loading account'], expected[locale]);
	}
	pass('existing member JSON parses with EN/KR/RU nested-key/interpolation parity and exact loading text');
	for (const locale of locales) {
		const copy = resources[locale]['auth-errors'];
		assert.deepEqual(Object.keys(copy).sort(), ['Invalid credentials', 'Duplicate registration', ...Object.keys(expectedAuth.en)].sort());
		assert.equal(new Set(Object.values(expectedAuth[locale])).size, 5, 'Each auth state retains its distinct meaning');
		for (const [key, value] of Object.entries(expectedAuth[locale])) assert.equal(copy[key], value);
		for (const [key, value] of Object.entries(copy)) assert.deepEqual(parameters(value), parameters(resources.en['auth-errors'][key]));
		const original = JSON.parse(execFileSync('git', ['show', 'HEAD:public/locales/' + locale + '/auth-errors.json'], { cwd: base, encoding: 'utf8' }));
		for (const [key, value] of Object.entries(original)) assert.equal(copy[key], value, 'Existing auth copy is unchanged: ' + locale + '/' + key);
	}
	pass('auth-errors JSON parses with exactly five added states, EN/KR/RU key/interpolation parity and unchanged existing copy');
	const i18n = require('i18next').createInstance();
	await i18n.init({ resources, lng: 'en', ns: ['common', 'member', 'auth-errors'], defaultNS: 'common', fallbackLng: false, initImmediate: false });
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
			const authChanges = [];
			let stopWatching;
			await act(async () => {
				store.userVar(user); store.authReadyVar(ready); store.authErrorVar(error);
				stopWatching = store.authErrorVar.onNextChange(value => authChanges.push(value));
				root.render(React.createElement(Page));
			});
			stopWatching();
			assert.deepEqual(authChanges, [], 'Rendering must not change authErrorVar');
			assert.equal(store.authErrorVar(), error);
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
			assert(namespaceRequests.at(-1).namespaces.includes('auth-errors'));
			assert.equal(props.props._nextI18Next.initialI18nStore[locale].member['Loading account'], expected[locale]);
			assert.deepEqual(props.props._nextI18Next.initialI18nStore[locale]['auth-errors'], resources[locale]['auth-errors']);
			pass(locale + ' My Page namespace request supplies member loading and auth-error copy');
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
				for (const { value: error, key } of [...authStates, ...unexpectedErrors.map(value => ({ value, key: 'Session error' }))]) {
					const message = expectedAuth[locale][key];
					for (const ready of [false, true]) for (const user of [guest, trainer]) {
						await render({ locale, query, error, ready, user });
						assert.equal(document.querySelector('[role="alert"]').textContent, message);
						assert.equal(document.getElementById('root').textContent, message);
						const markup = renderToStaticMarkup(React.createElement(Page));
						const serverDocument = new JSDOM(markup);
						assert.equal(serverDocument.window.document.querySelector('[role="alert"]').textContent, message);
						serverDocument.window.close();
						assert.equal(store.authErrorVar(), error);
						if (locale !== 'en' || key === 'Session error') assert(!document.getElementById('root').textContent.includes(error));
						assert.deepEqual(mountedChildren, []);
						assert.deepEqual(navigation, []);
						assert.deepEqual(router.query, query);
					}
				}
				pass(locale + ' ' + label + ': four distinct localized errors and safe unknown fallback preserve auth state, error precedence and navigation');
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
		for (const { value: error, key } of [...authStates, { value: unexpectedErrors[0], key: 'Session error' }]) {
			await render({ query: { category: 'addProgram' }, error });
			for (const locale of ['kr', 'ru', 'en']) {
				router.locale = locale;
				await act(async () => root.render(React.createElement(Page)));
				assert.equal(document.querySelector('[role="alert"]').textContent, expectedAuth[locale][key]);
				assert.equal(store.authErrorVar(), error);
				assert.deepEqual(mountedChildren, []);
				assert.deepEqual(navigation, []);
			}
		}
		pass('mounted error presentation follows locale changes without translating or mutating stored errors');
	} finally {
		if (root) await act(async () => root.unmount());
		dom.window.close();
		for (const [name, descriptor] of Object.entries(previous)) {
			if (descriptor) Object.defineProperty(global, name, descriptor); else delete global[name];
		}
	}
	console.log(checks + ' My Page loading/auth-error checks passed. No HTTP/database access.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
