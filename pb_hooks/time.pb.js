// pb_hooks/time.pb.js
// Time zone per profile (since 1.150.0). The logic lives in pinn-time.js.
//
//   GET  /api/pinn/time                          -> { zone, bis, standard }  (what the server knows about this profile)
//   POST /api/pinn/time  { zone, wechsel, bis }  -> { zone, bis, standard }  (the app sends the time zone of the device
//                                                  with a table of its UTC offsets; see pinn-time.js)
// Guests have no time zone of their own (they never receive reminders).

["/api/pinn/time", "/api/pinn/zeit"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-time.js`).view(e.auth.id)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { zone: "Europe/Berlin", until: 0, isDefault: true, error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/time", "/api/pinn/zeit"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.notAllowed") }));
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-time.js`).setForUser(e.auth.id, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));
