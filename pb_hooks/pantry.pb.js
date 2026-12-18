// pb_hooks/pantry.pb.js
// Pantry 2.0: best-before date (push) and barcode lookup. The logic lives in pinn-pantry.js.
//
// Routes (signed in only, not for guest accounts):
//   GET  /api/pinn/pantry/barcode?code=4006381333931   product name, brand, quantity, category hint
//                                                      from Open Food / Beauty / Products / Pet Food Facts
//   POST /api/pinn/pantry/check                      send due BBD reminders of the own family now
//                                                      (the app calls this after saving;
//                                                      only between 9 a.m. and 9 p.m., nothing is sent twice)
//
// Schedule: hourly (minute 41) - the actual check of all families only runs once a day from 9 a.m.

cronAdd("pinnPantry", "41 * * * *", () => {
    try {
        require(`${__hooks}/pinn-pantry.js`).runReminders({});
    } catch (err) {
        console.log("[Pantry] Schedule error: " + err.message);
    }
});

["/api/pinn/pantry/barcode", "/api/pinn/vorrat/barcode"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { found: false, error: srvMsg("srv.notForGuests") }));
    if (!lib.familyOf(e)) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { found: false }));
    let code = "";
    try { code = String(e.request.url.query().get("code") || ""); } catch (err) { code = ""; }
    try {
        const found = require(`${__hooks}/pinn-pantry.js`).lookupBarcode(code);
        // category: English since 2.0.0 (stage F2); a former route address gets the former category ID
        if (found && found.category && require(`${__hooks}/pinn-routes.js`).former(e)) {
            found.category = require(`${__hooks}/pinn-vocab.js`).former("pantryCategory", found.category);
        }
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, found));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { found: false, network: true, error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/pantry/check", "/api/pinn/vorrat/pruefen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.notForGuests") }));
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false }));
    try {
        const r = require(`${__hooks}/pinn-pantry.js`).runReminders({ familyId: familyId });
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({ success: true }, r)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false, error: err.message }));
    }
}, $apis.requireAuth("profiles")));
