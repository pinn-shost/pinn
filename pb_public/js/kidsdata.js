/* pinn. – Kids: data model, effects and the core side of the kids' page (js/kidsdata.js, since 1.177.0)
   Classic script, no build step: shares the global scope with the other files in js/ (load order: src/frame.html).
   Since 1.177.0 the kids' page itself, the routine editor and stars & rewards are the add-on "kids"
   (addons/kinder: js/kinderseite.js, js/kinderroutine.js, js/sterne.js). What stays here belongs to the core:
   - the data model of the members (m.kid, m.kidDone, m.kidStarLog, m.kidsOnly) – the core loads and saves it, and
     "kids' page only" profiles and the child lock (security) depend on it: KID_* constants, normalizeKidConfig,
     normalizeKidStars, the times of day, the star balance,
   - sound and confetti (tasks, birthdays and the kids' page use them), the delayed push after ticking off,
   - thin core functions with the old names that the core and published add-ons call: openKidPage, renderKidPage,
     initMemberKidSection – they ask the add-on (paCall('kids.*')),
   - the gate for "kids' page only" profiles: without the add-on (switched off or still loading) such a profile sees a
     full-screen notice instead of the app.
   Pocket money stays part of Finance (js/savings.js, js/funds.js). */

/* ---------- Data model (m.kid, m.kidDone) ----------
   - m.kid = { enabled, showAllowance, sunset, times: { morning, midday, afternoon, evening, night }, tasks: [{ id, emoji, title, period, stars }],
     stars: { on, bonus, rewards } }
     English keys since 2.0.0 (stage F2c; until then sonne and times { morgens, mittags, nachmittags, abends, nacht } – read as
     well and kept readable as hidden getters for an add-on "kids" not adapted to 2.0). The period VALUES of the tasks are
     English since 2.0.4 ('allday', 'morning', 'midday', 'afternoon', 'evening'; 'night' = no tasks); the former ones
     ('ganztags', 'morgens' …, pinn-vocab.js kidPeriod) are read as well (schema step 12 rewrites the stored ones).
   - m.kidDone = { <task ID>: 'YYYY-MM-DD' } - done only counts if the date is today.
   - m.kidStarLog / m.kidStarBase { n, until } (until 2.0.0 { n, bis }) - see normalizeKidStars and the add-on (js/sterne.js). */

const KID_PERIODS = [
  { id: 'morning', get label() { return tk('kid.morning'); }, icon: '🌅' },
  { id: 'midday', get label() { return tk('kid.midday'); }, icon: '☀️' },
  { id: 'afternoon', get label() { return tk('kid.afternoon'); }, icon: '🌤️' },
  { id: 'evening', get label() { return tk('kid.evening'); }, icon: '🌙' },
];
const KID_TASK_GROUPS = [{ id: 'allday', get label() { return tk('kid.allDay'); }, icon: '⭐' }, ...KID_PERIODS];
const KID_TIME_KEYS = ['morning', 'midday', 'afternoon', 'evening', 'night'];
// Former keys of the start times in m.kid.times (until 2.0.0) -> key now; the period values of the tasks have the same English names
const KID_PERIOD_TIME = { morgens: 'morning', mittags: 'midday', nachmittags: 'afternoon', abends: 'evening', nacht: 'night' };
// a period value of a task (English or former) -> English
function kidPeriodOf(v) { return PINN_VOCAB.value('kidPeriod', String(v || '')); }
// The former keys of the start times as hidden getters (add-on "kids" not adapted to 2.0 reads times.morgens …)
function kidFormerTimeKeys(o) {
  Object.keys(KID_PERIOD_TIME).forEach(f => {
    if (Object.prototype.hasOwnProperty.call(o, f)) return;
    try { Object.defineProperty(o, f, { configurable: true, enumerable: false, get() { return this[KID_PERIOD_TIME[f]]; }, set(v) { this[KID_PERIOD_TIME[f]] = v; } }); } catch (e) { /* frozen */ }
  });
  return o;
}
const KID_TIME_LABELS = kidFormerTimeKeys({
  get morning() { return tk('kid.morningFrom'); }, get midday() { return tk('kid.middayFrom'); }, get afternoon() { return tk('kid.afternoonFrom'); },
  get evening() { return tk('kid.eveningFrom'); }, get night() { return tk('kid.bedtimeFrom'); },
});
const KID_DEFAULT_TIMES = kidFormerTimeKeys({ morning: '05:00', midday: '11:00', afternoon: '14:00', evening: '17:30', night: '21:00' });
const LS_KID_SOUND = 'pinn.kidSound';
// Kids page setting in the open member popup. Every assignment is normalised (English keys): the add-on "kids" not
// adapted to 2.0 assigns { ...pendingKidConfig, times, tasks, sonne } with the former key "sonne".
let kidPendingConfig = null;
Object.defineProperty(window, 'pendingKidConfig', {
  configurable: true,
  get() { return kidPendingConfig; },
  set(v) { kidPendingConfig = v && typeof v === 'object' ? normalizeKidConfig(v) : null; },
});
let kidPageMemberId = null;    // Member whose kids page is currently open
let kidAudioCtx = null;
function kidAttr(s) { return escapeHtml(s).replace(/"/g, '&quot;'); }
function kidUid() { return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function kidToMin(hhmm) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return null;
  const h = Number(match[1]), m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}
function kidDefaultTasks() {
  return [
    ['morning', '🪥', tk('kid.brushTeeth')],
    ['morning', '💧', tk('kid.washFace')],
    ['morning', '👕', tk('kid.getDressed')],
    ['morning', '💇‍♀️', tk('kid.combHair')],
    ['morning', '🥣', tk('kid.haveBreakfast')],
    ['midday', '🧼', tk('kid.washHands')],
    ['midday', '🍽️', tk('meal.type.lunchLong')],
    ['afternoon', '🧸', tk('kid.tidyUpToys')],
    ['afternoon', '🍎', tk('kid.eatFruit')],
    ['evening', '🍽️', tk('meal.type.dinnerLong')],
    ['evening', '🛁', tk('kid.wash')],
    ['evening', '🪥', tk('kid.brushTeeth')],
    ['evening', '👚', tk('kid.putPyjamas')],
    ['evening', '📖', tk('kid.bedtimeStory')],
    ['evening', '🛏️', tk('kid.goBed')],
  ].map(([period, emoji, title]) => ({ id: kidUid(), emoji, title, period }));
}
function normalizeKidConfig(kid) {
  const k = (kid && typeof kid === 'object') ? kid : {};
  const times = kidFormerTimeKeys({ ...KID_DEFAULT_TIMES });
  const own = (o, key) => !!o && Object.prototype.propertyIsEnumerable.call(o, key);
  Object.keys(KID_PERIOD_TIME).forEach(f => {
    const key = KID_PERIOD_TIME[f];
    // a former key was written by the add-on "kids" (not adapted to 2.0) – it is the newer one
    const v = own(k.times, f) ? k.times[f] : (k.times ? k.times[key] : undefined);
    if (kidToMin(v) !== null) times[key] = v;
  });
  const valid = new Set(KID_TASK_GROUPS.map(g => g.id));
  const tasks = Array.isArray(k.tasks)
    ? k.tasks.filter(t => t && t.id && t.title).map(t => ({
        id: String(t.id), emoji: t.emoji || '⭐', title: String(t.title), period: valid.has(kidPeriodOf(t.period)) ? kidPeriodOf(t.period) : 'allday',
        stars: Math.max(1, Math.min(3, Number(t.stars) || 1)),
      }))
    : [];
  const out = { enabled: !!k.enabled, showAllowance: !!k.showAllowance, sunset: !!(own(k, 'sonne') ? k.sonne : k.sunset), times, tasks, stars: normalizeKidStars(k.stars) };
  // former name for the add-on "kids" not adapted to 2.0 (reads cfg.sonne)
  try { Object.defineProperty(out, 'sonne', { configurable: true, enumerable: false, get() { return this.sunset; }, set(v) { this.sunset = v; } }); } catch (e) { /* frozen */ }
  return out;
}
// Times of day for today: „Abends“ optionally already from sunset (Home), if that is earlier
function kidMinToTime(min) { return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
function kidEffectiveTimes(cfg, now) {
  const times = kidFormerTimeKeys({ ...cfg.times });
  if (!cfg.sunset) return times;
  const st = homeSunTimes(now || new Date());
  if (!st || !st.sunset) return times;
  const setMin = st.sunset.getHours() * 60 + st.sunset.getMinutes();
  const latest = kidToMin(times.evening), earliest = kidToMin(times.afternoon) + 15;
  if (latest !== null && earliest !== null && setMin < latest) times.evening = kidMinToTime(Math.max(earliest, setMin));
  return times;
}
function isKidPageEnabled(m) { return !!(m && m.kid && m.kid.enabled); }
function kidCurrentPeriod(cfg, now) {
  const t = now.getHours() * 60 + now.getMinutes();
  const times = kidEffectiveTimes(cfg, now);
  const at = period => kidToMin(times[period]);
  if (t < at('morning') || t >= at('night')) return 'night';
  if (t >= at('evening')) return 'evening';
  if (t >= at('afternoon')) return 'afternoon';
  if (t >= at('midday')) return 'midday';
  return 'morning';
}
function kidTasksForPeriod(cfg, period) {
  const p = kidPeriodOf(period);
  if (p === 'night') return [];
  return cfg.tasks.filter(t => kidPeriodOf(t.period) === 'allday' || kidPeriodOf(t.period) === p);
}
function kidIsDone(m, taskId, today) { return !!(m.kidDone && m.kidDone[taskId] === today); }

/* ---------- Stars (model only; the shop and the editor are part of the add-on) ---------- */
// IDs English since 2.0.0 (stage F2b; former geld/medien/wunsch, pinn-vocab.js rewardType). The star log: k 'exchange'
// (former 'tausch'), s 'open' / 'ok' / 'declined' (former 'offen' / 'nein') – an add-on not adapted to 2.0 may still
// write the former values, so the checks below accept both
const KID_REWARD_TYPES = [
  { id: 'money', label: tk('depot.pocketMoney'), icon: '💶' },
  { id: 'screen', label: tk('stars.screenTime'), icon: '📺' },
  { id: 'wish', label: tk('stars.wish'), icon: '🎁' },
];
function kidStarIs(e, field, kind, value) { return !!e && PINN_VOCAB.value(kind, e[field]) === value; }
function normalizeKidStars(s) {
  const x = (s && typeof s === 'object') ? s : {};
  const types = new Set(KID_REWARD_TYPES.map(t => t.id));
  const rewards = Array.isArray(x.rewards) ? x.rewards.filter(r => r && r.id && r.title).map(r => ({
    id: String(r.id),
    emoji: r.emoji || '🎁',
    title: String(r.title).slice(0, 60),
    type: types.has(PINN_VOCAB.value('rewardType', r.type)) ? PINN_VOCAB.value('rewardType', r.type) : 'wish',
    value: Math.max(0, Math.min(100000, Number(r.value) || 0)),
    cost: Math.max(1, Math.min(9999, Math.round(Number(r.cost) || 1))),
  })) : [];
  return { on: !!x.on, bonus: Math.max(0, Math.min(5, Math.round(Number(x.bonus) || 0))), rewards };
}
function kidStarsOn(m) { return !!(m && m.kid && m.kid.enabled && m.kid.stars && m.kid.stars.on); }
function kidStarLog(m) { return Array.isArray(m && m.kidStarLog) ? m.kidStarLog.filter(e => e && e.id) : []; }
function kidStarBalance(m) {
  const base = (m && m.kidStarBase && Number(m.kidStarBase.n)) || 0;
  return base + kidStarLog(m).reduce((s, e) => s + (kidStarIs(e, 's', 'starState', 'declined') ? 0 : (Number(e.n) || 0)), 0);
}
function kidStarPending(m) { return kidStarLog(m).filter(e => kidStarIs(e, 'k', 'starKind', 'exchange') && kidStarIs(e, 's', 'starState', 'open')); }

/* ---------- Sound and confetti (also used by tasks and birthdays) ---------- */
function kidSoundOn() {
  try { return localStorage.getItem(LS_KID_SOUND) !== 'off'; } catch (e) { return true; }
}
function kidPlaySound(kind) {
  if (!kidSoundOn()) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!kidAudioCtx) kidAudioCtx = new AC();
    const ctx = kidAudioCtx;
    if (ctx.state === 'suspended') ctx.resume();
    const notes = kind === 'win' ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : kind === 'undo' ? [392, 311.13]
      : [659.25, 987.77];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + i * (kind === 'win' ? 0.11 : 0.09);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.35);
    });
  } catch (e) { /* continue without sound */ }
}
function kidConfettiBurst(x, y, count) {
  const bits = ['⭐', '✨', '🎉', '💛', '🌟', '🎈', '💚', '💜'];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span');
    el.className = 'kid-confetti';
    el.textContent = bits[i % bits.length];
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    document.body.appendChild(el);
    const angle = Math.random() * Math.PI * 2;
    const dist = 70 + Math.random() * 120;
    const dx = Math.cos(angle) * dist, dy = Math.sin(angle) * dist - 50;
    const rot = (Math.random() - 0.5) * 540;
    if (!el.animate) { setTimeout(() => el.remove(), 50); continue; }
    const anim = el.animate([
      { transform: 'translate(0, 0) scale(.3) rotate(0deg)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(1.15) rotate(${rot}deg)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${dx * 1.1}px, ${dy + 90}px) scale(.8) rotate(${rot * 1.4}deg)`, opacity: 0 },
    ], { duration: 950 + Math.random() * 450, easing: 'cubic-bezier(.2,.7,.3,1)' });
    anim.onfinish = () => el.remove();
  }
}
function kidConfettiRain() {
  const bits = ['🎉', '⭐', '🎈', '🌟', '💖', '🏆', '✨', '🎊'];
  const w = window.innerWidth, h = window.innerHeight;
  for (let i = 0; i < 46; i++) {
    const el = document.createElement('span');
    el.className = 'kid-confetti';
    el.textContent = bits[i % bits.length];
    el.style.left = (Math.random() * w) + 'px';
    el.style.top = '-30px';
    el.style.fontSize = (20 + Math.random() * 18) + 'px';
    document.body.appendChild(el);
    if (!el.animate) { setTimeout(() => el.remove(), 50); continue; }
    const drift = (Math.random() - 0.5) * 160;
    const anim = el.animate([
      { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
      { transform: `translate(${drift}px, ${h + 80}px) rotate(${(Math.random() - 0.5) * 720}deg)`, opacity: 0.9 },
    ], { duration: 2200 + Math.random() * 1600, delay: Math.random() * 700, easing: 'cubic-bezier(.3,.2,.6,1)', fill: 'backwards' });
    anim.onfinish = () => el.remove();
  }
}
// The server only sends done notifications 10 seconds after checking off. Afterwards the app
// asks once so they go out on time (otherwise after one minute at the latest via the schedule).
var delayedPushTimer = null;
function scheduleDelayedPush() {
  clearTimeout(delayedPushTimer);
  delayedPushTimer = setTimeout(() => {
    delayedPushTimer = null;
    apiFetch('/api/pinn/push/due', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    }).catch(() => { /* the schedule catches up */ });
  }, 10500);
}

/* ---------- Core side of the add-on "kids" (since 1.177.0) ---------- */
// The add-on is there and switched on (it provides the kids' page)
function kidsAddonOn() { try { return paHas('kids.open'); } catch (e) { return false; } }
// The kids' page of this member can be opened right now (switched on for the member and the add-on is there).
// isKidPageEnabled stays the data rule (child lock, "kids' page only", pocket money, contracts use it).
function kidPageAvailable(m) { return isKidPageEnabled(m) && kidsAddonOn(); }
// Old names the core and published add-ons call (schule: renderKidPage) - they ask the add-on
// Since 1.191.0: an add-on can take over the kids' page of a member (the nursery view of the add-on "Baby" for a member that is linked
// to a baby - also while the add-on "kids" is off). Services: kidpage.has(id), kidpage.open(id), kidpage.keepOpen(), kidpage.label(id).
// Without such an add-on paCall gives nothing back and everything stays as before.
function kidPageAddonTakes(memberId) {
  try { return !!memberId && typeof paCall === 'function' && paCall('kidpage.has', memberId) === true; } catch (e) { return false; }
}
function openKidPage(memberId) {
  if (kidPageAddonTakes(memberId)) { try { paCall('kidpage.open', memberId); } catch (e) { /* the add-on only breaks itself */ } kidGateUpdate(); return; }
  if (kidsAddonOn()) { paCall('kids.open', memberId); kidGateUpdate(); return; }
  kidGateUpdate();
}
function renderKidPage() {
  if (kidsAddonOn()) paCall('kids.render');
  kidGateUpdate();
}
// Section "Kids' page" of the member popup: the core keeps the setting being edited (pendingKidConfig, saved by
// js/member.js); the add-on draws and wires the section (data-addon-only="kids" hides it without the add-on)
function initMemberKidSection(existing) {
  pendingKidConfig = normalizeKidConfig(existing && existing.kid);
  paCall('kids.memberSection', existing);
}

/* ---------- Gate for "kids' page only" profiles ----------
   Such a profile must never see the app itself. Until the add-on has opened the kids' page (it loads after the page,
   or it is switched off) a full-screen notice covers everything; the server limits these profiles anyway
   (pb_hooks/pinn-kidsguard.js). An admin can switch the child to "Child" under Settings → Family members. */
let kidGateTimer = null;
function kidGateNeeded() {
  try { if (typeof paCall === 'function' && paCall('kidpage.keepOpen') === true) return false; } catch (e) { /* add-on faulty: normal rule */ }   // the nursery view is open
  try { return !kidPageMemberId && (isDashboardKidSession() || kidsOnlyActive()); } catch (e) { return false; }
}
function kidGateUpdate() {
  clearTimeout(kidGateTimer);
  let el = document.getElementById('kidGate');
  if (!kidGateNeeded()) { if (el) el.remove(); return; }
  // the add-on is there (the family data is still loading) or still on its way: "loading", otherwise "switched off"
  const waiting = kidsAddonOn() || (!!(window.pinnAddon && window.pinnAddon.isOn('kids')) && typeof paAwaiting === 'function' && paAwaiting());
  if (!el) {
    el = document.createElement('div');
    el.id = 'kidGate';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
  }
  const dash = isDashboardSession();
  const btn = dash ? ['🏠', tk('dashboard.backToProfiles')] : ['🚪', tk('common.logOut')];
  el.innerHTML = `<div class="kid-gate-box">
      <div class="kid-gate-icon">${waiting ? '⏳' : '⭐'}</div>
      <div class="kid-gate-title">${escapeHtml(tk(waiting ? 'kid.gate.loading' : 'kid.gate.off'))}</div>
      ${waiting ? '' : `<div class="kid-gate-sub">${escapeHtml(tk('kid.gate.ask'))}</div>`}
      <button type="button" class="kid-gate-btn" data-kid-gate-leave aria-label="${kidAttr(btn[1])}">${btn[0]} <span>${escapeHtml(btn[1])}</span></button>
    </div>`;
  el.querySelector('[data-kid-gate-leave]').addEventListener('click', () => {
    if (isDashboardSession()) { returnToDashboard(); return; }
    if (confirm(tk('kid.logOutQ'))) logout();
  });
  // still loading: look again shortly (the add-on opens the page itself in its ready())
  if (waiting) kidGateTimer = setTimeout(() => { if (kidsAddonOn()) openDashboardKidPageIfNeeded(); else kidGateUpdate(); }, 1500);
  // switched off (or not installed yet, e.g. right after an update): ask the server again every minute – once the add-on is there,
  // it loads, registers and opens the kids' page itself (ready)
  else kidGateTimer = setTimeout(() => { try { if (typeof paFetch === 'function') paFetch(); } catch (e) { /* offline */ } kidGateUpdate(); }, 60000);
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('kidsdata');
