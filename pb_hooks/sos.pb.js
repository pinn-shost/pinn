// pb_hooks/sos.pb.js
// SOS – call for help (core of pinn. since 1.175.0; until 1.174 the routes were part of ortung.pb.js). The logic lives in pinn-sos.js.
// The addresses stay the same, so the app, the service worker and the add-on "Location" keep working.
//
// On start (via pinn-schema.js): creates the locked collection "sos_alarme".
//
// Routes (signed in, not for guest accounts):
//   GET  /api/pinn/sos             running (and just finished) SOS of the family with the current location -> { sos, waysHome, now }
//                                         (+ waysHome, home, shops from the add-on "Location", if it is switched on)
//   POST /api/pinn/sos/end        { id }                    all-clear - push to all
//   POST /api/pinn/sos/trigger    { lat?, lon?, accuracy? }  SOS button in pinn. -> { ok, id }
// English keys since 2.0.0 (stage E2b); the former addresses (/api/pinn/ortung/sos …) and requests without "X-Pinn-Api: 2"
// get the former keys as well (heimwege, aktiv, zeit …).

["/api/pinn/sos", "/api/pinn/ortung/sos"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const R = require(`${__hooks}/pinn-routes.js`);
    const S = require(`${__hooks}/pinn-sos.js`);
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(200, R.answer(e, { sos: [], waysHome: [], now: Date.now() }, S.FORMER_KEYS));
    try {
        return e.json(200, R.answer(e, S.list(e), S.FORMER_KEYS));
    } catch (err) {
        return e.json(200, R.answer(e, { sos: [], waysHome: [], now: Date.now(), error: err.message }, S.FORMER_KEYS));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/sos/end", "/api/pinn/ortung/sos-ende"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-sos.js`).end(e, require(`${__hooks}/pinn-routes.js`).input(e))));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/sos/trigger", "/api/pinn/ortung/sos-ausloesen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-sos.js`).raise(e, require(`${__hooks}/pinn-routes.js`).input(e))));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));
