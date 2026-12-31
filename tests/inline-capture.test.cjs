'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../website/public');let server,url;
before(async()=>{server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://local').pathname),file=path.resolve(root,'.'+name+(name.endsWith('/')?'index.html':''));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}try{const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2'};res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file))}catch{res.writeHead(404).end()}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));url='http://127.0.0.1:'+server.address().port+'/app/classic/'});
after(()=>server?.close());
for(const [name,engine] of Object.entries({chromium,webkit}))test(name+': recognize, confirm, durable save, duplicate and overlap protection',async()=>{
 const browser=await engine.launch(),context=await browser.newContext({timezoneId:'Asia/Ho_Chi_Minh',locale:'vi-VN'});try{
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'#fri-capture='+encodeURIComponent('Hẹn họp nhóm ngày 07/12/2026 lúc 14h30'));
  await page.locator('#inline-title').waitFor();assert.equal(await page.locator('#inline-title').inputValue(),'họp nhóm');assert.equal(await page.locator('#inline-date').inputValue(),'2026-12-07');assert.equal(await page.locator('#inline-time').inputValue(),'14:30');
  await page.locator('#inline-submit').click();await page.waitForFunction(()=>window.FRI_PREVIEW.getState().tasks.length===1);await page.reload();await page.waitForFunction(()=>window.FRI_PREVIEW?.getState().tasks.length===1);
  for(const title of ['họp nhóm','Họp trùng giờ']){
   await page.getByRole('button',{name:'Sửa',exact:true}).click();await page.getByRole('menuitem',{name:'Công cụ lập kế hoạch',exact:true}).click();await page.getByRole('menuitem',{name:'Day · Nhận lịch từ văn bản',exact:true}).click();
   await page.locator('#inline-text').fill('Hẹn họp nhóm ngày 07/12/2026 lúc 14h30');await page.locator('.inline-small-label').click();await page.locator('#inline-title').fill(title);await page.locator('#inline-submit').click();
   if(title==='Họp trùng giờ'){await page.locator('#inline-overlap-wrap').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>window.FRI_PREVIEW.getState().tasks.length),1);await page.locator('#inline-confirm-overlap').check();await page.locator('#inline-submit').click();await page.waitForFunction(()=>window.FRI_PREVIEW.getState().tasks.length===2)}
   else await page.locator('#inline-submit').waitFor({state:'hidden'});
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
test('small-label form: 320–1440 px, actual theme and larger text, relative date and reschedule confirmation',async()=>{
 const browser=await chromium.launch();try{
  for(const width of [320,390,768,1440])for(const colorScheme of ['light','dark']){
   const context=await browser.newContext({viewport:{width,height:800},colorScheme});const page=await context.newPage();
   await page.goto(url);await page.waitForFunction(()=>window.FRI_PREVIEW);
   await page.evaluate(()=>FRI_COMMAND('settings'));await page.locator('#theme-mode').selectOption(colorScheme);await page.locator('#text-setting').check();await page.getByRole('button',{name:'Xong',exact:true}).click();
   assert.equal(await page.locator('html').getAttribute('data-theme'),colorScheme);
   await page.getByRole('button',{name:'Sửa',exact:true}).click();await page.getByRole('menuitem',{name:'Công cụ lập kế hoạch',exact:true}).click();await page.getByRole('menuitem',{name:'Day · Nhận lịch từ văn bản',exact:true}).click();
   await page.locator('#inline-text').fill('hay đổi sang thứ 2 làm tiếp bài này');
   await page.locator('.inline-small-label').click();assert.equal(await page.locator('#inline-date').inputValue(),'');assert.equal(await page.locator('#inline-submit').isDisabled(),true);
   await page.locator('#inline-date').fill('2026-12-07');await page.locator('#inline-time').fill('14:00');assert.equal(await page.locator('#inline-submit').isDisabled(),true);await page.locator('#inline-confirm-new').check();assert.equal(await page.locator('#inline-submit').isDisabled(),false);
   const overflow=await page.locator('#inline-form').evaluate(form=>{const r=form.getBoundingClientRect();return{left:r.left,right:r.right,width:innerWidth,scroll:form.scrollWidth,client:form.clientWidth}});assert.ok(overflow.left>=0&&overflow.right<=overflow.width+1&&overflow.scroll<=overflow.client+1,JSON.stringify(overflow));
   fs.mkdirSync(path.join(__dirname,'test-results/inline'),{recursive:true});await page.screenshot({path:path.join(__dirname,`test-results/inline/web-${width}-${colorScheme}.png`)});await context.close();
  }
 }finally{await browser.close()}
});
test('a plan handed to the new calendar opens as an unsaved draft and is saved once',async()=>{
 const browser=await chromium.launch(),context=await browser.newContext({timezoneId:'Asia/Ho_Chi_Minh',locale:'vi-VN',viewport:{width:1360,height:800},reducedMotion:'reduce'});try{
  const page=await context.newPage(),errors=[],field=name=>page.locator('#edit [name='+name+']');page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url.replace('/classic/','/')+'#fri-capture='+encodeURIComponent('Hẹn họp nhóm ngày 07/12/2026 lúc 14h30'));
  await field('title').waitFor();assert.equal(await field('title').inputValue(),'họp nhóm');assert.equal(await field('date').inputValue(),'2026-12-07');assert.equal(await field('time').inputValue(),'14:30');
  assert.equal(new URL(page.url()).hash,'','the sentence leaves the address');
  await page.locator('#edit [type=submit]').click();await field('title').waitFor({state:'hidden'});
  await page.goto(url);await page.waitForFunction(()=>window.FRI_PREVIEW?.getState().tasks.length===1);
  assert.deepEqual(await page.evaluate(()=>{const t=FRI_PREVIEW.getState().tasks[0];return [t.title,t.date,t.time]}),['họp nhóm','2026-12-07','14:30']);assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
