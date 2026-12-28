/* pinn. – Timeline and split view of the calendar (js/calendarlanes.js, since 1.185.0)
   Classic script, no build step: loaded right after js/calendarview.js (order in src/frame.html and pinn-setup.sh).
   Prefix cln… (functions, variables), CSS classes cln-* in css/calendarlanes.css.
   What it does: two more display modes of the calendar next to "calendar" ('timeline') and "list" ('list'):
   - 'rows'  = Timeline: one row per person, the time of day runs from left to right; a box "Now / Up next" on top
   - 'split' = Split view: one column per person, the time of day runs from top to bottom
   A red line marks the current time and moves along (both modes, only on today).
   Appointments without a person (holidays, waste, school, imported calendars) and appointments for everyone go to the lane
   "Everyone"; an appointment with several people appears in each of their lanes. The person chips filter the lanes.
   Day and week view on every device (the week on the phone since 2.8.1); since 1.187.0 also the
   month on every device (timeline: days side by side, split view: days one under the other); the year keeps its normal grid.
   The mode button (#dayListToggleBtn) cycles calendar → list → timeline → split view; every mode has its own icon and
   background colour (CLN_MODES). Core hooks: renderDayView / renderWeekGrid (js/calendarview.js) call clnRenderDay /
   clnRenderWeek, renderCalendar calls clnSyncModeBtn, setView (js/views.js) calls clnSyncModeBtn. */

// Display modes in the order of the mode button: [mode, emoji (line icon via SYM_MAP), text key]
const CLN_MODES = [
  ['timeline', '🗓', 'cal.view.calendar'],
  ['list', '📋', 'cal.view.list'],
  ['rows', '🛤', 'cal.view.rows'],
  ['split', '🎛', 'cal.view.split'],
];
const CLN_LANE_ALL = '__all__';
let clnScrollMem = { key: '', left: 0, top: 0 }; // scroll position of the last drawn lanes (kept across redraws of the same day)
let clnTimer = 0;

function clnIsLaneMode(mode) { return mode === 'rows' || mode === 'split'; }
function clnModeInfo(mode) { return CLN_MODES.find(x => x[0] === mode) || CLN_MODES[0]; }

// The mode button shows the CURRENT mode: own icon, own background colour (css), title "View: … – tap to switch"
function clnSyncModeBtn() {
  const btn = document.getElementById('dayListToggleBtn');
  if (!btn) return;
  if (!CLN_MODES.some(x => x[0] === dayViewDisplayMode)) dayViewDisplayMode = 'timeline';
  const info = clnModeInfo(dayViewDisplayMode);
  if (btn.dataset.clnMode !== info[0]) {
    btn.dataset.clnMode = info[0];
    btn.textContent = info[1];
  }
  const label = tk('cal.view.switch', { name: tk(info[2]) });
  btn.title = label;
  btn.setAttribute('aria-label', label);
}

function clnCycleMode() {
  const i = CLN_MODES.findIndex(x => x[0] === dayViewDisplayMode);
  dayViewDisplayMode = CLN_MODES[(i + 1) % CLN_MODES.length][0];
  calViewRemember('display', dayViewDisplayMode);
  clnSyncModeBtn();
  renderCalendar();
}

// ---------- Lanes: who is shown, which appointment belongs where ----------
function clnLaneMembers() {
  const all = Array.isArray(members) ? members : [];
  return activeMemberFilter.size ? all.filter(m => activeMemberFilter.has(m.id)) : all.slice();
}
// Lane ids of one appointment: the assigned people, or "everyone" (nobody assigned / all members assigned)
function clnLanesOf(ev, laneIds) {
  const assigned = getAssignedMembersForEvent(ev);
  const total = Array.isArray(members) ? members.length : 0;
  if (!assigned.length || (total > 1 && assigned.length >= total)) return [CLN_LANE_ALL];
  return assigned.map(m => m.id).filter(id => laneIds.has(id));
}
function clnIsAllDay(ev) { return !ev.time || !!ev.fullDayFiller; }

// Lanes for a set of appointments: [{ id, member, label, items: [...] }]; "everyone" first and only when it has something
function clnBuildLanes(list) {
  const ms = clnLaneMembers();
  const laneIds = new Set(ms.map(m => m.id));
  const lanes = [{ id: CLN_LANE_ALL, member: null, label: tk('tasks.everyone'), items: [] }]
    .concat(ms.map(m => ({ id: m.id, member: m, label: memberLabel(m), items: [] })));
  const byId = new Map(lanes.map(l => [l.id, l]));
  list.forEach(ev => clnLanesOf(ev, laneIds).forEach(id => { const l = byId.get(id); if (l) l.items.push(ev); }));
  if (!lanes[0].items.length && ms.length) lanes.shift();
  return lanes;
}

function clnAvatarHtml(lane, cls) {
  if (!lane.member) {
    const ico = (window.PINN_I18N && PINN_I18N.famIcon) ? PINN_I18N.famIcon() : '👪';
    return `<span class="cln-ava cln-ava-all ${cls || ''}">${escapeHtml(ico)}</span>`;
  }
  return `<span class="cln-ava ${cls || ''}" style="border-color:${escapeHtml(memberBorderColor(lane.member))}">${memberAvatarInnerHTML(lane.member)}</span>`;
}

function clnNowMin() { const n = new Date(); return n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60; }
function clnFmtMin(min) { const m = Math.round(min); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }

// Time window of the day: the appointments (like the calendar view), on today including the current time; full hours
function clnRange(dayEvents, isToday) {
  let { start, end } = computeTimeRange(dayEvents);
  if (isToday) {
    const now = clnNowMin();
    start = Math.min(start, now - 60);
    end = Math.max(end, now + 60);
  }
  start = Math.max(0, Math.floor(start / 60) * 60);
  end = Math.min(1440, Math.ceil(end / 60) * 60);
  if (end - start < 180) end = Math.min(1440, start + 180);
  if (end - start < 180) start = Math.max(0, end - 180);
  return { start, end };
}

function clnEventStyle(ev, strong) {
  const c = colorForCalendarEvent(ev);
  return `background:${hexToRgba(c, strong ? 0.3 : 0.2)};border-color:${hexToRgba(c, 0.6)}`;
}
function clnTimeLabel(ev) {
  return clnIsAllDay(ev) ? tk('cal.allDay') : `${ev.time}${ev.endTime ? '–' + ev.endTime : ''}`;
}

// Appointment blocks of one lane, laid out against overlaps (computeEventLayout gives the stacking level _lvl per cluster)
function clnTimedLayout(items) {
  const timed = computeEventLayout(items.filter(e => !clnIsAllDay(e)));
  const lanesUsed = timed.reduce((n, e) => Math.max(n, e._colCount || 1), 1);
  return { timed, lanesUsed };
}

// ---------- "Now / Up next" (timeline, only on today) ----------
function clnUpcoming() {
  const now = clnNowMin();
  const todayISO = isoDate(new Date());
  const ok = ev => isEventVisibleAsCalendarEntry(ev) && matchesActiveMemberFilter(ev) && ev.time && !ev.fullDayFiller;
  const endOf = ev => ev.endTime ? toMinutes(ev.endTime) : Math.min(toMinutes(ev.time) + 60, 1439);
  const running = events.filter(ev => ev.date === todayISO && ok(ev) && toMinutes(ev.time) <= now && endOf(ev) > now)
    .sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
  // the next start from now on, within two weeks; all appointments with that same start belong to it
  const limit = new Date(); limit.setDate(limit.getDate() + 14);
  const limitISO = isoDate(limit);
  const later = events.filter(ev => ok(ev) && ev.date >= todayISO && ev.date <= limitISO && (ev.date > todayISO || toMinutes(ev.time) > now))
    .sort((a, b) => (a.date === b.date ? toMinutes(a.time) - toMinutes(b.time) : (a.date < b.date ? -1 : 1)));
  const next = later.length ? later.filter(ev => ev.date === later[0].date && ev.time === later[0].time) : [];
  return { running, next, now, todayISO };
}

function clnRelative(ev, info) {
  let rtf = null;
  try { rtf = new Intl.RelativeTimeFormat(sysLocale(), { numeric: 'auto', style: 'short' }); } catch (e) { rtf = null; }
  if (ev.date === info.todayISO) {
    const diff = toMinutes(ev.time) - info.now;
    if (!rtf) return '';
    return diff < 60 ? rtf.format(Math.max(1, Math.round(diff)), 'minute') : rtf.format(Math.round(diff / 60), 'hour');
  }
  const d0 = new Date(info.todayISO + 'T00:00:00');
  const d1 = new Date(ev.date + 'T00:00:00');
  const days = Math.round((d1 - d0) / 86400000);
  const day = days <= 6 && rtf ? rtf.format(days, 'day')
    : d1.toLocaleDateString(sysLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
  return day;
}

function clnNextItemHtml(ev, kind, info) {
  const c = colorForCalendarEvent(ev);
  const people = getAssignedMembersForEvent(ev).slice(0, 3)
    .map(m => `<span class="cln-ava cln-ava-s" style="border-color:${escapeHtml(memberBorderColor(m))}">${memberAvatarInnerHTML(m)}</span>`).join('');
  const meta = kind === 'now'
    ? (ev.endTime ? tk('cal.lanes.until', { time: ev.endTime }) : ev.time)
    : `${escapeHtml(clnRelative(ev, info))} · ${ev.time}${ev.endTime ? '–' + ev.endTime : ''}`;
  return `<div class="cln-next-item" data-cln-ev="${escapeHtml(ev.id)}" style="border-left-color:${escapeHtml(c)};background:${hexToRgba(c, 0.12)}">
    <span class="cln-next-badge ${kind === 'now' ? 'is-now' : ''}">${tk(kind === 'now' ? 'cal.lanes.now' : 'cal.lanes.next')}</span>
    <span class="cln-next-main"><span class="cln-next-title">${escapeHtml(ev.title)}</span>
      <span class="cln-next-meta">${meta}${ev.location ? ' · 📍 ' + escapeHtml(ev.location) : ''}</span></span>
    ${people ? `<span class="cln-next-people">${people}</span>` : ''}
  </div>`;
}

// rows in the box (phone 2, tablet/PC 3); more appear as "+n more", so the timeline below stays on the screen
function clnNextMax() { return isMobile() ? 2 : 3; }
function clnNextBoxHtml() {
  const info = clnUpcoming();
  const all = info.running.map(ev => [ev, 'now']).concat(info.next.map(ev => [ev, 'next']));
  if (!all.length) return `<div class="cln-next cln-next-empty">${tk('cal.lanes.nothingLeft')}</div>`;
  const shown = all.slice(0, clnNextMax());
  const rest = all.length - shown.length;
  return `<div class="cln-next">${shown.map(x => clnNextItemHtml(x[0], x[1], info)).join('')}
    ${rest > 0 ? `<div class="cln-next-more">${tk('cal.lanes.more', { n: rest })}</div>` : ''}</div>`;
}
function clnNextSignature() {
  const info = clnUpcoming();
  return info.running.map(e => e.id).join(',') + '|' + info.next.map(e => e.id).join(',');
}
function clnWireNext(root) {
  root.querySelectorAll('[data-cln-ev]').forEach(el => {
    const ev = events.find(x => x.id === el.dataset.clnEv);
    if (ev) attachLongPress(el, () => ev);
  });
}

// ---------- All-day appointments: a strip above the lanes ----------
function clnAllDayStripHtml(list) {
  const items = list.filter(clnIsAllDay).sort(minorSortWeight);
  if (!items.length) return '';
  return `<div class="cln-allday"><span class="cln-allday-label">${tk('cal.allDay')}</span><div class="cln-allday-items">${items.map(ev => {
    const people = getAssignedMembersForEvent(ev).slice(0, 3)
      .map(m => `<i style="background:${escapeHtml(memberBorderColor(m) === 'transparent' ? '#9A9A92' : m.color)}"></i>`).join('');
    return `<span class="cln-allday-chip${isMinorCalEvent(ev) ? ' is-minor' : ''}" data-cln-ev="${escapeHtml(ev.id)}" style="${clnEventStyle(ev, false)}">${people ? `<span class="cln-dots">${people}</span>` : ''}${escapeHtml(ev.title)}</span>`;
  }).join('')}</div></div>`;
}

// Called by renderCalendar before the body is replaced
function clnSaveScroll(body) {
  const sc = body && body.querySelector('.cln-scroll');
  if (sc && sc.dataset.key) clnScrollMem = { key: sc.dataset.key, left: sc.scrollLeft, top: sc.scrollTop };
}
function clnRestoreScroll(sc, autoLeft, autoTop) {
  if (sc.dataset.key === clnScrollMem.key) { sc.scrollLeft = clnScrollMem.left; sc.scrollTop = clnScrollMem.top; return; }
  if (autoLeft != null) sc.scrollLeft = Math.max(0, autoLeft);
  if (autoTop != null) sc.scrollTop = Math.max(0, autoTop);
  clnScrollMem = { key: sc.dataset.key, left: sc.scrollLeft, top: sc.scrollTop };
}

function clnHourMarks(start, end) {
  const out = [];
  for (let h = Math.ceil(start / 60); h <= Math.floor(end / 60); h++) out.push(h);
  return out;
}

// ---------- Day: timeline (rows) and split view (columns) ----------
// wrap = the element of renderDayView that takes the lanes; dayEvents = all visible appointments of the day
function clnRenderDay(wrap, dISO, dayEvents) {
  const isToday = dISO === isoDate(new Date());
  const list = dayEvents.filter(isEventVisibleAsCalendarEntry);
  const lanes = clnBuildLanes(list);
  const { start, end } = clnRange(list.filter(e => !clnIsAllDay(e)), isToday);
  const span = end - start;
  const hours = clnHourMarks(start, end);
  const now = clnNowMin();
  const nowFrac = isToday && now >= start && now <= end ? (now - start) / span : -1;
  const mode = dayViewDisplayMode;
  const key = mode + ':' + dISO;
  let html = '';

  if (mode === 'rows') {
    const pxPerMin = isMobile() ? 1.6 : 1.2;
    // Every appointment of the timeline shows its whole title (since 1.185.1): the filled bar ends where the appointment
    // ends, a frame in the same colour runs on around the rest of the text. Rows inside a lane are laid out after drawing
    // (clnLayoutRows), when the real width of every text is known.
    const rowsHtml = lanes.map(lane => {
      const timed = lane.items.filter(e => !clnIsAllDay(e)).map(ev => {
        const st = toMinutes(ev.time);
        const en = ev.endTime ? toMinutes(ev.endTime) : st + 60;
        return { ev, st, en: en > st ? en : st + 30 };
      }).sort((a, b) => a.st - b.st || b.en - a.en);
      const blocks = timed.map(({ ev, st, en }) => {
        const c = colorForCalendarEvent(ev);
        const l = Math.max(0, (st - start) / span * 100);
        const r = Math.min(100, (en - start) / span * 100);
        const w = Math.max(r - l, 0.8);
        return `<div class="cln-ev-bar" data-bar="${escapeHtml(ev.id)}" style="left:${l}%;width:calc(${w}% - 2px);background:${hexToRgba(c, 0.3)}"></div>
          <div class="cln-ev" data-cln-ev="${escapeHtml(ev.id)}" title="${escapeHtml(ev.title + ' · ' + clnTimeLabel(ev))}"
          style="left:${l}%;min-width:calc(${w}% - 2px);border-color:${hexToRgba(c, 0.65)}">
          <span class="cln-ev-time">${ev.time}</span><span class="cln-ev-t">${escapeHtml(ev.title)}</span></div>`;
      }).join('');
      return `<div class="cln-row" data-lane="${escapeHtml(lane.id)}">
        <div class="cln-name">${clnAvatarHtml(lane)}<span class="cln-name-t">${escapeHtml(lane.label)}</span></div>
        <div class="cln-track" style="height:48px">${blocks}</div></div>`;
    }).join('');
    // labels and lines only between the edges (a label on an edge would stick out of the axis)
    const inner = hours.filter(h => h * 60 > start && h * 60 < end);
    const axis = inner.map(h => `<span class="cln-hour" style="left:${(h * 60 - start) / span * 100}%">${String(h % 24).padStart(2, '0')}</span>`).join('');
    const grid = inner.map(h => `<i style="left:${(h * 60 - start) / span * 100}%"></i>`).join('');
    html = `<div class="cln-root cln-rows" data-day="${dISO}" data-today="${isToday ? 1 : 0}" data-start="${start}" data-end="${end}">
      ${isToday ? `<div class="cln-next-wrap" data-sig="${escapeHtml(clnNextSignature())}">${clnNextBoxHtml()}</div>` : ''}
      ${clnAllDayStripHtml(list)}
      <div class="cln-scroll" data-key="${escapeHtml(key)}">
        <div class="cln-grid" style="min-width:calc(var(--cln-name) + ${Math.round(span * pxPerMin)}px)">
          <div class="cln-axis"><div class="cln-name cln-name-head"></div><div class="cln-axis-track">${axis}<span class="cln-now-t${nowFrac < 0 ? ' hidden' : ''}" style="left:${Math.max(nowFrac, 0) * 100}%">${clnFmtMin(now)}</span></div></div>
          <div class="cln-body">
            <div class="cln-lines">${grid}</div>
            ${rowsHtml}
            <div class="cln-now${nowFrac < 0 ? ' hidden' : ''}" style="left:calc(var(--cln-name) + (100% - var(--cln-name)) * ${Math.max(nowFrac, 0)})"></div>
          </div>
        </div>
      </div>
    </div>`;
  } else {
    const minCol = isMobile() ? 84 : 150; // phone: four people fit next to each other
    const cols = lanes.map(lane => {
      const { timed } = clnTimedLayout(lane.items);
      const blocks = timed.map(ev => {
        const t = Math.max(0, (ev.startMin - start) / span * 100);
        const b = Math.min(100, (ev.endMin - start) / span * 100);
        const c = colorForCalendarEvent(ev);
        const strong = (ev._lvl || 0) % 2 === 0;
        // stacked layout since 1.190.0 (js/timelayout.js)
        return `<div class="cln-ev cln-ev-v${ev._lvl ? ' cal-stack' : ''}" data-cln-ev="${escapeHtml(ev.id)}" ${calStackAttrs(ev)} title="${escapeHtml(ev.title + ' · ' + clnTimeLabel(ev))}"
          style="top:${t}%;height:${Math.max(b - t, 2.5)}%;${calStackCss(ev, 3, hexToRgba(c, strong ? 0.3 : 0.2), hexToRgba(c, 0.6))}${clnEventStyle(ev, strong)}">
          <span class="cln-ev-t cal-ev-txt">${escapeHtml(ev.title)}</span><span class="cln-ev-time cal-ev-txt">${clnTimeLabel(ev)}</span></div>`;
      }).join('');
      return `<div class="cln-col" data-lane="${escapeHtml(lane.id)}">${blocks}</div>`;
    }).join('');
    const heads = lanes.map(lane => `<div class="cln-colhead">${clnAvatarHtml(lane)}<span class="cln-name-t">${escapeHtml(lane.label)}</span></div>`).join('');
    const allDayCells = lanes.map(lane => {
      const ad = lane.items.filter(clnIsAllDay);
      return `<div class="cln-colday">${ad.map(ev => `<span class="cln-allday-chip${isMinorCalEvent(ev) ? ' is-minor' : ''}" data-cln-ev="${escapeHtml(ev.id)}" style="${clnEventStyle(ev, false)}">${escapeHtml(ev.title)}</span>`).join('')}</div>`;
    }).join('');
    const hasAllDay = list.some(clnIsAllDay);
    const gutter = hours.map(h => `<span class="cln-hour" style="top:${(h * 60 - start) / span * 100}%">${String(h % 24).padStart(2, '0')}:00</span>`).join('');
    const grid = hours.map(h => `<i style="top:${(h * 60 - start) / span * 100}%"></i>`).join('');
    html = `<div class="cln-root cln-split" data-day="${dISO}" data-today="${isToday ? 1 : 0}" data-start="${start}" data-end="${end}">
      <div class="cln-scroll" data-key="${escapeHtml(key)}">
        <div class="cln-sgrid" style="--cln-cols:${lanes.length};min-width:calc(var(--cln-gutter) + ${lanes.length * minCol}px)">
          <div class="cln-shead"><div class="cln-gutter-head"></div>${heads}</div>
          ${hasAllDay ? `<div class="cln-sday" title="${escapeHtml(tk('cal.allDay'))}"><div class="cln-gutter-head"></div>${allDayCells}</div>` : ''}
          <div class="cln-sbody" style="min-height:${Math.round(span / 60 * 44)}px">
            <div class="cln-gutter"><div class="cln-gutter-in">${gutter}<span class="cln-now-t${nowFrac < 0 ? ' hidden' : ''}" style="top:${Math.max(nowFrac, 0) * 100}%">${clnFmtMin(now)}</span></div></div>
            <div class="cln-cols"><div class="cln-lines">${grid}</div>${cols}
              <div class="cln-now${nowFrac < 0 ? ' hidden' : ''}" style="top:${Math.max(nowFrac, 0) * 100}%"></div>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }

  wrap.innerHTML = html;
  const root = wrap.querySelector('.cln-root');
  // tap a free time, drag an event (js/calendartouch.js, since 2.9.0)
  root.querySelectorAll('.cln-row').forEach(r => ctMark(r.querySelector('.cln-track'), dISO, start, end, 'x', r.dataset.lane));
  root.querySelectorAll('.cln-col').forEach(c => ctMark(c, dISO, start, end, 'y', c.dataset.lane));
  if (mode === 'rows') clnLayoutRows(root);
  else calStackTexts(root);
  clnWireNext(root);
  attachDayDropTarget(root.querySelector('.cln-scroll'), dISO);
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'cln-empty';
    p.textContent = tk('cal.noEvents');
    root.querySelector('.cln-scroll').prepend(p);
  }
  const sc = root.querySelector('.cln-scroll');
  let autoLeft = null;
  if (mode === 'rows' && nowFrac >= 0) {
    const nameW = (root.querySelector('.cln-name') || {}).offsetWidth || 0;
    const trackW = sc.scrollWidth - nameW;
    autoLeft = nameW + trackW * nowFrac - (sc.clientWidth - nameW) / 3 - nameW;
  }
  clnRestoreScroll(sc, autoLeft, null);
  clnStartTimer();
}

// Lays out the appointments of every timeline row by their VISIBLE width (bar or text, whichever is longer): a text that
// runs past its end time pushes a following appointment into the next line, so nothing covers anything. Runs again when
// the width of the timeline changes.
const CLN_LINE = 26;
function clnLayoutRows(root) {
  if (!root) return;
  root.querySelectorAll('.cln-track').forEach(track => {
    const labels = Array.from(track.querySelectorAll('.cln-ev'));
    const ends = [];
    labels.sort((a, b) => a.offsetLeft - b.offsetLeft).forEach(el => {
      const left = el.offsetLeft;
      const right = left + el.offsetWidth + 4;
      let line = ends.findIndex(e => e <= left);
      if (line < 0) { line = ends.length; ends.push(right); } else ends[line] = right;
      const top = 5 + line * CLN_LINE;
      el.style.top = top + 'px';
      const bar = track.querySelector('[data-bar="' + CSS.escape(el.dataset.clnEv) + '"]');
      if (bar) bar.style.top = top + 'px';
    });
    track.style.height = Math.max(48, ends.length * CLN_LINE + 10) + 'px';
  });
  if (!root.__clnRo && typeof ResizeObserver === 'function') {
    let w = 0;
    root.__clnRo = new ResizeObserver(entries => {
      const nw = Math.round(entries[0].contentRect.width);
      if (w && nw !== w) clnLayoutRows(root);
      w = nw;
    });
    const grid = root.querySelector('.cln-grid');
    if (grid) root.__clnRo.observe(grid);
  }
}

// ---------- Week: people × days, the appointments of a cell as a short list ----------
function clnCellHtml(items) {
  if (!items.length) return '';
  return items.sort(calListCompare).map(ev => `<div class="cln-chip${isMinorCalEvent(ev) ? ' is-minor' : ''}${clnIsAllDay(ev) ? ' is-allday' : ''}" data-cln-ev="${escapeHtml(ev.id)}" style="${clnEventStyle(ev, false)}">
    <span class="cln-chip-time">${clnIsAllDay(ev) ? tk('cal.allDay') : ev.time}</span><span class="cln-chip-t">${escapeHtml(ev.title)}</span></div>`).join('');
}

// Week (since 1.185.0) and month (since 1.187.0) of the timeline / split view. Rows are "auto" tracks: the grid stretches
// them to fill the calendar down to the bottom, a busy row grows on its own without making every other row as tall (1fr rows did).
// Month: the timeline puts the days next to each other (scroll sideways), the split view one under the other (scroll down);
// both scroll to today when the month is opened.
function clnRenderWeek(days, todayISO, opts) {
  opts = opts || {};
  const month = !!opts.month;
  const body = document.getElementById('calendarBody');
  const isos = days.map(isoDate);
  const isoSet = new Set(isos);
  const list = events.filter(e => isoSet.has(e.date) && isEventVisibleAsCalendarEntry(e));
  const lanes = clnBuildLanes(list);
  const loc = sysLocale();
  const dayHead = (d, iso) => {
    const we = d.getDay() === 0 || d.getDay() === 6;
    return `<button type="button" class="cln-dayhead${iso === todayISO ? ' is-today' : ''}${month && we ? ' is-weekend' : ''}${calWeekendCls(d)}" data-open-day="${iso}" title="${escapeHtml(tk('cal.openDayView'))}">
    <span class="cln-dayhead-wd">${d.toLocaleDateString(loc, { weekday: 'short' }).replace(/\.$/, '')}</span><span class="cln-dayhead-n">${d.getDate()}</span></button>`;
  };
  // meals (since 1.185.1): last row (timeline) or last column (split view), the same blue bars as the other views
  const mealHead = `<div class="cln-wname cln-wmeal-head"><span class="cln-ava cln-ava-all">🍽</span><span class="cln-name-t">${escapeHtml(tk('cal.meals'))}</span></div>`;
  const laneHead = lane => `<div class="cln-wname">${clnAvatarHtml(lane)}<span class="cln-name-t">${escapeHtml(lane.label)}</span></div>`;
  const cellCls = iso => 'cln-wcell' + (iso === todayISO ? ' is-today' : '') + calWeekendCls(days[isos.indexOf(iso)]);
  const meals = typeof calShowMeals !== 'function' || calShowMeals(); // not on the calendar page of an add-on (since 1.188.0)
  const n = days.length;
  let html;
  if (dayViewDisplayMode === 'rows') {
    // rows = people, columns = days
    const colMin = month ? '6.5rem' : '7.5rem';
    // min-width: the grid itself is as wide as its columns, so the sticky names stay on the left while scrolling sideways
    html = `<div class="cln-week cln-week-rows${month ? ' cln-month' : ''}" style="min-width:calc(var(--cln-name) + ${n} * ${colMin});grid-template-columns:var(--cln-name) repeat(${n}, minmax(${colMin}, 1fr));grid-template-rows:max-content repeat(${lanes.length}, minmax(3.2rem, auto))${meals ? ' max-content' : ''}">
      <div class="cln-wcorner"></div>${days.map((d, i) => dayHead(d, isos[i])).join('')}
      ${lanes.map(lane => laneHead(lane) + isos.map(iso => `<div class="${cellCls(iso)}" data-cell-day="${iso}">${clnCellHtml(lane.items.filter(e => e.date === iso))}</div>`).join('')).join('')}
      ${meals ? mealHead + isos.map(iso => `<div class="${cellCls(iso)} cln-wmeal cal-meals-cell" data-meal-day="${iso}">${calMealsCellHtml(iso, todayISO)}</div>`).join('') : ''}
    </div>`;
  } else {
    // split = people as columns, days as rows
    const colMin = isMobile() ? '4.6rem' : '9rem';
    const colW = 'minmax(' + colMin + ', 1fr)';
    const gutter = isMobile() ? '2.6rem' : '4.5rem';
    html = `<div class="cln-week cln-week-split${month ? ' cln-month' : ''}" style="min-width:calc(${gutter} + ${lanes.length + (meals ? 1 : 0)} * ${colMin});grid-template-columns:${gutter} repeat(${lanes.length}, ${colW})${meals ? ' ' + colW : ''};grid-template-rows:max-content repeat(${n}, minmax(3.2rem, auto))">
      <div class="cln-wcorner"></div>${lanes.map(laneHead).join('')}${meals ? mealHead : ''}
      ${days.map((d, i) => dayHead(d, isos[i]) + lanes.map(lane => `<div class="${cellCls(isos[i])}" data-cell-day="${isos[i]}">${clnCellHtml(lane.items.filter(e => e.date === isos[i]))}</div>`).join('')
        + (meals ? `<div class="${cellCls(isos[i])} cln-wmeal cal-meals-cell" data-meal-day="${isos[i]}">${calMealsCellHtml(isos[i], todayISO)}</div>` : '')).join('')}
    </div>`;
  }
  body.innerHTML = `<div class="cln-root cln-weekwrap${month ? ' cln-monthwrap' : ''}"><div class="cln-scroll">${html}</div></div>`;
  // a day heading opens that day in the same mode (jumpToDayView → setView would apply the default view)
  body.querySelectorAll('[data-open-day]').forEach(btn => btn.addEventListener('click', () => {
    const mode = dayViewDisplayMode;
    jumpToDayView(btn.dataset.openDay);
    if (dayViewDisplayMode !== mode) { dayViewDisplayMode = mode; renderCalendar(); }
  }));
  clnWireNext(body);
  body.querySelectorAll('.cln-dayhead').forEach(el => attachDayDropTarget(el, el.dataset.openDay));
  body.querySelectorAll('[data-meal-day]').forEach(el => attachDayDropTarget(el, el.dataset.mealDay));
  calWireMeals(body);
  if (month || isMobile()) clnMonthScroll(body, todayISO, isos); // the week too where it does not fit (phone)
}

// Month (and week on the phone): back to the place of the last drawing of the same days; otherwise today (or the first day) at the start
function clnMonthScroll(body, todayISO, isos) {
  const sc = body.querySelector('.cln-scroll');
  if (!sc) return;
  const key = 'days:' + isos.length + ':' + dayViewDisplayMode + ':' + isos[0];
  if (clnScrollMem.key === key) {
    sc.scrollLeft = clnScrollMem.left;
    sc.scrollTop = clnScrollMem.top;
  } else {
    const target = isos.includes(todayISO) ? todayISO : isos[0];
    const head = sc.querySelector('.cln-dayhead[data-open-day="' + target + '"]');
    if (head && dayViewDisplayMode === 'rows') {
      const nameW = (sc.querySelector('.cln-wcorner') || {}).offsetWidth || 0;
      sc.scrollLeft = Math.max(0, head.offsetLeft - nameW - 8);
    } else if (head) {
      const top = (sc.querySelector('.cln-wname') || {}).offsetHeight || 0;
      sc.scrollTop = Math.max(0, head.offsetTop - top - 4);
    }
  }
  clnScrollMem = { key, left: sc.scrollLeft, top: sc.scrollTop };
  sc.dataset.key = key;   // clnSaveScroll (renderCalendar) keeps the place across redraws of the same month
}

// ---------- The line of the current time moves along; the box "Now / Up next" follows ----------
function clnTick() {
  if (document.hidden) return;
  const root = document.querySelector('#calendarBody .cln-root[data-today]');
  if (!root || !clnIsLaneMode(dayViewDisplayMode)) return;
  const todayISO = isoDate(new Date());
  // midnight: the day shown as "today" is over → redraw (shows the new day while the offset is 0)
  if (root.dataset.today === '1' && root.dataset.day !== todayISO) { renderCalendar(); return; }
  if (root.dataset.today !== '1') return;
  const start = Number(root.dataset.start), end = Number(root.dataset.end);
  const now = clnNowMin();
  if (now > end || now < start) { renderCalendar(); return; }
  const frac = (now - start) / (end - start);
  const rows = root.classList.contains('cln-rows');
  const line = root.querySelector('.cln-now');
  if (line) {
    if (rows) line.style.left = `calc(var(--cln-name) + (100% - var(--cln-name)) * ${frac})`;
    else line.style.top = (frac * 100) + '%';
    line.classList.remove('hidden');
  }
  const label = root.querySelector('.cln-now-t');
  if (label) {
    if (rows) label.style.left = (frac * 100) + '%';
    else label.style.top = (frac * 100) + '%';
    label.textContent = clnFmtMin(now);
    label.classList.remove('hidden');
  }
  const box = root.querySelector('.cln-next-wrap');
  if (box) {
    const sig = clnNextSignature();
    if (box.dataset.sig !== sig) {
      box.dataset.sig = sig;
      box.innerHTML = clnNextBoxHtml();
      clnWireNext(box);
    }
  }
}
function clnStartTimer() {
  if (clnTimer) return;
  clnTimer = setInterval(clnTick, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) clnTick(); });
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('calendarlanes');
