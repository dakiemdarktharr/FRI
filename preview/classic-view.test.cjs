// The page as it is hosted at /app/classic/: its own server, its own Content-Security-Policy, synthetic data.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,webkit}=require('../tests/node_modules/playwright'),Backup=require('./backup.cjs');
const root=path.resolve(__dirname,'..'),csp=JSON.parse(fs.readFileSync(path.join(root,'website/vercel.json'),'utf8')).headers.find(h=>h.source==='/app/classic').headers.find(h=>h.key==='Content-Security-Policy').value;
const today='2030-01-02',markup='"><img src=x onerror="window.injected=1">';
const task=(id,title,time,duration,x={})=>({id,title,date:today,time,duration,kind:'schedule',category:'Work',location:'',notes:'',done:false,...x});
const calendar=(tasks,x={})=>({version:1,tasks,settings:{motion:false,glass:false,workspaceAppearance:1,palette:'aqua',theme:'light',sounds:false,layout:'feed',sidebar:'solid'},tabs:[today],active:today,drafts:[],finished:[],collections:['Work','Personal'],widgets:['upnext'],...x});
let browser;before(async()=>{browser=await(process.env.FRI_BROWSER==='webkit'?webkit:chromium).launch()});after(()=>browser?.close());
async function classic(t,state,{web=true,init=null}={}){
 const html=fs.readFileSync(path.join(root,'FRI-liquid-glass.html'),'utf8'),body=web?html.replace('<head>','<head><script>window.FRI_WEB_APP=true</script>'):html;
 const server=http.createServer((q,r)=>r.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':csp}).end(body));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port,context=await browser.newContext({viewport:{width:1300,height:950},reducedMotion:'reduce',timezoneId:'Asia/Ho_Chi_Minh',locale:'vi-VN',storageState:{cookies:[],origins:state?[{origin,localStorage:[{name:web?'fri-web-calendar-v1':'fri-liquid-preview-v1',value:JSON.stringify(state)}]}]:[]}}),errors=[];
 await context.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());
 t.after(async()=>{await context.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.deepEqual(errors,[],'No unhandled browser errors')});
 return async()=>{const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));if(init)await p.addInitScript(init);await p.clock.setFixedTime(new Date(today+'T14:00:00+07:00'));await p.goto(origin+'/app/classic/');await started(p);return p};
}
const started=p=>p.waitForFunction(()=>window.FRI_PREVIEW&&window.FRI_COMMAND&&window.FRI_INLINE,null,{timeout:10000});
const state=p=>p.evaluate(()=>FRI_PREVIEW.getState()),flush=p=>p.evaluate(()=>FRI_PREVIEW.flush());
const reload=async p=>{await p.reload();await started(p)};
const file=value=>({name:'FRI-backup.json',mimeType:'application/json',buffer:Buffer.from(typeof value==='string'?value:JSON.stringify(value))});
async function restore(p,backup){await p.locator('#backup-file').setInputFiles(file(backup));await p.locator('#restore-backup').click();await p.locator('#toast').filter({hasText:'Đã khôi phục'}).waitFor();await p.locator('#modal').waitFor({state:'hidden'})}

test('a stored calendar with an unknown widget still opens',async t=>{
 const open=await classic(t,calendar([task('a','Học nhóm','19:00',60)],{widgets:['upnext','later-widget']})),p=await open();
 assert.equal(await p.locator('.feed-card').count(),1);assert.equal(await p.locator('#widgets .widget').count(),1);assert.deepEqual((await state(p)).widgets,['upnext','later-widget']);
});
test('markup in a calendar that is already stored is not run',async t=>{
 const s=calendar([task('a','Học nhóm','19:00',60)],{widgets:['upnext',markup,'health'],drafts:[{...task(markup,'Nháp','',0)}]});Object.assign(s.settings,{sidebar:'image',image:'/track.png',activity:{steps:markup,date:today}});
 const open=await classic(t,s),p=await open();assert.equal(await p.locator('#shader').evaluate(e=>e.style.backgroundImage),'');
 await p.locator('[data-native=health]').click();await p.locator('#activity-form').waitFor();assert.equal(await p.locator('[name=steps]').inputValue(),'0');await p.keyboard.press('Escape');
 await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[name=title]').fill('Ôn tập');await p.locator('#appointment-form button[value=done]').click();await p.locator('#review-form').waitFor();
 await p.waitForTimeout(300);assert.equal(await p.locator('#modal img,#widgets img').count(),0);assert.equal(await p.evaluate(()=>window.injected),undefined);
});
test('markup in a restored backup is not run, saved or shown, and the rest is restored',async t=>{
 const open=await classic(t,calendar([])),p=await open(),s=calendar([task('a','Học nhóm','19:00',60)],{widgets:['upnext',markup,'health']});s.settings.activity={steps:markup,date:today};
 await p.locator('#backup-file').setInputFiles(file(await Backup.create(s)));await p.locator('#modal').getByText('đã được bỏ qua').waitFor();await p.keyboard.press('Escape');
 await restore(p,await Backup.create(s));await p.locator('[data-native=health]').click();await p.waitForTimeout(300);
 for(let i=0;i<2;i++){assert.equal(await p.evaluate(()=>window.injected),undefined);const saved=await state(p);assert.deepEqual(saved.widgets,['upnext','health']);assert.equal(saved.settings.activity,undefined);assert.equal(saved.tasks[0].title,'Học nhóm');if(!i)await reload(p)}
});
test('an old backup without tabs, widgets or settings is restored, saved and opened again',async t=>{
 const open=await classic(t,calendar([])),p=await open();await restore(p,{format:'fri-backup',schema:1,state:{version:1,tasks:[task('m','Môn học','19:00',60)],settings:{}}});
 for(let i=0;i<2;i++){assert.equal(await p.locator('.feed-card').count(),1);const saved=await state(p);assert.deepEqual(saved.widgets,['upnext']);assert.ok(saved.tabs.includes(saved.active));assert.equal(saved.settings.sidebar,'gradient');if(!i)await reload(p)}
});
test('the exported backup is compact, so the largest calendar can come back',async t=>{
 const open=await classic(t,calendar([task('a','Học nhóm','19:00',60)])),p=await open(),download=p.waitForEvent('download');await p.evaluate(()=>FRI_COMMAND('export'));
 const text=fs.readFileSync(await (await download).path(),'utf8');assert.equal(text,JSON.stringify(JSON.parse(text)));await Backup.parse(text);
});
test('a browser that blocks storage says so and still lets the student plan',async t=>{
 const blocked=()=>{const deny={get(){throw new DOMException('denied','SecurityError')}};Object.defineProperty(window,'localStorage',deny);Object.defineProperty(window,'sessionStorage',deny);IDBFactory.prototype.open=()=>{throw new DOMException('denied','SecurityError')}};
 for(const web of [true,false]){const open=await classic(t,null,{web,init:blocked}),p=await open();
  await p.locator('#storage-notice').filter({hasText:'chặn việc lưu'}).waitFor();await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[name=title]').fill('Ôn tập');await p.locator('[name=time]').evaluate(e=>{e.value='16:00'});await p.locator('[name=duration]').evaluate(e=>{e.value='60'});await p.locator('#appointment-form button[value=done]').click();
  await p.locator('.feed-card').filter({hasText:'Ôn tập'}).locator('.task-toggle').click();await flush(p);assert.equal((await state(p)).tasks[0].done,true);
  const download=p.waitForEvent('download');await p.locator('#storage-notice button').click();assert.equal((await Backup.parse(fs.readFileSync(await (await download).path(),'utf8'))).state.tasks[0].title,'Ôn tập')}
});
