// pb_hooks/pinn-datafiles.js
// File names in pb_data (since 2.0.0, stage F2c3).
//
// Until 2.0.0 the files pinn. keeps next to the database had German names (pinn_zeit.json, pinn_ausblick.json,
// pinn_schluessel.txt …). They are English now. Every former file is taken over exactly once:
//   - read:  the new file; if it does not exist yet, the former one (its content converted to the new keys);
//   - write: always the new file;
//   - the former file is deleted once the new one has been written - except key files (opts.keep: the Apple
//     key and the backup of the push key stay as a spare copy).
// adoptAll() runs once on start (schema.pb.js) and moves every former file and folder it finds. The modules
// call read()/adopt() themselves as well, so the order of the start-up handlers does not matter.
//
// Usage in a module:
//   const DF = require(`${__hooks}/pinn-datafiles.js`);
//   const o = DF.readJson(FILE, FILE_FORMER);   // former content converted with CONVERT (below)
//   ... write FILE ...; DF.written(FILE, FILE_FORMER);
//
// The module needs nothing but $os (an update may replace other modules while PocketBase keeps running).

const DATA = "/pb_data/";

// Fixed files: [new name, former name, options]
const FILES = [
    ["pinn_push_delayed.json", "pinn_push_verzoegert.json"],
    ["pinn_push_sent.json", "pinn_push_gesendet.json"],
    ["pinn_push_window.json", "pinn_push_fenster.json"],
    ["pinn_push_vapid.backup.json", "pinn_push_vapid.sicherung.json", { keep: true, mode: 384 }],
    ["pinn_time.json", "pinn_zeit.json"],
    ["pinn_outlook.json", "pinn_ausblick.json"],
    ["pinn_packinglist.json", "pinn_packliste.json"],
    ["pinn_pantry_reminded.json", "pinn_vorrat_erinnert.json"],
    ["pinn_contracts_reminded.json", "pinn_vertraege_erinnert.json"],
    ["pinn_documents_reminded.json", "pinn_dokumente_erinnert.json"],
    ["pinn_family_birthday.json", "pinn_familie_geburtstag.json"],
    ["pinn_key.txt", "pinn_schluessel.txt", { keep: true, mode: 384 }],
];
// Folders: [new name, former name]
const DIRS = [
    ["pinn_tiles", "pinn_kacheln"],
    ["pinn_holidays", "pinn_ferien"],
    ["pinn_migration", "pinn_umzug"],
];
// Files with an ID in the name: [new prefix, former prefix, suffix]. Longer former prefixes first.
const PREFIXED = [
    ["pinn_birthdays_profile_", "pinn_geburtstage_u_", ".json"],
    ["pinn_birthdays_", "pinn_geburtstage_", ".json"],
    ["pinn_calendar_", "pinn_kalender_", ".ics"],
];

// Former keys inside the files -> English (applied whenever a former file is taken over)
function renamed(o, map) {
    if (!o || typeof o !== "object" || Array.isArray(o)) return o;
    const out = {};
    Object.keys(o).forEach(k => {
        const n = map[k] || k;
        if (!(n in out) || n === k) out[n] = o[k];
    });
    return out;
}
function eachValue(o, fn) {
    if (!o || typeof o !== "object" || Array.isArray(o)) return o;
    const out = {};
    Object.keys(o).forEach(k => { out[k] = fn(o[k]); });
    return out;
}
const KINDS = { woche: "week", monat: "month", jahr: "year" };
// Converter per new file name (or per prefix of the files with an ID in the name)
const CONVERT = {
    // { benutzer: { <profile>: { zone, wechsel, bis, gesetzt } } }
    "pinn_time.json": o => {
        const r = renamed(o, { benutzer: "profiles" });
        r.profiles = eachValue(r.profiles, row => renamed(row, { wechsel: "transitions", bis: "until", gesetzt: "set" }));
        return r;
    },
    // { gesendet, versendet: { woche, monat, jahr }, nutzer: { <profile>: { woche, pushWoche … } }, zaehler, zaehlerSeit }
    "pinn_outlook.json": o => {
        const r = renamed(o, { gesendet: "sent", versendet: "delivered", nutzer: "profiles", zaehler: "counters", zaehlerSeit: "countersSince" });
        r.sent = renamed(r.sent, KINDS);
        r.delivered = renamed(r.delivered, KINDS);
        r.profiles = eachValue(r.profiles, row => renamed(row, Object.assign({ pushWoche: "pushWeek", pushMonat: "pushMonth", pushJahr: "pushYear" }, KINDS)));
        return r;
    },
    // { familien, gesendet }
    "pinn_packinglist.json": o => renamed(o, { familien: "families", gesendet: "sent" }),
    // { familien: { <key>: { stamp, liste, at } }, gesendet, gesehen }
    "pinn_family_birthday.json": o => {
        const r = renamed(o, { familien: "families", gesendet: "sent", gesehen: "seen" });
        r.families = eachValue(r.families, row => renamed(row, { liste: "list" }));
        return r;
    },
    // { stand, liste, fehler, versuch, konto, quellen } (family and profile files)
    "pinn_birthdays_": o => renamed(o, { stand: "updated", liste: "list", fehler: "error", versuch: "attempt", konto: "account", quellen: "sources" }),
};
CONVERT["pinn_birthdays_profile_"] = CONVERT["pinn_birthdays_"];
function converterFor(path) {
    const name = String(path).slice(DATA.length);
    if (CONVERT[name]) return CONVERT[name];
    const row = PREFIXED.find(p => name.indexOf(p[0]) === 0);
    return row ? CONVERT[row[0]] || null : null;
}

function exists(path) {
    try { $os.stat(path); return true; } catch (e) { return false; }
}
function remove(path) {
    try { $os.remove(path); return true; } catch (e) { return false; }
}
function readText(path) {
    const raw = $os.readFile(path);
    try {
        if (typeof toString === "function") {
            const t = toString(raw);
            if (typeof t === "string" && t.indexOf("[object") !== 0) return t;
        }
    } catch (e) { /* continue with the module variant */ }
    return require(`${__hooks}/calendar-sync.js`).bytesToText(raw);
}
function writeText(path, text, mode) {
    const tmp = path + ".new";
    $os.writeFile(tmp, text, mode || 420);
    $os.rename(tmp, path);
}
function full(name) {
    return String(name).indexOf("/") === 0 ? String(name) : DATA + name;
}
function optionsOf(path) {
    const name = String(path).slice(DATA.length);
    const row = FILES.find(f => f[0] === name);
    return (row && row[2]) || {};
}

// Takes the former file over once (JSON content converted with CONVERT, or opts.convertText(text) -> text).
// Returns true if it moved something.
function adopt(path, former, opts) {
    path = full(path);
    former = full(former);
    opts = Object.assign({}, optionsOf(path), opts || {});
    if (!former || exists(path) || !exists(former)) return false;
    if (opts.convertText === undefined) opts.convertText = jsonConverter(path);
    let text;
    try { text = readText(former); } catch (e) { return false; }
    if (typeof opts.convertText === "function") {
        try { text = opts.convertText(text); } catch (e) { return false; }
    }
    try { writeText(path, text, opts.mode); } catch (e) {
        console.log("[Data files] " + path + " could not be written: " + e.message);
        return false;
    }
    if (!opts.keep) remove(former);
    return true;
}

// JSON content: the new file, otherwise the former one (converted). The former file is taken over on the way.
function readJson(path, former, convert) {
    path = full(path);
    const conv = typeof convert === "function" ? convert : converterFor(path);
    try {
        const o = JSON.parse(readText(path));
        if (o && typeof o === "object") return o;
    } catch (e) { /* not there or not readable - try the former file */ }
    if (!former || exists(path)) return null;
    former = full(former);
    let o = null;
    try { o = JSON.parse(readText(former)); } catch (e) { o = null; }
    if (!o || typeof o !== "object") return null;
    if (conv) {
        try { o = conv(o) || o; } catch (e) { /* keep as read */ }
    }
    const opts = optionsOf(path);
    try {
        writeText(path, JSON.stringify(o), opts.mode);
        if (!opts.keep) remove(former);
    } catch (e) { /* read-only: the former file stays and is read again */ }
    return o;
}

// After writing the new file: remove a former file that is still there (not for key files)
function written(path, former) {
    path = full(path);
    if (!former || optionsOf(path).keep) return;
    former = full(former);
    if (exists(former) && exists(path)) remove(former);
}

// Converter of a JSON file as text -> text (for adopt)
function jsonConverter(path) {
    const conv = converterFor(full(path));
    if (!conv) return null;
    return text => JSON.stringify(conv(JSON.parse(text)) || {});
}

// Folder: renamed in one go (nothing has to be downloaded again). If both exist the former one is left alone.
function adoptDir(dir, former) {
    dir = full(dir);
    former = full(former);
    if (exists(dir) || !exists(former)) return false;
    try { $os.rename(former, dir); return true; } catch (e) {
        console.log("[Data files] " + former + " could not be renamed: " + e.message);
        return false;
    }
}

// Path of a file with an ID in the name; takes over the former file of that ID (opts like adopt)
function prefixed(newPrefix, id, opts) {
    const row = PREFIXED.find(p => p[0] === newPrefix);
    if (!row) return "";
    const path = DATA + newPrefix + id + row[2];
    adopt(path, DATA + row[1] + id + row[2], opts);
    return path;
}

// Once on start: every former file and folder in pb_data
function adoptAll() {
    const out = { files: 0, dirs: 0 };
    DIRS.forEach(d => { if (adoptDir(d[0], d[1])) out.dirs++; });
    FILES.forEach(f => {
        const path = DATA + f[0];
        if (adopt(path, DATA + f[1])) out.files++;
    });
    let names = [];
    try { names = $os.readDir("/pb_data").map(d => String(d.name())); } catch (e) { names = []; }
    names.forEach(name => {
        for (let i = 0; i < PREFIXED.length; i++) {
            const p = PREFIXED[i];
            if (name.indexOf(p[1]) !== 0 || name.slice(-p[2].length) !== p[2]) continue;
            const id = name.slice(p[1].length, name.length - p[2].length);
            if (!/^[a-z0-9]{15}$/.test(id)) break;   // e.g. pinn_geburtstage_u_<id> under the shorter prefix
            const path = DATA + p[0] + id + p[2];
            if (adopt(path, DATA + name)) out.files++;
            break;
        }
    });
    if (out.files || out.dirs) console.log("[Data files] Taken over with English names: " + out.files + " file(s), " + out.dirs + " folder(s).");
    return out;
}

module.exports = { DATA, FILES, DIRS, PREFIXED, exists, remove, readText, writeText, adopt, adoptDir, readJson, written, prefixed, adoptAll, converterFor };
