// pb_hooks/pinn-funds.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Funds: separate finance areas within a family (or flat share)
// ---------------------------------------------------------------------------------------------
// Each fund has its own finance data (budget, categories, recurring bookings, depots, pocket money,
// contracts, vehicles ...) and its own bookings (collection "ausgaben", field "kasse"). Whoever is not a member
// of a fund gets NOTHING from it - neither the data nor the bookings nor the receipts.
//
// Kinds (field "kind"; English values since 2.0.0 – a former route address gets the ones in brackets):
//   "shared" ("gemeinsam") - every newly created fund (e.g. household, flat-share, holiday, couple's or own
//                     fund). The members are chosen by whoever created it (owner); only for oneself =
//                     only the owner as a member. Members can leave it.
//   "family" ("familie")   - the family group (exactly one per family, creates itself, belongs
//                     automatically to all profiles except guests). Contracts that are not assigned to
//                     any fund end up here. It does not appear as a fund in Expenses and Savings.
//   "household" ("haushalt")  - (older state) the former household fund with the finance data from before the
//                     funds. Only exists if it actually contains data.
//   "private" ("privat")    - (older state) the former automatically created own fund. Is no longer
//                     created; empty ones are removed on start.
//
// New families have no fund: Finance → Expenses/Savings then only shows the hint to create a
// fund first.
//
// "split_costs" = expenses are split between the members (who paid, who owes
// whom) - the calculation is done by the app from the bookings (fields "paid_by" and "split").
//
// Fields of the collection "funds" (German names until 2.0.0 in brackets):
//   family (familie, relation), name, symbol (emoji), color (farbe), kind (art), members (mitglieder, JSON: profile IDs),
//   all_members (alle, bool), owner (besitzer, profile ID), split_costs (aufteilen, bool), data (daten, JSON: finance
//   data of the fund, as formerly "finance" in the family record), guests (gaeste, JSON: guests without a profile -
//   [{ id: 'gast-…', name, color, removed? }]), backup_day, created, updated
// In the server code a fund is the object of metaList(): { id, family, name, symbol, color, kind, members, all, owner,
// split, updated, created, backupDay, guests } (English since 2.0.0).
//
// Guests: people without a profile in the family (e.g. friends on holiday). They do not see the fund, but
// count like members when splitting - their ID is in "bezahlt_von" or "aufteilung" of the bookings.
// Removed guests are kept with removed: true so that old bookings keep their name.
// Access only via the routes in funds.pb.js (collection API locked).
//
// Migration: on the first start after the update, every family gets its household fund. The previous
// finance data (familien_daten → "finance") moves into it, all previous bookings and receipts are
// assigned to it, and "finance" is removed from the family record. Members: all profiles -
// so after the update everyone sees exactly what they saw before.
//
// Gentle on CPU and memory: for permissions only the small member list is read (never the
// finance data). The app sends along which state it already has - finance data only goes over the
// wire if it has changed.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const FUNDS = "funds";
const KINDS = ["household", "private", "shared", "family"];
const DATA_MAX = 8 * 1024 * 1024;
const COLORS_STANDARD = { household: "#2F4B41", private: "#7A5C8E", shared: "#B9842E", family: "#5B7B6F" };
const SYMBOL_STANDARD = { household: "🏠", private: "👤", shared: "👥", family: "👨‍👩‍👧" };
// Kind of a fund (stored values from before 2.0.0 are read as well)
function kindOf(v) {
    const k = require(`${__hooks}/pinn-former.js`).value("fundKind", String(v || ""));
    return KINDS.indexOf(k) >= 0 ? k : "shared";
}
// Names the server gives by default (English since 2.0.0; the app translates them – js/standardnames.js)
const FAMILY_NAME = "Family";
// Finance data with real content (only categories or the like do not count)
const CONTENT_LISTS = ["vehicles", "contracts", "recurring", "depots", "savingsGoals", "pocketMoney", "pocketLedger"];
function meaningful(fin) {
    if (!fin || typeof fin !== "object" || Array.isArray(fin)) return false;
    if (CONTENT_LISTS.some(k => Array.isArray(fin[k]) && fin[k].length > 0)) return true;
    return Number(fin.budget) > 0 || Number(fin.budgetAdjust || 0) !== 0;
}

function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function hasField(col, name) {
    try { return !!col.fields.getByName(name); } catch (e) { return false; }
}

// ---------------------------------------------------------------------------------------------
// Einrichtung
// ---------------------------------------------------------------------------------------------
const EXTRA_FIELDS = [
    { name: "backup", type: "json", maxSize: DATA_MAX },   // State before the first change of the day
    { name: "backup_day", type: "text", max: 10 },
    { name: "legacy", type: "json", maxSize: DATA_MAX },  // all rescued finance data from before the migration (is never deleted)
    { name: "legacy_level", type: "number" },             // Version of the merge with which the old data was imported
    { name: "guests", type: "json", maxSize: 20000 },         // Guests without a profile (only for splitting)
];
function makeField(def) {
    const tmp = new Collection({ type: "base", name: "pinn_tmp_" + def.name, fields: [def] });
    return tmp.fields.getByName(def.name);
}
function ensureSchema() {
    let col = findCol(FUNDS);
    if (col) {
        EXTRA_FIELDS.forEach(def => {
            col = findCol(FUNDS);
            if (hasField(col, def.name)) return;
            try { col.fields.add(makeField(def)); $app.save(col); console.log("[Funds] Field \"" + def.name + "\" added."); }
            catch (err) { console.log("[Funds] Field \"" + def.name + "\" could not be created: " + err.message); }
        });
        return true;
    }
    const fam = findCol("families");
    if (!fam) {
        console.log("[Funds] Collection \"familien\" is still missing - funds are set up at the next start.");
        return false;
    }
    try {
        $app.save(new Collection({
            type: "base",
            name: FUNDS,
            fields: [
                { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                { name: "name", type: "text", max: 60 },
                { name: "symbol", type: "text", max: 16 },
                { name: "color", type: "text", max: 9 },
                { name: "kind", type: "text", max: 20 },
                { name: "members", type: "json", maxSize: 20000 },
                { name: "all_members", type: "bool" },
                { name: "owner", type: "text", max: 30 },
                { name: "split_costs", type: "bool" },
                { name: "data", type: "json", maxSize: DATA_MAX },
                { name: "backup", type: "json", maxSize: DATA_MAX },
                { name: "backup_day", type: "text", max: 10 },
                { name: "legacy", type: "json", maxSize: DATA_MAX },
                { name: "legacy_level", type: "number" },
                { name: "guests", type: "json", maxSize: 20000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: [
                "CREATE INDEX `idx_funds_family` ON `" + FUNDS + "` (`family`)",
            ],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Funds] Collection \"" + FUNDS + "\" created.");
        return true;
    } catch (err) {
        console.log("[Funds] Could not create the collection: " + err.message);
        return false;
    }
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function parseJson(raw, fallback) {
    if (raw === null || raw === undefined) return fallback;
    try {
        const v = require(`${__hooks}/calendar-sync.js`).parseRecordData(raw);
        if (v !== null && v !== undefined) return v;
    } catch (e) { /* further below */ }
    if (typeof raw === "string") { try { return JSON.parse(raw); } catch (e) { return fallback; } }
    return fallback;
}
function parseIdList(raw) {
    let v;
    if (typeof raw === "string") { try { v = JSON.parse(raw || "[]"); } catch (e) { v = []; } }
    else if (Array.isArray(raw) && raw.every(x => typeof x === "string")) v = raw;
    else v = parseJson(raw, []);
    if (!Array.isArray(v)) return [];
    return v.map(x => String(x || "")).filter(x => /^[a-z0-9]{15}$/.test(x));
}
function cleanText(v, max) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max); }
function cleanColor(v, fb) { const s = String(v || ""); return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fb; }
function cleanSymbol(v, fb) { const s = String(v || "").trim(); return s ? s.slice(0, 16) : fb; }
function isId(v) { return /^[a-z0-9]{15}$/.test(String(v || "")); }

// Guests without a profile: [{ id: 'gast-…', name, color, removed? }]
const GUEST_ID = /^gast-[a-z0-9]{6,20}$/;
const GUESTS_MAX = 30;      // active guests per fund
const GUESTS_TOTAL = 60;   // including removed ones (for the names in old bookings)
function parseGuests(raw) {
    let v;
    if (Array.isArray(raw)) v = raw;
    else if (typeof raw === "string") { try { v = JSON.parse(raw || "[]"); } catch (e) { v = []; } }
    else v = parseJson(raw, []);
    if (!Array.isArray(v)) return [];
    const out = [];
    v.forEach(g => {
        if (!g || typeof g !== "object") return;
        const id = String(g.id || "");
        const name = cleanText(g.name, 40);
        if (!GUEST_ID.test(id) || !name || out.some(x => x.id === id)) return;
        const o = { id: id, name: name, color: cleanColor(g.color, "#8A8F98") };
        if (g.removed) o.removed = true;
        out.push(o);
    });
    return out.slice(0, GUESTS_TOTAL);
}

function userRole(user) { try { return user.getString("role"); } catch (e) { return ""; } }
function userFamily(user) { try { return user.getString("family"); } catch (e) { return ""; } }
function isFinanceUser(user) {
    const r = userRole(user);
    return !!user && !!userFamily(user) && r !== "guest" && r !== "main_admin";
}
function isFamilyAdmin(user) { return isFinanceUser(user) && userRole(user) === "admin"; }

// All profiles of the family that can have finances (no guests)
function familyUsers(familyId) {
    let list = [];
    try { list = $app.findRecordsByFilter("profiles", "family = {:f}", "username", 0, 0, { f: String(familyId) }); } catch (e) { list = []; }
    return list.filter(u => userRole(u) !== "guest" && userRole(u) !== "main_admin");
}

// Small overview of all funds of a family - WITHOUT the (large) finance data
function metaList(familyId, app) {
    if (!familyId || !findCol(FUNDS)) return [];
    const a = app || $app;
    const rows = arrayOf(new DynamicModel({
        id: "", name: "", symbol: "", color: "", kind: "", members: "", all_members: false, owner: "", split_costs: false, updated: "", created: "", backup_day: "", guests: "",
    }));
    try {
        a.db().newQuery("SELECT id, name, symbol, color, kind, COALESCE(members, '[]') AS members, all_members, owner, split_costs, updated, created, COALESCE(backup_day, '') AS backup_day, COALESCE(guests, '[]') AS guests FROM " + FUNDS + " WHERE family = {:f} ORDER BY created, id").bind({ f: String(familyId) }).all(rows);
    } catch (e) {
        // Fallback (e.g. field does not exist yet): read normal records - slower, but safe
        console.log("[Funds] Short overview not readable (" + e.message + ") - reading the records.");
        try {
            return a.findRecordsByFilter(FUNDS, "family = {:f}", "created", 0, 0, { f: String(familyId) }).map(metaOfRecord);
        } catch (e2) {
            console.log("[Funds] Overview not readable: " + e2.message);
            return [];
        }
    }
    return rows.map(r => ({
        id: r.id,
        family: String(familyId),
        name: r.name,
        symbol: r.symbol,
        color: r.color,
        kind: kindOf(r.kind),
        members: parseIdList(r.members),
        all: !!r.all_members,
        owner: r.owner,
        split: !!r.split_costs,
        updated: r.updated,
        created: r.created,
        backupDay: r.backup_day || "",
        guests: parseGuests(r.guests),
    }));
}
function metaOfRecord(rec) {
    return {
        id: rec.id,
        family: rec.getString("family"),
        name: rec.getString("name"),
        symbol: rec.getString("symbol"),
        color: rec.getString("color"),
        kind: kindOf(rec.getString("kind")),
        members: parseIdList(rec.get("members")),
        all: !!rec.getBool("all_members"),
        owner: rec.getString("owner"),
        split: !!rec.getBool("split_costs"),
        updated: rec.getString("updated"),
        created: rec.getString("created"),
        backupDay: (function () { try { return rec.getString("backup_day"); } catch (e) { return ""; } })(),
        guests: (function () { try { return parseGuests(rec.get("guests")); } catch (e) { return []; } })(),
    };
}

function isMember(k, user) {
    if (!k || !isFinanceUser(user) || k.family !== userFamily(user)) return false;
    if (k.kind === "family") return true;
    if (k.kind === "household" && k.all) return true;
    return k.members.indexOf(user.id) >= 0;
}
function canManage(k, user) {
    if (!k || !isFinanceUser(user) || k.family !== userFamily(user)) return false;
    if (k.kind === "family") return false;
    if (k.kind === "household") return isFamilyAdmin(user);
    return k.owner === user.id;
}

// Is the family's finance data already in the funds? (household fund or family group present)
function familyMigrated(familyId) {
    if (!familyId || !findCol(FUNDS)) return false;
    try {
        const m = new DynamicModel({ n: 0 });
        $app.db().newQuery("SELECT COUNT(*) AS n FROM " + FUNDS + " WHERE family = {:f} AND (kind IN ('household', 'family', 'haushalt', 'familie'))").bind({ f: String(familyId) }).one(m);
        return Number(m.n) > 0;
    } catch (e) { return false; }
}

// ---------------------------------------------------------------------------------------------
// Household fund - only still there for migrating old finance data (before the funds). Without old data,
// no fund is created: new families create their funds themselves.
// ---------------------------------------------------------------------------------------------
function legacyFinance(familyId) {
    try {
        const famRec = $app.findFirstRecordByFilter("family_data", "family = {:f}", { f: String(familyId) });
        const d = parseJson(famRec.get("data"), {}) || {};
        return (d.finance && typeof d.finance === "object" && !Array.isArray(d.finance)) ? d.finance : null;
    } catch (e) { return null; }
}
function ensureFamily(familyId) {
    if (!familyId || !ensureSchema()) return null;
    const existing = metaList(familyId).find(k => k.kind === "household");
    if (existing) return existing;
    if (!meaningful(legacyFinance(familyId))) return null;
    let created = null;
    try {
        $app.runInTransaction((tx) => {
            // check again within the operation - two simultaneous requests would otherwise create two funds
            const again = metaList(familyId, tx).find(k => k.kind === "household");
            if (again) { created = again; return; }
            let finance = null;
            let famRec = null;
            try { famRec = tx.findFirstRecordByFilter("family_data", "family = {:f}", { f: String(familyId) }); } catch (e) { famRec = null; }
            let famData = null;
            if (famRec) {
                famData = parseJson(famRec.get("data"), {}) || {};
                if (famData.finance && typeof famData.finance === "object" && !Array.isArray(famData.finance)) finance = famData.finance;
            }
            const rec = new Record(tx.findCollectionByNameOrId(FUNDS));
            rec.set("family", String(familyId));
            rec.set("name", "Household fund");
            rec.set("symbol", SYMBOL_STANDARD.household);
            rec.set("color", COLORS_STANDARD.household);
            rec.set("kind", "household");
            rec.set("members", []);
            rec.set("all_members", true);
            rec.set("owner", "");
            rec.set("split_costs", false);
            rec.set("data", finance ? fundNew(finance) : {});
            if (finance && hasField(rec.collection(), "legacy")) { rec.set("legacy", finance); rec.set("legacy_level", MERGE_LEVEL); }
            tx.save(rec);
            // previous bookings and receipts now belong to the household fund
            try {
                const off = tx.findCollectionByNameOrId("expenses");
                if (hasField(off, "fund")) {
                    tx.db().newQuery("UPDATE expenses SET fund = {:k} WHERE family = {:f} AND (fund = '' OR fund IS NULL)").bind({ k: rec.id, f: String(familyId) }).execute();
                }
            } catch (e) { /* collection does not exist yet - new bookings get the fund when saved */ }
            try {
                const docs = tx.findCollectionByNameOrId("finance_documents");
                if (hasField(docs, "fund")) {
                    tx.db().newQuery("UPDATE finance_documents SET fund = {:k} WHERE family = {:f} AND (fund = '' OR fund IS NULL)").bind({ k: rec.id, f: String(familyId) }).execute();
                }
            } catch (e) { /* ignore */ }
            if (famRec && famData && famData.finance !== undefined) {
                delete famData.finance;
                famRec.set("data", famData);
                tx.save(famRec);
            }
            created = metaOfRecord(rec);
            console.log("[Funds] Household fund for family " + familyId + " created" + (finance ? " (existing finance data taken over)." : "."));
        });
    } catch (err) {
        console.log("[Funds] Household fund could not be created: " + err.message);
        return null;
    }
    return created;
}

// Family group: belongs automatically to all profiles of the family (except guests). Storage for contracts
// without their own fund. Created when needed (exactly one per family).
function ensureFamilyGroup(familyId) {
    if (!familyId || !ensureSchema()) return null;
    const existing = metaList(familyId).find(k => k.kind === "family");
    if (existing) return existing;
    let created = null;
    try {
        $app.runInTransaction((tx) => {
            const again = metaList(familyId, tx).find(k => k.kind === "family");
            if (again) { created = again; return; }
            const rec = new Record(tx.findCollectionByNameOrId(FUNDS));
            rec.set("family", String(familyId));
            rec.set("name", FAMILY_NAME);
            rec.set("symbol", SYMBOL_STANDARD.family);
            rec.set("color", COLORS_STANDARD.family);
            rec.set("kind", "family");
            rec.set("members", []);
            rec.set("all_members", true);
            rec.set("owner", "");
            rec.set("split_costs", false);
            rec.set("data", {});
            tx.save(rec);
            created = metaOfRecord(rec);
        });
        if (created) console.log("[Funds] Family group for family " + familyId + " ready.");
    } catch (err) {
        console.log("[Funds] Family group could not be created: " + err.message);
        return null;
    }
    return created;
}

// On start: remove empty funds that were created automatically in the past (household fund without data, own funds)
// - so that Finance starts again with the hint "create a fund first". Only removed
// where no finance data, bookings, receipts or documents are attached.
function countRefs(coll, fundId) {
    try {
        const c = findCol(coll);
        if (!c || !hasField(c, "fund")) return 0;
        const m = new DynamicModel({ n: 0 });
        $app.db().newQuery("SELECT COUNT(*) AS n FROM " + coll + " WHERE fund = {:k}").bind({ k: String(fundId) }).one(m);
        return Number(m.n) || 0;
    } catch (e) { return 1; } // keep when in doubt
}
function cleanupEmpty(familyId) {
    metaList(familyId).forEach(k => {
        if (k.kind !== "private" && k.kind !== "household") return;
        try {
            const rec = $app.findRecordById(FUNDS, k.id);
            if (meaningful(parseJson(rec.get("data"), {}))) return;
            if (hasField(rec.collection(), "legacy") && meaningful(parseJson(rec.get("legacy"), {}))) return;
            if (countRefs("expenses", k.id) || countRefs("finance_documents", k.id) || countRefs("documents", k.id)) return;
            $app.delete(rec);
            console.log("[Funds] Empty " + (k.kind === "household" ? "household fund" : "own fund") + " removed (family " + familyId + ").");
        } catch (e) { console.log("[Funds] Tidying up: " + e.message); }
    });
}

// After the update: assign bookings/receipts without a fund (e.g. from a device that has not been updated yet) to the
// household fund. Runs only on start.
function assignOrphans(familyId, householdId) {
    try {
        const off = findCol("expenses");
        if (off && hasField(off, "fund")) $app.db().newQuery("UPDATE expenses SET fund = {:k} WHERE family = {:f} AND (fund = '' OR fund IS NULL)").bind({ k: householdId, f: String(familyId) }).execute();
    } catch (e) { /* ignore */ }
    try {
        const docs = findCol("finance_documents");
        if (docs && hasField(docs, "fund")) $app.db().newQuery("UPDATE finance_documents SET fund = {:k} WHERE family = {:f} AND (fund = '' OR fund IS NULL)").bind({ k: householdId, f: String(familyId) }).execute();
    } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------------------------
// Rescue: add missing entries from an older state - NOTHING is ever deleted.
// Lists with IDs: missing entries are added, existing ones are completed with missing details.
// Single values: only where the current state is empty (missing, '', 0, false).
// ---------------------------------------------------------------------------------------------
function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
// Finance data with English stored values (categories, depot "main" …; since 2.0.0 stage F2b). Former values of an
// older app, an old backup or an old export are understood and stored English from now on.
function fundNew(d) { return isObj(d) ? require(`${__hooks}/pinn-vocab.js`).fundDataToNew(d) : d; }
function isEmptyVal(v) { return v === undefined || v === null || v === "" || v === 0 || v === false; }
const MERGE_LEVEL = 2;
function idOf(x) { return (isObj(x) && x.id !== undefined && x.id !== null && x.id !== "") ? String(x.id) : ""; }
function unionMerge(target, source, stats) {
    if (Array.isArray(target) && Array.isArray(source)) {
        // Lists of objects: match via the ID (as text) - entries without an ID via their content
        if (source.some(isObj) || target.some(isObj)) {
            const byId = {};
            const seen = {};
            target.forEach(x => { const id = idOf(x); if (id) byId[id] = x; else seen[JSON.stringify(x)] = true; });
            source.forEach(x => {
                const id = idOf(x);
                if (id) {
                    if (!byId[id]) { target.push(x); byId[id] = x; stats.n++; }
                    else if (isObj(byId[id]) && isObj(x)) unionMerge(byId[id], x, stats);
                    return;
                }
                const key = JSON.stringify(x);
                if (!seen[key]) { target.push(x); seen[key] = true; stats.n++; }
            });
            return target;
        }
        // simple lists (texts, numbers): add missing values
        source.forEach(x => { if (target.indexOf(x) < 0) { target.push(x); stats.n++; } });
        return target;
    }
    if (isObj(target) && isObj(source)) {
        Object.keys(source).forEach(k => {
            if (k === "__proto__" || k === "constructor" || k === "prototype") return; // never take over prototype keys
            const tv = target[k];
            const sv = source[k];
            if (isEmptyVal(tv)) {
                if (!isEmptyVal(sv) && !(Array.isArray(sv) && !sv.length) && !(isObj(sv) && !Object.keys(sv).length)) { target[k] = sv; stats.n++; }
            } else if ((Array.isArray(tv) && Array.isArray(sv)) || (isObj(tv) && isObj(sv))) {
                target[k] = unionMerge(tv, sv, stats);
            }
        });
        return target;
    }
    return target;
}
function hasContent(fin) {
    if (!isObj(fin)) return false;
    return Object.keys(fin).some(k => {
        const v = fin[k];
        if (Array.isArray(v)) return v.length > 0;
        if (isObj(v)) return Object.keys(v).length > 0;
        return !isEmptyVal(v);
    });
}
const RESCUE_DAYS = 30;
// Take over missing finance data into the household fund. opts.force: also after the deadline
// -> number of entries added (-1 = deadline over, no household fund)
function rescueFinance(familyId, fin, opts) {
    const o = opts || {};
    fin = fundNew(fin);
    if (!familyId || !hasContent(fin)) return 0;
    const h = metaList(familyId).find(k => k.kind === "household");
    if (!h) return -1;
    if (!o.force) {
        const created = Date.parse(String(h.created || "").replace(" ", "T"));
        if (isFinite(created) && Date.now() - created > RESCUE_DAYS * 86400000) return -1;
    }
    let added = 0;
    try {
        $app.runInTransaction((tx) => {
            const rec = tx.findRecordById(FUNDS, h.id);
            const d = parseJson(rec.get("data"), {}) || {};
            const stats = { n: 0 };
            const merged = unionMerge(isObj(d) ? fundNew(d) : {}, JSON.parse(JSON.stringify(fin)), stats);
            // Old data: every source is additionally kept (for a later, better merge)
            let oldChanged = false;
            if (hasField(rec.collection(), "legacy")) {
                const old = parseJson(rec.get("legacy"), {}) || {};
                const as = { n: 0 };
                const oldMerged = unionMerge(isObj(old) ? old : {}, JSON.parse(JSON.stringify(fin)), as);
                if (as.n) { rec.set("legacy", oldMerged); oldChanged = true; }
            }
            if (!stats.n && !oldChanged) return;
            if (stats.n) rec.set("data", merged);
            tx.save(rec);
            added = stats.n;
        });
    } catch (err) {
        console.log("[Funds] Rescue failed: " + err.message);
        return 0;
    }
    if (added) console.log("[Funds] " + added + " missing finance entries added to the household fund of family " + familyId + (o.source ? " (from " + o.source + ")." : "."));
    return added;
}
// On start: merge duplicate household/own funds, take over leftovers of "finance" from the
// family record
function repairFamily(familyId) {
    const list = metaList(familyId);
    const groups = {};
    list.forEach(k => {
        const key = k.kind === "household" ? "household" : k.kind === "family" ? "family" : (k.kind === "private" ? "private|" + k.owner : "");
        if (!key) return;
        (groups[key] = groups[key] || []).push(k);
    });
    Object.keys(groups).forEach(key => {
        const g = groups[key];
        if (g.length < 2) return;
        const keep = g[0];
        try {
            $app.runInTransaction((tx) => {
                const keepRec = tx.findRecordById(FUNDS, keep.id);
                const d = parseJson(keepRec.get("data"), {}) || {};
                const stats = { n: 0 };
                g.slice(1).forEach(other => {
                    const oRec = tx.findRecordById(FUNDS, other.id);
                    unionMerge(d, parseJson(oRec.get("data"), {}) || {}, stats);
                    ["expenses", "finance_documents"].forEach(coll => {
                        try { tx.db().newQuery("UPDATE " + coll + " SET fund = {:k} WHERE fund = {:o}").bind({ k: keep.id, o: other.id }).execute(); } catch (e) { /* ignore */ }
                    });
                    tx.delete(oRec);
                });
                keepRec.set("data", d);
                tx.save(keepRec);
            });
            console.log("[Funds] " + (g.length - 1) + " doppelte Kasse(n) (" + key + ") zusammengelegt.");
        } catch (err) {
            console.log("[Funds] Merging failed: " + err.message);
        }
    });
    // Import the old data again with the current merge (once per level)
    try {
        const h = metaList(familyId).find(k => k.kind === "household");
        if (h) {
            $app.runInTransaction((tx) => {
                const rec = tx.findRecordById(FUNDS, h.id);
                if (!hasField(rec.collection(), "legacy")) return;
                if (Number(rec.get("legacy_level")) >= MERGE_LEVEL) return;
                const old = parseJson(rec.get("legacy"), null);
                const stats = { n: 0 };
                if (hasContent(old)) {
                    const d = parseJson(rec.get("data"), {}) || {};
                    const merged = unionMerge(isObj(d) ? d : {}, old, stats);
                    if (stats.n) rec.set("data", merged);
                }
                rec.set("legacy_level", MERGE_LEVEL);
                tx.save(rec);
                if (stats.n) console.log("[Funds] Old stock: " + stats.n + " entries added (family " + familyId + ").");
            });
        }
    } catch (e) { console.log("[Funds] Old stock could not be imported: " + e.message); }
    // "finance" still in the family record (e.g. migration aborted)? -> add and remove
    try {
        const famRec = $app.findFirstRecordByFilter("family_data", "family = {:f}", { f: String(familyId) });
        const data = parseJson(famRec.get("data"), {}) || {};
        if (data.finance !== undefined) {
            if (meaningful(data.finance)) rescueFinance(familyId, data.finance, { force: true, source: "family record" });
            if (!meaningful(data.finance) || metaList(familyId).some(k => k.kind === "household")) {
                delete data.finance;
                famRec.set("data", data);
                $app.save(famRec);
            }
        }
    } catch (e) { /* no family data */ }
}

// Restore the backup (state before the first change of the day) - only adds, deletes nothing
function restoreBackup(user, id) {
    let rec = null;
    try { rec = $app.findRecordById(FUNDS, String(id || "")); } catch (e) { rec = null; }
    if (!rec) throw new Error(srvMsg("srv.fundGone"));
    const k = metaOfRecord(rec);
    if (!isMember(k, user)) throw new Error(srvMsg("srv.fundNoAccess"));
    const backup = fundNew(parseJson(rec.get("backup"), null));
    if (!hasContent(backup)) return { added: 0 };
    let added = 0;
    $app.runInTransaction((tx) => {
        const r = tx.findRecordById(FUNDS, k.id);
        const d = parseJson(r.get("data"), {}) || {};
        const stats = { n: 0 };
        const merged = unionMerge(isObj(d) ? fundNew(d) : {}, backup, stats);
        if (!stats.n) return;
        r.set("data", merged);
        tx.save(r);
        added = stats.n;
    });
    return { added: added };
}

function migrateAll() {
    if (!ensureSchema()) return;
    let families = [];
    try { families = $app.findRecordsByFilter("families", "", "created", 0, 0); } catch (e) { families = []; }
    families.forEach(f => {
        try {
            const k = ensureFamily(f.id);
            repairFamily(f.id);
            const h = metaList(f.id).find(x => x.kind === "household") || k;
            if (h) assignOrphans(f.id, h.id);
            cleanupEmpty(f.id);
            const g = ensureFamilyGroup(f.id);
            if (g && !metaList(f.id).some(x => x.kind === "household")) assignOrphans(f.id, g.id);
        } catch (e) { console.log("[Funds] Family " + f.id + ": " + e.message); }
    });
}

// (older state) own fund - is no longer created automatically
function ensurePrivate(user) {
    if (!isFinanceUser(user) || !ensureSchema()) return null;
    const fam = userFamily(user);
    const own = metaList(fam).find(k => k.kind === "private" && k.owner === user.id);
    if (own) return own;
    try {
        const rec = new Record($app.findCollectionByNameOrId(FUNDS));
        rec.set("family", fam);
        rec.set("name", "Private");
        rec.set("symbol", SYMBOL_STANDARD.private);
        rec.set("color", COLORS_STANDARD.private);
        rec.set("kind", "private");
        rec.set("members", [user.id]);
        rec.set("all_members", false);
        rec.set("owner", user.id);
        rec.set("split_costs", false);
        rec.set("data", {});
        $app.save(rec);
        return metaOfRecord(rec);
    } catch (err) {
        console.log("[Funds] Own fund could not be created: " + err.message);
        return null;
    }
}

// ---------------------------------------------------------------------------------------------
// For the other server parts (bookings, receipts, contracts)
// ---------------------------------------------------------------------------------------------
// Funds the profile has access to -> { ids: [...], household: '<ID>'|'' (only if a member), private: '<ID>'|'',
// householdAll: '<ID of the household fund, member or not>', family: '<ID of the family group>',
// real: [IDs of the actual funds without the family group]
function access(user) {
    const out = { ids: [], household: "", private: "", householdAll: "", family: "", real: [] };
    if (!isFinanceUser(user)) return out;
    const fam = userFamily(user);
    const list = metaList(fam);
    list.forEach(k => {
        if (k.kind === "household") out.householdAll = k.id;
        if (!isMember(k, user)) return;
        out.ids.push(k.id);
        if (k.kind === "family") out.family = k.id;
        else out.real.push(k.id);
        if (k.kind === "household") out.household = k.id;
        if (k.kind === "private" && k.owner === user.id) out.private = k.id;
    });
    return out;
}
// Default fund for bookings without a specification: household fund, own fund, first fund, family group
function defaultFund(acc) {
    return acc.household || acc.private || acc.real[0] || acc.family || acc.ids[0] || "";
}
// Profile IDs that may see a fund (for push messages)
function memberUserIds(k) {
    if (!k) return [];
    if (k.kind === "family" || (k.kind === "household" && k.all)) return familyUsers(k.family).map(u => u.id);
    return k.members.slice();
}
// Contracts of all funds of a family: [{ fund: meta, contracts: [...], userIds: [...] }]
function contractsOfFamily(familyId) {
    const out = [];
    metaList(familyId).forEach(k => {
        let rec = null;
        try { rec = $app.findRecordById(FUNDS, k.id); } catch (e) { rec = null; }
        if (!rec) return;
        const d = parseJson(rec.get("data"), {}) || {};
        const contracts = Array.isArray(d.contracts) ? d.contracts.filter(c => c && typeof c.id === "string" && c.id) : [];
        if (!contracts.length) return;
        out.push({ fund: k, contracts: contracts, userIds: memberUserIds(k) });
    });
    return out;
}

// Plants with a smart home action from all funds of a family (Home → Garden & plants lives in the
// finance data of the fund; since 1.122.0 the smart home server reads them from here instead of from the old family record)
function plantsOfFamily(familyId) {
    const out = [];
    const seen = {};
    metaList(familyId).forEach(k => {
        let rec = null;
        try { rec = $app.findRecordById(FUNDS, k.id); } catch (e) { rec = null; }
        if (!rec) return;
        const d = parseJson(rec.get("data"), {}) || {};
        (Array.isArray(d.homePlants) ? d.homePlants : []).forEach(p => {
            if (!p || typeof p.id !== "string" || !p.id || !p.smart || seen[p.id]) return;
            seen[p.id] = true;
            out.push(p);
        });
    });
    return out;
}
// Change state of all funds of a family (count + latest change), without loading the finance data
function dataStamp(familyId) {
    if (!familyId || !findCol(FUNDS)) return "";
    try {
        const m = new DynamicModel({ u: "", n: 0 });
        $app.db().newQuery("SELECT COALESCE(MAX(updated), '') AS u, COUNT(*) AS n FROM " + FUNDS + " WHERE family = {:f}").bind({ f: String(familyId) }).one(m);
        return String(m.n || 0) + ":" + String(m.u || "");
    } catch (e) { return ""; }
}

// ---------------------------------------------------------------------------------------------
// For the app
// ---------------------------------------------------------------------------------------------
function toClient(k, user, data) {
    const out = {
        id: k.id,
        name: k.name,
        icon: k.symbol || SYMBOL_STANDARD[k.kind] || "💶",
        color: k.color || COLORS_STANDARD[k.kind] || "#2F4B41",
        kind: k.kind,   // household, private, shared, family; funds.pb.js answers the former value through the former address
        members: k.members,
        all: !!k.all,
        owner: k.owner,
        split: !!k.split,
        updated: k.updated,
        canManage: canManage(k, user),
        backupDay: k.backupDay || "",
        guests: Array.isArray(k.guests) ? k.guests : [],
    };
    if (data !== undefined) out.data = data;
    return out;
}

// stand: { <fund ID>: '<updated that the app already has>' } - only changed finance data is sent
function list(user, stand) {
    if (!isFinanceUser(user)) return [];
    const fam = userFamily(user);
    try { ensureFamily(fam); } catch (e) { console.log("[Funds] Umzug: " + e.message); }
    try { ensureFamilyGroup(fam); } catch (e) { console.log("[Funds] Familien-Gruppe: " + e.message); }
    const known = (stand && typeof stand === "object" && !Array.isArray(stand)) ? stand : {};
    // Kids' page only (since 1.165.1): such a profile gets nothing but its own pocket money from each fund -
    // always with data, so that a copy loaded earlier in the app is replaced
    let kids = null;
    try { kids = require(`${__hooks}/pinn-kidsguard.js`); if (!kids.isKidsOnly(user)) kids = null; } catch (e) { kids = null; }
    let kidMember = "";
    try { kidMember = kids ? user.getString("member") : ""; } catch (e) { kidMember = ""; }
    const out = [];
    metaList(fam).filter(k => isMember(k, user)).forEach(k => {
        try {
            if (!kids && known[k.id] && known[k.id] === k.updated) { out.push(toClient(k, user)); return; }
            let rec = null;
            try { rec = $app.findRecordById(FUNDS, k.id); } catch (e) { rec = null; }
            const m = rec ? metaOfRecord(rec) : k;
            let d = {};
            if (rec) { d = parseJson(rec.get("data"), {}); if (!d || typeof d !== "object" || Array.isArray(d)) d = {}; d = fundNew(d); }
            if (kids) { const c = toClient(m, user, kids.kidFinanceView(d, kidMember)); c.canManage = false; out.push(c); return; }
            out.push(toClient(m, user, d));
        } catch (e) {
            console.log("[Funds] Fund " + k.id + " not readable: " + e.message);
        }
    });
    return out;
}

// Save the finance data of a fund - only if the state has not changed since the last load
// (expectedUpdated). Otherwise the current state comes back (409), the app merges.
function saveData(user, body) {
    const id = String(body.id || "");
    let noticePrevious = null, noticeMeta = null;
    if (!isId(id)) return { status: 400, body: { error: srvMsg("srv.invalidFund") } };
    // Kids' page only (since 1.165.1): such a profile only ever sees its own pocket money - it must never save a fund
    try { if (require(`${__hooks}/pinn-kidsguard.js`).isKidsOnly(user)) return { status: 403, body: { error: srvMsg("srv.notOnKidsPage") } }; } catch (e) { /* ignore */ }
    if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) return { status: 400, body: { error: srvMsg("srv.noData") } };
    let result = null;
    let trashBefore = null;   // state before, only when a person deleted something (trash, since 2.9.0)
    try {
        $app.runInTransaction((tx) => {
            let rec = null;
            try { rec = tx.findRecordById(FUNDS, id); } catch (e) { rec = null; }
            if (!rec) { result = { status: 404, body: { error: srvMsg("srv.fundGone"), gone: true } }; return; }
            const k = metaOfRecord(rec);
            if (!isMember(k, user)) { result = { status: 403, body: { error: srvMsg("srv.fundNoAccess"), gone: true } }; return; }
            const cur = rec.getString("updated");
            if (body.expectedUpdated && cur !== body.expectedUpdated) {
                result = { status: 409, body: { conflict: true, updated: cur, data: fundNew(parseJson(rec.get("data"), {}) || {}) } };
                return;
            }
            // Daily backup: the state before the first change of the day is kept
            try {
                const today = new Date().toISOString().slice(0, 10);
                if (hasField(rec.collection(), "backup") && rec.getString("backup_day") !== today) {
                    const before = parseJson(rec.get("data"), {}) || {};
                    if (hasContent(before)) { rec.set("backup", before); rec.set("backup_day", today); }
                }
            } catch (e) { /* the backup is just an extra */ }
            // For the bell: remember only contract and vehicle IDs of the old state (small)
            try {
                const prev = parseJson(rec.get("data"), {}) || {};
                noticePrevious = {
                    contracts: Array.isArray(prev.contracts) ? prev.contracts.map(c => ({ id: c && c.id })) : null,
                    vehicles: Array.isArray(prev.vehicles) ? prev.vehicles.map(v => ({ id: v && v.id })) : null,
                };
                noticeMeta = k;
            } catch (e) { noticePrevious = null; }
            if (Array.isArray(body.deleted) && body.deleted.length) trashBefore = fundNew(parseJson(rec.get("data"), {}) || {});
            rec.set("data", fundNew(body.data));
            tx.save(rec);
            result = { status: 200, body: { success: true, updated: rec.getString("updated") } };
        });
    } catch (err) {
        return { status: 500, body: { error: err.message } };
    }
    if (result && result.status === 200 && trashBefore) {
        try { require(`${__hooks}/pinn-trash.js`).keepFromData(user, "fund:" + id, trashBefore, fundNew(body.data), body.deleted); }
        catch (e) { console.log("[Trash] Fund: " + e.message); }
    }
    // New contracts and vehicles: notice for the other members of the fund (🔔 bell)
    if (result && result.status === 200 && noticePrevious && noticeMeta) {
        try { require(`${__hooks}/pinn-notices.js`).fundDataSaved(noticeMeta, noticePrevious, body.data, user); }
        catch (e) { console.log("[Notices] Kasse: " + e.message); }
    }
    return result;
}

// Changes the data of a fund on the server (trash: bringing an entry back). fn(data) changes it in place and returns true
// if something changed. Only for members of the fund.
function changeData(user, id, fn) {
    if (!isId(id)) throw new Error(srvMsg("srv.invalidFund"));
    $app.runInTransaction((tx) => {
        let rec = null;
        try { rec = tx.findRecordById(FUNDS, id); } catch (e) { rec = null; }
        if (!rec) throw new Error(srvMsg("srv.fundGone"));
        if (!isMember(metaOfRecord(rec), user)) throw new Error(srvMsg("srv.fundNoAccess"));
        const data = fundNew(parseJson(rec.get("data"), {}) || {});
        if (!fn(data)) return;
        rec.set("data", data);
        tx.save(rec);
    });
}

// Create a fund or change name/icon/colour/members/splitting
// body: { id?, name, icon, color, members: [profile IDs], all (household only), split, guests?: [{ id, name, color, removed? }] }
function saveSettings(user, body) {
    if (!isFinanceUser(user)) throw new Error(srvMsg("srv.noFinanceAccess"));
    ensureSchema();
    const fam = userFamily(user);
    const users = familyUsers(fam);
    const validIds = users.map(u => u.id);
    const wanted = Array.isArray(body.members) ? body.members.map(String).filter((x, i, a) => validIds.indexOf(x) >= 0 && a.indexOf(x) === i) : [];
    const id = String(body.id || "");
    let rec = null;
    let k = null;
    let before = [];
    if (id) {
        try { rec = $app.findRecordById(FUNDS, id); } catch (e) { rec = null; }
        if (!rec || rec.getString("family") !== fam) throw new Error(srvMsg("srv.fundGone"));
        k = metaOfRecord(rec);
        if (k.kind === "family") throw new Error(srvMsg("srv.familyGroupFixed"));
        if (!canManage(k, user)) throw new Error(k.kind === "household" ? srvMsg("srv.householdFundAdminsSetup") : srvMsg("srv.fundOwnerSetup"));
        before = memberUserIds(k);
    } else {
        // new fund - 30 per family at most
        if (metaList(fam).filter(x => x.kind !== "family").length >= 30) throw new Error(srvMsg("srv.fundsMax"));
        rec = new Record($app.findCollectionByNameOrId(FUNDS));
        rec.set("family", fam);
        rec.set("kind", "shared");
        rec.set("owner", user.id);
        rec.set("data", {});
        k = { kind: "shared", owner: user.id, family: fam, members: [], all: false, guests: [] };
    }
    const kind = k.kind;
    const name = cleanText(body.name, 60) || (kind === "household" ? "Household fund" : kind === "private" ? "Private" : "Fund");
    rec.set("name", name);
    rec.set("symbol", cleanSymbol(body.icon, SYMBOL_STANDARD[kind]));
    rec.set("color", cleanColor(body.color, COLORS_STANDARD[kind]));
    rec.set("split_costs", !!body.split);
    if (kind === "household") {
        const all = !!body.all;
        if (!all) {
            if (!wanted.length) throw new Error(srvMsg("srv.pickPerson"));
            const admins = users.filter(u => userRole(u) === "admin").map(u => u.id);
            if (!wanted.some(x => admins.indexOf(x) >= 0)) throw new Error(srvMsg("srv.householdNeedsAdmin"));
        }
        rec.set("all_members", all);
        rec.set("members", all ? [] : wanted);
    } else {
        // the owner always belongs to it
        const owner = rec.getString("owner") || user.id;
        const list = [owner].concat(wanted.filter(x => x !== owner));
        rec.set("all_members", false);
        rec.set("members", list.slice(0, 30));
    }
    // Guests without a profile (older app versions send none - then everything stays as it is)
    if (Array.isArray(body.guests) && hasField(rec.collection(), "guests")) {
        const incoming = parseGuests(body.guests);
        if (incoming.filter(g => !g.removed).length > GUESTS_MAX) throw new Error(srvMsg("srv.guestsMax", { n: GUESTS_MAX }));
        // Guests missing from the list are kept as removed (names in old bookings)
        (Array.isArray(k.guests) ? k.guests : []).forEach(g => {
            if (!incoming.some(x => x.id === g.id)) incoming.push(Object.assign({}, g, { removed: true }));
        });
        // Space is tight: leave out the oldest removed guests first
        let list = incoming;
        while (list.length > GUESTS_TOTAL) {
            const i = list.findIndex(g => g.removed);
            if (i < 0) break;
            list = list.slice(0, i).concat(list.slice(i + 1));
        }
        rec.set("guests", list.slice(0, GUESTS_TOTAL));
    }
    $app.save(rec);
    const meta = metaOfRecord(rec);
    // Notify newly added people by push
    try {
        const after = memberUserIds(meta);
        const added = after.filter(x => before.indexOf(x) < 0 && x !== user.id);
        if (added.length && !(kind === "household" && meta.all)) {
            const push = require(`${__hooks}/pinn-push.js`);
            const PT = require(`${__hooks}/pinn-pushtext.js`);
            const who = cleanText(user.getString("name") || user.getString("username"), 60) || PT.text("push.word.someone");
            added.forEach(uid => {
                try {
                    push.notifyUser(uid, {
                        title: (meta.symbol || "💶") + " " + meta.name,
                        text: PT.text(meta.split ? "push.fund.addedShared" : "push.fund.added", { name: who, fund: meta.name }),
                        url: "/?fund=" + encodeURIComponent(meta.id),
                        tag: "fund-" + meta.id,
                        urgency: "normal",
                    });
                } catch (e) { /* push is just an extra */ }
            });
        }
    } catch (e) { /* ignore */ }
    return toClient(meta, user, id ? undefined : {});
}

// Delete a fund (including its bookings and receipts) - only whoever may manage it. Documents (menu
// "Documents") of the fund are not deleted, but afterwards are only visible to the person
// who deleted the fund (so that nothing private suddenly becomes visible to everyone).
function remove(user, id) {
    let rec = null;
    try { rec = $app.findRecordById(FUNDS, String(id || "")); } catch (e) { return; }
    const k = metaOfRecord(rec);
    if (k.family !== userFamily(user)) throw new Error(srvMsg("srv.fundGone"));
    if (k.kind === "family") throw new Error(srvMsg("srv.familyGroupNoDelete"));
    if (!canManage(k, user)) throw new Error(k.kind === "household" ? srvMsg("srv.householdFundAdminsDelete") : srvMsg("srv.fundOwnerDelete"));
    $app.runInTransaction((tx) => {
        try {
            tx.findRecordsByFilter("expenses", "fund = {:k}", "", 0, 0, { k: k.id }).forEach(r => tx.delete(r));
        } catch (e) { /* none */ }
        try {
            tx.findRecordsByFilter("finance_documents", "fund = {:k}", "", 0, 0, { k: k.id }).forEach(r => tx.delete(r));
        } catch (e) { /* none */ }
        try {
            const docs = findCol("documents");
            if (docs && hasField(docs, "fund")) {
                tx.findRecordsByFilter("documents", "fund = {:k}", "", 0, 0, { k: k.id }).forEach(r => {
                    r.set("fund", "");
                    if (hasField(docs, "visible")) r.set("visible", user.id);
                    tx.save(r);
                });
            }
        } catch (e) { /* none */ }
        tx.delete(tx.findRecordById(FUNDS, k.id));
    });
}

// Leave a fund (a shared one or someone else's own fund shared with you)
function leave(user, id) {
    let rec = null;
    try { rec = $app.findRecordById(FUNDS, String(id || "")); } catch (e) { return; }
    const k = metaOfRecord(rec);
    if (k.family !== userFamily(user)) return;
    if (k.kind === "family") throw new Error(srvMsg("srv.familyGroupAll"));
    if (k.kind === "household") throw new Error(srvMsg("srv.householdNoLeave"));
    if (k.owner === user.id) throw new Error(k.kind === "private" ? srvMsg("srv.ownFundNoLeave") : srvMsg("srv.ownerOnlyDelete"));
    rec.set("members", k.members.filter(x => x !== user.id));
    $app.save(rec);
}

// ---------------------------------------------------------------------------------------------
// Helpers for the routes in funds.pb.js
// (PocketBase runs every route handler in isolation - functions that sit at file level
// in funds.pb.js are NOT visible in the handler. That is why they live here and are fetched
// via require().)
// ---------------------------------------------------------------------------------------------
// Response as JSON text (own conversion instead of e.json)
function httpSend(e, status, obj) {
    let text = "";
    // English keys; through a former address also the former ones (pinn-routes.js answer)
    try { obj = require(`${__hooks}/pinn-routes.js`).answer(e, obj); } catch (err) { /* as it is */ }
    try { text = JSON.stringify(obj); }
    catch (err) {
        console.log("[Funds] Answer could not be converted: " + err.message);
        status = 500;
        text = JSON.stringify({ error: srvMsg("srv.answerUnconvertible", { error: err.message }) });
    }
    try { e.response.header().set("Cache-Control", "no-store"); } catch (err) { /* ignore */ }
    return e.string(status, text);
}
function httpGuard(e) {
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return srvMsg("srv.guestNoFinance");
    if (!lib.familyOf(e)) return srvMsg("srv.profileNoFamily");
    return "";
}
function httpBody(e) {
    return require(`${__hooks}/pinn-routes.js`).input(e);
}
function httpFail(e, where, ex, status) {
    const msg = (ex && ex.message) ? ex.message : String(ex || srvMsg("srv.unknownError"));
    console.log("[Funds] " + where + ": " + msg);
    return httpSend(e, status || 200, { error: msg });
}

module.exports = {
    httpSend, httpGuard, httpBody, httpFail,
    FUNDS, ensureSchema, migrateAll, ensureFamily, ensureFamilyGroup, ensurePrivate, familyMigrated, cleanupEmpty,
    metaList, isMember, canManage, access, defaultFund, memberUserIds, contractsOfFamily, plantsOfFamily, dataStamp, familyUsers, meaningful,
    list, saveData, changeData, saveSettings, remove, leave,
    rescueFinance, repairFamily, restoreBackup, hasContent, parseData: parseJson,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    KASSEN: module.exports.FUNDS,
    defaultKasse: module.exports.defaultFund,
    parseDaten: module.exports.parseData
});
