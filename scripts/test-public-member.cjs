// Actual public profile components with an owned in-memory transport. No API/database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://gymflow.test/member' });
Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, Image: dom.window.Image, MouseEvent: dom.window.MouseEvent, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true });
window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
const React = require('react');
const server = require('react-dom/server');
let knownSsrWarnings = 0;
function renderToStaticMarkup(element) {
	const originalError = console.error;
	console.error = (message, ...args) => {
		if (typeof message === 'string' && message.startsWith('Warning: useLayoutEffect does nothing on the server')) { knownSsrWarnings++; return; }
		originalError(message, ...args);
	};
	try { return server.renderToStaticMarkup(element); } finally { console.error = originalError; }
}
const { createRoot } = require('react-dom/client');
const act = React.act || require('react-dom/test-utils').act;
const mui = require('@mui/material');
const base = path.resolve(__dirname, '..');
const resources = Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale,
	Object.fromEntries(['common', 'member', 'detail-recovery'].map(namespace => [namespace,
		JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8')),
	])),
]));
const i18n = require('i18next').createInstance();
i18n.init({ resources, lng: 'en', ns: ['common', 'member', 'detail-recovery'], defaultNS: 'common', initImmediate: false });
let width = 1440, device = 'desktop', user = { _id: '', memberType: '', memberStatus: '' }, ready = true, authError = '', session = 'fixture-session';
let responses = {}, queries = [], mutations = [], notices = [], replacements = [], refetches = [], checks = 0;
const router = { pathname: '/member', query: {}, locale: 'en', isReady: true, replace: async (value) => { replacements.push(value); }, push: async () => {} };
const operations = new Proxy({}, { get: (_, name) => name });
const mocks = {
	'next/router': { useRouter: () => router },
	'next/head': { __esModule: true, default: () => null },
	'next/link': { __esModule: true, default: ({ href, passHref, scroll, children, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query).toString() }, children) },
	'next/image': { __esModule: true, default: ({ unoptimized, ...props }) => React.createElement('img', props) },
	'next-i18next': { useTranslation: namespace => ({ t: i18n.getFixedT(router.locale, namespace ?? 'common'), i18n }) },
	'next-i18next/serverSideTranslations': { serverSideTranslations: async (locale, namespaces) => ({ _nextI18Next: { initialI18nStore: { [locale]: Object.fromEntries(namespaces.map(namespace => [namespace, resources[locale][namespace]])) } } }) },
	'@mui/material': { ...mui, useMediaQuery: () => width < 768 },
	'../../follow-state': { refreshFollowViewer: async () => {} },
	'@apollo/client': {
		useReactiveVar: value => value === 'ready' ? ready : value === 'authError' ? authError : user,
		useQuery: (operation, options) => {
			queries.push({ operation, options });
			return { loading: false, refetch: async (variables) => { refetches.push({ operation, variables }); }, ...responses[operation] };
		},
		useMutation: operation => [async (variables) => { mutations.push({ operation, ...variables }); }],
	},
	'../../hooks/useDeviceDetect': { __esModule: true, default: () => device },
	'../Top': { __esModule: true, default: ({ variant = 'default' }) => React.createElement('header', { 'data-header': variant }) },
	'../Footer': { __esModule: true, default: ({ variant = 'default' }) => React.createElement('div', { 'data-footer': variant }) },
	'../program/ProgramsNavigation': { ProgramsHeader: () => React.createElement('header', { 'data-programs-header': true }), ProgramsBottomNavigation: () => React.createElement('nav', { 'data-bottom-navigation': true }) },
	'../../libs/components/layout/LayoutBasic': { __esModule: true, default: Component => Component },
};
function load(file, overrides = {}, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	if (file.endsWith('/apollo/user/query.ts') || file.endsWith('/apollo/user/mutation.ts')) return operations;
	if (file.endsWith(path.normalize('apollo/user/query.ts')) || file.endsWith(path.normalize('apollo/user/mutation.ts'))) return operations;
	if (file.endsWith(path.normalize('apollo/store.ts'))) return { userVar: Object.assign(() => user, { toString: () => 'user' }), authReadyVar: 'ready', authErrorVar: 'authError' };
	if (file.endsWith(path.normalize('libs/auth')) || file.endsWith(path.normalize('libs/auth/index.ts'))) return { getAuthSessionId: () => session, updateUserInfo: async () => {} };
	if (file.endsWith(path.normalize('libs/sweetAlert.ts'))) return { sweetErrorHandling: async error => notices.push(error.message), sweetTopSmallSuccessAlert: async message => notices.push(message) };
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const module = { exports: {} }; cache.set(file, module.exports);
	const source = overrides[file] ?? fs.readFileSync(file, 'utf8');
	const code = ts.transpileModule(source, { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })((name) => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (name.startsWith('swiper/css')) return {};
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		return load(fs.existsSync(target) ? target : fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx', overrides, cache);
	}, module, module.exports);
	return module.exports;
}
const { publicMemberId, publicMemberCategory } = load('libs/public-member.ts');
const Page = load('pages/member/index.tsx').default;
const Menu = load('libs/components/member/MemberMenu.tsx').default;
const Programs = load('libs/components/member/MemberPrograms.tsx').default;
const Articles = load('libs/components/member/MemberArticles.tsx').default;
const CommunityCard = load('libs/components/common/CommunityCard.tsx').default;
const id = 'a'.repeat(24), other = 'b'.repeat(24);
const member = { _id: id, memberType: 'TRAINER', memberNick: 'member_fixture', memberFullName: 'Fixture Trainer', memberDesc: 'Strength and movement, shared with the community.', memberImage: 'img/profile/defaultUser.svg', memberPrograms: 7, memberArticles: 8, memberFollowers: 12, memberFollowings: 4, memberPhone: 'PRIVATE_PHONE', memberAddress: 'PRIVATE_ADDRESS', accessToken: 'PRIVATE_TOKEN' };
const article = { _id: other, memberId: id, articleTitle: 'Making room for consistent training', articleCategory: 'TIP', articleContent: 'Public article', articleImage: '', articleViews: 12, articleLikes: 3, createdAt: '2026-11-01T00:00:00Z', memberData: member };
const program = { _id: other, programType: 'PT_1ON1', programCategory: 'MUSCLE_GAIN', programLocation: 'SEOUL', programName: 'Strength Foundations', programImages: [], programPrice: 50000, programDuration: 60, programCapacity: 1, programViews: 5, programLikes: 2, programRank: 0, memberData: member };
const pass = message => { checks++; console.log('PASS ' + message); };
function reset(role = 'TRAINER', category) {
	user = { _id: other, memberType: 'USER', memberStatus: 'ACTIVE' }; ready = true;
	router.pathname = '/member'; router.isReady = true; router.query = { memberId: id, ...(category ? { category } : {}) };
	queries = []; mutations = []; refetches = []; notices = []; replacements = [];
	responses = { GET_MEMBER: { data: { getMember: { ...member, memberType: role } } }, GET_PROGRAMS: { data: { getPrograms: { list: [program], metaCounter: [{ total: 7 }] } } }, GET_BOARD_ARTICLES: { data: { getBoardArticles: { list: [article], metaCounter: [{ total: 8 }] } } }, GET_MEMBER_FOLLOWERS: { data: { getMemberFollowers: { list: [], metaCounter: [] } } }, GET_MEMBER_FOLLOWINGS: { data: { getMemberFollowings: { list: [], metaCounter: [] } } } };
}
function documentOf(Component = Page, props = {}) {
	const d = new JSDOM(renderToStaticMarkup(React.createElement(Component, props)));
	d.window.document.querySelectorAll('style').forEach(e => e.remove());
	return d.window.document;
}
async function localizationChecks() {
	const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
	for (const locale of ['en', 'kr', 'ru']) {
		router.locale = locale;
		const copy = resources[locale].member, recovery = resources[locale]['detail-recovery'];
		assert.deepEqual(Object.keys(copy).sort(), Object.keys(resources.en.member).sort());
		const props = await load('pages/member/index.tsx').getStaticProps({ locale });
		assert.deepEqual(props.props._nextI18Next.initialI18nStore[locale].member, copy);
		for (width of [1440, 768, 390]) {
			device = width === 390 ? 'mobile' : 'desktop'; reset('TRAINER', 'articles');
			const doc = documentOf();
			assert.deepEqual([...doc.querySelectorAll('.public-member-tabs a')].map(node => node.textContent), ['Programs', 'Articles', 'Followers', 'Following'].map(key => copy[key]));
			assert.equal(doc.querySelector('.public-member-tabs').getAttribute('aria-label'), copy['Member content']);
			assert.equal(doc.querySelector('.public-member-counts').getAttribute('aria-label'), copy['Member statistics']);
			assert.equal(doc.querySelector('#member-articles-title').textContent, copy.Articles);
			assert.equal(doc.querySelector('.public-member-role').textContent, copy.Trainer);
			assert.equal(doc.querySelector('h1').textContent, member.memberFullName);
			assert.equal(doc.querySelector('.public-member-bio').textContent, member.memberDesc);
			assert.equal(doc.querySelector('.public-member-avatar').alt, copy['Profile photo'].replace('{{name}}', member.memberFullName));
			assert.equal(doc.querySelector('.public-member-follow').textContent, copy.Follow);
			assert.equal(doc.querySelector('.public-member-article h3').textContent, article.articleTitle);
			assert(doc.querySelector('.public-member-article-footer').textContent.includes(copy['Article views'].replace('{{value}}', String(article.articleViews))));
			assert(doc.querySelector('button[aria-label="' + copy['Go to page'].replace('{{page}}', '2') + '"]'));
			pass(locale + ' / ' + width + ': real member content, tabs, roles, article data, alt and pagination translations');
		}
		for (const [Component, operation, noun] of [[Programs, 'GET_PROGRAMS', 'programs'], [Articles, 'GET_BOARD_ARTICLES', 'articles']]) {
			for (const state of ['loading', 'error', 'empty']) {
				reset(); responses[operation] = state === 'loading' ? { loading: true } : state === 'error' ? { error: new Error('PRIVATE_FIXTURE_ERROR') } : {};
				const doc = documentOf(Component, { memberId: id });
				const key = state === 'loading' ? 'Loading ' + noun : (noun === 'programs' ? 'Programs' : 'Articles') + (state === 'error' ? ' error' : ' empty');
				assert(doc.body.textContent.includes(copy[key]));
				assert(!doc.body.textContent.includes('PRIVATE_'));
				if (state === 'error') {
					await act(async () => root.render(React.createElement(Component, { key: locale + noun, memberId: id })));
					assert.equal(host.querySelector('button').textContent, copy['Try again']);
					await act(async () => host.querySelector('button').click());
					assert(refetches.some(value => value.operation === operation));
				}
			}
			pass(locale + ' ' + noun + ': localized loading/error/retry/empty with unchanged read/refetch');
		}
		for (const state of ['loading', 'error', 'invalid']) {
			reset();
			if (state === 'loading') responses.GET_MEMBER = { loading: true };
			if (state === 'error') responses.GET_MEMBER = { error: new Error('PRIVATE_FIXTURE_ERROR') };
			if (state === 'invalid') router.query.memberId = 'invalid';
			assert(documentOf().body.textContent.includes(recovery[state === 'loading' ? 'profileLoading' : state]));
		}
		pass(locale + ': existing localized profile recovery retained');
		reset();
		const renderMenu = async (extra = {}) => act(async () => root.render(React.createElement(Menu, { key: locale, member, refreshing: false, onFollowChange: async () => refetches.push('profile'), ...extra })));
		await renderMenu(); let finish;
		await renderMenu({ onFollowChange: () => new Promise(resolve => { finish = resolve; }) });
		await act(async () => host.querySelector('button').click());
		assert.equal(host.querySelector('button').textContent, copy.Updating); assert(host.querySelector('button').disabled);
		await act(async () => finish()); assert(notices.includes(copy.Followed));
		await renderMenu({ member: { ...member, meFollowed: [{ myFollowing: true }] } });
		assert.equal(host.querySelector('button').textContent, copy.Unfollow);
		await act(async () => host.querySelector('button').click()); assert(notices.includes(copy.Unfollowed));
		assert.deepEqual(mutations.map(value => value.operation), ['SUBSCRIBE', 'UNSUBSCRIBE']);
		assert(mutations.every(value => value.variables.input === id && value.context.handleErrorLocally));
		await renderMenu({ onFollowChange: async () => { throw new Error('PRIVATE_REFRESH_ERROR'); } });
		await act(async () => host.querySelector('button').click()); assert(notices.includes(copy['Member update error']));
		user._id = ''; await renderMenu(); const before = mutations.length;
		await act(async () => host.querySelector('button').click());
		assert.equal(mutations.length, before); assert(notices.includes(copy['Sign in required']));
		assert(!notices.some(value => value.includes('PRIVATE_')));
		pass(locale + ': localized follow/unfollow/pending/success/error/guest feedback preserves exact target and writes');
	}
	await act(async () => root.unmount()); host.remove(); router.locale = 'en';
}
async function main() {
	for (const bad of [undefined, '', ['a'.repeat(24)], 'bad', ' '.repeat(24)]) assert.equal(publicMemberId(bad), null);
	assert.equal(publicMemberId(id), id);
	assert.equal(publicMemberId(id.toUpperCase()), id);
	assert.equal(publicMemberCategory(undefined, 'USER'), 'articles');
	assert.equal(publicMemberCategory('programs', 'USER'), 'articles');
	assert.equal(publicMemberCategory('bad', 'TRAINER'), 'programs');
	for (const category of ['articles', 'followers', 'followings']) assert.equal(publicMemberCategory(category, 'USER'), category);
	pass('identifier and role-aware category contracts');
	for (width of [1440, 1024, 390]) for (const role of ['TRAINER', 'USER']) {
		device = width === 390 ? 'mobile' : 'desktop'; reset(role);
		const doc = documentOf();
		assert(doc.querySelector('#public-member-page h1'));
		assert.equal(doc.querySelector('.public-member-tabs [aria-current]').textContent, role === 'TRAINER' ? 'Programs' : 'Articles');
		assert(!doc.body.textContent.includes('MOBILE'));
		for (const secret of ['PRIVATE_PHONE', 'PRIVATE_ADDRESS', 'PRIVATE_TOKEN', 'Listing title', 'Date Published']) assert(!doc.body.textContent.includes(secret));
		assert.equal(doc.querySelectorAll('h1').length, 1);
		assert.equal(doc.querySelectorAll('.header-basic').length, 0);
		assert(!queries.some(q => q.operation.includes('FOLLOWERS') || q.operation.includes('FOLLOWINGS')));
		pass(width + ' ' + role + ': real identity/content, truthful default and public fields only');
	}
	for (const category of ['followers', 'followings']) {
		reset('USER', category); const doc = documentOf();
		assert.equal(doc.querySelector('.public-member-tabs [aria-current]').getAttribute('href').includes(category), true);
		assert(doc.querySelector('.member-people'));
		assert.equal(queries.length, 2);
		const input = queries[1].options.variables.input;
		assert.deepEqual(input.search, category === 'followers' ? { followingId: id } : { followerId: id });
	}
	pass('public follow routes mount the shared direction-specific lists inside the approved shell');
	for (const kind of ['loading', 'error', 'unavailable', 'missing', 'invalid']) {
		reset();
		if (kind === 'loading') responses.GET_MEMBER = { loading: true };
		if (kind === 'error') responses.GET_MEMBER = { error: new Error('Fixture network failure') };
		if (kind === 'unavailable') responses.GET_MEMBER = {};
		if (kind === 'missing') router.query = {};
		if (kind === 'invalid') router.query.memberId = 'bad';
		const doc = documentOf();
		assert(!doc.querySelector('.public-member-tabs'));
		assert(doc.body.textContent.includes(kind === 'loading' ? 'Loading profile' : kind === 'error' ? 'We couldn’t load this page' : kind === 'missing' || kind === 'invalid' ? 'This link is invalid' : 'Profile unavailable'));
		if (kind === 'missing' || kind === 'invalid') assert(queries[0].options.skip);
		pass('profile ' + kind + ' state');
	}
	for (const [Component, operation, noun] of [[Programs, 'GET_PROGRAMS', 'programs'], [Articles, 'GET_BOARD_ARTICLES', 'articles']]) {
		for (const kind of ['loading', 'error', 'empty']) {
			reset(); responses[operation] = kind === 'loading' ? { loading: true } : kind === 'error' ? { error: new Error('Fixture error') } : {};
			const doc = documentOf(Component, { memberId: id });
			assert(doc.body.textContent.includes(kind === 'loading' ? 'Loading ' + noun : kind === 'error' ? 'couldn’t load' : 'No public ' + noun));
			if (kind !== 'empty') assert(!doc.body.textContent.includes('No public'));
			const query = queries.find(q => q.operation === operation);
			assert.equal(query.options.variables.input.search.memberId, id); assert.equal(query.options.skip, false);
		}
		reset(); documentOf(Component, { memberId: '' }); assert(queries[0].options.skip);
		pass(noun + ': target-ready queries, loading/error/empty and missing-target skip');
	}
	const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
	reset();
	const view = async props => act(async () => { root.render(React.createElement(Menu, { member, refreshing: false, onFollowChange: async () => refetches.push('profile'), ...props })); });
	user._id = id; await view(); assert(!host.querySelector('button')); assert.equal(host.querySelector('.public-member-account').getAttribute('href'), '/mypage');
	pass('self profile has account link and no Follow/Unfollow');
	user._id = other; await view();
	await act(async () => host.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true })));
	assert.equal(mutations[0].operation, 'SUBSCRIBE'); assert.equal(mutations[0].variables.input, id); assert.deepEqual(refetches, ['profile']);
	await view({ member: { ...member, meFollowed: [{ myFollowing: true }] } });
	await act(async () => host.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true })));
	assert.equal(mutations[1].operation, 'UNSUBSCRIBE');
	pass('other member follow/unfollow uses exact target and refetches authoritative profile');
	user._id = ''; await view(); const before = mutations.length;
	await act(async () => host.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true })));
	assert.equal(mutations.length, before); assert(notices.includes('Please login first!'));
	pass('guest follow preserves sign-in requirement without mutation');
	user._id = other; let finish;
	await view({ onFollowChange: () => new Promise(resolve => { finish = resolve; }) });
	await act(async () => host.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true })));
	assert(host.querySelector('button').disabled); assert.equal(host.querySelector('button').getAttribute('aria-busy'), 'true');
	await act(async () => finish());
	await act(async () => host.querySelector('img').dispatchEvent(new Event('error')));
	assert.equal(host.querySelector('img').getAttribute('src'), '/img/profile/defaultUser.svg');
	pass('pending follow is disabled; failed avatar recovers locally');
	reset('USER', 'programs'); await act(async () => root.render(React.createElement(Page)));
	assert(replacements.some(r => r.query.category === 'articles'));
	pass('inapplicable USER category normalizes with preserved member ID');
	const pagination = host.querySelector('button[aria-label="Go to page 2"]'); assert(pagination);
	await act(async () => pagination.dispatchEvent(new MouseEvent('click', { bubbles: true })));
	assert(queries.some(q => q.operation === 'GET_BOARD_ARTICLES' && q.options.variables.input.page === 2 && q.options.variables.input.search.memberId === id));
	const like = host.querySelector('button[aria-label^="Like article"]'); assert(like);
	await act(async () => like.dispatchEvent(new MouseEvent('click', { bubbles: true })));
	assert(mutations.some(m => m.operation === 'LIKE_TARGET_BOARD_ARTICLE' && m.variables.input === article._id));
	pass('article pagination and like behavior retain member filtering and article identity');
	reset('TRAINER'); await act(async () => root.render(React.createElement(Page)));
	await act(async () => host.querySelector('button[aria-label="Go to page 2"]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
	assert(queries.some(q => q.operation === 'GET_PROGRAMS' && q.options.variables.input.page === 2 && q.options.variables.input.search.memberId === id));
	assert(host.querySelector('.discovery-card-title a').getAttribute('href').startsWith('/program/detail?id='));
	pass('program pagination retains target filtering and public detail destinations');
	await act(async () => root.unmount()); host.remove();
	const file = 'libs/components/common/CommunityCard.tsx';
	const head = execFileSync('git', ['show', 'HEAD:' + file], { cwd: base, encoding: 'utf8' });
	const OriginalCard = load(file, { [path.resolve(base, file)]: head }).default;
	for (device of ['desktop', 'mobile']) for (const size of ['small', 'normal']) {
		const props = { boardArticle: article, likeArticleHandler: () => {}, size };
		assert.equal(renderToStaticMarkup(React.createElement(CommunityCard, props)), renderToStaticMarkup(React.createElement(OriginalCard, props)));
	}
	pass('CommunityCard default desktop/mobile output is byte-identical to HEAD');
	const layoutFile = 'libs/components/layout/LayoutBasic.tsx';
	const layout = load(layoutFile).default;
	const headLayout = execFileSync('git', ['show', 'HEAD:' + layoutFile], { cwd: base, encoding: 'utf8' });
	const originalLayout = load(layoutFile, { [path.resolve(base, layoutFile)]: headLayout }).default;
	const content = () => React.createElement('div', null, 'Unchanged surface');
	const entries = ['/program', '/program/detail', '/gym', '/gym/detail', '/trainer', '/trainer/detail', '/community', '/community/detail', '/help', '/account/join', '/about', '/cs'];
	for (const category of [undefined, 'myProfile', 'myBookings', 'myFavorites', 'writeArticle', 'editArticle', 'myArticles', 'trainerApplication', 'trainerDashboard', 'myPrograms', 'addProgram', 'gymAccess', 'trainerReservations', 'trainerSchedule']) entries.push(['/mypage', category]);
	let comparisons = 0;
	for (const role of ['', 'USER', 'TRAINER', 'ADMIN']) for (const entry of entries) for (width of [1440, 1024, 390]) {
		user = { _id: role ? id : '', memberType: role, memberStatus: 'ACTIVE' }; device = width === 390 ? 'mobile' : 'desktop';
		const [pathname, category] = Array.isArray(entry) ? entry : [entry, undefined]; router.pathname = pathname; router.query = category ? { category } : {};
		assert.equal(renderToStaticMarkup(React.createElement(layout(content))), renderToStaticMarkup(React.createElement(originalLayout(content))), pathname + ' ' + category + ' ' + role + ' ' + width); comparisons++;
	}
	pass(comparisons + ' unrelated layout/role/viewport outputs unchanged, excluding the two intentional My Page follow routes');
	await localizationChecks();
	console.log(checks + ' Public Member validation groups passed.');
	console.log(knownSsrWarnings + ' expected MUI/JSDOM server-render useLayoutEffect warnings counted.');
}
main().then(() => dom.window.close()).catch(error => { console.error(error); dom.window.close(); process.exitCode = 1; });
