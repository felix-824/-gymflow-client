// Real React/MUI/Apollo recovery with an owned transport. No live API or database access.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
let checks = 0;
const pass = message => { checks++; console.log('PASS ' + message); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
function load(file, mocks, cache = new Map(), sources = {}) {
	file = path.resolve(base, file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	if (cache.has(file)) return cache.get(file);
	const source = sources[file] ?? fs.readFileSync(file, 'utf8');
	const output = ts.transpileModule(source, { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
	const module = { exports: {} }; cache.set(file, module.exports);
	vm.runInThisContext('(function(require,module,exports){' + output + '\n})', { filename: file })(name => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (/\.(css|scss)$/.test(name)) return {};
		if (!name.startsWith('.')) return require(name);
		const resolved = path.resolve(path.dirname(file), name);
		return load(name.endsWith('.json') ? resolved : fs.existsSync(resolved + '.ts') ? resolved + '.ts' : resolved + '.tsx', mocks, cache, sources);
	}, module, module.exports);
	return module.exports;
}
const helpers = load('libs/detail-request.ts', {});
const a = 'abcdef0123456789abcdef01', b = 'abcdef0123456789abcdef02', c = 'abcdef0123456789abcdef03';
function unit() {
	for (const invalid of [undefined, null, '', 'bad', 'g'.repeat(24), ' ' + a, [a], [a, b], 123]) assert.equal(helpers.normalizeDetailId(invalid), null);
	assert.equal(helpers.normalizeDetailId(a.toUpperCase()), a);
	assert(helpers.matchesDetailId(a.toUpperCase(), a)); assert(!helpers.matchesDetailId(b, a));
	pass('ID contract: lowercase/uppercase accepted; missing, malformed and arrays rejected');
	for (const operation of ['program', 'gym', 'trainer', 'member', 'article']) {
		const message = operation === 'program' ? 'Program not found' : operation === 'gym' ? 'Gym not found' : 'No data found!';
		const known = { message, extensions: { code: 'INTERNAL_SERVER_ERROR' } };
		assert.equal(helpers.detailErrorState({ graphQLErrors: [known] }, operation), 'unavailable');
		for (const error of [null, {}, new Error(message), { graphQLErrors: [] }, { graphQLErrors: {} }, { graphQLErrors: [null] },
			{ graphQLErrors: [{ message: 'Internal server error', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] },
			{ graphQLErrors: [{ message: 'Other', extensions: { code: 'NOT_FOUND', statusCode: 404 } }] },
			{ graphQLErrors: [known, { message: 'Other' }] }, { graphQLErrors: [{ message: 'Other' }, known] },
			{ networkError: new Error('Offline'), graphQLErrors: [known] }, { graphQLErrors: [{ message: message + ' extra' }] }]) {
			assert.equal(helpers.detailErrorState(error, operation), 'error');
		}
		pass(operation + ': only exact operation message is unavailable; unknown/mixed/network/code-only failures are recoverable');
	}
}
async function domChecks() {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/detail' });
	Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, Image: dom.window.Image });
	window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
	const originalFetch = global.fetch;
	global.fetch = async () => { throw new Error('Live HTTP forbidden'); };
	const React = require('react'), { createRoot } = require('react-dom/client'), { flushSync } = require('react-dom');
	const apollo = require('@apollo/client'), mui = require('@mui/material');
	const i18n = require('i18next').createInstance();
	const resources = Object.fromEntries(['en', 'kr', 'ru'].map(lng => [lng, Object.fromEntries(['common', 'gyms', 'detail-recovery'].map(ns => [ns, JSON.parse(fs.readFileSync(path.join(base, 'public/locales', lng, ns + '.json'), 'utf8'))]))]));
	await i18n.init({ resources, lng: 'en', fallbackLng: false, initImmediate: false });
	const gql = apollo.gql;
	const memberFields = '_id memberType memberFullName memberNick memberImage memberDesc memberPrograms memberFollowers memberFollowings memberViews';
	const programFields = '_id programName programType programCategory programLocation programAddress programDesc programPrice programDuration programCapacity programImages programLikes programViews memberId memberData { ' + memberFields + ' } meLiked { myFavorite }';
	const operations = {
		GET_PROGRAM: gql(`query GetProgram($input:String!){getProgram(input:$input){${programFields}}}`),
		GET_PROGRAMS: gql(`query GetPrograms($input:ProgramsInquiry!){getPrograms(input:$input){list{${programFields}} metaCounter{total}}}`),
		GET_MEMBER: gql(`query GetMember($input:String!){getMember(input:$input){${memberFields} meFollowed{myFollowing}}}`),
		GET_GYM: gql`query GetGym($gymId:String!){getGym(gymId:$gymId){_id gymName}}`,
		GET_BOARD_ARTICLE: gql(`query GetBoardArticle($input:String!){getBoardArticle(input:$input){_id memberId articleCategory articleTitle articleContent articleImage articleLikes articleViews articleComments createdAt memberData{${memberFields}} meLiked{myFavorite}}}`),
		GET_COMMENTS: gql`query GetComments($input:CommentsInquiry!){getComments(input:$input){list{_id commentContent memberId createdAt memberData{_id memberNick memberType memberImage memberFullName}} metaCounter{total}}}`,
	};
	const mutation = gql`mutation ForbiddenFixtureMutation{forbiddenFixtureMutation}`;
	const member = id => ({ _id: id, memberType: 'TRAINER', memberFullName: 'Identity ' + id, memberNick: 'trainer', memberDesc: 'Trainer description', memberImage: '', memberPrograms: 12, memberFollowers: 3, memberFollowings: 1, memberViews: 7, meFollowed: [] });
	const program = id => ({ _id: id, programName: 'Program ' + id, programType: 'GROUP_CLASS', programCategory: 'YOGA', programLocation: 'SEOUL', programAddress: 'Seoul address', programDesc: 'Program description', programPrice: 30000, programDuration: 60, programCapacity: 6, programImages: [], programLikes: 0, programViews: 2, memberId: a, memberData: member(a), meLiked: [] });
	const article = id => ({ _id: id, memberId: a, articleCategory: 'TIP', articleTitle: 'Article ' + id, articleContent: 'Article body', articleImage: '', articleLikes: 0, articleViews: 1, articleComments: 0, createdAt: '2026-11-01T00:00:00Z', memberData: member(a), meLiked: [] });
	const router = { query: {}, pathname: '', isReady: false, locale: 'en', replace: async () => true };
	const store = { userVar: apollo.makeVar({ _id: '' }), authReadyVar: apollo.makeVar(true), authErrorVar: apollo.makeVar('') };
	let mode = 'success', childMode = 'success', delay = 8, requests = [], alerts = [], root, client;
	const namespaceLoads = [], markups = {};
	const fixture = new apollo.ApolloLink(operation => new apollo.Observable(observer => {
		assert.equal(operation.query.definitions[0].operation, 'query', 'No business-data mutations');
		const name = operation.operationName, variables = JSON.parse(JSON.stringify(operation.variables));
		const primary = ['GetProgram', 'GetMember', 'GetGym', 'GetBoardArticle'].includes(name);
		const fault = primary ? mode : childMode, wait = delay;
		requests.push({ name, variables, context: operation.getContext() });
		// Deliberately allow obsolete timers to fire after unsubscribe to exercise Apollo's fencing.
		setTimeout(() => {
			if (fault === 'network') { observer.error(new Error('PRIVATE transport')); return; }
			if (['known', 'generic', 'mixed', 'unknown'].includes(fault)) {
				const known = name === 'GetProgram' ? 'Program not found' : name === 'GetGym' ? 'Gym not found' : 'No data found!';
				const errors = [{ message: fault === 'known' || fault === 'mixed' ? known : fault === 'generic' ? 'Internal server error' : 'PRIVATE unknown', extensions: { code: 'INTERNAL_SERVER_ERROR' } }];
				if (fault === 'mixed') errors.push({ message: 'PRIVATE other', extensions: { code: 'INTERNAL_SERVER_ERROR' } });
				observer.next({ errors }); observer.complete(); return;
			}
			const id = fault === 'empty' ? '' : variables.gymId || variables.input;
			let data;
			if (name === 'GetProgram') data = { getProgram: fault === 'null' ? null : program(id) };
			if (name === 'GetMember') data = { getMember: fault === 'null' ? null : member(id) };
			if (name === 'GetGym') data = { getGym: fault === 'null' ? null : { _id: id, gymName: 'Gym ' + id } };
			if (name === 'GetBoardArticle') data = { getBoardArticle: fault === 'null' ? null : article(id) };
			if (name === 'GetPrograms') data = { getPrograms: { list: [program((variables.input.page === 2 ? b : c))], metaCounter: [{ total: 12 }] } };
			if (name === 'GetComments') data = { getComments: { list: [], metaCounter: [{ total: 0 }] } };
			observer.next({ data }); observer.complete();
		}, wait);
		return () => {};
	}));
	const auth = { getAuthGeneration: () => 0, getJwtToken: () => '', ensureAccessToken: async () => '', invalidateSession: async () => {}, isAuthenticationError: () => false, updateUserInfo: async () => {}, renewExpiredAccessToken: async () => { throw new Error('Automatic retry forbidden'); } };
	const mocks = {
		'next/router': { useRouter: () => router },
		'next/link': { __esModule: true, default: ({ href, children, passHref, scroll, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname + (Object.keys(href.query || {}).length ? '?' + new URLSearchParams(href.query) : '') }, children) },
		'next/head': { __esModule: true, default: () => null },
		'next/image': { __esModule: true, default: () => null },
		'next/dynamic': { __esModule: true, default: () => ({ markdown }) => React.createElement('div', null, markdown) },
		'next-i18next': { useTranslation: ns => ({ t: i18n.getFixedT(router.locale, ns), i18n }) },
		'next-i18next/serverSideTranslations': { serverSideTranslations: async (locale, names) => { namespaceLoads.push({ locale, names }); return {}; } },
		'../../apollo/user/query': operations,
		'../../apollo/user/mutation': new Proxy({}, { get: () => mutation }),
		'../../apollo/store': store,
		'../../../apollo/store': store,
		'../../auth': { logOut: async () => {} },
		'../../config': { REACT_APP_API_URL: 'https://fixture.invalid' },
		'../GlobalProgramSearch': { __esModule: true, default: () => null },
		'../../libs/components/layout/LayoutBasic': { __esModule: true, default: Component => Component },
		'../../libs/components/layout/LayoutFull': { __esModule: true, default: Component => Component },
		'../../libs/components/program/ProgramCard': { __esModule: true, default: ({ program }) => React.createElement('div', { className: 'fixture-program-card' }, program.programName) },
		'../../libs/components/program/ProgramReviews': { __esModule: true, default: () => null },
		'../../libs/components/program/ProgramGymVenue': { __esModule: true, default: () => null },
		'../../libs/components/gym/GymVenue': { __esModule: true, default: ({ gym }) => React.createElement('h1', { className: 'fixture-gym' }, gym.gymName) },
		'../../libs/hooks/useDeviceDetect': { __esModule: true, default: () => 'desktop' },
		'../../libs/config': { REACT_APP_API_URL: 'https://fixture.invalid', Messages: { error2: 'Sign in' } },
		'../../libs/utils': { formatterStr: value => String(value ?? 0) },
		'../../libs/sweetAlert': { sweetMixinErrorAlert: () => { throw new Error('Unexpected action alert'); } },
		'../libs/config': { getApiGraphqlUrl: () => 'https://fixture.invalid/graphql' },
		'../libs/auth': auth,
		'../libs/sweetAlert': { sweetErrorAlert: message => alerts.push(message) },
		'apollo-upload-client/public/createUploadLink.js': function () { return fixture; },
	};
	for (const component of ['MemberMenu', 'MemberPrograms', 'MemberArticles', 'MemberFollowers', 'MemberFollowings']) {
		mocks['../../libs/components/member/' + component] = { __esModule: true, default: ({ member }) => React.createElement('div', { className: 'fixture-' + component }, member?.memberFullName || component) };
	}
	const pages = [
		['program', 'pages/program/detail.tsx', 'id', 'GetProgram', '/program', '.program-detail-config'],
		['gym', 'pages/gym/detail.tsx', 'id', 'GetGym', '/gym', '.fixture-gym'],
		['trainer', 'pages/trainer/detail.tsx', 'trainerId', 'GetMember', '/trainer', '.trainer-detail-hero'],
		['member', 'pages/member/index.tsx', 'memberId', 'GetMember', '/community', '.fixture-MemberMenu'],
		['article', 'pages/community/detail.tsx', 'id', 'GetBoardArticle', '/community', 'article'],
	];
	const waitFor = async test => { for (let n = 0; n < 160; n++) { if (test()) return; await pause(10); } assert.fail('Timed out: ' + router.pathname + ' / ' + mode + ' / ' + document.body.textContent.slice(-250)); };
	const render = Component => flushSync(() => root.render(React.createElement(mui.ThemeProvider, { theme: mui.createTheme() }, React.createElement(apollo.ApolloProvider, { client }, React.createElement(Component)))));
	const click = node => { assert(node, 'Retry/control exists'); flushSync(() => node.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))); };
	const state = () => document.querySelector('.detail-request-state');
	const retry = () => state()?.querySelector('button');
	const count = name => requests.filter(request => request.name === name).length;
	const Navigation = load('libs/components/program/ProgramsNavigation.tsx', mocks).ProgramsBottomNavigation;
	const safeMarkup = () => {
		const nav = require('react-dom/server').renderToStaticMarkup(React.createElement(Navigation));
		const styles = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules].map(rule => rule.cssText)).join('\n');
		return { markup: '<style>' + styles + '</style>' + document.getElementById('root').innerHTML, nav };
	};
	try {
		for (const [kind, file, param, operation, back, successSelector] of pages) {
			const module = load(file, mocks), Page = module.default;
			client = load('apollo/client.ts', mocks).initializeApollo();
			root = createRoot(document.getElementById('root'));
			mode = 'success'; childMode = 'success'; requests = []; alerts = []; router.isReady = false; router.query = {}; router.pathname = '/' + (kind === 'article' ? 'community/detail' : kind === 'member' ? 'member' : kind + '/detail');
			await module.getStaticProps({ locale: 'ru' }); assert(namespaceLoads.at(-1).names.includes('detail-recovery'));
			render(Page); await pause(30); assert.equal(requests.length, 0); assert(document.querySelector('[role="status"][aria-busy="true"]'));
			pass(kind + ': router readiness gates all requests; localized loading semantics');
			router.isReady = true;
			for (const value of [undefined, 'bad', [a], [a, b]]) {
				router.query = value === undefined ? {} : { [param]: value }; render(Page); await pause(25);
				assert.equal(requests.length, 0); assert(!document.querySelector(successSelector)); assert(document.querySelector('a[href="' + back + '"]'));
			}
			pass(kind + ': missing/malformed/array IDs stay local with correct discovery link');
			router.query = { [param]: a.toUpperCase() }; render(Page); await waitFor(() => document.querySelector(successSelector)); await pause(35);
			assert.equal(requests.find(request => request.name === operation).variables[kind === 'gym' ? 'gymId' : 'input'], a);
			assert(requests.filter(request => request.name === operation).every(request => request.context.handleErrorLocally));
			if (kind === 'trainer') { flushSync(() => store.authReadyVar(false)); assert(document.querySelector(successSelector)); flushSync(() => store.authReadyVar(true)); }
			pass(kind + ': uppercase success uses normalized request ID; primary errors handled locally');
			const baselineSource = execFileSync('git', ['show', 'HEAD:' + file], { cwd: base, encoding: 'utf8' });
			// Compare successful protected identity/content using identical real transport responses.
			const currentSuccess = document.querySelector(successSelector).outerHTML.replace(/css-[\w-]+/g, 'css');
			const Original = load(file, mocks, new Map(), { [path.resolve(base, file)]: baselineSource }).default;
			router.query = { [param]: a }; render(Original); await waitFor(() => document.querySelector(successSelector)); await pause(35);
			assert.equal(document.querySelector(successSelector).outerHTML.replace(/css-[\w-]+/g, 'css'), currentSuccess);
			render(Page); await waitFor(() => document.querySelector(successSelector));
			pass(kind + ': protected success content matches HEAD');
			for (const fault of ['null', 'empty', 'known', 'network', 'generic', 'mixed', 'unknown']) {
				mode = fault; router.query = { [param]: b }; render(Page); await waitFor(() => state() || document.querySelector('.gym-detail-state'));
				await waitFor(() => !document.querySelector('[aria-busy="true"]'));
				assert(!document.querySelector(successSelector));
				if (fault === 'null' || fault === 'empty' || fault === 'known') assert(!retry());
				else { assert(retry()); assert.equal(state().getAttribute('role'), 'alert'); }
				assert(!document.body.textContent.includes('PRIVATE'));
				// Return to a different ID so every fault triggers a new request.
				mode = 'success'; router.query = { [param]: a }; render(Page); await waitFor(() => document.querySelector(successSelector));
			}
			// Baseline source intentionally lacks local handling; ignore its audit-era alert evidence.
			alerts = []; mode = 'generic'; router.query = { [param]: b }; render(Page); await waitFor(retry);
			assert.equal(alerts.length, 0);
			const before = count(operation); delay = 70;
			const action = retry(); action.focus(); assert.equal(document.activeElement, action); click(action); click(action);
			await waitFor(() => count(operation) > before); assert.equal(count(operation), before + 1);
			await waitFor(() => retry() && !retry().disabled); assert(!document.querySelector(successSelector));
			assert.equal(count(operation), before + 1); assert.equal(alerts.length, 0);
			mode = 'success'; delay = 8; click(retry()); await waitFor(() => document.querySelector(successSelector));
			assert.equal(requests.filter(request => request.name === operation).at(-1).variables[kind === 'gym' ? 'gymId' : 'input'], b);
			pass(kind + ': null/empty/known unavailable; network/generic/mixed/unknown recover; manual Retry failure/success, duplicate lock and no global alert');
			mode = 'network'; delay = 70; router.query = { [param]: a }; render(Page); assert(!document.querySelector(successSelector)); await waitFor(retry); assert(!document.querySelector(successSelector));
			mode = 'success'; delay = 120; router.query = { [param]: c }; render(Page); assert(!document.querySelector(successSelector));
			delay = 8; router.query = { [param]: b }; render(Page); await waitFor(() => document.querySelector(successSelector)); await pause(160);
			const identityText = document.querySelector(successSelector).querySelector('h1')?.textContent || document.querySelector(successSelector).textContent;
			assert(identityText.includes(b)); assert(!identityText.includes(c));
			router.query = { [param]: a }; render(Page); await waitFor(() => document.querySelector(successSelector));
			pass(kind + ': A→B loading/failure hides identity; obsolete response ignored; revisits recover');
			if (kind === 'trainer') {
				await waitFor(() => document.querySelector('.fixture-program-card'));
				childMode = 'network'; delay = 65; click(document.querySelector('button[aria-label="Go to page 2"]'));
				assert(!document.querySelector('.fixture-program-card')); assert(document.querySelector(successSelector));
				await waitFor(retry); assert(document.querySelector(successSelector)); assert(!document.querySelector('.fixture-program-card'));
				childMode = 'success'; delay = 8; click(retry()); await waitFor(() => document.querySelector('.fixture-program-card'));
				assert(document.querySelector('.fixture-program-card').textContent.includes(b));
				assert.equal(requests.filter(request => request.name === 'GetPrograms').at(-1).variables.input.page, 2);
				pass('trainer: page 2 loading/failure hides retained page 1 cards; child Retry preserves identity/current page');
			}
			if (kind === 'article') {
				childMode = 'network'; router.query = { id: c }; render(Page); await waitFor(() => document.querySelector('.article-comments-state[role="alert"]'));
				const primaryBefore = count(operation); childMode = 'success'; click(document.querySelector('.article-comments-state button')); await waitFor(() => !document.querySelector('.article-comments-state[role="alert"]'));
				assert.equal(count(operation), primaryBefore); assert(document.querySelector('article')); assert.equal(alerts.length, 0);
				pass('article: comments start only after valid primary success; comments Retry never refetches article');
			}
			for (const locale of ['en', 'kr', 'ru']) {
				router.locale = locale; mode = 'generic'; router.query = { [param]: b }; render(Page); await waitFor(retry);
				assert.equal(retry().textContent, resources[locale]['detail-recovery'].retry);
				assert(!state().textContent.includes('detail-recovery:')); assert(state().querySelector('a[href^="' + back + '"]'));
				markups[kind + '-' + locale] = safeMarkup();
				mode = 'success'; router.query = { [param]: a }; render(Page); await waitFor(() => document.querySelector(successSelector));
			}
			router.locale = 'en'; pass(kind + ': EN/KR/RU localized recovery, accessible controls and discovery destinations');
			root.unmount(); root = null; client.stop(); client = null;
		}
		// Actual application's error link must still alert for an unrelated unhandled query.
		client = load('apollo/client.ts', mocks).initializeApollo(); mode = 'generic'; alerts = [];
		await client.query({ query: operations.GET_MEMBER, variables: { input: a }, fetchPolicy: 'network-only' }).catch(() => {});
		assert.equal(alerts.length, 1); pass('actual Apollo error link suppresses handled detail errors and retains unrelated global alerts');
		return markups;
	} finally { root?.unmount(); client?.stop(); await pause(180); global.fetch = originalFetch; dom.window.close(); }
}
async function browserChecks(markups) {
	const { pathToFileURL } = require('node:url'), WebSocket = require('ws'), sass = require('sass');
	const css = ['app.scss', 'pc/main.scss', 'mobile/main.scss'].map(file => sass.renderSync({
		file: path.join(base, 'scss', file), logger: sass.Logger.silent,
		importer: url => url.startsWith('/scss/') ? { file: path.join(base, url.slice(1)) } : null,
	}).css.toString()).join('\n').replace(/@import[^;]+;/g, '');
	pass('all three application SCSS entry points compile');
	const executable = process.env.GYMFLOW_QA_BROWSER;
	assert(executable && fs.existsSync(executable), '--browser requires GYMFLOW_QA_BROWSER');
	const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'gymflow-detail-recovery-'));
	const owned = spawn(executable, ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-features=msImplicitSignin,msEdgeSync,msEdgeSignin', '--remote-debugging-port=0', '--user-data-dir=' + path.join(temporary, 'profile'), 'about:blank'], { stdio: 'ignore', windowsHide: true });
	let socket, serial = 0;
	const pending = new Map();
	const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
		const id = ++serial, timer = setTimeout(() => { pending.delete(id); reject(new Error('Browser timeout: ' + method)); }, 15000);
		pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject });
		socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
	});
	try {
		const portFile = path.join(temporary, 'profile', 'DevToolsActivePort');
		for (let n = 0; !fs.existsSync(portFile) && n < 100; n++) await pause(100);
		assert(fs.existsSync(portFile), 'Owned Edge debugging endpoint');
		const [port, endpoint] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
		socket = new WebSocket('ws://127.0.0.1:' + port + endpoint);
		await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
		socket.on('message', raw => { const message = JSON.parse(raw), task = pending.get(message.id); if (!task) return; pending.delete(message.id); if (message.error) task.reject(new Error(message.error.message)); else task.resolve(message.result); });
		const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
		const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
		await call('Page.enable', {}, sessionId);
		for (const [name, { markup, nav }] of Object.entries(markups)) for (const width of [390, 768, 1440]) for (const safe of [0, 34]) {
			const kind = name.split('-')[0];
			const shell = kind === 'program' ? 'program-detail-layout program-discovery-layout' : kind === 'gym' ? 'gym-detail-layout program-discovery-layout' : kind === 'member' ? 'public-member-layout program-discovery-layout' : kind === 'article' ? 'community-article-layout program-discovery-layout' : 'trainer-detail-layout trainer-discovery-layout program-discovery-layout';
			// Recovery HTML is captured from the actual React/Apollo error state. Native keyboard
			// activation is checked here; actual refetch/pending behavior is exercised above.
			const file = path.join(temporary, name + '-' + width + '-' + safe + '.html');
			fs.writeFileSync(file, '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'"><style>' +
				css.replace(/env\(safe-area-inset-bottom(?:,\s*0px)?\)/g, safe + 'px') + '</style><div id="pc-wrap" class="' + shell + '">' +
				'<main id="main">' + markup.replace(/env\(safe-area-inset-bottom(?:,\s*0px)?\)/g, safe + 'px').replace(/src="[^"]*"/g, '') + '</main>' + (kind === 'article' ? '' : nav) + '</div><script>window.retryClicks=0;document.querySelector(".detail-request-state button").addEventListener("click",()=>{window.retryClicks++});</script>');
			await call('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false }, sessionId);
			await call('Page.navigate', { url: pathToFileURL(file).href }, sessionId);
			let ready = false;
			for (let n = 0; !ready && n < 100; n++) {
				try { ready = (await call('Runtime.evaluate', { expression: 'document.readyState === "complete" && Boolean(document.querySelector(".detail-request-state button"))', returnByValue: true }, sessionId)).result.value; } catch {}
				if (!ready) await pause(30);
			}
			assert(ready, name + ' document ready');
			const measured = await call('Runtime.evaluate', { expression: `(async()=>{
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 window.scrollTo(0,document.documentElement.scrollHeight);
 const state=document.querySelector('.detail-request-state'),nav=document.querySelector('.programs-bottom-navigation'),actions=[...state.querySelectorAll('a,button')];
 const bottom=Math.max(...actions.map(node=>node.getBoundingClientRect().bottom));
 return {overflow:document.documentElement.scrollWidth>innerWidth,role:state.getAttribute('role'),
 clearance:nav?nav.getBoundingClientRect().top-bottom:null,nav:nav?getComputedStyle(nav).position:null,
 actions:actions.map(node=>({height:node.getBoundingClientRect().height,width:node.getBoundingClientRect().width,clipped:node.scrollWidth>node.clientWidth+1||node.scrollHeight>node.clientHeight+1}))};
})()`, awaitPromise: true, returnByValue: true }, sessionId);
			const result = measured.result.value;
			assert(!result.overflow, name + ' ' + width + ': ' + JSON.stringify(result)); assert.equal(result.role, 'alert');
			assert(result.actions.every(action => action.height >= 44 && !action.clipped), JSON.stringify({ name, width, result }));
			if (width < 768 && kind !== 'article') { assert.equal(result.nav, 'fixed'); assert(result.clearance >= 12, JSON.stringify({ name, width, safe, result })); }
			await call('Runtime.evaluate', { expression: 'document.querySelector(".detail-request-state button").focus()' }, sessionId);
			const controlStyle = (await call('Runtime.evaluate', { expression: '({color:getComputedStyle(document.querySelector(".detail-request-state button")).color,outline:getComputedStyle(document.querySelector(".detail-request-state button")).outlineStyle})', returnByValue: true }, sessionId)).result.value;
			const rgb = controlStyle.color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
			assert(1.05 / (rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722 + .05) >= 4.5, 'Retry text contrast on white');
			await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
			assert.equal((await call('Runtime.evaluate', { expression: 'getComputedStyle(document.querySelector(".detail-request-state button")).transitionDuration', returnByValue: true }, sessionId)).result.value, '0s');
			await call('Emulation.setEmulatedMedia', { features: [] }, sessionId);
			const key = async (value, code) => { await call('Input.dispatchKeyEvent', { type: 'keyDown', key: value, code: value, windowsVirtualKeyCode: code, ...(value === 'Enter' ? { text: '\r' } : {}) }, sessionId); await call('Input.dispatchKeyEvent', { type: 'keyUp', key: value, code: value, windowsVirtualKeyCode: code }, sessionId); };
			await key('Enter', 13);
			assert.equal((await call('Runtime.evaluate', { expression: 'window.retryClicks', returnByValue: true }, sessionId)).result.value, 1);
			await key('Tab', 9);
			assert.equal((await call('Runtime.evaluate', { expression: 'document.activeElement.tagName', returnByValue: true }, sessionId)).result.value, 'A');
			pass(name + ' / ' + width + 'px / safe ' + safe + ': no overflow/clipping, 44px controls, Enter/Tab and mobile clearance');
		}
	} finally {
		if (socket?.readyState === WebSocket.OPEN) { try { await call('Browser.close'); } catch {} socket.close(); }
		if (owned.exitCode === null) { await Promise.race([new Promise(resolve => owned.once('exit', resolve)), pause(3000)]); if (owned.exitCode === null) owned.kill(); }
		assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir()));
		fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	}
}

(async () => { unit(); const markups = await domChecks(); if (process.argv.includes('--browser')) await browserChecks(markups); console.log(checks + ' detail request recovery groups passed. No live API/database access.'); })().catch(error => { console.error(error); process.exitCode = 1; });
