/* pinn. add-on "homeassistant" – The picture of the house and the energy figures (js/homeassistanthouse.js, since add-on 2.1.0)
   Classic script, loaded before js/homeassistant.js (order in addon.json; that file holds the state and registers the add-on at its end). Globals start with "hassHouse" / "hassEnergy" / "HASS_HOUSE_".

   Contents:
   - hassHouseModel(): what the picture shows, taken from the rooms (hassStates) and from the roles the server found (hassX, hassRoles):
     every room is a window (light, television, shutter, open window, alarm), front door, garage, robots, watering, solar, wind,
     battery, wallbox with car, heat pump, grid. Day / night and weather come from pinn.
   - hassHouseMount(box) draws the picture once, hassHouseUpdate(box) only changes classes and numbers – so animations run on while
     new states arrive every few seconds. The view box follows the width: a phone sees the core, a wide screen more garden and sky.
   - hassEnergy(): figures in watts. grid > 0 = from the grid, battery > 0 = discharging.
   - hassEnergyCardHtml(): the same figures as tiles below the picture (readable on a phone).
   All animations rest while the page is hidden or the device asks for reduced motion. */

const HASS_HOUSE_W = 720;
const HASS_HOUSE_H = 360;
const HASS_HOUSE_SLOTS = {
  u1: [222, 180], u2: [275, 180], u3: [331, 180], u4: [387, 180], u5: [440, 180],
  l1: [222, 234], l2: [275, 234], l3: [387, 234], l4: [440, 234],
};
const HASS_HOUSE_UP = /🛏️|🧸|🛁|🚿|💻|📚/u;
const HASS_HOUSE_OUT = /🌳|🚗/u;
const HASS_HOUSE_FRONT = /front|haus|eingang|entr|voordeur|main|ingress|principal|входн|вхідн|wejśc|vchod|ytterd|ulko|bejárat|玄関|大门|현관/i;
const HASS_HOUSE_WATER = /sprink|regner|sprenger|bew[äa]sser|gie(ß|ss)|irrig|watering|arros|riego|sproei/i;
let hassHouseSeq = 0;

/* ---------- Energy ---------- */
function hassWatts(role) {
  const id = hassRoles[role];
  const st = id ? hassX[id] : null;
  if (!st || hassUnavailable(st) || st.s === '') return null;
  const n = Number(st.s);
  if (!isFinite(n)) return null;
  const u = st.a && st.a.unit_of_measurement;
  return n * (u === 'MW' ? 1e6 : u === 'kW' ? 1e3 : 1);
}
function hassEnergy() {
  const inv = (hassSettings().energy && hassSettings().energy.invert) || {};
  const w = hassWatts;
  const out = { solar: w('solar'), wind: w('wind'), car: w('car'), heatpump: w('heatpump'), grid: w('grid'), battery: w('battery'), load: w('load'), soc: null, any: false };
  ['solar', 'wind', 'car', 'heatpump'].forEach(k => { if (out[k] !== null) out[k] = Math.max(0, out[k]); });
  if (out.grid !== null && inv.grid) out.grid = -out.grid;
  const feed = w('gridOut');
  if (feed !== null) out.grid = (out.grid || 0) - Math.abs(feed);
  if (out.battery !== null && inv.battery) out.battery = -out.battery;
  const charge = w('batteryIn');
  if (charge !== null) out.battery = Math.abs(out.battery || 0) - Math.abs(charge);
  const soc = hassRoles.soc ? hassX[hassRoles.soc] : null;
  if (soc && !hassUnavailable(soc) && isFinite(Number(soc.s))) out.soc = Math.max(0, Math.min(100, Number(soc.s)));
  // the use of the house from the balance, when no sensor tells it
  if (out.load === null && out.grid !== null) out.load = Math.max(0, (out.solar || 0) + (out.wind || 0) + out.grid + (out.battery || 0));
  if (out.load !== null) out.load = Math.abs(out.load);
  out.own = out.load > 0 && out.grid !== null && (out.solar !== null || out.wind !== null || out.battery !== null)
    ? Math.round(Math.max(0, Math.min(1, 1 - Math.max(0, out.grid) / out.load)) * 100) : null;
  out.any = ['solar', 'wind', 'car', 'heatpump', 'grid', 'battery', 'load', 'soc'].some(k => out[k] !== null);
  return out;
}
function hassWattText(v) {
  const a = Math.abs(v);
  return a >= 1000 ? hassNum(a / 1000, a >= 10000 ? 0 : 1) + ' kW' : hassNum(a, 0) + ' W';
}
function hassEnergyCardHtml() {
  if (!hassData || hassData.restricted) return '';
  const E = hassEnergy();
  if (!E.any) return '';
  const tile = (icon, label, value, sub, cls) => `<div class="hass-en${cls ? ' ' + cls : ''}"><span class="hass-en-ico">${icon}</span>
    <span class="hass-en-txt"><span class="hass-en-lbl">${escapeHtml(label)}</span><span class="hass-en-val">${escapeHtml(value)}</span>${sub ? `<span class="hass-en-sub">${escapeHtml(sub)}</span>` : ''}</span></div>`;
  let html = '';
  if (E.solar !== null) html += tile('☀️', tk('homeassistant.part.pv'), hassWattText(E.solar), '', E.solar > 5 ? 'good' : '');
  if (E.wind !== null) html += tile('🌀', tk('homeassistant.part.wind'), hassWattText(E.wind), '', E.wind > 5 ? 'good' : '');
  if (E.load !== null) html += tile('🏠', tk('homeassistant.en.home'), hassWattText(E.load), E.own !== null ? tk('homeassistant.en.own', { n: E.own }) : '', '');
  if (E.battery !== null || E.soc !== null) {
    const run = E.battery !== null && Math.abs(E.battery) > 5 ? (E.battery < 0 ? tk('homeassistant.en.charging') : tk('homeassistant.en.discharging')) + ' · ' + hassWattText(E.battery) : '';
    html += tile('🔋', tk('homeassistant.part.battery'), E.soc !== null ? hassNum(E.soc, 0) + ' %' : hassWattText(E.battery), run, E.battery < -5 ? 'good' : '');
  }
  if (E.grid !== null) html += tile('⚡', tk('homeassistant.part.grid'), hassWattText(E.grid), Math.abs(E.grid) < 5 ? '' : E.grid < 0 ? tk('homeassistant.en.export') : tk('homeassistant.en.import'), E.grid < -5 ? 'good' : '');
  if (E.car !== null) html += tile('🚗', tk('homeassistant.part.wallbox'), hassWattText(E.car), E.car > 50 ? tk('homeassistant.en.charging') : '', E.car > 50 ? 'on' : '');
  if (E.heatpump !== null) html += tile('♨️', tk('homeassistant.part.heatpump'), hassWattText(E.heatpump), '', E.heatpump > 50 ? 'on' : '');
  return `<div class="hass-energy">${html}</div>`;
}

/* ---------- What the picture shows ---------- */
// Window of every room: chosen by hand or by its symbol (bedrooms, bath, office upstairs), as long as there is a free one
function hassHousePlaces() {
  const S = hassSettings();
  const own = (S.house && S.house.rooms) || {};
  const used = {}, out = {};
  S.rooms.forEach(r => { const s = own[r.id]; if (s && s !== 'off' && HASS_HOUSE_SLOTS[s] && !used[s]) { used[s] = true; out[r.id] = s; } });
  S.rooms.forEach(r => {
    if (own[r.id] || out[r.id] || HASS_HOUSE_OUT.test(r.icon || '')) return;
    const up = ['u2', 'u4', 'u1', 'u5', 'u3'], low = ['l3', 'l2', 'l4', 'l1'];
    const free = (HASS_HOUSE_UP.test(r.icon || '') ? up.concat(low) : low.concat(up)).find(s => !used[s]);
    if (free) { used[free] = true; out[r.id] = free; }
  });
  return out;
}
function hassHouseHas(part) { const h = hassSettings().house; return !(h && h.hide && h.hide.indexOf(part) >= 0); }
function hassHouseModel() {
  const S = hassSettings();
  const M = { night: false, weather: '', rooms: {}, door: null, garage: null, mower: null, vacuum: null, sprinkler: null, alarm: false, energy: hassEnergy(), ring: false, heating: false };
  try { M.night = fzSceneIsNight(); } catch (e) { const h = new Date().getHours(); M.night = h >= 20 || h < 6; }
  let code = null;
  try { code = weatherData ? Number(weatherData.code) : null; } catch (e) { code = null; }
  if (code !== null) M.weather = (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : code >= 51 ? 'rain' : code === 3 || code === 45 || code === 48 ? 'grey' : code === 2 ? 'cloud' : '';
  const places = hassHousePlaces();
  const locks = [], doors = [];
  S.rooms.forEach(r => {
    const w = { light: false, tv: false, open: false, shut: 0, alarm: false };
    const covers = [];
    r.groups.forEach(g => g.devices.forEach(id => {
      const st = hassSt(id);
      if (hassUnavailable(st)) return;
      if (g.kind === 'light') w.light = w.light || hassOn(st);
      else if (g.kind === 'media') w.tv = w.tv || st.s === 'playing' || st.s === 'on';
      else if (g.kind === 'opening') { if (st.c === 'door' || st.c === 'garage_door') { if (st.c === 'door') doors.push({ id, room: r.id, st }); } else w.open = w.open || hassOpen(st); }
      else if (g.kind === 'shutter') covers.push(st.a && st.a.current_position !== undefined ? 1 - Number(st.a.current_position) / 100 : st.s === 'closed' ? 1 : 0);
      else if (g.kind === 'detector') { if (st.s === 'on') { w.alarm = true; M.alarm = true; } }
      else if (g.kind === 'climate') { if ((st.a && st.a.hvac_action) ? st.a.hvac_action === 'heating' : st.s === 'heat') M.heating = true; }
      else if (g.kind === 'lock') locks.push({ id, room: r.id, st });
      else if (g.kind === 'garage') { if (!M.garage) M.garage = { id, room: r.id, open: false }; M.garage.open = M.garage.open || hassOpen(st); }
      else if (g.kind === 'mower') { if (!M.mower || st.s === 'mowing') M.mower = { id, room: r.id, on: /^(mowing|returning)$/.test(st.s) }; }
      else if (g.kind === 'vacuum') { if (!M.vacuum || st.s === 'cleaning') M.vacuum = { id, room: r.id, on: /^(cleaning|returning)$/.test(st.s) }; }
      if (/^(valve|switch|input_boolean)$/.test(st.d) && HASS_HOUSE_WATER.test(id + ' ' + st.n)) {
        const on = st.d === 'valve' ? hassOpen(st) : hassOn(st);
        if (!M.sprinkler || on) M.sprinkler = { id, room: r.id, on };
      }
    }));
    if (covers.length) w.shut = covers.reduce((a, b) => a + b, 0) / covers.length;
    if (places[r.id]) M.rooms[places[r.id]] = Object.assign(w, { id: r.id, name: hassRoomName(r) });
  });
  const front = (list) => list.find(x => HASS_HOUSE_FRONT.test(x.id + ' ' + x.st.n)) || null;
  const lock = front(locks) || locks[0] || null;
  const door = front(doors);
  if (lock || door) M.door = { id: (lock || door).id, room: (lock || door).room, open: door ? hassOpen(door.st) : hassOpen(lock.st), unlocked: !!lock && hassOpen(lock.st) };
  M.ring = !!hassBell && Date.now() - hassBell < 120000;
  return M;
}

/* ---------- Drawing (once) ---------- */
function hassHouseSvg(u) {
  const win = (slot) => {
    const [x, y] = HASS_HOUSE_SLOTS[slot];
    return `<g class="hw hw-empty" data-slot="${slot}">
      <rect class="hw-glow" x="${x - 12}" y="${y - 12}" width="62" height="58" rx="20" fill="url(#${u}glow)"/>
      <rect x="${x - 2}" y="${y - 2}" width="42" height="38" rx="3" class="h-frame"/>
      <rect class="hw-glass" x="${x}" y="${y}" width="38" height="34" rx="1.500"/>
      <rect class="hw-tv" x="${x}" y="${y}" width="38" height="34" rx="1.500"/>
      <path class="hw-shine" d="M${x + 4} ${y + 26}L${x + 22} ${y + 4}M${x + 11} ${y + 28}L${x + 27} ${y + 8}"/>
      <path class="hw-bars h-line" d="M${x + 19} ${y}V${y + 34}M${x} ${y + 12}H${x + 38}"/>
      <path class="hw-sash" d="M${x + 38} ${y}L${x + 52} ${y - 5}V${y + 39}L${x + 38} ${y + 34}Z"/>
      <g clip-path="url(#${u}c${slot})"><g class="hw-shut">${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${x}" y="${y + i * 5.7}" width="38" height="5.200" rx=".8"/>`).join('')}</g></g>
      <rect x="${x - 4}" y="${y + 36}" width="46" height="3.500" rx="1" class="h-sill"/>
      <rect class="hw-hit" x="${x - 6}" y="${y - 6}" width="52" height="50"/></g>`;
  };
  // solar panels on the slanted roof
  let panels = '';
  [[104, 126], [130, 152]].forEach(([t, b]) => {
    const l = (y) => 228 - (y - 92) * 0.5 + 16, r = (y) => 472 + (y - 92) * 0.5 - 16;
    for (let i = 0; i < 7; i++) {
      const f = (y, k) => l(y) + (r(y) - l(y)) * k;
      panels += `<path class="h-panel" d="M${f(t, i / 7 + 0.006).toFixed(1)} ${t}L${f(t, (i + 1) / 7 - 0.006).toFixed(1)} ${t}L${f(b, (i + 1) / 7 - 0.006).toFixed(1)} ${b}L${f(b, i / 7 + 0.006).toFixed(1)} ${b}Z"/>`;
    }
  });
  const tree = (x, s, c) => `<g transform="translate(${x} 282) scale(${s})"><rect x="-4" y="-34" width="8" height="36" rx="3" fill="#7A5B43"/><g class="h-sway"><circle cx="0" cy="-58" r="27" fill="${c}"/><circle cx="-17" cy="-42" r="18" fill="${c}"/><circle cx="18" cy="-44" r="19" fill="${c}"/><circle cx="-6" cy="-66" r="13" fill="#fff" opacity=".08"/></g></g>`;
  const cloud = (x, y, s, cls) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="h-cloud ${cls || ''}"><ellipse cx="0" cy="0" rx="34" ry="13"/><circle cx="-12" cy="-9" r="14"/><circle cx="9" cy="-13" r="18"/></g></g>`;
  let drops = '', flakes = '', stars = '';
  for (let i = 0; i < 46; i++) {
    const x = -560 + i * 40, d = (i * 37) % 100 / 100;
    drops += `<path d="M${x + (i % 3) * 9} -20l-5 16" style="animation-delay:-${(d * 0.9).toFixed(2)}s"/>`;
    flakes += `<circle cx="${x}" cy="-10" r="${1.600 + (i % 3) * 0.7}" style="animation-delay:-${(d * 9).toFixed(2)}s"/>`;
    stars += `<circle cx="${x + (i * 13) % 31}" cy="${12 + (i * 29) % 118}" r="${0.800 + (i % 3) * 0.4}"/>`;
  }
  const flow = (id, d) => `<g class="h-flow" data-flow="${id}"><path class="h-cable" d="${d}"/><path class="h-pulse" d="${d}"/></g>`;
  const label = (id, x, y) => `<g class="h-label" data-label="${id}" transform="translate(${x} ${y})"><rect x="-32" y="-11" width="64" height="20" rx="10"/><text text-anchor="middle" y="4"></text></g>`;
  return `<svg class="hass-house-svg" viewBox="0 0 ${HASS_HOUSE_W} ${HASS_HOUSE_H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}day" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FBCE6"/><stop offset="1" stop-color="#DCEFF8"/></linearGradient>
    <linearGradient id="${u}night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101C38"/><stop offset="1" stop-color="#33466F"/></linearGradient>
    <linearGradient id="${u}grey" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8797A6"/><stop offset="1" stop-color="#C9D3DA"/></linearGradient>
    <linearGradient id="${u}wall" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FBF5EA"/><stop offset="1" stop-color="#EFE3CF"/></linearGradient>
    <linearGradient id="${u}roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8C4F42"/><stop offset="1" stop-color="#6F3B33"/></linearGradient>
    <linearGradient id="${u}earth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6B5140"/><stop offset="1" stop-color="#4A382D"/></linearGradient>
    <radialGradient id="${u}glow"><stop offset="0" stop-color="#FFD66B" stop-opacity=".75"/><stop offset="1" stop-color="#FFD66B" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}sun"><stop offset="0" stop-color="#FFE58A" stop-opacity=".9"/><stop offset="1" stop-color="#FFE58A" stop-opacity="0"/></radialGradient>
    <clipPath id="${u}cgar"><rect x="508" y="226" width="68" height="54"/></clipPath>
    ${Object.keys(HASS_HOUSE_SLOTS).map(s => `<clipPath id="${u}c${s}"><rect x="${HASS_HOUSE_SLOTS[s][0]}" y="${HASS_HOUSE_SLOTS[s][1]}" width="38" height="34"/></clipPath>`).join('')}
  </defs>
  <rect class="h-sky-day" x="-900" y="-400" width="2520" height="700" fill="url(#${u}day)"/>
  <rect class="h-sky-grey" x="-900" y="-400" width="2520" height="700" fill="url(#${u}grey)"/>
  <rect class="h-sky-night" x="-900" y="-400" width="2520" height="700" fill="url(#${u}night)"/>
  <g class="h-stars" fill="#fff">${stars}</g>
  <g class="h-sun"><circle cx="596" cy="66" r="62" fill="url(#${u}sun)"/><g class="h-rays" stroke="#FFD04A" stroke-width="4" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M596 32v-10" transform="rotate(${a} 596 66)"/>`).join('')}</g><circle cx="596" cy="66" r="25" fill="#FFC933"/></g>
  <g class="h-clouds">${cloud(566, 84, 1.2, 'c1')}${cloud(130, 58, 1, 'c2')}${cloud(-160, 80, 1.3, 'c1')}${cloud(850, 60, 1.2, 'c2')}</g>
  <path class="h-hill" d="M-900 282V236Q-700 190-500 232T-120 226T180 236T480 218T800 232T1160 214T1620 236V282Z"/>
  ${tree(-250, 1.1, '#4F8F5B')}${tree(-96, .9, '#5C9C62')}${tree(18, .8, '#57965E')}${tree(806, 1, '#4F8F5B')}${tree(960, 1.2, '#5C9C62')}
  <rect class="h-dusk" x="-900" y="-400" width="2520" height="682"/>
  <g class="h-moon"><path d="M606 42a26 26 0 1 0 17 40a21 21 0 0 1-17-40z" fill="#F4EBC8"/></g>
  <g class="h-part" data-part="wind"><path d="M61 282L63.500 150h3L69 282Z" fill="#E4E9EC"/><g class="h-rotor" style="transform-origin:65px 150px">${[0, 120, 240].map(a => `<path d="M65 150c5-10 4-34 0-48c-3 14-3 34 0 48z" fill="#F7FAFB" stroke="#BAC5CB" stroke-width=".8" transform="rotate(${a} 65 150)"/>`).join('')}</g><circle cx="65" cy="150" r="4" fill="#AEB9BF"/></g>
  <g class="h-part" data-part="grid"><g stroke="#77695D" stroke-width="4" stroke-linecap="round" fill="none"><path d="M694 282V122M670 138H718M676 156H712"/></g><g fill="#D8E3E8"><circle cx="674" cy="135" r="3"/><circle cx="714" cy="135" r="3"/><circle cx="680" cy="153" r="3"/><circle cx="708" cy="153" r="3"/></g><path d="M674 134Q590 178 510 170M714 134Q900 168 1620 130" fill="none" stroke="#4D4640" stroke-width="1.200" opacity=".7"/></g>
  <rect x="-900" y="279" width="2520" height="26" class="h-lawn"/>
  <rect x="-900" y="303" width="2520" height="140" fill="url(#${u}earth)"/>
  <path class="h-lawn-edge" d="M-900 303q10 7 20 0${'t20 0'.repeat(125)}V300H-900Z"/>
  <g class="h-smoke"><circle cx="438" cy="74" r="6"/><circle cx="438" cy="74" r="6"/><circle cx="438" cy="74" r="6"/></g>
  <rect x="428" y="78" width="19" height="34" fill="#A9695A"/><rect x="425" y="74" width="25" height="6" rx="1" fill="#7F4A3F"/>
  <path class="h-dim" d="M184 170L226 90H474L516 170Z" fill="url(#${u}roof)"/><path d="M184 170H516l-2-5H186Z" fill="#00000026"/>
  <g class="h-part" data-part="pv">${panels}<path class="h-panel-shine" d="M238 154L262 102H292L262 154Z"/></g>
  <rect class="h-dim" x="206" y="170" width="288" height="112" fill="url(#${u}wall)"/><rect x="206" y="170" width="288" height="6" fill="#0000001a"/><rect x="206" y="221" width="288" height="3" fill="#0000000f"/><rect x="206" y="274" width="288" height="8" fill="#B8A88F"/>
  ${['u1', 'u2', 'u3', 'u4', 'u5', 'l1', 'l2', 'l3', 'l4'].map(win).join('')}
  <g class="h-door" data-part="door"><rect x="329" y="229" width="42" height="53" rx="2" class="h-frame"/><rect x="332" y="232" width="36" height="50" fill="#33251c"/><rect class="h-door-light" x="332" y="232" width="36" height="50"/><g class="h-door-leaf"><rect x="332" y="232" width="36" height="50" fill="#2F6B5E"/><rect x="338" y="237" width="24" height="15" rx="1.500" fill="#BFE0EA" opacity=".85"/><rect x="338" y="257" width="24" height="19" rx="1.500" fill="#285C51"/><circle class="h-knob" cx="363.500" cy="260" r="2.200"/></g><rect x="324" y="282" width="52" height="4" rx="1" fill="#CFC3AE"/><rect class="hw-hit" x="322" y="226" width="56" height="60"/></g>
  <g class="h-visitor"><circle cx="350" cy="252" r="6.500" fill="#E5B28C"/><path d="M339 284c0-15 4-24 11-24s11 9 11 24z" fill="#C2553F"/><rect x="354" y="268" width="13" height="11" rx="1" fill="#C99A62"/><path d="M360.500 268v11" stroke="#9B7140" stroke-width="1.500"/><g class="h-bell" stroke="#F2B544" stroke-width="2.500" fill="none" stroke-linecap="round"><path d="M381 240a10 10 0 0 1 0 14M387 235a18 18 0 0 1 0 24"/></g></g>
  <g class="h-part" data-part="garagebody"><path class="h-dim" d="M494 212h100v70H494z" fill="#E9DEC9"/><path class="h-dim" d="M490 206h108v8H490z" fill="#75423A"/><rect x="505" y="223" width="74" height="59" class="h-frame"/><rect x="508" y="226" width="68" height="56" fill="#2C2A2A"/><rect class="h-gar-light" x="508" y="226" width="68" height="56"/><g clip-path="url(#${u}cgar)"><g class="h-gar-door">${[0, 1, 2, 3].map(i => `<rect x="508" y="${226 + i * 14}" width="68" height="13" fill="#F6F2E9" stroke="#CFC5B3" stroke-width=".8"/>`).join('')}</g></g><rect class="hw-hit" x="500" y="218" width="84" height="66"/></g>
  <path class="h-part h-dim" data-part="drive" d="M500 282H690L720 303H484Z" fill="#B9B6AF"/>
  <g class="h-part" data-part="wallbox"><rect x="600" y="248" width="4" height="34" fill="#8E979C"/><rect x="593" y="232" width="18" height="26" rx="4" fill="#F4F7F8" stroke="#AEB9BF"/><circle class="h-wb-led" cx="602" cy="240" r="3"/><path class="h-wb-cable" d="M602 258C602 290 618 286 624 272"/><g class="h-dim" transform="translate(616 262)"><path d="M3 26V16c0-3 2-5 5-6L17 7l9-9c2-2 4-3 7-3h19c3 0 5 1 7 3l7 9 9 2c4 1 6 4 6 8v9z" transform="scale(.86)" fill="#3B7EA1"/><path d="M19 6l7-7c1-1 2-1.500 4-1.500h5V6zM38 6V-2.500h7c2 0 3 .5 4 1.500l5.500 7z" fill="#CFE8F7" transform="scale(1 .96)"/><circle cx="14" cy="22" r="7" fill="#2B2F36"/><circle cx="14" cy="22" r="3" fill="#C9CED4"/><circle cx="55" cy="22" r="7" fill="#2B2F36"/><circle cx="55" cy="22" r="3" fill="#C9CED4"/><rect x="66" y="11" width="4" height="4" rx="1.500" fill="#FF6B5E"/></g></g>
  <g class="h-part" data-part="heatpump"><rect x="106" y="246" width="44" height="36" rx="3" fill="#EEF2F3" stroke="#B5C0C5"/><circle cx="123" cy="264" r="13" fill="#3A444A"/><g class="h-fan" style="transform-origin:123px 264px">${[0, 90, 180, 270].map(a => `<path d="M123 264c2-5 5-8 9-8c0 4-4 7-9 8z" fill="#C7D2D7" transform="rotate(${a} 123 264)"/>`).join('')}</g><path d="M141 254v20M145 254v20" stroke="#B5C0C5" stroke-width="1.500"/></g>
  <g class="h-part" data-part="battery"><rect x="166" y="236" width="28" height="46" rx="4" fill="#F4F7F8" stroke="#AEB9BF"/><rect x="171" y="242" width="18" height="34" rx="2" fill="#2F3A3F"/><rect class="h-soc" x="172.500" y="243.500" width="15" height="31" rx="1"/><path class="h-bolt" d="M182 250l-6 10h5l-2 9 7-11h-5z" fill="#fff"/></g>
  <g class="h-part" data-part="sprinkler"><path d="M20 290v-8" stroke="#55707A" stroke-width="3" stroke-linecap="round"/><g class="h-water" fill="none" stroke="#7CC4EA" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 6"><path d="M20 281Q4 258-14 284"/><path d="M20 281Q12 262 2 285"/><path d="M20 281Q36 258 54 284"/><path d="M20 281Q28 262 38 285"/></g></g>
  <g class="h-part" data-part="mower"><g class="h-mower"><path d="M-14 295c0-8 5-12 14-12s15 4 16 12z" fill="#3E474C"/><path d="M-6 286h12" stroke="#F08A24" stroke-width="3" stroke-linecap="round"/><circle cx="-8" cy="296" r="4" fill="#1F2427"/><circle cx="9" cy="296" r="4" fill="#1F2427"/></g></g>
  <g class="h-part" data-part="vacuum"><g class="h-vacuum"><path d="M-10 282c0-5 4-7 10-7s10 2 10 7z" fill="#33393D"/><rect x="-3" y="273" width="6" height="3" rx="1" fill="#6FD3A7"/></g></g>
  ${flow('solar', 'M484 160V326H350')}${flow('wind', 'M65 282V326H350')}${flow('heatpump', 'M128 282V326H350')}${flow('battery', 'M180 282V326H350')}${flow('car', 'M602 282V326H350')}${flow('grid', 'M694 282V326H350')}
  <g class="h-node"><path d="M350 288V326" class="h-cable"/><circle cx="350" cy="326" r="15"/><path d="M342 326l8-7 8 7v7h-16z" fill="#fff"/></g>
  <g class="h-rain" stroke="#D9EBF5" stroke-width="2" stroke-linecap="round" opacity=".7">${drops}</g>
  <g class="h-snow" fill="#fff">${flakes}</g><path class="h-snowcap" d="M213 115L226 88H474L487 115${'q-8.560 9 -17.125 0'.repeat(16)}Z" fill="#fff"/><path class="h-snowcap" d="M488 210V203H600V210${'q-7 6 -14 0'.repeat(8)}Z" data-cap="garage" fill="#fff"/>
  <rect class="h-alarm" x="-900" y="-400" width="2520" height="900"/>
  ${label('solar', 350, 76)}${label('wind', 65, 312)}${label('heatpump', 116, 347)}${label('battery', 190, 347)}${label('load', 396, 347)}${label('car', 616, 347)}${label('grid', 690, 312)}
</svg>`;
}

/* ---------- Mounting and updating ---------- */
function hassHouseMount(box) {
  if (!box || box.querySelector('.hass-house-svg')) return;
  hassHouseSeq += 1;
  box.innerHTML = `<div class="hass-house" role="group" aria-label="${escapeHtml(tk('homeassistant.tab.house'))}">${hassHouseSvg('hh' + hassHouseSeq)}<div class="hass-people"></div></div>`;
  const house = box.querySelector('.hass-house');
  const fit = () => {
    const w = house.clientWidth, h = house.clientHeight;
    if (!w || !h) return;
    // never narrower than the core picture; wider screens get more of the garden
    const vw = Math.max(HASS_HOUSE_W, Math.round(HASS_HOUSE_H * w / h));
    house.querySelector('svg').setAttribute('viewBox', `${-(vw - HASS_HOUSE_W) / 2} 0 ${vw} ${HASS_HOUSE_H}`);
    house.classList.toggle('is-small', w < 560);
  };
  fit();
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(house);
  house.addEventListener('click', (ev) => {
    const hit = ev.target.closest && ev.target.closest('[data-room], [data-entity]');
    if (!hit) return;
    if (house.closest('.hass-wall')) return;   // the wall view only shows
    if (hit.dataset.entity) hassOpenDetail(hit.dataset.entity, hit.dataset.inRoom || '');
    else hassOpenRoom(hit.dataset.room);
  });
}
function hassHouseUpdate(box) {
  const house = box && box.querySelector('.hass-house');
  if (!house) return;
  const M = hassHouseModel(), E = M.energy;
  const set = (el, cls, on) => { if (el) el.classList.toggle(cls, !!on); };
  const part = (name, show, target) => {
    const el = house.querySelector('[data-part="' + name + '"]');
    if (!el) return null;
    set(el, 'is-shown', show);
    if (target && target.id) { el.dataset.entity = target.id; el.dataset.inRoom = target.room || ''; } else { delete el.dataset.entity; delete el.dataset.inRoom; }
    return el;
  };
  const pv = E.solar !== null && hassHouseHas('pv');
  // with solar panels the sun only shines while they deliver, otherwise the weather decides
  const sunny = !M.night && (pv ? E.solar > 20 : !/^(grey|rain|snow)$/.test(M.weather));
  set(house, 'is-night', M.night);
  set(house, 'is-sunny', sunny);
  set(house, 'is-grey', !M.night && !sunny);
  set(house, 'is-cloudy', !sunny || !!M.weather);
  set(house, 'is-rain', M.weather === 'rain');
  set(house, 'is-snow', M.weather === 'snow');
  set(house, 'is-alarm', M.alarm);
  set(house, 'is-heating', M.heating);
  set(house, 'is-ringing', M.ring);
  set(house, 'is-offline', hassOffline);

  Object.keys(HASS_HOUSE_SLOTS).forEach(s => {
    const el = house.querySelector('[data-slot="' + s + '"]');
    const r = M.rooms[s];
    set(el, 'hw-empty', !r);
    set(el, 'is-light', r && r.light);
    set(el, 'is-tv', r && r.tv);
    set(el, 'is-open', r && r.open);
    set(el, 'is-alarm', r && r.alarm);
    el.querySelector('.hw-shut').style.transform = `translateY(${-Math.round((1 - (r ? r.shut : 0)) * 35)}px)`;
    if (r) el.dataset.room = r.id; else delete el.dataset.room;
  });
  const doorOn = M.door && hassHouseHas('door');
  const door = part('door', true, doorOn ? M.door : null);
  set(door, 'is-open', doorOn && M.door.open);
  set(door, 'is-unlocked', doorOn && M.door.unlocked);
  const car = E.car !== null && hassHouseHas('wallbox');
  const garage = !!M.garage && hassHouseHas('garage');
  const g = part('garagebody', garage || car, garage ? M.garage : null);
  set(g, 'is-open', garage && M.garage.open);
  part('drive', garage || car);
  set(house, 'has-garage', garage || car);
  set(part('wallbox', car), 'is-on', car && E.car > 50);
  part('pv', pv);
  const wind = E.wind !== null && hassHouseHas('wind');
  const rotor = part('wind', wind);
  set(rotor, 'is-on', wind && E.wind > 5);
  const spin = (el, sel, sec) => { const x = el && el.querySelector(sel); if (x && x.style.animationDuration !== sec + 's') x.style.animationDuration = sec + 's'; };
  if (wind) spin(rotor, '.h-rotor', E.wind > 2000 ? 2 : E.wind > 500 ? 4 : 8);
  const hp = E.heatpump !== null && hassHouseHas('heatpump');
  set(part('heatpump', hp), 'is-on', hp && E.heatpump > 50);
  const bat = (E.battery !== null || E.soc !== null) && hassHouseHas('battery');
  const b = part('battery', bat);
  set(b, 'is-on', bat && E.battery !== null && E.battery < -5);
  if (bat) {
    const soc = E.soc === null ? 50 : E.soc, bar = b.querySelector('.h-soc');
    bar.setAttribute('height', (31 * soc / 100).toFixed(1));
    bar.setAttribute('y', (243.5 + 31 * (1 - soc / 100)).toFixed(1));
    set(b, 'is-low', E.soc !== null && soc < 15);
  }
  const grid = E.grid !== null && hassHouseHas('grid');
  part('grid', grid);
  ['mower', 'vacuum', 'sprinkler'].forEach(k => set(part(k, M[k] && hassHouseHas(k) && (k !== 'vacuum' || M[k].on), M[k]), 'is-on', M[k] && M[k].on));

  // cables under the lawn: the light runs from the source to the user, faster with more power
  const flow = (id, show, watts, out) => {
    const el = house.querySelector('[data-flow="' + id + '"]');
    set(el, 'is-shown', show);
    set(el, 'is-on', show && Math.abs(watts) > 5);
    set(el, 'is-out', out);
    spin(el, '.h-pulse', Math.abs(watts) > 5000 ? 0.7 : Math.abs(watts) > 1500 ? 1.2 : Math.abs(watts) > 300 ? 2 : 3.5);
  };
  flow('solar', pv, E.solar || 0, false);
  flow('wind', wind, E.wind || 0, false);
  flow('car', car, E.car || 0, true);
  flow('heatpump', hp, E.heatpump || 0, true);
  flow('battery', bat && E.battery !== null, E.battery || 0, E.battery < 0);
  flow('grid', grid, E.grid || 0, E.grid < 0);
  const anyFlow = pv || wind || car || hp || grid || (bat && E.battery !== null);
  set(house, 'has-energy', anyFlow);
  const label = (id, show, text) => {
    const el = house.querySelector('[data-label="' + id + '"]');
    set(el, 'is-shown', show);
    if (show) el.querySelector('text').textContent = text;
  };
  label('solar', pv, pv ? hassWattText(E.solar) : '');
  label('wind', wind, wind ? hassWattText(E.wind) : '');
  label('car', car, car ? hassWattText(E.car) : '');
  label('heatpump', hp, hp ? hassWattText(E.heatpump) : '');
  label('battery', bat, bat ? (E.soc !== null ? hassNum(E.soc, 0) + ' %' : hassWattText(E.battery)) : '');
  label('grid', grid, grid ? hassWattText(E.grid) : '');
  label('load', anyFlow && E.load !== null, E.load !== null ? hassWattText(E.load) : '');

  // who is at home: the persons of Home Assistant, with the picture of the family member of the same name
  const row = house.querySelector('.hass-people');
  const at = hassHouseHas('people') ? hassPeople.filter(p => p.home) : [];
  const sig = at.map(p => p.n).join('|');
  if (row.dataset.sig !== sig) {
    row.dataset.sig = sig;
    row.innerHTML = at.map(p => {
      const first = p.n.trim().toLowerCase().split(/\s+/)[0];
      const m = (typeof members !== 'undefined' && Array.isArray(members) ? members : []).find(x => x && x.name && (x.name.trim().toLowerCase() === p.n.trim().toLowerCase() || x.name.trim().toLowerCase().split(/\s+/)[0] === first));
      return `<span class="hass-person" title="${escapeHtml(p.n)}">${memberAvatarInnerHTML(m || { name: p.n })}</span>`;
    }).join('');
  }
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('homeassistanthouse');
