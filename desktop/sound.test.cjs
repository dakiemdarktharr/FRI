const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{_electron:electron}=require('../tests/node_modules/playwright');
const {readUsageGuide}=require('./scripts/read-usage-guide.cjs');
test('sound mute is encrypted, shared with widget, and kept across process restart',{timeout:90000},async()=>{
 const data=fs.mkdtempSync(path.join(__dirname,'test-results/sound-')),env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_HIDDEN:'1',FRI_TEST_USER_DATA:data};delete env.ELECTRON_RUN_AS_NODE;
 const launch=()=>electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env,timeout:20000});let app=await launch();
 try{
  let p=await app.firstWindow();await readUsageGuide(p);await p.waitForFunction(()=>window.FRI_COMMAND);await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#sound-setting').uncheck();await p.waitForFunction(()=>FRI_PREVIEW.getState().settings.sounds===false);
  await p.locator('[data-action=close-modal]').last().click();const selecting=app.waitForEvent('window');await p.evaluate(()=>friDesktop.createWidget());const selector=await selecting;await selector.waitForLoadState();const adding=app.waitForEvent('window');await selector.keyboard.press('Enter').catch(e=>{if(!selector.isClosed())throw e});const widget=await adding;await widget.waitForFunction(()=>window.FriSound?.enabled===false);
  await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#sound-setting').check();await widget.waitForFunction(()=>FriSound.enabled===true);
  await widget.evaluate(()=>{window.heard=[];addEventListener('fri:sound',e=>heard.push(e.detail.cue))});await widget.locator('#options').click();assert((await widget.evaluate(()=>heard)).includes('click'));
  await p.locator('#sound-setting').uncheck();await widget.waitForFunction(()=>FriSound.enabled===false);await widget.evaluate(()=>friWidget.action('remove'));await p.waitForFunction(async()=>(await friDesktop.loadState()).state.settings.desktopWidgets.length===0);await app.close();app=await launch();p=await app.firstWindow();await p.waitForFunction(()=>window.FRI_COMMAND);assert.equal(await p.evaluate(()=>FriSound.enabled),false);
 }finally{await app.close()}
});
