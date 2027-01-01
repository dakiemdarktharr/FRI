(function(root){
 'use strict';
 const operations=['create','update','cancel','ignore','unknown'];
 const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
 // Words that mean a time or a command only with their own accents. Folding alone
 // reads “tôi” (I) as “tối” (evening), “đúng” as “đừng” (don't) and “đội” as “đổi”.
 const SPELLED={toi:['tối'],sang:['sáng'],chieu:['chiều'],trua:['trưa'],dem:['đêm'],khuya:['khuya'],mai:['mai'],nay:['nay','này'],hom:['hôm'],ngay:['ngày'],thang:['tháng'],thu:['thứ'],kia:['kia'],mot:['mốt'],gio:['giờ'],ruoi:['rưỡi','rưởi'],kem:['kém'],cho:['chớ'],dung:['đừng','dừng'],chua:['chưa'],hay:['hay'],doi:['đổi','dời'],chuyen:['chuyển'],han:['hạn'],huy:['hủy','huỷ'],hoan:['hoãn']};
 // Folded text of the same length in which those other words no longer match.
 function read(value){
  const text=String(value||'').normalize('NFC'),accented=/[ăâđêôơưĂÂĐÊÔƠƯ\u00c0-\u00c3\u00c8-\u00ca\u00cc\u00cd\u00d2-\u00d5\u00d9\u00da\u00dd\u00e0-\u00e3\u00e8-\u00ea\u00ec\u00ed\u00f2-\u00f5\u00f9\u00fa\u00fd\u1ea0-\u1ef9]/.test(text),hide=w=>w.replace(/[aeiou]/,'_');
  return text.replace(/\p{L}+/gu,(word,at)=>{
   const plain=fold(word),low=word.toLowerCase(),allowed=Object.hasOwn(SPELLED,plain)&&SPELLED[plain];if(!allowed)return plain;
   const before=text.slice(0,at),after=text.slice(at+word.length),named=/^\p{Lu}\p{Ll}/u.test(word)&&/\p{L}[^.!?\n]*$/u.test(before);
   if(plain==='mai'&&low==='mai')return named&&(/(?:^|\s)(?:chị|cô|bạn|bé|em|dì|thím|mợ|bà|với|gặp|gọi|ms\.?|mrs\.?|miss)\s+$/iu.test(before)||new RegExp('\\bmai\\b|'+WEEKDAY+'|\\d[/.]\\d').test(fold(before+'|'+after)))?hide(plain):plain;
   if(plain==='huy'&&low==='huy')return accented&&(named||/^\s+(?:mời|rủ|hẹn|gọi)/u.test(after))?hide(plain):plain;
   if(plain==='thu'&&/lần\s+$/iu.test(before))return hide(plain);
   if(low===plain){if(!accented)return plain;return plain==='cho'||plain==='sang'&&/^\s+(?:\d|thứ|ngày|chủ)/iu.test(after)&&!/(?:đổi|dời|chuyển)\s+$/iu.test(before)?hide(plain):plain}
   if(low==='tới')return 't0i';
   return allowed.includes(low)?plain:hide(plain);
  }).replace(/[^\x00-\x7f]/g,c=>{const f=fold(c);return f.length===c.length?f:c}).toLowerCase();
 }
 const WEEKDAY='(?:thu\\s*(?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
 const PART='(?:sang|chieu|toi|trua|dem|khuya)',ENGLISH_PART='(?:morning|afternoon|evening|night)';
 const RELATIVE='(?:ngay mai|hom nay|ngay kia|ngay mot|(?:the )?day after tomorrow|tomorrow|today|mai|tonight|'+PART+' nay)';
 // “9h”, “9h30”, “9 giờ 30 phút”, “9h rưỡi”, “9h kém 15”, “9:30 pm”, and the bare
 // first number of “2-4 pm”.
 const HALF='(?:\\s*ruoi|\\s+kem\\s+[0-5]?\\d(?:\\s+phut)?)',PERIOD='(?:\\s*(?:'+PART+'(?!\\s+\\d{1,2}(?::|[hg]\\b|\\s*gio))(?:\\s+nay)?|am|pm)\\b)';
 const CLOCK='(?:\\d{1,2}(?::[0-5]\\d|[hg](?:[0-5]\\d(?:\\s+phut)?)?|\\s+gio(?:\\s+(?:[0-5]?\\d\\s+phut|[0-5]\\d(?![\\d/.:])))?)'+HALF+'?'+PERIOD+'?|\\d{1,2}\\s+ruoi'+PERIOD+'?|\\d{1,2}\\s*(?:am|pm)\\b|\\d{1,2}(?=\\s*(?:-|–|—|to|until|den|t0i)\\s*\\d{1,2}(?::[0-5]\\d|[hg](?:[0-5]\\d)?)?'+PERIOD+'))';
 const mapDay={hai:1,ba:2,tu:3,nam:4,sau:5,bay:6,'2':1,'3':2,'4':3,'5':4,'6':5,'7':6,'chu nhat':0,monday:1,tuesday:2,wednesday:3,thursday:4,friday:5,saturday:6,sunday:0};
 // Days from the reference to the weekday named in folded text. Next week is the
 // following Monday to Sunday, never the nearest such day plus seven.
 function weekdayDelta(s,ref){
  const found=s.match(new RegExp('\\b'+WEEKDAY+'\\b'));if(!found)return null;
  const target=mapDay[found[0].replace(/^thu(?=\s|[2-7])\s*/,'')],today=(ref.getDay()+6)%7,monday=(target+6)%7;
  if(/\b(?:tuan sau|tuan t[o0]i|next week)\b/.test(s))return 7-today+monday;
  if(/\b(?:tuan nay|this week)\b/.test(s)||new RegExp('\\bthis\\s+'+WEEKDAY).test(s))return monday-today;
  const delta=(target-ref.getDay()+7)%7;return delta===0&&new RegExp('\\bnext\\s+'+WEEKDAY).test(s)?7:delta;
 }
 // Start and end times named in folded text. `next` marks midnight at the end of
 // the named day (“12h đêm mai”). An hour that could be morning or evening has no time.
 const durationNumber=(s,index)=>/(?:trong|keo dai|duration|for|nhac truoc)\s+(?:\d+[.,])?$/.test(s.slice(Math.max(0,index-32),index));
 const rangeJoin=new RegExp('^\\s*(?:(?:'+RELATIVE+'|'+WEEKDAY+'|(?:ngay\\s+)?(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{4})?))\\s*)?(?:-|–|—|to|until|den|t0i|toi|s_ng)\\s*$');
 function clocks(s){
  const list=[...s.matchAll(new RegExp('\\b'+CLOCK,'g'))].filter(m=>!durationNumber(s,m.index)).map(m=>{
   const t=m[0],p=t.match(/^(\d{1,2})(?::([0-5]\d)|[hg]([0-5]\d)?|\s+gio(?:\s+([0-5]?\d))?)?/),less=t.match(/kem\s+(\d+)/),part=t.match(new RegExp('('+PART+'|am|pm)(?:\\s+nay)?$'));
   return {index:m.index,text:t,hour:+p[1],minute:+(p[2]||p[3]||p[4]||0)+(/ruoi/.test(t)?30:0)-(less?+less[1]:0),period:part?.[1]||'',spoken:/gio|ruoi/.test(t)||/^\d+$/.test(t),index2:m.index+t.length};
  });
  let rest=s;for(const c of list)rest=rest.slice(0,c.index)+' '.repeat(c.text.length)+rest.slice(c.index2);
  const said=rest.match(new RegExp('\\b('+PART+')\\s+(?:ngay|mai|hom|nay|'+WEEKDAY+')'))?.[1]||rest.match(new RegExp('\\b(?:tomorrow|today|this|'+WEEKDAY+')\\s+('+ENGLISH_PART+')\\b'))?.[1]||(/\btonight\b/.test(rest)?'night':'');
  const at=(c,period)=>{let h=c.hour,next=0;
   if(/^(?:am|pm)$/.test(period)&&(h<1||h>12))return null;
   if(/^(?:pm|chieu|toi|afternoon|evening)$/.test(period)&&h<12)h+=12;
   else if(period==='trua'&&h<4)h+=12;
   else if(/^(?:dem|khuya|night)$/.test(period)&&h>5&&h<12)h+=12;
   else if(/^(?:toi|dem|khuya|night)$/.test(period)&&h===12){h=0;next=1}
   else if(/^(?:sang|am|morning)$/.test(period)&&h===12)h=0;
   const total=h*60+c.minute;return total<0||h>23?null:{total,next}};
  const plain=list.map(c=>at(c,c.period||said));
  list.forEach((c,i)=>{
   if(c.period||said)return;const joined=(a,b)=>rangeJoin.test(s.slice(a.index2,b.index));
   const after=list[i+1],before=list[i-1];
   if(after?.period&&joined(c,after)){const guess=at(c,after.period),end=plain[i+1];if(guess&&end&&guess.total+guess.next*1440<end.total+end.next*1440){plain[i]=guess;c.spoken=false}else if(end&&plain[i]&&plain[i].total<end.total)c.spoken=false}
   else if(before?.period&&joined(before,c)&&plain[i]&&plain[i-1]&&c.hour<12&&plain[i].total<=plain[i-1].total&&plain[i].total+720>plain[i-1].total){plain[i]={total:plain[i].total+720,next:0};c.spoken=false}
  });
  return list.map((c,i)=>{const t=plain[i],unclear=!c.period&&!said&&c.spoken&&c.hour<=12;return {index:c.index,text:c.text,unclear,time:t&&!unclear?String(Math.floor(t.total/60)).padStart(2,'0')+':'+String(t.total%60).padStart(2,'0'):'',next:t&&!unclear?t.next:0}});
 }
 const snippet=s=>String(s||'').trim().slice(0,1200);
 const dayPhrase='(?:'+RELATIVE+'|(?:(?:next|this) )?'+WEEKDAY+'|(?:ngay )?(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{4})?))';
 const dateChoice=new RegExp('\\b'+dayPhrase+'\\s*,?\\s+(?:hoac|hay|or)\\s+'+dayPhrase+'\\b');
 // Never accept only the hour (or the first two digits) of malformed minutes.
 function invalidMinutes(text){
  return [...text.matchAll(/\b\d{1,2}(?:[:hg](\d+)|\s+gio\s+(\d+)\s+phut\b)/g)].some(m=>{
   const minutes=m[1]||m[2];
   return !durationNumber(text,m.index)&&(minutes.length>2||+minutes>=60||m[1]&&minutes.length!==2);
  });
 }
 function classify(source, proposed){
  const evidence=snippet(source),s=read(evidence).replace(/[’‘]/g,"'").replace(/^[\s•*-]+/,'');
  let operation='create',reason='Thông tin lịch được nêu trực tiếp.';
  const choose=(op,why)=>{operation=op;reason=why};
  if(String(source||'').length>1200)choose('unknown','Đoạn nguồn quá dài để xác định thao tác chắc chắn. Tách thành từng thông báo ngắn để kiểm tra.');
  else if(/\b(?:khong|dung|cho|chua|do not|don't|never)\s+(?:hay\s+)?(?:tao|them|dat|len)\s+(?:lich|cuoc hen)|\b(?:do not|don't|never)\s+(?:create|add|schedule)|\b(?:khong|dung|cho|do not|don't)\s+(?:huy|cancel)\b|\b(?:khong phai (?:la )?lich moi|not a new (?:event|appointment)|chi (?:la )?(?:vi du|minh hoa)|for (?:illustration|reference) only)\b/.test(s))choose('ignore','Nguồn yêu cầu không thực hiện thay đổi này.');
  else if(/\b(?:khong|dung|cho|chua)\s+(?:(?:co|can|con|the|muon|di|tham gia|du|lich|cuoc|buoi|to chuc|tien hanh)\s+){0,4}(?:hen|hop|gap|goi)\b|\b(?:no|not|don't|do not|can't|cannot|won't|will not|never)\s+(?:(?:be|have|make|attend|join|hold|organize|host|a|an|the|any|team|staff|group|project|weekly|daily|morning|afternoon)\s+){0,4}(?:meet(?:ing)?|call(?:ing)?|appointment)\b/.test(s))choose('ignore','Nguồn phủ định cuộc hẹn.');
  else if(/\b(?:(?:will not|won['’]t|does not|doesn['’]t|not) (?:take place|happen|go ahead|be held|be happening|be taking place)|khong (?:dien ra|duoc to chuc))\b/.test(s))choose('ignore','Nguồn cho biết cuộc hẹn không diễn ra.');
  else if(/^(?:>|[“"']|tin (?:nhan )?cu|trich dan|quoted|previous message|old message|lich cu|noi dung cu)\s*[:：]?|\b(?:duoc trich lai|trich tu tin cu)\b/.test(s))choose('unknown','Đây có thể là tin cũ hoặc trích dẫn. Thông tin nào còn hiệu lực?');
  else if(/\b(?:chua chot|chua xac nhan|chua ro|chua biet|chua quyet dinh|du kien|co the|co le|neu duoc|de xuat|tam tinh|maybe|tentative|proposed|not confirmed|not sure|if (?:possible|confirmed|approved|agreed)|pending (?:confirmation|approval)|neu (?:xac nhan|chot)|tbd)\b|^(?:neu|if)\b|\?\s*$/.test(s)||/\b(?:hoac|hay|or)\b/.test(s)&&(dateChoice.test(s)||clocks(s).length>1||/\b\d{1,2}(?:\s*(?:am|pm|h|gio))?\s+(?:hoac|hay|or)\s+\d{1,2}(?:\s*(?:am|pm|h|gio))?\b/.test(s)))choose('unknown','Thời điểm hoặc quyết định chưa rõ. Chọn một lịch đã chốt trước khi thêm.');
  else if(/\b(?:hoan(?! thanh)|postpone[ds]?)\b/.test(s))choose('unknown','Nguồn báo hoãn lịch. Xác nhận ngày, giờ mới trước khi thêm.');
  else if(/(?<!\p{L})(?:hủy|huỷ)\s*[.!)]?\s*$/iu.test(evidence)||/(?:^|[\n;])\s*(?:(?:cap nhat|thong bao|xin|nho ban|vui long|please)\s*[:：]?\s*)*(?:da\s+)?(?:huy|cancel(?:led|ed)?|bo lich)\b|\b(?:bi huy|da huy|huy roi|cancel(?:led|ed)|(?:meeting|appointment|call) (?:is|was) (?:called )?off(?!-|\s+(?:site|campus|premises)\b))\b|[(:]\s*(?:huy|cancel(?:led|ed))\s*[).]?\s*$/.test(s))choose('cancel','Nguồn thông báo hoặc yêu cầu hủy lịch.');
  else if(/^(?:(?:cap nhat|thong bao|xin|nho ban|vui long|please)\s*[:：]?\s*)*(?:doi|doi ten|doi gio|chuyen|doi lai|reschedule|move|rename|update)\b|\b(?:doi gio|chuyen sang|doi sang|doi ten thanh|rescheduled to|moved to)\b/.test(s))choose('update','Nguồn yêu cầu sửa một lịch đã có.');
  if(operation==='cancel'&&/\b(?:van hop|van dien ra|khong huy|giu nguyen|still on|not cancel)/.test(s))choose('unknown','Thông tin hủy và giữ lịch mâu thuẫn. Hãy xác nhận thông tin mới nhất.');
  if(proposed!==undefined){
   if(!operations.includes(proposed))choose('unknown','Loại thao tác từ nguồn không hợp lệ.');
   else if(operation==='create'&&proposed!=='create')choose(proposed,'Thao tác được nguồn khai báo; cần đối chiếu lịch trước khi áp dụng.');
  }
  if((operation==='cancel'||operation==='update')&&dateTokens(timeText(scanText(evidence))).some(d=>!valid(d.value)))
   choose('unknown','Ngày trong thông báo chưa đầy đủ hoặc không tồn tại. Kiểm tra ngày trước khi thay đổi lịch.');
  if(operation==='create'&&invalidMinutes(timeText(scanText(evidence))))
   choose('unknown','Giờ trong thông báo không hợp lệ. Kiểm tra số phút trước khi thêm lịch.');
  if(operation==='cancel'||operation==='update'){
   const text=timeText(scanText(evidence)),parsed=clocks(text);
   // Invalid minutes can prevent CLOCK from matching at all. Never drop a
   // stated constraint and fall back to a title-only match.
   const invalid=[...text.matchAll(/\b\d+(?::\d+|[hg]\d*|\s+gio(?:\s+\d+\s+phut)?|\s*(?:am|pm)\b)/g)]
    .some(m=>!durationNumber(text,m.index)&&!parsed.some(c=>c.index===m.index&&c.time&&c.text.length>=m[0].length));
   if(invalid||parsed.some(c=>!c.time))choose('unknown','Giờ trong thông báo chưa rõ hoặc không hợp lệ. Kiểm tra giờ trước khi thay đổi lịch.');
  }
  return {operation,intentEvidence:evidence,intentReason:reason};
 }
 const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const shift=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return day(d)};
 const valid=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&day(new Date(s+'T12:00:00'))===s;
 const hhmm=(h,m=0)=>Number.isInteger(h)&&h>=0&&h<24&&m>=0&&m<60?String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'):'';
 // Hide only the decimal point of an hour estimate from date matching.
 // Preserve offsets and use the same spelling the duration parser accepts.
 const timeText=s=>read(s).replace(/\b(\d+)\.(\d+)(?=\s*(?:gio|hours?)\b)/g,'$1,$2');
 const scanText=s=>String(s||'').replace(/(\d{4}-\d{2}-\d{2})(?=\d{1,2}:[0-5]\d)/g,'$1 ');
 // Keep source and destination in reading order, even when their formats differ.
 const dateTokens=s=>[...s.matchAll(/\b(?:(\d{4}-\d{2}-\d{2})|(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?)\b/g)].map(m=>({
  index:m.index,text:m[0],value:m[1]||(m[4]?m[4]+'-'+m[3].padStart(2,'0')+'-'+m[2].padStart(2,'0'):'')
 }));
 function extract(line,options={}){
  const original=snippet(line),scan=scanText(original),s=timeText(scan),intent=classify(line),questions=[],fields={};
  const tokens=dateTokens(s),partial=tokens.find(d=>!d.value);
  let dates=tokens.map(d=>d.value).filter(valid);
  if(dates.length)fields.date=tokens.find(d=>valid(d.value)).text;
  if(partial)questions.push('Nguồn chưa ghi năm cho ngày '+partial.text+'. Hãy chọn ngày đầy đủ.');
  if(tokens.some(d=>d.value&&!valid(d.value)))questions.push('Ngày trong nguồn không tồn tại. Hãy chọn ngày đúng.');
  const relative=new RegExp('\\b'+RELATIVE+'\\b').exec(s),days=[...s.matchAll(new RegExp('\\b'+WEEKDAY+'\\b','g'))],weekday=days[0];
  const periods=s.match(/\b(?:tiet|periods?)\s*(\d+)(?:\s*[-–]\s*(\d+))?/),weekdays=[];
  const weekly=!!weekday&&!dateChoice.test(s)&&(/\b(?:hang tuan|moi thu|lich hoc|hoc ky|every week|weekly|lop|class|hoc thu|tiet)\b/.test(s)||dates.length>1&&/\b(?:tu|from)\b.*\b(?:den|to|until|t0i)\b/.test(s));
  if(weekly){
   for(const day of days){
    const value=mapDay[day[0].replace(/^thu\s*(?=hai|ba|tu|nam|sau|bay|[2-7])/,'')];
    if(!weekdays.includes(value))weekdays.push(value);
   }
   fields.weekdays=days.map(d=>d[0]).join(', ');
  }
  const sourceAt=options.sourceTimestamp,ref=sourceAt?new Date(sourceAt):null;
  let dateIndex=tokens[0]?.index;
  if(['update','cancel'].includes(intent.operation)&&(relative||weekday)&&!weekly){
   // Keep both ends of a move in reading order, including missing dates.
   const mentions=[...s.matchAll(new RegExp('\\b(?:'+RELATIVE+'|'+WEEKDAY+')\\b','g'))];
   const anchored=ref&&Number.isFinite(+ref);
   const ends=[...tokens,...mentions.map(m=>{
    const local=(s.slice(0,m.index).match(/\b(?:next|this)(?: week)?\s+$/)?.[0]||'')+m[0]+
     (s.slice(m.index+m[0].length).match(/^\s+(?:tuan (?:nay|sau|t[o0]i)|(?:next|this) week)\b/)?.[0]||'');
    const offset=new RegExp('^'+WEEKDAY+'$').test(m[0])?anchored&&weekdayDelta(local,ref):
     /kia|mot|day after tomorrow/.test(m[0])?2:/mai|tomorrow/.test(m[0])?1:0;
    return {index:m.index,text:m[0],value:anchored?shift(day(ref),offset):''};
   })].sort((a,b)=>a.index-b.index);
   dates=ends.map(m=>m.value);dateIndex=ends[0].index;
   if(!anchored)questions.push('Tin nhắn nói ngày tương đối nhưng chưa có thời điểm nguồn. Hãy chọn ngày cụ thể.');
   if(intent.operation==='cancel'||ends.length>1)fields.targetDate=ends[0].text;
   if(intent.operation==='update')fields.date=ends.at(-1).text;
  }else if(!dates.length&&(relative||weekday)&&!partial&&!weekly){
   if(!ref||!Number.isFinite(+ref))questions.push('Tin nhắn nói ngày tương đối nhưng chưa có thời điểm nguồn. Hãy chọn ngày cụ thể.');
   else if(relative){dates=[shift(day(ref),/kia|mot|day after tomorrow/.test(relative[0])?2:/mai|tomorrow/.test(relative[0])?1:0)];fields.date=relative[0]+' · '+sourceAt;}
   else {dates=[shift(day(ref),weekdayDelta(s,ref))];fields.date=weekday[0]+' · '+sourceAt;}
  }
  // Confirming the action alone is not a choice between dates or a correction
  // to a malformed clock. Leave the unresolved field for the next question.
  if(dateChoice.test(s)){dates=[];questions.push('Hãy chọn một ngày cụ thể.')}
  const clockMatches=clocks(s),times=invalidMinutes(s)?[]:clockMatches.map(c=>c.time);
  for(const c of clockMatches){if(c.unclear)questions.push('Giờ '+c.text+' là sáng hay tối?');else if(!fields.time||intent.operation==='update')fields.time=c.text}
  if(intent.operation==='update'&&dates.length===1&&dateIndex!==undefined&&
     /\b(?:tu|from)\s*$/.test(s.slice(0,dateIndex))&&/\b(?:s_ng|sang|den|t0i|to)\b/.test(s.slice(dateIndex))){
   fields.targetDate=fields.date;delete fields.date;dates.push('');
  }
  const start=intent.operation==='update'?clockMatches.at(-1):clockMatches[0];if(start?.next&&dates.length===1)dates=[shift(dates[0],1)];
  // The minutes of a start time or of a reminder are not a length.
  let lengths=s;for(const c of clockMatches)lengths=lengths.slice(0,c.index)+' '.repeat(c.text.length)+lengths.slice(c.index+c.text.length);
  lengths=lengths.replace(/\b(?:nhac(?: truoc)?|bao truoc|truoc|remind(?: me)?)\s+\d+\s*(?:phut|minutes?|min|gio|hours?)\b|\b\d+\s*(?:phut|minutes?|min|gio|hours?)\s+(?:truoc|before|earlier)\b/g,'');
  const hours=lengths.match(/(?:trong|keo dai|for)\s+(\d+(?:[.,]\d+)?)\s*(?:gio|hours?)\b(?:\s*(ruoi)|\s+(?:and\s+)?(\d{1,2})\s*(?:minutes?|min|phut)\b)?/),elapsed=!hours&&lengths.match(/\b(\d+)\s*(?:minutes?|min|phut)\b/);
  const mins=t=>+t.slice(0,2)*60 + +t.slice(3),isUpdate=intent.operation==='update';
  const [first,second]=clockMatches;
  const between=second?s.slice(first.index+first.text.length,second.index):'';
  // Only a matching row under explicit start/end columns can use whitespace
  // as its separator. Always keep the raw words for intent and OCR review.
  const tableRange=second&&!between.trim()&&(options.timetableRow===original||options.ocr&&/\b(?:start\s+end|bat dau\s+ket thuc)\b/.test(fold(options.ocr.text))&&
   String(options.ocr.layoutText||'').split(/\r?\n/).includes(original));
  const range=second&&(rangeJoin.test(between)||tableRange);
  const separate=second&&!range&&intent.operation==='create';
  if(separate){intent.operation='unknown';questions.push('Nguồn có nhiều giờ hẹn. Hãy tách từng lịch hoặc xác nhận giờ bắt đầu và kết thúc.');}
  let duration=separate?0:elapsed?+elapsed[1]:hours?Math.round(+hours[1].replace(',','.')*60)+(hours[2]?30:+hours[3]||0):(!isUpdate&&range&&times[0]&&times[1]?(mins(times[1])-mins(times[0])+1440)%1440:0);
  const deadline=/\b(?:deadline|due|han nop|han chot|han\s+(?=\d|ngay)|nop bai|nop bao cao|assignment|bai tap)\b/.test(s),work=/\b(?:lap ke hoach|lam trong|can lam|effort|work|assignment|bai tap)\b/.test(s),allDay=/\b(?:ca ngay|all[ -]day)\b/.test(s);
  const kind=deadline?(work?'task':'deadline'):'schedule';
  // Words that only look like a date or time (“cô Mai”, “lần thứ hai”) keep a mark so
  // the title does not lose them.
  const bareHours=new Set(clockMatches.filter(c=>/^\d+$/.test(c.text)).flatMap(c=>Array.from(c.text,(_,i)=>c.index+i)));
  let title=[...scan].map((c,i)=>bareHours.has(i)?' ':s[i]==='_'&&c!=='_'&&!/^sang$/i.test(scan.slice(i-1,i+3))?c+'\ue000':c).join('').replace(/^(?:(?:Cập nhật|Thông báo|Chốt lại|Xin|Vui lòng|Please)\s*[:：]?\s*)*(?:Hủy|Cancel(?:led|ed)?|Đổi giờ|Dời|Chuyển|Đổi|Reschedule|Move|Rename|Update)\s*/i,'')
   .replace(/\s+(?:trong|kéo dài|for)\s+\d+[.,]\d+\s*(?:giờ|hours?)(?![\p{L}])/giu,'')
   .replace(/\d{4}-\d{2}-\d{2}|\b\d{1,2}[/.]\d{1,2}(?:[/.]\d{4})?\b/g,'').replace(/\b\d{1,2}(?::[0-5]\d|h(?:[0-5]\d)?|g[0-5]\d|\s+giờ(?:\s+[0-5]?\d\s+phút)?|(?=\s+rưỡi))(?:\s*rưỡi|\s+kém\s+\d{1,2}(?:\s+phút)?)?(?:\s*(?:sáng|chiều|tối|trưa|đêm|khuya|am|pm)(?![\p{L}])(?:\s+nay(?![\p{L}]))?)?/giu,'')
   .replace(/\b\d+\s*(?:minutes?|min|phút)\b/gi,'').replace(/\b(?:deadline|due)\b/gi,'').replace(/(?:(?<![\p{L}])(?<!ăn )(?:sáng|chiều|tối|trưa|đêm)\s+(?=mai(?![\p{L}])|ngày mai|hôm nay|thứ\s*[\p{L}\d]))/giu,'').replace(/(?:ngày mai|hôm nay|ngày kia|ngày mốt|\bmai\b|(?:the )?day after tomorrow|tomorrow|today|tonight|thứ\s*(?:Hai|Ba|Tư|Năm|Sáu|Bảy|[2-7])|(?<![\p{L}])(?:tối|sáng|chiều|trưa|đêm)\s+nay|(?<![\p{L}])tuần\s+(?:này|sau|tới)|next week|this week)/giu,'').replace(/(?:cả ngày|all[ -]day|(?:tiết|periods?)\s*\d+(?:\s*[-–]\s*\d+)?)/gi,'')
   .replace(/\s+(?:ngày|lúc|trong|từ|sang|đến|tới|from|to|for)\s*(?=$|[,:;])/gi,' ').replace(/\s+/g,' ').replace(/^[\s:;,-]+|[\s:;,-]+$/g,'').trim();
  title=title.replace(/(?:\s+(?:ngày|lúc|trong|từ|sang|đến|tới|from|to|for))+\s*$/gi,'').trim();
  const rename=original.match(/(?:đổi tên|rename)\s+(.+?)\s+(?:thành|to)\s+(.+?)(?:\s+\d{4}-|$)/i);
  if(rename)title=rename[2].trim();
  if(weekly&&days.length>1)title=title.replace(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|chủ nhật/gi,'').replace(/(?:[\s,&]+(?:và|and|từ|đến|lúc|from|to|until|at|trong|for))*[\s,&]*$/i,'').trim();
  if(weekly&&/\bhoc thu\b/.test(s))title=title.replace(/\s+học\s*[,;:]?\s*$/i,'').trim();
  if(relative&&s.startsWith(relative[0]))title=title.replace(/^(?:lúc|vào|at)\s+/i,'');
  title=title.replace(/[\s,;:]+$/g,'').trim();
  const hasSignal=dates.length||partial||relative||weekday||periods||times.length||['cancel','update','ignore'].includes(intent.operation)||intent.operation==='unknown'&&/\b(?:hop|hen|lich|hoc|deadline|due|meeting|class|appointment|workshop|su kien)\b/.test(s);if(!hasSignal)return null;
  if(!weekly&&!isUpdate&&intent.operation==='create'&&(dates.length>1||times.length>2)){intent.operation='unknown';questions.push('Nguồn có nhiều mốc thời gian chưa tách rõ. Chọn đúng ngày và khoảng giờ cho từng lịch.');}
  if(allDay&&times.length){intent.operation='unknown';questions.push('Nguồn vừa ghi cả ngày vừa ghi giờ cụ thể. Chọn phạm vi thời gian đúng.');}
  if(allDay&&!times.length){duration=1440;fields.time='cả ngày';}
  title=title.replaceAll('\ue000','');
  if(!title)title=original;
  fields.title=title;fields.duration=elapsed?.[0]||hours?.[0]||(allDay?'cả ngày':!isUpdate&&range?clockMatches.slice(0,2).map(c=>c.text).join(' … '):'');
  if(weekly){const tokens=scan.match(/\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{4}/g)||[];fields.repeatFrom=tokens[0]||'';fields.repeatUntil=tokens[1]||'';}
  return {...intent,title,kind,date:kind==='schedule'&&!weekly?(isUpdate?dates.at(-1):dates[0])||'':'',time:kind==='schedule'?(allDay&&!times.length?'00:00':(isUpdate?times.at(-1):times[0])||''):'',duration,allDay,
   dueDate:deadline?(isUpdate?dates.at(-1):dates[0])||'':'',dueTime:deadline?(isUpdate?times.at(-1):times[0])||'':'',effortMinutes:kind==='task'?duration:0,leadDays:Number(s.match(/(?:truoc|lead)\s+(\d+)\s*(?:ngay|days?)/)?.[1]||0),
   periods:periods?(periods[2]?+periods[2]-+periods[1]+1:+periods[1]):0,weekdays,repeatFrom:weekdays.length?dates[0]||'':'',repeatUntil:weekdays.length?dates[1]||'':'',
   targetTitle:rename?rename[1].trim():title,targetDate:intent.operation==='cancel'||dates.length>1?dates[0]||'':'',targetTime:intent.operation==='cancel'?times[0]||'':isUpdate&&times.length>1?times[0]:'',
   evidence:original,fieldEvidence:fields,sourceTimestamp:sourceAt||'',clarification:questions.join(' ')};
 }
 function detailsOnly(line){
  let value=read(scanText(line)).replace(/\d{4}-\d{2}-\d{2}|\b\d{1,2}[/.]\d{1,2}(?:[/.]\d{4})?\b/g,'')
   .replace(/\b\d{1,2}(?::[0-5]\d|h(?:[0-5]\d)?|\s+gio)(?:\s*(?:sang|chieu|toi|trua|am|pm))?/g,'')
   .replace(/\b\d+(?:[.,]\d+)?\s*(?:minutes?|min|phut|hours?|gio)\b/g,'')
   .replace(/\b(?:thu\s*(?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g,'')
   .replace(/\b(?:ngay|luc|vao|trong|tu|den|toi|t0i|bat dau|ket thuc|thoi gian|thoi luong|han nop|han chot|han|ca ngay|all day|date|time|start|end|from|to|until|for|at|duration)\b/g,'');
  return !/[a-z]/.test(value)&&(/\d/.test(line)||/\b(?:ca ngay|all[ -]day)\b/.test(fold(line)));
 }
 // Keep the complete logical notice together. OCR often puts its title, date,
 // time and negating footnote on separate lines; discarding any changes intent.
 function extractAll(source,options={}){
  const lines=String(source||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean),result=[];let current=[];
  const temporal=line=>/\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}|\b\d{1,2}(?::[0-5]\d|h|\s+gio)|\b(?:thu\s*(?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|ngay mai|hom nay|tomorrow|today|ca ngay|all[ -]day)\b/.test(read(line));
  const modifier=line=>classify(line).operation!=='create'&&/^(?:>|[“"']|day\b|khong\b|dung\b|cho\b|chua\b|du kien\b|tin (?:nhan )?cu\b|trich\b|thong tin\b|(?:status\s*:\s*)?\(?\s*(?:(?:da )?(?:bi )?huy(?: roi)?|(?:meeting )?(?:(?:was|is|has been) )?cancel(?:led|ed)?)\s*\)?[:.!]?$|not a new\b|for (?:reference|illustration)\b)/.test(read(line));
  // A notice-wide qualification is not scoped to whichever row happens to be
  // nearest after OCR line grouping. Keep it attached to every proposed action.
  const qualifiers=lines.filter(line=>!temporal(line)&&['unknown','ignore'].includes(classify(line).operation));
  const qualifierSet=new Set(qualifiers),qualification=qualifiers.map(line=>classify(line)).find(intent=>intent.operation==='ignore')||qualifiers.map(line=>classify(line))[0];
  let timetable=false,timetableRow='';
  const flush=()=>{if(current.length){const text=current.join('\n'),row=extract(text,{...options,timetableRow});timetableRow='';if(row){if(detailsOnly(text))row.title='';result.push(row)}current=[]}};
  for(const line of lines){
   // Only contiguous rows with separate cells under matching column names
   // describe a range. Two hours in ordinary prose still require review.
   if(!options.ocr&&/^(?:plan|title|name)\tdate\tstarts?\tends?$/i.test(line)){
    flush();timetable=true;continue;
   }
   if(timetable&&/^[^\t]+\t\d{4}-\d{2}-\d{2}\t\d{1,2}:\d{2}\t\d{1,2}:\d{2}$/.test(line)){
    flush();timetableRow=line;current=[line];flush();continue;
   }
   timetable=false;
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
 const api={classify,extract,extractAll,withOcrEvidence,OCR_REVIEW_THRESHOLD,fold,read,timeText,clocks,dateChoice,invalidMinutes,durationNumber,weekdayDelta,WEEKDAY,RELATIVE,PART,ENGLISH_PART,CLOCK,operations};if(typeof module==='object')module.exports=api;else root.FriSourceIntent=api;
})(typeof window==='undefined'?globalThis:window);
