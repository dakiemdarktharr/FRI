/* global __dirname */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const src=path.join(__dirname,'../src'),dates=path.join(src,'lib/dates.ts');
const ask=(code,env={})=>JSON.parse(execFileSync(process.execPath,['-e',`const d=require(${JSON.stringify(dates)});console.log(JSON.stringify(${code}))`],{encoding:'utf8',env:{...process.env,NODE_NO_WARNINGS:'1',...env}}));
const plain=value=>typeof value==='string'?value.replace(/\s/g,' '):value;

test('moving a plan keeps its length when the clocks of the phone change that night',()=>{
 for(const TZ of ['America/New_York','Asia/Ho_Chi_Minh','UTC']){
  assert.deepEqual(ask("['2027-03-14T01:30','2027-03-14T02:30','2027-11-07T01:30'].map(t=>d.addMinutes(t,d.minutesBetween('2027-03-13T02:30','2027-03-13T03:30')))",{TZ}),['2027-03-14T02:30','2027-03-14T03:30','2027-11-07T02:30'],TZ);
  assert.equal(ask("d.addMinutes('2027-12-31T23:45',30)",{TZ}),'2028-01-01T00:15');
 }
});
test('the feed starts today for a link that is old or broken',()=>{
 assert.deepEqual(ask("['2027-03-14','2027-03-13','2027-03-20','2027-02-31','2027-3-20','abc','',undefined,['2027-03-20']].map(v=>d.feedDay(v,'2027-03-14'))"),['2027-03-14','2027-03-14','2027-03-20','2027-03-14','2027-03-14','2027-03-14','2027-03-14','2027-03-14','2027-03-14']);
});
test('dates are written in English and the clock follows the setting',()=>{
 const at=Date.UTC(2027,2,14,17,5),show=(format,device='vi-VN')=>ask(`(()=>{const F=Intl.DateTimeFormat;Intl.DateTimeFormat=function(locale,options){return new F(locale||'${device}',options)};return [d.clockTime(${at},'${format}'),d.dateTime(${at},'Asia/Ho_Chi_Minh','${format}')]})()`,{TZ:'Asia/Ho_Chi_Minh'}).map(plain);
 assert.deepEqual(show('12h'),['12:05 AM','Mar 15, 2027, 12:05 AM']);
 assert.deepEqual(show('24h'),['00:05','Mar 15, 2027, 00:05']);
 assert.deepEqual(show('system','en-US'),show('12h'));
 assert.deepEqual(show('system','vi-VN'),show('24h'));
});
test('screens never format a date in the language of the device',()=>{
 const files=fs.readdirSync(src,{recursive:true}).filter(name=>/\.tsx?$/.test(name));assert.ok(files.length>10);
 for(const name of files){const text=fs.readFileSync(path.join(src,name),'utf8');
  assert.doesNotMatch(text,/toLocale\w*String\((?:undefined|\))/,name);if(!name.endsWith('dates.ts'))assert.doesNotMatch(text,/new Intl\.DateTimeFormat\(undefined/,name);
  assert.doesNotMatch(text,/â€|Ã.|á»/,name+' has garbled characters')}
});
