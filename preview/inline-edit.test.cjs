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
test('new native draft prefills tomorrow with an explicit observation basis, never a fabricated authored date',()=>{
 const tracker=Core.createEditTracker(),at=Date.parse(now),blank={controlId:'draft',text:'',caret:0,editable:true};tracker.observe(blank,at);
 const sample={...blank,text:'ngày mai 10:00 hợp nhé'};sample.caret=sample.text.length;tracker.observe(sample,at+100);
 const p=tracker.observe(sample,at+1000);assert.ok(p);assert.equal(p.date,'2026-12-04');assert.equal(p.time,'10:00');assert.equal(p.title,'Họp');
 assert.equal(p.sourceTimestamp,'');assert.equal(p.dateBasis,'draft-observed');assert.equal(p.interpretationNotes.length,2);
 assert.equal(p.text,sample.text);assert.deepEqual(p.sourceSpan,{start:0,end:sample.text.length});assert.equal(Core.analyzeEdit(sample.text,{caret:-1}),null);
});
test('old draft and idle draft edits never silently acquire a new relative date',()=>{
 const tracker=Core.createEditTracker(),at=Date.parse(now),sample={controlId:'draft',text:'Hẹn họp ngày mai 10h',editable:true};sample.caret=sample.text.length;
 tracker.observe(sample,at);assert.equal(tracker.observe(sample,at+1000),null);
 sample.text+=' nhé';sample.caret=sample.text.length;tracker.observe(sample,at+1100);
 const p=tracker.observe(sample,at+2000);assert.ok(p);assert.equal(p.date,'');assert.equal(p.dateBasis,'');
 tracker.reset();tracker.observe({...sample,text:'',caret:0},at);tracker.observe(sample,at+100);
 sample.text+=' nha';sample.caret=sample.text.length;tracker.observe(sample,at+31000);
 assert.equal(tracker.observe(sample,at+32000).date,'');
});
test('chat negation and cancellation after the date do not become appointment suggestions',()=>{
 for(const text of ['ngày mai 10:00 không họp nhé','ngày mai 10:00 chưa họp nhé','ngày mai 10:00 hủy họp nhé','Tomorrow at 10 am I cannot meet','Tomorrow at 10 am no meeting'])assert.equal(parse(text),null,text);
 assert.ok(parse('Ngày mai 10:00 đừng quên họp nhé'));
 assert.equal(parse('Ngày mai 10:00 hợp đồng nhé').title,'hợp đồng');
 assert.equal(parse('Ngày mai 10:00 họp nhé').title,'họp');
});

for(const [text,date,duration] of [
 ['Meeting tomorrow 10:00 for 1.5 hours','2027-01-12',90],
 ['Meeting on Monday 2027-02-01 at 10:00','2027-02-01',30],
 ['Meeting the day after tomorrow at 10 am','2027-01-13',30]
])test('read the date in '+text,()=>{
 const p=Core.analyzeEdit(text,{typed:true,caret:text.length,now:+new Date(2027,0,11,8)});
 assert.deepEqual([p.title,p.date,p.time,p.duration],['Meeting',date,'10:00',duration]);
});
test('a question mark withholds the uncertain event without changing the highlight range',()=>{
 assert.equal(parse('Meeting tomorrow at 10 am?'),null);
 assert.equal(parse('Meeting tomorrow at 10 am.').text,'Meeting tomorrow at 10 am');
});

for(const text of ['Đổi họp 04/01/2030 9h sang 05/01/2030 14h','Move meeting from 04/01/2030 at 09:00 to 05/01/2030 at 14:00']){
 test('review: use the destination day in '+text,()=>{
  const p=parse(text);assert.deepEqual([p.date,p.time,p.requiresNewConfirmation],['2030-01-05','14:00',true]);
 });
}
for(const hours of ['1.5','1,5'])test('review: Vietnamese decimal estimate '+hours,()=>{
 const text='Họp nhóm ngày 04/01/2030 lúc 9h trong '+hours+' giờ';
 const r=require('./inbox.cjs').parse(text).rows[0],p=parse(text);
 assert.deepEqual([r.time,r.duration,p?.time,p?.duration],['09:00',90,'09:00',90]);
});

test('notice: day after tomorrow works with or without the article',()=>{
 for(const phrase of ['day after tomorrow','the day after tomorrow']){
  const text='Meet John '+phrase+' at 10 am',p=Core.analyzeEdit(text,{typed:true,caret:text.length,now:+new Date('2030-01-01T09:00:00')});
  assert.deepEqual([p.title,p.date,p.time],['Meet John','2030-01-03','10:00']);
  const row=require('./source-intent.cjs').extract(text,{sourceTimestamp:'2030-01-01T09:00:00'});
  assert.equal(row.date,'2030-01-03');assert.ok(!row.title.includes('day after'));
 }
});
