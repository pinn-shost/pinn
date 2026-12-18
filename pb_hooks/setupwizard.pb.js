// pb_hooks/setupwizard.pb.js
// Initial set-up of pinn. - routes for the main admin's set-up wizard.
// The actual work lives in pinn-setupwizard.js (saving, checking, restart).
//
//  GET  /api/pinn/setup/open        without sign-in: only { open, finished } for the sign-in form
//  GET  /api/pinn/setup              main admin: all values (keys only masked), status
//  POST /api/pinn/setup/save         main admin: { values, meta } store temporarily
//  POST /api/pinn/setup/test         main admin: { kind, values } - DuckDNS, Google, AI, Traccar, Home Assistant
//                                    -> { ok, code: "ok" | "missing" | "invalid" | "network" | … }
//  POST /api/pinn/setup/finish       main admin: { values, meta } save, mark as finished, restart
//  POST /api/pinn/setup/restart      main admin: restart pinn. (takes over stored values)
// Details (meta) and codes are English since 2.0.0 (stage F2c); the former ones are accepted, and a former route address
// gets them back (pinn-setupwizard.js statusToFormer(), codes through pinn-routes.js answer()).

onBootstrap((e) => {
    e.next();
    try {
        const lib = require(`${__hooks}/pinn-setupwizard.js`);
        lib.markBoot();
        lib.restartDone();
        const o = lib.folderStatus();
        const st = lib.load();
        console.log("[Set-up] Folder konfig: " + o + ", set-up " + (st.finished ? "finished" : "open") + ".");
    } catch (err) {
        console.log("[Set-up] Start: " + err.message);
    }
});

// Fallback in case the immediate restart did not work
cronAdd("pinnSetupRestart", "* * * * *", () => {
    try {
        const lib = require(`${__hooks}/pinn-setupwizard.js`);
        if (lib.restartDue()) {
            console.log("[Set-up] Restart for new settings …");
            lib.restartDone();
            $os.exit(0);
        }
    } catch (err) { /* ignore */ }
});

// Error response: is directly in every handler (helper functions at file level are not visible in
// PocketBase's isolated handlers).

["/api/pinn/setup/open", "/api/pinn/einrichtung/offen"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-setupwizard.js`).open()));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { open: false, finished: false }));
    }
}));

["/api/pinn/setup", "/api/pinn/einrichtung"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-users.js`).isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminSetup") }));
    try {
        const R = require(`${__hooks}/pinn-routes.js`), lib = require(`${__hooks}/pinn-setupwizard.js`);
        const out = lib.status();
        return e.json(200, R.answer(e, R.former(e) ? lib.statusToFormer(out) : out));
    } catch (err) {
        return e.json(500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/setup/save", "/api/pinn/einrichtung/speichern"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-users.js`).isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminSetup") }));
    const lib = require(`${__hooks}/pinn-setupwizard.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const st = lib.merge(lib.load(), body.values, body.meta);
        lib.save(st);
        const R = require(`${__hooks}/pinn-routes.js`), out = lib.status();
        return e.json(200, R.answer(e, R.former(e) ? lib.statusToFormer(out) : out));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", field: err.pinnField || "" }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/setup/test", "/api/pinn/einrichtung/test"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-users.js`).isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminSetup") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-setupwizard.js`).test(String(body.kind || ""), body.values || {})));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ok: false, code: "network", details: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/setup/finish", "/api/pinn/einrichtung/abschliessen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-users.js`).isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminSetup") }));
    const lib = require(`${__hooks}/pinn-setupwizard.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const st = lib.merge(lib.load(), body.values, body.meta);
        st.finished = true;
        st.finishedAt = Date.now();
        lib.save(st);
        const status = lib.status();
        // restart = pinn. restarts now to take over the new values (since 2.0.0 stage E the status says restartNeeded –
        // the check still read the former name and never restarted; fixed in stage F2c)
        status.restart = status.restartNeeded ? lib.restart() : false;
        const R = require(`${__hooks}/pinn-routes.js`);
        return e.json(200, R.answer(e, R.former(e) ? lib.statusToFormer(status) : status));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", field: err.pinnField || "" }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/setup/restart", "/api/pinn/einrichtung/neustart"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-users.js`).isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminRestart") }));
    const ok = require(`${__hooks}/pinn-setupwizard.js`).restart();
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { restart: true, now: ok }));
}, $apis.requireAuth("profiles")));
