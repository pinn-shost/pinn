// pb_hooks/pinn-bereiche.js
// Not a *.pb.js -> not loaded as a hook automatically, only included via require().
//
// Family areas: parts of the family data move out of the one big JSON block in "familien_daten"
// into records of their own (collection "familien_bereiche", one record per family and area).
// Every area is saved on its own with its own conflict protection: two phones editing different
// areas no longer get in each other's way, and saving a shopping item no longer sends every recipe.
//
// Areas (AREAS below – later versions add more, the move itself needs no further changes):
//   rezepte     recipes, recipeFavorites, recipeCategories        (since 1.104.0),
//               recipeTrash (deleted recipes, kept 7 days)        (since 1.118.3),
//               recipeRatings, recipeNotes, recipeCollections, recipeMeta (since 1.170.0)
//   essensplan  mealPlan                                           (since 1.104.0)
//   einkauf     shoppingItems, shoppingHistory, shoppingLists, shoppingTransferred, shoppingPlans,
//               shoppingListOrder, shoppingMealTarget, shoppingIngredientRules,
//               shoppingCategoryOrder                              (since 1.105.0),
//               shoppingReceiptRules, shoppingReceipts (e-receipts: learned assignments, receipts of the last 48 h;
//               since 1.169.0), shoppingPrices (prices from e-receipts, since 1.170.0)
//   vorrat      pantryItems, pantryCategories, pantryLocations, pantrySettings (since 1.105.0)
//   pinnwand    pinboard                                           (since 1.106.0)
//   listen      familyLists, listTemplates                         (since 1.106.0)
//   schule      schoolProfiles, schoolHomework, schoolLetters, schoolClosures (since 1.106.0)
//   haustiere   pets, petLog                                       (since 1.106.0)
//   ausleihe    loans (lending list)                               (since 1.163.0)
//   abstimmung  eventPolls (date polls in the calendar)            (since 1.163.0)
//   zuhause     houseMaintenance                                   (since 1.106.0)
//   mitglieder  members                                            (since 1.108.0)
//   notfall     emergencyPasses                                    (since 1.108.0)
//   einstellungen  lastName, wohnform, themeColors, darkMode, default views, categoryActive,
//               weatherLocation, kitchenTools, favoriteTabs, guestHiddenViews, dashboardCounts, dashboardWaste,
//               documentCategories                                 (since 1.108.0)
//   aufgaben    tasks, doneTaskCleanupDays                         (since 1.109.0)
//   haushalt    rooms, roomSchedules, trashBins, cleaningCategories, smartDevices (since 1.109.0)
//   kalender    appleCalendar (calendar selection and colours – never the Apple ID or password,
//               see cleanArea)                                     (since 1.109.0)
// Nothing of the app's own data stays in familien_daten any more: the old finance block moved into the
// funds (pinn-kassen.js) and the old default views (defaultViewMode / defaultViewScope, from before the
// desktop/mobile split) are moved into the settings area once (cleanLegacyAll, schema step 2, since 1.122.0).
//
// Server code reads the family data through pinn-benutzer.js: loadFamilyDataFor() contains the areas
// (overlay) and familyDataStamp() changes with every area as well, so caches built on it stay correct.
//
// Fields of "familien_bereiche":
//   familie (relation, deleted together with the family), bereich (name of the area),
//   data (JSON: the keys of this area, exactly as they used to be in familien_daten), created, updated.
//   (Until 1.165 there were also "altbestand" / "altbestand_bis" – a 30-day copy of the move. Schema step 3
//   removes both fields, see dissolveAll.)
// Access only through the routes in bereiche.pb.js (collection API locked for everyone).
//
// The move (migrateFamily, at every start for all families and lazily on the first request):
//   1. Before anything is changed, the complete family record is written to
//      pb_data/pinn_umzug/familien_daten_<family>_<date>.json (kept for BACKUP_DAYS days). If that file
//      cannot be written, nothing is moved – the next start tries again.
//   2. In one transaction: the area record is created with the keys of this area and the keys are removed
//      from familien_daten.
//   3. Leftovers in familien_daten (e.g. from an imported old export) are added to the areas (takeLeftovers,
//      never deletes or overwrites anything) and then removed from the block.
//   4. Once the old record is empty, it is deleted (dropEmptyRecord).
//
// Family data dissolved (since 1.166.0, schema step 3 "Familiendaten abbauen"):
//   The app no longer reads or writes familien_daten – everything lives in the areas. The old safety net for
//   devices with an app from before the areas (absorb / overlay on reading, "known areas") is gone: the 30 days
//   after the last move ended on 22.11.2026. New families get their areas right away (seedNew), no family
//   record any more. The collection itself stays (locked, see pinn-benutzer.js) only so that an old data export
//   can still be imported: its family record is moved into the areas at the next start and then deleted.

const COL = "familien_bereiche";
const AREAS = {
    rezepte: ["recipes", "recipeFavorites", "recipeCategories", "recipeTrash", "recipeRatings", "recipeNotes", "recipeCollections", "recipeMeta"],
    essensplan: ["mealPlan"],
    einkauf: ["shoppingItems", "shoppingHistory", "shoppingLists", "shoppingTransferred", "shoppingPlans",
        "shoppingListOrder", "shoppingMealTarget", "shoppingIngredientRules", "shoppingCategoryOrder",
        "shoppingReceiptRules", "shoppingReceipts", "shoppingPrices"],
    vorrat: ["pantryItems", "pantryCategories", "pantryLocations", "pantrySettings"],
    pinnwand: ["pinboard"],
    listen: ["familyLists", "listTemplates"],
    schule: ["schoolProfiles", "schoolHomework", "schoolLetters", "schoolClosures"],
    haustiere: ["pets", "petLog"],
    ausleihe: ["loans"],
    abstimmung: ["eventPolls"],
    zuhause: ["houseMaintenance"],
    mitglieder: ["members"],
    notfall: ["emergencyPasses"],
    einstellungen: ["lastName", "wohnform", "themeColors", "darkMode", "defaultViewModeDesktop", "defaultViewScopeDesktop",
        "defaultViewModeMobile", "defaultViewScopeMobile", "categoryActive", "weatherLocation", "kitchenTools", "favoriteTabs",
        "guestHiddenViews", "documentCategories", "dashboardCounts", "dashboardWaste"],
    aufgaben: ["tasks", "doneTaskCleanupDays"],
    haushalt: ["rooms", "roomSchedules", "trashBins", "cleaningCategories", "smartDevices"],
    kalender: ["appleCalendar"],
};
// Other areas the bell needs to describe a change (a new meal gets the title of its recipe)
const CONTEXT = { essensplan: ["rezepte"], notfall: ["mitglieder"] };
// Keys of an area a guest account cannot change (the stored value is kept)
const GUEST_LOCKED = { einstellungen: ["guestHiddenViews", "dashboardCounts", "dashboardWaste"] };
const DATA_MAX = 50 * 1024 * 1024;   // same limit as the old familien_daten (recipe photos of old versions are embedded)
const BACKUP_DAYS = 30;               // backup files of the move in pb_data/pinn_umzug are kept this long
// Old default-view keys (before the desktop/mobile split) -> the keys of the settings area that replace them
const LEGACY_VIEW = {
    defaultViewMode: ["defaultViewModeDesktop", "defaultViewModeMobile"],
    defaultViewScope: ["defaultViewScopeDesktop", "defaultViewScopeMobile"],
};
const BACKUP_DIR = "/pb_data/pinn_umzug";
const CHECK_KEY = "pinnBereicheCheck_";  // app store: stamp of familien_daten at the last leftover check

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function parse(raw) {
    try { return require(`${__hooks}/calendar-sync.js`).parseRecordData(raw) || {}; } catch (e) { return {}; }
}
function parseOrNull(raw) {
    if (raw === null || raw === undefined || raw === "") return null;
    const v = parse(raw);
    return (v && typeof v === "object") ? v : null;
}
function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
// 0 and false are real values (e.g. doneTaskCleanupDays 0 = "remove at once", darkMode false) – an older
// device must not replace them with its own setting
function isEmptyVal(v) { return v === undefined || v === null || v === ""; }
function names() { return Object.keys(AREAS); }
function keysOf(name) { return AREAS[name] || []; }
function allKeys() {
    const out = [];
    names().forEach(n => keysOf(n).forEach(k => out.push(k)));
    return out;
}
function areaOfKey(key) {
    return names().find(n => keysOf(n).indexOf(key) >= 0) || "";
}
// Only the keys of an area that are really present
function pick(src, keys) {
    const out = {};
    if (!isObj(src)) return out;
    keys.forEach(k => { if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined) out[k] = src[k]; });
    return out;
}
function hasAny(src, keys) {
    return isObj(src) && keys.some(k => Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined);
}
// Apple ID and app password never belong in an area (they live encrypted in "apple_zugaenge",
// see pinn-apple.js). Changes obj in place. -> true if something was removed
function cleanArea(name, obj) {
    if (name !== "kalender" || !isObj(obj)) return false;
    try { return require(`${__hooks}/calendar-sync.js`).stripAppleSecrets(obj); } catch (e) { return false; }
}
function ymd(ms) {
    const d = new Date(ms);
    const p = (n) => (n < 10 ? "0" : "") + n;
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function today() { return ymd(Date.now()); }
function validFamily(id) { return /^[a-z0-9]{15}$/.test(String(id || "")); }
function stamp(familyId) {
    try { return require(`${__hooks}/pinn-benutzer.js`).familyDataStamp(familyId); } catch (e) { return ""; }
}
function storeGet(key) {
    try { return $app.store().get(key); } catch (e) { return null; }
}
function storeSet(key, val) {
    try { $app.store().set(key, val); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    const existing = findCol(COL);
    if (existing) return existing;
    const fam = findCol("familien");
    if (!fam) {
        console.log("[Bereiche] Sammlung \"familien\" fehlt noch - die Bereiche werden später eingerichtet.");
        return null;
    }
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "familie", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                { name: "bereich", type: "text", max: 40 },
                { name: "data", type: "json", maxSize: DATA_MAX },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: [
                "CREATE UNIQUE INDEX `idx_familien_bereiche_familie_bereich` ON `" + COL + "` (`familie`, `bereich`)",
            ],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Bereiche] Sammlung \"" + COL + "\" angelegt.");
    } catch (err) {
        console.log("[Bereiche] Sammlung nicht anlegbar: " + err.message);
        return null;
    }
    return findCol(COL);
}

// ---------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------
function areaRecord(familyId, name, app) {
    const a = app || $app;
    try { return a.findFirstRecordByFilter(COL, "familie = {:f} && bereich = {:b}", { f: String(familyId), b: String(name) }); } catch (e) { return null; }
}
// Names of the areas a family already has (small query, without the data)
function movedNames(familyId) {
    if (!familyId || !findCol(COL)) return [];
    try {
        const rows = arrayOf(new DynamicModel({ bereich: "" }));
        $app.db().newQuery("SELECT bereich FROM " + COL + " WHERE familie = {:f}").bind({ f: String(familyId) }).all(rows);
        return rows.map(r => String(r.bereich || "")).filter(n => !!AREAS[n]);
    } catch (e) { return []; }
}
function isMoved(familyId, name) {
    return movedNames(familyId).indexOf(name) >= 0;
}
// Data of several areas of a family as one object (e.g. { recipes, mealPlan, … })
function readMany(familyId, list) {
    const out = {};
    if (!familyId || !findCol(COL)) return out;
    (list || names()).forEach(n => {
        const rec = areaRecord(familyId, n);
        if (!rec) return;
        const d = parse(rec.get("data"));
        keysOf(n).forEach(k => { if (d[k] !== undefined) out[k] = d[k]; });
    });
    return out;
}
// Adds the areas to a family data object (for server functions that need several areas at once).
// names: only these areas (default: all moved ones)
function overlay(familyId, data, names) {
    const base = isObj(data) ? data : {};
    const moved = movedNames(familyId).filter(n => !Array.isArray(names) || names.indexOf(n) >= 0);
    if (!moved.length) return base;
    const extra = readMany(familyId, moved);
    Object.keys(extra).forEach(k => { base[k] = extra[k]; });
    return base;
}
// One value of an area as SQLite returns it (json_extract: text as is, lists/objects as JSON text), without
// parsing the area in JS. -> "" if the value is not there
function fieldText(familyId, name, key) {
    if (!familyId || !AREAS[name] || !/^[A-Za-z0-9_]+$/.test(String(key || "")) || !findCol(COL)) return "";
    const sql = "SELECT COALESCE((SELECT json_extract(data, '$." + key + "') FROM " + COL +
        " WHERE familie = {:f} AND bereich = {:b} LIMIT 1), '') AS t";
    try {
        const m = new DynamicModel({ t: "" });
        $app.db().newQuery(sql).bind({ f: String(familyId), b: String(name) }).one(m);
        return String(m.t === null || m.t === undefined ? "" : m.t);
    } catch (e) { return ""; }
}
// Kitchen tools of the family (for the public recipes) without parsing the whole family record
function kitchenToolsOf(familyId) {
    const t = fieldText(familyId, "einstellungen", "kitchenTools");
    if (!t) return [];
    try {
        const v = JSON.parse(t);
        return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
}
// Which area keys are still (or again) in familien_daten? Checked in SQLite, without parsing in JS.
function leftoverKeys(familyId) {
    const keys = allKeys().filter(k => /^[A-Za-z0-9_]+$/.test(k));
    if (!keys.length) return [];
    try {
        const fields = {};
        keys.forEach((k, i) => { fields["k" + i] = 0; });
        const m = new DynamicModel(fields);
        const cols = keys.map((k, i) => "(json_type(data, '$." + k + "') IS NOT NULL) AS k" + i).join(", ");
        $app.db().newQuery("SELECT " + cols + " FROM familien_daten WHERE familie = {:f} LIMIT 1").bind({ f: String(familyId) }).one(m);
        return keys.filter((k, i) => Number(m["k" + i]) === 1);
    } catch (e) { return []; }
}

// ---------------------------------------------------------------------------------------------
// Additive merge (never deletes, never overwrites): lists of objects are matched by their ID,
// missing entries are added and empty values of existing ones filled.
// ---------------------------------------------------------------------------------------------
function idOf(x) { return (isObj(x) && x.id !== undefined && x.id !== null && x.id !== "") ? String(x.id) : ""; }
function unionMerge(target, source, stats) {
    if (Array.isArray(target) && Array.isArray(source)) {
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
        source.forEach(x => { if (target.indexOf(x) < 0) { target.push(x); stats.n++; } });
        return target;
    }
    if (isObj(target) && isObj(source)) {
        Object.keys(source).forEach(k => {
            if (k === "__proto__" || k === "constructor" || k === "prototype") return; // never copy prototype keys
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

// ---------------------------------------------------------------------------------------------
// Backup before the move
// ---------------------------------------------------------------------------------------------
function backupFile(familyId, list) {
    return BACKUP_DIR + "/familien_daten_" + familyId + "_" + today() + "_" + (list || []).join("-") + ".json";
}
// -> true if the backup exists afterwards (or there is nothing to back up)
function backupFamilyData(familyId, rec, list) {
    if (!rec) return true;
    const path = backupFile(familyId, list);
    try { $os.stat(path); return true; } catch (e) { /* not there yet */ }
    try {
        $os.mkdirAll(BACKUP_DIR, 448); // 0700
        let text = "";
        try { text = toString(rec.get("data")); } catch (e) { text = ""; }
        if (!text || text.charAt(0) !== "{") text = JSON.stringify(parse(rec.get("data")));
        if (/"appleCalendar"/.test(text) && /"(email|appPassword)"/.test(text)) {
            // Never write old Apple credentials into the backup file
            const d = parse(text);
            if (cleanArea("kalender", d)) text = JSON.stringify(d);
        }
        $os.writeFile(path, text, 384); // 0600
        console.log("[Bereiche] Sicherung vor dem Umzug: " + path);
        return true;
    } catch (err) {
        console.log("[Bereiche] Sicherung vor dem Umzug nicht möglich (" + err.message + ") - Umzug verschoben.");
        return false;
    }
}
// Remove backups older than BACKUP_DAYS days
function cleanupBackups() {
    let entries = [];
    try { entries = $os.readDir(BACKUP_DIR); } catch (e) { return; }
    const limit = ymd(Date.now() - BACKUP_DAYS * 86400000);
    entries.forEach(en => {
        let n = "";
        try { n = String(en.name()); } catch (e) { n = ""; }
        const m = /^familien_daten_[a-z0-9]+_(\d{4}-\d{2}-\d{2})(_[a-z-]*)?\.json$/.exec(n);
        if (!m || m[1] >= limit) return;
        try { $os.remove(BACKUP_DIR + "/" + n); } catch (e) { /* ignore */ }
    });
}

// ---------------------------------------------------------------------------------------------
// Move
// ---------------------------------------------------------------------------------------------
// Creates the missing areas of a family (content from familien_daten, if there still is a record), takes
// leftovers over and deletes the old record once it is empty.
// -> { created: [names], leftovers: number, dropped: true/false, kept: [keys still in the old record] }
function migrateFamily(familyId) {
    const result = { created: [], leftovers: 0, dropped: false, kept: [] };
    if (!validFamily(familyId) || !ensureSchema()) return result;
    const missing = names().filter(n => movedNames(familyId).indexOf(n) < 0);
    if (missing.length) {
        let famRec = null;
        try { famRec = $app.findFirstRecordByFilter("familien_daten", "familie = {:f}", { f: String(familyId) }); } catch (e) { famRec = null; }
        const needsBackup = famRec && missing.some(n => hasAny(parse(famRec.get("data")), keysOf(n)));
        if (needsBackup && !backupFamilyData(familyId, famRec, missing)) return result;
        try {
            $app.runInTransaction((tx) => {
                let fr = null;
                try { fr = tx.findFirstRecordByFilter("familien_daten", "familie = {:f}", { f: String(familyId) }); } catch (e) { fr = null; }
                const data = fr ? parse(fr.get("data")) : {};
                let changed = false;
                const col = tx.findCollectionByNameOrId(COL);
                missing.forEach(n => {
                    if (areaRecord(familyId, n, tx)) return; // created in the meantime
                    const keys = keysOf(n);
                    const content = pick(data, keys);
                    cleanArea(n, content);
                    const rec = new Record(col);
                    rec.set("familie", String(familyId));
                    rec.set("bereich", n);
                    rec.set("data", content);
                    tx.save(rec);
                    keys.forEach(k => { if (Object.prototype.hasOwnProperty.call(data, k)) { delete data[k]; changed = true; } });
                    result.created.push(n);
                });
                if (fr && changed) {
                    fr.set("data", data);
                    tx.save(fr);
                }
            });
        } catch (err) {
            console.log("[Bereiche] Umzug für Familie " + familyId + " fehlgeschlagen: " + err.message);
            result.created = [];
            return result;
        }
        if (result.created.length) console.log("[Bereiche] Familie " + familyId + ": " + result.created.join(", ") + " in eigene Datensätze umgezogen.");
    }
    result.leftovers = takeLeftovers(familyId);
    const drop = dropEmptyRecord(familyId);
    result.dropped = drop.dropped;
    result.kept = drop.kept;
    return result;
}
// Deletes the old family record once nothing is left in it. Something the areas do not know (e.g. "finance"
// before the funds have taken it over, see pinn-kassen.js) keeps the record – nothing is ever thrown away.
// -> { dropped: true/false, kept: [keys] }
function dropEmptyRecord(familyId) {
    const out = { dropped: false, kept: [] };
    if (!validFamily(familyId)) return out;
    let rec = null;
    try { rec = $app.findFirstRecordByFilter("familien_daten", "familie = {:f}", { f: String(familyId) }); } catch (e) { rec = null; }
    if (!rec) return out;
    const data = parse(rec.get("data"));
    out.kept = Object.keys(isObj(data) ? data : {}).filter(k => data[k] !== undefined && data[k] !== null);
    if (out.kept.length) return out;
    try {
        $app.delete(rec);
        out.dropped = true;
        console.log("[Bereiche] Familie " + familyId + ": alter Familien-Datensatz (leer) entfernt.");
    } catch (err) {
        console.log("[Bereiche] Alter Familien-Datensatz nicht entfernbar: " + err.message);
    }
    return out;
}
// Creates all areas of a NEW family inside the transaction that creates the family (benutzer.pb.js).
// seed: start values, e.g. { members, lastName, wohnform } – each key goes into its own area.
function seedNew(tx, familyId, seed) {
    const col = tx.findCollectionByNameOrId(COL);
    const start = isObj(seed) ? seed : {};
    names().forEach(n => {
        const rec = new Record(col);
        rec.set("familie", String(familyId));
        rec.set("bereich", n);
        rec.set("data", pick(start, keysOf(n)));
        tx.save(rec);
    });
}
// Area keys that are (again) in familien_daten: add them to the areas, then remove them from the block
function takeLeftovers(familyId) {
    if (!leftoverKeys(familyId).length) return 0;
    const moved = movedNames(familyId);
    let added = 0;
    try {
        $app.runInTransaction((tx) => {
            let fr = null;
            try { fr = tx.findFirstRecordByFilter("familien_daten", "familie = {:f}", { f: String(familyId) }); } catch (e) { fr = null; }
            if (!fr) return;
            const data = parse(fr.get("data"));
            let changed = false;
            moved.forEach(n => {
                const keys = keysOf(n);
                if (!hasAny(data, keys)) return;
                const rec = areaRecord(familyId, n, tx);
                if (!rec) return;
                const stats = { n: 0 };
                const current = parse(rec.get("data"));
                const part = pick(data, keys);
                cleanArea(n, part);
                const merged = unionMerge(isObj(current) ? current : {}, part, stats);
                if (stats.n) { rec.set("data", merged); tx.save(rec); added += stats.n; }
                keys.forEach(k => { if (Object.prototype.hasOwnProperty.call(data, k)) { delete data[k]; changed = true; } });
            });
            if (changed) { fr.set("data", data); tx.save(fr); }
        });
    } catch (err) {
        console.log("[Bereiche] Reste aus den Familiendaten nicht übernehmbar: " + err.message);
        return 0;
    }
    if (added) console.log("[Bereiche] Familie " + familyId + ": " + added + " Einträge aus den Familiendaten ergänzt.");
    return added;
}
// ---------------------------------------------------------------------------------------------
// Clean-up of old keys in familien_daten (schema step 2, since 1.122.0)
// ---------------------------------------------------------------------------------------------
// Moves the old default-view keys into the settings area (only where the new key is still empty), then removes
// them from the family record. Before anything is changed the family record is written to
// pb_data/pinn_umzug (like the move). Safe to repeat. -> { moved: number of values, removed: [keys] }
function cleanLegacyFamily(familyId) {
    const result = { moved: 0, removed: [] };
    if (!validFamily(familyId)) return result;
    let famRec = null;
    try { famRec = $app.findFirstRecordByFilter("familien_daten", "familie = {:f}", { f: String(familyId) }); } catch (e) { famRec = null; }
    if (!famRec) return result;
    const legacy = Object.keys(LEGACY_VIEW).filter(k => Object.prototype.hasOwnProperty.call(parse(famRec.get("data")), k));
    if (!legacy.length) return result;
    if (!areaRecord(familyId, "einstellungen")) migrateFamily(familyId);
    if (!areaRecord(familyId, "einstellungen")) throw new Error("Bereich einstellungen fehlt für Familie " + familyId);
    if (!backupFamilyData(familyId, famRec, ["altlasten"])) throw new Error("Sicherung für Familie " + familyId + " nicht möglich");
    $app.runInTransaction((tx) => {
        const fr = tx.findFirstRecordByFilter("familien_daten", "familie = {:f}", { f: String(familyId) });
        const data = parse(fr.get("data"));
        const rec = areaRecord(familyId, "einstellungen", tx);
        if (!rec) throw new Error("Bereich einstellungen fehlt für Familie " + familyId);
        const current = parse(rec.get("data"));
        const area = isObj(current) ? current : {};
        let changed = false;
        legacy.forEach(k => {
            if (!Object.prototype.hasOwnProperty.call(data, k)) return;
            LEGACY_VIEW[k].forEach(target => {
                if (isEmptyVal(area[target]) && !isEmptyVal(data[k])) { area[target] = data[k]; changed = true; result.moved++; }
            });
            delete data[k];
            result.removed.push(k);
        });
        if (changed) { rec.set("data", area); tx.save(rec); }
        fr.set("data", data);
        tx.save(fr);
    });
    return result;
}
// All families; throws if one failed (the schema step is then not recorded and runs again at the next start)
function cleanLegacyAll() {
    if (!ensureSchema()) throw new Error("Sammlung familien_bereiche fehlt");
    let families = [];
    try { families = $app.findRecordsByFilter("familien", "", "created", 0, 0); } catch (e) { families = []; }
    let failed = 0;
    let moved = 0;
    let removed = 0;
    families.forEach(f => {
        try {
            const r = cleanLegacyFamily(f.id);
            moved += r.moved;
            removed += r.removed.length;
        } catch (e) {
            failed++;
            console.log("[Bereiche] Alte Ansichts-Einstellungen von Familie " + f.id + " nicht aufgeräumt: " + e.message);
        }
    });
    if (failed) throw new Error(failed + " Familie(n) nicht aufgeräumt");
    if (removed) console.log("[Bereiche] Alte Ansichts-Einstellungen aufgeräumt (" + removed + " Schlüssel, " + moved + " Werte übernommen).");
    return true;
}

// ---------------------------------------------------------------------------------------------
// Family data dissolved (schema step 3 "Familiendaten abbauen", since 1.166.0)
// ---------------------------------------------------------------------------------------------
// For every family: all areas there, leftovers taken over, empty old record deleted. Then the 30-day copies
// of the move ("altbestand", "altbestand_bis") are removed from the collection. A family whose old record
// still holds something unknown keeps it (log line) – the step still counts as done.
// Throws if the areas cannot be set up (the step is then not recorded and runs again at the next start).
function dissolveAll() {
    if (!ensureSchema()) throw new Error("Sammlung familien_bereiche fehlt");
    let families = [];
    try { families = $app.findRecordsByFilter("familien", "", "created", 0, 0); } catch (e) { families = []; }
    let dropped = 0;
    let failed = 0;
    families.forEach(f => {
        try {
            const r = migrateFamily(f.id);
            if (r.dropped) dropped++;
            if (movedNames(f.id).length < names().length) failed++;
            if (r.kept.length) console.log("[Bereiche] Familie " + f.id + ": alter Familien-Datensatz bleibt, er enthält noch " + r.kept.join(", ") + ".");
        } catch (e) {
            failed++;
            console.log("[Bereiche] Familie " + f.id + ": " + e.message);
        }
    });
    if (failed) throw new Error(failed + " Familie(n) ohne vollständige Bereiche");
    const col = findCol(COL);
    const gone = [];
    ["altbestand", "altbestand_bis"].forEach(n => {
        let has = false;
        try { has = !!col.fields.getByName(n); } catch (e) { has = false; }
        if (!has) return;
        col.fields.removeByName(n);
        gone.push(n);
    });
    if (gone.length) $app.save(col);
    console.log("[Bereiche] Familiendaten abgebaut: " + dropped + " alte(r) Datensatz/Datensätze entfernt" +
        (gone.length ? ", Kopien des Umzugs gelöscht" : "") + ".");
    return true;
}

// Removes Apple credentials that might have reached a calendar area before (safety net at every start)
function scrubSecrets() {
    if (!findCol(COL)) return;
    let recs = [];
    try { recs = $app.findRecordsByFilter(COL, "bereich = 'kalender'", "", 0, 0); } catch (e) { recs = []; }
    recs.forEach(rec => {
        try {
            let changed = false;
            const d = parseOrNull(rec.get("data"));
            if (d && cleanArea("kalender", d)) { rec.set("data", d); changed = true; }
            if (changed) {
                $app.save(rec);
                console.log("[Bereiche] Alte Apple-Zugangsdaten aus der Kalender-Auswahl entfernt.");
            }
        } catch (err) { console.log("[Bereiche] Kalender-Auswahl nicht bereinigt: " + err.message); }
    });
}
function migrateAll() {
    if (!ensureSchema()) return;
    let families = [];
    try { families = $app.findRecordsByFilter("familien", "", "created", 0, 0); } catch (e) { families = []; }
    families.forEach(f => {
        try { migrateFamily(f.id); } catch (e) { console.log("[Bereiche] Familie " + f.id + ": " + e.message); }
    });
    try { cleanupBackups(); } catch (e) { console.log("[Bereiche] Aufräumen: " + e.message); }
    try { scrubSecrets(); } catch (e) { console.log("[Bereiche] Kalender-Auswahl: " + e.message); }
}
// Makes sure a family has all its areas (server functions that change an area call this first)
function ensureMoved(familyId) {
    if (!validFamily(familyId)) return false;
    if (movedNames(familyId).length < names().length) migrateFamily(familyId);
    return movedNames(familyId).length === names().length;
}
// Before answering: missing areas or leftovers? Only checked again when the family data stamp has changed.
function ensureFamily(familyId) {
    const s = stamp(familyId);
    const key = CHECK_KEY + familyId;
    if (s && storeGet(key) === s && movedNames(familyId).length === names().length) return;
    migrateFamily(familyId);
    storeSet(key, stamp(familyId));
}

// ---------------------------------------------------------------------------------------------
// For the app
// ---------------------------------------------------------------------------------------------
// stand: { <area>: '<updated>' } of the device -> [{ name, keys, updated, data? }] (data only if changed)
function list(familyId, stand) {
    ensureFamily(familyId);
    const known = isObj(stand) ? stand : {};
    const out = [];
    names().forEach(n => {
        const rec = areaRecord(familyId, n);
        if (!rec) return;
        const updated = rec.getString("updated");
        const item = { name: n, keys: keysOf(n).slice(), updated: updated };
        if (known[n] !== updated) item.data = pick(parse(rec.get("data")), keysOf(n));
        out.push(item);
    });
    return out;
}
// body: { bereich, expectedUpdated, data }, opts: { guest } -> { status, body, previous, saved }
function save(familyId, body, opts) {
    const name = String((body && body.bereich) || "");
    if (!AREAS[name]) return { status: 400, body: { error: "Unbekannter Bereich.", gone: true } };
    if (!body || !isObj(body.data)) return { status: 400, body: { error: "data fehlt." } };
    const incoming = pick(body.data, keysOf(name));
    cleanArea(name, incoming);
    let size = 0;
    try { size = JSON.stringify(incoming).length; } catch (e) { size = DATA_MAX + 1; }
    if (size > DATA_MAX) return { status: 413, body: { error: "Die Daten sind zu groß." } };
    if (!areaRecord(familyId, name)) migrateFamily(familyId);
    let result = null;
    let previous = null;
    $app.runInTransaction((tx) => {
        const rec = areaRecord(familyId, name, tx);
        if (!rec) { result = { status: 409, body: { conflict: true, updated: "", data: {} } }; return; }
        const current = rec.getString("updated");
        if (body.expectedUpdated !== undefined && String(body.expectedUpdated || "") !== current) {
            result = { status: 409, body: { conflict: true, updated: current, data: pick(parse(rec.get("data")), keysOf(name)) } };
            return;
        }
        previous = pick(parse(rec.get("data")), keysOf(name));
        // A key the app did not send at all (an app that does not know it yet, e.g. an open window of an older
        // version) keeps its stored value - otherwise saving there would delete newer keys (since 1.169.0)
        keysOf(name).forEach(k => {
            if (!Object.prototype.hasOwnProperty.call(incoming, k) && previous[k] !== undefined) incoming[k] = previous[k];
        });
        if (opts && opts.guest) {
            // A guest cannot change these keys: keep what is stored
            (GUEST_LOCKED[name] || []).forEach(k => {
                if (previous[k] !== undefined) incoming[k] = previous[k];
                else delete incoming[k];
            });
        }
        rec.set("data", incoming);
        tx.save(rec);
        result = { status: 200, body: { success: true, updated: rec.getString("updated") } };
    });
    return { status: result.status, body: result.body, previous: previous, saved: result.status === 200 ? incoming : null, name: name };
}
// Changes one area on the server itself (e.g. voice control). fn(data) changes data in place and returns
// true if something changed. -> { changed, before, after } (before/after: the area keys only)
function updateArea(familyId, name, fn) {
    if (!AREAS[name]) throw new Error("Unbekannter Bereich.");
    if (!areaRecord(familyId, name)) migrateFamily(familyId);
    const out = { changed: false, before: null, after: null };
    $app.runInTransaction((tx) => {
        const rec = areaRecord(familyId, name, tx);
        if (!rec) throw new Error("Bereich " + name + " fehlt.");
        const data = pick(parse(rec.get("data")), keysOf(name));
        out.before = JSON.parse(JSON.stringify(data));
        if (!fn(data)) return;
        cleanArea(name, data);
        rec.set("data", pick(data, keysOf(name)));
        tx.save(rec);
        out.changed = true;
        out.after = data;
    });
    return out;
}
// Latest change of any area of a family (part of pinn-benutzer.familyDataStamp)
function areasStamp(familyId) {
    if (!familyId || !findCol(COL)) return "";
    try {
        const m = new DynamicModel({ u: "", n: 0 });
        $app.db().newQuery("SELECT COALESCE(MAX(updated), '') AS u, COUNT(*) AS n FROM " + COL + " WHERE familie = {:f}").bind({ f: String(familyId) }).one(m);
        return String(m.n || 0) + ":" + String(m.u || "");
    } catch (e) { return ""; }
}
// After a successful save: public recipes, the board and the bell (notifications about new meals, items …)
function afterSave(familyId, name, previous, saved, auth) {
    if (!saved) return;
    if (name === "rezepte") {
        try {
            require(`${__hooks}/pinn-rezepte.js`).syncFamily(familyId, { recipes: saved.recipes || [], kitchenTools: kitchenToolsOf(familyId) });
        } catch (err) { console.log("[Rezepte] Abgleich öffentlicher Rezepte fehlgeschlagen: " + err.message); }
    }
    if (name === "einstellungen" && JSON.stringify((previous && previous.kitchenTools) || null) !== JSON.stringify(saved.kitchenTools || null)) {
        // Kitchen tools are part of the public recipes
        try { syncPublicRecipes(familyId, saved.kitchenTools); }
        catch (err) { console.log("[Rezepte] Abgleich öffentlicher Rezepte fehlgeschlagen: " + err.message); }
    }
    // Areas of add-ons (since 1.172.0, e.g. the board of the add-on "pinnwand"): the add-on evaluates them itself (push messages)
    try { require(`${__hooks}/pinn-erweiterungen.js`).areaSaved(name, familyId, saved, auth ? auth.id : ""); }
    catch (err) { console.log("[Add-ons] Evaluation after saving failed: " + err.message); }
    try {
        // Context areas only where needed (a new meal gets the title of its recipe). A key that was not
        // stored before counts as unchanged – otherwise everything in it would be reported as new.
        const others = readMany(familyId, CONTEXT[name] || []);
        const prev = Object.assign({}, previous || {});
        Object.keys(saved).forEach(k => { if (prev[k] === undefined) prev[k] = saved[k]; });
        const oldView = Object.assign({}, others, prev);
        const newView = Object.assign({}, others, saved);
        require(`${__hooks}/pinn-hinweise.js`).afterSave(familyId, oldView, newView, auth);
    } catch (err) { console.log("[Hinweise] Auswertung nach dem Speichern fehlgeschlagen: " + err.message); }
}
// Public recipes after a change of the kitchen tools (settings area)
function syncPublicRecipes(familyId, kitchenTools) {
    const recipes = readMany(familyId, ["rezepte"]).recipes || [];
    require(`${__hooks}/pinn-rezepte.js`).syncFamily(familyId, { recipes: recipes, kitchenTools: Array.isArray(kitchenTools) ? kitchenTools : kitchenToolsOf(familyId) });
}

// ---------------------------------------------------------------------------------------------
// HTTP helpers (route handlers run isolated – see bereiche.pb.js)
// ---------------------------------------------------------------------------------------------
function httpSend(e, status, obj) {
    let text = "";
    try { text = JSON.stringify(obj); }
    catch (err) {
        console.log("[Bereiche] Antwort nicht umwandelbar: " + err.message);
        status = 500;
        text = JSON.stringify({ error: "Antwort nicht umwandelbar: " + err.message });
    }
    try { e.response.header().set("Cache-Control", "no-store"); } catch (err) { /* ignore */ }
    return e.string(status, text);
}
function httpBody(e) {
    try { const b = e.requestInfo().body; return (b && typeof b === "object") ? b : {}; } catch (err) { return {}; }
}
function httpFamily(e) {
    try { return require(`${__hooks}/pinn-benutzer.js`).familyOf(e); } catch (err) { return ""; }
}
function httpFail(e, where, ex, status) {
    const msg = (ex && ex.message) ? ex.message : String(ex || "Unbekannter Fehler");
    console.log("[Bereiche] " + where + ": " + msg);
    return httpSend(e, status || 500, { error: msg });
}

module.exports = {
    COL, AREAS, BACKUP_DAYS, GUEST_LOCKED,
    ensureSchema, migrateAll, migrateFamily, ensureFamily, ensureMoved, seedNew, dropEmptyRecord, cleanupBackups, takeLeftovers,
    cleanLegacyFamily, cleanLegacyAll, dissolveAll,
    names, keysOf, allKeys, areaOfKey, cleanArea, scrubSecrets, movedNames, isMoved, readMany, overlay, fieldText, kitchenToolsOf, leftoverKeys,
    list, save, afterSave, syncPublicRecipes, unionMerge, updateArea, areasStamp,
    httpSend, httpBody, httpFamily, httpFail,
};
