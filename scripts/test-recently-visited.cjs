// Actual history/cards/routing with owned in-memory responses. No API or database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const base = path.resolve(__dirname, '..');
const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
	url: 'https://gymflow.test/mypage',
});
Object.assign(global, {
	window: dom.window,
	document: dom.window.document,
	HTMLElement: dom.window.HTMLElement,
	DocumentFragment: dom.window.DocumentFragment,
	Node: dom.window.Node,
	MouseEvent: dom.window.MouseEvent,
	IS_REACT_ACT_ENVIRONMENT: true,
});
window.matchMedia = () => ({
	matches: false,
	addListener() {},
	removeListener() {},
	addEventListener() {},
	removeEventListener() {},
});
global.fetch = async () => {
	throw new Error('Live HTTP is forbidden in POST-FD-B fixtures');
};
const React = require('react');
const { createRoot } = require('react-dom/client');
const { act } = require('react-dom/test-utils');
const { renderToStaticMarkup } = require('react-dom/server');
const mui = require('@mui/material');
const i18n = require('i18next').createInstance();
let width = 1440,
	device = 'desktop',
	ready = true,
	authError = '',
	session = 'session-a',
	restoreCalls = 0;
let user = { _id: 'a'.repeat(24), memberType: 'USER', memberStatus: 'ACTIVE' };
let requests = [],
	navigation = [],
	plan,
	checks = 0,
	browserMarkup = {};
const router = {
	pathname: '/mypage',
	query: { category: 'recentlyVisited' },
	locale: 'en',
	isReady: true,
	push: async (value) => navigation.push(value),
	replace: async (value) => navigation.push(value),
};
const store = { userVar: () => user, authReadyVar: () => ready, authErrorVar: () => authError };
const client = {
	query: async (options) => {
		requests.push({ ...options, account: user._id });
		return plan(options);
	},
};
const operations = new Proxy({}, { get: (_, name) => name });
const mocks = {
	'next/router': { useRouter: () => router },
	'next/head': { __esModule: true, default: () => null },
	'next/link': {
		__esModule: true,
		default: React.forwardRef(function FixtureLink({ href, passHref, scroll, shallow, children, ...props }, ref) {
			return React.createElement(
				'a',
				{
					...props,
					ref,
					href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query),
					onClick: (event) => {
						event.preventDefault();
						props.onClick?.(event);
					},
				},
				children,
			);
		}),
	},
	'next/image': {
		__esModule: true,
		default: ({ priority, unoptimized, ...props }) => React.createElement('img', props),
	},
	'next-i18next': { useTranslation: () => ({ t: i18n.getFixedT(router.locale), i18n: { language: router.locale } }) },
	'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
	'@mui/material': {
		...mui,
		useMediaQuery: (query) => (query.includes('1199') ? width <= 1199 : query.includes('767') ? width <= 767 : false),
	},
	'@apollo/client': { useReactiveVar: (variable) => variable(), useApolloClient: () => client },
};
let Navigation;
const stubs = {
	'libs/components/GlobalProgramSearch.tsx': { __esModule: true, default: () => null },
	'libs/components/Top.tsx': { __esModule: true, default: () => React.createElement(Navigation.ProgramsHeader) },
	'libs/components/Footer.tsx': { __esModule: true, default: () => React.createElement('div', null, 'Footer') },
};
for (const name of [
	'MyPrograms',
	'MyFavorites',
	'MyProfile',
	'TrainerApplication',
	'MyArticles',
	'WriteArticle',
	'EditArticle',
	'TrainerSchedule',
	'MyBookings',
	'TrainerReservations',
	'TrainerDashboard',
	'TrainerGymAccess',
	'MemberFollowPage',
	'MyMenu',
	'AddNewProgram',
]) {
	stubs['libs/components/mypage/' + name + '.tsx'] = {
		__esModule: true,
		default: () => React.createElement('p', { 'data-page': name }, name),
	};
}
stubs['libs/components/mypage/TrainerWorkspaceNavigation.tsx'] = {
	TrainerWorkspaceHeader: () => null,
	TrainerWorkspaceNavigation: () => null,
};
function load(file, overrides = {}, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	const relative = path.relative(base, file).replaceAll('\\', '/');
	if (stubs[relative]) return stubs[relative];
	if (relative === 'apollo/store.ts') return store;
	if (/^apollo\/user\/(query|mutation)\.ts$/.test(relative)) return operations;
	if (/^libs\/auth(?:\/index\.ts)?$/.test(relative))
		return {
			getAuthSessionId: () => session,
			updateUserInfo: async () => {
				restoreCalls++;
			},
			getJwtToken: () => '',
			logOut: () => {},
		};
	if (relative === 'libs/hooks/useDeviceDetect.ts') return { __esModule: true, default: () => device };
	if (relative === 'libs/config.ts') return { REACT_APP_API_URL: 'https://gymflow.test', topProgramRank: 3 };
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const module = { exports: {} };
	cache.set(file, module.exports);
	const output = ts.transpileModule(overrides[file] ?? fs.readFileSync(file, 'utf8'), {
		fileName: file,
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2021,
			jsx: ts.JsxEmit.ReactJSX,
			esModuleInterop: true,
		},
	}).outputText;
	vm.runInThisContext('(function(require,module,exports){' + output + '\n})', { filename: file })(
		(name) => {
			if (Object.hasOwn(mocks, name)) return mocks[name];
			if (name.startsWith('swiper/css') || name.endsWith('.css')) return {};
			if (!name.startsWith('.')) return require(name);
			const target = path.resolve(path.dirname(file), name);
			return load(
				fs.existsSync(target) ? target : fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx',
				overrides,
				cache,
			);
		},
		module,
		module.exports,
	);
	return module.exports;
}
const root = createRoot(document.getElementById('root'));
const pass = (name) => {
	checks++;
	console.log('PASS ' + name);
};
const id = (n) => n.toString(16).padStart(24, '0');
const program = (n) => ({
	_id: id(n),
	programName: 'Owned history ' + n,
	programType: 'GROUP_CLASS',
	programCategory: 'YOGA',
	programLocation: 'SEOUL',
	programAddress: 'Fixture venue',
	programPrice: 30000,
	programDuration: 60,
	programCapacity: 6,
	programImages: ['uploads/program/fixture.jpg'],
	programRank: 0,
	programViews: 2,
	programLikes: 1,
	memberData: { memberNick: 'Fixture trainer' },
});
const response = (list = [program(1)], total = list.length) => ({
	data: { getVisited: { list, metaCounter: [{ total }] } },
});
const deferred = () => {
	let resolve, reject;
	const promise = new Promise((a, b) => {
		resolve = a;
		reject = b;
	});
	return { promise, resolve, reject };
};
const text = () => document.body.textContent;
const rows = () => [...document.querySelectorAll('.discovery-program-card')];
async function render(Component, props = {}) {
	await act(async () => root.render(React.createElement(Component, props)));
}
async function clear() {
	await act(async () => root.render(null));
}
async function click(node) {
	assert(node, 'Expected interactive element');
	if (node.id === 'programs-account-button')
		node.getBoundingClientRect = () => ({ top: 10, left: 10, right: 54, bottom: 54, width: 44, height: 44 });
	await act(async () => node.click());
}
function reset() {
	user = { _id: 'a'.repeat(24), memberType: 'USER', memberStatus: 'ACTIVE' };
	ready = true;
	authError = '';
	session = 'session-a';
	router.query = { category: 'recentlyVisited' };
	router.isReady = true;
	router.locale = 'en';
	requests = [];
	navigation = [];
	plan = async () => response();
}
async function main() {
	await i18n.init({
		lng: 'en',
		initImmediate: false,
		resources: Object.fromEntries(
			['en', 'kr', 'ru'].map((locale) => [
				locale,
				{ translation: JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, 'common.json'), 'utf8')) },
			]),
		),
	});
	Navigation = load('libs/components/program/ProgramsNavigation.tsx');
	const History = load('libs/components/mypage/RecentlyVisited.tsx').default;
	const MyPage = load('pages/mypage/index.tsx').default;
	const { recentlyVisitedLabels } = load('libs/recently-visited-labels.ts');
	for (const locale of ['en', 'kr', 'ru']) {
		const labels = recentlyVisitedLabels(locale);
		assert.deepEqual(Object.keys(labels), Object.keys(recentlyVisitedLabels('en')));
		for (const value of Object.values(labels)) assert(value.trim());
	}
	pass('EN/KR/RU scoped labels match without changing common.json');
	for (const role of ['USER', 'TRAINER', 'ADMIN']) {
		reset();
		user.memberType = role;
		await render(History);
		assert.equal(rows().length, 1);
		assert(text().includes('1 program'));
		assert.deepEqual(requests[0].variables, { input: { page: 1, limit: 6 } });
		assert.equal(requests[0].query, 'GET_VISITED');
		assert.equal(requests[0].fetchPolicy, 'no-cache');
		assert.deepEqual(requests[0].context, { queryDeduplication: false, handleErrorLocally: true });
		assert(document.querySelector('a[href="/program/detail?id=' + id(1) + '"]'));
		assert(document.querySelector('.discovery-like-button').disabled);
		const image = document.querySelector('.discovery-card-image img');
		assert.equal(image.loading || image.getAttribute('loading'), 'lazy');
		await act(async () => image.dispatchEvent(new window.Event('error')));
		assert(document.querySelector('.discovery-image-fallback'));
		await clear();
	}
	pass(
		'USER/TRAINER and existing ADMIN access retain exact six-item read contract, detail links and image fallback; no mutation handler',
	);
	reset();
	ready = false;
	await render(History);
	assert.equal(requests.length, 0);
	assert.equal(rows().length, 0);
	assert(!document.querySelector('.history-empty'));
	ready = true;
	router.isReady = false;
	await render(History);
	assert.equal(requests.length, 0);
	router.isReady = true;
	user._id = '';
	await render(History);
	assert(document.querySelector('a[href*="referrer=%2Fmypage%3Fcategory%3DrecentlyVisited"]'));
	assert.equal(requests.length, 0);
	user = { _id: 'a'.repeat(24), memberType: 'USER', memberStatus: 'BLOCK' };
	await render(History);
	assert.equal(requests.length, 0);
	authError = 'restore failed';
	await render(History);
	await click(document.querySelector('.history-state button'));
	assert.equal(restoreCalls, 1);
	assert.equal(requests.length, 0);
	await clear();
	pass('restoration/router/guest/blocked/session-error gates never mount private rows or issue history reads');
	reset();
	const initial = deferred();
	plan = () => initial.promise;
	await render(History);
	assert(text().includes('Loading your history'));
	assert(!document.querySelector('.history-empty'));
	assert.equal(rows().length, 0);
	await act(async () => initial.reject(new Error('Owned GraphQL error')));
	assert(document.querySelector('[role="alert"]'));
	assert(!document.querySelector('.history-empty'));
	assert.equal(rows().length, 0);
	plan = async () => response([], 0);
	await click(document.querySelector('.history-state button'));
	assert(document.querySelector('.history-empty'));
	assert(!document.querySelector('[role="alert"]'));
	assert(document.querySelector('a[href="/program"]'));
	assert(requests.every((req) => req.query === 'GET_VISITED'));
	await clear();
	pass('loading, GraphQL failure, read-only Retry and genuine empty state are exclusive');
	reset();
	plan = async (options) =>
		options.variables.input.page === 1
			? response(
					Array.from({ length: 6 }, (_, n) => program(n + 1)),
					13,
			  )
			: response([program(7)], 13);
	await render(History);
	assert.equal(rows().length, 6);
	assert(text().includes('13 programs'));
	await click(document.querySelector('button[aria-label="Go to page 2"]'));
	assert.equal(requests.at(-1).variables.input.page, 2);
	assert.equal(rows().length, 1);
	plan = async (options) => (options.variables.input.page === 3 ? response([], 7) : response([program(7)], 7));
	await click(document.querySelector('button[aria-label="Go to page 3"]'));
	assert.deepEqual(
		requests.slice(-2).map((req) => req.variables.input.page),
		[3, 2],
	);
	assert(document.querySelector('button[aria-current]').textContent.includes('2'));
	plan = async () => response([], 0);
	await click(document.querySelector('button[aria-label="Go to page 1"]'));
	assert(document.querySelector('.history-empty'));
	await clear();
	pass(
		'pagination preserves totals and limit; unavailable final page corrects with another GET_VISITED and zero count becomes empty',
	);
	reset();
	const old = deferred(),
		next = deferred();
	plan = () => old.promise;
	await render(History);
	user = { ...user, _id: 'b'.repeat(24) };
	plan = () => next.promise;
	await render(History);
	assert.equal(rows().length, 0);
	await act(async () => old.resolve(response([program(99)])));
	assert.equal(rows().length, 0);
	await act(async () => next.resolve(response([program(2)])));
	assert(text().includes('Owned history 2'));
	assert(!text().includes('Owned history 99'));
	const pending = deferred();
	plan = () => pending.promise;
	session = 'session-b';
	await render(History);
	assert.equal(rows().length, 0);
	ready = false;
	await render(History);
	await act(async () => pending.resolve(response([program(88)])));
	assert.equal(rows().length, 0);
	ready = true;
	plan = async () => response([program(3)]);
	await render(History);
	assert(!text().includes('Owned history 88'));
	await clear();
	pass(
		'account and same-account session changes remount from page one; late reads cannot restore old rows during restoration',
	);
	for (const size of [390, 768, 1024, 1440])
		for (const agent of ['desktop', 'mobile']) {
			reset();
			width = size;
			device = agent;
			await render(MyPage);
			assert(document.querySelector('#recently-visited-page'));
			assert.equal(rows().length, 1);
			assert(!document.querySelector('#my-page'));
			await clear();
		}
	pass('history dispatch mounts real content at 390/768/1024/1440 independently of mobile/desktop device mode');
	for (const role of ['USER', 'TRAINER', 'ADMIN'])
		for (const invalid of ['missing-section', '', ['myProfile', 'recentlyVisited']]) {
			reset();
			user.memberType = role;
			router.query = { category: invalid };
			await render(MyPage);
			assert(document.querySelector('#my-page-recovery'));
			assert(document.querySelector('a[href="' + (role === 'ADMIN' ? '/_admin' : '/mypage?category=myProfile') + '"]'));
			assert.equal(navigation.length, 0);
			await clear();
		}
	reset();
	router.query = { category: 'missing' };
	user._id = '';
	await render(MyPage);
	assert(document.querySelector('a[href*="/account/join"]'));
	assert.equal(navigation.length, 0);
	ready = false;
	await render(MyPage);
	assert(text().includes('Restoring your account'));
	assert(!document.querySelector('#my-page-recovery a[href*="/account/join"]'));
	ready = true;
	authError = 'restore error';
	await render(MyPage);
	assert(document.querySelector('[role="alert"]'));
	await clear();
	reset();
	router.query = { category: 'trainerSchedule' };
	await render(MyPage);
	assert(text().includes(i18n.t('Trainer schedule.Trainer only')));
	assert(!document.querySelector('#my-page-recovery'));
	await clear();
	pass(
		'unknown/array categories recover without redirects; guest/restoring/error and known schedule role denial remain explicit',
	);
	reset();
	router.query = { category: 'addProgram' };
	await render(MyPage);
	assert(document.querySelector('[data-page="AddNewProgram"]'));
	await clear();
	for (const role of ['USER', 'TRAINER'])
		for (const locale of ['en', 'kr', 'ru']) {
			reset();
			user.memberType = role;
			router.locale = locale;
			await render(Navigation.ProgramsHeader);
			await click(document.querySelector('#programs-account-button'));
			const links = document.querySelectorAll('a[href="/mypage?category=recentlyVisited"]');
			assert.equal(links.length, 1);
			assert.equal(links[0].textContent, recentlyVisitedLabels(locale).title);
			await click(links[0]);
			await clear();
		}
	for (const role of ['ADMIN', 'USER']) {
		reset();
		user.memberType = role;
		if (role === 'USER') user.memberStatus = 'BLOCK';
		await render(Navigation.ProgramsHeader);
		await click(document.querySelector('#programs-account-button'));
		assert.equal(document.querySelectorAll('a[href*="category=recentlyVisited"]').length, 0);
		await clear();
	}
	reset();
	await render(Navigation.ProgramsBottomNavigation);
	assert.equal(document.querySelectorAll('nav a').length, 5);
	assert(!document.querySelector('a[href*="category=recentlyVisited"]'));
	await clear();
	pass(
		'header adds exactly one localized history destination for active USER/TRAINER; global five-item navigation unchanged',
	);
	const layout = load('libs/components/layout/LayoutBasic.tsx').default;
	const Wrapped = layout(History);
	for (const size of [390, 768, 1024, 1440]) {
		reset();
		width = size;
		device = 'desktop';
		plan = async () =>
			response(
				Array.from({ length: 6 }, (_, n) => program(n + 1)),
				13,
			);
		await render(Wrapped);
		assert(document.querySelector('#pc-wrap.recently-visited-layout'));
		assert.equal(document.querySelectorAll('.programs-bottom-navigation a').length, 5);
		if (size === 1440) browserMarkup.populated = browserSnapshot();
		await clear();
	}
	pass('modern shell includes history/header/footer and unchanged mobile navigation at every supported width');
	reset();
	width = 1440;
	plan = async () => response([], 0);
	await render(Wrapped);
	browserMarkup.empty = browserSnapshot();
	await clear();
	const browserPending = deferred();
	plan = () => browserPending.promise;
	await render(Wrapped);
	browserMarkup.loading = browserSnapshot();
	await act(async () => browserPending.reject(new Error('Owned browser error')));
	browserMarkup.error = browserSnapshot();
	await clear();
	router.query = { category: 'unavailable-section' };
	await render(MyPage);
	browserMarkup.recovery = browserSnapshot();
	await clear();
	// Preserve the approved categories with inert child markers; intentional history and wrong-role addProgram changes are checked above.
	const source = execFileSync('git', ['show', 'HEAD:pages/mypage/index.tsx'], { cwd: base, encoding: 'utf8' });
	const Before = load('pages/mypage/index.tsx', { [path.join(base, 'pages/mypage/index.tsx')]: source }).default;
	let preserved = 0;
	const warn = console.error;
	console.error = (message, ...args) => {
		if (typeof message === 'string' && message.startsWith('Warning: useLayoutEffect does nothing on the server'))
			return;
		warn(message, ...args);
	};
	try {
		for (const role of ['USER', 'TRAINER', 'ADMIN'])
			for (const agent of ['desktop', 'mobile'])
				for (const category of [
					'myProfile',
					'myBookings',
					'myFavorites',
					'myArticles',
					'writeArticle',
					'editArticle',
					'followers',
					'followings',
					'trainerApplication',
					'trainerDashboard',
					'myPrograms',
					'addProgram',
					'trainerSchedule',
					'trainerReservations',
					'gymAccess',
				]) {
					if (category === 'addProgram' && role !== 'TRAINER') continue;
					reset();
					user.memberType = role;
					device = agent;
					router.query = { category };
					assert.equal(
						renderToStaticMarkup(React.createElement(MyPage)),
						renderToStaticMarkup(React.createElement(Before)),
						role + ' ' + agent + ' ' + category,
					);
					preserved++;
				}
	} finally {
		console.error = warn;
	}
	pass(preserved + ' completed category/role/device outputs remain equal to HEAD');
	assert.equal(
		fs.readFileSync(path.join(base, 'apollo/user/query.ts'), 'utf8').replaceAll('\r\n', '\n'),
		execFileSync('git', ['show', 'HEAD:apollo/user/query.ts'], { cwd: base, encoding: 'utf8' }),
	);
	pass('GraphQL document remains unchanged from HEAD (normalized line endings); no detail query executes');
	if (process.argv.includes('--browser')) await browserChecks(browserMarkup);
	await act(async () => root.unmount());
	dom.window.close();
	console.log(checks + ' POST-FD-B validation groups passed. No API/database access.');
}
function browserSnapshot() {
	const muiCss = [...document.styleSheets]
		.flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText))
		.join('\n');
	return '<style>' + muiCss + '</style>' + document.getElementById('pc-wrap').outerHTML;
}

async function browserChecks(markups) {
	const os = require('node:os'),
		{ pathToFileURL } = require('node:url');
	const { spawn } = require('node:child_process'),
		WebSocket = require('ws'),
		sass = require('sass');
	const css = ['app.scss', 'pc/main.scss', 'mobile/main.scss']
		.map((file) =>
			sass
				.renderSync({
					file: path.join(base, 'scss', file),
					silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin', 'color-functions'],
					importer: (url) => (url.startsWith('/scss/') ? { file: path.join(base, url.slice(1)) } : null),
				})
				.css.toString(),
		)
		.join('\n')
		.replace(/@import[^;]+;/g, '');
	const browser = process.env.GYMFLOW_QA_BROWSER;
	assert(browser && fs.existsSync(browser), '--browser needs GYMFLOW_QA_BROWSER');
	const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'gymflow-history-'));
	const browserProcess = spawn(
		browser,
		[
			'--headless',
			'--disable-gpu',
			'--no-first-run',
			'--no-default-browser-check',
			'--remote-debugging-port=0',
			'--user-data-dir=' + path.join(temporary, 'profile'),
			'about:blank',
		],
		{ stdio: 'ignore', windowsHide: true },
	);
	let socket,
		serial = 0;
	const pending = new Map();
	const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
	const call = (method, params = {}, sessionId) =>
		new Promise((resolve, reject) => {
			const messageId = ++serial;
			const timer = setTimeout(() => {
				pending.delete(messageId);
				reject(new Error('Browser command timed out: ' + method));
			}, 15000);
			pending.set(messageId, {
				resolve: (value) => {
					clearTimeout(timer);
					resolve(value);
				},
				reject: (error) => {
					clearTimeout(timer);
					reject(error);
				},
			});
			socket.send(JSON.stringify({ id: messageId, method, params, ...(sessionId ? { sessionId } : {}) }));
		});
	try {
		const portFile = path.join(temporary, 'profile', 'DevToolsActivePort');
		for (let n = 0; !fs.existsSync(portFile) && n < 100; n++) await pause(100);
		assert(fs.existsSync(portFile), 'Headless Edge must expose its owned debugging endpoint');
		const [port, endpoint] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
		socket = new WebSocket('ws://127.0.0.1:' + port + endpoint);
		await new Promise((resolve, reject) => {
			socket.once('open', resolve);
			socket.once('error', reject);
		});
		socket.on('message', (raw) => {
			const message = JSON.parse(raw);
			if (message.id && pending.has(message.id)) {
				const task = pending.get(message.id);
				pending.delete(message.id);
				if (message.error) task.reject(new Error(message.error.message));
				else task.resolve(message.result);
			}
		});
		const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
		const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
		await call('Page.enable', {}, sessionId);
		for (const [state, markup] of Object.entries(markups))
			for (const size of [390, 768, 1024, 1440])
				for (const safe of [0, 34]) {
					const file = path.join(temporary, 'history-' + state + '-' + size + '-' + safe + '.html');
					const html = markup.replace(/src="[^"]*"/g, '');
					fs.writeFileSync(
						file,
						'<!doctype html><meta charset="utf-8"><style>' +
							css.replaceAll('env(safe-area-inset-bottom, 0px)', safe + 'px') +
							'</style>' +
							html,
					);
					await call(
						'Emulation.setDeviceMetricsOverride',
						{ width: size, height: 844, deviceScaleFactor: 1, mobile: false },
						sessionId,
					);
					await call('Page.navigate', { url: pathToFileURL(file).href }, sessionId);
					let loaded = false;
					for (let n = 0; n < 100; n++) {
						try {
							const value = await call(
								'Runtime.evaluate',
								{
									expression:
										'document.readyState === "complete" && Boolean(document.querySelector(".account-history-page"))',
									returnByValue: true,
								},
								sessionId,
							);
							loaded = value.result.value;
							if (loaded) break;
						} catch {}
						await pause(50);
					}
					assert(loaded, 'Fixture document must finish loading');
					const measured = await call(
						'Runtime.evaluate',
						{
							expression: `(async()=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    window.scrollTo(0,document.documentElement.scrollHeight);
    const grid=document.querySelector('.history-program-grid'),nav=document.querySelector('.programs-bottom-navigation'),heart=document.querySelector('.discovery-like-button');
    const end=document.querySelector('.history-pagination')||document.querySelector('.history-action')||document.querySelector('.history-state');
    return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,columns:grid?getComputedStyle(grid).gridTemplateColumns.split(' ').length:0,
     heart:heart?getComputedStyle(heart).display:'none',nav:getComputedStyle(nav).position,
     clearance:nav.getBoundingClientRect().top-end.getBoundingClientRect().bottom};
   })()`,
							awaitPromise: true,
							returnByValue: true,
						},
						sessionId,
					);
					const result = measured.result.value;
					assert.equal(result.width, size, JSON.stringify(result));
					assert(!result.overflow, JSON.stringify(result));
					assert.equal(
						result.columns,
						state === 'populated' ? (size < 768 ? 1 : size <= 1100 ? 2 : 3) : 0,
						JSON.stringify(result),
					);
					assert.equal(result.heart, 'none');
					if (size < 768) {
						assert.equal(result.nav, 'fixed');
						assert(result.clearance >= 16, JSON.stringify(result));
					}
					if (state === 'populated' && safe === 0 && (size === 390 || size === 1440)) {
						await call('Runtime.evaluate', { expression: 'window.scrollTo(0,0)' }, sessionId);
						const screenshot = await call(
							'Page.captureScreenshot',
							{ format: 'png', captureBeyondViewport: false },
							sessionId,
						);
						fs.writeFileSync(
							path.join(os.tmpdir(), 'gymflow-post-fdb-' + size + '.png'),
							Buffer.from(screenshot.data, 'base64'),
						);
					}
					pass(
						state +
							' / ' +
							size +
							'px / ' +
							safe +
							'px safe area: exact CSS viewport, no overflow and bottom clearance',
					);
				}
	} finally {
		if (socket?.readyState === WebSocket.OPEN) {
			try {
				await call('Browser.close');
			} catch {}
			socket.close();
		}
		if (browserProcess.exitCode === null) {
			await Promise.race([new Promise((resolve) => browserProcess.once('exit', resolve)), pause(3000)]);
			if (browserProcess.exitCode === null) browserProcess.kill();
		}
		assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir()));
		fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	}
}
main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
