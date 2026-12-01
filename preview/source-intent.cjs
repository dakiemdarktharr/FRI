(function(root){
 'use strict';
 const operations=['create','update','cancel','ignore','unknown'];
 const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
 const snippet=s=>String(s||'').trim().slice(0,1200);
 function classify(source, proposed){
  const evidence=snippet(source),s=fold(evidence).replace(/^[\s•*-]+/,'');
  let operation='create',reason='Thông tin lịch được nêu trực tiếp.';
  const choose=(op,why)=>{operation=op;reason=why};
  if(String(source||'').length>1200)choose('unknown','Đoạn nguồn quá dài để xác định thao tác chắc chắn. Tách thành từng thông báo ngắn để kiểm tra.');
  else if(/\b(?:khong|dung|cho|chua|do not|don't|never)\s+(?:hay\s+)?(?:tao|them|dat|len)\s+(?:lich|cuoc hen)|\b(?:do not|don't|never)\s+(?:create|add|schedule)|\b(?:khong|dung|cho|do not|don't)\s+(?:huy|cancel)\b|\b(?:khong phai (?:la )?lich moi|not a new (?:event|appointment)|chi (?:la )?(?:vi du|minh hoa)|for (?:illustration|reference) only)\b/.test(s))choose('ignore','Nguồn yêu cầu không thực hiện thay đổi này.');
  else if(/^(?:>|[“"']|tin (?:nhan )?cu|trich dan|quoted|previous message|old message|lich cu|noi dung cu)\s*[:：]?|\b(?:duoc trich lai|trich tu tin cu)\b/.test(s))choose('unknown','Đây có thể là tin cũ hoặc trích dẫn. Thông tin nào còn hiệu lực?');
  else if(/\b(?:chua chot|chua xac nhan|chua ro|chua biet|chua quyet dinh|du kien|co the|co le|neu duoc|de xuat|tam tinh|maybe|tentative|proposed|not confirmed|not sure|if possible|tbd)\b|^(?:neu|if)\b|\?\s*$/.test(s)||/\b(?:hoac|hay|or)\b/.test(s)&&(s.match(/\b\d{1,2}(?::[0-5]\d|h|\s+gio)/g)||[]).length>1)choose('unknown','Thời điểm hoặc quyết định chưa rõ. Chọn một lịch đã chốt trước khi thêm.');
  else if(/(?:^|[\n;])\s*(?:(?:cap nhat|thong bao|xin|nho ban|vui long|please)\s*[:：]?\s*)*(?:da\s+)?(?:huy|cancel(?:led|ed)?|bo lich)\b|\b(?:bi huy|da huy|is cancel(?:led|ed)|has been cancel(?:led|ed)|status\s*:\s*cancelled)\b|[(:]\s*(?:huy|cancelled)\s*[).]?\s*$/.test(s))choose('cancel','Nguồn thông báo hoặc yêu cầu hủy lịch.');
  else if(/^(?:(?:cap nhat|thong bao|xin|nho ban|vui long|please)\s*[:：]?\s*)*(?:doi|doi ten|doi gio|chuyen|doi lai|reschedule|move|rename|update)\b|\b(?:doi gio|chuyen sang|doi sang|doi ten thanh|rescheduled to|moved to)\b/.test(s))choose('update','Nguồn yêu cầu sửa một lịch đã có.');
  if(operation==='cancel'&&/\b(?:van hop|van dien ra|khong huy|giu nguyen|still on|not cancel)/.test(s))choose('unknown','Thông tin hủy và giữ lịch mâu thuẫn. Hãy xác nhận thông tin mới nhất.');
  if(proposed!==undefined){
   if(!operations.includes(proposed))choose('unknown','Loại thao tác từ nguồn không hợp lệ.');
   else if(operation==='create'&&proposed!=='create')choose(proposed,'Thao tác được nguồn khai báo; cần đối chiếu lịch trước khi áp dụng.');
  }
  return {operation,intentEvidence:evidence,intentReason:reason};
 }
 const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const shift=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return day(d)};
 const valid=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&day(new Date(s+'T12:00:00'))===s;
 const hhmm=(h,m=0)=>Number.isInteger(h)&&h>=0&&h<24&&m>=0&&m<60?String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'):'';
 const scanText=s=>String(s||'').replace(/(\d{4}-\d{2}-\d{2})(?=\d{1,2}:[0-5]\d)/g,'$1 ');
 function extract(line,options={}){
  const original=snippet(line),scan=scanText(original),s=fold(scan),intent=classify(line),questions=[],fields={};
  let dates=[...scan.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map(m=>m[1]);
  if(!dates.length)dates=[...scan.matchAll(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g)].map(m=>m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'));
  dates=dates.filter(valid);if(dates[0])fields.date=scan.match(/\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{4}/)?.[0]||'';
  const partial=!dates.length&&s.match(/\b(\d{1,2})[/.](\d{1,2})(?![/.\d])\b/);
  if(partial)questions.push('Nguồn chưa ghi năm cho ngày '+partial[0]+'. Hãy chọn ngày đầy đủ.');
  const relative=/\b(ngay mai|hom nay|ngay kia|tomorrow|today|mai)\b/.exec(s),weekday=s.match(/\b(?:thu\s*(hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
  const periods=s.match(/\b(?:tiet|periods?)\s*(\d+)(?:\s*[-–]\s*(\d+))?/),weekdays=[];
  const weekly=!!weekday&&(/\b(?:hang tuan|moi thu|lich hoc|hoc ky|every week|weekly|lop|class|hoc thu|tiet)\b/.test(s)||dates.length>1&&/\b(?:tu|from)\b.*\b(?:den|to|until)\b/.test(s));
  if(weekly){const map={hai:1,ba:2,tu:3,nam:4,sau:5,bay:6,'2':1,'3':2,'4':3,'5':4,'6':5,'7':6,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6,sunday:0};weekdays.push(map[weekday[1]||weekday[0]]??0);fields.weekdays=weekday[0];}
  const sourceAt=options.sourceTimestamp,ref=sourceAt?new Date(sourceAt):null;
  if(!dates.length&&(relative||weekday)&&!partial&&!weekly){
   if(!ref||!Number.isFinite(+ref))questions.push('Tin nhắn nói ngày tương đối nhưng chưa có thời điểm nguồn. Hãy chọn ngày cụ thể.');
   else if(relative){dates=[shift(day(ref),/mai|tomorrow/.test(relative[0])?1:/kia/.test(relative[0])?2:0)];fields.date=relative[0]+' · '+sourceAt;}
   else {const map={hai:1,ba:2,tu:3,nam:4,sau:5,bay:6,'2':1,'3':2,'4':3,'5':4,'6':5,'7':6,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6,sunday:0};const wd=map[weekday[1]||weekday[0]]??0;let delta=(wd-ref.getDay()+7)%7;if(/tuan sau|next week/.test(s))delta+=7;dates=[shift(day(ref),delta)];fields.date=weekday[0]+' · '+sourceAt;}
  }
  const clockMatches=[...s.matchAll(/\b(\d{1,2})(?::([0-5]\d)|h(?:([0-5]\d))?|\s+gio|(?=\s*(?:am|pm)\b))(?:\s*(sang|chieu|toi|trua|am|pm))?/g)];
  const times=[];
  for(const m of clockMatches){
   // A duration such as "trong 2 giờ" is not a start time.
   if(/(?:trong|keo dai|duration|for)\s*$/.test(s.slice(Math.max(0,m.index-12),m.index)))continue;
   let h=Number(m[1]);const period=m[4],min=Number(m[2]||m[3]||0);
   if(period&&/chieu|toi|pm/.test(period)&&h<12)h+=12;if(period&&/sang|am/.test(period)&&h===12)h=0;
   if(!period&&!m[0].includes(':')&&/gio/.test(m[0])&&h<=12){questions.push('Giờ '+m[0]+' là sáng hay tối?');times.push('');continue;}
   times.push(hhmm(h,min));if(!fields.time||intent.operation==='update')fields.time=m[0];
  }
  const elapsed=s.match(/\b(\d+)\s*(?:minutes?|min|phut)\b/),hours=s.match(/(?:trong|keo dai|for)\s+(\d+(?:[.,]\d+)?)\s*(?:gio|hours?)\b/);
  const mins=t=>+t.slice(0,2)*60 + +t.slice(3),isUpdate=intent.operation==='update';
  let duration=elapsed?+elapsed[1]:hours?Math.round(+hours[1].replace(',','.')*60):(!isUpdate&&times[0]&&times[1]?(mins(times[1])-mins(times[0])+1440)%1440:0);
  const deadline=/\b(?:deadline|due|han nop|han chot|han\s+(?=\d|ngay)|nop bai|nop bao cao|assignment|bai tap)\b/.test(s),work=/\b(?:lap ke hoach|lam trong|can lam|effort|work|assignment|bai tap)\b/.test(s),allDay=/\b(?:ca ngay|all[ -]day)\b/.test(s);
  const kind=deadline?(work?'task':'deadline'):'schedule';
  let title=scan.replace(/^(?:(?:Cập nhật|Thông báo|Chốt lại|Xin|Vui lòng|Please)\s*[:：]?\s*)*(?:Hủy|Cancel(?:led|ed)?|Đổi giờ|Dời|Chuyển|Đổi|Reschedule|Move|Rename|Update)\s*/i,'')
   .replace(/\d{4}-\d{2}-\d{2}|\b\d{1,2}[/.]\d{1,2}(?:[/.]\d{4})?\b/g,'').replace(/\b\d{1,2}(?::[0-5]\d|h(?:[0-5]\d)?|\s+giờ)(?:\s*(?:sáng|chiều|tối|trưa|am|pm))?/gi,'')
   .replace(/\b\d+\s*(?:minutes?|min|phút)\b/gi,'').replace(/\b(?:deadline|due)\b/gi,'').replace(/(?:ngày mai|hôm nay|ngày kia|\bmai\b|tomorrow|today|thứ\s*(?:Hai|Ba|Tư|Năm|Sáu|Bảy|[2-7]))/gi,'').replace(/(?:cả ngày|all[ -]day|(?:tiết|periods?)\s*\d+(?:\s*[-–]\s*\d+)?)/gi,'')
   .replace(/\s+(?:ngày|lúc|trong|từ|sang|đến|from|to|for)\s*(?=$|[,:;])/gi,' ').replace(/\s+/g,' ').replace(/^[\s:;,-]+|[\s:;,-]+$/g,'').trim();
  title=title.replace(/(?:\s+(?:ngày|lúc|trong|từ|sang|đến|from|to|for))+\s*$/gi,'').trim();
  const rename=original.match(/(?:đổi tên|rename)\s+(.+?)\s+(?:thành|to)\s+(.+?)(?:\s+\d{4}-|$)/i);
  if(rename)title=rename[2].trim();
  if(weekly&&/\bhoc thu\b/.test(s))title=title.replace(/\s+học\s*[,;:]?\s*$/i,'').trim();
  if(relative&&s.startsWith(relative[0]))title=title.replace(/^(?:lúc|vào|at)\s+/i,'');
  title=title.replace(/[\s,;:]+$/g,'').trim();
  const hasSignal=dates.length||partial||relative||weekday||periods||times.length||['cancel','update','ignore'].includes(intent.operation)||intent.operation==='unknown'&&/\b(?:hop|hen|lich|hoc|deadline|due|meeting|class|appointment|workshop|su kien)\b/.test(s);if(!hasSignal)return null;
  if(!weekly&&!isUpdate&&intent.operation==='create'&&(dates.length>1||times.length>2)){intent.operation='unknown';questions.push('Nguồn có nhiều mốc thời gian chưa tách rõ. Chọn đúng ngày và khoảng giờ cho từng lịch.');}
  if(allDay&&times.length){intent.operation='unknown';questions.push('Nguồn vừa ghi cả ngày vừa ghi giờ cụ thể. Chọn phạm vi thời gian đúng.');}
  if(allDay&&!times.length){duration=1440;fields.time='cả ngày';}
  if(!title)title=original;
  fields.title=title;fields.duration=elapsed?.[0]||hours?.[0]||(allDay?'cả ngày':!isUpdate&&clockMatches.length>1?clockMatches.slice(0,2).map(m=>m[0]).join(' … '):'');
  if(weekly){const tokens=scan.match(/\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{4}/g)||[];fields.repeatFrom=tokens[0]||'';fields.repeatUntil=tokens[1]||'';}
  return {...intent,title,kind,date:kind==='schedule'&&!weekly?dates[0]||'':'',time:kind==='schedule'?(allDay&&!times.length?'00:00':(isUpdate?times.at(-1):times[0])||''):'',duration,allDay,
   dueDate:deadline?dates[0]||'':'',dueTime:deadline?times[0]||'':'',effortMinutes:kind==='task'?duration:0,leadDays:Number(s.match(/(?:truoc|lead)\s+(\d+)\s*(?:ngay|days?)/)?.[1]||0),
   periods:periods?(periods[2]?+periods[2]-+periods[1]+1:+periods[1]):0,weekdays,repeatFrom:weekdays.length?dates[0]||'':'',repeatUntil:weekdays.length?dates[1]||'':'',
   targetTitle:rename?rename[1].trim():title,targetDate:intent.operation==='cancel'||dates.length>1?dates[0]||'':'',targetTime:intent.operation==='cancel'?times[0]||'':isUpdate&&times.length>1?times[0]:'',
   evidence:original,fieldEvidence:fields,sourceTimestamp:sourceAt||'',clarification:questions.join(' ')};
 }
 function detailsOnly(line){
  let value=fold(scanText(line)).replace(/\d{4}-\d{2}-\d{2}|\b\d{1,2}[/.]\d{1,2}(?:[/.]\d{4})?\b/g,'')
   .replace(/\b\d{1,2}(?::[0-5]\d|h(?:[0-5]\d)?|\s+gio)(?:\s*(?:sang|chieu|toi|trua|am|pm))?/g,'')
   .replace(/\b\d+(?:[.,]\d+)?\s*(?:minutes?|min|phut|hours?|gio)\b/g,'')
   .replace(/\b(?:thu\s*(?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g,'')
   .replace(/\b(?:ngay|luc|vao|trong|tu|den|toi|bat dau|ket thuc|thoi gian|thoi luong|han nop|han chot|han|ca ngay|all day|date|time|start|end|from|to|until|for|at|duration)\b/g,'');
  return !/[a-z]/.test(value)&&(/\d/.test(line)||/\b(?:ca ngay|all[ -]day)\b/.test(fold(line)));
 }
 // Keep the complete logical notice together. OCR often puts its title, date,
 // time and negating footnote on separate lines; discarding any changes intent.
 function extractAll(source,options={}){
  const lines=String(source||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean),result=[];let current=[];
  const temporal=line=>/\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}|\b\d{1,2}(?::[0-5]\d|h|\s+gio)|\b(?:thu\s*(?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|ngay mai|hom nay|tomorrow|today|ca ngay|all[ -]day)\b/.test(fold(line));
  const modifier=line=>classify(line).operation!=='create'&&/^(?:>|[“"']|day\b|khong\b|dung\b|cho\b|chua\b|du kien\b|tin (?:nhan )?cu\b|trich\b|thong tin\b|huy\s*[:.!]?$|cancel\s*[:.!]?$|not a new\b|for (?:reference|illustration)\b)/.test(fold(line));
  // A notice-wide qualification is not scoped to whichever row happens to be
  // nearest after OCR line grouping. Keep it attached to every proposed action.
  const qualifiers=lines.filter(line=>!temporal(line)&&['unknown','ignore'].includes(classify(line).operation));
  const qualifierSet=new Set(qualifiers),qualification=qualifiers.map(line=>classify(line)).find(intent=>intent.operation==='ignore')||qualifiers.map(line=>classify(line))[0];
  const flush=()=>{if(current.length){const text=current.join('\n'),row=extract(text,options);if(row){if(detailsOnly(text))row.title='';result.push(row)}current=[]}};
  for(const line of lines){
   if(qualifierSet.has(line))continue;
   const detail=detailsOnly(line),hasTime=temporal(line),hadTime=current.some(temporal);
   if(!hasTime&&modifier(line)){current.push(line);continue}
   if(detail){
    if(current.length&&hadTime){
     const prior=extract(current.join('\n'),options),next=extract(line,options),range=/^(?:den|toi|ket thuc|end|to|until)\b/.test(fold(line));
     if((next?.date&&prior?.date||next?.time&&prior?.time)&&!range)flush();
    }
    current.push(line);continue;
   }
   if(hasTime){
    if(current.length&&!hadTime&&current.every(modifier)){current.push(line);continue}
    flush();current=[line];continue;
   }
   if(hadTime)flush();current.push(line);
  }
  flush();
  if(qualification){const context=qualifiers.join('\n').slice(0,600);for(const row of result){if(row.operation==='ignore')continue;row.sourceExcerpt=row.evidence;row.evidence=row.evidence.slice(0,1199-context.length)+'\n'+context;row.operation=qualification.operation;row.intentEvidence=row.evidence;row.intentReason=qualification.intentReason;row.clarification=[qualification.intentReason,row.clarification].filter(Boolean).join(' ');}}
  return result;
 }
 // Tesseract confidence is an uncalibrated recognition score, not a guarantee.
 // Ask about specific low-confidence fields without rewriting the recognized text.
 const OCR_REVIEW_THRESHOLD=85;
 function withOcrEvidence(rows,ocr){
  if(!ocr||typeof ocr!=='object')return rows;
  const compact=s=>fold(s).replace(/\s+/g,' ').trim(),source=compact(ocr.text||''),mapped=[];let position=0,rowPosition=0;
  for(const word of Array.isArray(ocr.words)?ocr.words:[]){const token=compact(word.text);if(!token)continue;const at=source.indexOf(token,position);if(at<0)continue;position=at+token.length;mapped.push({...word,start:at,end:position});}
  return rows.map(row=>{
   // Exact names remain unreliable even when the recognizer reports a high
   // score. Image-derived names require a concrete title check; text/ICS do not.
   const review={title:{sourceValue:String(row.title||''),confidence:null,words:[],reason:'Đối chiếu tên này với ảnh gốc rồi sửa hoặc xác nhận.'}};
   const evidence=compact(row.sourceExcerpt||row.evidence),start=source.indexOf(evidence,rowPosition);if(start<0)return {...row,ocrReview:{...row.ocrReview,...review}};rowPosition=start+evidence.length;
   const words=mapped.filter(word=>word.start>=start&&word.end<=rowPosition),fieldEvidence=row.fieldEvidence||{};
   const fields={title:row.title,date:row.date&&fieldEvidence.date,time:row.time&&fieldEvidence.time,duration:row.duration&&fieldEvidence.duration,dueDate:row.dueDate&&fieldEvidence.date,dueTime:row.dueTime&&fieldEvidence.time,effortMinutes:row.effortMinutes&&fieldEvidence.duration,repeatFrom:row.repeatFrom&&fieldEvidence.repeatFrom,repeatUntil:row.repeatUntil&&fieldEvidence.repeatUntil,weekdays:row.weekdays?.length&&fieldEvidence.weekdays};
   for(const [field,value]of Object.entries(fields)){
    if(!value)continue;const tokens=new Set(compact(value).match(/[a-z0-9]+/g)||[]),relevant=words.filter(word=>(compact(word.text).match(/[a-z0-9]+/g)||[]).some(token=>tokens.has(token))),known=relevant.filter(word=>Number.isFinite(word.confidence)&&word.confidence>=0&&word.confidence<=100),low=known.filter(word=>word.confidence<OCR_REVIEW_THRESHOLD);
    if(field==='title'&&known.length)review.title.confidence=Math.min(...known.map(word=>word.confidence));
    if(!low.length&&known.length)continue;
    const fallback=Number.isFinite(ocr.confidence)&&ocr.confidence>=0&&ocr.confidence<OCR_REVIEW_THRESHOLD;if(!low.length&&!fallback)continue;
    const uncertain=low.map(word=>({text:String(word.text).slice(0,120),confidence:word.confidence})),confidence=low.length?Math.min(...low.map(word=>word.confidence)):ocr.confidence;
    review[field]={...(field==='title'?{sourceValue:String(row.title||'')}:{}),confidence,words:uncertain,reason:'OCR chưa đọc chắc '+(uncertain.length?'“'+uncertain.slice(0,4).map(word=>word.text).join(' · ')+'”':'trường này')+'. Đối chiếu ảnh gốc rồi sửa hoặc xác nhận giá trị.'};
   }
   return {...row,ocrReview:{...row.ocrReview,...review}};
  });
 }
 const api={classify,extract,extractAll,withOcrEvidence,OCR_REVIEW_THRESHOLD,fold,operations};if(typeof module==='object')module.exports=api;else root.FriSourceIntent=api;
})(typeof window==='undefined'?globalThis:window);
