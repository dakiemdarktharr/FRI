// Undo, ordinary saves and unfinished typing, with a second tab open. Every check compares exact saved ids and fields, on made-up plans.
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
  async function tab(context,route='/app/?nogl',first='.plan.live'){const page=await context.newPage();page.on('pageerror',e=>context.errors.push(e.message));
    await page.clock.setFixedTime(now);
    // Undo is offered for seven seconds. A slow machine may need longer between two tabs.
    await page.addInitScript(()=>{const wait=window.setTimeout;window.setTimeout=(run,ms,...rest)=>wait(run,ms===7000?120000:ms,...rest)});
    await page.goto(origin+route);
    await page.waitForFunction(classic=>classic?window.FRI_PREVIEW&&window.FRI_TOOLS:!document.querySelector('#site').inert,route.includes('classic'),{polling:100});
    // Every scenario starts with plans to see, the sample week included. They are drawn a moment after the page is ready.
    // Without storage there is only the notice about it.
    if(!route.includes('classic'))await page.locator(first).first().waitFor();return page}
  const open=async(page,id)=>{await page.locator(`.plan.live[data-id="${id}"]`).focus();await page.keyboard.press('Enter');await page.locator('#edit').waitFor()};
  const remove=async(page,id)=>{await open(page,id);await page.locator('#del').click()};
  const retitle=async(page,id,title)=>{await open(page,id);await page.locator('#edit [name=title]').fill(title);await page.locator('#save').click();await page.locator('#edit').waitFor({state:'detached'})};
  const add=async(page,text)=>{await page.locator('#dock-text').fill(text);await page.keyboard.press('Enter')};
  const undo=page=>page.locator('#toast button').click();
  const conflict=page=>page.locator('#toast',{hasText:'changed in another tab'}).waitFor();
  // The plan that is saved but was not there before, checked field by field.
  const added=async(page,before,title,time)=>{let p;for(let i=0;i<50&&!p;i++){p=(await saved(page)).find(q=>!before.some(b=>b.id===q.id));if(!p)await page.waitForTimeout(100)}assert.ok(p,'the other tab saved '+title);assert.deepEqual([p.title,p.date,p.time,p.duration],[title,day,time,30]);return p};
  // What was still being typed comes back in the editor. It is only ever shown there, never saved.
  const reloadBoth=async(tabs,want)=>{for(const page of tabs){const typing=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('fri-typed'))?.plan?.draft);await page.reload();
    if(page.url().includes('classic'))await page.waitForFunction(()=>window.FRI_PREVIEW&&window.FRI_TOOLS,null,{polling:100});
    else{await expectShown(page,[...new Set([...want.map(p=>p.id),...(typing?[typing.id]:[])])]);assert.deepEqual(await page.locator('#edit [name=title]').evaluateAll(e=>e.map(x=>x.value)),typing?[typing.title]:[])}
    await expectSaved(page,want,'after a reload')}};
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
    await c.addInitScript(()=>Object.defineProperty(window,'indexedDB',{value:undefined}));const one=await tab(c,'/app/?nogl','#unsaved');assert.deepEqual(await shown(one),[]);
    await add(one,'Delta today 3pm');await one.locator('.plan.live',{hasText:'Delta'}).waitFor();const before=await shown(one);assert.equal(before.length,1);
    await add(one,'Gamma today 9pm');await one.waitForFunction(n=>document.querySelectorAll('.plan.live').length===n,before.length+1,{polling:100});await undo(one);await expectShown(one,before);
  });
  await scenario('undoing a restored backup keeps a setting changed in another tab',[A,B],async c=>{
    const one=await tab(c),two=await tab(c,'/app/classic/');await restore(one,[D]);await two.waitForFunction(()=>FRI_PREVIEW.getState().tasks[0]?.id==='plan-d',null,{polling:100});
    await two.evaluate(()=>FRI_COMMAND('settings'));await two.locator('#theme-mode').evaluate(e=>{e.value='dark';e.dispatchEvent(new Event('change',{bubbles:true}))});
    for(let i=0;i<50&&(await db(one)).settings.theme!=='dark';i++)await one.waitForTimeout(100);assert.equal((await db(one)).settings.theme,'dark');
    await undo(one);await expectSaved(one,[A,B]);assert.equal((await db(one)).settings.theme,'dark');
  });
  await scenario('an Undo that cannot be stored says so and changes nothing',[A,B],async c=>{
    const one=await tab(c);await remove(one,'plan-a');await expectSaved(one,[B]);await one.evaluate(()=>{IDBObjectStore.prototype.put=()=>{throw Error('disk is full')}});
    await undo(one);await one.locator('#toast',{hasText:'could not be saved'}).waitFor();await expectSaved(one,[B]);await expectShown(one,['plan-b']);
  });

  // ---- the ordinary Save button, with the plan changed elsewhere while it is open
  const type=(page,field,text)=>page.locator(`#edit [name=${field}]`).fill(text),press=(page,id)=>page.locator('#edit #'+id).click();
  const value=(page,field)=>page.locator(`#edit [name=${field}]`).inputValue();
  const closed=page=>page.locator('#edit').waitFor({state:'detached'});
  const change=async(page,id,fields)=>{await open(page,id);for(const [k,v] of Object.entries(fields))await type(page,k,v);await press(page,'save');await closed(page)};
  // The first tab has heard about the change, so its own calendar is up to date.
  const heard=(page,id,text)=>page.waitForFunction(([id,text])=>{const e=document.querySelector(`.plan.live[data-id="${id}"]`);return text===null?!e:e?.textContent.includes(text)},[id,text],{polling:100});
  const settle=page=>page.waitForTimeout(400);
  const deaf=page=>page.addInitScript(()=>{window.BroadcastChannel=undefined});

  await scenario('Save does not bring back a plan deleted in another tab',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'title','Alpha draft');await type(one,'notes','typed here');
    await remove(two,'plan-a');await expectSaved(two,[B]);await settle(one);
    await one.locator('#edit [name=title]').press('Enter');await settle(one);await expectSaved(one,[B]);await one.locator('#edit #copy').waitFor();
    await type(one,'title','Alpha draft 2');await press(one,'save');await one.locator('#edit #copy').waitFor();await settle(one);await expectSaved(one,[B]);
    assert.deepEqual([await value(one,'title'),await value(one,'notes')],['Alpha draft 2','typed here']);
    await reloadBoth([one,two],[B]);
  });
  await scenario('a deleted plan can be kept as a separate new plan',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'title','Alpha draft');await remove(two,'plan-a');await expectSaved(two,[B]);
    await press(one,'copy');await closed(one);const all=await saved(one),copy=all.find(p=>p.id!=='plan-b');assert.equal(all.length,2);assert.notEqual(copy.id,'plan-a');
    assert.deepEqual({...copy,id:0},{...A,id:0,title:'Alpha draft'});await reloadBoth([one,two],[B,copy]);
  });
  await scenario('Save finds a deleted plan even when the tab was never told',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await deaf(two);await two.reload();await expectShown(two,['plan-a','plan-b']);
    await open(one,'plan-a');await type(one,'title','Alpha draft');await remove(two,'plan-a');await expectSaved(two,[B]);
    await press(one,'save');await one.locator('#edit #copy').waitFor();assert.equal(await value(one,'title'),'Alpha draft');await expectSaved(one,[B]);await reloadBoth([one,two],[B]);
  });
  await scenario('Save keeps a different field changed in another tab',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'title','Alpha one');
    await change(two,'plan-a',{notes:'from the other tab'});await change(two,'plan-b',{title:'Beta two'});await heard(one,'plan-b','Beta two');
    await press(one,'save');await closed(one);const want=[{...A,title:'Alpha one',notes:'from the other tab'},{...B,title:'Beta two'}];await expectSaved(one,want);await reloadBoth([one,two],want);
  });
  await scenario('the same field changed in both tabs is never saved over without asking',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'title','Alpha one');await type(one,'location','Room 9');
    await change(two,'plan-a',{title:'Alpha two'});const theirs=[{...A,title:'Alpha two'},B];await expectSaved(two,theirs);await change(two,'plan-b',{title:'Beta two'});theirs[1]={...B,title:'Beta two'};await heard(one,'plan-b','Beta two');
    for(let i=0;i<3;i++){await one.locator('#edit [name=title]').press('End');await type(one,'title','Alpha one'+i);await press(one,'save');await settle(one);await expectSaved(one,theirs)}
    await one.locator('#edit .theirs',{hasText:'Alpha two'}).waitFor();assert.equal(await one.locator('#edit #save').count(),0);assert.deepEqual([await value(one,'title'),await value(one,'location')],['Alpha one2','Room 9']);
    await press(one,'theirs');assert.deepEqual([await value(one,'title'),await value(one,'location')],['Alpha two','Room 9']);await press(one,'save');await closed(one);
    const want=[{...A,title:'Alpha two',location:'Room 9'},theirs[1]];await expectSaved(one,want);await reloadBoth([one,two],want);
  });
  await scenario('replacing the other version is a separate choice and covers only what was shown',[A],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'title','Alpha one');await change(two,'plan-a',{title:'Alpha two'});await settle(one);
    await press(one,'save');await one.locator('#edit .theirs',{hasText:'Alpha two'}).waitFor();
    await change(two,'plan-a',{title:'Alpha three',notes:'kept'});await expectSaved(two,[{...A,title:'Alpha three',notes:'kept'}]);await settle(one);
    await press(one,'mine');await one.locator('#edit .theirs',{hasText:'Alpha three'}).waitFor();await expectSaved(one,[{...A,title:'Alpha three',notes:'kept'}]);
    await press(one,'mine');await closed(one);const want=[{...A,title:'Alpha one',notes:'kept'}];await expectSaved(one,want);await reloadBoth([one,two],want);
  });
  await scenario('a comparison gives way when the plan is deleted',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'title','Alpha one');await change(two,'plan-a',{title:'Alpha two'});await settle(one);await press(one,'save');
    const mine=await one.locator('#edit #mine').elementHandle();await remove(two,'plan-a');await expectSaved(two,[B]);await one.locator('#edit #copy').waitFor();
    await mine.evaluate(b=>b.onclick());await settle(one);await expectSaved(one,[B]);assert.equal(await value(one,'title'),'Alpha one');await reloadBoth([one,two],[B]);
  });
  await scenario('two moves of one plan are not mixed',[A],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'time','14:00');await change(two,'plan-a',{date:'2030-01-03'});await expectSaved(two,[{...A,date:'2030-01-03'}]);await settle(one);
    await press(one,'save');await one.locator('#edit .theirs').waitFor();await expectSaved(one,[{...A,date:'2030-01-03'}]);
    await press(one,'mine');await closed(one);await expectSaved(one,[{...A,time:'14:00'}]);await reloadBoth([one,two],[{...A,time:'14:00'}]);
  });
  await scenario('Save anyway answers an overlap, not a change in another tab',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'time','11:00');await press(one,'save');await one.locator('#edit #save',{hasText:'Save anyway'}).waitFor();
    await change(two,'plan-a',{time:'13:00'});await expectSaved(two,[{...A,time:'13:00'},B]);await settle(one);
    await press(one,'save');await one.locator('#edit .theirs').waitFor();await expectSaved(one,[{...A,time:'13:00'},B]);
    await press(one,'mine');await one.locator('#edit #save',{hasText:'Save anyway'}).waitFor();await expectSaved(one,[{...A,time:'13:00'},B]);
    await press(one,'save');await closed(one);await expectSaved(one,[{...A,time:'11:00'},B]);await reloadBoth([one,two],[{...A,time:'11:00'},B]);
  });
  await scenario('an open plan nobody typed in follows the other tab',[A],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await change(two,'plan-a',{title:'Alpha two',location:'Room 2'});
    await one.waitForFunction(()=>document.querySelector('#edit [name=title]').value==='Alpha two');assert.equal(await value(one,'location'),'Room 2');
    await type(one,'notes','mine');await press(one,'save');await closed(one);const want=[{...A,title:'Alpha two',location:'Room 2',notes:'mine'}];await expectSaved(one,want);await reloadBoth([one,two],want);
  });
  await scenario('Done and Delete leave a plan deleted in another tab alone',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);
    for(const id of ['did','del']){
      await open(one,'plan-a');await type(one,'title','Alpha draft');const button=await one.locator('#edit #'+id).elementHandle();
      await remove(two,'plan-a');await expectSaved(two,[B]);await one.locator('#edit #copy').waitFor();
      await button.evaluate(b=>b.onclick());await one.locator('#edit #copy').waitFor();assert.equal(await value(one,'title'),'Alpha draft');await expectSaved(one,[B]);
      await undo(two);await expectSaved(two,[A,B]);await one.locator('#edit #did').waitFor();await press(one,'shut');await press(one,'drop-it');await closed(one);
    }
    await reloadBoth([one,two],[A,B]);
  });
  await scenario('Delete asks first when the plan was changed in another tab',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'title','Alpha draft');await change(two,'plan-a',{notes:'new and important'});await settle(one);
    await press(one,'del');await one.locator('#edit .theirs',{hasText:'new and important'}).waitFor();await expectSaved(one,[{...A,notes:'new and important'},B]);
    await press(one,'keep-on');await press(one,'del');await press(one,'del-anyway');await expectSaved(one,[B]);
    await undo(one);await expectSaved(one,[{...A,notes:'new and important'},B]);await reloadBoth([one,two],[{...A,notes:'new and important'},B]);
  });
  await scenario('a plan moved with the mouse keeps an edit made during the move',[A,B],async c=>{
    const one=await tab(c),two=await tab(c),box=await one.locator('.plan.live[data-id="plan-a"]').boundingBox(),x=box.x+box.width/2,y=box.y+12;
    await one.mouse.move(x,y);await one.mouse.down();await one.mouse.move(x,y+30,{steps:4});
    await change(two,'plan-a',{title:'Alpha two'});await expectSaved(two,[{...A,title:'Alpha two'},B]);await settle(one);
    await one.mouse.move(x,y+box.height*3+9,{steps:4});await one.mouse.up();
    let p;for(let i=0;i<50;i++){p=byId(await saved(one))['plan-a'];if(p.time!==A.time)break;await one.waitForTimeout(100)}
    assert.notEqual(p.time,A.time);assert.deepEqual({...p,time:A.time},{...A,title:'Alpha two'});await reloadBoth([one,two],[p,B]);
  });
  await scenario('a plan deleted during a move stays deleted',[A,B],async c=>{
    const one=await tab(c),two=await tab(c),box=await one.locator('.plan.live[data-id="plan-a"]').boundingBox(),x=box.x+box.width/2,y=box.y+12;
    await one.mouse.move(x,y);await one.mouse.down();await one.mouse.move(x,y+30,{steps:4});await remove(two,'plan-a');await expectSaved(two,[B]);await settle(one);
    await one.mouse.move(x,y+box.height*3+9,{steps:4});await one.mouse.up();await conflict(one);await settle(one);await expectSaved(one,[B]);await reloadBoth([one,two],[B]);
  });
  await scenario('finding time for a deadline deleted in another tab adds nothing',[{...A,kind:'deadline',duration:0,date:'2030-01-04'},B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await type(one,'title','Alpha draft');await remove(two,'plan-a');await expectSaved(two,[B]);await settle(one);
    await press(one,'w-go');await settle(one);await expectSaved(one,[B]);await one.locator('#edit #copy').waitFor();await reloadBoth([one,two],[B]);
  });
  const classicEdit=async page=>{await page.locator('[data-action=detail][data-id="plan-a"]').first().click();await page.locator('#modal [data-action=edit]').click();await page.locator('#appointment-form').waitFor()};
  await scenario('Save in the new view respects the classic view',[A,B],async c=>{
    const one=await tab(c),two=await tab(c,'/app/classic/');await open(one,'plan-a');await type(one,'title','Alpha one');
    await two.locator('[data-action=toggle-task][data-id="plan-a"]').first().click();await expectSaved(two,[{...A,done:true},B]);await settle(one);
    await press(one,'save');await closed(one);await expectSaved(one,[{...A,title:'Alpha one',done:true},B]);
    await open(one,'plan-a');await type(one,'title','Alpha again');await two.locator('[data-action=detail][data-id="plan-a"]').first().click();await two.locator('#modal [data-action=delete-one]').click();await expectSaved(two,[B]);
    await settle(one);await one.locator('#edit [name=title]').press('Enter');await settle(one);await expectSaved(one,[B]);await one.locator('#edit #copy').waitFor();await reloadBoth([one,two],[B]);
  });
  await scenario('Save in the classic view respects the new view',[A,B],async c=>{
    const one=await tab(c,'/app/classic/'),two=await tab(c);await classicEdit(one);await one.locator('#appointment-form [name=title]').fill('Alpha one');
    const send=async()=>{await one.locator('#appointment-form').evaluate(f=>f.requestSubmit());await one.locator('#form-error',{hasText:'cửa sổ khác'}).waitFor();await settle(one)};
    await change(two,'plan-a',{notes:'from the new view'});await one.waitForFunction(()=>FRI_PREVIEW.getState().tasks.find(t=>t.id==='plan-a').notes==='from the new view',null,{polling:100});
    for(let i=0;i<2;i++){await send();await expectSaved(one,[{...A,notes:'from the new view'},B])}
    await remove(two,'plan-a');await one.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1,null,{polling:100});
    for(let i=0;i<2;i++){await send();await expectSaved(one,[B])}
    assert.equal(await one.locator('#appointment-form [name=title]').inputValue(),'Alpha one');await reloadBoth([one,two],[B]);
  });
  // ---- what is still being typed, when the page goes away or cannot store anything
  const kept=(page,title)=>page.waitForFunction(title=>document.querySelector('#edit [name=title]')?.value===title,title,{polling:100});
  const write=async(page,title,notes)=>{await page.locator('#edit [name=title]').fill(title);if(notes)await page.locator('#edit [name=notes]').fill(notes)};
  const ready=page=>page.waitForFunction(()=>document.querySelector('#site')?.inert===false&&document.querySelector('#period')?.textContent,null,{polling:100});
  const classic=async page=>{await page.locator('#more').click();await page.locator('a[href="/app/classic/"]').click()};
  const inClassic=page=>page.waitForFunction(()=>window.FRI_PREVIEW&&window.FRI_TOOLS,null,{polling:100});
  // Answers the browser's own question before a page goes away, and counts it.
  const asks=(page,leave)=>{const seen={n:0};page.on('dialog',d=>{if(d.type()==='beforeunload')seen.n++;return leave?d.accept():d.dismiss()});return seen};
  const goAway=page=>page.evaluate(()=>{setTimeout(()=>location.assign('/pricing/'),0)}).then(()=>page.waitForTimeout(1500));
  const refuse=kinds=>{const no=()=>{throw new DOMException('full','QuotaExceededError')};
    if(kinds.includes('page'))Storage.prototype.setItem=no;
    if(kinds.includes('database')){const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){if(window.roomAgain)return put.apply(this,a);no()}}
    if(kinds.includes('blocked'))for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,name,{get(){throw new DOMException('denied','SecurityError')}})};

  await scenario('a new plan being typed comes back after a reload and after the classic view',[A],async c=>{
    const one=await tab(c),asked=asks(one,true);await add(one,'Gamma');await one.locator('#edit').waitFor();await write(one,'Gamma with Lan','bring the red book');
    await one.reload();await ready(one);await kept(one,'Gamma with Lan');assert.equal(await one.locator('#edit [name=notes]').inputValue(),'bring the red book');
    await classic(one);await inClassic(one);await one.goto(origin+'/app/?nogl');await ready(one);await kept(one,'Gamma with Lan');
    await expectSaved(one,[A]);assert.equal(asked.n,0,'nothing is lost, so nothing is asked');
    await one.locator('#edit [name=time]').fill('13:00');await one.locator('#save').click();await one.locator('#edit').waitFor({state:'detached'});
    const list=await saved(one);assert.deepEqual(list.map(p=>[p.title,p.notes]),[['Alpha','bring notes'],['Gamma with Lan','bring the red book']]);
    await one.reload();await expectShown(one,list.map(p=>p.id));assert.equal(await one.locator('#edit').count(),0,'a saved plan does not come back as a draft');
  });
  await scenario('changes to a saved plan come back after a reload, and dropped ones do not',[A,B],async c=>{
    const one=await tab(c);await open(one,'plan-a');await write(one,'Alpha typed');await one.reload();await ready(one);await kept(one,'Alpha typed');
    await one.locator('#save').click();await expectSaved(one,[{...A,title:'Alpha typed'},B]);
    await open(one,'plan-b');await write(one,'Beta typed');await one.locator('#shut').click();await one.locator('#drop-it').click();await one.reload();await expectShown(one,['plan-a','plan-b']);assert.equal(await one.locator('#edit').count(),0);await expectSaved(one,[{...A,title:'Alpha typed'},B]);
  });
  await scenario('the sentence below and the text to import come back after a reload',[A],async c=>{
    const one=await tab(c);await one.locator('#dock-text').fill('Gamma tomorrow at');await one.reload();await ready(one);
    await one.waitForFunction(()=>document.querySelector('#dock-text').value==='Gamma tomorrow at',null,{polling:100});await one.locator('#dock-text').fill('');
    await one.locator('#more').click();await one.locator('[data-for=bring]').click();await one.locator('#paste textarea').fill('Lunch with Mai 3 January 12:00');await one.reload();await ready(one);
    await one.waitForFunction(()=>document.querySelector('#paste textarea')?.value==='Lunch with Mai 3 January 12:00',null,{polling:100});
    await one.locator('#paste button').click();await one.locator('#again').click();assert.equal(await one.locator('#paste textarea').inputValue(),'Lunch with Mai 3 January 12:00');
    await one.locator('#shut').click();await one.reload();await ready(one);await expectShown(one,['plan-a']);assert.equal(await one.locator('#paste').count(),0);await expectSaved(one,[A]);
  });
  await scenario('a sentence sent from the home page while another plan is unfinished is not lost',[A],async c=>{
    const one=await tab(c);await open(one,'plan-a');await write(one,'Alpha typed');await one.locator('#nav [data-go=home]').first().click();await one.locator('#drop-text').fill('Gamma today 9am');await one.locator('#drop-form button').click();
    await one.locator('#keep').click();await one.locator('#keep-on').click();await kept(one,'Alpha typed');await one.reload();await ready(one);await kept(one,'Alpha typed');
    await one.locator('#shut').click();await one.locator('#drop-it').click();assert.equal(await one.locator('#dock-text').inputValue(),'Gamma today 9am');
    await one.locator('#dock-text').press('Enter');await kept(one,'Gamma');assert.equal(await one.locator('#dock-text').inputValue(),'');await expectSaved(one,[A]);
  });
  await scenario('Done asks before it drops what was typed',[A],async c=>{
    const one=await tab(c);await open(one,'plan-a');await write(one,'Alpha typed');await one.locator('#did').click();await one.locator('#keep-on').click();await kept(one,'Alpha typed');await expectSaved(one,[A]);
    await one.locator('#did').click();await one.locator('#drop-it').click();await expectSaved(one,[{...A,done:true}]);
  });
  await scenario('full storage: the plan that could not be saved survives a reload',[A],async c=>{
    await c.addInitScript(refuse,['database']);const one=await tab(c);await add(one,'Gamma today 1pm');await kept(one,'Gamma');await one.reload();await ready(one);await kept(one,'Gamma');
    await expectSaved(one,[A]);await one.evaluate(()=>{window.roomAgain=true});await one.locator('#save').click();await added(one,[A],'Gamma','13:00').catch(e=>{if(!/Gamma/.test(e.message))throw e});
    assert.deepEqual((await saved(one)).map(p=>p.title),['Alpha','Gamma']);
  });
  await scenario('full storage: leaving right after sending a sentence keeps the plan',[A],async c=>{
    await c.addInitScript(refuse,['database']);const one=await tab(c);
    await one.evaluate(()=>{const box=document.querySelector('#dock-text');box.value='Gamma today 1pm';box.form.requestSubmit();document.querySelector('[data-go=home]').click()});
    await one.waitForFunction(()=>document.body.dataset.route==='home',null,{polling:100});await one.waitForTimeout(600);await one.locator('#nav [data-go=app]').first().click();await ready(one);await kept(one,'Gamma');
    await expectSaved(one,[A]);
  });
  await scenario('full storage everywhere: the person is told and asked before leaving',[A],async c=>{
    const one=await tab(c);await one.evaluate(refuse,['page','database']);let asked=asks(one,false);await open(one,'plan-a');await one.locator('#edit [name=title]').click();await one.keyboard.type(' typed');
    await one.locator('#cannot-keep',{hasText:'cannot keep'}).waitFor();await goAway(one);assert.equal(asked.n,1);assert.match(one.url(),/\/app\//);await kept(one,'Alpha typed');await one.locator('#toast',{hasText:'cannot keep'}).waitFor();
    await classic(one);await one.locator('#toast',{hasText:'cannot keep'}).waitFor();await kept(one,'Alpha typed');await expectSaved(one,[A]);
    await one.locator('#toast button',{hasText:'Leave anyway'}).click();await inClassic(one);assert.equal(asked.n,1);
  });
  await scenario('blocked storage: plans on the page and a plan being typed hold the page',null,async c=>{
    await c.addInitScript(refuse,['blocked']);const one=await tab(c,'/app/?nogl','#unsaved'),asked=asks(one,false);await one.locator('#dock-text').click();
    await goAway(one);assert.match(one.url(),/\/pricing\//,'an empty page does not ask');await one.goto(origin+'/app/?nogl');await ready(one);
    await add(one,'Gamma today 1pm');await one.locator('.plan.live',{hasText:'Gamma'}).waitFor();await goAway(one);assert.equal(asked.n,1);assert.match(one.url(),/\/app\//);await one.locator('#toast',{hasText:'not saved'}).waitFor();
    await one.locator('.plan.live',{hasText:'Gamma'}).waitFor();await one.locator('#dock-text').click();await one.keyboard.type('Delta');await goAway(one);assert.equal(asked.n,2);assert.equal(await one.locator('#dock-text').inputValue(),'Delta');
  });
  await scenario('another tab changes the plan while the typing one is reloaded',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await write(one,'Alpha one');await Promise.all([one.reload(),retitle(two,'plan-a','Alpha two')]);await ready(one);await kept(one,'Alpha one');
    await expectSaved(two,[{...A,title:'Alpha two'},B]);await one.waitForTimeout(400);await one.locator('#save').click();await one.locator('#mine').waitFor();await expectSaved(one,[{...A,title:'Alpha two'},B]);
    await one.reload();await ready(one);await kept(one,'Alpha one');await one.locator('#save').click();await one.locator('#mine').click();await expectSaved(one,[{...A,title:'Alpha one'},B]);
  });
  await scenario('another tab deletes the plan while the typing one is in the classic view',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await open(one,'plan-a');await write(one,'Alpha one');await classic(one);await inClassic(one);await remove(two,'plan-a');await expectSaved(two,[B]);
    await one.goto(origin+'/app/?nogl');await ready(one);await kept(one,'Alpha one');await one.locator('#copy').click();await one.locator('#edit').waitFor({state:'detached'});
    const list=await saved(one);assert.equal(list.length,2);assert.notEqual(list[1].id,'plan-a');assert.equal(list[1].title,'Alpha one');
  });
  await scenario('full storage while another tab saves keeps both the typing and the other plan',[A,B],async c=>{
    const one=await tab(c),two=await tab(c);await one.evaluate(refuse,['database']);await open(one,'plan-a');await write(one,'Alpha one');
    await Promise.all([one.locator('#save').click(),retitle(two,'plan-b','Beta two')]);await expectSaved(two,[A,{...B,title:'Beta two'}]);await kept(one,'Alpha one');
    await one.reload();await ready(one);await kept(one,'Alpha one');await one.locator('#save').click();await expectSaved(one,[{...A,title:'Alpha one'},{...B,title:'Beta two'}]);
  });
  await scenario('a plan that was saved as the page went away is not offered again',[A],async c=>{
    const one=await tab(c);await add(one,'Gamma');await one.locator('#edit').waitFor();await write(one,'Gamma');const typing=await one.evaluate(()=>sessionStorage.getItem('fri-typed'));
    await one.locator('#edit [name=time]').fill('13:00');const late=await one.evaluate(()=>sessionStorage.getItem('fri-typed'));await one.locator('#save').click();await one.locator('#edit').waitFor({state:'detached'});const list=await saved(one);
    assert.ok(typing&&late);await one.evaluate(v=>sessionStorage.setItem('fri-typed',v),late);await one.reload();await expectShown(one,list.map(p=>p.id));await one.waitForTimeout(300);assert.equal(await one.locator('#edit').count(),0);await expectSaved(one,list);
  });
  await scenario('a page that changes height is measured again without a resize loop',[A],async c=>{
    await c.addInitScript(()=>{window.notices=[];addEventListener('error',e=>notices.push(e.message))});const one=await tab(c);
    await settle(one);
    // Two changes, zero to five frames apart, then a third of the same size. The page must put every one right.
    const wrong=await one.evaluate(async()=>{const water=()=>document.querySelector('#app-water'),frames=n=>new Promise(done=>{const next=()=>n--?requestAnimationFrame(next):done();next()}),right=water().offsetHeight,set=more=>{water().style.height=right+more+'px'},wrong=[];
      for(let gap=0;gap<6;gap++){set(150);await frames(gap);set(300);await frames(12);const second=water().offsetHeight-right;set(300);await frames(12);const third=water().offsetHeight-right;if(second||third)wrong.push({gap,second,third});set(500);await frames(12)}return wrong});
    assert.deepEqual(wrong,[]);
    assert.deepEqual(await one.evaluate(()=>notices),[]);
  });
  await scenario('fonts that arrive during a resize notice do not start a resize loop',[A],async c=>{
    await c.addInitScript(()=>{window.notices=[];addEventListener('error',e=>notices.push(e.message));let arrive;const fonts=new Promise(done=>{arrive=done}),Watch=window.ResizeObserver;document.fonts.load=()=>fonts;
      window.ResizeObserver=class extends Watch{constructor(run){super((...told)=>{run(...told);arrive()})}};setTimeout(()=>arrive(),600)});
    const one=await tab(c);await settle(one);assert.deepEqual(await one.evaluate(()=>notices),[]);await expectShown(one,['plan-a']);
  });
  await browser.close();server.close();
  console.log(`${ran-failed} of ${ran} two-tab scenarios passed in ${engine.name()}`);
  if(!ran||failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
