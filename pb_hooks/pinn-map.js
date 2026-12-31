// pb_hooks/pinn-map.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Map service of pinn. (core since 1.175.0; until 1.174 part of the location module): map tiles (OpenStreetMap) and the address
// search go through the own server, so the app only ever talks to the NAS. Used by the SOS popup of the core, by the
// add-on "Location" (map, places, ways home, "Where are you?") and by the chat (location in a message).
//  - tile(z, x, y, e): tile from the cache (pb_data/pinn_tiles) or from tile.openstreetmap.org (then cached)
//    Tiles need no sign-in (SOS on the family dashboard), so since 2.10.0 there are two limits: the cache never grows beyond
//    CACHE_MAX_BYTES, and one address from the internet can only load NEW_PER_WINDOW new tiles per window. The home network
//    and tiles that are already cached are never slowed down.
//  - tidyTiles(): at night, removes tiles older than CACHE_DAYS and the oldest ones above the limit
//  - search(q, lat, lon): address search or the address of a point (Nominatim, cached for 6 hours)
//  - shortAddress(lat, lon): short address ("Musterstraße 5, 12345 Musterstadt"), waits 5 seconds at most
//  - currentAddress(key, lat, lon): like shortAddress, but only looked up again when the point has moved (spares Nominatim)
// Routes: map.pb.js (same addresses as before: /api/pinn/map/tile/…, /api/pinn/map/search).

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const TILE_DIR = "/pb_data/pinn_tiles";
const TILE_DIR_FORMER = "/pb_data/pinn_kacheln";   // until 2.0.0 - renamed once (pinn-datafiles.js)
const CACHE_MAX_BYTES = 300 * 1024 * 1024;
const CACHE_DAYS = 90;
const CACHE_KEY = "pinnTilesBytes";        // size of the cache in bytes, counted once per start
const NEW_PER_WINDOW = 1500;
const WINDOW_MS = 10 * 60 * 1000;
const NEW_PREFIX = "pinnTilesNew:";
const UA = "pinn-familienapp/1.0 (selbst gehostet)";

function bodyText(res) {
    try { if (typeof res.raw === "string" && res.raw) return res.raw; } catch (e) { /* continue */ }
    try { return toString(res.body); } catch (e) { /* continue */ }
    return "";
}
function parseJson(res) {
    try { return JSON.parse(bodyText(res) || ""); } catch (e) { /* continue */ }
    try { if (res.json !== undefined && res.json !== null) return res.json; } catch (e) { /* ignore */ }
    return null;
}
function bytesOf(res) {
    let b = null;
    try { b = res.body; } catch (e) { b = null; }
    if (!b || typeof b === "string") return null;
    return b;
}
function distM(lat1, lon1, lat2, lon2) {
    const R = 6371000, toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad, dLon = (lon2 - lon1) * toRad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Folder of the tile cache (on start, map.pb.js)
function ensureDir() {
    try { require(`${__hooks}/pinn-datafiles.js`).adoptDir(TILE_DIR, TILE_DIR_FORMER); } catch (e) { /* ignore */ }
    try { $os.mkdirAll(TILE_DIR, 493); } catch (e) { /* ignore */ }
    return true;
}

// ---------------------------------------------------------------------------------------------
// Address search (Nominatim, via the server)
// ---------------------------------------------------------------------------------------------
function search(q, lat, lon) {
    let url;
    if (q) {
        url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=de&q=" + encodeURIComponent(String(q).slice(0, 160));
    } else if (isFinite(lat) && isFinite(lon)) {
        url = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=de&lat=" + Number(lat) + "&lon=" + Number(lon);
    } else return { results: [] };
    const key = "pinnMapSearch:" + url;
    try { const c = $app.store().get(key); if (c && Date.now() - c.ts < 6 * 3600 * 1000) return c.data; } catch (e) { /* continue */ }
    const res = $http.send({ url: url, method: "GET", headers: { "User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9" }, timeout: 15 });
    if (res.statusCode !== 200) throw new Error(srvMsg("srv.addressSearchStatus", { status: res.statusCode }));
    const j = parseJson(res);
    const arr = Array.isArray(j) ? j : (j && j.lat ? [j] : []);
    const data = { results: arr.slice(0, 6).map(t => ({ name: String(t.display_name || ""), lat: Number(t.lat), lon: Number(t.lon) })).filter(t => isFinite(t.lat) && isFinite(t.lon)) };
    try { $app.store().set(key, { ts: Date.now(), data: data }); } catch (e) { /* ignore */ }
    return data;
}

// ---------------------------------------------------------------------------------------------
// Map tiles (OpenStreetMap) with a cache
// ---------------------------------------------------------------------------------------------
// All cached tiles: [{ path, size, time (ms) }]
function cachedTiles() {
    const out = [];
    const walk = (dir, depth) => {
        let list = [];
        try { list = $os.readDir(dir); } catch (e) { return; }
        for (let i = 0; i < list.length; i++) {
            const path = dir + "/" + list[i].name();
            if (list[i].isDir()) { if (depth < 3) walk(path, depth + 1); continue; }
            try { const info = list[i].info(); out.push({ path: path, size: Number(info.size()), time: Number(info.modTime().unixMilli()) }); } catch (e) { /* gone meanwhile */ }
        }
    };
    walk(TILE_DIR, 0);
    return out;
}
function cacheBytes() {
    let n = null;
    try { n = $app.store().get(CACHE_KEY); } catch (e) { n = null; }
    if (typeof n === "number") return n;
    n = cachedTiles().reduce((sum, t) => sum + t.size, 0);
    try { $app.store().set(CACHE_KEY, n); } catch (e) { /* ignore */ }
    return n;
}
// -> number of removed tiles
function tidyTiles(maxBytes) {
    const max = maxBytes || CACHE_MAX_BYTES;
    const oldest = Date.now() - CACHE_DAYS * 86400000;
    const tiles = cachedTiles().sort((a, b) => a.time - b.time);
    let bytes = tiles.reduce((sum, t) => sum + t.size, 0), removed = 0;
    // above the limit: make room down to 80 %, so new places can be cached again
    const goal = bytes >= max * 0.95 ? max * 0.8 : max;
    for (let i = 0; i < tiles.length; i++) {
        if (tiles[i].time >= oldest && bytes <= goal) break;
        try { $os.remove(tiles[i].path); bytes -= tiles[i].size; removed++; } catch (e) { /* next night */ }
    }
    try { $app.store().set(CACHE_KEY, bytes); } catch (e) { /* ignore */ }
    // forget the counters per address (mayLoad)
    try { Object.keys($app.store().getAll()).forEach(k => { if (k.indexOf(NEW_PREFIX) === 0) $app.store().remove(k); }); } catch (e) { /* ignore */ }
    if (removed) console.log("[Map] " + removed + " old map tile(s) removed.");
    return removed;
}
// May this visitor load one more tile that is not cached yet? (counted per address, only from the internet)
function mayLoad(e) {
    if (!e) return true;
    const n = require(`${__hooks}/pinn-network.js`);
    if (!n.fromOutside(e)) return true;
    const key = NEW_PREFIX + n.lockKey(e), now = Date.now();
    let p = [];
    try { p = String($app.store().get(key) || "").split("|"); } catch (err) { p = []; }
    let count = parseInt(p[0], 10) || 0, since = parseInt(p[1], 10) || 0;
    if (now - since > WINDOW_MS) { count = 0; since = now; }
    if (count >= NEW_PER_WINDOW) return false;
    try { $app.store().set(key, (count + 1) + "|" + since); } catch (err) { /* ignore */ }
    return true;
}
function tile(z, x, y, e) {
    z = parseInt(z, 10); x = parseInt(x, 10); y = parseInt(String(y).replace(/\.png$/i, ""), 10);
    if (!(z >= 0 && z <= 19)) return null;
    const n = Math.pow(2, z);
    if (!(x >= 0 && x < n && y >= 0 && y < n)) return null;
    const dir = TILE_DIR + "/" + z + "/" + x;
    const path = dir + "/" + y + ".png";
    try {
        const cached = $os.readFile(path);
        if (cached && cached.length > 100) return cached;
    } catch (err) { /* not in the store */ }
    if (!mayLoad(e)) return null;
    const res = $http.send({ url: "https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png", method: "GET", headers: { "User-Agent": UA }, timeout: 15 });
    if (res.statusCode !== 200) return null;
    const bytes = bytesOf(res);
    if (!bytes) return null;
    try {
        const used = cacheBytes();
        if (used + bytes.length <= CACHE_MAX_BYTES) {
            $os.mkdirAll(dir, 493);
            $os.writeFile(path, bytes, 420);
            $app.store().set(CACHE_KEY, used + bytes.length);
        }
    } catch (err) { /* only pass through */ }
    return bytes;
}

// ---------------------------------------------------------------------------------------------
// Short addresses (SOS, way home)
// ---------------------------------------------------------------------------------------------
// Short address ("Musterstraße 5, 12345 Musterstadt"), wait 5 seconds at most
function shortAddress(lat, lon) {
    if (!isFinite(lat) || !isFinite(lon)) return "";
    const key = "pinnSosAddr:" + lat.toFixed(4) + "," + lon.toFixed(4);
    try { const c = $app.store().get(key); if (c && Date.now() - c.ts < 6 * 3600 * 1000) return c.name; } catch (e) { /* continue */ }
    let name = "";
    try {
        const res = $http.send({
            url: "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=de&lat=" + Number(lat) + "&lon=" + Number(lon),
            method: "GET", headers: { "User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9" }, timeout: 5,
        });
        if (res.statusCode === 200) {
            const j = parseJson(res) || {};
            const a = j.address || {};
            const street = [a.road || a.pedestrian || a.footway || a.path || a.square || a.hamlet || "", a.house_number || ""].filter(Boolean).join(" ");
            const place = [a.postcode || "", a.city || a.town || a.village || a.municipality || a.suburb || ""].filter(Boolean).join(" ");
            name = [street, place].filter(Boolean).join(", ") || String(j.display_name || "");
        }
    } catch (e) { name = ""; }
    if (name) { try { $app.store().set(key, { ts: Date.now(), name: name }); } catch (e) { /* ignore */ } }
    return name;
}
// Address of a moving point: only look it up again if the person has moved (spares Nominatim)
function currentAddress(key, lat, lon) {
    const k = "pinnSosCurrent:" + key;
    let c = null;
    try { c = $app.store().get(k); } catch (e) { c = null; }
    if (c && (distM(lat, lon, c.lat, c.lon) < 30 || Date.now() - c.ts < 20000)) return c.name;
    const name = shortAddress(lat, lon) || (c ? c.name : "");
    try { $app.store().set(k, { lat: lat, lon: lon, name: name, ts: Date.now() }); } catch (e) { /* ignore */ }
    return name;
}

module.exports = { TILE_DIR, UA, ensureDir, search, tile, tidyTiles, shortAddress, currentAddress, distM };
