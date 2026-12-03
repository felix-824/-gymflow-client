// Isolated DOM coverage: real React/MUI/i18next; no API requests or application data writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const base = path.resolve(__dirname, '..');
let checks = 0;
const pass = (name) => { checks++; console.log('PASS ' + name); };
function checkTabletGeometry(headers, bootstrapHeaders) {
	const os = require('node:os'), { spawnSync } = require('node:child_process'), sass = require('sass');
	const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'gymflow-tablet-header-'));
	try {
		const css = ['app.scss', 'pc/main.scss', 'mobile/main.scss'].map((file) => sass.renderSync({
			file: path.join(base, 'scss', file), logger: sass.Logger.silent,
			importer: (url) => url.startsWith('/scss/') ? { file: path.join(base, url.slice(1)) } : null,
		}).css.toString()).join('\n');
		const allHeaders = [...headers, ...bootstrapHeaders];
		const variants = allHeaders.map(({ html, mui, surface }) => '<!doctype html><html><head><style>' + mui + '</style></head><body><main id="pc-wrap" class="' + (surface === 'discovery' ? 'program-discovery-layout' : '') + '"><div class="' + (surface === 'home' ? 'home-top-experience' : '') + '">' + html.replace(/\bsrc="[^"]*"/g, 'src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"') + '</div></main></body></html>');
		const frames = allHeaders.flatMap((header, index) => (header.width ? [header.width] : [768, 1024, 1199]).map((width) => '<iframe data-variant="' + index + '" data-key="' + (header.key || '') + '" data-state="' + (header.state || '') + '" style="border:0;width:' + width + 'px;height:140px"></iframe>')).join('');
		const measure = () => [...document.querySelectorAll('iframe')].map((frame) => {
			const doc = frame.contentDocument, win = frame.contentWindow, header = doc.querySelector('.programs-header'), rect = header.getBoundingClientRect();
			const account = doc.querySelector('.programs-account-placeholder') ? '.programs-account-placeholder' : doc.querySelector('#programs-account-button') ? '#programs-account-button' : '.programs-auth-link';
			const selectors = ['.programs-brand', '.global-program-search-trigger', '#programs-language-button', account, '#programs-navigation-button'];
			const controls = selectors.filter((selector) => win.getComputedStyle(doc.querySelector(selector)).display !== 'none').map((selector) => {
				const element = doc.querySelector(selector), r = element.getBoundingClientRect();
				return { selector, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
			});
			return { key: frame.dataset.key, state: frame.dataset.state, account, viewport: win.innerWidth, clientWidth: doc.documentElement.clientWidth, scrollWidth: doc.documentElement.scrollWidth, headerWidth: rect.width, headerBottom: rect.bottom,
				position: win.getComputedStyle(header).position, desktopLinks: win.getComputedStyle(doc.querySelector('.programs-desktop-links')).display, controls };
		});
		const file = path.join(temporary, 'headers.html');
		// Write child documents directly so dump-dom does not repeat the entire shared stylesheet in srcdoc attributes.
		fs.writeFileSync(file, '<!doctype html><html><body>' + frames + '<pre id="result"></pre><script>const variants=' + JSON.stringify(variants).replace(/</g, '\\u003c') + ';const css=' + JSON.stringify(css).replace(/</g, '\\u003c') + ';window.onload=()=>document.getElementById("result").textContent=JSON.stringify((' + measure.toString() + ')());document.querySelectorAll("iframe").forEach(frame=>{const doc=frame.contentDocument;doc.open();doc.write(variants[Number(frame.dataset.variant)].replace("<style>","<style>"+css));doc.close();});</script></body></html>');
		const result = spawnSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless', '--disable-gpu', '--disable-background-networking', '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + path.join(temporary, 'profile'), '--virtual-time-budget=1000', '--dump-dom', require('node:url').pathToFileURL(file).href], { encoding: 'utf8', timeout: 45000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
		assert.equal(result.status, 0, result.error?.message);
		const match = result.stdout.match(/<pre id="result">([^<]+)<\/pre>/);
		assert(match, 'Headless header geometry is available');
		const rows = JSON.parse(match[1]);
		assert.equal(rows.length, headers.length * 3 + bootstrapHeaders.length);
		for (const row of rows) {
			assert.equal(row.position, 'fixed'); assert.equal(row.desktopLinks, row.viewport >= 1200 ? 'flex' : 'none');
			assert.equal(row.controls.length, row.viewport >= 1200 ? 4 : 5);
			assert(row.scrollWidth <= row.clientWidth && Math.abs(row.headerWidth - row.clientWidth) < 1, JSON.stringify(row));
			for (const control of row.controls) {
				// Home's existing desktop brand is 32px high; interactive account/search controls retain 44px minimums.
				if (!row.state || control.selector !== '.programs-brand') assert(control.width >= 44 && control.height >= 44, JSON.stringify({ row, control }));
				assert(control.left >= 0 && control.right <= row.viewport && control.top >= 0 && control.bottom <= row.headerBottom, control.selector + ' remains inside the header');
			}
			for (let index = 1; index < row.controls.length; index++) assert(row.controls[index - 1].right <= row.controls[index].left, 'tablet controls do not overlap');
		}
		pass('real Edge EN/KR/RU tablet headers at 768/1024/1199 keep all five controls visible, at least 44px, with no clipping or horizontal overflow');
		for (const pending of rows.filter((row) => row.state === 'pending')) {
			const restored = rows.find((row) => row.key === pending.key && row.state === 'owner');
			assert(restored, 'each pending fixture has a restored owner geometry');
			for (const selector of ['.global-program-search-trigger', '#programs-language-button', '#programs-navigation-button', 'account']) {
				const before = pending.controls.find((control) => control.selector === (selector === 'account' ? pending.account : selector));
				const after = restored.controls.find((control) => control.selector === (selector === 'account' ? restored.account : selector));
				if (!before && !after) continue;
				assert(before && after);
				for (const edge of ['left', 'right', 'top', 'bottom']) assert(Math.abs(before[edge] - after[edge]) < 1, JSON.stringify({ key: pending.key, selector, before, after }));
			}
		}
		pass('real Edge ' + bootstrapHeaders.length + ' Home/discovery pending/owner/guest fixtures retain contained EN/KR/RU controls at 1440/768/390; pending-to-owner action geometry stays stable');
	} finally {
		assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir()));
		assert(path.basename(temporary).startsWith('gymflow-tablet-header-'));
		fs.rmSync(temporary, { recursive: true, force: true });
	}
}
function loadTs(file, mocks = {}, cache = new Map()) {
	file = path.resolve(base, file);
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	if (cache.has(file)) return cache.get(file);
	const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
		fileName: file,
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
	}).outputText;
	const module = { exports: {} };
	cache.set(file, module.exports);
	const localRequire = (name) => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (name.startsWith('swiper/css')) return {};
		if (name.startsWith('.')) {
			const resolved = path.resolve(path.dirname(file), name);
			return loadTs(fs.existsSync(resolved) ? resolved : fs.existsSync(resolved + '.ts') ? resolved + '.ts' : resolved + '.tsx', mocks, cache);
		}
		return require(name);
	};
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(localRequire, module, module.exports);
	return module.exports;
}
async function main() {
	const dom = new JSDOM('<div id="root"></div><button id="outside">Outside</button>', { url: 'http://localhost/' });
	for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'DocumentFragment', 'Event', 'MouseEvent', 'KeyboardEvent', 'Image', 'localStorage'])
		global[name] = dom.window[name];
	Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
	global.getComputedStyle = dom.window.getComputedStyle;
	global.IS_REACT_ACT_ENVIRONMENT = true;
	let measuredLayerHeight = 104;
	const resizeObservers = new Map();
	global.ResizeObserver = class {
		constructor(callback) { this.callback = callback; }
		observe(element) { resizeObservers.set(this, { element, callback: this.callback }); }
		disconnect() { resizeObservers.delete(this); }
	};
	// JSDOM has no layout. Supply only anchor geometry, not visual/layout assertions.
	dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
		const height = this.classList.contains('global-program-search-layer') ? measuredLayerHeight : 80;
		return { x: 0, y: 0, top: 0, left: 0, right: 1440, bottom: height, width: 1440, height, toJSON() {} };
	};
	const React = require('react');
	const { createRoot } = require('react-dom/client');
	const { act, Simulate } = require('react-dom/test-utils');
	const root = createRoot(document.getElementById('root'));
	const i18n = require('i18next').createInstance();
	const resources = Object.fromEntries(['en', 'kr', 'ru'].map((locale) => [locale, {
		common: JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, 'common.json'), 'utf8')),
		gyms: JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, 'gyms.json'), 'utf8')),
	}]));
	await i18n.init({ resources, lng: 'en', ns: ['common'], defaultNS: 'common', initImmediate: false });
	let mobile = false;
	let tablet = false;
	let reducedMotion = false;
	const mediaMatches = (query) => query.includes('reduced-motion') ? reducedMotion : query.includes('min-width:768px') ? tablet : query.includes('max-width:1199px') ? mobile || tablet : mobile;
	dom.window.matchMedia = (query) => ({ matches: mediaMatches(query), media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
	let user = { _id: '', memberType: 'USER' };
	const pushes = [];
	const events = new Map();
	const router = {
		pathname: '/', query: {}, locale: 'en', asPath: '/',
		events: { on: (name, fn) => events.set(name, fn), off: (name) => events.delete(name) },
		push: async (...args) => { pushes.push(args); return true; },
	};
	const link = React.forwardRef(({ href, children, passHref, scroll, ...props }, ref) => React.createElement('a', {
		...props, ref, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query),
	}, children));
	const image = ({ fill, priority, ...props }) => React.createElement('img', props);
	const mocks = {
		'@mui/material': { ...require('@mui/material'), useMediaQuery: mediaMatches },
		'@mui/icons-material': { Logout: require('@mui/icons-material/Logout').default },
		'phosphor-react': { CaretDown: () => React.createElement('svg', { 'aria-hidden': true }) },
		'next/router': { useRouter: () => router, withRouter: (component) => component },
		'next/link': { __esModule: true, default: link },
		'next/image': { __esModule: true, default: image },
		'next-i18next': { useTranslation: (ns = 'common') => ({ t: i18n.getFixedT(router.locale, ns), i18n }) },
		'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
		'framer-motion': { motion: { create: (component) => component }, useReducedMotion: () => reducedMotion },
		'@apollo/client': { useReactiveVar: (variable) => variable() },
		'../../../apollo/store': { userVar: () => user, authReadyVar: () => true },
		'../../apollo/store': { userVar: () => user, authReadyVar: () => true },
		'../../auth': { logOut() {} },
		'../auth': { logOut() {} },
		'../../hooks/useDeviceDetect': { __esModule: true, default: () => mobile ? 'mobile' : 'desktop' },
		'../libs/hooks/useDeviceDetect': { __esModule: true, default: () => mobile ? 'mobile' : 'desktop' },
		'../hooks/useDeviceDetect': { __esModule: true, default: () => mobile ? 'mobile' : 'desktop' },
	};
	const cache = new Map();
	const load = (file, extra = {}) => loadTs(file, { ...mocks, ...extra }, cache);
	const { ProgramsHeader } = load('libs/components/program/ProgramsNavigation.tsx');
	const Search = load('libs/components/GlobalProgramSearch.tsx').default;
	const Hero = load('libs/components/homepage/HomeHero.tsx').default;
	const Categories = load('libs/components/homepage/ExploreCategories.tsx').default;
	const { DiscoveryFilter } = load('libs/components/program/Filter.tsx');
	const { ProgramCategory, ProgramLocation } = load('libs/enums/program.enum.ts');
	const { readProgramsInquiry, initialProgramsInquiry } = load('libs/program.ts');
	const featuredCategories = ['MUSCLE_GAIN', 'YOGA', 'PILATES', 'CARDIO'];
	const featuredAssets = {
		MUSCLE_GAIN: '/img/fiber/strength-dumbbell-curl.webp',
		YOGA: '/img/fiber/yoga-outdoor-flow.webp',
		PILATES: '/img/fiber/pilates-training.webp',
		CARDIO: '/img/fiber/cardio-skipping.webp',
	};
	assert.deepEqual(Object.values(ProgramCategory), ['WEIGHT_LOSS', 'MUSCLE_GAIN', 'YOGA', 'PILATES', 'CROSSFIT', 'CARDIO', 'REHAB']);
	const render = async (element) => { await act(async () => { root.render(element); }); };
	const settle = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, mobile && !reducedMotion ? 180 : 0)); }); };
	const click = async (element) => {
		assert(element, 'click target exists');
		await act(async () => { element.click(); await new Promise((resolve) => setTimeout(resolve, 0)); });
		await settle();
	};
	const trigger = () => document.querySelector('.global-program-search-trigger');
	const form = () => document.querySelector('form[role="search"]');
	const input = () => form().querySelector('input[type="search"]');
	const escape = async (element) => { await act(async () => { Simulate.keyDown(element, { key: 'Escape' }); }); await settle(); };
	const select = async (index, value) => {
		const fields = form().querySelectorAll('[aria-haspopup="listbox"]');
		await act(async () => { Simulate.mouseDown(fields[index], { button: 0 }); });
		const listbox = [...document.querySelectorAll('[role="listbox"]')].at(-1);
		assert(listbox);
		assert.deepEqual([...listbox.querySelectorAll('[role="option"]')].map((option) => option.dataset.value), ['', ...Object.values(index === 0 ? ProgramLocation : ProgramCategory)]);
		await click(listbox.querySelector(`[role="option"][data-value="${value}"]`));
		assert(form(), 'dropdown selection does not dismiss search');
	};
	try {
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale;
			const t = i18n.getFixedT(locale);
			for (const key of ['Search', 'Program Search', 'Program name', 'Program discovery.Search placeholder', 'Location', 'Category', 'Home hero.Any', 'Program discovery.Close filters', 'Home categories.Title'])
				assert(i18n.exists(key, { lng: locale, fallbackLng: false }), locale + ' has ' + key);
			await render(React.createElement(Hero));
			assert(!document.querySelector('form, input, .home-hero-search, .gymflow-search'));
			assert(document.querySelector('.home-hero-photo img').src.endsWith('/img/fiber/strength-barbell.webp'));
			assert.deepEqual([...document.querySelectorAll('.home-hero-actions a')].map((a) => a.getAttribute('href')), ['/program', '/trainer']);
			pass(locale + ' existing locale keys, clean Hero, preserved photo and discovery links');
			await render(React.createElement(Categories));
			const links = [...document.querySelectorAll('.explore-category-tile')];
			assert.equal(links.length, 4);
			assert.deepEqual(links.map((a) => {
				const url = new URL(a.href);
				assert.equal(url.pathname, '/program');
				const inquiry = readProgramsInquiry(url.searchParams.get('input'));
				assert.equal(inquiry.page, 1);
				return inquiry.search.categoryList[0];
			}), featuredCategories);
			pass(locale + ' exactly four approved featured categories use existing Programs inquiry');
			for (const link of links) {
				const inquiry = readProgramsInquiry(new URL(link.href).searchParams.get('input'));
				const category = inquiry.search.categoryList[0];
				const label = t('Program discovery card.' + category);
				assert.equal(link.querySelector('.explore-category-content > span').textContent, label);
				assert.equal(link.getAttribute('aria-label'), t('Home categories.Browse category', { category: label }));
				link.focus();
				assert.equal(document.activeElement, link);
				const image = link.querySelector('img');
				assert(image);
				assert.equal(image.alt, '');
				assert.equal(image.getAttribute('src'), featuredAssets[category]);
				assert(fs.existsSync(path.join(base, 'public', image.getAttribute('src'))));
				assert(image.sizes.includes('max-width: 767px'));
				assert(image.sizes.includes('max-width: 1344px'));
			}
			pass(locale + ' featured labels, accessible full-card links and exact audited responsive images');
			mobile = false;
			let programDraft;
			function ProgramsFilterHarness() {
				const [draft, setDraft] = React.useState({ ...initialProgramsInquiry, search: {} });
				programDraft = draft;
				return React.createElement(DiscoveryFilter, {
					draft, setDraft, onApply() {}, onReset() {}, error: '', idPrefix: 'canonical-category-check',
				});
			}
			await render(React.createElement(ProgramsFilterHarness));
			const categoryGroup = [...document.querySelectorAll('fieldset')].find((group) => group.querySelector('legend')?.textContent === t('Category'));
			const categoryLabels = [...categoryGroup.querySelectorAll('label')];
			assert.deepEqual(categoryLabels.map((label) => label.textContent), Object.values(ProgramCategory).map((category) => t('Program discovery card.' + category)));
			await click(categoryGroup.querySelector('.discovery-filter-toggle'));
			for (const category of ['WEIGHT_LOSS', 'CROSSFIT', 'REHAB']) {
				const label = categoryLabels.find((item) => item.textContent === t('Program discovery card.' + category));
				await click(label.querySelector('input[type="checkbox"]'));
				assert(label.querySelector('input').checked);
				assert(readProgramsInquiry(programDraft).search.categoryList.includes(category));
			}
			pass(locale + ' canonical enum and real Programs filters retain all seven categories; nonfeatured categories remain selectable');
			for (const scenario of [[false, false], [true, false], [true, true]]) {
				[mobile, reducedMotion] = scenario;
				await render(React.createElement(ProgramsHeader));
				assert(!form());
				assert.equal(trigger().getAttribute('aria-expanded'), 'false');
				await act(async () => { trigger().focus(); });
				await click(trigger());
				assert.equal(trigger().getAttribute('aria-expanded'), 'true');
				assert.equal(input().placeholder, t('Program discovery.Search placeholder'));
				assert.equal(form().querySelector('label').textContent, t('Search'));
				assert.equal(input().maxLength, 100);
				assert.equal(document.activeElement, input());
				assert.equal(form().querySelectorAll('[aria-haspopup="listbox"]').length, 2);
				assert.equal(form().querySelectorAll('.MuiFormControl-root').length, 3);
				assert(!form().textContent.includes(t('Home hero.Format')));
				const visibleClose = [...document.querySelectorAll(`button[aria-label="${t('Program discovery.Close filters')}"]`)].filter((button) => !button.closest('[aria-hidden="true"]'));
				assert.equal(visibleClose.length, 1);
				if (mobile) {
					assert.equal(document.querySelector('.global-program-search-space').style.height, '0px');
					assert(document.querySelector('[role="dialog"][aria-modal="true"]'));
					assert(document.querySelector('#root').getAttribute('aria-hidden') === 'true');
					await act(async () => { document.getElementById('outside').focus(); });
					assert(document.querySelector('[role="dialog"]').contains(document.activeElement), 'MUI contains mobile focus');
				} else {
					assert(document.querySelector('.global-program-search-layer'));
					assert.equal(document.querySelector('.global-program-search-space').style.height, measuredLayerHeight + 'px');
					assert(!document.querySelector('.MuiBackdrop-root, [aria-modal="true"]'));
				}
				pass(locale + (mobile ? ' mobile' : ' desktop') + ' closed/open state, focus, exactly three fields and one visible close');
				await select(0, 'SEOUL');
				await select(0, 'BUSAN');
				await select(1, 'YOGA');
				await act(async () => { Simulate.change(input(), { target: { value: '  yoga.*  ' } }); });
				await act(async () => { Simulate.submit(form()); });
				await settle();
				const [destination] = pushes.at(-1);
				assert.equal(destination.pathname, '/program');
				assert.deepEqual(JSON.parse(destination.query.input), {
					page: 1, limit: 9, sort: 'createdAt', direction: 'DESC',
					search: { categoryList: ['YOGA'], locationList: ['SEOUL', 'BUSAN'], text: 'yoga.*' },
				});
				assert(!form());
				pass(locale + (mobile ? ' mobile' : ' desktop') + ' real dropdowns preserve multi-select and submit normalized supported Programs URL');
				await click(trigger());
				await select(0, '');
				await select(1, '');
				assert(form().textContent.includes(t('Home hero.Any')));
				await escape(input());
				assert(!form());
				assert.equal(document.activeElement, trigger());
				await click(trigger());
				await click(mobile ? document.querySelector('.global-search-sheet-heading button') : trigger());
				assert(!form());
				pass(locale + (mobile ? ' mobile' : ' desktop') + ' Any reset, Escape and visible close restore trigger focus');
				await render(null);
			}
		}
		mobile = false;
		router.locale = 'en';
		await render(React.createElement('header', null, React.createElement(Search)));
		await click(trigger());
		await click(document.getElementById('outside'));
		assert(!form());
		pass('desktop outside click closes without an overlay');
		await click(trigger());
		const locationSelect = form().querySelector('[aria-haspopup="listbox"]');
		await act(async () => { Simulate.keyDown(locationSelect, { key: 'ArrowDown' }); });
		const keyboardListbox = [...document.querySelectorAll('[role="listbox"]')].at(-1);
		assert(keyboardListbox);
		await escape(keyboardListbox);
		assert(form(), 'first Escape dismisses only the dropdown');
		assert.equal(locationSelect.getAttribute('aria-expanded'), 'false');
		await escape(input());
		assert(!form());
		pass('selector opens from the keyboard; Escape closes the selector before the search layer');
		await render(React.createElement(ProgramsHeader));
		await click(trigger());
		const reservedSpace = document.querySelector('.global-program-search-space');
		assert.equal(document.querySelector('header').nextElementSibling, reservedSpace);
		assert.equal(reservedSpace.style.height, '104px');
		measuredLayerHeight = 128;
		await act(async () => { for (const { callback } of resizeObservers.values()) callback(); });
		assert.equal(reservedSpace.style.height, '128px');
		await escape(input());
		assert.equal(reservedSpace.style.height, '0px');
		assert.equal(resizeObservers.size, 0);
		await click(trigger());
		mobile = true;
		await render(React.createElement(ProgramsHeader));
		assert.equal(reservedSpace.style.height, '0px');
		assert(document.querySelector('[role="dialog"]'));
		await escape(input());
		mobile = false;
		measuredLayerHeight = 104;
		pass('desktop flow reserves the measured layer height, tracks resizing, and clears on close/mobile transition');
		router.pathname = '/program';
		router.query.input = JSON.stringify({ page: 4, search: { text: 'restore', locationList: ['ONLINE'], categoryList: ['REHAB'], typeList: ['ONLINE'], pricesRange: { start: 1, end: 50 } } });
		await click(trigger());
		assert.equal(input().value, 'restore');
		assert(form().textContent.includes(i18n.getFixedT('en')('ONLINE')));
		await act(async () => { Simulate.submit(form()); });
		assert.deepEqual(JSON.parse(pushes.at(-1)[0].query.input).search, { categoryList: ['REHAB'], locationList: ['ONLINE'], text: 'restore' });
		pass('Programs URL hydration retains discovery values and excludes advanced filters');
		await click(trigger());
		await act(async () => { events.get('routeChangeComplete')?.(); });
		assert(!form());
		router.query.input = JSON.stringify({ search: { text: 'back', locationList: ['DAEGU'] } });
		await click(trigger());
		assert.equal(input().value, 'back');
		await escape(input());
		pass('route completion closes search and reopening reads current URL after history navigation');
		for (user of [{ _id: '' }, { _id: 'user', memberType: 'USER' }, { _id: 'trainer', memberType: 'TRAINER' }]) {
			await render(React.createElement(ProgramsHeader));
			const header = document.querySelector('header');
			for (const href of ['/', '/program', '/trainer', '/community?articleCategory=FREE', '/help']) assert(header.querySelector(`a[href="${href}"]`));
			assert.equal(Boolean(header.querySelector('a[href="/mypage"]')), Boolean(user._id));
			assert.equal(Boolean(header.querySelector('#programs-account-button')), Boolean(user._id));
			assert.equal(Boolean(header.querySelector('a[href="/account/join"]')), !user._id);
			if (user._id) {
				await click(document.querySelector('#programs-account-button'));
				assert(document.querySelector('[role="menuitem"][href="/mypage"]'));
				assert([...document.querySelectorAll('[role="menuitem"]')].some((item) => item.textContent === i18n.getFixedT('en')('Program navigation.Logout')));
				await escape(document.querySelector('[role="menu"]'));
			}
			await click(document.querySelector('#programs-language-button'));
			await click(document.querySelector('[role="menuitem"][id="ru"]'));
			assert.deepEqual(pushes.at(-1), [router.asPath, router.asPath, { locale: 'ru' }]);
			assert.equal(localStorage.getItem('locale'), 'ru');
			pass((user._id || 'guest') + ' navigation/auth destinations and actual language switching remain intact');
		}
		const Top = load('libs/components/Top.tsx').default;
		for (mobile of [false, true]) {
			router.pathname = '/trainer';
			await render(React.createElement(Top));
			assert.equal(document.querySelectorAll('.global-program-search-trigger').length, 1);
			for (const href of ['/', '/program', '/trainer', '/community?articleCategory=FREE']) assert(document.querySelector(`a[href="${href}"]`));
			await click(trigger());
			assert(form());
			if (!mobile) assert.equal(document.querySelector('.global-program-search-space').style.height, measuredLayerHeight + 'px');
			await escape(input());
			assert(!form());
			assert(document.querySelector('.programs-desktop-links a[href="/trainer"][aria-current="page"]'));
			assert.equal(document.querySelectorAll('.programs-desktop-links [aria-current="page"]').length, 1);
			pass((mobile ? 'mobile' : 'desktop') + ' Trainers reuses shared navigation, marks only Trainers active and opens shared search');
		}
		const layoutMocks = { ...mocks,
			'next/head': { __esModule: true, default: () => null },
			'../Footer': { __esModule: true, default: ({ variant = 'default' }) => React.createElement('div', { 'data-footer': variant }) },
			'../homepage/HomeHero': { __esModule: true, default: () => null },
		};
		const basicLayout = loadTs('libs/components/layout/LayoutBasic.tsx', layoutMocks).default;
		const fullLayout = loadTs('libs/components/layout/LayoutFull.tsx', layoutMocks).default;
		const homeLayout = loadTs('libs/components/layout/LayoutHome.tsx', layoutMocks).default;
		const content = () => React.createElement('div', { id: 'responsive-route-content' });
		const tabletHeaders = [];
		user = { _id: '', memberType: 'USER' };
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale;
			for (const [route, layout] of [['/program/detail', fullLayout], ['/trainer', basicLayout], ['/', homeLayout], ['/program', basicLayout], ['/gym', basicLayout], ['/gym/detail', basicLayout], ['/trainer/detail', basicLayout], ['/community', basicLayout]]) {
				router.pathname = route;
				router.query = route === '/trainer/detail' ? { trainerId: '6b0dd06e610120d0da2bf81d' } : {};
				const Wrapped = layout(content);
				for (const width of [1440, 768, 390]) {
					mobile = width === 390;
					tablet = width === 768;
					await render(React.createElement(Wrapped));
					const affected = route === '/program/detail' || route === '/trainer';
					assert.equal(Boolean(document.querySelector('.programs-header')), route !== '/program/detail' || width !== 1440);
					assert.equal(Boolean(document.querySelector('.programs-header-scope')), route === '/trainer' ? width !== 390 : affected && width === 768);
					const expectedActive = { '/': '/', '/program': '/program', '/gym': '/gym', '/gym/detail': '/gym', '/trainer': '/trainer', '/trainer/detail': '/trainer', '/community': '/community?articleCategory=FREE' }[route];
					if (expectedActive) {
						const activeLinks = document.querySelectorAll('.programs-desktop-links [aria-current="page"]');
						assert.equal(activeLinks.length, 1, locale + ' ' + width + ' ' + route + ' has exactly one active section');
						assert.equal(activeLinks[0].getAttribute('href'), expectedActive);
					}
					assert.equal(document.querySelectorAll('#responsive-route-content').length, 1);
					if (affected && width !== 390) {
						assert.equal(document.querySelector('#pc-wrap').className.includes('program-discovery-layout'), false);
						assert(document.querySelector('[data-footer="default"]'), 'legacy body/footer composition is preserved');
					}
					if (width === 390 && route !== '/' && route !== '/community') assert.deepEqual(
						[...document.querySelectorAll('.programs-bottom-navigation a')].map((link) => link.getAttribute('href')),
						['/', '/program', '/trainer', '/community?articleCategory=FREE', '/mypage'],
					);
					if (!affected || width !== 768) continue;
					assert(document.querySelector('.programs-brand'));
					assert(document.querySelector('.global-program-search-trigger'));
					assert(document.querySelector('#programs-language-button'));
					assert(document.querySelector('.programs-auth-link[href="/account/join"]'));
					const menuButton = document.querySelector('#programs-navigation-button');
					await act(async () => menuButton.focus());
					await click(menuButton);
					const menu = document.querySelector('#programs-navigation-menu [role="menu"]');
					assert(menu.contains(document.activeElement));
					const gymLink = menu.querySelector('a[href="/gym"]');
					assert.equal(gymLink.textContent, resources[locale].gyms.navigation);
					await escape(menu);
					assert(!document.querySelector('#programs-navigation-menu'));
					assert.equal(document.activeElement, menuButton);
					tabletHeaders.push({ html: document.querySelector('.programs-header-scope').outerHTML,
						mui: [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join('\n') });
				}
			}
			pass(locale + ' actual route layouts keep one correct active section at 1440/768/390, including trainer detail queries; Trainers shares the existing header and compact menu focus/dismiss behavior');
		}
		mobile = false;
		tablet = true;
		for (const role of ['USER', 'TRAINER']) {
			user = { _id: 'header-member', memberType: role, memberNick: 'Member' };
			for (const [route, layout] of [['/program/detail', fullLayout], ['/trainer', basicLayout]]) {
				router.pathname = route;
				await render(React.createElement(layout(content)));
				assert(document.querySelector('.programs-header-scope #programs-account-button'));
				assert(!document.querySelector('.programs-auth-link'));
				await click(document.querySelector('#programs-account-button'));
				assert(document.querySelector('[role="menuitem"][href="/mypage"]'));
				await escape(document.querySelector('[role="menu"]'));
			}
			pass(role + ' affected tablet routes retain the existing avatar/account menu and My Page destination');
		}
		const bootstrapHeaders = [];
		{
			const apollo = require('@apollo/client');
			const guest = { _id: '', memberType: '', memberStatus: '' };
			const owner = { _id: 'a'.repeat(24), memberType: 'USER', memberStatus: 'ACTIVE', memberNick: 'Bootstrap QA owner', memberImage: 'uploads/member/bootstrap.png' };
			const store = { userVar: apollo.makeVar(guest), authReadyVar: apollo.makeVar(false), authErrorVar: apollo.makeVar('') };
			const effects = { auth: 0, logout: 0, requests: [] };
			const forbiddenAuth = () => { effects.auth++; throw new Error('The header must not start authentication'); };
			const ReactiveHeader = loadTs('libs/components/program/ProgramsNavigation.tsx', { ...mocks,
				'@apollo/client': apollo,
				'../../../apollo/store': store,
				'../../auth': {
					updateUserInfo: forbiddenAuth, ensureAccessToken: forbiddenAuth, renewExpiredAccessToken: forbiddenAuth,
					logOut: () => { effects.logout++; store.userVar(guest); store.authReadyVar(true); return Promise.resolve(true); },
				},
			}).ProgramsHeader;
			const previousFetch = global.fetch, previousWindowFetch = window.fetch;
			const previousError = console.error, previousWarn = console.warn;
			const warnings = [];
			global.fetch = window.fetch = async (_url, options = {}) => {
				effects.requests.push(String(options.body || ''));
				throw new Error('Header fixtures must not send network requests');
			};
			console.error = (...args) => { warnings.push(args.join(' ')); previousError(...args); };
			console.warn = (...args) => { warnings.push(args.join(' ')); previousWarn(...args); };
			reducedMotion = true;
			try {
				for (const locale of ['en', 'kr', 'ru']) for (const [width, compact, isTablet] of [[1440, false, false], [768, false, true], [390, true, false]]) for (const route of ['/', '/program']) {
					await render(null);
					mobile = compact; tablet = isTablet; router.locale = locale; router.pathname = route; router.query = {}; router.asPath = route;
					await act(async () => { store.userVar(guest); store.authReadyVar(false); store.authErrorVar(''); });
					const beforePushes = pushes.length, beforeLogout = effects.logout;
					await render(React.createElement(React.StrictMode, null, React.createElement(ReactiveHeader)));
					const header = document.querySelector('header');
					const placeholder = header.querySelector('.programs-account-placeholder');
					assert(placeholder);
					assert.equal(placeholder.getAttribute('aria-hidden'), 'true');
					assert(!placeholder.matches('a, button, [href], [tabindex], [role], [aria-haspopup]'));
					assert(!placeholder.querySelector('a, button, input, [href], [tabindex], [role="button"]'));
					assert.equal(placeholder.textContent, '');
					assert(!header.querySelector('.programs-auth-link, #programs-account-button'));
					assert(!document.querySelector('#programs-account-menu'));
					document.getElementById('outside').focus();
					placeholder.focus();
					assert.equal(document.activeElement.id, 'outside');
					await click(placeholder);
					assert(!document.querySelector('#programs-account-menu'));
					assert.equal(effects.logout, beforeLogout);
					const capture = (state) => bootstrapHeaders.push({
						html: header.outerHTML,
						mui: [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join('\n'),
						width, key: locale + ':' + width + ':' + route, state, surface: route === '/' ? 'home' : 'discovery',
					});
					capture('pending');
					const guestFrames = [];
					const observer = new window.MutationObserver(() => { if (header.querySelector('.programs-auth-link')) guestFrames.push(header.innerHTML); });
					observer.observe(header, { childList: true, subtree: true });
					try {
						await act(async () => { store.userVar(owner); });
						assert(header.querySelector('#programs-account-button'));
						assert(!header.querySelector('.programs-account-placeholder, .programs-auth-link'));
						await act(async () => { store.authReadyVar(true); });
						assert.equal(document.querySelector('header'), header, 'restoration must not remount the header');
						assert.equal(guestFrames.length, 0, 'restoration must never insert a guest link');
					} finally { observer.disconnect(); }
					assert(header.querySelector('.MuiAvatar-root img').getAttribute('src').endsWith('/' + owner.memberImage));
					capture('owner');
					await click(header.querySelector('#programs-account-button'));
					assert(document.querySelector('#programs-account-menu a[href="/mypage"]'));
					assert(document.querySelector('#programs-account-menu').textContent.includes(owner.memberNick));
					await escape(document.querySelector('#programs-account-menu [role="menu"]'));
					await act(async () => { store.userVar(guest); store.authReadyVar(false); });
					assert(header.querySelector('.programs-account-placeholder'));
					await act(async () => { store.authReadyVar(true); });
					const assertGuest = () => {
						const link = header.querySelector('.programs-auth-link');
						assert(link); assert.equal(link.getAttribute('href'), '/account/join');
						assert.equal(link.getAttribute('aria-label'), i18n.getFixedT(locale)('Login') + ' / ' + i18n.getFixedT(locale)('Register'));
						assert(!header.querySelector('.programs-account-placeholder, #programs-account-button'));
					};
					assertGuest();
					capture('guest');
					await act(async () => { store.authErrorVar('Could not restore your session. Please retry.'); });
					assertGuest();
					for (const role of ['USER', 'TRAINER', 'ADMIN']) {
						await act(async () => { store.userVar({ ...owner, memberType: role }); store.authReadyVar(false); });
						assert(header.querySelector('#programs-account-button'), role + ' owner takes precedence over readiness');
						assert(!header.querySelector('.programs-account-placeholder, .programs-auth-link'));
					}
					await act(async () => { store.userVar(owner); store.authReadyVar(true); store.authErrorVar(''); });
					await click(header.querySelector('#programs-account-button'));
					const logout = [...document.querySelectorAll('#programs-account-menu [role="menuitem"]')].find((item) => item.textContent === i18n.getFixedT(locale)('Program navigation.Logout'));
					await click(logout);
					assert.equal(effects.logout, beforeLogout + 1);
					assertGuest();
					assert.equal(document.querySelector('header'), header, 'settled logout must not remount the header');
					assert.equal(pushes.length, beforePushes, 'state changes and the placeholder must not navigate');
					assert.equal(effects.auth, 0);
					assert.equal(effects.requests.filter((query) => /refreshSession/i.test(query)).length, 0);
					assert.equal(effects.requests.filter((query) => /getMyMember/i.test(query)).length, 0);
					assert.equal(effects.requests.filter((query) => /\bmutation\b/i.test(query)).length, 0);
					assert.equal(effects.requests.length, 0);
					pass(locale + ' ' + width + ' ' + route + ' real reactive StrictMode header: inert pending, restored image/menu, localized guest, owner precedence, settled logout; zero auth/network/navigation side effects');
				}
				assert.deepEqual(warnings, [], 'bootstrap transitions must not add React/runtime warnings');
			} finally {
				await render(null);
				global.fetch = previousFetch;
				if (previousWindowFetch === undefined) delete window.fetch; else window.fetch = previousWindowFetch;
				console.error = previousError; console.warn = previousWarn;
				reducedMotion = false;
			}
		}
		checkTabletGeometry(tabletHeaders, bootstrapHeaders);
		tablet = false;
		user = { _id: '', memberType: 'USER' };
		router.locale = 'en';
		const stub = (name) => ({ __esModule: true, default: () => React.createElement('section', { 'data-section': name }) });
		const Home = loadTs('pages/index.tsx', { ...mocks,
			'../libs/components/layout/LayoutHome': { __esModule: true, default: (component) => component },
			'../libs/components/homepage/ExploreCategories': stub('categories'),
			'../libs/components/homepage/TrendPrograms': stub('programs'),
			'../libs/components/homepage/TopTrainers': stub('trainers'),
			'../libs/components/homepage/CommunityBoards': stub('community'),
			'../libs/components/homepage/FinalCta': stub('cta'),
		}).default;
		for (mobile of [false, true]) {
			await render(React.createElement(Home));
			assert.deepEqual([...document.querySelectorAll('[data-section]')].map((el) => el.dataset.section), ['categories', 'programs', 'trainers', 'community', 'cta']);
			pass((mobile ? 'mobile' : 'desktop') + ' renders each discovery section exactly once in the approved order');
		}
		assert.equal(Object.values(ProgramLocation).length, 9);
		console.log(checks + ' homepage discovery checks passed.');
	} finally {
		await act(async () => root.unmount());
		dom.window.close();
	}
}
const watchdog = setTimeout(() => { console.error('Homepage discovery tests did not settle'); process.exit(1); }, 120000);
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => clearTimeout(watchdog));
