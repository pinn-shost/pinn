/* pinn. – Cooking mode (js/kochmodus.js, since 1.170.0)
   Part of the pinn. web app (pb_public/index.html). Classic script, no build step: all top-level names share one
   global scope with the other files in js/ (prefix km…, CSS classes km-… in css/kochen.css).

   Full screen, one step per page in large letters, the screen stays on (Wake Lock where the browser allows it).
   - Page 0: all ingredients for the chosen number of servings to tick off, plus the family's notes (js/rezeptplus.js).
   - Every step shows the ingredients it mentions (compared like the e-receipt names, kbScore in js/kassenbon.js).
   - Times in the text ("20 Min.", "1 Std.", "30 s", "20分" … in all app languages) become timer buttons; several timers
     run at once, also after leaving the cooking mode (small bar at the bottom). When one is done: tone (on the iPhone also while it is
     switched to silent, Safari 16.4+), vibration (Android) until it is silenced, a banner on top with × (since 1.186.0), notification if
     the app is in the background and notifications are allowed. Own timers are set with the time wheel (js/zeitrad.js).
   - Hands-free: with speech recognition (if the browser offers it) "next", "back", "repeat", "ingredients",
     "timer 10 minutes" in the app language; the step is read aloud.
   - "Done cooking" ticks the planned meal (or notes it in the cooking history) and offers to plan leftovers. */

let kmState = null;  // { r, servings, page, checked: Set, mealId, own }
let kmLast = null;   // last opened recipe, for the timer bar
let kmTimers = [];   // [{ id, label, end, total, done, ack }]
let kmTick = null;
let kmWakeLock = null;
let kmAudio = null;
let kmVoice = { on: false, rec: null, speaking: false, restartAt: 0 };

/* ---------- Steps, ingredients, times ---------- */
function kmPages(r) {
  // group headings ("Für den Teig:") are shown above the step that follows them
  const pages = [];
  let head = '';
  (r.steps || []).forEach(s => {
    if (!s || !String(s).trim()) return;
    if (isLikelyGroupHeader(s)) { head = String(s).replace(/:\s*$/, ''); return; }
    pages.push({ text: String(s).replace(/^\s*\d+[.)]\s*/, ''), head });
    head = '';
  });
  return pages;
}
function kmLines(r, servings) {
  const f = (servings || r.servings || 2) / (r.servings || 2);
  return (r.ingredients || []).filter(Boolean).map(l => ({ raw: l, head: isLikelyGroupHeader(l), text: (f === 1 || isLikelyGroupHeader(l)) ? l : scaleIngredientLine(l, f) }));
}
function kmStepIngredients(text, lines) {
  if (typeof kbScore !== 'function') return [];
  return lines.filter(l => {
    if (l.head) return false;
    const name = mealIngredientName(l.raw);
    return name && kbScore(text, name) >= 0.8;
  });
}
const KM_MIN = 'min|minute|minuten|minutes|mins|minuti|minutos|minut|minuty|minutę|минут|минуты|минуту|мин|dakika|dk|хвилин|хвилини|хвилину|хв|minuter|minutter|minuuttia|minuutti|perc|percet|perces|分钟|分|분';
const KM_HOUR = 'h|std|stunde|stunden|hour|hours|hr|hrs|heure|heures|hora|horas|ora|ore|uur|godzin|godziny|godzinę|godzina|час|часа|часов|saat|година|години|годин|hodin|hodiny|hodinu|hodina|timme|timmar|timer|timen|tunti|tuntia|óra|órát|órás|小时|時間|시간';
const KM_SEC = 'sek|sekunden|sec|secs|second|seconds|seconde|secondes|segundo|segundos|secondo|secondi|seconden|sekund|sekundy|sekunder|секунд|секунды|секунду|saniye|sn|sekuntia|sekunnin|másodperc|másodpercig|秒|초';
// Latin/Cyrillic units must end the word ("3 Hähnchen" is no time); 分/秒/분/초 … stand right before other characters
const KM_TIME_RE = new RegExp(`(\\d+(?:[.,]\\d+)?)(?:\\s*(?:-|–|bis|to|à|a|до|ile|tot|till|til|–)\\s*(\\d+(?:[.,]\\d+)?))?\\s*(?:(分钟|小时|時間|시간|分|秒|분|초)|(${KM_HOUR}|${KM_MIN}|${KM_SEC})\\.?(?![\\p{L}]))`, 'giu');
function kmDurations(text) {
  const out = [];
  const seen = new Set();
  String(text || '').replace(KM_TIME_RE, (m, a, b, uc, ul) => {
    const unit = (uc || ul).toLowerCase();
    const mult = new RegExp(`^(?:${KM_HOUR})$`, 'iu').test(unit) ? 3600 : new RegExp(`^(?:${KM_SEC})$`, 'iu').test(unit) ? 1 : 60;
    const secs = Math.round(Number(a.replace(',', '.')) * mult);
    if (secs >= 5 && secs <= 24 * 3600 && !seen.has(secs)) { seen.add(secs); out.push({ secs, label: m.trim() }); }
    return m;
  });
  return out;
}
function kmFmt(secs) {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(r).padStart(2, '0');
}

/* ---------- Open / close ---------- */
function kmOpen(r, opts) {
  if (!r) return;
  const o = opts || {};
  kmState = { r, servings: o.servings || r.servings || 2, page: 0, checked: new Set(), mealId: o.mealId || '', own: recipes.some(x => x.id === r.id) };
  kmLast = { r, servings: kmState.servings, mealId: kmState.mealId };
  kmUnlockAudio();
  let root = document.getElementById('kmRoot');
  if (!root) {
    root = document.createElement('div');
    root.id = 'kmRoot';
    root.className = 'km-root';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    document.body.appendChild(root);
    root.addEventListener('click', kmOnClick);
    root.addEventListener('change', kmOnChange);
    let x0 = null, y0 = null;
    root.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
    root.addEventListener('touchend', e => {
      if (x0 === null || e.target.closest('input,button,select,.km-timers')) { x0 = null; return; }
      const t = e.changedTouches[0];
      const dx = t.clientX - x0, dy = t.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) kmGo(dx < 0 ? 1 : -1);
    }, { passive: true });
  }
  root.classList.remove('hidden');
  document.documentElement.classList.add('km-open');
  kmRequestWake();
  kmRender();
  kmRenderPill();
}
function kmClose() {
  const root = document.getElementById('kmRoot');
  if (root) root.classList.add('hidden');
  document.documentElement.classList.remove('km-open');
  kmVoiceStop();
  kmReleaseWake();
  if (kmState) kmLast = { r: kmState.r, servings: kmState.servings, mealId: kmState.mealId, page: kmState.page };
  kmState = null;
  kmRenderPill();
}
function kmGo(d) {
  if (!kmState) return;
  const n = kmPages(kmState.r).length;
  const p = Math.max(0, Math.min(n, kmState.page + d));
  if (p === kmState.page) return;
  kmState.page = p;
  kmRender();
  if (kmVoice.on) kmSpeakPage();
}

/* ---------- Drawing ---------- */
function kmRender() {
  const root = document.getElementById('kmRoot');
  if (!root || !kmState) return;
  const { r } = kmState;
  const pages = kmPages(r);
  const lines = kmLines(r, kmState.servings);
  const n = pages.length;
  const page = kmState.page;
  const voiceOk = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  let body;
  if (page === 0) {
    const notes = kmState.own && typeof rpNotes === 'function' ? rpNotes(r.id) : [];
    body = `
      <div class="km-kicker">${escapeHtml(tk('cook.prepare'))}</div>
      <div class="flex items-center justify-between gap-2 mb-3">
        <span class="text-sm text-ink/60">${escapeHtml(tk('recipe.servings'))}</span>
        <div class="flex items-center gap-2">
          <button type="button" class="km-round" data-km="sv-" aria-label="${escapeHtml(tk('recipe.fewerPeople'))}">–</button>
          <span class="text-base font-semibold w-24 text-center">${escapeHtml(tk('recipe.persons', { n: kmState.servings }))}</span>
          <button type="button" class="km-round" data-km="sv+" aria-label="${escapeHtml(tk('recipe.morePeople'))}">+</button>
        </div>
      </div>
      <div class="km-ing">${lines.map((l, i) => l.head ? `<div class="km-ing-head">${escapeHtml(l.text)}</div>`
        : `<label class="km-ing-row${kmState.checked.has(i) ? ' is-done' : ''}"><input type="checkbox" data-kmcheck="${i}" ${kmState.checked.has(i) ? 'checked' : ''}/><span>${escapeHtml(l.text)}</span></label>`).join('')
        || `<p class="text-ink/40 italic">${escapeHtml(tk('recipe.noDetails'))}</p>`}</div>
      ${notes.length ? `<div class="km-notes"><div class="km-kicker">📝 ${escapeHtml(tk('rp.notes.title'))}</div>${rpNotesListHtml(r.id, true)}</div>` : ''}`;
  } else {
    const st = pages[page - 1];
    const used = kmStepIngredients(st.text, lines);
    const times = kmDurations(st.text);
    body = `
      ${st.head ? `<div class="km-kicker">${escapeHtml(st.head)}</div>` : ''}
      <div class="km-step">${escapeHtml(st.text)}</div>
      ${times.length ? `<div class="flex flex-wrap gap-2 mt-4">${times.map(t => `<button type="button" class="km-timer-btn" data-kmtimer="${t.secs}" data-kmlabel="${escapeHtml(t.label)}">⏱ ${escapeHtml(tk('cook.timerStart', { time: t.label }))}</button>`).join('')}</div>` : ''}
      ${used.length ? `<div class="km-used"><div class="km-kicker">${escapeHtml(tk('cook.youNeed'))}</div>${used.map(l => `<div class="km-used-row">• ${escapeHtml(l.text)}</div>`).join('')}</div>` : ''}`;
  }
  const last = page === n;
  root.innerHTML = `
    <div class="km-head">
      <button type="button" class="km-icon" data-km="close" aria-label="${escapeHtml(tk('common.close'))}">×</button>
      <div class="flex-1 min-w-0 text-center">
        <div class="km-title font-head">${escapeHtml(r.title)}</div>
        <div class="km-sub">${page === 0 ? escapeHtml(tk('recipe.ingredients')) : escapeHtml(tk('cook.stepOf', { n: page, total: n }))}</div>
      </div>
      ${voiceOk ? `<button type="button" class="km-icon${kmVoice.on ? ' is-on' : ''}" data-km="voice" aria-pressed="${kmVoice.on}" aria-label="${escapeHtml(tk('cook.voice'))}" title="${escapeHtml(tk('cook.voice'))}">🎙</button>` : '<span class="km-icon"></span>'}
    </div>
    <div class="km-progress"><span style="width:${n ? Math.round(page / n * 100) : 100}%"></span></div>
    ${kmVoice.on ? `<div class="km-voicehint">${escapeHtml(tk('cook.voiceHint'))}</div>` : ''}
    <div class="km-body">${body}</div>
    <div class="km-timers" id="kmTimerBox">${kmTimersHtml()}</div>
    <div class="km-foot">
      <button type="button" class="km-nav" data-km="prev" ${page === 0 ? 'disabled' : ''}>‹ ${escapeHtml(tk('cook.back'))}</button>
      <button type="button" class="km-nav km-nav-main" data-km="${last ? 'finish' : 'next'}">${escapeHtml(last ? tk('cook.finish') : (page === 0 ? tk('cook.letsGo') : tk('cook.next')))} ${last ? '✓' : '›'}</button>
    </div>`;
}
function kmTimersHtml() {
  const now = Date.now();
  const rows = kmTimers.map(t => {
    const left = (t.end - now) / 1000;
    return `<div class="km-trow${t.done ? ' is-done' : ''}">
      <span class="km-tlabel">${escapeHtml(t.label)}</span>
      <span class="km-tleft">${t.done ? escapeHtml(tk('cook.timerDone')) : kmFmt(left)}</span>
      <button type="button" class="km-tx" data-kmstop="${t.id}" aria-label="${escapeHtml(tk('cook.timerStop'))}">${t.done ? '✓' : '×'}</button>
    </div>`;
  }).join('');
  return rows + `<button type="button" class="km-tadd" data-km="addtimer">＋ ${escapeHtml(tk('cook.timerOwn'))}</button>`
    + (kmTimers.length ? `<p class="km-thint">${escapeHtml(tk(kmSilentOk() ? 'cook.timerSoundHint' : 'cook.timerMuteHint'))}</p>` : '');
}
function kmOnClick(e) {
  const a = e.target.closest('[data-km]');
  if (a) {
    const k = a.dataset.km;
    if (k === 'close') kmClose();
    else if (k === 'prev') kmGo(-1);
    else if (k === 'next') kmGo(1);
    else if (k === 'finish') kmFinish();
    else if (k === 'voice') kmVoiceToggle();
    else if (k === 'sv-' || k === 'sv+') { kmState.servings = Math.max(1, kmState.servings + (k === 'sv+' ? 1 : -1)); kmRender(); }
    else if (k === 'addtimer' && window.pinnTimeWheel && window.pinnTimeWheel.duration) {
      // own timer with the time wheel (hours, minutes, seconds – can also be typed; since 1.186.0)
      kmUnlockAudio();
      window.pinnTimeWheel.duration({ title: tk('cook.timerOwn'), secs: 600, onDone: (secs) => kmStartTimer(secs, kmFmt(secs)) });
    }
    else if (k === 'addtimer') {
      const v = prompt(tk('cook.timerAsk'), '10');
      const min = v ? Number(String(v).replace(',', '.')) : 0;
      if (min > 0) kmStartTimer(Math.round(min * 60), tk('cook.timerMinutes', { n: String(v).trim() }));
    }
    return;
  }
  const t = e.target.closest('[data-kmtimer]');
  if (t) { kmStartTimer(Number(t.dataset.kmtimer), t.dataset.kmlabel + (kmState ? ' · ' + tk('cook.stepShort', { n: kmState.page }) : '')); return; }
  const s = e.target.closest('[data-kmstop]');
  if (s) kmStopTimer(s.dataset.kmstop);
}
function kmOnChange(e) {
  const c = e.target.closest('[data-kmcheck]');
  if (!c || !kmState) return;
  const i = Number(c.dataset.kmcheck);
  if (c.checked) kmState.checked.add(i); else kmState.checked.delete(i);
  const row = c.closest('.km-ing-row');
  if (row) row.classList.toggle('is-done', c.checked);
}
function kmFinish() {
  const st = kmState;
  if (!st) return;
  const own = st.own;
  const r = st.r, mealId = st.mealId;
  kmClose();
  if (!own) { finShowToast(tk('cook.enjoy')); return; }
  if (typeof rpLogCooked === 'function') rpLogCooked(r.id, mealId);
  fzOpenModal2(`
    <h3 class="font-head text-lg mb-1 pr-6">${escapeHtml(tk('cook.enjoy'))}</h3>
    <p class="text-sm text-ink/60 mb-4">${escapeHtml(tk('cook.leftoversAsk'))}</p>
    <div class="flex items-center gap-2 flex-wrap">
      <div class="flex-1"></div>
      <button type="button" id="kmLoNo" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${escapeHtml(tk('cook.leftoversNo'))}</button>
      <button type="button" id="kmLoYes" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium">🍲 ${escapeHtml(tk('rp.leftovers.plan'))}</button>
    </div>`, () => {
    document.getElementById('kmLoNo').addEventListener('click', fzCloseModal2);
    document.getElementById('kmLoYes').addEventListener('click', () => { fzCloseModal2(); rpPlanLeftovers(r.id, isoDate(new Date()), new Date().getHours() < 15 ? 'mittag' : 'abend'); });
  });
  if (typeof rpRefreshDetail === 'function') rpRefreshDetail(r.id);
}

/* ---------- Timers ---------- */
function kmStartTimer(secs, label) {
  if (!(secs > 0)) return;
  kmUnlockAudio();
  kmTimers.push({ id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), label: label || kmFmt(secs), end: Date.now() + secs * 1000, total: secs, done: false });
  if (!kmTick) kmTick = setInterval(kmOnTick, 1000);
  kmOnTick();
  if ('Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) { /* not available */ } }
}
function kmStopTimer(id) {
  kmTimers = kmTimers.filter(t => t.id !== id);
  if (!kmTimers.some(t => t.done)) kmAlarmStop();
  kmOnTick();
}
let kmAlarmLoop = null;
function kmOnTick() {
  const now = Date.now();
  kmTimers.forEach(t => {
    if (!t.done && t.end <= now) {
      t.done = true;
      kmAlarmStart();
      kmVibrate();
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        try { new Notification(tk('cook.timerDone'), { body: t.label, tag: 'pinn-' + t.id }); } catch (e) { /* not allowed here */ }
      }

    }
  });
  if (!kmTimers.length && kmTick) { clearInterval(kmTick); kmTick = null; }
  const box = document.getElementById('kmTimerBox');
  if (box && kmState) box.innerHTML = kmTimersHtml();
  kmRenderPill();
  kmRenderRing();
}
// The alarm also sounds while the iPhone is switched to silent (Safari 16.4+: audio session "playback"); the volume must be above 0.
// Elsewhere this is not possible – then the cooking mode shows a hint.
function kmSilentOk() { return !!(navigator.audioSession && 'type' in navigator.audioSession); }
function kmVibrate() { try { if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 400]); } catch (e) { /* no vibration (iPhone) */ } }
// Banner on top while a timer rings: label + × to silence it (since 1.186.0)
function kmRenderRing() {
  const done = kmTimers.filter(t => t.done);
  let el = document.getElementById('kmRing');
  if (!done.length) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'kmRing';
    el.className = 'km-ring';
    el.setAttribute('role', 'alert');
    el.innerHTML = '<span class="km-ring-ico" aria-hidden="true">⏱</span><span class="km-ring-txt"><b></b><small></small></span><button type="button" class="km-ring-x"></button>';
    el.querySelector('.km-ring-x').addEventListener('click', () => { kmTimers = kmTimers.filter(t => !t.done); kmAlarmStop(); kmOnTick(); });
    el.querySelector('.km-ring-txt').addEventListener('click', () => { if (!kmState && kmLast) kmOpen(kmLast.r, kmLast); });
    document.body.appendChild(el);
  }
  el.querySelector('b').textContent = tk('cook.timerDone');
  el.querySelector('small').textContent = done.map(t => t.label).join(' · ');
  const x = el.querySelector('.km-ring-x');
  x.textContent = '×';
  x.setAttribute('aria-label', tk('cook.timerStop'));
}
function kmUnlockAudio() {
  try { if (kmSilentOk()) navigator.audioSession.type = 'playback'; } catch (e) { /* not available */ }
  try {
    if (!kmAudio) { const A = window.AudioContext || window.webkitAudioContext; if (A) kmAudio = new A(); }
    if (kmAudio && kmAudio.state === 'suspended') kmAudio.resume();
  } catch (e) { kmAudio = null; }
}
function kmBeep() {
  if (!kmAudio) return;
  try {
    const t0 = kmAudio.currentTime;
    [0, 0.25, 0.5].forEach(d => {
      const o = kmAudio.createOscillator(), g = kmAudio.createGain();
      o.frequency.value = 880; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.35, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
      o.connect(g); g.connect(kmAudio.destination); o.start(t0 + d); o.stop(t0 + d + 0.2);
    });
  } catch (e) { /* audio blocked */ }
}
function kmAlarmStart() {
  if (kmAlarmLoop) return;
  kmBeep();
  kmAlarmLoop = setInterval(() => { if (kmTimers.some(t => t.done)) { kmBeep(); kmVibrate(); } else kmAlarmStop(); }, 1600);
}
function kmAlarmStop() { if (kmAlarmLoop) { clearInterval(kmAlarmLoop); kmAlarmLoop = null; } }
// Small bar while timers run and the cooking mode is closed
function kmRenderPill() {
  let pill = document.getElementById('kmPill');
  const show = !kmState && kmTimers.length;
  if (!show) { if (pill) pill.remove(); return; }
  if (!pill) {
    pill = document.createElement('button');
    pill.type = 'button';
    pill.id = 'kmPill';
    pill.className = 'km-pill';
    pill.addEventListener('click', () => {
      if (kmTimers.some(t => t.done)) { kmTimers = kmTimers.filter(t => !t.done); kmAlarmStop(); kmOnTick(); return; }
      if (kmLast) { kmOpen(kmLast.r, kmLast); if (kmState && kmLast.page) { kmState.page = kmLast.page; kmRender(); } }
    });
    document.body.appendChild(pill);
  }
  const now = Date.now();
  const done = kmTimers.find(t => t.done);
  const next = kmTimers.filter(t => !t.done).sort((a, b) => a.end - b.end)[0];
  pill.classList.toggle('is-done', !!done);
  pill.textContent = done ? '⏱ ' + tk('cook.timerDone') + ' – ' + done.label + ' ✓' : '⏱ ' + kmFmt((next.end - now) / 1000) + ' · ' + next.label + (kmTimers.length > 1 ? ' (+' + (kmTimers.length - 1) + ')' : '');
}

/* ---------- Screen stays on ---------- */
async function kmRequestWake() {
  try { if ('wakeLock' in navigator && !kmWakeLock) { kmWakeLock = await navigator.wakeLock.request('screen'); kmWakeLock.addEventListener('release', () => { kmWakeLock = null; }); } } catch (e) { kmWakeLock = null; }
}
function kmReleaseWake() { try { if (kmWakeLock) kmWakeLock.release(); } catch (e) { /* already gone */ } kmWakeLock = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && kmState) { kmRequestWake(); kmOnTick(); } });
document.addEventListener('keydown', (e) => {
  if (!kmState || e.target.closest && e.target.closest('input,textarea,select')) return;
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); kmGo(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); kmGo(-1); }
  else if (e.key === 'Escape') kmClose();
});

/* ---------- Hands-free ---------- */
const KM_CMD = {
  next: ['weiter', 'nächster', 'nächste', 'next', 'suivant', 'siguiente', 'avanti', 'prossimo', 'próximo', 'seguinte', '下一步', '下一个', '次', '다음',
    'volgende', 'verder', 'dalej', 'następny', 'дальше', 'далее', 'следующий', 'ileri', 'sonraki', 'далі', 'наступний', 'další', 'dál', 'nästa',
    'næste', 'videre', 'neste', 'seuraava', 'eteenpäin', 'következő', 'tovább'],
  back: ['zurück', 'back', 'previous', 'retour', 'précédent', 'atrás', 'anterior', 'indietro', 'voltar', '上一步', '戻る', '前', '이전', '뒤로',
    'terug', 'vorige', 'wstecz', 'poprzedni', 'назад', 'предыдущий', 'geri', 'önceki', 'попередній', 'zpět', 'předchozí', 'tillbaka', 'tilbage',
    'tilbake', 'takaisin', 'edellinen', 'vissza', 'előző'],
  repeat: ['wiederholen', 'nochmal', 'repeat', 'again', 'répète', 'répéter', 'repite', 'repetir', 'ripeti', 'repete', '重复', '再说一遍', 'もう一度',
    '다시', 'herhaal', 'nog een keer', 'powtórz', 'повтори', 'tekrar', 'opakuj', 'znovu', 'upprepa', 'igen', 'gentag', 'gjenta', 'toista', 'ismét', 'ismételd'],
  ingredients: ['zutaten', 'ingredients', 'ingrédients', 'ingredientes', 'ingredienti', 'ingrediënten', 'składniki', 'ингредиенты', 'malzemeler',
    'інгредієнти', 'suroviny', 'ingredienser', 'ainekset', 'hozzávalók', '配料', '材料', '재료'],
  stop: ['stopp', 'stop', 'aus', 'arrête', 'para', 'basta', 'pare', 'stoppen', 'хватит', 'стоп', 'dur', 'досить', 'konec', 'sluta', 'stands',
    'slutt', 'lopeta', 'állj', '停', '止めて', '멈춰'],
  timer: ['timer', 'wecker', 'minuteur', 'temporizador', 'cronometro', 'timer', 'temporizador', 'minutnik', 'таймер', 'zamanlayıcı', 'časovač',
    'ajastin', 'időzítő', '计时', 'タイマー', '타이머'],
};
function kmHas(low, list) { return list.some(w => { const k = rpLow(w); return KB_CJK.test(k) ? low.includes(k) : new RegExp('(?:^|[^\\p{L}])' + kbEsc(k) + '(?![\\p{L}])', 'u').test(low); }); }
function kmVoiceToggle() { if (kmVoice.on) kmVoiceStop(); else kmVoiceStart(); kmRender(); }
function kmVoiceStart() {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return;
  kmVoice.on = true;
  const rec = new R();
  rec.lang = sysLocale();
  rec.continuous = true;
  rec.interimResults = false;
  rec.onresult = (ev) => {
    const res = ev.results[ev.results.length - 1];
    if (!res || !res.isFinal || kmVoice.speaking) return;
    kmVoiceCommand(rpLow(res[0].transcript || ''));
  };
  rec.onend = () => {
    if (!kmVoice.on || kmVoice.speaking) return;
    // the browser ends listening after a pause – start again (not more than once per second)
    const wait = Math.max(0, kmVoice.restartAt - Date.now());
    kmVoice.restartAt = Date.now() + 1000;
    setTimeout(() => { if (kmVoice.on && !kmVoice.speaking) { try { rec.start(); } catch (e) { /* already running */ } } }, wait);
  };
  rec.onerror = (ev) => { if (ev && (ev.error === 'not-allowed' || ev.error === 'service-not-allowed')) { kmVoiceStop(); kmRender(); finShowToast(tk('cook.voiceDenied'), true); } };
  kmVoice.rec = rec;
  try { rec.start(); } catch (e) { /* started already */ }
  kmSpeakPage();
}
function kmVoiceStop() {
  kmVoice.on = false;
  try { if (kmVoice.rec) kmVoice.rec.abort(); } catch (e) { /* nothing to stop */ }
  kmVoice.rec = null;
  try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* no speech */ }
  kmVoice.speaking = false;
}
function kmVoiceCommand(low) {
  if (!kmState || !low) return;
  const times = kmDurations(low);
  // "Timer 10 Minuten" or just "10 Minuten"
  if (times.length) { kmStartTimer(times[0].secs, times[0].label); return; }
  if (kmHas(low, KM_CMD.stop)) { kmTimers = kmTimers.filter(t => !t.done); kmAlarmStop(); kmOnTick(); return; }
  if (kmHas(low, KM_CMD.next)) { if (kmState.page === kmPages(kmState.r).length) kmFinish(); else kmGo(1); return; }
  if (kmHas(low, KM_CMD.back)) { kmGo(-1); return; }
  if (kmHas(low, KM_CMD.ingredients)) { kmState.page = 0; kmRender(); kmSpeakPage(); return; }
  if (kmHas(low, KM_CMD.repeat)) kmSpeakPage();
}
function kmSpeakPage() {
  if (!kmState || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  const pages = kmPages(kmState.r);
  const text = kmState.page === 0
    ? tk('recipe.ingredients') + ': ' + kmLines(kmState.r, kmState.servings).filter(l => !l.head).map(l => l.text).join(', ')
    : tk('cook.stepOf', { n: kmState.page, total: pages.length }) + '. ' + pages[kmState.page - 1].text;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = sysLocale();
    kmVoice.speaking = true;
    try { if (kmVoice.rec) kmVoice.rec.abort(); } catch (e) { /* not running */ }
    u.onend = u.onerror = () => {
      kmVoice.speaking = false;
      if (kmVoice.on && kmVoice.rec) { try { kmVoice.rec.start(); } catch (e) { /* already running */ } }
    };
    window.speechSynthesis.speak(u);
  } catch (e) { kmVoice.speaking = false; }
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('kochmodus');
