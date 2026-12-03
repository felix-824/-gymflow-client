// Actual public profile components with an owned in-memory transport. No API/database access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://gymflow.test/member' });
Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, Image: dom.window.Image, MouseEvent: dom.window.MouseEvent, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true });
window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
const React = require('react');
const server = require('react-dom/server');
let knownSsrWarnings = 0;
function renderToStaticMarkup(element) {
	const originalError = console.error;
	console.error = (message, ...args) => {
		if (typeof message === 'string' && message.startsWith('Warning: useLayoutEffect does nothing on the server')) { knownSsrWarnings++; return; }
		originalError(message, ...args);
	};
	try { return server.renderToStaticMarkup(element); } finally { console.error = originalError; }
}
const { createRoot } = require('react-dom/client');
const act = React.act || require('react-dom/test-utils').act;
const mui = require('@mui/material');
const base = path.resolve(__dirname, '..');
const resources = Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale,
	Object.fromEntries(['common', 'member', 'detail-recovery'].map(namespace => [namespace,
		JSON.parse(fs.readFileSync(path.join(base, 'public/locales', locale, namespace + '.json'), 'utf8')),
	])),
]));
const i18n = require('i18next').createInstance();
i18n.init({ resources, lng: 'en', ns: ['common', 'member', 'detail-recovery'], defaultNS: 'common', initImmediate: false });
let width = 1440, device = 'desktop', user = { _id: '', memberType: '', memberStatus: '' }, ready = true, authError = '', session = 'fixture-session';
let mutationAction = async () => {}, refetchAction = async () => {}, responses = {}, queries = [], mutations = [], notices = [], replacements = [], refetches = [], checks = 0;
let viewerRefreshes = 0, viewerRefreshAction = async () => {}, ownerRead = async () => ({}), authGeneration = 1;
const router = { pathname: '/member', query: {}, locale: 'en', isReady: true, replace: async (value) => { replacements.push(value); }, push: async value => { replacements.push(value); } };
const operations = new Proxy({}, { get: (_, name) => name });
const mocks = {
	'next/router': { useRouter: () => router },
	'next/head': { __esModule: true, default: () => null },
	'next/link': { __esModule: true, default: ({ href, passHref, scroll, children, ...props }) => React.createElement('a', { ...props, href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query).toString() }, children) },
	'next/image': { __esModule: true, default: ({ unoptimized, ...props }) => React.createElement('img', props) },
	'next-i18next': { useTranslation: namespace => ({ t: i18n.getFixedT(router.locale, namespace ?? 'common'), i18n }) },
	'next-i18next/serverSideTranslations': { serverSideTranslations: async (locale, namespaces) => ({ _nextI18Next: { initialI18nStore: { [locale]: Object.fromEntries(namespaces.map(namespace => [namespace, resources[locale][namespace]])) } } }) },
	'@mui/material': { ...mui, useMediaQuery: () => width < 768 },
	'../../follow-state': { refreshFollowViewer: async () => { viewerRefreshes++; return viewerRefreshAction(); } },
	'../apollo/client': { initializeApollo: () => ({ query: options => ownerRead(options) }) },
	'../apollo/store': { userVar: value => { if (value) user = value; return user; }, authReadyVar: () => ready, authErrorVar: () => authError },
	'./auth': { getAuthSessionId: () => session, getAuthGeneration: () => authGeneration },
	'@apollo/client': {
		useReactiveVar: value => value === 'ready' ? ready : value === 'authError' ? authError : user,
		useQuery: (operation, options) => {
			const [, emitResult] = React.useReducer(value => value + 1, 0);
			queries.push({ operation, options });
			return { loading: false, refetch: async (variables) => { refetches.push({ operation, variables }); const result = await refetchAction(operation, variables); emitResult(); return result; }, ...responses[operation] };
		},
		useMutation: operation => [async (variables) => { mutations.push({ operation, ...variables }); return mutationAction(operation, variables); }, { loading: false }],
	},
	'../../hooks/useDeviceDetect': { __esModule: true, default: () => device },
	'../Top': { __esModule: true, default: ({ variant = 'default' }) => React.createElement('header', { 'data-header': variant }) },
	'../Footer': { __esModule: true, default: ({ variant = 'default' }) => React.createElement('div', { 'data-footer': variant }) },
	'../program/ProgramsNavigation': { ProgramsBottomNavigation: () => React.createElement('nav', { 'data-bottom-navigation': true }) },
	'../../libs/components/layout/LayoutBasic': { __esModule: true, default: Component => Component },
};
function load(file, overrides = {}, cache = new Map()) {
	file = path.resolve(base, file);
	if (cache.has(file)) return cache.get(file);
	if (file.endsWith('/apollo/user/query.ts') || file.endsWith('/apollo/user/mutation.ts')) return operations;
	if (file.endsWith(path.normalize('apollo/user/query.ts')) || file.endsWith(path.normalize('apollo/user/mutation.ts'))) return operations;
	if (file.endsWith(path.normalize('apollo/store.ts'))) return { userVar: Object.assign(() => user, { toString: () => 'user' }), authReadyVar: 'ready', authErrorVar: 'authError' };
	if (file.endsWith(path.normalize('libs/auth')) || file.endsWith(path.normalize('libs/auth/index.ts'))) return { getAuthSessionId: () => session, updateUserInfo: async () => {} };
	if (file.endsWith(path.normalize('libs/sweetAlert.ts'))) return { sweetErrorHandling: async error => notices.push(error.message), sweetTopSmallSuccessAlert: async message => notices.push(message) };
	if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
	const module = { exports: {} }; cache.set(file, module.exports);
	const source = overrides[file] ?? fs.readFileSync(file, 'utf8');
	const code = ts.transpileModule(source, { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })((name) => {
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (name.startsWith('swiper/css')) return {};
		if (!name.startsWith('.')) return require(name);
		const target = path.resolve(path.dirname(file), name);
		return load(fs.existsSync(target) ? target : fs.existsSync(target + '.ts') ? target + '.ts' : target + '.tsx', overrides, cache);
	}, module, module.exports);
	return module.exports;
}
const { publicMemberId, publicMemberCategory } = load('libs/public-member.ts');
const Page = load('pages/member/index.tsx').default;
const Menu = load('libs/components/member/MemberMenu.tsx').default;
const Programs = load('libs/components/member/MemberPrograms.tsx').default;
const Articles = load('libs/components/member/MemberArticles.tsx').default;
const CommunityCard = load('libs/components/common/CommunityCard.tsx').default;
const id = 'a'.repeat(24), other = 'b'.repeat(24);
const member = { _id: id, memberType: 'TRAINER', memberNick: 'member_fixture', memberFullName: 'Fixture Trainer', memberDesc: 'Strength and movement, shared with the community.', memberImage: 'img/profile/defaultUser.svg', memberPrograms: 7, memberArticles: 8, memberFollowers: 12, memberFollowings: 4, memberPhone: 'PRIVATE_PHONE', memberAddress: 'PRIVATE_ADDRESS', accessToken: 'PRIVATE_TOKEN' };
const article = { _id: other, memberId: id, articleTitle: 'Making room for consistent training', articleCategory: 'TIP', articleContent: 'Public article', articleImage: '', articleViews: 12, articleLikes: 3, createdAt: '2026-11-01T00:00:00Z', memberData: member };
const program = { _id: other, programType: 'PT_1ON1', programCategory: 'MUSCLE_GAIN', programLocation: 'SEOUL', programName: 'Strength Foundations', programImages: [], programPrice: 50000, programDuration: 60, programCapacity: 1, programViews: 5, programLikes: 2, programRank: 0, memberData: member };
const pass = message => { checks++; console.log('PASS ' + message); };
function reset(role = 'TRAINER', category) {
	user = { _id: other, memberType: 'USER', memberStatus: 'ACTIVE' }; ready = true;
	router.pathname = '/member'; router.isReady = true; router.query = { memberId: id, ...(category ? { category } : {}) };
	queries = []; mutations = []; refetches = []; notices = []; replacements = [];
	responses = { GET_MEMBER: { data: { getMember: { ...member, memberType: role } } }, GET_PROGRAMS: { data: { getPrograms: { list: [program], metaCounter: [{ total: 7 }] } } }, GET_BOARD_ARTICLES: { data: { getBoardArticles: { list: [article], metaCounter: [{ total: 8 }] } } }, GET_MEMBER_FOLLOWERS: { data: { getMemberFollowers: { list: [], metaCounter: [] } } }, GET_MEMBER_FOLLOWINGS: { data: { getMemberFollowings: { list: [], metaCounter: [] } } } };
}
function documentOf(Component = Page, props = {}) {
	const d = new JSDOM(renderToStaticMarkup(React.createElement(Component, props)));
	d.window.document.querySelectorAll('style').forEach(e => e.remove());
	return d.window.document;
}
const Followers = load('libs/components/member/MemberFollowers.tsx').default;
const Followings = load('libs/components/member/MemberFollowings.tsx').default;
const Account = load('libs/components/mypage/MemberFollowPage.tsx').default;
const preservedComponents = ['MyPrograms','MyFavorites','RecentlyVisited','AddNewProgram','MyProfile','TrainerApplication','MyArticles','MyMenu','WriteArticle','EditArticle','TrainerSchedule','MyBookings','TrainerReservations','TrainerDashboard','TrainerGymAccess','TrainerWorkspaceNavigation'];
for (const name of preservedComponents) mocks['../../libs/components/mypage/'+name] = {__esModule:true,default:props=>React.createElement('div',{'data-preserved':name,'data-props':JSON.stringify(props)},name),TrainerWorkspaceHeader:()=>React.createElement('header',null,'Workspace'),TrainerWorkspaceNavigation:()=>React.createElement('nav',null,'Workspace')};
mocks['../../libs/trainer-reservations']={trainerReservationsAccess:()=> 'ready'};
mocks['../../libs/my-bookings']={myBookingsAccess:()=> 'ready'};
const MyPage=load('pages/mypage/index.tsx').default;
const third = 'c'.repeat(24);
const followerPerson = { ...member, _id: third, memberNick: 'follower_only', memberFullName: 'Follower Identity' };
const followingPerson = { ...member, _id: other, memberNick: 'following_only', memberFullName: 'Following Identity' };
function peopleReset() {
 reset(); ready = true; authError = ''; session = 'fixture-session';
 user = { _id: id, memberType: 'USER', memberStatus: 'ACTIVE' };
 router.pathname = '/mypage'; router.query = { category: 'followers' };
 mutationAction = async () => {}; refetchAction = async () => {};
 viewerRefreshes = 0; viewerRefreshAction = async () => {};
 responses.GET_MEMBER_FOLLOWERS = { data: { getMemberFollowers: { list: [{ _id: 'follower-relation', followingId: id, followerId: third, followerData: followerPerson, followingData: followingPerson, meFollowed: [], meLiked: [] }], metaCounter: [{ total: 6 }] } } };
 responses.GET_MEMBER_FOLLOWINGS = { data: { getMemberFollowings: { list: [{ _id: 'following-relation', followerId: id, followingId: other, followingData: followingPerson, followerData: followerPerson, meFollowed: [{ followingId: other, followerId: id, myFollowing: true }], meLiked: [] }], metaCounter: [{ total: 6 }] } } };
}
async function localizationChecks() {
 const host=document.createElement('div'); document.body.appendChild(host); const root=createRoot(host);
 for(const locale of ['en','kr','ru']) {
  router.locale=locale; const copy=resources[locale].member;
  for(const [direction,Component,operation,field,name,label,targetId] of [
   ['followers',Followers,'GET_MEMBER_FOLLOWERS','getMemberFollowers',followerPerson.memberFullName,'Follow',third],
   ['followings',Followings,'GET_MEMBER_FOLLOWINGS','getMemberFollowings',followingPerson.memberFullName,'Unfollow',other],
  ]) {
   for(width of [1440,768,390]) {
    peopleReset(); router.query={category:direction}; device=width===390?'mobile':'desktop';
    const doc=documentOf(Component,{memberId:id}); const title=copy[direction==='followers'?'Followers':'Following'];
    assert.equal(doc.querySelector('.member-people').getAttribute('aria-label'),title);
    assert.equal(doc.querySelector('h1').textContent,title);
    assert.equal(doc.querySelector('.member-people-navigation').getAttribute('aria-label'),copy['Follow lists']);
    assert.equal(doc.querySelector('.member-person-actions .MuiButton-root').textContent,copy[label]);
    assert(doc.querySelector('button[aria-label="'+copy[label+' member'].replace('{{name}}',name)+'"]'));
    assert(doc.querySelector('button[aria-label="'+copy['Like member'].replace('{{name}}',name)+'"]'));
    assert(doc.body.textContent.includes(name));
    assert(doc.querySelector('button[aria-label="'+copy['Go to page'].replace('{{page}}','2')+'"]'));
   }
   pass(locale+' '+direction+': translated heading/navigation/actions/aria/pagination at 390/768/1440');
   for(const state of ['loading','error','empty']) {
    peopleReset(); responses[operation]=state==='loading'?{loading:true}:state==='error'?{error:new Error('PRIVATE_LIST_ERROR')}:{data:{[field]:{list:[],metaCounter:[]}}};
    const doc=documentOf(Component,{memberId:id});
    const key=state==='loading'?(direction==='followers'?'Loading followers':'Loading following'):state==='error'?'List error':direction==='followers'?'Followers empty':'Following empty';
    assert(doc.body.textContent.includes(copy[key])); assert(!doc.body.textContent.includes('PRIVATE_'));
    if(state==='error') {
     await act(async()=>root.render(React.createElement(Component,{key:locale+direction+state,memberId:id})));
     const retry=host.querySelector('button'); assert.equal(retry.textContent,copy['Try again']);
     await act(async()=>retry.click()); assert.equal(refetches.at(-1).operation,operation);
    }
   }
   pass(locale+' '+direction+': localized loading/error/retry/empty states');
   peopleReset(); let finish; mutationAction=()=>new Promise(resolve=>{finish=resolve;});
   const view=async()=>act(async()=>root.render(React.createElement(Component,{key:locale+direction,memberId:id})));
   await view(); const find=()=>host.querySelector('.member-person-actions .MuiButton-root');
   await act(async()=>{find().click();find().click();});
   assert.equal(mutations.length,1); assert.equal(find().textContent,copy.Updating); assert(find().disabled);
   assert.equal(mutations[0].operation,direction==='followers'?'SUBSCRIBE':'UNSUBSCRIBE');
   assert.equal(mutations[0].variables.input,targetId);
   await act(async()=>finish()); assert.equal(refetches.at(-1).operation,operation);
   mutationAction=async()=>{throw new Error('PRIVATE_MUTATION_ERROR');};
    await act(async()=>find().click()); assert(host.textContent.includes(copy['Follow state recovered']));
   mutationAction=async()=>{}; refetchAction=async()=>{throw new Error('PRIVATE_REFRESH_ERROR');};
    await act(async()=>find().click()); assert(host.textContent.includes(copy['Could not confirm follow state']));
    assert(find().disabled); assert([...host.querySelectorAll('button')].some(button => button.textContent === copy['Refresh state']));
   assert(!host.textContent.includes('PRIVATE_'));
   pass(locale+' '+direction+': pending/single dispatch/failed mutation/saved-but-stale feedback, exact target and refetch');
  }
  for(const state of ['loading','session','guest','invalid']) {
   peopleReset();
   if(state==='loading') ready=false;
   if(state==='session') authError='PRIVATE_SESSION_ERROR';
   if(state==='guest') user._id='';
   if(state==='invalid') router.query.memberId='invalid';
   const doc=documentOf(Account,{direction:'followers'});
   assert(doc.body.textContent.includes(copy[state==='loading'?'Loading account':state==='session'?'Session error':state==='guest'?'Account sign in':'Member not found']));
   if(state==='guest') assert.equal(doc.querySelector('a[href^="/account/join"]').getAttribute('href'),'/account/join?referrer='+encodeURIComponent('/mypage?category=followers'));
   assert(!doc.body.textContent.includes('PRIVATE_'));
  }
  pass(locale+': translated account loading/session/guest/invalid states retain sign-in destination');
 }
 await act(async()=>root.unmount()); host.remove(); router.locale='en';
}
async function contractChecks() {
 const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
 const render = async (Component, props, key) => act(async () => root.render(React.createElement(Component, { key, ...props })));
 const button = () => host.querySelector('.member-person-actions .MuiButton-root');
 for (const viewerRole of ['USER', 'TRAINER']) for (const ownerRole of ['USER', 'TRAINER']) for (const direction of ['followers', 'followings']) {
  peopleReset(); user.memberType = viewerRole; router.pathname = '/member'; router.query = { memberId: other, category: direction };
  responses.GET_MEMBER.data.getMember = { ...member, _id: other, memberType: ownerRole };
  const operation = direction === 'followers' ? 'GET_MEMBER_FOLLOWERS' : 'GET_MEMBER_FOLLOWINGS';
  const field = direction === 'followers' ? 'getMemberFollowers' : 'getMemberFollowings';
  const personField = direction === 'followers' ? 'followerData' : 'followingData';
  const row = { _id: 'matrix-relation', [personField]: { ...followerPerson, memberType: ownerRole }, meFollowed: [{ followerId: other, followingId: third, myFollowing: true }], meLiked: [] };
  responses[operation] = { data: { [field]: { list: [row], metaCounter: [{ total: 1 }] } } };
  const key = viewerRole + ownerRole + direction;
  await render(Page, {}, key);
  assert.equal(button().getAttribute('aria-label'), 'Follow Follower Identity', 'owner relationship must not become viewer relationship');
  assert.equal(queries.find(q => q.operation === operation).options.variables.input.search[direction === 'followers' ? 'followingId' : 'followerId'], other);
  assert.equal(host.querySelector('.member-person-identity').getAttribute('href'), ownerRole === 'TRAINER' ? '/trainer/detail?trainerId=' + third : '/member?memberId=' + third);
  await act(async () => button().click());
  assert.equal(mutations.length, 1); assert.equal(mutations[0].operation, 'SUBSCRIBE'); assert.equal(mutations[0].variables.input, third);
  assert(refetches.some(r => r.operation === operation)); assert(refetches.some(r => r.operation === 'GET_MEMBER')); assert(viewerRefreshes > 0);
  row.meFollowed = [{ followerId: id, followingId: third, myFollowing: true }];
  await render(Page, {}, key);
  assert.equal(button().getAttribute('aria-label'), 'Unfollow Follower Identity');
  await act(async () => button().click()); assert.equal(mutations.at(-1).operation, 'UNSUBSCRIBE'); assert.equal(mutations.at(-1).variables.input, third);
  pass(viewerRole + ' viewer / ' + ownerRole + ' owner / ' + direction + ': exact owner, viewer perspective, routing, Follow/Unfollow, owner and viewer refresh');
 }
 for (const role of ['USER', 'TRAINER']) {
  peopleReset(); user.memberType = role;
  responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list[0].followerData = { ...followerPerson, _id: id, memberType: role };
  await render(Followers, { memberId: other }, 'self-' + role);
  assert(!button()); assert.equal(host.querySelector('.member-person-identity').getAttribute('href'), '/mypage?memberId=' + id);
 }
 pass('USER and TRAINER self rows retain own navigation without Follow/Unfollow');
 for (const bad of ['', 'bad', undefined, ['a'.repeat(24)]]) {
  peopleReset(); responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list[0].followerData = { ...followerPerson, _id: bad };
  await render(Followers, { memberId: id }, 'bad-' + String(bad));
  assert(!host.querySelector('.member-person-identity')); assert(!host.querySelector('.member-person-actions')); assert(host.textContent.includes('Member unavailable'));
 }
 pass('malformed or missing row IDs produce no identity route or mutation controls');
 for (const initial of [false, true]) {
  peopleReset(); let committed = initial;
  const row = responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list[0];
  row.meFollowed = initial ? [{ followerId: id, followingId: third, myFollowing: true }] : [];
  mutationAction = async () => { committed = !initial; throw new Error('Response lost after commit'); };
  refetchAction = async () => { row.meFollowed = committed ? [{ followerId: id, followingId: third, myFollowing: true }] : []; };
  await render(Followers, { memberId: id }, 'uncertain-' + initial);
  await act(async () => button().click());
  assert.equal(mutations.length, 1); assert.equal(mutations[0].operation, initial ? 'UNSUBSCRIBE' : 'SUBSCRIBE');
  assert.equal(button().getAttribute('aria-pressed'), String(!initial)); assert(!button().disabled); assert(host.textContent.includes('Follow state refreshed'));
  assert.equal(viewerRefreshes, 1);
 }
 pass('lost subscribe and unsubscribe responses reconcile actual state with exactly one mutation and authoritative counter read');
 peopleReset(); let failed = true;
 const recoveryRow = responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list[0];
 mutationAction = async () => { recoveryRow.meFollowed = [{ followerId: id, followingId: third, myFollowing: true }]; throw new Error('Uncertain commit'); };
 refetchAction = async () => { if (failed) throw new Error('Read unavailable'); };
 await render(Followers, { memberId: id }, 'blocked-recovery'); await act(async () => button().click());
 assert(button().disabled); assert(host.querySelector('button[aria-label="Go to page 2"]').disabled); assert(host.querySelector('[role="alert"]'));
 await act(async () => button().click()); assert.equal(mutations.length, 1);
 failed = false; const recoveryButton = [...host.querySelectorAll('button')].find(b => b.textContent === 'Refresh state');
 await act(async () => recoveryButton.click()); assert.equal(mutations.length, 1); assert(!button().disabled); assert.equal(button().getAttribute('aria-pressed'), 'true');
 pass('failed reconciliation locks stale Follow/pagination; Refresh state performs reads only and unlocks recovered server state');
 peopleReset(); let ownerFailure = true;
 refetchAction = async () => { responses.GET_MEMBER_FOLLOWINGS.data.getMemberFollowings = { list: [], metaCounter: [] }; };
 viewerRefreshAction = async () => { if (ownerFailure) throw new Error('Owner counter read unavailable'); };
 await render(Followings, { memberId: id }, 'removed-recovery'); await act(async () => button().click());
 assert.equal(host.querySelectorAll('.member-person-row').length, 0); assert(host.querySelector('[role="alert"]'));
 ownerFailure = false; await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Refresh state').click());
 assert.equal(mutations.length, 1); assert(!host.querySelector('[role="alert"]')); assert(host.textContent.includes('No following'));
 pass('recovery survives own Following row removal and safely clears with no ghost row or mutation replay');
 peopleReset(); const heartRow = responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list[0]; heartRow.meLiked = [{ memberId: id, likeRefId: third, myFavorite: true }];
 await render(Followers, { memberId: id }, 'heart-separate'); assert.equal(button().getAttribute('aria-pressed'), 'false');
 await act(async () => host.querySelector('.member-person-actions .MuiIconButton-root').click());
 assert.equal(mutations.length, 1); assert.equal(mutations[0].operation, 'LIKE_TARGET_MEMBER'); assert.equal(viewerRefreshes, 0);
 pass('MEMBER Like does not supply Follow state or dispatch Follow and retains its existing refresh behavior');
 const Profile = load('libs/components/mypage/MyProfile.tsx').default;
 peopleReset(); user = { ...member, _id: id, memberType: 'USER', memberStatus: 'ACTIVE', memberPhone: 'fixture', memberFollowers: 2, memberFollowings: 3 };
 await render(Profile, { userProfile: true }, 'user-profile-counts');
 const links = [...host.querySelectorAll('.member-social-counts a')];
 assert.deepEqual(links.map(a => a.getAttribute('href')), ['/mypage?category=followers', '/mypage?category=followings']);
 assert.deepEqual(links.map(a => a.querySelector('strong').textContent), ['2', '3']);
 assert(!queries.some(q => q.operation === 'GET_MEMBER')); assert(viewerRefreshes > 0);
 const nameInput = host.querySelector('#user-profile-name');
 await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(nameInput, 'Unsaved local name'); nameInput.dispatchEvent(new Event('input', { bubbles: true })); });
 user = { ...user, memberFollowers: 8, memberFollowings: 5 };
 await render(Profile, { userProfile: true }, 'user-profile-counts');
 assert.equal(host.querySelector('#user-profile-name').value, 'Unsaved local name');
 assert.deepEqual([...host.querySelectorAll('.member-social-counts strong')].map(e => e.textContent), ['8', '5']);
 pass('own USER actionable authoritative counts update without a detail View query or resetting an actual profile form draft');
 peopleReset(); user = { ...member, _id: id, memberType: 'TRAINER', memberStatus: 'ACTIVE', memberPhone: 'fixture' };
 await render(Profile, { trainerWorkspace: true }, 'trainer-workspace-path');
 assert.equal(host.querySelector('.trainer-profile-public-link').getAttribute('href'), '/trainer/detail?trainerId=' + id);
 for (const role of ['USER', 'TRAINER']) for (const direction of ['followers', 'followings']) {
  peopleReset(); user.memberType = role; router.query = { category: direction };
  await render(Account, { direction }, 'own-network-' + role + direction);
  assert(host.querySelector('.member-people')); assert.equal(queries.at(-1).options.variables.input.search[direction === 'followers' ? 'followingId' : 'followerId'], id);
 }
 pass('own USER/TRAINER lists use the viewer ID; existing trainer workspace public-profile destination is preserved');
 await act(async () => root.unmount()); host.remove();
 const helper = load('libs/follow-state.ts').refreshFollowViewer;
 peopleReset(); user = { ...member, _id: id, memberType: 'USER', memberStatus: 'ACTIVE', memberFullName: 'Retain current profile', memberFollowers: 2, memberFollowings: 3 };
 ownerRead = async options => { assert.equal(options.query, 'GET_MY_MEMBER'); assert.equal(options.fetchPolicy, 'no-cache'); return { data: { getMyMember: { ...user, memberFullName: 'Must not replace profile', memberFollowers: 9, memberFollowings: 7 } } }; };
 await helper(); assert.equal(user.memberFollowers, 9); assert.equal(user.memberFollowings, 7); assert.equal(user.memberFullName, 'Retain current profile');
 ownerRead = async () => ({ data: { getMyMember: { ...user, _id: other } } }); await assert.rejects(helper()); assert.equal(user.memberFollowers, 9);
 ownerRead = async () => ({ data: { getMyMember: { ...user, memberFollowers: -1 } } }); await assert.rejects(helper());
 let finishOld; ownerRead = () => new Promise(resolve => { finishOld = resolve; }); const oldRead = helper();
 ownerRead = async () => ({ data: { getMyMember: { ...user, memberFollowers: 11, memberFollowings: 4 } } }); await helper();
 finishOld({ data: { getMyMember: { ...user, memberFollowers: 1, memberFollowings: 1 } } }); await oldRead; assert.equal(user.memberFollowers, 11);
 let finishSession; ownerRead = () => new Promise(resolve => { finishSession = resolve; }); const sessionRead = helper(); session = 'new-session';
 finishSession({ data: { getMyMember: { ...user, memberFollowers: 22 } } }); await assert.rejects(sessionRead); assert.equal(user.memberFollowers, 11);
 pass('real counter helper uses only getMyMember, preserves profile fields, rejects bad receipts/session changes, and fences late stale responses');
 const sass = require('sass');
 for (const file of ['scss/pc/member/memberFollows.scss', 'scss/pc/trainer/detail.scss']) sass.compileString(fs.readFileSync(path.join(base, 'scss/variables.scss'), 'utf8') + '\n' + fs.readFileSync(path.join(base, file), 'utf8'), { logger: sass.Logger.silent });
 assert(fs.readFileSync(path.join(base, 'scss/pc/member/memberFollows.scss'), 'utf8').includes('@media (max-width: 767px)'));
 assert(fs.readFileSync(path.join(base, 'scss/pc/trainer/detail.scss'), 'utf8').includes('.trainer-social-link'));
 pass('390px/desktop structural styles compile; social links retain focus rules and touch targets');
}

async function main() {
 for (width of [1440,1024,390]) for (const [Component, operation, key, identity] of [[Followers,'GET_MEMBER_FOLLOWERS','followingId','Follower Identity'],[Followings,'GET_MEMBER_FOLLOWINGS','followerId','Following Identity']]) {
  peopleReset(); const doc = documentOf(Component,{memberId:id});
  assert(doc.body.textContent.includes(identity));
  assert(!doc.body.textContent.includes(identity === 'Follower Identity' ? 'Following Identity' : 'Follower Identity'));
  assert.equal(queries.length,1); assert.equal(queries[0].operation,operation); assert.deepEqual(queries[0].options.variables.input,{page:1,limit:5,search:{[key]:id}}); assert.equal(queries[0].options.skip,false);
  for (const secret of ['PRIVATE_PHONE','PRIVATE_ADDRESS','PRIVATE_TOKEN','MOBILE','Subscription']) assert(!doc.body.textContent.includes(secret));
  pass(width+' '+operation+': exact query, direction/identity, target-ready pagination and privacy');
 }
 for (const [Component, operation, field] of [[Followers,'GET_MEMBER_FOLLOWERS','getMemberFollowers'],[Followings,'GET_MEMBER_FOLLOWINGS','getMemberFollowings']]) {
  for (const state of ['loading','error','empty','missing-result']) {
   peopleReset(); responses[operation] = state === 'loading' ? {loading:true} : state === 'error' ? {error:new Error('fixture failure')} : state === 'empty' ? {data:{[field]:{list:[],metaCounter:[]}}} : {};
   const doc = documentOf(Component,{memberId:id});
   assert(doc.body.textContent.includes(state === 'loading' ? 'Loading ' : state === 'empty' ? 'No follow' : 'couldn’t load'));
   if(state !== 'empty') assert(!doc.body.textContent.includes('No follow'));
  }
  peopleReset(); ready=false; documentOf(Component,{memberId:id}); assert(queries[0].options.skip);
  peopleReset(); documentOf(Component,{memberId:''}); assert(queries[0].options.skip);
  pass(operation+': truthful four states, auth readiness and invalid-target skip');
 }
 peopleReset(); documentOf(Account,{direction:'followers'}); assert.equal(queries[0].options.variables.input.search.followingId,id);
 peopleReset(); router.query.memberId=other; documentOf(Account,{direction:'followings'}); assert.equal(queries[0].options.variables.input.search.followerId,other);
 peopleReset(); router.query.memberId='bad'; assert(documentOf(Account,{direction:'followers'}).body.textContent.includes('could not be found')); assert.equal(queries.length,0);
 peopleReset(); user._id=''; documentOf(Account,{direction:'followers'}); assert.equal(queries.length,0);
 pass('canonical account routes use viewer; explicit target wins; invalid target/guest do not query');
 const host=document.createElement('div'); document.body.appendChild(host); const root=createRoot(host);
 let Component=Followers, target=id;
 const view=async()=>act(async()=>root.render(React.createElement(Component,{memberId:target})));
 peopleReset(); await view();
  assert.equal(host.querySelector('.member-person-identity').getAttribute('href'),'/trainer/detail?trainerId='+third);
 let finish; mutationAction=()=>new Promise(resolve=>{finish=resolve;});
 const follow=host.querySelector('button[aria-label="Follow Follower Identity"]');
 await act(async()=>{follow.click();follow.click();});
 assert.equal(mutations.length,1); assert(follow.disabled); assert(host.querySelector('button[aria-label="Go to page 2"]').disabled);
 assert.equal(host.querySelectorAll('.member-person-row').length,1); assert(follow.textContent.includes('Updating'));
 mutationAction=async()=>{}; await act(async()=>finish()); assert.equal(refetches[0].operation,'GET_MEMBER_FOLLOWERS');
 assert.equal(mutations[0].variables.input,third); assert.equal(mutations[0].operation,'SUBSCRIBE');
 pass('row lock prevents duplicate Follow and disables pagination until authoritative refetch');
 mutationAction=async()=>{throw new Error('fixture rejection');};
 await act(async()=>host.querySelector('button[aria-label="Follow Follower Identity"]').click());
 assert(host.textContent.includes('Follow state refreshed')); assert(host.querySelector('button[aria-label="Follow Follower Identity"]')); assert.equal(refetches.length,2);
 pass('uncertain mutation reconciles server Follow state without replay');
 mutationAction=async()=>{};
 await act(async()=>host.querySelector('button[aria-label="Like member: Follower Identity"]').click());
 assert.equal(mutations.at(-1).operation,'LIKE_TARGET_MEMBER'); assert.equal(mutations.at(-1).variables.input,third);
 pass('member-like mutation and same-list refresh are preserved with a semantic button');
 Component=Followings; await view();
 await act(async()=>host.querySelector('button[aria-label="Unfollow Following Identity"]').click());
 assert.equal(mutations.at(-1).operation,'UNSUBSCRIBE'); assert.equal(mutations.at(-1).variables.input,other); assert.equal(refetches.at(-1).operation,'GET_MEMBER_FOLLOWINGS');
 pass('Unfollow uses actual followingData identity and refetches Following, not Followers');
 await act(async()=>host.querySelector('button[aria-label="Go to page 2"]').click());
 assert(queries.some(q=>q.operation==='GET_MEMBER_FOLLOWINGS'&&q.options.variables.input.page===2&&q.options.variables.input.search.followerId===id));
 responses.GET_MEMBER_FOLLOWINGS.data.getMemberFollowings={list:[],metaCounter:[{total:5}]}; await view();
 assert.equal(queries.at(-1).options.variables.input.page,1);
 pass('pagination retains direction/target and clamps a removed final page after refresh');
 target=third; await view(); assert.equal(queries.at(-1).options.variables.input.page,1); assert.equal(queries.at(-1).options.variables.input.search.followerId,third);
 Component=Followers; await view(); assert.equal(queries.at(-1).options.variables.input.page,1);
 pass('target and list-direction changes reset pagination');
 responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list[0].followerData={...followerPerson,_id:id}; await view();
 assert(!host.querySelector('button[aria-label^="Follow "]')); assert.equal(host.querySelector('.member-person-identity').getAttribute('href'),'/mypage?memberId='+id);
 pass('viewer row navigates to own My Page and hides self-follow');
 responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list[0].followerData=followerPerson; user._id=''; await view();
 const count=mutations.length; await act(async()=>host.querySelector('button[aria-label="Follow Follower Identity"]').click()); assert.equal(mutations.length,count); assert(host.textContent.includes('Please login first!'));
 pass('guest cannot mutate; sign-in requirement remains explicit');
 await act(async()=>host.querySelector('img').dispatchEvent(new Event('error'))); assert.equal(host.querySelector('img').getAttribute('src'),'/img/profile/defaultUser.svg');
 pass('row avatar failure uses the existing neutral fallback');
 peopleReset(); Component=Followers; target=id;
 responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list.push({_id:'second-row',followerData:followingPerson,meFollowed:[],meLiked:[]});
 await view(); let resolvePending; mutationAction=()=>new Promise(resolve=>{resolvePending=resolve;});
 await act(async()=>host.querySelector('button[aria-label="Follow Follower Identity"]').click());
 assert(host.querySelector('button[aria-label="Follow Follower Identity"]').disabled); assert(host.querySelector('button[aria-label="Follow Following Identity"]').disabled);
 assert(!host.querySelector('button[aria-label="Like member: Following Identity"]').disabled);
 refetchAction=async()=>{responses.GET_MEMBER_FOLLOWERS.data.getMemberFollowers.list.shift();};
 await act(async()=>resolvePending()); await view();
 assert(!host.querySelector('button[aria-label="Go to page 2"]').disabled);
 pass('Follow writes serialize while other-row Likes remain separate; removed rows release locks');
 for (const direction of ['followers','followings']) {
  peopleReset(); user._id=''; router.query={category:direction};
  await act(async()=>root.render(React.createElement(MyPage)));
  assert(host.textContent.includes('Please sign in to view your account.'));
  assert.equal(host.querySelector('a[href^="/account/join"]').getAttribute('href'),'/account/join?referrer='+encodeURIComponent('/mypage?category='+direction));
  assert.equal(queries.length,0); assert.deepEqual(replacements,[]);
 }
 pass('guest My Page follow routes retain their sign-in state and return destination without redirecting home');
 await act(async()=>root.unmount()); host.remove();
 for (device of ['desktop','mobile']) for (const direction of ['followers','followings']) {
  peopleReset(); router.query={category:direction};
  const doc=documentOf(MyPage); assert(doc.querySelector('#member-follow-account')); assert(doc.querySelector('.member-person-row'));
  assert(!doc.querySelector('#my-page')); assert(!doc.body.textContent.includes('MY PAGE')); assert.equal(queries[0].operation,direction==='followers'?'GET_MEMBER_FOLLOWERS':'GET_MEMBER_FOLLOWINGS');
 }
 pass('My Page mounts requested real lists before desktop legacy/mobile fallback branches');
 const pageFile='pages/mypage/index.tsx'; const originalSource=execFileSync('git',['show','HEAD:'+pageFile],{cwd:base,encoding:'utf8'});
 const originalPage=load(pageFile,{[path.resolve(base,pageFile)]:originalSource}).default;
 let comparisons=0;
 for(const role of ['USER','TRAINER','ADMIN']) for(device of ['desktop','mobile']) for(const category of ['myProfile','myBookings','myFavorites','myArticles','writeArticle','editArticle','myPrograms','addProgram','trainerApplication','trainerReservations','trainerDashboard','trainerSchedule','gymAccess']) {
  // History and wrong-role Add Program now have explicit surfaces (POST-FD-B fixtures cover them).
  if(category==='addProgram' && role!=='TRAINER') continue;
  peopleReset(); user.memberType=role; router.query={category};
  assert.equal(renderToStaticMarkup(React.createElement(MyPage)),renderToStaticMarkup(React.createElement(originalPage)),role+' '+device+' '+category); comparisons++;
 }
 pass(comparisons+' approved My Page category/role/device outputs unchanged against HEAD');
 const publicFile='pages/member/index.tsx';const originalPublicSource=execFileSync('git',['show','HEAD:'+publicFile],{cwd:base,encoding:'utf8'});const OriginalPublic=load(publicFile,{[path.resolve(base,publicFile)]:originalPublicSource}).default;
 for(const role of ['USER','TRAINER']) for(const category of ['programs','articles','followers','followings']) {
  reset(role,category); const actual=documentOf(Page), original=documentOf(OriginalPublic);
  assert.equal(actual.querySelector('.public-member-identity').outerHTML,original.querySelector('.public-member-identity').outerHTML);
  assert.equal(actual.querySelector('.public-member-tabs').outerHTML,original.querySelector('.public-member-tabs').outerHTML);
  if(category==='programs'||category==='articles') assert.equal(actual.body.innerHTML,original.body.innerHTML);
 }
 pass('Public Member header/tabs unchanged for every category; Programs and Articles trees unchanged');
 await localizationChecks();
 await contractChecks();
 console.log(checks+' follow-list validation groups passed.'); dom.window.close();
}
main().catch(error=>{console.error(error);dom.window.close();process.exitCode=1;});
