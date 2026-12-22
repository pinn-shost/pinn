/* pinn. – Continue where you left off (js/resume.js)
   Classic script, no build step: shares the global scope with the other files in js/.
   Loaded right before js/appstart.js.

   The app remembers per profile which page was open (and a few details: the opened recipe with its
   servings and scroll position, the tab of the mobile overview, the opened list, the tab in Home and
   Vehicles). bootApp() calls resumeRestore() after the first view was built, so a profile opened again
   at the family dashboard (PIN) – or a page that was reloaded – continues at the same place.
   Where the note lives:
   - family dashboard device: localStorage. While the dashboard waits at the profile selection, iOS may end
     the web app in the background (screen off) – sessionStorage would be gone then (1.148.1).
   - own device: sessionStorage. It only lasts while the app stays open (also in the background).
   Notes older than 12 hours are ignored and dropped. Nothing is sent to the server.
   Contents: resumeSnapshot, resumeRemember, resumeRestore, resumeForget, resumeStart. */

const SS_RESUME = 'pinn.resume';          // { <profile id>: { t, view, … } } – same key in both stores
const RESUME_MAX_AGE_MS = 12 * 60 * 60 * 1000; // older notes are ignored: start at the overview
const RESUME_SCROLL_DELAY_MS = 700;            // after scrollRecipeDetailToTop() has finished
// Address parameters that open a place themselves (push messages, widgets, notices, returns from a login).
// Only these stop the restore – other leftovers in the address do not.
// English since 2.0.0 (stage F2b; js/vocab.js keeps the former name of a start link as well). health (until 2.0.2 gesundheit), pet,
// loan, poll (until 2.0.2 leihe, abstimmung) are parameters of add-ons; the parameters of all add-ons count as well
// (paLinkParams below).
const RESUME_URL_TARGETS = ['page', 'sos', 'wayHome', 'notices', 'list', 'fund', 'contract', 'document',
  'family', 'system', 'stars', 'google', 'packingList', 'whereAreYou', 'health', 'gesundheit', 'birthday', 'pet', 'trip',
  'weather', 'outlook', 'expense', 'vehicle', 'member', 'task', 'event', 'recipe', 'meals', 'pantry', 'lists',
  'shopping', 'account', 'loan', 'poll', 'leihe', 'abstimmung'];

function resumeOnDashboard() {
  try { return isDashboardDevice(); } catch (e) { return false; }
}
function resumeStore() {
  try { return resumeOnDashboard() ? localStorage : sessionStorage; } catch (e) { return null; }
}
function resumeParse(store) {
  try {
    const all = JSON.parse((store && store.getItem(SS_RESUME)) || '{}');
    return (all && typeof all === 'object' && !Array.isArray(all)) ? all : {};
  } catch (e) { return {}; }
}
function resumeReadAll() {
  const all = resumeParse(resumeStore());
  // dashboard: take over notes written into sessionStorage by 1.148.0 (the newer one wins)
  if (resumeOnDashboard()) {
    let old = {};
    try { old = resumeParse(sessionStorage); } catch (e) { old = {}; }
    Object.keys(old).forEach(id => {
      if (old[id] && (!all[id] || Number(old[id].t) > Number(all[id].t))) all[id] = old[id];
    });
  }
  return all;
}
function resumeWriteAll(all) {
  const now = Date.now();
  Object.keys(all).forEach(id => { if (!all[id] || !(now - Number(all[id].t) < RESUME_MAX_AGE_MS)) delete all[id]; });
  const store = resumeStore();
  try {
    if (!store) return;
    if (Object.keys(all).length) store.setItem(SS_RESUME, JSON.stringify(all));
    else store.removeItem(SS_RESUME);
  } catch (e) { /* storage blocked */ }
  if (resumeOnDashboard()) { try { sessionStorage.removeItem(SS_RESUME); } catch (e) { /* ignore */ } }
}
function resumeUserId() {
  try { const u = currentUser(); return u && u.id ? String(u.id) : ''; } catch (e) { return ''; }
}
// Profiles that only see their kids' page have nothing to continue
function resumeApplies() {
  try {
    if (!resumeUserId() || isCurrentUserMainAdmin()) return false;
    if (isDashboardKidSession() || kidsOnlyActive()) return false;
    return true;
  } catch (e) { return false; }
}

// The element of the recipe page that is actually scrolled (the page itself, an area above it or the window)
function resumeRecipeScroll(detail) {
  let depth = 0;
  for (let el = detail; el && el !== document.documentElement; el = el.parentElement, depth++) {
    if (el.scrollTop > 0) return { at: depth, top: Math.round(el.scrollTop) };
  }
  const y = Math.round(window.scrollY || 0);
  return y > 0 ? { at: -1, top: y } : null;
}
function resumeApplyRecipeScroll(detail, pos) {
  if (!pos || !(pos.top > 0)) return;
  if (pos.at === -1) { window.scrollTo(0, pos.top); return; }
  let el = detail;
  for (let i = 0; i < pos.at && el; i++) el = el.parentElement;
  if (el) el.scrollTop = pos.top;
}

// Current place as a small object (only names and ids, no contents)
function resumeSnapshot() {
  if (typeof currentView !== 'string' || !currentView) return null;
  const s = { t: Date.now(), view: currentView };
  try { s.mobileTab = mobileOverviewTab; } catch (e) { /* not loaded */ }
  try {
    const detail = document.getElementById('recipeDetailView');
    const open = detail && !detail.classList.contains('hidden') && recipeDetailCurrent &&
      (currentView === 'recipes' || currentView === 'overview');
    if (open) {
      s.recipe = { id: recipeDetailCurrent.id || '', pub: recipeDetailCurrent.pub || '', servings: recipeDetailCurrentServings };
      const pos = resumeRecipeScroll(detail);
      if (pos) s.recipe.scroll = pos;
    }
  } catch (e) { /* recipes not loaded */ }
  try {
    if (currentView === 'lists') s.lists = { tab: listsTab, detail: listsDetailId || '', shop: currentShoppingListId || '' };
  } catch (e) { /* lists not loaded */ }
  // page of an add-on: its own details (provider "resume.<view>", e.g. the add-on "vehicles" since 1.174.0)
  try { if (typeof paViewInfo === 'function' && paViewInfo(currentView)) { const x = paCall('resume.' + currentView); if (x && typeof x === 'object') s.addon = x; } } catch (e) { /* add-on not loaded */ }
  return s;
}

// Note the current place for the logged-in profile
function resumeRemember() {
  if (!resumeApplies()) return;
  const snap = resumeSnapshot();
  if (!snap) return;
  const all = resumeReadAll();
  all[resumeUserId()] = snap;
  resumeWriteAll(all);
}
// Logging out for good: the next login starts at the overview
function resumeForget() {
  const id = resumeUserId();
  if (id) {
    const all = resumeReadAll();
    if (id in all) { delete all[id]; resumeWriteAll(all); }
  }
  // own device: no note stays behind in localStorage (e.g. the device was a dashboard before)
  if (!resumeOnDashboard()) { try { localStorage.removeItem(SS_RESUME); } catch (e) { /* ignore */ } }
}

// A link from a push message, a widget … decides where the app opens – then nothing is restored
function resumeUrlHasTarget() {
  try {
    const q = new URLSearchParams(location.search);
    const own = typeof paLinkParams === 'function' ? paLinkParams() : []; // links of add-ons (js/extensions.js)
    return RESUME_URL_TARGETS.concat(own).some(k => q.get(k));
  } catch (e) { return false; }
}

async function resumeOpenRecipe(rec) {
  let opened = false;
  if (rec.pub) {
    if (!publicRecipes.some(p => p.id === rec.pub)) { try { await loadPublicRecipes(false); } catch (e) { /* offline */ } }
    const entry = publicRecipes.find(p => p.id === rec.pub);
    if (entry && (currentView === 'recipes' || currentView === 'overview')) { openRecipeDetailPage(null, entry); opened = true; }
  } else if (rec.id && recipes.some(r => r.id === rec.id)) {
    openRecipeDetailPage(rec.id);
    opened = true;
  }
  if (!opened) return;
  const n = Math.round(Number(rec.servings));
  if (n >= 1 && n <= 99 && typeof recipeDetailSetServings === 'function') recipeDetailSetServings(n);
  if (!rec.scroll) return;
  // back to the step you were at – unless you already touched the page
  let userMoved = false;
  const stop = () => { userMoved = true; };
  const evts = ['touchstart', 'wheel', 'mousedown', 'keydown'];
  evts.forEach(t => window.addEventListener(t, stop, { passive: true, capture: true }));
  setTimeout(() => {
    evts.forEach(t => window.removeEventListener(t, stop, { capture: true }));
    const detail = document.getElementById('recipeDetailView');
    if (userMoved || !detail || detail.classList.contains('hidden')) return;
    resumeApplyRecipeScroll(detail, rec.scroll);
  }, RESUME_SCROLL_DELAY_MS);
}

// Called by bootApp() after setView('overview'). Returns true when another place was opened.
function resumeRestore() {
  if (!resumeApplies() || resumeUrlHasTarget()) return false;
  const s = resumeReadAll()[resumeUserId()];
  if (!s || typeof s.view !== 'string' || !(Date.now() - Number(s.t) < RESUME_MAX_AGE_MS)) return false;
  let view = viewNew(s.view); // notes of an app before 2.0.0 hold the former page ID
  try {
    if (!ALL_MENU_TABS.some(t => t.id === view) && !['account', 'settings', 'household'].includes(view)) return false;
    if (typeof paRememberResume === 'function') paRememberResume(view); // page of an add-on: opened again once it registered
    if (!isViewAllowed(view)) return false;
  } catch (e) { return false; }
  // details first: the page reads them while it is built (each page checks them itself)
  const mobileTab = ({ kalender: 'calendar', rezepte: 'recipes', aufgaben: 'tasks' })[s.mobileTab] || s.mobileTab; // until 2.0.0 German
  try { if (['calendar', 'recipes', 'tasks'].includes(mobileTab)) mobileOverviewTab = mobileTab; } catch (e) { /* ignore */ }
  try {
    if (view === 'lists' && s.lists) {
      const tab = PINN_VOCAB.value('listType', String(s.lists.tab || '')); // "leihe" until 2.0.2
      if (lsTypes().some(t => t.id === tab)) listsTab = tab;
      // tab of an add-on that is not there yet (it loads after the start): taken once it registered (js/lists.js lsAddonTabsChanged)
      else if (/^[a-z]{2,20}$/.test(tab)) lsPendingTab = tab;
      listsDetailId = s.lists.detail && lsGetList(s.lists.detail) ? s.lists.detail : null;
      currentShoppingListId = s.lists.shop && getShoppingList(s.lists.shop) ? s.lists.shop : null;
    }
  } catch (e) { /* lists not ready */ }
  // details of an add-on page: the add-on takes them when its page opens (resumeTake); until 1.173 Vehicles stored them as "vehicles",
  // until 1.178 Home (add-on "home" since 1.179.0) its tab as "houseTab"
  const oldHouse = view === 'home' && typeof s.houseTab === 'string' ? { tab: s.houseTab } : null;
  resumeAddonState = { view, data: s.addon || (view === 'vehicles' ? s.vehicles : null) || oldHouse || null };
  const changed = view !== 'overview';
  if (changed) setView(view);
  else { try { applyMobileOverviewTab(); } catch (e) { /* ignore */ } }
  if (s.recipe && (view === 'recipes' || view === 'overview')) {
    resumeOpenRecipe(s.recipe).catch(() => { /* recipe gone */ });
    return true;
  }
  return changed;
}

// The noted details of an add-on page, once (the add-on calls this when its page opens; null = nothing noted)
let resumeAddonState = null;
function resumeTake(view) {
  view = viewNew(view); // former page ID of an add-on not adapted to 2.0.2
  const st = resumeAddonState;
  if (!st || st.view !== view) return null;
  resumeAddonState = null;
  return st.data && typeof st.data === 'object' ? st.data : null;
}

// Keep the note up to date: when the app goes to the background or the page is left
function resumeStart() {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') resumeRemember(); });
  window.addEventListener('pagehide', resumeRemember);
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('resume');
