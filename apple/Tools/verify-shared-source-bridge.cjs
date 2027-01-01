#!/usr/bin/env node
'use strict';
// Executes the exact resources packaged for JavaScriptCore. This is a portable
// shared-JS check, never a Swift compilation, XCTest, Vision or native UI result.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
process.env.TZ='Asia/Ho_Chi_Minh';
const root=path.resolve(__dirname,'../..'),resources=path.join(root,'apple/Packages/FRICore/Sources/FRICore/Resources');
const output=path.join(root,'output/momo-implementation-2026-12-02/apple-bridge-source-runtime.json');
const report={schema:1,at:new Date().toISOString(),host:process.platform,node:process.version,timezone:process.env.TZ,syntheticOnly:true,nativeExecution:false,swiftCompilation:'NOT RUN — macOS/Xcode unavailable',scope:'Exact Apple bundled JavaScript in Node VM; static Swift field/load checks; not JavaScriptCore/Swift/Vision execution',resources:[],checks:[]};
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const context=vm.createContext({});vm.runInContext('var window=globalThis;',context);
function load(name){
 const file=path.join(resources,name);let bytes=fs.readFileSync(file),resolved=file;
 const link=bytes.toString('utf8');
 if(/^\.\.\/[\w./-]+\.cjs$/.test(link)){
  resolved=path.resolve(resources,link);assert.equal(path.dirname(resolved),path.join(root,'preview'),'resource target must remain in candidate preview');bytes=fs.readFileSync(resolved);
 }
 report.resources.push({name,target:path.relative(root,resolved).replaceAll('\\','/'),sha256:sha(bytes)});
 vm.runInContext(bytes.toString('utf8'),context,{filename:name,timeout:10000});
}
const order=['source-intent.cjs','import-plan.cjs','inbox.cjs','source-lifecycle.cjs','source-actions.cjs'];
order.forEach(load);load('calendar-reader.js');load('backup.cjs');
const plain=value=>JSON.parse(JSON.stringify(value));
const I=context.FriInbox,F=context.FriImport,L=context.FriSourceLifecycle,A=context.FriSourceActions,C=context.FriCalendarSource;
const now=+new Date('2030-01-01T08:00:00+07:00');
const initial=()=>({version:1,tasks:[],drafts:[],settings:{},tabs:[],active:'2030-01-01',importQueue:[],sourceLibrary:[],sourceHistory:[],finished:[]});
const mutate=(state,input)=>plain(A.mutate(state,input,{now}));
const stage=(state,id,rows)=>({...state,importQueue:[...state.importQueue,{id,label:'Synthetic source',rows:plain(rows).map((r,i)=>({...r,sourceKey:r.sourceKey||id+'-'+i}))}]});
const prepare=state=>mutate(state,{action:'prepare'});
const preview=(state,id)=>plain(L.preview(state.importQueue.find(b=>b.id===id).rows.map(r=>F.normalize(r,{userDecision:true})),state.tasks,{now,history:state.sourceHistory}));
function ics(sequence,{time='090000',cancel=false}={}){return ['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:synthetic-source-event','SEQUENCE:'+sequence,'DTSTAMP:2030010'+sequence+'T070000Z','DTSTART:20300105T'+time,'DURATION:PT1H','SUMMARY:Nhóm nghiên cứu',cancel?'STATUS:CANCELLED':'STATUS:CONFIRMED','END:VEVENT','END:VCALENDAR'].join('\r\n');}
const calendar=(sequence,options={},scope='test:calendar')=>C.parseCalendar(ics(sequence,options),{from:now,sourceScope:scope}).events;
function check(name,run){run();report.checks.push({name,status:'PASS'});}
check('Apple calendar row limit never drops a saved lesson outside the cut',()=>{
 const event=(uid,seq,repeat=false)=>['BEGIN:VEVENT','UID:'+uid,'SEQUENCE:'+seq,'SUMMARY:Class '+seq,'DTSTART:20300107T100000','DURATION:PT1H',...(repeat?['RRULE:FREQ=WEEKLY;COUNT=2']:[]),'END:VEVENT'];
 const read=lines=>C.parseCalendar(['BEGIN:VCALENDAR','VERSION:2.0',...lines,'END:VCALENDAR'].join('\r\n'),{from:now,sourceScope:'file:class.ics',maxRows:500}).events;
 const saved=prepare(stage(initial(),'initial',read(event('class',1,true))));
 assert.equal(saved.tasks.length,2);
 const rows=read([...Array.from({length:499},(_,i)=>event('other'+i,1)).flat(),...event('class',2,true)]);
 const kept=rows.slice(0,500).filter(r=>r.sourceUid==='class').map(r=>F.normalize(r));
 const proposal=L.preview(kept,saved.tasks,{now,history:saved.sourceHistory}).proposals[0];
 assert.ok(proposal);assert.equal(proposal.changes.some(change=>change.after===null),false);
 assert.equal(rows.length,500);
});
(async()=>{
 check('native loader orders every shared dependency before its consumer',()=>{
  const swift=fs.readFileSync(path.join(root,'apple/Packages/FRICore/Sources/FRICore/SourceInbox.swift'),'utf8');
  let last=-1;for(const file of order){const index=swift.indexOf('try load("'+file.replace('.cjs','')+'", ext: "cjs")');assert(index>last,file);last=index;}
  assert(swift.includes('call("FriSourceActions", "mutate"'));assert(!swift.includes('call("FriInbox", "prepare"'));
 });
 check('cancellation, negation, ambiguity and quoted-old context never auto-create',()=>{
  for(const text of ['Hủy họp nhóm 2030-01-05 09:00 60 min','Không tạo lịch họp nhóm 2030-01-05 09:00 60 min','Họp đề tài 2030-01-05 lúc 09:00 hoặc 14:00, chưa rõ giờ','“Họp nhóm 2030-01-05 09:00 60 min”. Đây không phải lịch mới.']){
   const read=I.parse(text,'');assert(read.rows.length>0);const state=prepare(stage(initial(),'intent',read.rows));assert.equal(state.tasks.length,0,text);
  }
 });
 let state=prepare(stage(initial(),'create',calendar(1))),original=plain(state.tasks[0]);
 check('new scoped ICS creates once and retains a stable identity after JSON serialization',()=>{
  assert.equal(state.tasks.length,1);assert.equal(original.sourceUid,'synthetic-source-event');assert(original.sourceBaseline);state=plain(state);
  state=prepare(stage(state,'same',calendar(1)));assert.equal(state.tasks.length,1);assert.equal(state.sourceLastResult.added,0);
 });
 check('ICS update is held; stale and manual-overwrite proposals are rejected atomically',()=>{
  state=prepare(stage(state,'update',calendar(2,{time:'110000'})));assert.equal(state.tasks[0].time,'09:00');const p=preview(state,'update').proposals[0];assert.equal(p.operation,'update');
  state.tasks[0].title='Manual title';const before=JSON.stringify(state);assert.throws(()=>mutate(state,{action:'apply',batchId:'update',proposal:p}));assert.equal(JSON.stringify(state),before);
  const fresh=preview(state,'update').proposals[0];assert.equal(fresh.manualConflict,true);assert.throws(()=>mutate(state,{action:'apply',batchId:'update',proposal:fresh}));
  state=mutate(state,{action:'apply',batchId:'update',proposal:fresh,allowManualOverwrite:true});assert.equal(state.tasks.length,1);assert.equal(state.tasks[0].id,original.id);assert.equal(state.tasks[0].time,'11:00');
 });
 check('reviewed cancellation persists a tombstone and Undo restores only that change',()=>{
  state=prepare(stage(state,'cancel',calendar(3,{cancel:true})));assert.equal(state.tasks.length,1);const p=preview(state,'cancel').proposals[0];assert.equal(p.operation,'cancel');
  state=mutate(state,{action:'apply',batchId:'cancel',proposal:p});assert.equal(state.tasks.length,0);state=plain(state);
  state=prepare(stage(state,'old',calendar(1)));assert.equal(state.tasks.length,0);const receipt=state.sourceHistory.at(-1).id;
  state=mutate(state,{action:'undo',receiptId:receipt});assert.equal(state.tasks.length,1);assert.equal(state.tasks[0].time,'11:00');assert.throws(()=>mutate(state,{action:'undo',receiptId:receipt}));
 });
 check('source scope separates equal UIDs and unmatched cancellation cannot remove another source',()=>{
  let other=prepare(stage(initial(),'base',calendar(1)));other=prepare(stage(other,'unrelated',calendar(2,{cancel:true},'test:other')));assert.equal(other.tasks.length,1);assert.equal(other.sourceHistory.at(-1).operation,'observed-cancel');
 });
 check('explicit operation choice is evidence-bound and retained by shared preparation',()=>{
  const rows=I.parse('Có thể họp nhóm 2030-01-05 09:00 60 min','').rows;let chosen=prepare(stage(initial(),'choice',rows));assert.equal(chosen.tasks.length,0);const row=chosen.importQueue[0].rows[0];
  chosen=mutate(chosen,{action:'decide',batchId:'choice',sourceKey:row.sourceKey,operation:'create',evidenceHash:F.hash(row.evidence)});chosen=prepare(plain(chosen));assert.equal(chosen.tasks.length,1);assert(chosen.tasks[0].operationDecision);
  assert.equal(F.normalize({...row,operationDecision:{operation:'create',evidenceHash:'stale'}},{userDecision:true}).operation,'unknown');
 });
 let confirmedTask;
 check('Vision/provider image marker holds every title without inventing confidence',()=>{
  const text='Họp nhóm 2030-01-05 09:00 60 min';
  for(const marker of [{text},{}]){
   const rows=I.parse(text,'synthetic.png',{ocr:marker}).rows;let result=prepare(stage(initial(),'image-marker',rows));assert.equal(result.tasks.length,0);const row=result.importQueue[0].rows[0];
   assert.equal(F.missing(row)[0],'title');assert.equal(row.ocrReview.title.confidence,null);result.importQueue[0].rows[0]=plain(F.confirmField(row,'title',row.title));assert.equal(prepare(result).tasks.length,1);
  }
 });
 check('OCR field confirmation persists and creation receipts have safe Undo',()=>{
  const row=plain(I.parse('Họp nhóm 2030-01-05 09:00 60 min','').rows[0]);row.ocrReview={title:{confidence:40,words:[],reason:'Synthetic low-confidence fixture'}};
  let reviewed=prepare(stage(initial(),'ocr-review',[row]));assert.equal(reviewed.tasks.length,0);const held=reviewed.importQueue[0].rows[0];
  reviewed.importQueue[0].rows[0]=plain(F.confirmField(held,'title','Họp nhóm'));reviewed=prepare(plain(reviewed));assert.equal(reviewed.tasks.length,1);confirmedTask=reviewed.tasks[0];assert(confirmedTask.ocrReview&&confirmedTask.fieldDecisions);
  const receipt=reviewed.sourceHistory.at(-1);assert.equal(receipt.operation,'create');const changed=plain(reviewed);changed.tasks[0].title='Manual edit';assert.throws(()=>mutate(changed,{action:'undo',receiptId:receipt.id}));
  assert.equal(mutate(reviewed,{action:'undo',receiptId:receipt.id}).tasks.length,0);
 });
 check('Swift declares every currently generated task source field plus state history',()=>{
  const swift=fs.readFileSync(path.join(root,'apple/Packages/FRICore/Sources/FRICore/CalendarState.swift'),'utf8');
  const base=new Set(['id','title','date','time','duration','kind','category','allDay','location','notes','done']);
  for(const task of [state.tasks[0],confirmedTask])for(const key of Object.keys(task).filter(k=>!base.has(k)))assert(swift.includes('public var '+key+':'),key);
  for(const key of ['sourceHistory','sourceLastResult'])assert(swift.includes('forKey: .'+key),key);
 });
 const Backup=require(path.join(root,'preview/backup.cjs'));
 const envelope=await Backup.create(state,{now:new Date(now)}),payload={format:envelope.format,schema:envelope.schema,createdAt:envelope.createdAt,state:envelope.state};
 check('bundled canonical JSON hashes the same v2 envelope as web/desktop',()=>{
  const canonical=context.FriBackup.canonical(payload);assert.equal(canonical,Backup.canonical(payload));assert.equal(sha(Buffer.from(canonical)),envelope.integrity.value);
 });
 const restored=await Backup.parse(envelope);assert.deepEqual(restored.state,state);
 envelope.state.tasks[0].time='15:00';await assert.rejects(Backup.parse(envelope),/integrity/);report.checks.push({name:'v2 portable backup preserves source receipts and rejects tampering',status:'PASS'});
 report.status='PASS';report.nativeGates=['swift test (includes lifecycle + v2 checksum cases)','mac-sidebar-test and full Mac UI suite','iOS Simulator skip audit and physical-device checks','Developer ID signing + notarization'];
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks.length,nativeExecution:false,report:output},null,2));
})().catch(error=>{report.status='FAIL';report.error=error.stack;fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.error(error);process.exitCode=1;});
