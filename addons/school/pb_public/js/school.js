/* pinn. add-on "School & daycare" (js/school.js; since pinn. 1.173.0, until add-on 2.0.0 js/schule.js; until 1.172 part of js/familie.js;
   1.1.0 – pinn. 1.188.1: several entries per child (school, daycare, after-school care, course/club), "belongs to", A/B weeks)
   Classic script, loaded by pinn. after the start (js/extensions.js) – after its texts i18n/school.<language>.js and
   css/school.css. Shares the global scope with pinn.
   Contents (until pinn. 1.172 in js/familie.js):
   - per child the school or daycare, timetable, care hours, drop-off & pick-up, homework, parent letters (with a task
     for the parents), closure days – tab "School & daycare" of the family page and a card in every profile,
   - the card "today / tomorrow" on the family page, homework on the kids' page and in the family tile,
   - closure days and letter deadlines in the calendar, AI: timetable and parent letter from a photo (pinn-ai.js of pinn.).
   The data stays in the family data of pinn. (schoolProfiles, schoolHomework, schoolLetters, schoolClosures; declared
   in js/state.js of pinn., data area "school") – switching the add-on off only hides it.
   What pinn. provides for it: see COMPATIBILITY.md. */

/* ==========================================================
   School & daycare
   ----------------------------------------------------------
   Family data (ID lists – changes from several devices are merged cleanly):
   - schoolProfiles ("entries"): [{ id, memberId, type: 'school'|'daycare'|'afterschool'|'course', name, group, contact, phone, email,
       note, times: [{ id, from, to }] (lesson times), lessons: [{ id, day 1–5, slot (ID from times), subject, room, wk? ('B') }],
       days: { '1'…'7': { from, to, bring, pick, bringWho, pickWho } } (daycare/after-school: care hours · school: drop-off & pick-up ·
       course: times; '6'/'7' = Saturday/Sunday, only for courses), ab (A/B weeks on), abStart (Monday of an A week), updated }]
       Since 1.2.0 several people can drop off / pick up: bringWho / pickWho = [member ID or "n:<name>" for somebody without a
       profile, e.g. grandma]; bring / pick keep the first member (for older versions of the add-on).
       Since 1.1.0 a child can have several entries. The first entry of a child keeps the ID = member ID (data of 1.0.x),
       later ones get their own ID. Lessons without "wk" belong to week A (or to every week while A/B weeks are off).
   - schoolHomework: [{ id, memberId, placeId?, subject, text, due, done, doneAt, created }] – placeId = entry (since 1.1.0);
       without it (or with an entry that is gone) the homework belongs to the first entry of the child that has homework.
   - schoolLetters: [{ id, memberIds[], places?[], title, sender, action, deadline, amount, note, done, doneAt,
       taskOn, taskFor[], taskId, created }] – optionally with a task for the parents (push, badge, bell).
       If the task is ticked off, the letter counts as done – and vice versa.
   - schoolClosures: [{ id, memberIds[], places?[], from, to, reason, created }]
       places (since 1.1.0) = entries it belongs to; empty = every entry. A child none of whose entries is listed gets it for all.
   Closure days and open letter deadlines appear in the calendar (schoolCalendarEvents).
   AI (pb_hooks/pinn-ai.js): timetable and parent letter from a photo.
   ========================================================== */
var SK_DAYS = [[1, tk('weekday.mo'), tk('school.monday')], [2, tk('weekday.di'), tk('school.tuesday')], [3, tk('weekday.mi'), tk('school.wednesday')], [4, tk('weekday.do'), tk('school.thursday')], [5, tk('weekday.fr'), tk('school.friday')]];
var SK_ACTIONS = [
  { id: 'sign', icon: '✍️', label: tk('school.sign') },
  { id: 'pay', icon: '💶', label: tk('school.pay') },
  { id: 'bring', icon: '🎒', label: tk('school.bringAlong') },
  { id: 'register', icon: '📝', label: tk('school.reply') },
  { id: 'read', icon: '📖', label: tk('school.read') },
];
// Subject suggestions in the chosen language (a chosen subject is saved as text)
var SK_SUBJECT_KEYS = ['school.subj.german', 'school.subj.math', 'school.subj.english', 'school.subj.science', 'school.subj.sport', 'school.subj.music', 'school.subj.art', 'school.subj.religion',
  'school.subj.ethics', 'school.subj.biology', 'school.subj.history', 'school.subj.geography', 'school.subj.physics', 'school.subj.chemistry', 'school.subj.french', 'school.subj.spanish',
  'school.subj.latin', 'school.subj.computing', 'school.subj.civics', 'school.subj.crafts', 'school.subj.support', 'school.subj.club'];
function skSubjectSuggestions() { return SK_SUBJECT_KEYS.map(k => tk(k)); }
var SK_COLORS = ['#4F7CAC', '#C0392B', '#2E9C7A', '#B07A00', '#8E5BB5', '#D2691E', '#00838F', '#AD1457', '#558B2F', '#6D4C41', '#3949AB', '#7B8D00'];
// Kinds of entries: [type, icon, text key] – text keys written out for the key checks
var SK_TYPES = [['school', '🏫', 'school.school'], ['daycare', '🧸', 'school.daycare'], ['afterschool', '🧩', 'school.afterSchool'], ['course', '🎯', 'school.course']];
// Courses can also be on the weekend (keys '6' and '7')
var SK_DAYS_ALL = SK_DAYS.concat([[6, tk('weekday.sa'), tk('school.saturday')], [7, tk('weekday.so'), tk('school.sunday')]]);
var skKid = '';
var skPlace = '';            // shown entry (profile ID) of the chosen child
var skWeekShow = {};         // entry ID → week shown in the timetable ('A' | 'B')
var skShowDone = false;
var skModal = null;
var skKiBusy = '';
var skKiMsg = null;          // { memberId, text, bad }
var skCalSig = '', skCalList = [];

function skProfiles() { return (Array.isArray(schoolProfiles) ? schoolProfiles : []).filter(p => p && memberById(p.memberId)); }
// Entries of a child: the one with the ID of the child (data of 1.0.x) first, then in the order they were made
function skPlacesOf(mid) { const l = skProfiles().filter(p => p.memberId === mid); return l.filter(p => p.id === mid).concat(l.filter(p => p.id !== mid)); }
function skProfile(mid) { return mid ? (skPlacesOf(mid)[0] || null) : null; }
function skPlaceById(id) { return id ? (skProfiles().find(p => p.id === id) || null) : null; }
function skKids() { const out = []; skProfiles().forEach(p => { if (!out.includes(p.memberId)) out.push(p.memberId); }); return out; }
function skType(p) { const t = p && p.type; return SK_TYPES.some(x => x[0] === t) ? t : 'school'; }
function skIsCare(p) { const t = skType(p); return t === 'daycare' || t === 'afterschool'; }
function skIsCourse(p) { return skType(p) === 'course'; }
function skHasLessons(p) { return skType(p) === 'school'; }
function skHasHomework(p) { const t = skType(p); return t === 'school' || t === 'course'; }
// Entry a homework belongs to: its own (if it still exists), else the first entry of the child with homework
function skHwPlaceId(h) {
  const own = skPlaceById(h && h.placeId);
  if (own && own.memberId === h.memberId) return own.id;
  const list = skPlacesOf(h && h.memberId);
  const q = list.find(skHasHomework) || list[0];
  return q ? q.id : '';
}
function skHwOfPlace(p) { return skHomeworkOf(p.memberId).filter(h => skHwPlaceId(h) === p.id); }
// Letter or closure for an entry: no entries chosen, the entry chosen, or none of the entries of this child chosen
function skForPlace(item, p) {
  const pl = (item && Array.isArray(item.places) ? item.places : []).map(skPlaceById).filter(Boolean);
  if (!pl.length || pl.some(q => q.id === p.id)) return true;
  return !pl.some(q => q.memberId === p.memberId);
}
// A/B weeks: the week of a date ('' = no A/B weeks)
function skMonday(iso) { const wd = skWeekday(iso); return skAddDays(iso, wd === 0 ? -6 : 1 - wd); }
function skWeekOf(p, iso) {
  if (!p || !p.ab || !skIso(p.abStart) || !skIso(iso)) return '';
  const w = Math.round(skDaysBetween(skMonday(p.abStart), skMonday(iso)) / 7);
  return ((w % 2) + 2) % 2 ? 'B' : 'A';
}
function skLessonWk(l) { return l && l.wk === 'B' ? 'B' : 'A'; }
function skShownWeek(p) { return p && p.ab ? (skWeekShow[p.id] || skWeekOf(p, skToday()) || 'A') : 'A'; }
function skWeekName(w) { return w === 'B' ? tk('school.weekB') : tk('school.weekA'); }
function skHomeworkOf(mid) { return (Array.isArray(schoolHomework) ? schoolHomework : []).filter(h => h && (!mid || h.memberId === mid)); }
function skLettersOfPlace(p) { return skLettersOf(p.memberId).filter(l => skForPlace(l, p)); }
function skLettersOf(mid) { return (Array.isArray(schoolLetters) ? schoolLetters : []).filter(l => l && Array.isArray(l.memberIds) && (!mid || l.memberIds.includes(mid))); }
function skClosuresOf(mid) { return (Array.isArray(schoolClosures) ? schoolClosures : []).filter(c => c && Array.isArray(c.memberIds) && (!mid || c.memberIds.includes(mid))); }
function skIsDaycare(p) { return skType(p) === 'daycare'; }
function skIcon(p) { return (SK_TYPES.find(x => x[0] === skType(p)) || SK_TYPES[0])[1]; }
function skTypeLabel(p) {
  const t = skType(p);
  return t === 'daycare' ? tk('school.daycare') : t === 'afterschool' ? tk('school.afterSchool') : t === 'course' ? tk('school.course') : tk('school.school');
}
function skName(p) { return (p && String(p.name || '').trim()) || skTypeLabel(p); }
function skIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
function skTimeOk(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || '')); }
function skToday() { return isoDate(new Date()); }
function skAddDays(iso, n) { return addDaysToDateStr(iso, n); }
function skWeekday(iso) { return new Date(iso + 'T12:00:00').getDay(); }
function skDaysBetween(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000); }
function skLocale() { return document.documentElement.lang || 'en'; }
function skFmtDay(iso) {
  if (!skIso(iso)) return '';
  try { return new Date(iso + 'T12:00:00').toLocaleDateString(skLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' }); } catch (e) { return famFmtDate(iso); }
}
function skRange(a, b) { return !b || b === a ? skFmtDay(a) : skFmtDay(a) + ' – ' + skFmtDay(b); }
function skCanEdit() { return famCanEdit(); }
function skCanTick() { return !isCurrentUserGuest(); }
function skMin(t) { const p = String(t || '').split(':'); return p.length === 2 ? Number(p[0]) * 60 + Number(p[1]) : NaN; }
function skHm(min) { min = ((min % 1440) + 1440) % 1440; return pad2(Math.floor(min / 60)) + ':' + pad2(min % 60); }
function skAction(id) { return SK_ACTIONS.find(a => a.id === id) || SK_ACTIONS[0]; }
function skColor(subject) {
  const s = String(subject || '').trim().toLowerCase();
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return SK_COLORS[h % SK_COLORS.length];
}
function skNames(ids) { return (ids || []).map(id => memberById(id)).filter(Boolean).map(memberLabel).join(', '); }
function skKidColor(ids) { const m = memberById((ids || [])[0]); return m ? famColor(m) : '#8E5BB5'; }
function skAvatar(m) { return `<span class="fam-ava sm" style="--fam:${famAttr(famColor(m))}">${famAvatarInner(m)}</span>`; }
function skSubjects(p) {
  const own = [];
  ((p && p.lessons) || []).forEach(l => { const s = String(l.subject || '').trim(); if (s && !own.includes(s)) own.push(s); });
  return own;
}
function skTimes(p) { return ((p && Array.isArray(p.times)) ? p.times : []).filter(t => t && skTimeOk(t.from) && skTimeOk(t.to)).slice().sort((a, b) => a.from.localeCompare(b.from)); }
// Lessons of a weekday – of the week of "iso" (A/B weeks; without a date the current week)
function skLessonsOn(p, wd, iso) {
  const times = skTimes(p);
  const wk = p && p.ab ? (skWeekOf(p, iso || skToday()) || 'A') : 'A';
  return ((p && p.lessons) || []).filter(l => l && Number(l.day) === wd && skLessonWk(l) === wk && times.some(t => t.id === l.slot) && String(l.subject || '').trim())
    .map(l => ({ ...l, idx: times.findIndex(t => t.id === l.slot), time: times.find(t => t.id === l.slot) }))
    .sort((a, b) => a.idx - b.idx);
}
// People who drop off ('bring') or pick up ('pick') on a day (1.2.0): member IDs and "n:<name>"; older data has one member in bring / pick
function skWho(d, k) {
  const list = d && Array.isArray(d[k + 'Who']) ? d[k + 'Who'] : (d && d[k] ? [d[k]] : []);
  return list.filter(t => typeof t === 'string' && (t.startsWith('n:') ? t.length > 2 : !!memberById(t)));
}
function skWhoLabel(t) { return t.startsWith('n:') ? t.slice(2) : memberLabel(memberById(t)); }
function skWhoText(list) { return list.map(skWhoLabel).filter(Boolean).join(', '); }
function skDayPlan(p, wd) { const d = p && p.days && p.days[String(wd === 0 ? 7 : wd)]; return (d && typeof d === 'object') ? d : {}; }
function skClosureOn(p, iso) { return p ? (skClosuresOf(p.memberId).find(c => skForPlace(c, p) && skIso(c.from) && c.from <= iso && (skIso(c.to) ? c.to : c.from) >= iso) || null) : null; }
function skHolidayOn(p, iso) {
  try {
    const list = homeCalendarEvents().filter(e => e.date === iso);
    const f = list.find(e => e.pinnHoliday === 'publicHoliday');
    if (f) return f.title;
    if (!skIsCare(p)) { const s = list.find(e => e.pinnHoliday === 'schoolHoliday'); if (s) return s.title; }
  } catch (e) { /* home not set up yet */ }
  return '';
}
// Day info per child: closed, holidays, weekend or times with drop-off/pick-up
function skDayInfo(p, iso) {
  const wd = skWeekday(iso);
  const out = { wd, closed: null, holiday: '', weekend: (wd === 0 || wd === 6) && !skIsCourse(p), from: '', to: '', lessons: [], bring: [], pick: [] };
  out.closed = skClosureOn(p, iso);
  if (out.closed || out.weekend) return out;
  out.holiday = skHolidayOn(p, iso);
  if (out.holiday) return out;
  const d = skDayPlan(p, wd);
  out.lessons = skHasLessons(p) ? skLessonsOn(p, wd, iso) : [];
  const lf = out.lessons.length ? out.lessons[0].time.from : '', lt = out.lessons.length ? out.lessons[out.lessons.length - 1].time.to : '';
  out.from = skTimeOk(d.from) ? d.from : lf;
  out.to = skTimeOk(d.to) ? d.to : lt;
  out.bring = skWho(d, 'bring');
  out.pick = skWho(d, 'pick');
  return out;
}
function skDayLine(p, info) {
  if (info.closed) return '🚫 ' + (info.closed.reason ? (tk('school.closed') + ' ') + info.closed.reason : tk('school.closed2'));
  if (info.weekend) return tk('school.weekend');
  if (info.holiday) return '🌴 ' + info.holiday;
  const parts = [];
  if (info.from && info.to) parts.push(info.from + '–' + info.to);
  if (info.lessons.length) parts.push(`${tk('school.hr', { n: info.lessons.length })}`);
  if (info.bring.length) parts.push((tk('school.dropsOff') + ' ') + skWhoText(info.bring));
  if (info.pick.length) parts.push((tk('school.picksUp').toLowerCase() + ' ') + skWhoText(info.pick));
  if (!parts.length) return skIsCourse(p) ? tk('school.noCourse') : skIsCare(p) ? tk('school.noCareHoursEntered') : tk('school.noLessonsEntered');
  return parts.join(' · ');
}
function skDueBadge(iso, done) {
  if (!skIso(iso)) return '';
  if (done) return `<span class="sk-badge ok">${tk('school.done')}</span>`;
  const d = skDaysBetween(skToday(), iso);
  if (d < 0) return `<span class="sk-badge urgent">${tk('school.overdue')}</span>`;
  if (d === 0) return `<span class="sk-badge urgent">${tk('school.date')}</span>`;
  if (d === 1) return `<span class="sk-badge warn">${tk('school.dueTomorrow')}</span>`;
  return `<span class="sk-badge${d <= 6 ? ' warn' : ''}">${tk('school.until', { skFmtDay: escapeHtml(skFmtDay(iso)) })}</span>`;
}
function skCardHead(title, btns) {
  return `<div class="flex items-center justify-between gap-2 mb-2"><div class="fz-h" style="margin-bottom:0">${title}</div><div class="flex items-center gap-1.5">${btns || ''}</div></div>`;
}
function skKiCheck() {
  if (skKiOn() || typeof recipeKiLoadStatus !== 'function') return;
  Promise.resolve(recipeKiLoadStatus()).then(() => { if (skKiOn() && currentView === 'family' && famTab === 'school' && !famDetailId) renderFamily(); }).catch(() => { /* offline */ });
}

/* ---------- Overview: today / tomorrow ---------- */
function skTodayCardHtml() {
  const profs = skProfiles();
  if (!profs.length) return '';
  const now = new Date();
  const tomorrow = now.getHours() >= 17;
  const iso = tomorrow ? skAddDays(skToday(), 1) : skToday();
  const today = skToday();
  const rows = skKids().map(skPlacesOf).reduce((a, l) => a.concat(l), []).map(p => {
    const m = memberById(p.memberId);
    const info = skDayInfo(p, iso);
    if (skIsCourse(p) && !info.closed && !info.from && !info.to) return '';   // no course that day
    return `<button type="button" class="sk-today-row" data-sk="open" data-id="${famAttr(p.memberId)}" data-place="${famAttr(p.id)}">
      ${skAvatar(m)}
      <span class="min-w-0 flex-1 text-left">
        <span class="block text-sm font-medium truncate">${escapeHtml(memberLabel(m))} <span class="text-ink/40 font-normal">· ${skIcon(p)} ${escapeHtml(skName(p))}</span></span>
        <span class="block text-[11px] ${info.closed ? 'text-red-600' : 'text-ink/55'}">${escapeHtml(skDayLine(p, info))}</span>
      </span>
      <span class="text-ink/30 text-lg leading-none">›</span>
    </button>`;
  }).join('');
  const kidIds = profs.map(p => p.memberId);
  const alerts = [];
  const letters = skLettersOf('').filter(l => !l.done && skIso(l.deadline) && skDaysBetween(today, l.deadline) <= 7 && l.memberIds.some(id => kidIds.includes(id)))
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  letters.slice(0, 4).forEach(l => {
    const a = skAction(l.action);
    alerts.push(`<button type="button" class="sk-alert" data-sk="openletter" data-id="${famAttr(l.id)}"><span>${a.icon}</span><span class="min-w-0 flex-1 text-left truncate">${escapeHtml(l.title)}</span>${skDueBadge(l.deadline, false)}</button>`);
  });
  const hwDue = skHomeworkOf('').filter(h => !h.done && skIso(h.due) && h.due <= skAddDays(today, 1) && kidIds.includes(h.memberId));
  if (hwDue.length) {
    const byKid = {};
    hwDue.forEach(h => { byKid[h.memberId] = (byKid[h.memberId] || 0) + 1; });
    Object.keys(byKid).forEach(mid => {
      alerts.push(`<button type="button" class="sk-alert" data-sk="open" data-id="${famAttr(mid)}"><span>📚</span><span class="min-w-0 flex-1 text-left truncate">${tk('school.homeworkOpen', { memberLabel: escapeHtml(memberLabel(memberById(mid))), v: byKid[mid] })}</span></button>`);
    });
  }
  const seenClosure = new Set();
  skClosuresOf('').filter(c => skIso(c.from) && (c.to || c.from) >= today && skDaysBetween(today, c.from) <= 14 && c.memberIds.some(id => kidIds.includes(id)))
    .sort((a, b) => a.from.localeCompare(b.from)).forEach(c => {
      if (seenClosure.has(c.id)) return;
      seenClosure.add(c.id);
      alerts.push(`<button type="button" class="sk-alert" data-sk="open" data-id="${famAttr(c.memberIds[0])}"><span>🚫</span><span class="min-w-0 flex-1 text-left truncate">${escapeHtml(c.reason || tk('school.closureDay'))} · ${escapeHtml(skNames(c.memberIds))}</span><span class="sk-badge warn">${escapeHtml(skRange(c.from, c.to))}</span></button>`);
    });
  return `<div class="fam-card">
    ${skCardHead(`🎒 ${tk('school.title')} · ${tomorrow ? tk('school.tomorrow') : tk('common.today')}`, `<button type="button" class="fz-mini-btn" data-famtabgo="school">${tk('school.all')}</button>`)}
    <div class="flex flex-col">${rows}</div>
    ${alerts.length ? `<div class="flex flex-col gap-1.5 mt-2">${alerts.join('')}</div>` : ''}
  </div>`;
}
// Profile of a person: short version
function skMemberCardHtml(m, p) {
  const today = skToday();
  const places = skPlacesOf(m.id);
  if (!places.length) return '';
  p = places[0];
  const lines = places.map(q => {
    const inf = skDayInfo(q, today);
    if (places.length > 1 && skIsCourse(q) && !inf.closed && !inf.from && !inf.to) return '';
    const pre = places.length > 1 ? `${skIcon(q)} ${escapeHtml(skName(q))}: ` : '';
    return `<div class="text-sm ${inf.closed ? 'text-red-600' : ''}">${pre}${escapeHtml(skDayLine(q, inf))}</div>`;
  }).join('');
  const hw = skHomeworkOf(m.id).filter(h => !h.done).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9'))).slice(0, 3);
  const letters = skLettersOf(m.id).filter(l => !l.done).sort((a, b) => String(a.deadline || '9').localeCompare(String(b.deadline || '9'))).slice(0, 3);
  const next = skClosuresOf(m.id).filter(c => skIso(c.from) && (c.to || c.from) >= today).sort((a, b) => a.from.localeCompare(b.from))[0];
  return `<div class="fam-card">
    ${skCardHead(places.length > 1 ? `🎒 ${tk('school.title')}` : `${skIcon(p)} ${escapeHtml(skName(p))}`, `<button type="button" class="fz-mini-btn" data-sk="open" data-id="${famAttr(m.id)}">${tk('shop.open')}</button>`)}
    ${lines}
    ${hw.length ? `<div class="mt-2">${hw.map(h => skHwRowHtml(h, true)).join('')}</div>` : ''}
    ${letters.length ? `<div class="mt-1">${letters.map(l => skLetterRowHtml(l, true)).join('')}</div>` : ''}
    ${next ? `<div class="text-[11px] text-ink/55 mt-2">🚫 ${escapeHtml(next.reason || tk('school.closureDay'))} · ${escapeHtml(skRange(next.from, next.to))}</div>` : ''}
  </div>`;
}

/* ---------- Tab "School & daycare" ---------- */
function skPaneHtml() {
  const profs = skProfiles();
  const can = skCanEdit();
  if (!profs.length) {
    return `<div class="fam-card text-center py-7 px-4">
      <div class="text-5xl mb-2">🎒</div>
      <div class="font-head text-lg mb-1">${tk('family.schoolDaycare')}</div>
      <p class="text-sm text-ink/55 mb-4">${tk('school.timetableHomeworkParentLetters')}</p>
      ${can ? ('<button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-sk="addkid">' + tk('school.setUpChild') + '</button>') : ('<p class="text-xs text-ink/40">' + tk('school.adultFamilyCanSet') + '</p>')}
    </div>`;
  }
  const kids = skKids();
  if (!kids.includes(skKid)) skKid = kids[0];
  const places = skPlacesOf(skKid);
  let p = skPlaceById(skPlace);
  if (!p || p.memberId !== skKid) { p = places[0]; skPlace = p.id; }
  const m = memberById(skKid);
  const free = members.filter(x => !famIsPet(x) && !skProfile(x.id));
  const chips = kids.map(id => {
    const mm = memberById(id);
    return `<button type="button" class="fz-filter-chip sk-kid-chip${id === skKid ? ' active' : ''}" data-sk="kid" data-id="${famAttr(id)}">${skAvatar(mm)}<span>${escapeHtml(memberLabel(mm))}</span></button>`;
  }).join('') + (can && free.length ? `<button type="button" class="fz-filter-chip sk-kid-chip" data-sk="addkid">${tk('school.child')}</button>` : '');
  // entries of the child (school, after-school care, course …)
  const placeChips = places.length > 1 || can ? `<div class="fam-chip-row sk-place-row" style="padding-bottom:2px">${places.map(q => `<button type="button" class="fz-filter-chip sk-place-chip${q.id === p.id ? ' active' : ''}" data-sk="place" data-id="${famAttr(q.id)}"><span class="fz-ti">${skIcon(q)}</span><span>${escapeHtml(skName(q))}</span></button>`).join('')}${can ? `<button type="button" class="fz-filter-chip sk-place-chip sk-place-add" data-sk="addplace" data-id="${famAttr(skKid)}">${tk('school.addPlace')}</button>` : ''}</div>` : '';
  return `
    <div class="fam-chip-row" style="padding-bottom:2px">${chips}</div>
    ${placeChips}
    ${skHeroHtml(p, m)}
    ${skHasLessons(p) ? skTimetableHtml(p) : ''}
    ${skDaysCardHtml(p)}
    ${skHasHomework(p) ? skHomeworkCardHtml(p) : ''}
    ${skLettersCardHtml(p)}
    ${skClosuresCardHtml(p)}`;
}
function skHeroHtml(p, m) {
  const sub = [p.group, p.contact].filter(x => String(x || '').trim()).join(' · ');
  const today = skToday();
  const info = skDayInfo(p, today);
  const tm = skDayInfo(p, skAddDays(today, 1));
  return `<div class="fam-card">
    <div class="flex items-start gap-3">
      <span class="sk-hero-ic" style="--sk:${famAttr(famColor(m))}">${skIcon(p)}</span>
      <div class="min-w-0 flex-1">
        <div class="font-head text-lg leading-tight">${escapeHtml(skName(p))}</div>
        <div class="text-xs text-ink/55 mt-0.5">${escapeHtml([String(p.name || '').trim() ? skTypeLabel(p) : '', sub].filter(Boolean).join(' · '))}</div>
      </div>
      ${skCanEdit() ? `<button type="button" class="fz-mini-btn" data-sk="editprofile" data-id="${famAttr(p.id)}">${tk('common.edit')}</button>` : ''}
    </div>
    <div class="sk-daygrid mt-3">
      <div><span class="sk-k">${tk('common.today')}</span><span class="${info.closed ? 'text-red-600' : ''}">${escapeHtml(skDayLine(p, info))}</span></div>
      <div><span class="sk-k">${tk('school.tomorrow')}</span><span class="${tm.closed ? 'text-red-600' : ''}">${escapeHtml(skDayLine(p, tm))}</span></div>
    </div>
    ${(p.phone || p.email) ? `<div class="flex flex-wrap gap-2 mt-3">
      ${p.phone ? `<a class="fz-mini-btn" href="${famAttr(famTel(p.phone))}">${tk('family.call')}</a>` : ''}
      ${p.email ? `<a class="fz-mini-btn" href="mailto:${famAttr(p.email)}">${tk('school.email')}</a>` : ''}
    </div>` : ''}
    ${p.note ? `<div class="text-xs text-ink/60 mt-3" style="white-space:pre-wrap">${escapeHtml(p.note)}</div>` : ''}
  </div>`;
}
function skTimetableHtml(p) {
  const can = skCanEdit();
  const times = skTimes(p);
  const ki = skKiOn() && can;
  const busy = skKiBusy === p.id;
  const btns = [
    ki ? `<button type="button" class="fz-mini-btn" data-sk="kiplan" data-id="${famAttr(p.id)}"${busy ? ' disabled' : ''}>${tk('school.photo')}</button>` : '',
    can ? `<button type="button" class="fz-mini-btn" data-sk="times" data-id="${famAttr(p.id)}">${tk('school.times')}</button>` : '',
  ].join('');
  const msg = skKiMsg && skKiMsg.placeId === p.id ? `<p class="text-xs mb-2 ${skKiMsg.bad ? 'text-red-500' : 'text-ink/55'}">${escapeHtml(skKiMsg.text)}</p>` : '';
  if (!times.length) {
    return `<div class="fam-card">${skCardHead(tk('school.timetable'), btns)}${msg}
      <p class="text-sm text-ink/50">${ki ? tk('school.noTimetableYetSet') : tk('school.noTimetableYetSet2')}</p>
      ${can ? `<button type="button" class="fz-mini-btn primary mt-3" data-sk="times" data-id="${famAttr(p.id)}">${tk('school.setLessonTimes')}</button>` : ''}
    </div>`;
  }
  // A/B weeks: switch between the two plans; the current week is marked
  const wk = skShownWeek(p);
  const nowWk = skWeekOf(p, skToday());
  const abRow = p.ab ? `<div class="sk-ab-row">${['A', 'B'].map(w => `<button type="button" class="fz-filter-chip sk-ab-chip${w === wk ? ' active' : ''}" data-sk="abweek" data-id="${famAttr(p.id)}" data-v="${w}">${escapeHtml(skWeekName(w))}${w === nowWk ? ' <span class="sk-ab-now">•</span>' : ''}</button>`).join('')}<span class="text-[11px] text-ink/45">${escapeHtml(tk('school.thisWeek', { week: skWeekName(nowWk || 'A') }))}</span></div>` : '';
  const wdToday = wk === (nowWk || 'A') ? new Date().getDay() : -1;
  const lessons = (p.lessons || []).filter(l => l && String(l.subject || '').trim() && skLessonWk(l) === wk);
  const head = `<tr><th></th>${SK_DAYS.map(([n, s]) => `<th class="${n === wdToday ? 'today' : ''}">${s}</th>`).join('')}</tr>`;
  const body = times.map((t, i) => `<tr>
      <td class="sk-slot"><b>${i + 1}.</b><br>${escapeHtml(t.from)}<br>${escapeHtml(t.to)}</td>
      ${SK_DAYS.map(([n]) => {
        const l = lessons.find(x => Number(x.day) === n && x.slot === t.id);
        const inner = l ? `<span>${escapeHtml(l.subject)}</span>${l.room ? `<small>${escapeHtml(l.room)}</small>` : ''}` : '';
        const cls = `sk-cell${l ? ' has' : ''}${can ? ' can' : ''}`;
        const attrs = can ? ` data-sk="lesson" data-id="${famAttr(p.id)}" data-day="${n}" data-slot="${famAttr(t.id)}" data-wk="${wk}"` : '';
        return `<td class="${n === wdToday ? 'today' : ''}"><${can ? 'button type="button"' : 'div'} class="${cls}"${l ? ` style="--sk:${skColor(l.subject)}"` : ''}${attrs}>${inner}</${can ? 'button' : 'div'}></td>`;
      }).join('')}
    </tr>`).join('');
  return `<div class="fam-card">${skCardHead(tk('school.timetable'), btns)}${msg}${abRow}
    ${busy ? '<p class="text-xs text-ink/55 mb-2">' + tk('school.aiReadingTimetable') + '</p>' : ''}
    <div class="sk-tt-wrap"><table class="sk-tt">${head}${body}</table></div>
    ${can && !lessons.length ? ('<p class="text-[11px] text-ink/45 mt-2">' + tk('school.tapCellEnterSubject') + '</p>') : ''}
  </div>`;
}
function skDaysCardHtml(p) {
  const care = skIsCare(p);
  const course = skIsCourse(p);
  const rows = (course ? SK_DAYS_ALL : SK_DAYS).map(([n, , long]) => {
    const d = skDayPlan(p, n);
    if (course && !d.from && !d.to && !skWho(d, 'bring').length && !skWho(d, 'pick').length) return '';
    const ls = skHasLessons(p) ? skLessonsOn(p, n) : [];
    const from = skTimeOk(d.from) ? d.from : (ls.length ? ls[0].time.from : '');
    const to = skTimeOk(d.to) ? d.to : (ls.length ? ls[ls.length - 1].time.to : '');
    const bring = skWho(d, 'bring'), pick = skWho(d, 'pick');
    const who = [bring.length ? '→ ' + skWhoText(bring) : '', pick.length ? '← ' + skWhoText(pick) : ''].filter(Boolean).join('  ');
    return `<div class="sk-dayrow">
      <span class="sk-dayname">${long}</span>
      <span class="sk-daytime">${from && to ? escapeHtml(from + '–' + to) : '–'}</span>
      <span class="sk-daywho">${escapeHtml(who)}</span>
    </div>`;
  }).join('');
  const any = SK_DAYS_ALL.some(([n]) => { const d = skDayPlan(p, n); return d.from || d.to || skWho(d, 'bring').length || skWho(d, 'pick').length; });
  return `<div class="fam-card">
    ${skCardHead(course ? tk('school.courseTimes') : care ? tk('school.careHours') : tk('school.dropOffPickUp'), skCanEdit() ? `<button type="button" class="fz-mini-btn" data-sk="days" data-id="${famAttr(p.id)}">${tk('common.edit')}</button>` : '')}
    ${rows}
    ${!any ? `<p class="text-[11px] text-ink/45 mt-2">${course ? tk('school.enterCourseTimes') : care ? tk('school.enterCareHoursWho') : tk('school.whoDropsOffWho')}</p>` : '<p class="text-[11px] text-ink/40 mt-2">' + tk('school.dropPickLegend') + '</p>'}
  </div>`;
}
function skHwRowHtml(h, compact) {
  const subj = String(h.subject || '').trim();
  return `<div class="sk-row${h.done ? ' done' : ''}">
    <button type="button" class="sk-chk${h.done ? ' on' : ''}" data-sk="hwtoggle" data-id="${famAttr(h.id)}"${skCanTick() ? '' : ' disabled'} aria-label="${escapeHtml(tk('school.done2'))}">✓</button>
    <${skCanEdit() ? 'button type="button"' : 'div'} class="sk-main"${skCanEdit() ? ` data-sk="hw" data-id="${famAttr(h.id)}"` : ''}>
      <div class="sk-t">${subj ? `<span class="sk-subj" style="--sk:${skColor(subj)}"></span><b>${escapeHtml(subj)}</b>${h.text ? ': ' : ''}` : ''}${escapeHtml(h.text || '')}</div>
      ${compact ? '' : (h.due ? `<div class="sk-s">${skDueBadge(h.due, h.done)}</div>` : '')}
    </${skCanEdit() ? 'button' : 'div'}>
    ${compact && h.due ? skDueBadge(h.due, h.done) : ''}
  </div>`;
}
function skHomeworkCardHtml(p) {
  const all = skHwOfPlace(p);
  const open = all.filter(h => !h.done).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
  const done = all.filter(h => h.done).sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || '')));
  return `<div class="fam-card">
    ${skCardHead(tk('school.homework'), skCanEdit() ? `<button type="button" class="fz-mini-btn primary" data-sk="hwnew" data-id="${famAttr(p.id)}">${tk('school.new')}</button>` : '')}
    ${open.length ? open.map(h => skHwRowHtml(h)).join('') : ('<p class="text-sm text-ink/45">' + tk('school.noOpenHomework') + '</p>')}
    ${done.length ? `<button type="button" class="text-[11px] text-ink/50 hover:text-pine mt-2" data-sk="showdone">${skShowDone ? tk('school.hideCompleted') : `${tk('school.showCompleted', { n: done.length })}`}</button>
      ${skShowDone ? `<div class="mt-1">${done.slice(0, 20).map(h => skHwRowHtml(h)).join('')}</div>` : ''}` : ''}
  </div>`;
}
function skLetterRowHtml(l, compact) {
  const a = skAction(l.action);
  const facts = [l.sender, l.amount !== '' && l.amount != null && isFinite(Number(l.amount)) && Number(l.amount) > 0 ? fmtEur(Number(l.amount)) : '', compact ? '' : (l.memberIds.length > 1 ? skNames(l.memberIds) : '')].filter(Boolean).join(' · ');
  const task = l.taskId && !l.done && typeof taskRecords !== 'undefined' && taskRecords.some(t => t.id === l.taskId) ? ' · 🔔' : '';
  return `<div class="sk-row${l.done ? ' done' : ''}">
    <button type="button" class="sk-chk${l.done ? ' on' : ''}" data-sk="letterdone" data-id="${famAttr(l.id)}"${skCanEdit() ? '' : ' disabled'} aria-label="${escapeHtml(tk('school.done2'))}">✓</button>
    <${skCanEdit() ? 'button type="button"' : 'div'} class="sk-main"${skCanEdit() ? ` data-sk="letter" data-id="${famAttr(l.id)}"` : ''}>
      <div class="sk-t">${a.icon} ${escapeHtml(l.title)}</div>
      ${!compact && (facts || l.deadline || task) ? `<div class="sk-s">${l.deadline ? skDueBadge(l.deadline, l.done) + ' ' : ''}${escapeHtml(facts)}${task}</div>` : ''}
    </${skCanEdit() ? 'button' : 'div'}>
    ${compact && l.deadline ? skDueBadge(l.deadline, l.done) : ''}
  </div>`;
}
function skLettersCardHtml(p) {
  const all = skLettersOfPlace(p);
  const open = all.filter(l => !l.done).sort((a, b) => String(a.deadline || '9').localeCompare(String(b.deadline || '9')));
  const done = all.filter(l => l.done).sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || '')));
  const can = skCanEdit();
  return `<div class="fam-card">
    ${skCardHead(tk('school.parentLetters'), can ? `${skKiOn() ? `<button type="button" class="fz-mini-btn" data-sk="letterki" data-id="${famAttr(p.id)}">${tk('school.photo')}</button>` : ''}<button type="button" class="fz-mini-btn primary" data-sk="letternew" data-id="${famAttr(p.id)}">${tk('school.new')}</button>` : '')}
    ${open.length ? open.map(l => skLetterRowHtml(l)).join('') : ('<p class="text-sm text-ink/45">' + tk('school.noOpenParentLetters') + '</p>')}
    ${done.length ? `<button type="button" class="text-[11px] text-ink/50 hover:text-pine mt-2" data-sk="showdone">${skShowDone ? tk('school.hideCompleted') : `${tk('school.showCompleted', { n: done.length })}`}</button>
      ${skShowDone ? `<div class="mt-1">${done.slice(0, 20).map(l => skLetterRowHtml(l)).join('')}</div>` : ''}` : ''}
  </div>`;
}
function skClosuresCardHtml(p) {
  const today = skToday();
  const list = skClosuresOf(p.memberId).filter(c => skForPlace(c, p) && skIso(c.from) && (skIso(c.to) ? c.to : c.from) >= today).sort((a, b) => a.from.localeCompare(b.from));
  const can = skCanEdit();
  return `<div class="fam-card">
    ${skCardHead(tk('school.closureDays'), can ? `<button type="button" class="fz-mini-btn primary" data-sk="closurenew" data-id="${famAttr(p.id)}">${tk('school.new')}</button>` : '')}
    ${list.length ? list.map(c => {
      const days = skDaysBetween(c.from, skIso(c.to) ? c.to : c.from) + 1;
      return `<div class="sk-row">
        <span class="sk-chk sk-cal">📅</span>
        <${can ? 'button type="button"' : 'div'} class="sk-main"${can ? ` data-sk="closure" data-id="${famAttr(c.id)}"` : ''}>
          <div class="sk-t">${escapeHtml(c.reason || tk('school.closureDay'))}</div>
          <div class="sk-s">${escapeHtml(skRange(c.from, c.to))}${days > 1 ? ` ${tk('school.days', { days })}` : ''}${c.memberIds.length > 1 ? ' · ' + escapeHtml(skNames(c.memberIds)) : ''}</div>
        </${can ? 'button' : 'div'}>
      </div>`;
    }).join('') : ('<p class="text-sm text-ink/45">' + tk('school.noUpcomingClosureDays') + '</p>')}
    <p class="text-[11px] text-ink/40 mt-2">${tk('school.closureDaysParentLetter')}</p>
  </div>`;
}

/* ---------- Saving ---------- */
function skPrune() {
  const today = skToday();
  const old = skAddDays(today, -30);
  schoolHomework = (schoolHomework || []).filter(h => !(h.done && String(h.doneAt || '').slice(0, 10) < old));
  const oldL = skAddDays(today, -180);
  schoolLetters = (schoolLetters || []).filter(l => !(l.done && String(l.doneAt || '').slice(0, 10) < oldL));
  const oldC = skAddDays(today, -60);
  schoolClosures = (schoolClosures || []).filter(c => (skIso(c.to) ? c.to : c.from) >= oldC);
}
function skCommit(calendar) {
  skPrune();
  persistState();
  if (calendar) { skCalSig = ''; try { rebuildEvents(); renderCalendar(); } catch (e) { /* calendar not built yet */ } }
  try { if (kidPageMemberId) renderKidPage(); } catch (e) { /* ignore */ }
  renderFamily();
}
function skUpsert(listName, item) {
  const list = (listName === 'profiles' ? schoolProfiles : listName === 'hw' ? schoolHomework : listName === 'letters' ? schoolLetters : schoolClosures) || [];
  const next = list.some(x => x.id === item.id) ? list.map(x => x.id === item.id ? item : x) : [...list, item];
  if (listName === 'profiles') schoolProfiles = next;
  else if (listName === 'hw') schoolHomework = next;
  else if (listName === 'letters') schoolLetters = next;
  else schoolClosures = next;
}
function skToggleHomework(id) {
  if (!skCanTick()) return;
  const h = skHomeworkOf('').find(x => x.id === id);
  if (!h) return;
  const done = !h.done;
  skUpsert('hw', { ...h, done, doneAt: done ? new Date().toISOString() : '' });
  skCommit(false);
}
function skTaskOf(l) { return l && l.taskId && typeof taskRecords !== 'undefined' ? (taskRecords.find(t => t.id === l.taskId) || null) : null; }
function skTaskTitle(l) {
  const a = skAction(l.action);
  const names = skNames(l.memberIds);
  return (a.icon + ' ' + (a.id === 'read' ? tk('school.readLetter') : a.label) + ': ' + l.title + (names ? ' (' + names + ')' : '')).slice(0, 200);
}
// Create, change, tick off or remove the task for a parent letter
function skSyncLetterTask(l, prev) {
  if (typeof queueTaskSave !== 'function') return l;
  const task = skTaskOf(prev || l);
  const want = !!(l.taskOn && skIso(l.deadline) && Array.isArray(l.taskFor) && l.taskFor.length && !l.done);
  let changed = false;
  if (want) {
    const notes = buildAssignedNotes([l.sender ? (tk('school.from') + ' ') + l.sender : '', l.note || ''].filter(Boolean).join('\n'), l.taskFor);
    const payload = { id: task ? task.id : newRecordId(), title: skTaskTitle(l), notes, dueDate: l.deadline, fromTime: '', toTime: '' };
    const same = task && task.title === payload.title && task.dueDate === payload.dueDate && String(task.notes || '') === payload.notes;
    if (!same) { queueTaskSave(payload, !task); changed = true; }
    if (task && task.done) { queueTaskDone(task.id, false); changed = true; }
    l = { ...l, taskId: payload.id };
  } else if (task) {
    if (l.done) { if (!task.done) { queueTaskDone(task.id, true); changed = true; } }
    else { queueTaskDelete(task.id); changed = true; l = { ...l, taskId: '' }; }
  }
  if (changed) { try { rebuildTaskRecords(); renderTasks(); flushOutbox(); } catch (e) { /* ignore */ } }
  return l;
}
/* Ticking off the task of a letter with an amount (since 1.168.0): short popup "paid?" - books the amount in Finance
   (category children) on request; the letter is done either way. Letters without an amount are ticked off right away. */
function skTaskAction(task) {
  if (!task || task.done || isCurrentUserGuest() || typeof fzOpenModal2 !== 'function') return null;
  const l = (schoolLetters || []).find(x => x.taskId === task.id && !x.done);
  if (!l || !(Number(l.amount) > 0)) return null;
  return { label: tk('qdone.letterAction'), run: () => skOpenLetterDone(l.id, task.id) };
}
function skOpenLetterDone(letterId, taskId) {
  const l = (schoolLetters || []).find(x => x.id === letterId);
  if (!l) return;
  const fin = typeof finance !== 'undefined' && finance && typeof finQueueSave === 'function' && isViewAllowed('finance');
  const amount = Math.round(Number(l.amount) * 100) / 100;
  fzOpenModal2(`
    <h3 class="font-head text-lg mb-1 pr-6">✉️ ${escapeHtml(l.title || tk('school.parentLetter'))}</h3>
    <div class="text-xs text-ink/50 mb-3">${escapeHtml([l.sender, fmtEur(amount)].filter(Boolean).join(' · '))}</div>
    ${fin ? `<label class="flex items-start gap-2.5 rounded-xl border border-ink/10 px-3 py-2.5 mb-3 cursor-pointer">
      <input id="skqBook" type="checkbox" checked class="shrink-0 w-4 h-4 mt-0.5" />
      <span class="min-w-0"><span class="block text-sm font-medium">${escapeHtml(tk('qdone.letterBook', { amount: fmtEur(amount) }))}</span>
      <span class="block text-[11px] text-ink/45 leading-snug">${escapeHtml(tk('qdone.letterBookHint'))}</span></span>
    </label>
    ${fzSel('skqPaidBy', tk('fin.csv.paidBy'), fzMemberOptions(), currentMember() ? currentMember().id : '')}` : ''}
    <div class="flex items-center gap-2 mt-3">
      <div class="flex-1"></div>
      <button type="button" id="skqCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${tk('common.cancel')}</button>
      <button type="button" id="skqSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">✓ ${escapeHtml(tk('school.done2'))}</button>
    </div>`, () => {
    document.getElementById('skqCancel').addEventListener('click', fzCloseModal2);
    document.getElementById('skqSave').addEventListener('click', () => {
      const book = fin && document.getElementById('skqBook').checked;
      if (book) {
        finQueueSave({
          id: newRecordId(), amount, date: finTodayIso(), category: 'children',
          title: l.title || tk('school.parentLetter'), note: l.sender || '', paidBy: fzVal('skqPaidBy'), link: '',
          store: '', listId: '', items: [], createdBy: (currentUser() && currentUser().id) || '', created: new Date().toISOString(),
        });
      }
      fzCloseModal2();
      queueTaskDone(taskId, true);
      try { rebuildTaskRecords(); renderTasks(); flushOutbox(); } catch (e) { /* ignore */ }
      skSyncFromTasks();
      if (currentView === 'family') renderFamily();
      finShowToast(book ? tk('qdone.letterBooked', { amount: fmtEur(amount) }) : tk('pet.done'));
    });
  });
}
// Task ticked off (also on another device) → letter done
function skSyncFromTasks() {
  if (isCurrentUserGuest() || typeof taskRecordsLoaded === 'undefined' || !taskRecordsLoaded) return;
  let changed = false;
  schoolLetters = (schoolLetters || []).map(l => {
    if (l.done || !l.taskId) return l;
    const t = skTaskOf(l);
    if (!t || !t.done) return l;
    changed = true;
    return { ...l, done: true, doneAt: t.doneAt || new Date().toISOString() };
  });
  if (changed) { persistState(); skCalSig = ''; try { rebuildEvents(); renderCalendar(); } catch (e) { /* ignore */ } }
}
function skToggleLetter(id) {
  if (!skCanEdit()) return;
  const l = skLettersOf('').find(x => x.id === id);
  if (!l) return;
  const done = !l.done;
  let next = { ...l, done, doneAt: done ? new Date().toISOString() : '' };
  const task = skTaskOf(l);
  if (task && typeof queueTaskDone === 'function') {
    queueTaskDone(task.id, done);
    try { rebuildTaskRecords(); renderTasks(); flushOutbox(); } catch (e) { /* ignore */ }
  } else if (!done) {
    next = skSyncLetterTask(next, l);
  }
  skUpsert('letters', next);
  skCommit(true);
}

/* ---------- Calendar: closure days and deadlines ---------- */
function schoolCalendarEvents() {
  const sig = JSON.stringify([schoolClosures, (schoolLetters || []).map(l => [l.id, l.deadline, l.done, l.title, l.action, l.memberIds]), skProfiles().map(p => [p.id, p.memberId, p.name, p.type]), members.map(m => [m.id, m.name, m.color, m.role, m.displayMode])]);
  if (sig === skCalSig) return skCalList;
  const out = [];
  const mk = (id, date, title, desc, color) => ({
    id, date, time: '', endTime: null, title, memberId: null, location: '', description: desc,
    fullDayFiller: false, pinnHref: '', pinnCalName: '', isRecurring: false, pinnHoliday: 'school', pinnColor: color,
  });
  (schoolClosures || []).forEach(c => {
    if (!c || !skIso(c.from) || !Array.isArray(c.memberIds)) return;
    const ids = c.memberIds.filter(id => memberById(id));
    if (!ids.length) return;
    const to = skIso(c.to) && c.to >= c.from ? c.to : c.from;
    const places = [...new Set(ids.map(id => skPlacesOf(id).filter(q => skForPlace(c, q))).reduce((a, l) => a.concat(l), []).map(skName))].join(', ');
    const title = (c.reason || tk('school.closureDay')) + ' · ' + skNames(ids);
    const desc = tk('school.closureDay') + (places ? ' – ' + places : '') + ': ' + famFmtDate(c.from) + (to !== c.from ? ' – ' + famFmtDate(to) : '');
    let d = c.from, guard = 0;
    while (d <= to && guard++ < 120) {
      const wd = skWeekday(d);
      if (wd !== 0 && wd !== 6) out.push(mk('pinn-sk-' + c.id + '-' + d, d, '🚫 ' + title, desc, skKidColor(ids)));
      d = skAddDays(d, 1);
    }
  });
  (schoolLetters || []).forEach(l => {
    if (!l || l.done || !skIso(l.deadline) || !Array.isArray(l.memberIds)) return;
    const a = skAction(l.action);
    out.push(mk('pinn-sb-' + l.id, l.deadline, a.icon + ' ' + l.title + (l.memberIds.length ? ' · ' + skNames(l.memberIds) : ''),
      tk('school.parentLetter') + (l.sender ? ' – ' + l.sender : '') + ': ' + a.label + (' ' + tk('shop.to') + ' ') + famFmtDate(l.deadline), skKidColor(l.memberIds)));
  });
  skCalSig = sig;
  skCalList = out;
  return out;
}

/* ---------- Child page: homework ---------- */
function kidHomeworkHtml(m) {
  if (!m || !skPlacesOf(m.id).some(skHasHomework)) return '';
  const today = skToday();
  const tomorrow = skAddDays(today, 1);
  const list = skHomeworkOf(m.id).filter(h => (!h.done && (!h.due || h.due <= tomorrow)) || (h.done && String(h.doneAt || '').slice(0, 10) === today))
    .sort((a, b) => (a.done - b.done) || String(a.due || '').localeCompare(String(b.due || '')));
  if (!list.length) return '';
  return `<div class="kid-hw">
    <div class="kid-hw-h">${tk('school.homework')}</div>
    ${list.map(h => `<button type="button" class="kid-hw-row${h.done ? ' done' : ''}" data-khw="${kidAttr(h.id)}">
      <span class="kid-hw-chk">${h.done ? '✓' : ''}</span>
      <span class="kid-hw-t">${h.subject ? `<b>${escapeHtml(h.subject)}</b> ` : ''}${escapeHtml(h.text || '')}</span>
    </button>`).join('')}
  </div>`;
}

/* ---------- Popups ---------- */
function skErr(msg) { fzShowErr('skErr', msg); }
function skFooter(canDelete, delLabel) {
  return `<p id="skErr" class="hidden text-xs text-red-500 mt-1 mb-2"></p>
    <div class="flex items-center justify-between gap-2 mt-4">
      ${canDelete ? `<button type="button" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50" data-skm="del">${delLabel || tk('loc.delete')}</button>` : '<span></span>'}
      <div class="flex gap-2">
        <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-skm="cancel">${tk('common.cancel')}</button>
        <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-skm="save">${tk('common.save')}</button>
      </div>
    </div>`;
}
function skKidChips(selected, field) {
  const profs = skProfiles();
  if (profs.length < 2) return '';
  return `<label class="fz-lbl">${tk('depot.text')}</label><div class="flex flex-wrap gap-1.5 mb-3">${profs.map(p => {
    const m = memberById(p.memberId);
    return `<button type="button" class="fz-filter-chip sk-kid-chip${selected.includes(p.memberId) ? ' active' : ''}" data-skm="${field}" data-id="${famAttr(p.memberId)}">${skAvatar(m)}<span>${escapeHtml(memberLabel(m))}</span></button>`;
  }).join('')}</div>`;
}
// "Belongs to": entries of the chosen children (only shown when one of them has more than one entry). field = state key of the list.
function skPlacePickHtml(kids, chosen, multi) {
  // homework (multi false): only entries with homework (school, course)
  const of = (id) => skPlacesOf(id).filter(q => multi || skHasHomework(q));
  const list = kids.map(of).reduce((a, l) => a.concat(l), []);
  if (!kids.some(id => of(id).length > 1)) return '';
  const many = kids.length > 1;
  const chip = (id, label, on) => `<button type="button" class="fz-filter-chip sk-place-chip${on ? ' active' : ''}" data-skm="place" data-id="${famAttr(id)}">${label}</button>`;
  return `<label class="fz-lbl">${tk('school.belongsTo')}</label><div class="flex flex-wrap gap-1.5 mb-3">${multi ? chip('', escapeHtml(tk('school.allPlaces')), !chosen.length) : ''}${list.map(q => chip(q.id, `<span class="fz-ti">${skIcon(q)}</span>${escapeHtml(skName(q))}${many ? ' · ' + escapeHtml(memberLabel(memberById(q.memberId))) : ''}`, chosen.includes(q.id))).join('')}</div>`;
}
function skRenderPlacePick() {
  const st = skModal;
  const box = document.getElementById('skPlaceBox');
  if (!st || !box) return;
  const kids = st.kind === 'hw' ? [st.memberId] : st.kids;
  st.places = (st.places || []).filter(id => { const q = skPlaceById(id); return q && kids.includes(q.memberId); });
  box.innerHTML = skPlacePickHtml(kids, st.places, st.kind !== 'hw');
}
// Several people for drop-off / pick-up (1.2.0): chips of the family members (tap = on/off), own names (e.g. grandma) as chips with ×;
// the chosen list stands as JSON in the hidden field <id>
function skWhoField(id, label, list) {
  return `<div class="fz-field"><span class="fz-lbl">${escapeHtml(label)}</span>
    <div class="sk-who" data-skwho="${id}">${skWhoChips(id, list)}</div>
    <div class="sk-who-add"><input type="text" class="fz-in" id="${id}_in" data-skwhoin="${id}" maxlength="40" autocomplete="off" placeholder="${famAttr(tk('school.whoOtherPh'))}" aria-label="${famAttr(tk('school.whoOtherPh'))}">
      <button type="button" class="fz-mini-btn" data-skm="whoadd" data-for="${id}">＋ ${escapeHtml(tk('school.whoAdd'))}</button></div>
    <input type="hidden" id="${id}" value="${famAttr(JSON.stringify(list))}"></div>`;
}
function skWhoChips(id, list) {
  const own = list.filter(t => t.startsWith('n:'));
  return members.filter(m => !famIsPet(m)).map(m => `<button type="button" class="fz-filter-chip${list.includes(m.id) ? ' active' : ''}" data-skm="who" data-for="${id}" data-v="${famAttr(m.id)}" aria-pressed="${list.includes(m.id)}">${escapeHtml(memberLabel(m))}</button>`).join('')
    + own.map(t => `<button type="button" class="fz-filter-chip active sk-who-own" data-skm="who" data-for="${id}" data-v="${famAttr(t)}" aria-label="${famAttr(tk('common.remove') + ': ' + t.slice(2))}">${escapeHtml(t.slice(2))} ×</button>`).join('');
}
function skWhoGet(id) { try { const v = JSON.parse(famVal(id) || '[]'); return Array.isArray(v) ? v.filter(t => typeof t === 'string') : []; } catch (e) { return []; } }
function skWhoSet(id, list) {
  const el = document.getElementById(id), box = document.querySelector(`[data-skwho="${id}"]`);
  if (el) el.value = JSON.stringify(list);
  if (box) box.innerHTML = skWhoChips(id, list);
}
// a typed name becomes a chip (button, Enter or leaving the field)
function skWhoAddTyped(id) {
  const input = document.getElementById(id + '_in');
  const name = input ? input.value.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
  if (!name) return;
  const list = skWhoGet(id);
  if (!list.some(t => t.toLowerCase() === ('n:' + name).toLowerCase())) list.push('n:' + name);
  input.value = '';
  skWhoSet(id, list);
}
function skOpen(html, state, onReady) {
  skModal = state;
  famOpenModal(html, onReady);
}
function skClose() { famCloseModal(); skModal = null; }

// An entry of a child (school, daycare, after-school care, course/club). pid = entry to change; preset = child of a new entry.
function skOpenProfile(pid, preset) {
  if (!skCanEdit()) return;
  const p = skPlaceById(pid);
  const people = members.filter(x => !famIsPet(x));
  if (!p && !people.length) return;
  const free = people.filter(x => !skProfile(x.id));
  const pick = p ? p.memberId : (preset && people.some(x => x.id === preset) ? preset : (free[0] || people[0]).id);
  const more = !p && !!skProfile(pick);
  const type = p ? skType(p) : 'school';
  const html = `
    <h3 class="font-head text-lg mb-1">${p ? (tk('school.schoolDaycare') + ' ') + escapeHtml(memberLabel(memberById(p.memberId))) : more ? escapeHtml(tk('school.newPlaceFor', { name: memberLabelRaw(memberById(pick)) })) : tk('school.setUpSchoolDaycare')}</h3>
    <p class="text-xs text-ink/50 mb-4">${more ? tk('school.newPlaceHint') : tk('school.timetableHomeworkParentLetters2')}</p>
    ${p || more ? '' : `<div class="fz-field"><label class="fz-lbl" for="skP_member">${tk('school.child2')}</label><select id="skP_member" class="fz-in">${people.map(x => `<option value="${famAttr(x.id)}"${x.id === pick ? ' selected' : ''}>${escapeHtml(memberLabel(x))}</option>`).join('')}</select></div>`}
    <div class="fz-type-row mb-3">
      ${SK_TYPES.map(([t, icon]) => `<button type="button" class="fz-type-chip${t === type ? ' active' : ''}" data-skm="type" data-v="${t}"><span class="fz-ti">${icon}</span>${escapeHtml(skTypeLabel({ type: t }))}</button>`).join('')}
    </div>
    ${fzIn('skP_name', tk('school.nameSchoolDaycare'), p ? p.name : '', { ph: tk('school.eGParkPrimary'), max: 120 })}
    <div class="fz-grid2">
      ${fzIn('skP_group', tk('school.classGroup'), p ? p.group : '', { ph: '3b', max: 60 })}
      ${fzIn('skP_contact', tk('school.teacherCarer'), p ? p.contact : '', { ph: tk('school.eGMrsMiller'), max: 80 })}
    </div>
    <div class="fz-grid2">
      ${fzIn('skP_phone', tk('contract.phone'), p ? p.phone : '', { type: 'tel', mode: 'tel', max: 40 })}
      ${fzIn('skP_email', tk('contract.email'), p ? p.email : '', { type: 'email', mode: 'email', max: 120 })}
    </div>
    <div id="skP_abBox" class="${type === 'school' ? '' : 'hidden'}">
      <label class="fz-check"><input type="checkbox" id="skP_ab"${p && p.ab ? ' checked' : ''} /><span>${tk('school.abWeeks')}<span class="block text-[11px] text-ink/45">${tk('school.abHint')}</span></span></label>
      <div id="skP_abStartBox" class="${p && p.ab ? '' : 'hidden'}">${fzIn('skP_abStart', tk('school.abStart'), p && skIso(p.abStart) ? p.abStart : skMonday(skToday()), { type: 'date' })}</div>
    </div>
    ${famTa('skP_note', tk('event.notes'), p ? p.note : '', tk('school.eGReportSick'))}
    ${skFooter(!!p, tk('common.remove'))}`;
  skOpen(html, { kind: 'profile', id: p ? p.id : '', memberId: p ? p.memberId : (more ? pick : ''), type });
}
function skSaveProfile() {
  const st = skModal;
  const mid = st.memberId || famVal('skP_member');
  if (!memberById(mid)) return skErr(tk('school.pleaseChooseChild'));
  const old = skPlaceById(st.id);
  const type = SK_TYPES.some(x => x[0] === st.type) ? st.type : 'school';
  const ab = type === 'school' && fzChecked('skP_ab');
  const abStart = famVal('skP_abStart');
  // the first entry of a child keeps the ID of the child (like 1.0.x), every further one gets its own
  const id = old ? old.id : (skPlaceById(mid) ? newRecordId() : mid);
  skUpsert('profiles', {
    ...(old || {}),
    id, memberId: mid, type,
    name: famVal('skP_name'), group: famVal('skP_group'), contact: famVal('skP_contact'),
    phone: famVal('skP_phone'), email: famVal('skP_email'), note: famVal('skP_note'),
    ab, abStart: ab && skIso(abStart) ? skMonday(abStart) : (old && skIso(old.abStart) ? old.abStart : ''),
    times: old && Array.isArray(old.times) ? old.times : [],
    lessons: old && Array.isArray(old.lessons) ? old.lessons : [],
    days: old && old.days && typeof old.days === 'object' ? old.days : {},
    updated: new Date().toISOString(),
  });
  skKid = mid;
  skPlace = id;
  if (ab) delete skWeekShow[id];
  skClose();
  if (currentView === 'family' && !famDetailId) famTab = 'school';
  skCommit(true);
  finShowToast(tk('common.saved'));
}
// Removes an entry. The last entry of a child: everything of the child goes (like 1.0.x). Otherwise only what belongs to this entry.
function skDeleteProfile() {
  const p = skPlaceById(skModal.id);
  const m = p && memberById(p.memberId);
  if (!p || !m) { skClose(); return; }
  const mid = p.memberId;
  const others = skPlacesOf(mid).filter(q => q.id !== p.id);
  if (!others.length) {
    if (!confirm(`${tk('school.removeSchoolDaycareTimetable', { memberLabel: memberLabelRaw(m) })}`)) return;
    schoolProfiles = (schoolProfiles || []).filter(q => q.memberId !== mid);
    schoolHomework = (schoolHomework || []).filter(h => h.memberId !== mid);
    const letters = [];
    (schoolLetters || []).forEach(l => {
      const ids = (l.memberIds || []).filter(x => x !== mid);
      if (ids.length) letters.push({ ...l, memberIds: ids });
      else { const t = skTaskOf(l); if (t && !t.done && typeof queueTaskDelete === 'function') queueTaskDelete(t.id); }
    });
    schoolLetters = letters;
    schoolClosures = (schoolClosures || []).map(c => ({ ...c, memberIds: (c.memberIds || []).filter(x => x !== mid) })).filter(c => c.memberIds.length);
    skKid = '';
  } else {
    if (!confirm(tk('school.removePlace', { name: skName(p), memberLabel: memberLabelRaw(m) }))) return;
    const hwGone = new Set(skHwOfPlace(p).map(h => h.id));
    schoolProfiles = (schoolProfiles || []).filter(q => q.id !== p.id);
    schoolHomework = (schoolHomework || []).filter(h => !hwGone.has(h.id));
    // letters and closures that belonged only to this entry (of this child) lose the child
    const cut = (x) => {
      const pl = Array.isArray(x.places) ? x.places : [];
      if (!pl.includes(p.id)) return x;
      const rest = pl.filter(id => id !== p.id);
      const keepKid = rest.some(id => { const q = skPlaceById(id); return q && q.memberId === mid; });
      return { ...x, places: rest, memberIds: keepKid ? x.memberIds : (x.memberIds || []).filter(id => id !== mid) };
    };
    const letters = [];
    (schoolLetters || []).map(cut).forEach(l => {
      if ((l.memberIds || []).length) letters.push(l);
      else { const t = skTaskOf(l); if (t && !t.done && typeof queueTaskDelete === 'function') queueTaskDelete(t.id); }
    });
    schoolLetters = letters;
    schoolClosures = (schoolClosures || []).map(cut).filter(c => (c.memberIds || []).length);
  }
  skPlace = '';
  try { rebuildTaskRecords(); renderTasks(); flushOutbox(); } catch (e) { /* ignore */ }
  skClose();
  skCommit(true);
}

// Lesson times
function skPresetTimes() {
  return [['08:00', '08:45'], ['08:50', '09:35'], ['09:55', '10:40'], ['10:45', '11:30'], ['11:50', '12:35'], ['12:40', '13:25']]
    .map(([from, to]) => ({ id: newRecordId(), from, to }));
}
function skTimesRowsHtml() {
  const rows = skModal.rows;
  if (!rows.length) return ('<p class="text-xs text-ink/45">' + tk('school.noLessonsYet') + '</p>');
  return rows.map((r, i) => `<div class="fam-list-row sk-time-row">
      <span class="sk-time-n">${i + 1}.</span>
      <input type="time" class="fz-in" data-skfrom="${i}" value="${famAttr(r.from)}" aria-label="${escapeHtml(tk('event.start'))}" />
      <span class="text-ink/40">–</span>
      <input type="time" class="fz-in" data-skto="${i}" value="${famAttr(r.to)}" aria-label="${escapeHtml(tk('event.end'))}" />
      <button type="button" class="fam-x" data-skm="rmtime" data-i="${i}" aria-label="${escapeHtml(tk('common.remove'))}">×</button>
    </div>`).join('');
}
function skSyncTimes() {
  if (!skModal || skModal.kind !== 'times') return;
  skModal.rows = skModal.rows.map((r, i) => ({
    ...r,
    from: (document.querySelector(`[data-skfrom="${i}"]`) || {}).value || r.from,
    to: (document.querySelector(`[data-skto="${i}"]`) || {}).value || r.to,
  }));
}
function skRenderTimes() { const el = document.getElementById('skTimesList'); if (el) el.innerHTML = skTimesRowsHtml(); }
function skOpenTimes(pid) {
  const p = skPlaceById(pid);
  if (!p || !skCanEdit()) return;
  const rows = skTimes(p).map(t => ({ ...t }));
  const html = `
    <h3 class="font-head text-lg mb-1">${tk('school.lessonTimes')}</h3>
    <p class="text-xs text-ink/50 mb-4">${tk('school.startEndEachLesson')}</p>
    <div id="skTimesList" class="flex flex-col gap-2 mb-3"></div>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="fz-mini-btn" data-skm="addtime">${tk('school.lesson')}</button>
      <button type="button" class="fz-mini-btn" data-skm="preset">${tk('school.template645Min')}</button>
    </div>
    ${skFooter(false)}`;
  skOpen(html, { kind: 'times', id: pid, rows }, () => skRenderTimes());
}
function skSaveTimes() {
  skSyncTimes();
  const st = skModal;
  const p = skPlaceById(st.id);
  if (!p) { skClose(); return; }
  const rows = st.rows.filter(r => r.from || r.to);
  for (const r of rows) {
    if (!skTimeOk(r.from) || !skTimeOk(r.to)) return skErr(tk('school.pleaseEnterStartEnd'));
    if (r.to <= r.from) return skErr(tk('school.lessonMustEndAfter'));
  }
  rows.sort((a, b) => a.from.localeCompare(b.from));
  const ids = new Set(rows.map(r => r.id));
  const lost = (p.lessons || []).filter(l => !ids.has(l.slot) && String(l.subject || '').trim());
  if (lost.length && !confirm(`${tk('school.enteredSubjectsRemovedLessons', { n: lost.length })}`)) return;
  skUpsert('profiles', { ...p, times: rows.map(r => ({ id: r.id, from: r.from, to: r.to })), lessons: (p.lessons || []).filter(l => ids.has(l.slot)), updated: new Date().toISOString() });
  skClose();
  skCommit(false);
}

// Subject in a lesson
function skOpenLesson(pid, day, slot, wk) {
  const p = skPlaceById(pid);
  if (!p || !skCanEdit()) return;
  const times = skTimes(p);
  const idx = times.findIndex(t => t.id === slot);
  if (idx < 0) return;
  wk = p.ab && wk === 'B' ? 'B' : 'A';
  const l = (p.lessons || []).find(x => Number(x.day) === day && x.slot === slot && skLessonWk(x) === wk) || null;
  const dayName = (SK_DAYS.find(d => d[0] === day) || [0, '', ''])[2];
  const subjects = [...new Set([...skSubjects(p), ...skSubjectSuggestions()])];
  const html = `
    <h3 class="font-head text-lg mb-0.5">${dayName}</h3>
    <p class="text-xs text-ink/50 mb-4">${tk('school.lessonN', { n: idx + 1 })} · ${escapeHtml(times[idx].from)}–${escapeHtml(times[idx].to)}${p.ab ? ' · ' + escapeHtml(skWeekName(wk)) : ''}</p>
    <div class="fz-field"><label class="fz-lbl" for="skL_subject">${tk('school.subject')}</label>
      <input id="skL_subject" class="fz-in" list="skSubjectList" autocomplete="off" maxlength="60" value="${famAttr(l ? l.subject : '')}" placeholder="${escapeHtml(tk('school.eGMaths'))}" />
      <datalist id="skSubjectList">${subjects.map(s => `<option value="${famAttr(s)}"></option>`).join('')}</datalist>
    </div>
    <div class="flex flex-wrap gap-1.5 mb-3">${skSubjects(p).slice(0, 12).map(s => `<button type="button" class="fz-filter-chip" data-skm="subj" data-v="${famAttr(s)}"><span class="sk-subj" style="--sk:${skColor(s)}"></span>${escapeHtml(s)}</button>`).join('')}</div>
    ${fzIn('skL_room', tk('household.room'), l ? l.room : '', { ph: 'optional', max: 30 })}
    <label class="fz-check"><input type="checkbox" id="skL_double" /><span>${tk('school.alsoNextLessonDouble')}</span></label>
    ${skFooter(!!l, tk('family.empty'))}`;
  skOpen(html, { kind: 'lesson', id: pid, day, slot, wk });
}
function skSaveLesson(clear) {
  const st = skModal;
  const p = skPlaceById(st.id);
  if (!p) { skClose(); return; }
  const times = skTimes(p);
  const subject = clear ? '' : famVal('skL_subject');
  const room = clear ? '' : famVal('skL_room');
  const slots = [st.slot];
  if (!clear && fzChecked('skL_double')) { const i = times.findIndex(t => t.id === st.slot); if (times[i + 1]) slots.push(times[i + 1].id); }
  let lessons = (p.lessons || []).filter(l => !(Number(l.day) === st.day && slots.includes(l.slot) && skLessonWk(l) === st.wk));
  if (subject) slots.forEach(slot => lessons.push(Object.assign({ id: newRecordId(), day: st.day, slot, subject, room }, st.wk === 'B' ? { wk: 'B' } : {})));
  skUpsert('profiles', { ...p, lessons, updated: new Date().toISOString() });
  skClose();
  skCommit(false);
}

// Care hours or drop-off & pick-up
function skOpenDays(pid) {
  const p = skPlaceById(pid);
  if (!p || !skCanEdit()) return;
  const care = skIsCare(p) || skIsCourse(p);
  const course = skIsCourse(p);
  const html = `
    <h3 class="font-head text-lg mb-1">${course ? tk('school.courseTimes2') : care ? tk('school.careHours2') : tk('school.dropOffPickUp2')}</h3>
    <p class="text-xs text-ink/50 mb-4">${course ? tk('school.enterCourseTimes') : care ? tk('school.fromWhenWhenWho') : tk('school.leaveTimesEmptyStart')}</p>
    ${(course ? SK_DAYS_ALL : SK_DAYS).map(([n, , long]) => {
      const d = skDayPlan(p, n);
      return `<div class="sk-dayedit">
        <div class="text-sm font-medium mb-1.5">${long}</div>
        <div class="fz-grid2">
          ${fzIn('skD_from' + n, care ? tk('shop.from') : tk('event.start'), d.from || '', { type: 'time' })}
          ${fzIn('skD_to' + n, care ? tk('school.to') : tk('school.pickUp'), d.to || '', { type: 'time' })}
        </div>
        <div class="sk-who-pair">
          ${skWhoField('skD_bring' + n, tk('school.dropsOff2'), skWho(d, 'bring'))}
          ${skWhoField('skD_pick' + n, tk('school.picksUp'), skWho(d, 'pick'))}
        </div>
        ${n === 1 && !course ? ('<button type="button" class="fz-mini-btn -mt-1 mb-1" data-skm="copymon">' + tk('school.copyMondayAllDays') + '</button>') : ''}
      </div>`;
    }).join('')}
    ${skFooter(false)}`;
  skOpen(html, { kind: 'days', id: pid });
}
function skCopyMonday() {
  const v = k => famVal('skD_' + k + '1');
  ['bring', 'pick'].forEach(k => skWhoAddTyped('skD_' + k + '1'));
  [2, 3, 4, 5].forEach(n => ['from', 'to'].forEach(k => { const el = document.getElementById('skD_' + k + n); if (el) el.value = v(k); }));
  [2, 3, 4, 5].forEach(n => ['bring', 'pick'].forEach(k => { if (document.getElementById('skD_' + k + n)) skWhoSet('skD_' + k + n, skWhoGet('skD_' + k + '1')); }));
}
function skSaveDays() {
  const p = skPlaceById(skModal.id);
  if (!p) { skClose(); return; }
  const days = {};
  for (const [n] of (skIsCourse(p) ? SK_DAYS_ALL : SK_DAYS)) {
    ['bring', 'pick'].forEach(k => skWhoAddTyped('skD_' + k + n));
    const bringWho = skWhoGet('skD_bring' + n), pickWho = skWhoGet('skD_pick' + n);
    const d = {
      from: famVal('skD_from' + n), to: famVal('skD_to' + n),
      bring: bringWho.find(t => !t.startsWith('n:')) || '', pick: pickWho.find(t => !t.startsWith('n:')) || '',
      bringWho: bringWho.length ? bringWho : '', pickWho: pickWho.length ? pickWho : '',
    };
    if (d.from && d.to && d.to <= d.from) return skErr(tk('school.pleaseCheckEndBefore'));
    Object.keys(d).forEach(k => { if (!d[k]) delete d[k]; });
    if (Object.keys(d).length) days[String(n)] = d;
  }
  skUpsert('profiles', { ...p, days, updated: new Date().toISOString() });
  skClose();
  skCommit(false);
}

// Homework
function skNextLessonDay(p, subject) {
  const s = String(subject || '').trim().toLowerCase();
  const today = skToday();
  for (let i = 1; i <= 14; i++) {
    const iso = skAddDays(today, i);
    const wd = skWeekday(iso);
    if (skIsCourse(p)) { const d = skDayPlan(p, wd); if ((d.from || d.to) && !skClosureOn(p, iso)) return iso; continue; }
    if (wd === 0 || wd === 6 || skClosureOn(p, iso)) continue;
    if (!s || skLessonsOn(p, wd, iso).some(l => String(l.subject).trim().toLowerCase() === s)) return iso;
  }
  return '';
}
function skNextSchoolDay(p) { return skNextLessonDay(p, '') || skAddDays(skToday(), 1); }
function skOpenHomework(id, pid) {
  if (!skCanEdit()) return;
  const h = id ? skHomeworkOf('').find(x => x.id === id) : null;
  const p = h ? skPlaceById(skHwPlaceId(h)) : skPlaceById(pid);
  if (!p) return;
  const kid = p.memberId;
  const subjects = skSubjects(p);
  const html = `
    <h3 class="font-head text-lg mb-1">${tk('school.homeworkFor', { name: escapeHtml(memberLabelRaw(memberById(kid))) })}</h3>
    <p class="text-xs text-ink/50 mb-4">${tk('school.alsoAppearsKidsPage')}</p>
    <div class="fz-field"><label class="fz-lbl" for="skH_subject">${tk('school.subject')}</label>
      <input id="skH_subject" class="fz-in" list="skHwSubjects" autocomplete="off" maxlength="60" value="${famAttr(h ? h.subject : '')}" placeholder="${escapeHtml(tk('school.eGMaths'))}" />
      <datalist id="skHwSubjects">${[...new Set([...subjects, ...skSubjectSuggestions()])].map(s => `<option value="${famAttr(s)}"></option>`).join('')}</datalist>
    </div>
    ${subjects.length ? `<div class="flex flex-wrap gap-1.5 mb-3">${subjects.slice(0, 12).map(s => `<button type="button" class="fz-filter-chip" data-skm="hwsubj" data-v="${famAttr(s)}"><span class="sk-subj" style="--sk:${skColor(s)}"></span>${escapeHtml(s)}</button>`).join('')}</div>` : ''}
    <div id="skPlaceBox"></div>
    ${famTa('skH_text', tk('search.type.task'), h ? h.text : '', tk('school.eGBookP'))}
    ${fzIn('skH_due', tk('school.dueWhen'), h ? h.due : skNextSchoolDay(p), { type: 'date' })}
    <p id="skH_hint" class="text-[11px] text-ink/45 -mt-2 mb-2"></p>
    ${skFooter(!!h)}`;
  skOpen(html, { kind: 'hw', id: h ? h.id : '', memberId: kid, places: [p.id], dueTouched: !!h }, body => {
    skRenderPlacePick();
    const due = document.getElementById('skH_due');
    const subj = document.getElementById('skH_subject');
    due.addEventListener('input', () => { if (skModal) skModal.dueTouched = true; });
    subj.addEventListener('change', () => skHwSubjectChanged());
  });
}
function skHwSubjectChanged() {
  const st = skModal;
  if (!st || st.kind !== 'hw' || st.dueTouched) return;
  const p = skPlaceById((st.places || [])[0]) || skProfile(st.memberId);
  const iso = skNextLessonDay(p, famVal('skH_subject'));
  const hint = document.getElementById('skH_hint');
  if (iso) {
    document.getElementById('skH_due').value = iso;
    if (hint) hint.textContent = tk('school.nextLesson', { day: skFmtDay(iso) });
  } else if (hint) hint.textContent = '';
}
function skSaveHomework() {
  const st = skModal;
  const subject = famVal('skH_subject');
  const text = famVal('skH_text');
  const due = famVal('skH_due');
  if (!subject && !text) return skErr(tk('school.pleaseEnterSubjectTask'));
  const old = st.id ? skHomeworkOf('').find(x => x.id === st.id) : null;
  skUpsert('hw', {
    ...(old || { done: false, doneAt: '', created: new Date().toISOString() }),
    id: old ? old.id : newRecordId(), memberId: st.memberId, placeId: (st.places || [])[0] || skHwPlaceId({ memberId: st.memberId }), subject: subject.slice(0, 60), text: text.slice(0, 1000), due: skIso(due) ? due : '',
  });
  skClose();
  skCommit(false);
}
function skDeleteHomework() {
  schoolHomework = (schoolHomework || []).filter(h => h.id !== skModal.id);
  skClose();
  skCommit(false);
}

// Parent letter
function skParents() { return members.filter(m => !famIsPet(m) && !skProfile(m.id)); }
function skLetterTaskHtml() {
  const st = skModal;
  const people = skParents();
  return `<label class="fz-check"><input type="checkbox" id="skB_task"${st.taskOn ? ' checked' : ''} /><span>${tk('school.createTaskReminder')}<span class="block text-[11px] text-ink/45">${tk('school.tickingOffTaskAlso')}</span></span></label>
    <div id="skB_taskFor" class="flex flex-wrap gap-1.5 mb-3${st.taskOn ? '' : ' hidden'}">${people.map(m => `<button type="button" class="fz-filter-chip sk-kid-chip${st.taskFor.includes(m.id) ? ' active' : ''}" data-skm="taskfor" data-id="${famAttr(m.id)}">${skAvatar(m)}<span>${escapeHtml(memberLabel(m))}</span></button>`).join('')}</div>`;
}
function skKiClosuresHtml() {
  const list = (skModal && skModal.kiClosures) || [];
  if (!list.length) return '';
  return `<div class="fz-note-box ok mb-3"><span>🚫</span><div class="min-w-0 flex-1">
    <div class="text-xs font-medium mb-1">${tk('school.closureDaysFoundLetter')}</div>
    ${list.map((c, i) => `<label class="fz-check" style="margin-bottom:0.3rem"><input type="checkbox" data-skkic="${i}"${c.on ? ' checked' : ''} /><span class="text-xs">${escapeHtml(skRange(c.from, c.to))}${c.reason ? ' · ' + escapeHtml(c.reason) : ''}</span></label>`).join('')}
  </div></div>`;
}
function skOpenLetter(id, pid, autoKi) {
  if (!skCanEdit()) return;
  const l = id ? skLettersOf('').find(x => x.id === id) : null;
  const from = skPlaceById(pid);
  const kids = l ? l.memberIds.slice() : [from ? from.memberId : ''].filter(Boolean);
  // new letter from an entry of a child with several entries: belongs to that entry; otherwise to all
  const places = l ? (Array.isArray(l.places) ? l.places.slice() : []) : (from && skPlacesOf(from.memberId).length > 1 ? [from.id] : []);
  const me = currentMember();
  const taskFor = l && Array.isArray(l.taskFor) ? l.taskFor.slice() : (me && skParents().some(x => x.id === me.id) ? [me.id] : skParents().slice(0, 1).map(x => x.id));
  const action = l ? l.action : 'sign';
  const ki = skKiOn();
  const html = `
    <h3 class="font-head text-lg mb-3">${tk('school.parentLetter')}</h3>
    ${ki ? `<button type="button" id="skB_ki" class="w-full mb-2 px-3 py-2.5 rounded-xl border border-dashed border-pine/50 text-sm text-pine hover:bg-pine/5 transition" data-skm="ki">${tk('school.photographLetterAiReads')}</button>
      <p id="skB_kiInfo" class="hidden text-xs mb-3"></p>` : ''}
    ${skKidChips(kids, 'kid')}
    <div id="skPlaceBox"></div>
    ${fzIn('skB_title', tk('school.whatAbout'), l ? l.title : '', { ph: tk('school.eGTripZoo'), max: 150 })}
    ${fzIn('skB_sender', tk('shop.from'), l ? l.sender : '', { ph: tk('school.eGClassTeacher'), max: 100 })}
    <label class="fz-lbl">${tk('school.whatNeedsDoing')}</label>
    <div class="fz-type-row mb-3">${SK_ACTIONS.map(a => `<button type="button" class="fz-type-chip${a.id === action ? ' active' : ''}" data-skm="action" data-v="${a.id}"><span class="fz-ti">${a.icon}</span>${a.label}</button>`).join('')}</div>
    <div class="fz-grid2">
      ${fzIn('skB_deadline', tk('school.deadline'), l ? l.deadline : '', { type: 'date' })}
      ${fzIn('skB_amount', tk('depot.amount'), l && l.amount !== '' && l.amount != null ? hsDecInput(l.amount, 2) : '', { mode: 'decimal', unit: curSym(), ph: 'optional' })}
    </div>
    ${famTa('skB_note', tk('fin.csv.note'), l ? l.note : '', tk('school.eGPackLunch'))}
    <div id="skB_kiClosures"></div>
    <div id="skB_taskBox"></div>
    ${skFooter(!!l)}`;
  skOpen(html, { kind: 'letter', id: l ? l.id : '', kids, places, action, taskOn: l ? !!l.taskOn : true, taskFor, kiClosures: [] }, () => {
    document.getElementById('skB_taskBox').innerHTML = skLetterTaskHtml();
    skRenderPlacePick();
    if (autoKi && ki) setTimeout(() => skPickFile('image/*,application/pdf', skKiLetter), 50);
  });
}
function skSaveLetter() {
  const st = skModal;
  const title = famVal('skB_title');
  if (!title) return skErr(tk('school.pleaseEnterWhatAbout'));
  if (!st.kids.length) return skErr(tk('school.pleaseChooseLeastOne'));
  const deadline = famVal('skB_deadline');
  const amountRaw = famVal('skB_amount');
  const amount = amountRaw ? hsDec(amountRaw) : '';
  if (amountRaw && !(amount >= 0)) return skErr(tk('school.pleaseEnterAmountNumber'));
  const taskOn = fzChecked('skB_task');
  if (taskOn && !skIso(deadline)) return skErr(tk('school.letterNeedsDeadlineTask'));
  if (taskOn && !st.taskFor.length) return skErr(tk('school.pleaseChooseWhoGets'));
  const old = st.id ? skLettersOf('').find(x => x.id === st.id) : null;
  let l = {
    ...(old || { done: false, doneAt: '', taskId: '', created: new Date().toISOString() }),
    id: old ? old.id : newRecordId(), memberIds: st.kids.slice(), places: skModalPlaces(st), title: title.slice(0, 150), sender: famVal('skB_sender').slice(0, 100),
    action: st.action, deadline: skIso(deadline) ? deadline : '', amount: amountRaw ? Math.round(amount * 100) / 100 : '',
    note: famVal('skB_note').slice(0, 2000), taskOn, taskFor: st.taskFor.slice(),
  };
  l = skSyncLetterTask(l, old);
  skUpsert('letters', l);
  (st.kiClosures || []).filter(c => c.on && skIso(c.from)).forEach(c => {
    const dup = skClosuresOf('').some(x => x.from === c.from && (x.to || x.from) === (c.to || c.from) && st.kids.every(k => x.memberIds.includes(k)));
    if (!dup) skUpsert('closures', { id: newRecordId(), memberIds: st.kids.slice(), places: skModalPlaces(st), from: c.from, to: skIso(c.to) && c.to >= c.from ? c.to : c.from, reason: (c.reason || '').slice(0, 100), created: new Date().toISOString() });
  });
  skClose();
  skCommit(true);
  finShowToast(l.taskId && l.taskOn ? tk('school.savedTaskCreated') : tk('common.saved'));
}
function skDeleteLetter() {
  const l = skLettersOf('').find(x => x.id === skModal.id);
  if (!l || !confirm(tk('school.deleteParentLetter'))) return;
  const t = skTaskOf(l);
  if (t && !t.done && typeof queueTaskDelete === 'function') { queueTaskDelete(t.id); try { rebuildTaskRecords(); renderTasks(); flushOutbox(); } catch (e) { /* ignore */ } }
  schoolLetters = (schoolLetters || []).filter(x => x.id !== l.id);
  skClose();
  skCommit(true);
}

// Entries chosen in a popup, only those of the chosen children ([] = all)
function skModalPlaces(st) { return (st.places || []).filter(id => { const q = skPlaceById(id); return q && st.kids.includes(q.memberId); }); }

// Closure day
function skOpenClosure(id, pid) {
  if (!skCanEdit()) return;
  const c = id ? skClosuresOf('').find(x => x.id === id) : null;
  const from = skPlaceById(pid);
  const mid = from ? from.memberId : '';
  let kids = c ? c.memberIds.slice() : [mid].filter(Boolean);
  let places = c ? (Array.isArray(c.places) ? c.places.slice() : []) : (from && skPlacesOf(mid).length > 1 ? [from.id] : []);
  if (!c && from) {
    // brothers and sisters at the same place (same name) get the closure too
    const same = String(from.name || '').trim().toLowerCase();
    if (same) skProfiles().forEach(q => {
      if (q.memberId === mid || String(q.name || '').trim().toLowerCase() !== same) return;
      if (!kids.includes(q.memberId)) kids.push(q.memberId);
      if (places.length && skPlacesOf(q.memberId).length > 1 && !places.includes(q.id)) places.push(q.id);
    });
  }
  const html = `
    <h3 class="font-head text-lg mb-1">${tk('school.closureDay')}</h3>
    <p class="text-xs text-ink/50 mb-4">${tk('school.appearsCalendarAlsoOver')}</p>
    ${skKidChips(kids, 'kid')}
    <div id="skPlaceBox"></div>
    <div class="fz-grid2">
      ${fzIn('skC_from', tk('shop.from'), c ? c.from : '', { type: 'date' })}
      ${fzIn('skC_to', tk('school.to'), c ? (c.to || c.from) : '', { type: 'date' })}
    </div>
    ${fzIn('skC_reason', tk('school.reason'), c ? c.reason : '', { ph: tk('school.eGStaffDay'), max: 100 })}
    ${skFooter(!!c)}`;
  skOpen(html, { kind: 'closure', id: c ? c.id : '', kids, places }, () => {
    skRenderPlacePick();
    const from = document.getElementById('skC_from'), to = document.getElementById('skC_to');
    from.addEventListener('change', () => { if (!to.value || to.value < from.value) to.value = from.value; });
  });
}
function skSaveClosure() {
  const st = skModal;
  const from = famVal('skC_from');
  let to = famVal('skC_to');
  if (!skIso(from)) return skErr(tk('fin.err.needDate'));
  if (!skIso(to)) to = from;
  if (to < from) return skErr(tk('school.beforeFrom'));
  if (skDaysBetween(from, to) > 120) return skErr(tk('school.most120DaysRow'));
  if (!st.kids.length) return skErr(tk('school.pleaseChooseLeastOne'));
  const old = st.id ? skClosuresOf('').find(x => x.id === st.id) : null;
  skUpsert('closures', { ...(old || { created: new Date().toISOString() }), id: old ? old.id : newRecordId(), memberIds: st.kids.slice(), places: skModalPlaces(st), from, to, reason: famVal('skC_reason').slice(0, 100) });
  skClose();
  skCommit(true);
}
function skDeleteClosure() {
  schoolClosures = (schoolClosures || []).filter(c => c.id !== skModal.id);
  skClose();
  skCommit(true);
}

/* ---------- AI: timetable and parent letter from a photo ---------- */
function skPickFile(accept, cb) {
  let inp = document.getElementById('skFileInput');
  if (!inp) {
    inp = document.createElement('input');
    inp.type = 'file';
    inp.id = 'skFileInput';
    inp.setAttribute('aria-hidden', 'true');
    inp.tabIndex = -1;
    inp.style.cssText = 'position:fixed;opacity:0;width:1px;height:1px;left:-100px;top:0;pointer-events:none';
    document.body.appendChild(inp);
  }
  inp.accept = accept;
  inp.value = '';
  inp.onchange = () => { const f = inp.files && inp.files[0]; inp.value = ''; if (f) cb(f); };
  inp.click();
}
async function skFilePart(file) {
  const t = String(file.type || '').toLowerCase();
  if (t === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
    if (file.size > 12 * 1024 * 1024) throw new Error(tk('school.pdfFileTooLarge'));
    return recipeKiFilePart(file, 'application/pdf');
  }
  return recipeKiImagePart(file);
}
async function skKiPost(path, body) {
  if (!navigator.onLine) throw new Error(tk('fund.noConnection'));
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 150000) : null;
  let res;
  try {
    res = await apiFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined });
  } catch (err) {
    throw new Error(err && err.name === 'AbortError' ? tk('school.aiTookTooLong') : tk('common.noConnection'));
  } finally { if (timer) clearTimeout(timer); }
  let data = {};
  try { data = await res.json(); } catch (e) { data = {}; }
  if (res.status === 404) throw new Error(tk('school.newFilesAiPb'));
  if (!res.ok) throw new Error(data.error || tk('school.serverError', { code: res.status }));
  return data;
}
async function skKiTimetable(pid, file) {
  const p = skPlaceById(pid);
  if (!p) return;
  const mid = p.memberId;
  const wk = skShownWeek(p);
  skKiBusy = pid;
  skKiMsg = null;
  renderFamily();
  try {
    const part = await skFilePart(file);
    const data = await skKiPost('/api/pinn/ai/timetable', { files: [part], child: memberLabelRaw(memberById(mid)), schoolClass: p.group || '', language: recipeKiLocale().language });
    const r = data.timetable || {};
    const found = Array.isArray(r.lessons) ? r.lessons : [];
    if (!found.length) throw new Error(tk('school.noTimetableRecognised'));
    const cur = skPlaceById(pid);
    if (!cur) return;
    if ((cur.lessons || []).some(l => String(l.subject || '').trim() && skLessonWk(l) === wk) && !confirm(tk('school.replaceCurrentTimetableRecognised'))) { skKiMsg = null; return; }
    let times = (Array.isArray(r.times) ? r.times : []).filter(z => skTimeOk(z.from) && skTimeOk(z.until) && z.until > z.from).map(z => ({ id: newRecordId(), from: z.from, to: z.until }));
    const maxN = found.reduce((mx, s) => Math.max(mx, Number(s.period) || 0), 0);
    if (times.length < maxN) {
      const keep = skTimes(cur);
      if (keep.length >= maxN) times = keep.map(t => ({ ...t }));
      else {
        const base = times.length ? times : (keep.length ? keep.map(t => ({ ...t })) : skPresetTimes());
        while (base.length < maxN) { const last = base[base.length - 1]; const s = skMin(last.to) + 5; base.push({ id: newRecordId(), from: skHm(s), to: skHm(s + 45) }); }
        times = base;
      }
    }
    const lessons = [];
    const seen = new Set();
    found.forEach(s => {
      const day = Number(s.day), n = Number(s.period);
      const subject = String(s.subject || '').trim().slice(0, 60);
      if (!(day >= 1 && day <= 5) || !(n >= 1 && n <= times.length) || !subject) return;
      const key = day + '|' + n;
      if (seen.has(key)) return;
      seen.add(key);
      lessons.push(Object.assign({ id: newRecordId(), day, slot: times[n - 1].id, subject, room: String(s.room || '').trim().slice(0, 30) }, wk === 'B' ? { wk: 'B' } : {}));
    });
    if (!lessons.length) throw new Error(tk('school.noTimetableRecognised'));
    // the other week (A/B) keeps its lessons where their lesson still exists
    const slotIds = new Set(times.map(t => t.id));
    const other = (cur.lessons || []).filter(l => skLessonWk(l) !== wk && slotIds.has(l.slot));
    skUpsert('profiles', { ...cur, times, lessons: other.concat(lessons), updated: new Date().toISOString() });
    skKiMsg = { placeId: pid, text: `${tk('school.lessonsAddedPleaseCheck', { n: lessons.length, v: r.note ? ' ' + r.note : '' })}`, bad: false };
    persistState();
  } catch (err) {
    skKiMsg = { placeId: pid, text: err && err.message ? err.message : tk('school.unknownError'), bad: true };
  } finally {
    skKiBusy = '';
    if (currentView === 'family') renderFamily();
  }
}
async function skKiLetter(file) {
  const st = skModal;
  if (!st || st.kind !== 'letter') return;
  const info = document.getElementById('skB_kiInfo');
  const btn = document.getElementById('skB_ki');
  const show = (txt, bad) => { if (!info) return; info.textContent = txt; info.classList.remove('hidden'); info.classList.toggle('text-red-500', !!bad); info.classList.toggle('text-ink/55', !bad); };
  if (btn) btn.disabled = true;
  show(tk('school.aiReadingLetter'));
  try {
    const part = await skFilePart(file);
    const data = await skKiPost('/api/pinn/ai/parent-letter', {
      files: [part], today: skToday(),
      children: st.kids.map(id => memberLabelRaw(memberById(id))),
      places: [...new Set(st.kids.map(skPlacesOf).reduce((a, l) => a.concat(l), []).filter(q => !(st.places || []).length || st.places.includes(q.id) || !st.places.some(x => { const r = skPlaceById(x); return r && r.memberId === q.memberId; })).map(skName))],
      language: recipeKiLocale().language,
    });
    const b = data.letter || {};
    if (!skModal || skModal !== st) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null && v !== '') el.value = v; };
    set('skB_title', b.title);
    set('skB_sender', b.sender);
    if (skIso(b.deadline)) set('skB_deadline', b.deadline);
    if (Number(b.amount) > 0) set('skB_amount', hsDecInput(Number(b.amount), 2));
    const note = document.getElementById('skB_note');
    if (note && b.summary && !note.value.trim()) note.value = b.summary;
    if (SK_ACTIONS.some(a => a.id === b.action)) {
      st.action = b.action;
      document.querySelectorAll('#famModalBody [data-skm="action"]').forEach(x => x.classList.toggle('active', x.dataset.v === st.action));
    }
    st.kiClosures = (Array.isArray(b.closures) ? b.closures : []).filter(c => skIso(c.from)).map(c => ({ from: c.from, to: skIso(c.until) ? c.until : c.from, reason: c.reason || '', on: true }));
    document.getElementById('skB_kiClosures').innerHTML = skKiClosuresHtml();
    if (!skIso(b.deadline) && b.action === 'read') {
      const box = document.getElementById('skB_task');
      if (box) { box.checked = false; st.taskOn = false; document.getElementById('skB_taskFor').classList.add('hidden'); }
    }
    show(tk('school.readCheck') + (b.note ? ' ' + b.note : ''), false);
  } catch (err) {
    show(tk('school.aiErrorEnterYourself', { error: err && err.message ? err.message : tk('common.unknownError') }), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Wiring ---------- */
function skPaneClick(e) {
  const b = e.target.closest('[data-sk]');
  if (!b || b.disabled) return false;
  const id = b.dataset.id || '';
  switch (b.dataset.sk) {
    case 'open': skKid = id; skPlace = b.dataset.place || ''; famDetailId = null; famSetTab('school'); break;
    case 'openletter': {
      const l = skLettersOf('').find(x => x.id === id);
      if (l) { skKid = l.memberIds[0]; skPlace = ''; famDetailId = null; famSetTab('school'); if (skCanEdit()) skOpenLetter(id); }
      break;
    }
    case 'kid': skKid = id; skPlace = ''; skKiMsg = null; renderFamily(); break;
    case 'place': skPlace = id; skKiMsg = null; renderFamily(); break;
    case 'abweek': skWeekShow[id] = b.dataset.v === 'B' ? 'B' : 'A'; renderFamily(); break;
    case 'addkid': skOpenProfile('', id); break;
    case 'addplace': skOpenProfile('', id); break;
    case 'editprofile': skOpenProfile(id); break;
    case 'times': skOpenTimes(id); break;
    case 'lesson': skOpenLesson(id, Number(b.dataset.day), b.dataset.slot, b.dataset.wk); break;
    case 'days': skOpenDays(id); break;
    case 'kiplan': if (!skKiBusy) skPickFile('image/*,application/pdf', f => skKiTimetable(id, f)); break;
    case 'hwnew': skOpenHomework('', id); break;
    case 'hw': skOpenHomework(id); break;
    case 'hwtoggle': skToggleHomework(id); break;
    case 'letternew': skOpenLetter('', id); break;
    case 'letterki': skOpenLetter('', id, true); break;
    case 'letter': skOpenLetter(id); break;
    case 'letterdone': skToggleLetter(id); break;
    case 'closurenew': skOpenClosure('', id); break;
    case 'closure': skOpenClosure(id); break;
    case 'showdone': skShowDone = !skShowDone; renderFamily(); break;
    default: return false;
  }
  return true;
}
function skModalClick(e) {
  if (!skModal) return;
  const b = e.target.closest('[data-skm]');
  if (!b) return;
  const st = skModal;
  const body = document.getElementById('famModalBody');
  switch (b.dataset.skm) {
    case 'cancel': attemptCloseModal('famModal', skClose); break;
    case 'save':
      if (st.kind === 'profile') skSaveProfile();
      else if (st.kind === 'times') skSaveTimes();
      else if (st.kind === 'lesson') skSaveLesson(false);
      else if (st.kind === 'days') skSaveDays();
      else if (st.kind === 'hw') skSaveHomework();
      else if (st.kind === 'letter') skSaveLetter();
      else if (st.kind === 'closure') skSaveClosure();
      break;
    case 'del':
      if (st.kind === 'profile') skDeleteProfile();
      else if (st.kind === 'lesson') skSaveLesson(true);
      else if (st.kind === 'hw') skDeleteHomework();
      else if (st.kind === 'letter') skDeleteLetter();
      else if (st.kind === 'closure') skDeleteClosure();
      break;
    case 'type': {
      st.type = b.dataset.v;
      body.querySelectorAll('[data-skm="type"]').forEach(x => x.classList.toggle('active', x === b));
      const ab = document.getElementById('skP_abBox');
      if (ab) ab.classList.toggle('hidden', st.type !== 'school');
      break;
    }
    case 'place': {
      const id = b.dataset.id;
      if (st.kind === 'hw') st.places = id ? [id] : [];
      else if (!id) st.places = [];
      else st.places = st.places.includes(id) ? st.places.filter(x => x !== id) : st.places.concat(id);
      skRenderPlacePick();
      if (st.kind === 'hw') skHwSubjectChanged();
      break;
    }
    case 'action':
      st.action = b.dataset.v;
      body.querySelectorAll('[data-skm="action"]').forEach(x => x.classList.toggle('active', x === b));
      break;
    case 'kid': {
      const id = b.dataset.id;
      st.kids = st.kids.includes(id) ? st.kids.filter(x => x !== id) : st.kids.concat(id);
      b.classList.toggle('active', st.kids.includes(id));
      skRenderPlacePick();
      break;
    }
    case 'taskfor': {
      const id = b.dataset.id;
      st.taskFor = st.taskFor.includes(id) ? st.taskFor.filter(x => x !== id) : st.taskFor.concat(id);
      b.classList.toggle('active', st.taskFor.includes(id));
      break;
    }
    case 'addtime': {
      skSyncTimes();
      const last = st.rows[st.rows.length - 1];
      const s = last && skTimeOk(last.to) ? skMin(last.to) + 5 : 8 * 60;
      st.rows.push({ id: newRecordId(), from: skHm(s), to: skHm(s + 45) });
      skRenderTimes();
      break;
    }
    case 'rmtime': skSyncTimes(); st.rows.splice(Number(b.dataset.i), 1); skRenderTimes(); break;
    case 'preset':
      skSyncTimes();
      if (st.rows.length && !confirm(tk('school.replaceLessonTimesTemplate'))) break;
      st.rows = skPresetTimes().map((t, i) => st.rows[i] ? { ...t, id: st.rows[i].id } : t);
      skRenderTimes();
      break;
    case 'subj': { const el = document.getElementById('skL_subject'); if (el) el.value = b.dataset.v; break; }
    case 'hwsubj': { const el = document.getElementById('skH_subject'); if (el) { el.value = b.dataset.v; skHwSubjectChanged(); } break; }
    case 'copymon': skCopyMonday(); break;
    case 'who': {
      const id = b.dataset.for, v = b.dataset.v;
      const list = skWhoGet(id);
      skWhoSet(id, list.includes(v) ? list.filter(x => x !== v) : list.concat([v]));
      break;
    }
    case 'whoadd': skWhoAddTyped(b.dataset.for); break;
    case 'ki': skPickFile('image/*,application/pdf', skKiLetter); break;
  }
}
function skModalChange(e) {
  if (!skModal) return;
  if (e.target.dataset && e.target.dataset.skwhoin) { skWhoAddTyped(e.target.dataset.skwhoin); return; }
  if (e.target.id === 'skP_ab') {
    const box = document.getElementById('skP_abStartBox');
    if (box) box.classList.toggle('hidden', !e.target.checked);
    return;
  }
  if (e.target.id === 'skB_task') {
    skModal.taskOn = e.target.checked;
    const box = document.getElementById('skB_taskFor');
    if (box) box.classList.toggle('hidden', !e.target.checked);
    return;
  }
  const kic = e.target.closest('[data-skkic]');
  if (kic && skModal.kiClosures) { const c = skModal.kiClosures[Number(kic.dataset.skkic)]; if (c) c.on = kic.checked; }
}


/* ---------- Registration with pinn. (add-on interface, since add-on 1.0.0 / pinn. 1.173.0) ----------
   Until pinn. 1.172 the family page, the family tile, the kids' page, the calendar and "tick off with an input" called the
   functions above by name. Now pinn. asks the add-on through window.pinnAddon (provides). */
// Open the tab of a child (and a letter): family tile, today card
function skOpenFor(memberId, letterId) {
  if (memberId) { skKid = memberId; skPlace = ''; }
  famDetailId = null;
  if (currentView !== 'family') setView('family');
  famSetTab('school');
  if (letterId && skCanEdit()) skOpenLetter(letterId);
}
// Things of pinn. that show school data: redraw them once the add-on is there or the data changed
function skRefreshCore() {
  try { if (typeof rebuildEvents === 'function') rebuildEvents(); } catch (e) { /* calendar not ready */ }
  try { if (currentView === 'calendar' && typeof renderCalendar === 'function') renderCalendar(); } catch (e) { /* ignore */ }
  try { if (currentView === 'family') renderFamily(); } catch (e) { /* ignore */ }
  try { if (typeof renderFamilyTile === 'function') renderFamilyTile(); } catch (e) { /* ignore */ }
}
(function skRegisterAddon() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  const on = () => window.pinnAddon.isOn('school');
  // clicks in the family page and in its popup: in the capture phase, so pinn. does not handle them as well
  const pane = document.getElementById('famPane');
  if (pane) pane.addEventListener('click', (e) => { if (on() && skPaneClick(e)) e.stopImmediatePropagation(); }, true);
  const body = document.getElementById('famModalBody');
  if (body) {
    body.addEventListener('click', (e) => { if (on()) skModalClick(e); });
    body.addEventListener('change', (e) => { if (on()) skModalChange(e); });
  }
  window.pinnAddon.register({
    id: 'school',
    ready: skRefreshCore,
    sync: () => { try { if (currentView === 'calendar' && typeof renderCalendar === 'function') { rebuildEvents(); renderCalendar(); } } catch (e) { /* ignore */ } },
    taskAction: skTaskAction,
    provides: {
      'family.pane.school': () => skPaneHtml(),
      'family.shown.school': () => skKiCheck(),
      'school.todayCard': () => skTodayCardHtml(),
      'school.profiles': () => skProfiles(),
      'school.profile': (mid) => skProfile(mid),
      'school.icon': (p) => skIcon(p),
      'school.typeLabel': (p) => skTypeLabel(p),
      'school.memberCard': (m, p) => skMemberCardHtml(m, p),
      'school.syncTasks': () => skSyncFromTasks(),
      'school.homeworkOf': (mid) => skHomeworkOf(mid),
      'school.lettersOf': (mid) => skLettersOf(mid),
      'school.canTick': () => skCanTick(),
      'school.open': skOpenFor,
      'school.toggleHomework': (id) => skToggleHomework(id),
      'school.kidHomework': (m) => kidHomeworkHtml(m),
      'school.calendarEvents': () => schoolCalendarEvents(),
    },
  });
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('school');
