// Native browser QA for the Home prototype. All GraphQL requests use local fixtures; no backend writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parse } = require('graphql');

const source = '/video/home-hero-6388432-1080p.mp4';
const poster = '/video/home-hero-6388432-poster.webp';
const subtitle = 'Discover exceptional gyms, expert trainers, and programs designed around your goals.';
const baselineMode = process.argv.includes('--before');
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'gymflow-fd1f-browser-'));
const rows = [], checks = [];
const pass = (message) => { checks.push(message); console.log('PASS ' + message); };
function sameLayout(actual, expected, label = 'Hero content and surrounding layout remain unchanged') {
	// The desktop overlay is an intentional FD-1F correction, not part of content geometry.
	const { overlay: actualOverlay, ...actualLayout } = actual;
	const { overlay: expectedOverlay, ...expectedLayout } = expected;
	assert.deepEqual(actualLayout, expectedLayout, label);
	if (actual.width < 960) assert.equal(actualOverlay, expectedOverlay, 'Mobile overlay remains unchanged');
}

async function measure(page) {
	return page.evaluate(() => {
		const rect = (element) => {
			const box = element.getBoundingClientRect();
			return { x: box.x, y: box.y, width: box.width, height: box.height, bottom: box.bottom };
		};
		const hero = document.querySelector('.home-hero');
		return {
			width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
			header: rect(document.querySelector('.programs-header')), hero: rect(hero),
			title: rect(hero.querySelector('h1')), description: rect(hero.querySelector('.home-hero-copy p')),
			copy: hero.querySelector('.home-hero-copy').innerText,
			ctas: [...hero.querySelectorAll('.home-hero-actions a')].map((element) => ({
				...rect(element), text: element.textContent, href: element.getAttribute('href'),
				hit: element.contains(document.elementFromPoint(...(() => { const r = element.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })())),
			})),
			sections: [...document.querySelectorAll('#main section, #footer')].map((element) => ({
				...rect(element), className: element.className, text: element.innerText,
			})),
			overlay: getComputedStyle(hero, '::before').backgroundImage,
		};
	});
}

async function main() {
	console.log('QA artifacts: ' + output);
	const { chromium } = require(process.env.GYMFLOW_QA_PLAYWRIGHT || 'playwright');
	const origin = new URL(process.env.GYMFLOW_QA_URL || 'http://localhost:3000');
	assert(['localhost', '127.0.0.1'].includes(origin.hostname));
	const browser = await chromium.launch({ executablePath: process.env.GYMFLOW_QA_BROWSER, headless: true });
	const baseline = process.env.GYMFLOW_HERO_BASELINE && JSON.parse(fs.readFileSync(process.env.GYMFLOW_HERO_BASELINE, 'utf8'));
	const fontResponses = new Map();
	async function open(width, mode = 'normal') {
		const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 1000 }, reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference', javaScriptEnabled: mode !== 'no-js' });
		// Reuse the exact font responses across fresh contexts; intermittent remote
		// downloads must not turn an unchanged-layout comparison into fallback-font QA.
		for (const pattern of ['https://fonts.googleapis.com/**', 'https://fonts.gstatic.com/**']) {
			await context.route(pattern, async (route) => {
				const url = route.request().url();
				if (!fontResponses.has(url)) fontResponses.set(url, route.fetch().then(async (response) => ({
					status: response.status(), headers: response.headers(), body: await response.body(),
				})));
				await route.fulfill(await fontResponses.get(url));
			});
		}
		await context.addInitScript(({ mode }) => {
			window.heroInitialScenes = [];
			const captureScene = () => {
				const image = document.querySelector('.home-hero-photo img');
				if (image?.complete && image.currentSrc) window.heroInitialScenes.push(image.currentSrc);
				if (window.heroInitialScenes.length < 180) requestAnimationFrame(captureScene);
			};
			requestAnimationFrame(captureScene);
			if (mode === 'save-data' || mode === 'slow') {
				const connection = new EventTarget();
				Object.assign(connection, { saveData: mode === 'save-data', effectiveType: mode === 'slow' ? '2g' : '4g' });
				Object.defineProperty(navigator, 'connection', { configurable: true, value: connection });
			}
			if (mode === 'blocked') HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('QA autoplay denial', 'NotAllowedError'));
		}, { mode });
		const writes = [], mediaRequests = [], errors = [];
		await context.route('**/graphql', async (route) => {
			const request = route.request();
			const headers = { 'access-control-allow-origin': origin.origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*' };
			if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
			const body = request.postDataJSON();
			const operation = parse(body.query).definitions.find((item) => item.kind === 'OperationDefinition');
			if (operation.operation !== 'query') {
				// Session bootstrap is intentionally denied in this fresh guest context.
				writes.push(operation.name?.value);
				assert(/refresh/i.test(operation.name?.value || ''), 'Only expected guest session bootstrap may be denied');
				return route.fulfill({ headers, json: { errors: [{ message: 'Not authenticated', extensions: { code: 'UNAUTHENTICATED' } }] } });
			}
			const name = operation.name?.value;
			const field = { GetPrograms: 'getPrograms', GetTrainers: 'getTrainers', GetBoardArticles: 'getBoardArticles' }[name];
			assert(field, 'Unexpected GraphQL operation: ' + name);
			return route.fulfill({ headers, json: { data: { [field]: { list: [], metaCounter: [{ total: 0 }] } } } });
		});
		await context.route('**/video/**', async (route) => {
			if (new URL(route.request().url()).pathname === poster) return route.continue();
			mediaRequests.push(route.request().url());
			assert(new URL(route.request().url()).pathname === source);
			if (mode === 'missing') return route.fulfill({ status: 404, body: '' });
			if (mode === 'loading') return; // Deliberately hold the response until this isolated context closes.
			return route.continue();
		});
		const page = await context.newPage();
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(origin.href, { waitUntil: 'domcontentloaded' });
		await page.waitForSelector('.home-hero-actions a');
		await page.waitForFunction(() => document.querySelector('.home-hero-photo img')?.complete && document.querySelector('.home-hero-photo img')?.naturalWidth > 0);
		if (mode !== 'no-js') await page.waitForFunction(() => [...document.querySelectorAll('#main [aria-busy]')].every((element) => element.getAttribute('aria-busy') !== 'true'));
		await page.evaluate(() => document.fonts.ready);
		// A full-page capture must include decoded lazy images, including the footer mark.
		await page.evaluate(() => Promise.all([...document.images].map((image) => { image.loading = 'eager'; return image.decode().catch(() => {}); })));
		return { context, page, mediaRequests, errors, writes };
	}
	try {
		for (const width of [1440, 1024, 390]) {
			const { context, page, mediaRequests, errors } = await open(width);
			if (!baselineMode && width >= 960) {
				await page.waitForFunction(() => { const v = document.querySelector('video'); return v?.classList.contains('is-ready') && !v.paused && v.currentTime > 0; });
				const attrs = await page.locator('video').evaluate((v) => ({ muted: v.muted, autoplay: v.autoplay, loop: v.loop, inline: v.playsInline, controls: v.controls, tab: v.tabIndex, hidden: v.getAttribute('aria-hidden'), poster: v.getAttribute('poster'), width: v.videoWidth, height: v.videoHeight, duration: v.duration, pointer: getComputedStyle(v).pointerEvents }));
				assert.deepEqual(attrs, { muted: true, autoplay: true, loop: true, inline: true, controls: false, tab: -1, hidden: 'true', poster, width: 1920, height: 1080, duration: 21.48, pointer: 'none' });
				assert(mediaRequests.length > 0);
				const media = await page.locator('.home-hero-photo').evaluate((element) => {
					const r = element.getBoundingClientRect(), h = element.closest('.home-hero').getBoundingClientRect();
					const image = element.querySelector('img'), video = element.querySelector('video');
					return { fullBleed: r.x === h.x && r.y === h.y && r.width === h.width && r.height === h.height,
						poster: new URL(image.currentSrc).pathname, imageCrop: getComputedStyle(image).objectPosition,
						videoCrop: getComputedStyle(video).objectPosition, transform: getComputedStyle(video).transform };
				});
				assert(media.fullBleed); assert.equal(media.poster, poster); assert.equal(media.imageCrop, media.videoCrop); assert.equal(media.transform, 'none');
				pass(width + ' real local MP4 decodes, autoplays muted/inline, loops, has decorative semantics and cannot intercept pointers');
			} else {
				assert.equal(await page.locator('video').count(), 0);
				assert.equal(mediaRequests.length, 0);
			}
			const row = await measure(page);
			assert.equal(await page.locator('#home-hero-title').textContent(), 'Find your stronger self.');
			assert.equal(await page.locator('.home-hero-copy p').textContent(), subtitle);
			assert.deepEqual(await page.locator('.home-hero-actions a').allTextContents(), ['Explore Programs', 'Find Trainers']);
			assert.equal(await page.locator('.home-hero button, .home-hero [role="button"], .home-hero [title]').count(), 0);
			assert(row.scrollWidth <= width && row.ctas.every((a) => a.hit && a.height >= 44));
			assert.deepEqual(row.ctas.map((a) => a.href), ['/program', '/trainer']);
			assert(row.sections[0].y >= row.hero.bottom - 1);
			if (baseline) {
				const previous = baseline.rows.find((item) => item.width === width);
				const expected = { ...previous, copy: previous.copy.replace('Discover personal training, group classes and online programs that fit your goals.', subtitle) };
				sameLayout(row, expected, 'Only the requested subtitle changes; Hero/navbar/CTA/section geometry stays unchanged at ' + width);
				assert.equal(row.overlay, previous.overlay, 'Approved overlay stays unchanged');
			}
			rows.push(row);
			await page.screenshot({ path: path.join(output, 'home-' + width + '.png'), fullPage: true, animations: 'disabled' });
			if (!baselineMode && width === 1440) {
				for (const time of [0, 5, 10, 15, 20]) {
					await page.locator('video').evaluate(async (video, time) => {
						video.pause();
						await new Promise((done) => { video.addEventListener('seeked', done, { once: true }); video.currentTime = time; });
					}, time);
					await page.screenshot({ path: path.join(output, 'desktop-frame-' + time + '.png'), animations: 'disabled' });
				}
				await page.locator('video').evaluate((video) => { video.currentTime = 21; return video.play(); });
				await page.waitForFunction(() => document.querySelector('video').currentTime < 2);
				pass('Native loop wraps at the original duration; captured five points for human review');
				assert.equal(await page.locator('.home-hero button, .home-hero [role="button"], .home-hero [title]').count(), 0);
				pass('Looping background video has no playback buttons, icons, labels or tooltips');
				await page.emulateMedia({ reducedMotion: 'reduce' });
				await page.waitForFunction(() => !document.querySelector('video'));
				sameLayout(await measure(page), row);
				pass('Changing reduced motion during playback removes video without moving content');
			}
			if (!baselineMode) {
				// Compare static states exactly. A playing video changes Chromium's text
				// compositing/antialiasing outside the hero even with identical layout.
				await page.emulateMedia({ reducedMotion: 'reduce' });
				await page.waitForFunction(() => !document.querySelector('video'));
				await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
				sameLayout(await measure(page), row);
				await page.screenshot({ path: path.join(output, 'poster-home-' + width + '.png'), fullPage: true, animations: 'disabled' });
			}
			assert.deepEqual(errors, []);
			await context.close();
		}
		if (!baselineMode) {
			for (const mode of ['reduce', 'save-data', 'slow', 'missing', 'blocked', 'loading']) {
				const { context, page, mediaRequests, errors } = await open(1440, mode);
				if (['reduce', 'save-data', 'slow'].includes(mode)) {
					assert.equal(await page.locator('video').count(), 0);
					assert.equal(mediaRequests.length, 0);
					assert((await page.locator('.home-hero-photo img').evaluate((image) => image.currentSrc)).includes('strength-barbell'));
				} else if (mode === 'loading') {
					assert.equal(await page.locator('video.is-ready').count(), 0);
				} else await page.waitForFunction(() => !document.querySelector('video'));
				assert.equal(await page.locator('.home-hero-photo img').getAttribute('alt'), '');
				sameLayout(await measure(page), rows[0]);
				if (['missing', 'blocked', 'loading'].includes(mode)) assert.equal(await page.locator('.home-hero-photo img').evaluate((image) => new URL(image.currentSrc).pathname), poster);
				await page.screenshot({ path: path.join(output, 'fallback-' + mode + '.png'), animations: 'disabled' });
				assert.deepEqual(errors, []);
				pass(mode + ' retains its intended poster, content, CTA hit targets and geometry');
				if (mode === 'loading') {
					const cdp = await context.newCDPSession(page);
					await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
					for (let index = 0; index < 3; index++) {
						await page.reload({ waitUntil: 'domcontentloaded' });
						await page.waitForFunction(() => document.querySelector('.home-hero-photo img')?.complete && window.heroInitialScenes?.length > 2);
						const scenes = await page.evaluate(() => window.heroInitialScenes);
						assert(scenes.every((url) => new URL(url).pathname === '/video/home-hero-6388432-poster.webp'), 'No old scene may be painted during video-mode refresh');
						assert.equal(await page.locator('video.is-ready').count(), 0);
						await page.screenshot({ path: path.join(output, 'hard-refresh-' + index + '.png'), animations: 'disabled' });
					}
					pass('Three cache-disabled hard refreshes retain the matching opening scene while video response is held');
				}
				await context.close();
			}
			const ssr = await open(1440, 'no-js');
			assert.equal(await ssr.page.locator('.home-hero-photo img').evaluate((image) => new URL(image.currentSrc).pathname), poster);
			assert.equal(await ssr.page.locator('video').count(), 0);
			await ssr.page.screenshot({ path: path.join(output, 'before-hydration.png'), animations: 'disabled' });
			await ssr.context.close();
			pass('JavaScript-disabled desktop selects the video poster before hydration');
			if (baseline) {
				const sharp = require('sharp');
				for (const row of rows) {
					const staticBefore = path.join(path.dirname(process.env.GYMFLOW_HERO_BASELINE), 'poster-home-' + row.width + '.png');
					const before = fs.existsSync(staticBefore) ? staticBefore : path.join(path.dirname(process.env.GYMFLOW_HERO_BASELINE), 'home-' + row.width + '.png');
					const after = path.join(output, 'poster-home-' + row.width + '.png');
					const metadata = await sharp(after).metadata();
					// Hero subtitle pixels intentionally change. Protect the unchanged navbar
					// and every Home section below; exact Hero geometry/copy is checked above.
					const regions = [
						{ left: 0, top: 0, width: row.width, height: Math.floor(row.hero.y) },
						{ left: 0, top: Math.ceil(row.hero.bottom), width: row.width, height: metadata.height - Math.ceil(row.hero.bottom) },
					];
					for (const region of regions) {
						const previous = await sharp(before).extract(region).raw().toBuffer();
						const current = await sharp(after).extract(region).raw().toBuffer();
						assert.equal(current.length, previous.length);
						// Removing a video compositor layer can round static color values by
						// 1-2 levels. Bound every channel; layout/copy comparisons remain exact.
						let maximumDifference = 0;
						for (let i = 0; i < current.length; i++) maximumDifference = Math.max(maximumDifference, Math.abs(current[i] - previous[i]));
						assert(maximumDifference <= 2, 'Static-mode pixel regression at ' + row.width + ': channel delta ' + maximumDifference);
						console.log('Static pixel channel delta at ' + row.width + ': ' + maximumDifference + '/255');
					}
				}
				pass('Navbar and lower Home pixels stay within two color levels at 1440/1024/390; Hero geometry is exact and only its requested subtitle changes');
			}
		}
		fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ rows, checks }, null, 2));
		console.log(JSON.stringify({ baselineMode, output, checks: checks.length }));
	} finally { await browser.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
