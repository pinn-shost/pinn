/* pinn. – Calendar: tap a free time, drag an event (js/calendartouch.js, since 2.9.0)
   Classic script, no build step; loaded after js/calendarlanes.js and js/eventdetails.js.
   - A tap on a free spot of a time axis (day, week, timeline, split view) opens the event window with that time and, in the
     timeline and the split view, with the person of the lane.
   - Dragging moves an event to another time, another day (week) or another person (timeline, split view), in steps of 15
     minutes: with the mouse right away, with the finger after holding it for a moment (the details open, moving on drags).
     A moved event can be undone (js/undo.js).
   The drawing code marks every time axis with ctMark. Not draggable: series, events over several days, holidays, events of
   add-ons and of calendars that are read only or "View only"; for guests and with the child lock nothing. */

const CT_STEP = 15;
let ctDrag = null;        // { ev, el, ghost, box, min, dur, grab }
let ctNoClick = false;    // the click after a drag, a long press or a closed popover creates nothing

function ctMark(el, day, start, end, axis, lane) {
  if (!el) return;
  Object.assign(el.dataset, { ctDay: day, ctStart: String(start), ctEnd: String(end), ctAxis: axis });
  if (lane) el.dataset.ctLane = lane;
}
function ctFmt(min) { return pad2(Math.floor(min / 60)) + ':' + pad2(Math.round(min % 60)); }
function ctAllowed() {
  try { return !isCurrentUserGuest() && !childLockActive() && !calIsHostPage(); } catch (e) { return false; }
}
// minute of the day under a point of the axis; free: also beyond its ends (the axis only shows the hours that have events)
function ctMinute(box, x, y, free) {
  const r = box.getBoundingClientRect();
  const f = box.dataset.ctAxis === 'x' ? (x - r.left) / r.width : (y - r.top) / r.height;
  const a = Number(box.dataset.ctStart), b = Number(box.dataset.ctEnd);
  return a + (free ? f : Math.min(1, Math.max(0, f))) * (b - a);
}

/* ---------- tap ---------- */
function ctNewAt(day, min, lane) {
  const start = Math.min(Math.floor(min / 30) * 30, 23 * 60 + 30);
  const end = Math.min(start + 60, 23 * 60 + 55);
  openAddEventModal();
  if (document.getElementById('addEventModal').classList.contains('hidden')) return;
  fillEventForm({ startDate: day, startTime: ctFmt(start), endDate: day, endTime: ctFmt(end), assigneeIds: lane && memberById(lane) ? [lane] : [] });
  armModalSnapshot('addEventModal');
}
document.addEventListener('pointerdown', () => {
  ctNoClick = !document.getElementById('eventDetailPopover').classList.contains('hidden');
}, true);
document.getElementById('calendarBody').addEventListener('click', (e) => {
  if (ctNoClick || !ctAllowed()) return;
  if (e.target.closest('[data-ct-ev], [data-cln-ev], button, a, input')) return;
  const box = e.target.closest('[data-ct-start]');
  if (box) ctNewAt(box.dataset.ctDay, ctMinute(box, e.clientX, e.clientY), box.dataset.ctLane);
});

/* ---------- drag ---------- */
function ctCanDrag(ev, el) {
  if (!ev || !ev.pinnHref || ev.pinnHoliday || ev.pinnPending || ev.isRecurring || !ev.time || ev.fullDayFiller || !el.closest('[data-ct-start]') || !ctAllowed()) return false;
  if (pinnCalViewOnly(ev.pinnCalName)) return false;
  const cal = pinnCalByName(ev.pinnCalName);
  if (cal && cal.readOnly) return false;
  const r = calEventRange(ev);
  return r.from === r.to;
}
function ctBegin(ev, el, x, y) {
  const box = el.closest('[data-ct-start]');
  const s = toMinutes(ev.time);
  const e = ev.endTime ? toMinutes(ev.endTime) : s + 60;
  if (!document.getElementById('eventDetailPopover').classList.contains('hidden')) closeEventDetail();
  const ghost = document.createElement('div');
  ghost.className = 'ct-ghost';
  document.body.append(ghost);
  ctDrag = { ev, el, ghost, box, home: box, min: s, dur: Math.max(15, e - s), grab: ctMinute(box, x, y) - s };
  ctNoClick = true;
  el.classList.add('ct-moving');
  document.body.classList.add('ct-on');
  try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) { /* ignore */ }
  ctMove(x, y);
}
function ctMove(x, y) {
  const d = ctDrag;
  const under = document.elementsFromPoint(x, y).find(n => n.dataset && n.dataset.ctStart !== undefined);
  if (under) d.box = under;
  const min = Math.round((ctMinute(d.box, x, y, true) - d.grab) / CT_STEP) * CT_STEP;
  d.min = Math.max(0, Math.min(1440 - Math.min(d.dur, 1425), min));
  const box = d.box, r = box.getBoundingClientRect();
  const a = Number(box.dataset.ctStart), span = Number(box.dataset.ctEnd) - a;
  const p = Math.max(0, Math.min(0.94, (d.min - a) / span)), len = Math.min(1 - p, d.dur / span);
  const st = d.ghost.style;
  if (box.dataset.ctAxis === 'x') { st.left = r.left + p * r.width + 'px'; st.top = r.top + 4 + 'px'; st.width = Math.max(40, len * r.width) + 'px'; st.height = '34px'; }
  else { st.left = r.left + 'px'; st.top = r.top + p * r.height + 'px'; st.width = r.width + 'px'; st.height = Math.max(22, len * r.height) + 'px'; }
  const bits = [ctFmt(d.min) + '–' + ctFmt(Math.min(1439, d.min + d.dur))];
  if (box.dataset.ctDay !== d.ev.date) bits.unshift(new Date(box.dataset.ctDay + 'T00:00:00').toLocaleDateString(sysLocale(), { weekday: 'short' }));
  const lane = box.dataset.ctLane;
  if (lane && lane !== d.home.dataset.ctLane && memberById(lane)) bits.push(memberLabel(memberById(lane)));
  d.ghost.textContent = bits.join(' · ');
}
function ctStop() {
  if (!ctDrag) return null;
  const d = ctDrag;
  ctDrag = null;
  d.ghost.remove();
  d.el.classList.remove('ct-moving');
  document.body.classList.remove('ct-on');
  return d;
}
async function ctDrop() {
  const d = ctStop();
  if (!d) return;
  const ev = d.ev, day = d.box.dataset.ctDay;
  const from = d.home.dataset.ctLane || '', to = d.box.dataset.ctLane || '';
  const person = to && to !== from && memberById(to) ? to : '';
  if (d.min === toMinutes(ev.time) && day === ev.date && !person) return;
  let parsed;
  try { parsed = parseRawEventForEdit(await loadEventIcsForEdit(ev.pinnHref)); } catch (e) { finShowToast(tk('event.loadFailed', { error: e.message }), true); return; }
  const before = evPayload(parsed, ev.pinnCalName);
  const end = d.min + d.dur;
  const next = { ...parsed, startDate: day, startTime: ctFmt(d.min), endDate: end >= 1440 ? addDaysToDateStr(day, 1) : day, endTime: ctFmt(end % 1440) };
  if (person) next.assigneeIds = [...new Set([...parsed.assigneeIds.filter(id => id !== from), person])];
  const save = (payload, old) => {
    queueEventUpdate(ev.pinnHref, parsed.uid, { ...payload, ridesBefore: old.notes });
    rebuildEvents();
    renderCalendar();
    renderTasks();
    flushOutbox().then(() => notifyIfQueuedOffline());
  };
  const after = evPayload(next, ev.pinnCalName);
  save(after, before);
  const clash = evClashes(after, ev.pinnHref)[0];
  undoOffer(clash ? '⚠️ ' + clash.text : tk('cal.moved', { title: ev.title, time: after.startTime }), () => save(before, after));
}
// Called by attachLongPress (js/eventdetails.js) for every event drawn. opened: the finger was held, the details are open
function ctTryDrag(ev, el, e, opened) {
  if (ctDrag || !ctCanDrag(ev, el) || e.pointerType === 'mouse' || !opened) return false;
  ctBegin(ev, el, e.clientX, e.clientY);
  return true;
}
// Mouse: watched on the whole page, because a quick move leaves a small event before it gets any movement itself
let ctArmed = null;
function ctArm(getEvent, el, e, done) { ctArmed = e.pointerType === 'mouse' && e.button === 0 ? { getEvent, el, done, x: e.clientX, y: e.clientY } : null; }
document.addEventListener('pointermove', (e) => {
  const a = ctArmed;
  if (!a || ctDrag || (Math.abs(e.clientX - a.x) <= 5 && Math.abs(e.clientY - a.y) <= 5)) return;
  ctArmed = null;
  const ev = a.getEvent();
  if (e.buttons !== 1 || !ctCanDrag(ev, a.el)) return;
  a.done();
  ctBegin(ev, a.el, a.x, a.y);
});
document.addEventListener('pointermove', (e) => { if (ctDrag) { e.preventDefault(); ctMove(e.clientX, e.clientY); } }, { passive: false });
document.addEventListener('touchmove', (e) => { if (ctDrag || ctHeld) e.preventDefault(); }, { passive: false });
document.addEventListener('pointerup', () => { ctHeld = false; ctArmed = null; if (ctDrag) ctDrop(); });
document.addEventListener('pointercancel', () => { ctHeld = false; ctStop(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ctStop(); });
// the finger holds an event that can be dragged: the page must not start to scroll now
var ctHeld = false;
function ctHold(ev, el, e) { ctHeld = e.pointerType !== 'mouse' && ctCanDrag(ev, el); }

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('calendartouch');
