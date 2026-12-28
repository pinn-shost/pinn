/* pinn. – Quick entry: one sentence becomes an event or a task (js/quickentry.js, since 2.9.0)
   Classic script, no build step; loaded after js/clashes.js.
   "Dentist Max Tuesday 3 pm" -> title, person, day and time. Runs on the device only, without AI and without a connection.
   - quickParse(text) reads the sentence. The words of a language (today, every, o'clock …) stand in ONE text key,
     quick.words: "today=heute|tomorrow=morgen|…", several words separated by commas, weekdays by semicolons (Monday first).
     Months come from the browser. Whatever is not understood stays in the title.
   - Tile on the overview (tile "quick"): shows what was understood while typing; with a time it becomes an event, without one a
     task, a tap on the first chip changes that. Every other chip opens the normal window, already filled in.
   - Field at the top of the event and the task window: fills in the fields below. */

const LS_QUICK_CAL = 'pinn.quickCalendar';   // the calendar chosen last
let quickWordsFor = '';
let quickW = null;

/* ---------- words of the language ---------- */
function quickWords() {
  const lang = PINN_I18N.language.code;
  if (quickW && quickWordsFor === lang) return quickW;
  const w = {};
  tk('quick.words').split('|').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) w[part.slice(0, i).trim()] = part.slice(i + 1);
  });
  const list = v => String(v || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  const out = {};
  Object.keys(w).forEach(k => { out[k] = k === 'days' ? w[k].split(';').map(list) : list(w[k]); });
  'today tomorrow dayAfter every daily weekly monthly yearly in later unitDay unitWeek unitMonth unitYear on at of next clock pm am to half and prep me'.split(' ').forEach(k => { out[k] = out[k] || []; });
  out.days = out.days || [];
  const loc = PINN_I18N.language.locale;
  out.months = [...Array(12)].map((_, i) => {
    const d = new Date(2024, i, 15);
    const names = new Set();
    [{ month: 'long' }, { month: 'long', day: 'numeric' }, { month: 'short', day: 'numeric' }].forEach(o => {
      try { new Intl.DateTimeFormat(loc, o).formatToParts(d).forEach(p => { if (p.type === 'month' && /\p{L}{3}/u.test(p.value)) names.add(p.value.toLowerCase().replace(/\.$/, '')); }); } catch (e) { /* unknown language */ }
    });
    return [...names];
  });
  let order = 'dm';
  try { const p = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'numeric' }).formatToParts(new Date(2024, 0, 15)).map(x => x.type); order = p.indexOf('month') < p.indexOf('day') ? 'md' : 'dm'; } catch (e) { /* day first */ }
  out.order = order;
  out.cjk = ['zh', 'ja', 'ko'].includes(lang);
  quickW = out;
  quickWordsFor = lang;
  return out;
}
const quickEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
function quickAny(list) { return list && list.length ? '(?:' + [...list].sort((a, b) => b.length - a.length).map(quickEsc).join('|') + ')' : '(?!)'; }

/* ---------- reading a sentence ---------- */
// -> { title, date, time, endTime, allDay, repeat, every, people: [member IDs], all, isEvent }
function quickParse(text, now) {
  const W = quickWords();
  const today = now || new Date();
  const out = { title: '', date: '', time: '', endTime: '', repeat: 'none', every: 1, people: [], all: false };
  let s = ' ' + String(text || '').replace(/\s+/g, ' ').trim() + ' ';
  const HOLE = '\u0001';   // something was taken out here
  const L = W.cjk ? '()' : '(^|[^\\p{L}\\p{N}])', R = W.cjk ? '' : '(?![\\p{L}\\p{N}])';
  // takes the first match out of the sentence and hands over its groups
  const take = (body, fn) => {
    const m = new RegExp(L + body + R, 'iu').exec(s);
    if (!m || (fn && fn(m.slice(2)) === false)) return false;
    s = s.slice(0, m.index) + (m[1] || '') + ' ' + HOLE + ' ' + s.slice(m.index + m[0].length);
    return true;
  };
  const day = (n) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + n); return isoDate(d); };
  const on = '(?:' + quickAny(W.on) + '\\s*)?', at = '(?:' + quickAny(W.at) + '\\s*)?';
  const hm = (h, m) => (h >= 0 && h < 24 && m >= 0 && m < 60 ? pad2(h) + ':' + pad2(m) : '');

  /* repeating, before "in 2 weeks" and before "all" */
  const dayAny = quickAny(W.days.flat());
  const dayIndex = (word) => W.days.findIndex(l => l.includes(String(word).toLowerCase().replace(/\s+/g, ' ')));
  const units = [['daily', W.unitDay], ['weekly', W.unitWeek], ['monthly', W.unitMonth], ['yearly', W.unitYear]];
  let weekday = -1;
  if (take(quickAny(W.every) + '\\s*(' + dayAny + ')', ([d]) => { weekday = dayIndex(d); })) out.repeat = 'weekly';
  else if (!units.some(([rep, u]) => take(quickAny(W.every) + '\\s*(\\d{1,2})\\s*' + quickAny(u), ([n]) => { out.repeat = rep; out.every = Math.max(1, Number(n)); }) || take(quickAny(W.every) + '\\s*' + quickAny(u), () => { out.repeat = rep; }))) {
    units.some(([rep]) => take(quickAny(W[rep]), () => { out.repeat = rep; }));
  }

  /* day */
  const monthAny = quickAny(W.months.flat());
  const monthOf = (word) => W.months.findIndex(l => l.includes(String(word).toLowerCase()));
  const setDate = (d, m, y) => {
    let year = y ? Number(String(y).length === 2 ? '20' + y : y) : today.getFullYear();
    let dt = new Date(year, m - 1, d);
    if (dt.getMonth() !== m - 1 || dt.getDate() !== Number(d)) return false;
    if (!y && isoDate(dt) < day(0)) dt = new Date(++year, m - 1, d);
    out.date = isoDate(dt);
    return true;
  };
  const found = take(on + '(\\d{4})-(\\d{1,2})-(\\d{1,2})', ([y, m, d]) => setDate(Number(d), Number(m), y))
    || take('(?:(\\d{4})\\s*[年년]\\s*)?(\\d{1,2})\\s*[月월]\\s*(\\d{1,2})\\s*[日号일]', ([y, m, d]) => setDate(Number(d), Number(m), y))
    || take(on + '(\\d{1,2})(?:\\.|º|er|e|st|nd|rd|th)?\\s*(?:' + quickAny(W.of) + '\\s*)?(' + monthAny + ')\\.?(?:\\s+(\\d{4}))?', ([d, m, y]) => setDate(Number(d), monthOf(m) + 1, y))
    || take(on + '(' + monthAny + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th|\\.)?(?:,?\\s+(\\d{4}))?', ([m, d, y]) => setDate(Number(d), monthOf(m) + 1, y))
    || take(on + '(\\d{1,2})\\.\\s?(\\d{1,2})\\.(?:\\s?(\\d{4}|\\d{2}(?!\\s*[:.\\d])))?', ([d, m, y]) => setDate(Number(d), Number(m), y))
    || take(on + '(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?', ([a, b, y]) => { // "9-11" is a time, 12/3 a date
      if (/-/.test(s.slice(0)) && !/\//.test(s) && !y) return false;
      return W.order === 'md' ? setDate(Number(b), Number(a), y) : setDate(Number(a), Number(b), y);
    });
  if (!found) {
    const rel = [[W.dayAfter, 2], [W.tomorrow, 1], [W.today, 0]].some(([w, n]) => take(quickAny(w), () => { out.date = day(n); }));
    if (!rel) {
      const step = (u, days) => take(quickAny(W.in) + '\\s*(\\d{1,3})\\s*' + quickAny(u), ([n]) => { out.date = day(Number(n) * days); })
        || take('(\\d{1,3})\\s*' + quickAny(u) + '\\s*' + quickAny(W.later), ([n]) => { out.date = day(Number(n) * days); });
      if (!step(W.unitDay, 1) && !step(W.unitWeek, 7)) {
        take(quickAny(W.in) + '\\s*(\\d{1,2})\\s*' + quickAny(W.unitMonth), ([n]) => { const d = new Date(today.getFullYear(), today.getMonth() + Number(n), today.getDate()); out.date = isoDate(d); });
      }
    }
  }
  if (!out.date && weekday < 0) take(on + '(?:' + quickAny(W.next) + '\\s*)?(' + dayAny + ')\\.?', ([d]) => { weekday = dayIndex(d); });
  // "am Dienstag, 14.1.": the date counts, the name of the day goes away
  else if (out.date && weekday < 0) take(on + '(' + dayAny + ')[.,]?');

  /* time */
  const C = quickAny(W.clock), PM = quickAny(W.pm), AM = quickAny(W.am);
  const half = (h, w) => { h = Number(h); if (w === 'pm' && h < 12) h += 12; if (w === 'am' && h === 12) h = 0; return h; };
  const T = '(?:(' + PM + ')|(' + AM + '))?\\s*(\\d{1,2})(?:\\s*[:.]\\s*(\\d{2}))?';
  const END = '\\s*(?:(' + C + ')(?:\\s*(\\d{2}))?)?\\s*(?:(' + PM + ')|(' + AM + '))?';
  const read = ([p1, a1, h, m, c, m2, p2, a2]) => ({ h: half(h, p1 || p2 ? 'pm' : a1 || a2 ? 'am' : ''), m: Number(m || m2 || 0), sure: !!(m || c || p1 || p2 || a1 || a2), half: !!(p1 || p2 || a1 || a2) });
  const range = take(at + T + END + '\\s*(?:-|–|~|〜|' + quickAny(W.to) + ')\\s*' + T + END, g => {
    const a = read(g.slice(0, 8)), b = read(g.slice(8, 16));
    if (!a.sure && !b.sure) return false;
    if (b.half && !a.half && a.h < 12 && a.h + 12 <= b.h) a.h += 12;
    const x = hm(a.h, a.m), y = hm(b.h, b.m);
    if (!x || !y) return false;
    out.time = x; out.endTime = y;
    return true;
  });
  if (!range) {
    if (!(W.half.length && take(at + quickAny(W.half) + '\\s*(\\d{1,2})(?:\\s*' + C + ')?', ([h]) => { // "halb 4" = 3:30
      let x = Number(h) - 1;
      if (x >= 0 && x < 7) x += 12;
      const t = hm(x, 30);
      if (!t) return false;
      out.time = t;
      return true;
    }))) {
      take(at + T + END, g => {
        const a = read(g);
        if (!a.sure) return false;
        const t = hm(a.h, a.m);
        if (!t) return false;
        out.time = t;
        return true;
      }) || (W.at.length && take(quickAny(W.at) + '\\s*(\\d{1,2})', ([h]) => { // "um 3" means the afternoon
        let x = Number(h);
        if (x > 0 && x < 7) x += 12;
        const t = hm(x, 0);
        if (!t) return false;
        out.time = t;
        return true;
      }));
    }
  }
  if (weekday >= 0) {
    let n = (weekday - (today.getDay() + 6) % 7 + 7) % 7;
    if (n === 0 && !(out.time && out.time > pad2(today.getHours()) + ':' + pad2(today.getMinutes()))) n = 7;
    if (!out.date) out.date = day(n);
  }

  /* people: at the start or the end of what is left, or next to something already understood. "Present for Mia" stays a title. */
  const names = [];
  members.forEach(m => [m.name, memberLabelRaw(m)].forEach(n => { if (n && String(n).trim().length > 1) names.push([String(n).trim().toLowerCase(), m.id]); }));
  try { const me = currentMember(); if (me) W.me.forEach(x => names.push([x, me.id])); } catch (e) { /* no profile yet */ }
  names.sort((a, b) => b[0].length - a[0].length);
  const link = '(?:\\s*(?:,|&|\\+|' + quickAny(W.and) + ')\\s*)?';
  for (let guard = 0; guard < 12; guard++) {
    const hit = names.some(([n, id]) => {
      const re = new RegExp(L + quickEsc(n) + R, 'iu');
      const m = re.exec(s);
      if (!m) return false;
      const before = s.slice(0, m.index + (m[1] || '').length), after = s.slice(m.index + m[0].length);
      const clean = x => x.replace(new RegExp('^' + link, 'iu'), '').trim();
      const edgeL = !before.trim() || new RegExp(HOLE + '\\s*(?:,|&|\\+|' + quickAny(W.and) + ')?\\s*$', 'iu').test(before);
      const rest = clean(after);
      const edgeR = !rest || rest.startsWith(HOLE) || names.some(([o]) => new RegExp('^' + quickEsc(o) + R, 'iu').test(rest));
      const prep = new RegExp((W.cjk ? '' : '(?:^|[^\\p{L}])') + quickAny(W.prep) + '\\s*$', 'iu').test(before);
      if (prep || (!edgeL && !edgeR)) return false;
      if (!out.people.includes(id)) out.people.push(id);
      s = before + ' ' + HOLE + ' ' + after;
      return true;
    });
    if (!hit) break;
  }
  const allWords = quickAny([PINN_TEXTKERN.assign.WORDS[PINN_I18N.language.code] || PINN_TEXTKERN.assign.WORDS.en].map(x => x[1].toLowerCase()));
  if (!out.people.length && new RegExp('(?:^|\\s|' + HOLE + ')' + allWords + '\\s*(?:' + HOLE + '|$)', 'iu').test(s)) take(allWords, () => { out.all = true; });

  /* what is left is the title */
  const joined = new RegExp(HOLE + '\\s*(?:,|&|\\+|' + quickAny(W.and) + ')\\s*' + HOLE, 'giu');
  while (joined.test(s)) { joined.lastIndex = 0; s = s.replace(joined, HOLE); }
  const title = s.split(HOLE).join(' ').replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, '');
  out.title = title ? title.charAt(0).toUpperCase() + title.slice(1) : '';
  out.isEvent = !!out.time || out.repeat !== 'none';
  return out;
}

/* ---------- from the sentence to the windows ---------- */
function quickPeople(p) { return p.all ? members.map(m => m.id) : p.people; }
function quickEnd(p) {
  if (p.endTime) return p.endTime;
  const e = toMinutes(p.time) + 60;
  return e >= 1440 ? '23:59' : pad2(Math.floor(e / 60)) + ':' + pad2(e % 60);
}
function quickCalendar() {
  const list = calWritableCalendars().filter(c => c.group !== 'viewOnly');
  let last = '';
  try { last = localStorage.getItem(LS_QUICK_CAL) || ''; } catch (e) { /* ignore */ }
  const hit = list.find(c => c.value === last) || list.find(c => c.group === 'family') || list.find(c => c.group === 'shared') || list[0];
  return hit ? hit.value : '';
}
// Data for the event form
function quickEventData(p) {
  const start = p.date || isoDate(new Date());
  const over = p.time && p.endTime && p.endTime <= p.time;
  return {
    title: p.title, assigneeIds: quickPeople(p), allDay: !p.time, startDate: start, startTime: p.time || '',
    endDate: over ? addDaysToDateStr(start, 1) : start, endTime: p.time ? quickEnd(p) : '',
    repeat: p.repeat, repeatInterval: p.every, repeatEnd: 'never', calendarName: quickCalendar(),
  };
}
function quickOpenForm(p, asEvent) {
  if (asEvent) {
    openAddEventModal();
    if (document.getElementById('addEventModal').classList.contains('hidden')) return;
    fillEventForm(quickEventData(p));
    armModalSnapshot('addEventModal');
  } else {
    openTaskModal();
    if (document.getElementById('taskModal').classList.contains('hidden')) return;
    quickFillTask(p);
    armModalSnapshot('taskModal');
  }
}
function quickFillTask(p) {
  if (p.title) document.getElementById('taskTitleInput').value = p.title;
  if (p.date) document.getElementById('taskDueDate').value = p.date;
  const win = !!(p.time && p.endTime);
  document.getElementById('taskTimeWindowCheckbox').checked = win;
  document.getElementById('taskTimeWindowFields').classList.toggle('hidden', !win);
  document.getElementById('taskFromTime').value = win ? p.time : '';
  document.getElementById('taskToTime').value = win ? p.endTime : '';
  taskRemindLoad('taskRemindPicker', 'task', p.time && !win ? p.time : ''); // one time only: a reminder at that time
  if (p.all) pendingTaskAssignees = [TASK_ALL];
  else if (p.people.length) pendingTaskAssignees = p.people.slice();
  renderTaskAssigneeOptions();
}
async function quickCreate(p, asEvent) {
  if (asEvent) {
    const d = quickEventData(p);
    if (!d.calendarName) { quickOpenForm(p, true); return; }
    const payload = evPayload(d);
    queueEventCreate(payload);
    rebuildEvents();
    renderCalendar();
    if (typeof paEmit === 'function') paEmit('event.saved', { title: payload.title, date: payload.startDate, time: payload.startTime, endDate: payload.endDate, endTime: payload.endTime, allDay: payload.allDay, isNew: true });
  } else {
    const ids = p.all ? [TASK_ALL] : p.people;
    const win = !!(p.time && p.endTime);
    const id = newRecordId();
    queueTaskSave({ id, title: p.title, notes: buildAssignedNotes('', ids), dueDate: p.date || isoDate(new Date()), fromTime: win ? p.time : '', toTime: win ? p.endTime : '', remindAt: p.time && !win ? p.time : '' }, true);
    taskRecordsLoaded = true;
    rebuildTaskRecords();
    renderTasks();
    if (typeof paEmit === 'function') paEmit('task.saved', paTaskView(taskRecords.find(x => x.id === id)));
  }
  finShowToast(tk('quick.done', { title: p.title }));
  await flushOutbox();
  notifyIfQueuedOffline();
}
// What was understood, as short texts: [[icon, text], …]
function quickSummary(p) {
  const out = [];
  if (p.date) out.push(['📅', new Date(p.date + 'T00:00:00').toLocaleDateString(sysLocale(), { weekday: 'short', day: 'numeric', month: 'short' })]);
  if (p.time) out.push(['🕒', p.time + (p.endTime ? '–' + p.endTime : '')]);
  if (p.repeat !== 'none') out.push(['🔁', p.every > 1 ? tk('repeat.every') + ' ' + p.every + ' ' + REPEAT_UNIT_LABELS[p.repeat] : tk('repeat.' + p.repeat)]);
  if (p.all) out.push(['👥', tk('tasks.everyone')]);
  p.people.forEach(id => { const m = memberById(id); if (m) out.push(['👤', memberLabel(m)]); });
  return out;
}
function quickEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  return el;
}
function quickInput(id) {
  const input = quickEl('input', 'qe-input');
  Object.assign(input, { id, type: 'text', maxLength: 300, autocomplete: 'off', enterKeyHint: 'done', placeholder: tk('quick.placeholder') });
  input.setAttribute('aria-label', tk('quick.title'));
  return input;
}

/* ---------- tile on the overview ---------- */
let quickAs = '';          // '' = decided by the sentence, 'event' | 'task' = chosen by a tap
function quickTileAvailable() { return !isCurrentUserGuest() && !childLockActive(); }
function renderQuickTile() {
  const box = document.getElementById('quickTileBody');
  if (!box) return;
  const lang = PINN_I18N.language.code;
  if (box.dataset.lang === lang) return; // keep what is being typed
  box.dataset.lang = lang;
  const input = quickInput('quickTileInput');
  const line = quickEl('div', 'qe-line');
  const btn = quickEl('button', 'qe-add', tk('common.add'));
  const chips = quickEl('div', 'qe-chips');
  const clash = quickEl('div', 'clash-box hidden');
  clash.id = 'quickTileClash';
  line.append(input, btn);
  box.replaceChildren(line, chips, clash);
  const draw = () => {
    const text = input.value.trim();
    chips.replaceChildren();
    evClashBox(clash, []);
    btn.disabled = !text;
    if (!text) { quickAs = ''; return null; }
    const p = quickParse(text);
    const ev = quickAs ? quickAs === 'event' : p.isEvent;
    const kind = quickEl('button', 'qe-chip is-kind', (ev ? '📅 ' + tk('search.type.event') : '✅ ' + tk('search.type.task')) + ' ⇄');
    kind.addEventListener('click', () => { quickAs = ev ? 'task' : 'event'; draw(); });
    const edit = (label, cls) => { const b = quickEl('button', 'qe-chip' + (cls || ''), label); b.addEventListener('click', () => { quickOpenForm(p, ev); input.value = ''; draw(); }); return b; };
    chips.append(kind, edit('✏️ ' + (p.title || tk('trash.unnamed')), ' is-title'), ...quickSummary(p).map(([i, t]) => edit(i + ' ' + t)));
    if (ev) evClashBox(clash, evClashes(evPayload(quickEventData(p)), ''));
    return { p, ev };
  };
  const go = () => {
    const r = draw();
    if (!r) return;
    if (!r.p.title) { quickOpenForm(r.p, r.ev); return; }
    input.value = '';
    input.blur();
    quickCreate(r.p, r.ev);
    draw();
  };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
  btn.addEventListener('click', go);
  draw();
}

/* ---------- field in the event and the task window ---------- */
// kind 'event' | 'task' = new entry: show the empty field; '' = an entry is edited: no field
function quickFieldReset(kind) {
  ['event', 'task'].forEach(k => {
    const box = document.getElementById(k + 'Quick');
    if (!box) return;
    if (k === kind || !kind) box.classList.toggle('hidden', k !== kind);
    if (k !== kind) return;
    const input = quickInput(k + 'QuickInput');
    const label = quickEl('label', 'qe-label', tk('quick.title'));
    label.htmlFor = input.id;
    box.replaceChildren(label, input);
    input.addEventListener('input', () => quickFieldApply(k, input.value));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); input.blur(); } });
  });
}
function quickFieldApply(kind, text) {
  if (!text.trim()) return;
  const p = quickParse(text);
  if (kind === 'task') { quickFillTask(p); return; }
  const now = parseFormEvent();
  const d = quickEventData(p);
  if (!p.date) { d.startDate = now.startDate; d.endDate = now.endDate; }
  if (!p.time && !p.date) d.allDay = now.allDay;
  if (!p.time && !d.allDay) { d.startTime = now.startTime; d.endTime = now.endTime; }
  fillEventForm({ ...now, ...d, assigneeIds: d.assigneeIds.length ? d.assigneeIds : now.assigneeIds, calendarName: now.calendarName });
}
// what stands in the event window right now
function parseFormEvent() {
  const f = evFormPayload();
  return { ...f, notes: document.getElementById('eventNotesInput').value, assigneeIds: pendingEventAssignees.slice(), rides: { ...evRides } };
}
document.getElementById('eventCalendarSelect').addEventListener('change', (e) => { try { localStorage.setItem(LS_QUICK_CAL, e.target.value); } catch (err) { /* ignore */ } });

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('quickentry');
