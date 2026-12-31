export const dateKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const shiftDay=(day:string,n:number)=>{const d=new Date(`${day}T12:00:00`);d.setDate(d.getDate()+n);return dateKey(d)};
// Plan times are clock times in the plan's own zone. Counting them in UTC keeps the phone's clock changes out.
const utc=(local:string)=>Date.parse(`${local}Z`);
export const minutesBetween=(start:string,end:string)=>(utc(end)-utc(start))/60000;
export const addMinutes=(local:string,minutes:number)=>new Date(utc(local)+minutes*60000).toISOString().slice(0,16);
// A widget links to the day it was drawn on. After that day, or with a broken link, the feed starts today.
export const feedDay=(day:unknown,today=dateKey())=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&!Number.isNaN(utc(`${day}T12:00`))&&addMinutes(`${day}T12:00`,0).startsWith(day)&&day>today?day:today;
export function localTime(ms:number,zone:string){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(ms);const p=(t:string)=>parts.find(i=>i.type===t)?.value;return `${p('year')}-${p('month')}-${p('day')}T${p('hour')}:${p('minute')}`}
// The app is in English, so its dates are too. Only the 12 or 24 hour clock follows the device.
export const hours=(format='system'):Intl.DateTimeFormatOptions=>(format==='system'?new Intl.DateTimeFormat(undefined,{hour:'numeric'}).resolvedOptions().hour12!==false:format==='12h')?{hour12:true}:{hourCycle:'h23'};
export const clockTime=(ms:number,format='system')=>new Intl.DateTimeFormat('en',{hour:'numeric',minute:'2-digit',...hours(format)}).format(ms);
export const dateTime=(ms:number,zone:string,format='system')=>new Intl.DateTimeFormat('en',{timeZone:zone,dateStyle:'medium',timeStyle:'short',...hours(format)}).format(ms);
