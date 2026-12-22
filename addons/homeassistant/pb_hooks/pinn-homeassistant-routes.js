// pb_hooks/pinn-homeassistant-routes.js
// Not a *.pb.js -> only included via require() from the routes in homeassistant.pb.js (add-on "homeassistant", since add-on 2.0.0).
// handle(e, action, former): "former" = the request came through the address of version 1.x - the body may use the former keys and the
// answer keeps the former form (pinn-homeassistant.js toNew / toFormer).

function handle(e, action, former) {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-homeassistant.js`);
    if (!require(`${__hooks}/pinn-addons.js`).isOn("homeassistant")) {
        const off = { error: "The add-on \"Home Assistant\" is switched off.", code: "off", off: true };
        if (former) off.aus = true;
        return e.json(403, off);
    }
    const body = () => { const b = e.requestInfo().body || {}; return former ? lib.toNew(b) : b; };
    const query = (name) => e.request.url.query().get(name);
    try {
        let out;
        switch (action) {
            case "data": out = lib.data(e); break;
            case "states": out = lib.states(e, query("fresh") === "1" || query("frisch") === "1"); break;
            case "switch": out = lib.switchDevices(e, body()); break;
            case "favorites": out = lib.favorites(e, body()); break;
            case "camera": { const pic = lib.camera(e, query("entity")); return e.blob(200, pic.type, pic.bytes); }
            case "entities": out = lib.entities(e); break;
            case "save": out = lib.save(e, body()); break;
            case "areas": out = lib.importAreas(e); break;
            default: return e.json(404, { error: "Unknown action.", code: "unknown_action" });
        }
        return e.json(200, former ? lib.toFormer(out) : out);
    } catch (err) {
        return e.json(action === "states" ? 502 : 400, { error: err.message, code: err.code || "error" });
    }
}

module.exports = { handle };
