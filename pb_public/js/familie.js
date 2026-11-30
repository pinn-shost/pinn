/* pinn. – js/familie.js
   Part of the pinn. web app (pb_public/index.html). Loaded as a classic <script>, no build step:
   all top-level functions and variables share one global scope with the inline script in
   index.html and the other files in js/. Load order matters – see index.html.
   Loaded right after the inline script and before js/hinweise.js and js/ausblick.js
   (ausblick.js stays last and starts the app with bootApp()).

   Contents (moved unchanged from index.html in 1.42.0, only the comments were translated):
   - Family: emergency passes & location – shared map, sharing the own location, places, devices (fam…)
   - Map – drawn by pinn. itself from OpenStreetMap tiles via the own server
   - SOS – call for help from "Traccar Client", popup, notice at the top, all-clear (sos…)
   - Family tabs and profile per person
   - School & daycare and Pets are add-ons since 1.173.0 (addons/schule, addons/haustiere): their tabs, cards and
     tiles come in through pinnAddon.call('school.…' / 'pets.…') and the provider 'family.pane.<tab>'
   - Weather view & holiday weather – 14-day view, packing lists with destination (wx…, trip…)
   - Wiring of the "Family" page (wireFamily)
   index.html only calls these functions later (when the user acts or from bootApp), never while
   it is still loading – that is why this file may come after the inline script. */

/* ==========================================================
   Family: emergency passes & location (menu "Family")
   ----------------------------------------------------------
   - At the top all family members (picture + name) as buttons. Tapping opens the emergency pass.
     Emergency passes are kept small in the family data (emergencyPasses: { <member ID>: {...} }) and
     can therefore be read and changed offline.
       { birth, blood, height, weight, allergies, conditions, meds: [{ name, dose }], vaccinations,
         organDonor, livingWill, insurance, insuranceNo, doctor, doctorPhone, contacts: [{ name,
         relation, phone }], notes, species, chip, vet, vetPhone, updated, updatedBy }
   - Location (server only, not for guest accounts): one shared map with everyone who shares
     their location. Live locations (newer than 15 min.) blink red. Filter (chips),
     follow (map follows the person) and trail of the last hours.
     Known places (home, school …) with push on arrival/departure, "I'm on my way" with
     automatic end when arriving home. The family's admins manage the devices.
     Server: pb_hooks/ortung.pb.js + pinn-ortung.js. Phones send directly to pinn. (pinn. itself or
     "Traccar Client" in the background); the Traccar container is only used for GPS trackers now.
   - pinn. draws the map itself (OpenStreetMap tiles via the own server) – no third-party
     program code is loaded.
   ========================================================== */
var FAM_POLL_MS = 15000;
var FAM_POLL_FOLLOW_MS = 8000;
var FAM_LIVE_MS = 15 * 60 * 1000;
var LS_FAM_STATUS = 'pinn.famOrtung';
var FAM_PLACE_EMOJIS = ['🏠', '🏫', '🏢', '🌳', '🐕', '🏥', '🛒', '⚽', '👵', '🏊', '🎵', '⛪', '🚉', '📍'];
var FAM_BLOOD = ['', '0+', '0−', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−'];
var famDetailId = null;
var famStatus = null;
var famStatusErr = '';
var famStatusLoading = false;
var famSkew = 0;               // Clock difference server - device
var famPollTimer = null;
var famHidden = new Set();     // devices hidden on the map
var famFollow = '';            // followed device
var famTrailHours = 0;
var famTrail = null;           // { geraet, punkte, at }
var famFollowFree = false;     // moved/zoomed by hand while following: trail stays, map does not jump back
var famSelected = '';          // tapped device (info line below the map)
var famAddress = {};           // device ID -> { lat, lon, name }
var famMap = null;
var famMapHost = null;
var famFitted = false;
var famModalState = null;
var famPickMap = null;

/* ---------- Helpers ---------- */
function famPasses() { return (emergencyPasses && typeof emergencyPasses === 'object') ? emergencyPasses : {}; }
function famPass(id) { const p = famPasses()[id]; return (p && typeof p === 'object') ? p : null; }
function famIsPet(m) { try { return lsIsPet(m); } catch (e) { return false; } }
function famCanEdit() { return !isCurrentUserGuest() && !childLockActive(); }
// AI (Gemini) switched on? Used by the add-ons "School & daycare" (photo of a timetable / letter) and Health (photo of a pack)
function skKiOn() { return !!(typeof recipeKiStatus !== 'undefined' && recipeKiStatus && recipeKiStatus.aktiv); }
function famOrtungAllowed() { return !isCurrentUserGuest(); }
function famDevices() { return (famStatus && Array.isArray(famStatus.geraete)) ? famStatus.geraete : []; }
function famDevice(id) { return famDevices().find(g => g.id === id) || null; }
function famDeviceForMember(mid) {
  const list = famDevices().filter(g => g.memberId === mid);
  return list.filter(g => g.position).sort((a, b) => b.position.zeit - a.position.zeit)[0] || list[0] || null;
}
function famPlaces() { return (famStatus && Array.isArray(famStatus.orte)) ? famStatus.orte : []; }
function famPlace(id) { return id ? (famPlaces().find(o => o.id === id) || null) : null; }
function famHome() { return famPlaces().find(o => o.zuhause) || null; }
function famNow() { return Date.now() + famSkew; }
function famIsLive(g) { return !!(g && g.teilen && g.position && famNow() - g.position.zeit < FAM_LIVE_MS); }
function famUnterwegs(g) { return !!(g && famStatus && famStatus.unterwegs && famStatus.unterwegs[g.id]); }
function famMyMemberId() { const m = currentMember(); return m ? m.id : ''; }
function famMyDevice() {
  const mid = famMyMemberId();
  if (!mid) return null;
  return famDevices().find(g => g.memberId === mid && g.typ === 'handy') || famDevices().find(g => g.memberId === mid) || null;
}
function famColor(m) { return (m && m.color && m.color !== 'transparent') ? m.color : '#00374A'; }
function famDeviceColor(g) { const m = g ? memberById(g.memberId) : null; return famColor(m); }
function famDeviceName(g) { const m = g ? memberById(g.memberId) : null; return m ? memberLabel(m) : (g ? g.name : ''); }
function famAgo(ms) {
  if (!ms) return '';
  const d = Math.max(0, famNow() - ms);
  if (d < 60 * 1000) return tk('devices.justNow');
  if (d < 60 * 60 * 1000) return tk('devices.minutesAgo', { n: Math.round(d / 60000) });
  if (d < 24 * 60 * 60 * 1000) return tk('family.hoursAgo', { n: Math.round(d / 3600000) });
  const dt = new Date(ms);
  return dt.toLocaleDateString(sysLocale(), { day: 'numeric', month: 'short' }) + ', ' + dt.toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' });
}
function famAge(birth) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth || ''));
  if (!m) return null;
  const now = new Date();
  let a = now.getFullYear() - Number(m[1]);
  if (now.getMonth() + 1 < Number(m[2]) || (now.getMonth() + 1 === Number(m[2]) && now.getDate() < Number(m[3]))) a--;
  return a >= 0 && a < 130 ? a : null;
}
function famFmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}
function famTel(phone) { return 'tel:' + String(phone || '').replace(/[^\d+*#]/g, ''); }
function famAttr(s) { return escapeHtml(s).replace(/"/g, '&quot;'); }
function famAvatarInner(m) {
  if (m && m.photo) return `<span class="fam-ava-in"><img src="${famAttr(m.photo)}" alt="" /></span>`;
  if (m && m.avatar) return `<span class="fam-ava-in">${escapeHtml(m.avatar)}</span>`;
  const initial = ((m && m.name) || '?').trim().charAt(0).toUpperCase() || '?';
  return `<span class="fam-ava-in ini" style="background:${famAttr(famColor(m))}">${escapeHtml(initial)}</span>`;
}
function famCopy(text) {
  const done = () => finShowToast(tk('family.copied'));
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, () => famCopyFallback(text, done)); return; }
  } catch (e) { /* continue */ }
  famCopyFallback(text, done);
}
function famCopyFallback(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { finShowToast(tk('family.copyingNotPossible'), true); }
  ta.remove();
}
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
async function famLoadStatus() {
  if (!famOrtungAllowed()) { famStatus = null; return; }
  if (famStatusLoading) return;
  famStatusLoading = true;
  try {
    const res = await apiFetch('/api/pinn/ortung/status', { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (res.status === 404) {
      famStatusErr = tk('family.locationNotInstalledServer');
      if (!famStatus) famStatus = { geraete: [], orte: [], unterwegs: {}, verbunden: false };
    } else if (!res.ok) {
      famStatusErr = body.error || tk('family.locationsNotRetrievableRight');
    } else {
      famStatus = body;
      famStatusErr = '';
      ladenCacheFromStatus(body); // Remember shops with an address for lists as well
      try { pinnTeilenAusStatus(); } catch (e) { /* ignore */ }
      if (body.jetzt) famSkew = Number(body.jetzt) - Date.now();
      try { localStorage.setItem(LS_FAM_STATUS, JSON.stringify({ familie: (currentUser() && currentUser().familie) || '', data: body })); } catch (e) { /* ignore */ }
    }
  } catch (e) {
    famStatusErr = tk('app.offline');
    if (!famStatus) {
      try {
        const c = JSON.parse(localStorage.getItem(LS_FAM_STATUS) || 'null');
        if (c && c.familie === ((currentUser() && currentUser().familie) || '')) famStatus = c.data;
      } catch (e2) { /* ignore */ }
    }
  } finally {
    famStatusLoading = false;
  }
  if (famFollow && famTrailHours) famLoadTrail(false);
  famRefreshLive();
  try { if (currentView === 'uebersicht') renderFamilyTile(); ofsRefreshSheet(); } catch (e) { /* overview not built yet */ }
}
function famStartPolling() {
  famStopPolling();
  if (!famOrtungAllowed()) return;
  const tick = async () => {
    if (currentView !== 'familie' || !famPollWanted()) { famStopPolling(); return; }
    if (document.visibilityState === 'visible') await famLoadStatus();
    if (currentView !== 'familie') return;
    const ms = (window.pinnRuhe && window.pinnRuhe()) ? 60 * 1000 : (famFollow ? FAM_POLL_FOLLOW_MS : FAM_POLL_MS);
    famPollTimer = setTimeout(tick, ms);
  };
  tick();
}
// Back from sleep mode: refresh the map right away
window.addEventListener('pinn-wach', () => { if (currentView === 'familie' && famPollTimer) famStartPolling(); });
function famStopPolling() { clearTimeout(famPollTimer); famPollTimer = null; }
async function famPost(path, payload) {
  return postJson('/api/pinn/ortung/' + path, payload);
}
async function famLoadTrail(force) {
  if (!famFollow || !famTrailHours) { famTrail = null; famDrawMap(); return; }
  if (!force && famTrail && famTrail.geraet === famFollow && famTrail.hours === famTrailHours && Date.now() - famTrail.at < 60000) return;
  try {
    const r = await postJson('/api/pinn/ortung/spur', { geraet: famFollow, stunden: famTrailHours });
    famTrail = { geraet: famFollow, hours: famTrailHours, punkte: Array.isArray(r.punkte) ? r.punkte : [], at: Date.now() };
  } catch (e) {
    famTrail = null;
  }
  famDrawMap();
}

/* ==========================================================
   Map (drawn by pinn. itself, OpenStreetMap tiles via the own server)
   ========================================================== */
function famCreateMap(host, opts) {
  opts = opts || {};
  const TS = 256;
  const el = document.createElement('div');
  el.className = 'fm-map';
  el.setAttribute('data-allow-doubletap', '');
  el.innerHTML = `<div class="fm-pane"><div class="fm-tiles"></div><svg class="fm-svg" xmlns="http://www.w3.org/2000/svg"></svg><div class="fm-marks"></div></div>
    <div class="fm-ctrl">
      <button type="button" data-fm="in" aria-label="${escapeHtml(tk('family.enlarge'))}">+</button>
      <button type="button" data-fm="out" aria-label="${escapeHtml(tk('family.zoomOut'))}">−</button>
      ${opts.fitBtn ? ('<button type="button" data-fm="fit" aria-label="' + escapeHtml(tk('family.showAll')) + '" title="' + escapeHtml(tk('family.showAll')) + '">⤢</button>') : ''}
      ${opts.centerBtn ? '<button type="button" data-fm="me" class="fm-me hidden" aria-label="' + escapeHtml(tk('family.toFollowed')) + '" title="' + escapeHtml(tk('family.toFollowed')) + '">◎</button>' : ''}
    </div>
    <div class="fm-attr">© OpenStreetMap</div>`;
  host.appendChild(el);
  const pane = el.querySelector('.fm-pane');
  const tilesEl = el.querySelector('.fm-tiles');
  const svg = el.querySelector('.fm-svg');
  const marksEl = el.querySelector('.fm-marks');
  const st = { z: 13, cx: 0, cy: 0, w: 1, h: 1 };
  const tiles = new Map();
  let markers = [];   // { id, lat, lon, el }
  let circles = [];   // { lat, lon, r, color }
  let line = [];      // [[lat, lon], ...]
  const clampZ = z => Math.max(3, Math.min(19, Math.round(z)));
  const proj = (lat, lon, z) => {
    const s = TS * Math.pow(2, z);
    const r = Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180;
    return [(lon + 180) / 360 * s, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * s];
  };
  const unproj = (x, y, z) => {
    const s = TS * Math.pow(2, z);
    const n = Math.PI - 2 * Math.PI * y / s;
    return [180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), x / s * 360 - 180];
  };
  function measure() { st.w = el.clientWidth || 1; st.h = el.clientHeight || 1; }
  function toScreen(lat, lon) { const p = proj(lat, lon, st.z); return [p[0] - st.cx + st.w / 2, p[1] - st.cy + st.h / 2]; }
  function toLatLon(sx, sy) { return unproj(st.cx - st.w / 2 + sx, st.cy - st.h / 2 + sy, st.z); }
  function renderTiles() {
    const z = st.z, n = Math.pow(2, z);
    const left = st.cx - st.w / 2, top = st.cy - st.h / 2;
    const x0 = Math.floor(left / TS), x1 = Math.floor((left + st.w) / TS);
    const y0 = Math.max(0, Math.floor(top / TS)), y1 = Math.min(n - 1, Math.floor((top + st.h) / TS));
    const want = new Set();
    for (let tx = x0; tx <= x1; tx++) {
      for (let ty = y0; ty <= y1; ty++) {
        const wx = ((tx % n) + n) % n;
        const key = z + '/' + tx + '/' + ty;
        want.add(key);
        let img = tiles.get(key);
        if (!img) {
          img = document.createElement('img');
          img.className = 'fm-tile';
          img.alt = '';
          img.draggable = false;
          img.decoding = 'async';
          img.onerror = () => { if (!img.dataset.fb) { img.dataset.fb = '1'; img.src = `https://tile.openstreetmap.org/${z}/${wx}/${ty}.png`; } };
          img.src = `/api/pinn/ortung/kachel/${z}/${wx}/${ty}`;
          tilesEl.appendChild(img);
          tiles.set(key, img);
        }
        img.style.transform = `translate(${Math.round(tx * TS - left)}px, ${Math.round(ty * TS - top)}px)`;
      }
    }
    tiles.forEach((img, key) => { if (!want.has(key)) { img.remove(); tiles.delete(key); } });
  }
  function metersToPx(m, lat) { return m / (156543.03392 * Math.cos(lat * Math.PI / 180) / Math.pow(2, st.z)); }
  function renderOverlay() {
    svg.setAttribute('width', st.w);
    svg.setAttribute('height', st.h);
    let html = '';
    circles.forEach(c => {
      const p = toScreen(c.lat, c.lon);
      const r = Math.max(4, metersToPx(c.r, c.lat));
      html += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r.toFixed(1)}" fill="${c.color}" fill-opacity="0.12" stroke="${c.color}" stroke-opacity="0.7" stroke-width="2" stroke-dasharray="${c.dash ? '6 5' : ''}"></circle>`;
    });
    if (line.length > 1) {
      const pts = line.map(q => toScreen(q[0], q[1])).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      html += `<polyline points="${pts}" fill="none" stroke="#ffffff" stroke-opacity="0.9" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"></polyline>`;
      html += `<polyline points="${pts}" fill="none" stroke="${opts.lineColor || '#00374A'}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"></polyline>`;
      const s = toScreen(line[0][0], line[0][1]);
      html += `<circle cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="5" fill="#fff" stroke="${opts.lineColor || '#00374A'}" stroke-width="3"></circle>`;
    }
    svg.innerHTML = html;
    markers.forEach(mk => {
      const p = toScreen(mk.lat, mk.lon);
      mk.el.style.left = Math.round(p[0]) + 'px';
      mk.el.style.top = Math.round(p[1]) + 'px';
    });
  }
  function render() { measure(); renderTiles(); renderOverlay(); }
  function setView(lat, lon, z) {
    if (z != null) st.z = clampZ(z);
    const p = proj(lat, lon, st.z);
    st.cx = p[0]; st.cy = p[1];
    render();
  }
  function zoomAt(sx, sy, dz) {
    const nz = clampZ(st.z + dz);
    if (nz === st.z) return;
    const wx = st.cx - st.w / 2 + sx, wy = st.cy - st.h / 2 + sy;
    const f = Math.pow(2, nz - st.z);
    st.z = nz;
    st.cx = wx * f - (sx - st.w / 2);
    st.cy = wy * f - (sy - st.h / 2);
    render();
  }
  function fit(points, maxZ) {
    measure();
    const pts = (points || []).filter(p => p && isFinite(p[0]) && isFinite(p[1]));
    if (!pts.length) return false;
    if (pts.length === 1) { setView(pts[0][0], pts[0][1], Math.min(maxZ || 16, 16)); return true; }
    let z = maxZ || 17;
    for (; z > 3; z--) {
      const ps = pts.map(p => proj(p[0], p[1], z));
      const xs = ps.map(p => p[0]), ys = ps.map(p => p[1]);
      if (Math.max(...xs) - Math.min(...xs) <= st.w - 90 && Math.max(...ys) - Math.min(...ys) <= st.h - 110) break;
    }
    const ps = pts.map(p => proj(p[0], p[1], z));
    const xs = ps.map(p => p[0]), ys = ps.map(p => p[1]);
    st.z = z;
    st.cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    st.cy = (Math.max(...ys) + Math.min(...ys)) / 2 - 12;
    render();
    return true;
  }
  function setMarkers(list) {
    marksEl.innerHTML = '';
    markers = (list || []).map(m => {
      const d = document.createElement('div');
      d.className = 'fm-mk-wrap ' + (m.cls || '');
      if (m.id) d.dataset.mk = m.id;
      d.innerHTML = m.html;
      marksEl.appendChild(d);
      return { id: m.id, lat: m.lat, lon: m.lon, el: d };
    });
    renderOverlay();
  }
  function setCircles(list) { circles = list || []; renderOverlay(); }
  function setLine(list) { line = list || []; renderOverlay(); }

  // Controls: drag, two-finger zoom, mouse wheel, double tap
  const ptrs = new Map();
  let drag = null, pinch = null, moved = false, downTarget = null, lastTap = 0, wheelAt = 0;
  const rel = (x, y) => { const r = el.getBoundingClientRect(); return [x - r.left, y - r.top]; };
  el.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('.fm-ctrl')) return;
    try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    ptrs.set(ev.pointerId, rel(ev.clientX, ev.clientY));
    if (ptrs.size === 1) {
      drag = { p: rel(ev.clientX, ev.clientY), cx: st.cx, cy: st.cy };
      moved = false;
      downTarget = ev.target;
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c: null, s: 1, z: st.z, cx: st.cx, cy: st.cy };
      pinch.c = pinch.c0;
      drag = null;
      moved = true;
    }
  });
  el.addEventListener('pointermove', (ev) => {
    if (!ptrs.has(ev.pointerId)) return;
    const p = rel(ev.clientX, ev.clientY);
    ptrs.set(ev.pointerId, p);
    if (pinch && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      pinch.s = (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1) / pinch.d;
      pinch.c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      pane.style.transformOrigin = `${pinch.c0[0]}px ${pinch.c0[1]}px`;
      pane.style.transform = `translate(${pinch.c[0] - pinch.c0[0]}px, ${pinch.c[1] - pinch.c0[1]}px) scale(${pinch.s})`;
      return;
    }
    if (!drag) return;
    const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1];
    if (!moved && Math.abs(dx) + Math.abs(dy) > 6) { moved = true; if (opts.onUserMove) opts.onUserMove(); }
    if (moved) { st.cx = drag.cx - dx; st.cy = drag.cy - dy; renderTiles(); renderOverlay(); }
  });
  const up = (ev) => {
    if (!ptrs.has(ev.pointerId)) return;
    ptrs.delete(ev.pointerId);
    if (pinch) {
      if (ptrs.size < 2) {
        const dz = Math.round(Math.log2(pinch.s || 1));
        const nz = clampZ(pinch.z + dz);
        const f = Math.pow(2, nz - pinch.z);
        const wx = pinch.cx - st.w / 2 + pinch.c0[0], wy = pinch.cy - st.h / 2 + pinch.c0[1];
        st.z = nz;
        st.cx = wx * f - (pinch.c[0] - st.w / 2);
        st.cy = wy * f - (pinch.c[1] - st.h / 2);
        pane.style.transform = '';
        pinch = null;
        drag = null;
        render();
        if (opts.onUserMove) opts.onUserMove();
      }
      return;
    }
    if (ptrs.size === 0 && drag) {
      if (!moved && ev.type === 'pointerup') {
        const p = rel(ev.clientX, ev.clientY);
        const now = Date.now();
        const mk = downTarget && downTarget.closest ? downTarget.closest('[data-mk]') : null;
        if (now - lastTap < 300) { zoomAt(p[0], p[1], 1); lastTap = 0; }
        else {
          lastTap = now;
          if (mk && opts.onMarker) opts.onMarker(mk.dataset.mk);
          else if (opts.onTap) { const ll = toLatLon(p[0], p[1]); opts.onTap(ll[0], ll[1]); }
        }
      }
      drag = null;
    }
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const now = Date.now();
    if (now - wheelAt < 220) return;
    wheelAt = now;
    const p = rel(ev.clientX, ev.clientY);
    zoomAt(p[0], p[1], ev.deltaY < 0 ? 1 : -1);
    if (opts.onUserMove) opts.onUserMove();
  }, { passive: false });
  el.querySelector('.fm-ctrl').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-fm]');
    if (!b) return;
    ev.stopPropagation();
    if (b.dataset.fm === 'in') zoomAt(st.w / 2, st.h / 2, 1);
    else if (b.dataset.fm === 'out') zoomAt(st.w / 2, st.h / 2, -1);
    else if (b.dataset.fm === 'fit' && opts.onFit) opts.onFit();
    else if (b.dataset.fm === 'me' && opts.onCenter) opts.onCenter();
  });
  let ro = null;
  try { ro = new ResizeObserver(() => render()); ro.observe(el); } catch (e) { window.addEventListener('resize', render); }
  measure();
  return {
    el, setView, fit, setMarkers, setCircles, setLine, render, zoomAt,
    showCenter(on) { const b = el.querySelector('[data-fm="me"]'); if (b) b.classList.toggle('hidden', !on); },
    center() { return unproj(st.cx, st.cy, st.z); },
    zoom() { return st.z; },
    destroy() { try { if (ro) ro.disconnect(); } catch (e) { /* ignore */ } el.remove(); },
  };
}

/* ==========================================================
   Display
   ========================================================== */
function renderFamily() {
  const pane = document.getElementById('famPane');
  if (!pane) return;
  if (famTab === 'ortung' && !famOrtungAllowed()) famTab = 'uebersicht';
  if ((famTab === 'schule' || famTab === 'tiere') && !famAddonTab(famTab)) famTab = 'uebersicht';
  if (famDetailId && !memberById(famDetailId)) famDetailId = null;
  document.querySelectorAll('.fam-tab-btn').forEach(b => {
    b.classList.toggle('active', !famDetailId && b.dataset.famtab === famTab);
    if (b.dataset.famtab === 'ortung') b.classList.toggle('hidden', !famOrtungAllowed());
  });
  const inOrtung = famTab === 'ortung' && !famDetailId;
  const placesBtn = document.getElementById('famPlacesBtn');
  const setupBtn = document.getElementById('famSetupBtn');
  if (placesBtn) placesBtn.classList.toggle('hidden', !inOrtung || !famOrtungAllowed() || !famCanEdit());
  if (setupBtn) setupBtn.classList.toggle('hidden', !inOrtung || !isCurrentUserAdmin());
  paCall('school.syncTasks');
  // Locked area (js/menuesperre.js, since 1.168.0): lock card instead of the content; Health also covers the emergency pass
  const subLock = (sub) => typeof mlsSubLocked === 'function' && mlsSubLocked('familie', sub);
  if (famDetailId) {
    const m = memberById(famDetailId);
    if (famDetailMode === 'pass' && subLock('gesundheit')) pane.innerHTML = mlsLockedPaneHtml('familie', 'gesundheit');
    else pane.innerHTML = famDetailMode === 'pass' ? famDetailHtml(m) : famProfileHtml(m);
  } else if (famTab !== 'uebersicht' && subLock(famTab)) {
    pane.innerHTML = mlsLockedPaneHtml('familie', famTab);
  } else if (famAddonTab(famTab)) {
    // School & daycare, Pets (add-ons since 1.173.0): the add-on draws the tab and wires it itself
    pane.innerHTML = paCall('family.pane.' + famTab) || '';
    paCall('family.shown.' + famTab);
  } else if (famTab === 'gesundheit') {
    // Health (js/gesundheit.js, since 1.149.0) – replaces the former tab "Emergency"
    pane.innerHTML = (ghPersonId && memberById(ghPersonId)) ? ghPersonHtml(memberById(ghPersonId)) : ghPaneHtml();
  } else if (famTab === 'ortung') {
    pane.innerHTML = famOrtungHtml();
    famAttachMap();
  } else {
    pane.innerHTML = famHomeHtml();
  }
  famRefreshLive();
}

function famPersonHtml(m) {
  const g = famOrtungAllowed() ? famDeviceForMember(m.id) : null;
  const live = famIsLive(g);
  const pos = g && g.teilen ? g.position : null;
  let sub = '';
  if (g && famUnterwegs(g)) sub = tk('family.wayHome');
  else if (g && !g.teilen) sub = tk('family.locationOff');
  else if (pos) {
    const pl = famPlace(pos.ort);
    sub = (pl ? pl.emoji + ' ' + pl.name : (live ? tk('loc.statusOnTheWay') : tk('loc.statusLastSeen'))) + ' · ' + famAgo(pos.zeit);
  } else if (famPass(m.id)) sub = tk('family.emergencyCard');
  const sosA = sosActiveFor(m.id);
  if (sosA) sub = tk('family.sosActive');
  return `<button type="button" class="fam-person${sosA ? ' sos' : ''}" data-${sosA ? 'sosopen' : 'famopen'}="${famAttr(sosA ? sosA.id : m.id)}" style="--fam:${famAttr(famColor(m))}">
    <span class="fam-ava">${famAvatarInner(m)}${live ? ('<span class="fam-ping" title="' + escapeHtml(tk('family.liveLocation')) + '"></span>') : ''}</span>
    <span class="fam-name">${escapeHtml(memberLabel(m))}</span>
    <span class="fam-sub">${escapeHtml(sub)}</span>
  </button>`;
}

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
  return famDevices().filter(g => g.teilen && g.position && !famHidden.has(g.id));
}
// Home for the map: from the location data, otherwise from Settings → Home
function famHomePoint() {
  if (famStatus && famStatus.zuhause && isFinite(famStatus.zuhause.lat)) return famStatus.zuhause;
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
    <div class="fm-mk-lbl">${sosA ? '🆘 ' : ''}${escapeHtml(famDeviceName(g))}${famUnterwegs(g) ? ' 🚶' : ''}</div>
  </div>`;
}
function famDrawMap() {
  if (!famMap || !document.getElementById('famMapSlot')) return;
  const devs = famVisibleDevices();
  const placeMarks = famPlaces().map(o => ({ lat: o.lat, lon: o.lon, html: `<div class="fm-place">${escapeHtml(o.emoji || '📍')}</div>`, cls: 'is-place' }));
  if (famPin) placeMarks.push({ lat: famPin.lat, lon: famPin.lon, html: `<div class="fm-place">📍</div><div class="fm-mk-lbl">${escapeHtml(famPin.label || tk('chat.loc.label'))}</div>`, cls: 'is-place' });
  const devMarks = devs.slice().sort((a, b) => (a.id === famSelected) - (b.id === famSelected)).map(g => ({ id: g.id, lat: g.position.lat, lon: g.position.lon, html: famMarkerHtml(g) }));
  famMap.setMarkers(placeMarks.concat(devMarks));
  famMap.setCircles(famPlaces().map(o => ({ lat: o.lat, lon: o.lon, r: Number(o.radius) || 150, color: o.zuhause ? '#2F7D4F' : '#00374A', dash: !o.zuhause })));
  const tr = famTrail && famTrail.geraet === famFollow && famTrailHours ? famTrail.punkte : [];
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
  const devs = famDevices().filter(g => g.teilen && g.position);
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
  if (famPin && !(g && g.position && g.teilen)) {
    box.innerHTML = `<div class="fam-info"><div class="flex items-start gap-3"><div class="min-w-0 flex-1"><div class="font-medium text-sm">📍 ${escapeHtml(famPin.label || tk('chat.loc.label'))}</div><div class="text-xs text-ink/60 mt-0.5">${escapeHtml(tk('chat.loc.fromChat'))}</div></div></div><div class="flex flex-wrap gap-2 mt-2"><button type="button" class="fz-mini-btn" data-famact="pin-clear">${escapeHtml(tk('chat.loc.removePin'))}</button></div></div>`;
    const clr = box.querySelector('[data-famact="pin-clear"]');
    if (clr) clr.addEventListener('click', () => { famPin = null; famDrawMap(); famRenderInfo(); });
    return;
  }
  if (!g || !g.position || !g.teilen) { box.innerHTML = ''; return; }
  const p = g.position;
  const pl = famPlace(p.ort);
  const live = famIsLive(g);
  const addr = famAddress[g.id] && Math.abs(famAddress[g.id].lat - p.lat) < 0.0002 && Math.abs(famAddress[g.id].lon - p.lon) < 0.0002 ? famAddress[g.id].name : '';
  const facts = [
    live ? ('<span class="text-red-600 font-medium">' + tk('family.live') + '</span>') : '',
    famAgo(p.zeit),
    p.akku != null ? (p.laedt ? '🔌 ' : '🔋 ') + p.akku + ' %' : '',
    p.tempo ? '🏃 ' + PINN_REGION.fmtSpeed(p.tempo) : '',
    p.genau ? '± ' + PINN_REGION.fmtSmall(p.genau) : '',
  ].filter(Boolean).join(' · ');
  const nav = isAppleMobile()
    ? `https://maps.apple.com/?ll=${p.lat},${p.lon}&q=${encodeURIComponent(famDeviceName(g))}`
    : `geo:${p.lat},${p.lon}?q=${p.lat},${p.lon}(${encodeURIComponent(famDeviceName(g))})`;
  box.innerHTML = `<div class="fam-info">
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <div class="font-medium text-sm">${escapeHtml(famDeviceName(g))}${famUnterwegs(g) ? (' ' + tk('family.wayHome2')) : ''}</div>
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
  if (famStatus && famStatus.verbunden === false && famStatus.fehler && !famStatusErr) notes.push(['urgent', '⚠️', escapeHtml(famStatus.fehler)]);
  else if (famStatus && famStatus.fehler && !famStatusErr && isCurrentUserAdmin()) notes.push(['warn', '🛰️', escapeHtml(famStatus.fehler)]);
  if (famStatus && !famDevices().some(g => g.teilen && g.position)) {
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
  if (!g || !g.teilen) return '';
  if (g.endeZuhause) return du ? tk('loc.untilYouAreHome') : tk('loc.untilArrivalHome');
  if (g.bis) {
    const d = new Date(g.bis);
    const heute = new Date().toDateString() === d.toDateString();
    return tk('loc.untilTime', { time: (heute ? '' : d.toLocaleDateString(sysLocale(), { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' ') + tk('cal.timeAt', { time: d.toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' }) }) });
  }
  return du ? tk('loc.untilYouStop') : '';
}
function famMyPhone() {
  const mid = famMyMemberId();
  return mid ? (famDevices().find(g => g.memberId === mid && g.typ === 'handy') || null) : null;
}
function famRenderMine() {
  const box = document.getElementById('famMine');
  if (!box) return;
  const mid = famMyMemberId();
  if (!mid || !famStatus || isCurrentUserGuest()) { box.innerHTML = ''; return; }
  const g = famMyPhone();
  const unterwegs = famUnterwegs(g);
  const dauerhaft = !!(g && g.teilen && !g.nurEinmal);
  const einmal = !!(g && g.nurEinmal);
  const p = g ? g.position : null;
  const appFresh = !!(p && p.quelle === 'app' && famNow() - p.zeit < 30 * 60 * 1000);
  const quelle = p ? (p.quelle === 'app' ? ' · ' + tk('loc.fromTraccar') : (p.quelle === 'pinn' || p.quelle === 'einmal') ? ' · ' + tk('loc.fromPinn') : '') : '';
  const bis = famShareUntil(g, true);
  let head;
  if (dauerhaft) {
    head = `<div class="flex items-start gap-2 mb-2"><span class="fam-dot" style="margin-top:6px"></span><div class="min-w-0">
        <div class="text-sm font-medium">${tk('loc.youSendPermanently')}${bis ? ' · ' + escapeHtml(bis) : ''}</div>
        <div class="text-[11px] text-ink/50 mt-0.5">${p ? (tk('family.lastTime') + ' ') + escapeHtml(famAgo(p.zeit)) + escapeHtml(quelle) : tk('loc.noLocationArrivedYet')} · ${tk('loc.nothingSentStanding')}</div>
      </div></div>`;
  } else if (einmal) {
    head = `<p class="text-xs text-ink/60 mb-2">${tk('loc.sentOnceVisible', { ago: escapeHtml(famAgo(p.zeit)), until: escapeHtml(bis) })}</p>`;
  } else {
    head = `<p class="text-xs text-ink/55 mb-2">${tk('loc.familyDoesntSeeYou')}${g && g.zuletzt && g.zuletzt.quelle === 'app' && famNow() - g.zuletzt.zeit < 24 * 3600 * 1000 ? ' ' + tk('loc.traccarSetUpShownWhen') : ''}</p>`;
  }
  const bg = dauerhaft && !appFresh
    ? `<div class="fz-note-box mb-2"><span>💤</span><span class="text-xs">${tk('loc.whilePinnOpen')}</span></div>`
    : '';
  box.innerHTML = `<div class="fam-card">
    <div class="fz-h">${tk('family.myLocation')}</div>
    ${head}
    ${bg}
    <label class="fz-check"><input type="checkbox" data-famact="dauerhaft"${dauerhaft ? ' checked' : ''} /><span>${tk('loc.sendPermanently')}<span class="block text-[11px] text-ink/45">${tk('loc.familySeesLiveDuration')}</span></span></label>
    <label class="fz-check"><input type="checkbox" id="famMinePush"${famSharePushPref() ? ' checked' : ''} /><span>🔔 ${tk('loc.notifyFamilyPush')}<span class="block text-[11px] text-ink/45">${tk('loc.whenSwitchingOnSos')}</span></span></label>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="fz-mini-btn primary" data-famact="einmal">📍 ${tk('loc.sendOnce')}</button>
      ${dauerhaft ? '<button type="button" class="fz-mini-btn" data-famact="share">⏱ ' + tk('loc.changeDuration') + '</button>' : ''}
      <button type="button" class="fz-mini-btn${unterwegs ? ' primary' : ''}" data-famact="unterwegs" data-an="${unterwegs ? '0' : '1'}">${unterwegs ? tk('family.endWayHome') : tk('family.imMyWayHome')}</button>
      ${g ? `<button type="button" class="fz-mini-btn" data-famact="guide" data-id="${famAttr(g.id)}">⚙︎ ${tk('loc.backgroundApp')}</button>` : ''}
    </div>
    <button type="button" id="famSosBtn" class="fam-sos-btn${famSosUntil ? ' counting' : ''}" data-famact="sos">${famSosLabel()}</button>
    ${unterwegs ? `<p class="text-[11px] text-ink/45 mt-2">${tk('family.familyHasBeenNotified')}</p>` : ''}
  </div>`;
}
// Parts of the page that change with new locations (without rebuilding the map)
function famRefreshLive() {
  if (currentView !== 'familie') return;
  const grid = document.getElementById('famGrid');
  if (grid) grid.innerHTML = members.map(famPersonHtml).join('');
  famRenderMine();
  famRenderChips();
  famDrawMap();
  famRenderInfo();
  famRenderNote();
  const loc = document.getElementById('famDetailLoc');
  if (loc && famDetailId) loc.innerHTML = famDetailLocHtml(memberById(famDetailId));
  const ping = document.getElementById('famDetailPing');
  if (ping && famDetailId) ping.classList.toggle('hidden', !famIsLive(famDeviceForMember(famDetailId)));
}

/* ---------- View emergency pass ---------- */
// Weights are stored in kg; shown and typed in kg or lb depending on the region (see PINN_REGION.wTo / wFrom)
function famWUnit() { return PINN_REGION.wUnit() === 'kg' ? PINN_REGION.unit('kg') : 'lb'; }
function famWeightText(raw) {
  const v = Number(String(raw).replace(',', '.'));
  if (!isFinite(v) || v <= 0) return String(raw) + ' ' + PINN_REGION.unit('kg');
  return String(PINN_REGION.wTo(v)).replace('.', ',') + ' ' + famWUnit();
}
function famWeightIn(raw) {
  const v = Number(String(raw == null ? '' : raw).replace(',', '.'));
  return !isFinite(v) || v <= 0 || PINN_REGION.wUnit() === 'kg' ? (raw == null ? '' : raw) : String(PINN_REGION.wTo(v)).replace('.', ',');
}
function famWeightOut(typed) {
  const v = Number(String(typed).replace(',', '.'));
  if (!isFinite(v) || v <= 0 || PINN_REGION.wUnit() === 'kg') return typed;
  return String(Math.round(PINN_REGION.wFrom(v) * 100) / 100);
}
function famRow(label, value, extra) {
  if (value == null || String(value).trim() === '') return '';
  return `<div class="fam-row"><div class="fam-k">${escapeHtml(label)}</div><div class="fam-v">${escapeHtml(value)}</div>${extra || ''}</div>`;
}
function famCallBtn(phone) {
  return phone ? `<a class="fz-mini-btn primary" href="${famAttr(famTel(phone))}">${tk('family.call')}</a>` : '';
}
function famDetailLocHtml(m) {
  if (!m || !famOrtungAllowed()) return '';
  const g = famDeviceForMember(m.id);
  if (!g) return '';
  const p = g.teilen ? g.position : null;
  const pl = p ? famPlace(p.ort) : null;
  const live = famIsLive(g);
  const own = g.memberId === famMyMemberId();
  const canToggle = own || isCurrentUserAdmin();
  return `<div class="fam-card">
    <div class="fz-h">${tk('family.location2')}</div>
    <div class="text-sm">${!g.teilen ? tk('family.locationNotShared') : p ? `${live ? ('<span class="text-red-600 font-medium">' + tk('family.live') + '</span> · ') : ''}${pl ? escapeHtml(pl.emoji + ' ' + pl.name) + ' · ' : ''}${escapeHtml(famAgo(p.zeit))}${p.akku != null ? ' · 🔋 ' + p.akku + ' %' : ''}` : tk('family.noLocationReceivedYet')}</div>
    ${famUnterwegs(g) ? ('<div class="text-xs text-ink/60 mt-1">' + tk('family.wayHome') + '</div>') : ''}
    ${g.teilen && famShareUntil(g) ? `<div class="text-xs text-ink/60 mt-1">⏱ ${g.nurEinmal ? tk('loc.sentOnceVisibleUntil', { until: escapeHtml(famShareUntil(g)) }) : tk('loc.sharedUntil', { until: escapeHtml(famShareUntil(g)) })}</div>` : ''}
    <div class="flex flex-wrap gap-2 mt-2">
      ${p ? `<button type="button" class="fz-mini-btn primary" data-famact="showmap" data-id="${famAttr(g.id)}">${tk('family.showMap')}</button>` : ''}
      ${canToggle ? `<label class="fz-check" style="margin:0;align-items:center"><input type="checkbox" data-famshare="${famAttr(g.id)}"${g.teilen && !g.nurEinmal ? ' checked' : ''} /><span>${tk('loc.sendPermanently')}</span></label>` : ''}
    </div>
  </div>`;
}
// Emergency numbers of the selected country (Settings → Language & region)
function regionNotruf() {
  return (window.PINN_REGION && PINN_REGION.notruf) || { polizei: '110', rettung: '112', feuer: '112', allgemein: '112' };
}
// Emergency buttons for the SOS popup: police and ambulance/fire brigade – or one number for everything (e.g. 911)
function sosEmergencyCalls(policeLabel) {
  const n = regionNotruf();
  const btn = (cls, ic, nr, label) => `<a class="sos-call ${cls}" href="tel:${escapeHtml(nr)}"><span class="ic">${ic}</span><b>${escapeHtml(nr)}</b><span>${escapeHtml(label)}</span></a>`;
  if (n.polizei === n.rettung && n.rettung === n.feuer) return [btn('rescue', '🆘', n.polizei, tk('emergency.call'))];
  const out = [btn('police', '🚓', n.polizei, policeLabel || tk('emergency.police'))];
  if (n.rettung === n.feuer) out.push(btn('rescue', '🚑', n.rettung, tk('emergency.ambulanceFire')));
  else { out.push(btn('rescue', '🚑', n.rettung, tk('emergency.ambulance'))); out.push(btn('fire', '🚒', n.feuer, tk('emergency.fire'))); }
  return out;
}
// "110/112" or "911" – for hint texts
function regionNotrufText() {
  const n = regionNotruf();
  const nrs = [n.polizei, n.rettung, n.feuer].filter((x, i, a) => x && a.indexOf(x) === i);
  return nrs.join('/') || '112';
}
function famDetailHtml(m) {
  const p = famPass(m.id) || {};
  const pet = famIsPet(m);
  const age = famAge(p.birth);
  const color = famColor(m);
  const sub = [m.role && memberLabel(m) !== m.role ? m.role : '', age != null ? tk('family.ageYears', { n: age }) : '', pet && p.species ? p.species : ''].filter(Boolean).join(' · ');
  const meds = (Array.isArray(p.meds) ? p.meds : []).filter(x => x && (x.name || x.dose));
  const contacts = (Array.isArray(p.contacts) ? p.contacts : []).filter(x => x && (x.name || x.phone));
  const hasAny = Object.keys(p).some(k => !['updated', 'updatedBy'].includes(k) && (Array.isArray(p[k]) ? p[k].some(x => x && Object.values(x).some(Boolean)) : String(p[k] || '').trim()));
  const editBtn = famCanEdit() ? `<button type="button" class="fz-act-btn" data-famact="edit"><span class="fz-ti">✏️</span>${tk('common.edit')}</button>` : '';
  const rettung = regionNotruf().rettung;
  const sos = `<a class="fz-act-btn fam-sos" href="tel:${escapeHtml(rettung)}"><span class="fz-ti">🚑</span>${tk('family.call2', { rettung: escapeHtml(rettung) })}</a>`;
  const vet = pet && p.vetPhone ? `<a class="fz-act-btn" href="${famAttr(famTel(p.vetPhone))}"><span class="fz-ti">🐾</span>${tk('family.vet')}</a>` : '';
  const doc = !pet && p.doctorPhone ? `<a class="fz-act-btn" href="${famAttr(famTel(p.doctorPhone))}"><span class="fz-ti">🩺</span>${tk('family.doctor')}</a>` : '';

  const medCard = pet
    ? [famRow(tk('family.speciesBreed'), p.species), famRow(tk('family.dateBirth'), famFmtDate(p.birth)), famRow(tk('family.chipNumber'), p.chip), famRow(tk('family.weight'), p.weight ? famWeightText(p.weight) : ''),
       famRow(tk('family.allergiesIntolerances'), p.allergies), famRow(tk('family.illnesses'), p.conditions), famRow(tk('family.vaccinations'), p.vaccinations)].join('')
    : [famRow(tk('family.dateBirth'), famFmtDate(p.birth)), famRow(tk('family.bloodType'), p.blood), famRow(tk('family.heightWeight'), [p.height ? PINN_REGION.fmtHeight(p.height) : '', p.weight ? famWeightText(p.weight) : ''].filter(Boolean).join(' · ')),
       famRow(tk('family.allergies'), p.allergies), famRow(tk('family.preExistingConditions'), p.conditions), famRow(tk('family.vaccinations'), p.vaccinations),
       famRow(tk('family.organDonation'), p.organDonor ? { ja: tk('family.yesIdAvailable'), nein: tk('family.no'), teilweise: tk('family.partiallySeeCard') }[p.organDonor] || p.organDonor : ''), famRow(tk('family.livingWill'), p.livingWill)].join('');
  const medsHtml = meds.length ? `<div class="fam-row"><div class="fam-k">${tk('lists.t.i.medication')}</div><div class="fam-v">${meds.map(x => `<div>💊 <b>${escapeHtml(x.name || '')}</b>${x.dose ? ' · ' + escapeHtml(x.dose) : ''}</div>`).join('')}</div></div>` : '';
  const careCard = pet
    ? [famRow(tk('family.vet'), p.vet, famCallBtn(p.vetPhone)), famRow(tk('family.insurance'), p.insurance), famRow(tk('family.insuranceNo'), p.insuranceNo)].join('')
    : [famRow(tk('family.healthInsurance'), p.insurance), famRow(tk('family.insuranceNo2'), p.insuranceNo), famRow(tk('family.gp'), p.doctor, famCallBtn(p.doctorPhone))].join('');
  const contactsHtml = contacts.map(c => `<div class="fam-row"><div class="fam-v"><b>${escapeHtml(c.name || '')}</b>${c.relation ? `<span class="text-ink/50"> · ${escapeHtml(c.relation)}</span>` : ''}${c.phone ? `<div class="text-xs text-ink/50">${escapeHtml(c.phone)}</div>` : ''}</div>${famCallBtn(c.phone)}</div>`).join('');
  const by = p.updatedBy ? (familyProfiles.find(x => x.id === p.updatedBy) || {}).username || '' : '';
  return `
    <button type="button" class="self-start text-sm text-ink/55 hover:text-pine -mb-1" data-famact="back">‹ ${famPassFrom === 'profil' ? escapeHtml(memberLabel(m)) : tk('cal.back')}</button>
    <div class="fz-hero" style="--fz:${famAttr(color)}">
      ${bwBand(bwKey('person', m.id), '<div class="fam-band"><svg class="fam-ecg" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22 H105 L114 10 L124 34 L134 4 L146 30 L154 22 H300"></path></svg></div>')}
      <div class="fam-hero-ava"><span class="fam-ava big" style="--fam:${famAttr(color)}">${famAvatarInner(m)}<span id="famDetailPing" class="fam-ping${famIsLive(famDeviceForMember(m.id)) ? '' : ' hidden'}"></span></span></div>
      <div class="fam-hero-body">
        <div class="flex items-center gap-2 flex-wrap">
          <div class="font-serif text-xl">${escapeHtml(memberLabelRaw(m))}</div>
          ${!pet && p.blood ? `<span class="fam-blood">🩸 ${escapeHtml(p.blood)}</span>` : ''}
        </div>
        <div class="text-xs text-ink/50 mt-0.5">${escapeHtml(sub || (pet ? tk('search.type.pet') : tk('family.emergencyCard2')))}</div>
        <div class="flex gap-2 mt-3">${sos}${doc}${vet}${editBtn}</div>
      </div>
    </div>
    <div id="famDetailLoc">${famDetailLocHtml(m)}</div>
    ${!hasAny ? `<div class="fam-card text-center py-6">
        <div class="text-4xl mb-2">🩺</div>
        <div class="font-serif text-lg mb-1">${tk('family.noEmergencyCardYet')}</div>
        <p class="text-sm text-ink/50 mb-3">${pet ? tk('family.chipNumberVetMedication') : tk('family.bloodTypeAllergiesMedication')}</p>
        ${famCanEdit() ? ('<button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="edit">' + tk('family.fillNow') + '</button>') : ''}
      </div>` : `
      ${(contactsHtml || p.phone) ? `<div class="fam-card"><div class="fz-h">${tk('family.emergencyContacts')}</div>${famRow(pet ? tk('family.trackerSim') : tk('family.ownPhone'), p.phone, famCallBtn(p.phone))}${contactsHtml}</div>` : ''}
      ${(medCard || medsHtml) ? `<div class="fam-card"><div class="fz-h">${pet ? tk('family.animalHealth') : tk('family.medical')}</div>${medCard}${medsHtml}</div>` : ''}
      ${careCard ? `<div class="fam-card"><div class="fz-h">${pet ? tk('family.vetInsurance') : tk('family.insuranceDoctor')}</div>${careCard}</div>` : ''}
      ${p.notes ? `<div class="fam-card"><div class="fz-h">${tk('family.importantNotes')}</div><div class="text-sm" style="white-space:pre-wrap">${escapeHtml(p.notes)}</div></div>` : ''}
      ${p.updated ? `<p class="text-[11px] text-ink/40 text-center">${tk('family.lastChangedOn', { date: escapeHtml(new Date(p.updated).toLocaleDateString(sysLocale())) })}${by ? ' ' + tk('family.byName', { name: escapeHtml(by) }) : ''}</p>` : ''}
    `}`;
}

/* ---------- Edit emergency pass ---------- */
function famOpenModal(html, onReady) {
  document.getElementById('famModalBody').innerHTML = html;
  document.getElementById('famModal').classList.remove('hidden');
  if (onReady) onReady(document.getElementById('famModalBody'));
  armModalSnapshot('famModal');
}
function famCloseModal() {
  document.getElementById('famModal').classList.add('hidden');
  document.getElementById('famModalBody').innerHTML = '';
  if (famPickMap) { famPickMap.destroy(); famPickMap = null; }
  famModalState = null;
}
function famOpenModal2(html, onReady) {
  document.getElementById('famModal2Body').innerHTML = html;
  document.getElementById('famModal2').classList.remove('hidden');
  if (onReady) onReady(document.getElementById('famModal2Body'));
  armModalSnapshot('famModal2');
}
function famCloseModal2() {
  document.getElementById('famModal2').classList.add('hidden');
  document.getElementById('famModal2Body').innerHTML = '';
}
function famVal(id) { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
function famIn(id, label, value, attrs) {
  return `<div class="fz-field"><label class="fz-lbl" for="${id}">${escapeHtml(label)}</label><input id="${id}" class="fz-in" value="${famAttr(value || '')}" ${attrs || ''} /></div>`;
}
function famTa(id, label, value, ph) {
  return `<div class="fz-field"><label class="fz-lbl" for="${id}">${escapeHtml(label)}</label><textarea id="${id}" class="fz-in" rows="2" placeholder="${famAttr(ph || '')}">${escapeHtml(value || '')}</textarea></div>`;
}
function famListRowsHtml() {
  const st = famModalState;
  const meds = st.meds.map((x, i) => `<div class="fam-list-row">
      <input class="fz-in" data-medname="${i}" value="${famAttr(x.name || '')}" placeholder="${escapeHtml(tk('family.medication'))}" />
      <input class="fz-in" data-meddose="${i}" value="${famAttr(x.dose || '')}" placeholder="${escapeHtml(tk('family.doseEG1'))}" />
      <button type="button" class="fam-x" data-famrm="med" data-i="${i}" aria-label="${escapeHtml(tk('common.remove'))}">×</button>
    </div>`).join('');
  const contacts = st.contacts.map((x, i) => `<div class="fam-contact-row">
      <div class="fam-list-row">
        <input class="fz-in" data-cname="${i}" value="${famAttr(x.name || '')}" placeholder="${escapeHtml(tk('common.name'))}" />
        <input class="fz-in" data-crel="${i}" value="${famAttr(x.relation || '')}" placeholder="${escapeHtml(tk('family.eGGrandmaNeighbour'))}" />
        <button type="button" class="fam-x" data-famrm="contact" data-i="${i}" aria-label="${escapeHtml(tk('common.remove'))}">×</button>
      </div>
      <input class="fz-in mt-1" type="tel" inputmode="tel" data-cphone="${i}" value="${famAttr(x.phone || '')}" placeholder="${escapeHtml(tk('family.phoneNumber'))}" />
    </div>`).join('');
  return { meds, contacts };
}
function famSyncLists() {
  const st = famModalState;
  if (!st) return;
  st.meds = st.meds.map((x, i) => ({
    name: (document.querySelector(`[data-medname="${i}"]`) || {}).value || '',
    dose: (document.querySelector(`[data-meddose="${i}"]`) || {}).value || '',
  }));
  st.contacts = st.contacts.map((x, i) => ({
    name: (document.querySelector(`[data-cname="${i}"]`) || {}).value || '',
    relation: (document.querySelector(`[data-crel="${i}"]`) || {}).value || '',
    phone: (document.querySelector(`[data-cphone="${i}"]`) || {}).value || '',
  }));
}
function famRenderLists() {
  const r = famListRowsHtml();
  const a = document.getElementById('famMedList'), b = document.getElementById('famContactList');
  if (a) a.innerHTML = r.meds || ('<p class="text-xs text-ink/40">' + tk('family.noMedicationEntered') + '</p>');
  if (b) b.innerHTML = r.contacts || ('<p class="text-xs text-ink/40">' + tk('family.noEmergencyContactsYet') + '</p>');
}
function famOpenEdit(memberId) {
  const m = memberById(memberId);
  if (!m || !famCanEdit()) return;
  const p = famPass(memberId) || {};
  const pet = famIsPet(m);
  famModalState = {
    memberId,
    meds: (Array.isArray(p.meds) ? p.meds : []).map(x => ({ ...x })),
    contacts: (Array.isArray(p.contacts) ? p.contacts : []).map(x => ({ ...x })),
  };
  if (!famModalState.contacts.length) famModalState.contacts.push({ name: '', relation: '', phone: '' });
  const r = famListRowsHtml();
  const html = `
    <h3 class="font-serif text-lg mb-1">${tk('family.emergencyCard3', { memberLabel: escapeHtml(memberLabelRaw(m)) })}</h3>
    <p class="text-xs text-ink/50 mb-4">${tk('family.onlyFillWhatCan')}</p>
    <div class="fz-h">${tk('family.emergencyContacts')}</div>
    ${famIn('famF_phone', pet ? tk('family.phoneNumberTrackerSim') : tk('family.ownMobileNumber'), p.phone, ('type="tel" inputmode="tel" autocomplete="off" maxlength="40" placeholder="' + escapeHtml(tk('family.callingFromSosPopup')) + '"'))}
    <div id="famContactList" class="flex flex-col gap-2 mb-2">${r.contacts}</div>
    <button type="button" class="fz-mini-btn mb-4" data-famadd="contact">${tk('family.contact')}</button>
    <div class="fz-h">${pet ? tk('family.animalHealth') : tk('family.medical')}</div>
    ${pet ? `
      <div class="fz-grid2">${famIn('famF_species', tk('family.speciesBreed'), p.species, ('placeholder="' + escapeHtml(tk('family.eGLabrador')) + '"'))}${famIn('famF_birth', tk('family.dateBirth'), p.birth, 'type="date"')}</div>
      <div class="fz-grid2">${famIn('famF_chip', tk('family.chipNumber'), p.chip, 'inputmode="numeric"')}${famIn('famF_weight', tk('family.weight') + ' (' + PINN_REGION.wUnit() + ')', famWeightIn(p.weight), 'inputmode="decimal"')}</div>
    ` : `
      <div class="fz-grid2">${famIn('famF_birth', tk('family.dateBirth'), p.birth, 'type="date"')}
        <div class="fz-field"><label class="fz-lbl" for="famF_blood">${tk('family.bloodType')}</label><select id="famF_blood" class="fz-in">${FAM_BLOOD.map(b => `<option value="${b}"${(p.blood || '') === b ? ' selected' : ''}>${b || tk('family.unknown')}</option>`).join('')}</select></div>
      </div>
      <div class="fz-grid2">${famIn('famF_height', tk('family.heightCm'), p.height, 'inputmode="numeric"')}${famIn('famF_weight', tk('family.weight') + ' (' + PINN_REGION.wUnit() + ')', famWeightIn(p.weight), 'inputmode="decimal"')}</div>
    `}
    ${famTa('famF_allergies', pet ? tk('family.allergiesIntolerances') : tk('family.allergies'), p.allergies, pet ? tk('family.eGChickenFlea') : tk('family.eGPenicillinNuts'))}
    ${famTa('famF_conditions', pet ? tk('family.illnesses') : tk('family.preExistingConditionsDiagnoses'), p.conditions, pet ? tk('family.eGEpilepsy') : tk('family.eGAsthmaType'))}
    <label class="fz-lbl">${tk('lists.t.i.medication')}</label>
    <div id="famMedList" class="flex flex-col gap-2 mb-2">${r.meds || ('<p class="text-xs text-ink/40">' + tk('family.noMedicationEntered') + '</p>')}</div>
    <button type="button" class="fz-mini-btn mb-4" data-famadd="med">${tk('family.medication2')}</button>
    ${famTa('famF_vaccinations', tk('family.vaccinations'), p.vaccinations, pet ? tk('family.eGRabiesUntil') : tk('family.eGTetanusLast'))}
    ${pet ? '' : `
      <div class="fz-grid2">
        <div class="fz-field"><label class="fz-lbl" for="famF_organ">${tk('family.organDonation')}</label><select id="famF_organ" class="fz-in">
          ${[['', tk('family.notSpecified')], ['ja', tk('family.yes')], ['nein', tk('family.no')], ['teilweise', tk('family.partially')]].map(([v, l]) => `<option value="${v}"${(p.organDonor || '') === v ? ' selected' : ''}>${l}</option>`).join('')}
        </select></div>
        ${famIn('famF_will', tk('family.livingWill'), p.livingWill, ('placeholder="' + escapeHtml(tk('family.eGFolderHallway')) + '"'))}
      </div>`}
    <div class="fz-h mt-2">🏥 ${pet ? tk('family.vetInsurance2') : tk('family.insuranceDoctor2')}</div>
    ${pet ? `
      <div class="fz-grid2">${famIn('famF_vet', tk('family.vet'), p.vet)}${famIn('famF_vetPhone', tk('family.vetsPhone'), p.vetPhone, 'type="tel" inputmode="tel"')}</div>
      <div class="fz-grid2">${famIn('famF_insurance', tk('family.insurance'), p.insurance)}${famIn('famF_insuranceNo', tk('family.insuranceNo'), p.insuranceNo)}</div>
    ` : `
      <div class="fz-grid2">${famIn('famF_insurance', tk('family.healthInsurance'), p.insurance)}${famIn('famF_insuranceNo', tk('family.insuranceNo2'), p.insuranceNo)}</div>
      <div class="fz-grid2">${famIn('famF_doctor', tk('family.gp'), p.doctor)}${famIn('famF_doctorPhone', tk('family.gpsPhone'), p.doctorPhone, 'type="tel" inputmode="tel"')}</div>
    `}
    ${famTa('famF_notes', tk('family.importantNotes2'), p.notes, pet ? tk('family.eGAnxiousAround') : tk('family.eGWearsGlasses'))}
    <div class="flex items-center justify-between gap-2 mt-4">
      ${famPass(memberId) ? ('<button type="button" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50" data-famact="clearpass" aria-label="' + escapeHtml(tk('family.deleteEmergencyCard')) + '">' + tk('family.empty') + '</button>') : '<span></span>'}
      <div class="flex gap-2">
        <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-famact="cancel">${tk('common.cancel')}</button>
        <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="savepass">${tk('common.save')}</button>
      </div>
    </div>`;
  famOpenModal(html);
}
function famSavePass() {
  const st = famModalState;
  if (!st) return;
  famSyncLists();
  const m = memberById(st.memberId);
  if (!m) { famCloseModal(); return; }
  const pet = famIsPet(m);
  const p = {
    phone: famVal('famF_phone'),
    birth: famVal('famF_birth'),
    weight: famWeightOut(famVal('famF_weight')),
    allergies: famVal('famF_allergies'),
    conditions: famVal('famF_conditions'),
    vaccinations: famVal('famF_vaccinations'),
    insurance: famVal('famF_insurance'),
    insuranceNo: famVal('famF_insuranceNo'),
    notes: famVal('famF_notes'),
    meds: st.meds.map(x => ({ name: String(x.name || '').trim(), dose: String(x.dose || '').trim() })).filter(x => x.name || x.dose),
    contacts: st.contacts.map(x => ({ name: String(x.name || '').trim(), relation: String(x.relation || '').trim(), phone: String(x.phone || '').trim() })).filter(x => x.name || x.phone),
    updated: new Date().toISOString(),
    updatedBy: (currentUser() && currentUser().id) || '',
  };
  if (pet) Object.assign(p, { species: famVal('famF_species'), chip: famVal('famF_chip'), vet: famVal('famF_vet'), vetPhone: famVal('famF_vetPhone') });
  else Object.assign(p, { blood: famVal('famF_blood'), height: famVal('famF_height'), organDonor: famVal('famF_organ'), livingWill: famVal('famF_will'), doctor: famVal('famF_doctor'), doctorPhone: famVal('famF_doctorPhone') });
  Object.keys(p).forEach(k => { if (p[k] === '' || (Array.isArray(p[k]) && !p[k].length)) delete p[k]; });
  emergencyPasses = { ...famPasses(), [st.memberId]: p };
  persistState();
  famCloseModal();
  renderFamily();
  finShowToast(tk('family.emergencyCardSaved'));
}
function famClearPass() {
  const st = famModalState;
  if (!st || childLockActive()) return;
  if (!confirm(tk('family.reallyClearEmergencyCard'))) return;
  const next = { ...famPasses() };
  delete next[st.memberId];
  emergencyPasses = next;
  persistState();
  famCloseModal();
  renderFamily();
}

/* ---------- Setup: devices (admins) ---------- */
function famOpenSetup() {
  if (!isCurrentUserAdmin()) return;
  const devs = famDevices();
  const trackerWeg = devs.some(g => g.typ === 'tracker') && famStatus && famStatus.traccar && famStatus.traccar !== 'an';
  const ok = famStatus && !famStatusErr && !trackerWeg;
  const rows = devs.map(g => {
    const m = memberById(g.memberId);
    const p = g.position;
    return `<div class="fz-pick-row">
      <span class="fam-ava sm" style="--fam:${famAttr(famColor(m))}">${m ? famAvatarInner(m) : `<span class="fam-ava-in">${escapeHtml(g.emoji || '📍')}</span>`}</span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(famDeviceName(g))} <span class="text-ink/45 font-normal">· ${g.typ === 'tracker' ? tk('loc.gpsTracker') : tk('settings.display.phone')}</span></div>
        <div class="text-[11px] text-ink/50 truncate">ID ${escapeHtml(g.uniqueId || '')} · ${!g.teilen ? tk('loc.sharingOff') : p ? escapeHtml(tk('loc.statusLastSeen')) + ' ' + escapeHtml(famAgo(p.zeit)) : tk('loc.noLocationYet')}</div>
      </div>
      <button type="button" class="fz-mini-btn" data-famact="guide" data-id="${famAttr(g.id)}">${tk('loc.instructions')}</button>
      <button type="button" class="fam-x" data-famact="deldevice" data-id="${famAttr(g.id)}" aria-label="${escapeHtml(tk('loc.deleteDevice'))}">×</button>
    </div>`;
  }).join('');
  famOpenModal(`
    <h3 class="font-serif text-lg mb-1">${tk('loc.setUpLocation')}</h3>
    <p class="text-xs text-ink/50 mb-3">${tk('loc.setupIntro')}</p>
    <div class="fz-note-box ${ok ? 'ok' : 'warn'} mb-4"><span>${ok ? '✅' : '⚠️'}</span><span class="text-xs">${ok ? tk('loc.readyPhonesDirect') : escapeHtml(famStatusErr || (famStatus && famStatus.fehler) || tk('loc.trackersNeedContainer'))}</span></div>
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
    const r = await postJson('/api/pinn/ortung/sos-test', { geraet: sel ? sel.value : '' });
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
    const res = await apiFetch('/api/pinn/ortung/protokoll', { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (res.status === 404) { box.innerHTML = ('<span class="text-red-600">' + tk('loc.serverDoesntHaveFunction') + '</span>'); return; }
    if (!res.ok) throw new Error(body.error || tk('loc.notRetrievable'));
    const list = Array.isArray(body.meldungen) ? body.meldungen : [];
    if (!list.length) { box.innerHTML = '<span class="text-ink/45">' + tk('loc.noReportYet') + '</span>'; return; }
    box.innerHTML = list.map(x => {
      const t = new Date(x.zeit).toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const tag = x.sos ? (x.fehler ? ('<span class="text-red-600 font-semibold">' + tk('loc.detectedError') + '</span>') : '<span class="text-red-600 font-semibold">' + tk('loc.sosDetected') + '</span>') : (x.alarm ? ('<span class="text-mustard font-semibold">' + tk('loc.alarmWithoutSos') + '</span>') : ('<span class="text-ink/45">' + tk('loc.location') + '</span>'));
      return `<div class="fz-note-box ${x.sos ? 'urgent' : ''}" style="padding:6px 9px"><span class="flex-1 min-w-0">
        <span class="font-medium">${escapeHtml(t)}</span> · ${escapeHtml(x.name || x.uid || tk('loc.unknown'))} · ${tag}${x.status ? ' · ' + tk('loc.response', { code: escapeHtml(String(x.status)) }) : ''}
        ${x.alarm ? `<span class="block text-ink/55">${escapeHtml(x.alarm)}</span>` : ''}
        ${x.fehler ? `<span class="block text-red-600">${escapeHtml(x.fehler)}</span>` : ''}
        <span class="block text-ink/40 break-all">${tk('loc.fields', { felder: escapeHtml(x.felder || '–') })}</span>
      </span></div>`;
    }).join('');
  } catch (e) {
    box.innerHTML = `<span class="text-red-600">${escapeHtml(e.message || tk('common.error'))}</span>`;
  }
}
document.addEventListener('toggle', (e) => {
  if (e.target && e.target.id === 'famLogBox' && e.target.open) famLoadOsmandLog();
}, true);
function famOpenDeviceForm(preset) {
  const used = new Set(famDevices().map(g => g.memberId + '|' + g.typ));
  const typ = (preset && preset.typ) || 'handy';
  const free = members.filter(m => !used.has(m.id + '|' + typ));
  const mid = (preset && preset.memberId) || (free[0] && free[0].id) || (members[0] && members[0].id) || '';
  famOpenModal2(`
    <h3 class="font-serif text-lg mb-3">${tk('loc.addDevice2')}</h3>
    <div class="fz-field"><label class="fz-lbl" for="famD_member">${tk('loc.whoBeingLocated')}</label>
      <select id="famD_member" class="fz-in">${members.map(m => `<option value="${famAttr(m.id)}"${m.id === mid ? ' selected' : ''}>${escapeHtml((m.avatar ? m.avatar + ' ' : '') + memberLabel(m))}</option>`).join('')}</select></div>
    <label class="fz-lbl">${tk('devices.device')}</label>
    <div class="fz-grid2 mb-3">
      <button type="button" class="fz-kind-btn py-2 text-sm${typ === 'handy' ? ' active' : ''}" data-famtyp="handy">${tk('settings.display.phone')}<br><span class="text-[11px] text-ink/50">${tk('loc.pinnOrTraccar')}</span></button>
      <button type="button" class="fz-kind-btn py-2 text-sm${typ === 'tracker' ? ' active' : ''}" data-famtyp="tracker">${tk('loc.gpsTracker')}<br><span class="text-[11px] text-ink/50">${tk('loc.simContainer')}</span></button>
    </div>
    <div class="fz-field"><label class="fz-lbl" for="famD_uid">${typ === 'tracker' ? tk('loc.deviceIdImeiTracker') : tk('loc.deviceIdEnteredApp')}</label>
      <div class="flex gap-2"><input id="famD_uid" class="fz-in" value="${famAttr(typ === 'handy' ? famNewUniqueId() : '')}" ${typ === 'tracker' ? 'inputmode="numeric" placeholder="15-stellige IMEI"' : ''} autocapitalize="off" autocorrect="off" spellcheck="false" />
      ${typ === 'handy' ? ('<button type="button" class="fz-mini-btn" data-famact="newuid" aria-label="' + escapeHtml(tk('loc.newId')) + '">↻</button>') : ''}</div>
      <p class="text-[11px] text-ink/45 mt-1">${typ === 'tracker' ? tk('loc.imeiTrackerPackagingComes') : tk('loc.idRandomLinksPhone')}</p></div>
    <p id="famD_err" class="text-xs text-red-600 mb-2 hidden"></p>
    <div class="flex justify-end gap-2 mt-2">
      <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-famact="cancel2">${tk('common.cancel')}</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="savedevice" data-typ="${typ}">${tk('common.add')}</button>
    </div>`);
}
async function famSaveDevice(btn) {
  const memberId = famVal('famD_member');
  const m = memberById(memberId);
  const err = document.getElementById('famD_err');
  const typ = btn.dataset.typ === 'tracker' ? 'tracker' : 'handy';
  btn.disabled = true;
  try {
    const r = await famPost('geraet', { memberId, name: m ? memberLabelRaw(m) : tk('devices.device'), emoji: (m && m.avatar) || '', typ, uniqueId: famVal('famD_uid') });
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
    await famPost('geraet-loeschen', { id });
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
  const last = g.position ? tk('loc.lastLocationReceived', { ago: famAgo(g.position.zeit) }) : tk('loc.noLocationHasCome');
  const body = g.typ === 'tracker' ? `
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
    <div class="fz-note-box urgent mt-3"><span>🆘</span><span class="text-xs"><b>SOS:</b> ${tk('loc.traccarClientChooseSend', { regionNotrufText: escapeHtml(regionNotrufText()) })}</span></div>`;
  famOpenModal2(`
    <h3 class="font-serif text-lg mb-1">${tk('loc.setup', { famDeviceName: escapeHtml(famDeviceName(g)) })}</h3>
    <div class="fz-note-box ${g.position ? 'ok' : ''} mb-3"><span>${g.position ? '✅' : '⏳'}</span><span class="text-xs">${escapeHtml(last)}</span></div>
    ${body}
    <div class="flex justify-end mt-4"><button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="cancel2">${tk('common.done')}</button></div>`);
}

/* ---------- Places ---------- */
function famOpenPlaces() {
  if (!famCanEdit()) return;
  ladenCacheFromStatus(famStatus);
  const shopAll = famPlaces().filter(o => o.laden);
  const shopRows = shopAll.map(o => {
    const list = getShoppingList(o.laden);
    const sib = shopAll.filter(x => x.laden === o.laden);
    const fil = sib.length > 1 ? ` <span class="text-[11px] text-ink/45 font-normal">${tk('loc.branch', { v: sib.indexOf(o) + 1, n: sib.length })}</span>` : '';
    return `<button type="button" class="fz-pick-row" data-famplace="${famAttr(o.id)}">
      ${list ? shoppingListLogoHtml(list, 30) : '<span class="text-2xl leading-none">🛒</span>'}
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(o.name)}${fil}${list ? '' : (' <span class="text-[11px] text-red-600 font-normal">' + tk('loc.listDeleted') + '</span>')}</div>
        <div class="text-[11px] text-ink/50 truncate">${escapeHtml(o.adresse || tk('shop.addr.mapOnly'))}</div>
        <div class="text-[11px] text-ink/50">${o.abhaken === false ? tk('loc.noAutoCheckOff') : tk('loc.checkOffAfterMin', { n: Number(o.verweil) || 10 })}${o.erinnern === false ? '' : (' ' + tk('loc.reminder'))}${o.ankunft ? (' ' + tk('loc.pushArrival')) : ''}</div>
      </div>
      <span class="text-ink/30">›</span>
    </button>`;
  }).join('');
  const rows = famPlaces().filter(o => !o.laden).map(o => `<button type="button" class="fz-pick-row" data-famplace="${famAttr(o.id)}">
      <span class="text-2xl leading-none">${escapeHtml(o.emoji || '📍')}</span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(o.name)}${o.zuhause ? (' <span class="text-[11px] text-ink/45 font-normal">' + tk('loc.home') + '</span>') : ''}</div>
        <div class="text-[11px] text-ink/50">${Math.round(o.radius)} m · ${[o.ankunft ? tk('loc.arrival') : '', o.verlassen ? tk('fund.leave') : ''].filter(Boolean).join(' & ') || tk('loc.noNotification')}</div>
      </div>
      <span class="text-ink/30">›</span>
    </button>`).join('');
  famOpenModal(`
    <h3 class="font-serif text-lg mb-1">${tk('loc.knownPlaces')}</h3>
    <p class="text-xs text-ink/50 mb-3">${tk('loc.ifSomeoneArrivesLeaves')}</p>
    ${famStatus && famStatus.zuhause ? '' : ('<div class="fz-note-box mb-3"><span>🏠</span><span class="text-xs">' + tk('loc.tipSetAddressUnder') + '</span></div>')}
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
  const homeFixed = !!(famStatus && famStatus.zuhause);
  const center = o ? [o.lat, o.lon] : home ? [home.lat, home.lon] : (() => {
    const g = famMyDevice();
    return g && g.position ? [g.position.lat, g.position.lon] : null;
  })();
  const shop = !!(o && o.laden);
  const shopList = shop ? getShoppingList(o.laden) : null;
  famModalState = {
    placeId: o ? o.id : '',
    laden: shop ? o.laden : '',
    adresse: shop ? (o.adresse || '') : '',
    emoji: o ? o.emoji : (home || homeFixed ? '🏫' : '🏠'),
    lat: o ? o.lat : null, lon: o ? o.lon : null,
    geraete: o && Array.isArray(o.geraete) ? o.geraete.slice() : [],
    empfaenger: o && Array.isArray(o.empfaenger) ? o.empfaenger.slice() : [],
  };
  const devs = famDevices();
  const profs = familyProfiles.filter(p => p.rolle !== 'gast');
  const profLabel = (p) => { const m = p.mitglied ? memberById(p.mitglied) : null; return m ? memberLabel(m) : p.username; };
  famOpenModal(`
    <button type="button" class="text-sm text-ink/55 hover:text-pine mb-2" data-famact="places">${tk('loc.places')}</button>
    <h3 class="font-serif text-lg mb-3">${shop ? tk('loc.editShop') : o ? tk('loc.editPlace') : tk('loc.newPlace')}</h3>
    ${shop ? `<div class="flex items-center gap-2.5 mb-3">${shopList ? shoppingListLogoHtml(shopList, 36) : '<span class="text-2xl">🛒</span>'}<div class="min-w-0"><div class="text-sm font-medium truncate">${escapeHtml(o.name)}</div><div class="text-[11px] text-ink/45">${tk('loc.nameFromList')}${o.adresse ? ' · ' + escapeHtml(o.adresse) : ''}</div></div></div>
    <input id="famP_name" type="hidden" value="${famAttr(o.name)}" />` : `${famIn('famP_name', tk('common.name'), o ? o.name : (home || homeFixed ? '' : tk('nav.home')), ('placeholder="' + escapeHtml(tk('loc.eGSchoolGrandma')) + '"'))}
    <div class="fam-emoji-row mb-3">${FAM_PLACE_EMOJIS.map(e => `<button type="button" class="fam-emoji${famModalState.emoji === e ? ' active' : ''}" data-famemoji="${e}">${e}</button>`).join('')}</div>`}
    ${auto ? `<div class="fz-note-box ok mb-2"><span>🏠</span><span class="text-xs">${escapeHtml((famStatus.zuhause && famStatus.zuhause.adresse) || tk('loc.addressFromSettings'))}<br><span class="text-ink/50">${tk('loc.locationComesFromSettings')}</span></span></div>
    <div class="fam-pick-slot mb-3"><div id="famP_map" class="fam-pick-map"></div></div>` : `<label class="fz-lbl" for="famP_search">${tk('loc.searchAddressTapMap')}</label>
    <div class="flex gap-2 mb-2"><input id="famP_search" class="fz-in" type="search" placeholder="${escapeHtml(tk('loc.streetTown'))}" enterkeyhint="search" /><button type="button" class="fz-mini-btn" data-famact="placesearch">${tk('nav.search')}</button></div>
    <div id="famP_results" class="flex flex-col gap-1 mb-2"></div>
    <div class="fam-pick-slot mb-2"><div id="famP_map" class="fam-pick-map"></div></div>
    <div class="flex flex-wrap gap-2 mb-3">
      <button type="button" class="fz-mini-btn" data-famact="placehere">${tk('loc.myPosition')}</button>
      ${devs.filter(g => g.teilen && g.position).map(g => `<button type="button" class="fz-mini-btn" data-famact="placedev" data-id="${famAttr(g.id)}">👤 ${escapeHtml(famDeviceName(g))}</button>`).join('')}
    </div>`}
    <div class="fz-field"><label class="fz-lbl" for="famP_radius">${tk('loc.radius')} <span id="famP_rlabel">${o ? Math.round(o.radius) : 150}</span> m</label>
      <input id="famP_radius" type="range" min="50" max="1000" step="10" value="${o ? Math.round(o.radius) : 150}" class="w-full" style="accent-color: var(--c-pine)" /></div>
    ${shop ? `<label class="fz-lbl" for="famP_stay">${tk('shop.list.checkOffAfter')}</label>
    <select id="famP_stay" class="fz-in mb-3">${[5, 10, 15, 20, 30, 45, 60].map(n => `<option value="${n}"${(Number(o.verweil) || 10) === n ? ' selected' : ''}>${tk('loc.minutesOnSite', { n })}${n === 10 ? (' ' + tk('fund.default')) : ''}</option>`).join('')}</select>
    <label class="fz-check"><input type="checkbox" id="famP_done"${o.abhaken === false ? '' : ' checked'} /><span>${tk('shop.list.autoCheckOff')}</span></label>
    <label class="fz-check"><input type="checkbox" id="famP_donepush"${o.erledigtPush === false ? '' : ' checked'} /><span>${tk('shop.list.pushAmount')}</span></label>
    <label class="fz-check"><input type="checkbox" id="famP_remind"${o.erinnern === false ? '' : ' checked'} /><span>${tk('shop.list.remindArrival')}</span></label>
    ${famPlaces().filter(x => x.laden === o.laden).length > 1 ? ('<p class="text-[11px] text-ink/45 -mt-1 mb-3">' + tk('loc.checkingOffPushReminders') + '</p>') : ''}` : ''}
    ${homeFixed || shop ? '' : `<label class="fz-check"><input type="checkbox" id="famP_home"${o ? (o.zuhause ? ' checked' : '') : (!home ? ' checked' : '')} /><span>${tk('loc.ourHome')}<span class="block text-[11px] text-ink/45">${tk('loc.endsImMyWay')}</span></span></label>`}
    <label class="fz-check"><input type="checkbox" id="famP_in"${!o || o.ankunft ? ' checked' : ''} /><span>${shop ? tk('shop.list.notifyFamily') : tk('loc.pushArrival2')}</span></label>
    <label class="fz-check"><input type="checkbox" id="famP_out"${o && o.verlassen ? ' checked' : ''} /><span>${tk('loc.pushLeaving')}</span></label>
    ${devs.length ? `<label class="fz-lbl mt-2">${tk('lists.item.forWhom')} <span class="normal-case text-ink/40">${tk('loc.nothingSelectedAll')}</span></label>
      <div class="flex flex-wrap gap-1.5 mb-3">${devs.map(g => `<button type="button" class="fz-filter-chip${famModalState.geraete.includes(g.id) ? ' active' : ''}" data-famdev="${famAttr(g.id)}">${escapeHtml(famDeviceName(g))}</button>`).join('')}</div>` : ''}
    ${profs.length ? `<label class="fz-lbl">${tk('loc.whoGetsMessage')} <span class="normal-case text-ink/40">${tk('loc.nothingSelectedAll')}</span></label>
      <div class="flex flex-wrap gap-1.5 mb-3">${profs.map(p => `<button type="button" class="fz-filter-chip${famModalState.empfaenger.includes(p.id) ? ' active' : ''}" data-famrcpt="${famAttr(p.id)}">${escapeHtml(profLabel(p))}</button>`).join('')}</div>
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
    famPickMap = famCreateMap(host, { onTap: (lat, lon) => { if (!auto) { famSetPick(lat, lon, false); if (famModalState && famModalState.laden) famModalState.adresse = ''; } } });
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
    const res = await apiFetch('/api/pinn/ortung/suche?q=' + encodeURIComponent(q));
    const body = await res.json().catch(() => ({}));
    const list = Array.isArray(body.treffer) ? body.treffer : [];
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
    const ort = {
      id: st.placeId, name: famVal('famP_name'), emoji: st.emoji, lat: st.lat, lon: st.lon,
      radius: Number(famVal('famP_radius')) || 150,
      zuhause: !!(document.getElementById('famP_home') || {}).checked,
      ankunft: !!(document.getElementById('famP_in') || {}).checked,
      verlassen: !!(document.getElementById('famP_out') || {}).checked,
      geraete: st.geraete, empfaenger: st.empfaenger,
    };
    if (st.laden) {
      Object.assign(ort, {
        laden: st.laden, adresse: st.adresse || '', zuhause: false,
        verweil: Number(famVal('famP_stay')) || 10,
        abhaken: !!(document.getElementById('famP_done') || {}).checked,
        erledigtPush: !!(document.getElementById('famP_donepush') || {}).checked,
        erinnern: !!(document.getElementById('famP_remind') || {}).checked,
      });
    }
    await famPost('ort', { ort });
    await famLoadStatus();
    ladenCacheFromStatus(famStatus);
    famOpenPlaces();
    finShowToast(st.laden ? tk('loc.shopSaved') : tk('loc.placeSaved'));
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
  if (!confirm(o && o.laden && o.adresse ? `${tk('loc.deleteBranch', { name: o.name, adresse: o.adresse })}` : `${tk('loc.deletePlace2', { v: o ? o.name : '' })}`)) return;
  try {
    await famPost('ort-loeschen', { id: st.placeId });
    await famLoadStatus();
    ladenCacheFromStatus(famStatus);
    famOpenPlaces();
  } catch (e) { finShowToast(e.message, true); }
}

/* ---------- Actions ---------- */
async function famSetSharing(id, on, input) {
  try {
    if (input) input.disabled = true;
    await famPost('teilen', { id, an: !!on });
    await famLoadStatus();
    finShowToast(on ? tk('loc.locationBeingShared') : tk('loc.locationNoLongerShared'));
  } catch (e) {
    if (input) input.checked = !on;
    finShowToast(e.message, true);
  } finally {
    if (input) input.disabled = false;
  }
}
/* ---------- Share location (directly from pinn., no other app) ----------
   - Once: on tap pinn. asks for the location once and sends it to the server.
   - Selectable duration (30 min. … 24 h, until I am home, until I stop it); the server ends
     the share by itself. Push to the family is optional – for SOS it is always sent.
   - Live: as long as pinn. is open and the share is running, pinn. sends new locations along
     (only on movement of 50 m or more, at most about once a minute – nothing while standing still). It never
     asks for the location on its own: only if it is already allowed or was shared by the user in this session.
   - If the location currently comes from "Traccar Client", pinn. sends nothing extra (saves battery). */
var famShareMin = 0;    // chosen duration in minutes, -1 = until I am home, 0 = until I stop it
function famSharePushPref() { try { return localStorage.getItem('pinn.teilenPush') !== '0'; } catch (e) { return true; } }
function famPosPayload(p) {
  const c = p.coords;
  const out = { lat: c.latitude, lon: c.longitude, genau: Math.round(c.accuracy || 0) || null };
  if (c.speed != null && isFinite(c.speed) && c.speed >= 0) out.tempo = Math.round(c.speed * 3.6);
  if (c.heading != null && isFinite(c.heading) && c.heading >= 0) out.kurs = Math.round(c.heading);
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
  if (g && g.teilen) famShareMin = g.endeZuhause ? -1 : (g.bis ? famShareMin : 0);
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
  try { localStorage.setItem('pinn.teilenPush', push ? '1' : '0'); } catch (e) { /* ignore */ }
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = tk('loc.gettingLocation');
  try {
    const pos = await famGetPosition();
    const r = await famPost('standort-teilen', Object.assign({ an: true, minuten: famShareMin > 0 ? famShareMin : 0, zuhause: famShareMin === -1, push }, pos || {}));
    pinnTeilenMerken({ an: true, bis: r.bis || 0, seit: Date.now() });
    famCloseModal();
    await famLoadStatus();
    finShowToast(pos ? tk('loc.nowSendingPermanently') : tk('loc.runningNoLocation'), !pos);
    pinnTeilenLiveCheck(true);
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
    await famPost('standort-teilen', { an: false });
    pinnTeilenMerken(null);
    pinnTeilenStop();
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
    const r = await famPost('standort', pos);
    if (r && r.teilen === false) { pinnTeilenMerken(null); throw new Error(tk('loc.shareAlreadyEnded')); }
    pinnTeilenLast = { t: Date.now(), lat: pos.lat, lon: pos.lon };
    await famLoadStatus();
    finShowToast(tk('loc.locationSent'));
    pinnTeilenLiveCheck(true);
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
    const r = await famPost('standort-einmal', Object.assign({ push }, pos));
    pinnTeilenLast = { t: Date.now(), lat: pos.lat, lon: pos.lon };
    await famLoadStatus();
    finShowToast(r && r.dauerhaft ? tk('loc.locationSent') : tk('loc.sentOnceOneHour'));
  } catch (e) {
    finShowToast(e.message || tk('loc.sendingNotPossible'), true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}
// Switch "Send continuously": on -> choose duration, off -> stop right away
function famToggleDauerhaft(input) {
  const on = !!input.checked;
  input.checked = !on; // display only follows the server
  if (on) famOpenShare(); else famShareEnd(input);
}
// SOS button below "My location": 3 second countdown (tap again to cancel), then the same
// alarm as from the way-home popup or "Traccar Client" – push to the whole family, always
var FAM_SOS_SEC = 3;
var famSosUntil = 0, famSosTimer = null, famSosSending = false;
function famSosLabel() {
  if (famSosSending) return tk('sos.sendingAlarm');
  if (famSosUntil) return tk('sos.countdown', { n: Math.max(1, Math.ceil((famSosUntil - Date.now()) / 1000)) });
  return tk('sos.alertFamilyNow');
}
function famSosPaint() {
  const b = document.getElementById('famSosBtn');
  if (!b) return;
  b.textContent = famSosLabel();
  b.classList.toggle('counting', !!famSosUntil);
  b.disabled = famSosSending;
}
function famSosPress() {
  if (famSosSending) return;
  if (famSosUntil) {
    famSosUntil = 0; clearInterval(famSosTimer); famSosTimer = null;
    hwSosVibrate(60); famSosPaint(); finShowToast(tk('sos.cancelled'));
    return;
  }
  famSosUntil = Date.now() + FAM_SOS_SEC * 1000;
  hwSosVibrate(200);
  famSosPaint();
  clearInterval(famSosTimer);
  famSosTimer = setInterval(() => {
    if (!famSosUntil) return;
    if (Date.now() >= famSosUntil) {
      clearInterval(famSosTimer); famSosTimer = null; famSosUntil = 0;
      famSosSend();
      return;
    }
    famSosPaint();
  }, 200);
}
async function famSosSend() {
  famSosSending = true;
  famSosPaint();
  let failed = '', id = '';
  if (navigator.onLine === false) failed = tk('loc.noConnectionPinnAlarm');
  else {
    const pos = await hwSosBrowserPos();
    try { const r = await famPost('sos-ausloesen', pos || {}); id = (r && r.id) || ''; }
    catch (e) { failed = e.message || tk('loc.alarmCouldNotSent'); }
  }
  famSosSending = false;
  famSosPaint();
  if (failed) {
    hwSosVibrate([400, 120, 400]);
    const pol = regionNotruf().polizei;
    if (confirm(failed + '\n\n' + tk('sos.callPoliceNow', { number: pol }))) location.href = 'tel:' + pol;
    return;
  }
  hwSosVibrate([300, 100, 300]);
  finShowToast(tk('loc.alarmSentFamilyHas'));
  sosStarted = true;
  if (id) sosForceId = id;
  await sosCheck();
}

/* Live location while pinn. is open (on every page, not only under Family) */
var LS_TEILEN = 'pinn.meinTeilen';
var pinnTeilenWatch = null;
var pinnTeilenLast = null;     // { t, lat, lon } last sent
var pinnTeilenGeste = false;   // shared by the user in this session -> location may be read without asking
var pinnTeilenSendet = false;
function pinnTeilenStand() { try { return JSON.parse(localStorage.getItem(LS_TEILEN) || 'null'); } catch (e) { return null; } }
function pinnTeilenMerken(s) {
  try {
    if (s && s.an) localStorage.setItem(LS_TEILEN, JSON.stringify(Object.assign({}, s, { user: (currentUser() && currentUser().id) || '' })));
    else localStorage.removeItem(LS_TEILEN);
  } catch (e) { /* ignore */ }
}
function pinnTeilenAktiv() {
  const s = pinnTeilenStand();
  if (!s || !s.an || s.app) return false;
  const u = currentUser();
  if (!u || (s.user && s.user !== u.id)) return false;
  if (s.bis && Date.now() > s.bis) { pinnTeilenMerken(null); return false; }
  return true;
}
// After every load of the locations: remember own state (share started from pinn., "Traccar Client" active?)
function pinnTeilenAusStatus() {
  const g = famMyPhone();
  if (!g || !g.teilen || !g.seit) { pinnTeilenMerken(null); pinnTeilenStop(); return; }
  const app = !!(g.position && g.position.quelle === 'app' && famNow() - g.position.zeit < 10 * 60 * 1000);
  pinnTeilenMerken({ an: true, bis: g.bis || 0, seit: g.seit, app: app });
  pinnTeilenLiveCheck(false);
}
async function pinnTeilenErlaubt() {
  if (!navigator.geolocation) return false;
  if (pinnTeilenGeste) return true;
  try {
    if (navigator.permissions && navigator.permissions.query) {
      const st = await navigator.permissions.query({ name: 'geolocation' });
      return !!st && st.state === 'granted';
    }
  } catch (e) { /* cannot be queried */ }
  return false;
}
function pinnTeilenStop() {
  if (pinnTeilenWatch === null) return;
  try { navigator.geolocation.clearWatch(pinnTeilenWatch); } catch (e) { /* ignore */ }
  pinnTeilenWatch = null;
}
async function pinnTeilenLiveCheck(geste) {
  if (geste) pinnTeilenGeste = true;
  const ok = document.visibilityState === 'visible' && navigator.onLine !== false && pinnTeilenAktiv() &&
    !(typeof isCurrentUserGuest === 'function' && isCurrentUserGuest());
  if (!ok) { pinnTeilenStop(); return; }
  if (pinnTeilenWatch !== null) return;
  if (!(await pinnTeilenErlaubt()) || pinnTeilenWatch !== null) return;
  try {
    pinnTeilenWatch = navigator.geolocation.watchPosition(pinnTeilenNeu, (err) => { if (err && err.code === 1) pinnTeilenStop(); },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 120000 });
  } catch (e) { pinnTeilenWatch = null; }
}
async function pinnTeilenNeu(p) {
  if (!pinnTeilenAktiv()) { pinnTeilenStop(); return; }
  const c = p.coords;
  const now = Date.now();
  const last = pinnTeilenLast;
  if (last) {
    const dt = now - last.t;
    const d = famDistM(last.lat, last.lon, c.latitude, c.longitude);
    // only on movement (like "Traccar Client": 50 m), at most about once a minute – nothing while standing still
    if (!(dt >= 50 * 1000 && d >= Math.max(50, (c.accuracy || 0) / 2))) return;
  }
  if (pinnTeilenSendet) return;
  pinnTeilenSendet = true;
  try {
    const r = await postJson('/api/pinn/ortung/standort', famPosPayload(p));
    pinnTeilenLast = { t: now, lat: c.latitude, lon: c.longitude };
    if (r && r.teilen === false) { pinnTeilenMerken(null); pinnTeilenStop(); }
  } catch (e) {
    /* next attempt with the next location */
  } finally {
    pinnTeilenSendet = false;
  }
}
document.addEventListener('visibilitychange', () => pinnTeilenLiveCheck(false));
window.addEventListener('online', () => pinnTeilenLiveCheck(false));
setInterval(() => { if (document.visibilityState === 'visible') pinnTeilenLiveCheck(false); }, 60 * 1000);
setTimeout(() => pinnTeilenLiveCheck(false), 3000);

async function famSetUnterwegs(on, btn) {
  if (on && !confirm(tk('loc.familyGetsMessageSees'))) return;
  if (btn) btn.disabled = true;
  try {
    await famPost('unterwegs', { an: !!on });
    if (on) {
      // send a current location right away – on the way the open pinn. app then sends along when moving
      const pos = await famGetPosition();
      if (pos) { try { await famPost('standort', pos); pinnTeilenLast = { t: Date.now(), lat: pos.lat, lon: pos.lon }; } catch (e) { /* ignore */ } }
      pinnTeilenGeste = true;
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
    const res = await apiFetch(`/api/pinn/ortung/suche?lat=${g.position.lat}&lon=${g.position.lon}`);
    const body = await res.json().catch(() => ({}));
    const t = Array.isArray(body.treffer) && body.treffer[0];
    famAddress[id] = { lat: g.position.lat, lon: g.position.lon, name: t ? t.name : (body.error || tk('loc.noAddressFound')) };
  } catch (e) {
    famAddress[id] = { lat: g.position.lat, lon: g.position.lon, name: tk('loc.noConnection') };
  }
  famRenderInfo();
}
function famOpenMember(memberId) {
  famDetailId = memberById(memberId) ? memberId : null;
  famDetailMode = 'profil';
  famPassFrom = '';
  if (currentView !== 'familie') setView('familie'); else renderFamily();
  const sc = document.getElementById('famScroll');
  if (sc) sc.scrollTop = 0;
}
function famShowOnMap(deviceId) {
  famDetailId = null;
  famTab = 'ortung';
  famHidden.delete(deviceId);
  famFollow = deviceId;
  famFollowFree = false;
  famSelected = deviceId;
  if (currentView !== 'familie') setView('familie'); else renderFamily();
  requestAnimationFrame(() => {
    const slot = document.getElementById('famMapSlot');
    if (slot) slot.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}
// Push message tapped: /?familie=<member ID>
function famOpenFromUrl() {
  let id = '';
  try { id = new URLSearchParams(location.search).get('familie') || ''; } catch (e) { id = ''; }
  if (!id) return;
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* ignore */ }
  if (!isViewAllowed('familie')) return;
  const g = famOrtungAllowed() ? famDevices().find(x => x.memberId === id) : null;
  famDetailId = null;
  if (g) famShowOnMap(g.id);
  else setView('familie');
  if (!g && famOrtungAllowed()) {
    // Locations only arrive after loading - then show the person on the map
    const wait = setInterval(() => {
      if (!famStatus) return;
      clearInterval(wait);
      const d = famDevices().find(x => x.memberId === id);
      if (d && currentView === 'familie' && !famDetailId) { famFollow = d.id; famFollowFree = false; famSelected = d.id; famRefreshLive(); }
    }, 400);
    setTimeout(() => clearInterval(wait), 15000);
  }
}

/* ==========================================================
   SOS – call for help from "Traccar Client" (or the SOS button on the GPS tracker)
   ----------------------------------------------------------
   - The server (pinn-ortung.js) detects the call for help and sends a push message to all profiles
     of the family (tag "sos-<ID>", link /?sos=<ID>).
   - The app queries /api/pinn/ortung/sos: on start, when returning to the app, on an
     SOS push message (the service worker reports it) and otherwise every 30 seconds; with the popup open
     every 5 seconds (current location).
   - Popup: map with a circle for the accuracy, address, time (accuracy in brackets), call
     the person (mobile number from the emergency pass), 110, 112, navigation, copy address,
     all-clear for everyone. "Close" is remembered by the device – if pressed again, it comes back.
   - While an SOS is running, a red notice at the top shows who needs help.
   ========================================================== */
var SOS_POLL_OPEN_MS = 5000;
var SOS_POLL_ACTIVE_MS = 15000;
var SOS_POLL_IDLE_MS = 30000;
var LS_SOS_SEEN = 'pinn.sosGesehen';
var sosAlarms = [];
var sosOpenId = '';
var sosForceId = '';
var sosRendered = '';       // "<ID>|<active>" of the built popup
var sosMap = null;
var sosMapFree = false;     // map was moved by hand -> stop following
var sosTimer = null;
var sosLoading = false;
var sosStarted = false;
var sosBusy = false;

function sosEnabled() {
  const u = currentUser();
  return !!(u && u.familie) && !isCurrentUserGuest();
}
function sosActiveFor(memberId) {
  return sosAlarms.find(a => a.aktiv && a.memberId === memberId) || null;
}
function sosSeenMap() {
  try { const o = JSON.parse(localStorage.getItem(LS_SOS_SEEN) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
}
function sosIsSeen(a) { const v = sosSeenMap()[a.id]; return !!v && Number(v) >= Number(a.anzahl || 1); }
function sosMarkSeen(a) {
  if (!a) return;
  const m = sosSeenMap();
  m[a.id] = Number(a.anzahl || 1);
  // only keep entries the server still knows
  const keep = {};
  Object.keys(m).forEach(k => { if (k === a.id || sosAlarms.some(x => x.id === k)) keep[k] = m[k]; });
  try { localStorage.setItem(LS_SOS_SEEN, JSON.stringify(keep)); } catch (e) { /* ignore */ }
}
function sosName(a) { const m = memberById(a.memberId); return m ? memberLabelRaw(m) : (a.name || tk('lists.someone')); }
function sosIsMine(a) { const me = famMyMemberId(); return !!me && a.memberId === me; }
function sosClock(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const t = tk('cal.timeAt', { time: d.toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' }) });
  return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString(sysLocale(), { day: '2-digit', month: '2-digit' }) + ', ' + t;
}
function sosCurrent(a) { return a.aktuell || a.pos || null; }
function sosAddress(a) {
  const c = sosCurrent(a);
  if (!c) return '';
  const adr = a.aktuell ? (a.aktuell.adresse || '') : (a.adresse || '');
  return adr || (Number(c.lat).toFixed(5) + ', ' + Number(c.lon).toFixed(5));
}

/* ---------- Server ---------- */
async function sosCheck() {
  if (!sosEnabled() || sosLoading) return;
  sosLoading = true;
  let ok = false;
  try {
    const res = await apiFetch('/api/pinn/ortung/sos', { cache: 'no-store' });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      if (body && Array.isArray(body.sos)) {
        if (body.jetzt) famSkew = Number(body.jetzt) - Date.now();
        sosAlarms = body.sos;
        hwTake(body); // Ways home come with the same query
        try { lpTake(body); } catch (e) { /* ignore */ } // as do the shops nearby
        ok = true;
      }
    }
  } catch (e) { /* offline: next attempt */ }
  sosLoading = false;
  if (ok) {
    sosApply(); hwApply();
    try { lpRenderBanner(); } catch (e) { /* ignore */ }
    try { if (currentView === 'uebersicht') renderFamilyTile(); ofsRefreshSheet(); } catch (e) { /* ignore */ }
    try { hwSoonCheck(); } catch (e) { /* ignore */ }
  }
  sosSchedule();
}
function sosSchedule() {
  clearTimeout(sosTimer);
  if (!sosEnabled()) return;
  let ms = (sosOpenId || hwOpenFlag) ? SOS_POLL_OPEN_MS : ((sosAlarms.some(a => a.aktiv) || hwList.some(h => h.aktiv)) ? SOS_POLL_ACTIVE_MS : SOS_POLL_IDLE_MS);
  // Saving energy: without an open/active alarm only every 2 minutes in sleep mode - a new call for help arrives by push anyway
  if (ms === SOS_POLL_IDLE_MS && window.pinnRuhe && window.pinnRuhe()) ms = 2 * 60 * 1000;
  sosTimer = setTimeout(() => {
    if (document.visibilityState === 'visible') sosCheck();
    else sosSchedule();
  }, ms);
}
function sosApply() {
  sosRenderBanner();
  if (currentView === 'familie') famRefreshLive();
  if (sosOpenId) {
    const a = sosAlarms.find(x => x.id === sosOpenId);
    if (a) sosRender(a); else sosClose(false);
    return;
  }
  let a = sosForceId ? sosAlarms.find(x => x.id === sosForceId) : null;
  sosForceId = '';
  if (!a) a = sosAlarms.filter(x => x.aktiv && !sosIsSeen(x)).sort((x, y) => Number(y.letzte || y.zeit) - Number(x.letzte || x.zeit))[0] || null;
  if (a) sosOpen(a.id);
}

/* ---------- Popup ---------- */
function sosOpen(id) {
  const a = sosAlarms.find(x => x.id === id);
  if (!a) { sosForceId = id; sosCheck(); return; }
  sosOpenId = id;
  sosRendered = '';
  sosMapFree = false;
  document.getElementById('sosOverlay').classList.remove('hidden');
  sosRender(a);
  sosRenderBanner();
  if (a.aktiv && !sosIsMine(a)) { try { if (navigator.vibrate) navigator.vibrate([500, 150, 500, 150, 900]); } catch (e) { /* ignore */ } }
  sosSchedule();
}
function sosClose(markSeen) {
  const a = sosAlarms.find(x => x.id === sosOpenId);
  if (markSeen !== false && a) sosMarkSeen(a);
  sosOpenId = '';
  sosRendered = '';
  if (sosMap) { sosMap.destroy(); sosMap = null; }
  document.getElementById('sosOverlay').classList.add('hidden');
  document.getElementById('sosCard').innerHTML = '';
  sosRenderBanner();
  sosSchedule();
}
function sosRender(a) {
  const card = document.getElementById('sosCard');
  const key = a.id + '|' + (a.aktiv ? '1' : '0');
  if (sosRendered !== key) {
    if (sosMap) { sosMap.destroy(); sosMap = null; }
    card.innerHTML = sosSkeleton(a);
    card.classList.toggle('ok', !a.aktiv);
    sosRendered = key;
    requestAnimationFrame(() => sosAttachMap(a));
  }
  sosUpdate(a);
}
function sosSkeleton(a) {
  const m = memberById(a.memberId);
  const name = sosName(a);
  const mine = sosIsMine(a);
  const pass = famPass(a.memberId) || {};
  const phone = String(pass.phone || '').trim();
  let kicker, title;
  if (!a.aktiv) { kicker = tk('sos.allClear'); title = mine ? tk('sos.callHelpHasEnded') : name + (' ' + tk('sos.safe')); }
  else if (mine) { kicker = tk('sos.sent'); title = tk('sos.callHelpActive'); }
  else { kicker = tk('sos.sosCallHelp'); title = name + (' ' + tk('sos.needsHelp')); }
  const ava = m ? `<span class="fam-ava" style="--fam:#fff">${famAvatarInner(m)}</span>` : `<span class="fam-ava" style="--fam:#fff"><span class="fam-ava-in">🆘</span></span>`;
  const emCalls = sosEmergencyCalls(tk('emergency.police'));
  const nCalls = emCalls.length + (!mine && phone ? 1 : 0);
  const calls = !a.aktiv ? '' : `<div class="sos-calls${({ 1: ' one', 2: ' two', 4: ' four' })[nCalls] || ''}">
      ${!mine && phone ? `<a class="sos-call person" href="${famAttr(famTel(phone))}"><span class="ic">📞</span><b>${escapeHtml(name)}</b><span>${escapeHtml(phone)}</span></a>` : ''}
      ${emCalls.join('')}
    </div>
    ${!mine && !phone ? `<p class="text-[11px] text-ink/50 -mt-1">${tk('sos.noPhoneFor', { name: escapeHtml(name) })}${famCanEdit() ? (' ' + tk('sos.enterUnderFamilyEdit')) : ''}.</p>` : ''}`;
  const canPass = !!m && isViewAllowed('familie');
  return `
    <div class="sos-head">
      ${ava}
      <div class="min-w-0">
        <div class="sos-kicker">${kicker}</div>
        <div class="sos-title">${escapeHtml(title)}</div>
        <div class="sos-sub" id="sosSub"></div>
      </div>
    </div>
    <div class="sos-body">
      <div class="sos-loc" id="sosLoc"></div>
      <div class="sos-map-slot"><div id="sosMapHost" class="fam-map-host"></div><div class="sos-map-cap" id="sosMapCap"></div></div>
      ${calls}
      <div class="flex flex-wrap gap-2">
        <a id="sosNav" class="fz-mini-btn" href="#" target="_blank" rel="noopener">${tk('family.navigation')}</a>
        <button type="button" class="fz-mini-btn" data-sosact="copy">${tk('sos.copyAddress')}</button>
        ${canPass ? `<button type="button" class="fz-mini-btn" data-sosact="pass">${tk('family.emergencyCard')}</button>` : ''}
      </div>
    </div>
    <div class="sos-foot">
      ${a.aktiv && !isCurrentUserGuest() ? `<button type="button" class="sos-btn-ok" data-sosact="ende">${mine ? tk('sos.imFine') : tk('sos.giveAllClear')}</button>` : ''}
      <button type="button" class="sos-btn-close" data-sosact="close">${tk('common.close')}</button>
    </div>`;
}
// Refresh text, map and navigation with the newest location (without rebuilding the map)
function sosUpdate(a) {
  const c = sosCurrent(a);
  const sub = document.getElementById('sosSub');
  if (sub) {
    const parts = [];
    if (!a.aktiv && a.ende) parts.push(a.ende.wer ? tk('sos.allClearByAt', { name: a.ende.wer, time: sosClock(a.ende.zeit) }) : tk('sos.allClearAt', { time: sosClock(a.ende.zeit) }));
    else parts.push((tk('sos.triggered') + ' ') + sosClock(a.zeit) + ' · ' + famAgo(a.zeit));
    if (Number(a.anzahl) > 1 && a.aktiv) parts.push(tk('sos.pressedN', { n: a.anzahl }));
    if (sosIsMine(a) && a.aktiv) parts.push(tk('sos.familySeesLocation'));
    sub.textContent = parts.join(' · ');
  }
  const loc = document.getElementById('sosLoc');
  if (loc) {
    if (!c) {
      loc.innerHTML = `<div class="sos-addr">${tk('sos.locationStillUnknown')}</div><div class="sos-when">${tk('sos.noPositionHasArrived')}</div>`;
    } else {
      const live = a.aktiv && famNow() - Number(c.zeit || 0) < 2 * 60 * 1000;
      const acc = c.genau ? `(± ${escapeHtml(String(c.genau))} m)` : tk('sos.accuracyUnknown');
      const extra = [live ? ('<span class="sos-live">' + tk('family.live') + '</span>') : (a.aktiv ? escapeHtml(famAgo(c.zeit)) : ''), c.akku != null ? '🔋 ' + escapeHtml(String(c.akku)) + ' %' : '', c.tempo ? '🏃 ' + escapeHtml(PINN_REGION.fmtSpeed(c.tempo)) : ''].filter(Boolean).join(' · ');
      loc.innerHTML = `<div class="sos-addr">📍 ${escapeHtml(sosAddress(a))}</div>
        <div class="sos-when">🕒 ${escapeHtml(sosClock(c.zeit))} <span class="acc">${acc}</span>${extra ? ' · ' + extra : ''}</div>
        ${a.aktuell && a.pos && a.adresse && a.adresse !== a.aktuell.adresse ? `<div class="sos-when">${tk('sos.trigger', { adresse: escapeHtml(a.adresse) })}</div>` : ''}`;
    }
  }
  const cap = document.getElementById('sosMapCap');
  if (cap) cap.textContent = c ? (c.genau ? tk('sos.radiusAccuracy', { m: c.genau }) : tk('sos.accuracyUnknown2')) : '';
  const nav = document.getElementById('sosNav');
  if (nav) {
    if (c) {
      const q = encodeURIComponent(sosName(a));
      nav.href = isAppleMobile() ? `https://maps.apple.com/?ll=${c.lat},${c.lon}&q=${q}` : `geo:${c.lat},${c.lon}?q=${c.lat},${c.lon}(${q})`;
      nav.classList.remove('hidden');
    } else nav.classList.add('hidden');
  }
  sosDrawMap(a);
}
function sosAttachMap(a) {
  const host = document.getElementById('sosMapHost');
  if (!host || sosMap) return;
  sosMap = famCreateMap(host, { onUserMove: () => { sosMapFree = true; } });
  sosMapFree = false;
  const c = sosCurrent(a);
  if (c) sosMap.setView(Number(c.lat), Number(c.lon), sosZoomFor(c.genau));
  else { const h = famHomePoint(); if (h) sosMap.setView(Number(h.lat), Number(h.lon), 13); else sosMap.setView(51.1657, 10.4515, 6); }
  sosDrawMap(a);
}
function sosZoomFor(genau) {
  const g = Number(genau) || 0;
  return g > 1500 ? 13 : g > 600 ? 14 : g > 200 ? 15 : g > 60 ? 16 : 17;
}
function sosDrawMap(a) {
  if (!sosMap) return;
  const c = sosCurrent(a);
  if (!c) { sosMap.setMarkers([]); sosMap.setCircles([]); sosMap.setLine([]); return; }
  const m = memberById(a.memberId);
  const color = a.aktiv ? '#D63B32' : '#2F7D4F';
  const marks = [];
  const moved = a.aktuell && a.pos && famDistM(a.pos.lat, a.pos.lon, a.aktuell.lat, a.aktuell.lon) > 25;
  if (moved) marks.push({ lat: Number(a.pos.lat), lon: Number(a.pos.lon), html: '<div class="fm-place">🆘</div>', cls: 'is-place' });
  marks.push({
    id: 'sos', lat: Number(c.lat), lon: Number(c.lon),
    html: `<div class="fm-mk${a.aktiv ? ' live sos' : ''}" style="--fam:${famAttr(famColor(m))}">
        <div class="fm-mk-ava">${m ? famAvatarInner(m) : '<span class="fam-ava-in">🆘</span>'}</div>
        <div class="fm-mk-lbl">${a.aktiv ? '🆘 ' : ''}${escapeHtml(sosName(a))}</div>
      </div>`,
  });
  sosMap.setMarkers(marks);
  sosMap.setCircles(c.genau ? [{ lat: Number(c.lat), lon: Number(c.lon), r: Math.max(5, Number(c.genau)), color: color }] : []);
  sosMap.setLine(moved ? [[Number(a.pos.lat), Number(a.pos.lon)], [Number(c.lat), Number(c.lon)]] : []);
  if (!sosMapFree) sosMap.setView(Number(c.lat), Number(c.lon), Math.max(sosMap.zoom(), Math.min(sosZoomFor(c.genau), 16)));
}
function famDistM(lat1, lon1, lat2, lon2) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/* ---------- Notice at the top while an SOS is running ---------- */
function sosRenderBanner() {
  const b = document.getElementById('sosBanner');
  if (!b) return;
  const active = sosEnabled() ? sosAlarms.filter(a => a.aktiv) : [];
  if (!active.length || sosOpenId) { b.classList.add('hidden'); return; }
  const names = active.map(a => sosIsMine(a) ? tk('sos.callHelp') : sosName(a));
  b.textContent = tk('sos.activeBanner', { names: names.join(', ') });
  b.dataset.id = active.sort((x, y) => Number(y.letzte || y.zeit) - Number(x.letzte || x.zeit))[0].id;
  b.classList.remove('hidden');
}

/* ---------- All-clear ---------- */
async function sosEnd(btn) {
  const a = sosAlarms.find(x => x.id === sosOpenId);
  if (!a || sosBusy) return;
  const mine = sosIsMine(a);
  if (!confirm(mine ? tk('sos.giveAllClearFamily') : `${tk('sos.giveAllClearEveryone', { sosName: sosName(a) })}`)) return;
  sosBusy = true;
  if (btn) btn.disabled = true;
  try {
    await postJson('/api/pinn/ortung/sos-ende', { id: a.id });
    finShowToast(tk('sos.allClearSent'));
    a.aktiv = false;
    a.ende = { zeit: famNow(), wer: (currentMember() && memberLabelRaw(currentMember())) || '' };
    sosMarkSeen(a);
    sosRender(a);
    sosRenderBanner();
    sosCheck();
  } catch (e) {
    finShowToast(e.message || tk('sos.allClearNotPossible'), true);
    if (btn) btn.disabled = false;
  } finally {
    sosBusy = false;
  }
}

/* ---------- Start & wiring ---------- */
function sosStart() {
  hwReadUrl(); // ?heimweg=<ID> from the push message "… is on the way home"
  let id = '';
  try { id = new URLSearchParams(location.search).get('sos') || ''; } catch (e) { id = ''; }
  if (id) {
    sosForceId = id;
    try {
      const q = new URLSearchParams(location.search);
      q.delete('sos');
      const rest = q.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    } catch (e) { /* ignore */ }
  }
  if (!sosEnabled()) return;
  sosStarted = true;
  sosCheck();
}
(function wireSos() {
  const overlay = document.getElementById('sosOverlay');
  const card = document.getElementById('sosCard');
  if (!overlay || !card) return;
  card.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sosact]');
    if (!b) return;
    const a = sosAlarms.find(x => x.id === sosOpenId);
    switch (b.dataset.sosact) {
      case 'close': sosClose(true); break;
      case 'ende': sosEnd(b); break;
      case 'copy': {
        if (!a) break;
        const c = sosCurrent(a);
        if (!c) break;
        famCopy(sosAddress(a) + ' (' + Number(c.lat).toFixed(5) + ', ' + Number(c.lon).toFixed(5) + (c.genau ? ', ± ' + PINN_REGION.fmtSmall(c.genau) : '') + ')');
        break;
      }
      case 'pass': {
        if (!a) break;
        const mid = a.memberId;
        sosClose(true);
        famOpenPass(mid);
        break;
      }
    }
  });
  document.getElementById('sosBanner').addEventListener('click', (e) => {
    const id = e.currentTarget.dataset.id;
    if (id) sosOpen(id);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sosOpenId) sosClose(true); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && sosStarted) sosCheck();
  });
  window.addEventListener('online', () => { if (sosStarted) sosCheck(); });
  // Service worker: SOS push arrived or notification tapped (app was already open)
  try {
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (ev) => {
      const d = ev.data || {};
      if (d.type !== 'pinn-sos' && d.type !== 'pinn-open') return;
      let id = '';
      try { id = new URL(d.url || '/', location.origin).searchParams.get('sos') || ''; } catch (e) { id = ''; }
      if (d.type === 'pinn-open' && !id) return;
      if (!sosEnabled()) return;
      sosStarted = true;
      if (id && d.type === 'pinn-open') sosForceId = id;
      sosCheck();
    });
  } catch (e) { /* ignore */ }
})();

/* ==========================================================
   Family: tabs (Overview · School & daycare · Location · Emergency) and profile per person
   ----------------------------------------------------------
   - Tapping a person opens their profile (location, school & daycare, emergency pass as a tile).
     The emergency pass itself opens directly from the SOS popup, the "Emergency" tab and the map.
   - Locations are only polled continuously on "Overview", "Location" and in the profile.
   ========================================================== */
var famPin = null;          // { lat, lon, label } a location sent in the chat (1.127.4), shown on the map until it is removed
var famPinFocus = false;
// Shows a location from the chat on the location map (opens Family -> Location and centres the map there)
function famShowPoint(lat, lon, label) {
  famPin = { lat: Number(lat), lon: Number(lon), label: String(label || '').slice(0, 80) };
  famPinFocus = true; famFollow = ''; famFollowFree = true; famSelected = ''; famDetailId = null; famTab = 'ortung';
  setView('familie');
  setTimeout(() => { try { famDrawMap(); famRenderInfo(); } catch (e) { /* map not ready: the next redraw shows it */ } }, 250);
}
var famTab = 'uebersicht';      // 'uebersicht' | 'schule' | 'tiere' | 'ortung' | 'gesundheit' (until 1.148: 'notfall')
var famDetailMode = 'profil';   // 'profil' | 'pass'
var famPassFrom = '';           // 'profil' = back to the profile, otherwise to the list
function famPollWanted() { return !!famDetailId || famTab === 'uebersicht' || famTab === 'ortung' || (famTab === 'tiere' && paCall('pets.wantsPolling') === true); }
// Tab of an add-on (since 1.173.0): 'schule' and 'tiere' only while their add-on is switched on
function famAddonTab(tab) { return (tab === 'schule' || tab === 'tiere') && paHas('family.pane.' + tab); }
function famSetTab(tab) {
  if (tab === 'notfall') tab = 'gesundheit'; // old name of the tab (links, notes)
  famTab = ['uebersicht', 'ortung', 'gesundheit'].includes(tab) || famAddonTab(tab) ? tab : 'uebersicht';
  famDetailId = null;
  ghPersonId = null;
  paCall('pets.reset');
  if (famTab === 'ortung') famFitted = false;
  renderFamily();
  if (famPollWanted()) famStartPolling(); else famStopPolling();
  const sc = document.getElementById('famScroll');
  if (sc) sc.scrollTop = 0;
}
function famOpenPass(memberId) {
  famDetailId = memberById(memberId) ? memberId : null;
  famDetailMode = 'pass';
  famPassFrom = '';
  if (currentView !== 'familie') setView('familie'); else renderFamily();
  const sc = document.getElementById('famScroll');
  if (sc) sc.scrollTop = 0;
}
function famPassFilled(p) {
  return !!p && Object.keys(p).some(k => !['updated', 'updatedBy'].includes(k) && (Array.isArray(p[k]) ? p[k].some(x => x && Object.values(x).some(Boolean)) : String(p[k] || '').trim()));
}

function famHomeHtml() {
  const grid = members.length
    ? `<div id="famGrid" class="fam-grid"></div>`
    : `<div class="fam-card text-center py-6"><div class="text-4xl mb-2">${PINN_I18N.famIcon()}</div><div class="font-serif text-lg mb-1">${tk('family.noFamilyMembersYet')}</div><p class="text-sm text-ink/50">${tk('family.adminCreatesMembersUnder')}</p></div>`;
  return `${grid}
    ${(typeof mlsSubLocked === 'function' && mlsSubLocked('familie', 'schule', true)) || !paHas('school.todayCard') ? '' : (paCall('school.todayCard') || '')}
    ${famQuickCardsHtml()}
    ${members.length ? ('<p class="text-[11px] text-ink/40 text-center">' + tk('family.tapPersonOpenTheir') + '</p>') : ''}`;
}
function famQuickCardsHtml() {
  const people = members.filter(m => !famIsPet(m));
  const cards = [];
  cards.push(`<button type="button" class="fam-quick" data-famtabgo="gesundheit">
      <span class="fam-quick-ic">🩺</span>
      <span class="fam-quick-t">${tk('gh.title')}</span>
      <span class="fam-quick-s">${tk('gh.quickSub')}</span>
    </button>`);
  if (famOrtungAllowed()) {
    const sharing = famDevices().filter(g => g.teilen && g.position).length;
    cards.push(`<button type="button" class="fam-quick" data-famtabgo="ortung">
      <span class="fam-quick-ic">📍</span>
      <span class="fam-quick-t">${tk('family.location3')}</span>
      <span class="fam-quick-s">${sharing ? `${tk('family.sharingTheirLocation', { sharing })}` : tk('family.mapPlaces')}</span>
    </button>`);
  }
  if (paHas('school.profiles') && !(paCall('school.profiles') || []).length && people.length) {
    cards.push(`<button type="button" class="fam-quick" data-famtabgo="schule">
      <span class="fam-quick-ic">🎒</span>
      <span class="fam-quick-t">${tk('family.schoolDaycare')}</span>
      <span class="fam-quick-s">${tk('family.timetableParentLettersClosure')}</span>
    </button>`);
  }
  if (paHas('pets.quickCard')) cards.push(paCall('pets.quickCard') || '');
  return `<div class="fam-quick-grid">${cards.join('')}</div>`;
}
function famOrtungHtml() {
  if (!famOrtungAllowed()) return '';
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
function famProfileHtml(m) {
  const p = famPass(m.id) || {};
  const pet = famIsPet(m);
  const age = famAge(p.birth);
  const color = famColor(m);
  const sp = paCall('school.profile', m.id) || null;
  const g = famOrtungAllowed() ? famDeviceForMember(m.id) : null;
  const sub = [m.role && memberLabel(m) !== m.role ? m.role : '', age != null ? tk('family.ageYears', { n: age }) : '', pet && p.species ? p.species : ''].filter(Boolean).join(' · ');
  const btns = [
    p.phone ? `<a class="fz-act-btn" href="${famAttr(famTel(p.phone))}"><span class="fz-ti">📞</span>${tk('family.callBtn')}</a>` : '',
    `<button type="button" class="fz-act-btn" data-famact="pass"><span class="fz-ti">🩺</span>${tk('family.emergencyCard2')}</button>`,
    sp ? `<button type="button" class="fz-act-btn" data-sk="open" data-id="${famAttr(m.id)}"><span class="fz-ti">${paCall('school.icon', sp) || '🎒'}</span>${paCall('school.typeLabel', sp) || ''}</button>` : '',
    g && g.teilen && g.position ? `<button type="button" class="fz-act-btn" data-famact="showmap" data-id="${famAttr(g.id)}"><span class="fz-ti">🗺</span>${tk('family.map')}</button>` : '',
  ].filter(Boolean).join('');
  const school = sp ? (paCall('school.memberCard', m, sp) || '')
    : (!pet && famCanEdit() && paHas('school.profile') ? `<div class="fam-card flex items-center gap-3">
        <span class="text-3xl leading-none">🎒</span>
        <div class="min-w-0 flex-1"><div class="text-sm font-medium">${tk('family.schoolDaycare2')}</div><div class="text-[11px] text-ink/50">${tk('family.timetableHomeworkParentLetters')}</div></div>
        <button type="button" class="fz-mini-btn" data-sk="addkid" data-id="${famAttr(m.id)}">${tk('family.setUp')}</button>
      </div>` : '');
  return `
    <button type="button" class="self-start text-sm text-ink/55 hover:text-pine -mb-1" data-famact="back">${tk('family.family')}</button>
    <div class="fz-hero" style="--fz:${famAttr(color)}">
      ${bwBand(bwKey('person', m.id), '<div class="fam-band"></div>')}
      <div class="fam-hero-ava"><span class="fam-ava big" style="--fam:${famAttr(color)}">${famAvatarInner(m)}<span id="famDetailPing" class="fam-ping${famIsLive(g) ? '' : ' hidden'}"></span></span></div>
      <div class="fam-hero-body">
        <div class="flex items-center gap-2 flex-wrap">
          <div class="font-serif text-xl">${escapeHtml(memberLabel(m))}</div>
          ${!pet && p.blood ? `<span class="fam-blood">🩸 ${escapeHtml(p.blood)}</span>` : ''}
        </div>
        ${sub ? `<div class="text-xs text-ink/50 mt-0.5">${escapeHtml(sub)}</div>` : ''}
        <div class="flex gap-2 mt-3">${btns}</div>
      </div>
    </div>
    <div id="famDetailLoc">${famDetailLocHtml(m)}</div>
    ${typeof mlsSubLocked === 'function' && mlsSubLocked('familie', 'schule', true) ? '' : school}
    ${typeof mlsSubLocked === 'function' && mlsSubLocked('familie', 'gesundheit', true) ? famPassLockedHtml() : famPassSummaryHtml(m)}`;
}
// Health locked (js/menuesperre.js, since 1.168.0): only a row that leads to the lock card of the emergency pass
function famPassLockedHtml() {
  return `<button type="button" class="fz-card w-full text-left flex items-center gap-3" data-famact="pass">
      <span class="text-xl">🔒</span>
      <span class="min-w-0 flex-1"><span class="block text-sm font-medium">${tk('family.emergencyCard')}</span><span class="block text-[11px] text-ink/50">${tk('mlock.subTitle', { area: tk('gh.title') })}</span></span>
    </button>`;
}
function famPassSummaryHtml(m) {
  const p = famPass(m.id) || {};
  const pet = famIsPet(m);
  const head = `<div class="flex items-center justify-between gap-2 mb-1"><div class="fz-h" style="margin-bottom:0">${tk('family.emergencyCard')}</div><button type="button" class="fz-mini-btn" data-famact="pass">${tk('shop.open')}</button></div>`;
  if (!famPassFilled(p)) {
    return `<div class="fam-card">${head}<p class="text-sm text-ink/50">${pet ? tk('family.chipNumberVetMedication') : tk('family.bloodTypeAllergiesMedication')}</p></div>`;
  }
  const contacts = (Array.isArray(p.contacts) ? p.contacts : []).filter(x => x && (x.name || x.phone)).map(x => x.name || x.phone);
  const meds = (Array.isArray(p.meds) ? p.meds : []).filter(x => x && x.name).map(x => x.name);
  return `<div class="fam-card">${head}
    ${famRow(tk('family.bloodType'), pet ? '' : p.blood)}
    ${famRow(pet ? tk('family.allergiesIntolerances') : tk('family.allergies'), p.allergies)}
    ${famRow(tk('lists.t.i.medication'), meds.join(', '))}
    ${famRow(tk('lists.t.i.emergencyContacts'), contacts.join(', '))}
  </div>`;
}

/* ==========================================================
   Weather view (tap on the weather tile) & holiday weather
   ----------------------------------------------------------
   - 14 days for home from the 16-day forecast (pb_hooks/pinn-zuhause.js). From day 8 marked as
     "trend". Tapping a day expands details: feels like, wind & gusts, UV, sunshine hours,
     amount of rain, sunrise/sunset, hourly course (only loaded when expanded) and a tip
     on what to wear.
   - Holiday: packing lists with destination and period (l.trip = { place: { titel, zusatz, lat, lon, land },
     from, to }). Up to 16 days ahead a forecast, after that typical values (average of the same days of the
     last three years). At the sea also the water temperature. Plus packing tips matching the weather.
   - Cached on the device (3 h), so that the tile, packing list and weekly preview do not
     ask again every time.
   ========================================================== */
var WX_DESC = {
  0: tk('wx.clear'), 1: tk('wx.mostlySunny'), 2: tk('wx.partlyCloudy'), 3: tk('wx.overcast'), 45: tk('wx.fog'), 48: tk('wx.freezingFog'),
  51: tk('wx.lightDrizzle'), 53: tk('wx.drizzle'), 55: tk('wx.heavyDrizzle'), 56: tk('wx.freezingDrizzle'), 57: tk('wx.freezingDrizzle'),
  61: tk('wx.lightRain'), 63: tk('wx.rain'), 65: tk('wx.heavyRain'), 66: tk('wx.freezingRain'), 67: tk('wx.freezingRain'),
  71: tk('wx.lightSnow'), 73: tk('wx.snow'), 75: tk('wx.heavySnow'), 77: tk('wx.snowGrains'),
  80: tk('wx.rainShowers'), 81: tk('wx.rainShowers'), 82: tk('wx.violentRainShowers'), 85: tk('wx.snowShowers'), 86: tk('wx.snowShowers'),
  95: tk('wx.thunderstorm'), 96: tk('wx.thunderstormHail'), 99: tk('wx.thunderstormHail'),
};
var LS_TRIP_WX = 'pinn.reisewetter';
var TRIP_WX_TTL = 3 * 60 * 60 * 1000;
var wxState = { place: 'home', sel: '' };
var wxHours = {};          // 'place|date' -> { stunden, ts, err }
var tripWxMem = null;      // { sig: { ts, data } }
var tripWxLoading = {};

function wxDesc(code) { return WX_DESC[code] || ''; }
function wxSky(code) {
  if (code === 0 || code === 1) return 'sun';
  if (code === 2) return 'part';
  if (code === 45 || code === 48) return 'fog';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
  if ([95, 96, 99].includes(code)) return 'storm';
  if (code >= 51) return 'rain';
  return 'cloud';
}
function wxUvLabel(uv) {
  if (uv == null) return '';
  if (uv < 3) return tk('wx.low');
  if (uv < 6) return tk('wx.moderate');
  if (uv < 8) return tk('wx.high');
  if (uv < 11) return tk('wx.veryHigh');
  return tk('wx.extreme');
}
function wxRainy(d) { return !!d && ((d.rain != null && d.rain >= 50) || (d.mm != null && d.mm >= 1)); }
function wxDayName(iso, i) {
  const today = isoDate(new Date());
  if (iso === today) return tk('common.today');
  if (iso === addDaysToDateStr(today, 1)) return tk('school.tomorrow');
  return new Date(iso + 'T12:00:00').toLocaleDateString(sysLocale(), { weekday: 'long' });
}
function wxShortDate(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString(sysLocale(), { day: 'numeric', month: 'numeric' }); }
// What do we wear? Short tips for one day
function wxTips(d) {
  if (!d) return [];
  const t = [];
  const code = d.code;
  if ([95, 96, 99].includes(code)) t.push(['storm', tk('wx.thunderstormsPossibleTakeCare')]);
  if ([71, 73, 75, 77, 85, 86, 56, 57, 66, 67].includes(code) || (d.min != null && d.min <= 0)) t.push(['flake', tk('wx.couldSlipperySturdyShoes')]);
  if ((d.rain != null && d.rain >= 60) || (d.mm != null && d.mm >= 2)) t.push(['umbrella', tk('wx.takeRainJacketUmbrella')]);
  if (d.max != null && d.max <= 5) t.push(['hat', tk('wx.hatScarfGloves')]);
  else if (d.max != null && d.max <= 13) t.push(['jacket', tk('wx.wearWarmJacket')]);
  else if (d.max != null && d.max >= 26) t.push(['shorts', tk('wx.dressLightDrinkPlenty')]);
  if (d.uv != null && d.uv >= 6) t.push(['sunscreen', tk('wx.sunscreenCap')]);
  if ((d.boeen != null && d.boeen >= 60) || (d.wind != null && d.wind >= 40)) t.push(['wind', tk('wx.veryWindyHoodInstead')]);
  if (!t.length && d.max != null && d.max >= 18 && !wxRainy(d)) t.push(['smile', tk('wx.perfectBeingOutdoors')]);
  return t.slice(0, 3);
}

/* ---------- Holidays (packing lists with destination & period) ---------- */
function tripValid(l) {
  const tp = l && l.trip;
  return !!(tp && tp.place && isFinite(Number(tp.place.lat)) && isFinite(Number(tp.place.lon)) && /^\d{4}-\d{2}-\d{2}$/.test(tp.from || ''));
}
function tripTo(l) { return (l.trip.to && l.trip.to >= l.trip.from) ? l.trip.to : l.trip.from; }
function tripList() {
  const today = isoDate(new Date());
  let lists = [];
  try { lists = (familyLists || []).filter(l => l && l.type === 'pack' && lsVisible(l) && tripValid(l) && tripTo(l) >= today); } catch (e) { lists = []; }
  return lists.sort((a, b) => a.trip.from.localeCompare(b.trip.from));
}
function tripById(id) { return tripList().find(l => l.id === id) || null; }
function tripName(l) { return (l.trip.place.titel || l.name || tk('wx.trip')); }
function tripDaysUntil(l) { return daysBetweenDateStrs(isoDate(new Date()), l.trip.from); }
function tripWhenText(l) {
  const n = tripDaysUntil(l);
  if (n > 1) return tk('lists.when.inDays', { n });
  if (n === 1) return tk('contract.tomorrow');
  if (n === 0) return tk('wx.startsToday');
  return tk('wx.underWay');
}
function tripRangeText(l) {
  const a = new Date(l.trip.from + 'T12:00:00'), b = new Date(tripTo(l) + 'T12:00:00');
  const o = { day: 'numeric', month: 'short' };
  return a.getTime() === b.getTime() ? a.toLocaleDateString(sysLocale(), o) : a.toLocaleDateString(sysLocale(), o) + ' – ' + b.toLocaleDateString(sysLocale(), o);
}
function tripSig(place, from, to) { return [Math.round(Number(place.lat) * 100) / 100, Math.round(Number(place.lon) * 100) / 100, from, to || from].join('|'); }
function tripCacheRead() {
  if (tripWxMem) return tripWxMem;
  try { tripWxMem = JSON.parse(localStorage.getItem(LS_TRIP_WX) || '{}') || {}; } catch (e) { tripWxMem = {}; }
  return tripWxMem;
}
function tripCacheWrite() {
  const c = tripCacheRead();
  const now = Date.now();
  Object.keys(c).forEach(k => { if (!c[k] || now - c[k].ts > 3 * 24 * 60 * 60 * 1000) delete c[k]; });
  try { localStorage.setItem(LS_TRIP_WX, JSON.stringify(c)); } catch (e) { /* full */ }
}
function tripCached(place, from, to) {
  const c = tripCacheRead()[tripSig(place, from, to)];
  return c ? c.data : null;
}
async function tripWeatherFetch(place, from, to, force) {
  const sig = tripSig(place, from, to);
  const c = tripCacheRead()[sig];
  if (c && !force && Date.now() - c.ts < TRIP_WX_TTL) return c.data;
  if (tripWxLoading[sig]) return tripWxLoading[sig];
  const job = (async () => {
    try {
      const res = await apiFetch('/api/pinn/zuhause/reisewetter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lat: place.lat, lon: place.lon, von: from, bis: to || from }) });
      if (res.status === 404) throw new Error(tk('wx.serverPartHolidayWeather'));
      const body = await res.json().catch(() => ({}));
      if (body.error && !(Array.isArray(body.tage) && body.tage.length)) throw new Error(body.error);
      tripCacheRead()[sig] = { ts: Date.now(), data: body };
      tripCacheWrite();
      return body;
    } catch (e) {
      if (c) return c.data; // offline: last state
      throw e;
    } finally { delete tripWxLoading[sig]; }
  })();
  tripWxLoading[sig] = job;
  return job;
}
function tripWeather(l, force) { return tripWeatherFetch(l.trip.place, l.trip.from, tripTo(l), force); }
// Summary: average high/low, rainy days, sun, water, most frequent weather
function tripSummary(data, from, to) {
  const days = (data && Array.isArray(data.tage) ? data.tage : []).filter(d => d && (!from || d.date >= from) && (!to || d.date <= to) && d.max != null);
  if (!days.length) return null;
  const avg = k => { const v = days.map(d => d[k]).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const counts = {};
  days.forEach(d => { const s = wxSky(d.code); counts[s] = (counts[s] || 0) + 1; });
  const sky = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const skyCode = { sun: 0, part: 2, cloud: 3, fog: 45, rain: 61, snow: 71, storm: 95 }[sky];
  const water = days.map(d => d.wasser).filter(x => x != null);
  const sonne = days.map(d => d.sonne).filter(x => x != null);
  return {
    n: days.length, max: avg('max'), min: avg('min'),
    hot: Math.max(...days.map(d => d.max)), cold: Math.min(...days.map(d => d.min != null ? d.min : d.max)),
    rainDays: days.filter(wxRainy).length, code: skyCode, sky,
    water: water.length ? Math.max(...water) : null,
    sun: sonne.length ? Math.round(sonne.reduce((a, b) => a + b, 0) / sonne.length * 10) / 10 : null,
    uv: Math.max(0, ...days.map(d => d.uv || 0)),
    climate: days.every(d => d.quelle === 'klima'), someClimate: days.some(d => d.quelle === 'klima'),
  };
}
// Packing tips matching the weather: [text, section]
function tripPackTips(sum) {
  if (!sum) return [];
  const t = [];
  if (sum.rainDays >= 1) t.push(tk('lists.t.i.rainJacket'), tk('lists.t.i.umbrella'));
  if (sum.rainDays >= 3) t.push(tk('wx.waterproofShoes'));
  if (sum.hot >= 25 || sum.uv >= 6) t.push(tk('lists.t.i.sunscreen'), tk('wx.sunglasses'), tk('lists.t.i.sunHatCap'));
  if (sum.uv >= 7) t.push(tk('lists.t.i.afterSun'));
  if (sum.hot >= 22 || (sum.water != null && sum.water >= 19)) t.push(tk('lists.t.i.swimwear'));
  if (sum.cold <= 10) t.push(tk('lists.t.i.warmJumper'), tk('lists.t.i.trousers'));
  if (sum.cold <= 3) t.push(tk('wx.hatGloves'), tk('wx.winterJacket'));
  if (sum.code === 71 || sum.cold <= -2) t.push(tk('lists.t.i.winterBoots'));
  return [...new Set(t)];
}
function tripMissingTips(l, sum) {
  const have = new Set((l.items || []).map(i => normalizeForGrouping(i.text || '')));
  return tripPackTips(sum).filter(x => !have.has(normalizeForGrouping(x)));
}
function tripAddTips(l, tips) {
  if (!tips.length) return 0;
  const now = Date.now();
  const add = tips.map((text, i) => ({ id: lsId('fi'), text, done: false, section: tk('lists.weatherTips'), createdAt: now + i }));
  lsUpdateList(l.id, x => ({ ...x, items: [...x.items, ...add] }));
  lsCommit();
  return add.length;
}

/* ---------- Tile ---------- */
function wxTileTripsHtml() {
  const trips = tripList().filter(l => tripDaysUntil(l) <= 21).slice(0, 2);
  if (!trips.length) return '';
  return `<div class="ov-wx-trips">${trips.map(l => {
    const data = tripCached(l.trip.place, l.trip.from, tripTo(l));
    if (!data && tripDaysUntil(l) <= 60) tripWeather(l).then(() => renderWeatherTile()).catch(() => { /* later */ });
    const sum = tripSummary(data);
    const going = tripDaysUntil(l) <= 0;
    return `<button type="button" class="ov-wx-trip${going ? ' now' : ''}" data-wxtrip="${escapeHtml(l.id)}">
      <span class="ov-wx-trip-ic">${escapeHtml(l.icon || '🧳')}</span>
      <span class="ov-wx-trip-t"><b>${escapeHtml(tripName(l))}</b><small>${escapeHtml(tripWhenText(l))}</small></span>
      ${sum ? `<span class="ov-wx-trip-w">${weatherIconForCode(sum.code)} <b>${tDeg(sum.max)}</b><span class="ov-weather-min">${tDeg(sum.min)}</span></span>` : '<span class="ov-wx-trip-w">…</span>'}
    </button>`;
  }).join('')}</div>`;
}

/* ---------- View ---------- */
function wxOpen(place) {
  const ov = document.getElementById('wxOverlay');
  if (!ov) return;
  wxState.place = place && place !== 'home' && tripById(place) ? place : 'home';
  wxState.sel = '';
  ov.classList.remove('hidden');
  document.documentElement.classList.add('wx-open');
  wxRender();
  const sh = ov.querySelector('.wx-sheet');
  if (sh) sh.scrollTop = 0;
  if (wxState.place === 'home') {
    if (!weatherDaily || Date.now() - (Number(weatherDaily.ts) || 0) > 30 * 60 * 1000 || !(weatherDaily.days || []).some(d => d.wind != null)) {
      Promise.resolve(fetchWeather()).then(() => { if (!ov.classList.contains('hidden') && wxState.place === 'home') wxRender(); });
    }
  } else {
    const l = tripById(wxState.place);
    tripWeather(l).then(() => wxRender()).catch(e => { wxState.err = e.message; wxRender(); });
  }
}
function wxClose() {
  const ov = document.getElementById('wxOverlay');
  if (ov) ov.classList.add('hidden');
  document.documentElement.classList.remove('wx-open');
}
function wxPlaceTabs() {
  const trips = tripList();
  if (!trips.length) return '';
  return `<div class="wx-tabs">${[`<button type="button" class="wx-tab${wxState.place === 'home' ? ' active' : ''}" data-wxplace="home">${wxIcon('home')} <span>${tk('nav.home')}</span></button>`]
    .concat(trips.map(l => `<button type="button" class="wx-tab${wxState.place === l.id ? ' active' : ''}" data-wxplace="${escapeHtml(l.id)}">${escapeHtml(l.icon || '🧳')} ${escapeHtml(tripName(l))}</button>`)).join('')}</div>`;
}
function wxRender() {
  const body = document.getElementById('wxBody');
  if (!body) return;
  if (wxState.place !== 'home') { const l = tripById(wxState.place); if (l) { body.innerHTML = wxTripHtml(l); wxAfterRender(); return; } wxState.place = 'home'; }
  readWeatherDailyCache();
  const today = isoDate(new Date());
  const days = weatherDaily && Array.isArray(weatherDaily.days) ? weatherDaily.days.filter(d => d && d.date >= today).slice(0, 14) : [];
  const t0 = days[0];
  const sky = wxSky(weatherData && weatherData.code != null ? weatherData.code : (t0 ? t0.code : 3));
  const hero = `<div class="wx-hero sky-${sky}">
    <div class="wx-hero-deco" aria-hidden="true">${weatherIconForCode(weatherData && weatherData.code != null ? weatherData.code : (t0 ? t0.code : 3))}</div>
    <div class="wx-kicker">${wxIcon('home')} <span>${tk('nav.home')}</span></div>
    <div class="wx-place">${escapeHtml((weatherDaily && weatherDaily.label) || tk('app.weather'))}</div>
    ${weatherData && weatherData.temp != null ? `<div class="wx-now"><b>${tDeg(weatherData.temp)}</b><span>${escapeHtml(wxDesc(weatherData.code))}</span></div>` : ''}
    <div class="wx-hero-sub">${t0 ? `<span>↑ <b>${tDeg(t0.max)}</b></span><span>↓ <b>${tDeg(t0.min)}</b></span>` : ''}${weatherData && weatherData.gef != null ? `<span><span>${tk('wx.feelsLike')}</span> <b>${tDeg(weatherData.gef)}</b></span>` : ''}${weatherData && weatherData.wind != null ? `<span>${wxIcon('wind')} <b>${PINN_REGION.fmtSpeed(weatherData.wind)}</b></span>` : ''}</div>
  </div>`;
  let list = '';
  if (!days.length) {
    list = `<div class="wx-empty">${weatherNoLocation ? ('<span>' + tk('wx.noHomeSetYet') + '</span>') : ('<span>' + tk('wx.loadingWeather') + '</span>')}</div>`;
  } else {
    list = wxDaysHtml(days, 'home');
  }
  const tips = t0 ? wxTips(t0) : [];
  body.innerHTML = `${hero}${wxPlaceTabs()}<div class="wx-wrap">
    ${tips.length ? `<div class="wx-card wx-tips"><div class="wx-h">${wxIcon('shirt')} <span>${tk('wx.whatWearToday')}</span></div>${tips.map(([i, t]) => `<div class="wx-tip"><span>${wxIcon(i)}</span><span>${escapeHtml(t)}</span></div>`).join('')}</div>` : ''}
    <div class="wx-card"><div class="wx-h">${wxIcon('calendar')} <span>${tk('wx.n14Days')}</span></div>${list}</div>
    ${weatherDaily && weatherDaily.ts ? `<p class="wx-note"><span>${tk('lists.item.status')}</span> ${escapeHtml(new Date(weatherDaily.ts).toLocaleString(sysLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }))} · Open-Meteo</p>` : ''}
  </div>`;
  wxAfterRender();
}
function wxDaysHtml(days, placeKey) {
  const lo = Math.min(...days.map(d => d.min != null ? d.min : d.max));
  const hi = Math.max(...days.map(d => d.max));
  const span = Math.max(1, hi - lo);
  const today = isoDate(new Date());
  let html = '';
  let lastKind = '';
  days.forEach((d, i) => {
    const idx = daysBetweenDateStrs(today, d.date);
    const kind = d.quelle === 'klima' ? 'klima' : (idx >= 7 ? 'tendenz' : 'nah');
    if (kind !== lastKind && (kind !== 'nah' || lastKind)) {
      html += `<div class="wx-sep">${kind === 'klima' ? (wxIcon('chart') + ' <span>' + tk('wx.typicalValuesAverageLast') + '</span>') : kind === 'tendenz' ? (wxIcon('trend') + ' <span>' + tk('wx.trendStillUncertain') + '</span>') : (wxIcon('far') + ' <span>' + tk('wx.forecast') + '</span>')}</div>`;
    }
    lastKind = kind;
    const mn = d.min != null ? d.min : d.max;
    const left = Math.round((mn - lo) / span * 100), right = Math.round((hi - d.max) / span * 100);
    const open = wxState.sel === d.date;
    html += `<button type="button" class="wx-row${open ? ' open' : ''} ${kind}" data-wxday="${d.date}" aria-expanded="${open ? 'true' : 'false'}">
      <span class="wx-d"><b>${escapeHtml(wxDayName(d.date, i))}</b><small>${escapeHtml(wxShortDate(d.date))}</small></span>
      <span class="wx-ic">${weatherIconForCode(d.code)}</span>
      <span class="wx-rain">${d.rain != null && d.rain >= 10 ? `${wxIcon('drop')}<b>${d.rain}</b>%` : ''}</span>
      <span class="wx-mn">${mn != null ? tDeg(mn) : ''}</span>
      <span class="wx-range"><i style="left:${left}%;right:${right}%"></i></span>
      <span class="wx-mx">${tDeg(d.max)}</span>
    </button>
    ${open ? `<div class="wx-detail">${wxDetailHtml(d, placeKey, kind)}</div>` : ''}`;
  });
  return html;
}
function wxTile(ic, label, value, sub) {
  if (value == null || value === '') return '';
  return `<div class="wx-tile"><span class="wx-tile-ic">${ic}</span><span class="wx-tile-l">${escapeHtml(label)}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
}
function wxDetailHtml(d, placeKey, kind) {
  const desc = wxDesc(d.code);
  if (kind === 'klima') {
    return `<p class="wx-dd"><span>${tk('wx.typicalValue')}</span> – <span>${tk('wx.whatDayWasLike')}</span>${d.jahre ? ` (${tk('wx.yearsN', { n: d.jahre })})` : ''}.</p>
      <div class="wx-tiles">${wxTile(wxIcon('thermo'), tk('wx.avgHigh'), tDeg(d.max))}${wxTile(wxIcon('moon'), tk('wx.avgLow'), d.min != null ? tDeg(d.min) : null)}
      ${wxTile(wxIcon('drop'), tk('wx.rain'), d.mm != null ? escapeHtml(PINN_REGION.fmtRain(d.mm)) : null, d.rain != null ? `<b>${d.rain}</b> % <span>${tk('wx.rainyDays')}</span>` : '')}
      ${wxTile(wxIcon('sun'), tk('wx.sun'), d.sonne != null ? escapeHtml(String(d.sonne).replace('.', ',')) + ' h' : null)}</div>`;
  }
  const arrow = d.richtung != null ? `<span class="wx-arrow" style="transform:rotate(${(d.richtung + 180) % 360}deg)">↑</span>` : '';
  const tiles = [
    wxTile(wxIcon('thermo'), tk('wx.feelsLike2'), d.gefMax != null ? (d.gefMin != null ? tDeg(d.gefMin) + ' / ' : '') + tDeg(d.gefMax) : null),
    wxTile(wxIcon('drop'), tk('wx.rain'), d.mm != null ? escapeHtml(PINN_REGION.fmtRain(d.mm)) : null, d.regenStd ? `<b>${d.regenStd}</b> <span>${tk('family.hr')}</span>` : (d.rain != null ? `<b>${d.rain}</b> %` : '')),
    wxTile(wxIcon('wind'), tk('wx.wind'), d.wind != null ? `${arrow}${PINN_REGION.fmtSpeed(d.wind)}` : null, d.boeen != null ? `<span>${tk('wx.gusts')}</span> <b>${PINN_REGION.fmtSpeed(d.boeen)}</b>` : ''),
    wxTile(wxIcon('uv'), tk('wx.uvIndex'), d.uv != null ? String(Math.round(d.uv)) : null, d.uv != null ? escapeHtml(wxUvLabel(d.uv)) : ''),
    wxTile(wxIcon('sun'), tk('wx.sun'), d.sonne != null ? escapeHtml(String(d.sonne).replace('.', ',')) + ' h' : null),
    wxTile(wxIcon('sunrise'), tk('wx.sunriseSunset'), d.auf ? d.auf + ' · ' + (d.unter || '') : null),
    wxTile(wxIcon('water'), tk('wx.water'), d.wasser != null ? tDeg(d.wasser) : null),
  ].join('');
  const tips = wxTips(d);
  const key = (placeKey || 'home') + '|' + d.date;
  const h = wxHours[key];
  let hours = '';
  if (h && Array.isArray(h.stunden) && h.stunden.length) {
    const now = new Date().getHours();
    const rows = h.stunden.filter(x => d.date !== isoDate(new Date()) || Number(x.h) >= now);
    hours = `<div class="wx-hours">${rows.map(x => `<div class="wx-hour${x.tag ? '' : ' night'}"><small>${escapeHtml(x.h)}</small><span>${x.tag ? weatherIconForCode(x.code) : weatherIconForCode(x.code, true)}</span><b>${x.temp != null ? tDeg(x.temp) : ''}</b><i class="wx-hbar"><em style="height:${Math.min(100, x.rain || 0)}%"></em></i><small class="wx-hr">${x.rain ? x.rain + '%' : ''}</small></div>`).join('')}</div>`;
  } else if (h && h.err) {
    hours = '';
  } else if (kind !== 'klima' && daysBetweenDateStrs(isoDate(new Date()), d.date) <= 15) {
    hours = `<div class="wx-hours-load">${wxIcon('hourglass')} <span>${tk('wx.loadingHourlyForecast')}</span></div>`;
  }
  return `${desc ? `<p class="wx-dd"><b>${escapeHtml(desc)}</b>${d.unsicher || kind === 'tendenz' ? (' · <span>' + tk('wx.trend') + '</span>') : ''}</p>` : ''}
    ${hours}
    <div class="wx-tiles">${tiles}</div>
    ${tips.length ? `<div class="wx-tips-in">${tips.map(([i, t]) => `<span class="wx-chip">${wxIcon(i)} <span>${escapeHtml(t)}</span></span>`).join('')}</div>` : ''}`;
}
async function wxLoadHours(placeKey, date) {
  const key = placeKey + '|' + date;
  const c = wxHours[key];
  if (c && (c.loading || (Date.now() - c.ts < 30 * 60 * 1000))) return;
  wxHours[key] = { loading: true, ts: Date.now() };
  const payload = { datum: date };
  if (placeKey !== 'home') { const l = tripById(placeKey); if (!l) return; payload.lat = l.trip.place.lat; payload.lon = l.trip.place.lon; }
  try {
    const res = await apiFetch('/api/pinn/zuhause/wetter-tag', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const body = await res.json().catch(() => ({}));
    wxHours[key] = { stunden: Array.isArray(body.stunden) ? body.stunden : [], ts: Date.now(), err: res.ok && !body.error ? '' : (body.error || tk('common.error')) };
  } catch (e) {
    wxHours[key] = { stunden: [], ts: Date.now() - 25 * 60 * 1000, err: tk('app.offline') };
  }
  if (wxState.sel === date && wxState.place === placeKey) wxRender();
}
function wxAfterRender() {
  if (!wxState.sel) return;
  const today = isoDate(new Date());
  const diff = daysBetweenDateStrs(today, wxState.sel);
  if (diff < 0 || diff > 15) return;
  const key = wxState.place + '|' + wxState.sel;
  if (!wxHours[key]) wxLoadHours(wxState.place, wxState.sel);
}
function wxTripHtml(l) {
  const data = tripCached(l.trip.place, l.trip.from, tripTo(l));
  const sum = tripSummary(data);
  const sky = sum ? sum.sky : 'part';
  const when = tripWhenText(l);
  const hero = `<div class="wx-hero sky-${sky} trip">
    <div class="wx-hero-deco" aria-hidden="true">${escapeHtml(l.icon || '🧳')}</div>
    <div class="wx-kicker">${wxIcon('suitcase')} <span>${tk('wx.holidayWeather')}</span></div>
    <div class="wx-place">${escapeHtml(tripName(l))}</div>
    ${l.trip.place.zusatz ? `<div class="wx-place-sub">${escapeHtml(l.trip.place.zusatz)}</div>` : ''}
    <div class="wx-hero-sub"><span>${wxIcon('calendar')} ${escapeHtml(tripRangeText(l))}</span><span>${escapeHtml(when)}</span></div>
  </div>`;
  let content = '';
  if (!data) {
    content = `<div class="wx-card"><div class="wx-empty">${wxState.err ? escapeHtml(wxState.err) : ('<span>' + tk('wx.loadingHolidayWeather') + '</span>')}</div></div>`;
  } else if (data.vorbei) {
    content = `<div class="wx-card"><div class="wx-empty"><span>${tk('wx.holidayAlreadyOver')}</span></div></div>`;
  } else {
    const days = (data.tage || []).filter(d => d && d.max != null);
    const tips = tripMissingTips(l, sum);
    content = `${sum ? `<div class="wx-card wx-sum">
        <div class="wx-sum-main"><span class="wx-sum-ic">${weatherIconForCode(sum.code)}</span><div><b>${tDeg(sum.max)}</b><span class="wx-sum-min">${tDeg(sum.min)}</span><div class="wx-sum-l"><span>${tk('wx.avgDayNight')}</span></div></div></div>
        <div class="wx-sum-chips">
          <span class="wx-chip">${wxIcon(sum.rainDays ? 'rain' : 'part')} ${sum.rainDays ? `<b>${sum.rainDays}</b> <span>${sum.rainDays === 1 ? tk('wx.rainyDay') : tk('wx.rainyDays')}</span>` : ('<span>' + tk('wx.dry') + '</span>')}</span>
          ${sum.sun != null ? `<span class="wx-chip">${wxIcon('sun')} <b>${String(sum.sun).replace('.', ',')}</b> <span>${tk('wx.hrsSunDay')}</span></span>` : ''}
          ${sum.water != null ? `<span class="wx-chip">${wxIcon('water')} <span>${tk('wx.water')}</span> <b>${tDeg(sum.water)}</b></span>` : ''}
          <span class="wx-chip">${wxIcon('thermo')} <b>${tDeg(sum.cold)}</b> – <b>${tDeg(sum.hot)}</b></span>
        </div>
        ${sum.climate ? ('<p class="wx-note2">' + wxIcon('chart') + ' <span>' + tk('wx.stillTooFarOff') + '</span></p>') : sum.someClimate ? ('<p class="wx-note2">' + wxIcon('chart') + ' <span>' + tk('wx.laterDaysStillShown') + '</span></p>') : ''}
      </div>` : ''}
      ${tips.length ? `<div class="wx-card"><div class="wx-h">${wxIcon('backpack')} <span>${tk('wx.packWeather')}</span></div><div class="wx-pack">${tips.map(t => `<button type="button" class="wx-pack-chip" data-wxtip="${escapeHtml(t)}">＋ <span>${escapeHtml(t)}</span></button>`).join('')}</div>
        <button type="button" class="wx-btn" data-wxtipall="1">✓ <span>${tk('wx.addAllPackingList')}</span></button></div>` : ''}
      <div class="wx-card"><div class="wx-h">${wxIcon('calendar')} <span>${tk('wx.dayDay')}</span></div>${days.length ? wxDaysHtml(days, l.id) : ('<div class="wx-empty"><span>' + tk('wx.noDataYet') + '</span></div>')}</div>
      ${data.fehler ? `<p class="wx-note">${escapeHtml(data.fehler)}</p>` : ''}`;
  }
  return `${hero}${wxPlaceTabs()}<div class="wx-wrap">${content}
    <button type="button" class="wx-btn ghost" data-wxlist="${escapeHtml(l.id)}">${wxIcon('suitcase')} <span>${tk('wx.packingList')}</span> ›</button>
    <p class="wx-note">Open-Meteo</p></div>`;
}
(function wxWire() {
  const ov = document.getElementById('wxOverlay');
  if (!ov) return;
  document.getElementById('wxClose').addEventListener('click', wxClose);
  ov.addEventListener('click', (e) => {
    if (e.target === ov) { wxClose(); return; }
    const pl = e.target.closest('[data-wxplace]');
    if (pl) { wxOpen(pl.dataset.wxplace); return; }
    const day = e.target.closest('[data-wxday]');
    if (day) { wxState.sel = wxState.sel === day.dataset.wxday ? '' : day.dataset.wxday; wxRender(); return; }
    const tip = e.target.closest('[data-wxtip]');
    const all = e.target.closest('[data-wxtipall]');
    if (tip || all) {
      const l = tripById(wxState.place);
      if (!l) return;
      const sum = tripSummary(tripCached(l.trip.place, l.trip.from, tripTo(l)));
      const list = tip ? [tip.dataset.wxtip] : tripMissingTips(l, sum);
      const n = tripAddTips(lsGetList(l.id) || l, list);
      finShowToast(n === 1 ? tk('wx.addedPackingList') : `${tk('wx.thingsAddedPackingList', { n })}`);
      wxRender();
      return;
    }
    const go = e.target.closest('[data-wxlist]');
    if (go) { wxClose(); setView('einkauf'); lsOpenList(go.dataset.wxlist); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ov.classList.contains('hidden')) wxClose(); });
  const tile = document.getElementById('weatherTileSection');
  if (tile) tile.addEventListener('click', (e) => {
    const t = e.target.closest('[data-wxtrip]');
    wxOpen(t ? t.dataset.wxtrip : 'home');
  });
})();

/* ---------- Packing list: destination & period ---------- */
var lsTripSugSeq = 0;
var lsTripSugTimer = null;
var lsTripHits = [];
var lsTripWxSeq = 0;
function lsTripInit(l) {
  const ctx = lsListCtx;
  const wrap = document.getElementById('lsTripWrap');
  if (!wrap || !ctx) return;
  const isPack = ctx.type === 'pack';
  wrap.classList.toggle('hidden', !isPack);
  if (!isPack) return;
  document.getElementById('lsListDateWrap').classList.add('hidden');
  const tp = l && l.trip ? l.trip : null;
  ctx.trip = { place: tp && tp.place ? { ...tp.place } : null, from: tp ? tp.from : (l && l.date) || '', to: tp ? (tp.to || '') : '' };
  document.getElementById('lsTripPlace').value = '';
  document.getElementById('lsTripFrom').value = ctx.trip.from || '';
  document.getElementById('lsTripTo').value = ctx.trip.to || '';
  document.getElementById('lsTripSug').innerHTML = '';
  lsTripHits = [];
  const tips = document.getElementById('lsTripTipsWrap');
  tips.classList.add('hidden'); tips.classList.remove('flex');
  document.getElementById('lsTripTips').checked = true;
  lsTripDrawChosen();
  lsTripDays();
  lsTripPreview();
}
function lsTripDrawChosen() {
  const ctx = lsListCtx;
  const box = document.getElementById('lsTripChosen');
  const input = document.getElementById('lsTripPlace');
  if (!ctx || !box) return;
  const pl = ctx.trip && ctx.trip.place;
  box.classList.toggle('hidden', !pl);
  input.classList.toggle('hidden', !!pl);
  box.innerHTML = pl ? `<span class="ls-trip-pin">${wxIcon('pin')}</span><span class="min-w-0 flex-1"><b>${escapeHtml(pl.titel)}</b>${pl.zusatz ? `<small>${escapeHtml(pl.zusatz)}</small>` : ''}</span><button type="button" class="fam-x" data-tripclear="1" aria-label="${escapeHtml(tk('wx.changeDestination'))}">×</button>` : '';
}
function lsTripDays() {
  const ctx = lsListCtx;
  if (!ctx || !ctx.trip) return;
  const a = ctx.trip.from, b = ctx.trip.to;
  const el = document.getElementById('lsListDays');
  if (a && b && b >= a && el && !document.getElementById('lsListDaysWrap').classList.contains('hidden')) el.value = String(Math.min(99, daysBetweenDateStrs(a, b) + 1));
}
async function lsTripSearch(q) {
  const seq = ++lsTripSugSeq;
  const box = document.getElementById('lsTripSug');
  try {
    const res = await apiFetch('/api/pinn/zuhause/suche?weit=1&q=' + encodeURIComponent(q), { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (seq !== lsTripSugSeq) return;
    lsTripHits = Array.isArray(body.treffer) ? body.treffer : [];
    box.innerHTML = lsTripHits.length ? lsTripHits.map((h, i) => `<button type="button" class="home-sug-row" data-triphit="${i}"><span>${wxIcon('pin')}</span><span class="min-w-0"><b>${escapeHtml(h.titel)}</b><span class="home-sug-z">${escapeHtml(h.zusatz || '')}</span></span></button>`).join('')
      : `<p class="home-sug-msg">${escapeHtml(body.error || tk('wx.noMatchingPlaceFound'))}</p>`;
  } catch (e) {
    if (seq === lsTripSugSeq) box.innerHTML = ('<p class="home-sug-msg">' + tk('wx.placeSearchNotPossible') + '</p>');
  }
}
async function lsTripPreview() {
  const ctx = lsListCtx;
  const box = document.getElementById('lsTripWx');
  if (!ctx || !box || !ctx.trip) return;
  const tp = ctx.trip;
  const tipsWrap = document.getElementById('lsTripTipsWrap');
  if (!tp.place || !tp.from) { box.classList.add('hidden'); box.innerHTML = ''; tipsWrap.classList.add('hidden'); tipsWrap.classList.remove('flex'); return; }
  const to = tp.to && tp.to >= tp.from ? tp.to : tp.from;
  const seq = ++lsTripWxSeq;
  box.classList.remove('hidden');
  const cached = tripCached(tp.place, tp.from, to);
  const draw = (data, err) => {
    if (seq !== lsTripWxSeq) return;
    const sum = tripSummary(data);
    if (!sum) { box.innerHTML = `<span class="text-ink/50">${escapeHtml(err || (data && data.vorbei ? tk('wx.datesPast') : tk('wx.loadingHolidayWeather')))}</span>`; return; }
    box.innerHTML = `<span class="ls-trip-wx-ic">${weatherIconForCode(sum.code)}</span><span class="min-w-0 flex-1"><b>${tDeg(sum.max)}</b> / ${tDeg(sum.min)} · <span>${sum.rainDays ? sum.rainDays + (sum.rainDays === 1 ? (' ' + tk('wx.rainyDay')) : (' ' + tk('wx.rainyDays'))) : tk('wx.dry')}</span>${sum.water != null ? ` · ${wxIcon('water')} ${tDeg(sum.water)}` : ''}<small>${sum.climate ? tk('wx.typicalValuesFromRecent') : tk('wx.forecastTrip')}</small></span>`;
    const tips = tripPackTips(sum);
    const show = ctx.mode === 'new' && tips.length > 0;
    tipsWrap.classList.toggle('hidden', !show);
    tipsWrap.classList.toggle('flex', show);
    ctx.tripTips = tips;
  };
  draw(cached);
  try { draw(await tripWeatherFetch(tp.place, tp.from, to)); }
  catch (e) { draw(cached, e.message); }
}
(function lsTripWire() {
  const input = document.getElementById('lsTripPlace');
  if (!input) return;
  input.addEventListener('input', () => {
    clearTimeout(lsTripSugTimer);
    const q = input.value.trim();
    if (q.length < 3) { document.getElementById('lsTripSug').innerHTML = ''; return; }
    lsTripSugTimer = setTimeout(() => lsTripSearch(q), 320);
  });
  document.getElementById('lsTripSug').addEventListener('click', (e) => {
    const b = e.target.closest('[data-triphit]');
    const ctx = lsListCtx;
    if (!b || !ctx || !ctx.trip) return;
    const h = lsTripHits[Number(b.dataset.triphit)];
    if (!h) return;
    ctx.trip.place = { titel: h.ort && h.titel !== h.ort && !/\d/.test(h.titel) ? h.titel : (h.titel || h.ort), zusatz: h.zusatz || '', lat: h.lat, lon: h.lon, land: h.land || '' };
    document.getElementById('lsTripSug').innerHTML = '';
    input.value = '';
    lsTripDrawChosen();
    const nameEl = document.getElementById('lsListName');
    if (ctx.mode === 'new' && nameEl && (ctx.nameAuto || !nameEl.value.trim())) {
      const y = (ctx.trip.from || isoDate(new Date())).slice(0, 4);
      nameEl.value = ctx.trip.place.titel + ' ' + y;
    }
    lsTripPreview();
  });
  document.getElementById('lsTripChosen').addEventListener('click', (e) => {
    if (!e.target.closest('[data-tripclear]') || !lsListCtx || !lsListCtx.trip) return;
    lsListCtx.trip.place = null;
    lsTripDrawChosen();
    lsTripPreview();
    setTimeout(() => input.focus(), 30);
  });
  ['lsTripFrom', 'lsTripTo'].forEach(id => document.getElementById(id).addEventListener('change', () => {
    const ctx = lsListCtx;
    if (!ctx || !ctx.trip) return;
    ctx.trip.from = document.getElementById('lsTripFrom').value || '';
    ctx.trip.to = document.getElementById('lsTripTo').value || '';
    if (ctx.trip.from && ctx.trip.to && ctx.trip.to < ctx.trip.from) { ctx.trip.to = ctx.trip.from; document.getElementById('lsTripTo').value = ctx.trip.from; }
    if (id === 'lsTripFrom' && ctx.trip.from && !ctx.trip.to) document.getElementById('lsTripTo').min = ctx.trip.from;
    lsTripDays();
    lsTripPreview();
  }));
})();
// When saving a packing list: take over destination & period
function lsTripData() {
  const ctx = lsListCtx;
  if (!ctx || ctx.type !== 'pack' || !ctx.trip) return null;
  const tp = ctx.trip;
  if (!tp.place || !tp.from) return tp.from ? { dateOnly: tp.from } : null;
  return { place: { titel: tp.place.titel, zusatz: tp.place.zusatz || '', lat: Number(tp.place.lat), lon: Number(tp.place.lon), land: tp.place.land || '' }, from: tp.from, to: tp.to && tp.to >= tp.from ? tp.to : tp.from };
}
// Map in the packing list
function lsTripCardHtml(l) {
  if (!tripValid(l)) return '';
  const data = tripCached(l.trip.place, l.trip.from, tripTo(l));
  const sum = tripSummary(data);
  const past = tripTo(l) < isoDate(new Date());
  if (!data && !past) tripWeather(l).then(() => { if (listsDetailId === l.id) { const x = lsGetList(l.id); if (x) lsRenderDetail(x); } }).catch(() => { /* offline */ });
  const tips = sum ? tripMissingTips(l, sum) : [];
  return `<button type="button" class="ls-trip-card sky-${sum ? sum.sky : 'part'}" data-tripwx="${escapeHtml(l.id)}">
    <span class="ls-trip-card-ic">${sum ? weatherIconForCode(sum.code) : wxIcon('suitcase')}</span>
    <span class="min-w-0 flex-1"><b>${wxIcon('pin')} ${escapeHtml(tripName(l))}</b><small>${escapeHtml(tripRangeText(l))} · ${escapeHtml(past ? tk('wx.over') : tripWhenText(l))}</small>
      ${sum ? `<small class="ls-trip-card-w"><b>${tDeg(sum.max)}</b> / ${tDeg(sum.min)} · <span>${sum.rainDays ? sum.rainDays + (sum.rainDays === 1 ? (' ' + tk('wx.rainyDay')) : (' ' + tk('wx.rainyDays'))) : tk('wx.dry')}</span>${sum.water != null ? ' · ' + wxIcon('water') + ' ' + tDeg(sum.water) : ''}${sum.climate ? (' · <span>' + tk('wx.typicalValues') + '</span>') : ''}</small>` : ''}</span>
    <span class="ls-trip-card-go">${tips.length ? `<span class="ls-trip-badge">${wxIcon('backpack')} ${tips.length}</span>` : ''}›</span>
  </button>`;
}
(function lsTripCardWire() {
  const meta = document.getElementById('listsDetailMeta');
  if (!meta) return;
  meta.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tripwx]');
    if (b) wxOpen(b.dataset.tripwx);
  });
})();

/* ---------- Weekly preview: holiday (the pets come from the add-on "Pets" since 1.173.0) ---------- */
async function abTripCardsHtml(mondayIso, endIso) {
  let trips = [];
  try { trips = tripList().filter(l => l.trip.from <= endIso && tripTo(l) >= mondayIso); } catch (e) { trips = []; }
  if (!trips.length) return '';
  const out = [];
  for (const l of trips) {
    let data = tripCached(l.trip.place, l.trip.from, tripTo(l));
    try {
      data = await Promise.race([tripWeather(l), new Promise(res => setTimeout(() => res(data), 6000))]);
    } catch (e) { /* offline: last state */ }
    const sum = tripSummary(data);
    const from = l.trip.from < mondayIso ? mondayIso : l.trip.from;
    const to = tripTo(l) > endIso ? endIso : tripTo(l);
    const days = data && Array.isArray(data.tage) ? data.tage.filter(d => d.date >= from && d.date <= to && d.max != null) : [];
    const range = abFmt(l.trip.from, { day: 'numeric', month: 'short' }) + (tripTo(l) !== l.trip.from ? ' – ' + abFmt(tripTo(l), { day: 'numeric', month: 'short' }) : '');
    let line = '';
    if (sum) {
      const bits = [`Ø ${tDeg(sum.max)} / ${tDeg(sum.min)}`, sum.rainDays ? abT(sum.rainDays === 1 ? 'u_regen1' : 'u_regen', { n: sum.rainDays }) : abT('u_trocken')];
      if (sum.water != null) bits.push(abT('u_wasser', { t: tNum(sum.water) }));
      if (sum.sun != null) bits.push(abT('u_sonne', { h: window.PINN_REGION ? PINN_REGION.dec(String(sum.sun)) : String(sum.sun) }));
      line = bits.join(' · ');
    }
    out.push(`<div class="ab-card ab-trip"><div class="ab-h2">${wxIcon('suitcase')} ${abEsc(abT('s_urlaub'))}<small>${abEsc(range)}</small></div>
      <div class="ab-trip-head"><span class="ab-trip-ic">${sum ? weatherIconForCode(sum.code) : escapeHtml(l.icon || '🧳')}</span><span><b>${abEsc(tripName(l))}</b>${l.trip.place.zusatz ? `<small>${abEsc(l.trip.place.zusatz)}</small>` : ''}</span></div>
      ${line ? `<p class="ab-trip-line">${abEsc(line)}</p>` : `<p class="ab-note">${abEsc(abT('u_keine'))}</p>`}
      ${days.length ? `<div class="ab-wx">${days.map(d => `<div class="ab-wx-d${wxRainy(d) ? ' rain' : ''}"><span>${abEsc(abFmt(d.date, { weekday: 'short' }))}</span><span class="i">${weatherIconForCode(d.code)}</span><b>${tDeg(d.max)}</b> <span>${d.min != null ? tDeg(d.min) : ''}</span></div>`).join('')}</div>` : ''}
      ${sum && sum.someClimate ? `<p class="ab-note">${wxIcon('chart')} ${abEsc(abT('u_klima'))}</p>` : ''}
      <div class="ab-foot" style="padding:6px 0 0"><button type="button" class="ab-btn ghost" data-abtrip="${abEsc(l.id)}">${wxIcon('part')} ${abEsc(abT('u_mehr'))}</button></div>
    </div>`);
  }
  return out.join('');
}
(function abTripWire() {
  const ov = document.getElementById('abOverlay');
  if (!ov) return;
  ov.addEventListener('click', (e) => {
    const b = e.target.closest('[data-abtrip]');
    if (!b) return;
    abClose();
    wxOpen(b.dataset.abtrip);
  });
})();

/* ---------- Wiring ---------- */
(function wireFamily() {
  const pane = document.getElementById('famPane');
  pane.addEventListener('click', (e) => {
    // quick cards ("go to the tab …") and rows that open an emergency pass (also inside the panes of the add-ons)
    const go = e.target.closest('[data-famtabgo]');
    if (go) { famSetTab(go.dataset.famtabgo); return; }
    const passRow = e.target.closest('[data-fampass]');
    if (passRow) { famOpenPass(passRow.dataset.fampass); return; }
    const sosBtn = e.target.closest('[data-sosopen]');
    if (sosBtn) { sosOpen(sosBtn.dataset.sosopen); return; }
    const open = e.target.closest('[data-famopen]');
    if (open) { famOpenMember(open.dataset.famopen); return; }
    const chip = e.target.closest('[data-famchip]');
    if (chip) {
      const id = chip.dataset.famchip;
      if (famHidden.has(id)) famHidden.delete(id); else famHidden.add(id);
      if (famHidden.has(id) && famFollow === id) { famFollow = ''; famTrail = null; famTrailHours = 0; }
      if (famHidden.has(id) && famSelected === id) famSelected = '';
      famRenderChips(); famDrawMap(); famRenderInfo();
      return;
    }
    const act = e.target.closest('[data-famact]');
    if (!act) return;
    const id = act.dataset.id;
    switch (act.dataset.famact) {
      case 'back':
        if (famDetailId && famDetailMode === 'pass' && famPassFrom === 'profil') famDetailMode = 'profil';
        else famDetailId = null;
        renderFamily();
        if (famPollWanted()) famStartPolling();
        { const sc = document.getElementById('famScroll'); if (sc) sc.scrollTop = 0; }
        break;
      case 'pass': famDetailMode = 'pass'; famPassFrom = 'profil'; renderFamily(); { const sc = document.getElementById('famScroll'); if (sc) sc.scrollTop = 0; } break;
      case 'edit': famOpenEdit(famDetailId); break;
      case 'showmap': famShowOnMap(id); break;
      case 'follow':
        famFollow = famFollow === id ? '' : id;
        famFollowFree = false;
        if (!famFollow) { famTrail = null; famTrailHours = 0; }
        famRenderChips(); famDrawMap(); famRenderInfo();
        if (famFollow) famStartPolling();
        break;
      case 'address': famLoadAddress(id); break;
      case 'unterwegs': famSetUnterwegs(act.dataset.an === '1', act); break;
      case 'guide': famOpenGuide(id); break;
      case 'share': famOpenShare(); break;
      case 'shareend': famShareEnd(act); break;
      case 'sharenow': famShareNow(act); break;
      case 'einmal': famSendOnce(act); break;
      case 'dauerhaft': famToggleDauerhaft(act); break;
      case 'sos': famSosPress(); break;
    }
  });
  pane.addEventListener('change', (e) => {
    if (e.target.id === 'famMinePush') { try { localStorage.setItem('pinn.teilenPush', e.target.checked ? '1' : '0'); } catch (err) { /* ignore */ } return; }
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

  const body = document.getElementById('famModalBody');
  const body2 = document.getElementById('famModal2Body');
  const onModalClick = (e) => {
    const cp = e.target.closest('[data-famcopy]');
    if (cp) { famCopy(cp.dataset.famcopy); return; }
    const add = e.target.closest('[data-famadd]');
    if (add && famModalState) {
      famSyncLists();
      if (add.dataset.famadd === 'med') famModalState.meds.push({ name: '', dose: '' });
      else famModalState.contacts.push({ name: '', relation: '', phone: '' });
      famRenderLists();
      return;
    }
    const rm = e.target.closest('[data-famrm]');
    if (rm && famModalState) {
      famSyncLists();
      const i = Number(rm.dataset.i);
      if (rm.dataset.famrm === 'med') famModalState.meds.splice(i, 1);
      else famModalState.contacts.splice(i, 1);
      famRenderLists();
      return;
    }
    const em = e.target.closest('[data-famemoji]');
    if (em && famModalState) {
      famModalState.emoji = em.dataset.famemoji;
      body.querySelectorAll('[data-famemoji]').forEach(b => b.classList.toggle('active', b === em));
      famDrawPick();
      return;
    }
    const hit = e.target.closest('[data-famhit]');
    if (hit) {
      const [la, lo] = hit.dataset.famhit.split(',').map(Number);
      famSetPick(la, lo, true);
      if (famModalState && famModalState.laden) famModalState.adresse = ntShortAddr(hit.dataset.famhitname || '');
      document.getElementById('famP_results').innerHTML = '';
      return;
    }
    const dv = e.target.closest('[data-famdev]');
    if (dv && famModalState) {
      const id = dv.dataset.famdev;
      famModalState.geraete = famModalState.geraete.includes(id) ? famModalState.geraete.filter(x => x !== id) : famModalState.geraete.concat(id);
      dv.classList.toggle('active', famModalState.geraete.includes(id));
      return;
    }
    const rc = e.target.closest('[data-famrcpt]');
    if (rc && famModalState) {
      const id = rc.dataset.famrcpt;
      famModalState.empfaenger = famModalState.empfaenger.includes(id) ? famModalState.empfaenger.filter(x => x !== id) : famModalState.empfaenger.concat(id);
      rc.classList.toggle('active', famModalState.empfaenger.includes(id));
      return;
    }
    const pl = e.target.closest('[data-famplace]');
    if (pl) { if (famPickMap) { famPickMap.destroy(); famPickMap = null; } famOpenPlaceEdit(pl.dataset.famplace); return; }
    const ty = e.target.closest('[data-famtyp]');
    if (ty) { famOpenDeviceForm({ typ: ty.dataset.famtyp, memberId: famVal('famD_member') }); return; }
    const act = e.target.closest('[data-famact]');
    if (!act) return;
    switch (act.dataset.famact) {
      case 'cancel': attemptCloseModal('famModal', famCloseModal); break;
      case 'cancel2': famCloseModal2(); break;
      case 'savepass': famSavePass(); break;
      case 'clearpass': famClearPass(); break;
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
  body.addEventListener('click', onModalClick);
  body2.addEventListener('click', onModalClick);
  document.getElementById('famTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-famtab]');
    if (b) famSetTab(b.dataset.famtab);
  });

  document.getElementById('famPlacesBtn').addEventListener('click', famOpenPlaces);
  document.getElementById('famSetupBtn').addEventListener('click', async () => {
    if (!famStatus) await famLoadStatus();
    famOpenSetup();
  });
  document.getElementById('famModalClose').addEventListener('click', () => attemptCloseModal('famModal', famCloseModal));
  document.getElementById('famModal2Close').addEventListener('click', famCloseModal2);
  wireModalOutsideClick('famModal', famCloseModal);
  wireModalOutsideClick('famModal2', famCloseModal2);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentView === 'familie' && familyRecordId) famLoadStatus();
  });
  window.addEventListener('online', () => { if (currentView === 'familie') famLoadStatus(); });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('familie');
