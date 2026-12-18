// pb_hooks/sessions.pb.js
// Device management: signed-in devices per profile with "Sign out". The logic lives in pinn-sessions.js.
//
// On start: creates the locked collection "sitzungen" (one record per device and profile),
//   adds the fields for device recognition if needed and merges duplicate devices
//   (e.g. from earlier app updates that each created a new device).
//
// On every sign-in of a profile (password, family dashboard, renewal at app start):
//   create or reuse a session and issue the token with the session ID.
// On every request with a token: if the session no longer exists, pinn. answers with 401 and
//   "X-Pinn-Signed-Out: 1" (and the former "X-Pinn-Abgemeldet: 1") - the app then deletes its data on the device.
//
// Signed in (own profile; family admins for profiles of their family; main admin for all):
//   GET  /api/pinn/sessions?user=              { user, own, sessions[], lock? }   (?benutzer= still works)
//   GET  /api/pinn/sessions/overview?family= (admins) per profile: number of devices and lock (?familie= still works)
//   POST /api/pinn/sessions/logout           { id }  session ID, "current" ("dieses" before 2.0.0) or "push:<id>" (push subscription
//                                               without a session, since 1.147.0)
//   POST /api/pinn/sessions/logout-all      { benutzer? }  own profile: all other devices
//                                               (response: new sign-in for this device),
//                                               other profile: sign out everywhere
//   POST /api/pinn/sessions/unlock         { benutzer }  (admins) lift the lock after failed attempts
//   POST /api/pinn/sessions/device             { name, typ, id, push? }  the app reports its device (since 1.147.0)
//   POST /api/pinn/sessions/rename         { id, name }  own name for a device ("" = detected name again)
//
// Schedule: at night 03:52 - merge duplicate devices and delete sessions whose
//   sign-in expired long ago.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { /* ignore */ }
    try {
        const sessions = require(`${__hooks}/pinn-sessions.js`);
        if (sessions.ensureSchema()) sessions.mergeDuplicates();
    } catch (err) {
        console.log("[Devices] Set-up failed: " + err.message);
    }
});

// Every request with a token: is the session still valid? (gentle, see pinn-sessions.js)
routerUse((e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (e.auth) {
        let ok = true;
        try { ok = require(`${__hooks}/pinn-sessions.js`).check(e); } catch (err) { ok = true; }
        if (!ok) {
            require(`${__hooks}/pinn-params.js`).setHeader(e, "X-Pinn-Signed-Out", "1");
            e.response.header().set("Cache-Control", "no-store");
            return e.json(401, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.deviceSignedOut"), signedOut: true }));
        }
    }
    return e.next();
});

// Sign-in: create the session and issue the token with the session ID
onRecordAuthRequest((e) => {
    try {
        require(`${__hooks}/pinn-sessions.js`).onLogin(e);
    } catch (err) {
        console.log("[Devices] Sign-in not recorded: " + err.message);
    }
    return e.next();
}, "profiles");

cronAdd("pinnSessionsCleanup", "52 3 * * *", () => {
    try {
        require(`${__hooks}/pinn-sessions.js`).cleanup();
    } catch (err) {
        console.log("[Devices] Tidying up failed: " + err.message);
    }
});

["/api/pinn/sessions", "/api/pinn/sitzungen"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const id = require(`${__hooks}/pinn-params.js`).get(e, "user");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-sessions.js`).list(e, id)));
    } catch (err) {
        return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/sessions/overview", "/api/pinn/sitzungen/uebersicht"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const fam = require(`${__hooks}/pinn-params.js`).get(e, "family");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-sessions.js`).overview(e, fam)));
    } catch (err) {
        return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/sessions/logout", "/api/pinn/sitzungen/abmelden"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-sessions.js`).logout(e, body.id)));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/sessions/logout-all", "/api/pinn/sitzungen/alle-abmelden"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    let r = null;
    try {
        r = require(`${__hooks}/pinn-sessions.js`).logoutAll(e, body.user);
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
    // Own profile: this device gets a new, valid sign-in (same session)
    if (r.own && r.rec) return $apis.recordAuthResponse(e, r.rec);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, signedOut: r.anzahl }));
}, $apis.requireAuth("profiles")));

// The app reports its device on every start (name, kind, device identifier; since 1.147.0)
["/api/pinn/sessions/device", "/api/pinn/sitzungen/geraet"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-sessions.js`).reportDevice(e, body)));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

// Own name for a device (since 1.147.0)
["/api/pinn/sessions/rename", "/api/pinn/sitzungen/umbenennen"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-sessions.js`).rename(e, body.id, body.name)));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/sessions/unlock", "/api/pinn/sitzungen/entsperren"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        require(`${__hooks}/pinn-sessions.js`).unlock(e, body.user);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));
