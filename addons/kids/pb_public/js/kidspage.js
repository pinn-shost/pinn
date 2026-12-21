/* pinn. add-on "kids" – the kids' page (js/kidspage.js; until add-on 2.0.0 js/kinderseite.js of the add-on "kinder")
   Until pinn. 1.176 part of the core; since pinn. 1.177.0 an add-on (addons/kids).
   Classic script, loaded by pinn. (js/extensions.js) after the page in the order of addon.json: this file first (it creates the
   popups and the page, the other two files wire them), then js/kidsroutine.js and js/stars.js.
   Contents: the popups and the full-screen page (KID_HTML), the page itself (renderKidPage → kidRenderPage, celebration, kidToggleTask,
   kidTick, openKidPage → kidOpenPage, closeKidPage and their listeners) and the registration with pinn. at the end of the file.
   What stays in pinn. (js/kidsdata.js): the data model (KID_* constants, normalizeKidConfig, normalizeKidStars, times of day,
   star balance), sound and confetti, kidPageMemberId, pendingKidConfig, the gate for "kids' page only" profiles and the core
   functions openKidPage / renderKidPage / initMemberKidSection, which ask this add-on (providers "kids.*", see COMPATIBILITY.md).
   Pocket money stays part of Finance in pinn. (kidAllowanceHtml in js/funds.js). */

// The popups and the page (until pinn. 1.176 a part of index.html of the core)
const KID_HTML = `<!-- Kids page: edit tasks and times of day -->
<div id="kidRoutineModal" class="hidden fixed inset-0 bg-ink/30 backdrop-blur-sm z-[210] grid place-items-center p-6">
  <div class="bg-white rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto fade-in">
    <h3 data-tk="famTile.kidsPage" id="kidRoutineTitle" class="font-head text-lg mb-1">Kids' page</h3>
    <p data-tk="kid.eachTaskOnlyAppears" class="text-xs text-ink/50 mb-4">Each task only appears at its time of day – e.g. no pyjamas in the morning, no breakfast in the evening. “All day” always appears. At midnight the day starts over.</p>

    <p data-tk="kid.timesDay" class="text-xs uppercase tracking-wide text-ink/40 mb-2">Times of day</p>
    <div id="kidTimesGrid" class="grid grid-cols-2 gap-x-3 gap-y-2 mb-1"></div>
    <p data-tk="kid.fromBedtimeUntilMorning" class="text-[11px] text-ink/40 mb-3">From bedtime until morning the page only shows “Sleep well”.</p>
    <label class="kid-sun-opt"><input type="checkbox" id="kidSunEvening" /><span><span data-tk="kid.eveningAlreadyFromSunset">🌇 “Evening” already from sunset when it gets dark earlier</span><small id="kidSunHint"></small></span></label>

    <div id="kidTaskGroups" class="flex flex-col gap-5 mb-4"></div>

    <p id="kidRoutineStatus" class="text-xs text-red-500 mb-2"></p>
    <div class="flex items-center justify-between gap-2">
      <button data-tk="kid.loadSuggestions" type="button" id="kidRoutineDefaults" class="px-2 py-2 rounded-lg text-xs text-ink/50 hover:text-pine transition">Load suggestions</button>
      <div class="flex gap-2">
        <button data-tk="common.cancel" type="button" id="kidRoutineCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">Cancel</button>
        <button data-tk="common.apply" type="button" id="kidRoutineApply" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">Apply</button>
      </div>
    </div>
  </div>
</div>

<!-- Kids page: edit rewards for stars -->
<div id="kidRewardsModal" class="hidden fixed inset-0 bg-ink/30 backdrop-blur-sm z-[210] grid place-items-center p-6">
  <div class="bg-white rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto fade-in">
    <h3 data-tk="stars.rewards3" id="kidRewardsTitle" class="font-head text-lg mb-1">Rewards</h3>
    <p data-tk="kid.decideWhatCanHad" class="text-xs text-ink/50 mb-4">Decide what can be had for how many stars. When your child asks for something, you get a notification and confirm on the kids' page or under Finance → Pocket money. Pocket money rewards then go to the balance and are booked as an expense under “Kids”.</p>
    <label data-tk="kid.bonusStarsAllDone" class="block text-xs uppercase tracking-wide text-ink/40 mb-1" for="kidRewardsBonus">Bonus stars for “All done”</label>
    <select id="kidRewardsBonus" class="w-full rounded-lg border border-ink/15 px-3 py-2 text-sm bg-white mb-4">
      <option data-tk="common.none" value="0">None</option>
      <option value="1">1 ⭐</option>
      <option value="2">2 ⭐</option>
      <option value="3">3 ⭐</option>
      <option value="4">4 ⭐</option>
      <option value="5">5 ⭐</option>
    </select>
    <p data-tk="stars.rewards3" class="text-xs uppercase tracking-wide text-ink/40 mb-2">Rewards</p>
    <div id="kidRewardsList" class="flex flex-col gap-2 mb-2"></div>
    <button data-tk="kid.reward" type="button" id="kidRewardsAdd" class="text-xs text-pine font-medium px-2 py-1 rounded-lg hover:bg-ink/5 mb-3">+ Reward</button>
    <p data-tk="kid.howManyStarsTask" class="text-[11px] text-ink/40 mb-3">How many stars a task earns (1–3) is set under “Edit tasks &amp; times of day”.</p>
    <p id="kidRewardsStatus" class="text-xs text-red-500 mb-2"></p>
    <div class="flex items-center justify-between gap-2">
      <button data-tk="kid.loadSuggestions" type="button" id="kidRewardsDefaults" class="px-2 py-2 rounded-lg text-xs text-ink/50 hover:text-pine transition">Load suggestions</button>
      <div class="flex gap-2">
        <button data-tk="common.cancel" type="button" id="kidRewardsCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">Cancel</button>
        <button data-tk="common.apply" type="button" id="kidRewardsApply" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">Apply</button>
      </div>
    </div>
  </div>
</div>

<!-- Kids page (full screen) -->
<div data-tk-attr="aria-label:famTile.kidsPage" id="kidPage" class="hidden" role="dialog" aria-label="Kids' page">
  <div id="kidDeco" class="kid-deco"></div>
  <button data-tk-attr="aria-label:kid.closeKidsPage" type="button" id="kidPageClose" class="kid-topbtn left" aria-label="Close kids' page">✕</button>
  <button data-tk-attr="aria-label:kid.soundOff" type="button" id="kidPageSound" class="kid-topbtn right" aria-label="Sound on/off">🔊</button>
  <div id="kidContent" class="kid-inner"></div>
</div>`;
function kidEnsureDom() {
  if (document.getElementById('kidPage')) return;
  const tpl = document.createElement('template');
  tpl.innerHTML = KID_HTML;
  const els = Array.from(tpl.content.children);
  els.forEach(el => {
    document.body.appendChild(el);
    try { if (window.PINN_I18N && PINN_I18N.apply) PINN_I18N.apply(el); } catch (e) { /* texts follow with the next language change */ }
  });
}
kidEnsureDom();

/* ==========================================================
   Kids page
   ----------------------------------------------------------
   For family members with the kids page switched on, a tap on their picture in the
   family bar (appointments/overview and tasks) opens a colourful, child-friendly full-screen page with the
   tasks that are due right now. A tap checks a task off with an animation, tapping again
   removes the tick.
   Data (in the family record, so all devices see the same state):
   - m.kid = { enabled, showAllowance, sunset, times: { morning, midday, afternoon, evening, night }, tasks: [{ id, emoji, title, period, stars }] }
     showAllowance: show the pocket money (from Finance → Pocket money) on the kids page
     period: 'allday' | 'morning' | 'midday' | 'afternoon' | 'evening' (until 2.0.3 'ganztags' | 'morgens' …, read by pinn. as well)
   - m.kidDone = { <task ID>: 'YYYY-MM-DD' } - done only counts if the date is today.
     This way every day starts over automatically - without any schedule on the server.
   Before "Morning" and from bedtime on the page only shows a good-night view.
   ========================================================== */
const KID_CARD_COLORS = ['#FFD166', '#8FD3FF', '#FFA8CB', '#B8E986', '#CDB4FF', '#FFBE8F', '#7FE0D1', '#FFE38A'];
const KID_EMOJIS = ['🪥', '🦷', '🧼', '💧', '🚿', '🛁', '🧴', '💇‍♀️', '💇‍♂️', '🎀', '👕', '👗', '👖', '🧦', '👟', '🧥', '👚',
  '🥣', '🍞', '🥛', '🍎', '🍌', '🥕', '🍽️', '💊', '🎒', '📚', '✏️', '🎨', '🎵', '🧸', '🧩', '🚗', '🪀', '⚽', '🚲',
  '🧺', '🧹', '🌱', '🐶', '🐱', '🚽', '🙌', '🤗', '🛏️', '📖', '😴', '🌙', '⭐', '❤️'];

let kidEditTasks = [];         // Working copy in the edit popup
let kidEditTimes = {};
let kidEmojiOpenFor = null;
let kidPageStateKey = '';      // Date|time of day of the current display - if it changes, it is redrawn
let kidPageTimer = null;

/* ---------- The kids page itself ---------- */
function kidUpdateSoundButton() {
  document.getElementById('kidPageSound').textContent = kidSoundOn() ? '🔊' : '🔇';
}
function kidDecoHtml(period) {
  const sets = {
    morning: [['☀️', 7, 80, 64], ['☁️', 17, 2, 40], ['🌼', 90, 4, 30], ['🐦', 94, 84, 26]],
    midday: [['☀️', 5, 80, 68], ['☁️', 17, 2, 42], ['🦋', 92, 84, 28], ['🌷', 91, 4, 28]],
    afternoon: [['🌈', 6, 76, 60], ['☁️', 18, 2, 40], ['🌻', 91, 84, 34], ['🐝', 93, 6, 24]],
    evening: [['🌙', 6, 80, 56], ['✨', 16, 4, 24], ['⭐', 28, 90, 18], ['✨', 92, 6, 22], ['⭐', 94, 86, 20]],
    night: [['🌙', 8, 74, 72], ['⭐', 12, 8, 24], ['✨', 44, 4, 20], ['⭐', 50, 88, 18], ['✨', 78, 10, 22], ['⭐', 84, 80, 20]],
  };
  return (sets[period] || []).map(([e, top, left, size], i) =>
    `<span style="top:${top}%;left:${left}%;font-size:${size}px;animation-delay:${-i * 1.3}s">${e}</span>`).join('');
}
function kidAvatarHtml(m) {
  if (m.photo) return `<div class="kid-avatar"><img src="${kidAttr(m.photo)}" alt="" /></div>`;
  if (m.avatar) return `<div class="kid-avatar"><span class="kid-avatar-fill">${escapeHtml(m.avatar)}</span></div>`;
  const bg = (!m.color || m.color === 'transparent') ? '#9A9A92' : m.color;
  const initial = (m.name || '?').trim().charAt(0).toUpperCase() || '?';
  return `<div class="kid-avatar"><span class="kid-avatar-fill initial" style="background:${kidAttr(bg)}">${escapeHtml(initial)}</span></div>`;
}
function kidNextPeriodStart(cfg, period) {
  const order = ['morning', 'midday', 'afternoon', 'evening', 'night'];
  const next = order[order.indexOf(period) + 1];
  return next ? kidEffectiveTimes(cfg, new Date())[next] : '';
}
function kidRenderPage() {
  const page = document.getElementById('kidPage');
  const m = kidPageMemberId ? memberById(kidPageMemberId) : null;
  if (!m || !isKidPageEnabled(m)) { closeKidPage(); return; }
  if (kidShopView) setTimeout(kidRenderShop, 0); // redraw open rewards with the new balance
  const cfg = normalizeKidConfig(m.kid);
  const now = new Date();
  const today = isoDate(now);
  const period = kidCurrentPeriod(cfg, now);
  kidPageStateKey = today + '|' + period;
  page.className = 'kid-' + period;
  document.getElementById('kidDeco').innerHTML = kidDecoHtml(period);
  kidUpdateSoundButton();
  const name = escapeHtml(m.name || '');
  const content = document.getElementById('kidContent');

  if (period === 'night') {
    content.innerHTML = `<div class="kid-empty">
      ${kidAvatarHtml(m)}
      <div class="kid-hello">${tk('kid.sleepWell', { name })}</div>
      <div class="kid-sub">${tk('kid.continuesTomorrowMorning')}</div>
      <div class="kid-empty-emoji">😴</div>
      ${kidBankHtml(m)}
      ${kidAllowanceHtml(m)}
    </div>`;
    return;
  }

  const greetings = {
    morning: [tk('kid.goodMorning'), tk('kid.dueMorning')],
    midday: [tk('kid.hello'), tk('kid.next')],
    afternoon: [tk('kid.hello'), tk('kid.next2')],
    evening: [tk('kid.goodEvening'), tk('kid.bedtimeSoon')],
  };
  const [hello, sub] = greetings[period];
  const list = kidTasksForPeriod(cfg, period);

  if (!list.length) {
    const next = kidNextPeriodStart(cfg, period);
    content.innerHTML = `<div class="kid-empty">
      ${kidAvatarHtml(m)}
      <div class="kid-hello">${hello}, ${name}!</div>
      <div class="kid-sub">${tk('kid.nothingToDo')}${next && period !== 'evening' ? `<br>${tk('kid.continues', { next: escapeHtml(next) })}` : ''}</div>
      <div class="kid-empty-emoji">🎈</div>
      ${kidBankHtml(m)}
      ${paCall('school.kidHomework', m) || ''}
      ${kidAllowanceHtml(m)}
    </div>`;
    return;
  }

  const allDone = list.every(t => kidIsDone(m, t.id, today));
  content.innerHTML = `
    ${kidAvatarHtml(m)}
    <div class="kid-hello">${hello}, ${name}!</div>
    <div class="kid-sub">${sub}</div>
    ${kidBankHtml(m)}
    <div class="kid-stars">${list.map(t => `<span class="kid-star${kidIsDone(m, t.id, today) ? ' on' : ''}" data-star="${kidAttr(t.id)}">⭐</span>`).join('')}</div>
    <div id="kidDoneBanner" class="kid-done-banner${allDone ? ' show' : ''}">${tk('kid.allDoneGreat', { name })}</div>
    <div class="kid-grid">
      ${list.map((t, i) => `
        <button type="button" class="kid-card${kidIsDone(m, t.id, today) ? ' done' : ''}" data-task="${kidAttr(t.id)}" style="--kc:${KID_CARD_COLORS[i % KID_CARD_COLORS.length]}">
          <span class="kid-check">✓</span>
          <span class="kid-card-emoji">${escapeHtml(t.emoji)}</span>
          <span class="kid-card-title">${escapeHtml(i18nT(t.title))}</span>
        </button>`).join('')}
    </div>
    ${paCall('school.kidHomework', m) || ''}
    ${kidAllowanceHtml(m)}`;
}
function kidShowCelebration(m) {
  const page = document.getElementById('kidPage');
  const old = page.querySelector('.kid-celebrate');
  if (old) old.remove();
  const box = document.createElement('div');
  box.className = 'kid-celebrate';
  box.innerHTML = `<div class="kid-celebrate-box">
    <div style="font-size:84px;line-height:1.1">🏆</div>
    <div style="font-size:clamp(26px,7vw,36px);font-weight:800;line-height:1.15;margin-top:6px">${tk('kid.wellDone', { name: escapeHtml(m.name || '') })}</div>
    <div style="font-size:19px;font-weight:600;opacity:.75;margin-top:4px">${tk('kid.youveDoneEverything')}</div>
  </div>`;
  const dismiss = () => { box.remove(); };
  box.addEventListener('click', dismiss);
  page.appendChild(box);
  setTimeout(dismiss, 4500);
  kidConfettiRain();
  kidPlaySound('win');
}
function kidToggleTask(taskId, card) {
  const m = memberById(kidPageMemberId);
  if (!m) return;
  const cfg = normalizeKidConfig(m.kid);
  const today = isoDate(new Date());
  const valid = new Set(cfg.tasks.map(t => t.id));
  // Only keep today's ticks of existing tasks - old days drop out automatically.
  const done = {};
  Object.entries(m.kidDone || {}).forEach(([id, day]) => { if (day === today && valid.has(id)) done[id] = day; });
  const nowDone = done[taskId] !== today;
  if (nowDone) done[taskId] = today; else delete done[taskId];
  m.kidDone = done;
  const starPeriod = kidCurrentPeriod(cfg, new Date());
  const starList = kidTasksForPeriod(cfg, starPeriod);
  const starAll = starList.length > 0 && starList.every(t => done[t.id] === today);
  const starsGained = kidStarsOnToggle(m, cfg.tasks.find(t => t.id === taskId), nowDone, starPeriod, starAll);
  saveMembers();

  card.classList.toggle('done', nowDone);
  card.classList.remove('pop', 'wiggle');
  void card.offsetWidth; // Restart the animation
  card.classList.add(nowDone ? 'pop' : 'wiggle');
  const star = [...document.querySelectorAll('#kidContent .kid-star')].find(s => s.dataset.star === taskId);
  if (star) {
    star.classList.toggle('on', nowDone);
    star.classList.remove('bump');
    void star.offsetWidth;
    if (nowDone) star.classList.add('bump');
  }
  const cards = [...document.querySelectorAll('#kidContent .kid-card')];
  const allDone = cards.length > 0 && cards.every(c => c.classList.contains('done'));
  const banner = document.getElementById('kidDoneBanner');
  if (banner) banner.classList.toggle('show', allDone);
  kidRefreshBank(m, starsGained);

  // Notice to the other family members: the server queues it and sends it after
  // 10 seconds - if the tick is removed before that, it is dropped.
  apiFetch('/api/pinn/push/kids-page', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memberId: m.id, taskId, allDone, done: nowDone, period: kidCurrentPeriod(cfg, new Date()) }),
  }).then(() => { if (nowDone) scheduleDelayedPush(); }).catch(() => { /* continue without notification */ });
  if (nowDone) {
    const r = card.getBoundingClientRect();
    kidConfettiBurst(r.left + r.width / 2, r.top + r.height / 2, 16);
    if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) { /* ignore */ } }
    if (allDone) setTimeout(() => kidShowCelebration(m), 450);
    if (window.pinnStreak) window.pinnStreak.check(); // streaks & medals of pinn. 1.186.0+ (waits for the celebration)
    else kidPlaySound('done');
  } else {
    kidPlaySound('undo');
  }
}
function kidTick() {
  if (!kidPageMemberId) return;
  const m = memberById(kidPageMemberId);
  if (!m || !isKidPageEnabled(m)) { closeKidPage(); return; }
  const now = new Date();
  const key = isoDate(now) + '|' + kidCurrentPeriod(normalizeKidConfig(m.kid), now);
  if (key !== kidPageStateKey) {
    const page = document.getElementById('kidPage');
    const celebrate = page.querySelector('.kid-celebrate');
    if (celebrate) celebrate.remove();
    kidRenderPage();
    page.scrollTop = 0;
  }
}
function kidOpenPage(memberId) {
  const m = memberById(memberId);
  if (!m || !isKidPageEnabled(m)) return;
  kidPageMemberId = memberId;
  try { kidGateUpdate(); } catch (e) { /* no gate */ }
  try { updateKidPageCloseButton(); } catch (e) { /* default button */ }
  kidRenderPage();
  document.getElementById('kidPage').scrollTop = 0;
  setTimeout(() => { try { bdayCheck(memberId); } catch (e) { /* ignore */ } }, 700); // Birthday: Happy Birthday once
  clearInterval(kidPageTimer);
  kidPageTimer = setInterval(kidTick, 20 * 1000);
}
function closeKidPage() {
  // Child profile on the family dashboard: closing leads back to the profile selection
  if (isDashboardKidSession()) { returnToDashboard(); return; }
  // Kids' page only (since 1.134.0): there is nothing else to see - back to the profiles or log out
  if (kidsOnlyActive() && kidPageMemberId) {
    const me = currentMember();
    if (me && me.id === kidPageMemberId && isKidPageEnabled(me)) {
      if (isDashboardSession()) { returnToDashboard(); return; }
      if (confirm(tk('kid.logOutQ'))) logout();
      return;
    }
  }
  kidPageMemberId = null;
  kidPageStateKey = '';
  clearInterval(kidPageTimer);
  kidPageTimer = null;
  const page = document.getElementById('kidPage');
  page.className = 'hidden';
  kidCloseShop();
  const celebrate = page.querySelector('.kid-celebrate');
  if (celebrate) celebrate.remove();
}
document.getElementById('kidContent').addEventListener('click', (e) => {
  if (e.target.closest('#kidBankBtn')) { kidOpenShop(); return; }
  const hw = e.target.closest('[data-khw]');
  if (hw) {
    const item = (paCall('school.homeworkOf', '') || []).find(x => x.id === hw.dataset.khw);
    paCall('school.toggleHomework', hw.dataset.khw);
    try { if (item && !item.done) kidPlaySound('done'); } catch (err) { /* ignore */ }
    kidRenderPage();
    return;
  }
  const card = e.target.closest('.kid-card');
  if (card) kidToggleTask(card.dataset.task, card);
});
document.getElementById('kidPageClose').addEventListener('click', closeKidPage);
document.getElementById('kidPageSound').addEventListener('click', () => {
  try { localStorage.setItem(LS_KID_SOUND, kidSoundOn() ? 'off' : 'on'); } catch (e) { /* ignore */ }
  kidUpdateSoundButton();
  kidPlaySound('done');
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && kidPageMemberId) { if (kidShopView) kidCloseShop(); else if (!kidsOnlyActive()) closeKidPage(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kidTick(); });

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('kidspage');
