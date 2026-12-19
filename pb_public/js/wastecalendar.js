/* pinn. – Waste calendar (js/wastecalendar.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the waste calendar of the family (loadWaste, wasteApply, cache, wasteKindColor) and wasteCalendarEvents, which adds
   the collection dates to the calendar as read-only entries. The settings page is in js/settings.js. */

/* ---------- Waste calendar (Settings → Calendar, pb_hooks/waste.pb.js) ----------
   Exactly one waste calendar per family on the server. On the device it is only cached (offline);
   it is requested with the known state – if unchanged, the server only sends a short answer. */
var LS_WASTE = 'pinn.waste';              // { family, revision, calendar, events, canEdit, ai } (until 2.0.0 German keys, still read)
var wasteData = null;                     // { calendar: { source, kinds, hidden, show, count, until, … }, events: [{ d, t }], revision }
var wasteCanEdit = false;
var wasteAi = false;
var wasteServerMissing = false;
var wasteLoading = false;
var wasteSig = '';
var wasteList = [];
// Device cache of a version before 2.0.0 (German keys, source kind "datei") -> English
function wasteCacheNew(c) {
  if (!c || typeof c !== 'object' || c.family !== undefined || c.familie === undefined) return c;
  const K = window.PINN_API_KEYS;
  const cal = c.kalender && K ? K.deepNew(c.kalender) : (c.kalender || null);
  if (cal && cal.source && cal.source.kind === 'datei') cal.source.kind = 'file';
  return { family: c.familie, revision: c.stand || 0, calendar: cal, events: Array.isArray(c.termine) ? c.termine : [], canEdit: !!c.darf, ai: !!c.ki };
}
function wasteLoadCache(familyId) {
  wasteData = null;
  wasteSig = '';
  if (!familyId) return;
  try {
    const c = wasteCacheNew(JSON.parse(localStorage.getItem(LS_WASTE) || 'null'));
    if (c && c.family === familyId) {
      wasteData = c.calendar ? { calendar: c.calendar, events: Array.isArray(c.events) ? c.events : [], revision: c.revision || 0 } : null;
      wasteCanEdit = !!c.canEdit;
      wasteAi = !!c.ai;
    }
  } catch (e) { /* broken cache */ }
}
function wasteWriteCache(familyId) {
  try {
    localStorage.setItem(LS_WASTE, JSON.stringify({
      family: familyId, revision: wasteData ? wasteData.revision : 0,
      calendar: wasteData ? wasteData.calendar : null, events: wasteData ? wasteData.events : [],
      canEdit: wasteCanEdit, ai: wasteAi,
    }));
  } catch (e) { /* full */ }
}
function wasteKindColor(name) {
  const a = wasteData && wasteData.calendar && Array.isArray(wasteData.calendar.kinds) ? wasteData.calendar.kinds.find(x => x.name === name) : null;
  return (a && a.color) || '#7A6F5A';
}
// Additional calendar entries (read only): collection dates
function wasteCalendarEvents() {
  if (!wasteData || !wasteData.calendar || wasteData.calendar.show === false) return [];
  const k = wasteData.calendar;
  const hidden = Array.isArray(k.hidden) ? k.hidden : [];
  const sig = (wasteData.revision || 0) + '|' + hidden.join(',') + '|' + (wasteData.events || []).length;
  if (sig === wasteSig) return wasteList;
  const source = k.source && k.source.provider ? ' · ' + k.source.provider : '';
  const out = [];
  (wasteData.events || []).forEach((x, i) => {
    if (!x || !x.d || hidden.includes(x.t)) return;
    out.push({
      id: 'pinn-mk-' + x.d + '-' + i, date: x.d, time: '', endTime: null, title: x.t, memberId: null, location: '',
      description: tk('waste.collectionOf', { type: x.t }) + source, fullDayFiller: false, pinnHref: '', pinnCalName: '', isRecurring: false,
      pinnHoliday: 'waste', pinnColor: wasteKindColor(x.t),
    });
  });
  wasteSig = sig;
  wasteList = out;
  return out;
}
// Answer of the server (pb_hooks/waste.pb.js): { calendar, events, revision, canEdit, ai } or { unchanged: true }
function wasteApply(body, familyId) {
  if (body && typeof body.canEdit === 'boolean') wasteCanEdit = body.canEdit;
  if (body && typeof body.ai === 'boolean') wasteAi = body.ai;
  if (!(body && body.unchanged)) {
    wasteData = body && body.calendar ? { calendar: body.calendar, events: Array.isArray(body.events) ? body.events : [], revision: body.revision || Date.now() } : null;
    wasteSig = '';
    try { rebuildEvents(); renderCalendar(); } catch (e) { /* calendar not built yet */ }
  }
  wasteWriteCache(familyId);
  try { renderWasteSettings(); } catch (e) { /* not built yet */ }
}
async function loadWaste(force) {
  const fam = outboxFamily();
  if (!fam || wasteLoading || !pb.authStore.token) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  wasteLoading = true;
  try {
    const revision = !force && wasteData ? wasteData.revision : 0;
    const res = await apiFetch('/api/pinn/waste' + (revision ? '?revision=' + encodeURIComponent(revision) : ''), { cache: 'no-store' });
    if (res.status === 404) { wasteServerMissing = true; try { renderWasteSettings(); } catch (e) { /* ignore */ } return; }
    if (!res.ok) return;
    const body = await res.json();
    wasteServerMissing = false;
    if (outboxFamily() === fam) wasteApply(body, fam);
  } catch (e) {
    /* offline: the cache stays */
  } finally {
    wasteLoading = false;
  }
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('wastecalendar');
