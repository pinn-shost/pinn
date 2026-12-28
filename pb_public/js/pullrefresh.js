/* pinn. – Pull down to refresh (js/pullrefresh.js, since 2.8.0)
   Classic script, no build step: shares the global scope with the other files in js/.

   Pulling down at the top of a page (phone and tablet) loads everything shown on it again: family data, tasks, the
   calendars (the server asks iCloud, Google and CalDAV right away instead of waiting for its next run), the bell and the data
   of the page itself. The gesture of the browser is switched off in pinn. (css/base.css), so this is an own one.
   Contents: pullRefreshPage (what is loaded), the gesture and its indicator.

   Where the gesture does not start: in popups and every other fixed layer, while typing, in the settings (inputs that are not
   saved yet), on maps and everything that is dragged (touch-action: none), after holding the finger still (long press), with the
   menu open and as long as an area under the finger is scrolled down.
   Add-ons: provides "page.refresh"(view) -> Promise (interface version 19) – asked for every page, because an add-on may also
   show something on the overview or in the calendar. The event "online" is sent as well: it already means "fetch your data
   again" to the parts of pinn. and to add-ons that do not have the service yet. */

const PR_ARM = 60;             // px the indicator has to move until letting go refreshes
const PR_MAX = 92;             // px it moves at most
const PR_HOLD_MS = 400;        // finger still for longer than this: long press, not a pull
const PR_MIN_SHOW_MS = 700;    // the movement is shown at least this long
const PR_LIMIT_MS = 25 * 1000; // give up waiting (the data still arrive in the background)
let prBusy = false;

/* ---------- What is loaded ---------- */
// The calendars: the server fetches changes of the accounts now, then the calendar file is read again. Throws without a connection.
async function pullRefreshCalendars() {
  calOpenSyncAt = Date.now();
  await apiFetch('/api/pinn/calendar/opened', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ now: true }),
  });
  await syncAppleCalendarFile(false);
}
// Loads everything the page shows. Result: true = done, false = no connection
async function pullRefreshPage(view) {
  if (navigator.onLine === false) return false;
  const guest = isCurrentUserGuest();
  let reached = true;
  const jobs = [];
  const add = (fn) => { jobs.push(Promise.resolve().then(fn).catch(e => { console.warn('Refresh: a part failed', e); })); };
  // on every page
  jobs.push(pullRefreshCalendars().catch(() => { reached = false; }));
  add(() => areasRefresh());
  add(() => loadTaskRecords());
  add(() => ntActFetch(true));
  add(() => loadWaste(false));
  // the page itself
  if (view === 'overview') {
    add(() => fetchWeather());
    add(() => loadBirthdays(true));
  }
  if (view === 'overview' || view === 'recipes') add(() => loadPublicRecipes(true));
  if (view === 'household') add(() => loadSmartStatus());
  if (view === 'overview' || view === 'family') add(() => paCall('location.refresh'));
  if (!guest) {
    const addonPage = !!paViewInfo(view); // e.g. "Home" and "Vehicles" show expenses and documents
    if (view === 'overview' || view === 'finance' || addonPage) {
      add(() => fundsLoad(true).then(() => loadExpenses()));
      add(() => loadFinDocs(true));
    }
    if (view === 'finance') add(() => loadEtfQuotes(false));
    if (view === 'documents' || addonPage) add(() => loadDocuments(true));
  }
  paCallAll('page.refresh', view).forEach(p => add(() => p));
  try { window.dispatchEvent(new Event('online')); } catch (e) { /* optional */ }
  await Promise.all(jobs);
  if (areaLoadFailed) reached = false;
  if (reached && view === 'overview') refreshOverviewTiles();
  return reached;
}

/* ---------- Indicator ---------- */
let prEls = null;
function prBuild() {
  if (prEls) return prEls;
  const make = (tag, cls) => { const el = document.createElement(tag); el.className = cls; return el; };
  const box = make('div', 'pr-box'), chip = make('div', 'pr-chip'), disc = make('span', 'pr-disc');
  box.setAttribute('role', 'status');
  ['pr-sym pr-back', 'pr-sym pr-fill'].forEach(cls => {
    [['pinn-symbol.png', 'pr-light'], ['pinn-symbol-dark.png', 'pr-dark']].forEach(([src, tone]) => {
      const img = make('img', cls + ' ' + tone);
      img.src = src + '?v=2.5.0';
      img.alt = '';
      disc.appendChild(img);
    });
  });
  const flake = make('span', 'pr-flake'); // instead of the symbol in winter (css: html.pinn-winter)
  flake.textContent = '❄\uFE0E';
  flake.setAttribute('aria-hidden', 'true');
  const ring = make('span', 'pr-ring');
  const text = make('span', 'pr-text');
  disc.append(flake, ring);
  chip.append(disc, text);
  box.appendChild(chip);
  document.body.appendChild(box);
  prEls = { box, chip, text };
  return prEls;
}
function prPlace() {
  const header = document.querySelector('#appShell > header');
  prBuild().box.style.top = Math.max(0, Math.round(header ? header.getBoundingClientRect().bottom : 0)) + 'px';
}
// state: '' (hidden) | 'pull' | 'ready' | 'load' | 'done' | 'offline'
function prShow(state, distance) {
  const { box, chip, text } = prBuild();
  box.dataset.state = state;
  const y = state === 'pull' || state === 'ready' ? distance : state ? PR_ARM : 0;
  chip.style.setProperty('--pr-y', y + 'px');
  chip.style.setProperty('--pr-p', String(Math.min(1, y / PR_ARM)));
  text.textContent = state === 'done' ? tk('refresh.done') : state === 'offline' ? tk('refresh.offline') : '';
  chip.setAttribute('aria-label', state === 'load' ? tk('refresh.loading') : '');
}

async function pullRefreshRun() {
  if (prBusy) return;
  prBusy = true;
  prPlace();
  prShow('load');
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  let result = null; // null = still running after the limit: say nothing
  try {
    [result] = await Promise.all([Promise.race([pullRefreshPage(currentView), wait(PR_LIMIT_MS).then(() => null)]), wait(PR_MIN_SHOW_MS)]);
  } catch (e) { console.warn('Refresh failed', e); }
  if (result !== null) {
    prShow(result ? 'done' : 'offline');
    await wait(result ? 1100 : 2200);
  }
  prShow('');
  prBusy = false;
}

/* ---------- Gesture ---------- */
(function pullRefreshGesture() {
  const shell = document.getElementById('appShell');
  if (!shell) return;
  let pull = null; // { x, y, t, on, d }

  function mayStart(target) {
    if (prBusy || !familyRecordId || currentView === 'settings' || sidebarOpen || isTypingField(document.activeElement)) return false;
    if (!target || !target.closest || target.closest('input[type="range"], select, textarea')) return false;
    for (let el = target; el && el !== shell; el = el.parentElement) {
      if (el.scrollTop > 0) return false;
      const st = getComputedStyle(el);
      if (st.position === 'fixed' || st.touchAction === 'none') return false;
    }
    return true;
  }
  function stop() {
    if (pull && pull.on) prShow('');
    pull = null;
  }

  shell.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { stop(); return; }
    const t = e.touches[0];
    pull = mayStart(e.target) ? { x: t.clientX, y: t.clientY, t: Date.now(), on: false, d: 0 } : null;
  }, { passive: true });

  // Not passive: only the first movement decides, and only a pull is kept from the browser – normal scrolling runs as before
  shell.addEventListener('touchmove', (e) => {
    if (!pull) return;
    const t = e.touches[0], dx = t.clientX - pull.x, dy = t.clientY - pull.y;
    if (!pull.on) {
      if (dy <= 0 || Math.abs(dx) > dy || Date.now() - pull.t > PR_HOLD_MS || e.defaultPrevented) { pull = null; return; }
      if (e.cancelable) e.preventDefault();
      if (dy < 8) return;
      pull.on = true;
      pull.y += 8;
      prPlace();
      return;
    }
    if (e.cancelable) e.preventDefault();
    pull.d = Math.min(PR_MAX, Math.max(0, dy * 0.5));
    prShow(pull.d >= PR_ARM ? 'ready' : 'pull', pull.d);
  }, { passive: false });

  shell.addEventListener('touchend', () => {
    const go = !!(pull && pull.on && pull.d >= PR_ARM);
    if (go) { pull = null; pullRefreshRun(); } else stop();
  }, { passive: true });
  shell.addEventListener('touchcancel', stop, { passive: true });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('pullrefresh');
