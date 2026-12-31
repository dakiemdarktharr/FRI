const {test}=require('node:test'),assert=require('node:assert/strict'),F=require('./import-plan.cjs');
const now=new Date('2026-11-23T10:00:00').getTime();
const course={title:'Controls',kind:'schedule',weekdays:[3,5],time:'07:10',duration:260,repeatFrom:'2026-11-23',repeatUntil:'2026-11-29'};

test('ongoing overnight event excludes its already-ended previous-day segment',()=>{const r=F.plan([{title:'Night',kind:'schedule',date:'2026-11-22',time:'23:00',duration:180}],[],{now:new Date('2026-11-23T01:00:00').getTime()});assert.equal(r.tasks.length,1);assert.equal(r.tasks[0].date,'2026-11-23');assert.equal(r.tasks[0].duration,120)});
test('timetable expands weekdays, keeps elapsed duration and asks for missing range',()=>{assert.equal(F.missing(F.normalize({...course,repeatFrom:''}))[0],'repeatFrom');const p=F.plan([course],[],{now});assert.deepEqual(p.tasks.map(t=>[t.date,t.time,t.duration]),[['2026-11-25','07:10',260],['2026-11-27','07:10',260]]);assert.equal(p.issues.length,0)});
test('finished sources never enter the calendar; ongoing events remain',()=>{const p=F.plan([{...course,weekdays:[],date:'2026-11-23',time:'08:00',duration:60},{...course,title:'Ongoing',weekdays:[],date:'2026-11-23',time:'09:30',duration:60},{title:'Old task',kind:'task',dueDate:'2026-11-22',dueTime:'23:59',effortMinutes:90,leadDays:2}],[],{now});assert.equal(p.tasks.length,1);assert.equal(p.tasks[0].title,'Ongoing');assert.equal(p.skipped.length,2)});
test('earliest deadline first, prepare days, split work, respect fixed appointments and original due time',()=>{const a={title:'Essay',kind:'task',dueDate:'2026-11-26',dueTime:'12:00',effortMinutes:180,leadDays:2},b={...a,title:'Urgent',dueDate:'2026-11-25',effortMinutes:60,leadDays:1},busy={title:'Class',date:'2026-11-24',time:'09:00',duration:90};const p=F.plan([a,b],[busy],{now});assert.equal(p.issues.length,0);const work=p.tasks.filter(t=>t.assignmentKey);assert.equal(work[0].title,'Urgent · Work 1');assert.equal(work[0].date,'2026-11-24');assert.equal(work[0].time,'10:30');assert.equal(work.reduce((n,t)=>n+t.duration,0),240);assert.equal(p.conflicts.length,0);for(const t of work)assert.ok(F.stamp(t.date,t.time)+t.duration*60000<=F.stamp(t.dueDate,t.dueTime));assert.equal(p.tasks.filter(t=>t.kind==='deadline').length,2)});
test('infeasible assignments are not partially or silently scheduled',()=>{const r={title:'Impossible',kind:'task',dueDate:'2026-11-23',dueTime:'10:30',effortMinutes:120,leadDays:1},p=F.plan([r],[],{now});assert.equal(p.tasks.length,0);assert.equal(p.issues.length,1);assert.match(p.issues[0].reason,/minutes remain/)});
test('repeat import is idempotent; fixed collisions are exposed and never shifted',()=>{const first=F.plan([course],[],{now}),second=F.plan([course],first.tasks,{now});assert.equal(second.tasks.length,0);const p=F.plan([course],[{title:'Existing',date:'2026-11-25',time:'08:00',duration:60}],{now});assert.equal(p.conflicts.length,1);assert.equal(p.tasks[0].time,'07:10')});
test('period duration, reversed range, invalid dates and overnight boundaries',()=>{assert.equal(F.missing(F.normalize({...course,duration:0,periods:5}))[0],'periodMinutes');assert.equal(F.validDate('2026-02-30'),false);assert.equal(F.plan([{...course,repeatUntil:'2026-11-01'}],[],{now}).skipped.length,1);const p=F.plan([{title:'Night',kind:'schedule',date:'2026-11-24',time:'23:30',duration:90}],[],{now});assert.deepEqual(p.tasks.map(t=>[t.date,t.time,t.duration]),[['2026-11-24','23:30',30],['2026-11-25','00:00',60]])});
test('a calendar event stretched past midnight gives each day its own id',()=>{const event={title:'Night',kind:'schedule',operation:'create',date:'2026-11-24',time:'22:00',eventIdentity:'ics:a:b:single',sourceKey:'ics:a:b:single:part:0',sourcePart:0},ids=duration=>F.plan([{...event,duration}],[],{now}).tasks.map(t=>t.id);assert.equal(ids(60).length,1);assert.equal(new Set(ids(180)).size,2);assert.equal(ids(180)[0],ids(60)[0],'the first day keeps the id older calendars already hold')});
test('long source keys of different days stay different and still find what an older calendar saved',()=>{
 const base='ics:'+encodeURIComponent('Thời khóa biểu học kỳ hai năm học 2029–2030 lớp Kỹ thuật phần mềm K48')+':class%40example.test:',row=d=>({title:'Toán',kind:'schedule',operation:'create',date:'2026-12-'+d,time:'08:00',duration:60,eventIdentity:base+'2026-12-'+d,sourceKey:base+'2026-12-'+d+':part:0'});
 assert(base.length>220);const [a,b]=['01','08'].map(d=>F.normalize(row(d)));assert.notEqual(a.sourceKey,b.sourceKey);assert.equal(F.normalize(a).sourceKey,a.sourceKey,'a stored row keeps its key');
 const short=F.normalize({...row('01'),sourceKey:'ics:a:b:part:0'});assert.equal(short.sourceKey,'ics:a:b:part:0');
 const saved={id:'old',title:'Toán cũ',date:'2026-12-01',time:'08:00',duration:60,kind:'schedule',sourceKey:row('01').sourceKey.slice(0,220)+':2026-12-01:08:00:schedule'};
 for(const old of [saved,{...saved,eventIdentity:row('01').eventIdentity}])assert.deepEqual(F.plan([row('01'),row('08')],[old],{now}).tasks.map(t=>t.date),['2026-12-08'],'the saved day is recognised, the other one is new');
 assert.equal(F.plan([row('01')],[{...saved,eventIdentity:'ics:another:event'}],{now}).tasks.length,1);
 const again=F.plan([row('01'),row('08')],F.plan([row('01'),row('08')],[],{now}).tasks,{now});assert.equal(again.tasks.length,0);
});
test('a calendar event keeps the operation its file states whatever its name says; other text is still read',()=>{
 const event=(title,operation='create')=>F.normalize({title,operation,kind:'schedule',eventIdentity:'ics:a:b:single',evidence:'ICS · '+title+' · 2026-12-04T10:00:00'});
 for(const title of ['Họp về lịch thi đã hủy','Xem phim hay','Trivia or karaoke night','Đổi giờ học Toán','Buổi học có thể vắng','Không tạo lịch trùng'])for(const operation of ['create','cancel','unknown'])assert.equal(F.normalize(event(title,operation)).operation,operation,title);
 assert.equal(F.normalize({title:'Họp',operation:'create',evidence:'Họp 2026-12-04 10:00 đã hủy'}).operation,'cancel');
 assert.equal(event('Họp','execute').operation,'unknown');
});
test('an all-day row given a clock time is saved as a timed plan',()=>{
 const row={title:'Họp phụ huynh',kind:'schedule',date:'2026-12-04',time:'00:00',duration:1440,allDay:true},flag=extra=>F.plan([{...row,...extra}],[],{now}).tasks[0].allDay;
 assert.equal(flag({}),true);assert.equal(flag({time:'14:00',duration:60}),false);assert.equal(flag({duration:60}),false);
});
test('a calendar cut at the row limit shortens the range it speaks for instead of cancelling the rest',()=>{
 const day=(series,n,extra={})=>({title:series,operation:'create',seriesIdentity:series,eventIdentity:series+':'+n,sourceSeriesComplete:true,sourceRangeUntil:'2027-05-30T00:00:00.000Z',sourceOccurrenceStart:'2026-12-'+String(n).padStart(2,'0')+'T01:00:00.000Z',...extra});
 const rows=[day('a',1),day('a',2),day('b',1),day('b',2),day('b',3),day('b',3,{sourcePart:1}),day('b',4)];
 assert.equal(F.limitRows(rows,7),rows);
 const cut=F.limitRows(rows,5);assert.deepEqual(cut.map(r=>r.eventIdentity),['a:1','a:2','b:1','b:2'],'half of an overnight lesson is not kept');
 assert.deepEqual(cut.map(r=>r.sourceRangeUntil),[rows[0].sourceRangeUntil,rows[0].sourceRangeUntil,rows[3].sourceOccurrenceStart,rows[3].sourceOccurrenceStart]);
});
test('parts of an event stretched past midnight are numbered',()=>{const parts=F.plan([{title:'Night',kind:'schedule',operation:'create',date:'2026-11-24',time:'22:00',duration:180,eventIdentity:'ics:a:b:single',sourcePart:0}],[],{now}).tasks.map(t=>t.sourcePart);assert.deepEqual(parts,[0,1])});
