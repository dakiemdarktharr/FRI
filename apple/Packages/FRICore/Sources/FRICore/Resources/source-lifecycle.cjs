(function (root) {
 'use strict';
 const F = typeof module === 'object' ? require('./import-plan.cjs') : root.FriImport;
 const clone = value => JSON.parse(JSON.stringify(value));
 const canonical = value => JSON.stringify(sortObject(value));
 function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, sortObject(value[key])]));
 }
 const clean = value => typeof value === 'string' ? value.trim() : '';
 const titleKey = value => clean(value).normalize('NFKC').toLocaleLowerCase('vi').replace(/\s+/g, ' ');
 const fields = ['title', 'kind', 'date', 'time', 'duration', 'allDay', 'location', 'notes'];
 const metadataFields = ['sourceScope', 'sourceUid', 'recurrenceId', 'seriesIdentity', 'eventIdentity', 'sourceSequence', 'sourceDtstamp', 'sourceSnapshotHash', 'sourceTargetScope', 'sourcePart', 'sourceKey', 'operationId', 'sourceOccurrenceStart', 'sourceSeriesComplete', 'sourceRangeFrom', 'sourceRangeUntil', 'evidence'];
 const contentFingerprint = task => canonical(Object.fromEntries(fields.map(key => [key, task[key] ?? (key === 'allDay' ? false : key === 'duration' ? 0 : '')])));
 const stateFingerprint = tasks => canonical([...tasks].sort((a, b) => String(a.id).localeCompare(String(b.id))));
 const compareRevision = (a, b) => {
  const sequence = (Number.isInteger(a.sourceSequence) ? a.sourceSequence : 0) - (Number.isInteger(b.sourceSequence) ? b.sourceSequence : 0);
  if (sequence) return sequence;
  // Native providers may omit a modification date. Unknown chronology needs
  // explicit review, while dated history still preserves the known floor.
  if (/^(jsonld|eventkit):/.test(a.sourceScope || '') && (!clean(a.sourceDtstamp) || !clean(b.sourceDtstamp))) return 0;
  return clean(a.sourceDtstamp).localeCompare(clean(b.sourceDtstamp));
 };
 const overlap = (a, b) => a.date === b.date && a.duration > 0 && b.duration > 0 && F.stamp(a.date, a.time) < F.stamp(b.date, b.time) + b.duration * 60000 && F.stamp(b.date, b.time) < F.stamp(a.date, a.time) + a.duration * 60000;
 const partKey = row => clean(row.eventIdentity) + ':' + (Number.isInteger(row.sourcePart) ? row.sourcePart : 0);
 const scoped = row => !!row && typeof row === 'object' && !!clean(row.eventIdentity) && !!clean(row.sourceScope) && !!clean(row.sourceUid);
 const seriesSnapshot = row => scoped(row) && row.sourceTargetScope === 'series' && row.sourceSeriesComplete === true && Number.isFinite(Date.parse(row.sourceRangeFrom)) && Number.isFinite(Date.parse(row.sourceRangeUntil));
 const inRange = (task, row) => {
  const at = Date.parse(task.sourceOccurrenceStart || task.date + 'T' + (task.time || '00:00') + ':00');
  const scheduled = F.stamp(task.date, task.time || '00:00');
  const inside = value => value >= Date.parse(row.sourceRangeFrom) && value <= Date.parse(row.sourceRangeUntil);
  return inside(at) || inside(scheduled);
 };
 const wholeSeries = row => row.sourceTargetScope === 'series' && row.sourceSeriesComplete !== true;
 const rangesOverlap = (a, b) => Date.parse(a.sourceRangeFrom) <= Date.parse(b.sourceRangeUntil) && Date.parse(b.sourceRangeFrom) <= Date.parse(a.sourceRangeUntil);
 const relevantRevision = (current, old) => {
  if (current.sourceScope !== old.sourceScope) return false;
  if (current.eventIdentity === old.eventIdentity) return true;
  if (!current.seriesIdentity || current.seriesIdentity !== old.seriesIdentity) return false;
  return wholeSeries(current) || wholeSeries(old) || seriesSnapshot(current) && (inRange(old, current) || old.recurrenceId === '@range' && rangesOverlap(current, old)) || old.recurrenceId === '@range' && inRange(current, old);
 };
 const operationKey = row => clean(row.operationId) || 'text:' + canonical({ operation: row.operation, title: row.title, targetId: row.targetId, targetTitle: row.targetTitle, targetDate: row.targetDate, targetTime: row.targetTime, date: row.date, time: row.time, duration: row.duration, evidence: row.evidence });
 const historyRows = history => history.flatMap(receipt => !receipt || receipt.operation === 'undo' ? [] : Array.isArray(receipt.rows) ? receipt.rows : []);
 // Add-only imports also share the cancellation history with source review.
 function cancelledInHistory(row, history) {
  if (!scoped(row)) return false;
  return historyRows(history).some(old => old.operation === 'cancel' && old.sourceScope === row.sourceScope &&
   old.seriesIdentity === row.seriesIdentity && compareRevision(row, old) <= 0 &&
   (wholeSeries(old) || old.eventIdentity === row.eventIdentity || old.recurrenceId === '@range' && inRange(row, old) ||
    row.recurrenceId !== 'single' && old.sourceOccurrenceStart && row.sourceOccurrenceStart === old.sourceOccurrenceStart));
 }
 function candidateTasks(row, tasks) {
  if (clean(row.targetId)) return tasks.filter(task => task.id === row.targetId);
  if (scoped(row)) {
   return tasks.filter(task => task.sourceScope === row.sourceScope && (row.sourceTargetScope === 'series' ? task.seriesIdentity === row.seriesIdentity && (!seriesSnapshot(row) || inRange(task, row)) : task.eventIdentity === row.eventIdentity));
  }
  const wanted = titleKey(row.targetTitle || row.title);
  if (!wanted) return [];
  return tasks.filter(task => titleKey(task.title) === wanted && (!row.targetDate || task.date === row.targetDate) && (!row.targetTime || task.time === row.targetTime));
 }
 function validateTask(task) {
  if (!clean(task.id) || !clean(task.title) || !['schedule', 'deadline'].includes(task.kind) || !F.validDate(task.date) || !F.validTime(task.time)) return false;
  if (!Number.isInteger(task.duration) || task.duration < 0 || task.duration > 1440 || (task.kind === 'schedule' && task.duration === 0)) return false;
  const start = Number(task.time.slice(0, 2)) * 60 + Number(task.time.slice(3));
  return start + task.duration <= 1440 && (task.kind !== 'deadline' || task.duration === 0);
 }
 function toTask(row, old, index) {
  const isSource = scoped(row), kind = ['schedule', 'deadline'].includes(row.kind) ? row.kind : old?.kind || 'schedule';
  const date = kind === 'deadline' ? row.dueDate || row.date || old?.date : row.date || old?.date;
  const time = kind === 'deadline' ? row.dueTime || row.time || old?.time : row.time || old?.time;
  // A whole day says nothing about how long the event takes once the source gives it a time.
  const duration = kind === 'deadline' ? 0 : row.duration > 0 ? row.duration : isSource && old?.allDay && row.allDay !== true ? 0 : old?.duration || 0;
  const allDay = (row.allDay === true || !isSource && old?.allDay === true) && time === '00:00' && duration === 1440;
  const task = { ...(old || {}), id: old?.id || 'source-' + F.hash((row.eventIdentity || operationKey(row)) + ':' + (row.sourcePart ?? index)), title: clean(row.newTitle || row.title) || old?.title || '', kind, date: date || '', time: time || '', duration, allDay, location: isSource ? clean(row.location) : clean(row.location) || old?.location || '', notes: isSource ? [clean(row.notes), clean(row.evidence) ? 'Source: ' + clean(row.evidence) : ''].filter(Boolean).join('\n').slice(0, 2000) : clean(row.notes) || old?.notes || '', category: old?.category || 'Personal', done: old?.done === true };
  if (isSource) for (const key of metadataFields) if (row[key] !== undefined) task[key] = row[key];
  // A message changing an imported appointment is a local edit relative to that
  // calendar feed. Retain its feed baseline so the next ICS update must flag it.
  task.sourceBaseline = isSource ? contentFingerprint(task) : old?.sourceBaseline || contentFingerprint(task);
  return task;
 }
 // Asked when an event was added before and is no longer in the calendar, so it was deleted in FRI.
 const deletedQuestion = 'Bạn đã xóa lịch này khỏi FRI sau lần nhập trước. Thêm lại hay bỏ qua?';
 const added = row => row.operation === 'create' && row.operationDecision?.operation === 'create';
 const sameEvent = (row, old) => old.eventIdentity === row.eventIdentity, samePart = (row, old) => partKey(old) === partKey(row);
 // A cancelled series or range is stored once, not under each of its lessons.
 const newestHandled = (row, history, same) => history.filter(old => same(row, old) || old.operation === 'cancel' && (wholeSeries(old) || old.recurrenceId === '@range') && relevantRevision(row, old)).reduce((latest, old) => !latest || compareRevision(old, latest) > 0 ? old : latest, null);
 // The newest handled revision was not a cancellation, so a missing task was deleted by hand.
 const deletedHere = (row, history, same = sameEvent) => { const newest = newestHandled(row, history, same); return !!newest && newest.operation !== 'cancel'; };
 const contentOf = row => F.hash(canonical(['title', 'kind', 'date', 'time', 'duration', 'allDay', 'location'].map(key => row[key] || '')));
 // "Skip" stays the answer until the source changes the event. Lessons after the
 // range read at that time belong to the same skipped class.
 function stillDeclined(rows, history) {
  const until = Math.max(...history.filter(old => old.declined).map(old => Date.parse(old.sourceRangeUntil) || 0));
  return until >= 0 && rows.every(row => { const newest = newestHandled(row, history, samePart); return newest ? newest.declined === contentOf(row) : seriesSnapshot(row) && Date.parse(row.sourceOccurrenceStart) > until; });
 }
 const ended = (task, now) => task.kind !== 'deadline' && F.stamp(task.date, task.time) + (task.duration || 0) * 60000 <= now;
 // One source event can be saved as one part per day. Older calendars gave every
 // part of an event whose end the user filled in the same number.
 function savedParts(tasks) {
  const parts = new Map();
  for (const task of [...tasks].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
   let part = Number.isInteger(task.sourcePart) ? task.sourcePart : 0;
   while (parts.has(partKey({ ...task, sourcePart: part }))) part++;
   parts.set(partKey({ ...task, sourcePart: part }), task);
  }
  return parts;
 }
 function splitAtMidnight(row, task, saved) {
  if (task.kind !== 'schedule' || !task.duration || !F.validDate(task.date) || !F.validTime(task.time)) return [task];
  const parts = [...saved.values()].filter(old => old.eventIdentity === row.eventIdentity), first = Number.isInteger(row.sourcePart) ? row.sourcePart : 0, result = [];
  let left = row.duration > 0 || parts.length < 2 ? task.duration : parts.reduce((sum, old) => sum + old.duration, 0), start = Number(task.time.slice(0, 2)) * 60 + Number(task.time.slice(3));
  for (let part = first, date = task.date; left > 0; part++, date = F.shift(date, 1), start = 0) {
   const duration = Math.min(left, 1440 - start), old = saved.get(partKey({ ...row, sourcePart: part }));
   const piece = part === first ? { ...task, duration } : { ...task, id: old?.id || 'source-' + F.hash(row.eventIdentity + ':' + part), date, time: '00:00', duration, sourcePart: part, sourceKey: clean(task.sourceKey).replace(/:part:\d+$/, ':part:' + part), category: old?.category || task.category, done: old ? old.done === true : task.done };
   piece.sourceBaseline = contentFingerprint(piece); result.push(piece); left -= duration;
  }
  return result;
 }
 function changes(before, after) {
  const result = [];
  for (const old of before) {
   const next = after.find(task => task.id === old.id);
   if (!next) result.push({ id: old.id, field: 'event', before: old.title + ' · ' + old.date + ' ' + old.time, after: null });
   else for (const key of fields) if ((old[key] ?? '') !== (next[key] ?? '')) result.push({ id: old.id, field: key, before: old[key] ?? '', after: next[key] ?? '' });
  }
  for (const next of after.filter(task => !before.some(old => old.id === task.id))) result.push({ id: next.id, field: 'event', before: null, after: next.title + ' · ' + next.date + ' ' + next.time });
  return result;
 }
 function preview(input, tasks, options = {}) {
  if (!Array.isArray(input) || !Array.isArray(tasks) || input.length > 10000 || tasks.length > 10000) throw Error('Nguồn hoặc lịch vượt giới hạn đối chiếu.');
  const history = Array.isArray(options.history) ? options.history : Array.isArray(options.receipts) ? options.receipts : [];
  const previousRows = historyRows(history), createRows = [], proposals = [], observations = [], revisions = [], held = [], skipped = [], groups = new Map();
  // A detached exception can express its RECURRENCE-ID in UTC even though
  // the saved series uses local time. Keep the saved identity across moves.
  input = input.map(row => {
   if (!scoped(row) || !row.seriesIdentity?.startsWith('ics:') || row.sourceTargetScope !== 'event' || row.targetId) return row;
   const sameSeries = old => old.sourceScope === row.sourceScope && old.seriesIdentity === row.seriesIdentity;
   if (row.recurrenceId === 'single') {
    if (row.operation === 'create' && tasks.some(old => sameSeries(old) && old.recurrenceId !== 'single')) return { ...row, sourceTargetScope: 'series' };
    return row;
   }
   if (!row.sourceOccurrenceStart) return row;
   const matches = old => sameSeries(old) && old.recurrenceId !== 'single' && old.sourceOccurrenceStart === row.sourceOccurrenceStart;
   const saved = tasks.find(matches) || previousRows.find(matches);
   return saved ? { ...row, eventIdentity: saved.eventIdentity, recurrenceId: saved.recurrenceId } : row;
  });
  // The question about a deleted event is asked anew each time, about the newest waiting export only.
  input = input.map(row => row?.clarification !== deletedQuestion ? row : { ...row, clarification: undefined, operation: row.operation === 'unknown' ? 'create' : row.operation === 'create' ? 'create' : 'ignore', declinedHere: !['unknown', 'create'].includes(row.operation) || undefined });
  const cancellations = new Set(input.filter(row => scoped(row) && wholeSeries(row) && row.operation === 'cancel').map(row => row.seriesIdentity));
  const groupKey = row => row.sourceTargetScope === 'series' || cancellations.has(row.seriesIdentity) ? row.seriesIdentity : row.eventIdentity;
  const decisionKey = row => seriesSnapshot(row) && candidateTasks(row, tasks).length ? row.eventIdentity : groupKey(row);
  const declined = new Set(input.filter(row => row?.declinedHere).map(decisionKey));
  const incompleteSeries = new Set(input.filter(row => seriesSnapshot(row) && !['create', 'update', 'cancel', 'ignore'].includes(row.operation)).map(row => row.seriesIdentity));
  const baseFingerprint = stateFingerprint(tasks), historyFingerprint = canonical(history);
  const hold = (rows, reason, candidates = []) => rows.forEach(row => held.push({ row: clone(row), reason, reasons: [reason], candidates: candidates.map(task => ({ id: task.id, title: task.title, date: task.date, time: task.time })) }));
  // Rows of an event that is not in the calendar now: new ones are added, deleted ones come back only on request.
  const bringBack = (rows, history, same) => {
   const create = rows.filter(row => row.operation === 'create'), removed = !rows.some(added) && create.find(row => deletedHere(row, history, same));
   if (!removed) createRows.push(...create.map(clone));
   else if (stillDeclined(create, history)) skipped.push({ row: clone(rows[0]), reason: 'Bạn đã chọn không thêm lại lịch này.' });
   else { hold([{ ...removed, operation: 'unknown', clarification: deletedQuestion }], deletedQuestion); hold(rows.filter(row => row !== removed), deletedQuestion); }
  };
  for (const row of input) {
   if (!row || typeof row !== 'object') continue;
   if (scoped(row) && declined.size && declined.has(decisionKey(row))) {
    if (row.operation !== 'cancel') { const { declinedHere, ...kept } = row; revisions.push({ ...clone(kept), operation: 'ignore', declined: contentOf(row) }); }
    skipped.push({ row: clone(row), reason: 'Bạn đã chọn không thêm lại lịch này.' }); continue;
   }
   const operation = row.operation || 'unknown';
   if (incompleteSeries.has(row.seriesIdentity)) { hold([row], 'Một lần trong chuỗi chưa rõ ý định. Giữ nguyên cả chuỗi để xác nhận.'); continue; }
   if (operation === 'ignore') { skipped.push({ row: clone(row), reason: 'Nguồn không yêu cầu thay đổi lịch.' }); continue; }
   if (!['create', 'update', 'cancel'].includes(operation)) { hold([row], row.clarification || 'Chưa rõ cần tạo, đổi hay hủy. Hãy xác nhận ý định.'); continue; }
   const review=F.reviewMissing(row);if(review){hold([row],review[1]);continue;}
   if (!scoped(row) && operation === 'create') { createRows.push(clone(row)); continue; }
   const key = scoped(row) ? groupKey(row) : operationKey(row);
   if (!groups.has(key)) groups.set(key, []);
   const group = groups.get(key);
   if (!group.some(old => canonical(old) === canonical(row))) group.push(row);
  }
  for (const groupedRows of groups.values()) {
   let rows = groupedRows;
   if (scoped(rows[0])) {
    // One pending inbox can contain several exports of the same event. Select a
    // coherent newest snapshot before creation; never let input order pick it.
    const snapshots = new Map();
    for (const current of rows) {
     const key = canonical([current.sourceSnapshotHash || current.operationId, current.sourceRangeFrom || '', current.sourceRangeUntil || '', current._batchId || '']);
     if (!snapshots.has(key)) snapshots.set(key, []);
     snapshots.get(key).push(current);
    }
    if (snapshots.size > 1) {
     const candidates = [...snapshots.values()].map(items => ({ rows: items, revision: items.reduce((latest, item) => compareRevision(item, latest) > 0 ? item : latest, items[0]) }));
     candidates.sort((a, b) => compareRevision(b.revision, a.revision) || Date.parse(b.rows[0].sourceRangeUntil || 0) - Date.parse(a.rows[0].sourceRangeUntil || 0));
     const winner = candidates[0];
     const ambiguous = candidates.slice(1).some(other => !compareRevision(winner.revision, other.revision) && winner.rows[0].sourceSnapshotHash !== other.rows[0].sourceSnapshotHash && (winner.rows.some(item => other.rows.some(old => partKey(old) === partKey(item) && old.operationId !== item.operationId)) || !winner.rows.some(item => other.rows.some(old => partKey(old) === partKey(item)))));
     if (ambiguous) { hold(rows, 'Có nhiều nội dung khác nhau cho cùng phiên bản trong nguồn đang chờ. Chọn bản đúng trước khi nhập.'); continue; }
     rows = winner.rows;
     for (const other of candidates.slice(1)) skipped.push({ row: clone(other.rows[0]), reason: 'Nguồn đang chờ đã có phiên bản mới hơn hoặc giống nhau.' });
    }
    const parts = new Map();
    for (const current of rows) parts.set(partKey(current) + ':' + current.operation, current);
    rows = [...parts.values()];
   }
   const row = rows[0], isSource = scoped(row), isSeries = seriesSnapshot(row) || wholeSeries(row) && row.recurrenceId === 'single' && row.operation === 'create', cancelOnly = rows.every(item => item.operation === 'cancel');
   let targets = candidateTasks(row, tasks);
   // A lesson already under way starts before the range that was read, but it is still in the source.
   if (isSeries) { const inSeries = new Set(targets), read = new Set(rows.map(current => current.eventIdentity)); targets = tasks.filter(task => inSeries.has(task) || task.sourceScope === row.sourceScope && read.has(task.eventIdentity)); }
   const ignored = isSeries ? input.filter(item => seriesSnapshot(item) && item.operation === 'ignore' && item.seriesIdentity === row.seriesIdentity && item.sourceSnapshotHash === row.sourceSnapshotHash && item._batchId === row._batchId) : [];
   if (ignored.length) targets = targets.filter(task => !ignored.some(item => item.eventIdentity === task.eventIdentity));
   if (!isSource && targets.length !== 1) { hold(rows, targets.length ? 'Có nhiều lịch phù hợp. Chọn chính xác lịch cần thay đổi.' : 'Chưa tìm thấy lịch cần thay đổi. Chọn lịch liên quan; không tạo lịch mới từ yêu cầu này.', targets); continue; }
   if (isSource && !targets.length && !row.targetId) {
    const legacy = tasks.filter(task => {
     if (task.sourceScope === 'calendar:unscoped' && row.sourceScope.startsWith('file:') && task.sourceUid === row.sourceUid && row.seriesIdentity?.startsWith('ics:')) return true;
     if (!task.eventIdentity && clean(task.sourceKey).startsWith('ics:' + row.sourceUid + ':')) return true;
     const old = clean(task.sourceKey), key = old.startsWith(clean(row.sourceKey)) ? clean(row.sourceKey) : F.olderKey(clean(row.sourceKey));
     if (!key) return false;
     if (row.sourceScope.startsWith('jsonld:') && !task.eventIdentity) return old === key || old.startsWith(key + ':') || old.startsWith(row.sourceUid + ':');
     if (row.sourceScope.startsWith('eventkit:')) return old === key || old.startsWith(key.endsWith(':') ? key : key + ':');
     return false;
    });
    if (legacy.length) { hold(rows, 'Lịch nhập từ phiên bản cũ chưa có phạm vi nguồn. Chọn lịch để liên kết, tránh tạo bản sao.', legacy); continue; }
   }
   const relevantHistory = previousRows.filter(old => isSource ? rows.some(current => relevantRevision(current, old)) : old.handled ? old.handled === handledKey(row) : operationKey(old) === operationKey(row));
   if (!isSource && relevantHistory.length) { skipped.push({ row: clone(row), reason: 'Thao tác này đã được xử lý; không áp dụng lại.' }); continue; }
   const revisionTargets = [...targets, ...relevantHistory];
   let oldSource = false, equalConflict = false;
   for (const current of rows) {
    const related = revisionTargets.filter(old => relevantRevision(current, old) && (old.eventIdentity === current.eventIdentity || wholeSeries(current) || wholeSeries(old) || old.recurrenceId === '@range' || isSeries && !rows.some(item => item.eventIdentity === old.eventIdentity)));
    for (const old of related) {
     const cmp = compareRevision(current, old);
     if (cmp < 0) oldSource = true;
     if (cmp === 0 && old.operationId && old.operationId !== current.operationId && (old.eventIdentity === current.eventIdentity || wholeSeries(current) || wholeSeries(old) || old.sourceSnapshotHash !== current.sourceSnapshotHash)) equalConflict = true;
    }
   }
   if (oldSource) { skipped.push({ row: clone(row), reason: 'Nguồn cũ hơn phiên bản đã xử lý; giữ lịch mới nhất.' }); continue; }
   const allSeen = rows.every(current => revisionTargets.some(old => old.operationId && old.operationId === current.operationId && (current.operation === 'cancel' || targets.some(task => partKey(task) === partKey(current)))));
   // A cancellation observed while the plan was absent has not been applied
   // to a stale copy added since. An explicit Undo still wins over a replay.
   const activeCancellation = item => item.operation === 'cancel' &&
    (cancelOnly ? targets.length > 0 : targets.some(task => sameEvent(item, task)));
   const undone = current => history.some(receipt => ['cancel','update'].includes(receipt.operation) &&
    receipt.rows?.some(old => old.operation === 'cancel' && current.operationId === old.operationId) &&
    history.some(item => item.undoOf === receipt.id));
   if (allSeen && !rows.some(item => activeCancellation(item) && !undone(item))) { skipped.push({ row: clone(row), reason: 'Đã xử lý phiên bản này; không tạo lịch hoặc thao tác trùng.' }); continue; }
   const sourceRevisionConflict = equalConflict && targets.length > 0 && /^(jsonld|eventkit):/.test(row.sourceScope || '');
   if (equalConflict && !sourceRevisionConflict) { hold(rows, 'Cùng UID và phiên bản nhưng nội dung khác nhau. Cần xác nhận bản nguồn đúng.', targets); continue; }
   // Rows still waiting from a calendar that was added in part are the rest of it, not a replacement for what was added.
   if (isSource && !cancelOnly && targets.length && targets.every(task => task.sourceSnapshotHash && task.sourceSnapshotHash === row.sourceSnapshotHash) && !rows.some(current => targets.some(task => partKey(task) === partKey(current)))) {
    for (const current of rows.filter(item => item.operation === 'create')) {
     if (relevantHistory.some(old => old.operationId === current.operationId && partKey(old) === partKey(current))) skipped.push({ row: clone(current), reason: 'Đã xử lý phiên bản này; không tạo lịch hoặc thao tác trùng.' });
     else createRows.push(clone(current));
    }
    continue;
   }
   // The same snapshot may create some occurrences and explicitly
   // exclude others. Observe exclusions before processing pending imports,
   // leaving cancellations of saved plans for confirmation.
   if (isSource && (cancelOnly || isSeries)) {
    const absent = rows.filter(item => item.operation === 'cancel' &&
     !activeCancellation(item) &&
     !relevantHistory.some(old => old.operationId === item.operationId));
    if (absent.length) {
     const first = absent[0];
     observations.push({ version: 1, id: 'observed-' + F.hash(canonical(absent)), operation: 'observed-cancel', at: options.now ?? Date.now(), sourceScope: first.sourceScope, eventIdentity: first.eventIdentity, seriesIdentity: first.seriesIdentity, title: first.title || '', reason: 'Không có lịch đang hoạt động tương ứng. Ghi nhận phiên bản hủy để nguồn cũ không tạo lại lịch.', evidence: absent.map(item => item.evidence).filter(Boolean).join('\n').slice(0, 3000), rows: clone(absent), before: [], after: [], changes: [] });
    }
   }
   if (!targets.length) {
    if (isSource && cancelOnly) continue;
    if (cancelOnly || row.operation === 'update') { hold(rows, 'Chưa tìm thấy lịch tương ứng để ' + (cancelOnly ? 'hủy' : 'cập nhật') + '. Chọn lịch liên quan.', []); continue; }
    // A cancellation receipt is a tombstone: an old snapshot cannot resurrect it.
    if (rows.some(current => current.operation === 'create' && cancelledInHistory(current, history))) { skipped.push({ row: clone(row), reason: 'Phiên bản này đã xử lý trước đó; không khôi phục lịch đã hủy.' }); continue; }
    if (isSource) bringBack(rows, relevantHistory, sameEvent); else createRows.push(...rows.filter(item => item.operation === 'create').map(clone));
    continue;
   }
   if (isSource && !isSeries && row.sourceTargetScope !== 'series' && targets.some(task => task.eventIdentity !== row.eventIdentity) && !row.targetId) { hold(rows, 'Danh tính lịch không khớp nguồn.', targets); continue; }
   if (isSeries && !cancelOnly) {
    // Only ask about a missing occurrence that was actually imported before.
    const missing = rows.filter(item => item.operation === 'create' && !added(item) && !targets.some(task => task.eventIdentity === item.eventIdentity) && deletedHere(item, relevantHistory));
    const ask = missing.find(item => !stillDeclined([item], relevantHistory));
    if (ask) {
     hold([{ ...ask, operation: 'unknown', clarification: deletedQuestion }], deletedQuestion);
     hold(rows.filter(item => item !== ask), deletedQuestion); continue;
    }
    if (missing.length) {
     rows = rows.filter(item => !missing.includes(item));
     if (!rows.length) { skipped.push({ row: clone(row), reason: deletedQuestion }); continue; }
    }
   }
   let after = [];
   if (!cancelOnly) {
    const activeRows = rows.filter(item => item.operation !== 'cancel'), saved = isSource ? savedParts(targets) : new Map();
    after = activeRows.flatMap((current, index) => {
     const task = toTask(current, saved.get(partKey(current)) || (!isSource || row.targetId ? targets[index] : undefined), index);
     return isSource && activeRows.filter(item => item.eventIdentity === current.eventIdentity).length === 1 ? splitAtMidnight(current, task, saved) : [task];
    });
    if (after.some(task => !validateTask(task))) { hold(rows, 'Thiếu hoặc sai ngày, giờ, thời lượng cho bản cập nhật. Bổ sung trước khi áp dụng.', targets); continue; }
    if (isSeries) {
     const now = options.now ?? Date.now();
     after = after.filter(task => !ended(task, now));
     if (!after.length) { skipped.push({ row: clone(row), reason: 'Các buổi trong bản cập nhật đã kết thúc.' }); continue; }
    }
    if (after.some(task => task.kind === 'schedule' && F.stamp(task.date, task.time) + task.duration * 60000 <= (options.now ?? Date.now()))) { hold(rows, 'Bản cập nhật đã ở quá khứ. Xác nhận thời điểm nguồn và ngày cần dùng.', targets); continue; }
   }
   // A calendar read during an event leaves out the days already past. They happened, so they stay.
   if (isSource && !cancelOnly) {
    const live = new Set(rows.filter(item => item.operation !== 'cancel').map(item => item.eventIdentity)), next = new Set(after.map(task => task.id));
    const kept = targets.filter(task => next.has(task.id) || !isSeries && !live.has(task.eventIdentity) || !ended(task, options.now ?? Date.now()));
    if (kept.length) targets = kept;
    // Everything saved is over; only the days still to come are left to decide.
    else if (isSeries) {
     // The last saved lesson ended while the review was open. Keep it unchanged
     // so additions still have a reviewable, reversible update.
     after.unshift(...targets.map(clone));
    } else { bringBack(rows, relevantHistory, samePart); continue; }
   }
   if (!isSource && !cancelOnly && !changes(targets, after).length) {
    const hasReplacement = rows.some(item => item.date || item.time || item.dueDate || item.dueTime || item.duration > 0 || item.newTitle || item.targetTitle && titleKey(item.title) !== titleKey(item.targetTitle));
    if (hasReplacement) skipped.push({ row: clone(row), reason: 'Lịch đã có đúng giá trị được yêu cầu; không ghi một thay đổi trùng.' });
    else hold(rows, 'Bạn muốn đổi sang ngày, giờ hoặc tên nào? Nguồn chưa nêu giá trị mới.', targets);
    continue;
   }
   // Calendars stamp every export anew. With the same content there is nothing to
   // review; only the revision is kept, and edits made here stay as they are.
   if (isSource && !cancelOnly && after.length === targets.length && after.every(task => targets.some(old => old.id === task.id && (!changes([old], [task]).length || old.sourceBaseline === task.sourceBaseline)))) {
    revisions.push(...rows.map(clone)); skipped.push({ row: clone(row), reason: 'Nguồn được xuất lại nhưng nội dung không đổi.' }); continue;
   }
   const targetIds = new Set(targets.map(task => task.id));
   if (new Set(after.map(task => task.id)).size !== after.length || after.some(task => tasks.some(old => old.id === task.id && !targetIds.has(old.id)))) { hold(rows, 'Danh tính bản ghi bị trùng; cần chọn lại lịch liên quan.', targets); continue; }
   const collisions = after.flatMap((task, index) => [...tasks.filter(old => !targetIds.has(old.id)), ...after.slice(0, index)].filter(other => overlap(task, other)).map(other => ({ task: task.id, other: other.id, title: other.title })));
   const manualConflict = targets.some(task => task.sourceBaseline && task.sourceBaseline !== contentFingerprint(task));
   const id = 'change-' + F.hash(canonical({ rows, before: targets }));
   proposals.push({ id, operation: cancelOnly ? 'cancel' : 'update', title: row.title || targets[0]?.title || '', sourceScope: row.sourceScope || '', eventIdentity: row.eventIdentity || '', seriesIdentity: row.seriesIdentity || '', rows: clone(rows), before: clone(targets), after, changes: changes(targets, after), evidence: rows.map(item => item.evidence).filter(Boolean).join('\n').slice(0, 3000), manualConflict, sourceRevisionConflict, collisions, baseFingerprint, historyFingerprint, reason: sourceRevisionConflict ? 'Nguồn thiếu ngày sửa hoặc có cùng phiên bản nhưng nội dung khác. Đối chiếu chứng cứ và xác nhận bản nguồn này còn hiệu lực.' : manualConflict ? 'Bạn đã sửa lịch sau lần nhập trước. Xem kỹ các trường bị thay thế.' : cancelOnly ? 'Nguồn yêu cầu hủy lịch này.' : isSeries ? 'Nguồn cập nhật quy tắc hoặc các lần lặp trong phạm vi đã đọc.' : 'Nguồn cập nhật lịch đã có.' });
  }
  // Retain skipped lessons through queue refresh and the final apply-time preview.
  for (const ignored of input.filter(item => seriesSnapshot(item) && item.operation === 'ignore')) {
   const matches = row => row.seriesIdentity === ignored.seriesIdentity && row.sourceSnapshotHash === ignored.sourceSnapshotHash && row._batchId === ignored._batchId;
   const proposal = proposals.find(item => item.rows.some(matches));
   if (proposal) proposal.rows.push(clone(ignored));
   else if (held.some(item => matches(item.row)) && !held.some(item => item.row.sourceKey === ignored.sourceKey)) hold([ignored], 'Giữ nguyên buổi đã bỏ qua.');
  }
  return { createRows, proposals, observations, revisions, held, skipped };
 }
 function apply(tasks, proposal, options = {}) {
  if (!proposal || !['update', 'cancel'].includes(proposal.operation) || !Array.isArray(proposal.before) || !Array.isArray(proposal.after) || !proposal.before.length) throw Error('Thao tác chưa được đối chiếu hợp lệ.');
  if (stateFingerprint(tasks) !== proposal.baseFingerprint) throw Error('Lịch đã thay đổi ở cửa sổ khác. Đọc lại bản xem trước trước khi áp dụng.');
  const history = Array.isArray(options.history) ? options.history : Array.isArray(options.receipts) ? options.receipts : [];
  if (canonical(history) !== proposal.historyFingerprint) throw Error('Lịch sử nguồn đã thay đổi. Cần đối chiếu lại.');
  const fresh = preview(proposal.rows, tasks, { ...options, history }).proposals.find(item => item.id === proposal.id);
  if (!fresh || canonical(fresh.before) !== canonical(proposal.before) || canonical(fresh.after) !== canonical(proposal.after)) throw Error('Thao tác không còn khớp nguồn hoặc lịch. Cần đối chiếu lại.');
  if (fresh.sourceRevisionConflict && options.allowSourceRevision !== true) throw Error('Cần đối chiếu và xác nhận phiên bản nguồn đang có hiệu lực.');
  if (fresh.manualConflict && options.allowManualOverwrite !== true) throw Error('Cần xác nhận ghi đè phần bạn đã sửa thủ công.');
  if (fresh.collisions.length && options.allowConflicts !== true) throw Error('Bản cập nhật trùng giờ với lịch khác. Chỉnh lại hoặc xác nhận giữ cả hai.');
  if (fresh.after.some(task => !validateTask(task))) throw Error('Bản cập nhật có thời gian không hợp lệ.');
  const ids = new Set(fresh.before.map(task => task.id)), next = [...tasks.filter(task => !ids.has(task.id)), ...clone(fresh.after)];
  const receipt = { version: 1, id: fresh.id, operation: fresh.operation, at: options.now ?? Date.now(), sourceScope: fresh.sourceScope, eventIdentity: fresh.eventIdentity, seriesIdentity: fresh.seriesIdentity, title: fresh.title, reason: fresh.reason, evidence: fresh.evidence, rows: clone(fresh.rows), before: clone(fresh.before), after: clone(fresh.after), changes: clone(fresh.changes), ...(fresh.sourceRevisionConflict ? { sourceRevisionConfirmed: true } : {}) };
  return { tasks: next, receipt };
 }
 // Fields that recognise a source which was already handled. The rest of a receipt only serves Undo.
 const revisionFields = ['operation', 'sourceScope', 'eventIdentity', 'seriesIdentity', 'recurrenceId', 'sourcePart', 'sourceSequence', 'sourceDtstamp', 'sourceSnapshotHash', 'sourceTargetScope', 'operationId', 'sourceSeriesComplete', 'sourceOccurrenceStart'];
 const handledKey = row => { const key = operationKey(row); return F.hash(key) + '-' + F.hash(key.length + key); };
 function revisionRow(row) {
  if (row.handled) return row;
  if (!clean(row.eventIdentity)) return ['update', 'cancel'].includes(row.operation) ? { operation: row.operation, handled: handledKey(row) } : null;
  const keys = [...revisionFields, ...(row.recurrenceId === '@range' ? ['sourceRangeFrom', 'sourceRangeUntil'] : row.declined ? ['declined', 'sourceRangeUntil'] : []), ...(row.sourceOccurrenceStart ? [] : ['date', 'time'])];
  return Object.fromEntries(keys.filter(key => row[key] !== undefined && row[key] !== '').map(key => [key, row[key]]));
 }
 // True when every source that `old` would stop is stopped by `next` as well.
 function supersedes(next, old) {
  if (next.handled || old.handled) return next.handled === old.handled;
  if (partKey(next) !== partKey(old) || next.sourceScope !== old.sourceScope || wholeSeries(old) && !wholeSeries(next)) return false;
  if (old.recurrenceId === '@range' && !(Date.parse(next.sourceRangeFrom) <= Date.parse(old.sourceRangeFrom) && Date.parse(next.sourceRangeUntil) >= Date.parse(old.sourceRangeUntil))) return false;
  const order = compareRevision(next, old);
  return order > 0 || order === 0 && next.operation === old.operation && !!next.operationId && next.operationId === old.operationId;
 }
 function revisionIndex() {
  const index = new Map(), key = row => row.handled || row.eventIdentity;
  return { has: row => (index.get(key(row)) || []).some(next => supersedes(next, row)), add: row => { if (!index.has(key(row))) index.set(key(row), []); index.get(key(row)).push(row); } };
 }
 const keepRevisions = (rows, index) => rows.map(revisionRow).filter(row => { if (!row || index.has(row)) return false; index.add(row); return true; });
 // One entry, before all changes, holds the newest revision of sources whose content did not change.
 function remember(history, rows, now) {
  if (!rows.length) return history;
  const id = 'known-revisions', known = history.find(receipt => receipt?.id === id), index = revisionIndex();
  return [{ version: 1, id, operation: 'observed-revision', at: now, title: 'Nguồn xuất lại', reason: 'Nội dung không đổi. Chỉ ghi nhận phiên bản để nhận ra nguồn cũ.', evidence: '', compacted: true, rows: [...keepRevisions(rows, index), ...keepRevisions(known?.rows || [], index)] }, ...history.filter(receipt => receipt !== known)];
 }
 const byteLength = value => { const json = JSON.stringify(value); return json.length + 2 * (json.match(/[^\x00-\x7f]/g) || []).length; };
 // Saved calendars are limited to 8 MB. The newest changes keep everything Undo
 // needs; older ones keep what happened and which revisions were handled.
 function compactHistory(history, limit = 2 * 1024 * 1024) {
  const undone = new Set(history.map(receipt => receipt?.undoOf).filter(Boolean)), full = new Set(); let size = 0, open = true, undoable = false;
  for (const receipt of [...history].reverse()) {
   if (!receipt || receipt.compacted) continue;
   size += byteLength(receipt);
   if (open && size > limit && undoable) open = false;
   if (!open) continue;
   full.add(receipt); undoable ||= ['create', 'update', 'cancel'].includes(receipt.operation) && !undone.has(receipt.id);
  }
  if (open) return history;
  const index = revisionIndex();
  return [...history].reverse().map(receipt => {
   if (!receipt) return receipt;
   if (full.has(receipt)) { if (receipt.operation !== 'undo') for (const row of receipt.rows || []) index.add(row); return receipt; }
   const { before, after, changes, rows, ...rest } = receipt;
   return { ...rest, evidence: String(rest.evidence || '').slice(0, 300), ...(Array.isArray(rows) ? { rows: receipt.operation === 'undo' ? [] : keepRevisions(rows, index) } : {}), compacted: true };
  }).reverse();
 }
 function undo(tasks, receipt, options = {}) {
  if (receipt?.compacted) throw Error('Thay đổi này đã cũ nên FRI chỉ còn giữ tóm tắt, không thể hoàn tác. Lịch hiện tại được giữ nguyên.');
  if (!receipt || !['create', 'update', 'cancel'].includes(receipt.operation) || !Array.isArray(receipt.before) || !Array.isArray(receipt.after) || (receipt.operation==='create'?receipt.before.length!==0||!receipt.after.length:!receipt.before.length)) throw Error('Không có thao tác hợp lệ để hoàn tác.');
  if(new Set(receipt.after.map(task=>task.id)).size!==receipt.after.length||new Set(receipt.before.map(task=>task.id)).size!==receipt.before.length||receipt.operation==='create'&&receipt.after.some(task=>!validateTask(task)))throw Error('Bản lưu để hoàn tác không hợp lệ; dữ liệu hiện tại được giữ nguyên.');
  const afterIds = new Set(receipt.after.map(task => task.id)), beforeIds = new Set(receipt.before.map(task => task.id));
  const affected = tasks.filter(task => afterIds.has(task.id));
  if (stateFingerprint(affected) !== stateFingerprint(receipt.after)) throw Error('Lịch đã được chỉnh sau thao tác này; không thể hoàn tác tự động.');
  const unaffected = tasks.filter(task => !afterIds.has(task.id));
  if (unaffected.some(task => beforeIds.has(task.id) || task.eventIdentity && receipt.before.some(old => old.eventIdentity === task.eventIdentity) && !ended(task, receipt.at))) throw Error('Lịch này đã có phiên bản khác; cần xem lại trước khi hoàn tác.');
  if (receipt.before.some(task => !validateTask(task))) throw Error('Bản lưu để hoàn tác không hợp lệ; dữ liệu hiện tại được giữ nguyên.');
  if (receipt.before.some(task => unaffected.some(other => overlap(task, other))) && options.allowConflicts !== true) throw Error('Hoàn tác sẽ trùng giờ với lịch hiện tại. Xem lại trước khi khôi phục.');
  return { tasks: [...unaffected, ...clone(receipt.before)], receipt: { version: 1, id: 'undo-' + receipt.id, operation: 'undo', undoOf: receipt.id, at: options.now ?? Date.now(), sourceScope: receipt.sourceScope, eventIdentity: receipt.eventIdentity || '', seriesIdentity: receipt.seriesIdentity || '', title: receipt.title, before: clone(receipt.after), after: clone(receipt.before), evidence: receipt.evidence, reason: 'Người dùng hoàn tác thay đổi từ nguồn.' } };
 }
 const api = { deletedQuestion, preview, apply, undo, remember, compactHistory, cancelledInHistory, candidateTasks, contentFingerprint, stateFingerprint, compareRevision, validateTask };
 if (typeof module === 'object') module.exports = api; else root.FriSourceLifecycle = api;
})(typeof window === 'undefined' ? globalThis : window);
