(function(root){
 'use strict';
 const Intent=typeof module==='object'?require('./source-intent.cjs'):root.FriSourceIntent;
 const fold=value=>Intent.fold(value);
 const temporal=/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|(?:thu\s*(?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat)(?:\s+tuan\s+(?:nay|sau))?|(?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|ngay mai|hom nay|ngay kia|tomorrow|today|tonight|mai|\d{1,2}(?::[0-5]\d|h(?:[0-5]\d)?|\s+gio)(?:\s*(?:sang|chieu|toi|trua|am|pm))?|\d{1,2}\s*(?:am|pm))\b/gi;
 function analyze(value,options={}){
  if(typeof value!=='string'||value.length>1200)return null;
  const text=value.normalize('NFC').replace(/[\t\u00a0]/g,' ').trim();
  if(text.length<5)return null;
  const plain=fold(text),matches=[...plain.matchAll(new RegExp(temporal))];
  if(!matches.length)return null;
  const intent=Intent.classify(text);
  if(intent.operation==='ignore'||intent.operation==='cancel'||/\b(?:khong (?:co|can|con) (?:lich|hen|hop|gap)|(?:don't|do not|won't|will not) (?:meet|call|schedule)|no (?:meeting|appointment)|test password|one.time.password|otp|verification code)\b/.test(plain))return null;
  if(/^(?:>|[“"']|trich dan|quoted|old message|tin cu)/.test(plain))return null;
  // Only freshly typed text has a known authored timestamp. OCR/displayed text
  // can be old; its relative date must be chosen explicitly in the editor.
  const sourceTimestamp=options.sourceTimestamp||(options.typed===true?new Date(options.now??Date.now()).toISOString():'');
  const source=Intent.extract(text,{sourceTimestamp});
  if(!source)return null;
  let title=text;
  for(const match of matches.slice().reverse()){
   const before=title.slice(0,match.index).replace(/(?:\b(?:at|on|from|to)|(?:ngày|lúc|vào|từ|đến))\s*$/i,'');
   title=before+' '+title.slice(match.index+match[0].length);
  }
  title=title.replace(/\b(?:at|on|from|to)\s*(?=$|[,.])/gi,' ').replace(/(?:lúc|vào|sang|ngày)\s*(?=$|[,.;])/gi,' ')
   .replace(/^(?:(?:hay|hãy|mình|chúng ta|we|let['’]s|please)\s+)*(?:(?:đổi|dời|chuyển)(?:\s+sang)?|reschedule|move)\s*/i,'')
   .replace(/^(?:(?:hãy|nhớ|vui lòng|please)\s+)*(?:(?:thêm|tạo|đặt|lên)\s+)?(?:lịch|hẹn|thời gian)\s*[:：]?\s*/i,'')
   .replace(/^(?:sang|vào|lúc|ngày|at|on|for|to)\s+/i,'').replace(/\b(?:nhé|nha)\s*[.!?]?$/i,'')
   .replace(/\s+/g,' ').replace(/^[\s,;:.?!-]+|[\s,;:.?!-]+$/g,'').trim().replace(/\s+(?:(?:lúc|vào|ngày|at|on)\s*)+$/i,'').trim();
  if(!title||title.length<3||!/\p{L}/u.test(title))return null;
  const meaningful=/\b(?:lich|hen|hop|hoc|lam|gap|nop|deadline|bai|di|an|goi|meeting|meet|call|review|finish|submit|appointment|schedule|project|work|study|class|lunch|dinner|coffee|exam|interview|dentist)\b/.test(plain);
  if(!meaningful&&!/\d{1,2}(?::[0-5]\d|h)|\b\d{1,2}\s*(?:am|pm)\b/.test(plain))return null;
  const first=matches[0],start=first.index,end=text.length;
  const ambiguous=intent.operation==='unknown'||source.operation==='unknown'||/\b(?:maybe|perhaps|co the|du kien|chua chot)\b/.test(plain);
  const date=source.date||source.dueDate||'',time=source.time||source.dueTime||'';
  return {version:1,text,title:title.slice(0,160),date,time,duration:source.duration>0&&source.duration<=1440?source.duration:30,
   kind:'schedule',operation:intent.operation,requiresNewConfirmation:intent.operation==='update',ambiguous,
   sourceTimestamp,relativeDateUnresolved:!date&&matches.some(m=>!/^\d/.test(m[0])),
   dateHint:matches.filter(m=>!/^(?:\d{1,2}(?::|h|\s*(?:am|pm)))/.test(m[0])).map(m=>text.slice(m.index,m.index+m[0].length)).join(' · '),
   span:{start,end},language:/[ăâđêôơưĂÂĐÊÔƠƯ]|\b(?:lich|hen|thu|ngay|gio|lam|hop)\b/.test(plain)||/[À-ỹ]/.test(text)?'vi':'en'};
 }
 // Visible documents may contain many unrelated rows. Do not merge their dates
 // and titles into one appointment, or underline the rest of the document.
 function scan(value,options={}){
  if(typeof value!=='string'||value.length>12000)return [];
  const rows=value.split(/\r?\n|[;!?]\s+/).map(s=>s.trim()).filter(Boolean),result=[];
  for(let i=0;i<rows.length;i++){
   const item=analyze(rows[i],options);
   if(item){result.push(item);continue}
   if(i+1<rows.length&&!analyze(rows[i+1],options)&&!new RegExp(temporal).test(fold(rows[i]))&&/\b(?:lich|hen|hop|hoc|gap|meeting|meet|call|review|appointment|schedule|class|interview)\b/.test(fold(rows[i]))){
    const paired=analyze(rows[i]+'\n'+rows[i+1],options);
    if(paired){result.push(paired);i++}
   }
  }
  return result.filter((p,i,a)=>a.findIndex(q=>key(q)===key(p))===i).slice(0,24);
 }
 function key(item){return fold(item.text).replace(/\s+/g,' ').trim()}
 function placement(anchor,size,area){
  const width=Math.min(Math.max(80,size.width),area.width-16),height=Math.min(Math.max(28,size.height),area.height-16);
  const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
  const above=anchor.y-height-8>=area.y+8;
  return {x:Math.round(clamp(anchor.x,area.x+8,area.x+area.width-width-8)),y:Math.round(clamp(above?anchor.y-height-8:anchor.y+anchor.height+8,area.y+8,area.y+area.height-height-8)),width:Math.round(width),height:Math.round(height),side:above?'above':'below'};
 }
 function validateDraft(input,proposal){
  const title=typeof input?.title==='string'?input.title.trim():'',date=input?.date,time=input?.time,duration=Number(input?.duration);
  if(!title||title.length>160)throw Error('Nhập tên lịch, tối đa 160 ký tự.');
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date)throw Error('Chọn ngày hợp lệ.');
  if(typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Chọn giờ bắt đầu.');
  if(!Number.isInteger(duration)||duration<5||duration>1440||Number(time.slice(0,2))*60+Number(time.slice(3))+duration>1440)throw Error('Chọn thời lượng hợp lệ, kết thúc trong cùng ngày.');
  if(proposal?.requiresNewConfirmation&&input.confirmNew!==true)throw Error('Đoạn này nói đổi lịch. Xác nhận tạo lịch mới để tiếp tục.');
  return {title,date,time,duration};
 }
 function addToState(current,input,proposal,id){
  const clean=validateDraft(input,proposal);
  if(!current||!Array.isArray(current.tasks))throw Error('Mở lịch Fri một lần để hoàn tất thiết lập.');
  const duplicate=current.tasks.find(t=>fold(t.title)===fold(clean.title)&&t.date===clean.date&&t.time===clean.time);
  if(duplicate)return {state:current,id:duplicate.id,duplicate:true};
  const mins=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
  const conflict=current.tasks.some(t=>t.date===clean.date&&!t.done&&t.duration>0&&mins(t.time)<mins(clean.time)+clean.duration&&mins(clean.time)<mins(t.time)+t.duration);
  if(conflict&&input.confirmOverlap!==true){const e=Error('Lịch này trùng giờ một kế hoạch đã có.');e.code='FRI_INLINE_OVERLAP';throw e}
  const state=JSON.parse(JSON.stringify(current));
  state.tasks.push({...clean,id,kind:'schedule',category:'Personal',location:'',notes:'',done:false,sourceType:'inline',sourceLabel:'Day'});
  if(Array.isArray(state.finished))state.finished=state.finished.filter(day=>day!==clean.date);
  return {state,id,duplicate:false};
 }
 const api={analyze,scan,key,placement,validateDraft,addToState};
 if(typeof module==='object')module.exports=api;else root.FriInlineCapture=api;
})(typeof window==='undefined'?globalThis:window);
