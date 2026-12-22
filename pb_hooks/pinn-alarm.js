// pb_hooks/pinn-alarm.js
// Security warnings to the admins (since 1.152.0).
//
// Whenever somebody tries to get around a protection or to guess something, pinn. blocks or ignores it as before - and
// in addition the admins get a push "🚨 Security warning" with what is known about the visitor, plus an entry in the
// error log (area "security") with all details.
//
// Kinds (English since 2.0.0, stage F2c; the former German kind in brackets is still accepted, e.g. from add-ons):
//   ip_lock         (ipsperre)       many wrong sign-ins from one address -> address locked                       (whole server)
//   profile_lock    (profilsperre)   too many wrong passwords for one profile -> profile locked                    (its family)
//   pin_lock        (pinsperre)      too many wrong PINs/passwords on a family dashboard -> profile locked          (its family)
//   start_password  (startpasswort)  sign-in with the start password "Admin" from the internet -> refused          (profile's family)
//   admin_access    (verwaltung)     PocketBase administration / admin interfaces from the internet -> refused      (whole server)
//   location        (ortung)         many location reports with unknown device IDs -> address ignored for an hour   (whole server)
//   key             (schluessel)     many invalid access keys (dashboard, widget, smart home) from the internet     (whole server)
//
// Who is warned: for a family's matter the admins of that family and the main admin; for the whole server the main
// admin and the admins of every family. Pushes of the whole server contain no family or profile names (several
// households may share one server) - those are only in the error log, which only the main admin sees for entries
// without a family.
//
// What is known about the visitor (nothing is looked up on other servers - no location by address, no name lookup):
//   address (IPv4 or IPv6, and the /64 network), home network or internet, the direct sender (e.g. the proxy) and
//   X-Forwarded-For, browser identifier (and a readable "iPhone · Safari"), device name sent by the pinn. app, browser
//   language, Origin/Referer, method and path, target (family/profile/dashboard device), number of attempts. For
//   internet addresses the log names a page where the admin can look the address up himself.
//
// Not too many pushes: per kind, address and family at most one push per hour (QUIET_MS), on the whole server at most
// MAX_PER_HOUR pushes per hour. The error log entry is always written (pinn-errorlog.js combines repeats).

const PREFIX = "pinnAlarm:";
const QUIET_MS = 60 * 60 * 1000;
const MAX_PER_HOUR = 20;
const COUNT_PREFIX = "pinnAlarmCount:";

// Message per kind: text key of the push (since 2.0.0 the push and the error log are English; pinn-pushtext.js writes the
// push in the recipient's language, pinn-errorlog.js shows the entry in German for German readers)
const SENTENCE = {
    ip_lock: () => pushText("push.security.ipLocked"),
    profile_lock: (o) => pushText("push.security.tooMany", { name: o.profile }),
    pin_lock: (o) => pushText("push.security.pinLocked", { name: o.profile }),
    start_password: () => pushText("push.security.startPassword"),
    admin_access: () => pushText("push.security.adminAccess"),
    location: () => pushText("push.security.locationGuess"),
    key: () => pushText("push.security.keyGuess"),
};
// Former (German) kinds and option keys – add-ons not adapted to 2.0 still send them
const FORMER_KINDS = { ipsperre: "ip_lock", profilsperre: "profile_lock", pinsperre: "pin_lock", startpasswort: "start_password",
    verwaltung: "admin_access", ortung: "location", schluessel: "key" };
const FORMER_OPTS = { familie: "family", profil: "profile", geraetName: "deviceName", anzahl: "count", auchInnen: "inside" };
function kindOf(kind) { return FORMER_KINDS[kind] || kind; }
function optsOf(opts) {
    const o = Object.assign({}, opts || {});
    Object.keys(FORMER_OPTS).forEach(f => {
        if (o[f] === undefined) return;
        if (o[FORMER_OPTS[f]] === undefined) o[FORMER_OPTS[f]] = o[f];
        delete o[f];
    });
    return o;
}
function pushText(key, vals) { return require(`${__hooks}/pinn-pushtext.js`).text(key, vals); }
function title(kind) { return kind === "profile_lock" ? pushText("push.security.locked") : pushText("push.security.alertTitle"); }

function header(e, name) {
    try { return String(e.request.header.get(name) || ""); } catch (err) { return ""; }
}
function clean(s, max) {
    return String(s || "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 300);
}
function store() { try { return $app.store(); } catch (e) { return null; } }
function sGet(k) { const s = store(); try { return s ? s.get(k) : null; } catch (e) { return null; } }
function sSet(k, v) { const s = store(); try { if (s) s.set(k, v); } catch (e) { /* ignore */ } }

// Everything that is known about the visitor of a request (English keys since 2.0.0, stage F2c)
function visitor(e) {
    const out = { ip: "", network: "", outside: true, peer: "", xff: "", agent: "", device: "", appDevice: "", language: "", origin: "", referer: "", method: "", path: "" };
    if (!e) return out;
    try {
        const n = require(`${__hooks}/pinn-network.js`);
        out.ip = n.clientIp(e);
        out.network = n.lockKey(e);
        out.outside = n.fromOutside(e);
    } catch (err) { /* keep defaults */ }
    try { out.peer = String(e.remoteIP() || ""); } catch (err) { out.peer = ""; }
    out.xff = clean(header(e, "X-Forwarded-For"), 300);
    out.agent = clean(header(e, "User-Agent"), 400);
    try { out.device = require(`${__hooks}/pinn-sessions.js`).nameFromAgent(out.agent); } catch (err) { out.device = ""; }
    let app = require(`${__hooks}/pinn-params.js`).header(e, "X-Pinn-Device");
    try { app = decodeURIComponent(app); } catch (err) { /* leave as is */ }
    out.appDevice = clean(app, 100);
    out.language = clean(header(e, "Accept-Language").split(",")[0], 40);
    out.origin = clean(header(e, "Origin"), 200);
    out.referer = clean(header(e, "Referer"), 200);
    try { out.method = String(e.request.method || ""); } catch (err) { out.method = ""; }
    try { out.path = clean(String(e.request.url.path || ""), 200); } catch (err) { out.path = ""; }
    return out;
}

function addressLine(b) {
    const ip = b.network && b.network !== b.ip ? b.ip + " – " + b.network : (b.ip || "?");
    return pushText(b.outside ? "push.security.addrOutside" : "push.security.addrInside", { ip: ip });
}
function details(b, o, kind) {
    const z = [];
    z.push("Kind: " + kind);
    z.push("Time: " + new Date().toISOString());
    z.push(addressLine(b));
    if (b.peer && b.peer !== b.ip) z.push("Direct sender (proxy): " + b.peer);
    if (b.xff) z.push("X-Forwarded-For: " + b.xff);
    if (b.device) z.push(pushText("push.security.device", { name: b.device }));
    if (b.appDevice) z.push("Device name from the app: " + b.appDevice);
    if (b.agent) z.push("Browser identifier: " + b.agent);
    if (b.language) z.push("Language: " + b.language);
    if (b.origin) z.push("Origin: " + b.origin);
    if (b.referer) z.push("Referer: " + b.referer);
    if (b.path) z.push("Request: " + (b.method ? b.method + " " : "") + b.path);
    if (o.familyName) z.push("Family: " + o.familyName);
    if (o.profile) z.push("Profile: " + o.profile);
    if (o.deviceName) z.push("Family dashboard: " + o.deviceName);
    if (o.count) z.push(pushText("push.security.attempts", { n: o.count }));
    if (o.extra) z.push(String(o.extra));
    if (b.outside && b.ip) z.push("Look it up yourself (opens an outside page): https://www.abuseipdb.com/check/" + encodeURIComponent(b.ip));
    return z.join("\n");
}

function familyName(id) {
    if (!id) return "";
    try { return $app.findRecordById("families", id).getString("name"); } catch (e) { return ""; }
}
// Admins to warn: family -> its admins + main admins; whole server -> main admins + every family admin
function recipients(family) {
    let recs = [];
    try {
        recs = family
            ? $app.findRecordsByFilter("profiles", "(family = {:f} && role = 'admin') || role = 'main_admin'", "", 0, 0, { f: family })
            : $app.findRecordsByFilter("profiles", "role = 'admin' || role = 'main_admin'", "", 0, 0);
    } catch (e) { recs = []; }
    return recs.map(r => r.id);
}

// Limits for pushes: true = this push may go out (and is counted)
function pushAllowed(kind, b, family) {
    const now = Date.now();
    const k = PREFIX + kind + ":" + (b.network || b.ip || "?") + ":" + (family || "");
    const last = parseInt(String(sGet(k) || "0"), 10) || 0;
    if (now - last < QUIET_MS) return false;
    const h = String(sGet(PREFIX + "hour") || "").split("|");
    let start = parseInt(h[0], 10) || 0;
    let n = parseInt(h[1], 10) || 0;
    if (now - start > QUIET_MS) { start = now; n = 0; }
    if (n >= MAX_PER_HOUR) return false;
    sSet(PREFIX + "hour", start + "|" + (n + 1));
    sSet(k, String(now));
    return true;
}

// Report a security event.
//   e     request (for the visitor details; may be null)
//   kind  see the head of this file
//   opts  { family, profile, deviceName, count, extra, url }
function report(e, kind, opts) {
    kind = kindOf(kind);
    const o = optsOf(opts);
    if (!SENTENCE[kind]) return;
    const b = visitor(e);
    const family = String(o.family || "");
    o.familyName = familyName(family);
    o.profile = clean(o.profile, 60);
    o.deviceName = clean(o.deviceName, 60);
    const sentence = SENTENCE[kind](o);

    // 1. Error log (always)
    try {
        require(`${__hooks}/pinn-errorlog.js`).warning("security", sentence + " " + addressLine(b), { family: family, details: details(b, o, kind) });
    } catch (err) {
        console.log("[Security] " + sentence + " " + addressLine(b));
    }

    // 2. Push to the admins (limited)
    if (!pushAllowed(kind, b, family)) return;
    const lines = [sentence, addressLine(b)];
    if (b.device) lines.push(pushText("push.security.device", { name: b.device }));
    if (o.count) lines.push(pushText("push.security.attempts", { n: o.count }));
    lines.push(pushText("push.security.seeLog"));
    let push = null;
    try { push = require(`${__hooks}/pinn-push.js`); } catch (err) { return; }
    recipients(family).forEach(id => {
        try {
            push.notifyUser(id, {
                title: title(kind),
                text: lines.join("\n"),
                url: o.url || "/?log=security",
                tag: "security-" + kind + "-" + (family || "server"),
                urgency: "high",
            });
        } catch (err) { /* ignore */ }
    });
}

// Count a suspicious attempt of the visitor; returns the count when it reaches "max" within "windowMs"
// (then the counting starts again), otherwise 0. Only counts requests from the internet unless opts.inside.
function count(e, kind, max, windowMs, opts) {
    kind = kindOf(kind);
    const o = optsOf(opts);
    let key = "";
    try {
        const n = require(`${__hooks}/pinn-network.js`);
        if (!o.inside && !n.fromOutside(e)) return 0;
        key = n.lockKey(e);
    } catch (err) { return 0; }
    if (!key) return 0;
    const now = Date.now();
    const k = COUNT_PREFIX + kind + ":" + key;
    const p = String(sGet(k) || "").split("|");
    let c = parseInt(p[0], 10) || 0;
    let since = parseInt(p[1], 10) || 0;
    if (now - since > windowMs) { c = 0; since = now; }
    c++;
    if (c >= max) { sSet(k, "0|" + now); return c; }
    sSet(k, c + "|" + since);
    return 0;
}
// Count and report when the limit is reached (helper for the places that only want a warning)
function countAndReport(e, kind, max, windowMs, opts) {
    const n = count(e, kind, max, windowMs, opts);
    if (n) report(e, kind, Object.assign({ count: n }, optsOf(opts)));
    return n;
}

module.exports = { report, count, countAndReport, visitor };

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    melde: module.exports.report,
    zaehle: module.exports.count,
    zaehleUndMelde: module.exports.countAndReport,
    besucher: module.exports.visitor
});
