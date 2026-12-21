/* pinn. add-on "security" – Security overview (js/security.js; part of pinn. from 1.153.0 to 1.179, an add-on since pinn. 1.180.0,
   until add-on 2.0.0 "sicherheit" with js/sicherheit.js)
   Classic script, no build step: loaded by pinn. (js/extensions.js) after the page has loaded, together with css/security.css
   and the texts i18n/security.<language>.js. It shares the global scope with the files of pinn.
   Contents:
   - Settings → Admin → Security (family admins only): groups of Home Assistant devices (windows & doors, locks, cameras,
     garage door / shutters, smoke & water detectors, alarm system, motion), where to show them, evening check.
     The card itself (#settingsSecurityAccordion with data-addon-only) stays in pinn.; this file fills it. The group editor is the
     popup #secGroupModal (template SEC_MODAL_HTML, added to the page when this file loads).
   - Overview tile "Security" (tile id "status", legacy id "sicherheit", so the saved place and "hidden" of every profile stay) with a
     lock button for adults. Like before 1.180.0 the tile follows the menu lock of "Home" (key "home").
   - Bottom bar of the family dashboard (#dashSecurity of pinn.): pinn. asks "security.dashStart"(key) / "security.dashStop"();
     the add-on often loads after the profile selection is shown - then it starts the bar itself with dashSecurityKey of pinn.
   The server part (pb_hooks/security.pb.js + pinn-security.js of this add-on) reads Home Assistant through the smart home
   connection of pinn. and answers with structured groups:
   { id, name, kind, icon, level: ok | warn | alarm | off | info | offline, count, active: [{ name, state, alarm, entity? }], offline: [...] }.
   The sentences ("All closed", "Kitchen window is open", "1 camera is on" …) are built here in the language of the device.
   Switched off, the server answers { active: false, off: true } (status) or 403 { code: "off", off: true }. */

// Popup of the group editor (until pinn. 1.179 src/teile/popups/sicherheit.html of pinn.)
const SEC_MODAL_HTML = `<!-- Security: create / edit a group of Home Assistant devices (Settings → Security, family admins, js/security.js) -->
<div id="secGroupModal" class="hidden fixed inset-0 bg-ink/30 backdrop-blur-sm z-[320] grid place-items-center p-4 sm:p-6">
  <div class="relative bg-white rounded-2xl shadow-xl max-w-md w-full p-5 max-h-[90vh] overflow-y-auto fade-in">
    <button id="secGroupCloseBtn" type="button" class="absolute top-3 right-3 w-7 h-7 rounded-full text-ink/40 hover:text-ink hover:bg-ink/5 transition grid place-items-center text-lg leading-none select-none" aria-label="Close" data-tk-attr="aria-label:common.close">×</button>
    <h3 id="secGroupTitle" data-tk="security.newGroup" class="font-serif text-lg mb-3 pr-6">New group</h3>
    <label for="secGroupName" data-tk="security.groupName" class="sec-label">Name</label>
    <input id="secGroupName" type="text" maxlength="40" autocomplete="off" class="sec-input" placeholder="e.g. Windows ground floor" data-tk-attr="placeholder:security.groupNamePh" />
    <div data-tk="security.kind" class="sec-label">Kind</div>
    <div id="secGroupKinds" class="sec-chips"></div>
    <div data-tk="security.icon" class="sec-label">Symbol</div>
    <div id="secGroupIcons" class="sec-chips"></div>
    <div class="sec-label"><span data-tk="security.devices">Devices</span> <span id="secGroupCount"></span></div>
    <input id="secGroupSearch" type="search" autocomplete="off" class="sec-input" placeholder="Search …" data-tk-attr="placeholder:security.search" />
    <label class="sec-check"><input id="secGroupShowAll" type="checkbox" /> <span data-tk="security.showAll">Show all devices, not only matching ones</span></label>
    <div id="secGroupEntities" class="sec-ents"></div>
    <label id="secGroupEveningRow" class="sec-check mt-3"><input id="secGroupEvening" type="checkbox" /> <span data-tk="security.inEvening">🌙 Include in the evening check</span></label>
    <p id="secGroupError" class="hidden text-xs text-red-500 mt-3"></p>
    <div class="flex items-center gap-2 flex-wrap mt-4">
      <button data-tk="common.delete" id="secGroupDeleteBtn" type="button" class="hidden px-3 py-2 rounded-lg border border-red-300 text-sm text-red-500 hover:bg-red-50 transition">Delete</button>
      <div class="flex-1"></div>
      <button data-tk="common.cancel" id="secGroupCancelBtn" type="button" class="px-3 py-2 rounded-lg border border-ink/15 text-sm text-ink/60 hover:bg-ink/5 transition">Cancel</button>
      <button data-tk="common.save" id="secGroupSaveBtn" type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90 transition">Save</button>
    </div>
  </div>
</div>`;
function secEnsureDom() {
  if (document.getElementById('secGroupModal')) return;
  const tpl = document.createElement('template');
  tpl.innerHTML = SEC_MODAL_HTML;
  Array.from(tpl.content.children).forEach(el => {
    document.body.appendChild(el);
    try { if (window.PINN_I18N && PINN_I18N.apply) PINN_I18N.apply(el); } catch (e) { /* texts follow with the next language change */ }
  });
}
secEnsureDom();

const SEC_KINDS = [
  { id: 'opening', icon: '🪟', evening: true },
  { id: 'lock', icon: '🔐', evening: true },
  { id: 'camera', icon: '📷', evening: false },
  { id: 'shutter', icon: '🚗', evening: true },
  { id: 'detector', icon: '🔥', evening: true },
  { id: 'alarm', icon: '🚨', evening: true },
  { id: 'motion', icon: '🏃', evening: false },
];
const SEC_ICONS = ['🪟', '🚪', '🔐', '🔑', '📷', '🚗', '🏠', '🔥', '💧', '🚨', '🏃', '🛡️'];
const SEC_DASH_POLL_MS = 30 * 1000;
const SEC_APP_POLL_MS = 60 * 1000;

let secStatus = null;          // last answer of /api/pinn/security/status (app)
let secStatusAt = 0;           // last successful answer
let secTriedAt = 0;            // last attempt (also when offline) - keeps the tile from asking in a loop
let secStatusFamily = '';      // family of secStatus (another profile may log in on the same device)
let secStatusLoading = false;
let secSettings = null;        // { groups, dashboard, overview, evening } (admin)
let secHaConnected = false;
let secEntities = null;        // [{ id, name, domain, dc, state }] from Home Assistant (admin, group editor)
let secEditGroup = null;       // group being edited in the popup
let secLocking = new Set();
let secDashTimer = null;
let secDashKey = '';
let secTileBodyEl = null;      // body of the overview tile (given by pinn. when it draws the tile)

function secKind(id) { return SEC_KINDS.find(k => k.id === id) || SEC_KINDS[0]; }
// text keys written out in full (the checks of the add-ons and split_i18n.js only find literal keys)
const SEC_KIND_KEYS = {
  opening: 'security.kind.opening', lock: 'security.kind.lock', camera: 'security.kind.camera', shutter: 'security.kind.shutter',
  detector: 'security.kind.detector', alarm: 'security.kind.alarm', motion: 'security.kind.motion',
};
function secKindLabel(id) { return tk(SEC_KIND_KEYS[secKind(id).id]); }
function secNames(list) { return list.map(d => d.name).join(', '); }
function secTimeText(iso) {
  const d = iso ? new Date(iso) : new Date();
  return isNaN(d) ? '' : d.toLocaleTimeString(PINN_I18N.language.locale, { hour: '2-digit', minute: '2-digit' });
}

/* ---------- Sentences per group ---------- */
function secSummary(g) {
  if (g.level === 'offline') return tk('security.sum.offline');
  const a = g.active || [];
  let text = '';
  switch (g.kind) {
    case 'opening':
    case 'shutter':
      text = !a.length ? tk('security.sum.allClosed')
        : a.length === 1 ? tk('security.sum.oneOpen', { name: a[0].name })
          : tk('security.sum.open', { names: secNames(a) });
      break;
    case 'lock': {
      const jammed = a.filter(d => d.alarm);
      const open = a.filter(d => !d.alarm);
      if (jammed.length) text = tk('security.sum.jammed', { names: secNames(jammed) });
      else if (!open.length) text = tk('security.sum.allLocked');
      else text = open.length === 1 ? tk('security.sum.oneUnlocked', { name: open[0].name }) : tk('security.sum.unlocked', { names: secNames(open) });
      break;
    }
    case 'camera': {
      const reachable = (g.count || 0) - (g.offline || []).length;
      if (!a.length) text = tk('security.sum.camerasOff');
      else if (a.length === reachable && reachable > 1) text = tk('security.sum.camerasAllOn');
      else text = tk('security.sum.camerasOn', { n: a.length });
      break;
    }
    case 'detector':
      text = a.length ? tk('security.sum.alarm', { names: secNames(a) }) : tk('security.sum.calm');
      break;
    case 'alarm':
      if (a.some(d => d.alarm)) text = tk('security.sum.triggered');
      else if (!a.length) text = tk('security.sum.armed');
      else text = /^(arming|pending)$/.test(a[0].state || '') ? tk('security.sum.arming') : tk('security.sum.disarmed');
      break;
    case 'motion':
      text = a.length ? tk('security.sum.motion', { names: secNames(a) }) : tk('security.sum.noMotion');
      break;
  }
  if ((g.offline || []).length) text += ' · ' + tk('security.sum.someOffline', { names: secNames(g.offline) });
  return text;
}
function secGroupIcon(g) { return g.icon || secKind(g.kind).icon; }
function secGroupName(g) { return g.name || secKindLabel(g.kind); }
function secErrorText(st) {
  if (!st || !st.error) return '';
  return st.error === 'ha' ? tk('security.err.ha') : tk('security.err.connection');
}
// Overall level of all groups (for the shield in the tile header)
function secOverall(groups) {
  const order = ['alarm', 'warn', 'offline', 'info', 'ok'];
  let best = 'ok';
  // "off" (cameras off) counts like a warning for the shield, it is no alarm
  (groups || []).forEach(g => { const l = g.level === 'off' ? 'warn' : g.level; if (order.indexOf(l) < order.indexOf(best)) best = l; });
  return best;
}

/* ---------- Family dashboard: bar at the bottom (display only) ---------- */
function secDashHtml(st) {
  if (!st || !st.active || !(st.groups || []).length) return '';
  const err = secErrorText(st);
  const pills = st.groups.map(g => `
    <div class="sec-pill lvl-${escapeHtml(g.level)}">
      <span class="sec-pill-ico">${escapeHtml(secGroupIcon(g))}</span>
      <span class="sec-pill-txt"><span class="sec-pill-name">${escapeHtml(secGroupName(g))}</span><span class="sec-pill-sum">${escapeHtml(secSummary(g))}</span></span>
      <span class="sec-dot" aria-hidden="true"></span>
    </div>`).join('');
  return `${err ? `<p class="sec-dash-err">${escapeHtml(err)}</p>` : ''}<div class="sec-pills">${pills}</div>`;
}
async function secDashLoad() {
  const box = document.getElementById('dashSecurity');
  if (!box || !secDashKey || !secAddonOn()) return;
  if (document.visibilityState !== 'visible') return;
  let body = null;
  try {
    const res = await fetch('/api/pinn/security/dashboard', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: secDashKey }), cache: 'no-store',
    });
    if (!res.ok) { if (res.status === 404 || res.status === 403) { box.classList.add('hidden'); box.innerHTML = ''; } return; }
    body = await res.json();
  } catch (e) { return; } // offline: keep what is shown
  if (!secDashKey) return;
  const html = secDashHtml(body);
  box.innerHTML = html;
  box.classList.toggle('hidden', !html);
}
function secDashStart(key) {
  secDashKey = String(key || '');
  clearInterval(secDashTimer);
  secDashTimer = secDashKey ? setInterval(secDashLoad, SEC_DASH_POLL_MS) : null;
  secDashLoad();
}
function secDashStop() {
  secDashKey = '';
  clearInterval(secDashTimer);
  secDashTimer = null;
}

/* ---------- Overview tile ---------- */
// Switched off in Settings → Add-ons while the page is open: the script stays loaded until the next start, but stays quiet
function secAddonOn() {
  try { return !window.pinnAddon || typeof window.pinnAddon.isOn !== 'function' || window.pinnAddon.isOn('security'); } catch (e) { return true; }
}
function secCanLock() {
  if (isCurrentUserGuest()) return false;
  const me = currentMember();
  return !(me && memberIsChild(me));
}
function secTileAvailable() {
  if (isCurrentUserGuest() || (secStatusFamily && secStatusFamily !== familyRecordId)) return false;
  // the tile follows the menu lock of "Home" (as before 1.180.0; only while the add-on "home" offers that lock)
  if (typeof mlsHidden === 'function' && mlsHidden('home')) return false;
  return !!(secStatus && secStatus.active && secStatus.overview !== false && (secStatus.groups || []).length);
}
async function secLoadStatus(force) {
  if (secStatusLoading || !familyRecordId || isCurrentUserGuest()) return;
  if (!force && Date.now() - secTriedAt < SEC_APP_POLL_MS - 2000) return;
  secStatusLoading = true;
  secTriedAt = Date.now();
  const before = secTileAvailable();
  try {
    const res = await apiFetch('/api/pinn/security/status');
    if (res.ok) { secStatus = await res.json(); secStatusAt = Date.now(); secStatusFamily = familyRecordId; }
    else if (res.status === 404 || res.status === 403) { secStatus = null; secStatusAt = Date.now(); secStatusFamily = familyRecordId; } // guest or no server part
  } catch (e) { /* offline: keep the last state */ }
  secStatusLoading = false;
  renderSecurityTile();
  // only a change of visibility needs a new grid (refreshOverviewTiles compares the visible tiles itself)
  if (before !== secTileAvailable()) { try { refreshOverviewTiles(); } catch (e) { /* overview not built yet */ } }
}
// The time of the last answer sits in the head of the tile, next to the title (as before 1.180.0)
function secTileTimeEl(body) {
  const head = body && body.parentNode && body.parentNode.firstElementChild;
  if (!head || head === body) return null;
  let el = head.querySelector('.sec-tile-time');
  if (!el) {
    el = document.createElement('span');
    el.className = 'sec-tile-time text-xs text-ink/40 truncate';
    const title = head.querySelector('.pa-tile-title');
    head.insertBefore(el, title ? title.nextSibling : null);
  }
  return el;
}
function renderSecurityTile() {
  const body = secTileBodyEl;
  if (secStatusFamily && secStatusFamily !== familyRecordId) { secStatus = null; secStatusAt = 0; secTriedAt = 0; secStatusFamily = ''; }
  if (!secTriedAt) { secLoadStatus(false); return; }
  if (!body || !body.isConnected) return;
  const st = secStatus;
  const time = secTileTimeEl(body);
  if (!st || !st.active) { body.innerHTML = ''; if (time) time.textContent = ''; return; }
  if (time) time.textContent = tk('security.updated', { time: secTimeText(st.time) });
  const err = secErrorText(st);
  const canLock = secCanLock();
  const overall = secOverall(st.groups);
  const head = overall === 'ok' && !err
    ? `<div class="sec-allok"><span class="sec-allok-ico">🛡️</span><span>${escapeHtml(tk('security.allSecure'))}</span></div>` : '';
  const rows = (st.groups || []).map(g => {
    const locks = canLock && g.kind === 'lock'
      ? (g.active || []).filter(d => !d.alarm && d.entity).map(d => {
        const busy = secLocking.has(d.entity);
        return `<button type="button" class="sec-lock-btn" data-sec-lock="${escapeHtml(d.entity)}" data-sec-name="${escapeHtml(d.name)}" ${busy ? 'disabled' : ''}>🔒 ${escapeHtml(busy ? tk('security.locking') : (g.active.length > 1 ? tk('security.lockName', { name: d.name }) : tk('security.lock')))}</button>`;
      }).join('') : '';
    return `
      <div class="sec-row lvl-${escapeHtml(g.level)}">
        <span class="sec-row-ico">${escapeHtml(secGroupIcon(g))}</span>
        <div class="sec-row-txt">
          <div class="sec-row-name">${escapeHtml(secGroupName(g))}</div>
          <div class="sec-row-sum">${escapeHtml(secSummary(g))}</div>
          ${locks ? `<div class="sec-row-acts">${locks}</div>` : ''}
        </div>
        <span class="sec-dot" aria-hidden="true"></span>
      </div>`;
  }).join('');
  body.innerHTML = (err ? `<p class="sec-tile-err">${escapeHtml(err)}</p>` : '') + head + `<div class="sec-rows">${rows}</div>`;
}
async function secLock(entity, name) {
  if (!entity || secLocking.has(entity)) return;
  if (!confirm(tk('security.lockConfirm', { name }))) return;
  secLocking.add(entity);
  renderSecurityTile();
  try {
    const res = await apiFetch('/api/pinn/security/lock', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entity }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.error) throw new Error(out.error || tk('smart.serverNoAnswer'));
  } catch (e) {
    alert(tk('security.lockFailed', { error: e.message }));
  }
  // the lock needs a few seconds until Home Assistant reports "locked"
  setTimeout(() => { secLocking.delete(entity); secLoadStatus(true); }, 4000);
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest && e.target.closest('[data-sec-lock]');
  if (btn) secLock(btn.dataset.secLock, btn.dataset.secName || '');
});
// Quiet refresh while the overview is open and the app is in the foreground
function secTick() {
  if (document.visibilityState !== 'visible' || !familyRecordId || !secAddonOn()) return;
  if (typeof currentView !== 'undefined' && currentView !== 'overview') return;
  secLoadStatus(false);
}
setInterval(secTick, 15 * 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { secTick(); if (secDashKey && secAddonOn()) secDashLoad(); }
});

/* ---------- Settings → Security (family admins) ---------- */
function secRenderSettingsAccess() {
  const acc = document.getElementById('settingsSecurityAccordion');
  if (!acc) return;
  const admin = isCurrentUserAdmin();
  acc.classList.toggle('hidden', !admin);
  if (!admin && acc.open) acc.open = false;
}
async function secLoadSettings() {
  const status = document.getElementById('secSettingsStatus');
  if (status) status.textContent = tk('common.loading');
  try {
    const res = await apiFetch('/api/pinn/security/settings');
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.error) throw new Error(out.error || tk('smart.serverNoAnswer'));
    secSettings = out.settings;
    secHaConnected = !!out.haConnected;
    if (status) status.textContent = '';
  } catch (e) {
    secSettings = null;
    if (status) status.textContent = tk('security.loadFailed', { error: e.message });
  }
  renderSecuritySettings();
}
function secToggleHtml(id, on, labelKey) {
  return `
    <label class="flex items-center gap-3 cursor-pointer w-fit sec-toggle">
      <span class="relative inline-block w-11 h-6 shrink-0">
        <input id="${id}" type="checkbox" class="peer sr-only" ${on ? 'checked' : ''} />
        <span class="absolute inset-0 rounded-full bg-ink/20 peer-checked:bg-pine transition"></span>
        <span class="absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white transition peer-checked:translate-x-5"></span>
      </span>
      <span class="text-sm">${escapeHtml(tk(labelKey))}</span>
    </label>`;
}
function renderSecuritySettings() {
  const box = document.getElementById('secSettingsBody');
  if (!box) return;
  const s = secSettings;
  if (!s) { box.innerHTML = ''; return; }
  const haHint = secHaConnected ? '' : `
    <div class="sec-need-ha">
      <p>${escapeHtml(tk('security.needHa'))}</p>
      <button type="button" id="secOpenHaBtn" class="sec-btn">${escapeHtml(tk('security.openHa'))} ›</button>
    </div>`;
  const groups = s.groups.length ? s.groups.map(g => `
    <button type="button" class="sec-set-row" data-sec-edit="${escapeHtml(g.id)}">
      <span class="sh-icon">${escapeHtml(secGroupIcon(g))}</span>
      <span class="flex-1 min-w-0">
        <span class="block text-sm font-medium truncate">${escapeHtml(secGroupName(g))}</span>
        <span class="block text-[11px] text-ink/50 truncate">${escapeHtml(secKindLabel(g.kind))} · ${escapeHtml(tk('security.devicesCount', { n: g.devices.length }))}${g.evening && s.evening.on ? ' · 🌙' : ''}</span>
      </span>
      <span class="text-ink/30 shrink-0">›</span>
    </button>`).join('') : `<p class="text-xs text-ink/50">${escapeHtml(tk('security.noGroups'))}</p>`;
  box.innerHTML = `
    ${haHint}
    <h4 class="text-sm font-medium mb-2">${escapeHtml(tk('security.groups'))}</h4>
    <div class="flex flex-col gap-2 mb-2">${groups}</div>
    <button type="button" id="secAddGroupBtn" class="sec-add-btn" ${secHaConnected ? '' : 'disabled'}>${escapeHtml(tk('security.addGroup'))}</button>
    <div class="pt-4 mt-4 border-t border-ink/10 flex flex-col gap-3">
      <h4 class="text-sm font-medium">${escapeHtml(tk('security.showWhere'))}</h4>
      ${secToggleHtml('secShowDashboard', s.dashboard, 'security.showOnDashboard')}
      ${secToggleHtml('secShowOverview', s.overview, 'security.showOnOverview')}
      <p class="text-[11px] text-ink/40">${escapeHtml(tk('security.showHint'))}</p>
    </div>
    <div class="pt-4 mt-4 border-t border-ink/10 flex flex-col gap-3">
      <h4 class="text-sm font-medium">🌙 ${escapeHtml(tk('security.evening'))}</h4>
      ${secToggleHtml('secEveningOn', s.evening.on, 'security.eveningToggle')}
      <label class="flex items-center gap-2 text-sm ${s.evening.on ? '' : 'opacity-50'}">
        <span>${escapeHtml(tk('security.eveningAt'))}</span>
        <input id="secEveningTime" type="time" step="300" class="rounded-lg border border-ink/15 px-2 py-1.5 text-sm bg-white" value="${escapeHtml(s.evening.time)}" ${s.evening.on ? '' : 'disabled'} />
      </label>
      <p class="text-[11px] text-ink/40">${escapeHtml(tk('security.eveningHint'))}</p>
    </div>
    <p id="secSettingsSaved" class="text-xs text-ink/50 mt-3"></p>`;
  const openHa = box.querySelector('#secOpenHaBtn');
  if (openHa) openHa.addEventListener('click', () => { try { openSmartHomeModal('ha'); } catch (e) { /* smart home not loaded */ } });
  box.querySelector('#secAddGroupBtn').addEventListener('click', () => secOpenGroup(null));
  box.querySelectorAll('[data-sec-edit]').forEach(b => b.addEventListener('click', () => secOpenGroup(b.dataset.secEdit)));
  box.querySelector('#secShowDashboard').addEventListener('change', (e) => { s.dashboard = e.target.checked; secSaveSettings(); });
  box.querySelector('#secShowOverview').addEventListener('change', (e) => { s.overview = e.target.checked; secSaveSettings(); });
  box.querySelector('#secEveningOn').addEventListener('change', (e) => { s.evening.on = e.target.checked; secSaveSettings(true); });
  box.querySelector('#secEveningTime').addEventListener('change', (e) => { if (e.target.value) { s.evening.time = e.target.value; secSaveSettings(); } });
}
async function secSaveSettings(rerender) {
  const saved = document.getElementById('secSettingsSaved');
  try {
    const res = await apiFetch('/api/pinn/security/settings', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: secSettings }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.error) throw new Error(out.error || tk('smart.serverNoAnswer'));
    secSettings = out.settings;
    secHaConnected = !!out.haConnected;
    if (rerender) renderSecuritySettings();
    const el = document.getElementById('secSettingsSaved');
    if (el) { el.textContent = tk('security.saved'); setTimeout(() => { if (el.textContent === tk('security.saved')) el.textContent = ''; }, 2500); }
    secLoadStatus(true);
    return true;
  } catch (e) {
    if (saved) saved.textContent = tk('security.saveFailed', { error: e.message });
    else alert(tk('security.saveFailed', { error: e.message }));
    return false;
  }
}
(function () {
  const acc = document.getElementById('settingsSecurityAccordion');
  if (acc) acc.addEventListener('toggle', () => { if (acc.open) secLoadSettings(); });
})();

/* ---------- Group editor (popup) ---------- */
// Which Home Assistant entities fit a kind of group (without "show all")
function secEntityFits(kind, ent) {
  const d = ent.domain, dc = ent.dc || '';
  const text = (ent.id + ' ' + ent.name).toLowerCase();
  switch (kind) {
    case 'opening':
      return (d === 'binary_sensor' && ['door', 'window', 'opening', 'garage_door'].includes(dc))
        || (d === 'cover' && ['door', 'window', 'garage', 'gate'].includes(dc));
    case 'lock': return d === 'lock';
    case 'camera': return d === 'camera' || ((d === 'switch' || d === 'binary_sensor') && /cam|kamera/.test(text));
    case 'shutter': return d === 'cover' || (d === 'binary_sensor' && dc === 'garage_door');
    case 'detector': return d === 'binary_sensor' && ['smoke', 'moisture', 'gas', 'carbon_monoxide', 'heat', 'safety'].includes(dc);
    case 'alarm': return d === 'alarm_control_panel';
    case 'motion': return d === 'binary_sensor' && ['motion', 'occupancy', 'presence'].includes(dc);
  }
  return false;
}
async function secLoadEntities(force) {
  if (secEntities && !force) return;
  const list = document.getElementById('secGroupEntities');
  if (list) list.innerHTML = `<p class="text-xs text-ink/50 py-2">${escapeHtml(tk('security.loadingEntities'))}</p>`;
  try {
    const res = await apiFetch('/api/pinn/security/entities');
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.error) throw new Error(out.error || tk('smart.serverNoAnswer'));
    secEntities = Array.isArray(out.entities) ? out.entities : [];
  } catch (e) {
    secEntities = null;
    if (list) list.innerHTML = `<p class="text-xs text-red-500 py-2">${escapeHtml(tk('security.loadFailed', { error: e.message }))}</p>`;
  }
}
function secOpenGroup(id) {
  if (!secSettings) return;
  const g = id ? secSettings.groups.find(x => x.id === id) : null;
  secEditGroup = g
    ? { id: g.id, name: g.name, kind: g.kind, icon: g.icon || secKind(g.kind).icon, evening: !!g.evening, devices: g.devices.map(d => ({ ...d })) }
    : { id: '', name: '', kind: 'opening', icon: secKind('opening').icon, evening: true, devices: [] };
  document.getElementById('secGroupTitle').textContent = tk(g ? 'security.editGroup' : 'security.newGroup');
  document.getElementById('secGroupName').value = secEditGroup.name;
  document.getElementById('secGroupSearch').value = '';
  document.getElementById('secGroupShowAll').checked = false;
  document.getElementById('secGroupDeleteBtn').classList.toggle('hidden', !g);
  document.getElementById('secGroupError').classList.add('hidden');
  document.getElementById('secGroupModal').classList.remove('hidden');
  secRenderGroupEditor();
  secLoadEntities(false).then(secRenderEntities);
}
function secCloseGroup() {
  document.getElementById('secGroupModal').classList.add('hidden');
  secEditGroup = null;
}
function secRenderGroupEditor() {
  const g = secEditGroup;
  if (!g) return;
  document.getElementById('secGroupKinds').innerHTML = SEC_KINDS.map(k =>
    `<button type="button" class="sh-chip${g.kind === k.id ? ' active' : ''}" data-sec-kind="${k.id}">${escapeHtml(k.icon)} ${escapeHtml(secKindLabel(k.id))}</button>`).join('');
  document.getElementById('secGroupIcons').innerHTML = SEC_ICONS.map(ic =>
    `<button type="button" class="sh-icon${g.icon === ic ? ' active' : ''}" data-sec-icon="${escapeHtml(ic)}">${escapeHtml(ic)}</button>`).join('');
  const evening = document.getElementById('secGroupEvening');
  evening.checked = g.evening;
  document.getElementById('secGroupEveningRow').classList.toggle('hidden', g.kind === 'camera' || g.kind === 'motion');
  secRenderEntities();
}
function secRenderEntities() {
  const g = secEditGroup;
  const list = document.getElementById('secGroupEntities');
  const count = document.getElementById('secGroupCount');
  if (!g || !list) return;
  if (count) count.textContent = g.devices.length ? '(' + g.devices.length + ')' : '';
  if (!secEntities) return;
  const q = document.getElementById('secGroupSearch').value.trim().toLowerCase();
  const all = document.getElementById('secGroupShowAll').checked;
  const chosen = new Set(g.devices.map(d => d.entity));
  const known = new Set(secEntities.map(e => e.id));
  const rows = [];
  // chosen devices first (also those Home Assistant does not know any more)
  g.devices.forEach(d => {
    const ent = secEntities.find(e => e.id === d.entity) || { id: d.entity, name: d.name, domain: d.entity.split('.')[0], dc: '', state: '' };
    if (q && !(ent.id + ' ' + ent.name).toLowerCase().includes(q)) return;
    rows.push({ ent, on: true, missing: !known.has(d.entity) });
  });
  secEntities.forEach(ent => {
    if (chosen.has(ent.id)) return;
    if (!all && !secEntityFits(g.kind, ent)) return;
    if (q && !(ent.id + ' ' + ent.name).toLowerCase().includes(q)) return;
    rows.push({ ent, on: false, missing: false });
  });
  if (!rows.length) {
    list.innerHTML = `<p class="text-xs text-ink/50 py-2">${escapeHtml(tk(all || q ? 'security.noMatch' : 'security.noEntities'))}</p>`;
    return;
  }
  list.innerHTML = rows.slice(0, 300).map(r => `
    <label class="sec-ent${r.on ? ' on' : ''}">
      <input type="checkbox" data-sec-ent="${escapeHtml(r.ent.id)}" data-sec-ent-name="${escapeHtml(r.ent.name)}" ${r.on ? 'checked' : ''} />
      <span class="sec-ent-txt">
        <span class="sec-ent-name">${escapeHtml(r.ent.name)}</span>
        <span class="sec-ent-id">${escapeHtml(r.ent.id)}${r.missing ? ' · ' + escapeHtml(tk('security.missing')) : (r.ent.state ? ' · ' + escapeHtml(r.ent.state) : '')}</span>
      </span>
    </label>`).join('');
}
async function secSaveGroup() {
  const g = secEditGroup;
  if (!g || !secSettings) return;
  const err = document.getElementById('secGroupError');
  g.name = document.getElementById('secGroupName').value.trim().slice(0, 40);
  g.evening = document.getElementById('secGroupEvening').checked && g.kind !== 'camera' && g.kind !== 'motion';
  const fail = (key) => { err.textContent = tk(key); err.classList.remove('hidden'); };
  if (!g.name) return fail('security.nameNeeded');
  if (!g.devices.length) return fail('security.pickDevice');
  const list = secSettings.groups.slice();
  const i = g.id ? list.findIndex(x => x.id === g.id) : -1;
  const clean = { id: g.id, name: g.name, kind: g.kind, icon: g.icon, evening: g.evening, devices: g.devices };
  if (i >= 0) list[i] = clean; else list.push(clean);
  const before = secSettings.groups;
  secSettings.groups = list;
  const btn = document.getElementById('secGroupSaveBtn');
  btn.disabled = true;
  const ok = await secSaveSettings(true);
  btn.disabled = false;
  if (ok) secCloseGroup();
  else { secSettings.groups = before; fail('security.saveFailedShort'); }
}
async function secDeleteGroup() {
  const g = secEditGroup;
  if (!g || !g.id || !secSettings) return;
  if (!confirm(tk('security.confirmDelete', { name: g.name || secKindLabel(g.kind) }))) return;
  const before = secSettings.groups;
  secSettings.groups = before.filter(x => x.id !== g.id);
  if (await secSaveSettings(true)) secCloseGroup();
  else secSettings.groups = before;
}
(function () {
  const modal = document.getElementById('secGroupModal');
  if (!modal) return;
  document.getElementById('secGroupCloseBtn').addEventListener('click', secCloseGroup);
  document.getElementById('secGroupCancelBtn').addEventListener('click', secCloseGroup);
  document.getElementById('secGroupSaveBtn').addEventListener('click', secSaveGroup);
  document.getElementById('secGroupDeleteBtn').addEventListener('click', secDeleteGroup);
  modal.addEventListener('click', (e) => { if (e.target === modal) secCloseGroup(); });
  document.getElementById('secGroupSearch').addEventListener('input', secRenderEntities);
  document.getElementById('secGroupShowAll').addEventListener('change', secRenderEntities);
  document.getElementById('secGroupKinds').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sec-kind]');
    if (!b || !secEditGroup) return;
    const g = secEditGroup;
    const prev = secKind(g.kind);
    g.kind = b.dataset.secKind;
    // keep an icon chosen by hand, otherwise take the icon and evening default of the new kind
    if (g.icon === prev.icon) g.icon = secKind(g.kind).icon;
    if (!g.devices.length) g.evening = secKind(g.kind).evening;
    secRenderGroupEditor();
  });
  document.getElementById('secGroupIcons').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sec-icon]');
    if (!b || !secEditGroup) return;
    // the line icons hide the emoji in a span: the button keeps it in data-sec-icon
    secEditGroup.icon = b.dataset.secIcon;
    secRenderGroupEditor();
  });
  document.getElementById('secGroupEntities').addEventListener('change', (e) => {
    const cb = e.target.closest('[data-sec-ent]');
    if (!cb || !secEditGroup) return;
    const g = secEditGroup;
    const id = cb.dataset.secEnt;
    if (cb.checked) {
      if (!g.devices.some(d => d.entity === id) && g.devices.length < 40) g.devices.push({ entity: id, name: cb.dataset.secEntName || id });
    } else {
      g.devices = g.devices.filter(d => d.entity !== id);
    }
    // a group without its own name takes the name of the kind, so the admin only has to pick devices
    const nameEl = document.getElementById('secGroupName');
    if (!nameEl.value.trim() && g.devices.length) nameEl.value = secKindLabel(g.kind);
    const count = document.getElementById('secGroupCount');
    if (count) count.textContent = g.devices.length ? '(' + g.devices.length + ')' : '';
    cb.closest('.sec-ent').classList.toggle('on', cb.checked);
  });
})();

/* ---------- Registration (add-on interface of pinn., js/extensions.js) ---------- */
// Once the app has started: card in the settings for admins, first status for the tile
function secAfterStart() {
  secRenderSettingsAccess();
  if (!secTriedAt) secLoadStatus(false);
}
(function secRegister() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  window.pinnAddon.register({
    id: 'security',
    ready: secAfterStart,
    tiles: [{
      id: 'status', legacyId: 'sicherheit', icon: '🛡️', big: false,
      label: () => tk('overview.tile.security'),
      hint: () => tk('overview.tileHint.security'),
      available: () => { if (!secTriedAt) secLoadStatus(false); return secTileAvailable(); },
      render: (body) => { secTileBodyEl = body; renderSecurityTile(); },
    }],
    exportLabels: { security: () => tk('security.title'), sicherheit: () => tk('security.title') },
    provides: {
      'security.dashStart': secDashStart,
      'security.dashStop': secDashStop,
      'security.settingsAccess': secRenderSettingsAccess,
    },
  });
  // The profile selection of the family dashboard is often shown before this file has loaded: start the bar now
  try { if (typeof dashSecurityKey === 'string' && dashSecurityKey && !secDashKey) secDashStart(dashSecurityKey); } catch (e) { /* no dashboard */ }
})();


// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('security');
