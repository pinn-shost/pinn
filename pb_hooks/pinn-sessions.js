// pb_hooks/pinn-sessions.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require()
// (routes, sign-in hook and per-request check in sessions.pb.js).
//
// Device management: every sign-in of a profile (password, family dashboard, renewal at
// app start) belongs to a "session" in the locked collection "sitzungen" - one record per
// device and profile. In the app: Account → "Signed-in devices" (own ones) or, for admins, under
// Manage profile → "Devices & sign-in", for the main admin on their screen.
//
//  - The session ID is stored as an additional value "sid" in the sign-in token (same signature as with
//    PocketBase, the token stays perfectly valid for PocketBase). Every request with a token checks whether
//    the session still exists - "Sign out" of a device deletes it, after which the device only gets
//    401 with the header "X-Pinn-Signed-Out: 1" (also "X-Pinn-Abgemeldet: 1" for older app windows) and deletes its pinn. data.
//  - The check per request is gentle: the result stays in memory for 60 seconds,
//    "last active" is saved at most every 5 minutes.
//  - A device signs in with a random device identifier (X-Pinn-Device-Id, until 2.0.0 X-Pinn-Geraet-Id) and a
//    readable name (X-Pinn-Device, until 2.0.0 X-Pinn-Geraet, e.g. "iPhone · App"). If the same device signs in again with the same
//    profile (e.g. at the family dashboard), the existing session is reused.
//  - Recognising a device (without a network address - it changes constantly), in this order:
//      1. Session ID in the previous token
//      2. Device cookie "pinn_device" (until 2.0.0 "pinn_geraet") - set by the server itself (HttpOnly, 400 days). It survives
//         app updates and clearing the app storage, because the app can neither read nor delete it.
//      3. Device identifier of the app (X-Pinn-Device-Id)
//      4. Device characteristics: profile + kind (app/dashboard) + device name + device type/browser (without
//         version numbers, so that even an iOS or browser update changes nothing)
//    This way an app update no longer creates a new device.
//  - The network address (IP) is neither stored nor shown for devices - it plays no role in
//    the recognition. Old stored addresses are cleared on server start.
//  - If the same push address registers for another session of the same profile, it is the same
//    device: the older entry is merged with the current one (instead of staying as a duplicate).
//  - Duplicate entries from earlier (same device characteristics, the older one not used since)
//    are merged on server start and at night - the push address moves along in the process.
//  - Push: a device's push address is assigned to its session. If the device is signed out,
//    it also gets no notifications any more.
//  - "Sign out everywhere" additionally renews the profile's token key - so older
//    sign-ins without a session ID become invalid immediately as well.
//  - Sign-ins from before this update have no session ID yet; they get one the
//    next time the app is opened (the app renews the sign-in on every start).
//
// Protection against brute-forcing (in addition to the lock per profile in pinn-dashboard.js):
//  - The only place where the network address still counts (in memory only):
//    counts failed sign-ins and unknown family names per network address (IP).
//    After 20 failed attempts within 30 minutes the address is blocked: 1 minute, then each time
//    twice as long, 30 minutes at most. In memory only, back to 0 after a restart.
//  - If a profile is locked because of too many wrong passwords, the admins of the family
//    (or the main admin) get a push message and it appears in the error log (area "Sign-in").
//    An admin can lift the lock in the profile's device management.
//
// Since 1.147.0:
//  - The app reports its device on every start (POST /api/pinn/sessions/device, reportDevice): readable name, kind of
//    device (typ: phone | tablet | desktop) and its device identifier. The entry thus always shows the right device,
//    also when the name of the sign-in was too vague ("Browser"). The list shows a short ID (first characters of the
//    device identifier) so two devices of the same kind can be told apart.
//  - Own name per device (eigenname, "umbenennen") – wins over the detected name.
//  - Push subscriptions of the profile that belong to no session are no longer listed as an entry of their own
//    (since 1.147.1). A leftover subscription of a device that already has a session with a push address
//    (same device name) is removed instead - otherwise that device would get every message twice.
//
// Since 1.150.4:
//  - Merging duplicates and removing leftover subscriptions only trust push addresses that still exist
//    (a dead address in a session never costs the device its working subscription); after a "410 Gone" the
//    session forgets the dead address. hasPush(e) tells the app whether its device had notifications on.
//
// Since 1.147.1:
//  - Entries of the same profile with the same device identifier (geraet_id) are one device: the list shows them
//    once (most recently used entry), they count once, and signing out removes all of them. Two sign-ins at the
//    same moment (family dashboard) used to leave two entries with the same short ID.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL = "sessions";
const USERS = "profiles";
const CACHE_PREFIX = "pinnSession:";
const SCHEMA_KEY = "pinnSessionSchema";
const CHECK_MS = 60 * 1000;          // Check the session in the database at most once per minute
const TOUCH_MS = 5 * 60 * 1000;      // save "last active" at most every 5 minutes
const PIN_LOCK_PREFIX = "pinnPinLock:"; // as in pinn-dashboard.js
const IP_PREFIX = "pinnIpLock:";
const IP_MAX = 20;
const IP_WINDOW_MS = 30 * 60 * 1000;
const IP_MAX_LOCK_S = 30 * 60;
const MESSAGE_PREFIX = "pinnLockReport:";
const FIELDS_KEY = "pinnSessionFields3";
const COOKIE = "pinn_device";
const COOKIE_FORMER = "pinn_geraet";   // until 2.0.0 - still recognised, replaced by the new cookie on the next sign-in
const COOKIE_DAYS = 400;
// Fields that were added after the first version (are added when needed)
const NEW_FIELDS = [
    { name: "device_cookie", max: 64 },   // Device cookie
    { name: "device_hash", max: 64 },   // Device characteristics (checksum)
    { name: "type", max: 16 },       // phone | tablet | desktop (since 1.147.0)
    { name: "custom_name", max: 60 }, // own name given in the app (since 1.147.0)
];
const TYPES = ["phone", "tablet", "desktop"];

function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function nowIso() { return new Date().toISOString(); }

// ---------------------------------------------------------------------------------------------
// Einrichtung
// ---------------------------------------------------------------------------------------------
function schemaReady() {
    try { if ($app.store().get(SCHEMA_KEY) === "1") return true; } catch (e) { /* check */ }
    const ok = !!findCol(COL);
    if (ok) { try { $app.store().set(SCHEMA_KEY, "1"); } catch (e) { /* ignore */ } }
    return ok;
}
function hasField(col, name) {
    try { return !!col.fields.getByName(name); } catch (e) { return false; }
}
// Add missing newer fields (once per server start)
function ensureFields() {
    try { if ($app.store().get(FIELDS_KEY) === "1") return true; } catch (e) { /* check */ }
    const col = findCol(COL);
    if (!col) return false;
    let changed = false;
    NEW_FIELDS.forEach(f => {
        if (hasField(col, f.name)) return;
        try { col.fields.add(new TextField({ name: f.name, max: f.max })); changed = true; }
        catch (err) { console.log("[Devices] Field \"" + f.name + "\" could not be added: " + err.message); }
    });
    if (changed) {
        try { $app.save(col); console.log("[Devices] Collection \"" + COL + "\" extended by the device detection."); }
        catch (err) { console.log("[Devices] Fields not saved: " + err.message); return false; }
    }
    try { $app.store().set(FIELDS_KEY, "1"); } catch (e) { /* ignore */ }
    return true;
}
function ensureSchema() {
    if (schemaReady()) { ensureFields(); return true; }
    const users = findCol(USERS);
    if (!users) return false;
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "profile", type: "relation", collectionId: users.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: true },
                { name: "family", type: "text", max: 40 },
                { name: "name", type: "text", max: 100 },
                { name: "agent", type: "text", max: 400 },
                { name: "ip", type: "text", max: 60 },
                { name: "device_id", type: "text", max: 64 },
                { name: "device_cookie", type: "text", max: 64 },
                { name: "device_hash", type: "text", max: 64 },
                { name: "type", type: "text", max: 16 },
                { name: "custom_name", type: "text", max: 60 },
                { name: "kind", type: "text", max: 20 },
                { name: "push", type: "text", max: 2000 },
                { name: "bound", type: "bool" },
                { name: "last_seen", type: "text", max: 30 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: [
                "CREATE INDEX `idx_sessions_profile` ON `" + COL + "` (`profile`)",
                "CREATE INDEX `idx_sessions_device` ON `" + COL + "` (`device_id`)",
            ],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Devices] Collection \"" + COL + "\" created.");
        try { $app.store().set(SCHEMA_KEY, "1"); } catch (e) { /* ignore */ }
        try { $app.store().set(FIELDS_KEY, "1"); } catch (e) { /* ignore */ }
        return true;
    } catch (err) {
        console.log("[Devices] Collection \"" + COL + "\" could not be created: " + err.message);
        log().error("system", "Device management: the collection “sitzungen” could not be created.", { details: err.message });
        return false;
    }
}

function log() {
    try { return require(`${__hooks}/pinn-errorlog.js`); }
    catch (e) { return { error: function () {}, warning: function () {}, info: function () {} }; }
}

// ---------------------------------------------------------------------------------------------
// Request: token, session ID, device, address
// ---------------------------------------------------------------------------------------------
function header(e, name) {
    try { return String(e.request.header.get(name) || ""); } catch (err) { return ""; }
}
function tokenOf(e) {
    let t = header(e, "Authorization").trim();
    if (/^bearer\s+/i.test(t)) t = t.replace(/^bearer\s+/i, "");
    return t;
}
function claimsOf(token) {
    if (!token || token.split(".").length !== 3) return null;
    try { return $security.parseUnverifiedJWT(token) || null; } catch (err) { return null; }
}
function cleanSid(v) {
    const s = String(v || "");
    return /^[a-z0-9]{15}$/.test(s) ? s : "";
}
// Session ID from the request's token ("" = none)
function sidOf(e) {
    const c = claimsOf(tokenOf(e));
    return c ? cleanSid(c.sid) : "";
}
// Visitor address (since 1.152.0 in pinn-network.js: X-Forwarded-For only counts if it comes from a trusted proxy)
function clientIp(e) {
    try { return require(`${__hooks}/pinn-network.js`).clientIp(e); } catch (err) { return ""; }
}
// Key for the lock per network address (IPv6: the whole /64 network)
function ipKey(e) {
    try { return require(`${__hooks}/pinn-network.js`).lockKey(e); } catch (err) { return clientIp(e); }
}
function cleanDeviceId(v) {
    const s = String(v || "").trim();
    return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : "";
}
function cleanName(v) {
    let s = String(v || "");
    try { s = decodeURIComponent(s); } catch (err) { /* leave as is */ }
    return s.replace(/[\u0000-\u001F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 100);
}
// Readable name from the browser identifier (in case the app sends none, e.g. an older version)
function nameFromAgent(ua) {
    const s = String(ua || "");
    let dev = "Browser";
    if (/iPad/.test(s)) dev = "iPad";
    else if (/iPhone/.test(s)) dev = "iPhone";
    else if (/Android/.test(s)) dev = /Mobile/.test(s) ? "Android-Handy" : "Android-Tablet";
    else if (/Macintosh|Mac OS X/.test(s)) dev = "Mac";
    else if (/Windows/.test(s)) dev = "Windows-PC";
    else if (/CrOS/.test(s)) dev = "Chromebook";
    else if (/Linux/.test(s)) dev = "Linux-PC";
    let br = "";
    if (/EdgA?\/|EdgiOS/.test(s)) br = "Edge";
    else if (/SamsungBrowser/.test(s)) br = "Samsung Internet";
    else if (/Firefox|FxiOS/.test(s)) br = "Firefox";
    else if (/OPR\//.test(s)) br = "Opera";
    else if (/Chrome|CriOS/.test(s)) br = "Chrome";
    else if (/Safari/.test(s)) br = "Safari";
    return br ? dev + " · " + br : dev;
}

// Does a name say which device it is? ("Browser" alone does not – then the browser identifier is asked)
const DEVICE_WORDS = /iPhone|iPad|iPod|Android|Mac|Windows|Chromebook|Linux|PC|Pixel|Galaxy/i;
function betterName(name, agent) {
    const n = String(name || "");
    if (!n || DEVICE_WORDS.test(n)) return n;
    const fromAgent = nameFromAgent(agent);
    return DEVICE_WORDS.test(fromAgent) ? fromAgent : n;
}
function cleanType(v) { const s = String(v || ""); return TYPES.indexOf(s) >= 0 ? s : ""; }
// Short, readable ID of a device: first 4 characters of the device identifier (or of the cookie)
function shortId(v) { return String(v || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase(); }

// ---------------------------------------------------------------------------------------------
// Device cookie and device characteristics (recognition without a network address)
// ---------------------------------------------------------------------------------------------
function cookieValue(e, name) {
    const raw = header(e, "Cookie");
    if (!raw) return "";
    const parts = raw.split(";");
    for (let i = 0; i < parts.length; i++) {
        const p = parts[i].trim();
        const at = p.indexOf("=");
        if (at > 0 && p.slice(0, at) === name) return p.slice(at + 1).trim();
    }
    return "";
}
function isHttps(e) {
    if (/^https$/i.test(header(e, "X-Forwarded-Proto").split(",")[0].trim())) return true;
    try { return !!e.request.tls; } catch (err) { return false; }
}
function setCookie(e, id) {
    const parts = [COOKIE + "=" + id, "Path=/", "Max-Age=" + (COOKIE_DAYS * 86400), "HttpOnly", "SameSite=Lax"];
    if (isHttps(e)) parts.push("Secure");
    try { e.response.header().add("Set-Cookie", parts.join("; ")); } catch (err) { /* ignore */ }
}
// Removes the former device cookie from the browser
function dropFormerCookie(e) {
    const parts = [COOKIE_FORMER + "=", "Path=/", "Max-Age=0", "HttpOnly", "SameSite=Lax"];
    if (isHttps(e)) parts.push("Secure");
    try { e.response.header().add("Set-Cookie", parts.join("; ")); } catch (err) { /* ignore */ }
}
// Read the device cookie or assign a new one. Returns { id, isNew }.
// The cookie is renewed on every sign-in so that it does not expire.
function deviceKey(e) {
    let id = cleanDeviceId(cookieValue(e, COOKIE));
    let isNew = false;
    if (!id) {
        // the former cookie keeps the device - same identifier under the new name
        id = cleanDeviceId(cookieValue(e, COOKIE_FORMER));
        if (id) dropFormerCookie(e);
    }
    if (!id) {
        try { id = $security.randomString(32); } catch (err) { id = ""; }
        isNew = true;
    }
    if (id) setCookie(e, id);
    return { id: id, isNew: isNew };
}
// Browser identifier without version numbers (an iOS/browser update thus changes nothing)
function agentWithoutVersion(ua) {
    return String(ua || "").replace(/\d+(?:[._]\d+)*/g, "#").replace(/\s+/g, " ").trim().slice(0, 400);
}
// Checksum of the device characteristics: kind + device name + browser identifier (without versions)
function traitOf(kind, name, agent) {
    const key = String(kind || "app") + "|" + String(name || "").toLowerCase() + "|" + agentWithoutVersion(agent);
    // the prefix "pinn-geraet:" stays: it is part of the stored checksums (device_hash)
    try { return String($security.sha256("pinn-geraet:" + key)).slice(0, 48); } catch (err) { return ""; }
}
function traitFrom(rec) {
    return rec.getString("device_hash") || traitOf(rec.getString("kind") || "app", rec.getString("name") || nameFromAgent(rec.getString("agent")), rec.getString("agent"));
}
// PocketBase date ("2026-10-08 10:00:00.000Z") or ISO text -> milliseconds (0 = unknown)
function msOf(v) {
    const s = String(v || "").trim();
    if (!s) return 0;
    const t = Date.parse(s.replace(" ", "T"));
    return isFinite(t) ? t : 0;
}
function activeMs(rec) {
    return Math.max(msOf(rec.getString("last_seen")), msOf(rec.getString("created")));
}

// ---------------------------------------------------------------------------------------------
// Cache per session: "1|<checked ms>|<last saved ms>|<user>" or "0" (signed out)
// ---------------------------------------------------------------------------------------------
function readCache(sid) {
    try {
        const raw = String($app.store().get(CACHE_PREFIX + sid) || "");
        if (!raw) return null;
        if (raw === "0") return { ok: false };
        const p = raw.split("|");
        return { ok: true, checked: parseInt(p[1], 10) || 0, touched: parseInt(p[2], 10) || 0, user: p[3] || "" };
    } catch (e) { return null; }
}
function writeCache(sid, checked, touched, user) {
    try { $app.store().set(CACHE_PREFIX + sid, "1|" + checked + "|" + touched + "|" + user); } catch (e) { /* ignore */ }
}
function markRevoked(sid) {
    try { $app.store().set(CACHE_PREFIX + sid, "0"); } catch (e) { /* ignore */ }
}

function findSession(sid) {
    if (!sid || !schemaReady()) return null;
    try { return $app.findRecordById(COL, sid); } catch (e) { return null; }
}

// ---------------------------------------------------------------------------------------------
// Check per request (middleware in sessions.pb.js). false = session signed out -> 401
// ---------------------------------------------------------------------------------------------
function check(e) {
    const a = e.auth;
    if (!a) return true;
    try { if (a.collection().name !== USERS) return true; } catch (err) { return true; }
    const sid = sidOf(e);
    if (!sid) return true;                 // Sign-in from before the device management
    if (!schemaReady()) return true;
    const now = Date.now();
    const c = readCache(sid);
    if (c && !c.ok) return false;
    if (c && c.ok && c.user === a.id && now - c.checked < CHECK_MS) {
        if (now - c.touched >= TOUCH_MS) touch(sid, e, a.id, now);
        return true;
    }
    const rec = findSession(sid);
    if (!rec || rec.getString("profile") !== a.id) {
        markRevoked(sid);
        return false;
    }
    let touched = 0;
    const z = Date.parse(rec.getString("last_seen") || "");
    if (isFinite(z)) touched = z;
    if (now - touched >= TOUCH_MS) {
        saveTouch(rec, e, now);
        touched = now;
    }
    writeCache(sid, now, touched, a.id);
    return true;
}
function saveTouch(rec, e, now) {
    try {
        rec.set("last_seen", new Date(now).toISOString());
        if (rec.getString("ip")) rec.set("ip", "");
        $app.save(rec);
    } catch (err) { /* next time */ }
}
function touch(sid, e, userId, now) {
    const rec = findSession(sid);
    if (!rec) { markRevoked(sid); return; }
    saveTouch(rec, e, now);
    writeCache(sid, now, now, userId);
}

// ---------------------------------------------------------------------------------------------
// Sign-in (onRecordAuthRequest): create or reuse a session, issue a token with "sid"
// ---------------------------------------------------------------------------------------------
function signedToken(rec, baseToken, sid) {
    try {
        const claims = claimsOf(baseToken);
        if (!claims || !claims.exp) return "";
        const col = rec.collection();
        const secret = String(col.authToken.secret || "");
        if (!secret) return "";
        const rest = Math.floor(Number(claims.exp) - Date.now() / 1000);
        if (!(rest > 60)) return "";
        const payload = {};
        Object.keys(claims).forEach(k => { if (k !== "exp" && k !== "iat" && k !== "nbf") payload[k] = claims[k]; });
        payload.sid = sid;
        const tok = $security.createJWT(payload, rec.tokenKey() + secret, rest);
        // Cross-check: does PocketBase accept the token? Otherwise it stays with the normal token.
        const check = $app.findAuthRecordByToken(tok, "auth");
        return (check && check.id === rec.id) ? tok : "";
    } catch (err) {
        return "";
    }
}

function onLogin(e) {
    const rec = e.record;
    if (!rec) return;
    try { if (rec.collection().name !== USERS) return; } catch (err) { return; }
    if (!ensureSchema()) return;
    const userId = rec.id;
    let path = "";
    try { path = String(e.request.url.path || ""); } catch (err) { path = ""; }
    const isDashboard = path.indexOf("/api/pinn/dashboard/") === 0;

    // 1) Continue the same session (renewing, changing the password, "sign out others")
    let sess = null;
    const oldSid = sidOf(e);
    if (oldSid) {
        sess = findSession(oldSid);
        if (sess && sess.getString("profile") !== userId) sess = null;
    }
    const fields = ensureFields();
    const identifier = deviceKey(e);
    const agent = header(e, "User-Agent").slice(0, 400);
    const headerName = cleanName(require(`${__hooks}/pinn-params.js`).header(e, "X-Pinn-Device"));
    const kind = isDashboard ? "dashboard" : "app";
    // 2) Device cookie - survives app updates and clearing the app storage
    if (!sess && fields && identifier.id && !identifier.isNew) {
        try { sess = $app.findFirstRecordByFilter(COL, "profile = {:u} && device_cookie = {:k}", { u: userId, k: identifier.id }); } catch (err) { sess = null; }
    }
    // 3) Device identifier of the app (e.g. family dashboard, signing in again)
    const deviceId = cleanDeviceId(require(`${__hooks}/pinn-params.js`).header(e, "X-Pinn-Device-Id"));
    if (!sess && deviceId) {
        try { sess = $app.findFirstRecordByFilter(COL, "profile = {:u} && device_id = {:d}", { u: userId, d: deviceId }); } catch (err) { sess = null; }
    }
    // 4) Device characteristics: same profile, same kind, same device name and browser
    //    (without version numbers). If the device already has its own cookie, only entries
    //    without or with exactly this cookie count - a second, identical device thus stays separate.
    if (!sess && fields) {
        const m = traitOf(kind, headerName || nameFromAgent(agent), agent);
        let candidates = [];
        try { candidates = $app.findRecordsByFilter(COL, "profile = {:u}", "-last_seen", 200, 0, { u: userId }); } catch (err) { candidates = []; }
        for (let i = 0; i < candidates.length; i++) {
            const k = candidates[i];
            if ((k.getString("kind") || "app") !== kind) continue;
            if (traitFrom(k) !== m) continue;
            const kk = k.getString("device_cookie");
            if (!identifier.isNew && kk && kk !== identifier.id) continue;
            sess = k;
            break;
        }
    }
    if (!sess) {
        sess = new Record($app.findCollectionByNameOrId(COL));
        sess.set("profile", userId);
    }
    const name = betterName(headerName, agent) || sess.getString("name") || nameFromAgent(agent);
    sess.set("family", rec.getString("family"));
    sess.set("name", name);
    if (agent) sess.set("agent", agent);
    if (sess.getString("ip")) sess.set("ip", "");
    if (deviceId) sess.set("device_id", deviceId);
    if (isDashboard) sess.set("kind", "dashboard");
    else if (!sess.getString("kind")) sess.set("kind", "app");
    if (fields) {
        if (identifier.id) sess.set("device_cookie", identifier.id);
        sess.set("device_hash", traitOf(sess.getString("kind") || kind, name, agent));
    }
    sess.set("last_seen", nowIso());
    $app.save(sess);

    const tok = signedToken(rec, e.token, sess.id);
    let bound = false;
    if (tok) {
        try { e.token = tok; bound = e.token === tok; } catch (err) { bound = false; }
    }
    if (bound !== sess.getBool("bound")) {
        sess.set("bound", bound);
        try { $app.save(sess); } catch (err) { /* ignore */ }
    }
    if (!bound) {
        log().warning("system", "Device management: a sign-in could not be linked to its device – it can only be signed out with “Sign out everywhere”.", { user: userId });
    }
    writeCache(sess.id, Date.now(), Date.now(), userId);
}

// ---------------------------------------------------------------------------------------------
// Rights: own profile; family admins the profiles of their family; main admin all
// ---------------------------------------------------------------------------------------------
function targetUser(e, id) {
    const want = String(id || "").trim();
    if (!want || want === e.auth.id) return $app.findRecordById(USERS, e.auth.id);
    let rec = null;
    try { rec = $app.findRecordById(USERS, want); } catch (err) { rec = null; }
    if (!rec) throw new Error(srvMsg("srv.profileNotFound"));
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.canManage(e, rec)) throw new Error(srvMsg("srv.cantManageDevices"));
    return rec;
}

// ---------------------------------------------------------------------------------------------
// Locks (display and lifting)
// ---------------------------------------------------------------------------------------------
function lockIdsOf(userRec) {
    const ids = [];
    const role = userRec.getString("role");
    if (role === "main_admin") ids.push("login:main_admin");
    else if (userRec.getString("family")) ids.push("login:" + userRec.getString("family") + ":" + userRec.getString("username"));
    ids.push(userRec.id); // Dashboard-PIN
    return ids;
}
function readPinLock(id) {
    try {
        const p = String($app.store().get(PIN_LOCK_PREFIX + id) || "").split("|");
        return { n: parseInt(p[0], 10) || 0, until: parseInt(p[1], 10) || 0 };
    } catch (e) { return { n: 0, until: 0 }; }
}
function lockStatus(userRec) {
    let seconds = 0, failedAttempts = 0, pin = 0;
    const ids = lockIdsOf(userRec);
    ids.forEach((id, i) => {
        const l = readPinLock(id);
        const rest = l.until > Date.now() ? Math.ceil((l.until - Date.now()) / 1000) : 0;
        if (i === ids.length - 1) { pin = rest; }
        else { seconds = Math.max(seconds, rest); failedAttempts = Math.max(failedAttempts, l.n); }
    });
    return { seconds: seconds, failedAttempts: failedAttempts, pin: pin };
}
function unlock(e, userId) {
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) throw new Error(srvMsg("srv.unlockAdminsOnly"));
    const rec = targetUser(e, userId);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    lockIdsOf(rec).forEach(id => dash.clearFails(id));
    return true;
}

// ---------------------------------------------------------------------------------------------
// List and sign out
// ---------------------------------------------------------------------------------------------
function rowOf(r, currentSid) {
    const detected = r.getString("name") || nameFromAgent(r.getString("agent"));
    return {
        id: r.id,
        name: r.getString("custom_name") || detected,
        detected: detected,
        customName: r.getString("custom_name"),
        type: r.getString("type"),
        short: shortId(r.getString("device_id") || r.getString("device_cookie")),
        kind: r.getString("kind") || "app",
        ip: "",
        lastSeen: r.getString("last_seen"),
        since: r.getString("created"),
        push: !!r.getString("push"),
        bound: r.getBool("bound"),
        current: r.id === currentSid,
    };
}
// Device name without the kind suffix ("iPhone · App" -> "iphone"), to compare names of one device
function baseName(v) { return String(v || "").split("·")[0].trim().toLowerCase(); }

// Remove leftover push subscriptions of a profile: no session owns the address, but a session of the same
// device (same name) already has its own push address - the leftover would only send every message twice.
function removeOrphanPush(userId) {
    if (!schemaReady()) return 0;
    let recs = [];
    let subscriptions = [];
    try { recs = $app.findRecordsByFilter(COL, "profile = {:u}", "", 200, 0, { u: String(userId) }); } catch (err) { return 0; }
    try { subscriptions = $app.findRecordsByFilter("push_subscriptions", "profile = {:u}", "", 50, 0, { u: String(userId) }); } catch (err) { return 0; }
    const live = {};
    subscriptions.forEach(a => { live[a.getString("endpoint")] = true; });
    const owned = {};
    const withPush = {};
    recs.forEach(r => {
        const ep = r.getString("push");
        if (!ep) return;
        owned[ep] = true;
        // Only a session whose push address still exists counts (since 1.150.4): a session that still
        // remembers a dead address would otherwise make the device's current subscription look like a leftover.
        if (live[ep]) withPush[baseName(r.getString("name") || nameFromAgent(r.getString("agent")))] = true;
    });
    let n = 0;
    subscriptions.forEach(a => {
        if (owned[a.getString("endpoint")]) return;
        const nm = baseName(a.getString("device"));
        if (!nm || !withPush[nm]) return;
        try { $app.delete(a); n++; } catch (err) { /* already gone */ }
    });
    return n;
}

function list(e, userId) {
    const rec = targetUser(e, userId);
    const currentSid = sidOf(e);
    let recs = [];
    if (schemaReady()) {
        try { recs = $app.findRecordsByFilter(COL, "profile = {:u}", "-last_seen", 200, 0, { u: rec.id }); } catch (err) { recs = []; }
    }
    const lib = require(`${__hooks}/pinn-users.js`);
    try { removeOrphanPush(rec.id); } catch (err) { /* ignore */ }
    // Sorted by last use: the first entry of a device is the one shown; "this device" wins if it is among them
    const rows = [];
    const byGid = {};
    recs.forEach(r => {
        const gid = r.getString("device_id");
        const row = rowOf(r, currentSid);
        if (!gid) { rows.push(row); return; }
        const first = byGid[gid];
        if (!first) { byGid[gid] = row; rows.push(row); return; }
        if (row.current && !first.current) {
            // keep the position of the first entry but show the current session
            const at = rows.indexOf(first);
            row.lastSeen = first.lastSeen;
            if (first.push && !row.push) row.push = true;
            rows[at] = row;
            byGid[gid] = row;
        } else if (r.getString("push") && !first.push) {
            first.push = true;
        }
    });
    const out = {
        user: { id: rec.id, username: rec.getString("username"), role: require(`${__hooks}/pinn-routes.js`).value(e, "role", rec.getString("role")) },
        own: rec.id === e.auth.id,
        sessions: rows,
        currentWithoutSession: rec.id === e.auth.id && !currentSid,
    };
    if (lib.isAdmin(e)) out.lock = lockStatus(rec);
    return out;
}

// Overview for "Manage profiles": per profile of the family the number of devices + lock
function overview(e, familyId) {
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) throw new Error(srvMsg("srv.adminsOnly"));
    let fam = lib.familyOf(e);
    if (lib.isMainAdmin(e)) fam = String(familyId || "");
    if (!fam) return { profiles: {} };
    let users = [];
    try { users = $app.findRecordsByFilter(USERS, "family = {:f}", "", 0, 0, { f: fam }); } catch (err) { users = []; }
    const counts = {};
    if (schemaReady() && users.length) {
        try {
            const seenDev = {};
            $app.findRecordsByFilter(COL, "family = {:f}", "", 0, 0, { f: fam }).forEach(r => {
                const u = r.getString("profile");
                const gid = r.getString("device_id");
                if (gid) { if (seenDev[u + "|" + gid]) return; seenDev[u + "|" + gid] = true; }
                counts[u] = (counts[u] || 0) + 1;
            });
        } catch (err) { /* ignore */ }
    }
    const out = {};
    users.forEach(u => { out[u.id] = { devices: counts[u.id] || 0, lock: lockStatus(u) }; });
    return { profiles: out };
}

// Remove the push subscriptions of a session (the device then gets no notifications any more)
// Does a push subscription with this address exist?
function subscriptionAlive(endpoint) {
    if (!endpoint) return false;
    try { $app.findFirstRecordByFilter("push_subscriptions", "endpoint = {:e}", { e: String(endpoint) }); return true; } catch (err) { return false; }
}
// Did this device (session of the request) have notifications switched on? The app asks this when its own
// subscription is gone, e.g. because the device storage was cleared - so it can offer to switch them on again.
function hasPush(e) {
    const sid = sidOf(e);
    if (!sid || !schemaReady()) return false;
    const sess = findSession(sid);
    return !!(sess && e.auth && sess.getString("profile") === e.auth.id && sess.getString("push"));
}

function removePushOf(sess) {
    const endpoint = sess.getString("push");
    if (!endpoint) return;
    try {
        const subscription = $app.findFirstRecordByFilter("push_subscriptions", "endpoint = {:e}", { e: endpoint });
        if (subscription.getString("profile") === sess.getString("profile")) $app.delete(subscription);
    } catch (err) { /* already gone */ }
}

// Disconnect a profile's real-time connections - the other devices reconnect immediately,
// a signed-out device gets no access any more in the process.
function disconnectRealtime(userId) {
    try {
        const clients = $app.subscriptionsBroker().clients();
        Object.keys(clients).forEach(k => {
            try {
                const c = clients[k];
                const a = c.get("auth");
                if (a && a.id === userId) c.discard();
            } catch (err) { /* ignore */ }
        });
    } catch (err) { /* not available */ }
}

function deleteSession(sess) {
    removePushOf(sess);
    markRevoked(sess.id);
    try { $app.delete(sess); } catch (err) { /* already gone */ }
}

// Sign out one device. id = session ID or "current" (the requesting device; "dieses" before 2.0.0 is accepted too)
function logout(e, id) {
    const want = String(id || "") === "dieses" ? "current" : String(id || "");   // "current" since 2.0.0, "dieses" before
    // Push subscription without a session: remove it (the device gets no notifications any more)
    if (/^push:[a-z0-9]{15}$/.test(want)) {
        let subscription = null;
        try { subscription = $app.findRecordById("push_subscriptions", want.slice(5)); } catch (err) { subscription = null; }
        if (!subscription) return { success: true };
        targetUser(e, subscription.getString("profile")); // Check the rights (throws)
        try { $app.delete(subscription); } catch (err) { /* already gone */ }
        return { success: true, pushOnly: true };
    }
    const sid = want === "current" ? sidOf(e) : cleanSid(want);
    if (want === "current" || (sid && sid === sidOf(e))) require(`${__hooks}/pinn-twofactor.js`).forgetThisDevice(e);
    if (!sid) {
        if (want === "current") return { success: true };
        throw new Error(srvMsg("srv.deviceNotFound"));
    }
    const sess = findSession(sid);
    if (!sess) { markRevoked(sid); return { success: true }; }
    targetUser(e, sess.getString("profile")); // Check the rights (throws)
    const userId = sess.getString("profile");
    const bound = sess.getBool("bound");
    // Other entries of the same device (same device identifier) go with it
    const gid = sess.getString("device_id");
    if (gid) {
        try {
            $app.findRecordsByFilter(COL, "profile = {:u} && device_id = {:g} && id != {:i}", "", 20, 0, { u: userId, g: gid, i: sess.id }).forEach(o => {
                if (o.id === sidOf(e)) return; // never the entry of the requesting device
                deleteSession(o);
            });
        } catch (err) { /* ignore */ }
    }
    deleteSession(sess);
    disconnectRealtime(userId);
    // a device was signed out from elsewhere (e.g. a lost phone): two-factor sign-in asks every other device again (since 2.10.0)
    if (sid !== sidOf(e)) require(`${__hooks}/pinn-twofactor.js`).forgetDevices(userId, userId === e.auth.id ? e : null);
    return { success: true, current: sid === sidOf(e), bound: bound };
}

// Sign out all devices of a profile. Own profile: the requesting device stays signed in and
// gets a new sign-in (returns rec, the route sends it back via recordAuthResponse).
function logoutAll(e, userId) {
    const rec = targetUser(e, userId);
    const own = rec.id === e.auth.id;
    const keepSid = own ? sidOf(e) : "";
    let keepPush = "";
    let n = 0;
    if (schemaReady()) {
        let recs = [];
        try { recs = $app.findRecordsByFilter(COL, "profile = {:u}", "", 0, 0, { u: rec.id }); } catch (err) { recs = []; }
        recs.forEach(s => {
            if (s.id === keepSid) { keepPush = s.getString("push"); return; }
            deleteSession(s);
            n++;
        });
    }
    // Also remove the remaining push subscriptions of the profile (e.g. from devices without a session)
    try {
        $app.findRecordsByFilter("push_subscriptions", "profile = {:u}", "", 0, 0, { u: rec.id }).forEach(a => {
            if (keepPush && a.getString("endpoint") === keepPush) return;
            try { $app.delete(a); } catch (err) { /* ignore */ }
        });
    } catch (err) { /* no push collection */ }
    // Renew the token key: all previous sign-ins (also without a session ID) become invalid
    try {
        rec.refreshTokenKey();
        $app.save(rec);
    } catch (err) {
        console.log("[Devices] Token key not renewed: " + err.message);
    }
    disconnectRealtime(rec.id);
    require(`${__hooks}/pinn-twofactor.js`).forgetDevices(rec.id, own ? e : null);
    return { rec: own ? $app.findRecordById(USERS, rec.id) : null, count: n, own: own };
}

// After a password change or a reset: remove other sessions including push
function removeOthers(userId, keepSid) {
    if (!schemaReady()) return;
    try {
        $app.findRecordsByFilter(COL, "profile = {:u}", "", 0, 0, { u: String(userId) }).forEach(s => {
            if (keepSid && s.id === keepSid) return;
            deleteSession(s);
        });
    } catch (err) { /* ignore */ }
    disconnectRealtime(String(userId));
}

// ---------------------------------------------------------------------------------------------
// The app reports its device (on every start, since 1.147.0): name, kind and device identifier of the current session
// ---------------------------------------------------------------------------------------------
function reportDevice(e, body) {
    const b = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});   // former keys (typ …) as well
    const sid = sidOf(e);
    if (!sid || !schemaReady()) return { success: false, noSession: true };
    const sess = findSession(sid);
    if (!sess || sess.getString("profile") !== e.auth.id) return { success: false, noSession: true };
    const fields = ensureFields();
    const agent = header(e, "User-Agent").slice(0, 400);
    const name = betterName(cleanName(b.name), agent);
    const type = cleanType(b.type);
    const deviceId = cleanDeviceId(b.id);
    let changed = false;
    const put = (field, val) => { if (val && sess.getString(field) !== val) { sess.set(field, val); changed = true; } };
    put("name", name);
    if (agent && sess.getString("agent") !== agent) { sess.set("agent", agent); changed = true; }
    if (deviceId && !sess.getString("device_id")) put("device_id", deviceId);
    if (fields) {
        put("type", type);
        const m = traitOf(sess.getString("kind") || "app", sess.getString("name"), sess.getString("agent"));
        put("device_hash", m);
    }
    if (changed) { try { $app.save(sess); } catch (err) { return { success: false }; } }
    const endpoint = String(b.push || "");
    if (/^https:\/\//i.test(endpoint) && endpoint.length <= 2000 && sess.getString("push") !== endpoint) {
        // Only an address that really belongs to this profile is taken over
        try {
            const subscription = $app.findFirstRecordByFilter("push_subscriptions", "endpoint = {:p}", { p: endpoint });
            if (subscription.getString("profile") === e.auth.id) rememberPush(e, endpoint);
        } catch (err) { /* unknown address */ }
    }
    return { success: true, id: sess.id, short: shortId(sess.getString("device_id") || sess.getString("device_cookie")) };
}

// Own name of a device (empty = back to the detected name)
function rename(e, id, name) {
    const sid = cleanSid(id);
    const sess = sid ? findSession(sid) : null;
    if (!sess) throw new Error(srvMsg("srv.deviceNotFound"));
    targetUser(e, sess.getString("profile")); // Check the rights (throws)
    if (!ensureFields()) throw new Error(srvMsg("srv.deviceNotFound"));
    const n = cleanName(name).slice(0, 60);
    sess.set("custom_name", n);
    $app.save(sess);
    return { success: true, name: n || sess.getString("name") };
}

// ---------------------------------------------------------------------------------------------
// Assign the push address to the session (push.pb.js)
// ---------------------------------------------------------------------------------------------
function rememberPush(e, endpoint) {
    const sid = sidOf(e);
    if (!sid || !endpoint) return;
    const sess = findSession(sid);
    if (!sess || sess.getString("profile") !== e.auth.id) return;
    // The same push address on a different session:
    //  - same profile -> same device (e.g. an entry from before an app update): merge
    //  - different profile on the same device -> only remove the push address there
    let changed = false;
    try {
        $app.findRecordsByFilter(COL, "push = {:p} && id != {:id}", "", 20, 0, { p: endpoint, id: sid }).forEach(s => {
            if (s.getString("profile") === sess.getString("profile") && (s.getString("kind") || "app") === (sess.getString("kind") || "app")) {
                if (!sess.getString("device_cookie") && s.getString("device_cookie")) { sess.set("device_cookie", s.getString("device_cookie")); changed = true; }
                if (!sess.getString("device_id") && s.getString("device_id")) { sess.set("device_id", s.getString("device_id")); changed = true; }
                markRevoked(s.id);
                try { $app.delete(s); } catch (err) { /* already gone */ }
                return;
            }
            s.set("push", "");
            try { $app.save(s); } catch (err) { /* ignore */ }
        });
    } catch (err) { /* ignore */ }
    if (sess.getString("push") !== endpoint) { sess.set("push", endpoint); changed = true; }
    if (changed) { try { $app.save(sess); } catch (err) { /* ignore */ } }
}
function forgetPush(endpoint) {
    if (!endpoint || !schemaReady()) return;
    try {
        $app.findRecordsByFilter(COL, "push = {:p}", "", 20, 0, { p: String(endpoint) }).forEach(s => {
            s.set("push", "");
            try { $app.save(s); } catch (err) { /* ignore */ }
        });
    } catch (err) { /* ignore */ }
}
function renewPush(old, isNew) {
    if (!old || !isNew || !schemaReady()) return;
    try {
        $app.findRecordsByFilter(COL, "push = {:p}", "", 20, 0, { p: String(old) }).forEach(s => {
            s.set("push", String(isNew));
            try { $app.save(s); } catch (err) { /* ignore */ }
        });
    } catch (err) { /* ignore */ }
}

// ---------------------------------------------------------------------------------------------
// protection per network address
// ---------------------------------------------------------------------------------------------
function readIp(ip) {
    try {
        const p = String($app.store().get(IP_PREFIX + ip) || "").split("|");
        return { n: parseInt(p[0], 10) || 0, until: parseInt(p[1], 10) || 0, last: parseInt(p[2], 10) || 0, locks: parseInt(p[3], 10) || 0 };
    } catch (e) { return { n: 0, until: 0, last: 0, locks: 0 }; }
}
// Remaining lock of the address in seconds (0 = free)
function ipBlocked(e) {
    const ip = ipKey(e);
    if (!ip) return 0;
    const l = readIp(ip);
    const rest = l.until - Date.now();
    return rest > 0 ? Math.ceil(rest / 1000) : 0;
}
// Count a failed attempt of the address. Returns: new lock in seconds (0 = not locked yet)
function ipFailedAttempt(e) {
    const ip = ipKey(e);
    if (!ip) return 0;
    const now = Date.now();
    const l = readIp(ip);
    let n = (now - l.last > IP_WINDOW_MS) ? 1 : l.n + 1;
    let locks = (now - l.last > 2 * IP_WINDOW_MS) ? 0 : l.locks;
    let until = 0;
    if (n >= IP_MAX) {
        const seconds = Math.min(IP_MAX_LOCK_S, 60 * Math.pow(2, locks));
        until = now + seconds * 1000;
        locks++;
        n = 0; // after the lock expires it counts afresh - the next lock gets longer
        // Since 1.152.0: security warning to the admins (with the visitor details) instead of only a log entry
        try {
            require(`${__hooks}/pinn-alarm.js`).report(e, "ip_lock", { count: IP_MAX, extra: "Locked for: " + waitText(seconds) });
        } catch (err) {
            log().warning("sign_in", "Many failed sign-ins from the address " + ip + " – locked for " + waitText(seconds) + ".");
        }
    }
    try { $app.store().set(IP_PREFIX + ip, n + "|" + until + "|" + now + "|" + locks); } catch (err) { /* ignore */ }
    return until ? Math.ceil((until - now) / 1000) : 0;
}
function waitText(seconds) {
    try { return require(`${__hooks}/pinn-dashboard.js`).waitText(seconds); }
    catch (e) { const n = Math.max(1, Math.round(seconds)); return srvMsg("srv.waitSeconds", { n: n }); }
}

// A profile was locked because of wrong passwords: security warning to the admins of the family (main admin profile:
// to all admins) with the visitor details - since 1.152.0 through pinn-alarm.js (error log area "security" + push,
// at most once per hour per address). e = the request (optional, for the visitor details).
function reportLock(familyId, username, seconds, e) {
    const fam = String(familyId || "");
    const who = String(username || "");
    try {
        require(`${__hooks}/pinn-alarm.js`).report(e || null, "profile_lock", {
            family: fam, profile: who, url: "/?account=1", extra: "Locked for: " + waitText(seconds),
        });
    } catch (err) {
        log().warning("sign_in", "Too many wrong passwords for “" + who + "” – profile locked for " + waitText(seconds) + ".", { family: fam });
    }
}

// ---------------------------------------------------------------------------------------------
// Clean up (at night): sessions whose sign-in has surely expired
// ---------------------------------------------------------------------------------------------
// Merge duplicate entries: same profile + same device characteristics. The most recently used
// entry stays; older ones are only removed if they have not been used since the newer one was created
// (two really simultaneously used, identical devices thus stay separate).
// The push address moves to the remaining entry if it does not have one yet.
// Remove network addresses stored earlier (a single, fast database command)
function clearIps() {
    if (!schemaReady()) return;
    try { $app.db().newQuery("UPDATE `" + COL + "` SET ip = '' WHERE ip != ''").execute(); }
    catch (err) { /* field missing or similar - ignore */ }
}

function mergeDuplicates() {
    if (!schemaReady()) return 0;
    ensureFields();
    clearIps();
    let recs = [];
    try { recs = $app.findRecordsByFilter(COL, "id != ''", "", 0, 0); } catch (err) { recs = []; }
    const groups = {};
    recs.forEach(r => {
        const key = r.getString("profile") + "|" + (r.getString("kind") || "app") + "|" + traitFrom(r);
        (groups[key] = groups[key] || []).push(r);
    });
    let n = 0;
    Object.keys(groups).forEach(key => {
        const g = groups[key];
        if (g.length < 2) return;
        g.sort((a, b) => activeMs(b) - activeMs(a));
        const keep = g[0];
        const keepSince = msOf(keep.getString("created"));
        let keepChanged = false;
        for (let i = 1; i < g.length; i++) {
            const old = g[i];
            if (!keepSince || activeMs(old) >= keepSince) continue; // is still being used in parallel
            const oldPush = old.getString("push");
            let pushTaken = false;
            // The kept entry takes over the push address if it has none or only a dead one (since 1.150.4:
            // a working subscription is never removed in favour of an address that no longer exists)
            if (oldPush && (!keep.getString("push") || (!subscriptionAlive(keep.getString("push")) && subscriptionAlive(oldPush)))) {
                keep.set("push", oldPush);
                keepChanged = true;
                pushTaken = true;
            }
            if (!keep.getString("device_cookie") && old.getString("device_cookie")) { keep.set("device_cookie", old.getString("device_cookie")); keepChanged = true; }
            if (!keep.getString("device_id") && old.getString("device_id")) { keep.set("device_id", old.getString("device_id")); keepChanged = true; }
            if (!pushTaken && oldPush && oldPush !== keep.getString("push")) removePushOf(old);
            markRevoked(old.id);
            try { $app.delete(old); n++; } catch (err) { /* already gone */ }
        }
        if (!keep.getString("device_hash")) { keep.set("device_hash", traitFrom(keep)); keepChanged = true; }
        if (keepChanged) { try { $app.save(keep); } catch (err) { /* ignore */ } }
    });
    if (n) console.log("[Devices] " + n + " duplicate device entries merged.");
    // Leftover push subscriptions of devices that already have a session with push
    try {
        const users = {};
        recs.forEach(r => { users[r.getString("profile")] = true; });
        let m = 0;
        Object.keys(users).forEach(u => { m += removeOrphanPush(u); });
        if (m) console.log("[Devices] " + m + " leftover push registrations removed.");
    } catch (err) { /* ignore */ }
    return n;
}

function cleanup() {
    if (!schemaReady()) return;
    try { mergeDuplicates(); } catch (err) { console.log("[Devices] Merging failed: " + err.message); }
    let duration = 0;
    try { duration = Number(findCol(USERS).authToken.duration) || 0; } catch (e) { duration = 0; }
    if (!(duration > 0)) duration = 30 * 86400;
    const limit = new Date(Date.now() - (duration + 86400) * 1000).toISOString();
    try {
        $app.db().newQuery("DELETE FROM `" + COL + "` WHERE last_seen < {:g}").bind({ g: limit }).execute();
    } catch (err) {
        console.log("[Devices] Tidying up failed: " + err.message);
    }
}

module.exports = {
    COL,
    ensureSchema, check, onLogin, sidOf, clientIp,
    deviceKey, traitOf, agentWithoutVersion, msOf, mergeDuplicates, betterName, shortId,
    list, overview, removeOrphanPush, logout, logoutAll, removeOthers, unlock, lockStatus, reportDevice, rename,
    rememberPush, forgetPush, renewPush, hasPush, subscriptionAlive,
    ipBlocked, ipFailedAttempt, reportLock, waitText, nameFromAgent, cookieValue, isHttps,
    cleanup,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    pruefe: module.exports.check,
    beimAnmelden: module.exports.onLogin,
    geraetKennung: module.exports.deviceKey,
    merkmalOf: module.exports.traitOf,
    agentOhneVersion: module.exports.agentWithoutVersion,
    doppelteZusammenfuehren: module.exports.mergeDuplicates,
    kurzId: module.exports.shortId,
    liste: module.exports.list,
    uebersicht: module.exports.overview,
    waisenPushEntfernen: module.exports.removeOrphanPush,
    abmelden: module.exports.logout,
    alleAbmelden: module.exports.logoutAll,
    entferneAndere: module.exports.removeOthers,
    entsperren: module.exports.unlock,
    geraetMelden: module.exports.reportDevice,
    umbenennen: module.exports.rename,
    merkePush: module.exports.rememberPush,
    vergissPush: module.exports.forgetPush,
    erneuerePush: module.exports.renewPush,
    hatPush: module.exports.hasPush,
    aboLebt: module.exports.subscriptionAlive,
    ipGesperrt: module.exports.ipBlocked,
    ipFehlversuch: module.exports.ipFailedAttempt,
    meldeSperre: module.exports.reportLock,
    aufraeumen: module.exports.cleanup
});
