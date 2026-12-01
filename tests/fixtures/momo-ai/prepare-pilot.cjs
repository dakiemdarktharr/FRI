'use strict';
// Generates prospective synthetic pilot material. Never creates participant results.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { chromium } = require('../../node_modules/playwright');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v]; }));
const day = args.day;
if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || new Date(day + 'T12:00:00Z').toISOString().slice(0, 10) !== day) throw Error('Supply the real local session day: --day=YYYY-MM-DD');
const root = path.resolve(__dirname, '../../..'), out = path.join(root, 'output/momo-implementation-2026-12-02/research-pilot-kit-' + day);
if (fs.existsSync(path.join(out, 'manifest.json'))) throw Error('This dated kit already exists; preserve it and choose a new session directory/version.');
const corpus = JSON.parse(fs.readFileSync(path.join(__dirname, 'pilot-tasks.json'), 'utf8'));
const shift = offset => { const date = new Date(day + 'T12:00:00Z'); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10); };
const resolve = text => String(text).replace(/\{\{(d|dm|year)(\d+)\}\}/g, (_, kind, offset) => { const value = shift(Number(offset)); return kind === 'd' ? value : kind === 'dm' ? value.slice(8) + '/' + value.slice(5, 7) : value.slice(0, 4); });
const escape = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const manifest = { synthetic: true, generatedAt: new Date().toISOString(), sessionLocalDay: day, timezone: corpus.timezone, participantCount: 0, files: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 1 });
    const font = fs.readFileSync(path.join(root, 'brand/fonts/be-vietnam-pro/BeVietnamPro-Regular.ttf')).toString('base64');
    for (const set of corpus.sets) {
      const source = set.sourceLines.map(resolve).join('\n');
      await page.setContent('<meta charset="utf-8"><style>@font-face{font-family:Pilot;src:url(data:font/ttf;base64,' + font + ')}body{margin:0}main{box-sizing:border-box;width:1750px;padding:50px;background:white;color:#111;font:32px/1.9 Pilot,sans-serif;white-space:pre-wrap}</style><main>' + escape(source) + '</main>');
      await page.evaluate(() => document.fonts.ready);
      await page.locator('main').screenshot({ path: path.join(out, set.id + '-source.png') });
      const seed = set.seedTasks.map(task => ({ ...task, date: shift(task.dayOffset), done: false, category: 'Personal', notes: '', location: '' }));
      fs.writeFileSync(path.join(out, set.id + '-seed.json'), JSON.stringify(seed, null, 2) + '\n');
      fs.writeFileSync(path.join(out, set.id + '-facilitator.json'), JSON.stringify({ ...set, source, tasks: set.tasks.map(task => ({ ...task, facilitatorReplyOnlyIfAsked: task.facilitatorReplyOnlyIfAsked ? resolve(task.facilitatorReplyOnlyIfAsked) : undefined, expected: { ...task.expected, ...(task.expected.dayOffset ? { date: shift(task.expected.dayOffset) } : {}) } })) }, null, 2) + '\n');
    }
    for (const name of fs.readdirSync(out)) { const bytes = fs.readFileSync(path.join(out, name)); manifest.files.push({ name, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') }); }
    fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    console.log(out);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
