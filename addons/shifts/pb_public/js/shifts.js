/* pinn. add-on "shifts" – shift planner (pb_public/js/shifts.js; until add-on 2.0.0 "dienstplan" with js/dienste.js). Started by the
   pinn. user Blacky25 as a private add-on (1.x), public since 2.0.0 of "dienstplan" (pinn. 1.188.0). Prefix dp… (functions, variables),
   CSS classes dp-* in css/shifts.css, texts dp.* in i18n/shifts.<language>.js.

   - Page "Shift plan" (view "shifts", until 2.0.0 "dienste"; menu entry of its own) is a CALENDAR PAGE of pinn. (manifest client.view.calendar, pinn.
     1.188.0): the real calendar with all its views (day, week, month, year; calendar, list, timeline, split view) shows only the
     shifts; the bar above it (#calHostBar) holds the people, the shift buttons, "+ Shift", rotation and the hours of the month.
     With a shift button chosen, a tap on a day puts the shift there (again removes it); without, a tap opens the day in a popup.
   - The calendar of pinn. gets a layer button (provides 'calendar.layers'): it shows the shifts of the own plan and of the plans
     shared with the profile, at the right person (assignment line in the notes, so the timeline and the split view sort them).
   - The server writes the own shifts into one chosen calendar (iCloud, Google, CalDAV or an own one of pinn.) for the phone;
     pinn. hides those written events (UID "pinn-dienst-…", provides 'calendar.hide') and shows its own instead - never twice.
   - Settings: Calendar & everyday → Calendar → "Shift plan": target calendar, sharing (everyone / chosen profiles), display in
     the calendar (icon / short name / both), the view the page opens with (day / week / month / year, default month; 2.2.0).
   Shifts without times are all-day entries; an end before the start runs until the next day. */
(function shiftsAddon() {
if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;

const DP_ICONS = ['🌅', '☀️', '🌙', '☕', '🛌', '🏖️', '🤒', '📟', '💼', '🏠', '🎓', '👥', '🚑', '🏥', '🔧', '🍳', '🚗', '⭐'];
const DP_COLORS = ['#2F6F8F', '#D9822B', '#5B4B8A', '#2E9E5B', '#7A8A99', '#C0567A', '#B85C5C', '#B9842E', '#2A9D8F', '#546E7A'];
const DP_FREE_COLOR = '#2E9E5B';
// the shifts offered with one tap when a plan has none yet: [text key name, text key short name, icon, kind, from, to, colour]
const DP_STANDARD = [
  ['dp.std.early', 'dp.std.earlyShort', '🌅', 'shift', '06:00', '14:00', '#D9822B'],
  ['dp.std.late', 'dp.std.lateShort', '☀️', 'shift', '14:00', '22:00', '#2F6F8F'],
  ['dp.std.night', 'dp.std.nightShort', '🌙', 'shift', '22:00', '06:00', '#5B4B8A'],
  ['dp.std.off', 'dp.std.offShort', '🛌', 'off', '', '', '#7A8A99'],
  ['dp.std.holiday', 'dp.std.holidayShort', '🏖️', 'off', '', '', '#2E9E5B'],
  ['dp.std.sick', 'dp.std.sickShort', '🤒', 'off', '', '', '#B85C5C'],
  ['dp.std.standby', 'dp.std.standbyShort', '📟', 'extra', '', '', '#B9842E'],
];
// Codes of refused requests (pb_hooks/pinn-shifts.js fail()) → text keys; the German texts of a server with version 2.x of
// "dienstplan" are still understood
const DP_ERRS = {
  name: 'dp.err.name', time: 'dp.err.time', both_times: 'dp.err.both', date: 'dp.err.date', range: 'dp.err.date', gone: 'dp.err.gone',
  too_many: 'dp.err.tooMany', too_many_templates: 'dp.err.tooMany', calendar: 'dp.err.calendar', rhythm: 'dp.err.rhythm',
  rotation_end: 'dp.err.rotEnd', rotation_max: 'dp.err.rotMax', rotation_empty: 'dp.err.rotEmpty', off: 'dp.err.off',
  'Bitte einen Namen angeben.': 'dp.err.name',
  'Uhrzeit bitte als HH:MM angeben.': 'dp.err.time',
  'Bitte Beginn und Ende angeben – oder beides leer lassen (ganztägig).': 'dp.err.both',
  'Ungültiges Datum.': 'dp.err.date',
  'Ungültiger Zeitraum.': 'dp.err.date',
  'Diesen Dienst gibt es nicht mehr.': 'dp.err.gone',
  'Diesen Eintrag gibt es nicht mehr.': 'dp.err.gone',
  'Zu viele Einträge – bitte alte löschen.': 'dp.err.tooMany',
  'In diesen Kalender kann nicht geschrieben werden.': 'dp.err.calendar',
  'Der Rhythmus muss zwischen 1 und 365 Tagen lang sein.': 'dp.err.rhythm',
  'Das Ende muss nach dem Rhythmus liegen.': 'dp.err.rotEnd',
  'Höchstens 365 Tage auf einmal.': 'dp.err.rotMax',
  'Im Rhythmus ist noch nichts eingetragen.': 'dp.err.rotEmpty',
  'Der Dienstplan ist ausgeschaltet.': 'dp.err.off',
};

let dpData = null;          // last answer of the server { from, to, today, me, people, profiles }
let dpRun = 0;
let dpLoading = '';         // range being loaded
let dpHost = false;         // the page "Shift plan" is open
let dpWho = 'me';          // shown on the page: 'me', 'all' or a profile ID
let dpStamp = '';         // chosen shift type ('' = look at days)
let dpEvents = [];          // entries for the calendar (built from dpData)
let dpEventsKey = '';
let dpSavedFilter = null;   // person filter of the calendar before the page was opened
let dpChain = Promise.resolve();
let dpSyncTimer = null;
let dpCalList = [];         // own calendars that can be written into (settings card)
let dpOpenBar = null;       // bar of the page unfolded (null = not decided yet: phone folded, PC unfolded; then remembered)
const DP_LS_BAR = 'pinn.shifts.bar';
const DP_LS_VIEW = 'pinn.shifts.view';   // start view of the page on this device (copy of the setting, since 2.2.0 of "dienstplan")
// the keys of version 2.x of "dienstplan" on this device are taken over once
try {
  [['pinn.dienstplan.leiste', DP_LS_BAR], ['pinn.dienstplan.ansicht', DP_LS_VIEW]].forEach(([was, now]) => {
    const v = localStorage.getItem(was);
    if (v !== null && localStorage.getItem(now) === null) localStorage.setItem(now, v);
    if (v !== null) localStorage.removeItem(was);
  });
} catch (e) { /* private mode */ }
const DP_VIEWS = [['day', 'cal.day'], ['week', 'cal.week'], ['month', 'cal.month'], ['year', 'cal.year']];

function dpEl(id) { return document.getElementById(id); }
function dpIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dpAdd(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return dpIso(d); }
function dpColor(hex) { return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#2F4B41'; }
function dpRgba(hex, a) { try { return hexToRgba(dpColor(hex), a); } catch (e) { return dpColor(hex); } }
// the shift as a tile: transparent area, border in its colour (like the appointments of the calendar)
function dpTileStyle(hex, strong) { return 'background:' + dpRgba(hex, strong ? 0.32 : 0.16) + ';border-color:' + dpRgba(hex, strong ? 0.95 : 0.6); }
function dpTimeText(e) { return e.from ? e.from + '–' + e.to : tk('cal.allDay'); }
function dpMinutes(e) {
  if (e.kind !== 'shift' || !e.from) return 0;
  const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  let d = m(e.to) - m(e.from);
  if (d <= 0) d += 24 * 60;
  return Math.max(0, d - (e.pause || 0));
}
function dpErr(err) {
  const msg = String((err && err.message) || err || '');
  const key = (err && err.code && DP_ERRS[err.code]) || DP_ERRS[msg];
  return key ? tk(key) : (msg || tk('common.actionFailed'));
}
// POST to the server; a refused request throws an Error that keeps the code of the server (DP_ERRS)
async function dpPost(url, payload) {
  const res = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw Object.assign(new Error(body.error || body.message || tk('common.actionFailed')), { code: body.code || '' });
  return body;
}
function dpToast(text, bad) { try { finShowToast(text, !!bad); } catch (e) { /* no toast */ } }
function dpMe() { try { const u = pb.authStore.record || pb.authStore.model; return u || null; } catch (e) { return null; } }
function dpIsGuest() { try { return typeof isCurrentUserGuest === 'function' && isCurrentUserGuest(); } catch (e) { return false; } }
// display in the calendar (since 2.1.0): icon on/off, short name or written out; shifts past midnight on the first or on both days
function dpSymbolOn() { return !(dpData && dpData.me && dpData.me.symbol === false); }
function dpTextKind() { return dpData && dpData.me && dpData.me.textKind === 'name' ? 'name' : 'short'; }
function dpNight() { return dpData && dpData.me && dpData.me.night === 'both' ? 'both' : 'start'; }
// start view of the page (since 2.2.0): the setting of the profile, before the data is there the copy on the device; default month
function dpStartView() {
  const ok = (v) => DP_VIEWS.some(x => x[0] === v);
  const own = dpData && dpData.me && dpData.me.view;
  if (ok(own)) return own;
  let v = '';
  try { v = localStorage.getItem(DP_LS_VIEW) || ''; } catch (e) { v = ''; }
  return ok(v) ? v : 'month';
}
function dpBarOpen() {
  if (dpOpenBar === null) {
    let v = null;
    try { v = localStorage.getItem(DP_LS_BAR); } catch (e) { v = null; }
    dpOpenBar = v === '1' ? true : v === '0' ? false : !(typeof isMobile === 'function' && isMobile());
  }
  return dpOpenBar;
}
function dpSetBarOpen(on) {
  dpOpenBar = !!on;
  try { localStorage.setItem(DP_LS_BAR, on ? '1' : '0'); } catch (e) { /* private mode */ }
}
function dpLayerOn() { return !!(dpData && dpData.me && dpData.me.layer); }
function dpShown() {
  if (!dpData) return [];
  const p = dpData.people || [];
  if (!dpHost) return p;
  if (dpWho === 'all') return p;
  if (dpWho === 'me') return p.filter(x => x.mine);
  return p.filter(x => x.id === dpWho);
}
function dpMember(p) { return p && p.member ? (typeof memberById === 'function' ? memberById(p.member) : null) : null; }
function dpPersonName(p) { const m = dpMember(p); return m ? memberLabel(m) : (p.mine ? tk('member.me') : p.name); }
function dpLabel(e) {
  const text = dpTextKind() === 'name' ? e.name : (e.short || e.name);
  return (dpSymbolOn() && e.icon ? e.icon + ' ' : '') + text;
}

/* ---------- range on display: the calendar shows day, week, month or year ---------- */
function dpShownRange() {
  const t = new Date(); t.setHours(12, 0, 0, 0);
  let from, to;
  try {
    if (calendarMode === 'day') { const d = new Date(t); d.setDate(d.getDate() + dayOffset); from = to = dpIso(d); }
    else if (calendarMode === 'month') { const d = new Date(t.getFullYear(), t.getMonth() + monthOffset, 1, 12); from = dpIso(d); to = dpIso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); }
    else if (calendarMode === 'year') { const y = t.getFullYear() + yearOffset; from = y + '-01-01'; to = y + '-12-31'; }
    else { const { monday, sunday } = currentWeekRange(); from = dpIso(monday); to = dpIso(sunday); }
  } catch (e) { from = to = dpIso(t); }
  return { from, to };
}
function dpEnsureRange() {
  if (!dpWanted()) return;
  const r = dpShownRange();
  if (dpData && dpData.from <= dpAdd(r.from, -1) && dpData.to >= r.to) return;
  dpLoad(dpAdd(r.from, -120), dpAdd(r.to, 120));
}
// the data is needed: page open, layer on, or the settings of the own plan are not known yet
function dpWanted() { return !dpIsGuest(); }

async function dpLoad(from, to) {
  if (dpIsGuest()) return;
  if (!from) { const r = dpShownRange(); from = dpAdd(r.from, -120); to = dpAdd(r.to, 120); }
  const key = from + '|' + to;
  if (dpLoading === key) return;
  dpLoading = key;
  const run = ++dpRun;
  try {
    const res = await apiFetch('/api/pinn/shifts?from=' + from + '&to=' + to, { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(body.error || body.message || ('HTTP ' + res.status)), { code: body.code || '' });
    if (run !== dpRun) return;
    if (body.aus) { dpData = null; return; }
    dpData = body;
    dpEventsKey = '';
    dpRefreshCalendar();
    if (body.me && body.me.pending) dpSyncSoon();
  } catch (err) {
    if (run === dpRun && dpHost) { const h = dpEl('dpHint'); if (h) h.textContent = tk('dp.loadFailed') + ' ' + dpErr(err); }
  } finally {
    if (dpLoading === key) dpLoading = '';
  }
}
function dpRefreshCalendar() {
  dpKzRedraw();
  try { rebuildEvents(); } catch (e) { /* app not ready */ }
  try { if (currentView === 'calendar' || currentView === 'overview' || dpHost) renderCalendar(); } catch (e) { /* not drawn yet */ }
  if (dpHost) dpRenderBar();
}

/* ---------- entries for the calendar ---------- */
function dpBuildEvents() {
  const key = [dpRun, dpHost ? 1 : 0, dpWho, dpSymbolOn() ? 1 : 0, dpTextKind(), dpNight(), dpLayerOn() ? 1 : 0, (typeof members !== 'undefined' ? members : []).map(m => m.id + m.name + m.role + m.displayMode).join(','), PINN_I18N.language.code].join('|');
  if (key === dpEventsKey) return dpEvents;
  dpEventsKey = key;
  const out = [];
  if (!dpData || (!dpHost && !dpLayerOn())) { dpEvents = out; return out; }
  const shown = dpShown();
  shown.forEach(p => {
    const m = dpMember(p);
    const line = m ? buildAssignLine([memberLabelRaw(m)]) : '';
    const badge = tk('dp.title') + (p.mine ? '' : ' · ' + dpPersonName(p));
    p.entries.forEach(e => {
      const desc = (e.note ? e.note + '\n\n' : '') + line;
      const base = {
        title: dpLabel(e), memberId: null, location: '', description: desc, fullDayFiller: false, pinnHref: '', pinnCalName: '',
        isRecurring: false, pinnHoliday: 'addon', pinnColor: dpColor(e.color), pinnBadge: badge + ' · ' + e.name, pinnDp: { person: p.id, entry: e.id, mine: !!p.mine },
      };
      if (!e.from) { out.push(Object.assign({ id: 'dp-' + e.id, date: e.date, time: '', endTime: null }, base)); return; }
      if (e.to > e.from) { out.push(Object.assign({ id: 'dp-' + e.id, date: e.date, time: e.from, endTime: e.to }, base)); return; }
      // through the night: until midnight; the rest on the next day only with the setting "on both days" (since 2.1.0;
      // default: only on the day it begins). The real times stand in the badge of the details.
      base.pinnBadge += ' · ' + dpTimeText(e);
      out.push(Object.assign({ id: 'dp-' + e.id, date: e.date, time: e.from, endTime: '23:59' }, base));
      if (dpNight() === 'both' && e.to !== '00:00') out.push(Object.assign({ id: 'dp-' + e.id + '-n', date: dpAdd(e.date, 1), time: '00:00', endTime: e.to }, base));
    });
  });
  // "free together": days on which everybody shown with a plan in that month has no shift (page, "Everyone")
  if (dpHost && dpWho === 'all') {
    const planned = shown.filter(p => p.entries.length);
    if (planned.length > 1) {
      const months = new Set();
      planned.forEach(p => p.entries.forEach(e => months.add(e.date.slice(0, 7))));
      months.forEach(mo => {
        const inMonth = planned.filter(p => p.entries.some(e => e.date.slice(0, 7) === mo));
        if (inMonth.length < 2) return;
        const [y, mm] = mo.split('-').map(Number);
        const n = new Date(y, mm, 0).getDate();
        for (let d = 1; d <= n; d++) {
          const iso = mo + '-' + String(d).padStart(2, '0');
          if (iso < dpData.from || iso > dpData.to) continue;
          if (inMonth.every(p => p.entries.every(e => e.date !== iso || e.kind === 'off'))) {
            out.push({ id: 'dp-free-' + iso, date: iso, time: '', endTime: null, title: '🤝 ' + tk('dp.freeAll'), memberId: null, location: '', description: '', fullDayFiller: false, pinnHref: '', pinnCalName: '', isRecurring: false, pinnHoliday: 'addon', pinnColor: DP_FREE_COLOR, pinnBadge: tk('dp.title'), pinnDp: { free: true } });
          }
        }
      });
    }
  }
  dpEvents = out;
  return out;
}
// events of the calendar that the add-on shows itself: the shifts written by the server (UID pinn-dienst-…); on the page
// everything that is not a shift
function dpHide(ev) {
  if (!ev) return false;
  const id = String(ev.id || '');
  if (id.indexOf('ics-pinn-dienst-') === 0 || id.indexOf('pinn-dienst-') >= 0) return true;
  return dpHost && !ev.pinnDp;
}

/* ---------- sending ---------- */
function dpSyncSoon() {
  clearTimeout(dpSyncTimer);
  dpSyncTimer = setTimeout(async () => {
    try {
      const r = await dpPost('/api/pinn/shifts/sync', {});
      if (dpData && dpData.me) { dpData.me.pending = r.pending; dpData.me.error = r.error; if (dpHost) dpRenderBar(); dpRenderCard(); }
    } catch (e) { /* the schedule of the server tries again */ }
  }, 1500);
}
function dpSend(action, body) {
  dpChain = dpChain.then(async () => {
    let out = null;
    try { out = await dpPost('/api/pinn/shifts/' + action, body); } catch (err) { dpToast(dpErr(err), true); }
    dpEventsKey = '';
    await dpLoad(dpData ? dpData.from : '', dpData ? dpData.to : '');
    dpSyncSoon();
    return out;
  });
  return dpChain;
}

/* ---------- the bar of the page ---------- */
function dpChip(active, attrs, text, extra) {
  return `<button type="button" ${attrs} aria-pressed="${active ? 'true' : 'false'}" class="dp-chip${active ? ' is-on' : ''}${extra ? ' ' + extra : ''}">${text}</button>`;
}
function dpShiftBtn(v, active) {
  return `<button type="button" data-dpstamp="${escapeHtml(v.id)}" aria-pressed="${active ? 'true' : 'false'}" title="${escapeHtml(v.name + ' · ' + dpTimeText(v))}" class="dp-shift${active ? ' is-on' : ''}" style="${dpTileStyle(v.color, active)}">${v.icon ? `<span class="dp-shift-ico">${escapeHtml(v.icon)}</span>` : ''}<span>${escapeHtml(v.name)}</span></button>`;
}
// small coloured button of the folded bar: only the icon (or the short name), the name as tooltip
function dpMiniBtn(v, active) {
  const face = v.icon ? escapeHtml(v.icon) : `<span class="dp-mini-t">${escapeHtml(v.short || v.name.slice(0, 2))}</span>`;
  return `<button type="button" data-dpstamp="${escapeHtml(v.id)}" aria-pressed="${active ? 'true' : 'false'}" title="${escapeHtml(v.name + ' · ' + dpTimeText(v))}" aria-label="${escapeHtml(v.name)}" class="dp-mini-shift${active ? ' is-on' : ''}" style="${dpTileStyle(v.color, active)}">${face}</button>`;
}
function dpRoundBtn(attrs, icon, label) {
  return `<button type="button" ${attrs} class="dp-round" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${icon}</button>`;
}
function dpRenderBar() {
  const bar = dpEl('calHostBar');
  if (!bar || !dpHost) return;
  if (!bar.querySelector('#dpBar')) {
    bar.innerHTML = `<div id="dpBar" class="dp-bar" data-addon="shifts">
      <div class="dp-top"><div id="dpStrip" class="dp-strip"></div><button type="button" id="dpToggle" class="dp-tgl" data-dptoggle></button></div>
      <div id="dpMore" class="dp-more">
        <div id="dpPeople" class="dp-row"></div>
        <div id="dpTools" class="dp-row"></div>
        <p id="dpHint" class="dp-hint"></p>
        <div class="dp-foot"><span id="dpSum" class="dp-sum"></span></div>
      </div>
    </div>`;
  }
  const open = dpBarOpen();
  dpEl('dpBar').classList.toggle('is-open', open);
  const tg = dpEl('dpToggle');
  tg.textContent = open ? '▴' : '▾';
  tg.setAttribute('aria-expanded', open ? 'true' : 'false');
  tg.setAttribute('aria-label', tk(open ? 'dp.bar.fold' : 'dp.bar.unfold'));
  tg.title = tk(open ? 'dp.bar.fold' : 'dp.bar.unfold');
  if (!dpData) { dpEl('dpStrip').innerHTML = `<span class="dp-hint">${escapeHtml(tk('addon.loading'))}</span>`; dpEl('dpHint').textContent = tk('addon.loading'); return; }
  const d = dpData;
  const others = d.people.filter(p => !p.mine);
  if (dpWho !== 'me' && dpWho !== 'all' && !others.some(p => p.id === dpWho)) dpWho = 'me';
  const own = dpWho === 'me';
  const types = d.me.templates || [];
  if (!types.some(v => v.id === dpStamp && !v.hidden)) dpStamp = '';
  const gear = dpRoundBtn('data-dpsettings', '⚙️', tk('dp.bar.settings'));
  // folded: the shifts as coloured icon buttons in one row (scrolls sideways), then +, arrange, rotation and the settings
  const strip = dpEl('dpStrip');
  if (open) {
    strip.innerHTML = `<span class="dp-strip-title">🕒 ${escapeHtml(own ? tk('dp.myPlan') : dpWho === 'all' ? tk('tasks.everyone') : dpPersonName(others.find(p => p.id === dpWho) || {}))}</span>`;
  } else if (!own) {
    strip.innerHTML = `<span class="dp-strip-title">👁 ${escapeHtml(dpWho === 'all' ? tk('tasks.everyone') : dpPersonName(others.find(p => p.id === dpWho) || {}))}</span>${gear}`;
  } else if (!types.length) {
    strip.innerHTML = dpChip(false, 'data-dpstandard', '✨ ' + escapeHtml(tk('dp.standard'))) + dpRoundBtn('data-dpnew', '＋', tk('dp.newShift')) + gear;
  } else {
    strip.innerHTML = types.filter(v => !v.hidden).map(v => dpMiniBtn(v, dpStamp === v.id)).join('')
      + (dpStamp ? dpRoundBtn('data-dpedit', '✎', tk('dp.edit')) : '')
      + dpRoundBtn('data-dpnew', '＋', tk('dp.newShift'))
      + dpRoundBtn('data-dpsort', '⇄', tk('dp.arrange'))
      + dpRoundBtn('data-dprot', '🔁', tk('dp.rotation'))
      + gear;
  }
  dpEl('dpMore').classList.toggle('hidden', !open);
  dpEl('dpPeople').innerHTML = others.length
    ? dpChip(own, 'data-dpwho="me"', escapeHtml(tk('dp.myPlan'))) + others.map(p => dpChip(dpWho === p.id, `data-dpwho="${escapeHtml(p.id)}"`, escapeHtml(dpPersonName(p)))).join('') + dpChip(dpWho === 'all', 'data-dpwho="all"', escapeHtml(tk('tasks.everyone')))
    : '';
  dpEl('dpPeople').classList.toggle('hidden', !others.length);
  const tools = dpEl('dpTools');
  tools.innerHTML = own
    ? dpChip(!dpStamp, 'data-dpstamp=""', '👁 ' + escapeHtml(tk('dp.look')))
      + types.filter(v => !v.hidden).map(v => dpShiftBtn(v, dpStamp === v.id)).join('')
      + (dpStamp ? dpChip(false, 'data-dpedit', '✎ ' + escapeHtml(tk('dp.edit'))) : '')
      + dpChip(false, 'data-dpnew', '+ ' + escapeHtml(tk('dp.newShift')), 'dp-chip-add')
      + (!types.length ? dpChip(false, 'data-dpstandard', '✨ ' + escapeHtml(tk('dp.standard'))) : '')
      + (types.length ? dpChip(false, 'data-dpsort', '⇄ ' + escapeHtml(tk('dp.arrange'))) : '')
      + (types.length ? dpChip(false, 'data-dprot', '🔁 ' + escapeHtml(tk('dp.rotation'))) : '')
      + gear
    : gear;
  dpEl('dpHint').textContent = !own
    ? (dpWho === 'all' ? tk('dp.hint.all') : tk('dp.hint.view'))
    : !types.length ? tk('dp.hint.first')
    : types.every(v => v.hidden) ? tk('dp.hint.allHidden')
    : dpStamp ? tk('dp.hint.stamp') : tk('dp.hint.look');
  // hours of the month on display (the month of the first day shown) – in the year view of the whole year (since 2.1.0)
  const from = dpShownRange().from;
  const mo = calendarMode === 'year' ? from.slice(0, 4) : from.slice(0, 7);
  const shown = dpShown();
  dpEl('dpSum').textContent = shown.map(p => {
    const list = p.entries.filter(e => e.kind === 'shift' && e.date.slice(0, mo.length) === mo);
    const min = list.reduce((s, e) => s + dpMinutes(e), 0);
    const txt = tk('dp.sum', { n: list.length, hours: Math.floor(min / 60) + ':' + String(min % 60).padStart(2, '0') });
    return (shown.length > 1 ? dpPersonName(p) + ': ' : '') + txt;
  }).join(' · ');
}

// person filter of the calendar = the people shown on the page (lanes of the timeline / split view)
function dpApplyFilter() {
  if (!dpHost || typeof activeMemberFilter === 'undefined') return;
  activeMemberFilter.clear();
  dpShown().forEach(p => { if (p.member && memberById(p.member)) activeMemberFilter.add(p.member); });
}

function dpShow(bar) {
  const first = !dpHost;
  dpHost = true;
  if (first) {
    dpSavedFilter = typeof activeMemberFilter !== 'undefined' ? new Set(activeMemberFilter) : null;
    dpEventsKey = '';
  }
  dpRenderBar();
  dpApplyFilter();
  if (first) {
    if (dpData) dpRefreshCalendar();
    dpEnsureRange();
    if (!dpData) dpLoad();
  }
}
function dpHideHost() {
  if (!dpHost) return;
  dpHost = false;
  dpStamp = '';
  if (dpSavedFilter && typeof activeMemberFilter !== 'undefined') {
    activeMemberFilter.clear();
    dpSavedFilter.forEach(id => activeMemberFilter.add(id));
  }
  dpSavedFilter = null;
  dpEventsKey = '';
  try { rebuildEvents(); } catch (e) { /* ignore */ }
}

/* ---------- taps on the calendar of the page ---------- */
function dpDayOf(target) {
  if (target.closest('[data-open-day]')) return '';                   // day headings keep opening the day
  const el = target.closest('[data-cell-day], [data-day], [data-meal-day]');
  if (el) return el.dataset.cellDay || el.dataset.day || el.dataset.mealDay || '';
  if (calendarMode === 'day') { const d = new Date(); d.setDate(d.getDate() + dayOffset); return dpIso(d); }
  return '';
}
document.addEventListener('click', (e) => {
  if (!dpHost) return;
  const body = dpEl('calendarBody');
  if (!body || !body.contains(e.target)) return;
  if (e.target.closest('button[data-open-day], .cln-next, .cal-meals')) return;
  const iso = dpDayOf(e.target);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (dpWho === 'me' && dpStamp && dpData) {
    dpPulse(iso);
    dpSend('day', { date: iso, template: dpStamp });
  } else dpOpenDay(iso);
}, true);
// short feedback where the shift lands (the calendar redraws after the server answered)
function dpPulse(iso) {
  document.querySelectorAll('#calendarBody [data-cell-day="' + iso + '"], #calendarBody [data-day="' + iso + '"]').forEach(el => {
    el.classList.remove('dp-pulse'); void el.offsetWidth; el.classList.add('dp-pulse');
  });
}
// bar
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('#dpBar button');
  if (!b || !dpData) return;
  const a = b.dataset;
  if (a.dptoggle !== undefined) { dpSetBarOpen(!dpBarOpen()); dpRenderBar(); }
  else if (a.dpwho !== undefined) { dpWho = a.dpwho; dpStamp = ''; dpEventsKey = ''; dpApplyFilter(); dpRefreshCalendar(); }
  else if (a.dpstamp !== undefined) { dpStamp = a.dpstamp && a.dpstamp === dpStamp && b.classList.contains('dp-mini-shift') ? '' : a.dpstamp; dpRenderBar(); }
  else if (a.dpnew !== undefined) dpOpenType(null);
  else if (a.dpedit !== undefined) dpOpenType((dpData.me.templates || []).find(v => v.id === dpStamp) || null);
  else if (a.dpstandard !== undefined) dpCreateStandard();
  else if (a.dpsort !== undefined) dpOpenArrange();
  else if (a.dprot !== undefined) dpOpenRotation();
  else if (a.dpsettings !== undefined) dpGoSettings();
});
// the settings card; opened from the page, "back" leads to the page again (pinn. 1.189.0)
function dpGoSettings() {
  try {
    if (window.pinnAddon && typeof pinnAddon.openSettings === 'function' && pinnAddon.openSettings('paSet_shifts_calendar')) return;
    setView('settings');
    openSettingsCard(dpEl('paSet_shifts_calendar'));
  } catch (e) { /* settings not ready */ }
}

function dpCreateStandard() {
  const list = DP_STANDARD.map(s => ({ name: tk(s[0]), short: tk(s[1]), icon: s[2], kind: s[3], from: s[4], to: s[5], color: s[6] }));
  dpSend('standard', { templates: list });
}

/* ---------- popups ---------- */
function dpBtnRow(left, right) {
  return `<div class="dp-pop-foot">${left || ''}<span class="dp-fill"></span>${right}</div>`;
}
function dpBtn(id, text, kind) {
  const cls = kind === 'primary' ? 'px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90'
    : kind === 'danger' ? 'px-3 py-2 rounded-lg text-sm font-medium text-red-600' : 'px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink';
  return `<button type="button" id="${id}" class="${cls}">${text}</button>`;
}

// Shift type: add or change
function dpOpenType(v) {
  const w = v ? Object.assign({}, v) : { id: '', name: '', short: '', icon: '', kind: 'shift', from: '', to: '', pause: 0, color: DP_COLORS[0], note: '' };
  const icons = DP_ICONS.map(ic => `<button type="button" class="dp-ico-btn${w.icon === ic ? ' is-on' : ''}" data-dpico="${ic}">${ic}</button>`).join('')
    + `<button type="button" class="dp-ico-btn${!w.icon ? ' is-on' : ''}" data-dpico="" title="${escapeHtml(tk('dp.form.noIcon'))}">∅</button>`;
  const colors = DP_COLORS.map(c => `<button type="button" class="dp-color${c.toLowerCase() === String(w.color).toLowerCase() ? ' is-on' : ''}" data-dpcolor="${c}" style="background:${c}" aria-label="${c}"></button>`).join('');
  const html = `<h3 class="dp-pop-title">${escapeHtml(tk(v ? 'dp.form.edit' : 'dp.form.new'))}</h3>
    <div class="dp-form">
      ${fzIn('dpfName', tk('dp.form.name'), w.name, { max: 60, ph: tk('dp.std.early') })}
      <div class="fz-grid2">
        ${fzIn('dpfShort', tk('dp.form.short'), w.short, { max: 12, ph: tk('dp.std.earlyShort') })}
        ${fzSel('dpfKind', tk('dp.form.kind'), [['shift', tk('dp.kind.shift')], ['off', tk('dp.kind.free')], ['extra', tk('dp.kind.extra')]], w.kind)}
      </div>
      <div class="fz-field"><span class="fz-lbl">${escapeHtml(tk('dp.form.icon'))}</span><div class="dp-icons">${icons}</div></div>
      <div class="fz-grid3">
        <div class="fz-field"><label class="fz-lbl" for="dpfFrom">${escapeHtml(tk('dp.form.from'))}</label><input id="dpfFrom" type="time" class="fz-in" value="${escapeHtml(w.from)}"></div>
        <div class="fz-field"><label class="fz-lbl" for="dpfTo">${escapeHtml(tk('dp.form.to'))}</label><input id="dpfTo" type="time" class="fz-in" value="${escapeHtml(w.to)}"></div>
        ${fzIn('dpfBreak', tk('dp.form.break'), w.pause || '', { type: 'number', mode: 'numeric' })}
      </div>
      <p class="dp-small">${escapeHtml(tk('dp.form.timesHint'))}</p>
      <div class="fz-field"><span class="fz-lbl">${escapeHtml(tk('dp.form.color'))}</span><div class="dp-colors">${colors}<input id="dpfColor" type="color" value="${escapeHtml(dpColor(w.color))}" class="dp-color-in" aria-label="${escapeHtml(tk('dp.form.color'))}"></div></div>
      <div class="fz-field"><label class="fz-lbl" for="dpfNote">${escapeHtml(tk('dp.form.note'))}</label><textarea id="dpfNote" rows="2" maxlength="1000" class="fz-in">${escapeHtml(w.note || '')}</textarea></div>
      <p id="dpfErr" class="dp-err hidden"></p>
    </div>
    ${dpBtnRow(v ? dpBtn('dpfDel', escapeHtml(tk('dp.form.delete')), 'danger') : '', dpBtn('dpfCancel', escapeHtml(tk('common.cancel'))) + dpBtn('dpfSave', escapeHtml(tk('common.save')), 'primary'))}`;
  fzOpenModal(html, (body) => {
    let icon = w.icon || '';
    body.querySelectorAll('[data-dpico]').forEach(b => b.addEventListener('click', () => {
      icon = b.dataset.dpico;
      body.querySelectorAll('[data-dpico]').forEach(x => x.classList.toggle('is-on', x === b));
    }));
    body.querySelectorAll('[data-dpcolor]').forEach(b => b.addEventListener('click', () => {
      dpEl('dpfColor').value = b.dataset.dpcolor;
      body.querySelectorAll('[data-dpcolor]').forEach(x => x.classList.toggle('is-on', x === b));
    }));
    dpEl('dpfColor').addEventListener('input', () => body.querySelectorAll('[data-dpcolor]').forEach(x => x.classList.remove('is-on')));
    dpEl('dpfCancel').addEventListener('click', () => attemptCloseModal('fzModal', fzCloseModal));
    const del = dpEl('dpfDel');
    if (del) del.addEventListener('click', () => {
      if (!del.dataset.sure) { del.dataset.sure = '1'; del.textContent = tk('dp.form.deleteSure'); return; }
      fzCloseModal();
      if (dpStamp === w.id) dpStamp = '';
      dpSend('template-delete', { id: w.id });
    });
    dpEl('dpfSave').addEventListener('click', async () => {
      const template = { id: w.id, name: fzVal('dpfName'), short: fzVal('dpfShort'), icon, kind: fzVal('dpfKind'), from: fzVal('dpfFrom'), to: fzVal('dpfTo'), pause: fzVal('dpfBreak'), color: fzVal('dpfColor'), note: dpEl('dpfNote').value };
      if (!template.name) { fzShowErr('dpfErr', tk('dp.err.name')); return; }
      if (!template.from !== !template.to) { fzShowErr('dpfErr', tk('dp.err.both')); return; }
      // changed shift: ask which entries change along – past ones, future ones or only new ones (since 2.1.0; before: from today on)
      let follow = '';
      if (w.id) {
        let k = 0, p = 0;
        try { const r = await dpPost('/api/pinn/shifts/affected', { id: w.id }); k = r.count || 0; p = r.past || 0; } catch (e) { k = 0; p = 0; }
        if (k || p) {
          const btns = [];
          if (k && p) btns.push(['all', tk('dp.follow.all'), 'primary']);
          if (k) btns.push(['future', tk('dp.follow.future', { n: k }), p ? '' : 'primary']);
          if (p) btns.push(['past', tk('dp.follow.past', { n: p }), k ? '' : 'primary']);
          btns.push(['no', tk('dp.follow.no')]);
          const choice = await dpAsk(tk('dp.follow.title'), tk('dp.follow.ask', { future: k, past: p }), btns);
          if (!choice) return;
          follow = choice === 'no' ? '' : choice;
        }
      }
      fzCloseModal();
      const r = await dpSend('template', { template, follow });
      if (r && r.id) { dpStamp = r.id; if (dpHost) dpRenderBar(); }
    });
  });
}

// A question in the second popup: resolves with the id of the button or '' (closed)
function dpAsk(title, text, buttons) {
  return new Promise(resolve => {
    let done = false;
    const end = (v) => { if (done) return; done = true; fzCloseModal2(); resolve(v); };
    const html = `<h3 class="dp-pop-title">${escapeHtml(title)}</h3><p class="dp-text">${escapeHtml(text)}</p>
      <div class="dp-ask">${buttons.map(b => dpBtn('dpAsk_' + b[0], escapeHtml(b[1]), b[2] || '')).join('')}${dpBtn('dpAsk__', escapeHtml(tk('common.cancel')))}</div>`;
    fzOpenModal2(html, () => {
      buttons.forEach(b => dpEl('dpAsk_' + b[0]).addEventListener('click', () => end(b[0])));
      dpEl('dpAsk__').addEventListener('click', () => end(''));
      const m = dpEl('fzModal2');
      const watch = new MutationObserver(() => { if (m.classList.contains('hidden')) { watch.disconnect(); end(''); } });
      watch.observe(m, { attributes: true, attributeFilter: ['class'] });
    });
  });
}

// Order and hiding of the shift buttons
function dpOpenArrange() {
  const types = (dpData.me.templates || []).slice();
  let order = types.map(v => v.id);
  const off = new Set(types.filter(v => v.hidden).map(v => v.id));
  const draw = (body) => {
    body.querySelector('#dpArrList').innerHTML = order.map((id, i) => {
      const v = types.find(x => x.id === id);
      return `<div class="dp-arr-row">
        <button type="button" class="dp-mini" data-dpmove="${escapeHtml(id)}" data-step="-1"${i === 0 ? ' disabled' : ''} aria-label="${escapeHtml(tk('dp.arr.up', { name: v.name }))}">↑</button>
        <button type="button" class="dp-mini" data-dpmove="${escapeHtml(id)}" data-step="1"${i === order.length - 1 ? ' disabled' : ''} aria-label="${escapeHtml(tk('dp.arr.down', { name: v.name }))}">↓</button>
        <span class="dp-shift dp-shift-static${off.has(id) ? ' is-off' : ''}" style="${dpTileStyle(v.color)}">${v.icon ? `<span class="dp-shift-ico">${escapeHtml(v.icon)}</span>` : ''}<span>${escapeHtml(v.name)}</span></span>
        <label class="dp-arr-hide"><input type="checkbox" data-dpoff="${escapeHtml(id)}"${off.has(id) ? ' checked' : ''}> ${escapeHtml(tk('dp.arr.hide'))}</label>
      </div>`;
    }).join('');
  };
  const html = `<h3 class="dp-pop-title">${escapeHtml(tk('dp.arrange'))}</h3><p class="dp-small">${escapeHtml(tk('dp.arr.hint'))}</p>
    <div id="dpArrList" class="dp-arr"></div>${dpBtnRow('', dpBtn('dpArrCancel', escapeHtml(tk('common.cancel'))) + dpBtn('dpArrSave', escapeHtml(tk('dp.arr.done')), 'primary'))}`;
  fzOpenModal(html, (body) => {
    draw(body);
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dpmove]');
      if (!b) return;
      const from = order.indexOf(b.dataset.dpmove), to = from + Number(b.dataset.step);
      if (from < 0 || to < 0 || to >= order.length) return;
      order.splice(from, 1); order.splice(to, 0, b.dataset.dpmove);
      draw(body);
    });
    body.addEventListener('change', (e) => {
      const id = e.target.dataset && e.target.dataset.dpoff;
      if (id === undefined) return;
      if (e.target.checked) off.add(id); else off.delete(id);
      draw(body);
    });
    dpEl('dpArrCancel').addEventListener('click', () => fzCloseModal());
    dpEl('dpArrSave').addEventListener('click', () => {
      fzCloseModal();
      dpData.me.templates.forEach(v => { v.hidden = off.has(v.id); });
      dpData.me.templates.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id));
      dpRenderBar();
      dpSend('order', { ids: order, hidden: [...off] });
    });
  });
}

// Rotation: the pattern (from … to) is repeated until the end (at most 365 days)
function dpOpenRotation() {
  const r = dpShownRange();
  let start = r.from;
  const s = new Date(start + 'T12:00:00');
  start = dpIso(new Date(s.getFullYear(), s.getMonth(), s.getDate() - ((s.getDay() + 6) % 7), 12)); // Monday of that week
  const weeks = [1, 2, 3, 4, 5, 6, 8];
  const html = `<h3 class="dp-pop-title">${escapeHtml(tk('dp.rotation'))}</h3>
    <p class="dp-small">${escapeHtml(tk('dp.rot.hint'))}</p>
    <div class="dp-form">
      <div class="fz-grid2">
        <div class="fz-field"><label class="fz-lbl" for="dprFrom">${escapeHtml(tk('dp.rot.from'))}</label><input id="dprFrom" type="date" class="fz-in" value="${start}"></div>
        <div class="fz-field"><label class="fz-lbl" for="dprTo">${escapeHtml(tk('dp.rot.to'))}</label><input id="dprTo" type="date" class="fz-in" value="${dpAdd(start, 34)}"></div>
      </div>
      <div class="dp-row"><span class="dp-small">${escapeHtml(tk('dp.rot.weeks'))}</span>${weeks.map(w => `<button type="button" class="dp-chip${w === 5 ? ' is-on' : ''}" data-dpweeks="${w}">${w}</button>`).join('')}</div>
      <div class="fz-field"><label class="fz-lbl" for="dprEnd">${escapeHtml(tk('dp.rot.until'))}</label><input id="dprEnd" type="date" class="fz-in" value="${dpAdd(start, 34 + 365)}"></div>
      <p id="dprInfo" class="dp-small"></p>
      <p id="dprErr" class="dp-err hidden"></p>
    </div>
    ${dpBtnRow('', dpBtn('dprCancel', escapeHtml(tk('common.cancel'))) + dpBtn('dprGo', escapeHtml(tk('dp.rot.go')), 'primary'))}`;
  fzOpenModal(html, (body) => {
    const info = () => {
      const from = fzVal('dprFrom'), to = fzVal('dprTo'), end = fzVal('dprEnd');
      const ok = from && to && end && to >= from;
      if (ok) dpEl('dprEnd').max = dpAdd(to, 365);
      if (ok) dpEl('dprEnd').min = dpAdd(to, 1);
      const len = ok ? Math.round((new Date(to + 'T12:00:00') - new Date(from + 'T12:00:00')) / 86400000) + 1 : 0;
      dpEl('dprInfo').textContent = ok ? tk('dp.rot.info', { days: len, from: famFmtDate(dpAdd(to, 1)), to: famFmtDate(end) }) : '';
      body.querySelectorAll('[data-dpweeks]').forEach(b => b.classList.toggle('is-on', len === Number(b.dataset.dpweeks) * 7));
    };
    body.querySelectorAll('[data-dpweeks]').forEach(b => b.addEventListener('click', () => {
      const from = fzVal('dprFrom');
      if (!from) return;
      const to = dpAdd(from, Number(b.dataset.dpweeks) * 7 - 1);
      dpEl('dprTo').value = to;
      if (!fzVal('dprEnd') || fzVal('dprEnd') <= to || fzVal('dprEnd') > dpAdd(to, 365)) dpEl('dprEnd').value = dpAdd(to, 365);
      info();
    }));
    ['dprFrom', 'dprTo', 'dprEnd'].forEach(id => dpEl(id).addEventListener('change', info));
    info();
    dpEl('dprCancel').addEventListener('click', () => fzCloseModal());
    dpEl('dprGo').addEventListener('click', async () => {
      const body0 = { from: fzVal('dprFrom'), to: fzVal('dprTo'), until: fzVal('dprEnd') };
      if (!body0.from || !body0.to || !body0.until || body0.to < body0.from) { fzShowErr('dprErr', tk('dp.err.rhythm')); return; }
      if (body0.until <= body0.to) { fzShowErr('dprErr', tk('dp.err.rotEnd')); return; }
      if (body0.until > dpAdd(body0.to, 365)) { fzShowErr('dprErr', tk('dp.err.rotMax')); return; }
      let check;
      try { check = await dpPost('/api/pinn/shifts/rotation', Object.assign({ mode: 'check' }, body0)); } catch (err) { fzShowErr('dprErr', dpErr(err)); return; }
      let mode = 'overwrite';
      if (check.occupied) {
        const choice = await dpAsk(tk('dp.rot.conflict'), tk('dp.rot.conflictText', { n: check.occupied, days: check.days }), [['over', tk('dp.rot.overwrite'), 'primary'], ['empty', tk('dp.rot.onlyEmpty')]]);
        if (!choice) return;
        mode = choice === 'over' ? 'overwrite' : 'empty';
      }
      fzCloseModal();
      const r2 = await dpSend('rotation', Object.assign({ mode }, body0));
      if (r2) dpToast(tk('dp.rot.done', { n: r2.entries || 0 }));
    });
  });
}

// A day: the entries of the people shown; the own ones can be changed (times, note), removed or added
function dpOpenDay(iso) {
  if (!dpData) return;
  const shown = dpShown();
  const own = dpWho === 'me';
  const title = new Date(iso + 'T12:00:00').toLocaleDateString(sysLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const blocks = shown.map(p => p.entries.filter(e => e.date === iso).map(e => {
    const head = `<div class="dp-day-head"><span class="dp-shift dp-shift-static" style="${dpTileStyle(e.color)}">${e.icon ? `<span class="dp-shift-ico">${escapeHtml(e.icon)}</span>` : ''}<span>${escapeHtml(e.short || e.name)}</span></span><span class="dp-day-name">${p.mine ? '' : escapeHtml(dpPersonName(p)) + ': '}${escapeHtml(e.name)}</span></div>`;
    if (!(p.mine && own)) {
      return `<div class="dp-day-entry">${head}<p class="dp-text">${escapeHtml(dpTimeText(e))}</p>${e.note ? `<p class="dp-small dp-pre">${escapeHtml(e.note)}</p>` : ''}</div>`;
    }
    return `<div class="dp-day-entry" data-dpentry="${escapeHtml(e.id)}">${head}
      <div class="fz-grid2">
        <div class="fz-field"><label class="fz-lbl" for="dpdFrom_${escapeHtml(e.id)}">${escapeHtml(tk('dp.form.from'))}</label><input id="dpdFrom_${escapeHtml(e.id)}" data-dpfield="from" type="time" class="fz-in" value="${escapeHtml(e.from)}"></div>
        <div class="fz-field"><label class="fz-lbl" for="dpdTo_${escapeHtml(e.id)}">${escapeHtml(tk('dp.form.to'))}</label><input id="dpdTo_${escapeHtml(e.id)}" data-dpfield="to" type="time" class="fz-in" value="${escapeHtml(e.to)}"></div>
      </div>
      <textarea data-dpfield="note" rows="2" maxlength="1000" class="fz-in" placeholder="${escapeHtml(tk('dp.day.notePh'))}" aria-label="${escapeHtml(tk('dp.form.note'))}">${escapeHtml(e.note || '')}</textarea>
      <div class="dp-day-btns">${dpBtn('', escapeHtml(tk('dp.day.remove')), 'danger').replace('id=""', 'data-dpdel')}<span class="dp-fill"></span>${dpBtn('', escapeHtml(tk('common.save')), 'primary').replace('id=""', 'data-dpsave')}</div>
    </div>`;
  }).join('')).join('');
  const types = (dpData.me.templates || []).filter(v => !v.hidden);
  const add = own && types.length ? `<div class="dp-day-add"><span class="dp-small">${escapeHtml(tk('dp.day.add'))}</span>${types.map(v => dpShiftBtn(v, false).replace('data-dpstamp=', 'data-dpadd=')).join('')}</div>` : '';
  const html = `<h3 class="dp-pop-title">${escapeHtml(title)}</h3>${blocks || `<p class="dp-small">${escapeHtml(tk('dp.day.empty'))}</p>`}${add}`;
  fzOpenModal(html, (body) => {
    body.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.dpadd !== undefined) { fzCloseModal(); dpSend('day', { date: iso, template: b.dataset.dpadd }); return; }
      const box = b.closest('[data-dpentry]');
      if (!box) return;
      const val = (n) => box.querySelector('[data-dpfield="' + n + '"]').value;
      if (b.dataset.dpdel !== undefined) { fzCloseModal(); dpSend('entry-delete', { id: box.dataset.dpentry }); }
      else if (b.dataset.dpsave !== undefined) {
        if (!val('from') !== !val('to')) { dpToast(tk('dp.err.both'), true); return; }
        fzCloseModal();
        dpSend('entry', { id: box.dataset.dpentry, from: val('from'), to: val('to'), note: val('note') });
      }
    });
  });
}

/* ---------- settings card: Calendar & everyday → Calendar → Shift plan ---------- */
let dpCardBody = null;
function dpSwitchRow(id, label) {
  return `<div class="dp-sw-row"><label for="${id}">${escapeHtml(label)}</label><label class="ov-set-switch"><input type="checkbox" id="${id}" /><span class="ov-track"></span><span class="ov-knob"></span></label></div>`;
}
function dpCard(body) {
  dpCardBody = body;
  if (!body.querySelector('#dpcCal')) {
    body.innerHTML = `
      <div class="dp-card">
        <label for="dpcCal" class="dp-card-lbl">${escapeHtml(tk('dp.set.calendar'))}</label>
        <div class="dp-card-row"><select id="dpcCal" class="fz-in"></select><button type="button" id="dpcNew" class="dp-chip">+ ${escapeHtml(tk('dp.set.newCal'))}</button></div>
        <p id="dpcCalHint" class="dp-small"></p>
        <p id="dpcWarn" class="dp-warn hidden"></p>
        <p id="dpcSync" class="dp-small"></p>
        <div class="dp-card-sep"></div>
        <span class="dp-card-lbl">${escapeHtml(tk('dp.set.share'))}</span>
        <div class="dp-card-row" role="radiogroup">
          <label class="dp-radio"><input type="radio" name="dpcShare" value="all"> ${escapeHtml(tk('dp.set.shareAll'))}</label>
          <label class="dp-radio"><input type="radio" name="dpcShare" value="some"> ${escapeHtml(tk('dp.set.shareSome'))}</label>
        </div>
        <div id="dpcPeople" class="dp-people"></div>
        <p class="dp-small">${escapeHtml(tk('dp.set.shareHint'))}</p>
        <div class="dp-card-sep"></div>
        <span class="dp-card-lbl">${escapeHtml(tk('dp.set.display'))}</span>
        ${dpSwitchRow('dpcSym', tk('dp.set.symbol'))}
        ${dpSwitchRow('dpcLong', tk('dp.set.longName'))}
        <p id="dpcPreview" class="dp-small"></p>
        <p class="dp-small">${escapeHtml(tk('dp.set.displayHint'))}</p>
        <div class="dp-card-sep"></div>
        <label for="dpcView" class="dp-card-lbl">${escapeHtml(tk('dp.set.view'))}</label>
        <select id="dpcView" class="fz-in">${DP_VIEWS.map(([v, key]) => `<option value="${v}">${escapeHtml(tk(key))}</option>`).join('')}</select>
        <p class="dp-small">${escapeHtml(tk('dp.set.viewHint'))}</p>
        <div class="dp-card-sep"></div>
        <span class="dp-card-lbl">${escapeHtml(tk('dp.set.night'))}</span>
        ${dpSwitchRow('dpcNight', tk('dp.set.nightBoth'))}
        <p class="dp-small">${escapeHtml(tk('dp.set.nightHint'))}</p>
      </div>`;
    dpEl('dpcCal').addEventListener('change', dpCardCalendar);
    dpEl('dpcNew').addEventListener('click', dpCardNewCalendar);
    body.addEventListener('change', (e) => {
      if (e.target.id === 'dpcView') {
        const v = e.target.value;
        if (dpData) dpData.me.view = v;
        try { localStorage.setItem(DP_LS_VIEW, v); } catch (err) { /* private mode */ }
        dpSend('settings', { view: v });
        return;
      }
      const sw = { dpcSym: 'symbol', dpcLong: 'textKind', dpcNight: 'night' }[e.target.id];
      if (sw) {
        const val = sw === 'symbol' ? e.target.checked : sw === 'textKind' ? (e.target.checked ? 'name' : 'short') : (e.target.checked ? 'both' : 'start');
        if (dpData) dpData.me[sw] = val;
        dpEventsKey = '';
        dpRenderCard();
        dpSend('settings', { [sw]: val });
        return;
      }
      if (e.target.name === 'dpcShare') {
        // "Everyone" ticks everybody, "Chosen people" starts with nobody
        const all = e.target.value === 'all';
        body.querySelectorAll('[data-dpperson]').forEach(cb => { cb.checked = all; });
        dpCardShare();
      } else if (e.target.dataset && e.target.dataset.dpperson !== undefined) {
        const boxes = Array.from(body.querySelectorAll('[data-dpperson]'));
        // a tick taken away from "Everyone" means chosen people
        if (body.querySelector('input[name="dpcShare"][value="all"]').checked && !e.target.checked) body.querySelector('input[name="dpcShare"][value="some"]').checked = true;
        if (boxes.length && boxes.every(cb => cb.checked) && body.querySelector('input[name="dpcShare"][value="some"]').checked) { /* stays "chosen": new profiles are not added */ }
        dpCardShare();
      }
    });
  }
  dpCardLoad();
}
async function dpCardLoad() {
  try {
    const res = await apiFetch('/api/pinn/calendar/own', { cache: 'no-store' });
    const cal = await res.json();
    dpCalList = (cal.calendars || []).filter(c => c.mine && c.allowed && !c.readOnly);
  } catch (e) { /* offline: the list stays */ }
  if (!dpData) await dpLoad();
  dpRenderCard();
}
function dpRenderCard() {
  const body = dpCardBody;
  if (!body || !document.contains(body) || !dpData) return;
  const me = dpData.me;
  const sel = dpEl('dpcCal');
  const known = dpCalList.some(c => c.id === me.calendar);
  sel.innerHTML = `<option value="">${escapeHtml(tk('dp.set.noCal'))}</option>`
    + dpCalList.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}${c.source ? ' (' + escapeHtml(c.source === 'apple' ? 'iCloud' : c.source === 'google' ? 'Google' : 'CalDAV') + ')' : ''}${c.shared ? ' · ' + escapeHtml(tk('dp.set.familyCal')) : ''}</option>`).join('')
    + (me.calendar && !known ? `<option value="${escapeHtml(me.calendar)}">${escapeHtml(tk('dp.cal.missing'))}</option>` : '');
  sel.value = me.calendar || '';
  dpEl('dpcCalHint').textContent = tk('dp.set.calHint');
  const info = me.calendarInfo;
  const warn = [];
  if (info && info.found === false) warn.push(tk('dp.set.warnMissing'));
  if (info && info.shared) warn.push(tk('dp.set.warnFamily'));
  if (info && info.foreign) warn.push(tk('dp.set.warnOther', { n: info.foreign }));
  if (info && info.others) warn.push(tk('dp.set.warnUsed'));
  dpEl('dpcWarn').textContent = warn.join(' ');
  dpEl('dpcWarn').classList.toggle('hidden', !warn.length);
  dpEl('dpcSync').textContent = me.pending ? tk('dp.cal.waiting', { n: me.pending }) + (me.error ? ' – ' + me.error : '') : (me.calendar ? tk('dp.set.synced') : tk('dp.set.onlyHere'));
  const all = me.share ? me.share.all !== false : true;
  body.querySelector('input[name="dpcShare"][value="all"]').checked = all;
  body.querySelector('input[name="dpcShare"][value="some"]').checked = !all;
  const ids = (me.share && me.share.ids) || [];
  dpEl('dpcPeople').innerHTML = (dpData.profiles || []).length
    ? dpData.profiles.map(p => `<label class="dp-person"><input type="checkbox" data-dpperson="${escapeHtml(p.id)}"${all || ids.includes(p.id) ? ' checked' : ''}> ${escapeHtml(p.name)}</label>`).join('')
    : `<span class="dp-small">${escapeHtml(tk('dp.set.nobody'))}</span>`;
  dpEl('dpcSym').checked = dpSymbolOn();
  dpEl('dpcLong').checked = dpTextKind() === 'name';
  dpEl('dpcNight').checked = dpNight() === 'both';
  dpEl('dpcView').value = dpStartView();
  try { localStorage.setItem(DP_LS_VIEW, dpStartView()); } catch (e) { /* private mode */ }
  const sample = (me.templates || []).find(v => v.icon) || { icon: '🌅', short: tk('dp.std.earlyShort'), name: tk('dp.std.early') };
  dpEl('dpcPreview').textContent = tk('dp.set.preview', { text: dpLabel(sample) });
}
async function dpCardCalendar(e) {
  const sel = e.target, fresh = sel.value;
  const prev = dpData ? dpData.me.calendar || '' : '';
  if (fresh === prev) return;
  if (prev && fresh) {
    const ok = await dpAsk(tk('dp.set.calendar'), tk('dp.set.moveAsk'), [['yes', tk('dp.set.moveYes'), 'primary']]);
    if (!ok) { sel.value = prev; return; }
  }
  sel.disabled = true;
  await dpSend('calendar', { calendar: fresh });
  sel.disabled = false;
  dpCardLoad();
}
async function dpCardNewCalendar() {
  const btn = dpEl('dpcNew');
  btn.disabled = true;
  try {
    await dpPost('/api/pinn/shifts/calendar-new', { name: tk('dp.title'), color: DP_COLORS[0] });
    try { if (typeof loadPinnCalendars === 'function') loadPinnCalendars(); } catch (e) { /* the calendar list of pinn. reloads by itself */ }
    dpSyncSoon();
  } catch (err) { dpToast(dpErr(err), true); }
  btn.disabled = false;
  await dpLoad(dpData ? dpData.from : '', dpData ? dpData.to : '');
  dpCardLoad();
}
function dpCardShare() {
  const body = dpCardBody;
  if (!body) return;
  const all = body.querySelector('input[name="dpcShare"][value="all"]').checked;
  const ids = Array.from(body.querySelectorAll('[data-dpperson]')).filter(cb => cb.checked).map(cb => cb.dataset.dpperson);
  if (dpData) dpData.me.share = { all: all, ids: all ? [] : ids };
  dpSend('share', { all: all, ids });
}

/* ---------- quick window of the shortcut (since 2.1.0) ----------
   Top: the shifts of today and tomorrow (mine and the shared ones). Below: my own shift for today, tomorrow or the day after –
   a tap enters it, tapping it again removes it (rule of the add-on). Own attribute data-dpkz with stopPropagation. */
function dpKzDayLabel(n) {
  try { const t = new Intl.RelativeTimeFormat(sysLocale(), { numeric: 'auto' }).format(n, 'day'); return t.charAt(0).toUpperCase() + t.slice(1); } catch (e) { return String(n); }
}
function dpKzOpen() {
  const ov = document.getElementById('kzSheetOverlay');
  return !!(ov && !ov.classList.contains('hidden') && ov.querySelector('[data-dpkz-sheet]'));
}
function dpKzRedraw() { if (dpKzOpen()) { try { kzSheetRender(); } catch (e) { /* window closed */ } } }
function dpKzSheet() {
  if (dpIsGuest()) return '';
  if (!dpData) { dpLoad(); return `<p class="kz-empty" data-dpkz-sheet>${escapeHtml(tk('addon.loading'))}</p>`; }
  const today = dpData.today || dpIso(new Date());
  const chip = (e) => `<span class="dp-shift dp-shift-static" style="${dpTileStyle(e.color)}">${e.icon ? `<span class="dp-shift-ico">${escapeHtml(e.icon)}</span>` : ''}<span>${escapeHtml(e.short || e.name)}</span></span>`;
  const day = (n) => {
    const iso = dpAdd(today, n);
    const rows = [];
    (dpData.people || []).forEach(p => p.entries.filter(e => e.date === iso).forEach(e => rows.push(`<div class="dp-kz-row">${chip(e)}<span class="dp-kz-who">${escapeHtml(dpPersonName(p))}</span><span class="dp-kz-time">${escapeHtml(dpTimeText(e))}</span></div>`)));
    return `<div class="dp-kz-day"><div class="dp-kz-head">${escapeHtml(dpKzDayLabel(n))}</div>${rows.join('') || `<p class="dp-small">${escapeHtml(tk('dp.kz.none'))}</p>`}</div>`;
  };
  const pick = kzSheetState.dpDay || today;
  const mine = ((dpData.people || []).find(p => p.mine) || { entries: [] }).entries.filter(e => e.date === pick);
  const types = (dpData.me.templates || []).filter(v => !v.hidden);
  const days = [0, 1, 2].map(n => { const iso = dpAdd(today, n); return `<button type="button" data-dpkz="day" data-v="${iso}" class="dp-chip${iso === pick ? ' is-on' : ''}">${escapeHtml(dpKzDayLabel(n))}</button>`; }).join('');
  const btns = types.length
    ? types.map(v => dpShiftBtn(v, mine.some(e => e.template === v.id)).replace('data-dpstamp=', 'data-dpkz="stamp" data-v=')).join('')
    : `<p class="dp-small">${escapeHtml(tk('dp.kz.noShifts'))}</p>`;
  return `<div class="dp-kz" data-dpkz-sheet>${day(0)}${day(1)}
    <div class="dp-kz-sep"></div>
    <div class="dp-kz-head">${escapeHtml(tk('dp.kz.mine'))}</div>
    <div class="dp-row">${days}</div>
    <div class="dp-row dp-kz-btns">${btns}</div>
    <p class="dp-small">${escapeHtml(tk('dp.kz.hint'))}</p></div>`;
}
function dpKzWire(root) {
  if (!root) return;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dpkz]');
    if (!b || b.disabled) return;
    e.stopPropagation();
    if (b.dataset.dpkz === 'day') { kzSheetState.dpDay = b.dataset.v; kzSheetRender(); return; }
    if (b.dataset.dpkz === 'stamp' && dpData) {
      const iso = kzSheetState.dpDay || dpData.today || dpIso(new Date());
      b.disabled = true;
      dpSend('day', { date: iso, template: b.dataset.v }).then(() => dpKzRedraw());
    }
  });
}

/* ---------- year view: days in the colours of the shifts (pinn. 1.189.0, "calendar.yearMarks") ----------
   One person: round background in the colour of the shift (several shifts: shared). "Everyone": my shifts as background,
   the others as dots under the number (pinn. shows at most three). Only on the page of the add-on. */
function dpYearMarks(year) {
  if (!dpHost || !dpData) return {};
  const y = String(year);
  const out = {};
  const add = (iso, key, col) => {
    if (iso.slice(0, 4) !== y) return;
    const o = out[iso] || (out[iso] = { fill: [], dots: [] });
    o[key].push(dpColor(col));
  };
  dpShown().forEach(p => p.entries.forEach(e => add(e.date, dpWho === 'all' && !p.mine ? 'dots' : 'fill', e.color)));
  return out;
}

/* ---------- layer button of the calendar ---------- */
const DP_LAYER = {
  id: 'shifts', icon: '🕒',
  label: () => tk('dp.title'),
  on: () => dpLayerOn(),
  toggle: () => {
    if (!dpData) return;
    dpData.me.layer = !dpData.me.layer;
    dpEventsKey = '';
    dpSend('settings', { layer: dpData.me.layer });
  },
};

window.pinnAddon.register({
  id: 'shifts',
  settings: [{
    id: 'calendar', icon: '🕒', title: () => tk('dp.title'), subtitle: () => tk('dp.set.subtitle'), after: 'settingsSmartHomeAccordion',
    group: 'everyday', section: () => tk('settings.calendar.title'), get keywords() { return tk('dp.set.keywords').split(',').map(s => s.trim()).filter(Boolean); },
    render: dpCard,
  }],
  view: {
    label: () => tk('dp.title'),
    show: (el) => dpShow(el),
    calendarMode: () => dpStartView(),   // start view of the page (pinn. 1.190.0, interface version 10)
    hide: () => dpHideHost(),
  },
  ready: () => { if (!dpIsGuest()) dpLoad(); },
  sync: () => { dpEventsKey = ''; },
  // the shortcut keeps the id it had in the private add-on, so saved selections stay
  shortcuts: [{
    id: 'app', legacyId: 'dienstplan', label: () => tk('dp.title'), group: 'everyday', c: ['#C67BD0', '#8A3F99'], view: 'shifts', guests: false,
    g: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    sheet: dpKzSheet, sheetWire: dpKzWire,
  }],
  help: {
    icon: '🕒', title: () => tk('dp.title'),
    quick: () => tk('dp.help.quick'),
    detail: () => tk('dp.help.detail'),
  },
  provides: {
    'calendar.events': () => (dpIsGuest() ? [] : dpBuildEvents()),
    'calendar.hide': () => dpHide,
    'calendar.layers': () => (dpIsGuest() || !dpData ? [] : [DP_LAYER]),
    'calendar.rendered': () => { dpEnsureRange(); if (dpHost) dpRenderBar(); },
    'calendar.yearMarks': (year) => dpYearMarks(year),
    'page.refresh': () => dpLoad(),   // pulled down to refresh (pinn. 2.8.0, interface version 19)
  },
});
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('shifts');
