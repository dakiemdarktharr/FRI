'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),Core=require('./inline-capture.cjs'),Intent=require('./source-intent.cjs');
const corpus=require('../tests/fixtures/day-message-corpus.json');
const variants=[s=>s,s=>'Thông tin trước. '+s,s=>'👋\r\n'+s,s=>s.normalize('NFD'),s=>s.toUpperCase(),s=>s.replace(/ /g,'\u00a0')];
for(const [text,title,date,time,duration=30] of corpus.positive)for(const [index,variant] of variants.entries())test('chat positive '+text+' variant '+index,()=>{
 const value=variant(text),p=Core.analyzeEdit(value,{caret:value.length,typed:true,now:corpus.reference});assert.ok(p);
 assert.equal(Intent.fold(p.title),Intent.fold(title));assert.equal(p.date,date);assert.equal(p.time,time);assert.equal(p.duration,duration);
 assert.equal(value.slice(p.sourceSpan.start,p.sourceSpan.end).normalize('NFC').replace(/\u00a0/g,' '),index===4?text.toUpperCase():text);
});
for(const text of corpus.negative)for(const prefix of ['','Thông tin trước. '])test('chat withheld '+prefix+text,()=>{const value=prefix+text;assert.equal(Core.analyzeEdit(value,{caret:value.length,typed:true,now:corpus.reference}),null)});
test('yearless dates require an observed/source timestamp and invalid dates/clocks stay blank',()=>{
 for(const text of ['Appointment on Dec 18 at 10:00','Hẹn họp ngày 18/12 lúc 10:00'])assert.equal(Core.analyze(text).date,'');
 for(const [text,field] of [['Meeting on 31/02/2026 at 10am','date'],['Meeting on 18/12/2026 at 25h','time'],['Meet tomorrow at 13pm','time']])assert.equal(Core.analyze(text,{typed:true,now:corpus.reference})[field],'');
});
test('fast native debounce still waits for settled input and defers composing text',()=>{
 const tracker=Core.createEditTracker({delay:300}),base={controlId:'one',text:'',editable:true,caret:0};tracker.observe(base,0);
 const sample={...base,text:'Meet team tomorrow at 10am'};sample.caret=sample.text.length;tracker.observe(sample,100);
 assert.equal(tracker.observe(sample,399),null);assert.equal(tracker.observe({...sample,composing:true},400),null);assert.ok(tracker.observe(sample,400));
});
test('identical rich-composer revisions re-arm only an already edited draft',()=>{
 const tracker=Core.createEditTracker({delay:300}),base={controlId:'chat',revision:'a',text:'',editable:true,caret:0};tracker.observe(base,0);
 const sample={...base,revision:'b',text:'Meet team tomorrow at 10am'};sample.caret=sample.text.length;
 tracker.observe(sample,100);assert.ok(tracker.observe(sample,500));
 const repeated={...sample,revision:'c'};assert.equal(tracker.observe(repeated,600),null);assert.ok(tracker.observe(repeated,1000));
 const afterPause={...repeated,revision:'d'};tracker.observe(afterPause,61000);assert.ok(tracker.observe(afterPause,61400).date,'whole identical re-entry keeps an explicit observed-date basis');
 tracker.reset();tracker.observe(sample,0);assert.equal(tracker.observe(repeated,100),null);assert.equal(tracker.observe(repeated,1000),null,'remounting an old baseline does not author it');
});
test('explicit named dates never claim a draft-relative date basis',()=>{
 const p=Core.analyze('Meeting on December 18, 2026 at 10am',{draftObservedAt:corpus.reference});assert.equal(p.date,'2026-12-18');assert.equal(p.dateBasis,'');assert.deepEqual(p.interpretationNotes,[]);
});
