/* pinn. – Saving & syncing: local state (js/persist.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the sync status (setSyncStatus), applyFamilyData (takes a data state into the app variables incl.
   migrations) and read access to what an app from before 1.166 left on the device (readPending, readCache,
   clearPending). Loading and saving run in js/familysync.js and js/areas.js. */

/* ==========================================================
   Saving & syncing (works offline, without overwriting each other)
   ----------------------------------------------------------
   Since 1.166.0 everything is saved in the family areas (js/areas.js): every change is first queued on the
   device and then sent with conflict protection; without a connection it stays queued and is sent as soon as the
   server can be reached again - even after reloading the page.
   Until 1.165 the app also kept a queue and a cache of the old family record ("pinn.pendingSync", "pinn.cache").
   They are only read once more after the update (adoptOldFamilyCache, fundsStashRescue) and then removed.
   ========================================================== */
const LS_PENDING_KEY = 'pinn.pendingSync';
const LS_CACHE_KEY = 'pinn.cache';
let syncRetryTimer = null;
let pendingMemory = null; // Fallback in case localStorage is not available

function readPending() {
  try {
    const raw = localStorage.getItem(LS_PENDING_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* localStorage may not be available */ }
  return pendingMemory;
}
function clearPending() {
  pendingMemory = null;
  try { localStorage.removeItem(LS_PENDING_KEY); } catch (e) { /* ignore */ }
}
function readCache() {
  try { const raw = localStorage.getItem(LS_CACHE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}

let familySyncState = 'ok';
function setSyncStatus(state) {
  familySyncState = state;
  const statusEl = document.getElementById('syncStatus');
  const keys = {
    ok: 'settings.system.synced',
    pending: 'settings.system.syncing',
    offline: 'settings.system.syncOffline',
    error: 'settings.system.syncError',
  };
  if (statusEl) {
    statusEl.textContent = keys[state] ? tk(keys[state]) : '';
    statusEl.classList.toggle('text-red-500', state === 'error' || state === 'offline');
  }
  refreshOfflineBadge();
}

// Takes a data state into the app variables (without saving).
function applyFamilyData(data) {
  // former values inside the data (old cache of an older version) -> English (js/vocab.js, since 2.0.0 stage F2)
  if (window.PINN_VOCAB) data = PINN_VOCAB.areaDataToNew(data) || data;
  members = (Array.isArray(data.members) ? data.members : []).filter(m => m && !(isExampleMember(m) && !profileForMember(m.id)));
  mealPlan = data.mealPlan || [];
  recipes = data.recipes || [];
  // Migration: recipes that still have the old single "category" field (before the switch to
  // several categories per recipe) are converted once to "categories" (array).
  recipes.forEach(r => {
    if (!r.categories) r.categories = r.category ? [r.category] : [];
    delete r.category;
  });
  recipeFavorites = Array.isArray(data.recipeFavorites) ? data.recipeFavorites.filter(x => x && typeof x.id === 'string' && x.id) : [];
  recipeTrash = Array.isArray(data.recipeTrash) ? data.recipeTrash.filter(x => x && x.id && x.recipe && typeof x.recipe === 'object') : [];
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  recipeRatings = isObj(data.recipeRatings) ? data.recipeRatings : {};
  recipeNotes = isObj(data.recipeNotes) ? data.recipeNotes : {};
  recipeCollections = Array.isArray(data.recipeCollections) ? data.recipeCollections.filter(x => x && x.id && Array.isArray(x.ids)) : [];
  recipeMeta = isObj(data.recipeMeta) ? data.recipeMeta : {};
  tasks = data.tasks || [];
  shoppingItems = Array.isArray(data.shoppingItems) ? data.shoppingItems : [];
  shoppingHistory = Array.isArray(data.shoppingHistory) ? data.shoppingHistory : [];
  shoppingLists = Array.isArray(data.shoppingLists) ? data.shoppingLists.filter(l => l && l.id && l.id !== SHOPPING_MEAL_LIST_ID && l.id !== 'essensplanung') : [];
  shoppingTransferred = Array.isArray(data.shoppingTransferred) ? data.shoppingTransferred.filter(x => x && x.id) : [];
  shoppingPlans = Array.isArray(data.shoppingPlans) ? data.shoppingPlans.filter(x => x && x.id && Array.isArray(x.listIds)) : [];
  shoppingListOrder = Array.isArray(data.shoppingListOrder) ? data.shoppingListOrder.filter(x => typeof x === 'string' && x) : [];
  shoppingMealTarget = normalizeShoppingMealTarget(data.shoppingMealTarget);
  shoppingIngredientRules = normalizeShoppingIngredientRules(data.shoppingIngredientRules);
  shoppingCategoryOrder = Array.isArray(data.shoppingCategoryOrder) ? data.shoppingCategoryOrder.filter(x => typeof x === 'string' && x) : [];
  shoppingReceiptRules = Array.isArray(data.shoppingReceiptRules) ? data.shoppingReceiptRules.filter(x => x && typeof x.k === 'string') : [];
  shoppingReceipts = Array.isArray(data.shoppingReceipts) ? data.shoppingReceipts.filter(x => x && x.id && Array.isArray(x.items)) : [];
  shoppingPrices = Array.isArray(data.shoppingPrices) ? data.shoppingPrices.filter(x => x && x.k && Number(x.p) > 0) : [];
  pantryItems = Array.isArray(data.pantryItems) ? data.pantryItems.filter(x => x && x.id && x.name) : [];
  pantryCategories = (Array.isArray(data.pantryCategories) && data.pantryCategories.length) ? data.pantryCategories.filter(x => x && x.id) : PANTRY_DEFAULT_CATEGORIES.map(c => ({ ...c }));
  pantryLocations = (Array.isArray(data.pantryLocations) && data.pantryLocations.length) ? data.pantryLocations.filter(x => x && x.id) : PANTRY_DEFAULT_LOCATIONS.map(c => ({ ...c }));
  pantrySettings = normalizePantrySettings(data.pantrySettings);
  // board (add-on "pinnwand" since 1.172.0): the notes stay in the family data - the add-on brings them into shape, without it they stay as they are
  pinboard = Array.isArray(data.pinboard) ? data.pinboard.filter(n => n && typeof n.id === 'string' && n.id) : [];
  if (typeof paHas === 'function' && paHas('board.normalize')) { const nb = paCall('board.normalize', pinboard); if (Array.isArray(nb)) pinboard = nb; }
  familyLists = normalizeFamilyLists(data.familyLists);
  listTemplates = normalizeListTemplates(data.listTemplates);
  documentCategories = Array.isArray(data.documentCategories) ? data.documentCategories.filter(x => x && x.id && x.label) : [];
  emergencyPasses = (data.emergencyPasses && typeof data.emergencyPasses === 'object' && !Array.isArray(data.emergencyPasses)) ? data.emergencyPasses : {};
  const skList = (v) => Array.isArray(v) ? v.filter(x => x && typeof x.id === 'string' && x.id) : [];
  schoolProfiles = skList(data.schoolProfiles);
  schoolHomework = skList(data.schoolHomework);
  schoolLetters = skList(data.schoolLetters).filter(x => Array.isArray(x.memberIds));
  schoolClosures = skList(data.schoolClosures).filter(x => Array.isArray(x.memberIds));
  pets = skList(data.pets).filter(x => typeof x.name === 'string' && x.name);
  petLog = skList(data.petLog).filter(x => x.pet && x.day);
  loans = skList(data.loans).filter(x => x.thing);
  eventPolls = skList(data.eventPolls).filter(x => Array.isArray(x.options));
  lastName = (data.lastName && data.lastName !== 'Mustermann') ? data.lastName : '';
  // 'family' | 'shared_flat' (until 2.0.0 'familie' | 'wg'); "wohnform": key of the data before 2.0.0
  householdType = (data.housing === 'shared_flat' || data.wohnform === 'wg') ? 'shared_flat' : 'family';
  applyHouseholdType(true);
  themeColors = { ...defaultFamilyData().themeColors, ...(data.themeColors || {}) };
  // New categories (e.g. "Warme/Kalte Speisen" added later) are active by default for existing
  // families, if not saved explicitly yet.
  categoryActive = { ...Object.fromEntries(CATEGORIES.map(c => [c, true])), ...(data.categoryActive || {}) };
  recipeCategories = (data.recipeCategories && data.recipeCategories.length) ? data.recipeCategories : [...CATEGORIES];
  appleCalendar = { ...defaultFamilyData().appleCalendar, ...(data.appleCalendar || {}) };
  // Credentials are only stored encrypted on the server (collection "apple_zugaenge") - never take over possible old leftovers.
  delete appleCalendar.email;
  delete appleCalendar.appPassword;
  weatherLocation = { ...defaultFamilyData().weatherLocation, ...(data.weatherLocation || {}) };
  rooms = data.rooms || [];
  roomSchedules = data.roomSchedules || [];
  trashBins = data.trashBins || [];
  smartDevices = normalizeSmartDevices(data.smartDevices);
  houseMaintenance = Array.isArray(data.houseMaintenance) ? data.houseMaintenance.filter(m => m && typeof m.id === 'string' && m.id) : [];
  // renamed keys inside the area data stay readable under their former name for add-ons not adapted to 2.0
  // (list.trip.place.titel, recipe.quelle, shopping list kasse … – js/vocab.js)
  if (window.PINN_VOCAB) PINN_VOCAB.formerGetters({ familyLists, recipes, shoppingLists, trashBins, roomSchedules, houseMaintenance });
  cleaningCategories = Array.isArray(data.cleaningCategories) ? data.cleaningCategories.filter(c => c && c.id) : [];
  // since 1.55.1: the former default categories disappear if no cleaning task uses them (used ones stay)
  (function () {
    const usedIds = new Set(roomSchedules.map(x => x.category));
    const oldDefaults = { reinigung: 'Reinigung', aufraeumen: 'Aufräumen' };
    cleaningCategories = cleaningCategories.filter(c => !(oldDefaults[c.id] === c.label && !usedIds.has(c.id)));
  })();
  kitchenTools = (data.kitchenTools && data.kitchenTools.length) ? data.kitchenTools : defaultFamilyData().kitchenTools;
  doneTaskCleanupDays = [2, 1, 0].includes(data.doneTaskCleanupDays) ? data.doneTaskCleanupDays : 2;
  guestHiddenViews = Array.isArray(data.guestHiddenViews)
    ? data.guestHiddenViews.filter(id => GUEST_SELECTABLE_VIEWS.includes(id))
    : [];
  dashboardCounts = data.dashboardCounts !== false;
  dashboardWaste = data.dashboardWaste !== false;
  fundsOnFamilyData(data); // Finance data comes from the fund shown (section „Kassen“)
  // The old device-independent keys (defaultViewMode / defaultViewScope) were moved into these keys by the server (1.122.0)
  defaultViewModeDesktop = data.defaultViewModeDesktop || 'timeline';
  defaultViewScopeDesktop = data.defaultViewScopeDesktop || 'both';
  defaultViewModeMobile = data.defaultViewModeMobile || 'timeline';
  defaultViewScopeMobile = data.defaultViewScopeMobile || 'both';
  // Design (colours, dark mode, default views) applies per profile. The values from the family data
  // are only the default for profiles that have not set anything of their own yet.
  captureFamilyDesign(data);
  const designUid = (currentUser() && currentUser().id) || '';
  if (designUid !== personalDesignLoadedFor) {
    personalDesignLoadedFor = designUid;
    const cached = designUid ? readDesignCache() : null;
    personalDesign = cached ? cached.design : { values: {}, revision: 0 };
    if (designUid) loadPersonalDesign(!!(cached && cached.pending));
  }
  applyPersonalDesign();
  loadBirthdays(false);
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('persist');
