// pb_hooks/sw.pb.js
// Serves the pinn. service worker at /sw.js straight from PocketBase - with the correct JavaScript
// type, without caching and with "Service-Worker-Allowed: /".
// This way the service worker no longer depends on pb_public/sw.js being present or being served
// correctly by the static file server / reverse proxy (iOS otherwise reported
// "Script https://…/sw.js load failed").
// This route takes precedence over the file pb_public/sw.js.
//
// What the service worker does:
//  1. Offline start: the app page (index.html), icons, manifest, fonts and the self-hosted libraries
//     under /vendor/ (pinn.css, PocketBase client, pdf.js) are kept on the device. pinn. no longer
//     loads or stores code from third-party servers (CDNs) - old CDN entries are removed from the
//     cache on update. The page itself is always fetched fresh from the server first (updates arrive
//     right away) - only without a connection, or when the server does not answer, pinn. starts with
//     the most recently loaded version.
//     Recipe images (/api/files/...) are kept after they were shown once, as are the files of the chosen
//     language (/lang/<code>.js and, since 1.111.0, /i18n/<code>.i18n.js). The app files under /js/ (split out of index.html since 1.40) and the
//     app styles under /css/ (since 1.96) are cached together with every freshly loaded app page;
//     old versions are removed from the cache afterwards. pdf.js (large, only needed for the PDF
//     import) is cached on first use, not already at installation.
//     All other server calls (/api/...) go straight to the server - data created offline is kept by
//     the app itself and sent later.
//  2. Push notifications:
//     SOS (tag "sos-…"): stays until someone reacts, vibrates long, alerts again and tells open
//     windows right away (popup with map and emergency call).
//     Every notification tells open windows ("pinn-push") so the 🔔 bell shows it immediately; a tap
//     on the notification opens the matching place directly in an open window.
//     The texts already come in the profile's language (pinn-pushtext.js); if no message can be
//     fetched, the worker shows a general note in that language.
//  3. App badge: when a message is fetched, the server also sends the number of open, due tasks of
//     the profile ("badge"); the worker sets it on the app icon (iPhone, computer).
//     Android shows a dot on the app icon instead, as long as a notification is open.
//  4. Status bar icon for Android: /pinn-badge.png (white pin on a transparent background) is also
//     served by this file. Android only shows the outline of an image there - a coloured icon would
//     appear as a white square.
// If the browser replaces the push address, the worker registers the device again by itself
// (pushsubscriptionchange -> /api/pinn/push/subscription-renew).
// The server sends an empty wake-up call; the text is fetched with the secret device address
// (endpoint) from /api/pinn/push/fetch and then shown.

routerAdd("GET", "/sw.js", (e) => {
    const code = `// pinn. service worker (served by pb_hooks/sw.pb.js)
const META_CACHE = 'pinn-push-meta';
const META_URL = '/__pinn-push-endpoint';

// ---------- Offline start ----------
const SHELL_CACHE = 'pinn-app-v5'; // v5: own fonts - the old cache with the fonts from Google is dropped
const IMG_CACHE = 'pinn-images-v1'; // until 2.0.0 'pinn-bilder-v1' (dropped on activation, the pictures load again)
// 'pinn-data': calendar file for offline use (js/offline.js); 'pinn-daten' = its name until 2.0.0, kept until the app has taken it over
const OWN_CACHES = [SHELL_CACHE, IMG_CACHE, META_CACHE, 'pinn-data', 'pinn-daten'];
const SHELL_URL = '/';
const STATIC_FILES = ['/manifest.json', '/apple-touch-icon.png', '/favicon-32x32.png', '/favicon-16x16.png', '/pinn-logo.png', '/pinn-logo-dark.png', '/pinn-symbol.png', '/pinn-symbol-dark.png', '/pinn-badge.png'];
// Self-hosted libraries (pb_public/vendor/) - cached at installation
const VENDOR_FILES = ['/vendor/pinn.css', '/vendor/pocketbase/pocketbase.umd.js'];
// Own fonts (pb_public/fonts/, since 2.10.0) - the other parts are kept once they were needed
const FONT_FILES = ['/fonts/inter-latin.woff2'];
const MAX_IMAGES = 400;

async function precache() {
  const cache = await caches.open(SHELL_CACHE);
  const own = [SHELL_URL].concat(STATIC_FILES, VENDOR_FILES, FONT_FILES).map(u => fetch(u, { cache: 'no-store', credentials: 'same-origin' })
    .then(r => (r && r.ok ? cache.put(u, r) : null)).catch(() => null));
  await Promise.all(own);
  const shell = await cache.match(SHELL_URL);
  if (shell) await cacheAppScripts(shell);
}

// App file (/js/) or app style (/css/) - managed by cacheAppScripts
function isAppAsset(u) {
  const p = new URL(u).pathname;
  return p.indexOf('/js/') === 0 || p.indexOf('/css/') === 0;
}

// App files under /js/ (in the app page as <script src="js/…?v=…">) and app styles under /css/
// (as <link rel="stylesheet" href="css/…?v=…">, since 1.96): cache all that the freshly loaded page
// names - so pinn. also starts completely offline.
// Versions the current page no longer names are removed from the cache.
async function cacheAppScripts(res) {
  try {
    const html = await res.text();
    const urls = html.split('src="js/').slice(1).map(part => new URL('js/' + part.split('"')[0], self.location.origin + '/').href)
      .concat(html.split('href="css/').slice(1).map(part => new URL('css/' + part.split('"')[0], self.location.origin + '/').href));
    if (!urls.length) return;
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(urls.map(async (u) => {
      if (await cache.match(u)) return;
      const r = await fetch(u, { cache: 'no-store', credentials: 'same-origin' });
      if (r && r.ok) await cache.put(u, r);
    }));
    const keys = await cache.keys();
    await Promise.all(keys.filter(k => isAppAsset(k.url) && urls.indexOf(k.url) === -1).map(k => cache.delete(k)));
  } catch (e) { /* again on the next load */ }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(precache().catch(() => { /* again on the next start */ }));
});
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.indexOf('pinn-') === 0 && OWN_CACHES.indexOf(k) === -1).map(k => caches.delete(k)));
  } catch (e) { /* ignore */ }
  await self.clients.claim();
  try {
    const sub = await self.registration.pushManager.getSubscription();
    if (sub) await rememberEndpoint(sub.endpoint);
  } catch (e) { /* ignore */ }
})()));

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}

// The storage of the browser may stay without an answer (seen in Safari): then pinn. works without it
// instead of leaving the page or an app file waiting forever (since 2.10.1)
const CACHE_WAIT = 1500;
function openCache(name) { return withTimeout(caches.open(name), CACHE_WAIT).catch(() => null); }
function fromCache(cache, key) { return cache ? withTimeout(cache.match(key), CACHE_WAIT).catch(() => null) : Promise.resolve(null); }
function intoCache(cache, key, res) { return cache ? cache.put(key, res).catch(() => { /* ignore */ }) : Promise.resolve(); }

// App page: always fresh from the server first, without a connection the most recently loaded version
async function appShell(req) {
  const opened = openCache(SHELL_CACHE);
  const network = fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then(res => {
    if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 0));
    const copy = res.clone();
    opened.then(cache => intoCache(cache, SHELL_URL, copy));
    cacheAppScripts(res.clone());
    return res;
  });
  network.catch(() => { /* handled below */ });
  try {
    return await withTimeout(network, 8000);
  } catch (e) {
    const cached = await fromCache(await opened, SHELL_URL);
    if (cached) return cached;
    try { return await network; } catch (e2) { /* nothing available */ }
    return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>pinn.</title>' +
      '<body style="font-family:system-ui;padding:2rem;text-align:center;color:#2F4B41;background:#F6F3EC">' +
      '<h2>pinn. ist gerade nicht erreichbar</h2><p>Bitte Verbindung prüfen und erneut öffnen.</p></body>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

// Icons, fonts, scripts, styles: right away from the cache, refreshed in the background
async function staleWhileRevalidate(event, key) {
  const cache = await openCache(SHELL_CACHE);
  const cached = await fromCache(cache, key);
  const network = fetch(event.request).then(res => {
    if (res && (res.ok || res.type === 'opaque')) intoCache(cache, key, res.clone());
    return res;
  }).catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  return res || new Response('', { status: 504 });
}

// Recipe images never change under the same address - once loaded, they stay visible offline
async function cacheFirstImage(event) {
  const cache = await openCache(IMG_CACHE);
  const cached = await fromCache(cache, event.request.url);
  if (cached) return cached;
  const res = await fetch(event.request);
  if (cache && res && res.ok) {
    event.waitUntil((async () => {
      await cache.put(event.request.url, res.clone());
      const keys = await cache.keys();
      if (keys.length > MAX_IMAGES) await Promise.all(keys.slice(0, keys.length - MAX_IMAGES).map(k => cache.delete(k)));
    })().catch(() => { /* ignore */ }));
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      if (url.pathname === '/' || url.pathname === '/index.html') event.respondWith(appShell(req));
      return;
    }
    if (url.pathname.indexOf('/api/files/') === 0) { event.respondWith(cacheFirstImage(event)); return; }
    if (STATIC_FILES.indexOf(url.pathname) !== -1) { event.respondWith(staleWhileRevalidate(event, url.pathname)); return; }
    // Self-hosted libraries (pb_public/vendor/…): right away from the cache, refreshed in the
    // background. Stored under the path without version suffix (matches the precaching).
    if (url.pathname.indexOf('/vendor/') === 0) { event.respondWith(staleWhileRevalidate(event, url.search ? req.url : url.pathname)); return; }
    // Language files (pb_public/lang/… and pb_public/i18n/…): loaded once per version (?v=…), then also available offline
    if (url.pathname.indexOf('/lang/') === 0 || url.pathname.indexOf('/i18n/') === 0) { event.respondWith(staleWhileRevalidate(event, req.url)); return; }
    // App files (pb_public/js/…): stored per version (?v=…), right away from the cache
    if (url.pathname.indexOf('/js/') === 0) { event.respondWith(staleWhileRevalidate(event, req.url)); return; }
    // App styles (pb_public/css/…, since 1.96): same as the app files
    if (url.pathname.indexOf('/css/') === 0) { event.respondWith(staleWhileRevalidate(event, req.url)); return; }
    if (url.pathname.indexOf('/fonts/') === 0) { event.respondWith(staleWhileRevalidate(event, url.pathname)); return; }
    return; // everything else (mainly /api/...) goes straight to the server
  }
});

// ---------- Push notifications ----------

// Remember the most recently known push address - so the server can match it later
// when the browser replaces the address.
async function rememberEndpoint(endpoint) {
  if (!endpoint) return;
  try {
    const c = await caches.open(META_CACHE);
    await c.put(META_URL, new Response(endpoint));
  } catch (e) { /* ignore */ }
}
async function lastEndpoint() {
  try {
    const c = await caches.open(META_CACHE);
    const r = await c.match(META_URL);
    return r ? await r.text() : '';
  } catch (e) { return ''; }
}
function fetchWithTimeout(url, options, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, Object.assign({}, options, { signal: ctrl.signal })).finally(() => clearTimeout(timer));
}
function b64ToBytes(b64) {
  const padded = (b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function fetchPendingMessage() {
  const sub = await self.registration.pushManager.getSubscription();
  if (!sub) return null;
  rememberEndpoint(sub.endpoint);
  // Short time limit: if the server is restarting right now, a notification is still shown right
  // away. Otherwise iOS unsubscribes the device when nothing appears after a wake-up call.
  const res = await fetchWithTimeout('/api/pinn/push/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
    cache: 'no-store',
  }, 8000);
  if (!res.ok) return null;
  const data = await res.json();
  if (data && typeof data.badge === 'number') await applyBadge(data.badge);
  if (data && data.fallback && data.fallback.text) await rememberFallback(data.fallback);
  return data && data.notification ? data.notification : null;
}

// General note when no message can be fetched - in the profile's language (from the server, last
// known), otherwise in the device language.
const FALLBACK_URL = '/__pinn-push-ersatz';
const FALLBACK_TEXT = {
  de: 'Es gibt Neuigkeiten in pinn.',
  en: 'There’s something new in pinn.',
  fr: 'Il y a du nouveau dans pinn.',
  es: 'Hay novedades en pinn.',
};
async function rememberFallback(msg) {
  try {
    const c = await caches.open(META_CACHE);
    await c.put(FALLBACK_URL, new Response(JSON.stringify({ title: String(msg.title || msg.titel || 'pinn.'), text: String(msg.text || '') })));
  } catch (e) { /* ignore */ }
}
async function fallbackMessage() {
  let m = null;
  try {
    const c = await caches.open(META_CACHE);
    const r = await c.match(FALLBACK_URL);
    if (r) m = JSON.parse(await r.text());
  } catch (e) { m = null; }
  if (!m || !m.text) {
    const code = String((self.navigator && self.navigator.language) || 'de').slice(0, 2).toLowerCase();
    m = { title: 'pinn.', text: FALLBACK_TEXT[code] || FALLBACK_TEXT.de };
  }
  return { title: m.title || m.titel || 'pinn.', text: m.text, tag: 'pinn-allgemein', url: '/' };
}

// ---------- App badge (number on the app icon) ----------
async function applyBadge(n) {
  try {
    const nav = self.navigator;
    if (!nav || !('setAppBadge' in nav)) return;
    const v = Math.max(0, Math.floor(Number(n) || 0));
    if (v > 0) await nav.setAppBadge(v);
    else await nav.clearAppBadge();
  } catch (e) { /* ignore */ }
}

// iOS (and Safari) cancel the push subscription of a device when a wake-up call does not show a
// notification in time - after an update the server is often still starting. So the message is fetched
// with an overall time limit (including reading the answer), and a notification is shown in every case
// (since 1.160.2).
function withDeadline(promise, ms) {
  let timer = null;
  return Promise.race([promise, new Promise(res => { timer = setTimeout(() => res(null), ms); })])
    .finally(() => clearTimeout(timer));
}
async function showNextNotification(event) {
  try {
    await showNextNotificationInner(event);
  } catch (e) {
    // Last resort: a plain note, so the device keeps its registration
    try { await self.registration.showNotification('pinn.', { body: FALLBACK_TEXT.de, tag: 'pinn-allgemein', icon: '/apple-touch-icon.png', data: { url: '/' } }); } catch (e2) { /* nothing left to do */ }
  }
}
async function showNextNotificationInner(event) {
  let msg = null;
  try { if (event.data) msg = event.data.json(); } catch (e) { msg = null; }
  if (!msg) {
    try { msg = await withDeadline(fetchPendingMessage().catch(() => null), 7000); } catch (e) { msg = null; }
  }
  if (!msg) {
    try { msg = await withDeadline(fallbackMessage(), 1500); } catch (e) { msg = null; }
  }
  if (!msg) msg = { title: 'pinn.', text: FALLBACK_TEXT.de, tag: 'pinn-allgemein', url: '/' };
  const sos = String(msg.tag || '').indexOf('sos-') === 0;
  const opts = {
    body: msg.text || '',
    tag: msg.tag || undefined,
    icon: '/apple-touch-icon.png',
    badge: '/pinn-badge.png', // single-colour icon for the Android status bar
    data: { url: msg.url || '/' },
  };
  // Picture preview (chat photo, only when the family chat is not end-to-end encrypted); only Android shows it
  const picture = msg.image || msg.bild;   // "bild" until 2.0.0
  // Chat preview and, since 2.2.0, the door picture of the add-on "homeassistant" (both with a short-lived key in the address)
  // no backslashes in this worker: it is a template text, they would be lost (that broke it from 2.2.0 to 2.9)
  if (picture && ['/api/pinn/chat/vorschau?', '/api/pinn/homeassistant/picture?'].some(p => String(picture).indexOf(p) === 0)) opts.image = picture;
  if (sos) {
    // Emergency call: stays until someone reacts, vibrates long and alerts again
    opts.requireInteraction = true;
    opts.renotify = true;
    opts.silent = false;
    opts.vibrate = [600, 200, 600, 200, 600, 200, 1200, 300, 600, 200, 600];
    opts.timestamp = Date.now();
  }
  try {
    await self.registration.showNotification(msg.title || msg.titel || 'pinn.', opts);
  } catch (e) {
    // e.g. an option the device does not support: show it once more without extras
    await self.registration.showNotification(msg.title || msg.titel || 'pinn.', { body: opts.body, tag: opts.tag, icon: opts.icon, data: opts.data });
  }
  if (sos) await tellWindows({ type: 'pinn-sos', url: msg.url || '/' });
  // Open pinn. windows: reload the bell right away (the message is there now as well)
  await tellWindows({ type: 'pinn-push', url: msg.url || '/' });
}

// Tell open pinn. windows (e.g. show the SOS popup right away)
async function tellWindows(data) {
  try {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    windows.forEach(w => { try { w.postMessage(data); } catch (e) { /* ignore */ } });
  } catch (e) { /* ignore */ }
}

self.addEventListener('push', (event) => {
  event.waitUntil(showNextNotification(event));
});

// The app reports the current push address as soon as it registers the device with the server
self.addEventListener('message', (event) => {
  const d = event.data || {};
  if (d.type === 'pinn-endpoint' && d.endpoint) event.waitUntil(rememberEndpoint(String(d.endpoint)));
  if (d.type === 'pinn-badge' && typeof d.count === 'number') event.waitUntil(applyBadge(d.count));
});

// The browser replaced (or dropped) the push address: subscribe again by itself and report the new
// address to the server - without anyone having to open the app or enable it again.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const oldSub = event.oldSubscription || null;
    const alt = (oldSub && oldSub.endpoint) || await lastEndpoint();
    let neu = event.newSubscription || null;
    if (!neu) {
      try { neu = await self.registration.pushManager.getSubscription(); } catch (e) { neu = null; }
    }
    if (!neu) {
      let key = oldSub && oldSub.options ? oldSub.options.applicationServerKey : null;
      if (!key) {
        const r = await fetchWithTimeout('/api/pinn/push/key', { cache: 'no-store' }, 10000);
        const d = r.ok ? await r.json() : null;
        if (d && d.publicKey) key = b64ToBytes(d.publicKey);
      }
      if (!key) return;
      neu = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }
    if (!neu) return;
    if (alt && alt !== neu.endpoint) {
      await fetchWithTimeout('/api/pinn/push/subscription-renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ old: alt, new: neu.endpoint }),
        cache: 'no-store',
      }, 10000);
    }
    await rememberEndpoint(neu.endpoint);
  })().catch(() => { /* the device is matched again on the next app start */ }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of windows) {
      if (w.url.indexOf(self.location.origin) === 0 && 'focus' in w) {
        // Window is already open: pass on the target (e.g. ?sos=… opens the SOS popup)
        try { w.postMessage({ type: 'pinn-open', url: target }); } catch (e) { /* ignore */ }
        return w.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
`;
    const h = e.response.header();
    h.set("Content-Type", "application/javascript; charset=utf-8");
    h.set("Cache-Control", "no-cache, no-store, must-revalidate");
    h.set("Service-Worker-Allowed", "/");
    h.set("X-Content-Type-Options", "nosniff");
    return e.string(200, code);
});

// Single-colour status bar icon for Android notifications (96 x 96, white on transparent)
routerAdd("GET", "/pinn-badge.png", (e) => {
    const bytes = [
        137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,96,0,0,0,96,8,6,0,0,0,226,152,119,56,0,0,12,205,73,68,65,
        84,120,218,237,157,105,172,37,69,21,128,191,234,123,223,123,200,32,48,160,227,176,9,138,130,128,138,8,18,51,40,58,6,1,137,98,76,20,33,96,
        92,88,69,69,49,113,65,193,63,38,162,145,144,224,134,98,132,104,136,162,32,226,18,151,136,138,70,6,196,17,38,50,138,142,108,65,144,69,96,6,
        80,97,230,189,219,199,31,117,42,83,212,84,117,87,247,237,123,223,155,153,91,73,229,221,119,111,247,233,211,167,170,78,157,189,140,136,48,105,243,215,
        138,9,9,38,3,48,25,128,73,219,58,6,192,232,223,29,129,207,2,171,129,7,128,95,1,111,26,19,62,14,135,69,192,167,129,91,129,123,129,95,
        3,111,159,151,73,41,34,227,232,133,136,24,17,217,69,68,86,73,188,157,235,93,59,10,28,140,194,94,44,34,191,79,224,112,193,136,113,216,164,143,
        115,0,16,145,171,244,69,215,139,72,169,125,78,68,6,250,253,17,122,93,111,4,56,56,152,95,143,224,48,80,60,68,68,142,215,235,250,227,160,77,
        49,38,54,87,2,123,1,199,234,231,41,101,7,6,232,233,119,2,156,60,66,214,51,0,118,2,222,26,193,193,209,161,4,222,239,125,222,34,246,0,
        199,119,159,171,47,237,127,231,227,97,128,125,244,255,193,136,112,216,67,247,160,34,130,131,27,136,61,128,105,29,0,179,37,109,194,210,128,80,163,158,
        12,117,215,140,141,46,19,49,116,11,23,67,205,60,222,111,188,222,5,14,102,20,171,180,63,4,82,142,143,138,183,137,86,177,29,51,34,182,149,115,
        175,233,0,78,248,183,8,54,239,114,28,3,224,164,150,185,17,108,148,227,84,6,187,104,33,209,139,54,210,83,147,1,232,41,209,231,244,243,50,96,
        57,112,0,176,59,176,125,240,130,165,94,247,1,213,52,115,217,157,19,91,207,208,123,221,243,218,16,219,205,214,147,128,85,13,112,112,207,251,36,112,
        130,226,208,87,120,6,152,5,254,13,220,1,220,8,92,7,220,237,221,91,230,174,222,126,67,226,111,7,156,10,188,7,120,113,230,189,59,180,156,125,
        187,2,251,119,52,91,183,107,136,131,187,110,207,26,28,142,0,78,7,254,11,252,4,184,8,184,33,152,72,67,111,194,142,248,71,3,43,129,11,149,
        248,226,177,162,129,183,36,93,159,213,191,131,150,124,123,78,239,223,16,129,157,219,7,45,112,240,219,134,10,28,6,222,251,47,82,91,210,10,224,18,
        157,116,101,206,202,45,50,248,253,64,151,226,207,128,125,61,194,24,93,65,61,237,69,162,155,33,55,250,46,186,105,185,169,87,225,208,243,222,95,148,
        78,162,28,226,6,224,101,250,93,175,45,11,114,155,237,133,192,217,10,204,68,238,73,73,65,14,33,105,176,218,76,176,2,92,31,70,130,49,67,110,
        180,49,28,66,19,134,241,8,61,11,236,167,251,222,209,192,77,222,68,206,30,0,71,252,143,40,241,103,245,90,19,33,124,47,49,202,14,246,84,203,
        151,95,164,48,250,140,87,220,246,39,205,118,53,56,148,145,201,53,165,180,91,172,251,194,43,129,59,83,123,66,191,130,231,47,3,62,231,73,0,38,
        50,179,122,202,31,111,214,135,60,225,173,20,209,251,238,108,41,119,175,4,46,215,193,47,34,146,141,143,135,4,43,72,2,130,60,216,82,122,186,214,
        219,3,220,247,83,192,46,192,129,42,40,16,97,53,125,165,219,179,129,43,148,150,18,193,159,148,233,120,90,68,86,171,121,118,46,176,153,59,211,241,
        6,17,185,80,68,246,205,52,189,46,15,238,143,193,188,101,196,230,223,131,37,221,28,14,247,136,200,54,25,176,182,23,145,183,137,200,159,18,116,18,
        17,153,213,191,31,79,153,217,83,192,223,17,0,8,145,188,87,68,14,11,156,29,61,181,161,199,58,34,114,168,222,91,70,16,157,211,239,87,4,206,
        147,42,152,185,189,231,189,248,11,61,66,149,145,119,43,69,228,31,222,245,169,231,251,14,155,105,17,185,36,49,8,206,215,240,184,136,44,201,245,7,
        24,224,189,145,13,204,45,157,181,192,145,192,245,186,28,11,79,10,152,139,116,183,249,252,21,120,200,187,54,220,176,13,240,187,64,153,73,193,108,210,
        7,158,212,118,183,178,196,152,233,96,78,175,89,225,177,148,212,243,125,41,112,22,56,13,184,52,178,217,26,189,246,153,170,12,102,185,36,15,78,44,
        39,247,221,73,122,221,84,11,111,212,153,193,242,156,245,86,217,253,34,178,171,206,126,51,66,143,216,241,21,56,60,174,171,196,52,112,75,22,218,103,
        68,100,141,55,235,195,149,117,115,46,11,58,47,178,156,28,192,85,67,184,12,221,11,125,76,68,254,19,12,238,42,17,57,104,12,254,216,194,155,8,
        107,3,28,110,19,145,195,91,226,224,216,236,41,53,251,193,129,225,189,38,18,25,247,67,172,235,208,223,217,157,36,116,14,54,162,161,223,82,62,119,
        162,216,243,128,195,85,84,187,13,27,25,49,151,171,190,119,228,34,221,77,77,9,59,1,107,84,110,127,178,37,14,142,85,239,4,220,174,94,55,159,
        133,151,10,247,116,213,148,43,197,208,189,34,74,145,219,43,86,12,105,38,118,122,195,93,218,99,132,25,117,115,56,220,7,124,179,35,28,28,177,31,
        1,254,2,28,22,152,34,28,189,246,203,209,3,22,39,6,64,244,1,195,218,233,7,129,45,93,134,177,167,47,32,28,10,133,123,95,5,141,118,201,
        25,128,34,49,186,165,103,26,46,58,176,173,203,2,112,141,118,137,67,223,51,224,165,218,204,48,42,122,9,60,230,89,63,39,109,211,85,85,55,0,
        89,54,18,169,176,15,189,94,121,247,84,160,254,87,185,255,164,194,224,150,50,35,132,223,27,207,70,99,34,215,86,153,20,194,205,208,36,96,196,222,
        67,34,123,131,169,241,61,191,160,194,247,96,114,6,192,36,254,47,128,111,77,38,122,35,15,98,237,228,238,87,88,248,104,248,219,164,61,125,69,208,
        118,5,76,226,136,198,216,250,45,34,7,38,57,77,29,70,94,180,25,0,51,161,241,104,87,64,89,35,106,149,17,41,69,34,188,79,34,18,70,142,
        228,100,90,172,50,137,192,73,73,55,41,201,76,42,62,215,193,149,128,166,166,107,87,157,179,11,157,3,124,95,239,27,4,34,99,47,18,23,84,122,
        190,83,137,136,114,18,33,126,81,161,103,152,136,242,84,6,226,101,72,168,88,192,148,212,16,189,137,77,9,239,253,7,88,31,250,155,19,14,121,211,
        150,5,57,228,254,73,115,23,227,214,214,170,204,53,50,172,20,52,163,35,223,31,50,90,97,75,101,231,141,163,248,154,110,194,18,4,39,77,90,156,
        229,14,37,215,79,8,59,207,98,168,116,236,252,200,209,43,202,14,225,149,13,222,161,107,120,141,233,215,239,192,190,145,35,37,228,198,159,214,169,247,
        93,194,163,67,120,99,211,132,165,33,79,220,27,235,132,40,34,114,179,35,234,29,216,100,233,42,249,223,233,16,251,3,59,39,196,78,119,221,237,216,
        4,240,58,120,96,99,93,159,229,57,103,66,203,105,169,240,30,108,169,159,180,74,212,190,39,18,55,227,162,6,222,149,145,67,235,162,4,46,18,145,
        167,164,190,61,166,142,250,152,51,220,69,39,108,35,34,151,39,130,186,194,246,168,136,156,81,1,207,40,188,239,36,156,231,97,123,216,123,239,34,195,
        49,127,89,36,166,202,61,231,154,220,184,160,182,198,184,190,206,154,19,128,179,216,152,238,25,118,241,120,255,246,88,71,255,242,72,72,183,139,15,58,
        11,56,209,187,47,213,75,172,75,245,98,224,32,207,25,238,195,19,224,67,192,241,129,134,30,195,177,212,21,119,25,54,36,191,204,160,129,12,43,5,
        153,33,118,120,247,240,55,120,46,204,84,184,184,211,82,93,30,193,242,200,51,28,143,62,50,208,188,83,221,193,19,224,168,200,59,58,120,71,5,102,
        21,147,192,209,193,3,27,197,145,51,9,135,22,67,165,35,103,68,209,48,47,215,100,228,42,228,194,51,49,255,107,128,95,19,120,210,34,187,102,36,
        3,96,198,236,65,234,58,195,82,90,250,53,204,168,244,163,162,133,182,55,31,10,76,217,241,51,100,161,228,84,23,45,210,150,70,149,223,59,78,13,
        188,28,161,134,187,217,178,32,179,192,157,64,131,133,192,130,138,6,10,94,83,245,189,223,33,158,117,240,250,45,224,21,227,210,132,135,49,69,24,207,
        38,110,188,16,192,186,153,213,7,30,174,128,183,214,203,43,48,153,240,254,85,1,239,209,6,240,74,133,183,110,20,236,183,235,77,216,201,213,95,83,
        249,121,38,35,133,116,70,7,236,138,10,105,227,43,250,219,116,38,188,251,176,158,59,147,96,29,95,110,0,111,26,27,61,253,227,10,120,99,47,214,
        81,53,0,5,182,44,192,145,192,121,216,104,235,212,94,51,192,134,167,159,7,220,19,49,224,185,21,116,45,240,22,108,214,230,210,68,238,175,131,119,
        43,240,9,108,41,129,20,188,159,99,19,171,207,6,150,4,202,92,152,44,126,51,214,21,251,120,166,129,113,222,205,209,110,21,92,167,125,186,66,252,
        19,79,211,76,205,126,7,239,26,237,51,129,98,36,145,188,222,28,120,223,211,62,93,161,116,149,25,248,45,168,21,64,224,164,22,234,131,85,115,170,
        140,136,103,23,90,223,49,188,13,25,251,94,19,159,197,72,253,1,69,11,177,205,116,36,147,207,23,188,193,40,107,28,245,199,80,64,73,230,161,246,
        220,124,194,91,16,44,136,136,19,166,206,216,85,118,4,175,240,44,167,57,34,117,87,240,58,27,0,233,128,5,153,150,137,110,210,1,188,50,19,222,
        160,67,120,99,141,13,205,37,228,75,85,204,219,187,34,113,66,128,191,1,159,199,186,38,77,69,216,224,50,172,35,101,105,141,219,242,22,224,124,108,
        82,120,21,188,99,176,9,214,59,87,72,85,3,224,143,10,111,109,230,32,72,163,223,26,186,36,207,172,113,73,186,26,209,251,136,200,58,201,111,15,
        136,200,94,145,4,105,151,143,188,76,107,83,228,182,213,34,178,99,36,233,219,193,59,86,154,181,155,68,100,81,77,18,121,142,75,242,7,195,186,36,
        115,248,190,96,75,29,236,0,60,229,229,148,165,250,83,192,115,176,101,139,83,54,151,15,99,211,162,214,103,194,59,0,56,206,19,55,195,25,248,81,
        79,68,174,131,183,30,120,5,240,198,8,60,134,53,102,54,221,3,250,153,15,95,234,25,196,122,153,245,121,118,175,128,183,164,33,188,18,91,130,56,
        181,143,44,246,106,61,20,153,240,118,27,151,57,186,11,224,77,67,244,234,120,235,160,33,188,162,102,147,45,91,230,0,207,187,57,122,36,78,137,49,
        215,170,110,91,27,90,22,194,10,40,230,201,33,211,181,11,209,44,20,143,93,49,162,208,68,211,241,0,20,155,145,246,43,147,172,199,250,201,34,204,
        111,217,227,145,135,167,55,213,132,203,14,3,125,115,34,154,123,45,226,92,139,113,173,128,97,75,198,195,198,58,205,131,204,146,98,133,106,156,41,252,
        86,235,231,156,18,101,78,151,248,67,196,97,227,8,255,119,175,6,116,29,60,135,199,159,59,96,95,102,212,82,144,19,23,191,170,4,157,241,234,110,
        166,250,12,214,113,115,89,68,220,115,226,236,103,148,104,57,240,166,128,43,177,94,175,16,158,51,57,156,139,141,120,206,129,215,7,190,161,56,230,136,
        163,141,132,137,166,182,160,103,100,22,46,90,7,188,22,27,0,187,79,226,16,4,167,224,220,6,124,91,103,163,137,120,184,12,54,124,253,85,216,160,
        223,221,19,105,162,70,103,236,74,224,234,196,187,56,120,171,129,67,20,191,37,21,239,63,192,86,190,189,58,67,87,113,191,77,15,171,9,63,89,1,
        96,207,6,213,163,254,135,173,36,56,172,50,230,224,61,12,124,177,163,240,196,66,7,245,130,14,165,27,241,170,190,215,101,155,86,14,192,186,72,14,
        175,99,85,135,100,154,114,37,168,167,76,6,235,146,142,224,73,198,38,92,242,244,138,89,117,240,6,153,66,199,14,108,44,235,31,131,253,80,206,30,
        176,38,81,77,170,84,35,215,161,153,58,129,52,168,237,41,153,132,200,173,19,42,13,11,115,215,193,203,17,121,13,240,26,108,198,77,202,116,178,38,
        103,0,174,175,40,188,84,0,159,26,101,164,216,102,220,92,226,71,149,180,185,50,103,0,126,129,61,17,162,8,102,146,75,84,59,6,107,58,158,13,
        66,78,216,74,83,82,167,117,165,156,138,77,50,9,75,20,184,141,255,78,221,208,107,247,128,187,216,120,194,233,32,184,198,137,97,23,99,3,149,174,
        12,98,65,101,43,43,202,52,135,245,41,28,11,124,41,17,138,233,246,155,31,169,96,146,117,154,234,235,42,42,192,150,158,183,236,124,61,157,148,173,
        180,47,210,74,195,169,130,224,254,65,161,47,138,193,136,85,206,117,172,230,167,216,92,175,185,196,169,25,120,50,250,53,192,111,116,245,172,175,40,128,
        39,65,173,206,148,180,35,45,180,242,58,39,124,234,108,49,201,244,73,24,239,16,208,61,176,197,89,143,99,163,207,59,150,198,228,104,119,169,178,237,
        77,242,141,99,3,224,120,255,243,213,164,176,109,197,126,49,104,121,196,20,91,88,185,202,94,133,168,123,63,246,176,135,71,98,118,175,162,226,198,59,
        128,119,123,34,168,36,196,175,114,51,62,216,141,33,207,150,41,43,136,239,254,158,136,13,20,142,26,40,139,154,24,251,171,128,15,122,44,104,144,16,
        177,250,13,148,36,50,143,13,92,136,27,186,4,239,92,212,148,69,126,167,178,230,126,106,130,198,88,80,172,6,206,105,216,152,250,126,144,251,59,105,
        155,154,192,123,42,33,158,172,19,184,178,182,82,221,0,248,131,240,106,224,11,216,243,177,124,149,191,139,19,75,55,87,197,139,72,168,202,111,129,247,
        97,171,168,215,22,182,202,25,0,95,50,154,6,78,193,158,243,248,146,201,164,127,154,180,179,2,155,201,243,221,38,21,86,114,7,32,4,56,173,118,
        143,99,128,151,99,77,186,219,70,98,41,83,230,224,176,210,98,89,81,243,57,85,157,208,47,6,24,19,37,37,242,123,170,230,115,153,60,102,42,93,
        57,241,9,236,153,52,55,2,191,100,163,67,169,81,105,157,38,3,48,105,76,142,52,159,12,192,164,77,6,96,139,106,255,7,136,133,26,191,23,203,
        20,113,0,0,0,0,73,69,78,68,174,66,96,130
    ];
    const h = e.response.header();
    h.set("Cache-Control", "public, max-age=86400");
    h.set("X-Content-Type-Options", "nosniff");
    return e.blob(200, "image/png", bytes);
});
