// Booking UI checks. Integration writes use only an owned disposable replica set.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const ts = require('typescript');
let checks = 0;
const output = console.log;
const pass = (name) => { checks++; output('PASS ' + name); };
function loadTs(file, mocks = {}, cache = new Map()) {
	file = path.resolve(file);
	if (cache.has(file)) return cache.get(file);
	const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file,
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
	const module = { exports: {} }; cache.set(file, module.exports);
	const localRequire = (name) => {
		if (name.endsWith('.css') || name.endsWith('.scss')) return {};
		if (Object.hasOwn(mocks, name)) return mocks[name];
		if (name.startsWith('.')) {
			const resolved = path.resolve(path.dirname(file), name);
			if (name.endsWith('.json')) return JSON.parse(fs.readFileSync(resolved, 'utf8'));
			return loadTs(fs.existsSync(resolved + '.ts') ? resolved + '.ts' : resolved + '.tsx', mocks, cache);
		}
		return require(name);
	};
	vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(localRequire, module, module.exports);
	return module.exports;
}
const booking = loadTs(path.join(__dirname, '../libs/booking.ts'));
const { ReservationStatus } = loadTs(path.join(__dirname, '../libs/enums/reservation.enum.ts'));
function unit() {
	assert.deepEqual(Object.values(ReservationStatus), ['PENDING','CONFIRMED','CANCELLED','COMPLETED','NO_SHOW']);
	assert.ok(booking.isBookingProgram('PT_1ON1')); assert.ok(booking.isBookingProgram('GROUP_CLASS')); assert.ok(!booking.isBookingProgram('ONLINE'));
	pass('only supported booking types; exact reservation statuses');
	assert.equal(booking.seoulToday(new Date('2026-12-31T15:00:00Z')), '2027-01-01');
	assert.equal(booking.seoulToday(new Date('2026-12-31T14:59:59Z')), '2026-12-31');
	assert.ok(booking.isBookingDate('2028-02-29'));
	for (const date of ['2026-02-29','2026-2-01','2026-04-31','bad']) assert.ok(!booking.isBookingDate(date));
	assert.equal(booking.addBookingDays('2028-02-28', 2), '2028-03-01');
	assert.ok(booking.isBrowsableBookingDate('2026-10-28','2026-10-01'));
	assert.ok(!booking.isBrowsableBookingDate('2026-10-29','2026-10-01'));
	assert.ok(!booking.isBrowsableBookingDate('2026-09-30','2026-10-01'));
	for (const locale of ['en','kr','ru']) assert.ok(booking.formatBookingDate('2026-10-01',locale,{weekday:'long'}));
	pass('Seoul midnight/year/leap boundaries; strict dates; 28-day frontend window; locales');
	const selected = { programId:'abc',reservationDate:'2026-10-01',startTime:'09:00',endTime:'10:00' };
	assert.ok(booking.currentBookingSelection(selected,'abc','2026-10-01',[selected]));
	assert.ok(!booking.currentBookingSelection(selected,'abc','2026-10-02',[selected]));
	assert.ok(!booking.currentBookingSelection(selected,'other','2026-10-01',[selected]));
	assert.ok(!booking.currentBookingSelection(selected,'abc','2026-10-01',[]));
	assert.deepEqual(booking.reservationPayload(selected),{programId:'abc',reservationDate:'2026-10-01',startTime:'09:00'});
	assert.equal(booking.bookingErrorKind({networkError:new Error('lost')}),'unknown');
	assert.equal(booking.bookingErrorKind({graphQLErrors:[{extensions:{originalError:{statusCode:409}}}]}),'conflict');
	assert.equal(booking.bookingErrorKind({graphQLErrors:[{extensions:{code:'FORBIDDEN'}}]}),'rejected');
	pass('stale selections rejected; exact three-field payload; conflict/network classification');
	const en = JSON.parse(fs.readFileSync(path.join(__dirname,'../public/locales/en/common.json'),'utf8'));
	for (const locale of ['kr','ru']) {
		const value = JSON.parse(fs.readFileSync(path.join(__dirname,'../public/locales',locale,'common.json'),'utf8'));
		assert.deepEqual(Object.keys(value.Booking).sort(),Object.keys(en.Booking).sort());
	}
	pass('EN/KR/RU booking keys match and JSON parses');
}
async function integration() {
	const backend = path.resolve(__dirname,'../../gymflow');
	const backendRequire = Module.createRequire(path.join(backend,'package.json'));
	const originalResolve = Module._resolveFilename, originalTs = require.extensions['.ts'];
	Module._resolveFilename = function(name,...args) { return originalResolve.call(this,name.startsWith('apps/')?path.join(backend,name):name,...args); };
	require.extensions['.ts'] = (module,filename) => module._compile(backendRequire('typescript').transpileModule(fs.readFileSync(filename,'utf8'),{
		fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021,esModuleInterop:true,experimentalDecorators:true,emitDecoratorMetadata:true},
	}).outputText,filename);
	backendRequire('reflect-metadata');
	const { fixtureAccessToken } = require(path.join(backend, 'apps/gymflow-api/test/auth-session.fixture.ts'));
	const { Test } = backendRequire('@nestjs/testing');
	const { ValidationPipe } = backendRequire('@nestjs/common');
	const { MongooseModule,getConnectionToken } = backendRequire('@nestjs/mongoose');
	const { GraphQLModule } = backendRequire('@nestjs/graphql');
	const { ApolloDriver } = backendRequire('@nestjs/apollo');
	const { JwtService } = backendRequire('@nestjs/jwt');
	const { MongoMemoryReplSet } = backendRequire('mongodb-memory-server');
	const { ComponentsModule } = require(path.join(backend,'apps/gymflow-api/src/components/components.module.ts'));
	const { collectDocuments } = require('./check-graphql.cjs');
	const operations = Object.fromEntries(collectDocuments().map(d=>[d.name,d.query]));
	const log = console.log, previousDownload = process.env.MONGOMS_RUNTIME_DOWNLOAD;
	let mongo,app,root,client;
	try {
		console.log = () => {}; // Keep backend debug output and test credentials out of reports.
		process.env.MONGOMS_RUNTIME_DOWNLOAD='false';
		mongo = await MongoMemoryReplSet.create({replSet:{count:1,storageEngine:'wiredTiger'},instanceOpts:[{ip:'127.0.0.1'}],binary:{version:'8.2.6',downloadDir:path.join(backend,'.tmp/mongodb-binaries')}});
		const module = await Test.createTestingModule({imports:[MongooseModule.forRoot(mongo.getUri()),ComponentsModule,
			GraphQLModule.forRoot({driver:ApolloDriver,autoSchemaFile:true,context:({req,res})=>({req,res})})]})
			.overrideProvider(JwtService).useValue(new JwtService({secret:'booking-disposable-test',signOptions:{expiresIn:'1h'}})).compile();
		app = module.createNestApplication({logger:false}); app.useGlobalPipes(new ValidationPipe()); await app.listen(0,'127.0.0.1');
		const uri = (await app.getUrl())+'/graphql', db = module.get(getConnectionToken());
		await Promise.all(Object.values(db.models).map(m=>m.init()));
		const members=db.model('Member'),programs=db.model('Program'),schedules=db.model('TrainerSchedule'),reservations=db.model('Reservation');
		const trainer=await members.create({memberNick:'Booking trainer',memberFullName:'Real Fixture Trainer',memberPhone:'test100',memberPassword:'fixture',memberType:'TRAINER'});
		const user=await members.create({memberNick:'Booking user',memberPhone:'test101',memberPassword:'fixture',memberType:'USER'});
		const other=await members.create({memberNick:'Other user',memberPhone:'test102',memberPassword:'fixture',memberType:'USER'});
		const admin=await members.create({memberNick:'Booking admin',memberPhone:'test103',memberPassword:'fixture',memberType:'ADMIN'});
		const sessionTokens = new Map(await Promise.all((await members.find().exec()).map(async (member) => [String(member._id), await fixtureAccessToken(member, app)])));
		const token = (member) => sessionTokens.get(String(member._id));
		const common={memberId:trainer._id,programCategory:'MUSCLE_GAIN',programLocation:'SEOUL',programAddress:'Fixture training room',programPrice:0,programDuration:60,programCapacity:1,programImages:['uploads/program/missing-fixture.jpg'],programDesc:'Real disposable program description'};
		const pt=await programs.create({...common,programName:'Fixture PT session',programType:'PT_1ON1'});
		await programs.collection.updateOne({_id:pt._id},{$set:{programImages:[]}}); // Legacy missing-image presentation case, isolated fixture only.
		const group=await programs.create({...common,programName:'Fixture group session',programType:'GROUP_CLASS',programCapacity:2});
		const online=await programs.create({...common,programName:'Fixture online session',programType:'ONLINE',programLocation:'ONLINE'});
		const { trainerScheduleWeekdays } = require(path.join(backend,'apps/gymflow-api/src/libs/enums/trainer-schedule.enum.ts'));
		for (const day of trainerScheduleWeekdays) await schedules.create({memberId:trainer._id,dayOfWeek:day,startTime:'09:00',endTime:'12:00',isAvailable:true});
		const realFetch=global.fetch;
		async function gql(name,input,member=user) {
			const response=await realFetch(uri,{method:'POST',headers:{'Content-Type':'application/json',...(member?{Authorization:'Bearer '+token(member)}:{})},body:JSON.stringify({query:operations[name],variables:{input}})});
			return response.json();
		}
		const tomorrow=booking.addBookingDays(booking.seoulToday(),1);
		const available=(await gql('GET_PROGRAM_AVAILABILITY',{programId:pt._id.toString(),reservationDate:tomorrow},null)).data.getProgramAvailability;
		assert.equal(available.length,3); assert.deepEqual(Object.keys(available[0]).sort(),['endTime','startTime']);
		assert.equal((await gql('GET_PROGRAM_AVAILABILITY',{programId:group._id.toString(),reservationDate:tomorrow},null)).data.getProgramAvailability.length,3);
		assert.deepEqual((await gql('GET_PROGRAM_AVAILABILITY',{programId:online._id.toString(),reservationDate:tomorrow},null)).data.getProgramAvailability,[]);
		pass('real Nest/replica-set frontend operations: PT, GROUP, ONLINE and minimal slots contract');
		const { JSDOM } = require('jsdom'); const dom=new JSDOM('<div id="test-root"></div>',{url:'http://localhost/program/booking?id='+pt._id});
		global.window=dom.window;global.document=dom.window.document;global.navigator=dom.window.navigator;global.HTMLElement=dom.window.HTMLElement;
		global.Image=dom.window.Image;
		global.requestAnimationFrame=fn=>setTimeout(fn,0);global.cancelAnimationFrame=clearTimeout;
		const React=require('react'),{createRoot}=require('react-dom/client'),{flushSync}=require('react-dom');
		const {ApolloClient,ApolloProvider,InMemoryCache,HttpLink}=require('@apollo/client');
		const store=loadTs(path.join(__dirname,'../apollo/store.ts'));
		const texts=JSON.parse(fs.readFileSync(path.join(__dirname,'../public/locales/en/common.json'),'utf8'));
		const t=(key,values={})=>{let value=key.split('.').reduce((a,k)=>a?.[k],texts)||key;return typeof value==='string'?value.replace(/{{(\w+)}}/g,(_,k)=>values[k]??''):key;};
		let currentToken=token(user),fault='',release,releaseProgram,releaseAvailability,requests=[],responses=[],alerts=[];
		const transport=async(url,options)=>{
			const body=JSON.parse(options.body);requests.push(body);
			if(fault==='availability'&&body.operationName==='GetProgramAvailability'){fault='';throw new Error('Test availability transport interruption');}
			const response=await realFetch(url,{...options,headers:{...options.headers,Authorization:'Bearer '+currentToken}});
			if(['GetProgram','LikeTargetProgram'].includes(body.operationName)) {
				const result=await response.clone().json();
				responses.push({operation:body.operationName,status:response.status,likes:result.data?.getProgram?.programLikes,meLiked:result.data?.getProgram?.meLiked,errors:result.errors?.map(e=>e.message)});
			}
			if(body.operationName==='GetProgram'&&fault==='program-hold') await new Promise(r=>{releaseProgram=r;});
			if(body.operationName==='GetProgramAvailability'&&body.variables.input.reservationDate===tomorrow&&fault==='availability-hold') await new Promise(r=>{releaseAvailability=r;});
			if(body.operationName==='CreateReservation'&&fault==='hold') await new Promise(r=>{release=r;});
			if(body.operationName==='CreateReservation'&&fault==='unknown'){fault='';await response.text();throw new Error('Test response lost after write');}
			return response;
		};
		client=new ApolloClient({cache:new InMemoryCache(),link:new HttpLink({uri,fetch:transport})});
		const navigations=[];
		const router={isReady:true,query:{id:pt._id.toString()},locale:'en',push:async href=>{navigations.push(href);return true;}};
		const mocks={
			'next/router':{useRouter:()=>router},'next/link':{__esModule:true,default:({href,children,passHref,...props})=>React.createElement('a',{...props,href:typeof href==='string'?href:href.pathname+'?'+new URLSearchParams(href.query)},children)},
			'next/head':{__esModule:true,default:()=>null},
			'next-i18next':{useTranslation:()=>({t})},'next-i18next/serverSideTranslations':{serverSideTranslations:async()=>({})},
			'../../libs/components/layout/LayoutBooking':{__esModule:true,default:c=>c},'../../apollo/store':store,
			'../../libs/components/layout/LayoutFull':{__esModule:true,default:c=>c},'../../../apollo/store':store,
			'../../libs/auth':{getJwtToken:()=>'',updateUserInfo:async()=>{}},
			'../../libs/sweetAlert':{sweetMixinErrorAlert:async message=>{alerts.push(message);}},
		};
		const Page=loadTs(path.join(__dirname,'../pages/program/booking.tsx'),mocks).default;
		root=createRoot(document.getElementById('test-root'));
		const render=()=>root.render(React.createElement(ApolloProvider,{client},React.createElement(Page)));
		const text=()=>document.body.textContent;
		const until=async(fn)=>{const start=Date.now();while(!fn()){if(Date.now()-start>12000)throw new Error('UI assertion timed out: '+text());await new Promise(r=>setTimeout(r,20));}};
		const click=s=>{const el=document.querySelector(s);assert.ok(el,'Missing '+s);flushSync(()=>el.click());};
		const profile=m=>({_id:m._id.toString(),memberType:m.memberType,memberStatus:'ACTIVE'});
		store.authReadyVar(false);store.authErrorVar('');store.userVar(profile(user));render();await until(()=>text().includes(texts.Booking.Initializing));assert.equal(requests.length,0);
		store.authReadyVar(true);store.userVar({_id:'',memberType:'',memberStatus:''});await until(()=>text().includes(texts.Booking['Login required']));assert.equal(requests.length,0);
		assert.ok(document.querySelector('a[href*="referrer=%2Fprogram%2Fbooking"]'));
		for(const member of [trainer,admin]){store.userVar(profile(member));await until(()=>text().includes(texts.Booking['USER only']));assert.equal(requests.length,0);}
		pass('mounted page: auth initialization, guest referrer and TRAINER/ADMIN guards send no queries');
		fault='program-hold';store.userVar(profile(user));await until(()=>Boolean(releaseProgram));
		assert.ok(text().includes(texts['Program detail']['Loading title']));assert.ok(!document.querySelector('.booking-date-strip'));
		fault='';releaseProgram();await until(()=>document.querySelector('.booking-date-strip button'));
		fault='availability-hold';click('.booking-date-strip button:nth-child(2)');await until(()=>Boolean(releaseAvailability));
		assert.ok(text().includes(texts.Booking['Loading availability']));assert.ok(document.querySelector('.booking-primary').disabled);
		fault='';releaseAvailability();await until(()=>document.querySelectorAll('.booking-slot-grid button').length===3);
		pass('genuinely pending Program/availability requests show loading and disable submission');
		assert.equal(document.querySelectorAll('.booking-slot-grid [aria-pressed="true"]').length,0);
		assert.ok(document.querySelector('.booking-primary').disabled);assert.ok(text().includes('₩0'));assert.ok(document.querySelector('.booking-image-fallback'));
		click('.booking-slot-grid button');assert.ok(document.querySelector('.booking-slot-grid button'));
		await until(()=>document.querySelector('.booking-slot-grid [aria-pressed="true"]'));
		click('.booking-date-strip button:nth-child(3)');
		await until(()=>document.querySelectorAll('.booking-slot-grid button').length===3&&!document.querySelector('.booking-slot-grid [aria-pressed="true"]'));
		pass('real availability renders; no auto-selection; date change clears slot; free fee and missing-image fallback');
		const {getAvailabilityWeekday}=require(path.join(backend,'apps/gymflow-api/src/libs/availability.ts'));
		const emptyDate=booking.addBookingDays(booking.seoulToday(),2),emptyWeekday=getAvailabilityWeekday(emptyDate);
		click('.booking-slot-grid button');await until(()=>document.querySelector('.booking-slot-grid [aria-pressed="true"]'));
		await schedules.updateOne({memberId:trainer._id,dayOfWeek:emptyWeekday},{$set:{isAvailable:false}});
		await client.refetchQueries({include:['GetProgramAvailability']});await until(()=>text().includes(texts.Booking['No slots available']));
		assert.ok(document.querySelector('.booking-primary').disabled);assert.equal(document.querySelectorAll('.booking-slot-grid [aria-pressed="true"]').length,0);
		await schedules.updateOne({memberId:trainer._id,dayOfWeek:emptyWeekday},{$set:{isAvailable:true}});
		pass('real empty refetch clears removed selection, leaves loading and disables booking');
		click('.booking-date-strip button:nth-child(2)');await until(()=>document.querySelectorAll('.booking-slot-grid button').length===3);
		click('.booking-slot-grid button');await until(()=>!document.querySelector('.booking-primary').disabled);
		await gql('CREATE_RESERVATION',{programId:pt._id.toString(),reservationDate:tomorrow,startTime:'09:00'},other);
		click('.booking-primary');await until(()=>text().includes(texts.Booking['Slot changed']));
		await until(()=>document.querySelectorAll('.booking-slot-grid button').length===2);
		assert.equal(document.querySelectorAll('.booking-slot-grid [aria-pressed="true"]').length,0);
		pass('real concurrent PT occupancy returns conflict; selection cleared and availability refreshed');
		fault='hold';click('.booking-slot-grid button');await until(()=>!document.querySelector('.booking-primary').disabled);
		const before=requests.filter(r=>r.operationName==='CreateReservation').length;
		const submitButton=document.querySelector('.booking-primary');flushSync(()=>{submitButton.click();submitButton.click();});await until(()=>Boolean(release));
		assert.ok([...document.querySelectorAll('.booking-date-strip button')].every(e=>e.disabled));
		assert.ok([...document.querySelectorAll('.booking-slot-grid button')].every(e=>e.disabled));
		assert.equal(requests.filter(r=>r.operationName==='CreateReservation').length,before+1);
		fault='';release();await until(()=>document.querySelector('.booking-confirmation'));
		assert.ok(text().includes(texts.Booking.Pending));assert.equal(document.querySelectorAll('.booking-confirmation a[href="/mypage?category=myBookings"]').length,1);
		const written=requests.filter(r=>r.operationName==='CreateReservation').at(-1).variables.input;
		assert.deepEqual(Object.keys(written).sort(),['programId','reservationDate','startTime']);
		pass('real PENDING create; exact payload; synchronous duplicate protection; submit freezes controls; inline receipt');
		root.unmount();root=createRoot(document.getElementById('test-root'));router.query.id=group._id.toString();render();
		await until(()=>document.querySelector('.booking-date-strip button'));click('.booking-date-strip button:nth-child(4)');await until(()=>document.querySelectorAll('.booking-slot-grid button').length===3);
		const image=document.querySelector('.booking-photo img');assert.ok(image.src.includes('missing-fixture.jpg'));
		flushSync(()=>image.dispatchEvent(new window.Event('error')));await until(()=>document.querySelector('.booking-image-fallback'));
		pass('real image takes priority; broken image switches to neutral fitness fallback');
		fault='availability';click('.booking-date-strip button:nth-child(5)');await until(()=>text().includes(texts.Booking['Availability error']));
		click('.booking-slot-state button');await until(()=>document.querySelectorAll('.booking-slot-grid button').length===3);
		pass('availability network error leaves loading; Retry restores real slots on current date');
		click('.booking-slot-grid button');await until(()=>!document.querySelector('.booking-primary').disabled);click('.booking-primary');
		await until(()=>document.querySelector('.booking-confirmation'));assert.ok(text().includes(group.programName));assert.ok(text().includes(texts.Booking.Pending));
		assert.equal(await reservations.countDocuments({programId:group._id}),1);
		pass('real GROUP selected slot creates PENDING reservation and renders receipt');
		root.unmount();root=createRoot(document.getElementById('test-root'));render();
		await until(()=>document.querySelector('.booking-date-strip button'));click('.booking-date-strip button:nth-child(6)');await until(()=>document.querySelectorAll('.booking-slot-grid button').length===3);
		fault='unknown';click('.booking-slot-grid button');await until(()=>!document.querySelector('.booking-primary').disabled);click('.booking-primary');
		await until(()=>text().includes(texts.Booking['Network outcome unknown']));
		assert.ok(document.querySelector('.booking-primary').disabled);assert.ok([...document.querySelectorAll('.booking-date-strip button')].every(e=>e.disabled));
		assert.equal(await reservations.countDocuments({programId:group._id}),2);
		pass('lost real mutation response is ambiguous; stored reservation exists; page blocks unsafe re-submit');
		root.unmount();root=createRoot(document.getElementById('test-root'));router.query.id=online._id.toString();render();await until(()=>text().includes(texts.Booking['Online unavailable']));
		root.unmount();root=createRoot(document.getElementById('test-root'));router.query.id='bad';render();await until(()=>text().includes(texts['Program detail']['Unavailable title']));
		root.unmount();root=createRoot(document.getElementById('test-root'));router.query={};render();await until(()=>text().includes(texts['Program detail']['Unavailable title']));
		assert.ok(!document.querySelector('.booking-primary'));
		pass('direct route ONLINE/invalid ID states; no availability or booking controls');
		// Mount the unchanged detail and card components against the same real GraphQL server.
		await programs.collection.updateOne({_id:pt._id},{$set:{programImages:['uploads/program/first.jpg','uploads/program/second.jpg']}});
		const Detail=loadTs(path.join(__dirname,'../pages/program/detail.tsx'),mocks).default;
		const renderDetail=()=>root.render(React.createElement(ApolloProvider,{client},React.createElement(Detail)));
		root.unmount();root=createRoot(document.getElementById('test-root'));router.query={id:pt._id.toString()};renderDetail();
		await until(()=>document.querySelector('.detail-save')&&document.querySelectorAll('.detail-thumbnail-list button').length===2);
		assert.ok(document.querySelector('.detail-book-session'));click('.detail-thumbnail-list button:nth-child(2)');
		assert.ok(document.querySelector('.detail-main-image img').src.endsWith('second.jpg'));
		assert.ok(document.querySelector('.detail-trainer-link').href.includes('trainerId='+trainer._id));
		await until(()=>document.querySelector('.detail-related-grid a[href*="id='+group._id+'"]'));
		click('.detail-save');
		let detailSaveIssue='';
		try { await until(()=>document.querySelector('.detail-save')?.getAttribute('aria-pressed')==='true'); }
		catch(error) { detailSaveIssue='Save/Saved regression: '+JSON.stringify({alerts,recentResponses:responses.slice(-4),recentOperations:requests.slice(-5).map(r=>r.operationName),pressed:document.querySelector('.detail-save')?.getAttribute('aria-pressed')});output('FAIL '+detailSaveIssue); }
		if(!detailSaveIssue) { click('.detail-save');await until(()=>document.querySelector('.detail-save')?.getAttribute('aria-pressed')==='false');pass('real Program Detail Save/Saved toggles from authoritative refetch'); }
		assert.ok(document.querySelector('.detail-main-image img').src.endsWith('second.jpg'));
		click('.detail-book-session');assert.equal(navigations.at(-1),'/program/booking?id='+pt._id);
		pass('real Program Detail gallery selection, trainer/related links and PT booking CTA regression');
		root.unmount();root=createRoot(document.getElementById('test-root'));router.query={id:group._id.toString()};renderDetail();await until(()=>document.querySelector('.detail-book-session'));
		root.unmount();root=createRoot(document.getElementById('test-root'));router.query={id:online._id.toString()};renderDetail();await until(()=>document.querySelector('.detail-save'));
		assert.ok(!document.querySelector('.detail-book-session'));
		pass('GROUP detail has booking CTA; ONLINE detail keeps Save without booking CTA');
		if(detailSaveIssue) throw new Error(detailSaveIssue);
	} finally {
		console.log=log;root?.unmount();client?.stop();if(app)await app.close();if(mongo)await mongo.stop();
		Module._resolveFilename=originalResolve;require.extensions['.ts']=originalTs;
		if(previousDownload===undefined)delete process.env.MONGOMS_RUNTIME_DOWNLOAD;else process.env.MONGOMS_RUNTIME_DOWNLOAD=previousDownload;
	}
}
// POST-FD-C fixtures use fictional in-memory responses only. No API/database access.
function classification() {
	const backend = path.resolve(__dirname, '../../gymflow');
	const backendRequire = Module.createRequire(path.join(backend, 'package.json'));
	const { ApolloBaseDriver } = backendRequire('@nestjs/apollo/dist/drivers/apollo-base.driver.js');
	const { GraphQLError } = backendRequire('graphql');
	const { ConflictException, NotFoundException, BadRequestException, ForbiddenException } = backendRequire('@nestjs/common');
	const { formatGraphqlError } = loadTs(path.join(backend, 'apps/gymflow-api/src/libs/graphql.config.ts'), {
		'@nestjs/apollo': backendRequire('@nestjs/apollo'),
		'@nestjs/common': backendRequire('@nestjs/common'),
		'@nestjs/graphql': backendRequire('@nestjs/graphql'),
		'@apollo/server/errors': backendRequire('@apollo/server/errors'),
	});
	const transform = ApolloBaseDriver.prototype.createTransformHttpErrorFn();
	const normalized = (exception, production) => {
		const wrapped = new GraphQLError(exception.message, { originalError: exception, path: ['createReservation'] });
		return formatGraphqlError(transform(wrapped.toJSON(), wrapped), wrapped, production);
	};
	const conflictMessages = [
		'Trainer is unavailable on this weekday',
		'You already have a reservation for this session',
		'You already have an overlapping reservation',
		'Trainer is already reserved during this slot',
		'Trainer has a conflicting session',
		'This group session is full',
		'Reservation start must still be in the future',
		'Requested slot does not match the current trainer schedule',
		'Booking changed concurrently; reload availability and retry',
	];
	const source = ['components/reservation/reservation.service.ts', 'libs/reservation.create.validation.ts']
		.map(file => fs.readFileSync(path.join(backend, 'apps/gymflow-api/src', file), 'utf8')).join('\n');
	for (const message of ['Program not found', ...conflictMessages]) {
		assert(source.includes("'" + message + "'"), 'Allowlist must come from the current booking backend: ' + message);
		for (const production of [true, false]) {
			const error = normalized(message === 'Program not found' ? new NotFoundException(message) : new ConflictException(message), production);
			assert.deepEqual(error.extensions, { code: 'INTERNAL_SERVER_ERROR' });
			assert.equal(booking.bookingErrorKind({ graphQLErrors: [error] }), 'rejected', message);
		}
	}
	pass('all 10 exact booking messages verified against source and real development/production error formatter without a server');
	for (const exception of [new BadRequestException('Invalid program ID'), new ForbiddenException('Role not permitted')]) {
		assert.equal(booking.bookingErrorKind({ graphQLErrors: [normalized(exception, true)] }), 'rejected');
	}
	for (const code of ['BAD_REQUEST', 'BAD_USER_INPUT', 'GRAPHQL_PARSE_FAILED', 'GRAPHQL_VALIDATION_FAILED', 'UNAUTHENTICATED', 'FORBIDDEN', 'NOT_FOUND']) {
		assert.equal(booking.bookingErrorKind({ graphQLErrors: [{ extensions: { code } }] }), 'rejected');
	}
	for (const statusCode of [400, 401, 403, 404, 422]) {
		assert.equal(booking.bookingErrorKind({ graphQLErrors: [{ extensions: { originalError: { statusCode } } }] }), 'rejected');
	}
	for (const error of [{ extensions: { code: 'CONFLICT' } }, { extensions: { originalError: { statusCode: 409 } } }]) {
		assert.equal(booking.bookingErrorKind({ graphQLErrors: [error] }), 'conflict');
	}
	pass('surviving structured rejection codes/statuses and legacy conflict shapes preserve correction');
	const unknown = normalized(new Error('fixture private detail'), true);
	assert.equal(unknown.message, 'Internal server error');
	const rejected = normalized(new BadRequestException('Invalid program ID'), true);
	for (const error of [unknown, { message: 'This group session is full!' }, { message: 'Program not found elsewhere' },
		{ message: 'Internal server error' }, { message: 'Unknown', extensions: { code: 'NEW_CODE' } }, null]) {
		assert.equal(booking.bookingErrorKind({ graphQLErrors: [error] }), 'unknown');
		assert.equal(booking.bookingErrorKind({ graphQLErrors: [rejected, error] }), 'unknown');
		assert.equal(booking.bookingErrorKind({ graphQLErrors: [error, rejected] }), 'unknown');
	}
	for (const error of [{}, { graphQLErrors: [] }, { graphQLErrors: {} }, { networkError: new Error('lost'), graphQLErrors: [rejected] },
		{ graphQLErrors: [{ extensions: { code: 'CONFLICT' } }, rejected] }]) assert.equal(booking.bookingErrorKind(error), 'unknown');
	pass('normalized internal, near-match, malformed, mixed and transport outcomes stay uncertain in either error order');
}

async function outcomes() {
	const { JSDOM } = require('jsdom');
	const dom = new JSDOM('<div id="test-root"></div>', { url: 'http://localhost/program/booking?id=111111111111111111111111' });
	const previous = Object.fromEntries(['window', 'document', 'HTMLElement', 'Node', 'fetch', 'requestAnimationFrame', 'cancelAnimationFrame'].map(key => [key, global[key]]));
	const previousNavigator = Object.getOwnPropertyDescriptor(global, 'navigator');
	Object.assign(global, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Node: dom.window.Node,
		requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
		fetch: async () => { throw new Error('Live network is forbidden in booking outcome fixtures'); } });
	Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
	const React = require('react'), { createRoot } = require('react-dom/client'), { flushSync } = require('react-dom');
	const { ApolloClient, ApolloProvider, InMemoryCache, ApolloLink, Observable, makeVar } = require('@apollo/client');
	const resources = Object.fromEntries(['en', 'kr', 'ru'].map(locale => [locale, JSON.parse(fs.readFileSync(path.join(__dirname, '../public/locales', locale, 'common.json'), 'utf8'))]));
	const labels = loadTs(path.join(__dirname, '../libs/booking-outcome-labels.ts')).bookingOutcomeLabels;
	const i18n = require('i18next').createInstance();
	i18n.init({ resources: Object.fromEntries(Object.entries(resources).map(([locale, common]) => [locale, { common }])), lng: 'en', ns: ['common'], defaultNS: 'common', initImmediate: false });
	const account = { _id: '222222222222222222222222', memberType: 'USER', memberStatus: 'ACTIVE' };
	const store = { userVar: makeVar(account), authReadyVar: makeVar(true), authErrorVar: makeVar('') };
	const navigations = [], requests = [], markups = {};
	const program = { _id: '111111111111111111111111', memberId: '333333333333333333333333', programName: 'Fixture training session',
		programType: 'PT_1ON1', programStatus: 'ACTIVE', programLocation: 'SEOUL', programCategory: 'MUSCLE_GAIN', programPrice: 10000,
		programDuration: 60, programCapacity: 1, programImages: [], programAddress: 'Fixture venue', gymId: null, gymData: null,
		programViews: 0, programLikes: 0, programDesc: '', deletedAt: null, createdAt: '2026-01-01', updatedAt: '2026-01-01', meLiked: [],
		memberData: { _id: '333333333333333333333333', memberType: 'TRAINER', memberNick: 'Fixture trainer', memberFullName: '', memberImage: '', memberDesc: '', memberLikes: 0, memberViews: 0 } };
	const router = { isReady: true, query: { id: program._id }, locale: 'en', pathname: '/program/booking', push: async href => { navigations.push(href); return true; } };
	const t = (key, options) => i18n.getFixedT(router.locale)(key, options);
	const Link = ({ href, children, passHref, ...props }) => React.createElement('a', { ...props,
		href: typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query),
		onClick: event => { event.preventDefault(); void router.push(typeof href === 'string' ? href : href); } }, children);
	const layout = loadTs(path.join(__dirname, '../libs/components/layout/LayoutBooking.tsx'), {
		'next/head': { __esModule: true, default: () => null },
		'../Footer': { __esModule: true, default: () => React.createElement('div', { className: 'programs-footer' }, 'GymFlow') },
		'../program/ProgramsNavigation': {
			ProgramsHeader: () => React.createElement('header', { className: 'programs-header' }, React.createElement('div', { className: 'programs-header-inner' }, 'GymFlow')),
			ProgramsBottomNavigation: () => React.createElement('nav', { className: 'programs-bottom-navigation' }, ...['Home', 'Programs', 'Trainers', 'Community', 'My Page'].map(text => React.createElement('a', { key: text, href: '#' }, text))),
		},
	}).default;
	let mode = 'success', available = [{ startTime: '09:00', endTime: '10:00' }, { startTime: '10:00', endTime: '11:00' }], release;
	const client = new ApolloClient({ cache: new InMemoryCache(), link: new ApolloLink(operation => new Observable(observer => {
		requests.push({ name: operation.operationName, variables: operation.variables });
		const respond = () => {
			if (operation.operationName === 'GetProgram') observer.next({ data: { getProgram: program } });
			else if (operation.operationName === 'GetProgramAvailability') {
				if (mode === 'availability-error') { mode = 'success'; observer.error(new Error('Fixture availability interruption')); return; }
				observer.next({ data: { getProgramAvailability: available } });
			} else if (operation.operationName === 'CreateReservation') {
				const input = operation.variables.input;
				if (mode === 'network') { observer.error(new Error('Fixture lost response')); return; }
				if (mode === 'internal' || mode === 'mixed' || mode === 'conflict' || mode === 'business') {
					const known = { message: 'This group session is full', extensions: { code: 'INTERNAL_SERVER_ERROR' } };
					const unknown = { message: 'Internal server error', extensions: { code: 'INTERNAL_SERVER_ERROR' } };
					if (mode === 'conflict' || mode === 'business') available = [{ startTime: '10:00', endTime: '11:00' }];
					observer.next({ errors: mode === 'mixed' ? [known, unknown] : mode === 'internal' ? [unknown] : mode === 'business' ? [known] : [{ message: 'Slot changed', extensions: { code: 'CONFLICT' } }] });
				} else observer.next({ data: { createReservation: mode === 'bad-receipt' ? null : { ...input, _id: '444444444444444444444444', endTime: input.startTime === '09:00' ? '10:00' : '11:00', reservationStatus: 'PENDING' } } });
			} else throw new Error('Unexpected fixture operation: ' + operation.operationName);
			observer.complete();
		};
		if (mode === 'hold' && operation.operationName === 'CreateReservation') release = respond;
		else setTimeout(respond, 0);
	})) });
	const Page = loadTs(path.join(__dirname, '../pages/program/booking.tsx'), {
		'next/router': { useRouter: () => router }, 'next/link': { __esModule: true, default: Link },
		'next-i18next': { useTranslation: () => ({ t }) }, 'next-i18next/serverSideTranslations': { serverSideTranslations: async () => ({}) },
		'../../libs/components/layout/LayoutBooking': { __esModule: true, default: layout }, '../../apollo/store': store,
		'../../libs/auth': { getJwtToken: () => '', updateUserInfo: async () => {} }, '../../libs/config': { REACT_APP_API_URL: '' },
	}).default;
	let root = createRoot(document.getElementById('test-root'));
	const tick = () => new Promise(resolve => setTimeout(resolve, 15));
	const until = async predicate => { for (let n = 0; !predicate(); n++) { assert(n < 400, 'Fixture did not settle: ' + document.body.textContent); await tick(); } };
	const render = () => flushSync(() => root.render(React.createElement(ApolloProvider, { client }, React.createElement(Page))));
	const mount = async () => { flushSync(() => root.unmount()); root = createRoot(document.getElementById('test-root')); await client.clearStore(); render(); };
	const click = selector => { const element = document.querySelector(selector); assert(element, selector); flushSync(() => element.click()); };
	const writes = () => requests.filter(request => request.name === 'CreateReservation');
	const select = async () => {
		await until(() => document.querySelector('.booking-date-strip button:nth-child(2)'));
		click('.booking-date-strip button:nth-child(2)');
		await until(() => document.querySelector('.booking-slot-grid button'));
		click('.booking-slot-grid button'); await until(() => !document.querySelector('.booking-primary').disabled);
	};
	const capture = key => {
		const muiCss = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules].map(rule => rule.cssText)).join('\n');
		markups[key] = '<style>' + muiCss + '</style>' + document.getElementById('pc-wrap').outerHTML;
	};
	const assertActions = (selector, label) => {
		const links = [...document.querySelectorAll(selector + ' .booking-outcome-actions a')];
		assert.equal(links.length, 2);
		assert.equal(links[0].getAttribute('href'), '/mypage?category=myBookings');
		assert.equal(links[0].textContent, label);
		assert(links[0].classList.contains('booking-outcome-primary'));
		assert.equal(links[1].getAttribute('href'), '/program/detail?id=' + program._id);
		assert.equal(document.querySelectorAll('a[href="/mypage?category=myBookings"]').length, 1);
		assert(!document.querySelector(selector + ' a button, ' + selector + ' button a'));
	};
	try {
		store.authReadyVar(false); render(); await until(() => document.body.textContent.includes(t('Booking.Initializing'))); assert.equal(requests.length, 0);
		store.authReadyVar(true); store.userVar({ ...account, _id: '' }); render();
		assert.equal(document.querySelector('a[href*="/account/join"]').getAttribute('href'), '/account/join?referrer=' + encodeURIComponent('/program/booking?id=' + program._id));
		for (const memberType of ['TRAINER', 'ADMIN']) { store.userVar({ ...account, memberType }); render(); assert(document.body.textContent.includes(t('Booking.USER only'))); }
		assert.equal(requests.length, 0); store.userVar(account);
		pass('database-free restoration, guest exact referrer and TRAINER/ADMIN denial issue no booking requests');
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale; mode = 'hold'; await mount(); await select();
			const before = writes().length; const button = document.querySelector('.booking-primary');
			flushSync(() => { button.click(); button.click(); }); await until(() => Boolean(release));
			assert.equal(writes().length, before + 1);
			assert([...document.querySelectorAll('.booking-date-strip button, .booking-slot-grid button')].every(element => element.disabled));
			mode = 'success'; release(); release = null; await until(() => document.querySelector('.booking-confirmation'));
			await until(() => document.activeElement?.id === 'booking-success-title');
			assertActions('.booking-confirmation', labels(locale).viewBookings);
			assert(document.body.textContent.includes(t('Booking.Request received')));
			assert(document.body.textContent.includes(t('Booking.Pending')));
			assert(!document.querySelector('.booking-primary, .booking-workspace'));
			assert.equal(navigations.length, 0); assert.equal(writes().length, before + 1);
			assert.deepEqual(Object.keys(writes().at(-1).variables.input).sort(), ['programId', 'reservationDate', 'startTime']);
			capture('success-' + locale);
			pass(locale + ' USER receipt retains heading focus/PENDING, exact actions, no redirect or second submit; rapid clicks dispatch once');
		}
		for (const locale of ['en', 'kr', 'ru']) {
			router.locale = locale; mode = 'internal'; await mount(); await select(); const before = writes().length;
			click('.booking-primary'); await until(() => document.querySelector('.booking-outcome-guidance'));
			assertActions('.booking-notice', labels(locale).checkBookings);
			assert.equal(document.querySelector('.booking-outcome-guidance').textContent, labels(locale).checkBeforeRetry);
			assert(document.body.textContent.includes(t('Booking.Network outcome unknown')));
			assert(!document.body.textContent.includes(t('Booking.Request rejected')));
			assert(!document.querySelector('.booking-notice button'));
			assert([...document.querySelectorAll('.booking-date-strip button, .booking-slot-grid button, .booking-primary')].every(element => element.disabled));
			click('.booking-primary'); await tick(); assert.equal(writes().length, before + 1);
			capture('unknown-' + locale);
			pass(locale + ' normalized internal outcome has one Check My Bookings action/guidance, frozen controls and no mutation Retry');
		}
		router.locale = 'en';
		for (const failure of ['network', 'mixed', 'bad-receipt']) {
			mode = failure; await mount(); await select(); click('.booking-primary'); await until(() => document.querySelector('.booking-outcome-guidance'));
			assertActions('.booking-notice', labels('en').checkBookings); assert(document.querySelector('.booking-primary').disabled);
			pass(failure + ' outcome stays uncertain and locked');
		}
		for (const failure of ['conflict', 'business']) {
			available = [{ startTime: '09:00', endTime: '10:00' }, { startTime: '10:00', endTime: '11:00' }];
			mode = failure; await mount(); await select(); const reads = requests.filter(request => request.name === 'GetProgramAvailability').length;
			click('.booking-primary'); await until(() => document.querySelector('.booking-notice') && document.querySelectorAll('.booking-slot-grid button').length === 1);
			assert(document.body.textContent.includes(t(failure === 'conflict' ? 'Booking.Slot changed' : 'Booking.Request rejected')));
			assert(!document.querySelector('.booking-outcome-guidance'));
			assert(!document.querySelector('.booking-slot-grid [aria-pressed="true"]'));
			assert(requests.filter(request => request.name === 'GetProgramAvailability').length > reads);
			await until(() => !document.querySelector('.booking-slot-grid button').disabled);
			mode = 'success'; click('.booking-slot-grid button'); await until(() => !document.querySelector('.booking-primary').disabled);
			click('.booking-primary'); await until(() => document.querySelector('.booking-confirmation'));
			pass(failure + ' refreshes authoritative slots, clears selection and permits a corrected explicit submission');
		}
		mode = 'success'; await mount(); await select();
		click('.booking-date-strip button:nth-child(3)'); await until(() => document.querySelector('.booking-slot-grid button') && !document.querySelector('.booking-slot-grid [aria-pressed="true"]'));
		assert(document.querySelector('.booking-primary').disabled);
		mode = 'availability-error'; click('.booking-date-strip button:nth-child(4)'); await until(() => document.querySelector('.booking-slot-state button'));
		const beforeRetry = writes().length; click('.booking-slot-state button'); await until(() => document.querySelector('.booking-slot-grid button'));
		assert.equal(writes().length, beforeRetry); assert(document.querySelector('.booking-primary').disabled);
		pass('date changes clear selection; availability Retry only reads and does not auto-select or mutate');
		assert.deepEqual(labels('unsupported'), labels('en'));
		for (const locale of ['en', 'kr', 'ru']) {
			assert.deepEqual(Object.keys(labels(locale)).sort(), ['checkBeforeRetry', 'checkBookings', 'viewBookings']);
			assert(Object.values(labels(locale)).every(value => typeof value === 'string' && value.trim() && !value.includes('{{')));
		}
		await authNonReplay();
		if (process.argv.includes('--browser')) await browserOutcomes(markups);
	} finally {
		root.unmount(); client.stop(); dom.window.close(); Object.assign(global, previous);
		if (previousNavigator) Object.defineProperty(global, 'navigator', previousNavigator); else delete global.navigator;
	}
}

async function authNonReplay() {
	const { gql } = require('@apollo/client');
	const previousFetch = global.fetch;
	let dispatched = 0, renewed = 0;
	global.fetch = async () => {
		dispatched++;
		return new Response(JSON.stringify({ errors: [{ message: 'Expired', extensions: { code: 'UNAUTHENTICATED', reason: 'ACCESS_TOKEN_EXPIRED' } }] }), { headers: { 'Content-Type': 'application/json' } });
	};
	const { initializeApollo } = loadTs(path.join(__dirname, '../apollo/client.ts'), {
		'../libs/auth': { ensureAccessToken: async () => 'fixture-old', getAuthGeneration: () => 1, getJwtToken: () => 'fixture-old',
			invalidateSession: async () => {}, isAuthenticationError: () => false, renewExpiredAccessToken: async () => { renewed++; return 'fixture-renewed'; }, updateUserInfo: async () => {} },
		'../libs/config': { getApiGraphqlUrl: () => 'http://fixture.invalid/graphql' }, '../libs/sweetAlert': { sweetErrorAlert: () => {} },
	});
	const client = initializeApollo();
	try {
		await assert.rejects(client.mutate({ mutation: gql`mutation CreateReservation($input: ReservationInput!) { createReservation(input: $input) { _id } }`, variables: { input: { programId: 'fixture', reservationDate: '2027-01-01', startTime: '09:00' } } }));
		assert.equal(dispatched, 1); assert.equal(renewed, 1);
		pass('actual Apollo auth link renews an expired session without replaying createReservation; in-memory transport only');
	} finally { client.stop(); global.fetch = previousFetch; }
}

async function browserOutcomes(markups) {
	const os = require('node:os'), { pathToFileURL } = require('node:url');
	const { spawn } = require('node:child_process'), WebSocket = require('ws'), sass = require('sass');
	const base = path.resolve(__dirname, '..');
	const css = ['app.scss', 'pc/main.scss', 'mobile/main.scss'].map(file => sass.renderSync({
		file: path.join(base, 'scss', file), silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin', 'color-functions'],
		importer: url => url.startsWith('/scss/') ? { file: path.join(base, url.slice(1)) } : null,
	}).css.toString()).join('\n').replace(/@import[^;]+;/g, '');
	pass('application desktop/mobile SCSS entry points compile with outcome-only styles');
	const browser = process.env.GYMFLOW_QA_BROWSER;
	assert(browser && fs.existsSync(browser), '--browser requires GYMFLOW_QA_BROWSER');
	const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'gymflow-booking-outcomes-'));
	const processHandle = spawn(browser, ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
		'--remote-debugging-port=0', '--user-data-dir=' + path.join(temporary, 'profile'), 'about:blank'], { stdio: 'ignore', windowsHide: true });
	let socket, serial = 0;
	const pending = new Map(), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
	const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
		const id = ++serial, timer = setTimeout(() => { pending.delete(id); reject(new Error('Browser timeout: ' + method)); }, 15000);
		pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
		socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
	});
	try {
		const portFile = path.join(temporary, 'profile', 'DevToolsActivePort');
		for (let n = 0; !fs.existsSync(portFile) && n < 100; n++) await pause(100);
		assert(fs.existsSync(portFile), 'Owned browser debugging endpoint');
		const [port, endpoint] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
		socket = new WebSocket('ws://127.0.0.1:' + port + endpoint);
		await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
		socket.on('message', raw => {
			const message = JSON.parse(raw), task = pending.get(message.id);
			if (!task) return; pending.delete(message.id);
			if (message.error) task.reject(new Error(message.error.message)); else task.resolve(message.result);
		});
		const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
		const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
		await call('Page.enable', {}, sessionId);
		for (const [state, markup] of Object.entries(markups)) for (const width of [390, 768, 1440]) for (const safe of [0, 34]) {
			const file = path.join(temporary, state + '-' + width + '-' + safe + '.html');
			// No app assets or HTTP: snapshots contain rendered React output and compiled styles.
			fs.writeFileSync(file, '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'"><style>' +
				css.replace(/env\(safe-area-inset-bottom(?:,\s*0px)?\)/g, safe + 'px') + '</style>' + markup.replace(/src="[^"]*"/g, '') +
				'<script>document.addEventListener("click",event=>{const link=event.target.closest(".booking-outcome-actions a");if(link){event.preventDefault();window.activatedBookingHref=link.getAttribute("href");}})</script>');
			await call('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false }, sessionId);
			await call('Page.navigate', { url: pathToFileURL(file).href }, sessionId);
			let ready = false;
			for (let n = 0; !ready && n < 100; n++) {
				try { const result = await call('Runtime.evaluate', { expression: 'document.readyState === "complete" && Boolean(document.querySelector(".booking-outcome-actions"))', returnByValue: true }, sessionId); ready = result.result.value; } catch {}
				if (!ready) await pause(50);
			}
			assert(ready, state + ' loaded');
			const measured = await call('Runtime.evaluate', { expression: `(async()=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const actions=document.querySelector('.booking-outcome-actions'),links=[...actions.querySelectorAll('a')];
  window.scrollTo(0,document.documentElement.scrollHeight);
  const nav=document.querySelector('.programs-bottom-navigation'),submit=document.querySelector('.booking-mobile-action');
  return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,
   actions:links.map(a=>({href:a.getAttribute('href'),width:a.getBoundingClientRect().width,height:a.getBoundingClientRect().height,clipped:a.scrollWidth>a.clientWidth+1||a.scrollHeight>a.clientHeight+1})),
   clearance:Math.min(nav.getBoundingClientRect().top,submit?submit.getBoundingClientRect().top:Infinity)-actions.getBoundingClientRect().bottom,nav:getComputedStyle(nav).position,
   primary:getComputedStyle(links[0]).backgroundColor,secondary:getComputedStyle(links[1]).backgroundColor};
 })()`, awaitPromise: true, returnByValue: true }, sessionId);
			const result = measured.result.value;
			assert.equal(result.width, width); assert(!result.overflow, JSON.stringify({ state, width, result }));
			assert.equal(result.actions.length, 2); assert.equal(result.actions[0].href, '/mypage?category=myBookings');
			assert.notEqual(result.primary, result.secondary);
			for (const action of result.actions) { assert(action.height >= 44 && action.width >= 44); assert(!action.clipped, JSON.stringify({ state, width, result })); }
			if (width === 390) { assert.equal(result.nav, 'fixed'); assert(result.clearance >= 16, JSON.stringify({ state, width, result })); }
			// Start immediately before the outcome links; real browser Tab/Enter must reach/activate them.
			await call('Runtime.evaluate', { expression: `(()=>{const marker=document.createElement('span');marker.tabIndex=0;document.querySelector('.booking-outcome-actions').prepend(marker);marker.focus();})()` }, sessionId);
			await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sessionId);
			await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sessionId);
			let focus = await call('Runtime.evaluate', { expression: `({href:document.activeElement.getAttribute('href'),outline:getComputedStyle(document.activeElement).outlineStyle})`, returnByValue: true }, sessionId);
			assert.equal(focus.result.value.href, '/mypage?category=myBookings'); assert.equal(focus.result.value.outline, 'solid');
			await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
			await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
			focus = await call('Runtime.evaluate', { expression: 'window.activatedBookingHref', returnByValue: true }, sessionId);
			assert.equal(focus.result.value, '/mypage?category=myBookings');
			await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sessionId);
			await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sessionId);
			focus = await call('Runtime.evaluate', { expression: `document.activeElement.getAttribute('href')`, returnByValue: true }, sessionId);
			assert.equal(focus.result.value, '/program/detail?id=111111111111111111111111');
			if (safe === 0 && state.endsWith('-en') && (width === 390 || width === 1440)) {
				await call('Runtime.evaluate', { expression: (state.startsWith('unknown') ? "document.querySelector('.booking-notice').scrollIntoView({block:'center'});" : 'window.scrollTo(0,0);') + 'document.activeElement.blur()' }, sessionId);
				const screenshot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
				fs.writeFileSync(path.join(os.tmpdir(), 'gymflow-post-fdc-' + state + '-' + width + '.png'), Buffer.from(screenshot.data, 'base64'));
			}
			pass(state + ' / ' + width + 'px / safe ' + safe + ': exact CTA, no clipping/overflow, 44px targets, keyboard focus/Enter and mobile clearance');
		}
	} finally {
		if (socket?.readyState === WebSocket.OPEN) { try { await call('Browser.close'); } catch {} socket.close(); }
		if (processHandle.exitCode === null) { await Promise.race([new Promise(resolve => processHandle.once('exit', resolve)), pause(3000)]); if (processHandle.exitCode === null) processHandle.kill(); }
		assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir()));
		fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	}
}

(async()=>{unit();classification();await outcomes();if(process.argv.includes('--integration'))await integration();console.log(checks+' booking checks passed.');})().catch(error=>{console.error(error);process.exitCode=1;});
