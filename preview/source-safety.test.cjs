const {test}=require('node:test'),assert=require('node:assert/strict');
const I=require('./inbox.cjs'),F=require('./import-plan.cjs'),Intent=require('./source-intent.cjs');
const now=new Date('2030-01-01T08:00:00').getTime();
const safety=[
 ['Hủy Product review 2030-01-04 10:00 45 min','cancel'],
 ['Không tạo lịch: Product review 2030-01-04 10:00 45 min','ignore'],
 ['Không hủy buổi họp 2030-01-04 10:00 45 min','ignore'],
 ['Đừng thêm lịch Họp nhóm 2030-01-04 10:00 45 min','ignore'],
 ['Chưa tạo lịch họp 2030-01-04 10:00 45 min','ignore'],
 ['Dự kiến Họp nhóm 2030-01-04 10:00 45 min','unknown'],
 ['Nếu mai 19h họp nhé','unknown'],
 ['Họp nhóm 2030-01-04 10:00 45 min chưa chốt','unknown'],
 ['Họp nhóm 2030-01-04 10:00 45 min được không?','unknown'],
 ['Tin cũ: Họp nhóm 2030-01-04 10:00 45 min','unknown'],
 ['> Họp nhóm 2030-01-04 10:00 45 min','unknown'],
 ['Họp nhóm 2030-01-04 10:00 45 min đã hủy','cancel'],
 ['Thông báo: hủy Họp nhóm 2030-01-04 10:00 45 min','cancel'],
 ['Đổi Họp nhóm 2030-01-04 từ 10:00 sang 14:00 45 min','update'],
 ['Move Review 2030-01-04 from 10:00 to 14:00 45 min','update'],
 ["Don't cancel Review 2030-01-04 10:00 45 min",'ignore'],
 ['Do not create Review 2030-01-04 10:00 45 min','ignore'],
 ['Tentative Review 2030-01-04 10:00 45 min','unknown'],
 ['Hủy họp 2030-01-04 10:00 45 min; vẫn họp như cũ','unknown'],
];
for(const [input,operation] of safety)test('safety across text / structured / provider-like rows: '+input,()=>{
 const text=I.parse(input).rows;
 assert.ok(text.length,'preserve source for review or explicit ignore');assert.equal(text[0].operation,operation);
 const shapes=[text,[F.normalize({title:input,kind:'schedule',date:'2030-01-04',time:'10:00',duration:45,operation:'create',evidence:input})],I.parse(JSON.stringify([{title:'Product review',kind:'schedule',date:'2030-01-04',time:'10:00',duration:45,evidence:input}]),'new.json').rows];
 for(const rows of shapes){assert.equal(F.plan(rows,[],{now}).tasks.length,0);assert.equal(I.prepare([{id:'source',rows}],[],{now}).tasks.length,0);}
});
for(const input of ['Product review 2030-01-04 10:00 45 min','Học về hủy hợp đồng 2030-01-04 10:00 45 min','Tài liệu hủy đơn 2030-01-04 10:00 45 min','Họp nhóm ngày 04/01/2030 lúc 10h sáng trong 45 phút'])test('valid create still auto-adds: '+input,()=>{
 const result=I.prepare([{id:'valid',rows:I.parse(input).rows}],[],{now});assert.equal(result.tasks.length,1);assert.equal(result.tasks[0].time,'10:00');assert.equal(result.tasks[0].duration,45);
});
test('deadline is a marker without invented effort',()=>{const rows=I.parse('Deadline nộp báo cáo 2030-01-04 17:00').rows;assert.equal(rows[0].kind,'deadline');assert.equal(F.missing(rows[0]),null);assert.deepEqual(F.plan(rows,[],{now}).tasks.map(t=>[t.kind,t.duration]),[['deadline',0]])});
test('missing year and ambiguous hour ask; relative date uses source timestamp only',()=>{
 assert.equal(I.parse('Họp nhóm ngày 04/01 lúc 10h 45 phút').rows[0].date,'');
 assert.equal(I.parse('Mai 7 giờ tối đi ăn nhé').rows[0].date,'');
 const r=I.parse('Mai 7 giờ tối đi ăn nhé','',{sourceTimestamp:'2030-01-02T09:00:00'}).rows[0];assert.equal(r.date,'2030-01-03');assert.equal(r.time,'19:00');assert.equal(r.duration,0);
 assert.equal(I.parse('Họp ngày 04/01/2030 lúc 7 giờ 45 phút').rows[0].time,'');
});
test('untrusted invalid operation is never normalized into create',()=>{assert.equal(F.plan([{title:'Review',kind:'schedule',date:'2030-01-04',time:'10:00',duration:45,operation:'execute'}],[],{now}).tasks.length,0)});
test('cancellation takes precedence over provider create and missing data questions',()=>{const r=F.normalize({title:'Họp',evidence:'Hủy họp',operation:'create'});assert.equal(r.operation,'cancel');assert.equal(F.missing(r),null)});
test('latest conversation correction does not commit an earlier time',()=>{const rows=I.parse('Họp nhóm 2030-01-04 10:00 45 min\nCập nhật: đổi Họp nhóm 2030-01-04 từ 10:00 sang 14:00 45 min').rows;assert.equal(I.prepare([{id:'chat',rows}],[],{now}).tasks.length,0);assert.ok(rows.some(r=>r.operation==='update'))});
