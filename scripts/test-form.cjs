const assert = require('node:assert/strict');
const path = require('node:path');

// DOM unit tests for stateful form behavior; no browser/server or application data is used.
module.exports = async function runFormChecks(loadTs, forms, options = {}) {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' });
	global.window = dom.window; global.document = dom.window.document;
	global.FormData = dom.window.FormData;
	global.IS_REACT_ACT_ENVIRONMENT = true;
	const React = require('react');
	const i18n = require('i18next').createInstance();
	const resources = Object.fromEntries(
		['en', 'kr', 'ru'].map((locale) => [
			locale,
			{
				common: JSON.parse(
					require('node:fs').readFileSync(path.join(__dirname, '../public/locales', locale, 'common.json'), 'utf8'),
				),
				gyms: JSON.parse(
					require('node:fs').readFileSync(path.join(__dirname, '../public/locales', locale, 'gyms.json'), 'utf8'),
				),
			},
		]),
	);
	await i18n.init({ resources, lng: 'en', ns: ['common', 'gyms'], defaultNS: 'common', initImmediate: false });
	const { createRoot } = require('react-dom/client');
	const { act, Simulate } = require('react-dom/test-utils');
	const program = { _id: 'a'.repeat(24), programRevision: 0, programName: 'Paused strength', programType: 'PT_1ON1', programCategory: 'MUSCLE_GAIN', programLocation: 'SEOUL', programPrice: 0, programDuration: 60, programCapacity: 1, programAddress: 'Seoul gym', programImages: ['uploads/program/a.png'], programStatus: 'PAUSED' };
	const router = {
		isReady: true,
		query: {
			programId: program._id,
			input: JSON.stringify({ page: 2, limit: 5, search: { programStatus: 'PAUSED' } }),
		},
		push: async (url) => { state.navigation.push(url); if (state.navigationError) throw new Error('Navigation failed'); },
	};
	const state = {
		program,
		queries: [],
		mutations: [],
		failMutation: false,
		uploadError: false,
		uploads: [],
		waitMutation: null,
		uploadResult: null, persistMutations: false, authEvents: [],
		mobile: false,
		failLookup: false, read: null, navigation: [], success: [], scrolled: [],
		reservationRead: null, failReservations: false, policyError: '',
		confirmRefresh: true, confirmations: [], unknownMutation: false, feedbackError: false, navigationError: false,
		generatedKeys: [], createError: null, createMalformed: false,
		gyms: [], failGyms: false,
	};
	Object.defineProperty(dom.window, 'crypto', { value: { randomUUID: () => { const key = require('node:crypto').randomUUID(); state.generatedKeys.push(key); return key; } } });
	dom.window.HTMLElement.prototype.scrollIntoView = function () { state.scrolled.push(this); };
	let trainer = { _id: 'b'.repeat(24), memberType: 'TRAINER' }, token = 'test-token';
	const variables = { userVar: () => trainer, authReadyVar: () => true };
	const client = { query: async (request) => {
		state.queries.push(request);
		assert.equal(request.fetchPolicy, 'no-cache');
		assert.deepEqual(request.context, { queryDeduplication: false, handleErrorLocally: true });
		if (request.query === 'GET_MY_APPROVED_GYMS') {
			const { page, limit, search } = request.variables.input;
			assert([20, 100].includes(limit));
			assert.deepEqual(Object.keys(request.variables.input).sort(), ['limit', 'page', 'search']);
			assert.equal(search.gymStatus, undefined);
			if (state.failGyms) throw new Error('Gym read failed');
			const list = state.gyms.filter((gym) => !search.text || gym.gymName.includes(search.text));
			return { data: { getMyApprovedGyms: { list: list.slice((page - 1) * limit, page * limit), metaCounter: [{ total: list.length }] } } };
		}
		if (request.query === 'GET_TRAINER_RESERVATIONS') {
			assert.deepEqual(request.variables.input, { page: request.variables.input.page, limit: 100, search: { programId: router.query.programId.toLowerCase(), period: 'UPCOMING' } });
			if (state.failReservations) throw new Error('Reservation read failed');
			return { data: { getTrainerReservations: state.reservationRead ? await state.reservationRead(request.variables.input) : { list: [], metaCounter: [{ total: 0 }] } } };
		}
		assert.equal(request.query, 'GET_TRAINER_PROGRAMS');
		assert.deepEqual(request.variables.input, { page: request.variables.input.page, limit: 100, sort: 'createdAt', direction: 'DESC', search: {} });
		if (state.failLookup) throw new Error('Network unavailable');
		const result = state.read ? await state.read(request.variables.input) : { list: [state.program], metaCounter: [{ total: 1 }] };
		return { data: { getTrainerPrograms: result } };
	} };
	function useMutation(name) {
		const [loading, setLoading] = React.useState(false);
		const mutate = React.useCallback(async (request) => {
			setLoading(true); state.mutations.push({ name, ...request });
			try {
				if (state.waitMutation) await state.waitMutation;
				if (name === 'CREATE_PROGRAM' && state.createError) throw state.createError;
				if (name === 'CREATE_PROGRAM' && state.createMalformed) return { data: {} };
				if (state.failMutation) throw Object.assign(new Error('Program has changed. Refresh and review the latest data.'), { graphQLErrors: [{ message: 'Program has changed. Refresh and review the latest data.', extensions: { reason: 'PROGRAM_REVISION_CONFLICT' } }] });
				if (state.unknownMutation) throw new Error('Connection lost after dispatch');
				if (state.policyError) throw Object.assign(new Error(state.policyError), { graphQLErrors: [{ message: state.policyError, extensions: { code: 'BAD_REQUEST' } }] });
				const revision = request.variables.input.expectedRevision + 1;
				if (state.persistMutations) state.program = { ...state.program, ...request.variables.input, programRevision: revision };
				return { data: name === 'UPDATE_PROGRAM' ? { updateProgram: { _id: request.variables.input._id, programRevision: revision } } : { createProgram: { _id: program._id, memberId: trainer._id, programRevision: 0 } } };
			} finally { setLoading(false); }
		}, [name]);
		return [mutate, { loading }];
	}
	const Component = loadTs(path.join(__dirname, '../libs/components/mypage/AddNewProgram.tsx'), {
		...Object.fromEntries(['ArrowBackRounded', 'CheckCircleOutlineRounded', 'PersonOutlineRounded', 'GroupsOutlined', 'VideocamOutlined', 'AddPhotoAlternateOutlined', 'DeleteOutlineRounded', 'InfoOutlined'].map(name => ['@mui/icons-material/' + name, { __esModule: true, default: props => React.createElement('svg', props) }])),
		'next/router': { useRouter: () => router },
		'next/link': {
			__esModule: true,
			default: ({ href, children, passHref, ...props }) =>
				React.createElement(
					'a',
					{ ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query) },
					children,
				),
		},
		'next-i18next': { useTranslation: (namespace) => ({ t: i18n.getFixedT(null, namespace) }) },
		'./TrainerWorkspaceNavigation': { TrainerWorkspaceHeader: () => null, TrainerWorkspaceNavigation: () => null },
		'@mui/material': { useMediaQuery: () => state.mobile },
		'../../program': forms,
		'../../auth': { getJwtToken: () => token, getAuthSessionId: () => token, ensureAccessToken: async () => { state.authEvents.push('ensure'); return token; }, invalidateSession: () => {}, isAuthenticationError: () => false },
		'../../../apollo/store': variables,
		'@apollo/client': { useApolloClient: () => client, useMutation, useReactiveVar: (variable) => variable() },
		'../../../apollo/user/mutation': { CREATE_PROGRAM: 'CREATE_PROGRAM', UPDATE_PROGRAM: 'UPDATE_PROGRAM' },
		'../../../apollo/user/query': { GET_TRAINER_PROGRAMS: 'GET_TRAINER_PROGRAMS', GET_TRAINER_RESERVATIONS: 'GET_TRAINER_RESERVATIONS' },
		'../apollo/user/query': { GET_MY_APPROVED_GYMS: 'GET_MY_APPROVED_GYMS' },
		'../../sweetAlert': { sweetMixinSuccessAlert: async (message) => { state.success.push(message); if (router.query.programId === undefined) assert.equal(forms.readProgramCreateEnvelope(trainer._id)?.status, 'confirmed'); if (state.feedbackError) throw new Error('Feedback failed'); }, sweetConfirmAlert: async (message) => { state.confirmations.push(message); return state.confirmRefresh; } },
		'axios': { post: async (url, body, config) => {
			state.authEvents.push('post');
			const operations = JSON.parse(body.get('operations'));
			state.uploads.push({ operations, map: JSON.parse(body.get('map')), config });
			if (state.uploadResult) return await state.uploadResult();
			return state.uploadError ? { data: { errors: [{ message: 'Upload rejected' }] } } : { data: { data: { imagesUploader: operations.variables.files.map((_, index) => 'uploads/program/new-' + state.uploads.length + '-' + index + '.png') } } };
		} },
	}).default;
	const root = createRoot(document.getElementById('root'));
	let checks = 0;
	const pass = (name) => { checks++; console.log('PASS ' + name); };
	let controlStyles;
	if (options.checkControlStyles) {
		const shell = document.createElement('div');
		shell.id = 'pc-wrap';
		shell.className = 'trainer-program-editor-layout';
		const mount = document.getElementById('root');
		mount.before(shell);
		shell.appendChild(mount);
		controlStyles = document.createElement('style');
		controlStyles.textContent = require('sass').compile(path.join(__dirname, '../scss/pc/mypage/addNewProgram.scss')).css;
		document.head.appendChild(controlStyles);
	}
	const checkControlStyles = async (mode) => {
		if (!controlStyles) return;
		const css = controlStyles.textContent;
		const style = (field) => {
			// Invalidate JSDOM's style cache after changing native focus/validity state.
			controlStyles.textContent = css;
			return dom.window.getComputedStyle(field);
		};
		const singleFocusEdge = (field) => {
			const computed = style(field);
			const width = parseFloat(computed.outlineWidth || computed.outline);
			assert(width >= 2, mode + ': retain a strong focus indicator');
			assert(parseFloat(computed.outlineOffset) <= -width, mode + ': focus must overlap the native border, not draw an outside frame');
			assert.equal(computed.borderTopWidth, '1px');
		};
		const writes = state.mutations.length;
		for (const id of ['program-name', 'program-location', 'program-address', 'program-description']) {
			let field = document.getElementById(id);
			assert(field, mode + ': ' + id);
			assert.equal(field.closest('.MuiOutlinedInput-root'), null, 'these controls are native, not nested MUI fields');
			const original = field.value;
			const values = field.tagName === 'SELECT'
				? [original, [...field.options].find((option) => option.value !== original).value]
				: ['', id === 'program-description' ? 'A long first line ' + 'x'.repeat(300) + '\nSecond line.' : 'Populated field'];
			for (const value of values) {
				await act(async () => Simulate.change(field, { target: { value } }));
				field = document.getElementById(id);
				field.blur();
				assert.equal(style(field).borderTopWidth, '1px');
				field.focus();
				assert.equal(document.activeElement, field);
				singleFocusEdge(field);
				field.setCustomValidity('Fixture validation error');
				assert.equal(field.validity.valid, false);
				singleFocusEdge(field);
				field.setCustomValidity('');
				field.blur();
			}
			if (field.tagName === 'SELECT') assert.notEqual(style(field).appearance, 'none', 'preserve the native dropdown arrow');
			else {
				field.readOnly = true;
				field.focus();
				singleFocusEdge(field);
				field.blur();
				field.readOnly = false;
			}
			field.disabled = true;
			assert.equal(style(field).borderTopWidth, '1px');
			field.disabled = false;
			await act(async () => Simulate.change(field, { target: { value: original } }));
		}
		assert(document.querySelector('.editor-description-meta').textContent.includes(String(document.getElementById('program-description').value.length)));
		assert.equal(state.mutations.length, writes);
		pass(mode + ': compiled editor CSS gives empty/populated/focused/invalid/disabled/read-only native controls one continuous boundary; select arrow and description counter retained');
	};
	try {
		await act(async () => { root.render(React.createElement(Component)); });
		assert.equal(state.queries[0].query, 'GET_TRAINER_PROGRAMS');
		assert.equal(state.queries[0].variables.input.page, 1);
		assert.equal(document.querySelector('input').value, 'Paused strength');
		await checkControlStyles('Edit Program');
		pass('PAUSED owner lookup ignores list page/filter context without public getProgram');

		await act(async () => Simulate.change(document.querySelector('input[value="ONLINE"]')));
		assert.equal(document.querySelector('#program-location').value, 'ONLINE');
		assert.equal(document.querySelector('#program-location').disabled, true);
		assert.equal([...document.querySelectorAll('input')].some((input) => input.value === 'Seoul gym'), false);
		await act(async () => Simulate.change(document.querySelector('input[value="PT_1ON1"]')));
		assert.equal(document.querySelectorAll('input[type=number]')[2].value, '1');
		assert.equal(document.querySelectorAll('input[type=number]')[2].disabled, true);
		await act(async () => Simulate.change([...document.querySelectorAll('input')].filter((input) => input.type === 'text')[1], { target: { value: 'Seoul gym' } }));
		pass('type changes pair ONLINE location and constrain PT capacity');

		state.uploadError = true;
		const fileInput = document.querySelector('input[type=file]');
		Object.defineProperty(fileInput, 'files', { configurable: true, value: [new dom.window.File(['image'], 'new.png', { type: 'image/png' })] });
		await act(async () => Simulate.change(fileInput));
		assert.deepEqual(state.uploads[0].map, { '0': ['variables.files.0'] });
		assert.equal(state.uploads[0].operations.variables.target, 'program');
		assert.equal(document.querySelectorAll('img').length, 1);
		assert.equal(document.querySelector('[role=alert]').textContent, resources.en.common['Trainer program form']['Upload failed']);
		assert(!document.querySelector('[role=alert]').textContent.includes('Upload rejected'));
		pass('GraphQL upload failure retains existing images and uses a dynamic map');

		state.failMutation = true;
		state.program = { ...program, programRevision: 1, programName: 'Latest server values' };
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(document.querySelector('input').value, 'Paused strength');
		assert.ok(document.querySelector('[role=alert]').textContent.includes('Program has changed'));
		assert.equal(state.mutations.length, 1);
		assert.equal(state.mutations[0].variables.input.expectedRevision, 0);
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, 1);
		const refreshButton = () => [...document.querySelectorAll('button')].find(button => button.textContent === resources.en.common['Trainer program form']['Refresh latest']);
		state.confirmRefresh = false;
		await act(async () => refreshButton().click());
		assert.equal(document.querySelector('input').value, 'Paused strength');
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		state.confirmRefresh = true;
		await act(async () => refreshButton().click());
		assert.equal(document.querySelector('input').value, 'Latest server values');
		assert.equal(state.mutations.length, 1);
		assert.equal(state.confirmations.length, 2);
		pass('stale revision preserves draft and blocks SAVE; only confirmed refresh replaces fields and revision');

		state.failMutation = false;
		let release;
		state.waitMutation = new Promise((resolve) => { release = resolve; });
		await act(async () => {
			Simulate.submit(document.querySelector('form'));
			Simulate.submit(document.querySelector('form'));
		});
		assert.equal(state.mutations.length, 2);
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		await act(async () => { release(); });
		assert.equal(state.mutations[1].variables.input._id, program._id);
		assert.equal(state.mutations[1].variables.input.expectedRevision, 1);
		assert.equal(state.mutations[1].variables.input.programStatus, undefined);
		assert.deepEqual(JSON.parse(state.navigation.at(-1).query.input), forms.readTrainerProgramsInquiry(router.query.input));
		pass('pending submit is locked and sends only permitted update fields');

		for (const locale of ['en', 'kr', 'ru']) {
			const keys = Object.keys(resources.en.common['Trainer program form']).sort();
			assert.deepEqual(Object.keys(resources[locale].common['Trainer program form']).sort(), keys);
			for (const key of keys) {
				const translated = i18n.getFixedT(locale)('Trainer program form.' + key, { count: 3, index: 2 });
				assert.ok(
					translated && !translated.includes('{{') && translated !== 'Trainer program form.' + key,
					locale + ' ' + key,
				);
			}
		}
		for (const locale of ['en', 'kr', 'ru']) {
			await i18n.changeLanguage(locale);
			await act(async () => Simulate.submit(document.querySelector('form')));
			assert.equal(state.success.at(-1), resources[locale].common['Trainer program form'].Updated);
		}
		assert.equal(state.mutations[2].variables.input.expectedRevision, 2);
		await i18n.changeLanguage('en');
		pass('EN/KR/RU form translations, interpolation and update success feedback resolve');

		state.waitMutation = null;
		router.query = {};
		state.mobile = true;
		await act(async () => root.render(React.createElement(Component, { key: 'create' })));
		assert.equal(document.querySelector('#program-name').value, '');
		await checkControlStyles('Create Program');
		assert.deepEqual(
			[...document.querySelectorAll('section')].map((section) => section.className.split(' ').at(-1)),
			['editor-basics', 'editor-pricing', 'editor-location', 'editor-photos', 'editor-description', 'editor-confirm'],
		);
		assert.equal(document.querySelectorAll('#program-description').length, 1);
		const writesBeforeValidation = state.mutations.length;
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(document.activeElement, document.querySelector('.editor-error'));
		assert.equal(state.scrolled.at(-1), document.activeElement);
		document.activeElement.blur();
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(document.activeElement, document.querySelector('.editor-error'));
		assert.ok(document.querySelector('.editor-error').textContent.includes('3–100'));
		assert.equal(state.mutations.length, writesBeforeValidation);
		await act(async () => {
			Simulate.change(document.querySelector('#program-name'), { target: { value: 'Real group training' } });
		});
		await act(async () => {
			Simulate.change(document.querySelector('#program-address'), { target: { value: 'Seoul studio' } });
		});
		await act(async () => Simulate.change(document.querySelector('input[value="GROUP_CLASS"]')));
		assert.equal(document.querySelector('#programCapacity').disabled, false);
		await act(async () => Simulate.change(document.querySelector('#programCapacity'), { target: { value: '8' } }));
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.ok(document.querySelector('[role=alert]').textContent.includes('at least one'));
		assert.equal(state.mutations.length, writesBeforeValidation);
		pass('mobile section and keyboard order, create defaults, group capacity and validation block invalid writes');

		state.uploadError = false;
		const chooseFile = async (name = 'new.png', type = 'image/png', count = 1) => {
			const input = document.querySelector('input[type=file]');
			Object.defineProperty(input, 'files', {
				configurable: true,
				value: Array.from({ length: count }, () => new dom.window.File(['image'], name, { type })),
			});
			await act(async () => Simulate.change(input));
		};
		let uploadCount = state.uploads.length;
		await chooseFile('invalid.gif', 'image/gif');
		assert.equal(state.uploads.length, uploadCount);
		assert.ok(document.querySelector('[role=alert]').textContent.includes('JPEG'));
		await chooseFile('new.png', 'image/png', 6);
		assert.equal(state.uploads.length, uploadCount);
		assert.ok(document.querySelector('[role=alert]').textContent.includes('5'));
		await chooseFile();
		assert.equal(document.querySelectorAll('.editor-photo').length, 1);
		assert.equal(document.querySelector('.editor-photo small').textContent, 'Primary image');
		const newCreate = () => [...document.querySelectorAll('button')].find(button => Object.values(resources).some(resource => button.textContent === resource.common['Trainer program form']['New create']));
		const assertFreshCreate = () => {
			assert.equal(document.querySelector('#program-name').value, '');
			assert.equal(document.querySelector('input[name="programType"]:checked').value, 'PT_1ON1');
			assert.equal(document.querySelector('#program-category').value, 'WEIGHT_LOSS');
			assert.equal(document.querySelector('#program-location').value, 'SEOUL');
			assert.equal(document.querySelector('#program-address').value, '');
			assert.equal(document.querySelector('#program-description').value, '');
			assert.deepEqual([...document.querySelectorAll('input[type=number]')].map(input => input.value), ['0', '60', '1']);
			assert.equal(document.querySelectorAll('.editor-photo').length, 0);
			assert.equal(document.querySelector('input[type=file]').value, '');
			assert.equal(document.querySelector('[role=alert]'), null);
			assert.equal(document.querySelector('button[type=submit]').disabled, false);
			assert.equal(newCreate(), undefined);
			assert.equal(forms.readProgramCreateEnvelope(trainer._id), null);
		};
		const fillCreate = async () => {
			await act(async () => Simulate.change(document.querySelector('input[value="GROUP_CLASS"]')));
			for (const [id, value] of Object.entries({
				'program-name': 'Strength & Performance PT', 'program-category': 'MUSCLE_GAIN',
				'program-location': 'BUSAN', 'program-address': 'Busan training studio',
				'programPrice': '45000', 'programDuration': '90', 'programCapacity': '8',
				'program-description': 'Strength coaching and technique practice.',
			})) await act(async () => Simulate.change(document.getElementById(id), { target: { value } }));
			await chooseFile();
		};
		for (const locale of ['en', 'kr', 'ru']) {
			await i18n.changeLanguage(locale);
			if (newCreate()) {
				await act(async () => newCreate().click());
				assertFreshCreate();
				await fillCreate();
			}
			await act(async () => Simulate.submit(document.querySelector('form')));
			assert.equal(state.success.at(-1), resources[locale].common['Trainer program form'].Created);
		}
		await i18n.changeLanguage('en');
		assert.equal(state.mutations.at(-1).name, 'CREATE_PROGRAM');
		assert.equal(state.mutations.at(-1).variables.input.programCapacity, 8);
		assert.equal(state.mutations.at(-1).variables.input._id, undefined);
		assert.equal(state.mutations.at(-1).variables.input.programStatus, undefined);
		pass('file format and total-image limit, primary image, and create payload without client-owned status');

		const completedCreate = forms.readProgramCreateEnvelope(trainer._id);
		const writesBeforeReentry = state.mutations.length, uploadsBeforeReentry = state.uploads.length;
		const keysBeforeReentry = state.generatedKeys.length;
		assert.equal(completedCreate.status, 'confirmed');
		assert.equal(state.navigation.at(-1).query.category, 'myPrograms');
		router.query = { category: 'myPrograms' };
		await act(async () => root.render(React.createElement('div', null, 'Programs test destination')));
		router.query = { category: 'addProgram' };
		await act(async () => root.render(React.createElement(Component)));
		assertFreshCreate();
		assert.equal(state.mutations.length, writesBeforeReentry);
		assert.equal(state.uploads.length, uploadsBeforeReentry);
		assert.equal(state.generatedKeys.length, keysBeforeReentry);
		pass('successful Create -> Programs -> Create clears confirmed receipt, every field, image and success state without writes/uploads');

		await fillCreate();
		const draftPhoto = document.querySelector('.editor-photo img').src;
		await act(async () => root.render(React.createElement(Component)));
		assert.equal(document.querySelector('#program-name').value, 'Strength & Performance PT');
		assert.equal(document.querySelector('#program-category').value, 'MUSCLE_GAIN');
		assert.equal(document.querySelector('#program-location').value, 'BUSAN');
		assert.equal(document.querySelector('#program-description').value, 'Strength coaching and technique practice.');
		assert.equal(document.querySelector('.editor-photo img').src, draftPhoto);
		assert.equal(forms.readProgramCreateEnvelope(trainer._id), null);
		assert.equal(state.generatedKeys.length, keysBeforeReentry);
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.notEqual(state.mutations.at(-1).variables.input.createRequestId, completedCreate.createRequestId);
		assert.equal(state.generatedKeys.length, keysBeforeReentry + 1);
		pass('ordinary rerender preserves unsaved fields/images; next valid submission creates a fresh idempotency identity');

		await act(async () => newCreate().click());
		assertFreshCreate();
		assert.equal(state.uploads.length, uploadsBeforeReentry + 1);
		pass('Start new submission resets all form/image/success state without deleting or uploading persisted assets');
		await fillCreate();
		await act(async () => document.querySelector('.editor-remove-photo').click());
		assert.equal(document.querySelectorAll('.editor-photo').length, 0);
		await act(async () => Simulate.change(document.querySelector('input[value="ONLINE"]')));
		assert.equal(document.querySelector('#program-address'), null);
		assert.equal(document.querySelector('#program-location').value, 'ONLINE');
		await chooseFile();
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.at(-1).variables.input.programType, 'ONLINE');
		assert.equal(state.mutations.at(-1).variables.input.programLocation, 'ONLINE');
		assert.equal(state.mutations.at(-1).variables.input.programAddress, undefined);
		pass('image removal and online create omit physical address while preserving capacity');

		// Create recovery models a committed-but-lost response: explicit retry only, original envelope.
		await act(async () => newCreate().click());
		assertFreshCreate();
		await fillCreate();
		state.unknownMutation = true;
		const keysBefore = state.generatedKeys.length, createsBefore = state.mutations.length, uploadsBefore = state.uploads.length;
		await act(async () => { Simulate.submit(document.querySelector('form')); Simulate.submit(document.querySelector('form')); });
		assert.equal(state.mutations.length, createsBefore + 1);
		assert.equal(state.generatedKeys.length, keysBefore + 1);
		const envelope = forms.readProgramCreateEnvelope(trainer._id);
		assert.equal(envelope.status, 'unresolved');
		assert.equal(envelope.createRequestId, state.mutations.at(-1).variables.input.createRequestId);
		assert.equal(state.mutations.at(-1).variables.input.expectedRevision, undefined);
		await act(async () => Simulate.change(document.querySelector('#program-name'), { target: { value: 'Later unsent edits' } }));
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, createsBefore + 1);
		const recoverCreate = () => [...document.querySelectorAll('button')].find(button => button.textContent === resources.en.common['Trainer program form']['Recover create']);
		await act(async () => recoverCreate().click());
		assert.deepEqual(state.mutations.at(-1).variables.input, { ...envelope.payload, createRequestId: envelope.createRequestId });
		assert.equal(state.generatedKeys.length, keysBefore + 1);
		pass('Create key generated once; rapid submits locked; uncertain retry uses frozen payload despite draft edits');

		await act(async () => root.render(React.createElement(Component, { key: 'create-f5' })));
		assert.equal(state.mutations.length, createsBefore + 2);
		assert.equal(document.querySelector('#program-name').value, envelope.payload.programName);
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		const originalTrainer = trainer;
		trainer = { ...trainer, _id: 'c'.repeat(24) };
		await act(async () => root.render(React.createElement(Component, { key: 'create-other-owner' })));
		assert.equal(document.querySelector('#program-name').value, '');
		assert.equal(recoverCreate(), undefined);
		trainer = originalTrainer;
		await act(async () => root.render(React.createElement(Component, { key: 'create-original-owner' })));
		assert.equal(document.querySelector('#program-name').value, envelope.payload.programName);
		assert.equal(state.mutations.length, createsBefore + 2);
		pass('F5/remount restores same-owner unresolved payload without retry; another owner cannot restore it');

		state.unknownMutation = false; state.feedbackError = true;
		await act(async () => recoverCreate().click());
		assert.equal(forms.readProgramCreateEnvelope(trainer._id).status, 'confirmed');
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		assert.equal(recoverCreate(), undefined);
		assert.equal(document.querySelector('[role=alert]').textContent, resources.en.common['Trainer program form'].Created);
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, createsBefore + 3);
		state.feedbackError = false;
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, createsBefore + 3);
		assert.equal(state.uploads.length, uploadsBefore);
		pass('confirmed Create is marked before feedback; feedback failure cannot unlock repeated submits or replay uploads');

		state.confirmRefresh = false;
		await act(async () => newCreate().click());
		assert.equal(forms.readProgramCreateEnvelope(trainer._id).status, 'confirmed');
		state.confirmRefresh = true;
		await act(async () => newCreate().click());
		assertFreshCreate();
		await fillCreate();
		state.navigationError = true;
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.notEqual(state.mutations.at(-1).variables.input.createRequestId, envelope.createRequestId);
		assert.equal(forms.readProgramCreateEnvelope(trainer._id).status, 'confirmed');
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, createsBefore + 4);
		state.navigationError = false;
		pass('deliberate new submission requires confirmation/new key; navigation failure preserves confirmed state');
		await act(async () => root.render(React.createElement(Component, { key: 'confirmed-f5' })));
		assertFreshCreate();
		assert.equal(state.mutations.length, createsBefore + 4);
		assert.equal(state.generatedKeys.length, keysBefore + 2);
		pass('new Create mount after confirmed navigation failure discards only the completed receipt without replaying a request');
		forms.clearProgramCreateEnvelope(trainer._id);
		forms.storeProgramCreateEnvelope({ ...envelope, accessToken: 'excluded', payload: { ...envelope.payload, password: 'excluded' } });
		assert.equal(window.sessionStorage.getItem('gymflow:program-create:' + trainer._id).includes('excluded'), false);
		await act(async () => root.render(React.createElement(Component, { key: 'malformed-create-response' })));
		state.createMalformed = true;
		await act(async () => recoverCreate().click());
		assert.equal(forms.readProgramCreateEnvelope(trainer._id).status, 'unresolved');
		state.createMalformed = false;
		state.createError = { graphQLErrors: [{ message: 'This create request belongs to a different Program submission.' }] };
		await act(async () => recoverCreate().click());
		assert.equal(recoverCreate(), undefined);
		assert.ok(document.querySelector('[role=alert]').textContent.includes('different Program submission'));
		state.createError = null;
		pass('envelope stores only whitelisted business data; malformed response stays unresolved and payload conflict cannot reuse key');

		await act(async () => newCreate().click());
		assertFreshCreate();
		await fillCreate();
		const setItem = dom.window.Storage.prototype.setItem;
		dom.window.Storage.prototype.setItem = () => { throw new Error('Storage disabled'); };
		const writesBeforeStorageFailure = state.mutations.length;
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, writesBeforeStorageFailure);
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		dom.window.Storage.prototype.setItem = setItem;
		await act(async () => newCreate().click());
		pass('unrecoverable storage failure prevents Create dispatch until deliberate restart');

		forms.storeProgramCreateEnvelope(envelope);
		await act(async () => root.render(React.createElement(Component, { key: 'pending-create-account-change' })));
		let resolveCreate;
		state.waitMutation = new Promise(resolve => { resolveCreate = resolve; });
		await act(async () => recoverCreate().click());
		trainer = { ...trainer, _id: 'd'.repeat(24) };
		await act(async () => root.render(React.createElement(Component, { key: 'pending-create-other-owner' })));
		const navigationBefore = state.navigation.length;
		await act(async () => resolveCreate());
		assert.equal(state.navigation.length, navigationBefore);
		assert.equal(forms.readProgramCreateEnvelope(originalTrainer._id).status, 'unresolved');
		assert.equal(forms.readProgramCreateEnvelope(trainer._id), null);
		state.waitMutation = null; trainer = originalTrainer;
		forms.clearProgramCreateEnvelope(trainer._id);
		pass('obsolete Create completion cannot confirm/navigate another owner or clear the original recovery envelope');

		const render = async (key) => act(async () => { root.render(React.createElement(Component, { key })); });
		router.query = { programId: program._id };
		await render('direct');
		assert.equal(document.querySelector('#program-name').value, 'Latest server values');
		pass('direct edit URL loads an owned program without list context');

		state.program = program;
		state.read = (input) => ({ list: input.page === 1 ? Array.from({ length: 100 }, () => ({ ...program, _id: 'd'.repeat(24) })) : [program], metaCounter: [{ total: 101 }] });
		router.query = { programId: program._id, input: JSON.stringify({ page: 99, limit: 1, search: { text: 'nonmatching', programStatus: 'ACTIVE', memberId: 'f'.repeat(24) } }) };
		let before = state.queries.length;
		await render('later');
		assert.deepEqual(state.queries.slice(before).filter(q => q.query === 'GET_TRAINER_PROGRAMS').map(q => q.variables.input.page), [1, 2]);
		assert.equal(document.querySelector('#program-name').value, 'Paused strength');
		assert.deepEqual(JSON.parse(new URL(document.querySelector('.editor-cancel').href).searchParams.get('input')), forms.readTrainerProgramsInquiry(router.query.input));
		pass('later owned page loads despite stale page, status, text and owner filters; Cancel preserves inquiry');

		state.failMutation = true; state.failLookup = true;
		before = state.mutations.length;
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, before + 1);
		assert.equal(document.querySelector('#program-name').value, 'Paused strength');
		await act(async () => refreshButton().click());
		assert.ok(document.querySelector('[role=alert]').textContent.includes('draft is preserved'));
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		state.failLookup = false;
		await act(async () => refreshButton().click());
		assert.equal(document.querySelector('#program-name').value, 'Paused strength');
		assert.equal(state.mutations.length, before + 1);
		state.failMutation = false;
		pass('failed confirmed refresh preserves draft and blocks save; read-only retry never repeats mutation');
		state.unknownMutation = true;
		before = state.mutations.length;
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.ok(document.querySelector('[role=alert]').textContent.includes('could not confirm'));
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, before + 1);
		assert.equal(document.querySelector('#program-name').value, 'Paused strength');
		state.unknownMutation = false;
		await act(async () => refreshButton().click());
		assert.equal(state.mutations.length, before + 1);
		pass('uncertain UPDATE preserves draft, blocks replay and requires explicit owned reconciliation');

		state.read = () => ({ list: [], metaCounter: [{ total: 0 }] });
		for (const id of ['c'.repeat(24), 'e'.repeat(24), 'f'.repeat(24)]) {
			router.query = { programId: id };
			await render('unavailable-' + id);
			assert.ok(document.querySelector('.editor-load-state[role=alert]'));
			assert.equal(document.querySelector('form'), null);
		}
		state.read = () => ({ list: [{ ...program, programStatus: 'DELETE' }], metaCounter: [{ total: 1 }] });
		router.query = { programId: program._id };
		await render('deleted');
		assert.equal(document.querySelector('form'), null);
		pass('missing, deleted and foreign IDs absent from owner results cannot open a writable form');

		before = state.queries.length;
		for (const invalid of ['bad-id', '', ['a'.repeat(24)]]) {
			router.query = { programId: invalid };
			await render('invalid-' + JSON.stringify(invalid));
			assert.ok(document.querySelector('[role=alert]').textContent.includes('link is invalid'));
			assert.equal(document.querySelector('form'), null);
		}
		assert.equal(state.queries.length, before);
		pass('malformed, empty and array program IDs are rejected before GraphQL lookup');

		let resolveOld;
		const old = new Promise(resolve => { resolveOld = resolve; });
		state.read = () => old;
		router.query = { programId: program._id };
		await render('obsolete');
		state.read = () => ({ list: [], metaCounter: [{ total: 0 }] });
		router.query = { programId: 'c'.repeat(24) };
		await render('obsolete');
		before = state.queries.length;
		await act(async () => resolveOld({ list: Array.from({ length: 100 }, () => ({ ...program, _id: 'd'.repeat(24) })), metaCounter: [{ total: 200 }] }));
		assert.equal(state.queries.length, before);
		assert.equal(document.querySelector('form'), null);
		assert.ok(document.querySelector('[role=alert]').textContent.includes('unavailable'));
		pass('obsolete route response cannot restore stale data or continue pagination');

		state.read = () => new Promise(resolve => { resolveOld = resolve; });
		router.query = { programId: program._id };
		await render('session');
		trainer = { _id: 'c'.repeat(24), memberType: 'TRAINER' }; token = 'other-token';
		state.read = () => ({ list: [], metaCounter: [{ total: 0 }] });
		await render('session');
		await act(async () => resolveOld({ list: [program], metaCounter: [{ total: 1 }] }));
		assert.equal(document.querySelector('form'), null);
		pass('obsolete account/session response cannot restore another trainer form');

		trainer = { _id: 'b'.repeat(24), memberType: 'TRAINER' }; token = 'test-token';
		state.read = null; state.failLookup = false; state.failMutation = false;
		state.program = { ...program, programName: 'Reserved group', programType: 'GROUP_CLASS', programCapacity: 120 };
		router.query = { programId: program._id };
		const reservation = (index, patch = {}) => ({ _id: String(index).padStart(24, '0'), programId: program._id, reservationDate: '2099-01-08', startTime: '09:00', endTime: '10:00', reservationStatus: index % 2 ? 'PENDING' : 'CONFIRMED', ...patch });
		state.reservationRead = input => ({ list: input.page === 1 ? Array.from({ length: 100 }, (_, index) => reservation(index)) : [reservation(100)], metaCounter: [{ total: 101 }] });
		before = state.queries.length;
		await render('policy');
		assert.deepEqual(state.queries.slice(before).filter(q => q.query === 'GET_TRAINER_RESERVATIONS').map(q => q.variables.input.page), [1, 2]);
		assert.equal(document.querySelector('.editor-type-field').disabled, true);
		assert.equal(document.querySelector('#programDuration').disabled, true);
		assert.equal(document.querySelector('#program-location').disabled, true);
		assert.equal(document.querySelector('#program-address').disabled, true);
		assert.equal(document.querySelector('#programPrice').disabled, false);
		assert.equal(document.querySelector('#programCapacity').disabled, false);
		assert.equal(document.querySelector('#programCapacity').min, '101');
		assert.ok(document.querySelector('#editor-group-capacity-note').textContent.includes('101'));
		pass('15C fully paginates >100 protected rows; locks type/duration/location while price and group capacity remain editable');

		before = state.mutations.length;
		await act(async () => Simulate.change(document.querySelector('#programCapacity'), { target: { value: '100' } }));
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, before);
		assert.equal(document.activeElement, document.querySelector('.editor-error'));
		await act(async () => Simulate.change(document.querySelector('#programCapacity'), { target: { value: '101' } }));
		await act(async () => Simulate.change(document.querySelector('#programPrice'), { target: { value: '90000' } }));
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, before + 1);
		assert.equal(state.mutations.at(-1).variables.input.programCapacity, 101);
		assert.equal(state.mutations.at(-1).variables.input.programPrice, 90000);
		pass('15C capacity below occupied minimum is blocked accessibly; equality and price change can be submitted');

		state.policyError = 'Program duration cannot be changed while upcoming reservations exist.';
		await act(async () => Simulate.change(document.querySelector('#program-name'), { target: { value: 'Unsaved policy draft' } }));
		const readsBeforePolicyError = state.queries.length;
		for (const locale of ['en', 'kr', 'ru']) {
			await i18n.changeLanguage(locale);
			await render('policy');
			before = state.mutations.length;
			await act(async () => Simulate.submit(document.querySelector('form')));
			assert.equal(state.mutations.length, before + 1);
			assert.equal(document.querySelector('.editor-error').textContent, resources[locale].common['Trainer program form']['Duration locked']);
			assert.equal(document.querySelector('#program-name').value, 'Unsaved policy draft');
		}
		assert.equal(state.queries.length, readsBeforePolicyError);
		await i18n.changeLanguage('en'); state.policyError = '';
		pass('15C backend policy rejection is localized, preserves draft and never triggers conflict refresh or mutation retry');

		state.program = { ...state.program, programCapacity: 2 };
		state.reservationRead = () => ({ list: [reservation(0), reservation(1), reservation(2)], metaCounter: [{ total: 3 }] });
		await render('legacy-capacity');
		assert.equal(document.querySelector('#programCapacity').min, '2');
		await act(async () => Simulate.change(document.querySelector('#programCapacity'), { target: { value: '3' } }));
		before = state.mutations.length;
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, before + 1);
		pass('15C advisory minimum preserves allowed increases for pre-existing overcapacity');

		state.failReservations = true;
		await render('policy-failure');
		await act(async () => Simulate.change(document.querySelector('#program-name'), { target: { value: 'Draft kept through retry' } }));
		assert.equal(document.querySelector('.editor-type-field').disabled, true);
		assert.equal(document.querySelector('#programCapacity').disabled, true);
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		assert.equal(document.querySelector('#programPrice').disabled, false);
		assert.ok(document.querySelector('#editor-reservation-note[role=alert]'));
		state.failReservations = false;
		state.reservationRead = () => ({ list: [], metaCounter: [{ total: 1 }] });
		await act(async () => document.querySelector('#editor-reservation-note button').click());
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		state.reservationRead = () => ({ list: [], metaCounter: [] });
		before = state.mutations.length;
		await act(async () => document.querySelector('#editor-reservation-note button').click());
		assert.equal(document.querySelector('#program-name').value, 'Draft kept through retry');
		assert.equal(document.querySelector('.editor-type-field').disabled, false);
		assert.equal(document.querySelector('button[type=submit]').disabled, false);
		assert.equal(state.mutations.length, before);
		pass('15C failed/incomplete reads fail closed; read-only Retry recovers without replacing the draft or saving');

		let resolveReservations;
		state.reservationRead = () => new Promise(resolve => { resolveReservations = resolve; });
		await render('obsolete-policy');
		state.program = { ...state.program, _id: 'c'.repeat(24), programName: 'Different owned program' };
		router.query = { programId: state.program._id };
		state.reservationRead = () => ({ list: [], metaCounter: [] });
		await render('obsolete-policy');
		before = state.queries.length;
		await act(async () => resolveReservations({ list: Array.from({ length: 100 }, (_, index) => reservation(index)), metaCounter: [{ total: 101 }] }));
		assert.equal(document.querySelector('#program-name').value, 'Different owned program');
		assert.equal(document.querySelector('.editor-type-field').disabled, false);
		assert.equal(state.queries.length, before);
		pass('15C obsolete advisory response cannot lock a new program or continue paging');

		const ignored = await forms.readProgramEditConstraints(program._id, async () => ({ list: [reservation(0, { reservationStatus: 'CANCELLED' }), reservation(1, { reservationStatus: 'COMPLETED' }), reservation(2, { reservationStatus: 'NO_SHOW' }), reservation(3, { reservationDate: '2020-01-01' })], metaCounter: [{ total: 4 }] }));
		assert.deepEqual(ignored, { hasProtected: false, maxOccupied: 0 });
		before = state.queries.length; router.query = {};
		await render('policy-create');
		assert.equal(document.querySelector('.editor-type-field').disabled, false);
		assert.equal(document.querySelector('#programDuration').disabled, false);
		assert.equal(document.querySelector('#programCapacity').value, '1');
		assert.equal(state.queries.length, before);
		pass('15C ignores terminal/ended history and does not query or restrict create mode');

		state.persistMutations = true; state.reservationRead = null;
		const five = Array.from({ length: 5 }, (_, index) => 'uploads/program/persisted-' + (index + 1) + '.png');
		state.program = { ...program, programImages: five };
		router.query = { programId: program._id };
		await render('five-persisted');
		assert.equal(document.querySelectorAll('.editor-photo').length, 5);
		assert.equal(document.querySelector('.editor-add-photo').disabled, true);
		await act(async () => document.querySelectorAll('.editor-remove-photo')[3].click());
		const retained = [five[0], five[1], five[2], five[4]];
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.deepEqual(state.mutations.at(-1).variables.input.programImages, retained);
		await render('reopen-four');
		assert.deepEqual(state.program.programImages, retained);
		assert.equal(document.querySelectorAll('.editor-photo').length, 4);
		await chooseFile();
		await act(async () => Simulate.submit(document.querySelector('form')));
		const replaced = state.mutations.at(-1).variables.input.programImages;
		assert.deepEqual(replaced.slice(0, 4), retained); assert.equal(replaced.length, 5);
		await render('reopen-five');
		assert.deepEqual(state.program.programImages, replaced);
		assert.equal(document.querySelectorAll('.editor-photo').length, 5);
		pass('17C five persisted images: remove only #4, save/reopen, append one replacement, save/reopen preserves the retained four paths and order');
		await act(async () => document.querySelector('.editor-remove-photo').click());
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.deepEqual(state.program.programImages, replaced.slice(1));
		assert.equal(document.querySelectorAll('.editor-photo small').length, 1);
		pass('17C removing primary promotes the next retained image without reordering or a separate cover field');

		state.program = { ...program, programImages: [five[0]] };
		await render('multi-select');
		state.authEvents = [];
		await chooseFile('two.png', 'image/png', 2);
		assert.deepEqual(state.uploads.at(-1).map, { 0: ['variables.files.0'], 1: ['variables.files.1'] });
		assert.deepEqual(state.uploads.at(-1).operations.variables.files, [null, null]);
		assert.deepEqual(state.authEvents, ['ensure', 'post']);
		assert.equal(document.querySelectorAll('.editor-photo').length, 3);
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.program.programImages[0], five[0]);
		assert.equal(state.program.programImages.length, 3);
		pass('17C multi-select uses ordered multipart mapping, refreshes before dispatch and appends every response path');
		await chooseFile('photo.webp', 'image/webp');
		assert.equal(document.querySelectorAll('.editor-photo').length, 4);
		const sizeInput = document.querySelector('input[type=file]');
		const oversized = new dom.window.File(['image'], 'large.jpg', { type: 'image/jpeg' });
		Object.defineProperty(oversized, 'size', { value: 5 * 1024 * 1024 + 1 });
		Object.defineProperty(sizeInput, 'files', { configurable: true, value: [oversized] });
		before = state.uploads.length;
		await act(async () => Simulate.change(sizeInput));
		assert.equal(state.uploads.length, before);
		assert.ok(document.querySelector('.editor-error').textContent.includes('5 MiB'));
		pass('17C WebP accepted and oversized image rejected before dispatch');

		let completeUpload;
		state.uploadResult = () => new Promise(resolve => { completeUpload = resolve; });
		await render('upload-race');
		await chooseFile();
		const pendingTask = state.uploads.at(-1);
		before = state.mutations.length;
		await act(async () => Simulate.submit(document.querySelector('form')));
		assert.equal(state.mutations.length, before);
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		const pendingCount = state.uploads.length;
		await chooseFile(); assert.equal(state.uploads.length, pendingCount);
		state.program = { ...program, _id: 'c'.repeat(24), programImages: ['uploads/program/other-draft.png'] };
		router.query = { programId: state.program._id };
		await render('upload-race');
		assert.equal(pendingTask.config.signal.aborted, true);
		await act(async () => completeUpload({ data: { data: { imagesUploader: ['uploads/program/obsolete.png'] } } }));
		assert.equal(document.querySelectorAll('.editor-photo').length, 1);
		assert.ok(document.querySelector('.editor-photo img').src.endsWith('other-draft.png'));
		pass('17C immediate task lock blocks duplicate upload/save; prior route response is aborted and cannot append to another owned draft');
		state.uploadResult = () => new Promise(resolve => { completeUpload = resolve; });
		await chooseFile();
		const accountTask = state.uploads.at(-1);
		token = 'fresh-logical-session';
		await render('upload-race');
		await act(async () => completeUpload({ data: { data: { imagesUploader: ['uploads/program/old-session.png'] } } }));
		assert.equal(accountTask.config.signal.aborted, true);
		assert.equal(document.querySelectorAll('.editor-photo').length, 1);
		state.uploadResult = async () => { throw new Error('Uncertain network outcome'); };
		before = state.uploads.length;
		await chooseFile();
		assert.equal(state.uploads.length, before + 1);
		assert.equal(document.querySelectorAll('.editor-photo').length, 1);
		state.uploadResult = null;
		pass('17C obsolete logical-session response ignored; uncertain upload is never replayed and retains the draft');

		// Continue through the real editor and selector; all reads/writes remain fixture-only.
		const gymA = { _id: 'c'.repeat(24), gymName: 'Active Seoul Gym', gymLocation: 'SEOUL', gymAddress: 'Seoul physical address' };
		const gymB = { _id: 'd'.repeat(24), gymName: 'Active Busan Gym', gymLocation: 'BUSAN', gymAddress: 'Busan physical address' };
		Object.assign(state, {
			gyms: [gymA, gymB], failGyms: false, read: null, reservationRead: null, failReservations: false,
			failLookup: false, failMutation: false, unknownMutation: false, persistMutations: false, policyError: '',
			waitMutation: null, uploadResult: null, uploadError: false, confirmRefresh: true,
			feedbackError: false, navigationError: false,
			program: { ...program, gymId: gymA._id, gymData: gymA, programAddress: gymA.gymAddress },
		});
		router.query = { programId: program._id };
		const settleGyms = async () => act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
		const renderGymEditor = async (key) => { await render(key); await settleGyms(); };
		const selectGym = async (value) => act(async () => Simulate.change(document.querySelector('#program-gym'), { target: { value } }));
		const changeGymType = async (value) => act(async () => Simulate.change(document.querySelector('input[value="' + value + '"]')));
		const submitGymEditor = async () => act(async () => Simulate.submit(document.querySelector('form')));
		const searchGyms = async (value) => {
			await act(async () => Simulate.change(document.querySelector('#program-gym-search'), { target: { value } }));
			await settleGyms();
		};
		await renderGymEditor('g5-linked');
		assert.equal(document.querySelector('#program-gym').value, gymA._id);
		assert.equal(document.querySelector('#program-location').disabled, true);
		assert.equal(document.querySelector('#program-address').disabled, true);
		await act(async () => Simulate.change(document.querySelector('#program-name'), { target: { value: 'Allowed renamed class' } }));
		await submitGymEditor();
		assert.equal(state.mutations.at(-1).variables.input.gymId, undefined);
		assert.equal(state.mutations.at(-1).variables.input.programLocation, undefined);
		assert.equal(state.mutations.at(-1).variables.input.programAddress, undefined);
		assert.equal(state.mutations.at(-1).variables.input.expectedRevision, 0);
		assert.equal(state.mutations.at(-1).variables.input.__v, undefined);
		pass('G5 linked edit initializes authoritative Gym, protects derived fields and uses expectedRevision');

		await selectGym(gymB._id);
		assert.equal(document.querySelector('#program-location').value, 'BUSAN');
		assert.equal(document.querySelector('#program-address').value, gymB.gymAddress);
		await submitGymEditor();
		assert.equal(state.mutations.at(-1).variables.input.gymId, gymB._id);
		assert.equal(state.mutations.at(-1).variables.input.programLocation, 'BUSAN');
		assert.equal(state.mutations.at(-1).variables.input.programAddress, gymB.gymAddress);
		assert.equal(state.mutations.at(-1).variables.input.expectedRevision, 1);
		pass('G5 selecting an ACTIVE Gym prefills and submits matching Gym/location/address');

		await changeGymType('GROUP_CLASS');
		assert.equal(document.querySelector('#program-gym').value, gymB._id);
		await changeGymType('PT_1ON1');
		assert.equal(document.querySelector('#program-gym').value, gymB._id);
		await changeGymType('ONLINE');
		assert.equal(document.querySelector('#program-gym'), null);
		await submitGymEditor();
		assert.equal(state.mutations.at(-1).variables.input.gymId, null);
		assert.equal(state.mutations.at(-1).variables.input.programLocation, 'ONLINE');
		await changeGymType('PT_1ON1');
		assert.equal(document.querySelector('#program-gym').value, '');
		assert.equal(document.querySelector('#program-address').value, '');
		await settleGyms();
		pass('G5 physical types retain Gym; ONLINE submits no Gym and returning never restores a stale venue');

		await selectGym(gymA._id);
		await selectGym('');
		assert.equal(document.querySelector('#program-location').disabled, false);
		assert.equal(document.querySelector('#program-address').disabled, false);
		await act(async () => Simulate.change(document.querySelector('#program-address'), { target: { value: 'Independent venue' } }));
		await submitGymEditor();
		assert.equal(state.mutations.at(-1).variables.input.gymId, null);
		assert.equal(state.mutations.at(-1).variables.input.programAddress, 'Independent venue');
		pass('G5 unlink restores independent venue editing and explicitly clears the submitted association');

		state.gyms = [gymA, gymB, ...Array.from({ length: 20 }, (_, index) => ({ ...gymA, _id: 'e' + index.toString(16).padStart(23, '0'), gymName: 'Extra Gym ' + index }))];
		await searchGyms('Extra');
		await searchGyms('');
		await act(async () => document.querySelectorAll('.editor-gym-pagination button')[1].click());
		await settleGyms();
		assert.equal(state.queries.filter(query => query.query === 'GET_MY_APPROVED_GYMS' && query.variables.input.limit === 20).at(-1).variables.input.page, 2);
		await searchGyms('Busan');
		assert.equal(state.queries.filter(query => query.query === 'GET_MY_APPROVED_GYMS' && query.variables.input.limit === 20).at(-1).variables.input.page, 1);
		assert.equal(document.querySelector('#program-gym').options.length, 2);
		await selectGym(gymB._id);
		state.failGyms = true;
		await searchGyms('Active Busan');
		assert.equal(document.querySelector('#program-gym').value, gymB._id);
		assert(document.querySelector('.editor-gym-results [role=alert]').textContent.includes(resources.en.gyms.venue.loadError));
		state.failGyms = false;
		await act(async () => document.querySelector('.editor-gym-results button').click());
		await settleGyms();
		assert.equal(document.querySelector('.editor-gym-results [role=alert]'), null);
		assert.equal(document.querySelector('#program-gym').value, gymB._id);
		await searchGyms('No matching Gym');
		assert(document.querySelector('.editor-gym-results').textContent.includes(resources.en.gyms.venue.empty));
		pass('G5 Gym search/pagination/empty/error/retry use fixture totals and preserve the selected venue');

		state.gyms = [gymB];
		state.program = { ...program, gymId: gymA._id, gymData: null, programAddress: gymA.gymAddress, programRevision: 7 };
		for (const locale of ['en', 'kr', 'ru']) {
			await i18n.changeLanguage(locale);
			await renderGymEditor('g5-historical-' + locale);
			assert.equal(document.querySelector('#program-gym').value, gymA._id);
			assert.equal([...document.querySelector('#program-gym').options].find(option => option.value === gymA._id).disabled, true);
			assert.equal(document.querySelector('#program-gym-note').textContent.trim(), resources[locale].gyms.venue.historical);
			await act(async () => Simulate.change(document.querySelector('#program-description'), { target: { value: 'Only the description has changed.' } }));
			await submitGymEditor();
			assert.equal(state.mutations.at(-1).variables.input.gymId, undefined);
			assert.equal(state.mutations.at(-1).variables.input.programLocation, undefined);
			assert.equal(state.mutations.at(-1).variables.input.programAddress, undefined);
			assert.equal(state.mutations.at(-1).variables.input.programDesc, 'Only the description has changed.');
			assert.equal(state.mutations.at(-1).variables.input.expectedRevision, 7);
		}
		await i18n.changeLanguage('en');
		pass('G5 historical Gym remains unavailable for new assignment while unrelated edits and EN/KR/RU guidance work');

		state.gyms = [gymA, gymB];
		state.program = { ...program, gymId: gymA._id, gymData: gymA, programAddress: gymA.gymAddress };
		state.policyError = 'Program Gym cannot be changed while upcoming reservations exist.';
		await renderGymEditor('g5-conflict');
		await selectGym(gymB._id);
		const venueWrites = state.mutations.length;
		await submitGymEditor();
		assert.equal(state.mutations.length, venueWrites + 1);
		assert.equal(document.querySelector('#program-gym').value, gymB._id);
		assert.equal(document.querySelector('button[type=submit]').disabled, true);
		assert.equal(document.querySelector('.editor-error').textContent, resources.en.gyms.venue.conflict);
		await submitGymEditor();
		assert.equal(state.mutations.length, venueWrites + 1);
		state.policyError = '';
		await act(async () => refreshButton().click());
		assert.equal(document.querySelector('#program-gym').value, gymA._id);
		assert.equal(state.mutations.length, venueWrites + 1);
		pass('G5 venue conflict retains draft and blocks blind replay; explicit refresh reloads authoritative Gym');

		forms.clearProgramCreateEnvelope(trainer._id);
		router.query = {};
		await renderGymEditor('g5-create');
		const gymCreateKeys = state.generatedKeys.length;
		await selectGym(gymA._id);
		await selectGym(gymB._id);
		assert.equal(state.generatedKeys.length, gymCreateKeys);
		await act(async () => Simulate.change(document.querySelector('#program-name'), { target: { value: 'New linked class' } }));
		await chooseFile();
		state.unknownMutation = true;
		await submitGymEditor();
		const gymEnvelope = forms.readProgramCreateEnvelope(trainer._id);
		assert.equal(gymEnvelope.payload.gymId, gymB._id);
		assert.equal(gymEnvelope.payload.programLocation, 'BUSAN');
		assert.equal(gymEnvelope.payload.programAddress, gymB.gymAddress);
		assert.equal(gymEnvelope.status, 'unresolved');
		assert.equal(state.generatedKeys.length, gymCreateKeys + 1);
		const unresolvedGymWrites = state.mutations.length;
		await renderGymEditor('g5-create-recovery');
		assert.equal(state.mutations.length, unresolvedGymWrites);
		assert.equal(document.querySelector('#program-gym').value, gymB._id);
		assert.equal(document.querySelector('#program-gym').disabled, true);
		await act(async () => recoverCreate().click());
		assert.deepEqual(state.mutations.at(-1).variables.input, { ...gymEnvelope.payload, createRequestId: gymEnvelope.createRequestId });
		assert.equal(state.generatedKeys.length, gymCreateKeys + 1);
		state.unknownMutation = false;
		await act(async () => recoverCreate().click());
		assert.equal(forms.readProgramCreateEnvelope(trainer._id).status, 'confirmed');
		await act(async () => newCreate().click());
		assert.equal(document.querySelector('#program-gym').value, '');
		assert.equal(document.querySelector('#program-address').disabled, false);
		pass('G5 selection allocates no create key; linked frozen receipt survives remount/retry and Start New clears the venue');

		state.gyms = [];
		await renderGymEditor('tg-c2-empty');
		assert(document.querySelector('#program-gym-state').textContent.includes(resources.en.gyms.venue.noApproved));
		assert.equal(document.querySelector('#program-gym').options.length, 1);
		assert.equal(document.querySelector('.editor-gym-actions a').getAttribute('href'), '/mypage?category=gymAccess');
		assert.equal(document.querySelector('#program-address').disabled, false);
		pass('TG-C2 zero approved has deliberate guidance, real Manage route and independent venue fields');
		state.failGyms = true;
		await render('tg-c2-loading');
		assert(document.querySelector('#program-gym-state [role=status]'));
		assert.equal(document.querySelector('#program-gym').options.length, 1);
		await settleGyms();
		assert(document.querySelector('#program-gym-state [role=alert]'));
		assert.equal(document.querySelector('#program-gym').options.length, 1);
		state.failGyms = false; state.gyms = [gymB];
		await act(async () => document.querySelector('.editor-gym-actions button').click());
		await settleGyms();
		assert(document.querySelector('#program-gym option[value="' + gymB._id + '"]'));
		pass('TG-C2 loading/error never offer public venues; Retry recovers approved options');
		for (const status of ['REVOKED', 'PENDING', 'REJECTED', 'ABSENT']) {
			router.query = { programId: program._id };
			state.program = { ...program, gymId: gymA._id, gymData: gymA, programAddress: gymA.gymAddress, programRevision: 9 };
			await renderGymEditor('tg-c2-' + status);
			assert(document.querySelector('.editor-gym-current').textContent.includes(gymA.gymName));
			assert(document.querySelector('.editor-gym-current').textContent.includes(resources.en.gyms.venue.accessInactive));
			assert(document.querySelector('#program-gym option[value="' + gymA._id + '"]').disabled);
			await act(async () => Simulate.change(document.querySelector('#program-description'), { target: { value: 'Preserved venue metadata edit.' } }));
			await submitGymEditor();
			const input = state.mutations.at(-1).variables.input;
			for (const key of ['gymId', 'programLocation', 'programAddress']) assert(!Object.hasOwn(input, key));
			assert.equal(input.expectedRevision, 9);
			assert.equal(document.querySelector('#program-gym').value, gymA._id);
			pass('TG-C2 ' + status + ' named current venue stays stored; description-only payload omits all venue fields');
		}
		await selectGym(gymB._id);
		state.policyError = 'Program owner is not authorized to use this Gym';
		await submitGymEditor();
		assert.equal(document.querySelector('.editor-error').textContent, resources.en.gyms.venue.accessError);
		assert.equal(document.querySelector('#program-gym').value, gymB._id);
		state.policyError = '';
		await act(async () => window.dispatchEvent(new window.Event('focus')));
		await settleGyms();
		assert(state.queries.every(query => query.query !== 'GET_GYMS'));
		pass('TG-C2 stale-access rejection is localized and preserves draft; focus refetch uses owner contract only');

		// E6: drive the real shared editor with owned mocks; switching language never remounts the form.
		const authored = {
			programName: 'Artur의 тренировка & strength',
			programDesc: '직접 작성한 описание & coaching details.',
			programAddress: '서울 Studio, улица 12',
		};
		const localizationProgram = {
			...program, programRevision: 12,
			programImages: ['uploads/program/first.png', 'uploads/program/second.webp'],
		};
		const draftSnapshot = () => ({
			fields: Object.fromEntries(['program-name', 'program-description', 'program-address', 'program-category',
				'program-location', 'programPrice', 'programDuration', 'programCapacity'].map(id => [id, document.getElementById(id).value])),
			images: [...document.querySelectorAll('.editor-photo img')].map(image => image.getAttribute('src')),
			primary: [...document.querySelectorAll('.editor-photo small')].map(label => label.parentElement.parentElement.querySelector('img').getAttribute('src')),
		});
		const requestCounts = () => [state.queries.length, state.uploads.length, state.mutations.length, state.authEvents.length];
		const localizedError = async (key, diagnostics = []) => {
			const mountedForm = document.querySelector('form');
			const requests = requestCounts();
			const draft = draftSnapshot();
			for (const locale of ['en', 'kr', 'ru']) {
				await act(async () => {
					await i18n.changeLanguage(locale);
					root.render(React.createElement(Component, { key: 'e6-' + (router.query.programId ? 'edit' : 'add') }));
				});
				assert.equal(document.querySelector('form'), mountedForm, 'locale switching must preserve the mounted form');
				assert.equal(document.querySelector('.editor-error').textContent, resources[locale].common['Trainer program form'][key]);
				for (const diagnostic of diagnostics) assert(!document.body.textContent.includes(diagnostic), locale + ': private diagnostic excluded');
				assert.deepEqual(draftSnapshot(), draft, locale + ': authored fields and image order unchanged');
				assert.deepEqual(requestCounts(), requests, locale + ': localization dispatches no request');
			}
		};
		for (const mode of ['add', 'edit']) {
			Object.assign(state, {
				program: { ...localizationProgram }, gyms: [], failGyms: false, read: null, reservationRead: null,
				failReservations: false, failLookup: false, failMutation: false, unknownMutation: false, persistMutations: false,
				policyError: '', waitMutation: null, uploadResult: null, uploadError: false,
				feedbackError: false, navigationError: false, createError: null, createMalformed: false,
			});
			window.sessionStorage.clear();
			router.query = mode === 'edit' ? { programId: localizationProgram._id } : {};
			await act(async () => { await i18n.changeLanguage('en'); });
			await renderGymEditor('e6-' + mode);
			for (const [id, value] of Object.entries({
				'program-name': authored.programName, 'program-description': authored.programDesc, 'program-address': authored.programAddress,
			})) await act(async () => Simulate.change(document.getElementById(id), { target: { value } }));
			if (mode === 'add') await chooseFile('retained.png', 'image/png', 2);
			const originalDraft = draftSnapshot();
			const writes = state.mutations.length, navigation = state.navigation.length, feedback = state.success.length;
			for (const diagnostic of ['Upload rejected', 'Axios private network diagnostic', 'constructor']) {
				state.uploadResult = async () => {
					if (diagnostic === 'Upload rejected') return { data: { errors: [{ message: diagnostic }] } };
					throw new Error(diagnostic);
				};
				const uploads = state.uploads.length;
				await chooseFile();
				assert.equal(state.uploads.length, uploads + 1);
				await localizedError('Upload failed', [diagnostic]);
				assert.deepEqual(draftSnapshot(), originalDraft);
				assert.equal(document.querySelector('input[type=file]').value, '');
				assert.equal(document.querySelector('[role=status]'), null, 'uploading status clears');
				pass('E6 ' + mode + ': ' + diagnostic + ' uses EN/KR/RU upload fallback; same mounted KR→RU error retains draft/images without replay');
			}
			for (const [message, key] of [
				['Cannot upload more than 5 images.', 'Image maximum'],
				['Only JPEG, PNG and WebP images are allowed.', 'Image format'],
				['Image format does not match its filename or MIME type.', 'Image format'],
				['Image exceeds the 5 MiB limit.', 'Image size'],
				['Animated images are not allowed.', 'Image animation'],
				['Image upload is busy. Please try again.', 'Upload failed'],
			]) {
				state.uploadResult = async () => ({ data: { errors: [{ message }] } });
				await chooseFile();
				await localizedError(key);
				assert.deepEqual(draftSnapshot(), originalDraft);
			}
			assert.equal(state.mutations.length, writes);
			assert.equal(state.navigation.length, navigation);
			assert.equal(state.success.length, feedback);
			pass('E6 ' + mode + ': recognized upload validation keeps specific EN/KR/RU translations and never saves or navigates');

			if (mode === 'edit') {
				state.policyError = 'Private backend validation diagnostic';
				await submitGymEditor();
				assert.equal(state.mutations.length, writes + 1);
				assert.deepEqual(state.mutations.at(-1), {
					name: 'UPDATE_PROGRAM',
					variables: { input: { ...forms.programUpdatePayload({ ...localizationProgram, ...authored }, localizationProgram),
						_id: localizationProgram._id, expectedRevision: 12 } },
					context: { handleErrorLocally: true },
				});
				assert.equal(document.activeElement, document.querySelector('.editor-error'));
				assert.equal(document.querySelector('button[type=submit]').disabled, false);
				await localizedError('Save failed', [state.policyError]);
				assert.deepEqual(draftSnapshot(), originalDraft);
				assert.equal(state.navigation.length, navigation);
				assert.equal(state.success.length, feedback);
				pass('E6 unknown rejected update: one unchanged payload, EN/KR/RU safe fallback, accessible focus and same mounted KR→RU without requests');
				for (const [message, key] of [
					['Program name must contain 3–100 characters.', 'Invalid name'],
					['Program type cannot be changed while upcoming reservations exist.', 'Type locked'],
					['Program duration cannot be changed while upcoming reservations exist.', 'Duration locked'],
					['Program capacity cannot be reduced below occupied session seats.', 'Capacity locked'],
				]) {
					state.policyError = message;
					const attempts = state.mutations.length;
					await submitGymEditor();
					assert.equal(state.mutations.length, attempts + 1);
					await localizedError(key);
				}
				state.policyError = '';
				pass('E6 known update validation/reservation policies retain their specific EN/KR/RU messages');
			}
			const invalidWrites = state.mutations.length;
			await act(async () => Simulate.change(document.getElementById('program-name'), { target: { value: 'ab' } }));
			await submitGymEditor();
			assert.equal(document.activeElement, document.querySelector('.editor-error'));
			await localizedError('Invalid name');
			assert.equal(state.mutations.length, invalidWrites);
			pass('E6 ' + mode + ': incomplete client validation remains specific and accessible with zero mutations in EN/KR/RU');
		}
		await act(async () => { await i18n.changeLanguage('en'); });

		const passthrough = ({ children }) => React.createElement('div', null, children);
		const action = ({ children, onClick, disabled }) => React.createElement('button', { onClick, disabled }, children);
		const adminActions = [];
		const AdminPanel = loadTs(path.join(__dirname, '../libs/components/admin/programs/ProgramList.tsx'), {
			'next/router': { useRouter: () => ({ locale: 'en' }) },
			'../../../admin-programs-labels': { adminProgramsLabels: () => JSON.parse(require('node:fs').readFileSync(path.join(__dirname, '../public/locales/en/admin-programs.json'), 'utf8')) },
			'next/link': { __esModule: true, default: passthrough },
			'@mui/material': { ...Object.fromEntries(['TableCell', 'TableHead', 'TableBody', 'TableRow', 'Table', 'TableContainer', 'Menu', 'Fade', 'Stack', 'Avatar'].map(name => [name, passthrough])), Button: action, MenuItem: action, useMediaQuery: () => false },
			'@mui/material/Avatar': { __esModule: true, default: () => null },
			'@mui/material/Typography': { __esModule: true, default: passthrough },
			...Object.fromEntries(['ExpandMoreRounded', 'FitnessCenterRounded', 'DeleteOutlineRounded'].map(name => ['@mui/icons-material/' + name, { __esModule: true, default: () => null }])),
		}).ProgramPanelList;
		await act(async () => root.render(React.createElement(AdminPanel, {
			programs: [{ ...program, programRevision: 7 }], anchorEl: [], menuIconClickHandler: () => {},
			menuIconCloseHandler: () => {}, removeProgramHandler: () => {}, updateProgramHandler: input => adminActions.push(input),
		})));
		await act(async () => [...document.querySelectorAll('button')].find(button => button.textContent === 'Active').click());
		assert.deepEqual(adminActions, [{ _id: program._id, programStatus: 'ACTIVE', expectedRevision: 7 }]);
		pass('existing Admin status action submits the revision belonging to its displayed Program');
		return checks;
	} finally {
		await act(async () => root.unmount());
		dom.window.close();
		delete global.window; delete global.document; delete global.IS_REACT_ACT_ENVIRONMENT;
	}
};
