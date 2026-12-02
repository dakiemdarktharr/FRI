'use strict';
// Real UI with synthetic imported sources. Geometry + hit testing complement screenshots.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium, webkit, _electron: electron } = require('../tests/node_modules/playwright');
const root = path.resolve(__dirname, '..');
const out = path.resolve(process.env.FRI_LAYOUT_OUT || path.join(root, 'output/ui-layout-2026-12-02'));
fs.mkdirSync(out, { recursive: true });
const report = { startedAt: new Date().toISOString(), synthetic: true, checks: [], issues: [], screenshots: [], nativeAppleExecuted: false };
let nativeApp;
const check = (ok, name, details) => { report.checks.push({ name, pass: !!ok, details }); if (!ok) report.issues.push({ name, details }); };
async function shot(page, name) {
  const file = name + '.png';
  if (nativeApp) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const base64 = await nativeApp.evaluate(async ({ BrowserWindow }, url) => {
      const window = BrowserWindow.getAllWindows().find(w => w.webContents.getURL() === url);
      return (await window.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG().toString('base64');
    }, page.url());
    fs.writeFileSync(path.join(out, file), Buffer.from(base64, 'base64'));
  } else await page.screenshot({ path: path.join(out, file), animations: 'disabled' });
  report.screenshots.push(file);
}
async function fits(page, name, selector = 'html') {
  const value = await page.locator(selector).evaluate(e => ({ client: e.clientWidth, scroll: e.scrollWidth }));
  check(value.scroll <= value.client + 2, name + ' horizontal fit', value);
}
async function reachable(locator, name) {
  let result;
  for (let attempt = 0; attempt < 3; attempt++) {
    await locator.scrollIntoViewIfNeeded().catch(() => locator.scrollIntoViewIfNeeded());
    // Source status repaint can detach a row while scrolling. Re-resolve the locator
    // before recording a persistent obstruction, rather than sampling a detached node.
    await locator.click({ trial: true, timeout: 2000 }).catch(() => {});
    result = await locator.evaluate(e => {
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { rect: r.toJSON(), hit: !!hit && (e.contains(hit) || hit === e), covering: hit?.tagName + '.' + hit?.className };
    });
    result.attempts = attempt + 1;
    if (result.hit) break;
  }
  check(result.hit, name + ' reachable', result);
}
async function close(page) { if (await page.locator('#modal[open]').count()) await page.locator('#modal [data-action=close-modal]').first().click(); }
async function seed(page) {
  for (let i = 0; i < 6; i++) {
    console.log('Import layout source', i + 1);
    await page.evaluate(() => window.FRI_TOOLS.intake());
    await page.locator('[name=files]').setInputFiles({ name: 'Nguồn lịch nhóm học phần ' + (i + 1) + ' có tên dài để kiểm tra khả năng xuống dòng.txt', mimeType: 'text/plain', buffer: Buffer.from('Kiểm tra bố cục nhóm ' + (i + 1) + ' 2030-01-0' + (i + 2) + ' 10:00 45 min') });
    await page.locator('#source-intake button[type=submit]').click();
    await page.locator('#save-import-draft').waitFor();
    await page.locator('#save-import-draft').click();
    await page.locator('#refresh-sources').click();
    await page.waitForFunction(n => window.FRI_PREVIEW.getState().tasks.length >= n, i + 1);
  }
  await page.evaluate(() => window.FRI_PREVIEW.flush());
}
async function appLayout(page, name, resize, dimensions) {
  await page.waitForFunction(() => window.FRI_PREVIEW);
  await seed(page);
  for (const [width, height] of dimensions) {
    await resize(width, height);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(100);
    const tag = name + '-' + width + 'x' + height;
    await fits(page, tag);
    const frame = await page.locator('#app').boundingBox();
    const availableHeight = await page.evaluate(() => innerHeight);
    check(frame.y >= -1 && frame.y + frame.height <= availableHeight + 1, tag + ' app frame fits height', { frame, availableHeight });
    if (width <= 820) await page.locator('.titlebar-toggle[data-action=sidebar]').click();
    await page.locator('.sidebar').waitFor({ state: 'visible' });
    const geometry = await page.evaluate(() => {
      const group = document.querySelector('.sources'), list = document.querySelector('#source-list'), footer = document.querySelector('.sidebar-bottom');
      return { group: group.getBoundingClientRect().toJSON(), list: list.getBoundingClientRect().toJSON(), footer: footer.getBoundingClientRect().toJSON() };
    });
    check(geometry.list.bottom <= geometry.footer.top + 1, tag + ' sources do not overlap footer', geometry);
    for (const [index, item] of (await page.locator('#source-list .source-item').all()).entries()) await reachable(item, tag + ' source ' + index);
    await reachable(page.locator('.sidebar-settings'), tag + ' settings');
    await shot(page, tag + '-sidebar');
    if (width <= 820) await page.locator('.mobile-close').click();
    else await page.locator('.sidebar-content').evaluate(e => e.scrollTop = 0);
    for (const view of ['day', 'week', 'month', 'year']) {
      await page.locator('#calendar-view').selectOption(view);
      await page.waitForFunction(view => document.querySelector('#app').dataset.view === view, view);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await fits(page, tag + ' ' + view, '#calendar-content');
      await shot(page, tag + '-' + view);
    }
    for (const command of ['schedule', 'deadline', 'settings', 'search', 'insights', 'activity']) {
      await page.evaluate(command => window.FRI_COMMAND(command), command);
      await page.locator('#modal[open]').waitFor();
      const rect = await page.locator('#modal').boundingBox();
      const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
      check(rect.x >= -1 && rect.y >= -1 && rect.x + rect.width <= viewport.width + 1 && rect.y + rect.height <= viewport.height + 1, tag + ' ' + command + ' dialog fits viewport', { rect, viewport });
      await fits(page, tag + ' ' + command, '#modal');
      for (const input of await page.locator('#modal input[type=date]:visible').all()) {
        const date = await input.evaluate(e => {
          const style = getComputedStyle(e), context = document.createElement('canvas').getContext('2d');
          context.font = style.font;
          return { available: e.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), needed: context.measureText('00/00/0000').width + 24 };
        });
        check(date.available >= date.needed, tag + ' ' + command + ' full date and picker fit', date);
      }
      await reachable(page.locator('#modal [data-action=close-modal]').first(), tag + ' ' + command + ' close');
      const primary = page.locator('#modal .modal-actions button:visible').last();
      if (await primary.count()) await reachable(primary, tag + ' ' + command + ' final action');
      await shot(page, tag + '-' + command);
      await close(page);
    }
    await page.evaluate(() => window.FRI_TOOLS.intake());
    await fits(page, tag + ' intake', '#modal');
    await reachable(page.locator('#source-intake button[type=submit]'), tag + ' intake submit');
    await shot(page, tag + '-intake');
    await close(page);
  }
  await page.evaluate(() => window.FRI_COMMAND('settings'));
  await page.locator('#text-setting').check();
  await fits(page, name + ' large text settings', '#modal');
  await shot(page, name + '-large-text-settings');
  await close(page);
  await page.locator('#calendar-view').selectOption('day');
  await fits(page, name + ' large text calendar', '#calendar-content');
  await shot(page, name + '-large-text-calendar');
}
async function marketing(page, name, origin) {
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  if (await page.locator('#intro:not([hidden])').isVisible()) await page.locator('#skip-intro').click();
  await page.locator('#intro').waitFor({ state: 'hidden' });
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1024, 600], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    if (await page.locator('#pricing-page:not([hidden])').count()) await page.locator('.topbar .brand').click();
    await page.locator('#home-page:not([hidden])').waitFor();
    await page.waitForFunction(() => !document.querySelector('#curtains').classList.contains('active'));
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(150);
    const tag = name + '-site-' + width + 'x' + height;
    await fits(page, tag);
    await shot(page, tag + '-home');
    for (const [i, section] of (await page.locator('.product-story,.widget-story,#footer').all()).entries()) {
      await section.scrollIntoViewIfNeeded();
      await fits(page, tag + ' section ' + i);
      if (width === 390 || width === 1440) await shot(page, tag + '-section-' + i);
    }
    // The footer is revealed below the final story at the document end.
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(150);
    await reachable(page.locator('#footer .pill').first(), tag + ' footer action');
    await shot(page, tag + '-footer');
    await page.locator('.topbar [data-route=pricing]').click();
    await page.locator('#pricing-page:not([hidden])').waitFor();
    await page.waitForFunction(() => !document.querySelector('#curtains').classList.contains('active'));
    await fits(page, tag + ' pricing');
    await shot(page, tag + '-pricing');
  }
}
(async () => {
  const publicRoot = path.join(root, 'website/public');
  const server = http.createServer((req, res) => {
    let file = path.join(publicRoot, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(publicRoot + path.sep) && file !== publicRoot) return res.writeHead(403).end();
    try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); res.setHeader('Content-Type', { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.png': 'image/png', '.mp4': 'video/mp4' }[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file)); } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port + '/';
  try {
    for (const [name, type] of [['chromium', chromium], ['webkit', webkit]]) {
      if (process.env.FRI_BROWSER && name !== process.env.FRI_BROWSER) continue;
      const browser = await type.launch();
      try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', timezoneId: 'Asia/Ho_Chi_Minh' });
        page.setDefaultTimeout(15000);
        await page.clock.setFixedTime(new Date('2030-01-01T01:00:00Z'));
        await page.goto(origin + 'app/');
        await appLayout(page, name, (width, height) => page.setViewportSize({ width, height }), [[1440, 900], [1024, 600], [768, 1024], [375, 667], [320, 568]]);
        await page.close();
        const site = await browser.newPage({ reducedMotion: 'reduce' });
        // Windows WebKit's unsupported MP4 loading can hold HTTP font readiness.
        // Inspect the same build's self-contained page there; this is no playback claim.
        const siteURL = name === 'webkit' && process.platform === 'win32' ? require('node:url').pathToFileURL(path.join(root, 'FRI-website.html')).href : origin;
        report.checks.push({ name: name + ' marketing transport', pass: true, details: siteURL.startsWith('file:') ? 'Self-contained built HTML on Windows WebKit; app remains HTTP; media playback unverified' : 'Built website over loopback HTTP' });
        await marketing(site, name, siteURL);
      } finally { await browser.close(); }
    }
    if (process.env.FRI_LAYOUT_NATIVE === '1') {
      const profile = fs.mkdtempSync(path.join(out, 'synthetic-profile-'));
      const env = { ...process.env, FRI_TEST_MODE: '1', FRI_TEST_USER_DATA: profile, FRI_TEST_HIDDEN: '1' }; delete env.ELECTRON_RUN_AS_NODE;
      const app = await electron.launch({ executablePath: require('../desktop/node_modules/electron'), args: [path.join(root, 'desktop')], env });
      nativeApp = app;
      try {
        // Hidden test windows otherwise throttle paint; capture the current view,
        // not a stale compositor frame from the preceding selection.
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(w => w.webContents.setBackgroundThrottling(false)));
        const page = await app.firstWindow();
        page.setDefaultTimeout(20000);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        console.log('Native window', page.url());
        await require('../desktop/scripts/read-usage-guide.cjs').readUsageGuide(page);
        await page.clock.setFixedTime(new Date('2030-01-01T01:00:00Z'));
        await appLayout(page, 'windows', (width, height) => app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().startsWith('app://fri')).setSize(...size), [width, height]), [[1440, 900], [1024, 600], [640, 480]]);
      } finally { await app.close(); nativeApp = null; }
    }
  } catch (error) { report.issues.push({ name: 'runner', error: error.stack }); }
  finally {
    server.close(); report.finishedAt = new Date().toISOString(); report.status = report.issues.length ? 'FAIL' : 'PASS';
    fs.writeFileSync(path.join(out, 'layout-verification.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({ status: report.status, checks: report.checks.length, issues: report.issues.map(i => ({name:i.name, error:i.error})), screenshots: report.screenshots.length, output: out }, null, 2));
    if (report.issues.length && process.env.FRI_LAYOUT_RECORD !== '1') process.exitCode = 1;
  }
})();
