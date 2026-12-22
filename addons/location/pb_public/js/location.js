/* pinn. add-on "location" – js/location.js
   Add-on "Location" (since pinn. 1.175.0; until 1.174 part of js/family.js of the core). Classic script, loaded by pinn.
   (js/extensions.js) after the page has loaded – it shares the global scope with pinn. Registers itself at the end of this file.

   Family → Location (not for guest accounts): one shared map with everyone who shares their location. Live locations (newer than
   15 min.) blink red. Filter (chips), follow (map follows the person) and trail of the last hours. Known places (home, school …)
   with push on arrival/departure, "I'm on my way" with automatic end when arriving home. The family's admins manage the devices.
   Server: pb_hooks/location.pb.js + pinn-location.js of this add-on. Phones send directly to pinn. (pinn. itself or "Traccar Client"
   in the background); the Traccar container is only used for GPS trackers.

   What stays in the core (js/family.js): the family page with its tabs, the SOS (button, popup, query /api/pinn/sos), the map
   itself (famCreateMap, tiles via pb_hooks/map.pb.js) and the small helpers famColor, famAgo, famAttr, famNow, famSkew,
   famMyMemberId, famPickMap, famModalState, famOpenModal … The core asks this add-on only through its services (provides at the end):
   famStartPolling, famStopPolling, famRefreshLive, famHomePoint, famDetailLocHtml and famLocationAllowed of the core forward to them.
   Kept names (famDevices, famDevice, famPlace, famIsLive, famShowOnMap …): the add-ons "Pets" (GPS tracker of a pet) and "Chat"
   (location in a message) use them while this add-on is switched on – see COMPATIBILITY.md. */
var FAM_POLL_MS = 15000;
var FAM_POLL_FOLLOW_MS = 8000;
var FAM_LIVE_MS = 15 * 60 * 1000;
var LS_FAM_STATUS = 'pinn.location.status';
var FAM_PLACE_EMOJIS = ['🏠', '🏫', '🏢', '🌳', '🐕', '🏥', '🛒', '⚽', '👵', '🏊', '🎵', '⛪', '🚉', '📍'];
/* ---------- State ---------- */
var famStatus = null;
var famStatusErr = '';
var famStatusLoading = false;
var famPollTimer = null;
var famHidden = new Set();     // devices hidden on the map
var famFollow = '';            // followed device
var famTrailHours = 0;
var famTrail = null;           // { device, hours, points, at }
var famFollowFree = false;     // moved/zoomed by hand while following: trail stays, map does not jump back
var famSelected = '';          // tapped device (info line below the map)
var famAddress = {};           // device ID -> { lat, lon, name }
var famMap = null;
var famMapHost = null;
var famFitted = false;
/* ---------- Helpers ---------- */
function famDevices() { return (famStatus && Array.isArray(famStatus.devices)) ? famStatus.devices : []; }
function famDevice(id) { return famDevices().find(g => g.id === id) || null; }
function famDeviceForMember(mid) {
  const list = famDevices().filter(g => g.memberId === mid);
  return list.filter(g => g.position).sort((a, b) => b.position.time - a.position.time)[0] || list[0] || null;
}
function famPlaces() { return (famStatus && Array.isArray(famStatus.places)) ? famStatus.places : []; }
function famPlace(id) { return id ? (famPlaces().find(o => o.id === id) || null) : null; }
function famHome() { return famPlaces().find(o => o.home) || null; }
function famIsLive(g) { return !!(g && g.sharing && g.position && famNow() - g.position.time < FAM_LIVE_MS); }
function famOnWay(g) { return !!(g && famStatus && famStatus.onWay && famStatus.onWay[g.id]); }
function famMyDevice() {
  const mid = famMyMemberId();
  if (!mid) return null;
  return famDevices().find(g => g.memberId === mid && g.type === 'phone') || famDevices().find(g => g.memberId === mid) || null;
}
function famDeviceColor(g) { const m = g ? memberById(g.memberId) : null; return famColor(m); }
function famDeviceName(g) { const m = g ? memberById(g.memberId) : null; return m ? memberLabel(m) : (g ? g.name : ''); }
function famOsmandUrl() { return location.origin + '/api/pinn/ortung/osmand'; }
function famNewUniqueId() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  const arr = new Uint32Array(8);
  try { crypto.getRandomValues(arr); } catch (e) { for (let i = 0; i < 8; i++) arr[i] = Math.floor(Math.random() * 1e9); }
  for (let i = 0; i < 8; i++) s += abc[arr[i] % abc.length];
  return 'pinn-' + s;
}
/* ---------- Server ---------- */
// Answer of /status. The add-on "Pets" 1.x (GPS tracker of a pet) still reads some former keys from the devices, places and
// positions: hidden getters (PINN_API_KEYS), until it is adapted.
function famTakeStatus(data) {
  famStatus = data || null;
  try {
    if (famStatus && window.PINN_API_KEYS) window.PINN_API_KEYS.formerGetters(famStatus, 0, { sharing: 'teilen', place: 'ort', places: 'orte', home: 'zuhause', onWay: 'unterwegs' });
  } catch (e) { /* ignore */ }
}
// Refusals of the server: { error (English), code } – known codes are shown in the language of the app
var LOC_ERR = {
  id_chars: 'loc.err.idChars', id_taken: 'loc.err.idTaken', id_short: 'loc.err.idShort', device_exists: 'loc.err.deviceExists',
  too_many: 'loc.err.tooMany', not_linked: 'loc.err.notLinked', home_fixed: 'loc.err.homeFixed', no_home: 'loc.tipSetAddressUnder',
  no_position: 'loc.locationUnavailable', no_spot: 'loc.pleaseTapPlaceMap', no_name: 'common.needName',
  trackers_traccar: 'loc.trackersNeedContainer', traccar_away: 'loc.trackersNeedContainer', traccar_off: 'loc.trackersNeedContainer', no_profile: 'wb.noProfile', question_gone: 'wb.questionGone',
};
function locErrText(body, fallback) {
  const key = body && LOC_ERR[body.code];
  return key ? tk(key) : ((body && (body.error || body.message)) || fallback || tk('common.actionFailed'));
}
async function locPost(url, payload) {
  const res = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(locErrText(body));
  return body;
}
async function famLoadStatus() {
  if (!famLocationAllowed()) { famStatus = null; return; }
  if (famStatusLoading) return;
  famStatusLoading = true;
  try {
    const res = await apiFetch('/api/pinn/location/status', { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (res.status === 404) {
      famStatusErr = tk('family.locationNotInstalledServer');
      if (!famStatus) famTakeStatus({ devices: [], places: [], onWay: {}, connected: false });
    } else if (!res.ok) {
      famStatusErr = locErrText(body, tk('family.locationsNotRetrievableRight'));
    } else {
      if (body.problem && LOC_ERR[body.problemCode]) body.problem = tk(LOC_ERR[body.problemCode]);
      famTakeStatus(body);
      famStatusErr = '';
      shopCacheFromStatus(body); // Remember shops with an address for lists as well
      try { shareFromStatus(); } catch (e) { /* ignore */ }
      if (body.now) famSkew = Number(body.now) - Date.now();
      try { localStorage.setItem(LS_FAM_STATUS, JSON.stringify({ family: (currentUser() && currentUser().family) || '', data: body })); } catch (e) { /* ignore */ }
    }
  } catch (e) {
    famStatusErr = tk('app.offline');
    if (!famStatus) {
      try {
        const c = JSON.parse(localStorage.getItem(LS_FAM_STATUS) || 'null');
        if (c && c.family === ((currentUser() && currentUser().family) || '')) famTakeStatus(c.data);
      } catch (e2) { /* ignore */ }
    }
  } finally {
    famStatusLoading = false;
  }
  if (famFollow && famTrailHours) famLoadTrail(false);
  famRefreshLive();
  try { if (currentView === 'overview') renderFamilyTile(); ofsRefreshSheet(); } catch (e) { /* overview not built yet */ }
}
function locStartPolling() {
  locStopPolling();
  if (!famLocationAllowed()) return;
  const tick = async () => {
    if (currentView !== 'family' || !famPollWanted()) { locStopPolling(); return; }
    if (document.visibilityState === 'visible') await famLoadStatus();
    if (currentView !== 'family') return;
    const ms = (window.pinnRuhe && window.pinnRuhe()) ? 60 * 1000 : (famFollow ? FAM_POLL_FOLLOW_MS : FAM_POLL_MS);
    famPollTimer = setTimeout(tick, ms);
  };
  tick();
}
function locStopPolling() { clearTimeout(famPollTimer); famPollTimer = null; }
async function famPost(path, payload) {
  return locPost('/api/pinn/location/' + path, payload);
}
async function famLoadTrail(force) {
  if (!famFollow || !famTrailHours) { famTrail = null; famDrawMap(); return; }
  if (!force && famTrail && famTrail.device === famFollow && famTrail.hours === famTrailHours && Date.now() - famTrail.at < 60000) return;
  try {
    const r = await locPost('/api/pinn/location/track', { device: famFollow, hours: famTrailHours });
    famTrail = { device: famFollow, hours: famTrailHours, points: Array.isArray(r.points) ? r.points : [], at: Date.now() };
  } catch (e) {
    famTrail = null;
  }
  famDrawMap();
}
/* ==========================================================
   Tab "Location": map, chips, info, notes, own location
   ========================================================== */
function famAttachMap() {
  const slot = document.getElementById('famMapSlot');
  if (!slot) return;
  if (!famMapHost) {
    famMapHost = document.createElement('div');
    famMapHost.className = 'fam-map-host';
    famMap = famCreateMap(famMapHost, {
      fitBtn: true,
      centerBtn: true,
      onMarker: (id) => { famSelected = famSelected === id ? '' : id; famDrawMap(); famRenderInfo(); },
      onTap: () => { if (famSelected) { famSelected = ''; famDrawMap(); famRenderInfo(); } },
      // Moved/zoomed by hand while following: following and trail stay on, but the map no longer
      // jumps back to the person – ◎ brings them back to the centre
      onUserMove: () => { if (famFollow && !famFollowFree) { famFollowFree = true; if (famMap) famMap.showCenter(true); } },
      onFit: () => { famFollowFree = !!famFollow; famFitAll(); famDrawMap(); },
      onCenter: () => { famFollowFree = false; if (famMap) famMap.showCenter(false); famDrawMap(); },
    });
  }
  slot.appendChild(famMapHost);
  requestAnimationFrame(() => { if (famMap) famMap.render(); });
}
function famVisibleDevices() {
  return famDevices().filter(g => g.sharing && g.position && !famHidden.has(g.id));
}
// Home for the map: from the location data, otherwise from Settings → Home (core: famHomePoint asks for it)
function locHomePoint() {
  if (famStatus && famStatus.home && isFinite(famStatus.home.lat)) return famStatus.home;
  const h = famHome();
  if (h) return h;
  return homeInfo && isFinite(homeInfo.lat) ? homeInfo : null;
}
// Map start: home in the centre, zoomed out far enough that everyone nearby (up to 30 km) is visible
function famStartView() {
  if (!famMap) return;
  const home = famHomePoint();
  if (!home) { famFitAll(); return; }
  const hl = Number(home.lat), ho = Number(home.lon);
  const pts = [[hl, ho]];
  famVisibleDevices().forEach(g => {
    const la = g.position.lat, lo = g.position.lon;
    if (Math.abs(la - hl) > 0.3 || Math.abs(lo - ho) > 0.45) return;
    pts.push([la, lo], [2 * hl - la, 2 * ho - lo]);
  });
  if (pts.length === 1) famMap.setView(hl, ho, 15);
  else famMap.fit(pts, 16);
}
function famFitAll() {
  if (!famMap) return;
  const pts = famVisibleDevices().map(g => [g.position.lat, g.position.lon]);
  const home = famHome();
  if (!pts.length && home) pts.push([home.lat, home.lon]);
  if (!pts.length) famPlaces().forEach(o => pts.push([o.lat, o.lon]));
  if (pts.length) famMap.fit(pts, 16);
  else famMap.setView(51.1657, 10.4515, 6);
}
function famMarkerHtml(g) {
  const m = memberById(g.memberId);
  const live = famIsLive(g);
  const sosA = sosActiveFor(g.memberId);
  return `<div class="fm-mk${live || sosA ? ' live' : ' stale'}${sosA ? ' sos' : ''}${famSelected === g.id ? ' sel' : ''}" style="--fam:${famAttr(famColor(m))}">
    <div class="fm-mk-ava">${m ? famAvatarInner(m) : `<span class="fam-ava-in">${escapeHtml(g.emoji || '📍')}</span>`}</div>
    <div class="fm-mk-lbl">${sosA ? '🆘 ' : ''}${escapeHtml(famDeviceName(g))}${famOnWay(g) ? ' 🚶' : ''}</div>
  </div>`;
}
function famDrawMap() {
  if (!famMap || !document.getElementById('famMapSlot')) return;
  const devs = famVisibleDevices();
  const placeMarks = famPlaces().map(o => ({ lat: o.lat, lon: o.lon, html: `<div class="fm-place">${escapeHtml(o.emoji || '📍')}</div>`, cls: 'is-place' }));
  if (famPin) placeMarks.push({ lat: famPin.lat, lon: famPin.lon, html: `<div class="fm-place">📍</div><div class="fm-mk-lbl">${escapeHtml(famPin.label || tk('chat.loc.label'))}</div>`, cls: 'is-place' });
  const devMarks = devs.slice().sort((a, b) => (a.id === famSelected) - (b.id === famSelected)).map(g => ({ id: g.id, lat: g.position.lat, lon: g.position.lon, html: famMarkerHtml(g) }));
  famMap.setMarkers(placeMarks.concat(devMarks));
  famMap.setCircles(famPlaces().map(o => ({ lat: o.lat, lon: o.lon, r: Number(o.radius) || 150, color: o.home ? '#2F7D4F' : '#00374A', dash: !o.home })));
  const tr = famTrail && famTrail.device === famFollow && famTrailHours ? famTrail.points : [];
  const g = famFollow ? famDevice(famFollow) : null;
  const linePts = tr.map(p => [p[0], p[1]]);
  if (g && g.position && linePts.length) linePts.push([g.position.lat, g.position.lon]);
  famMap.setLine(linePts);
  if (!g) famFollowFree = false;
  famMap.showCenter(!!g && famFollowFree);
  if (g && g.position) { if (!famFollowFree) famMap.setView(g.position.lat, g.position.lon, Math.max(famMap.zoom(), 15)); }
  else if (!famFitted && famStatus && !famPin) { famFitted = true; famStartView(); }
  if (famPin && famPinFocus) { famPinFocus = false; famMap.setView(famPin.lat, famPin.lon, 16); }
}
function famRenderChips() {
  const wrap = document.getElementById('famChips');
  if (!wrap) return;
  const devs = famDevices().filter(g => g.sharing && g.position);
  if (!devs.length) { wrap.innerHTML = ''; wrap.classList.add('hidden'); return; }
  wrap.classList.remove('hidden');
  const chips = devs.map(g => {
    const m = memberById(g.memberId);
    const on = !famHidden.has(g.id);
    return `<button type="button" class="fz-filter-chip${on ? ' active' : ''}" data-famchip="${famAttr(g.id)}">${famIsLive(g) ? '<span class="fam-dot"></span>' : ''}${escapeHtml((m && m.avatar) ? m.avatar + ' ' : '')}${escapeHtml(famDeviceName(g))}</button>`;
  }).join('');
  const follow = `<select id="famFollowSel" class="fam-sel" aria-label="${escapeHtml(tk('family.followPerson'))}">
      <option value="">${tk('family.follow')}</option>
      ${devs.map(g => `<option value="${famAttr(g.id)}"${famFollow === g.id ? ' selected' : ''}>${escapeHtml(famDeviceName(g))}</option>`).join('')}
    </select>`;
  const trail = famFollow ? `<select id="famTrailSel" class="fam-sel" aria-label="${escapeHtml(tk('family.showTrail'))}">
      ${[[0, tk('family.trailOff')], [1, tk('family.trailHours', { n: 1 })], [3, tk('family.trailHours', { n: 3 })], [8, tk('family.trailHours', { n: 8 })], [24, tk('family.trailHours', { n: 24 })]].map(([v, l]) => `<option value="${v}"${famTrailHours === v ? ' selected' : ''}>〰 ${l}</option>`).join('')}
    </select>` : '';
  wrap.innerHTML = follow + trail + chips;
}
function famRenderInfo() {
  const box = document.getElementById('famInfo');
  if (!box) return;
  const g = famSelected ? famDevice(famSelected) : null;
  if (famPin && !(g && g.position && g.sharing)) {
    box.innerHTML = `<div class="fam-info"><div class="flex items-start gap-3"><div class="min-w-0 flex-1"><div class="font-medium text-sm">📍 ${escapeHtml(famPin.label || tk('chat.loc.label'))}</div><div class="text-xs text-ink/60 mt-0.5">${escapeHtml(tk('chat.loc.fromChat'))}</div></div></div><div class="flex flex-wrap gap-2 mt-2"><button type="button" class="fz-mini-btn" data-famact="pin-clear">${escapeHtml(tk('chat.loc.removePin'))}</button></div></div>`;
    const clr = box.querySelector('[data-famact="pin-clear"]');
    if (clr) clr.addEventListener('click', () => { famPin = null; famDrawMap(); famRenderInfo(); });
    return;
  }
  if (!g || !g.position || !g.sharing) { box.innerHTML = ''; return; }
  const p = g.position;
  const pl = famPlace(p.place);
  const live = famIsLive(g);
  const addr = famAddress[g.id] && Math.abs(famAddress[g.id].lat - p.lat) < 0.0002 && Math.abs(famAddress[g.id].lon - p.lon) < 0.0002 ? famAddress[g.id].name : '';
  const facts = [
    live ? ('<span class="text-red-600 font-medium">' + tk('family.live') + '</span>') : '',
    famAgo(p.time),
    p.battery != null ? (p.charging ? '🔌 ' : '🔋 ') + p.battery + ' %' : '',
    p.speed ? '🏃 ' + PINN_REGION.fmtSpeed(p.speed) : '',
    p.accuracy ? '± ' + PINN_REGION.fmtSmall(p.accuracy) : '',
  ].filter(Boolean).join(' · ');
  const nav = isAppleMobile()
    ? `https://maps.apple.com/?ll=${p.lat},${p.lon}&q=${encodeURIComponent(famDeviceName(g))}`
    : `geo:${p.lat},${p.lon}?q=${p.lat},${p.lon}(${encodeURIComponent(famDeviceName(g))})`;
  box.innerHTML = `<div class="fam-info">
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <div class="font-medium text-sm">${escapeHtml(famDeviceName(g))}${famOnWay(g) ? (' ' + tk('family.wayHome2')) : ''}</div>
        <div class="text-xs text-ink/60 mt-0.5">${pl ? escapeHtml(pl.emoji + ' ' + pl.name) + ' · ' : ''}${facts}</div>
        ${addr ? `<div class="text-xs text-ink/60 mt-1">📮 ${escapeHtml(addr)}</div>` : ''}
      </div>
    </div>
    <div class="flex flex-wrap gap-2 mt-2">
      <button type="button" class="fz-mini-btn${famFollow === g.id ? ' primary' : ''}" data-famact="follow" data-id="${famAttr(g.id)}">👁 ${famFollow === g.id ? tk('family.stopFollowing') : tk('family.follow2')}</button>
      ${addr ? '' : `<button type="button" class="fz-mini-btn" data-famact="address" data-id="${famAttr(g.id)}">${tk('family.address')}</button>`}
      <a class="fz-mini-btn" href="${famAttr(nav)}" target="_blank" rel="noopener">${tk('family.navigation')}</a>
      ${memberById(g.memberId) ? `<button type="button" class="fz-mini-btn" data-famopen="${famAttr(g.memberId)}">${tk('family.profile')}</button><button type="button" class="fz-mini-btn" data-fampass="${famAttr(g.memberId)}">${tk('family.emergencyCard')}</button>` : ''}
    </div>
  </div>`;
}
function famRenderNote() {
  const box = document.getElementById('famNote');
  const stamp = document.getElementById('famStamp');
  if (stamp) stamp.textContent = famStatusLoading && !famStatus ? tk('family.loading') : (famStatusErr === 'offline' ? tk('app.offline') : (famStatus ? (tk('family.updated') + ' ') + new Date().toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' }) : ''));
  if (!box) return;
  const notes = [];
  if (famStatusErr && famStatusErr !== 'offline') notes.push(['urgent', '⚠️', escapeHtml(famStatusErr)]);
  else if (famStatusErr === 'offline') notes.push(['warn', '📴', tk('family.noConnectionServerShowing')]);
  if (famStatus && famStatus.connected === false && famStatus.problem && !famStatusErr) notes.push(['urgent', '⚠️', escapeHtml(famStatus.problem)]);
  else if (famStatus && famStatus.problem && !famStatusErr && isCurrentUserAdmin()) notes.push(['warn', '🛰️', escapeHtml(famStatus.problem)]);
  if (famStatus && !famDevices().some(g => g.sharing && g.position)) {
    notes.push(['', '⏳', tk('loc.noLocationsTapShare', { btn: '<b>' + tk('family.shareLocation') + '</b>' }) +
      (isCurrentUserAdmin() ? ' ' + tk('loc.setupTrackersUnder', { btn: '<b>' + tk('family.location') + '</b>' }) : '')]);
  }
  if (famStatus && famDevices().length && !famPlaces().length && famCanEdit()) {
    notes.push(['', '🏠', (tk('family.tipUnder') + ' <b>' + tk('family.places') + '</b> ' + tk('family.homeThenNotificationsArrival'))]);
  }
  box.innerHTML = notes.length ? `<div class="flex flex-col gap-2 mt-3">${notes.map(([cls, ic, t]) => `<div class="fz-note-box ${cls}"><span>${ic}</span><span class="text-xs leading-relaxed">${t}</span></div>`).join('')}</div>` : '';
}
// "until 6:30 pm" / "until you are home" / "until you stop it" – duration of a share
function famShareUntil(g, du) {
  if (!g || !g.sharing) return '';
  if (g.endAtHome) return du ? tk('loc.untilYouAreHome') : tk('loc.untilArrivalHome');
  if (g.until) {
    const d = new Date(g.until);
    const today = new Date().toDateString() === d.toDateString();
    return tk('loc.untilTime', { time: (today ? '' : d.toLocaleDateString(sysLocale(), { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' ') + tk('cal.timeAt', { time: d.toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' }) }) });
  }
  return du ? tk('loc.untilYouStop') : '';
}
function famMyPhone() {
  const mid = famMyMemberId();
  return mid ? (famDevices().find(g => g.memberId === mid && g.type === 'phone') || null) : null;
}
function famRenderMine() {
  const box = document.getElementById('famMine');
  if (!box) return;
  const mid = famMyMemberId();
  if (!mid || isCurrentUserGuest()) { box.innerHTML = ''; return; }
  // locations not loaded yet: the SOS button (core) is there at once
  if (!famStatus) { box.innerHTML = `<div class="fam-card">${sosButtonHtml('family')}</div>`; sosBelowWire(box, 'family'); return; }
  const g = famMyPhone();
  const onWay = famOnWay(g);
  const permanent = !!(g && g.sharing && !g.onceOnly);
  const once = !!(g && g.onceOnly);
  const p = g ? g.position : null;
  const appFresh = !!(p && p.source === 'app' && famNow() - p.time < 30 * 60 * 1000);
  const source = p ? (p.source === 'app' ? ' · ' + tk('loc.fromTraccar') : (p.source === 'pinn' || p.source === 'once') ? ' · ' + tk('loc.fromPinn') : '') : '';
  const until = famShareUntil(g, true);
  let head;
  if (permanent) {
    head = `<div class="flex items-start gap-2 mb-2"><span class="fam-dot" style="margin-top:6px"></span><div class="min-w-0">
        <div class="text-sm font-medium">${tk('loc.youSendPermanently')}${until ? ' · ' + escapeHtml(until) : ''}</div>
        <div class="text-[11px] text-ink/50 mt-0.5">${p ? (tk('family.lastTime') + ' ') + escapeHtml(famAgo(p.time)) + escapeHtml(source) : tk('loc.noLocationArrivedYet')} · ${tk('loc.nothingSentStanding')}</div>
      </div></div>`;
  } else if (once) {
    head = `<p class="text-xs text-ink/60 mb-2">${tk('loc.sentOnceVisible', { ago: escapeHtml(famAgo(p.time)), until: escapeHtml(until) })}</p>`;
  } else {
    head = `<p class="text-xs text-ink/55 mb-2">${tk('loc.familyDoesntSeeYou')}${g && g.lastReport && g.lastReport.source === 'app' && famNow() - g.lastReport.time < 24 * 3600 * 1000 ? ' ' + tk('loc.traccarSetUpShownWhen') : ''}</p>`;
  }
  const bg = permanent && !appFresh
    ? `<div class="fz-note-box mb-2"><span>💤</span><span class="text-xs">${tk('loc.whilePinnOpen')}</span></div>`
    : '';
  box.innerHTML = `<div class="fam-card">
    <div class="fz-h">${tk('family.myLocation')}</div>
    ${head}
    ${bg}
    <label class="fz-check"><input type="checkbox" data-famact="permanent"${permanent ? ' checked' : ''} /><span>${tk('loc.sendPermanently')}<span class="block text-[11px] text-ink/45">${tk('loc.familySeesLiveDuration')}</span></span></label>
    <label class="fz-check"><input type="checkbox" id="famMinePush"${famSharePushPref() ? ' checked' : ''} /><span>🔔 ${tk('loc.notifyFamilyPush')}<span class="block text-[11px] text-ink/45">${tk('loc.whenSwitchingOnSos')}</span></span></label>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="fz-mini-btn primary" data-famact="once">📍 ${tk('loc.sendOnce')}</button>
      ${permanent ? '<button type="button" class="fz-mini-btn" data-famact="share">⏱ ' + tk('loc.changeDuration') + '</button>' : ''}
      <button type="button" class="fz-mini-btn${onWay ? ' primary' : ''}" data-famact="on_way" data-on="${onWay ? '0' : '1'}">${onWay ? tk('family.endWayHome') : tk('family.imMyWayHome')}</button>
      ${g ? `<button type="button" class="fz-mini-btn" data-famact="guide" data-id="${famAttr(g.id)}">⚙︎ ${tk('loc.backgroundApp')}</button>` : ''}
    </div>
    ${sosButtonHtml('family')}
    ${onWay ? `<p class="text-[11px] text-ink/45 mt-2">${tk('family.familyHasBeenNotified')}</p>` : ''}
  </div>`;
  sosBelowWire(box, 'family');
}
// Parts of the tab that change with new locations (without rebuilding the map) – the core calls it from famRefreshLive
// (it redraws the people, the location card of a profile and the "live" marker itself)
function locRefreshLive() {
  if (currentView !== 'family' || !document.getElementById('famMapSlot')) return;
  famRenderMine();
  famRenderChips();
  famDrawMap();
  famRenderInfo();
  famRenderNote();
}
// Location card of a person (profile and emergency pass of the core)
function locMemberCardHtml(m) {
  if (!m || !famLocationAllowed()) return '';
  const g = famDeviceForMember(m.id);
  if (!g) return '';
  const p = g.sharing ? g.position : null;
  const pl = p ? famPlace(p.place) : null;
  const live = famIsLive(g);
  const own = g.memberId === famMyMemberId();
  const canToggle = own || isCurrentUserAdmin();
  return `<div class="fam-card">
    <div class="fz-h">${tk('family.location2')}</div>
    <div class="text-sm">${!g.sharing ? tk('family.locationNotShared') : p ? `${live ? ('<span class="text-red-600 font-medium">' + tk('family.live') + '</span> · ') : ''}${pl ? escapeHtml(pl.emoji + ' ' + pl.name) + ' · ' : ''}${escapeHtml(famAgo(p.time))}${p.battery != null ? ' · 🔋 ' + p.battery + ' %' : ''}` : tk('family.noLocationReceivedYet')}</div>
    ${famOnWay(g) ? ('<div class="text-xs text-ink/60 mt-1">' + tk('family.wayHome') + '</div>') : ''}
    ${g.sharing && famShareUntil(g) ? `<div class="text-xs text-ink/60 mt-1">⏱ ${g.onceOnly ? tk('loc.sentOnceVisibleUntil', { until: escapeHtml(famShareUntil(g)) }) : tk('loc.sharedUntil', { until: escapeHtml(famShareUntil(g)) })}</div>` : ''}
    <div class="flex flex-wrap gap-2 mt-2">
      ${p ? `<button type="button" class="fz-mini-btn primary" data-famact="showmap" data-id="${famAttr(g.id)}">${tk('family.showMap')}</button>` : ''}
      ${canToggle ? `<label class="fz-check" style="margin:0;align-items:center"><input type="checkbox" data-famshare="${famAttr(g.id)}"${g.sharing && !g.onceOnly ? ' checked' : ''} /><span>${tk('loc.sendPermanently')}</span></label>` : ''}
    </div>
  </div>`;
}
/* ---------- Setup: devices (admins) ---------- */
function famOpenSetup() {
  if (!isCurrentUserAdmin()) return;
  const devs = famDevices();
  const trackersOff = devs.some(g => g.type === 'tracker') && famStatus && famStatus.traccar && famStatus.traccar !== 'on';
  const ok = famStatus && !famStatusErr && !trackersOff;
  const rows = devs.map(g => {
    const m = memberById(g.memberId);
    const p = g.position;
    return `<div class="fz-pick-row">
      <span class="fam-ava sm" style="--fam:${famAttr(famColor(m))}">${m ? famAvatarInner(m) : `<span class="fam-ava-in">${escapeHtml(g.emoji || '📍')}</span>`}</span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(famDeviceName(g))} <span class="text-ink/45 font-normal">· ${g.type === 'tracker' ? tk('loc.gpsTracker') : tk('settings.display.phone')}</span></div>
        <div class="text-[11px] text-ink/50 truncate">ID ${escapeHtml(g.uniqueId || '')} · ${!g.sharing ? tk('loc.sharingOff') : p ? escapeHtml(tk('loc.statusLastSeen')) + ' ' + escapeHtml(famAgo(p.time)) : tk('loc.noLocationYet')}</div>
      </div>
      <button type="button" class="fz-mini-btn" data-famact="guide" data-id="${famAttr(g.id)}">${tk('loc.instructions')}</button>
      <button type="button" class="fam-x" data-famact="deldevice" data-id="${famAttr(g.id)}" aria-label="${escapeHtml(tk('loc.deleteDevice'))}">×</button>
    </div>`;
  }).join('');
  famOpenModal(`
    <h3 class="font-serif text-lg mb-1">${tk('loc.setUpLocation')}</h3>
    <p class="text-xs text-ink/50 mb-3">${tk('loc.setupIntro')}</p>
    <div class="fz-note-box ${ok ? 'ok' : 'warn'} mb-4"><span>${ok ? '✅' : '⚠️'}</span><span class="text-xs">${ok ? tk('loc.readyPhonesDirect') : escapeHtml(famStatusErr || (famStatus && famStatus.problem) || tk('loc.trackersNeedContainer'))}</span></div>
    <div class="fz-h">${tk('smart.devices')}</div>
    <div class="flex flex-col gap-2 mb-3">${rows || ('<p class="text-xs text-ink/40">' + tk('loc.noDevicesYet') + '</p>')}</div>
    <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="adddevice">${tk('loc.addDevice')}</button>
    ${devs.length ? `
    <div class="fz-h mt-5">🆘 SOS</div>
    <p class="text-xs text-ink/50 mb-2">${tk('loc.testSameProcessReal')}</p>
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <select id="famSosTestDev" class="fam-sel">${devs.map(g => `<option value="${famAttr(g.id)}">${escapeHtml(famDeviceName(g))}</option>`).join('')}</select>
      <button type="button" class="fz-mini-btn primary" data-famact="sostest">${tk('loc.sosTestMe')}</button>
    </div>
    <details id="famLogBox" class="fz-tool">
      <summary class="text-sm font-medium py-1">${tk('loc.latestReportsFromPhones')}</summary>
      <p class="text-[11px] text-ink/45 mt-1">${tk('loc.showsWhatTraccarClient')}</p>
      <div id="famLogList" class="flex flex-col gap-1.5 mt-2 text-xs"></div>
      <button type="button" class="fz-mini-btn mt-2" data-famact="reloadlog">${tk('loc.refresh')}</button>
    </details>` : ''}
    <details class="fz-tool mt-5">
      <summary class="text-sm font-medium py-1">${tk('loc.serverData')}</summary>
      <div class="text-xs text-ink/60 mt-2 leading-relaxed">
        <div class="mb-1">${tk('loc.phonesTraccarDirect')}</div>
        <div class="fam-copy"><code>${escapeHtml(famOsmandUrl())}</code><button type="button" class="fz-mini-btn" data-famcopy="${famAttr(famOsmandUrl())}">${tk('common.copy')}</button></div>
        <div class="mt-3 mb-1">${tk('loc.trackerPorts')}</div>
      </div>
    </details>
    <div class="flex justify-end mt-4"><button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-famact="cancel">${tk('common.close')}</button></div>`);
}
// SOS test (only to me) and log of the latest alerts
async function famSosTest(btn) {
  const sel = document.getElementById('famSosTestDev');
  if (btn) btn.disabled = true;
  try {
    const r = await locPost('/api/pinn/location/sos-test', { device: sel ? sel.value : '' });
    finShowToast(r.push ? tk('loc.sosTestSent') : tk('loc.sosTestCreatedPush'));
    famCloseModal();
    sosStarted = true;
    sosOpen(r.id);
  } catch (e) {
    finShowToast(e.message || tk('loc.sosTestNotPossible'), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function famLoadOsmandLog() {
  const box = document.getElementById('famLogList');
  if (!box) return;
  box.innerHTML = ('<span class="text-ink/40">' + tk('family.loading') + '</span>');
  try {
    const res = await apiFetch('/api/pinn/location/log', { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (res.status === 404) { box.innerHTML = ('<span class="text-red-600">' + tk('loc.serverDoesntHaveFunction') + '</span>'); return; }
    if (!res.ok) throw new Error(locErrText(body, tk('loc.notRetrievable')));
    const list = Array.isArray(body.reports) ? body.reports : [];
    if (!list.length) { box.innerHTML = '<span class="text-ink/45">' + tk('loc.noReportYet') + '</span>'; return; }
    box.innerHTML = list.map(x => {
      const t = new Date(x.time).toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const tag = x.sos ? (x.problem ? ('<span class="text-red-600 font-semibold">' + tk('loc.detectedError') + '</span>') : '<span class="text-red-600 font-semibold">' + tk('loc.sosDetected') + '</span>') : (x.alarm ? ('<span class="text-mustard font-semibold">' + tk('loc.alarmWithoutSos') + '</span>') : ('<span class="text-ink/45">' + tk('loc.location') + '</span>'));
      return `<div class="fz-note-box ${x.sos ? 'urgent' : ''}" style="padding:6px 9px"><span class="flex-1 min-w-0">
        <span class="font-medium">${escapeHtml(t)}</span> · ${escapeHtml(x.name || x.uid || tk('loc.unknown'))} · ${tag}${x.status ? ' · ' + tk('loc.response', { code: escapeHtml(String(x.status)) }) : ''}
        ${x.alarm ? `<span class="block text-ink/55">${escapeHtml(x.alarm)}</span>` : ''}
        ${x.problem ? `<span class="block text-red-600">${escapeHtml(x.problem)}</span>` : ''}
        <span class="block text-ink/40 break-all">${tk('loc.fields', { fields: escapeHtml(x.fields || '–') })}</span>
      </span></div>`;
    }).join('');
  } catch (e) {
    box.innerHTML = `<span class="text-red-600">${escapeHtml(e.message || tk('common.error'))}</span>`;
  }
}
function famOpenDeviceForm(preset) {
  const used = new Set(famDevices().map(g => g.memberId + '|' + g.type));
  const type = (preset && preset.type) || 'phone';
  const free = members.filter(m => !used.has(m.id + '|' + type));
  const mid = (preset && preset.memberId) || (free[0] && free[0].id) || (members[0] && members[0].id) || '';
  famOpenModal2(`
    <h3 class="font-serif text-lg mb-3">${tk('loc.addDevice2')}</h3>
    <div class="fz-field"><label class="fz-lbl" for="famD_member">${tk('loc.whoBeingLocated')}</label>
      <select id="famD_member" class="fz-in">${members.map(m => `<option value="${famAttr(m.id)}"${m.id === mid ? ' selected' : ''}>${escapeHtml((m.avatar ? m.avatar + ' ' : '') + memberLabel(m))}</option>`).join('')}</select></div>
    <label class="fz-lbl">${tk('devices.device')}</label>
    <div class="fz-grid2 mb-3">
      <button type="button" class="fz-kind-btn py-2 text-sm${type === 'phone' ? ' active' : ''}" data-famtyp="phone">${tk('settings.display.phone')}<br><span class="text-[11px] text-ink/50">${tk('loc.pinnOrTraccar')}</span></button>
      <button type="button" class="fz-kind-btn py-2 text-sm${type === 'tracker' ? ' active' : ''}" data-famtyp="tracker">${tk('loc.gpsTracker')}<br><span class="text-[11px] text-ink/50">${tk('loc.simContainer')}</span></button>
    </div>
    <div class="fz-field"><label class="fz-lbl" for="famD_uid">${type === 'tracker' ? tk('loc.deviceIdImeiTracker') : tk('loc.deviceIdEnteredApp')}</label>
      <div class="flex gap-2"><input id="famD_uid" class="fz-in" value="${famAttr(type === 'phone' ? famNewUniqueId() : '')}" ${type === 'tracker' ? 'inputmode="numeric" placeholder="IMEI (15)"' : ''} autocapitalize="off" autocorrect="off" spellcheck="false" />
      ${type === 'phone' ? ('<button type="button" class="fz-mini-btn" data-famact="newuid" aria-label="' + escapeHtml(tk('loc.newId')) + '">↻</button>') : ''}</div>
      <p class="text-[11px] text-ink/45 mt-1">${type === 'tracker' ? tk('loc.imeiTrackerPackagingComes') : tk('loc.idRandomLinksPhone')}</p></div>
    <p id="famD_err" class="text-xs text-red-600 mb-2 hidden"></p>
    <div class="flex justify-end gap-2 mt-2">
      <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-famact="cancel2">${tk('common.cancel')}</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="savedevice" data-type="${type}">${tk('common.add')}</button>
    </div>`);
}
async function famSaveDevice(btn) {
  const memberId = famVal('famD_member');
  const m = memberById(memberId);
  const err = document.getElementById('famD_err');
  const type = btn.dataset.type === 'tracker' ? 'tracker' : 'phone';
  btn.disabled = true;
  try {
    const r = await famPost('device', { memberId, name: m ? memberLabelRaw(m) : tk('devices.device'), emoji: (m && m.avatar) || '', type, uniqueId: famVal('famD_uid') });
    famCloseModal2();
    await famLoadStatus();
    famOpenSetup();
    finShowToast(tk('loc.deviceAdded'));
    if (r && r.id) famOpenGuide(r.id);
  } catch (e) {
    if (err) { err.textContent = e.message; err.classList.remove('hidden'); }
  } finally {
    btn.disabled = false;
  }
}
async function famDeleteDevice(id) {
  const g = famDevice(id);
  if (!g || childLockActive()) return;
  if (!confirm(`${tk('loc.removeSDevicePerson', { famDeviceName: famDeviceName(g) })}`)) return;
  try {
    await famPost('device-delete', { id });
    await famLoadStatus();
    famOpenSetup();
  } catch (e) { finShowToast(e.message, true); }
}
function famOpenGuide(id) {
  const g = famDevice(id);
  if (!g) return;
  const uid = g.uniqueId || '';
  const url = famOsmandUrl();
  const copy = (v) => `<div class="fam-copy"><code>${escapeHtml(v)}</code><button type="button" class="fz-mini-btn" data-famcopy="${famAttr(v)}">${tk('common.copy')}</button></div>`;
  const last = g.position ? tk('loc.lastLocationReceived', { ago: famAgo(g.position.time) }) : tk('loc.noLocationHasCome');
  const body = g.type === 'tracker' ? `
    <p class="text-xs text-ink/60 mb-3">${tk('loc.trackerViaSim')}</p>
    <ol class="fam-steps">
      <li>${tk('loc.insertSimCardMobile')}</li>
      <li>${tk('loc.enterInternetConnectionsAddress')}</li>
      <li>${tk('loc.portDependingTrackersProtocol')} <b>GT06 5023</b>${tk('loc.h025013Watch5093')}</li>
      <li>${tk('loc.deviceIdImeiPinn', { copy: copy(uid) })}</li>
      <li>${tk('loc.setSendIntervalE')}</li>
    </ol>
    <div class="fz-note-box urgent mt-3"><span>🆘</span><span class="text-xs">${tk('loc.ifTrackerHasSos')}</span></div>` : `
    <p class="text-xs text-ink/60 mb-2">${tk('loc.guideIntro')}</p>
    <ol class="fam-steps">
      <li>${tk('loc.guide1')}</li>
      <li>${tk('loc.guide2')}${copy(uid)}</li>
      <li>${tk('loc.guide3')}${copy(url)}</li>
      <li>${tk('loc.guide4')}</li>
      <li>${tk('loc.guide5')}<br><span class="text-ink/50">${tk('loc.iphoneSettingsTraccarClient')}</span></li>
      <li>${tk('loc.guide6')}</li>
    </ol>
    <p class="text-[11px] text-ink/45 mt-2">${tk('loc.phoneMustReachPinn')}</p>
    <div class="fz-note-box urgent mt-3"><span>🆘</span><span class="text-xs"><b>SOS:</b> ${tk('loc.traccarClientChooseSend', { regionNotrufText: escapeHtml(regionEmergencyCallText()) })}</span></div>`;
  famOpenModal2(`
    <h3 class="font-serif text-lg mb-1">${tk('loc.setup', { famDeviceName: escapeHtml(famDeviceName(g)) })}</h3>
    <div class="fz-note-box ${g.position ? 'ok' : ''} mb-3"><span>${g.position ? '✅' : '⏳'}</span><span class="text-xs">${escapeHtml(last)}</span></div>
    ${body}
    <div class="flex justify-end mt-4"><button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="cancel2">${tk('common.done')}</button></div>`);
}
/* ---------- Places ---------- */
function famOpenPlaces() {
  if (!famCanEdit()) return;
  shopCacheFromStatus(famStatus);
  const shopAll = famPlaces().filter(o => o.shop);
  const shopRows = shopAll.map(o => {
    const list = getShoppingList(o.shop);
    const sib = shopAll.filter(x => x.shop === o.shop);
    const fil = sib.length > 1 ? ` <span class="text-[11px] text-ink/45 font-normal">${tk('loc.branch', { v: sib.indexOf(o) + 1, n: sib.length })}</span>` : '';
    return `<button type="button" class="fz-pick-row" data-famplace="${famAttr(o.id)}">
      ${list ? shoppingListLogoHtml(list, 30) : '<span class="text-2xl leading-none">🛒</span>'}
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(o.name)}${fil}${list ? '' : (' <span class="text-[11px] text-red-600 font-normal">' + tk('loc.listDeleted') + '</span>')}</div>
        <div class="text-[11px] text-ink/50 truncate">${escapeHtml(o.address || tk('shop.addr.mapOnly'))}</div>
        <div class="text-[11px] text-ink/50">${o.tickOff === false ? tk('loc.noAutoCheckOff') : tk('loc.checkOffAfterMin', { n: Number(o.stay) || 10 })}${o.remind === false ? '' : (' ' + tk('loc.reminder'))}${o.arrive ? (' ' + tk('loc.pushArrival')) : ''}</div>
      </div>
      <span class="text-ink/30">›</span>
    </button>`;
  }).join('');
  const rows = famPlaces().filter(o => !o.shop).map(o => `<button type="button" class="fz-pick-row" data-famplace="${famAttr(o.id)}">
      <span class="text-2xl leading-none">${escapeHtml(o.emoji || '📍')}</span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(o.name)}${o.home ? (' <span class="text-[11px] text-ink/45 font-normal">' + tk('loc.home') + '</span>') : ''}</div>
        <div class="text-[11px] text-ink/50">${Math.round(o.radius)} m · ${[o.arrive ? tk('loc.arrival') : '', o.leave ? tk('fund.leave') : ''].filter(Boolean).join(' & ') || tk('loc.noNotification')}</div>
      </div>
      <span class="text-ink/30">›</span>
    </button>`).join('');
  famOpenModal(`
    <h3 class="font-serif text-lg mb-1">${tk('loc.knownPlaces')}</h3>
    <p class="text-xs text-ink/50 mb-3">${tk('loc.ifSomeoneArrivesLeaves')}</p>
    ${famStatus && famStatus.home ? '' : ('<div class="fz-note-box mb-3"><span>🏠</span><span class="text-xs">' + tk('loc.tipSetAddressUnder') + '</span></div>')}
    <div class="flex flex-col gap-2 mb-3">${rows || ('<p class="text-xs text-ink/40">' + tk('loc.noPlacesYet') + '</p>')}</div>
    <div class="fz-lbl mt-4">${tk('loc.shops')}</div>
    <div class="flex flex-col gap-2 mb-2">${shopRows || ('<p class="text-xs text-ink/40">' + tk('loc.noShopsAddressYet') + '</p>')}</div>
    <p class="text-[11px] text-ink/45 mb-3">${tk('loc.enterShopAddressesUnder')}</p>
    <div class="flex justify-between gap-2">
      <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-famact="cancel">${tk('common.close')}</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="addplace">${tk('loc.place')}</button>
    </div>`);
}
function famOpenPlaceEdit(id) {
  const o = id ? famPlace(id) : null;
  const home = famHome();
  const auto = !!(o && o.auto); // Place "Home" from Settings → Home: its position is fixed
  const homeFixed = !!(famStatus && famStatus.home);
  const center = o ? [o.lat, o.lon] : home ? [home.lat, home.lon] : (() => {
    const g = famMyDevice();
    return g && g.position ? [g.position.lat, g.position.lon] : null;
  })();
  const shop = !!(o && o.shop);
  const shopList = shop ? getShoppingList(o.shop) : null;
  famModalState = {
    placeId: o ? o.id : '',
    shop: shop ? o.shop : '',
    address: shop ? (o.address || '') : '',
    emoji: o ? o.emoji : (home || homeFixed ? '🏫' : '🏠'),
    lat: o ? o.lat : null, lon: o ? o.lon : null,
    devices: o && Array.isArray(o.devices) ? o.devices.slice() : [],
    recipients: o && Array.isArray(o.recipients) ? o.recipients.slice() : [],
  };
  const devs = famDevices();
  const profs = familyProfiles.filter(p => p.role !== 'guest');
  const profLabel = (p) => { const m = p.member ? memberById(p.member) : null; return m ? memberLabel(m) : p.username; };
  famOpenModal(`
    <button type="button" class="text-sm text-ink/55 hover:text-pine mb-2" data-famact="places">${tk('loc.places')}</button>
    <h3 class="font-serif text-lg mb-3">${shop ? tk('loc.editShop') : o ? tk('loc.editPlace') : tk('loc.newPlace')}</h3>
    ${shop ? `<div class="flex items-center gap-2.5 mb-3">${shopList ? shoppingListLogoHtml(shopList, 36) : '<span class="text-2xl">🛒</span>'}<div class="min-w-0"><div class="text-sm font-medium truncate">${escapeHtml(o.name)}</div><div class="text-[11px] text-ink/45">${tk('loc.nameFromList')}${o.address ? ' · ' + escapeHtml(o.address) : ''}</div></div></div>
    <input id="famP_name" type="hidden" value="${famAttr(o.name)}" />` : `${famIn('famP_name', tk('common.name'), o ? o.name : (home || homeFixed ? '' : tk('nav.home')), ('placeholder="' + escapeHtml(tk('loc.eGSchoolGrandma')) + '"'))}
    <div class="fam-emoji-row mb-3">${FAM_PLACE_EMOJIS.map(e => `<button type="button" class="fam-emoji${famModalState.emoji === e ? ' active' : ''}" data-famemoji="${e}">${e}</button>`).join('')}</div>`}
    ${auto ? `<div class="fz-note-box ok mb-2"><span>🏠</span><span class="text-xs">${escapeHtml((famStatus.home && famStatus.home.address) || tk('loc.addressFromSettings'))}<br><span class="text-ink/50">${tk('loc.locationComesFromSettings')}</span></span></div>
    <div class="fam-pick-slot mb-3"><div id="famP_map" class="fam-pick-map"></div></div>` : `<label class="fz-lbl" for="famP_search">${tk('loc.searchAddressTapMap')}</label>
    <div class="flex gap-2 mb-2"><input id="famP_search" class="fz-in" type="search" placeholder="${escapeHtml(tk('loc.streetTown'))}" enterkeyhint="search" /><button type="button" class="fz-mini-btn" data-famact="placesearch">${tk('nav.search')}</button></div>
    <div id="famP_results" class="flex flex-col gap-1 mb-2"></div>
    <div class="fam-pick-slot mb-2"><div id="famP_map" class="fam-pick-map"></div></div>
    <div class="flex flex-wrap gap-2 mb-3">
      <button type="button" class="fz-mini-btn" data-famact="placehere">${tk('loc.myPosition')}</button>
      ${devs.filter(g => g.sharing && g.position).map(g => `<button type="button" class="fz-mini-btn" data-famact="placedev" data-id="${famAttr(g.id)}">👤 ${escapeHtml(famDeviceName(g))}</button>`).join('')}
    </div>`}
    <div class="fz-field"><label class="fz-lbl" for="famP_radius">${tk('loc.radius')} <span id="famP_rlabel">${o ? Math.round(o.radius) : 150}</span> m</label>
      <input id="famP_radius" type="range" min="50" max="1000" step="10" value="${o ? Math.round(o.radius) : 150}" class="w-full" style="accent-color: var(--c-pine)" /></div>
    ${shop ? `<label class="fz-lbl" for="famP_stay">${tk('shop.list.checkOffAfter')}</label>
    <select id="famP_stay" class="fz-in mb-3">${[5, 10, 15, 20, 30, 45, 60].map(n => `<option value="${n}"${(Number(o.stay) || 10) === n ? ' selected' : ''}>${tk('loc.minutesOnSite', { n })}${n === 10 ? (' ' + tk('fund.default')) : ''}</option>`).join('')}</select>
    <label class="fz-check"><input type="checkbox" id="famP_done"${o.tickOff === false ? '' : ' checked'} /><span>${tk('shop.list.autoCheckOff')}</span></label>
    <label class="fz-check"><input type="checkbox" id="famP_donepush"${o.donePush === false ? '' : ' checked'} /><span>${tk('shop.list.pushAmount')}</span></label>
    <label class="fz-check"><input type="checkbox" id="famP_remind"${o.remind === false ? '' : ' checked'} /><span>${tk('shop.list.remindArrival')}</span></label>
    ${famPlaces().filter(x => x.shop === o.shop).length > 1 ? ('<p class="text-[11px] text-ink/45 -mt-1 mb-3">' + tk('loc.checkingOffPushReminders') + '</p>') : ''}` : ''}
    ${homeFixed || shop ? '' : `<label class="fz-check"><input type="checkbox" id="famP_home"${o ? (o.home ? ' checked' : '') : (!home ? ' checked' : '')} /><span>${tk('loc.ourHome')}<span class="block text-[11px] text-ink/45">${tk('loc.endsImMyWay')}</span></span></label>`}
    <label class="fz-check"><input type="checkbox" id="famP_in"${!o || o.arrive ? ' checked' : ''} /><span>${shop ? tk('shop.list.notifyFamily') : tk('loc.pushArrival2')}</span></label>
    <label class="fz-check"><input type="checkbox" id="famP_out"${o && o.leave ? ' checked' : ''} /><span>${tk('loc.pushLeaving')}</span></label>
    ${devs.length ? `<label class="fz-lbl mt-2">${tk('lists.item.forWhom')} <span class="normal-case text-ink/40">${tk('loc.nothingSelectedAll')}</span></label>
      <div class="flex flex-wrap gap-1.5 mb-3">${devs.map(g => `<button type="button" class="fz-filter-chip${famModalState.devices.includes(g.id) ? ' active' : ''}" data-famdev="${famAttr(g.id)}">${escapeHtml(famDeviceName(g))}</button>`).join('')}</div>` : ''}
    ${profs.length ? `<label class="fz-lbl">${tk('loc.whoGetsMessage')} <span class="normal-case text-ink/40">${tk('loc.nothingSelectedAll')}</span></label>
      <div class="flex flex-wrap gap-1.5 mb-3">${profs.map(p => `<button type="button" class="fz-filter-chip${famModalState.recipients.includes(p.id) ? ' active' : ''}" data-famrcpt="${famAttr(p.id)}">${escapeHtml(profLabel(p))}</button>`).join('')}</div>
      <p class="text-[11px] text-ink/45 -mt-2 mb-3">${tk('loc.personThemselfGetsNo')}</p>` : ''}
    <p id="famP_err" class="text-xs text-red-600 mb-2 hidden"></p>
    <div class="flex items-center justify-between gap-2 mt-3">
      ${o && !auto ? `<button type="button" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50" data-famact="delplace" aria-label="${escapeHtml(tk('loc.deletePlace'))}">${tk('loc.delete')}</button>` : '<span></span>'}
      <div class="flex gap-2">
        <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-famact="places">${tk('common.cancel')}</button>
        <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="saveplace">${tk('common.save')}</button>
      </div>
    </div>`, () => {
    const host = document.getElementById('famP_map');
    famPickMap = famCreateMap(host, { onTap: (lat, lon) => { if (!auto) { famSetPick(lat, lon, false); if (famModalState && famModalState.shop) famModalState.address = ''; } } });
    requestAnimationFrame(() => {
      if (!famPickMap) return;
      if (famModalState.lat != null) famSetPick(famModalState.lat, famModalState.lon, true);
      else if (center) famPickMap.setView(center[0], center[1], 15);
      else famPickMap.setView(51.1657, 10.4515, 6);
    });
    const r = document.getElementById('famP_radius');
    r.addEventListener('input', () => { document.getElementById('famP_rlabel').textContent = r.value; famDrawPick(); });
    const searchEl = document.getElementById('famP_search');
    if (searchEl) searchEl.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); famPlaceSearch(); } });
  });
}
function famDrawPick() {
  if (!famPickMap || !famModalState || famModalState.lat == null) return;
  const r = Number((document.getElementById('famP_radius') || {}).value) || 150;
  famPickMap.setCircles([{ lat: famModalState.lat, lon: famModalState.lon, r, color: '#00374A' }]);
  famPickMap.setMarkers([{ lat: famModalState.lat, lon: famModalState.lon, html: `<div class="fm-pick">${escapeHtml(famModalState.emoji || '📍')}</div>` }]);
}
function famSetPick(lat, lon, recenter) {
  if (!famModalState) return;
  famModalState.lat = Math.round(lat * 1e6) / 1e6;
  famModalState.lon = Math.round(lon * 1e6) / 1e6;
  if (recenter && famPickMap) famPickMap.setView(lat, lon, Math.max(famPickMap.zoom(), 16));
  famDrawPick();
}
async function famPlaceSearch() {
  const q = famVal('famP_search');
  const box = document.getElementById('famP_results');
  if (!q || !box) return;
  box.innerHTML = ('<p class="text-xs text-ink/40">' + tk('login.searching') + '</p>');
  try {
    const res = await apiFetch('/api/pinn/map/search?q=' + encodeURIComponent(q));
    const body = await res.json().catch(() => ({}));
    const list = Array.isArray(body.results) ? body.results : [];
    box.innerHTML = list.length
      ? list.map(t => `<button type="button" class="fz-pick-row text-xs" data-famhit="${t.lat},${t.lon}" data-famhitname="${famAttr(t.name)}">📍 <span class="min-w-0 flex-1 truncate">${escapeHtml(t.name)}</span></button>`).join('')
      : `<p class="text-xs text-ink/40">${escapeHtml(body.error || tk('loc.nothingFound'))}</p>`;
  } catch (e) {
    box.innerHTML = ('<p class="text-xs text-red-600">' + tk('shop.addr.offline') + '</p>');
  }
}
async function famSavePlace(btn) {
  const st = famModalState;
  const err = document.getElementById('famP_err');
  if (!st) return;
  if (st.lat == null) { err.textContent = tk('loc.pleaseTapPlaceMap'); err.classList.remove('hidden'); return; }
  btn.disabled = true;
  try {
    const place = {
      id: st.placeId, name: famVal('famP_name'), emoji: st.emoji, lat: st.lat, lon: st.lon,
      radius: Number(famVal('famP_radius')) || 150,
      home: !!(document.getElementById('famP_home') || {}).checked,
      arrive: !!(document.getElementById('famP_in') || {}).checked,
      leave: !!(document.getElementById('famP_out') || {}).checked,
      devices: st.devices, recipients: st.recipients,
    };
    if (st.shop) {
      Object.assign(place, {
        shop: st.shop, address: st.address || '', home: false,
        stay: Number(famVal('famP_stay')) || 10,
        tickOff: !!(document.getElementById('famP_done') || {}).checked,
        donePush: !!(document.getElementById('famP_donepush') || {}).checked,
        remind: !!(document.getElementById('famP_remind') || {}).checked,
      });
    }
    await famPost('place', { place });
    await famLoadStatus();
    shopCacheFromStatus(famStatus);
    famOpenPlaces();
    finShowToast(st.shop ? tk('loc.shopSaved') : tk('loc.placeSaved'));
  } catch (e) {
    err.textContent = e.message; err.classList.remove('hidden');
  } finally {
    btn.disabled = false;
  }
}
async function famDeletePlace() {
  const st = famModalState;
  if (!st || !st.placeId || childLockActive()) return;
  const o = famPlace(st.placeId);
  if (!confirm(o && o.shop && o.address ? `${tk('loc.deleteBranch', { name: o.name, address: o.address })}` : `${tk('loc.deletePlace2', { v: o ? o.name : '' })}`)) return;
  try {
    await famPost('place-delete', { id: st.placeId });
    await famLoadStatus();
    shopCacheFromStatus(famStatus);
    famOpenPlaces();
  } catch (e) { finShowToast(e.message, true); }
}
/* ---------- Share location (directly from pinn., no other app) ----------
   - Once: on tap pinn. asks for the location once and sends it to the server.
   - Selectable duration (30 min. … 24 h, until I am home, until I stop it); the server ends
     the share by itself. Push to the family is optional – for SOS it is always sent.
   - Live: as long as pinn. is open and the share is running, pinn. sends new locations along
     (only on movement of 50 m or more, at most about once a minute – nothing while standing still). It never
     asks for the location on its own: only if it is already allowed or was shared by the user in this session.
   - If the location currently comes from "Traccar Client", pinn. sends nothing extra (saves battery). */
async function famSetSharing(id, on, input) {
  try {
    if (input) input.disabled = true;
    await famPost('sharing', { id, on: !!on });
    await famLoadStatus();
    finShowToast(on ? tk('loc.locationBeingShared') : tk('loc.locationNoLongerShared'));
  } catch (e) {
    if (input) input.checked = !on;
    finShowToast(e.message, true);
  } finally {
    if (input) input.disabled = false;
  }
}
var famShareMin = 0;    // chosen duration in minutes, -1 = until I am home, 0 = until I stop it
function famSharePushPref() { try { return localStorage.getItem('pinn.location.sharePush') !== '0'; } catch (e) { return true; } }
function famPosPayload(p) {
  const c = p.coords;
  const out = { lat: c.latitude, lon: c.longitude, accuracy: Math.round(c.accuracy || 0) || null };
  if (c.speed != null && isFinite(c.speed) && c.speed >= 0) out.speed = Math.round(c.speed * 3.6);
  if (c.heading != null && isFinite(c.heading) && c.heading >= 0) out.course = Math.round(c.heading);
  return out;
}
function famGetPosition() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(famPosPayload(p)),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}
function famOpenShare() {
  const home = !!famHome();
  const g = famMyPhone();
  if (g && g.sharing) famShareMin = g.endAtHome ? -1 : (g.until ? famShareMin : 0);
  if (famShareMin === -1 && !home) famShareMin = 60;
  const opts = [[30, tk('loc.durMin', { n: 30 })], [60, tk('loc.durHours', { n: 1 })], [240, tk('loc.durHours', { n: 4 })], [480, tk('loc.durHours', { n: 8 })], [1440, tk('loc.durHours', { n: 24 })]];
  if (home) opts.push([-1, '🏠 ' + tk('loc.untilImHome')]);
  opts.push([0, '∞ ' + tk('loc.untilIStop')]);
  famOpenModal(`
    <h3 class="font-serif text-lg mb-1">📍 ${tk('loc.sendPermanently')}</h3>
    <p class="text-xs text-ink/50 mb-3">${tk('loc.shareIntro')}</p>
    <label class="fz-lbl">${tk('loc.howLong')}</label>
    <div class="flex flex-wrap gap-2 mb-3">${opts.map(([v, l]) => `<button type="button" class="fz-filter-chip px-3 py-1.5 text-sm${famShareMin === v ? ' active' : ''}" data-famact="sharedur" data-min="${v}">${escapeHtml(l)}</button>`).join('')}</div>
    <label class="fz-check"><input type="checkbox" id="famSharePush"${famSharePushPref() ? ' checked' : ''} /><span>${tk('loc.notifyFamilyPush')}<span class="block text-[11px] text-ink/45">${tk('loc.sosAlwaysPush')}</span></span></label>
    <p id="famShareErr" class="text-xs text-red-600 mb-2 hidden"></p>
    <div class="flex justify-end gap-2 mt-3">
      <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-famact="cancel">${tk('common.cancel')}</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="sharego">📍 ${tk('loc.startSending')}</button>
    </div>`);
}
function famShareDur(btn) {
  famShareMin = Number(btn.dataset.min) || 0;
  btn.parentElement.querySelectorAll('[data-famact="sharedur"]').forEach(b => b.classList.toggle('active', b === btn));
}
async function famShareGo(btn) {
  const pushEl = document.getElementById('famSharePush');
  const push = !!(pushEl && pushEl.checked);
  const err = document.getElementById('famShareErr');
  try { localStorage.setItem('pinn.location.sharePush', push ? '1' : '0'); } catch (e) { /* ignore */ }
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = tk('loc.gettingLocation');
  try {
    const pos = await famGetPosition();
    const r = await famPost('share', Object.assign({ on: true, minutes: famShareMin > 0 ? famShareMin : 0, home: famShareMin === -1, push }, pos || {}));
    shareRemember({ on: true, until: r.until || 0, since: Date.now() });
    famCloseModal();
    await famLoadStatus();
    finShowToast(pos ? tk('loc.nowSendingPermanently') : tk('loc.runningNoLocation'), !pos);
    shareLiveCheck(true);
  } catch (e) {
    if (err) { err.textContent = e.message || tk('loc.sharingNotPossible'); err.classList.remove('hidden'); }
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}
async function famShareEnd(btn) {
  if (btn) btn.disabled = true;
  try {
    await famPost('share', { on: false });
    shareRemember(null);
    shareStop();
    await famLoadStatus();
    finShowToast(tk('loc.permanentOff'));
  } catch (e) {
    finShowToast(e.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function famShareNow(btn) {
  if (btn) btn.disabled = true;
  try {
    const pos = await famGetPosition();
    if (!pos) throw new Error(tk('loc.locationUnavailable'));
    const r = await famPost('position', pos);
    if (r && r.sharing === false) { shareRemember(null); throw new Error(tk('loc.shareAlreadyEnded')); }
    shareLast = { t: Date.now(), lat: pos.lat, lon: pos.lon };
    await famLoadStatus();
    finShowToast(tk('loc.locationSent'));
    shareLiveCheck(true);
  } catch (e) {
    finShowToast(e.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}
// "Send once": show exactly this location for one hour (without sending continuously).
// If "Send continuously" is running, it is simply a current location.
async function famSendOnce(btn) {
  const pushEl = document.getElementById('famMinePush');
  const push = !!(pushEl && pushEl.checked);
  const label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = tk('loc.gettingLocation'); }
  try {
    const pos = await famGetPosition();
    if (!pos) throw new Error(tk('loc.locationUnavailable'));
    const r = await famPost('share-once', Object.assign({ push }, pos));
    shareLast = { t: Date.now(), lat: pos.lat, lon: pos.lon };
    await famLoadStatus();
    finShowToast(r && r.permanent ? tk('loc.locationSent') : tk('loc.sentOnceOneHour'));
  } catch (e) {
    finShowToast(e.message || tk('loc.sendingNotPossible'), true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}
// Switch "Send continuously": on -> choose duration, off -> stop right away
function famTogglePermanent(input) {
  const on = !!input.checked;
  input.checked = !on; // display only follows the server
  if (on) famOpenShare(); else famShareEnd(input);
}
/* Live location while pinn. is open (on every page, not only under Family) */
var LS_MY_SHARE = 'pinn.location.myShare';
var shareWatch = null;
var shareLast = null;     // { t, lat, lon } last sent
var shareGesture = false;   // shared by the user in this session -> location may be read without asking
var shareSending = false;
function shareState() { try { return JSON.parse(localStorage.getItem(LS_MY_SHARE) || 'null'); } catch (e) { return null; } }
function shareRemember(s) {
  try {
    if (s && s.on) localStorage.setItem(LS_MY_SHARE, JSON.stringify(Object.assign({}, s, { user: (currentUser() && currentUser().id) || '' })));
    else localStorage.removeItem(LS_MY_SHARE);
  } catch (e) { /* ignore */ }
}
function shareActive() {
  const s = shareState();
  if (!s || !s.on || s.app) return false;
  const u = currentUser();
  if (!u || (s.user && s.user !== u.id)) return false;
  if (s.until && Date.now() > s.until) { shareRemember(null); return false; }
  return true;
}
// After every load of the locations: remember own state (share started from pinn., "Traccar Client" active?)
function shareFromStatus() {
  const g = famMyPhone();
  if (!g || !g.sharing || !g.since) { shareRemember(null); shareStop(); return; }
  const app = !!(g.position && g.position.source === 'app' && famNow() - g.position.time < 10 * 60 * 1000);
  shareRemember({ on: true, until: g.until || 0, since: g.since, app: app });
  shareLiveCheck(false);
}
async function shareAllowed() {
  if (!navigator.geolocation) return false;
  if (shareGesture) return true;
  try {
    if (navigator.permissions && navigator.permissions.query) {
      const st = await navigator.permissions.query({ name: 'geolocation' });
      return !!st && st.state === 'granted';
    }
  } catch (e) { /* cannot be queried */ }
  return false;
}
function shareStop() {
  if (shareWatch === null) return;
  try { navigator.geolocation.clearWatch(shareWatch); } catch (e) { /* ignore */ }
  shareWatch = null;
}
async function shareLiveCheck(gesture) {
  if (gesture) shareGesture = true;
  const ok = document.visibilityState === 'visible' && navigator.onLine !== false && shareActive() &&
    !(typeof isCurrentUserGuest === 'function' && isCurrentUserGuest());
  if (!ok) { shareStop(); return; }
  if (shareWatch !== null) return;
  if (!(await shareAllowed()) || shareWatch !== null) return;
  try {
    shareWatch = navigator.geolocation.watchPosition(shareNew, (err) => { if (err && err.code === 1) shareStop(); },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 120000 });
  } catch (e) { shareWatch = null; }
}
async function shareNew(p) {
  if (!shareActive()) { shareStop(); return; }
  const c = p.coords;
  const now = Date.now();
  const last = shareLast;
  if (last) {
    const dt = now - last.t;
    const d = famDistM(last.lat, last.lon, c.latitude, c.longitude);
    // only on movement (like "Traccar Client": 50 m), at most about once a minute – nothing while standing still
    if (!(dt >= 50 * 1000 && d >= Math.max(50, (c.accuracy || 0) / 2))) return;
  }
  if (shareSending) return;
  shareSending = true;
  try {
    const r = await locPost('/api/pinn/location/position', famPosPayload(p));
    shareLast = { t: now, lat: c.latitude, lon: c.longitude };
    if (r && r.sharing === false) { shareRemember(null); shareStop(); }
  } catch (e) {
    /* next attempt with the next location */
  } finally {
    shareSending = false;
  }
}
/* ---------- Way home, address, map ---------- */
async function famSetOnWay(on, btn) {
  if (on && !confirm(tk('loc.familyGetsMessageSees'))) return;
  if (btn) btn.disabled = true;
  try {
    await famPost('way', { on: !!on });
    if (on) {
      // send a current location right away – on the way the open pinn. app then sends along when moving
      const pos = await famGetPosition();
      if (pos) { try { await famPost('position', pos); shareLast = { t: Date.now(), lat: pos.lat, lon: pos.lon }; } catch (e) { /* ignore */ } }
      shareGesture = true;
    }
    await famLoadStatus();
    finShowToast(on ? tk('loc.haveGoodTripFamily') : tk('loc.wayHomeEnded'));
    sosStarted = true;
    sosCheck(); // Show or remove the notice at the top (with contacts and emergency call) right away
  } catch (e) {
    finShowToast(e.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function famLoadAddress(id) {
  const g = famDevice(id);
  if (!g || !g.position) return;
  try {
    const res = await apiFetch(`/api/pinn/map/search?lat=${g.position.lat}&lon=${g.position.lon}`);
    const body = await res.json().catch(() => ({}));
    const t = Array.isArray(body.results) && body.results[0];
    famAddress[id] = { lat: g.position.lat, lon: g.position.lon, name: t ? t.name : (body.error || tk('loc.noAddressFound')) };
  } catch (e) {
    famAddress[id] = { lat: g.position.lat, lon: g.position.lon, name: tk('loc.noConnection') };
  }
  famRenderInfo();
}
function famShowOnMap(deviceId) {
  famDetailId = null;
  famTab = 'location';
  famHidden.delete(deviceId);
  famFollow = deviceId;
  famFollowFree = false;
  famSelected = deviceId;
  if (currentView !== 'family') setView('family'); else renderFamily();
  requestAnimationFrame(() => {
    const slot = document.getElementById('famMapSlot');
    if (slot) slot.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}
var famPin = null;          // { lat, lon, label } a location sent in the chat (1.127.4), shown on the map until it is removed
var famPinFocus = false;
// Shows a location from the chat on the location map (opens Family -> Location and centres the map there)
function famShowPoint(lat, lon, label) {
  famPin = { lat: Number(lat), lon: Number(lon), label: String(label || '').slice(0, 80) };
  famPinFocus = true; famFollow = ''; famFollowFree = true; famSelected = ''; famDetailId = null; famTab = 'location';
  setView('family');
  setTimeout(() => { try { famDrawMap(); famRenderInfo(); } catch (e) { /* map not ready: the next redraw shows it */ } }, 250);
}
function famLocationHtml() {
  if (!famLocationAllowed()) return '';
  return `
    <div id="famMine"></div>
    <div class="fam-card">
      <div class="flex items-center justify-between gap-2 mb-2">
        <div class="fz-h" style="margin-bottom:0">${tk('family.liveLocations')}</div>
        <span id="famStamp" class="text-[11px] text-ink/40"></span>
      </div>
      <div id="famChips" class="fam-chip-row"></div>
      <div id="famMapSlot" class="fam-map-slot"></div>
      <div id="famInfo"></div>
      <div id="famNote"></div>
    </div>`;
}

/* ==========================================================
   Services for the core (since 1.175.0) – the family tile, the profiles, the passes, the bell and the SOS query of pinn.
   ask the add-on only through these (provides "location.*", "shops.*", "sos.*")
   ========================================================== */
// Location line and "live" marker of a person (Family → Overview)
function locPersonInfo(m) {
  const g = famDeviceForMember(m.id);
  const live = famIsLive(g);
  const pos = g && g.sharing ? g.position : null;
  let sub = '';
  if (g && famOnWay(g)) sub = tk('family.wayHome');
  else if (g && !g.sharing) sub = tk('family.locationOff');
  else if (pos) {
    const pl = famPlace(pos.place);
    sub = (pl ? pl.emoji + ' ' + pl.name : (live ? tk('loc.statusOnTheWay') : tk('loc.statusLastSeen'))) + ' · ' + famAgo(pos.time);
  }
  return { live, sub };
}
// Button "Map" in the profile of a person
function locProfileButton(m) {
  const g = famDeviceForMember(m.id);
  return g && g.sharing && g.position ? `<button type="button" class="fz-act-btn" data-famact="showmap" data-id="${famAttr(g.id)}"><span class="fz-ti">🗺</span>${tk('family.map')}</button>` : '';
}
// Quick card "Location" on Family → Overview
function locQuickCardHtml() {
  const sharing = famDevices().filter(g => g.sharing && g.position).length;
  return `<button type="button" class="fam-quick" data-famtabgo="location">
      <span class="fam-quick-ic">📍</span>
      <span class="fam-quick-t">${tk('family.location3')}</span>
      <span class="fam-quick-s">${sharing ? `${tk('family.sharingTheirLocation', { sharing })}` : tk('family.mapPlaces')}</span>
    </button>`;
}
// Push message tapped: /?family=<member ID> – the person on the map (the locations may still be loading)
var locUrlMemberDone = false;
function locOpenMember(id) {
  locUrlMemberDone = true;
  const g = famDevices().find(x => x.memberId === id);
  famDetailId = null;
  if (g) { famShowOnMap(g.id); return; }
  setView('family');
  const wait = setInterval(() => {
    if (!famStatus) return;
    clearInterval(wait);
    const d = famDevices().find(x => x.memberId === id);
    if (d && currentView === 'family' && !famDetailId) { famFollow = d.id; famFollowFree = false; famSelected = d.id; famRefreshLive(); }
  }, 400);
  setTimeout(() => clearInterval(wait), 15000);
}
// Without fresh data: locations last remembered on this device (live markers expire over time)
function locCached() {
  if (famStatus || !famLocationAllowed()) return;
  try {
    const c = JSON.parse(localStorage.getItem(LS_FAM_STATUS) || 'null');
    if (c && c.family === ((currentUser() && currentUser().family) || '')) famTakeStatus(c.data);
  } catch (e) { /* ignore */ }
}
function locFresh() { return !!(famStatus && famStatus.now && Date.now() - (Number(famStatus.now) - famSkew) < 30 * 1000); }
async function locRefresh() {
  await famLoadStatus();
  return { noServer: !!famStatusErr && famStatusErr === tk('family.locationNotInstalledServer') };
}

/* ---------- Family tile: state of a person and the parts of the quick-action sheet (js/familytile.js) ---------- */
function locMemberState(m) {
  const st = {};
  const g = famDeviceForMember(m.id);
  if (g) {
    st.g = g;
    st.live = famIsLive(g);
    if (st.live) {
      st.place = famPlace(g.position.place);
      const a = g.position.battery;
      st.low = a != null && Number(a) <= 15 && !g.position.charging;
    }
  }
  const h = (Array.isArray(hwList) ? hwList : []).find(x => x.active && x.memberId === m.id) || null;
  if (h) {
    st.hw = Object.assign({}, h, { distText: h.distance != null ? hwKm(h.distance) : '' });
    st.soon = hwSoon(h);
  }
  return st;
}
// part "status": location card and "Where are you?"; part "mine": the own phone (share, way home)
function locSheetHtml(m, st, isMe, part) {
  const out = [];
  if (part === 'mine') {
    const g = famMyDevice();
    if (!g) return '';
    const onWay = famOnWay(g);
    return `<div class="fam-card">
        <label class="fz-check" style="margin-bottom:8px"><input type="checkbox" data-ofs-share="${famAttr(g.id)}"${g.sharing ? ' checked' : ''} /><span>${tk('famTile.shareLocationFamily')}</span></label>
        <button type="button" class="fz-mini-btn${onWay ? ' primary' : ''}" data-ofs="on_way" data-on="${onWay ? '0' : '1'}">${onWay ? tk('family.endWayHome') : tk('family.imMyWayHome')}</button>
      </div>`;
  }
  if (st.g) {
    const g = st.g;
    const pos = g.sharing ? g.position : null;
    let line;
    if (!g.sharing) line = tk('family.locationNotShared');
    else if (!pos) line = tk('family.noLocationReceivedYet');
    else {
      line = [st.place ? st.place.emoji + ' ' + st.place.name : (st.live ? tk('loc.statusOnTheWay') : tk('loc.statusLastSeen')), famAgo(pos.time),
        pos.battery != null ? (st.low ? '🪫 ' : '🔋 ') + pos.battery + ' %' : ''].filter(Boolean).join(' · ');
    }
    out.push(`<div class="fam-card">
      <div class="text-sm">${st.live ? '<span class="fam-dot"></span><span class="text-red-600 font-medium">' + tk('family.live') + '</span> · ' : ''}${escapeHtml(line)}</div>
      ${st.soon ? `<div class="text-xs mt-1" style="color:#2E9C7A;font-weight:600">🏠 <span>${tk('famTile.almostHome')}</span> · ${escapeHtml(tk('famTile.approxMin', { n: st.soon.eta }))}</div>`
        : (st.hw ? `<div class="text-xs text-ink/60 mt-1">🚶 ${tk('famTile.onWayHome')}${st.hw.distance != null ? ' · ' + escapeHtml((tk('famTile.left') + ' ') + hwKm(st.hw.distance)) : ''}</div>` : '')}
      ${st.low ? '<div class="text-xs text-red-600 mt-1">🪫 ' + tk('famTile.batteryLow') + '</div>' : ''}
    </div>`);
  }
  // "Where are you?": my last question to this person
  const wb = isMe ? null : wbLastAskTo(m.id);
  if (wb) {
    const a = wb.answer;
    out.push(`<div class="fam-card flex items-center gap-3">
      <span class="text-2xl leading-none">${a ? (a.lat != null ? '📍' : '💬') : '⏳'}</span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${a ? (a.lat != null ? '<span>' + tk('famTile.locationSent') + '</span>' : escapeHtml(wbAnswerText(a.text))) : '<span>' + tk('famTile.askedWhere') + '</span>'}</div>
        <div class="text-[11px] text-ink/50">${escapeHtml(a ? tk('famTile.answerAgo', { ago: famAgo(a.time) }) : tk('famTile.noAnswerYet', { ago: famAgo(wb.time) }))}</div>
      </div>
      ${a ? `<button type="button" class="fz-mini-btn${a.lat != null ? ' primary' : ''}" data-ofs="wbview" data-id="${famAttr(wb.id)}">${tk('common.view')}</button>` : ''}
    </div>`);
  }
  return out.join('');
}
// Buttons of the sheet: [key, icon, label]
function locSheetActs(m, st) {
  const acts = [];
  if (st.g && st.g.sharing && st.g.position && isViewAllowed('family')) acts.push(['map', '🗺', tk('family.map')]);
  if (wbCanAsk(m, st)) acts.push(['whereareyou', '📍', tk('wb.whereAreYou')]);
  if (st.hw) acts.push(['wayhome', '🚶', tk('famTile.wayHome')]);
  return acts;
}
async function locSheetAction(k, b, m, st) {
  if (k === 'wayhome') { ofsClose(); if (st.hw) hwOpen(st.hw.id); }
  else if (k === 'map') { ofsClose(); if (st.g) famShowOnMap(st.g.id); }
  else if (k === 'on_way') {
    await famSetOnWay(b.dataset.on === '1', b);
    ofsRefreshSheet();
    renderFamilyTile();
  }
  else if (k === 'whereareyou') { await wbAsk(m.id, b); }
  else if (k === 'wbview') { wbOpen(b.dataset.id); }
}

/* ---------- Shortcut "I'm on my way" (until 1.174 part of js/quickwindows.js, ID "unterwegs" until pinn. 2.0.1) ---------- */
function locWaySheet() {
  if (!famStatus) famLoadStatus().then(() => { if (typeof kzSheetApp !== 'undefined' && kzSheetApp === 'location.way') kzSheetRender(); }).catch(() => {});
  const g = famMyDevice();
  const on = !!(g && famOnWay(g));
  const btn = (act, label, cls) => `<button type="button" class="${cls}" data-lockz="${act}">${label}</button>`;
  return `<p class="kz-hint">${escapeHtml(tk(on ? 'shortcut.sheet.wayOn' : 'shortcut.sheet.wayOff'))}</p>
    ${btn(on ? 'wayoff' : 'wayon', on ? escapeHtml(tk('shortcut.sheet.wayEnd')) : '🚶 ' + escapeHtml(tk('shortcut.sheet.wayStart')), 'kz-btn primary wide')}
    ${btn('sendloc', '📍 ' + escapeHtml(tk('shortcut.sheet.sendLocation')), 'kz-btn wide')}`;
}
function locWaySheetWire(root) {
  if (!root) return;
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-lockz]');
    if (!b || b.disabled) return;
    const act = b.dataset.lockz;
    if (act === 'wayon' || act === 'wayoff') {
      await famSetOnWay(act === 'wayon', b);
      if (typeof kzSheetApp !== 'undefined' && kzSheetApp) kzSheetRender();
    } else if (act === 'sendloc') {
      b.disabled = true;
      try {
        const pos = await famGetPosition();
        if (!pos) { finShowToast(tk('loc.alarmCouldNotSent'), true); return; }
        await famPost('position', pos);
        finShowToast(tk('shortcut.sheet.locationSent'));
      } catch (err) {
        finShowToast(err.message || tk('common.actionFailed'), true);
      } finally { b.disabled = false; }
    }
  });
}

/* ==========================================================
   Wiring: tab "Location" of the family page and its popups (capture listeners – the core keeps only its own clicks)
   ========================================================== */
(function locWireFamily() {
  const pane = document.getElementById('famPane');
  const body = document.getElementById('famModalBody');
  const body2 = document.getElementById('famModal2Body');
  if (!pane || !body || !body2) return;
  const PANE_ACTS = ['showmap', 'follow', 'address', 'on_way', 'guide', 'share', 'shareend', 'sharenow', 'once', 'permanent'];
  pane.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-famchip]');
    if (chip) {
      e.stopImmediatePropagation();
      const id = chip.dataset.famchip;
      if (famHidden.has(id)) famHidden.delete(id); else famHidden.add(id);
      if (famHidden.has(id) && famFollow === id) { famFollow = ''; famTrail = null; famTrailHours = 0; }
      if (famHidden.has(id) && famSelected === id) famSelected = '';
      famRenderChips(); famDrawMap(); famRenderInfo();
      return;
    }
    const act = e.target.closest('[data-famact]');
    if (!act || !PANE_ACTS.includes(act.dataset.famact)) return;
    e.stopImmediatePropagation();
    const id = act.dataset.id;
    switch (act.dataset.famact) {
      case 'showmap': famShowOnMap(id); break;
      case 'follow':
        famFollow = famFollow === id ? '' : id;
        famFollowFree = false;
        if (!famFollow) { famTrail = null; famTrailHours = 0; }
        famRenderChips(); famDrawMap(); famRenderInfo();
        if (famFollow) famStartPolling();
        break;
      case 'address': famLoadAddress(id); break;
      case 'on_way': famSetOnWay(act.dataset.on === '1', act); break;
      case 'guide': famOpenGuide(id); break;
      case 'share': famOpenShare(); break;
      case 'shareend': famShareEnd(act); break;
      case 'sharenow': famShareNow(act); break;
      case 'once': famSendOnce(act); break;
      case 'permanent': famTogglePermanent(act); break;
    }
  }, true);
  pane.addEventListener('change', (e) => {
    if (e.target.id === 'famMinePush') { try { localStorage.setItem('pinn.location.sharePush', e.target.checked ? '1' : '0'); } catch (err) { /* ignore */ } return; }
    const share = e.target.closest('[data-famshare]');
    if (share) { famSetSharing(share.dataset.famshare, share.checked, share); return; }
    if (e.target.id === 'famFollowSel') {
      famFollow = e.target.value;
      famFollowFree = false;
      famSelected = famFollow || famSelected;
      famTrail = null;
      if (!famFollow) famTrailHours = 0;
      famRenderChips(); famDrawMap(); famRenderInfo();
      if (famFollow && famTrailHours) famLoadTrail(true);
      famStartPolling();
      return;
    }
    if (e.target.id === 'famTrailSel') {
      famTrailHours = Number(e.target.value) || 0;
      famLoadTrail(true);
    }
  });

  const MODAL_ACTS = ['adddevice', 'sostest', 'sharedur', 'sharego', 'reloadlog', 'savedevice', 'deldevice', 'guide', 'newuid', 'places', 'addplace',
    'saveplace', 'delplace', 'placesearch', 'placehere', 'placedev'];
  const onModalClick = (e) => {
    const em = e.target.closest('[data-famemoji]');
    if (em && famModalState) {
      e.stopImmediatePropagation();
      famModalState.emoji = em.dataset.famemoji;
      body.querySelectorAll('[data-famemoji]').forEach(b => b.classList.toggle('active', b === em));
      famDrawPick();
      return;
    }
    const hit = e.target.closest('[data-famhit]');
    if (hit) {
      e.stopImmediatePropagation();
      const [la, lo] = hit.dataset.famhit.split(',').map(Number);
      famSetPick(la, lo, true);
      if (famModalState && famModalState.shop) famModalState.address = ntShortAddr(hit.dataset.famhitname || '');
      document.getElementById('famP_results').innerHTML = '';
      return;
    }
    const dv = e.target.closest('[data-famdev]');
    if (dv && famModalState) {
      e.stopImmediatePropagation();
      const id = dv.dataset.famdev;
      famModalState.devices = famModalState.devices.includes(id) ? famModalState.devices.filter(x => x !== id) : famModalState.devices.concat(id);
      dv.classList.toggle('active', famModalState.devices.includes(id));
      return;
    }
    const rc = e.target.closest('[data-famrcpt]');
    if (rc && famModalState) {
      e.stopImmediatePropagation();
      const id = rc.dataset.famrcpt;
      famModalState.recipients = famModalState.recipients.includes(id) ? famModalState.recipients.filter(x => x !== id) : famModalState.recipients.concat(id);
      rc.classList.toggle('active', famModalState.recipients.includes(id));
      return;
    }
    const pl = e.target.closest('[data-famplace]');
    if (pl) { e.stopImmediatePropagation(); if (famPickMap) { famPickMap.destroy(); famPickMap = null; } famOpenPlaceEdit(pl.dataset.famplace); return; }
    const ty = e.target.closest('[data-famtyp]');
    if (ty) { e.stopImmediatePropagation(); famOpenDeviceForm({ type: ty.dataset.famtyp, memberId: famVal('famD_member') }); return; }
    const act = e.target.closest('[data-famact]');
    if (!act || !MODAL_ACTS.includes(act.dataset.famact)) return;
    e.stopImmediatePropagation();
    switch (act.dataset.famact) {
      case 'adddevice': famOpenDeviceForm(null); break;
      case 'sostest': famSosTest(act); break;
      case 'sharedur': famShareDur(act); break;
      case 'sharego': famShareGo(act); break;
      case 'reloadlog': famLoadOsmandLog(); break;
      case 'savedevice': famSaveDevice(act); break;
      case 'deldevice': famDeleteDevice(act.dataset.id); break;
      case 'guide': famOpenGuide(act.dataset.id); break;
      case 'newuid': { const el = document.getElementById('famD_uid'); if (el) el.value = famNewUniqueId(); break; }
      case 'places': if (famPickMap) { famPickMap.destroy(); famPickMap = null; } famModalState = null; famOpenPlaces(); break;
      case 'addplace': famOpenPlaceEdit(''); break;
      case 'saveplace': famSavePlace(act); break;
      case 'delplace': famDeletePlace(); break;
      case 'placesearch': famPlaceSearch(); break;
      case 'placehere':
        if (!navigator.geolocation) { finShowToast(tk('wx.locationNotAvailableDevice'), true); break; }
        navigator.geolocation.getCurrentPosition(
          (pos) => famSetPick(pos.coords.latitude, pos.coords.longitude, true),
          () => finShowToast(tk('wx.locationNotShared'), true),
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
        break;
      case 'placedev': { const g = famDevice(act.dataset.id); if (g && g.position) famSetPick(g.position.lat, g.position.lon, true); break; }
    }
  };
  body.addEventListener('click', onModalClick, true);
  body2.addEventListener('click', onModalClick, true);

  // Buttons at the top of the family page (core elements with data-addon-only="location")
  const placesBtn = document.getElementById('famPlacesBtn');
  if (placesBtn) placesBtn.addEventListener('click', () => famOpenPlaces());
  const setupBtn = document.getElementById('famSetupBtn');
  if (setupBtn) setupBtn.addEventListener('click', async () => {
    if (!famStatus) await famLoadStatus();
    famOpenSetup();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentView === 'family' && familyRecordId && famLocationAllowed()) famLoadStatus();
  });
  window.addEventListener('online', () => { if (currentView === 'family' && famLocationAllowed()) famLoadStatus(); });
  // Back from sleep mode: refresh the map right away
  window.addEventListener('pinn-wach', () => { if (currentView === 'family' && famPollTimer) famStartPolling(); });
  // Setup: log of the latest reports opens
  document.addEventListener('toggle', (e) => {
    if (e.target && e.target.id === 'famLogBox' && e.target.open) famLoadOsmandLog();
  }, true);
})();

/* Live location while pinn. is open (on every page, not only under Family) */
document.addEventListener('visibilitychange', () => shareLiveCheck(false));
window.addEventListener('online', () => shareLiveCheck(false));
setInterval(() => { if (document.visibilityState === 'visible') shareLiveCheck(false); }, 60 * 1000);
setTimeout(() => shareLiveCheck(false), 3000);
// "Where are you?": a question to me, when coming back to the app
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !window.pinnAddon || !window.pinnAddon.ready()) return;
  try { if (famLocationAllowed()) wbCheckIncoming(); } catch (e) { /* app not ready yet */ }
});

/* ==========================================================
   Registration with pinn.
   ========================================================== */
(function locRegister() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  window.pinnAddon.register({
    id: 'location',
    ready: () => {
      try { if (currentView === 'family') renderFamily(); } catch (e) { /* ignore */ }
      try { if (typeof renderFamilyTile === 'function') renderFamilyTile(); } catch (e) { /* ignore */ }
      try { famRenderMine(); } catch (e) { /* ignore */ }
      // locations once right away (the family tile, the quick sheets and the map need them)
      try { if (famLocationAllowed()) famLoadStatus(); } catch (e) { /* ignore */ }
      // the SOS query of the core runs already: ask once more, now with the ways home and shops of this add-on
      try { if (sosEnabled()) { sosStarted = true; sosCheck(); } } catch (e) { /* ignore */ }
      if (!isCurrentUserGuest()) { shopFlush(); shopPlansSync(true); if (!shopCachedPlaces().length) shopRefreshCache(); }
      let q = null;
      try { q = typeof paUrlAtStart !== 'undefined' ? paUrlAtStart : new URLSearchParams(location.search); } catch (e) { q = null; }
      // "Where are you?" - a question to me (not if the address opens one anyway)
      setTimeout(() => { try { if (!(q && (q.get('whereAreYou') || q.get('wobistdu'))) && famLocationAllowed()) wbCheckIncoming(); } catch (e) { /* ignore */ } }, 2500);
      // ?family=<member ID> while the add-on was not there yet: the person on the map
      const fid = q ? (q.get('family') || q.get('familie')) : '';
      if (fid && !locUrlMemberDone) setTimeout(() => { if (!locUrlMemberDone && famLocationAllowed() && isViewAllowed('family') && memberById(fid)) locOpenMember(fid); }, 300);
      if (currentView === 'family' && famPollWanted()) famStartPolling();
    },
    shortcuts: [{
      id: 'way', group: 'safety', c: ['#5C98E8', '#2D63B8'], view: 'family',
      g: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
      label: () => tk('shortcut.app.way'),
      available: () => famLocationAllowed() && isViewAllowed('family'),
      run: () => { if (typeof kzSheetOpen === 'function') kzSheetOpen('location.way'); else famSetTab('location'); },
      sheet: locWaySheet, sheetWire: locWaySheetWire,
    }],
    // ?whereAreYou=<ID> (question / answer), ?wayHome=<ID> (way home; until add-on 1.x ?wobistdu= and ?heimweg=) – from push messages, the bell and the start of the app
    link: (p) => {
      const wb = p.get('whereAreYou') || p.get('wobistdu');
      if (wb) { if (!isCurrentUserGuest()) setTimeout(() => wbOpen(wb), 150); return true; }
      const hw = p.get('wayHome') || p.get('heimweg');
      if (hw) { if (sosEnabled()) { sosStarted = true; hwForceId = hw; sosCheck(); } return true; }
      return false;
    },
    exportLabels: { locations: () => tk('family.location3') },
    provides: {
      // tab "Location" of the family page
      'family.pane.location': () => famLocationHtml(),
      'family.shown.location': () => famAttachMap(),
      // the location for the core (js/family.js, js/familytile.js, js/views.js, js/residence.js)
      'location.devices': () => famDevices(),
      'location.startPolling': () => locStartPolling(),
      'location.stopPolling': () => locStopPolling(),
      'location.refreshLive': () => locRefreshLive(),
      'location.homePoint': () => locHomePoint(),
      'location.memberCard': (m) => locMemberCardHtml(m),
      'location.memberLive': (id) => famIsLive(famDeviceForMember(id)),
      'location.personInfo': (m) => locPersonInfo(m),
      'location.profileButton': (m) => locProfileButton(m),
      'location.quickCard': () => locQuickCardHtml(),
      'location.openMember': (id) => locOpenMember(id),
      'location.resetView': () => { famFitted = false; },
      'location.homeChanged': () => { if (currentView === 'family') { famFitted = false; famLoadStatus(); } },
      'location.cached': () => locCached(),
      'location.fresh': () => locFresh(),
      'location.refresh': () => locRefresh(),
      'location.memberState': (m) => locMemberState(m),
      'location.sheetHtml': (m, st, isMe, part) => locSheetHtml(m, st, isMe, part),
      'location.sheetActs': (m, st) => locSheetActs(m, st),
      'location.sheetAction': (k, b, m, st) => locSheetAction(k, b, m, st),
      'location.sheetShare': (cb) => famSetSharing(cb.dataset.ofsShare, cb.checked, cb),
      'location.sheetOpened': () => wbLoad(),
      'location.sheetTick': () => (wbWaiting() ? wbLoad() : null),
      // bell of the core: ways home
      'location.bellActive': () => ntHwActiveCount(),
      'location.bellHtml': () => ntHwSectionHtml(),
      'location.openWayHome': (id) => hwOpen(id),
      // SOS query of the core: ways home and shops nearby come with it
      'sos.data': (body) => { hwTake(body); lpTake(body); },
      'sos.applied': () => { hwApply(); try { lpRenderBanner(); } catch (e) { /* ignore */ } try { hwSoonCheck(); } catch (e) { /* ignore */ } },
      'sos.poll': () => (hwOpenFlag ? 'open' : (hwList.some(h => h.active) ? 'active' : '')),
      'view.changed': () => { try { lpRenderBanner(); } catch (e) { /* ignore */ } },
      // shops with an address (js/shops.js)
      'shops.sync': (force) => shopPlansSync(!!force),
      'shops.start': () => { if (isCurrentUserGuest()) return; shopFlush(); shopPlansSync(true); if (!shopCachedPlaces().length) shopRefreshCache(); },
      'shops.flush': () => shopFlush(),
      'shops.editOpen': (id) => shopModalOpen(id),
      'shops.editSave': (id, name) => shopModalSave(id, name),
      'shops.delete': (id) => shopQueueDelete(id),
    },
  });
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('location');
