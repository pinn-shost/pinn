// pb_hooks/sprache.pb.js
// Add-on "sprache" (since pinn. 1.172.0; until 1.171 part of the core): voice control and widgets (Settings -> Voice control &
// widgets). The logic lives in pinn-sprache.js. While the add-on is switched off (Settings → Add-ons) the links answer that voice
// control is switched off (403) - they work again as soon as it is switched on; the personal links themselves stay.
//
// On startup: creates the locked collection "sprache_zugaenge" (also while switched off).
//
// Public, personal token only (for the Siri shortcut or "HTTP Shortcuts" on Android):
//   POST /api/pinn/sprache?token=...        { text }  -> answer as plain text to be read aloud
//   GET  /api/pinn/sprache?token=...&text=...          (e.g. for Home Assistant)
//   with &json=1: { ok, antwort, art, geaendert }
//   GET  /api/pinn/widget?token=...[&ansicht=heute|morgen|einkauf|alles|aufgaben|haushalt|haus][&liste=<id>][&format=text]
//        data for iPhone widgets (Scriptable), the Shortcuts widget and the Apple Watch: JSON, or with
//        &format=text a ready-made plain text (since 1.140.0; tasks, household tasks and one shopping list
//        each on their own since 1.141.0)
//   POST /api/pinn/widget/abhaken?token=...&art=task|shop&id=...&erledigt=1|0
//        tick a task or a shopping item off (or back on) from the widget (since 1.141.0)
// Signed in (no guests):
//   GET  /api/pinn/sprache/status           -> { aktiv, token, kind }
//   POST /api/pinn/sprache/einrichten       { neu? }  create or renew the personal link
//   POST /api/pinn/sprache/ausschalten      delete the link
// Cleanup: when a profile is deleted, its link is removed as well.
//
// IMPORTANT: PocketBase runs every handler in its own isolated context. A handler must not call
// functions or use variables declared at the top level of this file - only globals such as
// require(), __hooks, $app, $apis. Therefore the shared answer logic is written directly inside
// the handler below (registered for both methods in a loop) instead of in a helper function.

["POST", "GET"].forEach((method) => {
    routerAdd(method, "/api/pinn/sprache", (e) => {
        e.response.header().set("Cache-Control", "no-store");
        const q = e.request.url.query();
        let body = {};
        try { body = e.requestInfo().body || {}; } catch (err) { body = {}; }
        const text = String(body.text || body.Text || body.eingabe || q.get("text") || "").slice(0, 500);
        let r;
        try {
            r = require(`${__hooks}/pinn-sprache.js`).befehl(q.get("token") || "", text);
        } catch (err) {
            r = { ok: false, status: 500, antwort: err.message };
        }
        const status = r.status || 200;
        delete r.status;
        if (q.get("json") === "1") return e.json(status, r);
        e.response.header().set("Content-Type", "text/plain; charset=utf-8");
        return e.string(status, String(r.antwort || ""));
    });
});

routerAdd("GET", "/api/pinn/widget", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const q = e.request.url.query();
    const view = String(q.get("ansicht") || "heute");
    const format = q.get("format") === "text" ? "text" : "json";
    let r;
    try {
        r = require(`${__hooks}/pinn-sprache.js`).widgetData(q.get("token") || "", view, format, String(q.get("liste") || "").slice(0, 40));
    } catch (err) {
        r = { ok: false, status: 500, error: err.message };
    }
    const status = r.status || 200;
    delete r.status;
    // invalid link from the internet: counted for the security warning (since 1.152.0)
    if (status === 403 && /nicht \(mehr\) gültig/.test(String(r.error || r.antwort || ""))) { try { require(`${__hooks}/pinn-alarm.js`).zaehleUndMelde(e, "schluessel", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ } }
    if (format === "text") {
        e.response.header().set("Content-Type", "text/plain; charset=utf-8");
        return e.string(status, String(r.ok ? r.text : (r.error || "")));
    }
    return e.json(status, r);
});

routerAdd("POST", "/api/pinn/widget/abhaken", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const q = e.request.url.query();
    let r;
    try {
        r = require(`${__hooks}/pinn-sprache.js`).widgetTick(q.get("token") || "", String(q.get("art") || ""), String(q.get("id") || ""), q.get("erledigt") !== "0");
    } catch (err) {
        r = { ok: false, status: 500, error: err.message };
    }
    const status = r.status || 200;
    delete r.status;
    // invalid link from the internet: counted for the security warning (since 1.152.0)
    if (status === 403 && /nicht \(mehr\) gültig/.test(String(r.error || r.antwort || ""))) { try { require(`${__hooks}/pinn-alarm.js`).zaehleUndMelde(e, "schluessel", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ } }
    return e.json(status, r);
});

routerAdd("GET", "/api/pinn/sprache/status", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        if (e.auth.getString("rolle") === "gast") return e.json(200, { aktiv: false, gesperrt: true });
        return e.json(200, require(`${__hooks}/pinn-sprache.js`).statusFor(e.auth));
    } catch (err) {
        return e.json(200, { aktiv: false, error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/sprache/einrichten", (e) => {
    try {
        const body = e.requestInfo().body || {};
        return e.json(200, require(`${__hooks}/pinn-sprache.js`).einrichten(e.auth, !!body.neu));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/sprache/ausschalten", (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-sprache.js`).ausschalten(e.auth));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Sprache] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-sprache.js`).ensureSchema(); } catch (err) { console.log("[Sprache] Set-up failed: " + err.message); }
});

onRecordAfterDeleteSuccess((e) => {
    try { require(`${__hooks}/pinn-sprache.js`).cleanupUser(e.record.id); } catch (err) { /* ignore */ }
    e.next();
}, "benutzer");
