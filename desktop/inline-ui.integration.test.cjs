'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {_electron}=require('../tests/node_modules/playwright');
test('Day forms remain usable with large text, dark mode and reduced motion',{skip:process.platform!=='win32',timeout:60000},async t=>{
 const out=path.resolve(__dirname,'test-results/inline-ui');fs.mkdirSync(out,{recursive:true});
 const profile=fs.mkdtempSync(path.join(out,'profile-'));fs.writeFileSync(path.join(profile,'usage-guide-read'),'isolated UI check');
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:profile,FRI_TEST_HIDDEN:'1'};delete env.ELECTRON_RUN_AS_NODE;
 const ea=await _electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env});
 t.after(async()=>{try{await ea.evaluate(({app})=>app.exit(0));await ea.close()}catch{}});
 const main=await ea.firstWindow();await main.waitForFunction(()=>!!window.FRI_PREVIEW);
 const capture=async(suffix,name)=>{const data=await ea.evaluate(async({BrowserWindow},suffix)=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith(suffix));return(await w.webContents.capturePage()).toPNG().toString('base64')},suffix);fs.writeFileSync(path.join(out,name),Buffer.from(data,'base64'))};
 const proposal=require('../preview/inline-capture.cjs').analyze('Hẹn họp nhóm ngày 18/12/2026 lúc 09h30');
 const rows=[];
 for(const theme of ['light','dark'])for(const zoom of [1,2]){
  await ea.evaluate(async({BrowserWindow,app,nativeTheme},{theme,zoom,proposal})=>{
   nativeTheme.themeSource=theme;
   const root=app.getAppPath();
   const w=new BrowserWindow({show:false,width:640,height:700,webPreferences:{preload:root+'/inline-preload.cjs',contextIsolation:true,sandbox:true,nodeIntegration:false}});
   await w.loadFile(root+'/inline-editor.html');w.webContents.setZoomFactor(zoom);w.webContents.send('fri:inline-data',{proposal});
  },{theme,zoom,proposal});
  const page=ea.windows().find(p=>p.url().endsWith('inline-editor.html'));
  await page.locator('#event-title').waitFor();await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
  assert.equal(await page.locator('details').getAttribute('open'),null);
  assert.equal(await page.locator('#preview-summary').count(),0);
  await page.locator('summary').click();assert.equal(await page.locator('#source').textContent(),proposal.text);
  const geometry=await page.evaluate(()=>{const save=document.getElementById('save').getBoundingClientRect();return{width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,saveTop:save.top,saveBottom:save.bottom,animation:getComputedStyle(document.querySelector('.inline-editor-panel')).animationName}});
  assert.equal(geometry.overflow,false);assert.ok(geometry.saveTop>=0&&geometry.saveBottom<=geometry.height);assert.equal(geometry.animation,'none');
  await page.locator('#event-title').fill('');assert.equal(await page.locator('#save').isDisabled(),true);await page.locator('#event-title').fill(proposal.title);
  await capture('inline-editor.html',`editor-${theme}-${zoom}x.png`);rows.push({theme,zoom,...geometry});
  await ea.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().filter(w=>w.webContents.getURL().endsWith('inline-editor.html')).forEach(w=>w.destroy()));
 }
 await main.evaluate(()=>window.friDesktop.openInlineAssistant());
 for(let n=0;n<40&&!ea.windows().some(p=>p.url().endsWith('inline-settings.html'));n++)await new Promise(r=>setTimeout(r,100));
 const settings=ea.windows().find(p=>p.url().endsWith('inline-settings.html'));await settings.locator('#enable').waitFor();
 for(const zoom of [1,2]){
  await ea.evaluate(({BrowserWindow},zoom)=>{const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('inline-settings.html'));w.setContentSize(760,900);w.webContents.setZoomFactor(zoom)},zoom);
  assert.equal(await settings.locator('.consent,.hint').count(),0);
  await settings.locator('summary').click();await settings.locator('#login').scrollIntoViewIfNeeded();
  assert.equal(await settings.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await capture('inline-settings.html',`settings-${zoom}x.png`);
 }
 fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({at:new Date().toISOString(),scope:'Actual packaged HTML in isolated Electron windows. Visual/layout checks; no third-party source or save transaction.',rows,settingsZoom:[1,2]},null,2));
});
