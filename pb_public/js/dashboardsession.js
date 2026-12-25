/* pinn. – Family dashboard: opened profile and role restrictions (js/dashboardsession.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: back to the profile selection after inactivity (noteDashboardActivity, checkDashboardIdle, startDashboardIdleWatch), the dashboard chrome (applyDashboardChrome, updateKidPageCloseButton, openKidsOnlyPageIfNeeded, openDashboardKidPageIfNeeded), applying guest and child lock restrictions to the menus and tasks (applyRoleRestrictions) and choosing the guest menus (renderGuestMenuSettings). */

/* ---------- Inside an opened profile: back to the profile selection, automatically after inactivity ---------- */
let dashLastActivity = Date.now();
let dashIdleTimer = null;
function noteDashboardActivity() { dashLastActivity = Date.now(); }
function checkDashboardIdle() {
  if (!isDashboardSession()) return;
  const minutes = dashboardTimeoutMinutes();
  if (!minutes) return;
  // The nursery view (add-on "Baby") stays open until it is closed by hand (a tablet in the bedroom)
  try { if (typeof paCall === 'function' && paCall('kidpage.keepOpen') === true) return; } catch (e) { /* add-on faulty: normal rule */ }
  // Since 2.2.0 any add-on may keep a full-screen view open the same way (service "dashboard.keepOpen", e.g. a wall view)
  try { if (typeof paCallAll === 'function' && paCallAll('dashboard.keepOpen').some(x => x === true)) return; } catch (e) { /* add-on faulty: normal rule */ }
  if (Date.now() - dashLastActivity >= minutes * 60 * 1000) returnToDashboard();
}
function startDashboardIdleWatch() {
  noteDashboardActivity();
  ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'].forEach(ev =>
    document.addEventListener(ev, noteDashboardActivity, { capture: true, passive: true }));
  clearInterval(dashIdleTimer);
  dashIdleTimer = setInterval(checkDashboardIdle, 15 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkDashboardIdle(); });
}
// button in the header, kids' page and "Abmelden" adjusted for the dashboard
function applyDashboardChrome() {
  const dashSession = isDashboardSession();
  document.getElementById('dashHomeBtn').classList.toggle('hidden', !dashSession);
  document.getElementById('logoutBtn').textContent = tk(dashSession ? 'app.toProfileSelection' : 'common.logOut');
  updateKidPageCloseButton();
}
// Close button of the kids' page: kids' page only -> back to the profiles (dashboard) or log out
// (own device), otherwise the normal "close"
function updateKidPageCloseButton() {
  const kidClose = document.getElementById('kidPageClose');
  if (!kidClose) return;
  if (isDashboardKidSession() || (isDashboardSession() && kidsOnlyActive())) {
    kidClose.textContent = '🏠';
    kidClose.setAttribute('aria-label', tk('dashboard.backToProfiles'));
  } else if (kidsOnlyActive()) {
    kidClose.textContent = '🚪';
    kidClose.setAttribute('aria-label', tk('common.logOut'));
  } else {
    kidClose.textContent = '✕';
    kidClose.setAttribute('aria-label', tk('kid.closeKidsPage'));
  }
}
document.getElementById('dashHomeBtn').addEventListener('click', returnToDashboard);
// Kids' page only: the profile sees nothing but its kids' page - at the dashboard and on its own device
function openKidsOnlyPageIfNeeded() {
  if (!kidsOnlyActive() || kidPageMemberId) return;
  const me = currentMember();
  if (me) openKidPage(me.id);
}
// kid profile at the dashboard: open the kids' page right away
function openDashboardKidPageIfNeeded() {
  const kidId = dashboardKidMemberId();
  if (kidId) {
    const m = memberById(kidId);
    if (m && memberKidsOnly(m) && !kidPageMemberId) { openKidPage(kidId); return; }
    if (!m || !memberKidsOnly(m)) {
      // opened with a tap, but no longer "kids' page only": back to the profile selection (then PIN/password)
      returnToDashboard();
      return;
    }
  }
  openKidsOnlyPageIfNeeded();
}
// guests: hide finances, settings and the menus chosen by the admin
// Only show separators between visible groups of the side menu (also called by js/extensions.js when the menu entry of an add-on
// comes or goes – since 1.179.0 Home is an add-on, so the last group can be empty until it registered)
function navUpdateDividers() {
  const items = [...document.querySelectorAll('#sidebarScroll > .nav-item, #sidebarScroll > .nav-divider')];
  let seenVisible = false;
  items.forEach((el, i) => {
    if (!el.classList.contains('nav-divider')) {
      if (!el.classList.contains('hidden')) seenVisible = true;
      return;
    }
    const laterVisible = items.slice(i + 1).some(x => !x.classList.contains('nav-divider') && !x.classList.contains('hidden'));
    el.classList.toggle('hidden', !(seenVisible && laterVisible));
  });
}
function applyRoleRestrictions() {
  document.body.classList.toggle('child-lock', childLockActive());
  // child lock on/off or family members reloaded: filter the tasks again
  try {
    if (taskRecordsLoaded && (childLockActive() || (childLockTasksState !== null && childLockTasksState !== childLockActive()))) {
      rebuildTaskRecords();
      renderTasks();
    }
  } catch (e) { /* tasks not ready yet */ }
  document.querySelectorAll('#sidebar .nav-item').forEach(b => b.classList.toggle('hidden', !isViewAllowed(b.dataset.view)));
  navUpdateDividers();
  if (typeof nbRefresh === 'function') nbRefresh(); // menu bar at the bottom follows the menus of the side menu (js/menubar.js, since 1.181.0)
  // kids' page only switched on meanwhile (e.g. by an admin on another device): show the kids' page
  try { if (familyRecordId) openKidsOnlyPageIfNeeded(); updateKidPageCloseButton(); } catch (e) { /* kids' page not ready yet */ }
  if (typeof currentView !== 'undefined' && currentView && familyRecordId && !isViewAllowed(currentView)) setView(firstAllowedView());
  // overview open and the admin just showed or hid the calendar for guests: rebuild it
  else if (typeof currentView !== 'undefined' && currentView === 'overview' && familyRecordId &&
           lastOverviewCalendarHidden !== null && lastOverviewCalendarHidden !== isCalendarHiddenForGuest()) setView('overview');
}
// admins: choose which menus guests see
function renderGuestMenuSettings() {
  const wrap = document.getElementById('guestMenuWrap');
  const list = document.getElementById('guestMenuList');
  if (!wrap || !list) return;
  wrap.classList.toggle('hidden', !isCurrentUserAdmin());
  if (!isCurrentUserAdmin()) return;
  const tabs = GUEST_SELECTABLE_VIEWS.map(id => ALL_MENU_TABS.find(t => t.id === id)).filter(Boolean);
  list.innerHTML = tabs.map(t => `
    <label class="flex items-center gap-2 px-3 py-2 rounded-lg border border-ink/10 bg-white text-sm cursor-pointer select-none">
      <input type="checkbox" class="guest-menu-check w-4 h-4" data-view="${t.id}" ${guestHiddenViews.includes(t.id) ? '' : 'checked'} />
      <span>${t.icon} ${escapeHtml(t.label)}</span>
    </label>`).join('');
  list.querySelectorAll('.guest-menu-check').forEach(cb => cb.addEventListener('change', () => {
    const hidden = [...list.querySelectorAll('.guest-menu-check')].filter(x => !x.checked).map(x => x.dataset.view);
    guestHiddenViews = GUEST_SELECTABLE_VIEWS.filter(id => hidden.includes(id));
    persistState();
    document.getElementById('guestMenuStatus').textContent = tk(hidden.length === GUEST_SELECTABLE_VIEWS.length
      ? 'account.guestMenus.savedOnlyAccount'
      : 'common.saved');
  }));
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('dashboardsession');
