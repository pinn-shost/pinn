/* pinn. – js/appstart.js
   Part of the pinn. web app (pb_public/index.html). Loaded as a classic <script>, no build step:
   all top-level functions and variables share one global scope with the inline script in
   index.html and the other files in js/. Load order matters – see index.html.
   Loaded first of the files in js/, before js/pinnwand.js (js/outlook.js stays last and
   starts the app with bootApp()).

   Contents (moved unchanged from index.html in 1.46.0, only the comments were translated):
   - App start – bootApp(): login check, loading the family data and profiles, restrictions by role,
     first view, links from push messages, background timers (calendar, tasks, home/weather, waste)
   index.html only calls this function from js/outlook.js at the very end, never while it is
   still loading – that is why this file may come after the inline script. */

/* ==========================================================
   App start (after login: data of the own family)
   ========================================================== */
// From a widget tile (Scriptable quick access, since 1.141.1): ?page=lists | finance | tasks opens that page
// (until 2.0.0 ?seite=einkauf | finanzen | aufgaben, still understood: js/vocab.js makes the start link English)
function openPageFromUrl() {
  try {
    const page = new URLSearchParams(location.search).get('page');
    if (!page) return;
    history.replaceState(null, '', location.pathname + location.hash);
    const view = viewNew(page);
    if (['lists', 'finance', 'tasks'].indexOf(view) >= 0) setView(view);
  } catch (e) { /* no address parameters */ }
}
async function bootApp() {
  registerOfflineWorker(); // keep the app on the device so that it also starts offline
  await ensureAuthenticated();
  if (isCurrentUserMainAdmin()) {
    showMainAdminScreen(); // the main admin only manages the families
    return;
  }
  if (!currentUser() || !currentUser().family) {
    hideDashboardScreen();
    alert(tk('app.profileDoesntBelongAny'));
    pb.authStore.clear();
    location.reload();
    return;
  }
  try {
    await loadFamilyData();
  } catch (err) {
    console.error('Could not load the family data', err);
    hideDashboardScreen();
    alert(tk('app.serverConnectFailed', { url: PB_URL }));
    return;
  }
  await enforceDashboardPin(); // the family has a dashboard and this profile has no PIN yet: set it now

  await loadFamilyProfiles();
  // Personal notifications: not on the family dashboard (shared device) and not for guests
  const dashSession = isDashboardSession();
  const guest = isCurrentUserGuest();
  pushAutoSyncEnabled = !dashSession && !isDashboardDevice() && !guest;
  if (pushAutoSyncEnabled) {
    syncPushSubscription({ offer: true }).then(() => { if (!pushConfig) loadPushConfig().catch(() => { /* settings later */ }); });
    // The server calculates the reminders of this profile in the time zone of this device (js/timezone.js)
    timeSync().catch(() => { /* tried again at the next start */ });
  }
  applyRoleRestrictions();
  applyDashboardChrome();

  document.querySelector('.mode-btn[data-mode="week"]').classList.add('active');
  document.querySelector('.recipe-input-mode-btn[data-mode="freetext"]').classList.add('active');
  document.querySelector('.display-mode-btn[data-display="name"]').classList.add('active');
  renderLastName();
  renderMemberChips();
  document.body.classList.toggle('mobile-mode', isMobile());
  lastKnownPortrait = isPortraitOrientation(); // the page is built for this orientation (js/views.js)
  attachSwipeNavigation(document.getElementById('calendarBody'));
  checkForAppUpdate(false); // set the base value for the update detection
  setView('overview');
  try { resumeRestore(); resumeStart(); } catch (e) { console.warn('Could not continue at the last page', e); } // back to where this profile left off (js/resume.js)
  setTimeout(() => { try { hlpTourMaybeStart(); } catch (e) { /* ignore */ } }, 1800); // tutorial for a new profile (js/help.js)
  openDashboardKidPageIfNeeded(); // child profile on the dashboard: go straight to the kids page
  setTimeout(() => { try { bdayCheck(); } catch (e) { /* ignore */ } }, 1500); // birthday: play Happy Birthday once
  vtOpenFromUrl(); // from a push reminder: open the contract directly
  if (!guest) fundOpenFromUrl(); // from a push message: open the cash box
  if (typeof paAppReady === 'function') paAppReady(); // add-ons (js/extensions.js): start, e.g. board and chat (since 1.172.0)
  docOpenFromUrl(); // from a push reminder: open the document directly
  sysOpenFromUrl(); // from the update push message: Settings → System with the update popup
  errLogOpenFromUrl(); // from a security warning: error log, area security
  famOpenFromUrl(); // from a location message: open Family (with the add-on "Location": the person on the map)
  sosStart(); // SOS (core): check running alarms, open ?sos=<ID> from the push message
  googleReturnFromUrl(); // return from the Google login (Android calendar): open the calendar settings
  openPageFromUrl(); // from a widget tile: open lists, finances or tasks
  hideDashboardScreen();
  if (dashSession) startDashboardIdleWatch();

  await syncAppleCalendarFile(true);
  calSyncOnOpen(); // changes made directly in iCloud, Google or CalDAV (in the background)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') calSyncOnOpen(); });
  await loadTaskRecords(); // also submits tasks/events created offline
  ntStart(); // Bell: open expenses of planned shopping trips, news; supply shop addresses later
  if (!guest) loadExpenses(); // load Finances in the background (and submit anything booked offline)
  if (!guest) docStart(); // Documents: submit anything filed offline
  setInterval(() => syncAppleCalendarFile(false), 60 * 1000); // check for changes every 60 s
  setInterval(() => { if (document.visibilityState === 'visible') loadTaskRecords(); }, 60 * 1000); // tasks from other devices
  setInterval(pullRemoteChanges, 60 * 1000); // fetch changes from other devices
  setInterval(() => { if (document.visibilityState === 'visible' && currentView === 'finance') loadExpenses(); }, 60 * 1000); // expenses from other devices
  document.getElementById('refreshCalendarBtn').addEventListener('click', () => triggerFullCalendarResync());

  // Home (weather, public/school holidays, sun times): first the state from the device, then from the server
  homeLoadCache(outboxFamily());
  hcInvalidate();
  rebuildEvents();
  renderCalendar();
  initWeather();
  loadHome().then(() => hcLoadSchoolHolidays(false));
  wasteLoadCache(outboxFamily());
  if (wasteData) { rebuildEvents(); renderCalendar(); }
  loadWaste(false);
  setInterval(() => { initWeather(); loadHome(); hcLoadSchoolHolidays(false); loadWaste(false); }, 30 * 60 * 1000); // fetch again every 30 minutes

  migrateEmbeddedRecipeImages(); // move old embedded recipe images out in the background
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('appstart');
