/* pinn. – Streaks & medals (js/streaks.js, since 1.186.0)
   Whoever reaches a goal several days in a row gets a medal: after 3, 7, 30, 100, 200 and 300 days, after one year (365)
   and from 400 on every 100 days. The medal shows the icon of the area and the number of days, with the same kind of
   celebration as "all tasks done" (confetti, sound, vibration).

   Areas ("sources"):
     - core: own tasks – every task of the signed-in person due today is done (at least one)
     - add-ons: provider "streak.sources" (paCallAll) returns a list of { id, area, icon, label, met(day), lookback, mine }
         id        unique id, e.g. 'drink' or 'routine:<member id>'
         area      group that is switched on/off in the settings ('tasks', 'drink', 'meds', 'routine' …)
         met(day)  true when the goal was reached on that day (YYYY-MM-DD), false when not, null when unknown
         lookback  how many days back met() can answer (history kept by the source), 0 = only today
     Add-ons may call window.pinnStreak.check() after a change (drink logged, medicine taken, routine done).

   State per source { c: current run, l: last day of the run, b: best run, s: highest medal celebrated in this run }
   is kept on the device (localStorage) and in the personal design of the profile (srState, srOff), so it follows the
   profile to every device. A run stays alive until the end of the next day.
   Texts from sources are only ever written with textContent. */

const SR_STORE = 'pinn.streaks';
const SR_FIXED = [3, 7, 30, 100, 200, 300, 365];
let srState = {};
let srOff = [];
let srQueue = [];
let srShowing = false;
let srCheckTimer = 0;
let srLoaded = false;

/* ---------- Medals ---------- */
// every medal up to n days: 3, 7, 30, 100, 200, 300, 365, 400, 500 …
function srMedalsUpTo(n) {
  const out = SR_FIXED.filter(t => t <= n);
  for (let t = 400; t <= n; t += 100) out.push(t);
  return out;
}
function srNextMedal(n) {
  const f = SR_FIXED.find(t => t > n);
  if (f) return f;
  return Math.max(400, (Math.floor(n / 100) + 1) * 100);
}
function srDaysText(n) {
  if (n === 365) return tk('sr.year');
  return tk('sr.days', { n: n });
}

/* ---------- Days ---------- */
function srToday() { return isoDate(new Date()); }
function srShift(day, delta) {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  return isoDate(d);
}
function srDiff(a, b) { // days from a to b
  return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
}

/* ---------- Stored values ---------- */
function srValid(id) { return typeof id === 'string' && /^[a-z][a-z0-9_]{0,23}(:[A-Za-z0-9_-]{1,40})?$/.test(id); }
function srParse(list) {
  const out = {};
  (Array.isArray(list) ? list : []).forEach(line => {
    const p = String(line || '').split('|');
    if (p.length < 5 || !srValid(p[0]) || !/^\d{4}-\d{2}-\d{2}$/.test(p[2])) return;
    const n = x => Math.max(0, Math.min(100000, parseInt(x, 10) || 0));
    out[p[0]] = { c: n(p[1]), l: p[2], b: n(p[3]), s: n(p[4]) };
  });
  return out;
}
function srPack(state) {
  return Object.keys(state).sort((a, b) => (state[b].l || '').localeCompare(state[a].l || '')).slice(0, 30).map(id => {
    const s = state[id];
    return [id, s.c, s.l, s.b, s.s].join('|');
  });
}
function srReadLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(SR_STORE + '.' + srWho()) || 'null');
    return raw && typeof raw === 'object' ? { state: srParse(raw.state), off: Array.isArray(raw.off) ? raw.off : [] } : null;
  } catch (e) { return null; }
}
function srWriteLocal() {
  try { localStorage.setItem(SR_STORE + '.' + srWho(), JSON.stringify({ state: srPack(srState), off: srOff })); } catch (e) { /* full */ }
}
function srWho() {
  try { const u = currentUser(); return u && u.id ? u.id : 'device'; } catch (e) { return 'device'; }
}
// the newer of two states wins per source (later last day, then longer run)
function srMerge(a, b) {
  const out = Object.assign({}, a);
  Object.keys(b).forEach(id => {
    const x = out[id], y = b[id];
    if (!x || y.l > x.l || (y.l === x.l && y.c > x.c)) out[id] = Object.assign({}, y, { b: Math.max(y.b, x ? x.b : 0) });
    else out[id].b = Math.max(x.b, y.b);
  });
  return out;
}
// called by js/design.js with the personal design of the profile
function srApplyPrefs(w) {
  w = w || {};
  const local = srReadLocal();
  srLoaded = true;
  srState = srMerge(local ? local.state : {}, srParse(w.srState));
  const off = Array.isArray(w.srOff) ? w.srOff : (local ? local.off : []);
  srOff = off.filter((a, i, all) => typeof a === 'string' && /^[a-z][a-z0-9_]{0,23}$/.test(a) && all.indexOf(a) === i).slice(0, 20);
  srWriteLocal();
  srRenderSettings();
  srCheckSoon(1500);
}
function srDesignValues() {
  return { srState: srPack(srState), srOff: srOff.slice(0, 20) };
}
function srSave() {
  srWriteLocal();
  try { if (typeof savePersonalDesign === 'function' && currentUser()) savePersonalDesign(); } catch (e) { /* saved with the next change */ }
}

/* ---------- Sources ---------- */
// core: own tasks of today
function srTasksMet(day) {
  if (day !== srToday()) return null;
  const me = typeof currentMember === 'function' ? currentMember() : null;
  if (!me || typeof deriveTasks !== 'function') return null;
  const mine = deriveTasks().filter(t => {
    if (typeof taskDoneOverrides !== 'undefined' && taskDoneOverrides.has(t.id)) t.done = taskDoneOverrides.get(t.id);
    return t.dueDate === day && assigneesForTask(t).some(m => m.id === me.id);
  });
  return mine.length > 0 && mine.every(t => t.done);
}
function srSources() {
  const out = [];
  try {
    if (typeof currentMember === 'function' && currentMember() && !(typeof isCurrentUserGuest === 'function' && isCurrentUserGuest())) {
      out.push({ id: 'tasks', area: 'tasks', icon: '✅', label: tk('sr.a.tasks'), met: srTasksMet, lookback: 0, mine: true });
    }
  } catch (e) { /* tasks not loaded yet */ }
  try {
    if (typeof paCallAll === 'function') {
      paCallAll('streak.sources').forEach(list => (Array.isArray(list) ? list : []).forEach(s => {
        if (s && srValid(s.id) && typeof s.met === 'function' && /^[a-z][a-z0-9_]{0,23}$/.test(s.area || '')) out.push(s);
      }));
    }
  } catch (e) { /* add-ons not ready */ }
  return out;
}
function srAreaOn(area) { return !srOff.includes(area); }

/* ---------- Counting ---------- */
function srMet(src, day) {
  try { return src.met(day) === true; } catch (e) { return false; }
}
function srCount(src) {
  const today = srToday();
  let changed = false;
  [srShift(today, -1), today].forEach(day => {
    if (!srMet(src, day)) return;
    const st = srState[src.id] || { c: 0, l: '', b: 0, s: 0 };
    if (st.l && st.l >= day) return;
    // run of met days ending on this day, as far as the source remembers
    let run = 1;
    const back = Math.max(0, Math.min(400, Number(src.lookback) || 0));
    for (let k = 1; k <= back; k++) { if (srMet(src, srShift(day, -k))) run++; else break; }
    let c, keep = false;
    if (st.l && srDiff(st.l, day) === 1) { c = st.c + 1; keep = true; }
    else if (st.l && srDiff(st.l, day) <= run) { c = st.c + srDiff(st.l, day); keep = true; }
    else c = run;
    srState[src.id] = { c: c, l: day, b: Math.max(st.b || 0, c), s: keep ? (st.s || 0) : 0 };
    changed = true;
  });
  return changed;
}
// current run of a source (0 when the last day is older than yesterday)
function srCurrent(id) {
  const st = srState[id];
  if (!st || !st.l) return 0;
  return srDiff(st.l, srToday()) <= 1 ? st.c : 0;
}
function srCheck() {
  clearTimeout(srCheckTimer);
  if (!(typeof currentUser === 'function' && currentUser()) && !(typeof isDashboardDevice === 'function' && isDashboardDevice())) return;
  if (!srLoaded) {
    const local = srReadLocal();
    if (local) { srState = local.state; srOff = local.off; }
    srLoaded = true;
  }
  let changed = false;
  srSources().forEach(src => {
    if (srCount(src)) changed = true;
    const st = srState[src.id];
    if (!st || srCurrent(src.id) === 0) return;
    const medals = srMedalsUpTo(st.c).filter(t => t > (st.s || 0));
    if (!medals.length) return;
    st.s = medals[medals.length - 1];
    changed = true;
    if (srAreaOn(src.area) && src.mine !== false) srQueue.push({ icon: String(src.icon || '🏅'), label: String(src.label || ''), n: st.s });
  });
  if (changed) { srSave(); srRenderSettings(); }
  srNext();
}
function srCheckSoon(ms) {
  clearTimeout(srCheckTimer);
  srCheckTimer = setTimeout(srCheck, ms == null ? 400 : ms);
}

/* ---------- Celebration ---------- */
function srNext() {
  if (srShowing || !srQueue.length) return;
  // wait while another celebration or a popup of the kids' page is on the screen
  if (document.getElementById('allDoneCelebrate') || document.querySelector('.kid-celebrate')) { setTimeout(srNext, 1200); return; }
  srShowing = true;
  srShow(srQueue.shift());
}
function srShow(m) {
  const box = document.createElement('div');
  box.className = 'sr-celebrate';
  box.setAttribute('role', 'dialog');
  const inner = document.createElement('div');
  inner.className = 'sr-box';
  const medal = document.createElement('div');
  medal.className = 'sr-medal ' + srTier(m.n);
  medal.innerHTML = '<span class="sr-ribbon sr-ribbon-l"></span><span class="sr-ribbon sr-ribbon-r"></span><span class="sr-disc"><span class="sr-shine"></span><span class="sr-ico"></span><span class="sr-num"></span></span>';
  medal.querySelector('.sr-ico').textContent = m.icon;
  medal.querySelector('.sr-num').textContent = String(m.n);
  const title = document.createElement('div');
  title.className = 'font-head text-2xl mt-3';
  title.textContent = tk('sr.medalTitle', { days: srDaysText(m.n) });
  const sub = document.createElement('div');
  sub.className = 'text-sm text-ink/60 mt-1';
  sub.textContent = m.label;
  const next = document.createElement('div');
  next.className = 'sr-next';
  next.textContent = tk('sr.next', { days: srDaysText(srNextMedal(m.n)) });
  inner.append(medal, title, sub, next);
  box.appendChild(inner);
  const dismiss = () => {
    if (!box.isConnected) return;
    box.classList.add('out');
    setTimeout(() => { box.remove(); srShowing = false; srNext(); }, 260);
  };
  box.addEventListener('click', dismiss);
  document.body.appendChild(box);
  setTimeout(dismiss, 5200);
  if (navigator.vibrate) { try { navigator.vibrate([40, 70, 40, 70, 120]); } catch (e) { /* ignore */ } }
  try { if (typeof kidConfettiRain === 'function') kidConfettiRain(); } catch (e) { /* no confetti */ }
  try { if (typeof kidPlaySound === 'function') kidPlaySound('win'); } catch (e) { /* no sound */ }
}
// bronze up to 7 days, silver up to 100, gold up to 300, then the year medal and diamond
function srTier(n) {
  if (n <= 7) return 'sr-bronze';
  if (n <= 100) return 'sr-silver';
  if (n <= 300) return 'sr-gold';
  if (n === 365) return 'sr-year';
  return 'sr-diamond';
}

/* ---------- Settings card (Settings → Look → Streaks & medals) ---------- */
function srRenderSettings() {
  const box = document.getElementById('srSettingsBox');
  if (!box) return;
  const card = document.getElementById('settingsStreakAccordion');
  const guest = typeof isCurrentUserGuest === 'function' && isCurrentUserGuest();
  if (card) card.classList.toggle('hidden', guest || !(typeof currentUser === 'function' && currentUser()));
  box.textContent = '';
  const intro = document.createElement('p');
  intro.className = 'text-xs text-ink/50 mb-3';
  intro.textContent = tk('sr.intro');
  box.appendChild(intro);
  // one row per area (several kids: one row "routines" with the best run)
  const areas = {};
  srSources().forEach(s => {
    const a = areas[s.area] || (areas[s.area] = { area: s.area, icon: s.icon, label: s.areaLabel || s.label, cur: 0, best: 0 });
    a.cur = Math.max(a.cur, srCurrent(s.id));
    a.best = Math.max(a.best, (srState[s.id] || {}).b || 0);
  });
  const list = Object.values(areas);
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'text-sm text-ink/50';
    p.textContent = tk('sr.none');
    box.appendChild(p);
    return;
  }
  list.forEach(a => {
    const row = document.createElement('label');
    row.className = 'sr-row';
    const ico = document.createElement('span');
    ico.className = 'sr-row-ico';
    ico.textContent = String(a.icon || '🏅');
    const txt = document.createElement('span');
    txt.className = 'sr-row-txt';
    const name = document.createElement('span');
    name.className = 'sr-row-name';
    name.textContent = String(a.label || '');
    const info = document.createElement('small');
    info.textContent = a.cur ? tk('sr.current', { days: srDaysText(a.cur) }) : tk('sr.noRun');
    if (a.best) info.textContent += ' · ' + tk('sr.best', { days: srDaysText(a.best) });
    txt.append(name, info);
    const medals = document.createElement('span');
    medals.className = 'sr-row-medals';
    srMedalsUpTo(a.best).slice(-4).forEach(t => {
      const mm = document.createElement('span');
      mm.className = 'sr-mini ' + srTier(t);
      mm.textContent = String(t);
      medals.appendChild(mm);
    });
    const sw = document.createElement('input');
    sw.type = 'checkbox';
    sw.className = 'sr-switch';
    sw.checked = srAreaOn(a.area);
    sw.setAttribute('aria-label', String(a.label || ''));
    sw.addEventListener('change', () => {
      srOff = srOff.filter(x => x !== a.area);
      if (!sw.checked) srOff.push(a.area);
      srSave();
    });
    row.append(ico, txt, medals, sw);
    box.appendChild(row);
  });
}

/* ---------- Start ---------- */
window.pinnStreak = { check: () => srCheckSoon(600), medals: srMedalsUpTo };
document.addEventListener('visibilitychange', () => { if (!document.hidden) srCheckSoon(1200); });

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('streaks');
