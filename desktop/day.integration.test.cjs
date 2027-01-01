const {readUsageGuide} = require('./scripts/read-usage-guide.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {_electron:electron}=require('../tests/node_modules/playwright');
test('Day receives native state changes, applies through IPC, and persists across restart',async()=>{
 const results=path.join(__dirname,'test-results');fs.mkdirSync(results,{recursive:true});
 const profile=fs.mkdtempSync(path.join(results,'day-profile-'));
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_USER_DATA:profile};delete env.ELECTRON_RUN_AS_NODE;
 const options={executablePath:process.env.FRI_TEST_EXE||require('electron'),args:process.env.FRI_TEST_EXE?[]:[__dirname],env};let app=await electron.launch(options);
 try{
  const p=await app.firstWindow(),errors=[];p.on('pageerror',e=>errors.push(e.message));await readUsageGuide(p);await p.waitForFunction(()=>window.FRI_PREVIEW);
  await p.evaluate(async()=>{
   const {state}=await friDesktop.loadState(),next=structuredClone(state);
   const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
   const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
   const due=new Date(Date.now()+3600000);
   const base={date:key(tomorrow),kind:'schedule',duration:60,done:false,category:'Work',location:'',notes:''};
   next.tasks=[{...base,id:'fixed-native',title:'Họp nhóm',time:'09:00',imported:true},{...base,id:'focus-native',title:'Viết báo cáo',time:'09:30',duration:30,flexible:true,flexibleUntil:'12:00'},{...base,id:'due-native',title:'Nộp báo cáo',kind:'deadline',date:key(due),time:String(due.getHours()).padStart(2,'0')+':'+String(due.getMinutes()).padStart(2,'0'),duration:0}];
   next.settings.dayOpenAIEnabled=false;next.settings.dayDismissed=[];await friDesktop.saveState(state,next);
  });
  await p.waitForFunction(()=>document.querySelector('[data-day-count]').textContent==='2');
  await p.evaluate(()=>FRI_COMMAND('insights'));await p.locator('[data-day-apply]').waitFor();
  assert.equal(await p.locator('[name=message]').count(),0);
  await require('../tests/native-capture.cjs')(app,p,path.join(results,'day-native.png'));
  await p.locator('[data-day-apply]').click();
  await p.waitForFunction(()=>FRI_PREVIEW.getState().tasks.find(t=>t.id==='focus-native').time==='10:00');
  assert.equal(await p.evaluate(async()=>{const {state}=await friDesktop.loadState();return state.tasks.find(t=>t.id==='fixed-native').time}),'09:00');
  assert.deepEqual(errors,[]);
  await app.close();app=await electron.launch(options);const reopened=await app.firstWindow();await reopened.waitForFunction(()=>window.FRI_PREVIEW);
  assert.equal(await reopened.evaluate(()=>FRI_PREVIEW.getState().tasks.find(t=>t.id==='focus-native').time),'10:00');
 }finally{await app.close().catch(()=>{})}
});

for(const mode of ['source window','saved HTML'])test('timetable: desktop reads the local portal tables from a '+mode, {timeout:90000}, async()=>{
 const {READ_PAGE}=require('./source-policy.cjs');
 const data=require('../test-portal/api/portal.js').records();
 const results=path.join(__dirname,'test-results');fs.mkdirSync(results,{recursive:true});
 const env={...process.env,FRI_TEST_MODE:'1',FRI_TEST_HIDDEN:'1',FRI_TEST_USER_DATA:fs.mkdtempSync(path.join(results,'portal-'))};delete env.ELECTRON_RUN_AS_NODE;
 const app=await electron.launch({executablePath:require('electron'),args:[__dirname],env});
 try{
  const p=await app.firstWindow();await readUsageGuide(p);await p.waitForFunction(()=>window.FRI_PREVIEW);
  const tables=[data.schedules,data.exams].map(rows=>'<html><body><main><table><thead><tr><th>Plan</th><th>Date</th><th>Starts</th><th>Ends</th></tr></thead><tbody>'+
   rows.concat([['Past orientation','2020-01-01','08:00','09:00']]).map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></main></body></html>');
  const rendered=await app.evaluate(async({BrowserWindow},{tables,script})=>{
   const source=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
   try{
    const pages=[];
    for(const html of tables){
     await source.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
     pages.push((await source.webContents.executeJavaScript(script)).html);
    }
    return pages;
   }finally{source.destroy()}
  },{tables,script:READ_PAGE});
  const expected=[...data.schedules,...data.exams].map(([title,date,start],i)=>[title,date,start,[120,90,90,90,120][i]]);
  const files=mode==='source window'?rendered:tables;
  await p.evaluate(()=>FRI_COMMAND('intake'));
  await p.locator('#source-intake [name=files]').setInputFiles(files.map((html,j)=>({name:'table-'+j+'.html',mimeType:'text/html',buffer:Buffer.from(html)})));
  await p.locator('#source-intake [type=submit]').click();
  await p.waitForFunction(()=>!FRI_INBOX.busy&&!document.querySelector('#source-intake'));
  await p.evaluate(()=>FRI_PREVIEW.flush());
  const state=await p.evaluate(()=>FRI_PREVIEW.getState());
  assert.deepEqual(state.tasks.map(t=>[t.title,t.date,t.time,t.duration]).sort(),expected.sort());
  assert.equal(state.importQueue.length,0);
 }finally{await app.close()}
});
