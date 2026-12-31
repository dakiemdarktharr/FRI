'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{createHash,randomUUID}=require('node:crypto');
const receiptKey=task=>createHash('sha256').update([task.eventIdentity||task.id,task.date,task.time].join('|')).digest('hex');
function createReminderLedger({directory,crypto}){
 const file=path.join(directory,'reminders.v1.encrypted');let receipts=null,initializing=null,queue=Promise.resolve();
 async function init(){
  if(receipts)return;if(initializing)return initializing;
  initializing=(async()=>{
   await fs.mkdir(directory,{recursive:true});if(!await crypto.isAsyncEncryptionAvailable())throw Error('Reminder receipts could not be unlocked. No reminders were sent.');
   let bytes;try{bytes=await fs.readFile(file)}catch(error){if(error.code!=='ENOENT')throw error;const names=await fs.readdir(directory);if(names.some(name=>name.startsWith('reminders.v1.encrypted.')&&name.endsWith('.pending')))throw Error('Incomplete reminder receipt requires recovery')}
   if(!bytes){receipts={};return}
   let data;try{data=JSON.parse((await crypto.decryptStringAsync(bytes)).result)}catch{throw Error('Reminder receipts are unreadable. They have not been replaced.')}
   if(data?.version!==1||!data.receipts||typeof data.receipts!=='object'||Array.isArray(data.receipts)||Object.keys(data.receipts).length>30000)throw Error('Reminder receipts are invalid. They have not been replaced.');
   for(const [key,value] of Object.entries(data.receipts))if(!/^[a-f0-9]{64}$/.test(key)||!Number.isFinite(value?.claimedAt)||!Number.isFinite(value?.scheduledAt))throw Error('Reminder receipt is invalid. It has not been replaced.');
   receipts=data.receipts;
  })();try{await initializing}finally{initializing=null}
 }
 async function write(next){
  const bytes=await crypto.encryptStringAsync(JSON.stringify({version:1,receipts:next})),temporary=file+'.'+randomUUID()+'.pending';let handle;
  try{handle=await fs.open(temporary,'wx',0o600);await handle.writeFile(bytes);await handle.sync();await handle.close();handle=null;await fs.rename(temporary,file)}finally{await handle?.close();await fs.unlink(temporary).catch(()=>{})}
 }
 return {
  init,
  claim(task,now){const operation=queue.then(async()=>{await init();const key=receiptKey(task);if(receipts[key])return false;const next=Object.fromEntries(Object.entries(receipts).filter(([,value])=>value.claimedAt>now-31*86400000));if(Object.keys(next).length>=30000)throw Error('Reminder receipt limit reached. Export calendar reminders for recovery.');next[key]={claimedAt:now,scheduledAt:new Date(task.date+'T'+task.time+':00').getTime()};await write(next);receipts=next;return true});queue=operation.catch(()=>{});return operation}
 };
}
function createReminderService({store,ledger,supported,notify,blocked=()=>{},now=()=>Date.now(),intervalMs=15000}){
 let stopped=false,running=false,lastError=null,attempted=0;let timer;
 // An all-day plan is stored as starting at 00:00. Nobody wants its notice at 23:55.
 const due=(task,clock)=>{const at=new Date(task.date+'T'+task.time+':00').getTime();return !task.done&&!task.allDay&&!task.cancelled&&task.status!=='cancelled'&&Number.isFinite(at)&&at-clock<=300000&&at-clock>=-60000};
 async function tick(){
  if(stopped||running)return;running=true;
  try{
   if(!supported())return;const state=store.read().state;if(!state?.settings?.reminders)return;
   for(const task of state.tasks.filter(task=>due(task,now()))){
    const current=store.read().state,latest=current?.tasks.find(item=>item.id===task.id);
    if(stopped||!current?.settings?.reminders||!latest||receiptKey(latest)!==receiptKey(task)||!due(latest,now()))continue;
    // Claim durably before asking the OS to show it. This prevents duplicate
    // attempts after a crash/relaunch; it cannot prove OS delivery. A crash
    // between claim and display may miss one reminder: calendar handoff is
    // the supported path for reminders while FRI is closed.
    if(!await ledger.claim(latest,now()))continue;
    const final=store.read().state,finalTask=final?.tasks.find(item=>item.id===task.id);
    if(stopped||!final?.settings?.reminders||!finalTask||receiptKey(finalTask)!==receiptKey(task)||!due(finalTask,now()))continue;
    notify(finalTask,final.settings);attempted++;lastError=null;
   }
  }catch{if(!lastError)try{blocked()}catch{}lastError='REMINDER_NOT_SENT'}finally{running=false}
 }
 return {tick,start(){if(timer||stopped)return;timer=setInterval(()=>void tick(),intervalMs);timer.unref?.();void tick()},stop(){stopped=true;clearInterval(timer)},status(){return {mode:'while-app-running',attempted,error:lastError,deliveryVerified:false}}};
}
module.exports={createReminderLedger,createReminderService,receiptKey};
