const {test}=require('node:test'),assert=require('node:assert/strict');
const wrap=body=>['BEGIN:VCALENDAR','VERSION:2.0',...body,'END:VCALENDAR'].join('\r\n');
const event=lines=>['BEGIN:VEVENT',...lines,'END:VEVENT'];
test('calendar recurrence respects exclusions, exceptions, canceled dates and UTC',async()=>{
 const {parseCalendar}=await import('./calendar-source.js');const text=wrap([...event(['UID:series','SUMMARY:Class','DTSTART:20261123T030000Z','DTEND:20261123T040000Z','RRULE:FREQ=DAILY;COUNT=4','EXDATE:20261124T030000Z']),...event(['UID:series','RECURRENCE-ID:20261125T030000Z','SUMMARY:Moved class','DTSTART:20261125T050000Z','DTEND:20261125T060000Z']),...event(['UID:series','RECURRENCE-ID:20261126T030000Z','STATUS:CANCELLED','SUMMARY:Canceled class','DTSTART:20261126T030000Z','DTEND:20261126T040000Z'])]);
 const result=parseCalendar(text,{from:new Date('2026-11-22T00:00:00Z'),until:new Date('2026-11-30T00:00:00Z')});const active=result.events.filter(row=>row.operation==='create'),cancels=result.events.filter(row=>row.operation==='cancel');assert.equal(active.length,2);assert.equal(cancels.length,2);assert.ok(cancels.some(row=>row.evidence.includes('EXDATE')));assert.ok(cancels.some(row=>row.evidence.includes('STATUS:CANCELLED')));assert.equal(active[1].title,'Moved class');assert.equal(active[0].duration,60);assert.ok(result.warnings.some(w=>w.includes('Lịch lặp được đọc đến 30/11/2026')));
});
test('IANA zone without VTIMEZONE, multi-day all-day, overnight and past filtering',async()=>{
 const {parseCalendar}=await import('./calendar-source.js');const text=wrap([...event(['UID:zone','SUMMARY:New York call','DTSTART;TZID=America/New_York:20261125T090000','DTEND;TZID=America/New_York:20261125T100000']),...event(['UID:allday','SUMMARY:Conference','DTSTART;VALUE=DATE:20261123','DTEND;VALUE=DATE:20261126']),...event(['UID:night','SUMMARY:Night work','DTSTART:20261124T233000','DTEND:20261125T010000'])]);
 const r=parseCalendar(text,{from:new Date('2026-11-24T12:00:00')});assert.equal(r.events.find(e=>e.title==='New York call').time,new Date('2026-11-25T14:00:00Z').toTimeString().slice(0,5));assert.deepEqual(r.events.filter(e=>e.allDay).map(e=>e.date),['2026-11-24','2026-11-25']);assert.deepEqual(r.events.filter(e=>e.title==='Night work').map(e=>e.duration),[30,60]);
});
test('date-only task asks for due time and work effort; malformed calendar fails',async()=>{const {parseCalendar}=await import('./calendar-source.js');const r=parseCalendar(wrap(['BEGIN:VTODO','UID:task','SUMMARY:Essay','DUE;VALUE=DATE:20261129','END:VTODO']));assert.equal(r.events[0].dueTime,'');assert.equal(r.events[0].effortMinutes,0);assert.throws(()=>parseCalendar('broken'));});

test('VTODO METHOD:CANCEL cannot become a deadline; completed status is not fabricated cancellation',async()=>{
 const {parseCalendar}=await import('./calendar-source.js');
 const canceled=parseCalendar(wrap(['METHOD:CANCEL','BEGIN:VTODO','UID:task','SEQUENCE:2','SUMMARY:Essay','END:VTODO']));assert.equal(canceled.events.length,1);assert.equal(canceled.events[0].operation,'cancel');assert.ok(canceled.events[0].evidence.includes('METHOD:CANCEL'));
 const completed=parseCalendar(wrap(['BEGIN:VTODO','UID:task','SUMMARY:Essay','STATUS:COMPLETED','DUE;VALUE=DATE:20261204','END:VTODO']));assert.equal(completed.events.length,0);assert.ok(completed.warnings.some(w=>w.includes('hoàn thành')));
});
const vietnam=['BEGIN:VTIMEZONE','TZID:Asia/Ho_Chi_Minh','BEGIN:STANDARD','TZOFFSETFROM:+0700','TZOFFSETTO:+0700','TZNAME:GMT+7','DTSTART:19700101T000000','END:STANDARD','END:VTIMEZONE'];
const weekly=(hour,...extra)=>event(['UID:class','SEQUENCE:0','DTSTAMP:20291201T000000Z','SUMMARY:Class','DTSTART;TZID=Asia/Ho_Chi_Minh:20300107T'+hour+'0000','DTEND;TZID=Asia/Ho_Chi_Minh:20300107T'+hour+'4500',...extra]);
const starts=result=>result.events.filter(row=>row.operation==='create').map(row=>row.sourceOccurrenceStart.slice(5,16));
for(const [name,zone] of [['without VTIMEZONE',[]],['with VTIMEZONE',vietnam]])test('UTC end, excluded day, moved day and RDATE keep their local day '+name,async()=>{
 const {parseCalendar}=await import('./calendar-source.js'),read=(...events)=>parseCalendar(wrap([...zone,...events.flat()]),{from:new Date('2030-01-01T00:00:00Z')});
 assert.deepEqual(starts(read(weekly('18','RRULE:FREQ=WEEKLY;UNTIL=20300121T165959Z'))),['01-07T11:00','01-14T11:00','01-21T11:00'],'a class in the evening of the last day');
 assert.deepEqual(starts(read(weekly('08','RRULE:FREQ=WEEKLY;UNTIL=20300120T165959Z'))),['01-07T01:00','01-14T01:00']);
 const excluded=read(weekly('08','RRULE:FREQ=WEEKLY;COUNT=3','EXDATE:20300114T010000Z'));assert.deepEqual(starts(excluded),['01-07T01:00','01-21T01:00']);assert.equal(excluded.events.filter(row=>row.operation==='cancel').length,1);
 const exception=(...lines)=>event(['UID:class','SEQUENCE:0','DTSTAMP:20291202T000000Z','SUMMARY:Class','RECURRENCE-ID:20300114T010000Z',...lines]),series=weekly('08','RRULE:FREQ=WEEKLY;COUNT=3');
 const moved=read(series,exception('DTSTART;TZID=Asia/Ho_Chi_Minh:20300115T140000','DTEND;TZID=Asia/Ho_Chi_Minh:20300115T150000')).events;assert.equal(moved.length,3);assert.deepEqual(moved.map(row=>row.duration),[45,60,45]);assert.deepEqual(moved.map(row=>row.recurrenceId),['2030-01-07T08:00:00','2030-01-14T08:00:00','2030-01-21T08:00:00']);
 const canceled=read(series,exception('DTSTART;TZID=Asia/Ho_Chi_Minh:20300114T080000','STATUS:CANCELLED')).events;assert.deepEqual(canceled.map(row=>row.operation),['create','cancel','create']);
 assert.deepEqual(starts(read(weekly('08','RDATE;TZID=Asia/Ho_Chi_Minh:20300109T080000,20300111T080000'))),['01-07T01:00','01-09T01:00','01-11T01:00'],'DTSTART is the first day');
 assert.equal(starts(read(weekly('08','RDATE;TZID=Asia/Ho_Chi_Minh:20300107T080000,20300109T080000'))).length,2);
 assert.deepEqual(starts(read(weekly('08','RDATE;TZID=Asia/Ho_Chi_Minh:20300109T080000','EXDATE;TZID=Asia/Ho_Chi_Minh:20300107T080000'))),['01-09T01:00']);
});
test('operation ids saved by earlier versions stay the same',async()=>{
 const {parseCalendar}=await import('./calendar-source.js'),ids=(...extra)=>[...new Set(parseCalendar(wrap(weekly('08',...extra)),{from:new Date('2030-01-01T00:00:00Z'),sourceScope:'Lop'}).events.map(row=>row.operationId.split(':').at(-1)))];
 assert.deepEqual(ids('RRULE:FREQ=WEEKLY;UNTIL=20300120T165959Z','EXDATE:20300114T010000Z'),['content-v1-98d66991ebf35bfd']);
 assert.deepEqual(ids('RDATE;TZID=Asia/Ho_Chi_Minh:20300109T080000'),['content-v1-8bf006d488e59e48']);
});
test('a moved lesson stays when the rule no longer lands on its old time',async()=>{
 const {parseCalendar}=await import('./calendar-source.js'),range={from:new Date('2030-01-01T00:00:00+07:00'),until:new Date('2030-02-01T00:00:00+07:00'),sourceScope:'file:class.ics'};
 const moved=(id,...extra)=>event(['UID:class','SEQUENCE:0','DTSTAMP:20291201T000000Z',id,'SUMMARY:Make-up','DTSTART;TZID=Asia/Ho_Chi_Minh:20300110T090000','DTEND;TZID=Asia/Ho_Chi_Minh:20300110T094500',...extra]);
 const read=(exception,...rule)=>parseCalendar(wrap([...vietnam,...weekly('09','RRULE:FREQ=WEEKLY;COUNT=2',...rule),...exception]),range).events;
 const rows=read(moved('RECURRENCE-ID;TZID=Asia/Ho_Chi_Minh:20300109T090000'));
 assert.deepEqual(rows.map(row=>[row.title,row.date]),[['Class','2030-01-07'],['Class','2030-01-14'],['Make-up','2030-01-10']]);
 assert.equal(new Set(rows.map(row=>row.seriesIdentity)).size,1);assert.equal(rows[2].sourceOccurrenceStart,'2030-01-09T02:00:00.000Z');assert.equal(rows[2].sourceSeriesComplete,true);
 assert.equal(read(moved('RECURRENCE-ID:20300107T020000Z')).length,2,'an old time written in UTC is one of the two lessons');
 assert.deepEqual(read(moved('RECURRENCE-ID;TZID=Asia/Ho_Chi_Minh:20300107T090000'),'EXDATE;TZID=Asia/Ho_Chi_Minh:20300107T090000').filter(row=>row.operation==='create').map(row=>row.date),['2030-01-14'],'an excluded day stays excluded');
 assert.equal(read(moved('RECURRENCE-ID;TZID=Asia/Ho_Chi_Minh:20300109T090000','STATUS:CANCELLED')).length,2);
});
test('the Apple app carries this version of the calendar reader',()=>{
 const {status,stderr}=require('node:child_process').spawnSync(process.execPath,[require('node:path').join(__dirname,'../apple/Tools/BundleCalendarReader.mjs'),'check'],{encoding:'utf8'});assert.equal(status,0,stderr);
});
test('a lesson is recognised however its old time is written',async()=>{
 const {parseCalendar}=await import('./calendar-source.js'),range={from:new Date('2030-01-01T00:00:00+07:00'),until:new Date('2030-02-01T00:00:00+07:00'),sourceScope:'file:class.ics'},zone=';TZID=Asia/Ho_Chi_Minh:';
 const master=(start,...rule)=>event(['UID:class','DTSTAMP:20291201T000000Z','SUMMARY:Class','DTSTART'+start,'DURATION:PT1H','RRULE:FREQ=WEEKLY;COUNT=2',...rule]),other=(id,...extra)=>event(['UID:class','DTSTAMP:20291201T000000Z','RECURRENCE-ID'+id,'SUMMARY:Moved','DTSTART'+zone+'20300110T090000','DURATION:PT1H',...extra]);
 const dates=(...lines)=>parseCalendar(wrap([...vietnam,...lines.flat()]),range).events.filter(row=>row.operation==='create').map(row=>row.date).sort();
 const local=zone+'20300107T090000',utc=':20300107T020000Z',day=';VALUE=DATE:20300107';
 for(const [start,id] of [[utc,local],[local,utc],[local,day],[utc,day]]){
  assert.deepEqual(dates(master(start),other(id)),['2030-01-10','2030-01-14'],start+' moved by '+id);
  assert.deepEqual(dates(master(start),other(id,'STATUS:CANCELLED')),['2030-01-14'],start+' cancelled by '+id);
  assert.deepEqual(dates(master(start,'EXDATE'+id)),['2030-01-14'],start+' excluded by '+id);
  assert.deepEqual(dates(master(start,'EXDATE'+id),other(start)),['2030-01-14'],start+' excluded and moved');
  assert.deepEqual(dates(master(start,'EXDATE'+start),other(id)),['2030-01-14'],start+' excluded and moved by '+id);
  const rows=(...lines)=>parseCalendar(wrap([...vietnam,...lines.flat()]),range).events,lesson=rows(master(start))[0].eventIdentity;
  assert.equal(rows(master(start,'EXDATE'+id)).find(row=>row.operation==='cancel').eventIdentity,lesson,start+' excluded by '+id+' names the saved lesson');
 }
 const far=event(['UID:class','DTSTAMP:20291201T000000Z','RECURRENCE-ID'+zone+'20300304T090000','SUMMARY:Moved','DTSTART'+zone+'20300305T090000','DURATION:PT1H']);
 assert.deepEqual(dates(event(['UID:class','DTSTAMP:20291201T000000Z','SUMMARY:Class','DTSTART'+local,'DURATION:PT1H','RRULE:FREQ=WEEKLY;COUNT=20']),far),['2030-01-07','2030-01-14','2030-01-21','2030-01-28'],'a change after the range that was read waits for its turn');
});

test('EXDATE includes an all-day or overnight occurrence still in progress',async()=>{
 const {parseCalendar}=await import('./calendar-source.js');
 for(const [start,end] of [[';VALUE=DATE:20300102',';VALUE=DATE:20300103'],[':20300101T230000',':20300103T100000']]){
  const text=wrap(event(['UID:c','SUMMARY:Camp','DTSTART'+start,'DTEND'+end,'RRULE:FREQ=WEEKLY;COUNT=3','EXDATE'+start]));
  const cancels=from=>parseCalendar(text,{from}).events.filter(r=>r.operation==='cancel');
  assert.equal(cancels('2030-01-02T08:00').length,1);assert.equal(cancels('2030-01-03T12:00').length,0);
 }
});
test('a day exclusion uses the class date even at viewer midnight',async()=>{
 const {parseCalendar}=await import('./calendar-source.js'),old=process.env.TZ;
 try{
  process.env.TZ='Asia/Ho_Chi_Minh';
  const text=wrap(event(['UID:w','SUMMARY:London','DTSTART;TZID=Europe/London:20300610T180000','DURATION:PT1H','RRULE:FREQ=DAILY;COUNT=4','EXDATE;VALUE=DATE:20300612']));
  const rows=parseCalendar(text,{from:'2030-06-01'}).events;
  assert.deepEqual(rows.filter(r=>r.operation==='create').map(r=>r.date),['2030-06-11','2030-06-12','2030-06-14']);
 }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old}
});
test('UTC RDATE matches exclusions and moves written on the class clock',async()=>{
 const {parseCalendar}=await import('./calendar-source.js'),zone=';TZID=Asia/Ho_Chi_Minh:';
 const read=(extra=[],ex=[])=>parseCalendar(wrap([...event(['UID:w','SUMMARY:Class','DTSTART'+zone+'20300107T090000','DURATION:PT1H','RRULE:FREQ=WEEKLY;COUNT=3','RDATE:20300116T020000Z',...extra]),...ex]),{from:'2030-01-01'}).events;
 const extra=read().find(r=>r.sourceOccurrenceStart==='2030-01-16T02:00:00.000Z');assert.ok(extra);
 const excluded=read(['EXDATE'+zone+'20300116T090000']);
 assert.equal(excluded.filter(r=>r.operation==='create').length,3);assert.equal(excluded.find(r=>r.operation==='cancel').eventIdentity,extra.eventIdentity);
 const moved=read([],event(['UID:w','SUMMARY:Moved','RECURRENCE-ID'+zone+'20300116T090000','DTSTART'+zone+'20300117T090000','DURATION:PT1H']));
 assert.equal(moved.length,4);assert.equal(moved.find(r=>r.title==='Moved').eventIdentity,extra.eventIdentity);
});

test('a period RDATE retains the first event and its own duration',async()=>{
 const {parseCalendar}=await import('./calendar-source.js');
 const text=wrap(event(['UID:c','SUMMARY:Camp','DTSTART:20300107T090000','DTEND:20300107T100000','RDATE;VALUE=PERIOD:20300109T090000/20300109T103000,20300111T090000/PT2H']));
 const result=parseCalendar(text,{from:'2030-01-01'});
 assert.deepEqual(result.events.map(r=>[r.date,r.duration]),[['2030-01-07',60],['2030-01-09',90],['2030-01-11',120]],result.warnings.join(' '));
});
test('a clock gap in one occurrence keeps valid weeks without silently cancelling anything',async()=>{
 const {parseCalendar}=await import('./calendar-source.js');
 const text=wrap(event(['UID:c','SUMMARY:Class','DTSTART;TZID=Europe/London:20300324T013000','DTEND;TZID=Europe/London:20300324T023000','RRULE:FREQ=WEEKLY;COUNT=3']));
 const result=parseCalendar(text,{from:'2030-03-01'});
 assert.equal(result.events.filter(r=>r.operation==='create').length,2);assert.ok(result.warnings.some(w=>w.includes('không tồn tại')));
 assert.ok(result.events.every(r=>!r.sourceSeriesComplete&&r.operation!=='cancel'));
});

test('a clock gap does not block matching a later day exclusion',async()=>{
 const {parseCalendar}=await import('./calendar-source.js');
 const text=wrap(event(['UID:c','SUMMARY:Class','DTSTART;TZID=Europe/London:20300324T013000','DURATION:PT1H','RRULE:FREQ=WEEKLY;COUNT=4','EXDATE;VALUE=DATE:20300414']));
 const result=parseCalendar(text,{from:'2030-03-01'});
 assert.equal(result.events.filter(r=>r.operation==='create').length,2);
 assert.equal(result.events.find(r=>r.operation==='cancel').recurrenceId,'2030-04-14T01:30:00');
});
