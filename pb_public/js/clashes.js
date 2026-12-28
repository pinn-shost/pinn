/* pinn. – Overlapping events and who brings/picks up (js/clashes.js, since 2.9.0)
   Classic script, no build step; loaded after js/events.js and js/members.js.
   - evClashes: checks an event before it is saved. Somebody it concerns is already busy at that time, the person who brings or
     picks up a child is busy, or no adult is free for it. A series is checked for its next EV_CLASH_DAYS dates.
   - The hint stands in the event window and follows every change; saving works all the same, but the first tap on "Save"
     points at the hint and the second one saves.
   - Bring / pick up: only offered while a child is chosen. Stored as readable lines in the notes of the event
     (js/textcore.js rides), so it also arrives in iCloud and Google; the server reminds the driver (pb_hooks/pinn-push.js). */

const EV_CLASH_DAYS = 12;
const EV_RIDE_MIN = 20;       // minutes a way takes around the start and the end
const EV_CLASH_MAX = 4;       // lines shown
let evRides = { bring: '', pickup: '' };   // member IDs in the open event window
let evClashSeen = '';         // the hint that was already shown when "Save" was tapped

/* ---------- people ---------- */
function rideIsChild(m) {
  if (!m) return false;
  if (memberIsChild(m) || isKidPageEnabled(m)) return true;
  const role = String(m.role || '').trim().toLowerCase();
  return !!role && tk('ride.childRoles').split(',').map(x => x.trim()).includes(role);
}
function rideAdults() { return members.filter(m => !rideIsChild(m)); }
function rideNeeded(ids) { return (ids || []).some(id => rideIsChild(memberById(id))) && rideAdults().length > 0; }
function rideMemberByName(name) {
  const n = String(name || '').toLowerCase();
  return n ? members.find(m => String(memberLabelRaw(m) || '').toLowerCase() === n || String(m.name || '').toLowerCase() === n) || null : null;
}
function ridesOfText(text) {
  const r = PINN_TEXTKERN.rides.parse(text);
  const b = rideMemberByName(r.bring), p = rideMemberByName(r.pickup);
  return { bring: b ? b.id : '', pickup: p ? p.id : '' };
}
// Notes as they are stored: text, who brings and picks up, whom it concerns
function evNotes(text, assigneeIds, rides) {
  const lines = [];
  const add = (kind) => { const m = rides && rides[kind] ? memberById(rides[kind]) : null; if (m) lines.push(PINN_TEXTKERN.rides.line(kind, tk('ride.' + kind), memberLabelRaw(m))); };
  add('bring');
  add('pickup');
  const names = (assigneeIds || []).map(id => memberLabelRaw(memberById(id))).filter(Boolean);
  if (names.length) lines.push(buildAssignLine(names));
  return [String(text || '').trim(), lines.join('\n')].filter(Boolean).join('\n\n');
}
// Form data of an event (parseRawEventForEdit) -> what the queue sends
function evPayload(p, calendarName) {
  return {
    title: p.title, calendarName: calendarName || p.calendarName || '', allDay: !!p.allDay,
    startDate: p.startDate, startTime: p.startTime || '', endDate: p.endDate || p.startDate, endTime: p.endTime || '',
    location: p.location || '', notes: evNotes(p.notes, p.assigneeIds, p.rides), url: p.url || '',
    repeat: p.repeat || 'none', repeatInterval: p.repeatInterval || 1, repeatEnd: p.repeatEnd || 'never', repeatCount: p.repeatCount || 1, repeatUntil: p.repeatUntil || '',
    alert: p.alert || 'none',
  };
}

/* ---------- checking ---------- */
function evMin(t) { return toMinutes(t); }
// Everybody an existing event keeps busy: { <member ID>: true } (drivers only around the start and the end)
function evBusy(ev, from, to) {
  if (!ev.time || ev.fullDayFiller || ev.pinnHoliday) return [];
  const s = evMin(ev.time), e = ev.endTime ? evMin(ev.endTime) : Math.min(s + 60, 1440);
  const end = e > s ? e : s + 15;
  const out = [];
  if (s < to && from < end) getAssignedMembersForEvent(ev).forEach(m => out.push(m.id));
  const r = ridesOfText(ev.description);
  if (r.bring && s - EV_RIDE_MIN < to && from < s + 5) out.push(r.bring);
  if (r.pickup && end - 5 < to && from < end + EV_RIDE_MIN) out.push(r.pickup);
  return out;
}
// payload: like evPayload; ownHref: the event itself while it is changed. -> [{ text }], the most important first
function evClashes(payload, ownHref) {
  if (!payload || payload.allDay || !payload.startDate || !payload.startTime) return [];
  let dates = [];
  try { dates = parseICS(buildLocalEventIcs(payload, 'clash', 'clash')); } catch (e) { return []; }
  const today = isoDate(new Date());
  dates = dates.filter(d => d.time && !d.fullDayFiller && d.date >= (payload.repeat && payload.repeat !== 'none' ? today : payload.startDate)).slice(0, EV_CLASH_DAYS);
  const whom = membersOfAssignLine(payload.notes);
  const rides = ridesOfText(payload.notes);
  const child = rideNeeded(whom.map(m => m.id));
  if (!whom.length && !rides.bring && !rides.pickup) return [];
  const wanted = new Set(dates.map(d => d.date));
  const byDay = new Map();
  events.forEach(e => { if (wanted.has(e.date) && e.pinnHref !== ownHref && isEventVisibleAsCalendarEntry(e)) { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); } });
  const out = [];
  const seen = new Set();
  const say = (key, text) => { if (!seen.has(key)) { seen.add(key); out.push({ text }); } };
  const day = (iso) => (dates.length > 1 ? new Date(iso + 'T00:00:00').toLocaleDateString(sysLocale(), { day: 'numeric', month: 'numeric' }) + ' · ' : '');
  const range = e => e.time + (e.endTime ? '–' + e.endTime : '');
  dates.forEach(d => {
    const s = evMin(d.time), en = d.endTime ? evMin(d.endTime) : s + 60;
    const end = en > s ? en : s + 15;
    const list = byDay.get(d.date) || [];
    whom.forEach(m => list.forEach(e => {
      if (evBusy(e, s, end).includes(m.id)) say('b' + m.id + e.title + e.time, day(d.date) + memberSelfTk(m, 'clash.busy', { title: e.title, time: range(e) }));
    }));
    [['bring', s - EV_RIDE_MIN, s + 5], ['pickup', end - 5, end + EV_RIDE_MIN]].forEach(([kind, from, to]) => {
      const driver = rides[kind] ? memberById(rides[kind]) : null;
      if (driver) {
        if (whom.some(m => m.id === driver.id)) return; // is there anyway
        const e = list.find(x => evBusy(x, from, to).includes(driver.id));
        if (e) say('r' + kind + e.title + e.time, day(d.date) + memberSelfTk(driver, 'clash.drive', { title: e.title, time: range(e) }));
      } else if (child) {
        const adults = rideAdults();
        if (whom.some(m => adults.includes(m))) return;
        const busy = new Set(list.flatMap(x => evBusy(x, from, to)));
        if (adults.every(a => busy.has(a.id))) say('n' + kind, day(d.date) + tk(kind === 'bring' ? 'clash.nobodyBrings' : 'clash.nobodyPicksUp'));
      }
    });
  });
  return out;
}
function evClashBox(box, list) {
  if (!box) return;
  box.classList.toggle('hidden', !list.length);
  box.replaceChildren();
  if (!list.length) return;
  const head = document.createElement('b');
  head.textContent = '⚠️ ' + tk('clash.title');
  box.append(head);
  list.slice(0, EV_CLASH_MAX).forEach(x => { const p = document.createElement('div'); p.textContent = x.text; box.append(p); });
  if (list.length > EV_CLASH_MAX) { const p = document.createElement('div'); p.textContent = '+' + (list.length - EV_CLASH_MAX); box.append(p); }
}

/* ---------- event window ---------- */
function evFormPayload() {
  const v = id => document.getElementById(id).value;
  return {
    title: v('eventTitleInput').trim(), calendarName: v('eventCalendarSelect'), allDay: document.getElementById('eventAllDay').checked,
    startDate: v('eventStartDate'), startTime: v('eventStartTime'), endDate: v('eventEndDate'), endTime: v('eventEndTime'),
    location: v('eventLocationInput').trim(), notes: evNotes(v('eventNotesInput'), pendingEventAssignees, rideNeeded(pendingEventAssignees) ? evRides : null), url: v('eventUrlInput').trim(),
    repeat: v('eventRepeatSelect'), repeatInterval: parseInt(v('eventRepeatInterval'), 10) || 1,
    repeatEnd: document.querySelector('input[name="repeatEnd"]:checked').value, repeatCount: parseInt(v('eventRepeatCount'), 10) || 1, repeatUntil: v('eventRepeatUntil'),
    alert: v('eventAlertSelect'),
  };
}
function evDrawRides() {
  const box = document.getElementById('eventRideBox');
  const on = rideNeeded(pendingEventAssignees);
  box.classList.toggle('hidden', !on);
  if (!on) return;
  ['bring', 'pickup'].forEach(kind => {
    const sel = document.getElementById(kind === 'bring' ? 'eventRideBring' : 'eventRidePickup');
    sel.replaceChildren(new Option('–', ''), ...rideAdults().map(m => new Option(memberLabel(m), m.id)));
    sel.value = memberById(evRides[kind]) ? evRides[kind] : '';
  });
}
let evCheckTimer = 0;
function evCheckSoon() {
  clearTimeout(evCheckTimer);
  evCheckTimer = setTimeout(() => {
    if (document.getElementById('addEventModal').classList.contains('hidden')) return;
    evClashBox(document.getElementById('eventClashBox'), evClashes(evFormPayload(), editingEventHref));
  }, 120);
}
// true = save now; false = the hint is new to the person, so the first tap only points at it
function evClashOk(payload) {
  const list = evClashes(payload, editingEventHref);
  const sig = list.map(x => x.text).join('|');
  if (!sig || sig === evClashSeen) return true;
  evClashSeen = sig;
  const box = document.getElementById('eventClashBox');
  evClashBox(box, list);
  document.getElementById('saveAddEvent').textContent = tk('clash.saveAnyway');
  box.classList.remove('is-new');
  void box.offsetWidth;
  box.classList.add('is-new');
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return false;
}
function evClashReset() { evClashSeen = ''; evClashBox(document.getElementById('eventClashBox'), []); }

document.getElementById('eventRideBring').addEventListener('change', (e) => { evRides.bring = e.target.value; });
document.getElementById('eventRidePickup').addEventListener('change', (e) => { evRides.pickup = e.target.value; });
document.getElementById('addEventFormPane').addEventListener('change', evCheckSoon);
document.getElementById('eventAssigneeChips').addEventListener('click', evCheckSoon);

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('clashes');
