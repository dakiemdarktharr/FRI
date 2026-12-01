'use strict';
// Fixture authoring only. Does not call OCR or inspect parser/model output.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('../../node_modules/playwright');
const directory = __dirname;
const corpusPath = path.join(directory, 'corpus.json');
const lockPath = path.join(directory, 'frozen-manifest.json');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function main() {
  const corpusBytes = fs.readFileSync(corpusPath);
  const corpus = JSON.parse(corpusBytes);
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (lock.corpusSha256 !== hash(corpusBytes)) throw Error('The frozen corpus changed. Create a new corpus version and disclose hold-out reuse; do not overwrite this lock.');
    for (const fixture of lock.fixtures) {
      if (hash(fs.readFileSync(path.join(directory, fixture.file))) !== fixture.sha256) throw Error('Frozen image changed: ' + fixture.id);
    }
    console.log('Verified frozen corpus: ' + lock.fixtures.length + ' images. No image changed.');
    return;
  }
  fs.mkdirSync(path.join(directory, 'images'), { recursive: true });
  const font = fs.readFileSync(path.resolve(directory, '../../../brand/fonts/be-vietnam-pro/BeVietnamPro-Regular.ttf')).toString('base64');
  const browser = await chromium.launch();
  const manifest = { schema: 1, frozenAt: new Date().toISOString(), corpusSha256: hash(corpusBytes), rendererSha256: hash(fs.readFileSync(__filename)), synthetic: true, cameraPhotographs: false, fixtures: [] };
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 1900, height: 1200 } });
    await page.route('https://**/*', route => route.abort());
    for (const fixture of corpus.fixtures) {
      const r = fixture.render;
      const content = r.style === 'table'
        ? '<table><tbody>' + r.rows.map(row => '<tr>' + row.map(cell => '<td>' + escape(cell) + '</td>').join('') + '</tr>').join('') + '</tbody></table>'
        : '<div class="text">' + escape(fixture.text).replace(/\n/g, '<br>') + '</div>';
      await page.setContent('<!doctype html><meta charset="utf-8"><style>' +
        '@font-face{font-family:Fixture;src:url(data:font/ttf;base64,' + font + ') format("truetype");font-weight:400}' +
        '*{box-sizing:border-box}body{margin:0;background:#e9ecef}#fixture{padding:56px;width:' + r.width + 'px;background:#fff;min-height:260px}' +
        '.paper{padding:32px;font:400 ' + r.fontSize + 'px/1.6 Fixture,sans-serif;color:#111;transform:rotate(' + (r.rotate || 0) + 'deg);filter:blur(' + (r.blur || 0) + 'px) contrast(' + (r.contrast || 1) + ')}' +
        '.text{white-space:normal;overflow-wrap:normal}table{width:100%;border-collapse:collapse}td{padding:22px 16px;border:2px solid #bbb;white-space:nowrap}td:first-child{width:44%}' +
        (r.style === 'message' ? '#fixture{background:#eef0f4;border:10px solid #242830;border-radius:36px;padding:35px}.paper{border-radius:24px;background:#fff;padding:24px}' : '') +
        '</style><main id="fixture"><div class="paper">' + content + '</div></main>');
      await page.evaluate(() => document.fonts.ready);
      const relative = 'images/' + fixture.id + '.png';
      const image = await page.locator('#fixture').screenshot({ path: path.join(directory, relative), animations: 'disabled' });
      manifest.fixtures.push({ id: fixture.id, split: fixture.split, file: relative, sha256: hash(image), bytes: image.length, categories: fixture.categories });
    }
  } finally { await browser.close(); }
  fs.writeFileSync(lockPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify({ frozen: manifest.fixtures.length, development: 32, heldout: 16, manifest: lockPath, corpusSha256: manifest.corpusSha256 }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
