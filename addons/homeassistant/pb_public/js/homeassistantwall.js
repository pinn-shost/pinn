/* pinn. add-on "homeassistant" – Settings window, overview tile, wall view, own dashboard (js/homeassistantwall.js, since add-on 2.1.0)
   Classic script, loaded between js/homeassistanthouse.js and js/homeassistant.js (order in addon.json). Globals start with "hass".

   Contents:
   - hassOpenSettings(tab): one window with four tabs – picture of the house (rooms -> windows, parts), energy (sensor per role,
     automatic by default), alerts (push), own dashboard (address). Adults only; saved with the rooms (hassSave).
   - hassTileRender(body): favourites of all rooms as switches on the overview, refreshed every 20 seconds while it is visible.
   - hassWallOpen(): full-screen view for a tablet on the wall – clock, house, energy, scenes, favourites. The screen stays on.
     It only switches lights, sockets and scenes; locks and the rest of pinn. are out of reach. On a family dashboard, closing it
     leads back to the profile selection.
   - hassRenderBoard(): a page of Home Assistant in a frame. Home Assistant must allow it and be reachable by https. */

/* ---------- Settings window ---------- */
const HASS_PART_KEYS = {
  pv: 'homeassistant.part.pv', wind: 'homeassistant.part.wind', battery: 'homeassistant.part.battery', wallbox: 'homeassistant.part.wallbox',
  heatpump: 'homeassistant.part.heatpump', grid: 'homeassistant.part.grid', garage: 'homeassistant.part.garage', door: 'homeassistant.part.door',
  mower: 'homeassistant.part.mower', vacuum: 'homeassistant.part.vacuum', sprinkler: 'homeassistant.part.sprinkler', people: 'homeassistant.part.people',
};
const HASS_ROLE_KEYS = {
  solar: 'homeassistant.part.pv', wind: 'homeassistant.part.wind', grid: 'homeassistant.role.grid', gridOut: 'homeassistant.role.gridOut',
  battery: 'homeassistant.role.battery', batteryIn: 'homeassistant.role.batteryIn', soc: 'homeassistant.role.soc', load: 'homeassistant.role.load',
  car: 'homeassistant.part.wallbox', heatpump: 'homeassistant.part.heatpump', bell: 'homeassistant.role.bell', bellCam: 'homeassistant.role.bellCam',
};
const HASS_ALERT_KEYS = { danger: 'homeassistant.alert.danger', bell: 'homeassistant.alert.bell', heating: 'homeassistant.alert.heating', away: 'homeassistant.alert.away' };

async function hassOpenSettings(tab) {
  if (!hassCanEdit()) return;
  let ents;
  try { ents = await hassLoadEnts(); } catch (e) { hassToast(tk('homeassistant.loadFailed', { error: e.message }), true); return; }
  const S = hassSettings();
  const d = JSON.parse(JSON.stringify({ house: S.house || {}, energy: S.energy || {}, alerts: S.alerts || {}, board: S.board || {} }));
  d.house.rooms = d.house.rooms || {}; d.house.hide = d.house.hide || [];
  d.energy.roles = d.energy.roles || {}; d.energy.invert = d.energy.invert || {};
  const nameOf = (id) => { const x = ents.entities.find(y => y.id === id) || (ents.bells || []).find(y => y.id === id); return x ? x.name : id; };
  const check = (attrs, on, label) => `<label class="hass-check"><input type="checkbox" ${attrs}${on ? ' checked' : ''} /> <span>${escapeHtml(label)}</span></label>`;
  const opt = (v, label, cur) => `<option value="${escapeHtml(v)}"${v === cur ? ' selected' : ''}>${escapeHtml(label)}</option>`;
  const slotName = (s) => tk(s.charAt(0) === 'u' ? 'homeassistant.house.up' : 'homeassistant.house.low', { n: s.slice(1) });
  const roleRow = (role) => {
    const cur = d.energy.roles[role] || '';
    const list = role === 'bell' ? (ents.bells || []) : role === 'bellCam' ? ents.entities.filter(x => x.k === 'camera')
      : ents.entities.filter(x => (role === 'soc' ? x.u === '%' : /^(W|kW|MW)$/.test(x.u || '')));
    const auto = hassAuto[role];
    const known = !cur || cur === 'off' || list.some(x => x.id === cur);
    return `<div class="hass-setrow"><span>${escapeHtml(tk(HASS_ROLE_KEYS[role]))}</span><select class="fz-in" data-hass-role="${role}" aria-label="${escapeHtml(tk(HASS_ROLE_KEYS[role]))}">
      ${opt('', auto ? tk('homeassistant.auto.found', { name: nameOf(auto) }) : tk('homeassistant.auto.none'), cur)}${opt('off', tk('homeassistant.notShown'), cur)}
      ${known ? '' : opt(cur, cur, cur)}${list.map(x => opt(x.id, x.name === x.id ? x.id : x.name + ' (' + x.id + ')', cur)).join('')}</select></div>`;
  };
  const panes = {
    house: () => check('data-hass-show', d.house.show !== false, tk('homeassistant.house.show'))
      + (S.rooms.length ? `<p class="hass-hint mb-2">${escapeHtml(tk('homeassistant.house.roomsHint'))}</p>` + S.rooms.map(r => `<div class="hass-setrow"><span class="truncate">${hassRoomIcon(r)} ${escapeHtml(hassRoomName(r))}</span>
        <select class="fz-in" data-hass-slot="${escapeHtml(r.id)}" aria-label="${escapeHtml(hassRoomName(r))}">${opt('', tk('homeassistant.st.auto'), d.house.rooms[r.id] || '')}${Object.keys(HASS_HOUSE_SLOTS).map(s => opt(s, slotName(s), d.house.rooms[r.id])).join('')}${opt('off', tk('homeassistant.notShown'), d.house.rooms[r.id])}</select></div>`).join('') : '')
      + `<p class="hass-hint mt-3">${escapeHtml(tk('homeassistant.house.partsHint'))}</p><div class="hass-parts">${Object.keys(HASS_PART_KEYS).map(p => check(`data-hass-part="${p}"`, d.house.hide.indexOf(p) < 0, tk(HASS_PART_KEYS[p]))).join('')}</div>`,
    energy: () => `<p class="hass-hint mb-2">${escapeHtml(tk('homeassistant.energy.hint'))}</p>`
      + ['solar', 'wind', 'grid', 'gridOut'].map(roleRow).join('') + check('data-hass-invert="grid"', d.energy.invert.grid, tk('homeassistant.energy.invertGrid'))
      + ['battery', 'batteryIn', 'soc'].map(roleRow).join('') + check('data-hass-invert="battery"', d.energy.invert.battery, tk('homeassistant.energy.invertBattery'))
      + ['load', 'car', 'heatpump'].map(roleRow).join(''),
    alerts: () => `<p class="hass-hint mb-2">${escapeHtml(tk('homeassistant.alert.hint'))}</p>`
      + Object.keys(HASS_ALERT_KEYS).map(a => check(`data-hass-alert="${a}"`, d.alerts[a], tk(HASS_ALERT_KEYS[a]))).join('')
      + '<div class="mt-3"></div>' + roleRow('bell') + roleRow('bellCam'),
    board: () => fzIn('hassBoardUrl', tk('homeassistant.board.url'), d.board.url || '', { max: 300, ph: 'https://' }) + `<p class="hass-hint">${escapeHtml(tk('homeassistant.board.hint'))}</p>`,
  };
  const names = { house: tk('homeassistant.tab.house'), energy: tk('homeassistant.tab.energy'), alerts: tk('homeassistant.tab.alerts'), board: tk('homeassistant.tab.board') };
  let cur = panes[tab] ? tab : 'house';
  fzOpenModal(`<h3 class="font-head text-lg mb-3 pr-6">${escapeHtml(tk('homeassistant.title'))}</h3>
    <div class="hass-tabs" role="tablist">${Object.keys(names).map(k => `<button type="button" role="tab" class="hass-tab" data-hass-tab="${k}">${escapeHtml(names[k])}</button>`).join('')}</div>
    <div id="hassSetPane"></div>
    <p id="hassSetErr" class="hidden text-xs text-red-500 mt-3"></p>
    <div class="flex items-center gap-2 mt-4"><div class="flex-1"></div>
      <button type="button" id="hassSetCancel" class="px-3 py-2 rounded-lg border border-ink/15 text-sm text-ink/60 hover:bg-ink/5 transition">${escapeHtml(tk('common.cancel'))}</button>
      <button type="button" id="hassSetSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90 transition">${escapeHtml(tk('common.save'))}</button></div>`, (box) => {
    const pane = box.querySelector('#hassSetPane');
    const keep = () => { if (cur === 'board') d.board.url = fzVal('hassBoardUrl'); };
    const show = (k) => {
      cur = k;
      box.querySelectorAll('[data-hass-tab]').forEach(b => { b.classList.toggle('active', b.dataset.hassTab === k); b.setAttribute('aria-selected', b.dataset.hassTab === k ? 'true' : 'false'); });
      pane.innerHTML = panes[k]();
    };
    show(cur);
    box.querySelectorAll('[data-hass-tab]').forEach(b => b.addEventListener('click', () => { keep(); show(b.dataset.hassTab); }));
    pane.addEventListener('change', (ev) => {
      const t = ev.target, x = t.dataset;
      if (x.hassShow !== undefined) d.house.show = t.checked;
      else if (x.hassSlot) {
        // a window holds one room: the room that sat there goes back to "automatic"
        if (t.value && t.value !== 'off') Object.keys(d.house.rooms).forEach(id => { if (d.house.rooms[id] === t.value) delete d.house.rooms[id]; });
        if (t.value) d.house.rooms[x.hassSlot] = t.value; else delete d.house.rooms[x.hassSlot];
        pane.querySelectorAll('[data-hass-slot]').forEach(s => { s.value = d.house.rooms[s.dataset.hassSlot] || ''; });
      } else if (x.hassPart) d.house.hide = d.house.hide.filter(p => p !== x.hassPart).concat(t.checked ? [] : [x.hassPart]);
      else if (x.hassRole) { if (t.value) d.energy.roles[x.hassRole] = t.value; else delete d.energy.roles[x.hassRole]; }
      else if (x.hassInvert) d.energy.invert[x.hassInvert] = t.checked;
      else if (x.hassAlert) d.alerts[x.hassAlert] = t.checked;
    });
    box.querySelector('#hassSetCancel').addEventListener('click', fzCloseModal);
    box.querySelector('#hassSetSave').addEventListener('click', () => {
      keep();
      const url = String(d.board.url || '').trim();
      if (url && !/^https?:\/\/[^\s"'<>\\]+$/i.test(url)) { if (cur !== 'board') show('board'); fzShowErr('hassSetErr', tk('homeassistant.board.bad')); return; }
      Object.assign(hassSettings(), d);
      fzCloseModal();
      hassSave();
    });
  });
}

/* ---------- Favourites of every room (overview tile, wall view) ---------- */
function hassAllFavs(max) {
  const out = [];
  const add = (mode) => hassSettings().rooms.forEach(r => {
    const f = hassFavsOf(r);
    if ((f.mode === 'fav') === mode) f.list.forEach(id => { if (out.length < max && !out.some(x => x.id === id)) out.push({ id, room: r }); });
  });
  add(true);
  if (!out.length) add(false);   // nobody has chosen favourites yet: what was used last
  return out;
}
let hassTileBody = null;
let hassTileTimer = null;
let hassTileTried = false;
function hassTileVisible() { return !!hassTileBody && hassTileBody.isConnected && hassTileBody.offsetParent !== null && document.visibilityState === 'visible'; }
function hassTileDraw() {
  if (!hassTileBody || !hassData) return;
  const list = hassAllFavs(6);
  const S = hassSettings();
  const count = (kinds, test) => S.rooms.reduce((n, r) => n + r.groups.filter(g => kinds.indexOf(g.kind) >= 0).reduce((m, g) => m + g.devices.filter(id => test(hassSt(id))).length, 0), 0);
  const on = count(['light'], hassOn), open = count(['opening', 'garage'], hassOpen);
  const sum = [on ? '💡 ' + tk('homeassistant.sum.onCount', { n: on }) : '', open ? '🪟 ' + tk('homeassistant.sum.open', { n: open }) : ''].filter(Boolean);
  hassTileBody.innerHTML = `<div class="hass-tile">${sum.length ? `<div class="hass-tile-sum">${escapeHtml(sum.join(' · '))}</div>` : ''}
    ${list.length ? `<div class="hass-minis">${list.map(x => hassMiniHtml(x.id, x.room, true)).join('')}</div>` : `<p class="hass-hint">${escapeHtml(tk('homeassistant.tile.empty'))}</p>`}</div>`;
}
function hassTileRender(body) {
  if (hassTileBody !== body) {
    hassTileBody = body;
    body.addEventListener('click', (ev) => {
      const el = ev.target.closest && ev.target.closest('[data-hass-toggle], [data-hass-detail]');
      if (!el) return;
      if (el.dataset.hassToggle) { hassToggle(el.dataset.hassToggle, el.dataset.hassRoom || ''); hassTileDraw(); setTimeout(hassTileDraw, 1300); }
      else hassOpenDetail(el.dataset.hassDetail, el.dataset.hassRoom || '');
    });
  }
  hassTileDraw();
  if (!hassTileTimer) hassTileTimer = setInterval(async () => { if (hassTileVisible() && !hassVisible()) { await hassLoadStates(false); hassTileDraw(); } }, 20000);
}
function hassTileAvailable() {
  if (!hassData) hassCacheRead();
  if (!hassTileTried) {
    hassTileTried = true;
    // once after the start: is Home Assistant connected, which rooms may this profile see
    hassLoad().then(() => { try { if (currentView === 'overview') { if (hassTileBody && hassTileBody.isConnected) hassTileDraw(); else renderOverview(); } } catch (e) { /* next time */ } });
  }
  return !!hassData && !!hassData.connected && hassSettings().rooms.length > 0;
}

/* ---------- Wall view ---------- */
let hassWallEl = null;
let hassWallTimer = null;
let hassWallClock = null;
let hassWallLock = null;
async function hassWallAwake() {
  if (!hassWallEl || hassWallLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!hassWallEl) { lock.release(); return; }
    hassWallLock = lock;
    lock.addEventListener('release', () => { hassWallLock = null; });
  } catch (e) { /* not allowed right now (battery saver) */ }
}
function hassWallTime() {
  if (!hassWallEl) return;
  const now = new Date();
  hassWallEl.querySelector('.hass-wall-clock').textContent = now.toLocaleTimeString(hassLocale(), { hour: '2-digit', minute: '2-digit' });
  let sub = now.toLocaleDateString(hassLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
  try { if (weatherData && weatherData.temp != null) sub += ' · ' + Math.round(weatherData.temp) + ' °'; } catch (e) { /* no weather */ }
  hassWallEl.querySelector('.hass-wall-date').textContent = sub;
}
function hassWallDraw() {
  if (!hassWallEl || !hassData) return;
  hassHouseUpdate(hassWallEl.querySelector('.hass-wall-house'));
  const html = hassStatusHtml() + hassRingHtml() + hassEnergyCardHtml() + hassScenesHtml(hassSettings().scenes)
    + `<div class="hass-minis">${hassAllFavs(18).filter(x => hassSt(x.id).d !== 'lock').map(x => hassMiniHtml(x.id, x.room, true)).join('')}</div>`;
  const main = hassWallEl.querySelector('.hass-wall-main');
  if (main.dataset.sig !== html) { main.dataset.sig = html; main.innerHTML = html; }
}
function hassWallOpen() {
  if (hassWallEl || !hassData) return;
  hassWallEl = document.createElement('div');
  hassWallEl.className = 'hass-wall';
  hassWallEl.setAttribute('role', 'dialog');
  hassWallEl.setAttribute('aria-label', tk('homeassistant.wall'));
  hassWallEl.innerHTML = `<div class="hass-wall-head"><div><div class="hass-wall-clock"></div><div class="hass-wall-date"></div></div>
    <button type="button" class="hass-wall-close" aria-label="${escapeHtml(tk('common.close'))}">×</button></div>
    <div class="hass-wall-house"></div><div class="hass-wall-main"></div>`;
  document.body.appendChild(hassWallEl);
  hassHouseMount(hassWallEl.querySelector('.hass-wall-house'));
  hassWallEl.querySelector('.hass-wall-close').addEventListener('click', hassWallClose);
  hassWallEl.addEventListener('click', (ev) => {
    const pick = (sel) => ev.target.closest && ev.target.closest(sel);
    let el;
    if ((el = pick('.hass-wall-main [data-hass-toggle]'))) { hassToggle(el.dataset.hassToggle, ''); hassWallDraw(); }
    else if ((el = pick('.hass-wall-main [data-hass-scene]'))) hassScene(el.dataset.hassScene, el);
  });
  hassWallTime();
  hassWallDraw();
  hassWallAwake();
  hassWallClock = setInterval(hassWallTime, 5000);
  hassWallTimer = setInterval(async () => { if (document.visibilityState !== 'visible') return; await hassLoadStates(false); hassWallDraw(); hassWallAwake(); }, HASS_POLL_MS);
}
function hassWallClose() {
  if (!hassWallEl) return;
  clearInterval(hassWallTimer);
  clearInterval(hassWallClock);
  hassWallEl.remove();
  hassWallEl = null;
  try { if (hassWallLock) hassWallLock.release(); } catch (e) { /* already gone */ }
  hassWallLock = null;
  // a profile opened with a PIN on the family dashboard must not stay open behind the wall view
  try { if (isDashboardSession()) { returnToDashboard(); return; } } catch (e) { /* normal device */ }
  hassRender();
}

/* ---------- Somebody rings ---------- */
function hassRingHtml() {
  return hassBell && Date.now() - hassBell < 120000 ? `<button type="button" class="hass-ring" data-hass-ring><span>🔔</span><span>${escapeHtml(tk('homeassistant.bell.ringing'))}</span></button>` : '';
}
function hassOpenBell() { if (hassRoles.bellCam) hassOpenDetail(hassRoles.bellCam, ''); }

/* ---------- Own dashboard of Home Assistant ---------- */
function hassBoardUrl() { const b = hassSettings().board; return b && /^https?:\/\//i.test(b.url || '') ? b.url : ''; }
function hassRenderBoard(head, body) {
  const url = hassBoardUrl();
  const blocked = location.protocol === 'https:' && /^http:/i.test(url);   // browsers never show http inside https
  if (head.dataset.board !== url) {
    head.innerHTML = `<div class="flex items-center justify-between gap-3"><div class="flex items-center gap-2 min-w-0">
      <button type="button" class="hass-back" data-hass-back aria-label="${escapeHtml(tk('homeassistant.back'))}">‹</button>
      <h2 class="font-head text-lg truncate">${escapeHtml(tk('homeassistant.tab.board'))}</h2></div>
      <a class="hass-btn" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tk('homeassistant.board.open'))}</a></div>`;
    head.dataset.board = url;
    if (blocked) body.innerHTML = `<div class="hass-empty"><p>${escapeHtml(tk('homeassistant.board.mixed'))}</p></div>`;
    else {
      const f = document.createElement('iframe');
      f.className = 'hass-frame';
      f.title = tk('homeassistant.tab.board');
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals');
      f.referrerPolicy = 'no-referrer';
      f.src = url;
      body.replaceChildren(f);
    }
  }
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') hassWallAwake(); });

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('homeassistantwall');
