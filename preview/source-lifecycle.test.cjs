const { test } = require('node:test');
const assert = require('node:assert/strict');
const F = require('./import-plan.cjs');
const L = require('./source-lifecycle.cjs');
const now = Date.parse('2026-12-02T00:00:00+07:00');
const wrap = (...events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flat(), 'END:VCALENDAR'].join('\r\n');
const event = (lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'];
const one = ({ hour = '10', seq = 0, title = 'Product review', status = 'CONFIRMED', uid = 'review@example.test', extra = [] } = {}) => wrap(event(['UID:' + uid, 'SEQUENCE:' + seq, 'DTSTAMP:20261202T000000Z', 'DTSTART:20261204T' + hour + '0000', 'DTEND:20261204T' + hour + '4500', 'SUMMARY:' + title, 'STATUS:' + status, ...extra]));
async function parse(text, sourceScope = 'file:review.ics', options = {}) { const { parseCalendar } = await import('./calendar-source.js'); return parseCalendar(text, { from: new Date(now), until: new Date('2026-12-20T00:00:00+07:00'), sourceScope, ...options }); }
function storeCreates(rows, existing = []) {
 const output = [];
 for (const row of rows) {
  const tasks = F.plan([row], [...existing, ...output], { now }).tasks;
  // The application carries source metadata through the planner; this adapter also
  // makes the pure lifecycle tests independent of application schema migrations.
  for (const task of tasks) {
   for (const key of ['sourceScope','sourceUid','recurrenceId','seriesIdentity','eventIdentity','sourceSequence','sourceDtstamp','sourceSnapshotHash','sourceTargetScope','sourcePart','operationId','sourceOccurrenceStart','sourceSeriesComplete','sourceRangeFrom','sourceRangeUntil','evidence']) if (row[key] !== undefined) task[key] = row[key];
   task.sourceBaseline = L.contentFingerprint(task); output.push(task);
  }
 }
 return [...existing, ...output];
}
const preview = (rows, tasks, history = []) => L.preview(rows, tasks, { now, history });
const applied = (tasks, proposal, history = [], options = {}) => L.apply(tasks, proposal, { now, history, ...options });

test('create → identical reimport → time/name update → cancel → Undo → reopen preserves one event', async () => {
 let tasks = [], history = [];
 const initial = (await parse(one())).events;
 const first = preview(initial, tasks, history); assert.equal(first.createRows.length, 1);
 tasks = storeCreates(first.createRows); const originalId = tasks[0].id;
 const repeat = preview(initial, tasks, history); assert.equal(repeat.createRows.length, 0); assert.equal(repeat.proposals.length, 0); assert.equal(repeat.skipped.length, 1);
 for (const text of [one({ hour: '14', seq: 1 }), one({ hour: '14', seq: 2, title: 'Renamed review' })]) {
  const p = preview((await parse(text)).events, tasks, history); assert.equal(p.createRows.length, 0); assert.equal(p.proposals.length, 1);
  const result = applied(tasks, p.proposals[0], history); tasks = result.tasks; history.push(result.receipt);
  assert.equal(tasks.length, 1); assert.equal(tasks[0].id, originalId);
 }
 assert.equal(tasks[0].time, '14:00'); assert.equal(tasks[0].title, 'Renamed review');
 const cancelRows = (await parse(wrap(event(['UID:review@example.test', 'SEQUENCE:3', 'DTSTAMP:20261202T030000Z', 'STATUS:CANCELLED'])))).events;
 const p = preview(cancelRows, tasks, history); assert.equal(p.proposals[0].operation, 'cancel');
 const result = applied(tasks, p.proposals[0], history); tasks = result.tasks; history.push(result.receipt); assert.equal(tasks.length, 0);
 assert.equal(preview(initial, tasks, history).createRows.length, 0, 'old snapshot must not resurrect cancellation');
 assert.equal(preview(cancelRows, tasks, history).proposals.length, 0, 'cancellation must be idempotent');
 const undone = L.undo(tasks, result.receipt, { now }); tasks = undone.tasks; history.push(undone.receipt);
 ({ tasks, history } = JSON.parse(JSON.stringify({ tasks, history })));
 assert.equal(tasks.length, 1); assert.equal(tasks[0].time, '14:00'); assert.equal(tasks[0].title, 'Renamed review');
 assert.equal(preview(cancelRows, tasks, history).proposals.length, 0, 'Undo does not replay an already handled source operation');
});

test('identity is independent of title/time while equal UID in different sources is distinct', async () => {
 const a = (await parse(one())).events[0], b = (await parse(one({ hour: '14', title: 'Changed', seq: 1 }))).events[0], c = (await parse(one(), 'file:other-calendar.ics')).events[0];
 assert.equal(a.eventIdentity, b.eventIdentity); assert.notEqual(a.sourceSnapshotHash, b.sourceSnapshotHash); assert.notEqual(a.operationId, b.operationId); assert.notEqual(a.eventIdentity, c.eventIdentity);
 const tasks = storeCreates([a]); const p = preview([c], tasks); assert.equal(p.createRows.length, 1); assert.equal(p.proposals.length, 0);
 const text = { operation: 'create', title: tasks[0].title, kind: 'schedule', date: '2026-12-05', time: '10:00', duration: 45 };
 assert.equal(preview([text], tasks).createRows.length, 1, 'same title is not an update identity');
});

test('lower sequence and older timestamp cannot overwrite; equal revision with different content needs clarification', async () => {
 const rows = (await parse(one({ seq: 2, hour: '14' }))).events, tasks = storeCreates(rows);
 assert.equal(preview((await parse(one({ seq: 1 }))).events, tasks).skipped.length, 1);
 const equal = preview((await parse(one({ seq: 2, hour: '16' }))).events, tasks); assert.equal(equal.proposals.length, 0); assert.equal(equal.held.length, 1);
 const later = one({ seq: 2, hour: '16' }).replace('DTSTAMP:20261202T000000Z', 'DTSTAMP:20261202T010000Z');
 assert.equal(preview((await parse(later)).events, tasks).proposals.length, 1);
});

test('manual edits require explicit overwrite and stale multi-window review fails without changing caller state', async () => {
 let tasks = storeCreates((await parse(one())).events); tasks[0].title = 'My manual title'; const original = JSON.stringify(tasks);
 const p = preview((await parse(one({ seq: 1, hour: '14' }))).events, tasks).proposals[0]; assert.equal(p.manualConflict, true);
 assert.throws(() => applied(tasks, p), /thủ công/); assert.equal(JSON.stringify(tasks), original);
 assert.equal(applied(tasks, p, [], { allowManualOverwrite: true }).tasks[0].time, '14:00');
 const changed = clone(tasks); changed[0].done = true; assert.throws(() => applied(changed, p, [], { allowManualOverwrite: true }), /cửa sổ khác/);
 assert.throws(() => applied(tasks, p, [{ id: 'other-operation', operation: 'undo' }], { allowManualOverwrite: true }), /Lịch sử nguồn/);
});
function clone(value) { return JSON.parse(JSON.stringify(value)); }

test('text cancellation/update match explicit evidence, ambiguous targets never create, explicit target picks one', async () => {
 const base = storeCreates((await parse(one())).events), other = { ...base[0], id: 'second', date: '2026-12-05', eventIdentity: '', sourceKey: '', sourceScope: '' };other.sourceBaseline=L.contentFingerprint(other);const tasks = [...base, other];
 const cancel = { operation: 'cancel', targetTitle: 'Product review', title: 'Product review', evidence: 'Hủy Product review' };
 const ambiguous = preview([cancel], tasks); assert.equal(ambiguous.proposals.length, 0); assert.equal(ambiguous.createRows.length, 0); assert.equal(ambiguous.held[0].candidates.length, 2);
 const chosen = preview([{ ...cancel, targetId: 'second' }], tasks).proposals[0]; const result = applied(tasks, chosen); assert.deepEqual(result.tasks.map(task => task.id), [base[0].id]);
 const update = { operation: 'update', targetTitle: 'Product review', targetDate: '2026-12-04', title: 'Product review', date: '2026-12-04', time: '16:00', evidence: 'Đổi Product review ngày 04/12 sang 16:00' };
 const p = preview([update], tasks).proposals[0]; assert.equal(p.after[0].duration, 45); assert.equal(p.after[0].time, '16:00');
 assert.equal(preview([{ ...cancel, targetTitle: 'Missing' }], tasks).held.length, 1);
});

test('explicit cancellation without DTSTART and METHOD:CANCEL carry UID, revision and intent', async () => {
 const result = await parse(wrap(event(['UID:x', 'SEQUENCE:4', 'DTSTAMP:20261202T010000Z', 'STATUS:CANCELLED'])));
 assert.equal(result.events.length, 1); assert.equal(result.events[0].operation, 'cancel'); assert.equal(result.events[0].sourceTargetScope, 'series'); assert.equal(result.events[0].sourceSequence, 4);
 const method = await parse(wrap(['METHOD:CANCEL', ...event(['UID:x', 'SEQUENCE:5'])])); assert.equal(method.events[0].operation, 'cancel');
});

test('recurrence expansion, EXDATE and moved/cancelled exceptions reconcile one series, preserving out-of-range records', async () => {
 const master = seq => event(['UID:class-series', 'SEQUENCE:' + seq, 'DTSTAMP:20261202T000000Z', 'SUMMARY:Class', 'DTSTART:20261204T100000', 'DTEND:20261204T110000', 'RRULE:FREQ=DAILY;COUNT=4']);
 let tasks = storeCreates((await parse(wrap(master(0)))).events); assert.equal(tasks.length, 4);
 const outside = { ...tasks[0], id: 'outside', date: '2027-01-01', recurrenceId: '2027-01-01T10:00:00', eventIdentity: tasks[0].seriesIdentity + ':2027-01-01T10%3A00%3A00', sourceOccurrenceStart: new Date('2027-01-01T10:00:00').toISOString() }; tasks.push(outside);
 const updatedMaster = master(1); updatedMaster.splice(-1, 0, 'EXDATE:20261205T100000');
 const moved = event(['UID:class-series', 'RECURRENCE-ID:20261206T100000', 'SEQUENCE:1', 'DTSTAMP:20261202T000000Z', 'SUMMARY:Moved class', 'DTSTART:20261206T140000', 'DTEND:20261206T150000']);
 const canceled = event(['UID:class-series', 'RECURRENCE-ID:20261207T100000', 'SEQUENCE:1', 'DTSTAMP:20261202T000000Z', 'STATUS:CANCELLED']);
 const p = preview((await parse(wrap(updatedMaster, moved, canceled))).events, tasks); assert.equal(p.proposals.length, 1); assert.equal(p.createRows.length, 0);
 const result = applied(tasks, p.proposals[0]); assert.equal(result.tasks.length, 3); assert.ok(result.tasks.some(task => task.id === 'outside')); assert.ok(result.tasks.some(task => task.title === 'Moved class' && task.time === '14:00')); assert.ok(!result.tasks.some(task => ['2026-12-05', '2026-12-07'].includes(task.date)));
 assert.equal(L.undo(result.tasks, result.receipt, { now }).tasks.length, 5);
});

test('whole-series time move does not duplicate occurrences and a later partial snapshot never deletes others', async () => {
 const make = (hour, seq) => wrap(event(['UID:series-time', 'SEQUENCE:' + seq, 'DTSTAMP:20261202T000000Z', 'SUMMARY:Class', 'DTSTART:20261204T' + hour + '0000', 'DTEND:20261204T' + hour + '4500', 'RRULE:FREQ=DAILY;COUNT=3']));
 const tasks = storeCreates((await parse(make('10', 0))).events), rows = (await parse(make('14', 1))).events;
 const p = preview(rows, tasks); assert.equal(p.createRows.length, 0); assert.equal(p.proposals.length, 1);
 const result = applied(tasks, p.proposals[0]); assert.equal(result.tasks.length, 3); assert.ok(result.tasks.every(task => task.time === '14:00'));
 const partial = preview([], result.tasks); assert.equal(partial.proposals.length, 0); assert.equal(partial.createRows.length, 0);
});

test('overnight and all-day updates replace segments, keep stable identity and undo all segments together', async () => {
 const make = (day, seq, allDay) => wrap(event(['UID:multi', 'SEQUENCE:' + seq, 'DTSTAMP:20261202T000000Z', 'SUMMARY:Workshop', ...(allDay ? ['DTSTART;VALUE=DATE:2026120' + day, 'DTEND;VALUE=DATE:2026120' + (day + 2)] : ['DTSTART:2026120' + day + 'T233000', 'DTEND:2026120' + (day + 1) + 'T013000'])]));
 const initial = (await parse(make(4, 0, false))).events, tasks = storeCreates(initial); assert.deepEqual(tasks.map(task => task.duration), [30, 90]);
 const p = preview((await parse(make(6, 1, true))).events, tasks); assert.equal(p.proposals.length, 1); const result = applied(tasks, p.proposals[0]); assert.equal(result.tasks.length, 2); assert.ok(result.tasks.every(task => task.allDay && task.duration === 1440)); assert.deepEqual(L.undo(result.tasks, result.receipt, { now }).tasks.map(task => task.duration), [30, 90]);
});

test('conflicting revision, tentative source, missing UID and unsupported recurrence range are retained for review', async () => {
 const duplicate = await parse(wrap(event(['UID:dup','SUMMARY:First','DTSTART:20261204T100000','DTEND:20261204T110000']),event(['UID:dup','SUMMARY:Second','DTSTART:20261204T140000','DTEND:20261204T150000'])));
 assert.equal(duplicate.events[0].operation, 'unknown'); assert.equal(preview(duplicate.events, []).createRows.length, 0);
 const tentative = await parse(one({ status: 'TENTATIVE' })); assert.equal(tentative.events[0].operation, 'unknown');
 const missing = await parse(wrap(event(['SUMMARY:No UID','DTSTART:20261204T100000']))); assert.equal(preview(missing.events, []).held.length, 1);
 const range = await parse(wrap(event(['UID:r','RECURRENCE-ID;RANGE=THISANDFUTURE:20261204T100000','DTSTART:20261204T140000','DTEND:20261204T150000']))); assert.equal(range.events[0].operation, 'unknown');
});

test('update collision, tampered proposal and Undo after a new edit cannot silently overwrite data', async () => {
 const tasks = storeCreates((await parse(one())).events); tasks.push({ id:'busy', title:'Existing work',kind:'schedule',date:'2026-12-04',time:'14:00',duration:60,done:false });
 const p = preview((await parse(one({ seq: 1, hour: '14' }))).events, tasks).proposals[0]; assert.equal(p.collisions.length, 1); assert.throws(() => applied(tasks, p), /trùng giờ/);
 const tampered = clone(p); tampered.after[0].title = 'Injected'; assert.throws(() => applied(tasks, tampered, [], { allowConflicts:true }), /khớp nguồn/);
 const result = applied(tasks, p, [], { allowConflicts:true }); result.tasks.find(task=>task.id===tasks[0].id).title='Edited again'; assert.throws(() => L.undo(result.tasks, result.receipt, { now }), /chỉnh sau/);
});

test('legacy imported records require explicit linking rather than duplicate creation', async () => {
 const rows = (await parse(one({ seq:1, hour:'14' }))).events;
 const legacy = {id:'legacy',title:'Product review',kind:'schedule',date:'2026-12-04',time:'10:00',duration:45,sourceKey:'ics:review@example.test:2026-12-04T10:00:00:2026-12-04:10:00:schedule',done:false};
 const p = preview(rows,[legacy]);assert.equal(p.createRows.length,0);assert.equal(p.held[0].candidates[0].id,'legacy');
 const chosen=preview(rows.map(row=>({...row,targetId:'legacy'})),[legacy]);assert.equal(chosen.proposals.length,1);assert.equal(applied([legacy],chosen.proposals[0]).tasks[0].id,'legacy');
});

test('timezone DST transition preserves occurrence wall time; nonexistent time never becomes a guessed appointment', async () => {
 const text=wrap(event(['UID:dst','SUMMARY:NY class','DTSTART;TZID=America/New_York:20270313T090000','DTEND;TZID=America/New_York:20270313T100000','RRULE:FREQ=DAILY;COUNT=3']));
 const r=await parse(text,'file:dst.ics',{from:new Date('2027-03-12T00:00:00Z'),until:new Date('2027-03-17T00:00:00Z')});
 assert.equal(r.events.length,3);assert.equal(r.events[0].sourceOccurrenceStart,'2027-03-13T14:00:00.000Z');assert.equal(r.events[1].sourceOccurrenceStart,'2027-03-14T13:00:00.000Z');
 const invalid=await parse(wrap(event(['UID:gap','SUMMARY:Gap','DTSTART;TZID=America/New_York:20270314T023000','DTEND;TZID=America/New_York:20270314T033000'])),'file:gap.ics',{from:new Date('2027-03-12T00:00:00Z'),until:new Date('2027-03-17T00:00:00Z')});assert.equal(invalid.events.length,0);assert.ok(invalid.warnings.length);
});

test('a message edit preserves imported identity and is detected against the next feed revision', async () => {
 const tasks=storeCreates((await parse(one())).events);
 const text={operation:'update',title:'Product review',targetId:tasks[0].id,time:'16:00',sourceScope:'',sourceUid:'',eventIdentity:'',sourceSequence:0};
 const p=preview([text],tasks).proposals[0],result=applied(tasks,p);
 assert.equal(result.tasks[0].eventIdentity,tasks[0].eventIdentity);assert.equal(result.tasks[0].sourceScope,tasks[0].sourceScope);
 const next=preview((await parse(one({seq:1,hour:'14'}))).events,result.tasks,[result.receipt]);assert.equal(next.proposals[0].manualConflict,true);
});

test('an uncertain occurrence prevents a partially applied complete series snapshot', async () => {
 const make=seq=>wrap(event(['UID:uncertain-series','SEQUENCE:'+seq,'DTSTAMP:20261202T000000Z','SUMMARY:Class','DTSTART:20261204T100000','DTEND:20261204T110000','RRULE:FREQ=DAILY;COUNT=3']));
 const tasks=storeCreates((await parse(make(0))).events),rows=(await parse(make(1))).events;rows[1].operation='unknown';
 const p=preview(rows,tasks);assert.equal(p.proposals.length,0);assert.equal(p.createRows.length,0);assert.equal(p.held.length,3);
});

test('out-of-order cancellation is recorded without mutating a calendar and blocks older creation', async () => {
 const canceled=(await parse(one({seq:3,status:'CANCELLED'}))).events,p=preview(canceled,[]);
 assert.equal(p.proposals.length,0);assert.equal(p.createRows.length,0);assert.equal(p.observations.length,1);assert.equal(p.observations[0].operation,'observed-cancel');assert.deepEqual(p.observations[0].before,[]);
 const history=p.observations;assert.equal(preview(canceled,[],history).observations.length,0);
 assert.equal(preview((await parse(one({seq:2}))).events,[],history).createRows.length,0);
 assert.equal(preview((await parse(one({seq:4}))).events,[],history).createRows.length,1,'new confirmed revision may reinstate an event');
 const newer=preview((await parse(one({seq:5,status:'CANCELLED'}))).events,[],history);assert.equal(newer.observations.length,1);
 assert.equal(preview((await parse(one({seq:4}))).events,[],[...history,...newer.observations]).createRows.length,0);
});

test('whole-series cancellation respects existing occurrence revisions and requires a new revision', async () => {
 const master=wrap(event(['UID:series-cancel','SEQUENCE:4','DTSTAMP:20261202T000000Z','SUMMARY:Class','DTSTART:20261204T100000','DTEND:20261204T110000','RRULE:FREQ=DAILY;COUNT=3']));
 const tasks=storeCreates((await parse(master)).events),cancel=seq=>wrap(event(['UID:series-cancel','SEQUENCE:'+seq,'DTSTAMP:20261202T000000Z','STATUS:CANCELLED']));
 const old=preview((await parse(cancel(3))).events,tasks);assert.equal(old.proposals.length,0);assert.equal(old.skipped.length,1);
 const equal=preview((await parse(cancel(4))).events,tasks);assert.equal(equal.proposals.length,0);assert.equal(equal.held.length,1);
 const fresh=preview((await parse(cancel(5))).events,tasks);assert.equal(fresh.proposals.length,1);assert.equal(applied(tasks,fresh.proposals[0]).tasks.length,0);
});

test('an explicit revised RRULE with no future occurrences clears only its bounded series and does not infer missing events', async () => {
 const make=(seq,day)=>wrap(event(['UID:ended-series','SEQUENCE:'+seq,'DTSTAMP:20261202T000000Z','SUMMARY:Class','DTSTART:2026120'+day+'T100000','DTEND:2026120'+day+'T110000','RRULE:FREQ=DAILY;COUNT=2']));
 const tasks=storeCreates((await parse(make(0,4))).events);
 const ended=await parse(make(1,1), 'file:review.ics', {from:new Date('2026-12-03T00:00:00+07:00')});assert.equal(ended.events[0].recurrenceId,'@range');assert.equal(ended.events[0].operation,'cancel');
 const p=preview(ended.events,tasks);assert.equal(p.proposals.length,1);const result=applied(tasks,p.proposals[0]);assert.equal(result.tasks.length,0);
 const old=preview((await parse(make(0,4))).events,[],[result.receipt]);assert.equal(old.createRows.length,0);
 const future=(await parse(wrap(event(['UID:ended-series','SEQUENCE:0','DTSTAMP:20261202T000000Z','RECURRENCE-ID:20270101T100000','SUMMARY:Outside range','DTSTART:20270101T100000','DTEND:20270101T110000'])))).events;
 assert.equal(preview(future,[],[result.receipt]).createRows.length,1,'range receipt must not cancel beyond its verified range');
});
test('an all-day event given a time is no longer all-day, and an unknown length is asked for', async () => {
 const day = (await parse(wrap(event(['UID:parents', 'SEQUENCE:0', 'DTSTAMP:20261202T000000Z', 'SUMMARY:Parents', 'DTSTART;VALUE=DATE:20261204', 'DTEND;VALUE=DATE:20261205'])))).events, tasks = storeCreates(day); assert.equal(tasks[0].allDay, true);
 const message = { operation: 'update', title: 'Parents', targetTitle: 'Parents', date: '2026-12-04', time: '14:00', duration: 60, evidence: 'Đổi giờ Parents 2026-12-04 14:00 60 phút' };
 const result = applied(tasks, preview([message], tasks).proposals[0]); assert.equal(result.tasks[0].allDay, false); assert.equal(result.tasks[0].time, '14:00');
 assert.equal(applied(tasks, preview([{ ...message, title: 'Meeting', time: '', duration: 0, newTitle: 'Meeting' }], tasks).proposals[0]).tasks[0].allDay, true, 'a new name alone keeps the whole day');
 const open = (await parse(wrap(event(['UID:parents', 'SEQUENCE:1', 'DTSTAMP:20261202T000000Z', 'SUMMARY:Parents', 'DTSTART:20261204T140000'])))).events, asked = preview(open, tasks);
 assert.equal(asked.proposals.length, 0); assert.equal(asked.held.length, 1);
});

test('both sides of midnight survive an update when the user supplied the end, also in older calendars', async () => {
 const night = (seq, start, title, end = []) => wrap(event(['UID:night', 'SEQUENCE:' + seq, 'DTSTAMP:20261202T000000Z', 'SUMMARY:' + title, 'DTSTART:' + start, ...end]));
 const rows = (await parse(night(0, '20261204T230000', 'Night'))).events.map(row => ({ ...row, duration: 120 })), saved = storeCreates(rows); assert.equal(saved.length, 2);
 const shape = tasks => tasks.map(task => [task.title, task.date, task.time, task.duration]);
 for (const tasks of [saved, [...saved].reverse().map(task => ({ ...task, sourcePart: 0 }))]) {
  const next = async (...args) => { const p = preview((await parse(night(1, ...args))).events, tasks).proposals; assert.equal(p.length, 1); const result = applied(tasks, p[0]); assert.deepEqual(L.undo(result.tasks, result.receipt, { now }).tasks.map(task => task.id).sort(), tasks.map(task => task.id).sort()); return result.tasks; };
  const renamed = await next('20261204T230000', 'Late'); assert.deepEqual(shape(renamed), [['Late', '2026-12-04', '23:00', 60], ['Late', '2026-12-05', '00:00', 60]]); assert.deepEqual(renamed.map(task => task.id), saved.map(task => task.id)); assert.deepEqual(renamed.map(task => task.sourcePart), [0, 1]);
  assert.deepEqual(shape(await next('20261204T213000', 'Night')), [['Night', '2026-12-04', '21:30', 120]]);
  assert.deepEqual(shape(await next('20261204T220000', 'Night', ['DTEND:20261205T013000'])), [['Night', '2026-12-04', '22:00', 120], ['Night', '2026-12-05', '00:00', 90]]);
 }
 const evening = storeCreates((await parse(night(0, '20261204T210000', 'Night'))).events.map(row => ({ ...row, duration: 120 }))), later = applied(evening, preview((await parse(night(1, '20261204T230000', 'Night'))).events, evening).proposals[0]).tasks;
 assert.deepEqual(shape(later), [['Night', '2026-12-04', '23:00', 60], ['Night', '2026-12-05', '00:00', 60]]);
});

test('the rest of a partly added calendar is new and never replaces the days already added', async () => {
 const rows = (await parse(wrap(event(['UID:rest', 'SEQUENCE:0', 'DTSTAMP:20261202T000000Z', 'SUMMARY:Class', 'DTSTART:20261204T100000', 'DTEND:20261204T110000', 'RRULE:FREQ=DAILY;COUNT=3'])))).events, tasks = storeCreates([rows[0], rows[2]]);
 const p = preview([rows[1]], tasks); assert.equal(p.proposals.length, 0); assert.deepEqual(p.createRows.map(row => row.date), ['2026-12-05']);
 assert.equal(preview([rows[1]], tasks, [{ id: 'create-x', operation: 'create', rows }]).createRows.length, 0, 'a day that was added and then removed by hand stays removed');
 const full = preview(rows, tasks); assert.deepEqual(full.proposals[0].changes.map(change => change.before), [null]);
});

test('a newly stamped export with the same content asks nothing, keeps manual edits and still outranks older exports', async () => {
 const make = (stamp, room = 'A1') => wrap(event(['UID:stamped', 'SEQUENCE:0', 'DTSTAMP:' + stamp, 'SUMMARY:Class', 'LOCATION:' + room, 'DTSTART:20261204T100000', 'DTEND:20261204T110000', 'RRULE:FREQ=DAILY;COUNT=3']));
 const tasks = storeCreates((await parse(make('20261202T000000Z'))).events); tasks[1].title = 'My own title';
 const rows = (await parse(make('20261205T000000Z'))).events, again = preview(rows, tasks); assert.equal(again.proposals.length, 0); assert.equal(again.createRows.length, 0); assert.equal(again.skipped.length, 1); assert.equal(again.revisions.length, 3);
 const history = L.remember([], again.revisions, now); assert.equal(preview(rows, tasks, history).revisions.length, 0, 'recorded once');
 assert.equal(preview((await parse(make('20261203T000000Z', 'B2'))).events, tasks, history).proposals.length, 0, 'an export from in between is old');
 assert.equal(preview((await parse(make('20261206T000000Z', 'B2'))).events, tasks, history).proposals.length, 1);
 const next = L.remember([...history, { id: 'later', operation: 'undo' }], preview((await parse(make('20261206T000000Z'))).events, tasks, history).revisions, now); assert.equal(next.length, 2); assert.equal(next[0].rows.length, 3, 'only the newest revision is kept'); assert.ok(next[0].rows.every(row => row.sourceDtstamp.startsWith('2026-12-06')));
});

test('an export read during a lesson does not add that lesson again', async () => {
 const make = stamp => wrap(event(['UID:running', 'SEQUENCE:0', 'DTSTAMP:' + stamp, 'SUMMARY:Class', 'DTSTART:20261203T100000', 'DTEND:20261203T110000', 'RRULE:FREQ=DAILY;COUNT=3']));
 const tasks = storeCreates((await parse(make('20261202T000000Z'))).events), during = new Date('2026-12-03T10:30:00');
 const p = L.preview((await parse(make('20261203T000000Z'), 'file:review.ics', { from: during })).events, tasks, { now: +during, history: [] }); assert.equal(p.proposals.length, 0); assert.equal(p.createRows.length, 0);
});

test('compact history recognises exactly the same old sources and says why an old change cannot be undone', async () => {
 let tasks = [], history = []; const seen = [], step = async text => { const rows = typeof text === 'string' ? (await parse(text)).events : [text]; seen.push(rows); const p = preview(rows, tasks, history); assert.equal(p.proposals.length, 1); const result = applied(tasks, p.proposals[0], history, { allowManualOverwrite: true }); tasks = result.tasks; history.push(result.receipt); };
 const first = (await parse(one())).events; seen.push(first); tasks = storeCreates(first); history.push({ version: 1, id: 'create-1', operation: 'create', at: now, title: 'Product review', rows: first, before: [], after: clone(tasks), changes: [] });
 await step(one({ seq: 1, hour: '14' })); await step({ operation: 'update', title: 'Product review', targetTitle: 'Product review', time: '16:00', evidence: 'Đổi giờ Product review sang 16:00' });
 await step(one({ seq: 2, hour: '15' })); await step(one({ seq: 3, status: 'CANCELLED' }));
 const range = (await parse(wrap(event(['UID:review@example.test', 'SEQUENCE:1', 'DTSTAMP:20261202T000000Z', 'SUMMARY:Class', 'DTSTART:20261201T100000', 'DTEND:20261201T110000', 'RRULE:FREQ=DAILY;COUNT=1'])), 'file:review.ics', { from: new Date('2026-12-03T00:00:00+07:00') })).events; history.unshift({ id: 'ended', operation: 'cancel', rows: range, before: [], after: [] });
 assert.equal(L.compactHistory(history), history, 'nothing changes below the limit');
 const compact = L.compactHistory(history, 1); assert.deepEqual(compact.map(receipt => receipt.id), history.map(receipt => receipt.id)); assert.deepEqual(compact.map(receipt => !!receipt.compacted), [true, true, true, true, true, false]);
 assert.ok(compact.slice(0, -1).every(receipt => !receipt.before && !receipt.after && !receipt.changes)); assert.deepEqual(L.compactHistory(compact, 1), compact);
 const outcome = (rows, saved) => { const p = preview(rows, tasks, saved); return [p.createRows.length, p.proposals.length, p.observations.length, p.held.length, p.skipped.length]; };
 for (const rows of [...seen, range, (await parse(one({ seq: 4 }))).events, (await parse(one({ seq: 3 }))).events, (await parse(one({ seq: 9 }), 'file:other.ics')).events]) assert.deepEqual(outcome(rows, compact), outcome(rows, history));
 assert.equal(outcome(seen[0], compact)[0], 0, 'the cancelled event stays cancelled');
 assert.equal(L.undo(tasks, compact.at(-1), { now }).tasks[0].time, '15:00'); assert.throws(() => L.undo(tasks, compact[2], { now }), /chỉ còn giữ tóm tắt/);
});
test('a calendar read again during an event keeps the days already past, also through Undo', async () => {
 const make = (stamp, title, start = '20261203', end = '20261206') => wrap(event(['UID:camp', 'SEQUENCE:0', 'DTSTAMP:' + stamp, 'SUMMARY:' + title, 'DTSTART;VALUE=DATE:' + start, 'DTEND;VALUE=DATE:' + end]));
 const tasks = storeCreates((await parse(make('20261202T000000Z', 'Camp'))).events), third = new Date('2026-12-05T08:00:00'), read = async (...args) => (await parse(make(...args), 'file:review.ics', { from: third })).events, look = rows => L.preview(rows, tasks, { now: +third, history: [] });
 assert.deepEqual(tasks.map(task => task.date), ['2026-12-03', '2026-12-04', '2026-12-05']);
 const same = look(await read('20261205T000000Z', 'Camp')); assert.equal(same.proposals.length, 0); assert.equal(same.skipped.length, 1);
 const renamed = look(await read('20261205T000000Z', 'Forest camp')); assert.deepEqual(renamed.proposals[0].changes.map(change => change.field), ['title', 'notes']);
 const result = L.apply(tasks, renamed.proposals[0], { now: +third, history: [] }); assert.deepEqual(result.tasks.map(task => task.title).sort(), ['Camp', 'Camp', 'Forest camp']);
 assert.equal(L.stateFingerprint(L.undo(result.tasks, result.receipt, { now: +third }).tasks), L.stateFingerprint(tasks));
 const longer = look(await read('20261205T000000Z', 'Camp', '20261203', '20261207')); assert.deepEqual(longer.proposals[0].after.map(task => task.date), ['2026-12-05', '2026-12-06']);
 const later = look(await read('20261205T000000Z', 'Camp', '20261207', '20261209')); assert.deepEqual(later.proposals[0].after.map(task => task.date), ['2026-12-07', '2026-12-08'], 'days that moved are still moved');
});

test('an event deleted here is not added again by a new export until the user says so', async () => {
 const weekly = stamp => wrap(event(['UID:review@example.test', 'SEQUENCE:0', 'DTSTAMP:' + stamp, 'SUMMARY:Class', 'DTSTART:20261204T100000', 'DTEND:20261204T110000', 'RRULE:FREQ=DAILY;COUNT=3']));
 const single = stamp => one().replace('20261202T000000Z', stamp), yes = (row, operation) => ({ ...row, operation, operationDecision: { operation, evidenceHash: F.hash(row.evidence), at: now } });
 for (const [make, count] of [[single, 1], [weekly, 3]]) {
  const first = (await parse(make('20261202T000000Z'))).events, history = [{ version: 1, id: 'create-1', operation: 'create', at: now, rows: first, before: [], after: storeCreates(first), changes: [] }], rows = (await parse(make('20261203T000000Z'))).events;
  const asked = preview(rows, [], history); assert.equal(asked.createRows.length, 0); assert.equal(asked.held.length, count);
  const question = asked.held.filter(item => item.row.operation === 'unknown'); assert.equal(question.length, 1, 'one question for the whole class'); assert.match(question[0].reason, /đã xóa lịch này/); assert.equal(F.missing(F.normalize(question[0].row))[0], 'operation');
  const pending = asked.held.map(item => item.row), decide = operation => pending.map(row => row === question[0].row ? yes(row, operation) : row);
  assert.equal(preview(pending, [], history).held.length, count, 'still waiting for the answer');
  assert.equal(preview(decide('create'), [], history).createRows.length, count);
  const ignored = preview(decide('ignore'), [], history); assert.equal(ignored.createRows.length, 0); assert.equal(ignored.held.length, 0);
  const cancelled = { id: 'cancel-1', operation: 'cancel', rows: first.map(row => ({ ...row, operation: 'cancel', sourceDtstamp: '2026-12-02T12:00:00Z' })), before: [], after: [] };
  assert.equal(preview(rows, [], [...history, cancelled]).createRows.length, count, 'an event the source cancelled and reopened comes back');
 }
});
// One calendar file read again and again, through the same steps as the import window.
async function student(t) {
 const A = require('./source-actions.cjs'); let state = { tasks: [], importQueue: [], sourceHistory: [] }, count = 0;
 const step = (input, day) => { state = JSON.parse(JSON.stringify(A.mutate(state, input, { now: +new Date(day + 'T08:00:00') }))); };
 const api = {
  days: () => state.tasks.map(task => task.date.slice(5)).sort(), waiting: () => state.importQueue.flatMap(batch => batch.rows), questions: () => api.waiting().filter(row => F.missing(F.normalize(row, { userDecision: true }))?.[0] === 'operation'),
  read: async (text, day) => { const rows = (await parse(text, 'file:review.ics', { from: new Date(day + 'T08:00:00'), until: new Date(+new Date(day + 'T08:00:00') + 60 * 86400000) })).events; state.importQueue.push({ id: 'b' + ++count, label: 'x', scope: 'file:review.ics', rows, settings: {} }); step({ action: 'prepare' }, day); },
  answer: (operation, day) => { const [row] = api.questions(), batch = state.importQueue.find(item => item.rows.some(other => other.sourceKey === row.sourceKey)); step({ action: 'decide', batchId: batch.id, sourceKey: row.sourceKey, evidenceHash: F.hash(row.evidence), operation }, day); step({ action: 'prepare' }, day); },
  apply: day => { for (const batch of [...state.importQueue]) for (const proposal of L.preview(batch.rows, state.tasks, { history: state.sourceHistory, now: +new Date(day + 'T08:00:00') }).proposals) step({ action: 'apply', batchId: batch.id, proposal }, day); },
  remove: keep => { state.tasks = state.tasks.filter(keep || (() => false)); }
 };
 return api;
}
const lessons = (stamp, rule = 'COUNT=3', extra = []) => wrap(event(['UID:w', 'DTSTAMP:' + stamp + 'T000000Z', 'SUMMARY:Class', 'DTSTART:20300107T090000', 'DTEND:20300107T100000', 'RRULE:FREQ=WEEKLY;' + rule, ...extra]));
const visit = (stamp, title = 'Dentist') => wrap(event(['UID:s', 'DTSTAMP:' + stamp + 'T000000Z', 'SUMMARY:' + title, 'DTSTART:20300121T090000', 'DTEND:20300121T100000']));
const camp = (stamp, end) => wrap(event(['UID:c', 'DTSTAMP:' + stamp + 'T000000Z', 'SUMMARY:Camp', 'DTSTART;VALUE=DATE:20300103', 'DTEND;VALUE=DATE:' + end]));

test('a class the source cancelled and opened again comes back without a question', async t => {
 for (const gone of [['COUNT=3', ['STATUS:CANCELLED']], ['UNTIL=20291231T000000', []]]) {
  const s = await student(t); await s.read(lessons('20300101'), '2030-01-02'); assert.deepEqual(s.days(), ['01-07', '01-14', '01-21']);
  await s.read(lessons('20300102', ...gone), '2030-01-02'); s.apply('2030-01-02'); assert.deepEqual(s.days(), []);
  await s.read(lessons('20300103'), '2030-01-03'); assert.deepEqual(s.days(), ['01-07', '01-14', '01-21']); assert.equal(s.waiting().length, 0);
 }
});

test('the answer about a deleted event is remembered until the source changes it', async t => {
 for (const [make, days, changed] of [[visit, ['01-21'], stamp => visit(stamp, 'Dentist, room 2')], [lessons, ['01-07', '01-14', '01-21'], stamp => lessons(stamp, 'COUNT=4')]]) for (const word of ['ignore', 'cancel', 'update']) {
  const s = await student(t); await s.read(make('20300101'), '2030-01-02'); s.remove();
  await s.read(make('20300102'), '2030-01-02'); await s.read(make('20300103'), '2030-01-03'); assert.equal(s.questions().length, 1, 'two waiting exports ask one question'); assert.equal(s.waiting().length, days.length);
  s.answer(word, '2030-01-03'); assert.deepEqual([s.days(), s.waiting().length], [[], 0]);
  await s.read(make('20300103'), '2030-01-03'); await s.read(make('20300104'), '2030-01-04'); assert.deepEqual([s.days(), s.waiting().length], [[], 0], 'an unchanged event is not asked about again');
  await s.read(changed('20300105'), '2030-01-05'); assert.equal(s.questions().length, 1, 'a changed event is');
  s.answer('create', '2030-01-05'); assert.equal(s.days().length, make === visit ? 1 : 4); assert.equal(s.waiting().length, 0);
 }
});

test('a class without an end that was skipped stays skipped as time goes on', async t => {
 const s = await student(t), daily = stamp => lessons(stamp, 'INTERVAL=1'); await s.read(daily('20300101'), '2030-01-02'); s.remove(); await s.read(daily('20300102'), '2030-01-02'); s.answer('ignore', '2030-01-02');
 await s.read(daily('20300120'), '2030-01-20'); assert.deepEqual([s.days(), s.waiting().length], [[], 0]);
});

test('skipping one tentative lesson keeps the rest of the class', async t => {
 const s = await student(t), tentative = event(['UID:w', 'DTSTAMP:20300101T000000Z', 'RECURRENCE-ID:20300114T090000', 'STATUS:TENTATIVE', 'SUMMARY:Class', 'DTSTART:20300114T090000', 'DTEND:20300114T100000']);
 await s.read(lessons('20300101').replace('END:VCALENDAR', tentative.concat('END:VCALENDAR').join('\r\n')), '2030-01-02'); assert.equal(s.questions().length, 1);
 s.answer('ignore', '2030-01-02'); assert.deepEqual([s.days(), s.waiting().length], [['01-07', '01-21'], 0]);
});

test('days already past stay when an event that was over is extended, and deleted days are asked about', async t => {
 const s = await student(t); await s.read(camp('20300101', '20300105'), '2030-01-02'); await s.read(camp('20300105', '20300107'), '2030-01-05'); s.apply('2030-01-05'); assert.deepEqual([s.days(), s.waiting().length], [['01-03', '01-04', '01-05', '01-06'], 0]);
 const left = await student(t); await left.read(camp('20300101', '20300106'), '2030-01-02'); left.remove(task => task.date === '2030-01-03'); await left.read(camp('20300104', '20300106'), '2030-01-04'); left.apply('2030-01-04');
 assert.deepEqual(left.days(), ['01-03']); assert.equal(left.questions().length, 1); left.answer('create', '2030-01-04'); assert.deepEqual(left.days(), ['01-03', '01-04', '01-05']);
});

test('remove a make-up after the original lesson date, retaining earlier lessons', async t => {
 for (const exclude of [[], ['EXDATE:20300114T090000']]) {
  const s = await student(t), moved = event(['UID:w', 'DTSTAMP:20300101T000000Z', 'RECURRENCE-ID:20300114T090000', 'SUMMARY:Make-up', 'DTSTART:20300125T140000', 'DTEND:20300125T150000']);
  await s.read(lessons('20300101').replace('END:VCALENDAR', moved.concat('END:VCALENDAR').join('\r\n')), '2030-01-02');
  assert.deepEqual(s.days(), ['01-07','01-21','01-25']);
  await s.read(lessons('20300116','COUNT=3',exclude),'2030-01-16'); s.apply('2030-01-16');
  assert.deepEqual(s.days(), ['01-07','01-21']);
 }
});
test('a pending class update can be applied after its first lesson ends', async t => {
 const s = await student(t); await s.read(lessons('20300101'),'2030-01-02');
 await s.read(lessons('20300102','COUNT=4'),'2030-01-02'); s.apply('2030-01-08');
 assert.deepEqual(s.days(), ['01-07','01-14','01-21','01-28']); assert.equal(s.waiting().length,0);
});
test('a single deleted lesson can be declined without losing other changes', async t => {
 for (const choice of ['ignore','create']) {
  const s = await student(t); await s.read(lessons('20300101'),'2030-01-02'); s.remove(task=>task.date!=='2030-01-14');
  await s.read(lessons('20300102','COUNT=4'),'2030-01-02'); assert.deepEqual(s.questions().map(r=>r.date),['2030-01-14']);
  s.answer(choice,'2030-01-02'); s.apply('2030-01-02');
  assert.deepEqual(s.days(),choice==='ignore'?['01-07','01-21','01-28']:['01-07','01-14','01-21','01-28']);
  await s.read(lessons('20300103','COUNT=4'),'2030-01-03'); assert.equal(s.waiting().length,0);
  if(choice==='ignore'){await s.read(lessons('20300104','COUNT=4').replace('Class','New'),'2030-01-04'); assert.equal(s.questions().length,1);}
 }
});
test('a newer reopening displaces the pending whole-event cancellation', async t => {
 const s = await student(t); await s.read(visit('20300101'),'2030-01-02');
 await s.read(visit('20300102').replace('END:VEVENT','STATUS:CANCELLED\r\nEND:VEVENT'),'2030-01-02');
 assert.equal(s.waiting().length,1);
 await s.read(visit('20300103').replaceAll('20300121','20300122'),'2030-01-03');
 assert.deepEqual(s.waiting().map(row=>row.operation),['create']); s.apply('2030-01-03');
 assert.deepEqual(s.days(),['01-22']); assert.equal(s.waiting().length,0);
});

test('the same file after manual deletion needs explicit consent and can be restored', async t => {
 for (const make of [visit,lessons]) {
  const s=await student(t),text=make('20300101'),day='2030-01-02';
  await s.read(text,day);const original=s.days();s.remove();
  await s.read(text,day);assert.deepEqual(s.days(),[]);assert.equal(s.questions().length,1);
  s.answer('create',day);assert.deepEqual(s.days(),original);
 }
});
test('a pending class can add its only remaining lesson after all saved ones ended', async t => {
 const s=await student(t);await s.read(lessons('20300101','COUNT=1'),'2030-01-02');
 await s.read(lessons('20300102','COUNT=2'),'2030-01-02');s.apply('2030-01-08');
 assert.deepEqual(s.days(),['01-07','01-14']);assert.equal(s.waiting().length,0);
});

test('moving a meeting changes its destination day as well as its hour',()=>{
 const row=require('./inbox.cjs').parse('Move Meeting from 2026-12-04 10:00 to 2026-12-06 16:00').rows[0];
 const tasks=[{id:'a',kind:'schedule',title:'Meeting',date:'2026-12-04',time:'10:00',duration:60}];
 const result=L.apply(tasks,L.preview([row],tasks,{now}).proposals[0],{now}).tasks[0];
 assert.deepEqual([result.date,result.time],['2026-12-06','16:00']);
});
test('a dated cancellation in a message leaves same-title appointments on other days or hours',()=>{
 const rows=require('./inbox.cjs').parse('Meeting 2026-12-04 10:00 60 min\nMeeting 2026-12-05 10:00 60 min\nMeeting 2026-12-05 12:00 60 min\nCancel Meeting 2026-12-05 10:00').rows;
 const s=require('./source-actions.cjs').mutate({tasks:[],importQueue:[{id:'batch',rows}]},{action:'prepare'},{now});
 assert.deepEqual(s.tasks.map(t=>[t.date,t.time]),[['2026-12-04','10:00'],['2026-12-05','12:00']]);
});
