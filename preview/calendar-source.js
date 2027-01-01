import ICAL from 'ical.js';

const localDate = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const localTime = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
// This digest identifies content, never an event or a trusted state revision.
function digest(value) {
 let a = 2166136261, b = 5381;
 for (const c of value) { a = Math.imul(a ^ c.charCodeAt(0), 16777619); b = Math.imul(b, 33) ^ c.charCodeAt(0); }
 return 'content-v1-' + (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
const wallClock = (at, timeZone) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at)).map(v => [v.type, +v.value]));
// Without a VTIMEZONE a series runs on the bare clock of its TZID. UTC limits and
// exceptions must be read on that clock too, or they miss their day.
function onClock(t, zone) {
 if (!t || t.isDate || t.zone !== ICAL.Timezone.utcTimezone) return t;
 const p = wallClock(t.toJSDate(), zone);
 return new ICAL.Time({ year: p.year, month: p.month, day: p.day, hour: p.hour, minute: p.minute, second: p.second, isDate: false }, ICAL.Timezone.localTimezone);
}
class ClockGap extends Error {}
function instant(t, zone) {
 if (!t) return null;
 if (t.isDate) return new Date(t.year, t.month - 1, t.day);
 if (!zone || zone === 'floating' || zone === 'local') {
  const value = new Date(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  if (value.getFullYear() !== t.year || value.getMonth() !== t.month - 1 || value.getDate() !== t.day || value.getHours() !== t.hour || value.getMinutes() !== t.minute) throw new ClockGap('Thời điểm địa phương không tồn tại; cần xác nhận lại.');
  return value;
 }
 if (t.zone.tzid !== 'floating') return t.toJSDate();
 const target = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
 let value = target;
 for (let i = 0; i < 4; i++) {
  const p = wallClock(value, zone), shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second), difference = target - shown;
  if (!difference) return new Date(value);
  value += difference;
 }
 throw new ClockGap('Thời điểm địa phương không tồn tại; cần xác nhận lại.');
}
const revision = c => ({ sequence: Math.max(0, Number(c.getFirstPropertyValue('sequence')) || 0), stamp: c.getFirstPropertyValue('dtstamp')?.toString() || '' });
const compare = (a, b) => a.sequence - b.sequence || a.stamp.localeCompare(b.stamp);
const encoded = value => encodeURIComponent(String(value));

/** A snapshot is a set of explicit events, never an instruction to delete missing events. */
export function parseCalendar(text, { from = new Date(), until, sourceScope = 'calendar:unscoped' } = {}) {
 from = new Date(from); until = until ? new Date(until) : new Date(+from + 180 * 86400000);
 if (!Number.isFinite(+from) || !Number.isFinite(+until) || until < from) throw Error('Chọn khoảng ngày hợp lệ để đọc lịch.');
 if (typeof text !== 'string' || text.length > 8 * 1024 * 1024) throw Error('Chọn lịch ICS dưới 8 MB.');
 const root = new ICAL.Component(ICAL.parse(text));
 if (root.name !== 'vcalendar') throw Error('Không phải tệp VCALENDAR hợp lệ.');
 // Embedded zones belong to this source; a prior file cannot redefine the next file's zone.
 ICAL.TimezoneService.reset();
 for (const zone of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(new ICAL.Timezone(zone));
 const scope = String(sourceScope).trim().slice(0, 500) || 'calendar:unscoped';
 const rows = [], warnings = [], sourceSnapshotHash = digest(text), methodCancel = String(root.getFirstPropertyValue('method')).toUpperCase() === 'CANCEL';
 const selected = new Map(), conflicted = new Set();
 for (const component of root.getAllSubcomponents('vevent')) {
  const uid = component.getFirstPropertyValue('uid'), rid = component.getFirstPropertyValue('recurrence-id')?.toString() || 'single', key = JSON.stringify([uid, rid]);
  if (!uid) { warnings.push('Một sự kiện thiếu UID; cần chọn danh tính trước khi nhập.'); rows.push({ title: component.getFirstPropertyValue('summary') || 'Sự kiện chưa có UID', kind: 'schedule', operation: 'unknown', evidence: 'ICS thiếu UID', notes: 'Hãy xuất lại lịch có UID hoặc nhập thủ công.' }); continue; }
  const old = selected.get(key);
  if (!old || compare(revision(component), revision(old)) > 0) { selected.set(key, component); conflicted.delete(key); }
  else if (!compare(revision(component), revision(old)) && component.toString() !== old.toString()) conflicted.add(key);
 }
 const components = [...selected.entries()].filter(([key, c]) => {
  if (!conflicted.has(key)) return true;
  warnings.push('Hai bản cùng UID và phiên bản mâu thuẫn; không tự chọn một bản.');
  rows.push({ title: c.getFirstPropertyValue('summary') || '', kind: 'schedule', operation: 'unknown', evidence: 'ICS có hai nội dung khác nhau cho cùng phiên bản', sourceScope: scope, sourceUid: c.getFirstPropertyValue('uid') });
  return false;
 }).map(([, c]) => c);
 // Taken before a series is prepared for expansion: the digest is part of saved operation ids.
 const digests = new Map(components.map(c => [c, digest(c.toString())])), content = c => digests.get(c) || digest(c.toString());
 const metadata = (c, rid = 'single', target = 'event', extra = {}) => {
  const uid = String(c.getFirstPropertyValue('uid') || ''), seriesIdentity = 'ics:' + encoded(scope) + ':' + encoded(uid), rev = revision(c);
  const eventIdentity = seriesIdentity + ':' + encoded(rid);
  return { sourceScope: scope, sourceUid: uid, recurrenceId: rid, seriesIdentity, eventIdentity, sourceSequence: rev.sequence, sourceDtstamp: rev.stamp, sourceSnapshotHash, sourceTargetScope: target, sourcePart: 0,
   operationId: eventIdentity + ':' + rev.sequence + ':' + encoded(rev.stamp) + ':' + content(c), ...extra };
 };
 const canceled = c => methodCancel || String(c.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED';
 const cancelRow = (c, rid = 'single', target = 'event', extra = {}) => ({ ...metadata(c, rid, target, extra), operation: 'cancel', kind: 'schedule', title: c.getFirstPropertyValue('summary') || 'Sự kiện đã hủy', evidence: 'ICS · UID ' + c.getFirstPropertyValue('uid') + ' · ' + (methodCancel ? 'METHOD:CANCEL' : 'STATUS:CANCELLED') + (rid !== 'single' ? ' · RECURRENCE-ID ' + rid : ''), sourceKey: metadata(c, rid).eventIdentity });
 const read = (event, start, end, component, rid, extra = {}) => {
  if (canceled(component)) return [cancelRow(component, rid, extra.sourceTargetScope || 'event', extra)];
  const zone = component.getFirstProperty('dtstart')?.getParameter('tzid') || start?.zone.tzid;
  const a = instant(start, zone), b = end ? instant(end, component.getFirstProperty('dtend')?.getParameter('tzid') || zone) : null;
  if (!a) throw Error('Một sự kiện thiếu ngày bắt đầu.');
  if (b && b <= from) return [];
  const meta = metadata(component, rid, extra.sourceTargetScope || 'event', { sourceOccurrenceStart: a.toISOString(), ...extra });
  const base = { ...meta, title: event.summary || 'Sự kiện chưa có tên', kind: 'schedule', operation: String(component.getFirstPropertyValue('status')).toUpperCase() === 'TENTATIVE' ? 'unknown' : 'create', allDay: start.isDate, location: event.location || '', notes: event.description || '', evidence: 'ICS · ' + (event.summary || '') + ' · ' + start.toString() + (end ? ' · ' + end.toString() : '') };
  if (!b || b <= a) return a >= from ? [{ ...base, date: localDate(a), time: localTime(a), duration: 0, sourceKey: meta.eventIdentity + ':part:0' }] : [];
  const output = [];
  let part = 0;
  for (let cursor = new Date(a); cursor < b;) {
   if (part > 366) throw Error('Sự kiện quá dài; chọn phạm vi tối đa một năm.');
   const midnight = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1), finish = new Date(Math.min(+midnight, +b));
   if (finish > from) {
    const at = cursor.getHours() * 60 + cursor.getMinutes(), last = +finish === +midnight ? 1440 : finish.getHours() * 60 + finish.getMinutes();
    output.push({ ...base, date: localDate(cursor), time: start.isDate ? '00:00' : localTime(cursor), duration: start.isDate ? 1440 : last - at, sourcePart: part, sourceKey: meta.eventIdentity + ':part:' + part });
   }
   cursor = finish; part++;
  }
  return output;
 };
 const masters = components.filter(c => !c.hasProperty('recurrence-id'));
 const exceptions = components.filter(c => c.hasProperty('recurrence-id'));
 for (const c of masters) {
  const uid = c.getFirstPropertyValue('uid'), related = exceptions.filter(ex => ex.getFirstPropertyValue('uid') === uid);
  try {
   if (canceled(c)) { rows.push(cancelRow(c, 'single', 'series')); continue; }
   const start = c.getFirstPropertyValue('dtstart'), startZone = c.getFirstProperty('dtstart')?.getParameter('tzid');
   // Read once as moments in time, before the names of lessons are rewritten below.
   const moment = (property, date) => { try { return +instant(date, property.getParameter('tzid') || date.zone.tzid); } catch { return NaN; /* a skipped clock time names no lesson */ } };
   const excluded = c.getAllProperties('exdate').flatMap(property => property.getValues().map((date, index) => ({ property, index, at: moment(property, date) })));
   const replaced = related.map(ex => { const property = ex.getFirstProperty('recurrence-id'); return { ex, property, index: 0, at: moment(property, property.getFirstValue()) }; });
   if (start && !start.isDate && startZone && start.zone.tzid === 'floating') {
    for (const property of c.getAllProperties('rrule')) { const rule = property.getFirstValue(); rule.until = onClock(rule.until, startZone); }
    for (const property of c.getAllProperties('exdate')) property.setValues(property.getValues().map(date => onClock(date, startZone)));
    for (const ex of related) { const property = ex.getFirstProperty('recurrence-id'); property.setValue(onClock(property.getFirstValue(), startZone)); }
   }
   // The recurrence iterator expects start times. Keep the end of each explicit period separately.
   const periodEnds = new Map();
   for (const property of c.getAllProperties('rdate').filter(p => p.type === 'period')) {
    const periods = property.getValues();
    for (const period of periods) periodEnds.set(period.start.toString(), period.getEnd());
    property.resetType('date-time');
    property.setValues(periods.map(period => period.start));
   }
   // DTSTART is the first occurrence; the reader leaves it out when only RDATE lists the others.
   if (start && c.hasProperty('rdate') && !c.hasProperty('rrule') && !c.getAllProperties('rdate').some(property => property.getValues().some(date => !start.compare(date.start || date)))) {
    const first = new ICAL.Property('rdate'); first.setValue(start.clone()); c.addProperty(first);
   }
   // An exception or EXDATE may name its lesson in another zone, or by its day only. Give it
   // the start as the rule writes it: that is how the reader and saved identities know a lesson.
   const names = [...replaced, ...excluded];
   for (const item of names) item.date = item.property.getValues()[item.index];
   const differentClock = (property, date) => (property.getParameter('tzid') || '') !== (startZone || '') || date.isDate !== start.isDate || date.zone.tzid !== start.zone.tzid;
   if (start && names.length && (names.some(({ property, date }) => differentClock(property, date)) || c.getAllProperties('rdate').some(property => property.getValues().some(date => differentClock(property, date.start || date))))) {
    const last = Math.max(0, ...names.map(item => item.at || 0)) + 172800000, open = new Set(names); let occurrence, steps = 0;
    // Expanded without EXDATE, so that excluded lessons are found as well.
    c.removeAllProperties('exdate');
    const it = new ICAL.Event(c).iterator();
    while (open.size && (occurrence = it.next()) && ++steps <= 50000) {
     let at;
     try { at = +instant(occurrence, startZone || occurrence.zone.tzid); }
     catch (error) { if (error instanceof ClockGap) continue; throw error; }
     const day = occurrence.toString().slice(0, 10);
     for (const item of open) if (item.date.isDate === occurrence.isDate ? item.at === at : item.date.toString().slice(0, 10) === day) { item.date = occurrence.clone(); item.at = at; open.delete(item); }
     if (at > last) break;
    }
    for (const property of new Set(names.map(item => item.property))) { const values = names.filter(item => item.property === property).map(item => item.date); if (values.length > 1) property.setValues(values); else property.setValue(values[0]); if (property.name === 'exdate') c.addProperty(property); }
   }
   const event = new ICAL.Event(c);
   if (!event.startDate) throw Error('Một sự kiện thiếu ngày bắt đầu.');
   if (!event.isRecurring()) { rows.push(...read(event, event.startDate, event.endDate, c, 'single')); continue; }
   if (related.some(ex => ex.getFirstProperty('recurrence-id')?.getParameter('range') === 'THISANDFUTURE')) {
    rows.push({ ...metadata(c, 'single', 'series'), operation: 'unknown', kind: 'schedule', title: event.summary || '', evidence: 'ICS RANGE=THISANDFUTURE cần kiểm tra phạm vi thay đổi' });
    warnings.push('Thay đổi THISANDFUTURE cần xác nhận theo từng lần; không tự áp dụng.'); continue;
   }
   for (const ex of related.filter(ex => !canceled(ex))) event.relateException(new ICAL.Event(ex));
   const expanded = [], used = new Set(), it = event.iterator(); let occurrence, steps = 0;
   const extra = { sourceTargetScope: 'series', sourceSeriesComplete: true, sourceRangeFrom: from.toISOString(), sourceRangeUntil: until.toISOString() };
   let incomplete = false;
   while ((occurrence = it.next())) {
    if (++steps > 50000) throw Error('Quy tắc lặp quá lớn; hãy xuất khoảng ngày ngắn hơn.');
    try {
     const originalStart = instant(occurrence, startZone || occurrence.zone.tzid);
     if (originalStart > until) break;
     const rid = occurrence.toString(), ex = related.find(v => v.getFirstPropertyValue('recurrence-id')?.toString() === rid);
     if (ex && canceled(ex)) { expanded.push(cancelRow(ex, rid, 'series', { ...extra, sourceOccurrenceStart: originalStart.toISOString() })); continue; }
     const detail = event.getOccurrenceDetails(occurrence); used.add(detail.item.component);
     const end = !ex && periodEnds.get(rid) || detail.endDate;
     expanded.push(...read(detail.item, detail.startDate, end, detail.item.component, rid, { ...extra, sourceOccurrenceStart: originalStart.toISOString() }));
    } catch (error) {
     if (!(error instanceof ClockGap)) throw error;
     warnings.push(occurrence.toString() + ' · ' + error.message);
     incomplete = true;
    }
    if (expanded.length > 5000) throw Error('Chọn khoảng lịch nhỏ hơn 5.000 bản ghi.');
   }
   // EXDATE is an explicit cancellation, unlike an event missing from a partial snapshot.
   for (const { date, at } of excluded) {
    if (!Number.isFinite(at) || at > until) continue;
    if (at < from) {
     const end = periodEnds.get(date.toString()) || date.clone(); if (!periodEnds.has(date.toString())) end.addDuration(event.duration);
     if (instant(end, startZone || end.zone.tzid) <= from) continue;
    }
    expanded.push({ ...cancelRow(c, date.toString(), 'series', { ...extra, sourceOccurrenceStart: new Date(at).toISOString() }), evidence: 'ICS · UID ' + uid + ' · EXDATE ' + date.toString() });
   }
   // A moved lesson stays in the calendar even when the rule no longer lands on its old time.
   for (const { ex, property, date, at } of replaced) {
    if (used.has(ex) || canceled(ex) || excluded.some(item => item.date.isDate === date.isDate ? item.at === at : item.date.toString().slice(0, 10) === date.toString().slice(0, 10))) continue;
    if (!at) instant(date, property.getParameter('tzid') || date.zone.tzid);
    const moved = new ICAL.Event(ex);
    if (at > until && instant(moved.startDate, ex.getFirstProperty('dtstart').getParameter('tzid') || moved.startDate.zone.tzid) > until) continue;
    expanded.push(...read(moved, moved.startDate, moved.endDate, ex, date.toString(), { ...extra, sourceOccurrenceStart: new Date(at).toISOString() }));
   }
   // A gap cannot be interpreted as a removal from the source.
   if (incomplete) for (const row of expanded) { row.sourceTargetScope = 'event'; row.sourceSeriesComplete = false; }
   if (!incomplete && !expanded.length) expanded.push({ ...cancelRow(c, '@range', 'series', extra), evidence: 'ICS · UID ' + uid + ' · Quy tắc lặp không còn lần nào trong khoảng ' + localDate(from) + '–' + localDate(until) });
   rows.push(...expanded);
   warnings.push('Lịch lặp được đọc đến ' + localDate(until).split('-').reverse().join('/') + '. Chỉ phạm vi này được đối chiếu.');
  } catch (error) { warnings.push(error.message); }
 }
 for (const c of exceptions.filter(ex => !masters.some(m => m.getFirstPropertyValue('uid') === ex.getFirstPropertyValue('uid')))) {
  try {
   const property = c.getFirstProperty('recurrence-id'), date = property.getFirstValue(), rid = date.toString();
   if (property.getParameter('range')) { rows.push({ ...metadata(c, rid), operation: 'unknown', kind: 'schedule', title: c.getFirstPropertyValue('summary') || '', evidence: 'ICS RANGE cần xác nhận phạm vi' }); continue; }
   const extra = { sourceOccurrenceStart: instant(date, property.getParameter('tzid') || date.zone.tzid).toISOString() };
   if (canceled(c)) rows.push(cancelRow(c, rid, 'event', extra));
   else { const event = new ICAL.Event(c); rows.push(...read(event, event.startDate, event.endDate, c, rid, extra)); }
  } catch (error) { warnings.push(error.message); }
 }
 for (const c of root.getAllSubcomponents('vtodo')) {
  try {
   const status = String(c.getFirstPropertyValue('status')).toUpperCase();
   if (methodCancel || status === 'CANCELLED') { if (c.getFirstPropertyValue('uid')) rows.push(cancelRow(c, 'single', 'series')); else warnings.push('Thông báo hủy tác vụ thiếu UID; chưa thể đối chiếu.'); continue; }
   if (status === 'COMPLETED') { warnings.push('Tác vụ đã hoàn thành trong nguồn: ' + (c.getFirstPropertyValue('summary') || '') + '. Không tạo lịch mới hoặc suy thành yêu cầu hủy.'); continue; }
   const due = c.getFirstPropertyValue('due'), meta = c.getFirstPropertyValue('uid') ? metadata(c) : {};
   const d = due ? instant(due, c.getFirstProperty('due')?.getParameter('tzid') || due.zone.tzid) : null;
   rows.push({ ...meta, operation: 'create', title: c.getFirstPropertyValue('summary') || '', kind: 'deadline', dueDate: d ? localDate(d) : '', dueTime: !due || due.isDate ? '' : localTime(d), effortMinutes: 0, leadDays: 0, sourceKey: meta.eventIdentity || '', evidence: due ? 'ICS task · ' + due.toString() : 'ICS task missing due date' });
  } catch (error) { warnings.push(error.message); }
 }
 return { events: rows, warnings, sourceScope: scope, sourceSnapshotHash };
}
if (typeof window !== 'undefined') window.FriCalendarSource = {
 parseCalendar(text, options) {
  const result = parseCalendar(text, options);
  // Cut the snapshot before crossing the JavaScriptCore bridge so a truncated
  // series never claims that subsequent lessons were removed.
  const limit = options?.maxRows;
  if (Number.isInteger(limit) && limit > 0 && result.events.length > limit) {
   const kept = window.FriImport.limitRows(result.events, limit);
   result.warnings.push((result.events.length - kept.length) + ' lịch vượt giới hạn được bỏ qua.');
   result.events = kept;
  }
  return result;
 }
};
