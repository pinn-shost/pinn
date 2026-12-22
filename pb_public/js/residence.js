/* pinn. – Family home & sun times (js/residence.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the family's home (loadHome, homeApply, cache, federal state), the options of the settings page and
   sunrise/sunset calculated locally (sunTimesFor, homeSunTimes, homeSunLine). Holidays are in js/holidays.js, the waste
   calendar in js/wastecalendar.js, the weather in js/weather.js. */

/* ==========================================================
   Family home (Settings → Home, pb_hooks/residence.pb.js)
   ----------------------------------------------------------
   Stored per family on the server (locked collection "residence"), on the device only cached
   (offline, dashboard before signing in). Derived from it:
   - Weather (see above), sunrise/sunset (calculated locally here, also offline)
   - Public holidays (calculated locally) and school holidays (server) of the federal state in the calendar
   - Tracking: the server creates the place "Zuhause" automatically, the map starts there
   ========================================================== */
var LS_HOME = 'pinn.home';            // { family, home, options, canEdit, ts } (until 2.0.0 German keys, still read)
var homeInfo = null;                      // { lat, lon, title, addition, address, city, postcode, country, state, stateName, calendar }
var homeOptions = null;                   // { holidays, schoolHolidays, state, stateName }
var homeCanEdit = false;
var homeServerMissing = false;
var homeLoading = false;
var HOME_COUNTRIES = {
  BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg',
  HE: 'Hessen', MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz', SL: 'Saarland', SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen',
};
// Former names of keys of the home that the key table (js/apikeys.js) maps elsewhere ("kalender" -> "calendars" there)
var HOME_FORMER_KEYS = { calendar: 'kalender' };
// Add-ons not adapted to 2.0 read homeInfo with the former keys (titel, ort …): hidden getters, also on the cached copy
function homeWithFormer(o) {
  try { if (o && window.PINN_API_KEYS) PINN_API_KEYS.formerGetters(o, 0, HOME_FORMER_KEYS); } catch (e) { /* as it is */ }
  return o;
}
// Device cache of a version before 2.0.0 (German keys) -> English
function homeCacheNew(c) {
  if (!c || typeof c !== 'object' || c.family !== undefined || c.familie === undefined) return c;
  const K = window.PINN_API_KEYS;
  const conv = (o) => {
    if (!o || !K) return o || null;
    // "kalender" is the calendar of the home here (the key table maps it to "calendars" elsewhere)
    const c = Object.assign({}, o);
    if (c.kalender && !c.calendar) { c.calendar = c.kalender; delete c.kalender; }
    return K.deepNew(c);
  };
  return { family: c.familie, home: conv(c.zuhause), options: conv(c.optionen), canEdit: !!c.darf, ts: c.ts };
}

function homeLoadCache(familyId) {
  homeInfo = null;
  homeOptions = null;
  if (!familyId) return;
  try {
    const c = homeCacheNew(JSON.parse(localStorage.getItem(LS_HOME) || 'null'));
    if (c && c.family === familyId) {
      homeInfo = homeWithFormer(c.home || null);
      homeOptions = homeWithFormer(c.options || null);
      homeCanEdit = !!c.canEdit;
    }
  } catch (e) { /* broken cache */ }
}
function homeWriteCache(familyId) {
  try { localStorage.setItem(LS_HOME, JSON.stringify({ family: familyId, home: homeInfo, options: homeOptions, canEdit: homeCanEdit, ts: Date.now() })); } catch (e) { /* full */ }
}
function homeState() {
  return (homeOptions && homeOptions.state) || (homeInfo && homeInfo.state) || '';
}
// Answer of the server (pb_hooks/residence.pb.js): { home, options, canEdit }
function homeApply(body, familyId) {
  const before = JSON.stringify([homeInfo, homeOptions]);
  homeInfo = homeWithFormer(body && body.home ? body.home : null);
  homeOptions = homeWithFormer(body && body.options ? body.options : null);
  if (body && typeof body.canEdit === 'boolean') homeCanEdit = body.canEdit;
  homeWriteCache(familyId);
  if (before !== JSON.stringify([homeInfo, homeOptions])) homeChanged();
  else { try { renderHomeSettings(); } catch (e) { /* not built yet */ } }
}
function homeChanged() {
  initWeather();
  hcInvalidate();
  hcLoadSchoolHolidays(false);
  try { rebuildEvents(); renderCalendar(); } catch (e) { /* calendar not built yet */ }
  try { renderHomeSettings(); } catch (e) { /* ignore */ }
  try { renderWeatherTile(); } catch (e) { /* ignore */ }
  try { if (kidPageMemberId) renderKidPage(); } catch (e) { /* ignore */ }
  try { paCall('location.homeChanged'); } catch (e) { /* add-on "Location": the map starts at the new home */ }
}
async function loadHome() {
  const fam = outboxFamily();
  if (!fam || homeLoading) return;
  homeLoading = true;
  try {
    const res = await apiFetch('/api/pinn/residence', { cache: 'no-store' });
    if (res.status === 404) { homeServerMissing = true; try { renderHomeSettings(); } catch (e) { /* ignore */ } return; }
    if (!res.ok) return;
    const body = await res.json();
    homeServerMissing = false;
    homeApply(body, fam);
  } catch (e) {
    /* offline: the cache stays */
  } finally {
    homeLoading = false;
  }
}

/* ---------- Sunrise and sunset (calculated locally, NOAA approximation, accurate to ~1 minute) ---------- */
function sunTimesFor(date, lat, lon) {
  const rad = Math.PI / 180;
  const noonMs = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const n = Math.round(noonMs / 86400000 + 2440587.5 - 2451545.0);
  const jStar = n - lon / 360;
  const M = ((357.5291 + 0.98560028 * jStar) % 360 + 360) % 360;
  const Mr = M * rad;
  const C = 1.9148 * Math.sin(Mr) + 0.02 * Math.sin(2 * Mr) + 0.0003 * Math.sin(3 * Mr);
  const L = (M + C + 180 + 102.9372) % 360;
  const Lr = L * rad;
  const jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(Mr) - 0.0069 * Math.sin(2 * Lr);
  const sinD = Math.sin(Lr) * Math.sin(23.4397 * rad);
  const cosD = Math.cos(Math.asin(sinD));
  const cosW = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * sinD) / (Math.cos(lat * rad) * cosD);
  if (cosW > 1 || cosW < -1) return { sunrise: null, sunset: null, polar: cosW > 1 ? 'night' : 'day' };
  const w = Math.acos(cosW) / rad;
  const toDate = (J) => new Date((J - 2440587.5) * 86400000);
  return { sunrise: toDate(jTransit - w / 360), sunset: toDate(jTransit + w / 360) };
}
function homeSunTimes(date) {
  if (!homeInfo || !isFinite(homeInfo.lat) || !isFinite(homeInfo.lon)) return null;
  const st = sunTimesFor(date || new Date(), Number(homeInfo.lat), Number(homeInfo.lon));
  // the names of these times until 2.0.4 as hidden getters, for add-ons that still read them
  Object.defineProperties(st, { auf: { get() { return this.sunrise; } }, unter: { get() { return this.sunset; } } });
  return st;
}
function homeFmtTime(d) { return d ? d.toLocaleTimeString(PINN_I18N.language.locale, { hour: '2-digit', minute: '2-digit' }) : '–'; }
function homeSunLine(date) {
  const st = homeSunTimes(date);
  if (!st || !st.sunrise) return '';
  return `🌅 ${homeFmtTime(st.sunrise)} · 🌇 ${homeFmtTime(st.sunset)}`;
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('residence');
