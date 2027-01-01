(function (root) {
 'use strict';
 // This exact resource is executed by JavaScriptCore and the portable verifier.
 const F = root.FriImport;
 const text = (value, limit = 500) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
 const canonical = value => JSON.stringify(value, Object.keys(value).sort());
 const identifier = value => typeof value === 'string' ? text(value) : text(value?.['@id']) || text(value?.value);
 function instant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(value) || !F.validDate(value.slice(0, 10))) return '';
  const at = Date.parse(value);
  return Number.isFinite(at) ? new Date(at).toISOString() : '';
 }
 function eventTime(value) {
  const iso = instant(value), day = text(value).slice(0, 10);
  if (!iso) return { date: F.validDate(day) ? day : '', time: '', instant: '' };
  const date = new Date(iso);
  return { date: F.day(date), time: String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0'), instant: iso };
 }
 function hold(row, reason) {
  row.operation = 'unknown'; row.clarification = reason;
  // Keep the uncertainty through every normalization, including a title that
  // itself contains "cancel". Only an evidence-bound user choice can clear it.
  row.evidence = 'Chưa rõ: ' + reason + '\n' + row.evidence;
  return row;
 }
 function identify(row, scope, uid, recurrence, modified) {
  if (!scope || !uid) return hold(row, 'Nguồn thiếu mã sự kiện ổn định hoặc phạm vi nguồn. Chọn lịch liên quan trước khi nhập.');
  const series = 'native:' + encodeURIComponent(scope) + ':' + encodeURIComponent(uid);
  const identity = series + ':' + encodeURIComponent(recurrence);
  // A full EventKit sync may change the local lookup key while the server UID
  // and content stay identical. That key is for legacy linking, not revision.
  const snapshot = F.hash(canonical({ ...row, sourceKey: undefined }));
  return { ...row, sourceScope: scope, sourceUid: uid, recurrenceId: recurrence, seriesIdentity: series,
   eventIdentity: identity, sourceTargetScope: 'event', sourcePart: 0,
   sourceDtstamp: instant(modified), sourceSnapshotHash: snapshot,
   operationId: identity + ':' + instant(modified) + ':' + snapshot };
 }
 function structuredEvents(source, options = {}) {
  if (typeof source !== 'string' || source.length > 1_048_576) throw Error('Choose a source under 1 MB.');
  const scripts = [...source.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)];
  const inputs = scripts.length ? scripts.slice(0, 50).map(match => match[1]) : [source];
  const nodes = [], rows = [], warnings = [];
  if (scripts.length > 50) warnings.push('Only the first 50 structured-data scripts were read.');
  for (const input of inputs) {
   try { nodes.push(JSON.parse(input)); } catch { warnings.push('A structured-data block is invalid JSON and was not imported.'); }
  }
  let visited = 0;
  while (visited < nodes.length && visited < 3000 && rows.length < 500) {
   const node = nodes[visited++];
   if (!node || typeof node !== 'object') continue;
   if (Array.isArray(node)) { nodes.push(...node.slice(0, Math.max(0, 3000 - nodes.length))); continue; }
   const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
   const isEvent = types.some(type => typeof type === 'string' && /^(?:https?:\/\/schema\.org\/)?[A-Za-z]*Event$/.test(type));
   if (!isEvent) { nodes.push(...Object.values(node).filter(value => value && typeof value === 'object').slice(0, Math.max(0, 3000 - nodes.length))); continue; }
   const start = eventTime(node.startDate), end = eventTime(node.endDate);
   const status = identifier(node.eventStatus).replace(/^https?:\/\/schema\.org\//, '');
   const operation = status === 'EventCancelled' ? 'cancel' : status === 'EventRescheduled' ? 'update' : ['', 'EventScheduled', 'EventMovedOnline'].includes(status) ? 'create' : 'unknown';
   const uid = identifier(node['@id']) || identifier(node.identifier) || identifier(node.url);
   const duration = start.instant && end.instant ? (Date.parse(end.instant) - Date.parse(start.instant)) / 60000 : 0;
   let row = { title: text(node.name, 160), kind: 'schedule', operation, date: start.date, time: start.time,
    duration: Number.isInteger(duration) && duration > 0 && duration <= 1440 ? duration : 0,
    location: text(typeof node.location === 'string' ? node.location : node.location?.name, 200),
    sourceKey: uid ? 'event:' + uid : '',
    evidence: ['JSON-LD', text(node.name, 160), text(node.eventStatus?.['@id'] || node.eventStatus), text(node.startDate), text(node.endDate), text(node.dateModified)].filter(Boolean).join(' · ') };
   if (operation === 'unknown') hold(row, 'Trạng thái sự kiện chưa chốt hoặc chưa được hỗ trợ. Xác nhận thông báo mới nhất.');
   if (operation === 'create' && !start.date) hold(row, 'Nguồn chưa có ngày bắt đầu hợp lệ. Kiểm tra ngày trước khi thay đổi lịch.');
   if (node.eventSchedule) hold(row, 'Nguồn khai báo lịch lặp chưa được mở rộng. Xác nhận từng lần trước khi nhập.');
   if (operation !== 'cancel' && (duration > 1440 || duration < 0 || start.instant && end.instant && start.date !== end.date)) hold(row, 'Khoảng thời gian vượt một ngày hoặc không hợp lệ. Xác nhận từng phần trước khi nhập.');
   if (operation === 'update' && (!start.instant || !row.duration)) hold(row, 'Nguồn dời lịch chưa có đầy đủ thời điểm mới và thời lượng.');
   row = identify(row, text(options.sourceScope, 1000) ? 'jsonld:' + text(options.sourceScope, 1000) : '', uid, 'single', node.dateModified);
   rows.push(F.normalize(row));
  }
  if (visited < nodes.length || nodes.length >= 3000) warnings.push('Structured data reached the 3000-node or 500-event limit; this is a partial read.');
  return { rows, warnings };
 }
 function eventKit(input) {
  if (!Array.isArray(input)) throw Error('Invalid Apple Calendar records.');
  const warnings = input.length > 500 ? ['Only the first 500 Apple Calendar events were read.'] : [];
  const rows = input.slice(0, 500).map(item => {
   const localID = text(item.localIdentifier), externalID = text(item.externalIdentifier);
   const recurrence = item.recurring === true ? instant(item.occurrenceDate) : 'single';
   const uid = externalID ? 'external:' + externalID : localID ? 'local:' + localID : '';
   const scope = text(item.calendarIdentifier) ? 'eventkit:' + text(item.calendarIdentifier) : '';
   const status = text(item.status), operation = status === 'canceled' ? 'cancel' : status === 'tentative' ? 'unknown' : ['none', 'confirmed'].includes(status) ? 'create' : 'unknown';
   let row = { title: text(item.title, 160), kind: 'schedule', operation,
    date: text(item.date), time: text(item.time), duration: item.duration,
    allDay: item.allDay === true, location: text(item.location, 200), notes: text(item.notes, 1000),
    // Preserve the old key prefix for an explicit legacy-link review. Identity
    // itself uses server UID + calendar + original recurrence, never start time.
    sourceKey: localID ? 'eventkit:' + localID + ':' + (item.recurring === true && recurrence ? Date.parse(recurrence) / 1000 : '') : '',
    evidence: ['Apple Calendar', text(item.title, 160), status, text(item.date), text(item.time), text(item.lastModified)].join(' · ') };
   if (operation === 'unknown') hold(row, 'Apple Calendar chưa xác nhận trạng thái sự kiện.');
   if (!recurrence) hold(row, 'Lần lặp thiếu thời điểm gốc; không dùng giờ đã dời để tạo danh tính mới.');
   if (operation !== 'cancel' && (!Number.isInteger(item.duration) || item.duration <= 0 || item.duration > 1440 || item.crossesMidnight === true)) hold(row, 'Sự kiện thiếu thời lượng hoặc trải qua nhiều ngày. Xác nhận từng phần trước khi nhập.');
   row = identify(row, scope, uid, recurrence || 'unresolved', item.lastModified);
   return F.normalize(row);
  });
  return { rows, warnings };
 }
 root.FriNativeSource = { structuredEvents, eventKit };
})(typeof window === 'undefined' ? globalThis : window);
