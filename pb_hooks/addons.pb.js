// pb_hooks/addons.pb.js
// Add-ons (since 1.171.0): routes for the app and the card "Settings → Add-ons". The work is done in pinn-addons.js.
//
//  GET  /api/pinn/addons/load          without sign-in: switched-on add-ons with their files (the app loads them itself)
//  GET  /api/pinn/addons                admins: catalogue + installed add-ons + amount of data (?check=1 asks GitHub right away; ?pruefen=1 until 2.0.0)
//  POST /api/pinn/addons/switch       { id, an }      on = download if needed and switch on, off = hide (files and data stay)
//  POST /api/pinn/addons/auto           { id, an }      "keep up to date automatically"
//  POST /api/pinn/addons/update  { id }          install the newest version now
//  POST /api/pinn/addons/delete-data { id, confirmed: id }  back up, then delete the data of the add-on (all families; until 2.0.2 "bestaetigt")
//  POST /api/pinn/addons/restore { id, datei }  bring back the data of such a backup
//  since 1.192.0: switch and update take "withDeps": true = also switch on/update the bases (or switch off the add-ons built on it);
//                without it they answer 400 with code "needs_bases" / "needed_by" (until 2.0.2 "abhaengig" / "gebraucht") and the list of
//                add-ons in "list"
//  POST /api/pinn/addons/private         { manifest, files: [{ path, text }], mit }   private add-on from a ZIP (unpacked by the app)
//                since 2.6.0 "replaceAuthor": true = the add-on replaces one of another author with the same ID
//  POST /api/pinn/addons/private-check { manifest, files }   since 1.192.1: what the ZIP would do (new / update / repair / older)
//  POST /api/pinn/addons/revert        { id }   since 1.192.1: back to the version before the last update
//  POST /api/pinn/addons/error         { id, wo, meldung, details, version }   any signed-in profile: error inside an add-on -> error log
// Changing anything affects every family on the server: only the main admin, an admin while there is only one family, or an admin
// with the right "updates & restore" (the same rule as for updates, pinn-system.js#rechte).
//
//  start                     takes over add-ons that are already there (protection of existing installations), cleans old loader lines
//  cron „pinnErweiterungen“  every 2 minutes: pending installs (at most every 10 minutes per add-on); at night (03–06 h) the automatic updates
//  cron „pinnAddonsRestart“ every minute: restart after new hooks, if the immediate restart did not work

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Add-ons] App schema check failed: " + err.message); }
    try {
        const lib = require(`${__hooks}/pinn-addons.js`);
        lib.markBoot();
        lib.restartDone();
        lib.ensureState();
    } catch (err) { console.log("[Add-ons] Start: " + err.message); }
});

cronAdd("pinnAddons", "*/2 * * * *", () => {
    try { require(`${__hooks}/pinn-addons.js`).cron(); } catch (err) { console.log("[Add-ons] Check failed: " + err.message); }
});

cronAdd("pinnAddonsRestart", "* * * * *", () => {
    try {
        const lib = require(`${__hooks}/pinn-addons.js`);
        if (lib.restartDue()) {
            console.log("[Add-ons] Restart for new add-on files …");
            lib.restartDone();
            $os.exit(0);
        }
    } catch (err) { /* ignore */ }
});

["/api/pinn/addons/load", "/api/pinn/erweiterungen/laden"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-addons.js`).loadList()));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { core: "", list: [], deleted: {}, error: err.message }));
    }
}));

["/api/pinn/addons", "/api/pinn/erweiterungen"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const rights = require(`${__hooks}/pinn-system.js`).rights(e);
    if (!rights.admin) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsAdminsOnly") }));
    const check = require(`${__hooks}/pinn-params.js`).get(e, "check") === "1";
    try {
        const out = require(`${__hooks}/pinn-addons.js`).overview(e, check);
        out.allowed = !!rights.allowed;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out));
    } catch (err) {
        return e.json(500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/addons/switch", "/api/pinn/erweiterungen/schalten"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsMainAdmin"), code: "rights" }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const out = require(`${__hooks}/pinn-addons.js`).setOn(String(body.id || ""), body.on === true, { withDeps: body.withDeps === true });
        console.log("[Add-ons] \"" + String(body.id) + "\" " + (body.on === true ? "switched on" : "switched off") + " by " + e.auth.getString("username"));
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", list: err.pinnList || [] }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/addons/auto", "/api/pinn/erweiterungen/auto"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsMainAdmin"), code: "rights" }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-addons.js`).setAuto(String(body.id || ""), body.on === true)));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", list: err.pinnList || [] }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/addons/update", "/api/pinn/erweiterungen/aktualisieren"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsMainAdmin"), code: "rights" }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const out = require(`${__hooks}/pinn-addons.js`).install(String(body.id || ""), { withDeps: body.withDeps === true });
        console.log("[Add-ons] \"" + String(body.id) + "\" updated by " + e.auth.getString("username"));
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", list: err.pinnList || [] }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/addons/delete-data", "/api/pinn/erweiterungen/daten-loeschen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsMainAdmin"), code: "rights" }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    const id = String(body.id || "");
    if (!id || String(body.confirmed || body.bestaetigt || "") !== id) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.confirmDelete"), code: "confirm" }));
    try {
        const out = require(`${__hooks}/pinn-addons.js`).deleteData(id);
        console.log("[Add-ons] Data of \"" + id + "\" deleted by " + e.auth.getString("username"));
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", list: err.pinnList || [] }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/addons/restore", "/api/pinn/erweiterungen/wiederherstellen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsMainAdmin"), code: "rights" }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-addons.js`).restoreData(String(body.id || ""), String(body.file || ""))));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", list: err.pinnList || [] }));
    }
}, $apis.requireAuth("profiles")));

// ZIP check (since 1.192.1): what the ZIP would do – new, update, repair or an older version, with the number of files. Writes nothing.
["/api/pinn/addons/private-check", "/api/pinn/erweiterungen/privat-pruefen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsMainAdmin"), code: "rights" }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const plan = require(`${__hooks}/pinn-addons.js`).zipPlan(body.manifest, body.files);
        plan.kind = require(`${__hooks}/pinn-routes.js`).value(e, "zipPlan", plan.kind);   // former address: neu, reparatur, aelter
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, plan));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", list: err.pinnList || [] }));
    }
}, $apis.requireAuth("profiles")));

// Back to the version before an update (since 1.192.1): { id }
["/api/pinn/addons/revert", "/api/pinn/erweiterungen/zurueck"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsMainAdmin"), code: "rights" }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const out = require(`${__hooks}/pinn-addons.js`).restorePrevious(String(body.id || ""));
        console.log("[Add-ons] \"" + out.id + "\" back to " + out.version + " by " + e.auth.getString("username"));
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error" }));
    }
}, $apis.requireAuth("profiles")));

// Add-on from a ZIP (since 1.192.0; update/repair since 1.192.1): the app unpacks it and sends { manifest, files: [{ path, text }], mit }
["/api/pinn/addons/private", "/api/pinn/erweiterungen/privat"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.addonsMainAdmin"), code: "rights" }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const out = require(`${__hooks}/pinn-addons.js`).installPrivate(body.manifest, body.files, { withDeps: body.withDeps === true, replaceAuthor: body.replaceAuthor === true });
        console.log("[Add-ons] \"" + out.id + "\" " + out.version + " uploaded as a ZIP by " + e.auth.getString("username"));
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error", list: err.pinnList || [] }));
    }
}, $apis.requireAuth("profiles")));

// Error inside an add-on, reported by the app (since 1.192.0) -> error log, area "addons". At most 30 a profile per hour,
// only for add-ons that are installed here.
["/api/pinn/addons/error", "/api/pinn/erweiterungen/fehler"].forEach((path) => routerAdd("POST", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
        const id = String(body.id || "");
        const addonInfo = require(`${__hooks}/pinn-addons.js`);
        if (!/^[a-z][a-z0-9]{1,23}$/.test(id) || !addonInfo.readManifest(id)) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ok: false }));
        const key = "pinnAddonErr:" + e.auth.id;
        const now = Date.now();
        let c = null;
        try { c = $app.store().get(key); } catch (err) { c = null; }
        if (!c || now - (c.t || 0) > 3600000) c = { t: now, n: 0 };
        if (c.n >= 30) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ok: false, limitReached: true }));
        c.n++;
        try { $app.store().set(key, c); } catch (err) { /* ignore */ }
        const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001F]+/g, " ").trim().slice(0, max);
        const ver = clean(body.version, 30);
        const where = clean(body.where, 60);
        require(`${__hooks}/pinn-errorlog.js`).error("addons", id + (ver ? " " + ver : "") + (where ? " · " + where : "") + ": " + clean(body.message, 300), {
            family: e.auth.getString("family"), user: e.auth.id, details: String(body.details || "").slice(0, 1500),
        });
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ok: true }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ok: false }));
    }
}, $apis.requireAuth("profiles")));
