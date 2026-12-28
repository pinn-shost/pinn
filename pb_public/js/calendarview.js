/* pinn. – Calendar views (js/calendarview.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: renderCalendar and the views day, week (timeline, list, phone list), month and year, the time window of the
   timeline, hour labels, the meals at the bottom (blue bars, calMeal…, since 1.185.1), drag & drop of meals onto days, and the mode switch (day/week/month/year) with previous/next/today.
   Appointment data comes from js/offline.js (rebuildEvents), the meal popup is in js/mealplan.js. */

/* ==========================================================
   Calendar rendering (day + week + month + year)
   ========================================================== */
// Phone overview in list view: the calendar is only as high as its appointments (no empty
// placeholder). In the timeline view (day with times) the fixed height of 65vh stays.
function isCompactOverviewCalendarList() {
  return currentView === 'overview' && isMobile() && calendarMode === 'day' && dayViewDisplayMode === 'list';
}
function applyOverviewCalendarHeight() {
  const sec = document.getElementById('calendarSection');
  const body = document.getElementById('calendarBody');
  if (!sec || !body) return;
  const stacked = currentView === 'overview' && (isMobile() || isPortraitOrientation());
  const compact = isCompactOverviewCalendarList();
  if (stacked) sec.style.height = compact ? 'auto' : '65vh';
  body.style.flex = compact ? '0 0 auto' : '';
  body.style.overflowY = compact ? 'visible' : '';
}

// The events page or the calendar page of an add-on (since 1.188.0): month and year exist there, a day opens in place
function calIsEventsPage() { return currentView === 'calendar' || (typeof paIsCalendarView === 'function' && paIsCalendarView(currentView)); }
// Month and year also exist in the tile of the overview (since 2.8.1)
function calHasLongViews() { return calIsEventsPage() || currentView === 'overview'; }
function calIsHostPage() { return typeof paIsCalendarView === 'function' && paIsCalendarView(currentView); }
// Meals belong to the calendar of the family, not to the calendar page of an add-on
function calShowMeals() { return !calIsHostPage(); }

// Layers of add-ons (since 1.188.0): a round button next to the view button switches entries of an add-on on and off in the
// calendar (e.g. the shift plan). provides 'calendar.layers' → [{ id, icon, label(), on(), toggle() }]; after a toggle the core
// builds the events again. Not on the calendar page of an add-on (the page shows its own entries anyway).
function calLayerList() {
  if (calIsHostPage() || typeof paCallAll !== 'function') return [];
  let out = [];
  try { paCallAll('calendar.layers').forEach(l => { if (Array.isArray(l)) out = out.concat(l); }); } catch (e) { out = []; }
  return out.filter(l => l && /^[a-z][a-z0-9_-]{1,30}$/.test(String(l.id || '')) && typeof l.on === 'function' && typeof l.toggle === 'function');
}
function calRenderLayerBtns() {
  const slot = document.getElementById('calLayerSlot');
  if (!slot) return;
  const layers = calLayerList();
  const label = l => { try { return String(l.label() || l.id); } catch (e) { return l.id; } };
  const sig = layers.map(l => l.id + ':' + (l.on() ? 1 : 0) + ':' + l.icon + ':' + label(l)).join('|');
  if (slot.dataset.sig === sig) return;
  slot.dataset.sig = sig;
  slot.innerHTML = layers.map(l => {
    const on = !!l.on();
    const t = tk(on ? 'cal.layer.hide' : 'cal.layer.show', { name: label(l) });
    return `<button type="button" class="cal-layerbtn w-9 h-9 rounded-full border border-ink/15 transition grid place-items-center text-sm${on ? ' is-on' : ''}" data-cal-layer="${escapeHtml(l.id)}" aria-pressed="${on}" title="${escapeHtml(t)}" aria-label="${escapeHtml(t)}">${escapeHtml(String(l.icon || '🧩').slice(0, 8))}</button>`;
  }).join('');
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest && e.target.closest('#calLayerSlot [data-cal-layer]');
  if (!btn) return;
  const l = calLayerList().find(x => x.id === btn.dataset.calLayer);
  if (!l) return;
  try { l.toggle(); } catch (err) { /* the add-on is gone */ }
  rebuildEvents();
  renderCalendar();
});

function renderCalendar() {
  try {
    // timeline / split view (since 1.185.0, js/calendarlanes.js): mode button and the scroll position of the lanes
    if (typeof clnSyncModeBtn === 'function') clnSyncModeBtn();
    calRenderLayerBtns();
    if (typeof clnSaveScroll === 'function') clnSaveScroll(document.getElementById('calendarBody'));
    applyOverviewCalendarHeight();
    calSyncPeriodBtn();
    if (calHasLongViews()) {
      if (calendarMode === 'day') { renderDayView(); return; }
      if (calendarMode === 'month') { renderMonthGrid(); return; }
      if (calendarMode === 'year') { renderYearGrid(); return; }
    }
    renderWeekGrid();
  } finally {
    // add-ons with something in the calendar (since 1.176.0, e.g. the number of open date polls on the button of "abstimmung")
    if (typeof paCallAll === 'function') paCallAll('calendar.rendered');
  }
}

/* ---------- Tile of the overview: the date as its heading, one button for day/week/month/year (since 2.8.1) ---------- */
const CAL_PERIODS = [['day', 'cal.day'], ['week', 'cal.week'], ['month', 'cal.month'], ['year', 'cal.year']];
// Icon of the button = the CURRENT period: a calendar sheet with 1, 7 or 31 days, the year as twelve small months
function calPeriodIcon(mode) {
  const n = { day: '1', week: '7', month: '31' }[mode];
  const inner = n
    ? `<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.2h18M8 2.6v3.6M16 2.6v3.6"/><text x="12" y="18.4" text-anchor="middle">${n}</text>`
    : [0, 1, 2].map(y => [0, 1, 2, 3].map(x => `<rect x="${2.6 + x * 5.1}" y="${4.4 + y * 5.6}" width="3.6" height="4" rx="1"/>`).join('')).join('');
  return `<svg class="cal-period-ico" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
}
function calSyncPeriodBtn() {
  const sec = document.getElementById('calendarSection');
  const btn = document.getElementById('calPeriodBtn');
  if (!sec || !btn) return;
  const inOverview = currentView === 'overview';
  sec.classList.toggle('cal-ov', inOverview);
  btn.classList.toggle('hidden', !inOverview);
  if (btn.dataset.mode !== calendarMode) { btn.dataset.mode = calendarMode; btn.innerHTML = calPeriodIcon(calendarMode); }
  const label = tk('cal.view.switch', { name: tk((CAL_PERIODS.find(x => x[0] === calendarMode) || CAL_PERIODS[0])[1]) });
  btn.title = label;
  btn.setAttribute('aria-label', label);
}
// Chosen by hand (buttons of the calendar page and the button of the overview): starts at today again and is remembered
function calSetMode(mode) {
  calendarMode = mode;
  calViewRemember('mode', calendarMode);
  weekOffset = 0; monthOffset = 0; dayOffset = 0; yearOffset = 0;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  renderCalendar();
  if (currentView === 'overview') renderRecipesForCurrentView();
}
// Heading of the tile, written out in full: "Monday 28 December", "28 December – 3 January"; the year only if it is not this one
function calOverviewDayLabel(d) {
  const o = { weekday: 'long', day: 'numeric', month: 'long' };
  if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
  return d.toLocaleDateString(sysLocale(), o);
}
function calOverviewWeekLabel(monday, sunday) {
  const o = { day: 'numeric', month: 'long' };
  if (monday.getFullYear() !== new Date().getFullYear() || sunday.getFullYear() !== monday.getFullYear()) o.year = 'numeric';
  try { return new Intl.DateTimeFormat(sysLocale(), o).formatRange(monday, sunday); } catch (e) { return fmtWeekLabel(monday, sunday); }
}
function calShortWeekLabel(monday, sunday) {
  const o = { day: 'numeric', month: 'short' }, f = d => d.toLocaleDateString(sysLocale(), o).replace(/ /g, '\u00a0');
  if (monday.getMonth() !== sunday.getMonth()) return f(monday) + ' – ' + f(sunday);
  try { return new Intl.DateTimeFormat(sysLocale(), o).formatRange(monday, sunday); } catch (e) { return f(monday) + ' – ' + f(sunday); }
}
// Tables with several days: Saturdays light grey, Sundays light blue (css/calendarlanes.css, since 2.8.1)
function calWeekendCls(d) { const n = d.getDay(); return n === 6 ? ' cal-sat' : (n === 0 ? ' cal-sun' : ''); }

function currentWeekRange() {
  const base = new Date();
  base.setDate(base.getDate() + weekOffset * 7);
  const monday = startOfWeek(base);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { monday, sunday };
}

/* ---------- Drag & drop helpers for meals ---------- */
function attachMealDragSource(el, mealId) {
  el.draggable = true;
  el.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', mealId);
    e.dataTransfer.effectAllowed = 'move';
  });
}
function attachDayDropTarget(el, dayISO, mealTypeOverride) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('ring-2', 'ring-mustard'); });
  el.addEventListener('dragleave', () => el.classList.remove('ring-2', 'ring-mustard'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('ring-2', 'ring-mustard');
    const mealId = e.dataTransfer.getData('text/plain');
    const entry = mealPlan.find(p => p.id === mealId);
    if (!entry) return;
    if (entry.date !== dayISO) { delete entry.cooked; delete entry.cookedAt; }
    entry.date = dayISO;
    if (mealTypeOverride) entry.mealType = mealTypeOverride;
    saveMealPlan();
    renderCalendar();
    if (currentView === 'overview') renderRecipesForCurrentView();
  });
}

// Determines a sensible time window for a timeline from the appointments actually present,
// instead of always rigidly showing 00:00-24:00. This way the height adapts flexibly: if
// appointments are far apart (e.g. 00:00 and 23:45), the whole day is shown compressed;
// if they are close together (e.g. 12:00-13:00), exactly this range is stretched/enlarged.
function computeTimeRange(eventsList) {
  const timed = eventsList.filter(e => e.time);
  if (timed.length === 0) return { start: 8 * 60, end: 20 * 60 }; // Default window without appointments
  let minStart = Infinity, maxEnd = -Infinity;
  timed.forEach(e => {
    const s = toMinutes(e.time);
    const en = e.endTime ? toMinutes(e.endTime) : Math.min(s + 60, 1439);
    if (s < minStart) minStart = s;
    if (en > maxEnd) maxEnd = en;
  });
  const PAD = 30; // some margin so appointments don't stick right at the edge
  let start = Math.max(0, minStart - PAD);
  let end = Math.min(1440, maxEnd + PAD);
  const MIN_SPAN = 120; // At least a 2h span, so a single short appointment is not zoomed in too extremely
  if (end - start < MIN_SPAN) {
    const mid = (start + end) / 2;
    start = Math.max(0, mid - MIN_SPAN / 2);
    end = Math.min(1440, start + MIN_SPAN);
    start = Math.max(0, end - MIN_SPAN);
  }
  return { start, end };
}

// ---------- Meals of the calendar (since 1.185.1): blue bars, docked at the bottom ----------
// The block grows upwards with its meals up to two bars, then it scrolls; on today the meal of the current time of day
// stands on top (breakfast until 10:30, lunch until 14:30, then dinner) and the list follows the clock by itself.
function calMealTitle(p) {
  const recipe = p.recipeId ? recipes.find(r => r.id === p.recipeId) : null;
  return recipe ? recipe.title : (p.title || tk('common.untitled'));
}
function calMealsOfDay(dISO) {
  return mealPlan.filter(p => p.date === dISO).sort((a, b) => mealTypeRank(a.mealType) - mealTypeRank(b.mealType));
}
// One bar; small = cell of a week grid
function calMealBarHtml(p, small) {
  return `<div class="cal-meal${small ? ' is-small' : ''} fade-in" data-meal-id="${escapeHtml(p.id)}" data-meal-type="${escapeHtml(mealTypeInfo(p.mealType).id)}" title="${escapeHtml(mealTypeLabel(p.mealType, true))}">
    <span class="cal-meal-ico">${mealTypeIcon(p.mealType)}</span>
    <span class="cal-meal-txt">${small ? '' : `<small>${escapeHtml(mealTypeLabel(p.mealType, true))}</small>`}<b>${escapeHtml(calMealTitle(p))}</b></span>
    <button type="button" class="del-meal cal-meal-del" data-id="${escapeHtml(p.id)}" aria-label="${escapeHtml(tk('cal.deleteMeal'))}">×</button>
  </div>`;
}
// Index of the meal time that is "now": 0 breakfast, 1 lunch, 2 dinner
function calMealSlotNow() {
  const n = new Date();
  const m = n.getHours() * 60 + n.getMinutes();
  return m < 630 ? 0 : (m < 870 ? 1 : 2);
}
// Scrolls a meal list of today so that the meal of the current time of day comes first (left in the row of a day, on top in the
// cells of a week); a part of the meal before it stays visible, so one can see that there is more (since 1.186.0)
function calMealsScroll(list) {
  if (!list) return;
  const bars = Array.from(list.querySelectorAll('.cal-meal'));
  list.dataset.slot = String(calMealSlotNow());
  if (!bars.length || list.dataset.today !== '1') return;
  const slot = calMealSlotNow();
  const i = Math.max(0, bars.findIndex(b => mealTypeRank(b.dataset.mealType) >= slot));
  const target = bars.find(b => mealTypeRank(b.dataset.mealType) >= slot) || bars[bars.length - 1];
  const row = list.classList.contains('is-row');
  const peek = i > 0 ? (row ? 28 : Math.round(target.offsetHeight * 0.35)) : 0;
  if (row) list.scrollLeft = Math.max(0, target.offsetLeft - bars[0].offsetLeft - peek);
  else list.scrollTop = Math.max(0, target.offsetTop - bars[0].offsetTop - peek);
}
let calMealsTimer = 0;
function calMealsWatch() {
  if (calMealsTimer) return;
  calMealsTimer = setInterval(() => {
    if (document.hidden) return;
    const slot = String(calMealSlotNow());
    document.querySelectorAll('#calendarBody .cal-meals-list[data-today="1"]').forEach(l => { if (l.dataset.slot !== slot) calMealsScroll(l); });
  }, 60000);
}
// Block of the day view: heading with "+ Meal", the bars below side by side (they share the width; more scroll sideways)
function calMealsBlockHtml(dISO) {
  const meals = calMealsOfDay(dISO);
  const today = dISO === isoDate(new Date());
  return `<div class="cal-meals" data-day="${dISO}">
    <div class="cal-meals-head"><h3>${tk('cal.meals')}</h3><button type="button" id="dayAddMealBtn" class="cal-meals-add">${tk('cal.addMeal')}</button></div>
    <div id="dayMealsWrap" class="cal-meals-list is-row" data-today="${today ? 1 : 0}">${meals.length ? meals.map(p => calMealBarHtml(p, false)).join('') : `<p class="cal-meals-empty">${tk('cal.noMealsPlanned')}</p>`}</div>
  </div>`;
}
// Cell of a week grid: bars one below the other (two visible, the neighbours peek in) + "+ Meal"
function calMealsCellHtml(dISO, todayISO) {
  const meals = calMealsOfDay(dISO);
  return `<div class="cal-meals-list is-cell${meals.length > 2 ? ' is-long' : ''}" data-today="${dISO === todayISO ? 1 : 0}">${meals.map(p => calMealBarHtml(p, true)).join('')}</div>
    <button type="button" class="add-meal-btn cal-meals-add is-cell" data-day="${dISO}">${tk('cal.addMeal')}</button>`;
}
// Wires add, delete, drag & drop and the scrolling of every meal list inside root
function calWireMeals(root) {
  root.querySelectorAll('.add-meal-btn').forEach(btn => btn.addEventListener('click', () => openMealModal(btn.dataset.day, null)));
  root.querySelectorAll('.cal-meal').forEach(el => attachMealDragSource(el, el.dataset.mealId));
  root.querySelectorAll('.del-meal').forEach(btn => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    mealPlan = mealPlan.filter(p => p.id !== btn.dataset.id);
    saveMealPlan();
    renderCalendar();
    if (currentView === 'overview') renderRecipesForCurrentView();
  }));
  root.querySelectorAll('.cal-meals-list').forEach(calMealsScroll);
  calMealsWatch();
}

function renderWeekGrid() {
  const { monday, sunday } = currentWeekRange();
  const days = [...Array(7)].map((_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
  const label = document.getElementById('periodLabel');
  const short = isMobile() && currentView !== 'overview'; // calendar page on the phone: little room, so two lines instead of "…"
  label.classList.toggle('truncate', !short);
  label.textContent = currentView === 'overview' ? calOverviewWeekLabel(monday, sunday) : (short ? calShortWeekLabel(monday, sunday) : fmtWeekLabel(monday, sunday));

  const todayISO = isoDate(new Date());
  const dayISOs = days.map(isoDate);

  // timeline / split view: people × days (js/calendarlanes.js), since 2.8.1 on the phone too
  if (dayViewDisplayMode === 'rows' || dayViewDisplayMode === 'split') { clnRenderWeek(days, todayISO); return; }
  // calendar and list on the phone: the days one below the other
  if (isMobile()) { renderWeekAgenda(days, todayISO); return; }
  if (dayViewDisplayMode === 'list') { renderWeekListGrid(days, todayISO); return; }

  // Common time window over ALL appointments of the week, so all days are scaled the same and
  // comparable (as requested: relative to all appointments in the week).
  const weekEvents = events.filter(e => dayISOs.includes(e.date) && isEventVisibleAsCalendarEntry(e));
  const { start: rangeStart, end: rangeEnd } = computeTimeRange(weekEvents);
  const rangeSpan = rangeEnd - rangeStart;
  const hourStepPercent = (60 / rangeSpan) * 100;

  const body = document.getElementById('calendarBody');
  body.innerHTML = `
    <div class="flex flex-col flex-1 min-h-0">
      <div class="flex shrink-0 bg-paper/95 backdrop-blur z-20">
        <div class="w-10 shrink-0"></div>
        <div id="weekHeaderRow" class="grid grid-cols-7 flex-1 min-w-0"></div>
      </div>
      <div class="flex shrink-0 border-b border-ink/10">
        <div class="w-10 shrink-0 pt-1.5 pl-0.5"><div class="cal-allday-label text-ink/40">${tk('cal.allDay')}</div></div>
        <div id="weekAllDayRow" class="grid grid-cols-7 flex-1 min-w-0"></div>
      </div>
      <div class="flex-1 min-h-0 flex">
        <div id="weekHourGutter" class="relative w-10 shrink-0">${buildHourGutterHtml(rangeStart, rangeEnd)}</div>
        <div id="weekTimelineRow" class="grid grid-cols-7 h-full flex-1 min-w-0"></div>
      </div>
      <div class="flex shrink-0 border-t border-ink/10">
        <div class="w-10 shrink-0"></div>
        <div id="weekMealsRow" class="grid grid-cols-7 flex-1 min-w-0"></div>
      </div>
    </div>
  `;
  const headerRow = document.getElementById('weekHeaderRow');
  const allDayRow = document.getElementById('weekAllDayRow');
  const timelineRow = document.getElementById('weekTimelineRow');
  const mealsRow = document.getElementById('weekMealsRow');

  days.forEach(d => {
    const dISO = isoDate(d);
    const isToday = dISO === todayISO;
    const allDayEvents = events.filter(e => e.date === dISO && !e.time && isEventVisibleAsCalendarEntry(e))
      .sort((a, b) => memberFilterSortWeight(a) - memberFilterSortWeight(b))
      .sort(minorSortWeight);
    const timedEvents = computeEventLayout(events.filter(e => e.date === dISO && isEventVisibleAsCalendarEntry(e)));

    // Header row
    const header = document.createElement('div');
    header.className = 'day-col px-2 pt-3 pb-2 text-center cursor-pointer hover:bg-pine/5 transition' + calWeekendCls(d);
    header.title = tk('cal.openDayView');
    header.innerHTML = `
      <div class="text-[11px] uppercase tracking-wide text-ink/40">${fmtDay(d)}</div>
      <div class="mt-1 inline-flex items-center justify-center w-8 h-8 rounded-full text-sm ${isToday ? 'bg-pine text-white' : 'text-ink/80'}">${d.getDate()}</div>
    `;
    header.addEventListener('click', () => jumpToDayView(dISO));
    headerRow.appendChild(header);

    // All-day
    const allDayCell = document.createElement('div');
    allDayCell.className = 'day-col px-2 py-1 flex flex-col gap-1 min-h-[8px]' + calWeekendCls(d);
    allDayCell.dataset.day = dISO; // the day of the cell (since 1.188.0: calendar pages of add-ons react to a tap on a day)
    allDayEvents.forEach(ev => {
      const chip = document.createElement('div');
      const minor = isMinorCalEvent(ev);
      chip.className = 'rounded-md px-1.5 py-1 text-[10px] text-ink truncate' + (minor ? ' cal-minor' : '') + (matchesActiveMemberFilter(ev) ? '' : ' opacity-30');
      const calColor1 = colorForCalendarEvent(ev);
      chip.style.backgroundColor = hexToRgba(calColor1, minor ? 0.16 : 0.26);
      chip.style.border = `1px solid ${hexToRgba(calColor1, minor ? 0.4 : 0.55)}`;
      chip.textContent = (minor ? '' : '📅 ') + ev.title;
      attachLongPress(chip, () => ev);
      allDayCell.appendChild(chip);
    });
    allDayRow.appendChild(allDayCell);

    // Timeline - the height adapts to the common weekly time window, no scrolling needed
    const timelineCell = document.createElement('div');
    timelineCell.className = 'day-col relative' + calWeekendCls(d);
    timelineCell.dataset.day = dISO;
    ctMark(timelineCell, dISO, rangeStart, rangeEnd, 'y'); // tap a free time, drag an event (js/calendartouch.js)
    timelineCell.style.backgroundImage = `repeating-linear-gradient(to bottom, rgba(37,35,31,0.06) 0, rgba(37,35,31,0.06) 1px, transparent 1px, transparent ${hourStepPercent}%)`;
    attachDayDropTarget(timelineCell, dISO);
    timedEvents.forEach(ev => {
      // Appointments that span a complete day without real time info (see expandMultiDaySpan)
      // should NOT be shrunk according to the (possibly shortened to 6-22 h) time-window scale -
      // they fill the column edge to edge from top to bottom. Only the time window around them is
      // shortened, the appointment bar itself stays visually unshortened.
      const top = ev.fullDayFiller ? 0 : Math.min(Math.max((ev.startMin - rangeStart) / rangeSpan * 100, 0), 100);
      const bottom = ev.fullDayFiller ? 100 : Math.min(Math.max((ev.endMin - rangeStart) / rangeSpan * 100, 0), 100);
      const block = document.createElement('div');
      block.className = 'absolute rounded-md px-1.5 py-1 text-[10px] leading-tight text-ink overflow-hidden fade-in' + (matchesActiveMemberFilter(ev) ? '' : ' opacity-30');
      block.style.top = top + '%';
      block.style.height = Math.max(bottom - top, 3) + '%';
      const calColor = colorForCalendarEvent(ev);
      block.style.backgroundColor = hexToRgba(calColor, ev._lvl % 2 === 1 ? 0.16 : 0.26);
      block.style.border = `1px solid ${hexToRgba(calColor, 0.55)}`;
      // stacked layout since 1.190.0 (js/timelayout.js)
      calStackApply(block, ev, 2, hexToRgba(calColor, ev._lvl % 2 === 1 ? 0.16 : 0.26), hexToRgba(calColor, 0.55));
      const assignedBar = assignedMembersBarHtml(ev);
      if (assignedBar) block.style.paddingLeft = '0.5rem';
      block.innerHTML = assignedBar + `<div class="cal-ev-txt font-medium truncate">${escapeHtml(ev.title)}</div>`;
      block.dataset.ctEv = '1';
      attachLongPress(block, () => ev);
      timelineCell.appendChild(block);
    });
    timelineRow.appendChild(timelineCell);

    // Meals (always visible, at the very bottom; blue bars, two visible, then scrolling – since 1.185.1)
    const mealsCell = document.createElement('div');
    mealsCell.className = 'day-col cal-meals-cell' + calWeekendCls(d);
    attachDayDropTarget(mealsCell, dISO);
    mealsCell.innerHTML = calMealsCellHtml(dISO, todayISO);
    mealsRow.appendChild(mealsCell);
  });

  calWireMeals(body);
  calStackTexts(timelineRow);
}

// List mode of the week view: the same Mon-Sun column layout as the timeline, but each
// column shows its appointments (all-day + timed together, sorted by time) as a simple
// list one below the other instead of positioned proportionally to time - just like the list mode of the
// day view, only all 7 days side by side instead of just one.
// Week view on the phone: seven columns would be too narrow - the days are listed one below the other
function renderWeekAgenda(days, todayISO) {
  const body = document.getElementById('calendarBody');
  body.innerHTML = `<div class="cal-agenda">${days.map(d => {
    const dISO = isoDate(d);
    const isToday = dISO === todayISO;
    const items = events.filter(e => e.date === dISO && isEventVisibleAsCalendarEntry(e))
      .sort(calListCompare);
    const meals = (calShowMeals() ? mealPlan : []).filter(p => p.date === dISO)
      .sort((a, b) => mealTypeRank(a.mealType) - mealTypeRank(b.mealType));
    const evHtml = items.map(ev => {
      const c = colorForCalendarEvent(ev);
      const t = (ev.fullDayFiller || !ev.time) ? tk('cal.allDay') : `${ev.time}${ev.endTime ? '–' + ev.endTime : ''}`;
      return `<div class="cal-agenda-ev${isMinorCalEvent(ev) ? ' cal-minor-ag' : ''}${matchesActiveMemberFilter(ev) ? '' : ' is-dim'}" data-ev="${escapeHtml(ev.id)}" style="border-left-color:${c};background:${hexToRgba(c, isMinorCalEvent(ev) ? 0.08 : 0.13)}">
        <span class="cal-agenda-time">${t}</span><span class="cal-agenda-title">${escapeHtml(ev.title)}</span></div>`;
    }).join('');
    const mealHtml = meals.map(p => {
      const recipe = p.recipeId ? recipes.find(r => r.id === p.recipeId) : null;
      const title = recipe ? recipe.title : (p.title || tk('common.untitled'));
      return `<div class="cal-agenda-meal" title="${mealTypeLabel(p.mealType, true)}">${mealTypeIcon(p.mealType)} ${escapeHtml(title)}</div>`;
    }).join('');
    return `<div class="cal-agenda-day${isToday ? ' is-today' : ''}${calWeekendCls(d)}" data-day="${dISO}">
      <button type="button" class="cal-agenda-head" data-open-day="${dISO}">
        <span class="cal-agenda-num">${d.getDate()}</span>
        <span class="cal-agenda-wd">${d.toLocaleDateString(sysLocale(), { weekday: 'long' })}<small>${d.toLocaleDateString(sysLocale(), { month: 'long', year: 'numeric' })}</small></span>
        ${isToday ? '<span class="cal-agenda-badge">' + tk('common.today') + '</span>' : ''}
      </button>
      <div class="cal-agenda-items">${evHtml || (mealHtml ? '' : '<p class="cal-agenda-empty">' + tk('cal.noEventsLabel') + '</p>')}${mealHtml}</div>
    </div>`;
  }).join('')}</div>`;
  body.querySelectorAll('[data-open-day]').forEach(btn => btn.addEventListener('click', () => jumpToDayView(btn.dataset.openDay)));
  body.querySelectorAll('[data-ev]').forEach(el => {
    const ev = events.find(x => x.id === el.dataset.ev);
    if (ev) attachLongPress(el, () => ev);
  });
  body.querySelectorAll('.cal-agenda-day').forEach(el => attachDayDropTarget(el, el.dataset.day));
}

function renderWeekListGrid(days, todayISO) {
  const body = document.getElementById('calendarBody');
  body.innerHTML = `
    <div class="flex flex-col flex-1 min-h-0">
      <div id="weekListHeaderRow" class="grid grid-cols-7 shrink-0 bg-paper/95 backdrop-blur z-20"></div>
      <div id="weekListBodyRow" class="grid grid-cols-7 flex-1 min-h-0"></div>
      <div id="weekListMealsRow" class="grid grid-cols-7 min-w-0 shrink-0 border-t border-ink/10"></div>
    </div>
  `;
  const headerRow = document.getElementById('weekListHeaderRow');
  const listBodyRow = document.getElementById('weekListBodyRow');
  const mealsRow = document.getElementById('weekListMealsRow');

  days.forEach(d => {
    const dISO = isoDate(d);
    const isToday = dISO === todayISO;
    const allDayEvents = events.filter(e => e.date === dISO && !e.time && isEventVisibleAsCalendarEntry(e))
      .sort((a, b) => memberFilterSortWeight(a) - memberFilterSortWeight(b));
    const dayEventsRaw = events.filter(e => e.date === dISO && isEventVisibleAsCalendarEntry(e));

    // Header row (identical to the timeline view)
    const header = document.createElement('div');
    header.className = 'day-col px-2 pt-3 pb-2 text-center cursor-pointer hover:bg-pine/5 transition' + calWeekendCls(d);
    header.title = tk('cal.openDayView');
    header.innerHTML = `
      <div class="text-[11px] uppercase tracking-wide text-ink/40">${fmtDay(d)}</div>
      <div class="mt-1 inline-flex items-center justify-center w-8 h-8 rounded-full text-sm ${isToday ? 'bg-pine text-white' : 'text-ink/80'}">${d.getDate()}</div>
    `;
    header.addEventListener('click', () => jumpToDayView(dISO));
    headerRow.appendChild(header);

    // List of this column: all-day + timed appointments together, sorted by time
    const listCell = document.createElement('div');
    listCell.className = 'day-col px-1.5 py-2 flex flex-col gap-1.5 overflow-y-auto min-h-0' + calWeekendCls(d);
    listCell.dataset.day = dISO;
    attachDayDropTarget(listCell, dISO);
    // dayEventsRaw already contains the all-day appointments - deduplicate via Set, otherwise they show up twice
    const allItems = [...new Set([...allDayEvents, ...dayEventsRaw])].sort(calListCompare);
    if (allItems.length === 0) {
      listCell.innerHTML = '<p class="text-[11px] text-ink/30 italic px-0.5">' + tk('cal.noEvents') + '</p>';
    }
    allItems.forEach(ev => {
      const calColor = colorForCalendarEvent(ev);
      const timeLabel = (ev.fullDayFiller || !ev.time) ? tk('cal.allDay') : `${ev.time}${ev.endTime ? '–' + ev.endTime : ''}`;
      const card = document.createElement('div');
      card.className = 'rounded-lg border overflow-hidden fade-in px-1.5 py-1' + (isMinorCalEvent(ev) ? ' cal-minor-wl' : '') + (matchesActiveMemberFilter(ev) ? '' : ' opacity-30');
      card.style.backgroundColor = hexToRgba(calColor, 0.16);
      card.style.borderColor = hexToRgba(calColor, 0.55);
      card.innerHTML = `
        <div class="text-[9px] text-ink/50 font-medium">${timeLabel}</div>
        <div class="text-[11px] font-head truncate text-ink leading-tight">${escapeHtml(ev.title)}</div>
      `;
      attachLongPress(card, () => ev);
      listCell.appendChild(card);
    });
    listBodyRow.appendChild(listCell);

    // Meals (always visible, at the very bottom; blue bars, two visible, then scrolling – since 1.185.1)
    const mealsCell = document.createElement('div');
    mealsCell.className = 'day-col cal-meals-cell' + calWeekendCls(d);
    attachDayDropTarget(mealsCell, dISO);
    mealsCell.innerHTML = calMealsCellHtml(dISO, todayISO);
    mealsRow.appendChild(mealsCell);
  });

  calWireMeals(body);
}

function jumpToDayView(dISO) {
  const d = new Date(dISO);
  dayOffset = Math.round((d - new Date(new Date().toDateString())) / 86400000);
  calendarMode = 'day';
  // on the calendar page of an add-on the day opens right there (since 1.188.0)
  if (calIsHostPage()) { renderCalendar(); } else { currentView = 'calendar'; setView('calendar'); }
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === 'day'));
}

// Builds the time labels for the left edge of the timeline (one per full hour
// within the visible time window), at the same percentage positions as the hour lines.
// Weekday names Monday to Sunday in the app language ('short' without a trailing dot, or 'narrow')
function calWeekdayLabels(width) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(2024, 0, 1 + i); // 1 January 2024 was a Monday
    let s;
    try { s = d.toLocaleDateString(sysLocale(), { weekday: width }); } catch (e) { s = ''; }
    out.push(s.replace(/\.$/, ''));
  }
  return out;
}

function buildHourGutterHtml(rangeStart, rangeEnd) {
  const rangeSpan = rangeEnd - rangeStart;
  if (rangeSpan <= 0) return '';
  const firstHour = Math.ceil(rangeStart / 60);
  const lastHour = Math.floor(rangeEnd / 60);
  let html = '';
  for (let h = firstHour; h <= lastHour; h++) {
    const pct = (h * 60 - rangeStart) / rangeSpan * 100;
    const label = String(h % 24).padStart(2, '0') + ':00';
    html += `<div class="absolute right-1 -translate-y-1/2 text-[10px] text-ink/40 whitespace-nowrap" style="top:${pct}%">${label}</div>`;
  }
  return html;
}

function renderDayView() {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const dISO = isoDate(d);
  // In the mobile overview "Essen" now has a section of its own (above the tasks) - the
  // meal area at the bottom of the calendar table is left out there to avoid duplicates.
  // In the appointments tab (also on mobile) it stays as usual.
  const showInlineMeals = !(isMobile() && currentView === 'overview') && calShowMeals();
  // Overview: the date is the heading of the tile and has the whole row (since 2.8.1)
  const periodLabelEl = document.getElementById('periodLabel');
  if (currentView === 'overview') {
    periodLabelEl.textContent = calOverviewDayLabel(d);
  } else if (isMobile()) {
    // Two lines instead of a too narrow one-line short form: "Sa. 19." on top, month centred below.
    const weekdayShort = d.toLocaleDateString(sysLocale(), { weekday: 'short' });
    const monthShort = d.toLocaleDateString(sysLocale(), { month: 'short' });
    periodLabelEl.classList.remove('truncate');
    periodLabelEl.innerHTML = `<span class="block leading-tight">${weekdayShort} ${d.getDate()}.</span><span class="block leading-tight">${monthShort}</span>`;
  } else {
    periodLabelEl.classList.add('truncate');
    periodLabelEl.textContent = d.toLocaleDateString(sysLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  const allDayEvents = events.filter(e => e.date === dISO && !e.time && isEventVisibleAsCalendarEntry(e))
    .sort((a, b) => memberFilterSortWeight(a) - memberFilterSortWeight(b))
    .sort(minorSortWeight);
  const dayEventsRaw = events.filter(e => e.date === dISO && isEventVisibleAsCalendarEntry(e));
  const timedEvents = computeEventLayout(dayEventsRaw);

  const { start: rangeStart, end: rangeEnd } = computeTimeRange(dayEventsRaw);
  const rangeSpan = rangeEnd - rangeStart;
  const hourStepPercent = (60 / rangeSpan) * 100;

  const body = document.getElementById('calendarBody');

  const mealsBlockHtml = showInlineMeals ? calMealsBlockHtml(dISO) : '';

  if (dayViewDisplayMode === 'rows' || dayViewDisplayMode === 'split') {
    // timeline (one row per person) or split view (one column per person), since 1.185.0 – js/calendarlanes.js
    body.innerHTML = `<div class="flex flex-col flex-1 min-h-0 w-full"><div id="dayLanesWrap" class="flex-1 min-h-0 flex flex-col"></div>${mealsBlockHtml}</div>`;
    clnRenderDay(document.getElementById('dayLanesWrap'), dISO, dayEventsRaw);
  } else if (dayViewDisplayMode === 'list') {
    const compactList = isCompactOverviewCalendarList();
    body.innerHTML = `
      <div class="flex flex-col w-full${compactList ? '' : ' flex-1 min-h-0'}">
        <div id="dayListWrap" class="${compactList ? '' : 'flex-1 min-h-0 overflow-y-auto '}px-4 py-3 flex flex-col gap-2"></div>
        ${mealsBlockHtml}
      </div>
    `;
    const listWrap = document.getElementById('dayListWrap');
    // dayEventsRaw already contains the all-day appointments - deduplicate via Set, otherwise they show up twice
    const allItems = [...new Set([...allDayEvents, ...dayEventsRaw])].sort(calListCompare);
    if (allItems.length === 0) {
      listWrap.innerHTML = '<p class="text-sm text-ink/30 italic px-1">' + tk('cal.noEvents') + '</p>';
    }
    allItems.forEach(ev => {
      const calColor = colorForCalendarEvent(ev);
      const timeLabel = (ev.fullDayFiller || !ev.time) ? tk('cal.allDay') : `${ev.time}${ev.endTime ? '–' + ev.endTime : ''}`;
      const assignedBar = assignedMembersBarHtml(ev);
      const card = document.createElement('div');
      card.className = 'rounded-xl border overflow-hidden fade-in flex relative' + (isMinorCalEvent(ev) ? ' cal-minor-card' : '') + (matchesActiveMemberFilter(ev) ? '' : ' opacity-30');
      card.style.backgroundColor = hexToRgba(calColor, 0.16);
      card.style.borderColor = hexToRgba(calColor, 0.55);
      card.innerHTML = `
        ${assignedBar}
        <div class="flex-1 min-w-0 px-3 py-2.5" style="${assignedBar ? 'padding-left:0.75rem' : ''}">
          <div class="text-[11px] text-ink/50 font-medium">${timeLabel}</div>
          <div class="font-head text-base truncate text-ink">${escapeHtml(ev.title)}</div>
          ${ev.location ? `<div class="text-xs text-ink/60 mt-0.5">📍 ${escapeHtml(ev.location)}</div>` : ''}
        </div>
      `;
      attachLongPress(card, () => ev);
      listWrap.appendChild(card);
    });
  } else {
  body.innerHTML = `
    <div class="flex flex-col flex-1 min-h-0 w-full">
      <div class="flex px-4 pt-3">
        <div class="w-10 shrink-0 pt-0.5"><div class="cal-allday-label text-ink/40">${tk('cal.allDay')}</div></div>
        <div id="dayAllDayWrap" class="flex-1 min-w-0 flex flex-col gap-1.5"></div>
      </div>
      <div class="flex-1 min-h-0 px-4 py-2 flex">
        <div id="dayHourGutter" class="relative w-10 shrink-0">${buildHourGutterHtml(rangeStart, rangeEnd)}</div>
        <div id="dayTimeline" class="relative flex-1 min-w-0" style="background-image: repeating-linear-gradient(to bottom, rgba(37,35,31,0.08) 0, rgba(37,35,31,0.08) 1px, transparent 1px, transparent ${hourStepPercent}%);"></div>
      </div>
      ${mealsBlockHtml}
    </div>
  `;

  const allDayWrap = document.getElementById('dayAllDayWrap');
  allDayEvents.forEach(ev => {
    const row = document.createElement('div');
    const minor = isMinorCalEvent(ev);
    row.className = 'rounded-lg px-3 py-2 text-sm text-ink fade-in' + (minor ? ' cal-minor-row' : '') + (matchesActiveMemberFilter(ev) ? '' : ' opacity-30');
    const calColor2 = colorForCalendarEvent(ev);
    row.style.backgroundColor = hexToRgba(calColor2, minor ? 0.16 : 0.26);
    row.style.border = `1px solid ${hexToRgba(calColor2, minor ? 0.4 : 0.55)}`;
    row.textContent = (minor ? '' : '📅 ') + ev.title;
    attachLongPress(row, () => ev);
    allDayWrap.appendChild(row);
  });

  const timeline = document.getElementById('dayTimeline');
  ctMark(timeline, dISO, rangeStart, rangeEnd, 'y'); // js/calendartouch.js
  attachDayDropTarget(timeline, dISO);
  if (timedEvents.length === 0 && allDayEvents.length === 0) {
    const hint = document.createElement('p');
    hint.className = 'absolute top-2 left-2 text-sm text-ink/30 italic';
    hint.textContent = tk('cal.noEvents');
    timeline.appendChild(hint);
  }
  timedEvents.forEach(ev => {
    const top = ev.fullDayFiller ? 0 : Math.min(Math.max((ev.startMin - rangeStart) / rangeSpan * 100, 0), 100);
    const bottom = ev.fullDayFiller ? 100 : Math.min(Math.max((ev.endMin - rangeStart) / rangeSpan * 100, 0), 100);
    const block = document.createElement('div');
    block.className = 'absolute rounded-lg px-2 py-1.5 text-xs text-ink overflow-hidden fade-in' + (matchesActiveMemberFilter(ev) ? '' : ' opacity-30');
    block.style.top = top + '%';
    block.style.height = Math.max(bottom - top, 3) + '%';
    const calColor = colorForCalendarEvent(ev);
    block.style.backgroundColor = hexToRgba(calColor, ev._lvl % 2 === 1 ? 0.16 : 0.26);
    block.style.border = `1px solid ${hexToRgba(calColor, 0.55)}`;
    // stacked layout since 1.190.0 (js/timelayout.js)
    calStackApply(block, ev, 4, hexToRgba(calColor, ev._lvl % 2 === 1 ? 0.16 : 0.26), hexToRgba(calColor, 0.55));
    const assignedBar = assignedMembersBarHtml(ev);
    if (assignedBar) block.style.paddingLeft = '0.75rem';
    block.innerHTML = assignedBar + `<div class="cal-ev-txt font-medium truncate">${escapeHtml(ev.title)}</div>`;
    block.dataset.ctEv = '1';
    attachLongPress(block, () => ev);
    timeline.appendChild(block);
  });
  calStackTexts(timeline);
  }

  if (showInlineMeals) {
    attachDayDropTarget(document.getElementById('dayMealsWrap'), dISO);
    document.getElementById('dayAddMealBtn').addEventListener('click', () => openMealModal(dISO, null));
  }
  calWireMeals(body);
}

function renderMonthGrid() {
  const base = new Date();
  base.setMonth(base.getMonth() + monthOffset);
  const year = base.getFullYear(), monthIndex = base.getMonth();
  document.getElementById('periodLabel').classList.add('truncate');
  document.getElementById('periodLabel').textContent = base.toLocaleDateString(sysLocale(), { month: 'long', year: 'numeric' });

  const todayISO = isoDate(new Date());
  // timeline / split view (since 1.187.0, js/calendarlanes.js): every day of the month, people as rows or columns
  if (dayViewDisplayMode === 'rows' || dayViewDisplayMode === 'split') {
    const n = new Date(year, monthIndex + 1, 0).getDate();
    clnRenderWeek([...Array(n)].map((_, i) => new Date(year, monthIndex, i + 1)), todayISO, { month: true });
    return;
  }
  const cells = monthGridDays(year, monthIndex);
  const weekdayLabels = calWeekdayLabels('short');
  const mobileMonth = isMobile();

  const body = document.getElementById('calendarBody');
  body.innerHTML = `
    <div class="grid grid-cols-7 text-center text-[11px] uppercase tracking-wide text-ink/40 px-2 pt-2">
      ${weekdayLabels.map(l => `<div class="py-1">${l}</div>`).join('')}
    </div>
    <div class="grid grid-cols-7 flex-1 gap-px bg-ink/10 px-2 pb-2 mt-1 rounded-lg overflow-hidden">
      ${cells.map(d => {
        const dISO = isoDate(d);
        const inMonth = d.getMonth() === monthIndex;
        const isToday = dISO === todayISO;
        const dayEvents = events.filter(e => e.date === dISO && isEventVisibleAsCalendarEntry(e))
          .sort(calListCompare);
        const shown = dayEvents.slice(0, mobileMonth ? 4 : 2);
        const more = dayEvents.length - shown.length;
        const hasMeals = calShowMeals() && mealPlan.some(p => p.date === dISO);
        return `<button class="month-cell text-left p-1.5 bg-paper hover:bg-pine/5 transition flex flex-col gap-1 min-h-[76px]${mobileMonth ? ' cal-month-cell-m' : ''}${calWeekendCls(d)} ${inMonth ? '' : 'opacity-35'}" data-day="${dISO}">
          <span class="text-xs flex items-center justify-between">
            <span class="${isToday ? 'inline-flex w-5 h-5 rounded-full bg-pine text-white items-center justify-center' : ''}">${d.getDate()}</span>
            ${hasMeals ? '<span title="' + tk('cal.mealPlanned') + '" class="inline-flex items-center justify-center w-4 h-4 rounded-full bg-mustard-50 shadow-sm shrink-0 leading-none">🍽</span>' : ''}
          </span>
          ${mobileMonth
            ? `<span class="cal-month-dots">${shown.map(ev => `<i${isMinorCalEvent(ev) ? ' class="minor"' : ''} style="background:${colorForCalendarEvent(ev)}${matchesActiveMemberFilter(ev) ? '' : ';opacity:.3'}"></i>`).join('')}${more > 0 ? `<em>+${more}</em>` : ''}</span>`
            : `${shown.map(ev => `<span class="block truncate text-[10px] rounded px-1 py-0.5 text-ink${isMinorCalEvent(ev) ? ' cal-minor' : ''}${matchesActiveMemberFilter(ev) ? '' : ' opacity-30'}" style="background:${hexToRgba(colorForCalendarEvent(ev), isMinorCalEvent(ev) ? 0.16 : 0.26)};border:1px solid ${hexToRgba(colorForCalendarEvent(ev), 0.55)}">${escapeHtml(ev.title)}</span>`).join('')}${more > 0 ? `<span class="text-[10px] text-ink/40">${tk('cal.lanes.more', { n: more })}</span>` : ''}`}
        </button>`;
      }).join('')}
    </div>
  `;
  body.querySelectorAll('.month-cell').forEach(btn => {
    btn.addEventListener('click', () => jumpToDayView(btn.dataset.day));
    attachDayDropTarget(btn, btn.dataset.day);
  });
}

// Marks of the add-ons for the year view (interface 9, "calendar.yearMarks"): { iso: { fill: [colours], dots: [colours] } }.
// Only colours #rrggbb are taken; at most 6 parts of the circle and 3 dots per day.
function calYearMarks(year) {
  const out = {};
  const ok = (c) => /^#[0-9a-fA-F]{6}$/.test(String(c || ''));
  let all = [];
  try { all = typeof paCallAll === 'function' ? paCallAll('calendar.yearMarks', year) : []; } catch (e) { all = []; }
  (all || []).forEach(m => {
    if (!m || typeof m !== 'object') return;
    Object.keys(m).forEach(iso => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !m[iso] || typeof m[iso] !== 'object') return;
      const o = out[iso] || (out[iso] = { fill: [], dots: [] });
      if (Array.isArray(m[iso].fill)) m[iso].fill.filter(ok).forEach(c => { if (o.fill.length < 6) o.fill.push(c); });
      if (Array.isArray(m[iso].dots)) m[iso].dots.filter(ok).forEach(c => { if (o.dots.length < 3) o.dots.push(c); });
    });
  });
  return out;
}
// one colour: plain; several: equal slices of a circle
function calPie(cols) {
  if (cols.length === 1) return cols[0];
  const step = 100 / cols.length;
  return 'conic-gradient(' + cols.map((c, i) => c + ' ' + (i * step).toFixed(2) + '% ' + ((i + 1) * step).toFixed(2) + '%').join(', ') + ')';
}
function renderYearGrid() {
  const base = new Date();
  base.setFullYear(base.getFullYear() + yearOffset);
  const year = base.getFullYear();
  document.getElementById('periodLabel').classList.add('truncate');
  document.getElementById('periodLabel').textContent = String(year);
  const todayISO = isoDate(new Date());
  const weekdayLabels = calWeekdayLabels('narrow');

  const body = document.getElementById('calendarBody');
  const marks = calYearMarks(year);
  const meals = calShowMeals();
  body.innerHTML = `<div class="${isMobile() ? 'grid grid-cols-2 gap-2 p-2' : currentView === 'overview' ? 'cal-year-ov' : 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-4'}">${
    [...Array(12)].map((_, monthIndex) => {
      const cells = monthGridDays(year, monthIndex);
      const monthLabel = new Date(year, monthIndex, 1).toLocaleDateString(sysLocale(), { month: 'long' });
      return `
        <div class="rounded-xl border border-ink/10 bg-white p-3">
          <button class="year-month-label font-head text-sm mb-2 hover:text-pine transition" data-month="${monthIndex}">${monthLabel}</button>
          <div class="grid grid-cols-7 gap-[2px] text-center text-[9px] text-ink/30 mb-1">
            ${weekdayLabels.map(l => `<div>${l}</div>`).join('')}
          </div>
          <div class="grid grid-cols-7 gap-[2px]">
            ${cells.map(d => {
              const dISO = isoDate(d);
              const inMonth = d.getMonth() === monthIndex;
              const isToday = dISO === todayISO;
              const hasItems = events.some(e => e.date === dISO) || (meals && mealPlan.some(p => p.date === dISO));
              const mk = inMonth ? marks[dISO] : null;
              if (mk && (mk.fill.length || mk.dots.length)) {
                // marks of an add-on (since 1.189.0): round background in the colours, dots under the number
                const fill = mk.fill.length ? `background:${calPie(mk.fill)};color:#fff;` : '';
                return `<button class="year-day cal-ymark text-[10px] w-full aspect-square grid place-items-center relative${mk.fill.length ? ' is-filled' : ''}${isToday ? ' is-today' : ''}" style="${fill}" data-day="${dISO}">
                  <span class="cal-ymark-n">${d.getDate()}</span>
                  ${mk.dots.length ? `<span class="cal-ydots">${mk.dots.map(c => `<i style="background:${c}"></i>`).join('')}</span>` : ''}
                </button>`;
              }
              return `<button class="year-day text-[10px] w-full aspect-square rounded grid place-items-center relative ${inMonth ? 'text-ink/70 hover:bg-pine/10' : 'text-ink/20'} ${isToday ? 'bg-pine text-white' : (inMonth ? calWeekendCls(d) : '')}" data-day="${dISO}">
                ${d.getDate()}
                ${hasItems && !isToday ? '<span class="absolute bottom-0.5 w-1 h-1 rounded-full bg-mustard"></span>' : ''}
              </button>`;
            }).join('')}
          </div>
        </div>
      `;
    }).join('')
  }</div>`;

  body.querySelectorAll('.year-day').forEach(btn => btn.addEventListener('click', () => {
    if (currentView === 'overview') { jumpToDayView(btn.dataset.day); return; } // like a day of the week or month
    const d = new Date(btn.dataset.day);
    dayOffset = Math.round((d - new Date(new Date().toDateString())) / 86400000);
    calendarMode = 'day';
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === 'day'));
    renderCalendar();
  }));
  body.querySelectorAll('.year-month-label').forEach(btn => btn.addEventListener('click', () => {
    const base2 = new Date(year, parseInt(btn.dataset.month, 10), 1);
    monthOffset = (base2.getFullYear() - new Date().getFullYear()) * 12 + (base2.getMonth() - new Date().getMonth());
    calendarMode = 'month';
    if (currentView === 'overview') calViewRemember('mode', 'month'); // a redraw of the tile goes back to the remembered view
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === 'month'));
    renderCalendar();
  }));
}

/* ---------- Last view per device (since 2.8.0) ---------- */
// The overview and the calendar page open with the view chosen last on this device: day/week/month/year (mode) and
// calendar/list/timeline/split (display). Per profile, in localStorage: { <profile id>: { overview: { mode, display }, calendar: { … } } }.
// Only the buttons write it – a day opened from the month, a link or the search does not change it.
const LS_CAL_VIEW = 'pinn.calendarView';
function calViewPlace() { return currentView === 'overview' ? 'overview' : 'calendar'; }
function calViewReadAll() {
  try { const all = JSON.parse(localStorage.getItem(LS_CAL_VIEW) || '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch (e) { return {}; }
}
function calViewProfile() { const u = currentUser(); return u && u.id ? String(u.id) : ''; }
function calViewRemember(what, value) {
  const id = calViewProfile();
  if (!id || (what === 'mode' && calIsHostPage())) return; // calendar page of an add-on: its own start view
  const all = calViewReadAll(), place = calViewPlace();
  const mine = all[id] && typeof all[id] === 'object' ? all[id] : (all[id] = {});
  mine[place] = Object.assign({}, mine[place], { [what]: value });
  try { localStorage.setItem(LS_CAL_VIEW, JSON.stringify(all)); } catch (e) { /* storage full or blocked */ }
}
function calViewMemory(place) {
  const mine = calViewReadAll()[calViewProfile()], m = (mine && mine[place]) || {};
  const phone = isMobile();
  const modes = CAL_PERIODS.map(x => x[0]);
  const dayFirst = phone || (place === 'overview' && isPortraitOrientation());
  // nothing remembered yet: the former setting, if it was meant for this page
  const scope = phone ? defaultViewScopeMobile : defaultViewScopeDesktop;
  const former = scope === 'both' || scope === place ? (phone ? defaultViewModeMobile : defaultViewModeDesktop) : 'timeline';
  return {
    mode: modes.includes(m.mode) ? m.mode : (dayFirst ? 'day' : 'week'),
    display: ['timeline', 'list', 'rows', 'split'].includes(m.display) ? m.display : former,
  };
}

/* ---------- Calendar mode toggle (week/month) ---------- */
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => calSetMode(btn.dataset.mode));
});
document.getElementById('calPeriodBtn').addEventListener('click', () => {
  const i = CAL_PERIODS.findIndex(x => x[0] === calendarMode);
  calSetMode(CAL_PERIODS[(i + 1) % CAL_PERIODS.length][0]);
});
document.getElementById('prevPeriod').addEventListener('click', () => {
  if (calendarMode === 'day') dayOffset--;
  else if (calHasLongViews() && calendarMode === 'month') monthOffset--;
  else if (calHasLongViews() && calendarMode === 'year') yearOffset--;
  else weekOffset--;
  renderCalendar();
  if (currentView === 'overview') renderRecipesForCurrentView();
});
document.getElementById('nextPeriod').addEventListener('click', () => {
  if (calendarMode === 'day') dayOffset++;
  else if (calHasLongViews() && calendarMode === 'month') monthOffset++;
  else if (calHasLongViews() && calendarMode === 'year') yearOffset++;
  else weekOffset++;
  renderCalendar();
  if (currentView === 'overview') renderRecipesForCurrentView();
});
document.getElementById('todayBtn').addEventListener('click', () => {
  weekOffset = 0; monthOffset = 0; dayOffset = 0; yearOffset = 0;
  renderCalendar();
  if (currentView === 'overview') renderRecipesForCurrentView();
});

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('calendarview');
