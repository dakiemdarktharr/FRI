(function(root){
 'use strict';
 const Intent=typeof module==='object'?require('./source-intent.cjs'):root.FriSourceIntent;
 const fold=value=>Intent.fold(value);
 const months='jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
 const namedDate='(?:'+months+')\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:'+months+')(?:,?\\s+\\d{4})?';
 const weekday='(?:thu\\s*(?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
 const clock='\\d{1,2}(?::[0-5]\\d|[hg](?:[0-5]\\d)?|\\s+gio(?:\\s+[0-5]?\\d(?:\\s+phut)?)?)(?:\\s*(?:sang|chieu|toi|trua|am|pm))?|\\d{1,2}\\s*(?:am|pm)';
 const temporal=new RegExp('\\b(?:\\d{4}-\\d{2}-\\d{2}|ngay\\s+\\d{1,2}\\s+thang\\s+\\d{1,2}(?:\\s+nam\\s+\\d{4})?|'+namedDate+'|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?|(?:(?:next|this)\\s+)?'+weekday+'(?:\\s+(?:tuan\\s+(?:nay|sau)|next week|this week))?|(?:(?:sang|chieu|toi|trua)\\s+)?(?:ngay mai|hom nay|ngay kia|ngay mot|tomorrow|today|mai)|(?:sang|chieu|toi|trua) nay|tonight|'+clock+')\\b','gi');
 // Resolve conversational date forms only against an explicit source time or
 // a freshly observed draft. Never attach today's date to old/OCR text.
 function conversationalTime(plain,source,reference,matches){
  const ref=reference?new Date(reference):null,validRef=ref&&Number.isFinite(+ref);
  const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const makeDate=(year,month,day)=>{const d=new Date(year,month-1,day,12);return d.getFullYear()===year&&d.getMonth()===month-1&&d.getDate()===day?iso(d):''};
  let date=source.date||source.dueDate||'',time=source.time||source.dueTime||'',inferredYear=false,relativeDate=false;
  const numeric=plain.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?\b/),vietnamese=plain.match(/\bngay\s+(\d{1,2})\s+thang\s+(\d{1,2})(?:\s+nam\s+(\d{4}))?\b/);
  const named=plain.match(new RegExp('\\b(?:'+namedDate+')\\b'));
  if(numeric||vietnamese||named){
   let day,month,year;
   if(numeric||vietnamese){const m=vietnamese||numeric;day=+m[1];month=+m[2];year=+m[3]||0;}
   else {const token=named[0],m=token.match(new RegExp(months));month=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[0].slice(0,3))+1;day=+token.match(/\d{1,2}/)[0];year=+(token.match(/\b\d{4}\b/)||[])[0]||0;}
   if(!year&&validRef){year=ref.getFullYear();inferredYear=true;}
   date=year?makeDate(year,month,day):'';
  }else if(validRef){
   const relative=plain.match(/\b(?:ngay mai|hom nay|ngay kia|ngay mot|tomorrow|today|mai|tonight|(?:sang|chieu|toi|trua) nay)\b/);
   const wd=plain.match(new RegExp('\\b'+weekday+'\\b'));
   if(relative){const d=new Date(ref);d.setDate(d.getDate()+(/mai|tomorrow/.test(relative[0])?1:/kia|mot/.test(relative[0])?2:0));date=iso(d);relativeDate=true;}
   else if(wd&&!/\b(?:hang tuan|moi thu|every|weekly)\b/.test(plain)){
    const map={hai:1,ba:2,tu:3,nam:4,sau:5,bay:6,'2':1,'3':2,'4':3,'5':4,'6':5,'7':6,'chu nhat':0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6,sunday:0};
    const target=map[wd[0].replace(/^thu(?=\s|[2-7])\s*/,'')],d=new Date(ref);let delta=(target-ref.getDay()+7)%7;
    // Explicit next week is the following Monday–Sunday calendar week.
    if(/\b(?:tuan sau|next week)\b/.test(plain))delta=7-((ref.getDay()+6)%7)+(target+6)%7;
    else if(/\b(?:tuan nay|this week)\b/.test(plain)||new RegExp('\\bthis\\s+'+weekday).test(plain))delta=(target+6)%7-(ref.getDay()+6)%7;
    else if(new RegExp('\\bnext\\s+'+weekday).test(plain)&&delta===0)delta=7;
    d.setDate(d.getDate()+delta);date=iso(d);relativeDate=true;
   }
  }
  const clocks=matches.filter(m=>new RegExp('^(?:'+clock+')$','i').test(m[0])&&!/(?:trong|keo dai|duration|for)\s*$/.test(plain.slice(Math.max(0,m.index-16),m.index)));
  if(clocks.length){
   const m=(source.operation==='update'?clocks.at(-1):clocks[0])[0].match(/^(\d{1,2})(?::([0-5]\d)|[hg]([0-5]\d)?|\s+gio(?:\s+([0-5]?\d)(?:\s+phut)?)?)?\s*(sang|chieu|toi|trua|am|pm)?$/);
   if(m){let hour=+m[1];const minute=+(m[2]||m[3]||m[4]||0),context=plain.match(/\b(sang|chieu|toi|trua)\s+(?:ngay mai|mai|hom nay|nay)\b/),period=m[5]||context?.[1]||(/\btonight\b/.test(plain)?'pm':'');
    if(period&&/chieu|toi|pm/.test(period)&&hour<12)hour+=12;if(period&&/sang|am/.test(period)&&hour===12)hour=0;
    time=hour<24&&minute<60&&!(/^(?:am|pm)$/.test(period)&&(+m[1]<1||+m[1]>12))?String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0'):'';
    if(!period&&/gio/.test(m[0])&&hour<=12)time='';
   }
  }
  return {date,time,inferredYear,relativeDate,clocks};
 }
 function analyze(value,options={}){
  if(typeof value!=='string'||value.length>1200)return null;
  const text=value.normalize('NFC').replace(/[\t\u00a0]/g,' ').trim();
  if(text.length<5)return null;
  const plain=fold(text),matches=[...plain.matchAll(new RegExp(temporal))];
  if(!matches.length)return null;
  const intent=Intent.classify(text);
  if(intent.operation==='ignore'||intent.operation==='cancel'||/\b(?:(?:khong|chua|dung|cho)(?: (?:co|can|con|the|muon))? (?:lich|hen|hop|gap|goi)|(?:don't|do not|won't|will not|can't|cannot|not) (?:meet(?:ing)?|call(?:ing)?|schedule)|(?:huy|cancel) (?:hen|hop|lich|meeting|appointment)|no (?:meeting|appointment)|test password|one.time.password|otp|verification code)\b/.test(plain))return null;
  if(/\b(?:cancelled|canceled|postpone[ds]?)\b/.test(plain)||/(?:hủy|huỷ|hoãn)/i.test(text)||/\b(?:huy|hoan)\s+(?:lich|hen|hop|cuoc|buoi|roi)\b/.test(plain)||/\b(?:khong|chua|dung|cho)(?:\s+(?:co|can|muon|the|con|len|dat|tao|them|cuoc|buoi)){0,4}\s+(?:lich|hen|hop|gap|goi)\b/.test(plain)||/\b(?:no|not|don't|do not|won't|will not|can't|cannot)\s+(?:(?:a|any|be|have|make|the)\s+){0,3}(?:meeting|appointment|schedule|call|meet)\b/.test(plain))return null;
  if(/^(?:>|[“"']|trich dan|quoted|old message|tin cu)/.test(plain))return null;
  // Only freshly typed text has a known authored timestamp. OCR/displayed text
  // can be old; its relative date must be chosen explicitly in the editor.
  const sourceTimestamp=options.sourceTimestamp||(options.typed===true?new Date(options.now??Date.now()).toISOString():'');
  // A newly composed native draft has an observed reference time, not a proven
  // authored timestamp. Prefill its review date, explicitly label that basis,
  // and keep it separate from dates established by trusted browser input.
  const draftObservedAt=!sourceTimestamp&&options.draftObservedAt||'';
  const source=Intent.extract(text,{sourceTimestamp:sourceTimestamp||draftObservedAt})||{...intent,duration:0};
  const resolved=conversationalTime(plain,source,sourceTimestamp||draftObservedAt,matches);
  if(resolved.clocks.length>1&&intent.operation!=='update'){
   const a=resolved.clocks[0],b=resolved.clocks[1],between=plain.slice(a.index+a[0].length,b.index).trim();
   if(!/^(?:-|–|—|to|until|den|toi)$/.test(between))return null;
  }
  let title=text;
  for(const match of matches.slice().reverse()){
   const before=title.slice(0,match.index).replace(/(?:\b(?:at|on|from|to)|(?:ngày|lúc|vào|từ|đến))\s*$/i,'');
   title=before+' '+title.slice(match.index+match[0].length);
  }
  title=title.replace(/\b(?:at|on|from|to)\s*(?=$|[,.])/gi,' ').replace(/(?:lúc|vào|sang|ngày)\s*(?=$|[,.;])/gi,' ')
   .replace(/^(?:(?:hay|hãy|mình|chúng ta|we|let['’]s|please)\s+)*(?:(?:đổi|dời|chuyển)(?:\s+sang)?|reschedule|move)\s*/i,'')
   .replace(/^(?:(?:hãy|nhớ|vui lòng|please)\s+)*(?:(?:thêm|tạo|đặt|lên)\s+)?(?:lịch|hẹn|thời gian)\s*[:：]?\s*/i,'')
   .replace(/^(?:please\s+)?schedule\s+(?:an?\s+)?/i,'')
   .replace(/\s+(?:trong|kéo dài|for)\s+\d+(?:[.,]\d+)?\s*(?:giờ|hours?|phút|minutes?|min)\b/gi,'')
   .replace(/^(?:sang|vào|lúc|ngày|at|on|for|to)\s+/i,'').replace(/\b(?:nhé|nha)\s*[.!?]?$/i,'')
   .replace(/\s+/g,' ').replace(/^[\s,;:.?!-]+|[\s,;:.?!-]+$/g,'').trim().replace(/\s+(?:(?:lúc|vào|ngày|at|on)\s*)+$/i,'').trim();
  if(!title||title.length<3||!/\p{L}/u.test(title))return null;
  const interpretationNotes=[];
  // Correct only this narrow meeting typo in the draft title. Do not rewrite
  // the source or change legitimate words such as “hợp đồng” and “hợp lý”.
  if(/^(?:hợp$|hợp\s+(?:nhóm|team|lớp|dự án|thiết kế)(?:\s|$))/i.test(title)){
   title=title.replace(/^hợp(?=\s|$)/i,'Họp');interpretationNotes.push('Day hiểu “hợp” là “họp” trong lời hẹn này.');
  }
  const meaningful=/\b(?:lich|hen|hop|hoc|lam|gap|nop|deadline|bai|di|an|goi|meeting|meet|call|review|finish|submit|appointment|schedule|project|work|study|class|lunch|dinner|coffee|exam|interview|dentist)\b/.test(plain);
  if(!meaningful&&!/\d{1,2}(?::[0-5]\d|h)|\b\d{1,2}\s*(?:am|pm)\b/.test(plain))return null;
  const first=matches[0],start=first.index,end=text.length;
  const ambiguous=intent.operation==='unknown'||source.operation==='unknown'||/\b(?:maybe|perhaps|co the|du kien|chua chot)\b/.test(plain);
  const {date,time}=resolved;
  const dateBasis=draftObservedAt&&date&&(resolved.inferredYear||resolved.relativeDate)?'draft-observed':'';
  if(resolved.inferredYear)interpretationNotes.push('Ngày chưa ghi năm; Day dùng năm của bản nháp.');
  if(dateBasis&&resolved.relativeDate)interpretationNotes.push('Ngày tương đối được tính từ lúc soạn bản nháp này. Kiểm tra ngày trước khi thêm.');
  return {version:1,text,title:title.slice(0,160),date,time,duration:source.duration>0&&source.duration<=1440?source.duration:30,
   kind:'schedule',operation:intent.operation,requiresNewConfirmation:intent.operation==='update',ambiguous,
   sourceTimestamp,draftObservedAt,dateBasis,interpretationNotes,relativeDateUnresolved:!date&&matches.some(m=>!/^\d/.test(m[0])),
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
 // All edit offsets are UTF-16 offsets in the ORIGINAL editor value. Never
 // apply NFC/folding offsets to a DOM/UIA range (Vietnamese NFD and emoji differ).
 function foldedOffsets(text){
  let value='',starts=[];let index=0;
  for(const char of text){const part=fold(char);for(let i=0;i<part.length;i++)starts.push(index);value+=part;index+=char.length}
  return {value,starts};
 }
 const action=/\b(?:lich|hen|hop|hoc|lam|gap|nop|deadline|bai|di|an|goi|mua|meeting|meet|call|review|finish|submit|appointment|schedule|project|work|study|class|lunch|dinner|coffee|exam|interview|dentist|buy)\b/;
 function editSegments(text){
  const result=[];let start=0;
  // A decimal/date separator is not a sentence boundary. Retain punctuation
  // outside the range so the highlight cannot spill into the following sentence.
  const separators=/\r\n?|\n|[\u2028\u2029]|[;!?]+(?=\s|$)|\.(?=\s|$)/g;
  for(const match of text.matchAll(separators)){
   result.push({start,end:match.index});start=match.index+match[0].length;
  }
  result.push({start,end:text.length});
  return result.map(range=>{
   const raw=text.slice(range.start,range.end),left=raw.length-raw.trimStart().length;
   return {start:range.start+left,end:range.end-(raw.length-raw.trimEnd().length)};
  }).filter(range=>range.end>range.start);
 }
 function analyzeEdit(value,options={}){
  if(typeof value!=='string'||value.length>12000||options.composing)return null;
  const caret=options.caret;
  if(!Number.isInteger(caret)||caret<0||caret>value.length)return null;
  const change=options.change||{start:caret,end:caret};
  if(!Number.isInteger(change.start)||!Number.isInteger(change.end)||change.start<0||change.end<change.start||change.end>value.length)return null;
  const ranges=editSegments(value);
  const candidates=[];
  for(const range of ranges){
   if(range.end-range.start>1200||caret<range.start||caret>range.end+1||change.end<range.start||change.start>range.end+1)continue;
   let start=range.start,end=range.end,raw=value.slice(start,end);
   const mapped=foldedOffsets(raw),plain=mapped.value;
   // Never carve a positive-looking fragment out of a cancellation, quotation,
   // conditional, or retrospective sentence.
   if(!action.test(plain)||/\b(?:neu|if|gia su|vi du|for example|yesterday|hom qua|da hop|da gap|already met|used to|chua chot)\b/.test(plain)||Intent.classify(raw).operation==='cancel')continue;
   let item=analyze(raw,{sourceTimestamp:options.sourceTimestamp,draftObservedAt:options.draftObservedAt,typed:options.typed===true,now:options.now});
   if(!item||item.ambiguous)continue;
   // Discard a greeting before an explicit scheduling command, but retain the
   // complete event clause (including a title that precedes its date).
   const greeting=plain.match(/^(?:(?:hi|hello|hey|chao|cam on|thanks|ok|okay|vang|uhm)\b[\s,!:]*)+/);
   if(greeting){start+=mapped.starts[greeting[0].length]??raw.length;raw=value.slice(start,end);item=analyze(raw,{sourceTimestamp:options.sourceTimestamp,draftObservedAt:options.draftObservedAt,typed:options.typed===true,now:options.now});if(!item)continue}
   // Multiple appointments joined without a hard boundary need disambiguation;
   // do not combine the first date with the second event's title.
   if(/\b(?:va|and)\s+(?:hen|hop|gap|meeting|meet|call|review)\b/.test(fold(raw)))continue;
   candidates.push({...item,text:raw,span:{start:0,end:raw.length},sourceSpan:{start,end},source:'edited-control'});
  }
  return candidates.at(-1)||null;
 }
 function difference(before,after){
  let start=0,endBefore=before.length,end=after.length;
  while(start<endBefore&&start<end&&before[start]===after[start])start++;
  while(endBefore>start&&end>start&&before[endBefore-1]===after[end-1]){endBefore--;end--}
  return {start,end,endBefore};
 }
 function createEditTracker({delay=650,expiry=30000}={}){
  let state=null;
  return {reset(){state=null},observe(sample,now=Date.now()){
   if(!sample||!sample.editable||sample.sensitive||typeof sample.text!=='string'||sample.text.length>12000||!sample.controlId){state=null;return null}
   if(!state||state.id!==sample.controlId){state={id:sample.controlId,text:sample.text,revision:sample.revision,fresh:Array(sample.text.length).fill(false),change:null,at:now};return null}
   // A rich composer can replace all its nodes between polls even when the
   // next message is identical. Re-arm an already edited draft; a remount alone
   // never turns an initial historical baseline into freshly authored text.
   const replaced=state.change&&sample.revision&&state.revision&&sample.revision!==state.revision;
   if(sample.text!==state.text||replaced){
    const change=difference(state.text,sample.text);
    // Invalidate freshness after an idle gap. Editing one word in an old draft
    // must not date the whole original message as if it was composed today.
    // Re-entering the entire same fresh draft in a replacement composer is a
    // new observation of that draft, even after a long pause. A partial edit
    // or a historical baseline still loses its relative-date basis.
    const repeatedFreshDraft=replaced&&sample.text===state.text&&state.fresh.length>0&&state.fresh.every(Boolean);
    if(now-state.at>expiry&&!repeatedFreshDraft)state.fresh.fill(false);
    state.fresh.splice(change.start,change.endBefore-change.start,...Array(change.end-change.start).fill(true));
    state={...state,text:sample.text,revision:sample.revision,change,at:now};return null;
   }
   if(sample.composing||!state.change||now-state.at<delay||now-state.at>expiry)return null;
   const options={caret:sample.caret,change:state.change,sourceTimestamp:sample.sourceTimestamp};
   const item=analyzeEdit(state.text,options);if(!item)return null;
   if(state.fresh.slice(item.sourceSpan.start,item.sourceSpan.end).every(Boolean))return analyzeEdit(state.text,{...options,draftObservedAt:new Date(state.at).toISOString()});
   return item;
  }};
 }
 const api={analyze,scan,key,placement,validateDraft,addToState,analyzeEdit,editSegments,difference,createEditTracker};
 if(typeof module==='object')module.exports=api;else root.FriInlineCapture=api;
})(typeof window==='undefined'?globalThis:window);
