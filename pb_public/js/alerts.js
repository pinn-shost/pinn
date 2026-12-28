/* pinn. – Push notifications (js/alerts.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: personal push notifications per profile: state and wish on the device (pushWanted, setPushWanted), device checks (pushSupported, isStandaloneApp, isAppleMobile, isAndroidDevice), offering the app install on Android, service worker and subscription (getPushRegistration, currentPushSubscription, sendSubscriptionToServer), enabling/disabling (enablePushOnThisDevice, disablePushOnThisDevice), automatic re-registration (syncPushSubscription, syncPushSubscriptionSoon), the one-tap offer when that is not possible (offerPushRestore, hidePushRestore) and Settings → Notifications (renderPushSettings with test and options). Server side: pb_hooks/pinn-push.js. The file is deliberately not called push.js: browser ad blockers and DNS filters often block that file name. */

/* ==========================================================
   Push notifications (personal per profile, see pb_hooks/pinn-push.js)
   ========================================================== */
let pushConfig = null;
let pushRegPromise = null;
let pushLastError = '';
let pushAutoSyncEnabled = false; // only after the app has started (not for the main admin)
let pushLastAutoSync = 0;
let pushSyncRunning = null;

// Remembers on the device that notifications are wanted. If the registration gets lost
// (server restart, update, new server key, the browser swaps the push address), the
// app registers the device again by itself the next time it opens. Only "Deaktivieren" or logging out clears it.
const LS_PUSH_WANTED = 'pinn.pushWanted';
function pushWanted() {
  try { return localStorage.getItem(LS_PUSH_WANTED) === '1'; } catch (e) { return false; }
}
function setPushWanted(on) {
  try {
    if (on) localStorage.setItem(LS_PUSH_WANTED, '1');
    else localStorage.removeItem(LS_PUSH_WANTED);
  } catch (e) { /* ignore */ }
}

function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
function isStandaloneApp() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
function isAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isAndroidDevice() {
  return /Android/i.test(navigator.userAgent || '');
}
// Android/Chrome: offer installing as an app. Chrome fires "beforeinstallprompt" as soon as pinn.
// can be installed (manifest with icons, service worker, HTTPS) – the event is remembered and
// only triggered on a tap in Settings → Notifications.
let pwaInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pwaInstallPrompt = e;
  updateAndroidInstallUi();
});
window.addEventListener('appinstalled', () => {
  pwaInstallPrompt = null;
  updateAndroidInstallUi();
});
function updateAndroidInstallUi() {
  const box = document.getElementById('pushAndroidInstallBox');
  if (!box) return;
  const show = isAndroidDevice() && !isStandaloneApp() && pushSupported();
  box.classList.toggle('hidden', !show);
  document.getElementById('pushAndroidInstallBtn').classList.toggle('hidden', !show || !pwaInstallPrompt);
  document.getElementById('pushAndroidInstallManual').classList.toggle('hidden', !show || !!pwaInstallPrompt);
}
function base64UrlToUint8Array(b64) {
  const padded = (b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
function deviceLabel() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || isAppleMobile()) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Browser';
}
function pushWithTimeout(promise, ms, message) {
  let timer = null;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); }),
  ]).finally(() => clearTimeout(timer));
}
function sameKey(a, b) {
  if (!a || !b) return false;
  const x = new Uint8Array(a), y = new Uint8Array(b);
  if (x.length !== y.length) return false;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

// Register the service worker exactly once and wait for an ACTIVE worker.
// iOS rejects pushManager.subscribe() as long as the worker is not active yet.
function getPushRegistration() {
  if (!('serviceWorker' in navigator)) return Promise.reject(new Error(tk('account.push.err.noServiceWorker')));
  if (!pushRegPromise) {
    pushRegPromise = (async () => {
      let reg = null;
      try { reg = await navigator.serviceWorker.getRegistration('/'); } catch (e) { reg = null; }
      if (!reg) reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      if (reg.active) return reg;
      return await pushWithTimeout(navigator.serviceWorker.ready, 15000, tk('account.push.err.swNotStarting'));
    })().catch(e => { pushRegPromise = null; throw e; });
  }
  return pushRegPromise;
}
async function currentPushSubscription() {
  if (!pushSupported()) return null;
  try {
    const reg = await getPushRegistration();
    if (!reg || !reg.pushManager) return null;
    return await reg.pushManager.getSubscription();
  } catch (e) {
    return null;
  }
}
async function sendSubscriptionToServer(sub) {
  const j = sub.toJSON();
  // Readable device name (same as in the device management; since 1.147.0)
  const label = typeof pinnDeviceName === 'function' ? pinnDeviceName() : deviceLabel();
  await postJson('/api/pinn/push/subscription', { endpoint: j.endpoint, keys: j.keys, device: label });
  // Tell the service worker the current address (for a later change of address)
  try {
    const reg = await getPushRegistration();
    const worker = (reg && reg.active) || navigator.serviceWorker.controller;
    if (worker) worker.postMessage({ type: 'pinn-endpoint', endpoint: j.endpoint });
  } catch (e) { /* ignore */ }
}
// Last known notification settings of this profile (since 1.160.2): if the server cannot be reached for a moment,
// the settings card still shows the switches instead of an empty card
const LS_PUSH_SETTINGS = 'pinn.pushSettings';
// Keys of the settings in English since 2.0.0; a copy stored by an older version is moved once
const PUSH_FORMER_KEYS = { termine: 'events', vorlauf: 'lead', ohneZuweisung: 'unassigned', tagesuebersicht: 'dailySummary',
  uhrzeit: 'summaryTime', tagesHaushalt: 'dailyHousehold', zuweisungen: 'assignments', alleErledigt: 'allDone', kindAufgabe: 'kidTask',
  kindAlle: 'kidAllDone', pwAlle: 'boardAll', pwMich: 'boardMe', pwAntworten: 'boardReplies', pwErinnerung: 'boardReminder',
  vorrat: 'pantry', muell: 'waste', muellZeit: 'wasteTime' };
function pushSettingsNew(st) {
  if (!st || typeof st !== 'object') return st;
  const out = {};
  Object.keys(st).forEach(k => {
    const n = PUSH_FORMER_KEYS[k] || k;
    if (n !== k && Object.prototype.hasOwnProperty.call(st, n)) return;
    out[n] = st[k];
  });
  return out;
}
function cachedPushSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_PUSH_SETTINGS) || 'null');
    const u = currentUser();
    return raw && raw.settings && u && raw.user === u.id ? pushSettingsNew(raw.settings) : null;
  } catch (e) { return null; }
}
function cachePushSettings(settings) {
  try {
    const u = currentUser();
    if (u && settings) localStorage.setItem(LS_PUSH_SETTINGS, JSON.stringify({ user: u.id, settings }));
  } catch (e) { /* ignore */ }
}
async function loadPushConfig() {
  const res = await apiFetch('/api/pinn/push/config', { cache: 'no-store' });
  const cfg = await res.json();
  if (!cfg || typeof cfg !== 'object' || !cfg.settings) throw new Error((cfg && (cfg.error || cfg.message)) || tk('common.noConnection'));
  pushConfig = cfg;
  cachePushSettings(cfg.settings);
  return pushConfig;
}

// Works with the promise variant and the old callback variant (older Safari versions)
function requestNotificationPermission() {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v || Notification.permission); } };
    try {
      const p = Notification.requestPermission(finish);
      if (p && typeof p.then === 'function') p.then(finish, () => finish(Notification.permission));
    } catch (e) {
      finish(Notification.permission);
    }
  });
}

function pushSubscribeErrorText(e) {
  const name = (e && e.name) || '';
  const msg = (e && e.message) || String(e || '');
  if (name === 'NotAllowedError') {
    if (isAppleMobile()) return tk('account.push.err.iosRejected');
    if (isAndroidDevice()) return tk('account.push.err.androidRejected');
    return tk('account.push.err.notAllowed');
  }
  if (name === 'InvalidStateError' || name === 'AbortError') {
    return tk('account.push.err.subscribeRetry', { error: name + ': ' + msg });
  }
  return tk('account.push.err.subscribeFailed', { error: (name ? '(' + name + ') ' : '') + msg });
}

async function enablePushOnThisDevice() {
  // Ask for permission first - Safari requires this to follow the tap directly
  const permission = await requestNotificationPermission();
  if (permission === 'denied') {
    throw new Error(tk(isAppleMobile() ? 'account.push.err.blockedIos'
      : (isAndroidDevice() ? 'account.push.err.blockedAndroid' : 'account.push.err.blockedBrowser')));
  }
  if (permission !== 'granted') throw new Error(tk('account.push.err.dismissed'));

  if (!pushConfig || !pushConfig.publicKey) await loadPushConfig();
  if (!pushConfig.available || !pushConfig.publicKey) throw new Error(pushConfig.message || tk('account.push.err.serverUnavailable'));

  const reg = await getPushRegistration();
  if (!reg || !reg.pushManager) throw new Error(tk('account.push.err.deviceUnsupported'));
  const key = base64UrlToUint8Array(pushConfig.publicKey);

  let sub = null;
  try { sub = await reg.pushManager.getSubscription(); } catch (e) { sub = null; }
  if (sub && sub.options && sub.options.applicationServerKey && !sameKey(sub.options.applicationServerKey, key)) {
    // The server key has changed (e.g. key file regenerated) -> register again
    try { await sub.unsubscribe(); } catch (e) { /* ignore */ }
    sub = null;
  }
  if (!sub) {
    try {
      sub = await pushWithTimeout(
        reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }),
        20000, tk('account.push.err.serviceTimeout'));
    } catch (e) {
      throw new Error(e && e.name ? pushSubscribeErrorText(e) : (e.message || String(e)));
    }
  }
  if (!sub) throw new Error(tk('account.push.err.noAddress'));

  setPushWanted(true);
  try {
    await sendSubscriptionToServer(sub);
  } catch (e) {
    throw new Error(tk('account.push.err.serverRegister', { error: e.message }));
  }
  hidePushRestore();
  return sub;
}
async function disablePushOnThisDevice() {
  setPushWanted(false);
  hidePushRestore();
  const sub = await currentPushSubscription();
  if (!sub) return;
  try { await postJson('/api/pinn/push/subscription-delete', { endpoint: sub.endpoint }); } catch (e) { /* ignore */ }
  try { await sub.unsubscribe(); } catch (e) { /* ignore */ }
}
// On app start and when returning to the app: update the service worker, assign the subscription to the
// logged-in profile and - if wanted but lost - register again.
// Result: the current subscription or null.
// opts.offer: if the device wants notifications but cannot be registered again by itself (e.g. iOS
// asks for a tap), show the one-tap offer at the bottom (only at app start, see js/appstart.js).
// May this device register again without a tap? Yes if the permission is "granted"; on an iPhone/iPad web app
// also with "default", because iOS reports the permission of web apps unreliably after an update (since 1.160.2)
function pushMayResubscribe() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  return Notification.permission === 'default' && isAppleMobile() && isStandaloneApp() && pushWanted();
}
function syncPushSubscription(opts) {
  if (!pushSupported() || !window.isSecureContext) return Promise.resolve(null);
  if (pushSyncRunning) return pushSyncRunning;
  const offer = !!(opts && opts.offer);
  pushSyncRunning = (async () => {
    try {
      const reg = await getPushRegistration();
      if (!reg || !reg.pushManager) return null;
      try { reg.update().catch(() => { /* ignore */ }); } catch (e) { /* ignore */ }
      let sub = null;
      try { sub = await reg.pushManager.getSubscription(); } catch (e) { sub = null; }
      if (sub) setPushWanted(true); // remember devices that were already activated
      if (Notification.permission === 'denied') return sub;

      let cfg = null;
      try { cfg = await loadPushConfig(); } catch (e) { cfg = null; }
      // The server remembers per device whether notifications were on (since 1.150.4) - this also
      // covers a device whose app storage was cleared
      if (!sub && cfg && cfg.wasOn) setPushWanted(true);
      if (!pushWanted()) return sub;
      const serverKey = cfg && cfg.available && cfg.publicKey ? base64UrlToUint8Array(cfg.publicKey) : null;
      if (sub && serverKey && sub.options && sub.options.applicationServerKey && !sameKey(sub.options.applicationServerKey, serverKey)) {
        // The server has a new key -> register the device again with the new key
        try { await sub.unsubscribe(); } catch (e) { /* ignore */ }
        sub = null;
      }
      // iOS web apps do not always report a permission that was given (it may say "default") - there the
      // device tries to register again by itself as well; a refusal just ends in the one-tap offer below
      if (!sub && serverKey && pushMayResubscribe()) {
        try {
          sub = await pushWithTimeout(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey }),
            20000, tk('account.push.err.timeout'));
        } catch (e) { sub = null; }
      }
      if (sub) { await sendSubscriptionToServer(sub); hidePushRestore(); }
      else if (offer && cfg && cfg.available) offerPushRestore();
      return sub;
    } catch (e) {
      return null; // next attempt the next time the app opens
    }
  })().finally(() => { pushSyncRunning = null; pushLastAutoSync = Date.now(); });
  return pushSyncRunning;
}

// One-tap offer at the bottom of the screen (since 1.150.4): the device had notifications on, but its
// registration is gone (e.g. iOS dropped it after an update) and cannot be renewed without a tap.
// A tap on "Switch on" registers the device again right here - no detour via the settings.
// "Later" only hides it until the next start; switching notifications off in the settings ends the wish.
let pushRestoreOffered = false;
function hidePushRestore() {
  const el = document.getElementById('pushRestoreBar');
  if (el) el.remove();
}
function offerPushRestore() {
  if (pushRestoreOffered || document.getElementById('pushRestoreBar')) return;
  if (!pushAutoSyncEnabled || !pushWanted() || Notification.permission === 'denied') return;
  pushRestoreOffered = true;
  const bar = document.createElement('div');
  bar.id = 'pushRestoreBar';
  bar.setAttribute('role', 'status');
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:270;padding:0 1rem calc(env(safe-area-inset-bottom, 0px) + 0.75rem);pointer-events:none;';
  const inner = document.createElement('div');
  inner.style.cssText = 'max-width:28rem;margin:0 auto;pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem 0.6rem;' +
    'padding:0.75rem 0.9rem;border-radius:1rem;background:var(--c-pine);color:#fff;font-size:0.875rem;line-height:1.35;box-shadow:0 12px 32px -10px rgba(0,0,0,0.35);';
  const text = document.createElement('span');
  text.style.cssText = 'flex:1 1 12rem;min-width:0;';
  text.textContent = '🔔 ' + tk('account.push.restore.text');
  const btnOn = document.createElement('button');
  btnOn.type = 'button';
  btnOn.textContent = tk('account.push.restore.on');
  btnOn.style.cssText = 'flex-shrink:0;border:0;border-radius:0.6rem;padding:0.45rem 0.8rem;background:#fff;color:var(--c-pine);font-weight:600;font-size:0.875rem;cursor:pointer;';
  const btnLater = document.createElement('button');
  btnLater.type = 'button';
  btnLater.textContent = tk('account.push.restore.later');
  btnLater.style.cssText = 'flex-shrink:0;border:1px solid rgba(255,255,255,0.55);border-radius:0.6rem;padding:0.4rem 0.7rem;background:transparent;color:#fff;font-size:0.875rem;cursor:pointer;';
  btnOn.addEventListener('click', async () => {
    btnOn.disabled = true;
    btnLater.disabled = true;
    text.textContent = tk('account.push.activating');
    try {
      await enablePushOnThisDevice();
      pushLastError = '';
      hidePushRestore();
    } catch (e) {
      text.textContent = (e && e.message) || tk('account.push.activateFailed');
      btnOn.disabled = false;
      btnLater.disabled = false;
    }
  });
  btnLater.addEventListener('click', hidePushRestore);
  inner.append(text, btnOn, btnLater);
  bar.appendChild(inner);
  document.body.appendChild(bar);
}
// When returning to the app / when the network is back (at most every 10 minutes)
function syncPushSubscriptionSoon() {
  if (!pushAutoSyncEnabled || !pb.authStore.isValid) return;
  if (Date.now() - pushLastAutoSync < 10 * 60 * 1000) return;
  pushLastAutoSync = Date.now();
  syncPushSubscription();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncPushSubscriptionSoon(); });
// After an update a new service worker takes over - check right away that this device is still registered
// for notifications (and register it again if not), instead of only on the next app start (since 1.160.2)
try {
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('controllerchange', () => {
    pushRegPromise = null;
    if (!pushAutoSyncEnabled || !pb.authStore.isValid) return;
    pushLastAutoSync = Date.now();
    setTimeout(() => { syncPushSubscription({ offer: true }); }, 1500);
  });
} catch (e) { /* ignore */ }
window.addEventListener('online', () => { pushLastAutoSync = 0; syncPushSubscriptionSoon(); });

function fillPushSettingsForm(st) {
  document.getElementById('pushOptEvents').checked = !!st.events;
  document.getElementById('pushOptLead').value = String(st.lead);
  document.getElementById('pushOptDailySummary').checked = !!st.dailySummary;
  document.getElementById('pushOptSummaryTime').value = st.summaryTime || '07:00';
  document.getElementById('pushOptDailyHousehold').checked = st.dailyHousehold !== false;
  document.getElementById('pushOptAssignments').checked = !!st.assignments;
  document.getElementById('pushOptUnassigned').checked = !!st.unassigned;
  document.getElementById('pushOptAllDone').checked = st.allDone !== false;
  document.getElementById('pushOptKidTask').checked = st.kidTask !== false;
  document.getElementById('pushOptKidAllDone').checked = st.kidAllDone !== false;
  document.getElementById('pushOptBoardMe').checked = st.boardMe !== false;
  document.getElementById('pushOptChat').checked = st.chat !== false;
  document.getElementById('pushOptBoardAll').checked = st.boardAll !== false;
  document.getElementById('pushOptBoardReplies').checked = st.boardReplies !== false;
  document.getElementById('pushOptBoardReminder').checked = st.boardReminder !== false;
  document.getElementById('pushOptPantry').checked = st.pantry !== false;
  document.getElementById('pushOptUpdates').checked = st.updates !== false;
  // Update messages only matter for admins (the server sends them only to those allowed to update)
  document.getElementById('pushUpdatesWrap').classList.toggle('hidden', !isCurrentUserAdmin());
  document.getElementById('pushOptWaste').checked = st.waste !== false;
  document.getElementById('pushOptWasteTime').value = st.wasteTime || '18:00';
  document.getElementById('pushOptWasteTime').disabled = st.waste === false;
  document.getElementById('pushOptQuiet').checked = st.quiet === true;
  document.getElementById('pushOptQuietFrom').value = st.quietFrom || '21:00';
  document.getElementById('pushOptQuietTo').value = st.quietTo || '07:00';
  ['pushOptQuietFrom', 'pushOptQuietTo'].forEach(id => { document.getElementById(id).disabled = st.quiet !== true; });
  document.getElementById('pushOptLead').disabled = !st.events;
  document.getElementById('pushOptSummaryTime').disabled = !st.dailySummary;
  document.getElementById('pushOptDailyHousehold').disabled = !st.dailySummary;
}
function readPushSettingsForm() {
  return {
    events: document.getElementById('pushOptEvents').checked,
    lead: parseInt(document.getElementById('pushOptLead').value, 10),
    dailySummary: document.getElementById('pushOptDailySummary').checked,
    summaryTime: document.getElementById('pushOptSummaryTime').value || '07:00',
    dailyHousehold: document.getElementById('pushOptDailyHousehold').checked,
    assignments: document.getElementById('pushOptAssignments').checked,
    unassigned: document.getElementById('pushOptUnassigned').checked,
    animation: !(pushConfig && pushConfig.settings && pushConfig.settings.animation === false), // set under Settings → task animation
    allDone: document.getElementById('pushOptAllDone').checked,
    kidTask: document.getElementById('pushOptKidTask').checked,
    kidAllDone: document.getElementById('pushOptKidAllDone').checked,
    boardMe: document.getElementById('pushOptBoardMe').checked,
    chat: document.getElementById('pushOptChat').checked,
    boardAll: document.getElementById('pushOptBoardAll').checked,
    boardReplies: document.getElementById('pushOptBoardReplies').checked,
    boardReminder: document.getElementById('pushOptBoardReminder').checked,
    pantry: document.getElementById('pushOptPantry').checked,
    updates: document.getElementById('pushOptUpdates').checked,
    waste: document.getElementById('pushOptWaste').checked,
    wasteTime: document.getElementById('pushOptWasteTime').value || '18:00',
    quiet: document.getElementById('pushOptQuiet').checked,
    quietFrom: document.getElementById('pushOptQuietFrom').value || '21:00',
    quietTo: document.getElementById('pushOptQuietTo').value || '07:00',
  };
}

let pushRenderSeq = 0;
let pushRenderRetry = null;
async function renderPushSettings(knownSub) {
  // Several callers may render at the same time (settings, profile switch, dashboard) - only the newest run
  // may change the card, an older one that finishes later must not hide its buttons again
  const seq = ++pushRenderSeq;
  const stale = () => seq !== pushRenderSeq;
  clearTimeout(pushRenderRetry);
  const status = document.getElementById('pushStatus');
  const who = document.getElementById('pushWhoText');
  const enableBtn = document.getElementById('pushEnableBtn');
  const disableBtn = document.getElementById('pushDisableBtn');
  const testBtn = document.getElementById('pushTestBtn');
  const box = document.getElementById('pushSettingsBox');
  const iosHint = document.getElementById('pushIosHint');
  const androidBrowserHint = document.getElementById('pushAndroidBrowserHint');
  const androidBatteryHint = document.getElementById('pushAndroidBatteryHint');
  [enableBtn, disableBtn, testBtn].forEach(b => b.classList.add('hidden'));
  [androidBrowserHint, androidBatteryHint].forEach(el => el.classList.add('hidden'));
  status.classList.remove('text-red-500');
  updateAndroidInstallUi();

  const me = currentMember();
  who.textContent = me ? tk('account.push.who', { name: me.name }) : tk('account.push.notLinked');

  let configOk = true;
  try {
    await loadPushConfig();
  } catch (e) {
    configOk = false;
  }
  if (stale()) return;
  if (!configOk) {
    // No answer from the server right now: keep the card complete with the last known settings and the
    // state of this device, and try again shortly
    const known = (pushConfig && pushConfig.settings) || cachedPushSettings();
    if (known) { fillPushSettingsForm(known); box.classList.remove('hidden'); }
    let sub = null;
    if (pushSupported() && window.isSecureContext && Notification.permission !== 'denied') sub = knownSub || await currentPushSubscription();
    if (stale()) return;
    status.textContent = (sub ? tk('account.push.activeHere') + ' · ' : '') + tk('common.noConnection');
    if (sub) { disableBtn.classList.remove('hidden'); testBtn.classList.remove('hidden'); }
    else if (pushSupported() && window.isSecureContext) enableBtn.classList.remove('hidden');
    pushRenderRetry = setTimeout(() => {
      const card = document.getElementById('pushSection');
      if (card && !card.classList.contains('hidden') && card.offsetParent !== null) renderPushSettings();
    }, 4000);
    return;
  }
  fillPushSettingsForm(pushConfig.settings || {});
  box.classList.remove('hidden');
  if (!pushConfig.available) {
    status.textContent = tk('account.push.serverUnavailableDetail', { error: pushConfig.message || tk('common.unknownError') });
    return;
  }
  if (!window.isSecureContext) {
    status.textContent = tk('account.push.httpsOnly');
    return;
  }
  if (!pushSupported()) {
    const needsHomeScreen = isAppleMobile() && !isStandaloneApp();
    iosHint.classList.toggle('hidden', !needsHomeScreen);
    androidBrowserHint.classList.toggle('hidden', !isAndroidDevice());
    status.textContent = tk(needsHomeScreen ? 'account.push.notYetPossible'
      : (isAppleMobile() ? 'account.push.iosTooOld' : 'account.push.browserUnsupported'));
    return;
  }
  iosHint.classList.add('hidden');
  androidBatteryHint.classList.toggle('hidden', !isAndroidDevice());

  // Check the subscription independently of Notification.permission - iOS does not always report the
  // permission in web apps reliably.
  let sub = knownSub || (Notification.permission !== 'denied' ? await currentPushSubscription() : null);
  if (stale()) return;
  let lostSub = false;
  if (!sub && pushWanted() && pushMayResubscribe()) {
    // Wanted, but the registration got lost -> silently register again
    sub = await syncPushSubscription();
    if (sub) { try { await loadPushConfig(); } catch (e) { /* ignore */ } }
    else lostSub = true;
    if (stale()) return;
  }

  if (sub) {
    // The device is registered - make sure the server knows it too (if it was removed
    // there, e.g. after the push service rejected it, it is added again here).
    let serverErr = '';
    try {
      await sendSubscriptionToServer(sub);
      await loadPushConfig();
    } catch (e) {
      serverErr = e.message || tk('common.unknownError');
    }
    if (stale()) return;
    const others = Math.max(0, (pushConfig.devices || 0) - 1);
    if (serverErr) {
      status.textContent = tk('account.push.onButNotRegistered', { error: serverErr });
      status.classList.add('text-red-500');
      enableBtn.classList.remove('hidden');
      disableBtn.classList.remove('hidden');
      return;
    }
    if (pushLastError) {
      status.textContent = pushLastError;
      status.classList.add('text-red-500');
    } else {
      status.textContent = others ? tk('account.push.activeHereAndOthers', { n: others }) : tk('account.push.activeHere');
    }
    disableBtn.classList.remove('hidden');
    testBtn.classList.remove('hidden');
    return;
  }
  const others = Math.max(0, pushConfig.devices || 0);
  if (Notification.permission === 'denied') {
    status.textContent = tk(isAppleMobile() ? 'account.push.blockedIosReopen'
      : (isAndroidDevice() ? 'account.push.blockedAndroidReopen' : 'account.push.blockedBrowserDevice'));
    status.classList.add('text-red-500');
    return;
  }
  if (pushLastError) {
    status.textContent = pushLastError;
    status.classList.add('text-red-500');
  } else if (lostSub) {
    status.textContent = tk('account.push.lostRegistration');
    status.classList.add('text-red-500');
  } else {
    status.textContent = others ? tk('account.push.inactiveHereActiveOthers', { n: others }) : tk('account.push.inactiveHere');
  }
  enableBtn.classList.remove('hidden');
  if (others) testBtn.classList.remove('hidden');
}

document.getElementById('pushEnableBtn').addEventListener('click', async () => {
  const status = document.getElementById('pushStatus');
  const btn = document.getElementById('pushEnableBtn');
  btn.disabled = true;
  status.classList.remove('text-red-500');
  status.textContent = tk('account.push.activating');
  try {
    const sub = await enablePushOnThisDevice();
    pushLastError = '';
    await renderPushSettings(sub);
    if (!pushLastError) {
      status.classList.remove('text-red-500');
    }
  } catch (e) {
    pushLastError = (e && e.message) || tk('account.push.activateFailed');
    await renderPushSettings();
  } finally {
    btn.disabled = false;
  }
});
document.getElementById('pushAndroidInstallBtn').addEventListener('click', async () => {
  if (!pwaInstallPrompt) { updateAndroidInstallUi(); return; }
  const p = pwaInstallPrompt;
  pwaInstallPrompt = null;
  try {
    p.prompt();
    await p.userChoice;
  } catch (e) { /* cancelled */ }
  updateAndroidInstallUi();
});
document.getElementById('pushDisableBtn').addEventListener('click', async () => {
  pushLastError = '';
  await disablePushOnThisDevice();
  renderPushSettings();
});
document.getElementById('pushTestBtn').addEventListener('click', async () => {
  const status = document.getElementById('pushStatus');
  const btn = document.getElementById('pushTestBtn');
  btn.disabled = true;
  status.classList.remove('text-red-500');
  status.textContent = tk('account.push.testSending');
  try {
    let sub = await currentPushSubscription();
    // register the device with the server (again) before the test
    if (sub) await sendSubscriptionToServer(sub);
    let r = null;
    try {
      r = await postJson('/api/pinn/push/test', {});
    } catch (e) {
      // The push service no longer knows the old device address -> register again and send once more
      if (sub && /nicht mehr angemeldet|kein Gerät angemeldet|neu aktivieren/i.test(e.message || '')) {
        status.textContent = tk('account.push.reregistering');
        try { await postJson('/api/pinn/push/subscription-delete', { endpoint: sub.endpoint }); } catch (e2) { /* ignore */ }
        try { await sub.unsubscribe(); } catch (e2) { /* ignore */ }
        sub = await enablePushOnThisDevice();
        status.textContent = tk('account.push.testSending');
        r = await postJson('/api/pinn/push/test', {});
      } else {
        throw e;
      }
    }
    pushLastError = '';
    status.textContent = tk('account.push.testSent', { n: r.sent }) +
      (Array.isArray(r.errors) && r.errors.length ? ' ' + tk('account.push.testNote', { details: r.errors.join(' | ') }) : '');
  } catch (e) {
    status.textContent = e.message;
    status.classList.add('text-red-500');
  } finally {
    btn.disabled = false;
  }
});
let pushSettingsSaveTimer = null;
document.querySelectorAll('.push-opt').forEach(el => el.addEventListener('change', () => {
  const st = readPushSettingsForm();
  fillPushSettingsForm(st);
  if (pushConfig) pushConfig.settings = { ...(pushConfig.settings || {}), ...st };
  const info = document.getElementById('pushSettingsStatus');
  clearTimeout(pushSettingsSaveTimer);
  pushSettingsSaveTimer = setTimeout(async () => {
    try {
      const r = await postJson('/api/pinn/push/settings', { settings: st });
      if (pushConfig) pushConfig.settings = r.settings;
      cachePushSettings(r.settings || st);
      info.textContent = tk('common.saved');
      setTimeout(() => { info.textContent = ''; }, 1500);
    } catch (e) {
      info.textContent = e.message;
    }
  }, 400);
}));

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('alerts');
