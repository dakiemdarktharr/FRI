'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {clone,validate,merge}=require('./calendar-state.cjs');
function createStore(directory,crypto){
 const file=path.join(directory,'calendar.v1.encrypted');let state=null,revision=0,queue=Promise.resolve(),lastOperation=queue,initialized=false;
 async function write(bytes,keepPrevious=true){
  const temp=file+'.'+randomUUID()+'.pending';let handle;
  try{
   handle=await fs.open(temp,'wx',0o600);await handle.writeFile(bytes);await handle.sync();await handle.close();handle=null;
   if(keepPrevious){
    const previous=file+'.previous',staged=previous+'.'+randomUUID()+'.pending';
    try{await fs.copyFile(file,staged);const previousHandle=await fs.open(staged,'r+');try{await previousHandle.sync()}finally{await previousHandle.close()}await fs.rename(staged,previous)}catch(error){await fs.unlink(staged).catch(()=>{});if(error.code!=='ENOENT')throw error}
   }
   await fs.rename(temp,file);
   // Some platforms do not permit opening/fsyncing a directory. The encrypted
   // file has already been flushed; Windows recovery also retains .previous.
   if(process.platform!=='win32'){let directoryHandle;try{directoryHandle=await fs.open(directory,'r');await directoryHandle.sync()}finally{await directoryHandle?.close()}}
  }finally{await handle?.close();await fs.unlink(temp).catch(()=>{})}
 }
 const assertReady=()=>{if(!initialized)throw Error('Calendar has not been opened safely. Saved data has not been overwritten.')};
 function enqueue(update){
  const operation=queue.then(async()=>{assertReady();const updated=validate(update(state&&clone(state))),data=await crypto.encryptStringAsync(JSON.stringify({state:updated,revision:revision+1}));await write(data);state=updated;revision++;return {state:clone(state),revision}});
  lastOperation=operation;queue=operation.catch(()=>{});return operation;
 }
 return {
  async init(){
   if(initialized)return this.read();await fs.mkdir(directory,{recursive:true});
   if(!await crypto.isAsyncEncryptionAvailable())throw Error('Secure storage is unavailable. Unlock your system keychain and reopen FRI.');
   try{
    let bytes;
    try{bytes=await fs.readFile(file)}catch(error){
     if(error.code!=='ENOENT')throw error;
     const names=await fs.readdir(directory);if(names.some(name=>name.startsWith('calendar.v1.encrypted.')&&(name.endsWith('.pending')||name.endsWith('.previous'))))throw Error('Incomplete calendar write requires recovery');
    }
    if(bytes){const decrypted=await crypto.decryptStringAsync(bytes),data=JSON.parse(decrypted.result),loaded=validate(data.state);if(!Number.isSafeInteger(data.revision??0)||(data.revision??0)<0)throw Error('Invalid calendar revision');
     // Validate before rotating encryption, so an invalid decrypted document
     // can never replace the original evidence or previous good revision.
     if(decrypted.shouldReEncrypt)await write(await crypto.encryptStringAsync(decrypted.result));state=loaded;revision=data.revision||0;
    }
    initialized=true;
   }catch{throw Error('Your calendar could not be unlocked. It has not been overwritten. Keep the encrypted files for recovery.');}
   return this.read();
  },
  read(){return {state:state&&clone(state),revision}},
  commit(base,next){let before,after;try{before=base&&validate(base);after=validate(next)}catch(error){return Promise.reject(error)}return enqueue(current=>merge(current,before,after))},
  // Recompute an action against the latest state inside the same write queue.
  // A calendar edit queued before Day cannot be overwritten by a stale suggestion.
  transaction(update){return enqueue(update)},
  settled(){return lastOperation}
 };
}
module.exports={createStore,validate,merge};
