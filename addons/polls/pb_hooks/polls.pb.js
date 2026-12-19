// pb_hooks/polls.pb.js
// Add-on "polls" (Date polls; since pinn. 1.176.0, from 1.163.0 to 1.175 part of the core; until add-on 2.0.0 "abstimmung"): date
// polls in the calendar. The polls are part of the family data of pinn. (key "eventPolls", area "polls"), this file only has the route
// for the push messages; the logic lives in pinn-polls.js. Switched off (Settings → Add-ons): the route answers
// { success: false, off: true } and sends nothing.
//
// Route (signed in only, not for guest accounts):
//   POST /api/pinn/polls/push   { poll: <ID>, kind: "new" | "complete" | "decided" }
//                               sends the matching message once (the server reads the saved poll itself)
//   The former address /api/pinn/abstimmung/push (with the kinds "neu", "komplett", "entschieden") still works for an app that
//   has the script of version 1.x in its cache.

["/api/pinn/polls/push", "/api/pinn/abstimmung/push"].forEach((path) => routerAdd("POST", path, (e) => {
    const users = require(`${__hooks}/pinn-users.js`);
    if (users.isGuest(e)) return e.json(403, { error: "Guest accounts have no access.", code: "guest" });
    if (!require(`${__hooks}/pinn-addons.js`).isOn("polls")) return e.json(200, { success: false, off: true });
    const familyId = users.familyOf(e);
    if (!familyId) return e.json(200, { success: false });
    let body = {};
    try { body = e.requestInfo().body || {}; } catch (err) { body = {}; }
    try {
        const r = require(`${__hooks}/pinn-polls.js`).send(familyId, e.auth, body);
        return e.json(200, Object.assign({ success: true }, r));
    } catch (err) {
        console.log("[Polls] " + err.message);
        return e.json(200, { success: false, error: err.message });
    }
}, $apis.requireAuth("profiles")));
