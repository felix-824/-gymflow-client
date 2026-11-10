// Actual surfaces with real React/MUI/Apollo and existing locales. Only owned fixture reads; no API/database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function load(file, mocks, boundaries, cache = new Map()) {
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
		const key = path.relative(base, resolved).replace(/\\/g, '/');
		if (Object.hasOwn(boundaries, key)) return boundaries[key];
		return load(fs.existsSync(resolved + '.ts') ? resolved + '.ts' : resolved + '.tsx', mocks, boundaries, cache);
	}, module, module.exports);
	return module.exports;
}

async function main() {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="root"></div>', { url: 'https://fixture.invalid/' });
	for (const key of ['window', 'document', 'HTMLElement', 'Node', 'Image', 'DocumentFragment']) global[key] = dom.window[key];
	window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
	const originalFetch = global.fetch;
	global.fetch = async () => { throw new Error('Live HTTP forbidden'); };
	const React = require('react');
	const { createRoot } = require('react-dom/client');
	const { flushSync } = require('react-dom');
	const { Simulate } = require('react-dom/test-utils');
	const apollo = require('@apollo/client');
	const mui = require('@mui/material');
	const i18n = require('i18next').createInstance();
	const resources = Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale, Object.fromEntries(
		['common', 'gyms', 'trainer-gym-access', 'reservation-venue'].map(ns => [ns, JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, ns + '.json'), 'utf8'))]),
	)]));
	await i18n.init({ resources, lng: 'en', fallbackLng: false, initImmediate: false });
	const id = 'abcdef0123456789abcdef01';
	const operations = {
		GET_PROGRAMS: apollo.gql`query GetPrograms($input:ProgramsInquiry!){getPrograms(input:$input){list{_id programName} metaCounter{total}}}`,
		GET_TRAINERS: apollo.gql`query GetTrainers($input:TrainersInquiry!){getTrainers(input:$input){list{_id memberNick} metaCounter{total}}}`,
		GET_GYMS: apollo.gql`query GetGyms($input:GymsInquiry!){getGyms(input:$input){list{_id gymName gymLocation} metaCounter{total}}}`,
		GET_GYM: apollo.gql`query GetGym($gymId:String!){getGym(gymId:$gymId){_id gymName}}`,
		GET_MY_RESERVATIONS: apollo.gql`query GetMyReservations($input:ReservationsInquiry!){getMyReservations(input:$input){list{_id} metaCounter{total}}}`,
		GET_TRAINER_RESERVATIONS: apollo.gql`query GetTrainerReservations($input:TrainerReservationsInquiry!){getTrainerReservations(input:$input){list{_id} metaCounter{total}}}`,
		GET_REVIEWS: apollo.gql`query GetReviews($input:ReviewsInquiry!){getReviews(input:$input){list{_id content rating createdAt} metaCounter{total} averageRating}}`,
		GET_MY_TRAINER_GYM_ACCESSES: apollo.gql`query GetMyTrainerGymAccesses($input:MyTrainerGymAccessesInquiry!){getMyTrainerGymAccesses(input:$input){list{_id} metaCounter{total}}}`,
	};
	const mutation = apollo.gql`mutation ForbiddenMutation{forbiddenMutation}`;
	const user = { _id: id, memberType: 'TRAINER', memberStatus: 'ACTIVE' };
	const store = { userVar: apollo.makeVar(user), authReadyVar: apollo.makeVar(true), authErrorVar: apollo.makeVar('') };
	let root, client, Current, mobile = false, requests = [], navigations = [], checks = 0;
	const router = { isReady: true, locale: 'en', pathname: '', asPath: '/mypage?category=myBookings', query: {},
		push: async (url, unused, options) => {
			navigations.push({ url: JSON.parse(JSON.stringify(url)), options });
			router.query = Object.fromEntries(Object.entries(url.query).map(([key, value]) => [key, key === 'page' ? String(value) : value]));
			render(); return true;
		},
		replace: () => assert.fail('Unexpected out-of-range reconciliation'),
	};
	const inert = { __esModule: true, default: () => null };
	const mocks = {
		'next/router': { useRouter: () => router },
		'next/link': { __esModule: true, default: ({ href, passHref, children, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname }, children) },
		'next/head': inert,
		'next-i18next': { useTranslation: ns => ({ t: i18n.getFixedT(router.locale, ns), i18n }) },
		'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
		'@mui/material': { ...mui, useMediaQuery: query => query.includes('reduced-motion') ? true : mobile },
	};
	const boundaries = {
		'apollo/user/query': operations,
		'apollo/user/mutation': new Proxy({}, { get: () => mutation }),
		'apollo/store': store,
		'libs/auth': { getAuthSessionId: () => 'fixture-session', getJwtToken: () => '', updateUserInfo: () => assert.fail('Unexpected auth action') },
		'libs/config': { REACT_APP_API_URL: 'https://fixture.invalid' },
		'libs/sweetAlert': { sweetMixinErrorAlert: () => assert.fail('Unexpected action'), sweetTopSmallSuccessAlert: () => assert.fail('Unexpected mutation') },
		'libs/components/layout/LayoutBasic': { __esModule: true, default: Component => Component },
		'libs/components/common/DiscoveryPageBanner': inert,
		'libs/components/program/Filter': { DiscoveryFilter: () => null },
		'libs/components/gym/GymFilters': inert,
		'libs/components/gym/GymCard': { __esModule: true, default: ({ gym }) => React.createElement('div', null, gym.gymName) },
		'libs/components/program/ProgramCard': { __esModule: true, default: ({ program }) => React.createElement('div', null, program.programName) },
		'libs/components/common/TrainerCard': { __esModule: true, default: ({ trainer }) => React.createElement('div', null, trainer.memberNick) },
		'libs/components/mypage/TrainerWorkspaceNavigation': { TrainerWorkspaceHeader: () => null, TrainerWorkspaceNavigation: () => null },
	};
	const cache = new Map();
	const component = file => load(file, mocks, boundaries, cache).default;
	const offerings = load('libs/components/gym/GymOfferings.tsx', mocks, boundaries, cache);
	const Pair = () => React.createElement(React.Fragment, null, React.createElement(offerings.GymPrograms, { gymId: id }), React.createElement(offerings.GymTrainers, { gymId: id }));
	const ProgramCatalog = component('pages/program/index.tsx');
	const GymCatalog = component('pages/gym/index.tsx');
	const Bookings = component('libs/components/mypage/MyBookings.tsx');
	const Reservations = component('libs/components/mypage/TrainerReservations.tsx');
	const Reviews = component('libs/components/program/ProgramReviews.tsx');
	const Access = component('libs/components/mypage/TrainerGymAccess.tsx');
	const specs = [
		{ name: 'Program catalog', Page: ProgramCatalog, route: '/program', op: 'GetPrograms', limit: 9, ns: 'common', label: 'Program results.Pagination', items: 'trainer', input: { page: 1, limit: 9, sort: 'programPrice', direction: 'ASC', search: { text: 'fixture', memberId: id, locationList: ['SEOUL'] } } },
		{ name: 'Gym catalog', Page: GymCatalog, route: '/gym', op: 'GetGyms', limit: 9, ns: 'gyms', label: 'pagination.label', items: 'gym', input: { page: 1, limit: 9, sort: 'updatedAt', direction: 'DESC', search: { text: 'fixture', locationList: ['SEOUL'], amenities: ['SHOWER'] } } },
		{ name: 'Gym detail Programs', Page: Pair, route: '/gym/detail', op: 'GetPrograms', other: 'GetTrainers', scope: '#gym-programs', limit: 3, ns: 'gyms', label: 'detail.programPagination', items: 'gym' },
		{ name: 'Gym detail Trainers', Page: Pair, route: '/gym/detail', op: 'GetTrainers', other: 'GetPrograms', scope: '#gym-trainers', limit: 3, ns: 'gyms', label: 'detail.trainerPagination', items: 'gym' },
		{ name: 'My Bookings', Page: Bookings, route: '/mypage', category: 'myBookings', op: 'GetMyReservations', limit: 6, ns: 'common', label: 'MyBookings.Pagination', items: 'bookings' },
		{ name: 'Trainer Reservations', Page: Reservations, route: '/mypage', category: 'trainerReservations', op: 'GetTrainerReservations', limit: 6, ns: 'common', label: 'Trainer reservations.Pagination', items: 'bookings' },
		{ name: 'Program Reviews', Page: () => React.createElement(Reviews, { programId: id }), route: '/program/detail', op: 'GetReviews', limit: 3, ns: 'common', label: 'Reviews.Pagination', items: 'bookings' },
		{ name: 'Gym Access chooser', Page: Access, route: '/mypage', category: 'gymAccess', op: 'GetGyms', other: 'GetMyTrainerGymAccesses', limit: 20, ns: 'trainer-gym-access', label: 'Gym pages', items: 'gym', chooser: true },
		{ name: 'Gym Access list', Page: Access, route: '/mypage', category: 'gymAccess', op: 'GetMyTrainerGymAccesses', limit: 8, ns: 'trainer-gym-access', label: 'Access pages', items: 'gym' },
	];
	const theme = mui.createTheme();
	function render() { flushSync(() => root.render(React.createElement(mui.ThemeProvider, { theme }, React.createElement(apollo.ApolloProvider, { client }, React.createElement(Current))))); }
	const waitFor = async condition => { for (let n = 0; n < 200; n++) { if (condition()) return; await pause(10); } assert.fail('Timed out: ' + router.locale + ' / ' + document.body.textContent.slice(-400)); };
	const click = node => { assert(node && !node.disabled, 'Enabled control'); flushSync(() => node.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))); };
	const t = (ns, key, values) => {
		assert(i18n.exists(key, { lng: router.locale, ns }), 'Existing ' + router.locale + ':' + ns + ':' + key);
		const value = i18n.getFixedT(router.locale, ns)(key, values);
		assert(!value.includes('{{'), 'Resolved interpolation'); return value;
	};
	const pass = label => { checks++; console.log('PASS ' + label); };
	const reads = spec => requests.filter(request => request.name === spec.op && request.variables.input.limit === spec.limit);
	const unmount = () => { if (root) { flushSync(() => root.unmount()); root = undefined; } client?.stop(); };
	function mount(spec, compact = false) {
		unmount(); mobile = compact; Current = spec.Page; requests = []; navigations = [];
		store.userVar({ ...user, memberType: spec.category === 'myBookings' ? 'USER' : 'TRAINER' });
		router.pathname = spec.route;
		router.query = spec.input ? { input: JSON.stringify(spec.input) } : { id, category: spec.category, period: 'HISTORY', page: '1', marker: 'preserve', ...(spec.category === 'trainerReservations' ? { status: 'COMPLETED' } : {}) };
		const link = new apollo.ApolloLink(operation => new apollo.Observable(observer => {
			assert.equal(operation.query.definitions[0].operation, 'query', 'Mutations forbidden, including access submissions');
			const name = operation.operationName;
			assert(Object.values(operations).some(document => document.definitions[0].name.value === name), 'Only owned fixture reads');
			const variables = JSON.parse(JSON.stringify(operation.variables));
			requests.push({ name, variables });
			const timer = setTimeout(() => {
				const { page, limit } = variables.input;
				// Sparse pages deliberately keep the server total independent of rendered card count.
				const result = { list: [], metaCounter: [{ total: limit * 2 + 1 }] };
				const fields = { GetPrograms: 'getPrograms', GetTrainers: 'getTrainers', GetGyms: 'getGyms', GetMyReservations: 'getMyReservations', GetTrainerReservations: 'getTrainerReservations', GetReviews: 'getReviews', GetMyTrainerGymAccesses: 'getMyTrainerGymAccesses' };
				if (name === 'GetPrograms') result.list = [{ _id: 'program-' + page, programName: 'Fixture program ' + page }];
				if (name === 'GetTrainers') result.list = [{ _id: 'trainer-' + page, memberNick: 'Fixture trainer ' + page }];
				if (name === 'GetGyms') result.list = [{ _id: id, gymName: 'Fixture gym ' + page, gymLocation: 'SEOUL' }];
				if (name === 'GetReviews') { result.averageRating = 4; result.list = [{ _id: 'review-' + page, content: 'Fixture review', rating: 4, createdAt: '2026-11-01T00:00:00Z' }]; }
				observer.next({ data: { [fields[name]]: result } }); observer.complete();
			}, 5);
			return () => clearTimeout(timer);
		}));
		client = new apollo.ApolloClient({ cache: new apollo.InMemoryCache(), link });
		root = createRoot(document.getElementById('root')); render();
	}
	const scope = spec => spec.scope ? document.querySelector(spec.scope) : document;
	const pager = spec => [...(scope(spec)?.querySelectorAll('.MuiPagination-root') ?? [])].find(node => node.getAttribute('aria-label') === t(spec.ns, spec.label));
	const selectedLabel = (spec, page) => spec.items === 'gym' ? t('gyms', 'pagination.page', { page, total: 3 }) : t('common', spec.items === 'trainer' ? 'Trainer discovery.Current page' : 'MyBookings.Current page', { page });
	const numberedLabel = (spec, page) => t(spec.items === 'gym' ? 'gyms' : 'common', spec.items === 'gym' ? 'pagination.goToPage' : spec.items === 'trainer' ? 'Trainer discovery.Go to page' : 'MyBookings.Go to page', { page });
	const directionLabel = (spec, next) => t(spec.items === 'gym' ? 'gyms' : 'common', spec.items === 'gym' ? 'pagination.' + (next ? 'next' : 'previous') : spec.items === 'trainer' ? 'Trainer discovery.' + (next ? 'Next' : 'Previous') : 'MyBookings.' + (next ? 'next' : 'previous'));
	const numbered = spec => [...pager(spec).querySelectorAll('button')].filter(node => /^\d+$/.test(node.textContent));
	const direction = (spec, next) => [...pager(spec).querySelectorAll('button')].find(node => node.getAttribute('aria-label') === directionLabel(spec, next));
	function labels(spec, page) {
		assert.equal(pager(spec).getAttribute('aria-label'), t(spec.ns, spec.label));
		assert.equal(numbered(spec).length, 3, 'Server total / existing limit gives three pages');
		for (const button of numbered(spec)) {
			const value = Number(button.textContent);
			assert.equal(button.getAttribute('aria-label'), value === page ? selectedLabel(spec, value) : numberedLabel(spec, value));
			assert.equal(button.getAttribute('aria-current'), value === page ? 'true' : null);
		}
		assert.equal(direction(spec, false).disabled, page === 1);
		assert.equal(direction(spec, true).disabled, page === 3);
	}
	async function assertPage(spec, page, initialInput) {
		await waitFor(() => pager(spec)?.querySelector('[aria-current="true"]')?.textContent === String(page) && !numbered(spec).find(node => node.disabled) && reads(spec).at(-1)?.variables.input.page === page);
		assert.deepEqual(reads(spec).at(-1).variables.input, { ...initialInput, page }, 'Only page changes in request input');
		labels(spec, page);
	}
	try {
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale; await i18n.changeLanguage(locale);
			for (const spec of specs) {
				mount(spec);
				if (spec.chooser) {
					await waitFor(() => document.querySelector('#gym-access-page > .gym-access-page-heading button:not([disabled])'));
					click(document.querySelector('.gym-access-page-heading button'));
					await waitFor(() => pager(spec));
					flushSync(() => Simulate.change(document.getElementById('gym-access-search'), { target: { value: 'Fixture gym search' } }));
					await waitFor(() => reads(spec).at(-1)?.variables.input.search.text === 'Fixture gym search' && pager(spec));
					const list = [...document.querySelectorAll('.MuiPagination-root')].find(node => node.getAttribute('aria-label') === t('trainer-gym-access', 'Access pages'));
					assert([...list.querySelectorAll('button')].every(button => button.disabled), 'Access list stays locked while form is open');
				}
				await waitFor(() => pager(spec) && !numbered(spec).some(button => button.disabled));
				const initialInput = reads(spec)[0].variables.input;
				const input = spec.chooser ? reads(spec).at(-1).variables.input : initialInput;
				assert.equal(input.limit, spec.limit);
				if (spec.scope) assert.equal(input.search.gymId, id);
				if (spec.name === 'Program Reviews') assert.deepEqual(input.search, { programId: id });
				if (spec.name === 'Gym Access list') assert.deepEqual(input.search, {});
				if (spec.category === 'myBookings') assert.deepEqual(input.search, { period: 'HISTORY' });
				if (spec.category === 'trainerReservations') assert.deepEqual(input.search, { period: 'HISTORY', reservationStatus: 'COMPLETED' });
				labels(spec, 1);
				const otherReads = spec.other ? requests.filter(request => request.name === spec.other).length : 0;
				const sequenceStart = reads(spec).length;
				click(numbered(spec)[1]); await assertPage(spec, 2, input);
				click(numbered(spec)[0]); await assertPage(spec, 1, input);
				click(direction(spec, true)); await assertPage(spec, 2, input);
				click(direction(spec, false)); await assertPage(spec, 1, input);
				assert.deepEqual(reads(spec).slice(sequenceStart).map(request => request.variables.input.page), [2, 1, 2, 1]);
				if (spec.other) assert.equal(requests.filter(request => request.name === spec.other).length, otherReads, 'Independent pager does not refetch the other list');
				if (spec.category === 'myBookings' || spec.category === 'trainerReservations') {
					assert(navigations.every(nav => nav.url.query.category === spec.category && nav.url.query.marker === 'preserve' && nav.url.query.period === 'HISTORY' && nav.options.shallow && nav.options.scroll === false));
					if (spec.category === 'trainerReservations') assert(navigations.every(nav => nav.url.query.status === 'COMPLETED'));
				}
				if (spec.name === 'Gym Access list') assert.equal(requests.filter(request => request.name === 'GetGyms').length, 0, 'Paging access history never opens chooser');
				pass(locale + ' / ' + spec.name + ': real root/items, page count, numbered/previous/next navigation, limit and request filters');
				unmount();
			}
			for (const spec of specs.filter(spec => spec.input || spec.scope)) {
				mount(spec, true);
				const mobileScope = () => spec.name === 'Program catalog' ? document.querySelector('.discovery-pagination-mobile') : scope(spec)?.querySelector(spec.scope ? '.gym-section-pagination' : '.gym-pagination');
				const nextText = spec.name === 'Program catalog' ? t('common', 'Program results.Next') : t('gyms', 'pagination.next');
				const previousText = spec.name === 'Program catalog' ? t('common', 'Program results.Previous') : t('gyms', 'pagination.previous');
				const button = text => [...(mobileScope()?.querySelectorAll('button') ?? [])].find(node => node.textContent === text);
				await waitFor(() => button(nextText) && !button(nextText).disabled);
				const input = reads(spec)[0].variables.input;
				const otherReads = spec.other ? requests.filter(request => request.name === spec.other).length : 0;
				if (spec.name !== 'Program catalog') assert.equal(scope(spec).querySelector('.MuiPagination-root'), null, 'Gym mobile keeps custom controls');
				assert(button(previousText).disabled);
				click(button(nextText));
				await waitFor(() => reads(spec).at(-1)?.variables.input.page === 2 && button(previousText) && !button(previousText).disabled);
				assert.deepEqual(reads(spec).at(-1).variables.input, { ...input, page: 2 });
				assert(mobileScope().textContent.includes(spec.name === 'Program catalog' ? t('common', 'Program results.Page', { page: 2, pages: 3 }) : t('gyms', 'pagination.page', { page: 2, total: 3 })));
				click(button(previousText));
				await waitFor(() => reads(spec).at(-1)?.variables.input.page === 1 && button(previousText)?.disabled);
				assert.deepEqual(reads(spec).at(-1).variables.input, input);
				if (spec.other) assert.equal(requests.filter(request => request.name === spec.other).length, otherReads);
				pass(locale + ' / ' + spec.name + ': existing custom mobile controls, labels, page count and navigation preserved');
				unmount();
			}
		}
		console.log(checks + ' pagination localization groups passed. No live API, mutations or database operations.');
	} finally { unmount(); global.fetch = originalFetch; dom.window.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
