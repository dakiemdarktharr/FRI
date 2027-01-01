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
 await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[name=title]').fill('Ôn tập');await p.locator('#appointment-form button[value=done]').click();await p.locator('#review-form').waitFor();await p.keyboard.press('Escape');await p.evaluate(()=>FRI_COMMAND('schedule'));assert.match(await p.locator('[data-action=draft-review]').textContent(),/Còn 1 /);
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
 // Some browsers refuse the indexedDB property itself, not only open().
 const refused=()=>{const deny={get(){throw new DOMException('denied','SecurityError')}};for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,name,deny)};
 for(const [web,init] of [[true,blocked],[true,refused],[false,blocked]]){const open=await classic(t,null,{web,init}),p=await open();
  await p.locator('#storage-notice').filter({hasText:'chặn việc lưu'}).waitFor();await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[name=title]').fill('Ôn tập');await p.locator('[name=time]').evaluate(e=>{e.value='16:00'});await p.locator('[name=duration]').evaluate(e=>{e.value='60'});await p.locator('#appointment-form button[value=done]').click();
  await p.locator('.feed-card').filter({hasText:'Ôn tập'}).locator('.task-toggle').click();await flush(p);assert.equal((await state(p)).tasks[0].done,true);
  const download=p.waitForEvent('download');await p.locator('#storage-notice button').click();assert.equal((await Backup.parse(fs.readFileSync(await (await download).path(),'utf8'))).state.tasks[0].title,'Ôn tập')}
});

const field=(p,values)=>p.locator('#appointment-form').evaluate((form,values)=>{for(const [name,value] of Object.entries(values)){form.elements[name].value=value;form.elements[name].dispatchEvent(new Event('change',{bubbles:true}))}},values);
const plan=async(p,values)=>{await p.evaluate(()=>FRI_COMMAND('schedule'));await field(p,values);await p.locator('#appointment-form button[value=done]').click()};
const edit=async(p,id,values)=>{await p.locator(`[data-action=detail][data-id=${id}]`).first().click();await p.locator(`[data-action=edit][data-id=${id}]`).click();await field(p,values);await p.locator('#appointment-form button[value=done]').click()};
const closed=p=>p.locator('#modal').waitFor({state:'hidden'});

test('an all-day plan that is given a time stops being all-day; other edits keep it',async t=>{
 for(const web of [true,false]){const open=await classic(t,calendar([task('holiday','Nghỉ lễ','00:00',1440,{allDay:true})]),{web}),p=await open();
  await edit(p,'holiday',{title:'Nghỉ Tết'});await closed(p);await flush(p);let [saved]=(await state(p)).tasks;assert.deepEqual([saved.title,saved.allDay,saved.duration],['Nghỉ Tết',true,1440]);
  await edit(p,'holiday',{time:'14:00',duration:'60'});await closed(p);await flush(p);await reload(p);[saved]=(await state(p)).tasks;assert.deepEqual([saved.time,saved.duration,'allDay' in saved],['14:00',60,false])}
});
test('a plan left without its time is kept and offered, and does not hold up the next one',async t=>{
 const open=await classic(t,calendar([])),p=await open();await plan(p,{title:'Bỏ dở',time:'',duration:'60'});await p.locator('#review-form').waitFor();await p.keyboard.press('Escape');await closed(p);assert.match(await p.locator('#toast').textContent(),/giữ bản nháp/);
 await plan(p,{title:'Học nhóm',time:'16:00',duration:'60'});await closed(p);await flush(p);let s=await state(p);assert.deepEqual(s.tasks.map(t=>t.title),['Học nhóm']);assert.deepEqual(s.drafts.map(t=>t.title),['Bỏ dở']);
 await reload(p);await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[name=title]').fill('Đang gõ');await p.locator('[data-action=draft-review]').click();await p.locator('#keep-editing').click();assert.equal(await p.locator('[name=title]').inputValue(),'Đang gõ');
 await p.keyboard.press('Escape');await p.locator('#discard-edit').click();await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[data-action=draft-review]').click();await p.locator('#review-form strong').filter({hasText:'Bỏ dở'}).waitFor();
 await p.locator('[name=answer]').evaluate(e=>{e.value='16:30'});await p.locator('#review-form .primary').click();await p.locator('[data-action=review-adjust]').click();await p.locator('#review-form strong').filter({hasText:'Bỏ dở'}).waitFor();
 await p.locator('[name=answer]').evaluate(e=>{e.value='20:00'});await p.locator('#review-form .primary').click();await closed(p);await flush(p);s=await state(p);assert.deepEqual(s.drafts,[]);assert.deepEqual(s.tasks.map(t=>t.title+' '+t.time).sort(),['Bỏ dở 20:00','Học nhóm 16:00']);
 await p.evaluate(()=>FRI_COMMAND('schedule'));assert.equal(await p.locator('[data-action=draft-review]').count(),0);
});
test('two windows keep their own day and share the plans',async t=>{
 const open=await classic(t,calendar([task('a','Học nhóm','19:00',60)])),a=await open(),b=await open();await a.evaluate(()=>FRI_PREVIEW.openDay('2030-01-05'));await flush(a);await b.evaluate(()=>FRI_PREVIEW.openDay('2030-02-20'));await flush(b);
 await a.waitForFunction(()=>FRI_PREVIEW.getState().tabs.includes('2030-02-20'));assert.equal((await state(a)).active,'2030-01-05');assert.equal((await state(b)).active,'2030-02-20');
 await a.evaluate(()=>FRI_PREVIEW.openDay('2030-01-02'));await a.locator('[data-action=toggle-task][data-id=a]').click();await flush(a);await b.waitForFunction(()=>FRI_PREVIEW.getState().tasks[0].done);assert.equal((await state(b)).active,'2030-02-20');assert.match(await b.locator('#full-date').textContent(),/20/);
});
test('undo of a delete brings back the finished day, unless a new plan is still open',async t=>{
 const open=await classic(t,calendar([task('a','Học nhóm','19:00',60,{done:true})],{finished:[today]})),p=await open(),remove=async()=>{await p.locator('[data-action=detail][data-id=a]').first().click();await p.locator('[data-action=delete-one]').click();await closed(p);await flush(p)};
 await remove();assert.deepEqual((await state(p)).finished,[]);await p.locator('#toast [data-action=undo]').click();await flush(p);assert.deepEqual((await state(p)).finished,[today]);assert.equal((await state(p)).tasks.length,1);
 await remove();const other=await open();await plan(other,{title:'Mới',time:'08:00',duration:'30'});await closed(other);await flush(other);await p.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1);
 await p.locator('#toast [data-action=undo]').click();await flush(p);assert.equal((await state(p)).tasks.length,2);assert.deepEqual((await state(p)).finished,[]);
});
test('editing only the title keeps a group that is not in the list; search finds both ways of writing accents',async t=>{
 const open=await classic(t,calendar([task('a','Họp nhóm','19:00',60,{category:'Trường'}),task('b','Ôn tập'.normalize('NFD'),'08:00',60,{category:''})])),p=await open();
 await edit(p,'a',{title:'Họp nhóm 2'});await closed(p);await edit(p,'b',{notes:'chương 1'});await closed(p);await flush(p);assert.deepEqual((await state(p)).tasks.map(t=>t.category).sort(),['','Trường']);
 await p.evaluate(()=>FRI_COMMAND('search'));for(const [query,title] of [['Họp nhóm'.normalize('NFD'),'Họp nhóm 2'],['ôn tập','Ôn tập'.normalize('NFD')]]){await p.locator('#search-input').fill(query);assert.deepEqual(await p.locator('#search-results strong').allTextContents(),[title])}
});
test('choosing a sidebar image reports success only when it was saved',async t=>{
 const image={name:'a.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK1sAAAAASUVORK5CYII=','base64')};
 for(const web of [true,false]){const open=await classic(t,calendar([]),{web}),p=await open();
  await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#sidebar-upload').setInputFiles(image);await p.locator('#toast').filter({hasText:'Đã đổi ảnh thanh bên'}).waitFor();const success=await p.locator('#toast').textContent();
  await p.evaluate(()=>{document.querySelector('#toast').textContent='';window.toasts=[];new MutationObserver(()=>toasts.push(document.querySelector('#toast').textContent)).observe(document.querySelector('#toast'),{childList:true});const full=()=>{throw new DOMException('full','QuotaExceededError')};IDBObjectStore.prototype.put=full;Storage.prototype.setItem=full});
  await p.evaluate(()=>FRI_COMMAND('settings'));await p.locator('#sidebar-upload').setInputFiles(image);if(web)await p.locator('#save-recovery-retry').waitFor();else await p.locator('#toast').filter({hasText:'Kho lưu đã đầy'}).waitFor();
  await p.waitForTimeout(200);assert.ok(!(await p.evaluate(()=>toasts)).includes(success))}
});
test('a restored look is applied at once, and undone at once',async t=>{
 const open=await classic(t,calendar([])),p=await open(),look=()=>p.evaluate(()=>[document.documentElement.dataset.theme,document.documentElement.dataset.palette]),s=calendar([]);Object.assign(s.settings,{theme:'dark',palette:'iris'});assert.deepEqual(await look(),['light','aqua']);
 await restore(p,await Backup.create(s));assert.deepEqual(await look(),['dark','iris']);await p.locator('#toast [data-action=undo]').click();await p.locator('#toast').filter({hasText:'hoàn tác khôi phục'}).waitFor();assert.deepEqual(await look(),['light','aqua']);
});
test('the interface speaks one language: Vietnamese text and labels on every screen',async t=>{
 const open=await classic(t,calendar([task('a','Học nhóm','19:00',60),task('b','Nộp bài','21:00',0,{kind:'deadline'}),task('c','Ôn tập','19:30',60)],{widgets:['upnext','weather','maps','health']})),p=await open(),found=new Set();
 const read=async()=>{for(const text of await p.evaluate(()=>{const out=[],seen=e=>e.getClientRects().length>0;const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(walk.nextNode()){const e=walk.currentNode.parentElement;if(!e.closest('script,style,template,kbd')&&seen(e))out.push(walk.currentNode.data)}for(const e of document.querySelectorAll('[aria-label],[title],[placeholder]'))if(seen(e))out.push(e.getAttribute('aria-label')||'',e.getAttribute('title')||'',e.getAttribute('placeholder')||'');return out}))for(const word of text.replace(/Open-Meteo|OpenStreetMap|\bDay\b/g,'').match(/(?<!\p{L})(the|your|you|and|of|an|for|in|is|are|this|today|tomorrow|day|week|month|year|plans?|appointments?|close|open|next|prev|previous|more|add|search|settings|choose|time|confirm|hour|minute|period|save|cancel|keep|discard|remove|update|city|weather|maps|health|steps|explore|notes|complete|reopen|unfinished|deadline|arrow|keys|move|between|or|sources|help|left)(?!\p{L})/giu)||[])found.add(word+' · '+text.trim().slice(0,80))};
 const command=async c=>{await p.evaluate(c=>FRI_COMMAND(c),c);await read()},escape=async()=>{await p.keyboard.press('Escape');await closed(p)};
 await p.evaluate(()=>FRI_COMMAND('widgets'));await p.locator('[data-action=widget-toggle][data-widget=spotify]').click();await p.locator('#spotify-client-id').waitFor();await read();await escape();
 await read();for(const c of ['week','month','year','day'])await command(c);
 for(const c of ['shortcuts','widgets','search','settings','manage','about','desktop-widget'])await command(c),await p.evaluate(()=>{const m=document.querySelector('#modal');if(m.open)m.close()});
 for(const button of ['[data-native=weather]','[data-native=maps]','[data-native=health]','[data-action=profile]','[data-action=new-tab]','[data-action=detail]']){await p.locator(button).first().click();await read();await escape()}
 for(const menu of ['file','edit','view','help','new']){await p.locator('[data-menu='+menu+']').first().click();await read();await p.keyboard.press('Escape')}
 await p.locator('.feed-open').first().hover();await p.locator('#hover-preview').waitFor();await read();await p.mouse.move(0,0);
 await p.locator('#day-complete').click({force:true});await read();await p.locator('[data-action=filter]').click();await read();
 await command('schedule');await p.locator('.time-field').click();await read();await p.keyboard.press('Escape');await p.locator('[name=title]').fill('Họp');await p.keyboard.press('Escape');await read();await p.locator('#keep-editing').click();await p.locator('#appointment-form button[value=done]').click();await p.locator('#review-form').waitFor();await read();
 await p.locator('[name=answer]').evaluate(e=>{e.value='08:00'});await p.locator('#review-form .primary').click();await read();await p.locator('#review-form .primary').click();await closed(p);await read();
 await p.locator('[data-action=detail][data-id=a]').first().click();await p.locator('[data-action=delete-one]').click();await read();await p.locator('#toast [data-action=undo]').click();await read();
 assert.deepEqual([...found],[]);
});
test('the palette capture script presses buttons that exist in the settings',async t=>{
 const names=[...fs.readFileSync(path.join(__dirname,'capture-palettes.cjs'),'utf8').matchAll(/getByRole\('button',\{name:'([^']+)'/g)].map(m=>m[1]);assert.ok(names.length);
 const open=await classic(t,calendar([])),p=await open();await p.evaluate(()=>FRI_COMMAND('settings'));for(const name of names)assert.equal(await p.getByRole('button',{name,exact:true}).count(),1,name);
});
const intake=async(p,ics)=>{await p.evaluate(()=>FRI_COMMAND('intake'));await p.locator('#source-intake').waitFor();await p.locator('[name=files]').setInputFiles({name:'lop.ics',mimeType:'text/calendar',buffer:Buffer.from(ics)});await p.evaluate(()=>{document.querySelector('#source-scope').value='file:lop.ics'});await p.locator('#source-intake [type=submit]').click();await p.waitForFunction(()=>!window.FRI_INBOX.busy&&!document.querySelector('#source-intake'))};
test('backup and calendar export still work after a refused plan, and their errors are Vietnamese',async t=>{
 const open=await classic(t,calendar([task('a','Học nhóm','19:00',60)])),p=await open(),toast=p.locator('#toast');
 await p.evaluate(()=>FRI_COMMAND('inline-capture'));await p.locator('#inline-text').fill('Họp nhóm 2030-01-02 lúc 19:00');await p.locator('.inline-small-label').click();await p.locator('#inline-submit').click();
 await p.locator('#inline-error').filter({hasText:'trùng giờ'}).waitFor();await p.locator('[data-action=close-modal]').first().click();
 for(const command of ['export','export-ics']){const saved=p.waitForEvent('download',{timeout:10000});await p.evaluate(c=>{void FRI_COMMAND(c)},command);assert.match((await saved).suggestedFilename(),/^FRI-/)}
 for(const [text,expected] of [['hello','Tệp này không phải bản sao lưu FRI hợp lệ.'],['{}','Tệp này không phải bản sao lưu FRI, hoặc thuộc phiên bản chưa được hỗ trợ.']]){await p.locator('#backup-file').setInputFiles(file(text));await toast.filter({hasText:expected}).waitFor()}
 const messages=await p.evaluate(()=>['2030-01-14 09:00 overlaps Khám răng','Calendar changed in another window. Review the latest version before saving this change.','Not enough free time before the deadline: 45 minutes remain. Increase lead days, widen work hours or reduce the estimate.','Invalid calendar dates','Lịch của tôi'].map(FriText));
 assert.deepEqual(messages,['14/01/2030 09:00 trùng giờ với Khám răng','Lịch đã thay đổi ở cửa sổ khác. Xem bản mới nhất trước khi lưu thay đổi này.','Không đủ giờ trống trước hạn: còn thiếu 45 phút. Tăng số ngày chuẩn bị, mở rộng giờ làm việc hoặc giảm thời lượng.','Dữ liệu lịch không hợp lệ.','Lịch của tôi']);
});
test('free time to share leaves out hours already past, also when looking at an earlier day',async t=>{
 const open=await classic(t,calendar([])),p=await open(),other={format:'fri-free-time',version:1,windows:[{start:'2030-01-01T02:00:00.000Z',end:'2030-01-02T11:00:00.000Z'}]};
 for(const day of ['2030-01-02','2030-01-01']){await p.evaluate(d=>FRI_PREVIEW.openDay(d),day);await p.evaluate(()=>FRI_COMMAND('together'));await p.locator('#compare-free').setInputFiles(file({...other,windows:[{start:'2030-01-02T02:00:00.000Z',end:'2030-01-02T11:00:00.000Z'}]}));const found=p.locator('#common-times .selection-row');await found.first().waitFor();assert.match(await found.first().textContent(),/14:00.*18:00/);assert.equal(await found.count(),1);await p.locator('[data-action=close-modal]').first().click()}
});
test('an event deleted here asks before a new export adds it again',async t=>{
 const ics=stamp=>['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:o','DTSTAMP:'+stamp,'DTSTART:20300110T020000Z','DTEND:20300110T030000Z','SUMMARY:Hop lop','END:VEVENT','END:VCALENDAR'].join('\r\n');
 const open=await classic(t,calendar([])),p=await open();await intake(p,ics('20300101T000000Z'));assert.equal((await state(p)).tasks.length,1);await p.locator('[data-action=close-modal]').first().click();
 const {id}=(await state(p)).tasks[0];await p.evaluate(()=>FRI_PREVIEW.openDay('2030-01-10'));await p.locator('[data-action=detail][data-id="'+id+'"]').first().click();await p.locator('[data-action=delete-one]').click();await flush(p);
 await intake(p,ics('20300102T000000Z'));assert.equal((await state(p)).tasks.length,0);await p.locator('#clarify-import').filter({hasText:'Bạn đã xóa lịch này'}).waitFor();
 assert.deepEqual(await p.locator('#clarify-import [name=answer] option').allTextContents(),['Bỏ qua','Thêm lại']);
 await p.locator('#keep-import').click();await intake(p,ics('20300103T000000Z'));await p.locator('#clarify-import').filter({hasText:'Bạn đã xóa lịch này'}).waitFor();
 await p.locator('#clarify-import [name=answer]').selectOption('create',{force:true});await p.locator('#clarify-import .primary').click();await p.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1);
});
test('skipping one uncertain lesson adds the rest of the class',async t=>{
 const lesson=(...lines)=>['BEGIN:VEVENT','UID:w','DTSTAMP:20300101T000000Z','SUMMARY:Lop',...lines,'END:VEVENT'],ics=['BEGIN:VCALENDAR','VERSION:2.0',...lesson('DTSTART:20300107T020000Z','DTEND:20300107T030000Z','RRULE:FREQ=WEEKLY;COUNT=3'),...lesson('RECURRENCE-ID:20300114T020000Z','STATUS:TENTATIVE','DTSTART:20300114T020000Z','DTEND:20300114T030000Z'),'END:VCALENDAR'].join('\r\n');
 const open=await classic(t,calendar([])),p=await open();await intake(p,ics);await p.locator('#skip-import').click();await p.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===2);
 assert.deepEqual((await state(p)).tasks.map(x=>x.date).sort(),['2030-01-07','2030-01-21']);assert.equal((await state(p)).importQueue.length,0);
});

const weeklyClass=(seq,count,title='Toan')=>['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:w','SEQUENCE:'+seq,'DTSTAMP:20300101T000000Z','SUMMARY:'+title,'DTSTART:20300107T090000','DTEND:20300107T100000','RRULE:FREQ=WEEKLY;COUNT='+count,'END:VEVENT','END:VCALENDAR'].join('\r\n');
test('editing the added lesson selects it and skipping it keeps every earlier lesson',async t=>{
 const open=await classic(t,calendar([])),p=await open();await intake(p,weeklyClass(1,3));
 const original=(await state(p)).tasks;assert.equal(original.length,3);await p.keyboard.press('Escape');
 await intake(p,weeklyClass(2,4));await p.locator('#change-edit').click();
 assert.equal(await p.locator('#edit-import [name=date]').inputValue(),'2030-01-28');
 await p.locator('#remove-import').click();await p.waitForFunction(()=>!FRI_INBOX.busy);
 assert.deepEqual((await state(p)).importQueue,[]);assert.deepEqual((await state(p)).tasks,original);
});
test('skipping a changed lesson preserves it when applying the rest of the series',async t=>{
 const open=await classic(t,calendar([])),p=await open();await intake(p,weeklyClass(1,3));await p.keyboard.press('Escape');
 await intake(p,weeklyClass(2,3,'Toan 2'));await p.locator('#change-edit').click();await p.locator('#remove-import').click();
 await p.locator('#apply-source-change').click();await p.waitForFunction(()=>!document.querySelector('#modal').open);
 assert.deepEqual((await state(p)).tasks.map(x=>[x.date,x.title]).sort(),[['2030-01-07','Toan'],['2030-01-14','Toan 2'],['2030-01-21','Toan 2']]);
});

test('cancelled HTML events are never automatically added with active ones',async t=>{
 const open=await classic(t,calendar([])),p=await open();
 const html='<html><script type="application/ld+json">'+JSON.stringify(['Lecture','Lab'].map((name,i)=>({'@type':'Event','@id':name,name,startDate:'2030-01-07T10:00:00+07:00',endDate:'2030-01-07T11:00:00+07:00',eventStatus:'https://schema.org/'+(i?'EventScheduled':'EventCancelled')})))+'</script></html>';
 await p.evaluate(()=>FRI_COMMAND('intake'));await p.locator('[name=files]').setInputFiles({name:'schedule.html',mimeType:'text/html',buffer:Buffer.from(html)});
 await p.locator('#source-intake [type=submit]').click();await p.waitForFunction(()=>!FRI_INBOX.busy&&!document.querySelector('#source-intake'));
 assert.deepEqual((await state(p)).tasks.map(t=>t.title),['Lab']);
});

async function htmlEvent(p,status,hour=10,name='Review'){
 const event={'@type':'Event','@id':'e1',name,startDate:'2030-01-07T'+hour+':00:00+07:00',endDate:'2030-01-07T'+(hour+1)+':00:00+07:00',eventStatus:status};
 const html='<html><script type="application/ld+json">'+JSON.stringify(event)+'</script></html>';
 await p.evaluate(()=>FRI_COMMAND('intake'));await p.locator('[name=files]').setInputFiles({name:'schedule.html',mimeType:'text/html',buffer:Buffer.from(html)});
 await p.locator('#source-intake [type=submit]').click();await p.waitForFunction(()=>!FRI_INBOX.busy&&!document.querySelector('#source-intake'));
}
for(const status of ['EventRescheduled','EventScheduled'])test('HTML changed event awaits review: '+status,async t=>{
 const open=await classic(t,calendar([])),p=await open();await htmlEvent(p,'EventScheduled');await p.keyboard.press('Escape');
 await htmlEvent(p,'https://schema.org/'+status,14,'New review');
 assert.deepEqual((await state(p)).tasks.map(t=>[t.title,t.time]),[['Review','10:00']]);
 const original=(await state(p)).tasks[0],confirm=p.locator('#source-revision-confirm');
 assert.equal(await confirm.isChecked(),false);await confirm.check();
 await p.locator('#apply-source-change').click();await p.waitForFunction(()=>!document.querySelector('#modal').open);
 const saved=await state(p);assert.equal(saved.tasks[0].id,original.id);
 assert.deepEqual(saved.tasks.map(t=>[t.title,t.time]),[['New review','14:00']]);
});
for(const status of ['https://schema.org/EventPostponed',{'@id':'EventPostponed'},'EventRescheduled'])test('HTML unconfirmed status stays in Sources: '+JSON.stringify(status),async t=>{
 const open=await classic(t,calendar([])),p=await open();await htmlEvent(p,status);
 const s=await state(p);assert.equal(s.tasks.length,0);assert.equal(s.importQueue[0].rows.length,1);
});

test('HTML changes to an older unscoped import wait for explicit linking',async t=>{
 const old=task('old','Review','10:00',60,{date:'2030-01-07',sourceKey:'e1:2030-01-07:10:00:schedule'});
 const open=await classic(t,calendar([old])),p=await open();await htmlEvent(p,'EventScheduled',14);
 const s=await state(p);assert.deepEqual(s.tasks.map(t=>t.id),['old']);
 assert.deepEqual(s.importQueue[0].rows[0].candidates.map(t=>t.id),['old']);
});

test('review: Spotify browser callback returns to the classic calendar and clears the query',async t=>{
 const open=await classic(t,calendar([])),p=await open();
 await p.evaluate(()=>window.FRI_SPOTIFY_PANEL());
 const callback=await p.locator('#spotify-connect code').innerText();
 assert.equal(callback,new URL('/app/classic/',p.url()).href);
 await p.goto(callback+'?error=access_denied&state=synthetic');await started(p);
 assert.equal(p.url(),callback);
});

async function notice(p,text){
 await p.evaluate(()=>FRI_COMMAND('intake'));await p.locator('#source-intake summary',{hasText:'Dán văn bản'}).click();await p.locator('#source-intake [name=text]').fill(text);
 await p.locator('#source-intake [type=submit]').click();
 await p.waitForFunction(()=>!window.FRI_INBOX.busy&&!document.querySelector('#source-intake'),null,{timeout:5000});
 await flush(p);
}
test('notice: a negative message creates no plan in Classic',async t=>{
 const open=await classic(t,calendar([])),p=await open();
 await notice(p,'Không có lịch họp nhóm ngày 10/01/2030 lúc 10h trong 60 phút');
 assert.deepEqual((await state(p)).tasks,[]);
});
test('notice: Classic applies the destination and reopens its day',async t=>{
 const day='2030-01-06',open=await classic(t,calendar([task('a','Meeting','10:00',60,{date:'2030-01-04'})],{finished:[day]})),p=await open();
 await notice(p,'Move Meeting from 2030-01-04 10:00 to 06/01/2030 16:00');
 await p.locator('#apply-source-change').click({timeout:4000});await closed(p);await flush(p);
 const s=await state(p);assert.deepEqual([s.tasks[0].date,s.tasks[0].time,s.finished],[day,'16:00',[]]);
});
for(const broadcast of [true,false])test('notice: reconfirm restore after a second tab adds a plan, broadcast='+broadcast,async t=>{
 const open=await classic(t,calendar([task('a','Alpha','09:00',30)]),{init:broadcast?null:()=>{window.BroadcastChannel=undefined}}),p=await open(),two=await open();
 await p.locator('#backup-file').setInputFiles(file(await Backup.create(calendar([task('r','Restored','13:00',30)]))));
 const restoreButton=p.locator('#restore-backup');await restoreButton.waitFor();
 await plan(two,{title:'Beta',time:'16:00',duration:'60'});await closed(two);await flush(two);
 if(broadcast)await p.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===2,null,{timeout:5000});
 await restoreButton.click();await flush(p);
 await p.locator('#modal').filter({hasText:'đã thay đổi'}).waitFor({timeout:3500});
 assert.deepEqual((await state(p)).tasks.map(x=>x.title).sort(),['Alpha','Beta']);
 await reload(two);assert.deepEqual((await state(two)).tasks.map(x=>x.title).sort(),['Alpha','Beta']);
 await restoreButton.click();await closed(p);await flush(p);assert.deepEqual((await state(p)).tasks.map(x=>x.title),['Restored']);
 await p.locator('#toast [data-action=undo]').click();await flush(p);assert.deepEqual((await state(p)).tasks.map(x=>x.title).sort(),['Alpha','Beta']);
});
for(const [time,minutes] of [['23:50',10],['23:59',1]])test('notice: a late draft can be finished at '+time,async t=>{
 const open=await classic(t,calendar([])),p=await open();await plan(p,{title:'Late',time,duration:''});
 await p.locator('#review-form').waitFor();await p.keyboard.press('Escape');await closed(p);await flush(p);await reload(p);
 await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[data-action=draft-review]').click();
 const choices=await p.locator('#review-form select option').evaluateAll(list=>list.map(o=>+o.value));
 assert.ok(choices.includes(minutes));await p.locator('#review-form select').selectOption(String(minutes));
 await p.locator('#review-form [type=submit]').click();await closed(p);await flush(p);
 const s=await state(p);assert.deepEqual([s.tasks[0].time,s.tasks[0].duration,s.drafts.length],[time,minutes,0]);
});

test('batch: two appointments are held in Classic',async t=>{
 const open=await classic(t,calendar([])),p=await open();await notice(p,'Họp 2030-04-01 lúc 09:00 và họp 14:00');
 const s=await state(p);assert.equal(s.tasks.length,0);assert.equal(s.importQueue.length,1);
});

test('revision: blank Focus title does not block subsequent saves',async t=>{
 const open=await classic(t,calendar([])),p=await open();await p.evaluate(()=>FRI_COMMAND('focus'));
 const form=p.locator('#focus-plan');
 await form.locator('[name=date]').fill('2030-01-07');
 await form.locator('[name=title]').fill('    ');await form.locator('button[type=submit]').click();
 assert.deepEqual((await state(p)).tasks,[]);assert.ok((await form.locator('#plan-result').innerText()).trim());
 await form.locator('[name=title]').fill('  Essay  ');await form.locator('button[type=submit]').click();await closed(p);await flush(p);await reload(p);
 const s=await state(p);assert.deepEqual(s.tasks.map(v=>[v.title,v.time,v.flexibleUntil,v.planningOrigin]),[['Essay','09:00','18:00','focus']]);
 assert.deepEqual((await Backup.parse(await Backup.create(s))).state.tasks,s.tasks);
});

for(const delay of [false,true])test('consistent: completing a draft twice keeps the first decision, delayed='+delay,async t=>{
 const d=task('same','Demo','',60,{date:'2030-01-10'}),open=await classic(t,calendar([],{drafts:[d]}),{init:delay?()=>{window.BroadcastChannel=undefined}:null});
 const a=await open(),b=await open();
 for(const p of [a,b]){
  await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[data-action=draft-review]').click();await p.locator('#review-form').waitFor();
 }
 const answer=async(p,time)=>{await p.locator('#review-form input[name=answer]').evaluate((e,v)=>{e.value=v},time);await p.locator('#review-form [type=submit]').click();await flush(p)};
 await answer(a,'09:00');await closed(a);
 if(!delay)await b.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1,null,{timeout:5000});
 await answer(b,'14:00');
 const s=await state(b);assert.deepEqual(s.tasks.map(x=>[x.id,x.time]),[['same','09:00']]);assert.equal(s.drafts.length,0);
 assert.match(await b.locator('#modal').innerText(),/14:00/);assert.deepEqual((await Backup.parse(await Backup.create(s))).state.tasks,s.tasks);
 await b.keyboard.press('Escape');await closed(b);await plan(b,{title:'Later',time:'16:00',duration:'60'});await closed(b);await flush(b);await reload(a);
 assert.deepEqual((await state(a)).tasks.map(x=>x.title).sort(),['Demo','Later']);
});
test('consistent: scheduled HTML workshop with cancelled in its title is renamed',async t=>{
 const open=await classic(t,calendar([])),p=await open();
 await htmlEvent(p,'EventScheduled',10,'Travel workshop');await p.keyboard.press('Escape');
 const title='Travel workshop on cancelled flights';await htmlEvent(p,'EventScheduled',10,title);
 const confirm=p.locator('#source-revision-confirm');if(await confirm.count())await confirm.check();
 await p.locator('#apply-source-change').click();await closed(p);await flush(p);await reload(p);
 assert.deepEqual((await state(p)).tasks.map(v=>v.title),[title]);
});

test('consistent: Classic asks for the date before applying an unanchored move',async t=>{
 const open=await classic(t,calendar([task('a','Họp nhóm','09:00',60,{date:'2030-01-10'})])),p=await open();
 await notice(p,'Dời Họp nhóm sang ngày mai 14:00');
 assert.equal(await p.locator('#apply-source-change').count(),0);
 const answer=p.locator('#clarify-import input[name=answer]');await answer.fill('2030-01-03');await p.locator('#clarify-import button.primary').click();
 await p.locator('#apply-source-change').click();await closed(p);await flush(p);
 assert.deepEqual((await state(p)).tasks.map(v=>[v.date,v.time]),[['2030-01-03','14:00']]);
});

test('consistent: closing a partial draft must not overwrite a completed draft when notification is late',async t=>{
 const d=task('same','Demo','',0,{date:'2030-01-10'}),open=await classic(t,calendar([],{drafts:[d]}),{init:()=>{window.BroadcastChannel=undefined}});
 const a=await open(),b=await open();
 for(const p of [a,b]){
  await p.evaluate(()=>FRI_COMMAND('schedule'));await p.locator('[data-action=draft-review]').click();
  await p.locator('#review-form input[name=answer]').evaluate((e,v)=>{e.value=v},p===a?'09:00':'14:00');
  await p.locator('#review-form [type=submit]').click();await p.locator('#review-form select').waitFor();
 }
 await a.locator('#review-form select').selectOption('60');await a.locator('#review-form [type=submit]').click();await closed(a);await flush(a);
 await b.keyboard.press('Escape');await flush(b);
 assert.deepEqual((await state(b)).tasks.map(x=>[x.id,x.time]),[['same','09:00']]);assert.match(await b.locator('#modal').innerText(),/14:00/);
});
