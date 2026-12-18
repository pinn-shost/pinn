/* pinn. – Error log (js/errorlog.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: error log for admins (Settings → System and the main admin screen: summary with red badge,
   list with filters, details, copy, delete), the „Auf Update prüfen“ button and the settings accordion
   that keeps only one section open. */

/* ==========================================================
   Error log (admins) – pb_hooks/errorlog.pb.js
   ----------------------------------------------------------
   Errors of the server hooks (calendar sync, push, waste calendar, sign-in) shown in the app instead of
   the Docker log. Settings → System → „Fehlerprotokoll“, or for the main admin „🧾 Fehlerprotokoll“.
   New open errors since the last visit show a red number on the button (remembered on the device).
   ========================================================== */
// label is read through a getter, so it always comes in the language of the app (text keys errorLog.area.*)
const ERRLOG_AREAS = [
  { id: 'sync', key: 'errorLog.area.sync', ico: '🔄' },
  { id: 'push', key: 'errorLog.area.push', ico: '🔔' },
  { id: 'waste', key: 'errorLog.area.waste', ico: '🗑️' },
  { id: 'sign_in', key: 'errorLog.area.signIn', ico: '🔒' },
  { id: 'security', key: 'errorLog.area.security', ico: '🚨' }, // since 1.152.0: security warnings (pinn-alarm.js)
  { id: 'system', key: 'errorLog.area.system', ico: '⚙️' },
  { id: 'addons', key: 'errorLog.area.addons', ico: '🧩' }, // since 1.192.0: errors inside add-ons (js/extensionapi.js paReport)
].map(b => Object.defineProperty(b, 'label', { get() { return tk(this.key); }, enumerable: true }));
// English area values since 2.0.0; links and add-ons may still name the former ones
const ERRLOG_FORMER_AREAS = { muell: 'waste', anmeldung: 'sign_in', sicherheit: 'security' };
const LS_ERRLOG_SEEN = 'pinn.errorLogSeen';
let errLogData = null;
// A whole entry, or the part after "<prefix>: ", may be a message of the server (js/servermessages.js)
function errLogServerText(t) {
  if (!t || typeof serverMessageText !== 'function') return t;
  const whole = serverMessageText(t);
  if (whole !== t) return whole;
  const i = t.indexOf(': ');
  if (i < 0) return t;
  const rest = serverMessageText(t.slice(i + 2));
  return rest !== t.slice(i + 2) ? t.slice(0, i + 2) + rest : t;
}
let errLogFilter = '';
let errLogOpenId = '';
function errLogCanUse() {
  return (isCurrentUserAdmin() || isCurrentUserMainAdmin()) && !isCurrentUserGuest();
}
function errLogSeen() {
  try { return localStorage.getItem(LS_ERRLOG_SEEN) || ''; } catch (e) { return ''; }
}
function errLogArea(id) {
  return ERRLOG_AREAS.find(b => b.id === id) || { id: id, label: id || tk('errorLog.area.system'), ico: '⚙️' };
}
// Summary under Settings → System and the red number on the buttons
async function errLogRefreshSummary() {
  const sub = document.getElementById('errLogSub');
  const show = errLogCanUse() && !(typeof childLockActive === 'function' && childLockActive());
  if (sub) sub.classList.toggle('hidden', !show);
  const netSub = document.getElementById('netCheckSub');
  if (netSub) netSub.classList.toggle('hidden', !show);
  if (!show || !navigator.onLine) return;
  let k = null;
  try {
    const res = await apiFetch('/api/pinn/errorlog/short', { cache: 'no-store' });
    if (res.ok) k = await res.json();
  } catch (e) { k = null; }
  if (!k || !k.allowed) { if (sub) sub.classList.add('hidden'); return; }
  const parts = [];
  parts.push(k.open > 0 ? tk('errorLog.openErrors', { n: k.open }) : tk('errorLog.noOpenErrors'));
  if (k.warnings > 0) parts.push(tk('errorLog.warnings', { n: k.warnings }));
  if (k.latest) parts.push(tk('errorLog.lastAt', { when: devFmtWhen(k.latest) }));
  const sum = document.getElementById('errLogSummary');
  if (sum) sum.textContent = parts.join(' · ');
  const fresh = k.open > 0 && k.latest && k.latest > errLogSeen();
  ['errLogBadge', 'mainAdminErrLogBadge'].forEach(id => {
    const b = document.getElementById(id);
    if (!b) return;
    b.textContent = String(k.open > 9 ? '9+' : k.open);
    b.classList.toggle('hidden', !fresh);
  });
}
async function openErrLog() {
  pinnModalToTop('errLogModal').classList.remove('hidden');
  errLogOpenId = '';
  await errLogLoad();
}
// From a security push: /?protokoll=security (until 2.0.0 "sicherheit") opens the error log with that area (since 1.152.0)
function errLogOpenFromUrl() {
  let v = '';
  try { v = new URLSearchParams(location.search).get('log') || ''; } catch (e) { v = ''; }
  if (!v) return false;
  try {
    const q = new URLSearchParams(location.search);
    PINN_VOCAB.dropParam(q, 'log');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash);
  } catch (e) { /* ignore */ }
  if (!errLogCanUse()) return true;
  if (ERRLOG_FORMER_AREAS[v]) v = ERRLOG_FORMER_AREAS[v];
  if (ERRLOG_AREAS.some(b => b.id === v)) errLogFilter = v;
  openErrLog();
  return true;
}
function closeErrLog() {
  document.getElementById('errLogModal').classList.add('hidden');
  errLogRefreshSummary();
}
async function errLogLoad() {
  const list = document.getElementById('errLogList');
  document.getElementById('errLogStatus').textContent = '';
  if (!navigator.onLine) { list.innerHTML = `<p class="sm-empty">${escapeHtml(tk('common.noConnection'))}</p>`; return; }
  if (!errLogData) list.innerHTML = `<p class="sm-empty">${escapeHtml(tk('common.loading'))}</p>`;
  try {
    const res = await apiFetch('/api/pinn/errorlog?limit=300&language=' + encodeURIComponent((window.PINN_I18N && PINN_I18N.language && PINN_I18N.language.code) || 'en'), { cache: 'no-store' });
    if (res.status === 404) throw new Error(tk('errorLog.serverMissing'));
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || tk('errorLog.loadFailed'));
    // messages of the server inside an entry (since 2.0.0 in English) – translated into the app language
    (body.entries || []).forEach(x => { x.message = errLogServerText(x.message); x.details = errLogServerText(x.details); });
    errLogData = body;
  } catch (e) {
    list.innerHTML = `<p class="text-xs text-red-500">${escapeHtml(e.message)}</p>`;
    document.getElementById('errLogFilter').innerHTML = '';
    return;
  }
  const items = errLogData.entries || [];
  if (items.length) { try { localStorage.setItem(LS_ERRLOG_SEEN, items[0].lastSeen || ''); } catch (e) { /* ignore */ } }
  errLogRender();
}
function errLogRender() {
  const items = (errLogData && errLogData.entries) || [];
  const counts = {};
  items.forEach(x => { counts[x.area] = (counts[x.area] || 0) + 1; });
  if (errLogFilter && !counts[errLogFilter]) errLogFilter = '';
  const chips = [{ id: '', label: tk('errorLog.all'), n: items.length }].concat(
    ERRLOG_AREAS.filter(b => counts[b.id]).map(b => ({ id: b.id, label: b.ico + ' ' + b.label, n: counts[b.id] })));
  const filterEl = document.getElementById('errLogFilter');
  filterEl.innerHTML = items.length ? chips.map(c =>
    `<button type="button" class="el-chip${c.id === errLogFilter ? ' on' : ''}" data-f="${c.id}">${escapeHtml(c.label)}<small data-no-i18n>${c.n}</small></button>`).join('') : '';
  filterEl.querySelectorAll('.el-chip').forEach(b => b.addEventListener('click', () => { errLogFilter = b.dataset.f; errLogRender(); }));

  const list = document.getElementById('errLogList');
  const shown = errLogFilter ? items.filter(x => x.area === errLogFilter) : items;
  if (!shown.length) {
    list.innerHTML = `<p class="sm-empty">${escapeHtml(tk('errorLog.empty'))}</p>`;
  } else {
    const mainAdmin = !!errLogData.mainAdmin;
    list.innerHTML = shown.map(x => {
      const b = errLogArea(x.area);
      const ico = x.level === 'error' ? '⛔' : (x.level === 'warning' ? '⚠️' : 'ℹ️');
      const sub = [b.label];
      if (mainAdmin) sub.push(x.family ? (x.familyName || tk('errorLog.deletedFamily')) : tk('errorLog.server'));
      sub.push(devFmtWhen(x.lastSeen));
      if (x.count > 1) sub.push(tk('errorLog.repeatedSince', { n: x.count, when: devFmtWhen(x.first) }));
      const open = x.id === errLogOpenId;
      return `<div class="sm-row el-row${x.fixed ? ' done' : ''}" data-id="${escapeHtml(x.id)}">
        <div class="sm-row-ico el-ico-${escapeHtml(x.level)}">${ico}</div>
        <div class="sm-row-main">
          <span class="sm-row-title" data-no-i18n>${escapeHtml(x.message)}</span>
          <span class="sm-row-sub">${escapeHtml(sub.join(' · '))}${x.fixed ? ` · <span class="el-ok">${escapeHtml(tk('errorLog.okAgain'))}</span>` : ''}</span>
          ${open ? `${x.details ? `<pre class="el-details" data-no-i18n>${escapeHtml(x.details)}</pre>` : ''}
          <div class="flex flex-wrap gap-2 mt-2"><button type="button" class="sm-btn sm-small el-copy" data-id="${escapeHtml(x.id)}">${escapeHtml(tk('common.copy'))}</button><button type="button" class="sm-btn sm-small el-del" data-id="${escapeHtml(x.id)}">${escapeHtml(tk('common.delete'))}</button></div>` : ''}
        </div>
      </div>`;
    }).join('');
  }
  list.querySelectorAll('.el-row').forEach(r => r.addEventListener('click', (ev) => {
    if (ev.target.closest('button')) return;
    errLogOpenId = errLogOpenId === r.dataset.id ? '' : r.dataset.id;
    errLogRender();
  }));
  list.querySelectorAll('.el-del').forEach(btn => btn.addEventListener('click', async () => {
    try {
      await postJson('/api/pinn/errorlog/clear', { id: btn.dataset.id });
      errLogOpenId = '';
      await errLogLoad();
    } catch (e) { document.getElementById('errLogStatus').textContent = e.message; }
  }));
  list.querySelectorAll('.el-copy').forEach(btn => btn.addEventListener('click', async () => {
    const x = items.find(i => i.id === btn.dataset.id);
    if (!x) return;
    const text = '[' + x.area + '/' + x.level + '] ' + x.lastSeen + (x.count > 1 ? ' (' + x.count + '×)' : '') + '\n' + x.message + (x.details ? '\n' + x.details : '');
    try { await navigator.clipboard.writeText(text); document.getElementById('errLogStatus').textContent = tk('common.copied'); }
    catch (e) { document.getElementById('errLogStatus').textContent = tk('errorLog.copyFailed'); }
  }));
  document.getElementById('errLogClearDone').disabled = !items.some(x => x.fixed || x.level !== 'error');
  document.getElementById('errLogClearAll').disabled = !items.length;
}
async function errLogClear(kind) {
  const q = tk(kind === 'all' ? 'errorLog.clearAllConfirm' : 'errorLog.clearDoneConfirm');
  if (!confirm(q)) return;
  try {
    const r = await postJson('/api/pinn/errorlog/clear', { kind: kind });
    errLogOpenId = '';
    await errLogLoad();
    document.getElementById('errLogStatus').textContent = tk('errorLog.deleted', { n: r.deleted || 0 });
  } catch (e) {
    document.getElementById('errLogStatus').textContent = e.message;
  }
}
document.getElementById('openErrLogBtn').addEventListener('click', () => openErrLog());
document.getElementById('errLogClose').addEventListener('click', closeErrLog);
document.getElementById('errLogModal').addEventListener('click', (e) => { if (e.target.id === 'errLogModal') closeErrLog(); });
document.getElementById('errLogReload').addEventListener('click', () => errLogLoad());
document.getElementById('errLogClearDone').addEventListener('click', () => errLogClear('fixed'));
document.getElementById('errLogClearAll').addEventListener('click', () => errLogClear('all'));
(function () {
  const acc = document.getElementById('settingsSystemAccordion');
  if (acc) acc.addEventListener('toggle', () => { if (acc.open) { sysRefreshSummary(); errLogRefreshSummary(); exportRefreshSub(); } });
})();

// „Auf Update prüfen“ (check for update): admins see the new version on GitHub with an install button,
// everyone else checks as before whether the server already has a newer app file.
document.getElementById('checkUpdateBtn').addEventListener('click', async () => {
  const statusEl = document.getElementById('versionCheckStatus');
  statusEl.textContent = tk('settings.system.checking');
  const hasUpdate = await checkForAppUpdate(false);
  if (hasUpdate) {
    statusEl.textContent = tk('settings.system.newVersionFound');
    hardReload();
    return;
  }
  if (sysCanUse() && navigator.onLine) {
    statusEl.textContent = '';
    openSysMaint({ check: true });
    return;
  }
  statusEl.textContent = tk('settings.system.upToDate', { version: APP_VERSION });
  setTimeout(() => { statusEl.textContent = ''; }, 4000);
});


// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('errorlog');

/* ---------- Access from outside (since 1.165.1) ----------
   Settings → Admin → System: shows how pinn. sees this device (home network or internet). Behind an own reverse proxy
   that does not pass on the real visitor, everybody looks like the home network - then the PocketBase administration
   and the start password are not kept away from the internet. Server: GET /api/pinn/network/check (pb_hooks/network.pb.js). */
async function netCheckRun() {
  const box = document.getElementById('netCheckResult');
  const btn = document.getElementById('netCheckBtn');
  if (!box) return;
  box.classList.remove('hidden');
  box.className = 'mt-2 text-xs leading-snug text-ink/50';
  box.textContent = tk('common.loading');
  if (btn) btn.disabled = true;
  let r = null;
  try {
    const res = await apiFetch('/api/pinn/network/check', { cache: 'no-store' });
    if (res.ok) r = await res.json();
  } catch (e) { r = null; }
  if (btn) btn.disabled = false;
  if (!r) { box.textContent = tk('sys.access.error'); return; }
  const where = r.internal ? tk('sys.access.home') : tk('sys.access.internet');
  const proxy = r.proxy && r.proxy.isSet ? r.proxy.value : tk('sys.access.proxyDefault');
  box.className = 'net-check mt-2 text-xs leading-snug ' + (r.internal ? 'is-home' : 'is-net');
  box.innerHTML = `<p class="font-medium text-ink/80 mb-1">${escapeHtml(tk('sys.access.result', { ip: r.address || '?', where }))}</p>`
    + `<p class="mb-1">${escapeHtml(tk('sys.access.proxy', { value: proxy }))}</p>`
    + (r.internal ? `<p>${escapeHtml(tk('sys.access.warn'))}</p>` : `<p>${escapeHtml(tk('sys.access.ok'))}</p>`);
}
(function () {
  const btn = document.getElementById('netCheckBtn');
  if (btn) btn.addEventListener('click', netCheckRun);
})();
