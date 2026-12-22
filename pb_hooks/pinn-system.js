// pb_hooks/pinn-system.js
// Backups, restore and updates at the push of a button – shared functions for system.pb.js.
// Not a *.pb.js -> only included via require().
//
// Working together with the container „wartung“ (pinn-maintenance.sh in the project folder):
//  - The folder /pinn_wartung (on the NAS: <project>/wartung) is mounted in both containers.
//  - pinn. only writes the job:  job.json  { id, time, kind: backup|restore|update, file, scope: data|all, tag, prerelease }
//  - wartung reads it, works through it and writes:
//      status.json   state of the last job { id, kind, state: waiting|running|done|error, step, error, message, … }
//      backups.json  list of backups (newest first) { file, kind: auto|manual|pre-update|pre-restore, size, time }
//      alive.json    sign of life every 2 minutes (+ whether Docker is reachable, time of the backup, retention)
//      update.log    output of pinn-setup.sh during the last update
//  - pinn. itself also writes prerelease.json when a pre-release is installed ({ tag, version, time, url, before }),
//    so the app can show "you are running a pre-release" afterwards.
//  Until 2.0.0 (stage F2c) the files had German names and keys (auftrag.json { art, datei, umfang, vorab }, lebt.json,
//  vorab.json, values like sichern/laeuft/fertig). Both are read: a maintenance script of an older version keeps running
//  until it notices that it was renewed – while it is alive, its job is written as auftrag.json with the former names
//  (sign of life lebt.json), and its status is understood (pinn-vocab.js, kinds "maintenance" and "errorCode").
//  - Restore and updates stop PocketBase for a moment or restart it – meanwhile the app asks for the
//    state via /api/pinn/system/status (no sign-in, only the state without details).
//
// Permissions: admins may view backups and use „Back up now“. Restore and updates affect the whole
// server – allowed for the main admin, for a family admin as long as there is exactly one family on the
// server, and for every family admin the main admin gave the right to (hidden profile field „system_rights“;
// main admin → families → „🛟 may update & restore“).
//
// New versions: GitHub API (releases/latest) of the repository pinn-shost/pinn, at most every 6 hours
// (or on request), result kept in PocketBase's memory – no schedule, no load. releases/latest never
// returns pre-releases, so normal updates only ever offer finished versions.
// Automatic updates (since 1.138.0): optional, set in the app (Settings → System → Backups & updates). At a chosen time,
// daily or weekly, a cron job (system.pb.js, every 5 minutes) checks for a finished version and starts the normal update
// job – the container „wartung“ makes the backup before the update as always and stops if that backup fails.
// Pre-releases (since 1.66.0): only on explicit request (developer area in the app) via the list
// /releases – the newest pre-release that is newer than the installed version and not yet superseded
// by a finished version. Convention: pre-release tags like v1.67.0-beta.1 with the same APP_VERSION.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const DIR = "/pinn_wartung";
const F_JOB = DIR + "/job.json";
const F_JOB_FORMER = DIR + "/auftrag.json";     // job for a maintenance script of a version before 2.0.0
const F_STATUS = DIR + "/status.json";
const F_LIST = DIR + "/backups.json";
const F_ALIVE = DIR + "/alive.json";
const F_ALIVE_FORMER = DIR + "/lebt.json";      // sign of life of a maintenance script of a version before 2.0.0
const F_UPDATE_LOG = DIR + "/update.log";
const INDEX_HTML = "/pb_public/index.html";
const STANDARD_REPO = "pinn-shost/pinn";
const RELEASE_KEY = "pinnSystemRelease";
const VERSION_KEY = "pinnSystemVersion";
const RELEASE_TTL = 6 * 3600 * 1000;
const PRERELEASE_KEY = "pinnSystemPrerelease";
const PRERELEASE_TTL = 5 * 60 * 1000;   // pre-release search: only on request, short cache against double taps
const F_PRERELEASE = DIR + "/prerelease.json";
const F_PRERELEASE_FORMER = DIR + "/vorab.json";   // until 2.0.0 { tag, version, zeit, url, vorher }
// Version tags: 1.2 / v1.2.3 / v1.2.3.4, optionally with a pre-release suffix like -beta.1 / -rc2
const TAG_RE = /^v?\d+(\.\d+){1,3}(-[0-9A-Za-z][0-9A-Za-z.]*)?$/;
const ALIVE_MAX = 6 * 60;         // seconds: the sign of life may be this old
const RUNNING_MAX = 2 * 3600;     // seconds: "running" for longer = stuck

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function textOf(raw) {
    try { return require(`${__hooks}/calendar-sync.js`).bytesToText(raw); } catch (e) { /* continue */ }
    try { return toString(raw); } catch (e) { return String(raw || ""); }
}
function readText(path) {
    try { return textOf($os.readFile(path)); } catch (e) { return ""; }
}
function readJson(path) {
    const t = readText(path);
    if (!t) return null;
    try { return JSON.parse(t); } catch (e) { return null; }
}
function exists(path) {
    try { $os.stat(path); return true; } catch (e) { return false; }
}
function env(name) {
    try { return String($os.getenv(name) || "").trim(); } catch (e) { return ""; }
}
function store() {
    try { return $app.store(); } catch (e) { return null; }
}
function storeGet(key) {
    const s = store();
    try { return s ? s.get(key) : null; } catch (e) { return null; }
}
function storeSet(key, val) {
    const s = store();
    try { if (s) s.set(key, val); } catch (e) { /* ignore */ }
}
function nowSec() { return Math.floor(Date.now() / 1000); }
function V() { return require(`${__hooks}/pinn-vocab.js`); }
// Value of a fixed set: English (a former value of an older maintenance script or stored file is understood)
function maint(v) { return String(V().value("maintenance", String(v || ""))); }
function code(v) { return String(V().value("errorCode", String(v || ""))); }
// First defined of several keys (English key first, then the former one)
function pick(o, keys) {
    for (let i = 0; i < keys.length; i++) if (o && o[keys[i]] !== undefined && o[keys[i]] !== null) return o[keys[i]];
    return undefined;
}
function repo() {
    const r = env("PINN_REPO");
    return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r) ? r : STANDARD_REPO;
}
function error(code, text) {
    const e = new Error(text);
    e.pinnCode = code;
    return e;
}

// Compare versions: "1.24.0" vs "v1.23" → 1 / 0 / -1. A pre-release suffix ranks below the same
// version without suffix (1.67.0-beta.1 < 1.67.0); suffixes are compared part by part (beta.2 < beta.10).
function parts(v) {
    return String(v || "").replace(/^v/i, "").split("-")[0].split(/[.+]/).slice(0, 4).map(x => parseInt(x, 10) || 0);
}
function suffix(v) {
    const s = String(v || "").replace(/^v/i, "");
    const i = s.indexOf("-");
    return i < 0 ? "" : s.slice(i + 1).split("+")[0];
}
function compareSuffix(a, b) {
    if (a === b) return 0;
    if (!a) return 1;           // no suffix = finished version = newer
    if (!b) return -1;
    const x = a.split("."), y = b.split(".");
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        if (x[i] === undefined) return -1;
        if (y[i] === undefined) return 1;
        const nx = /^\d+$/.test(x[i]), ny = /^\d+$/.test(y[i]);
        if (nx && ny) { const d = parseInt(x[i], 10) - parseInt(y[i], 10); if (d) return d > 0 ? 1 : -1; continue; }
        if (nx !== ny) return nx ? -1 : 1;
        if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
    }
    return 0;
}
function compareVersions(a, b) {
    const x = parts(a), y = parts(b);
    for (let i = 0; i < 4; i++) {
        const d = (x[i] || 0) - (y[i] || 0);
        if (d) return d > 0 ? 1 : -1;
    }
    return compareSuffix(suffix(a), suffix(b));
}
function isPrerelease(v) { return !!suffix(v); }

// ---------------------------------------------------------------------------------------------
// Installed version (from pb_public/index.html, cached)
// ---------------------------------------------------------------------------------------------
function installedVersion() {
    let stamp = "";
    try { stamp = String($os.stat(INDEX_HTML).modTime().unix()); } catch (e) { stamp = ""; }
    const c = storeGet(VERSION_KEY);
    if (c && c.v && stamp && c.stamp === stamp) return c.v;
    if (c && c.v && !stamp && Date.now() - (c.time || 0) < 600000) return c.v;
    const html = readText(INDEX_HTML);
    const m = html.match(/const APP_VERSION = '([^']+)'/);
    const v = m ? m[1] : "";
    storeSet(VERSION_KEY, { v, stamp, time: Date.now() });
    return v;
}

// ---------------------------------------------------------------------------------------------
// Container „wartung“
// ---------------------------------------------------------------------------------------------
function folderOk() {
    if (!exists(DIR)) return false;
    try {
        $os.writeFile(DIR + "/.writetest", "ok", 384);
        $os.remove(DIR + "/.writetest");
        return true;
    } catch (e) { return false; }
}
// Sign of life of the maintenance script: { time, docker, clock, days, weeks, former }. A script of a version before
// 2.0.0 writes lebt.json { zeit, docker, uhrzeit, tage, wochen } – the newer of both files counts.
function alive() {
    const n = readJson(F_ALIVE) || {}, f = readJson(F_ALIVE_FORMER) || {};
    const tn = Number(n.time) || 0, tf = Number(f.zeit) || 0;
    if (tf > tn) return { time: tf, docker: f.docker === true, clock: String(f.uhrzeit || ""), days: Number(f.tage) || 0, weeks: Number(f.wochen) || 0, former: true };
    return { time: tn, docker: n.docker === true, clock: String(n.clock || ""), days: Number(n.days) || 0, weeks: Number(n.weeks) || 0, former: false };
}
function maintenance() {
    const configured = exists(DIR);
    const l = alive();
    const time = l.time;
    // No sign of life arrives during a long job – a fresh job status counts as well
    const j = job();
    const working = !!(j && (j.state === "running" || j.state === "waiting"));
    const active = configured && ((time > 0 && nowSec() - time < ALIVE_MAX) || working);
    return {
        // Since 1.151.0: pinn. runs as a ready-made image (Portainer stack). Updates are done in Portainer; backups and
        // restore run as usual through the "wartung" service of the stack (same image). Without it the app shows a note.
        image: env("PINN_BETRIEB") === "image",
        configured: configured,
        active: active,
        docker: active && l.docker === true,
        lastSeen: time,
        clock: l.clock || "03:30",
        days: l.days || 7,
        weeks: l.weeks || 4,
    };
}
function list() {
    const l = readJson(F_LIST);
    if (!Array.isArray(l)) return [];
    return l.map(b => (b && typeof b === "object") ? {
        file: String(pick(b, ["file", "datei"]) || ""),
        kind: maint(pick(b, ["kind", "art"]) || "auto"),
        size: Number(pick(b, ["size", "groesse"])) || 0,
        time: Number(pick(b, ["time", "zeit"])) || 0,
    } : null).filter(b => b && /^pinn_[A-Za-z0-9_.-]+\.tar\.gz$/.test(b.file))
        .sort((a, b) => b.time - a.time);
}
// State of the last job (status.json; keys and values of an older maintenance script are understood)
function job() {
    const s = readJson(F_STATUS);
    if (!s || typeof s !== "object") return null;
    const out = {
        id: String(s.id || ""), kind: maint(pick(s, ["kind", "art"])), state: maint(pick(s, ["state", "zustand"])),
        step: maint(pick(s, ["step", "schritt"])), error: code(pick(s, ["error", "fehler"])),
        message: String(pick(s, ["message", "meldung"]) || "").slice(0, 400),
        file: String(pick(s, ["file", "datei"]) || ""), version: String(s.version || ""), scope: maint(pick(s, ["scope", "umfang"])),
        start: Number(s.start) || 0, time: Number(pick(s, ["time", "zeit"])) || 0,
    };
    // Is a job stuck (container removed halfway)? Then stop reporting it as "running".
    if ((out.state === "running" || out.state === "waiting") && out.time && nowSec() - out.time > RUNNING_MAX) {
        out.state = "error"; out.error = "aborted";
    }
    return out;
}
// Is a job running or waiting right now?
function busy() {
    if (exists(F_JOB) || exists(F_JOB_FORMER)) return true;
    const j = job();
    return !!(j && (j.state === "running" || j.state === "waiting"));
}

// ---------------------------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------------------------
function familiesCount() {
    try { return $app.countRecords("families"); } catch (e) { return 0; }
}
// { admin, allowed, reason: "" | "admin" | "main_admin" } (until 2.0.0 { admin, darf, grund }, reason "hauptadmin")
function rights(e) {
    const b = require(`${__hooks}/pinn-users.js`);
    const admin = b.isAdmin(e);
    if (!admin) return { admin: false, allowed: false, reason: "admin" };
    if (b.isMainAdmin(e)) return { admin: true, allowed: true, reason: "" };
    if (familiesCount() <= 1) return { admin: true, allowed: true, reason: "" };
    let allowed = false;
    try { allowed = e.auth.getBool("system_rights"); } catch (err) { allowed = false; }
    if (allowed) return { admin: true, allowed: true, reason: "" };
    return { admin: true, allowed: false, reason: "main_admin" };
}

// ---------------------------------------------------------------------------------------------
// New version on GitHub
// ---------------------------------------------------------------------------------------------
function checkRelease(force) {
    const c = storeGet(RELEASE_KEY);
    if (!force && c && Date.now() - (c.checked || 0) < RELEASE_TTL) return c;
    const out = { checked: Date.now(), error: "", none: false, tag: "", version: "", title: "", notes: "", date: "", url: "" };
    try {
        const res = $http.send({
            url: "https://api.github.com/repos/" + repo() + "/releases/latest",
            method: "GET",
            headers: { "Accept": "application/vnd.github+json", "User-Agent": "pinn-update-check", "X-GitHub-Api-Version": "2022-11-28" },
            timeout: 15,
        });
        if (res.statusCode === 404) {
            out.none = true;
        } else if (res.statusCode !== 200) {
            out.error = res.statusCode === 403 || res.statusCode === 429 ? "limit" : "github";
        } else {
            let j = res.json;
            if (!j || typeof j !== "object") { try { j = JSON.parse(textOf(res.body)); } catch (e2) { j = null; } }
            if (!j || !j.tag_name) {
                out.error = "github";
            } else {
                out.tag = String(j.tag_name).slice(0, 40);
                out.version = out.tag.replace(/^v/i, "");
                out.title = String(j.name || "").slice(0, 200);
                out.notes = String(j.body || "").slice(0, 6000);
                out.date = String(j.published_at || "");
                out.url = String(j.html_url || "");
                if (!TAG_RE.test(out.tag)) { out.error = "tag"; }
            }
        }
    } catch (err) {
        out.error = "network";
    }
    // On an error keep what was found successfully last time
    if (out.error && c && c.tag && !c.error) {
        const old = Object.assign({}, c);
        old.error = out.error;
        old.checked = out.checked;
        storeSet(RELEASE_KEY, old);
        return old;
    }
    storeSet(RELEASE_KEY, out);
    return out;
}
function updateInfo(force) {
    const r = checkRelease(!!force);
    const v = installedVersion();
    let newer = !!(r.tag && r.version && v) && compareVersions(r.version, v) > 0;
    // Running a pre-release whose APP_VERSION has no suffix (e.g. 1.67.0 from v1.67.0-beta.1): the finished
    // v1.67.0 still counts as newer, compared with the pre-release tag
    const vs = prereleaseState();
    if (!newer && vs && r.tag && r.tag !== vs.tag && compareVersions(r.version, vs.tag) > 0) newer = true;
    return Object.assign({}, r, { installed: v, newer: newer });
}

// ---------------------------------------------------------------------------------------------
// Pre-releases (developer area) – only on explicit request
// ---------------------------------------------------------------------------------------------
function checkPrerelease(force) {
    const c = storeGet(PRERELEASE_KEY);
    if (!force && c && Date.now() - (c.checked || 0) < PRERELEASE_TTL) return c;
    const out = { checked: Date.now(), error: "", none: false, tag: "", version: "", title: "", notes: "", date: "", url: "" };
    try {
        const res = $http.send({
            url: "https://api.github.com/repos/" + repo() + "/releases?per_page=30",
            method: "GET",
            headers: { "Accept": "application/vnd.github+json", "User-Agent": "pinn-update-check", "X-GitHub-Api-Version": "2022-11-28" },
            timeout: 15,
        });
        if (res.statusCode === 404) {
            out.none = true;
        } else if (res.statusCode !== 200) {
            out.error = res.statusCode === 403 || res.statusCode === 429 ? "limit" : "github";
        } else {
            let list = res.json;
            if (!Array.isArray(list)) { try { list = JSON.parse(textOf(res.body)); } catch (e2) { list = null; } }
            if (!Array.isArray(list)) {
                out.error = "github";
            } else {
                // newest pre-release by version number (drafts and odd tags are skipped)
                let best = null;
                list.forEach(j => {
                    if (!j || j.draft || !j.prerelease || !j.tag_name) return;
                    const tag = String(j.tag_name).slice(0, 40);
                    if (!TAG_RE.test(tag)) return;
                    if (!best || compareVersions(tag, best.tag_name) > 0) best = j;
                });
                if (!best) {
                    out.none = true;
                } else {
                    out.tag = String(best.tag_name).slice(0, 40);
                    out.version = out.tag.replace(/^v/i, "");
                    out.title = String(best.name || "").slice(0, 200);
                    out.notes = String(best.body || "").slice(0, 6000);
                    out.date = String(best.published_at || best.created_at || "");
                    out.url = String(best.html_url || "");
                }
            }
        }
    } catch (err) {
        out.error = "network";
    }
    storeSet(PRERELEASE_KEY, out);
    return out;
}
// Pre-release found + is it worth offering? (newer than installed, not superseded by a finished version)
function prereleaseInfo(force) {
    const r = checkPrerelease(!!force);
    const v = installedVersion();
    const stable = checkRelease(false);
    const outdated = !!(r.tag && stable && stable.tag && !stable.error && compareVersions(stable.version, r.version) >= 0);
    return Object.assign({}, r, {
        installed: v,
        superseded: outdated,
        newer: !!(r.tag && r.version && v) && !outdated && compareVersions(r.version, v) > 0,
    });
}
// Marker of the last pre-release job { tag, version, time, url, before } (vorab.json { …, zeit, vorher } until 2.0.0)
function prereleaseMarker() {
    const m = readJson(F_PRERELEASE);
    if (m && typeof m === "object") return m;
    const f = readJson(F_PRERELEASE_FORMER);
    if (!f || typeof f !== "object") return null;
    return { tag: f.tag, version: f.version, time: f.zeit, url: f.url, before: f.vorher };
}
// Is a pre-release installed right now? (marker from the last pre-release job, or a version with suffix)
function prereleaseState() {
    const v = installedVersion();
    const m = prereleaseMarker();
    // Marked when the installed version is the pre-release's version – or, if its APP_VERSION has no
    // suffix, when the version changed since the job and has the same number (1.67.0 from v1.67.0-beta.1)
    const marked = !!(m && m.version && (String(m.version) === v
        || (m.before && m.before !== v && parts(m.version).join(".") === parts(v).join("."))));
    if (!marked && !isPrerelease(v)) return null;
    return {
        version: v,
        tag: marked ? String(m.tag || "") : "v" + v,
        url: marked ? String(m.url || "") : "",
        since: marked ? Number(m.time) || 0 : 0,
    };
}

// ---------------------------------------------------------------------------------------------
// Overall status for the app
// ---------------------------------------------------------------------------------------------
// Database schema version (pinn-schema.js) – shown in bug reports
function schemaStatus() {
    try { return require(`${__hooks}/pinn-schema.js`).status(); } catch (e) { return null; }
}
function status(e, check, prerelease) {
    const r = rights(e);
    const w = maintenance();
    const j = job();
    const out = {
        admin: r.admin,
        allowed: r.allowed,
        reason: r.reason,
        version: installedVersion(),
        maintenance: w,
        backups: list(),
        job: j,
        update: updateInfo(check),
        repo: repo(),
        prereleaseState: prereleaseState(),
        schema: schemaStatus(),
        auto: autoView(),
    };
    // Pre-release search only when the developer area asks for it
    if (prerelease) out.prerelease = prereleaseInfo(true);
    if (r.allowed && j && j.kind === "update" && j.state === "error") {
        out.updateLog = readText(F_UPDATE_LOG).replace(/\x1b\[[0-9;]*m/g, "").split("\n").filter(Boolean).slice(-40);
    }
    return out;
}
// Without sign-in (while pinn. restarts): only the state of the job
function shortStatus() {
    const j = job();
    return {
        version: installedVersion(),
        job: j ? { id: j.id, kind: j.kind, state: j.state, step: j.step, error: j.error, version: j.version, time: j.time } : null,
    };
}
// Answer for a former route address or an app window of a version before 2.0.0 (pinn-routes.js former()): the values
// of the maintenance (kind, state, step, scope, rhythm, result) and the error codes (error, code, reason) as before.
// The keys are renamed by pinn-routes.js answer() (pinn-apikeys.js) – the day of the weekly plan was "tag" (FORMER_MORE).
const FORMER_VALUE_KEYS = { kind: "maintenance", state: "maintenance", step: "maintenance", scope: "maintenance",
    rhythm: "maintenance", result: "maintenance", error: "errorCode", code: "errorCode", reason: "errorCode" };
function toFormer(v) {
    if (Array.isArray(v)) return v.map(toFormer);
    if (!v || typeof v !== "object") return v;
    const out = {};
    Object.keys(v).forEach(k => {
        const x = v[k];
        out[k] = (typeof x === "string" && FORMER_VALUE_KEYS[k]) ? V().former(FORMER_VALUE_KEYS[k], x) : toFormer(x);
    });
    return out;
}
const FORMER_MORE = { day: "tag" };

// ---------------------------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------------------------
// The job for the maintenance script. A script of a version before 2.0.0 (its sign of life is lebt.json) only reads
// auftrag.json with the former keys and values – it keeps running until it notices that it was renewed.
function currentJob(data) {
    if (!exists(DIR)) throw error("folder", srvMsg("srv.maintNotMounted"));
    if (!folderOk()) throw error("folder", srvMsg("srv.maintReadOnly"));
    if (busy()) throw error("busy", srvMsg("srv.maintBusy"));
    const w = maintenance();
    if (!w.active) throw error("maintenance", srvMsg("srv.maintNotRunning"));
    // Image (Portainer stack): updates only through Portainer ("Update the stack" with "Re-pull image")
    if (data.kind === "update" && w.image) throw error("image", srvMsg("srv.maintImage"));
    if ((data.kind === "restore" || data.kind === "update") && !w.docker) {
        throw error("docker", srvMsg("srv.maintNoDocker"));
    }
    const id = $security.randomString(12);
    let a = Object.assign({ id, time: nowSec() }, data);
    let target = F_JOB;
    if (alive().former) {
        target = F_JOB_FORMER;
        a = { id, zeit: a.time, art: V().former("maintenance", data.kind) };
        if (data.file) a.datei = data.file;
        if (data.scope) a.umfang = V().former("maintenance", data.scope);
        if (data.tag) a.tag = data.tag;
        if (data.prerelease) a.vorab = true;
    }
    const tmp = target + ".new";
    $os.writeFile(tmp, JSON.stringify(a), 384);
    $os.rename(tmp, target);
    return { id, kind: data.kind };
}
function backup() {
    return currentJob({ kind: "backup" });
}
// scope "data" (default) or "all" – the former values "daten"/"alles" are understood
function restore(file, scope) {
    file = String(file || "");
    if (!/^pinn_[A-Za-z0-9_.-]+\.tar\.gz$/.test(file) || !list().some(b => b.file === file)) {
        throw error("file", srvMsg("srv.backupGone"));
    }
    return currentJob({ kind: "restore", file: file, scope: maint(scope) === "all" ? "all" : "data" });
}
function update(prerelease) {
    if (prerelease) {
        // Pre-release: only on explicit request; the backup before the update is made by wartung as usual
        const v = prereleaseInfo(true);
        if (v.error && !v.tag) throw error("github", srvMsg("srv.githubDown"));
        if (!v.tag) throw error("up_to_date", srvMsg("srv.noBeta"));
        if (v.superseded) throw error("up_to_date", srvMsg("srv.betaReleased"));
        if (!v.newer) throw error("up_to_date", srvMsg("srv.betaNotNewer"));
        const r = currentJob({ kind: "update", tag: v.tag, prerelease: true });
        try {
            const tmp = F_PRERELEASE + ".new";
            $os.writeFile(tmp, JSON.stringify({ tag: v.tag, version: v.version, time: nowSec(), url: v.url, before: installedVersion() }), 384);
            $os.rename(tmp, F_PRERELEASE);
            if (exists(F_PRERELEASE_FORMER)) $os.remove(F_PRERELEASE_FORMER);
        } catch (err) { /* only used for the notice in the app */ }
        r.version = v.version;
        r.prerelease = true;
        return r;
    }
    const u = updateInfo(true);
    if (u.error && !u.tag) throw error("github", srvMsg("srv.githubDown"));
    if (!u.tag || !u.newer) throw error("up_to_date", srvMsg("srv.noNewerVersion"));
    const r = currentJob({ kind: "update", tag: u.tag });
    // A finished version replaces a pre-release: forget the marker
    try { if (exists(F_PRERELEASE)) $os.remove(F_PRERELEASE); } catch (err) { /* ignore */ }
    try { if (exists(F_PRERELEASE_FORMER)) $os.remove(F_PRERELEASE_FORMER); } catch (err) { /* ignore */ }
    r.version = u.version;
    return r;
}


// ---------------------------------------------------------------------------------------------
// Automatic updates (since 1.138.0)
// ---------------------------------------------------------------------------------------------
// Setting and last result are kept in pb_data/pinn_autoupdate.json:
//   { on, rhythm: "daily" | "weekly", day: 0-6 (0 = Sunday), time: "HH:MM", saved: ms, last: {...} | null }
//   saved (since 1.144.2): moment of the last save. A planned time that was already over at that moment does not run
//   on that day any more – but a time later the same day does, even if a check already ran today (so a new plan can be tested
//   right away).
//   last: { date: "YYYY-MM-DD" (day finished, "" = still trying), time: ms, result: none | started | ok | error,
//           version, code, jobId }
//   Until 2.0.0 (stage F2c) the file had German keys and values ({ an, rhythmus: "taeglich", tag, zeit, gespeichert,
//   wechsel, bis, letzter: { datum, zeit, ergebnis: "keine" … } }) – autoClean() reads both, the next save writes English.
// The cron job runs every 5 minutes. A run is due from the chosen time on for 3 hours (but not past midnight) and
// only once per day; if the container „wartung“ is busy the next 5-minute tick tries again.
// Time zone (fixed in 1.144.1): the PocketBase container has no TZ and runs in UTC, so the local Date methods
// (getHours, getDay …) were one to two hours off and the chosen time did not match the clock in the app.
// Since 1.146.0 the time is the wall clock of the region of the admin who saved the plan: the app sends the time zone
// of the device (e.g. America/New_York) together with a small table of its UTC offsets for the next years
//   zone: "America/New_York", transitions: [[utc seconds, offset minutes], …] (first row = offset from then on, then every
//   change between summer and winter time), until: utc seconds (end of the table)
// because the JavaScript engine of PocketBase has no time zone database. Past the end of the table the same date one
// year earlier is used (the app renews the table whenever an admin opens the settings). Plans without a table (saved
// before 1.146.0) keep Europe/Berlin.
//   last.result "waiting" (since 1.146.0): due, but a backup or another update was running – tried again every 5 minutes.
const F_AUTO = "/pb_data/pinn_autoupdate.json";
const AUTO_WINDOW_MIN = 180;
const AUTO_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
function autoStandard() {
    return { on: false, rhythm: "daily", day: 1, time: "04:30", saved: 0, last: null };
}
const AUTO_ZONE_RE = /^[A-Za-z][A-Za-z0-9_+\-]*(\/[A-Za-z0-9_+\-]+){0,3}$/;
// Time zone table from the app – checked strictly; anything odd is dropped (then Europe/Berlin applies)
function autoZone(r) {
    const zone = String(r.zone || "");
    const t = r.transitions || r.wechsel;   // English since 2.0.0, former in a file stored before
    if (!AUTO_ZONE_RE.test(zone) || zone.length > 64 || !Array.isArray(t) || !t.length || t.length > 60) return null;
    const out = [];
    for (let i = 0; i < t.length; i++) {
        const row = t[i];
        if (!Array.isArray(row) || row.length !== 2) return null;
        const sec = Math.floor(Number(row[0])), min = Math.round(Number(row[1]));
        if (!isFinite(sec) || !isFinite(min) || Math.abs(min) > 18 * 60) return null;
        if (out.length && sec <= out[out.length - 1][0]) return null;
        out.push([sec, min]);
    }
    let until = Math.floor(Number(r.until !== undefined ? r.until : r.bis) || 0);
    if (until < out[out.length - 1][0]) until = out[out.length - 1][0];
    return { zone, transitions: out, until: until };
}
// Clean setting – English keys and values; a file stored before 2.0.0 (an, rhythmus, tag, zeit, gespeichert, letzter …)
// is understood
function autoClean(raw) {
    const c = autoStandard();
    const r = (raw && typeof raw === "object") ? raw : {};
    c.on = pick(r, ["on", "an"]) === true;
    c.rhythm = maint(pick(r, ["rhythm", "rhythmus"])) === "weekly" ? "weekly" : "daily";
    const day = parseInt(pick(r, ["day", "tag"]), 10);
    c.day = (day >= 0 && day <= 6) ? day : 1;
    const time = String(pick(r, ["time", "zeit"]) || "");
    c.time = AUTO_TIME_RE.test(time) ? time : "04:30";
    c.saved = Math.max(0, Number(pick(r, ["saved", "gespeichert"])) || 0);
    const z = autoZone(r);
    if (z) { c.zone = z.zone; c.transitions = z.transitions; c.until = z.until; }
    const l = pick(r, ["last", "letzter"]);
    if (l && typeof l === "object") {
        const result = maint(pick(l, ["result", "ergebnis"]));
        const res = ["none", "started", "ok", "error", "waiting"].indexOf(result) >= 0 ? result : "";
        if (res) {
            const date = String(pick(l, ["date", "datum"]) || "");
            c.last = {
                date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
                time: Number(pick(l, ["time", "zeit"])) || 0, result: res,
                version: String(l.version || "").slice(0, 40), code: code(l.code).slice(0, 30), jobId: String(l.jobId || "").slice(0, 40),
            };
        }
    }
    return c;
}
function autoRead() {
    return autoClean(readJson(F_AUTO));
}
function autoWrite(cfg) {
    try {
        const tmp = F_AUTO + ".new";
        $os.writeFile(tmp, JSON.stringify(cfg), 0o644);
        $os.rename(tmp, F_AUTO);
        return true;
    } catch (e) {
        console.log("[System] " + F_AUTO + " not writable: " + e.message);
        return false;
    }
}
function twoDigit(n) { return (n < 10 ? "0" : "") + n; }
// Wall clock of Europe/Berlin, independent of the time zone of the container (plans without a time zone table)
function lastSundayUtc(year, month) {
    const last = new Date(Date.UTC(year, month + 1, 0));
    return Date.UTC(year, month, last.getUTCDate() - last.getUTCDay(), 1, 0, 0);
}
function berlinOffsetMs(utcMs) {
    const y = new Date(utcMs).getUTCFullYear();
    return (utcMs >= lastSundayUtc(y, 2) && utcMs < lastSundayUtc(y, 9)) ? 7200000 : 3600000;
}
// Offset of the plan's time zone at this moment (ms); table from the app, otherwise Berlin
const YEAR_S = 31556952;   // average year in seconds (365.2425 days)
function offsetMs(cfg, utcMs) {
    const t = cfg && cfg.transitions;
    if (!Array.isArray(t) || !t.length) return berlinOffsetMs(utcMs);
    let s = Math.floor(utcMs / 1000);
    const until = Math.max(Number(cfg.until) || 0, t[t.length - 1][0]);
    if (s > until) s -= Math.ceil((s - until) / YEAR_S) * YEAR_S;
    let off = t[0][1];
    for (let i = 0; i < t.length && t[i][0] <= s; i++) off = t[i][1];
    return off * 60000;
}
// { y, m (0-11), d, wd (0 = Sunday), min (minutes since midnight), iso }
function wall(now, cfg) {
    const ms = now && typeof now.getTime === "function" ? now.getTime() : Number(now) || Date.now();
    const w = new Date(ms + offsetMs(cfg, ms));
    const y = w.getUTCFullYear(), m = w.getUTCMonth(), d = w.getUTCDate();
    return { y, m, d, wd: w.getUTCDay(), min: w.getUTCHours() * 60 + w.getUTCMinutes(), iso: y + "-" + twoDigit(m + 1) + "-" + twoDigit(d) };
}
// Wall clock of the plan's time zone → moment (ms since 1970)
function wallToMs(y, m, d, minutes, cfg) {
    const local = Date.UTC(y, m, d, 0, minutes, 0, 0);
    return local - offsetMs(cfg, local - offsetMs(cfg, local));
}
function dateKey(now, cfg) { return wall(now, cfg).iso; }
function minutesFrom(time) {
    const m = AUTO_TIME_RE.exec(String(time || ""));
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 270;
}
// Is a run due at this moment? (pure function, tested in check-hooks.js)
function autoDue(cfg, now) {
    if (!cfg || !cfg.on) return false;
    const w = wall(now, cfg);
    if (cfg.last && cfg.last.date === w.iso) return false;
    if (cfg.rhythm === "weekly" && w.wd !== cfg.day) return false;
    const target = minutesFrom(cfg.time);
    const timeWindow = Math.min(AUTO_WINDOW_MIN, 1440 - target);
    if (!(w.min >= target && w.min < target + timeWindow)) return false;
    // Time already over when the plan was saved: not today, only from the next day on
    if (cfg.saved && wallToMs(w.y, w.m, w.d, target, cfg) < cfg.saved) return false;
    return true;
}
// Next planned run (Date) – for the display in the app
function autoNext(cfg, now) {
    if (!cfg || !cfg.on) return null;
    const target = minutesFrom(cfg.time);
    const w = wall(now, cfg);
    const ms = now && typeof now.getTime === "function" ? now.getTime() : Date.now();
    for (let i = 0; i < 8; i++) {
        const day = new Date(Date.UTC(w.y, w.m, w.d + i));
        if (cfg.rhythm === "weekly" && day.getUTCDay() !== cfg.day) continue;
        const t = wallToMs(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), target, cfg);
        if (t <= ms) continue;
        // Already checked today: the next run is on another day
        if (i === 0 && cfg.last && cfg.last.date === w.iso) continue;
        return new Date(t);
    }
    return null;
}
function autoSet(data) {
    // English keys from the app since 2.0.0 (on, rhythm, day, time, zoneOnly …); former keys (an, rhythmus, tag, zeit) and
    // values (taeglich, woechentlich) are accepted as well
    const d = require(`${__hooks}/pinn-apikeys.js`).toNew((data && typeof data === "object") ? data : {});
    const old = autoRead();
    const z = autoZone(d);
    // Only renew the time zone table (the app does this quietly when it runs short) – the plan itself stays as it is
    if (d.zoneOnly === true) {
        if (!z) throw error("zone", srvMsg("srv.unknownTimeZone"));
        if (old.zone && old.zone !== z.zone) return autoView(old);
        const isNew = autoClean(Object.assign({}, old, z));
        if (!autoWrite(isNew)) throw error("save", srvMsg("srv.settingNotSaved"));
        return autoView(isNew);
    }
    const day = pick(d, ["day", "tag"]);
    const rhythm = d.rhythm !== undefined ? maint(d.rhythm) : undefined;
    const isNew = autoClean(Object.assign({}, old, {
        on: d.on === true,
        rhythm: rhythm !== undefined ? rhythm : old.rhythm,
        day: day !== undefined ? day : old.day,
        time: d.time !== undefined ? d.time : old.time,
    }, z || {}));
    if (d.time !== undefined && !AUTO_TIME_RE.test(String(d.time))) throw error("time", srvMsg("srv.enterTimeLike"));
    if (rhythm !== undefined && rhythm !== "daily" && rhythm !== "weekly") throw error("rhythm", srvMsg("srv.unknownRhythm"));
    // Every save may run again today, as long as the chosen time is still ahead (see autoDue) – unless an update
    // is running right now. A "started" that never finished (job gone) does not block the day any more either.
    isNew.saved = Date.now();
    if (isNew.last && !busy()) {
        if (isNew.last.result === "started") autoComplete(isNew);
        isNew.last.date = "";
    }
    if (!exists("/pb_data")) throw error("folder", srvMsg("srv.dataFolderUnreachable"));
    if (!autoWrite(isNew)) throw error("save", srvMsg("srv.settingNotSaved"));
    return autoView(isNew);
}
function autoView(cfg) {
    const c = cfg || autoRead();
    const n = autoNext(c, new Date());
    const out = Object.assign({}, c, { next: n ? Math.floor(n.getTime() / 1000) : 0, zone: c.zone || "", until: c.until || 0 });
    delete out.transitions;   // the app only needs the name and the end of the table
    return out;
}
// A started automatic update: once the job is over, remember the result (the cron job also runs in the new
// PocketBase after the restart of the update)
function autoComplete(cfg) {
    const l = cfg.last;
    if (!l || l.result !== "started") return false;
    const j = job();
    if (!j || !l.jobId || j.id !== l.jobId) {
        // Status overwritten by a later job (or deleted): decide by the installed version
        const v = installedVersion();
        if (v && l.version && compareVersions(v, l.version) >= 0) { l.result = "ok"; autoWrite(cfg); return true; }
        return false;
    }
    if (j.state === "done") { l.result = "ok"; autoWrite(cfg); return true; }
    if (j.state === "error") {
        l.result = "error"; l.code = j.error || "install"; autoWrite(cfg);
        try { require(`${__hooks}/pinn-errorlog.js`).error("system", "Automatic update to " + l.version + " failed (" + (j.step || "?") + ": " + (j.error || "?") + ")" + (j.message ? " – " + j.message : "")); } catch (e) { /* ignore */ }
        return true;
    }
    return false;
}
// Called every 5 minutes by the cron job in system.pb.js. Returns what happened (for the log / tests):
// { action: "nothing" | "none" | "started" | "busy" | "github" | "error", version, code }
function autoCheck(now) {
    now = now || new Date();
    const cfg = autoRead();
    autoComplete(cfg);
    // Image (Portainer stack): no automatic updates – they are done in Portainer
    if (env("PINN_BETRIEB") === "image") return { action: "nothing" };
    if (!autoDue(cfg, now)) return { action: "nothing" };
    const today = dateKey(now, cfg);
    const remember = (result, extra, final) => {
        const isNew = Object.assign({ date: final ? today : "", time: Date.now(), result: result, version: "", code: "", jobId: "" }, extra || {});
        const old = cfg.last;
        // Retrying: write only when something changed, so the file is not rewritten every 5 minutes
        if (!final && old && old.result === isNew.result && old.code === isNew.code && old.date === isNew.date) return isNew;
        cfg.last = isNew;
        autoWrite(cfg);
        return isNew;
    };
    // A backup or another update is running: note it (the app shows "waiting") and try again in 5 minutes
    if (busy()) { remember("waiting", { code: "busy" }, false); return { action: "busy" }; }
    let u = null;
    try { u = updateInfo(true); } catch (e) { u = null; }
    if (!u || (u.error && !u.tag)) { remember("error", { code: "github" }, false); return { action: "github" }; }
    if (!u.tag || !u.newer) { remember("none", {}, true); return { action: "none" }; }
    try {
        const r = update(false);
        remember("started", { version: r.version || u.version, jobId: r.id }, true);
        return { action: "started", version: r.version || u.version };
    } catch (err) {
        const c = err.pinnCode || "error";
        if (c === "busy") { remember("waiting", { code: "busy" }, false); return { action: "busy" }; }
        remember("error", { code: c }, true);
        try { require(`${__hooks}/pinn-errorlog.js`).error("system", "Automatic update not started: " + err.message); } catch (e) { /* ignore */ }
        return { action: "error", code: c };
    }
}

// ---------------------------------------------------------------------------------------------
// System rights for family admins (granted by the main admin)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    try {
        const b = require(`${__hooks}/pinn-users.js`);
        const col = b.findCol(b.USERS);
        if (!col || b.hasField(col, "system_rights")) return;
        col.fields.add(b.makeField({ name: "system_rights", type: "bool", hidden: true }));
        $app.save(col);
        console.log("[System] Field \"system_rights\" added to the profiles.");
    } catch (err) {
        console.log("[System] Field \"system_rights\" could not be created: " + err.message);
    }
}
function setRights(userId, on) {
    ensureSchema();
    const b = require(`${__hooks}/pinn-users.js`);
    let rec = null;
    try { rec = $app.findRecordById(b.USERS, String(userId || "")); } catch (err) { throw error("profile", srvMsg("srv.profileNotFound")); }
    if (rec.getString("role") !== "admin") throw error("role", srvMsg("srv.familyAdminsOnly"));
    rec.set("system_rights", !!on);
    $app.save(rec);
    return { success: true, id: rec.id, systemRights: !!on };
}

// ---------------------------------------------------------------------------------------------
// Update notice for the admins who may install updates (since 1.118.1)
// ---------------------------------------------------------------------------------------------
// Once a day (cron in system.pb.js): while a newer version is on GitHub and not installed yet,
//  - every entitled admin gets ONE push message per new version (only if „New pinn. version“ is switched
//    on under Account → Notifications); skipped versions do not cause extra pushes – the message is
//    simply about the newest one,
//  - and one card in the bell that is refreshed daily: dismissed today, it comes back tomorrow until the
//    update is installed. Tapping either opens Settings → System with the update popup (/?system=update).
// Remembered per profile in pb_data/pinn_update_notice.json ({ <profile id>: <version last pushed> }; until 2.0.0
// pinn_update_hinweis.json – read once and taken over).
const F_UPDATE_NOTICE = "/pb_data/pinn_update_notice.json";
const F_UPDATE_NOTICE_FORMER = "/pb_data/pinn_update_hinweis.json";
function authorizedAdmins() {
    const b = require(`${__hooks}/pinn-users.js`);
    let recs = [];
    // Roles are English since 2.0.0 (stage D2) – "main_admin" (until then "hauptadmin")
    try { recs = $app.findRecordsByFilter(b.USERS, "role = 'main_admin' || role = 'hauptadmin' || role = 'admin'", "", 0, 0); } catch (e) { recs = []; }
    const one = familiesCount() <= 1;
    return recs.filter(r => {
        const role = r.getString("role");
        if (role === "main_admin" || role === "hauptadmin") return true;
        if (!r.getString("family")) return false;
        if (one) return true;
        try { return r.getBool("system_rights"); } catch (e) { return false; }
    });
}
function updateNotices() {
    const info = updateInfo(false);
    const notices = require(`${__hooks}/pinn-notices.js`);
    if (!info.newer || !info.version) {
        try { notices.updateNoticeClear(); } catch (e) { /* bell not ready */ }
        return { newer: false, push: 0, bell: 0 };
    }
    const push = require(`${__hooks}/pinn-push.js`);
    let text = {};
    const formerFile = !exists(F_UPDATE_NOTICE) && exists(F_UPDATE_NOTICE_FORMER);
    try { text = JSON.parse(readText(formerFile ? F_UPDATE_NOTICE_FORMER : F_UPDATE_NOTICE) || "{}") || {}; } catch (e) { text = {}; }
    let changed = formerFile, pushes = 0, cards = 0;
    authorizedAdmins().forEach(u => {
        const msg = {
            title: "🆕 " + require(`${__hooks}/pinn-pushtext.js`).text("push.update.title", { version: info.version }),
            text: require(`${__hooks}/pinn-pushtext.js`).text("push.update.text", { installed: info.installed || "?" }),
            url: "/?system=update", tag: "update-" + info.version, notice: false,
        };
        let will = true;
        try { will = push.readSettings(u).updates !== false; } catch (e) { will = true; }
        if (will && text[u.id] !== info.version) {
            try { if (push.notifyUser(u.id, msg) > 0) pushes++; } catch (e) { console.log("[System] Update push failed: " + e.message); }
            text[u.id] = info.version;
            changed = true;
        }
        try {
            let local = msg;
            try { local = require(`${__hooks}/pinn-pushtext.js`).localize(u.id, msg); } catch (e) { local = msg; }
            if (notices.updateNotice(u.id, local)) cards++;
        } catch (e) { console.log("[System] Update notice for the bell not saved: " + e.message); }
    });
    if (changed) {
        try {
            $os.writeFile(F_UPDATE_NOTICE, JSON.stringify(text), 0o644);
            if (formerFile) $os.remove(F_UPDATE_NOTICE_FORMER);
        } catch (e) { console.log("[System] " + F_UPDATE_NOTICE + " not writable: " + e.message); }
    }
    return { newer: true, version: info.version, push: pushes, bell: cards };
}

module.exports = {
    updateNotices,
    autoRead, autoSet, autoDue, autoNext, autoCheck, autoClean, autoView,
    ensureSchema, setRights,
    status, shortStatus, rights, backup, restore, update, installedVersion, compareVersions, checkRelease,
    checkPrerelease, prereleaseInfo, prereleaseState, toFormer, FORMER_MORE,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    updateHinweise: module.exports.updateNotices,
    autoLesen: module.exports.autoRead,
    autoSetzen: module.exports.autoSet,
    autoFaellig: module.exports.autoDue,
    autoNaechste: module.exports.autoNext,
    autoPruefen: module.exports.autoCheck,
    autoBereinigen: module.exports.autoClean,
    autoAnsicht: module.exports.autoView,
    setzeRechte: module.exports.setRights,
    kurzStatus: module.exports.shortStatus,
    rechte: module.exports.rights,
    sichern: module.exports.backup,
    wiederherstellen: module.exports.restore,
    installierteVersion: module.exports.installedVersion,
    vergleiche: module.exports.compareVersions,
    releasePruefen: module.exports.checkRelease,
    vorabPruefen: module.exports.checkPrerelease,
    vorabInfo: module.exports.prereleaseInfo,
    vorabStand: module.exports.prereleaseState
});
