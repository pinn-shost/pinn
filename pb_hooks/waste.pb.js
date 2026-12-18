// pb_hooks/waste.pb.js
// The family's waste calendar (Settings → Calendar → Waste calendar). The logic lives in pinn-waste.js.
//
// On start (via pinn-schema.js): creates the locked collection "waste_calendars" (exactly one calendar per family).
//
// Signed in (all profiles of the family, also guests - read only):
//   GET  /api/pinn/waste?revision=...        { calendar, events[{d,t}], revision, canEdit, ai }
//                                            with the same revision only { unchanged: true }
// Family admins only:
//   POST /api/pinn/waste/search               { address? | street, postcode, city | home: true, language }
//                                            -> { address, company, results[], pages[], hint }  (AI, takes up to ~2 min.)
//   POST /api/pinn/waste/apply                { url, provider?, title?, address? }  replaces the previous calendar
//   POST /api/pinn/waste/file                 { name, text, address? }              upload an ICS file, replaces the previous one
//   POST /api/pinn/waste/options              { show?, hidden?[] }
//   POST /api/pinn/waste/refresh              reload the link immediately (at most every 2 minutes)
//   POST /api/pinn/waste/remove
// English keys since 2.0.0 (stage E2b); the former addresses (/api/pinn/muell/…) and requests without "X-Pinn-Api: 2"
// get the former keys as well (pinn-waste.js forFormer: kalender, termine, stand, darfAendern …), "?stand=" still works.
//
// Errors are additionally in the admin error log (pinn-errorlog.js).
// Schedule: Mondays 5:15 a.m. - reload calendars with a link that were last checked more than 6 days ago.

cronAdd("pinnWasteCron", "15 5 * * 1", () => {
    try {
        require(`${__hooks}/pinn-waste.js`).runCron();
    } catch (err) {
        console.log("[Waste] Schedule failed: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("waste", "Waste calendar schedule failed: " + err.message); } catch (e2) { /* ignore */ }
    }
});

["/api/pinn/waste", "/api/pinn/muell"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const m = require(`${__hooks}/pinn-waste.js`);
    const R = require(`${__hooks}/pinn-routes.js`);
    const out = (v) => R.former(e) ? m.forFormer(v) : v;
    const extra = { canEdit: lib.isAdmin(e) && !lib.isGuest(e), ai: m.status().ai };
    if (!familyId) return e.json(200, out(Object.assign({ calendar: null, events: [], revision: 0 }, extra)));
    try {
        return e.json(200, out(Object.assign(m.forFamily(familyId, require(`${__hooks}/pinn-params.js`).get(e, "revision") || ""), extra)));
    } catch (err) {
        return e.json(200, out(Object.assign({ calendar: null, events: [], revision: 0, error: err.message }, extra)));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/waste/search", "/api/pinn/muell/suche"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-waste.js`).search(e, require(`${__hooks}/pinn-routes.js`).input(e))));
    } catch (err) {
        console.log("[Waste] Search failed: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).warning("waste", "Waste calendar search failed: " + err.message, { family: e.auth.getString("family") }); } catch (e2) { /* ignore */ }
        return e.json(422, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/waste/apply", "/api/pinn/muell/uebernehmen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const m = require(`${__hooks}/pinn-waste.js`);
        const out = m.take(e, require(`${__hooks}/pinn-routes.js`).input(e));
        out.canEdit = true;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).former(e) ? m.forFormer(out) : out);
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/waste/file", "/api/pinn/muell/datei"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const m = require(`${__hooks}/pinn-waste.js`);
        const out = m.file(e, require(`${__hooks}/pinn-routes.js`).input(e));
        out.canEdit = true;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).former(e) ? m.forFormer(out) : out);
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/waste/options", "/api/pinn/muell/optionen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const m = require(`${__hooks}/pinn-waste.js`);
        const out = m.options(e, require(`${__hooks}/pinn-routes.js`).input(e));
        out.canEdit = true;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).former(e) ? m.forFormer(out) : out);
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/waste/refresh", "/api/pinn/muell/aktualisieren"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const m = require(`${__hooks}/pinn-waste.js`);
        const out = m.update(e);
        out.canEdit = true;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).former(e) ? m.forFormer(out) : out);
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/waste/remove", "/api/pinn/muell/entfernen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const m = require(`${__hooks}/pinn-waste.js`);
        const out = m.remove(e);
        out.canEdit = true;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).former(e) ? m.forFormer(out) : out);
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));
