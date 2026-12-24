'use strict';
const { chromium, webkit } = require('../tests/node_modules/playwright');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '..'), site = path.join(root, 'website/public');
const resource = path.join(root, 'apple/Packages/FRICore/Sources/FRICore/Resources/native-source.cjs');
const out = path.join(root, 'output/apple-source-followup-2026-12-02');
const engine = process.env.FRI_BROWSER || 'chromium';
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const report = { at: new Date().toISOString(), engine, clock: '2030-01-01T01:00:00Z', timezone: 'Asia/Ho_Chi_Minh',
 scope: 'Native JS resource executed in browser; resulting JSON rows imported through real web UI. Not Swift, EventKit or macOS UI execution.',
 sourceSHA256: sha(fs.readFileSync(resource)), errors: [], uploads: [], checks: [] };
(async () => {
 fs.mkdirSync(out, { recursive: true });
 const server = http.createServer((req, res) => {
  try {
   const name = decodeURIComponent(req.url.split('?')[0]);
   let file = name === '/verify/native-source.cjs' ? resource : path.resolve(site, '.' + name);
   if (file !== resource && file !== site && !file.startsWith(site + path.sep)) throw Error('Path outside site');
   if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
   for (const header of require('./vercel.json').headers.filter(r=>RegExp('^'+r.source+'$').test('/app/classic/')).flatMap(r=>r.headers)) res.setHeader(header.key, header.value);
   res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.cjs': 'text/javascript', '.wasm': 'application/wasm', '.gz': 'application/gzip' })[path.extname(file)] || 'application/octet-stream');
   res.end(fs.readFileSync(file));
  } catch { res.writeHead(404).end(); }
 });
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 const origin = 'http://127.0.0.1:' + server.address().port;
 const browser = await ({ chromium, webkit })[engine].launch();
 const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, timezoneId: report.timezone, reducedMotion: 'reduce' });
 page.on('pageerror', error => report.errors.push(error.message));
 page.on('request', request => { if (!['GET', 'HEAD'].includes(request.method())) report.uploads.push(request.url()); });
 const state = () => page.evaluate(() => window.FRI_PREVIEW.getState());
 const rows = extra => page.evaluate(extra => window.FriNativeSource.structuredEvents(JSON.stringify({ '@type': 'Event', '@id': 'review-event', name: 'Nhóm đồ án',
  startDate: '2030-01-05T09:00:00+07:00', endDate: '2030-01-05T10:00:00+07:00', ...extra }), { sourceScope: 'url:https://school.example/calendar' }).rows, extra);
 const read = async records => {
  await page.locator('#modal').evaluate(element => { if (element.open) element.close(); });
  await page.evaluate(() => window.FRI_TOOLS.intake());
  await page.locator('#source-intake [name=files]').setInputFiles({ name: 'native-source.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(records)) });
  await page.locator('#source-intake button[type=submit]').click();
  await page.waitForFunction(() => !window.FRI_INBOX.busy);
 };
 try {
  await page.clock.setFixedTime(new Date(report.clock));
  const response = await page.goto(origin + '/app/classic/'); report.appSHA256 = sha(await response.body());
  await page.waitForFunction(() => window.FriImport && window.FRI_TOOLS);
  await page.addScriptTag({ url: origin + '/verify/native-source.cjs' });
  const originalRows = await rows({}); assert.equal(originalRows[0].time, '09:00'); assert.equal(originalRows[0].sourceDtstamp, '');
  await read(originalRows); await page.waitForFunction(() => window.FRI_PREVIEW.getState().tasks.length === 1);
  const original = (await state()).tasks[0]; report.checks.push('Native resource parses offset time in browser; initial complete source creates one plan');
  await read(await rows({ startDate: '2030-01-05T11:00:00+07:00', endDate: '2030-01-05T12:00:00+07:00', eventStatus: 'EventRescheduled' }));
  await page.locator('#source-revision-confirm').waitFor(); assert.equal((await state()).tasks[0].time, '09:00');
  assert.equal(await page.locator('#source-revision-confirm').isChecked(), false);
  await page.locator('#apply-source-change').click();
  await page.waitForFunction(() => document.querySelector('#source-change-error')?.textContent.includes('phiên bản nguồn'));
  assert.equal((await state()).tasks[0].time, '09:00'); report.checks.push('Apply without explicit source-version confirmation is rejected and preserves original');
  for (const width of [375, 768, 1440]) { await page.setViewportSize({ width, height: 1000 }); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  report.reviewControls = await page.locator('#apply-source-change').evaluate(element => {
   const style = getComputedStyle(element), rect = element.getBoundingClientRect();
   return { text: element.textContent, enabled: !element.disabled, opacity: style.opacity, color: style.color, background: style.backgroundColor,
    x: rect.x, y: rect.y, width: rect.width, height: rect.height, display: style.display, visibility: style.visibility, filter: style.filter,
    transform: style.transform, mixBlendMode: style.mixBlendMode, clipPath: style.clipPath };
  });
  assert.equal(report.reviewControls.enabled, true); assert(Number(report.reviewControls.opacity) > 0.9); assert(report.reviewControls.width > 44 && report.reviewControls.height >= 44);
  await page.locator('#apply-source-change').screenshot({ path: path.join(out, 'source-apply-control-' + engine + '.png'), animations: 'disabled' });
  await page.screenshot({ path: path.join(out, 'source-revision-review-' + engine + '.png'), fullPage: true, animations: 'disabled' });
  await page.locator('#source-revision-confirm').check(); await page.locator('#apply-source-change').click();
  await page.waitForFunction(() => window.FRI_PREVIEW.getState().tasks[0]?.time === '11:00');
  let saved = await state(); assert.equal(saved.tasks.length, 1); assert.equal(saved.tasks[0].id, original.id); assert.equal(saved.sourceHistory.at(-1).sourceRevisionConfirmed, true);
  report.checks.push('Explicit confirmation changes same appointment and records the user decision');
  await read(await rows({ eventStatus: 'EventCancelled', startDate: undefined, endDate: undefined }));
  await page.locator('#source-revision-confirm').waitFor(); assert.equal((await state()).tasks.length, 1);
  await page.locator('#source-revision-confirm').check(); await page.locator('#apply-source-change').click();
  await page.waitForFunction(() => window.FRI_PREVIEW.getState().tasks.length === 0);
  await page.locator('[data-action=undo]').click(); await page.waitForFunction(() => window.FRI_PREVIEW.getState().tasks.length === 1);
  assert.equal((await state()).tasks[0].time, '11:00');
  await page.reload(); await page.waitForFunction(() => window.FRI_PREVIEW && window.FRI_TOOLS);
  assert.equal((await state()).tasks[0].time, '11:00'); assert.equal((await state()).tasks[0].id, original.id);
  report.checks.push('Cancellation stays in preview; confirmed cancel, Undo and reload preserve correct event');
  await read(originalRows); assert.equal((await state()).tasks[0].time, '11:00');
  report.checks.push('Reimporting the already processed original snapshot cannot overwrite the reviewed version');
  await page.addScriptTag({ url: origin + '/verify/native-source.cjs' });
  await read(await rows({ startDate: '2030-01-05T14:00:00+07:00', endDate: '2030-01-05T15:00:00+07:00', eventStatus: 'EventRescheduled' }));
  await page.locator('#source-revision-confirm').waitFor();
  await page.locator('#modal').evaluate(element => element.close());
  await page.evaluate(() => window.FRI_PREVIEW.openDay('2030-01-05'));
  await page.evaluate(() => window.FRI_PREVIEW.flush());
  await page.locator('[data-action=detail][data-id="' + original.id + '"]').first().click();
  await page.locator('#modal [data-action=edit]').click(); await page.locator('#appointment-form [name=time]').fill('12:00');
  await page.evaluate(() => { window.nativeReviewOriginalPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('Synthetic disk quota', 'QuotaExceededError'); }; });
  await page.locator('#appointment-form button[value=done]').click(); await page.locator('#save-recovery-retry').waitFor();
  assert.equal((await state()).tasks[0].time, '12:00');
  await page.locator('#modal').evaluate(element => element.close()); await page.locator('[data-source-id]').first().click();
  await page.locator('#source-revision-confirm').check(); await page.locator('#source-overwrite').check();
  await page.locator('#apply-source-change').click();
  await page.waitForFunction(() => document.querySelector('#source-change-error')?.textContent.includes('Có thay đổi chưa lưu'));
  assert.equal((await state()).tasks[0].time, '12:00');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fri-web-calendar-v1')).tasks[0].time), '11:00');
  await page.evaluate(() => { IDBObjectStore.prototype.put = window.nativeReviewOriginalPut; });
  report.checks.push('Injected editor save failure still blocks source mutation; unsaved input and last durable state both remain intact');
  assert.deepEqual(report.errors, []); assert.deepEqual(report.uploads, []); report.status = 'PASS';
 } catch (error) { report.status = 'FAIL'; report.error = error.stack; report.modal = await page.locator('#modal').innerText().catch(() => ''); throw error; }
 finally { report.finishedAt = new Date().toISOString(); fs.writeFileSync(path.join(out, 'source-review-' + engine + '.json'), JSON.stringify(report, null, 2) + '\n'); await browser.close(); server.close(); console.log(JSON.stringify(report, null, 2)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
