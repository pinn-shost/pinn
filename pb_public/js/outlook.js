/* pinn. – js/outlook.js
   Part of the pinn. web app (pb_public/index.html). Loaded as a classic <script>, no build step:
   all top-level functions and variables share one global scope with the inline script in
   index.html and the other files in js/. Load order matters – see index.html.
   This file must stay the last script: it ends with bootApp(), which starts the app. */

/* ==========================================================
   Outlook: weekly preview & monthly finance outlook
   ----------------------------------------------------------
   - Weekly preview: every Sunday from 6 pm for the coming week – everything important for the whole
     family on one page (appointments, tasks, household, waste collection, meals, birthdays, holidays,
     school, deadlines, debits, pantry, weather), followed by a short look back at the past week.
   - Monthly outlook: on the last day of the month from 6 pm – per cash box a short look at the ending
     month and a more detailed one at the next (income, fixed costs, savings plans, what is left, rare
     items, notice periods). Only with access to finances (no guests, no child lock).
   - Year in review (since 1.142.0): since 1.172.0 the add-on "review" (addons/rueckblick/). Add-ons can bring pages of their own
     (pinnAddon.register({ outlook: { art, due, banner, render … } }), js/extensions.js): this file shows their banner, opens
     their page and remembers "seen" for them exactly like for the week and the month (server: kind "year").
   - Banner at the top (like the way-home notice): once per profile – tapping opens the page, × removes
     it. The server remembers "seen" (pinn-outlook.js) so it does not show up again on another device.
     Visible from Sunday 6 pm until Tuesday, or from 6 pm on the last day of the month until the 3rd.
   - The push message comes from the server (outlook.pb.js), link: /?outlook=week, /?outlook=month or /?outlook=<kind of an add-on>
     (until 2.0.0 /?ausblick=woche …).
   - Settings → Outlook: open both pages at any time, push on/off per profile.
   Everything is calculated from data pinn. has already loaded – works offline as well.
   Texts come from the text keys outlook.* (pb_public/i18n); categories and the like go through abTx (= i18nT, js/standardnames.js).
   ========================================================== */
// Kinds of the outlook: 'week', 'month' or the kind of an add-on page (e.g. 'year' of the add-on "review"; until 2.0.2 'jahr').
// Links of older versions (?ausblick=woche) are made English by js/vocab.js; abKind() still takes the former kinds.
const AB_SERVER_KIND = { jahr: 'year' };
const AB_FORMER_KIND = { woche: 'week', monat: 'month', jahr: 'year' };
function abKind(v) { return AB_FORMER_KIND[v] || v; }
// Text keys of this page (pb_public/i18n, prefix outlook.) – abT('wTitle') → tk('outlook.wTitle')
function abLocale() { return sysLocale(); }
// Own text in the selected language (flat share wording comes from the #wg variants of the keys)
function abT(k, vars) { return tk('outlook.' + k, vars); }
// Translate labels from the app (categories, waste types …) via the dictionary
function abTx(s) { return i18nT(s); }   // stored standard names and task titles (js/standardnames.js)
function abEsc(s) { return escapeHtml(s == null ? '' : String(s)); }
function abDate(iso) { return new Date(iso + 'T00:00:00'); }
function abFmt(iso, opts) { try { return abDate(iso).toLocaleDateString(abLocale(), opts); } catch (e) { return iso; } }
function abShort(iso) { return abFmt(iso, { day: 'numeric', month: 'short' }); }
function abMonthName(key) { return new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleDateString(abLocale(), { month: 'long' }); }
function abRange(mondayIso) {
  const end = addDaysToDateStr(mondayIso, 6);
  const a = abDate(mondayIso), b = abDate(end);
  const same = a.getMonth() === b.getMonth();
  const left = same ? a.toLocaleDateString(abLocale(), { day: 'numeric' }) : a.toLocaleDateString(abLocale(), { day: 'numeric', month: 'short' });
  return left + ' – ' + b.toLocaleDateString(abLocale(), { day: 'numeric', month: 'short' });
}

/* ---------- Which week / which month? ---------- */
// Week in question: from Sunday 6 pm the coming one, otherwise the current one (Monday as ISO)
function abWeekKey(now) {
  const d = new Date(now || Date.now());
  if (d.getDay() === 0 && d.getHours() >= 18) d.setDate(d.getDate() + 1);
  return isoDate(startOfWeek(d));
}
function abIsMonthEnd(d) { return d.getDate() === new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); }
// Month in question: on the last day of the month from 6 pm the next one, otherwise the current one (YYYY-MM)
function abMonthKey(now) {
  const d = new Date(now || Date.now());
  if (abIsMonthEnd(d) && d.getHours() >= 18) return finMonthKey(new Date(d.getFullYear(), d.getMonth() + 1, 1));
  return finMonthKey(d);
}
// Is a banner due right now? -> key or ''
function abDueKey(kindValue) {
  const d = new Date();
  if (kindValue !== 'week' && kindValue !== 'month') {
    // page of an add-on (e.g. the year in review)
    const kind = typeof paOutlookKind === 'function' ? paOutlookKind(kindValue) : null;
    try { return kind ? String(kind.due(d) || '') : ''; } catch (e) { return ''; }
  }
  if (kindValue === 'week') {
    const wd = d.getDay();
    return ((wd === 0 && d.getHours() >= 18) || wd === 1 || wd === 2) ? abWeekKey(d) : '';
  }
  return ((abIsMonthEnd(d) && d.getHours() >= 18) || d.getDate() <= 3) ? abMonthKey(d) : '';
}
function abFinanceOk() {
  try {
    if (!currentUser() || isCurrentUserGuest() || childLockActive() || !isViewAllowed('finance') || !finance) return false;
    if (fundsServer === true) return fundsReal().length > 0;
    return true;
  } catch (e) { return false; }
}

/* ---------- "Already seen" (device + server) ---------- */
let abServer = null;      // last response from /api/pinn/outlook
let abServerMissing = false;
let abOpenKind = '';
let abTimer = null;
function abLsKey() { const u = currentUser(); return u ? 'pinn.outlook.' + u.id : ''; }
function abLocal() {
  try { const o = JSON.parse(localStorage.getItem(abLsKey()) || 'null'); if (o && typeof o === 'object') return o; } catch (e) { /* ignore */ }
  return { week: '', month: '', open: {} };
}
function abLocalWrite(o) { try { if (abLsKey()) localStorage.setItem(abLsKey(), JSON.stringify(o)); } catch (e) { /* ignore */ } }
function abSeen(kind, key) {
  const l = abLocal();
  const s = abServer && abServer.seen ? abServer.seen[AB_SERVER_KIND[kind] || kind] || '' : '';
  return (l[kind] || '') >= key || s >= key;
}
async function abMarkSeen(kind, key) {
  if (!key) return;
  const l = abLocal();
  if (!l[kind] || l[kind] < key) l[kind] = key;
  l.open = l.open || {};
  l.open[kind] = key;
  abLocalWrite(l);
  abRenderBanner();
  await abPushSeen();
}
// Report what was seen on this device to the server (also later, if it was seen offline)
async function abPushSeen() {
  if (abServerMissing || !navigator.onLine) return;
  const l = abLocal();
  const open = l.open || {};
  for (const kind of Object.keys(open)) {
    try {
      const res = await apiFetch('/api/pinn/outlook/seen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: AB_SERVER_KIND[kind] || kind, key: open[kind] }) });
      if (res.status === 404) { abServerMissing = true; return; }
      const body = await res.json().catch(() => ({}));
      if (res.ok && !body.error) {
        if (body.seen) abServer = abWithFormerCounts(body);
        const now = abLocal();
        if (now.open) delete now.open[kind];
        abLocalWrite(now);
      }
    } catch (e) { return; }
  }
}
async function abLoadServer() {
  if (abServerMissing || !navigator.onLine) return;
  try {
    const res = await apiFetch('/api/pinn/outlook', { cache: 'no-store' });
    if (res.status === 404) { abServerMissing = true; return; }
    const body = await res.json().catch(() => null);
    if (res.ok && body && !body.error && body.seen) abServer = abWithFormerCounts(body);
  } catch (e) { /* offline */ }
}

// The counters of the year under their former names as well (add-ons such as the Year in review read abServer.zaehler)
function abWithFormerCounts(o) {
  if (o && typeof o === 'object' && !Object.prototype.hasOwnProperty.call(o, 'zaehler')) {
    try {
      Object.defineProperty(o, 'zaehler', { configurable: true, enumerable: false, get() { return o.counts; } });
      Object.defineProperty(o, 'zaehlerSeit', { configurable: true, enumerable: false, get() { return o.countsSince; } });
    } catch (e) { /* frozen */ }
  }
  return o;
}

/* ---------- Banner ---------- */
function abBannerItem() {
  if (!currentUser() || isCurrentUserMainAdmin() || !familyRecordId) return null;
  const w = abDueKey('week');
  if (w && !abSeen('week', w)) return { kind: 'week', key: w };
  const m = abDueKey('month');
  if (m && abFinanceOk() && !abSeen('month', m)) return { kind: 'month', key: m };
  // pages of add-ons (since 1.172.0, e.g. the year in review)
  const kinds = typeof paOutlookKinds === 'function' ? paOutlookKinds() : [];
  for (const kind of kinds) {
    const k = abDueKey(kind.kind);
    if (k && !abSeen(kind.kind, k)) return { kind: kind.kind, key: k };
  }
  return null;
}
function abRenderBanner() {
  const b = document.getElementById('abBanner');
  if (!b) return;
  const it = abOpenKind ? null : abBannerItem();
  if (!it) {
    if (!b.classList.contains('hidden')) { b.classList.add('hidden'); try { hwLayout(); } catch (e) { /* ignore */ } }
    return;
  }
  let title, sub, icon;
  if (it.kind === 'week') {
    title = abT('bW'); sub = abT('bWS', { range: abRange(it.key) }); icon = '🗓️';
  } else if (it.kind !== 'month') {
    const kind = paOutlookKind(it.kind);
    let txt = null;
    try { txt = kind && typeof kind.banner === 'function' ? kind.banner(it.key) : null; } catch (e) { txt = null; }
    if (!txt || !txt.title) { b.classList.add('hidden'); return; }
    title = txt.title; sub = txt.sub || ''; icon = kind.icon || '🔭';
  } else {
    const prevKey = finMonthKey(new Date(Number(it.key.slice(0, 4)), Number(it.key.slice(5, 7)) - 2, 1));
    title = abT('bM', { month: abMonthName(it.key) }); sub = abT('bMS', { prev: abMonthName(prevKey) }); icon = '💶';
  }
  b.dataset.kind = it.kind;
  b.dataset.key = it.key;
  b.style.setProperty('--ab', abColor(it.kind));
  b.innerHTML = `<span class="ab-b-ic" aria-hidden="true">${icon}</span>
    <span class="ab-b-txt"><span class="ab-b-t">${abEsc(title)}</span><span class="ab-b-s">${abEsc(sub)}</span></span>
    <span class="hw-chev" aria-hidden="true">›</span>
    <button type="button" class="ab-b-x" data-abx="1" aria-label="${abEsc(abT('close'))}">×</button>`;
  b.classList.remove('hidden');
  try { hwLayout(); } catch (e) { /* ignore */ }
}
function abBannerOffset() {
  const b = document.getElementById('abBanner');
  return b && !b.classList.contains('hidden') ? b.offsetHeight + 8 : 0;
}
(function abWireBanner() {
  const b = document.getElementById('abBanner');
  if (!b) return;
  b.addEventListener('click', (e) => {
    const kind = b.dataset.kind, key = b.dataset.key;
    if (!kind) return;
    if (e.target.closest('[data-abx]')) { e.stopPropagation(); abMarkSeen(kind, key); return; }
    abOpen(kind);
  });
})();
async function abStart() {
  abRenderBanner();
  await abLoadServer();
  await abPushSeen();
  abRenderBanner();
  abRenderSettings();
  clearInterval(abTimer);
  // every 10 minutes (only while visible) check whether it has become Sunday 6 pm – costs nothing
  abTimer = setInterval(() => { if (document.visibilityState === 'visible') abRenderBanner(); }, 10 * 60 * 1000);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !currentUser() || !familyRecordId) return;
  abRenderBanner();
  abLoadServer().then(() => abPushSeen()).then(() => abRenderBanner());
});

/* ---------- Open / close the page ---------- */
// Accent colour of a page: pine = week, green = month, an add-on brings its own (the year in review: gold of the app)
function abColor(kindValue) {
  if (kindValue === 'week') return 'var(--c-pine)';
  if (kindValue === 'month') return '#2F7D4F';
  const kind = typeof paOutlookKind === 'function' ? paOutlookKind(kindValue) : null;
  return (kind && kind.color) || 'var(--c-mustard)';
}
let abPendingOpen = null;   // a page of an add-on asked for (push link) while the add-on was still loading
async function abOpen(kindValue, key) {
  kindValue = abKind(kindValue);
  const kind = kindValue !== 'week' && kindValue !== 'month' && typeof paOutlookKind === 'function' ? paOutlookKind(kindValue) : null;
  // the add-on is still on its way (start from a push link): open its page as soon as it registered (abAddonOutlook)
  if (kindValue !== 'week' && kindValue !== 'month' && !kind && typeof paAwaiting === 'function' && paAwaiting()) { abPendingOpen = { kind: kindValue, key: key || '' }; return; }
  // a page of an add-on that is not there (switched off) opens the week instead
  if (kindValue !== 'month' && !kind) kindValue = 'week';
  if (!key && kind) { try { key = String(typeof kind.defaultKey === 'function' ? kind.defaultKey() : kind.due(new Date())) || ''; } catch (e) { key = ''; } }
  key = key || (kindValue === 'week' ? abWeekKey() : abMonthKey());
  abOpenKind = kindValue;
  const ov = document.getElementById('abOverlay');
  const body = document.getElementById('abBody');
  if (!ov || !body) return;
  ov.classList.remove('hidden');
  ov.style.setProperty('--ab', abColor(kindValue));
  document.getElementById('abClose').setAttribute('aria-label', abT('close'));
  body.innerHTML = `<div class="ab-empty ab-load">${abEsc(abT('loading'))}</div>`;
  abRenderBanner();
  try {
    if (kindValue === 'week') await abRenderWeek(body, key);
    else if (kind) await kind.render(body, key);
    else await abRenderMonth(body, key);
  } catch (e) {
    console.warn('Outlook', e);
    body.innerHTML = `<div class="ab-empty"><span class="i">🙈</span>${abEsc(String(e && e.message || e))}</div>`;
  }
  const sheet = ov.querySelector('.ab-sheet');
  if (sheet) sheet.scrollTop = 0;
  // Seen: the current outlook no longer appears as a banner
  // (a page of an add-on opened by hand for another key, e.g. an earlier year, must not hide the banner)
  if (kind ? key === abDueKey(kindValue) : (kindValue === 'week' || abFinanceOk())) abMarkSeen(kindValue, key);
}
// An add-on with an outlook page registered (js/extensions.js): open it if it was asked for before
function abAddonOutlook(kind) {
  if (!abPendingOpen || abPendingOpen.kind !== kind) return;
  const p = abPendingOpen;
  abPendingOpen = null;
  abOpen(p.kind, p.key);
}
function abClose() {
  const ov = document.getElementById('abOverlay');
  if (ov) ov.classList.add('hidden');
  const body = document.getElementById('abBody');
  if (body) body.innerHTML = '';
  abOpenKind = '';
  abRenderBanner();
}
(function abWireOverlay() {
  const ov = document.getElementById('abOverlay');
  if (!ov) return;
  document.getElementById('abClose').addEventListener('click', abClose);
  ov.addEventListener('click', (e) => { if (e.target === ov) abClose(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abOpenKind) abClose(); });
  ov.addEventListener('click', (e) => {
    // another key of the open page (e.g. the arrows of the year in review): data-abkey (and data-abart)
    const y = e.target.closest('[data-abkey]');
    if (y && !y.disabled) { abOpen(y.dataset.abart || abOpenKind, y.dataset.abkey); return; }
    const a = e.target.closest('[data-abgo]');
    if (!a) return;
    const go = a.dataset.abgo;
    abClose();
    if (go === 'calendar') setView(isViewAllowed('calendar') ? 'calendar' : 'overview');
    else if (go === 'tasks') setView('tasks');
    else if (go.indexOf('fin') === 0) {
      const kid = go.slice(4);
      if (kid && typeof fundsSetActive === 'function' && fundById(kid)) fundsSetActive(kid);
      setView('finance');
      try { finSetTab('expenses'); } catch (err) { /* ignore */ }
    }
  });
})();

/* ---------- Helpers ---------- */
// Calculate once for every cash box the profile is a member of (briefly switch the finance data)
function abForEachFund(fn) {
  const out = [];
  if (!finance) return out;
  if (typeof fundsServer === 'undefined' || fundsServer !== true) {
    try { out.push(fn(null)); } catch (e) { console.warn('Outlook', e); }
    return out;
  }
  const keepF = finance, keepA = expenses, keepId = activeFundId;
  try {
    fundsRealSorted().forEach(k => {
      activeFundId = k.id;
      finance = normalizeFinance(fundWorkingData(k));
      try { rebuildExpenses(); } catch (e) { expenses = []; }
      try { out.push(fn(k)); } catch (e) { console.warn('Outlook', e); }
    });
  } finally {
    activeFundId = keepId; finance = keepF; expenses = keepA;
  }
  return out;
}
async function abEnsureFinance() {
  try { if (typeof fundsServer !== 'undefined' && fundsServer === null && typeof fundsLoad === 'function') await fundsLoad(); } catch (e) { /* offline */ }
  try { if (!expensesLoaded) await loadExpenses(); } catch (e) { /* offline */ }
}
function abAssigned(notes) {
  const ms = getAssignedMembersForEvent({ description: notes || '' });
  return ms;
}
function abWhoText(ms) {
  if (!ms || !ms.length) return '';
  if (members.length > 1 && ms.length === members.length) return abT('everyone');
  return ms.map(memberLabel).join(', ');
}
function abAvas(ms) {
  if (!ms || !ms.length || (members.length > 2 && ms.length === members.length)) return '';
  return `<span class="ab-avas">${ms.slice(0, 3).map(m => `<span style="border-color:${memberBorderColor(m) === 'transparent' ? '#fff' : memberBorderColor(m)}">${memberAvatarInnerHTML(m)}</span>`).join('')}</span>`;
}
function abSchedOn(s, iso) {
  if (!s) return false;
  if (s.scheduleType === 'weekdays') {
    const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][abDate(iso).getDay()];
    return Array.isArray(s.weekdays) && s.weekdays.some(x => PINN_VOCAB.value('weekday', x) === wd);
  }
  const n = Number(s.intervalDays) || 0;
  if (n < 1) return false;
  if (n === 1) return true;
  const start = s.createdDate;
  if (!start || iso < start) return false;
  return daysBetweenDateStrs(start, iso) % n === 0;
}
// Household for one day: today and earlier the real tasks, after that calculated from the rules
function abHouseholdOn(iso, todayIso) {
  if (iso <= todayIso) {
    return taskRecords.filter(a => a.household && a.dueDate === iso).map(a => ({ title: a.title, ms: abAssigned(a.notes), done: !!a.done }));
  }
  const out = [];
  roomSchedules.forEach(s => {
    if (!abSchedOn(s, iso)) return;
    const room = rooms.find(r => r.id === s.roomId);
    const cat = cleaningCategoryById(s.category);
    const ms = (s.assignedMemberIds || []).map(memberById).filter(Boolean);
    out.push({ title: abTx(cat ? cat.label : 'Reinigung') + ': ' + (room ? abTx(room.name) : ''), ms: s.rotate ? [] : ms, rotate: !!s.rotate && ms.length > 1, msAll: ms });
  });
  trashBins.forEach(b => {
    if (!b.schedule || !abSchedOn(b.schedule, iso)) return;
    const wt = WASTE_TYPES.find(w => w.id === b.wasteType);
    const ms = (b.assignedMemberIds || []).map(memberById).filter(Boolean);
    out.push({ title: (wt ? wt.icon + ' ' + abTx(wt.taskLabel) : '🗑️') + ' ' + abT('takeOut'), ms: b.rotate ? [] : ms, rotate: !!b.rotate && ms.length > 1, msAll: ms });
  });
  return out;
}
function abWeatherFor(iso) {
  try {
    const days = (weatherDaily && Array.isArray(weatherDaily.days)) ? weatherDaily.days : [];
    return days.find(d => d.date === iso) || null;
  } catch (e) { return null; }
}

/* ---------- Weekly preview ---------- */
async function abRenderWeek(body, mondayIso) {
  const todayIso = isoDate(new Date());
  const days = [...Array(7)].map((_, i) => addDaysToDateStr(mondayIso, i));
  const endIso = days[6];
  const canCal = !(typeof isCalendarHiddenForGuest === 'function' && isCalendarHiddenForGuest()) && isViewAllowed('calendar');
  const canTasks = isViewAllowed('tasks');
  const canMeals = isViewAllowed('recipes');
  const canFin = abFinanceOk();
  if (canFin) await abEnsureFinance();
  const guest = isCurrentUserGuest();

  const evAll = canCal ? events.filter(e => e.date >= mondayIso && e.date <= endIso && isEventVisibleAsCalendarEntry(e)) : [];
  const evNormal = evAll.filter(e => !e.pinnHoliday);
  const evWaste = evAll.filter(e => e.pinnHoliday === 'waste');
  const evSchool = evAll.filter(e => e.pinnHoliday === 'school' || e.pinnHoliday === 'schule'); // 'schule': add-on not adapted to 2.0.2
  const evHoliday = evAll.filter(e => e.pinnHoliday === 'publicHoliday');
  // Holidays: once at the top instead of on every day
  const holidays = [];
  if (canCal) {
    const seen = new Set();
    events.filter(e => e.pinnHoliday === 'schoolHoliday' && e.date >= mondayIso && e.date <= endIso).forEach(e => {
      if (seen.has(e.title)) return;
      seen.add(e.title);
      const all = events.filter(x => x.pinnHoliday === 'schoolHoliday' && x.title === e.title).map(x => x.date).sort();
      // find the connected block around this week
      let s = e.date, t = e.date;
      while (all.includes(addDaysToDateStr(s, -1))) s = addDaysToDateStr(s, -1);
      while (all.includes(addDaysToDateStr(t, 1))) t = addDaysToDateStr(t, 1);
      holidays.push({ title: e.title, from: s, to: t });
    });
  }
  const tasksWeek = canTasks ? taskRecords.filter(a => !a.household && a.dueDate >= mondayIso && a.dueDate <= endIso) : [];
  const overdue = canTasks ? taskRecords.filter(a => !a.household && !a.done && a.dueDate && a.dueDate < todayIso && a.dueDate < mondayIso)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate)) : [];
  const meals = canMeals ? mealPlan.filter(p => p.date >= mondayIso && p.date <= endIso) : [];
  const bdays = guest ? [] : upcomingBirthdays(400).filter(b => { const i = isoDate(b.next); return i >= mondayIso && i <= endIso; });
  // Debits and incoming payments of the week (all own cash boxes): recurring bookings and single ones entered for a coming day
  const bookings = [];
  const deadlines = [];
  if (canFin) {
    const multi = typeof fundsServer !== 'undefined' && fundsServer === true && fundsReal().length > 1;
    abForEachFund(k => {
      finance.recurring.forEach(r => {
        finRecDates(r, mondayIso, endIso).forEach(date => {
          const amt = finRecurringAmountFor(r, date);
          if (!amt) return;
          bookings.push({ date, title: r.title || abTx(finCategory(r.category).label), amount: amt, fund: multi && k ? k.name : '' });
        });
      });
      expenses.filter(e => e.category !== FIN_SETTLE_CATEGORY && e.date > todayIso && e.date >= mondayIso && e.date <= endIso && Number(e.amount)).forEach(e => {
        bookings.push({ date: e.date, title: e.title || e.store || abTx(finCategory(e.category).label), amount: Number(e.amount), fund: multi && k ? k.name : '' });
      });
      vtContracts().forEach(c => {
        const s = vtStatus(c, todayIso);
        if (s.state === 'active' && s.kind === 'fixed' && !s.unknown && s.deadline && s.deadline <= endIso && s.deadline >= todayIso) deadlines.push({ date: s.deadline, title: c.name, kind: 'deadline' });
        else if (s.state === 'active' && s.kind === 'once' && !s.unknown && s.end && s.end >= mondayIso && s.end <= endIso) deadlines.push({ date: s.end, title: c.name, kind: 'end' });
        const x = c.extraReminder || {};
        if (vtIsIso(x.date) && x.date >= mondayIso && x.date <= endIso && s.state !== 'ended') deadlines.push({ date: x.date, title: c.name, kind: 'reminder', text: x.text || '' });
      });
    });
  }
  const pantry = isViewAllowed('pantry') ? pantryItems.filter(p => { const d = pantryExpiryDays(p); return d !== null && d <= daysBetweenDateStrs(todayIso, endIso); })
    .sort((a, b) => String(a.bestBefore).localeCompare(String(b.bestBefore))) : [];

  // Household per day
  const hh = {};
  let hhCount = 0;
  if (canTasks) days.forEach(d => { hh[d] = abHouseholdOn(d, todayIso); hhCount += hh[d].length; });

  const kw = finIsoWeek(abDate(mondayIso));
  const nTasks = tasksWeek.length + hhCount;
  // The text of a chip holds the number and its noun (plural forms per language); the number is set in bold
  const chip = (n, key, ic) => n ? `<span class="ab-chip">${ic} ${abEsc(abT(key, { n })).replace(String(n), '<b>' + n + '</b>')}</span>` : '';
  let html = `<div class="ab-hero">
    <div class="ab-kicker">${abEsc(abT('wKicker'))}</div>
    <div class="ab-h1">${abEsc(abT('wTitle'))}</div>
    <div class="ab-hsub">${abEsc(abT('wSub', { week: kw, range: abRange(mondayIso) }))}</div>
    <div class="ab-chips">${chip(evNormal.length, 'chipEvents', '📅')}${chip(nTasks, 'chipTasks', '✅')}${chip(meals.length, 'chipMeals', '🍽️')}${chip(bdays.length, 'chipBirthdays', '🎂')}${chip(evWaste.length, 'chipBins', '🗑️')}</div>
  </div><div class="ab-wrap">`;

  // Weather
  const wx = days.map(abWeatherFor);
  if (wx.some(Boolean)) {
    html += `<div class="ab-card"><div class="ab-h2">${wxIcon('part')} ${abEsc(abT('sWeather'))}</div><div class="ab-wx">${days.map((d, i) => {
      const w = wx[i];
      const wd = abFmt(d, { weekday: 'short' });
      if (!w) return `<div class="ab-wx-d"><span>${abEsc(wd)}</span><span class="i">·</span></div>`;
      return `<div class="ab-wx-d${(w.rain || 0) >= 60 ? ' rain' : ''}"><span>${abEsc(wd)}</span><span class="i">${weatherIconForCode(w.code)}</span><b>${tDeg(w.max)}</b> <span>${tDeg(w.min)}</span></div>`;
    }).join('')}</div></div>`;
  }

  // Holiday this week: weather at the destination (forecast or typical values)
  html += await abTripCardsHtml(mondayIso, endIso);

  // Don't forget: holidays, deadlines, pantry, pets, overdue items
  const hl = [];
  holidays.forEach(f => {
    const txt = f.from < mondayIso ? abT('holidayUntil', { d: abShort(f.to) }) : abT('holidayFrom', { d: abShort(f.from) }) + (f.to > f.from ? ' · ' + abT('until', { d: abShort(f.to) }) : '');
    hl.push(`<div class="ab-hl"><span class="i">🏖️</span><span>${abEsc(f.title)}<small>${abEsc(txt)}</small></span></div>`);
  });
  deadlines.sort((a, b) => a.date.localeCompare(b.date)).forEach(dl => {
    const lab = dl.kind === 'deadline' ? abT('contractDeadline') : dl.kind === 'end' ? abT('contractEnd') : abT('contractReminder') + (dl.text ? ': ' + dl.text : '');
    hl.push(`<div class="ab-hl" style="--ab-tone:#B5651D"><span class="i">📄</span><span>${abEsc(dl.title)}<small>${abEsc(lab)}</small></span><span class="when">${abEsc(abFmt(dl.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span></div>`);
  });
  pantry.slice(0, 6).forEach(p => {
    const d = pantryExpiryDays(p);
    hl.push(`<div class="ab-hl" style="--ab-tone:${d < 0 ? '#C0392B' : '#9A6A00'}"><span class="i">⏳</span><span>${abEsc(p.name)}<small>${abEsc(d < 0 ? abT('expired') : abT('bestBefore', { d: abShort(p.bestBefore) }))}</small></span><span class="when">${abEsc(abShort(p.bestBefore))}</span></div>`);
  });
  if (pantry.length > 6) hl.push(`<div class="ab-hl"><span class="i"></span><span class="ab-note" style="margin:0">${abEsc(abT('mMore', { n: pantry.length - 6 }))}</span></div>`);
  if (!guest && isViewAllowed('family')) (paCall('pets.outlookHighlights', mondayIso, endIso) || []).forEach(x => hl.push(x)); // add-on "Pets" (since 1.173.0)
  if (hl.length) html += `<div class="ab-card"><div class="ab-h2">📌 ${abEsc(abT('sRemember'))}</div>${hl.join('')}</div>`;
  if (overdue.length) {
    html += `<div class="ab-card"><div class="ab-h2">⏰ ${abEsc(abT('sOpen'))}<small>${overdue.length}</small></div>${overdue.slice(0, 6).map(a => {
      const ms = abAssigned(a.notes);
      return `<div class="ab-hl" style="--ab-tone:#C0392B"><span class="i">☐</span><span>${abEsc(abTx(a.title))}<small>${abEsc(abWhoText(ms))}</small></span><span class="when">${abEsc(abT('dueSince', { d: abShort(a.dueDate) }))}</span></div>`;
    }).join('')}${overdue.length > 6 ? `<p class="ab-note">${abEsc(abT('mMore', { n: overdue.length - 6 }))}</p>` : ''}</div>`;
  }

  // Money of the week at a glance (since 2.7.1) – the single bookings stand under their day
  if (bookings.length) {
    const inc = finRound(bookings.reduce((s, x) => s + Math.max(0, -x.amount), 0));
    const out = finRound(bookings.reduce((s, x) => s + Math.max(0, x.amount), 0));
    const bal = finRound(inc - out);
    html += `<div class="ab-card" id="abWeekMoney"><div class="ab-h2">💶 ${abEsc(abT('sMoney'))}</div><div class="ab-tiles">
      <div class="ab-tile good"><small>${abEsc(abT('mPlannedIncome'))}</small><b>${abEsc(fmtEur0(inc))}</b></div>
      <div class="ab-tile"><small>${abEsc(abT('wPlannedSpending'))}</small><b>${abEsc(fmtEur0(out))}</b></div>
      <div class="ab-tile hero ${bal >= 0 ? 'good' : 'bad'}"><small>${abEsc(abT('mBalance'))}</small><b>${bal < 0 ? '−' : ''}${abEsc(fmtEur0(Math.abs(bal)))}</b></div>
    </div><div class="ab-foot" style="margin-top:8px"><button type="button" class="ab-btn ghost" data-abgo="fin:">💶 ${abEsc(abT('toFinance'))}</button></div></div>`;
  }

  // Day by day
  let dayHtml = '';
  let anything = false;
  days.forEach(d => {
    const items = [];
    const hol = evHoliday.filter(e => e.date === d).map(e => e.title);
    bdays.filter(b => isoDate(b.next) === d).forEach(b => items.push(`<div class="ab-it" style="--c:#D6336C"><span class="t">🎂</span><span class="n">${abEsc(b.age ? abT('birthdayAge', { name: b.n, age: b.age }) : abT('birthday', { name: b.n }))}</span></div>`));
    evNormal.filter(e => e.date === d).sort(calListCompare).forEach(e => {
      const c = colorForCalendarEvent(e);
      const t = (e.fullDayFiller || !e.time) ? abT('allDay') : e.time;
      const ms = getAssignedMembersForEvent(e);
      items.push(`<div class="ab-it" style="--c:${c}"><span class="t">${abEsc(t)}</span><span class="n">${abEsc(e.title)}</span>${abAvas(ms)}</div>`);
    });
    evSchool.filter(e => e.date === d).forEach(e => items.push(`<div class="ab-it minor" style="--c:${colorForCalendarEvent(e)}"><span class="t">🎒</span><span class="n">${abEsc(e.title)}</span></div>`));
    evWaste.filter(e => e.date === d).forEach(e => items.push(`<div class="ab-it minor" style="--c:${colorForCalendarEvent(e)}"><span class="t">🗑️</span><span class="n">${abEsc(abTx(e.title))}</span></div>`));
    tasksWeek.filter(a => a.dueDate === d).forEach(a => {
      const ms = abAssigned(a.notes);
      const t = a.fromTime ? a.fromTime : '✅';
      items.push(`<div class="ab-it" style="--c:var(--c-mustard)"><span class="t">${abEsc(t)}</span><span class="n"${a.done ? ' style="text-decoration:line-through;opacity:.6"' : ''}>${abEsc(abTx(a.title))}</span>${ms.length ? `<span class="who">${abEsc(abWhoText(ms))}</span>` : ''}</div>`);
    });
    (hh[d] || []).length && items.push(`<div class="ab-it minor" style="--c:#6B8E7F;flex-wrap:wrap"><span class="t">🧹</span><span class="ab-chiprow" style="flex:1 1 auto;min-width:0">${hh[d].map(x => {
      const who = x.rotate ? abT('takingTurns') : abWhoText(x.ms);
      return `<span class="ab-mini"${x.done ? ' style="text-decoration:line-through;opacity:.6"' : ''}>${abEsc(abTx(x.title))}${who ? ' · ' + abEsc(who) : ''}</span>`;
    }).join('')}</span></div>`);
    meals.filter(p => p.date === d).sort((a, b) => mealTypeRank(a.mealType) - mealTypeRank(b.mealType)).forEach(p => {
      const r = p.recipeId ? recipes.find(x => x.id === p.recipeId) : null;
      items.push(`<div class="ab-it" style="--c:#C2703D"><span class="t">${abEsc(abT(mealTypeInfo(p.mealType).id))}</span><span class="n">${mealTypeIcon(p.mealType)} ${abEsc(r ? r.title : (p.title || '—'))}</span></div>`);
    });
    bookings.filter(x => x.date === d).forEach(x => {
      const inc = x.amount < 0;
      items.push(`<div class="ab-it minor" style="--c:${inc ? '#2F7D4F' : '#7A6F5A'}"><span class="t">💶</span><span class="n">${abEsc(x.title)}${x.fund ? ' · ' + abEsc(x.fund) : ''}</span><span class="amt"${inc ? ' style="color:#2F7D4F"' : ''}>${inc ? '+' : '−'}${abEsc(fmtEur(Math.abs(x.amount)))}</span></div>`);
    });
    if (items.length) anything = true;
    const w = abWeatherFor(d);
    const dt = abDate(d);
    const rel = d === todayIso ? abT('today') : d === addDaysToDateStr(todayIso, 1) ? abT('tomorrow') : '';
    dayHtml += `<div class="ab-day${d === todayIso ? ' today' : ''}">
      <div class="ab-day-h"><span class="ab-day-n">${dt.getDate()}</span>
        <span class="ab-day-wd">${abEsc(abFmt(d, { weekday: 'long' }))}<small>${abEsc(rel || abFmt(d, { month: 'long' }))}</small></span>
        ${hol.map(h => `<span class="ab-day-tag">🎉 ${abEsc(h)}</span>`).join('')}
        ${w ? `<span class="ab-day-wx">${weatherIconForCode(w.code)} ${tDeg(w.max)}</span>` : ''}
      </div>
      ${items.length ? `<div class="ab-items">${items.join('')}</div>` : `<div class="ab-free">${abEsc(abT('nothingPlanned'))}</div>`}
    </div>`;
  });
  html += `<div class="ab-card"><div class="ab-h2">📆 ${abEsc(abT('sDays'))}</div>${anything ? dayHtml : `<div class="ab-empty"><span class="i">🌿</span>${abEsc(abT('weekEmpty'))}</div>`}</div>`;

  // Look back (short)
  html += `<div class="ab-card" id="abReview"><div class="ab-h2">↩️ ${abEsc(abT('sReview'))}</div><div class="ab-tiles" id="abReviewTiles"></div><p class="ab-note" id="abReviewNote"></p></div>`;
  html += `<div class="ab-foot">${canCal ? `<button type="button" class="ab-btn ghost" data-abgo="calendar">📅 ${abEsc(abT('toCalendar'))}</button>` : ''}${canTasks ? `<button type="button" class="ab-btn ghost" data-abgo="tasks">✅ ${abEsc(abT('toTasks'))}</button>` : ''}</div>`;
  html += '</div>';
  body.innerHTML = html;
  abFillWeekReview(mondayIso, { canCal, canMeals, canFin, canTasks });
}
async function abFillWeekReview(mondayIso, can) {
  const tiles = document.getElementById('abReviewTiles');
  if (!tiles) return;
  const from = addDaysToDateStr(mondayIso, -7), to = addDaysToDateStr(mondayIso, -1);
  const out = [];
  if (can.canCal) {
    const n = events.filter(e => !e.pinnHoliday && e.date >= from && e.date <= to && isEventVisibleAsCalendarEntry(e) && !e.fullDayFiller).length;
    out.push(`<div class="ab-tile"><small>📅 ${abEsc(abT('rEvents'))}</small><b>${n}</b></div>`);
  }
  if (can.canMeals) {
    const ms = mealPlan.filter(p => p.date >= from && p.date <= to);
    const cooked = ms.filter(p => p.cooked).length;
    out.push(`<div class="ab-tile"><small>🍽️ ${abEsc(abT(cooked ? 'rCooked' : 'rPlanned'))}</small><b>${cooked || ms.length}</b></div>`);
  }
  if (can.canFin) {
    // Only what there was: a "0" here looked as if nothing was planned for the coming week either
    let spent = 0, income = 0;
    abForEachFund(() => finEntriesInRange(from, to).forEach(e => { const a = Number(e.amount) || 0; if (a > 0) spent += a; else income -= a; }));
    if (spent > 0) out.push(`<div class="ab-tile"><small>💶 ${abEsc(abT('rSpent'))}</small><b>${abEsc(fmtEur0(spent))}</b></div>`);
    if (income > 0) out.push(`<div class="ab-tile good"><small>💶 ${abEsc(abT('mIncome'))}</small><b>${abEsc(fmtEur0(income))}</b></div>`);
  }
  tiles.innerHTML = out.join('');
  // Household: "Who does how much?" over the last 7 days (only if the server supports it)
  if (!can.canTasks || (!roomSchedules.length && !trashBins.length) || isCurrentUserGuest() || !navigator.onLine) {
    if (!out.length) document.getElementById('abReviewNote').textContent = abT('rEmpty');
    return;
  }
  try {
    const res = await apiFetch('/api/pinn/tasks/statistics?days=7', { cache: 'no-store' });
    const b = await res.json().catch(() => ({}));
    if (!res.ok || b.error || !b.members) throw new Error('-');
    if (b.days != null && Number(b.days) !== 7) throw new Error('-');
    const per = b.members || {};
    let sum = 0, top = null, topN = 0;
    Object.keys(per).forEach(id => {
      const n = Number(per[id] && per[id].done) || 0;
      sum += n;
      if (n > topN) { topN = n; top = memberById(id); }
    });
    const t = document.getElementById('abReviewTiles');
    if (!t) return;
    t.insertAdjacentHTML('beforeend', `<div class="ab-tile"><small>🧹 ${abEsc(abT('rChores'))}</small><b>${sum}</b></div>`);
    const note = document.getElementById('abReviewNote');
    if (note && top && members.length > 1) note.textContent = abT('rTop', { name: memberLabelRaw(top) });
  } catch (e) {
    const t = document.getElementById('abReviewTiles');
    if (t && !t.children.length) document.getElementById('abReviewNote').textContent = abT('rEmpty');
  }
}

/* ---------- Monthly finance outlook ---------- */
function abMonthOffset(key) {
  const now = new Date();
  return (Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1) - (now.getFullYear() * 12 + now.getMonth());
}
function abRecIn(range) {
  const list = [];
  finance.recurring.forEach(r => {
    finRecDates(r, range.startIso, range.endIso).forEach(date => {
      const amount = finRecurringAmountFor(r, date);
      if (amount) list.push({ r, date, amount });
    });
  });
  return list.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}
function abSumRec(list) {
  let inc = 0, fix = 0, save = 0;
  list.forEach(x => {
    if (x.amount < 0) inc += -x.amount;
    else if (x.r.category === FIN_SAVINGS_CATEGORY) save += x.amount;
    else fix += x.amount;
  });
  return { inc: finRound(inc), fix: finRound(fix), save: finRound(save) };
}
async function abRenderMonth(body, key) {
  const nextName = abMonthName(key);
  const prevKey = finMonthKey(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 2, 1));
  const prevName = abMonthName(prevKey);
  const head = `<div class="ab-hero">
    <div class="ab-kicker">${abEsc(abT('mKicker'))}</div>
    <div class="ab-h1">${abEsc(abT('mTitle', { month: nextName.charAt(0).toUpperCase() + nextName.slice(1) }))}</div>
    <div class="ab-hsub">${abEsc(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleDateString(abLocale(), { month: 'long', year: 'numeric' }))}</div>
    <div class="ab-chips" id="abMonthChips"></div>
  </div>`;
  if (!abFinanceOk()) { body.innerHTML = head + `<div class="ab-wrap"><div class="ab-card ab-empty"><span class="i">🔒</span>${abEsc(abT('mNoAccess'))}</div></div>`; return; }
  await abEnsureFinance();
  const off = abMonthOffset(key);
  const range = finPeriodRange('month', off);
  const prev = finPeriodRange('month', off - 1);
  const todayIso = finTodayIso();
  const multi = typeof fundsServer !== 'undefined' && fundsServer === true && fundsReal().length > 1;
  let totIn = 0, totFix = 0, totSave = 0;
  const blocks = abForEachFund(k => {
    // Look back (short)
    const ps = finStats(prev);
    const pb = finBudgetInfo('month', prev);
    const savedPrev = (ps.byCat.find(c => c.cat.id === FIN_SAVINGS_CATEGORY) || {}).total || 0;
    const spentPrev = finRound(ps.total - savedPrev);
    const top = ps.byCat.filter(c => c.cat.id !== FIN_SAVINGS_CATEGORY).slice(0, 3);
    const topMax = Math.max(1, ...top.map(c => c.total));
    // Outlook
    const rec = abRecIn(range);
    const sum = abSumRec(rec);
    const prevSum = abSumRec(abRecIn(prev));
    const bi = finBudgetInfo('month', range);
    const freeAmt = finRound(bi.income + bi.adjust - sum.fix - sum.save);
    totIn += sum.inc; totFix += sum.fix; totSave += sum.save;
    const rare = rec.filter(x => x.amount > 0 && ['quarterly', 'yearly'].includes(finRecInterval(x.r)));
    const fr = [];
    vtContracts().forEach(c => {
      const s = vtStatus(c, todayIso);
      if (s.state === 'active' && s.kind === 'fixed' && !s.unknown && s.deadline >= range.startIso && s.deadline <= range.endIso) fr.push({ date: s.deadline, c, kind: 'deadline' });
      else if (s.state === 'active' && s.kind === 'once' && !s.unknown && s.end >= range.startIso && s.end <= range.endIso) fr.push({ date: s.end, c, kind: 'end' });
    });
    fr.sort((a, b) => a.date.localeCompare(b.date));

    let h = '';
    if (multi && k) h += `<div class="ab-fund"><i style="background:${abEsc(k.color || 'var(--c-pine)')}"></i>${abEsc((k.icon ? k.icon + ' ' : '') + (k.name || ''))}</div>`;
    // Look back
    const hasPrev = ps.total || ps.income;
    h += `<div class="ab-card"><div class="ab-h2">↩️ ${abEsc(abT('mReview', { month: prevName }))}</div>`;
    if (hasPrev) {
      const rest = pb.budget != null ? finRound(pb.budget - spentPrev - savedPrev) : null;
      h += `<div class="ab-tiles">
        <div class="ab-tile"><small>${abEsc(abT('mIncome'))}</small><b>${abEsc(fmtEur0(ps.income))}</b></div>
        <div class="ab-tile"><small>${abEsc(abT('mSpending'))}</small><b>${abEsc(fmtEur0(spentPrev))}</b></div>
        <div class="ab-tile ${ps.balance >= 0 ? 'good' : 'bad'}"><small>${abEsc(abT('mBalance'))}</small><b>${ps.balance >= 0 ? '+' : '−'}${abEsc(fmtEur0(Math.abs(ps.balance)))}</b></div>
        ${rest != null ? `<div class="ab-tile ${rest >= 0 ? 'good' : 'bad'}"><small>${abEsc(abT(rest >= 0 ? 'mBudget' : 'mOverBudget'))}</small><b>${abEsc(fmtEur0(Math.abs(rest)))}</b></div>`
          : `<div class="ab-tile"><small>🐷 ${abEsc(abT('mSaved'))}</small><b>${abEsc(fmtEur0(savedPrev))}</b></div>`}
      </div>`;
      if (top.length) h += `<div style="margin-top:10px">${top.map(c => `<div class="ab-row" style="flex-wrap:wrap"><span class="n">${abEsc((c.cat.icon ? c.cat.icon + ' ' : '') + abTx(c.cat.label))}</span><span class="a">${abEsc(fmtEur0(c.total))}</span>
        <div class="ab-bar" style="flex-basis:100%"><span style="width:${Math.round(c.total / topMax * 100)}%;background:${abEsc(c.cat.color || 'var(--c-pine)')}"></span></div></div>`).join('')}</div>`;
      if (savedPrev && rest != null) h += `<p class="ab-note">🐷 ${abEsc(fmtEur0(savedPrev))} ${abEsc(abT('mSaved'))}</p>`;
    } else {
      h += `<p class="ab-note">${abEsc(abT('rEmpty'))}</p>`;
    }
    h += '</div>';
    // Outlook
    h += `<div class="ab-card"><div class="ab-h2">🔭 ${abEsc(abT('mAhead', { month: nextName }))}</div>`;
    if (!rec.length && !fr.length) {
      h += `<p class="ab-note">${abEsc(abT('mEmpty'))}</p>`;
    } else {
      h += `<div class="ab-tiles">
        <div class="ab-tile good"><small>${abEsc(abT('mPlannedIncome'))}</small><b>${abEsc(fmtEur0(Math.max(sum.inc, bi.income)))}</b></div>
        <div class="ab-tile"><small>${abEsc(abT('mFixedCosts'))}</small><b>${abEsc(fmtEur0(sum.fix))}</b></div>
        <div class="ab-tile"><small>${abEsc(abT('mSavingsPlans'))}</small><b>${abEsc(fmtEur0(sum.save))}</b></div>
        <div class="ab-tile hero ${freeAmt >= 0 ? 'good' : 'bad'}"><small>${abEsc(abT('mLeftOver'))}</small><b>${freeAmt < 0 ? '−' : ''}${abEsc(fmtEur0(Math.abs(freeAmt)))}</b></div>
      </div><p class="ab-note">${abEsc(abT('mLeftOverHint'))}</p>`;
      const diff = finRound(sum.fix - prevSum.fix);
      if (Math.abs(diff) >= 1 && prevSum.fix) h += `<p class="ab-note${diff > 0 ? ' warn' : ''}">${diff > 0 ? '📈' : '📉'} ${abEsc(abT(diff > 0 ? 'mHigher' : 'mLower', { d: fmtEur0(Math.abs(diff)), prev: prevName }))}</p>`;
      if (rare.length) {
        h += `<div class="ab-h2" style="margin-top:12px">⚠️ ${abEsc(abT('mRare'))}</div>${rare.map(x => `<div class="ab-row"><span class="d">${abEsc(abFmt(x.date, { day: 'numeric', month: 'short' }))}</span><span class="n">${abEsc(x.r.title || abTx(finCategory(x.r.category).label))}</span><span class="a">${abEsc(fmtEur(x.amount))}</span></div>`).join('')}`;
      }
      if (fr.length) {
        h += `<div class="ab-h2" style="margin-top:12px">📄 ${abEsc(abT('mDeadlines'))}</div>${fr.map(x => `<div class="ab-row"><span class="d">${abEsc(abFmt(x.date, { day: 'numeric', month: 'short' }))}</span><span class="n">${abEsc(x.c.name)}</span><span class="a" style="font-weight:400;font-size:11.5px">${abEsc(x.kind === 'deadline' ? abT('contractDeadline') : abT('contractEnd'))}</span></div>`).join('')}`;
      }
      if (rec.length) {
        const show = rec.slice(0, 12);
        h += `<div class="ab-h2" style="margin-top:12px">🗓️ ${abEsc(abT('mPlanned'))}<small>${rec.length}</small></div>${show.map(x => {
          const inc = x.amount < 0;
          const cat = finCategory(x.r.category);
          return `<div class="ab-row"><span class="d">${abEsc(abFmt(x.date, { day: 'numeric', month: 'short' }))}</span><span class="n">${abEsc((cat.icon ? cat.icon + ' ' : '') + (x.r.title || abTx(cat.label)))}</span><span class="a${inc ? ' in' : ''}">${inc ? '+' : '−'}${abEsc(fmtEur(Math.abs(x.amount)))}</span></div>`;
        }).join('')}${rec.length > show.length ? `<p class="ab-note">${abEsc(abT('mMore', { n: rec.length - show.length }))}</p>` : ''}`;
      }
    }
    h += `<div class="ab-foot" style="margin-top:8px"><button type="button" class="ab-btn ghost" data-abgo="fin:${abEsc(k ? k.id : '')}">💶 ${abEsc(abT('toFinance'))}</button></div></div>`;
    return h;
  });
  body.innerHTML = head + `<div class="ab-wrap">${blocks.join('') || `<div class="ab-card ab-empty"><span class="i">💶</span>${abEsc(abT('mEmpty'))}</div>`}</div>`;
  const chips = document.getElementById('abMonthChips');
  if (chips) chips.innerHTML = [
    totIn ? `<span class="ab-chip">⬆️ <b>${abEsc(fmtEur0(totIn))}</b></span>` : '',
    totFix ? `<span class="ab-chip">⬇️ <b>${abEsc(fmtEur0(totFix))}</b></span>` : '',
    totSave ? `<span class="ab-chip">🐷 <b>${abEsc(fmtEur0(totSave))}</b></span>` : '',
  ].join('');
}

/* ---------- Settings → Outlook ---------- */
function abRenderSettings() {
  const acc = document.getElementById('settingsOutlookAccordion');
  if (!acc) return;
  const fin = abFinanceOk();
  document.getElementById('abSetMonthBtn').classList.toggle('hidden', !fin);
  document.getElementById('abSetPushMonthRow').classList.toggle('hidden', !fin);
  const pw = document.getElementById('abSetPushWeek'), pm = document.getElementById('abSetPushMonth'), py = document.getElementById('abSetPushYear');
  const push = (abServer && abServer.push) || { week: true, month: true, year: true };
  pw.checked = push.week !== false;
  pm.checked = push.month !== false;
  py.checked = push.year !== false;
  pw.disabled = pm.disabled = py.disabled = abServerMissing;
  document.getElementById('abSetPushRows').classList.toggle('opacity-50', abServerMissing);
}
async function abSavePush() {
  const st = document.getElementById('abSetStatus');
  const body = { week: document.getElementById('abSetPushWeek').checked, month: document.getElementById('abSetPushMonth').checked, year: document.getElementById('abSetPushYear').checked };
  try {
    const res = await apiFetch('/api/pinn/outlook/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const r = await res.json().catch(() => ({}));
    if (!res.ok || r.error) throw new Error(r.error || ('HTTP ' + res.status));
    abServer = abWithFormerCounts(r);
    st.textContent = tk('common.saved');
  } catch (e) {
    st.textContent = tk('common.saveFailed');
    abRenderSettings();
  }
  setTimeout(() => { if (st) st.textContent = ''; }, 2500);
}
(function abWireSettings() {
  const acc = document.getElementById('settingsOutlookAccordion');
  if (!acc) return;
  document.getElementById('abSetWeekBtn').addEventListener('click', () => abOpen('week'));
  document.getElementById('abSetMonthBtn').addEventListener('click', () => abOpen('month'));
  document.getElementById('abSetYearBtn').addEventListener('click', () => abOpen('year'));
  document.getElementById('abSetPushWeek').addEventListener('change', abSavePush);
  document.getElementById('abSetPushMonth').addEventListener('change', abSavePush);
  document.getElementById('abSetPushYear').addEventListener('change', abSavePush);
  acc.addEventListener('toggle', () => { if (acc.open) { abRenderSettings(); abLoadServer().then(abRenderSettings); } });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('outlook');

bootApp();
