// pb_hooks/pinn-sos.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// SOS – call for help (core of pinn. since 1.175.0; until 1.174 part of the location module). A safety function: it works without
// any add-on.
//  - The SOS button in pinn. (Family, shortcut "SOS", way-home popup of the add-on "Location"): route /api/pinn/sos/trigger.
//    The location comes from the browser (only if it is already allowed) - with the add-on "Location" also from the last report
//    of the own phone ("Traccar Client"), whichever is more useful.
//  - The add-on "Location" (pinn-location.js) reports distress calls from "Traccar Client" and from GPS trackers with an SOS button
//    (trigger), supplies the current location of the person while an SOS is running (sosLivePos) and adds the ways home and the
//    shops nearby to the same query (sosExtras). The core asks it only through pinn-addons.js serverModule("location").
//  - Push to all profiles of the family (except guest accounts), feedback to the person themselves; tag "sos-<ID>", link /?sos=<ID>.
//    The German texts are translated per profile by pinn-pushtext.js (fixed patterns - do not change them).
//  - Against duplicate alarms: lock per family, the same report (same time stamp of the position) triggers nothing new,
//    a second way (app directly + Traccar event) within 3 minutes only adds the location, pressed again: push again at the
//    earliest after 2 minutes ("count" counts it).
//
// Data per family: collection "sos_alarms" (locked, only via the routes in sos.pb.js), field "data":
//   { alarms: [{ id, device (device of the add-on "Location", may be empty), memberId, name, time, last,
//                pos { lat, lon, accuracy, time }, address, source "pinn"|"app"|"traccar"|"test", count, push,
//                reports [time stamps], test (profile ID), end: { time, who, by } }] }
// (until 2.0.0 with the former keys alarme [{ geraet, zeit, letzte, pos { genau, zeit }, adresse, quelle, anzahl, meldungen,
// ende { zeit, wer, von } }] – load() still reads them)
// The add-on "Location" (not adapted to 2.0 until stage G) hands over and reads objects with the former keys: trigger/addTest
// accept both names, activeBrief and the positions it supplies are converted at this border (posNew, formerGetters).
// Active until the all-clear (12 hours at most), finished distress calls are removed after 24 hours.
// Until 1.174 they were stored in the collection "ortung" (field sos) - running ones are taken over once.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
// Push texts in English (since 2.0.0); pinn-pushtext.js rewrites them for every recipient
function pushText(key, vals) { return require(`${__hooks}/pinn-pushtext.js`).text(key, vals); }
// "place · 14:05 (± 20 m)"
function whereAt(place, time, accuracy) {
    return pushText("push.sos.whereTime", { where: place, time: time, accuracy: accuracy ? " (± " + accuracy + " m)" : "" });
}
const COL = "sos_alarms";
const USERS = "profiles";
const ACTIVE_MS = 12 * 60 * 60 * 1000;     // for this long an SOS stays active without an all-clear
const KEEP_MS = 24 * 60 * 60 * 1000;  // finished SOS are removed after this
const MERGE_MS = 3 * 60 * 1000;        // same report via a second way -> no new alarm
const REPEAT_MS = 2 * 60 * 1000;          // pressed again: push again no earlier than this
const SHOW_MS = 60 * 60 * 1000;         // the app keeps showing finished distress calls for this long

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function cleanId(v) { const s = String(v || ""); return /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : ""; }
function newId() { return $security.randomStringWithAlphabet(12, "abcdefghijklmnopqrstuvwxyz0123456789"); }
function card() { return require(`${__hooks}/pinn-map.js`); }
function memberOf(e) {
    try { return e.auth ? e.auth.getString("member") : ""; } catch (err) { return ""; }
}
function active(a) { return !!a && !a.end && Date.now() - Number(a.time || 0) < ACTIVE_MS; }
// A position with English keys (positions of the add-on "Location" still come with genau, zeit, akku, tempo)
function posNew(p) {
    if (!p || typeof p !== "object") return null;
    return require(`${__hooks}/pinn-former.js`).toNew("sos", { alarms: [{ pos: p }] }).alarms[0].pos;
}
// The add-on "Location" (if installed and switched on): positions of the devices, ways home, shops
function locationAddon() {
    try { return require(`${__hooks}/pinn-addons.js`).serverModule("location"); } catch (e) { return null; }
}
function ext(name) {
    const m = locationAddon();
    return m && typeof m[name] === "function" ? m[name] : null;
}

// Clock of the family (time in the push messages) - the entry points set the family first
let clockFamily = "";
function useClockOf(familyId) { clockFamily = String(familyId || ""); }
function hhmm(ms) {
    let off = 0;
    try {
        const Z = require(`${__hooks}/pinn-time.js`);
        off = (clockFamily ? Z.clockOfFamily(clockFamily) : Z.berlinClock()).offsetMs(ms);
    } catch (e) { off = 0; }
    const t = new Date(ms + off);
    return ("0" + t.getUTCHours()).slice(-2) + ":" + ("0" + t.getUTCMinutes()).slice(-2);
}

// ---------------------------------------------------------------------------------------------
// Collection "sos_alarme" (one record per family)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) return true;
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "family", type: "text", max: 40, required: true },
                { name: "data", type: "text", max: 200000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_sos_alarms_family` ON `" + COL + "` (`family`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[SOS] Collection \"" + COL + "\" created.");
        return true;
    } catch (err) {
        console.log("[SOS] Could not create the collection: " + err.message);
        return false;
    }
}
function normalize(d) {
    const out = { alarms: [] };
    if (!d || typeof d !== "object") return out;
    const limit = Date.now() - KEEP_MS;
    if (Array.isArray(d.alarms)) out.alarms = d.alarms.filter(x => x && x.id && (x.memberId || x.device) && Number(x.time || 0) > limit).slice(-20);
    return out;
}
function loadRec(familyId) {
    try { return $app.findFirstRecordByFilter(COL, "family = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
// Distress calls that were stored by pinn. 1.174 or older in the collection "ortung" (field sos)
function oldAlarms(familyId) {
    const key = "pinnSosOldChecked:" + familyId;
    try { if ($app.store().get(key)) return []; } catch (e) { /* continue */ }
    let list = [];
    // the add-on "Location" 2.0.0 renames the collection to "locations" (fields family, data)
    [["ortung", "familie", "daten"], ["locations", "family", "data"]].forEach(([col, family, data]) => {
        if (list.length || !findCol(col)) return;
        try {
            const r = $app.findFirstRecordByFilter(col, family + " = {:f}", { f: String(familyId) });
            const d = JSON.parse(r.getString(data) || "{}");
            list = Array.isArray(d.sos) ? d.sos.filter(x => x && x.id && x.geraet) : [];
        } catch (e) { /* none */ }
    });
    // nothing to take over: do not look again until the next start
    if (!list.length) { try { $app.store().set(key, 1); } catch (e) { /* ignore */ } }
    return list;
}
// Stored with English keys since 2.0.0 (pinn-former.js, domain "sos"); load() also reads data with the former keys.
function load(familyId) {
    const F = require(`${__hooks}/pinn-former.js`);
    const rec = loadRec(familyId);
    if (!rec) return normalize(F.toNew("sos", { alarme: oldAlarms(familyId) }));
    try { return normalize(F.toNew("sos", JSON.parse(rec.getString("data") || "{}"))); } catch (e) { return normalize(null); }
}
function save(familyId, d) {
    ensureSchema();
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("family", String(familyId));
    }
    rec.set("data", JSON.stringify(require(`${__hooks}/pinn-former.js`).toNew("sos", normalize(d))));
    $app.save(rec);
}

// Lock per family for read-change-save: the "Traccar Client" report, the per-minute check for Traccar events and the
// SOS button can run at the same time in separate environments. $app.store() is shared by all of them.
function lockKey(familyId) { return "pinnSosLock:" + familyId; }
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
// People and push
// ---------------------------------------------------------------------------------------------
function usersOfFamily(familyId) {
    let recs = [];
    try { recs = $app.findRecordsByFilter(USERS, "family = {:f}", "", 0, 0, { f: String(familyId) }); } catch (e) { recs = []; }
    return recs.filter(r => r.getString("role") !== "guest").map(r => ({ id: r.id, member: r.getString("member"), name: r.getString("username") }));
}
// Emergency numbers that a profile has set in pinn. (Settings → Language & region; they are stored
// with the personal design in the profile). Without a setting: Germany (110/112).
function emergencyCallFor(userId) {
    const ok = v => (typeof v === "string" && /^[0-9]{2,6}$/.test(v)) ? v : "";
    let w = {};
    try { w = require(`${__hooks}/pinn-design.js`).readDesign($app.findRecordById(USERS, userId)).values || {}; } catch (e) { w = {}; }
    const police = ok(w.emergencyPolice) || "110", rescue = ok(w.emergencyRescue) || "112", fire = ok(w.emergencyFire) || rescue;
    const all = [police, rescue, fire].filter((x, i, a) => a.indexOf(x) === i);
    // the former keys for add-ons not adapted to 2.0 (polizei, rettung, feuer) – not enumerable
    return withFormerNames({ police: police, rescue: rescue, fire: fire, text: all.join("/") }, { police: "polizei", rescue: "rettung", fire: "feuer" });
}
function memberName(familyId, memberId, fallback) {
    try {
        const lib = require(`${__hooks}/pinn-users.js`);
        const members = (lib.loadFamilyDataFor(familyId) || {}).members || [];
        const m = members.find(x => x.id === memberId);
        if (m && m.name) return String(m.name);
    } catch (e) { /* device name */ }
    return fallback || "Jemand";
}
// Former names as hidden getters (add-ons not adapted to 2.0 read results of this module directly)
function withFormerNames(obj, more) {
    try { return require(`${__hooks}/pinn-apikeys.js`).formerGetters(obj, 0, more); } catch (e) { return obj; }
}
// msg = { title, text, url, tag } 
function sendSosPush(userId, msg) {
    try {
        return require(`${__hooks}/pinn-push.js`).notifyUser(userId, { title: msg.title, text: msg.text, url: msg.url, tag: msg.tag, urgency: "high" }) || 0;
    } catch (e) { console.log("[SOS] Push failed: " + e.message); return 0; }
}

// ---------------------------------------------------------------------------------------------
// Trigger
// ---------------------------------------------------------------------------------------------
// Triggers an SOS or updates a running one. info = { memberId, device?, name?, pos?, source: "pinn"|"app"|"traccar" }
// (the add-on "Location" still sends geraet and quelle – both names are accepted)
// Returns the ID of the distress call ("" if it could not be triggered).
//  - The distress call is saved BEFORE the address is looked up (up to 5 s) and push is sent.
//  - The same report once more (same time stamp of the position): "Traccar Client" repeats on a bad network or
//    delivers buffered reports later, Traccar additionally reports them as an event - no new alarm, also after the all-clear.
//  - "count" (the app shows the popup again) only increases if it was really pressed again - then a new push goes out.
function trigger(familyId, info) {
    info = require(`${__hooks}/pinn-apikeys.js`).toNew(info || {});
    useClockOf(familyId);
    const memberId = cleanId(info.memberId), device = cleanId(info.device);
    if (!familyId || (!memberId && !device)) return "";
    const source = ["pinn", "app", "traccar"].indexOf(info.source) >= 0 ? info.source : "pinn";
    const ip = posNew(info.pos);
    const pos = ip && isFinite(Number(ip.lat)) && isFinite(Number(ip.lon)) ? ip : null;
    const now = Date.now();
    // Time stamp of the report (not for the SOS button in pinn. - there the last position of the phone can be the same
    // for two distress calls in a row)
    const pz = (source !== "pinn" && pos && Number(pos.time) > 0) ? Math.round(Number(pos.time)) : 0;
    const same = x => !x.test && ((memberId && x.memberId === memberId) || (device && x.device === device));
    const r = withLock(lockKey(familyId), () => {
        const d = load(familyId);
        if (pz) {
            const known = d.alarms.find(x => same(x) && Array.isArray(x.reports) && x.reports.indexOf(pz) >= 0);
            if (known) return { a: known, isNew: false, again: false, same: true };
        }
        let a = d.alarms.find(x => same(x) && active(x));
        let isNew = false, again = false;
        if (a) {
            // same report via the second way (app directly + Traccar event): only add the location
            const otherWay = source !== a.source && now - Number(a.last || a.time) < MERGE_MS;
            if (!otherWay) {
                a.last = now;
                if (now - Number(a.push || 0) >= REPEAT_MS) {
                    again = true;
                    a.count = Number(a.count || 1) + 1;
                    a.push = now;
                }
            }
            if (pos && (!a.pos || Number(pos.time || 0) >= Number(a.pos.time || 0))) a.pos = pos;
            if (device && !a.device) a.device = device;
        } else {
            a = {
                id: newId(), device: device, memberId: memberId, name: memberName(familyId, memberId, info.name || ""),
                time: now, last: now, pos: pos || null, address: "", source: source, count: 1, push: now,
            };
            d.alarms.push(a);
            isNew = true;
        }
        if (pz) a.reports = (Array.isArray(a.reports) ? a.reports : []).concat([pz]).slice(-20);
        save(familyId, d);
        return { a: JSON.parse(JSON.stringify(a)), isNew: isNew, again: again, same: false };
    });
    if (!r) return "";
    const a = r.a, isNew = r.isNew, again = r.again;
    console.log("[SOS] " + (r.same ? "same report again, ignored" : isNew ? "raised" : again ? "pressed again" : "updated") + " (" + source + ", family " + familyId + ")");
    if (r.same) return a.id;

    // Address only now (the distress call is already saved) and add it
    if ((isNew || again || !a.address) && a.pos && isFinite(a.pos.lat)) {
        const adr = card().shortAddress(Number(a.pos.lat), Number(a.pos.lon));
        if (adr && adr !== a.address) {
            a.address = adr;
            try {
                withLock(lockKey(familyId), () => {
                    const d = load(familyId);
                    const x = d.alarms.find(y => y.id === a.id);
                    if (x) { x.address = adr; save(familyId, d); }
                });
            } catch (e) { console.log("[SOS] Saving the address: " + e.message); }
        }
    }
    if (!isNew && !again) return a.id;

    const name = a.name || info.name || pushText("push.word.someone");
    const where = a.pos
        ? whereAt(a.address || pushText("push.sos.coords", { lat: Number(a.pos.lat).toFixed(5), lon: Number(a.pos.lon).toFixed(5) }),
            hhmm(Number(a.pos.time || now)), a.pos.accuracy)
        : whereAt(pushText("push.word.locationUnknown"), hhmm(now), 0);
    const users = usersOfFamily(familyId);
    let reached = 0;
    users.filter(u => !a.memberId || u.member !== a.memberId).forEach(u => {
        reached += sendSosPush(u.id, {
            title: "🆘 " + pushText(again ? "push.sos.again" : "push.sos.title", { name: name }),
            text: pushText("push.sos.tapFor", { where: where, number: emergencyCallFor(u.id).text }),
            url: "/?sos=" + encodeURIComponent(a.id), tag: "sos-" + a.id,
        });
    });
    users.filter(u => a.memberId && u.member === a.memberId).forEach(u => sendSosPush(u.id, {
        title: "🆘 " + pushText("push.sos.sent"),
        text: reached ? pushText("push.sos.familyAlerted", { n: reached }) : pushText("push.sos.noDevices", { number: emergencyCallFor(u.id).text }),
        url: "/?sos=" + encodeURIComponent(a.id), tag: "sos-" + a.id,
    }));
    return a.id;
}

// SOS button in pinn.: the same alarm as from "Traccar Client". Location: from the browser (sent along: lat, lon, accuracy) or
// - with the add-on "Location" - the last report of the own phone, if that is fresh and clearly more precise.
function raise(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const me = memberOf(e);
    const b = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const nr = e.auth ? emergencyCallFor(e.auth.id).text : "110/112";
    if (!familyId || !me) throw new Error(srvMsg("srv.sosNotLinked", { nr: nr }));
    const now = Date.now();
    let pos = null, device = "", name = "";
    const own = ext("sosButtonPos");
    if (own) {
        try {
            // answer of the add-on: { pos, device, name } (add-on 1.x: geraet)
            const x = require(`${__hooks}/pinn-apikeys.js`).toNew(own(familyId, me) || {});
            pos = posNew(x.pos); device = x.device || ""; name = x.name || "";
        } catch (err) { pos = null; }
    }
    const lat = Number(b.lat), lon = Number(b.lon);
    if (isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)) {
        const acc = Number(b.accuracy);
        const bp = { lat: lat, lon: lon, accuracy: isFinite(acc) && acc > 0 ? Math.round(acc) : null, time: now };
        const phoneBetter = pos && now - Number(pos.time || 0) < 2 * 60 * 1000 && bp.accuracy && pos.accuracy && bp.accuracy > 100 && bp.accuracy > pos.accuracy * 3;
        if (!phoneBetter) pos = bp;
    }
    const id = trigger(familyId, { memberId: me, device: device, name: name, pos: pos, source: "pinn" });
    if (!id) throw new Error(srvMsg("srv.sosFailed", { nr: nr }));
    return { ok: true, id: id };
}

// SOS test of the add-on "Location" (admins only): same procedure, but push and popup only for this profile
function addTest(familyId, userId, info) {
    useClockOf(familyId);
    info = require(`${__hooks}/pinn-apikeys.js`).toNew(info || {});
    const ip = posNew(info.pos);
    const pos = ip && isFinite(Number(ip.lat)) ? ip : null;
    const now = Date.now();
    const a = {
        id: newId(), device: cleanId(info.device), memberId: cleanId(info.memberId), name: memberName(familyId, cleanId(info.memberId), info.name || "") + " (Test)",
        time: now, last: now, pos: pos, address: pos ? card().shortAddress(Number(pos.lat), Number(pos.lon)) : "", source: "test", count: 1, push: now, test: userId,
    };
    withLock(lockKey(familyId), () => {
        const d = load(familyId);
        d.alarms.push(a);
        save(familyId, d);
    });
    const where = pos ? whereAt(a.address || pushText("push.word.locationKnown"), hhmm(Number(pos.time || now)), pos.accuracy) : pushText("push.word.locationUnknown");
    const n = sendSosPush(userId, {
        title: "🆘 " + pushText("push.sos.test", { name: a.name }),
        text: pushText("push.sos.testOnly", { where: where }),
        url: "/?sos=" + encodeURIComponent(a.id), tag: "sos-" + a.id,
    });
    return { ok: true, id: a.id, push: n };
}

// ---------------------------------------------------------------------------------------------
// For the app
// ---------------------------------------------------------------------------------------------
// Former names of answer keys that the key table (pinn-apikeys.js) maps elsewhere – for former route addresses
const FORMER_KEYS = { now: "jetzt", by: "von" };
// Running and just finished SOS of the own family with the current location; with the add-on "Location" also the running
// ways home and the shops nearby (waysHome, home, shops – their entries come from the add-on as they are) - the app asks
// for all of it with one query.
// { sos: [{ id, device, memberId, name, time, last, count, source, pos, address, end, active, current? }], waysHome, now }
function list(e) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const out = { sos: [], waysHome: [], now: Date.now() };
    if (!familyId) return out;
    const now = Date.now();
    const d = load(familyId);
    const show = d.alarms.filter(a => (!a.test || a.test === e.auth.id) && (active(a) || (a.end && now - Number(a.end.time || 0) < SHOW_MS)));
    const live = ext("sosLivePos");
    show.forEach(a => {
        const row = {
            id: a.id, device: a.device || "", memberId: a.memberId || "", name: a.name || "",
            time: a.time, last: a.last || a.time, count: a.count || 1, source: a.source,
            pos: a.pos || null, address: a.address || "", end: a.end || null, active: active(a),
        };
        // During an SOS the family sees the current location even if the person does not share it otherwise
        if (row.active && live) {
            let p = null;
            // the add-on reads { device, memberId } and answers { lat, lon, accuracy, time, battery, speed } (add-on 1.x: former keys)
            try { p = posNew(live(familyId, { device: a.device, geraet: a.device, memberId: a.memberId })); } catch (err) { p = null; }
            if (p && isFinite(p.lat) && (!a.pos || Number(p.time || 0) > Number(a.pos.time || 0))) {
                const current = { lat: p.lat, lon: p.lon, accuracy: p.accuracy, time: p.time, battery: p.battery, speed: p.speed, address: "" };
                if (a.pos && card().distM(p.lat, p.lon, Number(a.pos.lat), Number(a.pos.lon)) < 25) current.address = a.address || "";
                else current.address = card().currentAddress(a.id, p.lat, p.lon);
                row.current = current;
            }
        }
        out.sos.push(row);
    });
    const more = ext("sosExtras");
    if (more) {
        try {
            const x = more(e, familyId, now) || {};
            // (add-on 1.x: heimwege, zuhause, laeden with the former keys)
            const ways = x.waysHome || x.heimwege, shops = x.shops || x.laeden, home = x.home || x.zuhause;
            if (Array.isArray(ways)) out.waysHome = ways;
            if (home) out.home = home;
            if (Array.isArray(shops)) out.shops = shops;
        } catch (err) { console.log("[SOS] Ways home/shops: " + err.message); }
    }
    return out;
}
// Running distress calls in short (for the location status of the add-on): { id, device, memberId, time } – add-on 1.x
// reads geraet and zeit (hidden getters)
function activeBrief(familyId) {
    if (!familyId) return [];
    return withFormerNames(load(familyId).alarms.filter(a => active(a) && !a.test).map(a => ({ id: a.id, device: a.device || "", memberId: a.memberId || "", time: a.time })));
}

// All-clear (every family member except guest accounts): push to all
function end(e, body) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    useClockOf(familyId);
    if (!familyId) throw new Error(srvMsg("srv.noFamily"));
    let who = e.auth.getString("username");
    const me = memberOf(e);
    if (me) who = memberName(familyId, me, who);
    const a = withLock(lockKey(familyId), () => {
        const d = load(familyId);
        const x = d.alarms.find(y => y.id === cleanId(body && body.id));
        if (!x) throw new Error(srvMsg("srv.sosGone"));
        if (!active(x)) return null;
        x.end = { time: Date.now(), who: who, by: e.auth.id };
        save(familyId, d);
        return x;
    });
    if (!a) return { ok: true };
    const name = a.name || pushText("push.word.callForHelp");
    usersOfFamily(familyId).filter(u => !a.test || u.id === a.test).forEach(u => sendSosPush(u.id, {
        title: "✅ " + pushText("push.sos.allClear", { name: name }),
        text: pushText("push.sos.ended", { name: who, time: hhmm(Number(a.time)) }),
        url: "/?sos=" + encodeURIComponent(a.id), tag: "sos-" + a.id,
    }));
    return { ok: true };
}

module.exports = { COL, FORMER_KEYS, ensureSchema, trigger, raise, addTest, list, activeBrief, end, emergencyCallFor, memberName, active };

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    notrufFuer: module.exports.emergencyCallFor,
    aktiv: module.exports.active
});
