// pb_hooks/contracts.pb.js
// Finance → Contracts: documents collection and reminders of notice periods.
// The logic lives in pinn-contracts.js.
//
// On start (via pinn-schema.js): creates the collection "finanz_dokumente" (contract documents and receipts for expenses;
// protected files, only for the own family, not for guest accounts). Uploading/downloading goes
// directly via the PocketBase collection API with sign-in or a file token.
//
// Route (signed in only, not for guest accounts):
//   POST /api/pinn/contracts/check   send due reminders of the own family now
//                                      (the app calls this after saving a contract;
//                                      only between 8 a.m. and 9 p.m., nothing is sent twice)
//
// Schedule: hourly (minute 23) - the actual check of all families only runs once a
// day from 8 a.m.

cronAdd("pinnContracts", "23 * * * *", () => {
    try {
        require(`${__hooks}/pinn-contracts.js`).runReminders({});
    } catch (err) {
        console.log("[Contracts] Schedule error: " + err.message);
    }
});

["/api/pinn/contracts/check", "/api/pinn/vertraege/pruefen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoFinance") }));
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false }));
    try {
        const r = require(`${__hooks}/pinn-contracts.js`).runReminders({ familyId: familyId });
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({ success: true }, r)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: false, error: err.message }));
    }
}, $apis.requireAuth("profiles")));

// Type and reference of a finance document are English since 2.0.0 (stage F2, pinn-vocab.js): an older app window or an
// add-on not adapted to 2.0 may still send "rechnung" / "vertrag:<id>" – stored as "invoice" / "contract:<id>"
onRecordCreateRequest((e) => {
    try { require(`${__hooks}/pinn-contracts.js`).englishDocValues(e.record); } catch (err) { console.log("[Contracts] Document values: " + err.message); }
    e.next();
}, "finance_documents");
onRecordUpdateRequest((e) => {
    try { require(`${__hooks}/pinn-contracts.js`).englishDocValues(e.record); } catch (err) { console.log("[Contracts] Document values: " + err.message); }
    e.next();
}, "finance_documents");
