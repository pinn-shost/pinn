// pb_hooks/sos.pb.js
// SOS – call for help (core of pinn. since 1.175.0; until 1.174 the routes were part of ortung.pb.js). The logic lives in pinn-sos.js.
// The addresses stay the same, so the app, the service worker and the add-on "Location" keep working.
//
// On start (via pinn-schema.js): creates the locked collection "sos_alarme".
//
// Routes (signed in, not for guest accounts):
//   GET  /api/pinn/ortung/sos             running (and just finished) SOS of the family with the current location
//                                         (+ heimwege, zuhause, laeden from the add-on "Location", if it is switched on)
//   POST /api/pinn/ortung/sos-ende        { id }                 all-clear - push to all
//   POST /api/pinn/ortung/sos-ausloesen   { lat?, lon?, genau? }  SOS button in pinn. -> { ok, id }

routerAdd("GET", "/api/pinn/ortung/sos", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-benutzer.js`).isGuest(e)) return e.json(200, { sos: [], heimwege: [], jetzt: Date.now() });
    try {
        return e.json(200, require(`${__hooks}/pinn-sos.js`).list(e));
    } catch (err) {
        return e.json(200, { sos: [], heimwege: [], jetzt: Date.now(), error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/ortung/sos-ende", (e) => {
    if (require(`${__hooks}/pinn-benutzer.js`).isGuest(e)) return e.json(403, { error: "Nicht erlaubt." });
    try {
        return e.json(200, require(`${__hooks}/pinn-sos.js`).end(e, e.requestInfo().body || {}));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/ortung/sos-ausloesen", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-benutzer.js`).isGuest(e)) return e.json(403, { error: "Nicht erlaubt." });
    try {
        return e.json(200, require(`${__hooks}/pinn-sos.js`).raise(e, e.requestInfo().body || {}));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));
