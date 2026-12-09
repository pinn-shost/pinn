/* pinn. – Card "Settings → Add-ons" (js/erweiterungskarte.js, since 1.171.0)
   Classic script, shares the global scope with the other files in js/. Admins only; the switches apply to the whole installation
   (all families on the server). Data comes from GET /api/pinn/erweiterungen (pb_hooks/erweiterungen.pb.js):
   every add-on of the catalogue on GitHub (addons/katalog.json) and every add-on on this server (private ones like Business too).
   - switched off = greyed out; the switch downloads and switches on, or hides (files and data stay)
   - switched on: "keep up to date automatically" and, if there is a newer version, "Update now"
   - switching off asks "Keep or delete the data?" (keep is the default); deleting needs a second confirmation and makes a backup
   - greyed out with data left: hint with the amount and the button "Delete data"; backups can be restored here
   After new hooks PocketBase restarts by itself: the card waits until pinn. answers again and reloads the page.
   Since 1.189.0 switching on and "Update now" show a window with a wheel and the steps (like the update of pinn.): pinn. is
   not reachable for a moment while it restarts – the window says so and stays until the page loads anew. */

let paCard = null;          // last answer of the server
let paCardBusy = '';        // id of the add-on being changed
let paCardOpened = false;

function paCardEl() { return document.getElementById('paCardBody'); }
function paCardName(x) { return paPick(x.name) || x.id; }
function paCardErr(d) {
  const code = String((d && d.code) || '');
  const known = ['github', 'fehlt', 'pruefsumme', 'core', 'pfad', 'rechte', 'an'];
  if (known.indexOf(code) >= 0) return tk('addon.err.' + code);
  return tk('addon.err.generic', { msg: String((d && d.error) || '?') });
}
function paCardToast(text, isError) { try { finShowToast(text, !!isError); } catch (e) { alert(text); } }
function paCardDate(iso) {
  try { return new Date(iso).toLocaleString(sysLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(iso || ''); }
}

// Shows or hides the card (renderSettings) and loads it once it is opened
function paRenderCard() {
  const det = document.getElementById('settingsAddonsAccordion');
  if (!det) return;
  let admin = false;
  try { admin = isCurrentUserAdmin() && settingsFullAccess(); } catch (e) { admin = false; }
  det.classList.toggle('hidden', !admin);
  if (!admin) return;
  if (!det.dataset.paWired) {
    det.dataset.paWired = '1';
    det.addEventListener('toggle', () => { if (det.open) paCardLoad(false); });
    det.addEventListener('click', paCardClick);
    det.addEventListener('change', paCardChange);
  }
  if (det.open) paCardLoad(false);
  try { paRenderSettingsCards(); } catch (e) { /* add-ons not ready */ }
}
async function paCardLoad(check) {
  const el = paCardEl();
  if (!el) return;
  if (!paCard) el.innerHTML = '<p class="text-xs text-ink/50">' + escapeHtml(tk('addon.loading')) + '</p>';
  try {
    const res = await apiFetch('/api/pinn/erweiterungen' + (check ? '?pruefen=1' : ''), { cache: 'no-store' });
    const d = await res.json();
    if (!res.ok) throw d;
    paCard = d;
  } catch (e) {
    el.innerHTML = '<p class="text-xs text-red-600">' + escapeHtml(paCardErr(e)) + '</p>';
    return;
  }
  paCardOpened = true;
  paCardRender();
  if (paCard.neustart) paCardWaitRestart();
}
function paCardRow(x) {
  const on = x.installiert && x.an;
  const busy = paCardBusy === x.id;
  const dis = !paCard.darf || busy || (!x.installiert && x.zuAlt) ? ' disabled' : '';
  const meta = [];
  if (x.version) meta.push(tk('addon.version', { v: x.version }));
  else if (x.katalog) meta.push(tk('addon.notInstalled') + ' · ' + tk('addon.version', { v: x.katalog }));
  if (x.privat) meta.push(tk('addon.private'));
  let html = '<div class="pa-row' + (on ? '' : ' is-off') + '" data-pa-id="' + escapeHtml(x.id) + '">'
    + '<div class="pa-row-top"><span class="pa-ico">' + escapeHtml(x.icon || '🧩') + '</span>'
    + '<span class="pa-txt"><span class="pa-name">' + escapeHtml(paCardName(x)) + '</span><span class="pa-meta">' + escapeHtml(meta.join(' · ')) + '</span>'
    + (paPick(x.text) ? '<span class="pa-desc">' + escapeHtml(paPick(x.text)) + '</span>' : '') + '</span>'
    + '<label class="ov-set-switch"><input type="checkbox" data-pa-switch="' + escapeHtml(x.id) + '" aria-label="' + escapeHtml(paCardName(x)) + '"' + (on ? ' checked' : '') + dis + ' /><span class="ov-track"></span><span class="ov-knob"></span></label></div>';
  if (busy) html += '<p class="pa-note">' + escapeHtml(tk(x.installiert ? 'addon.updating' : 'addon.installing')) + '</p>';
  if (x.zuAlt) html += '<p class="pa-note pa-warn">' + escapeHtml(tk('addon.coreTooOld', { v: x.minCore })) + '</p>';
  if (x.alt) html += '<p class="pa-note pa-warn">' + escapeHtml(tk(x.privat ? 'addon.oldLocal' : 'addon.old')) + '</p>';
  if (on && !x.privat) {
    html += '<label class="pa-check"><input type="checkbox" data-pa-auto="' + escapeHtml(x.id) + '"' + (x.auto ? ' checked' : '') + (paCard.darf ? '' : ' disabled') + '><span>' + escapeHtml(tk('addon.auto')) + '</span></label>';
    if (x.neu) html += '<button type="button" class="pa-btn primary" data-pa-act="update" data-id="' + escapeHtml(x.id) + '"' + (paCard.darf && !busy ? '' : ' disabled') + '>' + escapeHtml(tk('addon.updateNow', { v: x.neu })) + '</button>';
  }
  if (!on && x.daten && x.daten.n > 0) {
    html += '<div class="pa-data"><span>' + escapeHtml(tk('addon.data', { n: x.daten.n })) + '</span>'
      + (paCard.darf ? '<button type="button" class="pa-btn danger" data-pa-act="delete" data-id="' + escapeHtml(x.id) + '">' + escapeHtml(tk('addon.deleteData')) + '</button>' : '') + '</div>';
  }
  if (paCard.darf && (x.sicherungen || []).length) {
    html += '<details class="pa-backups"><summary>' + escapeHtml(tk('addon.restore')) + '</summary>' + x.sicherungen.map(b => '<button type="button" class="pa-link" data-pa-act="restore" data-id="' + escapeHtml(x.id) + '" data-file="' + escapeHtml(b.datei) + '">'
      + escapeHtml(paCardDate(b.zeit) + ' · ' + tk('addon.entries', { n: b.n })) + '</button>').join('') + '</details>';
  }
  return html + '</div>';
}
function paCardRender() {
  const el = paCardEl();
  if (!el || !paCard) return;
  let html = '<p class="text-xs text-ink/55 leading-relaxed mb-3">' + escapeHtml(tk('addon.intro')) + '</p>';
  if (!paCard.darf) html += '<p class="pa-note pa-warn mb-3">' + escapeHtml(tk('addon.noRights')) + '</p>';
  if (paCard.katalog && paCard.katalog.fehler) html += '<p class="pa-note pa-warn mb-3">' + escapeHtml(tk('addon.catalogError')) + '</p>';
  if (paCard.neustart) html += '<p class="pa-note mb-3" id="paRestartNote">' + escapeHtml(tk('addon.restart')) + '</p>';
  const list = (paCard.liste || []).slice().sort((a, b) => (b.installiert && b.an) - (a.installiert && a.an) || paCardName(a).localeCompare(paCardName(b)));
  html += list.length ? '<div class="pa-list">' + list.map(paCardRow).join('') + '</div>' : '<p class="text-xs text-ink/50">' + escapeHtml(tk('addon.none')) + '</p>';
  html += '<div class="flex justify-end mt-3"><button type="button" class="pa-link" data-pa-act="check">↻ ' + escapeHtml(tk('addon.check')) + '</button></div>';
  el.innerHTML = html;
}
function paCardItem(id) { return paCard && (paCard.liste || []).find(x => x.id === id) || null; }

async function paCardPost(path, body) {
  const res = await apiFetch('/api/pinn/erweiterungen/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let d = {};
  try { d = await res.json(); } catch (e) { d = {}; }
  if (!res.ok) throw d;
  return d;
}
// After a change: the server list, the add-ons of this page and - with new hooks - the restart
async function paCardAfter(d) {
  if (d && d.neustart) { paCard.neustart = true; paCardRender(); paLoadStep(2); paCardWaitRestart(); return; }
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
  if (!on && x.daten && x.daten.n > 0) {
    const choice = await paCardAsk({
      title: tk('addon.offTitle', { name: paCardName(x) }), text: tk('addon.offText', { count: tk('addon.entries', { n: x.daten.n }) }),
      buttons: [{ v: 'keep', label: tk('addon.keep'), primary: true }, { v: 'delete', label: tk('addon.delete'), danger: true }],
    });
    if (!choice) { if (input) input.checked = true; return; }
    paCardBusy = id; paCardRender();
    try {
      await paCardPost('schalten', { id: id, an: false });
      if (choice === 'delete') { paCardBusy = ''; await paCardLoad(false); await paCardDelete(id); return; }
    } catch (e) { paCardToast(paCardErr(e), true); }
    paCardBusy = '';
    await paCardAfter(null);
    return;
  }
  paCardBusy = id; paCardRender();
  if (on) paLoadOpen(paCardName(x), false);
  let d = null;
  try { d = await paCardPost('schalten', { id: id, an: !!on }); } catch (e) { paLoadClose(); paCardToast(paCardErr(e), true); }
  paCardBusy = '';
  await paCardAfter(d);
}
async function paCardDelete(id) {
  const x = paCardItem(id);
  if (!x) return;
  const ok = await paCardAsk({
    title: tk('addon.delTitle', { name: paCardName(x) }), text: tk('addon.delText', { count: tk('addon.entries', { n: (x.daten && x.daten.n) || 0 }) }),
    buttons: [{ v: 'yes', label: tk('addon.delConfirm'), danger: true }],
  });
  if (ok !== 'yes') return;
  paCardBusy = id; paCardRender();
  try { await paCardPost('daten-loeschen', { id: id, bestaetigt: id }); paCardToast(tk('addon.deleted')); } catch (e) { paCardToast(paCardErr(e), true); }
  paCardBusy = '';
  await paCardAfter(null);
}
async function paCardRestore(id, file) {
  const x = paCardItem(id);
  const b = x && (x.sicherungen || []).find(s => s.datei === file);
  if (!b || !confirm(tk('addon.restoreConfirm', { date: paCardDate(b.zeit), count: tk('addon.entries', { n: b.n }) }))) return;
  paCardBusy = id; paCardRender();
  try { const d = await paCardPost('wiederherstellen', { id: id, datei: file }); paCardToast(tk('addon.restored', { n: d.wiederhergestellt || 0 })); } catch (e) { paCardToast(paCardErr(e), true); }
  paCardBusy = '';
  await paCardAfter(null);
}
async function paCardUpdate(id) {
  const x = paCardItem(id);
  paCardBusy = id; paCardRender();
  paLoadOpen(x ? paCardName(x) : id, true);
  let d = null;
  try { d = await paCardPost('aktualisieren', { id: id }); } catch (e) { paLoadClose(); paCardToast(paCardErr(e), true); }
  paCardBusy = '';
  await paCardAfter(d);
}
function paCardClick(e) {
  const b = e.target.closest('[data-pa-act]');
  if (!b || b.disabled) return;
  const act = b.dataset.paAct, id = b.dataset.id || '';
  if (act === 'check') paCardLoad(true);
  else if (act === 'update') paCardUpdate(id);
  else if (act === 'delete') paCardDelete(id);
  else if (act === 'restore') paCardRestore(id, b.dataset.file || '');
}
async function paCardChange(e) {
  const t = e.target;
  if (t.dataset.paSwitch) { paCardSwitch(t.dataset.paSwitch, t.checked, t); return; }
  if (t.dataset.paAuto) {
    try { await paCardPost('auto', { id: t.dataset.paAuto, an: t.checked }); } catch (err) { t.checked = !t.checked; paCardToast(paCardErr(err), true); }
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
    const btns = wrap.querySelector('.pa-dialog-btns');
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
(window.PINN_PARTS = window.PINN_PARTS || []).push('erweiterungskarte');
