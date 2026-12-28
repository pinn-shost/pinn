/* pinn. – database schema: start-up checks and versioned migrations (pb_hooks/pinn-schema.js, since 1.110.0)

   Until 1.109 every module created or extended its collections in its own onBootstrap handler, in no defined
   order. Since 1.110 this file is the one place for the database schema, in two parts:

   CHECKS – idempotent "make sure it exists" functions of the modules (create a missing collection, add a missing
     field, lock the access rules again). They run on EVERY start, in the order listed (dependencies first), so a
     damaged or half-restored database repairs itself as before.
   MIGRATIONS – one-time changes with a version number (the schema version). Each step runs exactly once and is
     recorded in the locked collection "pinn_schema" (version, name, app version, duration). This is where
     anything goes that must not run twice or cannot be expressed as a check: renaming or removing fields,
     moving or cleaning up data, dropping old collections.

   How it runs
   - schema.pb.js calls ensureCurrent() at start. Every other onBootstrap handler that works with the database
     calls ensureCurrent() first as well. PocketBase runs the start-up part of onBootstrap handlers in reverse
     file order, so whichever handler comes first does the work (checks, then pending migrations); the result
     is kept in $app.store() and all later calls return it at once.
   - Migrations run in ascending order after the checks. A step that throws (or returns false) is not recorded,
     is logged to the console and the admin error log, and stops all later steps. The next start tries again –
     so every step has to be safe to repeat after a partial run.
   - A database with a schema version newer than this code (an older pinn. on top of a newer database) is left
     alone: no migration runs, a warning goes to the admin error log. The checks still run (they only add).
   - Restoring a backup brings back its own "pinn_schema"; steps newer than the backup run again on the next
     start. Updates (button or pinn-setup.sh) always make a backup first.

   Adding a database change (contributors)
   - New collection or new field: add it to the module's ensure function. If it is a new module, add its ensure
     function to CHECKS (check-hooks.js fails when a module that creates collections or fields is missing there).
   - Anything else: append a step to MIGRATIONS with the next version number and a short name, e.g.
       { version: 99, name: "remove-old-view", up: () => cleanupOldView() },
     Never change, reorder or remove a step that was released – add a new one instead. Inside a step use
     $app.runInTransaction((txApp) => { … }) for data changes and only txApp inside it (using $app inside a
     transaction blocks SQLite); keep a backup copy of anything you delete or rewrite.
   - node .github/scripts/check-hooks.js checks both lists and runs the runner against a simulated database. */

const COL = "pinn_schema";
const STATE_KEY = "pinnSchemaState";

// ---------------------------------------------------------------------------------------------
// Start-up checks – every start, in this order. A check fails when it throws or returns false/null.
// ---------------------------------------------------------------------------------------------
function checks() {
    return [
        // Error log first, so every later check can report into it
        ["errorlog", () => require(`${__hooks}/pinn-errorlog.js`).ensureSchema()],
        // Profiles, families, family data, main admin, access rules (also the dashboard collections)
        ["profiles", () => require(`${__hooks}/pinn-users.js`).ensureSchema()],
        ["system", () => require(`${__hooks}/pinn-system.js`).ensureSchema()],
        ["design", () => require(`${__hooks}/pinn-design.js`).ensureField()],
        ["areas", () => require(`${__hooks}/pinn-areas.js`).ensureSchema()],
        ["sessions", () => require(`${__hooks}/pinn-sessions.js`).ensureSchema()],
        ["dashboard", () => require(`${__hooks}/pinn-dashboard.js`).ensureSchema()],
        ["push", () => require(`${__hooks}/pinn-push.js`).ensurePushCollections()],
        ["notices", () => require(`${__hooks}/pinn-notices.js`).ensureSchema()],
        // Calendar: credentials and accounts before the calendar collections
        ["apple", () => require(`${__hooks}/pinn-apple.js`).ensureCollection()],
        ["google", () => require(`${__hooks}/pinn-google.js`).ensureCollection()],
        ["calendar-accounts", () => require(`${__hooks}/pinn-calendar-accounts.js`).ensureCollection()],
        ["calendars", () => require(`${__hooks}/pinn-calendars.js`).ensureSchema()],
        ["tasks", () => require(`${__hooks}/pinn-tasks.js`).ensureSchema()],
        // Finances: bookings and receipts need their "kasse" field before the cash boxes take them over
        // (funds.pb.js then moves old data into cash boxes and sets the document rules once more)
        ["finance", () => require(`${__hooks}/pinn-finance.js`).ensureSchema()],
        ["contracts", () => require(`${__hooks}/pinn-contracts.js`).ensureSchema()],
        ["funds", () => require(`${__hooks}/pinn-funds.js`).ensureSchema()],
        ["documents", () => require(`${__hooks}/pinn-documents.js`).ensureSchema()],
        ["quotes", () => require(`${__hooks}/pinn-quotes.js`).ensureSchema()],
        ["recipes", () => require(`${__hooks}/pinn-recipes.js`).ensureSchema()],
        ["waste", () => require(`${__hooks}/pinn-waste.js`).ensureSchema()],
        // SOS (core since 1.175.0; the collection "ortung" belongs to the add-on "Location" since then)
        ["sos", () => require(`${__hooks}/pinn-sos.js`).ensureSchema()],
        ["smarthome", () => require(`${__hooks}/pinn-smarthome.js`).ensureSchema()],
        ["residence", () => require(`${__hooks}/pinn-residence.js`).ensureSchema()],
        ["banner", () => require(`${__hooks}/pinn-banner.js`).ensureSchema()],
        ["trash", () => require(`${__hooks}/pinn-trash.js`).ensureSchema()],
        ["invites", () => require(`${__hooks}/pinn-invites.js`).ensureSchema()],
    ];
}

function runChecks() {
    const failed = [];
    checks().forEach(([label, fn]) => {
        let res, msg = "";
        try { res = fn(); } catch (err) { msg = err.message; }
        if (!msg && (res === false || res === null)) msg = "not set up";
        if (!msg) return;
        failed.push(label);
        const text = "Database set-up “" + label + "” failed: " + msg;
        console.log("[Schema] " + text);
        report("error", text);
    });
    return failed;
}

// ---------------------------------------------------------------------------------------------
// Migrations – append only (see the header)
// ---------------------------------------------------------------------------------------------
// Collections that exist in every installation from 1.110 on (google_client only once a client is stored in the app)
const BASELINE_COLLECTIONS = [
    "profiles", "families", "family_data", "family_areas", "recipe_images", "public_recipes",
    "error_log", "sessions", "dashboard_devices", "dashboard_backgrounds", "push_subscriptions", "push_messages",
    "notices", "apple_credentials", "google_credentials", "calendar_accounts", "calendars", "calendar_events",
    "tasks", "household_history", "expenses", "finance_documents", "funds", "documents", "quotes",
    "pinnwand_bilder", "waste_calendars", "ortung", "smarthome_credentials", "sprache_zugaenge", "residence",
];

// Step 1: the starting point of the schema version – the database as of 1.110, set up by the checks
function baseline() {
    // collections that left the core with an add-on (since 1.172.0) are created by the add-on - not required here
    let carved = [];
    try { carved = require(`${__hooks}/pinn-addons.js`).carvedCollections(); } catch (e) { carved = []; }
    if (!Array.isArray(carved)) carved = [];
    const missing = BASELINE_COLLECTIONS.filter(name => carved.indexOf(name) < 0 && !findCol(name));
    if (missing.length) throw new Error("Collection(s) missing: " + missing.join(", "));
    return true;
}


// ---------------------------------------------------------------------------------------------
// English names (pinn. 2.0.0): collections and fields are renamed BEFORE the checks run – a check would otherwise
// create an empty collection with the new name next to the old one. Repeatable on every start (e.g. after an old
// backup was restored): a collection is renamed while the old one exists and the new one does not, a field while the
// old field exists and the new one does not. Rules and indexes are rewritten in the same save. All in one transaction.
// [former name, new name, { former field: new field }]
// ---------------------------------------------------------------------------------------------
const RENAMES = [
    // profiles, families and funds first: the rules of the others refer to them (@request.auth.family, @collection.funds)
    ["benutzer", "profiles", { rolle: "role", familie: "family", mitglied: "member", push_einstellungen: "push_settings", systemrechte: "system_rights", design_einstellungen: "design_settings" }],
    ["familien", "families", { kalender: "calendar" }],
    ["kassen", "funds", { familie: "family", farbe: "color", art: "kind", mitglieder: "members", alle: "all_members", besitzer: "owner", aufteilen: "split_costs", daten: "data", sicherung: "backup", sicherung_tag: "backup_day", altbestand: "legacy", altbestand_stufe: "legacy_level", gaeste: "guests" }],
    ["protokoll", "error_log", { bereich: "area", stufe: "level", meldung: "message", familie: "family", benutzer: "profile", schluessel: "key", anzahl: "count", zuletzt: "last_seen", behoben: "fixed" }],
    ["familien_daten", "family_data", { familie: "family" }],
    ["rezept_bilder", "recipe_images", { bild: "image", familie: "family" }],
    ["dashboard_geraete", "dashboard_devices", { familie: "family", schluessel: "key", erstellt_von: "created_by", zuletzt: "last_seen", kennung: "device_cookie", merkmal: "device_hash" }],
    ["dashboard_hintergruende", "dashboard_backgrounds", { familie: "family", stil: "style", bild: "image", stand: "revision", geaendert_von: "changed_by" }],
    ["familien_bereiche", "family_areas", { familie: "family", bereich: "area" }],
    ["sitzungen", "sessions", { benutzer: "profile", familie: "family", geraet_id: "device_id", kennung: "device_cookie", merkmal: "device_hash", typ: "type", eigenname: "custom_name", art: "kind", gebunden: "bound", zuletzt: "last_seen" }],
    ["push_abos", "push_subscriptions", { benutzer: "profile", geraet: "device" }],
    ["push_nachrichten", "push_messages", { abo: "subscription", titel: "title", bild: "image" }],
    ["hinweise", "notices", { art: "kind", ziel: "target", typ: "type", wer: "who", mitglied: "member", titel: "title", anzahl: "count", eintraege: "entries", an: "recipients", bis: "until", familie: "family" }],
    ["apple_zugaenge", "apple_credentials", { familie: "family", passwort: "password" }],
    ["google_zugaenge", "google_credentials", { familie: "family", konto: "account" }],
    ["kalender_konten", "calendar_accounts", { benutzer: "profile", art: "kind", konto: "account", geheimnis: "secret" }],
    ["kalender_eigene", "calendars", { familie: "family", besitzer: "owner", farbe: "color", geteilt: "shared", quelle: "source", extern: "external", extern_name: "external_name", nur_lesen: "read_only" }],
    ["kalender_termine", "calendar_events", { familie: "family", kalender: "calendar", extern: "external" }],
    ["haushalt_verlauf", "household_history", { regel: "rule", titel: "title", aufgabe: "task", faellig: "due", zustaendig: "assignee", erledigt_von: "done_by", familie: "family" }],
    ["aufgaben", "tasks", { titel: "title", notizen: "notes", faellig: "due", von: "time_from", bis: "until", erledigt: "done", erledigt_am: "done_at", haushalt: "household", verpasst: "missed", erinnerung: "reminder", familie: "family" }],
    ["ausgaben", "expenses", { betrag: "amount", datum: "date", kategorie: "category", titel: "title", laden: "shop", liste: "list", artikel: "item", bezahlt_von: "paid_by", notiz: "note", erstellt_von: "created_by", bezug: "reference", kasse: "fund", aufteilung: "split", familie: "family" }],
    ["finanz_dokumente", "finance_documents", { datei: "file", bezug: "reference", typ: "type", datum: "date", groesse: "size", erstellt_von: "created_by", familie: "family" }],
    ["dokumente", "documents", { dateien: "files", titel: "title", kategorie: "category", mitglied: "member", datum: "date", aussteller: "issuer", betrag: "amount", kaufdatum: "purchase_date", gewaehrleistung_bis: "statutory_warranty_until", garantie_bis: "warranty_until", gueltig_bis: "valid_until", erinnern: "remind", notiz: "note", groesse: "size", erstellt_von: "created_by", sichtbar: "visible", kasse: "fund", familie: "family" }],
    ["kurse", "quotes", { waehrung: "currency", kurs: "price", kurs_datum: "price_date", vortag: "prev_close", quelle: "source", abgerufen: "fetched", verlauf: "history", verlauf_ab: "history_from", verlauf_geprueft: "history_checked", versuch: "attempt", fehler: "error" }],
    ["oeffentliche_rezepte", "public_recipes", { familie: "family", rezept_id: "recipe_id", herkunft: "origin", bild_id: "image_id", titel: "title" }],
    ["muellkalender", "waste_calendars", { familie: "family", daten: "data" }],
    ["sos_alarme", "sos_alarms", { familie: "family", daten: "data" }],
    ["smarthome_zugaenge", "smarthome_credentials", { familie: "family", daten: "data" }],
    ["zuhause", "residence", { familie: "family", daten: "data" }],
    ["banner_bilder", "banner_images", { familie: "family", schluessel: "key", art: "kind", bild: "image", stand: "revision", geaendert_von: "changed_by" }],
];
const RENAMED_COLLECTIONS = {};
const RENAMED_FIELDS = {};
RENAMES.forEach(([from, to, fields]) => {
    RENAMED_COLLECTIONS[from] = to;
    Object.keys(fields).forEach(f => { RENAMED_FIELDS[f] = fields[f]; });
});
function own(map, key) { return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null; }
// Filter/rule expression: names outside quotes and outside {:params}; "@collection.<name>" too
// One name of an expression ("familie", "@request.auth.familie", "@collection.kassen:k.alle", "k.alle")
function renameToken(token, onlyRefs, alias) {
    const parts = token.split(".");
    if (parts[0] === "@request") {
        // @request.auth.<field of the profiles>; body/query/headers are the request itself
        // @request.body.<field> is a field of the collection itself: renamed with it (not for add-on collections)
        if (parts[1] === "body" && !onlyRefs) return parts.slice(0, 2).concat(parts.slice(2).map(fieldWithModifier)).join(".");
        if (parts[1] !== "auth") return token;
        return parts.slice(0, 2).concat(parts.slice(2).map(fieldWithModifier)).join(".");
    }
    if (parts[0] === "@collection") {
        const nameAndAlias = String(parts[1] || "").split(":");
        const to = own(RENAMED_COLLECTIONS, nameAndAlias[0]);
        if (nameAndAlias[1]) alias[nameAndAlias[1]] = !!to || (!onlyRefs && RENAMES.some(r => r[1] === nameAndAlias[0]));
        const renamed = !!to || (!onlyRefs && RENAMES.some(r => r[1] === nameAndAlias[0]));
        return ["@collection", (to || nameAndAlias[0]) + (nameAndAlias[1] ? ":" + nameAndAlias[1] : "")]
            .concat(parts.slice(2).map(p => (renamed ? fieldWithModifier(p) : p))).join(".");
    }
    // "alias.field" of a @collection join
    if (parts.length > 1 && Object.prototype.hasOwnProperty.call(alias, parts[0])) {
        return alias[parts[0]] ? [parts[0]].concat(parts.slice(1).map(fieldWithModifier)).join(".") : token;
    }
    if (onlyRefs) return token;
    return parts.map(fieldWithModifier).join(".");
}
function fieldWithModifier(p) {
    const name = p.split(":")[0];
    const to = own(RENAMED_FIELDS, name);
    return to ? to + p.slice(name.length) : p;
}
function renameInExpression(s, onlyRefs) {
    if (!s) return s;
    let out = "", i = 0;
    const text = String(s);
    const collectionAlias = {};
    while (i < text.length) {
        const ch = text[i];
        if (ch === "\"" || ch === "'") {
            const j = text.indexOf(ch, i + 1);
            out += text.slice(i, j < 0 ? text.length : j + 1);
            i = j < 0 ? text.length : j + 1;
            continue;
        }
        if (ch === "{" && text[i + 1] === ":") {
            const j = text.indexOf("}", i);
            if (j < 0) { out += text.slice(i); break; }
            out += text.slice(i, j + 1);
            i = j + 1;
            continue;
        }
        const m = /^[A-Za-z_@][A-Za-z0-9_.@:]*/.exec(text.slice(i));
        if (m) {
            // onlyRefs (collections of add-ons, not renamed here): only names that point to renamed collections –
            // @request.auth.<field> (the profiles) and @collection.<renamed>…; the add-on's own fields keep their names
            out += renameToken(m[0], onlyRefs, collectionAlias);
            i += m[0].length;
            continue;
        }
        out += ch;
        i++;
    }
    return out;
}
// "CREATE INDEX `idx_x` ON `benutzer` (`familie`, `username`)" → new table and column names (the index name stays)
function renameInIndex(sql) {
    const text = String(sql || "");
    const on = /^(.*?\bON\s+)`?([A-Za-z0-9_]+)`?(\s*\()([\s\S]*)$/i.exec(text);
    if (!on) return text;
    const cols = on[4].replace(/`?\b([A-Za-z_][A-Za-z0-9_]*)\b`?/g, (all, name) => {
        const to = own(RENAMED_FIELDS, name);
        return to ? (all.charAt(0) === "`" ? "`" + to + "`" : to) : all;
    });
    const table = own(RENAMED_COLLECTIONS, on[2]) || on[2];
    return on[1] + (text.indexOf("`" + on[2] + "`") >= 0 ? "`" + table + "`" : table) + on[3] + cols;
}
// New collections whose content may be dropped when the old one is renamed onto them (only log entries)
const DISPOSABLE_TARGETS = ["error_log"];
const RULE_NAMES = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule", "authRule", "manageRule"];
// Rules of a collection are Go string pointers: in the JS hooks typeof gives "object", not "string" (null = no rule).
// Read them through ruleText(), otherwise the rules are skipped while the fields are renamed (2.0.0 sign-in bug).
function ruleText(v) { return (v === null || v === undefined) ? "" : String(v); }
function countIn(tx, name) {
    try { return tx.countRecords(name); } catch (e) { return -1; }
}
// Returns the list of renamed collections; throws when the data would be at risk (then nothing is changed)
function renameToEnglish() {
    const pending = RENAMES.filter(([from, to]) => {
        const oldCol = findCol(from);
        return !!oldCol || !!(findCol(to) && pendingFields(findCol(to)).length);
    });
    if (!pending.length) return [];
    const done = [];
    $app.runInTransaction(tx => {
        const find = n => { try { return tx.findCollectionByNameOrId(n); } catch (e) { return null; } };
        RENAMES.forEach(([from, to, fields]) => {
            let col = find(from);
            const target = find(to);
            if (col && target) {
                // the new name exists already (e.g. created by a check of an earlier start): only an EMPTY one may go.
                // Exception: a new error log – a failed start writes its message there, the old log is kept instead.
                if (DISPOSABLE_TARGETS.indexOf(to) < 0 && countIn(tx, to) !== 0) throw new Error("both \"" + from + "\" and \"" + to + "\" contain data");
                tx.delete(target);
            }
            if (!col) col = target;
            if (!col) return;
            let changed = false;
            if (col.name !== to) { col.name = to; changed = true; }
            // every field with a former name – also fields that only older installations have (e.g. "kasse" of
            // finanz_dokumente, added later): the code uses one English name per former name everywhere
            Object.keys(Object.assign({}, RENAMED_FIELDS, fields)).forEach(f => {
                const to = own(fields, f) || own(RENAMED_FIELDS, f);
                const field = col.fields.getByName(f);
                if (!field || col.fields.getByName(to)) return;
                field.name = to;
                changed = true;
            });
            RULE_NAMES.forEach(r => {
                const v = ruleText(col[r]);
                if (v) {
                    const nv = renameInExpression(v);
                    if (nv !== v) { col[r] = nv; changed = true; }
                }
            });
            const idx = Array.isArray(col.indexes) ? col.indexes : [];
            const nidx = idx.map(renameInIndex);
            if (nidx.some((x, i) => x !== idx[i])) { col.indexes = nidx; changed = true; }
            if (changed) { tx.save(col); done.push(to); }
        });
        // rules of all other collections (add-ons) that refer to the profiles or to renamed collections
        let all = [];
        try { all = tx.findAllCollections(); } catch (e) { all = []; }
        const renamedTo = RENAMES.map(r => r[1]);
        all.forEach(col => {
            if (!col || renamedTo.indexOf(col.name) >= 0 || String(col.name).charAt(0) === "_") return;
            let changed = false;
            RULE_NAMES.forEach(r => {
                const v = ruleText(col[r]);
                if (v) {
                    const nv = renameInExpression(v, true);
                    if (nv !== v) { col[r] = nv; changed = true; }
                }
            });
            if (changed) { tx.save(col); done.push(col.name); }
        });
    });
    return done;
}
// ---------------------------------------------------------------------------------------------
// English area names and values (2.0.0, stage D2) – right after renameToEnglish(), before the checks: the
// code looks areas up by their English name and would otherwise create empty ones next to the old records.
// Repeatable on every start, in one transaction (raw SQL – no record hooks run, nothing else is touched):
//   - family_areas.area: former name -> English. A family that has the area under both names keeps the one
//     with data (an empty duplicate is removed); both with data -> error, nothing is changed.
//   - fixed values of fields (pinn-former.js VALUE_FIELDS), the options of select fields (profiles.role) first
//   - rules of ALL collections (also add-ons): role comparisons ("@request.auth.role != 'gast'")
// Returns a short list of what was changed.
// ---------------------------------------------------------------------------------------------
const EMPTY_DATA = "(data IS NULL OR data = '' OR data = '{}' OR data = 'null')";
function sqlCount(tx, sql, params) {
    const m = new DynamicModel({ n: 0 });
    tx.db().newQuery(sql).bind(params || {}).one(m);
    return Number(m.n) || 0;
}
function sqlRun(tx, sql, params) {
    tx.db().newQuery(sql).bind(params || {}).execute();
}
const ROLE_COMPARE = /((?:@request\.auth\.|@request\.body\.|@collection\.[A-Za-z0-9_]+(?::[A-Za-z0-9_]+)?\.|\b)role(?::[A-Za-z]+)?\s*(?:\?)?(?:!=|=|!~|~)\s*)(['"])([^'"]*)\2/g;
// Options of a select field as a JS list (PocketBase hands over a Go slice; other fields have none)
function optionList(field) {
    const out = [];
    let v = null;
    try { v = field.values; } catch (e) { v = null; }
    if (!v || typeof v.length !== "number") return out;
    for (let i = 0; i < v.length; i++) out.push(String(v[i]));
    return out;
}
function renameRuleValues(expr) {
    if (typeof expr !== "string" || !expr) return expr;
    const former = require(`${__hooks}/pinn-former.js`);
    return expr.replace(ROLE_COMPARE, (all, head, q, v) => head + q + former.value("role", v) + q);
}
function valuesPending() {
    const former = require(`${__hooks}/pinn-former.js`);
    const areas = findCol("family_areas");
    const out = [];
    if (areas) {
        const old = Object.keys(former.AREA_NAMES);
        try {
            const rows = arrayOf(new DynamicModel({ area: "" }));
            $app.db().newQuery("SELECT DISTINCT area FROM family_areas").all(rows);
            if (rows.some(r => old.indexOf(String(r.area)) >= 0)) out.push("family_areas");
        } catch (e) { /* checked again inside the transaction */ }
    }
    former.VALUE_FIELDS.forEach(([col, field, map]) => {
        const c = findCol(col);
        if (!fieldOf(c, field)) return;
        const olds = Object.keys(map);
        try {
            const n = new DynamicModel({ n: 0 });
            const params = {};
            olds.forEach((o, i) => { params["v" + i] = o; });
            $app.db().newQuery("SELECT COUNT(*) AS n FROM `" + col + "` WHERE `" + field + "` IN (" +
                olds.map((o, i) => "{:v" + i + "}").join(", ") + ")").bind(params).one(n);
            if (Number(n.n) > 0) out.push(col + "." + field);
        } catch (e) { /* checked again inside the transaction */ }
        const f = fieldOf(c, field);
        if (f && optionList(f).some(v => olds.indexOf(v) >= 0)) out.push(col + "." + field + " (options)");
    });
    let all = [];
    try { all = $app.findAllCollections(); } catch (e) { all = []; }
    all.forEach(c => {
        if (c && RULE_NAMES.some(r => { const v = ruleText(c[r]); return !!v && renameRuleValues(v) !== v; })) out.push(c.name + " (rules)");
    });
    return out;
}
function fieldOf(col, name) {
    try { return (col && col.fields && col.fields.getByName(name)) || null; } catch (e) { return null; }
}
function renameValues() {
    const pending = valuesPending();
    if (!pending.length) return [];
    const former = require(`${__hooks}/pinn-former.js`);
    const done = [];
    $app.runInTransaction(tx => {
        const find = n => { try { return tx.findCollectionByNameOrId(n); } catch (e) { return null; } };
        if (find("family_areas")) {
            Object.keys(former.AREA_NAMES).forEach(o => {
                const n = former.AREA_NAMES[o];
                const p = { o: o, n: n };
                if (!sqlCount(tx, "SELECT COUNT(*) AS n FROM family_areas WHERE area = {:o}", p)) return;
                // an empty duplicate goes (e.g. created by a start of this version before the rename)
                sqlRun(tx, "DELETE FROM family_areas WHERE area = {:n} AND " + EMPTY_DATA +
                    " AND family IN (SELECT family FROM family_areas WHERE area = {:o})", p);
                sqlRun(tx, "DELETE FROM family_areas WHERE area = {:o} AND " + EMPTY_DATA +
                    " AND family IN (SELECT family FROM family_areas WHERE area = {:n})", p);
                if (sqlCount(tx, "SELECT COUNT(*) AS n FROM family_areas WHERE area = {:o} AND family IN (SELECT family FROM family_areas WHERE area = {:n})", p)) {
                    throw new Error("area \"" + o + "\" and \"" + n + "\" both contain data");
                }
                sqlRun(tx, "UPDATE family_areas SET area = {:n} WHERE area = {:o}", p);
                done.push("area " + o + " -> " + n);
            });
        }
        former.VALUE_FIELDS.forEach(([col, field, map]) => {
            const c = find(col);
            const f = fieldOf(c, field);
            if (!f) return;
            const options = optionList(f);
            if (options.some(v => own(map, v))) {
                const list = [];
                options.forEach(v => { const nv = own(map, v) ? map[v] : v; if (list.indexOf(nv) < 0) list.push(nv); });
                Object.keys(map).forEach(o => { if (list.indexOf(map[o]) < 0) list.push(map[o]); });
                f.values = list;
                tx.save(c);
                done.push(col + "." + field + " options");
            }
            Object.keys(map).forEach(o => {
                const p = { o: o, n: map[o] };
                if (!sqlCount(tx, "SELECT COUNT(*) AS n FROM `" + col + "` WHERE `" + field + "` = {:o}", p)) return;
                sqlRun(tx, "UPDATE `" + col + "` SET `" + field + "` = {:n} WHERE `" + field + "` = {:o}", p);
                done.push(col + "." + field + " " + o + " -> " + map[o]);
            });
        });
        let all = [];
        try { all = tx.findAllCollections(); } catch (e) { all = []; }
        all.forEach(c => {
            let changed = false;
            RULE_NAMES.forEach(r => {
                const v = ruleText(c[r]);
                if (!v) return;
                const nv = renameRuleValues(v);
                if (nv !== v) { c[r] = nv; changed = true; }
            });
            if (changed) { tx.save(c); done.push(c.name + " rules"); }
        });
    });
    return done;
}

// ---------------------------------------------------------------------------------------------
// English keys in stored JSON data (2.0.0, stage D2; migration step 5). The modules read either name anyway
// (pinn-former.js toNew), this step rewrites the stored data once so that exports and add-ons see one format.
// [collection, field, domain, filter]
// ---------------------------------------------------------------------------------------------
const DATA_FIELDS = [
    ["profiles", "push_settings", "push", ""],
    ["profiles", "design_settings", "design", ""],
    ["dashboard_backgrounds", "style", "background", ""],
    ["waste_calendars", "data", "waste", ""],
    ["sos_alarms", "data", "sos", ""],
    ["residence", "data", "residence", ""],
    ["smarthome_credentials", "data", "smarthome", ""],
    ["smarthome_credentials", "ha", "smarthomeHa", ""],
    ["family_areas", "data", "settings", "area = 'settings'"],
];
function englishData() {
    const former = require(`${__hooks}/pinn-former.js`);
    const updates = [];
    DATA_FIELDS.forEach(([col, field, domain, filter]) => {
        if (!fieldOf(findCol(col), field)) return;
        const rows = arrayOf(new DynamicModel({ id: "", v: "" }));
        $app.db().newQuery("SELECT id, COALESCE(`" + field + "`, '') AS v FROM `" + col + "`" + (filter ? " WHERE " + filter : "")).all(rows);
        rows.forEach(r => {
            const text = String(r.v || "");
            if (!text || text.charAt(0) !== "{") return;
            let data;
            try { data = JSON.parse(text); } catch (e) { return; }
            if (!former.hasFormer(domain, data)) return;
            updates.push({ col: col, field: field, id: String(r.id), v: JSON.stringify(former.toNew(domain, data)) });
        });
    });
    if (!updates.length) return true;
    $app.runInTransaction(tx => {
        updates.forEach(u => sqlRun(tx, "UPDATE `" + u.col + "` SET `" + u.field + "` = {:v} WHERE id = {:id}", { v: u.v, id: u.id }));
    });
    console.log("[Schema] English data: " + updates.length + " record(s) rewritten.");
    return true;
}

// ---------------------------------------------------------------------------------------------
// English values in stored data (2.0.0, stage F2; migration step 6): the vocabulary of pinn-vocab.js (bell notices,
// finance documents, dashboard gradients, and inside the family areas waste kinds, rotation, list and meal types,
// pantry/shopping categories, storage locations, stores, keys of trips, smart home and recipe sources). The modules and
// the app recognise the former values anyway; this step rewrites the stored data once. Repeatable.
// ---------------------------------------------------------------------------------------------
// [collection, field, vocabulary kind, extra condition]
const VOCAB_FIELDS = [
    ["notices", "kind", "noticeKind", ""],
    // target and type of a push notice are the tag of the push message (not vocabulary of the bell)
    ["notices", "target", "noticeTarget", "kind != 'push'"],
    ["notices", "type", "noticeType", "kind != 'push'"],
    ["finance_documents", "type", "finDocType", ""],
];
function englishValues() {
    const V = require(`${__hooks}/pinn-vocab.js`);
    let n = 0;
    const rows = (col, field, filter) => {
        const list = arrayOf(new DynamicModel({ id: "", v: "" }));
        $app.db().newQuery("SELECT id, COALESCE(`" + field + "`, '') AS v FROM `" + col + "`" + (filter ? " WHERE " + filter : "")).all(list);
        return list;
    };
    const updates = [];
    // JSON: dashboard background (gradient) and the family areas
    if (fieldOf(findCol("dashboard_backgrounds"), "style")) {
        rows("dashboard_backgrounds", "style", "").forEach(r => {
            let st;
            try { st = JSON.parse(String(r.v || "")); } catch (e) { return; }
            if (!st || typeof st !== "object" || !V.changed("gradient", st.gradient)) return;
            st.gradient = V.value("gradient", st.gradient);
            updates.push({ col: "dashboard_backgrounds", field: "style", id: String(r.id), v: JSON.stringify(st) });
        });
    }
    if (fieldOf(findCol("family_areas"), "data")) {
        rows("family_areas", "data", "").forEach(r => {
            const text = String(r.v || "");
            if (!text || text.charAt(0) !== "{") return;
            let data;
            try { data = JSON.parse(text); } catch (e) { return; }
            const fresh = V.areaDataToNew(data);
            if (fresh === data) return;
            updates.push({ col: "family_areas", field: "data", id: String(r.id), v: JSON.stringify(fresh) });
        });
    }
    const fields = VOCAB_FIELDS.filter(([col, field]) => fieldOf(findCol(col), field));
    const refs = !!fieldOf(findCol("finance_documents"), "reference");
    if (!fields.length && !refs && !updates.length) return true;
    $app.runInTransaction(tx => {
        fields.forEach(([col, field, kind, cond]) => {
            const map = V.VOCAB[kind];
            Object.keys(map).forEach(old => {
                const where = " WHERE `" + field + "` = {:o}" + (cond ? " AND " + cond : "");
                n += sqlCount(tx, "SELECT COUNT(*) AS n FROM `" + col + "`" + where, { o: old });
                sqlRun(tx, "UPDATE `" + col + "` SET `" + field + "` = {:n}" + where, { n: map[old], o: old });
            });
        });
        // references "vertrag:<id>" / "ausgabe:<id>" of the finance documents
        if (refs) {
            Object.keys(V.VOCAB.refPrefix).forEach(old => {
                const newName = V.VOCAB.refPrefix[old];
                n += sqlCount(tx, "SELECT COUNT(*) AS n FROM finance_documents WHERE reference LIKE {:p}", { p: old + ":%" });
                sqlRun(tx, "UPDATE finance_documents SET reference = {:n} || substr(reference, {:l}) WHERE reference LIKE {:p}",
                    { n: newName, l: old.length + 1, p: old + ":%" });
            });
        }
        updates.forEach(u => sqlRun(tx, "UPDATE `" + u.col + "` SET `" + u.field + "` = {:v} WHERE id = {:id}", { v: u.v, id: u.id }));
    });
    n += updates.length;
    console.log("[Schema] English values: " + n + " value(s)/record(s) rewritten.");
    return true;
}

// ---------------------------------------------------------------------------------------------
// English finance, document and push values (2.0.0, stage F2b; migration step 7): finance data of the funds (categories,
// recurring entries, contracts, depots, positions), category and link of the bookings, category of the documents,
// rewards and star log of the kids (members area), document categories (settings area), and in the bell the tags,
// links and duplicate keys of push notices. Everything is recognised in its former spelling anyway; this step rewrites
// the stored data once. Repeatable; no transaction when there is nothing to do.
// ---------------------------------------------------------------------------------------------
function englishFinance() {
    const V = require(`${__hooks}/pinn-vocab.js`);
    let n = 0;
    const rows = (col, fields, filter) => {
        const tpl = { id: "" };
        fields.forEach((f, i) => { tpl["v" + i] = ""; });
        const list = arrayOf(new DynamicModel(tpl));
        $app.db().newQuery("SELECT id, " + fields.map((f, i) => "COALESCE(`" + f + "`, '') AS v" + i).join(", ") + " FROM `" + col + "`" + (filter ? " WHERE " + filter : "")).all(list);
        return list;
    };
    const json = (t) => { const s = String(t || ""); if (!s || (s.charAt(0) !== "{" && s.charAt(0) !== "[")) return null; try { return JSON.parse(s); } catch (e) { return null; } };
    const updates = [];
    const jsonField = (col, field, fn) => {
        if (!fieldOf(findCol(col), field)) return;
        rows(col, [field], "").forEach(r => {
            const data = json(r.v0);
            if (!data || typeof data !== "object") return;
            const fresh = fn(data);
            if (fresh === data) return;
            updates.push({ col: col, field: field, id: String(r.id), v: JSON.stringify(fresh) });
        });
    };
    jsonField("family_areas", "data", (d) => Array.isArray(d) ? d : V.areaDataToNew(d));
    jsonField("funds", "data", (d) => Array.isArray(d) ? d : V.fundDataToNew(d));
    // bell: tag/type/link of push notices, duplicate keys of all entries
    const dkNew = (k) => { const s = String(k || ""), i = s.indexOf(":"); return i > 0 ? V.value("linkParam", s.slice(0, i)) + s.slice(i) : s; };
    if (fieldOf(findCol("notices"), "entries")) {
        const hasLink = !!fieldOf(findCol("notices"), "link");
        rows("notices", ["kind", "target", "entries"].concat(hasLink ? ["link"] : []), "").forEach(r => {
            const set = {};
            const entries = json(r.v2);
            if (Array.isArray(entries)) {
                let changed = false;
                const fresh = entries.map(x => {
                    if (!x || !x.k) return x;
                    const k = dkNew(x.k);
                    if (k === x.k) return x;
                    changed = true;
                    return Object.assign({}, x, { k: k });
                });
                if (changed) set.entries = JSON.stringify(fresh);
            }
            if (String(r.v0) === "push") {
                const tag = V.tag(String(r.v1));
                if (tag !== String(r.v1)) { set.target = tag; set.type = (tag.split("-")[0] || "").slice(0, 20); }
            }
            if (hasLink) {
                const link = V.link(String(r.v3));
                if (link !== String(r.v3)) set.link = link;
            }
            Object.keys(set).forEach(f => updates.push({ col: "notices", field: f, id: String(r.id), v: set[f] }));
        });
    }
    // plain values of bookings and documents
    const plain = [["expenses", "category", "finCategory"], ["documents", "category", "docCategory"]].filter(([col, field]) => fieldOf(findCol(col), field));
    const refs = !!fieldOf(findCol("expenses"), "reference");
    if (!plain.length && !refs && !updates.length) return true;
    $app.runInTransaction(tx => {
        plain.forEach(([col, field, kind]) => {
            const map = V.VOCAB[kind];
            Object.keys(map).forEach(old => {
                const where = " WHERE `" + field + "` = {:o}";
                n += sqlCount(tx, "SELECT COUNT(*) AS n FROM `" + col + "`" + where, { o: old });
                sqlRun(tx, "UPDATE `" + col + "` SET `" + field + "` = {:n}" + where, { n: map[old], o: old });
            });
        });
        // links of bookings "spar:<id>" / "kind:<id>" / "fahrzeug:<id>"
        if (refs) {
            Object.keys(V.VOCAB.refPrefix).forEach(old => {
                const newName = V.VOCAB.refPrefix[old];
                n += sqlCount(tx, "SELECT COUNT(*) AS n FROM expenses WHERE reference LIKE {:p}", { p: old + ":%" });
                sqlRun(tx, "UPDATE expenses SET reference = {:n} || substr(reference, {:l}) WHERE reference LIKE {:p}",
                    { n: newName, l: old.length + 1, p: old + ":%" });
            });
        }
        updates.forEach(u => sqlRun(tx, "UPDATE `" + u.col + "` SET `" + u.field + "` = {:v} WHERE id = {:id}", { v: u.v, id: u.id }));
    });
    n += updates.length;
    console.log("[Schema] English finance values: " + n + " value(s)/record(s) rewritten.");
    return true;
}

// ---------------------------------------------------------------------------------------------
// English design, kids, smart home and contract values (2.0.0, stage F2c; migration step 8): the personal design of
// the profiles (language, region, money format, emergency numbers, automatic dark mode), in the family areas the times of
// day of the kids' page, kidStarBase and the smart home device types, in the finance data of the funds the contract
// keys (fixedCosts, auto, contractAutoSkip). Everything is recognised in its former spelling anyway; this step rewrites
// the stored data once. Repeatable; no transaction when there is nothing to do.
// ---------------------------------------------------------------------------------------------
function englishDesign() {
    const V = require(`${__hooks}/pinn-vocab.js`);
    const F = require(`${__hooks}/pinn-former.js`);
    const json = (t) => { const s = String(t || ""); if (!s || s.charAt(0) !== "{") return null; try { return JSON.parse(s); } catch (e) { return null; } };
    const updates = [];
    const jsonField = (col, field, fn) => {
        if (!fieldOf(findCol(col), field)) return;
        const list = arrayOf(new DynamicModel({ id: "", v: "" }));
        $app.db().newQuery("SELECT id, COALESCE(`" + field + "`, '') AS v FROM `" + col + "`").all(list);
        list.forEach(r => {
            const data = json(r.v);
            if (!data) return;
            const before = JSON.stringify(data);
            const after = JSON.stringify(fn(data));
            if (after !== before) updates.push({ col: col, field: field, id: String(r.id), v: after });
        });
    };
    jsonField("profiles", "design_settings", (d) => F.toNew("design", d));
    jsonField("family_areas", "data", (d) => V.areaDataToNew(d));
    jsonField("funds", "data", (d) => V.fundDataToNew(d));
    if (!updates.length) return true;
    $app.runInTransaction(tx => {
        updates.forEach(u => sqlRun(tx, "UPDATE `" + u.col + "` SET `" + u.field + "` = {:v} WHERE id = {:id}", { v: u.v, id: u.id }));
    });
    console.log("[Schema] English design and kids values: " + updates.length + " record(s) rewritten.");
    return true;
}

// ---------------------------------------------------------------------------------------------
// English page, tile and shortcut IDs (2.0.0, stage F3a; migration step 10): in the personal design of the profiles the
// menu bar (nbItems), the tiles and shortcuts of the overview (ovOrder, ovHidden, ovShortcuts) and the default scope of the
// calendar view; in the area "settings" the menus hidden for guests and the family default of that scope; links of the bell
// ("?page=einkauf"). The app understands the former IDs anyway; this step rewrites the stored data once. Repeatable; no
// transaction when there is nothing to do.
// ---------------------------------------------------------------------------------------------
function englishViews() {
    const V = require(`${__hooks}/pinn-vocab.js`);
    const F = require(`${__hooks}/pinn-former.js`);
    const json = (t) => { const s = String(t || ""); if (!s || s.charAt(0) !== "{") return null; try { return JSON.parse(s); } catch (e) { return null; } };
    const updates = [];
    const field = (col, name, fn) => {
        if (!fieldOf(findCol(col), name)) return;
        const list = arrayOf(new DynamicModel({ id: "", v: "" }));
        $app.db().newQuery("SELECT id, COALESCE(`" + name + "`, '') AS v FROM `" + col + "`").all(list);
        list.forEach(r => {
            const before = String(r.v);
            const after = fn(before);
            if (after !== null && after !== before) updates.push({ col: col, field: name, id: String(r.id), v: after });
        });
    };
    const viaJson = (fn) => (t) => { const d = json(t); return d ? JSON.stringify(fn(d)) : null; };
    field("profiles", "design_settings", viaJson((d) => F.toNew("design", d)));
    field("family_areas", "data", viaJson((d) => V.areaDataToNew(d)));
    field("notices", "link", (t) => V.link(t));
    if (!updates.length) return true;
    $app.runInTransaction(tx => {
        updates.forEach(u => sqlRun(tx, "UPDATE `" + u.col + "` SET `" + u.field + "` = {:v} WHERE id = {:id}", { v: u.v, id: u.id }));
    });
    console.log("[Schema] English page IDs: " + updates.length + " record(s) rewritten.");
    return true;
}

// 2.0.0 (stage F2c3): English index names. Only the names change (same table, same columns); PocketBase drops the
// index under the former name and creates it under the new one. Core collections only (add-ons: stage G).
const INDEX_NAMES = {
    idx_ausgaben_datum: "idx_expenses_date",
    idx_ausgaben_kasse: "idx_expenses_fund",
    idx_banner_bilder_familie_schluessel: "idx_banner_images_family_key",
    idx_aufgaben_haushalt: "idx_tasks_household",
    idx_aufgaben_erledigt: "idx_tasks_done",
    idx_hhverlauf_regel: "idx_household_history_rule",
    idx_hhverlauf_aufgabe: "idx_household_history_task",
    idx_hhverlauf_faellig: "idx_household_history_due",
    idx_sitzungen_benutzer: "idx_sessions_profile",
    idx_sitzungen_geraet: "idx_sessions_device",
    idx_pinn_familien_name: "idx_families_name",
    idx_benutzer_familie_username: "idx_profiles_family_username",
    idx_dokumente_familie: "idx_documents_family",
    idx_zuhause_familie: "idx_residence_family",
    idx_pinn_kal_konten: "idx_calendar_accounts_profile_kind",
    idx_pinn_apple_familie: "idx_apple_credentials_family",
    idx_kal_eigene_familie: "idx_calendars_family",
    idx_kal_eigene_besitzer: "idx_calendars_owner",
    idx_kal_termine_familie: "idx_calendar_events_family",
    idx_kal_termine_kalender: "idx_calendar_events_calendar",
    idx_kal_termine_uid: "idx_calendar_events_uid",
    idx_kassen_familie: "idx_funds_family",
    idx_finanz_dokumente_bezug: "idx_finance_documents_reference",
    idx_pinn_oeffentliche_rezepte: "idx_public_recipes_family_recipe",
    idx_pinn_google_familie: "idx_google_credentials_family",
    idx_smarthome_familie: "idx_smarthome_family",
    idx_hinweise_updated: "idx_notices_updated",
    idx_protokoll_schluessel: "idx_error_log_key",
    idx_protokoll_zuletzt: "idx_error_log_last_seen",
    idx_protokoll_familie: "idx_error_log_family",
    idx_familien_bereiche_familie_bereich: "idx_family_areas_family_area",
    idx_muellkalender_familie: "idx_waste_calendars_family",
    idx_sos_alarme_familie: "idx_sos_alarms_family",
    idx_pinn_push_abos_endpoint: "idx_push_subscriptions_endpoint",
    idx_dashboard_geraete_schluessel: "idx_dashboard_devices_key",
    idx_dashboard_hintergruende_familie: "idx_dashboard_backgrounds_family",
    idx_kurse_isin: "idx_quotes_isin",
};
function renameIndexName(sql) {
    const m = /^(\s*CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?)`?([A-Za-z0-9_]+)`?([\s\S]*)$/i.exec(String(sql || ""));
    if (!m || !own(INDEX_NAMES, m[2])) return String(sql || "");
    return m[1] + "`" + INDEX_NAMES[m[2]] + "`" + m[3];
}
function englishIndexNames() {
    let all = [];
    try { all = $app.findAllCollections(); } catch (e) { all = []; }
    const pending = all.filter(col => {
        const idx = col && Array.isArray(col.indexes) ? col.indexes : [];
        return idx.some(x => renameIndexName(x) !== String(x));
    });
    if (!pending.length) return true;
    $app.runInTransaction(tx => {
        pending.forEach(c => {
            const col = tx.findCollectionByNameOrId(c.id);
            col.indexes = (col.indexes || []).map(renameIndexName);
            tx.save(col);
        });
    });
    console.log("[Schema] English index names: " + pending.map(c => c.name).join(", "));
    return true;
}

function pendingFields(col) {
    if (!col || !col.fields || typeof col.fields.getByName !== "function") return [];
    const entry = RENAMES.find(r => r[1] === col.name);
    if (!entry) return [];
    const map = Object.assign({}, RENAMED_FIELDS, entry[2]);
    return Object.keys(map).filter(f => col.fields.getByName(f) && !col.fields.getByName(map[f]));
}

const MIGRATIONS = [
    { version: 1, name: "Grundbestand", up: baseline },
    // 1.122.0: old default-view keys of the family record move into the settings area (backup file first)
    { version: 2, name: "Familiendaten-Altlasten", up: () => require(`${__hooks}/pinn-areas.js`).cleanLegacyAll() },
    // 1.166.0: the old family record is dissolved – every family has all its areas, empty old records are
    // deleted and the 30-day copies of the move are removed from "familien_bereiche"
    { version: 3, name: "Familiendaten abbauen", up: () => require(`${__hooks}/pinn-areas.js`).dissolveAll() },
    // 2.0.0: collections and fields have English names (renamed by renameToEnglish() before the checks; this step only
    // confirms that no collection with a former name is left)
    { version: 4, name: "English names", up: () => {
        const left = RENAMES.filter(r => findCol(r[0])).map(r => r[0]);
        if (left.length) throw new Error("Collection(s) with former names left: " + left.join(", "));
        return true;
    } },
    // 2.0.0 (stage D2): English keys in stored JSON data (area names and values: renameValues() before the checks)
    { version: 5, name: "English data", up: englishData },
    // 2.0.0 (stage F2): English values in stored data (pinn-vocab.js)
    { version: 6, name: "English values", up: englishValues },
    // 2.0.0 (stage F2b): English finance, document and push values (pinn-vocab.js)
    { version: 7, name: "English finance values", up: englishFinance },
    // 2.0.0 (stage F2c): English design, kids, smart home and contract values (pinn-vocab.js)
    { version: 8, name: "English design values", up: englishDesign },
    // 2.0.0 (stage F2c3): English index names of the database
    { version: 9, name: "English index names", up: englishIndexNames },
    // 2.0.0 (stage F3a): English page, tile and shortcut IDs in the personal design and the settings area (pinn-vocab.js)
    { version: 10, name: "English page IDs", up: englishViews },
    // 2.0.2 (stage G): English IDs of the add-ons – their pages (board, vehicles, shifts, home), the tiles and shortcuts that kept
    // an ID of the core ("pinnwand" → "board.board", "zettel" → "board.note" …) and the prefix "<add-on>.<id>" of the others,
    // in the personal design, the settings area and the links of the bell (same rewrite as step 10, the tables of pinn-vocab.js grew)
    { version: 11, name: "English add-on IDs", up: englishViews },
    // 2.0.4 (stage G3): values the add-ons kept until they were adapted – the periods of the tasks of the kids' page ("morgens" →
    // "morning" …) in the area "members" and the links of the bell to the board ("?pinnwand=" → "?board=") (same rewrite as step 10)
    { version: 12, name: "English values of the add-ons", up: englishViews },
    // 2.0.4 (stage G4): values of the add-ons School (kind of an entry, action of a letter), Vehicles (kind, drive, fuel, log, tires,
    // inspection) and Location (shopping trips ticked off by the server; tags and links of its push notices in the bell) – areas,
    // finance data and notices, same rewrite as step 7 (the tables of pinn-vocab.js grew)
    { version: 13, name: "English values of the add-ons (2)", up: englishFinance },
    // 2.0.4 (stage G5): values of the add-ons Pets (species, care, diary, sex) and Home (use, type, heating, fixed costs, invoices, defects,
    // projects, meters, readings, building blocks, plants, templates of the maintenance plan; links "haus:<ID>" → "home:<ID>" of
    // bookings and recurring entries; tags and links of the pet reminders in the bell) – same rewrite as step 13
    { version: 14, name: "English values of the add-ons (3)", up: englishFinance },
    // 2.0.4: the last German values of the core – "oeffentlich" of a recipe → "public", the state of a gift, the organ donor card of an
    // emergency pass – same rewrite as step 14
    { version: 15, name: "Last English values", up: englishFinance },
    // 2.0.6: the category a family chose for an item, remembered in "shoppingHistory", was missing in pinn-vocab.js – same rewrite
    // as step 6 (the tables grew)
    { version: 16, name: "Remembered shopping categories", up: englishValues },
];

function latest() {
    return MIGRATIONS.reduce((max, m) => Math.max(max, m.version), 0);
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function storeGet(key) {
    try { return $app.store().get(key) || null; } catch (e) { return null; }
}
function storeSet(key, value) {
    try { $app.store().set(key, value); } catch (e) { /* not available */ }
}
function report(level, text) {
    try {
        const log = require(`${__hooks}/pinn-errorlog.js`);
        if (level === "warning") log.warning("system", text);
        else log.error("system", text);
    } catch (e) { /* error log not available yet */ }
}
function appVersion() {
    try { return String(require(`${__hooks}/pinn-system.js`).installedVersion() || ""); } catch (e) { return ""; }
}

// The bookkeeping collection: locked (no API rules), one record per step that ran
function ensureCollection() {
    let col = findCol(COL);
    if (col) {
        // until 2.0.0 the field was called "dauer"
        const f = fieldOf(col, "dauer");
        if (f && !fieldOf(col, "duration")) {
            f.name = "duration";
            $app.save(col);
        }
        return col;
    }
    $app.save(new Collection({
        type: "base",
        name: COL,
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        fields: [
            { name: "version", type: "number", required: true, onlyInt: true, min: 1 },
            { name: "name", type: "text", max: 100 },
            { name: "app", type: "text", max: 40 },
            { name: "duration", type: "number" },
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        ],
        indexes: ["CREATE UNIQUE INDEX `idx_pinn_schema_version` ON `" + COL + "` (`version`)"],
    }));
    col = findCol(COL);
    if (!col) throw new Error("Collection \"" + COL + "\" was not saved.");
    console.log("[Schema] Collection \"" + COL + "\" created.");
    return col;
}

function appliedVersions() {
    const out = [];
    let records = [];
    try { records = $app.findRecordsByFilter(COL, "", "", 0, 0); } catch (e) { records = []; }
    records.forEach(r => {
        const v = Number(r.get("version")) || 0;
        if (v > 0 && out.indexOf(v) < 0) out.push(v);
    });
    return out.sort((a, b) => a - b);
}

function record(col, m, ms) {
    const rec = new Record(col);
    rec.set("version", m.version);
    rec.set("name", m.name);
    rec.set("app", appVersion());
    rec.set("duration", ms);
    $app.save(rec);
}

// ---------------------------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------------------------
function run() {
    const target = latest();
    // English names first (2.0.0) – if this fails, nothing else runs: a check would create empty collections
    try {
        const renamed = renameToEnglish();
        if (renamed.length) console.log("[Schema] English names: " + renamed.length + " collection(s) renamed.");
        const values = renameValues();
        if (values.length) console.log("[Schema] English areas and values: " + values.join(", ") + ".");
    } catch (err) {
        const text = "Database schema: renaming to English names, areas or values failed, nothing was changed: " + err.message;
        console.log("[Schema] " + text);
        report("error", text);
        return { ok: false, version: 0, target: target, step: 4, error: err.message, checks: [] };
    }
    const failedChecks = runChecks();
    let col;
    try { col = ensureCollection(); } catch (err) {
        const text = "Database schema: collection \"" + COL + "\" could not be created: " + err.message;
        console.log("[Schema] " + text);
        report("error", text);
        return { ok: false, version: 0, target: target, error: err.message, checks: failedChecks };
    }
    const done = appliedVersions();
    const current = done.length ? done[done.length - 1] : 0;
    if (current > target) {
        const text = "The database has schema " + current + ", this pinn. version only knows up to " + target +
            ". Nothing is changed – please install the matching newer version or restore a backup.";
        console.log("[Schema] " + text);
        report("warning", text);
        return { ok: !failedChecks.length, version: current, target: target, newer: true, checks: failedChecks };
    }
    const steps = MIGRATIONS.slice().sort((a, b) => a.version - b.version);
    let ran = 0;
    for (let i = 0; i < steps.length; i++) {
        const m = steps[i];
        if (done.indexOf(m.version) >= 0) continue;
        const start = Date.now();
        try {
            if (m.up() === false) throw new Error("Step reports an error.");
        } catch (err) {
            const text = "Database schema: step " + m.version + " “" + m.name + "” failed: " + err.message;
            console.log("[Schema] " + text);
            report("error", text);
            return { ok: false, version: done.length ? done[done.length - 1] : 0, target: target, step: m.version, error: err.message, checks: failedChecks };
        }
        const ms = Date.now() - start;
        try { record(col, m, ms); } catch (err) {
            const text = "Database schema: step " + m.version + " ran but could not be recorded: " + err.message;
            console.log("[Schema] " + text);
            report("error", text);
            return { ok: false, version: done.length ? done[done.length - 1] : 0, target: target, step: m.version, error: err.message, checks: failedChecks };
        }
        done.push(m.version);
        done.sort((a, b) => a - b);
        ran++;
        console.log("[Schema] Step " + m.version + " “" + m.name + "” done (" + ms + " ms).");
    }
    console.log("[Schema] Database schema " + target + (ran ? " – " + ran + " step(s) done." : " – up to date.") +
        (failedChecks.length ? " Set-up incomplete: " + failedChecks.join(", ") + "." : ""));
    return { ok: !failedChecks.length, version: target, target: target, checks: failedChecks };
}

// Runs the pending steps once per start; later calls return the stored result
function ensureCurrent() {
    const known = storeGet(STATE_KEY);
    if (known) return known;
    let state;
    try { state = run(); } catch (err) {
        console.log("[Schema] Start failed: " + err.message);
        state = { ok: false, version: 0, target: latest(), error: err.message };
    }
    storeSet(STATE_KEY, state);
    return state;
}

// For the system status (Settings → System): { version, target, ok, newer? }
function status() {
    const s = storeGet(STATE_KEY);
    if (s) return { version: s.version, target: s.target, ok: !!s.ok, newer: !!s.newer };
    const done = appliedVersions();
    return { version: done.length ? done[done.length - 1] : 0, target: latest(), ok: false, newer: false };
}

module.exports = {
    RENAMES, renameToEnglish, renameInExpression, renameInIndex, renameValues, renameRuleValues, englishData, englishValues, englishFinance, englishDesign, englishIndexNames, englishViews, INDEX_NAMES, VOCAB_FIELDS, DATA_FIELDS, COL, MIGRATIONS, BASELINE_COLLECTIONS, latest, checks, ensureCurrent, run, status };
