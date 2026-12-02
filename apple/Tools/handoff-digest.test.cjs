'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const digest = require('./handoff-digest.cjs'), root = path.resolve(__dirname, '../..');
const output = path.join(root, 'output/apple-source-followup-2026-12-02');
fs.mkdirSync(output, { recursive: true });
const temp = fs.mkdtempSync(path.join(output, 'handoff-links-'));
const target = path.join(temp, 'source.cjs'), directory = path.join(temp, 'resources');
fs.mkdirSync(directory); fs.writeFileSync(target, 'const source = 1;\r\n');
const placeholder = path.join(directory, 'placeholder.cjs'); fs.writeFileSync(placeholder, '../source.cjs');
const relative = file => path.relative(root, file).replaceAll('\\', '/');
test('Windows Git link placeholder hashes target content with LF normalization, including target changes', () => {
 const before = digest(root, relative(placeholder));
 assert.equal(before.mode, 'linked-utf8-lf'); assert.equal(before.target, relative(target));
 assert.equal(before.sha256, crypto.createHash('sha256').update('const source = 1;\n').digest('hex'));
 assert.notEqual(before.sha256, crypto.createHash('sha256').update('../source.cjs').digest('hex'));
 fs.writeFileSync(target, 'const source = 2;\n'); assert.notEqual(digest(root, relative(placeholder)).sha256, before.sha256);
});
test('Real filesystem symlink and Windows Git placeholder produce the same reference digest', t => {
 const actual = path.join(directory, 'actual.cjs');
 try { fs.symlinkSync('../source.cjs', actual, 'file'); }
 catch (error) { if (error.code === 'EPERM') { t.skip('This Windows account cannot create a file symlink; no Unix-link execution claim.'); return; } throw error; }
 const a = digest(root, relative(actual)), b = digest(root, relative(placeholder));
 assert.equal(a.sha256, b.sha256); assert.equal(a.mode, b.mode); assert.equal(a.target, b.target);
});
test('Manifest paths cannot escape the checkout', () => {
 assert.throws(() => digest(root, '../outside.cjs'), /stay in the checkout/);
});
