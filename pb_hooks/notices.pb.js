// pb_hooks/notices.pb.js
// Everything for the 🔔 bell (logic: pinn-notices.js).
//
// On start (via pinn-schema.js): creates the collection "hinweise" or adds new fields (collection API locked,
// access only via this route).
// The notices are created:
//   - with every personal push message (pinn-push.js) - as a notice for the recipient
//   - after saving the family data (save_family_data.pb.js)
//   - when creating and ticking off tasks (tasks.pb.js) and creating events
//     (create_calendar_event.pb.js)
//   - for new bookings (pinn-finance.js) and new contracts/vehicles (pinn-funds.js)
//   - for new documents (hook below - documents are created directly via the collection API)
//
// Route (signed in only, each family only sees its own notices):
//   GET /api/pinn/notices   notices of the last 3 days - without those one triggered oneself,
//                            and only those meant for the own profile
//
// No schedule - old notices are cleaned up when new notices are created.

["/api/pinn/notices", "/api/pinn/hinweise"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { notices: require(`${__hooks}/pinn-notices.js`).listFor(e.auth.getString("family"), e.auth.id, { former: require(`${__hooks}/pinn-routes.js`).former(e) }) }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { notices: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));

// New document: notice for everyone who may see it (only AFTER it was saved successfully)
onRecordCreateRequest((e) => {
    e.next();
    try {
        if (e.auth) require(`${__hooks}/pinn-notices.js`).documentCreated(e.record, e.auth);
    } catch (err) {
        console.log("[Hinweise] Dokument: " + err.message);
    }
}, "documents");
