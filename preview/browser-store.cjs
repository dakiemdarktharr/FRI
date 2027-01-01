(function(root){
 'use strict';
 const State=typeof module==='object'?require('../desktop/calendar-state.cjs'):root.FriState;
 // Reading window.localStorage throws when the browser blocks site data.
 function siteStorage(){try{return root.localStorage}catch(error){const deny=()=>{throw error};return {blocked:true,getItem:deny,setItem:deny}}}
 function siteDatabase(){try{return root.indexedDB}catch{return null}}
 // Keeps the calendar in this page only, for a browser that blocks every store.
 function temporary(){
  let state=null,last=Promise.resolve();
  const run=update=>{last=Promise.resolve().then(()=>{state=State.validate(update(state&&State.clone(state)));return {state:State.clone(state),revision:0}});return last};
  return {loadState:async()=>({state:state&&State.clone(state),revision:0}),saveState:(base,next,replace=false)=>run(current=>State.merge(current,base,next,replace)),transaction:run,settled:()=>last,onState:()=>()=>{}};
 }
 function create({name='fri-calendar-v2',key='fri-web-calendar-v1',indexedDB=siteDatabase(),storage=siteStorage(),BroadcastChannel=root.BroadcastChannel}={}){
  let database=null,opening=null,initialized=false,lost=false,lastOperation=Promise.resolve(),queue=Promise.resolve(),closed=false;
  const listeners=new Set(),migrationKey=key+'-migrated-v2',channel=BroadcastChannel?new BroadcastChannel(name):null;
  let mirrorError=false;
  function open(){
   if(closed)return Promise.reject(Error('Calendar storage is closed'));if(database)return Promise.resolve(database);if(opening)return opening;
   opening=new Promise((resolve,reject)=>{
    if(!indexedDB){reject(Error('This browser cannot open reliable calendar storage. Export your data and use a supported browser.'));return}
    const request=indexedDB.open(name,1);let complete=false;
    const timer=setTimeout(()=>{complete=true;reject(Error('Another tab is blocking the calendar upgrade. Close older FRI tabs and retry.'))},10000);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('calendar'))request.result.createObjectStore('calendar')};
    request.onerror=()=>{clearTimeout(timer);reject(Error('Calendar storage could not be opened. Existing data has not been replaced.'))};
    request.onsuccess=()=>{clearTimeout(timer);if(complete||closed){request.result.close();return}database=request.result;database.onversionchange=()=>{database.close();database=null;initialized=false};database.onclose=()=>{database=null}; // the browser may drop the connection; the next operation opens a new one
     resolve(database)};
   });return opening.finally(()=>{opening=null});
  }
  function envelope(value){
   if(!value||value.schema!==1||!Number.isSafeInteger(value.revision)||value.revision<0)throw Error('Saved calendar could not be validated. It has not been replaced.');
   return {state:State.validate(value.state),revision:value.revision};
  }
  function inTransaction(database,mode,mutate){
   return new Promise((resolve,reject)=>{
    let transaction;
    try{transaction=database.transaction('calendar',mode,{durability:'strict'})}catch{transaction=database.transaction('calendar',mode)}
    const store=transaction.objectStore('calendar'),request=store.get('current');let result,failure;
    request.onsuccess=()=>{try{result=mutate(request.result,store)}catch(error){failure=error;transaction.abort()}};
    transaction.oncomplete=()=>resolve(result);
    transaction.onabort=transaction.onerror=()=>reject(failure||Error(transaction.error?.name==='QuotaExceededError'?'Browser storage is full. Export a backup before closing FRI.':'Calendar could not be saved. Your previous saved version is intact.'));
   });
  }
  function mirror(result){
   if(!storage||!result.state)return;
   // Compatibility/read-only diagnostic copy. This is never used to recover
   // an invalid IndexedDB record, and a mirror quota error cannot undo a save.
   try{storage.setItem(key,JSON.stringify(result.state));storage.setItem(migrationKey,'1');mirrorError=false}catch{mirrorError=true}
  }
  async function read(){const db=await open();return inTransaction(db,'readonly',value=>value?envelope(value):{state:null,revision:0})}
  async function notify(){try{const result=await read();for(const listener of listeners)listener(State.clone(result))}catch(error){for(const listener of listeners)listener({error:error.message})}}
  if(channel)channel.onmessage=()=>{if(initialized&&!closed)void notify()};
  async function loadState(){
   const db=await open();
   const result=await inTransaction(db,'readwrite',(value,store)=>{
    if(value)return envelope(value);
    let previous=null,migrated=false;
    try{previous=storage?.getItem(key);migrated=storage?.getItem(migrationKey)==='1'}catch{throw Error('Legacy calendar storage could not be read safely. No saved data was changed.')}
    if(migrated){lost=true;throw Object.assign(Error('The migrated calendar database is missing. Restore a verified backup; the diagnostic copy has not replaced your calendar.'),{code:'FRI_DATABASE_MISSING'})}
    if(previous!==null){
     let state;try{state=State.validate(JSON.parse(previous))}catch{throw Error('Your previous browser calendar is invalid. It has not been replaced. Export the original data for recovery.')}
     const result={state,revision:1};store.put({schema:1,...result},'current');return result;
    }
    return {state:null,revision:0};
   });initialized=true;mirror(result);return State.clone(result);
  }
  // The one way to begin again after loadState reported a missing database: with a
  // calendar the person restored themselves, and never over a record that exists.
  function startFrom(input){
   let state;try{if(!lost)throw Error('The calendar database is not missing. Nothing has been replaced.');state=State.validate(input)}catch(error){return Promise.reject(error)}
   const operation=queue.then(async()=>{
    const db=await open(),result=await inTransaction(db,'readwrite',(record,store)=>{
     if(record)throw Object.assign(Error('This browser already has a calendar. It has not been replaced.'),{code:'FRI_STALE_STATE'});
     const first={state,revision:1};store.put({schema:1,...first},'current');return first;
    });lost=false;initialized=true;mirror(result);channel?.postMessage({revision:result.revision});return State.clone(result);
   });lastOperation=operation;queue=operation.catch(()=>{});return operation;
  }
  function enqueue(update){
   const operation=queue.then(async()=>{
    if(!initialized)throw Error('Calendar has not been opened safely. Existing data has not been overwritten.');
    const db=await open(),result=await inTransaction(db,'readwrite',(record,store)=>{
     const current=record?envelope(record):{state:null,revision:0},state=State.validate(update(current.state&&State.clone(current.state))),next={state,revision:current.revision+1};store.put({schema:1,...next},'current');return next;
    });mirror(result);channel?.postMessage({revision:result.revision});return State.clone(result);
   });lastOperation=operation;queue=operation.catch(()=>{});return operation;
  }
  return {
   loadState:()=>loadState().catch(error=>{throw storage?.blocked?Object.assign(Error(error.message),{code:'FRI_STORAGE_BLOCKED'}):error}),
   saveState(base,next,replace=false){let before,after;try{before=base&&State.validate(base);after=State.validate(next)}catch(error){return Promise.reject(error)}return enqueue(current=>State.merge(current,before,after,replace))},
   transaction(update){return enqueue(update)},
   startFrom,
   settled(){return lastOperation},
   onState(callback){listeners.add(callback);return()=>listeners.delete(callback)},
   async refresh(){if(!initialized)throw Error('Calendar is not open');return read()},
   health(){return {storage:'indexeddb',mirrorAvailable:!mirrorError,initialized}},
   close(){closed=true;initialized=false;database?.close();database=null;channel?.close();listeners.clear()}
  };
 }
 const api={create,temporary};if(typeof module==='object')module.exports=api;else root.FriBrowserStore=api;
})(typeof window==='undefined'?globalThis:window);
