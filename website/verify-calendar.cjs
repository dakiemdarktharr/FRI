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

  // ---- leaving the sample week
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

  // ---- plans handed over by the browser extension
  const handed=(text,stamp)=>'/app/?nogl#fri-capture='+encodeURIComponent(text)+'&fri-authored='+encodeURIComponent(stamp);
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

  // ---- small things people notice
  scenario('the view switch has its own name',[A],async c=>{const page=await tab(c);await page.getByRole('group',{name:'View',exact:true}).waitFor()});
  scenario('an iPhone is offered the browser calendar first',null,async c=>{
    await c.addInitScript(()=>Object.defineProperty(Navigator.prototype,'platform',{get:()=>'iPhone'}));const page=await tab(c,'/?nogl');assert.match(await page.locator('#gets li').first().innerText(),/Browser/);
  });
  await Promise.all([0,1].map(async()=>{while(queue.length)await play(queue.shift())}));
  await browser.close();server.close();
  console.log(`${ran-failed} of ${ran} calendar scenarios passed in ${engine.name()}`);
  if(!ran||failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
