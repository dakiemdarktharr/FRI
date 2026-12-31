const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit}=require('../tests/node_modules/playwright');
const root=path.resolve(__dirname,'..');
const fixture=()=>({version:1,tasks:[{id:'a',title:'Lịch tổng hợp để kiểm thử',date:'2030-01-14',time:'10:00',duration:60,category:'Học',location:'Phòng 1',notes:'Không có dữ liệu cá nhân',done:false}],settings:{reminders:true},tabs:['2030-01-14'],active:'2030-01-14',finished:[],collections:['Học'],widgets:['upnext'],drafts:[],sourceHistory:[{id:'op1',operation:'create'}],importQueue:[{id:'review',rows:[{title:'Chưa rõ ngày'}]}]});
for(const [engine,type] of [['Chromium',chromium],['WebKit',webkit]])test(engine+' durable calendar storage',{timeout:120000},async t=>{
 const scripts=(await Promise.all(['desktop/calendar-state.cjs','preview/backup.cjs','preview/browser-store.cjs'].map(file=>fs.readFile(path.join(root,file),'utf8')))).join('\n');
 const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});res.end('<!doctype html><title>FRI synthetic storage test</title><script>'+scripts.replace(/<\/script/gi,'<\\/script')+'</script>')});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port;
 let browser;try{browser=await type.launch();
  await t.test('legacy migration, concurrent edits, conflict and reopen preserve state',async()=>{
   const context=await browser.newContext(),page=await context.newPage(),other=await context.newPage();try{
    await page.goto(url);await page.evaluate(state=>localStorage.setItem('fri-web-calendar-v1',JSON.stringify(state)),fixture());
    const migrated=await page.evaluate(async()=>{window.store=FriBrowserStore.create();return window.store.loadState()});assert.equal(migrated.revision,1);assert.deepEqual(migrated.state,fixture());
    await other.goto(url);await other.evaluate(async()=>{window.store=FriBrowserStore.create();window.base=(await store.loadState()).state;window.updates=[];store.onState(result=>updates.push(result));});
    await page.evaluate(async()=>{const before=(await store.refresh()).state,next=structuredClone(before);next.tasks[0].done=true;return store.saveState(before,next)});
    await other.waitForFunction(()=>updates.length>0);assert.equal(await other.evaluate(()=>updates.at(-1).state.tasks[0].done),true);
    const concurrent=await other.evaluate(async()=>{const next=structuredClone(base);next.settings.reminders=false;return store.saveState(base,next)});assert.equal(concurrent.state.tasks[0].done,true);assert.equal(concurrent.state.settings.reminders,false);
    await page.evaluate(async()=>{window.base=(await store.refresh()).state;const next=structuredClone(base);next.tasks[0].time='11:00';await store.saveState(base,next)});
    const conflict=await other.evaluate(async()=>{const next=structuredClone(base);next.tasks[0].time='14:00';try{await store.saveState(base,next);return 'wrong success'}catch(error){return error.code}});assert.equal(conflict,'FRI_STALE_STATE');
    const settled=await other.evaluate(async()=>{try{await store.settled();return 'wrong success'}catch(error){return error.code}});assert.equal(settled,'FRI_STALE_STATE');
    await page.reload();const reopened=await page.evaluate(async()=>{window.store=FriBrowserStore.create();return store.loadState()});assert.equal(reopened.state.tasks[0].time,'11:00');assert.equal(reopened.state.tasks[0].done,true);assert.equal(reopened.state.settings.reminders,false);assert.deepEqual(reopened.state.sourceHistory,fixture().sourceHistory);assert.deepEqual(reopened.state.importQueue,fixture().importQueue);
   }finally{await context.close()}
  });
  await t.test('a connection dropped by the browser is opened again',async()=>{
   const context=await browser.newContext(),page=await context.newPage();try{
    await page.goto(url);const title=await page.evaluate(async state=>{const open=IDBFactory.prototype.open;let last;IDBFactory.prototype.open=function(...a){const request=open.apply(this,a);request.addEventListener('success',()=>{last=request.result});return request};
     const store=FriBrowserStore.create();await store.loadState();await store.saveState(null,state);last.close();last.dispatchEvent(new Event('close'));
     const next=structuredClone(state);next.tasks[0].title='After';return (await store.saveState(state,next)).state.tasks[0].title},fixture());assert.equal(title,'After');
   }finally{await context.close()}
  });
  await t.test('export to new browser profile then verified restore retains full data',async()=>{
   const context=await browser.newContext(),newProfile=await browser.newContext();try{
    const page=await context.newPage();await page.goto(url);const backup=await page.evaluate(async state=>{window.store=FriBrowserStore.create();await store.loadState();await store.saveState(null,state);return JSON.stringify(await FriBackup.create((await store.refresh()).state,{now:'2029-12-02T00:00:00Z'}))},fixture());
    const restored=await newProfile.newPage();await restored.goto(url);const result=await restored.evaluate(async backup=>{window.store=FriBrowserStore.create();const initial=await store.loadState(),verified=await FriBackup.parse(backup);await store.saveState(initial.state,verified.state);return (await store.refresh()).state},backup);assert.deepEqual(result,fixture());await restored.reload();assert.deepEqual(await restored.evaluate(async()=>{window.store=FriBrowserStore.create();return (await store.loadState()).state}),fixture());
   }finally{await context.close();await newProfile.close()}
  });
  await t.test('corrupt persisted database cannot be replaced by seed or diagnostic mirror',async()=>{
   const context=await browser.newContext(),page=await context.newPage();try{
    await page.goto(url);await page.evaluate(async state=>{window.store=FriBrowserStore.create();await store.loadState();await store.saveState(null,state);store.close();await new Promise((resolve,reject)=>{const request=indexedDB.open('fri-calendar-v2',1);request.onsuccess=()=>{const db=request.result,transaction=db.transaction('calendar','readwrite');transaction.objectStore('calendar').put({schema:99,state,revision:3},'current');transaction.oncomplete=()=>{db.close();resolve()};transaction.onerror=reject}})},fixture());
    const before=await page.evaluate(()=>localStorage.getItem('fri-web-calendar-v1'));const errors=await page.evaluate(async state=>{window.store=FriBrowserStore.create();const errors=[];try{await store.loadState()}catch(error){errors.push(error.message)}try{await store.saveState(null,state)}catch(error){errors.push(error.message)}return errors},fixture());assert.equal(errors.length,2);assert.match(errors[0],/not been replaced/);assert.match(errors[1],/not been opened safely/);assert.equal(await page.evaluate(()=>localStorage.getItem('fri-web-calendar-v1')),before);
   }finally{await context.close()}
  });
  await t.test('invalid legacy data stays untouched; missing migrated DB requires explicit recovery',async()=>{
   const context=await browser.newContext(),page=await context.newPage();try{
    await page.goto(url);await page.evaluate(()=>localStorage.setItem('fri-web-calendar-v1','{broken'));let message=await page.evaluate(async()=>{window.store=FriBrowserStore.create();try{await store.loadState()}catch(error){return error.message}});assert.match(message,/not been replaced/);assert.equal(await page.evaluate(()=>localStorage.getItem('fri-web-calendar-v1')),'{broken');
    await page.evaluate(()=>{store.close();localStorage.setItem('fri-web-calendar-v1-migrated-v2','1')});message=await page.evaluate(async()=>{window.store=FriBrowserStore.create();try{await store.loadState()}catch(error){return error.message}});assert.match(message,/database is missing/);
   }finally{await context.close()}
  });
  await t.test('injected quota failure aborts transaction and a later save can recover',async()=>{
   const context=await browser.newContext(),page=await context.newPage();try{
    await page.goto(url);await page.evaluate(async state=>{window.store=FriBrowserStore.create();await store.loadState();await store.saveState(null,state)},fixture());
    const result=await page.evaluate(async()=>{const initial=await store.refresh(),next=structuredClone(initial.state);next.tasks[0].time='12:00';const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('Synthetic quota exhausted','QuotaExceededError')};let failed;try{await store.saveState(initial.state,next)}catch(error){failed=error.name}finally{IDBObjectStore.prototype.put=original}const retained=await store.refresh();await store.saveState(initial.state,next);return {failed,retained,after:await store.refresh()}});assert.equal(result.failed,'QuotaExceededError');assert.equal(result.retained.state.tasks[0].time,'10:00');assert.equal(result.retained.revision,1);assert.equal(result.after.state.tasks[0].time,'12:00');assert.equal(result.after.revision,2);
   }finally{await context.close()}
  });
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
