// Actual Document/App rendering with an in-memory router. No API/database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = require('jsdom');
const base = path.resolve(__dirname, '..');
let checks = 0, restores = 0;
const pass = name => { checks++; console.log('PASS ' + name); };
const fragment = ({ children }) => React.createElement(React.Fragment, null, children);
const mocks = {
	'next/document': {
		Html: props => React.createElement('html', props), Head: props => React.createElement('head', props),
		Main: () => React.createElement('main'), NextScript: () => React.createElement('script'),
	},
	'@mui/material/styles': { ThemeProvider: fragment, createTheme: () => ({}) },
	'@mui/material': { CssBaseline: () => null },
	'next-i18next': { appWithTranslation: component => component, useTranslation: () => ({ i18n: { hasResourceBundle: () => true, addResourceBundle: () => {} } }) },
	'@apollo/client': { ApolloProvider: fragment },
	'../libs/auth': { updateUserInfo: async () => { restores++; }, handleAuthStorage: () => {} },
	'../apollo/client': { useApollo: () => ({}) },
	'../libs/components/auth/LogoutTransition': { __esModule: true, default: fragment },
	'../scss/MaterialTheme': { light: {} },
};
function load(file, override) {
	file = path.resolve(base, file);
	const source = override ?? fs.readFileSync(file, 'utf8');
	const code = ts.transpileModule(source, { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
	const module = { exports: {} };
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (name.endsWith('.scss')) return {};
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		if (target.endsWith('.json')) return JSON.parse(fs.readFileSync(target, 'utf8'));
		return load(fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx');
	}, module, module.exports);
	return module.exports;
}
async function main() {
	const { documentLanguage } = load('libs/document-language.ts');
	const Document = load('pages/_document.tsx').default;
	const originalSource = execFileSync('git', ['show', 'HEAD:pages/_document.tsx'], { cwd: base, encoding: 'utf8' });
	const OriginalDocument = load('pages/_document.tsx', originalSource).default;
	const original = new JSDOM(renderToStaticMarkup(React.createElement(OriginalDocument)));
	const description = original.window.document.querySelector('meta[name="description"]').content;
	original.window.close();
	for (const [locale, expected] of [['en', 'en'], ['kr', 'ko'], ['ru', 'ru']]) {
		assert.equal(documentLanguage(locale), expected);
		let first;
		for (let request = 0; request < 2; request++) {
			const html = renderToStaticMarkup(React.createElement(Document, { locale }));
			const dom = new JSDOM(html);
			assert.equal(dom.window.document.documentElement.lang, expected);
			assert.equal(dom.window.document.querySelector('meta[name="description"]').content, description);
			if (request) assert.equal(html, first); else first = html;
			dom.window.close();
		}
		pass(locale + ': actual Document SSR/direct-load and refresh-equivalent output; deferred description untouched');
	}
	for (const locale of [undefined, 'unsupported']) assert.equal(documentLanguage(locale), 'en');
	pass('missing/unsupported document locale safely defaults to English');
	const dom = new JSDOM('<!doctype html><html lang="en"><body></body></html>');
	Object.assign(global, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
	const { createRoot } = require('react-dom/client');
	const act = React.act || require('react-dom/test-utils').act;
	const App = load('pages/_app.tsx').default;
	const events = new EventEmitter();
	const router = { locale: 'en', asPath: '/help', events };
	const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
	const Component = () => React.createElement('main', null, 'Fixture');
	await act(async () => root.render(React.createElement(App, { Component, pageProps: {}, router })));
	assert.equal(document.documentElement.lang, 'en');
	assert.equal(restores, 1); assert.equal(events.listenerCount('routeChangeComplete'), 1);
	pass('actual App synchronizes initial document without duplicating the existing auth restoration');
	for (const [locale, expected] of [['kr', 'ko'], ['ru', 'ru'], ['en', 'en']]) {
		router.locale = locale;
		// Match Next Pages Router: it assigns the raw route locale before routeChangeComplete.
		document.documentElement.lang = locale;
		await act(async () => events.emit('routeChangeComplete', '/help'));
		assert.equal(document.documentElement.lang, expected);
		router.asPath = '/about'; document.documentElement.lang = locale;
		await act(async () => events.emit('routeChangeComplete', '/about'));
		assert.equal(document.documentElement.lang, expected);
		assert.equal(events.listenerCount('routeChangeComplete'), 1);
		pass(locale + ': client locale switch and ordinary navigation normalize Next language assignment');
	}
	await act(async () => root.unmount());
	assert.equal(events.listenerCount('routeChangeComplete'), 0);
	pass('document-language subscription is removed on unmount');
	dom.window.close();
	if (process.argv.includes('--ssr')) {
		for (const [locale, expected] of [['en', 'en'], ['kr', 'ko'], ['ru', 'ru']]) {
			const response = await fetch('http://127.0.0.1:3000' + (locale === 'en' ? '' : '/' + locale) + '/help', { signal: AbortSignal.timeout(30000) });
			assert.equal(response.status, 200);
			const html = await response.text();
			assert.equal(new JSDOM(html).window.document.documentElement.lang, expected);
			pass(locale + ': running Next server static Help HTML has correct document language');
		}
	}
	console.log(checks + ' document language checks passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
