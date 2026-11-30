/* pinn. – Overview: tiles & grid (js/uebersicht.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the overview tiles (OVERVIEW_TILES, default order, personal order/visibility), which tiles can appear
   (overviewTileAvailable, visibleOverviewTiles), building the grid for phone, iPad and computer (applyOverviewLayout) and
   refreshOverviewTiles. The single tiles are in js/familienkachel.js, js/wetterkachel.js and js/geburtstage.js. */

/* ==========================================================
   Overview: personally adjustable tiles
   ----------------------------------------------------------
   Order and visibility per profile (stored with the personal design, i.e.
   across devices and sent later when offline). Large tiles: calendar, meals, tasks.
   Small tiles: weather (3 days), shortcuts (since 1.150.0), birthdays (iCloud and Google contacts, pb_hooks/geburtstage.pb.js)
   and security (Home Assistant groups, since 1.153.0, js/sicherheit.js).
   - Phone / iPad portrait: all visible tiles one below the other in the chosen order.
   - iPad landscape / computer: calendar over the full height on the left (or right, if another large
     tile comes before it), all other tiles next to it one below the other.
   ========================================================== */
const OVERVIEW_TILES = [
  { id: 'wetter', icon: '🌤️', get label() { return tk('overview.tile.weather'); }, get hint() { return tk('overview.tileHint.weather'); }, big: false },
  { id: 'geburtstage', icon: '🎂', get label() { return tk('overview.tile.birthdays'); }, get hint() { return tk('overview.tileHint.birthdays'); }, big: false },
  { id: 'familie', get icon() { return PINN_I18N.famIcon(); }, get label() { return tk('overview.tile.members'); }, get hint() { return tk('overview.tileHint.members'); }, big: false },
  { id: 'shortcuts', icon: '⚡', get label() { return tk('overview.tile.shortcuts'); }, get hint() { return tk('overview.tileHint.shortcuts'); }, big: false },
  { id: 'vertraege', icon: '📄', get label() { return tk('overview.tile.contracts'); }, get hint() { return tk('overview.tileHint.contracts'); }, big: false },
  { id: 'pinnwand', icon: '📌', get label() { return tk('overview.tile.board'); }, get hint() { return tk('overview.tileHint.board'); }, big: false },
  { id: 'kalender', icon: '📅', get label() { return tk('overview.tile.calendar'); }, get hint() { return tk('overview.tileHint.calendar'); }, big: true },
  { id: 'essen', icon: '🍽️', get label() { return tk('overview.tile.meals'); }, get hint() { return tk('overview.tileHint.meals'); }, big: true },
  { id: 'aufgaben', icon: '✅', get label() { return tk('overview.tile.tasks'); }, get hint() { return tk('overview.tileHint.tasks'); }, big: true },
  // since 1.153.0 - last in the default order, so it sits at the bottom (js/sicherheit.js)
  { id: 'sicherheit', icon: '🛡️', get label() { return tk('overview.tile.security'); }, get hint() { return tk('overview.tileHint.security'); }, big: false },
];
const OVERVIEW_DEFAULT_ORDER = OVERVIEW_TILES.map(t => t.id);
const OVERVIEW_SECTION_IDS = {
  kalender: 'calendarSection', essen: 'recipeSection', aufgaben: 'taskSection',
  wetter: 'weatherTileSection', geburtstage: 'birthdayTileSection', vertraege: 'contractTileSection',
  pinnwand: 'boardTileSection', familie: 'familyTileSection', shortcuts: 'shortcutsTileSection',
  sicherheit: 'securityTileSection',
};
const OVERVIEW_BDAY_DAY_OPTIONS = [7, 14, 30, 60];
let overviewOrder = OVERVIEW_DEFAULT_ORDER.slice();
let overviewHidden = [];
let overviewBdayDays = 14;
let overviewBdayOnlyUpcoming = true;
// Birthdays hidden by swiping (short keys, stored personally). "var": may be read before this line
var overviewBdayHidden = new Set();
// Contract deadlines hidden by swiping on the overview (key per contract and date, since 1.118)
var overviewVtHidden = new Set();
let lastOverviewTileKey = '';
let overviewGridColumns = '';
let overviewCalendarSide = ''; // 'links' | 'rechts' | '' (no calendar next to other tiles)

// The scrolling column on the right/left of the calendar (tablet/PC); created once, hidden when not needed
function overviewSideColumn(mainGrid) {
  let el = document.getElementById('ovSideCol');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ovSideCol';
    el.className = 'hidden min-h-0 min-w-0 flex flex-col overflow-y-auto';
    mainGrid.appendChild(el);
  }
  return el;
}
// Leaving the overview (or opening a recipe full screen from it): every tile goes back from the side column
// into the grid itself. Otherwise e.g. the recipes page stayed inside the hidden-calendar column on the right
// half, cut to the tile height (fixed in 1.167.0).
function overviewUndock() {
  const mainGrid = document.getElementById('mainGrid');
  const sideCol = document.getElementById('ovSideCol');
  if (!mainGrid || !sideCol) return;
  Array.from(sideCol.children).forEach(sec => {
    sec.classList.remove('ov-side-tile', 'ov-side-big');
    mainGrid.appendChild(sec);
  });
  sideCol.classList.add('hidden');
  sideCol.style.gridColumn = '';
  sideCol.style.gridRow = '';
}
function overviewTile(id) { return OVERVIEW_TILES.find(t => t.id === id); }
function overviewSection(id) { return document.getElementById(OVERVIEW_SECTION_IDS[id]); }

function applyOverviewPrefs(w) {
  const known = OVERVIEW_DEFAULT_ORDER;
  // tiles of add-ons ("<add-on>.<tile>") are kept even before the add-on registered them (js/erweiterungen.js)
  const keep = id => known.includes(id) || /^[a-z][a-z0-9]{1,23}\.[a-z][a-z0-9]{0,20}$/.test(String(id));
  const order = Array.isArray(w.ovOrder) ? w.ovOrder.filter((id, i, a) => keep(id) && a.indexOf(id) === i) : [];
  // Sort tiles added later into their default position
  known.forEach(id => {
    if (!order.includes(id)) order.splice(Math.min(known.indexOf(id), order.length), 0, id);
  });
  overviewOrder = order;
  overviewHidden = Array.isArray(w.ovHidden) ? w.ovHidden.filter((id, i, a) => keep(id) && a.indexOf(id) === i) : [];
  if (overviewHidden.length >= known.length) overviewHidden = [];
  overviewBdayDays = OVERVIEW_BDAY_DAY_OPTIONS.includes(w.ovBdayDays) ? w.ovBdayDays : 14;
  overviewBdayOnlyUpcoming = typeof w.ovBdayOnlyUpcoming === 'boolean' ? w.ovBdayOnlyUpcoming : true;
  overviewBdayHidden = bdayUnpackHidden(w.ovBdayHidden);
  overviewVtHidden = bdayUnpackHidden(w.ovVtHidden);
  // Apps of the shortcuts tile (js/kurzbefehle.js, since 1.150.0)
  try { kzApplyPrefs(w.ovShortcuts, w.ovShortcutsSet === true); kzApplyLayout({ phone: w.ovShortcutsRowsPhone, tablet: w.ovShortcutsRowsTablet }); } catch (e) { /* file not loaded yet */ }
}

// Menus/areas whose lock hides a tile (js/menuesperre.js, since 1.168.0)
const OVERVIEW_LOCK_KEYS = {
  kalender: 'termine', essen: 'rezepte', aufgaben: 'aufgaben', geburtstage: 'familie', vertraege: ['finanzen', 'finanzen:vertraege'],
  pinnwand: 'pinnwand', familie: ['familie', 'familie:ortung'], sicherheit: 'haus',
};
// Can the tile appear at all right now (regardless of the setting)?
function overviewTileAvailable(id) {
  if (String(id).indexOf('.') > 0) return typeof paTileAvailable === 'function' && paTileAvailable(id); // tile of an add-on
  if (typeof mlsHidden === 'function' && mlsHidden(OVERVIEW_LOCK_KEYS[id])) return false;
  if (id === 'kalender') return !isCalendarHiddenForGuest();
  if (id === 'geburtstage') {
    if (isCurrentUserGuest()) return false;
    if (overviewBdayOnlyUpcoming) return visibleUpcomingBirthdays(overviewBdayDays).length > 0;
  }
  if (id === 'vertraege') {
    // Only if a cancellation deadline or reminder is coming up
    try { return !isCurrentUserGuest() && isViewAllowed('finanzen') && !!finance && vtTileList().length > 0; } catch (e) { return false; }
  }
  if (id === 'familie') return !isCurrentUserGuest() && members.length > 0;
  // Security (Home Assistant groups): only if an admin set up groups and allows the overview (js/sicherheit.js)
  if (id === 'sicherheit') { try { return secTileAvailable(); } catch (e) { return false; } }
  // Apps chosen under Settings → Shortcuts are usable, or none chosen yet (then the tile offers the selection)
  if (id === 'shortcuts') { try { return kzTileAvailable(); } catch (e) { return false; } }
  if (id === 'pinnwand') {
    // Only if something is pinned (and the pinboard is not hidden for guests)
    try { return isViewAllowed('pinnwand') && pwTileNotes().length > 0; } catch (e) { return false; }
  }
  return true;
}
function visibleOverviewTiles() {
  let v = overviewOrder.filter(id => !overviewHidden.includes(id) && overviewTileAvailable(id));
  // iPad & computer: the weather sits in the header next to date and time, not as a tile
  if (!isMobile()) v = v.filter(id => id !== 'wetter');
  if (!v.length) v = ['kalender', 'essen', 'aufgaben'].filter(overviewTileAvailable);
  return v;
}

// Builds the grid of the overview (without redrawing contents)
function applyOverviewLayout() {
  const mainGrid = document.getElementById('mainGrid');
  const calendarModeToggle = document.getElementById('calendarModeToggle');
  const visible = visibleOverviewTiles();
  lastOverviewCalendarHidden = isCalendarHiddenForGuest();
  lastOverviewTileKey = visible.join(',');

  OVERVIEW_DEFAULT_ORDER.forEach(id => {
    const sec = overviewSection(id);
    if (!sec) return;
    sec.classList.toggle('hidden', !visible.includes(id));
    sec.style.order = '';
    sec.style.flex = '';
    sec.style.height = '';
    sec.style.gridColumn = '';
    sec.style.gridRow = '';
    sec.classList.remove('shrink-0', 'border-t', 'border-l', 'border-r', 'ov-side-tile', 'ov-side-big');
    // Back into the grid itself (tablet/PC puts the small tiles into the scrolling side column, see below)
    if (sec.parentNode !== mainGrid) mainGrid.appendChild(sec);
  });
  const sideCol = overviewSideColumn(mainGrid);
  sideCol.classList.add('hidden');
  sideCol.style.gridColumn = '';
  sideCol.style.gridRow = '';
  mainGrid.classList.remove('grid-cols-1', 'lg:grid-cols-[1.1fr_0.8fr_0.8fr]', 'grid-cols-[1.1fr_0.8fr_0.8fr]', 'grid-cols-[1.3fr_1fr]', 'grid-cols-[1.3fr_minmax(0,1fr)]');
  mainGrid.style.gridTemplateRows = '';
  mainGrid.style.gridTemplateColumns = '';
  overviewGridColumns = '';
  overviewCalendarSide = '';

  const hasCalendar = visible.includes('kalender');
  // On the phone the overview always shows the day (swipe for previous/next) - the switch belongs to „Kalender“
  const showModeToggle = hasCalendar && !isMobile();
  calendarModeToggle.classList.toggle('hidden', !showModeToggle);
  calendarModeToggle.classList.toggle('flex', showModeToggle);
  const isBig = id => !!(overviewTile(id) && overviewTile(id).big);
  const rowSize = id => isBig(id) ? 'minmax(0, 1fr)' : 'auto';

  if (isMobile() || isPortraitOrientation()) {
    // Everything one below the other for scrolling, in the chosen order
    calendarMode = 'day';
    mainGrid.classList.remove('grid');
    mainGrid.classList.add('flex', 'flex-col', 'overflow-y-auto');
    visible.forEach((id, i) => {
      const sec = overviewSection(id);
      sec.style.order = String(i + 1);
      sec.style.flex = '0 0 auto';
      sec.classList.add('shrink-0');
      if (id === 'kalender') sec.style.height = '65vh'; // fixed height so the timeline has room
      if (i > 0) sec.classList.add('border-t');
    });
  } else {
    mainGrid.classList.remove('flex', 'flex-col', 'overflow-y-auto');
    mainGrid.classList.add('grid');
    const others = visible.filter(id => id !== 'kalender');
    if (hasCalendar && others.some(isBig)) {
      // Calendar over the full height, the other tiles next to it one below the other
      const calLeft = visible.filter(isBig)[0] === 'kalender';
      overviewCalendarSide = calLeft ? 'links' : 'rechts';
      overviewGridColumns = calLeft ? '1.3fr minmax(0, 1fr)' : 'minmax(0, 1fr) 1.3fr';
      mainGrid.style.gridTemplateColumns = overviewGridColumns;
      // One row: the calendar over the full height and next to it ONE scrolling column that holds all other tiles
      // one below the other. Every tile has a maximum height (its content scrolls inside), so nothing overlaps.
      mainGrid.style.gridTemplateRows = 'minmax(0, 1fr)';
      const cal = overviewSection('kalender');
      cal.style.gridColumn = calLeft ? '1' : '2';
      cal.style.gridRow = '1';
      cal.classList.add(calLeft ? 'border-r' : 'border-l');
      sideCol.classList.remove('hidden');
      sideCol.style.gridColumn = calLeft ? '2' : '1';
      sideCol.style.gridRow = '1';
      sideCol.scrollTop = 0;
      others.forEach((id, i) => {
        const sec = overviewSection(id);
        sideCol.appendChild(sec);
        sec.classList.add('ov-side-tile', 'shrink-0');
        if (isBig(id)) sec.classList.add('ov-side-big');
        if (i > 0) sec.classList.add('border-t');
      });
    } else {
      // Only one column over the full width
      overviewGridColumns = 'minmax(0, 1fr)';
      mainGrid.style.gridTemplateColumns = overviewGridColumns;
      mainGrid.style.gridTemplateRows = visible.map(rowSize).join(' ');
      visible.forEach((id, i) => {
        const sec = overviewSection(id);
        sec.style.gridColumn = '1';
        sec.style.gridRow = String(i + 1);
        if (i > 0) sec.classList.add('border-t');
      });
    }
    if (hasCalendar && calendarMode !== 'day' && calendarMode !== 'week') calendarMode = 'week';
  }
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === calendarMode));
  // The phone list view is only as high as its appointments – the fixed 65vh above is for the timeline.
  // Without this the list stayed "unfolded" to the timeline height, e.g. after going back from a recipe (fixed in 1.118.4).
  try { applyOverviewCalendarHeight(); } catch (e) { /* calendar not built yet */ }
  try { renderHeaderWeather(); } catch (e) { /* header not ready yet */ }
}

// Redraw the tiles; if this changed which tiles are visible (e.g. a birthday is now
// coming up), adjust the grid of the open overview.
function refreshOverviewTiles() {
  try {
    renderWeatherTile();
    renderBirthdayTile();
    renderFamilyTile();
    renderContractTile();
    renderBoardTile();
    renderShortcutsTile();
    renderSecurityTile();
    if (typeof paRenderTiles === 'function') paRenderTiles();
    if (currentView !== 'uebersicht' || !familyRecordId || recipeDetailOpenedFromUebersicht) return;
    if (visibleOverviewTiles().join(',') === lastOverviewTileKey) return;
    const prevMode = calendarMode;
    applyOverviewLayout();
    applyMealCardLayout();
    if (calendarMode !== prevMode) renderCalendar();
  } catch (e) { /* app not fully built yet */ }
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('uebersicht');
