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
