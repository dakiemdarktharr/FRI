const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium,webkit}=require('../tests/node_modules/playwright');
const {palettes}=require('../brand/palettes.cjs');
const rgb=hex=>'rgb('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')';
for(const [name,engine] of Object.entries({chromium,webkit}))test(name+' sidebar separates every palette and retains expanded, compact and mobile actions',{timeout:90000},async t=>{
 const b=await engine.launch();t.after(()=>b.close());const p=await b.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://**/*',r=>r.abort());await p.goto(pathToFileURL(path.resolve(__dirname,'../FRI-liquid-glass.html')).href);await p.waitForFunction(()=>window.FRI_COMMAND);await p.evaluate(()=>document.fonts.ready);
 const output=path.resolve(__dirname,'../test-results/sidebar-0103');fs.mkdirSync(output,{recursive:true});
 for(const mode of ['light','dark'])for(const palette of palettes){
  await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#theme-mode').selectOption(mode);await p.locator('.palette-choice[data-palette="'+palette.id+'"]').click();await p.getByRole('button',{name:'Xong',exact:true}).click();
  const bg=await p.evaluate(()=>['#sidebar','.sidebar-tint','.main-material'].map(s=>getComputedStyle(document.querySelector(s)).backgroundColor));assert.deepEqual(bg,[rgb(palette[mode].sidebar),rgb(palette[mode].sidebar),rgb(palette[mode].bg)]);assert.notEqual(bg[0],bg[2]);
  assert.equal(await p.locator('#sidebar').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  if(name==='chromium')await p.screenshot({path:path.join(output,palette.id+'-'+mode+'.png')});
 }
 await p.locator('.sidebar-toggle').click();assert.equal(await p.locator('.sidebar-toggle').getAttribute('aria-expanded'),'false');assert((await p.locator('#sidebar').boundingBox()).width>=70);
 await p.locator('.brand-search').click();await p.locator('#search-input').fill('Coffee');await p.keyboard.press('Escape');assert.equal(await p.locator('#modal').isVisible(),false);
 await p.locator('#add-source').click();await p.locator('#source-intake').waitFor();await p.locator('[data-action=close-modal]').click();
 await p.locator('.sidebar-settings').click();await p.locator('#theme-mode').waitFor();await p.getByRole('button',{name:'Xong',exact:true}).click();
 await p.locator('.calendar-navigation [data-view=month]').click();assert.equal(await p.locator('#calendar-view').inputValue(),'month');
 await p.screenshot({path:path.join(output,name+'-compact.png')});
 await p.locator('.sidebar-toggle').focus();await p.keyboard.press('Enter');assert.equal(await p.locator('.sidebar-toggle').getAttribute('aria-expanded'),'true');
 await p.setViewportSize({width:390,height:844});await p.locator('.titlebar-toggle').click();assert.equal(await p.locator('#sidebar').evaluate(e=>e.inert),false);
 await p.locator('.brand-search').click();await p.locator('#search-input').waitFor();await p.keyboard.press('Escape');await p.locator('.mobile-close').click();assert.equal(await p.locator('#sidebar').evaluate(e=>e.inert),true);
 await p.locator('.titlebar-toggle').click();await p.screenshot({path:path.join(output,name+'-mobile.png')});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
});
