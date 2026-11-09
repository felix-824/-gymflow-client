// Controlled React commits and deferred transports; no API or database connections.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
function load(file, mocks = {}, cache = new Map()) {
	file = path.resolve(__dirname, '..', file);
	if (cache.has(file)) return cache.get(file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
		module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
	} }).outputText;
	const module = { exports: {} }; cache.set(file, module.exports);
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })((name) => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (/\.(s?css)$/.test(name)) return {};
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		return load(name.endsWith('.json') ? target : fs.existsSync(target + '.ts') ? target + '.ts' : fs.existsSync(target + '.tsx') ? target + '.tsx' : path.join(target, 'index.ts'), mocks, cache);
	}, module, module.exports);
	return module.exports;
}
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
async function until(predicate) { for (let n = 0; n < 100; n++) { if (predicate()) return; await tick(); } assert.fail('State did not settle'); }
let checks = 0;
const pass = (message) => { checks++; console.log('PASS ' + message); };
async function main() {
	const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/_admin/profile' });
	const names = ['window', 'document', 'HTMLElement', 'DocumentFragment', 'Image', 'navigator', 'localStorage', 'fetch'];
	const previous = Object.fromEntries(names.map((name) => [name, Object.getOwnPropertyDescriptor(global, name)]));
	for (const name of names.filter((name) => name !== 'fetch')) Object.defineProperty(global, name, { configurable: true, value: dom.window[name] });
	let root;
	try {
		const React = require('react'), { createRoot } = require('react-dom/client'), { flushSync } = require('react-dom');
		const apollo = require('@apollo/client');
		const store = load('apollo/store.ts');
		const client = new apollo.ApolloClient({ cache: new apollo.InMemoryCache(), link: apollo.ApolloLink.empty() });
		let cacheGate, serverGate, navigationGate, failServer = false, failCache = false, failNavigation = false;
		const requests = [], navigation = [], frames = [], history = ['/program', '/_admin/profile'];
		const router = { isReady: true, pathname: '/_admin/profile', asPath: '/_admin/profile', query: {}, locale: 'en',
			events: new (require('node:events').EventEmitter)(),
			replace: async (href) => {
				navigation.push(href);
				if (navigationGate) await navigationGate.promise;
				if (failNavigation === 'cancel') return false;
				if (failNavigation) throw new Error('Owned navigation failure');
				history[history.length - 1] = href; router.pathname = router.asPath = href; render(); return true;
			},
		};
		const clearing = client.clearStore.bind(client);
		client.clearStore = async () => { if (cacheGate) await cacheGate.promise; if (failCache) throw new Error('Owned cache failure'); await clearing(); };
		global.fetch = async (url, options) => {
			assert.equal(url, 'https://qa.invalid/graphql');
			assert.equal(options.credentials, 'include');
			assert.equal(options.headers['Apollo-Require-Preflight'], 'true');
			assert.match(JSON.parse(options.body).query, /mutation LogoutSession/);
			requests.push(options);
			if (serverGate) await serverGate.promise;
			if (failServer) throw new Error('Owned logout transport failure');
			return { ok: true, json: async () => ({ data: { logoutSession: true } }) };
		};
		const auth = load('libs/auth/index.ts', {
			'next/router': { __esModule: true, default: router },
			'../../apollo/store': store, '../../apollo/client': { initializeApollo: () => client },
			'../config': { getApiGraphqlUrl: () => 'https://qa.invalid/graphql' },
		});
		const noop = { __esModule: true, default: () => null };
		const mocks = {
			'next/router': { useRouter: () => router }, 'next/head': noop,
			'next/link': { __esModule: true, default: ({ href, children, legacyBehavior, passHref, ...props }) => legacyBehavior ? React.cloneElement(children, { ...props, href }) : React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children) },
			'../../../apollo/store': store, '../../auth': auth,
			'../libs/auth': { updateUserInfo: () => Promise.resolve(), handleAuthStorage: auth.handleAuthStorage },
			'../apollo/client': { useApollo: () => client },
			'next-i18next': { appWithTranslation: (component) => component, useTranslation: () => ({ i18n: {} }) },
		};
		const Admin = load('libs/components/layout/LayoutAdmin.tsx', mocks).default(() => React.createElement('div', null, 'PRIVATE ADMIN CONTENT'));
		const App = load('pages/_app.tsx', mocks).default;
		const markups = {};
		let role = 'ADMIN';
		function MemberPage() {
			const user = apollo.useReactiveVar(store.userVar);
			return user._id && user.memberStatus === 'ACTIVE' && user.memberType === role
				? React.createElement('button', { onClick: () => void auth.logOut() }, 'PRIVATE ' + role + ' CONTENT')
				: React.createElement('p', { role: 'alert' }, 'MEMBER ACCESS DENIED');
		}
		const Home = () => React.createElement('div', null, store.userVar()._id ? 'INVALID AUTHENTICATED HOME' : 'ANONYMOUS HOME');
		root = createRoot(document.getElementById('root'));
		function render() { flushSync(() => root.render(React.createElement(React.Profiler, { id: 'app', onRender: () => frames.push(document.body.textContent) }, React.createElement(App, { Component: router.pathname === '/' || router.pathname === '/program' ? Home : role === 'ADMIN' ? Admin : MemberPage, pageProps: {}, router })))); }
		async function signIn(nextRole) {
			role = nextRole;
			const id = 'a'.repeat(24), sid = 'b'.repeat(24);
			auth.setJwtToken(['e30', Buffer.from(JSON.stringify({ sub: id, sid, purpose: 'access', exp: Math.floor(Date.now() / 1000) + 900 })).toString('base64url'), 'signature'].join('.'));
			store.userVar({ ...store.emptyUser, _id: id, memberType: role, memberStatus: 'ACTIVE', memberNick: 'QA' });
			store.authReadyVar(true); store.authErrorVar('');
			localStorage.setItem('accessToken', 'legacy');
			client.cache.writeQuery({ query: apollo.gql`query PrivateFixture { privateFixture }`, data: { privateFixture: 'private' } });
			router.pathname = router.asPath = role === 'ADMIN' ? '/_admin/profile' : '/mypage';
			history.splice(0, history.length, '/program', router.pathname);
			render(); await until(() => document.body.textContent.includes('PRIVATE ' + role)); frames.length = 0;
		}
		for (const nextRole of ['ADMIN', 'USER', 'TRAINER']) {
			await signIn(nextRole);
			cacheGate = deferred(); serverGate = deferred(); navigationGate = deferred();
			const before = requests.length;
			// The real Admin button uses its real handler; member roles share the same helper.
			flushSync(() => (nextRole === 'ADMIN' ? document.querySelector('.workspace-account button') : document.querySelector('button')).click());
			await until(() => document.querySelector('[aria-busy="true"]'));
			assert.equal(auth.getJwtToken(), ''); assert.equal(auth.getAuthSessionId(), ''); assert.equal(store.userVar()._id, '');
			assert.equal(localStorage.getItem('accessToken'), null); assert.equal(localStorage.getItem('gymflow.logoutPending'), '1');
			assert.equal(requests.length, before); assert(!document.body.textContent.includes('PRIVATE'));
			assert.equal(await auth.logOut(), false, 'Repeated logout cannot start a second operation');
			cacheGate.resolve(); await until(() => requests.length === before + 1);
			assert.equal(Object.keys(client.cache.extract()).length, 0);
			assert(store.logoutInProgressVar()); assert(!document.querySelector('[role="alert"]'));
			await until(() => navigation.at(-1) === '/');
			assert(store.logoutInProgressVar()); assert(!document.body.textContent.includes('Sign in'));
			for (const locale of ['en', 'kr', 'ru']) {
				router.locale = locale; render(); await tick();
				const surface = document.querySelector('main.logout-transition[aria-busy="true"]');
				assert(surface, 'Visible transition remains mounted while navigation is deferred');
				assert.equal(surface.querySelector('[role="status"]').textContent, require('../public/locales/' + locale + '/admin-workspace.json').loggingOut);
				assert(surface.textContent.includes('GymFlow'));
				assert(surface.querySelector('img[src="/img/logo/gymflow-mark.svg"][alt=""]'));
				assert(surface.querySelector('.logout-transition-progress[aria-hidden="true"]'));
				assert.equal(surface.querySelectorAll('a, button, nav').length, 0);
				assert(!document.querySelector('#pc-wrap, #mobile-wrap, .programs-bottom-navigation'));
				assert(!document.body.textContent.includes('PRIVATE'));
				const styles = [...document.styleSheets].map(sheet => [...sheet.cssRules].map(rule => rule.cssText).join('\n')).join('\n');
				markups[locale] = '<style>' + styles + '</style>' + document.getElementById('root').innerHTML;
			}
			router.locale = 'en'; render();
			pass(nextRole + ': branded live status in EN/KR/RU, no private shell or actions throughout deferred Home navigation');
			navigationGate.resolve(); await until(() => !store.logoutInProgressVar());
			await until(() => document.body.textContent === 'ANONYMOUS HOME');
			assert.equal(localStorage.getItem('gymflow.logoutPending'), '1', 'Home does not wait for revocation acknowledgement');
			assert.equal(await auth.ensureAccessToken(), '', 'Public Home requests are anonymous while revocation is pending');
			await assert.rejects(auth.ensureAccessToken(true), /awaiting confirmation/);
			await auth.updateUserInfo();
			assert.equal(requests.length, before + 1, 'Focus/bootstrap must not duplicate an in-flight revocation');
			assert.equal(await auth.logOut(), false, 'Revocation is still owned after the UI transition ends');
			serverGate.resolve(); await until(() => localStorage.getItem('gymflow.logoutPending') === null);
			assert.deepEqual(history, ['/program', '/']);
			assert(frames.length > 1); assert(frames.every((frame) => !/active administrator|Sign in|MEMBER ACCESS DENIED|PRIVATE|INVALID AUTHENTICATED/.test(frame)), frames.join('\n'));
			cacheGate = serverGate = navigationGate = null;
			// Back reaches the preceding public entry; an older protected entry/deep link still denies.
			router.pathname = router.asPath = history[0]; render();
			assert.equal(document.body.textContent, 'ANONYMOUS HOME');
			router.pathname = router.asPath = nextRole === 'ADMIN' ? '/_admin/profile' : '/mypage'; render();
			await until(() => document.querySelector('[role="alert"]'));
			assert(!document.body.textContent.includes('PRIVATE'));
			pass(nextRole + ': Home before revocation acknowledgement, anonymous public access, no refresh, every committed frame and protected history revisit');
		}
		role = 'ADMIN'; router.pathname = router.asPath = '/_admin/profile'; render();
		await until(() => document.body.textContent.includes('An active administrator account is required.'));
		assert(document.querySelector('a[href="/account/join"]'));
		pass('Anonymous direct Admin access retains the actual guard and Sign in link');
		for (const failure of ['server', 'cache', 'navigation', 'cancel']) {
			await signIn('ADMIN'); failServer = failure === 'server'; failCache = failure === 'cache'; failNavigation = failure === 'cancel' ? 'cancel' : failure === 'navigation';
			let pending; flushSync(() => { pending = auth.logOut(); });
			assert.equal(await pending, false); await tick();
			assert.equal(store.logoutInProgressVar(), false); assert.equal(auth.getJwtToken(), ''); assert.equal(store.userVar()._id, '');
			assert(!document.body.textContent.includes('PRIVATE'));
			if (failure === 'server') {
				assert.equal(document.body.textContent, 'ANONYMOUS HOME');
				assert.match(store.authErrorVar(), /Could not confirm sign out/);
			} else assert(document.querySelector('[role="alert"]'));
			assert.equal(localStorage.getItem('gymflow.logoutPending'), failure === 'server' ? '1' : null);
			if (failure === 'server') await assert.rejects(auth.ensureAccessToken(true), /awaiting confirmation/);
			if (failure === 'navigation' || failure === 'cancel') assert.match(store.authErrorVar(), /Could not open Home/);
			failServer = failCache = failNavigation = false; await clearing();
			pass(failure + ' failure exits transition, clears credentials and fails closed');
		}
		client.stop();
		const transitionCache = new Map();
		load('libs/components/auth/LogoutTransition.tsx', mocks, transitionCache);
		assert(![...transitionCache.keys()].some(file => /[\\/]common\.json$/.test(file)));
		pass('transition localization loads independently of protected common.json');
		await nonReplay();
		if (process.argv.includes('--browser')) await browserTransition(markups);
	} finally {
		root?.unmount(); dom.window.close();
		for (const [name, descriptor] of Object.entries(previous)) { if (descriptor) Object.defineProperty(global, name, descriptor); else delete global[name]; }
	}
	console.log(checks + ' logout navigation checks passed.');
}

async function nonReplay() {
	const { gql } = require('@apollo/client');
	const previousFetch = global.fetch;
	let dispatched = 0, renewed = 0;
	global.fetch = async () => {
		dispatched++;
		return new Response(JSON.stringify({ errors: [{ message: 'Expired', extensions: { code: 'UNAUTHENTICATED', reason: 'ACCESS_TOKEN_EXPIRED' } }] }), { headers: { 'Content-Type': 'application/json' } });
	};
	const { initializeApollo } = load('apollo/client.ts', {
		'../libs/auth': { ensureAccessToken: async () => 'fixture-old', getAuthGeneration: () => 1, getJwtToken: () => 'fixture-old',
			invalidateSession: async () => {}, isAuthenticationError: () => false, renewExpiredAccessToken: async () => { renewed++; return 'fixture-new'; }, updateUserInfo: async () => {} },
		'../libs/config': { getApiGraphqlUrl: () => 'http://fixture.invalid/graphql' }, '../libs/sweetAlert': { sweetErrorAlert: () => {} },
	});
	const client = initializeApollo();
	try {
		await assert.rejects(client.mutate({ mutation: gql`mutation LogoutRegressionMutation { createReservation { _id } }` }));
		assert.equal(dispatched, 1); assert.equal(renewed, 1);
		pass('actual Apollo link renews an expired token without replaying a mutation; mocked transport only');
	} finally { client.stop(); global.fetch = previousFetch; }
}

async function browserTransition(markups) {
	const os = require('node:os'), { pathToFileURL } = require('node:url');
	const { spawn } = require('node:child_process'), WebSocket = require('ws'), sass = require('sass');
	const base = path.resolve(__dirname, '..');
	const css = ['app.scss', 'pc/main.scss', 'mobile/main.scss'].map(file => sass.renderSync({
		file: path.join(base, 'scss', file), silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin', 'color-functions'],
		importer: url => url.startsWith('/scss/') ? { file: path.join(base, url.slice(1)) } : null,
	}).css.toString()).join('\n').replace(/@import[^;]+;/g, '');
	pass('all three application SCSS entry points compile');
	const browser = process.env.GYMFLOW_QA_BROWSER;
	assert(browser && fs.existsSync(browser), '--browser requires GYMFLOW_QA_BROWSER');
	const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'gymflow-logout-transition-'));
	const owned = spawn(browser, ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
		'--disable-features=msImplicitSignin,msEdgeSync,msEdgeSignin', '--remote-debugging-port=0', '--user-data-dir=' + path.join(temporary, 'profile'), 'about:blank'], { stdio: 'ignore', windowsHide: true });
	let socket, serial = 0;
	const pending = new Map(), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
	const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
		const id = ++serial, timer = setTimeout(() => { pending.delete(id); reject(new Error('Browser timeout: ' + method)); }, 15000);
		pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
		socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
	});
	try {
		const portFile = path.join(temporary, 'profile', 'DevToolsActivePort');
		for (let n = 0; !fs.existsSync(portFile) && n < 100; n++) await pause(100);
		assert(fs.existsSync(portFile));
		const [port, endpoint] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
		socket = new WebSocket('ws://127.0.0.1:' + port + endpoint);
		await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
		socket.on('message', raw => {
			const message = JSON.parse(raw), task = pending.get(message.id);
			if (!task) return; pending.delete(message.id);
			if (message.error) task.reject(new Error(message.error.message)); else task.resolve(message.result);
		});
		const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
		const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
		await call('Page.enable', {}, sessionId);
		const asset = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(base, 'public/img/logo/gymflow-mark.svg')).toString('base64');
		for (const [locale, markup] of Object.entries(markups)) for (const width of [390, 768, 1440]) for (const safe of [0, 34]) {
			const file = path.join(temporary, locale + '-' + width + '-' + safe + '.html');
			fs.writeFileSync(file, '<!doctype html><html lang="' + (locale === 'kr' ? 'ko' : locale) + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><style>' + css + '</style>' +
				markup.replaceAll('/img/logo/gymflow-mark.svg', asset).replace(/env\(safe-area-inset-(top|right|bottom|left)\)/g, safe + 'px') + '</html>');
			await call('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false }, sessionId);
			await call('Page.navigate', { url: pathToFileURL(file).href }, sessionId);
			let ready = false;
			for (let n = 0; !ready && n < 100; n++) {
				try { const r = await call('Runtime.evaluate', { expression: 'document.readyState === "complete" && Boolean(document.querySelector(".logout-transition"))', returnByValue: true }, sessionId); ready = r.result.value; } catch {}
				if (!ready) await pause(50);
			}
			assert(ready);
			for (const motion of ['no-preference', 'reduce']) {
				await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] }, sessionId);
				const r = await call('Runtime.evaluate', { expression: `(()=>{
 const main=document.querySelector('.logout-transition'),content=document.querySelector('.logout-transition-content'),status=document.querySelector('[role=status]'),progress=document.querySelector('.logout-transition-progress'),image=document.querySelector('img');
 const m=main.getBoundingClientRect(),c=content.getBoundingClientRect(),s=status.getBoundingClientRect(),p=progress.getBoundingClientRect();
 return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,main:[m.x,m.y,m.width,m.height],center:[c.x+c.width/2,c.y+c.height/2],clipped:status.scrollWidth>status.clientWidth+1||status.scrollHeight>status.clientHeight+1,alignment:Math.abs(s.y+s.height/2-p.y-p.height/2),animation:getComputedStyle(progress).animationName,text:status.textContent,image:image.complete&&image.naturalWidth>0,font:parseFloat(getComputedStyle(status).fontSize),background:getComputedStyle(main).backgroundColor};
})()`, returnByValue: true }, sessionId);
				const v = r.result.value;
				assert.equal(v.width, width); assert(!v.overflow && !v.clipped && v.image, JSON.stringify(v));
				assert.deepEqual(v.main, [0, 0, width, 844]); assert(Math.abs(v.center[0] - width / 2) < 1 && Math.abs(v.center[1] - 422) < 1);
				assert(v.alignment < 1 && v.font >= 16); assert.equal(v.background, 'rgb(247, 248, 250)');
				assert.equal(v.text, require('../public/locales/' + locale + '/admin-workspace.json').loggingOut);
				assert.equal(v.animation === 'none', motion === 'reduce');
			}
			if (locale === 'en' && safe === 0 && width !== 768) {
				const capture = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
				fs.writeFileSync(path.join(os.tmpdir(), 'gymflow-logout-transition-' + width + '.png'), Buffer.from(capture.data, 'base64'));
			}
			pass(locale + ' / ' + width + 'px / safe ' + safe + ': full viewport, centered brand, readable aligned status, no overflow, reduced motion');
		}
	} finally {
		if (socket?.readyState === WebSocket.OPEN) { try { await call('Browser.close'); } catch {} socket.close(); }
		if (owned.exitCode === null) { await Promise.race([new Promise(resolve => owned.once('exit', resolve)), pause(3000)]); if (owned.exitCode === null) owned.kill(); }
		assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir()));
		fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	}
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
