const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {_electron}=require('../tests/node_modules/playwright');
const {readUsageGuide}=require('./scripts/read-usage-guide.cjs');

test('widget corners retain antialiased alpha after movement, resize and palette changes',{timeout:90000},async t=>{
 const output=path.join(__dirname,'test-results');fs.mkdirSync(output,{recursive:true});
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_HIDDEN:'1',FRI_TEST_USER_DATA:fs.mkdtempSync(path.join(output,'compositor-'))};delete env.ELECTRON_RUN_AS_NODE;
 const app=await _electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env});t.after(()=>app.close());
 const main=await app.firstWindow();await readUsageGuide(main);await main.waitForFunction(()=>window.FRI_PREVIEW);
 const selecting=app.waitForEvent('window');await main.evaluate(()=>friDesktop.createWidget());const select=await selecting;await select.waitForLoadState();
 const creating=app.waitForEvent('window');await select.keyboard.press('Enter').catch(e=>{if(!select.isClosed())throw e});const widget=await creating;await widget.locator('#options').waitFor();
 const capture=()=>app.evaluate(async({BrowserWindow})=>{
  const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/widget.html'));
  const img=await w.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true}),{width,height}=img.getSize(),pixels=img.toBitmap();
  const alpha=(x,y)=>pixels[(y*width+x)*4+3],corners=[[0,0],[width-1,0],[0,height-1],[width-1,height-1]].map(([x,y])=>alpha(x,y));
  let partial=0,blackFringe=0;
  for(let y=0;y<35;y++)for(let x=0;x<35;x++){const i=(y*width+x)*4,a=pixels[i+3];if(a>0&&a<255){partial++;if(pixels[i]+pixels[i+1]+pixels[i+2]===0)blackFringe++}}
  return {corners,partial,blackFringe,center:alpha(width>>1,height>>1),png:img.toPNG().toString('base64')};
 });
 const palettes=require('../brand/palettes.cjs').palettes;
 for(const palette of palettes)for(const theme of ['light','dark']){
  await widget.evaluate(({palette,theme})=>{document.documentElement.dataset.theme=theme;FriPalettes.apply(palette,theme)},{palette:palette.id,theme});
  await widget.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const result=await capture();assert.deepEqual(result.corners,[0,0,0,0],palette.id+' '+theme);assert(result.partial>12,'curved edge is antialiased');assert.equal(result.blackFringe,0,'no black fringe');assert.equal(result.center,255,'content remains opaque');
 }
 for(const b of [{x:120,y:120,width:240,height:170},{x:460,y:310,width:620,height:560},{x:300,y:200,width:360,height:280}]){
  await widget.evaluate(b=>friWidget.bounds(b),b);await widget.waitForFunction(b=>innerWidth===b.width&&innerHeight===b.height,b);
  const result=await capture();assert.deepEqual(result.corners,[0,0,0,0]);assert(result.partial>12);assert.equal(result.center,255);fs.writeFileSync(path.join(output,`compositor-${b.width}x${b.height}.png`),Buffer.from(result.png,'base64'));
 }
});
