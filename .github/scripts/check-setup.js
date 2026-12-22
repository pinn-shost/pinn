#!/usr/bin/env node
/* pinn. – checks the clean-up list of pinn-setup.sh (.github/scripts/check-setup.js, since 1.102.1)

   Usage:  node .github/scripts/check-setup.js

   pinn-setup.sh moves files that an earlier version installed and the app no longer uses (list OBSOLETE, between
   the markers "# >>> obsolete files" and "# <<< obsolete files") to _alt/<date>/ on every install and update.
   A wrong entry would remove a file the app needs, so this script checks:
   1. The list: every entry is a plain path below pb_public/js/, pb_public/css/, pb_public/lang/ (the old
      dictionaries, removed in 1.119.3) or pb_hooks/, or one of the two former names of the set-up wizard and the data export
      and of the English version log
      (pb_public/einrichtung.js, pb_public/datenexport.js, pb_public/i18n/versionslog.en.js – renamed in 2.0.0)
      (no "..", no wildcards, no data folders), appears only once, and is NOT a file of this repository,
      NOT loaded by src/frame.html or the built pb_public/index.html, and not a file name that pinn-setup.sh
      itself would install (function target_of).
   2. The shell block really works: it is run with "sh" in a temporary folder with made-up files – an obsolete
      file is moved to _alt/ (content kept), a missing file is no problem, a file that index.html still loads
      stays, a file that is not on the list stays, and without index.html nothing is touched. Skipped with a
      note if there is no "sh" (e.g. Windows without Git Bash) – GitHub Actions always has it.
   3. Since 1.172.0 the block "carved add-ons" (functions that left the core as add-ons): its list CARVED names exactly the
      add-ons of CARVED in pb_hooks/pinn-addons.js, each one has addons/<id>/addon.json, every old file is one of the files
      of its CARVED entry; and the block works: with the old file the add-on is installed (files, manifest, copy for the Docker
      image), with its manifest already there or without the old file (or without the marker text) nothing happens. */

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT, rel, read, exists, reporter } = require('./common');

const r = reporter('Setup clean-up list');
const SETUP = path.join(ROOT, 'pinn-setup.sh');
const ALLOWED = ['pb_public/js/', 'pb_public/css/', 'pb_public/lang/', 'pb_hooks/', 'pb_public/einrichtung.js', 'pb_public/datenexport.js', 'pb_public/i18n/versionslog.en.js'];

if (!exists(SETUP)) {
  r.fail('pinn-setup.sh', 'missing');
  r.done();
  process.exit();
}
const script = read(SETUP);
const a = script.indexOf('# >>> obsolete files');
const b = script.indexOf('# <<< obsolete files');
if (a < 0 || b < a) {
  r.fail('pinn-setup.sh', 'markers "# >>> obsolete files" / "# <<< obsolete files" not found');
  r.done();
  process.exit();
}
const block = script.slice(a, b);

// ---------- 1: the list ----------
const m = block.match(/^OBSOLETE="([^"]*)"/m);
if (!m) {
  r.fail('pinn-setup.sh', 'line OBSOLETE="…" not found between the markers');
}
const entries = m ? m[1].split(/\s+/).filter(Boolean) : [];
const seen = new Set();
const frame = exists(path.join(ROOT, 'src', 'frame.html')) ? read(path.join(ROOT, 'src', 'frame.html')) : '';
const built = exists(path.join(ROOT, 'pb_public', 'index.html')) ? read(path.join(ROOT, 'pb_public', 'index.html')) : '';
// Names that pinn-setup.sh's target_of() installs (word list of its case branches)
const targetText = (script.match(/\nziel\(\) \{[\s\S]*?\n\}\n/) || [''])[0];
entries.forEach(entry => {
  if (!/^[A-Za-z0-9._\/-]+$/.test(entry) || entry.includes('..') || entry.startsWith('/')) { r.fail(entry, 'not a plain relative path'); return; }
  if (!ALLOWED.some(p => (p.endsWith('/') ? entry.startsWith(p) && entry.length > p.length : entry === p))) r.fail(entry, 'must be a file below / one of ' + ALLOWED.join(', '));
  if (seen.has(entry)) r.fail(entry, 'listed twice');
  seen.add(entry);
  if (exists(path.join(ROOT, entry))) r.fail(entry, 'this file is part of the repository – the release installs it and the clean-up would move it away again');
  const shown = entry.replace(/^pb_public\//, '');
  if (frame.includes(shown) || built.includes(shown)) r.fail(entry, 'is still loaded by src/frame.html / pb_public/index.html');
  const base = path.basename(entry);
  if (new RegExp('(^|[|\\s])' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([|)\\s]|$)').test(targetText)) r.fail(entry, 'pinn-setup.sh (target_of) still installs a file with this name');
});
r.info(entries.length + ' obsolete file(s) on the list');

// ---------- 2: run the block ----------
const hasSh = spawnSync('sh', ['-c', 'exit 0']).status === 0;
if (!hasSh) {
  r.info('no "sh" on this computer – the shell block was NOT run (GitHub Actions does it)');
} else if (entries.length) {
  const run = (setup) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pinn-setup-test-'));
    try {
      setup(dir);
      const res = spawnSync('sh', ['-c', 'OLD_DIR="_alt/test"; ' + block + '\necho "MOVED=$MOVED"'], { cwd: dir, encoding: 'utf8' });
      const gone = ((res.stdout || '').match(/MOVED=(\d+)/) || [])[1];
      return { dir, res, moved: gone === undefined ? null : Number(gone) };
    } catch (e) { return { dir, err: e }; }
  };
  const put = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  const has = (dir, file) => fs.existsSync(path.join(dir, file));
  const first = entries[0];
  const cases = [
    ['obsolete file is moved to _alt/ with its content', dir => { put(dir, 'pb_public/index.html', '<script src="js/x.js"></script>'); put(dir, first, 'OLD'); put(dir, 'pb_data/keep.txt', 'DATA'); },
      (o) => o.moved === 1 && !has(o.dir, first) && has(o.dir, '_alt/test/' + first) && fs.readFileSync(path.join(o.dir, '_alt/test', first), 'utf8') === 'OLD' && has(o.dir, 'pb_data/keep.txt') && has(o.dir, 'pb_public/index.html')],
    ['missing file is no problem', dir => { put(dir, 'pb_public/index.html', 'x'); },
      (o) => o.res && o.res.status === 0 && o.moved === 0 && !has(o.dir, '_alt')],
    ['a file that index.html still loads stays', dir => { put(dir, 'pb_public/index.html', '<script src="' + first.replace(/^pb_public\//, '') + '?v=1"></script>'); put(dir, first, 'IN USE'); },
      (o) => o.moved === 0 && has(o.dir, first) && !has(o.dir, '_alt')],
    ['other files stay', dir => { put(dir, 'pb_public/index.html', 'x'); put(dir, 'pb_public/js/other.js', 'KEEP'); put(dir, 'pb_hooks/a.pb.js', 'KEEP'); },
      (o) => o.moved === 0 && has(o.dir, 'pb_public/js/other.js') && has(o.dir, 'pb_hooks/a.pb.js')],
    ['without index.html nothing is touched', dir => { put(dir, first, 'OLD'); },
      (o) => o.moved === 0 && has(o.dir, first) && !has(o.dir, '_alt')],
  ];
  cases.forEach(([label, setup, ok]) => {
    const o = run(setup);
    let good = false;
    try { good = !o.err && ok(o); } catch (e) { good = false; }
    if (!good) r.fail('shell block', 'test "' + label + '" failed' + (o.res ? ' (' + String(o.res.stderr || o.res.stdout).trim().slice(0, 200) + ')' : ''));
    fs.rmSync(o.dir, { recursive: true, force: true });
  });
  r.info(cases.length + ' tests of the shell block');
}

// ---------- 3: add-ons that left the core (since 1.172.0) ----------
(function carvedBlock() {
  const ca = script.indexOf('# >>> carved add-ons');
  const cb = script.indexOf('# <<< carved add-ons');
  if (ca < 0 || cb < ca) { r.fail('pinn-setup.sh', 'markers "# >>> carved add-ons" / "# <<< carved add-ons" not found'); return; }
  const cblock = script.slice(ca, cb);
  const m = /CARVED="([^"]*)"/.exec(cblock);
  if (!m) { r.fail('pinn-setup.sh', 'CARVED not found in the block "carved add-ons"'); return; }
  // entries "<id>[/<former id>]:<old file>[@<marker>]" (English IDs since 2.0.2; the folder of the release is addons/<id> or addons/<former id>)
  const list = m[1].split(/\s+/).filter(Boolean).map(e => {
    const ids = e.split(':')[0]; const rest = e.slice(ids.length + 1); const id = ids.split('/')[0]; const former = ids.split('/')[1] || id;
    const folder = exists(path.join(ROOT, 'addons', id, 'addon.json')) ? id : former;
    return { id, former, folder, file: rest.split('@')[0], marker: rest.split('@')[1] || '' };
  });
  let carved = [];
  try { carved = require(path.join(ROOT, 'pb_hooks', 'pinn-addons.js')).CARVED || []; } catch (e) { r.fail('pb_hooks/pinn-addons.js', 'CARVED could not be read: ' + e.message); return; }
  const ids = list.map(x => x.id + '/' + x.former).sort().join(','), want = carved.map(c => c.id + '/' + (c.former || c.id)).sort().join(',');
  if (ids !== want) r.fail('pinn-setup.sh', 'CARVED (' + ids + ') does not match CARVED in pinn-addons.js (' + want + ')');
  list.forEach(x => {
    if (!exists(path.join(ROOT, 'addons', x.folder, 'addon.json'))) r.fail('pinn-setup.sh', 'CARVED names "' + x.id + '", but neither addons/' + x.id + '/ nor addons/' + x.former + '/ has an addon.json');
    const c = carved.find(y => y.id === x.id);
    if (c && !x.marker && (c.files || []).indexOf(x.file) < 0) r.fail('pinn-setup.sh', 'old file ' + x.file + ' of "' + x.id + '" is not in the files of its CARVED entry');
    if (!/^pb_(hooks|public)\/[a-z0-9/_.-]+$/.test(x.file)) r.fail('pinn-setup.sh', 'old file "' + x.file + '" is no plain path below pb_hooks/ or pb_public/');
  });
  r.info(list.length + ' add-on(s) that left the core');
  if (!hasSh) return;
  const first = list.find(x => !x.marker);
  if (!first) return;
  const stubs = 'OLD_DIR="_alt/test"; ok() { echo "OK $1"; }; m() { echo "$1"; };\n' +
    'take_over() { mkdir -p "$(dirname "$2")"; if [ -f "$2" ]; then mkdir -p "$OLD_DIR/$(dirname "$2")"; mv "$2" "$OLD_DIR/$2"; fi; mv "$1" "$2"; }\n';
  const runC = (setup) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pinn-setup-carved-'));
    setup(dir);
    const res = spawnSync('sh', ['-c', stubs + cblock + '\ntake_over_addons ./rel'], { cwd: dir, encoding: 'utf8' });
    return { dir, res };
  };
  const put = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  const has = (dir, file) => fs.existsSync(path.join(dir, file));
  const rd = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8');
  const relPkg = (dir) => { put(dir, 'rel/addons/' + first.id + '/addon.json', '{"id":"' + first.id + '"}'); put(dir, 'rel/addons/' + first.id + '/' + first.file, 'NEW'); put(dir, 'rel/addons/' + first.id + '/pb_hooks/extra-' + first.id + '.js', 'HOOK'); };
  // the release still has the add-on under its former ID (not adapted yet): installed under that ID
  const relPkgFormer = (dir) => { put(dir, 'rel/addons/' + first.former + '/addon.json', '{"id":"' + first.former + '"}'); put(dir, 'rel/addons/' + first.former + '/' + first.file, 'NEW'); };
  const cases = [
    ['old file there: add-on installed (files, manifest, copy for the image), old file kept in _alt/', dir => { relPkg(dir); put(dir, first.file, 'OLD'); fs.mkdirSync(path.join(dir, 'pb_data')); },
      (o) => rd(o.dir, first.file) === 'NEW' && rd(o.dir, '_alt/test/' + first.file) === 'OLD' && has(o.dir, 'pb_hooks/extra-' + first.id + '.js') &&
        has(o.dir, 'pb_hooks/addons/' + first.id + '.json') && has(o.dir, 'pb_data/pinn_addons/files/' + first.id + '/' + first.file) &&
        has(o.dir, 'pb_data/pinn_addons/files/' + first.id + '/pb_hooks/addons/' + first.id + '.json')],
    ['manifest already there: nothing happens', dir => { relPkg(dir); put(dir, first.file, 'OLD'); put(dir, 'pb_hooks/addons/' + first.id + '.json', '{}'); },
      (o) => rd(o.dir, first.file) === 'OLD' && !has(o.dir, '_alt')],
    ['manifest of the former ID in the former folder: nothing happens', dir => { relPkg(dir); put(dir, first.file, 'OLD'); put(dir, 'pb_hooks/erweiterungen/' + first.former + '.json', '{}'); },
      (o) => rd(o.dir, first.file) === 'OLD' && !has(o.dir, '_alt')],
    ['release folder under the former ID: installed under that ID', dir => { relPkgFormer(dir); put(dir, first.file, 'OLD'); },
      (o) => rd(o.dir, first.file) === 'NEW' && has(o.dir, 'pb_hooks/addons/' + first.former + '.json')],
    ['old file missing (new installation): nothing happens', dir => { relPkg(dir); },
      (o) => !has(o.dir, first.file) && !has(o.dir, 'pb_hooks/addons/' + first.id + '.json')],
  ];
  const marked = list.find(x => x.marker);
  if (marked) cases.push(['old file without the marker text: nothing happens', dir => {
    put(dir, 'rel/addons/' + marked.id + '/addon.json', '{"id":"' + marked.id + '"}'); put(dir, 'rel/addons/' + marked.id + '/pb_public/js/x-' + marked.id + '.js', 'NEW'); put(dir, marked.file, 'no marker here');
  }, (o) => !has(o.dir, 'pb_hooks/addons/' + marked.id + '.json') && !has(o.dir, 'pb_public/js/x-' + marked.id + '.js')]);
  cases.forEach(([label, setup, okFn]) => {
    let o, good = false;
    try { o = runC(setup); good = o.res.status === 0 && okFn(o); } catch (e) { good = false; }
    if (!good) r.fail('carved add-ons block', 'test "' + label + '" failed' + (o && o.res ? ' (' + String(o.res.stderr || o.res.stdout).trim().slice(0, 200) + ')' : ''));
    if (o) fs.rmSync(o.dir, { recursive: true, force: true });
  });
  r.info(cases.length + ' tests of the block "carved add-ons"');
})();

r.done();
