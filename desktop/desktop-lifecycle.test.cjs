'use strict';
// Window, widget, quit and background-helper order, checked against the real main-process modules.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fake,sleep,until,safeStorage,task,calendar}=require('./scripts/fake-electron.cjs');
const isMain=w=>/usage-guide|index\.html/.test(w.webContents.getURL()),main=e=>e.open().find(isMain);
const widgets=e=>e.open('widget.html');
const withWidget=calendar([task('a','2030-01-05','09:00')],{desktopWidgets:[{id:'w1',x:100,y:100,width:420,height:460}]});
const windowsOnly={skip:process.platform!=='win32'&&'Day runs outside Fri on Windows only'};

test('asking twice for a new widget opens one place to draw it, and it can be cancelled',windowsOnly,async t=>{
 // Clearing the desktop first takes Windows a moment, which is when a second click arrives.
 const e=fake(t);e.stubs['node:child_process']={...require('node:child_process'),execFile:(_file,_args,_options,done)=>setTimeout(done,150)};await e.start();await until(()=>main(e));const w=main(e);await until(()=>!w.webContents.loading);w.show();delete process.env.FRI_TEST_MODE;
 await Promise.all([e.invoke(w,'fri:widget'),e.invoke(w,'fri:widget')]);await until(()=>e.open('widget-select.html').length,'selection window');await sleep(250);
 assert.equal(e.open('widget-select.html').length,1);
 await e.invoke(e.open('widget-select.html')[0],'widget:cancel');await sleep(20);assert.equal(e.open('widget-select.html').length,0);
 await e.invoke(w,'fri:widget');await sleep(250);assert.equal(e.open('widget-select.html').length,1,'a new widget can be started again');
});

test('a widget opens the calendar again after its window was released',async t=>{
 const e=fake(t);await e.start({state:withWidget});await until(()=>widgets(e).length&&main(e));
 main(e).destroy();assert.equal(main(e),undefined);
 await e.invoke(widgets(e)[0],'widget:action','add');await until(()=>main(e),'calendar window');
 await until(()=>!main(e).webContents.loading);assert.equal(await e.invoke(main(e),'fri:take-start-action'),'schedule','the new window knows what was asked');
 main(e).destroy();e.tray(/Open FRI/).item(/Open FRI/).click();await until(()=>main(e),'calendar from the tray');
 await until(()=>!main(e).webContents.loading);await e.invoke(widgets(e)[0],'widget:action','integrations');assert.deepEqual(main(e).sent.at(-1),['fri:command','widgets']);
});

test('closing or quitting first writes the edits still waiting in the page',async t=>{
 for(const leave of ['close','quit'])await t.test(leave,async t=>{
  const e=fake(t);await e.start();await until(()=>main(e)&&!main(e).webContents.loading);const w=main(e);let release,flushed=false;
  w.script=code=>/flush/.test(code)?new Promise(resolve=>{release=()=>{flushed=true;resolve()}}):undefined;
  if(leave==='close')w.close();else e.app.quit();await until(()=>release,'flush requested');await sleep(20);
  assert.equal(w.isDestroyed(),false,'the page stays until it has written');assert.equal(e.app.exited,false);
  release();await until(()=>w.isDestroyed()||e.app.exited,'closed after writing');assert.equal(flushed,true);
  // On a Mac an app stays open without windows.
  if(leave==='quit'||process.platform!=='darwin')await until(()=>e.app.exited,'exit');
 });
});

test('a failed last save keeps the calendar open unless the person gives it up',async t=>{
 const e=fake(t);await e.start();await until(()=>main(e)&&!main(e).webContents.loading);const w=main(e);w.script=code=>/flush/.test(code)?Promise.reject(Error('Ổ đĩa đã đầy.')):undefined;
 e.app.quit();await until(()=>e.dialogs.length);await sleep(20);assert.equal(e.app.exited,false);assert.equal(w.isVisible(),true);assert.equal(e.dialogs[0][1].detail,'Ổ đĩa đã đầy.');
 e.electron.dialog.answer=1;e.app.quit();await until(()=>e.app.exited,'exit after choosing to discard');assert.equal(e.dialogs.length,2);
});

test('a removed widget stays removed when Fri quits at once',async t=>{
 const e=fake(t,{closeDelay:200});await e.start({state:withWidget});await until(()=>widgets(e).length);
 const removing=e.invoke(widgets(e)[0],'widget:action','remove');e.app.quit();await removing;await until(()=>e.app.exited);
 assert.deepEqual((await e.saved()).settings.desktopWidgets,[]);
});

test('a widget moved just before quitting keeps its new place',async t=>{
 const e=fake(t);await e.start({state:withWidget});await until(()=>widgets(e).length);const w=widgets(e)[0];
 w.setBounds({x:640,y:300});w.emit('move');e.app.quit();await until(()=>e.app.exited);
 const [saved]=(await e.saved()).settings.desktopWidgets;assert.deepEqual([saved.x,saved.y],[640,300]);
});

test('opening Fri again while it is still starting shows one window',async t=>{
 const e=fake(t);await e.start();let unlock,asked=false;t.mock.method(safeStorage,'isAsyncEncryptionAvailable',()=>{asked=true;return new Promise(resolve=>{unlock=()=>resolve(true)})});
 await until(()=>asked,'calendar being unlocked');e.app.emit('second-instance',{},[]);await sleep(20);assert.equal(e.windows.length,0,'nothing is shown before the calendar can be read');
 unlock();await until(()=>main(e));await sleep(80);assert.equal(e.windows.filter(isMain).length,1);
 e.app.emit('second-instance',{},[]);await sleep(20);assert.equal(e.windows.filter(isMain).length,1);assert.equal(main(e).isVisible(),true);
});

test('opening Fri during a background start still brings the calendar up',windowsOnly,async t=>{
 const e=fake(t);e.stubs['./inline-reader.cjs']={createReader:()=>({stop(){},query:async()=>({active:false})})};
 await e.start({day:{},background:true});e.app.emit('second-instance',{},[]);await until(()=>main(e),'calendar window');
});

test('Day and the meeting assistant keep separate sign-in switches',async t=>{
 const e=fake(t);e.stubs['./meeting-ocr.cjs']={createMeetingOCR:async()=>({stop(){}})};delete process.env.FRI_TEST_MODE;
 const agent=e.load('meeting-agent.cjs').createMeetingAgent({showCalendar(){},review(){},isForeground:()=>false,prompt:async()=>({response:1})});
 e.app.setLoginItemSettings({name:'com.fri.calendar',args:['--day-background'],openAtLogin:true});agent.open();const panel=e.open()[0];await sleep(5);
 assert.equal((await e.invoke(panel,'meeting:state')).login,false,'Day starting at sign-in is not the meeting switch');
 await e.invoke(panel,'meeting:login',true);assert.equal((await e.invoke(panel,'meeting:state')).login,true);
 assert.deepEqual(e.app.login.get('com.fri.calendar').args,['--day-background']);
 await e.invoke(panel,'meeting:login',false);assert.equal(e.app.login.has('com.fri.calendar'),true,'Day still starts');assert.equal((await e.invoke(panel,'meeting:state')).login,false);
 e.app.setLoginItemSettings({openAtLogin:true});assert.equal((await e.invoke(panel,'meeting:state')).login,true,'a switch set by an earlier version is recognised');
 await e.invoke(panel,'meeting:login',false);assert.equal(e.app.login.size,0,'and can be switched off');agent.shutdown?.();
});

test('messages from the main process reach the person without Electron’s prefix',async t=>{
 const e=fake(t);let api;const failures={'fri:service':"Error invoking remote method 'fri:service': Error: Chọn một thành phố.",'fri:widget':"Error invoking remote method 'fri:widget': TypeError: no",'fri:external':'Plain: text'};
 e.electron.contextBridge={exposeInMainWorld:(_name,value)=>{api=value}};e.electron.ipcRenderer={invoke:async name=>{throw Error(failures[name])},on(){},removeListener(){}};e.load('preload.cjs');
 await assert.rejects(api.service('weather-search','x'),{message:'Chọn một thành phố.'});await assert.rejects(api.createWidget(),{message:'no'});await assert.rejects(api.openExternal('x'),{message:'Plain: text'});
});

function day(t,preferences,reader){
 const e=fake(t);delete process.env.FRI_TEST_MODE;fs.writeFileSync(e.at('inline-preferences.json'),JSON.stringify({automatic:true,login:false,mode:'typing',...preferences}));
 e.stubs.koffi={load:()=>({func:()=>()=>77})};e.readers=0;e.stubs['./inline-reader.cjs']={createReader:()=>{e.readers++;return {stop(){},query:reader}}};
 e.make=()=>{const day=e.load('inline-assistant.cjs').createInlineAssistant({store:{},changed(){},showCalendar(){}});t.after(()=>day.shutdown());return day};return e;
}

test('Day stays quiet while nothing changes',windowsOnly,async t=>{
 const e=day(t,{},async()=>({active:false})),a=e.make();a.open();await sleep(700);
 const settings=e.open('inline-settings.html')[0],sent=settings.sent.length,reads=e.app.loginReads;await sleep(1300);
 assert.equal(settings.sent.length,sent,'no message without a change');assert.equal(e.app.loginReads,reads,'the sign-in list is not read on every poll');
});

test('Day waits longer after each reader failure and recovers',windowsOnly,async t=>{
 let broken=true;const e=day(t,{},async()=>{if(broken)throw Error('blocked');return {active:false}}),a=e.make();a.open();await sleep(3000);
 assert.ok(e.readers>=2&&e.readers<=4,'reader processes started in 3 s: '+e.readers);
 const settings=e.open('inline-settings.html')[0];assert.match(settings.sent.at(-1)[1].error,/Day chưa đọc được/);broken=false;await until(()=>settings.sent.at(-1)[1].error==='','recovery');
});

test('Day starts its local text recognition again after one failure',windowsOnly,async t=>{
 let made=0;const e=day(t,{mode:'visible',ocr:true},async(_h,_n,o)=>({active:true,hwnd:'77',title:'Chat',process:'x',text:'',bounds:[0,0,100,100],width:100,height:100,...(o.capture?{png:'cA=='}:{})}));
 e.stubs['./inline-ocr.cjs']={createInlineOCR:async()=>{if(++made===1)throw Error('ENOSPC');return {detect:async()=>[],stop(){}}}};const a=e.make();a.open();
 await until(()=>made>=2,'second start');await until(()=>e.open('inline-settings.html')[0].sent.at(-1)[1].error==='','message withdrawn');
});

test('Day keeps the old preferences whole when they cannot be written',windowsOnly,async t=>{
 const e=day(t,{excluded:['Signal','KakaoTalk']},async()=>({active:false})),a=e.make(),write=fs.writeFileSync;a.open();await sleep(20);
 t.mock.method(fs,'writeFileSync',(file,...rest)=>{if(String(file).startsWith(e.at('inline-preferences.json')))throw Object.assign(Error('ENOSPC'),{code:'ENOSPC'});return write(file,...rest)});
 e.tray(/Tạm dừng/).item(/Tạm dừng/).click();assert.ok(e.tray(/Tiếp tục/),'the pause still applies now');
 const state=await e.invoke(e.open('inline-settings.html')[0],'fri:inline','state');assert.equal(state.paused,true);assert.match(state.error,/Chưa lưu được/);
 e.tray(/Tiếp tục/).item(/Tiếp tục/).click();await sleep(500);assert.match((await e.invoke(e.open('inline-settings.html')[0],'fri:inline','state')).error,/Chưa lưu được/,'reading a window does not hide it');
 assert.deepEqual(JSON.parse(fs.readFileSync(e.at('inline-preferences.json'),'utf8')).excluded,['Signal','KakaoTalk']);assert.deepEqual(fs.readdirSync(e.directory).filter(n=>n.endsWith('.pending')),[]);
});

test('Day’s label follows moved text, and the tray entry goes with it',windowsOnly,async t=>{
 const e=fake(t,{closeDelay:40});let text='',y=500;delete process.env.FRI_TEST_MODE;fs.writeFileSync(e.at('inline-preferences.json'),JSON.stringify({automatic:true,login:false,mode:'typing'}));e.stubs.koffi={load:()=>({func:()=>()=>77})};
 e.stubs['./inline-reader.cjs']={createReader:()=>({stop(){},query:async(_h,needle)=>({active:true,hwnd:'77',title:'Chat',process:'x',editable:true,controlId:'c1',caret:text.length,text,kind:'edit',rects:needle?[[300,y,200,20]]:[]})})};
 const a=e.load('inline-assistant.cjs').createInlineAssistant({store:{},changed(){},showCalendar(){}});t.after(()=>a.shutdown());const entry=()=>e.tray(/Xem gợi ý/).item(/Xem gợi ý/).enabled;
 await sleep(500);text='Họp nhóm ngày mai 10:00';await until(()=>e.open('inline-chip.html').length,'label');assert.equal(entry(),true);
 y=560;await sleep(900);assert.equal(e.open('inline-chip.html').length,1,'the label is still offered after the text moved');
 text='';await until(()=>!e.open('inline-chip.html').length);assert.equal(entry(),false);
});

test('a broken copy of a recognition model is replaced',async t=>{
 const e=fake(t),models=e.at('fri-ocr-models-v1');let sizes;fs.mkdirSync(models);fs.writeFileSync(path.join(models,'vie.traineddata.gz'),Buffer.from([0x1f,0x8b,8,0]));
 const real=code=>fs.statSync(path.join(path.dirname(require.resolve('@tesseract.js-data/'+code+'/package.json')),'4.0.0_best_int',code+'.traineddata.gz')).size;
 e.stubs['tesseract.js']={OEM:{},PSM:{},createWorker:async(_l,_o,{langPath})=>{sizes=['eng','vie'].map(c=>fs.statSync(path.join(langPath,c+'.traineddata.gz')).size);return {setParameters:async()=>{},recognize:async()=>({data:{text:'',blocks:[]}}),terminate:async()=>{}}}};
 await e.load('schedule-ocr.cjs').recognize(Buffer.from('x'),e.directory);assert.deepEqual(sizes,['eng','vie'].map(real));assert.deepEqual(fs.readdirSync(models).sort(),['eng.traineddata.gz','vie.traineddata.gz']);
});

function sources(t,page){
 const e=fake(t),load=e.electron.BrowserWindow.prototype.loadURL;e.stubs['./public-source.cjs']={validateSourceUrl:async u=>({url:new URL(u)}),readPublicDetails:async()=>({})};
 e.electron.BrowserWindow.prototype.loadURL=function(url){this.webContents.executeJavaScript=async()=>({...page});this.webContents.navigationHistory={canGoBack:()=>false};return load.call(this,url)};
 e.sources=e.load('source-browser.cjs');return e;
}
test('a sign-in that cannot be saved says so once, not every second',async t=>{
 const e=sources(t,{state:'ready',url:'https://lms.example.test/calendar/view.php?view=month',title:'Calendar',text:'Toán 09:00',links:[]});t.mock.method(safeStorage,'isAsyncEncryptionAvailable',async()=>false);
 const api=e.sources.createSourceBrowser({directory:e.directory}),opened=api.open('https://lms.example.test/calendar/view.php?view=month');await until(()=>e.dialogs.length);await sleep(2500);
 assert.equal(e.dialogs.length,1);e.windows[0].menu.find(i=>i.label==='Read this page').click();await until(()=>e.dialogs.length===2,'the person can still try again');api.close();await opened;
});
test('a site that hands over to another one saves a sign-in for both, with only its own cookies',async t=>{
 const e=sources(t,{state:'ready',url:'https://lms.example.test/x',title:'',text:'Toán 09:00',links:[]}),api=e.sources.createSourceBrowser({directory:e.directory}),opened=api.open('https://portal.example.test/');await until(()=>e.windows[0]?.menu);
 e.windows[0].options.webPreferences.session.cookies.get=async()=>[{name:'a',value:'1',domain:'lms.example.test',hostOnly:true,path:'/',secure:true},{name:'b',value:'2',domain:'portal.example.test',hostOnly:true,path:'/',secure:true},{name:'c',value:'3',domain:'.example.test',path:'/',secure:true},{name:'d',value:'4',domain:'other.test',path:'/',secure:true}];
 e.windows[0].menu.find(i=>i.label==='Read this page').click();await opened;
 const saved=origin=>JSON.parse(fs.readFileSync(path.join(e.directory,e.sources.partitionFor(origin).replace('persist:','')+'.cookies.encrypted'),'utf8').slice(5)).map(c=>c.name);
 assert.deepEqual((await api.list()).map(x=>x.origin),['https://portal.example.test','https://lms.example.test']);assert.deepEqual(saved('https://portal.example.test'),['a','b','c','d']);assert.deepEqual(saved('https://lms.example.test'),['a','c']);
});

test('the reader survives a process that dies while a question is written',async t=>{
 const e=fake(t),{EventEmitter}=require('node:events'),{PassThrough,Writable}=require('node:stream');
 e.stubs['node:child_process']={spawn:()=>Object.assign(new EventEmitter(),{stdin:new Writable({write(_chunk,_encoding,done){done(Object.assign(Error('write EPIPE'),{code:'EPIPE'}))}}),stdout:new PassThrough(),stderr:new PassThrough(),kill(){}})};
 // An unhandled stream error here would end the whole app, and fails this test.
 const reader=e.load('inline-reader.cjs').createReader();await assert.rejects(reader.query(),{code:'EPIPE'});await sleep(20);reader.stop();
});

test('Day skips one-time-code fields but not words that only contain those letters',()=>{
 const source=fs.readFileSync(path.join(__dirname,'inline-reader.ps1'),'utf8').match(/sensitive=current\.IsPassword \|\| Regex\.IsMatch\(current\.Name\?\?"",@"([^"]+)"/)[1],sensitive=new RegExp(source,'i');
 for(const name of ['Password','Mật khẩu','OTP','Enter OTP code','Verification code','one-time password'])assert.match(name,sensitive);
 for(const name of ['Hotpot party','Footprints','Tin nhắn','Message Laptop group'])assert.doesNotMatch(name,sensitive);
});

test('the widget shows what comes next, not a plan that is already over',async t=>{
 const {chromium}=require('../tests/node_modules/playwright'),browser=await chromium.launch();t.after(()=>browser.close());
 const html=fs.readFileSync(path.join(__dirname,'widget.html'),'utf8').replace('__SPOTIFY_LOGO__','""').replace(/<link[^>]+>/,''),tasks=[task('d','2030-01-05','00:00',{allDay:true,duration:1440}),task('a','2030-01-05','08:00'),task('b','2030-01-05','10:00'),task('c','2030-01-05','15:00')];
 for(const [now,shown] of [['08:10','Lịch a'],['09:00','Lịch b'],['12:00','Lịch c'],['16:00','Lịch d']]){
  const page=await browser.newPage();await page.clock.setFixedTime(new Date('2030-01-05T'+now+':00'));
  await page.setContent(html.replace('<script>',()=>'<script>window.friWidget={platform:"test",onState(){},read:async()=>('+JSON.stringify({state:calendar(tasks)})+'),spotify:async()=>({})};'));
  await page.waitForFunction(()=>document.querySelector('#count').textContent);assert.equal(await page.locator('#task').textContent(),shown,'at '+now);await page.close();
 }
});
test('pausing, locking or changing a setting during a read is not shown as an error',windowsOnly,async t=>{
 for(const [action,value] of [['pause'],['forget'],['lock'],['mode','visible'],['ocr',false]])await t.test(action,async t=>{
  let fail;const e=day(t,{},()=>new Promise((_resolve,reject)=>{fail=reject})),a=e.make();a.open();const settings=e.open('inline-settings.html')[0];await until(()=>fail,'a read in progress');
  if(action==='lock')e.electron.powerMonitor.emit('lock-screen');else await e.invoke(settings,'fri:inline',action,value);
  fail(Error('stopped'));await sleep(50);assert.equal(settings.sent.at(-1)[1].error,'');
 });
});

test('closing the meeting assistant keeps the chat windows chosen before',async t=>{
 const e=fake(t),file=e.at('meeting-window.json');fs.writeFileSync(file,JSON.stringify({sources:[{id:'window:1:0',label:'abc'}],paused:false}));
 const agent=e.load('meeting-agent.cjs').createMeetingAgent({showCalendar(){},review(){},isForeground:()=>false,prompt:async()=>({response:1})});t.after(()=>agent.shutdown());
 agent.open();e.open()[0].close();assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).sources.length,1);
});

test('on a Mac the Dock icon and the menu bring a closed calendar back',async t=>{
 // Only the platform name is replaced. Windows cannot flush a folder, so the store keeps the real one.
 const real=Object.getOwnPropertyDescriptor(process,'platform'),platform=process.platform;Object.defineProperty(process,'platform',{configurable:true,get:()=>/store\.cjs/.test(Error().stack)?platform:'darwin'});t.after(()=>Object.defineProperty(process,'platform',real));
 for(const kept of [true,false])await t.test(kept?'hidden behind a desktop widget':'really closed',async t=>{
  const e=fake(t);let menu;e.electron.Menu.setApplicationMenu=value=>{menu=value};e.electron.BrowserWindow.prototype.setVibrancy=()=>{};e.electron.BrowserWindow.prototype.setWindowButtonVisibility=()=>{};
  await e.start({state:kept?withWidget:calendar()});await until(()=>menu&&main(e)&&!main(e).webContents.loading);
  const close=async()=>{main(e).show();main(e).close();await until(()=>kept?!main(e).isVisible():!main(e),'closed')};
  await close();e.app.emit('activate');await until(()=>main(e)&&!main(e).webContents.loading,'Dock icon');if(kept)assert.equal(main(e).isVisible(),true);
  await close();menu.find(item=>item.label==='File').submenu[0].submenu[0].click();await until(()=>main(e)&&!main(e).webContents.loading,'File menu');
  if(kept){assert.equal(main(e).isVisible(),true);assert.deepEqual(main(e).sent.at(-1),['fri:command','schedule'])}else assert.equal(await e.invoke(main(e),'fri:take-start-action'),'schedule');
 });
});

test('Enter presses the focused button of Day’s editor and saves only from a field',async t=>{
 const {chromium}=require('../tests/node_modules/playwright'),{pathToFileURL}=require('node:url'),browser=await chromium.launch();t.after(()=>browser.close());
 for(const [selector,calls,open] of [['#cancel',['cancel'],false],['summary',[],true],['#event-title',['save'],false]]){
  const page=await browser.newPage();await page.addInitScript(()=>{window.calls=[];window.friInline={call:async action=>{calls.push(action);return action==='save'?{id:'x'}:true},onData:done=>{window.push=done}}});
  await page.goto(pathToFileURL(path.join(__dirname,'inline-editor.html')).href);await page.evaluate(()=>push({proposal:{title:'Họp nhóm',date:'2030-02-01',time:'19:00',duration:30,text:'mai 19h họp nhóm',language:'vi'}}));
  await page.locator(selector).focus();await page.keyboard.press('Enter');await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(()=>calls),calls,selector);assert.equal(await page.evaluate(()=>document.querySelector('details').open),open,selector);await page.close();
 }
});

test('errors shown inside the Vietnamese page are Vietnamese',()=>{
 const strange=[];
 for(const name of ['services','public-source','ai-import','document-text','source-browser','ocr','store'])for(const [,text] of fs.readFileSync(path.join(__dirname,name+'.cjs'),'utf8').matchAll(/Error\('([^']+)'/g))if(/^[\x20-\x7e]+$/.test(text)&&!/^(?:Unknown|Untrusted|Invalid|Incomplete) /.test(text))strange.push(name+': '+text);
 assert.deepEqual(strange,[]);
});
