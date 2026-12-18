// pb_hooks/funds.pb.js
// Funds: separate finance areas (e.g. household, flat-share, couple's or own fund) plus the
// family group for contracts and documents without a fund of their own. The logic lives in pinn-funds.js.
//
// On start: creates the collection "kassen", moves old finance data (from before the funds) into a
// household fund, removes empty funds that were created automatically in the past and gives every family its
// family group. New families then have no fund - you create it yourself in Finance.
//
// Routes (all signed-in only, not for guest accounts):
//   POST /api/pinn/funds                 { stand: { <ID>: '<updated>' } } -> all funds of which one is a
//                                         member (finance data only if it has changed)
//   POST /api/pinn/funds/save       { id, expectedUpdated, daten } -> 200 | 409 (conflict, current state)
//   POST /api/pinn/funds/settings   { id?, name, icon, color, members, all, split } - create/change
//   POST /api/pinn/funds/delete        { id } - delete a fund including its bookings (only whoever manages it)
//   POST /api/pinn/funds/leave       { id } - leave a fund
//   POST /api/pinn/funds/rescue          { daten } - add missing finance data from an older state of a
//                                         device to the household fund (never deletes anything)
//   POST /api/pinn/funds/backup       { id } - restore the daily backup of a fund (only adds)
//   POST /api/pinn/funds/diagnosis        { schritt, index? } - checks the loading step by step
//                                         (app: Finance → "Error details"). Every step is its
//                                         own request - so it also shows which step makes the server
//                                         crash.
//
// IMPORTANT: PocketBase runs every route handler in isolation - functions at file level of this file
// are not visible in the handler (that was the cause of "Something went wrong ..."). All helpers
// (httpSend, httpGuard, httpBody, httpFail) therefore live in pinn-funds.js.
//
// Responses are converted to JSON in JavaScript itself (JSON.stringify) and sent as text -
// not via the Go conversion of e.json(). Every route catches errors itself and answers with
// { error: '…' }; errors are additionally in the log (docker logs pocketbase).
//
// No schedule - something only runs when someone opens the finances or changes something.

onBootstrap((e) => {
    e.next();
    try {
        // Bookings, receipts and documents need the field "kasse" before the funds take them over -
        // the database set-up (pinn-schema.js) creates them in this order
        try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Funds] Einrichtung: " + err.message); }
        require(`${__hooks}/pinn-funds.js`).migrateAll();
        try { require(`${__hooks}/pinn-documents.js`).ensureSchema(); } catch (err) { console.log("[Funds] Dokumente: " + err.message); }
    } catch (err) {
        console.log("[Funds] Set-up failed: " + err.message);
    }
});

["/api/pinn/funds", "/api/pinn/kassen"].forEach((path) => routerAdd("POST", path, (e) => {
    const K = require(`${__hooks}/pinn-funds.js`);
    try {
        const err = K.httpGuard(e);
        if (err) return K.httpSend(e, 403, { error: err });
        const body = K.httpBody(e);
        const list = require(`${__hooks}/pinn-funds.js`).list(e.auth, body.revision);
        // a former address (older app window) gets the former kind and the former values of the finance data
        const old = require(`${__hooks}/pinn-routes.js`).former(e);
        return K.httpSend(e, 200, { funds: (Array.isArray(list) ? list : []).map(k => Object.assign(k, { kind: require(`${__hooks}/pinn-routes.js`).value(e, "fundKind", k.kind) },
            old && k.data ? { data: require(`${__hooks}/pinn-vocab.js`).fundDataToFormer(k.data) } : {})) });
    } catch (ex) {
        return K.httpFail(e, "Load", ex, 500);
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/funds/save", "/api/pinn/kassen/speichern"].forEach((path) => routerAdd("POST", path, (e) => {
    const K = require(`${__hooks}/pinn-funds.js`);
    try {
        const err = K.httpGuard(e);
        if (err) return K.httpSend(e, 403, { error: err });
        const r = require(`${__hooks}/pinn-funds.js`).saveData(e.auth, K.httpBody(e));
        if (r.body && r.body.data && require(`${__hooks}/pinn-routes.js`).former(e)) r.body.data = require(`${__hooks}/pinn-vocab.js`).fundDataToFormer(r.body.data);
        return K.httpSend(e, r.status, r.body);
    } catch (ex) {
        return K.httpFail(e, "Save", ex, 500);
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/funds/settings", "/api/pinn/kassen/einstellungen"].forEach((path) => routerAdd("POST", path, (e) => {
    const K = require(`${__hooks}/pinn-funds.js`);
    try {
        const err = K.httpGuard(e);
        if (err) return K.httpSend(e, 403, { error: err });
        const k = require(`${__hooks}/pinn-funds.js`).saveSettings(e.auth, K.httpBody(e));
        if (k && k.kind) k.kind = require(`${__hooks}/pinn-routes.js`).value(e, "fundKind", k.kind);
        return K.httpSend(e, 200, { success: true, fund: k });
    } catch (ex) {
        return K.httpFail(e, "Settings", ex);
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/funds/delete", "/api/pinn/kassen/loeschen"].forEach((path) => routerAdd("POST", path, (e) => {
    const K = require(`${__hooks}/pinn-funds.js`);
    try {
        const err = K.httpGuard(e);
        if (err) return K.httpSend(e, 403, { error: err });
        require(`${__hooks}/pinn-funds.js`).remove(e.auth, K.httpBody(e).id);
        return K.httpSend(e, 200, { success: true });
    } catch (ex) {
        return K.httpFail(e, "Delete", ex);
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/funds/leave", "/api/pinn/kassen/verlassen"].forEach((path) => routerAdd("POST", path, (e) => {
    const K = require(`${__hooks}/pinn-funds.js`);
    try {
        const err = K.httpGuard(e);
        if (err) return K.httpSend(e, 403, { error: err });
        require(`${__hooks}/pinn-funds.js`).leave(e.auth, K.httpBody(e).id);
        return K.httpSend(e, 200, { success: true });
    } catch (ex) {
        return K.httpFail(e, "Leave", ex);
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/funds/rescue", "/api/pinn/kassen/retten"].forEach((path) => routerAdd("POST", path, (e) => {
    const K = require(`${__hooks}/pinn-funds.js`);
    try {
        const err = K.httpGuard(e);
        if (err) return K.httpSend(e, 403, { error: err });
        const lib = require(`${__hooks}/pinn-funds.js`);
        const body = K.httpBody(e);
        const acc = lib.access(e.auth);
        if (!acc.household) return K.httpSend(e, 200, { success: false, expired: true, notMember: true });
        const n = lib.rescueFinance(e.auth.getString("family"), body.data, { force: true, source: "device of " + e.auth.getString("username") });
        if (n < 0) return K.httpSend(e, 200, { success: false, expired: true });
        return K.httpSend(e, 200, { success: true, added: n });
    } catch (ex) {
        return K.httpFail(e, "Rescue", ex);
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/funds/backup", "/api/pinn/kassen/sicherung"].forEach((path) => routerAdd("POST", path, (e) => {
    const K = require(`${__hooks}/pinn-funds.js`);
    try {
        const err = K.httpGuard(e);
        if (err) return K.httpSend(e, 403, { error: err });
        const r = require(`${__hooks}/pinn-funds.js`).restoreBackup(e.auth, K.httpBody(e).id);
        return K.httpSend(e, 200, { success: true, added: r.added });
    } catch (ex) {
        return K.httpFail(e, "Backup", ex);
    }
}, $apis.requireAuth("profiles")));

// Troubleshooting: one step per request (reveals no finance data, only sizes, kinds and keys)
["/api/pinn/funds/diagnosis", "/api/pinn/kassen/diagnose"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const K = require(`${__hooks}/pinn-funds.js`);
    const t0 = Date.now();
    try {
        const err = K.httpGuard(e);
        if (err) return K.httpSend(e, 200, { error: err });
        const lib = require(`${__hooks}/pinn-funds.js`);
        const body = K.httpBody(e);
        const fam = e.auth.getString("family");
        const me = e.auth.id;
        let r = null;
        switch (require(`${__hooks}/pinn-former.js`).value("diagnosisStep", String(body.step || ""))) {
            case "profile": {
                r = { role: require(`${__hooks}/pinn-routes.js`).value(e, "role", e.auth.getString("role")), family: fam, collection: !!lib.ensureSchema() };
                break;
            }
            case "list": {
                r = lib.metaList(fam).map(k => ({
                    id: k.id, kind: require(`${__hooks}/pinn-routes.js`).value(e, "fundKind", k.kind), name: k.name, all: k.all, members: k.members.length,
                    owner: k.owner ? require(`${__hooks}/pinn-routes.js`).value(e, "diagnosisOwner", k.owner === me ? "you" : "others") : "",
                    member: lib.isMember(k, e.auth), updated: k.updated,
                }));
                break;
            }
            case "migration": {
                const h = lib.ensureFamily(fam);
                r = { householdFund: h ? h.id : null };
                break;
            }
            case "group": {
                const g = lib.ensureFamilyGroup(fam);
                r = { familyGroup: g ? g.id : null };
                break;
            }
            case "fund": {
                const list = lib.metaList(fam);
                const k = list[Math.max(0, Number(body.index) || 0)];
                if (!k) { r = { missing: true }; break; }
                const rec = $app.findRecordById(lib.FUNDS, k.id);
                const raw = rec.get("data");
                const d = lib.parseData(raw, null);
                let bytes = -1;
                try { bytes = JSON.stringify(d).length; } catch (x) { bytes = -2; }
                r = {
                    id: k.id, kind: require(`${__hooks}/pinn-routes.js`).value(e, "fundKind", k.kind), member: lib.isMember(k, e.auth),
                    rawType: raw === null ? "null" : typeof raw, dataType: d === null ? "null" : Array.isArray(d) ? require(`${__hooks}/pinn-routes.js`).value(e, "diagnosisType", "list") : typeof d,
                    bytes: bytes, keys: (d && typeof d === "object" && !Array.isArray(d)) ? Object.keys(d).slice(0, 40) : [],
                };
                break;
            }
            case "answer": {
                const l = lib.list(e.auth, {});
                const s = JSON.stringify({ funds: l });
                r = { funds: l.length, bytes: s.length };
                break;
            }
            default:
                return K.httpSend(e, 200, { error: srvMsg("srv.unknownStep") });
        }
        if (r && typeof r === "object" && !Array.isArray(r)) r.ms = Date.now() - t0;
        return K.httpSend(e, 200, { result: r });
    } catch (ex) {
        return K.httpFail(e, "Diagnosis", ex);
    }
}, $apis.requireAuth("profiles")));
