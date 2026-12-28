// pb_hooks/pinn-location-routes.js
// Not a *.pb.js -> only included via require() from the routes in location.pb.js and whereareyou.pb.js (add-on "location", since
// add-on 2.0.0).
// handle(e, action, former) / whereAreYou(e, action, former): "former" = the request came through an address of version 1.x - the body
// may use the former keys and the answer keeps the former form (pinn-location.js / pinn-whereareyou.js toNew and toFormer).

const OFF = "The add-on \"Location\" is switched off.";

function empty(problem, extra) {
    return Object.assign({ devices: [], places: [], onWay: {}, connected: false, problem: problem }, extra || {});
}

function handle(e, action, former) {
    e.response.header().set("Cache-Control", "no-store");
    const users = require(`${__hooks}/pinn-users.js`);
    const lib = require(`${__hooks}/pinn-location.js`);
    const reply = (status, out) => e.json(status, former ? lib.toFormer(out) : out);
    if (users.isGuest(e)) return reply(403, { error: "Not allowed.", code: "not_allowed" });
    const body = () => { const b = e.requestInfo().body || {}; return former ? lib.toNew(b) : b; };
    if (action === "status") {
        if (!users.familyOf(e)) return reply(200, empty("No family.", { problemCode: "no_family" }));
        if (!lib.isOn()) return reply(200, empty(OFF, { problemCode: "off", off: true }));
        try { return reply(200, lib.status(e)); } catch (err) { return reply(200, empty(err.message, { problemCode: err.code || "error" })); }
    }
    try {
        let out;
        switch (action) {
            case "device": out = lib.saveDevice(e, body()); break;
            case "device-delete": out = lib.deleteDevice(e, body()); break;
            case "sharing": out = lib.setSharing(e, body()); break;
            case "share": out = lib.shareStart(e, body()); break;
            case "share-once": out = lib.shareOnce(e, body()); break;
            case "position": out = lib.sharePosition(e, body()); break;
            case "place": out = lib.savePlace(e, body()); break;
            case "place-delete": out = lib.deletePlace(e, body()); break;
            case "shop": out = lib.saveShop(e, body()); break;
            case "plans": out = lib.syncPlans(e, body()); break;
            case "way": out = lib.setOnWay(e, body()); break;
            case "track": out = lib.track(e, body()); break;
            case "sos-test": out = lib.sosTest(e, body()); break;
            case "addon-use": out = require(`${__hooks}/pinn-location-use.js`).set(e, body()); break;
            case "log": out = lib.osmandLog(e); break;
            default: return e.json(404, { error: "Unknown action.", code: "unknown_action" });
        }
        return reply(200, out);
    } catch (err) {
        const out = { error: err.message, code: err.code || "error" };
        if (action === "track") return reply(200, Object.assign({ points: [] }, out));
        return reply(400, out);
    }
}

// Reports of the app "Traccar Client" (without sign-in)
function osmand(e) {
    try { return e.string(require(`${__hooks}/pinn-location.js`).forwardOsmand(e), ""); } catch (err) { return e.string(502, ""); }
}

function whereAreYou(e, action, former) {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-whereareyou.js`);
    const reply = (status, out) => e.json(status, former ? lib.toFormer(out) : out);
    const body = () => { const b = e.requestInfo().body || {}; return former ? lib.toNew(b) : b; };
    try {
        if (action === "list") return reply(200, lib.listFor(e));
        if (action === "ask") return reply(200, lib.ask(e, body()));
        return reply(200, lib.answer(e, body()));
    } catch (err) {
        const out = { error: err.message, code: err.code || "error" };
        return action === "list" ? reply(200, Object.assign({ requests: [] }, out)) : reply(400, out);
    }
}

module.exports = { handle, osmand, whereAreYou };
