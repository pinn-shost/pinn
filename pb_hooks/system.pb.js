// pb_hooks/system.pb.js
// Backups, restore and updates at the push of a button (Settings → System or main admin).
// The actual work is done by the container „wartung“ (pinn-maintenance.sh); here only jobs are created.
// Shared functions: pinn-system.js
//
//  GET  /api/pinn/system                    admins: version, backups, job state, new version
//                                           (?check=1 asks GitHub right away instead of the cache,
//                                            ?prerelease=1 additionally searches for a pre-release – developer area;
//                                            ?pruefen= and ?vorab= until 2.0.0, still accepted)
//  GET  /api/pinn/system/status             without sign-in: only the state of the running job
//                                           (for the display while pinn. restarts)
//  POST /api/pinn/system/backup            admins: back up now
//  POST /api/pinn/system/restore           { file, scope: "data" | "all" } – main admin, or an admin
//                                           while there is only one family on the server (until 2.0.0 { datei,
//                                           umfang: "daten" | "alles" }, still accepted)
//  POST /api/pinn/system/update             install the newest version from GitHub – as above;
//                                           { prerelease: true } installs the newest pre-release instead
//  POST /api/pinn/system/permissions       { id, on } main admin only: a family admin may do updates and
//                                           restores (also with several families)
//  POST /api/pinn/system/auto               { on, rhythm: "daily" | "weekly", day: 0-6, time: "HH:MM" } – automatic
//                                           updates (as for update; since 1.138.0; former keys and values accepted)
//  Cron „pinnAutoUpdate“ (every 5 minutes): starts the automatic update at the chosen time (pinn-system.js#autoCheck)
//  Cron „pinnUpdateNotice“ (daily 10:05): push + bell card for the admins who may install updates while a
//                                           newer version is waiting (pinn-system.js#updateNotices, since 1.118.1)
//
// Values and error codes are English since 2.0.0 (stage F2c: backup/restore, running/done/error …). A former route
// address or an app window of an older version (no "X-Pinn-Api: 2") gets the former ones (pinn-system.js toFormer()).

// Error responses are written directly in every handler (file-level helper functions are not
// visible inside the isolated handlers of PocketBase).

routerAdd("GET", "/api/pinn/system", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-system.js`);
    if (!lib.rights(e).admin) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.backupsAdminsOnly") }));
    const P = require(`${__hooks}/pinn-params.js`);
    const check = P.get(e, "check") === "1";
    const prerelease = P.get(e, "prerelease") === "1";
    try {
        const R = require(`${__hooks}/pinn-routes.js`);
        const out = lib.status(e, check, prerelease);
        return e.json(200, R.answer(e, R.former(e) ? lib.toFormer(out) : out, lib.FORMER_MORE));
    } catch (err) {
        return e.json(500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles"));

routerAdd("GET", "/api/pinn/system/status", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const R = require(`${__hooks}/pinn-routes.js`), lib = require(`${__hooks}/pinn-system.js`);
        const out = lib.shortStatus();
        return e.json(200, R.answer(e, R.former(e) ? lib.toFormer(out) : out));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { job: null }));
    }
});

["/api/pinn/system/backup", "/api/pinn/system/sichern"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-system.js`);
    if (!lib.rights(e).admin) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.backupCreateAdminsOnly") }));
    try {
        const R = require(`${__hooks}/pinn-routes.js`), out = lib.backup();
        return e.json(200, R.answer(e, R.former(e) ? lib.toFormer(out) : out));
    } catch (err) {
        return e.json((err.pinnCode || "error") === "busy" ? 409 : 400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error" }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/system/restore", "/api/pinn/system/wiederherstellen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-system.js`);
    if (!lib.rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.restoreMainAdmin") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const res = lib.restore(body.file, body.scope);
        const out = { id: res.id, kind: res.kind, scope: require(`${__hooks}/pinn-vocab.js`).value("maintenance", String(body.scope || "")) === "all" ? "all" : "data" };
        console.log("[System] Restore started: " + String(body.file) + " (" + (out.scope === "all" ? "everything" : "data") + ") by " + e.auth.getString("username"));
        const R = require(`${__hooks}/pinn-routes.js`);
        return e.json(200, R.answer(e, R.former(e) ? lib.toFormer(out) : out));
    } catch (err) {
        return e.json((err.pinnCode || "error") === "busy" ? 409 : 400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error" }));
    }
}, $apis.requireAuth("profiles")));

routerAdd("POST", "/api/pinn/system/update", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-system.js`);
    if (!lib.rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.updateMainAdmin") }));
    let prerelease = false;
    try { prerelease = (require(`${__hooks}/pinn-routes.js`).input(e) || {}).prerelease === true; } catch (err) { prerelease = false; }
    try {
        const out = lib.update(prerelease);
        console.log("[System] " + (prerelease ? "Pre-release " : "Update to ") + out.version + " started by " + e.auth.getString("username"));
        const R = require(`${__hooks}/pinn-routes.js`);
        return e.json(200, R.answer(e, R.former(e) ? lib.toFormer(out) : out));
    } catch (err) {
        return e.json((err.pinnCode || "error") === "busy" ? 409 : 400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error" }));
    }
}, $apis.requireAuth("profiles"));

["/api/pinn/system/permissions", "/api/pinn/system/rechte"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const b = require(`${__hooks}/pinn-users.js`);
    if (!b.isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.rightMainAdmin") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const out = require(`${__hooks}/pinn-system.js`).setRights(body.id, !!body.on);
        console.log("[System] Right for updates/restore " + (out.systemRights ? "granted" : "withdrawn") + " (profile " + out.id + ")");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

routerAdd("POST", "/api/pinn/system/auto", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-system.js`);
    if (!lib.rights(e).allowed) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.autoUpdateMainAdmin") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        const out = lib.autoSet(body);
        console.log("[System] Automatic updates " + (out.on ? "switched on (" + out.rhythm + " " + out.time + ")" : "switched off") + " by " + e.auth.getString("username"));
        const R = require(`${__hooks}/pinn-routes.js`);
        const answer = { success: true, auto: out };
        return e.json(200, R.answer(e, R.former(e) ? lib.toFormer(answer) : answer, lib.FORMER_MORE));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "error" }));
    }
}, $apis.requireAuth("profiles"));

cronAdd("pinnAutoUpdate", "*/5 * * * *", () => {
    try {
        const r = require(`${__hooks}/pinn-system.js`).autoCheck();
        if (r.action === "started") console.log("[System] Automatic update to " + r.version + " started.");
        else if (r.action === "none") console.log("[System] Automatic update: pinn. is up to date.");
        else if (r.action !== "nothing" && r.action !== "busy") console.log("[System] Automatic update: " + r.action + (r.code ? " (" + r.code + ")" : ""));
    } catch (err) {
        console.log("[System] Automatic update failed: " + err.message);
    }
});

cronAdd("pinnUpdateNotice", "5 10 * * *", () => {
    try {
        const r = require(`${__hooks}/pinn-system.js`).updateNotices();
        if (r.newer) console.log("[System] Update " + r.version + " available – push: " + r.push + ", bell: " + r.bell);
    } catch (err) {
        console.log("[System] Update notice failed: " + err.message);
    }
});
