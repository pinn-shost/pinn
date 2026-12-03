// pb_hooks/abstimmung.pb.js
// Add-on "abstimmung" (since pinn. 1.176.0; from 1.163.0 to 1.175 part of the core): date polls in the calendar. The polls are part of
// the family data of pinn. (key "eventPolls", area "abstimmung"), this file only has the route for the push messages; the logic lives
// in pinn-abstimmung.js. Switched off (Settings → Add-ons): the route answers { success: false, aus: true } and sends nothing.
//
// Route (signed in only, not for guest accounts):
//   POST /api/pinn/abstimmung/push   { poll: <ID>, kind: "neu" | "komplett" | "entschieden" }
//                                    sends the matching message once (the server reads the saved poll itself)

routerAdd("POST", "/api/pinn/abstimmung/push", (e) => {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    if (lib.isGuest(e)) return e.json(403, { error: "Gastkonten haben keinen Zugriff." });
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("abstimmung")) return e.json(200, { success: false, aus: true });
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(200, { success: false });
    let body = {};
    try { body = e.requestInfo().body || {}; } catch (err) { body = {}; }
    try {
        const r = require(`${__hooks}/pinn-abstimmung.js`).send(familyId, e.auth, body);
        return e.json(200, Object.assign({ success: true }, r));
    } catch (err) {
        console.log("[Abstimmung] " + err.message);
        return e.json(200, { success: false, error: err.message });
    }
}, $apis.requireAuth("benutzer"));
