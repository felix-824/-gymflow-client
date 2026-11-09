// Real confirmation helper/resources with only the SweetAlert transport replaced. No network/database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const base = path.resolve(__dirname, '..');
const copy = (locale, namespace) => JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8'));
const localeState = { language: 'en' };
const calls = [];
let response = { isConfirmed: false }, checks = 0;
const file = path.join(base, 'libs/sweetAlert.ts');
const moduleFixture = { exports: {} };
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
	fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
	if (name === 'sweetalert2') return { fire: async options => { calls.push(options); return response; } };
	if (name === 'animate.css') return {};
	if (name === 'next-i18next') return { i18n: localeState };
	if (name === './config') return { Messages: {} };
	if (name.endsWith('.json')) return JSON.parse(fs.readFileSync(path.resolve(path.dirname(file), name), 'utf8'));
	throw new Error('Unexpected helper dependency: ' + name);
}, moduleFixture, moduleFixture.exports);
const { sweetConfirmAlert, confirmationDialogLabels } = moduleFixture.exports;
const pass = message => { checks++; console.log('PASS ' + message); };
const leaves = (value, prefix = '') => Object.entries(value).flatMap(([key, item]) =>
	typeof item === 'object' ? leaves(item, prefix + key + '.') : [[prefix + key, item]]);
async function main() {
	for (const namespace of ['dialogs', 'admin-programs', 'admin-community']) {
		const baseline = leaves(copy('en', namespace));
		for (const locale of ['en', 'kr', 'ru']) {
			const translated = leaves(copy(locale, namespace));
			assert.deepEqual(translated.map(([key]) => key), baseline.map(([key]) => key));
			for (const [index, [, value]] of translated.entries()) {
				assert(typeof value === 'string' && value.trim() && !value.includes('\uFFFD'));
				const parameters = text => [...text.matchAll(/{{\s*([^{}]+?)\s*}}/g)].map(match => match[1]).sort();
				assert.deepEqual(parameters(value), parameters(baseline[index][1]));
			}
		}
		pass(namespace + ' JSON, EN/KR/RU nested key/interpolation parity and intact text');
	}
	const i18n = require('i18next').createInstance();
	await i18n.init({ resources: Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale, { common: copy(locale, 'common') }])), lng: 'en', initImmediate: false });
	for (const locale of ['en', 'kr', 'ru']) {
		localeState.language = locale;
		const labels = copy(locale, 'dialogs');
		for (const [name, result] of [['confirm', { isConfirmed: true }], ['cancel', { isConfirmed: false, isDismissed: true, dismiss: 'cancel' }], ['Escape', { isDismissed: true, dismiss: 'esc' }]]) {
			response = result;
			const body = 'Keep this exact user text: <b>Example</b> & {{title}}';
			assert.equal(await sweetConfirmAlert(body), name === 'confirm');
			assert.equal(calls.at(-1).text, body);
			assert.equal(calls.at(-1).html, undefined);
			assert.equal(calls.at(-1).confirmButtonText, labels.Confirm);
			assert.equal(calls.at(-1).cancelButtonText, labels.Cancel);
			assert.equal(calls.at(-1).showConfirmButton, true);
			assert.equal(calls.at(-1).showCancelButton, true);
			pass(locale + ' explicit SweetAlert controls and unchanged ' + name + ' boolean contract');
		}
		const t = i18n.getFixedT(locale, 'common');
		for (const key of ['Trainer program form.Refresh confirmation', 'Trainer program form.New create confirmation', 'My articles.Confirm delete', 'User profile.Logout confirmation', 'Edit article.Discard changes', 'Edit article.Reload confirmation']) {
			const body = t(key, { title: 'Original article title' });
			assert.notEqual(body, key);
			await sweetConfirmAlert(body);
			assert.equal(calls.at(-1).text, body);
			assert.equal(calls.at(-1).confirmButtonText, labels.Confirm);
			assert.equal(calls.at(-1).cancelButtonText, labels.Cancel);
		}
		pass(locale + ' four unchanged translated-body callers inherit localized controls without changing their bodies');
	}
	localeState.language = 'en';
	await sweetConfirmAlert('Explicit route labels', confirmationDialogLabels('ru'));
	assert.equal(calls.at(-1).confirmButtonText, copy('ru', 'dialogs').Confirm);
	assert.equal(calls.at(-1).cancelButtonText, copy('ru', 'dialogs').Cancel);
	pass('explicit caller locale overrides the default instance locale');
	for (const locale of [undefined, 'unsupported']) {
		localeState.language = locale;
		await sweetConfirmAlert('Fallback');
		assert.equal(calls.at(-1).confirmButtonText, copy('en', 'dialogs').Confirm);
		assert.equal(calls.at(-1).cancelButtonText, copy('en', 'dialogs').Cancel);
	}
	pass('missing/unsupported locale uses explicit English resource labels');
	console.log(checks + ' confirmation dialog checks passed. No HTTP/database access.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
