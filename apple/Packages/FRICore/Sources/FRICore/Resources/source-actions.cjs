(function(root){
 'use strict';
 const F=typeof module==='object'?require('./import-plan.cjs'):root.FriImport;
 const I=typeof module==='object'?require('./inbox.cjs'):root.FriInbox;
 const L=typeof module==='object'?require('./source-lifecycle.cjs'):root.FriSourceLifecycle;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const defaults={workStart:540,workEnd:1080,sessionMinutes:60,breakMinutes:10};
 function mutate(current,input,options={}){
  if(!current||!Array.isArray(current.tasks)||!input)throw Error('Chưa mở lịch an toàn.');
  const state=clone(current),now=options.now??Date.now();
  let history=state.sourceHistory||[];
  if(input.action==='prepare'){
   const held=new Map(),queue=state.importQueue||[];let skipped=0;
   for(const b of queue)held.set(b.id,[]);
   const rows=queue.flatMap(b=>(b.rows||[]).map(r=>({...F.normalize(r,{userDecision:true}),_batchId:b.id})));
   const strip=row=>{const value={...row};delete value._batchId;return value};
   let p=L.preview(rows,state.tasks,{now,history});
   // Observe explicit ICS cancellations even if their create was never imported.
   // Reconcile again against these tombstones before adding any other pending rows.
   if(p.observations.length){
    history.push(...p.observations.map(receipt=>({...receipt,rows:receipt.rows.map(strip)})));
    state.sourceHistory=history;
    p=L.preview(rows,state.tasks,{now,history});
   }
   history=L.remember(history,p.revisions.map(strip),now);
   skipped+=p.skipped.length;
   for(const proposal of p.proposals)for(const row of proposal.rows)held.get(row._batchId).push({...strip(row),holdReasons:[proposal.reason]});
   for(const item of p.held)held.get(item.row._batchId).push({...strip(item.row),holdReasons:item.reasons,candidates:item.candidates});
   const create=queue.map(b=>({...b,rows:p.createRows.filter(row=>row._batchId===b.id).map(strip)}));
   const result=I.prepare(create,state.tasks,{...defaults,now,userDecisions:true});skipped+=result.skipped.length;
   for(const b of result.remaining)held.get(b.id).push(...b.rows);
   const added=result.tasks.map(t=>({...t,sourceBaseline:L.contentFingerprint(t)})),receiptIds=[];
   state.tasks.push(...added);
   for(const batch of queue){
    const origins=result.createdSources.filter(entry=>entry.batchId===batch.id),ids=new Set(origins.map(entry=>entry.taskId)),after=added.filter(task=>ids.has(task.id));if(!after.length)continue;
    const seen=new Set(),rows=origins.map(entry=>entry.row).filter(row=>{const key=JSON.stringify(row);if(seen.has(key))return false;seen.add(key);return true}),scopes=[...new Set(rows.map(row=>row.sourceScope).filter(Boolean))];
    const receipt={version:1,id:'create-'+now+'-'+F.hash(batch.id+'|'+L.stateFingerprint(after)),operation:'create',at:now,sourceScope:scopes.length===1?scopes[0]:batch.scope||'',sourceLabel:batch.label||'',title:after.length===1?after[0].title:(batch.label||'Nguồn')+' · '+after.length+' lịch',reason:'Đã thêm '+after.length+' lịch từ nguồn đã kiểm tra.',evidence:rows.map(row=>row.evidence).filter(Boolean).join('\n').slice(0,3000),rows:clone(rows),before:[],after:clone(after),changes:after.map(task=>({id:task.id,field:'event',before:null,after:task.title+' · '+task.date+' '+task.time}))};
    history.push(receipt);receiptIds.push(receipt.id);
   }
   state.sourceHistory=history;
   state.importQueue=queue.map(b=>({...b,rows:held.get(b.id),status:'attention'})).filter(b=>b.rows.length);
   state.finished=(state.finished||[]).filter(d=>!result.tasks.some(t=>t.date===d));
   state.sourceLastResult={added:result.tasks.length,createdIds:added.map(task=>task.id),receiptIds,skipped,held:state.importQueue.reduce((n,b)=>n+b.rows.length,0),at:now};
  }else if(input.action==='apply'){
   const batch=(state.importQueue||[]).find(b=>b.id===input.batchId);
   const sourceValue=row=>{const value=F.normalize(row,{userDecision:true});delete value.holdReasons;delete value.candidates;return value};
   const sameSource=(a,b)=>L.stateFingerprint([{id:'source',...sourceValue(a)}])===L.stateFingerprint([{id:'source',...sourceValue(b)}]);
   if(!batch||!input.proposal?.rows?.length||input.proposal.rows.some(r=>!batch.rows.some(v=>v.sourceKey===r.sourceKey&&sameSource(v,r))))throw Error('Nguồn đã thay đổi. Mở lại bản xem trước.');
   const applied=L.apply(state.tasks,input.proposal,{now,history,allowConflicts:input.allowConflicts===true,allowManualOverwrite:input.allowManualOverwrite===true,allowSourceRevision:input.allowSourceRevision===true});
   state.finished=(state.finished||[]).filter(d=>!applied.receipt.after.some(t=>t.date===d&&!t.done));
   state.tasks=applied.tasks;state.sourceHistory=[...history,applied.receipt];
   const keys=new Set(input.proposal.rows.map(r=>r.sourceKey));batch.rows=batch.rows.filter(r=>!keys.has(r.sourceKey));
   state.importQueue=state.importQueue.filter(b=>b.rows.length);
  }else if(input.action==='undo'){
   const receipt=history.find(r=>r.id===input.receiptId&&r.operation!=='undo');
   if(!receipt||history.some(r=>r.undoOf===receipt.id))throw Error('Thao tác này đã được hoàn tác hoặc không còn trong lịch sử.');
   const reverted=L.undo(state.tasks,receipt,{now,allowConflicts:input.allowConflicts===true});
   state.finished=(state.finished||[]).filter(d=>!reverted.receipt.after.some(t=>t.date===d&&!t.done));
   state.tasks=reverted.tasks;state.sourceHistory=[...history,reverted.receipt];
  }else if(input.action==='decide'){
   const batch=(state.importQueue||[]).find(b=>b.id===input.batchId);
   const row=batch?.rows.find(r=>r.sourceKey===input.sourceKey);
   if(!row||F.hash(row.evidence)!==input.evidenceHash||!['create','update','cancel','ignore'].includes(input.operation))throw Error('Nguồn hoặc lựa chọn đã đổi. Vui lòng xem lại.');
   // A midnight split is still one occurrence. Skipping just one part would
   // make the other part look like a replacement for the entire appointment.
   const skipEvent=input.operation==='ignore'&&row.seriesIdentity?.startsWith('ics:')&&row.eventIdentity;
   for(const item of batch.rows){
    if(item!==row&&!(skipEvent&&item.eventIdentity===row.eventIdentity&&item.sourceSnapshotHash===row.sourceSnapshotHash))continue;
    item.operationDecision={operation:input.operation,evidenceHash:F.hash(item.evidence),at:now};item.operation=input.operation;
   }
  }else throw Error('Thao tác nguồn không hợp lệ.');
  if(state.sourceHistory)state.sourceHistory=L.compactHistory(state.sourceHistory);
  if(state.tasks.length>10000)throw Error('Lịch vượt 10.000 bản ghi. Xuất sao lưu trước khi nhập thêm.');
  return state;
 }
 const api={mutate};if(typeof module==='object')module.exports=api;else root.FriSourceActions=api;
})(typeof window==='undefined'?globalThis:window);
