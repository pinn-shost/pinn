/* pinn. add-on "homeassistant" – Dashboard for Home Assistant (js/homeassistant.js, since add-on 1.0.0 / pinn. 1.191.0)
   Classic script, no build step: loaded by pinn. (js/extensions.js) after the page has loaded, together with
   css/homeassistant.css and the texts i18n/homeassistant.<language>.js. It shares the global scope with the files of pinn.
   All globals start with "hass" / "HASS_", classes with "hass-", element ids with "hass".

   Contents:
   - Page "Home Assistant": rooms (cards with up to 3 favourites each), a room with its groups, scenes as big buttons, filter chips
     per kind of device (global or inside a room), long press moves a room or a group.
   - Group switch: "on" as soon as one device is on; switching it off switches every device of the group off. Shutters get
     open / stop / close, locks "lock all"; sensors show an average or "x open".
   - Device window: brightness, temperature, position, volume, vacuum start / pause / back, lock and unlock, camera picture,
     favourite star (3 per room and profile; without favourites the room shows the devices used last).
   - Editors (adults): room (name, symbol, released for children / guests, scenes), group (name, kind, symbol, devices),
     scenes of the start page, rooms from the areas of Home Assistant.
   - Above the rooms (since 2.1.0): the picture of the house and the energy tiles (js/homeassistanthouse.js); settings window, overview
     tile, wall view and own dashboard are in js/homeassistantwall.js. They stand in an own box, so a new value every few seconds
     only changes the picture and not the whole page.
   - Offline: the last known state stays visible (greyed out, from the browser storage), switching waits for the connection.
   The server part (pb_hooks/homeassistant.pb.js + pinn-homeassistant.js) talks to Home Assistant through the smart home
   connection of pinn.; the token never reaches the browser. States are asked every few seconds, only while the page is open. */

const HASS_ID = 'homeassistant';
const HASS_POLL_MS = 4000;
const HASS_CAM_MS = 10000;
const HASS_LONGPRESS_MS = 450;
const HASS_CACHE = 'pinn.hass.2.';   // form of version 2 (English keys); the entries of version 1.x (pinn.hass.<family>) are removed
// kinds of devices (same ids as KINDS in pb_hooks/pinn-homeassistant.js)
const HASS_KINDS = [
  { id: 'light', icon: '💡', toggle: true },
  { id: 'socket', icon: '🔌', toggle: true },
  { id: 'switch', icon: '🔘', toggle: true },
  { id: 'fan', icon: '🌀', toggle: true },
  { id: 'climate', icon: '♨️', toggle: true },
  { id: 'media', icon: '📺', toggle: true },
  { id: 'shutter', icon: '🎚️' },
  { id: 'garage', icon: '🚗' },
  { id: 'lock', icon: '🔐' },
  { id: 'camera', icon: '📷' },
  { id: 'vacuum', icon: '🧹' },
  { id: 'mower', icon: '🌱' },
  { id: 'opening', icon: '🪟' },
  { id: 'motion', icon: '🏃' },
  { id: 'detector', icon: '🔥' },
  { id: 'temperature', icon: '🌡️' },
  { id: 'humidity', icon: '💧' },
  { id: 'sensor', icon: '📟' },
  { id: 'other', icon: '🧩' },
];
// text keys written out in full (the checks of the add-ons only find literal keys)
const HASS_KIND_KEYS = {
  light: 'homeassistant.kind.light', socket: 'homeassistant.kind.socket', switch: 'homeassistant.kind.switch',
  fan: 'homeassistant.kind.fan', climate: 'homeassistant.kind.climate', media: 'homeassistant.kind.media',
  shutter: 'homeassistant.kind.shutter', garage: 'homeassistant.kind.garage', lock: 'homeassistant.kind.lock',
  camera: 'homeassistant.kind.camera', vacuum: 'homeassistant.kind.vacuum', mower: 'homeassistant.kind.mower',
  opening: 'homeassistant.kind.opening', motion: 'homeassistant.kind.motion', detector: 'homeassistant.kind.detector',
  temperature: 'homeassistant.kind.temperature', humidity: 'homeassistant.kind.humidity', sensor: 'homeassistant.kind.sensor',
  other: 'homeassistant.kind.other',
};
const HASS_STATE_KEYS = {
  on: 'homeassistant.st.on', off: 'homeassistant.st.off', open: 'homeassistant.st.open', closed: 'homeassistant.st.closed',
  opening: 'homeassistant.st.opening', closing: 'homeassistant.st.closing', locked: 'homeassistant.st.locked',
  unlocked: 'homeassistant.st.unlocked', jammed: 'homeassistant.st.jammed', unavailable: 'homeassistant.st.unavailable',
  unknown: 'homeassistant.st.unavailable', missing: 'homeassistant.st.unavailable', playing: 'homeassistant.st.playing',
  paused: 'homeassistant.st.paused', idle: 'homeassistant.st.idle', standby: 'homeassistant.st.off',
  cleaning: 'homeassistant.st.cleaning', docked: 'homeassistant.st.docked', returning: 'homeassistant.st.returning',
  mowing: 'homeassistant.st.mowing', error: 'homeassistant.st.error', heat: 'homeassistant.st.heat',
  cool: 'homeassistant.st.cool', heat_cool: 'homeassistant.st.auto', auto: 'homeassistant.st.auto',
};
const HASS_ROOM_ICONS = ['🏠', '🛋️', '🍳', '🍽️', '🛏️', '🧸', '🛁', '🚿', '💻', '📚', '🎮', '🧺', '🚪', '🔧', '🌳', '🚗'];
const HASS_GROUP_ICONS = ['💡', '🔌', '🔘', '🌀', '♨️', '📺', '🎵', '🎚️', '🚗', '🔐', '📷', '🧹', '🌱', '🪟', '🏃', '🔥', '🌡️', '💧', '🌙', '☀️', '🎄', '🪴'];
const HASS_OFF_STATES = ['off', 'closed', 'locked', 'idle', 'standby', 'docked', 'unavailable', 'unknown', 'missing', ''];

let hassData = null;            // answer of /data: { connected, settings, mine, may, restricted }
let hassStates = {};            // entity -> { s, n, d, k, a }
let hassStatesAt = '';          // time of the last state answer (ISO)
let hassOffline = false;        // no answer from the server -> last known state, greyed out
let hassError = '';             // Home Assistant does not answer (server is there)
let hassLoading = false;
let hassRoom = '';              // id of the open room ('' = list of rooms)
let hassFilter = new Set();     // kinds of the filter chips
let hassPollTimer = null;
let hassCamTimer = null;
let hassBusy = {};              // entity -> time until the optimistic state counts
let hassEnts = null;            // all devices of Home Assistant (editors): { entities, areas }
let hassQuietUntil = 0;         // no taps right after a long press
let hassDrag = null;            // long press: { list, el, kind, timer, x, y, on }
let hassCams = {};              // camera entity -> { url, at }
let hassX = {};                 // entities behind the house and the energy figures (adults): entity -> state
let hassRoles = {};             // role -> entity (solar, grid, battery …)
let hassAuto = {};              // role -> entity as detected by the server
let hassPeople = [];            // persons of Home Assistant: [{ n, home }]
let hassBell = 0;               // time of the last ring (ms, 0 = none within two minutes)
let hassBoard = false;          // the own dashboard of Home Assistant is open
let hassBellLink = false;       // opened from the message "the doorbell is ringing"

/* ---------- Helpers ---------- */
function hassKind(id) { return HASS_KINDS.find(k => k.id === id) || HASS_KINDS[HASS_KINDS.length - 1]; }
function hassKindLabel(id) { return tk(HASS_KIND_KEYS[hassKind(id).id]); }
function hassIsToggle(kind) { return !!hassKind(kind).toggle; }
function hassSettings() { return (hassData && hassData.settings) || { rooms: [], scenes: [] }; }
function hassRoomById(id) { return hassSettings().rooms.find(r => r.id === id) || null; }
function hassCanEdit() { return !!(hassData && hassData.may && hassData.may.edit) && !hassOffline; }
function hassLocale() { try { return PINN_I18N.language.locale; } catch (e) { return undefined; } }
function hassNum(v, max) {
  const n = Number(v);
  if (!isFinite(n)) return String(v);
  try { return new Intl.NumberFormat(hassLocale(), { maximumFractionDigits: max === undefined ? 1 : max }).format(n); } catch (e) { return String(n); }
}
function hassSt(id) { return hassStates[id] || hassX[id] || { s: 'missing', n: id, d: String(id).split('.')[0], k: 'other', a: {} }; }
function hassUnavailable(st) { return /^(unavailable|unknown|missing)$/.test(st.s); }
function hassOn(st) {
  if (!st || hassUnavailable(st)) return false;
  return HASS_OFF_STATES.indexOf(st.s) < 0;
}
// "open" for windows, shutters, garage doors and locks
function hassOpen(st) {
  if (!st || hassUnavailable(st)) return false;
  if (st.d === 'lock') return st.s !== 'locked';
  return /^(open|opening|closing|on)$/.test(st.s);
}
// short name inside a room: "Living room ceiling" in "Living room" -> "Ceiling"
function hassShortName(name, room) {
  const n = String(name || '');
  const r = room && room.name ? String(room.name).trim() : '';
  if (r && n.length > r.length + 1 && n.toLowerCase().indexOf(r.toLowerCase() + ' ') === 0) {
    const rest = n.slice(r.length + 1).trim();
    return rest.charAt(0).toLocaleUpperCase() + rest.slice(1);
  }
  return n;
}
function hassStateText(st) {
  if (!st) return '';
  if (hassUnavailable(st)) return tk('homeassistant.st.unavailable');
  if (st.d === 'binary_sensor') {
    if (st.k === 'motion') return st.s === 'on' ? tk('homeassistant.st.motion') : tk('homeassistant.st.clear');
    if (st.k === 'detector') return st.s === 'on' ? tk('homeassistant.st.alarm') : tk('homeassistant.st.clear');
    return st.s === 'on' ? tk('homeassistant.st.open') : tk('homeassistant.st.closed');
  }
  if (st.d === 'sensor') {
    const unit = st.a && st.a.unit_of_measurement ? ' ' + st.a.unit_of_measurement : '';
    return isFinite(Number(st.s)) && st.s !== '' ? hassNum(st.s) + unit : st.s + unit;
  }
  if (st.d === 'climate' && st.a && st.a.current_temperature !== undefined) {
    const mode = HASS_STATE_KEYS[st.s] ? tk(HASS_STATE_KEYS[st.s]) : st.s;
    return mode + ' · ' + hassNum(st.a.current_temperature) + ' °';
  }
  if (st.d === 'light' && st.s === 'on' && st.a && st.a.brightness !== undefined) {
    return tk('homeassistant.st.on') + ' · ' + Math.round(Number(st.a.brightness) / 2.55) + ' %';
  }
  if (st.d === 'cover' && st.a && st.a.current_position !== undefined && /^(open|opening|closing)$/.test(st.s)) {
    return tk(HASS_STATE_KEYS[st.s]) + ' · ' + Math.round(Number(st.a.current_position)) + ' %';
  }
  if (st.d === 'media_player' && st.s === 'playing' && st.a && st.a.media_title) return String(st.a.media_title);
  if (/^(scene|script|button|input_button)$/.test(st.d)) return '';
  return HASS_STATE_KEYS[st.s] ? tk(HASS_STATE_KEYS[st.s]) : st.s;
}
function hassToast(text, err) { try { finShowToast(text, !!err); } catch (e) { /* no toast */ } }
function hassIcon(x, kind) { return (x && x.icon) || hassKind(kind).icon; }
function hassGroupName(g) { return g.name || hassKindLabel(g.kind); }
function hassRoomName(r) { return r.name || tk('homeassistant.room'); }
function hassRoomIcon(r) { return r.icon || '🏠'; }
function hassAllDevices(room) {
  const out = [];
  room.groups.forEach(g => g.devices.forEach(e => { if (out.indexOf(e) < 0) out.push(e); }));
  return out;
}
function hassKindOfEntity(id, group) { return group ? group.kind : (hassSt(id).k || 'other'); }
function hassFindGroup(room, id) { return room ? room.groups.find(g => g.id === id) || null : null; }
function hassGroupOfEntity(room, entity) { return room ? room.groups.find(g => g.devices.indexOf(entity) >= 0) || null : null; }

/* ---------- Loading and the browser storage ---------- */
function hassCacheKey() { return HASS_CACHE + (typeof familyRecordId !== 'undefined' && familyRecordId ? familyRecordId : 'x'); }
function hassCacheWrite() {
  try { localStorage.setItem(hassCacheKey(), JSON.stringify({ d: hassData, s: hassStates, t: hassStatesAt, x: hassX, r: hassRoles, p: hassPeople })); } catch (e) { /* storage full or blocked */ }
}
function hassCacheRead() {
  try {
    const former = 'pinn.hass.' + hassCacheKey().slice(HASS_CACHE.length);
    if (localStorage.getItem(former)) localStorage.removeItem(former);
    const c = JSON.parse(localStorage.getItem(hassCacheKey()) || 'null');
    if (c && c.d) { hassData = c.d; hassStates = c.s || {}; hassStatesAt = c.t || ''; hassX = c.x || {}; hassRoles = c.r || {}; hassPeople = c.p || []; return true; }
  } catch (e) { /* nothing stored */ }
  return false;
}
async function hassJson(url, opts) {
  const res = await apiFetch(url, opts);
  const out = await res.json().catch(() => ({}));
  if (!res.ok || out.error) {
    const err = new Error(out.error || tk('smart.serverNoAnswer'));
    err.status = res.status;
    throw err;
  }
  return out;
}
async function hassPost(url, body) {
  return hassJson(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
}
async function hassLoad() {
  if (hassLoading) return;
  hassLoading = true;
  try {
    hassData = await hassJson('/api/pinn/homeassistant/data');
    hassOffline = false;
    if (hassData.connected) await hassLoadStates(true);
    else hassCacheWrite();
  } catch (e) {
    if (e.status) { hassOffline = false; hassError = e.message; }
    else { hassOffline = true; if (!hassData) hassCacheRead(); }
  }
  hassLoading = false;
  hassRender();
}
async function hassLoadStates(fresh) {
  if (!hassData || !hassData.connected) return;
  try {
    const out = await hassJson('/api/pinn/homeassistant/states' + (fresh ? '?fresh=1' : ''));
    const now = Date.now();
    Object.keys(out.e || {}).forEach(id => {
      // keep the optimistic state for a moment after switching (Home Assistant needs a second)
      if (hassBusy[id] && hassBusy[id].until > now && out.e[id].s !== hassBusy[id].s) out.e[id] = Object.assign({}, out.e[id], { s: hassBusy[id].s });
    });
    hassStates = out.e || {};
    hassX = out.x || {};
    hassRoles = out.roles || {};
    hassAuto = out.auto || {};
    hassPeople = out.people || [];
    hassBell = Number(out.bell) || 0;
    hassStatesAt = out.time || '';
    hassError = '';
    hassOffline = false;
    hassCacheWrite();
  } catch (e) {
    if (e.status) hassError = e.message;
    else hassOffline = true;
  }
}
function hassVisible() { return typeof currentView !== 'undefined' && currentView === HASS_ID && document.visibilityState === 'visible'; }
// The server sends the entities in changing order: compare them sorted, otherwise every answer would redraw the whole page
function hassSignature() { return Object.keys(hassStates).sort().map(id => id + JSON.stringify(Object.entries(hassStates[id]).map(([k, v]) => (k === 'a' ? Object.entries(v).sort() : [k, v])).sort())).join() + hassOffline + hassError; }
async function hassTick() {
  if (!hassVisible() || hassDrag || !hassData) return;
  const before = hassSignature();
  await hassLoadStates(false);
  if (before !== hassSignature()) hassRender();
  else hassRenderHouse();
}
function hassStartPolling() {
  hassStopPolling();
  hassPollTimer = setInterval(hassTick, HASS_POLL_MS);
  hassCamTimer = setInterval(() => { if (hassVisible()) hassLoadCameras(false); }, HASS_CAM_MS);
}
function hassStopPolling() {
  if (hassPollTimer) clearInterval(hassPollTimer);
  if (hassCamTimer) clearInterval(hassCamTimer);
  hassPollTimer = null;
  hassCamTimer = null;
}

/* ---------- Switching ---------- */
async function hassAction(entities, action, value, roomId, optimistic) {
  if (hassOffline) { hassToast(tk('homeassistant.offline'), true); return false; }
  const list = (entities || []).filter(Boolean);
  if (!list.length) return false;
  const until = Date.now() + 3500;
  if (optimistic) list.forEach(id => { if (hassStates[id]) { hassBusy[id] = { s: optimistic, until }; hassStates[id] = Object.assign({}, hassStates[id], { s: optimistic }); } });
  hassRender();
  try {
    await hassPost('/api/pinn/homeassistant/switch', { devices: list, action, value, room: roomId || '' });
  } catch (e) {
    list.forEach(id => { delete hassBusy[id]; });
    hassToast(tk('homeassistant.actionFailed', { error: e.message }), true);
    await hassLoadStates(true);
    hassRender();
    return false;
  }
  // remember "last used" locally right away (the server does the same)
  if (roomId && list.length === 1 && hassData && hassData.mine && action !== 'start') {
    const last = (hassData.mine.last[roomId] || []).filter(x => x !== list[0]);
    hassData.mine.last[roomId] = [list[0]].concat(last).slice(0, 3);
  }
  setTimeout(async () => { await hassLoadStates(true); hassRender(); }, 900);
  setTimeout(async () => { await hassLoadStates(true); list.forEach(id => { delete hassBusy[id]; }); hassRender(); }, 3600);
  return true;
}
function hassToggle(entity, roomId) {
  const st = hassSt(entity);
  if (hassUnavailable(st)) { hassToast(tk('homeassistant.st.unavailable'), true); return; }
  const on = hassOn(st);
  hassAction([entity], on ? 'off' : 'on', undefined, roomId, on ? 'off' : 'on');
}
function hassGroupSwitch(room, group) {
  const ids = group.devices.filter(id => !hassUnavailable(hassSt(id)));
  const anyOn = ids.some(id => hassOn(hassSt(id)));
  hassAction(ids, anyOn ? 'off' : 'on', undefined, '', anyOn ? 'off' : 'on');
}

/* ---------- Summaries ---------- */
function hassGroupSummary(group) {
  const ids = group.devices;
  const sts = ids.map(hassSt);
  const live = sts.filter(st => !hassUnavailable(st));
  if (ids.length && !live.length) return { text: tk('homeassistant.st.unavailable'), lvl: 'off' };
  const kind = group.kind;
  if (kind === 'climate') {
    const temps = live.map(st => Number(st.a && st.a.current_temperature)).filter(v => isFinite(v) && v !== 0);
    const avg = temps.length ? hassNum(temps.reduce((a, b) => a + b, 0) / temps.length) + ' °' : '';
    const on = live.filter(hassOn);
    const mode = on.length === 1 && live.length === 1 ? hassStateText(on[0]).split(' · ')[0] : on.length ? tk('homeassistant.sum.onOf', { on: on.length, n: live.length }) : tk('homeassistant.sum.allOff');
    return { text: avg ? (temps.length > 1 ? tk('homeassistant.sum.avg', { value: avg }) : avg) + ' · ' + mode : mode, lvl: on.length ? 'on' : '' };
  }
  if (hassIsToggle(kind)) {
    const on = live.filter(hassOn).length;
    if (!on) return { text: tk('homeassistant.sum.allOff'), lvl: '' };
    if (on === live.length) return { text: live.length > 1 ? tk('homeassistant.sum.allOn') : tk('homeassistant.st.on'), lvl: 'on' };
    return { text: tk('homeassistant.sum.onOf', { on: on, n: live.length }), lvl: 'on' };
  }
  if (kind === 'shutter' || kind === 'garage' || kind === 'opening') {
    const open = live.filter(hassOpen).length;
    return open ? { text: tk('homeassistant.sum.open', { n: open }), lvl: 'warn' } : { text: tk('homeassistant.sum.allClosed'), lvl: 'ok' };
  }
  if (kind === 'lock') {
    const open = live.filter(hassOpen).length;
    return open ? { text: tk('homeassistant.sum.unlocked', { n: open }), lvl: 'warn' } : { text: tk('homeassistant.sum.allLocked'), lvl: 'ok' };
  }
  if (kind === 'motion') {
    const act = live.filter(st => st.s === 'on');
    return act.length ? { text: tk('homeassistant.sum.motion', { names: act.map(st => st.n).join(', ') }), lvl: 'info' } : { text: tk('homeassistant.sum.noMotion'), lvl: '' };
  }
  if (kind === 'detector') {
    const act = live.filter(st => st.s === 'on');
    return act.length ? { text: tk('homeassistant.sum.alarm', { names: act.map(st => st.n).join(', ') }), lvl: 'alarm' } : { text: tk('homeassistant.sum.calm'), lvl: 'ok' };
  }
  if (kind === 'temperature' || kind === 'humidity') {
    const nums = live.map(st => Number(st.s)).filter(v => isFinite(v));
    if (!nums.length) return { text: '–', lvl: '' };
    const unit = (live[0].a && live[0].a.unit_of_measurement) || (kind === 'humidity' ? '%' : '°');
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    if (nums.length === 1) return { text: hassNum(avg) + ' ' + unit, lvl: '' };
    return { text: tk('homeassistant.sum.avg', { value: hassNum(avg) + ' ' + unit }) + ' · ' + tk('homeassistant.sum.range', { min: hassNum(Math.min.apply(null, nums)), max: hassNum(Math.max.apply(null, nums)) }), lvl: '' };
  }
  if (kind === 'vacuum' || kind === 'mower') {
    const busy = live.filter(st => /^(cleaning|mowing|returning)$/.test(st.s));
    if (busy.length) return { text: busy.map(st => st.n + ': ' + hassStateText(st)).join(' · '), lvl: 'on' };
    if (live.some(st => st.s === 'error')) return { text: tk('homeassistant.st.error'), lvl: 'alarm' };
  }
  return { text: tk('homeassistant.devicesCount', { n: ids.length }), lvl: '' };
}
// filter: kinds of the chips (empty = everything)
function hassPassFilter(kind) { return !hassFilter.size || hassFilter.has(kind); }

/* ---------- Favourites ---------- */
function hassFavsOf(room) {
  const mine = (hassData && hassData.mine) || { fav: {}, last: {} };
  const all = hassAllDevices(room);
  const fav = (mine.fav[room.id] || []).filter(id => all.indexOf(id) >= 0);
  if (fav.length) return { list: fav.slice(0, 3), mode: 'fav' };
  // without favourites: the devices used last, filled up with switchable devices of the room
  const list = (mine.last[room.id] || []).filter(id => all.indexOf(id) >= 0).slice(0, 3);
  const mode = list.length ? 'last' : 'auto';
  room.groups.forEach(g => { if (hassIsToggle(g.kind)) g.devices.forEach(id => { if (list.length < 3 && list.indexOf(id) < 0 && !hassUnavailable(hassSt(id))) list.push(id); }); });
  return { list, mode };
}
async function hassSetFav(room, entity, on) {
  const mine = hassData.mine;
  let list = (mine.fav[room.id] || []).filter(x => x !== entity);
  if (on) {
    if (list.length >= 3) { hassToast(tk('homeassistant.favMax'), true); return false; }
    list = list.concat([entity]);
  }
  try {
    const out = await hassPost('/api/pinn/homeassistant/favorites', { room: room.id, devices: list });
    mine.fav = out.fav || {};
    hassCacheWrite();
    hassRender();
    return true;
  } catch (e) {
    hassToast(tk('homeassistant.saveFailed', { error: e.message }), true);
    return false;
  }
}

/* ---------- Drawing ---------- */
function hassRoot() {
  const sec = window.pinnAddon && pinnAddon.section ? pinnAddon.section(HASS_ID) : null;
  if (!sec) return null;
  let root = sec.querySelector('.hass-root');
  if (!root) {
    sec.innerHTML = `<div class="hass-root h-full flex flex-col min-h-0">
      <div class="hass-head px-4 sm:px-6 pt-4 pb-3 border-b border-ink/10 shrink-0"></div>
      <div class="hass-scroll flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5"><div class="hass-top"><div class="hass-top-house"></div><div class="hass-top-more"></div></div><div class="hass-main"></div></div>
    </div>`;
    root = sec.querySelector('.hass-root');
    hassWire(root);
  }
  return root;
}
function hassSwitchHtml(on, attrs, label) {
  return `<button type="button" class="hass-sw${on ? ' on' : ''}" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${escapeHtml(label || '')}" ${attrs}><i></i></button>`;
}
function hassChipsHtml(kinds) {
  if (kinds.length < 2 && !hassFilter.size) return '';
  return kinds.map(k => {
    const active = hassFilter.has(k);
    const dim = hassFilter.size && !active;
    return `<button type="button" class="hass-chip${active ? ' active' : ''}${dim ? ' dim' : ''}" data-hass-chip="${k}"><span class="hass-chip-ico">${hassKind(k).icon}</span><span>${escapeHtml(hassKindLabel(k))}</span></button>`;
  }).join('');
}
function hassKindsIn(rooms) {
  const set = new Set();
  rooms.forEach(r => r.groups.forEach(g => { if (g.devices.length) set.add(g.kind); }));
  return HASS_KINDS.map(k => k.id).filter(k => set.has(k));
}
function hassStatusHtml() {
  if (hassOffline) return `<div class="hass-note warn">📡 ${escapeHtml(tk('homeassistant.offline'))}${hassStatesAt ? ' · ' + escapeHtml(hassTime(hassStatesAt)) : ''}</div>`;
  if (hassError) return `<div class="hass-note warn">⚠️ ${escapeHtml(tk('homeassistant.haUnreachable', { error: hassError }))}</div>`;
  return '';
}
function hassTime(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : tk('homeassistant.asOf', { time: d.toLocaleTimeString(hassLocale(), { hour: '2-digit', minute: '2-digit' }) });
}
function hassScenesHtml(list) {
  const ids = (list || []).filter(Boolean);
  if (!ids.length) return '';
  return `<div class="hass-scenes">${ids.map(id => {
    const st = hassSt(id);
    return `<button type="button" class="hass-scene${hassUnavailable(st) ? ' is-off' : ''}" data-hass-scene="${escapeHtml(id)}"><span class="hass-scene-ico">✨</span><span class="hass-scene-name">${escapeHtml(st.n)}</span></button>`;
  }).join('')}</div>`;
}
// withRoom: name of the room in the second line (lists over several rooms: overview tile, wall view)
function hassMiniHtml(entity, room, withRoom) {
  const st = hassSt(entity);
  const group = hassGroupOfEntity(room, entity);
  const kind = hassKindOfEntity(entity, group);
  const toggle = hassIsToggle(kind);
  const on = toggle ? hassOn(st) : (kind === 'lock' || kind === 'opening' || kind === 'shutter' || kind === 'garage') ? hassOpen(st) : false;
  const attr = toggle ? `data-hass-toggle="${escapeHtml(entity)}"` : `data-hass-detail="${escapeHtml(entity)}"`;
  return `<button type="button" class="hass-mini${on ? ' on' : ''}${hassUnavailable(st) ? ' is-off' : ''}" ${attr} data-hass-room="${escapeHtml(room.id)}">
    <span class="hass-mini-ico">${hassKind(kind).icon}</span>
    <span class="hass-mini-txt"><span class="hass-mini-name">${escapeHtml(hassShortName(st.n, room))}</span><span class="hass-mini-st">${escapeHtml(hassStateText(st) + (withRoom ? ' · ' + hassRoomName(room) : ''))}</span></span>
  </button>`;
}

function hassRender() {
  const root = hassRoot();
  if (!root) return;
  const head = root.querySelector('.hass-head');
  let body = root.querySelector('.hass-scroll');
  const page = body;
  body = page.querySelector('.hass-main');
  root.classList.toggle('hass-is-offline', hassOffline);
  if (hassBoard && (!hassData || !hassBoardUrl())) hassBoard = false;
  page.querySelector('.hass-top').classList.toggle('hidden', hassBoard || !!hassRoom);
  if (hassBoard) { hassRenderBoard(head, body); return; }
  delete head.dataset.board;
  if (!hassData) {
    head.innerHTML = `<h2 class="font-head text-lg">${escapeHtml(tk('homeassistant.title'))}</h2>`;
    body.innerHTML = hassOffline ? hassStatusHtml() : `<p class="text-sm text-ink/50">${escapeHtml(tk('common.loading'))}</p>`;
    return;
  }
  const room = hassRoom ? hassRoomById(hassRoom) : null;
  if (hassRoom && !room) hassRoom = '';
  if (room) hassRenderRoom(head, body, room);
  else hassRenderHome(head, body);
  hassRenderHouse();
  hassLoadCameras(false);
  if (hassBellLink && hassRoles.bellCam) { hassBellLink = false; hassOpenBell(); }
}
// Picture of the house, ring and energy tiles above the rooms: drawn once, afterwards only updated
function hassRenderHouse() {
  const root = hassRoot();
  const top = root && root.querySelector('.hass-top');
  if (!top || !hassData) return;
  const S = hassSettings();
  const show = hassData.connected && !hassRoom && !hassBoard && !hassFilter.size && S.rooms.length > 0;
  const pic = top.querySelector('.hass-top-house');
  const withHouse = show && !(S.house && S.house.show === false);
  pic.classList.toggle('hidden', !withHouse);
  if (withHouse) { hassHouseMount(pic); hassHouseUpdate(pic); }
  const html = show ? hassRingHtml() + hassEnergyCardHtml() : '';
  const more = top.querySelector('.hass-top-more');
  if (more.dataset.sig !== html) { more.dataset.sig = html; more.innerHTML = html; }
}

function hassRenderHome(head, body) {
  const S = hassSettings();
  const edit = hassCanEdit();
  const kinds = hassKindsIn(S.rooms);
  head.innerHTML = `<div class="flex items-center justify-between gap-3">
      <h2 class="font-head text-lg truncate">${escapeHtml(tk('homeassistant.title'))}</h2>
      <div class="flex items-center gap-2 shrink-0">
        ${hassData.connected && S.rooms.length ? `<button type="button" class="hass-btn" data-hass-wall title="${escapeHtml(tk('homeassistant.wall'))}" aria-label="${escapeHtml(tk('homeassistant.wall'))}">⛶</button>` : ''}
        ${edit && hassData.connected ? `<button type="button" class="hass-btn" data-hass-settings title="${escapeHtml(tk('homeassistant.settings'))}" aria-label="${escapeHtml(tk('homeassistant.settings'))}">⚙️</button>
        <button type="button" class="hass-btn" data-hass-edit-scenes title="${escapeHtml(tk('homeassistant.scenesEdit'))}">✨</button>
        <button type="button" class="hass-btn primary" data-hass-add-room>${escapeHtml(tk('homeassistant.addRoom'))}</button>` : ''}
      </div>
    </div>
    ${kinds.length ? `<div class="hass-chips mt-3">${hassChipsHtml(kinds)}</div>` : ''}`;
  let html = hassStatusHtml();
  if (!hassData.connected) {
    html += `<div class="hass-empty"><div class="hass-empty-ico">🏠</div><h3 class="font-head text-lg">${escapeHtml(tk('homeassistant.notConnected'))}</h3>
      ${hassData.may && hassData.may.edit
    ? `<p>${escapeHtml(tk('homeassistant.connectHint'))}</p><button type="button" class="hass-btn primary" data-hass-connect>${escapeHtml(tk('homeassistant.connect'))}</button>`
    : `<p>${escapeHtml(tk('homeassistant.askAdult'))}</p>`}</div>`;
    body.innerHTML = html;
    return;
  }
  html += hassScenesHtml(S.scenes);
  if (hassBoardUrl() && !hassFilter.size) html += `<button type="button" class="hass-btn mb-4" data-hass-board>🖥️ ${escapeHtml(tk('homeassistant.tab.board'))}</button>`;
  if (!S.rooms.length) {
    html += hassData.restricted
      ? `<div class="hass-empty"><div class="hass-empty-ico">🔒</div><p>${escapeHtml(tk('homeassistant.noRooms'))}</p></div>`
      : `<div class="hass-empty"><div class="hass-empty-ico">🏡</div><h3 class="font-head text-lg">${escapeHtml(tk('homeassistant.emptyTitle'))}</h3>
        <p>${escapeHtml(tk('homeassistant.emptyText'))}</p>
        <div class="flex flex-wrap gap-2 justify-center">
          <button type="button" class="hass-btn primary" data-hass-import>${escapeHtml(tk('homeassistant.importAreas'))}</button>
          <button type="button" class="hass-btn" data-hass-add-room>${escapeHtml(tk('homeassistant.addRoom'))}</button>
        </div></div>`;
    body.innerHTML = html;
    return;
  }
  if (hassFilter.size) {
    // filter on the start page: matching devices of every room
    let any = false;
    S.rooms.forEach(r => {
      const devs = [];
      r.groups.forEach(g => { if (hassPassFilter(g.kind)) g.devices.forEach(id => { if (devs.indexOf(id) < 0) devs.push(id); }); });
      if (!devs.length) return;
      any = true;
      html += `<section class="hass-fsec"><button type="button" class="hass-fsec-head" data-hass-open-room="${escapeHtml(r.id)}"><span>${hassRoomIcon(r)}</span><span>${escapeHtml(hassRoomName(r))}</span><span class="hass-arrow">›</span></button>
        <div class="hass-minis">${devs.map(id => hassMiniHtml(id, r)).join('')}</div></section>`;
    });
    if (!any) html += `<p class="hass-hint">${escapeHtml(tk('homeassistant.filterNone'))}</p>`;
    body.innerHTML = html;
    return;
  }
  html += `<div class="hass-rooms" data-hass-sort="rooms">${S.rooms.map(r => {
    const favs = hassFavsOf(r);
    const lightsOn = r.groups.filter(g => hassIsToggle(g.kind)).reduce((n, g) => n + g.devices.filter(id => hassOn(hassSt(id))).length, 0);
    const alarm = r.groups.some(g => g.kind === 'detector' && g.devices.some(id => hassSt(id).s === 'on'));
    const open = r.groups.filter(g => g.kind === 'opening' || g.kind === 'garage' || g.kind === 'lock')
      .reduce((n, g) => n + g.devices.filter(id => hassOpen(hassSt(id))).length, 0);
    const badges = [];
    if (alarm) badges.push(`<span class="hass-badge alarm">🔥</span>`);
    if (lightsOn) badges.push(`<span class="hass-badge on">${escapeHtml(tk('homeassistant.sum.onCount', { n: lightsOn }))}</span>`);
    if (open) badges.push(`<span class="hass-badge warn">${escapeHtml(tk('homeassistant.sum.open', { n: open }))}</span>`);
    return `<div class="hass-room" data-hass-open-room="${escapeHtml(r.id)}" data-id="${escapeHtml(r.id)}" role="button" tabindex="0">
      <div class="hass-room-head"><span class="hass-room-ico">${hassRoomIcon(r)}</span><span class="hass-room-name">${escapeHtml(hassRoomName(r))}</span>
        <span class="hass-room-badges">${badges.join('')}</span><span class="hass-arrow">›</span></div>
      ${favs.list.length ? `<div class="hass-room-favs">${favs.list.map(id => hassMiniHtml(id, r)).join('')}</div>`
    : `<p class="hass-room-sub">${escapeHtml(tk('homeassistant.groupsCount', { n: r.groups.length }))}</p>`}
    </div>`;
  }).join('')}</div>`;
  if (S.rooms.length > 1 && hassCanEdit()) html += `<p class="hass-hint">${escapeHtml(tk('homeassistant.moveHint'))}</p>`;
  body.innerHTML = html;
}

function hassRenderRoom(head, body, room) {
  const edit = hassCanEdit();
  const kinds = hassKindsIn([room]);
  head.innerHTML = `<div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-2 min-w-0">
        <button type="button" class="hass-back" data-hass-back aria-label="${escapeHtml(tk('homeassistant.back'))}">‹</button>
        <h2 class="font-head text-lg truncate"><span class="mr-1">${hassRoomIcon(room)}</span>${escapeHtml(hassRoomName(room))}</h2>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        ${edit ? `<button type="button" class="hass-btn" data-hass-edit-room="${escapeHtml(room.id)}" aria-label="${escapeHtml(tk('homeassistant.editRoom'))}">✎</button>
        <button type="button" class="hass-btn primary" data-hass-add-group>${escapeHtml(tk('homeassistant.addGroup'))}</button>` : ''}
      </div>
    </div>
    ${kinds.length ? `<div class="hass-chips mt-3">${hassChipsHtml(kinds)}</div>` : ''}`;
  let html = hassStatusHtml();
  html += hassScenesHtml(room.scenes);
  const favs = hassFavsOf(room);
  if (favs.list.length && !hassFilter.size) {
    html += `<div class="hass-favs"><div class="hass-lbl">${escapeHtml(favs.mode === 'fav' ? tk('homeassistant.favorites') : tk('homeassistant.lastUsed'))}</div>
      <div class="hass-room-favs">${favs.list.map(id => hassMiniHtml(id, room)).join('')}</div></div>`;
  }
  const groups = room.groups.filter(g => hassPassFilter(g.kind));
  if (!room.groups.length) {
    html += `<div class="hass-empty"><div class="hass-empty-ico">${hassRoomIcon(room)}</div><p>${escapeHtml(edit ? tk('homeassistant.noGroupsYet') : tk('homeassistant.noGroups'))}</p>
      ${edit ? `<button type="button" class="hass-btn primary" data-hass-add-group>${escapeHtml(tk('homeassistant.addGroup'))}</button>` : ''}</div>`;
  } else if (!groups.length) {
    html += `<p class="hass-hint">${escapeHtml(tk('homeassistant.filterNone'))}</p>`;
  } else {
    html += `<div class="hass-groups" data-hass-sort="groups">${groups.map(g => hassGroupHtml(room, g, edit)).join('')}</div>`;
    if (groups.length > 1 && edit && !hassFilter.size) html += `<p class="hass-hint">${escapeHtml(tk('homeassistant.moveHint'))}</p>`;
  }
  body.innerHTML = html;
}

function hassGroupHtml(room, g, edit) {
  const sum = hassGroupSummary(g);
  let ctrl = '';
  const live = g.devices.filter(id => !hassUnavailable(hassSt(id)));
  if (hassIsToggle(g.kind) && live.length) {
    const anyOn = live.some(id => hassOn(hassSt(id)));
    ctrl = hassSwitchHtml(anyOn, `data-hass-group-sw="${escapeHtml(g.id)}"`, hassGroupName(g));
  } else if ((g.kind === 'shutter' || g.kind === 'garage') && live.length) {
    ctrl = `<div class="hass-seg">
      <button type="button" data-hass-group-act="open" data-group="${escapeHtml(g.id)}" aria-label="${escapeHtml(tk('homeassistant.up'))}">▲</button>
      <button type="button" data-hass-group-act="stop" data-group="${escapeHtml(g.id)}" aria-label="${escapeHtml(tk('homeassistant.stop'))}">■</button>
      <button type="button" data-hass-group-act="close" data-group="${escapeHtml(g.id)}" aria-label="${escapeHtml(tk('homeassistant.down'))}">▼</button></div>`;
  } else if (g.kind === 'lock' && live.some(id => hassOpen(hassSt(id)))) {
    ctrl = `<button type="button" class="hass-btn small" data-hass-group-act="lock" data-group="${escapeHtml(g.id)}">${escapeHtml(tk('homeassistant.lockAll'))}</button>`;
  }
  let inner;
  if (g.kind === 'camera') {
    inner = `<div class="hass-cams">${g.devices.map(id => {
      const st = hassSt(id);
      const cam = hassCams[id];
      return `<button type="button" class="hass-cam" data-hass-detail="${escapeHtml(id)}" data-cam="${escapeHtml(id)}">
        ${cam && cam.url ? `<img src="${escapeHtml(cam.url)}" alt="" />` : `<span class="hass-cam-ph">📷</span>`}
        <span class="hass-cam-name">${escapeHtml(hassShortName(st.n, room))}</span></button>`;
    }).join('')}</div>`;
  } else {
    inner = `<div class="hass-devs">${g.devices.map(id => hassDeviceRowHtml(room, g, id)).join('')}</div>`;
  }
  return `<div class="hass-group lvl-${sum.lvl || 'none'}" data-id="${escapeHtml(g.id)}">
    <div class="hass-group-head">
      <span class="hass-group-ico">${hassIcon(g, g.kind)}</span>
      <div class="hass-group-txt"><div class="hass-group-name">${escapeHtml(hassGroupName(g))}${edit ? ` <button type="button" class="hass-edit" data-hass-edit-group="${escapeHtml(g.id)}" aria-label="${escapeHtml(tk('homeassistant.editGroup'))}">✎</button>` : ''}</div>
        <div class="hass-group-sum">${escapeHtml(sum.text)}</div></div>
      <div class="hass-group-ctrl">${ctrl}</div>
    </div>
    ${g.devices.length ? inner : `<p class="hass-hint">${escapeHtml(tk('homeassistant.noDevices'))}</p>`}
  </div>`;
}
function hassDeviceRowHtml(room, g, id) {
  const st = hassSt(id);
  const off = hassUnavailable(st);
  const toggle = hassIsToggle(g.kind);
  const on = toggle ? hassOn(st) : false;
  const warn = (g.kind === 'opening' || g.kind === 'shutter' || g.kind === 'garage' || g.kind === 'lock') && hassOpen(st);
  const alarm = g.kind === 'detector' && st.s === 'on';
  return `<div class="hass-dev${on ? ' on' : ''}${off ? ' is-off' : ''}${warn ? ' warn' : ''}${alarm ? ' alarm' : ''}">
    <button type="button" class="hass-dev-main" data-hass-detail="${escapeHtml(id)}">
      <span class="hass-dev-name">${escapeHtml(hassShortName(st.n, room))}</span>
      <span class="hass-dev-st">${escapeHtml(hassStateText(st))}</span>
    </button>
    ${toggle && !off ? hassSwitchHtml(on, `data-hass-toggle="${escapeHtml(id)}" data-hass-room="${escapeHtml(room.id)}"`, st.n) : ''}
  </div>`;
}

/* ---------- Camera pictures (through the server, the token stays there) ---------- */
async function hassLoadCameras(force) {
  const root = hassRoot();
  if (!root || hassOffline || !hassVisible()) return;
  const imgs = Array.from(root.querySelectorAll('[data-cam]'));
  const modalCam = document.querySelector('#fzModal:not(.hidden) [data-hass-cam-big]');
  const ids = Array.from(new Set(imgs.map(b => b.dataset.cam).concat(modalCam ? [modalCam.dataset.hassCamBig] : [])));
  for (const id of ids) {
    const c = hassCams[id];
    if (!force && c && c.at > Date.now() - HASS_CAM_MS + 500) continue;
    try {
      const res = await apiFetch('/api/pinn/homeassistant/camera?entity=' + encodeURIComponent(id));
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!/^image\//.test(blob.type || '')) continue;
      const url = URL.createObjectURL(blob);
      if (c && c.url) { try { URL.revokeObjectURL(c.url); } catch (e) { /* ignore */ } }
      hassCams[id] = { url, at: Date.now() };
      document.querySelectorAll('[data-cam="' + CSS.escape(id) + '"], [data-hass-cam-big="' + CSS.escape(id) + '"]').forEach(el => {
        let img = el.querySelector('img');
        if (!img) {
          const ph = el.querySelector('.hass-cam-ph');
          if (ph) ph.remove();
          img = document.createElement('img');
          img.alt = '';
          el.insertBefore(img, el.firstChild);
        }
        img.src = url;
      });
    } catch (e) { /* next time */ }
  }
}

/* ---------- Taps ---------- */
function hassWire(root) {
  root.addEventListener('click', (ev) => {
    if (Date.now() < hassQuietUntil) { ev.preventDefault(); ev.stopPropagation(); return; }
    const t = ev.target;
    const pick = (sel) => t.closest ? t.closest(sel) : null;
    let el;
    if ((el = pick('[data-hass-chip]'))) {
      const k = el.dataset.hassChip;
      if (hassFilter.has(k)) hassFilter.delete(k); else hassFilter.add(k);
      hassRender();
      return;
    }
    if ((el = pick('[data-hass-toggle]'))) { hassToggle(el.dataset.hassToggle, el.dataset.hassRoom || ''); return; }
    if ((el = pick('[data-hass-scene]'))) { hassScene(el.dataset.hassScene, el); return; }
    if ((el = pick('[data-hass-group-sw]'))) {
      const room = hassRoomById(hassRoom);
      const g = hassFindGroup(room, el.dataset.hassGroupSw);
      if (g) hassGroupSwitch(room, g);
      return;
    }
    if ((el = pick('[data-hass-group-act]'))) {
      const room = hassRoomById(hassRoom);
      const g = hassFindGroup(room, el.dataset.group);
      if (!g) return;
      const act = el.dataset.hassGroupAct;
      if (act === 'lock' && !confirm(tk('homeassistant.lockConfirm', { name: hassGroupName(g) }))) return;
      const opt = act === 'open' ? 'opening' : act === 'close' ? 'closing' : act === 'lock' ? 'locked' : undefined;
      hassAction(g.devices.filter(id => !hassUnavailable(hassSt(id))), act, undefined, '', opt);
      return;
    }
    if ((el = pick('[data-hass-edit-group]'))) { hassOpenGroupEditor(hassRoomById(hassRoom), el.dataset.hassEditGroup); return; }
    if ((el = pick('[data-hass-detail]'))) { hassOpenDetail(el.dataset.hassDetail, hassRoom || (el.dataset.hassRoom || '')); return; }
    if ((el = pick('[data-hass-back]'))) { hassOpenRoom(''); return; }
    if ((el = pick('[data-hass-wall]'))) { hassWallOpen(); return; }
    if ((el = pick('[data-hass-settings]'))) { hassOpenSettings(''); return; }
    if ((el = pick('[data-hass-ring]'))) { hassOpenBell(); return; }
    if ((el = pick('[data-hass-board]'))) { hassBoard = true; hassRender(); return; }
    if ((el = pick('[data-hass-add-room]'))) { hassOpenRoomEditor(null); return; }
    if ((el = pick('[data-hass-edit-room]'))) { hassOpenRoomEditor(hassRoomById(el.dataset.hassEditRoom)); return; }
    if ((el = pick('[data-hass-add-group]'))) { hassOpenGroupEditor(hassRoomById(hassRoom), ''); return; }
    if ((el = pick('[data-hass-edit-scenes]'))) { hassOpenScenesEditor(); return; }
    if ((el = pick('[data-hass-import]'))) { hassImportAreas(); return; }
    if ((el = pick('[data-hass-connect]'))) { try { openSmartHomeModal('ha'); } catch (e) { /* smart home not loaded */ } return; }
    if ((el = pick('[data-hass-open-room]'))) { hassOpenRoom(el.dataset.hassOpenRoom); return; }
  });
  root.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const el = ev.target.closest && ev.target.closest('.hass-room[data-hass-open-room]');
    if (el && ev.target === el) { ev.preventDefault(); hassOpenRoom(el.dataset.hassOpenRoom); }
  });
  hassWireSort(root);
}
function hassOpenRoom(id) {
  hassRoom = id || '';
  hassBoard = false;
  hassFilter.clear();
  hassRender();
  const sc = hassRoot() && hassRoot().querySelector('.hass-scroll');
  if (sc) sc.scrollTop = 0;
}
async function hassScene(id, btn) {
  if (btn) { btn.classList.add('is-run'); setTimeout(() => btn.classList.remove('is-run'), 900); }
  const ok = await hassAction([id], 'start', undefined, '', undefined);
  if (ok) hassToast(tk('homeassistant.sceneDone', { name: hassSt(id).n }));
}

/* ---------- Long press moves a room or a group ---------- */
function hassWireSort(root) {
  const cancelPress = () => { if (hassDrag && !hassDrag.on) { clearTimeout(hassDrag.timer); hassDrag = null; } };
  root.addEventListener('pointerdown', (ev) => {
    if (!hassCanEdit() || hassFilter.size || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const item = ev.target.closest && ev.target.closest('[data-hass-sort] > [data-id]');
    if (!item) return;
    if (ev.target.closest('input, select, textarea')) return;
    const list = item.parentElement;
    if (list.children.length < 2) return;
    hassDrag = { list, el: item, kind: list.dataset.hassSort, x: ev.clientX, y: ev.clientY, on: false, pid: ev.pointerId };
    hassDrag.timer = setTimeout(() => {
      if (!hassDrag || hassDrag.el !== item) return;
      hassDrag.on = true;
      item.classList.add('hass-lift');
      list.classList.add('hass-sorting');
      try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) { /* no vibration */ }
    }, HASS_LONGPRESS_MS);
  });
  root.addEventListener('pointermove', (ev) => {
    if (!hassDrag || ev.pointerId !== hassDrag.pid) return;
    if (!hassDrag.on) {
      if (Math.abs(ev.clientX - hassDrag.x) > 8 || Math.abs(ev.clientY - hassDrag.y) > 8) cancelPress();
      return;
    }
    ev.preventDefault();
    const d = hassDrag;
    d.el.style.pointerEvents = 'none';
    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    d.el.style.pointerEvents = '';
    const target = under && under.closest ? under.closest('[data-hass-sort] > [data-id]') : null;
    if (target && target !== d.el && target.parentElement === d.list) {
      const items = Array.from(d.list.children);
      const from = items.indexOf(d.el), to = items.indexOf(target);
      d.list.insertBefore(d.el, from < to ? target.nextSibling : target);
    }
    // scroll the page when the finger reaches the edge
    const sc = d.list.closest('.hass-scroll');
    if (sc) {
      const r = sc.getBoundingClientRect();
      if (ev.clientY < r.top + 50) sc.scrollTop -= 12;
      else if (ev.clientY > r.bottom - 50) sc.scrollTop += 12;
    }
  });
  const finish = (ev) => {
    if (!hassDrag || (ev && ev.pointerId !== hassDrag.pid)) return;
    const d = hassDrag;
    clearTimeout(d.timer);
    hassDrag = null;
    if (!d.on) return;
    hassQuietUntil = Date.now() + 400;
    d.el.classList.remove('hass-lift');
    d.list.classList.remove('hass-sorting');
    const order = Array.from(d.list.children).map(x => x.dataset.id).filter(Boolean);
    hassApplyOrder(d.kind, order);
  };
  root.addEventListener('pointerup', finish);
  root.addEventListener('pointercancel', (ev) => { if (hassDrag && !hassDrag.on) cancelPress(); else finish(ev); });
  // no scrolling and no context menu while a card is lifted
  root.addEventListener('touchmove', (ev) => { if (hassDrag && hassDrag.on) ev.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', (ev) => { if (hassDrag) ev.preventDefault(); });
}
function hassApplyOrder(kind, order) {
  const S = hassSettings();
  const sortBy = (arr) => arr.slice().sort((a, b) => {
    const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
  if (kind === 'rooms') S.rooms = sortBy(S.rooms);
  else if (kind === 'groups') {
    const room = hassRoomById(hassRoom);
    if (room) room.groups = sortBy(room.groups);
  }
  hassSave();
}

/* ---------- Saving (adults) ---------- */
async function hassSave() {
  hassRender();
  try {
    const out = await hassPost('/api/pinn/homeassistant/save', { settings: hassSettings() });
    hassData = out;
    hassCacheWrite();
    await hassLoadStates(true);
  } catch (e) {
    hassToast(tk('homeassistant.saveFailed', { error: e.message }), true);
    await hassLoad();
    return false;
  }
  hassRender();
  return true;
}
async function hassImportAreas() {
  if (!confirm(tk('homeassistant.importConfirm'))) return;
  hassToast(tk('common.loading'));
  try {
    const out = await hassPost('/api/pinn/homeassistant/areas', {});
    hassData = out;
    hassCacheWrite();
    await hassLoadStates(true);
    hassToast(out.added ? tk('homeassistant.importDone', { n: out.added }) : tk('homeassistant.importNone'), !out.added);
  } catch (e) {
    hassToast(tk('homeassistant.loadFailed', { error: e.message }), true);
  }
  hassRender();
}
async function hassLoadEnts() {
  if (hassEnts) return hassEnts;
  hassEnts = await hassJson('/api/pinn/homeassistant/entities');
  setTimeout(() => { hassEnts = null; }, 5 * 60000);
  return hassEnts;
}
function hassNewId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/* ---------- Editors ---------- */
function hassIconPickHtml(icons, current, attr) {
  return `<div class="hass-icons">${icons.map(i => `<button type="button" class="hass-icon-pick${i === current ? ' active' : ''}" ${attr}="${i}">${i}</button>`).join('')}</div>`;
}
function hassWireIconPick(box, attr, onPick) {
  box.querySelectorAll('[' + attr + ']').forEach(b => b.addEventListener('click', () => {
    box.querySelectorAll('[' + attr + ']').forEach(x => x.classList.toggle('active', x === b));
    onPick(b.getAttribute(attr));
  }));
}
function hassEntityListHtml(list, chosen, emptyText) {
  if (!list.length) return `<p class="hass-hint">${escapeHtml(emptyText)}</p>`;
  return list.map(x => `<label class="hass-ent" data-hay="${escapeHtml((x.name + ' ' + x.id + ' ' + (x.area || '')).toLowerCase())}">
    <input type="checkbox" value="${escapeHtml(x.id)}"${chosen.indexOf(x.id) >= 0 ? ' checked' : ''} />
    <span class="hass-ent-txt"><span class="hass-ent-name">${escapeHtml(x.name)}</span><span class="hass-ent-sub">${escapeHtml(x.area ? x.area + ' · ' + x.id : x.id)}</span></span>
  </label>`).join('');
}
function hassWireEntitySearch(box, inputId, listSel) {
  const inp = box.querySelector('#' + inputId);
  if (!inp) return;
  inp.addEventListener('input', () => {
    const q = String(inp.value || '').trim().toLowerCase();
    box.querySelectorAll(listSel + ' .hass-ent').forEach(l => { l.classList.toggle('hidden', !!q && (l.dataset.hay || '').indexOf(q) < 0); });
  });
}
function hassCheckedIn(box, sel) {
  return Array.from(box.querySelectorAll(sel + ' input[type=checkbox]:checked')).map(c => c.value);
}

async function hassOpenRoomEditor(room) {
  if (!hassCanEdit()) return;
  const isNew = !room;
  const r = room ? JSON.parse(JSON.stringify(room)) : { id: hassNewId(), name: '', icon: '', kids: false, guests: false, scenes: [], groups: [] };
  let scenes = [];
  let loadErr = '';
  try { scenes = (await hassLoadEnts()).entities.filter(x => x.k === 'scene' && /^(scene|script|button|input_button)\./.test(x.id)); }
  catch (e) { loadErr = e.message; }
  const html = `<h3 class="font-head text-lg mb-3 pr-6">${escapeHtml(isNew ? tk('homeassistant.newRoom') : tk('homeassistant.editRoom'))}</h3>
    ${fzIn('hassRoomName', tk('homeassistant.name'), r.name, { max: 40, ph: tk('homeassistant.roomNamePh') })}
    <div class="fz-lbl mt-3">${escapeHtml(tk('homeassistant.icon'))}</div>
    ${hassIconPickHtml(HASS_ROOM_ICONS, r.icon || '🏠', 'data-hass-ri')}
    <label class="hass-check mt-3"><input id="hassRoomKids" type="checkbox"${r.kids ? ' checked' : ''} /> <span>${escapeHtml(tk('homeassistant.kidsMay'))}</span></label>
    <label class="hass-check"><input id="hassRoomGuests" type="checkbox"${r.guests ? ' checked' : ''} /> <span>${escapeHtml(tk('homeassistant.guestsMay'))}</span></label>
    <div class="fz-lbl mt-4">${escapeHtml(tk('homeassistant.scenes'))}</div>
    <p class="hass-hint">${escapeHtml(tk('homeassistant.scenesHint'))}</p>
    ${loadErr ? `<p class="hass-hint err">${escapeHtml(tk('homeassistant.loadFailed', { error: loadErr }))}</p>` : `<div class="hass-ents" id="hassRoomScenes">${hassEntityListHtml(scenes, r.scenes, tk('homeassistant.noScenes'))}</div>`}
    <p id="hassRoomErr" class="hidden text-xs text-red-500 mt-3"></p>
    <div class="flex items-center gap-2 flex-wrap mt-4">
      ${isNew ? '' : `<button type="button" id="hassRoomDel" class="px-3 py-2 rounded-lg border border-red-300 text-sm text-red-500 hover:bg-red-50 transition">${escapeHtml(tk('common.delete'))}</button>`}
      <div class="flex-1"></div>
      <button type="button" id="hassRoomCancel" class="px-3 py-2 rounded-lg border border-ink/15 text-sm text-ink/60 hover:bg-ink/5 transition">${escapeHtml(tk('common.cancel'))}</button>
      <button type="button" id="hassRoomSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90 transition">${escapeHtml(tk('common.save'))}</button>
    </div>`;
  fzOpenModal(html, (box) => {
    hassWireIconPick(box, 'data-hass-ri', (i) => { r.icon = i; });
    box.querySelector('#hassRoomCancel').addEventListener('click', fzCloseModal);
    const del = box.querySelector('#hassRoomDel');
    if (del) del.addEventListener('click', () => {
      if (!confirm(tk('homeassistant.deleteRoomConfirm', { name: hassRoomName(room) }))) return;
      const S = hassSettings();
      S.rooms = S.rooms.filter(x => x.id !== room.id);
      if (hassRoom === room.id) hassRoom = '';
      fzCloseModal();
      hassSave();
    });
    box.querySelector('#hassRoomSave').addEventListener('click', () => {
      r.name = fzVal('hassRoomName');
      if (!r.name) { fzShowErr('hassRoomErr', tk('common.needName')); return; }
      r.kids = fzChecked('hassRoomKids');
      r.guests = fzChecked('hassRoomGuests');
      if (!loadErr) r.scenes = hassCheckedIn(box, '#hassRoomScenes');
      const S = hassSettings();
      const i = S.rooms.findIndex(x => x.id === r.id);
      if (i >= 0) S.rooms[i] = r; else S.rooms.push(r);
      fzCloseModal();
      hassSave();
    });
  });
}

async function hassOpenScenesEditor() {
  if (!hassCanEdit()) return;
  let scenes = [];
  try { scenes = (await hassLoadEnts()).entities.filter(x => x.k === 'scene'); }
  catch (e) { hassToast(tk('homeassistant.loadFailed', { error: e.message }), true); return; }
  const S = hassSettings();
  const html = `<h3 class="font-head text-lg mb-1 pr-6">✨ ${escapeHtml(tk('homeassistant.scenes'))}</h3>
    <p class="hass-hint mb-3">${escapeHtml(tk('homeassistant.scenesHomeHint'))}</p>
    <input id="hassSceneSearch" type="search" autocomplete="off" class="fz-in" placeholder="${escapeHtml(tk('homeassistant.search'))}" />
    <div class="hass-ents mt-2" id="hassSceneList">${hassEntityListHtml(scenes, S.scenes, tk('homeassistant.noScenes'))}</div>
    <div class="flex items-center gap-2 mt-4">
      <div class="flex-1"></div>
      <button type="button" id="hassSceneCancel" class="px-3 py-2 rounded-lg border border-ink/15 text-sm text-ink/60 hover:bg-ink/5 transition">${escapeHtml(tk('common.cancel'))}</button>
      <button type="button" id="hassSceneSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90 transition">${escapeHtml(tk('common.save'))}</button>
    </div>`;
  fzOpenModal(html, (box) => {
    hassWireEntitySearch(box, 'hassSceneSearch', '#hassSceneList');
    box.querySelector('#hassSceneCancel').addEventListener('click', fzCloseModal);
    box.querySelector('#hassSceneSave').addEventListener('click', () => {
      S.scenes = hassCheckedIn(box, '#hassSceneList').slice(0, 24);
      fzCloseModal();
      hassSave();
    });
  });
}

async function hassOpenGroupEditor(room, groupId) {
  if (!room || !hassCanEdit()) return;
  const old = hassFindGroup(room, groupId);
  const g = old ? JSON.parse(JSON.stringify(old)) : { id: hassNewId(), name: '', icon: '', kind: '', devices: [] };
  let ents;
  try { ents = (await hassLoadEnts()).entities.filter(x => x.k !== 'scene'); }
  catch (e) { hassToast(tk('homeassistant.loadFailed', { error: e.message }), true); return; }
  const kindsHave = HASS_KINDS.map(k => k.id).filter(k => ents.some(x => x.k === k) || k === g.kind);
  if (!g.kind) g.kind = kindsHave[0] || 'light';
  const roomName = String(room.name || '').toLowerCase();
  const listFor = (kind) => ents.filter(x => x.k === kind).sort((a, b) => {
    const ra = (a.area || '').toLowerCase() === roomName ? 0 : 1, rb = (b.area || '').toLowerCase() === roomName ? 0 : 1;
    const ca = g.devices.indexOf(a.id) >= 0 ? 0 : 1, cb = g.devices.indexOf(b.id) >= 0 ? 0 : 1;
    return ca - cb || ra - rb || a.name.localeCompare(b.name);
  });
  const html = `<h3 class="font-head text-lg mb-3 pr-6">${escapeHtml(old ? tk('homeassistant.editGroup') : tk('homeassistant.newGroup'))}</h3>
    <div class="fz-lbl">${escapeHtml(tk('homeassistant.kind'))}</div>
    <div class="hass-kinds" id="hassGroupKinds">${kindsHave.map(k => `<button type="button" class="hass-chip${k === g.kind ? ' active' : ''}" data-hass-gk="${k}"><span class="hass-chip-ico">${hassKind(k).icon}</span><span>${escapeHtml(hassKindLabel(k))}</span></button>`).join('')}</div>
    <p class="hass-hint">${escapeHtml(tk('homeassistant.kindHint'))}</p>
    ${fzIn('hassGroupName', tk('homeassistant.name'), g.name, { max: 40, ph: hassKindLabel(g.kind) })}
    <div class="fz-lbl mt-3">${escapeHtml(tk('homeassistant.icon'))}</div>
    ${hassIconPickHtml(HASS_GROUP_ICONS, g.icon || hassKind(g.kind).icon, 'data-hass-gi')}
    <div class="fz-lbl mt-4">${escapeHtml(tk('homeassistant.devices'))} <span id="hassGroupCount" class="text-ink/40"></span></div>
    <input id="hassGroupSearch" type="search" autocomplete="off" class="fz-in" placeholder="${escapeHtml(tk('homeassistant.search'))}" />
    <div class="hass-ents mt-2" id="hassGroupEnts"></div>
    <p id="hassGroupErr" class="hidden text-xs text-red-500 mt-3"></p>
    <div class="flex items-center gap-2 flex-wrap mt-4">
      ${old ? `<button type="button" id="hassGroupDel" class="px-3 py-2 rounded-lg border border-red-300 text-sm text-red-500 hover:bg-red-50 transition">${escapeHtml(tk('common.delete'))}</button>` : ''}
      <div class="flex-1"></div>
      <button type="button" id="hassGroupCancel" class="px-3 py-2 rounded-lg border border-ink/15 text-sm text-ink/60 hover:bg-ink/5 transition">${escapeHtml(tk('common.cancel'))}</button>
      <button type="button" id="hassGroupSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90 transition">${escapeHtml(tk('common.save'))}</button>
    </div>`;
  fzOpenModal(html, (box) => {
    const entsBox = box.querySelector('#hassGroupEnts');
    const count = box.querySelector('#hassGroupCount');
    let iconTouched = !!g.icon;
    const drawEnts = () => {
      entsBox.innerHTML = hassEntityListHtml(listFor(g.kind), g.devices, tk('homeassistant.noDevicesKind'));
      const q = String((box.querySelector('#hassGroupSearch') || {}).value || '').trim().toLowerCase();
      if (q) entsBox.querySelectorAll('.hass-ent').forEach(l => l.classList.toggle('hidden', (l.dataset.hay || '').indexOf(q) < 0));
      count.textContent = g.devices.length ? '(' + g.devices.length + ')' : '';
    };
    entsBox.addEventListener('change', () => { g.devices = hassCheckedIn(box, '#hassGroupEnts'); count.textContent = g.devices.length ? '(' + g.devices.length + ')' : ''; });
    box.querySelectorAll('[data-hass-gk]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.hassGk === g.kind) return;
      g.kind = b.dataset.hassGk;
      g.devices = [];   // a group always holds devices of one kind
      box.querySelectorAll('[data-hass-gk]').forEach(x => x.classList.toggle('active', x === b));
      const name = box.querySelector('#hassGroupName');
      if (name) name.placeholder = hassKindLabel(g.kind);
      if (!iconTouched) box.querySelectorAll('[data-hass-gi]').forEach(x => x.classList.toggle('active', x.getAttribute('data-hass-gi') === hassKind(g.kind).icon));
      drawEnts();
    }));
    hassWireIconPick(box, 'data-hass-gi', (i) => { g.icon = i; iconTouched = true; });
    hassWireEntitySearch(box, 'hassGroupSearch', '#hassGroupEnts');
    drawEnts();
    box.querySelector('#hassGroupCancel').addEventListener('click', fzCloseModal);
    const del = box.querySelector('#hassGroupDel');
    if (del) del.addEventListener('click', () => {
      if (!confirm(tk('homeassistant.deleteGroupConfirm', { name: hassGroupName(old) }))) return;
      room.groups = room.groups.filter(x => x.id !== old.id);
      fzCloseModal();
      hassSave();
    });
    box.querySelector('#hassGroupSave').addEventListener('click', () => {
      g.name = fzVal('hassGroupName');
      g.devices = hassCheckedIn(box, '#hassGroupEnts');
      if (!g.devices.length) { fzShowErr('hassGroupErr', tk('homeassistant.needDevice')); return; }
      if (!iconTouched || g.icon === hassKind(g.kind).icon) g.icon = '';
      const i = room.groups.findIndex(x => x.id === g.id);
      if (i >= 0) room.groups[i] = g; else room.groups.push(g);
      fzCloseModal();
      hassSave();
    });
  });
}

/* ---------- Device window ---------- */
function hassOpenDetail(entity, roomId) {
  const room = hassRoomById(roomId) || hassSettings().rooms.find(r => hassAllDevices(r).indexOf(entity) >= 0) || null;
  const group = hassGroupOfEntity(room, entity);
  const draw = (box) => { box.innerHTML = hassDetailHtml(entity, room, group); hassWireDetail(box, entity, room, group, draw); };
  fzOpenModal('<div id="hassDetail"></div>', (box) => {
    const d = box.querySelector('#hassDetail');
    draw(d);
    hassLoadCameras(true);
    // follow the state while the window is open
    const t = setInterval(() => {
      const open = document.getElementById('hassDetail');
      if (!open) { clearInterval(t); return; }
      if (!open.contains(document.activeElement) || document.activeElement.type !== 'range') draw(open);
    }, HASS_POLL_MS);
  });
}
function hassDetailHtml(entity, room, group) {
  const st = hassSt(entity);
  const kind = hassKindOfEntity(entity, group);
  const off = hassUnavailable(st) || hassOffline;
  const a = st.a || {};
  const fav = room && hassData.mine && (hassData.mine.fav[room.id] || []).indexOf(entity) >= 0;
  let ctrl = '';
  const btn = (act, label, extra) => `<button type="button" class="hass-btn${extra || ''}" data-hass-act="${act}"${off ? ' disabled' : ''}>${escapeHtml(label)}</button>`;
  if (hassIsToggle(kind)) {
    ctrl += `<div class="hass-row"><span>${escapeHtml(hassOn(st) ? tk('homeassistant.st.on') : tk('homeassistant.st.off'))}</span>${off ? '' : hassSwitchHtml(hassOn(st), 'data-hass-act="toggle"', st.n)}</div>`;
  }
  if (st.d === 'light' && !off) {
    const pct = a.brightness !== undefined ? Math.round(Number(a.brightness) / 2.55) : (hassOn(st) ? 100 : 0);
    if (a.brightness !== undefined || hassOn(st)) {
      ctrl += `<label class="hass-range"><span>${escapeHtml(tk('homeassistant.brightness'))} <b data-hass-out>${pct} %</b></span>
        <input type="range" min="1" max="100" step="1" value="${Math.max(1, pct)}" data-hass-range="brightness" data-unit="%" /></label>`;
    }
  }
  if (st.d === 'climate' && !off) {
    const step = Number(a.target_temp_step) || 0.5;
    if (a.current_temperature !== undefined) ctrl += `<div class="hass-row"><span>${escapeHtml(tk('homeassistant.currentTemp'))}</span><b>${hassNum(a.current_temperature)} °</b></div>`;
    if (a.temperature !== undefined) {
      ctrl += `<div class="hass-row"><span>${escapeHtml(tk('homeassistant.targetTemp'))}</span><span class="hass-stepper">
        <button type="button" data-hass-step="${-step}" aria-label="−">−</button><b>${hassNum(a.temperature)} °</b><button type="button" data-hass-step="${step}" aria-label="+">+</button></span></div>`;
    }
  }
  if (st.d === 'cover') {
    ctrl += `<div class="hass-seg big">${btn('open', '▲ ' + tk('homeassistant.up'))}${btn('stop', '■ ' + tk('homeassistant.stop'))}${btn('close', '▼ ' + tk('homeassistant.down'))}</div>`;
    if (a.current_position !== undefined && !off) {
      ctrl += `<label class="hass-range"><span>${escapeHtml(tk('homeassistant.position'))} <b data-hass-out>${Math.round(Number(a.current_position))} %</b></span>
        <input type="range" min="0" max="100" step="5" value="${Math.round(Number(a.current_position))}" data-hass-range="position" data-unit="%" /></label>`;
    }
  }
  if (st.d === 'lock') {
    ctrl += `<div class="hass-seg big">${btn('lock', '🔐 ' + tk('homeassistant.lock'))}${hassData.may && hassData.may.unlock ? btn('unlock', '🔓 ' + tk('homeassistant.unlock')) : ''}</div>`;
  }
  if (st.d === 'media_player' && !off) {
    if (a.media_title) ctrl += `<p class="hass-media">${escapeHtml(String(a.media_title))}${a.media_artist ? ' · ' + escapeHtml(String(a.media_artist)) : ''}</p>`;
    ctrl += `<div class="hass-seg big">${btn('play', '⏯ ' + tk('homeassistant.playPause'))}</div>`;
    if (a.volume_level !== undefined) {
      const v = Math.round(Number(a.volume_level) * 100);
      ctrl += `<label class="hass-range"><span>${escapeHtml(tk('homeassistant.volume'))} <b data-hass-out>${v} %</b></span>
        <input type="range" min="0" max="100" step="2" value="${v}" data-hass-range="volume" data-unit="%" /></label>`;
    }
  }
  if (st.d === 'vacuum' || st.d === 'lawn_mower') {
    ctrl += `<div class="hass-seg big">${btn('start', '▶ ' + tk('homeassistant.start'))}${btn('pause', '⏸ ' + tk('homeassistant.pause'))}${btn('home', '⌂ ' + tk('homeassistant.home'))}</div>`;
    if (a.battery_level !== undefined) ctrl += `<div class="hass-row"><span>${escapeHtml(tk('homeassistant.battery'))}</span><b>${hassNum(a.battery_level, 0)} %</b></div>`;
  }
  if (st.d === 'camera') {
    const cam = hassCams[entity];
    ctrl += `<div class="hass-cam big" data-hass-cam-big="${escapeHtml(entity)}">${cam && cam.url ? `<img src="${escapeHtml(cam.url)}" alt="" />` : `<span class="hass-cam-ph">📷</span>`}</div>`;
  }
  if (st.d === 'valve' || st.d === 'siren' || st.d === 'humidifier') {
    if (st.d === 'valve') ctrl += `<div class="hass-seg big">${btn('open', tk('homeassistant.up'))}${btn('close', tk('homeassistant.down'))}</div>`;
  }
  const canFav = room && !/^(sensor|binary_sensor)$/.test(st.d);
  return `<div class="hass-detail">
    <div class="flex items-center gap-3 mb-3 pr-6">
      <span class="hass-detail-ico">${hassKind(kind).icon}</span>
      <div class="min-w-0"><h3 class="font-head text-lg truncate">${escapeHtml(st.n)}</h3>
        <div class="text-sm text-ink/55">${escapeHtml(hassStateText(st))}${room ? ' · ' + escapeHtml(hassRoomName(room)) : ''}</div></div>
    </div>
    ${hassOffline ? `<div class="hass-note warn">📡 ${escapeHtml(tk('homeassistant.offline'))}</div>` : ''}
    ${ctrl}
    ${canFav ? `<button type="button" class="hass-fav${fav ? ' on' : ''}" data-hass-fav>${escapeHtml(fav ? tk('homeassistant.favRemove') : tk('homeassistant.favAdd'))}</button>
      <p class="hass-hint">${escapeHtml(tk('homeassistant.favHint'))}</p>` : ''}
  </div>`;
}
function hassWireDetail(box, entity, room, group, redraw) {
  const roomId = room ? room.id : '';
  const st = hassSt(entity);
  box.querySelectorAll('[data-hass-act]').forEach(b => b.addEventListener('click', async () => {
    const act = b.dataset.hassAct;
    if (act === 'toggle') { hassToggle(entity, roomId); setTimeout(() => redraw(box), 50); return; }
    if (act === 'unlock' && !confirm(tk('homeassistant.unlockConfirm', { name: st.n }))) return;
    if (act === 'lock' && !confirm(tk('homeassistant.lockConfirm', { name: st.n }))) return;
    const opt = { open: 'opening', close: 'closing', lock: 'locked', unlock: 'unlocked', start: st.d === 'lawn_mower' ? 'mowing' : 'cleaning', home: 'returning', pause: 'paused' }[act];
    await hassAction([entity], act, undefined, roomId, opt);
    redraw(box);
  }));
  box.querySelectorAll('[data-hass-range]').forEach(inp => {
    const out = inp.closest('.hass-range') && inp.closest('.hass-range').querySelector('[data-hass-out]');
    inp.addEventListener('input', () => { if (out) out.textContent = inp.value + ' ' + (inp.dataset.unit || ''); });
    inp.addEventListener('change', async () => {
      const act = inp.dataset.hassRange;
      const v = Number(inp.value);
      const s = hassStates[entity];
      if (s) {
        // show the new value right away
        const a = Object.assign({}, s.a || {});
        if (act === 'brightness') { a.brightness = Math.round(v * 2.55); s.s = 'on'; }
        if (act === 'position') a.current_position = v;
        if (act === 'volume') a.volume_level = v / 100;
        s.a = a;
      }
      await hassAction([entity], act, v, roomId, act === 'brightness' ? 'on' : undefined);
    });
  });
  box.querySelectorAll('[data-hass-step]').forEach(b => b.addEventListener('click', async () => {
    const s = hassStates[entity];
    if (!s || !s.a || s.a.temperature === undefined) return;
    const min = Number(s.a.min_temp), max = Number(s.a.max_temp);
    let v = Math.round((Number(s.a.temperature) + Number(b.dataset.hassStep)) * 10) / 10;
    if (isFinite(min)) v = Math.max(min, v);
    if (isFinite(max)) v = Math.min(max, v);
    s.a = Object.assign({}, s.a, { temperature: v });
    redraw(box);
    await hassAction([entity], 'temperature', v, roomId, undefined);
  }));
  const fav = box.querySelector('[data-hass-fav]');
  if (fav && room) fav.addEventListener('click', async () => {
    const on = !((hassData.mine.fav[room.id] || []).indexOf(entity) >= 0);
    if (await hassSetFav(room, entity, on)) redraw(box);
  });
}

/* ---------- Search, link, help ---------- */
function hassSearch(words) {
  if (!hassData) { hassCacheRead(); }
  if (!hassData) return [];
  const out = [];
  const hit = (hay) => words.every(w => hay.indexOf(w) >= 0);
  hassSettings().rooms.forEach(r => {
    const rn = hassRoomName(r);
    if (hit(rn.toLowerCase())) out.push({ icon: hassRoomIcon(r), title: rn, sub: tk('homeassistant.title'), hay: rn.toLowerCase(), run: () => { setView(HASS_ID); hassOpenRoom(r.id); } });
    r.groups.forEach(g => {
      const gn = hassGroupName(g);
      if (hit((gn + ' ' + rn).toLowerCase())) out.push({ icon: hassIcon(g, g.kind), title: gn, sub: rn, hay: (gn + ' ' + rn).toLowerCase(), run: () => { setView(HASS_ID); hassOpenRoom(r.id); } });
      g.devices.forEach(id => {
        const n = hassSt(id).n;
        if (hit((n + ' ' + rn).toLowerCase())) out.push({ icon: hassKind(g.kind).icon, title: n, sub: rn, hay: (n + ' ' + rn).toLowerCase(), run: () => { setView(HASS_ID); hassOpenRoom(r.id); hassOpenDetail(id, r.id); } });
      });
    });
  });
  return out.slice(0, 20);
}
function hassLink(params) {
  const v = params.get(HASS_ID);
  if (!v) return false;
  setView(HASS_ID);
  if (v === 'bell') { hassRoom = ''; hassBellLink = true; hassLoad(); } else if (v !== '1') { hassRoom = v; hassRender(); }
  return true;
}

/* ---------- Registration ---------- */
(function hassRegister() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  window.pinnAddon.register({
    id: HASS_ID,
    view: {
      label: () => tk('homeassistant.title'),
      show: () => {
        if (!hassData) hassCacheRead();
        hassRender();
        hassLoad();
        hassStartPolling();
      },
      hide: () => { hassStopPolling(); hassDrag = null; },
    },
    sync: () => { if (typeof currentView !== 'undefined' && currentView === HASS_ID && !hassDrag) hassRender(); },
    tiles: [{
      id: 'favorites', icon: '💡', big: false,
      label: () => tk('homeassistant.title'),
      hint: () => tk('homeassistant.tile.hint'),
      available: hassTileAvailable,
      render: hassTileRender,
    }],
    search: hassSearch,
    link: hassLink,
    help: { icon: '💡', title: () => tk('homeassistant.title'), quick: () => tk('homeassistant.help.quick'), detail: () => tk('homeassistant.help.detail') },
    exportLabels: { homeassistant: () => tk('homeassistant.title') },
    provides: {
      'back.depth': () => (typeof currentView !== 'undefined' && currentView === HASS_ID && (hassRoom || hassBoard || hassWallEl) ? 1 : 0),
      'back.step': () => { if (hassWallEl) hassWallClose(); else if (hassRoom || hassBoard) hassOpenRoom(''); },
      // the wall view stays open on a family dashboard (pinn. 2.2.0)
      'dashboard.keepOpen': () => !!hassWallEl,
    },
  });
})();
document.addEventListener('visibilitychange', () => { if (hassVisible()) { hassLoadStates(true).then(hassRender); } });
window.addEventListener('online', () => { if (hassVisible()) hassLoad(); });

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('homeassistant');
