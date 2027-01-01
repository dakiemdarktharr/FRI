(function(root){
 'use strict';
 const State=typeof module==='object'?require('../desktop/calendar-state.cjs'):root.FriState;
 const compact=date=>date.replace(/-/g,'');
 const text=value=>String(value||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r/g,'');
 const utc=value=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const nextDate=value=>{const date=new Date(value+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+1);return date.toISOString().slice(0,10)};
 const parts=(date,timezone)=>Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(date)).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
 function instant(date,time,timezone){
  // Derive the offsets around this wall-clock time, then round-trip each one.
  // Reject both missing and repeated DST times instead of silently choosing.
  const target=Date.parse(date+'T'+time+':00Z'),offsets=new Set();
  for(let hours=-48;hours<=48;hours+=6){const sample=target+hours*3600000,p=parts(sample,timezone),wall=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);offsets.add(wall-sample)}
  const matches=[];
  for(const offset of offsets){const candidate=target-offset,p=parts(candidate,timezone);if(`${p.year}-${p.month}-${p.day}`===date&&`${p.hour}:${p.minute}`===time)matches.push(candidate)}
  if(matches.length!==1)throw Object.assign(Error(matches.length?'Giờ này xuất hiện hai lần do đổi giờ mùa hè. Chọn giờ rõ ràng trước khi xuất lịch.':'Giờ này không tồn tại trong múi giờ đã chọn. Kiểm tra lại trước khi xuất lịch.'),{code:'FRI_AMBIGUOUS_TIME'});
  return matches[0];
 }
 // A plan is a stretch of clock time: 1:00 to 4:00 also ends at 4:00 on the day the clocks change.
 function finish(task,start,timezone){
  const [hours,minutes]=task.time.split(':').map(Number),total=hours*60+minutes+task.duration,pad=n=>String(n).padStart(2,'0');
  try{const end=instant(total>=1440?nextDate(task.date):task.date,pad(Math.floor(total/60)%24)+':'+pad(total%60),timezone);if(end>start)return end}catch{}
  return start+task.duration*60000; // that clock time is missing or happens twice
 }
 function fold(line){
  const lines=[];let current='',size=0;const encoder=new TextEncoder();
  for(const char of line){const bytes=encoder.encode(char).length;if(size+bytes>75){lines.push(current);current=' ';size=1}current+=char;size+=bytes}lines.push(current);return lines.join('\r\n');
 }
 async function exportCalendar(input,{timezone,reminderMinutes=null,now=new Date()}={}){
  const state=State.validate(input);timezone=timezone||state.settings.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone;
  try{new Intl.DateTimeFormat('en',{timeZone:timezone}).format()}catch{throw Error('Choose a valid calendar timezone')}
  if(reminderMinutes!==null&&(!Number.isInteger(reminderMinutes)||reminderMinutes<0||reminderMinutes>10080))throw Error('Choose a reminder between 0 and 10080 minutes');
  const at=utc(now),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FRI//Calendar handoff 1//VI','CALSCALE:GREGORIAN','X-WR-CALNAME:FRI','X-WR-TIMEZONE:'+timezone];
  let count=0;
  for(const task of [...state.tasks].sort((a,b)=>a.id.localeCompare(b.id))){
   if(task.cancelled===true||task.status==='cancelled')continue;
   let start=null;if(!task.allDay)try{start=instant(task.date,task.time,timezone)}catch(error){throw Object.assign(Error('“'+task.title+'” · '+task.date.split('-').reverse().join('/')+' '+task.time+': '+error.message),{code:error.code,planTitle:task.title,planDate:task.date,planTime:task.time})}
   lines.push('BEGIN:VEVENT','UID:fri-'+task.id+'@calendar.fri','DTSTAMP:'+at,'SUMMARY:'+text(task.title));
   if(task.allDay)lines.push('DTSTART;VALUE=DATE:'+compact(task.date),'DTEND;VALUE=DATE:'+compact(nextDate(task.date)));
   else{lines.push('DTSTART:'+utc(start));if(task.duration>0)lines.push('DTEND:'+utc(finish(task,start,timezone)))}
   lines.push('TRANSP:'+(task.kind==='deadline'?'TRANSPARENT':'OPAQUE'),'STATUS:CONFIRMED');
   if(task.location)lines.push('LOCATION:'+text(task.location));
   if(task.notes||task.kind==='deadline')lines.push('DESCRIPTION:'+text((task.kind==='deadline'?'Mốc hạn FRI.\n':'')+(task.notes||'')));
   // No alarm for a finished plan; one explicit alarm per exported appointment.
   if(reminderMinutes!==null&&task.done!==true)lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+reminderMinutes+'M','DESCRIPTION:'+text(task.title),'END:VALARM');
   lines.push('END:VEVENT');count++;
  }
  lines.push('END:VCALENDAR');
  return {text:lines.map(fold).join('\r\n')+'\r\n',count,timezone,warnings:['Tệp ICS là bản chuyển lịch thủ công, chưa phải đồng bộ hai chiều. Ứng dụng lịch nhận tệp quyết định việc nhập lại và gửi nhắc việc.']};
 }
 const api={exportCalendar,instant,fold};if(typeof module==='object')module.exports=api;else root.FriCalendarExport=api;
})(typeof window==='undefined'?globalThis:window);
