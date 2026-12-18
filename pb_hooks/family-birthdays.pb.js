// pb_hooks/family-birthdays.pb.js
// Birthdays in the family (date of birth from the emergency pass). The logic lives in
// pinn-family-birthdays.js.
//
// Schedule: every 5 minutes - push "... has a birthday today" to the other profiles of the family, at the
// time of their daily overview (default 07:00), only once per profile and day.
//
// Routes (signed in only):
//   GET  /api/pinn/birthday          { heute, gesehen: [<member ID>, ...] }  birthday animation already shown?
//   POST /api/pinn/birthday/seen  { mitglied }                            animation shown (all devices)

cronAdd("pinnFamilyBirthdays", "*/5 * * * *", () => {
    try {
        require(`${__hooks}/pinn-family-birthdays.js`).runCron();
    } catch (err) {
        console.log("[Birthday] Schedule error: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Birthdays in the family: " + err.message); } catch (e2) { /* ignore */ }
    }
});

["/api/pinn/birthday", "/api/pinn/geburtstag"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-family-birthdays.js`).stateFor(e.auth)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/birthday/seen", "/api/pinn/geburtstag/gesehen"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({ success: true }, require(`${__hooks}/pinn-family-birthdays.js`).markSeen(e.auth, body.member))));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));
