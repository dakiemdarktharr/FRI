'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), assert = require('node:assert/strict');
module.exports = function digest(root, file) {
 const base = fs.realpathSync(root), full = path.resolve(base, file);
 const inside = value => value === base || value.startsWith(base + path.sep);
 assert(inside(full), 'Handoff path must stay in the checkout');
 let buffer, link;
 if (fs.lstatSync(full).isSymbolicLink()) link = fs.readlinkSync(full);
 else {
  assert(inside(fs.realpathSync(full)), 'Handoff path must stay in the checkout');
  buffer = fs.readFileSync(full);
  if (/\.cjs$/.test(file) && /^(?:\.\.\/)+[\w./-]+\.cjs$/.test(buffer.toString('utf8'))) link = buffer.toString('utf8');
 }
 let target;
 if (link) {
  const resolved = path.resolve(path.dirname(full), link);
  assert(inside(resolved) && inside(fs.realpathSync(resolved)), 'Handoff link must stay in the checkout');
  target = path.relative(base, resolved).replaceAll('\\', '/');
  buffer = fs.readFileSync(resolved);
 }
 const binary = /\.(png|ttf|woff2|pdf|wav)$/.test(target || file);
 const mode = (target ? 'linked-' : '') + (binary ? 'binary' : 'utf8-lf');
 return { path: file, mode, ...(target ? { target } : {}), sha256: crypto.createHash('sha256').update(binary ? buffer : buffer.toString('utf8').replace(/\r\n/g, '\n')).digest('hex') };
};
