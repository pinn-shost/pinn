// pb_hooks/homeassistant.pb.js
// Add-on "homeassistant" (since add-on 1.0.0 / pinn. 1.191.0): dashboard for Home Assistant - rooms, groups, favourites.
// The logic lives in pinn-homeassistant.js; the access to Home Assistant itself (address + token) stays in pinn. (pinn-smarthome.js).
//
// On startup (own onBootstrap, also while switched off): creates the locked collection "homeassistant".
// Switched off (Settings → Add-ons): every route answers 403 { aus: true }.
//
// Signed in (guests and children see only the rooms released for them):
//   GET  /api/pinn/homeassistant/daten         -> { verbunden, einstellungen, mein: { fav, last }, darf, eingeschraenkt }
//   GET  /api/pinn/homeassistant/zustaende     -> { zeit, e: { entity: { s, n, d, k, a } } }   (?frisch=1 skips the short cache)
//   POST /api/pinn/homeassistant/schalten      { geraete: [entity], aktion, wert?, raum? } -> { ok, fehler }
//   POST /api/pinn/homeassistant/favoriten     { raum, geraete: [entity] } -> { fav }
//   GET  /api/pinn/homeassistant/kamera        ?entity=camera.… -> picture
// Signed in, adults only (no guests, no children):
//   GET  /api/pinn/homeassistant/entitaeten    -> { entitaeten: [{ id, name, k, s, bereich }], bereiche }
//   POST /api/pinn/homeassistant/speichern     { einstellungen } -> same as daten
//   POST /api/pinn/homeassistant/bereiche      rooms from the areas of Home Assistant -> same as daten + { neu, bereiche }

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[HomeAssistant] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-homeassistant.js`).ensureSchema(); } catch (err) { console.log("[HomeAssistant] Set-up failed: " + err.message); }
});

routerAdd("GET", "/api/pinn/homeassistant/daten", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("homeassistant")) return e.json(403, { error: "Das Add-on „Home Assistant“ ist ausgeschaltet.", aus: true });
    try {
        return e.json(200, require(`${__hooks}/pinn-homeassistant.js`).daten(e));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("GET", "/api/pinn/homeassistant/zustaende", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("homeassistant")) return e.json(403, { error: "Das Add-on „Home Assistant“ ist ausgeschaltet.", aus: true });
    try {
        const fresh = e.request.url.query().get("frisch") === "1";
        return e.json(200, require(`${__hooks}/pinn-homeassistant.js`).zustaende(e, fresh));
    } catch (err) {
        return e.json(502, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/homeassistant/schalten", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("homeassistant")) return e.json(403, { error: "Das Add-on „Home Assistant“ ist ausgeschaltet.", aus: true });
    try {
        return e.json(200, require(`${__hooks}/pinn-homeassistant.js`).schalten(e, e.requestInfo().body || {}));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/homeassistant/favoriten", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("homeassistant")) return e.json(403, { error: "Das Add-on „Home Assistant“ ist ausgeschaltet.", aus: true });
    try {
        return e.json(200, require(`${__hooks}/pinn-homeassistant.js`).favoriten(e, e.requestInfo().body || {}));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("GET", "/api/pinn/homeassistant/kamera", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("homeassistant")) return e.json(403, { error: "Das Add-on „Home Assistant“ ist ausgeschaltet.", aus: true });
    try {
        const pic = require(`${__hooks}/pinn-homeassistant.js`).kamera(e, e.request.url.query().get("entity"));
        return e.blob(200, pic.type, pic.bytes);
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("GET", "/api/pinn/homeassistant/entitaeten", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("homeassistant")) return e.json(403, { error: "Das Add-on „Home Assistant“ ist ausgeschaltet.", aus: true });
    try {
        return e.json(200, require(`${__hooks}/pinn-homeassistant.js`).entitaeten(e));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/homeassistant/speichern", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("homeassistant")) return e.json(403, { error: "Das Add-on „Home Assistant“ ist ausgeschaltet.", aus: true });
    try {
        return e.json(200, require(`${__hooks}/pinn-homeassistant.js`).speichern(e, e.requestInfo().body || {}));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/homeassistant/bereiche", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("homeassistant")) return e.json(403, { error: "Das Add-on „Home Assistant“ ist ausgeschaltet.", aus: true });
    try {
        return e.json(200, require(`${__hooks}/pinn-homeassistant.js`).bereicheUebernehmen(e));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));
