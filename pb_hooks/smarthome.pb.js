// pb_hooks/smarthome.pb.js
// Smart home (Settings → Smart home or Household → house icon). The logic lives in pinn-smarthome.js.
//
// On startup (via pinn-schema.js): creates the locked collection "smarthome_credentials" or adds the field "ha".
// Schedule: every minute – Home Assistant: due automatic starts, queued actions, "When ticked off",
// plants (watering / mowing) and switching off again after a duration.
//
// Public, token only (for the Apple shortcut "pinn Automatik"):
//   GET  /api/pinn/smart/automatic?token=...   -> { actions: [{ shortcut, input, action, device, task, kind: "start" | "abhaken" }], count, waiting, time, date }
//                                                 (always also with the former keys aktionen, kurzbefehl, eingabe … –
//                                                 shortcuts set up before 2.0 keep working)
// Signed in:
//   GET  /api/pinn/smart/status                -> { active, token, fetched, busy, waiting, plants, ha: { connected, url, version, ... } }
//   POST /api/pinn/smart/reported              { taskId, kind: "start" | "done", actionId? }  the app started an Apple shortcut
//   POST /api/pinn/smart/ha/execute            { taskId? | plantId?, actionId, kind: "start" | "done" } -> { started } | { queued, from }
// Signed in, no guests:
//   POST /api/pinn/smart/set-up            Apple automation: create a new link (the old one stops working)
//   POST /api/pinn/smart/turn-off           Apple automation: delete the link
//   POST /api/pinn/smart/ha/connect          { url, token? }  checks and stores the access
//   POST /api/pinn/smart/ha/disconnect
//   GET  /api/pinn/smart/ha/entities         -> { entities: [{ id, name, domain, state }] }
//   POST /api/pinn/smart/ha/test               { entity, service, data? } | { ha: { kind: "segments", … }, room }
//   POST /api/pinn/smart/ha/vacuum             { entity: vacuum.… } -> { rooms, fanSpeeds, water, mopMode, sensors, … }
//   POST /api/pinn/smart/ha/state              { entity } -> { state, unit, name }  (e.g. fill level of a pet feeder)
// English keys since 2.0.0 (stage E2b); the former addresses and requests without "X-Pinn-Api: 2" get the former keys as well.

cronAdd("pinnSmartHomeHa", "* * * * *", () => {
    try {
        require(`${__hooks}/pinn-smarthome.js`).haCron();
    } catch (err) {
        console.log("[Smarthome] Schedule failed: " + err.message);
    }
});

["/api/pinn/smart/automatic", "/api/pinn/smart/automatik"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const token = e.request.url.query().get("token") || "";
        // Apple Shortcuts never send "X-Pinn-Api: 2": the answer always carries both names (shortcuts built before 2.0
        // read aktionen, kurzbefehl, eingabe – the guide in the app names the English keys since 2.0.0)
        // the kind of an action keeps its former value as well ("done" -> "abhaken"): a shortcut may compare it
        const out = require(`${__hooks}/pinn-smarthome.js`).automatic(token);
        if (out && Array.isArray(out.actions)) out.actions.forEach(a => { if (a && a.kind === "done") a.kind = "abhaken"; });
        return e.json(200, require(`${__hooks}/pinn-apikeys.js`).withFormer(out));
    } catch (err) {
        // unknown link: count it like a wrong device key (until 2.0.0 this compared the German message and never matched)
        if (err.unknownToken) {
            try { require(`${__hooks}/pinn-alarm.js`).countAndReport(e, "key", 20, 15 * 60 * 1000); } catch (err2) { /* ignore */ }
        }
        return e.json(403, require(`${__hooks}/pinn-apikeys.js`).withFormer({ actions: [], count: 0, error: err.message }));
    }
}));

routerAdd("GET", "/api/pinn/smart/status", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    try {
        const H = require(`${__hooks}/pinn-smarthome.js`);
        const st = H.status(lib.familyOf(e));
        if (lib.isGuest(e)) { st.token = ""; st.locked = true; }
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, st, H.FORMER_KEYS));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { active: false, ha: { connected: false }, error: err.message }));
    }
}, $apis.requireAuth("profiles"));

["/api/pinn/smart/reported", "/api/pinn/smart/gemeldet"].forEach((path) => routerAdd("POST", path, (e) => {
    const lib = require(`${__hooks}/pinn-users.js`);
    try {
        const body = require(`${__hooks}/pinn-routes.js`).input(e);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-smarthome.js`).reported(lib.familyOf(e), body.taskId, body.kind, body.actionId)));
    } catch (err) {
        return e.json(200, { ok: false, error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/smart/ha/execute", "/api/pinn/smart/ha/ausfuehren"].forEach((path) => routerAdd("POST", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    try {
        const H = require(`${__hooks}/pinn-smarthome.js`);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, H.haExecute(lib.familyOf(e), require(`${__hooks}/pinn-routes.js`).input(e)), H.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

// Non-guests only: setup (one handler each - PocketBase runs every handler isolated)
["/api/pinn/smart/set-up", "/api/pinn/smart/einrichten"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const H = require(`${__hooks}/pinn-smarthome.js`);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, H.setUp(lib.familyOf(e), require(`${__hooks}/pinn-routes.js`).input(e)), H.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/smart/turn-off", "/api/pinn/smart/ausschalten"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const H = require(`${__hooks}/pinn-smarthome.js`);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, H.turnOff(lib.familyOf(e), require(`${__hooks}/pinn-routes.js`).input(e)), H.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/smart/ha/connect", "/api/pinn/smart/ha/verbinden"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const H = require(`${__hooks}/pinn-smarthome.js`);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, H.haConnect(lib.familyOf(e), require(`${__hooks}/pinn-routes.js`).input(e)), H.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/smart/ha/disconnect", "/api/pinn/smart/ha/trennen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const H = require(`${__hooks}/pinn-smarthome.js`);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, H.haDisconnect(lib.familyOf(e), require(`${__hooks}/pinn-routes.js`).input(e)), H.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/smart/ha/entities", "/api/pinn/smart/ha/entitaeten"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-smarthome.js`).haEntities(lib.familyOf(e), {})));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

routerAdd("POST", "/api/pinn/smart/ha/test", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const H = require(`${__hooks}/pinn-smarthome.js`);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, H.haTest(lib.familyOf(e), require(`${__hooks}/pinn-routes.js`).input(e)), H.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles"));

["/api/pinn/smart/ha/vacuum", "/api/pinn/smart/ha/sauger"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const H = require(`${__hooks}/pinn-smarthome.js`);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, H.haVacuum(lib.familyOf(e), require(`${__hooks}/pinn-routes.js`).input(e)), H.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/smart/ha/state", "/api/pinn/smart/ha/zustand"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-smarthome.js`).haStateOf(lib.familyOf(e), require(`${__hooks}/pinn-routes.js`).input(e).entity)));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));
