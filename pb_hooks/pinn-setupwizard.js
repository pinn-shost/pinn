// pb_hooks/pinn-setupwizard.js
// Initial set-up of pinn. (wizard for the main admin) - shared functions for setupwizard.pb.js.
// In PocketBase every handler runs in its own environment, which is why everything lives here and is loaded via
// require().
//
// Flow:
//  - The wizard (pb_public/setupwizard.js) sends the values (DuckDNS, Google, AI, Home Assistant ...).
//  - They are stored in the folder /pinn_konfig (on the NAS: <project>/konfig):
//      setup.json        = source of all values (readable by root only):
//                          { values: { NAS_IP … }, meta: { address, remoteAccess, homeAssistant, language, rebind }, finished,
//                            saved, finishedAt }
//      pinn.env          = the same values as a shell file - read by the containers pocketbase, caddy,
//                          duckdns, ha-netz and tailscale on start (see docker-compose.yaml)
//    Until 2.0.0 (stage F2c) the file was einrichtung.json with German keys and choices ({ werte, meta: { fernzugriff,
//    homeassistant: "keiner" | "geraet" | "vm", sprache, rebind: "ja" }, fertig, gespeichert, abgeschlossen }). It is read
//    when setup.json does not exist yet and replaced by setup.json on the next save. The names of the environment variables
//    (PINN_ADRESSE …) stay – they are set in .env and docker-compose.yaml of existing installations.
//  - caddy, duckdns, ha-netz and tailscale notice changes themselves and restart.
//  - pocketbase reads the values only on start: after finishing, pinn. restarts itself
//    (Docker brings the container back immediately thanks to "restart: unless-stopped").
//  - Values from the .env or docker-compose.yaml keep applying as long as they have not been
//    changed in the wizard. A field emptied in the wizard overrides the .env with "empty".

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const DIR = "/pinn_konfig";
const JSON_FILE = DIR + "/setup.json";
const JSON_FILE_FORMER = DIR + "/einrichtung.json";
const ENV_FILE = DIR + "/pinn.env";
const RESTART_FILE = DIR + "/.restart";
const RESTART_FILE_FORMER = DIR + "/.neustart";
const HA_STATUS_FILE = DIR + "/ha-netz.status";
const PORT_STANDARD = "8443";
const BOOT_KEY = "pinnSetupBoot";

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

// All values the wizard manages. secret = is never returned to the app in plain text; clean = tidies a typed value;
// check = is the value valid?
const FIELDS = {
    NAS_IP: { secret: false, check: (v) => IPV4.test(v) },
    DUCKDNS_SUBDOMAIN: {
        secret: false,
        clean: (v) => v.toLowerCase().replace(/^https?:\/\//, "").replace(/\.duckdns\.org.*$/, "").replace(/[\/:].*$/, ""),
        check: (v) => /^[a-z0-9][a-z0-9-]{0,62}$/.test(v),
    },
    DUCKDNS_TOKEN: { secret: true, clean: (v) => v.replace(/\s+/g, "").toLowerCase(), check: (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) },
    PINN_ADRESSE: { secret: false, clean: (v) => v.replace(/\s+/g, "").replace(/\/+$/, ""), check: (v) => /^https:\/\/[a-z0-9.-]+(:\d{2,5})?$/i.test(v) },
    PINN_GOOGLE_CLIENT_ID: { secret: false, clean: (v) => v.replace(/\s+/g, ""), check: (v) => /^[0-9a-z-]+\.apps\.googleusercontent\.com$/i.test(v) },
    PINN_GOOGLE_CLIENT_SECRET: { secret: true, clean: (v) => v.replace(/\s+/g, ""), check: (v) => /^[A-Za-z0-9_\-]{10,200}$/.test(v) },
    // Google keys are "AIza…" (letters, digits, - and _) or, since 2026, "AQ.…" with a dot - so the dot (and ~) must be allowed
    PINN_GEMINI_KEY: { secret: true, clean: (v) => v.replace(/\s+/g, ""), check: (v) => /^[A-Za-z0-9_.~\-]{20,300}$/.test(v) },
    PINN_GEMINI_MODELL: { secret: false, clean: (v) => v.replace(/\s+/g, "").toLowerCase(), check: (v) => /^[a-z0-9.\-]{3,80}$/.test(v) },
    PINN_TRACCAR_EMAIL: { secret: false, check: (v) => v.length <= 200 && v.indexOf("@") > 0 },
    PINN_TRACCAR_PASSWORT: { secret: true, check: (v) => v.length <= 200 },
    PINN_PUSH_KONTAKT: { secret: false, clean: (v) => v.replace(/\s+/g, ""), check: (v) => /^(mailto:)?[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v) || /^https:\/\/\S+$/i.test(v) },
    // Since 1.182.0: allowed CalDAV servers (pinn-caldav.js), e.g. "dav.example.org http://192.168.1.20:5232"
    PINN_CALDAV_HOSTS: {
        secret: false,
        clean: (v) => v.toLowerCase().split(/[\s,;]+/).filter(Boolean).join(" ").slice(0, 1000),
        check: (v) => { try { const r = require(`${__hooks}/pinn-caldav.js`).parseList(v); return r.entries.length > 0 && r.invalid.length === 0; } catch (e) { return false; } },
    },
    HA_IP: { secret: false, check: (v) => IPV4.test(v) },
    HILFS_IP: { secret: false, check: (v) => IPV4.test(v) },
    NAS_NETZWERKKARTE: { secret: false, clean: (v) => v.replace(/\s+/g, ""), check: (v) => v === "auto" || /^[A-Za-z0-9._-]{1,15}$/.test(v) },
    TS_AUTHKEY: { secret: true, clean: (v) => v.replace(/\s+/g, ""), check: (v) => /^tskey-[A-Za-z0-9_-]{10,200}$/.test(v) },
};
// Additional details without an environment variable (selection in the wizard)
const META = {
    address: ["duckdns", "own", ""],   // since 2.1.0: address from DuckDNS or one's own (existing reverse proxy, stored in PINN_ADRESSE)
    remoteAccess: ["wireguard", "tailscale", "none", ""],
    homeAssistant: ["none", "device", "vm", ""],
    language: ["de", "en", "fr", "es", "it", "pt", "zh", "ja", "ko", "ru", "nl", "tr", "pl", "uk", "cs", "sv", "da", "nb", "fi", "hu", ""],
    rebind: ["yes", ""],
};
// Former keys of the details (until 2.0.0); the former choices ("keiner", "geraet", "ja") are in pinn-vocab.js (kind "setup")
const META_FORMER = { fernzugriff: "remoteAccess", homeassistant: "homeAssistant", sprache: "language" };
function V() { return require(`${__hooks}/pinn-vocab.js`); }
// Details with English keys and choices (a former key or choice is understood)
function metaNew(m) {
    const out = {};
    if (!m || typeof m !== "object") return out;
    Object.keys(m).forEach(k => {
        const key = META_FORMER[k] || k;
        if (Object.prototype.hasOwnProperty.call(out, key) && key !== k) return;   // the English key wins
        out[key] = V().value("setup", String(m[k] === null || m[k] === undefined ? "" : m[k]));
    });
    return out;
}
// The same with the former keys and choices – for a former route address (an app window of a version before 2.0.0)
function metaFormer(m) {
    const back = {};
    Object.keys(META_FORMER).forEach(k => { back[META_FORMER[k]] = k; });
    const out = {};
    Object.keys(m || {}).forEach(k => { out[back[k] || k] = V().former("setup", String(m[k])); });
    return out;
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function textOf(raw) {
    try { return require(`${__hooks}/calendar-sync.js`).bytesToText(raw); } catch (e) { return String(raw || ""); }
}
function readText(path) {
    try { return textOf($os.readFile(path)); } catch (e) { return ""; }
}
function env(name) {
    try { return String($os.getenv(name) || "").trim(); } catch (e) { return ""; }
}
function exists(path) {
    try { $os.stat(path); return true; } catch (e) { return false; }
}
function store() {
    try { return $app.store(); } catch (e) { return null; }
}
function bootTime() {
    const s = store();
    try { const v = s && s.get(BOOT_KEY); if (v) return Number(v); } catch (e) { /* continue */ }
    return 0;
}
function markBoot() {
    const s = store();
    try { if (s) s.set(BOOT_KEY, Date.now()); } catch (e) { /* ignore */ }
}

// Is the folder /pinn_konfig mounted from the NAS and writable?
// It is NOT created itself: without being mounted in docker-compose.yaml everything would be lost
// on the next restart.
// -> "ok" | "missing" | "read_only" (until 2.0.0 "fehlt" | "schreibgeschuetzt")
function folderStatus() {
    if (!exists(DIR)) return "missing";
    try {
        $os.writeFile(DIR + "/.writetest", "ok", 384);
        $os.remove(DIR + "/.writetest");
        return "ok";
    } catch (e) { return "read_only"; }
}

// ---------------------------------------------------------------------------------------------
// Loading and saving
// ---------------------------------------------------------------------------------------------
// -> { values, meta, finished, saved, finishedAt } (setup.json; einrichtung.json of a version before 2.0.0 is understood)
function load() {
    let raw = null, former = false;
    try { raw = JSON.parse(readText(JSON_FILE) || "null"); } catch (e) { raw = null; }
    if (!raw || typeof raw !== "object") {
        try { raw = JSON.parse(readText(JSON_FILE_FORMER) || "null"); former = !!raw; } catch (e) { raw = null; }
    }
    const r = (raw && typeof raw === "object") ? raw : {};
    const pick = (a, b) => (r[a] !== undefined ? r[a] : r[b]);
    const st = {
        values: pick("values", "werte"),
        meta: metaNew(r.meta),
        finished: !!pick("finished", "fertig"),
        saved: Number(pick("saved", "gespeichert")) || 0,
        finishedAt: Number(pick("finishedAt", "abgeschlossen")) || 0,
    };
    if (!st.values || typeof st.values !== "object") st.values = {};
    if (former) st.former = true;
    return st;
}
function shellQuote(v) {
    return "'" + String(v).replace(/'/g, "'\\''") + "'";
}
function envText(st) {
    const lines = [
        "# pinn. – values from the set-up in the app (main admin → set-up).",
        "# Please do not change by hand – the app writes this file anew every time it saves.",
        "# Read by: pocketbase, caddy, duckdns, ha-netz, tailscale (see docker-compose.yaml).",
    ];
    Object.keys(FIELDS).forEach(k => {
        if (Object.prototype.hasOwnProperty.call(st.values, k)) lines.push("export " + k + "=" + shellQuote(st.values[k]));
    });
    return lines.join("\n") + "\n";
}
function writeAtomic(path, text) {
    const tmp = path + ".new";
    $os.writeFile(tmp, text, 384); // 0600 - contains keys
    $os.rename(tmp, path);
}
function save(st) {
    const o = folderStatus();
    if (o === "missing") throw error("folder_missing", srvMsg("srv.konfigMissing"));
    if (o !== "ok") throw error("folder_read_only", srvMsg("srv.konfigReadOnly"));
    st.saved = Date.now();
    const out = { values: st.values, meta: st.meta, finished: !!st.finished, saved: st.saved };
    if (st.finishedAt) out.finishedAt = st.finishedAt;
    writeAtomic(JSON_FILE, JSON.stringify(out, null, 1));
    writeAtomic(ENV_FILE, envText(st));
    // The file of a version before 2.0.0 is replaced by setup.json (it holds the same keys)
    try { if (exists(JSON_FILE_FORMER)) $os.remove(JSON_FILE_FORMER); } catch (e) { /* stays, setup.json wins */ }
    delete st.former;
}
function error(code, text, field) {
    const e = new Error(text);
    e.pinnCode = code;
    if (field) e.pinnField = field;
    return e;
}

// Effective value: from the set-up, otherwise from .env or docker-compose.yaml
function value(st, key) {
    if (Object.prototype.hasOwnProperty.call(st.values, key)) return String(st.values[key] || "");
    return env(key);
}
function source(st, key) {
    if (Object.prototype.hasOwnProperty.call(st.values, key)) return "setup";
    return env(key) ? "env" : "";
}

// Take over values from the wizard. null/undefined = leave unchanged (e.g. keys that
// were not typed in again), "" = deliberately empty.
function merge(st, values, meta) {
    const w = values && typeof values === "object" ? values : {};
    Object.keys(w).forEach(k => {
        const def = FIELDS[k];
        if (!def) return;
        const raw = w[k];
        if (raw === null || raw === undefined) return;
        let v = String(raw).replace(/[\r\n\t]+/g, " ").trim();
        if (def.clean) v = def.clean(v);
        if (v && !def.check(v)) throw error("invalid", srvMsg("srv.invalidValue", { name: k }), k);
        st.values[k] = v;
    });
    // details with English keys and choices; the former ones of an app before 2.0.0 are understood
    const m = metaNew(meta);
    Object.keys(m).forEach(k => {
        if (!META[k]) return;
        const v = String(m[k] || "");
        if (META[k].indexOf(v) === -1) throw error("invalid", srvMsg("srv.invalidChoice", { name: k }), k);
        st.meta[k] = v;
    });
    return st;
}

// ---------------------------------------------------------------------------------------------
// Status for the app
// ---------------------------------------------------------------------------------------------
function haStatus() {
    const t = readText(HA_STATUS_FILE).trim();
    if (!t) return null;
    // Format: state|network card|ha_ip|helper_ip|time
    const p = t.split("|");
    return { state: p[0] || "", interface: p[1] || "", haIp: p[2] || "", helperIp: p[3] || "", time: p[4] || "" };
}
function status() {
    const st = load();
    const fields = {};
    Object.keys(FIELDS).forEach(k => {
        const v = value(st, k);
        const q = source(st, k);
        if (FIELDS[k].secret) fields[k] = { isSet: !!v, end: v ? v.slice(-4) : "", source: q };
        else fields[k] = { value: v, source: q };
    });
    let families = 0;
    try { families = $app.countRecords("families"); } catch (e) { families = 0; }
    const boot = bootTime();
    return {
        finished: st.finished,
        meta: st.meta,
        fields: fields,
        folders: folderStatus(),
        restartNeeded: !!(st.saved && boot && st.saved > boot && restartRelevantChanged(st)),
        saved: st.saved,
        boot: boot,
        families: families,
        haNetwork: haStatus(),
        portDefault: PORT_STANDARD,
    };
}
// Does pocketbase have to restart for the saved values? (only if a value differs from the running one)
function restartRelevantChanged(st) {
    return Object.keys(st.values).some(k => String(st.values[k] || "") !== env(k));
}
function open() {
    const st = load();
    let families = 0;
    try { families = $app.countRecords("families"); } catch (e) { families = 0; }
    return { open: !st.finished && families === 0, finished: st.finished };
}
// Status for a former route address (an app window of a version before 2.0.0): details, folder and source as before
function statusToFormer(out) {
    const o = Object.assign({}, out);
    o.meta = metaFormer(out.meta);
    o.folders = V().former("setup", String(out.folders || ""));
    const f = {};
    Object.keys(out.fields || {}).forEach(k => { f[k] = Object.assign({}, out.fields[k], { source: V().former("setup", String(out.fields[k].source || "")) }); });
    o.fields = f;
    return o;
}

// ---------------------------------------------------------------------------------------------
// Restart of pocketbase
// ---------------------------------------------------------------------------------------------
// pocketbase runs as process 1 in the container. A small background command ends it cleanly after
// 2 seconds (SIGTERM) - the response to the app has already gone out by then. Docker restarts the
// container immediately because of "restart: unless-stopped", reading the new values in the process.
// If that does not work, the cron job in setupwizard.pb.js takes over (one minute later at most).
function restart() {
    try { $os.writeFile(RESTART_FILE, String(Date.now()), 384); } catch (e) { /* the cron job then drops out */ }
    try {
        const cmd = $os.cmd("sh", "-c", "sleep 2; kill -TERM 1");
        cmd.start();
        return true;
    } catch (e) {
        console.log("[Set-up] Immediate restart not possible (" + e.message + ") – done by the cron job.");
        return false;
    }
}
function restartDue() {
    const t = Number(readText(RESTART_FILE).trim()) || 0;
    return t > 0 && Date.now() - t > 20000 && t > bootTime();
}
function restartDone() {
    try { if (exists(RESTART_FILE)) $os.remove(RESTART_FILE); } catch (e) { /* ignore */ }
    try { if (exists(RESTART_FILE_FORMER)) $os.remove(RESTART_FILE_FORMER); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------------------------
// Checks ("Check" button in the wizard)
// ---------------------------------------------------------------------------------------------
function http(opts) {
    return $http.send(Object.assign({ method: "GET", timeout: 15 }, opts));
}
function bodyText(res) {
    try { return textOf(res.body); } catch (e) { return ""; }
}
// Value for a check: newly typed in (values) or stored/effective
function probe(st, values, key) {
    const w = values && typeof values === "object" ? values : {};
    if (w[key] !== null && w[key] !== undefined && String(w[key]).trim() !== "") {
        let v = String(w[key]).trim();
        if (FIELDS[key] && FIELDS[key].clean) v = FIELDS[key].clean(v);
        return v;
    }
    return value(st, key);
}

function testDuckdns(st, values) {
    const sub = probe(st, values, "DUCKDNS_SUBDOMAIN");
    const tok = probe(st, values, "DUCKDNS_TOKEN");
    const ip = probe(st, values, "NAS_IP");
    if (!sub || !tok) return { ok: false, code: "missing" };
    if (!FIELDS.DUCKDNS_SUBDOMAIN.check(sub)) return { ok: false, code: "invalid", field: "DUCKDNS_SUBDOMAIN" };
    if (!FIELDS.DUCKDNS_TOKEN.check(tok)) return { ok: false, code: "invalid", field: "DUCKDNS_TOKEN" };
    if (!ip || !IPV4.test(ip)) return { ok: false, code: "ip_missing" };
    let res;
    try {
        res = http({ url: "https://www.duckdns.org/update?domains=" + encodeURIComponent(sub) + "&token=" + encodeURIComponent(tok) + "&ip=" + encodeURIComponent(ip) });
    } catch (e) { return { ok: false, code: "network", details: e.message }; }
    const t = bodyText(res).trim();
    if (/^OK/i.test(t)) return { ok: true, code: "ok", address: sub + ".duckdns.org", ip: ip };
    return { ok: false, code: "rejected" };
}

function testGemini(st, values) {
    const key = probe(st, values, "PINN_GEMINI_KEY");
    if (!key) return { ok: false, code: "missing" };
    if (!FIELDS.PINN_GEMINI_KEY.check(key)) return { ok: false, code: "invalid", field: "PINN_GEMINI_KEY" };
    let res;
    try {
        res = http({ url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", headers: { "x-goog-api-key": key } });
    } catch (e) { return { ok: false, code: "network", details: e.message }; }
    if (res.statusCode === 200) return { ok: true, code: "ok" };
    const t = bodyText(res);
    if (res.statusCode === 400 || /API_KEY_INVALID|API key not valid/i.test(t)) return { ok: false, code: "invalid" };
    if (res.statusCode === 403) return { ok: false, code: "blocked" };
    if (res.statusCode === 429) return { ok: true, code: "ok" }; // Key valid, just currently busy
    return { ok: false, code: "network", details: "HTTP " + res.statusCode };
}

// Google checks the client ID and secret even without a real sign-in: with an invented code
// Google answers "invalid_grant" for a correct client and "invalid_client" for a wrong one.
function testGoogle(st, values) {
    const id = probe(st, values, "PINN_GOOGLE_CLIENT_ID");
    const secret = probe(st, values, "PINN_GOOGLE_CLIENT_SECRET");
    const address = probe(st, values, "PINN_ADRESSE");
    if (!id || !secret) return { ok: false, code: "missing" };
    if (!FIELDS.PINN_GOOGLE_CLIENT_ID.check(id)) return { ok: false, code: "invalid", field: "PINN_GOOGLE_CLIENT_ID" };
    const redirect = (address || "https://example.invalid") + "/api/pinn/google/callback";
    const form = [
        "code=pinn-setup-test",
        "client_id=" + encodeURIComponent(id),
        "client_secret=" + encodeURIComponent(secret),
        "redirect_uri=" + encodeURIComponent(redirect),
        "grant_type=authorization_code",
    ].join("&");
    let res;
    try {
        res = http({ url: "https://oauth2.googleapis.com/token", method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
    } catch (e) { return { ok: false, code: "network", details: e.message }; }
    let o = {};
    try { o = JSON.parse(bodyText(res) || "{}"); } catch (e) { o = {}; }
    const err = String(o.error || "");
    if (err === "invalid_grant") return { ok: true, code: "ok", redirect: redirect };
    if (err === "redirect_uri_mismatch") return { ok: false, code: "uri", redirect: redirect };
    if (err === "invalid_client" || err === "unauthorized_client") return { ok: false, code: "invalid" };
    if (res.statusCode >= 500) return { ok: false, code: "network", details: "HTTP " + res.statusCode };
    return { ok: true, code: "ok", redirect: redirect };
}

function testTraccar() {
    const url = (env("PINN_TRACCAR_URL") || "http://traccar:8082").replace(/\/+$/, "");
    try {
        const res = http({ url: url + "/api/server", timeout: 8 });
        return res.statusCode === 200 ? { ok: true, code: "ok" } : { ok: false, code: "unreachable", details: "HTTP " + res.statusCode };
    } catch (e) { return { ok: false, code: "unreachable", details: e.message }; }
}

function testHomeAssistant(st, values) {
    const ip = probe(st, values, "HA_IP");
    if (!ip) return { ok: false, code: "missing" };
    const attempts = ["http://" + ip + ":8123/api/", "https://" + ip + ":8123/api/", "http://" + ip + "/api/"];
    for (let i = 0; i < attempts.length; i++) {
        try {
            const res = http({ url: attempts[i], timeout: 6 });
            if (res.statusCode === 401 || res.statusCode === 200) return { ok: true, code: "ok", url: attempts[i] };
        } catch (e) { /* next attempt */ }
    }
    return { ok: false, code: "unreachable", ha: haStatus() };
}

function test(kind, values) {
    const st = load();
    if (kind === "duckdns") return testDuckdns(st, values);
    if (kind === "gemini") return testGemini(st, values);
    if (kind === "google") return testGoogle(st, values);
    if (kind === "traccar") return testTraccar();
    if (kind === "homeassistant") return testHomeAssistant(st, values);
    return { ok: false, code: "unknown" };
}

module.exports = {
    DIR, FIELDS, load, save, merge, status, statusToFormer, open, restart, restartDue, restartDone,
    markBoot, test, error, folderStatus, value, metaNew,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    FELDER: module.exports.FIELDS,
    offen: module.exports.open,
    neustart: module.exports.restart,
    neustartFaellig: module.exports.restartDue,
    neustartErledigt: module.exports.restartDone,
    fehler: module.exports.error,
    ordnerStatus: module.exports.folderStatus,
    wert: module.exports.value
});
