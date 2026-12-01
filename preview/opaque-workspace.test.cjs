const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium,webkit}=require('../tests/node_modules/playwright');
const {palettes}=require('../brand/palettes.cjs');
const rgb=hex=>'rgb('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')';

for(const [name,engine] of Object.entries({chromium,webkit}))test(name+' opaque workspace, palette changes and saved material choice',{timeout:120000},async t=>{
 const browser=await engine.launch();t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 await p.clock.setFixedTime(new Date('2026-12-01T09:15:00+07:00'));
 await p.goto(pathToFileURL(path.resolve(__dirname,'../FRI-liquid-glass.html')).href);
 await p.waitForFunction(()=>window.FRI_PREVIEW);
 assert.equal(await p.evaluate(()=>FRI_PREVIEW.getState().settings.glass),false);
 // An older default must migrate without discarding a single plan.
 const count=await p.evaluate(()=>{const s=FRI_PREVIEW.getState();s.settings.glass=true;delete s.settings.workspaceAppearance;localStorage.setItem('fri-liquid-preview-v1',JSON.stringify(s));return s.tasks.length});
 await p.reload();await p.waitForFunction(()=>window.FRI_PREVIEW);
 assert.equal(await p.evaluate(()=>FRI_PREVIEW.getState().tasks.length),count);
 assert.equal(await p.evaluate(()=>FRI_PREVIEW.getState().settings.glass),false);
 for(const palette of palettes)for(const mode of ['light','dark']){
  await p.evaluate(()=>FRI_COMMAND('settings'));
  await p.locator('#theme-mode').selectOption(mode);
  await p.locator('.palette-choice[data-palette="'+palette.id+'"]').click();
  await p.getByRole('button',{name:'Xong',exact:true}).click();
  const material=await p.locator('.main-material').evaluate(el=>{const s=getComputedStyle(el);return {bg:s.backgroundColor,opacity:s.opacity,blur:s.backdropFilter||s.webkitBackdropFilter,optics:document.documentElement.classList.contains('optics')}});
  assert.deepEqual(material,{bg:rgb(palette[mode].bg),opacity:'1',blur:'none',optics:false},palette.name+' '+mode);
 }
 // A high-contrast desktop behind the window must not alter main-space pixels.
 await p.evaluate(()=>document.fonts.ready);
 await p.locator('.desktop').evaluate(el=>{el.style.background='#ff00ff';el.querySelector('svg').style.display='none'});
 const bounds=await p.locator('.main-space').boundingBox();
 // Compare empty workspace pixels, excluding live widget progress and text rasterization.
 const clip={x:bounds.x+bounds.width-64,y:bounds.y+bounds.height-80,width:24,height:24};
 const before=await p.screenshot({clip,animations:'disabled'});
 await p.locator('.desktop').evaluate(el=>el.style.background='#00ff00');
 const after=await p.screenshot({clip,animations:'disabled'});
 assert(before.equals(after),'desktop colors do not bleed through the workspace');
 await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#glass-setting').check();
 await p.getByRole('button',{name:'Xong',exact:true}).click();await p.evaluate(()=>FRI_PREVIEW.flush());
 await p.reload();await p.waitForFunction(()=>window.FRI_PREVIEW);
 assert.equal(await p.evaluate(()=>FRI_PREVIEW.getState().settings.glass),true,'explicit opt-in survives reload');
 await p.evaluate(()=>FRI_COMMAND('settings'));await p.getByRole('button',{name:'Khôi phục giao diện',exact:true}).click();
 assert.equal(await p.locator('#glass-setting').isChecked(),false,'Restore look returns to opaque');
});
