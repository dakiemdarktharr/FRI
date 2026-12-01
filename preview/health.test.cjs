const {test}=require('node:test'),assert=require('node:assert/strict'),Health=require('./health.cjs');
test('diagnostics drop unapproved fields and messages, retain fixed events and tolerate quota',()=>{
 const privateText='private calendar / token secret';let stored=JSON.stringify([{code:'save-failed',at:'2026-12-02T00:00:00Z',message:privateText},{code:privateText,at:'2026-12-02T00:00:00Z'}]);
 const health=Health.create({getItem:()=>stored,setItem:(_,v)=>{stored=v}});health.record(privateText);health.record('source-failed',privateText);
 const report=health.report({platform:'web',online:true,content:privateText});assert.equal(report.events.length,2);assert(!JSON.stringify(report).includes(privateText));assert(!stored.includes(privateText));
 const broken=Health.create({getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('quota')}});assert.doesNotThrow(()=>broken.record('save-failed'));assert.equal(broken.report().events.length,1);
});
