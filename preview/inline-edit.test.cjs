'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),Core=require('./inline-capture.cjs');
const now='2026-12-03T09:00:00+07:00';
const parse=text=>Core.analyzeEdit(text,{caret:text.length,typed:true,now});
test('typed EN/VI: event clause only, with title before or after temporal words',()=>{
 for(const clause of ['Hẹn họp thiết kế ngày mai lúc 15h30','Meet design team tomorrow at 3 pm','thứ 2 làm tiếp bài này']){
  const prefix='Nội dung trước không phải lịch. ',text=prefix+clause;
  const p=parse(text);assert.ok(p,clause);assert.equal(p.text,clause);assert.deepEqual(p.sourceSpan,{start:prefix.length,end:text.length});assert.ok(p.date);
 }
});
test('raw UTF-16 range remains exact with emoji, NFD Vietnamese, NBSP and CRLF',()=>{
 const clause='Hẹn họp thiết kế ngày 09/12/2026 lúc 15h30'.normalize('NFD'),prefix='👋 Chào bạn!\r\n\u00a0';
 const text=prefix+clause,p=parse(text);assert.ok(p);assert.equal(text.slice(p.sourceSpan.start,p.sourceSpan.end),clause);assert.equal(p.title,'họp thiết kế');
});
test('edited sentence never borrows a date from history or unrelated suffix',()=>{
 const first='Hẹn họp ngày 09/12/2026 lúc 15h30',text=first+'. Gửi ảnh cho tôi';
 assert.equal(parse(text),null);
 const p=Core.analyzeEdit(text,{caret:first.length,change:{start:5,end:8}});assert.equal(p.text,first);assert.equal(p.sourceSpan.end,first.length);
});

test('native lone CR and Unicode paragraph breaks isolate the newly edited appointment',()=>{
 const old='Hẹn họp nhóm ngày 15/12/2026 lúc 14h30',clause='Hẹn học nhóm ngày 16/12/2026 lúc 10h30';
 for(const newline of ['\r','\n','\r\n','\u2028','\u2029']){
  const prefix=old+newline,text=prefix+clause,p=parse(text);assert.ok(p,JSON.stringify(newline));
  assert.equal(p.text,clause);assert.equal(p.date,'2026-12-16');assert.equal(p.time,'10:30');assert.deepEqual(p.sourceSpan,{start:prefix.length,end:text.length});
 }
});
test('negative, conditional, quoted, historical, uncertain and multiple events are withheld',()=>{
 for(const text of ['Không có lịch hẹn ngày mai 10h','Hủy hẹn họp ngày mai lúc 10h','Nếu họp ngày mai lúc 10h thì tôi sẽ đi','Ví dụ hẹn họp ngày mai 10h','"Hẹn họp ngày mai 10h"','Hôm qua đã họp lúc 10h','Có thể họp ngày mai 10h','Thời gian là gì ngày mai','Hẹn họp ngày mai 10h và call team lúc 11h'])assert.equal(parse(text),null,text);
});
test('greeting trimming and punctuation use original offsets',()=>{
 const text='Chào, hẹn họp ngày 09/12/2026 lúc 15h30.';const p=parse(text);assert.ok(p);assert.equal(p.text,'hẹn họp ngày 09/12/2026 lúc 15h30');assert.equal(text.slice(p.sourceSpan.start,p.sourceSpan.end),p.text);
});
test('tracker requires changed editable control, settled composition, matching caret and freshness',()=>{
 const tracker=Core.createEditTracker(),base={controlId:'one',text:'',editable:true,caret:0};
 assert.equal(tracker.observe(base,0),null);
 const typed={...base,text:'Hẹn họp ngày 09/12/2026 lúc 15h30',caret:31};typed.caret=typed.text.length;
 assert.equal(tracker.observe(typed,100),null);assert.equal(tracker.observe(typed,500),null);
 assert.equal(tracker.observe({...typed,composing:true},900),null);assert.ok(tracker.observe(typed,1000));
 assert.equal(tracker.observe(typed,31000),null);assert.equal(tracker.observe({...typed,controlId:'two'},32000),null);
 assert.equal(tracker.observe({...typed,sensitive:true},33000),null);assert.equal(tracker.observe(typed,34000),null);
});
test('native edits do not silently date a pasted old relative message',()=>{
 const tracker=Core.createEditTracker(),blank={controlId:'draft',text:'',caret:0,editable:true};tracker.observe(blank,0);
 const sample={...blank,text:'Hẹn họp ngày mai 10h'};sample.caret=sample.text.length;tracker.observe(sample,100);
 const p=tracker.observe(sample,1000);assert.ok(p);assert.equal(p.date,'');assert.equal(p.relativeDateUnresolved,true);
 assert.equal(Core.analyzeEdit(sample.text,{caret:-1}),null);
});
