// Real Trainer Detail, React, MUI Pagination and Apollo; owned read-only transport, no API/database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function load(file, mocks, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	const module = { exports: {} };
	cache.set(file, module.exports);
	const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
		module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
	} }).outputText;
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (!name.startsWith('.')) return require(name);
		const resolved = path.resolve(path.dirname(file), name);
		return load(fs.existsSync(resolved + '.ts') ? resolved + '.ts' : resolved + '.tsx', mocks, cache);
	}, module, module.exports);
	return module.exports;
}

async function main() {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/trainer/detail' });
	for (const key of ['window', 'document', 'HTMLElement', 'Node', 'Image']) global[key] = dom.window[key];
	window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
	const originalFetch = global.fetch;
	global.fetch = async () => { throw new Error('Live HTTP forbidden'); };
	const React = require('react');
	const { createRoot } = require('react-dom/client');
	const { flushSync } = require('react-dom');
	const apollo = require('@apollo/client');
	const mui = require('@mui/material');
	const i18n = require('i18next').createInstance();
	const resources = Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale, Object.fromEntries(
		['common', 'detail-recovery'].map(ns => [ns, JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, ns + '.json'), 'utf8'))]),
	)]));
	await i18n.init({ resources, lng: 'en', fallbackLng: false, initImmediate: false });
	const trainerId = 'abcdef0123456789abcdef01';
	const router = { isReady: true, locale: 'en', pathname: '/trainer/detail', query: { trainerId } };
	const operations = {
		GET_MEMBER: apollo.gql`query GetMember($input:String!){getMember(input:$input){_id memberType memberFullName memberNick memberImage memberDesc memberPrograms memberFollowers memberFollowings memberViews meFollowed{myFollowing}}}`,
		GET_PROGRAMS: apollo.gql`query GetPrograms($input:ProgramsInquiry!){getPrograms(input:$input){list{_id programName} metaCounter{total}}}`,
	};
	const forbiddenMutation = apollo.gql`mutation ForbiddenMutation{forbiddenMutation}`;
	const mocks = {
		'next/router': { useRouter: () => router },
		'next/link': { __esModule: true, default: ({ href, passHref, children, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query) }, children) },
		'next-i18next': { useTranslation: ns => ({ t: i18n.getFixedT(router.locale, ns), i18n }) },
		'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
		'../../libs/components/layout/LayoutBasic': { __esModule: true, default: Component => Component },
		'../../libs/components/program/ProgramCard': { __esModule: true, default: ({ program }) => React.createElement('div', { className: 'fixture-program-card' }, program.programName) },
		'../../apollo/user/query': operations,
		'../../apollo/user/mutation': { LIKE_TARGET_PROGRAM: forbiddenMutation, SUBSCRIBE: forbiddenMutation, UNSUBSCRIBE: forbiddenMutation },
		'../../apollo/store': { userVar: apollo.makeVar({ _id: '' }), authReadyVar: apollo.makeVar(true) },
		'../../libs/config': { REACT_APP_API_URL: 'https://fixture.invalid', Messages: { error2: 'Sign in' } },
		'../../libs/utils': { formatterStr: value => String(value ?? 0) },
		'../../libs/sweetAlert': { sweetMixinErrorAlert: () => assert.fail('Unexpected action'), sweetTopSmallSuccessAlert: () => assert.fail('Unexpected action') },
	};
	const Page = load('pages/trainer/detail.tsx', mocks).default;
	const theme = mui.createTheme();
	let root, client, checks = 0;
	const pass = label => { checks++; console.log('PASS ' + label); };
	const waitFor = async condition => {
		for (let n = 0; n < 160; n++) { if (condition()) return; await pause(10); }
		assert.fail('Timed out: ' + router.locale + ' / ' + document.body.textContent.slice(-250));
	};
	const click = button => {
		assert(button && !button.disabled, 'Enabled pagination control');
		flushSync(() => button.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true })));
	};
	const unmount = () => { if (root) { flushSync(() => root.unmount()); root = undefined; } client?.stop(); };
	try {
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale;
			const t = i18n.getFixedT(locale, 'common');
			for (const key of ['Program results.Count', 'Program results.Empty title', 'Program results.Pagination',
				'Trainer discovery.Current page', 'Trainer discovery.Go to page', 'Trainer discovery.Previous', 'Trainer discovery.Next']) {
				assert(i18n.exists(key, { lng: locale, ns: 'common' }), locale + ': existing resource ' + key);
			}
			for (const total of [0, 1, 2, 9, 10, 21]) {
				const requests = [];
				const link = new apollo.ApolloLink(operation => new apollo.Observable(observer => {
					assert.equal(operation.query.definitions[0].operation, 'query', 'Mutations forbidden');
					assert(['GetMember', 'GetPrograms'].includes(operation.operationName), 'Only owned detail reads');
					requests.push({ name: operation.operationName, variables: JSON.parse(JSON.stringify(operation.variables)) });
					const timer = setTimeout(() => {
						let data;
						if (operation.operationName === 'GetMember') {
							assert.equal(operation.variables.input, trainerId);
							data = { getMember: { _id: trainerId, memberType: 'TRAINER', memberFullName: 'Fixture trainer', memberNick: 'trainer', memberImage: '', memberDesc: 'Trainer description', memberPrograms: total, memberFollowers: 0, memberFollowings: 0, memberViews: 0, meFollowed: [] } };
						} else {
							const { page, limit, search } = operation.variables.input;
							assert.equal(limit, 9);
							assert.deepEqual(search, { memberId: trainerId });
							const remaining = Math.max(0, total - (page - 1) * limit);
							const list = Array.from({ length: Math.min(limit, remaining) }, (_, index) => ({ _id: 'program-' + page + '-' + index, programName: 'Program ' + page + '-' + index }));
							data = { getPrograms: { list, metaCounter: [{ total }] } };
						}
						observer.next({ data }); observer.complete();
					}, 5);
					return () => clearTimeout(timer);
				}));
				client = new apollo.ApolloClient({ cache: new apollo.InMemoryCache(), link });
				root = createRoot(document.getElementById('root'));
				flushSync(() => root.render(React.createElement(mui.ThemeProvider, { theme },
					React.createElement(apollo.ApolloProvider, { client }, React.createElement(Page)))));
				await waitFor(() => requests.some(request => request.name === 'GetPrograms') &&
					!document.querySelector('[role="status"]') && (total === 0 ? document.querySelector('.no-data') : document.querySelector('.pagination > span')));
				const section = document.querySelector('.trainer-detail-programs');
				const social = [...document.querySelectorAll('.trainer-detail-stats a')];
				assert.deepEqual(social.map(a => a.getAttribute('href')), ['followers', 'followings'].map(category => '/member?memberId=' + trainerId + '&category=' + category));
				assert(social.every(a => a.getAttribute('aria-label') && a.tagName === 'A'));
				assert.equal(document.querySelectorAll('.trainer-detail-stats > div').length, 4);
				const pager = () => section.querySelector('nav');
				const count = section.querySelector('.pagination > span');
				assert.equal(section.querySelectorAll('.fixture-program-card').length, Math.min(9, total));
				assert(!section.textContent.includes('{{'), 'No unresolved interpolation');
				assert(!section.textContent.includes('Total ' + total + ' programs available'));
				if (!total) {
					assert.equal(section.querySelector('.no-data p').textContent, t('Program results.Empty title'));
					assert.equal(count, null, 'Empty state remains separate from count');
					assert.equal(pager(), null, 'Zero results do not render pagination');
				} else {
					assert.equal(count.textContent, t('Program results.Count', { total }));
					assert(count.textContent.includes(String(total)), 'Interpolated server total is present');
					assert.equal(section.querySelector('.no-data'), null);
					assert.equal(pager().getAttribute('aria-label'), t('Program results.Pagination'));
					const pages = Math.ceil(total / 9);
					const numbered = () => [...pager().querySelectorAll('button')].filter(button => /^\d+$/.test(button.textContent));
					assert.equal(numbered().length, pages, 'Page count uses server total / 9, including one-page pager');
					for (let page = 1; page <= pages; page++) {
						const button = numbered()[page - 1];
						assert.equal(button.textContent, String(page));
						assert.equal(button.getAttribute('aria-label'), t(page === 1 ? 'Trainer discovery.Current page' : 'Trainer discovery.Go to page', { page }));
					}
					const previous = () => pager().querySelector('button[aria-label="' + t('Trainer discovery.Previous') + '"]');
					const next = () => pager().querySelector('button[aria-label="' + t('Trainer discovery.Next') + '"]');
					assert(previous().disabled);
					assert.equal(next().disabled, pages === 1);
					if (total === 21) {
						const programRequests = () => requests.filter(request => request.name === 'GetPrograms');
						const assertPage = async page => {
							await waitFor(() => pager()?.querySelector('[aria-current="true"]')?.textContent === String(page) && section.querySelector('.fixture-program-card')?.textContent === 'Program ' + page + '-0');
							assert.equal(pager().querySelector('[aria-current="true"]').getAttribute('aria-label'), t('Trainer discovery.Current page', { page }));
							assert.deepEqual(programRequests().at(-1).variables, { input: { page, limit: 9, search: { memberId: trainerId } } });
							assert.equal(section.querySelector('.pagination > span').textContent, t('Program results.Count', { total }));
						};
						click(numbered()[1]); await assertPage(2);
						assert(!previous().disabled && !next().disabled);
						assert.equal(numbered()[0].getAttribute('aria-label'), t('Trainer discovery.Go to page', { page: 1 }));
						click(numbered()[0]); await assertPage(1);
						// Exercise the same existing onChange through next/previous controls too.
						click(next()); await assertPage(2);
						click(previous()); await assertPage(1);
						assert.deepEqual(programRequests().map(request => request.variables.input.page), [1, 2, 1, 2, 1]);
						assert.equal(requests.filter(request => request.name === 'GetMember').length, 1);
						pass(locale + ': numbered and next/previous navigation preserve page, limit, trainer filter and parent request');
					}
				}
				pass(locale + ': total ' + total + ' / localized count, empty state and actual MUI accessibility labels');
				unmount();
			}
		}
		console.log(checks + ' Trainer Detail localization groups passed. No live API/database access.');
	} finally {
		unmount(); global.fetch = originalFetch; dom.window.close();
	}
}

main().catch(error => { console.error(error); process.exitCode = 1; });
