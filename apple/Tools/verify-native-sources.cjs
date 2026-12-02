#!/usr/bin/env node
'use strict';
// Real execution of bundled JS. This does not compile Swift or execute EventKit.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
process.env.TZ = 'Asia/Ho_Chi_Minh';
const root = path.resolve(__dirname, '../..');
const resources = path.join(root, 'apple/Packages/FRICore/Sources/FRICore/Resources');
const output = path.join(root, 'output/apple-source-followup-2026-12-02/native-source-runtime.json');
const context = vm.createContext({});
const report = { at: new Date().toISOString(), host: process.platform, node: process.version, timezone: process.env.TZ,
 scope: 'Exact Apple resource JavaScript executed in Node VM with synthetic sources; not Swift/JavaScriptCore/EventKit execution',
 nativeExecution: false, resources: [], checks: [] };
vm.runInContext('var window = globalThis;', context);
for (const name of ['source-intent.cjs', 'import-plan.cjs', 'inbox.cjs', 'source-lifecycle.cjs', 'source-actions.cjs', 'native-source.cjs']) {
 let file = path.join(resources, name), bytes = fs.readFileSync(file);
 if (/^\.\.\/[\w./-]+\.cjs$/.test(bytes.toString('utf8'))) { file = path.resolve(resources, bytes.toString('utf8')); bytes = fs.readFileSync(file); }
 report.resources.push({ name, target: path.relative(root, file).replaceAll('\\', '/'), sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
 vm.runInContext(bytes.toString('utf8'), context, { filename: name, timeout: 10000 });
}
const F = context.FriImport, N = context.FriNativeSource, L = context.FriSourceLifecycle, A = context.FriSourceActions;
const now = Date.parse('2030-01-01T00:00:00+07:00');
const plain = x => JSON.parse(JSON.stringify(x));
const initial = () => ({ version: 1, tasks: [], drafts: [], settings: {}, tabs: [], active: '2030-01-01', importQueue: [], sourceLibrary: [], sourceHistory: [], finished: [] });
const stage = (state, id, rows) => ({ ...state, importQueue: [...state.importQueue, { id, label: id, rows: plain(rows) }] });
const mutate = (state, input) => plain(A.mutate(state, input, { now }));
const prepare = state => mutate(state, { action: 'prepare' });
const preview = (state, id) => plain(L.preview(state.importQueue.find(b => b.id === id).rows.map(r => F.normalize(r, { userDecision: true })), state.tasks, { now, history: state.sourceHistory }));
const event = (extra = {}) => ({ '@type': 'Event', '@id': 'workshop', name: 'Nhóm nghiên cứu', startDate: '2030-01-05T09:00:00+07:00', endDate: '2030-01-05T10:00:00+07:00', dateModified: '2030-01-01T09:00:00+07:00', ...extra });
const json = (value = event(), scope = 'url:https://school.example/calendar') => plain(N.structuredEvents(JSON.stringify(value), { sourceScope: scope }).rows);
const ek = (extra = {}) => plain(N.eventKit([{ title: 'Nhóm nghiên cứu', date: '2030-01-05', time: '09:00', duration: 60, allDay: false,
 calendarIdentifier: 'calendar-A', externalIdentifier: 'server-UID', localIdentifier: 'local-ID', recurring: false,
 status: 'confirmed', lastModified: '2030-01-01T02:00:00.000Z', ...extra }]).rows);
function check(name, run) {
 try { run(); report.checks.push({ name, status: 'PASS' }); }
 catch (error) { report.checks.push({ name, status: 'FAIL', error: error.stack }); }
}
check('JSON-LD nested graph keeps evidence, source identity, offset and duration', () => {
 const read = N.structuredEvents('<script type="application/ld+json">' + JSON.stringify({ '@graph': [event({ '@type': ['Thing', 'MusicEvent'], location: { name: 'Hall' } })] }) + '</script>', { sourceScope: 'url:test' });
 assert.equal(read.rows.length, 1); const row = read.rows[0];
 assert.equal(row.operation, 'create'); assert.equal(row.date, '2030-01-05'); assert.equal(row.time, '09:00'); assert.equal(row.duration, 60);
 assert.equal(row.location, 'Hall'); assert.equal(row.sourceUid, 'workshop'); assert.equal(row.sourceDtstamp, '2030-01-01T02:00:00.000Z'); assert.match(row.evidence, /2030-01-05/);
});
check('JSON-LD create, reread, rename and move require preview; Apply and Undo retain identity', () => {
 let state = prepare(stage(initial(), 'create', json())); const original = plain(state.tasks[0]); assert.equal(state.tasks.length, 1);
 state = prepare(stage(state, 'same', json())); assert.equal(state.tasks.length, 1); assert.equal(state.importQueue.length, 0);
 state = prepare(stage(state, 'move', json(event({ name: 'Nhóm thiết kế', eventStatus: 'https://schema.org/EventRescheduled', startDate: '2030-01-05T11:00:00+07:00', endDate: '2030-01-05T12:00:00+07:00', dateModified: '2030-01-02T02:00:00Z' }))));
 assert.deepEqual(state.tasks[0], original); const p = preview(state, 'move').proposals[0]; assert.equal(p.operation, 'update');
 state = mutate(state, { action: 'apply', batchId: 'move', proposal: p }); assert.equal(state.tasks.length, 1); assert.equal(state.tasks[0].id, original.id); assert.equal(state.tasks[0].time, '11:00'); assert.equal(state.tasks[0].title, 'Nhóm thiết kế');
 state = mutate(plain(state), { action: 'undo', receiptId: state.sourceHistory.at(-1).id }); assert.deepEqual(state.tasks[0], original);
});
check('JSON-LD cancellation without dates is retained, reviewed and cannot be resurrected by old source', () => {
 let state = prepare(stage(initial(), 'create', json()));
 const rows = json({ '@type': 'Event', '@id': 'workshop', name: 'Nhóm nghiên cứu', eventStatus: { '@id': 'https://schema.org/EventCancelled' }, dateModified: '2030-01-03T00:00:00Z' });
 assert.equal(rows[0].operation, 'cancel'); assert.equal(rows[0].date, '');
 state = prepare(stage(state, 'cancel', rows)); assert.equal(state.tasks.length, 1); const p = preview(state, 'cancel').proposals[0];
 assert.equal(p.operation, 'cancel'); state = mutate(state, { action: 'apply', batchId: 'cancel', proposal: p }); assert.equal(state.tasks.length, 0);
 const receipt = state.sourceHistory.at(-1).id; state = prepare(stage(plain(state), 'old', json())); assert.equal(state.tasks.length, 0);
 state = mutate(state, { action: 'undo', receiptId: receipt }); assert.equal(state.tasks.length, 1);
});
check('Unseen cancellation records a tombstone without deleting another source', () => {
 const canceled = json(event({ eventStatus: 'EventCancelled', dateModified: '2030-01-03T00:00:00Z' }));
 let state = prepare(stage(initial(), 'cancel', canceled)); assert.equal(state.tasks.length, 0); assert.equal(state.sourceHistory[0].operation, 'observed-cancel');
 state = prepare(stage(state, 'old', json())); assert.equal(state.tasks.length, 0);
});
check('Missing UID, missing scope, postponed, unknown status and unexpanded recurrence ask for review', () => {
 const cases = [json(event({ '@id': undefined })), json(event(), ''), json(event({ eventStatus: 'EventPostponed' })), json(event({ eventStatus: 'AlienStatus' })), json(event({ eventSchedule: { repeatFrequency: 'P1W' } }))];
 for (const rows of cases) { assert.equal(rows[0].operation, 'unknown'); const state = prepare(stage(initial(), 'held', rows)); assert.equal(state.tasks.length, 0); assert.equal(state.importQueue[0].rows.length, 1); }
});
check('Floating, invalid and incomplete rescheduled times are not invented or inherited', () => {
 for (const value of ['2030-01-05T09:00:00', '2030-02-30T09:00:00Z', '2030-01-05T25:00:00Z']) assert.equal(json(event({ startDate: value }))[0].time, '');
 const row = json(event({ eventStatus: 'EventRescheduled', endDate: undefined }))[0]; assert.equal(row.operation, 'unknown');
 const state = prepare(stage(prepare(stage(initial(), 'base', json())), 'incomplete', [row])); assert.equal(state.tasks[0].time, '09:00'); assert.equal(preview(state, 'incomplete').proposals.length, 0);
});
check('Absent source revision never becomes import time; conflicting source needs explicit evidence review', () => {
 const first = json(event({ dateModified: undefined })); assert.equal(first[0].sourceDtstamp, '');
 let state = prepare(stage(prepare(stage(initial(), 'base', first)), 'changed', json(event({ dateModified: undefined, name: 'Changed' }))));
 assert.equal(state.tasks.length, 1); assert.equal(state.tasks[0].title, 'Nhóm nghiên cứu'); const p = preview(state, 'changed').proposals[0]; assert.equal(p.sourceRevisionConflict, true);
 const before = JSON.stringify(state); assert.throws(() => mutate(state, { action: 'apply', batchId: 'changed', proposal: p })); assert.equal(JSON.stringify(state), before);
 state = mutate(state, { action: 'apply', batchId: 'changed', proposal: p, allowSourceRevision: true }); assert.equal(state.tasks[0].title, 'Changed'); assert.equal(state.sourceHistory.at(-1).sourceRevisionConfirmed, true);
 state = prepare(stage(state, 'old-again', first)); assert.equal(state.tasks[0].title, 'Changed');
});
check('Same UID on distinct source pages has distinct identity', () => {
 const a = json(event(), 'url:a')[0], b = json(event(), 'url:b')[0]; assert.notEqual(a.eventIdentity, b.eventIdentity);
 assert.equal(L.preview([a, b], [], { now }).createRows.length, 2);
});
check('A missing new revision is unknown, not silently older than a saved dated native source', () => {
 let state = prepare(stage(initial(), 'dated', json()));
 state = prepare(stage(state, 'unknown-date', json(event({ dateModified: undefined, name: 'Current notice' }))));
 const p = preview(state, 'unknown-date').proposals[0]; assert.equal(p.sourceRevisionConflict, true);
 assert.throws(() => mutate(state, { action: 'apply', batchId: 'unknown-date', proposal: p }));
 state = mutate(state, { action: 'apply', batchId: 'unknown-date', proposal: p, allowSourceRevision: true });
 assert.equal(state.tasks[0].title, 'Current notice');
 const older = L.preview(json(event({ name: 'Old dated notice', dateModified: '2029-12-31T00:00:00Z' })), state.tasks, { now, history: state.sourceHistory });
 assert.equal(older.proposals.length, 0); assert.equal(older.skipped.length, 1);
});
check('Partial read and empty read never cancel unseen events', () => {
 let state = prepare(stage(initial(), 'base', json())); const tasks = plain(state.tasks);
 state = prepare(stage(state, 'empty', [])); assert.deepEqual(state.tasks, tasks); assert.equal(state.sourceHistory.length, 1);
});
check('EventKit singleton survives moved start and changed local identifier using scoped server UID', () => {
 const a = ek(), b = ek({ time: '11:00', localIdentifier: 'after-sync', lastModified: '2030-01-02T02:00:00Z' }); assert.equal(a[0].eventIdentity, b[0].eventIdentity);
 let state = prepare(stage(initial(), 'base', a)); const id = state.tasks[0].id; state = prepare(stage(state, 'move', b)); assert.equal(state.tasks[0].time, '09:00');
 state = mutate(state, { action: 'apply', batchId: 'move', proposal: preview(state, 'move').proposals[0] }); assert.equal(state.tasks.length, 1); assert.equal(state.tasks[0].id, id); assert.equal(state.tasks[0].time, '11:00');
});
check('EventKit recurrence identity uses original occurrence, separating siblings after detaching', () => {
 const first = ek({ recurring: true, occurrenceDate: '2030-01-05T02:00:00Z' });
 const moved = ek({ recurring: true, occurrenceDate: '2030-01-05T02:00:00Z', date: '2030-01-06', time: '10:00', lastModified: '2030-01-02T00:00:00Z' });
 const sibling = ek({ recurring: true, occurrenceDate: '2030-01-12T02:00:00Z', date: '2030-01-12' });
 assert.equal(first[0].eventIdentity, moved[0].eventIdentity); assert.notEqual(first[0].eventIdentity, sibling[0].eventIdentity);
 let state = prepare(stage(initial(), 'base', [...first, ...sibling])); assert.equal(state.tasks.length, 2); state = prepare(stage(state, 'move', moved));
 const p = preview(state, 'move').proposals[0]; assert.equal(p.before.length, 1); state = mutate(state, { action: 'apply', batchId: 'move', proposal: p });
 assert.deepEqual(state.tasks.map(t => t.date).sort(), ['2030-01-06', '2030-01-12']);
});
check('EventKit cancellation affects only its occurrence and Undo restores it', () => {
 const first = ek({ recurring: true, occurrenceDate: '2030-01-05T02:00:00Z' }), sibling = ek({ recurring: true, occurrenceDate: '2030-01-12T02:00:00Z', date: '2030-01-12' });
 let state = prepare(stage(initial(), 'base', [...first, ...sibling]));
 state = prepare(stage(state, 'cancel', ek({ recurring: true, occurrenceDate: '2030-01-05T02:00:00Z', status: 'canceled', duration: 0, lastModified: '2030-01-03T00:00:00Z' })));
 const p = preview(state, 'cancel').proposals[0]; assert.equal(p.operation, 'cancel'); state = mutate(state, { action: 'apply', batchId: 'cancel', proposal: p });
 assert.equal(state.tasks.length, 1); assert.equal(state.tasks[0].date, '2030-01-12'); state = mutate(state, { action: 'undo', receiptId: state.sourceHistory.at(-1).id }); assert.equal(state.tasks.length, 2);
});
check('EventKit uncertain status, absent occurrence and long events stay held; no truncation to 24h', () => {
 for (const extra of [{ status: 'tentative' }, { recurring: true, occurrenceDate: '' }, { duration: 2880 }, { crossesMidnight: true }, { calendarIdentifier: '' }, { externalIdentifier: '', localIdentifier: '' }]) {
  const rows = ek(extra); assert.equal(rows[0].operation, 'unknown'); assert.equal(prepare(stage(initial(), 'held', rows)).tasks.length, 0);
 }
 assert.equal(ek({ duration: 2880 })[0].duration, 0);
});
check('Legacy JSON-LD and EventKit records require explicit linking instead of duplicate creation', () => {
 for (const [rows, key] of [[json(), 'event:workshop:2030-01-05:09:00:schedule'], [ek(), 'eventkit:local-ID:1893808800:2030-01-05:09:00:schedule']]) {
  const task = { id: 'legacy', title: 'Nhóm nghiên cứu', kind: 'schedule', date: '2030-01-05', time: '09:00', duration: 60, sourceKey: key };
  const p = L.preview(rows, [task], { now }); assert.equal(p.createRows.length, 0); assert.equal(p.proposals.length, 0); assert.equal(p.held.length, 1); assert.equal(p.held[0].candidates[0].id, 'legacy');
 }
});
check('EventKit local-to-server identity transition is held when a previous local record exists', () => {
 const state = prepare(stage(initial(), 'local', ek({ externalIdentifier: '' })));
 const p = L.preview(ek(), state.tasks, { now, history: state.sourceHistory }); assert.equal(p.createRows.length, 0); assert.equal(p.held.length, 1);
});
check('EventKit full sync changing only local ID is an idempotent reread', () => {
 const state = prepare(stage(initial(), 'base', ek()));
 const p = L.preview(ek({ localIdentifier: 'new-local-ID' }), state.tasks, { now, history: state.sourceHistory });
 assert.equal(p.createRows.length, 0); assert.equal(p.proposals.length, 0); assert.equal(p.held.length, 0); assert.equal(p.skipped.length, 1);
});
check('Several pending source versions select newest revision independent of order', () => {
 const old = json(), newer = json(event({ startDate: '2030-01-05T11:00:00+07:00', endDate: '2030-01-05T12:00:00+07:00', dateModified: '2030-01-02T00:00:00Z' }));
 for (const rows of [[...old, ...newer], [...newer, ...old]]) { const state = prepare(stage(initial(), 'versions', rows)); assert.equal(state.tasks.length, 1); assert.equal(state.tasks[0].time, '11:00'); }
});
check('Manual edits and stale previews remain protected for native sources', () => {
 let state = prepare(stage(initial(), 'base', json())); state = prepare(stage(state, 'move', json(event({ dateModified: '2030-01-02T00:00:00Z', startDate: '2030-01-05T11:00:00+07:00', endDate: '2030-01-05T12:00:00+07:00' }))));
 const stale = preview(state, 'move').proposals[0]; state.tasks[0].title = 'Manual'; const before = JSON.stringify(state);
 assert.throws(() => mutate(state, { action: 'apply', batchId: 'move', proposal: stale })); assert.equal(JSON.stringify(state), before);
 const fresh = preview(state, 'move').proposals[0]; assert.equal(fresh.manualConflict, true); assert.throws(() => mutate(state, { action: 'apply', batchId: 'move', proposal: fresh }));
});
check('Invalid JSON and bounded partial imports report warnings', () => {
 assert.equal(N.structuredEvents('{bad', { sourceScope: 'test' }).rows.length, 0);
 assert.equal(N.structuredEvents('{bad', { sourceScope: 'test' }).warnings.length, 1);
 assert.throws(() => N.structuredEvents('x'.repeat(1_048_577)));
 const read = N.structuredEvents(JSON.stringify(Array.from({ length: 501 }, (_, i) => event({ '@id': String(i) }))), { sourceScope: 'test' }); assert.equal(read.rows.length, 500); assert(read.warnings.length > 0);
});
report.status = report.checks.every(item => item.status === 'PASS') ? 'PASS' : 'FAIL';
report.nativeGates = ['Swift package tests including NativeSourceTests', 'Mac source import XCTest and EventKit integration', 'iOS Simulator/device import checks'];
fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ status: report.status, checks: report.checks.length, failures: report.checks.filter(item => item.status === 'FAIL'), report: output }, null, 2));
if (report.status !== 'PASS') process.exitCode = 1;
