// pb_hooks/areas.pb.js
// Family areas: parts of the family data in records of their own (logic: pinn-areas.js).
//
// At start: creates the collection "familien_bereiche", makes sure every family has all its areas (an old
// family record, e.g. from an imported export, is moved with a backup file before and then deleted, see
// pinn-areas.js) and removes backup files of the move that are older than 30 days.
//
// Routes (signed in, own family only):
//   POST /api/pinn/areas            { stand: { <area>: '<updated>' } } -> { bereiche: [{ name, keys,
//                                      updated, data? }] } – data only for areas that have changed
//   POST /api/pinn/areas/save  { bereich, expectedUpdated, data } -> 200 { success, updated } |
//                                      409 { conflict, updated, data } (someone else saved in between –
//                                      the app merges both states and tries again)
//                                      Guest accounts cannot change the guest menus (settings area).
//
// IMPORTANT: PocketBase runs every route handler isolated – functions declared at file level are not
// visible inside a handler. Everything lives in pinn-areas.js and is fetched with require().
// No schedule – something only runs when the app loads or saves an area.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { /* ignore */ }
    try {
        require(`${__hooks}/pinn-areas.js`).migrateAll();
    } catch (err) {
        console.log("[Areas] Set-up failed: " + err.message);
    }
});

["/api/pinn/areas", "/api/pinn/bereiche"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const B = require(`${__hooks}/pinn-areas.js`);
    try {
        const familyId = B.httpFamily(e);
        if (!familyId) return B.httpSend(e, 403, { error: srvMsg("srv.profileNoFamily") });
        if (!B.ensureSchema()) return B.httpSend(e, 503, { error: srvMsg("srv.areasNotSetUp") });
        const body = B.httpBody(e);
        return B.httpSend(e, 200, { areas: B.list(familyId, body.revision, { former: require(`${__hooks}/pinn-routes.js`).former(e) }) });
    } catch (ex) {
        return B.httpFail(e, "Load", ex, 500);
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/areas/save", "/api/pinn/bereiche/speichern"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const B = require(`${__hooks}/pinn-areas.js`);
    try {
        const familyId = B.httpFamily(e);
        if (!familyId) return B.httpSend(e, 403, { error: srvMsg("srv.profileNoFamily") });
        if (!B.ensureSchema()) return B.httpSend(e, 503, { error: srvMsg("srv.areasNotSetUp") });
        let guest = false;
        try { guest = require(`${__hooks}/pinn-users.js`).isGuest(e); } catch (err) { guest = false; }
        const body = B.httpBody(e);
        const r = B.save(familyId, body, { guest: guest, former: require(`${__hooks}/pinn-routes.js`).former(e) });
        // entries a person deleted by hand go to the trash (since 2.9.0)
        if (r.saved && !guest && Array.isArray(body.deleted) && body.deleted.length) require(`${__hooks}/pinn-trash.js`).keepFromData(e.auth, "area:" + r.name, r.previous, r.saved, body.deleted);
        if (r.saved) B.afterSave(familyId, r.name, r.previous, r.saved, e.auth);
        return B.httpSend(e, r.status, r.body);
    } catch (ex) {
        return B.httpFail(e, "Save", ex, 500);
    }
}, $apis.requireAuth("profiles")));
