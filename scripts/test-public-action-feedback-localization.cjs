// Real helpers/resources and the actual Apollo error link; owned transports only, no live requests/database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
const regressionBaseline = 'eacf83c315d31e50861b083637f94f813cc0c3fc';
const successBaseline = '6846cdc311247a9745adb70f8f7a2123916edd8e';
const read = file => fs.readFileSync(path.join(base, file), 'utf8');
const baseline = (file, revision = regressionBaseline) => execFileSync('git', ['show', revision + ':' + file], { cwd: base, encoding: 'utf8' });
const copy = (locale, ns) => JSON.parse(read('public/locales/' + locale + '/' + ns + '.json'));
let checks = 0;
const pass = label => { checks++; console.log('PASS ' + label); };

function load(file, mocks, cache = new Map(), sources = {}) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const module = { exports: {} };
	cache.set(file, module.exports);
	const code = ts.transpileModule(sources[file] ?? fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: {
		module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, esModuleInterop: true,
	} }).outputText;
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (!name.startsWith('.')) return require(name);
		const resolved = path.resolve(path.dirname(file), name);
		return load(name.endsWith('.json') ? resolved : resolved + '.ts', mocks, cache, sources);
	}, module, module.exports);
	return module.exports;
}

function transport() {
	const state = { calls: [], mixins: [], next: null };
	state.fire = options => {
		state.calls.push(options);
		return state.next ? state.next(options) : Promise.resolve({ isConfirmed: true });
	};
	state.mixin = options => { state.mixins.push(options); return { fire: state.fire }; };
	return state;
}

function helperFixture(bridge, old = false) {
	const owned = transport();
	const file = 'libs/sweetAlert.ts';
	const helpers = load(file, { 'sweetalert2': owned, 'animate.css': {}, 'next-i18next': bridge }, new Map(),
		old ? { [path.join(base, file)]: baseline(file) } : {});
	return { helpers, owned };
}

function sourceProtection() {
	const file = 'libs/sweetAlert.ts';
	const statements = text => {
		const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
		return source.statements.map(node => ({ node, text: node.getText(source).replace(/\r\n/g, '\n') }));
	};
	const old = statements(baseline(file, successBaseline));
	const current = statements(read(file));
	const changed = new Set(['sweetTopSmallSuccessAlert', 'sweetMixinSuccessAlert']);
	const protectedStatement = ({ node }) => !(ts.isVariableStatement(node) &&
		node.declarationList.declarations.some(declaration => changed.has(declaration.name.getText())));
	assert.deepEqual(current.filter(protectedStatement).map(item => item.text),
		old.filter(protectedStatement).map(item => item.text));
	pass('only two success helpers change; committed 2E-4A error helpers, imports, confirmation and all other helper source unchanged');
	const keys = ['Action success', 'Comment posted', 'Comment updated', 'Comment deleted'];
	const expected = {
		en: ['Success!', 'Comment posted.', 'Comment updated.', 'Comment deleted.'],
		kr: ['완료되었습니다!', '댓글이 등록되었습니다.', '댓글이 수정되었습니다.', '댓글이 삭제되었습니다.'],
		ru: ['Готово!', 'Комментарий опубликован.', 'Комментарий изменён.', 'Комментарий удалён.'],
	};
	let englishKeys;
	for (const locale of ['en', 'kr', 'ru']) {
		const file = 'public/locales/' + locale + '/dialogs.json';
		const previous = JSON.parse(baseline(file, successBaseline)), now = copy(locale, 'dialogs');
		assert.deepEqual(Object.keys(now).sort(), [...Object.keys(previous), ...keys].sort());
		for (const key of Object.keys(previous)) assert.equal(now[key], previous[key]);
		if (!englishKeys) englishKeys = Object.keys(now).sort();
		assert.deepEqual(Object.keys(now).sort(), englishKeys);
		for (const [key, value] of Object.entries(now)) {
			assert.equal(typeof value, 'string'); assert(value.trim());
			const parameters = text => [...text.matchAll(/{{\s*([^{}]+?)\s*}}/g)].map(match => match[1]).sort();
			assert.deepEqual(parameters(value), parameters(copy('en', 'dialogs')[key]));
		}
		assert.deepEqual(keys.map(key => now[key]), expected[locale]);
		for (const key of keys) assert(!now[key].includes('{{'));
		pass(locale + ': dialogs parse, key/interpolation parity, exactly four approved success additions and all seven previous values intact');
	}
}

async function helperChecks(bridge, i18n) {
	const { helpers, owned } = helperFixture(bridge);
	const previous = helperFixture(bridge, true);
	const names = ['sweetErrorAlert', 'sweetMixinErrorAlert'];
	const sourceMessages = [
		['Comments must contain 1–100 characters.', 'Comment length'],
		['Select a comment to update!', 'Select comment'],
		['Provide data to update your comment!', 'Comment data'],
	];
	const unknown = [
		new Error('PRIVATE_BACKEND_4A_7df2').message,
		{ graphQLErrors: [{ message: 'PRIVATE_GRAPHQL_4A_72c9' }] }.graphQLErrors[0].message,
		new TypeError('PRIVATE_NETWORK_4A_13bd: Failed to fetch').message,
		'<img src=x onerror="PRIVATE_HTML_4A_9cab()">',
		'__proto__', 'constructor', 'toString', '', 'Select a comment to update! PRIVATE_SUFFIX',
		undefined, null, new Error('PRIVATE_ERROR_OBJECT_4A'),
	];
	const show = async (name, input, expected, duration = 3000) => {
		const before = owned.calls.length;
		const returned = await helpers[name](input, duration);
		assert.equal(returned, undefined, 'Existing void Promise result');
		assert.equal(owned.calls.length, before + 1, 'Exactly one alert per helper call');
		assert.deepEqual(owned.calls.at(-1), { icon: 'error', title: expected, showConfirmButton: false, timer: duration });
	};
	for (const locale of ['en', 'kr', 'ru']) {
		await i18n.changeLanguage(locale);
		const dialogs = copy(locale, 'dialogs'), member = copy(locale, 'member');
		for (const name of names) {
			for (const input of ['please login first!', 'Please login first!']) await show(name, input, member['Sign in required']);
			pass(locale + ' / ' + name + ': both existing guest variants use exact member translation');
			for (const [input, key] of sourceMessages) await show(name, input, dialogs[key]);
			assert.equal(new Set(sourceMessages.map(([, key]) => dialogs[key])).size, 3);
			pass(locale + ' / ' + name + ': three comment validations stay distinct');
			for (const input of unknown) {
				await show(name, input, dialogs['Request error']);
				assert(!JSON.stringify(owned.calls.at(-1)).includes('PRIVATE_'));
				assert.equal(owned.calls.at(-1).html, undefined);
				assert.equal(owned.calls.at(-1).footer, undefined);
			}
			pass(locale + ' / ' + name + ': backend/GraphQL/network/private/HTML/object/prototype inputs never leak');
			for (const sourceLocale of ['en', 'kr', 'ru']) {
				await show(name, copy(sourceLocale, 'member')['Sign in required'], member['Sign in required']);
				for (const [, key] of sourceMessages) await show(name, copy(sourceLocale, 'dialogs')[key], dialogs[key]);
			}
			await show(name, dialogs['Request error'], dialogs['Request error']);
			pass(locale + ' / ' + name + ': recognized safe localized copy retains its semantic meaning');
			for (const duration of [0, 1, 4500]) await show(name, 'PRIVATE_DURATION', dialogs['Request error'], duration);
		}
		// Existing modern member callers use sweetErrorHandling, not these raw-message helpers.
		for (const key of ['Member update error', 'Article update error']) {
			const input = { message: member[key] };
			await helpers.sweetErrorHandling(input); await previous.helpers.sweetErrorHandling(input);
			assert.deepEqual(owned.calls.at(-1), previous.owned.calls.at(-1));
		}
		pass(locale + ': modern localized member/article error feedback remains unchanged');
		for (const name of ['sweetTopSuccessAlert']) {
			for (const text of ['success', 'Success!', 'Successfully deleted!', member.Followed]) {
				await helpers[name](text, 801); await previous.helpers[name](text, 801);
				assert.deepEqual(owned.calls.at(-1), previous.owned.calls.at(-1));
				assert.deepEqual(owned.mixins, previous.owned.mixins);
			}
		}
		pass(locale + ': unused top success helper remains unchanged for all existing inputs');
		for (const confirmed of [true, false]) {
			owned.next = previous.owned.next = async () => ({ isConfirmed: confirmed, isDismissed: !confirmed });
			const body = 'Keep this confirmation body: <b>Example</b> & {{title}}';
			assert.equal(await helpers.sweetConfirmAlert(body), confirmed);
			assert.equal(await previous.helpers.sweetConfirmAlert(body), confirmed);
			assert.deepEqual(owned.calls.at(-1), previous.owned.calls.at(-1));
		}
		owned.next = previous.owned.next = null;
		pass(locale + ': confirmation body, controls, confirm/dismiss boolean contract unchanged');
	}
	for (const locale of [undefined, 'unsupported']) {
		i18n.language = locale;
		for (const name of names) {
			await show(name, 'Please login first!', copy('en', 'member')['Sign in required']);
			for (const [input, key] of sourceMessages) await show(name, input, copy('en', 'dialogs')[key]);
			await show(name, 'PRIVATE_FALLBACK', copy('en', 'dialogs')['Request error']);
		}
		pass(String(locale) + ': every known/unknown error falls back to EN');
	}
	bridge.i18n = undefined;
	for (const name of names) await show(name, 'PRIVATE_MISSING_I18N', copy('en', 'dialogs')['Request error']);
	bridge.i18n = i18n;
	pass('missing i18n instance safely falls back to EN');
	for (const locale of ['en', 'kr', 'ru', 'en']) {
		await i18n.changeLanguage(locale);
		for (const name of names) await show(name, 'PRIVATE_SWITCH', copy(locale, 'dialogs')['Request error']);
	}
	pass('EN → KR → RU → EN resolves current language at every alert call');
	for (const name of names) {
		let release, completed = false;
		owned.next = () => new Promise(resolve => { release = resolve; });
		const before = owned.calls.length;
		const pending = helpers[name]('PRIVATE_PENDING', 1901).then(value => { completed = true; return value; });
		await Promise.resolve(); assert(!completed); assert.equal(owned.calls.length, before + 1);
		release({ isConfirmed: true }); assert.equal(await pending, undefined);
		const rejection = new Error('Fixture transport rejection');
		owned.next = async () => { throw rejection; };
		await assert.rejects(helpers[name]('PRIVATE_REJECTION'), error => error === rejection);
		owned.next = null;
		pass(name + ': waits for the same single transport Promise and propagates its rejection');
	}
}

async function successChecks(bridge, i18n) {
	const current = helperFixture(bridge), previous = helperFixture(bridge, true);
	const small = 'sweetTopSmallSuccessAlert', mixin = 'sweetMixinSuccessAlert';
	const mappings = [
		[small, 'success', 'Action success'],
		[small, 'Success!', 'Action success'],
		[mixin, 'Successfully commented!', 'Comment posted'],
		[mixin, 'Successfully updated!', 'Comment updated'],
		[mixin, 'Successfully deleted!', 'Comment deleted'],
	];
	const show = async (name, input, expected, duration) => {
		const calls = current.owned.calls.length, mixins = current.owned.mixins.length;
		assert.equal(await current.helpers[name](input, duration), undefined);
		assert.equal(await previous.helpers[name](input, duration), undefined);
		assert.equal(current.owned.calls.length, calls + 1, 'Exactly one success alert');
		assert.equal(current.owned.mixins.length, mixins + (name === small ? 1 : 0));
		assert.deepEqual(current.owned.calls.at(-1), { ...previous.owned.calls.at(-1), title: expected });
		if (name === small) assert.deepEqual(current.owned.mixins.at(-1), previous.owned.mixins.at(-1));
	};
	for (const locale of ['en', 'kr', 'ru']) {
		await i18n.changeLanguage(locale);
		const dialogs = copy(locale, 'dialogs'), common = copy(locale, 'common'), member = copy(locale, 'member');
		for (const [name, input, key] of mappings) {
			for (const duration of [undefined, 0, 1, 800, 4500]) await show(name, input, dialogs[key], duration);
			pass(locale + ' / ' + input + ': exact localized success, one alert and unchanged default/custom options');
		}
		assert.equal(new Set(mappings.filter(([name]) => name === mixin).map(([, , key]) => dialogs[key])).size, 3);
		const specialized = [
			member.Followed, member.Unfollowed,
			common['Trainer discovery'].Followed, common['Trainer discovery'].Unfollowed,
			common.Reviews.Success, common['Write article'].Published, common['Edit article'].Saved,
			copy(locale, 'trainer-gym-access').Success,
			common['Trainer program form'].Created, common['Trainer program form'].Updated,
		];
		for (const text of specialized) {
			assert.equal(typeof text, 'string');
			for (const name of [small, mixin]) await show(name, text, text, 701);
		}
		pass(locale + ': specialized follow/unfollow, review, article, Gym Access and Program-form copy preserved verbatim');
		const unmatched = [
			'An arbitrary success message', 'Success', 'SUCCESS', 'success!', ' success', 'Success! ',
			'Successfully commented! suffix', 'Successfully updated', 'Successfully deleted! ',
			'<b>Success!</b>', '<img src=x onerror="fixture()">', '__proto__', 'constructor', 'toString', '',
		];
		for (const name of [small, mixin]) {
			for (const text of unmatched) await show(name, text, text);
			// Each helper recognizes only its own authorized literals.
			for (const [other, text] of mappings) if (other !== name) await show(name, text, text);
		}
		pass(locale + ': arbitrary/near-match/HTML/prototype-like inputs and other-helper literals remain unchanged');
	}
	for (const locale of [undefined, 'unsupported']) {
		i18n.language = locale;
		for (const [name, input, key] of mappings) await show(name, input, copy('en', 'dialogs')[key]);
		pass(String(locale) + ': all five recognized success inputs fall back to EN');
	}
	bridge.i18n = undefined;
	for (const [name, input, key] of mappings) await show(name, input, copy('en', 'dialogs')[key]);
	bridge.i18n = i18n;
	pass('missing i18n instance: every recognized success falls back to EN');
	for (const locale of ['en', 'kr', 'ru', 'en']) {
		await i18n.changeLanguage(locale);
		for (const [name, input, key] of mappings) await show(name, input, copy(locale, 'dialogs')[key]);
	}
	pass('success EN → KR → RU → EN uses current language on each invocation without reloading helpers');
	let release, completed = false;
	current.owned.next = () => new Promise(resolve => { release = resolve; });
	const before = current.owned.calls.length;
	const pending = current.helpers[mixin]('Successfully updated!', 1901).then(value => { completed = true; return value; });
	await Promise.resolve(); assert(!completed); assert.equal(current.owned.calls.length, before + 1);
	release({ isConfirmed: true }); assert.equal(await pending, undefined);
	const rejection = new Error('Success fixture transport rejection');
	current.owned.next = async () => { throw rejection; };
	await assert.rejects(current.helpers[mixin]('Successfully updated!'), error => error === rejection);
	current.owned.next = null;
	pass('Mixin success awaits its single Swal.fire Promise and propagates the same rejection');
	const originalWindow = global.window;
	try {
		// Compare the existing detached toast completion/reload contract against the baseline.
		for (const forward of [undefined, false, true]) {
			for (const fixture of [previous, current]) {
				let reloads = 0, finish;
				global.window = { location: { reload: () => { reloads++; } } };
				fixture.owned.next = () => new Promise(resolve => { finish = resolve; });
				const count = fixture.owned.calls.length, configs = fixture.owned.mixins.length;
				assert.equal(await fixture.helpers[small]('success', 913, forward), undefined);
				assert.equal(fixture.owned.calls.length, count + 1);
				assert.equal(fixture.owned.mixins.length, configs + 1);
				assert.equal(reloads, 0, 'Wrapper completes before toast dismissal without reloading');
				finish({ isDismissed: true });
				await Promise.resolve();
				assert.equal(reloads, forward === true ? 1 : 0);
				fixture.owned.next = null;
			}
		}
	} finally { global.window = originalWindow; }
	pass('small toast keeps detached completion timing and default/false/true reload callback behavior');
}

async function graphqlChecks(bridge, i18n) {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<main></main>', { url: 'https://fixture.invalid/' });
	const oldWindow = global.window, oldDocument = global.document;
	global.window = dom.window; global.document = dom.window.document;
	const apollo = require('@apollo/client');
	const document = apollo.gql`query PublicFeedbackFixture($fixture:String!){publicFeedbackFixture(fixture:$fixture)}`;
	const clients = [];
	function clientFixture(old) {
		const fixture = helperFixture(bridge, old), requests = [];
		const link = new apollo.ApolloLink(operation => new apollo.Observable(observer => {
			assert.equal(operation.query.definitions[0].operation, 'query', 'No mutation may reach the fixture');
			requests.push({ variables: operation.variables, context: operation.getContext() });
			observer.next({ errors: [
				{ message: 'PRIVATE_GRAPHQL_FIRST_4A' },
				{ message: 'PRIVATE_GRAPHQL_SECOND_4A' },
				{ message: 'input PRIVATE_FILTERED_4A' },
			] }); observer.complete();
		}));
		const auth = { getAuthGeneration: () => 0, getJwtToken: () => '', ensureAccessToken: async () => '',
			invalidateSession: () => assert.fail('No auth action expected'), isAuthenticationError: () => false,
			renewExpiredAccessToken: () => assert.fail('No retry expected'), updateUserInfo: () => assert.fail('No role update expected') };
		const module = load('apollo/client.ts', {
			'../libs/auth': auth, '../libs/sweetAlert': fixture.helpers,
			'../libs/config': { getApiGraphqlUrl: () => 'https://fixture.invalid/graphql' },
			'apollo-upload-client/public/createUploadLink.js': function () { return link; },
		});
		const client = module.initializeApollo(); clients.push(client);
		return { ...fixture, requests, client };
	}
	try {
		const current = clientFixture(false), previous = clientFixture(true);
		for (const locale of ['en', 'kr', 'ru']) {
			await i18n.changeLanguage(locale);
			for (const handleErrorLocally of [false, true]) {
				const counts = [];
				for (const fixture of [previous, current]) {
					fixture.owned.calls.length = 0;
					await assert.rejects(fixture.client.query({ query: document, variables: { fixture: locale },
						fetchPolicy: 'no-cache', context: { handleErrorLocally } }));
					counts.push(fixture.owned.calls.length);
					assert.deepEqual(fixture.requests.at(-1).variables, { fixture: locale });
				}
				assert.deepEqual(counts, handleErrorLocally ? [0, 0] : [2, 2], 'Same global invocation count and existing input/local suppression');
				for (const options of current.owned.calls) {
					assert.equal(options.title, copy(locale, 'dialogs')['Request error']);
					assert(!JSON.stringify(options).includes('PRIVATE_'));
				}
			}
			pass(locale + ': actual Apollo error link keeps invocation/filter/local-handling behavior while visible source text is protected');
		}
	} finally { clients.forEach(client => client.stop()); dom.window.close(); global.window = oldWindow; global.document = oldDocument; }
}

async function main() {
	const originalFetch = global.fetch;
	let liveRequests = 0;
	global.fetch = async () => { liveRequests++; throw new Error('Live HTTP forbidden'); };
	try {
		sourceProtection();
		const i18n = require('i18next').createInstance();
		await i18n.init({ lng: 'en', fallbackLng: false, initImmediate: false,
			resources: Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale, { dialogs: copy(locale, 'dialogs'), member: copy(locale, 'member') }])) });
		const bridge = { i18n };
		await helperChecks(bridge, i18n);
		await successChecks(bridge, i18n);
		await graphqlChecks(bridge, i18n);
		assert.equal(liveRequests, 0);
		pass('no live API, live mutation or database request; only owned helper and Apollo transports');
		console.log(checks + ' public action feedback localization groups passed.');
	} finally { global.fetch = originalFetch; }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
