// Real Community components with an owned in-memory transport; no HTTP or database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const base = path.resolve(__dirname, '..');
const viewerId = 'a'.repeat(24), authorId = 'b'.repeat(24), articleId = 'c'.repeat(24), commentId = 'd'.repeat(24);

async function main() {
	const dom = new JSDOM('<div id="root"></div>', { url: 'https://gymflow.test/community' });
	Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
		Node: dom.window.Node, MouseEvent: dom.window.MouseEvent, IS_REACT_ACT_ENVIRONMENT: true });
	const originalFetch = global.fetch;
	global.fetch = async () => { throw new Error('Live HTTP is forbidden in this navigation test'); };
	window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
	const React = require('react');
	const { createRoot } = require('react-dom/client');
	const { act, Simulate } = require('react-dom/test-utils');
	const mui = require('@mui/material');
	const root = createRoot(document.getElementById('root'));
	let width = 390, device = 'mobile', viewer = { _id: '', memberType: 'USER', memberStatus: 'ACTIVE' };
	let author, queries = [], mutations = [], navigations = [], serial = 0, checks = 0;
	let confirmAllowed = true;
	const confirmations = [], successMessages = [];
	const dialogResources = Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale,
		{ dialogs: JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, 'dialogs.json'), 'utf8')) },
	]));
	const dialogI18n = require('i18next').createInstance();
	await dialogI18n.init({ resources: dialogResources, lng: 'en', initImmediate: false });
	const router = { pathname: '/community', locale: 'en', isReady: true, query: {},
		push: async (...args) => { navigations.push(args); return true; } };
	const store = { userVar: () => viewer, authReadyVar: () => true, authErrorVar: () => '' };
	const operations = new Proxy({}, { get: (_, name) => name });
	const article = () => ({ _id: articleId, memberId: author?._id || '', memberData: author,
		articleCategory: 'TIP', articleStatus: 'ACTIVE', articleTitle: 'A sustainable training routine',
		articleContent: '<p>Practical training advice.</p>', articleImage: '', articleViews: 12,
		articleLikes: 2, articleComments: 6, createdAt: '2026-11-01T00:00:00Z', meLiked: [] });
	const comment = () => ({ _id: commentId, memberId: author?._id || '', memberData: author,
		articleId, commentStatus: 'ACTIVE', commentContent: 'A helpful training perspective.', createdAt: '2026-11-02T00:00:00Z' });
	const response = (operation) => operation === 'GET_BOARD_ARTICLES'
		? { getBoardArticles: { list: [article()], metaCounter: [{ total: 13 }] } }
		: operation === 'GET_BOARD_ARTICLE' ? { getBoardArticle: article() }
		: { getComments: { list: [comment()], metaCounter: [{ total: 6 }] } };
	const mocks = {
		'next/router': { useRouter: () => router },
		'next/link': { __esModule: true, default: ({ href, passHref, shallow, scroll, children, ...props }) =>
			React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query) }, children) },
		'next/dynamic': { __esModule: true, default: () => ({ markdown }) => React.createElement('div', null, markdown) },
		'next-i18next': { useTranslation: namespace => ({ t: namespace === 'dialogs' ? dialogI18n.getFixedT(router.locale, 'dialogs') : key => key, i18n: { language: router.locale } }) },
		'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
		'@mui/material': { ...mui, useMediaQuery: () => width < 768 },
		'@apollo/client': {
			useReactiveVar: variable => variable(),
			useQuery: (operation, options) => {
				const key = JSON.stringify(options.variables);
				queries.push({ operation, variables: options.variables, skip: options.skip });
				React.useEffect(() => { if (!options.skip) options.onCompleted?.(response(operation)); }, [operation, key, options.skip]);
				return { data: response(operation), loading: false,
					refetch: async variables => { queries.push({ operation, variables, refetch: true }); return { data: response(operation) }; } };
			},
			useMutation: operation => [async options => { mutations.push({ operation, ...options }); return { data: {} }; }, { loading: false }],
		},
	};
	function load(file, cache = new Map()) {
		file = path.resolve(base, file);
		if (cache.has(file)) return cache.get(file);
		if (file === path.join(base, 'apollo/store.ts')) return store;
		if (/apollo[\\/]user[\\/](query|mutation)\.ts$/.test(file)) return operations;
		if (file === path.join(base, 'libs/hooks/useDeviceDetect.tsx')) return { __esModule: true, default: () => device };
		if (file === path.join(base, 'libs/components/layout/LayoutBasic.tsx')) return { __esModule: true, default: Component => Component };
		if (file === path.join(base, 'libs/config.ts')) return { REACT_APP_API_URL: 'https://gymflow.test', Messages: { error2: 'Please sign in' } };
		if (file === path.join(base, 'libs/sweetAlert.ts')) return {
			sweetConfirmAlert: async (message, controls) => { confirmations.push({ message, controls }); return confirmAllowed; },
			sweetMixinErrorAlert: async () => true,
			sweetMixinSuccessAlert: async message => { successMessages.push(message); },
			sweetTopSmallSuccessAlert: async () => true,
		};
		const module = { exports: {} };
		cache.set(file, module.exports);
		const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file,
			compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
		vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
			if (Object.hasOwn(mocks, name)) return mocks[name];
			if (!name.startsWith('.')) return require(name);
			const target = path.resolve(path.dirname(file), name);
			return load(fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx', cache);
		}, module, module.exports);
		return module.exports;
	}
	const { communityMemberHref } = load('libs/article.ts');
	const Listing = load('pages/community/index.tsx').default;
	const Detail = load('pages/community/detail.tsx').default;
	const pass = name => { checks++; console.log('PASS ' + name); };
	const render = async (Component, detail = false) => {
		router.pathname = detail ? '/community/detail' : '/community';
		router.query = detail ? { id: articleId, articleCategory: 'TIP' } : { page: '2', articleCategory: 'TIP' };
		await act(async () => root.render(React.createElement(Component, { ...Component.defaultProps, key: ++serial })));
	};
	const identity = (selector, expected) => {
		const node = document.querySelector(selector);
		assert(node, selector);
		assert.equal(node.tagName, expected ? 'A' : 'SPAN', selector);
		assert.equal(node.getAttribute('href'), expected ?? null, selector);
		assert.equal(node.querySelector('a, button, input, textarea, select'), null, 'Author links never contain another interactive control');
		if (expected) { node.focus(); assert.equal(document.activeElement, node); assert.equal(node.tabIndex, 0); }
	};
	try {
		for (const mobile of [false, true]) {
			for (const role of ['USER', 'TRAINER', 'ADMIN', undefined]) {
				assert.equal(communityMemberHref(authorId, role, mobile, viewerId), role === 'TRAINER' ? `/trainer/detail?trainerId=${authorId}` : `/member?memberId=${authorId}`);
				assert.equal(communityMemberHref(viewerId, role, mobile, viewerId), role === 'TRAINER' ? `/trainer/detail?trainerId=${viewerId}` : '/mypage');
				for (const invalid of [undefined, null, '', 'other', ' ', 'g'.repeat(24), authorId + '&category=bad', authorId + '/'])
					assert.equal(communityMemberHref(invalid, role, mobile, viewerId), undefined);
			}
			assert.equal(communityMemberHref(authorId.toUpperCase(), 'USER', mobile, ''), `/member?memberId=${authorId}`);
			assert.equal(communityMemberHref(viewerId.toUpperCase(), 'USER', mobile, viewerId), '/mypage');
		}
		pass('destination matrix preserves trainer/self behavior, rejects malformed IDs and normalizes valid IDs');
		for (width of [390, 768, 1024, 1440]) for (device of ['desktop', 'mobile']) {
			for (const role of ['USER', 'TRAINER']) for (const relationship of ['guest', 'other', 'self']) {
				viewer = { _id: relationship === 'guest' ? '' : viewerId, memberType: 'USER', memberStatus: 'ACTIVE' };
				const id = relationship === 'self' ? viewerId : authorId;
				author = { _id: id, memberType: role, memberNick: 'Author', memberFullName: 'Community Author' };
				const expected = role === 'TRAINER' ? `/trainer/detail?trainerId=${id}` : relationship === 'self' ? '/mypage' : `/member?memberId=${id}`;
				await render(Listing);
				identity('.community-story-byline > :first-child', expected);
				assert.equal(document.querySelector('.community-story h3 a').getAttribute('href'), `/community/detail?articleCategory=TIP&id=${articleId}`);
				await render(Detail, true);
				identity('.article-byline .article-author', expected);
				identity('.article-comment .article-author', expected);
				assert(document.querySelector('.article-comment-content').textContent.includes('helpful training'));
			}
			pass(`${width}px / ${device} UA: listing, article and comment USER/TRAINER/guest/self links and focus semantics`);
		}
		for (const invalid of [undefined, 'invalid']) {
			author = { _id: invalid, memberType: 'TRAINER', memberNick: 'Author' };
			await render(Listing); identity('.community-story-byline > :first-child', undefined);
			await render(Detail, true);
			assert.equal(document.querySelector('.article-byline a.article-author'), null);
			identity('.article-comment .article-author', undefined);
		}
		pass('missing/malformed author IDs never produce listing, article or comment destinations');
		viewer = { _id: viewerId, memberType: 'USER', memberStatus: 'ACTIVE' };
		author = { _id: authorId, memberType: 'USER', memberNick: 'Author' };
		await render(Listing);
		await act(async () => document.querySelector('.community-story-like').click());
		assert(mutations.some(value => value.operation === 'LIKE_TARGET_BOARD_ARTICLE' && value.variables.input === articleId));
		assert(queries.some(value => value.refetch && value.variables.input.page === 2 && value.variables.input.search.articleCategory === 'TIP'));
		await act(async () => document.querySelector('button[aria-label="Community discovery.Go to page"]').click());
		assert(navigations.some(([href]) => href.pathname === '/community' && href.query.articleCategory === 'TIP' && href.query.page === 1));
		await render(Detail, true);
		await act(async () => document.querySelector('.article-like').click());
		const input = document.querySelector('.article-comment-form textarea');
		await act(async () => Simulate.change(input, { target: { value: 'A useful perspective.' } }));
		await act(async () => Simulate.submit(document.querySelector('.article-comment-form')));
		assert(mutations.some(value => value.operation === 'CREATE_COMMENT' && value.variables.input.articleId === articleId && value.variables.input.commentContent === 'A useful perspective.'));
		assert(queries.some(value => value.operation === 'GET_COMMENTS' && value.variables.input.search.articleId === articleId && value.variables.input.limit === 5));
		pass('listing likes/category pagination and article likes/comments retain their existing handlers and variables');
		for (const locale of ['en', 'kr', 'ru']) for (const viewport of [390, 1440]) {
			router.locale = locale;
			width = viewport; device = width === 390 ? 'mobile' : 'desktop';
			viewer = { _id: viewerId, memberType: 'USER', memberStatus: 'ACTIVE' };
			author = { _id: viewerId, memberType: 'USER', memberNick: 'Owner' };
			await render(Detail, true);
			const labels = dialogResources[locale].dialogs;
			const remove = () => document.querySelector('button[aria-label="Article detail.Delete comment"]');
			assert(remove());
			const before = mutations.length, beforeReads = queries.filter(value => value.refetch).length;
			confirmAllowed = false;
			await act(async () => remove().click());
			assert.equal(mutations.length, before);
			assert.equal(queries.filter(value => value.refetch).length, beforeReads);
			assert.deepEqual(confirmations.at(-1), { message: labels['Delete comment'], controls: { Confirm: labels.Confirm, Cancel: labels.Cancel } });
			confirmAllowed = true;
			await act(async () => remove().click());
			assert.equal(mutations.length, before + 1);
			assert.deepEqual(mutations.at(-1), { operation: 'UPDATE_COMMENT', variables: { input: { _id: commentId, commentStatus: 'DELETE' } } });
			assert.equal(successMessages.at(-1), 'Successfully deleted!');
			assert.equal(queries.filter(value => value.refetch).length, beforeReads + 2);
			author = { _id: authorId, memberType: 'USER', memberNick: 'Other author' };
			await render(Detail, true);
			assert.equal(remove(), null);
			pass(locale + ' / ' + width + 'px: owner-only delete, localized confirmation/controls, cancel no-write, exact confirmed mutation and unchanged success');
		}
		console.log(`${checks} Community author navigation groups passed. No HTTP/database access.`);
	} finally {
		await act(async () => root.unmount()); dom.window.close(); global.fetch = originalFetch;
	}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
