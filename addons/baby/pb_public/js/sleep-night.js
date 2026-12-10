/* pinn. - Baby add-on, night view for the nursery (js/sleep-night.js, since add-on 1.2.0)
   Part of the add-on "Baby" (not part of pinn.). Loaded by js/sleep.js after js/sleep-more.js. Ported from the private add-on
   "Kinderzimmer" by Blacky25 and built into the add-on, so it uses the data and functions of the add-on directly.
   Full-screen night view for a baby: big clock, three status tiles (awake / asleep, last feeding, last diaper; a tile turns red when
   the warning threshold of the child is passed) and large buttons for feeding (breast left / right, bottle), pumping, diapers and sleep.
   It stays open until it is closed by hand (a tablet in the bedroom) and keeps the screen on (Wake Lock where the browser allows it).
   It opens instead of the kids' page when a family member that is linked to a baby is tapped (core services "kidpage.*" in
   js/kinderdaten.js, offered through the registration of the add-on in js/sleep.js: window.SL_NIGHT). Own data: none (only
   localStorage "pinn.sleep.night.*" for brightness and "screen on"). Texts: key based (night.*), like the rest of the add-on. */
(function slNightMain() {
'use strict';

const LS = 'pinn.sleep.night.';
const MIN = 60000;
// Keys of the former private add-on -> keys of the add-on "Baby" (existing ones are reused)
const KEYS = {
  title: 'night.title', babyOnly: 'night.babyOnly', exit: 'night.exit', exitSure: 'night.exitSure', settings: 'tab.settings', dim: 'night.dim',
  close: 'btn.close', noBaby: 'night.noBaby', awake: 'act.wake', asleep: 'act.sleep', feed: 'tab.feed', diaper: 'diaper.title',
  pump: 'pump.title', sleep: 'tab.sleep', left: 'side.left', right: 'side.right', both: 'side.both', bottle: 'feed.bottle',
  wet: 'diaper.wet', solid: 'diaper.solid', mixed: 'diaper.both', dry: 'diaper.dry', startLeft: 'night.startLeft', startRight: 'night.startRight',
  startBoth: 'night.startBoth', sleepStart: 'night.sleepStart', wake: 'night.wake', stop: 'act.stop', switchSide: 'night.switchSide',
  saved: 'night.saved', undo: 'night.undo', save: 'btn.save', cancel: 'btn.cancel', noAmount: 'night.noAmount', ml: 'unit.ml',
  milkBreast: 'milk.breast', milkFormula: 'milk.formula', noSleep: 'night.noSleep', noFeed: 'night.noFeed', noDiaper: 'night.noDiaper',
  since: 'night.since', ago: 'x.ago', running: 'x.running', lastSide: 'night.lastSide', screenOn: 'night.screenOn',
  wakeSetting: 'night.keepOn', screenOff: 'night.screenOff', mode: 'night.mode', offline: 'sync.offline', pumpAmount: 'night.pumpAmount',
  bottleAmount: 'night.bottleAmount', now: 'x.now',
};
function T(key, vars) { return slT(KEYS[key] || key, vars); }
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function lsGet(key, def) { try { const v = localStorage.getItem(LS + key); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
function lsSet(key, val) { try { localStorage.setItem(LS + key, JSON.stringify(val)); } catch (e) { /* storage full or blocked */ } }

/* ---------- Access to the Baby add-on (its functions live in the shared scope; without it nothing here works) ---------- */
function babyThere() { return true; }
function allKids() {
  if (!babyThere()) return [];
  if (slKids.length) return slKids;
  try { const c = slRead('cache.' + slFam(), null); return c && Array.isArray(c.kids) ? c.kids : []; } catch (e) { return []; }   // before the first load: the copy on this device
}
function kidOf(memberId) { return memberId ? allKids().find(k => k.member === memberId) || null : null; }
function lang() { try { return slLocale(); } catch (e) { return undefined; } }

/* ---------- State ---------- */
let kzMember = '';        // member whose nursery is open ('' = closed)
let kzKidId = '';
let kzRoot = null;
let kzTick = 0;
let kzPull = 0;
let kzWake = null;
let kzSheet = null;       // open question window: { ... } or null
let kzPanel = false;      // settings panel open
let kzLastDiaper = 0;
let kzPanelTimer = 0;
let kzExitAt = 0;         // time of the first tap on "Exit"
let kzToastTimer = 0;
let kzWakeWanted = lsGet('wake', true) !== false;   // setting "keep the screen on" (per device, on by default)
let kzDim = Math.min(1, Math.max(0.25, Number(lsGet('dim', 1)) || 1));

function kid() { return allKids().find(k => k.id === kzKidId) || null; }
function entries(type) { return slEntries.filter(e => e.child === kzKidId && e.type === type && slDate(e.start)).sort((a, b) => slDate(a.start) - slDate(b.start)); }
function running(type) { return entries(type).filter(e => !e.end).pop() || null; }
function logs() { return slLogs.filter(l => l.child === kzKidId && slDate(l.start)).sort((a, b) => slDate(a.start) - slDate(b.start)); }

/* ---------- Times ---------- */
function mins(from, now) { return Math.max(0, Math.floor((now - from) / MIN)); }
function dur(m) { return m < 1 ? T('now') : slDur(m); }
function ago(m) { return m < 1 ? T('now') : T('ago', { t: dur(m) }); }
function clk(m) { const h = Math.floor(m / 60), r = m % 60; return h + ':' + String(r).padStart(2, '0'); }
function hm(d) { try { return d.toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }

/* ---------- Status ---------- */
// Warning thresholds of the child (tab Settings of the child: kid.modules.warn.feed / .diaper, hours): the tile turns red
function warnHours(type) { const k = kid(); const w = k && k.modules && k.modules.warn; const h = Number(w && w[type]); return h > 0 && h <= 48 ? h : 0; }
function stateTile(now) {
  const L = logs();
  const run = L.filter(l => !l.end).pop();
  if (run) { const s = slDate(run.start); return { label: T('asleep'), icon: '🌙', value: dur(mins(s, now)), sub: T('since', { t: hm(s) }) }; }
  const last = L.filter(l => l.end).pop();
  if (!last) return { label: T('awake'), icon: '☀️', value: '–', sub: T('noSleep') };
  const e = slDate(last.end);
  return { label: T('awake'), icon: '☀️', value: dur(mins(e, now)), sub: T('since', { t: hm(e) }) };
}
function feedTile(now) {
  const run = running('feed');
  if (run) return { label: T('feed'), icon: '🍼', value: T('running'), sub: typeof slEntryText === 'function' ? slEntryText(run) : '' };
  const list = entries('feed');
  const last = list.pop();
  if (!last) return { label: T('feed'), icon: '🍼', value: '–', sub: T('noFeed') };
  const at = slDate(last.end || last.start);
  const hf = warnHours('feed');
  return { warn: !!(hf && now - at >= hf * 3600000 && !logs().some(l => !l.end)), label: T('feed'), icon: '🍼', value: ago(mins(at, now)), sub: typeof slEntryText === 'function' ? slEntryText(last) : '' };
}
function diaperTile(now) {
  const last = entries('diaper').pop();
  if (!last) return { label: T('diaper'), icon: '🧷', value: '–', sub: T('noDiaper') };
  const hd = warnHours('diaper');
  return { warn: !!(hd && now - slDate(last.start) >= hd * 3600000), label: T('diaper'), icon: '🧷', value: ago(mins(slDate(last.start), now)), sub: typeof slEntryText === 'function' ? slEntryText(last) : '' };
}
function lastBreastSide() {
  const e = entries('feed').filter(x => (x.data || {}).kind === 'breast' && (x.data || {}).side && (x.data || {}).side !== 'both').pop();
  return e ? e.data.side : '';
}
function lastMilk() {
  const e = entries('feed').filter(x => (x.data || {}).kind === 'bottle').pop();
  return e && e.data.milk ? e.data.milk : 'breast';
}
function lastBottleMl() {
  const e = entries('feed').filter(x => (x.data || {}).kind === 'bottle' && Number(x.data.ml) > 0).pop();
  return e ? Number(e.data.ml) : 90;
}

/* ---------- Actions (they only use the Baby add-on's functions; the offline queue of the Baby add-on takes care of sending) ---------- */
function add(type, start, end, data) { if (!slKids.some(k => k.id === kzKidId)) { toast('⚠'); return ''; } slActive = kzKidId; return slAddEntry(type, start, end, data); }
function toast(text, undo) {
  if (!kzRoot) return;
  let t = kzRoot.querySelector('.sln-toast');
  if (!t) { t = document.createElement('div'); t.className = 'sln-toast'; kzRoot.appendChild(t); }
  t.innerHTML = '<span>' + esc(text) + '</span>' + (undo ? '<button type="button" data-sln="undo">' + esc(T('undo')) + '</button>' : '');
  t._undo = undo || null;
  t.classList.add('show');
  clearTimeout(kzToastTimer);
  kzToastTimer = setTimeout(() => { t.classList.remove('show'); t._undo = null; }, 6000);
}
const ACT = {
  breast(side) {
    const run = running('feed');
    const now = new Date();
    if (run && (run.data || {}).kind === 'breast') {
      if ((run.data || {}).side === side) return;   // this side is already running
      slDo(SL_ENTRIES, 'update', run.id, { end: slIso(now) });
    }
    const id = add('feed', now, '', { kind: 'breast', side: side });
    toast(T('saved'), () => slDo(SL_ENTRIES, 'delete', id));
  },
  switchSide() {
    const run = running('feed');
    if (!run || (run.data || {}).kind !== 'breast') return;
    const now = new Date();
    slDo(SL_ENTRIES, 'update', run.id, { end: slIso(now) });
    add('feed', now, '', { kind: 'breast', side: run.data.side === 'left' ? 'right' : 'left' });
  },
  stopFeed() {
    const run = running('feed');
    if (!run) return;
    const now = new Date();
    if (now - slDate(run.start) < 20000) slDo(SL_ENTRIES, 'delete', run.id);   // tapped by mistake
    else slDo(SL_ENTRIES, 'update', run.id, { end: slIso(now) });
  },
  bottle() {
    askMl({
      title: T('bottleAmount'), start: lastBottleMl(), chips: [30, 60, 90, 120, 150, 180], milk: lastMilk(), cancel: T('cancel'),
      save: (ml, milk) => { const id = add('feed', new Date(), null, { kind: 'bottle', milk: milk, ml: ml || '' }); toast(T('saved'), () => slDo(SL_ENTRIES, 'delete', id)); },
    });
  },
  pump(side) {
    if (running('pump')) return;
    const id = add('pump', new Date(), '', { side: side, ml: 0 });
    toast(T('saved'), () => slDo(SL_ENTRIES, 'delete', id));
  },
  stopPump() {
    const run = running('pump');
    if (!run) return;
    const now = new Date();
    if (now - slDate(run.start) < 20000) { slDo(SL_ENTRIES, 'delete', run.id); return; }
    slDo(SL_ENTRIES, 'update', run.id, { end: slIso(now) });
    askMl({
      title: T('pumpAmount'), start: 60, chips: [20, 40, 60, 80, 100, 120], milk: '', cancel: T('noAmount'),
      save: (ml) => { if (ml) slDo(SL_ENTRIES, 'update', run.id, { data: Object.assign({}, run.data, { ml: ml }) }); },
    });
  },
  diaper(v) {
    if (Date.now() - kzLastDiaper < 1500) return;   // a double tap must not make two entries
    kzLastDiaper = Date.now();
    const id = add('diaper', new Date(), null, { wet: v === 'wet' || v === 'both', solid: v === 'solid' || v === 'both', color: '', amount: '' });
    toast(T('saved'), () => slDo(SL_ENTRIES, 'delete', id));
  },
  sleep() {
    const L = logs();
    const run = L.filter(l => !l.end).pop();
    const now = new Date();
    if (run) {
      if (now - slDate(run.start) < MIN) slDo(SL_LOGS, 'delete', run.id);   // tapped by mistake
      else slDo(SL_LOGS, 'update', run.id, { end: slIso(now) });
      return;
    }
    const k = kid();
    const id = slId();
    slDo(SL_LOGS, 'create', id, { familie: slFam(), child: kzKidId, start: slIso(now), end: '', kind: k ? slAutoKind(k, now) : 'nap', note: '', by: slMe().id || '' });
    toast(T('saved'), () => slDo(SL_LOGS, 'delete', id));
  },
};

/* ---------- Question window for an amount (ml) ---------- */
function askMl(o) { kzSheet = { title: o.title, ml: o.start || 0, chips: o.chips, milk: o.milk, withMilk: !!o.milk, cancel: o.cancel, save: o.save }; render(); }
function sheetHtml() {
  const s = kzSheet;
  return '<div class="sln-sheet-back" data-sln="sheet-cancel"><div class="sln-sheet" role="dialog" aria-modal="true" data-sln="stay">'
    + '<h3>' + esc(s.title) + '</h3>'
    + '<div class="sln-ml"><button type="button" data-sln="ml-" aria-label="−10">−</button><div class="sln-ml-v"><b>' + esc(s.ml || 0) + '</b> ' + esc(T('ml')) + '</div><button type="button" data-sln="ml+" aria-label="+10">+</button></div>'
    + '<div class="sln-chips">' + s.chips.map(c => '<button type="button" class="' + (c === s.ml ? 'on' : '') + '" data-sln="ml=" data-v="' + c + '">' + c + '</button>').join('') + '</div>'
    + (s.withMilk ? '<div class="sln-seg">' + [['breast', T('milkBreast')], ['formula', T('milkFormula')]].map(m => '<button type="button" class="' + (s.milk === m[0] ? 'on' : '') + '" data-sln="milk" data-v="' + m[0] + '">' + esc(m[1]) + '</button>').join('') + '</div>' : '')
    + '<div class="sln-sheet-foot"><button type="button" class="sln-btn" data-sln="sheet-cancel">' + esc(s.cancel) + '</button><button type="button" class="sln-btn primary" data-sln="sheet-save">' + esc(T('save')) + '</button></div>'
    + '</div></div>';
}

/* ---------- Drawing ---------- */
function tileHtml(t) {
  return '<div class="sln-tile' + (t.warn ? ' warn' : '') + '"><div class="sln-tile-h"><span class="sln-ico">' + t.icon + '</span>' + esc(t.label) + '</div><div class="sln-tile-v">' + esc(t.value) + '</div><div class="sln-tile-s">' + esc(t.sub || '') + '</div></div>';
}
function btn(act, label, cls, v) { return '<button type="button" class="sln-btn' + (cls ? ' ' + cls : '') + '" data-sln="' + act + '"' + (v != null ? ' data-v="' + esc(v) + '"' : '') + '>' + label + '</button>'; }
function runRow(icon, text, minutes, buttons) {
  return '<div class="sln-run"><span class="sln-run-t"><span class="sln-ico">' + icon + '</span>' + esc(text) + ' <b>' + esc(clk(minutes)) + '</b></span><span class="sln-run-b">' + buttons + '</span></div>';
}
function cardsHtml(now) {
  const feedRun = running('feed');
  const pumpRun = running('pump');
  const sleepRun = logs().filter(l => !l.end).pop();
  const last = lastBreastSide();
  const mark = (side, label) => esc(label) + (last === side && !feedRun ? '<small>' + esc(T('lastSide')) + '</small>' : '');
  let feed = '<div class="sln-card"><div class="sln-card-h"><span class="sln-ico">🍼</span>' + esc(T('feed')) + '</div>';
  if (feedRun && (feedRun.data || {}).kind === 'breast') {
    feed += runRow('🤱', T(feedRun.data.side === 'left' ? 'left' : feedRun.data.side === 'right' ? 'right' : 'both'), mins(slDate(feedRun.start), now),
      (feedRun.data.side !== 'both' ? btn('switch', '⇄ ' + esc(T('switchSide'))) : '') + btn('stop-feed', esc(T('stop')), 'primary'));
  }
  feed += '<div class="sln-row">' + btn('breast', mark('left', T('left')), '', 'left') + btn('breast', mark('right', T('right')), '', 'right') + btn('bottle', esc(T('bottle'))) + '</div></div>';
  let pump = '<div class="sln-card"><div class="sln-card-h"><span class="sln-ico">🫙</span>' + esc(T('pump')) + '</div>';
  if (pumpRun) pump += runRow('🫙', T(pumpRun.data.side === 'left' ? 'left' : pumpRun.data.side === 'right' ? 'right' : 'both'), mins(slDate(pumpRun.start), now), btn('stop-pump', esc(T('stop')), 'primary'));
  else pump += '<div class="sln-row">' + btn('pump', esc(T('startLeft')), '', 'left') + btn('pump', esc(T('startRight')), '', 'right') + btn('pump', esc(T('startBoth')), '', 'both') + '</div>';
  pump += '</div>';
  const diaper = '<div class="sln-card"><div class="sln-card-h"><span class="sln-ico">🧷</span>' + esc(T('diaper')) + '</div><div class="sln-row">'
    + btn('diaper', esc(T('wet')), '', 'wet') + btn('diaper', esc(T('solid')), '', 'solid') + btn('diaper', esc(T('mixed')), '', 'both') + btn('diaper', esc(T('dry')), '', 'dry') + '</div></div>';
  let sleep = '<div class="sln-card"><div class="sln-card-h"><span class="sln-ico">🌙</span>' + esc(T('sleep')) + '</div>';
  if (sleepRun) sleep += runRow('😴', T('asleep'), mins(slDate(sleepRun.start), now), '') + '<div class="sln-row">' + btn('sleep', esc(T('wake')), 'primary wide') + '</div>';
  else sleep += '<div class="sln-row">' + btn('sleep', esc(T('sleepStart')), 'wide') + '</div>';
  sleep += '</div>';
  return feed + pump + diaper + sleep;
}
function wakeOn() { return !!kzWake; }
function render() {
  if (!kzRoot) return;
  const k = kid();
  const now = new Date();
  const keepToast = kzRoot.querySelector('.sln-toast');
  let date = '';
  try { date = now.toLocaleDateString(lang(), { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { date = ''; }
  const offline = typeof slQueueRead === 'function' && slQueueRead().length && (typeof slOnline === 'function' && !slOnline());
  let html = '<div class="sln-top"><div class="sln-top-r">'
    + '<button type="button" class="sln-link" data-sln="panel">' + esc(T('settings')) + '</button>'
    + '<button type="button" class="sln-link' + (kzExitAt ? ' sure' : '') + '" data-sln="exit">' + esc(kzExitAt ? T('exitSure') : T('exit')) + '</button></div>';
  if (!k) {
    html += '<div class="sln-empty">' + esc(T('noBaby')) + '</div></div>';
  } else {
    html += '<div class="sln-clock">' + esc(hm(now)) + '</div><div class="sln-name">' + esc(k.name || '') + '</div><div class="sln-date">' + esc(date) + '</div></div>'
      + '<div class="sln-tiles">' + [stateTile(now), feedTile(now), diaperTile(now)].map(tileHtml).join('') + '</div>'
      + '<div class="sln-cards">' + cardsHtml(now) + '</div>';
  }
  html += '<div class="sln-foot"><div>' + esc(T('mode')).toUpperCase() + '</div><div class="sln-foot-s"><i class="' + (wakeOn() ? 'on' : '') + '"></i>' + esc(wakeOn() ? T('screenOn') : T('screenOff')) + (offline ? ' · ' + esc(T('offline')) : '') + '</div></div>';
  if (kzPanel) {
    html += '<div class="sln-panel"><label class="sln-check"><input type="checkbox" data-sln="wake"' + (kzWakeWanted ? ' checked' : '') + '> ' + esc(T('wakeSetting')) + '</label><label>' + esc(T('dim')) + '<input type="range" min="25" max="100" step="5" value="' + Math.round(kzDim * 100) + '" data-sln="dim"></label>'
      + '<button type="button" class="sln-btn" data-sln="panel">' + esc(T('close')) + '</button></div>';
  }
  if (kzSheet) html += sheetHtml();
  kzRoot.innerHTML = html;
  if (keepToast && keepToast.classList.contains('show')) kzRoot.appendChild(keepToast);
  kzRoot.style.setProperty('--sln-dim', String(kzDim));
}

/* ---------- Clicks ---------- */
function onClick(ev) {
  const el = ev.target.closest('[data-sln]');
  if (!el) return;
  const a = el.dataset.sln, v = el.dataset.v;
  if (a === 'stay') { ev.stopPropagation(); return; }
  if (a === 'undo') { const t = el.closest('.sln-toast'); if (t && t._undo) { t._undo(); t._undo = null; t.classList.remove('show'); render(); } return; }
  if (a === 'panel') { kzPanel = !kzPanel; clearTimeout(kzPanelTimer); if (kzPanel) kzPanelTimer = setTimeout(() => { kzPanel = false; render(); }, 10000); render(); return; }
  if (a === 'exit') {
    if (kzExitAt && Date.now() - kzExitAt < 4000) { kzExitAt = 0; closeNursery(); return; }
    kzExitAt = Date.now(); render();
    setTimeout(() => { if (kzExitAt && Date.now() - kzExitAt >= 3900) { kzExitAt = 0; render(); } }, 4000);
    return;
  }
  if (a === 'wake') {   // setting: keep the screen on (saved per device)
    kzWakeWanted = !!el.checked; lsSet('wake', kzWakeWanted);
    if (kzWakeWanted) wakeRequest(); else wakeRelease();
    clearTimeout(kzPanelTimer); kzPanelTimer = setTimeout(() => { kzPanel = false; render(); }, 10000);
    render(); return;
  }
  if (kzSheet) {
    if (a === 'ml-') kzSheet.ml = Math.max(0, (kzSheet.ml || 0) - 10);
    else if (a === 'ml+') kzSheet.ml = Math.min(1000, (kzSheet.ml || 0) + 10);
    else if (a === 'ml=') kzSheet.ml = Number(v);
    else if (a === 'milk') kzSheet.milk = v;
    else if (a === 'sheet-cancel') kzSheet = null;
    else if (a === 'sheet-save') { const s = kzSheet; kzSheet = null; try { s.save(s.ml, s.milk); } catch (e) { console.warn('[Baby night view]', e); } }
    render();
    return;
  }
  try {
    if (a === 'breast') ACT.breast(v);
    else if (a === 'switch') ACT.switchSide();
    else if (a === 'stop-feed') ACT.stopFeed();
    else if (a === 'bottle') ACT.bottle();
    else if (a === 'pump') ACT.pump(v);
    else if (a === 'stop-pump') ACT.stopPump();
    else if (a === 'diaper') ACT.diaper(v);
    else if (a === 'sleep') ACT.sleep();
    else return;
  } catch (e) { console.warn('[Baby night view]', e); }
  render();
}
function onInput(ev) {
  const el = ev.target;
  if (!el || el.dataset.sln !== 'dim') return;
  clearTimeout(kzPanelTimer); kzPanelTimer = setTimeout(() => { kzPanel = false; render(); }, 10000);
  kzDim = Math.min(1, Math.max(0.25, Number(el.value) / 100));
  lsSet('dim', kzDim);
  if (kzRoot) kzRoot.style.setProperty('--sln-dim', String(kzDim));
}

/* ---------- Screen stays on ---------- */
let kzWakeBusy = false;
async function wakeRequest() {
  if (!kzWakeWanted || kzWakeBusy || kzWake || !kzRoot || !('wakeLock' in navigator)) return;
  kzWakeBusy = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!kzRoot) { lock.release(); return; }   // closed while the browser was still deciding: do not keep the screen on
    kzWake = lock;
    lock.addEventListener('release', () => { if (kzWake === lock) kzWake = null; if (kzRoot && !kzSheet) render(); });
    if (!kzSheet) render();
  } catch (e) { kzWake = null; } finally { kzWakeBusy = false; }
}
function wakeRelease() { try { if (kzWake) kzWake.release(); } catch (e) { /* already gone */ } kzWake = null; }
function onVisible() { if (!document.hidden && kzRoot) { wakeRequest(); pull(); render(); } }

/* ---------- Open and close ---------- */
async function pull() { try { if (typeof slLoad === 'function') { await slLoad(); if (kzRoot && !kzSheet && !kzPanel) render(); } } catch (e) { /* offline: the copy on the device stays */ } }
function openNursery(memberId) {
  if (kzRoot && kzMember === memberId) return;   // already open (the core asks again on every role update)
  const k = kidOf(memberId);
  if (!k) return;
  closeNursery(true);
  kzMember = memberId; kzKidId = k.id; kzSheet = null; kzPanel = false; kzExitAt = 0;
  kzRoot = document.createElement('div');
  kzRoot.id = 'kzRoot';
  kzRoot.className = 'sln-root';
  kzRoot.addEventListener('click', onClick);
  kzRoot.addEventListener('input', onInput);
  document.body.appendChild(kzRoot);
  document.body.classList.add('sln-open');
  render();
  wakeRequest();
  clearInterval(kzTick); clearInterval(kzPull);
  kzTick = setInterval(() => { if (kzRoot && !kzSheet && !kzPanel) render(); }, 20000);   // clock and "ago" texts
  kzPull = setInterval(pull, 60000);                                                        // what was entered on another device
  pull();
}
function closeNursery(silent) {
  clearInterval(kzTick); clearInterval(kzPull); kzTick = kzPull = 0; clearTimeout(kzPanelTimer);
  wakeRelease();
  if (kzRoot) { kzRoot.remove(); kzRoot = null; }
  document.body.classList.remove('sln-open');
  const had = kzMember;
  kzMember = ''; kzKidId = ''; kzSheet = null; kzPanel = false;
  if (silent || !had) return;
  // like the close button of the kids' page: back to the profile selection or log out
  try {
    if (typeof isDashboardSession === 'function' && isDashboardSession()) { returnToDashboard(); return; }   // a profile opened with a PIN must not stay open
    if (typeof kidsOnlyActive === 'function' && kidsOnlyActive()) { logout(); return; }
  } catch (e) { /* only close */ }
}
document.addEventListener('visibilitychange', onVisible);

// What the add-on "Baby" hands to the core (js/sleep.js adds it to its registration)
window.SL_NIGHT = {
  provides: {
    'kidpage.has': (memberId) => !!kidOf(memberId),
    'kidpage.open': (memberId) => { openNursery(memberId); return true; },
    'kidpage.keepOpen': () => !!kzRoot && ((typeof isDashboardKidSession === 'function' && isDashboardKidSession()) || (typeof kidsOnlyActive === 'function' && kidsOnlyActive())),
    'kidpage.label': (memberId) => (kidOf(memberId) ? T('babyOnly') : ''),
  },
  ready: () => {   // load the baby data early, so the baby of a tapped member is known at once
    try {
      slLoad().then(() => {
        // a "baby page only" profile still sees the gate of pinn. -> open the nursery now
        if (!kzRoot && typeof kidGateNeeded === 'function' && kidGateNeeded()) {
          const me = isDashboardKidSession() ? dashboardKidMemberId() : (currentMember() || {}).id;
          if (me && kidOf(me)) { openKidPage(me); return; }
        }
        // first time on this device: the kids' page opened before the data was there -> swap it for the nursery
        if (kzRoot || typeof kidPageMemberId === 'undefined' || !kidPageMemberId || !kidOf(kidPageMemberId)) return;
        const id = kidPageMemberId;
        kidPageMemberId = null; clearInterval(kidPageTimer); kidPageTimer = null;
        const page = document.getElementById('kidPage'); if (page) page.className = 'hidden';
        openNursery(id);
      }).catch(() => { /* offline */ });
    } catch (e) { /* data not there */ }
  },
};
})();
