// One person using the new calendar: nothing typed or saved may get lost on the way. Made-up plans only.
'use strict';
const {chromium,webkit}=require('../tests/node_modules/playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const Backup=require('../preview/backup.cjs');
const root=path.resolve(__dirname,'public'),engine=process.env.FRI_BROWSER==='webkit'?webkit:chromium;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.json':'application/json'};
const server=http.createServer((req,res)=>{try{
  let file=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(file!==root&&!file.startsWith(root+path.sep))throw Error();
  if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
}catch{res.writeHead(404).end()}});
// Wednesday 2 January 2030, 08:00 in Vietnam.
const now=new Date('2030-01-02T01:00:00Z'),day='2030-01-02';
const plan=(id,title,time,x={})=>({id,title,date:day,time,duration:60,kind:'schedule',category:'Personal',location:'',notes:'',done:false,...x});
const A=plan('plan-a','Alpha','09:00',{location:'Room 1'}),B=plan('plan-b','Beta','11:00',{category:'Work'});
const calendar=tasks=>({version:1,tasks,tabs:[day],active:day,settings:{theme:'light',palette:'aqua',workspaceAppearance:1,sounds:false},widgets:['upnext'],collections:['Work','Personal'],finished:[],drafts:[]});
const ics=events=>['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//test//EN',...events.flatMap(e=>['BEGIN:VEVENT','DTSTAMP:20291201T000000Z',...e,'END:VEVENT']),'END:VCALENDAR',''].join('\r\n');
const lecture=(hour='09',x=[])=>['UID:lecture@test','SUMMARY:Lecture',`DTSTART:20300103T${hour}0000`,`DTEND:20300103T${String(+hour+1).padStart(2,'0')}0000`,...x];
const lab=['UID:lab@test','SUMMARY:Lab','DTSTART:20300104T090000','DTEND:20300104T100000'];

(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await engine.launch(),only=process.argv[2]||'';let ran=0,failed=0;
  const db=(page,write)=>page.evaluate(write=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('fri-calendar-v2',1);open.onupgradeneeded=()=>open.result.createObjectStore('calendar');open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{const tx=open.result.transaction('calendar',write?'readwrite':'readonly'),store=tx.objectStore('calendar'),get=write?store.put({schema:1,revision:1,state:write},'current'):store.get('current');tx.oncomplete=()=>{open.result.close();resolve(write?null:get.result?.state||null)};tx.onerror=()=>reject(tx.error)};
  }),write);
  const saved=async page=>(await db(page))?.tasks||null;
  const until=async(read,good,why)=>{let got;for(let i=0;i<50;i++){got=await read();if(good(got))return got;await new Promise(r=>setTimeout(r,100))}assert.fail(why+': '+JSON.stringify(got))};
  const titles=async(page,want)=>until(async()=>((await saved(page))||[]).map(p=>p.title).sort(),got=>JSON.stringify(got)===JSON.stringify([...want].sort()),'saved plans should be '+want);
  const ready=page=>page.waitForFunction(()=>!document.querySelector('#site').inert,null,{polling:100});
  async function tab(context,route='/app/?nogl',at=now){const page=await context.newPage();page.on('pageerror',e=>context.errors.push(e.message));
    await page.clock.setFixedTime(at);
    await page.addInitScript(()=>{const wait=window.setTimeout;window.setTimeout=(run,ms,...rest)=>wait(run,ms===7000?120000:ms,...rest)});
    await page.goto(origin+route);await ready(page);if(route.startsWith('/app'))await page.locator('.plan.live').first().waitFor();return page}
  const open=async(page,id)=>{await page.locator(`.plan.live[data-id="${id}"]`).focus();await page.keyboard.press('Enter');await page.locator('#edit').waitFor()};
  const field=(page,name)=>page.locator(`#edit [name=${name}]`);
  const toast=(page,hasText)=>page.locator('#toast',{hasText}).waitFor();
  const settle=page=>page.waitForTimeout(500);
  const bring=async(page,name,text)=>{await page.locator('#bring').click();await page.locator('#pick').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)});await page.locator('.rows li, .panel-foot .err').first().waitFor()};
  const full=page=>page.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=()=>{throw Error('disk is full')};window.roomAgain=()=>{IDBObjectStore.prototype.put=put}});
  // Each scenario has its own empty profile, so two can run at a time.
  const queue=[],scenario=(...args)=>{if(!only||args[0].includes(only))queue.push(args)};
  async function play([name,tasks,run,options={}]){
    ran++;const context=await browser.newContext({viewport:{width:1360,height:800},timezoneId:'Asia/Ho_Chi_Minh',locale:'en-US',reducedMotion:'reduce',...options});context.errors=[];context.setDefaultTimeout(8000);
    try{if(tasks){const page=await context.newPage();await page.goto(origin+'/build.json');await db(page,calendar(tasks));await page.close()}
      await run(context);assert.deepEqual(context.errors,[]);console.log('PASS '+name)}
    catch(e){failed++;console.log('FAIL '+name+'\n  '+String(e.message).split('\n').slice(0,8).join('\n  '))}finally{await context.close()}
  }

  // ---- what is typed in the editor
  scenario('a plan being edited survives a change of window width',[A,B],async c=>{
    const page=await tab(c);await open(page,'plan-a');await field(page,'title').fill('Alpha draft');await field(page,'notes').fill('typed here');
    await page.setViewportSize({width:700,height:900});await settle(page);await page.setViewportSize({width:1100,height:800});await settle(page);
    assert.deepEqual([await field(page,'title').inputValue(),await field(page,'notes').inputValue()],['Alpha draft','typed here']);
    await page.locator('#save').click();await titles(page,['Alpha draft','Beta']);
  });
  scenario('a plan being edited survives a change of language',[A,B],async c=>{
    const page=await tab(c);await open(page,'plan-a');await field(page,'title').fill('Alpha draft');await page.locator('#lang').click();await settle(page);
    assert.equal(await field(page,'title').inputValue(),'Alpha draft');await page.locator('#edit h2',{hasText:'Sửa kế hoạch'}).waitFor();
    await page.locator('#save').click();await titles(page,['Alpha draft','Beta']);
  });
  scenario('a new plan being typed is still there after leaving the page and coming back',[A],async c=>{
    const page=await tab(c);await page.locator('#dock-text').fill('Gamma');await page.keyboard.press('Enter');await field(page,'notes').fill('typed here');
    await page.locator('.brand').click();await page.locator('#drop-form').waitFor();await page.goBack();await page.locator('#edit').waitFor();
    assert.deepEqual([await field(page,'title').inputValue(),await field(page,'notes').inputValue()],['Gamma','typed here']);assert.equal((await saved(page)).length,1);
  });
  scenario('a restored draft still notices a change made in another tab',[A,B],async c=>{
    const page=await tab(c),two=await tab(c);await open(page,'plan-a');await field(page,'title').fill('Alpha one');
    await open(two,'plan-a');await field(two,'title').fill('Alpha two');await two.locator('#save').click();await titles(page,['Alpha two','Beta']);
    await page.setViewportSize({width:1100,height:800});await settle(page);await page.locator('#save').click();await page.locator('#edit .theirs',{hasText:'Alpha two'}).waitFor();await titles(page,['Alpha two','Beta']);
  });
  scenario('a length that passes midnight is reported, not cut short',[A],async c=>{
    const page=await tab(c);await open(page,'plan-a');await field(page,'time').fill('23:00');await field(page,'duration').selectOption('120');await page.locator('#save').click();
    await page.locator('#edit .err',{hasText:'before midnight'}).waitFor();assert.deepEqual((await saved(page))[0],A);
    await field(page,'time').fill('22:00');await page.locator('#save').click();await until(()=>saved(page),t=>t[0].time==='22:00'&&t[0].duration===120,'two hours from 22:00');
  });
  scenario('typing a year digit by digit never breaks the page',[A],async c=>{
    const page=await tab(c);await open(page,'plan-a');for(const v of ['0002-01-04','0020-01-04','0203-01-04','2030-01-04'])await field(page,'date').fill(v);
    await page.locator('#save').click();await until(()=>saved(page),t=>t[0].date==='2030-01-04','the date typed last');
  });
  scenario('Undo after a change of language shows the plan again',[A,B],async c=>{
    const page=await tab(c);await open(page,'plan-a');await page.locator('#del').click();await titles(page,['Beta']);await page.locator('#lang').click();await settle(page);
    await page.locator('#toast button').click();await titles(page,['Alpha','Beta']);await page.locator('.plan.live[data-id="plan-a"]').waitFor();
  });
  scenario('a title with dollar signs is named exactly',[A],async c=>{
    const page=await tab(c);await page.locator('#dock-text').fill("A$$AP $& $' tomorrow 9am");await page.keyboard.press('Enter');await toast(page,"A$$AP $& $' landed on");
  });

  // ---- a typed sentence that cannot be saved as it is
  const typed=async(page,text)=>{await page.locator('#dock-text').fill(text);await page.keyboard.press('Enter')};
  const asked=async(page,hint,title,date,time,duration)=>{await page.locator('#edit .err',{hasText:hint}).waitFor();
    assert.deepEqual([(await field(page,'title').inputValue()).toLowerCase(),await field(page,'date').inputValue(),await field(page,'time').inputValue(),await field(page,'duration').inputValue()],[title.toLowerCase(),date,time,String(duration)])};
  const keepFromHome=async(page,text)=>{await page.locator('#drop-text').fill(text);await page.locator('#drop-form button').click();await page.locator('#keep').click();await ready(page)};
  for(const phrase of ['09:00-09:15','09:00 for 15 minutes'])scenario('revision: home preserves '+phrase,[A],async c=>{
    const page=await tab(c,'/?nogl');await keepFromHome(page,'Meeting 2030-01-10 '+phrase);
    await until(()=>saved(page),ts=>ts.length===2,'home plan saved');
    const item=(await saved(page)).find(p=>p.id!==A.id);
    assert.deepEqual([item.date,item.time,item.duration],['2030-01-10','09:00',15]);
  });
  for(const home of [false,true])scenario('revision: ask about a conditional meeting from '+(home?'home':'calendar'),[A],async c=>{
    const page=await tab(c,home?'/?nogl':'/app/?nogl'),text='Meeting 2030-01-10 09:00 for 60 minutes if confirmed';
    await (home?keepFromHome:typed)(page,text);
    await page.locator('#edit .err').waitFor({timeout:4000});await titles(page,['Alpha']);
    assert.equal(await field(page,'time').inputValue(),'09:00');
  });
  scenario('revision: a negative statement is not scheduled',[A],async c=>{
    const page=await tab(c);await typed(page,'The meeting will not take place on 2030-01-10 at 09:00 for 60 minutes');
    await settle(page);await titles(page,['Alpha']);
  });
  for(const classic of [false,true])scenario('revision: import a series with an exception via '+(classic?'Classic':'calendar'),[A],async c=>{
    const page=await tab(c),series=ics([lecture('09',['SEQUENCE:2','RRULE:FREQ=WEEKLY;COUNT=3','EXDATE:20300110T090000'])]);
    if(classic){
      await page.goto(origin+'/app/classic/');await page.waitForFunction(()=>window.FRI_COMMAND&&window.FRI_PREVIEW);
      await page.evaluate(()=>FRI_COMMAND('intake'));
      await page.locator('[name=files]').setInputFiles({name:'a.ics',mimeType:'text/calendar',buffer:Buffer.from(series)});
      await page.locator('#source-intake [type=submit]').click();
      await page.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===3);
      await page.evaluate(()=>FRI_PREVIEW.flush());await page.goto(origin+'/app/?nogl');await ready(page);
    }else{
      await bring(page,'a.ics',series);await page.locator('#add-all').click();
    }
    await titles(page,['Alpha','Lecture','Lecture']);
    const row=seq=>['UID:lecture@test','SUMMARY:Lecture','SEQUENCE:'+seq,'RECURRENCE-ID:20300110T090000','DTSTART:20300110T110000','DURATION:PT1H'];
    await bring(page,'a.ics',ics([row(1),lab]));await page.locator('#add-all').click();
    await titles(page,['Alpha','Lab','Lecture','Lecture']);
    await bring(page,'a.ics',ics([row(3)]));await page.locator('#add-all').click();
    await titles(page,['Alpha','Lab','Lecture','Lecture','Lecture']);
  });
  for(const home of [false,true])scenario('revision: keep a ten minute plan from '+(home?'home':'calendar'),[A],async c=>{
    const page=await tab(c,home?'/?nogl':'/app/?nogl');
    await (home?keepFromHome:typed)(page,'Call 2030-01-10 09:00-09:10');
    const ts=await until(()=>saved(page),ts=>ts.length===2,'ten minute plan saved');
    assert.equal(ts.find(t=>t.id!==A.id).duration,10);
  });
  scenario('revision: keep an uncertain sentence for confirmation after leaving home',[A],async c=>{
    const page=await tab(c,'/?nogl');await keepFromHome(page,'Maybe meeting 2030-01-10 09:00 for 60 minutes');
    await page.locator('#edit .err').waitFor({timeout:4000});await titles(page,['Alpha']);
  });
  scenario('a sentence that moves a plan asks before it adds a second one',[A],async c=>{
    const page=await tab(c);await typed(page,'move team meeting to Friday 3 pm');await page.locator('#edit .err',{hasText:'leaves the old one'}).waitFor();
    assert.equal(await field(page,'time').inputValue(),'15:00');assert.equal((await saved(page)).length,1);
  });
  scenario('a sentence from the home page that moves a plan asks too',[A],async c=>{
    const page=await tab(c,'/?nogl');await page.locator('#lang').click();await settle(page);await keepFromHome(page,'Dời họp nhóm sang thứ sáu 15:00');
    await page.locator('#edit .err',{hasText:'giữ nguyên kế hoạch cũ'}).waitFor();assert.equal((await saved(page)).length,1);
  });
  scenario('a plan from the home page that passes midnight is kept and explained',[A],async c=>{
    const page=await tab(c,'/?nogl');await keepFromHome(page,'call mom tomorrow 11:45 pm');await asked(page,'before midnight','call mom','2030-01-03','23:45',30);
    await field(page,'duration').selectOption('15');await page.locator('#save').click();await titles(page,['Alpha','Call mom']);
  });
  scenario('a typed plan that passes midnight names the real problem',[A],async c=>{
    const page=await tab(c);await typed(page,'call mom tomorrow 11:45 pm');await asked(page,'before midnight','call mom','2030-01-03','23:45',30);assert.equal(await page.locator('#edit .err',{hasText:'Choose a day'}).count(),0);
  });
  scenario('a typed plan that cannot be stored opens in the editor',[A],async c=>{
    const page=await tab(c);await full(page);await typed(page,'dentist tomorrow 9 am');await toast(page,'could not be saved');await asked(page,'could not be saved','dentist','2030-01-03','09:00',30);
    await page.evaluate(()=>roomAgain());await page.locator('#save').click();await titles(page,['Alpha','Dentist']);
  });
  // ---- leaving the sample week
  scenario('the first own plan never overlaps the sample week',null,async c=>{
    const page=await tab(c,'/app/?nogl#fri-capture='+encodeURIComponent('dentist on 02/01/2030 at 9:30')+'&fri-authored='+encodeURIComponent(now.toISOString()));
    await page.locator('#edit').waitFor();assert.equal(await field(page,'date').inputValue(),day);assert.equal(await field(page,'time').inputValue(),'09:30');
    await page.locator('#save').click();await until(()=>saved(page),t=>t?.length===1,'the plan is saved without a question');
  });
  scenario('work planned for a sample deadline leaves with the sample week',null,async c=>{
    const page=await tab(c);await open(page,'example-9');await page.locator('#w-go').click();await toast(page,'work blocks added');
    await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await titles(page,['Gamma']);
  });
  scenario('a restore that cannot be stored does not turn the sample week into a real calendar',null,async c=>{
    const page=await tab(c);await full(page);await page.locator('#restore-file').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await Backup.create(calendar([A]))))});
    await page.locator('#r-go').click();await toast(page,'could not be saved');await page.evaluate(()=>roomAgain());assert.equal(await page.locator('#sample').isVisible(),true);
    await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await titles(page,['Gamma']);
  });
  scenario('a large indented backup from an earlier version can be restored',[A],async c=>{
    const page=await tab(c),many=Array.from({length:9000},(_,i)=>({...B,notes:'n'.repeat(680),id:'m'+i,title:'Lesson '+i,date:'2031-0'+(1+i%9)+'-'+String(1+i%28).padStart(2,'0')}));
    const buffer=Buffer.from(JSON.stringify(await Backup.create(calendar(many)),null,2));assert.ok(buffer.length>8*1024*1024&&buffer.length<16*1024*1024,String(buffer.length));
    await page.locator('#restore-file').setInputFiles({name:'b.json',mimeType:'application/json',buffer});await page.locator('#r-go').waitFor();
  });
  // The other tab saved while this one could not hear it.
  const unheard=async c=>{const page=await tab(c),two=await c.newPage();await two.goto(origin+'/build.json');await db(two,calendar([A]));return page};
  scenario('a plan added to the sample week joins a calendar started in another tab',null,async c=>{
    const page=await unheard(c);await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await titles(page,['Alpha','Gamma']);
    await page.locator('.plan.live[data-id="plan-a"]').waitFor();assert.equal(await page.locator('#sample').isVisible(),false);
    await page.locator('#toast button').click();await titles(page,['Alpha']);
  });
  scenario('starting empty keeps a calendar started in another tab, and later plans are saved',null,async c=>{
    const page=await unheard(c);await page.locator('#fresh').click();await toast(page,'changed in another tab');await page.locator('.plan.live[data-id="plan-a"]').waitFor();assert.equal(await page.locator('#sample').isVisible(),false);await titles(page,['Alpha']);
    await page.locator('#dock-text').fill('Delta today 3pm');await page.keyboard.press('Enter');await titles(page,['Alpha','Delta']);
  });
  scenario('saving works again after the browser drops the storage connection',[A],async c=>{
    const page=await c.newPage();page.on('pageerror',e=>c.errors.push(e.message));await page.clock.setFixedTime(now);
    // Safari and Chrome can close a connection by themselves; they send "close" and every later transaction throws.
    await page.addInitScript(()=>{const open=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...a){const r=open.apply(this,a);r.addEventListener('success',()=>{window.lastDb=r.result});return r}});
    await page.goto(origin+'/app/?nogl');await ready(page);await page.locator('.plan.live').first().waitFor();
    await page.evaluate(()=>{const d=window.lastDb;d.close();d.dispatchEvent(new Event('close'))});
    await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await titles(page,['Alpha','Gamma']);
  });

  // ---- a calendar that cannot be opened
  const shut=async(c,script)=>{await c.addInitScript(script);const page=await c.newPage();page.on('pageerror',e=>c.errors.push(e.message));await page.clock.setFixedTime(now);await page.goto(origin+'/app/?nogl');await ready(page);return page};
  scenario('a browser that cannot save shows an empty calendar and keeps saying so',null,async c=>{
    const page=await shut(c,()=>{IDBFactory.prototype.open=()=>{throw Error('no storage')}});const bar=page.locator('#unsaved');await bar.waitFor();
    assert.equal(await page.locator('.plan.live').count(),0);await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await page.locator('.plan.live').waitFor();
    assert.match(await bar.innerText(),/disappear when you close/);await page.locator('#lang').click();await settle(page);assert.match(await bar.innerText(),/khi đóng trang/);
  });
  scenario('a calendar whose database is gone is not replaced by example plans',null,async c=>{
    const page=await shut(c,()=>{localStorage.setItem('fri-web-calendar-v1-migrated-v2','1')});await page.locator('#unsaved').waitFor();
    assert.equal(await page.locator('.plan.live').count(),0);assert.equal(await page.locator('#sample').isVisible(),false);assert.equal(await db(page),null);
  });

  scenario('a restored backup starts a new calendar when the database is gone',null,async c=>{
    const page=await shut(c,()=>{localStorage.setItem('fri-web-calendar-v1-migrated-v2','1')});await page.locator('#unsaved',{hasText:'is missing'}).waitFor();
    const chooser=page.waitForEvent('filechooser');await page.locator('#find-backup').click();await (await chooser).setFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await Backup.create(calendar([A]))))});
    assert.equal(await db(page),null);await page.locator('#r-go').click();await titles(page,['Alpha']);assert.equal(await page.locator('#unsaved').isVisible(),false);await page.reload();await page.locator('.plan.live[data-id="plan-a"]').waitFor();
    await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await titles(page,['Alpha','Gamma']);
  });
  scenario('a calendar that came back by itself is never replaced by the restore',null,async c=>{
    const page=await shut(c,()=>{localStorage.setItem('fri-web-calendar-v1-migrated-v2','1')});await page.locator('#unsaved').waitFor();await db(page,calendar([B]));
    await page.locator('#restore-file').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await Backup.create(calendar([A]))))});await page.locator('#r-go').click();
    await toast(page,'changed in another tab');await titles(page,['Beta']);await page.locator('.plan.live[data-id="plan-b"]').waitFor();
  });

  const occurrence=(date,seq,duration='PT1H',rule='')=>['UID:lecture@test','SUMMARY:Lecture','DTSTART:'+date,'DURATION:'+duration,'SEQUENCE:'+seq,...rule?['RRULE:'+rule]:[]];
  const weekly='FREQ=WEEKLY;COUNT=2';
  for(const [kind,first,next] of [
    ['changed weekly hour',occurrence('20300103T090000',1,'PT1H',weekly),occurrence('20300103T140000',2,'PT1H',weekly)],
    ['changed weekly day',occurrence('20300103T090000',1,'PT1H',weekly),occurrence('20300104T090000',2,'PT1H',weekly)],
    ['overnight move',occurrence('20300103T090000',1),occurrence('20300103T230000',2,'PT3H')],
    ['extended past midnight',occurrence('20300103T230000',1),occurrence('20300103T230000',2,'PT3H')],
    ['longer overnight series',occurrence('20300103T230000',1,'PT2H',weekly),occurrence('20300103T230000',2,'PT27H',weekly)]
  ])scenario('consistent: review the entire '+kind,null,async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([first]));await page.locator('#add-all').click();
    await page.locator('#add-all').waitFor({state:'detached'});const before=await saved(page);assert.ok(before.length);
    await bring(page,'a.ics',ics([next,lab]));
    const warning=await page.locator('#panel').innerText();
    await page.locator('#add-all').click();await until(()=>saved(page),ts=>ts.some(t=>t.title==='Lab'),'unrelated event saved');
    assert.deepEqual((await saved(page)).filter(t=>t.title!=='Lab'),before);
    assert.match(warning,/changes to existing plans/);
  });
  scenario('consistent: a longer series still imports new occurrences',null,async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([occurrence('20300103T090000',1,'PT1H',weekly)]));
    await page.locator('#add-all').click();await titles(page,['Lecture','Lecture']);
    await bring(page,'a.ics',ics([occurrence('20300103T090000',2,'PT1H','FREQ=WEEKLY;COUNT=3')]));
    await page.locator('#add-all').click();await titles(page,['Lecture','Lecture','Lecture']);
  });
  scenario('consistent: a stale preview cannot append a second part of a moved plan',[A],async c=>{
    const page=await tab(c),other=await tab(c);
    await bring(page,'a.ics',ics([occurrence('20300103T230000',2,'PT3H'),lab]));
    await bring(other,'a.ics',ics([occurrence('20300103T090000',1)]));await other.locator('#add-all').click();
    await titles(page,['Alpha','Lecture']);await settle(page);
    await page.locator('#add-all').click();await until(()=>saved(page),ts=>ts.some(t=>t.title==='Lab'),'unrelated event saved');
    await titles(page,['Alpha','Lab','Lecture']);assert.equal((await saved(page)).find(p=>p.title==='Lecture').time,'09:00');
  });
  scenario('consistent: the preview limit keeps the final overnight appointment whole',null,async c=>{
    const page=await tab(c),first=Array.from({length:499},(_,i)=>['UID:event-'+i,'SUMMARY:Plan '+i,'DTSTART:20300103T090000','DURATION:PT1H']);
    await bring(page,'a.ics',ics([...first,occurrence('20300104T230000',1,'PT3H')]));
    assert.equal(await page.locator('.rows li').count(),499);
    await page.locator('#panel .note',{hasText:'Only the first 500'}).waitFor();
  });
  // ---- bringing plans in
  scenario('importing a calendar again adds what is new and leaves moved events alone',null,async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([lecture()]));await page.locator('#add-all').click();await titles(page,['Lecture']);
    await bring(page,'a.ics',ics([lecture('14',['SEQUENCE:1']),lab]));await page.locator('#panel .note',{hasText:'1 changes to existing plans'}).waitFor();await page.locator('#add-all').click();await titles(page,['Lab','Lecture']);
    assert.equal((await saved(page)).find(p=>p.title==='Lecture').time,'09:00');
    await bring(page,'a.ics',ics([lecture(),lab]));assert.equal(await page.locator('.rows .note',{hasText:'Already in your calendar'}).count(),2);
  });
  scenario('a day left out of a new series is not called a change to a saved plan',null,async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([lecture('09',['RRULE:FREQ=WEEKLY;COUNT=4','EXDATE:20300110T090000'])]));
    assert.equal(await page.locator('.rows li').count(),3);assert.equal(await page.locator('#panel .note',{hasText:'changes to existing plans'}).count(),0);
  });
  scenario('an imported all-day event can be given a time',null,async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([['UID:trip@test','SUMMARY:Trip','DTSTART;VALUE=DATE:20300104','DTEND;VALUE=DATE:20300105']]));
    await page.locator('.rows [name=duration]').selectOption('60');await page.locator('.rows [name=time]').fill('09:00');await page.locator('.rows [name=time]').blur();await page.locator('#add-all').click();
    await until(()=>saved(page),t=>t?.length===1&&t[0].time==='09:00'&&t[0].duration===60&&!t[0].allDay,'one hour from 09:00');
  });
  scenario('an imported event stretched past midnight is saved on both days',null,async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([lecture('22')]));await page.locator('.rows [name=duration]').selectOption('180');await page.locator('#add-all').click();
    await until(()=>saved(page),t=>t?.length===2&&t.map(p=>p.date+p.time+p.duration).sort().join()==='2030-01-0322:00120,2030-01-0400:0060','two parts');
  });
  scenario('plans that cannot be stored stay in the import list',[A],async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([lecture(),lab]));await full(page);await page.locator('.rows [name=title]').first().fill('Lecture renamed');await page.locator('.rows [name=title]').first().blur();
    await page.locator('#add-all').click();await toast(page,'could not be saved');assert.equal(await page.locator('.rows [name=title]').first().inputValue(),'Lecture renamed');
    await page.evaluate(()=>roomAgain());await page.locator('#add-all').click();await titles(page,['Alpha','Lab','Lecture renamed']);
  });
  scenario('a table keeps its titles as written',null,async c=>{
    const page=await tab(c);await bring(page,'a.csv','title,date,time,duration\nCarry on,2030-01-04,09:00,30\n');assert.equal(await page.locator('.rows [name=title]').inputValue(),'Carry on');
  });
  scenario('a file with more plans than fit in the list says so',null,async c=>{
    const page=await tab(c);await bring(page,'a.csv','title,date,time,duration\n'+Array.from({length:520},(_,i)=>`Plan ${i},2030-02-${String(1+i%28).padStart(2,'0')},${String(i%24).padStart(2,'0')}:00,30`).join('\n'));
    assert.equal(await page.locator('.rows li').count(),500);await page.locator('#panel .note',{hasText:'Only the first 500'}).waitFor();
  });

  // ---- backups and other files
  const restore=async(page,file)=>{await page.locator('#restore-file').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});await page.locator('#r-go').waitFor()};
  scenario('a backup with damaged parts says that they were left out',[A],async c=>{
    const page=await tab(c),file=await Backup.create({...calendar([B]),widgets:['upnext','<b>']});await restore(page,file);await page.locator('#panel .err',{hasText:'could not be read and are left out'}).waitFor();
    await page.locator('#r-go').click();await toast(page,'Backup restored. Some parts of the backup');await titles(page,['Beta']);
    await page.locator('#lang').click();await settle(page);await restore(page,file);await page.locator('#r-go').click();await toast(page,'Đã khôi phục bản sao. Một số phần');
  });
  scenario('an older backup says that it has no check, a sound one says nothing more',[A],async c=>{
    const page=await tab(c);await restore(page,{format:'fri-backup',schema:1,state:calendar([B])});await page.locator('#r-go').click();await toast(page,'no check for damage');assert.equal(await page.locator('#toast',{hasText:'left out'}).count(),0);
    await restore(page,await Backup.create(calendar([A])));assert.equal(await page.locator('#panel .err').count(),0);await page.locator('#r-go').click();await titles(page,['Alpha']);assert.match(await page.locator('#toast span').first().innerText(),/^Backup restored\.$/);
  });
  scenario('a failed export is not called a change that was not saved',[plan('plan-n','Night run','02:30',{date:'2030-03-10'})],async c=>{
    const page=await tab(c,'/app/?nogl',new Date('2030-03-10T15:00:00Z'));await page.locator('#more').click();await page.locator('#m-ics').click();
    await toast(page,'“Night run” cannot be exported: the clocks change around Sunday 10 March, 2:30 am');
  },{timezoneId:'America/New_York'});

  // ---- plans handed over by the browser extension
  const handed=(text,stamp)=>'/app/?nogl#fri-capture='+encodeURIComponent(text)+'&fri-authored='+encodeURIComponent(stamp);
  scenario('revision: preserve a short appointment from the extension',[A],async c=>{
    const page=await tab(c,handed('Call 2030-01-10 09:00 for 10 minutes',now.toISOString()));
    assert.equal(await field(page,'duration').inputValue(),'10');
    await titles(page,['Alpha']);await page.locator('#save').click();
    const ts=await until(()=>saved(page),ts=>ts.length===2,'short appointment from the extension saved');
    assert.equal(ts.find(t=>t.id!==A.id).duration,10);
  });
  const draftOf=async page=>{await page.locator('#edit').waitFor();return [await field(page,'title').inputValue(),await field(page,'date').inputValue(),await field(page,'time').inputValue()]};
  scenario('a message typed just before midnight keeps the day it was typed',[A],async c=>{
    const page=await tab(c,handed('Hẹn họp nhóm ngày mai lúc 14h30','2030-01-02T16:59:40Z'),'2030-01-02T17:00:10Z');
    assert.deepEqual(await draftOf(page),['họp nhóm','2030-01-03','14:30']);assert.equal(await page.locator('#edit .err').count(),0);
  });
  scenario('an old message is never given a day by itself',[A],async c=>{
    const page=await tab(c,handed('Hẹn họp nhóm ngày mai lúc 14h30','2030-01-01T01:00:00Z'));
    assert.deepEqual(await draftOf(page),['họp nhóm',day,'14:30']);await page.locator('#edit .err',{hasText:'Choose a day'}).waitFor();
  });
  scenario('a message that moves a plan says that saving adds a new one',[A],async c=>{
    const page=await tab(c,handed('Dời họp nhóm sang ngày 08/01/2030 lúc 15h',now.toISOString()));
    assert.deepEqual(await draftOf(page),['họp nhóm','2030-01-08','15:00']);await page.locator('#edit .err',{hasText:'leaves the old one'}).waitFor();
    await page.locator('#save').click();await titles(page,['Alpha','họp nhóm']);
  });

  // ---- finished days, all-day plans and the list
  const finished=async page=>(await db(page)).finished;
  const finish=async c=>{const page=await c.newPage();await page.goto(origin+'/build.json');await db(page,{...calendar([{...A,done:true}]),finished:[day,'2030-01-03']});await page.close();return tab(c)};
  scenario('a finished day opens again when it gets a new plan, and Undo closes it',null,async c=>{
    const page=await finish(c);await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await titles(page,['Alpha','Gamma']);assert.deepEqual(await finished(page),['2030-01-03']);
    await page.locator('#toast button').click();await titles(page,['Alpha']);assert.deepEqual((await finished(page)).sort(),[day,'2030-01-03']);
  });
  scenario('a finished day opens again when its plan is marked not done',null,async c=>{
    const page=await finish(c);await open(page,'plan-a');await page.locator('#did').click();await until(()=>saved(page),t=>t[0].done===false,'not done');assert.deepEqual(await finished(page),['2030-01-03']);
  });
  scenario('editing the title of a done plan leaves the finished day alone',null,async c=>{
    const page=await finish(c);await open(page,'plan-a');await field(page,'title').fill('Alpha two');await page.locator('#save').click();await titles(page,['Alpha two']);assert.deepEqual(await finished(page),[day,'2030-01-03']);
  });
  scenario('an all-day plan has no clock time in the month',[plan('plan-h','Holiday','00:00',{duration:1440,allDay:true})],async c=>{
    await c.addInitScript(()=>localStorage.setItem('fri-view','month'));const page=await tab(c),mat=page.locator('.plan.live[data-id="plan-h"]');
    assert.doesNotMatch(await mat.innerText(),/12 am/);assert.equal(await mat.getAttribute('aria-label'),'Holiday, Wednesday 2 January, All day');
  });
  scenario('Done in the list keeps the keyboard where it was',[A,B],async c=>{
    const page=await tab(c);await page.getByRole('radio',{name:'List'}).check({force:true});const did=page.locator('[data-done="plan-b"]');await did.focus();await page.keyboard.press('Enter');await until(()=>saved(page),t=>t.find(p=>p.id==='plan-b').done,'Beta done');
    await page.waitForFunction(()=>document.activeElement?.dataset?.done==='plan-b',null,{polling:100});
  });

  // ---- unfinished typing while something else happens
  const closedDatabase=()=>{if(!sessionStorage.getItem('opens'))IDBFactory.prototype.open=()=>{const r={};setTimeout(()=>r.onerror?.({}));return r}};
  const slow=()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){const r=put.apply(this,a),store=this,end=performance.now()+600,spin=()=>{if(performance.now()<end)store.get('current').onsuccess=spin};spin();return r}};
  const loaded=page=>page.waitForFunction(()=>document.querySelector('#site')?.inert===false&&document.querySelector('#period')?.textContent,null,{polling:100});
  const fromHome=async(page,text)=>{await page.locator('#nav [data-go=home]').first().click();await page.locator('#drop-text').fill(text);await page.locator('#drop-form button').click();await page.locator('#keep').click();await loaded(page)};
  const value=(page,name)=>until(async()=>(await field(page,name).count())?field(page,name).inputValue():null,v=>v!==null,'the editor is open');
  const startImport=async(page,text)=>{await page.locator('#bring').click();await page.locator('#paste textarea').fill(text)};
  scenario('a draft waits while the saved calendar cannot be opened',[A],async c=>{
    const page=await tab(c);await open(page,'plan-a');await field(page,'title').fill('Alpha typed');await page.addInitScript(closedDatabase);await page.reload();await loaded(page);
    assert.equal(await value(page,'title'),'Alpha typed');await page.locator('#edit .err',{hasText:'could not be opened'}).waitFor();assert.equal(await page.locator('#copy').count(),0);
    await field(page,'title').press('End');await page.keyboard.type('!');await page.locator('#save').click();await page.locator('#edit .err',{hasText:'could not be opened'}).waitFor();
    await page.evaluate(()=>sessionStorage.setItem('opens','1'));await page.reload();await loaded(page);assert.equal(await value(page,'title'),'Alpha typed!');await page.locator('#save').click();await titles(page,['Alpha typed!']);
  });
  scenario('a changed example goes on as an own plan when the sample week ends',null,async c=>{
    const page=await tab(c);await open(page,'example-4');await field(page,'title').fill('My gym');await page.locator('#fresh').click();await page.locator('#edit h2',{hasText:'New plan'}).waitFor();assert.equal(await page.locator('#copy').count(),0);
    await page.locator('#save').click();await titles(page,['My gym']);
  });
  scenario('an example renamed before a change of language is saved without a conflict',null,async c=>{
    const page=await tab(c);await open(page,'example-4');await field(page,'title').fill('My gym');await page.locator('#lang').click();await settle(page);assert.equal(await value(page,'title'),'My gym');
    await page.locator('#save').click();await page.locator('#edit').waitFor({state:'detached'});await page.locator('.plan.live[data-id="example-4"]',{hasText:'My gym'}).waitFor();
  });
  scenario('a sentence from the home page that is dropped leaves the sample week',null,async c=>{
    const page=await tab(c);const n=await page.locator('.plan.live').count();await fromHome(page,'Meeting moved to Friday 3pm');await page.locator('#edit').waitFor();await page.locator('#shut').click();await page.locator('#drop-it').click();
    await until(()=>page.locator('.plan.live').count(),x=>x===n,'the sample week is back');
  });
  scenario('Undo reaches the plan that is open',[A,B],async c=>{
    const page=await tab(c),box=await page.locator('.plan.live[data-id="plan-a"]').boundingBox();await page.mouse.move(box.x+30,box.y+8);await page.mouse.down();await page.mouse.move(box.x+30,box.y+120,{steps:4});await page.mouse.up();
    await until(()=>saved(page),t=>t.find(p=>p.id==='plan-a').time!=='09:00','the plan has moved');await open(page,'plan-a');await field(page,'notes').fill('typed');await page.locator('#toast button').click();
    await until(()=>field(page,'time').inputValue(),v=>v==='09:00','the form shows the time as it is saved');assert.equal(await field(page,'notes').inputValue(),'typed');
    await page.locator('#save').click();await until(()=>saved(page),t=>t.find(p=>p.id==='plan-a').notes==='typed'&&t.find(p=>p.id==='plan-a').time==='09:00','both are saved');
  });
  scenario('Undo closes the plan it takes away',[A],async c=>{
    const page=await tab(c);await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await titles(page,['Alpha','Gamma']);await page.locator('.plan.live',{hasText:'Gamma'}).focus();await page.keyboard.press('Enter');await page.locator('#edit').waitFor();
    await page.locator('#toast button').click();await page.locator('#edit').waitFor({state:'detached'});await titles(page,['Alpha']);
  });
  scenario('a sentence behind another one is offered when the editor closes',[A],async c=>{
    const page=await tab(c);await page.locator('#dock-text').fill('half a sentence');await open(page,'plan-a');await field(page,'title').fill('Alpha typed');await fromHome(page,'Gamma today 9am');
    await page.locator('#keep-on').click();await page.locator('#save').click();await titles(page,['Alpha typed']);await until(()=>field(page,'title').count().then(n=>n?field(page,'title').inputValue():''),v=>v==='Gamma','the waiting sentence opens');
    assert.equal(await page.locator('#dock-text').inputValue(),'half a sentence');await page.locator('#edit .err',{hasText:'overlaps Alpha typed'}).waitFor();
  });
  scenario('text to import outlives a cancelled restore, another file and a file that cannot be read',[A],async c=>{
    const page=await tab(c),text='Lunch with Mai 3 January 12:00',again=async()=>{if(!await page.locator('#paste').count())await page.locator('#bring').click();assert.equal(await page.locator('#paste textarea').inputValue(),text)};await startImport(page,text);
    await page.locator('#pick').setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from('{bad')});await page.locator('.panel-foot .err').waitFor();await again();
    await page.locator('#restore-file').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await Backup.create(calendar([B]))))});await page.locator('#r-no').click();await again();
    await page.locator('#pick').setInputFiles({name:'x.csv',mimeType:'text/csv',buffer:Buffer.from('title,date,time,duration\nChess,2030-01-04,10:00,60\n')});await page.locator('#add-all').click();await titles(page,['Alpha','Chess']);await again();
    await page.locator('#paste button').click();await page.locator('#add-all').click();await until(()=>saved(page),t=>t.length===3,'the text is added');await page.locator('#bring').click();assert.equal(await page.locator('#paste textarea').inputValue(),'');
  });
  scenario('the length and an empty day come back as they were typed',[A],async c=>{
    const page=await tab(c);await open(page,'plan-a');await field(page,'duration').selectOption('180');await field(page,'time').fill('22:30');await page.reload();await loaded(page);
    assert.equal(await value(page,'duration'),'180');await page.locator('#save').click();await page.locator('#edit .err',{hasText:'before midnight'}).waitFor();
    await field(page,'time').fill('10:00');await page.locator('#edit [value=deadline]').check({force:true});await page.reload();await loaded(page);await page.locator('#edit [value=schedule]').check({force:true});assert.equal(await value(page,'duration'),'180');
    await field(page,'date').fill('');await page.reload();await loaded(page);assert.equal(await value(page,'date'),'');await page.locator('#save').click();await page.locator('#edit .err',{hasText:'Choose a day'}).waitFor();assert.equal((await saved(page))[0].duration,60);
  });
  scenario('two quick presses save once',[plan('plan-a','Essay','17:00',{kind:'deadline',duration:0,date:'2030-01-05'}),B],async c=>{
    const page=await tab(c),two=await tab(c),twice=id=>page.evaluate(id=>{const b=document.querySelector(id);b.click();b.click()},id);await open(page,'plan-b');await field(page,'title').fill('Beta typed');
    await open(two,'plan-b');await two.locator('#del').click();await page.locator('#copy').waitFor();await twice('#copy');await settle(page);await titles(page,['Essay','Beta typed']);
    await two.close();await page.evaluate(()=>document.querySelector('#today').click());await page.locator('.plan.live[data-id="plan-a"]').waitFor();await open(page,'plan-a');await twice('#w-go');await settle(page);
    const names=(await until(()=>saved(page),t=>t.some(p=>p.assignmentKey),'work blocks')).filter(p=>p.assignmentKey).map(p=>p.title);assert.equal(new Set(names).size,names.length,String(names));
  });
  scenario('the first plan saved twice at once is no error',null,async c=>{
    const page=await tab(c);await page.evaluate(()=>{const box=document.querySelector('#dock-text');box.value='Gamma today 1pm';box.form.requestSubmit();document.querySelector('#lang').click()});
    await titles(page,['Gamma']);await settle(page);assert.equal(await page.locator('#edit').count(),0);assert.deepEqual(await page.locator('.plan.live b').allInnerTexts(),['Gamma']);
  });
  scenario('a save that ends after a change of language is drawn',[A,B],async c=>{
    const page=await tab(c);await page.evaluate(slow);const press=id=>page.evaluate(id=>{document.querySelector(id).click();document.querySelector('#lang').click()},id),drawn=want=>until(()=>page.locator('.plan.live b').allInnerTexts(),got=>JSON.stringify(got.sort())===JSON.stringify(want),'the week shows '+want);
    await open(page,'plan-a');await press('#del');await drawn(['Beta']);
    await open(page,'plan-b');await field(page,'title').fill('Beta typed');await press('#save');await titles(page,['Beta typed']);await page.locator('#edit').waitFor({state:'detached'});
    await page.locator('#restore-file').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await Backup.create(calendar([A]))))});await page.locator('#r-go').waitFor();await press('#r-go');await drawn(['Alpha']);
  });
  scenario('a restore that ends on the home page breaks nothing',[A],async c=>{
    const page=await tab(c);await page.evaluate(slow);await page.locator('#restore-file').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await Backup.create(calendar([B]))))});await page.locator('#r-go').waitFor();
    await page.evaluate(()=>{document.querySelector('#r-go').click();document.querySelector('#nav [data-go=home]').click()});await titles(page,['Beta']);await toast(page,'Backup restored');
  });
  scenario('without storage an undone plan holds nobody back',null,async c=>{
    await c.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('denied','SecurityError')}}));const page=await c.newPage();await page.goto(origin+'/app/?nogl');await loaded(page);let asked=0;page.on('dialog',d=>{asked++;return d.accept()});
    await page.locator('#dock-text').fill('Gamma today 1pm');await page.keyboard.press('Enter');await page.locator('.plan.live').waitFor();await page.locator('#toast button').click();await page.locator('.plan.live').waitFor({state:'detached'});
    await page.evaluate(()=>{setTimeout(()=>location.assign('/pricing/'),0)});await page.waitForURL('**/pricing/');assert.equal(asked,0);
  });
  scenario('the keyboard follows into the editor and to a conflict',[A,B],async c=>{
    const page=await tab(c),two=await tab(c),inside=()=>page.evaluate(()=>!!document.activeElement.closest('#panel'));await open(page,'plan-a');assert.equal(await inside(),true);await field(page,'title').fill('Alpha one');
    await open(two,'plan-a');await field(two,'title').fill('Alpha two');await two.locator('#save').click();await titles(two,['Alpha two','Beta']);await settle(page);
    await page.locator('#save').focus();await page.keyboard.press('Enter');await page.locator('#mine').waitFor();assert.equal(await inside(),true);assert.equal(await page.evaluate(()=>document.activeElement.id),'','no button is chosen for the person');
  });
  scenario('damaged notes about typing are left alone',[A],async c=>{
    const page=await tab(c),broken=date=>({...A,id:'web-x',title:'Broken',date});
    for(const v of [{plan:{draft:broken('2030-99-99'),base:null,start:broken('2030-99-99')}},{next:[{plan:broken('2030-02-31')}]},{next:{plan:broken(day)}},{plan:{draft:{...broken(day),category:{}},base:null,start:{}}}]){
      await page.evaluate(v=>sessionStorage.setItem('fri-typed',JSON.stringify(v)),v);await page.reload();await loaded(page);await page.locator('.plan.live[data-id="plan-a"]').waitFor();assert.equal(await page.locator('#edit').count(),0)}
    await titles(page,['Alpha']);
  });
  scenario('a full page storage is said at the sentence box',[A],async c=>{
    const page=await tab(c);await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}});await page.locator('#dock-text').pressSequentially('Gam');await toast(page,'cannot keep');
  });
  scenario('the sentence on the home page survives a change of language',null,async c=>{
    const page=await tab(c,'/?nogl');await page.locator('#drop-text').fill('Dinner with Lan');await page.locator('#lang').click();await settle(page);assert.equal(await page.locator('#drop-text').inputValue(),'Dinner with Lan');
  });
  scenario('a double click on a link leaves one step back',null,async c=>{
    const page=await tab(c,'/?nogl');await page.emulateMedia({reducedMotion:'no-preference'});await page.reload();await ready(page);const before=await page.evaluate(()=>history.length);
    await page.locator('#nav .nav-end [data-go=app]').dblclick();await page.waitForFunction(()=>document.body.dataset.route==='app',null,{polling:100});await settle(page);assert.equal(await page.evaluate(()=>history.length),before+1);
  },{reducedMotion:'no-preference'});

  scenario('typing during a slow save keeps the later edit',[A],async c=>{
    const page=await tab(c);await page.evaluate(slow);await open(page,'plan-a');await field(page,'title').fill('First edit');
    await page.evaluate(()=>{
      document.querySelector('#save').click();
      const f=document.querySelector('#edit [name=title]');f.value='Later edit';f.dispatchEvent(new Event('input',{bubbles:true}));
    });
    await titles(page,['First edit']);await settle(page);
    assert.equal(await field(page,'title').count(),1);assert.equal(await field(page,'title').inputValue(),'Later edit');
    await page.locator('#save').click();await titles(page,['Later edit']);
  });

  scenario('review: replacing a calendar requires a new decision after another tab adds a plan',[A],async c=>{
    const page=await tab(c),other=await tab(c);await restore(page,await Backup.create(calendar([])));
    await other.locator('#dock-text').fill('Beta today 11am');await other.keyboard.press('Enter');await titles(other,['Alpha','Beta']);
    await page.locator('.plan.live',{hasText:'Beta'}).waitFor();await page.locator('#r-go').click();await settle(page);
    await titles(page,['Alpha','Beta']);assert.match(await page.locator('#panel').innerText(),/current 2 plans/);
    await page.locator('#r-go').click();await titles(page,[]);
  });
  scenario('review: two assignments that cannot both fit never cause a partial import',[A],async c=>{
    const page=await tab(c),text=JSON.stringify(['Essay','Lab'].map(title=>({title,kind:'task',dueDate:'2030-01-08',dueTime:'09:00',effortMinutes:300,leadDays:1})));
    await startImport(page,text);await page.locator('#paste button').click();
    assert.equal(await page.locator('#add-all').isDisabled(),true);assert.match(await page.locator('#panel').innerText(),/not enough free time/);
    await titles(page,['Alpha']);await page.locator('#again').click();assert.equal(await page.locator('#paste textarea').inputValue(),text);
    await page.locator('#paste button').click();await page.locator('.rows [type=checkbox]').last().uncheck();
    await page.locator('#add-all').click();await until(()=>saved(page),ts=>ts.length===7&&ts.some(t=>t.title==='Essay'),'selected assignment saved');
  });
  scenario('review: overlapping rows in one import warn before saving',[A],async c=>{
    const page=await tab(c);await startImport(page,JSON.stringify(['Meeting','Lab'].map((title,i)=>({title,kind:'schedule',date:'2030-01-05',time:i?'10:30':'10:00',duration:60}))));
    await page.locator('#paste button').click();assert.match(await page.locator('.rows').innerText(),/overlaps Meeting/);
    await page.locator('.rows [type=checkbox]').first().uncheck();assert.doesNotMatch(await page.locator('.rows').innerText(),/overlaps/);
  });
  scenario('review: OCR relative dates cannot use the upload date',[A],async c=>{
    const page=await tab(c);await page.evaluate(()=>{window.Tesseract={createWorker:async()=>({recognize:async()=>({data:{text:'Meeting tomorrow 10:00 60 min'}})})}});
    await page.locator('#bring').click();await page.locator('#pick').setInputFiles({name:'old.png',mimeType:'image/png',buffer:Buffer.from('fake')});
    assert.equal(await page.locator('.rows [name=date]').inputValue(),'');assert.equal(await page.locator('#add-all').isDisabled(),true);
    await page.locator('.rows [name=date]').fill('2030-01-08');await page.locator('.rows [name=date]').blur();
    await page.locator('#add-all').click();await until(()=>saved(page),ts=>ts.some(t=>t.date==='2030-01-08'),'explicit image date saved');
  });
  scenario('review: an uncertain quick entry needs confirmation',[A],async c=>{
    const page=await tab(c);await page.locator('#dock-text').fill('Maybe meet tomorrow at 11 am');await page.keyboard.press('Enter');await settle(page);
    assert.equal(await page.locator('#edit').count(),1);await titles(page,['Alpha']);await page.locator('#save').click();await titles(page,['Alpha','Maybe meet']);
  });

  for(const [kind,original,change] of [
    ['a detached UTC exception',lecture('09',['RRULE:FREQ=WEEKLY;COUNT=2']),lecture('14',['RECURRENCE-ID:20300103T020000Z','SEQUENCE:1'])],
    ['a series becoming a single event',lecture('09',['RRULE:FREQ=WEEKLY;COUNT=2']),lecture('14',['SEQUENCE:1'])],
  ])scenario('review: do not add '+kind+' as a new plan',null,async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([original]));await page.locator('#add-all').click();await titles(page,['Lecture','Lecture']);
    await bring(page,'a.ics',ics([change,lab]));await page.locator('#add-all').click();await titles(page,['Lab','Lecture','Lecture']);
  });
  scenario('review: the same calendar file retains its source in Classic',[A],async c=>{
    const page=await tab(c);await bring(page,'class.ics',ics([lecture()]));await page.locator('#add-all').click();await titles(page,['Alpha','Lecture']);
    const item=(await saved(page)).find(t=>t.title==='Lecture');assert.equal(item.sourceScope,'file:class.ics');
    await page.goto(origin+'/app/classic/');await page.waitForFunction(()=>window.FRI_COMMAND&&window.FRI_PREVIEW);
    await page.evaluate(()=>FRI_COMMAND('intake'));
    await page.locator('[name=files]').setInputFiles({name:'class.ics',mimeType:'text/calendar',buffer:Buffer.from(ics([lecture('14',['SEQUENCE:1'])]))});
    await page.locator('#source-intake [type=submit]').click();await page.locator('#apply-source-change').waitFor();
    await titles(page,['Alpha','Lecture']);
  });

  scenario('notice: a text file has no known authoring date',[A],async c=>{
    const page=await tab(c);await bring(page,'old.txt','Meeting tomorrow 10:00 60 min');
    assert.equal(await page.locator('.rows [name=date]').inputValue(),'');assert.equal(await page.locator('#add-all').isDisabled(),true);
    await page.locator('.rows [name=date]').fill('2030-01-08');await page.locator('.rows [name=date]').blur();
    await page.locator('#add-all').click();await until(()=>saved(page),ts=>ts.some(t=>t.date==='2030-01-08'),'explicit text file date saved');
  });
  scenario('notice: preserve title case from a table',[A],async c=>{
    const page=await tab(c);await bring(page,'a.csv','title,date,time,duration\niOS,2030-01-04,09:00,30\neBay,2030-01-05,09:00,30\n');
    await page.locator('#add-all').click();await titles(page,['Alpha','iOS','eBay']);
  });
  scenario('notice: preserve title case from a calendar',[A],async c=>{
    const page=await tab(c);await bring(page,'a.ics',ics([lecture().map(v=>v==='SUMMARY:Lecture'?'SUMMARY:iOS':v)]));
    await page.locator('#add-all').click();await titles(page,['Alpha','iOS']);
  });
  scenario('batch: an older file cannot revive an event cancelled in Classic',[A],async c=>{
    const page=await tab(c);await page.goto(origin+'/app/classic/');await page.waitForFunction(()=>window.FRI_COMMAND&&window.FRI_PREVIEW);
    await page.evaluate(()=>FRI_COMMAND('intake'));
    const cancel=['UID:lecture@test','SUMMARY:Lecture','SEQUENCE:2','STATUS:CANCELLED'];
    await page.locator('[name=files]').setInputFiles({name:'a.ics',mimeType:'text/calendar',buffer:Buffer.from(ics([cancel]))});
    await page.locator('#source-intake [type=submit]').click();
    await page.waitForFunction(()=>FRI_PREVIEW.getState().sourceHistory?.some(h=>h.operation==='observed-cancel'));
    await page.goto(origin+'/app/?nogl');await ready(page);await page.locator('.plan.live').first().waitFor();
    await bring(page,'a.ics',ics([lecture('09',['SEQUENCE:1']),lab]));await page.locator('#add-all').click();
    await titles(page,['Alpha','Lab']);
    await bring(page,'a.ics',ics([lecture('09',['SEQUENCE:3'])]));await page.locator('#add-all').click();
    await titles(page,['Alpha','Lab','Lecture']);
  });
  scenario('batch: a delayed change must not merge into a backup',[A],async c=>{
    await c.addInitScript(()=>{window.BroadcastChannel=undefined});
    const page=await tab(c),other=await tab(c);await restore(page,await Backup.create(calendar([])));
    await other.locator('#dock-text').fill('Beta today 11am');await other.keyboard.press('Enter');await titles(other,['Alpha','Beta']);
    await page.locator('#r-go').click();await settle(page);
    await titles(page,['Alpha','Beta']);assert.match(await page.locator('#panel').innerText(),/current 2 plans/);
    await page.locator('#r-go').click();await titles(page,[]);
  });
  for(const action of ['save','w-go'])scenario('batch: leaving during '+action+' keeps the later edit',[action==='save'?A:plan('plan-a','Essay','17:00',{kind:'deadline',duration:0,date:'2030-01-05'})],async c=>{
    const page=await tab(c);await page.evaluate(slow);await open(page,'plan-a');await field(page,'title').fill('First edit');
    await page.evaluate(action=>{
      document.querySelector('#'+action).click();
      const f=document.querySelector('#edit [name=title]');f.value='Later edit';f.dispatchEvent(new Event('input',{bubbles:true}));
      document.querySelector('#nav [data-go=home]').click();
    },action);
    await page.locator('#drop-text').waitFor();await until(()=>saved(page),ts=>ts.some(t=>t.title==='First edit'),'first save lands');await settle(page);
    await page.locator('#nav [data-go=app]').first().click();await ready(page);await settle(page);
    assert.equal(await field(page,'title').count(),1);assert.equal(await field(page,'title').inputValue(),'Later edit');
    await page.locator('#save').click();await until(()=>saved(page),ts=>ts.some(t=>t.id==='plan-a'&&t.title==='Later edit'),'later edit saves without a conflict');
  });
  scenario('batch: a Work deadline does not block planning for Essay',[
    plan('plan-a','Essay','11:00',{kind:'deadline',duration:0,date:'2030-01-05'}),
    plan('plan-b','Work','11:00',{kind:'deadline',duration:0,date:'2030-01-05'})
  ],async c=>{
    const page=await tab(c);await open(page,'plan-a');await page.locator('#w-h').fill('4');await page.locator('#w-d').fill('4');
    await page.locator('#w-go').click();await titles(page,['Work','Essay','Essay · 1','Essay · 2']);
    assert.equal((await saved(page)).filter(t=>t.assignmentKey).reduce((sum,t)=>sum+t.duration,0),240);
  });
  scenario('batch: duplicate rows show which one is omitted before adding',[A],async c=>{
    const page=await tab(c);await bring(page,'x.csv','title,date,time,duration,kind,location\nX,2030-01-12,09:00,30,schedule,West\nX,2030-01-12,09:00,60,schedule,East\n');
    const add=page.locator('#add-all'),second=page.locator('.rows li').nth(1);
    assert.equal(await add.innerText(),'Add 1 plan');assert.match(await second.innerText(),/duplicate/i);
    await page.locator('.rows li').first().locator('[type=checkbox]').uncheck();assert.doesNotMatch(await second.innerText(),/duplicate/i);
    await add.click();await titles(page,['Alpha','X']);assert.equal((await saved(page)).find(t=>t.title==='X').location,'East');
  });
  scenario('batch: planning a manually named deadline does not parse its title as a command',[
    plan('plan-a','Cancel subscription','11:00',{kind:'deadline',duration:0,date:'2030-01-05'})
  ],async c=>{
    const page=await tab(c);await open(page,'plan-a');await page.locator('#w-h').fill('1');
    await page.locator('#w-go').click();await titles(page,['Cancel subscription','Cancel subscription · 1']);
  });
  scenario('batch: return to the editor before the first write finishes',[A],async c=>{
    const page=await tab(c);await open(page,'plan-a');await field(page,'title').fill('First edit');
    await page.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){
        const result=put.apply(this,args),end=performance.now()+10000;
        const spin=()=>{if(!window.releaseSave&&performance.now()<end)this.get('current').onsuccess=spin};
        spin();return result;
      };
      document.querySelector('#save').click();
      const f=document.querySelector('#edit [name=title]');f.value='Later edit';f.dispatchEvent(new Event('input',{bubbles:true}));
      document.querySelector('#nav [data-go=home]').click();
    });
    await page.locator('#drop-text').waitFor();await page.locator('#nav [data-go=app]').first().click();
    await field(page,'title').waitFor();await page.evaluate(()=>{window.releaseSave=true});await titles(page,['First edit']);await settle(page);
    assert.equal(await field(page,'title').inputValue(),'Later edit');await page.locator('#save').click();await titles(page,['Later edit']);
  });
  // ---- small things people notice
  scenario('the view switch has its own name',[A],async c=>{const page=await tab(c);await page.getByRole('group',{name:'View',exact:true}).waitFor()});
  scenario('the links at the foot of the page have a Vietnamese name',null,async c=>{
    const page=await tab(c,'/?nogl');await page.locator('#lang').click();await settle(page);assert.equal(await page.locator('footer nav').getAttribute('aria-label'),'Cuối trang');
  });
  scenario('an iPhone is offered the browser calendar first',null,async c=>{
    await c.addInitScript(()=>Object.defineProperty(Navigator.prototype,'platform',{get:()=>'iPhone'}));const page=await tab(c,'/?nogl');assert.match(await page.locator('#gets li').first().innerText(),/Browser/);
  });
  await Promise.all([0,1].map(async()=>{while(queue.length)await play(queue.shift())}));
  await browser.close();server.close();
  console.log(`${ran-failed} of ${ran} calendar scenarios passed in ${engine.name()}`);
  if(!ran||failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
