// pb_hooks/location.pb.js
// Add-on "location" (since pinn. 1.175.0; until 1.174 part of the core): Family → Location. The logic lives in pinn-location.js, one
// handler for all routes in pinn-location-routes.js.
// Switched off (Settings → Add-ons): the schedule only checks distress calls of GPS trackers and reports of "Traccar Client"
// are only checked for an SOS (the SOS itself is part of the core: pinn-sos.js, sos.pb.js - it works without this add-on).
//
// On start: creates the locked collection "locations" (per family devices, places, way home) - also while switched off.
//
// Routes (signed in, not for guest accounts), refused: { error, code }:
//   GET  /api/pinn/location/status          devices, places, current positions (only with a shared location)
//   POST /api/pinn/location/device          { id?, memberId, name, emoji, type, uniqueId }   (admins only)
//   POST /api/pinn/location/device-delete   { id }                                          (admins only)
//   POST /api/pinn/location/sharing         { id, on }      share location (the person themselves or admins)
//   POST /api/pinn/location/addon-use       { addon, allow }     may this add-on have my location? (only the person themselves)
//                                           { addon, who, rule } for a child or a tracker: "off" | "on" | "self" (admins only)
//   POST /api/pinn/location/share           { on, minutes, home, push, lat?, lon?, accuracy? }
//                                           start/stop the own share with a duration (creates the
//                                           own phone if needed - without Traccar) -> { ok, id, until, endAtHome }
//   POST /api/pinn/location/share-once      { lat, lon, accuracy?, push }  "Send once": exactly this location,
//                                           visible for 1 hour, without sharing permanently -> { ok, id, until }
//   POST /api/pinn/location/position        { lat, lon, accuracy?, speed?, course? }  new location from the open
//                                           pinn. app (only while a share is running)
//   POST /api/pinn/location/place           { place: {...} }  create/change a known place
//                                           Stores: { place: { shop: <list ID>, address, stay, tickOff, remind, donePush, ... } }
//   POST /api/pinn/location/place-delete    { id } or { shop: <list ID> } (all branches of the store)
//   POST /api/pinn/location/shop            { shop: <list ID>, name, branches: [{ id, lat, lon, address }],
//                                             stay, tickOff, donePush, remind, arrive }
//                                           save a store with all branches (several addresses, e.g. two Rewe)
//   POST /api/pinn/location/plans           { plans: [{ task, title, lists }], open }  open "plan shopping" tasks
//                                           -> { done: [...] }  shopping trips ticked off by the server (for the bell)
//   POST /api/pinn/location/way             { on }          "I'm on my way" (own device) -> { ok, id }
//   POST /api/pinn/location/track           { device, hours }  history of a device
//   POST /api/pinn/location/sos-test        { device }      SOS test, push and popup only for me  (admins only)
//   GET  /api/pinn/location/log             latest reports of the own devices (fields, alarm, SOS detected) (admins only)
// The addresses of version 1.x (/api/pinn/ortung/geraet, teilen, standort …) still work for app windows with the former script in the
// cache: they take the former keys and answer in the former form.
// Part of the core since 1.175.0: /api/pinn/sos … (sos.pb.js), /api/pinn/map/search and /tile/… (map.pb.js).
//
// Without sign-in:
//   GET|POST /api/pinn/ortung/osmand           positions from the "Traccar Client" app -> pinn. stores them itself
//                                              (additionally to Traccar, port 5055, if the container is running)
//                                              alarm=sos (SOS button) -> immediate push to the whole family (core)
//                                              This address is entered in the phones and therefore stays for good.
//   GET|POST /api/pinn/location/osmand         the same under the English name
//   GET|POST /?id=...&lat=...&alarm=sos        the same if only the pinn. address is entered in Traccar Client
//
// Schedule: every minute check SOS events from Traccar (trackers, phones sending directly),
//           arriving at/leaving places (only if places or ways home exist),
//           dwelling in stores -> tick off the planned shopping trip.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Location] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-location.js`).ensureSchema(); } catch (err) { console.log("[Location] Set-up failed: " + err.message); }
});

// Intercept reports from "Traccar Client" at the main address (e.g. /?id=123456&lat=..&lon=..&alarm=sos)
// before they are delivered as a normal page.
routerUse((e) => {
    let lib = null;
    try { lib = require(`${__hooks}/pinn-location.js`); } catch (err) { return e.next(); }
    if (!lib.isOsmandRequest(e)) return e.next();
    try {
        return e.string(lib.forwardOsmand(e), "");
    } catch (err) {
        console.log("[Location] Report to \"/\": " + err.message);
        return e.string(502, "");
    }
});

cronAdd("pinnLocation", "* * * * *", () => {
    try {
        require(`${__hooks}/pinn-location.js`).runCron();
    } catch (err) {
        console.log("[Location] Schedule error: " + err.message);
    }
});

routerAdd("GET", "/api/pinn/location/status", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "status", false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/ortung/status", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "status", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/device", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "device", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/geraet", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "device", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/device-delete", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "device-delete", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/geraet-loeschen", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "device-delete", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/sharing", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "sharing", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/teilen", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "sharing", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/share", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "share", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/standort-teilen", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "share", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/share-once", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "share-once", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/standort-einmal", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "share-once", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/position", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "position", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/standort", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "position", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/place", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "place", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/ort", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "place", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/place-delete", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "place-delete", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/ort-loeschen", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "place-delete", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/shop", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "shop", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/laden", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "shop", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/plans", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "plans", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/einkaeufe", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "plans", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/way", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "way", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/unterwegs", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "way", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/track", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "track", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/spur", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "track", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/sos-test", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "sos-test", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/ortung/sos-test", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "sos-test", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/location/addon-use", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "addon-use", false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/location/log", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "log", false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/ortung/protokoll", (e) => require(`${__hooks}/pinn-location-routes.js`).handle(e, "log", true), $apis.requireAuth("profiles"));

routerAdd("GET", "/api/pinn/ortung/osmand", (e) => require(`${__hooks}/pinn-location-routes.js`).osmand(e));
routerAdd("POST", "/api/pinn/ortung/osmand", (e) => require(`${__hooks}/pinn-location-routes.js`).osmand(e));
routerAdd("GET", "/api/pinn/location/osmand", (e) => require(`${__hooks}/pinn-location-routes.js`).osmand(e));
routerAdd("POST", "/api/pinn/location/osmand", (e) => require(`${__hooks}/pinn-location-routes.js`).osmand(e));
