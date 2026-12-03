'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {_electron}=require('../tests/node_modules/playwright');

test('Day keeps durable storage while the calendar renderer closes and starts without a window',{skip:process.platform!=='win32',timeout:60000},async t=>{
 const out=path.resolve(__dirname,'test-results/inline-lifecycle');fs.mkdirSync(out,{recursive:true});
 const profile=fs.mkdtempSync(path.join(out,'profile-'));
 fs.writeFileSync(path.join(profile,'usage-guide-read'),'isolated lifecycle test');
 // Paused monitoring avoids inspecting the user's foreground app during this test.
 fs.writeFileSync(path.join(profile,'inline-preferences.json'),JSON.stringify({automatic:true,paused:true,login:false,mode:'typing'}));
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_HIDDEN:'1',FRI_TEST_USER_DATA:profile};delete env.ELECTRON_RUN_AS_NODE;
 const launch=extra=>_electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:[...(process.env.FRI_TEST_EXE?[]:[__dirname]),...extra],env});
 let ea=await launch([]);t.after(async()=>{try{await ea.evaluate(({app})=>app.exit(0))}catch{}try{await ea.close()}catch{}});
 const calendar=async()=>{for(let i=0;i<100;i++){const page=ea.windows().find(p=>p.url()==='app://fri/index.html');if(page){await page.waitForFunction(()=>!!window.FRI_PREVIEW);return page}await new Promise(r=>setTimeout(r,100))}throw Error('Calendar did not open')};
 let page=await calendar();
 // Hold a real pending encrypted write behind flush: closing must await it.
 await page.evaluate(()=>{const original=window.FRI_PREVIEW.flush;window.FRI_PREVIEW.flush=async()=>{
  await original();await new Promise(r=>setTimeout(r,450));const base=(await window.friDesktop.loadState()).state,next=structuredClone(base);
  next.tasks.push({id:'day-lifecycle-proof',title:'Synthetic pending calendar edit',date:'2030-12-09',time:'15:30',duration:30,category:'Work',location:'',notes:'',done:false});
  await window.friDesktop.saveState(base,next);
 }});
 const closed=page.waitForEvent('close');await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL()==='app://fri/index.html').close());await closed;
 assert.equal(await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),0,'closing releases the calendar renderer, not just hides it');
 assert.ok(fs.existsSync(path.join(profile,'calendar.v1.encrypted')));
 assert.equal(fs.readFileSync(path.join(profile,'calendar.v1.encrypted')).includes(Buffer.from('Synthetic pending calendar edit')),false);
 await ea.evaluate(({app})=>app.emit('second-instance',{},[]));page=await calendar();
 let saved=await page.evaluate(()=>window.friDesktop.loadState());assert.equal(saved.state.tasks.filter(t=>t.id==='day-lifecycle-proof').length,1);
 await ea.evaluate(({app})=>app.quit());await ea.close();
 ea=await launch(['--day-background']);await ea.evaluate(({app})=>app.whenReady());await new Promise(r=>setTimeout(r,800));
 assert.equal(await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),0,'login does not create a hidden calendar renderer');
 await ea.evaluate(({app})=>app.emit('second-instance',{},['--day-background']));assert.equal(await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),0);
 await ea.evaluate(({app})=>app.emit('second-instance',{},[]));page=await calendar();
 saved=await page.evaluate(()=>window.friDesktop.loadState());assert.equal(saved.state.tasks[0].id,'day-lifecycle-proof');
 const quit=ea.waitForEvent('close');await ea.evaluate(({app})=>app.quit()).catch(()=>{});await quit;
 fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({at:new Date().toISOString(),checks:['pending-encrypted-write-before-close','zero-calendar-renderers-after-close','Day-process-survives','reopen-keeps-event','hidden-login-without-renderer','background-second-instance-stays-hidden','explicit-quit-terminates'],scope:'Isolated Windows profile; monitoring paused, no foreground interaction'},null,2));
});
