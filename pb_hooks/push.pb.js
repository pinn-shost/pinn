// pb_hooks/push.pb.js
// Routes and schedule for personal push notifications. The logic lives in pinn-push.js.
//
// Routes:
//   GET  /api/pinn/push/config         (signed in) public key, status, own settings, hatte (this device had push on)
//   POST /api/pinn/push/subscription            (signed in) register this device for the own profile
//   POST /api/pinn/push/subscription-delete   (signed in) unregister this device
//   POST /api/pinn/push/settings  (signed in) save own notification settings
//   POST /api/pinn/push/test           (signed in) test notification to the own devices
//   POST /api/pinn/push/kids-page    (signed in) something was ticked off on the kids' page ->
//                                      notice to the other profiles of the family (10 sec. delayed,
//                                      {done:false} discards a message that has not been sent yet)
//   POST /api/pinn/push/due       (signed in) send due delayed completion messages of the own
//                                      family now (the app asks 10 sec. after ticking off)
//   POST /api/pinn/push/fetch        (without sign-in) the service worker fetches the waiting
//                                      message of its device - only possible with the secret device
//                                      address (endpoint), which only the device itself knows.
//                                      The response additionally contains "badge" = open, due tasks
//                                      of the profile for the number on the app icon, and "ersatz" =
//                                      generic notice text in the profile's language.
//                                      Texts arrive in the profile's language and matching the
//                                      living arrangement (family/flat share) - see pinn-pushtext.js.
//   GET  /api/pinn/push/key     (without sign-in) public key for the service
//                                      worker if it has to register the device again itself
//   POST /api/pinn/push/subscription-renew   (without sign-in) the service worker reports a new push
//                                      address of its device - only with the old, secret address.
//
// Device management: a device's push address is assigned to its session (pinn-sessions.js) -
// if the device is signed out, it gets no notifications any more. Errors additionally end up in the
// admin error log (pinn-errorlog.js).
//
// After a restart or update, all devices stay signed in: devices are in the database,
// the key in pb_data. Queued messages and locks are restored on start.

onBootstrap((e) => {
    e.next();
    // The push collections are created by the database set-up (pinn-schema.js)
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Push] Einrichtung: " + err.message); }
    try {
        const push = require(`${__hooks}/pinn-push.js`);
        const r = push.restorePersisted();
        if (r.delayed) console.log("[Push] " + r.delayed + " queued notification(s) restored after the restart.");
    } catch (err) {
        console.log("[Push] Restoring failed: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Queued notifications not restored after the restart: " + err.message); } catch (e2) { /* ignore */ }
    }
    try {
        const push = require(`${__hooks}/pinn-push.js`);
        const t = push.selfTest();
        try { $app.store().set("pinnPushSelfTest", t); } catch (err) { /* ignore */ }
        console.log("[Push] " + (t.ok ? "Ready - " + push.countSubscriptions() + " device(s) registered." : "Not available: " + t.message));
        if (!t.ok) try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Push is not available on the server: " + t.message); } catch (e2) { /* ignore */ }
    } catch (err) {
        console.log("[Push] Self-test failed: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Push self-test failed: " + err.message); } catch (e2) { /* ignore */ }
    }
});

// Delayed completion messages, in case the app was closed before the 10 seconds were over
cronAdd("pinnPushDelayed", "* * * * *", () => {
    try {
        require(`${__hooks}/pinn-push.js`).runDelayed("");
        require(`${__hooks}/pinn-push.js`).runQuiet();
    } catch (err) {
        console.log("[Push] Delayed notifications: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Delayed notifications: " + err.message); } catch (e2) { /* ignore */ }
    }
});

cronAdd("pinnPush", "*/5 * * * *", () => {
    try {
        require(`${__hooks}/pinn-push.js`).runPushCron();
    } catch (err) {
        console.log("[Push] Schedule error: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Push schedule failed: " + err.message); } catch (e2) { /* ignore */ }
    }
});

routerAdd("GET", "/api/pinn/push/config", (e) => {
    const push = require(`${__hooks}/pinn-push.js`);
    let test = null;
    try { test = $app.store().get("pinnPushSelfTest"); } catch (err) { test = null; }
    if (!test || !test.ok) {
        test = push.selfTest();
        try { $app.store().set("pinnPushSelfTest", test); } catch (err) { /* ignore */ }
    }
    let settings = push.normalizeSettings(null);
    try { settings = push.readSettings($app.findRecordById("profiles", e.auth.id)); } catch (err) { /* keep the defaults */ }
    let devices = 0;
    try { devices = $app.findRecordsByFilter(push.PUSH_SUBSCRIPTIONS, "profile = {:u}", "", 0, 0, { u: e.auth.id }).length; } catch (err) { devices = 0; }
    const v = test.ok ? push.loadVapid(true) : null;
    // hatte: this device (its session) had notifications switched on - the app then switches them on again
    // by itself or offers it with one tap, if its own subscription got lost (since 1.150.4)
    let had = false;
    try { had = require(`${__hooks}/pinn-sessions.js`).hasPush(e); } catch (err) { had = false; }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { available: !!test.ok, message: test.message, publicKey: v ? v.publicKey : "", settings: require(`${__hooks}/pinn-routes.js`).data(e, "push", settings), devices: devices, wasOn: had }));
}, $apis.requireAuth("profiles"));

["/api/pinn/push/subscription", "/api/pinn/push/abo"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const push = require(`${__hooks}/pinn-push.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const endpoint = String(body.endpoint || "");
    if (!/^https:\/\//i.test(endpoint) || endpoint.length > 2000) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.pushBadEndpoint") }));
    let subscriptionsCol = null;
    try {
        subscriptionsCol = push.ensurePushCollections();
    } catch (err) {
        return e.json(500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
    try {
        let rec = null;
        try { rec = $app.findFirstRecordByFilter(push.PUSH_SUBSCRIPTIONS, "endpoint = {:e}", { e: endpoint }); } catch (err) { rec = null; }
        if (!rec) rec = new Record(subscriptionsCol);
        rec.set("endpoint", endpoint);
        rec.set("profile", e.auth.id); // if someone else signs in on the device, the subscription moves along
        rec.set("device", String(body.device || "").slice(0, 200));
        $app.save(rec);
        push.rememberSubjectFromRequest(e);
        // Device management: assign the push address to this device's session
        try { require(`${__hooks}/pinn-sessions.js`).rememberPush(e, endpoint); } catch (err2) { /* ignore */ }
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
    } catch (err) {
        return e.json(500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.pushRegisterFailed", { error: err.message }) }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/push/subscription-delete", "/api/pinn/push/abo-loeschen"].forEach((path) => routerAdd("POST", path, (e) => {
    const push = require(`${__hooks}/pinn-push.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    try {
        const rec = $app.findFirstRecordByFilter(push.PUSH_SUBSCRIPTIONS, "endpoint = {:e}", { e: String(body.endpoint || "") });
        if (rec.getString("profile") === e.auth.id) $app.delete(rec);
    } catch (err) { /* does not exist */ }
    try { require(`${__hooks}/pinn-sessions.js`).forgetPush(String(body.endpoint || "")); } catch (err) { /* ignore */ }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles")));

["/api/pinn/push/settings", "/api/pinn/push/einstellungen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const push = require(`${__hooks}/pinn-push.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const settings = push.normalizeSettings(body.settings);
    try { push.ensurePushCollections(); } catch (err) { /* the error shows up below */ }
    const rec = $app.findRecordById("profiles", e.auth.id);
    let before = null;
    try { before = push.readSettings(rec); } catch (err) { before = null; }
    rec.set("push_settings", settings);
    $app.save(rec);
    // Read back so that the app sees what was really saved
    let saved = settings;
    try { saved = push.readSettings($app.findRecordById("profiles", e.auth.id)); } catch (err) { saved = settings; }
    if (JSON.stringify(saved) !== JSON.stringify(settings)) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.pushSettingsNotSaved") }));
    }
    // New time: the daily overview may come once more today
    if (!before || before.summaryTime !== saved.summaryTime || !before.dailySummary) try {
        const status = push.loadPushStatus();
        if (status.dailySummary && status.dailySummary[e.auth.id]) {
            delete status.dailySummary[e.auth.id];
            push.savePushStatus(status);
        }
    } catch (err) { /* ignore */ }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, settings: require(`${__hooks}/pinn-routes.js`).data(e, "push", saved) }));
}, $apis.requireAuth("profiles")));

routerAdd("POST", "/api/pinn/push/test", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const push = require(`${__hooks}/pinn-push.js`);
    let name = e.auth.getString("username");
    try {
        const lib = require(`${__hooks}/pinn-users.js`);
        const members = (lib.loadFamilyDataFor(e.auth.getString("family")) || {}).members || [];
        const m = members.find(x => x.id === e.auth.getString("member"));
        if (m) name = m.name;
    } catch (err) { /* keep the profile name */ }
    push.rememberSubjectFromRequest(e);
    const r = push.notifyUserDetailed(e.auth.id, {
        title: require(`${__hooks}/pinn-pushtext.js`).text("push.test.hello", { name: name }),
        text: require(`${__hooks}/pinn-pushtext.js`).text("push.test.arrives"),
        url: "/",
        tag: "test",
        urgency: "high",
    });
    if (!r.devices) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.pushNoDevice") }));
    if (!r.sent) {
        const error = r.errors.filter((x, i, a) => a.indexOf(x) === i).join(" | ");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.pushNoneReached", { error: error || srvMsg("srv.unknownError") }) }));
    }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({ success: true, sent: r.sent, errors: r.errors },
        // the former address also gets the list under its former key (not "error": that would mark the answer as failed)
        require(`${__hooks}/pinn-routes.js`).former(e) ? { fehler: r.errors } : {})));
}, $apis.requireAuth("profiles"));

["/api/pinn/push/kids-page", "/api/pinn/push/kinderseite"].forEach((path) => routerAdd("POST", path, (e) => {
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const familyId = e.auth.getString("family");
    if (!familyId) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false }));
    try {
        const ok = require(`${__hooks}/pinn-push.js`).queueKidPage(familyId, {
            memberId: body.memberId, taskId: body.taskId, allDone: !!body.allDone,
            period: String(body.period || ""), done: body.done !== false,
        });
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: !!ok, delayed: true }));
    } catch (err) {
        console.log("[Push] Kinderseite: " + err.message);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false, error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/push/due", "/api/pinn/push/faellige"].forEach((path) => routerAdd("POST", path, (e) => {
    const familyId = e.auth.getString("family");
    if (!familyId) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false }));
    try {
        const n = require(`${__hooks}/pinn-push.js`).runDelayed(familyId);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, sent: n }));
    } catch (err) {
        console.log("[Push] Due notifications: " + err.message);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false, error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/push/fetch", "/api/pinn/push/abholen"].forEach((path) => routerAdd("POST", path, (e) => {
    const push = require(`${__hooks}/pinn-push.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const endpoint = String(body.endpoint || "");
    const msg = push.takeMessage(endpoint);
    let badge = null;
    try { badge = push.badgeForEndpoint(endpoint); } catch (err) { badge = null; }
    // Fallback text in the profile's language (in case there is nothing left to fetch); the worker also remembers it
    // for wake-up calls when the server is currently not reachable.
    let fallback = null;
    try { fallback = require(`${__hooks}/pinn-pushtext.js`).fallbackForEndpoint(endpoint); } catch (err) { fallback = null; }
    e.response.header().set("Cache-Control", "no-store");
    // badge: number of open tasks for the app icon (null = unknown, the worker changes nothing)
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { notification: msg, badge: badge, fallback: fallback }));
}));

["/api/pinn/push/key", "/api/pinn/push/schluessel"].forEach((path) => routerAdd("GET", path, (e) => {
    const push = require(`${__hooks}/pinn-push.js`);
    let v = null;
    try { v = push.loadVapid(false); } catch (err) { v = null; }
    e.response.header().set("Cache-Control", "no-store");
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { publicKey: v ? v.publicKey : "" }));
}));

["/api/pinn/push/subscription-renew", "/api/pinn/push/abo-erneuern"].forEach((path) => routerAdd("POST", path, (e) => {
    const push = require(`${__hooks}/pinn-push.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    try {
        const r = push.renewSubscription(body.old, body.new);
        if (r.ok) { try { require(`${__hooks}/pinn-sessions.js`).renewPush(String(body.old || ""), String(body.new || "")); } catch (err2) { /* ignore */ } }
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, r.ok ? { success: true } : { success: false, error: r.reason }));
    } catch (err) {
        console.log("[Push] Adresse erneuern: " + err.message);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false, error: err.message }));
    }
}));
