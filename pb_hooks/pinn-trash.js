// pb_hooks/pinn-trash.js
// Not a *.pb.js -> not loaded as a hook automatically, only included via require().
//
// Trash (since 2.9.0): what a person deletes is kept for KEEP_DAYS days and can be brought back.
//
// Where the entries come from:
//   - records of their own (tasks, events, bookings, documents, receipts): the delete route calls keepRecord() /
//     keepEvent() right before it deletes the record
//   - entries inside the family areas and the funds (lists, pantry, board, contracts …): the app sends the IDs a person
//     deleted by hand along with the save ("deleted"); keepFromData() compares the state before and after and only keeps
//     entries that are really gone. Whatever pinn. tidies up on its own never lands here.
//   - recipes have their own bin inside the recipes area (js/recipeactions.js); the app shows both in one list.
//
// Who sees what: everybody what they deleted themselves; family admins also what others deleted, except private entries
// (private lists, calendars, documents …), secrets (a gift for the admin) and funds they are not a member of.
// Guests, kids' page profiles and members with the child lock have no trash.
//
// Collection "trash" (locked, only reachable through trash.pb.js):
//   family, profile (who deleted), name (their profile name), kind, title, source (collection, "area:<name>" or "fund:<id>"),
//   ref (ID of the entry), data (JSON), files (copies of the files), private, hidden_from ("|member|"), deleted_at (ms)

function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL = "trash";
const KEEP_DAYS = 30;
const DAY_MS = 86400000;
const DATA_MAX = 4 * 1024 * 1024;   // one entry
const FAMILY_MAX = 1000;            // entries per family, the oldest go first
const MAX_DEPTH = 7;
// Keys of the areas that are no entries of a person (memories, settings) or have their own bin
const SKIP_KEYS = { recipes: 1, recipeTrash: 1, recipeFavorites: 1, shoppingHistory: 1, shoppingPrices: 1, shoppingReceipts: 1,
    shoppingReceiptRules: 1, shoppingTransferred: 1, members: 1 };

function findCol(name) { try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; } }
function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function parse(raw, or) { try { const v = JSON.parse(raw || ""); return v === null ? or : v; } catch (e) { return or; } }
function text(v, max) { return String(v === undefined || v === null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max); }
function users() { return require(`${__hooks}/pinn-users.js`); }

function ensureSchema() {
    if (findCol(COL)) return true;
    const fam = findCol("families");
    if (!fam) return true; // set up at the next start
    $app.save(new Collection({
        type: "base",
        name: COL,
        fields: [
            { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
            { name: "profile", type: "text", max: 30 },
            { name: "name", type: "text", max: 100 },
            { name: "kind", type: "text", max: 40 },
            { name: "title", type: "text", max: 300 },
            { name: "source", type: "text", max: 80 },
            { name: "ref", type: "text", max: 200 },
            { name: "data", type: "json", maxSize: DATA_MAX + 100000 },
            { name: "files", type: "file", maxSelect: 20, maxSize: 26214400, protected: true },
            { name: "private", type: "bool" },
            { name: "hidden_from", type: "text", max: 2000 },
            { name: "deleted_at", type: "number" },
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        ],
        indexes: ["CREATE INDEX `idx_trash_family` ON `" + COL + "` (`family`, `deleted_at`)"],
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    }));
    console.log("[Trash] Collection \"" + COL + "\" created.");
    return true;
}

// ---------------------------------------------------------------------------------------------
// Rights
// ---------------------------------------------------------------------------------------------
function memberOf(user) {
    const id = user.getString("member");
    if (!id) return null;
    const data = users().loadFamilyDataFor(user.getString("family")) || {};
    return (data.members || []).find(m => m && m.id === id) || null;
}
// Profiles without a trash: guests, the main admin (no family), kids' page only, child lock
function allowed(user) {
    if (!user || !user.getString("family")) return false;
    const role = user.getString("role");
    if (role !== "admin" && role !== "member") return false;
    try { if (require(`${__hooks}/pinn-kidsguard.js`).isKidsOnly(user)) return false; } catch (e) { /* ignore */ }
    if (role === "admin") return true;
    const m = memberOf(user);
    return !(m && m.childLock);
}
function mayFund(user, fundId) {
    if (!fundId) return true;
    try { return require(`${__hooks}/pinn-funds.js`).access(user).ids.indexOf(fundId) >= 0; } catch (e) { return false; }
}
function maySee(user, rec) {
    if (rec.getString("family") !== user.getString("family")) return false;
    const src = rec.getString("source");
    const d = src.indexOf("fund:") === 0 ? src.slice(5) : (rec.getString("kind") === "expense" || rec.getString("kind") === "receipt" || rec.getString("kind") === "document")
        ? String((parse(rec.getString("data"), {}).fields || {}).fund || "") : "";
    if (!mayFund(user, d)) return false;
    if (rec.getString("profile") === user.id) return true;
    if (user.getString("role") !== "admin" || rec.getBool("private")) return false;
    const me = user.getString("member");
    return !(me && rec.getString("hidden_from").indexOf("|" + me + "|") >= 0);
}

// ---------------------------------------------------------------------------------------------
// Keeping
// ---------------------------------------------------------------------------------------------
// entry: { kind, title, source, ref, data, files?: [paths], private?, hiddenFrom?: [member IDs] }
// Never throws: a full disk must not keep anybody from deleting.
function keep(user, entry) {
    try {
        if (!user || !user.getString("family")) return null;
        const col = findCol(COL);
        if (!col) return null;
        if (JSON.stringify(entry.data || {}).length > DATA_MAX) return null;
        const family = user.getString("family");
        // the same entry deleted, brought back and deleted again: only the newest state
        $app.findRecordsByFilter(COL, "family = {:f} && ref = {:r} && source = {:s}", "", 20, 0, { f: family, r: String(entry.ref || ""), s: String(entry.source || "") })
            .forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } });
        const rec = new Record(col);
        rec.set("family", family);
        rec.set("profile", user.id);
        rec.set("name", user.getString("username"));
        rec.set("kind", entry.kind);
        rec.set("title", text(entry.title, 300));
        rec.set("source", entry.source || "");
        rec.set("ref", String(entry.ref || "").slice(0, 200));
        rec.set("data", entry.data || {});
        rec.set("private", !!entry.private);
        const hide = (entry.hiddenFrom || []).filter(Boolean);
        rec.set("hidden_from", hide.length ? "|" + hide.join("|") + "|" : "");
        rec.set("deleted_at", Date.now());
        if (entry.files && entry.files.length) rec.set("files", entry.files.map(p => $filesystem.fileFromPath(p)));
        $app.save(rec);
        return rec;
    } catch (err) {
        console.log("[Trash] Not kept: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).warning("trash", "An entry could not be put into the trash: " + err.message, { user: user && user.id }); } catch (e) { /* ignore */ }
        return null;
    }
}
function filePaths(rec, field) {
    let names = [];
    try { names = rec.getStringSlice(field) || []; } catch (e) { names = []; }
    const out = [];
    for (let i = 0; i < names.length; i++) if (names[i]) out.push($app.dataDir() + "/storage/" + rec.baseFilesPath() + "/" + names[i]);
    return out;
}
function fieldsOf(rec) {
    const f = parse(JSON.stringify(rec.fieldsData()), {});
    // JSON fields arrive as a list of bytes here, so their text is read instead
    Object.keys(f).forEach(k => {
        let type = "";
        try { type = rec.collection().fields.getByName(k).type(); } catch (e) { type = ""; }
        if (type === "json") f[k] = parse(rec.getString(k), null);
    });
    ["created", "updated", "collectionId", "collectionName"].forEach(k => { delete f[k]; });
    return f;
}
// A record right before it is deleted. opts: { kind, title, fileField?, private?, extra? }
function keepRecord(user, rec, opts) {
    try {
        return keep(user, {
            kind: opts.kind, title: opts.title, source: rec.collection().name, ref: rec.id,
            data: { fields: fieldsOf(rec), fileField: opts.fileField || "", extra: opts.extra || null },
            files: opts.fileField ? filePaths(rec, opts.fileField) : [],
            private: !!opts.private,
        });
    } catch (err) { console.log("[Trash] Record not kept: " + err.message); return null; }
}
// info: { href, ics, calendarName, title, local?: { calendar, uid }, private? }. Without the iCal text nothing can be kept.
function keepEvent(user, info) {
    const ics = String(info.ics || "");
    if (!ics || ics.length > 300000) return null;
    let title = String(info.title || "");
    if (!title) {
        const m = /\nSUMMARY[^:\n]*:([^\r\n]*)/.exec(ics);
        title = m ? m[1].replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1") : "";
    }
    return keep(user, {
        kind: "event", title: title, source: "calendar", ref: info.href,
        data: { ics: ics, calendarName: String(info.calendarName || "").slice(0, 200), local: info.local || null },
        private: !!info.private,
    });
}

// ---------- entries inside JSON data ----------
function idOf(x) { return isObj(x) && x.id !== undefined && x.id !== null && x.id !== "" ? String(x.id) : ""; }
// Entries of "before" that are gone in "after" and whose ID a person deleted: [{ path, index, item, parents }]
// path: keys as they are, entries of a list as "#<id>"
function removedEntries(before, after, ids) {
    const want = {};
    (Array.isArray(ids) ? ids : []).slice(0, 500).forEach(i => { want[String(i)] = true; });
    const out = [];
    const walk = (a, b, path, parents, depth) => {
        if (depth > MAX_DEPTH) return;
        if (Array.isArray(a)) {
            const now = {};
            (Array.isArray(b) ? b : []).forEach(x => { const id = idOf(x); if (id) now[id] = x; });
            a.forEach((x, i) => {
                const id = idOf(x);
                if (!id) return;
                if (now[id]) walk(x, now[id], path.concat("#" + id), parents.concat([x]), depth + 1);
                else if (want[id]) out.push({ path: path, index: i, item: x, parents: parents });
            });
        } else if (isObj(a) && isObj(b)) {
            Object.keys(a).forEach(k => {
                if (!parents.length && !path.length && SKIP_KEYS[k]) return;
                if (a[k] && typeof a[k] === "object") walk(a[k], b[k], path.concat(k), parents, depth + 1);
            });
        }
    };
    walk(before || {}, after || {}, [], [], 0);
    return out;
}
function titleOf(x) {
    const keys = ["title", "name", "text", "thing", "question", "label", "subject", "note"];
    for (let i = 0; i < keys.length; i++) if (typeof x[keys[i]] === "string" && x[keys[i]].trim()) return x[keys[i]];
    return "";
}
// Who must not see it: private lists/loans, notes to single people, gifts for a member
function secrecy(hit) {
    const chain = hit.parents.concat([hit.item]);
    const priv = chain.some(x => !!(x.privateTo || x.priv || x.private || x.onlyMe))
        || (hit.path[0] === "pinboard" && chain.some(x => (Array.isArray(x.to) && x.to.length) || (typeof x.to === "string" && x.to)));
    const hide = [];
    const add = (id) => { if (id && hide.indexOf(String(id)) < 0) hide.push(String(id)); };
    if (chain.some(x => x.type === "gift")) chain.forEach(x => {
        add(x.memberId);
        (Array.isArray(x.items) ? x.items : []).forEach(i => add(i && i.memberId));
    });
    // wish lists: who reserved something stays secret for the person who wishes
    if (chain.some(x => x.type === "wish")) chain.forEach(x => { if (x.type === "wish") add(x.memberId); });
    chain.forEach(x => (Array.isArray(x.hiddenFrom) ? x.hiddenFrom : []).forEach(add));
    return { private: priv, hiddenFrom: hide };
}
function keepFromData(user, source, before, after, ids) {
    if (!Array.isArray(ids) || !ids.length || !before || !after) return 0;
    let n = 0;
    removedEntries(before, after, ids).slice(0, 100).forEach(hit => {
        const s = secrecy(hit);
        const parent = hit.parents.length ? titleOf(hit.parents[hit.parents.length - 1]) : "";
        // the kind is the list the entry was in: "familyLists", "pantryItems", "contracts" … or "familyLists.items"
        const kind = hit.path.filter(p => p.charAt(0) !== "#").join(".");
        if (keep(user, { kind: kind.slice(0, 40), title: titleOf(hit.item), source: source, ref: idOf(hit.item),
            data: { path: hit.path, index: hit.index, item: hit.item, parent: text(parent, 100) }, private: s.private, hiddenFrom: s.hiddenFrom })) n++;
    });
    return n;
}
// -> list at the path or null (the list/room … the entry belonged to is gone as well)
function listAt(data, path) {
    let at = data;
    for (let i = 0; i < path.length; i++) {
        const p = String(path[i]);
        if (p.charAt(0) === "#") {
            if (!Array.isArray(at)) return null;
            at = at.find(x => idOf(x) === p.slice(1));
            if (!at) return null;
        } else {
            if (!isObj(at) || p === "__proto__" || p === "constructor") return null;
            if (at[p] === undefined || at[p] === null) { if (i < path.length - 1) return null; at[p] = []; }
            at = at[p];
        }
    }
    return Array.isArray(at) ? at : null;
}
function putBack(data, d) {
    const list = listAt(data, d.path || []);
    if (!list) throw new Error(srvMsg("srv.trashParentGone", { name: d.parent || "–" }));
    if (list.some(x => idOf(x) === idOf(d.item))) return false; // somebody already brought it back
    list.splice(Math.min(Math.max(0, d.index || 0), list.length), 0, d.item);
    return true;
}

// ---------------------------------------------------------------------------------------------
// Trash of a profile
// ---------------------------------------------------------------------------------------------
function purge(familyId) {
    const cut = Date.now() - KEEP_DAYS * DAY_MS;
    let recs = [];
    try {
        recs = familyId ? $app.findRecordsByFilter(COL, "family = {:f} && deleted_at < {:c}", "", 500, 0, { f: familyId, c: cut })
            : $app.findRecordsByFilter(COL, "deleted_at < {:c}", "", 500, 0, { c: cut });
        if (familyId) recs = Array.from(recs).concat(Array.from($app.findRecordsByFilter(COL, "family = {:f}", "-deleted_at", 200, FAMILY_MAX, { f: familyId })));
    } catch (e) { return 0; }
    let n = 0;
    recs.forEach(r => { try { $app.delete(r); n++; } catch (e) { /* next time */ } });
    return n;
}
function list(user) {
    if (!allowed(user)) return { entries: [], days: KEEP_DAYS, allowed: false };
    const family = user.getString("family");
    purge(family);
    const areas = require(`${__hooks}/pinn-areas.js`);
    const cache = {};
    const back = (rec) => {   // already there again (undo after the save, or somebody restored it)
        const src = rec.getString("source");
        const d = parse(rec.getString("data"), {});
        if (src.indexOf("area:") === 0) {
            if (!cache[src]) cache[src] = areas.readMany(family, [src.slice(5)]);
            const l = listAt(cache[src], (d.path || []).slice());
            return !!l && l.some(x => idOf(x) === rec.getString("ref"));
        }
        if (d.fields) { try { return !!$app.findRecordById(src, rec.getString("ref")); } catch (e) { return false; } }
        return false;
    };
    const out = [];
    $app.findRecordsByFilter(COL, "family = {:f}", "-deleted_at", FAMILY_MAX, 0, { f: family }).forEach(rec => {
        if (!maySee(user, rec)) return;
        if (back(rec)) { try { $app.delete(rec); } catch (e) { /* ignore */ } return; }
        const d = parse(rec.getString("data"), {});
        out.push({
            id: rec.id, kind: rec.getString("kind"), title: rec.getString("title"), source: rec.getString("source").split(":")[0],
            by: rec.getString("name"), mine: rec.getString("profile") === user.id, at: rec.getInt("deleted_at"),
            files: (rec.getStringSlice("files") || []).length, parent: d.parent || "",
        });
    });
    return { entries: out, days: KEEP_DAYS, allowed: true };
}
function own(user, id) {
    if (!allowed(user)) throw new Error(srvMsg("srv.trashNoAccess"));
    let rec = null;
    try { rec = $app.findRecordById(COL, String(id || "")); } catch (e) { rec = null; }
    if (!rec || !maySee(user, rec)) throw new Error(srvMsg("srv.trashGone"));
    return rec;
}
// -> { success, kind, source, event? } – event: the app writes it into the calendar (iCloud, Google …) like a new one
function restore(e, id) {
    const user = e.auth;
    const rec = own(user, id);
    const family = user.getString("family");
    const src = rec.getString("source"), kind = rec.getString("kind");
    const d = parse(rec.getString("data"), {});
    const out = { success: true, kind: kind, source: src.split(":")[0], area: "" };
    if (src === "calendar") {
        const l = d.local;
        const cals = require(`${__hooks}/pinn-calendars.js`);
        if (l && cals.restoreLocal(e, l.calendar, l.uid, d.ics)) { /* written back as it was */ }
        else out.event = { ics: d.ics, calendarName: d.calendarName || "" };
    } else if (src.indexOf("area:") === 0) {
        const areas = require(`${__hooks}/pinn-areas.js`);
        out.area = src.slice(5);
        areas.updateArea(family, out.area, (data) => putBack(data, d));
    } else if (src.indexOf("fund:") === 0) {
        require(`${__hooks}/pinn-funds.js`).changeData(user, src.slice(5), (data) => putBack(data, d));
    } else {
        const col = findCol(src);
        if (!col || !d.fields) throw new Error(srvMsg("srv.trashGone"));
        let there = null;
        try { there = $app.findRecordById(src, rec.getString("ref")); } catch (err) { there = null; }
        if (!there) {
            const r = new Record(col);
            Object.keys(d.fields).forEach(k => { if (k !== d.fileField) r.set(k, d.fields[k]); });
            r.set("id", rec.getString("ref"));
            r.set("family", family);
            if (d.fileField) {
                const files = filePaths(rec, "files").map(p => $filesystem.fileFromPath(p));
                if (files.length) r.set(d.fileField, files.length === 1 ? files[0] : files);
            }
            $app.save(r);
            if (src === "tasks" && d.extra) require(`${__hooks}/pinn-tasks.js`).restoreExtra(family, r.id, d.extra);
        }
    }
    $app.delete(rec);
    return out;
}
function remove(user, id) { $app.delete(own(user, id)); return { success: true }; }
// Empties what the profile sees; mine = only the own entries
function empty(user, mine) {
    if (!allowed(user)) throw new Error(srvMsg("srv.trashNoAccess"));
    let n = 0;
    $app.findRecordsByFilter(COL, "family = {:f}", "", FAMILY_MAX, 0, { f: user.getString("family") }).forEach(rec => {
        if (!maySee(user, rec) || (mine && rec.getString("profile") !== user.id)) return;
        try { $app.delete(rec); n++; } catch (e) { /* ignore */ }
    });
    return { success: true, removed: n };
}

module.exports = { ensureSchema, keep, keepRecord, keepEvent, keepFromData, removedEntries, putBack, secrecy, list, restore, remove, empty, purge, COL, KEEP_DAYS };
