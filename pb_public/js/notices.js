/* pinn. – js/notices.js
   Part of the pinn. web app (pb_public/index.html). Loaded as a classic <script>, no build step:
   all top-level functions and variables share one global scope with the inline script in
   index.html and the other files in js/. Load order matters – see index.html.
   Loaded right before js/outlook.js (which stays last and starts the app with bootApp()).

   Contents (moved unchanged from index.html in 1.41.0, only the comments were translated):
   - Stacking of the notices at the top and the SOS helpers (hwLayout, hwBannerOffset, hwSosVibrate, hwSosBrowserPos)
   - Bell (notices) – open expenses, family news, version news, swipe to dismiss (nt…)
   Since 1.175.0 part of the add-on "Location" (addons/location, js/wayhome.js, js/shops.js): the shopping notice
   ("Going shopping?", lp…), the way home ("I'm on my way home", hw…, also its cards in the bell) and the shops with an
   address (laden…). The bell asks it through its services ("location.bell…", "shops.…").
   index.html only calls these functions later (when the user acts or from bootApp), never while
   it is still loading – that is why this file may come after the inline script. */

/* ==========================================================
   Notices at the top & SOS helpers
   ----------------------------------------------------------
   - Banners at the top stack below the header in this order: way home (#hwBanner) and shopping notice (#lpBanner) –
     both from the add-on "Location" since 1.175.0, missing without it –, the outlook (#abBanner) and the bell notice.
   - hwSosVibrate / hwSosBrowserPos: vibration and the location of the browser for the SOS buttons (core, js/family.js;
     the way-home popup of the add-on uses them too).
   ========================================================== */
// Banner below the header, the bell notice (if open) below it
function hwLayout() {
  const header = document.querySelector('#appShell > header');
  const top = Math.round((header ? header.getBoundingClientRect().bottom : 60) + 8);
  const b = document.getElementById('hwBanner');
  let next = top;
  if (b && !b.classList.contains('hidden')) {
    b.style.top = top + 'px';
    next = top + b.offsetHeight + 8;
  }
  // Shopping notice ("Going shopping?") below the way-home notice
  const lp = document.getElementById('lpBanner');
  if (lp && !lp.classList.contains('hidden')) {
    lp.style.top = next + 'px';
    next = next + lp.offsetHeight + 8;
  }
  // Outlook (weekly preview / monthly outlook) below the way-home notice
  const ab = document.getElementById('abBanner');
  if (ab && !ab.classList.contains('hidden')) {
    ab.style.top = next + 'px';
    next = next + ab.offsetHeight + 8;
  }
  const hint = document.getElementById('ntHint');
  if (hint && !hint.classList.contains('hidden')) hint.style.top = next + 'px';
}
function hwBannerOffset() {
  const b = document.getElementById('hwBanner');
  const hw = b && !b.classList.contains('hidden') ? b.offsetHeight + 8 : 0;
  const lpb = document.getElementById('lpBanner');
  const lp = lpb && !lpb.classList.contains('hidden') ? lpb.offsetHeight + 8 : 0;
  let ab = 0;
  try { ab = abBannerOffset(); } catch (e) { ab = 0; }
  return hw + lp + ab;
}

function hwSosVibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ } }
// Location from the browser only if it is already allowed (no prompt in an emergency), at most 2.5 seconds
async function hwSosBrowserPos() {
  try {
    if (!navigator.geolocation || !navigator.permissions || !navigator.permissions.query) return null;
    const st = await navigator.permissions.query({ name: 'geolocation' });
    if (!st || st.state !== 'granted') return null;
    return await new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), 2500);
      navigator.geolocation.getCurrentPosition(
        (p) => { clearTimeout(t); resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.round(p.coords.accuracy || 0) || null }); },
        () => { clearTimeout(t); resolve(null); },
        { enableHighAccuracy: true, timeout: 2500, maximumAge: 60000 }
      );
    });
  } catch (e) { return null; }
}

/* ==========================================================
   Bell (notices)
   ----------------------------------------------------------
   - Bell to the right of the family name: open expenses of planned shopping trips (ticked off, but no
     amount booked yet – whether by hand, on another device or automatically in the shop) and news
     from the version log that have not been read on this device yet.
   - When the app opens (and after a longer break) a notice appears as long as expenses are missing.
   - Shops (add-on "Location" since 1.175.0, js/laeden.js): one or more addresses (branches) per shopping list
     (Lists → Edit list). Open "Plan shopping" tasks are reported to the server; if a phone stays in the shop long enough,
     the server ticks off the task (ntApplyAuto notes it here).
   - Family news (/api/pinn/notices, pb_hooks/pinn-notices.js): new items on shopping lists, new lists
     and entries, planned meals, new recipes, tasks and events of the others. Tapping opens the matching
     page, swipe/× removes, "Clear all" empties the bell.
     The server never reports gift lists and private lists.
   ========================================================== */
var LS_NT_SEEN = 'pinn.notices.seen';
var LS_NT_HIDDEN_NEWS = 'pinn.notices.hidden';   // news dismissed one by one (versions)
var LS_NT_HIDDEN_HW = 'pinn.notices.waysHomeHidden';      // dismissed trips home (ID + state)
var LS_NT_ACT = 'pinn.notices.family';           // family news (per profile on the device)
var ntSwipe = null;            // swipe gesture in progress in the bell
var ntSwipeEndedAt = 0;        // ignore a click right after swiping
var ntClearing = false;        // "Clear all" is running (animation)
var ntRenderDeferred = false;  // redraw postponed during swipe/clear
var ntActMem = null;           // family news (cached in memory)
var ntActBusy = false;
var ntActLastFetch = 0;
var ntPanelSeenBefore = 0;     // "seen until" when the bell was opened (for the dots on new cards)
var ntUrlParams = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); } })();
var ntStarted = false;
var ntPanelOpen = false;
var ntKnownPending = null;     // plan IDs that were already open (for the notice on new ones)
var ntAutoAsked = new Set();   // plans for which the server has already been asked about "ticked off automatically"
var ntHiddenAt = 0;

/* ---------- small helpers ---------- */
function ntFamily() { return (currentUser() && currentUser().family) || ''; }
function ntReadLs(key) {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && v.family === ntFamily() ? v : null; } catch (e) { return null; }
}
function ntWriteLs(key, obj) {
  try { localStorage.setItem(key, JSON.stringify({ ...obj, family: ntFamily() })); } catch (e) { /* ignore */ }
}
function ntCmpVer(a, b) {
  const pa = String(a || '0').split('.').map(Number), pb = String(b || '0').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}
// Shorten a Nominatim address: without country, state and district
function ntShortAddr(name) {
  const parts = String(name || '').split(',').map(x => x.trim()).filter(Boolean)
    .filter(x => !/^(Deutschland|Germany|Österreich|Schweiz)$/i.test(x))
    .filter(x => !/^(Landkreis|Kreis|Regierungsbezirk|Verwaltungsgemeinschaft)\b/i.test(x))
    .filter(x => !/^(Baden-Württemberg|Bayern|Berlin|Brandenburg|Bremen|Hamburg|Hessen|Mecklenburg-Vorpommern|Niedersachsen|Nordrhein-Westfalen|Rheinland-Pfalz|Saarland|Sachsen|Sachsen-Anhalt|Schleswig-Holstein|Thüringen)$/i.test(x));
  return parts.slice(0, 5).join(', ').slice(0, 200);
}
function ntWhen(iso) {
  const t = typeof iso === 'number' ? iso : Date.parse(iso || '');
  if (!t) return '';
  const d = new Date(t);
  const today = new Date();
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  const hm = d.toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return tk('bell.todayAt', { time: hm });
  if (d.toDateString() === yest.toDateString()) return tk('bell.yesterdayAt', { time: hm });
  return tk('bell.dateAt', { date: d.toLocaleDateString(sysLocale(), { weekday: 'short', day: 'numeric', month: 'short' }), time: hm });
}
/* ---------- Bell: texts in the selected language ----------
   The bell's sentences consist of text and highlighted names (<b>…</b>). They come from the text keys
   "bell.…" of the language files (pb_public/i18n), the values are inserted only afterwards: ntK() escapes
   the text of the key and then puts in the values as ready-made HTML. The finished cards carry
   data-no-i18n – names and titles typed in freely stay unchanged that way. */
function ntK(key, vals) {
  const marks = {}, html = [];
  Object.keys(vals || {}).forEach(k => {
    if (k === 'n') { marks.n = vals.n; return; }
    marks[k] = '\u0001' + html.length + '\u0002';
    html.push(vals[k]);
  });
  return escapeHtml(tk(key, marks)).replace(/\u0001(\d+)\u0002/g, (m, i) => (html[+i] != null ? String(html[+i]) : ''));
}
// Fallback names the server inserts when a title is missing – translate exactly these words only
var NT_WORDS = {
  Jemand: 'lists.someone', Foto: 'bell.word.photo', Zettel: 'bell.word.note', Liste: 'bell.word.list', Umfrage: 'bell.word.poll',
  Countdown: 'bell.word.countdown', Dokument: 'bell.word.document', Vertrag: 'bell.word.contract', Fahrzeug: 'bell.word.vehicle',
  Buchung: 'bell.word.transaction', Einkaufsliste: 'bell.word.shoppingList', Kasse: 'bell.word.fund', Einkauf: 'bell.word.shopping',
};
function ntW(s) {
  s = String(s || '');
  return Object.prototype.hasOwnProperty.call(NT_WORDS, s) ? tk(NT_WORDS[s]) : s;
}
// Time like sosClock, but translated
function ntClock(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const t = tk('bell.clock', { time: d.toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' }) });
  return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString(sysLocale(), { day: '2-digit', month: '2-digit' }) + ', ' + t;
}
function ntDur(min) {
  const n = Math.max(1, Math.round(Number(min) || 0));
  return n >= 60 ? tk('bell.durHM', { h: Math.floor(n / 60), m: n % 60 }) : tk('loc.durMin', { n });
}
// Event suffix from the server ("Di 06.10., 14:00 Uhr") in the selected language
function ntEventZ(e) {
  const z = String((e && e.z) || '');
  if (!z) return z;
  const m = String((e && e.d) || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return z;
  const day = new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(sysLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' });
  const tm = z.match(/(\d\d:\d\d) Uhr/);
  return tm ? tk('bell.dateAt', { date: day, time: tm[1] }) : day;
}

// Note shopping trips ticked off by the server (add-on "Location", js/laeden.js) on the plan (for the text in the bell)
function ntApplyAuto(list) {
  let changed = false;
  shoppingPlans = shoppingPlans.map(p => {
    if (p.auto) return p;
    const x = list.find(e => e && (e.task || e.aufgabe) === p.id); // former keys: add-on Location 1.x
    if (!x) return p;
    changed = true;
    const lists = x.lists || x.listen;
    return { ...p, auto: { time: Number(x.time || x.zeit) || Date.now(), memberId: x.memberId || '', who: x.who || x.wer || '', minutes: Number(x.minutes || x.minuten) || 0, lists: Array.isArray(lists) ? lists : [] } };
  });
  if (changed) { persistState(); ntRefresh(); }
}

/* ==========================================================
   Bell
   ========================================================== */
function ntPurchases() {
  if (isCurrentUserGuest() || !isViewAllowed('finance')) return [];
  return shoppingPlans
    .filter(p => !p.bookedAt)
    .map(p => {
      const task = taskRecords.find(a => a.id === p.id);
      if (!task || !task.done) return null;
      const lists = p.listIds.map(id => getShoppingList(id)).filter(Boolean);
      return lists.length ? { plan: p, task, lists } : null;
    })
    .filter(Boolean)
    .sort((a, b) => String(b.task.doneAt || '').localeCompare(String(a.task.doneAt || '')));
}
function ntSeenVersion() {
  let v = '';
  try { v = localStorage.getItem(LS_NT_SEEN) || ''; } catch (e) { v = ''; }
  if (!v) {
    // First start with the bell: only show the newest version as new
    v = PINN_CHANGELOG[1] ? PINN_CHANGELOG[1].v : '0';
    try { localStorage.setItem(LS_NT_SEEN, v); } catch (e) { /* ignore */ }
  }
  return v;
}
function ntHiddenRead(key) {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch (e) { return []; }
}
function ntHiddenAdd(key, id, max) {
  const list = ntHiddenRead(key).filter(x => x !== id);
  list.push(String(id));
  try { localStorage.setItem(key, JSON.stringify(list.slice(-(max || 60)))); } catch (e) { /* ignore */ }
}
function ntNews() {
  const seen = ntSeenVersion();
  const hidden = new Set(ntHiddenRead(LS_NT_HIDDEN_NEWS));
  return PINN_CHANGELOG.map(changelogEntry).filter(e => !e.recap && ntCmpVer(e.v, seen) > 0 && !hidden.has(e.v));
}
function ntMarkNewsRead() {
  try { localStorage.setItem(LS_NT_SEEN, APP_VERSION); localStorage.removeItem(LS_NT_HIDDEN_NEWS); } catch (e) { /* ignore */ }
  ntRefresh();
}

/* ---------- Family news (shopping, lists, meals, recipes, tasks, events) ----------
   State per profile on the device: { family, user, list: [notice], seenAt (ms), hidden: { id: time } }
   A dismissed notice reappears if the same person changes more there later
   (the server merges that into the same notice, the time gets newer). */
var NT_ACT_MAX_AGE = 3 * 24 * 60 * 60 * 1000;
function ntActKey() {
  const u = currentUser();
  return { family: ntFamily(), user: (u && u.id) || '' };
}
function ntActState() {
  const k = ntActKey();
  if (ntActMem && ntActMem.family === k.family && ntActMem.user === k.user) return ntActMem;
  let st = null;
  try { st = JSON.parse(localStorage.getItem(LS_NT_ACT) || 'null'); } catch (e) { st = null; }
  if (!st || st.family !== k.family || st.user !== k.user || !Array.isArray(st.list)) {
    // First start: whatever is already there counts as seen (no flood at the bell)
    st = { family: k.family, user: k.user, list: [], seenAt: Date.now(), hidden: {} };
  }
  if (!st.hidden || typeof st.hidden !== 'object') st.hidden = {};
  if (!Number(st.seenAt)) st.seenAt = Date.now();
  // former kinds of a device cache of an older version ("aufgabe-ab" -> "task-done" …)
  st.list = st.list.map(x => (x && x.kind && x.kind !== 'push' && PINN_VOCAB.changed('noticeKind', x.kind)) ? ntActNormalize(x) : x).filter(Boolean);
  ntActMem = st;
  return st;
}
function ntActSave() {
  if (!ntActMem) return;
  try { localStorage.setItem(LS_NT_ACT, JSON.stringify(ntActMem)); } catch (e) { /* ignore */ }
}
// Notice of the family (English since 2.0.0): { id, kind, target, type, who, member, name, title, count, text, link,
// entries, time } – until then the app kept art, ziel, typ, wer, mitglied, titel, anzahl, eintraege, zeit (moved on the
// device by js/storagemove.js)
function ntActNormalize(raw) {
  const x = PINN_API_KEYS.toNew(raw || {});
  if (!x || !x.id || !x.kind) return null;
  return {
    // kind, target and type English since 2.0.0 stage F2 (js/vocab.js); a push notice keeps the tag of its message
    id: String(x.id), kind: PINN_VOCAB.value('noticeKind', String(x.kind)),
    target: x.kind === 'push' ? String(x.target || '') : PINN_VOCAB.value('noticeTarget', String(x.target || '')),
    type: x.kind === 'push' ? String(x.type || '') : PINN_VOCAB.value('noticeType', PINN_VOCAB.value('listType', String(x.type || ''))),
    who: String(x.who || ''), member: String(x.member || ''), name: String(x.name || ''),
    title: String(x.title || ''), count: Math.max(1, Number(x.count) || 1),
    text: String(x.text || ''), link: String(x.link || ''),
    entries: Array.isArray(x.entries) ? x.entries.filter(e => e && e.t).slice(0, 12) : [],
    time: Number(x.time) || Date.now(),
  };
}
// May this profile see the notice? (guests, child lock, private lists)
// The server only sends finances, contracts and documents to those allowed anyway (members of the cash box).
// Locked menus/areas (js/menulock.js, since 1.168.0): their activities are not shown in the bell
const NT_LOCK_KEYS = {
  'shopping': 'lists', 'shopping-list': 'lists', 'shopping-done': 'lists', 'shopping-removed': 'lists', 'shopping-list-renamed': 'lists', 'shopping-list-removed': 'lists',
  'list': 'lists', 'list-new': 'lists', 'list-done': 'lists', 'list-renamed': 'lists', 'list-removed': 'lists',
  'meal': 'recipes', 'recipe': 'recipes', 'task': 'tasks', 'task-done': 'tasks', 'event': 'calendar', 'pantry': 'pantry',
  'emergency-pass': ['family', 'family:gesundheit'],
  'expense': ['finance', 'finance:expenses'], 'settlement': ['finance', 'finance:expenses'], 'contract': ['finance', 'finance:contracts'],
  'vehicle': 'vehicles', 'vehicle-log': 'vehicles', 'document': 'documents',
};
function ntActAllowed(a) {
  if (NT_LOCK_KEYS[a.kind] && typeof mlsHidden === 'function' && mlsHidden(NT_LOCK_KEYS[a.kind])) return false;
  switch (a.kind) {
    case 'push': return true; // personal message to this profile
    case 'shopping': case 'shopping-list': case 'shopping-done': case 'shopping-removed':
    case 'shopping-list-renamed': case 'shopping-list-removed':
      return isViewAllowed('lists');
    case 'list': case 'list-new': case 'list-done': case 'list-renamed': case 'list-removed': {
      if (!isViewAllowed('lists')) return false;
      const l = familyLists.find(x => x.id === a.target);
      return !l || lsVisible(l); // deleted lists stay visible, other people's private ones never
    }
    case 'meal': return isViewAllowed('recipes') || isViewAllowed('overview');
    case 'recipe': return isViewAllowed('recipes');
    case 'task': case 'task-done': {
      if (!isViewAllowed('tasks')) return false;
      if (!childLockActive()) return true;
      return a.entries.some(e => e && taskRecords.some(x => x.id === e.id)); // own tasks only
    }
    case 'event': return isViewAllowed('calendar') || isViewAllowed('overview');
    case 'pantry': return isViewAllowed('pantry');
    case 'member': return true;
    case 'emergency-pass': return isViewAllowed('family');
    case 'expense': case 'settlement': case 'contract':
      return !isCurrentUserGuest() && isViewAllowed('finance');
    case 'vehicle': case 'vehicle-log':
      return !isCurrentUserGuest() && (isViewAllowed('vehicles') || isViewAllowed('finance'));
    case 'document': return !isCurrentUserGuest() && isViewAllowed('documents');
    // types that add-ons record (e.g. "pinnwand" of the add-on board, since 1.172.0) - hidden while the add-on is off
    default: return typeof paBellAllowed === 'function' && paBellAllowed(a);
  }
}
function ntActivities() {
  if (!ntStarted || !ntFamily()) return [];
  const st = ntActState();
  const me = st.user;
  const min = Date.now() - NT_ACT_MAX_AGE;
  const single = st.list
    .filter(a => a && a.time >= min && a.who !== me && !(st.hidden[a.id] && st.hidden[a.id] >= a.time))
    .filter(a => { try { return ntActAllowed(a); } catch (e) { return false; } })
    .map(a => {
      // Child lock: only name the own tasks in task notices
      if ((a.kind !== 'task' && a.kind !== 'task-done') || !childLockActive()) return a;
      const entries = a.entries.filter(e => e && taskRecords.some(x => x.id === e.id));
      return { ...a, entries: entries, count: Math.max(1, entries.length) };
    })
    .sort((a, b) => b.time - a.time);
  return ntActMergeDay(single);
}
// Several notices from the same person about the same thing on the same day (e.g. items added to Rewe
// in the morning and evening) appear as ONE notice: counts added up, entries merged, newest time
function ntActMergeDay(list) {
  const groups = new Map();
  list.forEach(a => {
    // Personal messages are already merged by the server (same tag) - never here
    const k = a.kind === 'push' ? 'push|' + a.id : [a.kind, a.target, a.who, new Date(a.time).toDateString()].join('|');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(a);
  });
  return Array.from(groups.values()).map(g => {
    if (g.length === 1) return { ...g[0], ids: [g[0].id] };
    const seen = new Set();
    const entries = [];
    g.forEach(a => a.entries.forEach(e => {
      const k = e.id ? 'i:' + e.id : 't:' + e.t;
      if (seen.has(k)) return;
      seen.add(k);
      entries.push(e);
    }));
    const head = g[0]; // newest first (list is sorted by time)
    return {
      ...head,
      ids: g.map(a => a.id),
      count: Math.max(entries.length, g.reduce((s, a) => s + (Number(a.count) || 1), 0) - (g.reduce((s, a) => s + a.entries.length, 0) - entries.length)),
      entries: entries.slice(0, 12),
      time: Math.max(...g.map(a => a.time)),
    };
  }).sort((a, b) => b.time - a.time);
}
// Mark all single notices of a (merged) card as done
function ntActHide(a) {
  const st = ntActState();
  (a.ids && a.ids.length ? a.ids : [a.id]).forEach(id => {
    const x = st.list.find(y => y.id === id);
    st.hidden[id] = Math.max(x ? x.time : 0, a.time || 0) || Date.now();
  });
  ntActSave();
}
function ntActUnseen() {
  if (!ntStarted) return [];
  const seen = ntActState().seenAt;
  return ntActivities().filter(a => a.time > seen);
}
function ntActMarkSeen() {
  const st = ntActState();
  const newest = ntActivities().reduce((m, a) => Math.max(m, a.time), 0);
  st.seenAt = Math.max(Date.now(), newest);
  ntActSave();
}
async function ntActFetch(force) {
  if (!ntStarted || ntActBusy || !ntFamily() || !familyRecordId) return;
  if (!force && Date.now() - ntActLastFetch < 20000) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  ntActBusy = true;
  ntActLastFetch = Date.now();
  try {
    const res = await apiFetch('/api/pinn/notices', { cache: 'no-store' });
    if (!res.ok) return; // 404: server files not installed yet
    const body = await res.json().catch(() => null);
    if (!body || !Array.isArray(body.notices)) return;
    const st = ntActState();
    const before = new Set(ntActUnseen().map(a => a.id + ':' + a.time));
    st.list = body.notices.map(ntActNormalize).filter(Boolean);
    Object.keys(st.hidden).forEach(id => { if (!st.list.some(a => a.id === id)) delete st.hidden[id]; });
    ntActSave();
    const fresh = ntActUnseen().filter(a => !before.has(a.id + ':' + a.time));
    if (fresh.length && !ntPanelOpen) ntRing();
    ntRefresh();
  } catch (e) {
    /* offline - try again next time */
  } finally {
    ntActBusy = false;
  }
}
function ntActWho(a) {
  const m = a.member && typeof memberById === 'function' ? memberById(a.member) : null;
  return { m, name: m ? memberLabelRaw(m) : (a.name || tk('lists.someone')) };
}
function ntActDate(ymd) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((d - today) / 86400000);
  if (diff === 0) return tk('bell.today');
  if (diff === 1) return tk('bell.tomorrow');
  return d.toLocaleDateString(sysLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' });
}
// Quotation marks of the selected language
function ntActQuote(t) {
  const q = tk('bell.quote', { text: '\u0001' }).split('\u0001');
  return escapeHtml(q[0]) + escapeHtml(ntW(t)) + escapeHtml(q[1] || '');
}
// Icon of a personal push message (by the first part of its "tag" – English since 2.0.0; the tags of add-ons are English once
// the add-on is adapted (board, health, security …), the former ones (pinnwand, laden, ortung, gesundheit, fahrzeug) stay known)
var NT_PUSH_ICONS = {
  event: '⏰', daily: '☀️', assignment: '📌', child: '⭐', all: '🎉', document: '📄',
  contract: '📝', fund: '💶', settlement: '💸', shopping: '🛒', task: '✅', birthday: '🎂', waste: '🗑️', update: '🆕', sos: '🆘',
  board: '🧷', health: '💧', security: '🛡️', poll: '📊', loan: '🤝', shop: '🛒', location: '📍', whereareyou: '📍', vehicle: '🚗', pets: '🐾', feeder: '🍽️',
  pinnwand: '🧷', laden: '🛒', ortung: '📍', gesundheit: '💧', fahrzeug: '🚗',
};
function ntEuro(v) { return typeof fmtEur === 'function' ? fmtEur(v) : (Math.round((v || 0) * 100) / 100).toFixed(2).replace('.', ',') + ' €'; }
function ntFundName(a) {
  const k = typeof fundById === 'function' ? fundById(a.target) : null;
  return k ? i18nT(fundDisplayName(k)) : (a.title ? ntW(a.title) : tk('bell.word.fund'));
}
// Who owes whom – from this profile's point of view (shared cash boxes only; calculated like under
// Finances → "Who owes whom" with all bookings of the cash box up to today)
function ntFundBalanceHtml(fundId) {
  try {
    if (!fundId || fundId !== activeFundId) return '';
    const k = fundById(fundId);
    if (!k || !fundIsShared(k)) return '';
    if (!expensesLoaded && !finServerList.length) return '';
    const me = currentMember() ? currentMember().id : '';
    const { bal, transfers } = fundBalances(k);
    if (!me || !(me in bal)) return '';
    const nm = id => { const m = fundPartById(id); return escapeHtml(m ? memberLabel(m) : '?'); };
    const mine = transfers.filter(t => t.from === me || t.to === me).map(t => t.from === me
      ? ntK('bell.youOwe', { name: nm(t.to), amount: `<b>${escapeHtml(ntEuro(t.amount))}</b>` })
      : ntK('bell.owesYou', { name: nm(t.from), amount: `<b>${escapeHtml(ntEuro(t.amount))}</b>` }));
    if (mine.length) return '⚖️ ' + mine.join(' · ');
    return Math.abs(bal[me] || 0) < 0.005 ? '⚖️ ' + escapeHtml(tk('bell.settled')) : '';
  } catch (e) { return ''; }
}
// Text, icon and subline of a notice (sentences via ntK – see "Bell: texts in the selected language")
function ntActText(a) {
  const who = ntActWho(a);
  const nm = `<b>${escapeHtml(who.name)}</b>`;
  const n = a.count;
  const first = a.entries[0] || { t: '' };
  const names = a.entries.map(e => ntW(e.t));
  const listNames = () => {
    const shown = escapeHtml(names.slice(0, 6).join(', '));
    return shown + (n > Math.min(6, names.length) ? ` … (${n})` : '');
  };
  const q = ntActQuote;
  const t = lsTypeSafe(a.type);
  const shopList = () => {
    const l = getShoppingList(a.target);
    return { l, name: `<b>${escapeHtml((l && l.name) || (a.title ? ntW(a.title) : tk('bell.word.shoppingList')))}</b>` };
  };
  const items = z => {
    const m = String(z || '').match(/^(\d+) Artikel$/);
    return m ? tk('bell.act.items', { n: Number(m[1]) }) : String(z || '');
  };
  switch (a.kind) {
    case 'push': {
      const text = String(a.text || '').trim();
      return {
        ico: NT_PUSH_ICONS[a.type] || '🔔',
        main: `<b>${escapeHtml(a.title || 'pinn.')}</b>`,
        sub: escapeHtml(text).replace(/\n/g, '<br>'),
        long: true,
      };
    }
    case 'shopping': {
      const { l, name } = shopList();
      return {
        ico: l ? shoppingListLogoHtml(l, 30) : '🛒',
        main: n === 1 ? ntK('bell.act.shopAdded', { name: nm, item: q(first.t), list: name }) : ntK('bell.act.shopAddedN', { name: nm, n, list: name }),
        sub: n === 1 ? '' : listNames(),
      };
    }
    case 'shopping-done': {
      const { l, name } = shopList();
      return {
        ico: l ? shoppingListLogoHtml(l, 30) : '🛒',
        main: n === 1 ? ntK('bell.act.shopChecked', { name: nm, item: q(first.t), list: name }) : ntK('bell.act.shopCheckedN', { name: nm, n, list: name }),
        sub: n === 1 ? '' : listNames(),
      };
    }
    case 'shopping-removed': {
      const { l, name } = shopList();
      return {
        ico: l ? shoppingListLogoHtml(l, 30) : '🛒',
        main: n === 1 ? ntK('bell.act.shopRemoved', { name: nm, item: q(first.t), list: name }) : ntK('bell.act.shopRemovedN', { name: nm, n, list: name }),
        sub: n === 1 ? '' : listNames(),
      };
    }
    case 'shopping-list':
      return { ico: '🛒', main: ntK('bell.act.shopListCreated', { name: nm, title: q(a.title || first.t) }), sub: '' };
    case 'shopping-list-renamed':
      return { ico: '🛒', main: ntK('bell.act.shopListRenamed', { name: nm, old: q(first.z || '…'), title: q(first.t) }), sub: '' };
    case 'shopping-list-removed':
      return { ico: '🗑️', main: ntK('bell.act.shopListDeleted', { name: nm, title: q(a.title || first.t) }), sub: '' };
    case 'list-new':
      return { ico: t.icon, main: ntK('bell.act.listCreated', { name: nm, title: q(a.title || first.t), type: escapeHtml(t.withArticle) }), sub: '' };
    case 'list-renamed':
      return { ico: t.icon, main: ntK('bell.act.listRenamed', { name: nm, old: q(first.z || '…'), type: escapeHtml(t.withArticle), title: q(first.t) }), sub: '' };
    case 'list-removed':
      return { ico: '🗑️', main: ntK('bell.act.listDeleted', { name: nm, title: q(a.title || first.t), type: escapeHtml(t.withArticle) }), sub: '' };
    case 'list': {
      if (a.type === 'wish') {
        return { ico: t.icon, main: n === 1 ? ntK('bell.act.wish', { name: nm, item: q(first.t) }) : ntK('bell.act.wishN', { name: nm, n }), sub: n === 1 ? escapeHtml(ntW(a.title)) : listNames() };
      }
      return {
        ico: t.icon,
        main: n === 1 ? ntK('bell.act.listAdded', { name: nm, item: q(first.t), list: q(a.title) }) : ntK('bell.act.listAddedN', { name: nm, n, list: q(a.title) }),
        sub: n === 1 ? escapeHtml(i18nT(t.label)) : listNames(),
      };
    }
    case 'list-done':
      return {
        ico: t.icon,
        main: n === 1 ? ntK('bell.act.listChecked', { name: nm, item: q(first.t), list: q(a.title) }) : ntK('bell.act.listCheckedN', { name: nm, n, list: q(a.title) }),
        sub: n === 1 ? escapeHtml(i18nT(t.label)) : listNames(),
      };
    case 'meal':
      return {
        ico: '🍽️',
        main: n === 1 ? ntK('bell.act.meal', { name: nm, meal: q(first.t), when: escapeHtml(ntActDate(first.d) || tk('bell.act.theWeek')) }) : ntK('bell.act.mealN', { name: nm, n }),
        sub: n === 1 ? '' : a.entries.slice(0, 6).map(e => escapeHtml(e.t) + (e.d ? ' (' + escapeHtml(ntActDate(e.d)) + ')' : '')).join(', '),
      };
    case 'recipe':
      return { ico: '📖', main: n === 1 ? ntK('bell.act.recipe', { name: nm, title: q(first.t) }) : ntK('bell.act.recipeN', { name: nm, n }), sub: n === 1 ? '' : listNames() };
    case 'task':
      return {
        ico: '✅',
        main: n === 1 ? ntK('bell.act.task', { name: nm, title: q(first.t) }) : ntK('bell.act.taskN', { name: nm, n }),
        sub: n === 1 ? (first.d ? escapeHtml(tk('bell.act.due', { when: ntActDate(first.d) })) : '') : listNames(),
      };
    case 'task-done':
      return {
        ico: '✔️',
        main: n === 1 ? ntK('bell.act.taskDone', { name: nm, title: q(first.t) }) : ntK('bell.act.taskDoneN', { name: nm, n }),
        sub: n === 1 ? (a.type === 'household' ? escapeHtml(tk('bell.act.household')) : '') : listNames(),
      };
    case 'event':
      return {
        ico: '📅',
        main: n === 1 ? ntK('bell.act.event', { name: nm, title: q(first.t) }) : ntK('bell.act.eventN', { name: nm, n }),
        sub: n === 1 ? escapeHtml(ntEventZ(first)) : a.entries.slice(0, 4).map(e => escapeHtml(e.t) + (e.z ? ' (' + escapeHtml(ntEventZ(e)) + ')' : '')).join(', '),
      };
    case 'pantry':
      return { ico: '🥫', main: n === 1 ? ntK('bell.act.pantry', { name: nm, item: q(first.t) }) : ntK('bell.act.pantryN', { name: nm, n }), sub: n === 1 ? '' : listNames() };
    case 'member': {
      const m = first.id && typeof memberById === 'function' ? memberById(first.id) : null;
      return {
        ico: m ? `<span class="nt-act-ico nt-ava" style="border-color:${escapeHtml(memberBorderColor(m))}">${memberAvatarInnerHTML(m)}</span>` : '👋',
        main: n === 1 ? ntK('bell.act.member', { name: nm, member: `<b>${escapeHtml(first.t)}</b>` }) : ntK('bell.act.memberN', { name: nm, n }),
        sub: n === 1 ? escapeHtml(first.z ? i18nT(first.z) : '') : listNames(),
      };
    }
    case 'emergency-pass':
      return { ico: '🩺', main: ntK('bell.act.emergencyCard', { name: nm, member: `<b>${escapeHtml(a.title || first.t)}</b>` }), sub: '' };
    case 'expense': {
      const sum = a.entries.reduce((x, e) => x + (Number(e.b) || 0), 0);
      const bal = ntFundBalanceHtml(a.target);
      const cname = escapeHtml(ntFundName(a));
      const isKind = z => /^\d+ Artikel$/.test(String(z || ''));
      let main;
      if (n === 1 && Number(first.b) < 0) main = ntK('bell.act.income', { name: nm, title: q(first.t), amount: `<b>${escapeHtml(ntEuro(-first.b))}</b>` });
      else if (n === 1 && first.z && !isKind(first.z)) main = ntK('bell.act.wentShopping', { name: nm, shop: `<b>${escapeHtml(first.z)}</b>`, amount: `<b>${escapeHtml(ntEuro(first.b))}</b>` });
      else if (n === 1) main = ntK('bell.act.booked', { name: nm, title: q(first.t), amount: `<b>${escapeHtml(ntEuro(first.b))}</b>` });
      else main = ntK('bell.act.expensesN', { name: nm, n, amount: `<b>${escapeHtml(ntEuro(sum))}</b>` });
      const details = n === 1 ? (isKind(first.z) ? escapeHtml(items(first.z)) : '') : a.entries.slice(0, 4).map(e => escapeHtml(isKind(e.z) ? ntW(e.t) : (e.z || ntW(e.t))) + ' ' + escapeHtml(ntEuro(e.b))).join(', ');
      return { ico: '💶', main, sub: [details, cname].filter(Boolean).join(' · '), extra: bal };
    }
    case 'settlement': {
      return { ico: '💸', main: ntK('bell.act.settlement', { name: nm, amount: `<b>${escapeHtml(ntEuro(first.b))}</b>` }), sub: escapeHtml(ntFundName(a)), extra: ntFundBalanceHtml(a.target) };
    }
    case 'vehicle-log': {
      const v = first.f ? paCall('vehicles.get', first.f) : null; // add-on "vehicles" (since 1.174.0)
      return {
        ico: '⛽',
        main: n === 1 ? ntK('bell.act.vehicleLog', { name: nm, title: q(first.t), amount: `<b>${escapeHtml(ntEuro(first.b))}</b>` }) : ntK('bell.act.vehicleLogN', { name: nm, n }),
        sub: [v ? escapeHtml(ntW(paCall('vehicles.name', v) || '')) : '', escapeHtml(ntFundName(a))].filter(Boolean).join(' · '),
        extra: ntFundBalanceHtml(a.target),
      };
    }
    case 'contract':
      return { ico: '📝', main: n === 1 ? ntK('bell.act.contract', { name: nm, title: q(first.t) }) : ntK('bell.act.contractN', { name: nm, n }), sub: [n === 1 ? escapeHtml(first.z || '') : listNames(), escapeHtml(ntFundName(a))].filter(Boolean).join(' · ') };
    case 'vehicle':
      return { ico: '🚗', main: n === 1 ? ntK('bell.act.vehicle', { name: nm, title: q(first.t) }) : ntK('bell.act.vehicleN', { name: nm, n }), sub: n === 1 ? escapeHtml(first.z || '') : listNames() };
    case 'document': {
      const cat = first.z && typeof docCategory === 'function' ? docCategory(first.z) : null;
      return {
        ico: (cat && cat.icon) || '📄',
        main: n === 1 ? ntK('bell.act.document', { name: nm, title: q(first.t) }) : ntK('bell.act.documentN', { name: nm, n }),
        sub: n === 1 ? escapeHtml(cat && i18nT(cat.label) ? i18nT(cat.label) : '') : listNames(),
      };
    }
    default: {
      // types of add-ons (js/extensions.js, since 1.172.0)
      const own = typeof paBellText === 'function' ? paBellText(a, { nm, n, first, listNames, q, k: ntK }) : null;
      if (own && own.main) return { ico: own.ico || '🔔', main: own.main, sub: own.sub || '' };
      return { ico: '🔔', main: nm, sub: '' };
    }
  }
}
// List type: icon, name ("Packing list") and – for the sentences – the name as the language uses it
// inside a sentence (German "die Packliste", English "the packing list" …)
var NT_LIST_TYPES = { einkauf: 'bell.listType.shop', pack: 'bell.listType.pack', gift: 'bell.listType.gift', wish: 'bell.listType.wish', check: 'bell.listType.check', idea: 'bell.listType.idea' };
function lsTypeSafe(id) {
  const t = (typeof lsType === 'function' && id) ? lsType(id) : null;
  const label = (t && t.one) || tk('bell.word.list');
  const withArticle = tk((t && NT_LIST_TYPES[t.id]) || 'bell.listType.list');
  return { icon: (t && t.icon) || '📋', label, withArticle };
}
function ntActCardHtml(a) {
  const x = ntActText(a);
  const isNew = a.time > ntPanelSeenBefore;
  const ico = /^</.test(String(x.ico)) ? x.ico : `<span class="nt-act-ico">${x.ico}</span>`;
  return `<div class="nt-card act${a.kind === 'push' ? ' push' : ''}" data-ntact="act" data-actid="${escapeHtml(a.id)}" data-ntkey="act:${escapeHtml(a.id)}" role="button" tabindex="0">
    <button type="button" class="nt-del" data-ntact="del" aria-label="${escapeHtml(tk('bell.removeNotice'))}" title="${escapeHtml(tk('common.remove'))}">×</button>
    <div class="nt-act-row">
      ${ico}
      <div class="min-w-0 flex-1"${a.kind === 'push' ? '' : ' data-no-i18n'}>
        <div class="nt-act-main">${isNew ? `<span class="nt-dot" aria-label="${escapeHtml(tk('bell.new'))}"></span>` : ''}${x.main}</div>
        ${x.sub ? `<div class="nt-act-sub${x.long ? ' long' : ''}">${x.sub}</div>` : ''}
        ${x.extra ? `<div class="nt-act-bal">${x.extra}</div>` : ''}
        <div class="nt-act-time">${escapeHtml(ntWhen(a.time))}</div>
      </div>
    </div>
  </div>`;
}
// Address a notice opens when tapped (same format as the links of the push messages)
function ntActLink(a) {
  const first = a.entries[0] || {};
  const one = a.count === 1 && first.id;
  const q = (k, v) => '/?' + k + '=' + encodeURIComponent(v || '1');
  switch (a.kind) {
    case 'push': return a.link || '/';
    case 'shopping': case 'shopping-list': case 'shopping-done': case 'shopping-removed': case 'shopping-list-renamed':
      return getShoppingList(a.target) ? q('list', a.target) : q('shopping');
    case 'shopping-list-removed': case 'list-removed': return q('shopping');
    case 'list': case 'list-new': case 'list-done': case 'list-renamed':
      return lsGetList(a.target) ? q('lists', a.target) : q('shopping');
    case 'meal': return q('meals', first.d);
    case 'recipe': return q('recipe', one ? first.id : '1');
    case 'task': case 'task-done': return q('task', one ? first.id : '1');
    case 'event': return q('event', first.d);
    case 'pantry': return q('pantry', one ? first.id : '1');
    case 'member': return q('member', first.id);
    case 'emergency-pass': return q('member', a.target);
    case 'expense': case 'settlement':
      return one ? q('expense', first.id) + '&fund=' + encodeURIComponent(a.target) : q('fund', a.target);
    case 'vehicle-log':
      return one && first.f ? q('vehicle', first.f) + '&fund=' + encodeURIComponent(a.target) : q('fund', a.target);
    case 'contract': return (one ? q('contract', first.id) + '&' : '/?') + 'fund=' + encodeURIComponent(a.target);
    case 'vehicle': return q('vehicle', one ? first.id : '1') + '&fund=' + encodeURIComponent(a.target);
    case 'document': return q('document', one ? first.id : '1');
    default: return (typeof paBellLink === 'function' && paBellLink(a, q)) || '/';
  }
}
// Tap: open the matching place (the notice is done with that)
function ntActOpen(id) {
  const a = ntActivities().find(x => x.id === id);
  if (!a) return;
  ntActHide(a);
  ntClosePanel();
  ntRefresh();
  ntOpenLink(ntActLink(a));
}
// Opens the place behind an app address (from the bell, from a push message tapped while the app
// is already open, or on start via ?aufgabe=… etc.). Result: true if recognised.
//   ?sos= ?wayHome= ?notices=1 ?expense=(&fund=) ?vehicle=(&fund=) ?contract=(&fund=) ?fund=
//   ?dokument= ?familie= ?mitglied= ?aufgabe= ?termin= ?rezept= ?essen= ?vorrat=
//   ?listen= (packing/check lists …) ?liste= (shopping list) ?einkauf=1      (value 1 = page only)
function ntUseQuery(k, v) {
  try { history.replaceState(null, '', location.pathname + '?' + k + '=' + encodeURIComponent(v) + location.hash); } catch (e) { /* ignore */ }
}
function ntSwitchFund(id) {
  if (!id || typeof fundById !== 'function' || !fundById(id)) return;
  if (activeFundId !== id) fundsSetActive(id);
}
function ntOpenLink(url) {
  let p;
  // English parameters since 2.0.0 (stage F2b); linkBoth keeps the former ones for add-ons (paOpenLink)
  try { p = new URL(PINN_VOCAB.linkBoth(String(url || '/')), location.origin).searchParams; } catch (e) { return false; }
  const g = k => p.get(k) || '';
  const real = v => v && v !== '1';
  try {
    if (typeof paOpenLink === 'function' && paOpenLink(p)) return true; // links of add-ons (js/extensions.js, since 1.171.0)
    if (g('outlook')) { abOpen(/^[a-z]{2,20}$/.test(g('outlook')) ? g('outlook') : 'week'); return true; } // week, month or a page of an add-on (since 1.172.0)
    if (g('birthday')) {
      setView('overview');
      if (memberById(g('birthday'))) setTimeout(() => ofsOpen(g('birthday')), 120);
      return true;
    }
    if (g('sos')) {
      if (sosEnabled()) { sosStarted = true; sosForceId = g('sos'); sosCheck(); }
      return true;
    }
    if (g('notices')) {
      const buys = ntPurchases();
      if (buys.length === 1) openShoppingPlanDone(buys[0].plan.id, buys[0].task.title);
      else ntOpenPanel();
      return true;
    }
    if (g('expense')) {
      if (isCurrentUserGuest() || !isViewAllowed('finance')) return true;
      const id = g('expense');
      const open = () => {
        const x = finServerList.find(e => e.id === id) || expenses.find(e => e.id === id);
        ntSwitchFund((x && x.kasse) || g('fund'));
        const log = paCall('vehicles.logById', id);
        if (log && isViewAllowed('vehicles')) { paCall('vehicles.open', log.vehicle); return; }
        setView('finance');
        finSetTab('expenses');
        const y = expenses.find(e => e.id === id);
        if (y) openExpenseModal({ expense: y });
      };
      if (!expensesLoaded) loadExpenses().then(open, open); else open();
      return true;
    }
    if (g('vehicle')) {
      if (isCurrentUserGuest()) return true;
      ntSwitchFund(g('fund'));
      // the add-on "vehicles" opens the vehicle itself (client.links, also right after the start); without it: the bookings
      if (typeof paEntry === 'function' && paEntry('vehicles')) return true;
      if (isViewAllowed('finance')) setView('finance');
      return true;
    }
    if (g('account')) { if (isViewAllowed('account')) setView('account'); return true; }
    if (g('contract')) {
      if (isCurrentUserGuest()) return true;
      ntSwitchFund(g('fund'));
      if (vtContract(g('contract'))) { ntUseQuery('contract', g('contract')); vtOpenFromUrl(); }
      else { setView('finance'); finSetTab('contracts'); }
      return true;
    }
    if (g('fund')) {
      if (isCurrentUserGuest() || !isViewAllowed('finance')) return true;
      if (fundById(g('fund'))) { ntSwitchFund(g('fund')); setView('finance'); }
      else { ntUseQuery('fund', g('fund')); fundOpenFromUrl(); }
      return true;
    }
    if (g('system')) { ntUseQuery('system', g('system')); sysOpenFromUrl(); return true; }
    if (g('log')) { ntUseQuery('log', g('log')); errLogOpenFromUrl(); return true; }
    if (g('document')) { ntUseQuery('document', g('document')); docOpenFromUrl(); return true; }
    if (g('family')) { ntUseQuery('family', g('family')); famOpenFromUrl(); return true; }
    if (g('member')) {
      if (isViewAllowed('family')) famOpenPass(g('member'));
      return true;
    }
    if (g('trip')) { setTimeout(() => wxOpen(g('trip')), 120); return true; }
    // 1.62: trip in the calendar → create a packing list (push from pb_hooks/pinn-packinglist.js)
    if (g('packingList')) {
      if (isViewAllowed('lists') && !isCurrentUserGuest()) {
        const pf = { title: g('title'), from: g('from'), until: g('until'), place: g('place'), kind: g('kind'), key: g('key') };
        const have = typeof calPackListForRange === 'function' && pf.from ? calPackListForRange(pf.from, pf.until || pf.from) : null;
        if (have) { setView('lists'); lsOpenList(have.id); } else setTimeout(() => lsStartPackFromEvent(pf), 120);
      }
      return true;
    }
    if (g('weather')) { setTimeout(() => wxOpen('home'), 120); return true; }
    if (g('task')) {
      if (!isViewAllowed('tasks')) return true;
      const id = g('task');
      setView('tasks');
      // Since 1.57: tasks with their own input (e.g. meter readings) open that input directly
      if (real(id) && taskRecords.some(t => t.id === id)) openTaskFromLink(id);
      return true;
    }
    if (g('event')) {
      if (isViewAllowed('calendar') && /^\d{4}-\d{2}-\d{2}$/.test(g('event'))) gsJumpToDay(g('event'));
      else setView(isViewAllowed('calendar') ? 'calendar' : 'overview');
      return true;
    }
    if (g('recipe')) {
      if (!isViewAllowed('recipes')) return true;
      setView('recipes');
      if (real(g('recipe')) && recipes.some(r => r.id === g('recipe'))) openRecipeDetailPage(g('recipe'));
      return true;
    }
    if (g('meals')) { setView(isViewAllowed('recipes') ? 'recipes' : 'overview'); return true; }
    if (g('pantry')) {
      if (!isViewAllowed('pantry')) return true;
      if (g('pantry') === 'expiry') { pantryOnlyExpiring = true; pantryGroupMode = 'expiry'; }
      setView('pantry');
      return true;
    }
    if (g('lists')) {
      if (!isViewAllowed('lists')) return true;
      setView('lists');
      if (lsGetList(g('lists'))) lsOpenList(g('lists'));
      return true;
    }
    if (g('list')) {
      if (!isViewAllowed('lists')) return true;
      setView('lists');
      if (getShoppingList(g('list'))) openShoppingList(g('list'));
      return true;
    }
    if (g('shopping')) { if (isViewAllowed('lists')) setView('lists'); return true; }
  } catch (e) { console.warn('Opening the link failed', url, e); }
  return false;
}
// The bell opens these addresses itself on start (the others - ?sos, ?heimweg, ?kasse, ?vertrag,
// ?dokument, ?pinnwand, ?familie - are already handled by their own sections during start-up)
// (English since 2.0.0 stage F2b; pet is a parameter of the add-on Pets)
var NT_START_LINKS = ['packingList', 'birthday', 'pet', 'trip', 'weather', 'outlook', 'expense', 'vehicle', 'member', 'task', 'event', 'recipe', 'meals', 'pantry', 'lists', 'shopping', 'account'];

// Number on the bell: open expenses, running trips home, unread news and new family notices
function ntUpdateBadge() {
  const btn = document.getElementById('ntBellBtn');
  if (!btn) return { buys: [] };
  const buys = ntPurchases();
  const news = ntNews();
  const hwN = Number(paCall('location.bellActive')) || 0; // running ways home (add-on "Location")
  const actN = ntActUnseen().length;
  const addN = typeof paNotices === 'function' ? paNotices().length : 0;
  const n = buys.length + news.length + hwN + actN + addN;
  const badge = document.getElementById('ntBellBadge');
  badge.textContent = n > 9 ? '9+' : String(n);
  badge.classList.toggle('hidden', !n);
  badge.classList.toggle('soft', !buys.length && !hwN);
  btn.classList.toggle('has', !!buys.length || !!hwN);
  btn.setAttribute('aria-label', n ? tk('bell.ariaN', { n }) : tk('app.notifications'));
  return { buys };
}
function ntRefresh() {
  const btn = document.getElementById('ntBellBtn');
  if (!btn) return;
  if (!familyRecordId || !ntStarted) { btn.classList.add('hidden'); return; }
  btn.classList.remove('hidden');
  const { buys } = ntUpdateBadge();
  // Newly open expenses (e.g. just ticked off in the shop) -> show notice
  const ids = buys.map(b => b.plan.id);
  if (ntKnownPending) {
    const fresh = ids.filter(id => !ntKnownPending.has(id) && id !== planDoneTaskId);
    if (fresh.length) { ntRing(); setTimeout(ntShowHint, 450); } // check after the booking popup that may open right away
  }
  ntKnownPending = new Set(ids);
  if (!buys.length) ntHideHint();
  // Was one of them ticked off automatically? Ask the server once
  const ask = buys.filter(b => !b.plan.auto && !ntAutoAsked.has(b.plan.id));
  if (ask.length) { ask.forEach(b => ntAutoAsked.add(b.plan.id)); paCall('shops.sync', true); }
  if (ntPanelOpen) ntRenderPanel();
}
function ntRing() {
  const btn = document.getElementById('ntBellBtn');
  if (!btn) return;
  btn.classList.remove('ring');
  void btn.offsetWidth;
  btn.classList.add('ring');
}

/* ---------- Panel ---------- */
function ntPanelEl() {
  let el = document.getElementById('ntPanel');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ntPanel';
    el.className = 'nt-panel hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', tk('app.notifications'));
    document.body.appendChild(el);
    el.addEventListener('click', ntPanelClick);
    ntWireSwipe(el);
  }
  return el;
}
function ntPlacePanel() {
  const el = ntPanelEl();
  const btn = document.getElementById('ntBellBtn');
  const r = btn.getBoundingClientRect();
  el.style.top = Math.round(r.bottom + 8) + 'px';
  if (window.innerWidth < 520) { el.style.left = '8px'; el.style.right = '8px'; el.style.width = 'auto'; }
  else {
    const w = Math.min(400, window.innerWidth - 16);
    el.style.width = w + 'px';
    el.style.right = 'auto';
    el.style.left = Math.round(Math.max(8, Math.min(r.left - 16, window.innerWidth - w - 8))) + 'px';
  }
}
function ntOpenPanel() {
  ntHideHint();
  ntPanelOpen = true;
  ntPanelSeenBefore = ntActState().seenAt;
  ntRenderPanel();
  ntPlacePanel();
  ntPanelEl().classList.remove('hidden');
  // New family notices now count as seen (dots stay while the bell is open)
  ntActMarkSeen();
  ntUpdateBadge();
  ntActFetch(false);
}
function ntClosePanel() {
  ntPanelOpen = false;
  const el = document.getElementById('ntPanel');
  if (el) el.classList.add('hidden');
}
function ntBuyCardHtml(b) {
  const a = b.plan.auto;
  const shops = b.lists.map(l => l.name || '').filter(Boolean).join(', ');
  const autoTxt = a ? escapeHtml(a.minutes ? tk('bell.buy.autoAfter', { dur: ntDur(a.minutes) }) : tk('bell.buy.auto')) + (a.who ? ' · ' + escapeHtml(a.who) : '') : '';
  return `<div class="nt-card buy" data-ntplan="${escapeHtml(b.plan.id)}" data-ntkey="buy:${escapeHtml(b.plan.id)}">
    <button type="button" class="nt-del" data-ntact="del" aria-label="${escapeHtml(tk('bell.removeNotice'))}" title="${escapeHtml(tk('common.remove'))}">×</button>
    <div class="flex items-center gap-2.5">
      <div class="nt-logos">${b.lists.slice(0, 3).map(l => shoppingListLogoHtml(l, 30)).join('')}</div>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium leading-snug truncate">${escapeHtml(b.task.title || tk('lists.type.shop'))}</div>
        <div class="text-[11px] text-ink/55 leading-snug">${escapeHtml(shops)}${b.task.doneAt || a ? ' · ' + escapeHtml(ntWhen(b.task.doneAt || (a && a.time))) : ''}</div>
        ${autoTxt ? `<div class="text-[11px] text-ink/55 leading-snug" data-no-i18n>📍 ${autoTxt}</div>` : ''}
      </div>
    </div>
    <div class="flex gap-2 mt-2.5">
      <button type="button" class="fz-mini-btn primary flex-1" data-ntact="book">💶 ${escapeHtml(tk('bell.buy.enterAmount'))}</button>
      <button type="button" class="fz-mini-btn" data-ntact="skip">${escapeHtml(tk('bell.buy.withoutAmounts'))}</button>
    </div>
  </div>`;
}
// Notice of an add-on: a tap runs what the add-on gave along, × / swiping hides it on this device
function ntAddonCardHtml(n) {
  return `<div class="nt-card addon" data-ntact="addon" data-ntkey="addon:${escapeHtml(n.key)}" data-addonkey="${escapeHtml(n.key)}" role="button" tabindex="0">
    <button type="button" class="nt-del" data-ntact="del" aria-label="${escapeHtml(tk('bell.removeNotice'))}" title="${escapeHtml(tk('common.remove'))}">×</button>
    <div class="flex items-start gap-2.5">
      <span class="text-lg leading-none">${escapeHtml(n.icon)}</span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium leading-snug">${escapeHtml(n.title)}</div>
        ${n.text ? `<div class="text-[11px] text-ink/55 leading-snug">${escapeHtml(n.text)}</div>` : ''}
        <div class="text-[11px] text-ink/40 leading-snug">${escapeHtml(paName(n.addon))}${n.when ? ' · ' + escapeHtml(ntWhen(n.when)) : ''}</div>
      </div>
    </div>
  </div>`;
}
function ntNewsHtml(e) {
  const sym = { new: '+', info: '~', fix: '*' };
  // Version log in German or English (js/versionlog.js); the English texts are loaded once, then drawn again
  if (changelogLang() === 'en' && !window.PINN_CHANGELOG_EN) changelogLoadEnglish().then(() => { if (window.PINN_CHANGELOG_EN) ntRenderPanel(); });
  const L = changelogText(e);
  return `<div class="nt-card news" data-ntact="log" data-ntkey="news:${escapeHtml(e.v)}" role="button" tabindex="0" title="${escapeHtml(tk('bell.viewInLog'))}">
    <button type="button" class="nt-del" data-ntact="del" aria-label="${escapeHtml(tk('bell.removeNotice'))}" title="${escapeHtml(tk('common.remove'))}">×</button>
    <div class="flex items-baseline justify-between gap-2">
      <span class="text-sm font-medium">${escapeHtml(L.title)}</span>
      <span class="text-[11px] text-ink/40 shrink-0">v${escapeHtml(e.v)} · ${escapeHtml(changelogEntry(e).date)}</span>
    </div>
    <ul class="nt-pts">${(L.points || []).map(p => `<li class="t-${escapeHtml(p[0])}"><span>${sym[p[0]] || '·'}</span><span>${escapeHtml(p[1])}</span></li>`).join('')}</ul>
  </div>`;
}
function ntRenderPanel() {
  const el = ntPanelEl();
  // Do not redraw in the middle of a swipe gesture or during "Clear all"
  if (ntClearing || (ntSwipe && ntSwipe.lock === 'x')) { ntRenderDeferred = true; return; }
  ntRenderDeferred = false;
  const buys = ntPurchases();
  const news = ntNews();
  const hws = String(paCall('location.bellHtml') || ''); // ways home (add-on "Location": its section with the cards)
  const acts = ntActivities();
  const adds = typeof paNotices === 'function' ? paNotices() : []; // notices of add-ons (js/extensions.js)
  const any = buys.length || news.length || hws || acts.length || adds.length;
  let html = `<div class="nt-head">
      <span class="font-head text-lg">${escapeHtml(tk('app.notifications'))}</span>
      <span class="flex items-center gap-1">
        ${any ? '<button type="button" class="nt-clear" data-ntact="clear">' + escapeHtml(tk('bell.deleteAll')) + '</button>' : ''}
        <button type="button" class="nt-x" data-ntact="close" aria-label="${escapeHtml(tk('common.close'))}">×</button>
      </span>
    </div>`;
  if (hws) html += hws;
  if (buys.length) {
    html += `<div class="nt-sec">${escapeHtml(tk('bell.sec.addExpenses'))}</div>` + buys.map(ntBuyCardHtml).join('');
  }
  const mine = acts.filter(a => a.kind === 'push');
  const family = acts.filter(a => a.kind !== 'push');
  if (mine.length) {
    html += `<div class="nt-sec">${escapeHtml(tk('bell.sec.forYou'))}</div>` + mine.map(ntActCardHtml).join('');
  }
  if (family.length) {
    html += `<div class="nt-sec">${escapeHtml(tk('bell.sec.newFamily'))}</div>` + family.map(ntActCardHtml).join('');
  }
  if (adds.length) {
    html += `<div class="nt-sec">${escapeHtml(tk('addon.bellSection'))}</div>` + adds.map(ntAddonCardHtml).join('');
  }
  if (news.length) {
    html += `<div class="nt-sec flex items-center justify-between"><span>${escapeHtml(tk('bell.sec.newPinn'))}</span><button type="button" class="nt-link" data-ntact="read">${escapeHtml(tk('bell.read'))}</button></div>` + news.map(ntNewsHtml).join('');
  }
  if (!any) {
    html += `<div class="nt-empty"><div class="text-3xl mb-1">✨</div><div class="text-sm">${escapeHtml(tk('bell.allDone'))}</div><div class="text-[11px] text-ink/45 mt-1">${escapeHtml(tk('bell.emptyInfo'))}</div></div>`;
  }
  if (any) html += `<div class="nt-swipe-tip">${escapeHtml(tk('bell.swipeTip'))}</div>`;
  el.innerHTML = html;
}
function ntPanelClick(e) {
  if (Date.now() - ntSwipeEndedAt < 450 || ntClearing) { e.preventDefault(); e.stopPropagation(); return; }
  const b = e.target.closest('[data-ntact]');
  if (!b) return;
  const card = b.closest('[data-ntplan]');
  const planId = card ? card.dataset.ntplan : '';
  switch (b.dataset.ntact) {
    case 'close': ntClosePanel(); break;
    case 'del': {
      e.stopPropagation();
      const c = b.closest('[data-ntkey]');
      if (c && ntDismissAllowed(c)) ntAnimateOut(c, 1, () => ntDismissCommit(c.dataset.ntkey));
      break;
    }
    case 'hw': ntClosePanel(); paCall('location.openWayHome', b.dataset.hwid || ''); break;
    case 'act': ntActOpen(b.dataset.actid || ''); break;
    case 'addon': { const k = b.dataset.addonkey || ''; ntClosePanel(); if (typeof paNoticeOpen === 'function') paNoticeOpen(k); break; }
    case 'clear': e.stopPropagation(); ntClearAll(); break;
    case 'read': ntMarkNewsRead(); break;
    case 'log': ntClosePanel(); ntMarkNewsRead(); openChangelogTerminal(); break;
    case 'book': {
      const t = taskRecords.find(a => a.id === planId);
      ntClosePanel();
      openShoppingPlanDone(planId, t ? t.title : tk('lists.type.shop'));
      break;
    }
    case 'skip': {
      if (!confirm(tk('bell.buy.skipConfirm'))) return;
      shoppingPlans = shoppingPlans.map(p => p.id === planId ? { ...p, bookedAt: new Date().toISOString(), skipped: true } : p);
      persistState();
      renderTasks();
      ntRefresh();
      break;
    }
  }
}

/* ---------- Removing notices: swipe (touch) & × (desktop) ---------- */
// Shopping: is completed like "Without amounts" – so ask first
function ntDismissAllowed(card) {
  const key = String(card.dataset.ntkey || '');
  if (!key.startsWith('buy:')) return true;
  return confirm(tk('bell.buy.skipConfirm'));
}
function ntDismissCommit(key, noRefresh) {
  key = String(key || '');
  const i = key.indexOf(':');
  const kind = key.slice(0, i), id = key.slice(i + 1);
  if (!id) return;
  if (kind === 'news') ntHiddenAdd(LS_NT_HIDDEN_NEWS, id, 40);
  else if (kind === 'hw') id.split(',').filter(Boolean).forEach(k => ntHiddenAdd(LS_NT_HIDDEN_HW, k, 60));
  else if (kind === 'act') {
    const a = ntActivities().find(x => x.id === id);
    if (a) ntActHide(a);
    else {
      const st = ntActState();
      const x = st.list.find(y => y.id === id);
      st.hidden[id] = x ? x.time : Date.now();
      ntActSave();
    }
  } else if (kind === 'addon') {
    if (typeof paNoticeDismiss === 'function') paNoticeDismiss(id);
  } else if (kind === 'buy') {
    shoppingPlans = shoppingPlans.map(p => p.id === id ? { ...p, bookedAt: new Date().toISOString(), skipped: true } : p);
    if (!noRefresh) { persistState(); renderTasks(); }
  }
  if (!noRefresh) ntRefresh();
}
// Slide the card out, then collapse its height, then apply
function ntAnimateOut(card, dir, done) {
  if (card._ntOut) return;
  card._ntOut = true;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { done(); return; }
  card.style.transition = 'transform .2s ease-in, opacity .2s ease-in';
  card.style.transform = `translateX(${dir < 0 ? '-' : ''}115%)`;
  card.style.opacity = '0';
  setTimeout(() => ntCollapse(card, done), 200);
}
function ntSnapBack(card) {
  card.style.transition = 'transform .22s ease, opacity .22s ease';
  card.style.transform = '';
  card.style.opacity = '';
  setTimeout(() => { if (!card._ntOut) card.style.transition = ''; }, 240);
}
/* Swiping with touch gestures (more reliable than pointer events on iPhone/iPad):
   - the direction is fixed after a few pixels; horizontal keeps the panel still (no scrolling along)
   - a short, quick flick is enough, otherwise from a good quarter of the card width
   - the panel is not redrawn during the gesture (otherwise the card gets lost) */
function ntWireSwipe(panel) {
  let s = null;
  const finish = () => {
    const cur = s;
    s = null;
    ntSwipe = null;
    if (!cur || cur.lock !== 'x') return;
    ntSwipeEndedAt = Date.now();
    const card = cur.card;
    card.classList.remove('nt-dragging');
    const fast = Math.abs(cur.vx) > 0.35 && Math.abs(cur.dx) > 24 && Math.sign(cur.vx) === Math.sign(cur.dx);
    if (Math.abs(cur.dx) > cur.w * 0.28 || fast) {
      if (!ntDismissAllowed(card)) { ntSnapBack(card); if (ntRenderDeferred) setTimeout(ntRenderPanel, 260); return; }
      const dir = cur.dx < 0 ? -1 : 1;
      // let it fly on from the current position
      card.style.transition = 'transform .18s ease-out, opacity .18s ease-out';
      card.style.transform = `translate3d(${dir * (cur.w + 40)}px,0,0)`;
      card.style.opacity = '0';
      card._ntOut = true;
      setTimeout(() => ntCollapse(card, () => ntDismissCommit(card.dataset.ntkey)), 180);
    } else {
      ntSnapBack(card);
      if (ntRenderDeferred) setTimeout(ntRenderPanel, 260);
    }
  };
  panel.addEventListener('touchstart', (e) => {
    if (ntClearing || e.touches.length !== 1) { s = null; return; }
    const card = e.target.closest('.nt-card[data-ntkey]');
    if (!card || card._ntOut) { s = null; return; }
    const t = e.touches[0];
    s = { card, x0: t.clientX, y0: t.clientY, dx: 0, lock: '', vx: 0, lastX: t.clientX, lastT: Date.now(), w: card.offsetWidth || 300 };
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (!s) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - s.x0, dy = t.clientY - s.y0;
    if (!s.lock) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.1) { s = null; return; } // rather vertical: scroll the list
      s.lock = 'x';
      ntSwipe = s;
      s.card.classList.add('nt-dragging');
      s.card.style.transition = 'none';
    }
    if (e.cancelable) e.preventDefault();
    const now = Date.now();
    const v = (t.clientX - s.lastX) / Math.max(1, now - s.lastT);
    s.vx = s.vx * 0.3 + v * 0.7;
    s.lastX = t.clientX; s.lastT = now;
    s.dx = dx;
    s.card.style.transform = `translate3d(${dx}px,0,0)`;
    s.card.style.opacity = String(Math.max(0.3, 1 - Math.abs(dx) / (s.w * 1.2)));
  }, { passive: false });
  panel.addEventListener('touchend', finish);
  panel.addEventListener('touchcancel', finish);
}
// Collapse the height of a card (already slid out)
function ntCollapse(card, done) {
  const h = card.offsetHeight;
  card.style.height = h + 'px';
  card.style.overflow = 'hidden';
  void card.offsetHeight;
  card.style.transition = 'height .2s ease, margin .2s ease, padding .2s ease, border-width .2s ease';
  card.style.height = '0px';
  card.style.marginBottom = '0px';
  card.style.paddingTop = '0px';
  card.style.paddingBottom = '0px';
  card.style.borderWidth = '0px';
  setTimeout(done, 210);
}
// "Clear all": cards glide out to the left, slightly staggered, the list empties, then "All done"
function ntClearAll() {
  if (ntClearing) return;
  const panel = ntPanelEl();
  const cards = Array.from(panel.querySelectorAll('.nt-card[data-ntkey]'));
  if (!cards.length) return;
  const buyN = cards.filter(c => String(c.dataset.ntkey).startsWith('buy:')).length;
  if (buyN && !confirm(tk('bell.clearConfirmBuys', { n: buyN }))) return;
  const keys = cards.map(c => c.dataset.ntkey);
  const commit = () => {
    keys.forEach(k => ntDismissCommit(k, true));
    if (buyN) { persistState(); renderTasks(); }
    ntClearing = false;
    ntRefresh();
    ntRenderPanel();
  };
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { commit(); return; }
  ntClearing = true;
  const btn = panel.querySelector('[data-ntact="clear"]');
  if (btn) btn.disabled = true;
  // hide section headings and tip
  panel.querySelectorAll('.nt-sec, .nt-swipe-tip').forEach(x => {
    x.style.transition = 'opacity .25s ease';
    x.style.opacity = '0';
  });
  const step = Math.max(45, Math.min(110, Math.round(900 / cards.length)));
  cards.forEach((card, i) => {
    card._ntOut = true;
    setTimeout(() => {
      card.style.transition = 'transform .34s cubic-bezier(.45,0,.75,.4), opacity .34s ease-in';
      card.style.transform = 'translate3d(-115%,0,0)';
      card.style.opacity = '0';
      setTimeout(() => ntCollapse(card, () => {}), 300);
    }, i * step);
  });
  setTimeout(() => {
    panel.querySelectorAll('.nt-sec, .nt-swipe-tip').forEach(x => {
      x.style.transition = 'max-height .2s ease, margin .2s ease';
      x.style.maxHeight = x.offsetHeight + 'px';
      x.style.overflow = 'hidden';
      void x.offsetHeight;
      x.style.maxHeight = '0px';
      x.style.margin = '0px';
    });
    setTimeout(commit, 220);
  }, (cards.length - 1) * step + 300 + 220);
}

/* ---------- Notice when opening ---------- */
function ntShowHint() {
  const buys = ntPurchases();
  if (!buys.length || ntPanelOpen) return;
  if (!document.getElementById('shoppingPlanDoneModal').classList.contains('hidden')) return;
  let el = document.getElementById('ntHint');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ntHint';
    el.className = 'nt-hint hidden';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-nthint]');
      if (!b) return;
      if (b.dataset.nthint === 'x') { ntHideHint(); return; }
      const list = ntPurchases();
      ntHideHint();
      if (list.length === 1) openShoppingPlanDone(list[0].plan.id, list[0].task.title);
      else ntOpenPanel();
    });
  }
  const one = buys.length === 1 ? buys[0] : null;
  el.innerHTML = `<span class="text-xl leading-none">🛒</span>
    <span class="min-w-0 flex-1 text-sm leading-snug">${one
      ? ntK('bell.hint.oneDone', { title: `<b>${escapeHtml(one.task.title || tk('lists.type.shop'))}</b>` })
      : ntK('bell.hint.many', { n: buys.length })}</span>
    <button type="button" class="nt-hint-btn" data-nthint="go">${escapeHtml(one ? tk('fund.enter') : tk('common.view'))}</button>
    <button type="button" class="nt-hint-x" data-nthint="x" aria-label="${escapeHtml(tk('common.close'))}">×</button>`;
  const header = document.querySelector('#appShell > header');
  el.style.top = Math.round((header ? header.getBoundingClientRect().bottom : 60) + 8 + hwBannerOffset()) + 'px';
  el.classList.remove('hidden');
}
function ntHideHint() {
  const el = document.getElementById('ntHint');
  if (el) el.classList.add('hidden');
}

/* ---------- Start & wiring ---------- */
function ntStart() {
  ntStarted = true;
  // Outlook: check the banner (finances may only be loaded a little later)
  try { abStart(); setTimeout(() => { try { abRenderBanner(); } catch (e) { /* ignore */ } }, 5000); } catch (e) { /* ignore */ }
  ntActMem = null; // profile may have changed (dashboard)
  ntRefresh();
  ntActFetch(true);
  if (!isCurrentUserGuest()) {
    paCall('shops.start'); // shops with an address (add-on "Location"): send what is queued, report the planned trips
  }
  // From a push message: ?notices=1 (enter amount) or ?list=<ID> (arrived at the shop); until 2.0.0 ?hinweise / ?liste
  const wantPanel = ntUrlParams.get('notices');
  const listId = ntUrlParams.get('list');
  if (wantPanel || listId) {
    try {
      const q = new URLSearchParams(location.search);
      PINN_VOCAB.dropParam(q, 'notices'); PINN_VOCAB.dropParam(q, 'list');
      const rest = q.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    } catch (e) { /* ignore */ }
  }
  if (listId && getShoppingList(listId) && isViewAllowed('lists')) {
    setView('lists');
    openShoppingList(listId);
  }
  // From a push message or a notice: open ?task=, ?event=, ?expense= … directly
  const linkKey = NT_START_LINKS.find(k => ntUrlParams.get(k));
  if (linkKey) {
    const target = '/?' + ntUrlParams.toString();
    try {
      const q = new URLSearchParams(location.search);
      NT_START_LINKS.concat(['fund', 'title', 'from', 'until', 'place', 'kind', 'key', 'person']).forEach(k => PINN_VOCAB.dropParam(q, k));
      const rest = q.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    } catch (e) { /* ignore */ }
    ntUrlParams = new URLSearchParams('');
    setTimeout(() => ntOpenLink(target), 50);
  }
  if (wantPanel) {
    const buys = ntPurchases();
    if (buys.length === 1) openShoppingPlanDone(buys[0].plan.id, buys[0].task.title);
    else ntOpenPanel();
  } else {
    setTimeout(ntShowHint, 900);
  }
}
(function wireBell() {
  const btn = document.getElementById('ntBellBtn');
  if (!btn) return;
  btn.classList.add('hidden');
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (ntPanelOpen) ntClosePanel(); else ntOpenPanel();
  });
  document.addEventListener('click', (e) => {
    if (!ntPanelOpen) return;
    if (!e.target.isConnected) return; // panel was just redrawn
    if (e.target.closest('#ntPanel') || e.target.closest('#ntBellBtn')) return;
    ntClosePanel();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ntPanelOpen) ntClosePanel(); });
  window.addEventListener('resize', () => { if (ntPanelOpen) ntPlacePanel(); });
  // Service worker: new push message -> reload the bell immediately; notification tapped while
  // pinn. is open -> open the matching place (SOS and way home open their sections themselves)
  try {
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (ev) => {
      const d = ev.data || {};
      if (d.type === 'pinn-push') {
        if (ntStarted) setTimeout(() => ntActFetch(true), 1200);
        return;
      }
      if (d.type !== 'pinn-open' || !ntStarted) return;
      let p = null;
      try { p = new URL(PINN_VOCAB.linkBoth(String(d.url || '/')), location.origin).searchParams; } catch (e) { p = null; }
      if (!p || p.get('sos') || p.get('wayHome')) return;
      ntOpenLink(d.url);
      ntActFetch(true);
    });
  } catch (e) { /* ignore */ }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { ntHiddenAt = Date.now(); return; }
    if (!ntStarted) return;
    paCall('shops.flush');
    ntActFetch(true);
    // After a longer break this counts like opening again: show open expenses again
    if (ntHiddenAt && Date.now() - ntHiddenAt > 10 * 60 * 1000) setTimeout(ntShowHint, 1500);
  });
  window.addEventListener('online', () => { if (ntStarted) { paCall('shops.flush'); paCall('shops.sync', true); ntActFetch(true); } });
  // Fetch family news regularly while pinn. is visible
  setInterval(() => { if (ntStarted && document.visibilityState === 'visible') ntActFetch(false); }, 90 * 1000);
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('notices');
