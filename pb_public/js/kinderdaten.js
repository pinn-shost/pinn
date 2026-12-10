/* pinn. – Kids: data model, effects and the core side of the kids' page (js/kinderdaten.js, since 1.177.0)
   Classic script, no build step: shares the global scope with the other files in js/ (load order: src/rahmen.html).
   Since 1.177.0 the kids' page itself, the routine editor and stars & rewards are the add-on "kinder"
   (addons/kinder: js/kinderseite.js, js/kinderroutine.js, js/sterne.js). What stays here belongs to the core:
   - the data model of the members (m.kid, m.kidDone, m.kidStarLog, m.kidsOnly) – the core loads and saves it, and
     "kids' page only" profiles and the child lock (security) depend on it: KID_* constants, normalizeKidConfig,
     normalizeKidStars, the times of day, the star balance,
   - sound and confetti (tasks, birthdays and the kids' page use them), the delayed push after ticking off,
   - thin core functions with the old names that the core and published add-ons call: openKidPage, renderKidPage,
     initMemberKidSection – they ask the add-on (paCall('kids.*')),
   - the gate for "kids' page only" profiles: without the add-on (switched off or still loading) such a profile sees a
     full-screen notice instead of the app.
   Pocket money stays part of Finance (js/sparen.js, js/kassen.js). */

/* ---------- Data model (m.kid, m.kidDone) ----------
   - m.kid = { enabled, showAllowance, sonne, times: { morgens, mittags, nachmittags, abends, nacht }, tasks: [{ id, emoji, title, period, stars }],
     stars: { on, bonus, rewards } }
   - m.kidDone = { <task ID>: 'YYYY-MM-DD' } - done only counts if the date is today.
   - m.kidStarLog / m.kidStarBase - see normalizeKidStars and the add-on (js/sterne.js). */

const KID_PERIODS = [
  { id: 'morgens', get label() { return tk('kid.morning'); }, icon: '🌅' },
  { id: 'mittags', get label() { return tk('kid.midday'); }, icon: '☀️' },
  { id: 'nachmittags', get label() { return tk('kid.afternoon'); }, icon: '🌤️' },
  { id: 'abends', get label() { return tk('kid.evening'); }, icon: '🌙' },
];
const KID_TASK_GROUPS = [{ id: 'ganztags', get label() { return tk('kid.allDay'); }, icon: '⭐' }, ...KID_PERIODS];
const KID_TIME_KEYS = ['morgens', 'mittags', 'nachmittags', 'abends', 'nacht'];
const KID_TIME_LABELS = {
  get morgens() { return tk('kid.morningFrom'); }, get mittags() { return tk('kid.middayFrom'); }, get nachmittags() { return tk('kid.afternoonFrom'); },
  get abends() { return tk('kid.eveningFrom'); }, get nacht() { return tk('kid.bedtimeFrom'); },
};
const KID_DEFAULT_TIMES = { morgens: '05:00', mittags: '11:00', nachmittags: '14:00', abends: '17:30', nacht: '21:00' };
const LS_KID_SOUND = 'pinn.kidSound';
let pendingKidConfig = null;   // Kids page setting in the open member popup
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
    ['morgens', '🪥', tk('kid.brushTeeth')],
    ['morgens', '💧', tk('kid.washFace')],
    ['morgens', '👕', tk('kid.getDressed')],
    ['morgens', '💇‍♀️', tk('kid.combHair')],
    ['morgens', '🥣', tk('kid.haveBreakfast')],
    ['mittags', '🧼', tk('kid.washHands')],
    ['mittags', '🍽️', tk('meal.type.lunchLong')],
    ['nachmittags', '🧸', tk('kid.tidyUpToys')],
    ['nachmittags', '🍎', tk('kid.eatFruit')],
    ['abends', '🍽️', tk('meal.type.dinnerLong')],
    ['abends', '🛁', tk('kid.wash')],
    ['abends', '🪥', tk('kid.brushTeeth')],
    ['abends', '👚', tk('kid.putPyjamas')],
    ['abends', '📖', tk('kid.bedtimeStory')],
    ['abends', '🛏️', tk('kid.goBed')],
  ].map(([period, emoji, title]) => ({ id: kidUid(), emoji, title, period }));
}
function normalizeKidConfig(kid) {
  const k = (kid && typeof kid === 'object') ? kid : {};
  const times = { ...KID_DEFAULT_TIMES };
  KID_TIME_KEYS.forEach(key => {
    if (k.times && kidToMin(k.times[key]) !== null) times[key] = k.times[key];
  });
  const valid = new Set(KID_TASK_GROUPS.map(g => g.id));
  const tasks = Array.isArray(k.tasks)
    ? k.tasks.filter(t => t && t.id && t.title).map(t => ({
        id: String(t.id), emoji: t.emoji || '⭐', title: String(t.title), period: valid.has(t.period) ? t.period : 'ganztags',
        stars: Math.max(1, Math.min(3, Number(t.stars) || 1)),
      }))
    : [];
  return { enabled: !!k.enabled, showAllowance: !!k.showAllowance, sonne: !!k.sonne, times, tasks, stars: normalizeKidStars(k.stars) };
}
// Times of day for today: „Abends“ optionally already from sunset (Home), if that is earlier
function kidMinToTime(min) { return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
function kidEffectiveTimes(cfg, now) {
  const times = { ...cfg.times };
  if (!cfg.sonne) return times;
  const st = homeSunTimes(now || new Date());
  if (!st || !st.unter) return times;
  const setMin = st.unter.getHours() * 60 + st.unter.getMinutes();
  const latest = kidToMin(times.abends), earliest = kidToMin(times.nachmittags) + 15;
  if (latest !== null && earliest !== null && setMin < latest) times.abends = kidMinToTime(Math.max(earliest, setMin));
  return times;
}
function isKidPageEnabled(m) { return !!(m && m.kid && m.kid.enabled); }
function kidCurrentPeriod(cfg, now) {
  const t = now.getHours() * 60 + now.getMinutes();
  const times = kidEffectiveTimes(cfg, now);
  const at = key => kidToMin(times[key]);
  if (t < at('morgens') || t >= at('nacht')) return 'nacht';
  if (t >= at('abends')) return 'abends';
  if (t >= at('nachmittags')) return 'nachmittags';
  if (t >= at('mittags')) return 'mittags';
  return 'morgens';
}
function kidTasksForPeriod(cfg, period) {
  if (period === 'nacht') return [];
  return cfg.tasks.filter(t => t.period === 'ganztags' || t.period === period);
}
function kidIsDone(m, taskId, today) { return !!(m.kidDone && m.kidDone[taskId] === today); }

/* ---------- Stars (model only; the shop and the editor are part of the add-on) ---------- */
const KID_REWARD_TYPES = [
  { id: 'geld', label: tk('depot.pocketMoney'), icon: '💶' },
  { id: 'medien', label: tk('stars.screenTime'), icon: '📺' },
  { id: 'wunsch', label: tk('stars.wish'), icon: '🎁' },
];
function normalizeKidStars(s) {
  const x = (s && typeof s === 'object') ? s : {};
  const types = new Set(KID_REWARD_TYPES.map(t => t.id));
  const rewards = Array.isArray(x.rewards) ? x.rewards.filter(r => r && r.id && r.title).map(r => ({
    id: String(r.id),
    emoji: r.emoji || '🎁',
    title: String(r.title).slice(0, 60),
    type: types.has(r.type) ? r.type : 'wunsch',
    value: Math.max(0, Math.min(100000, Number(r.value) || 0)),
    cost: Math.max(1, Math.min(9999, Math.round(Number(r.cost) || 1))),
  })) : [];
  return { on: !!x.on, bonus: Math.max(0, Math.min(5, Math.round(Number(x.bonus) || 0))), rewards };
}
function kidStarsOn(m) { return !!(m && m.kid && m.kid.enabled && m.kid.stars && m.kid.stars.on); }
function kidStarLog(m) { return Array.isArray(m && m.kidStarLog) ? m.kidStarLog.filter(e => e && e.id) : []; }
function kidStarBalance(m) {
  const base = (m && m.kidStarBase && Number(m.kidStarBase.n)) || 0;
  return base + kidStarLog(m).reduce((s, e) => s + (e.s === 'nein' ? 0 : (Number(e.n) || 0)), 0);
}
function kidStarPending(m) { return kidStarLog(m).filter(e => e.k === 'tausch' && e.s === 'offen'); }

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
    apiFetch('/api/pinn/push/faellige', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    }).catch(() => { /* the schedule catches up */ });
  }, 10500);
}

/* ---------- Core side of the add-on "kinder" (since 1.177.0) ---------- */
// The add-on is there and switched on (it provides the kids' page)
function kidsAddonOn() { try { return paHas('kids.open'); } catch (e) { return false; } }
// The kids' page of this member can be opened right now (switched on for the member and the add-on is there).
// isKidPageEnabled stays the data rule (child lock, "kids' page only", pocket money, contracts use it).
function kidPageAvailable(m) { return isKidPageEnabled(m) && kidsAddonOn(); }
// Old names the core and published add-ons call (schule: renderKidPage) - they ask the add-on
// Since 1.191.0: an add-on can take over the kids' page of a member (the nursery view of the add-on "Baby" for a member that is linked
// to a baby - also while the add-on "kinder" is off). Services: kidpage.has(id), kidpage.open(id), kidpage.keepOpen(), kidpage.label(id).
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
// js/mitglied.js); the add-on draws and wires the section (data-addon-only="kinder" hides it without the add-on)
function initMemberKidSection(existing) {
  pendingKidConfig = normalizeKidConfig(existing && existing.kid);
  paCall('kids.memberSection', existing);
}

/* ---------- Gate for "kids' page only" profiles ----------
   Such a profile must never see the app itself. Until the add-on has opened the kids' page (it loads after the page,
   or it is switched off) a full-screen notice covers everything; the server limits these profiles anyway
   (pb_hooks/pinn-kinderschutz.js). An admin can switch the child to "Child" under Settings → Family members. */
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
  const waiting = kidsAddonOn() || (!!(window.pinnAddon && window.pinnAddon.isOn('kinder')) && typeof paAwaiting === 'function' && paAwaiting());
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
(window.PINN_PARTS = window.PINN_PARTS || []).push('kinderdaten');
