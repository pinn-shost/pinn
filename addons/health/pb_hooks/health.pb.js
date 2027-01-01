// pb_hooks/health.pb.js
// Add-on "health" (since pinn. 1.178.0; from 1.149.0 to 1.177 part of the core; until add-on 2.0.0 "gesundheit"): health page per person.
// The logic lives in pinn-health.js, the data in the collection "health" of this add-on (the add-on sets it up itself, also while it
// is switched off). The emergency pass is not part of it - it stays in the family data of pinn.
//
//   GET  /api/pinn/health                    -> { people: [{ member, child, data, updated }], me }
//        only the members the signed-in profile may see (own member; for adults also the children)
//   POST /api/pinn/health  { member, data, expected? }
//        saves the health data of one member; with "expected" (updated of the last read) a changed record
//        answers 409 { conflict, updated, data } so the app can merge and send again.
//   The former address /api/pinn/gesundheit still works for an app that has the script of version 1.x in its cache: it takes
//   { mitglied, daten } and answers in the former form ({ personen: [{ mitglied, kind, daten, updated }], ich }).
// Guests get nothing. Switched off (Settings → Add-ons): GET answers { people: [], off: true }, POST is refused, no reminders.
//
// Schedule (since 1.149.1): every 5 minutes - push reminders (medication, drinking, hand washing …) to the profile
// of the person themself, as set in their health data. The logic lives in pinn-health.js#runCron. The texts of the
// messages (push.health.*) stay in pinn. (pinn-pushtext.js).

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Health] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-health.js`).ensureSchema(); } catch (err) { console.log("[Health] Set-up failed: " + err.message); }
});

cronAdd("pinnHealth", "*/5 * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("health")) return;
        require(`${__hooks}/pinn-health.js`).runCron();
    } catch (err) {
        console.log("[Health] Schedule error: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Health: " + err.message); } catch (e2) { /* ignore */ }
    }
});

["/api/pinn/health", "/api/pinn/gesundheit"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-health.js`);
    // (handlers run in their own context – the address is read from the request, never from the surrounding code)
    let former = false;
    try { former = String(e.request.url.path || "").indexOf("/api/pinn/gesundheit") === 0; } catch (err) { former = false; }
    let out;
    if (!require(`${__hooks}/pinn-addons.js`).isOn("health")) out = { people: [], off: true };
    else {
        try { out = lib.list(e); } catch (err) { out = { people: [], error: err.message }; }
    }
    return e.json(200, former ? lib.listFormer(out) : out);
}, $apis.requireAuth("profiles")));

["/api/pinn/health", "/api/pinn/gesundheit"].forEach((path) => routerAdd("POST", path, (e) => {
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: "Guest accounts have no access.", code: "guest" });
    if (!require(`${__hooks}/pinn-addons.js`).isOn("health")) return e.json(403, { error: "The add-on \"Health\" is switched off.", code: "off", off: true });
    try {
        const r = require(`${__hooks}/pinn-health.js`).save(e, e.requestInfo().body || {});
        // the former address: "daten" of a conflict under its former name as well
        let former = false;
        try { former = String(e.request.url.path || "").indexOf("/api/pinn/gesundheit") === 0; } catch (err2) { former = false; }
        if (former && r.body && r.body.data !== undefined) r.body.daten = r.body.data;
        return e.json(r.status, r.body);
    } catch (err) {
        return e.json(err.status || 400, { error: err.message, code: err.code || "error" });
    }
}, $apis.requireAuth("profiles")));

// "Cheer on" (since 2.1.0): { member } -> a push message to this person
routerAdd("POST", "/api/pinn/health/cheer", (e) => {
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: "Guest accounts have no access.", code: "guest" });
    if (!require(`${__hooks}/pinn-addons.js`).isOn("health")) return e.json(403, { error: "The add-on \"Health\" is switched off.", code: "off", off: true });
    try {
        return e.json(200, require(`${__hooks}/pinn-health.js`).cheer(e, e.requestInfo().body || {}));
    } catch (err) {
        return e.json(err.status || 400, { error: err.message, code: err.code || "error" });
    }
}, $apis.requireAuth("profiles"));
