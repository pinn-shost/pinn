// pb_hooks/pinn-security.js
// Not a *.pb.js -> NOT loaded automatically as a hook, only included via require() (routes in security.pb.js).
// Part of the add-on "security" (since pinn. 1.180.0; from 1.153.0 to 1.179 part of the core; until add-on 2.0.0 "sicherheit"). The
// collection is set up by the own onBootstrap of security.pb.js; the push texts push.security.* stay in the texts of pinn.
//
// Security overview (since 1.153.0): a family admin puts Home Assistant devices into named groups
// (Settings → Security). The dashboard (bottom bar) and the overview tile then show per group e.g.
// "All closed", "Kitchen window is open", "1 camera is on" or "Smoke alarm: Hallway".
//
// Kinds of groups (field "kind") and how a device counts:
//   opening   windows & doors      binary_sensor on / cover open|opening|closing  -> "active" (open)
//   lock      door locks           lock locked -> ok, jammed -> alarm, everything else -> "active" (not locked)
//   camera    cameras              camera not "off" / switch|binary_sensor on       -> "active" (on = good, green)
//   shutter   garage door/shutters cover open|opening|closing / binary_sensor on      -> "active" (open)
//   detector  smoke & water        binary_sensor on                                   -> alarm
//   alarm     alarm system         armed_* -> ok, triggered -> alarm, disarmed|arming|pending -> "active"
//   motion    motion               binary_sensor on                                   -> "active" (neutral)
//   unavailable / unknown / missing entity -> "offline"
// Level of a group: alarm > warn (something open / unlocked / disarmed) > info (motion) > ok; "offline" if
// no device answers. Cameras are the other way round (since 1.162.0): at least one camera on = ok (green),
// all reachable cameras off = "off" (red, calm - no pulsing). The app builds the sentences itself (language of the device).
//
// Evening check (optional): at a time of day set by the admin, every family admin gets a push if a device of a
// group with "evening: true" is still open, unlocked or disarmed. The time follows each admin's own clock
// (pinn-time.js, clockOfUser); the marker against sending twice holds the LOCAL date of that admin.
//
// Locking: signed-in adults (no guests, no children) may lock a lock of a "lock" group from the app
// (service lock.lock). Unlocking is never offered. The dashboard only shows the state.
//
// Data per family: locked collection "security" (only reachable via security.pb.js; until 2.0.0 "sicherheit"):
//   family, settings = { groups: [{ id, name, kind, icon, evening, devices: [{ entity, name }] }],
//                        dashboard, overview, evening: { on, time: "HH:MM" } }
//           sent     = { "<local date>|<profile>": ISO }  (evening check, kept 3 days)
// Settings stored by version 1.x (German keys gruppen/art/geraete/abend …, kinds oeffnung/schloss …) are read as well and written
// in the new form at the next save. The former addresses /api/pinn/sicherheit/… answer in the former form (toFormer* below).
// The access to Home Assistant itself (address + token) stays in pinn-smarthome.js.
// States are read with ONE call (/api/states) and kept for 15 seconds in $app.store(), so many dashboards and
// phones asking at the same time cause only one request to Home Assistant.

const COL = "security";
const COL_FORMER = "sicherheit";
const KINDS = ["opening", "lock", "camera", "shutter", "detector", "alarm", "motion"];
// kinds of version 1.x -> kinds now
const KIND_FORMER = { oeffnung: "opening", schloss: "lock", kamera: "camera", rollladen: "shutter", melder: "detector", alarm: "alarm", bewegung: "motion" };
const KIND_BACK = Object.keys(KIND_FORMER).reduce((o, k) => { o[KIND_FORMER[k]] = k; return o; }, {});
// default symbol per kind (same as SEC_KINDS in js/security.js), used in the push text when a group has none
const KIND_ICONS = { opening: "\ud83e\ude9f", lock: "\ud83d\udd10", camera: "\ud83d\udcf7", shutter: "\ud83d\ude97", detector: "\ud83d\udd25", alarm: "\ud83d\udea8", motion: "\ud83c\udfc3" };
const DOMAINS = ["binary_sensor", "cover", "lock", "camera", "switch", "alarm_control_panel"];
const MAX_GROUPS = 20;
const MAX_DEVICES = 40;
const CACHE_MS = 15000;
const CACHE_KEY = "pinnSecurity:";
const EVENING_WINDOW_MIN = 30;    // the evening check is sent at most this many minutes after the set time
const SENT_DAYS = 3;
const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function pad(n) { return (n < 10 ? "0" : "") + n; }
function cleanTime(v) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || "").trim());
    if (!m) return "";
    const h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
    if (h > 23 || mi > 59) return "";
    return pad(h) + ":" + pad(mi);
}
function cleanText(v, max) {
    return String(v || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
function newId() {
    try { return $security.randomStringWithAlphabet(10, "abcdefghijklmnopqrstuvwxyz0123456789"); }
    catch (e) { return "g" + Date.now().toString(36) + Math.floor(Math.random() * 1000); }
}
function smart() { return require(`${__hooks}/pinn-smarthome.js`); }
// an error with a code for the app ("code") and an HTTP status
function fail(code, text, status) { const e = new Error(text); e.code = code; e.status = status || 400; return e; }
function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
function pick(o, k, former) { return has(o, k) ? o[k] : (o ? o[former] : undefined); }

// ---------------------------------------------------------------------------------------------
// Collection "security" (one record per family)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) return true;
    // the collection "sicherheit" of an installation from before 2.0.0 gets its English name first (pinn-addons.js, manifest "former")
    try { if (findCol(COL_FORMER) && require(`${__hooks}/pinn-addons.js`).adoptFormerData("security") && findCol(COL)) return true; } catch (err) { console.log("[Security] Renaming the former collection failed: " + err.message); }
    if (findCol(COL_FORMER)) { console.log("[Security] The collection \"" + COL_FORMER + "\" still has its former name - set up again after the next update of the add-on."); return false; }
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "family", type: "text", max: 40, required: true },
                { name: "settings", type: "text", max: 60000 },
                { name: "sent", type: "text", max: 20000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_security_family` ON `" + COL + "` (`family`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Security] Collection \"" + COL + "\" created.");
        return true;
    } catch (err) {
        console.log("[Security] Could not create the collection: " + err.message);
        return false;
    }
}
function loadRec(familyId) {
    if (!familyId || !findCol(COL)) return null;
    try { return $app.findFirstRecordByFilter(COL, "family = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
function loadOrCreateRec(familyId) {
    if (!familyId) throw fail("no_family", "No family.");
    if (!ensureSchema()) throw fail("no_collection", "The data of the add-on is not set up yet - please try again in a minute.");
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("family", String(familyId));
        rec.set("settings", "{}");
        rec.set("sent", "{}");
    }
    return rec;
}
function parseObj(s) {
    try { const o = JSON.parse(s || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
}

// ---------------------------------------------------------------------------------------------
// Settings (read in the new and in the former form)
// ---------------------------------------------------------------------------------------------
function kindOf(v) {
    const k = String(v || "");
    if (KINDS.indexOf(k) >= 0) return k;
    return KIND_FORMER[k] || "opening";
}
function cleanSettings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const seen = {};
    const list = pick(src, "groups", "gruppen");
    const groups = (Array.isArray(list) ? list : []).slice(0, MAX_GROUPS).map(g => {
        if (!g || typeof g !== "object") return null;
        const kind = kindOf(pick(g, "kind", "art"));
        let id = /^[a-z0-9]{4,20}$/.test(String(g.id || "")) ? String(g.id) : newId();
        if (seen[id]) id = newId();
        seen[id] = true;
        const ents = {};
        const devList = pick(g, "devices", "geraete");
        const devices = (Array.isArray(devList) ? devList : []).map(d => {
            const entity = String((d && d.entity) || "").trim();
            if (!ENTITY_RE.test(entity) || entity.length > 120 || ents[entity]) return null;
            if (DOMAINS.indexOf(entity.split(".")[0]) < 0) return null;
            ents[entity] = true;
            return { entity: entity, name: cleanText(d.name, 60) || entity };
        }).filter(Boolean).slice(0, MAX_DEVICES);
        return {
            id: id,
            name: cleanText(g.name, 40),
            kind: kind,
            icon: cleanText(g.icon, 8),
            evening: pick(g, "evening", "abend") === true,
            devices: devices,
        };
    }).filter(Boolean);
    const evRaw = pick(src, "evening", "abend");
    const ev = evRaw && typeof evRaw === "object" ? evRaw : {};
    return {
        groups: groups,
        dashboard: src.dashboard !== false,
        overview: pick(src, "overview", "uebersicht") !== false,
        evening: { on: pick(ev, "on", "an") === true, time: cleanTime(pick(ev, "time", "zeit")) || "22:00" },
    };
}
function readSettings(rec) {
    return cleanSettings(parseObj(rec ? rec.getString("settings") : ""));
}
function haConnected(familyId) {
    try { smart().haOf(familyId); return true; } catch (e) { return false; }
}
// Admin: settings plus whether Home Assistant is connected at all
function settings(familyId) {
    return { settings: readSettings(loadRec(familyId)), haConnected: haConnected(familyId) };
}
// body: { settings } (the former form { einstellungen } is read as well)
function save(familyId, body) {
    const rec = loadOrCreateRec(familyId);
    const s = cleanSettings(body && (body.settings || body.einstellungen));
    rec.set("settings", JSON.stringify(s));
    $app.save(rec);
    dropCache(familyId);
    return { settings: s, haConnected: haConnected(familyId) };
}

// ---------------------------------------------------------------------------------------------
// States from Home Assistant (one call, short cache)
// ---------------------------------------------------------------------------------------------
function dropCache(familyId) {
    try { $app.store().remove(CACHE_KEY + familyId); } catch (e) { /* never mind */ }
}
// Map entity -> { state, name, dc } of all entities in the security domains
function statesOf(familyId, fresh) {
    if (!fresh) {
        try {
            const raw = $app.store().get(CACHE_KEY + familyId);
            if (raw) {
                const c = JSON.parse(String(raw));
                if (c && c.t > Date.now() - CACHE_MS && c.m) return c.m;
            }
        } catch (e) { /* load again */ }
    }
    const S = smart();
    const ha = S.haOf(familyId);
    const list = S.haRequest(ha, "GET", "/api/states") || [];
    const map = {};
    (Array.isArray(list) ? list : []).forEach(s => {
        const id = String((s && s.entity_id) || "");
        if (DOMAINS.indexOf(id.split(".")[0]) < 0) return;
        const a = s.attributes || {};
        map[id] = { state: String(s.state || ""), name: String(a.friendly_name || id), dc: String(a.device_class || "") };
    });
    try { $app.store().set(CACHE_KEY + familyId, JSON.stringify({ t: Date.now(), m: map })); } catch (e) { /* no cache */ }
    return map;
}

// One device: "ok" | "active" | "alarm" | "offline"
function deviceState(kind, entity, s) {
    if (!s) return "offline";
    const st = String(s.state || "").toLowerCase();
    if (!st || st === "unavailable" || st === "unknown") return "offline";
    const domain = entity.split(".")[0];
    const onOff = st === "on" ? "active" : "ok";
    const coverOpen = ["open", "opening", "closing"].indexOf(st) >= 0 ? "active" : "ok";
    switch (kindOf(kind)) {
        case "opening":
        case "shutter":
            return domain === "cover" ? coverOpen : onOff;
        case "lock":
            if (st === "locked") return "ok";
            if (st === "jammed") return "alarm";
            return "active";
        case "camera":
            if (domain === "camera") return st === "off" ? "ok" : "active";
            return onOff;
        case "detector":
            return st === "on" ? "alarm" : "ok";
        case "alarm":
            if (st === "triggered") return "alarm";
            if (st.indexOf("armed_") === 0) return "ok";
            return "active";
        case "motion":
            return onOff;
    }
    return "offline";
}
function groupLevel(g, counts) {
    if (counts.alarm) return "alarm";
    if (g.kind === "camera") {
        if (counts.active) return "ok";
        return counts.ok ? "off" : (counts.offline ? "offline" : "ok");
    }
    if (counts.active) return g.kind === "motion" ? "info" : "warn";
    if (counts.ok) return "ok";
    return counts.offline ? "offline" : "ok";
}
// Structured state of one group. withEntities: the app gets the entity IDs (for locking), the dashboard does not.
function groupStatus(g, map, withEntities) {
    const counts = { ok: 0, active: 0, alarm: 0, offline: 0 };
    const active = [], offline = [];
    g.devices.forEach(d => {
        const s = map ? map[d.entity] : null;
        const st = map ? deviceState(g.kind, d.entity, s) : "offline";
        counts[st]++;
        const item = { name: d.name, state: s ? String(s.state || "") : "" };
        if (withEntities) item.entity = d.entity;
        if (st === "active" || st === "alarm") { item.alarm = st === "alarm"; active.push(item); }
        else if (st === "offline") offline.push(item);
    });
    return {
        id: g.id, name: g.name, kind: g.kind, icon: g.icon,
        level: groupLevel(g, counts), count: g.devices.length,
        active: active, offline: offline,
    };
}
// where: "dashboard" | "app"
// -> { active, dashboard, overview, groups: [groupStatus], time, error?: "connection" | "ha" }
function status(familyId, where) {
    const s = readSettings(loadRec(familyId));
    const groups = s.groups.filter(g => g.devices.length);
    const out = { active: groups.length > 0, dashboard: s.dashboard, overview: s.overview, groups: [], time: new Date().toISOString() };
    if (where === "dashboard" && !s.dashboard) { out.active = false; return out; }
    if (!out.active) return out;
    let map = null;
    try { map = statesOf(familyId, false); }
    catch (err) { out.error = haConnected(familyId) ? "connection" : "ha"; }
    out.groups = groups.map(g => groupStatus(g, map, where === "app"));
    return out;
}

// ---------------------------------------------------------------------------------------------
// Entities for the admin (group editor)
// ---------------------------------------------------------------------------------------------
function entities(familyId) {
    const map = statesOf(familyId, true);
    const out = Object.keys(map).map(id => ({ id: id, name: map[id].name, domain: id.split(".")[0], dc: map[id].dc, state: map[id].state }));
    out.sort((a, b) => a.name.localeCompare(b.name));
    return { entities: out.slice(0, 2000) };
}

// ---------------------------------------------------------------------------------------------
// Lock (signed-in adults only, checked in security.pb.js)
// ---------------------------------------------------------------------------------------------
function lock(familyId, entity) {
    const ent = String(entity || "").trim();
    if (!ENTITY_RE.test(ent) || ent.split(".")[0] !== "lock") throw fail("invalid_lock", "Invalid lock.");
    const s = readSettings(loadRec(familyId));
    const known = s.groups.some(g => g.kind === "lock" && g.devices.some(d => d.entity === ent));
    if (!known) throw fail("unknown_lock", "This lock belongs to no security group.");
    const S = smart();
    S.haCall(S.haOf(familyId), ent, "lock.lock", {});
    dropCache(familyId);
    return { ok: true };
}
// true = this profile is a child (member with the kids' page / child lock) - children may not lock
function isChildProfile(userRec) {
    try {
        const mid = userRec.getString("member");
        if (!mid) return false;
        const members = require(`${__hooks}/pinn-dashboard.js`).membersOf(userRec.getString("family"));
        const m = members.find(x => x && x.id === mid);
        return require(`${__hooks}/pinn-push.js`).isChildMember(m);
    } catch (e) { return false; }
}

// ---------------------------------------------------------------------------------------------
// Answers of the former addresses /api/pinn/sicherheit/… (app windows with the script of version 1.x in the cache)
// ---------------------------------------------------------------------------------------------
const LEVEL_BACK = { off: "aus" };
function formerItem(d) {
    const o = { name: d.name, zustand: d.state };
    if (d.entity) o.entity = d.entity;
    if (d.alarm !== undefined) o.alarm = d.alarm;
    return o;
}
function toFormerStatus(st) {
    const out = { aktiv: !!st.active, dashboard: st.dashboard, uebersicht: st.overview, zeit: st.time,
        gruppen: (st.groups || []).map(g => ({ id: g.id, name: g.name, art: KIND_BACK[g.kind] || g.kind, icon: g.icon,
            stufe: LEVEL_BACK[g.level] || g.level, anzahl: g.count, aktiv: (g.active || []).map(formerItem), offline: (g.offline || []).map(formerItem) })) };
    if (st.error) out.fehler = st.error === "connection" ? "verbindung" : st.error;
    if (st.off) out.aus = true;
    return out;
}
function toFormerSettings(s) {
    return {
        gruppen: (s.groups || []).map(g => ({ id: g.id, name: g.name, art: KIND_BACK[g.kind] || g.kind, icon: g.icon, abend: g.evening, geraete: g.devices })),
        dashboard: s.dashboard, uebersicht: s.overview, abend: { an: s.evening.on, zeit: s.evening.time },
    };
}
function toFormer(kind, out) {
    if (!out || out.error && !out.groups && !out.settings && !out.entities) return out;
    if (kind === "status") return toFormerStatus(out);
    if (kind === "settings") return { einstellungen: toFormerSettings(out.settings), haVerbunden: out.haConnected };
    if (kind === "entities") return { entitaeten: out.entities };
    return out;
}

// ---------------------------------------------------------------------------------------------
// Evening check (cron every minute; cheap unless a family switched it on)
// ---------------------------------------------------------------------------------------------
function minutesOf(hhmm) {
    const m = /^(\d{2}):(\d{2})$/.exec(hhmm || "");
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : -1;
}
function eveningCron() {
    if (!findCol(COL)) return;
    let recs = [];
    // settings of version 1.x say "an":true, the new ones "on":true
    try { recs = $app.findRecordsByFilter(COL, "settings ~ '\"on\":true' || settings ~ '\"an\":true'", "", 200, 0); } catch (e) { recs = []; }
    recs.forEach(rec => {
        try { eveningFamily(rec); } catch (err) { console.log("[Security] Evening check failed: " + err.message); }
    });
}
function eveningFamily(rec) {
    const familyId = rec.getString("family");
    const s = readSettings(rec);
    if (!s.evening.on) return;
    const groups = s.groups.filter(g => g.evening && g.devices.length);
    if (!groups.length) return;
    const start = minutesOf(s.evening.time);
    if (start < 0) return;
    let admins = [];
    try { admins = $app.findRecordsByFilter("profiles", "family = {:f} && role = 'admin'", "", 50, 0, { f: familyId }); } catch (e) { admins = []; }
    if (!admins.length) return;
    const Z = require(`${__hooks}/pinn-time.js`);
    const sent = parseObj(rec.getString("sent"));
    const due = [];
    admins.forEach(u => {
        const w = Z.clockOfUser(u.id, familyId).wall();
        if (w.min < start || w.min >= start + EVENING_WINDOW_MIN) return;
        const key = w.iso + "|" + u.id;
        if (sent[key]) return;
        due.push({ u: u, key: key });
    });
    if (!due.length) return;
    // Remember first: even on an error along the way a message never comes twice
    const limit = Date.now() - SENT_DAYS * 86400000;
    Object.keys(sent).forEach(k => { const t = Date.parse(sent[k]); if (!t || t < limit) delete sent[k]; });
    due.forEach(x => { sent[x.key] = new Date().toISOString(); });
    rec.set("sent", JSON.stringify(sent));
    $app.save(rec);

    let map;
    try { map = statesOf(familyId, true); }
    catch (err) { console.log("[Security] Evening check: Home Assistant not reachable - " + err.message); return; }
    const open = groups.map(g => groupStatus(g, map, false))
        .filter(st => st.level === "warn" || st.level === "alarm");
    if (!open.length) return;
    const PT = require(`${__hooks}/pinn-pushtext.js`);
    const push = require(`${__hooks}/pinn-push.js`);
    const wg = PT.livingTypeOf(familyId) === "shared_flat";
    let n = 0;
    due.forEach(x => {
        const lang = PT.langOfUser(x.u);
        const lines = open.map(st => {
            const names = st.active.map(d => st.kind === "alarm" && !d.alarm
                ? d.name + " (" + (PT.tk(lang, "push.security.disarmed", {}, wg) || "disarmed") + ")"
                : d.name);
            return (st.icon || KIND_ICONS[st.kind] || "") + " " + (st.name || "") + ": " + names.join(", ");
        });
        const title = PT.tk(lang, "push.security.eveningTitle", {}, wg) || "🛡️ Not everything is closed";
        try {
            n += push.notifyUser(x.u.id, { title: title, text: lines.join("\n"), url: "/", tag: "security-evening", urgency: "normal", raw: true }) || 0;
        } catch (err) { console.log("[Security] Push: " + err.message); }
    });
    if (n) console.log("[Security] Evening check: " + n + " message(s) sent.");
}

module.exports = {
    COL, KINDS, KIND_FORMER, DOMAINS,
    ensureSchema, cleanSettings, readSettings, settings, save, status, entities, lock, fail,
    isChildProfile, deviceState, groupStatus, eveningCron, toFormer,
};
