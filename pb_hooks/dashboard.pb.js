// pb_hooks/dashboard.pb.js
// Family dashboard (e.g. an iPad in the kitchen): profile selection with a PIN.
// The logic lives in pinn-dashboard.js, the collection is created by pinn-users.js at startup.
//
// Without login (only with the key of the dashboard device):
//   POST /api/pinn/dashboard/profiles          {key}                        -> family + profiles (with PIN length;
//        since 1.143.0 with "offen" = open tasks per profile, since 1.144.0 also "chats" = unread chat messages;
//        since 1.186.0 "waste" = waste collections from yesterday to the day after tomorrow [{ d, t, color }] or null;
//        zahlenAnzeigen: true unless an admin switched the numbers off - offenAnzeigen is the same for apps of 1.143.0)
//   POST /api/pinn/dashboard/login            {key, id, pin?, passwort?}  -> login as this profile
//        Since 1.118.4: a profile without a PIN (not a guest) needs its password ("passwort") -
//        without it the answer is 401 { passwort: true }. The app then asks for a new PIN.
//        Since 1.134.0: a kid with "kids' page only" opens with a tap (no PIN, no password).
//   POST /api/pinn/dashboard/background-image {key}                        -> background picture of the family
//
// Logged in:
//   POST /api/pinn/dashboard/activate       {name}            (admin) this device as a dashboard
//   GET  /api/pinn/dashboard/pins                               own PIN length, pflicht (PIN required)
//                                                               (+ all profiles for admins)
//   POST /api/pinn/dashboard/pin              {pin}             set the own PIN ("" = remove, not while required)
//   POST /api/pinn/dashboard/pin-check      {pin}             check the own PIN (since 1.164.0: the same PIN unlocks
//        pinn. and locked menus on personal devices) -> { ok: true, pin: length } | { ok: false, keine: true } (no PIN);
//        400 { falsch } on a wrong PIN, 429 { sperre } after too many – the same lock as on the dashboard
//   POST /api/pinn/dashboard/pin-remove    {id}              (admin) remove the PIN of a profile
//   GET  /api/pinn/dashboard/devices                            (admin) dashboard devices of the family
//   POST /api/pinn/dashboard/device-remove {id}              (admin) remove a dashboard device
//   GET  /api/pinn/dashboard/background                        background of the own family (with picture)
//   POST /api/pinn/dashboard/background      {stil, bild?}     (admin) save the background
//        leave out bild = picture stays, bild "" = remove the picture, otherwise new image data (data:image/…)
//
// No schedule - something only runs when somebody uses the dashboard.
// At server start duplicate dashboard devices are merged once (earlier app updates created a new
// device each time it was set up again).

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { /* ignore */ }
    try {
        const dash = require(`${__hooks}/pinn-dashboard.js`);
        if (dash.ensureSchema()) dash.mergeDuplicates();
    } catch (err) {
        console.log("[Dashboard] Merging failed: " + err.message);
    }
});

// ---------------------------------------------------------------------------------------------
// Dashboard device (without login)
// ---------------------------------------------------------------------------------------------
["/api/pinn/dashboard/profiles", "/api/pinn/dashboard/profile"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    e.response.header().set("Cache-Control", "no-store");
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const dev = dash.findDevice(body.key);
    if (!dev) {
        sleep(300);
        try { require(`${__hooks}/pinn-alarm.js`).countAndReport(e, "key", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ }
        return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.notADashboard"), invalid: true }));
    }
    let fam = null;
    try { fam = $app.findRecordById(lib.FAMILIES, dev.getString("family")); } catch (err) { fam = null; }
    if (!fam) return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.dashboardFamilyGone"), invalid: true }));
    dash.touchDevice(dev);
    const profiles = dash.profilesFor(fam.id);
    // since 1.144.0: "offen" (open tasks) and "chats" (unread chats) per profile, unless an admin switched them off
    const showCounts = dash.attachCounts(fam.id, profiles);
    const bgMeta = dash.backgroundMeta(fam.id);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, {
        device: { id: dev.id, name: dev.getString("name") },
        family: { id: fam.id, name: fam.getString("name") },
        // role: English values ("guest" …); the former address answers with the former ones ("gast" …)
        profiles: profiles.map(p => Object.assign({}, p, { role: require(`${__hooks}/pinn-routes.js`).value(e, "role", p.role) })),
        showCounts: showCounts,
        showOpen: showCounts,
        background: Object.assign({}, bgMeta, { style: require(`${__hooks}/pinn-routes.js`).data(e, "background", bgMeta.style) }),
        // since 1.186.0: waste collections around today [{ d, t, color }] (null = switched off by an admin; "farbe" until 2.0.0,
        // the former address still gets it)
        waste: dash.wasteFor(fam.id),
    }));
}));

// Background picture for the dashboard device (only if the stamp changed - the app remembers it)
["/api/pinn/dashboard/background-image", "/api/pinn/dashboard/hintergrund-bild"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    e.response.header().set("Cache-Control", "no-store");
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const dev = dash.findDevice(body.key);
    if (!dev) {
        sleep(300);
        try { require(`${__hooks}/pinn-alarm.js`).countAndReport(e, "key", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ }
        return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.notADashboard"), invalid: true }));
    }
    const bg = dash.backgroundFull(dev.getString("family"));
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { revision: bg.revision, style: require(`${__hooks}/pinn-routes.js`).data(e, "background", bg.style), image: bg.image }));
}));

routerAdd("POST", "/api/pinn/dashboard/login", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const dev = dash.findDevice(body.key);
    if (!dev) {
        sleep(300);
        try { require(`${__hooks}/pinn-alarm.js`).countAndReport(e, "key", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ }
        return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.notADashboard"), invalid: true }));
    }
    let rec = null;
    try { rec = $app.findRecordById(lib.USERS, String(body.id || "")); } catch (err) { rec = null; }
    if (!rec || rec.getString("family") !== dev.getString("family") || rec.getString("role") === "main_admin") {
        return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileGone") }));
    }
    if (dash.kidsOnlyProfile(rec)) {
        // Kids' page only: no PIN and no password - the app shows nothing but the kids' page
        dash.touchDevice(dev);
        return $apis.recordAuthResponse(e, rec);
    }
    if (dash.pinLength(rec) > 0) {
        const wait = dash.lockedFor(rec.id);
        if (wait) {
            return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.tooManyFails", { wait: dash.waitText(wait) }), lock: wait }));
        }
        if (!dash.checkPin(rec, String(body.pin || ""))) {
            sleep(400); // slows down trying out PINs
            const lock = dash.registerFail(rec.id);
            if (lock) {
                try { require(`${__hooks}/pinn-alarm.js`).report(e, "pin_lock", { family: rec.getString("family"), profile: rec.getString("username"), deviceName: dev.getString("name"), extra: "Locked for: " + dash.waitText(lock) }); } catch (err) { /* ignore */ }
                return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.wrongPinLocked", { wait: dash.waitText(lock) }), lock: lock }));
            }
            return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: require(`${__hooks}/pinn-messages.js`).msg("srv.wrongPin"), wrong: true }));
        }
        dash.clearFails(rec.id);
    } else if (dash.needsPin(rec)) {
        // No PIN yet: only with the password of the profile (the app asks for a new PIN right after)
        const password = String(body.password || "");
        if (!password) {
            return e.json(401, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNoPin"), password: true }));
        }
        const wait = dash.lockedFor(rec.id);
        if (wait) {
            return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.tooManyFails", { wait: dash.waitText(wait) }), lock: wait }));
        }
        let ok = false;
        try { ok = rec.validatePassword(password); } catch (err) { ok = false; }
        if (!ok) {
            sleep(400); // slows down trying out passwords
            const lock = dash.registerFail(rec.id);
            if (lock) {
                try { require(`${__hooks}/pinn-alarm.js`).report(e, "pin_lock", { family: rec.getString("family"), profile: rec.getString("username"), deviceName: dev.getString("name"), extra: "Locked for: " + dash.waitText(lock) + " (password)" }); } catch (err) { /* ignore */ }
                return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.wrongPasswordLocked", { wait: dash.waitText(lock) }), lock: lock }));
            }
            return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: require(`${__hooks}/pinn-messages.js`).msg("srv.wrongPassword"), wrong: true, password: true }));
        }
        dash.clearFails(rec.id);
    }
    dash.touchDevice(dev);
    return $apis.recordAuthResponse(e, rec);
});

// ---------------------------------------------------------------------------------------------
// Setting up and managing (logged in)
// ---------------------------------------------------------------------------------------------
["/api/pinn/dashboard/activate", "/api/pinn/dashboard/aktivieren"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    const familyId = lib.familyOf(e);
    if (!lib.isAdmin(e) || !familyId) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyAdminSetupDashboard") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    try {
        // Same device set up again? Then the existing entry is used further
        // (device cookie or device type/browser, not the network address)
        let opts = {};
        try {
            const sessions = require(`${__hooks}/pinn-sessions.js`);
            const k = sessions.deviceKey(e);
            let agent = "";
            try { agent = String(e.request.header.get("User-Agent") || ""); } catch (err2) { agent = ""; }
            opts = { kennung: k.id, kennungNeu: k.neu, merkmal: sessions.traitOf("dashboard-geraet", "", agent) };
        } catch (err2) { opts = {}; }
        const d = dash.newDevice(familyId, body.name, e.auth.id, opts);
        let famName = "";
        try { famName = $app.findRecordById(lib.FAMILIES, familyId).getString("name"); } catch (err) { famName = ""; }
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, id: d.id, key: d.key, name: d.name, family: { id: familyId, name: famName } }));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.dashboardSetupFailed", { error: err.message }) }));
    }
}, $apis.requireAuth("profiles")));

routerAdd("GET", "/api/pinn/dashboard/pins", (e) => {
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    e.response.header().set("Cache-Control", "no-store");
    let own = 0;
    let me = null;
    try { me = $app.findRecordById(lib.USERS, e.auth.id); own = dash.pinLength(me); } catch (err) { own = 0; }
    const profiles = {};
    const familyId = lib.familyOf(e);
    // PIN required: the family has a dashboard and this profile is not a guest
    const required = !!me && dash.needsPin(me) && dash.pinRequired(familyId);
    if (lib.isAdmin(e) && familyId) {
        try {
            $app.findRecordsByFilter(lib.USERS, "family = {:f}", "", 0, 0, { f: familyId }).forEach(r => {
                profiles[r.id] = dash.pinLength(r);
            });
        } catch (err) { /* empty */ }
    }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { own: own, profiles: profiles, required: required }));
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/dashboard/pin", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    if (lib.isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoPin") }));
    if (!lib.familyOf(e)) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.pinFamilyOnly") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    let rec = null;
    try { rec = $app.findRecordById(lib.USERS, e.auth.id); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNotFound") })); }
    if (!String(body.pin || "").trim() && dash.needsPin(rec) && dash.pinRequired(lib.familyOf(e))) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.pinRequiredDashboard"), required: true }));
    }
    try {
        dash.setPin(rec, body.pin);
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
    $app.save(rec);
    dash.clearFails(rec.id);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, pin: dash.pinLength(rec) }));
}, $apis.requireAuth("profiles"));

["/api/pinn/dashboard/pin-check", "/api/pinn/dashboard/pin-pruefen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    e.response.header().set("Cache-Control", "no-store");
    if (lib.isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoPin") }));
    let rec = null;
    try { rec = $app.findRecordById(lib.USERS, e.auth.id); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNotFound") })); }
    if (!dash.pinLength(rec)) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ok: false, none: true }));
    const wait = dash.lockedFor(rec.id);
    if (wait) {
        return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.tooManyFails", { wait: dash.waitText(wait) }), lock: wait }));
    }
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    if (!dash.checkPin(rec, String(body.pin || ""))) {
        sleep(400); // slows down trying out PINs
        const lock = dash.registerFail(rec.id);
        if (lock) {
            try { require(`${__hooks}/pinn-alarm.js`).report(e, "pin_lock", { family: rec.getString("family"), profile: rec.getString("username"), deviceName: "", extra: "Locked for: " + dash.waitText(lock) + " (unlocking in the app)" }); } catch (err) { /* ignore */ }
            return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.wrongPinLocked", { wait: dash.waitText(lock) }), lock: lock }));
        }
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: require(`${__hooks}/pinn-messages.js`).msg("srv.wrongPin"), wrong: true }));
    }
    dash.clearFails(rec.id);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ok: true, pin: dash.pinLength(rec) }));
}, $apis.requireAuth("profiles")));

["/api/pinn/dashboard/pin-remove", "/api/pinn/dashboard/pin-entfernen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    if (!lib.isAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.adminsRemovePin") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    let rec = null;
    try { rec = $app.findRecordById(lib.USERS, String(body.id || "")); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNotFound") })); }
    if (!lib.canManage(e, rec)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileOtherFamily") }));
    dash.setPin(rec, "");
    $app.save(rec);
    dash.clearFails(rec.id);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles")));

["/api/pinn/dashboard/devices", "/api/pinn/dashboard/geraete"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    e.response.header().set("Cache-Control", "no-store");
    const familyId = lib.familyOf(e);
    if (!lib.isAdmin(e) || !familyId) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyAdminsSeeDashboards") }));
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { devices: dash.listDevices(familyId) }));
}, $apis.requireAuth("profiles")));

["/api/pinn/dashboard/device-remove", "/api/pinn/dashboard/geraet-entfernen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    const familyId = lib.familyOf(e);
    if (!lib.isAdmin(e) || !familyId) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyAdminEndDashboard") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    try {
        dash.removeDevice(familyId, body.id);
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles")));

// ---------------------------------------------------------------------------------------------
// Background of the dashboard (per family)
// ---------------------------------------------------------------------------------------------
["/api/pinn/dashboard/background", "/api/pinn/dashboard/hintergrund"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    e.response.header().set("Cache-Control", "no-store");
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNoFamily") }));
    const bg = dash.backgroundFull(familyId);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { revision: bg.revision, style: require(`${__hooks}/pinn-routes.js`).data(e, "background", bg.style), image: bg.image }));
}, $apis.requireAuth("profiles")));

["/api/pinn/dashboard/background", "/api/pinn/dashboard/hintergrund"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    const familyId = lib.familyOf(e);
    if (!lib.isAdmin(e) || !familyId) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyAdminBackground") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e) || {};
    const raw = body.image;
    const image = raw === undefined ? undefined : (raw == null ? "" : String(raw));
    try {
        const meta = dash.saveBackground(familyId, e.auth.id, body.style, image);
            return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, style: require(`${__hooks}/pinn-routes.js`).data(e, "background", meta.style), revision: meta.revision, image: meta.image }));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.backgroundSaveFailed", { error: err.message }) }));
    }
}, $apis.requireAuth("profiles")));
