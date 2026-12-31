/* pinn. – PocketBase connection and device ID (js/connection.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the PocketBase client (PB_URL, pb), the device ID, name and kind for the device management (pinnDeviceId, pinnDeviceName, pinnDeviceType), the fetch wrapper that adds them to login requests (PINN_AUTH_URL), pb.afterSend and handleRemoteLogout for a device that was logged out remotely. It must load before every file in js/ that uses pb (only js/basics.js and js/popups.js come earlier; they do not use pb). */

/* ==========================================================
   PocketBase connection
   ========================================================== */
// The app lives in pb_public and is served directly by PocketBase – that is why
// we use the same address the page itself was opened with
// (window.location.origin). This works automatically whether you open PocketBase directly on
// port 8090 OR via nginx on another port/domain/HTTPS – so port 8090
// does NOT have to be hard-coded any more. The fallback only applies if the file is ever
// not loaded via http(s):// (e.g. opened locally by double-click) - then please enter the
// address of your own PocketBase server below.
const PB_URL = (location.protocol === 'http:' || location.protocol === 'https:')
  ? location.origin
  : 'http://localhost:8090'; // <- enter your own PocketBase address here if needed
const pb = new PocketBase(PB_URL);

/* ---------- Device management: ID and name of this device (pb_hooks/sessions.pb.js) ----------
   With every login (password, family dashboard, renewal at start, password change) the app
   sends a random device ID and a readable name (e.g. „iPhone · App“). If
   the same device logs in again, the server continues the existing session.
   If the device was logged out (Account → Logged-in devices or by an admin), the
   server answers with 401 and "X-Pinn-Signed-Out: 1" – then the app deletes its data on the device. The device sends its
   ID and name as "X-Pinn-Device-Id" and "X-Pinn-Device" (since 2.0.0; before "X-Pinn-Geraet-Id", "X-Pinn-Geraet").
   Since 1.147.0 the app also reports name and kind on every start (devReportDevice in js/devices.js). If the browser
   identifier says nothing useful, the client hints of the browser and finally touch and screen size decide
   (phone / tablet / computer) – so an entry never stays a bare „Browser“. */
const LS_DEVICE_ID = 'pinn.deviceId';
function pinnDeviceId() {
  try {
    let id = localStorage.getItem(LS_DEVICE_ID) || '';
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      const b = new Uint8Array(18);
      window.crypto.getRandomValues(b);
      id = Array.from(b, x => ('0' + x.toString(16)).slice(-2)).join('');
      localStorage.setItem(LS_DEVICE_ID, id);
    }
    return id;
  } catch (e) { return ''; }
}
// Kind of this device: 'phone' | 'tablet' | 'desktop'
function pinnDeviceType() {
  const ua = navigator.userAgent || '';
  const touch = (navigator.maxTouchPoints || 0) > 1;
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) return 'tablet';
  if (/iPhone|iPod/.test(ua)) return 'phone';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'phone' : 'tablet';
  try {
    const hints = navigator.userAgentData;
    if (hints && typeof hints.mobile === 'boolean' && hints.mobile) return 'phone';
  } catch (e) { /* no client hints */ }
  if (/Macintosh|Mac OS X|Windows|CrOS|Linux/.test(ua) && !touch) return 'desktop';
  let small = 9999;
  try { small = Math.min(screen.width || 9999, screen.height || 9999); } catch (e) { small = 9999; }
  if (touch && small < 600) return 'phone';
  if (touch) return 'tablet';
  return 'desktop';
}
function pinnDeviceName() {
  const ua = navigator.userAgent || '';
  const type = pinnDeviceType();
  let dev = '';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) dev = 'iPad';
  else if (/iPhone|iPod/.test(ua)) dev = 'iPhone';
  else if (/Android/.test(ua)) dev = /Mobile/.test(ua) ? tk('devices.androidPhone') : tk('devices.androidTablet');
  else if (/Macintosh|Mac OS X/.test(ua)) dev = 'Mac';
  else if (/Windows/.test(ua)) dev = tk('devices.windowsPc');
  else if (/CrOS/.test(ua)) dev = 'Chromebook';
  else if (/Linux/.test(ua)) dev = tk('devices.linuxPc');
  if (!dev) {
    // Unknown browser identifier: platform of the client hints, otherwise the kind of device
    let platform = '';
    try { platform = (navigator.userAgentData && navigator.userAgentData.platform) || ''; } catch (e) { platform = ''; }
    if (/android/i.test(platform)) dev = type === 'phone' ? tk('devices.androidPhone') : tk('devices.androidTablet');
    else if (type !== 'desktop') dev = type === 'phone' ? tk('devices.phone') : tk('devices.tablet');
    else if (/mac/i.test(platform)) dev = 'Mac';
    else if (/win/i.test(platform)) dev = tk('devices.windowsPc');
    else if (/chrome os/i.test(platform)) dev = 'Chromebook';
    else dev = type === 'phone' ? tk('devices.phone') : (type === 'tablet' ? tk('devices.tablet') : tk('devices.computer'));
  }
  let br = '';
  if (/EdgA?\/|EdgiOS/.test(ua)) br = 'Edge';
  else if (/SamsungBrowser/.test(ua)) br = 'Samsung Internet';
  else if (/Firefox|FxiOS/.test(ua)) br = 'Firefox';
  else if (/OPR\//.test(ua)) br = 'Opera';
  else if (/Chrome|CriOS/.test(ua)) br = 'Chrome';
  else if (/Safari/.test(ua)) br = 'Safari';
  let standalone = false;
  try { standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (e) { standalone = false; }
  let name = dev + (standalone ? (' ' + tk('devices.app')) : (br ? ' · ' + br : ''));
  try {
    const d = JSON.parse(localStorage.getItem('pinn.dashboard') || 'null');
    if (d && d.key) name = tk('devices.familyDashboard') + (d.name ? ' „' + String(d.name).slice(0, 40) + '“' : '') + ' · ' + dev;
  } catch (e) { /* ignore */ }
  return name.slice(0, 100);
}
// Login requests get the ID and name of the device (also those of the PocketBase SDK). Since 2.0.0 the collection is
// "profiles" and the route /api/pinn/sessions/logout-all (the former names are kept for safety).
const PINN_AUTH_URL = /\/api\/(pinn\/(login|password|dashboard\/login|sessions\/logout-all|sitzungen\/alle-abmelden)|collections\/(profiles|benutzer)\/auth-)/;
// Response header of a device that was signed out remotely: "X-Pinn-Signed-Out: 1" (servers before 2.0.0: "X-Pinn-Abgemeldet")
function pinnSignedOutHeader(res) {
  try { return res.headers.get('X-Pinn-Signed-Out') === '1' || res.headers.get('X-Pinn-Abgemeldet') === '1'; } catch (e) { return false; }
}
(function () {
  if (!window.fetch) return;
  const origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const url = typeof input === 'string' ? input : ((input && input.url) || '');
      if (PINN_AUTH_URL.test(url)) {
        const opts = Object.assign({}, init || {});
        const h = new Headers(opts.headers || (typeof input !== 'string' && input && input.headers) || undefined);
        const id = pinnDeviceId();
        if (id) h.set('X-Pinn-Device-Id', id);
        h.set('X-Pinn-Device', encodeURIComponent(pinnDeviceName()));
        opts.headers = h;
        return origFetch(input, opts);
      }
    } catch (e) { /* carry on normally */ }
    return origFetch(input, init);
  };
})();
// SDK responses: detect a logged-out device
pb.afterSend = function (response, data) {
  try {
    if (response && response.status === 401 && pinnSignedOutHeader(response)) handleRemoteLogout();
  } catch (e) { /* ignore */ }
  return data;
};
// This device was logged out remotely: delete the login, data, push and cache on the
// device. At the family dashboard it simply goes back to the profile selection.
let remoteLogoutDone = false;
/* ---------- ending a session: the sign-in page must always follow (since 2.10.1) ----------
   Browser functions for caches, push or the service worker can stay without an answer (seen in Safari). They only get a
   limited time, and if the page does not load again, it is opened another way. */
function pinnWithin(promise, ms) {
  return Promise.race([Promise.resolve(promise).catch(() => { /* ignore */ }), new Promise(r => setTimeout(r, ms))]);
}
// Covers the page while the session ends; pinnLeaveCover(false) takes the cover away again
function pinnLeaveCover(on) {
  let el = document.getElementById('leaveCover');
  if (!on) { if (el) el.remove(); return; }
  if (el) return;
  el = document.createElement('div');
  el.id = 'leaveCover';
  el.className = 'leave-cover bg-paper';
  el.setAttribute('role', 'status');
  el.textContent = tk('account.loggingOut');
  document.body.appendChild(el);
}
async function pinnDropDataCaches() {
  if (!window.caches) return;
  try { await pinnWithin(Promise.all([caches.delete('pinn-data'), caches.delete('pinn-daten')]), 1500); } catch (e) { /* ignore */ }
}
function pinnRestart() {
  setTimeout(() => { location.replace(location.pathname + '?_r=' + Date.now()); }, 3000);
  // still the same page: show the sign-in here; whoever signs in gets a fresh page
  setTimeout(() => {
    pinnLeaveCover(false);
    if (!document.getElementById('loginScreen').classList.contains('hidden')) return;
    showLoginScreen().then(() => location.reload());
  }, 8000);
  location.reload();
}

async function handleRemoteLogout() {
  if (remoteLogoutDone) return;
  remoteLogoutDone = true;
  try { if (typeof isDashboardDevice === 'function' && isDashboardDevice()) { returnToDashboard(); return; } } catch (e) { /* carry on */ }
  try { localStorage.removeItem('pinn.pushWanted'); } catch (e) { /* ignore */ }
  try {
    await pinnWithin((async () => {
      const reg = navigator.serviceWorker ? await navigator.serviceWorker.getRegistration('/') : null;
      const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
      if (sub) await sub.unsubscribe();
    })(), 3000);
  } catch (e) { /* ignore */ }
  try { if (typeof clearAppBadgeNow === 'function') clearAppBadgeNow(); } catch (e) { /* ignore */ }
  pb.authStore.clear();
  try {
    ['pinn.cache', 'pinn.pendingSync', 'pinn.outbox', 'pinn.taskCache', 'pinn.icsCache', 'pinn.profileCache', 'pinn.sessionOnly'].forEach(k => localStorage.removeItem(k));
    sessionStorage.removeItem('pinn.sessionAlive');
  } catch (e) { /* ignore */ }
  await pinnDropDataCaches();
  alert(tk('app.deviceLoggedOut'));
  pinnLeaveCover(true);
  pinnRestart();
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('connection');
