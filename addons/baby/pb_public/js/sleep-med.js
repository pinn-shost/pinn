/* pinn. – Baby add-on, medicine (js/sleep-med.js, since add-on 1.1.0)
   Part of the add-on "Baby" (not part of pinn.). Loaded by js/sleep.js after js/sleep-baby.js. Classic script, shared global
   scope: every name starts with "sl" / "SL_".

   Tab "Medicine" of a child:
   - Doctors: several per child (paediatrician, dentist, ENT …) with phone, address and a note. Stored in "baby_entries",
     type "doctor", data { name, kind, phone, address }, note; start = when it was added (kept for good, like growth).
   - Doctor's appointments: type "appt", start / end = the appointment, data { doctor, docName, reason, bring: [who], pick: [who],
     cal, alert, uid }, note. who = a member ID of pinn. or "n:<name>" for somebody without a profile (e.g. grandma).
     With a calendar chosen (data.cal) the appointment is written into that calendar of the family (pinn. 1.190.0:
     calAddonEventSave with the UID "pinn-baby-<entry id>", through the queue of pinn., so also offline). The assignment line
     puts it into the lanes of the child and of every member who drops off or picks up; people without a profile stand in the
     notes. Deleting the appointment deletes it in the calendar too.
   - Medication: a button to the medication of the child on its health page (add-on "Gesundheit", service "health.openMeds");
     its back button leads here again. */

const SL_DOC_KINDS = [['ped', '🩺'], ['dent', '🦷'], ['ent', '👂'], ['eye', '👁️'], ['skin', '🧴'], ['mid', '🤱'], ['other', '🏥']];
const SL_APPT_REASONS = ['checkup', 'vaccine', 'sick', 'control'];
let slMedPastOpen = false;

/* ---------- Data ---------- */
function slDoctorsOf(kidId) {
  return slEntries.filter(e => e.child === kidId && e.type === 'doctor')
    .sort((a, b) => String((a.data || {}).name || '').localeCompare(String((b.data || {}).name || ''), slLocale()));
}
function slApptsOf(kidId) { return slEntries.filter(e => e.child === kidId && e.type === 'appt' && slDate(e.start)); }
function slDoctor(id) { return id ? slEntries.find(e => e.id === id && e.type === 'doctor') || null : null; }
function slDocKindIcon(kind) { const k = SL_DOC_KINDS.find(x => x[0] === kind); return k ? k[1] : '🏥'; }
function slApptUid(e) { return 'pinn-baby-' + e.id; }
// Short day of an appointment: "today" / "yesterday", otherwise e.g. "Thu, 10 Dec"
function slMedDay(d) {
  const key = slDayKey(d), today = slDayKey(new Date());
  if (key === today || key === slAddDays(today, -1)) return slDayLabel(key);
  try { return d.toLocaleDateString(slLocale(), { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) { return key; }
}

/* ---------- People who drop off / pick up ---------- */
function slWhoMembers() {
  return slMembers().filter(m => { try { return typeof famIsPet === 'function' ? !famIsPet(m) : true; } catch (e) { return true; } });
}
function slWhoLabel(tok) {
  tok = String(tok || '');
  if (tok.startsWith('n:')) return tok.slice(2);
  const m = slMembers().find(x => x.id === tok);
  if (!m) return '';
  try { if (typeof memberLabel === 'function') return String(memberLabel(m) || slMemberName(m)); } catch (e) { /* plain name */ }
  return slMemberName(m);
}
function slWhoText(list) { return (Array.isArray(list) ? list : []).map(slWhoLabel).filter(Boolean).join(', '); }
// Chips of the members (tap = on / off) plus own names; returns the HTML of the field
function slWhoHtml(id, label) {
  return '<div class="sl-field"><span class="sl-flabel">' + slEsc(label) + '</span><div class="sl-who" id="' + id + '"></div>'
    + '<div class="sl-who-add"><input class="sl-input" id="' + id + 'In" maxlength="40" autocomplete="off" placeholder="' + slEsc(slT('med.who.otherPh')) + '" aria-label="' + slEsc(slT('med.who.other')) + '">'
    + '<button type="button" class="sl-btn small" id="' + id + 'Add">＋ ' + slEsc(slT('med.who.add')) + '</button></div></div>';
}
// Wires one field; returns a function that gives the chosen list
function slWhoWire(m, id, start) {
  let list = (Array.isArray(start) ? start : []).filter(t => t && (String(t).startsWith('n:') || slMembers().some(x => x.id === t)));
  const box = m.querySelector('#' + id), input = m.querySelector('#' + id + 'In');
  const draw = () => {
    const own = list.filter(t => t.startsWith('n:'));
    box.innerHTML = slWhoMembers().map(x => '<button type="button" class="sl-who-chip' + (list.includes(x.id) ? ' on' : '') + '" data-who="' + slEsc(x.id) + '" aria-pressed="' + list.includes(x.id) + '">' + slEsc(slWhoLabel(x.id) || '?') + '</button>').join('')
      + own.map(t => '<button type="button" class="sl-who-chip on own" data-who="' + slEsc(t) + '" aria-label="' + slEsc(slT('btn.delete') + ': ' + t.slice(2)) + '">' + slEsc(t.slice(2)) + ' ×</button>').join('');
  };
  const add = () => {
    const name = input.value.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!name) return;
    const tok = 'n:' + name;
    if (!list.some(t => t.toLowerCase() === tok.toLowerCase())) list.push(tok);
    input.value = '';
    draw();
  };
  box.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-who]');
    if (!b) return;
    const t = b.dataset.who;
    list = list.includes(t) ? list.filter(x => x !== t) : list.concat([t]);
    draw();
  });
  m.querySelector('#' + id + 'Add').addEventListener('click', add);
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); add(); } });
  draw();
  // a name still in the field counts as added
  return () => { add(); return list.slice(0, 12); };
}

/* ---------- Calendar of the family (pinn. 1.190.0) ---------- */
function slCalOk() { return typeof calAddonEventSave === 'function' && typeof calWritableCalendars === 'function'; }
function slCalList() { try { return slCalOk() ? calWritableCalendars() : []; } catch (e) { return []; } }
// The calendar a new appointment goes into: the one of the last appointment, else the first calendar of the family
function slCalDefault(kid) {
  const cals = slCalList();
  const last = slSorted(slApptsOf(kid.id), true).find(e => e.data && e.data.cal);
  if (last && cals.some(c => c.value === last.data.cal)) return last.data.cal;
  const fam = cals.find(c => c.group === 'family') || cals.find(c => c.group === 'shared') || cals[0];
  return fam ? fam.value : '';
}
function slApptTitle(kid, e) {
  const d = e.data || {};
  const doc = slDoctor(d.doctor);
  const what = d.reason || (doc ? slT('med.kind.' + ((doc.data || {}).kind || 'other')) : '') || slT('med.appt');
  return what + ' · ' + (kid.name || '?');
}
function slApptPayload(kid, e) {
  const d = e.data || {};
  const doc = slDoctor(d.doctor);
  const dd = doc ? doc.data || {} : {};
  const s = slDate(e.start), en = slDate(e.end) || new Date(s.getTime() + 30 * SL_MIN);
  const lines = [];
  if (doc || d.docName) lines.push(slT('med.appt.doctor') + ': ' + (dd.name || d.docName) + (dd.phone ? ' · ' + dd.phone : ''));
  if (slWhoText(d.bring)) lines.push(slT('med.bring') + ': ' + slWhoText(d.bring));
  if (slWhoText(d.pick)) lines.push(slT('med.pick') + ': ' + slWhoText(d.pick));
  if (e.note) lines.push(e.note);
  // the lanes of the calendar: the child (when linked to a member) and every member who drops off or picks up
  const ids = [kid.member].concat(d.bring || [], d.pick || []).filter(t => t && !String(t).startsWith('n:'));
  const names = [];
  ids.forEach(id => {
    const m = slMembers().find(x => x.id === id);
    let n = '';
    try { n = m ? String((typeof memberLabelRaw === 'function' ? memberLabelRaw(m) : '') || m.name || '') : ''; } catch (err) { n = m ? String(m.name || '') : ''; }
    if (n && !names.includes(n)) names.push(n);
  });
  let notes = lines.join('\n');
  try { if (names.length && typeof buildAssignLine === 'function') notes = (notes ? notes + '\n\n' : '') + buildAssignLine(names); } catch (err) { /* without lanes */ }
  return {
    title: slApptTitle(kid, e), calendarName: d.cal, allDay: false,
    startDate: slDayKey(s), startTime: slHM(slMinOfDay(s)), endDate: slDayKey(en), endTime: slHM(slMinOfDay(en)),
    location: dd.address || dd.name || d.docName || '', notes: notes, alert: d.alert || 'none',
  };
}
// Writes, changes or deletes the copy in the calendar; oldCal = calendar before the change ('' = none)
function slApptToCalendar(kid, e, oldCal) {
  if (!slCalOk()) return;
  const d = e.data || {};
  try {
    if (d.cal) calAddonEventSave(slApptUid(e), slApptPayload(kid, e));
    else if (oldCal) calAddonEventDelete(slApptUid(e));
  } catch (err) { /* the calendar of pinn. is not ready – the appointment stays in the add-on */ }
}

/* ---------- Page ---------- */
function slApptRow(e, now) {
  const d = e.data || {};
  const s = slDate(e.start);
  const doc = slDoctor(d.doctor);
  const who = [slWhoText(d.bring) ? '→ ' + slWhoText(d.bring) : '', slWhoText(d.pick) ? '← ' + slWhoText(d.pick) : ''].filter(Boolean).join('  ');
  const sub = [doc ? (doc.data || {}).name : d.docName, who].filter(Boolean).join(' · ');
  const title = d.reason || (doc ? slT('med.kind.' + ((doc.data || {}).kind || 'other')) : slT('med.appt'));
  const soon = s >= now && s - now < 2 * 86400000;
  return '<div class="sl-row tap' + (soon ? ' run' : '') + '" data-sl="med-appt" data-id="' + slEsc(e.id) + '"><span class="sl-row-ico">' + (doc ? slDocKindIcon((doc.data || {}).kind) : '📅') + '</span>'
    + '<span class="sl-grow">' + slEsc(title) + (sub ? '<small class="sl-sub">' + slEsc(sub) + '</small>' : '') + '</span>'
    + '<span class="sl-row-t">' + slEsc(slMedDay(s)) + '<small class="sl-sub">' + slEsc(slTime(s)) + (d.cal ? ' · 📅' : '') + '</small></span></div>';
}
function slPageMed(kid, now) {
  let html = '<div class="sl-actions"><button type="button" class="sl-btn primary" data-sl="med-appt">＋ ' + slEsc(slT('med.addAppt')) + '</button>'
    + '<button type="button" class="sl-btn" data-sl="med-doc">＋ ' + slEsc(slT('med.addDoctor')) + '</button></div>';
  const appts = slApptsOf(kid.id);
  const upcoming = slSorted(appts.filter(e => (slDate(e.end) || slDate(e.start)) >= now));
  const past = slSorted(appts.filter(e => (slDate(e.end) || slDate(e.start)) < now), true);
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('med.upcoming')) + '</div>'
    + (upcoming.length ? upcoming.map(e => slApptRow(e, now)).join('') : '<p class="sl-hint">' + slEsc(slT('med.noAppt')) + '</p>') + '</div>';
  const docs = slDoctorsOf(kid.id);
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('med.doctors')) + '</div>'
    + (docs.length ? docs.map(e => {
      const d = e.data || {};
      const sub = [slT('med.kind.' + (d.kind || 'other')), d.address, e.note].filter(Boolean).join(' · ');
      const tel = String(d.phone || '').replace(/[^\d+]/g, '');
      return '<div class="sl-row"><span class="sl-row-ico">' + slDocKindIcon(d.kind) + '</span>'
        + '<button type="button" class="sl-grow sl-med-doc" data-sl="med-doc" data-id="' + slEsc(e.id) + '">' + slEsc(d.name || '?') + '<small class="sl-sub">' + slEsc(sub) + '</small></button>'
        + (tel ? '<a class="sl-btn small" href="tel:' + slEsc(tel) + '" aria-label="' + slEsc(slT('med.call') + ' ' + (d.name || '')) + '">📞 ' + slEsc(slT('med.call')) + '</a>' : '') + '</div>';
    }).join('') : '<p class="sl-hint">' + slEsc(slT('med.noDoctor')) + '</p>') + '</div>';
  // medication: on the health page of the linked member (add-on "Gesundheit")
  const has = (n) => { try { return !!(window.pinnAddon && pinnAddon.has && pinnAddon.has(n)); } catch (e) { return false; } };
  const mem = slMemberOf(kid);
  const medsText = !has('health.openMeds') ? slT('med.medsNoAddon') : !mem ? slT('med.medsNoMember') : slT('med.medsText');
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('med.meds')) + '</div><p class="sl-hint">' + slEsc(medsText) + '</p>'
    + (has('health.openMeds') && mem ? '<div class="sl-actions" style="margin-top:8px"><button type="button" class="sl-btn" data-sl="med-meds">💊 ' + slEsc(slT('med.medsOpen')) + '</button></div>' : '') + '</div>';
  html += typeof slxDosesHtml === 'function' ? slxDosesHtml(kid, now) : '';   // 1.2.0: doses (js/sleep-more.js)
  if (past.length) {
    html += '<div class="sl-card"><button type="button" class="sl-card-h sl-med-fold" data-sl="med-past" aria-expanded="' + slMedPastOpen + '">' + slEsc(slT('med.past')) + ' (' + past.length + ') ' + (slMedPastOpen ? '▾' : '▸') + '</button>'
      + (slMedPastOpen ? past.slice(0, 30).map(e => slApptRow(e, now)).join('') : '') + '</div>';
  }
  return html;
}
// Line on the overview: the next appointment within a week
function slMedHomeHtml(kid, now) {
  if (!slOn(kid, 'med')) return '';
  const next = slSorted(slApptsOf(kid.id).filter(e => slDate(e.start) >= now && slDate(e.start) - now < 7 * 86400000))[0];
  if (!next) return '';
  const s = slDate(next.start);
  const d = next.data || {};
  const doc = slDoctor(d.doctor);
  const what = d.reason || (doc ? (doc.data || {}).name : '') || slT('med.appt');
  return '<button type="button" class="sl-card sl-status" data-sl="tab" data-tab="med"><span class="sl-status-ico">🩺</span><span class="sl-grow"><small>' + slEsc(slT('med.nextTitle')) + '</small><b>'
    + slEsc(slMedDay(s) + ', ' + slTime(s)) + '</b><span>' + slEsc(what) + '</span></span><span class="sl-chev">›</span></button>';
}

/* ---------- Popups ---------- */
function slOpenDoctor(id) {
  const kid = slKid();
  if (!kid) return;
  const e = id ? slDoctor(id) : null;
  const d = e ? e.data || {} : { kind: slDoctorsOf(kid.id).length ? 'other' : 'ped' };
  const m = slModal('slEntryModal', '<h3>' + slEsc(slT(e ? 'med.doc.edit' : 'med.doc.new')) + '</h3>'
    + slField('slDName', slT('med.doc.name'), slInput('slDName', d.name || '', ' maxlength="80" autocomplete="off" placeholder="' + slEsc(slT('med.doc.namePh')) + '"'))
    + slField('slDKind', slT('med.doc.kind'), '<select class="sl-input" id="slDKind">' + SL_DOC_KINDS.map(k => '<option value="' + k[0] + '"' + (d.kind === k[0] ? ' selected' : '') + '>' + k[1] + ' ' + slEsc(slT('med.kind.' + k[0])) + '</option>').join('') + '</select>')
    + slField('slDPhone', slT('med.doc.phone'), slInput('slDPhone', d.phone || '', ' type="tel" maxlength="40" autocomplete="off"'))
    + slField('slDAddr', slT('med.doc.address'), slInput('slDAddr', d.address || '', ' maxlength="160" autocomplete="off"'))
    + slField('slDNote', slT('med.doc.note'), slInput('slDNote', e ? e.note : '', ' maxlength="500"'))
    + '<p class="sl-error" id="slDErr"></p>'
    + '<div class="sl-foot">' + (e ? '<button type="button" class="sl-btn danger" id="slDDel">' + slEsc(slT('btn.delete')) + '</button>' : '') + '<span class="sl-fill"></span>'
    + '<button type="button" class="sl-btn" data-sl-close>' + slEsc(slT('btn.cancel')) + '</button><button type="button" class="sl-btn primary" id="slDSave">' + slEsc(slT('btn.save')) + '</button></div>');
  const $ = (s) => m.querySelector(s);
  $('#slDSave').onclick = () => {
    const name = $('#slDName').value.trim().slice(0, 80);
    if (!name) { $('#slDErr').textContent = slT('err.doctorName'); return; }
    const data = { name: name, kind: $('#slDKind').value, phone: $('#slDPhone').value.trim().slice(0, 40), address: $('#slDAddr').value.trim().slice(0, 160) };
    const note = $('#slDNote').value.trim().slice(0, 500);
    if (e) slDo(SL_ENTRIES, 'update', e.id, { data: data, note: note });
    else { const now = slIso(new Date()); slDo(SL_ENTRIES, 'create', slId(), { familie: slFam(), child: kid.id, type: 'doctor', start: now, end: now, data: data, note: note, photo: '', by: slMe().id || '' }); }
    slCloseModal('slEntryModal');
    renderSleep();
  };
  const del = $('#slDDel');
  if (del) del.onclick = () => {
    if (!confirm(slT('med.confirmDelDoc'))) return;
    // the appointments keep the name of the doctor
    slApptsOf(kid.id).filter(a => a.data && a.data.doctor === e.id).forEach(a => slDo(SL_ENTRIES, 'update', a.id, { data: Object.assign({}, a.data, { doctor: '', docName: (e.data || {}).name || '' }) }));
    slDo(SL_ENTRIES, 'delete', e.id);
    slCloseModal('slEntryModal');
    renderSleep();
  };
}
function slOpenAppt(id) {
  const kid = slKid();
  if (!kid) return;
  const e = id ? slEntries.find(x => x.id === id && x.type === 'appt') : null;
  const d = e ? Object.assign({}, e.data || {}) : {};
  const now = new Date();
  // a new appointment: tomorrow, at the next full hour of now (or 9:00)
  const s = e ? slDate(e.start) : slAtMin(slAddDays(slDayKey(now), 1), Math.min(Math.max((now.getHours() + 1) * 60, 9 * 60), 17 * 60));
  const en = e ? (slDate(e.end) || new Date(s.getTime() + 30 * SL_MIN)) : new Date(s.getTime() + 30 * SL_MIN);
  const docs = slDoctorsOf(kid.id);
  const cals = slCalList();
  const cal = e ? d.cal || '' : slCalDefault(kid);
  const alertSel = document.getElementById('eventAlertSelect');
  const alerts = alertSel ? Array.from(alertSel.options).map(o => [o.value, o.textContent]) : [];
  const calGroup = (g) => g === 'family' ? '' : g === 'mine' ? ' 🔒' : '';
  let body = slField('slAReason', slT('med.appt.reason'), slInput('slAReason', d.reason || '', ' maxlength="80" autocomplete="off" list="slAReasons" placeholder="' + slEsc(slT('med.appt.reasonPh')) + '"')
    + '<datalist id="slAReasons">' + SL_APPT_REASONS.map(r => '<option value="' + slEsc(slT('med.reason.' + r)) + '">').join('') + '</datalist>');
  body += slField('slADoc', slT('med.appt.doctor'), '<select class="sl-input" id="slADoc"><option value="">' + slEsc(d.docName && !slDoctor(d.doctor) ? d.docName : slT('med.appt.noDoctor')) + '</option>'
    + docs.map(x => '<option value="' + slEsc(x.id) + '"' + (d.doctor === x.id ? ' selected' : '') + '>' + slDocKindIcon((x.data || {}).kind) + ' ' + slEsc((x.data || {}).name || '?') + '</option>').join('') + '</select>');
  if (!e && docs.length === 1 && !d.doctor) d.doctor = docs[0].id;
  body += slField('slADate', slT('med.appt.date'), '<input class="sl-input" type="date" id="slADate" value="' + slEsc(slDayKey(s)) + '">');
  body += '<div class="sl-two">' + slField('slAFrom', slT('med.appt.from'), '<input class="sl-input" type="time" id="slAFrom" value="' + slEsc(slHM(slMinOfDay(s))) + '">')
    + slField('slATo', slT('med.appt.to'), '<input class="sl-input" type="time" id="slATo" value="' + slEsc(slHM(slMinOfDay(en))) + '">') + '</div>';
  body += slWhoHtml('slABring', slT('med.bring')) + slWhoHtml('slAPick', slT('med.pick'));
  if (slCalOk() && cals.length) {
    body += slField('slACal', slT('med.cal'), '<select class="sl-input" id="slACal"><option value="">' + slEsc(slT('med.cal.none')) + '</option>'
      + cals.map(c => '<option value="' + slEsc(c.value) + '"' + (c.value === cal ? ' selected' : '') + '>' + slEsc(c.label) + calGroup(c.group) + '</option>').join('')
      + (cal && !cals.some(c => c.value === cal) ? '<option value="' + slEsc(cal) + '" selected>' + slEsc(cal) + '</option>' : '') + '</select>');
    if (alerts.length) body += slField('slAAlert', slT('med.alert'), '<select class="sl-input" id="slAAlert">' + alerts.map(a => '<option value="' + slEsc(a[0]) + '"' + ((d.alert || (e ? 'none' : '1440')) === a[0] ? ' selected' : '') + '>' + slEsc(a[1]) + '</option>').join('') + '</select>');
    body += '<p class="sl-hint">' + slEsc(slT('med.cal.hint')) + '</p>';
  } else body += '<p class="sl-hint">' + slEsc(slT('med.cal.missing')) + '</p>';
  body += slField('slANote', slT('log.note'), slInput('slANote', e ? e.note : '', ' maxlength="500"'));
  const m = slModal('slEntryModal', '<h3>' + slEsc(slT(e ? 'med.appt.edit' : 'med.appt.new')) + '</h3>' + body + '<p class="sl-error" id="slAErr"></p>'
    + '<div class="sl-foot">' + (e ? '<button type="button" class="sl-btn danger" id="slADel">' + slEsc(slT('btn.delete')) + '</button>' : '') + '<span class="sl-fill"></span>'
    + '<button type="button" class="sl-btn" data-sl-close>' + slEsc(slT('btn.cancel')) + '</button><button type="button" class="sl-btn primary" id="slASave">' + slEsc(slT('btn.save')) + '</button></div>');
  const $ = (q) => m.querySelector(q);
  if (d.doctor) $('#slADoc').value = d.doctor;
  const bring = slWhoWire(m, 'slABring', d.bring);
  const pick = slWhoWire(m, 'slAPick', d.pick);
  // the end moves along with the start (same length)
  let len = Math.max(5, Math.round((en - s) / SL_MIN));
  $('#slAFrom').addEventListener('change', () => { const a = slParseHM($('#slAFrom').value); if (a != null) $('#slATo').value = slHM(a + len); });
  $('#slATo').addEventListener('change', () => { const a = slParseHM($('#slAFrom').value), b = slParseHM($('#slATo').value); if (a != null && b != null && b > a) len = b - a; });
  $('#slASave').onclick = () => {
    const err = $('#slAErr');
    const day = $('#slADate').value, from = slParseHM($('#slAFrom').value);
    let to = slParseHM($('#slATo').value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || from == null) { err.textContent = slT('err.apptDate'); return; }
    if (to == null || to <= from) to = from + 30;
    const docId = $('#slADoc').value;
    const doc = slDoctor(docId);
    const calSel = $('#slACal');
    const data = {
      doctor: docId, docName: doc ? (doc.data || {}).name || '' : (docId ? '' : d.docName || ''),
      reason: $('#slAReason').value.trim().slice(0, 80), bring: bring(), pick: pick(),
      cal: calSel ? calSel.value : (d.cal || ''), alert: $('#slAAlert') ? $('#slAAlert').value : (d.alert || 'none'),
    };
    const rec = { start: slIso(slAtMin(day, from)), end: slIso(slAtMin(day, to)), data: data, note: $('#slANote').value.trim().slice(0, 500) };
    let entry;
    if (e) { slDo(SL_ENTRIES, 'update', e.id, rec); entry = slEntries.find(x => x.id === e.id); }
    else {
      const nid = slId();
      slDo(SL_ENTRIES, 'create', nid, Object.assign({ familie: slFam(), child: kid.id, type: 'appt', photo: '', by: slMe().id || '' }, rec));
      entry = slEntries.find(x => x.id === nid);
    }
    if (entry) {
      if (data.cal && entry.data.uid !== slApptUid(entry)) slDo(SL_ENTRIES, 'update', entry.id, { data: Object.assign({}, entry.data, { uid: slApptUid(entry) }) });
      slApptToCalendar(kid, slEntries.find(x => x.id === entry.id) || entry, e ? d.cal || '' : '');
    }
    slCloseModal('slEntryModal');
    renderSleep();
    if (data.cal) slToast(slT('med.cal.saved'));
  };
  const del = $('#slADel');
  if (del) del.onclick = () => {
    if (!confirm(slT('log.confirmDelete'))) return;
    if (d.cal && slCalOk()) { try { calAddonEventDelete(slApptUid(e)); } catch (err) { /* the calendar of pinn. is not ready */ } }
    slDo(SL_ENTRIES, 'delete', e.id);
    slCloseModal('slEntryModal');
    renderSleep();
  };
}
// Medication of the child on its health page (add-on "Gesundheit"); "back" there leads to this tab again
function slOpenMeds() {
  const kid = slKid();
  const mem = slMemberOf(kid);
  if (!kid || !mem || !window.pinnAddon || !pinnAddon.has || !pinnAddon.has('health.openMeds')) return;
  pinnAddon.call('health.openMeds', mem.id, {
    label: slT('nav'),
    run: () => { slTab = 'med'; try { setView(SL_VIEW); } catch (e) { /* ignore */ } },
  });
}

Object.assign(SL_PAGES, { med: slPageMed });
Object.assign(SL_HANDLERS, {
  'med-appt': (el) => slOpenAppt(el.dataset.id || ''),
  'med-doc': (el) => slOpenDoctor(el.dataset.id || ''),
  'med-meds': () => slOpenMeds(),
  'med-past': () => { slMedPastOpen = !slMedPastOpen; renderSleep(); },
});
