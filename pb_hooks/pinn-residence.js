// pb_hooks/pinn-residence.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// The family's "Home" (Settings → Home)
//
// What it is for:
//  - Weather (overview, clock line, dashboard) only uses these coordinates now - the app no longer asks for the
//    location on start (iOS does not remember the permission for home screen apps).
//  - Federal state -> statutory public holidays (calculated by the app itself) and school holidays (here via the
//    server, OpenHolidays API) in the calendar.
//  - Sunrise/sunset (calculated by the app itself from the coordinates, also offline).
//  - Location: the place "Home" for push on arrival/departure is created or moved automatically
//    (add-on "Location", pinn-location.js -> syncHome), the family map starts at Home.
//
// Only this server talks to third-party servers, never the app:
//  - Address suggestions while typing: Photon (photon.komoot.io, OpenStreetMap, made for search-as-you-type),
//    as a fallback Nominatim.
//  - Weather: Open-Meteo (without a key), cached for 15 minutes per place. 16-day preview with
//    details (feels-like, wind, gusts, UV, sunshine hours, rainfall); the hourly course of a day only on
//    request (tap on the day, cached for 30 min.).
//  - Holiday weather (packing list with destination and period): up to 16 days ahead the forecast, after that
//    empirical values - the average of the same days of the last three years (Open-Meteo archive,
//    cached for 7 days). At the seaside additionally the water temperature (Open-Meteo Marine).
//  - School holidays: OpenHolidays API (openholidaysapi.org), cached per federal state and year in pb_data/pinn_holidays
//    (until 2.0.0 pinn_ferien - renamed once, pinn-datafiles.js)
//    (14 days, without a connection the last state is kept).
//
// Data per family: collection "residence" (locked, only via the routes in residence.pb.js), field "data":
//   { lat, lon, title, addition, address, city, postcode, country, state, stateName,
//     calendar: { holidays, schoolHolidays }, by, revision }
// (until 2.0.0 with the former keys titel, zusatz, adresse, ort, plz, land, bundesland, bundeslandName,
// kalender { feiertage, ferien }, von, stand – readData still reads them)
// Answers have English keys since stage E2b; residence.pb.js adds the former ones for former addresses (FORMER_KEYS).
// get() and weather() are also called by add-ons not adapted to 2.0 (Location, Health): their results carry the former
// keys as hidden getters (formerGetters of pinn-apikeys.js).

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL = "residence";
const HOLIDAYS_DIR = "/pb_data/pinn_holidays";
const HOLIDAYS_DIR_FORMER = "/pb_data/pinn_ferien";
// Folder of the cache; a former folder is renamed first (never create the new one next to it)
function ensureHolidaysDir() {
    try { require(`${__hooks}/pinn-datafiles.js`).adoptDir(HOLIDAYS_DIR, HOLIDAYS_DIR_FORMER); } catch (e) { /* ignore */ }
    try { $os.mkdirAll(HOLIDAYS_DIR, 493); } catch (e) { /* ignore */ }
}
const UA = "pinn-familienapp/1.0 (selbst gehostet)";
const WEATHER_TTL_MS = 15 * 60 * 1000;
const SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
const HOLIDAYS_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const HOLIDAYS_EMPTY_TTL_MS = 2 * 24 * 60 * 60 * 1000;

const COUNTRIES = {
    BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg",
    HE: "Hessen", MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen",
    RP: "Rheinland-Pfalz", SL: "Saarland", SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen",
};
// further spellings (English, without umlauts) as Photon/Nominatim sometimes return them
const COUNTRIES_ALIAS = {
    "bavaria": "BY", "lower saxony": "NI", "north rhine-westphalia": "NW", "north rhine westphalia": "NW",
    "rhineland-palatinate": "RP", "saxony": "SN", "saxony-anhalt": "ST", "thuringia": "TH", "hesse": "HE",
    "mecklenburg-western pomerania": "MV", "mecklenburg-west pomerania": "MV", "baden-wuerttemberg": "BW",
    "baden-wurttemberg": "BW", "thueringen": "TH", "thuringen": "TH", "free state of bavaria": "BY",
};

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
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
function readText(path) {
    try { return require(`${__hooks}/calendar-sync.js`).bytesToText($os.readFile(path)); } catch (e) { return ""; }
}
function readJsonFile(path) {
    try {
        const o = JSON.parse(readText(path));
        return (o && typeof o === "object") ? o : null;
    } catch (e) { return null; }
}
function writeJsonFile(path, obj) {
    try { $os.writeFile(path, JSON.stringify(obj), 420); } catch (e) { console.log("[Zuhause] " + path + " could not be saved: " + e.message); }
}
function cleanText(v, max) { return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 120); }
function round6(n) { return Math.round(Number(n) * 1e6) / 1e6; }
function validCoords(lat, lon) {
    lat = Number(lat); lon = Number(lon);
    return isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
}
function cacheGet(key, ttl) {
    try {
        const c = $app.store().get(key);
        if (c && Date.now() - c.ts < ttl) return c.data;
    } catch (e) { /* continue */ }
    return null;
}
function cacheSet(key, data) {
    try { $app.store().set(key, { ts: Date.now(), data: data }); } catch (e) { /* ignore */ }
}
function httpGet(url, timeout) {
    return $http.send({ url: url, method: "GET", headers: { "User-Agent": UA, "Accept": "application/json", "Accept-Language": "de-DE,de;q=0.9" }, timeout: timeout || 12 });
}

function stateCode(name) {
    const raw = String(name || "").trim();
    if (!raw) return "";
    if (/^DE-[A-Z]{2}$/.test(raw)) return COUNTRIES[raw.slice(3)] ? raw.slice(3) : "";
    if (COUNTRIES[raw.toUpperCase()]) return raw.toUpperCase();
    const n = raw.toLowerCase();
    const hit = Object.keys(COUNTRIES).find(k => COUNTRIES[k].toLowerCase() === n);
    if (hit) return hit;
    const plain = n.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
    const hit2 = Object.keys(COUNTRIES).find(k => COUNTRIES[k].toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue") === plain);
    if (hit2) return hit2;
    return COUNTRIES_ALIAS[n] || COUNTRIES_ALIAS[plain] || "";
}

// ---------------------------------------------------------------------------------------------
// Collection "zuhause" (one record per family)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) return;
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "family", type: "text", max: 40, required: true },
                { name: "data", type: "text", max: 20000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_residence_family` ON `" + COL + "` (`family`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Zuhause] Collection \"" + COL + "\" created.");
    } catch (err) {
        console.log("[Home] Could not create the collection: " + err.message);
    }
    ensureHolidaysDir();
}

function loadRec(familyId) {
    if (!familyId || !findCol(COL)) return null;
    try { return $app.findFirstRecordByFilter(COL, "family = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
// Stored with English keys since 2.0.0 (pinn-former.js, domain "residence"); readData also reads data with the former keys.
function readData(rec) {
    if (!rec) return null;
    const F = require(`${__hooks}/pinn-former.js`);
    try {
        const d = F.toNew("residence", JSON.parse(rec.getString("data") || "{}"));
        return (d && typeof d === "object") ? d : null;
    } catch (e) { return null; }
}
function defaultCalendar() { return { holidays: true, schoolHolidays: true }; }
// Former names of answer keys that the key table (pinn-apikeys.js) maps elsewhere ("kalender" -> "calendars" there, the
// sunrise/sunset of a weather day, the hours "tag" = daytime, the error of the holiday weather "fehler" that must not be
// "error": postJson would throw)
const FORMER_KEYS = { calendar: "kalender", sunrise: "auf", sunset: "unter", isDay: "tag", forecastError: "fehler", by: "von" };
// Former names as hidden getters (add-ons not adapted to 2.0 read results of this module directly)
function withFormerNames(obj) {
    try { return require(`${__hooks}/pinn-apikeys.js`).formerGetters(obj, 0, FORMER_KEYS); } catch (e) { return obj; }
}

// The family's Home (or null). calendar is always set, even without an address.
function get(familyId) {
    const d = readData(loadRec(familyId));
    if (!d || !validCoords(d.lat, d.lon)) return null;
    return withFormerNames(publicHome(d));
}
// Calendar options and federal state - also exist without an address (federal state chosen by hand)
function optionsOf(familyId) {
    const d = readData(loadRec(familyId)) || {};
    const bl = COUNTRIES[d.state] ? d.state : "";
    return withFormerNames(Object.assign(defaultCalendar(), (d.calendar && typeof d.calendar === "object") ? d.calendar : {},
        { state: bl, stateName: bl ? COUNTRIES[bl] : "" }));
}
function info(familyId) {
    return { home: get(familyId), options: optionsOf(familyId) };
}
function publicHome(d) {
    const country = String(d.country || "").toUpperCase();
    const bl = COUNTRIES[d.state] ? d.state : "";
    return {
        lat: round6(d.lat), lon: round6(d.lon),
        title: d.title || "", addition: d.addition || "", address: d.address || "",
        city: d.city || "", postcode: d.postcode || "", country: country,
        state: bl, stateName: bl ? COUNTRIES[bl] : "",
        calendar: Object.assign(defaultCalendar(), (d.calendar && typeof d.calendar === "object") ? d.calendar : {}),
        revision: Number(d.revision) || 0,
    };
}
function writeData(familyId, data) {
    ensureSchema();
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("family", String(familyId));
    }
    rec.set("data", JSON.stringify(require(`${__hooks}/pinn-former.js`).toNew("residence", data)));
    $app.save(rec);
}

// ---------------------------------------------------------------------------------------------
// Save / options / remove (family admins only)
// ---------------------------------------------------------------------------------------------
function requireAdmin(e) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId) throw new Error(srvMsg("srv.profileNoFamily"));
    if (!lib.isAdmin(e)) throw new Error(srvMsg("srv.residenceAdminOnly"));
    return familyId;
}

// Request bodies: English keys (route input() converts the former ones; toNew here for direct calls of add-ons)
function bodyOf(body) { return require(`${__hooks}/pinn-apikeys.js`).toNew(body || {}); }

function save(e, body) {
    const familyId = requireAdmin(e);
    const b = bodyOf(body);
    if (!validCoords(b.lat, b.lon)) throw new Error(srvMsg("srv.chooseAddressSuggestion"));
    const old = readData(loadRec(familyId)) || {};
    const d = {
        lat: round6(b.lat), lon: round6(b.lon),
        title: cleanText(b.title, 120), addition: cleanText(b.addition, 160),
        city: cleanText(b.city, 80), postcode: cleanText(b.postcode, 12),
        country: cleanText(b.country, 2).toUpperCase(),
        state: stateCode(b.state) || "",
        calendar: Object.assign(defaultCalendar(), (old.calendar && typeof old.calendar === "object") ? old.calendar : {}),
        by: e.auth ? e.auth.id : "", revision: Date.now(),
    };
    d.address = cleanText(b.address, 300) || [d.title, d.addition].filter(Boolean).join(", ");
    // Federal state/country missing (e.g. "Use current location" without an address) -> look it up ourselves
    if (!d.country || (d.country === "DE" && !d.state)) {
        try {
            const hit = reverse(d.lat, d.lon).results[0];
            if (hit) {
                if (!d.country) d.country = hit.country;
                if (!d.state) d.state = hit.state;
                if (!d.title) { d.title = hit.title; d.addition = hit.addition; d.city = hit.city; d.postcode = hit.postcode; d.address = hit.address; }
            }
        } catch (err) { /* save without a federal state - selectable in the settings */ }
    }
    if (!d.title) d.title = "Zuhause";
    writeData(familyId, d);
    afterChange(familyId);
    return info(familyId);
}

function setOptions(e, body) {
    const familyId = requireAdmin(e);
    const b = bodyOf(body);
    const d = readData(loadRec(familyId)) || {};
    const k = Object.assign(defaultCalendar(), (d.calendar && typeof d.calendar === "object") ? d.calendar : {});
    if (b.holidays !== undefined) k.holidays = !!b.holidays;
    if (b.schoolHolidays !== undefined) k.schoolHolidays = !!b.schoolHolidays;
    d.calendar = k;
    if (b.state !== undefined) {
        const bl = stateCode(b.state);
        d.state = bl;
        if (bl && !d.country) d.country = "DE";
    }
    d.revision = Date.now();
    writeData(familyId, d);
    return info(familyId);
}

function remove(e) {
    const familyId = requireAdmin(e);
    const d = readData(loadRec(familyId)) || {};
    // Calendar options and federal state stay (public holidays can still be shown)
    const keep = { calendar: Object.assign(defaultCalendar(), d.calendar || {}), state: d.state || "", country: d.country || "", revision: Date.now() };
    writeData(familyId, keep);
    return info(familyId);
}

function afterChange(familyId) {
    // the place "Home" lives in the add-on "Location" (since pinn. 1.175.0) - only while it is installed (also when switched off)
    try {
        const o = require(`${__hooks}/pinn-addons.js`).serverModule("location", { evenOff: true });
        if (o && typeof o.syncHome === "function") o.syncHome(familyId, get(familyId));
    } catch (err) { console.log("[Home] Location not synced: " + err.message); }
}

// ---------------------------------------------------------------------------------------------
// Address search (suggestions while typing) and address to coordinates
// ---------------------------------------------------------------------------------------------
function hitFromParts(p) {
    const street = p.street ? (p.street + (p.housenumber ? " " + p.housenumber : "")) : "";
    const place = p.city || "";
    let title = street || p.name || place;
    if (p.name && street && p.name !== p.street && p.name !== street) title = p.name + ", " + street;
    const postcodeCity = [p.postcode, place].filter(Boolean).join(" ");
    const country = String(p.countrycode || "").toUpperCase();
    const state = country === "DE" ? stateCode(p.stateIso || p.state) : "";
    const extraParts = [];
    if (postcodeCity && postcodeCity !== title) extraParts.push(postcodeCity);
    if (p.state && p.state !== place) extraParts.push(p.state);
    if (country && country !== "DE" && p.country) extraParts.push(p.country);
    const extra = extraParts.join(", ");
    return {
        title: cleanText(title, 120), addition: cleanText(extra, 160),
        address: cleanText([title, extra].filter(Boolean).join(", "), 300),
        city: cleanText(place, 80), postcode: cleanText(p.postcode, 12),
        lat: round6(p.lat), lon: round6(p.lon), country: country,
        state: state, stateName: state ? COUNTRIES[state] : "",
    };
}
function fromPhoton(f) {
    const p = (f && f.properties) || {};
    const c = (f && f.geometry && f.geometry.coordinates) || [];
    return hitFromParts({
        name: p.name, street: p.street, housenumber: p.housenumber, postcode: p.postcode,
        city: p.city || p.town || p.village || p.locality || p.district || p.county || (p.type === "city" ? p.name : ""),
        state: p.state, country: p.country, countrycode: p.countrycode,
        lat: Number(c[1]), lon: Number(c[0]),
    });
}
function fromNominatim(t) {
    const a = (t && t.address) || {};
    return hitFromParts({
        name: t.name && t.name !== a.road ? t.name : "", street: a.road || a.pedestrian || a.footway || "", housenumber: a.house_number,
        postcode: a.postcode, city: a.city || a.town || a.village || a.municipality || a.suburb || a.county || "",
        state: a.state, stateIso: a["ISO3166-2-lvl4"], country: a.country, countrycode: a.country_code,
        lat: Number(t.lat), lon: Number(t.lon),
    });
}
function uniqueHits(list) {
    const seen = {};
    return list.filter(h => {
        if (!validCoords(h.lat, h.lon) || !h.title) return false;
        const k = h.address.toLowerCase();
        if (seen[k]) return false;
        seen[k] = true;
        return true;
    });
}

function suggest(e, q, far) {
    const text = cleanText(q, 160);
    if (text.length < 3) return { results: [] };
    // For weighting: the family's existing Home (nearby hits first) - not for travel destinations
    let bias = "";
    if (!far) try {
        const home = get(require(`${__hooks}/pinn-users.js`).familyOf(e));
        if (home) bias = "&lat=" + home.lat + "&lon=" + home.lon;
    } catch (err) { bias = ""; }
    const key = "pinnResidenceSearch:" + text.toLowerCase() + bias;
    const cached = cacheGet(key, SEARCH_TTL_MS);
    if (cached) return cached;
    let hits = [];
    let error = "";
    try {
        const res = httpGet("https://photon.komoot.io/api/?limit=8&lang=de&q=" + encodeURIComponent(text) + bias, 8);
        if (res.statusCode === 200) {
            const j = parseJson(res);
            hits = uniqueHits(((j && j.features) || []).map(fromPhoton));
        } else error = "Status " + res.statusCode;
    } catch (err) { error = err.message; }
    if (!hits.length && error) {
        // Fallback: Nominatim (only if Photon does not respond - Nominatim is not meant for search-as-you-type)
        try {
            const res = httpGet("https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=de&q=" + encodeURIComponent(text), 10);
            if (res.statusCode === 200) {
                const j = parseJson(res);
                hits = uniqueHits((Array.isArray(j) ? j : []).map(fromNominatim));
                error = "";
            }
        } catch (err) { /* stays on error */ }
    }
    if (error && !hits.length) throw new Error(srvMsg("srv.addressSearchUnavailable"));
    const data = { results: hits.slice(0, 6) };
    cacheSet(key, data);
    return data;
}

function reverse(lat, lon) {
    if (!validCoords(lat, lon)) return { results: [] };
    const la = round6(lat), lo = round6(lon);
    const key = "pinnResidenceAddress:" + la.toFixed(5) + "," + lo.toFixed(5);
    const cached = cacheGet(key, SEARCH_TTL_MS);
    if (cached) return cached;
    let hits = [];
    try {
        const res = httpGet("https://photon.komoot.io/reverse?lang=de&lat=" + la + "&lon=" + lo, 8);
        if (res.statusCode === 200) {
            const j = parseJson(res);
            hits = uniqueHits(((j && j.features) || []).map(fromPhoton));
        }
    } catch (err) { hits = []; }
    if (!hits.length || (hits[0].country === "DE" && !hits[0].state)) {
        try {
            const res = httpGet("https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=de&lat=" + la + "&lon=" + lo, 10);
            if (res.statusCode === 200) {
                const j = parseJson(res);
                if (j && j.lat) {
                    const h = fromNominatim(j);
                    if (validCoords(h.lat, h.lon)) hits = [h].concat(hits);
                }
            }
        } catch (err) { /* ignore */ }
    }
    // Keep the device's coordinates (not those of the house number found)
    hits = hits.slice(0, 1).map(h => Object.assign({}, h, { lat: la, lon: lo }));
    const data = { results: hits };
    if (hits.length) cacheSet(key, data);
    return data;
}

// ---------------------------------------------------------------------------------------------
// Weather (Open-Meteo, via the server)
// ---------------------------------------------------------------------------------------------
const DAILY_FIELDS = "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min," +
    "precipitation_probability_max,precipitation_sum,precipitation_hours,wind_speed_10m_max,wind_gusts_10m_max," +
    "wind_direction_10m_dominant,uv_index_max,sunshine_duration,sunrise,sunset";
const FORECAST_DAYS = 16;
const PAST_DAYS = 2;       // Home → Garden & plants: did it rain yesterday/the day before?
const DAY_MS = 24 * 60 * 60 * 1000;
function numAt(arr, i, digits) {
    if (!Array.isArray(arr) || arr[i] == null || !isFinite(arr[i])) return null;
    const f = Math.pow(10, digits || 0);
    return Math.round(Number(arr[i]) * f) / f;
}
function isoDay(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : ""; }
function addDays(iso, n) {
    const p = iso.split("-").map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]) + n * DAY_MS);
    return d.toISOString().slice(0, 10);
}
function daysBetween(a, b) {
    const pa = a.split("-").map(Number), pb = b.split("-").map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / DAY_MS);
}
// Today's date (Europe) - enough for the boundary between forecast and empirical values
function todayIso() { return new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10); }
// Daily values from an Open-Meteo response (daily)
function dailyRows(dly, limit) {
    const time = Array.isArray(dly && dly.time) ? dly.time : [];
    return time.slice(0, limit || time.length).map((t, i) => ({
        date: String(t),
        code: Array.isArray(dly.weather_code) && dly.weather_code[i] != null ? Number(dly.weather_code[i]) : null,
        max: numAt(dly.temperature_2m_max, i),
        min: numAt(dly.temperature_2m_min, i),
        feelsMax: numAt(dly.apparent_temperature_max, i),
        feelsMin: numAt(dly.apparent_temperature_min, i),
        rain: numAt(dly.precipitation_probability_max, i),
        mm: numAt(dly.precipitation_sum, i, 1),
        rainHours: numAt(dly.precipitation_hours, i),
        wind: numAt(dly.wind_speed_10m_max, i),
        gusts: numAt(dly.wind_gusts_10m_max, i),
        direction: numAt(dly.wind_direction_10m_dominant, i),
        uv: numAt(dly.uv_index_max, i),
        sun: Array.isArray(dly.sunshine_duration) && isFinite(dly.sunshine_duration[i]) ? Math.round(dly.sunshine_duration[i] / 360) / 10 : null,
        sunrise: Array.isArray(dly.sunrise) ? String(dly.sunrise[i] || "").slice(11, 16) : "",
        sunset: Array.isArray(dly.sunset) ? String(dly.sunset[i] || "").slice(11, 16) : "",
    }));
}
function placeOf(familyId, fallbackLat, fallbackLon) {
    const home = familyId ? get(familyId) : null;
    if (home) return { lat: home.lat, lon: home.lon, label: home.city || home.title || "Zuhause", home: true };
    if (validCoords(fallbackLat, fallbackLon)) return { lat: Number(fallbackLat), lon: Number(fallbackLon), label: "", home: false };
    return null;
}

// -> { city, home, current { temp, feels, code, uv, wind, humidity }, days [day rows], past [{ date, mm, max, min }] }
// or { noPlace: true }. Also called by the add-on "Health" (reads tage – hidden getter until stage G) and smart home.
function weather(familyId, fallbackLat, fallbackLon) {
    const pl = placeOf(familyId, fallbackLat, fallbackLon);
    if (!pl) return withFormerNames({ noPlace: true });
    // round to ~1 km: same cache for everyone, and the weather does not need to be more exact
    const rl = Math.round(pl.lat * 100) / 100, ro = Math.round(pl.lon * 100) / 100;
    const key = "pinnWeather16:" + rl + "," + ro;
    let data = cacheGet(key, WEATHER_TTL_MS);
    if (!data) {
        const url = "https://api.open-meteo.com/v1/forecast?latitude=" + rl + "&longitude=" + ro +
            "&current=temperature_2m,apparent_temperature,weather_code,uv_index,wind_speed_10m,relative_humidity_2m" +
            "&daily=" + DAILY_FIELDS + "&forecast_days=" + FORECAST_DAYS + "&past_days=" + PAST_DAYS + "&timezone=auto";
        const res = httpGet(url, 15);
        if (res.statusCode !== 200) throw new Error(srvMsg("srv.weatherUnreachable", { status: res.statusCode }));
        const j = parseJson(res) || {};
        const cur = j.current || {};
        data = {
            current: {
                temp: isFinite(cur.temperature_2m) ? Math.round(cur.temperature_2m) : null,
                feels: isFinite(cur.apparent_temperature) ? Math.round(cur.apparent_temperature) : null,
                code: isFinite(cur.weather_code) ? Number(cur.weather_code) : null,
                uv: isFinite(cur.uv_index) ? Math.round(cur.uv_index) : null,
                wind: isFinite(cur.wind_speed_10m) ? Math.round(cur.wind_speed_10m) : null,
                humidity: isFinite(cur.relative_humidity_2m) ? Math.round(cur.relative_humidity_2m) : null,
            },
            // the first PAST_DAYS rows are past days (rainfall for Garden & plants)
            days: dailyRows(j.daily || {}).slice(PAST_DAYS, PAST_DAYS + FORECAST_DAYS),
            past: dailyRows(j.daily || {}).slice(0, PAST_DAYS).map(r => ({ date: r.date, mm: r.mm, max: r.max, min: r.min })),
        };
        cacheSet(key, data);
    }
    // a copy: the cached object stays as it is
    return withFormerNames(JSON.parse(JSON.stringify(Object.assign({ city: pl.label, home: pl.home }, data))));
}

// Hourly course of a day (only on request: tap on a day in the weather view)
function weatherDay(familyId, date, lat, lon) {
    const day = isoDay(date);
    if (!day) throw new Error(srvMsg("srv.invalidDate"));
    let pl = null;
    if (validCoords(lat, lon)) pl = { lat: Number(lat), lon: Number(lon) };
    else pl = placeOf(familyId);
    if (!pl) return { noPlace: true, hours: [] };
    const today = todayIso();
    const diff = daysBetween(today, day);
    if (diff < -1 || diff > FORECAST_DAYS) return { hours: [], outOfRange: true };
    const rl = Math.round(pl.lat * 100) / 100, ro = Math.round(pl.lon * 100) / 100;
    const key = "pinnWeatherDay:" + rl + "," + ro + ":" + day;
    const cached = cacheGet(key, 30 * 60 * 1000);
    if (cached) return cached;
    const url = "https://api.open-meteo.com/v1/forecast?latitude=" + rl + "&longitude=" + ro +
        "&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,is_day" +
        "&start_date=" + day + "&end_date=" + day + "&timezone=auto";
    const res = httpGet(url, 15);
    if (res.statusCode !== 200) throw new Error(srvMsg("srv.weatherUnreachable", { status: res.statusCode }));
    const j = parseJson(res) || {};
    const h = j.hourly || {};
    const time = Array.isArray(h.time) ? h.time : [];
    const data = {
        date: day,
        hours: time.map((t, i) => ({
            h: String(t).slice(11, 13),
            temp: numAt(h.temperature_2m, i),
            feels: numAt(h.apparent_temperature, i),
            rain: numAt(h.precipitation_probability, i),
            mm: numAt(h.precipitation, i, 1),
            code: Array.isArray(h.weather_code) && h.weather_code[i] != null ? Number(h.weather_code[i]) : null,
            wind: numAt(h.wind_speed_10m, i),
            isDay: Array.isArray(h.is_day) ? !!h.is_day[i] : true,
        })),
    };
    cacheSet(key, data);
    return data;
}

// ---------------------------------------------------------------------------------------------
// Holiday weather: forecast (up to 16 days) + empirical values (average of the last three years)
// ---------------------------------------------------------------------------------------------
function shiftYear(iso, years) {
    const y = Number(iso.slice(0, 4)) + years;
    let md = iso.slice(5);
    if (md === "02-29" && !((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) md = "02-28";
    return y + "-" + md;
}
function modeOf(list) {
    const c = {};
    let best = null, n = 0;
    list.forEach(v => { if (v == null) return; c[v] = (c[v] || 0) + 1; if (c[v] > n) { n = c[v]; best = v; } });
    return best == null ? null : Number(best);
}
// typical weather code from rainfall and sunshine hours (the archive only knows measured values)
function codeFromClimate(mm, sun, max) {
    if (mm != null && mm >= 4) return (max != null && max <= 1) ? 73 : 63;
    if (mm != null && mm >= 1) return (max != null && max <= 1) ? 71 : 61;
    if (sun != null && sun >= 9) return 0;
    if (sun != null && sun >= 5) return 2;
    return 3;
}
function climateDays(lat, lon, from, to) {
    const rl = Math.round(lat * 10) / 10, ro = Math.round(lon * 10) / 10;
    const key = "pinnClimate:" + rl + "," + ro + ":" + from + ":" + to;
    const cached = cacheGet(key, 7 * DAY_MS);
    if (cached) return cached;
    const perDay = {}; // MM-DD -> { max:[], min:[], mm:[], sun:[] }
    let ok = 0;
    for (let back = 1; back <= 3; back++) {
        const a = shiftYear(from, -back), b = shiftYear(to, -back);
        try {
            const url = "https://archive-api.open-meteo.com/v1/archive?latitude=" + rl + "&longitude=" + ro +
                "&start_date=" + a + "&end_date=" + b +
                "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration&timezone=auto";
            const res = httpGet(url, 20);
            if (res.statusCode !== 200) continue;
            const j = parseJson(res) || {};
            const d = j.daily || {};
            (Array.isArray(d.time) ? d.time : []).forEach((t, i) => {
                const md = String(t).slice(5);
                const o = perDay[md] = perDay[md] || { max: [], min: [], mm: [], sun: [] };
                if (isFinite(d.temperature_2m_max[i])) o.max.push(Number(d.temperature_2m_max[i]));
                if (isFinite(d.temperature_2m_min[i])) o.min.push(Number(d.temperature_2m_min[i]));
                if (isFinite(d.precipitation_sum[i])) o.mm.push(Number(d.precipitation_sum[i]));
                if (Array.isArray(d.sunshine_duration) && isFinite(d.sunshine_duration[i])) o.sun.push(Number(d.sunshine_duration[i]) / 3600);
            });
            ok++;
        } catch (e) { /* next year */ }
    }
    if (!ok) throw new Error(srvMsg("srv.climateUnavailable"));
    const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
    const out = [];
    const n = daysBetween(from, to);
    for (let i = 0; i <= n; i++) {
        const date = addDays(from, i);
        let o = perDay[date.slice(5)];
        if (!o && date.slice(5) === "02-29") o = perDay["02-28"];
        if (!o) { out.push({ date: date, source: "climate", code: null, max: null, min: null }); continue; }
        const max = avg(o.max), min = avg(o.min), mm = avg(o.mm), sun = avg(o.sun);
        const rainShare = o.mm.length ? Math.round(o.mm.filter(v => v >= 1).length / o.mm.length * 100) : null;
        out.push({
            date: date, source: "climate",
            max: max == null ? null : Math.round(max), min: min == null ? null : Math.round(min),
            mm: mm == null ? null : Math.round(mm * 10) / 10,
            sun: sun == null ? null : Math.round(sun * 10) / 10,
            rain: rainShare, years: o.max.length,
            code: codeFromClimate(mm, sun, max),
        });
    }
    cacheSet(key, out);
    return out;
}
function seaTemps(lat, lon, from, to) {
    const rl = Math.round(lat * 100) / 100, ro = Math.round(lon * 100) / 100;
    const key = "pinnSea:" + rl + "," + ro + ":" + from + ":" + to;
    const cached = cacheGet(key, 3 * 60 * 60 * 1000);
    if (cached) return cached;
    const out = {};
    try {
        const url = "https://marine-api.open-meteo.com/v1/marine?latitude=" + rl + "&longitude=" + ro +
            "&hourly=sea_surface_temperature&start_date=" + from + "&end_date=" + to + "&timezone=auto";
        const res = httpGet(url, 12);
        if (res.statusCode === 200) {
            const j = parseJson(res) || {};
            const h = j.hourly || {};
            (Array.isArray(h.time) ? h.time : []).forEach((t, i) => {
                const v = Array.isArray(h.sea_surface_temperature) ? h.sea_surface_temperature[i] : null;
                if (v == null || !isFinite(v)) return;
                const d = String(t).slice(0, 10);
                if (out[d] == null || v > out[d]) out[d] = v;
            });
            Object.keys(out).forEach(k => { out[k] = Math.round(out[k]); });
        }
    } catch (e) { /* no sea or service not reachable */ }
    cacheSet(key, out);
    return out;
}
// Holiday weather -> { from, until, days [rows with source "forecast"|"climate" (former values "prognose"|"klima"), uncertain, water,
// years], forecastError, forecastUntil } or { …, over: true }
function tripWeather(lat, lon, fromValue, until) {
    if (!validCoords(lat, lon)) throw new Error(srvMsg("srv.destinationNoCoords"));
    const from = isoDay(fromValue), to = isoDay(until) || isoDay(fromValue);
    if (!from || !to || to < from) throw new Error(srvMsg("srv.chooseValidPeriod"));
    if (daysBetween(from, to) > 60) throw new Error(srvMsg("srv.periodTooLong"));
    const today = todayIso();
    if (to < today) return { from: from, until: to, days: [], over: true };
    const last = addDays(today, FORECAST_DAYS - 1);
    const start = from < today ? today : from;
    let days = [];
    let error = "";
    if (start <= last) {
        const fEnd = to < last ? to : last;
        const rl = Math.round(lat * 100) / 100, ro = Math.round(lon * 100) / 100;
        const key = "pinnTrip:" + rl + "," + ro + ":" + start + ":" + fEnd;
        let rows = cacheGet(key, 30 * 60 * 1000);
        if (!rows) {
            try {
                const url = "https://api.open-meteo.com/v1/forecast?latitude=" + rl + "&longitude=" + ro +
                    "&daily=" + DAILY_FIELDS + "&start_date=" + start + "&end_date=" + fEnd + "&timezone=auto";
                const res = httpGet(url, 15);
                if (res.statusCode !== 200) throw new Error("Status " + res.statusCode);
                rows = dailyRows((parseJson(res) || {}).daily || {}).map(r => Object.assign(r, { source: "forecast", uncertain: daysBetween(today, r.date) >= 7 }));
                cacheSet(key, rows);
            } catch (e) { rows = []; error = srvMsg("srv.forecastUnavailable"); }
        }
        const sea = seaTemps(lat, lon, start, fEnd);
        days = rows.map(r => (sea[r.date] != null ? Object.assign({}, r, { water: sea[r.date] }) : r));
    }
    const cStart = start > last ? start : addDays(last, 1);
    if (cStart <= to) {
        try { days = days.concat(climateDays(lat, lon, cStart, to)); }
        catch (e) { error = error || e.message; }
    }
    // rows cached by a version before 2.0.0 still say "prognose" / "klima"
    const F = require(`${__hooks}/pinn-former.js`);
    days = days.map(r => (r && F.value("weatherSource", r.source) !== r.source ? Object.assign({}, r, { source: F.value("weatherSource", r.source) }) : r));
    return { from: from, until: to, days: days, forecastError: error, forecastUntil: last };
}

// ---------------------------------------------------------------------------------------------
// School holidays (OpenHolidays API, via the server, cached per federal state and year)
// ---------------------------------------------------------------------------------------------
function nameOf(arr) {
    if (!Array.isArray(arr) || !arr.length) return "";
    const de = arr.find(n => n && String(n.language).toUpperCase() === "DE") || arr[0];
    return cleanText(de && de.text, 80);
}
// -> { state, year, schoolHolidays [{ name, from, until }], revision, old? (stale copy) }
// Cache file pb_data/pinn_holidays/DE-<state>_<year>.json { ts, schoolHolidays } (until 2.0.0 "ferien" with von/bis – still read)
function cachedHolidays(c) {
    const list = c && (Array.isArray(c.schoolHolidays) ? c.schoolHolidays : (Array.isArray(c.ferien) ? c.ferien : null));
    return list ? list.map(h => ({ name: h.name, from: h.from || h.von, until: h.until || h.bis })) : null;
}
function schoolHolidays(state, year) {
    const bl = stateCode(state);
    const y = parseInt(year, 10);
    if (!bl) return { state: "", year: y, schoolHolidays: [] };
    if (!(y >= 2000 && y <= 2100)) throw new Error(srvMsg("srv.invalidYear"));
    ensureHolidaysDir();
    const path = HOLIDAYS_DIR + "/DE-" + bl + "_" + y + ".json";
    const cached = readJsonFile(path);
    const cachedList = cachedHolidays(cached);
    const ttl = cachedList && cachedList.length ? HOLIDAYS_TTL_MS : HOLIDAYS_EMPTY_TTL_MS;
    if (cachedList && Date.now() - Number(cached.ts || 0) < ttl) {
        return { state: bl, year: y, schoolHolidays: cachedList, revision: cached.ts };
    }
    // do not retry on every call if the service is currently not responding
    const lockKey = "pinnHolidaysAttempt:" + bl + ":" + y;
    if (cacheGet(lockKey, 30 * 60 * 1000) && cached) {
        return { state: bl, year: y, schoolHolidays: cachedList || [], revision: cached.ts, old: true };
    }
    cacheSet(lockKey, true);
    try {
        const url = "https://openholidaysapi.org/SchoolHolidays?countryIsoCode=DE&languageIsoCode=DE" +
            "&subdivisionCode=DE-" + bl + "&validFrom=" + y + "-01-01&validTo=" + y + "-12-31";
        const res = httpGet(url, 15);
        if (res.statusCode !== 200) throw new Error("Status " + res.statusCode);
        const j = parseJson(res);
        const list = (Array.isArray(j) ? j : []).map(h => ({
            name: nameOf(h.name) || "Ferien",
            from: String(h.startDate || "").slice(0, 10),
            until: String(h.endDate || h.startDate || "").slice(0, 10),
        })).filter(h => /^\d{4}-\d{2}-\d{2}$/.test(h.from) && /^\d{4}-\d{2}-\d{2}$/.test(h.until) && h.until >= h.from);
        list.sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0);
        const out = { ts: Date.now(), schoolHolidays: list };
        writeJsonFile(path, out);
        return { state: bl, year: y, schoolHolidays: list, revision: out.ts };
    } catch (err) {
        console.log("[Home] School holidays " + bl + " " + y + " not loaded: " + err.message);
        if (cached) return { state: bl, year: y, schoolHolidays: cachedList || [], revision: cached.ts, old: true };
        throw new Error(srvMsg("srv.schoolHolidaysUnavailable"));
    }
}

module.exports = {
    COL, COUNTRIES, FORMER_KEYS, ensureSchema, get, optionsOf, info, save, setOptions, remove, suggest, reverse, weather, weatherDay, tripWeather, schoolHolidays, stateCode,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    LAENDER: module.exports.COUNTRIES
});
