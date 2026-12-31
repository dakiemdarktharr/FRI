(function(root){
 'use strict';
 const State=typeof module==='object'?require('../desktop/calendar-state.cjs'):root.FriState;
 const canonical=value=>value===null||typeof value!=='object'?JSON.stringify(value):Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
 async function digest(value){
  const crypto=typeof module==='object'?require('node:crypto').webcrypto:root.crypto;
  if(!crypto?.subtle)throw Error('Secure backup verification is unavailable. Open FRI over HTTPS or localhost.');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value)));
  return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');
 }
 // State.validate accepts any JSON in the fields below, but the interface builds
 // markup, styles and lists from them. Keep what FRI writes and leave out the rest.
 const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
 const image=value=>typeof value==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
 // A draft may still miss its title, date or time.
 const draft=value=>{try{State.validate({version:1,settings:{},tasks:[{...value,title:typeof value.title==='string'&&value.title.length<=160?'-':null,date:value.date||'2000-01-01',time:value.time||'00:00'}]});return true}catch{return false}};
 function clean(input){
  const state=State.clone(input),settings=state.settings;let dropped=false;
  const list=(target,key,valid)=>{if(target[key]===undefined||target[key]===null)return;const kept=Array.isArray(target[key])?target[key].filter(valid):[];if(kept.length!==target[key].length)dropped=true;target[key]=kept};
  const field=(key,valid)=>{if(settings[key]!==undefined&&settings[key]!==null&&!valid(settings[key])){delete settings[key];dropped=true}};
  list(state,'widgets',v=>/^[a-z][a-z0-9-]*$/.test(v));
  list(state,'drafts',draft);
  list(state,'importQueue',v=>object(v)&&Array.isArray(v.rows)&&v.rows.every(object));
  list(state,'importCache',v=>object(v)&&Array.isArray(v.rows)&&v.rows.every(object)&&Array.isArray(v.warnings));
  list(state,'sourceLibrary',object);list(state,'sourceHistory',object);
  list(settings,'dayDismissed',v=>typeof v==='string');
  list(settings,'desktopWidgets',v=>object(v)&&['x','y','width','height'].every(k=>Number.isFinite(v[k])));
  field('image',v=>v===''||image(v));
  field('weather',v=>object(v)&&typeof v.city==='string');
  field('activity',v=>object(v)&&Number.isFinite(v.steps));
  return {state,warnings:dropped?['Một số mục không đúng định dạng trong bản sao lưu đã được bỏ qua.']:[]};
 }
 async function create(state,{now=new Date()}={}){
  const data={format:'fri-backup',schema:2,createdAt:new Date(now).toISOString(),state:State.validate(state)};
  return {...data,integrity:{algorithm:'SHA-256',value:await digest(data)}};
 }
 async function parse(input){
  let data;
  if(typeof input==='string'){
   // Earlier versions wrote indented files, so the text may be larger than the
   // calendar in it. State.validate still limits the calendar itself to 8 MB.
   if(new TextEncoder().encode(input).length>2*State.MAX_BYTES)throw Error('Backup exceeds 16 MB');
   try{data=JSON.parse(input)}catch{throw Error('Backup is not valid JSON')}
  }else data=input;
  if(!data||data.format!=='fri-backup'||![1,2].includes(data.schema))throw Error('Unsupported FRI backup version');
  const state=State.validate(data.state),safe=clean(state);
  if(data.schema===1)return {state:safe.state,legacy:true,warnings:['Đây là bản sao lưu phiên bản cũ, chưa có mã kiểm tra toàn vẹn. Hãy kiểm tra lịch trước khi khôi phục.',...safe.warnings]};
  if(typeof data.createdAt!=='string'||!Number.isFinite(Date.parse(data.createdAt))||data.integrity?.algorithm!=='SHA-256'||!/^[a-f0-9]{64}$/.test(data.integrity?.value||''))throw Error('Backup has no valid integrity record');
  const expected=await digest({format:data.format,schema:data.schema,createdAt:data.createdAt,state});
  if(expected!==data.integrity.value)throw Error('Backup integrity check failed. The file was changed or damaged.');
  return {state:safe.state,legacy:false,warnings:safe.warnings};
 }
 const api={create,parse,canonical,digest,image};if(typeof module==='object')module.exports=api;else root.FriBackup=api;
})(typeof window==='undefined'?globalThis:window);
