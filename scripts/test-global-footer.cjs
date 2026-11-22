// Focused Footer/layout checks. No API calls, account operations or application data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const sass = require('sass');
const postcss = require('postcss');
const selectorParser = require('postcss-selector-parser');
const { JSDOM } = require('jsdom');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const mui = require('@mui/material');
const base = path.resolve(__dirname, '..');
const baseline = file => execFileSync('git', ['show', 'b26c0ca:' + file], { cwd: base, encoding: 'utf8' });
let width = 1440, user = {}, locale = 'en', router = { pathname: '/', query: {} };
const dictionaries = Object.fromEntries(['en', 'kr', 'ru'].map(lang => [lang,
	Object.fromEntries(['common', 'gyms'].map(ns => [ns, JSON.parse(fs.readFileSync(path.join(base, 'public/locales', lang, ns + '.json'), 'utf8'))])),
]));
const mocks = {
	'next/link': { __esModule: true, default: ({ href, passHref, children, ...props }) => React.createElement('a', { ...props, href }, children) },
	'next/image': { __esModule: true, default: ({ fill, priority, ...props }) => React.createElement('img', props) },
	'next/head': { __esModule: true, default: () => null },
	'next/router': { useRouter: () => router },
	'next-i18next': { useTranslation: (ns = 'common') => ({
		i18n: { language: locale, resolvedLanguage: locale },
		t: key => key.split('.').reduce((value, part) => value?.[part], dictionaries[locale][ns]) ?? key,
	}) },
	'@mui/material': { ...mui, useMediaQuery: () => width <= 767 },
	'@apollo/client': { useReactiveVar: variable => variable() },
};
function loader(overrides = {}) {
	const cache = new Map();
	return function load(file) {
		file = path.resolve(base, file);
		if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
		if (cache.has(file)) return cache.get(file);
		const module = { exports: {} }; cache.set(file, module.exports);
		const source = overrides[path.relative(base, file).replaceAll('\\', '/')] ?? fs.readFileSync(file, 'utf8');
		const code = ts.transpileModule(source, { fileName: file, compilerOptions: {
			module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
		} }).outputText;
		vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
			if (Object.hasOwn(mocks, name)) return mocks[name];
			if (name.endsWith('useDeviceDetect')) return { __esModule: true, default: () => width <= 767 ? 'mobile' : 'desktop' };
			if (name.endsWith('apollo/store')) return { userVar: () => user };
			if (name.endsWith('/Top') || name.endsWith('/ProgramsNavigation')) return {
				__esModule: true, default: () => React.createElement('header', { 'data-original-header': true }),
				ProgramsHeader: () => React.createElement('header', { 'data-original-header': true }),
				ProgramsBottomNavigation: () => React.createElement('nav', { 'data-original-bottom-nav': true }),
			};
			if (name.endsWith('/HomeHero')) return { __esModule: true, default: () => React.createElement('section', { 'data-original-hero': true }) };
			if (name.endsWith('.css') || name.startsWith('swiper/')) return {};
			if (!name.startsWith('.')) return require(name);
			const target = path.resolve(path.dirname(file), name);
			return load(fs.existsSync(target) ? target : fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx');
		}, module, module.exports);
		return module.exports;
	};
}
const load = loader();
const Footer = load('libs/components/Footer.tsx').default;
const ApprovedFooter = loader({ 'libs/components/Footer.tsx': baseline('libs/components/Footer.tsx') })('libs/components/Footer.tsx').default;
const layouts = Object.fromEntries(['Basic', 'Full', 'Booking', 'Home'].map(name => [name,
	load('libs/components/layout/Layout' + name + '.tsx').default(() => React.createElement('section', { id: 'fixture-content' }, 'Existing page content')),
]));
const oldLayouts = Object.fromEntries(['Basic', 'Full', 'Booking', 'Home'].map(name => [name,
	loader({ ['libs/components/layout/Layout' + name + '.tsx']: baseline('libs/components/layout/Layout' + name + '.tsx'),
		'libs/components/Footer.tsx': baseline('libs/components/Footer.tsx'),
	})('libs/components/layout/Layout' + name + '.tsx').default(() => React.createElement('section', { id: 'fixture-content' }, 'Existing page content')),
]));
const markup = component => renderToStaticMarkup(React.createElement(component));
for (locale of ['en', 'kr', 'ru']) for (const role of ['GUEST', 'USER', 'TRAINER', 'ADMIN']) for (width of [390, 768, 1024, 1440]) {
	user = role === 'GUEST' ? {} : { _id: 'qa', memberStatus: 'ACTIVE', memberType: role };
	assert.equal(markup(Footer), renderToStaticMarkup(React.createElement(ApprovedFooter, { variant: 'home' })), 'Approved Home markup must be identical');
}
console.log('PASS approved Home/Footer markup unchanged across 48 locale/role/viewport combinations');
locale = 'en'; user = { _id: 'qa', memberStatus: 'ACTIVE', memberType: 'USER' };

// Compile the real global styles in their shipped order. Resolve viewport media queries and
// selector specificity directly: JSDOM does not provide viewport layout or reliable CSS specificity.
const css = postcss.parse(['app.scss', 'pc/main.scss', 'mobile/main.scss'].map(file =>
	sass.compile(path.join(base, 'scss', file), { loadPaths: [base], logger: sass.Logger.silent,
		importers: [{ findFileUrl: url => url.startsWith('/scss/') ? pathToFileURL(path.join(base, url.slice(1))) : null }],
	}).css).join('\n'));
function specificity(selector) {
	let score = 0;
	selectorParser(ast => ast.walk(node => {
		if (node.type === 'id') score += 100;
		else if (node.type === 'class' || node.type === 'attribute') score += 10;
		else if (node.type === 'tag') score++;
		else if (node.type === 'pseudo' && !node.nodes?.length) score += node.value.startsWith('::') ? 1 : 10;
	})).processSync(selector);
	return score;
}
const rules = [];
css.walkRules(rule => {
	if (!rule.selector.includes('footer') && !/(?:^|[\s,>])(?:h2|p)\b/.test(rule.selector)) return;
	const media = [];
	for (let parent = rule.parent; parent; parent = parent.parent) if (parent.type === 'atrule' && parent.name === 'media') media.push(parent.params);
	for (const selector of rule.selectors) rules.push({ selector, score: specificity(selector), media,
		declarations: rule.nodes.filter(node => node.type === 'decl') });
});
function styleValue(element, property) {
	let value, rank = -1;
	for (const rule of rules) {
		if (!rule.media.every(media => [...media.matchAll(/\((min|max)-width:\s*(\d+)px\)/g)].every(([, bound, number]) => bound === 'min' ? width >= +number : width <= +number))) continue;
		try { if (!element.matches(rule.selector)) continue; } catch { continue; }
		for (const declaration of rule.declarations) if (declaration.prop === property) {
			const nextRank = rule.score + (declaration.important ? 100000 : 0);
			if (nextRank >= rank) { value = declaration.value; rank = nextRank; }
		}
	}
	return value;
}
const routes = [
	...['/', '/account/join', '/about', '/help', '/program', '/gym', '/gym/detail', '/trainer', '/trainer/detail', '/community', '/community/detail', '/member', '/program/detail', '/program/booking', '/mypage/review'].map(route => [route, undefined]),
	...['myProfile', 'myBookings', 'myFavorites', 'myArticles', 'writeArticle', 'editArticle', 'followers', 'followings', 'trainerApplication', 'recentlyVisited', 'trainerSchedule', 'trainerReservations', 'trainerDashboard', 'myPrograms', 'addProgram', 'gymAccess', 'invalid'].map(category => ['/mypage', category]),
];
for (width of [390, 768, 1024, 1440]) {
	let visible = 0, hidden = 0;
	const homeDoc = new JSDOM('<div id="pc-wrap"><div id="footer" class="home-footer-shell">' + markup(Footer) + '</div></div>').window.document;
	const headingProperties = ['font-size', 'font-weight', 'line-height', 'letter-spacing'];
	const approvedHeadings = [...homeDoc.querySelectorAll('h2')].map(heading => headingProperties.map(property => styleValue(heading, property)));
	const paragraphProperties = ['font-size', 'line-height', 'max-width'];
	const approvedParagraphs = [...homeDoc.querySelectorAll('p')].map(paragraph => paragraphProperties.map(property => styleValue(paragraph, property)));
	homeDoc.defaultView.close();
	for (const [pathname, category] of routes) for (const role of pathname === '/mypage' ? ['USER', 'TRAINER', 'ADMIN'] : ['USER']) {
		user = { _id: 'qa', memberType: role, memberStatus: 'ACTIVE' };
		router = { pathname, query: category ? { category } : {} };
		const layout = pathname === '/' ? 'Home' : pathname === '/program/detail' ? 'Full' : pathname === '/program/booking' ? 'Booking' : 'Basic';
		const doc = new JSDOM(markup(layouts[layout])).window.document;
		const oldDoc = new JSDOM(markup(oldLayouts[layout])).window.document;
		const shell = doc.getElementById('footer'), oldShell = oldDoc.getElementById('footer');
		assert.equal(Boolean(shell), Boolean(oldShell), 'No new Footer in omitted layout branch');
		if (!shell) { hidden++; doc.defaultView.close(); oldDoc.defaultView.close(); continue; }
		assert.equal(styleValue(shell, 'display') === 'none', styleValue(oldShell, 'display') === 'none', pathname + ': preserve responsive omission');
		assert.equal(doc.querySelectorAll('footer.home-footer').length, 1);
		assert.equal(doc.querySelector('footer footer'), null);
		assert.equal(doc.querySelector('.footer-container, .programs-footer'), null);
		assert.deepEqual([...shell.querySelectorAll('h2')].map(heading => headingProperties.map(property => styleValue(heading, property))), approvedHeadings, pathname + '/' + category + '/' + role + ': preserve canonical heading typography');
		assert.deepEqual([...shell.querySelectorAll('p')].map(paragraph => paragraphProperties.map(property => styleValue(paragraph, property))), approvedParagraphs, pathname + '/' + category + '/' + role + ': preserve canonical paragraph typography');
		assert(doc.getElementById('fixture-content').compareDocumentPosition(shell) & 4, 'Footer follows content');
		assert.equal(styleValue(shell, 'padding'), '0', pathname + ': no legacy shell padding');
		assert.equal(styleValue(shell, 'background'), '#0d0f12', pathname + ': canonical background');
		if (styleValue(shell, 'display') === 'none') hidden++; else visible++;
		assert(shell.querySelector('a[href="/community?articleCategory=FREE"]'));
		assert(shell.querySelector('a[href="/help"]'));
		assert.equal(doc.querySelectorAll('[data-original-header]').length, oldDoc.querySelectorAll('[data-original-header]').length);
		assert.equal(doc.querySelectorAll('[data-original-bottom-nav]').length, oldDoc.querySelectorAll('[data-original-bottom-nav]').length);
		doc.defaultView.close(); oldDoc.defaultView.close();
	}
	console.log('PASS ' + width + 'px: ' + visible + ' visible / ' + hidden + ' omitted or hidden route-role shells; canonical markup, cascade, content order and navigation');
}
const footerSource = fs.readFileSync(path.join(base, 'libs/components/Footer.tsx'), 'utf8');
assert(!/variant|footer-container|programs-footer|gyms-interior/.test(footerSource));
assert.equal(fs.readFileSync(path.join(base, 'scss/pc/homepage/footer.scss'), 'utf8').slice(fs.readFileSync(path.join(base, 'scss/pc/homepage/footer.scss'), 'utf8').indexOf('.home-footer {')),
	baseline('scss/pc/homepage/footer.scss').replaceAll('\r\n', '\n').slice(baseline('scss/pc/homepage/footer.scss').indexOf('.home-footer {')), 'Approved interior CSS unchanged');
const dom = new JSDOM('<div id="root"></div>');
Object.assign(global, { window: dom.window, document: dom.window.document });
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
const { createRoot } = require('react-dom/client');
const { flushSync } = require('react-dom');
const root = createRoot(document.getElementById('root'));
for (const reduced of [false, true]) {
	let scroll;
	window.matchMedia = () => ({ matches: reduced }); window.scrollTo = options => { scroll = options; };
	flushSync(() => root.render(React.createElement(Footer)));
	document.querySelector('.home-footer-top').click();
	assert.deepEqual(scroll, { top: 0, behavior: reduced ? 'auto' : 'smooth' });
}
flushSync(() => root.unmount()); dom.window.close();
console.log('PASS single Footer implementation, unchanged approved interior CSS and reduced-motion back-to-top');
console.log('Focused Footer integration passed. DOM/CSS checks do not establish rendered geometry or visual acceptance.');
