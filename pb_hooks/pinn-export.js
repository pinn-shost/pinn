// pb_hooks/pinn-export.js
// Data export: a complete family (or flat share) as a ZIP - data + documents.
// Not a *.pb.js file -> only pulled in via require() from export.pb.js.
//
// The server does not pack anything itself: it delivers the data collection by collection as JSON and every file
// individually. The ZIP is built by the app in the browser (pb_public/dataexport.js). This way the NAS gets
// neither intermediate files nor load from compressing, and the container "wartung" is not needed.
//
// Which collections? Automatically all own collections with a field "family" (relation or text)
// plus the record in "families" itself. If a new collection is added later, it is part of the export without
// any change here. Only things that are bound to this server or to devices
// or are secret are excluded (see EXCLUSION) - they would not work on another NAS anyway
// (encrypted with this server's key) or do not belong in a file.
//
// Permissions:
//   - Main admin: every family, complete (also private funds and "only for me" calendars) -
//     intended for moving to another NAS.
//   - Family admin: only the own family and only what they may see in the app, too. Funds of
//     which they are not a member (including bookings, receipts and documents of these funds) and
//     "only for me" calendars of other profiles stay out. The app shows how much is missing.
//   - Everyone else: no export.
//
// Never in the export: passwords (not even as a checksum), sign-in keys, dashboard PINs,
// credentials for iCloud/Google/Home Assistant, signed-in devices, push subscriptions, error log.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
// Name and version of the format (written into pinn-export.json by the app, pb_public/dataexport.js)
// 2: collections and fields with English names (pinn. 2.0.0, stage D)
// 3: format "pinn-family-export" (until then "pinn-familien-export"), description pinn-export.json with English keys,
//    folders data/ and files/ in the ZIP (until then daten/ and dateien/) – pinn. 2.0.0, stage F2c
const FORMAT = "pinn-family-export";
const FORMAT_VERSION = 3;

// Collections that are never exported
const EXCLUSION = {
    apple_credentials: "credentials",        // iCloud credentials (encrypted with this server's key)
    google_credentials: "credentials",       // Google sign-ins
    google_client: "credentials",         // OAuth data of the server
    calendar_accounts: "credentials",       // Calendar accounts per profile (credentials)
    sessions: "device",             // signed-in devices
    push_subscriptions: "device",             // push subscriptions of the devices
    push_messages: "device",      // delivered push texts
    dashboard_devices: "device",     // enabled dashboard devices
    error_log: "server",             // error log
    notices: "server",              // bell - short-lived messages
    trash: "server",                  // deleted entries, kept for 30 days
    invites: "server",                // open invitations
    quotes: "server",                 // price cache (applies to all families, reloads itself)
};

// Fields that are never exported (in addition to password and tokenKey of every profile collection)
const FIELD_EXCLUSION = {
    profiles: ["dashboard_pin", "system_rights", "two_factor"],
    smarthome_credentials: ["token", "ha"],
};

// order in the export (the rest alphabetically after it)
const FIRST_COLLECTIONS = ["families", "profiles", "family_areas", "family_data"];

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function hasField(col, name) {
    try { return !!col.fields.getByName(name); } catch (e) { return false; }
}
function str(v) { return v === null || v === undefined ? "" : String(v); }
function isId(v) { return /^[A-Za-z0-9_-]{1,40}$/.test(str(v)); }
function error(status, text, code) {
    const e = new Error(text);
    e.pinnStatus = status;
    e.pinnCode = code || "error";
    return e;
}
function user() { return require(`${__hooks}/pinn-users.js`); }

// fields of a collection: [{ name, type, hidden }]
function fieldInfos(col) {
    const out = [];
    const add = (f) => {
        if (!f) return;
        let n = "", type = "", hidden = false;
        try { n = str(f.getName()); } catch (e) { try { n = str(f.name); } catch (e2) { n = ""; } }
        if (!n) return;
        try { type = str(f.typee()); } catch (e) { try { type = str(f.typee); } catch (e2) { type = ""; } }
        try { hidden = !!f.getHidden(); } catch (e) { try { hidden = !!f.hidden; } catch (e2) { hidden = false; } }
        out.push({ name: n, type: type, hidden: hidden });
    };
    let names = null;
    try { names = col.fields.fieldNames(); } catch (e) { names = null; }
    if (names && names.length !== undefined) {
        for (let i = 0; i < names.length; i++) {
            let f = null;
            try { f = col.fields.getByName(str(names[i])); } catch (e) { f = null; }
            add(f);
        }
        if (out.length) return out;
    }
    try {
        const list = col.fields;
        for (let i = 0; i < list.length; i++) add(list[i]);
    } catch (e) { /* nothing */ }
    return out;
}

// ---------------------------------------------------------------------------------------------
// Which collections belong to the family?
// ---------------------------------------------------------------------------------------------
function collections() {
    let cols = [];
    try { cols = $app.findAllCollections(); } catch (e) { cols = []; }
    const out = [];
    for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!c) continue;
        let name = "", system = false, type = "";
        try { name = str(c.name); system = !!c.system; type = str(c.type); } catch (e) { continue; }
        if (!name || system || type === "view") continue;
        if (name.charAt(0) === "_" || name.indexOf("pinn_tmp_") === 0) continue;
        if (EXCLUSION[name]) continue;
        if (name === user().FAMILIES) { out.push({ name: name, field: "id" }); continue; }
        if (!hasField(c, "family")) continue;
        out.push({ name: name, field: "family" });
    }
    out.sort((a, b) => {
        const ia = FIRST_COLLECTIONS.indexOf(a.name), ib = FIRST_COLLECTIONS.indexOf(b.name);
        if (ia !== ib) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
        return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    return out;
}
function collectionInfo(name) {
    return collections().find(s => s.name === name) || null;
}

// ---------------------------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------------------------
// -> { family, name, complete, user, families (main admin only) }
function access(e, wish) {
    const b = user();
    if (!b.isAdmin(e)) throw error(403, srvMsg("srv.exportAdminsOnly"), "admin");
    wish = str(wish).trim();
    if (b.isMainAdmin(e)) {
        let fams = [];
        try { fams = $app.findRecordsByFilter(b.FAMILIES, "id != ''", "name", 0, 0); } catch (err) { fams = []; }
        const list = fams.map(f => ({ id: f.id, name: f.getString("name") }));
        if (!list.length) throw error(404, srvMsg("srv.noFamilyOnServer"), "none");
        let f = wish ? list.find(x => x.id === wish) : list[0];
        if (!f) throw error(404, srvMsg("srv.familyGone"), "family");
        return { family: f.id, name: f.name, complete: true, user: e.auth, families: list };
    }
    const own = b.familyOf(e);
    if (!own) throw error(403, srvMsg("srv.profileNoFamily"), "family");
    if (wish && wish !== own) throw error(403, srvMsg("srv.exportOwnFamilyOnly"), "family");
    let name = "";
    try { name = $app.findRecordById(b.FAMILIES, own).getString("name"); } catch (err) { name = ""; }
    return { family: own, name: name, complete: false, user: e.auth, families: null };
}

// What a family admin may not see: { funds: {id:1}, calendars: {id:1}, count: {funds, calendars} }
function lock(z) {
    const s = { funds: {}, calendars: {}, count: { funds: 0, calendars: 0 } };
    if (z.complete) return s;
    try {
        if (findCol("funds")) {
            const k = require(`${__hooks}/pinn-funds.js`);
            k.metaList(z.family).forEach(m => {
                if (!k.isMember(m, z.user)) { s.funds[m.id] = 1; s.count.funds++; }
            });
        }
    } catch (err) { console.log("[Export] Funds could not be checked: " + err.message); }
    try {
        if (findCol("calendars")) {
            $app.findRecordsByFilter("calendars", "family = {:f} && shared = false && owner != {:u} && members !~ {:m}", "", 0, 0,
                { f: z.family, u: z.user.id, m: "|" + z.user.id + "|" }).forEach(r => { s.calendars[r.id] = 1; s.count.calendars++; });
        }
    } catch (err) { console.log("[Export] Calendars could not be checked: " + err.message); }
    return s;
}
function allowed(name, rec, sp) {
    if (name === "funds") return !sp.funds[rec.id];
    if (name === "calendars") return !sp.calendars[rec.id];
    if (name === "calendar_events") return !sp.calendars[rec.getString("calendar")];
    let fund = "";
    try { fund = rec.getString("fund"); } catch (e) { fund = ""; }
    if (fund && sp.funds[fund]) return false;
    return true;
}

// ---------------------------------------------------------------------------------------------
// Reading records
// ---------------------------------------------------------------------------------------------
function records(info, family) {
    const filter = info.field === "id" ? "id = {:f}" : "family = {:f}";
    try { return $app.findRecordsByFilter(info.name, filter, "", 0, 0, { f: family }); } catch (e) { return []; }
}

// A record as a plain object - without passwords, keys and locked fields,
// but with the remaining hidden fields (e.g. personal design settings).
function asObject(rec, infos, lockFields) {
    const gone = lockFields.concat(["password", "tokenKey"]);
    infos.forEach(f => { if (f.type === "password") gone.push(f.name); });
    const show = infos.filter(f => f.hidden && gone.indexOf(f.name) < 0).map(f => f.name);
    try { rec.ignoreEmailVisibility(true); } catch (e) { /* not a profile collection */ }
    if (show.length) { try { rec.unhide.apply(rec, show); } catch (e) { /* older version */ } }
    let obj = null;
    try { obj = JSON.parse(JSON.stringify(rec)); } catch (e) { obj = null; }
    if (!obj || typeof obj !== "object") {
        obj = { id: rec.id };
        infos.forEach(f => {
            if (gone.indexOf(f.name) >= 0) return;
            try { obj[f.name] = rec.get(f.name); } catch (e2) { /* ignore */ }
        });
    }
    gone.forEach(n => { delete obj[n]; });
    delete obj.expand;
    return obj;
}

// file names of a record: [{ field, name }]
function filesFrom(obj, infos) {
    const out = [];
    infos.forEach(f => {
        if (f.type !== "file") return;
        const v = obj[f.name];
        const list = Array.isArray(v) ? v : (v ? [v] : []);
        list.forEach(n => { if (typeof n === "string" && n) out.push({ field: f.name, name: n }); });
    });
    return out;
}
function fileSize(rec, name) {
    let fsys = null;
    try {
        fsys = $app.newFilesystem();
        const a = fsys.attributes(rec.baseFilesPath() + "/" + name);
        return Number(a.size) || 0;
    } catch (e) {
        return 0;
    } finally {
        try { if (fsys) fsys.close(); } catch (e) { /* ignore */ }
    }
}

// ---------------------------------------------------------------------------------------------
// Route contents
// ---------------------------------------------------------------------------------------------
function version() {
    try { return require(`${__hooks}/pinn-system.js`).installedVersion(); } catch (e) { return ""; }
}
// 'family' | 'shared_flat' (English since 2.0.0); the former values 'familie' | 'wg' through a former address
function livingType(e, family) {
    let v = "family";
    try { v = require(`${__hooks}/pinn-pushtext.js`).livingTypeOf(family); } catch (err) { v = "family"; }
    return require(`${__hooks}/pinn-routes.js`).value(e, "housing", v);
}

// Overview: what is in the export?
function overview(e, wish) {
    const z = access(e, wish);
    const sp = lock(z);
    const list = [];
    let files = 0, bytes = 0, skipped = 0;
    collections().forEach(info => {
        const col = findCol(info.name);
        if (!col) return;
        const infos = fieldInfos(col);
        const withFiles = infos.some(f => f.type === "file");
        const recs = records(info, z.family);
        let n = 0, d = 0;
        recs.forEach(r => {
            if (!z.complete && !allowed(info.name, r, sp)) { skipped++; return; }
            n++;
            if (!withFiles) return;
            infos.forEach(f => {
                if (f.type !== "file") return;
                let v = null;
                try { v = r.get(f.name); } catch (err) { v = null; }
                const names = Array.isArray(v) ? v : (v ? [String(v)] : []);
                names.forEach(nm => { if (nm) { d++; bytes += fileSize(r, String(nm)); } });
            });
        });
        if (n) list.push({ name: info.name, count: n, files: d });
        files += d;
    });
    return {
        format: FORMAT, formatVersion: FORMAT_VERSION, version: version(),
        family: { id: z.family, name: z.name, housing: livingType(e, z.family) },
        families: z.familys,
        complete: z.complete,
        collections: list,
        files: files,
        bytes: bytes,
        omitted: { records: skipped, funds: sp.count.funds, calendars: sp.count.calendars },
        notIncluded: Object.keys(EXCLUSION),
        exportedBy: e.auth.getString("username"),
    };
}

// One collection: { name, records, files: [{ record, field, name, size }] }
function collection(e, wish, name) {
    const z = access(e, wish);
    const info = collectionInfo(str(name));
    if (!info) throw error(404, srvMsg("srv.collectionNotInExport"), "collection");
    const col = findCol(info.name);
    if (!col) throw error(404, srvMsg("srv.collectionGone"), "collection");
    const sp = lock(z);
    const infos = fieldInfos(col);
    const lockFields = FIELD_EXCLUSION[info.name] || [];
    const recs = records(info, z.family);
    const out = { name: info.name, records: [], files: [] };
    recs.forEach(r => {
        if (!z.complete && !allowed(info.name, r, sp)) return;
        const obj = asObject(r, infos, lockFields);
        out.records.push(obj);
        filesFrom(obj, infos).forEach(d => {
            out.files.push({ record: r.id, field: d.field, name: d.name, size: fileSize(r, d.name) });
        });
    });
    return out;
}

// Deliver a file (after checking whether it belongs to the family and is released)
const MIME = {
    pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
    heic: "image/heic", heif: "image/heif", svg: "image/svg+xml", txt: "text/plain", csv: "text/csv", json: "application/json",
};
function file(e, wish, name, record, fileName) {
    const z = access(e, wish);
    const info = collectionInfo(str(name));
    if (!info) throw error(404, srvMsg("srv.collectionNotInExport"), "collection");
    if (!isId(record)) throw error(400, srvMsg("srv.invalidRecord"), "record");
    fileName = str(fileName);
    if (!fileName || fileName.indexOf("/") >= 0 || fileName.indexOf("\\") >= 0 || fileName.indexOf("..") >= 0) {
        throw error(400, srvMsg("srv.invalidFileName"), "file");
    }
    let rec = null;
    try { rec = $app.findRecordById(info.name, record); } catch (err) { rec = null; }
    if (!rec) throw error(404, srvMsg("srv.entryGone"), "missing");
    const fam = info.field === "id" ? rec.id : rec.getString("family");
    if (fam !== z.family) throw error(403, srvMsg("srv.fileNotThisFamily"), "family");
    if (!z.complete && !allowed(info.name, rec, lock(z))) throw error(403, srvMsg("srv.fileNoAccess"), "private");
    const infos = fieldInfos(rec.collection());
    let found = false;
    infos.forEach(f => {
        if (f.type !== "file" || found) return;
        let v = null;
        try { v = rec.get(f.name); } catch (err) { v = null; }
        const names = Array.isArray(v) ? v.map(String) : (v ? [String(v)] : []);
        if (names.indexOf(fileName) >= 0) found = true;
    });
    if (!found) throw error(404, srvMsg("srv.fileGone"), "missing");

    const key = rec.baseFilesPath() + "/" + fileName;
    let fsys = null;
    try {
        fsys = $app.newFilesystem();
        fsys.serve(e.response, e.request, key, fileName);
        return true;
    } catch (err) {
        console.log("[Export] File not readable through the file system (" + err.message + ") – reading directly.");
    } finally {
        try { if (fsys) fsys.close(); } catch (err) { /* ignore */ }
    }
    // Fallback: PocketBase's local storage
    let bytes = null;
    try { bytes = $os.readFile("/pb_data/storage/" + key); } catch (err) { bytes = null; }
    if (!bytes) throw error(404, srvMsg("srv.fileMissingNas"), "missing");
    const ext = (fileName.split(".").pop() || "").toLowerCase();
    return e.blob(200, MIME[ext] || "application/octet-stream", bytes);
}

module.exports = { FORMAT, FORMAT_VERSION, overview, collection, file, collections };

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    uebersicht: module.exports.overview,
    sammlung: module.exports.collection,
    datei: module.exports.file,
    sammlungen: module.exports.collections
});
