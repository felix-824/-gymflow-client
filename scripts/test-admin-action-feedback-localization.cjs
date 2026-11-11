// Real Admin page handlers and SweetAlert helper; all requests/dialogs use owned in-memory transports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const base = path.resolve(__dirname, '..');
const copy = value => JSON.parse(JSON.stringify(value));
const resource = (locale, namespace) => JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8'));

function load(file, mocks = {}, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
		fileName: file,
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.React, esModuleInterop: true },
	}).outputText;
	const module = { exports: {} };
	cache.set(file, module.exports);
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		return load(name.endsWith('.json') ? target : fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx', mocks, cache);
	}, module, module.exports);
	return module.exports;
}

let checks = 0;
const pass = message => { checks++; console.log('PASS ' + message); };
async function main() {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="root"></div>');
	const previous = Object.fromEntries(['window', 'document', 'IS_REACT_ACT_ENVIRONMENT'].map(name => [name, Object.getOwnPropertyDescriptor(global, name)]));
	global.window = dom.window;
	global.document = dom.window.document;
	global.IS_REACT_ACT_ENVIRONMENT = true;
	const { createRoot } = require('react-dom/client');
	const { act } = require('react-dom/test-utils');
	const root = createRoot(document.getElementById('root'));
	const localeState = { language: 'en' };
	const state = { failure: 'mutation', confirm: true, holdError: false, resolveError: null, failedRead: false, mutationGate: null };
	const alerts = [], queries = [], mutations = [], refetches = [], events = [];
	const diagnostic = 'Private Apollo/network diagnostic <b>database detail</b> & validation internals';
	const failure = () => Object.assign(new Error(diagnostic), { graphQLErrors: [{ message: diagnostic }], networkError: new Error('Private transport detail') });
	const helpers = load('libs/sweetAlert.ts', {
		'sweetalert2': { fire: async options => {
			alerts.push(copy(options));
			events.push('dialog:' + options.icon);
			if (options.icon === 'error' && state.holdError) await new Promise(resolve => { state.resolveError = resolve; });
			return { isConfirmed: state.confirm, isDismissed: !state.confirm };
		} },
		'animate.css': {}, 'next-i18next': { i18n: localeState }, './config': { Messages: {} },
	});
	const queriesDocument = load('apollo/admin/query.ts');
	const mutationsDocument = load('apollo/admin/mutation.ts');
	const box = ({ children }) => React.createElement(React.Fragment, null, children);
	const noop = () => null;
	try {
		for (const surface of ['users', 'programs']) {
			const router = { locale: 'en' };
			let controls, pagination;
			const rows = surface === 'users'
				? [{ _id: 'a'.repeat(24), memberNick: '작성자 Артур & name', memberFullName: '原文 Имя', memberAddress: '서울 улица 12' }]
				: [{ _id: 'b'.repeat(24), programName: '직접 작성한 Программа', programDesc: 'Original описание & coaching.', programAddress: '부산 улица 34', programImages: ['uploads/program/first.png', 'uploads/program/second.webp'], programRevision: 7 }];
			const originalRows = copy(rows);
			const inquiry = surface === 'users'
				? { page: 2, limit: 10, sort: 'createdAt', search: { memberStatus: 'ACTIVE', memberType: 'USER', text: 'Артур' } }
				: { page: 2, limit: 10, sort: 'createdAt', direction: 'DESC', search: { programStatus: 'PAUSED', locationList: ['BUSAN'], text: 'Программа' } };
			const data = surface === 'users'
				? { getAllMembersByAdmin: { list: rows, metaCounter: [{ total: 40 }] } }
				: { getAllProgramsByAdmin: { list: rows, metaCounter: [{ total: 40 }] } };
			const panel = props => {
				controls = props;
				return React.createElement('div', { 'data-fixture-list': surface }, (props.members ?? props.programs).map(row =>
					React.createElement('p', { key: row._id }, row.memberNick ?? row.programName)));
			};
			const mocks = {
				// A fresh route value on rerender also detects stale callbacks capturing the previous locale.
				'next/router': { useRouter: () => ({ ...router }) },
				'../../../libs/components/layout/LayoutAdmin': { __esModule: true, default: Component => Component },
				'../../../libs/components/admin/users/MemberList': { MemberPanelList: panel },
				'../../../libs/components/admin/programs/ProgramList': { ProgramPanelList: panel },
				'../../../libs/sweetAlert': helpers,
				'../../../apollo/admin/query': queriesDocument,
				'../../../apollo/admin/mutation': mutationsDocument,
				'@mui/material': Object.fromEntries(['Button', 'Tab', 'Tabs', 'IconButton', 'InputAdornment', 'MenuItem', 'OutlinedInput', 'Select'].map(name => [name, box])),
				'@mui/material/Select': { __esModule: true, default: box },
				'@mui/material/MenuItem': { __esModule: true, default: box },
				'@mui/material/TablePagination': { __esModule: true, default: props => { pagination = props; return null; } },
				'@mui/icons-material/SearchRounded': { __esModule: true, default: noop },
				'@mui/icons-material/CloseRounded': { __esModule: true, default: noop },
				'@apollo/client': {
					useQuery: (document, options) => {
						const variables = JSON.stringify(options.variables);
						const latestOptions = React.useRef(options);
						latestOptions.current = options;
						React.useEffect(() => {
							const request = latestOptions.current;
							queries.push({ document, variables: JSON.parse(variables) });
							assert.equal(request.fetchPolicy, 'network-only');
							assert.equal(request.notifyOnNetworkStatusChange, true);
							request.onCompleted(data);
						}, [document, variables]);
						return { loading: false, data, refetch: async variables => {
							refetches.push(copy(variables));
							events.push('refetch');
							if (state.failure === 'refetch' && !state.failedRead) { state.failedRead = true; throw failure(); }
							options.onCompleted(data);
							return { data };
						} };
					},
					useMutation: document => [async options => {
						mutations.push({ document, variables: copy(options.variables) });
						events.push('mutation');
						if (state.mutationGate) await state.mutationGate;
						if (state.failure === 'mutation') throw failure();
						return { data: {} };
					}, { loading: false }],
				},
			};
			const Page = load('pages/_admin/' + surface + '/index.tsx', mocks).default;
			const render = async locale => {
				router.locale = locale;
				// Route locale must win over the helper's deliberately different default i18n locale.
				localeState.language = locale === 'ru' ? 'kr' : 'ru';
				await act(async () => root.render(React.createElement(Page, { key: surface, initialInquiry: copy(inquiry) })));
			};
			const counts = () => [queries.length, mutations.length, refetches.length, alerts.length];
			const preserved = () => {
				assert.deepEqual(rows, originalRows);
				assert.deepEqual(surface === 'users' ? controls.members : controls.programs, originalRows);
				assert(document.querySelector('[data-fixture-list]').textContent.includes(rows[0].memberNick ?? rows[0].programName));
				assert.equal(pagination.page, 1);
				assert.equal(pagination.rowsPerPage, 10);
				assert.equal(pagination.count, 40);
				assert.deepEqual(queries.at(-1).variables, { input: inquiry });
			};
			await render('en');
			const mountedPage = document.querySelector('.content');
			const actions = surface === 'users' ? ['updateMemberHandler'] : ['updateProgramHandler', 'removeProgramHandler'];
			const inputFor = action => action === 'removeProgramHandler' ? rows[0]._id : surface === 'users'
				? { _id: rows[0]._id, memberStatus: 'BLOCK' }
				: { _id: rows[0]._id, programStatus: 'PAUSED', expectedRevision: 7 };
			const documentFor = action => action === 'removeProgramHandler' ? mutationsDocument.REMOVE_PROGRAM_BY_ADMIN
				: surface === 'users' ? mutationsDocument.UPDATE_MEMBER_BY_ADMIN : mutationsDocument.UPDATE_PROGRAM_BY_ADMIN;
			const invoke = async action => {
				await act(async () => { await controls[action](inputFor(action)); await Promise.resolve(); });
			};
			const checkFailure = async (action, locale, kind) => {
				Object.assign(state, { failure: kind, confirm: true, failedRead: false });
				events.length = 0;
				const before = counts();
				await invoke(action);
				assert.equal(mutations.length, before[1] + 1);
				assert.deepEqual(mutations.at(-1), { document: documentFor(action), variables: { input: inputFor(action) } });
				assert.equal(queries.length, before[0]);
				const expectedReads = surface === 'users' ? (kind === 'refetch' ? 1 : 0) : (kind === 'refetch' ? 2 : 1);
				assert.equal(refetches.length, before[2] + expectedReads);
				for (const request of refetches.slice(before[2])) assert.deepEqual(request, { input: inquiry });
				assert.equal(alerts.length, before[3] + (surface === 'users' ? 1 : 2));
				const expectedLocale = ['en', 'kr', 'ru'].includes(locale) ? locale : 'en';
				assert.deepEqual(alerts.at(-1), { icon: 'error', text: resource(expectedLocale, 'dialogs')['Request error'], showConfirmButton: false });
				assert(!JSON.stringify(alerts.slice(before[3])).includes(diagnostic));
				assert(!document.body.textContent.includes(diagnostic));
				assert.deepEqual(events, [ ...(surface === 'users' ? [] : ['dialog:question']), 'mutation', ...Array(expectedReads).fill('refetch'), 'dialog:error' ]);
				preserved();
			};
			for (const action of actions) {
				for (const kind of ['mutation', 'refetch']) {
					for (const locale of ['en', 'kr', 'ru', undefined, 'unsupported']) {
						await render(locale);
						await checkFailure(action, locale, kind);
						pass(surface + '/' + action + ': ' + kind + ' failure, ' + String(locale) + ' safe route copy, exact dialog/options/payload/refetch counts');
					}
				}
				await render('kr');
				await checkFailure(action, 'kr', 'mutation');
				const beforeSwitch = counts();
				await render('ru');
				assert.equal(document.querySelector('.content'), mountedPage);
				assert.deepEqual(counts(), beforeSwitch);
				await checkFailure(action, 'ru', 'mutation');
				pass(surface + '/' + action + ': mounted KR→RU dispatches nothing; next feedback uses RU despite global KR');

				await render('kr');
				let releaseMutation, pendingFailure;
				state.mutationGate = new Promise(resolve => { releaseMutation = resolve; });
				const beforePending = counts();
				await act(async () => { pendingFailure = controls[action](inputFor(action)); await Promise.resolve(); });
				assert.equal(mutations.length, beforePending[1] + 1);
				const beforePendingSwitch = counts();
				await render('ru');
				assert.equal(document.querySelector('.content'), mountedPage);
				assert.deepEqual(counts(), beforePendingSwitch);
				await act(async () => { releaseMutation(); await pendingFailure; await Promise.resolve(); });
				state.mutationGate = null;
				assert.deepEqual(alerts.at(-1), { icon: 'error', text: resource('ru', 'dialogs')['Request error'], showConfirmButton: false });
				assert.equal(mutations.length, beforePending[1] + 1);
				assert.deepEqual(mutations.at(-1), { document: documentFor(action), variables: { input: inputFor(action) } });
				assert.equal(refetches.length, beforePending[2] + (surface === 'users' ? 0 : 1));
				preserved();
				pass(surface + '/' + action + ': a KR request failing after mounted RU switch uses RU at feedback invocation');

				Object.assign(state, { failure: '', confirm: false });
				if (surface === 'programs') {
					const before = counts();
					await invoke(action);
					assert.deepEqual(counts(), [before[0], before[1], before[2], before[3] + 1]);
					const dialog = alerts.at(-1), labels = resource('ru', 'admin-programs'), buttons = resource('ru', 'dialogs');
					assert.equal(dialog.icon, 'question');
					assert.equal(dialog.text, labels[action === 'removeProgramHandler' ? 'confirmRemove' : 'confirmStatusChange']);
					assert.equal(dialog.confirmButtonText, buttons.Confirm);
					assert.equal(dialog.cancelButtonText, buttons.Cancel);
					pass(action + ': unchanged localized confirmation; cancellation sends no mutation/refetch');
				}
				state.confirm = true;
				const beforeSuccess = counts();
				events.length = 0;
				await invoke(action);
				assert.deepEqual(counts(), [beforeSuccess[0], beforeSuccess[1] + 1, beforeSuccess[2] + 1, beforeSuccess[3] + (surface === 'users' ? 0 : 1)]);
				assert.deepEqual(mutations.at(-1), { document: documentFor(action), variables: { input: inputFor(action) } });
				assert.deepEqual(refetches.at(-1), { input: inquiry });
				assert.deepEqual(events, [...(surface === 'users' ? [] : ['dialog:question']), 'mutation', 'refetch']);
				preserved();
				pass(surface + '/' + action + ': success retains request order, no new success dialog, authored data/filters/pagination/images');

				Object.assign(state, { failure: 'mutation', holdError: true });
				let settled = false, pending;
				await act(async () => { pending = controls[action](inputFor(action)).then(() => { settled = true; }); await Promise.resolve(); });
				assert.equal(typeof state.resolveError, 'function');
				assert.equal(settled, surface === 'programs', 'Users awaits its error dialog; Programs retains fire-and-forget behavior');
				await act(async () => { state.resolveError(); await pending; });
				Object.assign(state, { holdError: false, resolveError: null });
				pass(surface + '/' + action + ': original error-dialog Promise timing preserved');
			}
		}
	} finally {
		await act(async () => root.unmount());
		dom.window.close();
		for (const [name, descriptor] of Object.entries(previous)) {
			if (descriptor) Object.defineProperty(global, name, descriptor);
			else delete global[name];
		}
	}
	console.log(checks + ' Admin action feedback localization checks passed. No HTTP/database or real-record writes.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
