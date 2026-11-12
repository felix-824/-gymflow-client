// Actual listing components with a deterministic read-only Apollo transport. No API or database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
function load(file, mocks, cache = new Map()) {
	file = path.resolve(base, file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	if (cache.has(file)) return cache.get(file);
	const module = { exports: {} }; cache.set(file, module.exports);
	const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
		module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.React, esModuleInterop: true,
	} }).outputText;
	const localRequire = (name) => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (!name.startsWith('.')) return require(name);
		const resolved = path.resolve(path.dirname(file), name);
		if (resolved === path.join(base, 'libs/sweetAlert')) return { sweetMixinErrorAlert: async () => {}, sweetTopSmallSuccessAlert: async () => {} };
		return load(fs.existsSync(resolved) ? resolved : fs.existsSync(resolved + '.ts') ? resolved + '.ts' : resolved + '.tsx', mocks, cache);
	};
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(localRequire, module, module.exports);
	return module.exports;
}
async function main() {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/program' });
	for (const key of ['window', 'document', 'HTMLElement', 'DocumentFragment', 'Image']) global[key] = dom.window[key];
	Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
	// JSDOM has no layout; only give MUI popovers a mounted anchor, never use this for geometry assertions.
	dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
		return { x: 0, y: 0, top: 0, left: 0, right: 44, bottom: 44, width: 44, height: 44, toJSON() {} };
	};
	const React = require('react'), { createRoot } = require('react-dom/client'), { flushSync } = require('react-dom');
	const { Simulate } = require('react-dom/test-utils');
	const apollo = require('@apollo/client'), mui = require('@mui/material');
	const i18n = require('i18next').createInstance();
	const resources = Object.fromEntries(['en', 'kr', 'ru'].map((locale) => [locale, { common: JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, 'common.json'), 'utf8')) }]));
	await i18n.init({ resources, lng: 'en', initImmediate: false });
	let Page, route = 'program', mobile = false, failure = false, empty = false, trainerSearchFixture = false, checks = 0;
	const requests = [], navigations = [];
	const pass = (name) => { checks++; console.log('PASS FD-1B ' + name); };
	const root = createRoot(document.getElementById('root'));
	const router = { isReady: true, locale: 'en', pathname: '/program', query: {}, push: async (url, unused, options) => {
		navigations.push({ url, options }); router.query = url.query; render(); return true;
	} };
	const mocks = {
		'next/router': { useRouter: () => router },
		'next/head': { __esModule: true, default: () => null },
		'next/image': { __esModule: true, default: ({ fill, priority, ...props }) => React.createElement('img', props) },
		'next/link': { __esModule: true, default: ({ href, passHref, children, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query) }, children) },
		'next-i18next': { useTranslation: () => ({ t: i18n.getFixedT(router.locale, 'common'), i18n }) },
		'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
		'../../libs/components/layout/LayoutBasic': { __esModule: true, default: (Component) => Component },
		'@mui/material': { ...mui, useMediaQuery: (query) => query.includes('reduced-motion') ? true : mobile },
	};
	const programs = Array.from({ length: 9 }, (_, index) => ({
		_id: String(index), programName: 'QA Program ' + index, programType: 'GROUP_CLASS', programCategory: 'YOGA',
		programLocation: 'SEOUL', programStatus: 'ACTIVE', programImages: [], programPrice: 25000,
		programAddress: 'QA Studio', programRank: 0, programDesc: 'QA training', memberId: 'trainer',
		deletedAt: null, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z', meLiked: [],
		programDuration: 60, programCapacity: 8, programLikes: 3, programViews: 12,
		memberData: { _id: 'trainer', memberNick: 'trainer', memberFullName: 'QA Trainer', memberType: 'TRAINER', memberImage: '', memberDesc: '', memberPrograms: 4, memberRank: 0, memberLikes: 3, memberViews: 12 },
	}));
	const trainers = Array.from({ length: 9 }, (_, index) => ({ _id: String(index), memberNick: 'trainer' + index, memberFullName: 'QA Trainer ' + index, memberPrograms: 4, memberLikes: 3, memberViews: 12, memberType: 'TRAINER', memberImage: '', memberDesc: '', memberFollowers: 0, memberRank: 0, meLiked: [], meFollowed: [] }));
	const searchableTrainers = trainers.slice(0, 8).map((trainer, index) => ({ ...trainer, _id: 'search-' + index,
		memberNick: index === 0 ? 'daniel_park' : 'clear_trainer_' + index,
		memberFullName: index === 0 ? 'Daniel Park' : trainer.memberFullName,
	}));
	const client = new apollo.ApolloClient({ cache: new apollo.InMemoryCache(), link: new apollo.ApolloLink((operation) => new apollo.Observable((observer) => {
		assert(['GetPrograms', 'GetTrainers'].includes(operation.operationName), 'Only catalog reads are permitted');
		requests.push(JSON.parse(JSON.stringify(operation.variables.input)));
		const timer = setTimeout(() => {
			if (failure) return observer.error(new Error('controlled transport failure'));
			const field = operation.operationName === 'GetPrograms' ? 'getPrograms' : 'getTrainers';
			let list = field === 'getPrograms' ? programs : trainers, total = 40;
			if (field === 'getTrainers' && trainerSearchFixture) {
				const input = operation.variables.input;
				const matches = searchableTrainers.filter(trainer => trainer.memberNick.includes(input.search.text ?? ''));
				total = matches.length;
				list = matches.slice((input.page - 1) * input.limit, input.page * input.limit);
			}
			observer.next({ data: { [field]: { list: empty ? [] : list, metaCounter: [{ total: empty ? 0 : total }] } } }); observer.complete();
		}, 5);
		return () => clearTimeout(timer);
	})) });
	const theme = mui.createTheme();
	function render() { flushSync(() => root.render(React.createElement(mui.ThemeProvider, { theme }, React.createElement(apollo.ApolloProvider, { client }, React.createElement(Page))))); }
	const wait = async (condition) => { for (let n = 0; n < 160; n++) { if (condition()) return; await new Promise((done) => setTimeout(done, 20)); } assert.fail('Timed out waiting for listing'); };
	const click = (node) => { assert(node); flushSync(() => node.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))); };
	const last = () => requests[requests.length - 1];
	try {
		for (route of ['program', 'trainer']) {
			router.pathname = '/' + route; router.query = { input: JSON.stringify({ page: 2, limit: 9, sort: 'createdAt', direction: 'DESC', search: { text: 'existing' } }) };
			Page = load('pages/' + route + '/index.tsx', mocks).default;
			render(); await wait(() => document.querySelectorAll('article').length === 9);
			assert.equal(document.querySelectorAll('h1').length, 1);
			assert.equal(document.querySelectorAll('.discovery-page-banner').length, 1);
			assert.equal(document.querySelector('.discovery-banner-breadcrumb a').getAttribute('href'), '/');
			assert.equal(last().page, 2); assert.equal(last().search.text, 'existing');
			pass(route + ' loads real cards, preserves URL input and single existing h1, and adds only its banner');
			const count = requests.length;
			const search = document.querySelector('.discovery-name-search input,.trainer-search input');
			flushSync(() => Simulate.change(search, { target: { value: 'new search' } }));
			assert.equal(requests.length, count);
			flushSync(() => Simulate.submit(search.closest('form')));
			await wait(() => last().search.text === 'new search');
			assert.equal(last().page, 1); assert.equal(last().sort, 'createdAt');
			assert.equal(navigations.at(-1).options.scroll, false);
			pass(route + ' search waits for Submit, resets page, and preserves sorting and scroll:false');
			await wait(() => [...document.querySelectorAll('.MuiPagination-root button')].some((node) => node.textContent === '3' && !node.disabled));
			click([...document.querySelectorAll('.MuiPagination-root button')].find((node) => node.textContent === '3'));
			await wait(() => last().page === 3);
			assert.equal(last().search.text, 'new search');
			pass(route + ' pagination retains committed search and server inquiry');
			click(document.querySelector(route === 'program' ? '.discovery-sort-button' : '.trainer-sort button'));
			await wait(() => document.querySelector('[role="menuitem"]'));
			click(document.getElementById(route === 'program' ? 'lowest' : 'likes'));
			await wait(() => last().sort === (route === 'program' ? 'programPrice' : 'memberLikes'));
			assert.equal(last().page, 1); assert.equal(last().search.text, 'new search');
			pass(route + ' existing sort updates its backend field and resets page without dropping search');
			if (route === 'program') {
				const beforeDraft = requests.length;
				click(document.querySelector('.discovery-quick-filters button'));
				assert.equal(requests.length, beforeDraft);
				flushSync(() => Simulate.submit(search.closest('form')));
				await wait(() => last().search.categoryList?.includes('WEIGHT_LOSS'));
				assert.equal(last().page, 1); assert.equal(last().search.text, 'new search');
				assert.equal(last().sort, 'programPrice');
				pass('Program quick filter remains draft until Submit and preserves committed text/sort');
			}
			for (const locale of ['en', 'kr', 'ru']) {
				router.locale = locale; await i18n.changeLanguage(locale); mobile = locale === 'ru'; render();
				const banner = document.querySelector('.discovery-page-banner');
				assert(banner.querySelector('.discovery-banner-title').textContent.length > 4);
				assert.equal(banner.querySelector('img').alt, ''); assert.equal(banner.querySelectorAll('button,video,input').length, 0);
				assert(banner.querySelector('[aria-current="page"]')); assert.equal(banner.querySelectorAll('a').length, 1);
			}
			pass(route + ' EN/KR/RU banner copy, decorative media and accessible Home/current breadcrumb');
			mobile = false; router.locale = 'en'; await i18n.changeLanguage('en');
			failure = true; router.query = { input: JSON.stringify({ ...last(), page: 4 }) }; render();
			await wait(() => document.querySelector('[role="alert"]'));
			assert(document.querySelector('.discovery-page-banner'));
			failure = false; empty = true; router.query = { input: JSON.stringify({ ...last(), page: 1, search: { text: 'empty' } }) }; render();
			await wait(() => document.querySelectorAll('article').length === 0 && !document.querySelector('[role="alert"]'));
			assert(document.querySelector('.discovery-page-banner'));
			pass(route + ' existing error and empty listing states retain the independent banner');
			empty = false;
		}
		trainerSearchFixture = true;
		const unfiltered = { page: 1, limit: 10, sort: 'memberViews', direction: 'ASC', search: {} };
		router.query = { input: JSON.stringify(unfiltered) }; render();
		const trainerCount = total => document.querySelector('.trainer-results-count')?.textContent === i18n.t('Trainer discovery.Count', { ns: 'common', total });
		const trainerCards = () => [...document.querySelectorAll('.trainer-discovery-card')];
		await wait(() => trainerCards().length === 8 && trainerCount(8));
		const search = document.querySelector('.trainer-search input');
		const beforeSearch = requests.length;
		flushSync(() => Simulate.change(search, { target: { value: 'daniel_park' } }));
		assert.equal(requests.length, beforeSearch);
		flushSync(() => Simulate.submit(search.closest('form')));
		await wait(() => trainerCards().length === 1 && trainerCount(1));
		assert.equal(last().search.text, 'daniel_park');
		assert(trainerCards()[0].textContent.includes('Daniel Park'));
		flushSync(() => Simulate.change(search, { target: { value: '' } }));
		await wait(() => trainerCards().length === 8 && trainerCount(8));
		assert.equal(search.value, '');
		assert.deepEqual(JSON.parse(router.query.input), unfiltered);
		assert.deepEqual(last(), unfiltered);
		assert.equal(Object.hasOwn(last().search, 'text'), false);
		assert.equal(navigations.at(-1).options.scroll, false);
		pass('Trainer applied search clear restores all eight cards/count and removes URL/query text without Submit');

		const pagedSearch = { page: 2, limit: 2, sort: 'memberLikes', direction: 'DESC', search: { text: 'clear_trainer', gymId: 'a'.repeat(24) } };
		router.query = { input: JSON.stringify(pagedSearch) }; render();
		await wait(() => last().page === 2 && search.value === 'clear_trainer' && trainerCards().length === 2 && trainerCount(7));
		flushSync(() => Simulate.change(search, { target: { value: '' } }));
		await wait(() => last().page === 1 && trainerCards().length === 2 && trainerCount(8));
		const clearedPage = { ...pagedSearch, page: 1, search: { gymId: pagedSearch.search.gymId } };
		assert.deepEqual(JSON.parse(router.query.input), clearedPage);
		assert.deepEqual(last(), clearedPage);
		assert.equal(Object.hasOwn(last().search, 'text'), false);
		pass('Trainer applied clear resets page above one while preserving limit, sort, direction and Gym filter');

		click([...document.querySelectorAll('.MuiPagination-root button')].find(node => node.textContent === '2'));
		await wait(() => last().page === 2 && document.querySelector('.trainer-discovery-grid').getAttribute('aria-busy') === 'false');
		const beforeDraft = { requests: requests.length, navigations: navigations.length, input: router.query.input };
		flushSync(() => Simulate.change(search, { target: { value: 'unsubmitted draft' } }));
		assert.equal(search.value, 'unsubmitted draft');
		assert.equal(requests.length, beforeDraft.requests);
		assert.equal(navigations.length, beforeDraft.navigations);
		flushSync(() => Simulate.change(search, { target: { value: '' } }));
		assert.equal(search.value, '');
		assert.equal(router.query.input, beforeDraft.input);
		assert.equal(navigations.length, beforeDraft.navigations);
		assert.equal(requests.length, beforeDraft.requests);
		assert.equal(last().page, 2);
		assert(trainerCount(8));
		pass('Trainer unapplied draft clear leaves URL, query, page and results unchanged');
		console.log(checks + ' discovery header/listing checks passed.');
	} finally { flushSync(() => root.unmount()); client.stop(); dom.window.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
