// Focused provider UI/restoration checks. No Google or application database requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const naver = process.argv.includes('--naver');
const providerName = naver ? 'naver' : 'google';
const prefix = naver ? 'NAVER' : 'GOOGLE';
let checks = 0;
function pass(name) {
	console.log('PASS ' + (naver ? name.replaceAll('Google', 'Naver') : name));
	checks++;
}
function load(relative, mocks, globals = {}) {
	const filename = path.join(__dirname, '..', relative);
	const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
		fileName: filename,
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2021,
			jsx: ts.JsxEmit.React,
			esModuleInterop: true,
		},
	}).outputText;
	const module = { exports: {} };
	vm.runInNewContext(
		'(function(require,module,exports){' + code + '\n})',
		{ process, URL, console, setTimeout, clearTimeout, ...globals },
		{ filename },
	)((name) => (Object.hasOwn(mocks, name) ? mocks[name] : require(name)), module, module.exports);
	return module.exports;
}
async function contracts() {
	let response = { ok: true, value: { redirect: 'http://localhost:3000/account/join?oauth=success' } };
	const requests = [];
	const googleApi = load(
		'libs/auth/google.ts',
		{ '../config': { REACT_APP_API_URL: 'http://localhost:3007' } },
		{
			fetch: async (...args) => {
				requests.push(args);
				return { ok: response.ok, json: async () => response.value };
			},
		},
	);
	const api = naver ? load('libs/auth/naver.ts', {
		'../config': { REACT_APP_API_URL: 'http://localhost:3007' }, './google': googleApi,
	}, { fetch: async (...args) => { requests.push(args); return { ok: response.ok, json: async () => response.value }; } }) : googleApi;
	const accountRequest = api[providerName + 'AccountRequest'];
	const completionError = api[providerName + 'CompletionError'];
	const completionRedirect = api[providerName + 'CompletionRedirect'];
	await accountRequest('onboarding');
	await accountRequest('complete', { memberNick: 'sample', memberPhone: '+82 10-0000-0000' });
	assert.equal(requests[0][1].method, 'GET');
	assert.equal(requests[0][0], 'http://localhost:3007/auth/' + providerName + '/onboarding');
	assert.equal(requests[1][0], 'http://localhost:3007/auth/' + providerName + '/complete');
	assert.equal(requests[1][1].method, 'POST');
	assert.equal(requests[1][1].credentials, 'include');
	assert.equal(requests[1][1].headers['Apollo-Require-Preflight'], 'true');
	assert.deepEqual(JSON.parse(requests[1][1].body), { memberNick: 'sample', memberPhone: '+82 10-0000-0000' });
	for (const code of [prefix + '_NICK_TAKEN', prefix + '_PHONE_TAKEN', prefix + '_EXPIRED', 'private-provider-detail']) {
		response = { ok: false, value: { code } };
		await assert.rejects(
			accountRequest('complete'),
			(error) => completionError(error) === (code.startsWith(prefix + '_') ? code : prefix + '_FAILED'),
		);
	}
	for (const invalid of [
		'https://external.invalid/account/join?oauth=success',
		'http://localhost:3000/other?oauth=success',
		'http://localhost:3000/account/join?oauth=error',
	])
		assert.throws(() => completionRedirect(invalid, 'http://localhost:3000'));
	assert.equal(
		completionRedirect('http://localhost:3000/kr/account/join?oauth=success', 'http://localhost:3000'),
		'http://localhost:3000/kr/account/join?oauth=success',
	);
	pass('credentialed completion, bounded errors and same-origin callback redirect');

	const storage = new Map([['gymflow.logoutPending', '1']]);
	let profile = { _id: '' };
	let refreshes = 0,
		logoutDone = false;
	let releaseLogout;
	const logoutGate = new Promise((resolve) => {
		releaseLogout = resolve;
	});
	const token = [
		'e30',
		Buffer.from(
			JSON.stringify({
				purpose: 'access',
				sub: 'a'.repeat(24),
				sid: 'b'.repeat(24),
				exp: Math.floor(Date.now() / 1000) + 900,
			}),
		).toString('base64url'),
		'signature',
	].join('.');
	const userVar = (next) => (next ? (profile = next) : profile);
	const client = {
		clearStore: async () => {},
		query: async () => ({ data: { getMyMember: { _id: 'a'.repeat(24), memberStatus: 'ACTIVE', memberType: 'USER' } } }),
	};
	const loadAuth = () =>
		load(
			'libs/auth/index.ts',
			{
				'next/router': { __esModule: true, default: { replace: async () => true } },
				'../../apollo/client': { initializeApollo: () => client },
				'../../apollo/store': {
					userVar,
					emptyUser: { _id: '' },
					authReadyVar: () => {},
					authErrorVar: () => {},
					logoutInProgressVar: () => {},
				},
				'../enums/member.enum': { MemberType: { USER: 'USER' } },
				'../../apollo/user/mutation': {
					REFRESH_SESSION: require('graphql').parse('mutation{refreshSession{accessToken}}'),
					LOGOUT_SESSION: require('graphql').parse('mutation{logoutSession}'),
				},
				'../../apollo/user/query': { GET_MY_MEMBER: require('graphql').parse('{getMyMember{_id}}') },
				'../../apollo/auth-policy': { isPublicQuery: () => false },
				'../config': { getApiGraphqlUrl: () => 'http://localhost:3007/graphql' },
			},
			{
				window: {
					location: {
						assign: () => {
							assert.equal(logoutDone, true);
						},
					},
				},
				localStorage: {
					getItem: (key) => storage.get(key) ?? null,
					setItem: (key, value) => storage.set(key, value),
					removeItem: (key) => storage.delete(key),
				},
				fetch: async (_url, options) => {
					if (options.body.includes('logoutSession')) {
						await logoutGate;
						logoutDone = true;
						return { ok: true, json: async () => ({ data: { logoutSession: true } }) };
					}
					refreshes++;
					return { ok: true, json: async () => ({ data: { refreshSession: { accessToken: token } } }) };
				},
			},
		);
	const auth = loadAuth();
	const leaving = auth[naver ? 'beginNaverLogin' : 'beginGoogleLogin']('http://localhost:3007/auth/' + providerName);
	await Promise.resolve();
	assert.equal(logoutDone, false);
	releaseLogout();
	await leaving;
	assert.equal(storage.has('gymflow.logoutPending'), false);
	assert.equal(JSON.parse(storage.get('gymflow.auth')).action, 'logout');
	const returnedAuth = loadAuth(); // Full callback navigation starts a fresh module, as in the browser.
	await Promise.all([returnedAuth[naver ? 'completeNaverLogin' : 'completeGoogleLogin'](), returnedAuth[naver ? 'completeNaverLogin' : 'completeGoogleLogin']()]);
	assert.equal(refreshes, 1);
	assert.equal(profile._id, 'a'.repeat(24));
	assert.equal(JSON.parse(storage.get('gymflow.auth')).action, 'login');
	pass('Google waits for logout, restores once through refresh/getMyMember and signals existing tabs');
}
async function ui() {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost:3000/account/join' });
	Object.assign(global, {
		window: dom.window,
		document: dom.window.document,
		HTMLElement: dom.window.HTMLElement,
		DocumentFragment: dom.window.DocumentFragment,
		localStorage: dom.window.localStorage,
		self: dom.window,
		location: dom.window.location,
	});
	dom.window.scrollTo = () => {};
	Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
	const React = require('react');
	const { createRoot } = require('react-dom/client');
	const { flushSync } = require('react-dom');
	const namespaces = Object.fromEntries(
		['common', 'auth-errors', 'auth-ui'].map((ns) => [
			ns,
			JSON.parse(fs.readFileSync(path.join(__dirname, '../public/locales/en', ns + '.json'), 'utf8')),
		]),
	);
	const i18n = require('i18next').createInstance();
	const staleAuthUi = { ...namespaces['auth-ui'], 'Provider status': 'Google and Naver sign-in — coming soon.' };
	for (const key of ['Complete title', 'Complete intro', 'Complete action']) delete staleAuthUi[key];
	await i18n.init({ lng: 'en', resources: { en: { ...namespaces, 'auth-ui': staleAuthUi } }, initImmediate: false });
	const translations = Object.fromEntries(Object.keys(namespaces).map((ns) => [ns, { t: i18n.getFixedT('en', ns) }]));
	let router, nextRouter, root;
	let testLocale = 'en';
	let holdOnboarding = false, releaseOnboarding;
	let holdQueryCleanup = false, releaseQueryCleanup;
	const startLocations = [];
	const googleStarts = [], onboardingRequests = [], restorations = [], roleRoutes = [];
	const routing = load('libs/auth-form.ts', { './admin-workspace': { isActiveAdmin: user => user.memberType === 'ADMIN' && user.memberStatus === 'ACTIVE' } });
	const starterEvents = [];
	let formSubmits = 0, passwordCalls = 0;
	document.addEventListener('submit', () => formSubmits++);
	// Exercise the real starter, including its auth lock/logout/cache work. Only I/O is stubbed.
	const starter = load('libs/auth/index.ts', {
		'next/router': { __esModule: true, default: { replace: async () => { throw new Error('Unexpected local redirect'); } } },
		'../../apollo/client': { initializeApollo: () => ({ clearStore: async () => { starterEvents.push('clearStore'); } }) },
		'../../apollo/store': {
			userVar: () => ({}), emptyUser: { _id: '' }, authReadyVar: () => {},
			authErrorVar: () => {}, logoutInProgressVar: () => {},
		},
		'../enums/member.enum': { MemberType: { USER: 'USER' } },
		'../../apollo/user/mutation': {
			REFRESH_SESSION: require('graphql').parse('mutation{refreshSession{accessToken}}'),
			LOGOUT_SESSION: require('graphql').parse('mutation{logoutSession}'),
		},
		'../../apollo/user/query': {},
		'../../apollo/auth-policy': { isPublicQuery: () => false },
		'../config': { getApiGraphqlUrl: () => 'http://localhost:3007/graphql' },
	}, {
		window: { location: { assign: value => {
			started = value;
			googleStarts.push(value);
			startLocations.push(dom.window.location.href);
			starterEvents.push('assign');
		} } },
		localStorage: dom.window.localStorage,
		navigator: { locks: { request: async (name, action) => {
			assert.equal(name, 'gymflow-auth-session');
			starterEvents.push('lock');
			return action();
		} } },
		fetch: async (url, options) => {
			assert.equal(url, 'http://localhost:3007/graphql');
			assert.equal(options.credentials, 'include');
			assert.match(options.body, /logoutSession/);
			starterEvents.push('logoutSession');
			return { ok: true, json: async () => ({ data: { logoutSession: true } }) };
		},
	});
	let started = '',
		submitted;
	const Page = load(
		'pages/account/join.tsx',
		{
			'next/router': { useRouter: () => router },
			'next/image': { __esModule: true, default: ({ fill, priority, ...props }) => React.createElement('img', props) },
			'next-i18next': { useTranslation: (ns) => translations[ns] },
			'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
			'../../libs/components/layout/LayoutBasic': { __esModule: true, default: (component) => component },
			'../../libs/auth': {
				beginGoogleLogin: starter.beginGoogleLogin,
				beginNaverLogin: starter.beginNaverLogin,
				completeNaverLogin: async () => { restorations.push('naver'); },
				completeGoogleLogin: async () => { restorations.push('google'); },
				logIn: async () => { passwordCalls++; },
				signUp: async () => { passwordCalls++; },
			},
			'../../libs/auth/google': {
				googleAccountRequest: async (action, input) => {
					if (action === 'complete') {
						submitted = input;
						throw { code: 'GOOGLE_PHONE_TAKEN' };
					}
					onboardingRequests.push(action);
					if (holdOnboarding) await new Promise(resolve => { releaseOnboarding = resolve; });
					return { pending: true };
				},
				googleCompletionError: (error) => error.code,
				googleCompletionRedirect: (value) => value,
			},
			'../../libs/auth/naver': {
				naverAccountRequest: async (action, input) => {
					if (action === 'complete') { submitted = input; throw { code: 'NAVER_PHONE_TAKEN' }; }
					onboardingRequests.push(action);
					if (holdOnboarding) await new Promise(resolve => { releaseOnboarding = resolve; });
					return { pending: true };
				},
				naverCompletionError: error => error.code, naverCompletionRedirect: value => value,
			},
			'../../libs/config': { REACT_APP_API_URL: 'http://localhost:3007' },
			'../../libs/auth-form': { accountAuthErrorMessage: () => 'Error', roleAuthDestination: (referrer, user) => {
				const destination = routing.roleAuthDestination(referrer, user);
				roleRoutes.push(destination);
				return destination;
			} },
			'../../apollo/store': { userVar: () => ({ _id: 'a'.repeat(24) }) },
			...Object.fromEntries(['en', 'kr', 'ru'].map(locale => [
				'../../public/locales/' + locale + '/auth-ui.json',
				JSON.parse(fs.readFileSync(path.join(__dirname, '../public/locales', locale, 'auth-ui.json'), 'utf8')),
			])),
		},
		{ window: dom.window },
	);
	const previousI18nSupport = process.env.__NEXT_I18N_SUPPORT;
	process.env.__NEXT_I18N_SUPPORT = '1';
	const NextRouter = require('next/dist/shared/lib/router/router').default;
	const publicRouter = () => ({
		isReady: nextRouter.isReady, pathname: nextRouter.pathname, query: { ...nextRouter.query },
		locale: nextRouter.locale || testLocale, asPath: nextRouter.asPath,
		replace: async (...args) => {
				if (typeof args[0] === 'string') return true; // Final normal routing is asserted below; no other pages are loaded.
			if (holdQueryCleanup && typeof args[0] === 'object' && args[0].query?.oauth === undefined) {
				await new Promise(resolve => { releaseQueryCleanup = resolve; });
			}
			return nextRouter.replace(...args);
		}, push: nextRouter.push.bind(nextRouter),
	});
	const view = () => React.createElement(React.StrictMode, null, React.createElement(Page.default));
	const render = async () => {
		flushSync(() => root.render(view()));
		await new Promise((resolve) => setTimeout(resolve, 25));
	};
	const mount = async (query = {}, locale = 'en', hydrating = false) => {
		if (naver && query.oauth) query = { ...query, provider: 'naver' };
		root?.unmount();
		if (nextRouter) dom.window.removeEventListener('popstate', nextRouter.onPopState);
		testLocale = locale;
		const route = '/account/join';
		const as = (locale === 'en' ? '' : '/' + locale) + route + (Object.keys(query).length ? '?' + new URLSearchParams(query) : '');
		dom.reconfigure({ url: 'http://localhost:3000' + as });
		dom.window.__NEXT_DATA__ = { page: route, query: hydrating ? {} : query, gssp: !hydrating, gsp: hydrating, buildId: 'isolated-google-ui' };
		dom.window.__BUILD_MANIFEST = { sortedPages: [route], [route]: [], __rewrites: { beforeFiles: [], afterFiles: [], fallback: [] } };
		nextRouter = new NextRouter(route, hydrating ? {} : query, as, {
			initialProps: { pageProps: {} }, pageLoader: {
				getPageList: async () => [route], getMiddleware: async () => [],
				loadPage: async () => { throw new Error('Shallow callback cleanup must not load a page'); },
			}, App: () => null, wrapApp: component => component, Component: Page.default,
			isFallback: false, locale, locales: ['en', 'kr', 'ru'], defaultLocale: 'en',
			subscription: async () => { router = publicRouter(); flushSync(() => root.render(view())); },
		});
		await nextRouter._initialMatchesMiddlewarePromise;
		router = publicRouter();
		root = createRoot(document.getElementById('root'));
		await render();
	};
	const navigate = query => { if (naver && query.oauth) query = { ...query, provider: 'naver' }; return nextRouter.replace({ pathname: '/account/join', query }, undefined, { shallow: true, scroll: false }); };
	const providerButton = () => document.querySelectorAll('.auth-provider')[naver ? 1 : 0];
	await mount({ referrer: '/mypage?category=myProfile' });
	let providers = [...document.querySelectorAll('.auth-provider')];
	assert.equal(providers[0].disabled, false);
	assert.equal(providers[1].disabled, false);
	assert.equal(providerButton().type, 'button');
	assert.equal(providerButton().form, null, 'Google must not belong to the password form');
	assert.equal(document.querySelectorAll('form input').length, 2);
	assert.equal(document.querySelector('.auth-provider-status'), null);
	flushSync(() => providerButton().click());
	await new Promise((resolve) => setTimeout(resolve, 10));
	assert.equal(new URL(started).pathname, '/auth/' + providerName);
	assert.equal(new URL(started).origin, 'http://localhost:3007');
	assert.equal(new URL(started).searchParams.get('referrer'), '/mypage?category=myProfile');
	assert.equal(googleStarts.length, 1);
	assert.equal(document.querySelector('.auth-mode-switch button').getAttribute('aria-pressed'), 'true');
	flushSync(() => document.querySelectorAll('.auth-mode-switch button')[1].click());
	assert.equal(document.querySelectorAll('form input').length, 4);
	flushSync(() => providerButton().click());
	await new Promise(resolve => setTimeout(resolve, 10));
	assert.equal(googleStarts.length, 2);
	assert.equal(document.querySelectorAll('.auth-mode-switch button')[1].getAttribute('aria-pressed'), 'true');
	assert.equal(new URL(googleStarts[1]).pathname, '/auth/' + providerName);
	assert.equal(formSubmits, 0, 'Google clicks must never dispatch password form submit');
	assert.equal(passwordCalls, 0, 'Google clicks must never call password login/signup');
	assert.deepEqual(starterEvents, ['lock', 'logoutSession', 'clearStore', 'assign', 'lock', 'logoutSession', 'clearStore', 'assign']);
	pass('rendered Google clicks from both tabs reach real starter/location.assign without submitting password forms');
	pass('approved login fields remain; Google starts OAuth and both providers are active');
	const requestsBeforeCallback = onboardingRequests.length;
	await mount({ oauth: 'onboarding', referrer: '/' }, 'en', true);
	assert.equal(nextRouter.isReady, false);
	assert.equal(onboardingRequests.length, requestsBeforeCallback);
	await navigate({ oauth: 'onboarding', referrer: '/' });
	await render();
	assert.equal(nextRouter.query.oauth, undefined, 'Next router must consume the callback query');
	assert.equal(nextRouter.query.provider, undefined, 'Provider marker must also be consumed');
	assert.equal(new URL(dom.window.location.href).searchParams.has('oauth'), false, 'browser history must be cleaned');
	assert.equal(nextRouter.query.referrer, '/');
	assert.equal(onboardingRequests.length, requestsBeforeCallback + 1, 'Strict Mode must validate a callback only once');
	assert.equal(document.getElementById('auth-title').textContent, 'Complete your GymFlow profile');
	assert.equal(document.querySelector('.auth-form-heading p').textContent, 'Choose your nickname and add your phone number to finish setting up your account.');
	assert.equal(document.querySelector('.auth-submit').textContent, 'Complete Sign Up');
	assert.equal(document.querySelectorAll('form input').length, 2);
	assert.ok(document.getElementById('auth-phone'));
	assert.equal(document.querySelector('input[type=password]'), null);
	flushSync(() =>
		document.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })),
	);
	await new Promise((resolve) => setTimeout(resolve, 10));
	assert.deepEqual(Object.keys(submitted).sort(), ['memberNick', 'memberPhone']);
	assert.match(document.getElementById('auth-error').textContent, /phone number is already used/);
	providers = [...document.querySelectorAll('.auth-provider')];
	assert.equal(providers[1].disabled, false);
	pass('Google completion reuses the form with nickname/phone only and localized collision recovery');
	const requestsBeforeLeavingCompletion = onboardingRequests.length;
	flushSync(() => document.querySelector('.auth-mode-switch button').click());
	await navigate({ referrer: '/', unrelated: 'preserved' });
	await render();
	assert.equal(document.querySelector('.auth-mode-switch button').getAttribute('aria-pressed'), 'true');
	assert.equal(onboardingRequests.length, requestsBeforeLeavingCompletion);
	assert.equal(document.getElementById('auth-title').textContent, namespaces.common.Auth['Welcome back']);
	// Reintroduce a stale callback through the actual Next router, not a no-op query mock.
	await navigate({ oauth: 'onboarding', referrer: '/', unrelated: 'preserved' });
	await render();
	assert.equal(nextRouter.query.oauth, undefined);
	assert.equal(nextRouter.query.unrelated, 'preserved');
	assert.equal(onboardingRequests.length, requestsBeforeLeavingCompletion);
	const startsBeforeLoginClick = googleStarts.length;
	flushSync(() => providerButton().click());
	await new Promise(resolve => setTimeout(resolve, 10));
	assert.equal(googleStarts.length, startsBeforeLoginClick + 1);
	assert.equal(new URL(startLocations.at(-1)).searchParams.has('oauth'), false);
	assert.equal(document.querySelector('.auth-mode-switch button').getAttribute('aria-pressed'), 'true');
	assert.equal(document.querySelectorAll('.auth-provider')[1].disabled, false);
	pass('real Next router consumes callback/history once and clears reintroduced stale queries before Google restart');
	const requestsBeforeRefresh = onboardingRequests.length;
	await mount({ ...nextRouter.query });
	assert.equal(document.querySelector('input[type=password]') !== null, true);
	assert.equal(onboardingRequests.length, requestsBeforeRefresh);
	pass('remounting the cleaned URL cannot replay onboarding');
	holdOnboarding = true;
	await mount({ oauth: 'onboarding', referrer: '/' });
	assert.equal(document.querySelector('.auth-provider').disabled, false, 'Google can restart a pending stale callback');
	holdQueryCleanup = true;
	await navigate({ oauth: 'onboarding', referrer: '/' });
	assert.equal(new URL(dom.window.location.href).searchParams.get('oauth'), 'onboarding');
	const startsBeforeStaleClick = googleStarts.length;
	flushSync(() => providerButton().click());
	await new Promise(resolve => setTimeout(resolve, 10));
	assert.equal(googleStarts.length, startsBeforeStaleClick, 'fresh OAuth must await actual URL cleanup');
	holdQueryCleanup = false;
	releaseQueryCleanup();
	await new Promise(resolve => setTimeout(resolve, 25));
	assert.equal(googleStarts.length, startsBeforeStaleClick + 1);
	assert.equal(new URL(startLocations.at(-1)).searchParams.has('oauth'), false);
	releaseOnboarding();
	holdOnboarding = false;
	await render();
	assert.equal(document.querySelector('input[type=password]') !== null, true, 'late onboarding response must not replace normal login');
	pass('fresh Google attempt awaits query cleanup and ignores a late onboarding response');
	for (const locale of ['en', 'kr', 'ru']) {
		const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/locales', locale, 'auth-ui.json'), 'utf8'));
		assert.deepEqual(Object.keys(data).sort(), Object.keys(namespaces['auth-ui']).sort());
		for (const value of Object.values(data)) assert.ok(value && !/\ufffd|\?{2,}/.test(value));
		await mount({ oauth: 'onboarding', referrer: '/' }, locale);
		assert.equal(document.getElementById('auth-title').textContent, data['Complete title']);
		assert.equal(document.querySelector('.auth-form-heading p').textContent, data['Complete intro']);
		assert.equal(document.querySelector('.auth-submit').textContent, data['Complete action']);
		assert.equal(document.querySelector('.auth-provider-status'), null);
		providers = [...document.querySelectorAll('.auth-provider')];
		assert.equal(providers[0].disabled, false);
		assert.equal(providers[1].disabled, false);
	}
	if (naver) {
		for (const referrer of ['/', '/mypage?category=myProfile', '//external.invalid']) {
			const previous = restorations.length;
			await mount({ oauth: 'success', referrer });
			assert.equal(restorations.length, previous + 1, 'callback restores exactly once');
			assert.equal(restorations.at(-1), 'naver');
			assert.equal(roleRoutes.at(-1), referrer.startsWith('//') ? '/' : referrer);
			assert.equal(nextRouter.query.oauth, undefined);
			assert.equal(nextRouter.query.provider, undefined);
		}
		await mount({ oauth: 'error', referrer: '/' });
		assert.equal(document.querySelector('[role=alert]').textContent, namespaces['auth-ui'].NAVER_FAILED);
		assert.equal(document.querySelector('input[type=password]') !== null, true);
		assert.equal(providerButton().disabled, false);
		assert.equal(new URL(dom.window.location.href).searchParams.has('provider'), false);
		pass('Naver success restores once through existing routing; cancellation consumes markers and permits retry');
	}
	root.unmount();
	dom.window.removeEventListener('popstate', nextRouter.onPopState);
	dom.window.close();
	if (previousI18nSupport === undefined) delete process.env.__NEXT_I18N_SUPPORT;
	else process.env.__NEXT_I18N_SUPPORT = previousI18nSupport;
	pass('EN/KR/RU completion copy renders despite stale namespace; both providers active');
}
(async () => {
	if (!process.argv.includes('--copy')) await contracts();
	await ui();
	console.log(checks + ' ' + providerName + ' frontend groups passed.');
})().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
