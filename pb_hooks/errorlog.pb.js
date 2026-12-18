// pb_hooks/errorlog.pb.js
// Admin error log - errors of the server hooks (calendar sync, push, waste calendar, sign-in ...)
// in the app instead of only in the Docker log. The logic lives in pinn-errorlog.js.
//
// On start (via pinn-schema.js): creates the locked collection "protokoll".
//
// Admins only (main admin: everything; family admins: their family, with only one family also the
// general server entries):
//   GET  /api/pinn/errorlog?area=&limit=&language=   { entries[], all, mainAdmin }  (?bereich=, ?sprache= still work)
//   GET  /api/pinn/errorlog/short              { darf, offen, warnungen, neueste }
//   POST /api/pinn/errorlog/clear            { kind: "fixed" | "all" } or { id }  (former values "behoben" | "alle" as well)
//
// Schedule: at night 03:47 - delete entries older than 30 days, keep 1000 at most.

cronAdd("pinnLogCleanup", "47 3 * * *", () => {
    try {
        require(`${__hooks}/pinn-errorlog.js`).cleanup();
    } catch (err) {
        console.log("[Error log] Tidying up failed: " + err.message);
    }
});

["/api/pinn/errorlog", "/api/pinn/protokoll"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const P = require(`${__hooks}/pinn-params.js`);
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-errorlog.js`).list(e, {
            bereich: P.get(e, "area"),
            limit: P.get(e, "limit"),
            sprache: P.get(e, "language"), // app language: German as stored, everything else in English
        })));
    } catch (err) {
        return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/errorlog/short", "/api/pinn/protokoll/kurz"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-errorlog.js`).short(e)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { allowed: false, error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/errorlog/clear", "/api/pinn/protokoll/leeren"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const n = require(`${__hooks}/pinn-errorlog.js`).clear(e, require(`${__hooks}/pinn-former.js`).value("errorLogClear", String(body.kind || "")) === "all" ? "all" : "fixed", body.id ? String(body.id) : "");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, deleted: n }));
    } catch (err) {
        return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));
