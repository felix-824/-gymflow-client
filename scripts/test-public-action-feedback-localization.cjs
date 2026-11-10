// Real helpers/resources and the actual Apollo error link; owned transports only, no live requests/database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
const regressionBaseline = 'eacf83c315d31e50861b083637f94f813cc0c3fc';
const read = file => fs.readFileSync(path.join(base, file), 'utf8');
const baseline = file => execFileSync('git', ['show', regressionBaseline + ':' + file], { cwd: base, encoding: 'utf8' });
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
	const old = statements(baseline(file));
	const current = statements(read(file));
	const changed = new Set(['sweetErrorAlert', 'sweetMixinErrorAlert']);
	const protectedStatement = ({ node }) => !(ts.isVariableStatement(node) &&
		node.declarationList.declarations.some(declaration => changed.has(declaration.name.getText())));
	const memberImport = ({ node }) => ts.isImportDeclaration(node) && /^\.\.\/public\/locales\/(en|kr|ru)\/member\.json$/.test(node.moduleSpecifier.text);
	assert.deepEqual(current.filter(item => protectedStatement(item) && !memberImport(item)).map(item => item.text),
		old.filter(protectedStatement).map(item => item.text));
	assert.equal(current.filter(memberImport).length, 3);
	pass('only the two error helpers and existing-member resource imports change; success, confirmation and sweetErrorHandling source unchanged');
	const keys = ['Request error', 'Comment length', 'Select comment', 'Comment data'];
	let englishKeys;
	for (const locale of ['en', 'kr', 'ru']) {
		const file = 'public/locales/' + locale + '/dialogs.json';
		const previous = JSON.parse(baseline(file)), now = copy(locale, 'dialogs');
		assert.deepEqual(Object.keys(now).sort(), [...Object.keys(previous), ...keys].sort());
		for (const key of Object.keys(previous)) assert.equal(now[key], previous[key]);
		if (!englishKeys) englishKeys = Object.keys(now).sort();
		assert.deepEqual(Object.keys(now).sort(), englishKeys);
		for (const [key, value] of Object.entries(now)) {
			assert.equal(typeof value, 'string'); assert(value.trim());
			const parameters = text => [...text.matchAll(/{{\s*([^{}]+?)\s*}}/g)].map(match => match[1]).sort();
			assert.deepEqual(parameters(value), parameters(copy('en', 'dialogs')[key]));
		}
		for (const key of ['Action success', 'Comment posted', 'Comment updated', 'Comment deleted']) assert(!Object.hasOwn(now, key));
		pass(locale + ': dialogs parse, key/interpolation parity, four additions only, previous values intact and no 2E-4B keys');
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
		for (const name of ['sweetTopSuccessAlert', 'sweetMixinSuccessAlert', 'sweetTopSmallSuccessAlert']) {
			for (const text of ['success', 'Success!', 'Successfully deleted!', member.Followed]) {
				await helpers[name](text, 801); await previous.helpers[name](text, 801);
				assert.deepEqual(owned.calls.at(-1), previous.owned.calls.at(-1));
				assert.deepEqual(owned.mixins, previous.owned.mixins);
			}
		}
		pass(locale + ': 2E-4B success literals and existing translated success copy pass through unchanged');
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
		await graphqlChecks(bridge, i18n);
		assert.equal(liveRequests, 0);
		pass('no live API, live mutation or database request; only owned helper and Apollo transports');
		console.log(checks + ' public action error localization groups passed.');
	} finally { global.fetch = originalFetch; }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
