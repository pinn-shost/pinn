#!/usr/bin/env node
/* pinn. – checks the add-ons of the repository (.github/scripts/check-addons.js, since 1.171.0)

   Usage:  node .github/scripts/check-addons.js            check only (GitHub Actions, check-all.js)
           node .github/scripts/check-addons.js --write    write the file lists with checksums into addons/<id>/addon.json and
                                                           rebuild addons/catalog.json (run this after changing an add-on)

   Every add-on lives in addons/<id>/ with its manifest addon.json and its files below pb_hooks/ and pb_public/ (the same paths
   they get on the server). The server (pb_hooks/pinn-addons.js) downloads addons/catalog.json from the branch main, then the
   manifest and every file of the tag addon-<id>-<version>, and compares the SHA-256 checksums - so the lists here must match the files
   exactly. Checked: id = folder, version, minCore, names and texts in all 20 languages, allowed paths (the same rule as the server),
   every file listed with the right checksum and no file missing from the list, the files of the page (client.js/css) are part of the
   add-on, the catalogue entry matches the manifest (version, tag, checksum of addon.json). Private add-ons are never in the catalogue.
   Since 1.172.0 (interface version 2) also: the text files of client.i18n exist for all 20 languages with exactly the keys of the English
   file; every key the scripts of the add-on use (tk('…'), data-tk="…", data-tk-attr) is in the add-on's English file or in
   pb_public/i18n/en.i18n.js of pinn.; server.module is a file of the add-on; client.view.after names views ("a" or "a,b").
   Since 1.181.0 (menu bar at the bottom) also: an add-on with a page of its own (client.view) has an icon (client.view.icon or icon)
   for which pinn. has a line symbol (SYM_MAP in pb_public/js/symbols*.js) – the menu bar and its "More" grid show menus by icon only.
   Since 2.0.2 (stage G, English IDs): the catalogue is addons/catalog.json (versions of pinn. before 2.0.2 read addons/katalog.json –
   frozen, only checked to be valid). An add-on with an English ID (table "addon" of pb_hooks/pinn-vocab.js) names its former ID in
   "former": { "id", "collections" } and needs minCore 2.0.2 or newer; its catalogue entry carries "former".
   Since 2.6.0: add-ons of the repository have no "author" (that marks a community add-on) and always all 20 languages; "regions" is
   allowed. The tool for community add-ons (addons/pinn-addon.js) carries a block DATA with the names pinn. uses itself (IDs, text areas,
   countries, icons …) – --write updates it, the check compares it and lets the tool build and check a few sample add-ons. */

'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { ROOT, reporter } = require('./common');

const WRITE = process.argv.includes('--write');
const DIR = path.join(ROOT, 'addons');
const CATALOG = path.join(DIR, 'catalog.json');
const FROZEN = path.join(DIR, 'katalog.json');   // catalogue of pinn. before 2.0.2 (former IDs) – never written again
const ADDON_IDS = require(path.join(ROOT, 'pb_hooks', 'pinn-vocab.js')).VOCAB.addon;   // former ID -> English ID
const ENGLISH_OF = {};
Object.keys(ADDON_IDS).forEach(k => { ENGLISH_OF[ADDON_IDS[k]] = k; });
function cmpVersion(a, b) {
  const pa = String(a).split(/[.-]/).map(Number), pb = String(b).split(/[.-]/).map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1; }
  return 0;
}
const LANGS = ['de', 'en', 'fr', 'es', 'it', 'pt', 'zh', 'ja', 'ko', 'ru', 'nl', 'tr', 'pl', 'uk', 'cs', 'sv', 'da', 'nb', 'fi', 'hu'];
const VERSION_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/;
const vm = require('vm');
// Emoji that have a line symbol (keys of SYM_MAP in pb_public/js/symbols*.js), without the variation selector
let SYMBOL_KEYS = null;
function symbolKeys() {
  if (SYMBOL_KEYS) return SYMBOL_KEYS;
  SYMBOL_KEYS = new Set();
  const dir = path.join(ROOT, 'pb_public', 'js');
  fs.readdirSync(dir).filter(f => /^symbols\d*\.js$/.test(f)).forEach(f => {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const re = /(['"])([^'"\x00-\x7F][^'"]{0,30})\1\s*:/g;
    let m;
    while ((m = re.exec(src))) SYMBOL_KEYS.add(m[2].replace(/\uFE0F/g, ''));
  });
  return SYMBOL_KEYS;
}
const rep = reporter('Add-ons');
// texts of a key file (pinn.: PINN_I18N.keys, add-on: PINN_I18N.addKeys)
function loadKeys(file) {
  let out = null;
  try { vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window: { PINN_I18N: { keys: (c, d) => { out = d; }, addKeys: (c, d) => { out = d; } } } }); } catch (e) { return null; }
  return out;
}
const CORE_EN = loadKeys(path.join(ROOT, 'pb_public', 'i18n', 'en.i18n.js')) || {};
const placeholders = v => JSON.stringify(v).match(/\{[a-zA-Z0-9_]+\}/g) || [];
const r = { error: (msg) => rep.fail('add-ons', msg), info: (msg) => rep.info(msg) };

function sha(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
// the same rule as allowedPath() in pb_hooks/pinn-addons.js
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

/* ---------- tool for community add-ons (addons/pinn-addon.js, since 2.6.0) ---------- */
const KIT_FILE = path.join(DIR, 'pinn-addon.js');
function kitData() {
  const src = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
  const all = (text, re) => { const out = []; let m; while ((m = re.exec(text))) out.push(m[1]); return out; };
  const uniq = a => a.filter((x, i) => x && a.indexOf(x) === i).sort();
  const addonIds = fs.readdirSync(DIR).filter(n => fs.statSync(path.join(DIR, n)).isDirectory()).sort();
  const textPrefixes = uniq(Object.keys(CORE_EN).map(k => k.split('.')[0]));
  // IDs nobody else may take: add-ons (also the former IDs), pages, text areas and routes of pinn., texts of the add-ons
  const hooks = fs.readdirSync(path.join(ROOT, 'pb_hooks')).filter(f => f.endsWith('.js')).map(f => src('pb_hooks', f)).join('\n');
  const pages = src('pb_public', 'js', 'state.js').split('const ALL_MENU_TABS')[1].split('];')[0];
  const addonTexts = addonIds.flatMap(id => { const d = path.join(DIR, id, 'pb_public', 'i18n'); return fs.existsSync(d) ? fs.readdirSync(d).filter(f => /\.en\.js$/.test(f)).flatMap(f => Object.keys(loadKeys(path.join(d, f)) || {}).map(k => k.split('.')[0])) : []; });
  const coreFiles = ['js', 'css'].flatMap(d => fs.readdirSync(path.join(ROOT, 'pb_public', d))).map(f => f.split('.')[0]);
  const reservedIds = uniq(addonIds.concat(Object.keys(ADDON_IDS), ['pinn', 'core', 'addon', 'addons', 'business', 'settings', 'account'], textPrefixes, addonTexts, coreFiles,
    all(pages, /id: '([a-z]+)'/g), all(hooks, /\/api\/pinn\/([a-z0-9]+)/g)).filter(x => /^[a-z][a-z0-9]{1,23}$/.test(x)));
  const names = new Intl.DisplayNames(['en'], { type: 'language' });
  const languages = {};
  all(src('pb_public', 'js', 'languages.js').split('window.PINN_LANGUAGES = [')[1].split('\n];')[0], /(\{ code: '[a-z]{2}', name: '[^']*'[^\n]*)/g).filter(l => !/hidden:\s*true/.test(l)).forEach(l => {
    const m = /code: '([a-z]{2})', name: '([^']*)'/.exec(l);
    languages[m[1]] = { name: m[2], en: m[1] === 'nb' ? 'Norwegian' : names.of(m[1]) };
  });
  const forms = {}, core = require(path.join(ROOT, 'pb_hooks', 'pinn-textcore.js'));
  Object.keys(languages).forEach(l => { forms[l] = core.forms(l); });
  const regionBlock = src('pb_public', 'js', 'region.js');
  return { languages, forms, regions: all(regionBlock, /^\s+\['([A-Z]{2})', '[a-z]{2}-[A-Z]{2}'/gm), permissions: all(src('pb_hooks', 'pinn-addons.js').split('const PERMS = [')[1].split(']')[0], /"([a-z]+)"/g),
    icons: Array.from(symbolKeys()), addonIds, textPrefixes, reservedIds };
}
const KIT_DATA = kitData();
(function kitBlock() {
  const text = fs.readFileSync(KIT_FILE, 'utf8');
  const lines = Object.keys(KIT_DATA).map(k => '    ' + k + ': ' + JSON.stringify(KIT_DATA[k]) + ',');
  const block = '/* DATA-START */\n  const DATA = {\n' + lines.join('\n') + '\n  };\n  /* DATA-END */';
  const next = text.replace(/\/\* DATA-START \*\/[\s\S]*?\/\* DATA-END \*\//, () => block);
  if (WRITE) { if (next !== text) fs.writeFileSync(KIT_FILE, next); }
  else if (next !== text) { r.error('addons/pinn-addon.js: the block DATA is outdated (run check-addons.js --write)'); return; }
  // the tool has to accept what it creates – and to find mistakes
  const kit = require(KIT_FILE);
  const base = { id: 'sampletool', name: { en: 'Sample', de: 'Beispiel' }, text: { en: 'A sample.', de: 'Ein Beispiel.' }, author: 'Someone' };
  [{}, { languages: ['de'], regions: ['DE', 'AT'], server: true, tile: true, push: true, guests: true, kids: true }, { page: false, tile: true, languages: Object.keys(KIT_DATA.languages) },
    { page: false, tile: true, server: true }, { server: true }].forEach((o, i) => {
    const files = kit.create(Object.assign({}, base, o)), res = kit.check(files);
    res.errors.forEach(e => r.error('addons/pinn-addon.js, sample ' + (i + 1) + ': ' + e));
    files.filter(f => f.path.endsWith('.js')).forEach(f => { try { new vm.Script(f.text, { filename: f.path }); } catch (e) { r.error('addons/pinn-addon.js, sample ' + (i + 1) + ', ' + f.path + ': ' + e.message); } });
    if (files.some(f => /\{\{[a-zA-Z]+\}\}/.test(f.text))) r.error('addons/pinn-addon.js, sample ' + (i + 1) + ': a placeholder was not filled in');
  });
  const broken = kit.create(Object.assign({}, base, { languages: ['de'], server: true })).map(f => ({ path: f.path, text: f.text.replace('"sampletool.empty"', '"common.empty"').split('/api/pinn/sampletool/add').join('/api/pinn/areas') }));
  if (kit.check(broken).errors.length < 3) r.error('addons/pinn-addon.js: check() does not find foreign text keys and routes');
})();

const ids = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(n => fs.statSync(path.join(DIR, n)).isDirectory()).sort() : [];
let catalog = { format: 1, addons: [] };
if (fs.existsSync(CATALOG)) {
  try { catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8')); } catch (e) { r.error('addons/catalog.json is no valid JSON: ' + e.message); }
}
// the frozen catalogue of older versions of pinn. must stay readable
try {
  const old = JSON.parse(fs.readFileSync(FROZEN, 'utf8'));
  if (!Array.isArray(old.addons) || !old.addons.length) r.error('addons/katalog.json (frozen catalogue for pinn. before 2.0.2) has no add-ons');
} catch (e) { r.error('addons/katalog.json (frozen catalogue for pinn. before 2.0.2) is missing or no valid JSON: ' + e.message); }
const wanted = [];
const notAdapted = [];   // add-ons with their former ID (not adapted to pinn. 2.0 yet)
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
  if (man.author !== undefined) r.error(where + ': "author" is only for community add-ons (addons/README.md, section 10)');
  if (man.languages !== undefined) r.error(where + ': "languages" is only for community add-ons, add-ons of the repository have all 20');
  if (man.regions !== undefined && !(Array.isArray(man.regions) && man.regions.every(c => KIT_DATA.regions.includes(c)))) r.error(where + ': "regions" has to be a list of countries of js/region.js');
  // English IDs (since 2.0.2)
  if (ADDON_IDS[id]) notAdapted.push(id + ' → ' + ADDON_IDS[id]);
  if (ENGLISH_OF[id]) {
    const f = man.former || {};
    if (f.id !== ENGLISH_OF[id]) r.error(where + ': "former.id" must be "' + ENGLISH_OF[id] + '" (the ID before 2.0.2)');
    if (cmpVersion(man.minCore || '0', '2.0.2') < 0) r.error(where + ': minCore must be 2.0.2 or newer (English IDs)');
  }
  if (man.former !== undefined) {
    const f = man.former;
    if (!f || typeof f !== 'object' || Array.isArray(f)) r.error(where + ': "former" must be an object { id, collections }');
    else (Array.isArray(f.collections) ? f.collections : []).forEach(c => {
      if (!Array.isArray(c) || !/^[a-z][a-z0-9_]{1,40}$/.test(String(c[0] || '')) || !/^[a-z][a-z0-9_]{1,40}$/.test(String(c[1] || ''))) r.error(where + ': former.collections needs entries ["<former name>", "<new name>", { fields }]');
      else if (!(man.data && Array.isArray(man.data.collections) && man.data.collections.includes(c[1]))) r.error(where + ': former.collections renames to "' + c[1] + '", which is not in data.collections');
      // an entry that only renames fields ([name, name, { fields }]) needs pinn. 2.0.3 (2.0.2 would treat it as a rename onto itself)
      else if (c[0] === c[1] && cmpVersion(man.minCore || '0', '2.0.3') < 0) r.error(where + ': former.collections renames only fields of "' + c[0] + '" – minCore must be 2.0.3 or newer');
    });
  }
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
  if (c.view) {
    const icon = String(c.view.icon || man.icon || '').replace(/\uFE0F/g, '');
    if (!icon) r.error(where + ': client.view has no icon (needed for the menu bar, since 1.181.0)');
    else if (!symbolKeys().has(icon)) r.error(where + ': the menu icon ' + icon + ' has no line symbol in pb_public/js/symbols*.js (SYM_MAP) – choose another emoji or add one');
  }
  if (c.view && c.view.after && !/^[a-z][a-z0-9_]{1,30}(,[a-z][a-z0-9_]{1,30}){0,4}$/.test(String(c.view.after))) r.error(where + ': client.view.after is not like "view" or "view1,view2"');
  // server module (pinn-addons.js#serverModule)
  if (man.server && man.server.module) {
    if (!/^pinn-[a-z0-9-]{1,40}\.js$/.test(String(man.server.module))) r.error(where + ': server.module "' + man.server.module + '" is not like pinn-<name>.js');
    else if (!list.some(f => f.path === 'pb_hooks/' + man.server.module)) r.error(where + ': server.module ' + man.server.module + ' is not a file of the add-on');
  }
  // texts (client.i18n): every language, the keys of English, the same placeholders
  const own = {};
  (c.i18n || []).forEach(name => {
    if (!/^[a-z][a-z0-9-]{1,30}$/.test(String(name))) { r.error(where + ': client.i18n "' + name + '" is not a valid name'); return; }
    const enFile = path.join(base, 'pb_public', 'i18n', name + '.en.js');
    const en = fs.existsSync(enFile) ? loadKeys(enFile) : null;
    if (!en) { r.error(where + ': pb_public/i18n/' + name + '.en.js is missing or broken'); return; }
    Object.assign(own, en);
    LANGS.forEach(l => {
      const f = path.join(base, 'pb_public', 'i18n', name + '.' + l + '.js');
      const t = fs.existsSync(f) ? loadKeys(f) : null;
      if (!t) { r.error(where + ': pb_public/i18n/' + name + '.' + l + '.js is missing or broken'); return; }
      Object.keys(en).filter(k => !k.endsWith('#wg')).forEach(k => {
        if (t[k] === undefined) { r.error(where + ': ' + name + '.' + l + '.js has no text for "' + k + '"'); return; }
        const want = placeholders(en[k]).sort().join(), got = placeholders(t[k]).sort().join();
        if (want !== got && typeof en[k] !== 'object') r.error(where + ': ' + name + '.' + l + '.js "' + k + '" has other placeholders than English');
      });
      Object.keys(t).filter(k => !k.endsWith('#wg')).forEach(k => { if (en[k] === undefined) r.error(where + ': ' + name + '.' + l + '.js has "' + k + '", English has not'); });
    });
  });
  // every key the scripts use must exist (own texts or the texts of pinn.)
  list.filter(f => /^pb_public\/js\/.*\.js$/.test(f.path)).forEach(f => {
    const code = fs.readFileSync(path.join(base, f.path), 'utf8');
    const used = new Set();
    let m;
    const reTk = /\btk\(\s*'([a-zA-Z0-9_.]+)'/g;
    while ((m = reTk.exec(code))) used.add(m[1]);
    const reData = /data-tk="([a-zA-Z0-9_.]+)"/g;
    while ((m = reData.exec(code))) used.add(m[1]);
    const reAttr = /data-tk-attr="([^"]+)"/g;
    while ((m = reAttr.exec(code))) m[1].split(';').forEach(p => { const k = p.split(':')[1]; if (k) used.add(k.trim()); });
    used.forEach(k => { if (own[k] === undefined && CORE_EN[k] === undefined) r.error(where + ': ' + f.path + ' uses the text key "' + k + '" - neither in the add-on nor in pinn.'); });
  });
  // JavaScript must at least parse
  list.filter(f => f.path.endsWith('.js')).forEach(f => {
    const res = spawnSync(process.execPath, ['--check', path.join(base, f.path)], { encoding: 'utf8' });
    if (res.status !== 0) r.error(where + ': ' + f.path + ' has a syntax error: ' + String(res.stderr || '').split('\n').slice(0, 4).join(' '));
  });
  if (WRITE) fs.writeFileSync(manFile, JSON.stringify(man, null, 2) + '\n');
  if (!man.privat && !man.private) {
    const entry = { id: id, version: man.version, tag: 'addon-' + id + '-' + man.version, minCore: man.minCore, icon: man.icon || '🧩', name: man.name, text: man.text, sha256: sha(manFile) };
    if (man.former && man.former.id) entry.former = man.former.id;
    if (Array.isArray(man.regions) && man.regions.length) entry.regions = man.regions;
    wanted.push(entry);
  }
});
// catalogue
if (WRITE) {
  fs.writeFileSync(CATALOG, JSON.stringify({ format: 1, note: 'Written by .github/scripts/check-addons.js --write - do not edit by hand.', addons: wanted }, null, 2) + '\n');
  console.log('  addons/catalog.json written (' + wanted.length + ' add-on(s))');
} else {
  const have = Array.isArray(catalog.addons) ? catalog.addons : [];
  wanted.forEach(w => {
    const k = have.find(x => x && x.id === w.id);
    if (!k) { r.error('addons/catalog.json: "' + w.id + '" is missing (run check-addons.js --write)'); return; }
    ['version', 'tag', 'minCore', 'sha256', 'former'].forEach(f => { if (k[f] !== w[f]) r.error('addons/catalog.json: ' + f + ' of "' + w.id + '" is outdated (run check-addons.js --write)'); });
  });
  have.forEach(k => { if (k && !wanted.some(w => w.id === k.id)) r.error('addons/catalog.json lists "' + (k && k.id) + '", but there is no public add-on of that name'); });
}
console.log('  ' + ids.length + ' add-on(s), ' + nFiles + ' file(s), ' + wanted.length + ' in the catalogue');
if (notAdapted.length) console.log('  not adapted to pinn. 2.0 yet (' + notAdapted.length + '): ' + notAdapted.join(', '));
rep.done();
