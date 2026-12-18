// pb_hooks/documents.pb.js
// Menu item "Documents": collection for documents and reminders of expiry dates/warranties.
// The logic lives in pinn-documents.js.
//
// On start (via pinn-schema.js): creates the collection "dokumente" (photos/PDFs as protected files, only for the
// own family, not for guest accounts). Uploading/downloading goes directly via the PocketBase
// collection API with sign-in or a file token.
//
// Route (signed in only, not for guest accounts):
//   POST /api/pinn/documents/check   send due reminders of the own family now
//                                      (the app calls this after saving a document with
//                                      a reminder; only between 8 a.m. and 9 p.m., nothing twice)
//
// Schedule: hourly (minute 27) - the actual check only runs once a day from 8 a.m.

cronAdd("pinnDocuments", "27 * * * *", () => {
    try {
        require(`${__hooks}/pinn-documents.js`).runReminders({});
    } catch (err) {
        console.log("[Documents] Schedule error: " + err.message);
    }
});

["/api/pinn/documents/check", "/api/pinn/dokumente/pruefen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestsNoDocuments") }));
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false }));
    try {
        const r = require(`${__hooks}/pinn-documents.js`).runReminders({ familyId: familyId });
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({ success: true }, r)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false, error: err.message }));
    }
}, $apis.requireAuth("profiles")));

// The category of a document is stored English since 2.0.0 (stage F2b, pinn-vocab.js docCategory): an older app window or
// an add-on not adapted to 2.0 may still send "kaufbelege" / "fahrzeuge" – stored as "purchases" / "vehicles"
onRecordCreateRequest((e) => {
    try { require(`${__hooks}/pinn-documents.js`).englishCategory(e.record); } catch (err) { console.log("[Documents] Category: " + err.message); }
    e.next();
}, "documents");
onRecordUpdateRequest((e) => {
    try { require(`${__hooks}/pinn-documents.js`).englishCategory(e.record); } catch (err) { console.log("[Documents] Category: " + err.message); }
    e.next();
}, "documents");
