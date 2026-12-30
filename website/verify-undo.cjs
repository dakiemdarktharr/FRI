// Undo with a second tab open. Every check compares exact saved ids and fields, on made-up plans.
'use strict';
const {chromium,webkit}=require('../tests/node_modules/playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const Backup=require('../preview/backup.cjs');
const root=path.resolve(__dirname,'public'),engine=process.env.FRI_BROWSER==='webkit'?webkit:chromium;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.wasm':'application/wasm','.json':'application/json'};
const server=http.createServer((req,res)=>{try{
  let file=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(file!==root&&!file.startsWith(root+path.sep))throw Error();
  if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
}catch{res.writeHead(404).end()}});
// Wednesday 2 January 2030, so the whole week is on screen and no date can go stale.
const now=new Date('2030-01-02T01:00:00Z'),day='2030-01-02';
const plan=(id,title,time,x={})=>({id,title,date:day,time,duration:60,kind:'schedule',category:'Personal',location:'',notes:'',done:false,...x});
const A=plan('plan-a','Alpha','09:00',{location:'Room 1',notes:'bring notes'}),B=plan('plan-b','Beta','11:00',{category:'Work'}),D=plan('plan-d','Delta','15:00');
const calendar=tasks=>({version:1,tasks,tabs:[day],active:day,settings:{theme:'light',palette:'aqua',workspaceAppearance:1,sounds:false},widgets:['upnext'],collections:['Work','Personal'],finished:[],drafts:[]});
// WebKit reports this notice as a page error when a resize is delivered a frame later. Nothing is lost or stopped.
const resizeNotice='ResizeObserver loop completed with undelivered notifications.';
const byId=list=>Object.fromEntries(list.map(p=>[p.id,p]));

(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await engine.launch(),only=process.argv[2]||'';let ran=0,failed=0;
  const db=(page,write)=>page.evaluate(write=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('fri-calendar-v2',1);open.onupgradeneeded=()=>open.result.createObjectStore('calendar');open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{const tx=open.result.transaction('calendar',write?'readwrite':'readonly'),store=tx.objectStore('calendar'),get=write?store.put({schema:1,revision:1,state:write},'current'):store.get('current');tx.oncomplete=()=>{open.result.close();resolve(write?null:get.result?.state||null)};tx.onerror=()=>reject(tx.error)};
  }),write);
  const saved=async page=>(await db(page))?.tasks||null;
  // Polls the saved calendar until it is exactly this set of plans.
  async function expectSaved(page,want,why){let got;for(let i=0;i<50;i++){got=await saved(page);try{assert.deepEqual(byId(got),byId(want));assert.equal(got.length,want.length);return}catch{await page.waitForTimeout(100)}}assert.deepEqual(byId(got),byId(want),why)}
  const shown=page=>page.locator('.plan.live').evaluateAll(e=>e.map(x=>x.dataset.id).sort());
  const expectShown=async(page,ids)=>{await page.waitForFunction(ids=>JSON.stringify([...document.querySelectorAll('.plan.live')].map(e=>e.dataset.id).sort())===ids,JSON.stringify([...ids].sort()),{timeout:8000,polling:100}).catch(async()=>assert.deepEqual(await shown(page),[...ids].sort()))};
  async function tab(context,route='/app/?nogl'){const page=await context.newPage();page.on('pageerror',e=>{if(e.message!==resizeNotice)context.errors.push(e.message)});
    await page.clock.setFixedTime(now);
    // Undo is offered for seven seconds. A slow machine may need longer between two tabs.
    await page.addInitScript(()=>{const wait=window.setTimeout;window.setTimeout=(run,ms,...rest)=>wait(run,ms===7000?120000:ms,...rest)});
    await page.goto(origin+route);
    await page.waitForFunction(classic=>classic?window.FRI_PREVIEW&&window.FRI_TOOLS:!document.querySelector('#site').inert,route.includes('classic'),{polling:100});return page}
  const open=async(page,id)=>{await page.locator(`.plan.live[data-id="${id}"]`).focus();await page.keyboard.press('Enter');await page.locator('#edit').waitFor()};
  const remove=async(page,id)=>{await open(page,id);await page.locator('#del').click()};
  const retitle=async(page,id,title)=>{await open(page,id);await page.locator('#edit [name=title]').fill(title);await page.locator('#save').click();await page.locator('#edit').waitFor({state:'detached'})};
  const add=async(page,text)=>{await page.locator('#dock-text').fill(text);await page.keyboard.press('Enter')};
  const undo=page=>page.locator('#toast button').click();
  const conflict=page=>page.locator('#toast',{hasText:'changed in another tab'}).waitFor();
  // The plan that is saved but was not there before, checked field by field.
  const added=async(page,before,title,time)=>{let p;for(let i=0;i<50&&!p;i++){p=(await saved(page)).find(q=>!before.some(b=>b.id===q.id));if(!p)await page.waitForTimeout(100)}assert.ok(p,'the other tab saved '+title);assert.deepEqual([p.title,p.date,p.time,p.duration],[title,day,time,30]);return p};
  const reloadBoth=async(tabs,want)=>{for(const page of tabs){await page.reload();if(page.url().includes('classic'))await page.waitForFunction(()=>window.FRI_PREVIEW&&window.FRI_TOOLS,null,{polling:100});else await expectShown(page,want.map(p=>p.id));await expectSaved(page,want,'after a reload')}};
  async function scenario(name,tasks,run){
    if(only&&!name.includes(only))return;ran++;const context=await browser.newContext({viewport:{width:1024,height:800},timezoneId:'Asia/Ho_Chi_Minh',locale:'en-US',reducedMotion:'reduce'});context.errors=[];context.setDefaultTimeout(20000);
    try{if(tasks){const page=await context.newPage();await page.goto(origin+'/build.json');await db(page,calendar(tasks));await page.close()}
      await run(context);assert.deepEqual(context.errors,[]);console.log('PASS '+name)}
    catch(e){failed++;console.log('FAIL '+name+'\n  '+String(e.message).split('\n').slice(0,12).join('\n  '))}finally{await context.close()}
  }

  await scenario('undoing a delete keeps a plan added in another tab',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await remove(one,'plan-a');await expectShown(two,['plan-b']);
    await add(two,'Gamma today 1pm');const C=await added(two,[A,B],'Gamma','13:00');await expectShown(one,['plan-b',C.id]);
    await undo(one);await expectSaved(one,[A,B,C]);await expectShown(two,['plan-a','plan-b',C.id]);await reloadBoth([one,two],[A,B,C]);
  });
  await scenario('undoing a delete keeps an edit made in another tab',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await remove(one,'plan-a');await expectShown(two,['plan-b']);
    await retitle(two,'plan-b','Beta moved');await expectSaved(two,[{...B,title:'Beta moved'}]);
    await undo(one);await expectSaved(one,[A,{...B,title:'Beta moved'}]);await reloadBoth([one,two],[A,{...B,title:'Beta moved'}]);
  });
  await scenario('undoing a delete does not bring back a plan deleted in another tab',[A,B,D],async c=>{
    const one=await tab(c),two=await tab(c);await remove(one,'plan-a');await expectShown(two,['plan-b','plan-d']);
    await remove(two,'plan-b');await expectShown(one,['plan-d']);
    await undo(one);await expectSaved(one,[A,D]);await reloadBoth([one,two],[A,D]);
  });
  await scenario('undoing an added plan keeps everything else',[A],async c=>{
    const one=await tab(c),two=await tab(c);await add(one,'Gamma today 1pm');await added(one,[A],'Gamma','13:00');
    await retitle(two,'plan-a','Alpha two');await undo(one);await expectSaved(one,[{...A,title:'Alpha two'}]);await reloadBoth([one,two],[{...A,title:'Alpha two'}]);
  });
  await scenario('undoing an edit keeps another field of the same plan',[A],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await one.locator('#did').click();await expectSaved(one,[{...A,done:true}]);
    await retitle(two,'plan-a','Alpha two');await expectSaved(two,[{...A,title:'Alpha two',done:true}]);
    await undo(one);await expectSaved(one,[{...A,title:'Alpha two'}]);await reloadBoth([one,two],[{...A,title:'Alpha two'}]);
  });
  await scenario('the same field changed in both tabs is a conflict, not an overwrite',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await retitle(one,'plan-a','Alpha one');await expectSaved(one,[{...A,title:'Alpha one'},B]);
    await two.locator('.plan.live',{hasText:'Alpha one'}).waitFor();await retitle(two,'plan-a','Alpha two');await expectSaved(two,[{...A,title:'Alpha two'},B]);
    await undo(one);await conflict(one);await expectSaved(one,[{...A,title:'Alpha two'},B]);await reloadBoth([one,two],[{...A,title:'Alpha two'},B]);
  });
  await scenario('Undo works once',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await remove(one,'plan-a');const button=await one.locator('#toast button').elementHandle();
    await button.evaluate(b=>{b.click();b.click()});await expectSaved(one,[A,B]);await expectShown(two,['plan-a','plan-b']);
    await remove(two,'plan-a');await expectSaved(two,[B]);await button.evaluate(b=>b.click());await one.waitForTimeout(500);await expectSaved(one,[B]);await reloadBoth([one,two],[B]);
  });
  await scenario('undo in the new view keeps a plan added in the classic view',[A,B],async c=>{
    const one=await tab(c),two=await tab(c,'/app/classic/');await remove(one,'plan-a');
    await two.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1,null,{polling:100});
    await two.evaluate(()=>FRI_COMMAND('schedule'));await two.locator('[name=title]').fill('Gamma');await two.locator('[name=date]').fill(day);await two.locator('[name=time]').fill('13:00');await two.locator('[name=duration]').selectOption('30');await two.locator('#appointment-form button[value=done]').click();await two.locator('#modal').waitFor({state:'hidden'});
    const C=await added(two,[A,B],'Gamma','13:00');await undo(one);await expectSaved(one,[A,B,C]);await reloadBoth([one,two],[A,B,C]);
  });
  await scenario('undo in the classic view keeps a plan added in the new view',[A,B],async c=>{
    const one=await tab(c,'/app/classic/'),two=await tab(c);await one.locator('[data-action=detail][data-id="plan-a"]').first().click();await one.locator('#modal [data-action=delete-one]').click();await expectSaved(one,[B]);
    await expectShown(two,['plan-b']);await add(two,'Gamma today 1pm');const C=await added(two,[A,B],'Gamma','13:00');await one.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===2,null,{polling:100});
    await one.locator('#toast [data-action=undo]').click();await expectSaved(one,[A,B,C]);await reloadBoth([one,two],[A,B,C]);
  });
  const restore=async(page,tasks)=>{const text=JSON.stringify(await Backup.create(calendar(tasks)));await page.locator('#restore-file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(text)});await page.locator('#r-go').click();await expectSaved(page,tasks)};
  await scenario('undoing a restored backup keeps a plan added in another tab',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await restore(one,[D]);await expectShown(two,['plan-d']);
    await add(two,'Gamma today 1pm');const C=await added(two,[A,B,D],'Gamma','13:00');
    await undo(one);await expectSaved(one,[A,B,C]);await reloadBoth([one,two],[A,B,C]);
  });
  await scenario('undoing a restored backup never drops an edit made to a restored plan',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await restore(one,[D]);await expectShown(two,['plan-d']);await retitle(two,'plan-d','Delta two');await expectSaved(two,[{...D,title:'Delta two'}]);
    await undo(one);await conflict(one);await expectSaved(one,[{...D,title:'Delta two'}]);await reloadBoth([one,two],[{...D,title:'Delta two'}]);
  });
  await scenario('Undo in the sample week stores nothing',null,async c=>{
    const one=await tab(c);const before=await shown(one),first=before[0];await remove(one,first);await expectShown(one,before.slice(1));await undo(one);await expectShown(one,before);assert.equal(await saved(one),null);
  });
  await scenario('Undo from the sample week never touches a calendar started in another tab',null,async c=>{
    const one=await tab(c),two=await tab(c);await remove(one,(await shown(one))[0]);const button=await one.locator('#toast button').elementHandle();
    await add(two,'Gamma today 1pm');const C=await added(two,[],'Gamma','13:00');await expectShown(one,[C.id]);
    await button.evaluate(b=>b.click());await conflict(one);await expectSaved(one,[C]);await reloadBoth([one,two],[C]);
  });
  await scenario('Undo works without storage',null,async c=>{
    await c.addInitScript(()=>Object.defineProperty(window,'indexedDB',{value:undefined}));const one=await tab(c),before=await shown(one);
    await add(one,'Gamma today 9pm');await one.waitForFunction(n=>document.querySelectorAll('.plan.live').length===n,before.length+1,{polling:100});await undo(one);await expectShown(one,before);
  });
  await browser.close();server.close();
  console.log(`${ran-failed} of ${ran} Undo scenarios passed in ${engine.name()}`);
  if(!ran||failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
