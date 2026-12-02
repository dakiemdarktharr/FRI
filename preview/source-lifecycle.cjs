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
  return at >= Date.parse(row.sourceRangeFrom) && at <= Date.parse(row.sourceRangeUntil);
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
  const duration = kind === 'deadline' ? 0 : row.duration > 0 ? row.duration : old?.duration || 0;
  const task = { ...(old || {}), id: old?.id || 'source-' + F.hash((row.eventIdentity || operationKey(row)) + ':' + (row.sourcePart ?? index)), title: clean(row.newTitle || row.title) || old?.title || '', kind, date: date || '', time: time || '', duration, allDay: isSource ? row.allDay === true : row.allDay === true || old?.allDay === true, location: isSource ? clean(row.location) : clean(row.location) || old?.location || '', notes: isSource ? [clean(row.notes), clean(row.evidence) ? 'Source: ' + clean(row.evidence) : ''].filter(Boolean).join('\n').slice(0, 2000) : clean(row.notes) || old?.notes || '', category: old?.category || 'Personal', done: old?.done === true };
  if (isSource) for (const key of metadataFields) if (row[key] !== undefined) task[key] = row[key];
  // A message changing an imported appointment is a local edit relative to that
  // calendar feed. Retain its feed baseline so the next ICS update must flag it.
  task.sourceBaseline = isSource ? contentFingerprint(task) : old?.sourceBaseline || contentFingerprint(task);
  return task;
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
  const previousRows = historyRows(history), createRows = [], proposals = [], observations = [], held = [], skipped = [], groups = new Map();
  const incompleteSeries = new Set(input.filter(row => seriesSnapshot(row) && !['create', 'update', 'cancel'].includes(row.operation)).map(row => row.seriesIdentity));
  const baseFingerprint = stateFingerprint(tasks), historyFingerprint = canonical(history);
  const hold = (rows, reason, candidates = []) => rows.forEach(row => held.push({ row: clone(row), reason, reasons: [reason], candidates: candidates.map(task => ({ id: task.id, title: task.title, date: task.date, time: task.time })) }));
  for (const row of input) {
   if (!row || typeof row !== 'object') continue;
   const operation = row.operation || 'unknown';
   if (incompleteSeries.has(row.seriesIdentity)) { hold([row], 'Một lần trong chuỗi chưa rõ ý định. Giữ nguyên cả chuỗi để xác nhận.'); continue; }
   if (operation === 'ignore') { skipped.push({ row: clone(row), reason: 'Nguồn không yêu cầu thay đổi lịch.' }); continue; }
   if (!['create', 'update', 'cancel'].includes(operation)) { hold([row], row.clarification || 'Chưa rõ cần tạo, đổi hay hủy. Hãy xác nhận ý định.'); continue; }
   const review=F.reviewMissing(row);if(review){hold([row],review[1]);continue;}
   if (!scoped(row) && operation === 'create') { createRows.push(clone(row)); continue; }
   const key = scoped(row) ? (row.sourceTargetScope === 'series' ? row.seriesIdentity : row.eventIdentity) : operationKey(row);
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
   const row = rows[0], isSource = scoped(row), isSeries = seriesSnapshot(row), cancelOnly = rows.every(item => item.operation === 'cancel');
   let targets = candidateTasks(row, tasks);
   if (!isSource && targets.length !== 1) { hold(rows, targets.length ? 'Có nhiều lịch phù hợp. Chọn chính xác lịch cần thay đổi.' : 'Chưa tìm thấy lịch cần thay đổi. Chọn lịch liên quan; không tạo lịch mới từ yêu cầu này.', targets); continue; }
   if (isSource && !targets.length && !row.targetId) {
    const legacy = tasks.filter(task => {
     if (!task.eventIdentity && clean(task.sourceKey).startsWith('ics:' + row.sourceUid + ':')) return true;
     const key = clean(row.sourceKey), old = clean(task.sourceKey);
     if (!key) return false;
     if (row.sourceScope.startsWith('jsonld:') && !task.eventIdentity) return old === key || old.startsWith(key + ':');
     if (row.sourceScope.startsWith('eventkit:')) return old === key || old.startsWith(key.endsWith(':') ? key : key + ':');
     return false;
    });
    if (legacy.length) { hold(rows, 'Lịch nhập từ phiên bản cũ chưa có phạm vi nguồn. Chọn lịch để liên kết, tránh tạo bản sao.', legacy); continue; }
   }
   const relevantHistory = previousRows.filter(old => isSource ? rows.some(current => relevantRevision(current, old)) : operationKey(old) === operationKey(row));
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
   if (allSeen) { skipped.push({ row: clone(row), reason: 'Đã xử lý phiên bản này; không tạo lịch hoặc thao tác trùng.' }); continue; }
   const sourceRevisionConflict = equalConflict && targets.length > 0 && /^(jsonld|eventkit):/.test(row.sourceScope || '');
   if (equalConflict && !sourceRevisionConflict) { hold(rows, 'Cùng UID và phiên bản nhưng nội dung khác nhau. Cần xác nhận bản nguồn đúng.', targets); continue; }
   if (!targets.length) {
    if (isSource && cancelOnly) {
     observations.push({ version: 1, id: 'observed-' + F.hash(canonical(rows)), operation: 'observed-cancel', at: options.now ?? Date.now(), sourceScope: row.sourceScope, eventIdentity: row.eventIdentity, seriesIdentity: row.seriesIdentity, title: row.title || '', reason: 'Không có lịch đang hoạt động tương ứng. Ghi nhận phiên bản hủy để nguồn cũ không tạo lại lịch.', evidence: rows.map(item => item.evidence).filter(Boolean).join('\n').slice(0, 3000), rows: clone(rows), before: [], after: [], changes: [] });
     continue;
    }
    if (cancelOnly || row.operation === 'update') { hold(rows, 'Chưa tìm thấy lịch tương ứng để ' + (cancelOnly ? 'hủy' : 'cập nhật') + '. Chọn lịch liên quan.', []); continue; }
    // A cancellation receipt is a tombstone: an old snapshot cannot resurrect it.
    if (relevantHistory.some(old => rows.some(current => compareRevision(current, old) <= 0 && (old.operation === 'cancel' || old.eventIdentity === current.eventIdentity)))) { skipped.push({ row: clone(row), reason: 'Phiên bản này đã xử lý trước đó; không khôi phục lịch đã hủy.' }); continue; }
    createRows.push(...rows.filter(item => item.operation === 'create').map(clone)); continue;
   }
   if (isSource && !isSeries && row.sourceTargetScope !== 'series' && targets.some(task => task.eventIdentity !== row.eventIdentity) && !row.targetId) { hold(rows, 'Danh tính lịch không khớp nguồn.', targets); continue; }
   let after = [];
   if (!cancelOnly) {
    const activeRows = rows.filter(item => item.operation !== 'cancel');
    after = activeRows.map((current, index) => toTask(current, targets.find(old => partKey(old) === partKey(current)) || (!isSource || row.targetId ? targets[index] : undefined), index));
    if (after.some(task => !validateTask(task))) { hold(rows, 'Thiếu hoặc sai ngày, giờ, thời lượng cho bản cập nhật. Bổ sung trước khi áp dụng.', targets); continue; }
    if (after.some(task => task.kind === 'schedule' && F.stamp(task.date, task.time) + task.duration * 60000 <= (options.now ?? Date.now()))) { hold(rows, 'Bản cập nhật đã ở quá khứ. Xác nhận thời điểm nguồn và ngày cần dùng.', targets); continue; }
   }
   if (!isSource && !cancelOnly && !changes(targets, after).length) {
    const hasReplacement = rows.some(item => item.date || item.time || item.dueDate || item.dueTime || item.duration > 0 || item.newTitle || item.targetTitle && titleKey(item.title) !== titleKey(item.targetTitle));
    if (hasReplacement) skipped.push({ row: clone(row), reason: 'Lịch đã có đúng giá trị được yêu cầu; không ghi một thay đổi trùng.' });
    else hold(rows, 'Bạn muốn đổi sang ngày, giờ hoặc tên nào? Nguồn chưa nêu giá trị mới.', targets);
    continue;
   }
   const targetIds = new Set(targets.map(task => task.id));
   if (new Set(after.map(task => task.id)).size !== after.length || after.some(task => tasks.some(old => old.id === task.id && !targetIds.has(old.id)))) { hold(rows, 'Danh tính bản ghi bị trùng; cần chọn lại lịch liên quan.', targets); continue; }
   const collisions = after.flatMap((task, index) => [...tasks.filter(old => !targetIds.has(old.id)), ...after.slice(0, index)].filter(other => overlap(task, other)).map(other => ({ task: task.id, other: other.id, title: other.title })));
   const manualConflict = targets.some(task => task.sourceBaseline && task.sourceBaseline !== contentFingerprint(task));
   const id = 'change-' + F.hash(canonical({ rows, before: targets }));
   proposals.push({ id, operation: cancelOnly ? 'cancel' : 'update', title: row.title || targets[0]?.title || '', sourceScope: row.sourceScope || '', eventIdentity: row.eventIdentity || '', seriesIdentity: row.seriesIdentity || '', rows: clone(rows), before: clone(targets), after, changes: changes(targets, after), evidence: rows.map(item => item.evidence).filter(Boolean).join('\n').slice(0, 3000), manualConflict, sourceRevisionConflict, collisions, baseFingerprint, historyFingerprint, reason: sourceRevisionConflict ? 'Nguồn thiếu ngày sửa hoặc có cùng phiên bản nhưng nội dung khác. Đối chiếu chứng cứ và xác nhận bản nguồn này còn hiệu lực.' : manualConflict ? 'Bạn đã sửa lịch sau lần nhập trước. Xem kỹ các trường bị thay thế.' : cancelOnly ? 'Nguồn yêu cầu hủy lịch này.' : isSeries ? 'Nguồn cập nhật quy tắc hoặc các lần lặp trong phạm vi đã đọc.' : 'Nguồn cập nhật lịch đã có.' });
  }
  return { createRows, proposals, observations, held, skipped };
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
 function undo(tasks, receipt, options = {}) {
  if (!receipt || !['create', 'update', 'cancel'].includes(receipt.operation) || !Array.isArray(receipt.before) || !Array.isArray(receipt.after) || (receipt.operation==='create'?receipt.before.length!==0||!receipt.after.length:!receipt.before.length)) throw Error('Không có thao tác hợp lệ để hoàn tác.');
  if(new Set(receipt.after.map(task=>task.id)).size!==receipt.after.length||new Set(receipt.before.map(task=>task.id)).size!==receipt.before.length||receipt.operation==='create'&&receipt.after.some(task=>!validateTask(task)))throw Error('Bản lưu để hoàn tác không hợp lệ; dữ liệu hiện tại được giữ nguyên.');
  const afterIds = new Set(receipt.after.map(task => task.id)), beforeIds = new Set(receipt.before.map(task => task.id));
  const affected = tasks.filter(task => afterIds.has(task.id));
  if (stateFingerprint(affected) !== stateFingerprint(receipt.after)) throw Error('Lịch đã được chỉnh sau thao tác này; không thể hoàn tác tự động.');
  const unaffected = tasks.filter(task => !afterIds.has(task.id));
  if (unaffected.some(task => beforeIds.has(task.id) || task.eventIdentity && receipt.before.some(old => old.eventIdentity === task.eventIdentity))) throw Error('Lịch này đã có phiên bản khác; cần xem lại trước khi hoàn tác.');
  if (receipt.before.some(task => !validateTask(task))) throw Error('Bản lưu để hoàn tác không hợp lệ; dữ liệu hiện tại được giữ nguyên.');
  if (receipt.before.some(task => unaffected.some(other => overlap(task, other))) && options.allowConflicts !== true) throw Error('Hoàn tác sẽ trùng giờ với lịch hiện tại. Xem lại trước khi khôi phục.');
  return { tasks: [...unaffected, ...clone(receipt.before)], receipt: { version: 1, id: 'undo-' + receipt.id, operation: 'undo', undoOf: receipt.id, at: options.now ?? Date.now(), sourceScope: receipt.sourceScope, eventIdentity: receipt.eventIdentity, seriesIdentity: receipt.seriesIdentity, title: receipt.title, before: clone(receipt.after), after: clone(receipt.before), evidence: receipt.evidence, reason: 'Người dùng hoàn tác thay đổi từ nguồn.' } };
 }
 const api = { preview, apply, undo, candidateTasks, contentFingerprint, stateFingerprint, compareRevision, validateTask };
 if (typeof module === 'object') module.exports = api; else root.FriSourceLifecycle = api;
})(typeof window === 'undefined' ? globalThis : window);
