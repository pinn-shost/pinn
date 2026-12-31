// pb_hooks/pinn-users.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
// Shared functions for sign-in, families, profiles and the link profile <-> family member.
// (PocketBase runs every hook handler in isolation - helper functions at file level of a
// *.pb.js would not be visible there. That is why they live here and are fetched via require().)
//
// Families:
//  - Collection "familien" (name, kalender). Each family has its own profiles, family data,
//    recipe images and tasks (field "familie" in benutzer / familien_daten / rezept_bilder / aufgaben).
//    Publicly shared recipes (and their images) are kept when a family is deleted and
//    end up in the "Rezepte Familie" (see pinn-recipes.js).
//  - The main admin (role "hauptadmin", profile "Admin" from the beginning) belongs to no family. They create
//    families, rename them, delete them and assign the first family admin.
//  - Family admins (role "admin" with a family) only manage their own family. There can be
//    several admins per family.
//  - Each family can connect its own Apple calendar: the family admins store
//    Apple ID and app-specific password in the settings; it is stored encrypted in
//    the locked collection "apple_zugaenge" (pinn-apple.js). The field "kalender" in "familien"
//    is now only needed for the one-time migration of the old .env credentials.
//  - Usernames are only unique within a family. Sign-in goes through the dedicated
//    route /api/pinn/login (family + profile + password).
//  - Guests (role "guest") belong to a family, but have no known password and no
//    family member. They only get into the app via the family dashboard (pinn-dashboard.js)
//    and have no access to the finances.
//  - Optional dashboard PIN per profile in the hidden field "dashboard_pin" (pinn-dashboard.js).

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const USERS = "profiles";
const FAMILIES = "families";
const AUTH_RULE = "@request.auth.id != ''";
const FAM_READ_RULE = "@request.auth.id != '' && @request.auth.family != '' && family = @request.auth.family";
const FAM_CREATE_RULE = "@request.auth.id != '' && @request.auth.family != '' && @request.body.family = @request.auth.family";
const FAM_UPDATE_RULE = FAM_READ_RULE + " && (@request.body.family:isset = false || @request.body.family = @request.auth.family)";
// Profiles: the own family and always the own record (the main admin has no family). An account without a family must never
// match the main admin through "family = ''" (since 2.10.0)
const PROFILES_READ_RULE = "@request.auth.id != '' && @request.auth.collectionName = 'profiles' && (id = @request.auth.id || (@request.auth.family != '' && family = @request.auth.family))";
const FAMILIES_READ_RULE = "@request.auth.id != '' && id = @request.auth.family";
const CALENDAR_OTHER_FAMILY = "srv.appleCalFamilyOnly";   // key of the message (pinn-messages.js)

// ---------------------------------------------------------------------------------------------
// Roles and permissions
// ---------------------------------------------------------------------------------------------
function isUsersAuth(e) {
    try { return !!(e.auth && e.auth.collection().name === USERS); } catch (err) { return false; }
}
function isMainAdmin(e) {
    return isUsersAuth(e) && e.auth.getString("role") === "main_admin";
}
// Family admin (own family) or main admin
function isAdmin(e) {
    if (!isUsersAuth(e)) return false;
    const r = e.auth.getString("role");
    return r === "main_admin" || (r === "admin" && !!e.auth.getString("family"));
}
function familyOf(e) {
    return isUsersAuth(e) ? e.auth.getString("family") : "";
}
// Guest account (only via the dashboard, without finances)
function isGuest(e) {
    return isUsersAuth(e) && e.auth.getString("role") === "guest";
}
// The same for any profile record (e.g. requestInfo.auth in onRecordEnrich)
function isGuestRecord(rec) {
    try { return !!(rec && rec.collection().name === USERS && rec.getString("role") === "guest"); } catch (e) { return false; }
}
// May the signed-in user manage this profile? (main admin profiles never via these routes)
function canManage(e, rec) {
    if (!rec || rec.getString("role") === "main_admin") return false;
    if (isMainAdmin(e)) return true;
    const fam = familyOf(e);
    return isAdmin(e) && !!fam && rec.getString("family") === fam;
}
function adminCount(familyId) {
    return $app.countRecords(USERS, $dbx.hashExp({ role: "admin", family: String(familyId || "") }));
}
function cleanUsername(v) {
    return String(v || "").trim().slice(0, 60);
}
function cleanMemberId(v) {
    return String(v || "").trim().slice(0, 100);
}
function cleanFamilyName(v) {
    return String(v || "").replace(/\s+/g, " ").trim().slice(0, 60);
}
// Profile of the same family that is already linked to this family member (except exceptId), otherwise null.
function profileLinkedTo(familyId, memberId, exceptId) {
    if (!memberId) return null;
    try {
        const recs = $app.findRecordsByFilter(USERS, "family = {:f} && member = {:m}", "", 0, 0, { f: String(familyId || ""), m: memberId });
        return recs.find(r => r.id !== exceptId) || null;
    } catch (e) { return null; }
}

// ---------------------------------------------------------------------------------------------
// Families
// ---------------------------------------------------------------------------------------------
function allFamilies() {
    try { return $app.findRecordsByFilter(FAMILIES, "", "created", 0, 0); } catch (e) { return []; }
}
// Family by name (case-insensitive) or by ID
function findFamily(nameOrId) {
    const v = cleanFamilyName(nameOrId);
    if (!v) return null;
    const lower = v.toLowerCase();
    const list = allFamilies();
    return list.find(f => f.id === v) || list.find(f => f.getString("name").toLowerCase() === lower) || null;
}
// Only for the migration of the old .env credentials: the family that formerly owned the Apple calendar.
function calendarFamilyId() {
    try { return $app.findFirstRecordByFilter(FAMILIES, "calendar = true").id; } catch (e) { return ""; }
}
// Every profile of a family may use the Apple calendar of its own family.
function isCalendarUser(e) {
    return !!familyOf(e);
}
// Empty text = allowed, otherwise an error message
function calendarDenied(e) {
    return isCalendarUser(e) ? "" : srvMsg(CALENDAR_OTHER_FAMILY);
}
function familyDataRecord(familyId) {
    if (!familyId) return null;
    try { return $app.findFirstRecordByFilter("family_data", "family = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
// Family data = all areas (recipes, shopping, board ... live in "familien_bereiche", pinn-areas.js) - so all
// server functions keep seeing the complete state. For reading only: the areas are written via pinn-areas.js.
// Since 1.166.0 there is no old family record any more (familien_daten is dissolved); if one is still there
// (e.g. right after importing an old export), its content is the base and the areas are put on top.
function loadFamilyDataFor(familyId) {
    const rec = familyDataRecord(familyId);
    let data = {};
    if (rec) {
        try { data = require(`${__hooks}/calendar-sync.js`).parseRecordData(rec.get("data")) || {}; } catch (e) { data = {}; }
    }
    if (!familyId) return data;
    try { require(`${__hooks}/pinn-areas.js`).overlay(familyId, data); } catch (e) { /* without areas yet */ }
    return data;
}
// Change time of the family data (incl. areas), without loading the (large) data itself
function familyDataStamp(familyId) {
    if (!familyId) return "";
    let stamp = "";
    try {
        const m = new DynamicModel({ updated: "" });
        $app.db().newQuery("SELECT updated FROM family_data WHERE family = {:f} LIMIT 1").bind({ f: String(familyId) }).one(m);
        stamp = String(m.updated || "");
    } catch (e) { stamp = ""; }
    let areas = "";
    try { areas = require(`${__hooks}/pinn-areas.js`).areasStamp(familyId); } catch (e) { areas = ""; }
    return areas ? stamp + "|" + areas : stamp;
}

// ---------------------------------------------------------------------------------------------
// Einrichtung
// ---------------------------------------------------------------------------------------------
function hasField(collection, name) {
    try { return !!collection.fields.getByName(name); } catch (e) { return false; }
}
function hasIndex(collection, name) {
    try {
        const list = collection.indexes || [];
        for (let i = 0; i < list.length; i++) { if (String(list[i]).indexOf(name) !== -1) return true; }
    } catch (e) { /* ignore */ }
    return false;
}
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function setRules(col, rules) {
    let changed = false;
    Object.keys(rules).forEach(k => {
        if (col[k] !== rules[k]) { col[k] = rules[k]; changed = true; }
    });
    return changed;
}

// PocketBase brings its own collection "users" with every new database, and anybody may register in it. pinn. never uses it
// (profiles live in "profiles"), so it is closed completely (since 2.10.0): no registration, no sign-in, no reading, and
// sign-ins that already exist become invalid. Accounts found in it are kept and reported to the main admin.
function lockDefaultUsers() {
    const col = findCol("users");
    if (!col) return true;
    const isOpen = ["listRule", "viewRule", "createRule", "updateRule", "deleteRule", "authRule"].some(k => {
        const v = col[k];
        return v !== null && v !== undefined;
    });
    if (!isOpen) return true;
    setRules(col, Object.assign({ authRule: null }, CLOSED));
    try { col.passwordAuth.enabled = false; } catch (e) { /* depending on the version */ }
    col.authToken.secret = $security.randomString(50);
    $app.save(col);
    console.log("[Sign-in] The unused PocketBase collection \"users\" is locked now.");
    let n = 0;
    try { n = Number($app.countRecords("users")) || 0; } catch (e) { n = 0; }
    if (n > 0) {
        try {
            require(`${__hooks}/pinn-errorlog.js`).warning("security", "The unused PocketBase collection “users” was open and holds " + n +
                " account(s) that pinn. did not create. It is locked now, the accounts can no longer do anything.");
        } catch (e) { /* the log is optional */ }
    }
    return true;
}

// Remember errors of the set-up (for the display at the main admin) and log them
const SETUP_ERRORS_KEY = "pinnSetupErrors";
function setupError(msg) {
    console.log("[Families] " + msg);
    try {
        const list = $app.store().get(SETUP_ERRORS_KEY) || [];
        const arr = [];
        for (let i = 0; i < list.length; i++) arr.push(String(list[i]));
        if (arr.indexOf(msg) === -1) arr.push(msg);
        $app.store().set(SETUP_ERRORS_KEY, arr.slice(-10));
    } catch (e) { /* ignore */ }
}
function setupErrors() {
    try {
        const list = $app.store().get(SETUP_ERRORS_KEY) || [];
        const arr = [];
        for (let i = 0; i < list.length; i++) arr.push(String(list[i]));
        return arr;
    } catch (e) { return []; }
}
function clearSetupErrors() {
    try { $app.store().remove(SETUP_ERRORS_KEY); } catch (e) { /* ignore */ }
}

// New collection in the format of the PocketBase JavaScript environment: new Collection({type, name, fields, ...}).
// (pinn-push.js creates its collections this way as well - it works in this installation.)
function createCollection(def) {
    $app.save(new Collection(def));
    const c = findCol(def.name);
    if (!c) throw new Error("Collection \"" + def.name + "\" was not saved.");
    return c;
}
// Create a single field from a definition (via a helper collection that is never saved)
function makeField(def) {
    const tmp = new Collection({ type: "base", name: "pinn_tmp_" + def.name, fields: [def] });
    return tmp.fields.getByName(def.name);
}
function addField(colName, def) {
    const col = findCol(colName);
    if (!col) return false;
    if (hasField(col, def.name)) return true;
    try {
        col.fields.add(makeField(def));
        $app.save(col);
        console.log("[Families] Field \"" + def.name + "\" added to \"" + colName + "\".");
        return true;
    } catch (err) {
        setupError("Field \"" + def.name + "\" in \"" + colName + "\" could not be created: " + err.message);
        return false;
    }
}
function familyRelationDef(famCol) {
    return { name: "family", type: "relation", collectionId: famCol.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false };
}
const CLOSED = { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null };
const ROLES = ["main_admin", "admin", "member", "guest"];

// Add missing roles ("main_admin", "guest") to the select field "role". true = all present.
function ensureRoles() {
    const users = findCol(USERS);
    if (!users) return false;
    try {
        const roleField = users.fields.getByName("role");
        if (!roleField) return false;
        const have = [];
        for (let i = 0; i < roleField.values.length; i++) have.push(String(roleField.values[i]));
        const missing = ROLES.filter(r => have.indexOf(r) === -1);
        if (!missing.length) return true;
        roleField.values = have.concat(missing);
        $app.save(users);
        console.log("[Sign-in] Role(s) " + missing.map(r => "\"" + r + "\"").join(", ") + " added.");
        return true;
    } catch (err) {
        setupError("Roles could not be added: " + err.message);
        return false;
    }
}
// Before creating a guest account: does the role "guest" exist yet?
function ensureGuestRole() {
    return ensureRoles();
}

// Creates collections/fields or completes them. Runs on start (and when needed from the routes);
// an error is only logged or remembered for the main admin.
function ensureSchema() {
    clearSetupErrors();

    // 1) Profile collection (only on a fresh install)
    let users = findCol(USERS);
    if (!users) {
        try {
            users = createCollection(Object.assign({
                type: "auth",
                name: USERS,
                fields: [
                    { name: "username", type: "text", required: true, min: 1, max: 60, presentable: true },
                    { name: "role", type: "select", values: ROLES, maxSelect: 1 },
                    { name: "mustChangePassword", type: "bool" },
                ],
                passwordAuth: { enabled: true, identityFields: ["email"] },
            }, CLOSED, { listRule: AUTH_RULE, viewRule: AUTH_RULE }));
            try { users.fields.getByName("email").required = false; users.fields.getByName("password").min = 5; $app.save(users); } catch (e2) { /* depending on the version */ }
            users = findCol(USERS);
            console.log("[Sign-in] Profile collection \"" + USERS + "\" created.");
        } catch (err) {
            setupError("Profile collection could not be created: " + err.message);
        }
    }

    // 2) Family collection. Rules only in step 9 - "@request.auth.familie" only exists once
    //    the field "familie" exists in the profile.
    let famCol = findCol(FAMILIES);
    if (!famCol) {
        const build = (withIndex) => Object.assign({
            type: "base",
            name: FAMILIES,
            fields: [
                { name: "name", type: "text", required: true, min: 1, max: 60, presentable: true },
                { name: "calendar", type: "bool" },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: withIndex ? ["CREATE UNIQUE INDEX `idx_families_name` ON `" + FAMILIES + "` (`name`)"] : [],
        }, CLOSED);
        try {
            famCol = createCollection(build(true));
            console.log("[Families] Collection \"" + FAMILIES + "\" created.");
        } catch (e1) {
            try {
                famCol = createCollection(build(false));
                console.log("[Families] Collection \"" + FAMILIES + "\" created without index (" + e1.message + ").");
            } catch (e2) {
                setupError("Collection \"" + FAMILIES + "\" could not be created: " + e2.message);
            }
        }
    }

    // 3) Family data + recipe images (only on a fresh install)
    if (!findCol("family_data")) {
        try {
            createCollection(Object.assign({
                type: "base",
                name: "family_data",
                fields: [
                    { name: "data", type: "json", maxSize: 50 * 1024 * 1024 },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ],
            }, CLOSED));
            console.log("[Families] Collection \"familien_daten\" created.");
        } catch (err) {
            setupError("Collection \"familien_daten\" could not be created: " + err.message);
        }
    }
    if (!findCol("recipe_images")) {
        try {
            createCollection(Object.assign({
                type: "base",
                name: "recipe_images",
                fields: [
                    { name: "image", type: "file", maxSelect: 1, maxSize: 15 * 1024 * 1024, mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"], thumbs: ["400x400"] },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ],
            }, CLOSED));
            console.log("[Families] Collection \"rezept_bilder\" created.");
        } catch (err) {
            setupError("Collection \"rezept_bilder\" could not be created: " + err.message);
        }
    }

    // 4) Add the field "familie" everywhere (deleting a family also deletes the records)
    if (famCol) {
        [USERS, "family_data", "recipe_images", "tasks"].forEach(n => addField(n, familyRelationDef(famCol)));
    }

    // 5) Profile collection: fields, role "hauptadmin", sign-in per family
    users = findCol(USERS);
    if (users) {
        addField(USERS, { name: "member", type: "text", max: 100 });
        addField(USERS, { name: "push_settings", type: "json", maxSize: 20000, hidden: true });
        addField(USERS, { name: "dashboard_pin", type: "text", max: 300, hidden: true });
        require(`${__hooks}/pinn-twofactor.js`).ensureField();
        ensureRoles();
        users = findCol(USERS);

        // Usernames only unique per family now; sign-in goes through /api/pinn/login
        users = findCol(USERS);
        // index name English since 2.0.0 (the former name is renamed by step 9 in pinn-schema.js)
        if (users && hasField(users, "family") && !hasIndex(users, "idx_profiles_family_username") && !hasIndex(users, "idx_benutzer_familie_username")) {
            try {
                users.passwordAuth = { enabled: true, identityFields: ["email"] };
                try { users.removeIndex("idx_benutzer_username"); } catch (err2) { /* does not exist */ }
                users.addIndex("idx_profiles_family_username", true, "`family`, `username`", "");
                $app.save(users);
                console.log("[Sign-in] User names are unique per family now.");
            } catch (err) {
                setupError("Sign-in per family could not be set up: " + err.message);
            }
        }
    }

    // 6) Ensure the main admin: the existing profile "Admin" becomes the main admin (without a family),
    //    if it is missing, "Admin"/"Admin" is created (the password must be changed on the first sign-in).
    users = findCol(USERS);
    if (users) {
        try {
            let main = null;
            try { main = $app.findFirstRecordByFilter(USERS, "role = 'main_admin'"); } catch (err) { main = null; }
            if (!main) {
                let adm = null;
                try { adm = $app.findFirstRecordByFilter(USERS, "username = 'Admin'"); } catch (err) { adm = null; }
                if (adm) {
                    adm.set("role", "main_admin");
                    adm.set("family", "");
                    adm.set("member", "");
                    $app.save(adm);
                    console.log("[Families] Profile \"Admin\" is the main admin now (without a family).");
                } else {
                    const rec = new Record(users);
                    rec.set("username", "Admin");
                    rec.set("role", "main_admin");
                    rec.set("mustChangePassword", true);
                    rec.setPassword("Admin");
                    $app.save(rec);
                    console.log("[Families] Main admin \"Admin\" created (the password must be changed at the first sign-in).");
                }
            } else if (main.getString("family")) {
                main.set("family", "");
                $app.save(main);
            }
        } catch (err) {
            setupError("Main admin could not be set up: " + err.message);
        }
    }

    // 7) Migration of an existing installation: all profiles (except the main admin), family data,
    //    recipe images and tasks without a family go into the family "Familie". Runs on every start
    //    as long as there are still records without a family - even if other families already exist.
    migrateOrphans();

    // 8) Apple calendar: every family stores its own credentials (pinn-apple.js) - no
    //    assignment is needed here any more.

    // 9) Access rules: every family only sees its own data
    try {
        const u = findCol(USERS);
        if (u && hasField(u, "family") && setRules(u, {
            listRule: PROFILES_READ_RULE,
            viewRule: PROFILES_READ_RULE,
            createRule: null, updateRule: null, deleteRule: null,
        })) { $app.save(u); console.log("[Families] Rules for \"" + USERS + "\" set."); }
    } catch (err) { setupError("Rules for \"" + USERS + "\" could not be set: " + err.message); }
    try {
        const f = findCol(FAMILIES);
        const u = findCol(USERS);
        if (f && u && hasField(u, "family") && setRules(f, { listRule: FAMILIES_READ_RULE, viewRule: FAMILIES_READ_RULE, createRule: null, updateRule: null, deleteRule: null })) {
            $app.save(f);
        }
    } catch (err) { setupError("Rules for \"" + FAMILIES + "\" could not be set: " + err.message); }
    try {
        const c = findCol("recipe_images");
        const u = findCol(USERS);
        if (c && hasField(c, "family") && u && hasField(u, "family") &&
            setRules(c, { listRule: FAM_READ_RULE, viewRule: FAM_READ_RULE, createRule: FAM_CREATE_RULE, updateRule: FAM_UPDATE_RULE, deleteRule: FAM_READ_RULE })) {
            $app.save(c);
            console.log("[Families] Collection \"rezept_bilder\" is separated per family now.");
        }
    } catch (err) { setupError("Rules for \"rezept_bilder\" could not be set: " + err.message); }
    try {
        // The old family record is dissolved since 1.166.0 (everything lives in the areas): the app no longer uses
        // it, so the interface is closed completely. Only the server itself still reads it (import of old exports).
        const c = findCol("family_data");
        if (c && setRules(c, { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null })) {
            $app.save(c);
            console.log("[Families] Collection \"familien_daten\" is locked now (the family data lives in the areas).");
        }
    } catch (err) { setupError("Rules for \"familien_daten\" could not be set: " + err.message); }

    try { lockDefaultUsers(); } catch (err) { setupError("The unused collection \"users\" could not be locked: " + err.message); }

    // 10) Remove the old, publicly retrievable calendar file
    try { $os.remove("/pb_public/kalender.ics"); } catch (err) { /* does not exist */ }

    // 11) pinn-push.js creates the push collections (ensurePushCollections on the start of push.pb.js)

    // 12) Family dashboard: collection of the set-up dashboard devices (pinn-dashboard.js)
    try {
        require(`${__hooks}/pinn-dashboard.js`).ensureSchema();
    } catch (err) {
        setupError("Dashboard set-up failed: " + err.message);
    }
}

// Take over everything without a family (except the main admin) into the family "Familie".
// Returns the number of taken-over profiles + family data.
function migrateOrphans() {
    const users = findCol(USERS);
    const famCol = findCol(FAMILIES);
    if (!users || !famCol || !hasField(users, "family")) return 0;
    try {
        const count = (sql) => {
            try {
                const m = new DynamicModel({ n: 0 });
                $app.db().newQuery(sql).one(m);
                return Number(m.n || 0);
            } catch (e) { return 0; }
        };
        const fdCol = findCol("family_data");
        const orphanUsers = count("SELECT COUNT(*) AS n FROM profiles WHERE (family = '' OR family IS NULL) AND (role IS NULL OR role != 'main_admin')");
        const orphanData = (fdCol && hasField(fdCol, "family")) ? count("SELECT COUNT(*) AS n FROM family_data WHERE family = '' OR family IS NULL") : 0;
        if (orphanUsers + orphanData === 0) return 0;
        let fam = null;
        try { fam = $app.findFirstRecordByFilter(FAMILIES, "name = 'Familie'"); } catch (e) { fam = null; }
        if (!fam) {
            fam = new Record(famCol);
            fam.set("name", "Familie");
            $app.save(fam);
        }
        const upd = (sql) => { try { $app.db().newQuery(sql).bind({ f: fam.id }).execute(); } catch (e) { /* collection/field is missing */ } };
        upd("UPDATE profiles SET family = {:f} WHERE (family = '' OR family IS NULL) AND (role IS NULL OR role != 'main_admin')");
        upd("UPDATE family_data SET family = {:f} WHERE family = '' OR family IS NULL");
        // Images of public recipes of deleted families ("Rezepte Familie") stay without a family -
        // otherwise they would be deleted along with the family "Familie" when it is deleted.
        try {
            $app.db().newQuery("UPDATE recipe_images SET family = {:f} WHERE (family = '' OR family IS NULL) AND id NOT IN (SELECT image_id FROM public_recipes WHERE image_id != '')").bind({ f: fam.id }).execute();
        } catch (e) {
            // The collection "public_recipes" does not exist (yet) -> there are no images to protect either
            upd("UPDATE recipe_images SET family = {:f} WHERE family = '' OR family IS NULL");
        }
        upd("UPDATE tasks SET family = {:f} WHERE family = '' OR family IS NULL");
        // The previous data contains the Apple calendar selection -> old .env credentials belong to
        // this family (migration in pinn-apple.js)
        if (orphanData > 0) {
            try {
                $app.findRecordsByFilter(FAMILIES, "calendar = true", "", 0, 0).forEach(f => {
                    if (f.id !== fam.id) { f.set("calendar", false); $app.save(f); }
                });
                const again = $app.findRecordById(FAMILIES, fam.id);
                again.set("calendar", true);
                $app.save(again);
            } catch (e) { /* ignore */ }
        }
        console.log("[Families] " + orphanUsers + " profile(s) and " + orphanData + " family data record(s) moved into the family \"Familie\".");
        return orphanUsers + orphanData;
    } catch (err) {
        setupError("Taking over the existing data failed: " + err.message);
        return 0;
    }
}

// Checks whether everything needed for families is present. Empty text = everything there.
function setupProblem() {
    const missing = [];
    const users = findCol(USERS);
    if (!findCol(FAMILIES)) missing.push("Sammlung \"familien\"");
    if (!findCol("family_data")) missing.push("Sammlung \"familien_daten\"");
    if (!users || !hasField(users, "family")) missing.push("Feld \"familie\" in \"" + USERS + "\"");
    const fd = findCol("family_data");
    if (fd && !hasField(fd, "family")) missing.push("Feld \"familie\" in \"familien_daten\"");
    return missing.length ? srvMsg("srv.setupIncomplete", { list: missing.join(", ") }) : "";
}

// Catch up on the set-up if something is missing (e.g. if the start hook did not run)
function ensureReady() {
    if (!setupProblem()) return "";
    try { ensureSchema(); } catch (err) { setupError("Set-up failed: " + err.message); }
    const p = setupProblem();
    if (!p) return "";
    const errs = setupErrors();
    return p + (errs.length ? " Ursache: " + errs.join(" | ") : "");
}

// ---------------------------------------------------------------------------------------------
// Family members <-> profiles
// Every profile (except guest and main admin) is exactly one family member. If the member is missing,
// it is created with the profile name and linked. The former example members
// (Anna/Jonas/Mia) are removed as long as no profile is linked to them.
// ---------------------------------------------------------------------------------------------
const MEMBER_COLORS = ["#2F4B41", "#B9842E", "#7A5C8E", "#B85C5C", "#3E7CA6", "#5C8A3E"];
const EXAMPLE_MEMBERS = {
    m1: { name: "Anna", role: "Mama" },
    m2: { name: "Jonas", role: "Papa" },
    m3: { name: "Mia", role: "Kind" },
};
function isExampleMember(m) {
    if (!m || typeof m !== "object") return false;
    const ex = EXAMPLE_MEMBERS[String(m.id || "")];
    return !!ex && m.name === ex.name && (m.role || "") === ex.role && !m.photo && !m.avatar;
}
function familyMemberProfiles(familyId) {
    if (!familyId) return [];
    try {
        // Without sorting: the profile collection has (depending on the installation) no field "created" - sorting
        // by it makes the query fail and no members would be created.
        return $app.findRecordsByFilter(USERS, "family = {:f}", "", 0, 0, { f: String(familyId) })
            .filter(r => r.getString("role") !== "guest" && r.getString("role") !== "main_admin");
    } catch (e) { return []; }
}
// Removes example members without a profile from data.members. true = changed.
function stripExampleMembers(familyId, data) {
    if (!data || !Array.isArray(data.members) || !data.members.some(isExampleMember)) return false;
    const linked = {};
    familyMemberProfiles(familyId).forEach(p => { const m = p.getString("member"); if (m) linked[m] = true; });
    const before = data.members.length;
    data.members = data.members.filter(m => !isExampleMember(m) || linked[m.id]);
    return data.members.length !== before;
}
// Family name without a leading "Familie" or "WG" (for the heading "Family <name>")
function lastNameFromFamily(name) {
    return String(name || "").replace(/^(familie|family|famille|familia|wg)\s+/i, "").trim();
}
function newMemberId(taken) {
    let id = "";
    let n = Date.now();
    do { id = "m" + n; n++; } while (taken[id]);
    taken[id] = true;
    return id;
}
// Areas module (pinn-areas.js) - null if it cannot be loaded (yet)
function areasLib() {
    try { return require(`${__hooks}/pinn-areas.js`); } catch (e) { return null; }
}
// Profiles without a linked member get a new member ID (saved on the profile).
// Always runs OUTSIDE a transaction. -> list of the family's profiles
function linkProfilesToMembers(familyId, members) {
    const used = {};
    (members || []).forEach(m => { if (m && m.id) used[String(m.id)] = true; });
    const profiles = familyMemberProfiles(familyId);
    profiles.forEach(p => {
        if (p.getString("member")) return;
        p.set("member", newMemberId(used));
        $app.save(p);
    });
    return profiles;
}
// Adds to a member list the members of the profiles that are still missing. true = something added.
function addProfileMembers(list, profiles) {
    const ids = {};
    list.forEach(m => { if (m && m.id) ids[String(m.id)] = true; });
    let changed = false;
    profiles.forEach(p => {
        const mid = p.getString("member");
        if (!mid || ids[mid]) return;
        list.push({
            id: mid,
            name: p.getString("username"),
            role: "",
            color: MEMBER_COLORS[list.length % MEMBER_COLORS.length],
            displayMode: "name",
        });
        ids[mid] = true;
        changed = true;
    });
    return changed;
}
// Reconciles a family's members with their profiles. true = something changed.
// The members live in the area "members" and the family name in the area "settings" (pinn-areas.js).
// A family without areas yet gets them first (since 1.166.0 there is no old family record to fall back on).
function syncFamilyMembers(familyId) {
    if (!familyId) return false;
    const B = areasLib();
    if (!B) return false;
    try { if (!B.ensureMoved(familyId)) return false; } catch (e) { return false; }
    return syncFamilyMembersArea(B, familyId);
}
// Reconciliation via the areas. Everything that reads or writes other records (profiles, example members)
// happens beforehand - in the transaction of updateArea only the list is changed.
function syncFamilyMembersArea(B, familyId) {
    try {
        let fam = null;
        try { fam = $app.findRecordById(FAMILIES, String(familyId)); } catch (e) { return false; }
        const current = (B.readMany(familyId, ["members"]).members) || [];
        const check = { members: Array.isArray(current) ? current.slice() : [] };
        const strip = stripExampleMembers(familyId, check);
        const keep = {};
        check.members.forEach(m => { if (m && m.id) keep[String(m.id)] = true; });
        const profiles = linkProfilesToMembers(familyId, current);
        const r1 = B.updateArea(familyId, "members", (data) => {
            let changed = false;
            if (!Array.isArray(data.members)) { data.members = []; changed = true; }
            if (strip) {
                const before = data.members.length;
                data.members = data.members.filter(m => !isExampleMember(m) || (m && keep[String(m.id)]));
                if (data.members.length !== before) changed = true;
            }
            if (addProfileMembers(data.members, profiles)) changed = true;
            return changed;
        });
        let changed = r1.changed;
        const name = lastNameFromFamily(fam.getString("name"));
        const r2 = B.updateArea(familyId, "settings", (data) => {
            if (data.lastName !== undefined && data.lastName !== "Mustermann") return false;
            data.lastName = name;
            return true;
        });
        if (r2.changed) changed = true;
        return changed;
    } catch (err) {
        console.log("[Families] Matching the family members failed: " + err.message);
        return false;
    }
}
function syncAllFamilyMembers() {
    allFamilies().forEach(f => syncFamilyMembers(f.id));
}
// Remove a member (including emergency pass) from the family data, e.g. when their profile was deleted.
// Members and emergency passes live in the areas "members" and "emergency" (pinn-areas.js).
function removeFamilyMember(familyId, memberId) {
    if (!familyId || !memberId) return false;
    const B = areasLib();
    if (!B) return false;
    let removed = false;
    try {
        if (!B.ensureMoved(familyId)) return false;
        const r = B.updateArea(familyId, "members", (data) => {
            if (!Array.isArray(data.members) || !data.members.some(m => m && m.id === memberId)) return false;
            data.members = data.members.filter(m => !m || m.id !== memberId);
            return true;
        });
        removed = r.changed;
        B.updateArea(familyId, "emergency", (data) => {
            const passes = data.emergencyPasses;
            if (!passes || typeof passes !== "object" || Array.isArray(passes) || !Object.prototype.hasOwnProperty.call(passes, memberId)) return false;
            delete passes[memberId];
            return true;
        });
        return removed;
    } catch (err) {
        console.log("[Families] Member could not be removed: " + err.message);
        return removed;
    }
}

module.exports = {
    USERS, FAMILIES, AUTH_RULE, CALENDAR_OTHER_FAMILY,
    isMainAdmin, isAdmin, isGuest, isGuestRecord, ensureGuestRole, familyOf, canManage, adminCount, cleanUsername, cleanMemberId, cleanFamilyName,
    profileLinkedTo, allFamilies, findFamily, calendarFamilyId, isCalendarUser, calendarDenied,
    familyDataRecord, loadFamilyDataFor, familyDataStamp, ensureSchema, ensureReady, migrateOrphans,
    setupErrors, findCol, hasField, makeField, addField, createCollection,
    MEMBER_COLORS, isExampleMember, stripExampleMembers, lastNameFromFamily, syncFamilyMembers, syncAllFamilyMembers, removeFamilyMember,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    FAMILIEN: module.exports.FAMILIES
});
