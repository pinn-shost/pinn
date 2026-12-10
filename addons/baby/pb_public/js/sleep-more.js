/* pinn. – Baby add-on, more areas (js/sleep-more.js, since add-on 1.2.0)
   Part of the add-on "Baby" (not part of pinn.). Loaded by js/sleep.js after js/sleep-med.js. Classic script, shared global scope:
   every name starts with "slx" / "SLX_".

   Four areas, all records of "baby_entries" (same collection, same fields as feeding or diapers):
   - medicine doses (type "medicine", data { name, dose, unit, minH, supp }) - a section of the tab "Medicine" (js/sleep-med.js):
     name, dose, unit and a minimum time between two doses that only reminds (it never blocks an entry);
   - bath (tab "Bath", type "bath", data { kind, soap, shampoo }) - one tap per kind, "last bath" on top;
   - activities (tab "Activities", type "activity", data { kind, label }) - start / stop timer or add afterwards;
   - milestones (tab "Milestones", type "milestone", data { cat, title }) - kept for good, so they have their own load (the add-on
     keeps only the last SL_KEEP_DAYS days on the device).
   Warning cards ("no feeding for 4 h", "no diaper for 4 h") on the overview use the thresholds of the child (modules.warn =
   { feed, diaper } hours, 0 = off, set in the popup of the child); the server sends the same warnings as push (pb_hooks/pinn-sleepmsg.js).
   The areas plug into the add-on through the small lists SL_X (js/sleep.js) and the tables SL_PAGES / SL_HANDLERS. */

const SLX_TYPES = ['medicine', 'bath', 'activity', 'milestone'];
const SLX_UNITS = ['ml', 'mg', 'g', 'drops', 'tablet', 'suppository', 'piece'];
const SLX_BATH = ['full', 'sponge', 'wipe'];
const SLX_ACT = ['indoor', 'outdoor', 'walk', 'other'];
const SLX_CATS = ['motor', 'cognitive', 'social', 'language', 'custom'];
const SLX_ICON = { medicine: '💊', bath: '🛁', activity: '🎈', milestone: '⭐' };
const SLX_TAB_OF = { medicine: 'med', bath: 'bath', activity: 'activity', milestone: 'milestone' };   // area (switch in the settings of the child) of a type
Object.keys(SLX_ICON).forEach(k => { SL_ICON[k] = SLX_ICON[k]; });
['bath', 'activity', 'milestone'].forEach(k => { SL_TAB_ICON[k] = SLX_ICON[k]; });

/* ---------- Helpers ---------- */
function slxMine(e) { return !!e && SLX_TYPES.includes(e.type); }
function slxMedKey(name) { return String(name || '').trim().toLowerCase(); }
function slxAgo(ms) { const m = Math.floor(ms / SL_MIN); return m < 1 ? slT('x.now') : slT('x.ago', { t: slDur(m) }); }
function slxUnit(u) { return SLX_UNITS.includes(u) ? slT('unit.' + u) : String(u || ''); }
function slxDose(d) { return d && Number(d.dose) > 0 ? slFmt(Number(d.dose), 2) + ' ' + slxUnit(d.unit) : ''; }
// clock time, with the weekday when it is not today
function slxWhen(d) { return (slDayKey(d) === slDayKey(new Date()) ? '' : d.toLocaleDateString(slLocale(), { weekday: 'short' }) + ' ') + slTime(d); }
function slxCreate(kid, type, start, end, data, note) {
  const id = slId();
  slDo(SL_ENTRIES, 'create', id, { familie: slFam(), child: kid.id, type: type, start: slIso(start), end: end === '' ? '' : slIso(end || start), data: data, note: note || '', photo: '', by: slMe().id || '' });
  return id;
}
function slxAgeText(kid, d) {
  const days = slAgeDays(kid, d);
  if (days == null || days < 0) return '';
  if (days < 14) return slT('ms.ageDays', { n: Math.max(0, Math.round(days)) });
  if (days < 100) return slT('ms.ageWeeks', { n: Math.floor(days / 7) });
  return slT('ms.ageMonths', { n: Math.floor(days / 30.4375) });
}
function slxMinutes(list, now) { return list.reduce((s, e) => s + ((slDate(e.end) || now) - slDate(e.start)) / SL_MIN, 0); }

/* ---------- Milestones are kept for good: their own load ---------- */
let slxMsMap = {};        // id -> entry, loaded from the server (also what is older than SL_KEEP_DAYS)
let slxMsKid = '';
let slxMsAt = 0;
let slxMsBusy = false;
let slxMsFailed = false;
let slxMsFilter = 'all';
function slxAllMilestones(kid) {
  const m = {};
  Object.keys(slxMsMap).forEach(id => { if (slxMsMap[id].child === kid.id) m[id] = slxMsMap[id]; });
  slEntries.forEach(e => { if (e.type === 'milestone' && e.child === kid.id && slDate(e.start)) m[e.id] = e; });
  return Object.keys(m).map(id => m[id]).sort((a, b) => slDate(b.start) - slDate(a.start));
}
async function slxLoadMilestones(kid, force) {
  if (slxMsBusy || typeof pb === 'undefined' || !slOnline()) return;
  if (!force && slxMsKid === kid.id && Date.now() - slxMsAt < 5 * SL_MIN) return;
  slxMsBusy = true;
  try {
    try { await slFlush(); } catch (e) { /* offline: what waits in the queue stays there */ }   // what is still waiting to be sent must not jump back
    const rows = await pb.collection(SL_ENTRIES).getFullList({ filter: pb.filter("child = {:c} && type = 'milestone'", { c: kid.id }), sort: '-start', requestKey: null });
    const next = {};
    rows.forEach(r => { const p = slPlainEntry(r); next[p.id] = p; });
    Object.keys(slxMsMap).forEach(id => { if (slxMsMap[id].child !== kid.id) next[id] = slxMsMap[id]; });
    slxMsMap = next; slxMsKid = kid.id; slxMsAt = Date.now(); slxMsFailed = false;
  } catch (e) { slxMsFailed = true; slxMsKid = kid.id; slxMsAt = Date.now(); } finally { slxMsBusy = false; }   // a failure also waits 5 minutes (no request loop)
  if (slVisible() && slTab === 'milestone') renderSleep();
}

/* ---------- Texts of the new types (lists, today's timeline) ---------- */
function slxText(e) {
  if (!slxMine(e)) return null;
  const d = e.data || {};
  if (e.type === 'medicine') return [d.name || slT('tab.med'), slxDose(d), d.supp ? slT('dose.suppTag') : ''].filter(Boolean).join(' · ');
  if (e.type === 'bath') return [slT('bath.' + (SLX_BATH.includes(d.kind) ? d.kind : 'full')), d.soap ? slT('bath.soap') : '', d.shampoo ? slT('bath.shampoo') : ''].filter(Boolean).join(' · ');
  if (e.type === 'activity') {
    const label = d.kind === 'other' && d.label ? d.label : slT('actv.' + (SLX_ACT.includes(d.kind) ? d.kind : 'other'));
    const dur = e.end && e.end !== e.start ? slDur((slDate(e.end) - slDate(e.start)) / SL_MIN) : '';
    return [label, e.end ? dur : slT('log.running')].filter(Boolean).join(' · ');
  }
  return d.title || slT('tab.milestone');
}

/* ---------- One popup for doses, bath, activity and milestone ---------- */
function slxSeg(id, items, cur) {
  return '<div class="sl-seg-sw wide" id="' + id + '">' + items.map(i => '<button type="button" data-v="' + slEsc(i[0]) + '" class="' + (cur === i[0] ? 'on' : '') + '">' + slEsc(i[1]) + '</button>').join('') + '</div>';
}
function slxOpen(type, id, preset) {
  const kid = slKid();
  if (!kid) return;
  const e = id ? (slEntries.find(x => x.id === id) || slxMsMap[id] || null) : null;
  if (e) type = e.type;
  const p = preset || {};
  const d = Object.assign({}, e ? e.data : {}, e ? {} : p);
  const now = new Date();
  const start = e ? slDate(e.start) : now;
  const end = e ? slDate(e.end) : null;
  let kind = d.kind, cat = d.cat;
  let body = '';
  if (type === 'medicine') {
    const names = Array.from(new Set(slEntriesOf(kid.id, 'medicine').map(x => (x.data || {}).name).filter(Boolean)));
    body += slField('slxName', slT('dose.name'), '<input class="sl-input" id="slxName" list="slxMedList" maxlength="60" autocomplete="off" value="' + slEsc(d.name || '') + '"><datalist id="slxMedList">' + names.map(n => '<option value="' + slEsc(n) + '">').join('') + '</datalist>')
      + '<div class="sl-two">' + slField('slxDose', slT('dose.dose'), '<input class="sl-input" id="slxDose" inputmode="decimal" autocomplete="off" value="' + slEsc(d.dose ? slNumField(d.dose) : '') + '">')
      + slField('slxUnit', slT('dose.unit'), '<select class="sl-input" id="slxUnit">' + SLX_UNITS.map(u => '<option value="' + u + '"' + ((d.unit || 'ml') === u ? ' selected' : '') + '>' + slEsc(slxUnit(u)) + '</option>').join('') + '</select>') + '</div>'
      + slField('slxMinH', slT('dose.minH'), '<input class="sl-input" id="slxMinH" inputmode="decimal" autocomplete="off" placeholder="6" value="' + slEsc(d.minH ? slNumField(d.minH) : '') + '">')
      + '<label class="sl-check"><input type="checkbox" id="slxSupp"' + (d.supp ? ' checked' : '') + '><span>' + slEsc(slT('dose.supp')) + '</span></label>';
  } else if (type === 'bath') {
    kind = SLX_BATH.includes(kind) ? kind : 'full';
    body += slField('slxKind', slT('x.kind'), slxSeg('slxKind', SLX_BATH.map(k => [k, slT('bath.' + k)]), kind))
      + '<label class="sl-check"><input type="checkbox" id="slxSoap"' + (d.soap === false ? '' : ' checked') + '><span>' + slEsc(slT('bath.soap')) + '</span></label>'
      + '<label class="sl-check"><input type="checkbox" id="slxShampoo"' + (d.shampoo === false ? '' : ' checked') + '><span>' + slEsc(slT('bath.shampoo')) + '</span></label>';
  } else if (type === 'activity') {
    kind = SLX_ACT.includes(kind) ? kind : 'indoor';
    body += slField('slxKind', slT('x.kind'), slxSeg('slxKind', SLX_ACT.map(k => [k, slT('actv.' + k)]), kind))
      + '<div data-only="other">' + slField('slxLabel', slT('actv.label'), '<input class="sl-input" id="slxLabel" maxlength="60" value="' + slEsc(d.label || '') + '">') + '</div>';
  } else {
    cat = SLX_CATS.includes(cat) ? cat : 'motor';
    body += slField('slxCat', slT('ms.cat'), slxSeg('slxCat', SLX_CATS.map(c => [c, slT('ms.' + c)]), cat))
      + '<div class="slx-chips" id="slxSug"></div>'
      + slField('slxTitle', slT('ms.title'), '<input class="sl-input" id="slxTitle" maxlength="120" autocomplete="off" value="' + slEsc(d.title || '') + '">');
  }
  const timed = type === 'activity';
  if (type === 'milestone') body += slField('slxStart', slT('x.date'), '<input class="sl-input" type="date" id="slxStart" value="' + slEsc(slDayKey(start)) + '">');
  else {
    body += '<div class="sl-two">' + slField('slxStart', slT(timed ? 'x.start' : 'x.time'), '<input class="sl-input" type="datetime-local" id="slxStart" value="' + slEsc(slLocalInput(start)) + '">')
      + (timed ? slField('slxEnd', slT('x.end'), '<input class="sl-input" type="datetime-local" id="slxEnd" value="' + (end ? slEsc(slLocalInput(end)) : '') + '">') : '') + '</div>';
    if (timed) body += '<label class="sl-check"><input type="checkbox" id="slxRun"' + ((e && !e.end) || (!e && p.run) ? ' checked' : '') + '><span>' + slEsc(slT('x.running')) + '</span></label>';
  }
  body += slField('slxNote', type === 'milestone' ? slT('ms.desc') : slT('log.note'), '<input class="sl-input" id="slxNote" maxlength="500" value="' + slEsc(e ? e.note : '') + '">');
  const titleKey = type === 'medicine' ? (e ? 'dose.edit' : 'dose.give') : type === 'bath' ? 'bath.new' : type === 'activity' ? 'actv.new' : 'ms.new';
  const m = slModal('slEntryModal', '<h3>' + slEsc(slT(titleKey)) + '</h3>' + body + '<p class="sl-error" id="slxErr"></p>'
    + '<div class="sl-foot">' + (e ? '<button type="button" class="sl-btn danger" id="slxDel">' + slEsc(slT('btn.delete')) + '</button>' : '') + '<span class="sl-fill"></span>'
    + '<button type="button" class="sl-btn" data-sl-close>' + slEsc(slT('btn.cancel')) + '</button><button type="button" class="sl-btn primary" id="slxSave">' + slEsc(slT('btn.save')) + '</button></div>');
  const $ = (s) => m.querySelector(s);
  const pick = (sel, cb) => m.querySelectorAll(sel + ' [data-v]').forEach(b => { b.onclick = () => { m.querySelectorAll(sel + ' [data-v]').forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset.v); }; });
  if (type === 'bath') pick('#slxKind', v => { kind = v; });
  if (type === 'activity') {
    const show = () => m.querySelectorAll('[data-only]').forEach(x => x.classList.toggle('sl-hide', x.dataset.only !== kind));
    pick('#slxKind', v => { kind = v; show(); }); show();
    const run = $('#slxRun'), endEl = $('#slxEnd');
    if (run && endEl) { const sync = () => { endEl.disabled = run.checked; }; run.onchange = sync; sync(); }
  }
  if (type === 'milestone') {
    // suggestions to tap (only what is not logged yet); built as DOM nodes, never as markup from a text
    const sugs = () => {
      const have = new Set(slxAllMilestones(kid).map(x => String((x.data || {}).title || '').toLowerCase()));
      const list = cat === 'custom' ? [] : String(slT('sug.' + cat)).split('|').filter(s => s && !have.has(s.toLowerCase()));
      const box = $('#slxSug');
      box.textContent = '';
      list.forEach(s => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'slx-chip'; b.textContent = s;
        b.onclick = () => { $('#slxTitle').value = s; };
        box.appendChild(b);
      });
    };
    pick('#slxCat', v => { cat = v; sugs(); }); sugs();
  }
  $('#slxSave').onclick = () => {
    const err = $('#slxErr');
    const sv = $('#slxStart').value;
    const s = type === 'milestone' ? slDate(sv ? sv + 'T12:00:00' : '') : slDate(sv);
    if (!s) { err.textContent = slT('x.errTime'); return; }
    if (s > new Date(Date.now() + (type === 'milestone' ? 12 * 3600000 : 5 * SL_MIN))) { err.textContent = slT('x.errFuture'); return; }
    const data = {};
    let en = s, running = false;
    if (type === 'medicine') {
      const name = $('#slxName').value.trim().slice(0, 60);
      const dose = slNum($('#slxDose').value);
      const minRaw = $('#slxMinH').value.trim();
      const minH = minRaw === '' ? NaN : slNum(minRaw);
      if (!name) { err.textContent = slT('dose.errName'); return; }
      if (isNaN(dose) || dose <= 0 || dose > 10000) { err.textContent = slT('dose.errDose'); return; }
      if (minRaw !== '' && (isNaN(minH) || minH < 0 || minH > 168)) { err.textContent = slT('dose.errMin'); return; }
      Object.assign(data, { name: name, dose: Math.round(dose * 100) / 100, unit: $('#slxUnit').value, minH: isNaN(minH) || minH === 0 ? '' : Math.round(minH * 10) / 10, supp: $('#slxSupp').checked });
      // too early after the last dose of the same medicine: ask once (the minimum time only reminds)
      const last = slEntriesOf(kid.id, 'medicine').filter(x => slxMedKey((x.data || {}).name) === slxMedKey(name) && (!e || x.id !== e.id) && slDate(x.start) <= s).sort((a, b) => slDate(b.start) - slDate(a.start))[0];
      const hrs = Number(data.minH) || 0;   // an emptied field switches the check off for this dose
      if (last && hrs > 0) {
        const next = new Date(slDate(last.start).getTime() + hrs * 3600000);
        if (s < next && !confirm(slT('dose.tooEarly', { ago: slDur((s - slDate(last.start)) / SL_MIN), time: slxWhen(next) }))) return;
      }
    } else if (type === 'bath') {
      Object.assign(data, { kind: kind, soap: $('#slxSoap').checked, shampoo: $('#slxShampoo').checked });
    } else if (type === 'activity') {
      const run = $('#slxRun'), endEl = $('#slxEnd');
      running = !!(run && run.checked);
      en = running ? null : slDate(endEl.value);
      if (!running && !en) { err.textContent = slT('x.errTime'); return; }
      if (en && en < s) { err.textContent = slT('x.errOrder'); return; }
      if (en && en - s > 12 * 3600000) { err.textContent = slT('x.errLong'); return; }
      if (running && slEntriesOf(kid.id, 'activity').some(x => !x.end && (!e || x.id !== e.id))) { err.textContent = slT('actv.errRunning'); return; }
      Object.assign(data, { kind: kind, label: kind === 'other' ? $('#slxLabel').value.trim().slice(0, 60) : '' });
    } else {
      const title = $('#slxTitle').value.trim().slice(0, 120);
      if (!title) { err.textContent = slT('ms.errTitle'); return; }
      Object.assign(data, { cat: cat, title: title });
    }
    const rec = { start: slIso(s), end: running ? '' : slIso(en || s), data: data, note: $('#slxNote').value.trim().slice(0, 500) };
    if (e) {
      slDo(SL_ENTRIES, 'update', e.id, rec);
      if (slxMsMap[e.id]) slxMsMap[e.id] = Object.assign({}, slxMsMap[e.id], rec);
    } else {
      const nid = slxCreate(kid, type, s, running ? '' : (en || s), data, rec.note);
      if (type === 'milestone') slxMsMap[nid] = slPlainEntry({ id: nid, child: kid.id, type: 'milestone', start: rec.start, end: rec.end, data: data, note: rec.note });
    }
    slCloseModal('slEntryModal');
    renderSleep();
  };
  const del = $('#slxDel');
  if (del) del.onclick = () => {
    if (!confirm(slT('log.confirmDelete'))) return;
    slDo(SL_ENTRIES, 'delete', e.id); delete slxMsMap[e.id];
    slCloseModal('slEntryModal'); renderSleep();
  };
}
// The entry popup of the add-on asks the areas first: true = handled here
function slxOpener(type, id, opts) {
  const e = id ? (slEntries.find(x => x.id === id) || slxMsMap[id] || null) : null;
  const tp = e ? e.type : type;
  if (!SLX_TYPES.includes(tp)) return false;
  slxOpen(tp, id, opts);
  return true;
}

/* ---------- Doses: a section of the tab "Medicine" ---------- */
function slxDosesHtml(kid, now) {
  const list = slSorted(slEntriesOf(kid.id, 'medicine'), true);
  const byName = {};
  list.forEach(e => { const k = slxMedKey((e.data || {}).name); if (k) (byName[k] = byName[k] || []).push(e); });
  let html = '<div class="sl-card-h slx-h">' + slEsc(slT('dose.title')) + '</div><div class="sl-actions"><button type="button" class="sl-btn primary" data-sl="new-entry" data-type="medicine">＋ ' + slEsc(slT('dose.new')) + '</button></div>';
  const keys = Object.keys(byName);
  if (!keys.length) html += '<div class="sl-card sl-empty"><span class="sl-ico">💊</span>' + slEsc(slT('dose.none')) + '</div>';
  keys.forEach(k => {
    const l = byName[k], last = l[0], d = last.data || {};
    const today = l.filter(x => slDayKey(slDate(x.start)) === slDayKey(now)).length;
    const hrs = Number(d.minH) || 0;
    const next = hrs > 0 ? new Date(slDate(last.start).getTime() + hrs * 3600000) : null;
    const wait = next && next > now;
    html += '<div class="sl-card slx-med' + (wait ? ' slx-wait' : '') + '"><div class="sl-row" style="border:0;padding:0"><span class="sl-row-ico">' + (d.supp ? '🌿' : '💊') + '</span><span class="sl-grow"><b>' + slEsc(d.name) + '</b>'
      + '<span class="sl-sub">' + slEsc(slT('dose.last', { dose: slxDose(d) || '–', ago: slxAgo(now - slDate(last.start)) })) + (today ? ' · ' + slEsc(slT('x.todayN', { n: today })) : '') + '</span>'
      + (next ? '<span class="sl-sub ' + (wait ? 'slx-warn' : 'slx-ok') + '">' + slEsc(wait ? slT('dose.next', { time: slxWhen(next) }) : slT('dose.ok')) + '</span>' : '') + '</span>'
      + '<button type="button" class="sl-btn small primary" data-sl="slx-dose" data-name="' + slEsc(d.name) + '">' + slEsc(slT('dose.btn')) + '</button></div></div>';
  });
  html += '<p class="sl-hint" style="margin:8px 0 12px">' + slEsc(slT('dose.hint')) + '</p>';
  if (list.length) html += slListHtml(list, now, l => ({ html: slEsc(String(l.length) + '×') }));
  return html;
}

/* ---------- Pages ---------- */
function slxPageBath(kid, now) {
  const list = slSorted(slEntriesOf(kid.id, 'bath'), true);
  const last = list[0];
  let sub = slT('bath.never');
  if (last) {
    const days = Math.floor((new Date(slDayKey(now) + 'T12:00:00') - new Date(slDayKey(slDate(last.start)) + 'T12:00:00')) / 86400000);
    sub = days <= 0 ? slT('bath.today') : slT('bath.days', { n: days });
  }
  return '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('bath.last')) + '</div><b>' + slEsc(sub) + '</b></div>'
    + '<div class="sl-quickgrid">' + SLX_BATH.map(k => '<button type="button" class="sl-quick" data-sl="slx-bath" data-kind="' + k + '"><span>🛁</span><small>' + slEsc(slT('bath.' + k)) + '</small></button>').join('') + '</div>'
    + slListHtml(list, now, l => ({ html: slEsc(String(l.length) + '×') }));
}
function slxPageActivity(kid, now) {
  const list = slSorted(slEntriesOf(kid.id, 'activity'), true);
  const run = list.find(e => !e.end);
  const todayList = list.filter(e => slDayKey(slDate(e.start)) === slDayKey(now));
  let html = '';
  if (run) html += '<div class="sl-card sl-timers"><div class="sl-timer"><span class="sl-row-ico">🎈</span><span class="sl-grow">' + slEsc(String(slxText(run)).split(' · ')[0]) + ' <b>' + slEsc(slClock((now - slDate(run.start)) / SL_MIN)) + '</b></span>'
    + '<button type="button" class="sl-btn primary small" data-sl="slx-stop" data-id="' + slEsc(run.id) + '">' + slEsc(slT('actv.stop')) + '</button></div></div>';
  else html += '<div class="sl-quickgrid">' + SLX_ACT.filter(k => k !== 'other').map(k => '<button type="button" class="sl-quick" data-sl="slx-start" data-kind="' + k + '"><span>' + (k === 'walk' ? '🚶' : k === 'outdoor' ? '🌳' : '🧸') + '</span><small>' + slEsc(slT('actv.' + k)) + '</small></button>').join('') + '</div>';
  html += '<div class="sl-actions"><button type="button" class="sl-btn" data-sl="new-entry" data-type="activity">＋ ' + slEsc(slT('actv.manual')) + '</button></div>'
    + '<div class="sl-stats"><div class="sl-stat"><small>' + slEsc(slT('actv.today')) + '</small><b>' + slEsc(slDur(slxMinutes(todayList, now))) + '</b></div><div class="sl-stat"><small>' + slEsc(slT('tab.activity')) + '</small><b>' + todayList.length + '</b></div></div>'
    + slListHtml(list, now, l => slDur(slxMinutes(l, now)));
  return html;
}
function slxPageMilestone(kid, now) {
  slxLoadMilestones(kid, false);
  const list = slxAllMilestones(kid);
  const shown = slxMsFilter === 'all' ? list : list.filter(e => ((e.data || {}).cat || 'custom') === slxMsFilter);
  let html = '<div class="sl-actions"><button type="button" class="sl-btn primary" data-sl="new-entry" data-type="milestone">＋ ' + slEsc(slT('ms.new')) + '</button></div>'
    + '<div class="sl-seg-sw slx-scroll" role="group">' + [['all', slT('ms.all')]].concat(SLX_CATS.map(c => [c, slT('ms.' + c)])).map(i => '<button type="button" class="' + (slxMsFilter === i[0] ? 'on' : '') + '" data-sl="slx-filter" data-v="' + i[0] + '">' + slEsc(i[1]) + '</button>').join('') + '</div>';
  if (slxMsBusy && !list.length) html += '<p class="sl-hint">' + slEsc(slT('ms.loading')) + '</p>';
  else if (slxMsFailed) html += '<p class="sl-hint">' + slEsc(slT('ms.offline')) + '</p>';
  if (!shown.length) return html + '<div class="sl-card sl-empty"><span class="sl-ico">⭐</span>' + slEsc(slT('x.empty')) + '</div>';
  return html + '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('ms.count', { n: shown.length })) + '</div>' + shown.map(e => {
    const d = e.data || {}, when = slDate(e.start);
    return '<div class="sl-row tap" data-sl="edit-entry" data-id="' + slEsc(e.id) + '"><span class="sl-row-ico">⭐</span><span class="sl-grow">' + slEsc(d.title || '') + '<span class="sl-sub">' + slEsc([slT('ms.' + (SLX_CATS.includes(d.cat) ? d.cat : 'custom')), slxAgeText(kid, when), e.note].filter(Boolean).join(' · ')) + '</span></span>'
      + '<span class="sl-row-t">' + slEsc(when.toLocaleDateString(slLocale(), { day: 'numeric', month: 'short', year: 'numeric' })) + '</span></div>';
  }).join('') + '</div>';
}

/* ---------- Handlers ---------- */
Object.assign(SL_HANDLERS, {
  'slx-dose': (el) => {
    const kid = slKid(); if (!kid) return;
    const last = slSorted(slEntriesOf(kid.id, 'medicine').filter(e => slxMedKey((e.data || {}).name) === slxMedKey(el.dataset.name)), true)[0];
    slxOpen('medicine', '', last ? { name: last.data.name, dose: last.data.dose, unit: last.data.unit, minH: last.data.minH, supp: last.data.supp } : { name: el.dataset.name });
  },
  'slx-bath': (el) => {
    const kid = slKid(); if (!kid) return;
    slxCreate(kid, 'bath', new Date(), null, { kind: SLX_BATH.includes(el.dataset.kind) ? el.dataset.kind : 'full', soap: true, shampoo: true }, '');
    renderSleep(); slToast(slT('x.saved'));
  },
  'slx-start': (el) => {
    const kid = slKid(); if (!kid || slEntriesOf(kid.id, 'activity').some(e => !e.end)) { renderSleep(); return; }
    slxCreate(kid, 'activity', new Date(), '', { kind: SLX_ACT.includes(el.dataset.kind) ? el.dataset.kind : 'indoor', label: '' }, '');
    renderSleep();
  },
  'slx-stop': (el) => {
    const e = slEntries.find(x => x.id === el.dataset.id);
    if (!e || e.end) { renderSleep(); return; }
    const now = new Date();
    if (now - slDate(e.start) < 20000) slDo(SL_ENTRIES, 'delete', e.id);   // tapped by mistake
    else slDo(SL_ENTRIES, 'update', e.id, { end: slIso(now) });
    renderSleep();
  },
  'slx-filter': (el) => { slxMsFilter = SLX_CATS.includes(el.dataset.v) ? el.dataset.v : 'all'; renderSleep(); },
});
Object.assign(SL_PAGES, { bath: slxPageBath, activity: slxPageActivity, milestone: slxPageMilestone });

/* ---------- Warning cards on the overview ---------- */
function slxWarnCfg(kid) { const w = kid && kid.modules && kid.modules.warn; return { feed: Number(w && w.feed) || 0, diaper: Number(w && w.diaper) || 0 }; }
function slxWarnHtml(kid, now) {
  const c = slxWarnCfg(kid);
  const card = (text) => '<div class="sl-card slx-alert">⚠️ ' + slEsc(text) + '</div>';
  let out = '';
  if (c.feed > 0 && slOn(kid, 'feed')) {
    const last = slSorted(slEntriesOf(kid.id, 'feed'), true)[0];
    const asleep = slLogsOf(kid.id).some(l => !l.end);
    if (last && last.end !== '' && !asleep) { const ms = now - slDate(last.end || last.start); if (ms >= c.feed * 3600000) out += card(slT('warn.feedMsg', { t: slDur(ms / SL_MIN) })); }
  }
  if (c.diaper > 0 && slOn(kid, 'diaper')) {
    const last = slSorted(slEntriesOf(kid.id, 'diaper'), true)[0];
    if (last) { const ms = now - slDate(last.start); if (ms >= c.diaper * 3600000) out += card(slT('warn.diaperMsg', { t: slDur(ms / SL_MIN) })); }
  }
  return out;
}
// Quick buttons on the overview (only for areas that are switched on for the child)
function slxQuick(kid) {
  const q = (type, area) => slOn(kid, area) ? '<button type="button" class="sl-quick" data-sl="new-entry" data-type="' + type + '"><span>' + SLX_ICON[type] + '</span><small>' + slEsc(slT(type === 'medicine' ? 'dose.short' : 'tab.' + type)) + '</small></button>' : '';
  return SLX_TYPES.map(t => q(t, SLX_TAB_OF[t])).filter(Boolean);
}

/* ---------- Plug into the add-on ---------- */
SL_X.text.push(slxText);
SL_X.open.push(slxOpener);
SL_X.homeTop.push(slxWarnHtml);
SL_X.quick.push(slxQuick);
// the clock of a running activity moves (the add-on redraws only some tabs on its own)
setInterval(() => {
  try { if (slVisible() && slTab === 'activity' && !document.querySelector('.sl-modal:not(.hidden)') && slEntries.some(e => e.type === 'activity' && !e.end)) renderSleep(); } catch (e) { /* page not there */ }
}, 30000);
