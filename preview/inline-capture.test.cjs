'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),Core=require('./inline-capture.cjs');
const now=new Date('2026-12-03T10:00:00+07:00').getTime();
test('Vietnamese draft without keyword, update intent and missing clock remain explicit',()=>{
 const p=Core.analyze('hay đổi sang thứ 2 làm tiếp bài này',{typed:true,now});
 assert.equal(p.title,'làm tiếp bài này');assert.equal(p.date,'2026-12-07');assert.equal(p.time,'');assert.equal(p.requiresNewConfirmation,true);
 assert.equal(p.text.slice(p.span.start),'thứ 2 làm tiếp bài này');
});
test('Vietnamese and English clock/dates and titles',()=>{
 for(const [text,time] of [['hẹn ngày mai 14:30 họp dự án','14:30'],['Meeting tomorrow at 2pm to review the project','14:00'],['lịch học thứ 6 lúc 9h30','09:30'],['Call An on 2026-12-07 at 10:00','10:00']]){
  const p=Core.analyze(text,{typed:true,now});assert.ok(p,text);assert.equal(p.time,time,text);assert.ok(!/2pm|14:30/.test(p.title),p.title);
 }
});
test('screen/OCR text never interprets relative dates as if just authored',()=>{
 const p=Core.analyze('hẹn ngày mai 14:00 họp dự án',{now});assert.equal(p.date,'');assert.equal(p.relativeDateUnresolved,true);
 assert.equal(Core.analyze('hẹn ngày 07/12/2026 lúc 14:00 họp dự án').date,'2026-12-07');
});
test('negative, old quoted, cancelled, credentials and bare topic words do not prompt',()=>{
 for(const text of ['lịch hẹn thời gian','thời gian là gì','hủy lịch họp 2026-12-07 10:00','đừng tạo lịch họp ngày mai 10h','"hẹn ngày mai 10h họp"','OTP verification code 10:30','không có lịch họp ngày mai 10h'])assert.equal(Core.analyze(text,{typed:true,now}),null,text);
});
test('draft validation refuses impossible dates, crossing midnight and implicit reschedule-as-create',()=>{
 const p=Core.analyze('đổi lịch họp sang thứ 2 14h',{typed:true,now}),base={title:'Họp',date:'2026-12-07',time:'14:00',duration:30,confirmNew:true};
 assert.deepEqual(Core.validateDraft(base,p),{title:'Họp',date:'2026-12-07',time:'14:00',duration:30});
 for(const patch of [{date:'2026-02-30'},{time:'24:00'},{duration:0},{time:'23:50'},{confirmNew:false},{title:''}])assert.throws(()=>Core.validateDraft({...base,...patch},p));
});
test('durable-state transaction deduplicates, detects overlaps and preserves existing work',()=>{
 const state={version:1,settings:{},tasks:[{id:'old',title:'Học',date:'2026-12-07',time:'14:00',duration:60,category:'Work',location:'',notes:'',done:false}]};
 const input={title:'Họp',date:'2026-12-07',time:'14:30',duration:30};
 assert.throws(()=>Core.addToState(state,input,null,'new'),{code:'FRI_INLINE_OVERLAP'});
 const r=Core.addToState(state,{...input,confirmOverlap:true},null,'new');assert.equal(r.state.tasks.length,2);assert.equal(state.tasks.length,1);
 assert.equal(Core.addToState(r.state,input,null,'again').duplicate,true);
});
test('anchored label flips and clamps at all screen edges, including negative monitor origins',()=>{
 for(const area of [{x:0,y:0,width:320,height:480},{x:-1920,y:0,width:1920,height:1080}])for(const a of [{x:area.x,y:0,width:40,height:20},{x:area.x+area.width-10,y:460,width:40,height:20}]){
  const p=Core.placement(a,{width:220,height:42},area);assert.ok(p.x>=area.x&&p.x+p.width<=area.x+area.width);assert.ok(p.y>=area.y&&p.y+p.height<=area.y+area.height);
 }
});
test('automatic visible-text scanning keeps unrelated appointments and highlight ranges separate',()=>{
 const text='Nội dung tài liệu\nHẹn họp thiết kế ngày 09/12/2026 lúc 15h30\nMeet design team on 10/12/2026 at 3 pm\nKhông cần họp ngày mai 10h\nDo not meet tomorrow at 10am';
 const rows=Core.scan(text);
 assert.equal(rows.length,2);
 assert.deepEqual(rows.map(p=>[p.title,p.date,p.time]),[['họp thiết kế','2026-12-09','15:30'],['Meet design team','2026-12-10','15:00']]);
 assert.equal(rows[0].text.slice(rows[0].span.start,rows[0].span.end),'09/12/2026 lúc 15h30');
 assert.equal(rows[1].text.slice(rows[1].span.start,rows[1].span.end),'10/12/2026 at 3 pm');
 assert.deepEqual(Core.scan('Từ khóa: lịch, hẹn, thời gian'),[]);
});
