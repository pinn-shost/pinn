/* pinn. – Baby add-on, core and sleep (js/sleep.js)
   Part of the add-on "Baby". The technical names are "sleep" (files, view id, collections). Feeding, diapers, growth, tummy time, temperature and notes live in js/sleep-baby.js (loaded by this file), the WHO
   growth tables in js/sleep-who.js. Classic script: all top-level names share one global scope with the app, so every name here starts
   with "sl" / "SL_". pinn. (1.171.0 or newer, js/extensions.js) loads this file from its list of switched-on add-ons and
   gives it its page; the add-on registers with window.pinnAddon.register (see "Add-on interface" at the end).

   What this file does
   - Children, the page frame (tabs), the offline queue for all collections, reminders.
   - A sleep log for babies and toddlers: start / stop with one tap, add or correct entries later, several children.
   - A model that predicts the next nap window and the bedtime (see "Model" below), shown as a 24-hour ring, a plan for
     the day, a weekly chart and a sleep diary.
   - Works offline: changes go into a queue on the device and are sent when the server can be reached again.
   - Reminders: the app stores the next window on the child (next_at); the server sends a push shortly before it
     (pb_hooks/pinn-sleep.js), only to the people who switched it on.

   Model (in short)
   1. Age table (corrected age for babies born early): typical wake windows, naps a day, nap length, bedtime.
   2. Wake windows depend on the position in the day: the first one is the shortest, the one before bedtime the longest.
   3. The child's own data of the last 14 days (complete days only) is blended in, recent days count more
      (half-life 3 days). The age values stay the anchor: the own data comes in slowly over the first week and
      counts at most a little more than half, so a single unusual day hardly moves the forecast.
   4. Awake time of the day: the windows of a day add up to a typical total awake time. A long first window makes the
      evening window shorter (and the other way round), so the bedtime does not simply move with a late nap.
      After a very short nap the next window is shorter; little day sleep makes the bedtime earlier.
   5. The day is planned from the morning wake-up: naps one after the other, then the bedtime. If that would end far
      after the usual bedtime, the last nap becomes a short one or is dropped (early bedtime); if the evening gap is
      very long, a short extra nap is planned.
   6. The morning wake-up follows the latest mornings most (each morning before counts half as much as the next one).
   7. Every time is a window (range), narrower with more and steadier data.

   1.0.0: every area (tab) and every kind of feeding can be switched on and off per child (tab "Settings", field "modules" of the
   child, shared by the whole family); tummy time, temperature and notes are tabs of their own; on the sleep page the times of the
   current / last sleep stand above the ring and open a time wheel (like an alarm clock) to log, add or correct them.
   1.1.0: tab "Medicine" (doctors, doctor's appointments in the calendar of the family with drop-off and pick-up, link to the
   medication of the add-on "Gesundheit") in js/sleep-med.js; the time wheel opens with the time shown on the button.
   1.2.0: medicine doses (name, dose, minimum time between doses), bath, activities with a timer and milestones in js/sleep-more.js;
   warning thresholds (no feeding / no diaper for x hours) as cards on the overview and as push, push when somebody else logs something
   (pb_hooks/pinn-sleepmsg.js); the night view for the nursery (js/sleep-night.js, kid page of the baby's member). */

const SL_VERSION = '2.0.0';
const SL_ADDON = 'baby';
const SL_VIEW = 'sleep';
const SL_KIDS = 'sleep_children';
const SL_LOGS = 'sleep_logs';
const SL_ENTRIES = 'baby_entries';   // everything besides sleep (js/sleep-baby.js)
const SL_TABS = ['home', 'sleep', 'feed', 'diaper', 'growth', 'med', 'tummy', 'bath', 'activity', 'milestone', 'temp', 'note', 'settings'];
const SL_TAB_ICON = { home: '🏠', sleep: '😴', feed: '🍼', diaper: '🧷', growth: '📏', med: '🩺', tummy: '🧸', bath: '🛁', activity: '🎈', milestone: '⭐', temp: '🌡️', note: '📝', settings: '⚙️' };
// 1.0.0: areas that can be switched off per child (all tabs but "settings") and the kinds of feeding inside "feed"
const SL_MODULES = ['home', 'sleep', 'feed', 'diaper', 'growth', 'med', 'tummy', 'bath', 'activity', 'milestone', 'temp', 'note'];
const SL_FEED_KINDS = ['breast', 'bottle', 'solid', 'pump'];
const SL_PAGES = {};      // tab id -> render(kid, now), filled by js/sleep-baby.js
const SL_HANDLERS = {};   // data-sl action -> handler(el, ev), filled by js/sleep-baby.js
// 1.2.0: what the area files (js/sleep-more.js) add to the entry texts, the entry popup, the overview and its quick buttons
const SL_X = { text: [], open: [], homeTop: [], quick: [] };
const SL_LS = 'pinn.sleep.';
const SL_TEXT_LANGS = ['de', 'en', 'fr', 'es', 'it', 'pt', 'zh', 'ja', 'ko', 'ru', 'nl', 'tr', 'pl', 'uk', 'cs', 'sv', 'da', 'nb', 'fi', 'hu'];   // languages with a text file i18n/sleep.<code>.js
const SL_KEEP_DAYS = 60;              // days of the log kept on the device and loaded from the server
const SL_MIN = 60000;
const SL_COLORS = ['', '#1D6FA5', '#0F766E', '#2F7D4F', '#A16207', '#C2570C', '#BE185D', '#7C3AED', '#475569'];

/* ---------- Texts (key based, like pinn.) ---------- */
const SL_TEXTS = {};
window.SL_I18N = { keys: function (code, data) { SL_TEXTS[code] = Object.assign(SL_TEXTS[code] || {}, data || {}); } };
function slLang() { try { return PINN_I18N.language.code || 'en'; } catch (e) { return 'en'; } }
function slLocale() { try { return PINN_I18N.language.locale || undefined; } catch (e) { return undefined; } }
function slT(key, vars) {
  const code = slLang();
  let entry = SL_TEXTS[code] && SL_TEXTS[code][key], useCode = code;
  if (entry === undefined) { entry = SL_TEXTS.en && SL_TEXTS.en[key]; useCode = 'en'; }
  if (entry === undefined) return String(key);
  try { if (window.PINN_TEXTKERN && typeof PINN_TEXTKERN.text === 'function') return PINN_TEXTKERN.text(entry, useCode, vars); } catch (e) { /* simple fill below */ }
  let s = entry;
  if (typeof entry !== 'string') {   // plural forms (one / few / many / other) without the text core of pinn.
    let cat = 'other';
    try { cat = new Intl.PluralRules(useCode).select(Number(vars && vars.n) || 0); } catch (e) { cat = vars && vars.n === 1 ? 'one' : 'other'; }
    s = entry[cat] || entry.other || entry.many || entry.few || entry.one || '';
  }
  if (vars) Object.keys(vars).forEach(k => { s = s.split('{' + k + '}').join(vars[k]); });
  return s;
}
// Loads the module files and the text files (in this order); resolves when all are there
const slTextsReady = new Promise(resolve => {
  const codes = ['en'];
  const own = slLang();
  if (own !== 'en' && SL_TEXT_LANGS.includes(own)) codes.push(own);
  const files = ['js/sleep-who.js', 'js/sleep-baby.js', 'js/sleep-med.js', 'js/sleep-more.js', 'js/sleep-night.js', 'js/sleep-quick.js'].concat(codes.map(code => 'i18n/sleep.' + code + '.js'));
  let left = files.length;
  files.forEach(file => {
    const s = document.createElement('script');
    s.src = file + '?v=' + SL_VERSION;
    s.async = false;
    s.onload = s.onerror = () => { if (--left === 0) resolve(); };
    document.head.appendChild(s);
  });
});

/* ---------- Small helpers ---------- */
function slEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function slMe() { try { return currentUser() || {}; } catch (e) { return {}; } }
// the family of the signed-in profile (field "family" of the profiles, until pinn. 2.0 "familie")
function slFam() { const u = slMe(); return u.family || u.familie || ''; }
function slOnline() { return typeof navigator === 'undefined' || navigator.onLine !== false; }
function slId() {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const b = new Uint8Array(15);
  try { crypto.getRandomValues(b); } catch (e) { for (let i = 0; i < 15; i++) b[i] = Math.floor(Math.random() * 256); }
  return Array.from(b, x => abc[x % 36]).join('');
}
function slDate(v) { if (!v) return null; const d = v instanceof Date ? v : new Date(v); return isNaN(d) ? null : d; }
function slIso(d) { return new Date(d).toISOString(); }
function slPad(n) { return String(n).padStart(2, '0'); }
function slDayKey(d) { d = new Date(d); return d.getFullYear() + '-' + slPad(d.getMonth() + 1) + '-' + slPad(d.getDate()); }
function slAtMin(key, min) { const p = key.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 0, Math.round(min)); }
function slAddDays(key, n) { const d = slAtMin(key, 720); d.setDate(d.getDate() + n); return slDayKey(d); }
function slMinOfDay(d) { return d.getHours() * 60 + d.getMinutes(); }
function slNightDay(d) { return slDayKey(new Date(d.getTime() - 12 * 3600000)); }   // a night belongs to the evening it started
function slParseHM(v) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
function slHM(min) { min = ((Math.round(min) % 1440) + 1440) % 1440; return slPad(Math.floor(min / 60)) + ':' + slPad(min % 60); }
function slLocalInput(d) { d = new Date(d); return slDayKey(d) + 'T' + slPad(d.getHours()) + ':' + slPad(d.getMinutes()); }
function slTime(d) {
  try { return new Date(d).toLocaleTimeString(slLocale(), { hour: '2-digit', minute: '2-digit' }); } catch (e) { return slHM(slMinOfDay(new Date(d))); }
}
function slDur(min) {
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return slT('fmt.m', { m: m });
  if (!m) return slT('fmt.h', { h: h });
  return slT('fmt.hm', { h: h, m: m });
}
function slClock(min) { min = Math.max(0, Math.round(min)); return Math.floor(min / 60) + ':' + slPad(min % 60); }
function slDayLabel(key) {
  const today = slDayKey(new Date());
  if (key === today) return slT('day.today');
  if (key === slAddDays(today, -1)) return slT('day.yesterday');
  try { return slAtMin(key, 720).toLocaleDateString(slLocale(), { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return key; }
}
function slWeekday(key) { try { return slAtMin(key, 720).toLocaleDateString(slLocale(), { weekday: 'short' }); } catch (e) { return key.slice(8); } }
function slColor(kid) {
  const own = kid && /^#[0-9a-f]{6}$/i.test(kid.color || '') ? kid.color : '';
  if (own) return own;
  const m = slMemberOf(kid);
  return m && /^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : 'var(--c-pine)';
}

/* ---------- Family members of pinn. ----------
   A child of the add-on can be linked to a family member of pinn. (field "member"): name and birthday then come from pinn.
   (member.birthday, otherwise the birthday of the emergency card) and stay up to date; the picture and colour of the member are
   shown. When a child is added, pinn. offers the children of the family who are younger than SL_MAX_YEARS. */
const SL_MAX_YEARS = 4;   // the add-on is made for babies and toddlers: sleep model up to 3 years, WHO curves up to 2, feeding up to 1
function slMembers() { try { return typeof members !== 'undefined' && Array.isArray(members) ? members.filter(m => m && m.id) : []; } catch (e) { return []; } }
function slMemberOf(kid) { return kid && kid.member ? slMembers().find(m => m.id === kid.member) || null : null; }
function slMemberBirth(m) {
  let pass = {};
  try { if (typeof emergencyPasses !== 'undefined' && emergencyPasses && emergencyPasses[m.id]) pass = emergencyPasses[m.id]; } catch (e) { /* no emergency cards */ }
  const b = String(m.birthday || pass.birth || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(b) ? b : '';
}
function slMemberName(m) {
  if (m.name) return String(m.name);
  try { if (typeof memberLabelRaw === 'function') return String(memberLabelRaw(m) || ''); } catch (e) { /* older app */ }
  return '';
}
function slMemberIsChild(m) { return !!(m.childLock || (m.kid && m.kid.enabled) || m.role === 'kind' || m.role === 'child'); }
// The picture of a member as pinn. draws it (photo, emoji or letter); without pinn.: the first letter
function slAvatarHtml(kid) {
  const m = slMemberOf(kid);
  if (m) { try { if (typeof memberAvatarInnerHTML === 'function') { const h = memberAvatarInnerHTML(m); if (h) return h; } } catch (e) { /* letter below */ } }
  return slEsc(String((kid && kid.name) || '?').trim().charAt(0).toUpperCase() || '?');
}
function slAgeYears(birth, now) { const b = slDate(birth ? birth + 'T12:00:00' : ''); return b ? (now - b) / (365.25 * 86400000) : null; }
// Children of the family that can be added: younger than SL_MAX_YEARS, or marked as a child in pinn. without a birthday
function slCandidates(now) {
  const linked = new Set(slKids.map(k => k.member).filter(Boolean));
  const young = [], noBirth = [];
  slMembers().forEach(m => {
    if (linked.has(m.id)) return;
    const b = slMemberBirth(m), age = slAgeYears(b, now);
    if (age != null) { if (age >= 0 && age < SL_MAX_YEARS) young.push({ m: m, birth: b, age: age }); }
    else if (slMemberIsChild(m)) noBirth.push({ m: m, birth: '', age: null });
  });
  young.sort((a, b) => a.age - b.age);
  return { young: young, noBirth: noBirth };
}
// Keep name and birthday of linked children in step with pinn. (only changed values are written)
function slSyncMembers() {
  slKids.forEach(k => {
    const m = slMemberOf(k);
    if (!m) return;
    const want = {}, name = slMemberName(m).slice(0, 80), birth = slMemberBirth(m);
    if (name && name !== k.name) want.name = name;
    if (birth && birth !== k.birth) want.birth = birth;
    if (Object.keys(want).length) slDo(SL_KIDS, 'update', k.id, want);
  });
}
function slStore(key, val) { try { localStorage.setItem(SL_LS + key, JSON.stringify(val)); } catch (e) { /* storage full or blocked */ } }
function slRead(key, def) { try { const v = localStorage.getItem(SL_LS + key); return v ? JSON.parse(v) : def; } catch (e) { return def; } }

/* ---------- State ---------- */
let slKids = [];
let slLogs = [];
let slActive = slRead('active', '');
let slTab = 'home';
let slSleepTab = 'today';   // today | log | stats (inside the sleep tab)
let slEntries = [];
let slStatus = '';          // '' | 'loading' | 'offline' | 'missing' | 'error'
let slCacheFor = '';        // family the arrays above belong to
let slFlushing = false;
let slTickTimer = 0;
let slPullTimer = 0;
let slStatsDays = 7;

function slKid() { return slKids.find(k => k.id === slActive) || slKids[0] || null; }
function slLogsOf(kidId) { return slLogs.filter(l => l.child === kidId && slDate(l.start)); }

/* ---------- Areas switched on / off (1.0.0) ----------
   Stored on the child: modules = { off: [area or feeding kind, ...] }. Empty = everything on (children of older versions). */
function slOffSet(kid) { const m = kid && kid.modules; return new Set(m && Array.isArray(m.off) ? m.off : []); }
function slOn(kid, key) { return !slOffSet(kid).has(key); }
// a kind of feeding (breast, bottle, solid, pump) is usable when the area "feed" and the kind are on
function slFeedOn(kid, kind) { return slOn(kid, 'feed') && slOn(kid, kind); }
// the feeding tab is shown when it is on and at least one kind of feeding is left
function slTabOn(kid, tab) {
  if (tab === 'settings') return true;
  if (tab === 'feed') return slOn(kid, 'feed') && SL_FEED_KINDS.some(k => slOn(kid, k));
  return slOn(kid, tab);
}
function slTabsOf(kid) { return SL_TABS.filter(t => slTabOn(kid, t)); }
function slSetModule(kid, key, on) {
  const off = slOffSet(kid);
  if (on) off.delete(key); else off.add(key);
  slDo(SL_KIDS, 'update', kid.id, { modules: Object.assign({}, kid.modules || {}, { off: Array.from(off) }) });   // 1.2.0: keeps the other settings (warning thresholds)
}
function slPlainKid(r) {
  return { id: r.id, family: r.family || r.familie || '', name: r.name || '', birth: r.birth || '', due: r.due || '', sex: r.sex || '', color: r.color || '', wake_target: r.wake_target || '', bed_target: r.bed_target || '',
    notify: Array.isArray(r.notify) ? r.notify : [], next_at: r.next_at || '', next_label: r.next_label || '', next_kind: r.next_kind || '', feed_next_at: r.feed_next_at || '', feed_next_label: r.feed_next_label || '', member: r.member || '', wake_at: r.wake_at || '', wake_label: r.wake_label || '',
    modules: r.modules && typeof r.modules === 'object' && !Array.isArray(r.modules) ? r.modules : {} };
}
function slPlainEntry(r) {
  return { id: r.id, family: r.family || r.familie || '', child: r.child || '', type: r.type || '', start: r.start || '', end: r.end || '', data: r.data && typeof r.data === 'object' ? r.data : {}, note: r.note || '', photo: r.photo || '', _ph: !!r._ph, by: r.by || '' };
}
function slPlainLog(r) { return { id: r.id, family: r.family || r.familie || '', child: r.child || '', start: r.start || '', end: r.end || '', kind: r.kind === 'night' ? 'night' : 'nap', note: r.note || '', by: r.by || '' }; }

/* ---------- Offline queue ----------
   Every change is applied to the arrays at once, kept on the device and put into a queue. The queue is sent in order;
   records get their id on the device (PocketBase accepts own 15-character ids), so a sleep started offline can be
   ended offline as well. Several changes of the same record are folded into one. */
// The device copy leaves photos out (they would fill the storage); a note only remembers that it has one
function slCacheWrite() { if (slCacheFor) slStore('cache.' + slCacheFor, { kids: slKids, logs: slLogs, entries: slEntries.map(e => e.photo ? Object.assign({}, e, { photo: '', _ph: true }) : e) }); }
function slQueueRead() { return slRead('queue.' + slFam(), []); }
function slQueueWrite(q) { slStore('queue.' + slFam(), q); }
function slApply(op) {
  if (op.col === SL_KIDS) {
    const i = slKids.findIndex(r => r.id === op.id);
    if (op.op === 'delete') { if (i >= 0) slKids.splice(i, 1); slLogs = slLogs.filter(l => l.child !== op.id); slEntries = slEntries.filter(l => l.child !== op.id); }
    else if (i >= 0) slKids[i] = Object.assign({}, slKids[i], op.data);
    else if (op.op === 'create') slKids.push(slPlainKid(Object.assign({ id: op.id }, op.data)));
  } else if (op.col === SL_ENTRIES) {
    const i = slEntries.findIndex(r => r.id === op.id);
    if (op.op === 'delete') { if (i >= 0) slEntries.splice(i, 1); }
    else if (i >= 0) slEntries[i] = Object.assign({}, slEntries[i], op.data);
    else if (op.op === 'create') slEntries.push(slPlainEntry(Object.assign({ id: op.id }, op.data)));
  } else {
    const i = slLogs.findIndex(r => r.id === op.id);
    if (op.op === 'delete') { if (i >= 0) slLogs.splice(i, 1); }
    else if (i >= 0) slLogs[i] = Object.assign({}, slLogs[i], op.data);
    else if (op.op === 'create') slLogs.push(slPlainLog(Object.assign({ id: op.id }, op.data)));
  }
}
function slDo(col, op, id, data) {
  const entry = { qid: slId(), col: col, op: op, id: id, data: data || null };
  slApply(entry);
  let q = slQueueRead();
  const same = q.filter(x => x.col === col && x.id === id && !x.sending);
  if (op === 'update' && same.length && same[same.length - 1].op !== 'delete') {
    const last = same[same.length - 1];
    last.data = Object.assign({}, last.data, data);
  } else if (op === 'delete' && same.some(x => x.op === 'create')) {
    q = q.filter(x => !(x.col === col && x.id === id && !x.sending));   // never reached the server: forget it
    if (q.some(x => x.col === col && x.id === id)) q.push(entry);       // a create is on its way right now
  } else {
    if (op === 'delete') q = q.filter(x => !(x.col === col && x.id === id && !x.sending));
    q.push(entry);
  }
  slQueueWrite(q);
  slCacheWrite();
  slFlush();
}
async function slFlush() {
  if (slFlushing || !slOnline() || typeof pb === 'undefined') return;
  slFlushing = true;
  try {
    for (;;) {
      let q = slQueueRead();
      const e = q[0];
      if (!e) break;
      e.sending = true; slQueueWrite(q);
      let stop = false;
      try {
        const c = pb.collection(e.col);
        // a change queued by version 1.x of the add-on still names the field "familie" (since 2.0.0 "family")
        if (e.data && Object.prototype.hasOwnProperty.call(e.data, 'familie')) { e.data.family = e.data.family || e.data.familie; delete e.data.familie; }
        if (e.op === 'create') await c.create(Object.assign({ id: e.id }, e.data), { requestKey: null });
        else if (e.op === 'update') await c.update(e.id, e.data, { requestKey: null });
        else await c.delete(e.id, { requestKey: null });
      } catch (err) {
        const st = err && err.status;
        if (!st || st >= 500 || st === 429) stop = true;   // offline or server busy: try again later
        else if (e.op === 'create' && st === 400) {        // probably already there (sent before, answer lost)
          try { await pb.collection(e.col).update(e.id, e.data, { requestKey: null }); } catch (e2) { /* give up on this one */ }
        }
        // 403 / 404: cannot be done (deleted elsewhere, no right) - drop it
      }
      q = slQueueRead();
      if (stop) { q.forEach(x => { if (x.qid === e.qid) delete x.sending; }); slQueueWrite(q); break; }
      // changes that were folded into this entry while it was being sent stay as a new entry
      slQueueWrite(q.filter(x => x.qid !== e.qid));
    }
  } finally { slFlushing = false; }
  slSyncLine();
}

/* ---------- Loading ---------- */
async function slLoad() {
  const fam = slFam();
  if (slCacheFor !== fam) {
    const c = slRead('cache.' + fam, null);
    slKids = c && Array.isArray(c.kids) ? c.kids : [];
    slLogs = c && Array.isArray(c.logs) ? c.logs : [];
    slEntries = c && Array.isArray(c.entries) ? c.entries : [];
    slCacheFor = fam;
  }
  if (!fam) return;
  if (!slOnline() || typeof pb === 'undefined') { slStatus = 'offline'; return; }
  await slFlush();
  try {
    const since = slIso(Date.now() - SL_KEEP_DAYS * 86400000);
    const kids = await pb.collection(SL_KIDS).getFullList({ sort: 'created', requestKey: null });
    const logs = await pb.collection(SL_LOGS).getFullList({ filter: pb.filter("start >= {:s} || end = ''", { s: since }), sort: '-start', requestKey: null });
    let entries = null;
    try {   // growth measurements, doctors and doctor's appointments (1.1.0) are kept for good, the rest like the sleep log
      entries = await pb.collection(SL_ENTRIES).getFullList({ filter: pb.filter("start >= {:s} || end = '' || type = 'growth' || type = 'doctor' || type = 'appt'", { s: since }), sort: '-start', requestKey: null });
    } catch (e) { if (!(e && e.status === 404)) throw e; }
    slKids = kids.map(slPlainKid);
    slLogs = logs.map(slPlainLog);
    if (entries) slEntries = entries.map(slPlainEntry);
    slQueueRead().forEach(slApply);   // what is still waiting to be sent stays visible
    slStatus = '';
    slCacheWrite();
  } catch (e) {
    slStatus = e && e.status === 404 ? 'missing' : (e && e.status === 0 ? 'offline' : 'error');
  }
}

/* =========================================================================================================
   Model
   ========================================================================================================= */
// Up to this age in weeks: wake windows (minutes, first .. last of the day), naps a day, nap length (minutes), bedtime (minute of the day).
// The rows are balanced so that wake windows + naps fill a normal day (about 12 to 13.5 hours from the wake-up to bed from 3 months on).
const SL_AGE = [
  { w: 6, ww: [45, 70], naps: 5, nap: 45, bed: 1320 },
  { w: 12, ww: [60, 95], naps: 5, nap: 55, bed: 1230 },
  { w: 17, ww: [75, 120], naps: 4, nap: 60, bed: 1170 },
  { w: 22, ww: [105, 150], naps: 3, nap: 75, bed: 1155 },
  { w: 28, ww: [115, 160], naps: 3, nap: 65, bed: 1140 },
  { w: 32, ww: [120, 160], naps: 3, nap: 60, bed: 1140 },
  { w: 47, ww: [160, 215], naps: 2, nap: 80, bed: 1140 },
  { w: 60, ww: [180, 225], naps: 2, nap: 75, bed: 1140 },
  { w: 78, ww: [250, 330], naps: 1, nap: 120, bed: 1155 },
  { w: 108, ww: [320, 385], naps: 1, nap: 98, bed: 1170 },
  { w: 160, ww: [335, 395], naps: 1, nap: 95, bed: 1200 },
  { w: 1e9, ww: [660, 780], naps: 0, nap: 0, bed: 1200 },
];
function slAgeWeeks(kid, now) {
  const b = slDate(kid && kid.birth ? kid.birth + 'T12:00:00' : '');
  if (!b) return 26;
  const due = slDate(kid.due ? kid.due + 'T12:00:00' : '');
  const raw = (now - b) / (7 * 86400000);
  const ref = due && due > b && raw < 104 ? due : b;   // corrected age for babies born early (up to two years)
  return Math.max(0, (now - ref) / (7 * 86400000));
}
function slRowIndex(weeks) { const i = SL_AGE.findIndex(r => weeks < r.w); return i < 0 ? SL_AGE.length - 1 : i; }
// The age row closest to the child's age that has this number of naps (a child that does one nap more or less than usual)
function slRowForNaps(weeks, n) {
  const at = slRowIndex(weeks);
  for (let d = 0; d < SL_AGE.length; d++) {
    if (SL_AGE[at - d] && SL_AGE[at - d].naps === n) return SL_AGE[at - d];
    if (SL_AGE[at + d] && SL_AGE[at + d].naps === n) return SL_AGE[at + d];
  }
  return SL_AGE[at];
}
function slWMean(pairs) { let s = 0, w = 0; pairs.forEach(p => { s += p[0] * p[1]; w += p[1]; }); return w ? s / w : null; }
function slWSum(pairs) { return pairs.reduce((s, p) => s + p[1], 0); }
// How much the child's own data counts against the age value (0..0.85): grows with the weight of the data and comes in
// over the first 7 days, so the forecast does not jump after one or two unusual days.
function slLearn(obs) { const w = slWSum(obs); return Math.min(0.85, w / (w + 3)) * Math.min(1, obs.length / 7); }

// The last 14 days before today: morning wake-up, naps, bedtime and - for complete days - the wake windows in order
function slObserve(logs, now) {
  const done = logs.filter(l => l.end).map(l => ({ k: l.kind, s: slDate(l.start), e: slDate(l.end) })).filter(x => x.s && x.e && x.e > x.s);
  const today = slDayKey(now);
  const out = [];
  for (let ago = 1; ago <= 14; ago++) {
    const key = slAddDays(today, -ago), prevKey = slAddDays(key, -1);
    const morning = done.filter(x => x.k === 'night' && slNightDay(x.s) === prevKey);
    const wake = morning.length ? new Date(Math.max.apply(null, morning.map(x => x.e.getTime()))) : null;
    const naps = done.filter(x => x.k === 'nap' && slDayKey(x.s) === key && (!wake || x.s >= wake)).sort((a, b) => a.s - b.s);
    const night = done.filter(x => x.k === 'night' && slNightDay(x.s) === key);
    const bed = night.length ? new Date(Math.min.apply(null, night.map(x => x.s.getTime()))) : null;
    if (!wake && !naps.length && !bed) continue;
    const d = { ago: ago, key: key, n: naps.length, ww: [], len: naps.map(x => (x.e - x.s) / SL_MIN), complete: false };
    d.day = d.len.reduce((s, v) => s + v, 0);
    d.wakeMin = wake ? slMinOfDay(wake) : null;
    d.bedMin = bed ? slMinOfDay(bed) + (slMinOfDay(bed) < 720 ? 1440 : 0) : null;
    if (wake && bed && bed - wake > 4 * 3600000) {
      let t = wake, ok = true;
      naps.forEach(x => { const w = (x.s - t) / SL_MIN; if (w < 10 || w > 600) ok = false; d.ww.push(w); t = x.e; });
      const wb = (bed - t) / SL_MIN;
      if (wb < 10 || wb > 800) ok = false;
      d.ww.push(wb);
      d.complete = ok;
    }
    out.push(d);
  }
  return out;
}

function slModel(kid, logs, now) {
  const weeks = slAgeWeeks(kid, now);
  const row = SL_AGE[slRowIndex(weeks)];
  const days = slObserve(logs, now);
  days.forEach(d => { d.w = Math.pow(0.5, (d.ago - 1) / 3); });
  const full = days.filter(d => d.complete);
  // naps a day: weighted vote over the last 7 complete days, otherwise the age table
  let N = row.naps;
  const votes = {};
  let voteW = 0;
  full.filter(d => d.ago <= 7).forEach(d => { votes[d.n] = (votes[d.n] || 0) + d.w; voteW += d.w; });
  if (voteW >= 1.2) N = Number(Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0]);
  N = Math.max(0, Math.min(6, N));
  const base = N === row.naps ? row : slRowForNaps(weeks, N);
  const same = full.filter(d => d.n === N);
  const ww = [], nap = [];
  for (let i = 0; i <= N; i++) {
    const b = N ? base.ww[0] + (base.ww[1] - base.ww[0]) * i / N : base.ww[1];
    const obs = same.map(d => [Math.min(base.ww[1] * 1.35, Math.max(base.ww[0] * 0.7, d.ww[i])), d.w]);
    const m = slWMean(obs), k = slLearn(obs);
    ww.push(m == null ? b : b * (1 - k) + m * k);
  }
  for (let i = 0; i < N; i++) {
    const b = base.nap * (N >= 3 && i === N - 1 ? 0.7 : 1);
    const obs = days.filter(d => d.n === N && d.len[i] != null).map(d => [Math.min(240, Math.max(15, d.len[i])), d.w]);
    const m = slWMean(obs), k = slLearn(obs);
    nap.push(m == null ? b : b * (1 - k) + m * k);
  }
  // morning wake-up: the latest morning counts most, each morning before half as much (ago 1 -> 0.5, ago 2 -> 0.25, ...)
  const wk = days.filter(d => d.wakeMin != null && d.ago <= 10).map(d => [d.wakeMin, Math.pow(0.5, d.ago)]);
  const bd = days.filter(d => d.bedMin != null && d.ago <= 10).map(d => [d.bedMin, d.w]);
  const wakeSet = slParseHM(kid.wake_target), bedSetRaw = slParseHM(kid.bed_target);
  const bedSet = bedSetRaw == null ? null : bedSetRaw + (bedSetRaw < 720 ? 1440 : 0);
  const wakeMin = wakeSet != null ? wakeSet : (slWMean(wk) != null ? slWMean(wk) : 420);
  const bedMin = bedSet != null ? bedSet : (slWMean(bd) != null ? slWMean(bd) : base.bed);
  // confidence: more complete days and steadier windows -> narrower windows
  let cv = 0;
  if (same.length >= 2) {
    const parts = [];
    for (let i = 0; i <= N; i++) {
      const v = same.map(d => d.ww[i]);
      const mean = v.reduce((s, x) => s + x, 0) / v.length;
      const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) * (x - mean), 0) / v.length);
      if (mean > 0) parts.push(sd / mean);
    }
    cv = parts.length ? parts.reduce((s, x) => s + x, 0) / parts.length : 0;
  }
  const conf = Math.min(1, full.length / 7) * (1 - Math.min(0.5, cv));
  return { weeks: weeks, row: row, base: base, N: N, ww: ww, nap: nap, wakeMin: wakeMin, wakeSet: wakeSet != null, wk: wk, bedMin: bedMin, conf: conf, nDays: full.length, days: days };
}

// Today's plan and the current state of a child
function slPlan(kid, logs, now) {
  const m = slModel(kid, logs, now);
  const sorted = logs.slice().sort((a, b) => slDate(a.start) - slDate(b.start));
  const running = sorted.filter(l => !l.end).pop() || null;
  const ended = sorted.filter(l => l.end && slDate(l.end) <= now).sort((a, b) => slDate(a.end) - slDate(b.end));
  const last = ended[ended.length - 1] || null;
  const today = slDayKey(now), yesterday = slAddDays(today, -1);
  const r = Math.round(5 + 10 * (1 - m.conf));   // half width of a window: 15 min without data, 5 min with steady data
  const P = { m: m, range: r, running: running, state: 'awake', items: [], next: null, hints: [], now: now };
  if (m.nDays < 3) P.hints.push({ id: 'learning', n: m.nDays });

  // morning wake-up of today (logged, or assumed from the usual time)
  const morning = ended.filter(l => l.kind === 'night' && slNightDay(slDate(l.start)) === yesterday);
  let wake = morning.length ? slDate(morning[morning.length - 1].end) : null;
  P.assumed = false;
  const napsToday = ended.filter(l => l.kind === 'nap' && slDayKey(slDate(l.start)) === today && (!wake || slDate(l.start) >= wake));
  if (!wake) {
    const usual = slAtMin(today, m.wakeMin);
    if (usual <= now || napsToday.length) { wake = usual; P.assumed = true; }
  }
  P.wakeAt = wake;

  if (running) {
    const s = slDate(running.start);
    P.state = running.kind === 'night' ? 'night' : 'nap';
    P.since = s;
    if (running.kind === 'nap') {
      const len = m.nap[Math.min(napsToday.length, Math.max(0, m.nap.length - 1))] || 45;
      P.expectWake = new Date(s.getTime() + len * SL_MIN);
    } else {
      // the next morning: today's logged wake-up counts like the latest morning (weight 1), the mornings before less
      let wm = m.wakeMin;
      if (!m.wakeSet && wake && !P.assumed && slNightDay(s) === today) wm = slWMean(m.wk.concat([[slMinOfDay(wake), 1]]));
      P.expectWake = slAtMin(slAddDays(slNightDay(s), 1), wm);
    }
  } else if (last && last.kind === 'night' && slIsNightWake(last, m, now)) {
    P.state = 'nightwake';
    P.since = slDate(last.end);
  }

  if (wake) P.items.push({ kind: 'wake', start: wake, done: !P.assumed, assumed: P.assumed });
  napsToday.forEach(l => P.items.push({ kind: 'nap', start: slDate(l.start), end: slDate(l.end), done: true, id: l.id }));
  if (running && running.kind === 'nap' && slDayKey(slDate(running.start)) === today) P.items.push({ kind: 'nap', start: slDate(running.start), end: P.expectWake, run: true, id: running.id });

  if (!wake || P.state === 'night' || P.state === 'nightwake') {
    if (P.state === 'awake' && !wake) P.state = 'early';   // before the usual wake-up, nothing logged yet
    return P;
  }

  // the rest of the day: from the last wake-up, nap by nap, then bedtime
  const lastEnd = running && running.kind === 'nap' ? P.expectWake : (napsToday.length ? slDate(napsToday[napsToday.length - 1].end) : wake);
  let t = new Date(Math.max(lastEnd.getTime(), wake.getTime()));
  P.lastWake = t;
  const pos = napsToday.length + (running && running.kind === 'nap' ? 1 : 0);
  let adj = 1;
  if (napsToday.length && !running) {
    const ln = napsToday[napsToday.length - 1];
    const len = (slDate(ln.end) - slDate(ln.start)) / SL_MIN;
    const exp = m.nap[Math.min(napsToday.length - 1, Math.max(0, m.nap.length - 1))] || len;
    if (len < exp * 0.6) adj = 0.88;   // after a very short nap the next window is shorter (a long nap does not make it longer)
    if (len < 35 && m.weeks >= 16) P.hints.push({ id: 'shortNap' });
  }
  const pred = [];
  const gone = (d) => !running && d.getTime() < now.getTime() - 15 * SL_MIN;   // the window is long gone: plan the rest from now
  for (let i = pos; i < m.N; i++) {
    let st = new Date(t.getTime() + m.ww[i] * (i === pos ? adj : 1) * SL_MIN);
    if (i === pos && gone(st)) { P.overdueFrom = st; st = new Date(now.getTime()); }
    const en = new Date(st.getTime() + m.nap[i] * SL_MIN);
    pred.push({ kind: 'nap', start: st, end: en, pred: true });
    t = en;
  }
  // awake time of the day: windows already done today that were longer than planned make the evening window shorter
  // (80 % of the difference, the window stays between 80 % and 120 % of the usual one)
  let over = 0, tw = wake;
  napsToday.concat(running && running.kind === 'nap' ? [running] : []).forEach((l, i) => {
    if (i < m.N) over += (slDate(l.start) - tw) / SL_MIN - m.ww[i];
    tw = l.end ? slDate(l.end) : P.expectWake;
  });
  const wLast = m.ww[m.N];
  let wBed = Math.min(wLast * 1.2, Math.max(wLast * 0.8, wLast - 0.8 * over)) * (pos >= m.N ? adj : 1);
  const daySoFar = napsToday.reduce((s, l) => s + (slDate(l.end) - slDate(l.start)) / SL_MIN, 0);
  const expDay = m.nap.reduce((s, v) => s + v, 0);
  if (expDay > 0 && pos >= m.N && daySoFar < expDay * 0.7) wBed *= 0.9;
  let bed = new Date(t.getTime() + wBed * SL_MIN);
  if (!pred.length && gone(bed)) { P.overdueFrom = bed; bed = new Date(now.getTime()); }
  // keep the bedtime near the usual one (from 10 weeks on, before that babies have no fixed bedtime yet)
  if (m.weeks < 10) {
    // young babies sleep in short cycles all day: more naps until the evening instead of an early "bedtime"
    const target = slAtMin(today, m.bedMin);
    const wLast = m.ww[m.N], nLast = m.nap[m.N - 1] || 45;
    let guard = 0;
    while (bed < target.getTime() - wLast * SL_MIN && guard++ < 6) {
      const st = new Date(t.getTime() + wLast * SL_MIN), en = new Date(st.getTime() + nLast * SL_MIN);
      pred.push({ kind: 'nap', start: st, end: en, pred: true });
      t = en;
      bed = new Date(t.getTime() + wLast * SL_MIN);
    }
  } else {
    const target = slAtMin(today, m.bedMin);
    const late = (bed - target) / SL_MIN;
    if (late > 45 && pred.length) {
      const lp = pred[pred.length - 1];
      const cut = Math.min(late - 30, (lp.end - lp.start) / SL_MIN - 25);
      if (cut > 0) { lp.end = new Date(lp.end.getTime() - cut * SL_MIN); lp.cat = true; bed = new Date(bed.getTime() - cut * SL_MIN); }
      if ((bed - target) / SL_MIN > 45) {
        pred.pop();
        const prevEnd = pred.length ? pred[pred.length - 1].end : P.lastWake;
        const wLast = m.ww[m.N];
        bed = new Date(Math.min(prevEnd.getTime() + wLast * 1.4 * SL_MIN,Math.max(prevEnd.getTime() + wLast * SL_MIN, target.getTime() - 60 * SL_MIN)));
        P.hints.push({ id: 'earlyBed' });
      }
    } else if (late < -75 && m.N > 0 && pos >= m.N && (target - t) / SL_MIN > m.ww[m.N] * 1.75 + 30) {
      const st = new Date(t.getTime() + m.ww[m.N] * 0.85 * SL_MIN);
      const en = new Date(st.getTime() + 30 * SL_MIN);
      pred.push({ kind: 'nap', start: st, end: en, pred: true, cat: true, extra: true });
      bed = new Date(Math.min(target.getTime(), en.getTime() + m.ww[m.N] * SL_MIN));
      P.hints.push({ id: 'extraNap' });
    }
  }
  pred.forEach(x => P.items.push(x));
  if (P.overdueFrom && !pred.length && bed < now) bed = new Date(now.getTime());   // an evening correction must not move an overdue bedtime back into the past
  P.bed = bed;
  P.items.push({ kind: 'bed', start: bed, pred: true });
  if (!running) {
    const nx = pred[0] || { kind: 'bed', start: bed };
    const mid = P.overdueFrom || nx.start;   // an overdue window keeps its original times
    P.next = { kind: nx.kind, start: nx.start, at: mid, from: new Date(mid.getTime() - r * SL_MIN), to: new Date(mid.getTime() + r * SL_MIN), cat: !!nx.cat };
    P.awakeMin = (now - P.lastWake) / SL_MIN;
    P.windowMin = (mid - P.lastWake) / SL_MIN;
    if (now > P.next.to.getTime() + 10 * SL_MIN) { P.state = 'over'; P.hints.push({ id: 'overtired' }); }
  }
  // fewer naps soon? (the child does more naps than usual for the age and has already managed with one less)
  const fewer = m.days.filter(d => d.complete && d.ago <= 7 && d.n === m.N - 1).length;
  if (m.N > 0 && (m.N > m.row.naps || fewer >= 2) && m.weeks >= 20) P.hints.push({ id: 'transition', n: m.N - 1 });
  return P;
}
// Awake in the night (a night waking) instead of the start of the day
function slIsNightWake(last, m, now) {
  const end = slDate(last.end);
  const endMin = slMinOfDay(end);
  const early = endMin < Math.max(210, m.wakeMin - 100);
  const evening = endMin >= 17 * 60;
  return (early || evening) && (now - end) / SL_MIN < 180;
}

/* ---------- Statistics of the last days ---------- */
function slStats(logs, now, nDays) {
  const today = slDayKey(now);
  const done = logs.filter(l => l.end).map(l => ({ k: l.kind, s: slDate(l.start), e: slDate(l.end) })).filter(x => x.s && x.e && x.e > x.s);
  const days = [];
  for (let i = nDays - 1; i >= 0; i--) {
    const key = slAddDays(today, -i);
    const naps = done.filter(x => x.k === 'nap' && slDayKey(x.s) === key);
    const nights = done.filter(x => x.k === 'night' && slNightDay(x.s) === slAddDays(key, -1));
    days.push({ key: key, day: naps.reduce((s, x) => s + (x.e - x.s) / SL_MIN, 0), night: nights.reduce((s, x) => s + (x.e - x.s) / SL_MIN, 0), naps: naps.length, wakings: Math.max(0, nights.length - 1) });
  }
  return days;
}

/* =========================================================================================================
   Page
   ========================================================================================================= */
function slSection() { return document.getElementById('sleepSection'); }
function slEnsureShell() {
  const sec = slSection();
  if (!sec || sec.dataset.slReady) return;
  sec.dataset.slReady = '1';
  sec.innerHTML = '<div class="sl-top"><div class="sl-title-row"><h2 class="sl-title" id="slTitle"></h2><span class="sl-sync" id="slSync" role="status" aria-live="polite"></span></div>'
    + '<div class="sl-kids" id="slKids"></div><div class="sl-tabs" id="slTabs" role="tablist"></div></div>'
    + '<div class="sl-scroll"><div class="sl-body" id="slBody"></div></div>';
  sec.addEventListener('click', slOnClick);
}
function slSyncLine() {
  const el = document.getElementById('slSync');
  if (!el) return;
  const waiting = slQueueRead().length;
  el.textContent = !slOnline() ? '⚡ ' + slT('sync.offline') : waiting ? '↻ ' + slT('sync.waiting', { n: waiting }) : '';
}
function slRenderTop() {
  document.getElementById('slTitle').textContent = slT('title');   // like the title of the family page: text only
  const kid = slKid();
  const kidsEl = document.getElementById('slKids');
  kidsEl.innerHTML = slKids.map(k => '<button type="button" class="sl-kid' + (kid && k.id === kid.id ? ' on' : '') + '" data-sl="kid" data-id="' + slEsc(k.id) + '" style="--sl-kid:' + slEsc(slColor(k)) + '">'
    + '<span class="sl-kid-dot">' + slAvatarHtml(k) + '</span><span>' + slEsc(k.name || '?') + '</span></button>').join('')
    + (kid ? '<button type="button" class="sl-iconbtn" data-sl="edit-kid" aria-label="' + slEsc(slT('kid.edit')) + '">✎</button>' : '')
    + '<button type="button" class="sl-iconbtn" data-sl="new-kid" aria-label="' + slEsc(slT('kid.new')) + '">+</button>';
  const tabs = document.getElementById('slTabs');
  tabs.classList.toggle('sl-hide', !kid);
  if (kid && !slTabOn(kid, slTab)) slTab = slTabsOf(kid)[0];
  tabs.innerHTML = (kid ? slTabsOf(kid) : []).map(t => '<button type="button" role="tab" class="sl-tab' + (slTab === t ? ' active' : '') + '" data-sl="tab" data-tab="' + t + '" aria-selected="' + (slTab === t) + '"><span aria-hidden="true">' + (t === 'feed' && typeof slIcon === 'function' ? slIcon('bottle') : SL_TAB_ICON[t]) + '</span> ' + slEsc(slT('tab.' + t)) + '</button>').join('');
  const act = tabs.querySelector('.sl-tab.active');
  if (act && act.scrollIntoView && (act.offsetLeft < tabs.scrollLeft || act.offsetLeft + act.offsetWidth > tabs.scrollLeft + tabs.clientWidth)) tabs.scrollLeft = Math.max(0, act.offsetLeft - 20);
  slSyncLine();
}
function slStatusBox() {
  if (slStatus === 'missing') return '<div class="sl-card sl-warn">' + slEsc(slT('status.missing')) + '</div>';
  if (slStatus === 'error') return '<div class="sl-card sl-warn">' + slEsc(slT('status.error')) + '</div>';
  return '';
}
function renderSleep() {
  slEnsureShell();
  const body = document.getElementById('slBody');
  if (!body) return;
  slSyncMembers();
  slRenderTop();
  const kid = slKid();
  if (slStatus === 'loading' && !slKids.length) { body.innerHTML = '<div class="sl-empty">' + slEsc(slT('status.loading')) + '</div>'; return; }
  if (!kid) {
    body.innerHTML = slStatusBox() + '<div class="sl-card sl-empty"><span class="sl-ico">🌙</span><b>' + slEsc(slT('empty.title')) + '</b><p class="sl-hint" style="margin-top:6px">' + slEsc(slT('empty.text')) + '</p>'
      + '<p style="margin-top:14px"><button type="button" class="sl-btn primary" data-sl="new-kid">' + slEsc(slT('kid.new')) + '</button></p></div>';
    return;
  }
  const sec = slSection();
  if (sec) sec.style.setProperty('--sl-c', slColor(kid));
  const now = new Date();
  const logs = slLogsOf(kid.id);
  let html = slStatusBox();
  if (slTab === 'sleep') {
    html += '<div class="sl-actions"><div class="sl-seg-sw" role="group">' + ['today', 'log', 'stats'].map(t => '<button type="button" class="' + (slSleepTab === t ? 'on' : '') + '" data-sl="sleep-tab" data-v="' + t + '">' + slEsc(slT('tab.' + t)) + '</button>').join('') + '</div></div>';
    if (slSleepTab === 'log') html += slRenderLog(kid, logs);
    else if (slSleepTab === 'stats') html += slRenderStats(kid, logs, now);
    else html += slRenderToday(kid, logs, now);
  } else if (slTab === 'settings') html += slRenderSettings(kid);
  else if (SL_PAGES[slTab]) html += SL_PAGES[slTab](kid, now);
  else html += '<div class="sl-empty">' + slEsc(slT('status.loading')) + '</div>';
  body.innerHTML = html;
  slSyncNext(kid, logs, now);
}

/* ---------- Today ---------- */
function slArc(cx, cy, r, a0, a1) {
  const p = (a) => { const rad = (a - 90) * Math.PI / 180; return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]; };
  if (a1 - a0 >= 359.9) a1 = a0 + 359.9;
  const s = p(a0), e = p(a1);
  return 'M' + s[0].toFixed(2) + ' ' + s[1].toFixed(2) + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + e[0].toFixed(2) + ' ' + e[1].toFixed(2);
}
// 24-hour ring of today: logged sleep (night / nap), predicted windows (dashed), the current time
function slRing(logs, P, now, center) {
  const key = slDayKey(now), d0 = slAtMin(key, 0).getTime(), d1 = slAtMin(key, 1440).getTime();
  const span = d1 - d0;
  const ang = (t) => Math.max(0, Math.min(360, (t - d0) / span * 360));
  const C = 110, R = 88;
  let segs = '';
  logs.forEach(l => {
    const s = slDate(l.start).getTime(), e = l.end ? slDate(l.end).getTime() : now.getTime();
    if (e <= d0 || s >= d1 || e <= s) return;
    const a0 = ang(Math.max(s, d0)), a1 = ang(Math.min(e, d1));
    if (a1 - a0 < 0.8) return;
    segs += '<path class="sl-seg ' + (l.kind === 'night' ? 'night' : 'nap') + (l.end ? '' : ' run') + '" d="' + slArc(C, C, R, a0, a1) + '"/>';
  });
  P.items.filter(x => x.pred && x.kind === 'nap').forEach(x => {
    const a0 = ang(x.start.getTime()), a1 = ang(x.end.getTime());
    if (a1 - a0 >= 0.8) segs += '<path class="sl-seg pred" d="' + slArc(C, C, R, a0, a1) + '"/>';
  });
  if (P.bed && P.bed.getTime() < d1) segs += '<path class="sl-seg pred" d="' + slArc(C, C, R, ang(P.bed.getTime()), 360) + '"/>';
  let ticks = '';
  [0, 3, 6, 9, 12, 15, 18, 21].forEach(h => {
    const a = (h / 24 * 360 - 90) * Math.PI / 180;
    const big = h % 6 === 0;
    const r1 = R - 13, r2 = R - (big ? 19 : 16);
    ticks += '<line class="sl-tick" x1="' + (C + r1 * Math.cos(a)).toFixed(1) + '" y1="' + (C + r1 * Math.sin(a)).toFixed(1) + '" x2="' + (C + r2 * Math.cos(a)).toFixed(1) + '" y2="' + (C + r2 * Math.sin(a)).toFixed(1) + '"/>';
    if (big) ticks += '<text class="sl-hour" x="' + (C + (R + 16) * Math.cos(a)).toFixed(1) + '" y="' + (C + (R + 16) * Math.sin(a) + 4).toFixed(1) + '" text-anchor="middle">' + slPad(h) + '</text>';
  });
  const na = (ang(now.getTime()) - 90) * Math.PI / 180;
  const dot = '<circle class="sl-now" cx="' + (C + R * Math.cos(na)).toFixed(1) + '" cy="' + (C + R * Math.sin(na)).toFixed(1) + '" r="6"/>';
  return '<div class="sl-ring"><svg viewBox="-6 -6 232 232" role="img" aria-label="' + slEsc(slT('ring.label')) + '"><circle class="sl-track" cx="' + C + '" cy="' + C + '" r="' + R + '"/>' + segs + ticks + dot + '</svg>'
    + '<div class="sl-ring-c">' + center + '</div></div>';
}
function slStateCenter(P, now) {
  let label, big, sub = '';
  if (P.state === 'nap' || P.state === 'night') {
    label = slT(P.state === 'night' ? 'state.night' : 'state.nap');
    big = slClock((now - P.since) / SL_MIN);
    if (P.expectWake) sub = slT('state.wakeAround', { time: slTime(P.expectWake) });
  } else if (P.state === 'nightwake') {
    label = slT('state.nightwake'); big = slClock((now - P.since) / SL_MIN);
  } else if (P.state === 'early') {
    label = slT('state.morning'); big = slTime(now);
  } else {
    label = slT('state.awake'); big = slClock(P.awakeMin || 0);
    if (P.next) sub = slT(P.next.kind === 'bed' ? 'state.bedFrom' : 'state.napFrom', { time: slTime(P.next.at) });
  }
  return '<small>' + slEsc(label) + '</small><b>' + slEsc(big) + '</b>' + (sub ? '<span>' + slEsc(sub) + '</span>' : '');
}
function slRenderToday(kid, logs, now) {
  const P = slPlan(kid, logs, now);
  const asleep = P.state === 'nap' || P.state === 'night';
  let html = '<div class="sl-card sl-hero">' + slHeroTimes(kid, logs) + slRing(logs, P, now, slStateCenter(P, now))
    + '<div class="sl-hero-act">' + (asleep
      ? '<button type="button" class="sl-big" data-sl="stop">☀️ ' + slEsc(slT('act.wake')) + '</button>'
        + '<div class="sl-seg-sw" role="group">' + ['nap', 'night'].map(k => '<button type="button" class="' + (P.running.kind === k ? 'on' : '') + '" data-sl="run-kind" data-kind="' + k + '">' + slEsc(slT('kind.' + k)) + '</button>').join('') + '</div>'
      : '<button type="button" class="sl-big" data-sl="start">🌙 ' + slEsc(slT('act.sleep')) + '</button>')
    + '</div></div>';
  // the next window
  if (P.next && !asleep) {
    const over = P.state === 'over', open = now >= P.next.from;
    const pct = Math.max(0, Math.min(100, (P.awakeMin || 0) / Math.max(1, P.windowMin) * 100));
    const until = (P.next.from - now) / SL_MIN;
    html += '<div class="sl-card sl-next' + (over ? ' over' : open ? ' open' : '') + '"><div class="sl-card-h">' + slEsc(slT(P.next.kind === 'bed' ? 'next.bed' : (P.next.cat ? 'next.catnap' : 'next.nap'))) + '</div>'
      + '<div class="sl-next-row"><b class="sl-window">' + slEsc(slTime(P.next.at)) + '</b><span class="sl-chip">'
      + slEsc(over ? slT('next.over') : open ? slT('next.now') : slT('next.in', { d: slDur(until) })) + '</span></div>'
      + '<div class="sl-bar"><span style="width:' + pct.toFixed(1) + '%"></span></div>'
      + '<p class="sl-hint">' + slEsc(slT('next.window', { from: slTime(P.next.from), to: slTime(P.next.to) }) + ' · ' + slT('next.awakeFor', { d: slDur(P.awakeMin || 0), w: slDur(P.windowMin || 0) })) + '</p></div>';
  }
  html += slHintsHtml(P);
  // the plan of the day
  if (P.items.length) {
    html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('plan.title')) + '</div>';
    let napNo = 0;
    P.items.forEach(x => {
      let icon, text, time;
      if (x.kind === 'wake') { icon = '☀️'; text = slT(x.assumed ? 'plan.wakeAssumed' : 'plan.wake'); time = slTime(x.start); }
      else if (x.kind === 'bed') { icon = '🌙'; text = slT('plan.bed'); time = slT('plan.about', { time: slTime(x.start) }); }
      else {
        napNo++;
        icon = '😴';
        text = slT(x.cat ? 'plan.catnap' : 'plan.nap', { n: napNo });
        time = x.done ? slTime(x.start) + ' – ' + slTime(x.end) + ' · ' + slDur((x.end - x.start) / SL_MIN)
          : x.run ? slTime(x.start) + ' – …'
          : slT('plan.about', { time: slTime(x.start) }) + ' · ' + slDur((x.end - x.start) / SL_MIN);
      }
      const tap = x.id ? ' tap" data-sl="edit-log" data-id="' + slEsc(x.id) : '';
      html += '<div class="sl-row' + (x.pred ? ' pred' : '') + (x.run ? ' run' : '') + tap + '"><span class="sl-row-ico">' + icon + '</span><span class="sl-grow">' + slEsc(text) + '</span><span class="sl-row-t">' + slEsc(time) + '</span></div>';
    });
    html += '</div>';
  }
  // a few numbers (not at night: the day has not started yet)
  if (P.state === 'night' || P.state === 'nightwake' || P.state === 'early') return html;
  const st = slStats(logs, now, 2);
  const daySum = st[1].day + (P.running && P.running.kind === 'nap' ? (now - slDate(P.running.start)) / SL_MIN : 0);
  html += '<div class="sl-stats"><div class="sl-stat"><small>' + slEsc(slT('sum.day')) + '</small><b>' + slEsc(slDur(daySum)) + '</b></div>'
    + '<div class="sl-stat"><small>' + slEsc(slT('sum.night')) + '</small><b>' + slEsc(st[1].night ? slDur(st[1].night) : '–') + '</b></div>'
    + '<div class="sl-stat"><small>' + slEsc(slT('sum.naps')) + '</small><b>' + st[1].naps + ' / ' + P.m.N + '</b></div></div>';
  return html;
}
function slHintsHtml(P) {
  const seen = {};
  return P.hints.filter(h => !seen[h.id] && (seen[h.id] = true)).map(h => {
    const vars = h.id === 'learning' ? { n: h.n } : h.id === 'transition' ? { n: h.n } : null;
    const icon = { learning: '🌱', shortNap: '⏱', overtired: '⚠️', earlyBed: '🌙', extraNap: '💤', transition: '🔄' }[h.id] || 'ℹ️';
    return '<div class="sl-card sl-tip' + (h.id === 'overtired' ? ' warn' : '') + '"><span class="sl-tip-ico">' + icon + '</span><span>' + slEsc(slT('hint.' + h.id, vars)) + '</span></div>';
  }).join('');
}

/* ---------- Times above the ring and the time wheel (1.0.0) ----------
   Left: when the child fell asleep, right: when it woke up - of the running sleep or, if none runs, of the last one.
   A tap opens a wheel (hours and minutes, like an alarm clock). The day is worked out from the time:
   - "fell asleep": the last time this clock time was reached (today or yesterday). Running sleep: its start is changed.
     Otherwise, before the end of the last sleep: its start is changed; after it: a new sleep starts at that time (it then runs).
   - "woke up": the first time after the start of that sleep (same day or the next). Running sleep: it ends then. */
function slHeroRef(logs) {
  const run = logs.filter(l => !l.end).sort((a, b) => slDate(b.start) - slDate(a.start))[0] || null;
  const done = logs.filter(l => l.end && slDate(l.end)).sort((a, b) => slDate(b.end) - slDate(a.end));
  return { run: run, last: run ? null : done[0] || null };
}
function slHeroTimes(kid, logs) {
  const ref = slHeroRef(logs), l = ref.run || ref.last;
  const cell = (field, d, icon) => {
    const label = slT(field === 'start' ? 'log.start' : 'log.end');
    return '<button type="button" class="sl-htime ' + field + (d ? '' : ' empty') + '" data-sl="sl-time" data-field="' + field + '" aria-label="' + slEsc(label + (d ? ' ' + slTime(d) : '') + ' – ' + slT('wheel.tap')) + '">'
      + '<b>' + slEsc(d ? slTime(d) : '––:––') + '</b><span class="sl-htime-ico" aria-hidden="true">' + icon + '</span></button>';
  };
  return '<div class="sl-htimes">' + cell('start', l ? slDate(l.start) : null, '😴') + cell('end', l && l.end ? slDate(l.end) : null, '☀️') + '</div>';
}
// What a clock time (minute of the day) means for the field: { d: date, mode: 'new' | 'start' | 'end', log }
function slResolveTime(kid, field, min, now) {
  const ref = slHeroRef(slLogsOf(kid.id));
  if (field === 'end') {
    const log = ref.run || ref.last;
    if (!log) return null;
    const s = slDate(log.start);
    let d = slAtMin(slDayKey(s), min);
    if (d <= s) d = slAtMin(slAddDays(slDayKey(s), 1), min);
    return { d: d, mode: 'end', log: log };
  }
  let d = slAtMin(slDayKey(now), min);
  if (d.getTime() > now.getTime() + SL_MIN) d = slAtMin(slAddDays(slDayKey(now), -1), min);
  if (ref.run) return { d: d, mode: 'start', log: ref.run };
  if (ref.last && d < slDate(ref.last.end)) return { d: d, mode: 'start', log: ref.last };
  return { d: d, mode: 'new', log: null };
}
function slWheelHint(r) {
  if (!r) return '';
  const day = slDayLabel(slDayKey(r.d)) + ', ' + slTime(r.d);
  if (r.mode === 'new') return day + ' · ' + slT('wheel.new');
  if (r.mode === 'end' && !r.log.end) return day + ' · ' + slT('wheel.endRun');
  const s = slDate(r.log.start), e = slDate(r.log.end);
  return day + ' · ' + slT('wheel.change', { from: slTime(s), to: e ? slTime(e) : '…' });
}
// Checks and saves; returns an error text or ''
function slApplyTime(kid, r) {
  const now = new Date();
  const others = slLogsOf(kid.id).filter(l => !r.log || l.id !== r.log.id);
  const clashWith = (a, b) => others.find(l => { const x = slDate(l.start), y = l.end ? slDate(l.end) : now; return x < b && y > a; });
  const overlap = (c) => slT('err.overlap', { from: slTime(slDate(c.start)), to: c.end ? slTime(slDate(c.end)) : '…' });
  if (r.mode === 'new') {
    if (r.d > new Date(now.getTime() + 5 * SL_MIN)) return slT('err.future');
    if (others.some(l => !l.end)) return slT('err.running');
    const c = clashWith(r.d, now);
    if (c) return overlap(c);
    slDo(SL_LOGS, 'create', slId(), { family: slFam(), child: kid.id, start: slIso(r.d), end: '', kind: slAutoKind(kid, r.d), note: '', by: slMe().id || '' });
    return '';
  }
  const s = r.mode === 'start' ? r.d : slDate(r.log.start);
  const e = r.mode === 'end' ? r.d : (r.log.end ? slDate(r.log.end) : null);
  if (r.mode === 'start' && r.d > now) return slT('err.future');
  if (e && e > new Date(now.getTime() + 5 * SL_MIN)) return slT('err.future');
  if (e && e <= s) return slT('err.order');
  if ((e || now) - s > 16 * 3600000) return slT('err.long');
  const c = clashWith(s, e || now);
  if (c) return overlap(c);
  slDo(SL_LOGS, 'update', r.log.id, r.mode === 'start' ? { start: slIso(s) } : { end: slIso(e) });
  return '';
}
const SL_WHEEL_ITEM = 44;   // height of one line of the wheel (px)
const SL_WHEEL_COPIES = 5;  // the values are repeated, so the wheel turns round like a clock
function slWheelColHtml(col, n, label) {
  let items = '';
  for (let c = 0; c < SL_WHEEL_COPIES; c++) for (let i = 0; i < n; i++) items += '<div class="sl-witem" data-v="' + i + '">' + slPad(i) + '</div>';
  return '<div class="sl-wcol" data-col="' + col + '" data-n="' + n + '" tabindex="0" role="spinbutton" aria-label="' + slEsc(label) + '" aria-valuemin="0" aria-valuemax="' + (n - 1) + '">' + items + '</div>';
}
function slWheelValue(colEl) {
  const n = Number(colEl.dataset.n);
  return ((Math.round(colEl.scrollTop / SL_WHEEL_ITEM) % n) + n) % n;
}
function slWheelSet(colEl, v, smooth) {
  const n = Number(colEl.dataset.n);
  const top = (Math.floor(SL_WHEEL_COPIES / 2) * n + v) * SL_WHEEL_ITEM;
  if (smooth && colEl.scrollTo) colEl.scrollTo({ top: top, behavior: 'smooth' }); else colEl.scrollTop = top;
}
// Tilts the lines like a drum and fades the ones far from the middle
function slWheelPaint(colEl) {
  const pad = (colEl.clientHeight - SL_WHEEL_ITEM) / 2;   // the column has this padding on top, so the first line can reach the middle
  const mid = colEl.scrollTop + colEl.clientHeight / 2;
  const items = colEl.children;
  colEl.querySelectorAll('.sl-witem.on').forEach(x => x.classList.remove('on'));
  const first = Math.max(0, Math.floor(colEl.scrollTop / SL_WHEEL_ITEM) - 2), last = Math.min(items.length - 1, first + 9);
  for (let i = first; i <= last; i++) {
    const dist = (pad + (i + 0.5) * SL_WHEEL_ITEM - mid) / SL_WHEEL_ITEM;
    const a = Math.max(-1, Math.min(1, dist / 3));
    items[i].style.transform = 'rotateX(' + (-a * 62).toFixed(1) + 'deg) scale(' + (1 - Math.abs(a) * 0.12).toFixed(3) + ')';
    items[i].style.opacity = (1 - Math.min(0.8, Math.abs(dist) * 0.3)).toFixed(2);
    items[i].classList.toggle('on', Math.abs(dist) < 0.5);
  }
  colEl.setAttribute('aria-valuenow', slWheelValue(colEl));
}
function slOpenWheel(field) {
  const kid = slKid();
  if (!kid) return;
  const now = new Date();
  const ref = slHeroRef(slLogsOf(kid.id));
  const log = ref.run || ref.last;
  if (field === 'end' && !log) field = 'start';   // nothing to end yet: start with falling asleep
  // the wheel starts with the time shown on the button (start / end of the running or the last sleep); an empty one (––:––)
  // starts at "now" (since 1.1.0)
  const init = field === 'end' ? (log.end ? slDate(log.end) : now) : (log ? slDate(log.start) : now);
  const title = slT(field === 'start' ? 'log.start' : 'log.end');
  // above the wheel the time as text – it can also be typed (18:30 or 1830; since add-on 1.0.1, like the time wheel of pinn. 1.185.1)
  const m = slModal('slWheelModal', '<h3>' + slEsc(title) + '</h3>'
    + '<input type="text" class="sl-wtext" id="slWText" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="18:30" aria-label="' + slEsc(title) + '">'
    + '<div class="sl-wheel"><div class="sl-wband" aria-hidden="true"></div>' + slWheelColHtml('h', 24, slT('wheel.hour')) + '<span class="sl-wsep" aria-hidden="true">:</span>' + slWheelColHtml('m', 60, slT('wheel.minute')) + '</div>'
    + '<p class="sl-hint sl-whint" id="slWHint" aria-live="polite"></p><p class="sl-error" id="slWErr"></p>'
    + '<div class="sl-foot"><button type="button" class="sl-btn" data-sl-close>' + slEsc(slT('btn.cancel')) + '</button><span class="sl-fill"></span>'
    + '<button type="button" class="sl-btn primary" id="slWSave">' + slEsc(slT('btn.save')) + '</button></div>');
  m.querySelector('.sl-dialog').classList.add('sl-wdialog');
  const cols = Array.from(m.querySelectorAll('.sl-wcol'));
  const current = () => slResolveTime(kid, field, slWheelValue(cols[0]) * 60 + slWheelValue(cols[1]), new Date());
  const text = m.querySelector('#slWText');
  let typing = false;
  const hint = () => {
    const el = m.querySelector('#slWHint'); if (el) el.textContent = slWheelHint(current()); m.querySelector('#slWErr').textContent = '';
    if (!typing) text.value = slPad(slWheelValue(cols[0])) + ':' + slPad(slWheelValue(cols[1]));
  };
  const typed = () => {
    const t = text.value.trim();
    const a = t.match(/^(\d{1,2})\s*[:.h]\s*(\d{1,2})$/), b = t.match(/^(\d{3,4})$/);
    const h = a ? Number(a[1]) : (b ? Number(b[1].slice(0, -2)) : NaN), mi = a ? Number(a[2]) : (b ? Number(b[1].slice(-2)) : NaN);
    return h >= 0 && h <= 23 && mi >= 0 && mi <= 59 ? { h: h, m: mi } : null;
  };
  text.addEventListener('focus', () => { typing = true; });
  text.addEventListener('blur', () => { typing = false; hint(); });
  text.addEventListener('input', () => { const v = typed(); if (v) { slWheelSet(cols[0], v.h, true); slWheelSet(cols[1], v.m, true); } });
  text.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); m.querySelector('#slWSave').click(); } });
  cols.forEach(col => {
    let frame = 0, settle = 0;
    col.addEventListener('scroll', () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; slWheelPaint(col); hint(); });
      clearTimeout(settle);
      // after the wheel stopped: back to the middle copy (same value, the jump cannot be seen)
      settle = setTimeout(() => { const n = Number(col.dataset.n), v = slWheelValue(col); if (Math.abs(col.scrollTop - (Math.floor(SL_WHEEL_COPIES / 2) * n + v) * SL_WHEEL_ITEM) > n * SL_WHEEL_ITEM / 2) slWheelSet(col, v, false); }, 160);
    }, { passive: true });
    col.addEventListener('click', (ev) => { const it = ev.target.closest('.sl-witem'); if (it) col.scrollTo({ top: Array.prototype.indexOf.call(col.children, it) * SL_WHEEL_ITEM, behavior: 'smooth' }); });
    col.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
      ev.preventDefault();
      const n = Number(col.dataset.n);
      slWheelSet(col, (slWheelValue(col) + (ev.key === 'ArrowUp' ? -1 : 1) + n) % n, true);
    });
  });
  // Safari snaps a scroll container that was just created back to its first line when it is drawn for the first time – the wheel
  // then showed 00:00 (fixed in 1.1.0): snapping stays off until the start value stands, and it is set again after the first frames
  let touched = false;
  const mark = () => { touched = true; };
  cols.forEach(col => { ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(t => col.addEventListener(t, mark, { passive: true })); col.style.scrollSnapType = 'none'; });
  text.addEventListener('input', mark);
  const place = () => { if (touched) return; slWheelSet(cols[0], init.getHours(), false); slWheelSet(cols[1], init.getMinutes(), false); cols.forEach(slWheelPaint); hint(); };
  place();
  requestAnimationFrame(() => requestAnimationFrame(() => { place(); cols.forEach(col => { col.style.scrollSnapType = ''; }); setTimeout(place, 120); }));
  m.querySelector('#slWSave').onclick = () => {
    const v = typing ? typed() : null;
    if (v) { slWheelSet(cols[0], v.h, false); slWheelSet(cols[1], v.m, false); }
    const r = current();
    const err = r ? slApplyTime(kid, r) : slT('err.start');
    if (err) { m.querySelector('#slWErr').textContent = err; return; }
    slCloseModal('slWheelModal');
    renderSleep();
  };
}

/* ---------- Settings: areas on / off for the child (1.0.0) ---------- */
function slRenderSettings(kid) {
  const row = (key, icon, label, on, disabled) => '<label class="sl-srow' + (disabled ? ' off' : '') + '"><span class="sl-row-ico">' + icon + '</span><span class="sl-grow">' + slEsc(label) + '</span>'
    + '<input type="checkbox" class="sl-switch" data-sl="mod" data-key="' + key + '"' + (on ? ' checked' : '') + (disabled ? ' disabled' : '') + ' role="switch"></label>';
  const ico = (k) => typeof SL_ICON !== 'undefined' && SL_ICON[k] ? SL_ICON[k] : '';
  let html = '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('set.areas')) + '</div>'
    + SL_MODULES.map(k => row(k, SL_TAB_ICON[k], slT('tab.' + k), slOn(kid, k), false)).join('')
    + '<p class="sl-hint" style="margin-top:8px">' + slEsc(slT('set.hint', { name: kid.name || '?' })) + '</p></div>';
  const feedOff = !slOn(kid, 'feed');
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('tab.feed')) + '</div>'
    + SL_FEED_KINDS.map(k => row(k, ico(k), slT(k === 'pump' ? 'pump.title' : 'feed.' + k), slOn(kid, k), feedOff)).join('')
    + (feedOff ? '<p class="sl-hint" style="margin-top:8px">' + slEsc(slT('set.feedOff')) + '</p>' : '') + '</div>';
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('set.kid')) + '</div>'
    + '<div class="sl-row tap" data-sl="edit-kid"><span class="sl-row-ico">✎</span><span class="sl-grow">' + slEsc(slT('kid.edit')) + '<span class="sl-sub">' + slEsc(slT('set.kidHint')) + '</span></span><span class="sl-chev">›</span></div></div>';
  return html;
}

/* ---------- Log (history) ---------- */
function slRenderLog(kid, logs) {
  let html = '<div class="sl-actions"><button type="button" class="sl-btn primary" data-sl="add">＋ ' + slEsc(slT('act.add')) + '</button></div>';
  if (!logs.length) return html + '<div class="sl-card sl-empty"><span class="sl-ico">📖</span>' + slEsc(slT('log.empty')) + '</div>';
  const groups = {};
  logs.forEach(l => {
    const s = slDate(l.start);
    const key = l.kind === 'night' ? slNightDay(s) : slDayKey(s);
    (groups[key] = groups[key] || []).push(l);
  });
  Object.keys(groups).sort().reverse().slice(0, 21).forEach(key => {
    const list = groups[key].sort((a, b) => slDate(b.start) - slDate(a.start));
    const total = list.reduce((s, l) => s + (l.end ? (slDate(l.end) - slDate(l.start)) / SL_MIN : 0), 0);
    html += '<div class="sl-card"><div class="sl-card-h sl-dayh"><span>' + slEsc(slDayLabel(key)) + '</span><span>' + slEsc(slDur(total)) + '</span></div>'
      + list.map(l => {
        const s = slDate(l.start), e = slDate(l.end);
        return '<div class="sl-row tap" data-sl="edit-log" data-id="' + slEsc(l.id) + '"><span class="sl-row-ico">' + (l.kind === 'night' ? '🌙' : '😴') + '</span><span class="sl-grow">'
          + slEsc(slTime(s)) + ' – ' + (e ? slEsc(slTime(e)) : '…') + (l.note ? '<span class="sl-sub">' + slEsc(l.note) + '</span>' : '') + '</span><span class="sl-row-t">' + slEsc(e ? slDur((e - s) / SL_MIN) : slT('log.running')) + '</span></div>';
      }).join('') + '</div>';
  });
  return html;
}

/* ---------- Statistics ---------- */
function slRenderStats(kid, logs, now) {
  const m = slModel(kid, logs, now);
  const days = slStats(logs, now, slStatsDays);
  const full = days.slice(0, -1);   // today is not over yet
  const avg = (f) => { const v = full.filter(d => d.day + d.night > 0); return v.length ? v.reduce((s, d) => s + f(d), 0) / v.length : 0; };
  let html = '<div class="sl-actions"><div class="sl-seg-sw" role="group">' + [7, 14].map(n => '<button type="button" class="' + (slStatsDays === n ? 'on' : '') + '" data-sl="stats-days" data-n="' + n + '">' + slEsc(slT('stats.days', { n: n })) + '</button>').join('') + '</div></div>';
  // bars: night + day sleep per day
  const max = Math.max(12 * 60, ...days.map(d => d.day + d.night));
  const top = Math.ceil(max / 120) * 120;
  const W = 320, H = 150, pad = 26, bw = (W - pad) / days.length;
  let bars = '';
  for (let h = 0; h <= top; h += top / 4) {
    const y = H - 18 - (h / top) * (H - 30);
    bars += '<line class="sl-grid" x1="' + pad + '" x2="' + W + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/><text class="sl-axis" x="' + (pad - 4) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end">' + Math.round(h / 60) + 'h</text>';
  }
  days.forEach((d, i) => {
    const x = pad + i * bw + bw * 0.18, w = bw * 0.64;
    const hn = d.night / top * (H - 30), hd = d.day / top * (H - 30);
    const y0 = H - 18;
    bars += '<rect class="sl-b-night" x="' + x.toFixed(1) + '" y="' + (y0 - hn).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hn.toFixed(1) + '" rx="3"/>'
      + '<rect class="sl-b-day" x="' + x.toFixed(1) + '" y="' + (y0 - hn - hd).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hd.toFixed(1) + '" rx="3"/>';
    if (days.length <= 7 || i % 2 === days.length % 2) bars += '<text class="sl-axis" x="' + (x + w / 2).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle">' + slEsc(slWeekday(d.key)) + '</text>';
  });
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('stats.total')) + '</div><svg class="sl-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + slEsc(slT('stats.total')) + '">' + bars + '</svg>'
    + '<div class="sl-legend"><span><i class="sl-b-night"></i>' + slEsc(slT('stats.night')) + '</span><span><i class="sl-b-day"></i>' + slEsc(slT('stats.day')) + '</span></div></div>';
  // sleep diary: one line per day, 0-24 h
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('stats.diary')) + '</div><div class="sl-diary">';
  days.slice().reverse().forEach(d => {
    const d0 = slAtMin(d.key, 0).getTime(), d1 = slAtMin(d.key, 1440).getTime();
    const blocks = logs.map(l => {
      const s = slDate(l.start).getTime(), e = l.end ? slDate(l.end).getTime() : now.getTime();
      if (e <= d0 || s >= d1) return '';
      const a = (Math.max(s, d0) - d0) / (d1 - d0) * 100, b = (Math.min(e, d1) - d0) / (d1 - d0) * 100;
      return '<i class="' + (l.kind === 'night' ? 'night' : 'nap') + '" style="left:' + a.toFixed(2) + '%;width:' + Math.max(0.6, b - a).toFixed(2) + '%"></i>';
    }).join('');
    html += '<div class="sl-drow"><span>' + slEsc(slWeekday(d.key)) + '</span><div class="sl-dline">' + blocks + '</div></div>';
  });
  html += '<div class="sl-drow sl-dscale"><span></span><div>' + [0, 6, 12, 18, 24].map(h => '<em style="left:' + (h / 24 * 100) + '%">' + h + '</em>').join('') + '</div></div></div></div>';
  // averages
  const wwAll = m.days.filter(d => d.complete).flatMap(d => d.ww);
  const wakeAvg = slWMean(m.days.filter(d => d.wakeMin != null).map(d => [d.wakeMin, 1]));
  const bedAvg = slWMean(m.days.filter(d => d.bedMin != null).map(d => [d.bedMin, 1]));
  const cell = (k, v) => '<div class="sl-stat"><small>' + slEsc(slT(k)) + '</small><b>' + slEsc(v) + '</b></div>';
  html += '<div class="sl-stats sl-stats-4">' + cell('stats.avgTotal', slDur(avg(d => d.day + d.night))) + cell('stats.avgNight', slDur(avg(d => d.night))) + cell('stats.avgDay', slDur(avg(d => d.day)))
    + cell('stats.avgNaps', (Math.round(avg(d => d.naps) * 10) / 10).toLocaleString(slLocale())) + cell('stats.avgWake', wakeAvg == null ? '–' : slHM(wakeAvg)) + cell('stats.avgBed', bedAvg == null ? '–' : slHM(bedAvg))
    + cell('stats.avgWindow', wwAll.length ? slDur(wwAll.reduce((s, v) => s + v, 0) / wwAll.length) : '–') + cell('stats.wakings', (Math.round(avg(d => d.wakings) * 10) / 10).toLocaleString(slLocale())) + '</div>';
  // what the model expects (so the plan is easy to follow)
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('model.title')) + '</div>'
    + '<div class="sl-row"><span class="sl-grow">' + slEsc(slT('model.age')) + '</span><span class="sl-row-t">' + slEsc(slAgeText(kid, now)) + '</span></div>'
    + '<div class="sl-row"><span class="sl-grow">' + slEsc(slT('model.naps')) + '</span><span class="sl-row-t">' + m.N + '</span></div>'
    + m.ww.map((w, i) => '<div class="sl-row"><span class="sl-grow">' + slEsc(i === m.N ? slT('model.wwBed') : slT('model.ww', { n: i + 1 })) + '</span><span class="sl-row-t">' + slEsc(slDur(w)) + '</span></div>').join('')
    + '<div class="sl-row"><span class="sl-grow">' + slEsc(slT('model.bed')) + '</span><span class="sl-row-t">' + slEsc(slHM(m.bedMin)) + '</span></div>'
    + '<div class="sl-conf"><span>' + slEsc(slT('model.conf')) + '</span><div class="sl-bar"><span style="width:' + Math.round(m.conf * 100) + '%"></span></div><small>' + slEsc(slT('model.days', { n: m.nDays })) + '</small></div>'
    + '<p class="sl-hint">' + slEsc(slT('model.note')) + '</p></div>';
  return html;
}
function slAgeText(kid, now) {
  const b = slDate(kid.birth ? kid.birth + 'T12:00:00' : '');
  if (!b) return slT('model.noBirth');
  const fmt = (w) => w < 13 ? slT('age.weeks', { n: Math.floor(w) }) : w < 104 ? slT('age.months', { n: Math.floor(w / 4.345) }) : slT('age.years', { n: Math.floor(w / 52.18) });
  const raw = (now - b) / (7 * 86400000), corr = slAgeWeeks(kid, now);
  return Math.abs(raw - corr) > 1 ? fmt(raw) + ' (' + slT('age.corrected', { a: fmt(corr) }) + ')' : fmt(raw);
}

/* ---------- Reminders: store the next window on the child (the server sends the push) ---------- */
// Only when somebody switched the reminder on; only changed values are written
function slSyncNext(kid, logs, now) {
  const list = Array.isArray(kid.notify) ? kid.notify : [];
  const change = {};
  if (list.some(n => n && n.sleep !== false)) {
    const P = slPlan(kid, logs, now);
    const want = slOn(kid, 'sleep') && P.next && P.state !== 'nap' && P.state !== 'night'
      ? { next_at: slIso(P.next.from), next_label: slTime(P.next.at), next_kind: P.next.kind }
      : { next_at: '', next_label: '', next_kind: '' };
    if (want.next_at !== kid.next_at || want.next_label !== kid.next_label) Object.assign(change, want);
  }
  if (list.some(n => n && n.feed) && typeof window.SL_FEED_NEXT === 'function') {
    const f = slTabOn(kid, 'feed') ? window.SL_FEED_NEXT(kid, now) : null;
    const want = f ? { feed_next_at: slIso(f.at), feed_next_label: f.label } : { feed_next_at: '', feed_next_label: '' };
    if (want.feed_next_at !== kid.feed_next_at || want.feed_next_label !== kid.feed_next_label) Object.assign(change, want);
  }
  // 1.0.0: "wakes up soon" - while the child sleeps, the expected wake-up (the server only sends it while the sleep still runs)
  if (list.some(n => n && n.wake)) {
    const P = slPlan(kid, logs, now);
    const want = slOn(kid, 'sleep') && (P.state === 'nap' || P.state === 'night') && P.expectWake && P.expectWake > now
      ? { wake_at: slIso(P.expectWake), wake_label: slTime(P.expectWake) } : { wake_at: '', wake_label: '' };
    if (want.wake_at !== (kid.wake_at || '') || want.wake_label !== (kid.wake_label || '')) Object.assign(change, want);
  }
  if (Object.keys(change).length) slDo(SL_KIDS, 'update', kid.id, change);
}

/* ---------- Actions ---------- */
function slAutoKind(kid, now) {
  const m = slModel(kid, slLogsOf(kid.id), now);
  const min = slMinOfDay(now) + (slMinOfDay(now) < 720 ? 1440 : 0);
  const bed = m.bedMin, wakeNext = m.wakeMin + 1440;
  return min >= bed - 75 && min < wakeNext - 60 ? 'night' : 'nap';
}
function slStart() {
  const kid = slKid();
  if (!kid) return;
  if (slLogsOf(kid.id).some(l => !l.end)) { renderSleep(); return; }   // somebody else started it already
  const now = new Date();
  slDo(SL_LOGS, 'create', slId(), { family: slFam(), child: kid.id, start: slIso(now), end: '', kind: slAutoKind(kid, now), note: '', by: slMe().id || '' });
  renderSleep();
}
function slStop() {
  const kid = slKid();
  const run = kid && slLogsOf(kid.id).filter(l => !l.end).pop();
  if (!run) { renderSleep(); return; }
  const now = new Date();
  if (now - slDate(run.start) < SL_MIN) slDo(SL_LOGS, 'delete', run.id);   // tapped by mistake
  else slDo(SL_LOGS, 'update', run.id, { end: slIso(now) });
  renderSleep();
}

/* ---------- Modals ---------- */
function slModal(id, html) {
  let m = document.getElementById(id);
  if (!m) { m = document.createElement('div'); m.id = id; m.className = 'sl-modal fixed inset-0 hidden'; document.body.appendChild(m); }
  m.innerHTML = '<div class="sl-dialog" role="dialog" aria-modal="true"><button type="button" class="sl-close" data-sl-close aria-label="' + slEsc(slT('btn.close')) + '">×</button>' + html + '</div>';
  const kid = slKid();
  m.style.setProperty('--sl-c', slColor(kid));
  m.classList.remove('hidden');
  m.onclick = (ev) => { if (ev.target === m || ev.target.closest('[data-sl-close]')) slCloseModal(id); };
  return m;
}
function slCloseModal(id) { const m = document.getElementById(id); if (m) { m.classList.add('hidden'); m.innerHTML = ''; } }

// Add or edit a sleep entry
function slOpenLog(id) {
  const kid = slKid();
  if (!kid) return;
  const log = id ? slLogs.find(l => l.id === id) : null;
  const now = new Date();
  const start = log ? slDate(log.start) : new Date(now.getTime() - 60 * SL_MIN);
  const end = log ? slDate(log.end) : now;
  let kind = log ? log.kind : slAutoKind(kid, start);
  const m = slModal('slLogModal', '<h3>' + slEsc(slT(log ? 'log.edit' : 'log.new')) + '</h3>'
    + '<div class="sl-seg-sw wide" role="group" id="slLKind">' + ['nap', 'night'].map(k => '<button type="button" data-kind="' + k + '" class="' + (kind === k ? 'on' : '') + '">' + slEsc(slT('kind.' + k)) + '</button>').join('') + '</div>'
    + '<div class="sl-field"><label for="slLStart">' + slEsc(slT('log.start')) + '</label><input class="sl-input" type="datetime-local" id="slLStart" value="' + slEsc(slLocalInput(start)) + '"></div>'
    + '<div class="sl-field"><label for="slLEnd">' + slEsc(slT('log.end')) + '</label><input class="sl-input" type="datetime-local" id="slLEnd" value="' + (end ? slEsc(slLocalInput(end)) : '') + '">'
    + '<label class="sl-check"><input type="checkbox" id="slLRun"' + (log && !log.end ? ' checked' : '') + '><span>' + slEsc(slT('log.stillAsleep')) + '</span></label></div>'
    + '<div class="sl-field"><label for="slLNote">' + slEsc(slT('log.note')) + '</label><input class="sl-input" id="slLNote" maxlength="500" placeholder="' + slEsc(slT('log.notePh')) + '" value="' + slEsc(log ? log.note : '') + '"></div>'
    + (log && typeof slByName === 'function' && slByName(log.by) ? '<p class="sl-hint">' + slEsc(slT('entry.by', { name: slByName(log.by) })) + '</p>' : '')
    + '<p class="sl-error" id="slLErr"></p>'
    + '<div class="sl-foot">' + (log ? '<button type="button" class="sl-btn danger" id="slLDel">' + slEsc(slT('btn.delete')) + '</button>' : '') + '<span class="sl-fill"></span>'
    + '<button type="button" class="sl-btn" data-sl-close>' + slEsc(slT('btn.cancel')) + '</button><button type="button" class="sl-btn primary" id="slLSave">' + slEsc(slT('btn.save')) + '</button></div>');
  const runBox = m.querySelector('#slLRun'), endEl = m.querySelector('#slLEnd');
  const syncRun = () => { endEl.disabled = runBox.checked; };
  runBox.onchange = syncRun; syncRun();
  m.querySelectorAll('#slLKind button').forEach(b => { b.onclick = () => { kind = b.dataset.kind; m.querySelectorAll('#slLKind button').forEach(x => x.classList.toggle('on', x === b)); }; });
  m.querySelector('#slLSave').onclick = () => {
    const err = m.querySelector('#slLErr');
    const s = slDate(m.querySelector('#slLStart').value);
    const running = runBox.checked;
    const e = running ? null : slDate(endEl.value);
    if (!s) { err.textContent = slT('err.start'); return; }
    if (!running && !e) { err.textContent = slT('err.end'); return; }
    if (e && e <= s) { err.textContent = slT('err.order'); return; }
    if (e && e - s > 16 * 3600000) { err.textContent = slT('err.long'); return; }
    if (s > new Date(Date.now() + 5 * SL_MIN)) { err.textContent = slT('err.future'); return; }
    const others = slLogsOf(kid.id).filter(l => !log || l.id !== log.id);
    if (running && others.some(l => !l.end)) { err.textContent = slT('err.running'); return; }
    const sEnd = e || new Date();
    const clash = others.find(l => { const a = slDate(l.start), b = l.end ? slDate(l.end) : new Date(); return a < sEnd && b > s; });
    if (clash) { err.textContent = slT('err.overlap', { from: slTime(slDate(clash.start)), to: clash.end ? slTime(slDate(clash.end)) : '…' }); return; }
    const data = { start: slIso(s), end: e ? slIso(e) : '', kind: kind, note: m.querySelector('#slLNote').value.trim().slice(0, 500) };
    if (log) slDo(SL_LOGS, 'update', log.id, data);
    else slDo(SL_LOGS, 'create', slId(), Object.assign({ family: slFam(), child: kid.id, by: slMe().id || '' }, data));
    slCloseModal('slLogModal');
    renderSleep();
  };
  const del = m.querySelector('#slLDel');
  if (del) del.onclick = () => { if (!confirm(slT('log.confirmDelete'))) return; slDo(SL_LOGS, 'delete', log.id); slCloseModal('slLogModal'); renderSleep(); };
}

// Warning thresholds of a child (hours, 0 = off), field "modules.warn" (1.2.0)
function slWarnVal(kid, key) { const v = kid && kid.modules && kid.modules.warn ? Number(kid.modules.warn[key]) : 0; return v > 0 ? slNumField(v) : ''; }
function slWarnRead(raw) { raw = String(raw || '').trim(); if (raw === '') return 0; const v = slNum(raw); return isNaN(v) || v < 0 || v > 48 ? null : Math.round(v * 10) / 10; }
// Add or edit a child (with the own reminder)
function slOpenKid(id) {
  const kid = id ? slKids.find(k => k.id === id) : null;
  const me = slMe().id || '';
  const mine = kid && kid.notify.find(n => n.u === me);
  let color = kid ? kid.color : '';
  const linkable = slMembers().filter(x => x.id === (kid && kid.member) || !slKids.some(k => k.member === x.id));
  const m = slModal('slKidModal', '<h3>' + slEsc(slT(kid ? 'kid.edit' : 'kid.new')) + '</h3>'
    + (linkable.length || (kid && kid.member) ? '<div class="sl-field"><label for="slKMember">' + slEsc(slT('kid.member')) + '</label><select class="sl-input" id="slKMember"><option value="">' + slEsc(slT('kid.memberNone')) + '</option>'
      + linkable.sort((a, b) => (slMemberIsChild(b) || slAgeYears(slMemberBirth(b), new Date()) < 18) - (slMemberIsChild(a) || slAgeYears(slMemberBirth(a), new Date()) < 18))
        .map(x => '<option value="' + slEsc(x.id) + '"' + (kid && kid.member === x.id ? ' selected' : '') + '>' + slEsc(slMemberName(x) || '?') + '</option>').join('') + '</select>'
      + '<p class="sl-hint" id="slKLinked" style="margin-top:4px"></p></div>' : '')
    + '<div class="sl-field" data-own="name"><label for="slKName">' + slEsc(slT('kid.name')) + '</label><input class="sl-input" id="slKName" maxlength="80" value="' + slEsc(kid ? kid.name : '') + '"></div>'
    + '<div class="sl-two"><div class="sl-field" data-own="birth"><label for="slKBirth">' + slEsc(slT('kid.birth')) + '</label><input class="sl-input" type="date" id="slKBirth" value="' + slEsc(kid ? kid.birth : '') + '"></div>'
    + '<div class="sl-field"><label for="slKDue">' + slEsc(slT('kid.due')) + '</label><input class="sl-input" type="date" id="slKDue" value="' + slEsc(kid ? kid.due : '') + '"></div></div>'
    + '<p class="sl-hint" style="margin:-6px 0 12px">' + slEsc(slT('kid.dueHint')) + '</p>'
    + '<div class="sl-field"><label for="slKSex">' + slEsc(slT('kid.sex')) + '</label><select class="sl-input" id="slKSex">' + [['', 'kid.sexNone'], ['f', 'kid.sexF'], ['m', 'kid.sexM']].map(x => '<option value="' + x[0] + '"' + ((kid ? kid.sex : '') === x[0] ? ' selected' : '') + '>' + slEsc(slT(x[1])) + '</option>').join('') + '</select>'
    + '<p class="sl-hint" style="margin-top:4px">' + slEsc(slT('kid.sexHint')) + '</p></div>'
    + '<div class="sl-two"><div class="sl-field"><label for="slKWake">' + slEsc(slT('kid.wake')) + '</label><input class="sl-input" type="time" id="slKWake" value="' + slEsc(kid ? kid.wake_target : '') + '"></div>'
    + '<div class="sl-field"><label for="slKBed">' + slEsc(slT('kid.bed')) + '</label><input class="sl-input" type="time" id="slKBed" value="' + slEsc(kid ? kid.bed_target : '') + '"></div></div>'
    + '<p class="sl-hint" style="margin:-6px 0 12px">' + slEsc(slT('kid.targetHint')) + '</p>'
    + '<div class="sl-field" data-own="color"><label>' + slEsc(slT('kid.color')) + '</label><div class="sl-swatches" id="slKColors">'
    + SL_COLORS.map(c => '<button type="button" class="sl-swatch' + ((c || '') === (color || '') ? ' on' : '') + '" data-color="' + c + '" style="background:' + (c || 'var(--c-pine)') + '" aria-label="' + slEsc(c || slT('kid.colorDefault')) + '"></button>').join('') + '</div></div>'
    + '<div class="sl-subcard"><div class="sl-card-h">' + slEsc(slT('warn.title')) + '</div><div class="sl-two">'
    + '<div class="sl-field"><label for="slKWarnFeed">' + slEsc(slT('warn.feed')) + '</label><input class="sl-input" id="slKWarnFeed" inputmode="decimal" autocomplete="off" placeholder="4" value="' + slEsc(slWarnVal(kid, 'feed')) + '"></div>'
    + '<div class="sl-field"><label for="slKWarnDia">' + slEsc(slT('warn.diaper')) + '</label><input class="sl-input" id="slKWarnDia" inputmode="decimal" autocomplete="off" placeholder="4" value="' + slEsc(slWarnVal(kid, 'diaper')) + '"></div></div>'
    + '<p class="sl-hint">' + slEsc(slT('warn.hint')) + '</p></div>'
    + '<div class="sl-subcard"><label class="sl-check"><input type="checkbox" id="slKNotify"' + (mine && mine.sleep !== false ? ' checked' : '') + '><span>' + slEsc(slT('kid.notify')) + '</span></label>'
    + '<label class="sl-check"><input type="checkbox" id="slKNotifyFeed"' + (mine && mine.feed ? ' checked' : '') + '><span>' + slEsc(slT('kid.notifyFeed')) + '</span></label>'
    + '<label class="sl-check"><input type="checkbox" id="slKNotifyWake"' + (mine && mine.wake ? ' checked' : '') + '><span>' + slEsc(slT('kid.notifyWake')) + '</span></label>'
    + '<label class="sl-check"><input type="checkbox" id="slKNotifyWarn"' + (mine && mine.warn ? ' checked' : '') + '><span>' + slEsc(slT('kid.notifyWarn')) + '</span></label>'
    + '<label class="sl-check"><input type="checkbox" id="slKNotifyLog"' + (mine && mine.log ? ' checked' : '') + '><span>' + slEsc(slT('kid.notifyLog')) + '</span></label>'
    + '<div class="sl-field" style="margin:4px 0 0"><label for="slKLead">' + slEsc(slT('kid.lead')) + '</label><select class="sl-input" id="slKLead">'
    + [0, 5, 10, 15, 20, 30].map(n => '<option value="' + n + '"' + ((mine ? Number(mine.lead) : 10) === n ? ' selected' : '') + '>' + slEsc(n ? slT('kid.leadMin', { n: n }) : slT('kid.leadOpen')) + '</option>').join('') + '</select></div>'
    + '<p class="sl-hint">' + slEsc(slT('kid.notifyHint')) + '</p></div>'
    + '<p class="sl-error" id="slKErr"></p>'
    + '<div class="sl-foot">' + (kid ? '<button type="button" class="sl-btn danger" id="slKDel">' + slEsc(slT('btn.delete')) + '</button>' : '') + '<span class="sl-fill"></span>'
    + '<button type="button" class="sl-btn" data-sl-close>' + slEsc(slT('btn.cancel')) + '</button><button type="button" class="sl-btn primary" id="slKSave">' + slEsc(slT('btn.save')) + '</button></div>');
  m.querySelectorAll('#slKColors .sl-swatch').forEach(b => { b.onclick = () => { color = b.dataset.color; m.querySelectorAll('#slKColors .sl-swatch').forEach(x => x.classList.toggle('on', x === b)); }; });
  // linked to a member: name, birthday (if pinn. knows it) and colour (if the member has one) come from pinn.
  const memSel = m.querySelector('#slKMember');
  const showOwn = () => {
    const mem = memSel && memSel.value ? slMembers().find(x => x.id === memSel.value) : null;
    const b = mem ? slMemberBirth(mem) : '';
    const hasColor = !!(mem && /^#[0-9a-f]{6}$/i.test(mem.color || ''));
    m.querySelector('[data-own="name"]').classList.toggle('sl-hide', !!mem);
    m.querySelector('[data-own="birth"]').classList.toggle('sl-hide', !!(mem && b));
    m.querySelector('[data-own="color"]').classList.toggle('sl-hide', hasColor);
    const info = m.querySelector('#slKLinked');
    if (info) info.textContent = mem ? slT(b ? 'kid.linkedInfo' : 'kid.linkedNoBirth', { name: slMemberName(mem), birth: b ? slAtMin(b, 720).toLocaleDateString(slLocale()) : '' }) : '';
    if (mem) { m.querySelector('#slKName').value = slMemberName(mem); if (b) m.querySelector('#slKBirth').value = b; }
  };
  if (memSel) { memSel.onchange = showOwn; showOwn(); }
  m.querySelector('#slKSave').onclick = async () => {
    const memberId = memSel ? memSel.value : (kid ? kid.member : '');
    const name = m.querySelector('#slKName').value.trim();
    const err = m.querySelector('#slKErr');
    if (!name) { err.textContent = slT('err.name'); return; }
    const birth = m.querySelector('#slKBirth').value, due = m.querySelector('#slKDue').value;
    if (birth && birth > slDayKey(new Date())) { err.textContent = slT('err.birth'); return; }
    // warning thresholds in hours (empty = off), kept in "modules" next to the areas that are switched off
    const wf = slWarnRead(m.querySelector('#slKWarnFeed').value), wd = slWarnRead(m.querySelector('#slKWarnDia').value);
    if (wf == null || wd == null) { err.textContent = slT('warn.err'); return; }
    const data = { modules: Object.assign({}, kid ? kid.modules : {}, { warn: { feed: wf, diaper: wd } }), name: name, birth: birth, due: due, sex: m.querySelector('#slKSex').value, color: color || '', wake_target: m.querySelector('#slKWake').value, bed_target: m.querySelector('#slKBed').value, member: memberId || '' };
    const want = m.querySelector('#slKNotify').checked;
    const wantFeed = m.querySelector('#slKNotifyFeed').checked;
    const wantWake = m.querySelector('#slKNotifyWake').checked;
    const wantWarn = m.querySelector('#slKNotifyWarn').checked;
    const wantLog = m.querySelector('#slKNotifyLog').checked;
    const lead = Number(m.querySelector('#slKLead').value) || 0;
    let id2 = kid ? kid.id : '';
    if (kid) slDo(SL_KIDS, 'update', kid.id, data);
    else { id2 = slId(); slDo(SL_KIDS, 'create', id2, Object.assign({ family: slFam(), notify: [], next_at: '', next_label: '', next_kind: '' }, data)); slActive = id2; slStore('active', id2); }
    slCloseModal('slKidModal');
    const had = { sleep: !!(mine && mine.sleep !== false), feed: !!(mine && mine.feed), wake: !!(mine && mine.wake), warn: !!(mine && mine.warn), log: !!(mine && mine.log) };
    if (want !== had.sleep || wantFeed !== had.feed || wantWake !== had.wake || wantWarn !== had.warn || wantLog !== had.log || ((want || wantFeed || wantWake) && mine && Number(mine.lead) !== lead)) await slSetNotify(id2, { sleep: want, feed: wantFeed, wake: wantWake, warn: wantWarn, log: wantLog }, lead);
    renderSleep();
  };
  const del = m.querySelector('#slKDel');
  if (del) del.onclick = () => {
    if (!confirm(slT('kid.confirmDelete', { name: kid.name }))) return;
    slDo(SL_KIDS, 'delete', kid.id);
    slActive = ''; slStore('active', '');
    slCloseModal('slKidModal');
    renderSleep();
  };
  setTimeout(() => { const i = m.querySelector('#slKName'); if (i && !kid && !(memSel && memSel.value)) i.focus(); }, 50);
}

// "Add child": the children of the family under SL_MAX_YEARS, one tap (plus girl / boy) takes one over
function slOpenPicker() {
  const now = new Date();
  const c = slCandidates(now);
  const ageText = (x) => x.age == null ? slT('pick.noBirth') : x.age < 0.25 ? slT('age.weeks', { n: Math.floor(x.age * 52.18) }) : x.age < 2 ? slT('age.months', { n: Math.floor(x.age * 12) }) : slT('age.years', { n: Math.floor(x.age) });
  const row = (x) => '<div class="sl-pick" data-mid="' + slEsc(x.m.id) + '"><div class="sl-pick-top"><span class="sl-kid-dot" style="--sl-kid:' + slEsc(/^#[0-9a-f]{6}$/i.test(x.m.color || '') ? x.m.color : 'var(--c-pine)') + '">'
    + slAvatarHtml({ member: x.m.id, name: slMemberName(x.m) }) + '</span><span class="sl-grow"><b>' + slEsc(slMemberName(x.m) || '?') + '</b><small>' + slEsc(ageText(x)) + '</small></span></div>'
    + '<div class="sl-pick-act"><div class="sl-seg-sw" role="group">' + [['f', 'kid.sexF'], ['m', 'kid.sexM']].map(s => '<button type="button" data-sex="' + s[0] + '">' + slEsc(slT(s[1])) + '</button>').join('') + '</div>'
    + '<button type="button" class="sl-btn primary" data-take>' + slEsc(slT('pick.take')) + '</button></div></div>';
  let html = '<h3>' + slEsc(slT('kid.new')) + '</h3>';
  if (c.young.length) html += '<p class="sl-hint" style="margin-bottom:10px">' + slEsc(slT('pick.intro', { n: SL_MAX_YEARS })) + '</p>' + c.young.map(row).join('');
  if (c.noBirth.length) html += '<div class="sl-card-h" style="margin-top:14px">' + slEsc(slT('pick.noBirthTitle')) + '</div>' + c.noBirth.map(row).join('');
  if (!c.young.length && !c.noBirth.length) html += '<p class="sl-hint">' + slEsc(slT('pick.none', { n: SL_MAX_YEARS })) + '</p>';
  html += '<div class="sl-foot"><button type="button" class="sl-btn" data-manual>' + slEsc(slT('pick.manual')) + '</button><span class="sl-fill"></span><button type="button" class="sl-btn" data-sl-close>' + slEsc(slT('btn.cancel')) + '</button></div>';
  const m = slModal('slPickModal', html);
  m.querySelector('[data-manual]').onclick = () => { slCloseModal('slPickModal'); slOpenKid(''); };
  m.querySelectorAll('.sl-pick').forEach(box => {
    let sex = '';
    box.querySelectorAll('[data-sex]').forEach(b => { b.onclick = () => { sex = b.dataset.sex; box.querySelectorAll('[data-sex]').forEach(x => x.classList.toggle('on', x === b)); }; });
    box.querySelector('[data-take]').onclick = () => {
      const mem = slMembers().find(x => x.id === box.dataset.mid);
      if (!mem) return;
      const id = slId();
      slDo(SL_KIDS, 'create', id, { family: slFam(), member: mem.id, name: slMemberName(mem).slice(0, 80) || '?', birth: slMemberBirth(mem), due: '', sex: sex, color: '', wake_target: '', bed_target: '',
        notify: [], next_at: '', next_label: '', next_kind: '', feed_next_at: '', feed_next_label: '' });
      slActive = id; slStore('active', id);
      slCloseModal('slPickModal');
      renderSleep();
      // without a birthday the model needs one: open the child right away
      if (!slMemberBirth(mem)) slOpenKid(id);
    };
  });
}
// Switch the own reminder on or off. The list is read fresh from the server first, so two people can switch at the same time.
async function slSetNotify(kidId, what, lead) {
  const on = !!(what.sleep || what.feed || what.wake || what.warn || what.log);
  const me = slMe().id;
  if (!me) return;
  let list = (slKids.find(k => k.id === kidId) || {}).notify || [];
  if (slOnline() && typeof pb !== 'undefined' && !slQueueRead().some(x => x.id === kidId && x.op === 'create')) {
    try { const rec = await pb.collection(SL_KIDS).getOne(kidId, { requestKey: null }); if (Array.isArray(rec.notify)) list = rec.notify; } catch (e) { /* use the local list */ }
  }
  list = list.filter(n => n && n.u !== me);
  if (on) list.push({ u: me, l: slLang(), lead: lead, sleep: !!what.sleep, feed: !!what.feed, wake: !!what.wake, warn: !!what.warn, log: !!what.log });
  slDo(SL_KIDS, 'update', kidId, { notify: list, next_at: '', next_label: '', feed_next_at: '', feed_next_label: '', wake_at: '', wake_label: '' });   // set again at the next render
  if (on && typeof Notification !== 'undefined' && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) { /* ignore */ } }
}

/* ---------- Events ---------- */
function slOnClick(ev) {
  const el = ev.target.closest('[data-sl]');
  if (!el) return;
  const act = el.dataset.sl;
  if (act === 'kid') { slActive = el.dataset.id; slStore('active', slActive); renderSleep(); }
  else if (act === 'new-kid') slOpenPicker();
  else if (act === 'manual-kid') { slCloseModal('slPickModal'); slOpenKid(''); }
  else if (act === 'edit-kid') { const k = slKid(); if (k) slOpenKid(k.id); }
  else if (act === 'tab') { slTab = el.dataset.tab; renderSleep(); }
  else if (act === 'start') slStart();
  else if (act === 'stop') slStop();
  else if (act === 'add') slOpenLog('');
  else if (act === 'sl-time') slOpenWheel(el.dataset.field === 'end' ? 'end' : 'start');
  else if (act === 'mod') { const k = slKid(); if (k) { slSetModule(k, el.dataset.key, el.checked); renderSleep(); } }
  else if (act === 'edit-log') slOpenLog(el.dataset.id);
  else if (act === 'stats-days') { slStatsDays = Number(el.dataset.n) || 7; renderSleep(); }
  else if (act === 'sleep-tab') { slSleepTab = el.dataset.v; renderSleep(); }
  else if (SL_HANDLERS[act]) SL_HANDLERS[act](el, ev);
  else if (act === 'run-kind') {
    const k = slKid(), run = k && slLogsOf(k.id).filter(l => !l.end).pop();
    if (run && run.kind !== el.dataset.kind) { slDo(SL_LOGS, 'update', run.id, { kind: el.dataset.kind }); renderSleep(); }
  }
}

/* ---------- Page life: timers only while the page is visible ---------- */
function slVisible() { const s = slSection(); return !!(s && !s.classList.contains('hidden') && !document.hidden); }
function slStartTimers() {
  slStopTimers();
  // the clocks on the page move every 30 seconds (not while a popup is open or in the lists)
  slTickTimer = setInterval(() => { if (slVisible() && (slTab === 'home' || slTab === 'feed' || slTab === 'tummy' || (slTab === 'sleep' && slSleepTab === 'today')) && !document.querySelector('.sl-modal:not(.hidden)')) renderSleep(); }, 30000);
  slPullTimer = setInterval(async () => { if (!slVisible()) return; await slLoad(); renderSleep(); }, 120000);
}
function slStopTimers() { clearInterval(slTickTimer); clearInterval(slPullTimer); slTickTimer = slPullTimer = 0; }
async function slEnter() {
  await slTextsReady;
  slEnsureShell();
  if (!slKids.length) slStatus = 'loading';
  renderSleep();
  await slLoad();
  if (slStatus === 'loading') slStatus = '';
  if (!slKids.some(k => k.id === slActive)) slActive = slKids.length ? slKids[0].id : '';
  if (currentView === SL_VIEW) renderSleep();
  slStartTimers();
}

/* =========================================================================================================
   Add-on interface (pinn. 1.171.0 or newer, js/extensions.js)
   pinn. creates the page container (#sleepSection, from the manifest addon.json), the menu entry and the entries in the menu
   lists (guests may use the page unless the admin hides it, child lock blocks it), shows and hides the page in setView and asks
   this add-on through the interface below. This file changes no file of pinn. and wraps no function of it any more.
   ========================================================================================================= */
// Opened from a reminder push: /?pinnsleep=<child id>&pinntab=<tab>
function slOpenLink(params) {
  const want = params && params.get ? params.get('pinnsleep') || '' : '';
  if (!want) return false;
  const tab = params.get('pinntab') || '';
  slActive = want; slStore('active', want);
  if (SL_TABS.includes(tab)) slTab = tab;
  else if (tab === 'more') slTab = 'tummy';   // older links with the tab "more"
  try { setView(SL_VIEW); } catch (e) { /* ignore */ }
  return true;
}
// Search: the children of the add-on (the names of pinn. members are found by pinn. itself)
function slSearch() {
  return slKids.filter(k => k && k.name).map(k => ({
    icon: '👶', title: k.name, sub: slT('search.kid'), hay: 'baby schlaf sleep',
    run: () => { slActive = k.id; slStore('active', k.id); setView(SL_VIEW); },
  }));
}
// Keep the add-on files in the offline cache of the app, so the page also opens without a connection
function slWarmCache() {
  try {
    if (!window.caches || !caches.keys) return;
    const urls = ['css/sleep.css', 'js/sleep.js', 'js/sleep-who.js', 'js/sleep-baby.js', 'js/sleep-med.js', 'js/sleep-more.js', 'js/sleep-night.js', 'js/sleep-quick.js', 'i18n/sleep.en.js'].map(u => u + '?v=' + SL_VERSION);
    if (slLang() !== 'en' && SL_TEXT_LANGS.includes(slLang())) urls.push('i18n/sleep.' + slLang() + '.js?v=' + SL_VERSION);
    caches.keys().then(names => names.filter(n => /pinn/i.test(n)).forEach(n => caches.open(n).then(c => c.addAll(urls)).catch(() => { /* ignore */ }))).catch(() => { /* ignore */ });
  } catch (e) { /* ignore */ }
}
function slRegister() {
  if (!window.pinnAddon || typeof pinnAddon.register !== 'function') { console.warn('[Baby] pinn. 1.171.0 or newer is needed for this add-on.'); return; }
  pinnAddon.register({
    id: SL_ADDON,
    view: { label: () => slT('nav'), show: () => { slEnter(); }, hide: () => { slStopTimers(); } },
    link: slOpenLink,
    search: slSearch,
    shortcuts: [{ id: 'open', label: () => slT('shortcut.open'), c: ['#A9B8F0', '#5B6CC4'],
      g: '<path d="M12 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/><path d="M6 20c.4-3.6 2.9-6 6-6s5.6 2.4 6 6"/><path d="M10.6 7.6h.01M13.4 7.6h.01"/>',
      run: () => { try { setView(SL_VIEW); } catch (e) { /* ignore */ } } }]
      // one shortcut per area with a small quick window (js/sleep-quick.js, add-on 1.0.2)
      .concat(typeof window.SL_QUICK_SHORTCUTS === 'function' ? window.SL_QUICK_SHORTCUTS() : []),
    // 1.2.0: the night view of the nursery takes over the kids' page of the member that is linked to a baby (js/sleep-night.js, services "kidpage.*" of the core)
    provides: window.SL_NIGHT && window.SL_NIGHT.provides ? window.SL_NIGHT.provides : {},
    ready: window.SL_NIGHT && window.SL_NIGHT.ready ? window.SL_NIGHT.ready : undefined,
    help: { icon: '👶', title: () => slT('help.title'), quick: () => slT('help.quick'), detail: () => slT('help.detail') },
    exportLabels: { sleep_children: () => slT('export.kids'), sleep_logs: () => slT('export.logs'), baby_entries: () => slT('export.entries') },
  });
}
function slInit() {
  // registered once the texts are there, so the menu entry, the help and the shortcut have their names right away
  slTextsReady.then(slRegister);
  window.addEventListener('online', () => { slFlush().then(() => { if (slVisible()) slEnter(); }); });
  window.addEventListener('offline', slSyncLine);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && slVisible()) slEnter(); });
  setTimeout(() => { slWarmCache(); slFlush(); }, 0);
}
slInit();
(window.PINN_PARTS = window.PINN_PARTS || []).push('sleep');
