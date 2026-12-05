// pb_hooks/gesundheit.pb.js
// Add-on "gesundheit" (since pinn. 1.178.0; from 1.149.0 to 1.177 part of the core): health page per person. The logic lives
// in pinn-gesundheit.js, the data in the collection "gesundheit" of this add-on (the add-on sets it up itself, also while it is
// switched off). The emergency pass is not part of it - it stays in the family data of pinn. (area "notfall").
//
//   GET  /api/pinn/gesundheit                      -> { personen: [{ mitglied, kind, daten, updated }], ich }
//        only the members the signed-in profile may see (own member; for adults also the children)
//   POST /api/pinn/gesundheit  { mitglied, daten, expected? }
//        saves the health data of one member; with "expected" (updated of the last read) a changed record
//        answers 409 { conflict, updated, daten } so the app can merge and send again.
// Guests get nothing. Switched off (Settings → Add-ons): GET answers { personen: [], aus: true }, POST is refused, no reminders.
//
// Schedule (since 1.149.1): every 5 minutes - push reminders (medication, drinking, hand washing …) to the profile
// of the person themself, as set in their health data. The logic lives in pinn-gesundheit.js#runCron. The texts of the
// messages (push.health.*) stay in pinn. (pinn-pushtext.js).

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Gesundheit] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-gesundheit.js`).ensureSchema(); } catch (err) { console.log("[Gesundheit] Set-up failed: " + err.message); }
});

cronAdd("pinnGesundheit", "*/5 * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("gesundheit")) return;
        require(`${__hooks}/pinn-gesundheit.js`).runCron();
    } catch (err) {
        console.log("[Gesundheit] Schedule error: " + err.message);
        try { require(`${__hooks}/pinn-protokoll.js`).fehler("push", "Gesundheit: " + err.message); } catch (e2) { /* ignore */ }
    }
});

routerAdd("GET", "/api/pinn/gesundheit", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("gesundheit")) return e.json(200, { personen: [], aus: true });
    try {
        return e.json(200, require(`${__hooks}/pinn-gesundheit.js`).list(e));
    } catch (err) {
        return e.json(200, { personen: [], error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/gesundheit", (e) => {
    if (require(`${__hooks}/pinn-benutzer.js`).isGuest(e)) return e.json(403, { error: "Nicht erlaubt." });
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("gesundheit")) return e.json(403, { error: "Das Add-on „Gesundheit“ ist ausgeschaltet.", aus: true });
    try {
        const r = require(`${__hooks}/pinn-gesundheit.js`).save(e, e.requestInfo().body || {});
        return e.json(r.status, r.body);
    } catch (err) {
        return e.json(err.status || 400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));
