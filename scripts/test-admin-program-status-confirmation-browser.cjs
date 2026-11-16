// Real browser/MUI/SweetAlert regression. Every GraphQL request is fulfilled locally.
// Run against an isolated frontend configured with an unreachable API, never a live API.
// GYMFLOW_QA_URL, GYMFLOW_QA_PLAYWRIGHT and GYMFLOW_QA_BROWSER select the local harness.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parse } = require('graphql');
const { adminFixture, programFixtures } = require('./test-admin-programs-responsive.cjs');

const origin = new URL(process.env.GYMFLOW_QA_URL || 'http://127.0.0.1:3313');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname), 'Only an isolated loopback frontend is allowed');
const output = path.resolve(process.env.GYMFLOW_QA_OUTPUT || path.join(os.tmpdir(), 'gymflow-program-confirmation-' + Date.now()));
const repository = path.resolve(__dirname, '..');
assert(path.relative(repository, output).startsWith('..'), 'Evidence must be outside the repository');
const { chromium } = require(process.env.GYMFLOW_QA_PLAYWRIGHT || 'playwright');
const transitions = [['ACTIVE', 'PAUSED'], ['ACTIVE', 'DELETE'], ['PAUSED', 'ACTIVE'], ['PAUSED', 'DELETE']];
const labels = { ACTIVE: 'Active', PAUSED: 'Paused', DELETE: 'Delete' };
const admin = { ...adminFixture, memberNick: 'qa_admin', memberFollowers: 0, memberFollowings: 0, memberComments: 0 };
const token = ['eyJhbGciOiJub25lIn0', Buffer.from(JSON.stringify({
	sub: admin._id, sid: 'b'.repeat(24), purpose: 'access', exp: Math.floor(Date.now() / 1000) + 3600,
})).toString('base64url'), 'fixture'].join('.');
const members = ['USER', 'TRAINER', 'ADMIN'].map((memberType, index) => ({
	...admin, _id: String(index + 100).padStart(24, '0'), memberType,
	memberNick: 'qa_' + memberType.toLowerCase(), memberFullName: 'Role inspection ' + memberType,
}));
const results = [], captures = [], pageErrors = [], transportErrors = [], requests = [], mockMutations = [];
let program, expectedInput = null;
const pass = (name) => { results.push(name); console.log('PASS ' + name); };

async function installTransport(context) {
	await context.addInitScript(() => {
		window.__confirmationStarts = [];
		let previous;
		new MutationObserver(() => {
			const popup = document.querySelector('.swal2-popup');
			if (popup && popup !== previous) {
				window.__confirmationStarts.push({ menuMounted: Boolean(document.querySelector('.MuiMenu-root')) });
				previous = popup;
			}
		}).observe(document, { childList: true, subtree: true });
	});
	await context.route('**/*', async (route) => {
		const request = route.request(), url = new URL(request.url());
		if (url.pathname === '/graphql') {
			const headers = { 'access-control-allow-origin': origin.origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*' };
			if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
			const send = (data) => route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ data }) });
			try {
				const body = request.postDataJSON();
				const operation = parse(body.query).definitions.find(item => item.kind === 'OperationDefinition');
				assert.equal(operation.selectionSet.selections.length, 1);
				const field = operation.selectionSet.selections[0].name.value;
				if (field === 'refreshSession') return send({ refreshSession: { accessToken: token } });
				if (field === 'getMyMember') return send({ getMyMember: admin });
				requests.push({ field, variables: body.variables });
				if (operation.operation === 'mutation') {
					assert.equal(field, 'updateProgramByAdmin', 'Unexpected product mutation blocked');
					assert(expectedInput, 'Mutation outside an explicitly confirmed mock case blocked');
					assert.deepEqual(body.variables, { input: expectedInput });
					mockMutations.push(structuredClone(body.variables.input));
					program = { ...program, programStatus: expectedInput.programStatus, programRevision: program.programRevision + 1 };
					expectedInput = null;
					return send({ updateProgramByAdmin: program });
				}
				if (field === 'getAllProgramsByAdmin') return send({ getAllProgramsByAdmin: { list: [program], metaCounter: [{ total: 1 }] } });
				assert.equal(field, 'getAllMembersByAdmin', 'Unexpected query blocked');
				return send({ getAllMembersByAdmin: { list: members, metaCounter: [{ total: members.length }] } });
			} catch (error) {
				transportErrors.push(error.message);
				return route.fulfill({ status: 400, headers, body: 'Unexpected transport operation blocked' });
			}
		}
		// Only frontend assets/pages may reach a server. Fonts are unnecessary for these checks.
		if (url.origin === origin.origin && request.method() === 'GET') return route.continue();
		return route.abort();
	});
}

const statusTrigger = (page) => page.locator('.program-control[aria-haspopup="menu"]');
const programQueries = () => requests.filter(item => item.field === 'getAllProgramsByAdmin');
async function settleAnimations(locator) {
	await locator.evaluate(async node => {
		await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		await Promise.all(node.getAnimations({ subtree: true })
			.filter(animation => animation.effect.getComputedTiming().iterations !== Infinity)
			.map(animation => animation.finished.catch(() => undefined)));
	});
}
async function loadProgram(page, status) {
	program = { ...structuredClone(programFixtures[0]), programStatus: status, programImages: [], programName: 'Status confirmation QA fixture' };
	await page.goto(origin.origin + '/_admin/programs', { waitUntil: 'domcontentloaded', timeout: 120000 });
	await statusTrigger(page).waitFor();
	assert.equal(await statusTrigger(page).innerText(), labels[status]);
}
async function openConfirmation(page, next) {
	await statusTrigger(page).click();
	await page.getByRole('menuitem', { name: labels[next], exact: true }).click();
	await page.locator('.swal2-popup').waitFor({ state: 'visible' });
	await page.waitForFunction(() => Boolean(document.activeElement?.closest('.swal2-popup')));
	const state = await page.evaluate(() => {
		const cancel = document.querySelector('.swal2-cancel'), box = cancel.getBoundingClientRect();
		const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
		const popup = document.querySelector('.swal2-popup').getBoundingClientRect();
		return {
			starts: window.__confirmationStarts, menuMounted: Boolean(document.querySelector('.MuiMenu-root')),
			cancelHit: hit === cancel || cancel.contains(hit), focusInside: Boolean(document.activeElement?.closest('.swal2-popup')),
			fits: popup.left >= 0 && popup.right <= innerWidth && popup.top >= 0 && popup.bottom <= innerHeight,
			overflow: document.documentElement.scrollWidth > innerWidth,
		};
	});
	assert(state.starts.length > 0);
	assert(state.starts.every(start => !start.menuMounted), 'Menu must be absent at the first dialog DOM insertion');
	assert(!state.menuMounted && state.cancelHit && state.focusInside && state.fits && !state.overflow, JSON.stringify(state));
	for (const key of ['Tab', 'Shift+Tab']) {
		await page.keyboard.press(key);
		assert(await page.evaluate(() => Boolean(document.activeElement?.closest('.swal2-popup'))));
	}
}
async function assertCancelled(page, before) {
	await page.locator('.swal2-container').waitFor({ state: 'detached' });
	await page.waitForFunction(id => document.activeElement?.id === id, 'program-status-' + program._id);
	assert.equal(await page.locator('.MuiMenu-root').count(), 0);
	assert.equal(await statusTrigger(page).getAttribute('aria-expanded'), 'false');
	assert.equal(mockMutations.length, before);
	assert.equal(expectedInput, null);
}
async function checkMemberMenus(page, width) {
	await page.goto(origin.origin + '/_admin/users', { waitUntil: 'domcontentloaded', timeout: 120000 });
	await page.locator('.member-role').first().waitFor();
	const before = mockMutations.length;
	for (const [member, expected] of members.map((item, index) => [item, [['ADMIN'], ['USER', 'ADMIN'], ['USER']][index]])) {
		const button = page.locator('#member-' + member._id + '-memberType');
		await button.click();
		assert.deepEqual(await page.getByRole('menuitem').allTextContents(), expected);
		await page.keyboard.press('Escape');
		await page.getByRole('menu').waitFor({ state: 'detached' });
		await page.waitForFunction(id => document.activeElement?.id === id, await button.getAttribute('id'));
	}
	await page.locator('#admin-member-type').click();
	await page.getByRole('listbox').waitFor();
	assert.deepEqual(await page.getByRole('option').allTextContents(), ['All types', 'USER', 'TRAINER', 'ADMIN']);
	await page.keyboard.press('Escape');
	await page.getByRole('listbox').waitFor({ state: 'detached' });
	const status = page.locator('#member-' + members[0]._id + '-memberStatus');
	await status.click();
	assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['BLOCK', 'DELETE']);
	await page.keyboard.press('Escape');
	await page.getByRole('menu').waitFor({ state: 'detached' });
	await page.waitForFunction(id => document.activeElement?.id === id, await status.getAttribute('id'));
	assert.equal(mockMutations.length, before);
	assert.equal(requests.filter(item => item.field === 'updateMemberByAdmin').length, 0);
	pass(width + ' exact three-role action matrix, TRAINER filter, unchanged status choices, dismissal/focus, zero mutations');
}

async function main() {
	fs.mkdirSync(output, { recursive: true });
	const browser = await chromium.launch({ headless: true, ...(process.env.GYMFLOW_QA_BROWSER ? { executablePath: process.env.GYMFLOW_QA_BROWSER } : {}) });
	try {
		for (const width of [1440, 768, 390]) {
			const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 } });
			try {
				await installTransport(context);
				const page = await context.newPage();
				page.on('pageerror', error => pageErrors.push(error.message));
				for (const [current, next] of transitions) {
					await loadProgram(page, current);
					const before = mockMutations.length;
					await statusTrigger(page).click();
					await page.keyboard.press('Escape');
					await page.getByRole('menu').waitFor({ state: 'detached' });
					assert.equal(await page.locator('.swal2-popup').count(), 0);
					await openConfirmation(page, next);
					await page.locator('.swal2-cancel').click();
					await assertCancelled(page, before);
					pass(width + ' ' + current + ' to ' + next + ': portal removed first, Cancel hit-test/click, focus return, zero mutations');
					await openConfirmation(page, next);
					await page.keyboard.press('Escape');
					await assertCancelled(page, before);
					pass(width + ' ' + current + ' to ' + next + ': Tab/Shift+Tab contained, one Escape closes dialog, zero mutations');
					await openConfirmation(page, next);
					const input = { _id: program._id, programStatus: next, expectedRevision: program.programRevision };
					const queriesBefore = programQueries().length, inquiry = structuredClone(programQueries().at(-1).variables);
					expectedInput = input;
					await page.locator('.swal2-confirm').click();
					await page.waitForFunction(() => !document.querySelector('.swal2-container') && !document.querySelector('.program-feedback'));
					await page.locator(next === 'DELETE' ? '.program-control.is-delete' : '.program-control.is-' + next.toLowerCase()).waitFor();
					assert.equal(mockMutations.length, before + 1);
					assert.deepEqual(mockMutations.at(-1), input);
					assert.equal(programQueries().length, queriesBefore + 1);
					assert.deepEqual(programQueries().at(-1).variables, inquiry);
					assert.equal(await page.locator('.MuiMenu-root').count(), 0);
					pass(width + ' ' + current + ' to ' + next + ': exact confirmed mock payload and one authoritative refetch');
				}
				await checkMemberMenus(page, width);
			} finally { await context.close(); }
		}
		assert.deepEqual(pageErrors, []);
		assert.deepEqual(transportErrors, []);
		assert.equal(mockMutations.length, 12);
		pass('no page errors or unexpected transport; all 12 Program mutations intercepted, zero Member mutations');
		console.log(results.length + ' browser checks passed. Generating minimum Human QA captures after automation PASS.');
		for (const width of [1440, 390]) {
			const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 } });
			try {
				await installTransport(context);
				const page = await context.newPage();
				page.on('pageerror', error => pageErrors.push(error.message));
				await loadProgram(page, 'ACTIVE');
				await openConfirmation(page, 'PAUSED');
				await settleAnimations(page.locator('.swal2-popup'));
				const capture = path.join(output, 'program-confirmation-' + width + '.png');
				await page.screenshot({ path: capture, animations: 'disabled' }); captures.push(capture);
				await page.locator('.swal2-cancel').click();
				await assertCancelled(page, 12);
				if (width === 390) {
					await page.goto(origin.origin + '/_admin/users', { waitUntil: 'domcontentloaded' });
					await page.locator('#member-' + members[2]._id + '-memberType').click();
					assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['USER']);
					await settleAnimations(page.getByRole('menu'));
					await page.waitForFunction(() => getComputedStyle(document.querySelector('.admin-users-menu')).opacity === '1');
					const memberCapture = path.join(output, 'admin-target-role-menu-390.png');
					await page.screenshot({ path: memberCapture, animations: 'disabled' }); captures.push(memberCapture);
					await page.keyboard.press('Escape');
				}
			} finally { await context.close(); }
		}
		assert.deepEqual(pageErrors, []);
		assert.deepEqual(transportErrors, []);
		const report = { checks: results.length, results, viewports: ['1440x900', '768x900', '390x844'], mockProgramMutations: mockMutations,
			memberMutationAttempts: 0, forwardedProductWrites: 0, requests, pageErrors, transportErrors, captures };
		fs.writeFileSync(path.join(output, 'browser-evidence.json'), JSON.stringify(report, null, 2));
		console.log(JSON.stringify({ checks: report.checks, mockProgramMutations: mockMutations.length, forwardedProductWrites: 0, captures }, null, 2));
	} finally { await browser.close(); }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
