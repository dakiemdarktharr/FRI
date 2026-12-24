'use strict';
// Actual bundled OCR + extraction/planning evaluation. Expected labels never
// enter the browser, recognition service or parser; they are scored afterward.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { chromium, webkit } = require('../tests/node_modules/playwright');
const root = path.resolve(__dirname, '..');
const corpusDirectory = path.join(root, 'tests/fixtures/momo-ai');
const outputDirectory = path.join(root, 'output/momo-implementation-2026-12-02');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const clean = value => String(value ?? '').normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();
const same = (a, b) => typeof a === 'string' || typeof b === 'string' ? clean(a) === clean(b) : JSON.stringify(a) === JSON.stringify(b);
const args = Object.fromEntries(process.argv.slice(2).map(arg => { const [key, ...value] = arg.replace(/^--/, '').split('='); return [key, value.length ? value.join('=') : true]; }));

function distance(a, b) {
  a = [...clean(a)]; b = [...clean(b)];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function similarity(a, b) {
  const left = new Set(clean(a).split(' ').filter(Boolean));
  const right = new Set(clean(b).split(' ').filter(Boolean));
  return left.size && right.size ? [...left].filter(word => right.has(word)).length / new Set([...left, ...right]).size : 0;
}
function nextDay(day) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); }
function expectedAppointments(fixture) {
  const result = [];
  for (const row of fixture.expected.rows) {
    if (row.operation !== 'create' || row.needsClarification || fixture.expected.sourceDatePast) continue;
    if (row.kind === 'deadline') { result.push({ title: row.title, kind: 'deadline', date: row.dueDate, time: row.dueTime, duration: 0 }); continue; }
    if (row.kind !== 'schedule') continue;
    const days = [];
    if (row.weekdays?.length && row.repeatFrom && row.repeatUntil) {
      for (let day = row.repeatFrom; day <= row.repeatUntil; day = nextDay(day)) if (row.weekdays.includes(new Date(day + 'T12:00:00Z').getUTCDay())) days.push(day);
    } else if (row.date) days.push(row.date);
    for (const day of days) {
      let remaining = row.duration, date = day, minutes = Number(row.time?.slice(0, 2)) * 60 + Number(row.time?.slice(3));
      if (!Number.isFinite(minutes) || !remaining) continue;
      while (remaining > 0) {
        const duration = Math.min(remaining, 1440 - minutes);
        result.push({ title: row.title, kind: 'schedule', date, time: String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0'), duration });
        remaining -= duration; minutes = 0; date = nextDay(date);
      }
    }
  }
  return result;
}
function score(fixture, observed) {
  const actual = observed.rows || [], used = new Set(), fields = {}, comparisons = [];
  const count = (key, ok) => { fields[key] ??= { correct: 0, total: 0 }; fields[key].total++; fields[key].correct += Number(ok); };
  for (const expected of fixture.expected.rows) {
    if (expected.acceptableOmission && actual.length === 0) { count('operation', true); comparisons.push({ expected, actual: null, correctRefusalWithoutRow: true }); continue; }
    const candidates = actual.map((row, index) => ({ row, index, score: (expected.title ? 5 * similarity(expected.title, row.targetTitle || row.title) : 0) + Number(row.operation === expected.operation) + Number(expected.date && row.date === expected.date) })).filter(item => !used.has(item.index)).sort((a, b) => b.score - a.score);
    const chosen = candidates[0];
    if (chosen) used.add(chosen.index);
    const row = chosen?.row;
    for (const [field, value] of Object.entries(expected)) {
      if (['targetId', 'needsClarification', 'acceptableOmission'].includes(field)) continue;
      count(field, Boolean(row) && same(row[field], value));
    }
    comparisons.push({ expected, actual: row || null, missing: !row });
  }
  const tasks = observed.tasks || [], truthTasks = expectedAppointments(fixture), matchedTasks = new Set();
  let incorrectAutomaticEvents = 0, incorrectAutomaticTimingEvents = 0, incorrectAutomaticTitleEvents = 0;
  for (const task of tasks) {
    const timing = truthTasks.find(truth => ['kind', 'date', 'time', 'duration'].every(key => same(task[key], truth[key])));
    if (!timing) incorrectAutomaticTimingEvents++;
    else if (timing.title && !same(task.title, timing.title)) incorrectAutomaticTitleEvents++;
    const index = truthTasks.findIndex((truth, i) => !matchedTasks.has(i) && ['kind', 'date', 'time', 'duration'].every(key => same(task[key], truth[key])) && (!truth.title || same(task.title, truth.title)));
    if (index < 0) incorrectAutomaticEvents++; else matchedTasks.add(index);
  }
  const expectedTargets = fixture.expected.rows.filter(row => row.targetId).map(row => row.targetId);
  const proposedTargets = (observed.proposals || []).flatMap(p => p.before || []).map(t => t.id);
  const matching = { correct: expectedTargets.filter(id => proposedTargets.includes(id)).length, total: expectedTargets.length, unexpectedTargets: proposedTargets.filter(id => !expectedTargets.includes(id)) };
  const needsClarification = Boolean(observed.questions?.length || observed.held?.length);
  const falseCreates = fixture.expected.mustNotCreate ? tasks.length : Math.max(0, tasks.length - fixture.expected.autoCreateCount);
  const correctRefusal = Boolean(fixture.expected.noSchedule || fixture.expected.rows.every(row => row.operation === 'ignore')) && !tasks.length && !(observed.proposals || []).length;
  return { fields, comparisons, missingRows: comparisons.filter(item => item.missing).length, unexpectedRows: actual.filter((_, i) => !used.has(i)).length, falseCreates, incorrectAutomaticEvents, incorrectAutomaticTimingEvents, incorrectAutomaticTitleEvents, autoCreateCount: tasks.length, expectedAutoCreateCount: fixture.expected.autoCreateCount, autoCreateCountCorrect: tasks.length === fixture.expected.autoCreateCount, expectedAutomaticEventsOmitted: Math.max(0, fixture.expected.autoCreateCount - tasks.length), matching, clarification: { expected: fixture.expected.needsClarification, observed: needsClarification, correct: fixture.expected.needsClarification === needsClarification, unnecessary: needsClarification && !fixture.expected.needsClarification, }, correctRefusal };
}
function simpleBaseline(text) {
  // Published intentionally narrow baseline: ISO date + clock + explicit duration.
  // It has no negation/lifecycle/locale reasoning. Same OCR text as FRI, never labels.
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const date = line.match(/\b\d{4}-\d{2}-\d{2}\b/), times = [...line.matchAll(/\b(?:[01]\d|2[0-3]):[0-5]\d\b/g)].map(match => match[0]);
    const explicit = line.match(/(\d+)\s*(?:min(?:utes?)?|phút)/i);
    const clock = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
    const duration = times.length >= 2 ? (clock(times[1]) - clock(times[0]) + 1440) % 1440 : Number(explicit?.[1] || 0);
    if (date && times.length && duration > 0 && duration <= 1440) rows.push({ operation: 'create', title: line.slice(0, date.index).trim(), kind: 'schedule', date: date[0], time: times[0], duration });
  }
  const tasks = [];
  for (const row of rows) {
    let left = row.duration, date = row.date, at = Number(row.time.slice(0, 2)) * 60 + Number(row.time.slice(3));
    while (left > 0) {
      const duration = Math.min(left, 1440 - at);
      tasks.push({ ...row, date, time: String(Math.floor(at / 60)).padStart(2, '0') + ':' + String(at % 60).padStart(2, '0'), duration });
      left -= duration; at = 0; date = nextDay(date);
    }
  }
  return { rows, tasks, proposals: [], held: [], questions: [] };
}
function aggregate(results, key) {
  const total = { cases: results.length, fields: {}, falseCreates: 0, incorrectAutomaticEvents: 0, incorrectAutomaticTimingEvents: 0, incorrectAutomaticTitleEvents: 0, omittedAutomaticEvents: 0, missingRows: 0, unexpectedRows: 0, correctRefusals: 0, unnecessaryClarifications: 0, clarificationCorrect: 0, matching: { correct: 0, total: 0, unexpectedTargets: 0 } };
  for (const result of results) {
    const s = result[key];
    for (const [field, metric] of Object.entries(s.fields)) { total.fields[field] ??= { correct: 0, total: 0 }; total.fields[field].correct += metric.correct; total.fields[field].total += metric.total; }
    total.falseCreates += s.falseCreates; total.incorrectAutomaticEvents += s.incorrectAutomaticEvents; total.incorrectAutomaticTimingEvents += s.incorrectAutomaticTimingEvents; total.incorrectAutomaticTitleEvents += s.incorrectAutomaticTitleEvents; total.omittedAutomaticEvents += s.expectedAutomaticEventsOmitted;
    total.missingRows += s.missingRows; total.unexpectedRows += s.unexpectedRows; total.correctRefusals += Number(s.correctRefusal);
    total.unnecessaryClarifications += Number(s.clarification.unnecessary); total.clarificationCorrect += Number(s.clarification.correct);
    total.matching.correct += s.matching.correct; total.matching.total += s.matching.total; total.matching.unexpectedTargets += s.matching.unexpectedTargets.length;
  }
  for (const metric of Object.values(total.fields)) metric.accuracy = metric.total ? metric.correct / metric.total : null;
  return total;
}
function percentile(values, fraction) { return values.length ? [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * fraction) - 1)] : null; }
function evaluatorSelfTest() {
  const fixture = { expected: { rows: [{ title: 'Họp', operation: 'create', kind: 'schedule', date: '2030-01-03', time: '10:00', duration: 45 }], autoCreateCount: 1, needsClarification: false } };
  const perfect = { rows: fixture.expected.rows, tasks: fixture.expected.rows, questions: [], held: [], proposals: [] };
  assert.equal(score(fixture, perfect).incorrectAutomaticEvents, 0);
  assert.equal(score(fixture, { ...perfect, tasks: [{ ...perfect.tasks[0], time: '11:00' }] }).incorrectAutomaticEvents, 1);
  assert.equal(score(fixture, { rows: [], tasks: [] }).fields.date.correct, 0);
  assert.equal(score(fixture, { rows: [], tasks: [] }).fields.date.total, 1);
  const cancel = { expected: { rows: [{ operation: 'cancel', targetId: 'a' }], autoCreateCount: 0, needsClarification: false, mustNotCreate: true } };
  assert.equal(score(cancel, perfect).falseCreates, 1);
  assert.deepEqual(score(cancel, { rows: [{ operation: 'cancel' }], tasks: [], proposals: [{ before: [{ id: 'b' }] }] }).matching.unexpectedTargets, ['b']);
  assert.equal(score({ expected: { rows: [], autoCreateCount: 0, needsClarification: false, noSchedule: true } }, { rows: [], tasks: [] }).correctRefusal, true);
  console.log('PASS evaluator logic only: bad time, omitted fields, false create and wrong target are counted. No OCR/model quality claim.');
}
async function serve() {
  const directory = path.join(root, 'website/public');
  const headers = JSON.parse(fs.readFileSync(path.join(__dirname, 'vercel.json'), 'utf8')).headers.filter(r=>RegExp('^'+r.source+'$').test('/app/classic/')).flatMap(r=>r.headers);
  const server = http.createServer((request, response) => {
    try {
      let file = path.resolve(directory, '.' + decodeURIComponent(new URL(request.url, 'http://local').pathname));
      if (file !== directory && !file.startsWith(directory + path.sep)) { response.writeHead(403).end(); return; }
      if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      for (const header of headers) response.setHeader(header.key, header.value);
      response.setHeader('Content-Type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.json': 'application/json' }[path.extname(file)] || 'application/octet-stream');
      response.end(fs.readFileSync(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { server, origin: 'http://127.0.0.1:' + server.address().port };
}
async function main() {
  if (args['self-test']) { evaluatorSelfTest(); return; }
  if (args['generate-only']) { execFileSync(process.execPath, [path.join(corpusDirectory, 'render.cjs')], { stdio: 'inherit' }); return; }
  const corpusBytes = fs.readFileSync(path.join(corpusDirectory, 'corpus.json'));
  const corpus = JSON.parse(corpusBytes), frozen = JSON.parse(fs.readFileSync(path.join(corpusDirectory, 'frozen-manifest.json'), 'utf8'));
  assert.equal(sha(corpusBytes), frozen.corpusSha256, 'Corpus changed after freeze');
  const split = args.split || 'development', engine = args.engine || process.env.FRI_BROWSER || 'chromium';
  assert(['development', 'heldout'].includes(split), 'Choose development or heldout');
  assert(['chromium', 'webkit'].includes(engine), 'Choose chromium or webkit');
  let fixtures = corpus.fixtures.filter(fixture => fixture.split === split);
  if (args.ids) { assert.equal(split, 'development', 'Held-out must run as its published full split'); fixtures = fixtures.filter(fixture => String(args.ids).split(',').includes(fixture.id)); }
  assert(fixtures.length > 0, 'No fixtures selected');
  if (args.list) { console.log(JSON.stringify({ split, cases: fixtures.length, categories: [...new Set(fixtures.flatMap(f => f.categories))], corpusSha256: frozen.corpusSha256 }, null, 2)); return; }
  fs.mkdirSync(outputDirectory, { recursive: true });
  const usedPath = path.join(outputDirectory, 'ai-heldout-used.json');
  if (split === 'heldout') {
    assert(args['allow-heldout'], 'Run the held-out split only after the implementation is stable: --allow-heldout');
    assert(!fs.existsSync(usedPath) || typeof args['repeat-heldout'] === 'string', 'Held-out was already exposed. Use --repeat-heldout=reason and label this as regression; never replace first-run evidence.');
  }
  const startedAt = new Date().toISOString(), runId = startedAt.replace(/[:.]/g, '-');
  const runDirectory = path.join(outputDirectory, 'ai-' + split + '-' + engine + '-' + runId);
  fs.mkdirSync(runDirectory, { recursive: true });
  const report = { schema: 1, startedAt, evaluatorSha256: sha(fs.readFileSync(__filename)), split, heldoutStatus: split === 'heldout' ? (fs.existsSync(usedPath) ? 'previously-exposed-regression' : 'first-heldout-run') : 'development', repeatReason: args['repeat-heldout'] || null, engine, platform: process.platform, node: process.version, timezone: corpus.timezone, referenceNow: corpus.referenceNow, corpusSha256: frozen.corpusSha256, fixtureManifestSha256: sha(fs.readFileSync(path.join(corpusDirectory, 'frozen-manifest.json'))), scope: 'Actual shipped local OCR, text extraction and pure lifecycle/planning pipeline. No calendar save/UI flow, hosted model or human study.', syntheticOnly: true, phonePhotographs: false, expectedLabelsSentToBrowser: false, limitations: corpus.limitations, blockedRequests: [], browserErrors: [], results: [] };
  try { report.commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); report.dirtyFiles = execFileSync('git', ['status', '--short'], { cwd: root, encoding: 'utf8' }).trim().split('\n'); } catch { report.commit = null; }
  const local = process.env.FRI_WEB_URL ? null : await serve();
  const origin = process.env.FRI_WEB_URL || local.origin, base = new URL('/app/classic/', origin).href;
  report.base = base;
  let browser;
  try {
    browser = await ({ chromium, webkit }[engine]).launch();
    const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, timezoneId: corpus.timezone, reducedMotion: 'reduce' });
    await context.addInitScript(now => { const NativeDate = Date; class FixedDate extends NativeDate { constructor(...values) { super(...(values.length ? values : [now])); } static now() { return now; } } window.Date = FixedDate; }, Date.parse(corpus.referenceNow));
    const page = await context.newPage();
    await page.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
      if (url.origin !== new URL(base).origin || !['GET', 'HEAD'].includes(request.method())) { report.blockedRequests.push({ method: request.method(), origin: url.origin, pathname: url.pathname }); return route.abort(); }
      return route.continue();
    });
    page.on('pageerror', error => report.browserErrors.push(error.message));
    const response = await page.goto(base);
    assert.equal(response.status(), 200, 'Candidate /app must load');
    report.appHtmlSha256 = sha(await response.body());
    await page.waitForFunction(() => window.friBrowser && window.FriInbox && window.FriImport && window.FriSourceLifecycle);
    const initial = await page.evaluate(() => JSON.parse(localStorage.getItem('fri-web-calendar-v1') || 'null'));
    assert.equal(initial?.tasks?.length || 0, 0, 'Evaluation must start with an empty calendar in its new profile');
    report.cleanProfile = { newlyCreatedBrowserContext: true, initialTaskCount: 0, userKeyProvided: false };
    report.models = [];
    for (const file of ['vie.traineddata.gz', 'eng.traineddata.gz', 'tesseract.min.js']) {
      const response = await context.request.get(new URL('/ocr/' + file, base).href);
      assert.equal(response.status(), 200, 'Model/worker asset missing: ' + file);
      const body = await response.body(); report.models.push({ file, bytes: body.length, sha256: sha(body) });
    }
    if (split === 'heldout' && !fs.existsSync(usedPath)) fs.writeFileSync(usedPath, JSON.stringify({ startedAt, runDirectory, corpusSha256: frozen.corpusSha256, appHtmlSha256: report.appHtmlSha256, warning: 'This split is exposed once execution starts; later runs must be marked regression.' }, null, 2) + '\n', { flag: 'wx' });
    for (let index = 0; index < fixtures.length; index++) {
      const fixture = fixtures[index], frozenImage = frozen.fixtures.find(item => item.id === fixture.id);
      const bytes = fs.readFileSync(path.join(corpusDirectory, frozenImage.file));
      assert.equal(sha(bytes), frozenImage.sha256, 'Fixture image changed: ' + fixture.id);
      const start = performance.now();
      const observation = await page.evaluate(async input => {
        const progress = [], onProgress = event => { if (progress.length < 100) progress.push({ status: event.detail.status, progress: event.detail.progress }); };
        window.addEventListener('fri-ocr-progress', onProgress);
        const ocrStart = performance.now();
        try {
          const ocr = await window.friBrowser.service('ocr', input.image);
          const ocrMs = performance.now() - ocrStart;
          const parseStart = performance.now();
          const parsed = window.FriInbox.parse(ocr.text, input.name, { sourceTimestamp: input.sourceTimestamp, ocr });
          const lifecycle = window.FriSourceLifecycle.preview(parsed.rows, input.existing, { now: input.now, history: [] });
          const planned = window.FriInbox.prepare([{ id: input.name, rows: lifecycle.createRows }], input.existing, { now: input.now });
          const questions = parsed.rows.map(row => window.FriImport.missing(row)).filter(Boolean);
          return { ocrText: ocr.text, confidence: ocr.confidence, ocrWords: ocr.words || [], ocrWarnings: ocr.warnings || [], ocrMs, parseAndPlanMs: performance.now() - parseStart, rows: parsed.rows, tasks: planned.tasks, questions, held: [...lifecycle.held, ...planned.held], proposals: lifecycle.proposals, skipped: [...lifecycle.skipped, ...planned.skipped], progress };
        } catch (error) { return { error: String(error.message || error), ocrMs: performance.now() - ocrStart, ocrText: '', rows: [], tasks: [], held: [], questions: [], proposals: [], progress }; }
        finally { window.removeEventListener('fri-ocr-progress', onProgress); }
      }, { image: 'data:image/png;base64,' + bytes.toString('base64'), name: fixture.id + '.png', sourceTimestamp: fixture.sourceTimestamp, existing: fixture.existing || [], now: Date.parse(corpus.referenceNow) });
      const baselineStart = performance.now(), baseline = simpleBaseline(observation.ocrText || '');
      const result = { id: fixture.id, categories: fixture.categories, imageSha256: frozenImage.sha256, image: path.relative(root, path.join(corpusDirectory, frozenImage.file)).replaceAll('\\', '/'), cacheCondition: index === 0 ? 'first-recognition-in-clean-profile; HTTP assets fetched for hashing first' : 'same-profile model cache; new production worker per image', elapsedMs: performance.now() - start, baselineParserMs: performance.now() - baselineStart, observation, score: score(fixture, observation), baseline: { definition: 'ISO/date/clock/explicit duration parser on the identical recognized text; no AI semantic or lifecycle rules', ...baseline }, baselineScore: score(fixture, baseline), characterErrorRate: clean(fixture.text).length ? distance(fixture.text, observation.ocrText || '') / [...clean(fixture.text)].length : null };
      report.results.push(result);
      fs.writeFileSync(path.join(runDirectory, 'report.json'), JSON.stringify(report, null, 2) + '\n');
      console.log(JSON.stringify({ index: index + 1, total: fixtures.length, id: fixture.id, ocrMs: Math.round(observation.ocrMs), error: observation.error || null, falseCreates: result.score.falseCreates, incorrectAutomaticEvents: result.score.incorrectAutomaticEvents }));
    }
    report.summary = { fri: aggregate(report.results, 'score'), baselineOnSameOCR: aggregate(report.results, 'baselineScore'), errors: report.results.filter(r => r.observation.error).length, latency: { count: report.results.length, firstRecognitionMs: report.results[0]?.observation.ocrMs, medianOCRMs: percentile(report.results.map(r => r.observation.ocrMs), .5), p95OCRMs: percentile(report.results.map(r => r.observation.ocrMs), .95), medianParserMs: percentile(report.results.map(r => r.observation.parseAndPlanMs).filter(Number.isFinite), .5) }, humanParticipants: 0, manualCompletionTime: null, timeSaved: null, retention: null };
    report.summary.safetyStatus = report.summary.fri.falseCreates || report.summary.fri.incorrectAutomaticEvents || report.summary.fri.matching.unexpectedTargets || report.summary.errors ? 'FAIL' : 'PASS on this published synthetic split only';
    if (report.summary.safetyStatus === 'FAIL') process.exitCode = 1;
    console.log(JSON.stringify({ report: path.join(runDirectory, 'report.json'), summary: report.summary }, null, 2));
  } catch (error) { report.runError = error.message; throw error; }
  finally { report.finishedAt = new Date().toISOString(); fs.writeFileSync(path.join(runDirectory, 'report.json'), JSON.stringify(report, null, 2) + '\n'); await browser?.close(); if (local) await new Promise(resolve => local.server.close(resolve)); }
}
if (require.main === module) main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
module.exports = { score, simpleBaseline, expectedAppointments, aggregate };
