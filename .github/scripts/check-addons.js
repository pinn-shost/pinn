#!/usr/bin/env node
/* pinn. – checks the add-ons of the repository (.github/scripts/check-addons.js, since 1.171.0)

   Usage:  node .github/scripts/check-addons.js            check only (GitHub Actions, check-all.js)
           node .github/scripts/check-addons.js --write    write the file lists with checksums into addons/<id>/addon.json and
                                                           rebuild addons/katalog.json (run this after changing an add-on)

   Every add-on lives in addons/<id>/ with its manifest addon.json and its files below pb_hooks/ and pb_public/ (the same paths
   they get on the server). The server (pb_hooks/pinn-erweiterungen.js) downloads addons/katalog.json from the branch main, then the
   manifest and every file of the tag addon-<id>-<version>, and compares the SHA-256 checksums - so the lists here must match the files
   exactly. Checked: id = folder, version, minCore, names and texts in all 20 languages, allowed paths (the same rule as the server),
   every file listed with the right checksum and no file missing from the list, the files of the page (client.js/css) are part of the
   add-on, the catalogue entry matches the manifest (version, tag, checksum of addon.json). Private add-ons are never in the catalogue. */

'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { ROOT, reporter } = require('./common');

const WRITE = process.argv.includes('--write');
const DIR = path.join(ROOT, 'addons');
const CATALOG = path.join(DIR, 'katalog.json');
const LANGS = ['de', 'en', 'fr', 'es', 'it', 'pt', 'zh', 'ja', 'ko', 'ru', 'nl', 'tr', 'pl', 'uk', 'cs', 'sv', 'da', 'nb', 'fi', 'hu'];
const VERSION_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/;
const rep = reporter('Add-ons');
const r = { error: (msg) => rep.fail('add-ons', msg) };

function sha(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
// the same rule as allowedPath() in pb_hooks/pinn-erweiterungen.js
function allowed(rel) {
  if (rel.includes('..') || rel.includes('//')) return false;
  if (/^pb_hooks\/[a-z0-9][a-z0-9._-]*\.js$/.test(rel)) return true;
  return /^pb_public\/(js|css|i18n|img)\/[a-z0-9][a-z0-9._-]*\.(js|css|json|svg)$/.test(rel);
}
function walk(dir, base, out) {
  if (!fs.existsSync(dir)) return out;
  fs.readdirSync(dir).sort().forEach(n => {
    const full = path.join(dir, n);
    if (n === '.DS_Store') return;
    if (fs.statSync(full).isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  });
  return out;
}
function langMap(m, what, where) {
  if (!m || typeof m !== 'object') { r.error(where + ': ' + what + ' is missing'); return; }
  LANGS.forEach(l => { if (typeof m[l] !== 'string' || !m[l].trim()) r.error(where + ': ' + what + ' has no text for "' + l + '"'); });
}

const ids = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(n => fs.statSync(path.join(DIR, n)).isDirectory()).sort() : [];
let catalog = { format: 1, addons: [] };
if (fs.existsSync(CATALOG)) {
  try { catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8')); } catch (e) { r.error('addons/katalog.json is no valid JSON: ' + e.message); }
}
const wanted = [];
let nFiles = 0;
ids.forEach(id => {
  const where = 'addons/' + id;
  const base = path.join(DIR, id);
  const manFile = path.join(base, 'addon.json');
  if (!/^[a-z][a-z0-9]{1,23}$/.test(id)) r.error(where + ': folder name is not a valid add-on id (a-z, 0-9, 2-24 characters)');
  if (!fs.existsSync(manFile)) { r.error(where + ': addon.json is missing'); return; }
  let man;
  try { man = JSON.parse(fs.readFileSync(manFile, 'utf8')); } catch (e) { r.error(where + '/addon.json is no valid JSON: ' + e.message); return; }
  if (man.id !== id) r.error(where + ': id in addon.json ("' + man.id + '") is not the folder name');
  if (!VERSION_RE.test(String(man.version || ''))) r.error(where + ': version "' + man.version + '" is not like 1.2.3');
  if (!VERSION_RE.test(String(man.minCore || ''))) r.error(where + ': minCore "' + man.minCore + '" is not like 1.171.0');
  const verFile = path.join(base, 'VERSION');
  if (fs.existsSync(verFile) && fs.readFileSync(verFile, 'utf8').trim() !== man.version) r.error(where + ': VERSION and addon.json differ');
  langMap(man.name, 'name', where);
  langMap(man.text, 'text', where);
  // files below pb_hooks/ and pb_public/
  const real = walk(path.join(base, 'pb_hooks'), base, []).concat(walk(path.join(base, 'pb_public'), base, []));
  real.forEach(rel => { if (!allowed(rel)) r.error(where + ': ' + rel + ' is not at an allowed place (pb_hooks/<file>.js or pb_public/js|css|i18n|img/<file>)'); });
  const list = real.filter(allowed).map(rel => ({ path: rel, sha256: sha(path.join(base, rel)) }));
  nFiles += list.length;
  if (WRITE) man.files = list;
  else {
    const have = {};
    (Array.isArray(man.files) ? man.files : []).forEach(f => { have[f.path] = f.sha256; });
    list.forEach(f => {
      if (!have[f.path]) r.error(where + ': ' + f.path + ' is not in the file list of addon.json (run check-addons.js --write)');
      else if (have[f.path] !== f.sha256) r.error(where + ': checksum of ' + f.path + ' is outdated (run check-addons.js --write)');
    });
    Object.keys(have).forEach(p => { if (!list.some(f => f.path === p)) r.error(where + ': addon.json lists ' + p + ', but the file is missing'); });
  }
  // files of the page must belong to the add-on
  const c = man.client || {};
  (c.js || []).concat(c.css || []).forEach(f => { if (!list.some(x => x.path === 'pb_public/' + f)) r.error(where + ': client file ' + f + ' is not part of the add-on'); });
  if (c.view && !/^[a-z][a-z0-9_]{1,30}$/.test(String(c.view.id || ''))) r.error(where + ': client.view.id is not valid');
  // JavaScript must at least parse
  list.filter(f => f.path.endsWith('.js')).forEach(f => {
    const res = spawnSync(process.execPath, ['--check', path.join(base, f.path)], { encoding: 'utf8' });
    if (res.status !== 0) r.error(where + ': ' + f.path + ' has a syntax error: ' + String(res.stderr || '').split('\n').slice(0, 4).join(' '));
  });
  if (WRITE) fs.writeFileSync(manFile, JSON.stringify(man, null, 2) + '\n');
  if (!man.privat) {
    wanted.push({ id: id, version: man.version, tag: 'addon-' + id + '-' + man.version, minCore: man.minCore, icon: man.icon || '🧩', name: man.name, text: man.text, sha256: sha(manFile) });
  }
});
// catalogue
if (WRITE) {
  fs.writeFileSync(CATALOG, JSON.stringify({ format: 1, note: 'Written by .github/scripts/check-addons.js --write - do not edit by hand.', addons: wanted }, null, 2) + '\n');
  console.log('  addons/katalog.json written (' + wanted.length + ' add-on(s))');
} else {
  const have = Array.isArray(catalog.addons) ? catalog.addons : [];
  wanted.forEach(w => {
    const k = have.find(x => x && x.id === w.id);
    if (!k) { r.error('addons/katalog.json: "' + w.id + '" is missing (run check-addons.js --write)'); return; }
    ['version', 'tag', 'minCore', 'sha256'].forEach(f => { if (k[f] !== w[f]) r.error('addons/katalog.json: ' + f + ' of "' + w.id + '" is outdated (run check-addons.js --write)'); });
  });
  have.forEach(k => { if (k && !wanted.some(w => w.id === k.id)) r.error('addons/katalog.json lists "' + (k && k.id) + '", but there is no public add-on of that name'); });
}
console.log('  ' + ids.length + ' add-on(s), ' + nFiles + ' file(s), ' + wanted.length + ' in the catalogue');
rep.done();
