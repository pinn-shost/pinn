// pb_hooks/export.pb.js
// Data export: complete family (or flat share) as a ZIP - data + documents.
// Settings → Data → "Export family" (admins) or main admin → Families.
// The logic lives in pinn-export.js, the ZIP is built by the app itself (pb_public/dataexport.js).
//
//  GET /api/pinn/export/overview?family=<id>                      content, count, size
//  GET /api/pinn/export/collection?family=<id>&name=<collection>    records of a collection + file list
//  GET /api/pinn/export/file?family=<id>&collection=<c>&record=<id>&name=<file>   one file
// (the former parameter names ?familie=, ?sammlung=, ?datensatz= still work – pinn-params.js)
//
// "family" is only needed for the main admin (family admins always export their own family).
// No schedule - something only runs when someone starts an export.

// Note: PocketBase runs every handler in isolation - helpers therefore live in the handler itself
// or in pinn-export.js.

["/api/pinn/export/overview", "/api/pinn/export/uebersicht"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const q = (n) => require(`${__hooks}/pinn-params.js`).get(e, n);
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-export.js`).overview(e, q("family"))));
    } catch (err) {
        if (!err.pinnStatus) console.log("[Export] Overview: " + err.message);
        return e.json(err.pinnStatus || 500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error" }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/export/collection", "/api/pinn/export/sammlung"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const q = (n) => require(`${__hooks}/pinn-params.js`).get(e, n);
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-export.js`).collection(e, q("family"), q("name"))));
    } catch (err) {
        if (!err.pinnStatus) console.log("[Export] Collection " + q("name") + ": " + err.message);
        return e.json(err.pinnStatus || 500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error" }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/export/file", "/api/pinn/export/datei"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const q = (n) => require(`${__hooks}/pinn-params.js`).get(e, n);
    try {
        const out = require(`${__hooks}/pinn-export.js`).file(e, q("family"), q("collection"), q("record"), q("name"));
        if (out === true) return;
        return out;
    } catch (err) {
        if (!err.pinnStatus) console.log("[Export] Datei: " + err.message);
        return e.json(err.pinnStatus || 500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error" }));
    }
}, $apis.requireAuth("profiles")));
