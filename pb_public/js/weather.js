/* pinn. – Weather (js/weather.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: loading the weather for the family's home from the server (fetchWeather, initWeather) and the preview cache for
   the overview. weatherIconForCode stays in index.html, because the clock (tickClock) uses it while loading.
   The home itself is in js/residence.js. */

var weatherLoading = false;
// Weather of a version before 2.0.0 kept on the device (preview, holiday weather): German keys -> English (key table
// js/apikeys.js plus the three short keys of the day and hour rows, WX_FORMER_ROW_KEYS)
var WX_FORMER_ROW_KEYS = { auf: 'sunrise', unter: 'sunset', tag: 'isDay' };
function wxDataNew(v) {
  const K = window.PINN_API_KEYS;
  const fix = (x) => {
    if (Array.isArray(x)) return x.map(fix);
    if (!x || typeof x !== 'object') return x;
    const out = {};
    Object.keys(x).forEach(k => { const n = Object.prototype.hasOwnProperty.call(WX_FORMER_ROW_KEYS, k) ? WX_FORMER_ROW_KEYS[k] : k; out[n] = fix(x[k]); });
    return out;
  };
  try { return fix(K ? K.deepNew(v) : v); } catch (e) { return v; }
}
async function fetchWeather() {
  if (weatherLoading) return;
  const loggedIn = !!(pb && pb.authStore && pb.authStore.token);
  const payload = {};
  if (!loggedIn) {
    const dash = readDashboardConfig();
    if (!dash) return;
    payload.key = dash.key;
  }
  let fallback = null;
  try { fallback = weatherLocation; } catch (e) { fallback = null; }
  if (!homeInfo && fallback && fallback.lat != null && fallback.lon != null) {
    payload.lat = fallback.lat;
    payload.lon = fallback.lon;
  }
  weatherLoading = true;
  try {
    const opts = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
    const res = loggedIn ? await apiFetch('/api/pinn/residence/weather', opts) : await fetch('/api/pinn/residence/weather', opts);
    if (res.status === 404) throw new Error(tk('weather.hookMissing'));
    const data = await res.json();
    // English since 2.0.0: { city, home, current { temp, feels, code, uv, wind, humidity }, days, past } or { noPlace }
    if (data.noPlace) {
      weatherNoLocation = true;
      weatherData = null;
    } else if (data.error || !data.current) {
      throw new Error(data.error || tk('weather.noWeatherData'));
    } else {
      const c = data.current;
      weatherData = c.temp != null ? { temp: c.temp, code: c.code, uv: c.uv, feels: c.feels, wind: c.wind, humidity: c.humidity } : null;
      // Preview for the overview (remembered on the device so it is there offline too)
      weatherDaily = {
        label: data.city || (fallback && fallback.label) || '',
        ts: Date.now(),
        days: (Array.isArray(data.days) ? data.days : []).map(d => ({ ...d, date: String(d.date) })),
        past: (Array.isArray(data.past) ? data.past : []).map(d => ({ date: String(d.date), mm: d.mm, max: d.max, min: d.min })),
      };
      paCall('house.weatherChanged'); // add-on "zuhause" (since 1.179.0): garden tips and the overview of the home use the weather
      try { localStorage.setItem(LS_WEATHER_DAILY, JSON.stringify(weatherDaily)); } catch (e) { /* full */ }
      weatherNoLocation = false;
    }
  } catch (err) {
    console.error('Weather request failed', err);
  } finally {
    weatherLoading = false;
  }
  tickClock();
  if (dashClockTimer) tickDashboardClock();
  renderWeatherTile();
  try { const ov = document.getElementById('wxOverlay'); if (ov && !ov.classList.contains('hidden') && wxState.place === 'home') wxRender(); } catch (e) { /* not ready yet */ }
}

// No automatic location access any more – only the family's saved home.
function initWeather() {
  fetchWeather();
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('weather');
