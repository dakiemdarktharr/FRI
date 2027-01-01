const {test}=require('node:test'),assert=require('node:assert/strict');
const F=require('./import-plan.cjs'),I=require('./inbox.cjs'),L=require('./source-lifecycle.cjs'),A=require('./source-actions.cjs');
const now=Date.parse('2026-12-02T00:00:00+07:00');
const state=()=>({version:1,tasks:[],finished:[],importQueue:[],sourceHistory:[]});
const clone=x=>JSON.parse(JSON.stringify(x));
const mutate=(s,input)=>A.mutate(s,input,{now});
const ics=({seq=0,hour='10',title='Review',cancel=false,uid='event-1'}={})=>['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:'+uid,'SEQUENCE:'+seq,'DTSTAMP:20261202T000000Z','SUMMARY:'+title,...(cancel?['STATUS:CANCELLED']:['DTSTART:20261204T'+hour+'0000','DTEND:20261204T'+hour+'4500']),'END:VEVENT','END:VCALENDAR'].join('\r\n');
async function rows(options,scope='file:review.ics'){const {parseCalendar}=await import('./calendar-source.js');return parseCalendar(ics(options),{sourceScope:scope,from:new Date(now)}).events.map(r=>F.normalize(r));}
function queue(s,id,sourceRows){return {...clone(s),importQueue:[...s.importQueue,{id,label:id,rows:sourceRows.map((row,i)=>({...row,sourceKey:row.sourceKey||id+'-'+i})),settings:{},status:'ready'}]};}
function proposal(s,id){return L.preview(s.importQueue.find(b=>b.id===id).rows,s.tasks,{now,history:s.sourceHistory}).proposals[0];}

test('state action runs source create/reimport/update/cancel/Undo without mutating input state',async()=>{
 let s=queue(state(),'initial',await rows({})),before=JSON.stringify(s);s=mutate(s,{action:'prepare'});assert.equal(s.tasks.length,1);assert.equal(s.importQueue.length,0);assert.ok(before.includes('initial'));
 const id=s.tasks[0].id;
 s=mutate(queue(s,'repeat',await rows({})),{action:'prepare'});assert.equal(s.tasks.length,1);assert.equal(s.sourceLastResult.added,0);
 s=mutate(queue(s,'moved',await rows({seq:1,hour:'14'})),{action:'prepare'});assert.equal(s.tasks[0].time,'10:00');assert.equal(s.importQueue.length,1);
 const p=proposal(s,'moved');before=JSON.stringify(s);const changed=mutate(s,{action:'apply',batchId:'moved',proposal:p});assert.equal(JSON.stringify(s),before);s=changed;assert.equal(s.tasks[0].time,'14:00');assert.equal(s.tasks[0].id,id);assert.deepEqual(s.sourceHistory.map(r=>r.operation),['create','update']);
 s=mutate(queue(s,'cancel',await rows({seq:2,cancel:true})),{action:'prepare'});s=mutate(s,{action:'apply',batchId:'cancel',proposal:proposal(s,'cancel')});assert.equal(s.tasks.length,0);assert.equal(s.sourceHistory.length,3);
 const cancelId=s.sourceHistory.at(-1).id;s=mutate(s,{action:'undo',receiptId:cancelId});assert.equal(s.tasks[0].time,'14:00');assert.equal(s.sourceHistory.at(-1).operation,'undo');
 assert.throws(()=>mutate(s,{action:'undo',receiptId:cancelId}),/đã được hoàn tác/);
 s=JSON.parse(JSON.stringify(s));s=mutate(queue(s,'old',await rows({})),{action:'prepare'});assert.equal(s.tasks.length,1);assert.equal(s.tasks[0].time,'14:00');
});

test('apply revalidates queue content even when the source key and calendar are unchanged',async()=>{
 let s=mutate(queue(state(),'initial',await rows({})),{action:'prepare'});s=mutate(queue(s,'moved',await rows({seq:1,hour:'14'})),{action:'prepare'});
 const p=proposal(s,'moved');s.importQueue[0].rows[0].time='16:00';const before=JSON.stringify(s);
 assert.throws(()=>mutate(s,{action:'apply',batchId:'moved',proposal:p}),/Nguồn đã thay đổi/);assert.equal(JSON.stringify(s),before);
});

test('out-of-order cancellation and older create in the same queue never create an event',async()=>{
 for(const order of ['old-first','cancel-first']){
  let s=state();const old=await rows({seq:0}),cancel=await rows({seq:3,cancel:true});
  if(order==='old-first'){s=queue(s,'old',old);s=queue(s,'cancel',cancel)}else{s=queue(s,'cancel',cancel);s=queue(s,'old',old)}
  s=mutate(s,{action:'prepare'});assert.equal(s.tasks.length,0,order);assert.equal(s.sourceHistory.length,1);assert.equal(s.sourceHistory[0].operation,'observed-cancel');assert.equal(s.importQueue.length,0);
  const after=mutate(queue(s,'reimport',cancel),{action:'prepare'});assert.equal(after.sourceHistory.length,1);
 }
});

test('multiple pending revisions choose the newest before first creation regardless of input order',async()=>{
 for(const reverse of [false,true]){
  let s=state();const old=await rows({seq:0}),newer=await rows({seq:1,hour:'14'});const batches=reverse?[['new',newer],['old',old]]:[['old',old],['new',newer]];
  for(const [id,items]of batches)s=queue(s,id,items);
  s=mutate(s,{action:'prepare'});assert.equal(s.tasks.length,1);assert.equal(s.tasks[0].time,'14:00');assert.equal(s.tasks[0].sourceSequence,1);
 }
});

test('equal-revision conflicting pending snapshots hold both instead of letting first input win',async()=>{
 let s=queue(state(),'one',await rows({seq:1}));s=queue(s,'two',await rows({seq:1,hour:'14'}));s=mutate(s,{action:'prepare'});
 assert.equal(s.tasks.length,0);assert.equal(s.importQueue.length,2);assert.ok(s.importQueue.every(b=>b.rows[0].holdReasons.some(reason=>reason.includes('cùng phiên bản'))));
});

test('same title/time different UID is a conflict to resolve, never a duplicate to discard',async()=>{
 let s=queue(state(),'first',await rows({uid:'one'}));s=queue(s,'second',await rows({uid:'two'}));s=mutate(s,{action:'prepare'});
 assert.equal(s.tasks.length,1);assert.equal(s.importQueue.length,1);assert.equal(s.importQueue[0].rows[0].sourceUid,'two');assert.equal(s.sourceLastResult.skipped,0);assert.ok(s.importQueue[0].rows[0].holdReasons.length);
});

test('unknown intent needs an evidence-bound user decision, and changed evidence invalidates it',()=>{
 const raw={operation:'unknown',title:'Review',kind:'schedule',date:'2026-12-04',time:'10:00',duration:45,evidence:'Có lẽ họp Review 2026-12-04 10:00 45 min'};
 let s=mutate(queue(state(),'maybe',[raw]),{action:'prepare'});assert.equal(s.tasks.length,0);assert.equal(s.importQueue.length,1);
 const row=s.importQueue[0].rows[0];s=mutate(s,{action:'decide',batchId:'maybe',sourceKey:row.sourceKey,evidenceHash:F.hash(row.evidence),operation:'create'});const accepted=mutate(s,{action:'prepare'});assert.equal(accepted.tasks.length,1);
 s.importQueue[0].rows[0].evidence='Hủy Review 2026-12-04 10:00 45 min';const changed=mutate(s,{action:'prepare'});assert.equal(changed.tasks.length,0);assert.ok(changed.importQueue.length);
});

test('unmatched cancellation, ambiguous target and valid unrelated create are handled independently',()=>{
 const valid=I.parse('Họp nhóm 2026-12-04 10:00 45 min').rows,cancel=I.parse('Hủy Missing review 2026-12-05 14:00 45 min').rows;
 let s=queue(state(),'mixed',[...cancel,...valid]);s=mutate(s,{action:'prepare'});assert.equal(s.tasks.length,1);assert.equal(s.importQueue[0].rows.length,1);assert.equal(s.importQueue[0].rows[0].operation,'cancel');
});

test('manual change and collision approvals must be explicit and state cannot change after preview',async()=>{
 let s=mutate(queue(state(),'initial',await rows({})),{action:'prepare'});s.tasks[0].title='Manual review';s=mutate(queue(s,'moved',await rows({seq:1,hour:'14'})),{action:'prepare'});
 let p=proposal(s,'moved');assert.equal(p.manualConflict,true);assert.throws(()=>mutate(s,{action:'apply',batchId:'moved',proposal:p}),/thủ công/);
 const accepted=mutate(s,{action:'apply',batchId:'moved',proposal:p,allowManualOverwrite:true});assert.equal(accepted.tasks[0].time,'14:00');
 s.tasks.push({id:'other-window',title:'Independent',kind:'schedule',date:'2026-12-06',time:'10:00',duration:30});assert.throws(()=>mutate(s,{action:'apply',batchId:'moved',proposal:p,allowManualOverwrite:true}),/cửa sổ khác/);
});

test('an update missing its replacement value asks a question; explicit same-value update is skipped',async()=>{
 let s=mutate(queue(state(),'initial',await rows({title:'Họp nhóm'})),{action:'prepare'});
 const missing=I.parse('Đổi giờ Họp nhóm').rows;assert.equal(missing.length,1);const pending=mutate(queue(s,'missing',missing),{action:'prepare'});
 assert.equal(pending.tasks.length,1);assert.equal(pending.importQueue.length,1);assert.ok(pending.importQueue[0].rows[0].holdReasons.some(reason=>reason.includes('giá trị mới')));assert.equal(L.preview(pending.importQueue[0].rows,pending.tasks,{now,history:[]}).proposals.length,0);
 const same={operation:'update',title:'Họp nhóm',targetTitle:'Họp nhóm',date:'2026-12-04',time:'10:00',evidence:'Đổi giờ Họp nhóm sang 10:00 ngày 2026-12-04'};
 const result=mutate(queue(s,'same',[same]),{action:'prepare'});assert.equal(result.tasks.length,1);assert.equal(result.importQueue.length,0);assert.equal(result.sourceHistory.length,1);assert.equal(result.sourceHistory[0].operation,'create');assert.equal(result.sourceLastResult.skipped,1);
});

test('creation receipts retain exact saved records, source evidence and timestamp without duplicate reimport receipts',async()=>{
 const pending=queue(state(),'initial',await rows({})),snapshot=JSON.stringify(pending);let s=mutate(pending,{action:'prepare'});assert.equal(JSON.stringify(pending),snapshot);
 const receipt=s.sourceHistory[0];assert.equal(receipt.operation,'create');assert.equal(receipt.at,now);assert.deepEqual(receipt.before,[]);assert.deepEqual(receipt.after,s.tasks);assert.equal(receipt.rows[0].sourceUid,'event-1');assert.ok(receipt.evidence.includes('Review'));assert.deepEqual(s.sourceLastResult.createdIds,s.tasks.map(task=>task.id));assert.deepEqual(s.sourceLastResult.receiptIds,[receipt.id]);
 s=JSON.parse(JSON.stringify(s));s=mutate(queue(s,'same',await rows({})),{action:'prepare'});assert.equal(s.sourceHistory.length,1);assert.equal(s.sourceLastResult.added,0);assert.deepEqual(s.sourceLastResult.receiptIds,[]);
});
test('creation receipt batches use actual planner provenance even when source keys share a prefix',()=>{
 const one={...I.parse('Buổi đọc sách 2026-12-04 09:00 35 min').rows[0],sourceKey:'row'},two={...I.parse('Buổi cắm trại 2026-12-05 14:00 50 min').rows[0],sourceKey:'row:second'};
 let s=queue(state(),'one',[one]);s=queue(s,'two',[two]);s=mutate(s,{action:'prepare'});assert.equal(s.tasks.length,2);assert.equal(s.sourceHistory.length,2);
 assert.deepEqual(s.sourceHistory.map(r=>r.rows.map(row=>row.sourceKey)),[['row'],['row:second']]);assert.deepEqual(s.sourceHistory.map(r=>r.after.length),[1,1]);assert.notEqual(s.sourceHistory[0].after[0].id,s.sourceHistory[1].after[0].id);
});
test('creation Undo removes only unchanged imported records and preserves unrelated work',async()=>{
 let s=mutate(queue(state(),'initial',await rows({})),{action:'prepare'}),receiptId=s.sourceHistory[0].id;
 s.tasks.push({id:'independent',title:'My edited note',kind:'schedule',date:'2026-12-06',time:'11:00',duration:25});const unrelated=clone(s.tasks[1]),before=JSON.stringify(s),undone=mutate(s,{action:'undo',receiptId});
 assert.equal(JSON.stringify(s),before);assert.deepEqual(undone.tasks,[unrelated]);assert.equal(undone.sourceHistory.at(-1).undoOf,receiptId);assert.throws(()=>mutate(undone,{action:'undo',receiptId}),/đã được hoàn tác/);
 const replay=mutate(queue(undone,'same-old-source',await rows({})),{action:'prepare'});assert.deepEqual(replay.tasks,[unrelated]);assert.equal(replay.sourceLastResult.added,0);
});
test('creation Undo refuses changed or missing imported records without partial removal',async()=>{
 const original=mutate(queue(state(),'initial',await rows({})),{action:'prepare'}),receiptId=original.sourceHistory[0].id;
 for(const change of [s=>s.tasks[0].title='Manual title',s=>s.tasks[0].done=true,s=>s.tasks.splice(0,1)]){const s=clone(original);change(s);const before=JSON.stringify(s);assert.throws(()=>mutate(s,{action:'undo',receiptId}),/đã được chỉnh/);assert.equal(JSON.stringify(s),before);}
 const receipt=clone(original.sourceHistory[0]);receipt.before=[...receipt.after];assert.throws(()=>L.undo(original.tasks,receipt),/hợp lệ/);
});
test('partial recurring creation receipts contain only accepted occurrences and later Undo preserves earlier ones',()=>{
 const row=F.normalize({title:'Class',kind:'schedule',weekdays:[4,5],repeatFrom:'2026-12-03',repeatUntil:'2026-12-04',time:'09:00',duration:45,evidence:'Class Thu/Fri schedule'});
 let s=state();s.tasks=[{id:'fixed',title:'Fixed',kind:'schedule',date:'2026-12-04',time:'09:00',duration:45}];s=mutate(queue(s,'class',[row]),{action:'prepare'});assert.equal(s.sourceHistory[0].after.length,1);assert.equal(s.sourceHistory[0].after[0].date,'2026-12-03');assert.equal(s.importQueue.length,1);
 s.tasks=s.tasks.filter(task=>task.id!=='fixed');s=mutate(s,{action:'prepare'});assert.equal(s.tasks.length,2);assert.equal(s.sourceHistory.length,2);assert.equal(s.sourceHistory[1].after.length,1);assert.equal(s.sourceHistory[1].after[0].date,'2026-12-04');
 s=mutate(s,{action:'undo',receiptId:s.sourceHistory[1].id});assert.equal(s.tasks.length,1);assert.equal(s.tasks[0].date,'2026-12-03');
});
test('planned work creation receipt includes deadline and work blocks together for atomic Undo',()=>{
 const row=F.normalize({title:'Write report',kind:'task',dueDate:'2026-12-04',dueTime:'17:00',effortMinutes:90,leadDays:1,evidence:'Report due 2026-12-04 17:00, effort 90 min'});
 let s=mutate(queue(state(),'work',[row]),{action:'prepare'});assert.equal(s.tasks.length,3);assert.equal(s.sourceHistory.length,1);assert.equal(s.sourceHistory[0].after.length,3);assert.equal(s.sourceHistory[0].rows.length,1);
 s=mutate(s,{action:'undo',receiptId:s.sourceHistory[0].id});assert.equal(s.tasks.length,0);
});
const calendar=(...events)=>['BEGIN:VCALENDAR','VERSION:2.0',...events.flatMap(lines=>['BEGIN:VEVENT',...lines,'END:VEVENT']),'END:VCALENDAR'].join('\r\n');
async function read(text,scope='Lớp K48'){const {parseCalendar}=await import('./calendar-source.js');return F.limitRows(parseCalendar(text,{sourceScope:scope,from:new Date(now)}).events.map(r=>F.normalize(r)));}
const prepare=(s,id,items)=>mutate(queue(s,id,items),{action:'prepare'});
const daily=({uid='daily',seq=0,stamp='20261202T000000Z',room='A',count=60,hour='08'}={})=>['UID:'+uid,'SEQUENCE:'+seq,'DTSTAMP:'+stamp,'SUMMARY:Toán '+uid,'LOCATION:'+room,'DESCRIPTION:'+'Mang theo sách và máy tính. '.repeat(30),'DTSTART:20261204T'+hour+'0000','DTEND:20261204T'+hour+'4500','RRULE:FREQ=DAILY;COUNT='+count];

test('many updates of a class keep the calendar small, recognise every old export and still undo the newest',{timeout:120000},async()=>{
 const State=require('../desktop/calendar-state.cjs');let s=prepare(state(),'r0',await read(calendar(daily({room:'R0'}))));s.settings={};const exports=[];
 for(let i=1;i<=9;i++){const items=await read(calendar(daily({seq:i,room:'R'+i})));exports.push(items);s=prepare(s,'r'+i,items);s=mutate(s,{action:'apply',batchId:'r'+i,proposal:proposal(s,'r'+i)});}
 const size=Buffer.byteLength(JSON.stringify(s.sourceHistory));assert.ok(size<2.3*1024*1024,'history is '+size+' bytes');State.validate(s);assert.equal(s.sourceHistory.length,10);
 for(const items of [exports[0],exports[5],exports[8]]){const again=prepare(s,'old',items);assert.deepEqual(again.tasks,s.tasks);assert.equal(again.importQueue.length,0);assert.equal(again.sourceLastResult.skipped,1);}
 const last=s.sourceHistory.at(-1).id,undone=mutate(s,{action:'undo',receiptId:last});assert.ok(undone.tasks.every(task=>task.location==='R8'));
 assert.throws(()=>mutate(s,{action:'undo',receiptId:s.sourceHistory[1].id}),/chỉ còn giữ tóm tắt/);
});
test('the same calendar exported again leaves nothing to review and one entry in the history',async()=>{
 let s=prepare(state(),'a',await read(calendar(daily({count:3}),daily({uid:'second',count:3,hour:'10'}))));const tasks=clone(s.tasks),created=s.sourceHistory[0].id;
 for(const stamp of ['20261205T000000Z','20261206T000000Z']){s=prepare(s,'b',await read(calendar(daily({count:3,stamp}),daily({uid:'second',count:3,hour:'10',stamp}))));assert.equal(s.importQueue.length,0);assert.deepEqual(s.tasks,tasks);assert.deepEqual(s.sourceHistory.map(r=>r.operation),['observed-revision','create']);assert.equal(s.sourceHistory[0].rows.length,6);}
 assert.equal(mutate(s,{action:'undo',receiptId:created}).tasks.length,0,'the import can still be undone');
});
test('a calendar over the row limit never cancels the days that did not fit',async()=>{
 let s=state();for(const uid of ['one','two','three'])s=prepare(s,uid,await read(calendar(daily({uid,count:170,hour:{one:'07',two:'08',three:'09'}[uid]}))));assert.equal(s.tasks.length,510);
 const items=await read(calendar(daily({uid:'one',count:170,hour:'07'}),daily({uid:'two',count:170}),daily({uid:'three',seq:1,room:'B',count:170,hour:'09'})));assert.equal(items.length,500);
 s=prepare(s,'big',items);const p=proposal(s,'big');assert.equal(p.after.length,160);assert.ok(p.changes.every(change=>change.after!==null));
 s=mutate(s,{action:'apply',batchId:'big',proposal:p});assert.equal(s.tasks.length,510);assert.equal(s.tasks.filter(task=>task.location==='B').length,160);
});
test('calendar titles that sound like commands are added, a cancelled event is not',async()=>{
 const titled=(uid,title,day,...extra)=>['UID:'+uid,'DTSTAMP:20261202T000000Z','SUMMARY:'+title,'DTSTART:202612'+day+'T100000','DTEND:202612'+day+'T110000',...extra];
 const s=prepare(state(),'t',await read(calendar(titled('1','Học bù cho buổi bị hủy','04'),titled('2','Xem phim hay','05'),titled('3','Chuyển sang năng lượng xanh','06'),titled('4','Họp nhóm','07','STATUS:CANCELLED'))));
 assert.deepEqual(s.tasks.map(task=>task.title),['Học bù cho buổi bị hủy','Xem phim hay','Chuyển sang năng lượng xanh']);assert.equal(s.importQueue.length,0);
});
test('days of one class that clash wait separately and never offer to remove the days already added',async()=>{
 const long='Thời khóa biểu học kỳ hai năm học 2026–2027 của lớp Kỹ thuật phần mềm K48',busy=d=>({id:'busy-'+d,title:'Bận',kind:'schedule',date:'2026-12-'+d,time:'08:00',duration:60});
 let s=state();s.tasks=[busy('05'),busy('06')];s=prepare(s,'c',await read(calendar(daily({count:4})),long));assert.equal(s.tasks.length,4);assert.deepEqual(s.importQueue[0].rows.map(row=>row.date),['2026-12-05','2026-12-06']);assert.equal(proposal(s,'c'),undefined);
 s.tasks=s.tasks.filter(task=>task.id!=='busy-05');s=mutate(s,{action:'prepare'});assert.equal(s.tasks.filter(task=>task.title==='Toán daily').length,3);assert.equal(s.importQueue[0].rows.length,1);
});
test('an overnight event whose second day clashes waits whole instead of losing that day',async()=>{
 let items=await read(calendar(['UID:night','DTSTAMP:20261202T000000Z','SUMMARY:Ca đêm','DTSTART:20261204T230000']));items=[F.confirmField(items[0],'duration',120)];
 let s=state();s.tasks=[{id:'busy',title:'Bận',kind:'schedule',date:'2026-12-05',time:'00:30',duration:30}];s=prepare(s,'n',items);assert.equal(s.tasks.length,1);assert.equal(s.importQueue[0].rows.length,1);
 s.tasks=[];s=mutate(s,{action:'prepare'});assert.deepEqual(s.tasks.map(task=>task.duration),[60,60]);assert.equal(s.importQueue.length,0);
});

test('undo of an import can be saved by the calendar store',async()=>{
 const State=require('../desktop/calendar-state.cjs');
 const s=mutate(queue({...state(),settings:{}},'import',await rows({})),{action:'prepare'});
 State.validate(s);assert.equal(s.tasks.length,1);
 const undone=mutate(s,{action:'undo',receiptId:s.sourceHistory[0].id});
 State.validate(undone);assert.deepEqual(undone.tasks,[]);
});

for(const message of ['No meeting 2030-01-02 10:00 60 min','Không họp nhóm 2030-01-02 10:00 60 phút','Không có cuộc họp 2030-01-02 10:00 60 phút',
 'Họp nhóm 2030-01-02 10:00 60 phút\nĐã hủy','Meeting 2030-01-02 10:00 60 min\nCanceled',
 'Meeting 2030-01-02 10:00 60 min\nCancelled','Họp nhóm 2030-01-02 10:00 60 phút\nBị huỷ',
 'Meeting 2030-01-02 10:00 60 min (canceled)','Họp nhóm 2030-01-02 10:00 60 phút\n(đã hủy)','Meeting 2030-01-02 10:00 60 min\nStatus: Cancelled']){
 test('a negative or cancelled notice cannot add '+JSON.stringify(message),()=>{
  const rows=I.parse(message,'notice.txt').rows;
  assert.equal(prepare(state(),'negative',rows).tasks.length,0);
 });
}
for(const choice of ['10 am or 2 pm','10am or 2pm','10:00 or 2 pm','10h hoặc 14h','10 or 2 pm','10 or 2pm','10 am or 2']){
 test('alternative hours require a decision: '+choice,()=>{
  const rows=I.parse('Study 2030-01-02 '+choice+' for 60 min','notice.txt').rows;
  const s=prepare(state(),'options',rows);
  assert.equal(s.tasks.length,0);assert.equal(s.importQueue[0].rows[0].operation,'unknown');
 });
}
for(const separate of [false,true])test('equal deadlines prioritize the larger assignment in '+(separate?'separate batches':'one batch'),()=>{
 const small={title:'Small',kind:'task',dueDate:'2030-01-01',dueTime:'10:00',effortMinutes:15,leadDays:1},big={...small,title:'Big',effortMinutes:60};
 const rows=I.parse(JSON.stringify([small,big]),'tasks.json').rows;
 const staged=separate?queue(queue(state(),'one',[rows[0]]),'two',[rows[1]]):queue(state(),'one',rows);
 const s=A.mutate(staged,{action:'prepare'},{now:+new Date('2030-01-01T08:00:00')});
 assert.deepEqual(s.tasks.filter(t=>t.kind==='deadline').map(t=>t.title),['Big']);
 assert.equal(s.importQueue[0].rows[0].title,'Small');
});
for(const offset of [0,1,2])test('all parts of a split ICS wait when part '+offset+' clashes',async()=>{
 const items=await read(calendar(['UID:night','DTSTAMP:20261202T000000Z','SUMMARY:Night','DTSTART:20261204T230000','DTEND:20261206T010000']));
 const busy={id:'busy',title:'Busy',kind:'schedule',date:items[offset].date,time:items[offset].time,duration:30};
 const s=prepare({...state(),tasks:[busy]},'night',items);
 assert.deepEqual(s.tasks,[busy]);assert.equal(s.importQueue[0].rows.length,3);
 s.tasks=[];const ready=mutate(s,{action:'prepare'});
 assert.deepEqual(ready.tasks.map(task=>task.duration),[60,1440,60]);assert.equal(ready.importQueue.length,0);
});

test('a pending assignment without optional evidence still participates in planning',()=>{
 const rows=[{title:'Essay',kind:'task',dueDate:'2030-01-01',dueTime:'10:00',effortMinutes:15,leadDays:1}];
 const s=A.mutate(queue(state(),'raw',rows),{action:'prepare'},{now:+new Date('2030-01-01T08:00:00')});
 assert.equal(s.tasks.find(t=>t.kind==='deadline').title,'Essay');
});

for(const text of ['Cuộc họp 04/01/2030 lúc 09:00 trong 45 phút hủy rồi','Hoãn họp nhóm ngày 04/01/2030 lúc 09:00 trong 45 phút',
 'Họp ngày 04/01/2030 lúc 09:00 45 phút hủy','Họp ngày 04/01/2030 lúc 09:00 45 phút\nHủy rồi',
 'Họp ngày 04/01/2030 lúc 09:00 45 phút\nĐã bị hủy','Họp ngày 04/01/2030 lúc 09:00 45 phút\nMeeting was cancelled',
 'We cancelled the meeting on 04/01/2030 at 09:00 for 45 minutes','We canceled the meeting on 04/01/2030 at 09:00 for 45 minutes',
 'Meeting postponed until 04/01/2030 at 09:00 for 45 minutes','Họp nhóm 2030-01-04 09:00 45 phút\nHoãn']){
 test('review: no automatic addition for '+text,()=>{
  const rows=I.parse(text).rows;assert.ok(rows.length);assert.equal(prepare(state(),'notice',rows).tasks.length,0);
 });
}
test('a person named Huy is not a cancellation notice',()=>{
 const r=I.parse('Họp với Huy 04/01/2030 lúc 09:00 trong 45 phút').rows;
 assert.equal(prepare(state(),'name',r).tasks.length,1);
});
for(const days of ['thứ Hai và thứ Tư','Monday and Wednesday']){
 test('review: all stated weekdays in '+days,()=>{
  const rows=I.parse('Lớp Toán '+days+' từ 07/01/2030 đến 16/01/2030 lúc 09:00 trong 60 phút').rows;
  assert.deepEqual(prepare(state(),'week',rows).tasks.map(t=>t.date),['2030-01-07','2030-01-09','2030-01-14','2030-01-16']);
 });
}
const seriesLines=['UID:class','SUMMARY:Class','DTSTAMP:20261202T000000Z'];
async function firstWeek(){
 return prepare(state(),'before',await read(calendar([...seriesLines,'SEQUENCE:1','DTSTART;TZID=Asia/Ho_Chi_Minh:20270104T080000','DURATION:PT1H','RRULE:FREQ=WEEKLY;COUNT=3'])));
}
for(const cancel of [false,true])test('review: detached UTC exception identifies one local occurrence, cancel='+cancel,async()=>{
 const s=await firstWeek();assert.equal(s.tasks.length,3);
 const dt=cancel?['STATUS:CANCELLED']:['DTSTART;TZID=Asia/Ho_Chi_Minh:20270112T100000','DURATION:PT1H'];
 const r=await read(calendar([...seriesLines,'SEQUENCE:2','RECURRENCE-ID:20270111T010000Z',...dt]));
 const next=prepare(s,'change',r);assert.deepEqual(next.tasks,s.tasks);
 assert.equal(next.importQueue.length,1);const p=proposal(next,'change');assert.deepEqual(p.before.map(t=>t.date),['2027-01-11']);
 const applied=mutate(next,{action:'apply',batchId:'change',proposal:p}).tasks;
 assert.deepEqual(applied.map(t=>t.date).sort(),cancel?['2027-01-04','2027-01-18']:['2027-01-04','2027-01-12','2027-01-18']);
});
test('review: removing recurrence requires review before replacing the series',async()=>{
 const s=await firstWeek(),r=await read(calendar([...seriesLines,'SEQUENCE:2','DTSTART;TZID=Asia/Ho_Chi_Minh:20270105T080000','DURATION:PT1H']));
 const next=prepare(s,'change',r);assert.equal(next.tasks.length,3);assert.equal(next.importQueue.length,1);
 const p=proposal(next,'change');assert.equal(p.before.length,3);
 assert.deepEqual(mutate(next,{action:'apply',batchId:'change',proposal:p}).tasks.map(t=>t.date),['2027-01-05']);
});
test('review: legacy unscoped file asks for linking instead of a second appointment',async()=>{
 const first=await rows({seq:1},'calendar:unscoped'),s=prepare(state(),'web',first);
 const changed=prepare(s,'classic',await rows({seq:2,hour:'13'}));
 assert.equal(changed.tasks.length,1);assert.equal(changed.importQueue.length,1);
});

const meeting=(date='2030-01-04',id='B')=>({id,title:'Meeting',kind:'schedule',date,time:'10:00',duration:60,category:'Personal',notes:'',location:'',done:false});
function readNotice(text,tasks=[],finished=[]){
 return prepare({...state(),tasks,finished},'notice',I.parse(text,'notice.txt').rows);
}
for(const text of [
 'Không có lịch họp nhóm ngày 10/01/2030 lúc 10h trong 60 phút',
 'We will not have a meeting on 2030-01-10 at 10:00 for 60 minutes',
 'Tôi không đi họp ngày 10/01/2030 lúc 10h trong 60 phút',
 'The meeting is off on 2030-01-10 at 10:00 for 60 minutes',
 'We will not attend the meeting 2030-01-10 10:00 60 minutes',
 'Không có buổi họp nào 2030-01-10 10:00 60 phút',
])test('notice: no meeting for '+text,()=>{
 const s=readNotice(text);assert.equal(s.tasks.length,0);
 const C=require('./inline-capture.cjs');assert.equal(C.analyzeEdit(text,{typed:true,caret:text.length,now}),null);
});
const moveNotice='Move Meeting from 2030-01-04 10:00 to 06/01/2030 16:00';
for(const text of [moveNotice,'Move Meeting from 04/01/2030 10:00 to 2030-01-06 16:00']){
 test('notice: keep both dates in '+text,()=>{
  const s=readNotice(text,[meeting(),meeting('2030-01-08','other')]),p=proposal(s,'notice');
  assert.ok(p);assert.deepEqual(p.before.map(x=>x.id),['B']);
  const updated=mutate(s,{action:'apply',batchId:'notice',proposal:p});
  assert.deepEqual(updated.tasks.find(t=>t.id==='B').date,'2030-01-06');
  assert.equal(updated.tasks.find(t=>t.id==='other').date,'2030-01-08');
 });
}
for(const text of [moveNotice,'Cancel Meeting 31/02/2030 10:00','Cancel Meeting 2030-02-31 10:00','Cancel Meeting 04/01 10:00',
 'Move Meeting from 31/02/2030 10:00 to 2030-01-06 16:00','Move Meeting from 2030-01-08 10:00 to 31/02/2030 16:00']){
 test('notice: never drop a target constraint for '+text,()=>{
  const s=readNotice(text,[meeting('2030-01-08')]);assert.equal(s.importQueue.length,1);
  assert.equal(proposal(s,'notice'),undefined);assert.deepEqual(s.tasks,[meeting('2030-01-08')]);
 });
}
const moveISO='Move Meeting from 2030-01-04 10:00 to 2030-01-06 16:00';
test('notice: reopen a finished day receiving an unfinished plan',()=>{
 const d='2030-01-06',s=readNotice(moveISO,[meeting(),{...meeting(d,'q'),title:'Finished',done:true}],[d,'2030-01-07']);
 const applied=mutate(s,{action:'apply',batchId:'notice',proposal:proposal(s,'notice')});
 assert.deepEqual(applied.finished,['2030-01-07']);
});
test('notice: undoing a cancellation reopens the day of the unfinished plan',()=>{
 const s=readNotice('Cancel Meeting 2030-01-04 10:00',[meeting()]);
 const applied=mutate(s,{action:'apply',batchId:'notice',proposal:proposal(s,'notice')});
 applied.finished=['2030-01-04','2030-01-07'];
 const restored=mutate(applied,{action:'undo',receiptId:applied.sourceHistory.at(-1).id});
 assert.deepEqual(restored.finished,['2030-01-07']);assert.equal(restored.tasks.length,1);
});

test('notice: an off-site meeting is still scheduled',()=>{
 const s=readNotice('The meeting is off-site on 2030-01-10 at 10:00 for 60 minutes');
 assert.equal(s.tasks.length,1);
});

test('batch: a cancellation observed before the event needs review if an old copy appears',async()=>{
 const cancel=await rows({seq:2,cancel:true}),old=await rows({seq:1});
 const observed=prepare(state(),'cancel',cancel);
 assert.equal(observed.sourceHistory[0].operation,'observed-cancel');
 assert.equal(prepare(observed,'older',old).tasks.length,0);
 const copy=prepare(state(),'web',old).tasks;
 const again=prepare({...observed,tasks:copy},'repeat',cancel);
 assert.equal(again.importQueue.length,1);
 const p=proposal(again,'repeat');assert.equal(p.operation,'cancel');
 assert.equal(mutate(again,{action:'apply',batchId:'repeat',proposal:p}).tasks.length,0);
});
for(const text of ['Họp 2030-04-01 lúc 09:00 và họp 14:00','Meeting 2030-01-14 at 10 am and call 1 pm',
 'Meeting 2030-01-14 at 10 am for 45 minutes and call 1 pm','Họp 2030-04-01 lúc 09:00, gọi 14:00']){
 test('batch: ask before interpreting separate appointments '+text,()=>{
  const s=readNotice(text);assert.equal(s.tasks.length,0);assert.equal(s.importQueue.length,1);
  assert.equal(s.importQueue[0].rows[0].operation,'unknown');
 });
}
for(const text of ['Họp 2030-04-01 từ 09:00 đến 14:00','Meeting 2030-04-01 from 9 am to 2 pm']){
 test('batch: keep explicit range '+text,()=>assert.equal(readNotice(text).tasks[0].duration,300));
}

for(const detached of [false,true])test('revision: remember missing occurrence from '+(detached?'cancellation':'EXDATE'),async()=>{
 const {parseCalendar}=await import('./calendar-source.js');
 const event=(seq,...lines)=>['BEGIN:VEVENT','UID:class','SUMMARY:Class','DTSTAMP:20291201T000000Z','SEQUENCE:'+seq,...lines,'END:VEVENT'];
 const parse=lines=>parseCalendar(['BEGIN:VCALENDAR','VERSION:2.0',...lines,'END:VCALENDAR'].join('\r\n'),{sourceScope:'file:sample.ics',from:new Date('2030-01-01T00:00:00')}).events.map(r=>F.normalize(r));
 const key='RECURRENCE-ID:20300114T090000',initial=parse([
  ...event(2,'DTSTART:20300107T090000','DURATION:PT1H','RRULE:FREQ=WEEKLY;COUNT=3',...detached?[]:['EXDATE:20300114T090000']),
  ...detached?event(2,key,'STATUS:CANCELLED'):[]
 ]);
 const single=seq=>parse(event(seq,key,'DTSTART:20300114T110000','DURATION:PT1H'));
 const next=prepare(state(),'first',initial);
 assert.deepEqual(next.tasks.map(t=>t.date).sort(),['2030-01-07','2030-01-21']);
 const old=prepare(clone(next),'stale',single(1));
 assert.equal(old.tasks.length,2);
 assert.equal(L.cancelledInHistory(single(1)[0],next.sourceHistory),true);
 const reread=prepare(clone(next),'second',initial);
 assert.equal(reread.sourceHistory.length,next.sourceHistory.length);assert.equal(reread.importQueue.length,0);
 const stale=clone(next);stale.tasks.push(...prepare(state(),'old',single(1)).tasks);
 const review=prepare(stale,'recover',initial);
 assert.equal(review.importQueue.length,1,'ask before removing an old copy already on the calendar');
 const change=proposal(review,'recover');
 assert.deepEqual(change.after.map(t=>t.date).sort(),['2030-01-07','2030-01-21']);
 const corrected=mutate(review,{action:'apply',batchId:'recover',proposal:change});
 const restored=mutate(corrected,{action:'undo',receiptId:corrected.sourceHistory.at(-1).id});
 const repeat=prepare(restored,'repeat',initial);
 assert.equal(repeat.tasks.length,3);assert.equal(repeat.importQueue.length,0,'explicit Undo wins');
 const recent=prepare(clone(next),'new',single(3));
 assert.equal(recent.tasks.length,3);assert.equal(recent.tasks.find(t=>t.date==='2030-01-14').time,'11:00');
});
for(const text of [
 'Cancel Meeting 2030-01-04 25:00','Cancel Meeting 2030-01-04 10:67',
 'Move Meeting from 2030-01-04 25:00 to 2030-01-05 16:00',
 'Move Meeting from 2030-01-04 10:00 to 2030-01-05 25:00',
 'Hủy Meeting ngày 04/01/2030 lúc 25h00','Cancel Meeting 2030-01-04 13 pm'
])test('revision: malformed change time '+text,()=>{
 const s=readNotice(text,[meeting()]);assert.deepEqual(s.tasks,[meeting()]);
 assert.equal(s.importQueue.length,1);assert.equal(proposal(s,'notice'),undefined);
 assert.equal(s.importQueue[0].rows[0].operation,'unknown');
});
for(const text of [
 'The meeting will not take place on 2030-01-10 at 09:00 for 60 minutes',
 "The meeting won't happen on 2030-01-10 at 09:00 for 60 minutes",
 'Buổi họp sẽ không diễn ra ngày 10/01/2030 lúc 09:00 trong 60 phút'
])test('revision: a meeting that will not happen '+text,()=>{
 const s=readNotice(text);assert.equal(s.tasks.length,0);
 assert.equal(require('./inline-capture.cjs').analyze(text,{typed:true,now}),null);
});
for(const text of ['Meeting 2030-01-10 09:00 for 60 minutes if confirmed',
 'If approved, meeting 2030-01-10 09:00 for 60 minutes',
 'Họp 10/01/2030 lúc 09:00 trong 60 phút nếu được xác nhận'
])test('revision: an unconfirmed meeting '+text,()=>{
 const s=readNotice(text);assert.equal(s.tasks.length,0);assert.equal(s.importQueue.length,1);
 assert.equal(s.importQueue[0].rows[0].operation,'unknown');
});
test('revision: a series exclusion also stops a detached exception waiting in the same queue',async()=>{
 const {parseCalendar}=await import('./calendar-source.js');
 const read=lines=>parseCalendar(['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:class','SUMMARY:Class','DTSTAMP:20291201T000000Z',...lines,'DURATION:PT1H','END:VEVENT','END:VCALENDAR'].join('\r\n'),{sourceScope:'file:sample.ics',from:new Date('2030-01-01T00:00:00')}).events.map(r=>F.normalize(r));
 const initial=read(['SEQUENCE:2','DTSTART:20300107T090000','RRULE:FREQ=WEEKLY;COUNT=3','EXDATE:20300114T090000']);
 const old=read(['SEQUENCE:1','RECURRENCE-ID:20300114T090000','DTSTART:20300114T110000']);
 for(const [a,b] of [[initial,old],[old,initial]]){
  const s=mutate(queue(queue(state(),'a',a),'b',b),{action:'prepare'});
  assert.deepEqual(s.tasks.map(t=>t.date).sort(),['2030-01-07','2030-01-21']);
 }
});

const relativeMessage=(text,stamp='2030-01-01T10:00',date='2030-01-10')=>{
 const task={...meeting(date),title:'Họp nhóm',time:'09:00'};
 return prepare({...state(),tasks:[task]},'relative',I.parse(text,'a.txt',{sourceTimestamp:stamp}).rows);
};
for(const [text,from,to] of [
 ['Dời Họp nhóm từ 2030-01-10 09:00 sang ngày mai 14:00','2030-01-10','2030-01-02'],
 ['Dời Họp nhóm từ ngày mai 09:00 sang 2030-01-11 14:00','2030-01-02','2030-01-11'],
 ['Dời Họp nhóm từ thứ tư 09:00 sang thứ năm 14:00','2030-01-02','2030-01-03'],
 ['Dời Họp nhóm từ ngày mai 09:00 sang ngày kia 14:00','2030-01-02','2030-01-03']
])test('consistent: keep both dates '+text,()=>{
 const s=relativeMessage(text,undefined,from),p=proposal(s,'relative');
 assert.equal(p?.rows[0].targetDate,from);
 const next=mutate(s,{action:'apply',batchId:'relative',proposal:p});
 assert.deepEqual(next.tasks.map(t=>[t.date,t.time]),[[to,'14:00']]);
 const other=relativeMessage(text,undefined,'2030-01-20');assert.equal(proposal(other,'relative'),undefined);
});
for(const [text,field] of [
 ['Dời Họp nhóm sang ngày mai 14:00','date'],
 ['Dời Họp nhóm từ 2030-01-10 09:00 sang ngày mai 14:00','date'],
 ['Dời Họp nhóm từ ngày mai 09:00 sang 2030-01-11 14:00','targetDate'],
 ['Hủy Họp nhóm ngày mai 09:00','targetDate']
])test('consistent: ask about an unanchored date '+text,()=>{
 const s=relativeMessage(text,'');assert.equal(proposal(s,'relative'),undefined);
 const [row]=s.importQueue[0].rows;assert.equal(F.missing(row)?.[0],field);
 const fixed=F.confirmField(row,field,field==='date'?'2030-01-02':'2030-01-10');
 s.importQueue[0].rows=[fixed];assert.ok(proposal(s,'relative'));
});
test('consistent: the supplied source date resolves a relative destination',()=>{
 const s=relativeMessage('Dời Họp nhóm sang ngày mai 14:00');
 assert.equal(proposal(s,'relative').after[0].date,'2030-01-02');
});
test('consistent: JSON-LD status survives normalization regardless of title',()=>{
 const window={FriImport:F};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../apple/Packages/FRICore/Sources/FRICore/Resources/native-source.cjs'),'utf8'),{window});
 const parse=(values={})=>window.FriNativeSource.structuredEvents(JSON.stringify({'@type':'Event','@id':'travel',name:'Travel workshop on cancelled flights',startDate:'2030-01-10T10:00:00Z',endDate:'2030-01-10T11:00:00Z',eventStatus:'EventScheduled',...values}),{sourceScope:'file:a.html'}).rows[0];
 const expect=(input,op)=>assert.equal(F.normalize(parse(input)).operation,op);
 expect({},'create');expect({eventStatus:'EventCancelled',startDate:'',endDate:''},'cancel');expect({name:'Maybe tomorrow',eventStatus:'EventCancelled'},'cancel');
 expect({eventStatus:'EventRescheduled'},'update');
 for(const input of [{startDate:''},{'@id':''},{eventStatus:'EventPostponed'},{eventSchedule:{}},{eventStatus:'EventRescheduled',startDate:''}])expect(input,'unknown');
});

test('consistent: a time-only destination must match the stated original day',()=>{
 for(const day of ['ngày mai','2030-01-02']){
  const text='Dời Họp nhóm từ '+day+' 09:00 sang 14:00';
  assert.equal(proposal(relativeMessage(text),'relative'),undefined);
  const match=relativeMessage(text,undefined,'2030-01-02');
  assert.equal(proposal(match,'relative').after[0].time,'14:00');
 }
});

for(const text of [
 'Dời Họp nhóm từ 10/01 09:00 sang 2030-01-11 14:00',
 'Dời Họp nhóm từ 2030-01-10 09:00 sang 11/01 14:00',
 'Dời Họp nhóm từ 2030-01-10 09:00 sang 2030-02-30 14:00',
 'Hủy Họp nhóm 10/01 09:00'
])test('consistent: incomplete or impossible absolute dates still block the operation '+text,()=>{
 const s=relativeMessage(text,'');assert.equal(proposal(s,'relative'),undefined);
 const [row]=s.importQueue[0].rows;assert.equal(row.operation,'unknown');assert.equal(F.missing(row)?.[0],'operation');
});

for(const [operation,examples] of Object.entries({
 ignore:[
  'Không tổ chức họp nhóm 2030-01-04 09:00 trong 1 giờ',
  'Không tổ chức buổi họp nhóm 2030-01-04 09:00 trong 1 giờ',
  'No team meeting tomorrow at 10 am for 1 hour',
  'Don’t schedule a meeting tomorrow at 10 am for 1 hour',
  'We won’t hold a meeting tomorrow at 10 am for 1 hour'
 ],
 unknown:[
  'Họp nhóm ngày mai hoặc ngày kia lúc 10:00 trong 1 giờ',
  'Họp nhóm thứ tư hay thứ năm 10:00 trong 1 giờ',
  'Meeting tomorrow or 2030-01-10 at 10 am for 1 hour',
  'Họp nhóm 2030-01-04 9h60 trong 1 giờ',
  'Họp nhóm 2030-01-04 9g76 trong 1 giờ',
  'Họp nhóm 2030-01-04 09:370 trong 1 giờ',
  'Họp nhóm 2030-01-04 14 giờ 65 phút trong 1 giờ'
 ]
}))for(const text of examples)test('intake: '+text,()=>{
 const sourceTimestamp='2030-01-01T08:00',rows=I.parse(text,'notice.txt',{sourceTimestamp}).rows;
 const s=mutate(queue(state(),'message',rows),{action:'prepare'});
 assert.deepEqual(s.tasks,[]);assert.equal(rows.length,1);assert.equal(rows[0].operation,operation);
 assert.equal(s.sourceLastResult.held,operation==='ignore'?0:1);
 const suggestion=require('./inline-capture.cjs').analyze(text,{sourceTimestamp});
 if(operation==='ignore')assert.equal(suggestion,null);
 else if(suggestion)assert.equal(suggestion.ambiguous,true);
});
test('intake: a confirmed time, a duration and a choice of topics are not conflicting dates',()=>{
 for(const text of ['Họp nhóm 2030-01-04 09:37 trong 1 giờ','Meeting on design or research 2030-01-04 09:37 for 1 hour']){
  const s=mutate(queue(state(),'message',I.parse(text).rows),{action:'prepare'});
  assert.deepEqual(s.tasks.map(t=>[t.date,t.time,t.duration]),[['2030-01-04','09:37',60]]);
 }
});

for(const [text,field] of [
 ['Họp nhóm ngày mai hoặc ngày kia lúc 10:00 trong 1 giờ','date'],
 ['Họp nhóm 2030-01-04 9h60 trong 1 giờ','time'],
 ['Họp nhóm 2030-01-04 09:370 trong 1 giờ','time'],
 ['Họp nhóm 2030-01-04 14 giờ 65 phút trong 1 giờ','time']
])test('intake: choosing create still requires the missing '+field+' for '+text,()=>{
 const sourceTimestamp='2030-01-01T08:00',rows=I.parse(text,'notice.txt',{sourceTimestamp}).rows;
 const inline=require('./inline-capture.cjs').analyze(text,{sourceTimestamp});
 if(inline)assert.equal(inline[field],'');
 let s=prepare(state(),'typed',rows);
 const row=s.importQueue[0].rows[0];
 s=mutate(s,{action:'decide',batchId:'typed',sourceKey:row.sourceKey,evidenceHash:F.hash(row.evidence),operation:'create'});
 s=mutate(s,{action:'prepare'});
 assert.deepEqual(s.tasks,[]);
 const held=s.importQueue[0].rows[0];assert.equal(F.missing(held)?.[0],field);
 s.importQueue[0].rows=[F.confirmField(held,field,field==='date'?'2030-01-03':'09:37')];
 const final=mutate(s,{action:'prepare'});
 assert.equal(final.tasks.length,1);assert.equal(final.tasks[0][field],field==='date'?'2030-01-03':'09:37');
});
test('intake: two separate times need explicit matching table columns',()=>{
 const line='Team meeting\t2030-01-04\t09:30\t11:00',header='Plan\tDate\tStarts\tEnds';
 for(const input of [line,header+'\n'+line.replaceAll('\t',' '),'Plan\tDate\tOptions\tAlternatives\n'+line,header+'\nNotes\n'+line]){
  const s=prepare(state(),'table',I.parse(input).rows);assert.equal(s.tasks.length,0);assert.ok(s.importQueue.length);
 }
 const s=prepare(state(),'table',I.parse(header+'\n'+line).rows);
 assert.deepEqual(s.tasks.map(t=>[t.time,t.duration]),[['09:30',90]]);
});

test('intake: ignoring one part of an overnight lesson keeps that entire occurrence',async()=>{
 const series=(title,version)=>read(calendar(['UID:late','SUMMARY:'+title,'SEQUENCE:'+version,'DTSTART:20270104T230000','DURATION:PT2H','RRULE:FREQ=WEEKLY;COUNT=3']));
 let s=prepare(state(),'original',await series('Class',1));
 assert.equal(s.tasks.length,6);
 s=prepare(s,'revised',await series('Revised',2));
 const row=s.importQueue[0].rows.find(r=>r.date==='2027-01-12');assert.ok(row);
 s=mutate(s,{action:'decide',batchId:'revised',sourceKey:row.sourceKey,evidenceHash:F.hash(row.evidence),operation:'ignore'});
 s=mutate(s,{action:'prepare'});
 const p=proposal(s,'revised');assert.ok(p);
 s=mutate(s,{action:'apply',batchId:'revised',proposal:p});
 assert.deepEqual(s.tasks.filter(t=>t.eventIdentity===row.eventIdentity).map(t=>[t.date,t.title]).sort(),[['2027-01-11','Class'],['2027-01-12','Class']]);
 assert.equal(s.tasks.filter(t=>t.title==='Revised').length,4);
 assert.equal(s.tasks.length,6);assert.equal(s.importQueue.length,0);
});

test('intake: skipping the second half of a single overnight revision does not offer a partial change',async()=>{
 const event=(title,version)=>read(calendar(['UID:night','SUMMARY:'+title,'SEQUENCE:'+version,'DTSTART:20270104T230000','DURATION:PT2H']));
 let s=prepare(state(),'original',await event('Class',1));
 const original=clone(s.tasks);assert.equal(original.length,2);
 s=prepare(s,'revised',await event('Revised',2));
 const row=s.importQueue[0].rows.find(r=>r.date==='2027-01-05');assert.ok(row);
 s=mutate(s,{action:'decide',batchId:'revised',sourceKey:row.sourceKey,evidenceHash:F.hash(row.evidence),operation:'ignore'});
 s=mutate(s,{action:'prepare'});
 assert.deepEqual(s.tasks,original);assert.equal(s.importQueue.length,0);
});
