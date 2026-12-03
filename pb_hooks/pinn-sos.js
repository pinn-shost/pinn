// pb_hooks/pinn-sos.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// SOS – call for help (core of pinn. since 1.175.0; until 1.174 part of pinn-ortung.js). A safety function: it works without
// any add-on.
//  - The SOS button in pinn. (Family, shortcut "SOS", way-home popup of the add-on "Location"): route /api/pinn/ortung/sos-ausloesen.
//    The location comes from the browser (only if it is already allowed) - with the add-on "Location" also from the last report
//    of the own phone ("Traccar Client"), whichever is more useful.
//  - The add-on "Location" (pinn-ortung.js) reports distress calls from "Traccar Client" and from GPS trackers with an SOS button
//    (trigger), supplies the current location of the person while an SOS is running (sosLivePos) and adds the ways home and the
//    shops nearby to the same query (sosExtras). The core asks it only through pinn-erweiterungen.js serverModule("ortung").
//  - Push to all profiles of the family (except guest accounts), feedback to the person themselves; tag "sos-<ID>", link /?sos=<ID>.
//    The German texts are translated per profile by pinn-pushtext.js (fixed patterns - do not change them).
//  - Against duplicate alarms: lock per family, the same report (same time stamp of the position) triggers nothing new,
//    a second way (app directly + Traccar event) within 3 minutes only adds the location, pressed again: push again at the
//    earliest after 2 minutes ("anzahl" counts it).
//
// Data per family: collection "sos_alarme" (locked, only via the routes in sos.pb.js), field "daten":
//   { alarme: [{ id, geraet (device of the add-on "Location", may be empty), memberId, name, zeit, letzte, pos, adresse,
//                quelle "pinn"|"app"|"traccar"|"test", anzahl, push, meldungen [time stamps], test (profile ID),
//                ende: { zeit, wer, von } }] }
// Active until the all-clear (12 hours at most), finished distress calls are removed after 24 hours.
// Until 1.174 they were stored in the collection "ortung" (field sos) - running ones are taken over once.

const COL = "sos_alarme";
const USERS = "benutzer";
const AKTIV_MS = 12 * 60 * 60 * 1000;     // for this long an SOS stays active without an all-clear
const BEHALTEN_MS = 24 * 60 * 60 * 1000;  // finished SOS are removed after this
const ZUSAMMEN_MS = 3 * 60 * 1000;        // same report via a second way -> no new alarm
const WIEDER_MS = 2 * 60 * 1000;          // pressed again: push again no earlier than this
const ZEIGEN_MS = 60 * 60 * 1000;         // the app keeps showing finished distress calls for this long

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function cleanId(v) { const s = String(v || ""); return /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : ""; }
function newId() { return $security.randomStringWithAlphabet(12, "abcdefghijklmnopqrstuvwxyz0123456789"); }
function karte() { return require(`${__hooks}/pinn-karte.js`); }
function memberOf(e) {
    try { return e.auth ? e.auth.getString("mitglied") : ""; } catch (err) { return ""; }
}
function aktiv(a) { return !!a && !a.ende && Date.now() - Number(a.zeit || 0) < AKTIV_MS; }
// The add-on "Location" (if installed and switched on): positions of the devices, ways home, shops
function ortung() {
    try { return require(`${__hooks}/pinn-erweiterungen.js`).serverModule("ortung"); } catch (e) { return null; }
}
function ext(name) {
    const m = ortung();
    return m && typeof m[name] === "function" ? m[name] : null;
}

// Clock of the family (time in the push messages) - the entry points set the family first
let clockFamily = "";
function useClockOf(familyId) { clockFamily = String(familyId || ""); }
function hhmm(ms) {
    let off = 0;
    try {
        const Z = require(`${__hooks}/pinn-zeit.js`);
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
                { name: "familie", type: "text", max: 40, required: true },
                { name: "daten", type: "text", max: 200000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_sos_alarme_familie` ON `" + COL + "` (`familie`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[SOS] Sammlung \"" + COL + "\" angelegt.");
        return true;
    } catch (err) {
        console.log("[SOS] Konnte Sammlung nicht anlegen: " + err.message);
        return false;
    }
}
function normalize(d) {
    const out = { alarme: [] };
    if (!d || typeof d !== "object") return out;
    const grenze = Date.now() - BEHALTEN_MS;
    if (Array.isArray(d.alarme)) out.alarme = d.alarme.filter(x => x && x.id && (x.memberId || x.geraet) && Number(x.zeit || 0) > grenze).slice(-20);
    return out;
}
function loadRec(familyId) {
    try { return $app.findFirstRecordByFilter(COL, "familie = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
// Distress calls that were stored by pinn. 1.174 or older in the collection "ortung" (field sos)
function oldAlarms(familyId) {
    const key = "pinnSosAltGeprueft:" + familyId;
    try { if ($app.store().get(key)) return []; } catch (e) { /* continue */ }
    let list = [];
    if (findCol("ortung")) {
        try {
            const r = $app.findFirstRecordByFilter("ortung", "familie = {:f}", { f: String(familyId) });
            const d = JSON.parse(r.getString("daten") || "{}");
            list = Array.isArray(d.sos) ? d.sos.filter(x => x && x.id && x.geraet) : [];
        } catch (e) { list = []; }
    }
    // nothing to take over: do not look again until the next start
    if (!list.length) { try { $app.store().set(key, 1); } catch (e) { /* ignore */ } }
    return list;
}
function load(familyId) {
    const rec = loadRec(familyId);
    if (!rec) return normalize({ alarme: oldAlarms(familyId) });
    try { return normalize(JSON.parse(rec.getString("daten") || "{}")); } catch (e) { return normalize(null); }
}
function save(familyId, d) {
    ensureSchema();
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("familie", String(familyId));
    }
    rec.set("daten", JSON.stringify(normalize(d)));
    $app.save(rec);
}

// Lock per family for read-change-save: the "Traccar Client" report, the per-minute check for Traccar events and the
// SOS button can run at the same time in separate environments. $app.store() is shared by all of them.
function lockKey(familyId) { return "pinnSosSperre:" + familyId; }
function withLock(key, fn) {
    let store = null;
    try { store = $app.store(); } catch (e) { store = null; }
    if (store) {
        const bis = Date.now() + 8000;
        for (;;) {
            let t = 0;
            try { t = Number(store.get(key) || 0); } catch (e) { t = 0; }
            if (!t || Date.now() - t > 15000 || Date.now() > bis) break;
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
    try { recs = $app.findRecordsByFilter(USERS, "familie = {:f}", "", 0, 0, { f: String(familyId) }); } catch (e) { recs = []; }
    return recs.filter(r => r.getString("rolle") !== "gast").map(r => ({ id: r.id, mitglied: r.getString("mitglied"), name: r.getString("username") }));
}
// Emergency numbers that a profile has set in pinn. (Settings → Language & region; they are stored
// with the personal design in the profile). Without a setting: Germany (110/112).
function notrufFuer(userId) {
    const ok = v => (typeof v === "string" && /^[0-9]{2,6}$/.test(v)) ? v : "";
    let w = {};
    try { w = require(`${__hooks}/pinn-design.js`).readDesign($app.findRecordById(USERS, userId)).werte || {}; } catch (e) { w = {}; }
    const polizei = ok(w.notrufPolizei) || "110", rettung = ok(w.notrufRettung) || "112", feuer = ok(w.notrufFeuer) || rettung;
    const alle = [polizei, rettung, feuer].filter((x, i, a) => a.indexOf(x) === i);
    return { polizei: polizei, rettung: rettung, feuer: feuer, text: alle.join("/") };
}
function memberName(familyId, memberId, fallback) {
    try {
        const lib = require(`${__hooks}/pinn-benutzer.js`);
        const members = (lib.loadFamilyDataFor(familyId) || {}).members || [];
        const m = members.find(x => x.id === memberId);
        if (m && m.name) return String(m.name);
    } catch (e) { /* device name */ }
    return fallback || "Jemand";
}
function sendSosPush(userId, msg) {
    try {
        return require(`${__hooks}/pinn-push.js`).notifyUser(userId, { titel: msg.titel, text: msg.text, url: msg.url, tag: msg.tag, urgency: "high" }) || 0;
    } catch (e) { console.log("[SOS] Push fehlgeschlagen: " + e.message); return 0; }
}

// ---------------------------------------------------------------------------------------------
// Trigger
// ---------------------------------------------------------------------------------------------
// Triggers an SOS or updates a running one. info = { memberId, geraet?, name?, pos?, quelle: "pinn"|"app"|"traccar" }
// Returns the ID of the distress call ("" if it could not be triggered).
//  - The distress call is saved BEFORE the address is looked up (up to 5 s) and push is sent.
//  - The same report once more (same time stamp of the position): "Traccar Client" repeats on a bad network or
//    delivers buffered reports later, Traccar additionally reports them as an event - no new alarm, also after the all-clear.
//  - "anzahl" (the app shows the popup again) only increases if it was really pressed again - then a new push goes out.
function trigger(familyId, info) {
    info = info || {};
    useClockOf(familyId);
    const memberId = cleanId(info.memberId), geraet = cleanId(info.geraet);
    if (!familyId || (!memberId && !geraet)) return "";
    const quelle = ["pinn", "app", "traccar"].indexOf(info.quelle) >= 0 ? info.quelle : "pinn";
    const pos = info.pos && isFinite(Number(info.pos.lat)) && isFinite(Number(info.pos.lon)) ? info.pos : null;
    const now = Date.now();
    // Time stamp of the report (not for the SOS button in pinn. - there the last position of the phone can be the same
    // for two distress calls in a row)
    const pz = (quelle !== "pinn" && pos && Number(pos.zeit) > 0) ? Math.round(Number(pos.zeit)) : 0;
    const same = x => !x.test && ((memberId && x.memberId === memberId) || (geraet && x.geraet === geraet));
    const r = withLock(lockKey(familyId), () => {
        const d = load(familyId);
        if (pz) {
            const bekannt = d.alarme.find(x => same(x) && Array.isArray(x.meldungen) && x.meldungen.indexOf(pz) >= 0);
            if (bekannt) return { a: bekannt, neu: false, erneut: false, gleich: true };
        }
        let a = d.alarme.find(x => same(x) && aktiv(x));
        let neu = false, erneut = false;
        if (a) {
            // same report via the second way (app directly + Traccar event): only add the location
            const andererWeg = quelle !== a.quelle && now - Number(a.letzte || a.zeit) < ZUSAMMEN_MS;
            if (!andererWeg) {
                a.letzte = now;
                if (now - Number(a.push || 0) >= WIEDER_MS) {
                    erneut = true;
                    a.anzahl = Number(a.anzahl || 1) + 1;
                    a.push = now;
                }
            }
            if (pos && (!a.pos || Number(pos.zeit || 0) >= Number(a.pos.zeit || 0))) a.pos = pos;
            if (geraet && !a.geraet) a.geraet = geraet;
        } else {
            a = {
                id: newId(), geraet: geraet, memberId: memberId, name: memberName(familyId, memberId, info.name || ""),
                zeit: now, letzte: now, pos: pos || null, adresse: "", quelle: quelle, anzahl: 1, push: now,
            };
            d.alarme.push(a);
            neu = true;
        }
        if (pz) a.meldungen = (Array.isArray(a.meldungen) ? a.meldungen : []).concat([pz]).slice(-20);
        save(familyId, d);
        return { a: JSON.parse(JSON.stringify(a)), neu: neu, erneut: erneut, gleich: false };
    });
    if (!r) return "";
    const a = r.a, neu = r.neu, erneut = r.erneut;
    console.log("[SOS] " + (r.gleich ? "dieselbe Meldung noch einmal, ignoriert" : neu ? "ausgelöst" : erneut ? "erneut gedrückt" : "aktualisiert") + " (" + quelle + ", Familie " + familyId + ")");
    if (r.gleich) return a.id;

    // Address only now (the distress call is already saved) and add it
    if ((neu || erneut || !a.adresse) && a.pos && isFinite(a.pos.lat)) {
        const adr = karte().shortAddress(Number(a.pos.lat), Number(a.pos.lon));
        if (adr && adr !== a.adresse) {
            a.adresse = adr;
            try {
                withLock(lockKey(familyId), () => {
                    const d = load(familyId);
                    const x = d.alarme.find(y => y.id === a.id);
                    if (x) { x.adresse = adr; save(familyId, d); }
                });
            } catch (e) { console.log("[SOS] Adresse speichern: " + e.message); }
        }
    }
    if (!neu && !erneut) return a.id;

    const name = a.name || info.name || "Jemand";
    const wo = a.pos
        ? (a.adresse || ("Standort " + Number(a.pos.lat).toFixed(5) + ", " + Number(a.pos.lon).toFixed(5))) +
          " · " + hhmm(Number(a.pos.zeit || now)) + " Uhr" + (a.pos.genau ? " (± " + a.pos.genau + " m)" : "")
        : "Standort noch unbekannt · " + hhmm(now) + " Uhr";
    const users = usersOfFamily(familyId);
    let erreicht = 0;
    users.filter(u => !a.memberId || u.mitglied !== a.memberId).forEach(u => {
        erreicht += sendSosPush(u.id, {
            titel: "🆘 " + (erneut ? "Erneuter Hilferuf: " : "SOS: ") + name + " braucht Hilfe!",
            text: wo + ". Tippe für Karte, Anruf und Notruf " + notrufFuer(u.id).text + ".",
            url: "/?sos=" + encodeURIComponent(a.id), tag: "sos-" + a.id,
        });
    });
    users.filter(u => a.memberId && u.mitglied === a.memberId).forEach(u => sendSosPush(u.id, {
        titel: "🆘 Dein Hilferuf wurde gesendet",
        text: erreicht ? "Deine Familie wurde alarmiert (" + erreicht + " Gerät" + (erreicht === 1 ? "" : "e") + ") und sieht deinen Standort." : "Kein Gerät deiner Familie ist für Push angemeldet – bitte zusätzlich anrufen (" + notrufFuer(u.id).text + ").",
        url: "/?sos=" + encodeURIComponent(a.id), tag: "sos-" + a.id,
    }));
    return a.id;
}

// SOS button in pinn.: the same alarm as from "Traccar Client". Location: from the browser (sent along) or - with the add-on
// "Location" - the last report of the own phone, if that is fresh and clearly more precise.
function raise(e, body) {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const familyId = lib.familyOf(e);
    const me = memberOf(e);
    const nr = e.auth ? notrufFuer(e.auth.id).text : "110/112";
    if (!familyId || !me) throw new Error("Dein Profil ist mit keinem Familienmitglied verknüpft – bitte direkt anrufen (" + nr + ").");
    const now = Date.now();
    let pos = null, geraet = "", name = "";
    const own = ext("sosButtonPos");
    if (own) {
        try {
            const x = own(familyId, me) || {};
            pos = x.pos || null; geraet = x.geraet || ""; name = x.name || "";
        } catch (err) { pos = null; }
    }
    const lat = Number(body && body.lat), lon = Number(body && body.lon);
    if (isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)) {
        const gn = Number(body.genau);
        const bp = { lat: lat, lon: lon, genau: isFinite(gn) && gn > 0 ? Math.round(gn) : null, zeit: now };
        const phoneBetter = pos && now - Number(pos.zeit || 0) < 2 * 60 * 1000 && bp.genau && pos.genau && bp.genau > 100 && bp.genau > pos.genau * 3;
        if (!phoneBetter) pos = bp;
    }
    const id = trigger(familyId, { memberId: me, geraet: geraet, name: name, pos: pos, quelle: "pinn" });
    if (!id) throw new Error("Der Alarm konnte nicht ausgelöst werden – bitte direkt anrufen (" + nr + ").");
    return { ok: true, id: id };
}

// SOS test of the add-on "Location" (admins only): same procedure, but push and popup only for this profile
function addTest(familyId, userId, info) {
    useClockOf(familyId);
    info = info || {};
    const pos = info.pos && isFinite(Number(info.pos.lat)) ? info.pos : null;
    const now = Date.now();
    const a = {
        id: newId(), geraet: cleanId(info.geraet), memberId: cleanId(info.memberId), name: memberName(familyId, cleanId(info.memberId), info.name || "") + " (Test)",
        zeit: now, letzte: now, pos: pos, adresse: pos ? karte().shortAddress(Number(pos.lat), Number(pos.lon)) : "", quelle: "test", anzahl: 1, push: now, test: userId,
    };
    withLock(lockKey(familyId), () => {
        const d = load(familyId);
        d.alarme.push(a);
        save(familyId, d);
    });
    const wo = pos ? (a.adresse || "Standort bekannt") + " · " + hhmm(Number(pos.zeit || now)) + " Uhr" + (pos.genau ? " (± " + pos.genau + " m)" : "") : "Standort noch unbekannt";
    const n = sendSosPush(userId, {
        titel: "🆘 TEST: " + a.name + " braucht Hilfe!",
        text: wo + ". Nur ein Test – nur du bekommst diese Meldung.",
        url: "/?sos=" + encodeURIComponent(a.id), tag: "sos-" + a.id,
    });
    return { ok: true, id: a.id, push: n };
}

// ---------------------------------------------------------------------------------------------
// For the app
// ---------------------------------------------------------------------------------------------
// Running and just finished SOS of the own family with the current location; with the add-on "Location" also the running
// ways home and the shops nearby (heimwege, zuhause, laeden) - the app asks for all of it with one query.
function list(e) {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const familyId = lib.familyOf(e);
    const out = { sos: [], heimwege: [], jetzt: Date.now() };
    if (!familyId) return out;
    const now = Date.now();
    const d = load(familyId);
    const zeigen = d.alarme.filter(a => (!a.test || a.test === e.auth.id) && (aktiv(a) || (a.ende && now - Number(a.ende.zeit || 0) < ZEIGEN_MS)));
    const live = ext("sosLivePos");
    zeigen.forEach(a => {
        const row = {
            id: a.id, geraet: a.geraet || "", memberId: a.memberId || "", name: a.name || "",
            zeit: a.zeit, letzte: a.letzte || a.zeit, anzahl: a.anzahl || 1, quelle: a.quelle,
            pos: a.pos || null, adresse: a.adresse || "", ende: a.ende || null, aktiv: aktiv(a),
        };
        // During an SOS the family sees the current location even if the person does not share it otherwise
        if (row.aktiv && live) {
            let p = null;
            try { p = live(familyId, { geraet: a.geraet, memberId: a.memberId }); } catch (err) { p = null; }
            if (p && isFinite(p.lat) && (!a.pos || Number(p.zeit || 0) > Number(a.pos.zeit || 0))) {
                const akt = { lat: p.lat, lon: p.lon, genau: p.genau, zeit: p.zeit, akku: p.akku, tempo: p.tempo, adresse: "" };
                if (a.pos && karte().distM(p.lat, p.lon, Number(a.pos.lat), Number(a.pos.lon)) < 25) akt.adresse = a.adresse || "";
                else akt.adresse = karte().currentAddress(a.id, p.lat, p.lon);
                row.aktuell = akt;
            }
        }
        out.sos.push(row);
    });
    const more = ext("sosExtras");
    if (more) {
        try {
            const x = more(e, familyId, now) || {};
            if (Array.isArray(x.heimwege)) out.heimwege = x.heimwege;
            if (x.zuhause) out.zuhause = x.zuhause;
            if (Array.isArray(x.laeden)) out.laeden = x.laeden;
        } catch (err) { console.log("[SOS] Heimwege/Läden: " + err.message); }
    }
    return out;
}
// Running distress calls in short (for the location status of the add-on)
function activeBrief(familyId) {
    if (!familyId) return [];
    return load(familyId).alarme.filter(a => aktiv(a) && !a.test).map(a => ({ id: a.id, geraet: a.geraet || "", memberId: a.memberId || "", zeit: a.zeit }));
}

// All-clear (every family member except guest accounts): push to all
function end(e, body) {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const familyId = lib.familyOf(e);
    useClockOf(familyId);
    if (!familyId) throw new Error("Keine Familie.");
    let wer = e.auth.getString("username");
    const me = memberOf(e);
    if (me) wer = memberName(familyId, me, wer);
    const a = withLock(lockKey(familyId), () => {
        const d = load(familyId);
        const x = d.alarme.find(y => y.id === cleanId(body && body.id));
        if (!x) throw new Error("Dieser Hilferuf ist nicht mehr vorhanden.");
        if (!aktiv(x)) return null;
        x.ende = { zeit: Date.now(), wer: wer, von: e.auth.id };
        save(familyId, d);
        return x;
    });
    if (!a) return { ok: true };
    const name = a.name || "Der Hilferuf";
    usersOfFamily(familyId).filter(u => !a.test || u.id === a.test).forEach(u => sendSosPush(u.id, {
        titel: "✅ Entwarnung: " + name,
        text: wer + " hat den Hilferuf von " + hhmm(Number(a.zeit)) + " Uhr beendet.",
        url: "/?sos=" + encodeURIComponent(a.id), tag: "sos-" + a.id,
    }));
    return { ok: true };
}

module.exports = { COL, ensureSchema, trigger, raise, addTest, list, activeBrief, end, notrufFuer, memberName, aktiv };
