(function(root){
 'use strict';
 const Intent=typeof module==='object'?require('./source-intent.cjs'):root.FriSourceIntent;
 const metadata=['sourceScope','sourceUid','recurrenceId','eventIdentity','seriesIdentity','sourceSequence','sourceDtstamp','sourceSnapshotHash','sourcePart','sourceTargetScope','operationId','sourceSeriesComplete','sourceRangeFrom','sourceRangeUntil','sourceOccurrenceStart','sourceBaseline','targetTitle','targetDate','targetTime','targetId','sourceTimestamp','clarification','fieldEvidence','operationDecision','ocrReview','fieldDecisions'];
 const provenance=r=>Object.fromEntries(metadata.filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));
 const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&day(new Date(s+'T12:00:00'))===s;
 const validTime=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
 const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
 const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const shift=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return day(d)};
 const stamp=(d,t)=>new Date(d+'T'+t+':00').getTime();
 const hash=s=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(36)};
 const text=(s,n=160)=>typeof s==='string'?s.trim().slice(0,n):'';
 // Only the end of a long key says which day or part it is, so cutting it off made
 // different events equal. Its first 220 characters stay the key saved in older calendars.
 const shortened=/^([\s\S]{220})~[0-9a-z]{14}(?=:|$)/;
 const sourceKey=value=>{const s=text(value,Infinity);return s.length<=220||s.length===235&&shortened.test(s)?s:s.slice(0,220)+'~'+hash(s).padStart(7,'0')+hash(s.length+s).padStart(7,'0')};
 const olderKey=s=>s.replace(shortened,'$1');
 const reviewFields=['title','date','time','duration','dueDate','dueTime','effortMinutes','repeatFrom','repeatUntil','weekdays'];
 function reviewMetadata(raw,trusted){
  const ocrReview={},fieldDecisions={};
  for(const field of reviewFields){const value=raw.ocrReview?.[field];if(!value||typeof value!=='object')continue;
   ocrReview[field]={...(field==='title'?{sourceValue:text(value.sourceValue,160)}:{}),confidence:Number.isFinite(value.confidence)&&value.confidence>=0&&value.confidence<=100?value.confidence:null,words:(Array.isArray(value.words)?value.words:[]).slice(0,40).map(word=>({text:text(word.text,120),confidence:Number.isFinite(word.confidence)&&word.confidence>=0&&word.confidence<=100?word.confidence:null})),reason:text(value.reason,500)};
   const decision=raw.fieldDecisions?.[field];if(trusted&&decision&&typeof decision.value==='string'&&typeof decision.evidenceHash==='string'&&typeof decision.reviewHash==='string')fieldDecisions[field]={value:decision.value.slice(0,1000),evidenceHash:decision.evidenceHash.slice(0,40),reviewHash:decision.reviewHash.slice(0,40)};
  }
  return Object.keys(ocrReview).length?{ocrReview,fieldDecisions}:{};
 }
 function normalize(raw,options={}){
  raw=raw&&typeof raw==='object'?raw:{};
  const intent=Intent.classify(raw.evidence||raw.intentEvidence||raw.title,raw.operation);
  // A calendar states its operation in STATUS, METHOD and dates. An event named “Hủy hợp đồng” is no request to cancel.
  if((/^ics:/.test(raw.eventIdentity)||/^(?:eventkit|jsonld):/.test(raw.sourceScope))&&Intent.operations.includes(raw.operation)&&intent.operation!==raw.operation)Object.assign(intent,{operation:raw.operation,intentReason:'Thao tác được nguồn khai báo; cần đối chiếu lịch trước khi áp dụng.'});
  if(raw.operationDecision&&(typeof raw.evidence!=='string'||raw.operationDecision.evidenceHash!==hash(raw.evidence)))Object.assign(intent,{operation:'unknown',intentReason:'Nguồn đã đổi sau lần xác nhận. Hãy xác nhận lại thao tác.'});
  if(options.userDecision===true&&typeof raw.evidence==='string'&&raw.operationDecision?.evidenceHash===hash(raw.evidence)&&Intent.operations.includes(raw.operationDecision?.operation))Object.assign(intent,{operation:raw.operationDecision.operation,intentReason:'Người dùng đã xác nhận thao tác cho nguồn này.'});
  const n=(v,max)=>Number.isInteger(v)&&v>0&&v<=max?v:0;
  const meta=provenance(raw);delete meta.ocrReview;delete meta.fieldDecisions;
  return {...meta,...reviewMetadata(raw,options.userDecision===true),...intent,title:text(raw.title),kind:['schedule','deadline','task'].includes(raw.kind)?raw.kind:'',date:validDate(raw.date)?raw.date:'',time:validTime(raw.time)?raw.time:'',duration:n(raw.duration,1440),dueDate:validDate(raw.dueDate)?raw.dueDate:'',dueTime:validTime(raw.dueTime)?raw.dueTime:'',effortMinutes:n(raw.effortMinutes,525600),leadDays:n(raw.leadDays,366),periods:n(raw.periods,30),periodMinutes:n(raw.periodMinutes,180),weekdays:[...new Set((Array.isArray(raw.weekdays)?raw.weekdays:[]).filter(v=>Number.isInteger(v)&&v>=0&&v<7))],repeatFrom:validDate(raw.repeatFrom)?raw.repeatFrom:'',repeatUntil:validDate(raw.repeatUntil)?raw.repeatUntil:'',location:text(raw.location,200),evidence:text(raw.evidence,1200),sourceKey:sourceKey(raw.sourceKey),notes:text(raw.notes,1000),allDay:raw.allDay===true};
 }
 function reviewMissing(r){
  if(r.operation==='ignore')return null;
  if(['update','cancel'].includes(r.operation)&&r.fieldEvidence?.targetDate&&!validDate(r.targetDate))
   return ['targetDate','Ngày của lịch gốc là ngày nào?'];
  if(r.operation==='update'&&r.fieldEvidence?.date&&!validDate(r.date)&&!validDate(r.dueDate))
   return [r.kind==='schedule'?'date':'dueDate','Dời lịch sang ngày nào?'];
  const labels={title:'tên lịch',date:'ngày',time:'giờ bắt đầu',duration:'thời lượng',dueDate:'ngày đến hạn',dueTime:'giờ đến hạn',effortMinutes:'thời gian làm việc',repeatFrom:'ngày bắt đầu lặp',repeatUntil:'ngày kết thúc lặp',weekdays:'các thứ trong tuần'};
  for(const field of reviewFields){const review=r.ocrReview?.[field];if(!review)continue;const decision=r.fieldDecisions?.[field];
   if(!decision||decision.value!==JSON.stringify(r[field])||decision.evidenceHash!==hash(r.evidence)||decision.reviewHash!==hash(JSON.stringify(review)))return [field,'Kiểm tra '+labels[field]+' đọc từ ảnh. '+(review.reason||'Đối chiếu ảnh gốc rồi sửa hoặc xác nhận giá trị.')];
  }
  return null;
 }
 function confirmField(row,field,value){
  if(field==='targetDate'&&!validDate(value))throw Error('Ngày không hợp lệ.');
  if(![...reviewFields,'targetDate','kind','leadDays','periodMinutes'].includes(field))throw Error('Trường xác nhận không hợp lệ.');
  const next=normalize({...row,[field]:value},{userDecision:true});if(!next[field]||Array.isArray(next[field])&&!next[field].length)throw Error('Nhập giá trị hợp lệ.');
  if(field==='title'&&['update','cancel'].includes(next.operation)&&text(row.targetTitle)&&[row.title,row.fieldEvidence?.title,row.ocrReview?.title?.sourceValue].some(value=>text(value)===text(row.targetTitle)))next.targetTitle=next.title;
  if(next.ocrReview?.[field])next.fieldDecisions={...(next.fieldDecisions||{}),[field]:{value:JSON.stringify(next[field]),evidenceHash:hash(next.evidence),reviewHash:hash(JSON.stringify(next.ocrReview[field]))}};
  return next;
 }
 function missing(r){
  if(r.operation==='unknown')return ['operation',r.intentReason||'Bạn muốn tạo, sửa, hủy hay bỏ qua thông tin này?'];
  const review=reviewMissing(r);if(review)return review;
  if(['cancel','update','ignore'].includes(r.operation))return null;
  if(!r.title)return ['title','Kế hoạch này tên là gì?'];
  if(!r.kind)return ['kind','Đây là lịch hẹn, công việc hay mốc hạn?'];
  if(r.kind==='task'||r.kind==='deadline'){
   if(!r.dueDate)return ['dueDate','Hạn chót vào ngày nào?'];
   if(!r.dueTime)return ['dueTime','Hạn chót lúc mấy giờ?'];
   if(r.kind==='task'&&!r.effortMinutes)return ['effortMinutes','Bạn cần bao nhiêu phút để làm việc này?'];
   if(r.kind==='task'&&!r.leadDays)return ['leadDays','Bạn muốn bắt đầu trước hạn bao nhiêu ngày?'];
  }else{
   if(r.weekdays.length){if(!r.repeatFrom)return ['repeatFrom','Thời khóa biểu bắt đầu từ ngày nào?'];if(!r.repeatUntil)return ['repeatUntil','Thời khóa biểu kết thúc ngày nào?'];}
   else if(!r.date)return ['date','Lịch này vào ngày nào?'];
   if(!r.time)return ['time','Bắt đầu lúc mấy giờ?'];
   if(!r.duration){if(r.periods&&!r.periodMinutes)return ['periodMinutes','Một tiết học dài bao nhiêu phút?'];return ['duration','Lịch này kéo dài bao nhiêu phút?'];}
  }
  return null;
 }
 function key(t){return [t.title.trim().normalize('NFKC').toLowerCase(),t.date,t.time,t.kind||'schedule'].join('|')}
 function past(r,now=Date.now()){
  if(r.kind==='task'||r.kind==='deadline')return validDate(r.dueDate)&&(r.dueTime?stamp(r.dueDate,r.dueTime)<=now:r.dueDate<day(new Date(now)));
  if(r.weekdays.length)return !!r.repeatUntil&&r.repeatUntil<day(new Date(now));
  return validDate(r.date)&&(r.time&&r.duration?stamp(r.date,r.time)+r.duration*60000<=now:r.date<day(new Date(now)));
 }
 function task(r,date,at,duration,kind='schedule',suffix='',piece=0){
  const t={...provenance(r),id:'import-'+hash([r.eventIdentity||r.sourceKey||r.title,r.eventIdentity?(r.sourcePart||0)+(piece?'+'+piece:''):date,r.eventIdentity?'':at,kind,suffix].join('|')),sourceKey:(r.sourceKey||'source-'+hash(r.title+'|'+r.evidence))+':'+date+':'+at+':'+kind+suffix,title:r.title,date,time:at,duration,kind,allDay:r.allDay&&at==='00:00'&&duration===1440,category:r.kind==='task'?'Work':'Personal',location:r.location,notes:text((r.notes?r.notes+'\n':'')+(r.evidence?'Source: '+r.evidence:''),2000),done:false};
  if(piece&&r.eventIdentity)t.sourcePart=(r.sourcePart||0)+piece;
  if(root.FriSourceLifecycle)t.sourceBaseline=root.FriSourceLifecycle.contentFingerprint(t);return t;
 }
 function overlap(a,b){return a.date===b.date&&a.duration>0&&b.duration>0&&minutes(a.time)<minutes(b.time)+b.duration&&minutes(b.time)<minutes(a.time)+a.duration}
 const byDeadline=(a,b)=>stamp(a.dueDate,a.dueTime)-stamp(b.dueDate,b.dueTime)||b.effortMinutes-a.effortMinutes||a.title.localeCompare(b.title);
 function plan(input,existing=[],options={}){
  const now=options.now??Date.now(),today=day(new Date(now)),workStart=options.workStart??540,workEnd=options.workEnd??1080,chunk=options.sessionMinutes??60,breakMinutes=options.breakMinutes??10;
  if(!(Number.isInteger(workStart)&&Number.isInteger(workEnd)&&workStart>=0&&workEnd<=1440&&workStart<workEnd&&Number.isInteger(chunk)&&chunk>=15&&chunk<=240&&Number.isInteger(breakMinutes)&&breakMinutes>=0&&breakMinutes<=120))throw Error('Choose a valid work window and session length.');
  const rows=input.map(r=>normalize(r,{userDecision:options.userDecisions===true})),tasks=[],skipped=[],issues=[],conflicts=[],keys=new Set(existing.map(key)),sources=new Set(existing.filter(t=>t.sourceKey).map(t=>t.sourceKey));
  const savedBefore=t=>{const old=olderKey(t.sourceKey);return old!==t.sourceKey&&existing.some(v=>v.sourceKey===old&&(!v.eventIdentity||!t.eventIdentity||v.eventIdentity===t.eventIdentity))};
  const addedRows=new Set(),duplicateRows=new Set();
  const add=(t,r)=>{if((!t.eventIdentity&&keys.has(key(t)))||sources.has(t.sourceKey)||savedBefore(t)){duplicateRows.add(r);skipped.push({title:t.title,reason:'Already on your calendar'});return false}keys.add(key(t));sources.add(t.sourceKey);tasks.push(t);addedRows.add(r);return true};
  const pending=[],reservedBreaks=[];
  for(const r of rows){
   if(r.operation==='ignore'){skipped.push({title:r.title,reason:r.intentReason});continue}
   if(r.operation!=='create'){issues.push({row:r,field:'operation',reason:r.intentReason||'Review the requested change before applying it.'});continue}
   if(past(r,now)){skipped.push({title:r.title,reason:'Already past'});continue}
   const m=missing(r);if(m){issues.push({row:r,field:m[0],reason:m[1]});continue}
   if(r.kind==='task'){pending.push(r);continue}
   if(r.kind==='deadline'){add(task(r,r.dueDate,r.dueTime,0,'deadline'),r);continue}
   let dates=[r.date];
   if(r.weekdays.length){
    if(r.repeatUntil<r.repeatFrom){issues.push({row:r,field:'repeatUntil',reason:'End date must be on or after the start.'});continue}
    if((new Date(r.repeatUntil+'T12:00:00')-new Date(r.repeatFrom+'T12:00:00'))/86400000>366){issues.push({row:r,field:'repeatUntil',reason:'Import one academic year at a time.'});continue}
    dates=[];for(let d=r.repeatFrom;d<=r.repeatUntil;d=shift(d,1))if(r.weekdays.includes(new Date(d+'T12:00:00').getDay()))dates.push(d);
   }
   for(const d of dates){if(stamp(d,r.time)+r.duration*60000<=now){skipped.push({title:r.title,reason:'Already past'});continue}
    // Split overnight blocks at local midnight, retaining a shared series identity.
    let left=r.duration,date=d,start=minutes(r.time),piece=0;while(left){const take=Math.min(left,1440-start);const t=task(r,date,time(start),take,'schedule','',piece++);t.seriesKey=r.sourceKey||'series-'+hash(r.title+'|'+r.time);if(stamp(date,time(start))+take*60000>now)add(t,r);else skipped.push({title:r.title,reason:'Already past'});left-=take;date=shift(date,1);start=0;}
   }
  }
  pending.sort(byDeadline);
  for(const r of pending){
   const deadline=task(r,r.dueDate,r.dueTime,0,'deadline');if(keys.has(key(deadline))||sources.has(deadline.sourceKey)||savedBefore(deadline)){duplicateRows.add(r);skipped.push({title:r.title,reason:'Already on your calendar'});continue}
   const due=stamp(r.dueDate,r.dueTime),first=shift(r.dueDate,-r.leadDays),blocks=[],occupied=[...existing,...tasks,...reservedBreaks];let left=r.effortMinutes;
   for(let date=first<today?today:first;date<=r.dueDate&&left>0;date=shift(date,1)){
    let at=Math.max(workStart,date===today?Math.ceil((new Date(now).getHours()*60+new Date(now).getMinutes()+1)/5)*5:0),end=Math.min(workEnd,date===r.dueDate?minutes(r.dueTime):1440);
    const busy=occupied.filter(t=>t.date===date&&t.duration>0).map(t=>[minutes(t.time),minutes(t.time)+t.duration]).sort((a,b)=>a[0]-b[0]);
    while(at<end&&left>0){const hit=busy.find(([a,b])=>b>at&&a<=at);if(hit){at=hit[1];continue}const next=busy.find(([a])=>a>at),gap=Math.min(end,next?.[0]??end)-at,take=Math.min(chunk,left,gap);
     if(take<Math.min(15,left)){at=next?next[1]:end;continue}
     const t=task(r,date,time(at),take,'schedule',':work-'+blocks.length);t.title=text(r.title+' · Work '+(blocks.length+1));t.assignmentKey=deadline.sourceKey;t.dueDate=r.dueDate;t.dueTime=r.dueTime;blocks.push(t);left-=take;at+=take+breakMinutes;
    }
   }
   if(left){issues.push({row:r,field:'effortMinutes',reason:'Not enough free time before the deadline: '+left+' minutes remain. Increase lead days, widen work hours or reduce the estimate.'});continue}
   if(blocks.some(t=>stamp(t.date,t.time)+t.duration*60000>due))throw Error('Planning invariant failed');
   add(deadline,r);blocks.forEach(t=>{if(add(t,r)&&breakMinutes){const at=minutes(t.time)+t.duration;if(at<1440)reservedBreaks.push({date:t.date,time:time(at),duration:Math.min(breakMinutes,1440-at)});}});
  }
  tasks.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.title.localeCompare(b.title));
  tasks.forEach((t,i)=>{for(const other of [...existing,...tasks.slice(0,i)])if(overlap(t,other))conflicts.push({task:t,other})});
  return {tasks,skipped,issues,conflicts,rowResults:rows.map(r=>({added:addedRows.has(r),duplicate:duplicateRows.has(r)}))};
 }
 function plain(source,options={}){return Intent.withOcrEvidence(Intent.extractAll(String(source),options),options.ocr).map(row=>normalize(row))}
 // A calendar cut at the limit must not read as “the days left out were cancelled”.
 // Leave out the appointment the cut falls in and end each cut series at its last whole day.
 function limitRows(rows,max=500){
  if(rows.length<=max)return rows;
  const left=rows.slice(max),split=new Set(left.map(r=>r.eventIdentity).filter(Boolean)),series=new Set(left.filter(r=>r.sourceSeriesComplete===true&&r.operation!=='cancel').map(r=>r.seriesIdentity)),until=new Map();
  const kept=rows.slice(0,max).filter(r=>!split.has(r.eventIdentity)),cut=r=>r.sourceSeriesComplete===true&&series.has(r.seriesIdentity);
  for(const r of kept)if(cut(r)&&r.sourceOccurrenceStart>(until.get(r.seriesIdentity)||''))until.set(r.seriesIdentity,r.sourceOccurrenceStart);
  return kept.map(r=>cut(r)?{...r,sourceRangeUntil:until.get(r.seriesIdentity)}:r);
 }
 const api={byDeadline,normalize,missing,reviewMissing,confirmField,past,plan,plain,day,shift,validDate,validTime,stamp,key,hash,olderKey,limitRows};if(typeof module==='object')module.exports=api;else root.FriImport=api;
})(typeof window==='undefined'?globalThis:window);
