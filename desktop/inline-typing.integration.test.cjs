'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {_electron}=require('../tests/node_modules/playwright');
test('Windows UIA: typed clause survives calendar close, exact span, confirmation and hidden relaunch',{skip:process.platform!=='win32',timeout:180000},async t=>{
 const out=path.resolve(__dirname,'test-results/inline-typing');fs.mkdirSync(out,{recursive:true});const profile=fs.mkdtempSync(path.join(out,'profile-'));fs.writeFileSync(path.join(profile,'usage-guide-read'),'isolated verification');
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:profile};delete env.ELECTRON_RUN_AS_NODE;
 const launch=extra=>_electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:[...(process.env.FRI_TEST_EXE?[]:[__dirname]),'--force-renderer-accessibility',...extra],env});
 const loginName='FRI-test-'+path.basename(profile);
 let ea=await launch([]);t.after(async()=>{try{await ea.evaluate(({app},name)=>app.setLoginItemSettings({openAtLogin:false,name}),loginName)}catch{}try{await ea.evaluate(({app})=>app.exit(0))}catch{}try{await ea.close()}catch{}});
 const wait=async name=>{for(let i=0;i<100;i++){const page=ea.windows().find(p=>p.url().endsWith(name));if(page)return page;await new Promise(r=>setTimeout(r,200))}throw Error('Missing window '+name)};
 let main=await wait('index.html');await main.waitForFunction(()=>!!window.FRI_PREVIEW);
 await main.evaluate(()=>window.friDesktop.openInlineAssistant());
 const settings=await wait('inline-settings.html');await settings.locator('#enable').click();
 await settings.locator('#status').filter({hasText:'Đang tự nhận diện'}).waitFor();
 const login=await ea.evaluate(({app})=>app.getLoginItemSettings({args:app.isPackaged?['--day-background']:[app.getAppPath(),'--day-background']}));
 assert.equal(login.launchItems.some(item=>item.name===loginName&&item.enabled),true,'one-time enable registers hidden login startup');
 await ea.evaluate(async({BrowserWindow})=>{
  const source=new BrowserWindow({x:50,y:30,width:1200,height:960,title:'Day test typing',alwaysOnTop:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  source.removeMenu();
  await source.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<meta charset="utf-8"><title>Day test typing</title><style>body{font:20px Arial;padding:45px;background:#fff;color:#173c43}textarea{font:20px/1.5 Arial;width:1020px;height:150px;padding:14px}p{margin-bottom:55px;color:#526b70}.note{font-size:16px;margin:10px 0}</style><h2>Day · Lời hẹn đang gõ</h2><p class="note">Cửa sổ thử nghiệm · nhận diện UIA và lưu lịch thật · không phải Docs/Sheets</p><p>Meet old team on 12/12/2026 at 3 pm</p><textarea aria-label="Message"></textarea><p class="note">Lịch Fri đã đóng. Day vẫn nhận diện — bạn chỉ cần xác nhận.</p><script>document.querySelector("textarea").addEventListener("input",e=>document.title="Day test typing · "+e.target.value.slice(0,24))</script>'));
  BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='app://fri/index.html').close();source.focus();
 });
 const source=ea.windows().find(p=>p.url().startsWith('data:text/html'));await source.locator('textarea').click();await new Promise(r=>setTimeout(r,2600));
 const reader=require('./inline-reader.cjs').createReader();t.after(()=>reader.stop());
 const appPid=await ea.evaluate(()=>process.pid);
 const probe=()=>reader.query(0,'',{typedOnly:true,ownProcess:appPid,testFixture:true});
 console.log('Waiting for foreground: Day test typing');let observation;
 for(let i=0;i<60;i++){observation=await probe();if(i===0)console.log('Foreground gate',{appPid,launcherPid:ea.process().pid,active:observation.active,blocked:observation.blocked,kind:observation.kind,fixture:observation.title==='Day test typing'});if(observation.title==='Day test typing')break;await new Promise(r=>setTimeout(r,1000))}
 assert.equal(observation.title==='Day test typing',true,'bring the isolated typing fixture to the foreground before this interactive test');
 await new Promise(r=>setTimeout(r,2000));
 let recorder,recorded;
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 if(process.env.FRI_RECORD_TYPING==='1'){
  const output=path.resolve(__dirname,'../output/day-typing-demo');fs.mkdirSync(output,{recursive:true});
  recorder=require('node:child_process').spawn('C:/msys64/mingw64/bin/ffmpeg.exe',['-y','-f','gdigrab','-framerate','30','-offset_x','50','-offset_y','30','-video_size','1200x960','-i','desktop','-an','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',path.join(output,'FRI-Day-typing-in-action.mp4')],{windowsHide:true,stdio:['pipe','ignore','pipe']});
  recorded=new Promise((resolve,reject)=>{recorder.on('error',reject);recorder.on('close',code=>code===0?resolve():reject(Error('Recorder '+code)))});recorder.stderr.resume();
  t.after(async()=>{if(recorder){recorder.stdin.write('q');await recorded}});await pause(1700);
 }
 assert.equal(ea.windows().some(p=>p.url().endsWith('inline-chip.html')),false,'history is not a proposal');
 const relative=process.env.FRI_TEST_RELATIVE==='1',prefix='Nội dung trước không phải lịch. ',clause=relative?'ngày mai 10:00 hợp nhé':'Hẹn họp thiết kế ngày 09/12/2026 lúc 15h30';
 const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const expectedDate=relative?[tomorrow.getFullYear(),String(tomorrow.getMonth()+1).padStart(2,'0'),String(tomorrow.getDate()).padStart(2,'0')].join('-'):'2026-12-09',expectedTitle=relative?'Họp':'họp thiết kế',expectedTime=relative?'10:00':'15:30';
 await source.locator('textarea').pressSequentially(prefix+clause,{delay:35});
 let chip=await wait('inline-chip.html');await chip.locator('#label').filter({hasText:'Thêm vào Fri'}).waitFor();
 const geometry=await ea.evaluate(async({BrowserWindow},clause)=>{
  const source=BrowserWindow.getAllWindows().find(w=>w.title.startsWith('Day test typing'));const bounds=source.getContentBounds();
  const pos=await source.webContents.executeJavaScript(`(()=>{const el=document.querySelector('textarea'),r=el.getBoundingClientRect(),c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(el).font;return {x:r.x+15+c.measureText('Nội dung trước không phải lịch. ').width,y:r.y,w:c.measureText(${JSON.stringify(clause)}).width,h:r.height}})()`);
  const overlay=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('468e94'));
  return {bounds,pos,overlay:overlay?.getBounds(),focused:source.isFocused()};
 },clause);
 assert.equal(geometry.focused,true);assert.ok(geometry.overlay);assert.ok(geometry.overlay.y>=geometry.bounds.y+geometry.pos.y);
 assert.ok(Math.abs(geometry.overlay.x-geometry.bounds.x-geometry.pos.x)<3,'highlight starts after unrelated sentence');
 assert.ok(Math.abs(geometry.overlay.width-geometry.pos.w)<3,'highlight ends at appointment boundary');
 if(!recorder){
  await ea.evaluate(async({BrowserWindow},rect)=>{
   const cover=new BrowserWindow({...rect,show:false,frame:false,focusable:false,alwaysOnTop:true,title:'Day test obstruction',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
   await cover.loadURL('data:text/html,<title>Day test obstruction</title><body style="background:white">Covered source</body>');cover.setAlwaysOnTop(true,'screen-saver');cover.showInactive();
  },geometry.overlay);
  await pause(2300);assert.equal(ea.windows().some(p=>p.url().endsWith('inline-chip.html')),false,'occluded text withdraws the suggestion even while the source retains focus');
  await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.title==='Day test obstruction').destroy());
  chip=await wait('inline-chip.html');
 }
 await chip.screenshot({path:path.join(out,'label.png')});
 assert.equal(await source.locator('textarea').evaluate(el=>el.selectionStart===el.selectionEnd),true);
 if(recorder)await pause(3500);
 await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('inline-chip.html')).focus());
 await pause(1800);assert.equal(chip.isClosed(),false,'explicit focus on label survives reader polling for assistive access');
 await chip.locator('#add').click();const editor=await wait('inline-editor.html');await editor.locator('#time').waitFor();
 assert.equal(await editor.locator('#source').textContent(),clause);assert.equal(await editor.locator('#event-title').inputValue(),expectedTitle);assert.equal(await editor.locator('#date').inputValue(),expectedDate);assert.equal(await editor.locator('#time').inputValue(),expectedTime);
 if(relative)assert.match(await editor.locator('#date').getAttribute('aria-description'),/lúc soạn/);
 const actionBounds=await editor.locator('#save').evaluate(el=>{const r=el.getBoundingClientRect();return{bottom:r.bottom,height:innerHeight}});assert.ok(actionBounds.bottom<=actionBounds.height,'confirm action is visible without scrolling');
 await editor.screenshot({path:path.join(out,'confirm.png')});if(recorder)await pause(4500);await editor.locator('#save').click();await editor.locator('#success').waitFor({state:'visible'});
 if(recorder){await pause(800);recorder.stdin.write('q');await recorded;recorder=null;}
 assert.equal(main.isClosed(),true,'calendar renderer is released after durable flush');
 await ea.evaluate(({app})=>app.emit('second-instance',{},[]));main=await wait('index.html');await main.waitForFunction(()=>!!window.FRI_PREVIEW);
 const saved=await main.evaluate(()=>window.friDesktop.loadState());assert.equal(saved.state.tasks.length,1);assert.equal(saved.state.tasks[0].title,expectedTitle);
 await ea.evaluate(({app})=>app.quit());await ea.close();ea=await launch(['--day-background']);
 await new Promise(r=>setTimeout(r,1500));
 assert.equal(await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.webContents.getURL()==='app://fri/index.html')),false,'login launch does not create a calendar renderer');
 await ea.evaluate(({app})=>app.emit('second-instance',{},[]));main=await wait('index.html');await main.waitForFunction(()=>!!window.FRI_PREVIEW);
 const reloaded=await main.evaluate(()=>window.friDesktop.loadState());assert.equal(reloaded.state.tasks[0].id,saved.state.tasks[0].id);
 assert.equal(JSON.parse(fs.readFileSync(path.join(profile,'inline-preferences.json'))).automatic,true);
 fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({at:new Date().toISOString(),scope:'Actual Windows UIA reader against isolated editable Electron fixture; not third-party messaging app',checks:['one-time-enable','real-login-registry-entry-isolated-name','no-history-read','typed-clause-no-selection','source-title-changes-during-typing','close-calendar-retains-Day','nonactivating-label','exact-highlight-start-and-end','clause-only-confirmation','durable-save','hidden-relaunch'],geometry,occlusionChecked:!process.env.FRI_RECORD_TYPING,relativeDraft:relative,recorded:process.env.FRI_RECORD_TYPING==='1'},null,2));
});
