// pb_hooks/security.pb.js
// Add-on "security" (since pinn. 1.180.0; from 1.153.0 to 1.179 part of the core; until add-on 2.0.0 "sicherheit"): security
// overview - groups of Home Assistant devices (windows & doors, locks, cameras, garage door / shutters, smoke & water detectors,
// alarm system, motion). The logic lives in pinn-security.js; the access to Home Assistant itself stays in pinn. (pinn-smarthome.js).
//
// On startup (own onBootstrap, also while switched off): sets up the locked collection "security" (renames "sicherheit" of 1.x).
// Schedule: every minute - evening check (push to the family admins if something is still open at the set time); quiet while switched off.
// Switched off (Settings → Add-ons): status answers { active: false, groups: [], off: true }, all other routes 403 { code: "off", off: true }.
//
// Dashboard device (key only, no login):
//   POST /api/pinn/security/dashboard        { key } -> { active, groups: [{ id, name, kind, icon, level, count, active, offline }], error? }
// Signed in, no guests:
//   GET  /api/pinn/security/status           -> same as above, with entity IDs (for locking)
//   POST /api/pinn/security/lock             { entity: lock.… }  adults only (no children)
// Family admin:
//   GET  /api/pinn/security/settings         -> { settings, haConnected }
//   POST /api/pinn/security/settings         { settings } -> { settings, haConnected }
//   GET  /api/pinn/security/entities         -> { entities: [{ id, name, domain, dc, state }] }
// Refused: { error, code } with code = guest, off, not_allowed, admins_only, unknown_device, invalid_lock, unknown_lock, no_family …
// The former addresses /api/pinn/sicherheit/dashboard, /status, /zusperren, /einstellungen, /entitaeten still work for app windows and
// dashboards with the script of version 1.x in the cache: they take the former request keys and answer in the former form.
// (Route handlers run in their own context: whether the former address was used is read from the request.)

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Security] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-security.js`).ensureSchema(); } catch (err) { console.log("[Security] Set-up failed: " + err.message); }
});

cronAdd("pinnSecurityEvening", "* * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("security")) return;
        require(`${__hooks}/pinn-security.js`).eveningCron();
    } catch (err) {
        console.log("[Security] Schedule failed: " + err.message);
    }
});

routerAdd("POST", "/api/pinn/security/dashboard", (e) => require(`${__hooks}/pinn-security-routes.js`).dashboard(e, false));
routerAdd("POST", "/api/pinn/sicherheit/dashboard", (e) => require(`${__hooks}/pinn-security-routes.js`).dashboard(e, true));
routerAdd("GET", "/api/pinn/security/status", (e) => require(`${__hooks}/pinn-security-routes.js`).status(e, false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/sicherheit/status", (e) => require(`${__hooks}/pinn-security-routes.js`).status(e, true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/security/lock", (e) => require(`${__hooks}/pinn-security-routes.js`).lock(e, false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/sicherheit/zusperren", (e) => require(`${__hooks}/pinn-security-routes.js`).lock(e, true), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/security/settings", (e) => require(`${__hooks}/pinn-security-routes.js`).settings(e, false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/sicherheit/einstellungen", (e) => require(`${__hooks}/pinn-security-routes.js`).settings(e, true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/security/settings", (e) => require(`${__hooks}/pinn-security-routes.js`).save(e, false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/sicherheit/einstellungen", (e) => require(`${__hooks}/pinn-security-routes.js`).save(e, true), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/security/entities", (e) => require(`${__hooks}/pinn-security-routes.js`).entities(e, false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/sicherheit/entitaeten", (e) => require(`${__hooks}/pinn-security-routes.js`).entities(e, true), $apis.requireAuth("profiles"));
