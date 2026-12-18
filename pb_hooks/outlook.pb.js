// pb_hooks/outlook.pb.js
// Weekly preview, monthly finance outlook and (since 1.142.0) the year in review. The logic lives in pinn-outlook.js, the contents are
// calculated by the app itself (index.html, section "Outlook").
//
// Routes (signed in only):
//   GET  /api/pinn/outlook              current week/month/year, "already seen", push switches of the profile and (since 1.142.2) the counter of completed tasks per year
//   POST /api/pinn/outlook/seen      {art: 'woche'|'monat'|'jahr', key}  hide the banner on all devices
//   POST /api/pinn/outlook/push         {woche?: bool, monat?: bool, jahr?: bool} personal push switches
//
// Schedule: every 10 minutes - but only works on Sundays, on the last day of the month or on 28 December between 6 and 10 p.m.,
// and then only once (marker in pb_data/pinn_outlook.json).

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { /* ignore */ }
    try { require(`${__hooks}/pinn-outlook.js`).pruneUsers(); } catch (err) { /* ignore */ }
});

cronAdd("pinnOutlook", "*/10 * * * *", () => {
    try {
        require(`${__hooks}/pinn-outlook.js`).runCron();
    } catch (err) {
        console.log("[Outlook] Schedule error: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Ausblick (Wochenvorschau/Monatsausblick): " + err.message); } catch (e2) { /* ignore */ }
    }
});

["/api/pinn/outlook", "/api/pinn/ausblick"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-outlook.js`).forAnswer(e, require(`${__hooks}/pinn-outlook.js`).stateFor(e.auth))));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/outlook/seen", "/api/pinn/ausblick/gesehen"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({ success: true }, require(`${__hooks}/pinn-outlook.js`).forAnswer(e, require(`${__hooks}/pinn-outlook.js`).markSeen(e.auth, String(body.kind || ""), body.key)))));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/outlook/push", "/api/pinn/ausblick/push"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({ success: true }, require(`${__hooks}/pinn-outlook.js`).forAnswer(e, require(`${__hooks}/pinn-outlook.js`).savePush(e.auth, body)))));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));
