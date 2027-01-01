/* pinn. add-on "health" – Health page per person (js/health.js; part of pinn. from 1.149.0 to 1.177, add-on since 1.178.0; until add-on
   2.0.0 "gesundheit" with js/gesundheit.js)
   Loaded by pinn. (js/erweiterungen.js) after the page, from the manifest addon.json. Classic script: all top-level names share
   one global scope with the files of pinn. (prefix gh…, CSS classes hp-… in css/health.css of this add-on).
   What pinn. keeps: the emergency pass (famPass, area "emergency") and the emergency numbers – without this add-on the tab
   "Health" of the family page is the tab "Emergency" again –, the travel pharmacy of the packing lists (it asks this add-on for
   the medicines: "health.travelMeds"), the push texts (push.health.*, pinn-pushtext.js), the photo of a pack (KI service of pinn.),
   the banners (pnHealthBandHtml, bwBand; the banner keys "gesundheit" and "gesundheit:<member>" are stored choices of the
   families and keep their names) and the menu lock of the area "family:health". The shortcuts "Drinking", "Hand washing" and
   "Medication" (until 1.177 in js/kurzbefehle.js and js/kurzfenster.js) come from here, with their old ids (legacyId).
   Registration with pinn. and the services for the core: at the end of this file.
   Service for other add-ons (1.1.0): "health.openMeds"(member ID, { label, run }) opens the medication of a person; the back button
   of the health page then shows the label and leads back (e.g. to the tab "Medicine" of the add-on "Baby").

   Family → tab "Health" (replaces the tab "Emergency"): the emergency numbers, every person (tap = their health
   page) and the pets' emergency passes. The health page is built from blocks the person switches on (like Home):
     drink        daily goal, glasses per day (popup: drink → amount), hints how much is still to go
     meds         medication & vitamins with times, ticked off per day
     hands        hand washing counter per day
     values       weight, blood pressure, pulse
     vaccines     vaccinations with the next due date
     appointments doctor's appointments
     sun          sunscreen: today's UV index from the weather of the home, "applied" per day (since 1.153.1)
     sleep        bedtime and "How did you sleep?" (three faces) per night (since 1.153.1)
     fruit        fruit & vegetables: portions per day against a goal (default 5) (since 1.153.1)
     tick         tick check in the evening, April to October (since 1.153.1)
     checkup      check-ups that come back (dentist, check-up …) and for children the German U/J examinations by age (since 1.153.1)
   The page itself, the tank and the sheets: js/healthpage.js. The emergency pass belongs to the family page of pinn.
   ("pass" in the health data of former versions is no longer used).

   Server: pb_hooks/health.pb.js + pinn-health.js, collection "health" (one record per member; until 2.0.0 "gesundheit").
   Only the person themself sees their data, for children also the adults. Since 2.1.0 an adult can release single blocks for
   the other adults ("share"); they get them read only. GET /api/pinn/health returns exactly these members; every save sends the "updated" of the last read – on a conflict (409) the change is
   applied again to the newer server state and sent once more.

   Data of a member (data):
     { blocks: { drink, meds, hands, values, vaccines, appointments … }, share: { <block>: true },
       drink: { goal, from, to, log: { <YYYY-MM-DD>: [{ id, t, kind, ml }] } },
       meds: { list: [{ id, name, kind: 'med'|'vit'|'other', dose, times: ['08:00'] }], taken: { <date>: ['<id>@<time>'] } },
       hands: { log: { <date>: n } },
       values: [{ id, date, weight, sys, dia, pulse }],
       vaccines: [{ id, name, date, next }],
       appointments: [{ id, date, time, who, note }],
       sun: { log: { <date>: true }, remind },  sleep: { bed: 'HH:MM', log: { <date>: 1|2|3 }, remind },
       fruit: { goal, log: { <date>: n }, remind },  tick: { log: { <date>: true }, remind },
       checkup: { list: [{ id, kind, name, every (months), last: <date>, added: <date> }], u: true|false, uDone: ['U4', …], remind } }
   Day logs older than GH_KEEP_DAYS are dropped when saving.

   Push reminders (since 1.149.1, server: pinn-health.js#runCron; since 1.150.3 for a child the parents get them too unless remindParents is false): switched on per block in the health data
     drink.remind { on, every (minutes), from, to }   meds.remind { on }   hands.remind { on, times: ['10:00', …] }
     since 1.153.1: sun.remind { on, time } (only on days with UV ≥ GH_UV_MIN at home)   sleep.remind { on, morning, morningTime }
     (30 minutes before sleep.bed; in the morning "How did you sleep?")   fruit.remind { on, times }   tick.remind { on, time } (April–October)
     checkup.remind { on } (10:00 on the day a check-up is due, then once a week while it is still open)
   They go to the profile of the person themself (for a child also to the parents). Tapping a message opens /?health=<drink|meds|hands|…>
   &person=<member ID> (ghOpenFromLink): the health page of that person, for "drink" also the drink popup. Links of version 1.x
   (/?gesundheit=<trinken|medikamente|haende|…>) still work (GH_LINK_KINDS). */

var GH_KEEP_DAYS = 120;
var GH_STALE_MS = 60 * 1000;
var GH_DAY_FROM = '07:00';   // drinking day without own times: 7:00 …
var GH_DAY_TO = '21:00';     // … to 21:00
var GH_DRINKS = [
  { id: 'wasser', key: 'gh.drink.water', color: '#7EC8E3', cup: false },
  { id: 'saft', key: 'gh.drink.juice', color: '#F5A623', cup: false },
  { id: 'kaffee', key: 'gh.drink.coffee', color: '#7B4A2D', cup: true },
  { id: 'tee', key: 'gh.drink.tea', color: '#C9973F', cup: true },
  { id: 'milch', key: 'gh.drink.milk', color: '#F3EFE6', cup: false },
  { id: 'limo', key: 'gh.drink.soda', color: '#E5D74B', cup: false },
];
// Drink amounts are stored in ml; in customary regions shown in fl oz (US or imperial, see PINN_REGION.mlTo)
function ghMlN(ml) { return ghNum(PINN_REGION.mlTo(ml)); }
function ghTkV(key, params) { const t = tk(key, params); return PINN_REGION.customary() ? t.replace(/\bml\b/g, PINN_REGION.mlUnit()) : t; }
var GH_AMOUNTS = [100, 150, 200, 250, 330, 500];
var GH_EVERY = [30, 45, 60, 90, 120, 150, 180, 240]; // drink reminder: minutes between two messages
var GH_GOALS = [1000, 1250, 1500, 1750, 2000, 2250, 2500, 2750, 3000, 3500];
var GH_BLOCKS = [
  { id: 'drink', ic: 'drop', key: 'gh.block.drink' },
  { id: 'meds', ic: 'pill', key: 'gh.block.meds' },
  { id: 'hands', ic: 'soap', key: 'gh.block.hands' },
  { id: 'values', ic: 'scale', key: 'gh.block.values' },
  { id: 'vaccines', ic: 'syringe', key: 'gh.block.vaccines' },
  { id: 'appointments', ic: 'stetho', key: 'gh.block.appointments' },
  { id: 'sun', ic: 'sunscreen', key: 'gh.block.sun' },
  { id: 'sleep', ic: 'moon', key: 'gh.block.sleep' },
  { id: 'fruit', ic: 'apple', key: 'gh.block.fruit' },
  { id: 'tick', ic: 'tick', key: 'gh.block.tick' },
  { id: 'checkup', ic: 'clipboard', key: 'gh.block.checkup' },
];
var GH_UV_MIN = 3;                 // from this UV index on sun protection is advised (WHO)
var GH_TICK_MONTHS = [4, 5, 6, 7, 8, 9, 10];
var GH_SLEEP_FACES = [{ v: 1, ic: 'sad', icon: '🙁', key: 'gh.sleep.bad' }, { v: 2, ic: 'meh', icon: '😐', key: 'gh.sleep.ok' }, { v: 3, ic: 'smile', icon: '🙂', key: 'gh.sleep.good' }];
// Check-ups to pick from (interval in months; the name is translated, own entries keep their name)
var GH_CHECKUPS = [
  { id: 'dentist', key: 'gh.checkup.dentist', every: 6 },
  { id: 'general', key: 'gh.checkup.general', every: 36 },
  { id: 'eyes', key: 'gh.checkup.eyes', every: 24 },
  { id: 'skin', key: 'gh.checkup.skin', every: 24 },
  { id: 'gyn', key: 'gh.checkup.gyn', every: 12 },
];
// German children's examinations: window in days after birth (approximate, as on the yellow booklet)
var GH_U_EXAMS = [
  { id: 'U2', from: 3, to: 10 }, { id: 'U3', from: 21, to: 35 }, { id: 'U4', from: 60, to: 120 },
  { id: 'U5', from: 150, to: 210 }, { id: 'U6', from: 270, to: 365 }, { id: 'U7', from: 600, to: 730 },
  { id: 'U7a', from: 990, to: 1095 }, { id: 'U8', from: 1350, to: 1460 }, { id: 'U9', from: 1770, to: 1945 },
  { id: 'J1', from: 4383, to: 5113 },
];
var ghState = { loaded: false, loading: false, at: 0, people: {}, shared: {}, me: '', error: '' };   // shared: what other adults released for this profile (read only)
var ghReturn = null;   // { label, run }: page of another add-on that opened the health page ("health.openMeds", 1.1.0) – the back button leads there
var ghModal = null;        // { type, memberId, id }
var ghSaveChain = {};      // memberId -> promise (saves one after the other)
var ghClipSeq = 0;

/* ---------- Helpers ---------- */
function ghToday() { return isoDate(new Date()); }
function ghNum(n) { try { return Number(n).toLocaleString(sysLocale()); } catch (e) { return String(n); } }
function ghId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function ghAttr(v) { return escapeHtml(String(v == null ? '' : v)); }
function ghCanSee(memberId) { return !!ghState.people[memberId]; }
function ghCanEdit(memberId) { return ghCanSee(memberId) && !isCurrentUserGuest(); }
function ghFmtDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return '';
  try { return new Date(iso + 'T12:00:00').toLocaleDateString(sysLocale(), { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return iso; }
}
function ghDrinkById(id) { return GH_DRINKS.find(d => d.id === id) || GH_DRINKS[0]; }

// Data of a member with all defaults (never changes the stored object)
function ghNorm(raw, child) {
  const d = (raw && typeof raw === 'object') ? JSON.parse(JSON.stringify(raw)) : {};
  d.blocks = Object.assign({ drink: true, meds: true, hands: false, values: false, vaccines: false, appointments: false }, d.blocks || {});
  d.drink = Object.assign({ goal: child ? 1250 : 2000, log: {} }, d.drink || {});
  if (!d.drink.log || typeof d.drink.log !== 'object') d.drink.log = {};
  d.drink.remind = Object.assign({ on: false, every: 120, from: '08:00', to: '20:00' }, d.drink.remind || {});
  // the day the goal is spread over (since 2.1.0); before that the times of the reminder were the only ones
  if (!d.drink.from) d.drink.from = d.drink.remind.on ? d.drink.remind.from : GH_DAY_FROM;
  if (!d.drink.to) d.drink.to = d.drink.remind.on ? d.drink.remind.to : GH_DAY_TO;
  d.meds = Object.assign({ list: [], taken: {} }, d.meds || {});
  if (!Array.isArray(d.meds.list)) d.meds.list = [];
  if (!d.meds.taken || typeof d.meds.taken !== 'object') d.meds.taken = {};
  d.meds.remind = Object.assign({ on: false }, d.meds.remind || {});
  d.hands = Object.assign({ log: {} }, d.hands || {});
  if (!d.hands.log || typeof d.hands.log !== 'object') d.hands.log = {};
  d.hands.remind = Object.assign({ on: false, times: ['10:00', '14:00', '18:00'] }, d.hands.remind || {});
  if (!Array.isArray(d.hands.remind.times)) d.hands.remind.times = [];
  ['values', 'vaccines', 'appointments'].forEach(k => { if (!Array.isArray(d[k])) d[k] = []; });
  // since 1.153.1
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  d.sun = Object.assign({ log: {} }, obj(d.sun)); d.sun.log = obj(d.sun.log);
  d.sun.remind = Object.assign({ on: false, time: '09:00' }, obj(d.sun.remind));
  d.sleep = Object.assign({ bed: child ? '19:30' : '22:30', log: {} }, obj(d.sleep)); d.sleep.log = obj(d.sleep.log);
  d.sleep.remind = Object.assign({ on: false, morning: false, morningTime: '07:30' }, obj(d.sleep.remind));
  d.fruit = Object.assign({ goal: 5, log: {} }, obj(d.fruit)); d.fruit.log = obj(d.fruit.log);
  d.fruit.remind = Object.assign({ on: false, times: ['12:00', '17:00'] }, obj(d.fruit.remind));
  if (!Array.isArray(d.fruit.remind.times)) d.fruit.remind.times = [];
  d.tick = Object.assign({ log: {} }, obj(d.tick)); d.tick.log = obj(d.tick.log);
  d.tick.remind = Object.assign({ on: false, time: '19:00' }, obj(d.tick.remind));
  d.checkup = Object.assign({ list: [], uDone: [] }, obj(d.checkup));
  if (!Array.isArray(d.checkup.list)) d.checkup.list = [];
  if (!Array.isArray(d.checkup.uDone)) d.checkup.uDone = [];
  if (typeof d.checkup.u !== 'boolean') d.checkup.u = !!child && ghUsesUExams();
  d.checkup.remind = Object.assign({ on: false }, obj(d.checkup.remind));
  d.share = Object.assign({}, obj(d.share));   // blocks other adults may see (since 2.1.0)
  return d;
}
// The U/J examinations are German (also offered in Austria/Switzerland, where similar booklets exist)
function ghUsesUExams() {
  try { return ['DE', 'AT', 'CH'].includes((window.PINN_REGION && PINN_REGION.countryCode) || 'DE'); } catch (e) { return true; }
}
function ghData(memberId) {
  const p = ghState.people[memberId] || ghState.shared[memberId];
  return ghNorm(p ? p.data : null, p ? p.child : false);
}
function ghPrune(d) {
  const limit = new Date(); limit.setDate(limit.getDate() - GH_KEEP_DAYS);
  const min = isoDate(limit);
  [d.drink.log, d.meds.taken, d.hands.log, d.sun.log, d.sleep.log, d.fruit.log, d.tick.log].forEach(log => Object.keys(log).forEach(k => { if (k < min) delete log[k]; }));
  return d;
}
function ghDrinkTotal(d, day) { return (d.drink.log[day || ghToday()] || []).reduce((s, x) => s + (Number(x.ml) || 0), 0); }
function ghMedSlots(d) {
  const out = [];
  d.meds.list.forEach(med => {
    if (med.prn === true) return; // as-needed medicines have no plan
    const times = (Array.isArray(med.times) && med.times.length) ? med.times.slice().sort() : [''];
    times.forEach(t => out.push({ med, time: t, key: med.id + '@' + t }));
  });
  return out.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}

/* ---------- Server ---------- */
async function ghLoad() {
  if (ghState.loading) return;
  if (!pb.authStore.token || !currentUser()) return; // not signed in (yet): nothing to ask the server
  ghState.loading = true;
  try {
    const res = await apiFetch('/api/pinn/health', { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(ghServerError(body));
    const people = {};
    (Array.isArray(body.people) ? body.people : []).forEach(p => { if (p && p.member) people[p.member] = { data: p.data || {}, updated: p.updated || '', child: !!p.child }; });
    const shared = {};
    (Array.isArray(body.shared) ? body.shared : []).forEach(p => { if (p && p.member) shared[p.member] = { data: p.data || {}, child: false }; });
    ghState.people = people;
    ghState.shared = shared;
    ghState.me = body.me || '';
    if (window.pinnStreak) window.pinnStreak.check();
    ghState.error = body.error ? tk('common.actionFailed') : '';
    ghState.loaded = true;
  } catch (e) {
    ghState.error = e.message || tk('common.noConnectionVpn');
  } finally {
    ghState.loading = false;
    ghState.at = Date.now();
  }
  try { ghSyncPantry(); } catch (e) { /* pantry link is optional */ }
  try { ghRunRxTasks(); } catch (e) { /* tasks are optional */ }
  if (ghOnPage()) renderFamily();
  ghSheetRedraw();
  try { if (currentView === 'overview') renderShortcutsTile(); } catch (e) { /* shortcuts not loaded */ }
  ghKzRedraw();
}
// Text of a refused request: the server answers in English with a code – the app shows its own text
function ghServerError(body) {
  return body && (body.code || body.error) ? tk('common.actionFailed') : tk('common.noConnectionVpn');
}
function ghEnsureLoaded() {
  if (ghState.loading) return;
  // the last attempt failed a moment ago: wait a little (the redraw after a failed load used to ask again at once – endless loop)
  if (!ghState.loaded && ghState.error && Date.now() - ghState.at < 30000) return;
  if (!ghState.loaded || Date.now() - ghState.at > GH_STALE_MS) ghLoad();
}
// Apply a change: locally at once, then to the server. On a conflict the change is applied again to the
// server state (so entries from another device are kept) and sent once more.
function ghChange(memberId, mutate) {
  if (!ghCanEdit(memberId)) return;
  const p = ghState.people[memberId];
  const local = ghPrune(ghNorm(p.data, p.child));
  mutate(local);
  p.data = local;
  ghRefresh();
  if (memberId === ghState.me && window.pinnStreak) window.pinnStreak.check(); // streaks & medals of pinn. 1.186.0+
  let changed = false;
  const was = ghState.error;
  const send = async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await apiFetch('/api/pinn/health', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ member: memberId, data: p.data, expected: p.updated }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409 && body.conflict) {
        const merged = ghPrune(ghNorm(body.data, p.child));
        mutate(merged);
        p.data = merged;
        p.updated = body.updated || '';
        changed = true;
        continue;
      }
      if (!res.ok) throw new Error(ghServerError(body));
      p.updated = body.updated || p.updated;
      ghState.error = '';
      return;
    }
    throw new Error(tk('common.actionFailed'));
  };
  ghSaveChain[memberId] = (ghSaveChain[memberId] || Promise.resolve())
    .then(send)
    .catch(e => { ghState.error = e.message || tk('common.noConnectionVpn'); })
    // drawn again only when there is something new – the water in the tank may still be rising
    .then(() => { if (changed || ghState.error || was) ghRefresh(); });
}
// Is something of this add-on on the screen? (health page, a person, "All" – not the emergency pass)
function ghOnPage() { return currentView === 'family' && (famDetailId ? famDetailMode !== 'pass' : famTab === 'health' || famTab === 'overview'); }
function ghRefresh() {
  try { if (currentView === 'overview') renderShortcutsTile(); } catch (e) { /* shortcuts not loaded */ }
  ghKzRedraw();
  if (ghOnPage()) renderFamily();
  ghSheetRedraw();
  // keep the linked pantry entries up to date after every change of a supply
  setTimeout(() => { try { ghSyncPantry(); } catch (e) { /* pantry link is optional */ } }, 0);
}

/* ---------- Pictures of glasses and cups ---------- */
function ghVesselSvg(drink, fill) {
  const id = 'hpclip' + (++ghClipSeq);
  const f = Math.max(0, Math.min(1, fill));
  const shape = drink.cup
    ? 'M9 16 H37 V48 Q37 58 27 58 H19 Q9 58 9 48 Z'
    : 'M9 6 H39 L35 58 H13 Z';
  const top = drink.cup ? 16 : 6;
  const y = 58 - (58 - top) * f;
  const handle = drink.cup ? '<path d="M37 24 Q47 24 47 34 Q47 44 37 44" fill="none" stroke="currentColor" stroke-width="2.5"/>' : '';
  return `<svg class="hp-vessel" viewBox="0 0 50 62" aria-hidden="true"><defs><clipPath id="${id}"><path d="${shape}"/></clipPath></defs>`
    + `<rect x="0" y="${y.toFixed(1)}" width="50" height="62" fill="${drink.color}" clip-path="url(#${id})"/>`
    + `<path d="${shape}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>${handle}</svg>`;
}

/* ---------- Health page of one person ---------- */
function ghOpenPerson(memberId) {
  if (!memberById(memberId)) return;
  famShowTab('health', memberId);
  const sc = document.getElementById('famScroll');
  if (sc) sc.scrollTop = 0;
}
// Medication of one person, opened from another add-on (service "health.openMeds", since 1.1.0; e.g. the tab "Medicine" of the
// add-on "Baby"): the health page of the person with the block "Medication" (switched on if it is off and may be changed), scrolled
// to it; back = { label, run }: the back button of the page shows the label and runs run().
async function ghOpenMeds(memberId, back) {
  if (!memberById(memberId) || isCurrentUserGuest()) return false;
  ghOpenPerson(memberId);
  ghReturn = back && typeof back.run === 'function' ? { label: String(back.label || ''), run: back.run } : null;   // after opening: changing the area forgets it (health.reset)
  renderFamily();
  for (let i = 0; i < 40 && (ghState.loading || !ghState.loaded); i++) {
    if (!ghState.loading && !ghState.loaded) ghEnsureLoaded();
    await new Promise(r => setTimeout(r, 150));
  }
  if (famPersonId !== memberId) return true;
  const d = ghData(memberId);
  if (d && d.blocks && !d.blocks.meds && ghCanEdit(memberId)) ghChange(memberId, (x) => { x.blocks.meds = true; });
  else renderFamily();
  const box = document.querySelector('.gh-card[data-kind="meds"]');
  if (box && box.scrollIntoView) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  return true;
}
function ghBlockHtml(id, m, d, edit) {
  if (id === 'drink') return ghDrinkHtml(m, d, edit);
  if (id === 'meds') return ghMedsHtml(m, d, edit);
  if (id === 'hands') return ghHandsHtml(m, d, edit);
  if (id === 'values') return ghValuesHtml(m, d, edit);
  if (id === 'vaccines') return ghVaccinesHtml(m, d, edit);
  if (id === 'appointments') return ghAppointmentsHtml(m, d, edit);
  if (id === 'sun') return ghSunHtml(m, d, edit);
  if (id === 'sleep') return ghSleepHtml(m, d, edit);
  if (id === 'fruit') return ghFruitHtml(m, d, edit);
  if (id === 'tick') return ghTickHtml(m, d, edit);
  if (id === 'checkup') return ghCheckupHtml(m, d, edit);
  return '';
}

/* ---------- Reminder settings (push, since 1.149.1; rows of the sheet since 2.1.0) ---------- */
function ghRemindBox(m, kind, on, onRow, rows) {
  let opts = on ? rows : '';
  // For a child the parents can get the same reminder (switch per child, default on; server: pinn-health.js)
  const person = ghState.people[m.id];
  if (on && person && person.child) {
    opts += ghRow(tk('gh.remind.parents'), ghSwitch(`data-ghchange="rem-parents" data-ghkey="parents" data-member="${famAttr(m.id)}" data-kind="${kind}"`, !person.data || person.data.remindParents !== false, tk('gh.remind.parents')));
  }
  return `<div class="fmp-card is-list">${onRow}${opts}</div>${on ? `<p class="fmp-hint">${escapeHtml(tk('gh.remind.hint'))}</p>` : ''}`;
}
function ghRemindHtml(kind, m, r, edit) {
  if (!edit) return '';
  const mem = `data-member="${famAttr(m.id)}" data-kind="${kind}"`;
  const label = tk(kind === 'drink' ? 'gh.remind.drinkOn' : (kind === 'meds' ? 'gh.remind.medsOn' : 'gh.remind.handsOn'));
  let rows = '';
  if (kind === 'drink') {
    const every = GH_EVERY.includes(Number(r.every)) ? Number(r.every) : 120;
    rows = ghRow(tk('gh.remind.every'), `<select class="fmp-sel" data-ghchange="rem-every" ${mem} aria-label="${ghAttr(tk('gh.remind.every'))}">${GH_EVERY.map(n => `<option value="${n}"${n === every ? ' selected' : ''}>${tk('gh.remind.everyOpt', { min: n })}</option>`).join('')}</select>`);
  } else if (kind === 'hands') {
    rows = `<div class="gh-times">${(r.times || []).concat(['', '', '']).slice(0, 3).map(t => ghTimeField(`data-ghchange="rem-time" data-times="hands" ${mem}`, t, tk('gh.remind.times'))).join('')}</div>`;
  }
  return ghRemindBox(m, kind, r.on, ghRow(label, ghSwitch(`data-ghchange="rem-on" data-ghkey="on" ${mem}`, r.on, label)), rows);
}

/* ---------- Block: drink (the tank itself: js/healthpage.js) ---------- */
function ghDrinkHint(d) {
  const p = ghPlan(d), rest = p.goal - p.total;
  if (rest <= 0) return tk('gh.drink.done');
  if (p.over) return ghTkV('gh.drink.restLate', { ml: ghMlN(rest) });
  const now = new Date(), min = Math.max(now.getHours() * 60 + now.getMinutes(), ghClockMin(d.drink.from));
  const hours = Math.max(1, (ghClockMin(d.drink.to) - min) / 60);
  return ghTkV('gh.drink.rest', { ml: ghMlN(rest), glasses: ghNum(Math.ceil(rest / 250)), perHour: ghMlN(Math.ceil(rest / hours / 10) * 10), until: d.drink.to }) + ' ' + ghPlanText(p) + '.';
}
function ghLogDrink(memberId, kind, ml) {
  if (!ml || !kind) return;
  const now = new Date();
  const entry = { id: ghId(), t: pad2(now.getHours()) + ':' + pad2(now.getMinutes()), kind, ml };
  const day = ghToday();
  ghPop = { memberId, ml, at: Date.now() };
  // the tank shows it itself
  if (!document.querySelector('#famPane .gh-tank')) finShowToast(ghTkV('gh.drink.logged', { ml: ghMlN(ml), drink: tk(ghDrinkById(kind).key) }));
  ghChange(memberId, (d) => {
    const list = d.drink.log[day] || [];
    if (!list.some(x => x.id === entry.id)) list.push(entry);
    d.drink.log[day] = list;
  });
}

/* ---------- Quick window "How did you sleep?" (since 1.160.2) ----------
   Opened by the morning push message: a small window at the bottom with the three faces, like the other quick
   windows. One tap saves the answer for today and closes the window. */
function ghOpenSleepPopup(memberId) {
  if (!ghCanEdit(memberId)) return;
  let ov = document.getElementById('hpSleepOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'hpSleepOverlay';
    ov.className = 'hp-overlay';
    ov.addEventListener('click', (e) => {
      if (e.target === ov) { ghCloseSleepPopup(); return; }
      const b = e.target.closest('[data-hpsleep],[data-hpclose]');
      if (!b) return;
      if (b.dataset.hpclose !== undefined) { ghCloseSleepPopup(); return; }
      const v = Number(b.dataset.hpsleep) || 0;
      const mid = ov.dataset.member;
      ghCloseSleepPopup();
      if (!v || !mid) return;
      const day = ghToday();
      ghChange(mid, (d) => { d.sleep.log[day] = v; });
      try { finShowToast(tk('common.saved')); } catch (err) { /* no toast */ }
    });
    document.body.appendChild(ov);
  }
  ov.dataset.member = memberId;
  const d = ghData(memberId);
  const cur = d && d.sleep ? Number(d.sleep.log[ghToday()]) || 0 : 0;
  const faces = GH_SLEEP_FACES.map(f => `<button type="button" class="hp-face${cur === f.v ? ' on' : ''}" data-hpsleep="${f.v}"><span class="hp-face-ic">${f.icon}</span><span>${tk(f.key)}</span></button>`).join('');
  ov.innerHTML = `<div class="hp-sheet" role="dialog" aria-modal="true">
    <div class="flex items-center justify-between gap-2 mb-3">
      <div class="font-head text-lg">😴 ${escapeHtml(tk('gh.sleep.question'))}</div>
      <button type="button" class="hp-x big" data-hpclose aria-label="${ghAttr(tk('common.close'))}">×</button>
    </div>
    <div class="hp-faces">${faces}</div>
  </div>`;
  ov.classList.remove('hidden');
}
function ghCloseSleepPopup() {
  const ov = document.getElementById('hpSleepOverlay');
  if (ov) ov.classList.add('hidden');
}

/* ---------- Medicine supply (since 1.161.0) ----------
   A medicine can have a supply: med.stock = { on, qty, at, unit, per, pack, rx, lead, min, exp, pantry, pantryId, synced, soonOn, emptyOn }
   - qty/at:  amount that was there at the time "at" (ms). From then on the planned doses (times of the plan, "per" each)
              are subtracted automatically - nothing has to be ticked off for that
   - per:     amount per intake; pack: amount per pack (0 = unknown); rx: needs a prescription
   - lead:    warn this many days before it runs out (default 14 days with, 7 days without prescription)
   - min:     only for "as needed" medicines (med.prn): warn at or below this amount; reduced with "taken"
   - exp:     best-before date of the pack in use
   - pantry/pantryId/synced: link with the page Vorrat (ghSyncPantry)
   - soonOn/emptyOn: dates (YYYY-MM-DD) from which the server sends the push messages (pb_hooks/pinn-health.js);
              set again on every change (ghStockStamp) */
const GH_STOCK_UNITS = ['Tablette', 'Kapsel', 'Stück', 'ml', 'Beutel'];
const GH_STOCK_EXP_DAYS = 30;
function ghStockOn(med) { return !!(med && med.stock && med.stock.on === true); }
function ghRound(n) { return Math.round(n * 100) / 100; }
function ghDayShift(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); }
function ghDaysBetween(aIso, bIso) { return Math.round((new Date(bIso + 'T12:00:00') - new Date(aIso + 'T12:00:00')) / 86400000); }
function ghIsoOk(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')); }
// Times of the plan as [hour, minute]; without a time the intake counts at 08:00
function ghMedClock(med) {
  const t = (Array.isArray(med.times) ? med.times : []).filter(v => /^\d{2}:\d{2}$/.test(v));
  return (t.length ? Array.from(new Set(t)).sort() : ['08:00']).map(v => [Number(v.slice(0, 2)), Number(v.slice(3))]);
}
// Date of the k-th upcoming intake (k >= 1); k <= 0 means today
function ghDoseDate(med, k, nowMs) {
  const now = nowMs || Date.now();
  if (k <= 0) return isoDate(new Date(now));
  const clock = ghMedClock(med);
  const base = new Date(now);
  let n = 0;
  for (let i = 0; i < 1500; i++) {
    const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    for (let j = 0; j < clock.length; j++) {
      const inst = new Date(day.getFullYear(), day.getMonth(), day.getDate(), clock[j][0], clock[j][1]).getTime();
      if (inst > now && ++n >= k) return isoDate(day);
    }
  }
  return '';
}
// What is left, for how long it lasts and how urgent it is. null if the medicine has no supply.
function ghStockInfo(med, nowMs) {
  if (!ghStockOn(med)) return null;
  const s = med.stock;
  const now = nowMs || Date.now();
  const per = Math.max(0, Number(s.per) || 0);
  const qty = Math.max(0, Number(s.qty) || 0);
  const prn = med.prn === true;
  const clock = ghMedClock(med);
  let used = 0;
  if (!prn && per > 0) {
    const at = Number(s.at) || now;
    const a = new Date(at);
    for (let i = 0; i < 1500; i++) {
      const day = new Date(a.getFullYear(), a.getMonth(), a.getDate() + i);
      if (day.getTime() > now) break;
      for (let j = 0; j < clock.length; j++) {
        const inst = new Date(day.getFullYear(), day.getMonth(), day.getDate(), clock[j][0], clock[j][1]).getTime();
        if (inst > at && inst <= now) used++;
      }
    }
  }
  const left = ghRound(Math.max(0, qty - used * per));
  const perDay = prn ? 0 : per * clock.length;
  const lead = Number(s.lead) > 0 ? Number(s.lead) : (s.rx ? 14 : 7);
  const today = isoDate(new Date(now));
  const days = perDay > 0 ? Math.floor(left / perDay + 1e-9) : null;
  let state = 'ok';
  if (left <= 0) state = 'empty';
  else if (prn) state = (Number(s.min) > 0 && left <= Number(s.min)) ? 'soon' : 'ok';
  else if (days !== null && days <= lead) state = 'soon';
  const expDays = ghIsoOk(s.exp) ? ghDaysBetween(today, s.exp) : null;
  const expState = expDays === null ? '' : (expDays < 0 ? 'expired' : (expDays <= GH_STOCK_EXP_DAYS ? 'soon' : ''));
  return { left, per, perDay, days, until: days !== null ? ghDayShift(today, days) : '', lead, state, expDays, expState, prn };
}
// Writes the dates for the server push into the medicine (call after every change of the supply)
function ghStockStamp(med) {
  if (!ghStockOn(med)) return med;
  const s = med.stock;
  const info = ghStockInfo(med);
  s.soonOn = ''; s.emptyOn = '';
  if (info && !info.prn && info.perDay > 0 && info.left > 0) {
    const doses = Math.floor(info.left / info.per + 1e-9);
    const k0 = Math.ceil((info.left - info.perDay * info.lead) / info.per - 1e-9);
    s.soonOn = ghDoseDate(med, k0);
    s.emptyOn = ghDoseDate(med, doses + 1);
  } else if (info && info.left <= 0 && !info.prn) {
    s.emptyOn = isoDate(new Date());
  }
  if (info && info.prn) {
    if (info.left <= 0) s.emptyOn = isoDate(new Date());
    else if (info.state === 'soon') s.soonOn = isoDate(new Date());
  }
  return med;
}
// Text under a medicine: amount and how long it lasts
function ghStockLine(med, info) {
  const s = med.stock;
  const parts = [info.left > 0 ? tk('gh.stock.left', { amount: fmtQtyUnit(info.left, s.unit) }) : tk('gh.stock.empty')];
  if (info.days !== null && info.left > 0) parts.push(tk('gh.stock.lasts', { n: info.days, date: ghFmtDate(info.until) }));
  return parts.join(' · ');
}
function ghStockHint(med, info) {
  const out = [];
  if (info.state === 'soon' || info.state === 'empty') out.push(tk(med.stock.rx ? 'gh.stock.hintRx' : 'gh.stock.hintBuy'));
  if (info.expState === 'expired') out.push(tk('gh.stock.expired', { date: ghFmtDate(med.stock.exp) }));
  else if (info.expState === 'soon') out.push(tk('gh.stock.expSoon', { date: ghFmtDate(med.stock.exp) }));
  return out;
}

/* ---------- Block: medication & vitamins ---------- */
function ghMedIcon(med) { return med.kind === 'vit' ? '🍊' : (med.kind === 'other' ? '🌿' : '💊'); }
function ghUnitLabel(u) { return u ? i18nT(u) : ''; }
function ghMedsHtml(m, d, edit) {
  const today = ghToday();
  const taken = d.meds.taken[today] || [];
  const slots = ghMedSlots(d);
  const mem = `data-member="${famAttr(m.id)}"`;
  const rows = slots.map(s => {
    const on = taken.includes(s.key);
    return ghTickBtn(`data-ghact="med-taken" ${mem} data-key="${famAttr(s.key)}"`, on, s.med.kind === 'other' ? 'leaf' : 'pill', s.med.name, [s.med.dose, s.time || tk('gh.meds.anyTime')].filter(Boolean).join(' · '), edit);
  }).join('');
  // As-needed medicines (house pharmacy): no fixed plan, only listed with their supply
  const prn = d.meds.list.filter(x => x.prn === true);
  const prnRows = prn.map(med => {
    const info = ghStockInfo(med);
    return `<div class="hp-row">
      <span class="min-w-0 flex-1 text-sm">${ghMedIcon(med)} ${escapeHtml(med.name)}${med.dose ? `<span class="text-ink/50"> · ${escapeHtml(med.dose)}</span>` : ''}
        ${info ? `<span class="block text-[11px] ${info.state === 'ok' ? 'text-ink/50' : 'text-mustard font-medium'}">${escapeHtml(ghStockLine(med, info))}</span>` : ''}</span>
      ${edit && info ? `<button type="button" class="fz-mini-btn" data-ghact="med-take" ${mem} data-id="${famAttr(med.id)}">${tk('gh.stock.take')}</button>` : ''}
    </div>`;
  }).join('');
  // Supply of the medicines with a plan: remaining amount, how long it lasts, hints
  const stockRows = d.meds.list.filter(x => !x.prn && ghStockOn(x)).map(med => {
    const info = ghStockInfo(med);
    const hints = ghStockHint(med, info);
    return `<div class="hp-row" style="align-items:flex-start">
      <span class="min-w-0 flex-1 text-sm">${ghMedIcon(med)} ${escapeHtml(med.name)}
        <span class="block text-[11px] ${info.state === 'ok' ? 'text-ink/50' : 'text-mustard font-medium'}">${escapeHtml(ghStockLine(med, info))}</span>
        ${hints.map(h => `<span class="block text-[11px] text-mustard">⚠️ ${escapeHtml(h)}</span>`).join('')}</span>
      ${edit && Number(med.stock.pack) > 0 ? `<button type="button" class="fz-mini-btn" data-ghact="med-restock" ${mem} data-id="${famAttr(med.id)}">${tk('gh.stock.restock', { n: ghNum(Number(med.stock.pack)) })}</button>` : ''}
    </div>`;
  }).join('');
  let body = rows ? `<div class="gh-tickgrid">${rows}</div>` : (prnRows || stockRows ? '' : `<p class="fmp-s">${tk('gh.meds.empty')}</p>`);
  if (prnRows) body += `<div class="text-[11px] uppercase tracking-wide text-ink/40 mt-3">${tk('gh.meds.prnList')}</div><div class="hp-list">${prnRows}</div>`;
  if (stockRows) body += `<div class="text-[11px] uppercase tracking-wide text-ink/40 mt-3">${tk('gh.stock.title')}</div><div class="hp-list">${stockRows}</div>`;
  const done = slots.filter(s => taken.includes(s.key)).length;
  return ghCard('meds', slots.length ? tk('gh.meds.doneOf', { n: done, all: slots.length }) : '', body, m, edit, 'med-new');
}
function ghMedForm(memberId, medId) {
  const d = ghData(memberId);
  const med = d.meds.list.find(x => x.id === medId) || { name: '', kind: 'med', dose: '', times: ['08:00'] };
  const times = (med.times || []).concat(['', '', '']).slice(0, 4);
  const on = ghStockOn(med);
  const info = on ? ghStockInfo(med) : null;
  const s = on ? med.stock : { qty: 0, unit: 'Tablette', per: 1, pack: 0, rx: false, lead: 0, min: 0, exp: '', pantry: false, warn: true };
  ghModal = { type: 'med', memberId, id: medId || '' };
  const unitOpts = GH_STOCK_UNITS.concat(s.unit && !GH_STOCK_UNITS.includes(s.unit) ? [s.unit] : []);
  famOpenModal(`
    <h3 class="font-head text-lg mb-3">${tk(medId ? 'gh.meds.edit' : 'gh.meds.new')}</h3>
    <div class="mb-3 flex flex-wrap gap-2">
      ${skAiOn() ? `<button type="button" id="hpMedScan" class="fz-mini-btn">📷 ${tk('gh.stock.scan')}</button><input id="hpMedFile" type="file" accept="image/*" capture="environment" class="hidden" />` : ''}
      <button type="button" id="hpMedCode" class="fz-mini-btn">▦ ${tk('gh.stock.barcode')}</button><input id="hpMedCodeFile" type="file" accept="image/*" capture="environment" class="hidden" />
      <input id="hpStockPzn" type="hidden" value="${ghAttr(on && s.pzn ? s.pzn : '')}" />
      <p id="hpMedScanInfo" class="hidden text-xs w-full"></p>
    </div>
    <label class="hp-lbl">${tk('gh.meds.name')}<input id="hpMedName" type="text" maxlength="80" value="${ghAttr(med.name)}" class="hp-in" /></label>
    <label class="hp-lbl">${tk('gh.meds.kind')}<select id="hpMedKind" class="hp-in">
      ${[['med', 'gh.meds.kindMed'], ['vit', 'gh.meds.kindVit'], ['other', 'gh.meds.kindOther']].map(k => `<option value="${k[0]}"${med.kind === k[0] ? ' selected' : ''}>${tk(k[1])}</option>`).join('')}
    </select></label>
    <label class="hp-lbl">${tk('gh.meds.dose')}<input id="hpMedDose" type="text" maxlength="60" value="${ghAttr(med.dose)}" class="hp-in" /></label>
    <label class="fz-check mb-2"><input id="hpMedPrn" type="checkbox"${med.prn ? ' checked' : ''} /><span>${tk('gh.meds.prn')}</span></label>
    <div class="hp-lbl" id="hpMedTimesWrap"${med.prn ? ' style="display:none"' : ''}>${tk('gh.meds.times')}<div class="grid grid-cols-4 gap-2">${times.map((t, i) => `<input type="time" class="hp-in hp-med-time" data-i="${i}" value="${ghAttr(t)}" />`).join('')}</div></div>
    <details class="hp-stock mt-2"${on ? ' open' : ''}>
      <summary class="text-sm font-medium cursor-pointer">📦 ${tk('gh.stock.title')}</summary>
      <label class="fz-check mt-2"><input id="hpStockOn" type="checkbox"${on ? ' checked' : ''} /><span>${tk('gh.stock.track')}</span></label>
      <div class="grid grid-cols-2 gap-2 mt-2">
        <label class="hp-lbl" style="margin-bottom:0">${tk('gh.stock.qty')}<input id="hpStockQty" type="text" inputmode="decimal" value="${ghAttr(on && info ? String(info.left) : '')}" class="hp-in" /></label>
        <label class="hp-lbl" style="margin-bottom:0">${tk('gh.stock.unit')}<select id="hpStockUnit" class="hp-in">${unitOpts.map(u => `<option value="${ghAttr(u)}"${u === s.unit ? ' selected' : ''}>${escapeHtml(ghUnitLabel(u))}</option>`).join('')}</select></label>
        <label class="hp-lbl" style="margin-bottom:0">${tk('gh.stock.per')}<input id="hpStockPer" type="text" inputmode="decimal" value="${ghAttr(String(Number(s.per) || 1))}" class="hp-in" /></label>
        <label class="hp-lbl" style="margin-bottom:0">${tk('gh.stock.pack')}<input id="hpStockPack" type="text" inputmode="decimal" value="${ghAttr(Number(s.pack) > 0 ? String(Number(s.pack)) : '')}" class="hp-in" /></label>
      </div>
      <label class="fz-check mt-2"><input id="hpStockRx" type="checkbox"${s.rx ? ' checked' : ''} /><span>${tk('gh.stock.rx')}</span></label>
      <div class="grid grid-cols-2 gap-2 mt-2">
        <label class="hp-lbl" style="margin-bottom:0">${tk('gh.stock.lead')}<select id="hpStockLead" class="hp-in">
          <option value="0"${!Number(s.lead) ? ' selected' : ''}>${tk('gh.stock.leadAuto')}</option>
          ${[3, 7, 14, 21, 28].map(n => `<option value="${n}"${Number(s.lead) === n ? ' selected' : ''}>${tk('gh.stock.leadOpt', { n })}</option>`).join('')}
        </select></label>
        <label class="hp-lbl" style="margin-bottom:0">${tk('gh.stock.min')}<input id="hpStockMin" type="text" inputmode="decimal" value="${ghAttr(Number(s.min) > 0 ? String(Number(s.min)) : '')}" class="hp-in" /></label>
      </div>
      <label class="hp-lbl mt-2">${tk('gh.stock.exp')}<input id="hpStockExp" type="date" value="${ghAttr(ghIsoOk(s.exp) ? s.exp : '')}" class="hp-in" /></label>
      <label class="fz-check"><input id="hpStockWarn" type="checkbox"${s.warn === false ? '' : ' checked'} /><span>🔔 ${tk('gh.stock.warn')}</span></label>
      <label class="fz-check mt-1"><input id="hpStockPantry" type="checkbox"${s.pantry ? ' checked' : ''} /><span>🧺 ${tk('gh.stock.pantry')}</span></label>
      <p class="text-[11px] text-ink/50 mt-1">${tk('gh.stock.pantryNote')}</p>
    </details>
    ${ghModalButtons(!!medId)}`, (body) => {
      const prnEl = body.querySelector('#hpMedPrn');
      prnEl.addEventListener('change', () => { body.querySelector('#hpMedTimesWrap').style.display = prnEl.checked ? 'none' : ''; });
      const code = body.querySelector('#hpMedCode');
      if (code) {
        code.addEventListener('click', () => body.querySelector('#hpMedCodeFile').click());
        body.querySelector('#hpMedCodeFile').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) ghScanBarcode(f, body); });
      }
      const scan = body.querySelector('#hpMedScan');
      if (scan) {
        scan.addEventListener('click', () => body.querySelector('#hpMedFile').click());
        body.querySelector('#hpMedFile').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) ghScanPack(f, body); });
      }
    });
  try { if (!skAiOn()) Promise.resolve(recipeAiLoadStatus()).then(() => { if (skAiOn() && ghModal && ghModal.type === 'med' && !document.getElementById('hpMedScan') && document.getElementById('hpMedName')) ghMedFormRefresh(); }).catch(() => { /* offline */ }); } catch (e) { /* no AI */ }
}
// The AI status can arrive after the form opened: reopen it once with the entered values kept
function ghMedFormRefresh() {
  const st = ghModal;
  if (!st) return;
  const keep = ['hpMedName', 'hpMedDose'].map(id => (document.getElementById(id) || {}).value || '');
  ghMedForm(st.memberId, st.id);
  if (keep[0]) document.getElementById('hpMedName').value = keep[0];
  if (keep[1]) document.getElementById('hpMedDose').value = keep[1];
}
// Photo of the pack: the AI fills name, strength, pack size, unit, prescription and best-before date (always to be checked)
async function ghScanPack(file, body) {
  const info = body.querySelector('#hpMedScanInfo');
  const btn = body.querySelector('#hpMedScan');
  const show = (txt, bad) => { info.textContent = txt; info.classList.remove('hidden'); info.classList.toggle('text-red-500', !!bad); info.classList.toggle('text-ink/55', !bad); };
  if (!navigator.onLine) { show(tk('gh.stock.scanOffline'), true); return; }
  btn.disabled = true;
  show(tk('gh.stock.scanBusy'));
  try {
    const part = await recipeAiImagePart(file);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 120000) : null;
    let res;
    try {
      res = await apiFetch('/api/pinn/ai/package', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files: [part], language: recipeAiLocale().language }), signal: ctrl ? ctrl.signal : undefined });
    } finally { if (timer) clearTimeout(timer); }
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (res.status === 404) throw new Error(tk('school.newFilesAiPb'));
    if (!res.ok || !data.pack) throw new Error(data.error || tk('common.actionFailed'));
    const z = data.pack;
    if (!document.getElementById('hpMedName')) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    if (!document.getElementById('hpMedName').value.trim()) set('hpMedName', z.name);
    if (z.strength && !document.getElementById('hpMedDose').value.trim()) set('hpMedDose', z.strength);
    const on = document.getElementById('hpStockOn');
    if (z.packSize > 0) { on.checked = true; set('hpStockPack', String(z.packSize)); if (!document.getElementById('hpStockQty').value.trim()) set('hpStockQty', String(z.packSize)); }
    if (z.unit) set('hpStockUnit', z.unit);
    if (z.prescription) document.getElementById('hpStockRx').checked = true;
    if (z.expiry) set('hpStockExp', z.expiry);
    const det = body.querySelector('details.hp-stock'); if (det) det.open = true;
    show([tk('gh.stock.scanDone', { name: z.name }), z.note].filter(Boolean).join(' '));
  } catch (err) {
    show(tk('gh.stock.scanFail', { msg: err && err.name === 'AbortError' ? tk('school.aiTookTooLong') : (err && err.message ? err.message : tk('home.unknownError')) }), true);
  } finally { btn.disabled = false; }
}
function ghFormNum(id) {
  const el = document.getElementById(id);
  const v = el ? parseFloat(String(el.value || '').replace(',', '.')) : NaN;
  return isFinite(v) && v >= 0 ? ghRound(v) : 0;
}
function ghSaveMed() {
  const name = document.getElementById('hpMedName').value.trim().slice(0, 80);
  if (!name) { document.getElementById('hpMedName').focus(); return; }
  const kind = document.getElementById('hpMedKind').value;
  const dose = document.getElementById('hpMedDose').value.trim().slice(0, 60);
  const prn = document.getElementById('hpMedPrn').checked;
  const times = prn ? [] : Array.from(document.querySelectorAll('.hp-med-time')).map(i => i.value).filter(v => /^\d{2}:\d{2}$/.test(v));
  const uniq = Array.from(new Set(times)).sort();
  const stockOn = document.getElementById('hpStockOn').checked;
  const pzn = String((document.getElementById('hpStockPzn') || {}).value || '').replace(/\D/g, '').slice(0, 14);
  let stock = null;
  if (stockOn) {
    const exp = document.getElementById('hpStockExp').value;
    stock = {
      on: true, qty: ghFormNum('hpStockQty'), at: Date.now(), unit: document.getElementById('hpStockUnit').value,
      per: ghFormNum('hpStockPer') || 1, pack: ghFormNum('hpStockPack'), rx: document.getElementById('hpStockRx').checked,
      lead: Math.round(ghFormNum('hpStockLead')), min: ghFormNum('hpStockMin'), exp: ghIsoOk(exp) ? exp : '',
      warn: document.getElementById('hpStockWarn').checked, pantry: document.getElementById('hpStockPantry').checked,
    };
    if (pzn) stock.pzn = pzn;
  }
  const st = ghModal;
  famCloseModal();
  ghChange(st.memberId, (d) => {
    const id = st.id || ghId();
    const old = d.meds.list.find(x => x.id === id);
    const med = { id, name, kind: ['med', 'vit', 'other'].includes(kind) ? kind : 'med', dose, times: uniq };
    if (prn) med.prn = true;
    if (stock) {
      if (old && old.stock) { if (old.stock.pantryId) stock.pantryId = old.stock.pantryId; if (old.stock.synced !== undefined) stock.synced = old.stock.synced; if (old.stock.taskAt && stock.qty <= ghStockInfo(old).left + 0.004) stock.taskAt = old.stock.taskAt; }
      med.stock = stock;
      ghStockStamp(med);
    } else if (old && old.stock) {
      med.stock = Object.assign({}, old.stock, { on: false, soonOn: '', emptyOn: '' });
    }
    const i = d.meds.list.findIndex(x => x.id === id);
    if (i >= 0) d.meds.list[i] = med; else d.meds.list.push(med);
  });
}
// New pack: adds the pack size to what is left (the best-before date of the old pack is dropped)
function ghRestock(memberId, medId) {
  ghChange(memberId, (d) => {
    const med = d.meds.list.find(x => x.id === medId);
    if (!ghStockOn(med)) return;
    const info = ghStockInfo(med);
    med.stock.qty = ghRound(info.left + (Number(med.stock.pack) || 0));
    med.stock.at = Date.now();
    med.stock.exp = '';
    delete med.stock.taskAt;
    ghStockStamp(med);
  });
}
// As-needed medicine taken: subtracts one dose
function ghTakePrn(memberId, medId) {
  ghChange(memberId, (d) => {
    const med = d.meds.list.find(x => x.id === medId);
    if (!ghStockOn(med)) return;
    const info = ghStockInfo(med);
    med.stock.qty = ghRound(Math.max(0, info.left - (Number(med.stock.per) || 1)));
    med.stock.at = Date.now();
    ghStockStamp(med);
  });
}


/* ---------- Barcode of a pack (since 1.161.0) ----------
   German packs carry the PZN as a code 39 or, since securPharm, a Data Matrix with PZN, best-before date and batch.
   Only the PZN number and the best-before date can be read from it - there is no name in the code and pinn. has no
   drug database. So the first scan of a pack fills in the best-before date and remembers the PZN; once the entry is
   saved, the next pack with the same PZN fills in everything (name, unit, pack size, prescription) by itself.
   The code is read with the detector of the browser (not available everywhere), from a photo. */
function ghParseCode(raw) {
  const out = { pzn: '', exp: '' };
  const t = String(raw || '').replace(/[\u001d\u001e]/g, '|');
  let m = t.match(/(?:^|[|(])01\)?0?4150(\d{8})\d/) || t.match(/(?:^|\|)9N(\d{8})/);
  if (m) out.pzn = m[1];
  else { m = t.match(/^-?(\d{7,8})$/); if (m) out.pzn = m[1].padStart(8, '0'); }
  m = t.match(/\(17\)(\d{6})/) || t.match(/\|17(\d{6})/) || t.match(/\|D(\d{6})/) || t.match(/^01\d{14}17(\d{6})/);
  if (m) {
    const yy = Number(m[1].slice(0, 2)), mm = Number(m[1].slice(2, 4)); let dd = Number(m[1].slice(4, 6));
    if (mm >= 1 && mm <= 12) {
      if (!dd) dd = new Date(2000 + yy, mm, 0).getDate();
      out.exp = `${2000 + yy}-${pad2(mm)}-${pad2(dd)}`;
    }
  }
  return out;
}
function ghKnownPzn(pzn) {
  let hit = null;
  Object.keys(ghState.people).forEach(mid => {
    const list = (ghState.people[mid].data && ghState.people[mid].data.meds && ghState.people[mid].data.meds.list) || [];
    list.forEach(med => { if (!hit && med && med.stock && med.stock.pzn === pzn) hit = med; });
  });
  return hit;
}
async function ghScanBarcode(file, body) {
  const info = body.querySelector('#hpMedScanInfo');
  const show = (txt, bad) => { info.textContent = txt; info.classList.remove('hidden'); info.classList.toggle('text-red-500', !!bad); info.classList.toggle('text-ink/55', !bad); };
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url; });
    let res = { pzn: '', exp: '' };
    let ean = '';
    // 1) detector of the browser (PZN, Data Matrix with best-before date, EAN) - not available everywhere
    if ('BarcodeDetector' in window) {
      try {
        const formats = (await window.BarcodeDetector.getSupportedFormats()).filter(f => ['data_matrix', 'code_39', 'code_128', 'ean_13', 'ean_8', 'qr_code'].includes(f));
        const found = await new window.BarcodeDetector({ formats }).detect(img);
        (found || []).forEach(f => {
          const r = ghParseCode(f.rawValue);
          if (r.pzn && !res.pzn) res.pzn = r.pzn;
          if (r.exp && !res.exp) res.exp = r.exp;
          if (!ean && f.format && f.format.indexOf('ean') === 0) ean = String(f.rawValue || '').replace(/\D/g, '');
        });
      } catch (e) { /* fall back to the own EAN reader */ }
    }
    // 2) own EAN reader of the pantry scanner (works on every device)
    if (!res.pzn && !ean && typeof pantryScanDecodePhoto === 'function') { try { ean = await pantryScanDecodePhoto(img); } catch (e) { ean = ''; } }
    if (!res.pzn && !res.exp && !ean) { show(tk('gh.stock.barcodeNone'), true); return; }
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const det = body.querySelector('details.hp-stock'); if (det) det.open = true;
    document.getElementById('hpStockOn').checked = true;
    const code = res.pzn || ean;
    if (res.exp) set('hpStockExp', res.exp);
    if (code) set('hpStockPzn', code);
    const known = code ? ghKnownPzn(code) : null;
    if (known) {
      set('hpMedName', known.name); set('hpMedDose', known.dose || '');
      const k = known.stock;
      set('hpStockUnit', k.unit || 'Tablette'); set('hpStockPer', String(k.per || 1)); set('hpStockPack', k.pack > 0 ? String(k.pack) : '');
      if (k.pack > 0 && !document.getElementById('hpStockQty').value.trim()) set('hpStockQty', String(k.pack));
      document.getElementById('hpStockRx').checked = !!k.rx;
      show(tk('gh.stock.barcodeKnown', { name: known.name }));
      return;
    }
    // 3) EAN: online lookup through the server (same databases as the pantry: Open Food/Products/Beauty Facts)
    if (!res.pzn && ean && typeof pantryLookupBarcode === 'function') {
      show(tk('gh.stock.barcodeSearching'));
      const hit = await pantryLookupBarcode(ean);
      if (hit && hit.found && hit.name) {
        if (!document.getElementById('hpMedName').value.trim()) set('hpMedName', hit.name);
        const q = String(hit.quantity || '').match(/(\d+(?:[.,]\d+)?)\s*(tabl\w*|kaps\w*|caps\w*|ml|stk|st[üu]ck|pcs|beutel)?/i);
        if (q) {
          const n = parseFloat(q[1].replace(',', '.'));
          const u = (q[2] || '').toLowerCase();
          if (n > 0) { set('hpStockPack', String(n)); if (!document.getElementById('hpStockQty').value.trim()) set('hpStockQty', String(n)); }
          if (u) set('hpStockUnit', /^tabl/.test(u) ? 'Tablette' : (/^(kaps|caps)/.test(u) ? 'Kapsel' : (u === 'ml' ? 'ml' : (/^beutel/.test(u) ? 'Beutel' : 'Stück'))));
        }
        show(tk('gh.stock.barcodeOnline', { name: hit.name }));
        return;
      }
      show(tk('gh.stock.barcodeNoHit', { code: ean }));
      return;
    }
    show(tk('gh.stock.barcodeFound', { pzn: res.pzn || '–' }));
  } catch (err) {
    show(tk('gh.stock.barcodeNone'), true);
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- Task "get a prescription" (since 1.161.0) ----------
   Once for each running-low phase of a prescription medicine a task is created (due 3 days before it runs out, at the
   earliest today) for the person; restocking starts the next phase (ghRestock / ghSaveMed clear stock.taskAt). */
function ghRunRxTasks() {
  if (typeof queueTaskSave !== 'function' || typeof fzTaskId !== 'function' || !familyRecordId || isCurrentUserGuest()) return;
  let created = 0;
  Object.keys(ghState.people).forEach(mid => {
    if (!ghCanEdit(mid)) return;
    const p = ghState.people[mid];
    const d = ghNorm(p.data, p.child);
    d.meds.list.forEach(med => {
      if (!ghStockOn(med) || !med.stock.rx || med.stock.warn === false || med.stock.taskAt || created >= 6) return;
      const info = ghStockInfo(med);
      if (info.state === 'ok') return;
      const today = isoDate(new Date());
      const due = info.until && info.until > ghDayShift(today, 3) ? ghDayShift(info.until, -3) : today;
      const label = memberLabel(memberById(mid));
      const id = fzTaskId('gh|' + (typeof finFamilyKey === 'function' ? finFamilyKey() : '') + '|' + mid + '|' + med.id + '|' + today);
      queueTaskSave({ id, title: tk('gh.stock.taskTitle', { name: med.name }).slice(0, 200), notes: buildAssignedNotes(tk('gh.stock.taskNotes', { name: label }), [mid]), dueDate: due, fromTime: '', toTime: '', remindAt: '' }, true);
      created++;
      ghChange(mid, (dd) => { const mm = dd.meds.list.find(x => x.id === med.id); if (mm && mm.stock) mm.stock.taskAt = today; });
    });
  });
  if (created) { try { rebuildTaskRecords(); renderTasks(); flushOutbox(); } catch (e) { /* tasks not ready */ } }
}

/* ---------- Ticking off "get a prescription" (since 1.167.0) ----------
   The task belongs to a medicine (ID from person, medicine and the day of the running-low phase, see ghRunRxTasks).
   Ticking it off opens a short popup: enter the new pack right away (the supply is correct again and the next
   phase can start) or just tick it off. The health data is loaded lazily - the first look at the tasks loads it once. */
var ghRxKicked = false;
function ghRxTaskMed(task) {
  if (!task || !ghState.loaded || typeof fzTaskId !== 'function') return null;
  const fam = typeof finFamilyKey === 'function' ? finFamilyKey() : '';
  for (const mid of Object.keys(ghState.people)) {
    if (!ghCanEdit(mid)) continue;
    const p = ghState.people[mid];
    const d = ghNorm(p.data, p.child);
    const med = d.meds.list.find(m => ghStockOn(m) && m.stock.taskAt && fzTaskId('gh|' + fam + '|' + mid + '|' + m.id + '|' + m.stock.taskAt) === task.id);
    if (med) return { mid, med };
  }
  return null;
}
function ghTaskAction(task) {
  if (!task || task.done || task.household || isCurrentUserGuest()) return null;
  if (!ghState.loaded) {
    // Load once in the background; the task list is drawn again if a prescription task is among them
    if (!ghRxKicked && !ghState.loading && typeof taskRecords !== 'undefined' && taskRecords.some(t => !t.done && !t.household)) {
      ghRxKicked = true;
      ghLoad().then(() => {
        if (taskRecords.some(t => !t.done && ghRxTaskMed(t))) { try { renderTasks(); } catch (e) { /* tasks not built */ } }
      });
    }
    return null;
  }
  const hit = ghRxTaskMed(task);
  if (!hit) return null;
  return { label: tk('qdone.rxAction'), run: () => ghOpenRxDone(task.id, hit.mid, hit.med.id) };
}
function ghOpenRxDone(taskId, mid, medId) {
  const p = ghState.people[mid];
  const med = p ? ghNorm(p.data, p.child).meds.list.find(m => m.id === medId) : null;
  if (!med || !ghStockOn(med) || typeof fzOpenModal2 !== 'function') return;
  const s = med.stock;
  const who = memberLabel(memberById(mid));
  const tick = () => {
    const t = taskRecords.find(x => x.id === taskId);
    if (t && !t.done) { queueTaskDone(taskId, true); rebuildTaskRecords(); try { renderTasks(); } catch (e) { /* ignore */ } flushOutbox(); }
  };
  fzOpenModal2(`
    <h3 class="font-head text-lg mb-1 pr-6">💊 ${escapeHtml(tk('qdone.rxTitle'))}</h3>
    <div class="text-xs text-ink/50 mb-2">${escapeHtml(med.name + (who ? ' · ' + who : ''))}</div>
    <p class="text-sm text-ink/70 mb-3">${escapeHtml(tk('qdone.rxText', { name: med.name }))}</p>
    ${fzIn('ghRxQty', tk('qdone.rxPack') + (s.unit ? ' · ' + ghUnitLabel(s.unit) : ''), Number(s.pack) > 0 ? String(s.pack) : '', { mode: 'decimal', max: 8 })}
    <p id="ghRxError" class="hidden text-xs text-red-500 mt-2"></p>
    <div class="flex items-center gap-3 mt-2"><button type="button" id="ghRxPlain" class="text-xs text-ink/50 hover:text-ink hover:underline">${escapeHtml(tk('qdone.plain'))}</button></div>
    <div class="flex items-center gap-2 mt-3">
      <div class="flex-1"></div>
      <button type="button" id="ghRxCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${tk('common.cancel')}</button>
      <button type="button" id="ghRxSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">${escapeHtml(tk('qdone.rxSave'))}</button>
    </div>`, () => {
    document.getElementById('ghRxCancel').addEventListener('click', fzCloseModal2);
    document.getElementById('ghRxPlain').addEventListener('click', () => { fzCloseModal2(); tick(); finShowToast(tk('pet.done')); });
    document.getElementById('ghRxSave').addEventListener('click', () => {
      const n = parseFloat(String(document.getElementById('ghRxQty').value || '').replace(',', '.'));
      if (!(n > 0) || n > 100000) { fzShowErr('ghRxError', tk('qdone.rxNeedQty')); return; }
      ghChange(mid, (d) => {
        const m = d.meds.list.find(x => x.id === medId);
        if (!ghStockOn(m)) return;
        const info = ghStockInfo(m);
        m.stock.qty = ghRound(info.left + n);
        m.stock.at = Date.now();
        m.stock.exp = '';
        if (!(Number(m.stock.pack) > 0)) m.stock.pack = ghRound(n);
        delete m.stock.taskAt;
        ghStockStamp(m);
      });
      fzCloseModal2();
      tick();
      finShowToast(tk('qdone.rxSaved', { name: med.name }));
    });
  });
}

/* ---------- Link with the page Vorrat (since 1.161.0) ----------
   A medicine with "med.stock.pantry" has an entry in the pantry (name, amount, unit). The amount there follows the
   calculated amount; if someone changes it in the pantry (e.g. after buying), that value is taken over. Without
   prescription the pantry gets a minimum amount (lead time x use per day), so the shopping list fills itself; with
   prescription there is no minimum (it cannot be bought without one) - the warning comes as a push message instead. */
let ghSyncBusy = false;
function ghSyncPantry() {
  if (ghSyncBusy || typeof pantryItems === 'undefined' || !ghState.loaded) return;
  ghSyncBusy = true;
  try {
    let pantryChanged = false;
    Object.keys(ghState.people).forEach(mid => {
      if (!ghCanEdit(mid)) return;
      const p = ghState.people[mid];
      const d = ghNorm(p.data, p.child);
      const todo = d.meds.list.filter(x => ghStockOn(x) && x.stock.pantry === true);
      todo.forEach(med => {
        const s = med.stock;
        const info = ghStockInfo(med);
        let item = s.pantryId ? pantryItems.find(x => x.id === s.pantryId) : null;
        const minQty = (!s.rx && !info.prn && info.perDay > 0) ? ghRound(info.perDay * info.lead) : ((!s.rx && info.prn && Number(s.min) > 0) ? Number(s.min) : null);
        if (s.pantryId && !item) {
          // Entry was deleted in the pantry: stop the link
          ghChange(mid, (dd) => { const mm = dd.meds.list.find(x => x.id === med.id); if (mm && mm.stock) { mm.stock.pantry = false; delete mm.stock.pantryId; delete mm.stock.synced; } });
          return;
        }
        if (!item) {
          const label = memberLabel(memberById(mid));
          const created = {
            id: 'pv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            name: med.name, qty: info.left, unit: s.unit || '', minQty, category: 'other', location: '', stores: [],
            note: tk('gh.stock.pantryItemNote', { name: label }), bestBefore: ghIsoOk(s.exp) && info.left > 0 ? s.exp : '', barcodes: [], updatedAt: Date.now(),
          };
          pantryItems = [...pantryItems, created];
          pantryChanged = true;
          ghChange(mid, (dd) => { const mm = dd.meds.list.find(x => x.id === med.id); if (mm && mm.stock) { mm.stock.pantryId = created.id; mm.stock.synced = info.left; } });
          return;
        }
        const pq = Number(item.qty) || 0;
        if (s.synced !== undefined && Math.abs(pq - Number(s.synced)) > 0.004) {
          // Changed in the pantry: take that amount over as the new starting point
          ghChange(mid, (dd) => {
            const mm = dd.meds.list.find(x => x.id === med.id);
            if (!mm || !mm.stock) return;
            mm.stock.qty = ghRound(pq); mm.stock.at = Date.now(); mm.stock.synced = ghRound(pq);
            ghStockStamp(mm);
          });
          return;
        }
        const wantMin = minQty === null ? null : minQty;
        const same = Math.abs(pq - info.left) < 0.004 && (item.minQty === null || item.minQty === undefined ? wantMin === null : Math.abs(Number(item.minQty) - wantMin) < 0.004) && String(item.name) === String(med.name);
        if (!same) {
          pantryItems = pantryItems.map(x => x.id === item.id ? { ...x, name: med.name, qty: info.left, unit: s.unit || x.unit, minQty: wantMin, updatedAt: Date.now() } : x);
          pantryChanged = true;
        }
        if (Math.abs((Number(s.synced) || 0) - info.left) > 0.004 || s.synced === undefined) {
          // Remember what was written (silently, without a save of its own: it is saved with the next change)
          s.synced = info.left;
          const live = ghState.people[mid] && ghState.people[mid].data && ghState.people[mid].data.meds && ghState.people[mid].data.meds.list.find(x => x.id === med.id);
          if (live && live.stock) live.stock.synced = info.left;
        }
      });
    });
    if (pantryChanged) { try { pantryCommit(); } catch (e) { /* pantry not ready */ } }
  } finally { ghSyncBusy = false; }
}

/* ---------- Block: hand washing ---------- */
function ghHandsHtml(m, d, edit) {
  const n = Number(d.hands.log[ghToday()]) || 0, mem = `data-member="${famAttr(m.id)}"`;
  const body = `<div class="gh-count">${edit ? `<button type="button" class="fmp-ib" data-ghact="hands-minus" ${mem}${n ? '' : ' disabled'} aria-label="−1">−</button>` : ''}<b>${ghNum(n)}×</b>${edit ? `<button type="button" class="fmp-ib is-main" data-ghact="hands-plus" ${mem} aria-label="+1">${wxIcon('plus')}</button>` : ''}</div>`;
  return ghCard('hands', tk('gh.hands.today'), body, m, edit);
}

/* ---------- Block: values ---------- */
function ghValuesHtml(m, d, edit) {
  const list = d.values.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 6);
  const kg = PINN_REGION.wUnit() === 'kg' ? PINN_REGION.unit('kg') : 'lb';
  const rows = list.map(v => `<div class="hp-row">
      <span class="hp-time">${escapeHtml(ghFmtDate(v.date))}</span>
      <span class="flex-1 text-sm">${[v.weight ? '⚖️ ' + ghNum(PINN_REGION.wTo(v.weight)) + ' ' + kg : '', v.sys && v.dia ? '❤️ ' + v.sys + '/' + v.dia : '', v.pulse ? '💓 ' + v.pulse : ''].filter(Boolean).join(' · ')}</span>
      ${edit ? `<button type="button" class="hp-x" data-ghact="value-del" data-member="${famAttr(m.id)}" data-id="${famAttr(v.id)}" aria-label="${ghAttr(tk('common.delete'))}">×</button>` : ''}
    </div>`).join('');
  const body = rows ? `<div class="hp-list">${rows}</div>` : `<p class="text-sm text-ink/50">${tk('gh.values.empty')}</p>`;
  return ghCard('values', '', body, m, edit, 'value-new');
}
function ghValueForm(memberId) {
  ghModal = { type: 'value', memberId, id: '' };
  famOpenModal(`
    <h3 class="font-head text-lg mb-3">${tk('gh.values.new')}</h3>
    <label class="hp-lbl">${tk('gh.date')}<input id="hpValDate" type="date" value="${ghToday()}" class="hp-in" /></label>
    <label class="hp-lbl">${tk('gh.values.weight', { unit: PINN_REGION.wUnit() === 'kg' ? PINN_REGION.unit('kg') : 'lb' })}<input id="hpValWeight" type="number" inputmode="decimal" step="0.1" min="0" class="hp-in" /></label>
    <div class="hp-lbl">${tk('gh.values.bp')}<div class="grid grid-cols-2 gap-2"><input id="hpValSys" type="number" inputmode="numeric" placeholder="${ghAttr(tk('gh.values.sys'))}" class="hp-in" /><input id="hpValDia" type="number" inputmode="numeric" placeholder="${ghAttr(tk('gh.values.dia'))}" class="hp-in" /></div></div>
    <label class="hp-lbl">${tk('gh.values.pulse')}<input id="hpValPulse" type="number" inputmode="numeric" class="hp-in" /></label>
    ${ghModalButtons(false)}`);
}
function ghSaveValue() {
  const num = (id, max) => { const v = Number(String(document.getElementById(id).value).replace(',', '.')); return isFinite(v) && v > 0 && v < max ? Math.round(v * 10) / 10 : 0; };
  const date = document.getElementById('hpValDate').value || ghToday();
  const v = { id: ghId(), date, weight: Math.round(PINN_REGION.wFrom(num('hpValWeight', 2200)) * 10) / 10, sys: Math.round(num('hpValSys', 300)), dia: Math.round(num('hpValDia', 250)), pulse: Math.round(num('hpValPulse', 300)) };
  if (!v.weight && !(v.sys && v.dia) && !v.pulse) return;
  const st = ghModal;
  famCloseModal();
  ghChange(st.memberId, (d) => { d.values.push(v); d.values = d.values.slice(-300); });
}

/* ---------- Block: vaccinations ---------- */
function ghVaccinesHtml(m, d, edit) {
  const today = ghToday();
  const soon = new Date(); soon.setDate(soon.getDate() + 60);
  const soonIso = isoDate(soon);
  const list = d.vaccines.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const rows = list.map(v => {
    const due = v.next && v.next <= soonIso;
    return `<div class="hp-row">
      <span class="flex-1 text-sm"><b>${escapeHtml(v.name)}</b>${v.date ? `<span class="text-ink/50"> · ${escapeHtml(ghFmtDate(v.date))}</span>` : ''}
        ${v.next ? `<span class="block text-[11px] ${due ? 'text-mustard font-medium' : 'text-ink/45'}">${tk(v.next < today ? 'gh.vaccines.overdue' : 'gh.vaccines.next', { date: escapeHtml(ghFmtDate(v.next)) })}</span>` : ''}</span>
      ${edit ? `<button type="button" class="hp-x" data-ghact="vaccine-del" data-member="${famAttr(m.id)}" data-id="${famAttr(v.id)}" aria-label="${ghAttr(tk('common.delete'))}">×</button>` : ''}
    </div>`;
  }).join('');
  const body = rows ? `<div class="hp-list">${rows}</div>` : `<p class="text-sm text-ink/50">${tk('gh.vaccines.empty')}</p>`;
  return ghCard('vaccines', '', body, m, edit, 'vaccine-new');
}
function ghVaccineForm(memberId) {
  ghModal = { type: 'vaccine', memberId, id: '' };
  famOpenModal(`
    <h3 class="font-head text-lg mb-3">${tk('gh.vaccines.new')}</h3>
    <label class="hp-lbl">${tk('gh.vaccines.name')}<input id="hpVacName" type="text" maxlength="80" class="hp-in" /></label>
    <label class="hp-lbl">${tk('gh.date')}<input id="hpVacDate" type="date" value="${ghToday()}" class="hp-in" /></label>
    <label class="hp-lbl">${tk('gh.vaccines.nextLabel')}<input id="hpVacNext" type="date" class="hp-in" /></label>
    ${ghModalButtons(false)}`);
}
function ghSaveVaccine() {
  const name = document.getElementById('hpVacName').value.trim().slice(0, 80);
  if (!name) { document.getElementById('hpVacName').focus(); return; }
  const v = { id: ghId(), name, date: document.getElementById('hpVacDate').value || '', next: document.getElementById('hpVacNext').value || '' };
  const st = ghModal;
  famCloseModal();
  ghChange(st.memberId, (d) => { d.vaccines.push(v); });
}

/* ---------- Block: doctor's appointments ---------- */
function ghAppointmentsHtml(m, d, edit) {
  const today = ghToday();
  const upcoming = d.appointments.filter(a => (a.date || '') >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const past = d.appointments.length - upcoming.length;
  const rows = upcoming.map(a => `<div class="hp-row">
      <span class="hp-time">${escapeHtml(ghFmtDate(a.date))}${a.time ? '<br>' + escapeHtml(a.time) : ''}</span>
      <span class="flex-1 text-sm"><b>${escapeHtml(a.who)}</b>${a.note ? `<span class="block text-[11px] text-ink/50">${escapeHtml(a.note)}</span>` : ''}</span>
      ${edit ? `<button type="button" class="hp-x" data-ghact="appt-del" data-member="${famAttr(m.id)}" data-id="${famAttr(a.id)}" aria-label="${ghAttr(tk('common.delete'))}">×</button>` : ''}
    </div>`).join('');
  const body = (rows ? `<div class="hp-list">${rows}</div>` : `<p class="text-sm text-ink/50">${tk('gh.appointments.empty')}</p>`)
    + (past ? `<p class="text-[11px] text-ink/40 mt-1">${tk('gh.appointments.past', { n: past })}</p>` : '');
  return ghCard('appointments', '', body, m, edit, 'appt-new');
}
function ghAppointmentForm(memberId) {
  ghModal = { type: 'appt', memberId, id: '' };
  famOpenModal(`
    <h3 class="font-head text-lg mb-3">${tk('gh.appointments.new')}</h3>
    <label class="hp-lbl">${tk('gh.appointments.who')}<input id="hpApWho" type="text" maxlength="80" class="hp-in" /></label>
    <div class="grid grid-cols-2 gap-2">
      <label class="hp-lbl">${tk('gh.date')}<input id="hpApDate" type="date" value="${ghToday()}" class="hp-in" /></label>
      <label class="hp-lbl">${tk('gh.time')}<input id="hpApTime" type="time" class="hp-in" /></label>
    </div>
    <label class="hp-lbl">${tk('gh.note')}<input id="hpApNote" type="text" maxlength="200" class="hp-in" /></label>
    ${ghModalButtons(false)}`);
}
function ghSaveAppointment() {
  const who = document.getElementById('hpApWho').value.trim().slice(0, 80);
  const date = document.getElementById('hpApDate').value;
  if (!who) { document.getElementById('hpApWho').focus(); return; }
  if (!date) { document.getElementById('hpApDate').focus(); return; }
  const a = { id: ghId(), who, date, time: document.getElementById('hpApTime').value || '', note: document.getElementById('hpApNote').value.trim().slice(0, 200) };
  const st = ghModal;
  famCloseModal();
  ghChange(st.memberId, (d) => { d.appointments.push(a); d.appointments = d.appointments.slice(-200); });
}

/* ---------- Reminder settings of the blocks since 1.153.1 ---------- */
// fields: [{ f: 'time'|'times', label }]; switches: [{ f: 'morning', label, time?: 'morningTime', timeLabel? }] (inside d[kind].remind)
function ghRemind2Html(kind, m, r, edit, onKey, fields, switches) {
  if (!edit) return '';
  const mem = `data-member="${famAttr(m.id)}" data-kind="${kind}"`;
  let rows = '';
  (fields || []).forEach(f => {
    if (f.f === 'times') rows += `<div class="gh-times">${(r.times || []).concat(['', '', '']).slice(0, 3).map(t => ghTimeField(`data-ghchange="r2-times" data-times="${kind}" ${mem}`, t, f.label)).join('')}</div>`;
    else rows += ghRow(f.label, ghTimeField(`data-ghchange="r2-time" data-field="${f.f}" ${mem}`, r[f.f], f.label));
  });
  (switches || []).forEach(sw => {
    rows += ghRow(sw.label, ghSwitch(`data-ghchange="r2-flag" data-ghkey="${sw.f}" data-field="${sw.f}" ${mem}`, r[sw.f], sw.label));
    // a switch may bring its own time field, shown right below it while it is on
    if (sw.time && r[sw.f]) rows += ghRow(sw.timeLabel, ghTimeField(`data-ghchange="r2-time" data-field="${sw.time}" ${mem}`, r[sw.time], sw.timeLabel));
  });
  return ghRemindBox(m, kind, r.on, ghRow(tk(onKey), ghSwitch(`data-ghchange="r2-on" data-ghkey="on" ${mem}`, r.on, tk(onKey))), rows);
}
function ghCheckRow(m, kind, on, label, edit) {
  return ghTickBtn(`data-ghact="day-done" data-member="${famAttr(m.id)}" data-kind="${kind}"`, on, ghBlockOf(kind).ic, label, '', edit);
}

/* ---------- Block: sunscreen (since 1.153.1) ---------- */
// Today's highest UV index at home (weather of the overview, js/weather.js) – null if unknown
function ghUvToday() {
  try {
    const day = (weatherDaily && Array.isArray(weatherDaily.days)) ? weatherDaily.days.find(x => x.date === ghToday()) : null;
    if (day && day.uv != null && isFinite(day.uv)) return Math.round(day.uv);
  } catch (e) { /* no weather yet */ }
  return null;
}
function ghSunHtml(m, d, edit) {
  const uv = ghUvToday();
  const done = !!d.sun.log[ghToday()];
  const need = uv != null && uv >= GH_UV_MIN;
  const level = uv == null ? '' : (uv >= 8 ? 'very' : (uv >= 6 ? 'high' : (uv >= GH_UV_MIN ? 'mid' : 'low')));
  const head = uv == null
    ? `<p class="text-sm text-ink/55">${tk('gh.sun.noUv')}</p>`
    : `<div class="flex items-center gap-3"><div class="hp-uv lvl-${level}">UV ${ghNum(uv)}</div><div class="flex-1 text-sm">${tk(need ? 'gh.sun.need' : 'gh.sun.noNeed')}</div></div>`;
  const body = head
    + ghCheckRow(m, 'sun', done, tk('gh.sun.applied'), edit);
  return ghCard('sun', '', body, m, edit);
}

/* ---------- Block: sleep (since 1.153.1) ---------- */
// the last seven nights as small dots (oldest left)
function ghNightsHtml(d) {
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(); dt.setDate(dt.getDate() - i);
    const k = isoDate(dt);
    week.push(`<span class="hp-night r${Number(d.sleep.log[k]) || 0}" title="${ghAttr(ghFmtDate(k))}"></span>`);
  }
  return `<span class="hp-nights">${week.join('')}</span>`;
}
function ghSleepHtml(m, d, edit) {
  const v = Number(d.sleep.log[ghToday()]) || 0;
  const faces = GH_SLEEP_FACES.map(f => `<button type="button" class="gh-face" data-ghact="sleep-rate" data-member="${famAttr(m.id)}" data-v="${f.v}"${edit ? '' : ' disabled'} aria-pressed="${v === f.v}">${wxIcon(f.ic)}<span>${tk(f.key)}</span></button>`).join('');
  return ghCard('sleep', v ? tk('gh.sleep.bedtime') + ' ' + d.sleep.bed : tk('gh.sleep.question'), `<div class="gh-faces">${faces}</div><div class="gh-week"><span class="fmp-s">${tk('gh.sleep.week')}</span>${ghNightsHtml(d)}</div>`, m, edit);
}

/* ---------- Block: fruit & vegetables (since 1.153.1) ---------- */
function ghFruitGoal(d) { return Math.max(1, Math.min(10, Number(d.fruit.goal) || 5)); }
function ghFruitHtml(m, d, edit) {
  const n = Number(d.fruit.log[ghToday()]) || 0, goal = ghFruitGoal(d), list = [];
  // one apple per portion; once the goal is reached there is always one more to tap
  for (let i = 1; i <= Math.min(12, Math.max(goal, n + (n >= goal ? 1 : 0))); i++) list.push(`<button type="button" class="gh-apple" data-ghact="fruit-set" data-member="${famAttr(m.id)}" data-v="${i}" aria-pressed="${i <= n}" aria-label="${ghAttr(tk('gh.fruit.goalOpt', { n: i }))}"${edit ? '' : ' disabled'}>${wxIcon('apple')}</button>`);
  return ghCard('fruit', n >= goal ? tk('gh.fruit.done') : tk('gh.fruit.of', { n: ghNum(n), goal: ghNum(goal) }), `<div class="gh-apples">${list.join('')}</div>`, m, edit);
}

/* ---------- Block: tick check (since 1.153.1) ---------- */
function ghTickSeason() { return GH_TICK_MONTHS.includes(new Date().getMonth() + 1); }
function ghTickHtml(m, d, edit) {
  const season = ghTickSeason();
  const done = !!d.tick.log[ghToday()];
  const body = (season
    ? ghCheckRow(m, 'tick', done, tk('gh.tick.done'), edit)
    : `<p class="text-sm text-ink/55">${tk('gh.tick.offSeason')}</p>`)
    + `<p class="fmp-s" style="margin-top:10px">${tk('gh.tick.tip')}</p>`;
  return ghCard('tick', '', body, m, edit);
}

/* ---------- Block: check-ups (since 1.153.1) ---------- */
function ghAddMonths(iso, months) {
  const p = String(iso || '').split('-').map(Number);
  if (p.length !== 3 || !p[0]) return '';
  const dt = new Date(p[0], p[1] - 1 + months, Math.min(p[2], 28), 12);
  return isoDate(dt);
}
function ghAddDays(iso, days) {
  const p = String(iso || '').split('-').map(Number);
  if (p.length !== 3 || !p[0]) return '';
  return isoDate(new Date(p[0], p[1] - 1, p[2] + days, 12));
}
function ghCheckupName(c) {
  const known = GH_CHECKUPS.find(x => x.id === c.kind);
  return known && !c.name ? tk(known.key) : (c.name || (known ? tk(known.key) : ''));
}
// due = last + interval; without a last date the day it was added (the server reminds from there, pinn-health.js)
function ghCheckupDue(c) { return c.last ? ghAddMonths(c.last, Number(c.every) || 12) : (c.added || ghToday()); }
function ghBirthOf(memberId) {
  const m = memberById(memberId);
  if (m && /^\d{4}-\d{2}-\d{2}$/.test(m.birthday || '')) return m.birthday;
  const p = famPass(memberId) || {};
  return /^\d{4}-\d{2}-\d{2}$/.test(p.birth || '') ? p.birth : '';
}
// Next open U/J examination of a child: { id, from, to } (dates) or null
function ghNextUExam(d, birth) {
  if (!birth) return null;
  const today = ghToday();
  for (const u of GH_U_EXAMS) {
    if (d.checkup.uDone.includes(u.id)) continue;
    const to = ghAddDays(birth, u.to);
    if (to < today) continue;      // window over without a tick: the next one counts
    return { id: u.id, from: ghAddDays(birth, u.from), to };
  }
  return null;
}
function ghCheckupHtml(m, d, edit) {
  const today = ghToday();
  const mid = famAttr(m.id);
  const person = ghState.people[m.id];
  const child = !!(person && person.child);
  const rows = d.checkup.list.slice().sort((a, b) => ghCheckupDue(a).localeCompare(ghCheckupDue(b))).map(c => {
    const due = ghCheckupDue(c);
    const over = due <= today;
    return `<div class="hp-row">
      <span class="flex-1 text-sm"><b>${escapeHtml(ghCheckupName(c))}</b>
        <span class="block text-[11px] ${over ? 'hp-due' : 'text-ink/50'}">${over ? tk('gh.checkup.dueNow') : tk('gh.checkup.dueOn', { date: ghFmtDate(due) })} · ${tk('gh.checkup.every', { n: Number(c.every) || 12 })}${c.last ? ' · ' + tk('gh.checkup.last', { date: ghFmtDate(c.last) }) : ''}</span></span>
      ${edit ? `<button type="button" class="fz-mini-btn${over ? ' primary' : ''}" data-ghact="checkup-done" data-member="${mid}" data-id="${famAttr(c.id)}">✓ ${tk('gh.checkup.doneToday')}</button>
      <button type="button" class="hp-x" data-ghact="checkup-del" data-member="${mid}" data-id="${famAttr(c.id)}" aria-label="${ghAttr(tk('common.delete'))}">×</button>` : ''}
    </div>`;
  }).join('');
  let uHtml = '';
  if (child && d.checkup.u) {
    const birth = ghBirthOf(m.id);
    const next = ghNextUExam(d, birth);
    uHtml = `<div class="hp-u">${!birth ? `<span class="text-sm text-ink/55">${tk('gh.checkup.uNoBirth')}</span>`
      : (next ? `<span class="flex-1 text-sm"><b>${escapeHtml(next.id)}</b> · ${tk('gh.checkup.uWindow', { from: ghFmtDate(next.from), to: ghFmtDate(next.to) })}${next.from <= today ? ` <span class="hp-due">· ${tk('gh.checkup.dueNow')}</span>` : ''}</span>
        ${edit ? `<button type="button" class="fz-mini-btn${next.from <= today ? ' primary' : ''}" data-ghact="u-done" data-member="${mid}" data-id="${famAttr(next.id)}">✓ ${tk('gh.checkup.done')}</button>` : ''}`
        : `<span class="text-sm text-ink/55">${tk('gh.checkup.uAllDone')}</span>`)}</div>`;
  }
  const body = uHtml
    + (rows ? `<div class="hp-list">${rows}</div>` : (uHtml ? '' : `<p class="text-sm text-ink/50">${tk('gh.checkup.empty')}</p>`));
  return ghCard('checkup', '', body, m, edit, 'checkup-new');
}
function ghCheckupForm(memberId) {
  ghModal = { type: 'checkup', memberId, id: '' };
  famOpenModal(`
    <h3 class="font-head text-lg mb-3">${tk('gh.checkup.new')}</h3>
    <label class="hp-lbl">${tk('gh.checkup.which')}<select id="hpCuKind" class="hp-in">${GH_CHECKUPS.map(c => `<option value="${c.id}">${escapeHtml(tk(c.key))}</option>`).join('')}<option value="custom">${tk('gh.checkup.custom')}</option></select></label>
    <label class="hp-lbl hidden" id="hpCuNameRow">${tk('gh.checkup.name')}<input id="hpCuName" type="text" maxlength="60" class="hp-in" /></label>
    <div class="grid grid-cols-2 gap-2">
      <label class="hp-lbl">${tk('gh.checkup.everyLabel')}<select id="hpCuEvery" class="hp-in">${[3, 6, 12, 24, 36, 60].map(n => `<option value="${n}"${n === 6 ? ' selected' : ''}>${tk('gh.checkup.every', { n })}</option>`).join('')}</select></label>
      <label class="hp-lbl">${tk('gh.checkup.lastLabel')}<input id="hpCuLast" type="date" max="${ghToday()}" class="hp-in" /></label>
    </div>
    <p class="text-[11px] text-ink/45">${tk('gh.checkup.lastHint')}</p>
    ${ghModalButtons(false)}`);
  const kind = document.getElementById('hpCuKind');
  kind.addEventListener('change', () => {
    const c = GH_CHECKUPS.find(x => x.id === kind.value);
    document.getElementById('hpCuNameRow').classList.toggle('hidden', !!c);
    if (c) document.getElementById('hpCuEvery').value = String(c.every);
  });
}
function ghSaveCheckup() {
  const kind = document.getElementById('hpCuKind').value;
  const known = GH_CHECKUPS.find(x => x.id === kind);
  const name = known ? '' : document.getElementById('hpCuName').value.trim().slice(0, 60);
  if (!known && !name) { document.getElementById('hpCuName').focus(); return; }
  const c = { id: ghId(), kind: known ? kind : 'custom', name, every: Number(document.getElementById('hpCuEvery').value) || 12, last: document.getElementById('hpCuLast').value || '', added: ghToday() };
  const st = ghModal;
  famCloseModal();
  ghChange(st.memberId, (d) => { d.checkup.list.push(c); d.checkup.list = d.checkup.list.slice(-30); });
}

function ghModalButtons(withDelete) {
  return `<div class="flex items-center gap-2 mt-4">
    ${withDelete ? `<button type="button" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50" data-ghact="modal-del">${tk('common.delete')}</button>` : ''}
    <span class="flex-1"></span>
    <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-ghact="modal-cancel">${tk('common.cancel')}</button>
    <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ghact="modal-save">${tk('common.save')}</button>
  </div>`;
}

/* ---------- Link from a push message ---------- */
// ?health=<drink|meds|hands|sun|bed|slept|fruit|tick|checkup>&person=<member ID>: opens the health page of that person;
// "drink" opens the drink popup on top of it, "slept" the quick window "How did you sleep?".
// The kinds of version 1.x (?gesundheit=<German word>) are understood as well:
var GH_LINK_KINDS = { trinken: 'drink', medikamente: 'meds', haende: 'hands', sonne: 'sun', schlaf: 'bed', geschlafen: 'slept',
  obst: 'fruit', zecken: 'tick', vorsorge: 'checkup' };
async function ghOpenFromLink(kind, memberId) {
  kind = GH_LINK_KINDS[kind] || kind;
  if (isCurrentUserGuest()) return;
  const idle = async () => { for (let i = 0; i < 40 && ghState.loading; i++) await new Promise(r => setTimeout(r, 150)); };
  await idle();
  if (!ghState.loaded || Date.now() - ghState.at > GH_STALE_MS) { await ghLoad(); await idle(); }
  const id = (memberId && memberById(memberId)) ? memberId : (ghState.me && memberById(ghState.me) ? ghState.me : '');
  if (!id) { setView('family'); famSetTab('health'); return; }
  ghReturn = null;
  ghOpenPerson(id);
  if (kind === 'drink' && ghCanEdit(id)) ghOpenDrinkPopup(id);
  // Morning message "How did you sleep?" (since 1.160.2 its own link "slept"; older messages with "bed"
  // open the window too if they are tapped before noon and today has no answer yet)
  const morning = kind === 'slept' || (kind === 'bed' && new Date().getHours() < 12);
  if (morning && ghCanEdit(id)) {
    const d = ghData(id);
    if (kind === 'slept' || !(d && d.sleep && d.sleep.log[ghToday()])) ghOpenSleepPopup(id);
  }
}

/* ---------- Wiring ---------- */
(function wireHealth() {
  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-ghopen]');
    if (open) { ghReturn = null; ghOpenPerson(open.dataset.ghopen); return; }
    const act = e.target.closest('[data-ghact]');
    if (!act) return;
    const mid = act.dataset.member || famPersonId || '';
    const id = act.dataset.id || '';
    switch (act.dataset.ghact) {
      case 'back':
        if (ghReturn) { const r = ghReturn; ghReturn = null; try { r.run(); } catch (err) { renderFamily(); } }
        break;
      case 'settings': ghSettingsSheet(act.dataset.kind, mid); break;
      case 'share': ghShareSheet(mid); break;
      case 'add-block': ghAddBlockSheet(mid); break;
      case 'cheer': ghCheer(mid); break;
      case 'drink-add': ghOpenDrinkPopup(mid); break;
      case 'drink-quick': ghLogDrink(mid, act.dataset.drink, Number(act.dataset.ml)); break;
      case 'drink-del': {
        const day = ghToday();
        ghChange(mid, (d) => { d.drink.log[day] = (d.drink.log[day] || []).filter(x => x.id !== id); });
        break;
      }
      case 'med-new': fmpCloseSheet(); ghMedForm(mid, ''); break;
      case 'med-edit': fmpCloseSheet(); ghMedForm(mid, id); break;
      case 'med-taken': {
        const key = act.dataset.key, day = ghToday(), on = act.getAttribute('aria-pressed') !== 'true';
        ghChange(mid, (d) => {
          const list = (d.meds.taken[day] || []).filter(k => k !== key);
          if (on) list.push(key);
          d.meds.taken[day] = list;
        });
        break;
      }
      case 'day-done': {
        const kind = act.dataset.kind, day = ghToday(), on = act.getAttribute('aria-pressed') !== 'true';
        ghChange(mid, (d) => { if (on) d[kind].log[day] = true; else delete d[kind].log[day]; });
        break;
      }
      case 'med-restock': ghRestock(mid, id); break;
      case 'med-take': ghTakePrn(mid, id); break;
      case 'hands-plus': case 'hands-minus': {
        const day = ghToday();
        const step = act.dataset.ghact === 'hands-plus' ? 1 : -1;
        ghChange(mid, (d) => { d.hands.log[day] = Math.max(0, (Number(d.hands.log[day]) || 0) + step); });
        break;
      }
      case 'fruit-set': {
        // a tap on the last full apple takes it back
        const day = ghToday(), v = Number(act.dataset.v) || 0;
        const n = act.getAttribute('aria-pressed') === 'true' && v === (Number(ghData(mid).fruit.log[day]) || 0) ? v - 1 : v;
        ghChange(mid, (d) => { d.fruit.log[day] = Math.max(0, Math.min(30, n)); });
        break;
      }
      case 'sleep-rate': {
        const day = ghToday();
        const v = Number(act.dataset.v) || 0;
        ghChange(mid, (d) => { if (Number(d.sleep.log[day]) === v) delete d.sleep.log[day]; else d.sleep.log[day] = v; });
        break;
      }
      case 'checkup-new': ghCheckupForm(mid); break;
      case 'checkup-done': { const day = ghToday(); ghChange(mid, (d) => { d.checkup.list.forEach(c => { if (c.id === id) c.last = day; }); }); break; }
      case 'checkup-del':
        if (confirm(tk('gh.checkup.deleteConfirm'))) ghChange(mid, (d) => { d.checkup.list = d.checkup.list.filter(c => c.id !== id); });
        break;
      case 'u-done': ghChange(mid, (d) => { if (!d.checkup.uDone.includes(id)) d.checkup.uDone.push(id); }); break;
      case 'value-new': ghValueForm(mid); break;
      case 'value-del': ghChange(mid, (d) => { d.values = d.values.filter(x => x.id !== id); }); break;
      case 'vaccine-new': ghVaccineForm(mid); break;
      case 'vaccine-del': ghChange(mid, (d) => { d.vaccines = d.vaccines.filter(x => x.id !== id); }); break;
      case 'appt-new': ghAppointmentForm(mid); break;
      case 'appt-del': ghChange(mid, (d) => { d.appointments = d.appointments.filter(x => x.id !== id); }); break;
      case 'modal-cancel': ghModal = null; famCloseModal(); break;
      case 'modal-save':
        if (!ghModal) break;
        if (ghModal.type === 'med') ghSaveMed();
        else if (ghModal.type === 'value') ghSaveValue();
        else if (ghModal.type === 'vaccine') ghSaveVaccine();
        else if (ghModal.type === 'appt') ghSaveAppointment();
        else if (ghModal.type === 'checkup') ghSaveCheckup();
        break;
      case 'modal-del':
        if (ghModal && ghModal.type === 'med' && ghModal.id && confirm(tk('gh.meds.deleteConfirm'))) {
          const st = ghModal;
          famCloseModal();
          ghChange(st.memberId, (d) => {
            d.meds.list = d.meds.list.filter(x => x.id !== st.id);
            Object.keys(d.meds.taken).forEach(k => { d.meds.taken[k] = d.meds.taken[k].filter(t => t.indexOf(st.id + '@') !== 0); });
          });
        }
        break;
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-ghchange]');
    if (!el) return;
    const mid = el.dataset.member || famPersonId || '';
    if (el.dataset.ghchange === 'goal') {
      const goal = Number(el.value) || 2000;
      ghChange(mid, (d) => { d.drink.goal = goal; });
    } else if (el.dataset.ghchange === 'drink-from' || el.dataset.ghchange === 'drink-to') {
      // the day of the plan is also the time of the reminders
      const v = /^\d{2}:\d{2}$/.test(el.value) ? el.value : '', f = el.dataset.ghchange === 'drink-from' ? 'from' : 'to';
      if (v) ghChange(mid, (d) => { d.drink[f] = v; d.drink.remind.from = d.drink.from; d.drink.remind.to = d.drink.to; });
    } else if (el.dataset.ghchange === 'share') {
      const kind = el.dataset.kind, on = el.checked;
      if (ghMayShare(mid)) ghChange(mid, (d) => { if (on) d.share[kind] = true; else delete d.share[kind]; });
    } else if (el.dataset.ghchange === 'fruit-goal') {
      const goal = Number(el.value) || 5;
      ghChange(mid, (d) => { d.fruit.goal = goal; });
    } else if (el.dataset.ghchange === 'sleep-bed') {
      const v = /^\d{2}:\d{2}$/.test(el.value) ? el.value : '';
      if (v) ghChange(mid, (d) => { d.sleep.bed = v; });
    } else if (el.dataset.ghchange === 'u-on') {
      const on = el.checked;
      ghChange(mid, (d) => { d.checkup.u = on; });
    } else if (el.dataset.ghchange.indexOf('r2-') === 0) {
      // reminders of the blocks since 1.153.1 (sun, sleep, fruit, tick, checkup)
      const kind = el.dataset.kind;
      const what = el.dataset.ghchange;
      const field = el.dataset.field;
      let apply = null;
      if (what === 'r2-on') { const on = el.checked; apply = (r) => { r.on = on; }; }
      else if (what === 'r2-flag') { const on = el.checked; apply = (r) => { r[field] = on; }; }
      else if (what === 'r2-time') { const v = /^\d{2}:\d{2}$/.test(el.value) ? el.value : ''; if (v) apply = (r) => { r[field] = v; }; }
      else if (what === 'r2-times') {
        const all = Array.from(document.querySelectorAll(`#fmpSheet [data-times="${kind}"]`)).map(i => i.value).filter(v => /^\d{2}:\d{2}$/.test(v));
        const times = Array.from(new Set(all)).sort();
        apply = (r) => { r.times = times; };
      }
      if (apply && ghCanEdit(mid)) ghChange(mid, (d) => { apply(d[kind].remind); });
    } else if (el.dataset.ghchange === 'rem-parents') {
      const on = el.checked;
      if (ghCanEdit(mid)) ghChange(mid, (d) => { d.remindParents = on; });
    } else if (el.dataset.ghchange.indexOf('rem-') === 0) {
      const kind = el.dataset.kind;
      const what = el.dataset.ghchange;
      const box = kind === 'drink' ? 'drink' : (kind === 'meds' ? 'meds' : 'hands');
      let apply = null;
      if (what === 'rem-on') { const on = el.checked; apply = (r, d) => { r.on = on; if (kind === 'drink') { r.from = d.drink.from; r.to = d.drink.to; } }; }
      else if (what === 'rem-every') { const v = Number(el.value) || 120; apply = (r) => { r.every = v; }; }
      else if (what === 'rem-time') {
        const all = Array.from(document.querySelectorAll('#fmpSheet [data-times="hands"]')).map(i => i.value).filter(v => /^\d{2}:\d{2}$/.test(v));
        const times = Array.from(new Set(all)).sort();
        apply = (r) => { r.times = times; };
      }
      if (apply && ghCanEdit(mid)) ghChange(mid, (d) => { apply(d[box].remind, d); });
    }
  });
})();

/* ---------- Shortcuts "Drinking", "Hand washing", "Medication" (until 1.177 in js/kurzbefehle.js and js/kurzfenster.js) ----------
   A tap on "Drinking" or "Medication" opens the quick window at the bottom, a tap on "Hand washing" counts one wash (a long press
   opens its window). Undo of drinking: the last entry of the day can be taken back for 10 minutes; once it has been taken back the
   button stays greyed out until the 10 minutes are over, then it disappears. The window frame (title, "Open", closing) is pinn.'s. */
var GH_KZ_APPS = ['drink', 'hands', 'meds'];
var GH_UNDO_MS = 10 * 60 * 1000;
var ghKzUndone = null;               // { at: ms of the entry } – a drink was just taken back
// Time of an entry made with ghId(): the id starts with Date.now() in base 36 (8 characters) + 5 random ones
function ghIdTime(id) {
  const s = String(id || '');
  const n = parseInt(s.slice(0, -5), 36);
  return isFinite(n) && n > 1e12 ? n : 0;
}
// The health data of the signed-in profile's own member
function ghMine() {
  const me = ghState && ghState.me;
  if (!me || !ghState.people || !ghState.people[me]) return null;
  const p = ghState.people[me];
  return { id: me, d: ghNorm(p.data, p.child) };
}
async function ghMineReady() {
  for (let i = 0; i < 40 && ghState.loading; i++) await new Promise(r => setTimeout(r, 150));
  if (!ghState.loaded || Date.now() - ghState.at > GH_STALE_MS) await ghLoad();
  return ghState.me && ghState.people[ghState.me] ? ghState.me : null;
}
// The open quick window of this add-on: 'drink' | 'hands' | 'meds' | '' (pinn. names the apps "health.<id>", since 2.0.2)
function ghKzOpen() {
  const a = typeof kzSheetApp !== 'undefined' ? String(kzSheetApp || '') : '';
  const id = a.indexOf('health.') === 0 ? a.slice(7) : a;
  return GH_KZ_APPS.includes(id) ? id : '';
}
// Redraw an open quick window of this add-on (new numbers, data loaded)
function ghKzRedraw() {
  if (!ghKzOpen()) return;
  try { kzSheetRender(); } catch (e) { /* window closed */ }
}
function ghKzBody(inner) {
  ghEnsureLoaded();
  const h = ghMine();
  if (!h) return `<p class="kz-empty">${escapeHtml(tk(ghState.loaded ? 'shortcut.sheet.healthNone' : 'shortcut.sheet.loading'))}</p>`;
  return inner(h);
}
function ghKzBtn(act, html, extra) { return `<button type="button" data-ghkz="${act}"${extra || ''}>${html}</button>`; }
function ghKzUndoHtml(h) {
  const log = h.d.drink.log[ghToday()] || [];
  const last = log[log.length - 1];
  const at = last ? ghIdTime(last.id) : 0;
  if (last && at && Date.now() - at < GH_UNDO_MS) {
    const what = ghMlN(last.ml) + ' ' + PINN_REGION.mlUnit() + ' ' + tk(ghDrinkById(last.kind).key);
    return `<button type="button" class="kz-undo" data-ghkz="undodrink" data-id="${ghAttr(last.id)}">${wxIcon('undo', 'kz-undo-i')}<span>${escapeHtml(tk('shortcut.sheet.undo', { what }))}</span></button>`;
  }
  if (ghKzUndone && Date.now() - ghKzUndone.at < GH_UNDO_MS) return `<button type="button" class="kz-undo" disabled>${wxIcon('undo', 'kz-undo-i')}<span>${escapeHtml(tk('shortcut.sheet.undone'))}</span></button>`;
  return '';
}
// The undo button changes after 10 minutes: redraw the window then (the timer of pinn.'s window is cleared when it closes)
function ghKzSchedule() {
  clearTimeout(kzSheetTimer);
  kzSheetTimer = 0;
  if (ghKzOpen() !== 'drink') return;
  const h = ghMine();
  if (!h) return;
  const log = h.d.drink.log[ghToday()] || [];
  const last = log[log.length - 1];
  const times = [];
  if (last && ghIdTime(last.id)) times.push(ghIdTime(last.id) + GH_UNDO_MS);
  if (ghKzUndone) times.push(ghKzUndone.at + GH_UNDO_MS);
  const next = times.filter(x => x > Date.now()).sort((a, b) => a - b)[0];
  if (next) kzSheetTimer = setTimeout(() => { if (ghKzOpen() === 'drink') kzSheetRender(); }, next - Date.now() + 300);
}
function ghKzDrinkSheet() {
  return ghKzBody((h) => {
    const total = ghDrinkTotal(h.d);
    const goal = h.d.drink.goal;
    const pick = kzSheetState.ghDrink ? ghDrinkById(kzSheetState.ghDrink) : null; // drink chosen in the window (then the amount follows)
    const items = pick
      ? GH_AMOUNTS.map(ml => ghKzBtn('ml', `${ghVesselSvg(pick, ml / 500)}<span class="hp-pick-t">${ghMlN(ml)} ${PINN_REGION.mlUnit()}</span>`, ` class="hp-pick" data-v="${ml}"`)).join('')
      : GH_DRINKS.map(dr => ghKzBtn('drink', `${ghVesselSvg(dr, 0.75)}<span class="hp-pick-t">${escapeHtml(tk(dr.key))}</span>`, ` class="hp-pick" data-v="${dr.id}"`)).join('');
    const pct = goal ? Math.min(100, Math.round(total / goal * 100)) : 0;
    return `<div class="kz-big">${escapeHtml(ghTkV('shortcut.sub.drink', { ml: ghMlN(total), goal: ghMlN(goal) }))}</div>
      <div class="kz-bar"><i style="width:${pct}%"></i></div>
      <p class="kz-hint">${escapeHtml(ghDrinkHint(h.d))}</p>
      <div class="kz-step">${pick ? ghKzBtn('drinkback', '‹ ' + escapeHtml(tk('cal.back')), ' class="kz-back"') : ''}<span>${escapeHtml(pick ? tk('gh.drink.howMuch', { drink: tk(pick.key) }) : tk('gh.drink.what'))}</span></div>
      <div class="hp-pick-grid">${items}</div>
      ${ghKzUndoHtml(h)}`;
  });
}
function ghKzLogDrink(kind, ml) {
  const h = ghMine();
  if (!h || !kind || !ml) return;
  const now = new Date();
  const entry = { id: ghId(), t: pad2(now.getHours()) + ':' + pad2(now.getMinutes()), kind, ml };
  const day = ghToday();
  try { finShowToast(ghTkV('gh.drink.logged', { ml: ghMlN(ml), drink: tk(ghDrinkById(kind).key) })); } catch (e) { /* no toast */ }
  ghKzUndone = null;
  kzSheetState.ghDrink = null;
  ghChange(h.id, (d) => {
    const list = d.drink.log[day] || [];
    if (!list.some(x => x.id === entry.id)) list.push(entry);
    d.drink.log[day] = list;
  });
}
function ghKzUndoDrink(id) {
  const h = ghMine();
  if (!h) return;
  const day = ghToday();
  ghKzUndone = { at: ghIdTime(id) || Date.now() };
  ghChange(h.id, (d) => { d.drink.log[day] = (d.drink.log[day] || []).filter(x => x.id !== id); });
}
function ghKzHandsSheet() {
  return ghKzBody((h) => {
    const n = Number(h.d.hands.log[ghToday()]) || 0;
    return `<div class="kz-count">
      ${ghKzBtn('handsminus', '−', ` class="kz-round" aria-label="−"${n ? '' : ' disabled'}`)}
      <div class="kz-count-n">${ghNum(n)}<small>${escapeHtml(tk('shortcut.sheet.handsToday'))}</small></div>
      ${ghKzBtn('handsplus', '+', ' class="kz-round plus" aria-label="+"')}
    </div>`;
  });
}
function ghKzHandsStep(step) {
  const h = ghMine();
  if (!h) return 0;
  const day = ghToday();
  let count = 0;
  ghChange(h.id, (d) => {
    d.blocks.hands = true;
    d.hands.log[day] = Math.max(0, (Number(d.hands.log[day]) || 0) + step);
    count = d.hands.log[day];
  });
  finShowToast(tk('shortcut.handsDone', { n: ghNum(count) }));
  return count;
}
// Tap on "Hand washing": one more wash, without a window
async function ghKzCountHands() {
  const id = await ghMineReady();
  if (!id) { finShowToast(tk('shortcut.unavailable'), true); return; }
  ghKzHandsStep(1);
  try { renderShortcutsTile(); } catch (e) { /* tile not built */ }
}
function ghKzMedsSheet() {
  return ghKzBody((h) => {
    const slots = ghMedSlots(h.d);
    if (!slots.length) return `<p class="kz-empty">${escapeHtml(tk('shortcut.sheet.medsNone'))}</p>`;
    const taken = h.d.meds.taken[ghToday()] || [];
    const open = slots.filter(x => !taken.includes(x.key)).length;
    return `<p class="kz-hint">${escapeHtml(open ? tk('shortcut.sub.meds', { n: open }) : tk('shortcut.sheet.medsDone'))}</p>` +
      slots.map(x => {
        const on = taken.includes(x.key);
        return `<button type="button" class="kz-row${on ? ' is-on' : ''}" data-ghkz="med" data-key="${ghAttr(x.key)}">
          <span class="kz-check">${on ? '✓' : ''}</span>
          <span class="kz-row-text">${escapeHtml(x.med.name + (x.med.dose ? ' (' + x.med.dose + ')' : ''))}</span>${x.time ? `<span class="kz-row-sub">${escapeHtml(x.time)}</span>` : ''}</button>`;
      }).join('');
  });
}
function ghKzMedToggle(key) {
  const h = ghMine();
  if (!h || !key) return;
  const day = ghToday();
  const slot = ghMedSlots(h.d).find(x => x.key === key);
  const name = slot ? slot.med.name : '';
  const wasTaken = (h.d.meds.taken[day] || []).includes(key);
  if (name) finShowToast(tk(wasTaken ? 'shortcut.sheet.medOpen' : 'shortcut.sheet.medTaken', { name }));
  ghChange(h.id, (d) => {
    const was = (d.meds.taken[day] || []).includes(key);
    const list = (d.meds.taken[day] || []).filter(k => k !== key);
    if (!was) list.push(key);
    d.meds.taken[day] = list;
  });
}
// Clicks inside the windows (pinn. calls this after every drawing of the window)
function ghKzWire(root) {
  if (!root) return;
  ghKzSchedule();
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ghkz]');
    if (!b || b.disabled) return;
    e.stopPropagation();
    const v = b.dataset.v || '';
    switch (b.dataset.ghkz) {
      case 'drink': kzSheetState.ghDrink = v; break;
      case 'drinkback': kzSheetState.ghDrink = null; break;
      case 'ml': ghKzLogDrink(kzSheetState.ghDrink, Number(v)); break;
      case 'undodrink': ghKzUndoDrink(b.dataset.id); break;
      case 'handsplus': ghKzHandsStep(1); break;
      case 'handsminus': ghKzHandsStep(-1); break;
      case 'med': ghKzMedToggle(b.dataset.key); break;
    }
    if (ghKzOpen()) kzSheetRender();
  });
}
// Open the window and draw it again once the data is there
function ghKzOpenSheet(id) {
  if (typeof kzSheetOpen !== 'function') { ghOpenFromLink('', ''); return; }
  kzSheetOpen('health.' + id);
  ghMineReady().then(() => ghKzRedraw()).catch(() => { /* offline */ });
}
function ghKzBadge(id) {
  ghEnsureLoaded();
  const h = ghMine();
  if (!h) return '';
  if (id === 'drink') return ghTkV('shortcut.sub.drink', { ml: ghMlN(ghDrinkTotal(h.d)), goal: ghMlN(h.d.drink.goal) });
  if (id === 'hands') return tk('shortcut.sub.hands', { n: ghNum(Number(h.d.hands.log[ghToday()]) || 0) });
  const taken = h.d.meds.taken[ghToday()] || [];
  const open = ghMedSlots(h.d).filter(x => x.time && !taken.includes(x.key)).length;
  return h.d.meds.list.length ? tk('shortcut.sub.meds', { n: ghNum(open) }) : '';
}
function ghKzAvailable() { return !isCurrentUserGuest() && isViewAllowed('family'); }
// Glyphs: 24 x 24, white strokes (css/shortcuts.css of pinn.)
var GH_SHORTCUTS = [
  { id: 'drink', legacyId: 'trinken', group: 'health', c: ['#4FB6EA', '#1F7FC4'], view: 'family', guests: false,
    g: '<path d="M12 3.5C12 3.5 6 10 6 14a6 6 0 0 0 12 0c0-4-6-10.5-6-10.5z"/><path d="M9.5 15a2.5 2.5 0 0 0 2 2.2"/>',
    label: () => tk('shortcut.app.drink'), available: ghKzAvailable, badge: () => ghKzBadge('drink'),
    run: () => ghKzOpenSheet('drink'), open: () => ghOpenFromLink('', ''), sheet: ghKzDrinkSheet, sheetWire: ghKzWire },
  { id: 'hands', legacyId: 'haende', group: 'health', c: ['#3FD0B8', '#128F88'], view: 'family', guests: false,
    g: '<circle cx="9" cy="14" r="5"/><circle cx="17" cy="8" r="2.5"/><circle cx="18.5" cy="16.5" r="1.5"/>',
    label: () => tk('shortcut.app.hands'), available: ghKzAvailable, badge: () => ghKzBadge('hands'),
    run: () => ghKzCountHands(), open: () => ghOpenFromLink('', ''), sheet: ghKzHandsSheet, sheetWire: ghKzWire },
  { id: 'meds', legacyId: 'medikamente', group: 'health', c: ['#F27C8E', '#C73A55'], view: 'family', guests: false,
    g: '<g transform="rotate(-40 12 12)"><rect x="3" y="8.5" width="18" height="7" rx="3.5"/><path d="M12 8.5v7"/></g>',
    label: () => tk('shortcut.app.meds'), available: ghKzAvailable, badge: () => ghKzBadge('meds'),
    run: () => ghKzOpenSheet('meds'), open: () => ghOpenFromLink('', ''), sheet: ghKzMedsSheet, sheetWire: ghKzWire },
];

/* ---------- Search: medicines, vaccinations, appointments and check-ups of the persons the profile may see ---------- */
function ghSearch(words) {
  if (!Array.isArray(words) || !words.length || isCurrentUserGuest() || !isViewAllowed('family')) return [];
  if (typeof mlsHidden === 'function' && mlsHidden(['family', 'family:health'])) return [];
  ghEnsureLoaded();
  const norm = (t) => (typeof gsNorm === 'function' ? gsNorm(t) : String(t || '').toLowerCase());
  const out = [];
  Object.keys(ghState.people || {}).forEach(mid => {
    const m = memberById(mid);
    if (!m || !ghCanSee(mid)) return;
    const d = ghData(mid);
    const who = memberLabel(m);
    const add = (icon, title, extra) => {
      const hay = [title, extra, who].join(' ');
      const n = norm(hay);
      if (title && words.every(w => n.includes(w))) out.push({ icon, title, sub: tk('gh.title') + ' · ' + who, hay, run: () => ghOpenPerson(mid) });
    };
    if (d.blocks.meds) d.meds.list.forEach(x => add('💊', x.name + (x.dose ? ' ' + x.dose : ''), ''));
    if (d.blocks.vaccines) d.vaccines.forEach(x => add('💉', x.name, ''));
    if (d.blocks.appointments) d.appointments.forEach(x => add('🩺', x.who || x.note, x.note));
    if (d.blocks.checkup) d.checkup.list.forEach(x => add('📋', ghCheckupName(x), ''));
  });
  return out.slice(0, 8);
}

/* ---------- Travel pharmacy of a packing list (js/lists.js of pinn. asks "health.travelMeds") ---------- */
async function ghTravelMeds() {
  try { if (!ghState.loaded) await ghLoad(); } catch (e) { return []; }
  const out = [];
  Object.keys(ghState.people || {}).forEach(mid => {
    const p = ghState.people[mid];
    ghNorm(p.data, p.child).meds.list.forEach(m => {
      if (m.paused || m.ended) return;
      out.push({ mid, med: m, info: ghStockInfo(m) });
    });
  });
  return out;
}

/* ---------- Registration with pinn. ---------- */
// ?health=<drink|meds|hands|…>&person=<member ID> from push messages and the bell (version 1.x: ?gesundheit=<trinken|…>); at the
// start of the app the add-on may come before pinn. has started – then the link waits for ready()
var ghPendingLink = null;
function ghLink(params) {
  const param = params && params.get('health') ? 'health' : 'gesundheit';
  const kind = params && params.get(param);
  if (!kind) return false;
  const args = [kind, params.get('person') || ''];
  // the address of the app keeps no "&person=" of this link (pinn. removes "health" / "gesundheit" itself)
  try {
    const q = new URLSearchParams(location.search);
    if (q.get(param) === kind && q.has('person')) { q.delete('person'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash); }
  } catch (e) { /* ignore */ }
  if (typeof paIsReady !== 'undefined' && !paIsReady) { ghPendingLink = args; return true; }
  if (!isCurrentUserGuest()) ghOpenFromLink(args[0], args[1]);
  return true;
}
// pinn. started before this add-on was there: open a waiting link, show the tab "Health" instead of "Emergency", numbers on the shortcuts
function ghAfterStart() {
  const link = ghPendingLink;
  ghPendingLink = null;
  try { if (link && !isCurrentUserGuest()) ghOpenFromLink(link[0], link[1]); } catch (e) { /* ignore */ }
  try { if (!link && currentView === 'family') renderFamily(); } catch (e) { /* family page not built */ }
  try { if (currentView === 'overview') renderShortcutsTile(); } catch (e) { /* shortcuts not loaded */ }
}
/* ---------- Streaks & medals (pinn. 1.186.0+, js/serien.js) ----------
   Own profile only: drinking goal reached, every planned medicine of the day taken. The logs of the last GH_KEEP_DAYS days
   let pinn. count a run back. */
function ghStreakSources() {
  const me = ghState.me;
  if (!me || !ghState.people[me]) return [];
  const d = ghData(me);
  const out = [];
  if (d.blocks.drink) {
    out.push({ id: 'drink', area: 'drink', icon: '💧', label: tk('sr.a.drink'), lookback: GH_KEEP_DAYS - 2, mine: true,
      met: (day) => ghDrinkTotal(d, day) >= (Number(d.drink.goal) || 2000) });
  }
  const slots = ghMedSlots(d);
  if (d.blocks.meds && slots.length) {
    out.push({ id: 'meds', area: 'meds', icon: '💊', label: tk('sr.a.meds'), lookback: GH_KEEP_DAYS - 2, mine: true,
      met: (day) => { const t = d.meds.taken[day] || []; return slots.every(s => t.includes(s.key)); } });
  }
  return out;
}
(function ghRegister() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  window.pinnAddon.register({
    id: 'health',
    ready: ghAfterStart,
    link: ghLink,
    search: ghSearch,
    taskAction: (task) => ghTaskAction(task),
    shortcuts: GH_SHORTCUTS,
    exportLabels: { health: () => tk('gh.title'), gesundheit: () => tk('gh.title') },
    provides: {
      // tab "Health" of the family page (without the add-on pinn. shows the emergency numbers and passes there)
      'family.pane.health': (memberId) => ghPaneHtml(memberId),
      'family.shown.health': () => ghShown(),
      // its tile on the page of a person and "Drinking goals today" under "All" (pinn. 2.11.0, interface version 20)
      'family.tiles': () => ghFamilyTiles(),
      'health.reset': () => { ghReturn = null; },
      'health.openMeds': (memberId, back) => ghOpenMeds(memberId, back),
      // the way back to another add-on only holds while the family page stays open
      'view.changed': (view) => { if (view !== 'family') ghReturn = null; },
      'health.travelMeds': () => ghTravelMeds(),
      'streak.sources': () => ghStreakSources(),
      'page.refresh': () => ghLoad(),   // pulled down to refresh (pinn. 2.8.0, interface version 19)
    },
  });
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('health');
