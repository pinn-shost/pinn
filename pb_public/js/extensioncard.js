/* pinn. – Card "Settings → Add-ons" (js/extensioncard.js, since 1.171.0)
   Classic script, shares the global scope with the other files in js/. The list is for admins only; its switches apply to the whole installation
   (all families on the server). Data comes from GET /api/pinn/addons (pb_hooks/addons.pb.js):
   every add-on of the catalogue on GitHub (addons/catalog.json, until 2.0.2 addons/katalog.json) and every add-on on this server (private ones like Business too).
   - switched off = greyed out; the switch downloads and switches on, or hides (files and data stay)
   - switched on: "keep up to date automatically" and, if there is a newer version, "Update now"
   - switching off asks "Keep or delete the data?" (keep is the default); deleting needs a second confirmation and makes a backup
   - greyed out with data left: hint with the amount and the button "Delete data"; backups can be restored here
   After new hooks PocketBase restarts by itself: the card waits until pinn. answers again and reloads the page.
   Since 1.189.0 switching on and "Update now" show a window with a wheel and the steps (like the update of pinn.): pinn. is
   not reachable for a moment while it restarts – the window says so and stays until the page loads anew.
   Since 1.192.0: before switching on, a window lists what the add-on may do (manifest "permissions") and the add-ons it builds on
   ("requires") – they are switched on with it; switching off a base asks to switch off the add-ons built on it as well. Private
   add-ons can be uploaded as a ZIP (unpacked here in the browser, checked again by the server). Since 1.192.1 a ZIP can also update
   or repair an installed add-on: the server compares first (privat-pruefen), the window shows what changes; the version before
   stays as a backup ("Back to x.y" in the row).
   Since 2.6.0: community add-ons – "Garden by <author>", the languages and countries an add-on is made for, its discussion on GitHub. */

let paCard = null;          // last answer of the server
let paCardBusy = '';        // id of the add-on being changed
let paCardOpened = false;

function paCardEl() { return document.getElementById('paCardBody'); }
// "Garden", for a community add-on "Garden by <author>" (since 2.6.0; "by" is part of the name and the same in every language)
function paCardName(x) { return (paPick(x.name) || x.id) + (x.author && x.author.name ? ' by ' + x.author.name : ''); }
// "German, English" / "Austria, Germany" for a list of codes in the language of the app
function paCardCodes(list, type) {
  let names = null;
  try { names = new Intl.DisplayNames([sysLocale()], { type: type }); } catch (e) { /* the codes */ }
  return (list || []).map(c => { try { return (names && names.of(c)) || c; } catch (e) { return c; } }).sort((a, b) => a.localeCompare(b, sysLocale())).join(', ');
}
// "Languages: … · Regions: …" of an add-on with such a limit, otherwise ''
function paCardLimits(x) {
  return [(x.languages || []).length ? tk('addon.languages', { list: paCardCodes(x.languages, 'language') }) : '',
    (x.regions || []).length ? tk('addon.regions', { list: paCardCodes(x.regions, 'region') }) : ''].filter(Boolean).join(' · ');
}
// Error code of the server → text (codes English since 2.0.0, stage F2c; a former code is understood – js/vocab.js)
const PA_CARD_ERRORS = {
  github: 'addon.err.github', missing: 'addon.err.missing', checksum: 'addon.err.checksum', core: 'addon.err.core',
  path: 'addon.err.path', rights: 'addon.err.rights', still_on: 'addon.err.stillOn', base_missing: 'addon.err.base',
  manifest: 'addon.err.manifest', too_large: 'addon.err.size', no_backup: 'addon.err.noBackup',
};
function paCardErr(d) {
  let code = String((d && d.code) || '');
  if (window.PINN_VOCAB) code = PINN_VOCAB.value('errorCode', code);
  if (PA_CARD_ERRORS[code]) return tk(PA_CARD_ERRORS[code]);
  return tk('addon.err.generic', { msg: String((d && d.error) || '?') });
}
function paCardToast(text, isError) { try { finShowToast(text, !!isError); } catch (e) { alert(text); } }
function paCardDate(iso) {
  try { return new Date(iso).toLocaleString(sysLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(iso || ''); }
}

// Who sees what (since 2.6.0): admins the whole card, every other profile with settings only the switch for add-ons of other languages and
// countries, and only while there is such an add-on. True = admin.
function paCardShow() {
  const det = document.getElementById('settingsAddonsAccordion');
  if (!det) return false;
  let admin = false, full = false;
  try { full = settingsFullAccess(); admin = full && isCurrentUserAdmin(); } catch (e) { admin = false; }
  const hide = !admin && !(full && paLimited());
  const changed = det.classList.contains('hidden') !== hide;
  det.classList.toggle('hidden', hide);
  if (paCardEl()) paCardEl().classList.toggle('hidden', !admin);
  document.getElementById('addonsAnywhereBox').classList.toggle('is-alone', !admin);
  if (changed && currentView === 'settings' && typeof setmRefresh === 'function') setmRefresh();
  return admin;
}
// Shows or hides the card (renderSettings) and loads it once it is opened
function paRenderCard() {
  // the own cards of the add-ons are for every member with settings, not only for admins (2.0.3)
  try { paRenderSettingsCards(); } catch (e) { /* add-ons not ready */ }
  const det = document.getElementById('settingsAddonsAccordion');
  if (!det) return;
  try { paRenderAnywhere(); } catch (e) { /* add-ons not ready */ }
  if (!paCardShow()) return;
  if (!det.dataset.paWired) {
    det.dataset.paWired = '1';
    det.addEventListener('toggle', () => { if (det.open) paCardLoad(false); });
    det.addEventListener('click', paCardClick);
    det.addEventListener('change', paCardChange);
  }
  if (det.open) paCardLoad(false);
}
async function paCardLoad(check) {
  const el = paCardEl();
  if (!el) return;
  if (!paCard) el.innerHTML = '<p class="text-xs text-ink/50">' + escapeHtml(tk('addon.loading')) + '</p>';
  try {
    const res = await apiFetch('/api/pinn/addons' + (check ? '?check=1' : ''), { cache: 'no-store' });
    const d = await res.json();
    if (!res.ok) throw d;
    paCard = d;
  } catch (e) {
    el.innerHTML = '<p class="text-xs text-red-600">' + escapeHtml(paCardErr(e)) + '</p>';
    return;
  }
  paCardOpened = true;
  paCardRender();
  if (paCard.restart) paCardWaitRestart();
}
function paCardRow(x) {
  const on = x.installed && x.on;
  const busy = paCardBusy === x.id;
  const dis = !paCard.allowed || busy || (!x.installed && x.tooOld) ? ' disabled' : '';
  const meta = [];
  if (x.version) meta.push(tk('addon.version', { v: x.version }));
  else if (x.catalog) meta.push(tk('addon.notInstalled') + ' · ' + tk('addon.version', { v: x.catalog }));
  if (x.author) meta.push(tk('addon.community'));
  else if (x.private) meta.push(tk('addon.private'));
  const req = paCardReqList(x);
  let html = '<div class="pa-row' + (on ? '' : ' is-off') + '" data-pa-id="' + escapeHtml(x.id) + '">'
    + '<div class="pa-row-top"><span class="pa-ico">' + escapeHtml(x.icon || '🧩') + '</span>'
    + '<span class="pa-txt"><span class="pa-name">' + escapeHtml(paCardName(x)) + '</span><span class="pa-meta">' + escapeHtml(meta.join(' · ')) + '</span>'
    + (paPick(x.text) ? '<span class="pa-desc">' + escapeHtml(paPick(x.text)) + '</span>' : '') + '</span>'
    + '<label class="ov-set-switch"><input type="checkbox" data-pa-switch="' + escapeHtml(x.id) + '" aria-label="' + escapeHtml(paCardName(x)) + '"' + (on ? ' checked' : '') + dis + ' /><span class="ov-track"></span><span class="ov-knob"></span></label></div>';
  if (busy) html += '<p class="pa-note">' + escapeHtml(tk(x.installed ? 'addon.updating' : 'addon.installing')) + '</p>';
  // since 1.192.0: what it builds on, what builds on it, what it may do
  if (req.length) html += '<p class="pa-note' + ((x.missing || []).length && on ? ' pa-warn' : '') + '">' + escapeHtml(tk('addon.needs', { list: req.join(', ') })) + '</p>';
  if ((x.usedBy || []).length) html += '<p class="pa-note">' + escapeHtml(tk('addon.usedBy', { list: x.usedBy.map(paCardNameOf).join(', ') })) + '</p>';
  if ((x.permissions || []).length) html += '<p class="pa-note pa-perms">' + escapeHtml(tk('addon.mayList', { list: x.permissions.map(paPermLabel).join(' · ') })) + '</p>';
  // since 2.6.0: made for certain languages and countries, discussion on GitHub
  const limits = paCardLimits(x);
  if (limits) html += '<p class="pa-note">' + escapeHtml(limits) + '</p>';
  if (limits && on && !paAnywhere && !paFits(x)) html += '<p class="pa-note pa-warn">' + escapeHtml(tk('addon.hiddenHere', { place: tk('addon.card.title') })) + '</p>';
  if (x.link) html += '<a class="pa-link" href="' + escapeHtml(x.link) + '" target="_blank" rel="noopener">' + escapeHtml(tk('addon.discussion')) + ' ↗</a>';
  if (x.tooOld) html += '<p class="pa-note pa-warn">' + escapeHtml(tk('addon.coreTooOld', { v: x.minCore })) + '</p>';
  if (x.old) html += '<p class="pa-note pa-warn">' + escapeHtml(tk(x.private ? 'addon.oldLocal' : 'addon.old')) + '</p>';
  // since 2.0.2: made for a version of pinn. before 2.0 (public ones are replaced by their English version automatically)
  // a private add-on: its developer finds what became what in the migration table (2.0.3)
  if (x.notAdapted && !x.old) html += '<p class="pa-note pa-warn">' + escapeHtml(tk(x.private ? 'addon.notAdaptedLocal' : 'addon.notAdapted'))
    + (x.private ? ' <a href="' + escapeHtml(PINN_GITHUB.repo) + '/blob/main/MIGRATION-2.0.md" target="_blank" rel="noopener">MIGRATION-2.0.md</a>' : '') + '</p>';
  if (on && !x.private) {
    html += '<label class="pa-check"><input type="checkbox" data-pa-auto="' + escapeHtml(x.id) + '"' + (x.auto ? ' checked' : '') + (paCard.allowed ? '' : ' disabled') + '><span>' + escapeHtml(tk('addon.auto')) + '</span></label>';
    if (x.new) html += '<button type="button" class="pa-btn primary" data-pa-act="update" data-id="' + escapeHtml(x.id) + '"' + (paCard.allowed && !busy ? '' : ' disabled') + '>' + escapeHtml(tk('addon.updateNow', { v: x.new })) + '</button>';
  }
  // back to the version before the last update (since 1.192.1)
  if (x.installed && x.previous && x.previous.version && paCard.allowed) {
    html += '<button type="button" class="pa-link pa-undo" data-pa-act="undo" data-id="' + escapeHtml(x.id) + '"' + (busy ? ' disabled' : '') + '>↶ ' + escapeHtml(tk('addon.undo.button', { version: x.previous.version })) + '</button>';
  }
  if (!on && x.data && x.data.n > 0) {
    html += '<div class="pa-data"><span>' + escapeHtml(tk('addon.data', { n: x.data.n })) + '</span>'
      + (paCard.allowed ? '<button type="button" class="pa-btn danger" data-pa-act="delete" data-id="' + escapeHtml(x.id) + '">' + escapeHtml(tk('addon.deleteData')) + '</button>' : '') + '</div>';
  }
  if (paCard.allowed && (x.backups || []).length) {
    html += '<details class="pa-backups"><summary>' + escapeHtml(tk('addon.restore')) + '</summary>' + x.backups.map(b => '<button type="button" class="pa-link" data-pa-act="restore" data-id="' + escapeHtml(x.id) + '" data-file="' + escapeHtml(b.file) + '">'
      + escapeHtml(paCardDate(b.time) + ' · ' + tk('addon.entries', { n: b.n })) + '</button>').join('') + '</details>';
  }
  return html + '</div>';
}
function paCardRender() {
  const el = paCardEl();
  if (!el || !paCard) return;
  let html = '<p class="text-xs text-ink/55 leading-relaxed mb-3">' + escapeHtml(tk('addon.intro')) + '</p>';
  if (!paCard.allowed) html += '<p class="pa-note pa-warn mb-3">' + escapeHtml(tk('addon.noRights')) + '</p>';
  if (paCard.catalog && paCard.catalog.error) html += '<p class="pa-note pa-warn mb-3">' + escapeHtml(tk('addon.catalogError')) + '</p>';
  if (paCard.restart) html += '<p class="pa-note mb-3" id="paRestartNote">' + escapeHtml(tk('addon.restart')) + '</p>';
  const list = (paCard.list || []).slice().sort((a, b) => (b.installed && b.on) - (a.installed && a.on) || paCardName(a).localeCompare(paCardName(b)));
  html += list.length ? '<div class="pa-list">' + list.map(paCardRow).join('') + '</div>' : '<p class="text-xs text-ink/50">' + escapeHtml(tk('addon.none')) + '</p>';
  html += '<div class="flex justify-end mt-3"><button type="button" class="pa-link" data-pa-act="check">↻ ' + escapeHtml(tk('addon.check')) + '</button></div>';
  // private add-on from a ZIP (since 1.192.0)
  if (paCard.allowed) {
    html += '<div class="pa-zip"><button type="button" class="pa-btn" data-pa-act="zip">⬆ ' + escapeHtml(tk('addon.zip.button')) + '</button>'
      + '<p class="pa-note">' + escapeHtml(tk('addon.zip.hint')) + '</p>'
      + '<a class="pa-link" href="' + escapeHtml(PINN_GITHUB.repo) + '/discussions/categories/add-ons" target="_blank" rel="noopener">' + escapeHtml(tk('addon.findCommunity')) + ' ↗</a>'
      + '<input type="file" accept=".zip,application/zip" class="hidden" data-pa-zip></div>';
  }
  el.innerHTML = html;
}
function paCardItem(id) { return paCard && (paCard.list || []).find(x => x.id === id) || null; }
function paCardNameOf(id) { const x = paCardItem(id); return x ? paCardName(x) : id; }
// "Baby 1.2.0 or newer" for every add-on in "requires"
function paCardReqList(x) {
  const r = x && x.requires && typeof x.requires === 'object' ? x.requires : {};
  return Object.keys(r).map(id => r[id] ? tk('addon.versionMin', { name: paCardNameOf(id), v: r[id] }) : paCardNameOf(id));
}
// Names of a list of the server ({ id, name, min } – code "abhaengig"/"gebraucht")
function paCardListNames(list) {
  return (Array.isArray(list) ? list : []).map(d => {
    const name = paPick(d.name) || paCardNameOf(d.id);
    return d.min ? tk('addon.versionMin', { name: name, v: d.min }) : name;
  });
}

async function paCardPost(path, body) {
  const res = await apiFetch('/api/pinn/addons/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let d = {};
  try { d = await res.json(); } catch (e) { d = {}; }
  if (!res.ok) throw d;
  return d;
}
// After a change: the server list, the add-ons of this page and - with new hooks - the restart
async function paCardAfter(d) {
  if (d && d.restart) { paCard.restart = true; paCardRender(); paLoadStep(2); paCardWaitRestart(); return; }
  paLoadClose();
  await paCardLoad(false);
  try { await paFetch(); } catch (e) { /* ignore */ }
}

/* ---------- window "add-on is loading" (since 1.189.0) ----------
   step 1 = files are fetched and checked, 2 = pinn. restarts (not reachable for a moment), 3 = the page loads anew */
const PA_LOAD_STEPS = ['addon.load.step1', 'addon.load.step2', 'addon.load.step3'];
let paLoadT0 = 0;
function paLoadOpen(name, update) {
  let ov = document.getElementById('paLoadModal');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'paLoadModal';
    ov.className = 'hidden fixed inset-0 bg-ink/30 backdrop-blur-sm z-[470] grid place-items-center';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('data-no-back', '');
    ov.innerHTML = '<div class="pa-load-box bg-paper rounded-2xl shadow-xl fade-in" aria-live="polite">'
      + '<div id="paLoadSpin" class="sm-spin"></div><h4 id="paLoadTitle" class="font-head text-lg text-center"></h4>'
      + '<ol id="paLoadSteps" class="sm-steps"></ol><p id="paLoadMsg" class="text-xs text-ink/55 text-center leading-snug"></p></div>';
    document.body.appendChild(ov);
  }
  document.getElementById('paLoadTitle').textContent = tk(update ? 'addon.load.titleUpdate' : 'addon.load.title', { name: name });
  document.getElementById('paLoadMsg').textContent = tk('addon.load.hint');
  document.getElementById('paLoadSpin').className = 'sm-spin';
  const ol = document.getElementById('paLoadSteps');
  ol.textContent = '';
  PA_LOAD_STEPS.forEach(k => { const li = document.createElement('li'); li.textContent = tk(k); ol.appendChild(li); });
  paLoadT0 = Date.now();
  paLoadStep(1);
  ov.classList.remove('hidden');
}
function paLoadStep(n) {
  const ol = document.getElementById('paLoadSteps');
  if (!ol) return;
  Array.from(ol.children).forEach((li, i) => { li.className = i + 1 < n ? 'done' : i + 1 === n ? 'on' : ''; });
}
function paLoadSlow() {
  const m = document.getElementById('paLoadMsg');
  if (m && Date.now() - paLoadT0 > 90000) m.textContent = tk('addon.load.slow');
}
function paLoadClose() {
  const ov = document.getElementById('paLoadModal');
  if (ov) ov.classList.add('hidden');
}
async function paCardSwitch(id, on, input) {
  const x = paCardItem(id);
  if (!x) return;
  if (!on && x.data && x.data.n > 0) {
    const choice = await paCardAsk({
      title: tk('addon.offTitle', { name: paCardName(x) }), text: tk('addon.offText', { count: tk('addon.entries', { n: x.data.n }) }),
      buttons: [{ v: 'keep', label: tk('addon.keep'), primary: true }, { v: 'delete', label: tk('addon.delete'), danger: true }],
    });
    if (!choice) { if (input) input.checked = true; return; }
    paCardBusy = id; paCardRender();
    try {
      await paCardPost('switch', { id: id, on: false });
      if (choice === 'delete') { paCardBusy = ''; await paCardLoad(false); await paCardDelete(id); return; }
    } catch (e) { paCardToast(paCardErr(e), true); }
    paCardBusy = '';
    await paCardAfter(null);
    return;
  }
  // since 1.192.0: permissions and bases first (window), add-ons built on it when switching off
  let withDeps = false;
  if (on) {
    const perms = (x.permissions || []).map(paPermLabel);
    const r = x.requires || {};
    const deps = (x.missing || []).map(d => r[d] ? tk('addon.versionMin', { name: paCardNameOf(d), v: r[d] }) : paCardNameOf(d));
    if (perms.length || deps.length) {
      const ok = await paCardAsk({
        title: tk('addon.onTitle', { name: paCardName(x) }),
        sections: [perms.length ? { text: tk('addon.permsText'), list: perms } : null, deps.length ? { text: tk('addon.needsText'), list: deps } : null].filter(Boolean),
        buttons: [{ v: 'on', label: tk('addon.onConfirm'), primary: true }],
      });
      if (ok !== 'on') { if (input) input.checked = false; return; }
      withDeps = deps.length > 0;
    }
  } else if ((x.usedBy || []).length) {
    const ok = await paCardAsk({
      title: tk('addon.offDepsTitle', { name: paCardName(x) }),
      sections: [{ text: tk('addon.offDepsText'), list: x.usedBy.map(paCardNameOf) }],
      buttons: [{ v: 'off', label: tk('addon.offConfirm'), danger: true }],
    });
    if (ok !== 'off') { if (input) input.checked = true; return; }
    withDeps = true;
  }
  paCardBusy = id; paCardRender();
  if (on) paLoadOpen(paCardName(x), false);
  const d = await paCardPostDeps('switch', { id: id, on: !!on, withDeps: withDeps }, x, on);
  paCardBusy = '';
  await paCardAfter(d);
}
// Post; the server still says "needs other add-ons" / "others build on it" (list changed meanwhile): ask once and send again with "withDeps": true
async function paCardPostDeps(path, body, x, on) {
  try { return await paCardPost(path, body); } catch (e) {
    const code = PINN_VOCAB.value('errorCode', String((e && e.code) || '')); // until 2.0.2 "abhaengig" / "gebraucht"
    if ((code === 'needs_bases' || code === 'needed_by') && !body.withDeps) {
      paLoadClose();
      const off = code === 'needed_by';
      const ok = await paCardAsk({
        title: tk(off ? 'addon.offDepsTitle' : 'addon.onTitle', { name: paCardName(x) }),
        sections: [{ text: tk(off ? 'addon.offDepsText' : 'addon.needsText'), list: paCardListNames(e.list) }],
        buttons: [{ v: 'go', label: tk(off ? 'addon.offConfirm' : 'addon.onConfirm'), primary: !off, danger: off }],
      });
      if (ok !== 'go') return null;
      if (on) paLoadOpen(paCardName(x), path === 'update');
      return paCardPostDeps(path, Object.assign({}, body, { withDeps: true }), x, on);
    }
    paLoadClose();
    paCardToast(paCardErr(e), true);
    return null;
  }
}
async function paCardDelete(id) {
  const x = paCardItem(id);
  if (!x) return;
  const ok = await paCardAsk({
    title: tk('addon.delTitle', { name: paCardName(x) }), text: tk('addon.delText', { count: tk('addon.entries', { n: (x.data && x.data.n) || 0 }) }),
    buttons: [{ v: 'yes', label: tk('addon.delConfirm'), danger: true }],
  });
  if (ok !== 'yes') return;
  paCardBusy = id; paCardRender();
  try { await paCardPost('delete-data', { id: id, confirmed: id }); paCardToast(tk('addon.deleted')); } catch (e) { paCardToast(paCardErr(e), true); }
  paCardBusy = '';
  await paCardAfter(null);
}
async function paCardRestore(id, file) {
  const x = paCardItem(id);
  const b = x && (x.backups || []).find(s => s.file === file);
  if (!b || !confirm(tk('addon.restoreConfirm', { date: paCardDate(b.time), count: tk('addon.entries', { n: b.n }) }))) return;
  paCardBusy = id; paCardRender();
  try { const d = await paCardPost('restore', { id: id, file: file }); paCardToast(tk('addon.restored', { n: d.restored || 0 })); } catch (e) { paCardToast(paCardErr(e), true); }
  paCardBusy = '';
  await paCardAfter(null);
}
async function paCardUpdate(id) {
  const x = paCardItem(id);
  paCardBusy = id; paCardRender();
  paLoadOpen(x ? paCardName(x) : id, true);
  const d = await paCardPostDeps('update', { id: id }, x || { id: id }, true);
  paCardBusy = '';
  await paCardAfter(d);
}
function paCardClick(e) {
  const b = e.target.closest('[data-pa-act]');
  if (!b || b.disabled) return;
  const act = b.dataset.paAct, id = b.dataset.id || '';
  if (act === 'check') paCardLoad(true);
  else if (act === 'update') paCardUpdate(id);
  else if (act === 'undo') paCardUndo(id);
  else if (act === 'delete') paCardDelete(id);
  else if (act === 'restore') paCardRestore(id, b.dataset.file || '');
  else if (act === 'zip') { const f = paCardEl() && paCardEl().querySelector('[data-pa-zip]'); if (f) { f.value = ''; f.click(); } }
}
async function paCardChange(e) {
  const t = e.target;
  if (t.matches && t.matches('[data-pa-zip]')) { if (t.files && t.files[0]) paCardZip(t.files[0]); return; }
  if (t.dataset.paSwitch) { paCardSwitch(t.dataset.paSwitch, t.checked, t); return; }
  if (t.dataset.paAuto) {
    try { await paCardPost('auto', { id: t.dataset.paAuto, on: t.checked }); } catch (err) { t.checked = !t.checked; paCardToast(paCardErr(err), true); }
  }
}

// Small dialog with own buttons (resolves the value of the button, or '' when cancelled)
function paCardAsk(o) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'pa-modal fixed inset-0';
    wrap.innerHTML = '<div class="pa-dialog" role="dialog" aria-modal="true"><h3></h3><p class="pa-dialog-text"></p><div class="pa-dialog-btns"></div></div>';
    wrap.querySelector('h3').textContent = o.title || '';
    wrap.querySelector('.pa-dialog-text').textContent = o.text || '';
    if (!o.text) wrap.querySelector('.pa-dialog-text').remove();
    // since 1.192.0: blocks of a sentence and a list (permissions, add-ons) – only plain text
    const blocks = (o.sections || []).concat(o.list ? [{ text: '', list: o.list }] : []);
    const btns = wrap.querySelector('.pa-dialog-btns');
    blocks.forEach(b => {
      if (b.text) { const p = document.createElement('p'); p.className = 'pa-dialog-text'; p.textContent = b.text; btns.parentNode.insertBefore(p, btns); }
      if (Array.isArray(b.list) && b.list.length) {
        const ul = document.createElement('ul');
        ul.className = 'pa-dialog-list';
        b.list.forEach(t => { const li = document.createElement('li'); li.textContent = String(t); ul.appendChild(li); });
        btns.parentNode.insertBefore(ul, btns);
      }
    });
    const done = (v) => { wrap.remove(); resolve(v); };
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'pa-btn';
    cancel.textContent = tk('common.cancel');
    cancel.addEventListener('click', () => done(''));
    btns.appendChild(cancel);
    (o.buttons || []).forEach(x => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pa-btn' + (x.primary ? ' primary' : '') + (x.danger ? ' danger' : '');
      b.textContent = x.label;
      b.dataset.v = x.v;
      b.addEventListener('click', () => done(x.v));
      btns.appendChild(b);
    });
    wrap.addEventListener('click', (ev) => { if (ev.target === wrap) done(''); });
    document.body.appendChild(wrap);
    const first = btns.querySelector('.primary') || btns.lastChild;
    if (first) setTimeout(() => first.focus(), 30);
  });
}

/* ---------- private add-on from a ZIP (since 1.192.0) ----------
   The browser unpacks the ZIP (central directory + DecompressionStream "deflate-raw", no library): addon.json at the top or in
   one folder, plus the files under pb_hooks/ and pb_public/. Only these paths and text files go to the server. */
async function paZipRead(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error('size');
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('zip');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8', { fatal: true });
  const out = [];
  for (let n = 0; n < count && n < 400; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (name.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(name) || usize > 3 * 1024 * 1024) continue;
    if (dv.getUint32(off, true) !== 0x04034b50) throw new Error('zip');
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const raw = buf.subarray(start, start + csize);
    let data;
    if (method === 0) data = raw;
    else if (method === 8) {
      if (typeof DecompressionStream !== 'function') throw new Error('unsupported');
      const ds = new DecompressionStream('deflate-raw');
      data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer());
    } else continue;
    let text;
    try { text = dec.decode(data); } catch (e) { continue; }   // not text: never sent
    out.push({ name: name, text: text });
  }
  return out;
}
async function paCardZip(file) {
  let entries;
  try { entries = await paZipRead(file); } catch (e) {
    paCardToast(tk(e && e.message === 'unsupported' ? 'addon.zip.unsupported' : e && e.message === 'size' ? 'addon.err.size' : 'addon.zip.bad'), true);
    return;
  }
  // addon.json at the top or in exactly one folder ("garten/addon.json", "addons/garten/addon.json")
  const manEntry = entries.filter(x => /(^|\/)addon\.json$/.test(x.name)).sort((a, b) => a.name.length - b.name.length)[0];
  let man = null;
  try { man = manEntry ? JSON.parse(manEntry.text) : null; } catch (e) { man = null; }
  if (!man || !/^[a-z][a-z0-9]{1,23}$/.test(String(man.id || ''))) { paCardToast(tk('addon.zip.bad'), true); return; }
  const root = manEntry.name.slice(0, manEntry.name.length - 'addon.json'.length);
  const files = entries.filter(x => x.name.indexOf(root) === 0).map(x => ({ path: x.name.slice(root.length), text: x.text }))
    .filter(x => /^pb_hooks\/[a-z0-9][a-z0-9._-]*\.js$/.test(x.path) || /^pb_public\/(js|css|i18n|img)\/[a-z0-9][a-z0-9._-]*\.(js|css|json|svg)$/.test(x.path));
  if (!files.length) { paCardToast(tk('addon.zip.bad'), true); return; }
  // since 1.192.1: the server compares the ZIP with what is installed first (new / update / repair / older version)
  let plan = null;
  try { plan = await paCardPost('private-check', { manifest: man, files: files }); } catch (e) { paCardToast(paCardErr(e), true); return; }
  const name = paCardName({ id: man.id, name: man.name, author: plan.author });
  const perms = (plan.permissions || []).map(paPermLabel);
  const c = plan.changes || {};
  const vars = { name: name, version: plan.version || '', from: plan.installed || '', to: plan.version || '' };
  if (plan.kind === 'repair' && !c.changed && !c.new && !c.removed) { paCardToast(tk('addon.zip.nothing', vars)); return; }
  const kind = { new: ['addon.zip.title', 'addon.zip.confirm'], update: ['addon.zip.updateTitle', 'addon.zip.update'],
    repair: ['addon.zip.repairTitle', 'addon.zip.repair'], older: ['addon.zip.olderTitle', 'addon.zip.older'] }[plan.kind] || ['addon.zip.title', 'addon.zip.confirm'];
  const lines = [];
  if (plan.kind === 'new') lines.push({ text: tk('addon.zip.text', { n: files.length }) });
  else {
    lines.push({ text: tk('addon.zip.counts', { changed: c.changed || 0, added: c.new || 0, removed: c.removed || 0, same: c.same || 0 }) });
    lines.push({ text: tk('addon.zip.dataKept') });
    if (plan.kind === 'older') lines.push({ text: tk('addon.zip.olderWarn') });
    if (plan.kind !== 'repair') lines.push({ text: tk('addon.zip.backupNote', { version: plan.installed }) });
    lines.push({ text: tk(plan.github ? 'addon.zip.github' : 'addon.zip.private') });
  }
  // since 2.6.0: who made it, who it is made for, an installed add-on of somebody else with the same ID
  if (plan.otherAuthor) lines.unshift({ text: tk('addon.zip.otherAuthor', { author: plan.otherAuthor }) });
  const limits = paCardLimits(plan);
  if (limits) lines.push({ text: limits });
  if (limits && !paAnywhere && !paFits(plan)) lines.push({ text: tk('addon.hiddenHere', { place: tk('addon.card.title') }) });
  if (perms.length) lines.push({ text: tk('addon.permsText'), list: perms });
  if (plan.author) lines.push({ text: tk('addon.zip.community', { author: plan.author.name }) });
  const ok = await paCardAsk({
    title: tk(kind[0], vars), sections: lines,
    buttons: [{ v: 'up', label: tk(kind[1]), primary: plan.kind !== 'older' && !plan.otherAuthor, danger: plan.kind === 'older' || !!plan.otherAuthor }],
  });
  if (ok !== 'up') return;
  paCardBusy = man.id; paCardRender();
  paLoadOpen(name, plan.kind !== 'new');
  const d = await paCardPostDeps('private', { manifest: man, files: files, replaceAuthor: !!plan.otherAuthor }, { id: man.id, name: man.name, author: plan.author }, true);
  paCardBusy = '';
  if (d && d.ok && !d.restart) paCardToast(tk(plan.kind === 'repair' ? 'addon.zip.repaired' : 'addon.zip.done', vars));
  await paCardAfter(d);
}
// Back to the version before the last update (since 1.192.1) – the replaced version stays as the backup
async function paCardUndo(id) {
  const x = paCardItem(id);
  if (!x || !x.previous) return;
  const vars = { name: paCardName(x), version: x.previous.version, current: x.version || '' };
  const ok = await paCardAsk({ title: tk('addon.undo.title', vars), text: tk('addon.undo.text', vars),
    buttons: [{ v: 'go', label: tk('addon.undo.confirm'), primary: true }] });
  if (ok !== 'go') return;
  paCardBusy = id; paCardRender();
  paLoadOpen(paCardName(x), true);
  let d = null;
  try { d = await paCardPost('revert', { id: id }); } catch (e) { paLoadClose(); paCardToast(paCardErr(e), true); }
  paCardBusy = '';
  if (d && d.ok && !d.restart) paCardToast(tk('addon.undo.done', vars));
  await paCardAfter(d);
}

// PocketBase restarts for new hooks: wait until it answers again, then load the page anew (once)
let paRestartWaiting = false;
async function paCardWaitRestart() {
  if (paRestartWaiting) return;
  paRestartWaiting = true;
  const t0 = Date.now();
  let wentAway = false;
  await new Promise(r => setTimeout(r, 4000));
  for (;;) {
    let ok = false;
    try { ok = (await fetch('/api/health', { cache: 'no-store' })).ok; } catch (e) { ok = false; }
    if (!ok) wentAway = true;
    if (ok && (wentAway || Date.now() - t0 > 45000)) break;
    if (Date.now() - t0 > 180000) break;
    paLoadSlow();
    await new Promise(r => setTimeout(r, 2000));
  }
  paLoadStep(3);
  const spin = document.getElementById('paLoadSpin');
  if (spin) spin.className = 'sm-spin ok';
  await new Promise(r => setTimeout(r, 600));
  location.reload();
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('extensioncard');
