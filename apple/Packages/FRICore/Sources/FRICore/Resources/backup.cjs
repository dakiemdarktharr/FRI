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
 async function create(state,{now=new Date()}={}){
  const data={format:'fri-backup',schema:2,createdAt:new Date(now).toISOString(),state:State.validate(state)};
  return {...data,integrity:{algorithm:'SHA-256',value:await digest(data)}};
 }
 async function parse(input){
  let data;
  if(typeof input==='string'){
   if(new TextEncoder().encode(input).length>State.MAX_BYTES+4096)throw Error('Backup exceeds 8 MB');
   try{data=JSON.parse(input)}catch{throw Error('Backup is not valid JSON')}
  }else data=input;
  if(!data||data.format!=='fri-backup'||![1,2].includes(data.schema))throw Error('Unsupported FRI backup version');
  const state=State.validate(data.state);
  if(data.schema===1)return {state,legacy:true,warnings:['Đây là bản sao lưu phiên bản cũ, chưa có mã kiểm tra toàn vẹn. Hãy kiểm tra lịch trước khi khôi phục.']};
  if(typeof data.createdAt!=='string'||!Number.isFinite(Date.parse(data.createdAt))||data.integrity?.algorithm!=='SHA-256'||!/^[a-f0-9]{64}$/.test(data.integrity?.value||''))throw Error('Backup has no valid integrity record');
  const expected=await digest({format:data.format,schema:data.schema,createdAt:data.createdAt,state});
  if(expected!==data.integrity.value)throw Error('Backup integrity check failed. The file was changed or damaged.');
  return {state,legacy:false,warnings:[]};
 }
 const api={create,parse,canonical,digest};if(typeof module==='object')module.exports=api;else root.FriBackup=api;
})(typeof window==='undefined'?globalThis:window);
