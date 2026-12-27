// pb_hooks/pinn-calendar-accounts.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Personal calendar accounts PER PROFILE (iCloud, Google and - since 1.182.0 - an own CalDAV server).
//
// Every profile (except guests) connects their OWN iCloud and/or Google account and ticks the
// calendars from it (pinn-calendars.js): "For me" (only this profile sees them) or "Family"
// (all profiles of the family see and use them). The rest of the family only learns of the account
// a masked address (maskAccount, e.g. m**l@g***l.com) - never the password or token.
// The former family accounts (pinn-apple.js / pinn-google.js, "Edit") keep running unchanged.
//
//  - iCloud: Apple ID + app-specific password (checked at iCloud before saving)
//  - Google: sign-in via Google (OAuth, startPersonalAuth in pinn-google.js); only
//    the permanent access key (refresh token) is stored
//  - CalDAV (Baïkal, Radicale, Nextcloud …): server address (field "server"), user name ("konto") and password
//    (checked at the server before saving); only servers on the allow list PINN_CALDAV_HOSTS (pinn-caldav.js)
//
// Storage location: locked collection "kalender_konten" (creates itself, all API rules null, fields
// hidden). The password or token is stored encrypted in it - same key as with the
// family accounts (pinn-apple.js). If a profile is deleted, its accounts disappear with it
// (cascadeDelete); when disconnecting a Google account, the access is revoked at Google.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL = "calendar_accounts";
const KINDS = ["apple", "google", "caldav"];
// Service account for Google calendars (since 2.7.0, pinn-google-service.js). A record of its own next to "google": the sign-in
// there also carries the contacts, which a service account cannot read. For the calendars the service account goes first as
// soon as it is "active"; calendars linked before stay linked, because their address at Google is the same.
// Field "server": "active" or "waiting" (= calendars linked through the sign-in are not shared with it yet).
const SERVICE = "gservice";
const CLOSED_RULES = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule"];
const LIST_CACHE_MS = 10 * 60 * 1000;

// Keys of the messages (pinn-messages.js)
const MISSING_APPLE = "srv.appleNoAccount";
const MISSING_GOOGLE = "srv.googleNoAccount";
const MISSING_CALDAV = "srv.caldavNoAccount";
const BROKEN_SECRET = "srv.secretBroken";
const REVOKED_GOOGLE = "srv.googleRevokedOwn";

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function apple() { return require(`${__hooks}/pinn-apple.js`); }
function google() { return require(`${__hooks}/pinn-google.js`); }
function cs() { return require(`${__hooks}/calendar-sync.js`); }
function caldav() { return require(`${__hooks}/pinn-caldav.js`); }
function validId(id) { return /^[a-z0-9]{15}$/.test(String(id || "")); }
function validKind(kind) { return KINDS.indexOf(String(kind || "")) !== -1; }
function label(kind) { return kind === "google" ? "Google" : kind === "caldav" ? "CalDAV" : "iCloud"; }

function storeGet(key) { try { return $app.store().get(key); } catch (e) { return null; } }
function storeSet(key, value) { try { $app.store().set(key, value); } catch (e) { /* optional */ } }
function storeRemove(key) { try { $app.store().remove(key); } catch (e) { /* ignore */ } }

function errKey(userId, kind) { return "pinnCalAccountErr:" + userId + ":" + kind; }
function setError(userId, kind, msg) { storeSet(errKey(userId, kind), String(msg || "")); }
function clearError(userId, kind) { storeRemove(errKey(userId, kind)); }
function getError(userId, kind) { const v = storeGet(errKey(userId, kind)); return v ? String(v) : ""; }
function clearCaches(userId, kind) {
    if (kind === "google") {
        storeRemove("pinnGoogleUTok:" + userId);
        storeRemove("pinnGoogleUCals:" + userId);
    }
    if (kind === SERVICE) {
        storeRemove("pinnGoogleSTok:" + userId);
        storeRemove("pinnGoogleSCals:" + userId);
    }
    if (kind === "caldav") { try { caldav().forget(userId); } catch (e) { /* ignore */ } }
    clearError(userId, kind);
}

// ---------------------------------------------------------------------------------------------
// collection
// ---------------------------------------------------------------------------------------------
function ensureCollection() {
    let col = findCol(COL);
    if (col) {
        let changed = false;
        CLOSED_RULES.forEach(k => {
            if (col[k] !== null && col[k] !== undefined) { col[k] = null; changed = true; }
        });
        // Since 1.182.0: address of an own CalDAV server
        let hasServer = false;
        try { hasServer = !!col.fields.getByName("server"); } catch (e) { hasServer = false; }
        if (!hasServer) {
            try {
                col.fields.add(require(`${__hooks}/pinn-users.js`).makeField({ name: "server", type: "text", max: 500, hidden: true }));
                changed = true;
            } catch (e) { console.log("[Calendar accounts] Field \"server\" could not be created: " + e.message); }
        }
        if (changed) {
            $app.save(col);
            console.log("[Calendar accounts] Collection \"" + COL + "\" adjusted (rules locked / field \"server\").");
        }
        return col;
    }
    const users = findCol("profiles");
    if (!users) throw new Error("Collection \"benutzer\" is still missing.");
    $app.save(new Collection({
        type: "base",
        name: COL,
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        fields: [
            { name: "profile", type: "relation", collectionId: users.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: true },
            { name: "kind", type: "text", max: 10, required: true },
            { name: "account", type: "text", max: 200, hidden: true },
            { name: "secret", type: "text", max: 4000, hidden: true },
            { name: "server", type: "text", max: 500, hidden: true },
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
            { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
        indexes: ["CREATE UNIQUE INDEX `idx_calendar_accounts_profile_kind` ON `" + COL + "` (`profile`, `kind`)"],
    }));
    col = findCol(COL);
    if (!col) throw new Error("Collection \"" + COL + "\" was not saved.");
    console.log("[Calendar accounts] Locked collection \"" + COL + "\" created.");
    return col;
}

function findRec(userId, kind) {
    if (!validId(userId) || !(validKind(kind) || kind === SERVICE) || !findCol(COL)) return null;
    try { return $app.findFirstRecordByFilter(COL, "profile = {:u} && kind = {:a}", { u: String(userId), a: String(kind) }); } catch (e) { return null; }
}

// Decrypted password/token or "" (switches to the current key if needed)
function secretOf(rec) {
    if (!rec || !rec.getString("secret")) return "";
    let res = null;
    try { res = apple().decrypt(rec.getString("secret")); } catch (e) { res = null; }
    if (!res) return "";
    if (!res.current) {
        try { rec.set("secret", apple().encrypt(res.text)); $app.save(rec); } catch (e) { /* next time */ }
    }
    return res.text;
}

function upsert(userId, kind, account, secret, server) {
    const col = ensureCollection();
    let rec = findRec(userId, kind);
    if (!rec) {
        rec = new Record(col);
        rec.set("profile", userId);
        rec.set("kind", kind);
    }
    rec.set("account", String(account || "").slice(0, 200));
    if (server !== undefined) rec.set("server", String(server || "").slice(0, 500));
    rec.set("secret", apple().encrypt(secret));
    $app.save(rec);
    return rec;
}

// ---------------------------------------------------------------------------------------------
// iCloud
// ---------------------------------------------------------------------------------------------
// Save an Apple ID (checked at iCloud beforehand). Returns: calendar list of the account.
function saveApple(userId, appleIdRaw, pwRaw) {
    if (!validId(userId)) throw new Error(srvMsg("srv.invalidProfile"));
    const a = apple();
    const appleId = a.cleanAppleId(appleIdRaw);
    const pw = a.cleanAppPassword(pwRaw);
    const invalid = a.validateInput(appleId, pw);
    if (invalid) throw new Error(invalid);
    let acc;
    try {
        acc = cs().appleAccount(appleId, pw, true);
    } catch (e) {
        throw new Error(srvMsg("srv.icloudLoginFailed", { error: e.message }));
    }
    upsert(userId, "apple", appleId, pw);
    clearCaches(userId, "apple");
    console.log("[Calendar accounts] iCloud account saved for profile " + userId + ".");
    return calendarsOut(acc);
}

function appleAccount(userId, forceFresh) {
    const rec = findRec(userId, "apple");
    if (!rec || !rec.getString("secret")) throw new Error(srvMsg(MISSING_APPLE));
    const pw = secretOf(rec);
    if (!pw) { setError(userId, "apple", srvMsg(BROKEN_SECRET)); throw new Error(srvMsg(BROKEN_SECRET)); }
    try {
        const acc = cs().appleAccount(rec.getString("account"), pw, forceFresh);
        clearError(userId, "apple");
        return acc;
    } catch (e) {
        setError(userId, "apple", e.message);
        throw e;
    }
}

// ---------------------------------------------------------------------------------------------
// Google
// ---------------------------------------------------------------------------------------------
function googleToken(userId, forceNew) {
    const key = "pinnGoogleUTok:" + userId;
    if (!forceNew) {
        const cached = storeGet(key);
        if (cached && cached.token && cached.exp - 60000 > Date.now()) return String(cached.token);
    }
    const rec = findRec(userId, "google");
    if (!rec || !rec.getString("secret")) throw new Error(srvMsg(MISSING_GOOGLE));
    const refresh = secretOf(rec);
    if (!refresh) { setError(userId, "google", srvMsg(BROKEN_SECRET)); throw new Error(srvMsg(BROKEN_SECRET)); }
    try {
        const r = google().refreshAccessToken(refresh);
        storeSet(key, { token: r.token, exp: Date.now() + r.ttlMs });
        clearError(userId, "google");
        return r.token;
    } catch (e) {
        const msg = e.code === "invalid_grant" ? srvMsg(REVOKED_GOOGLE) : e.message;
        setError(userId, "google", msg);
        throw new Error(msg);
    }
}

function googleAccount(userId, forceFresh) {
    if (serviceActive(userId)) return serviceAccount(userId, forceFresh);
    const g = google();
    let token = googleToken(userId);
    const cacheKey = "pinnGoogleUCals:" + userId;
    let calendars = null;
    if (!forceFresh) {
        const cached = storeGet(cacheKey);
        if (cached && cached.calendars && (Date.now() - cached.ts) < LIST_CACHE_MS) calendars = cached.calendars;
    }
    if (!calendars) {
        let items;
        try {
            items = g.fetchCalendarItems(token);
        } catch (e) {
            if (e.status !== 401) { setError(userId, "google", e.message); throw e; }
            token = googleToken(userId, true); // Access key expired -> fetch once anew
            items = g.fetchCalendarItems(token);
        }
        calendars = g.calendarsFromItems(items);
        storeSet(cacheKey, { ts: Date.now(), calendars: calendars });
    }
    return {
        kind: "google",
        host: g.CALDAV_HOST,
        xmlHeaders: { "Content-Type": "text/xml; charset=utf-8", "Authorization": "Bearer " + token },
        calendars: calendars,
    };
}

// ----- Service account -----
function service() { return require(`${__hooks}/pinn-google-service.js`); }
function serviceRec(userId) {
    const rec = findRec(userId, SERVICE);
    return rec && rec.getString("secret") ? rec : null;
}
function serviceActive(userId) {
    const rec = serviceRec(userId);
    return !!rec && rec.getString("server") === "active";
}
function setServiceActive(userId, on) {
    const rec = serviceRec(userId);
    const want = on ? "active" : "waiting";
    if (!rec || rec.getString("server") === want) return;
    rec.set("server", want);
    $app.save(rec);
}
function serviceToken(userId, forceNew) {
    const key = "pinnGoogleSTok:" + userId;
    if (!forceNew) {
        const cached = storeGet(key);
        if (cached && cached.token && cached.exp - 60000 > Date.now()) return String(cached.token);
    }
    const rec = serviceRec(userId);
    if (!rec) throw new Error(srvMsg(MISSING_GOOGLE));
    const pem = secretOf(rec);
    if (!pem) { setError(userId, SERVICE, srvMsg("srv.gserviceBroken")); throw new Error(srvMsg("srv.gserviceBroken")); }
    try {
        const r = service().accessToken({ email: rec.getString("account"), key: pem });
        storeSet(key, { token: r.token, exp: Date.now() + r.ttlMs });
        clearError(userId, SERVICE);
        return r.token;
    } catch (e) {
        setError(userId, SERVICE, e.message);
        throw e;
    }
}
function serviceAccount(userId, forceFresh) {
    const g = google();
    const rec = serviceRec(userId);
    let token = serviceToken(userId);
    const cacheKey = "pinnGoogleSCals:" + userId;
    const cached = forceFresh ? null : storeGet(cacheKey);
    let calendars = cached && cached.calendars && (Date.now() - cached.ts) < LIST_CACHE_MS ? cached.calendars : null;
    if (!calendars) {
        let items;
        try {
            items = g.fetchCalendarItems(token);
        } catch (e) {
            if (e.status !== 401) { setError(userId, SERVICE, e.message); throw e; }
            token = serviceToken(userId, true); // Access key expired -> fetch once anew
            items = g.fetchCalendarItems(token);
        }
        calendars = service().calendarsOf(items, rec.getString("account"));
        storeSet(cacheKey, { ts: Date.now(), calendars: calendars });
        clearError(userId, SERVICE);
    }
    return {
        kind: "google",
        host: g.CALDAV_HOST,
        xmlHeaders: { "Content-Type": "text/xml; charset=utf-8", "Authorization": "Bearer " + token },
        calendars: calendars,
    };
}
// Store the key file (tried out at Google beforehand). Until pinn-calendars.js has checked the linked calendars, it waits.
function saveService(userId, fileText) {
    if (!validId(userId)) throw new Error(srvMsg("srv.invalidProfile"));
    const account = service().parseFile(fileText);
    const r = service().accessToken(account);
    google().fetchCalendarItems(r.token); // says at once if the Calendar API is not enabled
    upsert(userId, SERVICE, account.email, account.key, "waiting");
    clearCaches(userId, SERVICE);
    storeSet("pinnGoogleSTok:" + userId, { token: r.token, exp: Date.now() + r.ttlMs });
    console.log("[Calendar accounts] Google service account saved for profile " + userId + ".");
}
// Add a calendar shared with the service account by its address
function addServiceCalendar(userId, address) {
    const rec = serviceRec(userId);
    if (!rec) throw new Error(srvMsg(MISSING_GOOGLE));
    const entry = service().addCalendar(serviceToken(userId), rec.getString("account"), address);
    storeRemove("pinnGoogleSCals:" + userId);
    // Events come through CalDAV, an API of its own in the Google Cloud
    return google().caldavWarning(serviceToken(userId), { id: entry.id || service().cleanCalendarId(address) });
}

// Called by pinn-google.js after the Google sign-in
function saveGoogle(userId, accountName, refreshToken, accessToken, ttlMs, calendars) {
    if (!validId(userId)) throw new Error(srvMsg("srv.invalidProfile"));
    const old = findRec(userId, "google");
    const oldToken = old ? secretOf(old) : "";
    upsert(userId, "google", accountName, refreshToken);
    clearCaches(userId, "google");
    storeSet("pinnGoogleUTok:" + userId, { token: String(accessToken), exp: Date.now() + (ttlMs || 3600000) });
    storeSet("pinnGoogleUCals:" + userId, { ts: Date.now(), calendars: calendars || [] });
    // A different Google account than before? Revoke the old access at Google.
    if (oldToken && oldToken !== refreshToken && old.getString("account") !== String(accountName || "")) {
        try { google().revokeToken(oldToken); } catch (e) { /* optional */ }
    }
}

// ---------------------------------------------------------------------------------------------
// Own CalDAV server (pinn-caldav.js)
// ---------------------------------------------------------------------------------------------
function cleanUser(v) { return String(v || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 200); }
function cleanPassword(v) { return String(v || "").replace(/[\r\n]/g, "").slice(0, 500); }
function hostOf(url) {
    const u = caldav().parseUrl(url);
    return u ? u.host + (u.port ? ":" + u.port : "") : "";
}
// Name of the account for the app: "user@host" (masked for the rest of the family like an address)
function caldavName(rec) {
    if (!rec) return "";
    const user = rec.getString("account");
    const host = hostOf(rec.getString("server"));
    return user && host ? user + "@" + host : (user || host);
}

// Save a CalDAV account (checked at the server beforehand). Returns: calendar list of the account.
function saveCaldav(userId, serverRaw, userRaw, pwRaw) {
    if (!validId(userId)) throw new Error(srvMsg("srv.invalidProfile"));
    const dav = caldav();
    if (!dav.available()) throw new Error(dav.MSG.off);
    const user = cleanUser(userRaw);
    const pw = cleanPassword(pwRaw);
    if (!String(serverRaw || "").trim() || !user || !pw) throw new Error(dav.MSG.missing);
    const server = dav.normalizeServer(String(serverRaw).slice(0, 500));
    const ctx = { server: server, user: user, password: pw, key: userId };
    dav.forget(userId);
    const acc = dav.account(ctx, true);
    upsert(userId, "caldav", user, pw, server);
    clearError(userId, "caldav"); // sign-in way and calendar list just learned stay cached for the next requests
    console.log("[Calendar accounts] CalDAV account (" + hostOf(server) + ") saved for profile " + userId + ".");
    return calendarsOut(acc);
}

function caldavAccount(userId, forceFresh) {
    const rec = findRec(userId, "caldav");
    if (!rec || !rec.getString("secret")) throw new Error(srvMsg(MISSING_CALDAV));
    const pw = secretOf(rec);
    if (!pw) { setError(userId, "caldav", srvMsg(BROKEN_SECRET)); throw new Error(srvMsg(BROKEN_SECRET)); }
    const dav = caldav();
    const server = rec.getString("server");
    try {
        if (!dav.available()) throw new Error(dav.MSG.off);
        if (!dav.allowed(server)) throw new Error(dav.MSG.notAllowed);
        const acc = dav.account({ server: server, user: rec.getString("account"), password: pw, key: userId }, forceFresh);
        clearError(userId, "caldav");
        return acc;
    } catch (e) {
        setError(userId, "caldav", e.message);
        throw e;
    }
}

// ---------------------------------------------------------------------------------------------
// General
// ---------------------------------------------------------------------------------------------
function account(userId, kind, forceFresh) {
    if (kind === "google") return googleAccount(userId, forceFresh);
    if (kind === "apple") return appleAccount(userId, forceFresh);
    if (kind === "caldav") return caldavAccount(userId, forceFresh);
    throw new Error(srvMsg("srv.unknownAccountKind"));
}

function displayName(acc, name) {
    let n = String(name || "");
    if (acc && acc.kind === "google") {
        try { if (google().isGoogleName(n)) n = n.slice(0, n.length - google().NAME_SUFFIX.length); } catch (e) { /* leave as is */ }
    }
    return n;
}

// Calendars of an account for the app: [{ name, href, readOnly }]
function calendarsOut(acc) {
    return (acc.calendars || []).map(c => ({
        name: displayName(acc, c.name),
        href: String(c.href),
        readOnly: (acc.kind === "google" || acc.kind === "caldav") ? c.writable === false : false,
    }));
}

function listCalendars(userId, kind) {
    return calendarsOut(account(userId, kind, true));
}

// Signed in (google: with the own Google account, e.g. for the contacts)
function isConnected(userId, kind) {
    const rec = findRec(userId, kind);
    return !!(rec && rec.getString("secret"));
}
// Is there anything calendars can be fetched from? (google: sign-in or active service account)
function hasCalendars(userId, kind) {
    return isConnected(userId, kind) || (kind === "google" && serviceActive(userId));
}

// Status for the app (never the password or token). origin: address of the app (for the redirect URI
// that is shown if Google is not set up)
function status(userId, origin) {
    const a = findRec(userId, "apple");
    const g = findRec(userId, "google");
    const d = findRec(userId, "caldav");
    let davOn = false, davList = [];
    try { davOn = caldav().available(); davList = caldav().allowedForDisplay(); } catch (e) { davOn = false; }
    let available = false, source = "", redirectUri = "";
    try { available = google().isAvailable(); } catch (e) { available = false; }
    try { source = google().clientSource(); } catch (e) { source = ""; }
    try { redirectUri = google().redirectUriInfo(origin); } catch (e) { redirectUri = ""; }
    const s = serviceRec(userId), sOn = !!s && s.getString("server") === "active", signedIn = !!(g && g.getString("secret"));
    return {
        apple: { connected: !!(a && a.getString("secret")), account: a ? a.getString("account") : "", error: a ? getError(userId, "apple") : "" },
        google: {
            // connected / account / error: what the calendars come from; signIn: the own Google account (also for the contacts)
            available: available, connected: signedIn || sOn, account: sOn ? s.getString("account") : g ? g.getString("account") : "",
            error: sOn ? getError(userId, SERVICE) : g ? getError(userId, "google") : "",
            client: source, redirectUri: redirectUri,
            signIn: { connected: signedIn, account: g ? g.getString("account") : "", error: g ? getError(userId, "google") : "" },
            service: { connected: !!s, active: sOn, email: s ? s.getString("account") : "", error: s ? getError(userId, SERVICE) : "" },
        },
        caldav: {
            available: davOn, allowedHosts: davList, connected: !!(d && d.getString("secret")), account: caldavName(d),
            server: d ? d.getString("server") : "", user: d ? d.getString("account") : "", error: d ? getError(userId, "caldav") : "",
        },
    };
}

// Sign-in data of an iCloud or CalDAV account for server modules that speak CardDAV with it (since 2.4.0, add-on "contacts"):
// { kind, server, user, password, key }. Stays on the server. Google: googleToken(userId, forceNew).
function credentials(userId, kind) {
    const rec = kind === "google" ? null : findRec(userId, kind);
    if (!rec || !rec.getString("secret")) throw new Error(srvMsg(kind === "caldav" ? MISSING_CALDAV : MISSING_APPLE));
    const pw = secretOf(rec);
    if (!pw) throw new Error(srvMsg(BROKEN_SECRET));
    return { kind: kind, server: rec.getString("server"), user: rec.getString("account"), password: pw, key: userId };
}

// Account name (Apple ID or Google address) of a profile - for the calendar list
function accountName(userId, kind) {
    const rec = findRec(userId, kind);
    if (kind === "caldav") return caldavName(rec);
    if (kind === "google" && !rec) { const s = serviceRec(userId); return s ? s.getString("account") : ""; }
    return rec ? rec.getString("account") : "";
}

// Mask the account for other family members: name@gmail.com -> n**e@g***l.com
function maskAccount(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const star = (part, n) => {
        if (!part) return "";
        if (part.length <= 2) return part.charAt(0) + "*".repeat(n);
        return part.charAt(0) + "*".repeat(n) + part.charAt(part.length - 1);
    };
    const at = s.lastIndexOf("@");
    if (at < 1) return star(s, 3);
    const local = s.slice(0, at), domain = s.slice(at + 1);
    const dot = domain.lastIndexOf(".");
    const host = dot > 0 ? domain.slice(0, dot) : domain;
    const tld = dot > 0 ? domain.slice(dot) : "";
    return star(local, 2) + "@" + star(host, 3) + tld;
}

// Disconnect an account (Google: revoke the access at Google)
function remove(userId, kind) {
    const rec = findRec(userId, kind);
    if (rec) {
        if (kind === "google") {
            const token = secretOf(rec);
            if (token) { try { google().revokeToken(token); } catch (e) { /* optional */ } }
        }
        $app.delete(rec);
    }
    clearCaches(userId, kind);
}

function removeAll(userId) {
    KINDS.concat(SERVICE).forEach(kind => { try { remove(userId, kind); } catch (e) { /* ignore */ } });
}

function setup() {
    ensureCollection();
}

module.exports = {
    COL, KINDS, SERVICE, hasCalendars, saveService, addServiceCalendar, serviceActive, setServiceActive, serviceAccount, label, validKind, setup, ensureCollection,
    saveApple, saveGoogle, saveCaldav, account, listCalendars, displayName, isConnected, status, remove, removeAll, accountName, maskAccount, credentials, googleToken,
    setError, clearError, getError,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    ARTEN: module.exports.KINDS,
    validArt: module.exports.validKind,
    kontoName: module.exports.accountName
});
