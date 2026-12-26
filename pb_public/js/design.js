/* pinn. – Personal design per profile (js/design.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the personal design stored in the own profile (colours, dark mode, default views, overview tiles, hidden depots,
   language and region) – cache, applying (applyPersonalDesign), current values, region/language checks and saving/loading
   (savePersonalDesign, pushPersonalDesign, loadPersonalDesign). The language & region settings are in js/langsettings.js. */

/* ---------- Personal design per profile (across devices, pb_hooks/design.pb.js) ----------
   Stored in the own profile: { values: {...}, revision: <ms> }. The server always keeps the newer
   state. Settings changed offline are remembered locally and sent later. */
const DESIGN_VIEW_MODES = ['timeline', 'list', 'rows', 'split']; // calendar, list, timeline, split view (since 1.185.0)
const DESIGN_VIEW_SCOPES = ['both', 'overview', 'calendar'];
let familyDesign = null;
let personalDesign = { values: {}, revision: 0 };
let personalDesignLoadedFor = null;
let personalDesignSaveTimer = null;
// Savings: depots that do NOT flow into the total overview in the own profile (personal, across devices)
let finDepotsOut = [];

function designCacheKey() {
  const u = currentUser();
  return u && u.id ? 'pinn.design.' + u.id : '';
}
function readDesignCache() {
  const k = designCacheKey();
  if (!k) return null;
  try {
    const c = JSON.parse(localStorage.getItem(k) || 'null');
    // cache of a version before 2.0.0: { werte, stand }
    if (c && c.design && !c.design.values && c.design.werte && typeof c.design.werte === 'object') c.design = { values: c.design.werte, revision: Number(c.design.stand) || 0 };
    if (c && c.design && c.design.values && typeof c.design.values === 'object') { c.design.values = designValuesNew(c.design.values); return c; }
  } catch (e) { /* broken cache */ }
  return null;
}
// Design values with English keys and values (stage F2c: sprache → language, land → country, geldSym → moneySymbol,
// darkAuto 'zeit' → 'time' …, js/vocab.js DESIGN); the former keys stay readable as hidden getters for add-ons
function designValuesNew(values) {
  const v = (values && typeof values === 'object' && !Array.isArray(values)) ? values : {};
  if (!window.PINN_VOCAB) return v;
  return PINN_VOCAB.designGetters(PINN_VOCAB.designToNew(v));
}
function writeDesignCache(pending) {
  const k = designCacheKey();
  if (!k) return;
  try { localStorage.setItem(k, JSON.stringify({ design: personalDesign, pending: !!pending })); } catch (e) { /* full */ }
}
function captureFamilyDesign(data) {
  familyDesign = {
    themeColors: { ...defaultFamilyData().themeColors, ...(data.themeColors || {}) },
    darkMode: !!data.darkMode,
    defaultViewModeDesktop, defaultViewScopeDesktop, defaultViewModeMobile, defaultViewScopeMobile,
  };
}
function applyPersonalDesign() {
  const fd = familyDesign || {
    themeColors: { ...defaultFamilyData().themeColors }, darkMode: false,
    defaultViewModeDesktop: 'timeline', defaultViewScopeDesktop: 'both', defaultViewModeMobile: 'timeline', defaultViewScopeMobile: 'both',
  };
  const w = (personalDesign && personalDesign.values) || {};
  const col = (k, fb) => (typeof w[k] === 'string' && /^#[0-9a-fA-F]{6}$/.test(w[k])) ? w[k] : fb;
  const pick = (k, allowed, fb) => allowed.includes(w[k]) ? w[k] : fb;
  themeColors = {
    paper: col('colorPaper', fd.themeColors.paper),
    pine: col('colorPine', fd.themeColors.pine),
    mustard: col('colorMustard', fd.themeColors.mustard),
  };
  defaultViewModeDesktop = pick('defaultViewModeDesktop', DESIGN_VIEW_MODES, fd.defaultViewModeDesktop);
  defaultViewScopeDesktop = pick('defaultViewScopeDesktop', DESIGN_VIEW_SCOPES, fd.defaultViewScopeDesktop);
  defaultViewModeMobile = pick('defaultViewModeMobile', DESIGN_VIEW_MODES, fd.defaultViewModeMobile);
  defaultViewScopeMobile = pick('defaultViewScopeMobile', DESIGN_VIEW_SCOPES, fd.defaultViewScopeMobile);
  document.documentElement.classList.toggle('dark', typeof w.darkMode === 'boolean' ? w.darkMode : fd.darkMode);
  // Automatic dark mode (js/autodark.js) overrides the fixed state while it is switched on
  if (typeof darkAutoLoad === 'function') darkAutoLoad(w);
  // Winter & Christmas look (js/winterlook.js), on unless switched off in the profile
  if (typeof seasonLoad === 'function') seasonLoad(w);
  applyOverviewPrefs(w);
  if (typeof nbApplyPrefs === 'function') nbApplyPrefs(w); // menu bar at the bottom (js/menubar.js, since 1.181.0)
  if (typeof srApplyPrefs === 'function') srApplyPrefs(w); // streaks & medals (js/streaks.js, since 1.186.0)
  // add-ons made for other languages or countries (js/extensions.js, since 2.6.0)
  if (typeof paSetAnywhere === 'function') paSetAnywhere(w.addonsAnywhere === true);
  finDepotsOut = Array.isArray(w.finDepotsOut) ? w.finDepotsOut.filter(x => typeof x === 'string' && x).map(x => PINN_VOCAB.value('depotId', x)).slice(0, 30) : [];
  try { if (currentView === 'finance' && finTab === 'savings' && finance) renderSavings(); } catch (e) { /* finance not ready yet */ }
  updateThemeColorMeta();
  applyTheme();
  syncDesignSettingsInputs();
  renderOverviewSettings();
  refreshOverviewTiles();
  // Remember the region stored in the profile (country, currency, number format, temperature unit) on the device
  let regionChanged = false;
  if (typeof w.country === 'string' && window.PINN_REGION) {
    regionChanged = PINN_REGION.save({ country: w.country, currency: w.currency, numbers: w.numbers, temperature: w.temperature, length: w.length, mass: w.mass });
  }
  // Take over the language stored in the profile (reloads pinn. once for a different language)
  let reloading = false;
  if (typeof w.language === 'string' && window.PINN_I18N && PINN_I18N.find(w.language) && w.language !== PINN_I18N.current) {
    reloading = PINN_I18N.switchTo(w.language);
  } else if (typeof w.language === 'string' && window.PINN_I18N && PINN_I18N.find(w.language)) {
    PINN_I18N.switchTo(w.language, true);
  }
  // Different region: reload once so amounts, numbers and emergency numbers are right everywhere
  if (!reloading && regionChanged && PINN_REGION.reload()) reloading = true;
  if (reloading) regionReloading = true;
}
function syncDesignSettingsInputs() {
  const dm = document.getElementById('darkModeToggle');
  if (!dm) return;
  dm.checked = document.documentElement.classList.contains('dark');
  if (typeof darkAutoSyncInputs === 'function') darkAutoSyncInputs();
  if (typeof seasonSyncInputs === 'function') seasonSyncInputs();
  document.getElementById('colorPaper').value = themeColors.paper;
  document.getElementById('colorPine').value = themeColors.pine;
  document.getElementById('colorMustard').value = themeColors.mustard;
  document.querySelectorAll('.default-view-mode-btn-desktop').forEach(b => b.classList.toggle('active', b.dataset.defaultViewMode === defaultViewModeDesktop));
  document.getElementById('defaultViewScopeSelectDesktop').value = defaultViewScopeDesktop;
  document.querySelectorAll('.default-view-mode-btn-mobile').forEach(b => b.classList.toggle('active', b.dataset.defaultViewMode === defaultViewModeMobile));
  document.getElementById('defaultViewScopeSelectMobile').value = defaultViewScopeMobile;
}
function currentDesignValues() {
  return {
    darkMode: document.documentElement.classList.contains('dark'),
    // Automatic dark mode: 'off' | 'time' | 'sun', fixed times (js/autodark.js)
    darkAuto: typeof darkAuto === 'string' ? darkAuto : 'off',
    darkFrom: typeof darkFrom === 'string' ? darkFrom : '20:00',
    darkTo: typeof darkTo === 'string' ? darkTo : '07:00',
    // Winter & Christmas look in December/January (js/winterlook.js)
    seasonFx: typeof seasonFx === 'boolean' ? seasonFx : true,
    // Seasons (since 1.147.0): parts switched off and the periods of winter and Christmas
    ...(typeof seasonDesignValues === 'function' ? seasonDesignValues() : {}),
    colorPaper: themeColors.paper, colorPine: themeColors.pine, colorMustard: themeColors.mustard,
    defaultViewModeDesktop, defaultViewScopeDesktop, defaultViewModeMobile, defaultViewScopeMobile,
    // Overview (tiles)
    ovOrder: overviewOrder.slice(), ovHidden: overviewHidden.slice(),
    ovBdayDays: overviewBdayDays, ovBdayOnlyUpcoming: overviewBdayOnlyUpcoming, ovBdayHidden: bdayPackHidden(), ovVtHidden: bdayPackHidden(overviewVtHidden),
    ovShortcuts: typeof kzEnabled !== 'undefined' ? kzEnabled.slice() : [],
    ovShortcutsSet: typeof kzChosen !== 'undefined' ? kzChosen : false,
    // Row layout as two plain texts: the server keeps only simple values, a nested object was dropped (reset after logout)
    ovShortcutsRowsPhone: typeof kzRows !== 'undefined' ? kzRows.phone : 'multi',
    ovShortcutsRowsTablet: typeof kzRows !== 'undefined' ? kzRows.tablet : 'multi',
    // Savings: depots hidden from the total overview
    finDepotsOut: finDepotsOut.slice(0, 30),
    // Menu bar at the bottom (js/menubar.js, since 1.181.0): on/off, devices, add/replace, chosen menus
    ...(typeof nbDesignValues === 'function' ? nbDesignValues() : {}),
    // Streaks & medals (js/streaks.js, since 1.186.0): state per source and areas switched off
    ...(typeof srDesignValues === 'function' ? srDesignValues() : {}),
    // Show add-ons made for other languages or countries (js/extensions.js, since 2.6.0)
    addonsAnywhere: typeof paAnywhere !== 'undefined' && paAnywhere,
    // Language of the app (pinnLangCode: stored on the device or currently active)
    language: pinnLangCode(),
    // Country, currency, number format and emergency numbers (Settings → Language & region)
    ...regionDesignValues(),
  };
}
// Region for the profile – incl. ready-made details the server needs (amounts in push messages,
// emergency numbers in the SOS push)
function regionDesignValues() {
  return window.PINN_REGION ? PINN_REGION.values() : {};
}
// Does the profile still hold a different (or no) region state than this device?
function regionProfileOutdated(w) {
  if (!window.PINN_REGION || !w) return false;
  const r = PINN_REGION.values();
  return Object.keys(r).some(k => JSON.stringify(w[k]) !== JSON.stringify(r[k]));
}
// No (valid) language in the profile? Then the server doesn't know it and sends notifications in German.
function languageProfileOutdated(w) {
  if (!window.PINN_I18N || !w) return false;
  return !(typeof w.language === 'string' && PINN_I18N.find(w.language));
}
let regionReloading = false;
// After every change in "Darstellung": save only in the own profile (not in the family data)
function savePersonalDesign() {
  if (!currentUser()) return;
  personalDesign = { values: designValuesNew(currentDesignValues()), revision: Date.now() };
  writeDesignCache(true);
  clearTimeout(personalDesignSaveTimer);
  personalDesignSaveTimer = setTimeout(pushPersonalDesign, 600);
}
async function pushPersonalDesign() {
  if (!currentUser() || !navigator.onLine) return;
  const sent = personalDesign;
  try {
    const res = await apiFetch('/api/pinn/design', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sent),
    });
    if (res.status === 404) return; // Server hook still missing - it stays remembered locally
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) return; // try again later
    if (body.applied === false && body.design && body.design.values) {
      personalDesign = { values: designValuesNew(body.design.values), revision: Number(body.design.revision) || 0 };
      writeDesignCache(false);
      applyPersonalDesign();
      return;
    }
    if (personalDesign === sent) writeDesignCache(false);
  } catch (e) { /* offline - sent later */ }
}
async function loadPersonalDesign(localPending) {
  if (!navigator.onLine) return;
  const uid = personalDesignLoadedFor;
  try {
    const res = await apiFetch('/api/pinn/design', { cache: 'no-store' });
    if (!res.ok) return;
    const body = await res.json().catch(() => ({}));
    const remote = body && body.design;
    if (!remote || !remote.values || typeof remote.values !== 'object') return;
    if (uid !== personalDesignLoadedFor) return; // another profile signed in meanwhile
    const remoteStand = Number(remote.revision) || 0;
    const localStand = Number(personalDesign.revision) || 0;
    if (localPending && localStand > remoteStand) { pushPersonalDesign(); return; }
    if (remoteStand >= localStand) {
      personalDesign = { values: designValuesNew(remote.values), revision: remoteStand };
      writeDesignCache(false);
      applyPersonalDesign();
      // Region in the profile missing or outdated (e.g. stored before version 1.17): add it,
      // so the server knows the emergency numbers and the currency format of this profile
      if (!regionReloading && (regionProfileOutdated(remote.values) || languageProfileOutdated(remote.values))) savePersonalDesign();
    } else {
      pushPersonalDesign();
    }
  } catch (e) { /* offline: the cached design stays */ }
}
window.addEventListener('online', () => {
  const c = readDesignCache();
  if (c && c.pending) pushPersonalDesign();
});

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('design');
