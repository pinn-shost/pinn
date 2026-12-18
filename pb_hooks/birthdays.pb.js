// pb_hooks/birthdays.pb.js
// Birthdays from the iCloud and Google contacts (logic: pinn-birthdays.js). Uses the family accounts
// from Settings → Calendar and - since 1.103 - also the profile's own iCloud account (only for this profile).
// No further setup.
//
//   GET  /api/pinn/birthdays               -> { eingerichtet, stand, liste: [{n, m, d, y, q}], fehler,
//                                                 quellen: {apple, google}, anzahl: {apple, google} }
//                                                 (q: "a" = iCloud, "g" = Google)
//   POST /api/pinn/birthdays/refresh -> sync right away (at most every 2 minutes)
//
// Guest accounts get no birthdays (contact data of the family).
// Schedule: once a day at 4:30 all families and profiles with a connected account, one after another.

cronAdd("pinnBirthdaysCron", "30 4 * * *", () => {
    try {
        require(`${__hooks}/pinn-birthdays.js`).runCron();
    } catch (err) {
        console.log("[Birthdays] Schedule failed: " + err.message);
    }
});

["/api/pinn/birthdays", "/api/pinn/geburtstage"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    e.response.header().set("Cache-Control", "no-store");
    const empty = { configured: false, revision: "", list: [], error: "" };
    if (lib.isGuest(e)) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, empty));
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, empty));
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-birthdays.js`).forFamily(familyId, e.auth ? e.auth.id : "")));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({}, empty, { error: srvMsg("srv.birthdaysReadFailed", { error: err.message }) })));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/birthdays/refresh", "/api/pinn/geburtstage/aktualisieren"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestsNoContacts") }));
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNoFamily") }));
    try {
        const data = require(`${__hooks}/pinn-birthdays.js`).refreshNow(familyId, e.auth ? e.auth.id : "");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({ success: !data.error }, data)));
    } catch (err) {
        return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));
