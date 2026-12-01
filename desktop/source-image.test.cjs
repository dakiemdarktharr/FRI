const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{_electron}=require('../tests/node_modules/playwright');
const {readUsageGuide}=require('./scripts/read-usage-guide.cjs');
test('real image reviews each recognized title before entering the isolated native calendar',{timeout:90000},async t=>{
 const data=fs.mkdtempSync(path.join(__dirname,'test-results/image-import-'));const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_HIDDEN:'1',FRI_TEST_USER_DATA:data};delete env.ELECTRON_RUN_AS_NODE;const app=await _electron.launch({executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env});t.after(()=>app.close());const p=await app.firstWindow();await readUsageGuide(p);await p.waitForFunction(()=>window.FRI_COMMAND);
 await p.evaluate(()=>FRI_COMMAND('intake'));await p.locator('[name=files]').setInputFiles(path.resolve(__dirname,'../tests/fixtures/schedules/14-spreadsheet.png'));await p.getByRole('button',{name:'Đọc nguồn',exact:true}).click();
 for(let i=0;i<4;i++){
  const form=p.locator('#clarify-import');await form.waitFor({timeout:60000});const state=await p.evaluate(()=>FRI_PREVIEW.getState()),row=state.importQueue.flatMap(batch=>batch.rows).find(row=>row.ocrReview?.title&&!row.fieldDecisions?.title);
  assert.ok(row,'An actual OCR title must require review');assert.equal(state.tasks.length,i);await form.locator('[name=answer]').fill(row.title);await form.getByRole('button',{name:'Tiếp tục',exact:true}).click();await p.waitForFunction(count=>FRI_PREVIEW.getState().tasks.length===count,i+1);
 }
 await p.getByRole('heading',{name:'Đã xử lý nguồn'}).waitFor({timeout:60000});const s=await p.evaluate(()=>FRI_PREVIEW.getState());assert.equal(s.tasks.length,4);assert.equal(s.tasks.find(t=>t.title==='Robotics').time,'08:00');assert.equal(s.tasks.find(t=>t.title==='Design Studio').duration,90);assert.equal(s.importQueue.length,0);await p.screenshot({path:path.resolve(__dirname,'../test-results/native-image-import.png')});
});
