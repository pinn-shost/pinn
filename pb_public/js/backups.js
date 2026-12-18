/* pinn. – Backups & updates (js/backups.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: Settings → System → backups & updates (also on the main admin screen): summary, update check
   and install, backups (list, back up now, restore), progress across the restart of pinn., shared helpers
   pinnModalToTop, sysCanUse, sysLocale (also used by other files at runtime).
   Since 1.66.0 also the developer area for pre-releases (search, warnings, install with automatic backup).
   Since 1.112.1 all texts come from text keys (maint.*, tk()); messages from the server are shown as they come. */

/* ==========================================================
   Backups & updates at the push of a button (Settings → System, main admin)
   ----------------------------------------------------------
   Server: pb_hooks/system.pb.js + pinn-system.js; the work is done by the container „wartung“
   (pinn-maintenance.sh in the project folder). Viewing backups and „Jetzt sichern“: admins.
   Restore and updates: main admin, or an admin as long as there is only one family.
   During a restore/update pinn. is gone for a moment – progress then comes from
   /api/pinn/system/status (no sign-in needed, only the state of the job).
   ========================================================== */
let sysInfo = null;          // last response of /api/pinn/system
let sysShowAll = false;      // show all backups
let sysRestoreFile = '';     // selected backup
let sysPolling = false;
const SYS_ROWS = 8;
let sysDevInfo = null;       // last pre-release search (developer area), null = not searched yet
let sysDevBusy = false;

// Popups inside the fixed #appRoot always sit below the main admin screen (own
// stacking context) – so attach them directly to <body> when opening.
function pinnModalToTop(id) {
  const el = document.getElementById(id);
  if (el && el.parentElement !== document.body) document.body.appendChild(el);
  return el;
}
function sysCanUse() {
  return isCurrentUserAdmin() || isCurrentUserMainAdmin();
}
function sysLocale() {
  return (window.PINN_I18N && PINN_I18N.language && PINN_I18N.language.locale) || 'de-DE';
}
function sysFmtWhen(sec) {
  if (!sec) return '';
  const d = new Date(sec * 1000);
  try {
    return d.toLocaleDateString(sysLocale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
      + ' · ' + d.toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return d.toLocaleString(); }
}
function sysFmtSize(b) {
  const nf = (v, f) => { try { return new Intl.NumberFormat(sysLocale(), { maximumFractionDigits: f }).format(v); } catch (e) { return v.toFixed(f); } };
  if (b >= 1073741824) return nf(b / 1073741824, 1) + ' GB';
  if (b >= 1048576) return nf(b / 1048576, b >= 104857600 ? 0 : 1) + ' MB';
  return nf(Math.max(1, Math.round(b / 1024)), 0) + ' KB';
}
function sysSleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// Values of the maintenance (kinds, states, steps …) and error codes are English since 2.0.0 (stage F2c); a former value
// (answer of an older server) is understood (js/vocab.js)
function sysValue(v) { return (window.PINN_VOCAB && typeof v === 'string') ? PINN_VOCAB.value('maintenance', v) : v; }
function sysCode(v) { return (window.PINN_VOCAB && typeof v === 'string') ? PINN_VOCAB.value('errorCode', v) : v; }
function sysJob(j) {
  if (!j || typeof j !== 'object') return j;
  return Object.assign({}, j, { kind: sysValue(j.kind), state: sysValue(j.state), step: sysValue(j.step), error: sysCode(j.error) });
}
// Kind of a backup → icon + label (daily backups older than the retention days are weekly backups)
function sysBackupKind(b) {
  const kind = sysValue(b.kind);
  if (kind === 'manual') return { ico: '✋', label: tk('maint.kind.manual') };
  if (kind === 'pre-update') return { ico: '⬆️', label: tk('maint.kind.beforeUpdate') };
  if (kind === 'pre-restore') return { ico: '↩️', label: tk('maint.kind.beforeRestore') };
  const days = (sysInfo && sysInfo.maintenance && sysInfo.maintenance.days) || 7;
  const old = (Date.now() / 1000 - b.time) > (days + 0.5) * 86400;
  return old ? { ico: '📅', label: tk('maint.kind.weekly') } : { ico: '🌙', label: tk('maint.kind.daily') };
}

async function sysFetch(check, prerelease) {
  const q = [];
  if (check) q.push('check=1');
  if (prerelease) q.push('prerelease=1');
  const res = await apiFetch('/api/pinn/system' + (q.length ? '?' + q.join('&') : ''), { cache: 'no-store' });
  if (res.status === 404) { const e = new Error(tk('maint.serverMissing')); e.code = 'alt'; throw e; }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || tk('common.failed'));
  return body;
}

/* ---------- Settings → System: summary ---------- */
async function sysRefreshSummary() {
  const sub = document.getElementById('sysBackupSub');
  const hint = document.getElementById('sysUpdateHint');
  if (!sub) return;
  const show = sysCanUse() && !(typeof childLockActive === 'function' && childLockActive());
  sub.classList.toggle('hidden', !show);
  if (!show) { hint.classList.add('hidden'); return; }
  const sum = document.getElementById('sysBackupSummary');
  if (!navigator.onLine) { sum.textContent = tk('common.noConnection'); return; }
  try {
    sysInfo = await sysFetch(false);
  } catch (e) {
    sum.textContent = e.message;
    hint.classList.add('hidden');
    return;
  }
  sum.textContent = sysSummaryText(sysInfo);
  const u = sysInfo.update || {};
  if (u.newer && u.version) {
    document.getElementById('sysUpdateHintText').textContent = tk('maint.versionAvailable', { version: u.version });
    hint.classList.remove('hidden');
  } else {
    hint.classList.add('hidden');
  }
}
function sysSummaryText(info) {
  const w = info.maintenance || {};
  // Image (Portainer stack): without the "wartung" service only the short note; with it the backups as usual
  if (w.image && !(w.configured && w.active)) return tk('maint.imageShort');
  if (!w.configured || !w.active) return tk('maint.notRunningShort');
  const list = info.backups || [];
  if (!list.length) return tk('maint.noBackupYet');
  return tk('maint.lastBackup', { when: sysFmtWhen(list[0].time), n: list.length });
}

/* ---------- Modal ---------- */
function sysModalOpen() {
  return !document.getElementById('sysMaintModal').classList.contains('hidden');
}
async function openSysMaint(opts = {}) {
  const modal = pinnModalToTop('sysMaintModal');
  modal.classList.remove('hidden');
  document.getElementById('sysMaintProgress').classList.add('hidden');
  sysShowView('main');
  document.getElementById('sysMaintVersion').textContent = APP_VERSION;
  document.getElementById('sysUpdState').textContent = tk(opts.check ? 'maint.checking' : 'common.loading');
  document.getElementById('sysBackupList').innerHTML = '';
  document.getElementById('sysBackupInfo').textContent = '';
  sysDevReset();
  await sysLoad(!!opts.check);
}
function closeSysMaint() {
  if (sysPolling) return; // do not close while a job is running
  document.getElementById('sysMaintModal').classList.add('hidden');
  sysRefreshSummary();
}
function sysShowView(v) {
  document.getElementById('sysMaintMain').classList.toggle('hidden', v !== 'main');
  document.getElementById('sysRestorePanel').classList.toggle('hidden', v !== 'restore');
  const sc = document.querySelector('#sysMaintModal .sm-scroll');
  if (sc) sc.scrollTop = 0;
}
function sysNotice(text) {
  const n = document.getElementById('sysMaintNotice');
  n.classList.toggle('hidden', !text);
  document.getElementById('sysMaintNoticeText').textContent = text || '';
}

async function sysLoad(check) {
  if (!navigator.onLine) { sysNotice(tk('common.noConnection')); document.getElementById('sysUpdState').textContent = ''; return; }
  try {
    sysInfo = await sysFetch(check);
  } catch (e) {
    sysNotice(e.message);
    document.getElementById('sysUpdState').textContent = '';
    document.getElementById('sysBackupNowBtn').disabled = true;
    return;
  }
  sysRender();
  // Is a job running right now (e.g. started on another device)? Then show its progress right away.
  const j = sysJob(sysInfo.job);
  if (j && (j.state === 'running' || j.state === 'waiting') && !sysPolling) sysFollow(j.id, j.kind, j.version);
}

function sysRender() {
  const info = sysInfo || {};
  const w = info.maintenance || {};
  document.getElementById('sysMaintVersion').textContent = info.version || APP_VERSION;

  // Notes about the setup or the permissions
  let notice = '';
  if (w.image && !(w.configured && w.active)) notice = tk('maint.imageMode');
  else if (!w.configured || !w.active) notice = tk('maint.notRunning');
  else if (!w.docker) notice = tk('maint.noDocker');
  else if (!info.allowed) notice = tk('maint.noPermission');
  else if (w.image) notice = tk('maint.imageMode');
  sysNotice(notice);
  const canAct = !!(info.allowed && w.active && w.docker);
  // Image (Portainer stack): backups and restore work, updates are done in Portainer
  const canUpdate = canAct && !w.image;

  // Updates
  const u = info.update || {};
  const st = document.getElementById('sysUpdState');
  const rel = document.getElementById('sysUpdRelease');
  const inst = document.getElementById('sysUpdInstallBtn');
  let text = '';
  if (u.newer) text = tk('maint.versionAvailable', { version: u.version });
  else if (u.none) text = tk('maint.noRelease');
  else if (sysCode(u.error) === 'limit') text = tk('maint.rateLimit');
  else if (u.error && !u.tag) text = tk('maint.githubDown');
  else if (u.tag) text = tk('maint.upToDate');
  const parts = [];
  if (text) parts.push(text);
  if (u.checked) parts.push(tk('maint.lastChecked', { when: sysFmtWhen(Math.floor(u.checked / 1000)) }));
  st.textContent = parts.join(' ');
  if (u.newer) {
    rel.classList.remove('hidden');
    document.getElementById('sysUpdRelTitle').textContent = u.title || ('pinn. ' + u.version);
    let date = '';
    try { date = u.date ? new Date(u.date).toLocaleDateString(sysLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : ''; } catch (e) { date = ''; }
    document.getElementById('sysUpdRelDate').textContent = date;
    document.getElementById('sysUpdRelNotes').innerHTML = sysMarkdown(u.notes || '');
    document.getElementById('sysUpdRelLink').href = u.url || ('https://github.com/' + (info.repo || 'pinn-shost/pinn') + '/releases');
  } else {
    rel.classList.add('hidden');
  }
  inst.classList.toggle('hidden', !u.newer);
  inst.disabled = !canUpdate;
  if (u.newer) inst.textContent = tk('maint.installVersion', { version: u.version });

  // Pre-release running on this server? Then say so and point to the bug report
  const vs = info.prereleaseState;
  const pre = document.getElementById('sysPreReleaseActive');
  pre.classList.toggle('hidden', !vs);
  if (vs) {
    document.getElementById('sysPreReleaseActiveText').textContent = tk('maint.preReleaseRunning', { version: vs.version });
    document.getElementById('sysPreReleaseActiveIssue').href = sysIssueUrl(info, vs.version);
  }
  sysRenderDev();
  sysRenderAuto(info, canUpdate);

  // Backups
  document.getElementById('sysBackupNowBtn').disabled = !w.active;
  document.getElementById('sysBackupInfo').textContent = w.active
    ? tk('maint.schedule', { time: w.clock || '03:30', days: w.days || 7, weeks: w.weeks || 4 })
    : '';
  const list = info.backups || [];
  const box = document.getElementById('sysBackupList');
  if (!list.length) {
    box.innerHTML = `<p class="sm-empty">${escapeHtml(tk(w.active ? 'maint.noBackupYet' : 'maint.noBackups'))}</p>`;
  } else {
    const rows = sysShowAll ? list : list.slice(0, SYS_ROWS);
    box.innerHTML = rows.map(b => {
      const k = sysBackupKind(b);
      return `<div class="sm-row">
        <span class="sm-row-ico">${k.ico}</span>
        <span class="sm-row-main"><span class="sm-row-title" data-no-i18n>${escapeHtml(sysFmtWhen(b.time))}</span><span class="sm-row-sub">${escapeHtml(k.label)} · ${escapeHtml(sysFmtSize(b.size))}</span></span>
        ${canAct ? `<button type="button" class="sm-btn sm-small" data-sys-restore="${escapeHtml(b.file)}">${escapeHtml(tk('maint.restore'))}</button>` : ''}
      </div>`;
    }).join('');
  }
  const more = document.getElementById('sysBackupMore');
  more.classList.toggle('hidden', list.length <= SYS_ROWS);
  more.textContent = sysShowAll ? tk('maint.showLess') : tk('maint.showAll', { n: list.length });
}

/* ---------- Automatic updates (since 1.138.0) ----------
   The plan is kept on the server (pb_data/pinn_autoupdate.json) and shown here; the cron job on the server starts the update. */
let sysAutoBusy = false;
function sysAutoDays() {
  // 0 = Sunday … 6 = Saturday, names in the language of the app
  const sel = document.getElementById('sysAutoDay');
  if (sel.options.length) return;
  const fmt = new Intl.DateTimeFormat(sysLocale(), { weekday: 'long' });
  [1, 2, 3, 4, 5, 6, 0].forEach(d => {
    const o = document.createElement('option');
    o.value = String(d);
    o.textContent = fmt.format(new Date(2024, 0, 7 + d)); // 7 Jan 2024 was a Sunday
    sel.appendChild(o);
  });
}
function sysAutoFailText(code) {
  code = sysCode(code);
  if (code === 'github') return tk('maint.githubDown');
  if (code === 'folder' || code === 'maintenance') return tk('maint.notRunningShort');
  if (code === 'docker') return tk('maint.noDocker');
  return tk('common.failed');
}
function sysRenderAuto(info, canAct) {
  const a = Object.assign({}, (info && info.auto) || { on: false, rhythm: 'daily', day: 1, time: '04:30', last: null, next: 0 });
  a.rhythm = sysValue(a.rhythm) === 'weekly' ? 'weekly' : 'daily';
  if (a.day === undefined) a.day = a.tag !== undefined ? a.tag : 1;
  sysAutoDays();
  const on = document.getElementById('sysAutoOn');
  on.checked = !!a.on;
  on.disabled = !canAct;
  document.getElementById('sysAutoBody').classList.toggle('hidden', !a.on);
  const rh = document.getElementById('sysAutoRhythm'), day = document.getElementById('sysAutoDay'), tm = document.getElementById('sysAutoTime');
  rh.value = a.rhythm; day.value = String(a.day); tm.value = a.time;
  day.classList.toggle('hidden', a.rhythm !== 'weekly');
  [rh, day, tm].forEach(el => { el.disabled = !canAct; });
  document.getElementById('sysAutoNext').textContent = a.on && a.next ? tk('maint.auto.next', { when: sysFmtWhen(a.next) }) : '';
  const l = a.last;
  let text = '';
  if (a.on && l) {
    const when = sysFmtWhen(Math.floor((l.time || 0) / 1000));
    const result = sysValue(l.result);
    if (result === 'ok' || result === 'started') text = tk('maint.auto.lastOk', { version: l.version || '', when });
    else if (result === 'none') text = tk('maint.auto.lastNone', { when });
    else if (result === 'error') text = tk('maint.auto.lastFail', { when, message: sysAutoFailText(l.code) });
    else if (result === 'waiting') text = tk('maint.auto.lastBusy', { when });
  }
  document.getElementById('sysAutoLast').textContent = text;
  // Which clock the time belongs to (the region of the admin who saved the plan; Europe/Berlin for older plans)
  const zone = a.zone || 'Europe/Berlin';
  document.getElementById('sysAutoZone').textContent = a.on ? tk('maint.auto.zone', { zone: sysZoneLabel(zone) }) : '';
  sysRenewZone(a, canAct);
}
// Time zone of this device and a table of its UTC offsets for the next three years (since 1.146.0).
// The server has no time zone database, so the app tells it when summer and winter time change in this region:
// [[utc seconds, offset minutes], …] – first row = offset from now on, then one row per change.
function sysDeviceZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
}
function sysZoneTable(zone) {
  if (!zone) return null;
  let fmt;
  try {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  } catch (e) { return null; }
  const offset = (ms) => {
    const p = {};
    fmt.formatToParts(new Date(ms)).forEach(x => { p[x.type] = Number(x.value); });
    const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour === 24 ? 0 : p.hour, p.minute);
    return Math.round((wall - Math.floor(ms / 60000) * 60000) / 60000);
  };
  const DAY = 864e5;
  const start = Date.now() - 2 * DAY, end = start + 3 * 366 * DAY;
  const rows = [[Math.floor(start / 1000), offset(start)]];
  let prevT = start, prev = rows[0][1];
  for (let t = start + DAY; t <= end; t += DAY) {
    const o = offset(t);
    if (o !== prev) {
      // find the minute of the change
      let lo = prevT, hi = t;
      while (hi - lo > 60000) { const mid = Math.floor((lo + hi) / 2 / 60000) * 60000; if (offset(mid) === prev) lo = mid; else hi = mid; }
      rows.push([Math.floor(hi / 1000), o]);
      prev = o;
      if (rows.length >= 60) break;
    }
    prevT = t;
  }
  return { zone, transitions: rows, until: Math.floor(end / 1000) };
}
function sysZoneLabel(zone) { return String(zone || '').replace(/_/g, ' '); }
// The table on the server runs short (or the plan is from before 1.146.0): renew it quietly – only for the same zone
let sysZoneRenewing = false;
async function sysRenewZone(a, canAct) {
  if (sysZoneRenewing || !a || !a.on || !canAct) return;
  const zone = sysDeviceZone();
  if (!zone || (a.zone && a.zone !== zone)) return;
  if (a.zone && (a.until || 0) - Date.now() / 1000 > 400 * 86400) return;
  const table = sysZoneTable(zone);
  if (!table) return;
  sysZoneRenewing = true;
  try {
    const res = await apiFetch('/api/pinn/system/auto', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      // the plan is sent along unchanged, so a server from before 1.146.0 keeps it as it is
      body: JSON.stringify(Object.assign({ zoneOnly: true, on: !!a.on, rhythm: sysValue(a.rhythm), day: a.day !== undefined ? a.day : a.tag, time: a.time }, table)),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.auto && sysInfo) { sysInfo.auto = body.auto; sysRenderAuto(sysInfo, canAct); }
  } catch (e) { /* tried again the next time the settings open */ }
  finally { sysZoneRenewing = false; }
}
async function sysSaveAuto() {
  if (sysAutoBusy) return;
  const time = document.getElementById('sysAutoTime').value;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
  sysAutoBusy = true;
  try {
    // The chosen time is the time of this device's region
    const res = await apiFetch('/api/pinn/system/auto', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({
        on: document.getElementById('sysAutoOn').checked,
        rhythm: document.getElementById('sysAutoRhythm').value,
        day: Number(document.getElementById('sysAutoDay').value),
        time: time,
      }, sysZoneTable(sysDeviceZone()) || {})),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 404) throw new Error(tk('maint.serverMissing'));
    if (!res.ok || body.error) throw new Error(body.error || tk('maint.auto.saveFailed'));
    if (sysInfo) sysInfo.auto = body.auto;
    sysNotice('');
  } catch (e) {
    sysNotice(e.message || tk('maint.auto.saveFailed'));
  } finally {
    sysAutoBusy = false;
    if (sysInfo) sysRenderAuto(sysInfo, !!(sysInfo.allowed && sysInfo.maintenance && sysInfo.maintenance.active && sysInfo.maintenance.docker));
  }
}
['sysAutoOn', 'sysAutoRhythm', 'sysAutoDay', 'sysAutoTime'].forEach(id => document.getElementById(id).addEventListener('change', sysSaveAuto));

/* ---------- Developer area: pre-releases ----------
   Normal updates only ever show finished versions (GitHub releases/latest). Here an admin can search
   explicitly for a pre-release, read the warnings, confirm and install it – the server makes a backup
   before every update, so nothing is lost. */
function sysRepo(info) {
  const r = String(((info || sysInfo || {}).repo) || '');
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r) ? r : 'pinn-shost/pinn';
}
// "New issue" on GitHub, pre-filled with version and device so a report is useful right away
function sysIssueUrl(info, version) {
  const v = version || ((info || sysInfo || {}).version) || APP_VERSION;
  const sch = (info || sysInfo || {}).schema;
  const body = [
    'Version: ' + v,
    ...(sch && sch.version ? ['Schema: ' + sch.version + (sch.ok ? '' : ' (!)')] : []),
    tk('maint.issue.device') + ': ' + navigator.userAgent,
    '',
    tk('maint.issue.what'),
    '',
    tk('maint.issue.expected'),
    '',
    tk('maint.issue.steps'),
    '1. ',
  ].join('\n');
  return 'https://github.com/' + sysRepo(info) + '/issues/new?title=' + encodeURIComponent('[' + v + '] ') + '&body=' + encodeURIComponent(body);
}
function sysDevReset() {
  sysDevInfo = null;
  const box = document.getElementById('sysDevBox');
  if (box) box.open = false;
  const cb = document.getElementById('sysDevConfirm');
  if (cb) cb.checked = false;
  sysRenderDev();
}
function sysRenderDev() {
  const info = sysInfo || {};
  const w = info.maintenance || {};
  // No pre-releases in the image (Portainer stack) – updates are done there
  const canAct = !!(info.allowed && w.active && w.docker && !w.image);
  const v = sysDevInfo;
  const st = document.getElementById('sysDevState');
  const rel = document.getElementById('sysDevRelease');
  const row = document.getElementById('sysDevConfirmRow');
  const inst = document.getElementById('sysDevInstallBtn');
  const cb = document.getElementById('sysDevConfirm');
  document.getElementById('sysDevIssueLink').href = sysIssueUrl(info);
  document.getElementById('sysDevCheckBtn').disabled = sysDevBusy;
  let text = '';
  if (sysDevBusy) text = tk('maint.dev.checking');
  else if (!v) text = '';
  else if (v.newer) text = tk('maint.dev.available', { version: v.version });
  else if (sysCode(v.error) === 'limit') text = tk('maint.rateLimit');
  else if (v.error && !v.tag) text = tk('maint.githubDown');
  else if (v.none || !v.tag) text = tk('maint.dev.none');
  else if (v.superseded) text = tk('maint.dev.released', { version: v.version });
  else text = tk('maint.dev.notNewer', { version: v.version });
  st.textContent = text;
  const show = !!(v && v.newer && !sysDevBusy);
  rel.classList.toggle('hidden', !show);
  row.classList.toggle('hidden', !show);
  inst.classList.toggle('hidden', !show);
  if (show) {
    document.getElementById('sysDevRelTitle').textContent = v.title || ('pinn. ' + v.version);
    let date = '';
    try { date = v.date ? new Date(v.date).toLocaleDateString(sysLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : ''; } catch (e) { date = ''; }
    document.getElementById('sysDevRelDate').textContent = date;
    document.getElementById('sysDevRelNotes').innerHTML = sysMarkdown(v.notes || '');
    document.getElementById('sysDevRelLink').href = v.url || ('https://github.com/' + sysRepo(info) + '/releases');
    inst.textContent = tk('maint.dev.install', { version: v.version });
  } else if (cb) {
    cb.checked = false;
  }
  // installing needs the right to update, a working „wartung“ container and the confirmation
  inst.disabled = !(show && canAct && cb && cb.checked);
}
async function sysDevCheck() {
  if (sysDevBusy) return;
  if (!navigator.onLine) { sysDevInfo = { error: 'network' }; sysRenderDev(); return; }
  sysDevBusy = true;
  sysRenderDev();
  try {
    const info = await sysFetch(false, true);
    sysInfo = info;
    sysDevInfo = info.prerelease || { none: true };
  } catch (e) {
    sysDevInfo = null;
    sysDevBusy = false;
    sysRenderDev();
    document.getElementById('sysDevState').textContent = e.message;
    return;
  }
  sysDevBusy = false;
  sysRender();
}
async function sysStartPreUpdate() {
  const v = sysDevInfo || {};
  if (!v.newer || !document.getElementById('sysDevConfirm').checked) return;
  if (!confirm(tk('maint.dev.installConfirm', { version: v.version }))) return;
  const btn = document.getElementById('sysDevInstallBtn');
  btn.disabled = true;
  try {
    const r = await postJson('/api/pinn/system/update', { prerelease: true });
    sysFollow(r.id, 'update', r.version || v.version);
  } catch (e) {
    alert(e.message);
    sysRenderDev();
  }
}

// Show release notes (Markdown from GitHub) plainly – without foreign HTML
function sysMarkdown(md) {
  const inline = (t) => escapeHtml(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
  let html = '', inList = false;
  String(md).replace(/\r/g, '').split('\n').forEach(line => {
    const l = line.trim();
    const li = l.match(/^[-*•]\s+(.*)$/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += '<li>' + inline(li[1]) + '</li>'; return; }
    if (inList) { html += '</ul>'; inList = false; }
    if (!l || /^(-{3,}|<\/?[a-z][^>]*>)$/i.test(l)) return;
    const h = l.match(/^#{1,6}\s+(.*)$/);
    html += h ? '<h5>' + inline(h[1]) + '</h5>' : '<p>' + inline(l) + '</p>';
  });
  if (inList) html += '</ul>';
  return html || '<p>–</p>';
}

/* ---------- Restore ---------- */
function sysOpenRestore(file) {
  const b = ((sysInfo && sysInfo.backups) || []).find(x => x.file === file);
  if (!b) return;
  sysRestoreFile = file;
  document.getElementById('sysRestoreWhen').textContent = sysFmtWhen(b.time);
  document.getElementById('sysRestoreMeta').textContent = sysBackupKind(b).label + ' · ' + sysFmtSize(b.size);
  document.querySelector('input[name="sysRestoreScope"][value="data"]').checked = true;
  const cb = document.getElementById('sysRestoreConfirm');
  cb.checked = false;
  document.getElementById('sysRestoreGo').disabled = true;
  sysShowView('restore');
}
async function sysStartRestore() {
  const scope = (document.querySelector('input[name="sysRestoreScope"]:checked') || {}).value === 'all' ? 'all' : 'data';
  const btn = document.getElementById('sysRestoreGo');
  btn.disabled = true;
  try {
    const r = await postJson('/api/pinn/system/restore', { file: sysRestoreFile, scope: scope });
    sysShowView('main');
    sysFollow(r.id, 'restore', '');
  } catch (e) {
    alert(e.message);
    btn.disabled = false;
  }
}

/* ---------- Backup & update ---------- */
async function sysStartBackup() {
  const btn = document.getElementById('sysBackupNowBtn');
  btn.disabled = true;
  try {
    const r = await postJson('/api/pinn/system/backup', {});
    sysFollow(r.id, 'backup', '');
  } catch (e) {
    alert(e.message);
    btn.disabled = false;
  }
}
async function sysStartUpdate() {
  const u = (sysInfo && sysInfo.update) || {};
  if (!u.newer) return;
  if (!confirm(tk('maint.updateConfirm', { version: u.version }))) return;
  const btn = document.getElementById('sysUpdInstallBtn');
  btn.disabled = true;
  try {
    const r = await postJson('/api/pinn/system/update', {});
    sysFollow(r.id, 'update', r.version || u.version);
  } catch (e) {
    alert(e.message);
    btn.disabled = false;
  }
}

/* ---------- Progress ---------- */
// Steps of each job: [step name reported by the server, text key]
const SYS_STEPS = {
  backup: [['backup', 'maint.step.backup']],
  restore: [['backup', 'maint.step.saveCurrent'], ['unpack', 'maint.step.checkBackup'], ['stop', 'maint.step.stop'], ['apply', 'maint.step.restoreData'], ['launch', 'maint.step.start']],
  update: [['backup', 'maint.step.saveCurrent'], ['download', 'maint.step.download'], ['unpack', 'maint.step.checkPackage'], ['install', 'maint.step.install'], ['restart', 'maint.step.restart']],
};
// Error codes of the „wartung“ container → text key
const SYS_ERROR = {
  backup: 'maint.err.backup',
  file: 'maint.err.file',
  docker: 'maint.err.docker',
  unpack: 'maint.err.unpack',
  corrupt: 'maint.err.damaged',
  start: 'maint.err.start',
  download: 'maint.err.download',
  package: 'maint.err.package',
  setup: 'maint.err.setup',
  aborted: 'maint.err.aborted',
  busy: 'maint.err.busy',
  maintenance: 'maint.err.container',
  image: 'srv.maintImage',
};
function sysRenderProgress(kind, version, step, state) {
  const titles = {
    backup: [tk('maint.prog.backupRunning'), tk('maint.prog.backupDone'), tk('maint.prog.backupFailed')],
    restore: [tk('maint.prog.restoreRunning'), tk('maint.prog.restoreDone'), tk('maint.prog.restoreFailed')],
    update: [tk('maint.prog.updateRunning', { version: version || '' }), tk('maint.prog.updateDone'), tk('maint.prog.updateFailed')],
  }[kind] || ['…', tk('maint.prog.done'), tk('common.error')];
  const spin = document.getElementById('sysProgSpin');
  spin.classList.toggle('ok', state === 'done');
  spin.classList.toggle('err', state === 'error');
  document.getElementById('sysProgTitle').textContent = state === 'done' ? titles[1] : state === 'error' ? titles[2] : titles[0];
  const steps = SYS_STEPS[kind] || [];
  const idx = steps.findIndex(s => s[0] === step);
  document.getElementById('sysProgSteps').innerHTML = steps.map((s, i) => {
    let cls = '';
    if (state === 'done' || (idx >= 0 && i < idx)) cls = 'done';
    else if (i === idx) cls = state === 'error' ? 'err' : 'on';
    return `<li class="${cls}">${escapeHtml(tk(s[1]))}</li>`;
  }).join('');
}
function sysProgMsg(text) {
  document.getElementById('sysProgMsg').textContent = text || '';
}

// Follows a job until it ends – also across the restart of pinn.
async function sysFollow(id, kind, version) {
  if (sysPolling) return;
  sysPolling = true;
  const prog = document.getElementById('sysMaintProgress');
  prog.classList.remove('hidden');
  document.getElementById('sysMaintClose').classList.add('hidden');
  document.getElementById('sysProgDone').classList.add('hidden');
  document.getElementById('sysProgLog').classList.add('hidden');
  sysRenderProgress(kind, version, kind === 'backup' ? 'backup' : '', 'running');
  sysProgMsg(tk('maint.prog.waiting'));
  const t0 = Date.now();
  let wasGone = false, seen = false, end = null;
  while (Date.now() - t0 < 45 * 60 * 1000) {
    let st = null, old = false;
    try {
      const r = await fetch('/api/pinn/system/status', { cache: 'no-store', headers: { 'X-Pinn-Api': '2' } });
      if (r.ok) st = await r.json();
      else if (r.status === 404) old = true; // after „Alles“ from an older backup without system.pb.js
    } catch (e) { st = null; }
    const j = sysJob(st && st.job);
    if (old && wasGone) { end = { state: 'done', step: 'done' }; break; }
    if (!st && !old) {
      wasGone = true;
      sysProgMsg(tk(kind === 'update' ? 'maint.prog.renewing' : 'maint.prog.restarting'));
    } else if (j && j.id === id) {
      seen = true;
      if (j.version) version = j.version;
      if (j.state === 'done' || j.state === 'error') { end = j; break; }
      sysRenderProgress(kind, version, j.step, 'running');
      sysProgMsg(tk(j.state === 'waiting' ? 'maint.prog.waiting'
        : (kind === 'backup' ? 'maint.prog.backupTakesTime' : 'maint.prog.keepOpen')));
    } else if (!seen && Date.now() - t0 > 20 * 60 * 1000) {
      end = { state: 'error', error: 'maintenance' };
      break;
    } else if (!seen && Date.now() - t0 > 30 * 1000) {
      // e.g. the nightly backup is running right now – the job starts right after it
      sysProgMsg(tk('maint.prog.busy'));
    }
    await sysSleep(2500);
  }
  if (!end) end = { state: 'error', error: 'aborted' };
  sysRenderProgress(kind, version, end.step, end.state === 'done' ? 'done' : 'error');

  if (end.state === 'done' && (kind === 'restore' || kind === 'update')) {
    // pinn. must answer again, then reload fresh
    for (let i = 0; i < 60; i++) {
      try { const h = await fetch('/api/health', { cache: 'no-store' }); if (h.ok) break; } catch (e) { /* still starting */ }
      await sysSleep(1500);
    }
    if (kind === 'restore') sysClearLocalData();
    sysProgMsg(kind === 'update' ? tk('maint.prog.installed', { version: version || '' }) : tk('maint.prog.restored'));
    await sysSleep(2500);
    sysPolling = false;
    hardReload();
    return;
  }

  sysPolling = false;
  document.getElementById('sysMaintClose').classList.remove('hidden');
  const done = document.getElementById('sysProgDone');
  done.classList.remove('hidden');
  if (end.state === 'done') {
    sysProgMsg(tk('maint.prog.backupLocation'));
  } else {
    let msg = tk(SYS_ERROR[end.error] || 'common.failed');
    if (end.message && end.error !== 'setup') msg += ' (' + end.message + ')';
    sysProgMsg(msg);
    if (kind === 'update') {
      try {
        const info = await sysFetch(false);
        if (info.updateLog && info.updateLog.length) {
          const log = document.getElementById('sysProgLog');
          log.textContent = info.updateLog.join('\n');
          log.classList.remove('hidden');
        }
      } catch (e) { /* ignore */ }
    }
  }
}
// After a restore: clear this device's cache so the restored state is loaded
// and not overwritten by old changes remembered locally.
function sysClearLocalData() {
  [LS_CACHE_KEY, LS_PENDING_KEY, LS_OUTBOX, LS_TASK_RECORDS_CACHE, LS_ICS_CACHE, LS_PROFILE_CACHE,
   LS_FIN_QUEUE, LS_FIN_CACHE, LS_FUNDS, LS_FUNDS_PENDING, LS_FIN_DOCS, LS_DOCS, LS_AREAS_KEY, LS_AREAS_PENDING_KEY].forEach(k => {
    try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
  });
}

/* ---------- Controls ---------- */
document.getElementById('sysMaintClose').addEventListener('click', closeSysMaint);
document.getElementById('sysMaintModal').addEventListener('click', (e) => { if (e.target.id === 'sysMaintModal') closeSysMaint(); });
document.getElementById('sysProgDone').addEventListener('click', () => {
  document.getElementById('sysMaintProgress').classList.add('hidden');
  sysLoad(false);
});
document.getElementById('sysUpdCheckBtn').addEventListener('click', async () => {
  const b = document.getElementById('sysUpdCheckBtn');
  b.disabled = true;
  document.getElementById('sysUpdState').textContent = tk('maint.checking');
  await sysLoad(true);
  b.disabled = false;
});
document.getElementById('sysUpdInstallBtn').addEventListener('click', sysStartUpdate);
document.getElementById('sysBackupNowBtn').addEventListener('click', sysStartBackup);
document.getElementById('sysBackupMore').addEventListener('click', () => { sysShowAll = !sysShowAll; sysRender(); });
document.getElementById('sysBackupList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sys-restore]');
  if (b) sysOpenRestore(b.dataset.sysRestore);
});
document.getElementById('sysRestoreBack').addEventListener('click', () => sysShowView('main'));
document.getElementById('sysRestoreCancel').addEventListener('click', () => sysShowView('main'));
document.getElementById('sysRestoreConfirm').addEventListener('change', (e) => {
  document.getElementById('sysRestoreGo').disabled = !e.target.checked;
});
document.getElementById('sysRestoreGo').addEventListener('click', sysStartRestore);
// From the update push message or bell card: /?system=update opens Settings → System with the update popup
function sysOpenFromUrl() {
  let v = '';
  try { v = new URLSearchParams(location.search).get('system') || ''; } catch (e) { v = ''; }
  if (!v) return false;
  try {
    const q = new URLSearchParams(location.search);
    q.delete('system');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash);
  } catch (e) { /* ignore */ }
  if (!isCurrentUserAdmin() || !settingsFullAccess()) return true;
  setView('settings');
  openSettingsCard('settingsSystemAccordion'); // Admin → System
  openSysMaint({ check: true });
  return true;
}
document.getElementById('openSysMaintBtn').addEventListener('click', () => openSysMaint());
document.getElementById('sysUpdateHintBtn').addEventListener('click', () => openSysMaint());
document.getElementById('mainAdminSystemBtn').addEventListener('click', () => openSysMaint());
document.getElementById('sysDevCheckBtn').addEventListener('click', () => sysDevCheck());
document.getElementById('sysDevConfirm').addEventListener('change', () => sysRenderDev());
document.getElementById('sysDevInstallBtn').addEventListener('click', sysStartPreUpdate);

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('backups');
