(function(root){
 'use strict';
 const codes=new Set(['app-open','load-failed','save-failed','source-failed','source-cancelled','unexpected-error']);
 function create(storage){
  const key='fri-health-v1';let events=[];
  try{const saved=JSON.parse(storage?.getItem(key)||'[]');if(Array.isArray(saved))events=saved.filter(e=>codes.has(e?.code)&&typeof e.at==='string'&&!isNaN(Date.parse(e.at))).map(e=>({code:e.code,at:new Date(e.at).toISOString()})).slice(-30)}catch{}
  function record(code){if(!codes.has(code))return;events.push({code,at:new Date().toISOString()});events=events.slice(-30);try{storage?.setItem(key,JSON.stringify(events))}catch{}}
  function report(environment={}){return {format:'fri-health',version:1,createdAt:new Date().toISOString(),platform:['web','desktop','preview'].includes(environment.platform)?environment.platform:'unknown',online:environment.online===true,indexedDB:environment.indexedDB===true,wasm:environment.wasm===true,worker:environment.worker===true,events:events.map(e=>({...e})),privacy:'Only fixed error codes and timestamps. No calendar text, source URLs, account identifiers, cookies or network transmission.'}}
  return {record,report};
 }
 const api={create};if(typeof module==='object'&&module.exports)module.exports=api;else root.FriHealth=api;
})(typeof globalThis==='object'?globalThis:this);
