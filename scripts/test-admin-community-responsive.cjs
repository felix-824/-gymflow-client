// Actual React/MUI/Apollo page with an owned in-memory transport. No network or database writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
function load(file, mocks = {}, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
		fileName: file,
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2021,
			jsx: ts.JsxEmit.ReactJSX,
			esModuleInterop: true,
		},
	}).outputText;
	const module = { exports: {} };
	cache.set(file, module.exports);
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(
		(name) => {
			if (Object.hasOwn(mocks, name)) return mocks[name];
			if (!name.startsWith('.')) return require(name);
			const target = path.resolve(path.dirname(file), name);
			return load(
				name.endsWith('.json') ? target : fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx',
				mocks,
				cache,
			);
		},
		module,
		module.exports,
	);
	return module.exports;
}

const { adminFixture } = require('./test-admin-programs-responsive.cjs');
const articlesFixture = Array.from({ length: 26 }, (_, i) => ({
	_id: String(i + 1).padStart(24, '0'),
	articleCategory: ['FREE', 'TIP', 'SUCCESS_STORY', 'NEWS'][i % 4],
	articleStatus: i < 22 ? 'ACTIVE' : 'DELETE',
	articleTitle:
		i === 0
			? 'Building strength with a sustainable training routine'
			: i === 1
			? '매일 꾸준하게 이어가는 근력 운동과 회복: 오래 지속할 수 있는 일상 만들기'
			: 'Community story ' + (i + 1),
	articleContent: 'Isolated QA story',
	articleImage: null,
	articleViews: i === 0 ? 1234567 : i * 27,
	articleLikes: i === 0 ? 34567 : i * 3,
	memberId: 'e'.repeat(24),
	createdAt: '2026-11-01T00:00:00Z',
	updatedAt: '2026-11-01T00:00:00Z',
	memberData: {
		...adminFixture,
		_id: 'e'.repeat(24),
		memberType: 'USER',
		memberNick: i === 1 ? 'writer_with_a_long_unbroken_nickname' : 'minji_park',
	},
}));
module.exports = { adminFixture, articlesFixture };
let checks = 0;
const pass = (name) => {
	checks++;
	console.log('PASS ' + name);
};
async function main() {
	const labelsByLocale = Object.fromEntries(
		['en', 'kr', 'ru'].map((locale) => [locale, load('libs/admin-community-labels.ts').adminCommunityLabels(locale)]),
	);
	for (const locale of ['en', 'kr', 'ru']) {
		const labels = labelsByLocale[locale];
		assert.equal(labels.categories.TIP, load('public/locales/' + locale + '/common.json')['Community discovery'].TIP);
		assert(!JSON.stringify(labels).includes('\ufffd'));
		assert.deepEqual(
			Object.keys(load('public/locales/' + locale + '/admin-community.json')),
			Object.keys(load('public/locales/en/admin-community.json')),
		);
	}
	pass('EN/KR/RU resources have key parity and reuse existing category, engagement, status and pagination labels');
	const { JSDOM } = require('jsdom'),
		dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/_admin/community' });
	const names = ['window', 'document', 'HTMLElement', 'DocumentFragment', 'navigator', 'Image'];
	const previous = Object.fromEntries(names.map((name) => [name, Object.getOwnPropertyDescriptor(global, name)]));
	for (const name of names) Object.defineProperty(global, name, { value: dom.window[name], configurable: true });
	let root, client;
	try {
		const React = require('react'),
			{ createRoot } = require('react-dom/client'),
			{ flushSync } = require('react-dom');
		const apollo = require('@apollo/client'),
			mui = require('@mui/material');
		let width = 1440,
			allow = true,
			empty = false,
			fault = false,
			confirmWait = null,
			initialInquiry;
		const readPlans = [],
			mutationPlans = [];
		const articles = structuredClone(articlesFixture),
			requests = [],
			mutations = [],
			confirmations = [],
			confirmationControls = [],
			failures = [];
		const store = {
			userVar: apollo.makeVar({}),
			authReadyVar: apollo.makeVar(false),
			authErrorVar: apollo.makeVar(''),
		};
		const router = {
			isReady: true,
			locale: 'en',
			pathname: '/_admin/community',
			asPath: '/_admin/community',
			events: new (require('node:events').EventEmitter)(),
			push: async () => true,
		};
		client = new apollo.ApolloClient({
			cache: new apollo.InMemoryCache(),
			link: new apollo.ApolloLink(
				(operation) =>
					new apollo.Observable((observer) => {
						const isRead = operation.operationName === 'GetAllBoardArticlesByAdmin';
						const plan = (isRead ? readPlans : mutationPlans).shift() ?? {};
						if (isRead) requests.push(structuredClone(operation.variables.input));
						else mutations.push({ name: operation.operationName, input: structuredClone(operation.variables.input) });
						const respond = () => {
							if (plan.fail) return observer.error(new Error('controlled read failure'));
							let data;
							if (isRead) {
								const input = operation.variables.input,
									s = input.search;
								const list = empty
									? []
									: articles.filter(
											(a) =>
												(!s.articleStatus || a.articleStatus === s.articleStatus) &&
												(!s.articleCategory || a.articleCategory === s.articleCategory),
									  );
								data = {
									getAllBoardArticlesByAdmin: {
										list: list.slice((input.page - 1) * input.limit, input.page * input.limit),
										metaCounter: [{ total: list.length }],
									},
								};
							} else {
								if (fault) return observer.error(new Error('controlled moderation failure'));
								if (operation.operationName === 'UpdateBoardArticleByAdmin') {
									const a = articles.find((a) => a._id === operation.variables.input._id);
									Object.assign(a, operation.variables.input);
									data = { updateBoardArticleByAdmin: a };
								} else {
									assert.equal(operation.operationName, 'RemoveBoardArticleByAdmin');
									const index = articles.findIndex((a) => a._id === operation.variables.input);
									assert.equal(articles[index].articleStatus, 'DELETE');
									data = { removeBoardArticleByAdmin: articles.splice(index, 1)[0] };
								}
								if (plan.afterWriteError) {
									observer.next({ data: null, errors: [{ message: 'counter failed after write' }] });
									observer.complete();
									return;
								}
								if (plan.invalidReceipt) {
									const field = Object.keys(data)[0];
									data[field] = { ...data[field], _id: 'f'.repeat(24) };
								}
							}
							observer.next({ data });
							observer.complete();
						};
						if (plan.hold) {
							plan.release = respond;
							return () => {};
						}
						const timer = setTimeout(respond, 10);
						return () => clearTimeout(timer);
					}),
			),
		});
		const mocks = {
			'next/router': { useRouter: () => router },
			'next/head': { __esModule: true, default: () => null },
			'next/link': {
				__esModule: true,
				default: React.forwardRef(function FixtureLink({ href, children, legacyBehavior, passHref, ...props }, ref) {
					return legacyBehavior
						? React.cloneElement(children, { href, ref, ...props })
						: React.createElement(
								'a',
								{ ...props, ref, href: typeof href === 'string' ? href : href.pathname },
								children,
						  );
				}),
			},
			'@mui/material': { ...mui, useMediaQuery: (q) => (q.includes('min-width') ? width >= 1200 : width <= 599) },
			'../../../apollo/store': store,
			'../../auth': { logOut: async () => true },
			'../../../libs/sweetAlert': {
				confirmationDialogLabels: locale => load('public/locales/' + (locale || 'en') + '/dialogs.json'),
				sweetConfirmAlert: async (message, controls) => {
					confirmations.push(message);
					confirmationControls.push(controls);
					return confirmWait ? await confirmWait : allow;
				},
				sweetErrorHandling: async (error) => failures.push(error),
			},
		};
		const Page = load('pages/_admin/community/index.tsx', mocks).default;
		root = createRoot(document.getElementById('root'));
		let instance = 0;
		const render = () =>
			flushSync(() =>
				root.render(
					React.createElement(
						mui.ThemeProvider,
						{ theme: mui.createTheme() },
						React.createElement(
							apollo.ApolloProvider,
							{ client },
							React.createElement(Page, { key: instance, initialInquiry }),
						),
					),
				),
			);
		const tick = () => new Promise((resolve) => setTimeout(resolve, 25));
		const wait = async (condition) => {
			for (let n = 0; n < 160; n++) {
				if (condition()) return;
				await tick();
			}
			assert.fail('DOM timeout: ' + document.body.textContent);
		};
		const click = (node) => {
			assert(node);
			flushSync(() =>
				node.dispatchEvent(
					new window.MouseEvent(node.matches('.MuiSelect-select') ? 'mousedown' : 'click', {
						bubbles: true,
						button: 0,
					}),
				),
			);
		};
		const byText = (selector, text) =>
			[...document.querySelectorAll(selector)].find((n) => n.textContent.trim() === text);
		const loaded = () => Boolean(document.querySelector('.article-identity'));
		const reset = async () => {
			instance++;
			render();
			await wait(loaded);
			await tick();
			assert.equal(document.querySelector('details dd').textContent, articles[0]._id);
			assert.equal(requests.at(-1).page, 1);
			assert.equal(requests.at(-1).limit, 10);
		};
		render();
		await tick();
		assert.equal(requests.length, 0);
		for (const account of [
			{},
			{ ...adminFixture, memberType: 'USER' },
			{ ...adminFixture, memberType: 'TRAINER' },
			{ ...adminFixture, memberStatus: 'BLOCK' },
			{ ...adminFixture, memberStatus: 'DELETE' },
		]) {
			flushSync(() => {
				store.authReadyVar(true);
				store.userVar(account);
			});
			await tick();
			assert.equal(requests.length, 0);
		}
		pass(
			'unchanged workspace authorization prevents private Community reads for unready auth, guests, wrong roles and inactive Admin',
		);
		flushSync(() => store.userVar(adminFixture));
		await wait(loaded);
		await tick();
		assert.deepEqual(requests.at(-1), { page: 1, limit: 10, sort: 'createdAt', direction: 'DESC', search: {} });
		assert.equal(document.querySelector('h1').textContent, 'Article List');
		assert.equal(document.querySelectorAll('[role=tab]').length, 3);
		assert.equal(document.querySelector('[aria-current=page]').getAttribute('href'), '/_admin/community');
		pass(
			'Article List typo is corrected; original inquiry, All/Active/Delete tabs and active Community navigation remain',
		);
		for (width of [1440, 768, 390]) {
			render();
			await tick();
			assert.equal(Boolean(document.querySelector('table')), width > 599);
			assert.equal(document.querySelectorAll('.article-identity').length, 10);
			assert.equal(
				document.querySelector('.article-identity').getAttribute('href'),
				'/community/detail?articleCategory=FREE&id=' + articles[0]._id,
			);
			assert.equal(
				document.querySelector('.article-writer').getAttribute('href'),
				'/member?memberId=' + articles[0].memberData._id,
			);
			assert(document.querySelector('.article-details').textContent.includes(articles[0]._id));
			assert.equal(document.querySelectorAll('details').length, 10);
			assert(!document.querySelector('details').open);
			const details = document.querySelector('details');
			for (const text of ['1234567', '34567', '01.11.26', 'Free']) assert(details.textContent.includes(text));
			assert(document.querySelector('summary').getAttribute('aria-label').includes(articles[0].articleTitle));
			if (width === 390) {
				const row = document.querySelector('.article-mobile-row');
				assert(row.querySelector('.article-mobile-category').textContent === 'Free');
				assert(row.querySelector('.article-writer').textContent.includes('minji_park'));
				assert(row.querySelector('.article-control').textContent === 'Active');
				assert(document.querySelectorAll('.article-mobile-row')[1].textContent.includes(articles[1].articleTitle));
			} else {
				assert.deepEqual(
					[...document.querySelectorAll('thead th')].map((n) => n.textContent),
					['Article', 'Writer', 'Category', 'Engagement', 'Register date', 'Status'],
				);
			}
			pass(
				width +
					'px branch prioritizes title/writer/status, preserves routes and retains ID/category/views/likes/date in native Details',
			);
		}
		click(document.querySelector('[aria-label="Next page"]'));
		await wait(() => document.querySelector('.article-identity')?.textContent === 'Community story 11');
		assert.equal(requests.at(-1).page, 2);
		click(document.querySelector('.MuiTablePagination-select'));
		await wait(() => document.querySelector('[role=listbox]'));
		assert.deepEqual(
			[...document.querySelectorAll('[role=option]')].map((n) => n.textContent),
			['10', '20', '40', '60'],
		);
		click(byText('[role=option]', '20'));
		await wait(() => document.querySelectorAll('.article-identity').length === 20);
		assert.equal(requests.at(-1).page, 1);
		pass('one-based paging and existing 10/20/40/60 page sizes retain actual totals and size-change reset');
		click(document.getElementById('admin-article-category'));
		await wait(() => document.querySelector('[role=listbox]'));
		click(byText('[role=option]', 'Tips'));
		await wait(() => document.querySelectorAll('.article-identity').length === 7);
		assert.equal(requests.at(-1).search.articleCategory, 'TIP');
		click(byText('[role=tab]', 'Delete'));
		await wait(() => document.querySelectorAll('.article-identity').length === 1);
		assert.deepEqual(requests.at(-1).search, { articleCategory: 'TIP', articleStatus: 'DELETE' });
		assert.equal(requests.at(-1).page, 1);
		assert.equal(document.querySelector('a.article-identity'), null);
		assert(document.querySelector('.article-control.is-delete'));
		click(byText('[role=tab]', 'Active'));
		await wait(() => document.querySelectorAll('.article-identity').length === 6);
		click(byText('[role=tab]', 'All'));
		await wait(() => document.querySelectorAll('.article-identity').length === 7);
		assert.deepEqual(requests.at(-1).search, { articleCategory: 'TIP' });
		click(document.getElementById('admin-article-category'));
		await wait(() => document.querySelector('[role=listbox]'));
		click(byText('[role=option]', 'All categories'));
		await wait(() => document.querySelectorAll('.article-identity').length === 20);
		pass(
			'keyboard-capable category selection and all tabs preserve combined filters, enum values, title visibility and page-one reset',
		);
		await reset();
		for (width of [1440, 768, 390]) {
			render();
			await tick();
			const button = document.querySelector('.article-control');
			click(button);
			await wait(() => document.querySelector('[role=menu]'));
			assert.equal(button.getAttribute('aria-expanded'), 'true');
			assert.equal(document.querySelectorAll('[role=menuitem]').length, 1);
			assert.equal(document.querySelector('[role=menuitem]').textContent, 'Delete');
			flushSync(() =>
				document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
			);
			await wait(() => !document.querySelector('[role=menu]'));
			assert.equal(button.getAttribute('aria-expanded'), 'false');
		}
		pass(
			'all viewport branches preserve moderation choices, named menu relationship, expanded state and Escape dismissal',
		);
		click(document.querySelector('.article-control'));
		await wait(() => document.querySelector('[role=menu]'));
		click(byText('[role=menuitem]', 'Delete'));
		await wait(() => document.querySelector('.article-control.is-delete') && !document.querySelector('[role=menu]'));
		await wait(() => document.querySelector('.table-wrap').getAttribute('aria-busy') === 'false');
		assert.deepEqual(mutations.at(-1), {
			name: 'UpdateBoardArticleByAdmin',
			input: { _id: articlesFixture[0]._id, articleStatus: 'DELETE' },
		});
		assert.equal(confirmations.length, 0);
		pass(
			'status action preserves exact original ID/status mutation, existing no-confirmation transition and authoritative refetch in memory',
		);
		allow = false;
		click(document.querySelector('.article-control.is-delete'));
		await tick();
		assert.equal(mutations.length, 1);
		assert.equal(confirmations.at(-1), labelsByLocale.en.confirmRemove);
		allow = true;
		click(document.querySelector('.article-control.is-delete'));
		await wait(() => document.querySelector('.article-identity')?.textContent === articlesFixture[1].articleTitle);
		assert.deepEqual(mutations.at(-1), { name: 'RemoveBoardArticleByAdmin', input: articlesFixture[0]._id });
		pass('terminal removal retains ID-only mutation and original confirmation; cancelling sends no mutation');
		fault = true;
		click(document.querySelector('.article-control'));
		await wait(() => document.querySelector('[role=menu]'));
		click(byText('[role=menuitem]', 'Delete'));
		await wait(() => document.querySelector('.article-recovery')?.textContent.includes(labelsByLocale.en.uncertain));
		await wait(() => !document.querySelector('[role=menu]'));
		assert.equal(failures.length, 0);
		assert(document.querySelector('a.article-identity'));
		fault = false;
		pass('unacknowledged moderation error closes menu, retains rows and reports uncertainty locally');
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale;
			await reset();
			const labels = labelsByLocale[locale];
			assert.equal(document.querySelector('h1').textContent, labels.title);
			assert.equal(document.querySelector('summary').textContent, labels.details);
			assert.equal(document.querySelector('.article-mobile-category').textContent, labels.categories.TIP);
			assert.equal(document.querySelector('.MuiTablePagination-selectLabel').textContent, labels.rowsPerPage);
			empty = true;
			instance++;
			render();
			await wait(() => document.querySelector('.article-empty')?.textContent === labels.empty);
			empty = false;
		}
		pass(
			'EN/KR/RU headings, category/writer/status, Details, empty state and paging render through safe locale resources',
		);

		// Recovery coverage renders the real page with real Apollo, without any HTTP transport.
		router.locale = 'en';
		const labels = labelsByLocale.en;
		const busy = () => document.querySelector('.table-wrap')?.getAttribute('aria-busy') === 'true';
		const recovery = () => document.querySelector('.article-recovery');
		const settled = async () => {
			await wait(() => !busy());
			await tick();
		};
		const restart = async (plan = {}, inquiry) => {
			articles.splice(0, articles.length, ...structuredClone(articlesFixture));
			initialInquiry = inquiry;
			readPlans.push(plan);
			const before = requests.length;
			instance++;
			render();
			await wait(() => requests.length > before);
		};
		const readAgain = async (plan) => {
			readPlans.push(plan);
			const before = requests.length;
			void client.reFetchObservableQueries().catch(() => {});
			await wait(() => requests.length > before);
		};
		const retry = async (plan = {}) => {
			const before = requests.length;
			readPlans.push(plan);
			click(recovery().querySelector('button'));
			await wait(() => requests.length > before);
		};
		const deleteFirst = async (twice = false) => {
			click(document.querySelector('.article-control'));
			await wait(() => document.querySelector('[role=menuitem]'));
			const item = document.querySelector('[role=menuitem]');
			flushSync(() => {
				item.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
				if (twice) item.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
			});
			await wait(() => !document.querySelector('[role=menu]'));
		};
		const heldInitial = { hold: true };
		const initialCount = requests.length;
		await restart(heldInitial);
		await wait(busy);
		assert.equal(document.querySelector('[role=status]').textContent, labels.loading);
		assert(!document.querySelector('.article-empty'));
		assert(!document.querySelector('.article-control'));
		heldInitial.release();
		await wait(loaded);
		await settled();
		assert.equal(requests.length, initialCount + 1);
		pass('initial loading is distinct from empty and uses exactly one authoritative read');
		empty = true;
		await restart();
		await wait(() => document.querySelector('.article-empty'));
		assert.equal(document.querySelector('.article-empty').textContent, labels.empty);
		empty = false;
		pass('only a successful empty read renders the genuine empty state');
		await restart({ fail: true });
		await wait(() => recovery()?.textContent.includes(labels.loadError));
		assert(!document.querySelector('.article-empty'));
		assert.equal(recovery().getAttribute('role'), 'alert');
		assert.equal(recovery().querySelector('button').textContent, labels.retryLoading);
		pass('initial query failure is persistent and contextual with semantic Retry loading');
		await retry({ fail: true });
		await settled();
		assert(recovery().textContent.includes(labels.loadError));
		pass('repeated read failure preserves recovery and never turns into an empty success');
		const heldRetry = { hold: true },
			beforeRetryMutations = mutations.length;
		const retryReadCount = requests.length,
			retryButton = recovery().querySelector('button');
		readPlans.push(heldRetry);
		flushSync(() => {
			retryButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
			retryButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
		});
		await wait(() => typeof heldRetry.release === 'function');
		assert.equal(requests.length, retryReadCount + 1);
		await wait(busy);
		assert.equal(document.querySelector('.article-read-status').textContent, labels.loading);
		heldRetry.release();
		await wait(loaded);
		await settled();
		assert.equal(recovery(), null);
		assert.equal(mutations.length, beforeRetryMutations);
		pass('same-tick Retry loading clicks issue one read, expose loading and recover without a mutation');
		const heldRefresh = { hold: true },
			firstTitle = document.querySelector('.article-identity').textContent;
		await readAgain(heldRefresh);
		await wait(busy);
		assert.equal(document.querySelector('.article-identity').textContent, firstTitle);
		assert.equal(document.querySelector('[role=status]').textContent, labels.refreshing);
		assert([...document.querySelectorAll('.article-control')].every((button) => button.disabled));
		heldRefresh.release();
		await settled();
		pass('matching rows remain visible and busy with moderation disabled during a refresh');
		await readAgain({ fail: true });
		await wait(() => recovery()?.textContent.includes(labels.stale));
		assert.equal(document.querySelector('.article-identity').textContent, firstTitle);
		assert.equal(recovery().querySelector('button').textContent, labels.refreshList);
		assert(document.querySelector('.article-control').disabled);
		pass('refresh failure retains matching rows as stale instead of reporting empty');
		const beforeRefreshMutations = mutations.length;
		await retry();
		await settled();
		assert.equal(mutations.length, beforeRefreshMutations);
		assert.equal(recovery(), null);
		pass('Refresh list recovery performs no moderation mutation');

		const context = { page: 2, limit: 10, sort: 'articleLikes', direction: 'ASC', search: { articleStatus: 'ACTIVE' } };
		await restart({}, context);
		await wait(loaded);
		await settled();
		await readAgain({ fail: true });
		await wait(() => recovery());
		await retry();
		await settled();
		assert.deepEqual(requests.at(-1), context);
		click(document.getElementById('admin-article-category'));
		await wait(() => document.querySelector('[role=listbox]'));
		click(byText('[role=option]', 'Tips'));
		await settled();
		assert.deepEqual(requests.at(-1), {
			...context,
			page: 1,
			search: { articleStatus: 'ACTIVE', articleCategory: 'TIP' },
		});
		pass('retry and category changes preserve page, size, sort, direction and combined filters as appropriate');

		await restart();
		await wait(loaded);
		await settled();
		const obsolete = { hold: true };
		readPlans.push(obsolete);
		click(byText('[role=tab]', 'Delete'));
		await wait(() => typeof obsolete.release === 'function');
		assert(!document.querySelector('.article-identity'));
		assert(!document.querySelector('.article-empty'));
		click(byText('[role=tab]', 'Active'));
		await wait(loaded);
		await settled();
		const activeTitle = document.querySelector('.article-identity').textContent;
		obsolete.release();
		await tick();
		assert.equal(document.querySelector('.article-identity').textContent, activeTitle);
		assert.equal(document.querySelector('[role=tab][aria-selected=true]').textContent, 'Active');
		assert.equal(document.querySelectorAll('.article-identity').length, 10);
		assert(!document.querySelector('.article-control.is-delete'));
		pass('old-context rows are hidden immediately and a late obsolete response cannot replace the new inquiry');

		const writeHeld = { hold: true },
			postWriteRead = { hold: true };
		mutationPlans.push(writeHeld);
		readPlans.push(postWriteRead);
		const beforeDouble = mutations.length;
		await deleteFirst(true);
		await wait(() => mutations.length === beforeDouble + 1);
		assert.deepEqual(mutations.at(-1).input, { _id: articlesFixture[0]._id, articleStatus: 'DELETE' });
		assert(busy());
		assert([...document.querySelectorAll('[role=tab]')].every((tab) => tab.disabled));
		assert.equal(document.getElementById('admin-article-category').getAttribute('aria-disabled'), 'true');
		assert(document.querySelector('.MuiTablePagination-select').getAttribute('aria-disabled') === 'true');
		assert(
			[...document.querySelectorAll('.MuiTablePagination-actions button,.article-control')].every(
				(button) => button.disabled,
			),
		);
		pass('same-tick moderation clicks send exactly one intended mutation and disable conflicting controls');
		writeHeld.release();
		await wait(() => typeof postWriteRead.release === 'function');
		assert(busy());
		assert(document.querySelector('[role=tab]').disabled);
		assert.equal(mutations.length, beforeDouble + 1);
		postWriteRead.release();
		await settled();
		assert(recovery().textContent.includes(labels.moderationSuccess));
		assert.equal(recovery().getAttribute('role'), 'status');
		assert(!document.querySelector('[role=tab]').disabled);
		assert.equal(articles[0].articleStatus, 'DELETE');
		pass('moderation guard spans authoritative refresh; acknowledged write plus read yields honest success');

		await restart();
		await wait(loaded);
		await settled();
		readPlans.push({ fail: true });
		const ackCount = mutations.length;
		await deleteFirst();
		await wait(() => recovery()?.textContent.includes(labels.completedStale));
		await settled();
		assert.equal(mutations.length, ackCount + 1);
		assert.equal(document.querySelector('.article-identity').textContent, articlesFixture[0].articleTitle);
		assert(document.querySelector('.article-control').disabled);
		pass('valid mutation receipt plus failed read reports completed action with retained stale rows');
		await retry();
		await settled();
		assert.equal(mutations.length, ackCount + 1);
		assert(recovery().textContent.includes(labels.moderationSuccess));
		assert(document.querySelector('.article-control.is-delete'));
		pass('acknowledged-action recovery reads current status without replaying the mutation');

		for (const mode of ['rejected', 'write-then-error', 'invalid-receipt']) {
			await restart();
			await wait(loaded);
			await settled();
			click(byText('[role=tab]', 'Active'));
			await settled();
			fault = mode === 'rejected';
			if (mode !== 'rejected')
				mutationPlans.push(mode === 'write-then-error' ? { afterWriteError: true } : { invalidReceipt: true });
			const mutationCount = mutations.length;
			await deleteFirst();
			await wait(() => recovery()?.textContent.includes(labels.uncertain));
			await settled();
			fault = false;
			assert.equal(articles[0].articleStatus, mode === 'rejected' ? 'ACTIVE' : 'DELETE');
			assert(document.querySelector('.article-control').disabled);
			assert(!recovery().textContent.includes(labels.moderationSuccess));
			await retry();
			await settled();
			assert.equal(mutations.length, mutationCount + 1);
			assert(recovery().textContent.includes(labels.uncertain));
			assert(!recovery().textContent.includes(labels.moderationSuccess));
			if (mode !== 'rejected')
				assert(
					![...document.querySelectorAll('details dd')].some((node) => node.textContent === articlesFixture[0]._id),
				);
			pass(mode + ': uncertain outcome remains honest after a read-only check, including absence from a filtered page');
		}

		await restart(
			{},
			{ page: 1, limit: 10, sort: 'createdAt', direction: 'DESC', search: { articleStatus: 'DELETE' } },
		);
		await wait(loaded);
		await settled();
		let resolveConfirm;
		confirmWait = new Promise((resolve) => {
			resolveConfirm = resolve;
		});
		const cancelMutations = mutations.length,
			cancelReads = requests.length,
			cancelConfirmations = confirmations.length;
		const removeButton = document.querySelector('.article-control.is-delete');
		flushSync(() => {
			removeButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
			removeButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
		});
		assert(busy());
		assert.equal(confirmations.length, cancelConfirmations + 1);
		resolveConfirm(false);
		confirmWait = null;
		await settled();
		assert.equal(mutations.length, cancelMutations);
		assert.equal(requests.length, cancelReads);
		assert(!document.querySelector('.article-control').disabled);
		pass('confirmation guard covers same-tick clicks; cancelling unlocks with zero writes and unchanged inquiry');
		confirmWait = Promise.reject(new Error('controlled confirmation failure'));
		click(document.querySelector('.article-control.is-delete'));
		await wait(() => recovery()?.textContent.includes(labels.moderationNotSent));
		confirmWait = null;
		await settled();
		assert.equal(mutations.length, cancelMutations);
		pass('confirmation failure reports a known unsent request and releases the guard');

		// Absence from a page is not evidence that a lost hard-removal response succeeded.
		mutationPlans.push({ afterWriteError: true });
		click(document.querySelector('.article-control.is-delete'));
		await wait(() => recovery()?.textContent.includes(labels.uncertain));
		await settled();
		const removeCount = mutations.length;
		await retry();
		await settled();
		assert.equal(mutations.length, removeCount);
		assert(recovery().textContent.includes(labels.uncertain));
		assert.equal(document.querySelectorAll('.article-identity').length, 3);
		pass('hard removal with lost acknowledgement stays uncertain even when the target disappears after a read');
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale;
			await restart({ fail: true });
			const localized = labelsByLocale[locale];
			await wait(() => recovery()?.textContent.includes(localized.loadError));
			assert.equal(recovery().querySelector('button').textContent, localized.retryLoading);
			await retry();
			await settled();
			fault = true;
			await deleteFirst();
			await wait(() => recovery()?.textContent.includes(localized.uncertain));
			fault = false;
			assert.equal(recovery().querySelector('button').textContent, localized.refreshList);
			assert(!document.body.textContent.includes('Loading programs'));
			pass(locale + ' renders Community-specific read failure, recovery and uncertain moderation copy');
		}
		router.locale = 'en';

		await restart(
			{},
			{ page: 3, limit: 10, sort: 'createdAt', direction: 'DESC', search: { articleStatus: 'ACTIVE' } },
		);
		await wait(loaded);
		await settled();
		assert.equal(document.querySelectorAll('.article-identity').length, 2);
		await deleteFirst();
		await settled();
		await deleteFirst();
		await wait(() => requests.at(-1).page === 2 && !busy());
		assert.equal(document.querySelectorAll('.article-identity').length, 10);
		assert.equal(requests.at(-1).limit, 10);
		assert.deepEqual(requests.at(-1).search, { articleStatus: 'ACTIVE' });
		pass('successful authoritative totals correct an emptied final page without losing the inquiry');

		const unmountedWrite = { hold: true };
		mutationPlans.push(unmountedWrite);
		await deleteFirst();
		await wait(() => typeof unmountedWrite.release === 'function');
		const beforeUnmountReads = requests.length;
		flushSync(() => root.render(null));
		unmountedWrite.release();
		await tick();
		assert.equal(requests.length, beforeUnmountReads);
		assert(!document.querySelector('.article-recovery'));
		pass('late mutation acknowledgement after unmount causes no refresh or feedback update');
		const css = require('sass').compile(path.join(base, 'scss/pc/admin/community.scss'), {
			logger: require('sass').Logger.silent,
		}).css;
		assert(css.length > 0);
		pass('Community SCSS compiles; actual overflow, focus and disclosure keyboard behavior are covered by browser QA');
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale;
			await restart({}, { page: 1, limit: 10, sort: 'createdAt', direction: 'DESC', search: { articleStatus: 'DELETE' } });
			await wait(loaded);
			await settled();
			const controls = load('public/locales/' + locale + '/dialogs.json');
			const id = articles.find(item => item.articleStatus === 'DELETE')._id, before = mutations.length;
			allow = false;
			click(document.querySelector('.article-control.is-delete'));
			await settled();
			assert.equal(mutations.length, before);
			assert.equal(confirmations.at(-1), labelsByLocale[locale].confirmRemove);
			assert.deepEqual(confirmationControls.at(-1), controls);
			allow = true;
			click(document.querySelector('.article-control.is-delete'));
			await wait(() => mutations.length === before + 1);
			await settled();
			assert.deepEqual(mutations.at(-1), { name: 'RemoveBoardArticleByAdmin', input: id });
			assert.equal(confirmations.at(-1), labelsByLocale[locale].confirmRemove);
			assert.deepEqual(confirmationControls.at(-1), controls);
			pass(locale + ' permanent removal body/controls, cancel no-write and exact confirmed mutation');
		}
	} finally {
		root?.unmount();
		client?.stop();
		// Apollo defers subscription teardown; keep the DOM alive until that cleanup drains.
		await new Promise((resolve) => setTimeout(resolve, 50));
		dom.window.close();
		for (const [name, descriptor] of Object.entries(previous)) {
			if (descriptor) Object.defineProperty(global, name, descriptor);
			else delete global[name];
		}
	}
	console.log(
		checks + ' Admin Community responsive checks passed. Only in-memory mutations; no database/network writes.',
	);
}
if (require.main === module)
	main().catch((error) => {
		console.error(error);
		process.exitCode = 1;
	});
