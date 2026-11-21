// Focused provider UI/restoration checks. No Google or application database requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
let checks = 0;
function pass(name) {
	console.log('PASS ' + name);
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
	const api = load(
		'libs/auth/google.ts',
		{ '../config': { REACT_APP_API_URL: 'http://localhost:3007' } },
		{
			fetch: async (...args) => {
				requests.push(args);
				return { ok: response.ok, json: async () => response.value };
			},
		},
	);
	await api.googleAccountRequest('onboarding');
	await api.googleAccountRequest('complete', { memberNick: 'sample', memberPhone: '+82 10-0000-0000' });
	assert.equal(requests[0][1].method, 'GET');
	assert.equal(requests[1][1].method, 'POST');
	assert.equal(requests[1][1].credentials, 'include');
	assert.equal(requests[1][1].headers['Apollo-Require-Preflight'], 'true');
	assert.deepEqual(JSON.parse(requests[1][1].body), { memberNick: 'sample', memberPhone: '+82 10-0000-0000' });
	for (const code of ['GOOGLE_NICK_TAKEN', 'GOOGLE_PHONE_TAKEN', 'GOOGLE_EXPIRED', 'private-provider-detail']) {
		response = { ok: false, value: { code } };
		await assert.rejects(
			api.googleAccountRequest('complete'),
			(error) => api.googleCompletionError(error) === (code.startsWith('GOOGLE_') ? code : 'GOOGLE_FAILED'),
		);
	}
	for (const invalid of [
		'https://external.invalid/account/join?oauth=success',
		'http://localhost:3000/other?oauth=success',
		'http://localhost:3000/account/join?oauth=error',
	])
		assert.throws(() => api.googleCompletionRedirect(invalid, 'http://localhost:3000'));
	assert.equal(
		api.googleCompletionRedirect('http://localhost:3000/kr/account/join?oauth=success', 'http://localhost:3000'),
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
	const leaving = auth.beginGoogleLogin('http://localhost:3007/auth/google');
	await Promise.resolve();
	assert.equal(logoutDone, false);
	releaseLogout();
	await leaving;
	assert.equal(storage.has('gymflow.logoutPending'), false);
	assert.equal(JSON.parse(storage.get('gymflow.auth')).action, 'logout');
	const returnedAuth = loadAuth(); // Full callback navigation starts a fresh module, as in the browser.
	await Promise.all([returnedAuth.completeGoogleLogin(), returnedAuth.completeGoogleLogin()]);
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
	});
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
	let router = { isReady: true, locale: 'en', query: { referrer: '/mypage?category=myProfile' }, replace: async () => true, push: async () => true };
	const googleStarts = [], onboardingRequests = [];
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
				beginGoogleLogin: async (value) => {
					started = value;
					googleStarts.push(value);
				},
				completeGoogleLogin: async () => {},
				logIn: async () => {},
				signUp: async () => {},
			},
			'../../libs/auth/google': {
				googleAccountRequest: async (action, input) => {
					if (action === 'complete') {
						submitted = input;
						throw { code: 'GOOGLE_PHONE_TAKEN' };
					}
					onboardingRequests.push(action);
					return { pending: true };
				},
				googleCompletionError: (error) => error.code,
				googleCompletionRedirect: (value) => value,
			},
			'../../libs/config': { REACT_APP_API_URL: 'http://localhost:3007' },
			'../../libs/auth-form': { accountAuthErrorMessage: () => 'Error', roleAuthDestination: () => '/' },
			'../../apollo/store': { userVar: () => ({ _id: 'a'.repeat(24) }) },
			...Object.fromEntries(['en', 'kr', 'ru'].map(locale => [
				'../../public/locales/' + locale + '/auth-ui.json',
				JSON.parse(fs.readFileSync(path.join(__dirname, '../public/locales', locale, 'auth-ui.json'), 'utf8')),
			])),
		},
		{ window: dom.window },
	);
	let root = createRoot(document.getElementById('root'));
	const render = async () => {
		flushSync(() => root.render(React.createElement(Page.default)));
		await new Promise((resolve) => setTimeout(resolve, 25));
	};
	await render();
	let providers = [...document.querySelectorAll('.auth-provider')];
	assert.equal(providers[0].disabled, false);
	assert.equal(providers[1].disabled, true);
	assert.equal(document.querySelectorAll('form input').length, 2);
	assert.equal(document.querySelector('.auth-provider-status').textContent, 'Naver sign-in — coming soon.');
	flushSync(() => providers[0].click());
	await new Promise((resolve) => setTimeout(resolve, 10));
	assert.equal(new URL(started).pathname, '/auth/google');
	assert.equal(new URL(started).searchParams.get('referrer'), '/mypage?category=myProfile');
	assert.equal(googleStarts.length, 1);
	assert.equal(document.querySelector('.auth-mode-switch button').getAttribute('aria-pressed'), 'true');
	flushSync(() => document.querySelectorAll('.auth-mode-switch button')[1].click());
	assert.equal(document.querySelectorAll('form input').length, 4);
	flushSync(() => document.querySelector('.auth-provider').click());
	await new Promise(resolve => setTimeout(resolve, 10));
	assert.equal(googleStarts.length, 2);
	assert.equal(document.querySelectorAll('.auth-mode-switch button')[1].getAttribute('aria-pressed'), 'true');
	assert.equal(new URL(googleStarts[1]).pathname, '/auth/google');
	pass('Google starts the same backend OAuth flow from both Log In and Sign Up without switching tabs');
	pass('approved login fields remain; Google starts OAuth and only Naver is coming soon');
	root.unmount();
	router.query = { oauth: 'onboarding' };
	root = createRoot(document.getElementById('root'));
	await render();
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
	assert.equal(providers[1].disabled, true);
	pass('Google completion reuses the form with nickname/phone only and localized collision recovery');
	const requestsBeforeLeavingCompletion = onboardingRequests.length;
	flushSync(() => document.querySelector('.auth-mode-switch button').click());
	// Next can publish a new router context before its shallow callback-query removal settles.
	router = { ...router };
	await render();
	assert.equal(document.querySelector('.auth-mode-switch button').getAttribute('aria-pressed'), 'true');
	assert.equal(onboardingRequests.length, requestsBeforeLeavingCompletion);
	assert.equal(document.getElementById('auth-title').textContent, namespaces.common.Auth['Welcome back']);
	const startsBeforeLoginClick = googleStarts.length;
	flushSync(() => document.querySelector('.auth-provider').click());
	await new Promise(resolve => setTimeout(resolve, 10));
	assert.equal(googleStarts.length, startsBeforeLoginClick + 1);
	assert.equal(document.querySelector('.auth-mode-switch button').getAttribute('aria-pressed'), 'true');
	assert.equal(document.querySelectorAll('.auth-provider')[1].disabled, true);
	pass('returning from Google completion to Log In cannot replay the callback or swallow a Google click');
	root.unmount();
	for (const locale of ['en', 'kr', 'ru']) {
		const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/locales', locale, 'auth-ui.json'), 'utf8'));
		assert.deepEqual(Object.keys(data).sort(), Object.keys(namespaces['auth-ui']).sort());
		for (const value of Object.values(data)) assert.ok(value && !/\ufffd|\?{2,}/.test(value));
		router.locale = locale;
		root = createRoot(document.getElementById('root'));
		await render();
		assert.equal(document.getElementById('auth-title').textContent, data['Complete title']);
		assert.equal(document.querySelector('.auth-form-heading p').textContent, data['Complete intro']);
		assert.equal(document.querySelector('.auth-submit').textContent, data['Complete action']);
		assert.equal(document.querySelector('.auth-provider-status').textContent, data['Provider status']);
		providers = [...document.querySelectorAll('.auth-provider')];
		assert.equal(providers[0].disabled, false);
		assert.equal(providers[1].disabled, true);
		root.unmount();
	}
	dom.window.close();
	pass('EN/KR/RU completion copy renders despite stale namespace; Google active and Naver disabled');
}
(async () => {
	if (!process.argv.includes('--copy')) await contracts();
	await ui();
	console.log(checks + ' Google frontend groups passed.');
})().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
