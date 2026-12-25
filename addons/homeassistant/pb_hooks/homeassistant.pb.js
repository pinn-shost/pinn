// pb_hooks/homeassistant.pb.js
// Add-on "homeassistant" (since add-on 1.0.0 / pinn. 1.191.0): dashboard for Home Assistant - rooms, groups, favourites.
// The logic lives in pinn-homeassistant.js, one handler per route in pinn-homeassistant-routes.js; the access to Home Assistant itself
// (address + token) stays in pinn. (pinn-smarthome.js).
//
// On startup (own onBootstrap, also while switched off): creates the locked collection "homeassistant".
// Switched off (Settings → Add-ons): every route answers 403 { error, code: "off", off: true }.
//
// Signed in (guests and children see only the rooms released for them):
//   GET  /api/pinn/homeassistant/data          -> { connected, settings, mine: { fav, last }, may, restricted }
//   GET  /api/pinn/homeassistant/states        -> { time, e: { entity: { s, n, d, k, a } }, adults also x, roles, auto, people, bell }   (?fresh=1 skips the short cache)
//   POST /api/pinn/homeassistant/switch        { devices: [entity], action, value?, room? } -> { ok, errors }
//   POST /api/pinn/homeassistant/favorites     { room, devices: [entity] } -> { fav }
//   GET  /api/pinn/homeassistant/camera        ?entity=camera.… -> picture
// Signed in, adults only (no guests, no children):
//   GET  /api/pinn/homeassistant/entities      -> { entities: [{ id, name, k, s, area }], areas }
//   POST /api/pinn/homeassistant/save          { settings } -> same as data (parts of the settings that are missing stay as stored)
//   POST /api/pinn/homeassistant/areas         rooms from the areas of Home Assistant -> same as data + { added, areas }
// Since 2.1.0:
//   GET  /api/pinn/homeassistant/picture?key=&f=  picture of the door camera at the last ring; without sign-in, because the notification
//        itself loads it - the random key is valid for 15 minutes
//   crons pinnHomeAssistant (alerts) and pinnHomeAssistantBell (doorbell, see pinn-homeassistant-alerts.js)
// Refused: { error, code } with code = off, not_allowed, no_room, no_device, unknown_action, not_supported, no_camera, no_picture …
// The addresses of version 1.x (the second address of each pair below) still work for app
// windows with the former script in the cache: they take the former keys and answer in the former form.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[HomeAssistant] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-homeassistant.js`).ensureSchema(); } catch (err) { console.log("[HomeAssistant] Set-up failed: " + err.message); }
});

routerAdd("GET", "/api/pinn/homeassistant/data", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "data", false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/homeassistant/daten", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "data", true), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/homeassistant/states", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "states", false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/homeassistant/zustaende", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "states", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/homeassistant/switch", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "switch", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/homeassistant/schalten", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "switch", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/homeassistant/favorites", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "favorites", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/homeassistant/favoriten", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "favorites", true), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/homeassistant/camera", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "camera", false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/homeassistant/kamera", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "camera", true), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/homeassistant/entities", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "entities", false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/homeassistant/entitaeten", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "entities", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/homeassistant/save", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "save", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/homeassistant/speichern", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "save", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/homeassistant/areas", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "areas", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/homeassistant/bereiche", (e) => require(`${__hooks}/pinn-homeassistant-routes.js`).handle(e, "areas", true), $apis.requireAuth("profiles"));

routerAdd("GET", "/api/pinn/homeassistant/picture", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-addons.js`).isOn("homeassistant")) return e.json(403, { error: "Switched off.", code: "off", off: true });
    const q = e.request.url.query();
    const bytes = require(`${__hooks}/pinn-homeassistant-alerts.js`).picture(q.get("f"), q.get("key"));
    return bytes ? e.blob(200, "image/jpeg", bytes) : e.json(404, { error: "No picture.", code: "no_picture" });
});

cronAdd("pinnHomeAssistant", "* * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("homeassistant")) return;
        require(`${__hooks}/pinn-homeassistant-alerts.js`).run();
    } catch (err) { console.log("[HomeAssistant] Alerts error: " + err.message); }
});
cronAdd("pinnHomeAssistantBell", "* * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("homeassistant")) return;
        require(`${__hooks}/pinn-homeassistant-alerts.js`).ringWatch();
    } catch (err) { console.log("[HomeAssistant] Doorbell error: " + err.message); }
});
