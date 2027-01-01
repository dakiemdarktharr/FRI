(function(root){
 'use strict';
 const MAX_BYTES=8*1024*1024;
 const clone=value=>JSON.parse(JSON.stringify(value));
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
 const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(+new Date(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
 const time=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
 function validate(state){
  if(!object(state)||state.version!==1||!Array.isArray(state.tasks)||state.tasks.length>10000||!object(state.settings))throw Error('Invalid calendar');
  let nodes=0;const visited=new Set();
  const walk=(value,depth=0)=>{
   if(++nodes>300000||depth>32)throw Error('Calendar is too complex');
   if(typeof value==='number'&&!Number.isFinite(value))throw Error('Invalid calendar number');
   if(['function','symbol','bigint','undefined'].includes(typeof value))throw Error('Invalid calendar value');
   if(value&&typeof value==='object'){
    if(visited.has(value))throw Error('Invalid circular calendar');visited.add(value);
    for(const key of Object.keys(value)){if(['__proto__','constructor','prototype'].includes(key))throw Error('Invalid calendar field');walk(value[key],depth+1)}
    visited.delete(value);
   }
  };
  walk(state);if(new TextEncoder().encode(JSON.stringify(state)).length>MAX_BYTES)throw Error('Calendar exceeds 8 MB');
  const ids=new Set();
  for(const task of state.tasks){
   if(!object(task)||typeof task.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(task.id)||ids.has(task.id)||typeof task.title!=='string'||!task.title.trim()||task.title.length>160||!date(task.date)||!time(task.time)||!Number.isInteger(task.duration)||task.duration<0||task.duration>1440)throw Error('Invalid appointment');
   if(task.kind!==undefined&&!['schedule','deadline'].includes(task.kind))throw Error('Invalid appointment kind');
   if(task.kind==='deadline'&&task.duration!==0)throw Error('Invalid deadline');
   const [hour,minute]=task.time.split(':').map(Number);if(hour*60+minute+task.duration>1440)throw Error('Appointment crosses midnight');
   if(task.allDay===true&&(task.time!=='00:00'||task.duration!==1440))throw Error('Invalid all-day appointment');
   if(task.flexibleUntil!==undefined&&!time(task.flexibleUntil))throw Error('Invalid flexible time limit');
   for(const [key,max] of [['category',35],['location',200],['notes',2000]])if(typeof task[key]!=='string'||task[key].length>max)throw Error('Invalid appointment details');
   if(task.done!==undefined&&typeof task.done!=='boolean')throw Error('Invalid appointment completion');
   ids.add(task.id);
  }
  for(const key of ['tabs','finished'])if(state[key]!==undefined&&(!Array.isArray(state[key])||!state[key].every(date)))throw Error('Invalid calendar dates');
  if(state.active!==undefined&&!date(state.active))throw Error('Invalid active date');
  for(const key of ['drafts','collections','widgets','importQueue','sourceHistory'])if(state[key]!==undefined&&!Array.isArray(state[key]))throw Error('Invalid calendar collection');
  if(state.collections!==undefined&&!state.collections.every(v=>typeof v==='string'&&v.length<=100))throw Error('Invalid categories');
  if(state.widgets!==undefined&&!state.widgets.every(v=>typeof v==='string'&&v.length<=100))throw Error('Invalid widgets');
  return clone(state);
 }
 function conflict(){const error=Error('Calendar changed in another window. Review the latest version before saving this change.');error.code='FRI_STALE_STATE';return error}
 // Three-way field merge keeps unrelated changes, but never silently replaces
 // a concurrently edited field or deletes an appointment edited elsewhere.
 function merge(current,base,next,replace=false){
  next=validate(next);if(!current){if(base)throw conflict();return next}current=validate(current);
  if(!base)throw conflict();base=validate(base);
  // A whole-calendar restore must replace exactly what was reviewed.
  if(replace){if(!same(current,base))throw conflict();return next}
  const result=clone(current);
  const applyFields=(target,before,after,latest)=>{
   for(const key of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){
    if(same(before?.[key],after?.[key]))continue;
    if(!same(latest?.[key],before?.[key])&&!same(latest?.[key],after?.[key]))throw conflict();
    if(Object.hasOwn(after,key))target[key]=clone(after[key]);else delete target[key];
   }
  };
  for(const key of new Set([...Object.keys(base),...Object.keys(next)])){
   if(key==='tasks')continue;
   if(key==='settings'){applyFields(result.settings,base.settings,next.settings,current.settings);continue}
   if(same(base[key],next[key]))continue;
   // View location is not a calendar decision. Merge tab additions/removals so
   // navigation in one window does not discard another window's open tabs.
   if(key==='active'){result.active=next.active;continue}
   if(key==='widgets'&&Array.isArray(next.widgets)&&same(current.widgets,base.widgets)){result.widgets=clone(next.widgets);continue}
   if(['tabs','finished','collections','widgets'].includes(key)&&Array.isArray(base[key])&&Array.isArray(next[key])&&Array.isArray(current[key])){result[key]=[...new Set([...current[key].filter(v=>!base[key].includes(v)||next[key].includes(v)),...next[key].filter(v=>!base[key].includes(v))])];continue}
   if(!same(current[key],base[key])&&!same(current[key],next[key]))throw conflict();
   if(Object.hasOwn(next,key))result[key]=clone(next[key]);else delete result[key];
  }
  const old=new Map(base.tasks.map(t=>[t.id,t])),incoming=new Map(next.tasks.map(t=>[t.id,t])),live=new Map(current.tasks.map(t=>[t.id,t]));
  result.tasks=result.tasks.filter(task=>{
   if(!old.has(task.id)||incoming.has(task.id))return true;
   if(!same(task,old.get(task.id)))throw conflict();return false;
  });
  for(const task of next.tasks){
   const before=old.get(task.id),existing=result.tasks.find(t=>t.id===task.id);
   if(!before){if(existing&&!same(existing,task))throw conflict();if(!existing)result.tasks.push(clone(task));continue}
   if(!existing){if(!same(task,before))throw conflict();continue}
   // The day and clock describe one choice, just as in the calendar editor.
   const when=t=>[t.kind||'schedule',t.date,t.time,t.duration,!!t.allDay];
   const prior=when(before),mine=when(task),theirs=when(existing);
   if(!same(mine,prior)&&!same(theirs,prior)&&!same(mine,theirs))throw conflict();
   applyFields(existing,before,task,live.get(task.id));
  }
  return validate(result);
 }
 const api={validate,merge,clone,same,date,time,MAX_BYTES};
 if(typeof module==='object')module.exports=api;else root.FriState=api;
})(typeof window==='undefined'?globalThis:window);
