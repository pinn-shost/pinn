// pb_hooks/pinn-location.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Add-on "location" (since pinn. 1.175.0; until 1.174 part of the core): Family -> Location (live locations, known places,
// "I'm on my way", shops with an address). Switched off (Settings → Add-ons): nothing is checked, sent or stored.
// The SOS itself is part of the core (pinn-sos.js, sos.pb.js) and works without this add-on; this module reports distress calls
// from "Traccar Client" and GPS trackers to it and gives it the current location during an SOS (sosLivePos, sosButtonPos) and the
// ways home and shops nearby for the same query (sosExtras). Map tiles and the address search are part of the core as well
// (pinn-map.js, map.pb.js).
//
// Technology (since 1.34 without a Traccar container for phones):
//  - pinn. stores the phones' positions ITSELF (pb_data/pinn_positions.json, trail of the last
//    48 hours per device in pb_data/pinn_tracks/). Two ways:
//      1. The "Traccar Client" app (iOS/Android, also in the background) sends to <pinn.>/api/pinn/ortung/osmand
//         (OsmAnd protocol, old and new app version). For the battery, one location every few minutes is enough.
//      2. pinn. itself (web app): "Share location" sends the location once and - as long as pinn.
//         is open - new locations while on the move (routes position, share).
//  - The "traccar" container is only needed for GPS trackers with a SIM card (e.g. a dog) - they send
//    directly to its ports via the GT06/H02/Watch protocol. If it is running, pinn. reads their positions via the
//    Traccar API (credentials never in the app; without an .env entry pinn. creates an account itself,
//    pb_data/pinn_traccar.json) and additionally passes phone reports on to it. If it is not running,
//    pinn. remembers that for 2 minutes and does not ask during that time (no waiting).
//  - PINN_TRACCAR=aus in the .env switches Traccar off completely.
//  - Location sharing with a duration: per device "until" (point in time, 0 = until it is ended) and "endAtHome"
//    (ends on arriving at home). The per-minute schedule ends expired shares.
//  - Map tiles (OpenStreetMap) and the address search also go through the server (core: pinn-map.js), so that the
//    app only talks to the NAS.
//  - Home: If an address is set under Settings → Home (pinn-residence.js), the place
//    "Home" exists automatically (push on arrival and departure). Its position always follows the address from
//    the settings; name, radius and push settings remain editable here (syncHome).
//
// Data per family: collection "locations" (until add-on 1.x "ortung"; locked, only via the routes in location.pb.js), field "data":
//   { devices: [{ id, memberId, name, emoji, type: 'phone'|'tracker', uniqueId, traccarId (0 = without Traccar), sharing,
//                 until (ms, 0 = no expiry), endAtHome, sharedSince, created, auto (created from "Share location") }],
//     places:    [{ id, name, emoji, lat, lon, radius, home, arrive, leave, devices: [], recipients: [],
//                // stores only (address of a shopping list, created from Lists → Edit list):
//                shop: <list ID>, address, stay (min.), tickOff, remind, donePush }],
//                // A store can have several branches (e.g. two Rewe shops): one place per branch with the
//                // same list ID. Dwell time, ticking off, reminding, push apply to all branches together.
//     onWay: { <device ID>: { since, by, sharingBefore, name } },
//     waysHome: [{ id, device, memberId, name, since, end, reason: 'arrived'|'ended'|'expired', minutes }]
//                // finished ways home (for the "arrived" notice in the app, remembered for 6 hours at most),
//     plans:   [{ task, title, lists: [], visited: { <list ID>: ms }, reminded: {}, visitor, minutes, attempts }],
//     done: [{ task, title, time, memberId, who, lists, minutes }],
//     open:    { <list ID>: number of open items } }   // from the app, for the reminder in the store
//
//   Records and requests of add-on 1.x used German keys: toNew() takes them over when reading, the former addresses answer with toFormer().
//
// Stores & planned shopping trips:
//  - The app reports its open "plan shopping" tasks together with their stores (route plans) - so the
//    schedule never has to read the large family data.
//  - If a device stays within the radius of a store (whichever
//    branch) for at least "stay" minutes (default 10), the store counts as visited. Once all stores of a plan (those with an address) are visited, the server ticks off the
//    task (pinn-tasks.js → setDone) and, if wanted, sends a push message "Enter the amount".
//    The app then shows the open amount under the bell at the top next to the family name.
//  - Reminder on arrival ("You are at Rewe - are you going shopping?") as soon as the store's list
//    has something on it or a shopping trip is planned there (switch "remind" on the store). How many items are open
//    is reported by the app with the same route (plans → open: { <list ID>: count }). If
//    several stores are nearby at the same time, one joint push message is sent.
//  - As long as the own phone is within the radius of a store, /sos (core) returns the stores under "shops" (sosExtras) -
//    the app uses them to show the shopping notice (banner) at the top with a link to the list.
//  Deliberately NOT in family_areas: the schedule runs every minute and must never have to read the large
//  family data.
//
// Way home ("I'm on my way home"):
//  - Besides the distress calls, the route /sos (core) also returns the family's ongoing ways home (sosExtras) with the current
//    location, address and distance to home (as the crow flies) as well as those finished in the last hour.
//    The app uses them to show a notice (banner) at the top and a popup with a map and call buttons.
//  - The ID of a way home is "<device ID>-<start time>", which is how the app recognises new ways home.
//
// SOS from devices (the alarm itself, the push and the popup belong to the core, pinn-sos.js):
//  - Immediately: The "Traccar Client" app sends its distress call via <pinn.>/api/pinn/ortung/osmand
//    (parameter alarm=sos). pinn. recognises it already when passing it on - even if Traccar is currently
//    not running - and hands it to the core (triggerSos -> pinn-sos.js trigger).
//  - Safety net (every minute): alarm events "sos" from Traccar (phones that send directly to
//    port 5055, GPS trackers with an SOS button). Duplicate reports are merged by the core.
//  - During an SOS the family sees the person's current location even if they
//    do not share their location otherwise (sosLivePos - they triggered the distress call themselves).
//  - SOS test of a device (admins): route /sos-test -> pinn-sos.js addTest (push and popup only for me).
//  Until pinn. 1.174 the distress calls were stored here (field sos) - the core takes running ones over once.
//
// Gentle on resources:
//  - Positions are requested from Traccar at most every 5 seconds (for all families together).
//  - The per-minute schedule only asks Traccar if any family has places or "on the move".
//  - Place events only for new positions (timestamp remembered in pb_data/pinn_location_state.json).
//
// No duplicate reports:
//  - Lock per family (withLock) when reading-changing-saving; the schedule saves its
//    changes on the current state (saveCronCfg) instead of the state from the start of the run.
//  - A schedule run never runs twice at the same time (CRON_LOCK).
//  - Arrive/leave: leaving only for a position that is surely outside; the same report
//    again no earlier than PUSH_PAUSE_MS; after the way-home arrival no second "arrived" report.

const COL = "locations";
const COL_FORMER = "ortung"; // until add-on 1.x
const USERS = "profiles";
const STATUS_FILE = "/pb_data/pinn_location_state.json"; // state of the per-minute schedule
const CREDENTIALS_FILE = "/pb_data/pinn_traccar.json";
const POS_FILE = "/pb_data/pinn_positions.json";   // latest position per device ID (stored by ourselves)
const TRACK_DIR = "/pb_data/pinn_tracks";            // history per device (for the "trail" on the map)
const TRACK_DIR_FORMER = "/pb_data/pinn_spuren";
// Files of add-on 1.x: taken over on the first access (pinn-datafiles.js)
const FORMER_FILES = { [STATUS_FILE]: "/pb_data/pinn_ortung_status.json", [POS_FILE]: "/pb_data/pinn_positionen.json" };
const TRACK_MAX_MS = 48 * 60 * 60 * 1000;
const TRACK_MAX_POINTS = 1500;
const TRACCAR_PAUSE_MS = 2 * 60 * 1000;               // Traccar not reachable -> do not ask again for this long
const SHARE_MAX_MIN = 7 * 24 * 60;                 // longest selectable share (minutes)
const UA = "pinn-family-app/2.0 (self-hosted)";
const POS_TTL_MS = 5000;
const LIVE_MS = 15 * 60 * 1000;          // for this long a location counts as "live"
const EVENT_MAX_AGE_MS = 30 * 60 * 1000; // older positions do not trigger place events
const ON_WAY_MAX_MS = 8 * 60 * 60 * 1000;
const MAX_DEVICES = 30;
const MAX_PLACES = 60;
const MAX_PLANS = 40;
const MAX_BRANCHES = 10;                     // addresses per store (shopping list)
const DONE_MAX_MS = 4 * 24 * 60 * 60 * 1000;
const STAY_POS_MAX_MS = 20 * 60 * 1000; // for this long the last position in the store still counts as "there"
const SOS_EVENT_MAX_MS = 15 * 60 * 1000;  // older Traccar events no longer trigger anything
const PUSH_PAUSE_MS = 10 * 60 * 1000;        // the same arrival/departure by push again no earlier than this
const JUMP_MS = 5 * 60 * 1000;             // "left" so shortly after arriving = GPS jump, no push
const CRON_LOCK = "pinnLocationCronRuns";
const CRON_LOCK_MS = 5 * 60 * 1000;          // if a run hangs for longer, the next one may start anyway
const WAY_HOME_SHOW_MS = 60 * 60 * 1000;     // the app keeps showing finished ways home for this long
const WAY_HOME_KEEP_MS = 6 * 60 * 60 * 1000;
const SHOP_PUSH_PAUSE_MS = 45 * 60 * 1000;   // "Are you going shopping?" per store again no earlier than this
const SHOP_HERE_MAX_MS = 60 * 60 * 1000;     // for this long the last position in the store counts for the notice at the top
const MAX_OPEN = 80;                         // lists in "open"
const PLACE_EMOJIS = ["🏠", "🏫", "🏢", "🌳", "🐕", "🏥", "🛒", "⚽", "👵", "🏊", "🎵", "⛪", "🚉", "📍"];

// ---------------------------------------------------------------------------------------------
// Data and requests of add-on 1.x (German keys)
// ---------------------------------------------------------------------------------------------
const KEYS = {
    geraete: "devices", orte: "places", unterwegs: "onWay", heimwege: "waysHome", plaene: "plans", erledigt: "done", offen: "open",
    teilen: "sharing", bis: "until", endeZuhause: "endAtHome", geteiltSeit: "sharedSince", erstellt: "created", zuhause: "home", ankunft: "arrive",
    verlassen: "leave", empfaenger: "recipients", laden: "shop", laeden: "shops", adresse: "address", verweil: "stay", abhaken: "tickOff",
    erinnern: "remind", erledigtPush: "donePush", seit: "since", von: "by", vonMitglied: "byMember", vonName: "byName", teilenVorher: "sharingBefore",
    seitVorher: "sinceBefore", geraet: "device", ende: "end", grund: "reason", minuten: "minutes", aufgabe: "task", titel: "title",
    listen: "lists", besucht: "visited", erinnert: "reminded", besucher: "visitor", versuche: "attempts", zeit: "time", wer: "who",
    einmal: "once", nurEinmal: "onceOnly", genau: "accuracy", tempo: "speed", kurs: "course", akku: "battery", laedt: "charging",
    quelle: "source", ort: "place", typ: "type", verbunden: "connected", fehler: "problem", ichMitglied: "myMember", jetzt: "now",
    zuletzt: "lastReport", punkte: "points", meldungen: "reports", felder: "fields", dauerhaft: "permanent", neu: "isNew", filialen: "branches",
    an: "on", anName: "toName", anMich: "toMe", meine: "mine", antwort: "answer", anfragen: "requests", schon: "already",
    stunden: "hours", aktiv: "active", aktuell: "current", entfernung: "distance", treffer: "results", aus: "off",
};
const KEYS_FORMER = (() => { const o = {}; Object.keys(KEYS).forEach(k => { if (!o[KEYS[k]]) o[KEYS[k]] = k; }); return o; })();
const VALUES = {
    type: { handy: "phone" },
    reason: { angekommen: "arrived", beendet: "ended", abgelaufen: "expired" },
    source: { einmal: "once" },
    traccar: { an: "on", aus: "off", weg: "away" },
};
// Objects whose keys are IDs of devices or lists, not names
const BY_ID = { onWay: "", open: "list", visited: "list", reminded: "list" };
function listIdNew(id) {
    try { return require(`${__hooks}/pinn-vocab.js`).value("shoppingList", String(id)); } catch (e) { return id; }
}
function convert(v, keys, values, back) {
    if (Array.isArray(v)) return v.map(x => convert(x, keys, values, back));
    if (!v || typeof v !== "object") return v;
    const out = {};
    Object.keys(v).forEach(k => {
        const n = Object.prototype.hasOwnProperty.call(keys, k) ? keys[k] : k;
        if (n !== k && Object.prototype.hasOwnProperty.call(v, n)) return; // both spellings: the new one counts
        const en = back ? k : n;
        let x = v[k];
        if (Object.prototype.hasOwnProperty.call(BY_ID, en) && x && typeof x === "object" && !Array.isArray(x)) {
            const map = {};
            Object.keys(x).forEach(id => { map[!back && BY_ID[en] === "list" ? listIdNew(id) : id] = convert(x[id], keys, values, back); });
            x = map;
        } else if (typeof x === "string") {
            if (!back && en === "shop") x = listIdNew(x);
            else if (values[en] && Object.prototype.hasOwnProperty.call(values[en], x)) x = values[en][x];
        } else if (!back && en === "lists" && Array.isArray(x)) x = x.map(id => typeof id === "string" ? listIdNew(id) : id);
        else x = convert(x, keys, values, back);
        out[n] = x;
    });
    return out;
}
function toNew(v) { return convert(v, KEYS, VALUES, false); }
function toFormer(v) {
    const values = {};
    Object.keys(VALUES).forEach(f => { values[f] = {}; Object.keys(VALUES[f]).forEach(k => { values[f][VALUES[f][k]] = k; }); });
    return convert(v, KEYS_FORMER, values, true);
}
// Contents of the data files of add-on 1.x: positions by device ID, state of the schedule by "seit|…", "ank|…", "weg|…"
function fileToNew(path, o) {
    const out = {};
    if (path === STATUS_FILE) Object.keys(o).forEach(k => { out[k.replace(/^seit\|/, "since|").replace(/^ank\|/, "arr|").replace(/^weg\|/, "left|")] = o[k]; });
    else Object.keys(o).forEach(k => { out[k] = toNew(o[k]); });
    return out;
}
// Error with a code: the app shows the text of the code in its language, otherwise the English text
function fail(code, text) { const e = new Error(text); e.code = code; return e; }

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function env(name) {
    try { return String($os.getenv(name) || "").trim(); } catch (e) { return ""; }
}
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
    if (FORMER_FILES[path]) return require(`${__hooks}/pinn-datafiles.js`).readJson(path, FORMER_FILES[path], o => fileToNew(path, o));
    try {
        const o = JSON.parse(readText(path));
        return (o && typeof o === "object") ? o : null;
    } catch (e) { return null; }
}
function writeJsonFile(path, obj) {
    try { $os.writeFile(path, JSON.stringify(obj), 420); } catch (e) { console.log("[Location] " + path + " could not be written: " + e.message); }
}
function base64Encode(input) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    // encode as UTF-8 so that umlauts in the password work too
    const src = String(input);
    let utf = "";
    for (let i = 0; i < src.length; i++) {
        let c = src.charCodeAt(i);
        if (c >= 0xD800 && c <= 0xDBFF && i + 1 < src.length) { c = 0x10000 + ((c - 0xD800) << 10) + (src.charCodeAt(++i) - 0xDC00); }
        if (c < 0x80) utf += String.fromCharCode(c);
        else if (c < 0x800) utf += String.fromCharCode(0xC0 | (c >> 6), 0x80 | (c & 63));
        else if (c < 0x10000) utf += String.fromCharCode(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        else utf += String.fromCharCode(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    let out = "";
    for (let i = 0; i < utf.length; i += 3) {
        const a = utf.charCodeAt(i), b = utf.charCodeAt(i + 1), c = utf.charCodeAt(i + 2);
        const n = (a << 16) | ((isNaN(b) ? 0 : b) << 8) | (isNaN(c) ? 0 : c);
        out += chars.charAt((n >> 18) & 63) + chars.charAt((n >> 12) & 63) +
            (isNaN(b) ? "=" : chars.charAt((n >> 6) & 63)) +
            (isNaN(c) ? "=" : chars.charAt(n & 63));
    }
    return out;
}
function cleanText(v, max) { return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max || 80); }
function cleanId(v) { const s = String(v || ""); return /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : ""; }
function newId() { return $security.randomStringWithAlphabet(12, "abcdefghijklmnopqrstuvwxyz0123456789"); }
function num(v, min, max, def) {
    const n = Number(v);
    if (!isFinite(n)) return def;
    return Math.min(max, Math.max(min, n));
}
function distM(lat1, lon1, lat2, lon2) {
    const R = 6371000, toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad, dLon = (lon2 - lon1) * toRad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function homeOf(familyId) {
    if (!familyId) return null;
    try { return require(`${__hooks}/pinn-residence.js`).get(familyId); } catch (e) { return null; }
}
function memberOf(e) {
    try { return e.auth ? e.auth.getString("member") : ""; } catch (err) { return ""; }
}
// Add-on switched on? (Settings → Add-ons) - switched off, nothing is checked, sent or stored
function isOn() {
    try { return require(`${__hooks}/pinn-addons.js`).isOn("location"); } catch (e) { return true; }
}

// ---------------------------------------------------------------------------------------------
// Collection "locations" (one record per family)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) return true;
    // the collection "ortung" of an installation from before 2.0.0 gets its English name first (pinn-addons.js, manifest "former")
    try { if (findCol(COL_FORMER) && require(`${__hooks}/pinn-addons.js`).adoptFormerData("location") && findCol(COL)) return true; } catch (err) { console.log("[Location] Renaming the former collection failed: " + err.message); }
    if (findCol(COL_FORMER)) { console.log("[Location] The collection \"" + COL_FORMER + "\" still has its former name - set up again after the next update of the add-on."); return false; }
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "family", type: "text", max: 40, required: true },
                { name: "data", type: "text", max: 500000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_locations_family` ON `" + COL + "` (`family`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Location] Collection \"" + COL + "\" created.");
        return true;
    } catch (err) {
        console.log("[Location] Could not create the collection: " + err.message);
        return false;
    }
}

// May other add-ons use the location of a person? (since 2.1.0)
function use() { return require(`${__hooks}/pinn-location-use.js`); }
function emptyCfg() { return { devices: [], places: [], onWay: {}, waysHome: [], plans: [], done: [], open: {}, addonUse: [] }; }
// Open items per shopping list (from the app)
function cleanOpen(v) {
    const out = {};
    if (!v || typeof v !== "object" || Array.isArray(v)) return out;
    Object.keys(v).slice(0, MAX_OPEN).forEach(k => {
        const id = cleanId(k);
        const n = Math.round(Number(v[k]));
        if (id && isFinite(n) && n > 0) out[id] = Math.min(n, 999);
    });
    return out;
}
function normalizeCfg(c) {
    const out = emptyCfg();
    if (!c || typeof c !== "object") return out;
    if (Array.isArray(c.devices)) out.devices = c.devices.filter(g => g && g.id && g.uniqueId);
    if (Array.isArray(c.places)) out.places = c.places.filter(o => o && o.id && isFinite(o.lat) && isFinite(o.lon));
    if (c.onWay && typeof c.onWay === "object") out.onWay = c.onWay;
    if (Array.isArray(c.waysHome)) {
        const limit = Date.now() - WAY_HOME_KEEP_MS;
        out.waysHome = c.waysHome.filter(h => h && h.id && h.device && Number(h.end || 0) > limit).slice(-20);
    }
    if (Array.isArray(c.plans)) out.plans = c.plans.filter(p => p && p.task && Array.isArray(p.lists)).slice(0, MAX_PLANS);
    if (Array.isArray(c.done)) {
        const limit = Date.now() - DONE_MAX_MS;
        out.done = c.done.filter(x => x && x.task && Number(x.time || 0) > limit).slice(-30);
    }
    out.open = cleanOpen(c.open);
    out.addonUse = use().clean(c.addonUse);
    return out;
}
function loadRec(familyId) {
    try { return $app.findFirstRecordByFilter(COL, "family = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
function loadCfg(familyId) {
    const rec = loadRec(familyId);
    if (!rec) return emptyCfg();
    try { return normalizeCfg(toNew(JSON.parse(rec.getString("data") || "{}"))); } catch (e) { return emptyCfg(); }
}
function saveCfg(familyId, cfg) {
    if (!ensureSchema()) throw fail("no_collection", "The data of the add-on is not set up yet - please try again in a minute.");
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("family", String(familyId));
    }
    rec.set("data", JSON.stringify(normalizeCfg(cfg)));
    $app.save(rec);
}
function allCfgs() {
    let recs = [];
    try { recs = $app.findAllRecords(COL); } catch (e) { recs = []; }
    return recs.map(r => {
        let cfg = emptyCfg();
        try { cfg = normalizeCfg(toNew(JSON.parse(r.getString("data") || "{}"))); } catch (e) { /* ignore */ }
        return { familyId: r.getString("family"), cfg: cfg };
    });
}

// Lock per family for read-change-save. Passing on the phone reports (SOS), the
// per-minute schedule and clicks in the app run concurrently in separate environments - without a lock
// the slower one overwrites the other's change, or both create the same distress call.
// $app.store() is shared by all environments.
function lockKey(familyId) { return "pinnLocationLock:" + familyId; }
function withLock(key, fn) {
    let store = null;
    try { store = $app.store(); } catch (e) { store = null; }
    if (store) {
        const until = Date.now() + 8000;
        for (;;) {
            let t = 0;
            try { t = Number(store.get(key) || 0); } catch (e) { t = 0; }
            if (!t || Date.now() - t > 15000 || Date.now() > until) break;
            try { sleep(80); } catch (e) { break; }
        }
        try { store.set(key, Date.now()); } catch (e) { /* continue without lock */ }
    }
    try {
        return fn();
    } finally {
        if (store) { try { store.remove(key); } catch (e) { /* ignore */ } }
    }
}

// ---------------------------------------------------------------------------------------------
// Take over Home from the settings (pinn-residence.js) as a place
// ---------------------------------------------------------------------------------------------
// Name of a new place "Home" in the language of the family (it can be renamed in the app)
function homeName(familyId) {
    try { const P = require(`${__hooks}/pinn-pushtext.js`); return P.tk(P.langOfFamily(familyId), "push.word.home", {}, false) || "Home"; } catch (e) { return "Home"; }
}
function applyHome(cfg, home, familyId) {
    if (!home || !isFinite(home.lat) || !isFinite(home.lon)) return { changed: false, moved: false, id: "" };
    const lat = Math.round(Number(home.lat) * 1e6) / 1e6, lon = Math.round(Number(home.lon) * 1e6) / 1e6;
    let p = cfg.places.find(o => o.home);
    let changed = false, moved = false;
    if (!p) {
        if (cfg.places.length >= MAX_PLACES) return { changed: false, moved: false, id: "" };
        p = { id: newId(), name: homeName(familyId), emoji: "🏠", lat: lat, lon: lon, radius: 150, home: true, arrive: true, leave: true, devices: [], recipients: [] };
        cfg.places.unshift(p);
        changed = true;
    } else if (Number(p.lat) !== lat || Number(p.lon) !== lon) {
        p.lat = lat; p.lon = lon;
        changed = true; moved = true;
    }
    cfg.places.forEach(o => { if (o !== p && o.home) { o.home = false; changed = true; } });
    return { changed: changed, moved: moved, id: p.id };
}
// Remembers "inside/outside" per place - start over after moving (otherwise a false "left" alarm)
function clearPlaceState(placeId) {
    if (!placeId) return;
    const st = readJsonFile(STATUS_FILE);
    if (!st) return;
    let changed = false;
    Object.keys(st).forEach(k => {
        if (k.indexOf("in|") === 0 && k.slice(-(placeId.length + 1)) === "|" + placeId) { delete st[k]; changed = true; }
    });
    if (changed) writeJsonFile(STATUS_FILE, st);
}
// Called by pinn-residence.js after the address has been saved
function syncHome(familyId, home) {
    if (!familyId || !home) return false;
    const cfg = loadCfg(familyId);
    const r = applyHome(cfg, home, familyId);
    if (!r.changed) return false;
    saveCfg(familyId, cfg);
    if (r.moved) clearPlaceState(r.id);
    return true;
}

// ---------------------------------------------------------------------------------------------
// Traccar
// ---------------------------------------------------------------------------------------------
const TRACCAR_AWAY = "Traccar cannot be reached (is the container \"traccar\" running?).";
function traccarUrl() { return (env("PINN_TRACCAR_URL") || "http://traccar:8082").replace(/\/+$/, ""); }
// Traccar is optional: off via .env (PINN_TRACCAR=aus) or currently not reachable (then a 2 min pause)
function traccarDisabled() { return /^(aus|off|0|nein|false)$/i.test(env("PINN_TRACCAR")); }
function traccarOn() {
    if (traccarDisabled()) return false;
    try { const t = Number($app.store().get("pinnTraccarPause") || 0); if (t && Date.now() - t < TRACCAR_PAUSE_MS) return false; } catch (e) { /* ignore */ }
    return true;
}
function traccarGone() { try { $app.store().set("pinnTraccarPause", Date.now()); } catch (e) { /* ignore */ } }
function traccarBack() { try { $app.store().remove("pinnTraccarPause"); } catch (e) { /* ignore */ } }
function traccarPaused() {
    try { const t = Number($app.store().get("pinnTraccarPause") || 0); return !!t && Date.now() - t < TRACCAR_PAUSE_MS; } catch (e) { return false; }
}
function osmandUrl() { return (env("PINN_TRACCAR_OSMAND_URL") || "http://traccar:5055").replace(/\/+$/, ""); }

function credentials() {
    const email = env("PINN_TRACCAR_EMAIL"), pw = env("PINN_TRACCAR_PASSWORT");
    if (email && pw) return { email: email, password: pw, fromEnv: true };
    let z = readJsonFile(CREDENTIALS_FILE);
    if (z && !z.password && z.passwort) z = { email: z.email, password: z.passwort, created: !!z.angelegt || !!z.created }; // written by add-on 1.x
    if (!z || !z.email || !z.password) {
        z = { email: "pinn@pinn.local", password: $security.randomString(28), created: false };
        writeJsonFile(CREDENTIALS_FILE, z);
    }
    return { email: z.email, password: z.password, fromEnv: false, created: !!z.created };
}

function rawApi(method, path, body, auth) {
    const headers = { "Accept": "application/json" };
    if (auth !== false) {
        const z = credentials();
        headers["Authorization"] = "Basic " + base64Encode(z.email + ":" + z.password);
    }
    let b = "";
    if (body !== undefined && body !== null) { headers["Content-Type"] = "application/json"; b = JSON.stringify(body); }
    return $http.send({ url: traccarUrl() + path, method: method, headers: headers, body: b, timeout: 12 });
}

// Create the first account in Traccar. Traccar makes the first account an administrator itself -
// the "administrator" field must NOT be sent without signing in, otherwise Traccar rejects
// the creation with "Administrator access required".
function ensureTraccarUser() {
    const z = credentials();
    if (z.fromEnv) throw fail("traccar_login", "Traccar refuses the sign-in - check PINN_TRACCAR_EMAIL / PINN_TRACCAR_PASSWORT in the .env.");
    let res;
    try {
        res = rawApi("POST", "/api/users", { name: "pinn.", email: z.email, password: z.password }, false);
    } catch (e) {
        throw fail("traccar_away", TRACCAR_AWAY);
    }
    if (res.statusCode === 0) throw fail("traccar_away", TRACCAR_AWAY);
    if (res.statusCode >= 200 && res.statusCode < 300) {
        writeJsonFile(CREDENTIALS_FILE, { email: z.email, password: z.password, created: true });
        console.log("[Location] Traccar account for pinn. created.");
        return true;
    }
    const t = bodyText(res);
    console.log("[Location] Traccar account not created (status " + res.statusCode + "): " + t.slice(0, 300));
    // An account with this e-mail already exists (e.g. pinn_traccar.json deleted) -> generate a new identifier
    // so that the next attempt does not fail again because of the duplicate e-mail
    if (/duplicate|unique|exists|constraint/i.test(t)) {
        writeJsonFile(CREDENTIALS_FILE, { email: "pinn-" + $security.randomString(6).toLowerCase() + "@pinn.local", password: $security.randomString(28), created: false });
        throw fail("traccar_again", "The Traccar account for pinn. already existed - please try again.");
    }
    if (/registration/i.test(t)) {
        throw fail("traccar_other", "Traccar already has another account. Please enter its login as PINN_TRACCAR_EMAIL and PINN_TRACCAR_PASSWORT in the .env.");
    }
    throw fail("traccar_refused", "Traccar refused the account for pinn.: " + (t.slice(0, 200) || ("status " + res.statusCode)));
}

function api(method, path, body) {
    if (!traccarOn()) throw (traccarDisabled() ? fail("traccar_off", "Traccar is switched off (PINN_TRACCAR=aus).") : fail("traccar_away", TRACCAR_AWAY));
    let res;
    try { res = rawApi(method, path, body); } catch (e) { traccarGone(); throw fail("traccar_away", TRACCAR_AWAY); }
    if (res.statusCode === 401) {
        ensureTraccarUser();
        res = rawApi(method, path, body);
    }
    if (res.statusCode === 0) { traccarGone(); throw fail("traccar_away", TRACCAR_AWAY); }
    traccarBack();
    if (res.statusCode >= 400) {
        const t = bodyText(res).slice(0, 200);
        const err = fail("traccar_error", "Traccar: " + (t || ("status " + res.statusCode)));
        err.status = res.statusCode;
        throw err;
    }
    return parseJson(res);
}

// ---------------------------------------------------------------------------------------------
// Own position store (phones: "Traccar Client" app or pinn. itself) - without a Traccar container
// ---------------------------------------------------------------------------------------------
function uidKey(uid) { return String(uid == null ? "" : uid).replace(/\s+/g, "").toLowerCase().slice(0, 64); }
function trackPath(uid) {
    require(`${__hooks}/pinn-datafiles.js`).adoptDir(TRACK_DIR, TRACK_DIR_FORMER);
    return TRACK_DIR + "/" + uidKey(uid).replace(/[^a-z0-9._-]/g, "_") + ".json";
}
function ownPositions() {
    try {
        const c = $app.store().get("pinnOwnPos");
        if (c && c.map) return c.map;
    } catch (e) { /* continue */ }
    const map = readJsonFile(POS_FILE) || {};
    try { $app.store().set("pinnOwnPos", { map: map }); } catch (e) { /* ignore */ }
    return map;
}
// Stores a position (only if it is newer than the stored one) and appends it to the trail.
// p: { lat, lon, time, accuracy, speed, course, battery, charging }, source: "app" | "pinn"
// withTrail = false: only remember the latest position (e.g. when the person is currently not sharing - for SOS),
// but do not record a history.
// Returns the checked position (also a late-delivered one that only goes into the trail) or null if it is not usable.
function saveOwnPosition(uid, p, source, withTrail) {
    const key = uidKey(uid);
    if (!key || !p || !isFinite(p.lat) || !isFinite(p.lon) || (p.lat === 0 && p.lon === 0)) return null;
    if (Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return null;
    const now = Date.now();
    let time = Number(p.time || 0);
    if (!time || time > now + 60 * 1000) time = now; // The phone's clock is ahead -> use the arrival time
    const fin = (v) => v !== null && v !== undefined && v !== "" && isFinite(Number(v));
    const row = {
        lat: Math.round(Number(p.lat) * 1e6) / 1e6, lon: Math.round(Number(p.lon) * 1e6) / 1e6, time: time, server: now,
        accuracy: fin(p.accuracy) && Number(p.accuracy) > 0 ? Math.round(Number(p.accuracy)) : null,
        speed: fin(p.speed) && Number(p.speed) >= 0 ? Math.round(Number(p.speed)) : null,
        course: fin(p.course) && Number(p.course) >= 0 ? Math.round(Number(p.course)) : null,
        battery: fin(p.battery) && Number(p.battery) >= 0 && Number(p.battery) <= 100 ? Math.round(Number(p.battery)) : null,
        charging: !!p.charging, source: source || "app",
    };
    withLock("pinnLocationPosFile", () => {
        const map = readJsonFile(POS_FILE) || {};
        const prev = map[key];
        if (prev && Number(prev.time || 0) > row.time) return; // older, late-delivered report: only into the trail
        if (prev && row.battery === null && prev.battery !== null && now - Number(prev.server || 0) < 30 * 60 * 1000) { row.battery = prev.battery; row.charging = prev.charging; }
        map[key] = row;
        writeJsonFile(POS_FILE, map);
        try { $app.store().set("pinnOwnPos", { map: map }); } catch (e) { /* ignore */ }
    });
    // Trail (also late-delivered points - Traccar Client buffers without network)
    if (withTrail !== false && !(row.accuracy !== null && row.accuracy > 300)) {
        try {
            withLock("pinnLocationTrack:" + key, () => {
                const path = trackPath(key);
                let pts = [];
                try { pts = JSON.parse(readText(path) || "[]"); } catch (e) { pts = []; }
                if (!Array.isArray(pts)) pts = [];
                const limit = now - TRACK_MAX_MS;
                const pt = [Math.round(row.lat * 1e5) / 1e5, Math.round(row.lon * 1e5) / 1e5, row.time];
                if (!pts.some(x => x[2] === pt[2])) pts.push(pt);
                pts = pts.filter(x => Array.isArray(x) && Number(x[2]) > limit).sort((a, b) => a[2] - b[2]);
                if (pts.length > TRACK_MAX_POINTS) pts = pts.slice(-TRACK_MAX_POINTS);
                try { $os.mkdirAll(TRACK_DIR, 493); } catch (e) { /* ignore */ }
                writeJsonFile(path, pts);
            });
        } catch (e) { console.log("[Location] Trail could not be saved: " + e.message); }
    }
    try { $app.store().remove("pinnLocationPos"); } catch (e) { /* ignore */ }
    return row;
}
function deleteOwnPosition(uid) {
    const key = uidKey(uid);
    if (!key) return;
    withLock("pinnLocationPosFile", () => {
        const map = readJsonFile(POS_FILE) || {};
        if (!map[key]) return;
        delete map[key];
        writeJsonFile(POS_FILE, map);
        try { $app.store().set("pinnOwnPos", { map: map }); } catch (e) { /* ignore */ }
    });
    try { $os.remove(trackPath(key)); } catch (e) { /* there were none */ }
    try { $app.store().remove("pinnLocationPos"); } catch (e) { /* ignore */ }
}
function ownTrack(uid, from) {
    let pts = [];
    try { pts = JSON.parse(readText(trackPath(uid)) || "[]"); } catch (e) { pts = []; }
    return (Array.isArray(pts) ? pts : []).filter(x => Array.isArray(x) && Number(x[2]) >= from);
}

// Latest positions of all devices (for all families together, cached for 5 seconds):
// own ones (phones, field uid) and - if Traccar is running - those from Traccar (GPS trackers, field traccarId)
function positionsAll(fresh) {
    const store = $app.store();
    if (!fresh) {
        try {
            const c = store.get("pinnLocationPos");
            if (c && Date.now() - c.ts < POS_TTL_MS) return c.list;
        } catch (e) { /* continue */ }
    }
    const own = ownPositions();
    const out = Object.keys(own).map(k => {
        const p = own[k] || {};
        return {
            uid: k, traccarId: 0, lat: Number(p.lat), lon: Number(p.lon), time: Number(p.time || 0), server: Number(p.server || 0),
            accuracy: p.accuracy, speed: p.speed, course: p.course, battery: p.battery, charging: !!p.charging, alarm: "", source: p.source || "app",
        };
    }).filter(p => isFinite(p.lat) && isFinite(p.lon));
    if (traccarOn()) {
        let list = [];
        try { list = api("GET", "/api/positions") || []; } catch (e) { list = []; }
        (Array.isArray(list) ? list : []).forEach(p => {
            const a = p.attributes || {};
            let battery = null;
            if (isFinite(a.batteryLevel)) battery = Math.round(Number(a.batteryLevel));
            else if (isFinite(a.battery) && Number(a.battery) <= 100 && Number(a.battery) > 5) battery = Math.round(Number(a.battery));
            const row = {
                uid: "", traccarId: p.deviceId,
                lat: Number(p.latitude), lon: Number(p.longitude),
                time: Date.parse(p.fixTime || p.deviceTime || p.serverTime) || 0,
                server: Date.parse(p.serverTime || "") || 0, // Arrival at Traccar (the GPS time can be old)
                accuracy: isFinite(p.accuracy) ? Math.round(Number(p.accuracy)) : null,
                speed: isFinite(p.speed) ? Math.round(Number(p.speed) * 1.852) : null, // knots -> km/h
                course: isFinite(p.course) ? Math.round(Number(p.course)) : null,
                battery: battery,
                charging: !!a.charge,
                alarm: a.alarm ? String(a.alarm) : "",
                source: "traccar",
            };
            if (isFinite(row.lat) && isFinite(row.lon) && !(row.lat === 0 && row.lon === 0)) out.push(row);
        });
    }
    try { store.set("pinnLocationPos", { ts: Date.now(), list: out }); } catch (e) { /* ignore */ }
    return out;
}
// Latest position of a device - own (via the device ID) or from Traccar, whichever is newer
function posOf(positions, g) {
    if (!g || !Array.isArray(positions)) return null;
    const key = uidKey(g.uniqueId);
    let best = null;
    positions.forEach(p => {
        const hit = (p.uid && key && p.uid === key) || (!p.uid && g.traccarId && p.traccarId === g.traccarId);
        if (hit && (!best || Number(p.time || 0) > Number(best.time || 0))) best = p;
    });
    return best;
}

// ---------------------------------------------------------------------------------------------
// For other add-ons (since 2.0.1, pinn. 2.7.1; since 2.1.0 only with the consent of the person, pinn. 2.8.0): the core asks these
// functions for api.location() of pinn-addonapi.js and passes a new position on to them (pinn-addons.js#positionSaved). Who may have
// what is decided in pinn-location-use.js. The device ID is never passed on - it is the only secret of the phone reports.
// ---------------------------------------------------------------------------------------------
function addonPosition(p, source) {
    const v = (x) => x === undefined || x === null ? null : x;
    return { lat: p.lat, lon: p.lon, time: Number(p.time || 0), accuracy: v(p.accuracy), speed: v(p.speed), course: v(p.course), battery: v(p.battery), charging: !!p.charging, source: source || p.source || "app" };
}
function addonDevice(g) { return { id: String(g.id), memberId: String(g.memberId || ""), name: String(g.name || ""), type: g.type === "tracker" ? "tracker" : "phone" }; }
// addonId: the add-on that asks. Without it (pinn. before 2.8.0) nobody has agreed: no positions.
function addonDevices(familyId, addonId) {
    const cfg = loadCfg(familyId);
    const info = addonId ? use().infoOf(addonId) : null;
    const folk = info && cfg.devices.length ? use().people(familyId) : null;
    let positions = [];
    if (cfg.devices.length) { try { positions = positionsAll(false); } catch (e) { positions = []; } }
    const now = Date.now();
    return cfg.devices.map(g => {
        const right = folk ? use().may(cfg, g, folk, info) : { ok: false, unshared: false };
        const out = Object.assign(addonDevice(g), { allowed: right.ok, sharing: right.ok && g.sharing !== false, position: null, placeId: "" });
        if (!right.ok) return out;
        if (out.sharing || right.unshared) {
            const p = posOf(positions, g);
            if (p) out.position = addonPosition(p);
        } else if (g.once && Number(g.once.until || 0) > now && isFinite(g.once.lat)) {
            // "Send once": visible for the family until it expires
            out.position = addonPosition({ lat: Number(g.once.lat), lon: Number(g.once.lon), time: g.once.time, accuracy: g.once.accuracy }, "once");
        }
        if (out.position) out.placeId = placeAt(cfg, out.position);
        return out;
    });
}
function addonPlaces(familyId) {
    return loadCfg(familyId).places.map(o => ({ id: String(o.id), name: String(o.name || ""), emoji: String(o.emoji || ""), lat: Number(o.lat), lon: Number(o.lon), radius: Number(o.radius || 100), home: !!o.home, shop: String(o.shop || "") }));
}
function tellAddons(familyId, uid, row) {
    if (!row) return;
    try {
        const addons = require(`${__hooks}/pinn-addons.js`);
        if (!addons.LOCATION_CONSENT) return; // pinn. before 2.8.0 would pass it on without asking
        const list = use().addons();
        if (!list || !list.length) return;
        const cfg = loadCfg(familyId);
        if (!cfg.addonUse.length) return;
        const g = cfg.devices.find(x => uidKey(x.uniqueId) === uidKey(uid));
        if (!g) return;
        const folk = use().people(familyId), shared = g.sharing !== false;
        const ids = list.filter(a => { const r = use().may(cfg, g, folk, a); return r.ok && (shared || r.unshared); }).map(a => a.id);
        if (!ids.length) return;
        const d = addonDevice(g);
        addons.positionSaved(Object.assign({ familyId: String(familyId), deviceId: d.id, memberId: d.memberId, name: d.name, type: d.type, sharing: shared }, addonPosition(row)), ids);
    } catch (e) { console.log("[Location] Telling other add-ons: " + e.message); }
}

function traccarDeviceByUnique(uniqueId) {
    const list = api("GET", "/api/devices?uniqueId=" + encodeURIComponent(uniqueId)) || [];
    return (Array.isArray(list) ? list : []).find(d => String(d.uniqueId) === String(uniqueId)) || null;
}
function createTraccarDevice(name, uniqueId) {
    const existing = (() => { try { return traccarDeviceByUnique(uniqueId); } catch (e) { return null; } })();
    if (existing) return existing.id;
    const d = api("POST", "/api/devices", { name: name, uniqueId: uniqueId });
    if (!d || !d.id) throw fail("traccar_error", "Traccar did not create the device.");
    return d.id;
}
function deleteTraccarDevice(traccarId) {
    if (!traccarId) return;
    try { api("DELETE", "/api/devices/" + Number(traccarId)); } catch (e) { console.log("[Location] Device not deleted in Traccar: " + e.message); }
}

// ---------------------------------------------------------------------------------------------
// Status for the app
// ---------------------------------------------------------------------------------------------
function placeAt(cfg, pos) {
    let best = null, bestD = Infinity;
    cfg.places.forEach(o => {
        const d = distM(pos.lat, pos.lon, Number(o.lat), Number(o.lon));
        if (d <= Number(o.radius || 100) && d < bestD) { best = o; bestD = d; }
    });
    return best ? best.id : "";
}

function status(e) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const admin = lib.isAdmin(e) && !!familyId;
    const me = memberOf(e);
    const cfg = loadCfg(familyId);
    // Catch up Home from the settings (in case it was set before this version or similar)
    const home = homeOf(familyId);
    if (home) {
        const r = applyHome(cfg, home, familyId);
        if (r.changed) {
            try { saveCfg(familyId, cfg); if (r.moved) clearPlaceState(r.id); } catch (err) { /* display only */ }
        }
    }
    const out = {
        connected: true, problem: "", admin: admin, myMember: me,
        devices: [], places: cfg.places.map(o => (home && o.home) ? Object.assign({}, o, { auto: true }) : o),
        home: home ? { lat: home.lat, lon: home.lon, label: home.city || home.title || "", address: home.address || "" } : null,
        onWay: {}, now: Date.now(),
        addonUse: (() => { try { return use().forStatus(familyId, cfg, me, admin); } catch (err) { console.log("[Location] Add-ons and locations: " + err.message); return null; } })(),
        traccarAuto: !credentials().fromEnv,
        traccar: traccarDisabled() ? "off" : (traccarPaused() ? "away" : "on"),
        sos: (() => { try { return require(`${__hooks}/pinn-sos.js`).activeBrief(familyId); } catch (err) { return []; } })(),
    };
    let positions = [];
    if (cfg.devices.length) {
        try { positions = positionsAll(false); } catch (err) { positions = []; }
    }
    // Without Traccar, only GPS trackers do not work - phones send directly to pinn.
    if (cfg.devices.some(g => g.type === "tracker") && !traccarOn()) {
        out.problem = traccarDisabled()
            ? "GPS trackers need the container \"traccar\" - it is switched off (PINN_TRACCAR=aus)."
            : "GPS trackers need the container \"traccar\" - it cannot be reached at the moment. Phones are not affected.";
        out.problemCode = "trackers_traccar";
        out.traccar = traccarDisabled() ? "off" : "away";
    }
    const now = Date.now();
    cfg.devices.forEach(g => {
        const own = !!me && g.memberId === me;
        const row = { id: g.id, memberId: g.memberId, name: g.name, emoji: g.emoji || "", type: g.type, sharing: g.sharing !== false };
        if (admin || own) row.uniqueId = g.uniqueId;
        if (row.sharing) {
            row.until = Number(g.until || 0);
            row.endAtHome = !!g.endAtHome;
            if (own) row.since = Number(g.sharedSince || 0);
            const p = posOf(positions, g);
            if (p) {
                row.position = { lat: p.lat, lon: p.lon, time: p.time, accuracy: p.accuracy, speed: p.speed, course: p.course, battery: p.battery, charging: p.charging, place: placeAt(cfg, p), source: p.source || "" };
                row.live = now - p.time < LIVE_MS;
            }
        } else if (g.once && Number(g.once.until || 0) > now && isFinite(g.once.lat)) {
            // "Send once": only this one location, until it expires (later reports stay hidden)
            const x = g.once;
            row.sharing = true;
            row.onceOnly = true;
            row.until = Number(x.until);
            row.position = { lat: Number(x.lat), lon: Number(x.lon), time: Number(x.time), accuracy: x.accuracy || null, speed: null, course: null, battery: null, charging: false, place: placeAt(cfg, { lat: Number(x.lat), lon: Number(x.lon) }), source: "once" };
            row.live = now - Number(x.time) < LIVE_MS;
        }
        if (own && g.sharing === false) {
            // own latest report even if sharing is switched off (only for me: "is the app sending?")
            const p = posOf(positions, g);
            if (p) row.lastReport = { time: p.time, source: p.source || "" };
        }
        out.devices.push(row);
    });
    Object.keys(cfg.onWay || {}).forEach(k => {
        const u = cfg.onWay[k];
        if (u && now - Number(u.since || 0) < ON_WAY_MAX_MS) out.onWay[k] = { since: u.since };
    });
    return out;
}

// ---------------------------------------------------------------------------------------------
// Devices (family admins only)
// ---------------------------------------------------------------------------------------------
function saveDevice(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId || !lib.isAdmin(e)) throw fail("not_allowed", "Admins only.");
    const cfg = loadCfg(familyId);
    const id = cleanId(body.id);
    const memberId = lib.cleanMemberId ? lib.cleanMemberId(body.memberId) : cleanId(body.memberId);
    const name = cleanText(body.name, 60);
    const uniqueId = String(body.uniqueId || "").trim().replace(/\s+/g, "");
    const type = body.type === "tracker" ? "tracker" : "phone";
    if (!memberId) throw fail("no_member", "Please choose a person.");
    if (!name) throw fail("no_name", "Name is missing.");
    if (!/^[A-Za-z0-9._:-]{3,64}$/.test(uniqueId)) throw fail("id_chars", "The device ID may only contain letters, digits and . _ : - (3-64 characters).");
    // The device ID must be unique across all families
    const clash = allCfgs().some(x => x.cfg.devices.some(g => g.uniqueId === uniqueId && !(x.familyId === familyId && g.id === id)));
    if (clash) throw fail("id_taken", "This device ID is already in use.");
    let g = id ? cfg.devices.find(x => x.id === id) : null;
    // Since 1.165.1: a new or changed device ID needs at least 8 characters. The OsmAnd way works without sign-in - the
    // device ID is the only secret; a short one (e.g. a 6-digit number) could be guessed from the internet and used to
    // send false locations or a false SOS. Devices that already exist keep their ID.
    if ((!g || g.uniqueId !== uniqueId) && uniqueId.length < MIN_NEW_ID) {
        throw fail("id_short", "The device ID needs at least " + MIN_NEW_ID + " characters so that nobody can guess it. For GPS trackers enter the IMEI.");
    }
    if (!g) {
        if (cfg.devices.length >= MAX_DEVICES) throw fail("too_many", "The maximum number (" + MAX_DEVICES + ") is reached.");
        if (cfg.devices.some(x => x.memberId === memberId && x.type === type)) throw fail("device_exists", "This person already has a device of this kind.");
        g = { id: newId(), created: Date.now(), sharing: true };
        cfg.devices.push(g);
    }
    if (g.uniqueId && g.uniqueId !== uniqueId) {
        if (g.traccarId && traccarOn()) deleteTraccarDevice(g.traccarId);
        g.traccarId = 0;
        deleteOwnPosition(g.uniqueId);
    }
    g.memberId = memberId;
    g.name = name;
    g.emoji = cleanText(body.emoji, 8);
    g.type = type;
    g.uniqueId = uniqueId;
    // Only GPS trackers need Traccar (they send directly to its ports). Phones send to pinn.
    if (type === "tracker" && !g.traccarId) {
        if (!traccarOn()) throw fail("trackers_traccar", "GPS trackers need the container \"traccar\" - it cannot be reached or is switched off (PINN_TRACCAR=aus). Phones work without it.");
        g.traccarId = createTraccarDevice(name + " · " + familyId.slice(0, 6), uniqueId);
    }
    saveCfg(familyId, cfg);
    try { $app.store().remove("pinnLocationPos"); } catch (err) { /* ignore */ }
    return { id: g.id };
}
function deleteDevice(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId || !lib.isAdmin(e)) throw fail("not_allowed", "Admins only.");
    const cfg = loadCfg(familyId);
    const g = cfg.devices.find(x => x.id === cleanId(body.id));
    if (!g) return { ok: true };
    if (g.traccarId && traccarOn()) deleteTraccarDevice(g.traccarId);
    deleteOwnPosition(g.uniqueId);
    cfg.devices = cfg.devices.filter(x => x.id !== g.id);
    delete cfg.onWay[g.id];
    cfg.waysHome = cfg.waysHome.filter(h => h.device !== g.id);
    cfg.places.forEach(o => { if (Array.isArray(o.devices)) o.devices = o.devices.filter(x => x !== g.id); });
    cfg.addonUse = cfg.addonUse.filter(x => x.who !== "d:" + g.id);
    saveCfg(familyId, cfg);
    return { ok: true };
}

// Location sharing on/off (the person themselves or an admin)
function setSharing(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId) throw fail("no_family", "No family.");
    const cfg = loadCfg(familyId);
    const g = cfg.devices.find(x => x.id === cleanId(body.id));
    if (!g) throw fail("device_not_found", "Device not found.");
    const me = memberOf(e);
    const own = !!me && me === g.memberId;
    if (!own && !lib.isAdmin(e)) throw fail("not_allowed", "Not allowed.");
    g.sharing = !!body.on;
    delete g.once;
    g.until = 0;               // switched manually: without expiry
    g.endAtHome = false;
    g.sharedSince = 0;       // no "Share location" from pinn. (the app then does not send live)
    if (!g.sharing) endWayHome(cfg, g.id, "ended", Date.now());
    saveCfg(familyId, cfg);
    if (!own) {
        const who = e.auth.getString("username");
        usersOfFamily(familyId).filter(u => u.member === g.memberId).forEach(u => {
            sendPush(u.id, {
                title: "📍 " + pt(g.sharing ? "push.share.on" : "push.share.off"),
                text: pt(g.sharing ? "push.share.turnedOn" : "push.share.turnedOff", { name: who }),
                url: "/?family=" + encodeURIComponent(g.memberId), tag: "location-share-" + g.id,
            });
        });
    }
    return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Location from pinn. itself (web app, without any further app): share once, with a duration, live while open
// ---------------------------------------------------------------------------------------------
// The person's own phone - if it is missing, it is created (without Traccar, device ID "pinn-..."). The ID can
// later be entered in "Traccar Client", after which the location also arrives in the background.
function ownDevice(cfg, familyId, me, create) {
    let g = cfg.devices.find(x => x.memberId === me && x.type === "phone") || null;
    if (g || !create) return { g: g, isNew: false };
    if (cfg.devices.length >= MAX_DEVICES) throw fail("too_many", "The maximum number (" + MAX_DEVICES + ") is reached.");
    let uid = "";
    const taken = {};
    allCfgs().forEach(x => x.cfg.devices.forEach(d => { taken[uidKey(d.uniqueId)] = true; }));
    for (let i = 0; i < 10 && (!uid || taken[uid]); i++) uid = "pinn-" + $security.randomStringWithAlphabet(8, "abcdefghjkmnpqrstuvwxyz23456789");
    g = { id: newId(), created: Date.now(), sharing: false, memberId: me, name: memberName(familyId, me, "Phone"), emoji: "", type: "phone", uniqueId: uid, traccarId: 0, auto: true };
    cfg.devices.push(g);
    return { g: g, isNew: true };
}
function bodyPos(body) {
    const lat = Number(body && body.lat), lon = Number(body && body.lon);
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
    const n = (v) => (v === undefined || v === null || v === "" || !isFinite(Number(v))) ? null : Number(v);
    const speed = n(body.speed), course = n(body.course), accuracy = n(body.accuracy), battery = n(body.battery);
    return {
        lat: lat, lon: lon, time: Date.now(), accuracy: accuracy,
        speed: speed !== null && speed >= 0 ? speed : null, course: course !== null && course >= 0 ? course : null,
        battery: battery !== null && battery >= 0 && battery <= 100 ? battery : null, charging: !!(body && body.charging),
    };
}
// start "inside/outside" of a device over (after switching on sharing: no old state from earlier)
function clearDeviceState(familyId, deviceId) {
    const st = readJsonFile(STATUS_FILE);
    if (!st) return;
    const pre = "in|" + familyId + "|" + deviceId + "|";
    let changed = false;
    Object.keys(st).forEach(k => { if (k.indexOf(pre) === 0) { delete st[k]; changed = true; } });
    if (changed) writeJsonFile(STATUS_FILE, st);
}
function untilText(until, endAtHome) {
    if (endAtHome) return pt("push.share.untilHome");
    if (!until) return pt("push.share.untilStopped");
    const today = new Date(Date.now() + tzOffset(Date.now())).toISOString().slice(0, 10);
    const day = new Date(until + tzOffset(until)).toISOString().slice(0, 10);
    return pt("push.share.untilTime", { until: (day === today ? "" : (day.slice(8, 10) + "." + day.slice(5, 7) + ". ")) + hhmm(until) });
}
// Start/stop sharing. body: { on, minutes (0 = until I end it), home (ends on arrival), push, lat, lon, accuracy, ... }
function shareStart(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    useClockOf(familyId);
    const me = memberOf(e);
    if (!familyId || !me) throw fail("not_linked", "Your profile is not linked to a family member.");
    const now = Date.now();
    const pos = bodyPos(body);
    const on = !!(body && body.on);
    const r = withLock(lockKey(familyId), () => {
        const cfg = loadCfg(familyId);
        const d = ownDevice(cfg, familyId, me, on);
        const g = d.g;
        if (!g) return { ok: true };
        if (on) {
            const home = !!body.home && cfg.places.some(o => o.home);
            if (body.home && !home) throw fail("no_home", "Please set your address first under Settings → Home.");
            const min = Math.round(num(body.minutes, 0, SHARE_MAX_MIN, 0));
            const wasOn = g.sharing !== false && !d.isNew;
            g.sharing = true;
            delete g.once;
            g.until = home ? 0 : (min ? now + min * 60000 : 0);
            g.endAtHome = home;
            g.sharedSince = now;
            saveCfg(familyId, cfg);
            return { ok: true, id: g.id, uid: g.uniqueId, isNew: d.isNew, wasOn: wasOn, until: g.until, endAtHome: g.endAtHome, name: memberName(familyId, me, g.name) };
        }
        if (cfg.onWay && cfg.onWay[g.id]) endWayHome(cfg, g.id, "ended", now);
        g.sharing = false;
        g.until = 0;
        g.endAtHome = false;
        g.sharedSince = 0;
        delete g.once;
        saveCfg(familyId, cfg);
        return { ok: true, id: g.id };
    });
    if (on && r.uid) {
        if (pos) tellAddons(familyId, r.uid, saveOwnPosition(r.uid, pos, "pinn"));
        clearDeviceState(familyId, r.id);
        if (body.push) {
            const when = untilText(r.until, r.endAtHome);
            usersOfFamily(familyId).filter(u => u.member !== me).forEach(u => sendPush(u.id, {
                title: "📍 " + pt("push.share.shares", { name: r.name }),
                text: when,
                url: "/?family=" + encodeURIComponent(me), tag: "location-share-" + r.id,
            }));
        }
    }
    return { ok: true, id: r.id || "", until: r.until || 0, endAtHome: !!r.endAtHome, isNew: !!r.isNew };
}
// "Send once": show exactly this location for one hour - without sharing permanently.
// If the person shares permanently anyway, it is simply a new location. body: { lat, lon, accuracy, push }
const ONCE_MS = 60 * 60 * 1000;
function shareOnce(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    useClockOf(familyId);
    const me = memberOf(e);
    if (!familyId || !me) throw fail("not_linked", "Your profile is not linked to a family member.");
    const pos = bodyPos(body);
    if (!pos) throw fail("no_position", "The location was not available - is location access allowed for pinn.?");
    const now = Date.now();
    const r = withLock(lockKey(familyId), () => {
        const cfg = loadCfg(familyId);
        const g = ownDevice(cfg, familyId, me, true).g;
        if (g.sharing === false) {
            g.once = { lat: Math.round(pos.lat * 1e6) / 1e6, lon: Math.round(pos.lon * 1e6) / 1e6, accuracy: pos.accuracy ? Math.round(pos.accuracy) : null, time: now, until: now + ONCE_MS };
        }
        saveCfg(familyId, cfg);
        return { id: g.id, uid: g.uniqueId, permanent: g.sharing !== false, name: memberName(familyId, me, g.name) };
    });
    tellAddons(familyId, r.uid, saveOwnPosition(r.uid, pos, "pinn", r.permanent));
    if (body.push) {
        const addr = shortAddress(pos.lat, pos.lon);
        usersOfFamily(familyId).filter(u => u.member !== me).forEach(u => sendPush(u.id, {
            title: "📍 " + pt("push.share.sentOnce", { name: r.name }),
            text: pt("push.share.where", { where: (addr ? addr + " · " : "") + hhmm(now) }),
            url: "/?family=" + encodeURIComponent(me), tag: "location-once-" + r.id,
        }));
    }
    return { ok: true, id: r.id, until: r.permanent ? 0 : now + ONCE_MS, permanent: r.permanent };
}
// New location from the opened pinn. app (live, as long as the share is running). Does not change the
// family data - only the position store.
function sharePosition(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const me = memberOf(e);
    if (!familyId || !me) return { ok: false };
    const pos = bodyPos(body);
    if (!pos) throw fail("no_position", "Invalid location.");
    const cfg = loadCfg(familyId);
    const g = cfg.devices.find(x => x.memberId === me && x.type === "phone");
    if (!g || g.sharing === false) return { ok: false, sharing: false };
    // If a more accurate location is just arriving from the phone via "Traccar Client", do not overwrite it
    const prev = ownPositions()[uidKey(g.uniqueId)];
    if (prev && prev.source === "app" && Date.now() - Number(prev.time || 0) < 60 * 1000 && prev.accuracy && pos.accuracy && pos.accuracy > prev.accuracy * 2) return { ok: true, sharing: true };
    tellAddons(familyId, g.uniqueId, saveOwnPosition(g.uniqueId, pos, "pinn"));
    return { ok: true, sharing: true, until: Number(g.until || 0) };
}
// End expired shares (schedule). Runs for all families - also without places.
function expireShares(list, now) {
    list.forEach(f => {
        const start = f.cfg.devices.filter(g => g.sharing !== false && Number(g.until || 0) > 0 && Number(g.until) <= now && !(f.cfg.onWay && f.cfg.onWay[g.id]));
        if (!start.length) return;
        try {
            withLock(lockKey(f.familyId), () => {
                const cur = loadCfg(f.familyId);
                let changed = false;
                cur.devices.forEach(g => {
                    if (g.sharing === false || !(Number(g.until || 0) > 0) || Number(g.until) > now || (cur.onWay && cur.onWay[g.id])) return;
                    g.sharing = false; g.until = 0; g.endAtHome = false; g.sharedSince = 0;
                    changed = true;
                    // also in the schedule's list, so that it no longer evaluates this device now
                    const x = f.cfg.devices.find(y => y.id === g.id);
                    if (x) { x.sharing = false; x.until = 0; x.endAtHome = false; }
                });
                if (changed) saveCfg(f.familyId, cur);
            });
        } catch (err) { console.log("[Location] Ending a share: " + err.message); }
    });
}

// ---------------------------------------------------------------------------------------------
// Places
// ---------------------------------------------------------------------------------------------
function boolOr(v, def) { return v === undefined || v === null ? !!def : !!v; }
function savePlace(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId) throw fail("no_family", "No family.");
    const cfg = loadCfg(familyId);
    const o = body && body.place ? body.place : {};
    const lat = Number(o.lat), lon = Number(o.lon);
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) throw fail("no_spot", "Please choose the place on the map.");
    const name = cleanText(o.name, 40);
    if (!name) throw fail("no_name", "Name is missing.");
    const id = cleanId(o.id);
    const shopId = cleanId(o.shop);
    let place = id ? cfg.places.find(x => x.id === id) : null;
    // Store of a shopping list: at most one place per list
    if (!place && shopId) place = cfg.places.find(x => x.shop === shopId) || null;
    const homePlaceBefore = cfg.places.find(x => x.home) || null;
    const isNew = !place;
    if (!place) {
        if (cfg.places.length >= MAX_PLACES) throw fail("too_many", "The maximum number (" + MAX_PLACES + ") is reached.");
        place = { id: newId() };
        cfg.places.push(place);
    }
    if (shopId && !place.shop) place.shop = shopId;
    const isShop = !!place.shop;
    place.name = name;
    place.emoji = isShop ? "🛒" : (PLACE_EMOJIS.indexOf(o.emoji) >= 0 ? o.emoji : "📍");
    place.lat = Math.round(lat * 1e6) / 1e6;
    place.lon = Math.round(lon * 1e6) / 1e6;
    if (o.radius !== undefined && o.radius !== null) place.radius = Math.round(num(o.radius, 30, 2000, isShop ? 80 : 150));
    else if (isNew || !isFinite(place.radius)) place.radius = isShop ? 80 : 150;
    place.home = isShop ? false : !!o.home;
    place.arrive = boolOr(o.arrive, isNew ? !isShop : place.arrive);
    place.leave = boolOr(o.leave, isNew ? false : place.leave);
    const devIds = cfg.devices.map(g => g.id);
    if (Array.isArray(o.devices)) place.devices = o.devices.map(cleanId).filter(x => devIds.indexOf(x) >= 0);
    else if (!Array.isArray(place.devices)) place.devices = [];
    const userIds = usersOfFamily(familyId).map(u => u.id);
    if (Array.isArray(o.recipients)) place.recipients = o.recipients.map(cleanId).filter(x => userIds.indexOf(x) >= 0);
    else if (!Array.isArray(place.recipients)) place.recipients = [];
    if (isShop) {
        if (o.address !== undefined) place.address = cleanText(o.address, 200);
        else if (typeof place.address !== "string") place.address = "";
        place.stay = Math.round(num(o.stay !== undefined ? o.stay : place.stay, 2, 120, 10));
        place.tickOff = boolOr(o.tickOff, isNew ? true : place.tickOff !== false);
        place.remind = boolOr(o.remind, isNew ? true : place.remind !== false);
        place.donePush = boolOr(o.donePush, isNew ? true : place.donePush !== false);
        // Position moved -> start "inside/outside" over
        if (!isNew) clearPlaceState(place.id);
        // Common settings apply to all branches of the same store
        cfg.places.forEach(x => {
            if (x === place || x.shop !== place.shop) return;
            x.name = place.name;
            x.stay = place.stay;
            x.tickOff = place.tickOff;
            x.remind = place.remind;
            x.donePush = place.donePush;
        });
    }
    if (place.home) cfg.places.forEach(x => { if (x.id !== place.id) x.home = false; });
    // With Home from the settings: position and label always come from there
    const home = homeOf(familyId);
    if (home && !isShop) {
        if (homePlaceBefore && homePlaceBefore.id === place.id) {
            place.home = true;
            place.lat = Math.round(Number(home.lat) * 1e6) / 1e6;
            place.lon = Math.round(Number(home.lon) * 1e6) / 1e6;
        } else {
            place.home = false;
            if (homePlaceBefore) homePlaceBefore.home = true;
        }
        applyHome(cfg, home, familyId);
    }
    saveCfg(familyId, cfg);
    return { id: place.id };
}
// Save a shopping list's store with all branches at once (Lists → Edit list)
// body: { shop: <list ID>, name, branches: [{ id?, lat, lon, address }], stay, tickOff, donePush, remind, arrive }
//  - Branches with a known ID are changed, new ones are created (the app assigns the ID itself, so that
//    sending again after a connection loss does not create duplicates), missing ones are removed.
//  - Radius, persons, recipients and "leaving" per branch are kept (adjustable under Family → Places).
function saveShop(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId) throw fail("no_family", "No family.");
    const cfg = loadCfg(familyId);
    const shopId = cleanId(body && body.shop);
    if (!shopId) throw fail("no_list", "The shopping list is missing.");
    const name = cleanText(body.name, 40) || "Shop";
    const prev = cfg.places.filter(o => o.shop === shopId);
    const list = (Array.isArray(body.branches) ? body.branches : []).slice(0, MAX_BRANCHES);
    const isNew = [];
    const moved = [];
    list.forEach(f => {
        if (!f || typeof f !== "object") return;
        const lat = Number(f.lat), lon = Number(f.lon);
        if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return;
        const rlat = Math.round(lat * 1e6) / 1e6, rlon = Math.round(lon * 1e6) / 1e6;
        // The same spot chosen twice -> only once
        if (isNew.some(x => distM(x.lat, x.lon, rlat, rlon) < 15)) return;
        let fid = cleanId(f.id);
        let p = fid ? prev.find(o => o.id === fid) : null;
        if (!p && fid && cfg.places.some(o => o.id === fid)) fid = ""; // ID belongs to a different place
        if (!p) {
            p = { id: fid || newId(), shop: shopId, radius: 80, leave: false, devices: [], recipients: [] };
        } else if (Number(p.lat) !== rlat || Number(p.lon) !== rlon) {
            moved.push(p.id);
        }
        p.lat = rlat;
        p.lon = rlon;
        p.address = cleanText(f.address, 200);
        isNew.push(p);
    });
    if (!isNew.length) throw fail("no_spot", "Please choose at least one address.");
    const others = cfg.places.filter(o => o.shop !== shopId);
    if (others.length + isNew.length > MAX_PLACES) throw fail("too_many", "The maximum number (" + MAX_PLACES + ") is reached.");
    const first = prev[0] || {};
    const stay = Math.round(num(body.stay !== undefined ? body.stay : first.stay, 2, 120, 10));
    const tickOff = boolOr(body.tickOff, first.tickOff !== false);
    const remind = boolOr(body.remind, first.remind !== false);
    const donePush = boolOr(body.donePush, first.donePush !== false);
    const arrive = boolOr(body.arrive, !!first.arrive);
    const userIds = usersOfFamily(familyId).map(u => u.id);
    const devIds = cfg.devices.map(g => g.id);
    isNew.forEach(p => {
        p.shop = shopId;
        p.name = name;
        p.emoji = "🛒";
        p.home = false;
        if (!isFinite(Number(p.radius))) p.radius = 80;
        p.leave = !!p.leave;
        p.devices = (Array.isArray(p.devices) ? p.devices : []).filter(x => devIds.indexOf(x) >= 0);
        p.recipients = (Array.isArray(p.recipients) ? p.recipients : []).filter(x => userIds.indexOf(x) >= 0);
        p.stay = stay;
        p.tickOff = tickOff;
        p.remind = remind;
        p.donePush = donePush;
        p.arrive = arrive;
    });
    // Insert branches at the position where the store used to be
    const idx = cfg.places.findIndex(o => o.shop === shopId);
    if (idx < 0) cfg.places = others.concat(isNew);
    else cfg.places = cfg.places.slice(0, idx).filter(o => o.shop !== shopId).concat(isNew, cfg.places.slice(idx).filter(o => o.shop !== shopId));
    saveCfg(familyId, cfg);
    const ids = isNew.map(p => p.id);
    // Removed and moved branches: start "inside/outside" over
    prev.filter(o => ids.indexOf(o.id) < 0).forEach(o => clearPlaceState(o.id));
    moved.forEach(clearPlaceState);
    return { ok: true, ids: ids };
}
function deletePlace(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId) throw fail("no_family", "No family.");
    const cfg = loadCfg(familyId);
    const shopId = cleanId(body.shop);
    if (shopId) {
        // Shopping list deleted or all addresses removed: delete all branches of this store
        const gone = cfg.places.filter(x => x.shop === shopId);
        if (!gone.length) return { ok: true };
        cfg.places = cfg.places.filter(x => x.shop !== shopId);
        saveCfg(familyId, cfg);
        gone.forEach(x => clearPlaceState(x.id));
        return { ok: true };
    }
    const p = cfg.places.find(x => x.id === cleanId(body.id));
    if (!p) return { ok: true };
    const id = p.id;
    if (p && p.home && homeOf(familyId)) {
        throw fail("home_fixed", "\"Home\" comes from Settings → Home and cannot be deleted here. Its push messages can be switched off here.");
    }
    cfg.places = cfg.places.filter(x => x.id !== id);
    saveCfg(familyId, cfg);
    return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// "I'm on my way" (way home): push to the family, ends automatically on arriving at home
// ---------------------------------------------------------------------------------------------
function wayHomeId(deviceId, since) { return String(deviceId) + "-" + String(Number(since || 0)); }
// Ends a running way home and remembers it (for "arrived" in the app). Returns the entry.
function endWayHome(cfg, deviceId, reason, now) {
    const u = cfg.onWay && cfg.onWay[deviceId];
    if (!u) return null;
    const g = cfg.devices.find(x => x.id === deviceId);
    if (g && u.sharingBefore === false) g.sharing = false;
    if (g && u.sinceBefore !== undefined) g.sharedSince = Number(u.sinceBefore || 0);
    delete cfg.onWay[deviceId];
    const h = {
        id: wayHomeId(deviceId, u.since), device: deviceId, memberId: g ? g.memberId : "", name: u.name || (g ? g.name : ""),
        since: Number(u.since || now), end: now, reason: reason,
        minutes: Math.max(1, Math.round((now - Number(u.since || now)) / 60000)),
    };
    if (!Array.isArray(cfg.waysHome)) cfg.waysHome = [];
    cfg.waysHome = cfg.waysHome.filter(x => x.id !== h.id);
    cfg.waysHome.push(h);
    return h;
}
function setOnWay(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const me = memberOf(e);
    if (!familyId || !me) throw fail("not_linked", "Your profile is not linked to a family member.");
    const now = Date.now();
    const r = withLock(lockKey(familyId), () => {
        const cfg = loadCfg(familyId);
        let g = cfg.devices.find(x => x.memberId === me && x.type === "phone") || cfg.devices.find(x => x.memberId === me);
        if (!g && body.on) g = ownDevice(cfg, familyId, me, true).g; // without a set-up phone: the location comes from pinn.
        if (!g) return { ok: true };
        const home = cfg.places.find(o => o.home);
        if (body.on) {
            if (!home) throw fail("no_home", "Please set your address first under Settings → Home.");
            const prev = cfg.onWay[g.id];
            if (prev && now - Number(prev.since || 0) < ON_WAY_MAX_MS) return { ok: true, id: wayHomeId(g.id, prev.since) };
            const name = memberName(familyId, me, g.name);
            cfg.onWay[g.id] = { since: now, by: e.auth.id, sharingBefore: g.sharing !== false, sinceBefore: Number(g.sharedSince || 0), name: name };
            g.sharing = true;
            if (!g.sharedSince) g.sharedSince = now; // the open pinn. app sends live along the way
            saveCfg(familyId, cfg);
            return { ok: true, id: wayHomeId(g.id, now), push: { name: name, device: g.id } };
        }
        if (endWayHome(cfg, g.id, "ended", now)) saveCfg(familyId, cfg);
        return { ok: true };
    });
    if (r.push) {
        const name = r.push.name, gid = r.push.device;
        usersOfFamily(familyId).filter(u => u.member !== me).forEach(u => {
            sendPush(u.id, {
                title: "🚶 " + pt("push.wayHome.onWay", { name: name }),
                text: pt("push.wayHome.tap"),
                url: "/?wayHome=" + encodeURIComponent(r.id), tag: "location-way-" + gid,
            });
        });
        delete r.push;
    }
    return r;
}

// ---------------------------------------------------------------------------------------------
// Planned shopping trips (from the app): open "plan shopping" tasks with their stores
// ---------------------------------------------------------------------------------------------
function syncPlans(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId) throw fail("no_family", "No family.");
    const cfg = loadCfg(familyId);
    const finished = {};
    cfg.done.forEach(x => { finished[x.task] = true; });
    const prev = {};
    cfg.plans.forEach(p => { prev[p.task] = p; });
    const list = Array.isArray(body && body.plans) ? body.plans : [];
    const isNew = [];
    list.slice(0, MAX_PLANS).forEach(p => {
        const task = cleanId(p && p.task);
        if (!task || finished[task] || isNew.some(x => x.task === task)) return;
        const lists = (Array.isArray(p.lists) ? p.lists : []).map(cleanId).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 12);
        if (!lists.length) return;
        const before = prev[task] || {};
        isNew.push({
            task: task,
            title: cleanText(p.title, 120),
            lists: lists,
            visited: (before.visited && typeof before.visited === "object") ? before.visited : {},
            reminded: (before.reminded && typeof before.reminded === "object") ? before.reminded : {},
            visitor: before.visitor || "",
            minutes: before.minutes || 0,
            attempts: before.attempts || 0,
            created: before.created || Date.now(),
        });
    });
    let changed = JSON.stringify(isNew) !== JSON.stringify(cfg.plans);
    if (changed) cfg.plans = isNew;
    // Open items per list (older app versions send nothing along -> keep the old state)
    if (body && body.open !== undefined) {
        const open = cleanOpen(body.open);
        if (JSON.stringify(open) !== JSON.stringify(cfg.open || {})) { cfg.open = open; changed = true; }
    }
    if (changed) saveCfg(familyId, cfg);
    return { ok: true, done: cfg.done };
}

// Places (branches) of a store to which a list is attached
function shopPlaces(cfg, listId) { return cfg.places.filter(o => o.shop === listId); }

// A device stayed in the store long enough: note it in all open plans with this list
function markShopVisit(cfg, o, g, mins, now) {
    let changed = false;
    cfg.plans.forEach(p => {
        if (p.lists.indexOf(o.shop) < 0 || (p.visited && p.visited[o.shop])) return;
        if (!p.visited) p.visited = {};
        p.visited[o.shop] = now;
        p.visitor = g.memberId;
        p.minutes = Math.max(Number(p.minutes || 0), Math.round(mins));
        changed = true;
    });
    return changed;
}

// Tick off plans whose stores (with an address) have all been visited
function completePlans(familyId, cfg, getUsers, now) {
    let changed = false;
    const rest = [];
    cfg.plans.forEach(p => {
        // one store per list - it is visited as soon as one of its branches has been visited
        const shops = p.lists.map(id => shopPlaces(cfg, id).filter(o => o.tickOff !== false)).filter(g => g.length);
        if (!shops.length || !shops.every(g => p.visited && p.visited[g[0].shop])) { rest.push(p); return; }
        const users = getUsers();
        const u = users.find(x => x.member === p.visitor) || users[0] || null;
        try {
            require(`${__hooks}/pinn-tasks.js`).setDone(familyId, p.task, true, u ? u.id : "");
        } catch (err) {
            // Task not (yet) on the server, e.g. created offline -> try again later
            p.attempts = Number(p.attempts || 0) + 1;
            changed = true;
            if (p.attempts < 30) rest.push(p);
            else console.log("[Location] Shopping trip " + p.task + " could not be ticked off: " + err.message);
            return;
        }
        changed = true;
        const device = cfg.devices.find(x => x.memberId === p.visitor);
        const names = shops.map(g => g[0].name).join(", ");
        cfg.done.push({
            task: p.task, title: p.title || "", time: now, memberId: p.visitor || "",
            who: device ? device.name : "", lists: shops.map(g => g[0].shop), minutes: p.minutes || 0,
        });
        if (shops.some(g => g.some(o => o.donePush !== false))) {
            users.filter(x => x.member === p.visitor).forEach(x => sendPush(x.id, {
                title: "✅ " + pt("push.shop.checked"),
                text: pt("push.shop.doneTap", { task: p.title ? "“" + p.title + "”" : pt("push.word.yourShopping"), min: p.minutes || 0, shop: names }),
                url: "/?notices=1", tag: "shopping-" + p.task,
            }));
        }
    });
    if (changed) {
        cfg.plans = rest;
        const limit = now - DONE_MAX_MS;
        cfg.done = cfg.done.filter(x => Number(x.time || 0) > limit).slice(-30);
    }
    return changed;
}

// ---------------------------------------------------------------------------------------------
// Trail (history) of a device
// ---------------------------------------------------------------------------------------------
function track(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const cfg = loadCfg(familyId);
    const g = cfg.devices.find(x => x.id === cleanId(body.device));
    if (!g || g.sharing === false) return { points: [] };
    const hours = num(body.hours, 1, 48, 6);
    const to = new Date(), from = new Date(Date.now() - hours * 3600 * 1000);
    // Share with a duration: show only the way since switching on
    const start = Math.max(from.getTime(), Number(g.sharedSince || 0) && (g.until || g.endAtHome) ? Number(g.sharedSince) : 0);
    let pts = ownTrack(g.uniqueId, start).map(p => [p[0], p[1], p[2]]);
    if (g.traccarId && traccarOn()) {
        let list = [];
        try { list = api("GET", "/api/positions?deviceId=" + Number(g.traccarId) + "&from=" + encodeURIComponent(new Date(start).toISOString()) + "&to=" + encodeURIComponent(to.toISOString())) || []; } catch (err) { list = []; }
        pts = pts.concat((Array.isArray(list) ? list : [])
            .filter(p => isFinite(p.latitude) && isFinite(p.longitude) && !(p.latitude === 0 && p.longitude === 0) && !(isFinite(p.accuracy) && p.accuracy > 300))
            .map(p => [Math.round(p.latitude * 1e5) / 1e5, Math.round(p.longitude * 1e5) / 1e5, Date.parse(p.fixTime) || 0]));
        pts.sort((a, b) => a[2] - b[2]);
    }
    if (pts.length > 600) {
        const step = pts.length / 600;
        const slim = [];
        for (let i = 0; i < 600; i++) slim.push(pts[Math.floor(i * step)]);
        slim.push(pts[pts.length - 1]);
        pts = slim;
    }
    return { points: pts };
}

// ---------------------------------------------------------------------------------------------
// Reports from the "Traccar Client" app (OsmAnd protocol): store them ourselves, detect SOS and - if
// the container is running - additionally pass them on to Traccar
// ---------------------------------------------------------------------------------------------
// Old app: ?id=...&lat=...&lon=...&timestamp=...&speed=<knots>&bearing=...&accuracy=...&batt=...&charge=true
// New app (JSON): { device_id, location: { timestamp, coords: { latitude, longitude, accuracy,
//                    speed <m/s>, heading }, battery: { level 0-1, is_charging } } }
function osmandPosition(m, raw) {
    let loc = unpack(m.location);
    if (Array.isArray(loc)) loc = loc[loc.length - 1];
    if (!loc || typeof loc !== "object") loc = {};
    const coords = (loc.coords && typeof loc.coords === "object") ? loc.coords : {};
    const bat = (loc.battery && typeof loc.battery === "object") ? loc.battery : {};
    let uid = String(m.id || m.deviceid || m.device_id || m.deviceId || loc.device_id || "").trim();
    if (!uid) {
        const r = /["']?(device_id|deviceid|id)["']?\s*[:=]\s*["']?([A-Za-z0-9._:-]{3,64})/i.exec(String(raw || ""));
        if (r) uid = r[2];
    }
    const lat = firstNum(m.lat, m.latitude, coords.latitude);
    const lon = firstNum(m.lon, m.lng, m.longitude, coords.longitude);
    if (!uid || !isFinite(lat) || !isFinite(lon)) return { uid: uid, pos: null };
    let speed = NaN;
    if (isFinite(firstNum(coords.speed))) speed = Number(coords.speed) * 3.6;           // m/s
    else if (isFinite(firstNum(m.speed))) speed = Number(m.speed) * 1.852;               // knots
    let battery = NaN;
    if (isFinite(firstNum(bat.level))) battery = Number(bat.level) <= 1 ? Number(bat.level) * 100 : Number(bat.level);
    else battery = firstNum(m.batt, m.battery, m.batteryLevel);
    const charging = bat.is_charging === true || /^(true|1)$/i.test(String(m.charge || ""));
    return {
        uid: uid,
        pos: {
            lat: lat, lon: lon, time: parseTime(m.timestamp || loc.timestamp),
            accuracy: firstNum(m.accuracy, coords.accuracy, m.hdop && Number(m.hdop) * 5),
            speed: isFinite(speed) && speed >= 0 ? speed : NaN,
            course: firstNum(m.bearing, m.heading, coords.heading),
            battery: isFinite(battery) && battery >= 0 ? battery : NaN, charging: charging,
        },
    };
}
function knownDevice(uid) {
    const key = uidKey(uid);
    if (!key) return null;
    const fam = allCfgs().find(f => f.cfg.devices.some(g => uidKey(g.uniqueId) === key));
    return fam ? { familyId: fam.familyId, g: fam.cfg.devices.find(g => uidKey(g.uniqueId) === key) } : null;
}
// Since 1.152.0: reports from the internet with unknown device IDs are counted per visitor address. Whoever tries
// STRANGER_MAX different unknown IDs within STRANGER_WINDOW_MS (someone guessing IDs to fake positions or an SOS) is
// ignored for STRANGER_BLOCK_MS. Reports from the home network are never slowed down.
const STRANGER_PREFIX = "pinnOsmandStranger:";
const STRANGER_MAX = 20;
const MIN_NEW_ID = 8; // minimum length of a newly chosen device ID (since 1.165.1)
const STRANGER_WINDOW_MS = 15 * 60 * 1000;
const STRANGER_BLOCK_MS = 60 * 60 * 1000;
function strangerKey(e) {
    try {
        const network = require(`${__hooks}/pinn-network.js`);
        return network.fromOutside(e) ? network.lockKey(e) : "";
    } catch (err) { return ""; }
}
function strangerRead(key) {
    try {
        const p = String($app.store().get(STRANGER_PREFIX + key) || "").split("|");
        return { n: parseInt(p[0], 10) || 0, start: parseInt(p[1], 10) || 0, until: parseInt(p[2], 10) || 0 };
    } catch (err) { return { n: 0, start: 0, until: 0 }; }
}
function strangerBlocked(key) {
    return !!key && strangerRead(key).until > Date.now();
}
function strangerCount(key, e) {
    if (!key) return;
    const now = Date.now();
    let f = strangerRead(key);
    if (now - f.start > STRANGER_WINDOW_MS) f = { n: 0, start: now, until: 0 };
    f.n++;
    if (f.n >= STRANGER_MAX) {
        f = { n: 0, start: now, until: now + STRANGER_BLOCK_MS };
        // Security warning to all admins with the visitor details (since 1.152.0)
        try {
            require(`${__hooks}/pinn-alarm.js`).report(e, "location", { count: STRANGER_MAX });
        } catch (err) { /* ignore */ }
    }
    try { $app.store().set(STRANGER_PREFIX + key, f.n + "|" + f.start + "|" + f.until); } catch (err) { /* ignore */ }
}
function forwardOsmand(e) {
    // Switched off (Settings → Add-ons): no location is stored or passed on - but a distress call still reaches the
    // family (safety first: the SOS of the core does not depend on this add-on)
    const on = isOn();
    const stranger = strangerKey(e);
    if (strangerBlocked(stranger)) return 200; // answered as "arrived" so that nobody learns anything, but not processed
    const info = e.requestInfo();
    const params = [];
    const flat = {}; // all passed values (for the SOS detection)
    const q = info.query || {};
    Object.keys(q).forEach(k => {
        const v = q[k];
        const one = Array.isArray(v) ? v[0] : v;
        flat[k] = one;
        params.push(encodeURIComponent(k) + "=" + encodeURIComponent(one));
    });
    let ct = "";
    try { ct = String(e.request.header.get("Content-Type") || "").toLowerCase(); } catch (err) { ct = ""; }
    const body = info.body || {};
    const headers = { "User-Agent": UA };
    let send = "";
    if (ct.indexOf("json") >= 0 && body && Object.keys(body).length) {
        headers["Content-Type"] = "application/json";
        send = JSON.stringify(body);
    } else if (body && typeof body === "object") {
        Object.keys(body).forEach(k => {
            const v = body[k];
            flat[k] = v;
            params.push(encodeURIComponent(k) + "=" + encodeURIComponent(v && typeof v === "object" ? JSON.stringify(v) : v));
        });
    }

    // 0. Store the position ourselves (only for devices that are set up in pinn.)
    let merged = {}, raw = "", sos = false, sosError = "", stored = false, known = false, news = null;
    try {
        merged = Object.assign({}, flat, (body && typeof body === "object") ? body : {});
        raw = rawRequestText(e, flat, body);
        const op = osmandPosition(merged, raw);
        const dev = op.uid ? knownDevice(op.uid) : null;
        known = !!dev;
        if (dev && op.pos && on) {
            const n = (v) => isFinite(v) ? v : null;
            // If the person is currently not sharing ("Send permanently" off), the app keeps sending anyway - pinn. then only remembers
            // the latest location (for SOS), shows it to nobody and records no trail.
            const row = saveOwnPosition(dev.g.uniqueId, { lat: op.pos.lat, lon: op.pos.lon, time: op.pos.time, accuracy: n(op.pos.accuracy), speed: n(op.pos.speed), course: n(op.pos.course), battery: n(op.pos.battery), charging: op.pos.charging }, "app", dev.g.sharing !== false);
            stored = true;
            news = { familyId: dev.familyId, uid: dev.g.uniqueId, row: row };
        }
    } catch (err) {
        console.log("[Location] Saving the report: " + err.message);
    }

    // 1. Distress call? Trigger it first - independent of whether Traccar is currently responding.
    //    Example (Traccar Client): /?id=123456&lat=49.8728&lon=8.6512&timestamp=1711800000&batt=85&alarm=sos
    try {
        sos = String(flat.alarm || "").trim().toLowerCase() === "sos" || textHasSos(raw) ||
            (() => { try { return hasSos(merged); } catch (err) { return false; } })();
        if (sos) {
            console.log("[Location] SOS received from Traccar Client: " + raw.slice(0, 300));
            sosFromOsmand(merged, raw);
        } else if (/alarm|sos/i.test(raw)) {
            console.log("[Location] Report with an alarm, but no SOS recognised: " + raw.slice(0, 300));
        }
    } catch (err) {
        sosError = err.message;
        console.log("[Location] SOS from Traccar Client: " + err.message);
    }

    // 2. Additionally pass it on unchanged to Traccar (OsmAnd, port 5055) - only if it is running
    let status = stored || !on ? 200 : 502;
    let forwarded = 0;
    if (on && traccarOn()) {
        const url = osmandUrl() + "/" + (params.length ? "?" + params.join("&") : "");
        try {
            const res = $http.send({ url: url, method: (send || e.request.method === "POST") ? "POST" : "GET", headers: headers, body: send, timeout: 5 });
            forwarded = res.statusCode || 0;
            if (!forwarded) traccarGone();
        } catch (err) {
            traccarGone();
            forwarded = 0;
        }
        if (!stored && forwarded) status = forwarded;
    }
    // Stored (or distress call detected) = arrived. Unknown devices: still 200, otherwise
    // the app buffers the report and sends it again endlessly (costs battery) - a note is written to the log.
    if (status >= 400 && ((sos && !sosError) || !known || !traccarOn())) status = 200;
    if (!known) strangerCount(stranger, e);
    logOsmand(merged, raw, sos, status, sosError || (!known ? "The device ID is not set up in pinn." : ""));
    // 3. Other add-ons last: a slow or broken one must never hold up a distress call
    if (news) tellAddons(news.familyId, news.uid, news.row);
    return status;
}

// Does a report from the "Traccar Client" app arrive at the main address ("/" instead of /api/pinn/ortung/osmand)?
// This way it also works if only https://<pinn.> is entered as the server in the app.
function isOsmandRequest(e) {
    try {
        const path = String(e.request.url.path || "");
        if (path !== "/" && path !== "") return false;
        const q = e.request.url.query();
        const id = q.get("id") || q.get("deviceid") || q.get("device_id");
        if (id && (q.get("lat") !== "" || q.get("alarm") !== "" || q.get("latitude") !== "" || q.get("location") !== "")) return true;
        if (e.request.method === "POST") {
            const ct = String(e.request.header.get("Content-Type") || "").toLowerCase();
            if (ct.indexOf("json") >= 0 || ct.indexOf("form") >= 0 || id) return true;
        }
    } catch (err) { /* not a location report */ }
    return false;
}

// ---------------------------------------------------------------------------------------------
// Push
// ---------------------------------------------------------------------------------------------
function usersOfFamily(familyId) {
    let recs = [];
    try { recs = $app.findRecordsByFilter(USERS, "family = {:f}", "", 0, 0, { f: String(familyId) }); } catch (e) { recs = []; }
    return recs.filter(r => r.getString("role") !== "guest").map(r => ({ id: r.id, member: r.getString("member"), name: r.getString("username") }));
}
// Push texts are built in English and shown in the language of the recipient (pinn-pushtext.js). msg.raw: already in that language
function pt(key, vals) { return require(`${__hooks}/pinn-pushtext.js`).text(key, vals); }
function sendPush(userId, msg) {
    try {
        const m = { title: msg.title, text: msg.text, url: msg.url || "/", tag: msg.tag || "", urgency: "high" };
        if (msg.raw) m.raw = true;
        require(`${__hooks}/pinn-push.js`).notifyUser(userId, m);
    } catch (e) { console.log("[Location] Push failed: " + e.message); }
}

// ---------------------------------------------------------------------------------------------
// SOS from devices (the alarm itself: core, pinn-sos.js)
// ---------------------------------------------------------------------------------------------

// alarm=sos anywhere in the report (old app: parameter, new app: JSON, also nested)
function hasSos(obj, depth) {
    depth = depth || 0;
    if (!obj || typeof obj !== "object" || depth > 4) return false;
    return Object.keys(obj).some(k => {
        const v = obj[k];
        const key = String(k).toLowerCase();
        if ((key === "alarm" || key === "event") && typeof v === "string" && /(^|[,;\s])sos($|[,;\s])/i.test(v)) return true;
        if (key === "sos" && (v === true || v === "true" || v === 1 || v === "1")) return true;
        if (v && typeof v === "object") return hasSos(v, depth + 1);
        return false;
    });
}
// The whole report as text (address line + content) - also finds "alarm=sos" in nested fields
// or fields packed as text (e.g. location={"extras":{"alarm":"sos"}})
function rawRequestText(e, flat, body) {
    const parts = [];
    try { parts.push(String(e.request.url.rawQuery || "")); } catch (err) { /* ignore */ }
    try { parts.push(JSON.stringify(flat || {})); } catch (err) { /* ignore */ }
    try { parts.push(JSON.stringify(body || {})); } catch (err) { /* ignore */ }
    let t = parts.join(" ");
    try { t += " " + decodeURIComponent(t.replace(/\+/g, " ")); } catch (err) { /* ignore */ }
    return t;
}
function textHasSos(t) {
    t = String(t || "");
    return /(^|[?&\s{,])["']?(alarm|event|alarmtype)["']?\s*[:=]\s*["']?sos(["'&,}\s]|$)/i.test(t) ||
        /\\?"(alarm|event)\\?"\s*:\s*\\?"sos\\?"/i.test(t);
}
// Unpack fields that arrive as JSON text
function unpack(v) {
    if (typeof v !== "string") return v;
    const t = v.trim();
    if (t.charAt(0) !== "{" && t.charAt(0) !== "[") return v;
    try { return JSON.parse(t); } catch (e) { return v; }
}
// Log of the latest reports (in memory only) - for Settings → Location
function logOsmand(m, raw, sos, status, problem) {
    try {
        const store = $app.store();
        let list = [];
        try { list = store.get("pinnOsmandLog") || []; } catch (e) { list = []; }
        const keys = Object.keys(m || {}).slice(0, 25);
        const am = /["']?(alarm|event)["']?\s*[:=]\s*["']?([A-Za-z0-9_-]{1,30})/i.exec(String(raw || ""));
        list.push({
            time: Date.now(), uid: String((m && (m.id || m.deviceid || m.device_id || m.deviceId)) || "").slice(0, 64),
            fields: keys.join(", "), alarm: am ? am[1] + "=" + am[2] : "", sos: !!sos, status: status, problem: problem || "",
        });
        store.set("pinnOsmandLog", list.slice(-40));
    } catch (e) { /* ignore */ }
}
function firstNum() {
    for (let i = 0; i < arguments.length; i++) {
        const v = arguments[i];
        if (v === undefined || v === null || v === "") continue;
        const n = Number(v);
        if (isFinite(n)) return n;
    }
    return NaN;
}
function parseTime(v) {
    if (v === undefined || v === null || v === "") return 0;
    const n = Number(v);
    if (isFinite(n) && n > 0) return n < 1e11 ? n * 1000 : n; // seconds or milliseconds
    const t = Date.parse(String(v));
    return isFinite(t) ? t : 0;
}

// Read position and device ID from the report of the "Traccar Client" app
// Compare device IDs tolerantly (spaces, upper/lower case)
function sameUid(a, b) {
    const x = String(a == null ? "" : a).replace(/\s+/g, "").toLowerCase();
    return !!x && x === String(b == null ? "" : b).replace(/\s+/g, "").toLowerCase();
}

function sosFromOsmand(m, raw) {
    let loc = unpack(m.location);
    if (Array.isArray(loc)) loc = loc[loc.length - 1];
    if (!loc || typeof loc !== "object") loc = {};
    const coords = (loc.coords && typeof loc.coords === "object") ? loc.coords : {};
    let uniqueId = String(m.id || m.deviceid || m.device_id || m.deviceId || loc.device_id || "").trim();
    if (!uniqueId) {
        const r = /["']?(device_id|deviceid|id)["']?\s*[:=]\s*["']?([A-Za-z0-9._:-]{3,64})/i.exec(String(raw || ""));
        if (r) uniqueId = r[2];
    }
    if (!uniqueId) throw new Error("SOS received without a device ID.");
    const lat = firstNum(m.lat, m.latitude, coords.latitude);
    const lon = firstNum(m.lon, m.lng, m.longitude, coords.longitude);
    const accuracy = firstNum(m.accuracy, m.hdop && Number(m.hdop) * 5, coords.accuracy);
    const time = parseTime(m.timestamp || loc.timestamp) || Date.now();
    let pos = null;
    if (isFinite(lat) && isFinite(lon) && !(lat === 0 && lon === 0)) {
        pos = { lat: lat, lon: lon, accuracy: isFinite(accuracy) ? Math.round(accuracy) : null, time: Math.min(time, Date.now()) };
    }
    const fam = allCfgs().find(f => f.cfg.devices.some(g => sameUid(g.uniqueId, uniqueId)));
    if (!fam) throw new Error("SOS from the unknown device \"" + uniqueId.slice(0, 40) + "\" - compare the device ID in Traccar Client and in pinn.");
    const g = fam.cfg.devices.find(x => sameUid(x.uniqueId, uniqueId));
    if (!pos) pos = livePos(g);
    triggerSos(fam.familyId, g.id, pos, "app");
}

function livePos(g) {
    if (!g) return null;
    try {
        const p = posOf(positionsAll(true), g);
        return p ? { lat: p.lat, lon: p.lon, accuracy: p.accuracy, time: p.time, battery: p.battery } : null;
    } catch (e) { return null; }
}

// Short address ("Musterstraße 5, 12345 Musterstadt"), wait 5 seconds at most
function shortAddress(lat, lon) { return require(`${__hooks}/pinn-map.js`).shortAddress(lat, lon); }

function memberName(familyId, memberId, fallback) {
    try {
        const lib = require(`${__hooks}/pinn-users.js`);
        const members = (lib.loadFamilyDataFor(familyId) || {}).members || [];
        const m = members.find(x => x.id === memberId);
        if (m && m.name) return String(m.name);
    } catch (e) { /* device name */ }
    return fallback || pt("push.word.someone");
}
function hhmm(ms) {
    const t = new Date(ms + tzOffset(ms));
    return ("0" + t.getUTCHours()).slice(-2) + ":" + ("0" + t.getUTCMinutes()).slice(-2);
}

// Triggers an SOS or updates a running one. source: "app" | "traccar" | "pinn"
// Returns the ID of the distress call.
// Against duplicate alarms:
//  - Lock per family: passing on (Traccar Client) and the per-minute check (Traccar event) can
//    run at the same time. Without a lock, neither saw the other's distress call and both
//    created their own - with their own push message.
//  - The distress call is saved BEFORE the address is looked up (up to 5 s) and push is sent.
//  - The same report once more (same timestamp of the position): Traccar Client repeats on
//    a bad network or delivers buffered reports later, Traccar additionally reports them as an
//    event and as a position. This also applies after the all-clear - no new alarm.
//  - "count" (the app shows the popup again) only increases if it was really pressed again
//    and therefore a new push message goes out as well.
function triggerSos(familyId, deviceId, pos, source) {
    const g = loadCfg(familyId).devices.find(x => x.id === deviceId);
    if (!g) return "";
    return require(`${__hooks}/pinn-sos.js`).trigger(familyId, { memberId: g.memberId, device: g.id, name: g.name, pos: pos, source: source });
}

// Safety net: alarm events "sos" from Traccar (sent directly or GPS tracker)
function checkSosEvents() {
    if (!traccarOn()) return;
    const fams = allCfgs().filter(f => f.cfg.devices.some(g => g.traccarId));
    if (!fams.length) return;
    const byTraccar = {};
    fams.forEach(f => f.cfg.devices.forEach(g => { if (g.traccarId) byTraccar[g.traccarId] = { familyId: f.familyId, g: g }; }));
    const ids = Object.keys(byTraccar);
    const now = Date.now();
    const from = new Date(now - SOS_EVENT_MAX_MS).toISOString(), to = new Date(now + 60 * 1000).toISOString();
    let list = [];
    try {
        list = api("GET", "/api/reports/events?" + ids.map(id => "deviceId=" + Number(id)).join("&") + "&type=alarm&from=" + encodeURIComponent(from) + "&to=" + encodeURIComponent(to)) || [];
    } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];
    const st = readJsonFile(STATUS_FILE) || {};
    let changed = false;
    // Additionally: the latest position of a device carries alarm=sos (in case Traccar does not create an event)
    let positions = [];
    try { positions = positionsAll(true); } catch (e) { positions = []; }
    positions.forEach(p => {
        // Age since arrival at Traccar - the phone's GPS time can be minutes old indoors
        if (!/sos/i.test(p.alarm || "") || now - (p.server || p.time) > SOS_EVENT_MAX_MS) return;
        const hit = byTraccar[p.traccarId];
        if (!hit) return;
        const key = "sosev|p" + p.traccarId + "-" + p.time;
        if (st[key]) return;
        st[key] = now;
        changed = true;
        try { triggerSos(hit.familyId, hit.g.id, { lat: p.lat, lon: p.lon, accuracy: p.accuracy, time: p.time, battery: p.battery }, "traccar"); } catch (e) { console.log("[Location] Triggering the SOS: " + e.message); }
    });
    list.forEach(ev => {
        const attr = ev && ev.attributes ? ev.attributes : {};
        if (!/sos/i.test(String(attr.alarm || ""))) return;
        const key = "sosev|" + ev.id;
        if (st[key]) return;
        st[key] = now;
        changed = true;
        const t = Date.parse(ev.eventTime || ev.serverTime || "") || now;
        if (now - t > SOS_EVENT_MAX_MS) return;
        const hit = byTraccar[ev.deviceId];
        if (!hit) return;
        let pos = null;
        if (ev.positionId) {
            try {
                const ps = api("GET", "/api/positions?id=" + Number(ev.positionId)) || [];
                const p = Array.isArray(ps) ? ps[0] : null;
                if (p && isFinite(p.latitude) && !(p.latitude === 0 && p.longitude === 0)) {
                    pos = { lat: Number(p.latitude), lon: Number(p.longitude), accuracy: isFinite(p.accuracy) && Number(p.accuracy) > 0 ? Math.round(Number(p.accuracy)) : null, time: Date.parse(p.fixTime || p.deviceTime || "") || t };
                }
            } catch (e) { pos = null; }
        }
        if (!pos) pos = livePos(hit.g);
        try { triggerSos(hit.familyId, hit.g.id, pos, "traccar"); } catch (e) { console.log("[Location] Triggering the SOS: " + e.message); }
    });
    // remove old markers
    Object.keys(st).forEach(k => {
        if (k.indexOf("sosev|") === 0 && now - Number(st[k] || 0) > 60 * 60 * 1000) { delete st[k]; changed = true; }
    });
    if (changed) writeJsonFile(STATUS_FILE, st);
}


// For the app: running and just finished SOS of the own family, with the current location -
// plus the running ways home (and those finished in the last hour)
function sosExtras(e, familyId, now) {
    const out = { waysHome: [] };
    if (!familyId || !isOn()) return out;
    const cfg = loadCfg(familyId);
    now = now || Date.now();
    const hwActiveIds = Object.keys(cfg.onWay || {}).filter(k => {
        const u = cfg.onWay[k];
        return u && now - Number(u.since || 0) < ON_WAY_MAX_MS && cfg.devices.some(g => g.id === k);
    });
    const hwEnded = (cfg.waysHome || []).filter(h => h.reason !== "expired" && now - Number(h.end || 0) < WAY_HOME_SHOW_MS && !hwActiveIds.some(k => wayHomeId(k, cfg.onWay[k].since) === h.id));
    try { out.shops = shopsHere(familyId, cfg, memberOf(e), now); } catch (err) { out.shops = []; }
    const home = cfg.places.find(o => o.home) || null;
    if (home) out.home = { lat: Number(home.lat), lon: Number(home.lon), radius: Number(home.radius || 150) };
    if (!hwActiveIds.length && !hwEnded.length) return out;
    let positions = [];
    if (hwActiveIds.length) { try { positions = positionsAll(false); } catch (err) { positions = []; } }
    hwActiveIds.forEach(k => {
        const u = cfg.onWay[k];
        const g = cfg.devices.find(x => x.id === k);
        const row = {
            id: wayHomeId(k, u.since), device: k, memberId: g.memberId, name: u.name || g.name,
            since: Number(u.since), active: true, current: null, distance: null,
        };
        const p = posOf(positions, g);
        if (p && Number(p.time || 0) > Number(u.since) - 30 * 60 * 1000) {
            row.current = { lat: p.lat, lon: p.lon, accuracy: p.accuracy, time: p.time, battery: p.battery, charging: p.charging, speed: p.speed, address: currentAddress("hw-" + k, p.lat, p.lon) };
            if (home) row.distance = Math.round(distM(p.lat, p.lon, Number(home.lat), Number(home.lon)));
        }
        out.waysHome.push(row);
    });
    hwEnded.forEach(h => out.waysHome.push({
        id: h.id, device: h.device, memberId: h.memberId, name: h.name || "",
        since: h.since, end: h.end, reason: h.reason, minutes: h.minutes, active: false,
    }));
    return out;
}
// Current location of a person during an SOS (core, pinn-sos.js): the device of the distress call, otherwise the device of
// the member with the newest report - also if the person does not share the location otherwise
function sosLivePos(familyId, who) {
    if (!familyId || !isOn() || !who) return null;
    const cfg = loadCfg(familyId);
    let positions = [];
    try { positions = positionsAll(false); } catch (err) { positions = []; }
    const list = who.device ? cfg.devices.filter(g => g.id === who.device) : [];
    const devs = list.length ? list : cfg.devices.filter(g => who.memberId && g.memberId === who.memberId);
    let best = null;
    devs.forEach(g => {
        const p = posOf(positions, g);
        if (p && (!best || Number(p.time || 0) > Number(best.time || 0))) best = p;
    });
    return best ? { lat: best.lat, lon: best.lon, accuracy: best.accuracy, time: best.time, battery: best.battery, speed: best.speed } : null;
}
// SOS button in pinn. (core): the own phone and its last report (no device is created for it)
function sosButtonPos(familyId, memberId) {
    if (!familyId || !memberId || !isOn()) return null;
    const cfg = loadCfg(familyId);
    const g = cfg.devices.find(x => x.memberId === memberId && x.type === "phone") || cfg.devices.find(x => x.memberId === memberId);
    if (!g) return null;
    return { device: g.id, name: g.name, pos: livePos(g) };
}
// Stores within whose radius the own phone currently is (state of the per-minute schedule) - for the
// shopping notice at the top of the app. Only as long as the last position is fresh enough.
function shopsHere(familyId, cfg, me, now) {
    if (!me) return [];
    const shops = cfg.places.filter(o => o.shop && o.remind !== false);
    if (!shops.length) return [];
    const mine = cfg.devices.filter(g => g.memberId === me && g.sharing !== false);
    if (!mine.length) return [];
    const st = readJsonFile(STATUS_FILE) || {};
    const out = [];
    mine.forEach(g => {
        const pz = Number(st["pos|" + familyId + "|" + g.id] || 0);
        if (!pz || now - pz > SHOP_HERE_MAX_MS) return;
        shops.forEach(o => {
            if (st["in|" + familyId + "|" + g.id + "|" + o.id] !== 1) return;
            if (out.some(x => x.shop === o.shop)) return;
            out.push({ shop: o.shop, place: o.id, name: o.name || "", since: Number(st["since|" + familyId + "|" + g.id + "|" + o.id] || 0) });
        });
    });
    return out;
}
// Address of the current location: only look it up again if the person has moved (spares Nominatim)
function currentAddress(key, lat, lon) { return require(`${__hooks}/pinn-map.js`).currentAddress(key, lat, lon); }

// Log of the latest reports of the own devices (admins only)
function osmandLog(e) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId || !lib.isAdmin(e)) throw fail("not_allowed", "Admins only.");
    const cfg = loadCfg(familyId);
    const uids = cfg.devices.map(g => g.uniqueId);
    let list = [];
    try { list = $app.store().get("pinnOsmandLog") || []; } catch (err) { list = []; }
    const out = list.filter(x => uids.indexOf(x.uid) >= 0 || (x.sos && !x.uid) || (x.problem && x.sos)).slice(-20).reverse().map(x => {
        const g = cfg.devices.find(d => d.uniqueId === x.uid);
        return Object.assign({}, x, { device: g ? g.id : "", name: g ? g.name : "" });
    });
    return { reports: out, now: Date.now() };
}

// SOS test (admins only): same procedure as a real distress call, but push and popup only for me
function sosTest(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId || !lib.isAdmin(e)) throw fail("not_allowed", "Admins only.");
    const cfg = loadCfg(familyId);
    const g = cfg.devices.find(x => x.id === cleanId(body.device)) || cfg.devices[0];
    if (!g) throw fail("no_device", "No device is set up yet.");
    return require(`${__hooks}/pinn-sos.js`).addTest(familyId, e.auth.id, { memberId: g.memberId, device: g.id, name: g.name, pos: livePos(g) });
}


// ---------------------------------------------------------------------------------------------
// Schedule (every minute): arriving at / leaving places, way home
// ---------------------------------------------------------------------------------------------
// If the previous run is still going (slow push delivery, Traccar, address search), this one is
// skipped. Otherwise two runs see the same arrival and send the message twice.
// ---------------------------------------------------------------------------------------------
// "Are you going shopping?" - push on arriving at the store (in the profile's language)
// ---------------------------------------------------------------------------------------------
function langOfUser(userId) {
    try { return require(`${__hooks}/pinn-pushtext.js`).langOfUser($app.findRecordById(USERS, userId)); } catch (e) { return "en"; }
}
const SHOP_TEXT = {
    de: { at: "Du bist bei {shop}", ask: "gehst du einkaufen?", item1: "1 Artikel auf der Liste", items: "{n} Artikel auf der Liste",
          planned: "Geplant: {title}", tap1: "Tippe hier für die Einkaufsliste.", tapN: "Tippe hier für die Einkaufslisten.", and: " und " },
    en: { at: "You're at {shop}", ask: "going shopping?", item1: "1 item on the list", items: "{n} items on the list",
          planned: "Planned: {title}", tap1: "Tap here for the shopping list.", tapN: "Tap here for the shopping lists.", and: " and " },
    fr: { at: "Tu es chez {shop}", ask: "tu fais les courses ?", item1: "1 article sur la liste", items: "{n} articles sur la liste",
          planned: "Prévu : {title}", tap1: "Touche ici pour la liste de courses.", tapN: "Touche ici pour les listes de courses.", and: " et " },
    es: { at: "Estás en {shop}", ask: "¿vas a hacer la compra?", item1: "1 artículo en la lista", items: "{n} artículos en la lista",
          planned: "Planeado: {title}", tap1: "Toca aquí para la lista de la compra.", tapN: "Toca aquí para las listas de la compra.", and: " y " },
    it: { at: "Sei da {shop}", ask: "vai a fare la spesa?", item1: "1 articolo nella lista", items: "{n} articoli nella lista",
          planned: "Previsto: {title}", tap1: "Tocca qui per la lista della spesa.", tapN: "Tocca qui per le liste della spesa.", and: " e " },
    pt: { at: "Você está em {shop}", ask: "vai fazer compras?", item1: "1 item na lista", items: "{n} itens na lista",
          planned: "Planejado: {title}", tap1: "Toque aqui para ver a lista de compras.", tapN: "Toque aqui para ver as listas de compras.", and: " e " },
    zh: { at: "你在 {shop}", ask: "要去购物吗？", item1: "清单上有 1 项", items: "清单上有 {n} 项",
          planned: "已计划：{title}", tap1: "点按这里查看购物清单。", tapN: "点按这里查看购物清单。", and: "和" },
    ja: { at: "{shop}にいます", ask: "買い物しますか？", item1: "リストに1件", items: "リストに{n}件",
          planned: "予定：{title}", tap1: "タップすると買い物リストを開きます。", tapN: "タップすると買い物リストを開きます。", and: "と" },
    ko: { at: "{shop}에 있어요", ask: "장 볼까요?", item1: "목록에 1개", items: "목록에 {n}개",
          planned: "계획: {title}", tap1: "여기를 탭하면 장보기 목록이 열려요.", tapN: "여기를 탭하면 장보기 목록이 열려요.", and: ", " },
    ru: { at: "Вы здесь: {shop}", ask: "идёте за покупками?", item1: "в списке 1 позиция", items: "в списке позиций: {n}",
          planned: "Запланировано: {title}", tap1: "Нажмите, чтобы открыть список покупок.", tapN: "Нажмите, чтобы открыть списки покупок.", and: " и " },
    nl: { at: "Je bent bij {shop}", ask: "ga je boodschappen doen?", item1: "1 artikel op de lijst", items: "{n} artikelen op de lijst",
          planned: "Gepland: {title}", tap1: "Tik hier voor de boodschappenlijst.", tapN: "Tik hier voor de boodschappenlijsten.", and: " en " },
    tr: { at: "Buradasın: {shop}", ask: "alışverişe mi çıkıyorsun?", item1: "listede 1 ürün", items: "listede {n} ürün",
          planned: "Planlanan: {title}", tap1: "Alışveriş listesi için buraya dokun.", tapN: "Alışveriş listeleri için buraya dokun.", and: " ve " },
    pl: { at: "Jesteś w: {shop}", ask: "idziesz na zakupy?", item1: "1 pozycja na liście", items: "pozycje na liście: {n}",
          planned: "Zaplanowano: {title}", tap1: "Dotknij, aby zobaczyć listę zakupów.", tapN: "Dotknij, aby zobaczyć listy zakupów.", and: " i " },
    uk: { at: "Ти тут: {shop}", ask: "ідеш за покупками?", item1: "у списку 1 позиція", items: "у списку позицій: {n}",
          planned: "Заплановано: {title}", tap1: "Торкнись, щоб відкрити список покупок.", tapN: "Торкнись, щоб відкрити списки покупок.", and: " і " },
    cs: { at: "Jsi v obchodě: {shop}", ask: "jdeš nakupovat?", item1: "na seznamu 1 položka", items: "položek na seznamu: {n}",
          planned: "Naplánováno: {title}", tap1: "Klepnutím zobrazíš nákupní seznam.", tapN: "Klepnutím zobrazíš nákupní seznamy.", and: " a " },
    sv: { at: "Du är hos {shop}", ask: "ska du handla?", item1: "1 vara på listan", items: "{n} varor på listan",
          planned: "Planerat: {title}", tap1: "Tryck här för inköpslistan.", tapN: "Tryck här för inköpslistorna.", and: " och " },
    da: { at: "Du er hos {shop}", ask: "skal du handle?", item1: "1 vare på listen", items: "{n} varer på listen",
          planned: "Planlagt: {title}", tap1: "Tryk her for at se indkøbslisten.", tapN: "Tryk her for at se indkøbslisterne.", and: " og " },
    nb: { at: "Du er hos {shop}", ask: "skal du handle?", item1: "1 vare på listen", items: "{n} varer på listen",
          planned: "Planlagt: {title}", tap1: "Trykk her for å se handlelisten.", tapN: "Trykk her for å se handlelistene.", and: " og " },
    fi: { at: "Olet täällä: {shop}", ask: "ostoksilla?", item1: "1 tuote listalla", items: "{n} tuotetta listalla",
          planned: "Suunniteltu: {title}", tap1: "Napauta tästä nähdäksesi ostoslistan.", tapN: "Napauta tästä nähdäksesi ostoslistat.", and: " ja " },
    hu: { at: "Itt vagy: {shop}", ask: "bevásárlás?", item1: "1 tétel a listán", items: "{n} tétel a listán",
          planned: "Tervezve: {title}", tap1: "Koppints a bevásárlólista megtekintéséhez.", tapN: "Koppints a bevásárlólisták megtekintéséhez.", and: " és " },
};
function shopPushText(lang, items, deviceId) {
    const T = SHOP_TEXT[lang] || SHOP_TEXT.en;
    const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : ""));
    const names = items.map(x => x.o.name || "");
    const nameText = names.length > 1 ? names.slice(0, -1).join(", ") + T.and + names[names.length - 1] : names[0];
    const title = "🛒 " + fill(T.at, { shop: nameText }) + " – " + T.ask;
    if (items.length === 1) {
        const x = items[0];
        const parts = [];
        if (x.openCount > 0) parts.push(x.openCount === 1 ? T.item1 : fill(T.items, { n: x.openCount }));
        if (x.plan && x.plan.title) parts.push(fill(T.planned, { title: x.plan.title }));
        return {
            title: title,
            text: (parts.length ? parts.join(" · ") + ". " : "") + T.tap1,
            url: "/?list=" + encodeURIComponent(x.o.shop), tag: "shop-" + deviceId, raw: true,
        };
    }
    const parts = items.filter(x => x.openCount > 0).map(x => (x.o.name || "") + " " + x.openCount);
    return {
        title: title,
        text: (parts.length ? parts.join(" · ") + ". " : "") + T.tapN,
        url: "/?shopping=1", tag: "shop-" + deviceId, raw: true,
    };
}

function runCron() {
    let store = null;
    try { store = $app.store(); } catch (e) { store = null; }
    if (store) {
        let t = 0;
        try { t = Number(store.get(CRON_LOCK) || 0); } catch (e) { t = 0; }
        if (t && Date.now() - t < CRON_LOCK_MS) { console.log("[Location] The schedule is still running - this run is skipped."); return; }
        try { store.set(CRON_LOCK, Date.now()); } catch (e) { /* ignore */ }
    }
    try {
        runCronInner();
    } finally {
        if (store) { try { store.remove(CRON_LOCK); } catch (e) { /* ignore */ } }
    }
}

// Saves what the schedule changed on the CURRENT state. The schedule read the data at the
// start; a distress call, a way home that was just started or ended, new places or plans
// from the meantime must not be overwritten in the process.
function saveCronCfg(familyId, cfg, endedWays, planIdsBefore, endedShares) {
    withLock(lockKey(familyId), () => {
        const cur = loadCfg(familyId);
        // Share "until I am home" ended (only if it has not been switched on again in the meantime)
        (endedShares || []).forEach(b => {
            const g = cur.devices.find(x => x.id === b.k);
            if (!g || !g.endAtHome || Number(g.sharedSince || 0) !== b.since) return;
            g.sharing = false; g.until = 0; g.endAtHome = false; g.sharedSince = 0;
        });
        // ways home ended by the schedule (only if not restarted in the meantime)
        endedWays.forEach(b => {
            const u = cur.onWay[b.k];
            if (!u) return;
            if (b.since !== null && Number(u.since) !== b.since) return;
            const g = cur.devices.find(x => x.id === b.k);
            if (g && u.sharingBefore === false) g.sharing = false;
            if (g && u.sinceBefore !== undefined) g.sharedSince = Number(u.sinceBefore || 0);
            delete cur.onWay[b.k];
        });
        const curIds = {};
        cur.waysHome.forEach(h => { curIds[h.id] = true; });
        cfg.waysHome.forEach(h => {
            if (curIds[h.id]) return;
            const u = cur.onWay[h.device];
            if (u && wayHomeId(h.device, u.since) === h.id) return;
            cur.waysHome.push(h);
        });
        // Plans: state of the schedule (visited, reminded ...), remove ticked-off ones, keep new ones from the app
        const now = {};
        cfg.plans.forEach(p => { now[p.task] = p; });
        const removed = {};
        planIdsBefore.forEach(id => { if (!now[id]) removed[id] = true; });
        cur.plans = cur.plans.filter(p => !removed[p.task]).map(p => now[p.task] || p);
        const doneIds = {};
        cur.done.forEach(x => { doneIds[x.task] = true; });
        cfg.done.forEach(x => { if (!doneIds[x.task]) cur.done.push(x); });
        saveCfg(familyId, cur);
    });
}

function runCronInner() {
    try { checkSosEvents(); } catch (e) { console.log("[Location] SOS check: " + e.message); }
    // switched off: only the distress calls of GPS trackers (above) - no places, shares or shopping trips
    if (!isOn()) return;
    const all = allCfgs();
    try { expireShares(all, Date.now()); } catch (e) { console.log("[Location] Shares: " + e.message); }
    const fams = all.filter(f => f.cfg.devices.length && (f.cfg.places.length || Object.keys(f.cfg.onWay || {}).length));
    if (!fams.length) return;
    let positions;
    try { positions = positionsAll(true); } catch (e) { return; }
    const st = readJsonFile(STATUS_FILE) || {};
    let stChanged = false;
    const now = Date.now();

    fams.forEach(f => {
        const familyId = f.familyId, cfg = f.cfg;
        useClockOf(familyId);
        let cfgChanged = false;
        const planIdsBefore = cfg.plans.map(p => p.task);
        const endedWays = []; // { k: device ID, since } - ways home ended by the schedule
        const endedShares = []; // { k: device ID, since } - share "until I am home" ended
        let users = null;
        const getUsers = () => users || (users = usersOfFamily(familyId));

        // End expired ways home
        Object.keys(cfg.onWay || {}).forEach(k => {
            const u = cfg.onWay[k];
            if (!u || now - Number(u.since || 0) > ON_WAY_MAX_MS || !cfg.devices.some(g => g.id === k)) {
                endedWays.push({ k: k, since: u ? Number(u.since) : null });
                if (u && cfg.devices.some(g => g.id === k)) endWayHome(cfg, k, "expired", now);
                else delete cfg.onWay[k];
                cfgChanged = true;
            }
        });

        cfg.devices.forEach(g => {
            if (g.sharing === false) return;
            const p = posOf(positions, g);
            if (!p || now - p.time > EVENT_MAX_AGE_MS) return;
            if (p.accuracy !== null && p.accuracy > 500) return;
            const posKey = "pos|" + familyId + "|" + g.id;
            const isNew = !(st[posKey] && st[posKey] >= p.time);
            if (isNew) {
                st[posKey] = p.time;
                stChanged = true;
                const onWay = cfg.onWay && cfg.onWay[g.id];
                const inShop = []; // just arrived: stores with an open list or a planned shopping trip
                cfg.places.forEach(o => {
                    const key = "in|" + familyId + "|" + g.id + "|" + o.id;
                    const sinceKey = "since|" + familyId + "|" + g.id + "|" + o.id;
                    const dwKey = "dw|" + familyId + "|" + g.id + "|" + o.id;
                    const d = distM(p.lat, p.lon, Number(o.lat), Number(o.lon));
                    const r = Number(o.radius || 150);
                    const buffer = 40 + Math.min(p.accuracy || 0, 120) * 0.5;
                    const prev = st[key];
                    let inside = prev;
                    if (d <= r) inside = 1;
                    // Leaving only if the position is surely outside even with its inaccuracy -
                    // an inaccurate outlier (e.g. ± 300 m inside the house) would otherwise trigger "left" and right
                    // after it a second "arrived"
                    else if (d > r + buffer && (!p.accuracy || d - p.accuracy > r)) inside = 0;
                    if (inside === undefined || inside === prev) return;
                    st[key] = inside;
                    // Dwell time (stores only): remember the start or reset on leaving
                    if (o.shop) {
                        if (inside === 1) st[sinceKey] = p.time;
                        else { delete st[sinceKey]; delete st[dwKey]; }
                    }
                    if (prev === undefined) return; // first observation: only remember
                    // Share "until I am home": ends on arrival (not during a way home -
                    // that ends itself there and restores the share)
                    if (inside === 1 && o.home && g.endAtHome && g.sharing !== false && !(cfg.onWay && cfg.onWay[g.id])) {
                        endedShares.push({ k: g.id, since: Number(g.sharedSince || 0) });
                        g.endAtHome = false;
                        cfgChanged = true;
                        getUsers().filter(u => u.member === g.memberId).forEach(u => sendPush(u.id, {
                            title: "🏠 " + pt("push.share.welcomeHome"),
                            text: pt("push.share.endedHome"),
                            url: "/?family=" + encodeURIComponent(g.memberId), tag: "location-share-" + g.id,
                        }));
                    }
                    // Store: "Are you going shopping?" as soon as the list has something on it or a shopping trip
                    // is planned there (collected - several stores nearby = one message, see below)
                    if (inside === 1 && o.shop && o.remind !== false && !inShop.some(x => x.o.shop === o.shop)) {
                        const plan = cfg.plans.find(x => x.lists.indexOf(o.shop) >= 0 && !(x.visited && x.visited[o.shop]));
                        const openCount = Number((cfg.open || {})[o.shop] || 0);
                        const planIsNew = !!plan && !(plan.reminded && plan.reminded[o.shop]);
                        const lpKey = "lp|" + familyId + "|" + g.id + "|" + o.shop;
                        if ((openCount > 0 || planIsNew) && now - Number(st[lpKey] || 0) >= SHOP_PUSH_PAUSE_MS) {
                            st[lpKey] = now;
                            stChanged = true;
                            if (plan) {
                                if (!plan.reminded) plan.reminded = {};
                                plan.reminded[o.shop] = now;
                                cfgChanged = true;
                            }
                            inShop.push({ o: o, openCount: openCount, plan: plan || null });
                        }
                    }
                    const watched = !Array.isArray(o.devices) || !o.devices.length || o.devices.indexOf(g.id) >= 0;
                    const arrKey = "arr|" + familyId + "|" + g.id + "|" + o.id;
                    const leftKey = "left|" + familyId + "|" + g.id + "|" + o.id;
                    // Way home ended
                    if (inside === 1 && o.home && onWay && cfg.onWay[g.id]) {
                        endedWays.push({ k: g.id, since: Number(onWay.since) });
                        const hw = endWayHome(cfg, g.id, "arrived", now);
                        const mins = hw ? hw.minutes : 1;
                        const who = (hw && hw.name) || g.name;
                        cfgChanged = true;
                        // the normal "arrived at home" message is dropped (otherwise it would come twice)
                        st[arrKey] = now;
                        stChanged = true;
                        getUsers().filter(u => u.member !== g.memberId).forEach(u => sendPush(u.id, {
                            title: "🏠 " + pt("push.wayHome.arrived", { name: who }),
                            text: pt("push.wayHome.ended", { info: mins >= 60 ? pt("push.durHM", { h: Math.floor(mins / 60), m: mins % 60 }) : pt("push.durMin", { n: mins }) }),
                            url: hw ? "/?wayHome=" + encodeURIComponent(hw.id) : "/?family=" + encodeURIComponent(g.memberId),
                            tag: "location-way-" + g.id,
                        }));
                        return;
                    }
                    if (!watched) return;
                    if ((inside === 1 && !o.arrive) || (inside === 0 && !o.leave)) return;
                    if (inside === 1) {
                        // just reported (way-home arrival or a short GPS jump out and back)
                        if (now - Number(st[arrKey] || 0) < PUSH_PAUSE_MS) return;
                        st[arrKey] = now;
                    } else {
                        if (now - Number(st[arrKey] || 0) < JUMP_MS) return;
                        if (now - Number(st[leftKey] || 0) < PUSH_PAUSE_MS) return;
                        st[leftKey] = now;
                    }
                    stChanged = true;
                    const text = inside === 1
                        ? (o.home ? pt("push.place.arrivedHome", { name: g.name }) : pt("push.place.arrivedAt", { name: g.name, place: o.name }))
                        : (o.home ? pt("push.place.leftHome", { name: g.name }) : pt("push.place.left", { name: g.name, place: o.name }));
                    getUsers()
                        .filter(u => u.member !== g.memberId)
                        .filter(u => !Array.isArray(o.recipients) || !o.recipients.length || o.recipients.indexOf(u.id) >= 0)
                        .forEach(u => sendPush(u.id, {
                            title: (o.emoji || "📍") + " " + o.name,
                            text: pt("push.place.titleTime", { title: text, time: hhmm(p.time) }),
                            url: "/?family=" + encodeURIComponent(g.memberId), tag: "location-" + g.id + "-" + o.id,
                        }));
                });
                if (inShop.length) {
                    getUsers().filter(u => u.member === g.memberId).forEach(u => {
                        try { sendPush(u.id, shopPushText(langOfUser(u.id), inShop, g.id)); } catch (err) { console.log("[Location] Shopping push: " + err.message); }
                    });
                }
            }
            // Dwelling in the store (also without a new position: the phone rarely reports while standing still)
            cfg.places.forEach(o => {
                if (!o.shop || o.tickOff === false) return;
                const key = "in|" + familyId + "|" + g.id + "|" + o.id;
                const sinceKey = "since|" + familyId + "|" + g.id + "|" + o.id;
                const dwKey = "dw|" + familyId + "|" + g.id + "|" + o.id;
                if (st[key] !== 1 || !st[sinceKey] || st[dwKey]) return;
                const end = Math.min(now, p.time + STAY_POS_MAX_MS);
                const mins = (end - Number(st[sinceKey])) / 60000;
                if (mins < Number(o.stay || 10)) return;
                st[dwKey] = now;
                stChanged = true;
                if (markShopVisit(cfg, o, g, mins, now)) cfgChanged = true;
            });
        });
        // All stores of a planned shopping trip visited -> tick off the task
        if (cfg.plans.length && completePlans(familyId, cfg, getUsers, now)) cfgChanged = true;
        if (cfgChanged) { try { saveCronCfg(familyId, cfg, endedWays, planIdsBefore, endedShares); } catch (e) { console.log("[Location] Saving failed: " + e.message); } }
    });

    // Occasionally remove old entries (deleted devices/places)
    if (Math.random() < 0.02) {
        const valid = {};
        fams.forEach(f => f.cfg.devices.forEach(g => { valid[f.familyId + "|" + g.id] = true; }));
        Object.keys(st).forEach(k => {
            if (k.indexOf("sosev|") === 0) return; // checkSosEvents manages this itself
            const parts = k.split("|");
            if (!valid[parts[1] + "|" + parts[2]]) { delete st[k]; stChanged = true; }
        });
    }
    if (stChanged) {
        // checkSosEvents may already have changed the file in this run -> take over its entries
        const cur = readJsonFile(STATUS_FILE) || {};
        Object.keys(cur).forEach(k => { if (k.indexOf("sosev|") === 0 && st[k] === undefined) st[k] = cur[k]; });
        writeJsonFile(STATUS_FILE, st);
    }
}

// Offset for the time in the message: clock of the family set by useClockOf (since 1.150.3, pinn-time.js: time zone of a
// family admin; Europe/Berlin without a stored zone). The entry points (shareStart, shareOnce, sosTest,
// triggerSos, runCronInner per family) set the family first.
let clockFamily = "";
function useClockOf(familyId) { clockFamily = String(familyId || ""); }
function tzOffset(utcMs) {
    const Z = require(`${__hooks}/pinn-time.js`);
    return (clockFamily ? Z.clockOfFamily(clockFamily) : Z.berlinClock()).offsetMs(utcMs);
}

module.exports = {
    COL, ensureSchema, isOn, status, saveDevice, deleteDevice, setSharing, savePlace, saveShop, deletePlace,
    setOnWay, track, forwardOsmand, isOsmandRequest, runCron, syncHome, syncPlans,
    sosTest, osmandLog, shareStart, sharePosition, shareOnce,
    // asked by the core (pinn-sos.js, pinn-residence.js via pinn-addons.js serverModule("location"))
    sosLivePos, sosButtonPos, sosExtras,
    // for other add-ons, only through pinn-addonapi.js location()
    addonDevices, addonPlaces, distM, ADDON_CONSENT: true,
    // for pinn-location-use.js
    loadCfg, saveCfg, sendPush, locked: (familyId, fn) => withLock(lockKey(familyId), fn),
    // former addresses of add-on 1.x (pinn-location-routes.js) and tests
    toNew, toFormer, normalizeCfg,
};
