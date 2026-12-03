'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {_electron}=require('../tests/node_modules/playwright');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('Day detects a remounted external composer with zero FRI windows',{skip:process.platform!=='win32',timeout:150000},async t=>{
 const out=path.resolve(__dirname,'test-results/inline-background');fs.mkdirSync(out,{recursive:true});
 const profile=fs.mkdtempSync(path.join(out,'profile-')),externalProfile=fs.mkdtempSync(path.join(out,'external-'));
 fs.writeFileSync(path.join(profile,'usage-guide-read'),'isolated regression');
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:profile,FRI_TEST_HIDDEN:'1'};delete env.ELECTRON_RUN_AS_NODE;
 const ea=await _electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env});
 let sourceApp;const reader=require('./inline-reader.cjs').createReader();
 t.after(async()=>{reader.stop();for(const target of [sourceApp,ea]){if(target)try{await target.evaluate(({app})=>app.exit(0));await target.close()}catch{}}});
 const wait=async suffix=>{for(let n=0;n<100;n++){const page=ea.windows().find(p=>p.url().endsWith(suffix));if(page)return page;await pause(150)}throw Error('Missing '+suffix)};
 const main=await wait('index.html');await main.waitForFunction(()=>!!window.FRI_PREVIEW);
 await main.evaluate(()=>window.friDesktop.openInlineAssistant());const settings=await wait('inline-settings.html');
 await settings.locator('#login').uncheck();await settings.locator('#enable').click();await settings.locator('#status').filter({hasText:'Đang tự nhận diện'}).waitFor();
 const mainClosed=main.waitForEvent('close'),settingsClosed=settings.waitForEvent('close');
 await ea.evaluate(({BrowserWindow})=>{for(const w of BrowserWindow.getAllWindows())w.close()});await Promise.all([mainClosed,settingsClosed]);
 assert.equal(await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),0);
 const sourceEnv={...process.env,FRI_EXTERNAL_PROFILE:externalProfile};delete sourceEnv.ELECTRON_RUN_AS_NODE;delete sourceEnv.FRI_TEST_MODE;
 // Do not force accessibility on the external app. The real UIA client must
 // request the provider, as it does for an ordinary Chromium/Electron app.
 sourceApp=await _electron.launch({executablePath:require('electron'),args:[path.resolve(__dirname,'../tests/fixtures/day-external-editor.cjs')],env:sourceEnv});
 const source=await sourceApp.firstWindow();await source.locator('#compose').click();
 const friPid=await ea.evaluate(()=>process.pid),sourcePid=await sourceApp.evaluate(()=>process.pid);assert.notEqual(friPid,sourcePid);
 const probe=()=>reader.query(0,'',{typedOnly:true,ownProcess:friPid});
 let before;
 console.log('Bring External composer regression to the foreground for the UIA check');
 for(let n=0;n<120;n++){before=await probe();if(before.processId===sourcePid&&before.editable&&before.caret===0)break;await pause(500)}
 assert.equal(before.processId,sourcePid,'external source must be foreground');assert.equal(before.editable,true);
 assert.ok(['','Message'].includes(before.text),'Chromium may expose the accessible name for an empty contenteditable');
 await pause(1900);assert.equal(await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),0,'no hidden settings/calendar renderer while typing');
 const clause='ngày mai 10:00 hợp nhé',prefix='Chào bạn. ';
 await source.locator('#compose').pressSequentially(prefix+clause,{delay:45});
 const after=await probe();assert.notEqual(after.controlId,before.controlId,'fixture must replace the physical UIA node');
 fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify({before,after},null,2));
 assert.equal(after.editSessionId,before.editSessionId,'same named editor and live parent keep the edit baseline');
 assert.ok(await source.evaluate(()=>window.fixture.replacements)>10);
 let chip=await wait('inline-chip.html');await chip.locator('#label').filter({hasText:'Thêm vào Fri'}).waitFor();
 const range=await reader.query(after.hwnd,clause,{typedOnly:true,ownProcess:friPid,expectedControl:after.controlId,rangeStart:prefix.length});
 assert.ok(range.rects.length,'current physical node provides exact geometry');
 const wrong=await reader.query(after.hwnd,clause,{typedOnly:true,ownProcess:friPid,expectedControl:before.controlId,rangeStart:prefix.length});assert.deepEqual(wrong.rects,[],'old physical node can never authorize a highlight');
 const geometry=await source.locator('#compose').evaluate((el,{prefix,clause})=>{const r=el.getBoundingClientRect(),c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(el).font;return{x:r.x+15+c.measureText(prefix).width,width:c.measureText(clause).width}},{prefix,clause});
 const bounds=await sourceApp.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].getContentBounds());
 const overlay=await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('468e94'))?.getBounds());
 assert.ok(overlay);assert.ok(Math.abs(overlay.x-bounds.x-geometry.x)<3);assert.ok(Math.abs(overlay.width-geometry.width)<3);
 assert.equal(await sourceApp.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFocused()),true,'suggestion must not steal source focus');
 await pause(31000);assert.equal(chip.isClosed(),false,'an unchanged visible draft does not time out before confirmation');
 await chip.locator('#add').click();const editor=await wait('inline-editor.html');await editor.locator('#time').waitFor();
 assert.equal(await editor.locator('#source').textContent(),clause);assert.equal(await editor.locator('#time').inputValue(),'10:00');
 await editor.locator('#save').click();await editor.locator('#success').waitFor({state:'visible'});await pause(1400);
 const repeatedTimings=[];
 for(const sentence of [prefix+clause,'Meet new project tomorrow at 3 pm',prefix+clause]){
  await sourceApp.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].focus());
  await source.locator('#compose').fill('');await pause(400);
  await source.locator('#compose').pressSequentially(sentence,{delay:20});const lastInputAt=Date.now();
  chip=await wait('inline-chip.html');await chip.locator('#label').waitFor();repeatedTimings.push(Date.now()-lastInputAt);
  await chip.locator('#add').click();const next=await wait('inline-editor.html');await next.locator('#event-title').waitFor();
  assert.equal(await next.locator('#source').textContent(),sentence===prefix+clause?clause:sentence);
  await next.locator('#cancel').click();await pause(700);
  assert.equal(ea.windows().some(p=>p.url().endsWith('inline-chip.html')),false,'unchanged cancelled draft stays dismissed');
 }
 await sourceApp.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].focus());
 // A conversation switch replaces the parent. Its pre-existing draft must not
 // be interpreted as newly authored text just because its input has the same ID.
 await source.evaluate(()=>window.fixture.switchConversation('Meet old project on 12/12/2026 at 3 pm'));
 await pause(2200);const switched=await probe();assert.notEqual(switched.editSessionId,after.editSessionId);
 assert.equal(await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),0,'new conversation history does not produce a hint');
 await ea.evaluate(({app})=>app.emit('second-instance',{},[]));const reopened=await wait('index.html');await reopened.waitForFunction(()=>!!window.FRI_PREVIEW);
 const saved=(await reopened.evaluate(()=>window.friDesktop.loadState())).state.tasks;
 assert.equal(saved.length,1);assert.equal(saved[0].title,'Họp');assert.equal(saved[0].time,'10:00');
 fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({at:new Date().toISOString(),friPid,sourcePid,initialFriWindows:0,externalForcedAccessibility:false,physicalNodeChanged:true,stableEditorSession:true,geometry,overlay,repeatedTimings,checks:['enable-once','close-all-FRI-windows','separate-source-process','editor-remount-per-input','exact-current-node-only-geometry','no-focus-steal','confirm-save-without-calendar','repeat-identical-after-save','different-message-after-cancel','repeat-identical-after-cancel','different-parent-resets-baseline','old-draft-not-a-suggestion','reopen-keeps-event']},null,2));
});
