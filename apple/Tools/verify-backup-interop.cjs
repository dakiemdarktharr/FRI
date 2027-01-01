'use strict';
// Run from any directory: node apple/Tools/verify-backup-interop.cjs
// Uses the shipping desktop validator/restore handler and actual Swift sources.
// Without Xcode it still runs the desktop half and compares the stored fields
// with the Swift declarations, so CI notices a field the Apple app would refuse.
// This is a format/persistence contract test, not an Electron file-dialog test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const { validate } = require(path.join(root, 'desktop/store.cjs'));
const Backup = require(path.join(root, 'preview/backup.cjs'));
const Capture = require(path.join(root, 'preview/inline-capture.cjs'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n');
const source = read('preview/app.js'), intake = read('preview/smart-intake.js');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'fri-backup-interop-'));
const clone = value => JSON.parse(JSON.stringify(value));

function requiredMatch(pattern, from = source, group = 0) {
  const match = from.match(pattern);
  assert.ok(match, 'Desktop source changed; update the harness extraction before trusting this check');
  return match[group];
}

const dateHelpers = ['dateKey', 'dateOf', 'shiftDate', 'minutes'].map(name =>
  requiredMatch(new RegExp(`^const ${name}=.*;$`, 'm'))).join('\n');
const desktopSeed = requiredMatch(/^const demo=\[[\s\S]*?^const seed=.*;$/m);
const desktopExport = requiredMatch(/^ if\(command==='export'\).*$/m);
const desktopAdopt = requiredMatch(/^const adopt=stored=>.*;$/m);
const desktopRestore = requiredMatch(/^const storedPreview=[\s\S]*?^\$\('#backup-file'\)\.addEventListener\('change',async e=>\{[\s\S]*?^\}\);/m);
const desktopComplete = requiredMatch(/^const complete=raw=>.*$/m);

async function exportInDesktop(state) {
  let exported, message = '';
  const sandbox = {
    command: 'export', state, today: '2026-11-23', pendingSaves: 0, flush: async () => {}, window: { FriBackup: Backup },
    downloadFile: (_, text) => { exported = text; }, toast: text => { message = text; }
  };
  await vm.runInNewContext(`(async () => {${desktopExport}\n})()`, sandbox);
  assert.ok(exported, 'Desktop export must produce a file: ' + message);
  return JSON.parse(exported);
}

async function restoreInDesktop(backup, expected) {
  // Execute the real handler. Stub only browser presentation and disk-save hooks.
  // The initial state has different settings, so a restore that keeps any of
  // them is not mistaken for a complete one.
  let handler, confirmed = false, saved = false, toast = '';
  const restoreButton = { isConnected: true };
  const original = { version: 1, tasks: [], settings: { retainedDesktopSetting: true }, finished: [] };
  const sandbox = {
    state: clone(original), today: '2026-11-23', escape: String,
    window: { FriState: require('../../desktop/calendar-state.cjs'), FriBackup: Backup, FriPalettes: require('../../brand/palettes.cjs') }, applySettings: () => {},
    baseline: clone(original), modal: { open: true }, sourceQueue: Promise.resolve(),
    settleSaves: async () => {}, flush: async () => {},
    persistence: { saveState(base, next, replace) {
      assert.equal(replace, true);
      const state = sandbox.window.FriState.merge(original, base, next, replace);
      validate(state); saved = true; return { state };
    } },
    $: selector => {
      if (selector === '#backup-file') return { addEventListener: (_, callback) => { handler = callback; } };
      if (selector === '#restore-backup') return restoreButton;
      throw Error(`Unexpected desktop dependency: ${selector}`);
    },
    openModal: () => { confirmed = true; }, closeModal: () => {}, openDay: () => {}, render: () => {},
    toast: message => { toast = message; }
  };
  vm.createContext(sandbox);
  vm.runInContext(`${dateHelpers}\n${desktopSeed}\n${desktopComplete}\n${desktopAdopt}\n${desktopRestore}`, sandbox);
  const json = JSON.stringify(backup);
  await handler({ target: { files: [{ size: Buffer.byteLength(json), text: async () => json }], value: 'fixture.json' } });
  if (expected === null) {
    assert.equal(confirmed, false);
    assert.notEqual(toast, '');
    assert.deepEqual(clone(sandbox.state), original);
  } else {
    assert.equal(confirmed, true, toast);
    await restoreButton.onclick();
    await sandbox.sourceQueue;
    assert.equal(saved, true, toast);
    // Everything in the file is kept as it is; only fields it lacks get their default.
    const defaults = clone(vm.runInContext('seed()', sandbox));
    assert.deepEqual(clone(sandbox.state), { ...defaults, ...expected, settings: { ...defaults.settings, ...expected.settings } });
  }
}

// One source as the shipping import form stores it, and one plan added by Day.
function storedSource() {
  const context = {
    uid: () => 'qa-source', label: String, files: [], links: [], scope: '', data: new Map([['sourceTimestamp', '2026-11-20T09:00']]),
    defaults: { workStart: 540, workEnd: 1080, sessionMinutes: 60, breakMinutes: 10 }
  };
  const batch = vm.runInNewContext('(' + requiredMatch(/const batch=(\{.*?\}),token=/, intake, 1) + ')', context);
  const count = { localSources: 1, modelCalls: 0 };
  vm.runInNewContext(requiredMatch(/batch\.localSources=localSources;batch\.modelCalls=modelCalls;/, intake), { batch, ...count });
  batch.status = 'attention';
  batch.rows = [{ title: 'Vật lý', date: '', kind: 'schedule', sourceKey: 'qa-row' }];
  const library = vm.runInNewContext('(' + requiredMatch(/sourceLibrary=\[(\{id:batch\.id,.*?readAt:Date\.now\(\)\})/, intake, 1) + ')', { ...context, batch });
  return clone({ batch, library });
}

function focusPlan() {
  const form = {}, state = { active: '2030-01-07', tasks: [] };
  const window = { FriImport: require('../../preview/import-plan.cjs'), FriPlanning: require('../../preview/planning.cjs'), setupSmartIntake: () => ({}) };
  vm.runInNewContext(read('preview/intake.js'), {window, document:{querySelector:()=>form},FormData:Map,Date:class extends Date { constructor(){super('2030-01-01T00:00:00Z')} }});
  window.setupIntake({getState:()=>state,openModal:()=>{},escape:String,uid:()=>'focus-test',review:rows=>state.tasks.push(...rows)});
  window.FRI_TOOLS.focus();
  form.onsubmit({preventDefault(){},target:[['title','Essay'],['date',state.active],['minutes','60'],['before','18:00']]});
  return state.tasks[0];
}

function capturedState(state) {
  const text = 'Meet the design team on 25/11/2026 at 3 pm', proposal = Capture.analyze(text, { now: Date.parse('2026-11-23T08:00:00Z') });
  const input = { title: proposal.title, date: proposal.date, time: proposal.time, duration: 30, confirmOverlap: true };
  return Capture.addToState(state, input, proposal, 'day-inline').state;
}

// CalendarBackup.readPreview refuses a file with a field Swift cannot keep.
function assertSwiftKeeps(state) {
  const core = 'apple/Packages/FRICore/Sources/FRICore/';
  const fields = (file, name) => {
    const body = requiredMatch(new RegExp(`^public struct ${name}\\b[^{]*\\{([\\s\\S]*?)^\\}`, 'm'), read(core + file), 1);
    return [...body.matchAll(/^    public var (\w+)(?=[:, ])[^{\n]*$/gm)].map(match => match[1]);
  };
  const check = (items, known, what) => {
    assert.ok(known.length > 2, 'No Swift fields found for ' + what);
    for (const item of items) for (const key of Object.keys(item)) {
      if (item[key] !== null) assert.ok(known.includes(key), `The Apple app refuses a backup with ${what}.${key}`);
    }
  };
  check([state], fields('CalendarState.swift', 'CalendarState'), 'state');
  check([...state.tasks, ...state.drafts], fields('CalendarState.swift', 'Appointment'), 'appointment');
  check(state.importQueue, fields('SourceInbox.swift', 'PreparedSource'), 'importQueue');
  check(state.sourceLibrary, fields('SourceInbox.swift', 'SavedSource'), 'sourceLibrary');
}

// The checksum is recalculated, so a reader has to refuse the calendar itself.
async function sealed(backup) {
  const { integrity, ...data } = backup;
  return { ...data, integrity: { algorithm: integrity.algorithm, value: await Backup.digest(data) } };
}

function buildProbe() {
  const core = path.join(root, 'apple/Packages/FRICore');
  const sources = path.join(temporary, 'Sources/BackupProbe');
  fs.mkdirSync(sources, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'BackupInterop.swift'), path.join(sources, 'BackupInterop.swift'));
  fs.writeFileSync(path.join(temporary, 'Package.swift'), `// swift-tools-version: 6.0
import PackageDescription
let package = Package(name: "BackupProbe", platforms: [.macOS(.v14)],
    dependencies: [.package(path: ${JSON.stringify(core)})],
    targets: [.executableTarget(name: "BackupProbe", dependencies: [.product(name: "FRICore", package: "FRICore")])])
`);
  const args = ['swift', 'build', '--package-path', temporary];
  const build = spawnSync('xcrun', args, { encoding: 'utf8' });
  assert.equal(build.status, 0, build.stdout + build.stderr);
  const bin = spawnSync('xcrun', [...args, '--show-bin-path'], { encoding: 'utf8' });
  assert.equal(bin.status, 0, bin.stderr);
  return path.join(bin.stdout.trim(), 'BackupProbe');
}

async function main() {
  const executable = process.platform === 'darwin' ? buildProbe() : null;
  const state = vm.runInNewContext(`${dateHelpers}\nlet today='2026-11-23';\n${desktopSeed}\nseed()`);
  const { batch, library } = storedSource();
  const fixture = { state: capturedState(clone(state)) };
  fixture.state.tasks.push(clone(focusPlan()));
  fixture.state.tasks.push({ id: 'desktop-deadline', title: 'Hạn nộp — 🗓️', date: '2026-11-24',
    time: '23:59', duration: 0, kind: 'deadline', category: 'Work', location: '', notes: 'First\nSecond, third', done: false });
  fixture.state.drafts = [{ ...fixture.state.tasks[0], id: 'unfinished-import', title: 'Chưa chọn giờ',
    date: '', time: '', duration: 0, kind: 'schedule', done: false, sourceKey: 'fixture:unfinished' }];
  fixture.state.importQueue = [batch];
  fixture.state.sourceLibrary = [library];
  fixture.state.settings.futureOption = { nested: [true, 3.5, 'giữ nguyên', null] };
  validate(fixture.state);
  const exported = await exportInDesktop(fixture.state);
  assert.equal(exported.schema, 2);
  assert.deepEqual(exported.state, fixture.state);
  Object.assign(fixture, exported);
  await restoreInDesktop(fixture, fixture.state);
  await restoreInDesktop({ format: 'fri-backup', schema: 1, state: fixture.state }, fixture.state);
  console.log('PASS desktop export → desktop restore, schema 2 and 1');
  assertSwiftKeeps(fixture.state);
  console.log('PASS every field the web and desktop calendars store has a Swift property');

  const mutations = [
    ['wrong schema', data => { data.schema = 3; }],
    ['duplicate IDs', data => { data.state.tasks.push(clone(data.state.tasks[0])); }],
    ['invalid date', data => { data.state.tasks[0].date = '2026-02-30'; }],
    ['crosses midnight', data => { data.state.tasks[0].time = '23:59'; }],
    ['nonzero deadline', data => { data.state.tasks.at(-1).duration = 1; }],
    ['title beyond UTF-16 limit', data => { data.state.tasks[0].title = '🗓'.repeat(81); }]
  ];
  const refused = [];
  for (const [name, mutate] of mutations) {
    const invalid = clone(fixture);
    mutate(invalid);
    refused.push([name, await sealed(invalid)]);
  }
  const changed = clone(fixture);
  changed.state.tasks[0].title += '!';
  refused.push(['a file changed after the export', changed]);
  for (const [name, invalid] of refused) {
    await restoreInDesktop(invalid, null);
    console.log(`PASS desktop rejects ${name}`);
  }
  if (!executable) {
    console.log('LIMIT: no Xcode here, so the Swift reader itself was not run.');
    return;
  }

  const input = path.join(temporary, 'desktop.json');
  const output = path.join(temporary, 'native.json');
  fs.writeFileSync(input, JSON.stringify(fixture));
  const converted = spawnSync(executable, [input, output], { encoding: 'utf8' });
  assert.equal(converted.status, 0, converted.stderr);
  const native = JSON.parse(fs.readFileSync(output, 'utf8'));
  await Backup.parse(native);
  assert.deepEqual(native.state.importQueue, fixture.state.importQueue);
  assert.deepEqual(native.state.sourceLibrary, fixture.state.sourceLibrary);
  assert.deepEqual(native.state.tasks.slice(0, -1), fixture.state.tasks);
  for (const key of ['settings', 'drafts', 'tabs', 'active', 'collections', 'widgets', 'finished']) {
    assert.deepEqual(native.state[key], fixture.state[key], `Swift lost ${key}`);
  }
  assert.equal(native.state.tasks.at(-1).title, 'Lịch từ Swift — ☕️');
  await restoreInDesktop(native, native.state);
  console.log('PASS desktop seed + deadline + unfinished draft → encrypted Swift store → reopen → native export → desktop restore');

  // The desktop calendar accepts this one as a plan without a length.
  const zero = clone(fixture);
  zero.state.tasks[0].duration = 0;
  for (const [name, invalid] of [...refused, ['zero-minute schedule', await sealed(zero)]]) {
    fs.writeFileSync(input, JSON.stringify(invalid));
    const before = fs.readFileSync(output);
    const rejected = spawnSync(executable, [input, output], { encoding: 'utf8' });
    assert.equal(rejected.status, 1, `${name}: ${rejected.stderr}`);
    assert.deepEqual(fs.readFileSync(output), before, `${name}: output was overwritten`);
    console.log(`PASS Swift rejects ${name}`);
  }
  console.log('LIMIT: no GUI, signing or release claim.');
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => fs.rmSync(temporary, { recursive: true, force: true }));
