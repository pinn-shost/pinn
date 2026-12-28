// pb_hooks/trash.pb.js
// Trash (since 2.9.0): what was deleted in the last 30 days. The logic lives in pinn-trash.js.
//
// Routes (signed-in only; guests, kids' page profiles and members with the child lock get an empty list):
//   GET  /api/pinn/trash            -> { entries: [{ id, kind, title, by, mine, at, files, parent }], days, allowed }
//   POST /api/pinn/trash/restore    { id } -> { success, kind, source, area, event? }
//   POST /api/pinn/trash/delete     { id } delete for good
//   POST /api/pinn/trash/empty      { mine? }
//
// Documents and receipts are deleted through the collection API of PocketBase, so they are caught here.

onRecordDeleteRequest((e) => {
    try {
        const name = e.collection.name;
        if (e.auth && e.auth.collection().name === "profiles") {
            const rec = e.record;
            const doc = name === "documents";
            require(`${__hooks}/pinn-trash.js`).keepRecord(e.auth, rec, {
                kind: doc ? "document" : "receipt",
                title: rec.getString(doc ? "title" : "name"),
                fileField: doc ? "files" : "file",
                private: doc && !!rec.getString("visible"),
            });
        }
    } catch (err) { console.log("[Trash] Document not kept: " + err.message); }
    e.next();
}, "documents", "finance_documents");

cronAdd("pinnTrash", "23 3 * * *", () => {
    try { require(`${__hooks}/pinn-trash.js`).purge(""); } catch (err) { console.log("[Trash] Clean-up failed: " + err.message); }
});

routerAdd("GET", "/api/pinn/trash", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const routes = require(`${__hooks}/pinn-routes.js`);
    try { return e.json(200, routes.answer(e, require(`${__hooks}/pinn-trash.js`).list(e.auth))); }
    catch (err) { return e.json(400, routes.answer(e, { error: err.message })); }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/trash/restore", (e) => {
    const routes = require(`${__hooks}/pinn-routes.js`);
    try { return e.json(200, routes.answer(e, require(`${__hooks}/pinn-trash.js`).restore(e, (routes.input(e) || {}).id))); }
    catch (err) { return e.json(400, routes.answer(e, { error: err.message })); }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/trash/delete", (e) => {
    const routes = require(`${__hooks}/pinn-routes.js`);
    try { return e.json(200, routes.answer(e, require(`${__hooks}/pinn-trash.js`).remove(e.auth, (routes.input(e) || {}).id))); }
    catch (err) { return e.json(400, routes.answer(e, { error: err.message })); }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/trash/empty", (e) => {
    const routes = require(`${__hooks}/pinn-routes.js`);
    try { return e.json(200, routes.answer(e, require(`${__hooks}/pinn-trash.js`).empty(e.auth, (routes.input(e) || {}).mine === true))); }
    catch (err) { return e.json(400, routes.answer(e, { error: err.message })); }
}, $apis.requireAuth("profiles"));
