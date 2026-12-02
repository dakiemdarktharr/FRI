'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {_electron:electron}=require('../tests/node_modules/playwright');
const {readUsageGuide}=require('./scripts/read-usage-guide.cjs');

test('native source revision rejection can be reviewed and retried, cancelled, undone and restored after restart',async()=>{
 const context=vm.createContext({});vm.runInContext('var window=globalThis;',context);
 for(const file of ['preview/source-intent.cjs','preview/import-plan.cjs','apple/Packages/FRICore/Sources/FRICore/Resources/native-source.cjs'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context,{filename:file});
 // Synthetic rows from the actual parser; this is Windows IPC/UI proof, not EventKit execution.
 const rows=extra=>JSON.parse(JSON.stringify(context.FriNativeSource.structuredEvents(JSON.stringify({'@type':'Event','@id':'native-retry',name:'Nhóm đồ án',startDate:'2030-01-05T09:00:00+07:00',endDate:'2030-01-05T10:00:00+07:00',...extra}),{sourceScope:'url:https://school.example/native-retry'}).rows));
 const first=rows({}),updated=rows({startDate:'2030-01-05T11:00:00+07:00',endDate:'2030-01-05T12:00:00+07:00',eventStatus:'EventRescheduled'}),cancelled=rows({startDate:undefined,endDate:undefined,eventStatus:'EventCancelled'});
 const results=path.join(__dirname,'test-results');fs.mkdirSync(results,{recursive:true});
 const profile=fs.mkdtempSync(path.join(results,'source-review-'));
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:profile};delete env.ELECTRON_RUN_AS_NODE;
 const options={executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env};
 let app=await electron.launch(options);
 try{
  let page=await app.firstWindow();await readUsageGuide(page);await page.waitForFunction(()=>window.FRI_PREVIEW&&window.FRI_TOOLS);
  const state=()=>page.evaluate(()=>FRI_PREVIEW.getState());
  const durable=()=>page.evaluate(async()=>(await friDesktop.loadState()).state);
  const read=async records=>{
   await page.locator('#modal').evaluate(e=>{if(e.open)e.close()});await page.evaluate(()=>FRI_TOOLS.intake());
   await page.locator('#source-intake [name=files]').setInputFiles({name:'native-source.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(records))});
   await page.locator('#source-intake button[type=submit]').click();await page.waitForFunction(()=>!FRI_INBOX.busy);
  };
  await read(first);await page.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1);
  const id=(await state()).tasks[0].id;assert.equal((await durable()).tasks[0].time,first[0].time);
  await read(updated);await page.locator('#source-revision-confirm').waitFor();
  await page.locator('#apply-source-change').click();await page.waitForFunction(()=>document.querySelector('#source-change-error')?.textContent.includes('phiên bản nguồn'));
  assert.equal((await durable()).tasks[0].time,first[0].time);
  await page.locator('#source-revision-confirm').check();await page.locator('#apply-source-change').click();
  await page.waitForFunction(time=>FRI_PREVIEW.getState().tasks[0]?.time===time,updated[0].time);
  let saved=await durable();assert.equal(saved.tasks.length,1);assert.equal(saved.tasks[0].id,id);assert.equal(saved.sourceHistory.at(-1).sourceRevisionConfirmed,true);
  await read(cancelled);await page.locator('#source-revision-confirm').check();await page.locator('#apply-source-change').click();
  await page.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===0);assert.equal((await durable()).tasks.length,0);
  await page.locator('[data-action=undo]').click();await page.waitForFunction(()=>FRI_PREVIEW.getState().tasks.length===1);
  assert.equal((await durable()).tasks[0].id,id);
  await app.close();app=await electron.launch(options);page=await app.firstWindow();await page.waitForFunction(()=>window.FRI_PREVIEW);
  saved=await durable();assert.equal(saved.tasks.length,1);assert.equal(saved.tasks[0].id,id);assert.equal(saved.tasks[0].time,updated[0].time);
 }finally{await app.close().catch(()=>{})}
});
