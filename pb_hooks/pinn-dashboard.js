// pb_hooks/pinn-dashboard.js
// Not a *.pb.js -> NOT loaded as a hook automatically, only included via require()
// (routes in dashboard.pb.js, setup via pinn-users.js -> ensureSchema).
//
// Family dashboard (e.g. an iPad in the kitchen):
//  - An admin of the family sets up a device as a dashboard. The device gets a random key for it.
//    The server only stores its SHA-256 value in the locked collection "dashboard_geraete"
//    (reachable only via the routes; deleting the family deletes it as well).
//  - If the same device is set up as a dashboard again (e.g. because the key was missing on the
//    device after an app update), the existing entry only gets a new key - no second device is
//    created. It is recognised by the device cookie (pinn-sessions.js), otherwise by the same name
//    + the same device type/browser (without version numbers), never by the network address.
//    Duplicate dashboard devices from earlier versions are merged when the server starts.
//  - With this key the device shows the profiles of its family without a login and opens a profile
//    after entering its PIN.
//  - PIN: 4 or 6 digits. Stored in the profile in the hidden field "dashboard_pin" as
//    "<length>$<salt>$<SHA-256(salt:PIN)>" - never in plain text.
//  - Since 1.118.4 a PIN is mandatory as soon as the family has a dashboard (pinRequired): a profile
//    without a PIN can only be opened at the dashboard with its password (login route, field
//    "passwort"); the app then asks for a new PIN right away. Its own PIN cannot be removed while
//    the dashboard exists (an admin can still reset someone else's PIN - that person then logs in
//    with the password once more and sets a new one).
//  - After 5 wrong PINs (or passwords) the profile is locked at the dashboard: 30 seconds, then twice
//    as long each time, at most 15 minutes. The counters only live in memory (no writing to disk,
//    back to 0 after a restart).
//  - Guests (role "gast") have no known password and no PIN - they only enter the app via the
//    dashboard, with a tap.
//  - Since 1.134.0: kids with "kids' page only" (member with the kids' page switched on and not
//    kidsOnly: false, profile role "mitglied") open with a tap as well - no PIN, no password. They
//    only ever see their kids' page (the app takes care of that); kidsOnlyProfile() decides it here.
//
//  - Background per family: an admin chooses default, a colour, a gradient or an own picture under
//    Account → "Dashboard background". Stored in the locked collection "dashboard_hintergruende"
//    (one record per family, deleting the family deletes it as well). The picture is shrunk in the
//    app (JPEG) and stored as image data. Along with the profiles the dashboard device only gets the
//    small style plus its stamp and loads the picture itself only if it changed (after that it is on
//    the device - offline too).
//
// Gentle on CPU and memory: only single database accesses per action, no schedule.
// "last used" is stored at most once a day per device.
// Style and stamp of the background are also kept in memory, so that opening the dashboard does not
// read the big picture from the database every time.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const DEVICES = "dashboard_devices";
const PIN_FIELD = "dashboard_pin";
const MAX_FAILS = 5;
const LOCK_PREFIX = "pinnPinLock:";
const BACKGROUND = "dashboard_backgrounds";
const BG_CACHE_PREFIX = "e2:pinnDashBg:";
const BG_MAX_CHARS = 2600000;          // image data (Base64) at most about 1.9 MB
// Kinds of the background (English since 2.0.0; former values "farbe", "verlauf", "bild" – pinn-former.js)
const BG_KINDS = ["standard", "color", "gradient", "image"];
const FIELDS_KEY = "pinnDashFields2";
const NEW_FIELDS = [
    { name: "device_cookie", max: 64 },   // device cookie
    { name: "device_hash", max: 64 },   // device type/browser (checksum)
];

function base() {
    return require(`${__hooks}/pinn-users.js`);
}

// ---------------------------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------------------------
// Creates the collections "dashboard_geraete" and "dashboard_hintergruende" if they are missing.
// true = both exist.
function ensureSchema() {
    const devices = ensureDeviceSchema();
    const bg = ensureBackgroundSchema();
    return devices && bg;
}

function hasField(col, name) {
    try { return !!col.fields.getByName(name); } catch (e) { return false; }
}
// Adds missing newer fields (once per server start)
function ensureDeviceFields() {
    try { if ($app.store().get(FIELDS_KEY) === "1") return true; } catch (e) { /* check */ }
    const col = base().findCol(DEVICES);
    if (!col) return false;
    let changed = false;
    NEW_FIELDS.forEach(f => {
        if (hasField(col, f.name)) return;
        try { col.fields.add(new TextField({ name: f.name, max: f.max })); changed = true; }
        catch (err) { console.log("[Dashboard] Field \"" + f.name + "\" could not be added: " + err.message); }
    });
    if (changed) {
        try { $app.save(col); console.log("[Dashboard] Collection \"" + DEVICES + "\" extended by the device detection."); }
        catch (err) { console.log("[Dashboard] Fields not saved: " + err.message); return false; }
    }
    try { $app.store().set(FIELDS_KEY, "1"); } catch (e) { /* ignore */ }
    return true;
}

function ensureDeviceSchema() {
    const lib = base();
    if (lib.findCol(DEVICES)) { ensureDeviceFields(); return true; }
    const fam = lib.findCol(lib.FAMILIES);
    if (!fam) return false; // family collection still missing - try again on the next call
    try {
        lib.createCollection({
            type: "base",
            name: DEVICES,
            fields: [
                { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                { name: "name", type: "text", max: 60 },
                { name: "key", type: "text", max: 128 },
                { name: "created_by", type: "text", max: 30 },
                { name: "last_seen", type: "text", max: 30 },
                { name: "device_cookie", type: "text", max: 64 },
                { name: "device_hash", type: "text", max: 64 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE INDEX `idx_dashboard_devices_key` ON `" + DEVICES + "` (`key`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        });
        console.log("[Dashboard] Collection \"" + DEVICES + "\" created.");
        try { $app.store().set(FIELDS_KEY, "1"); } catch (e) { /* ignore */ }
        return true;
    } catch (err) {
        console.log("[Dashboard] Collection \"" + DEVICES + "\" could not be created: " + err.message);
        return false;
    }
}

function ensureBackgroundSchema() {
    const lib = base();
    if (lib.findCol(BACKGROUND)) return true;
    const fam = lib.findCol(lib.FAMILIES);
    if (!fam) return false;
    try {
        lib.createCollection({
            type: "base",
            name: BACKGROUND,
            fields: [
                { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                { name: "style", type: "json", maxSize: 4000 },
                { name: "image", type: "text", max: BG_MAX_CHARS + 100 },
                { name: "revision", type: "text", max: 30 },
                { name: "changed_by", type: "text", max: 30 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE INDEX `idx_dashboard_backgrounds_family` ON `" + BACKGROUND + "` (`family`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        });
        console.log("[Dashboard] Collection \"" + BACKGROUND + "\" created.");
        return true;
    } catch (err) {
        console.log("[Dashboard] Collection \"" + BACKGROUND + "\" could not be created: " + err.message);
        return false;
    }
}

// ---------------------------------------------------------------------------------------------
// Devices
// ---------------------------------------------------------------------------------------------
function hashKey(key) {
    return $security.sha256("pinn-dashboard:" + String(key));
}
function cleanDeviceName(v) {
    return String(v || "").replace(/\s+/g, " ").trim().slice(0, 60);
}

// Finds an existing dashboard device of the same family: first by the device cookie, otherwise by
// the same name + the same device type/browser. An entry with a different cookie is a different
// device and is only taken if this device has only just been given a new cookie.
function findSameDevice(familyId, name, opts) {
    const o = opts || {};
    if (!ensureDeviceFields()) return null;
    if (o.kennung && !o.kennungNeu) {
        try { return $app.findFirstRecordByFilter(DEVICES, "family = {:f} && device_cookie = {:k}", { f: familyId, k: o.kennung }); } catch (e) { /* go on */ }
    }
    if (!o.merkmal) return null;
    let recs = [];
    try { recs = $app.findRecordsByFilter(DEVICES, "family = {:f} && device_hash = {:m}", "-last_seen", 50, 0, { f: familyId, m: o.merkmal }); } catch (e) { recs = []; }
    const n = name.toLowerCase();
    for (let i = 0; i < recs.length; i++) {
        const r = recs[i];
        if (r.getString("name").toLowerCase() !== n) continue;
        const k = r.getString("device_cookie");
        if (k && o.kennung && k !== o.kennung && !o.kennungNeu) continue;
        return r;
    }
    return null;
}

// Sets up a dashboard device. If the same device is already registered, it only gets a new key
// (no second device). The key is returned in plain text only here, once.
// opts: { kennung, kennungNeu, merkmal } from pinn-sessions.js (optional)
function newDevice(familyId, name, userId, opts) {
    if (!familyId) throw new Error(srvMsg("srv.profileNoFamily"));
    if (!ensureDeviceSchema()) throw new Error(srvMsg("srv.collectionMissing", { name: DEVICES }));
    const o = opts || {};
    const cleanName = cleanDeviceName(name) || "Dashboard";
    const key = $security.randomString(48);
    let rec = findSameDevice(String(familyId), cleanName, o);
    if (!rec) {
        rec = new Record($app.findCollectionByNameOrId(DEVICES));
        rec.set("family", familyId);
    }
    rec.set("name", cleanName);
    rec.set("key", hashKey(key));
    rec.set("created_by", String(userId || ""));
    rec.set("last_seen", new Date().toISOString());
    if (o.kennung) rec.set("device_cookie", String(o.kennung));
    if (o.merkmal) rec.set("device_hash", String(o.merkmal));
    $app.save(rec);
    return { id: rec.id, key: key, name: rec.getString("name") };
}

// Merges duplicate dashboard devices from earlier versions: same family + same name. The most
// recently used entry stays; older ones are only removed if they have not been used since the newer
// one was created (two devices with the same name used at the same time both stay).
function msOf(v) {
    const s = String(v || "").trim();
    if (!s) return 0;
    const t = Date.parse(s.replace(" ", "T"));
    return isFinite(t) ? t : 0;
}
function activeMs(r) {
    return Math.max(msOf(r.getString("last_seen")), msOf(r.getString("created")));
}
function mergeDuplicates() {
    if (!base().findCol(DEVICES)) return 0;
    ensureDeviceFields();
    let recs = [];
    try { recs = $app.findRecordsByFilter(DEVICES, "id != ''", "", 0, 0); } catch (e) { recs = []; }
    if (recs.length < 2) return 0;
    const groups = {};
    recs.forEach(r => {
        const key = r.getString("family") + "|" + r.getString("name").toLowerCase();
        (groups[key] = groups[key] || []).push(r);
    });
    let n = 0;
    Object.keys(groups).forEach(key => {
        const g = groups[key];
        if (g.length < 2) return;
        g.sort((a, b) => activeMs(b) - activeMs(a));
        const keepSince = msOf(g[0].getString("created"));
        for (let i = 1; i < g.length; i++) {
            if (!keepSince || activeMs(g[i]) >= keepSince) continue; // still used in parallel
            try { $app.delete(g[i]); n++; } catch (e) { /* already gone */ }
        }
    });
    if (n) console.log("[Dashboard] " + n + " duplicate dashboard devices merged.");
    return n;
}

// Device for a key, or null
function findDevice(key) {
    const k = String(key || "");
    if (k.length < 20 || k.length > 200) return null;
    if (!base().findCol(DEVICES)) return null;
    try {
        return $app.findFirstRecordByFilter(DEVICES, "key = {:h}", { h: hashKey(k) });
    } catch (e) {
        return null;
    }
}

// Stores "last used" at most once a day
function touchDevice(rec) {
    const now = new Date().toISOString();
    if (rec.getString("last_seen").slice(0, 10) === now.slice(0, 10)) return;
    try {
        rec.set("last_seen", now);
        $app.save(rec);
    } catch (e) { /* ignore */ }
}

function listDevices(familyId) {
    if (!familyId || !base().findCol(DEVICES)) return [];
    try {
        return $app.findRecordsByFilter(DEVICES, "family = {:f}", "-created", 0, 0, { f: String(familyId) }).map(r => ({
            id: r.id,
            name: r.getString("name"),
            lastSeen: r.getString("last_seen"),
            created: r.getString("created"),
        }));
    } catch (e) {
        return [];
    }
}

// Removes a device of the own family. If it is already gone, that counts as done.
function removeDevice(familyId, id) {
    if (!base().findCol(DEVICES)) return;
    let rec = null;
    try { rec = $app.findRecordById(DEVICES, String(id || "")); } catch (e) { return; }
    if (rec.getString("family") !== String(familyId || "")) throw new Error(srvMsg("srv.deviceOtherFamily"));
    $app.delete(rec);
}

// ---------------------------------------------------------------------------------------------
// Background per family
// ---------------------------------------------------------------------------------------------
function cleanHex(v) {
    const s = String(v || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : "";
}
// Only takes known, simple values. Input with English or former keys/values (the app sends the former ones until
// former addresses) -> { kind, color, gradient, dim } (stored like this since 2.0.0)
function cleanStyle(input) {
    const src = require(`${__hooks}/pinn-former.js`).toNew("background", (input && typeof input === "object" && !Array.isArray(input)) ? input : {});
    let kind = String(src.kind || "standard");
    if (BG_KINDS.indexOf(kind) < 0) kind = "standard";
    let dim = parseInt(src.dim, 10);
    if (!isFinite(dim)) dim = 25;
    dim = Math.max(0, Math.min(70, dim));
    const gradient = String(src.gradient || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 20);
    return {
        kind: kind,
        color: cleanHex(src.color) || "#2F4B41",
        gradient: require(`${__hooks}/pinn-vocab.js`).value("gradient", gradient) || "dawn",
        dim: dim,
    };
}
// The style with the former keys ({ art, farbe, verlauf, abdunkeln } with the former kinds) – for former route addresses
// The style with the former keys and values (answers through a former route address, pinn-routes.js)
function styleForApp(style) { return require(`${__hooks}/pinn-former.js`).toFormer("background", style); }
// Checks image data: only JPEG/PNG/WebP as Base64, not too big. "" = invalid.
function cleanImage(v) {
    const s = String(v || "");
    if (!s || s.length > BG_MAX_CHARS) return "";
    const m = /^data:image\/(jpeg|png|webp);base64,/.exec(s.slice(0, 40));
    if (!m) return "";
    const data = s.slice(m[0].length);
    if (data.length < 100 || /[^A-Za-z0-9+/=]/.test(data)) return "";
    return s;
}

function backgroundRecord(familyId) {
    if (!familyId || !base().findCol(BACKGROUND)) return null;
    try {
        return $app.findFirstRecordByFilter(BACKGROUND, "family = {:f}", { f: String(familyId) });
    } catch (e) {
        return null;
    }
}
function parseStyle(rec) {
    let raw = {};
    try {
        raw = require(`${__hooks}/calendar-sync.js`).parseRecordData(rec.get("style")) || {};
    } catch (e) { raw = {}; }
    return cleanStyle(raw);
}
// Small description (without the picture) of a record – for the app
function metaOf(rec) {
    if (!rec) return { style: cleanStyle({}), revision: "", image: false };
    const style = parseStyle(rec);
    const hasImage = rec.getString("image").length > 0;
    if (style.kind === "image" && !hasImage) style.kind = "standard";
    return { style: style, revision: rec.getString("revision"), image: hasImage };
}
function cacheMeta(familyId, meta) {
    try { $app.store().set(BG_CACHE_PREFIX + familyId, JSON.stringify(meta)); } catch (e) { /* ignore */ }
}
// Style + stamp + "has picture" - from memory, otherwise once from the database
function backgroundMeta(familyId) {
    const fid = String(familyId || "");
    if (!fid) return metaOf(null);
    try {
        const raw = $app.store().get(BG_CACHE_PREFIX + fid);
        if (raw) return JSON.parse(String(raw));
    } catch (e) { /* read again */ }
    const meta = metaOf(backgroundRecord(fid));
    cacheMeta(fid, meta);
    return meta;
}
// Style + image data (for the settings and the dashboard device)
function backgroundFull(familyId) {
    const rec = backgroundRecord(familyId);
    const meta = metaOf(rec);
    return { style: meta.style, revision: meta.revision, image: rec ? rec.getString("image") : "" };
}
// Saves. bild: undefined = leave unchanged, "" / null = remove, otherwise new image data.
function saveBackground(familyId, userId, style, image) {
    if (!familyId) throw new Error(srvMsg("srv.profileNoFamily"));
    if (!ensureBackgroundSchema()) throw new Error(srvMsg("srv.collectionMissing", { name: BACKGROUND }));
    let rec = backgroundRecord(familyId);
    if (!rec) {
        rec = new Record($app.findCollectionByNameOrId(BACKGROUND));
        rec.set("family", familyId);
        rec.set("image", "");
    }
    const clean = cleanStyle(style);
    if (image !== undefined) {
        if (image === null || image === "") {
            rec.set("image", "");
        } else {
            const img = cleanImage(image);
            if (!img) throw new Error(srvMsg("srv.imageInvalid"));
            rec.set("image", img);
        }
    }
    if (clean.kind === "image" && !rec.getString("image")) throw new Error(srvMsg("srv.pickImageFirst"));
    rec.set("style", clean);
    rec.set("revision", String(Date.now()));
    rec.set("changed_by", String(userId || ""));
    $app.save(rec);
    const meta = { style: clean, revision: rec.getString("revision"), image: rec.getString("image").length > 0 };
    cacheMeta(String(familyId), meta);
    return meta;
}

// ---------------------------------------------------------------------------------------------
// Kids' page only (since 1.134.0)
// ---------------------------------------------------------------------------------------------
// Family members (only the "members" area, the rest of the family data is not loaded)
function membersOf(familyId) {
    const fid = String(familyId || "");
    if (!fid) return [];
    try {
        const area = require(`${__hooks}/pinn-areas.js`).readMany(fid, ["members"]);
        if (area && Array.isArray(area.members)) return area.members;
    } catch (e) { /* not moved yet - read the family data */ }
    try {
        const data = base().loadFamilyDataFor(fid) || {};
        return Array.isArray(data.members) ? data.members : [];
    } catch (e) {
        return [];
    }
}
// Same rule as memberKidsOnly() in js/dashboard.js: kids' page on and not explicitly switched off
function memberKidsOnly(m) {
    return !!(m && m.kid && m.kid.enabled && m.kidsOnly !== false);
}
// true = this profile is a kid with "kids' page only" (never admins, guests or the main admin)
function kidsOnlyProfile(rec, members) {
    if (!rec) return false;
    const role = rec.getString("role") || "member";
    if (role !== "member") return false;
    const mid = rec.getString("member");
    if (!mid) return false;
    const list = Array.isArray(members) ? members : membersOf(rec.getString("family"));
    return list.some(m => m && m.id === mid && memberKidsOnly(m));
}

// ---------------------------------------------------------------------------------------------
// Profiles for the dashboard (only what is needed, no e-mail address or the like)
// ---------------------------------------------------------------------------------------------
function profilesFor(familyId) {
    const lib = base();
    let recs = [];
    try {
        recs = $app.findRecordsByFilter(lib.USERS, "family = {:f}", "", 0, 0, { f: String(familyId || "") });
    } catch (e) {
        recs = [];
    }
    const members = membersOf(familyId);
    return recs
        .filter(r => r.getString("role") !== "main_admin")
        .map(r => ({
            id: r.id,
            username: r.getString("username"),
            role: r.getString("role") || "member",
            member: r.getString("member"),
            pin: pinLength(r),
            kidsPage: kidsOnlyProfile(r, members),
        }))
        .sort((a, b) => a.username.localeCompare(b.username));
}

// ---------------------------------------------------------------------------------------------
// Numbers under the picture on the profile selection: open tasks (since 1.143.0) and unread chats
// (since 1.144.0) - visible without signing in, so everybody sees at a glance what is waiting
// ---------------------------------------------------------------------------------------------
// true = the numbers are shown. On by default since 1.144.0; an admin can switch them off
// (settings area, key dashboardCounts = false). The 1.143.0 key dashboardOpenTaskCount is no longer read.
function countsEnabled(familyId) {
    const fid = String(familyId || "");
    if (!fid) return false;
    try {
        const area = require(`${__hooks}/pinn-areas.js`).readMany(fid, ["settings"]);
        if (area && typeof area === "object") return area.dashboardCounts !== false;
    } catch (e) { /* not moved yet - read the family data */ }
    try {
        const data = base().loadFamilyDataFor(fid) || {};
        return data.dashboardCounts !== false;
    } catch (e) {
        return true;
    }
}
// Adds "offen" (open, due tasks - same rule as the app icon) to every profile that has a member and
// "chats" (unread chat messages - same rule as the number behind "Chat" in the menu) to every profile
// that can use the chat (not guests, not kids with "kids' page only"). Without the switch the profiles stay as they are.
function attachCounts(familyId, profiles) {
    if (!countsEnabled(familyId)) return false;
    const fid = String(familyId);
    let tasks = {};
    try {
        tasks = require(`${__hooks}/pinn-push.js`).openTaskCountsForFamily(fid, membersOf(fid));
    } catch (e) { tasks = {}; }
    const chatIds = profiles.filter(p => p.role !== "guest" && !p.kidsPage).map(p => p.id);
    let chats = {};
    try {
        // unread chat messages - only while the add-on "chat" is installed and switched on (since 1.172.0)
        const chat = require(`${__hooks}/pinn-addons.js`).serverModule("chat");
        if (chat && typeof chat.unreadCountsForFamily === "function") chats = chat.unreadCountsForFamily(fid, chatIds);
    } catch (e) { chats = {}; }
    profiles.forEach(p => {
        if (p.role === "guest") return;
        if (p.member) p.open = tasks[p.member] || 0;
        if (chatIds.indexOf(p.id) >= 0) p.chats = chats[p.id] || 0;
    });
    return true;
}

// Waste collections for the profile selection (since 1.186.0): on by default, an admin can switch it off
// (settings area, key dashboardWaste = false)
function wasteFor(familyId) {
    const fid = String(familyId || "");
    if (!fid) return null;
    let on = true;
    try {
        const area = require(`${__hooks}/pinn-areas.js`).readMany(fid, ["settings"]);
        if (area && typeof area === "object") on = area.dashboardWaste !== false;
    } catch (e) { on = true; }
    if (!on) return null;
    try { return require(`${__hooks}/pinn-waste.js`).nextDays(fid); } catch (e) { return []; }
}

// ---------------------------------------------------------------------------------------------
// PIN required (since 1.118.4)
// ---------------------------------------------------------------------------------------------
// true = the family has at least one dashboard device -> every profile needs a PIN
function pinRequired(familyId) {
    const f = String(familyId || "");
    if (!f || !base().findCol(DEVICES)) return false;
    try {
        return $app.findRecordsByFilter(DEVICES, "family = {:f}", "", 1, 0, { f: f }).length > 0;
    } catch (e) {
        return false;
    }
}
// Profiles that must have a PIN: everyone except guests (no known password), the main admin and
// kids with "kids' page only"
function needsPin(rec) {
    const role = rec ? rec.getString("role") : "";
    return !!rec && role !== "guest" && role !== "main_admin" && !kidsOnlyProfile(rec);
}

// ---------------------------------------------------------------------------------------------
// PIN
// ---------------------------------------------------------------------------------------------
function parsePin(rec) {
    let raw = "";
    try { raw = rec.getString(PIN_FIELD); } catch (e) { raw = ""; }
    const parts = String(raw || "").split("$");
    if (parts.length !== 3) return null;
    const len = parseInt(parts[0], 10);
    if ((len !== 4 && len !== 6) || !parts[1] || !parts[2]) return null;
    return { len: len, salt: parts[1], hash: parts[2] };
}
// 0 = no PIN, otherwise 4 or 6
function pinLength(rec) {
    const p = parsePin(rec);
    return p ? p.len : 0;
}
function validPinFormat(pin) {
    return /^(\d{4}|\d{6})$/.test(String(pin || ""));
}
function hashPin(salt, pin) {
    return $security.sha256(String(salt) + ":" + String(pin));
}
// Empty PIN = remove the PIN. Throws on an invalid format.
function setPin(rec, pin) {
    const p = String(pin || "").trim();
    if (!p) {
        rec.set(PIN_FIELD, "");
        return;
    }
    if (!validPinFormat(p)) throw new Error(require(`${__hooks}/pinn-messages.js`).msg("srv.pinFormat"));
    const salt = $security.randomString(16);
    rec.set(PIN_FIELD, p.length + "$" + salt + "$" + hashPin(salt, p));
}
// true = the PIN is right (or the profile has no PIN at all)
function checkPin(rec, pin) {
    const p = parsePin(rec);
    if (!p) return true;
    const given = String(pin || "");
    if (!validPinFormat(given) || given.length !== p.len) return false;
    return $security.equal(p.hash, hashPin(p.salt, given));
}

// ---------------------------------------------------------------------------------------------
// Lock after too many failed attempts (in memory only)
// ---------------------------------------------------------------------------------------------
function readLock(id) {
    try {
        const raw = $app.store().get(LOCK_PREFIX + id);
        const parts = String(raw || "").split("|");
        return { n: parseInt(parts[0], 10) || 0, until: parseInt(parts[1], 10) || 0 };
    } catch (e) {
        return { n: 0, until: 0 };
    }
}
// Remaining lock in seconds (0 = not locked)
function lockedFor(id) {
    const rest = readLock(id).until - Date.now();
    return rest > 0 ? Math.ceil(rest / 1000) : 0;
}
// Counts a failed attempt. Returns the new lock in seconds (0 = not locked yet).
function registerFail(id) {
    const lock = readLock(id);
    const n = lock.n + 1;
    let until = 0;
    if (n >= MAX_FAILS) {
        const seconds = Math.min(15 * 60, 30 * Math.pow(2, n - MAX_FAILS));
        until = Date.now() + seconds * 1000;
    }
    try { $app.store().set(LOCK_PREFIX + id, n + "|" + until); } catch (e) { /* ignore */ }
    return until ? Math.ceil((until - Date.now()) / 1000) : 0;
}
function clearFails(id) {
    try { $app.store().remove(LOCK_PREFIX + id); } catch (e) { /* ignore */ }
}
function waitText(seconds) {
    const s = Math.max(1, Math.round(seconds));
    if (s < 60) return srvMsg("srv.waitSeconds", { n: s });
    return srvMsg("srv.waitMinutes", { n: Math.ceil(s / 60) });
}

module.exports = {
    DEVICES, PIN_FIELD, BACKGROUND,
    ensureSchema, newDevice, findDevice, mergeDuplicates, touchDevice, listDevices, removeDevice, cleanDeviceName,
    profilesFor, countsEnabled, attachCounts, wasteFor, pinLength, setPin, checkPin, validPinFormat, pinRequired, needsPin, membersOf, memberKidsOnly, kidsOnlyProfile,
    lockedFor, registerFail, clearFails, waitText,
    backgroundMeta, backgroundFull, saveBackground, cleanStyle, styleForApp,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see GLOSSARY.md).
Object.assign(module.exports, {
    GERAETE: module.exports.DEVICES,
    HINTERGRUND: module.exports.BACKGROUND,
    doppelteZusammenfuehren: module.exports.mergeDuplicates
});
