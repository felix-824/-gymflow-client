// Real Next Link SSR and scoped translations; follow queries and auth are isolated.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const { RouterContext } = require('next/dist/shared/lib/router-context.shared-runtime');
process.env.__NEXT_I18N_SUPPORT = '1';
const base = path.resolve(__dirname, '..');
const resources = Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale,
	Object.fromEntries(['common', 'member'].map(namespace => [namespace,
		JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8')),
	])),
]));
const i18n = require('i18next').createInstance();
i18n.init({ resources, lng: 'en', ns: ['common', 'member'], defaultNS: 'common', initImmediate: false });
const viewer = { _id: 'a'.repeat(24), memberType: 'USER', memberStatus: 'ACTIVE' };
let ready = true, authError = '', checks = 0;
const router = {
	pathname: '/mypage', route: '/mypage', asPath: '/mypage', query: {}, locale: 'en',
	defaultLocale: 'en', locales: ['en', 'kr', 'ru'], isReady: true, isFallback: false,
	push: () => { throw new Error('SSR must not navigate'); },
	beforePopState: () => {}, prefetch: async () => {},
};
const mocks = {
	'next-i18next': { useTranslation: namespace => ({ t: i18n.getFixedT(router.locale, namespace), i18n }) },
	'@apollo/client': { useReactiveVar: value => value === 'ready' ? ready : value === 'error' ? authError : viewer },
	'../../../apollo/store': { userVar: 'viewer', authReadyVar: 'ready', authErrorVar: 'error' },
	'../../auth': { getAuthSessionId: () => 'fixture', updateUserInfo: () => { throw new Error('No auth transport in navigation QA'); } },
	'../member/MemberSocialCounts': { __esModule: true, default: () => React.createElement('nav', { 'data-social-counts': true }) },
	'../member/MemberFollowers': { __esModule: true, default: () => React.createElement('section', { 'data-list': 'followers' }) },
	'../member/MemberFollowings': { __esModule: true, default: () => React.createElement('section', { 'data-list': 'followings' }) },
};
function load(file, override, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	const module = { exports: {} }; cache.set(file, module.exports);
	const code = ts.transpileModule(override ?? fs.readFileSync(file, 'utf8'), {
		fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
	}).outputText;
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		return load(fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx', undefined, cache);
	}, module, module.exports);
	return module.exports;
}
function documentOf(Component, props) {
	return new JSDOM(renderToStaticMarkup(React.createElement(RouterContext.Provider, { value: router }, React.createElement(Component, props))));
}
const navigationFile = 'libs/components/mypage/UserAccountNavigation.tsx';
const Navigation = load(navigationFile).default;
const Account = load('libs/components/mypage/MemberFollowPage.tsx').default;
const labels = { en: 'My Network', kr: '내 네트워크', ru: 'Моя сеть' };
const pass = message => { checks++; console.log('PASS ' + message); };
for (const locale of ['en', 'kr', 'ru']) {
	router.locale = locale;
	assert.equal(i18n.getFixedT(locale, 'member')('My Network'), labels[locale]);
	assert.deepEqual(Object.keys(resources[locale].member).sort(), Object.keys(resources.en.member).sort());
	const prefix = locale === 'en' ? '' : '/' + locale;
	for (const [category, active] of [['myBookings', 'My Bookings'], ['myFavorites', 'Favorites'], ['myArticles', 'My Articles'], ['myProfile', 'Profile'], ['followers', 'My Network'], ['followings', 'My Network']]) {
		router.query = { category };
		const dom = documentOf(Navigation, { active });
		const document = dom.window.document;
		const anchors = [...document.querySelectorAll('nav a')];
		assert.equal(anchors.length, 5);
		assert.deepEqual(anchors.map(anchor => new URL(anchor.href, 'https://gymflow.test').searchParams.get('category')), ['myBookings', 'myFavorites', 'myArticles', 'followers', 'myProfile']);
		assert.equal(anchors[3].getAttribute('href'), prefix + '/mypage?category=followers');
		for (const selector of ['.user-profile-desktop-copy', '.user-profile-mobile-copy']) assert.equal(anchors[3].querySelector(selector).textContent, labels[locale]);
		assert.equal(document.querySelectorAll('[aria-current="page"]').length, 1);
		const expectedCategory = category === 'followings' ? 'followers' : category;
		assert.equal(new URL(document.querySelector('[aria-current="page"]').href, 'https://gymflow.test').searchParams.get('category'), expectedCategory);
		const existing = anchors.filter((_, index) => index !== 3);
		assert.deepEqual(existing.map(anchor => anchor.getAttribute('href')), ['myBookings', 'myFavorites', 'myArticles', 'myProfile'].map(value => prefix + '/mypage?category=' + value));
		assert.deepEqual(existing.map(anchor => anchor.querySelector('.user-profile-desktop-copy').textContent), [resources[locale].common['User profile']['My Bookings'], resources[locale].common['User profile'].Favorites, resources[locale].common['My articles'].Title, resources[locale].common['User profile'].Profile]);
		assert(!anchors[3].hasAttribute('locale'));
		dom.window.close();
		pass(locale + ' ' + category + ': five ordered entries, both labels, active state, real Next locale href, four existing links unchanged');
	}
	for (const direction of ['followers', 'followings']) {
		router.query = { category: direction };
		const dom = documentOf(Account, { direction });
		const document = dom.window.document;
		const active = document.querySelector('.user-account-navigation [aria-current="page"]');
		assert(active, 'USER must retain account navigation after opening the network');
		assert.equal(active.getAttribute('href'), prefix + '/mypage?category=followers');
		assert.equal(active.querySelector('.user-profile-desktop-copy').textContent, labels[locale]);
		assert(document.querySelector('[data-list="' + direction + '"]'));
		dom.window.close();
		pass(locale + ' ' + direction + ': actual MemberFollowPage mounts USER navigation and preserves selected list');
	}
}
for (const state of ['guest', 'trainer', 'admin', 'loading', 'session-error']) {
	viewer._id = state === 'guest' ? '' : 'a'.repeat(24);
	viewer.memberType = state === 'trainer' ? 'TRAINER' : state === 'admin' ? 'ADMIN' : 'USER';
	ready = state !== 'loading'; authError = state === 'session-error' ? 'fixture' : '';
	const dom = documentOf(Account, { direction: 'followers' });
	assert.equal(dom.window.document.querySelector('.user-account-navigation'), null);
	dom.window.close();
}
pass('USER account navigation stays out of guest, loading, session-error, TRAINER and ADMIN follow-page states');
const sass = require('sass');
const variables = fs.readFileSync(path.join(base, 'scss/variables.scss'), 'utf8');
for (const file of ['scss/pc/member/memberFollows.scss', 'scss/pc/mypage/myProfile.scss', 'scss/pc/mypage/myFavorites.scss']) {
	sass.compileString(variables + '\n' + fs.readFileSync(path.join(base, file), 'utf8'), { logger: sass.Logger.silent });
}
pass('follow-network, Profile and Favorites styles compile with the shared five-entry navigation');
function localeLeaves(copy, prefix = '') {
	return Object.entries(copy).flatMap(([key, value]) => typeof value === 'object'
		? localeLeaves(value, prefix + key + '.') : [[prefix + key, value]]);
}
for (const namespace of ['member', 'auth-errors']) {
	const copies = ['en', 'kr', 'ru'].map(locale => JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8')));
	for (const copy of copies) {
		assert.deepEqual(localeLeaves(copy).map(([key]) => key).sort(), localeLeaves(copies[0]).map(([key]) => key).sort());
		for (const [, value] of localeLeaves(copy)) assert(typeof value === 'string' && value.trim() && !/\uFFFD/.test(value));
	}
}
pass('Batch 1 member/auth-errors locale JSON, key parity and text quality');
console.log(checks + ' user network navigation checks passed. No API/database connections.');
