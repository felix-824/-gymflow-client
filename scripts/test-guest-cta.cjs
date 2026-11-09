// Render the six real guest entry points; transport and unrelated children are isolated.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const base = path.resolve(__dirname, '..');
const resources = Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale, { common: JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, 'common.json'), 'utf8')) }]));
const i18n = require('i18next').createInstance();
i18n.init({ resources, lng: 'en', ns: ['common'], defaultNS: 'common', initImmediate: false });
const cases = [
	['pages/mypage/index.tsx', '/mypage', { category: 'myProfile' }, '/mypage?category=myProfile'],
	['pages/mypage/review.tsx', '/mypage/review', { reservationId: 'a'.repeat(24), page: '2' }],
	['libs/components/mypage/MyBookings.tsx', '/mypage', { category: 'myBookings', period: 'HISTORY', page: '2' }],
	['libs/components/mypage/MyFavorites.tsx', '/mypage', { category: 'myFavorites' }, '/mypage?category=myFavorites'],
	['libs/components/mypage/TrainerDashboard.tsx', '/mypage', { category: 'trainerDashboard' }],
	['libs/components/mypage/TrainerReservations.tsx', '/mypage', { category: 'trainerReservations', period: 'UPCOMING', page: '2' }],
];
const roots = new Set(cases.map(([file]) => path.resolve(base, file)));
const viewer = { _id: '', memberType: '', memberStatus: '' };
let checks = 0, width = 1440;
const router = { locale: 'en', isReady: true, pathname: '/mypage', query: {}, asPath: '/mypage', push: async () => { throw new Error('Unexpected navigation'); }, replace: async () => { throw new Error('Unexpected navigation'); } };
const failTransport = () => { throw new Error('Guest surface must not access private transport'); };
const blank = () => null;
const children = new Proxy({ __esModule: true, default: blank }, { get: (target, key) => target[key] ?? blank });
const mocks = {
	'next/router': { useRouter: () => router },
	'next/link': { __esModule: true, default: ({ href, passHref, scroll, children, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query) }, children) },
	'next-i18next': { useTranslation: namespace => ({ t: i18n.getFixedT(router.locale, namespace ?? 'common'), i18n }) },
	'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
	'@apollo/client': { gql: require('@apollo/client').gql, useReactiveVar: value => value === 'ready' ? true : value === 'error' ? '' : viewer, useApolloClient: () => ({ query: failTransport, mutate: failTransport }), useQuery: failTransport, useMutation: () => [failTransport, { loading: false }] },
};
function load(file, override, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	if (file.endsWith(path.normalize('apollo/store.ts'))) return { userVar: () => viewer, authReadyVar: 'ready', authErrorVar: 'error' };
	if (file.endsWith(path.normalize('libs/auth/index.ts'))) return { getJwtToken: () => '', updateUserInfo: failTransport, getAuthSessionId: () => '' };
	if (file.endsWith(path.normalize('libs/sweetAlert.ts'))) return { sweetTopSmallSuccessAlert: failTransport };
	if (file.endsWith(path.normalize('libs/hooks/useDeviceDetect.tsx')) || file.endsWith(path.normalize('libs/hooks/useDeviceDetect.ts'))) return { __esModule: true, default: () => width < 768 ? 'mobile' : 'desktop' };
	if (file.includes(path.normalize('components/layout/LayoutBasic'))) return { __esModule: true, default: Component => Component };
	if (file.endsWith('.tsx') && !roots.has(file)) return children;
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const module = { exports: {} }; cache.set(file, module.exports);
	const code = ts.transpileModule(override ?? fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2021, esModuleInterop: true } }).outputText;
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (name === '@mui/material') return { ...require(name), useMediaQuery: () => width < 768 };
		if (name.endsWith('.css') || name.startsWith('swiper/css')) return {};
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		const resolved = fs.existsSync(target) && fs.statSync(target).isFile() ? target : fs.existsSync(target + '.ts') ? target + '.ts' : fs.existsSync(target + '.tsx') ? target + '.tsx' : path.join(target, 'index.ts');
		return load(resolved, undefined, cache);
	}, module, module.exports);
	return module.exports;
}
function documentOf(Component) {
	const originalError = console.error;
	console.error = (message, ...args) => {
		if (typeof message === 'string' && message.startsWith('Warning: useLayoutEffect does nothing on the server')) return;
		originalError(message, ...args);
	};
	try { return new JSDOM(renderToStaticMarkup(React.createElement(Component))); }
	finally { console.error = originalError; }
}
for (const [file, pathname, query, fixedReferrer] of cases) {
	const Component = load(file).default;
	const Original = load(file, execFileSync('git', ['show', 'HEAD:' + file], { cwd: base, encoding: 'utf8' })).default;
	for (const locale of ['en', 'kr', 'ru']) {
		router.locale = locale; router.pathname = pathname; router.query = query;
		router.asPath = pathname + '?' + new URLSearchParams(query);
		const expectedReferrer = fixedReferrer ?? router.asPath;
		for (width of [390, 768, 1440]) {
			const actual = documentOf(Component), original = documentOf(Original);
			const anchor = actual.window.document.querySelector('a[href^="/account/join"]');
			assert(anchor, file + ': guest CTA must render');
			assert.equal(anchor.textContent, resources[locale].common.Login + ' / ' + resources[locale].common.Register);
			assert.equal(anchor.getAttribute('href'), original.window.document.querySelector('a[href^="/account/join"]').getAttribute('href'));
			const href = new URL(anchor.getAttribute('href'), 'https://gymflow.test');
			assert.equal(href.pathname, '/account/join'); assert.equal(href.searchParams.get('referrer'), expectedReferrer);
			actual.window.close(); original.window.close();
		}
		checks++; console.log('PASS ' + locale + ' ' + file + ': actual guest CTA at 390/768/1440; destination/referrer identical to HEAD; no private transport');
	}
}
console.log(checks + ' guest CTA checks passed.');
