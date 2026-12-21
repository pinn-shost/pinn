// pb_hooks/voice.pb.js
// Add-on "voice" (since pinn. 1.172.0; until 1.171 part of the core; until add-on 2.0.0 "sprache"): voice control and widgets
// (Settings -> Voice control & widgets). The logic lives in pinn-voice.js. While the add-on is switched off (Settings → Add-ons) the
// links answer that voice control is switched off (403) - they work again as soon as it is switched on; the personal links stay.
//
// On startup: sets up the locked collection "voice_access" (renames "sprache_zugaenge" of version 1.x; also while switched off).
//
// Public, personal token only (for the Siri shortcut or "HTTP Shortcuts" on Android, Scriptable, Home Assistant):
//   POST /api/pinn/voice?token=...           { text }  -> answer as plain text to be read aloud
//   GET  /api/pinn/voice?token=...&text=...           (e.g. for Home Assistant)
//   with &json=1: { ok, answer, kind, changed }  (kind: shop | list | task | day | help)
//   GET  /api/pinn/widget?token=...[&view=today|tomorrow|shopping|all|tasks|household|house][&list=<id>][&format=text]
//        data for iPhone widgets (Scriptable), the Shortcuts widget and the Apple Watch: JSON, or with
//        &format=text a ready-made plain text (since 1.140.0; tasks, household tasks and one shopping list
//        each on their own since 1.141.0)
//   POST /api/pinn/widget/tick?token=...&kind=task|shop&id=...&done=1|0
//        tick a task or a shopping item off (or back on) from the widget (since 1.141.0)
// Signed in (no guests):
//   GET  /api/pinn/voice/status              -> { active, token, child }
//   POST /api/pinn/voice/setup               { renew? }  create or renew the personal link
//   POST /api/pinn/voice/off                 delete the link
// PUBLIC API - the addresses and the form of version 1.x stay for good (Siri shortcuts, widget scripts and home automations of
// the users call them): /api/pinn/sprache (answers in the former form, pinn-voice.js toFormer), /api/pinn/widget with the former
// parameters and views (pinn-voice.js VIEW_FORMER), /api/pinn/widget/abhaken with the former parameters, /api/pinn/sprache/status,
// /einrichten and /ausschalten. The widget data was English from the start.
// Cleanup: when a profile is deleted, its link is removed as well.
//
// IMPORTANT: PocketBase runs every handler in its own isolated context. A handler must not call functions or use variables
// declared at the top level of this file - only globals such as require(), __hooks, $app, $apis. Whether the former address was
// used is read from the request (e.request.url.path).

["POST", "GET"].forEach((method) => {
    ["/api/pinn/voice", "/api/pinn/sprache"].forEach((path) => routerAdd(method, path, (e) => {
        e.response.header().set("Cache-Control", "no-store");
        const lib = require(`${__hooks}/pinn-voice.js`);
        const q = e.request.url.query();
        let former = false;
        try { former = String(e.request.url.path || "").indexOf("/api/pinn/sprache") === 0; } catch (err) { former = false; }
        let body = {};
        try { body = e.requestInfo().body || {}; } catch (err) { body = {}; }
        const text = String(body.text || body.Text || body.eingabe || q.get("text") || "").slice(0, 500);
        let r;
        try {
            r = lib.command(q.get("token") || "", text);
        } catch (err) {
            r = { ok: false, status: 500, answer: err.message };
        }
        const status = r.status || 200;
        delete r.status;
        if (q.get("json") === "1") return e.json(status, former ? lib.toFormer("command", r) : r);
        e.response.header().set("Content-Type", "text/plain; charset=utf-8");
        return e.string(status, String(r.answer || ""));
    }));
});

routerAdd("GET", "/api/pinn/widget", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const q = e.request.url.query();
    // view / list (English since add-on 2.0.0) or ansicht / liste (widget scripts of version 1.x)
    const view = String(q.get("view") || q.get("ansicht") || "today");
    const format = q.get("format") === "text" ? "text" : "json";
    let r;
    try {
        r = require(`${__hooks}/pinn-voice.js`).widgetData(q.get("token") || "", view, format, String(q.get("list") || q.get("liste") || "").slice(0, 40));
    } catch (err) {
        r = { ok: false, status: 500, error: err.message };
    }
    const status = r.status || 200;
    delete r.status;
    // invalid link from the internet: counted for the security warning (since 1.152.0)
    if (status === 403 && r.code === "invalid_link") { try { require(`${__hooks}/pinn-alarm.js`).countAndReport(e, "key", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ } }
    if (format === "text") {
        e.response.header().set("Content-Type", "text/plain; charset=utf-8");
        return e.string(status, String(r.ok ? r.text : (r.error || "")));
    }
    return e.json(status, r);
});

["/api/pinn/widget/tick", "/api/pinn/widget/abhaken"].forEach((path) => routerAdd("POST", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const q = e.request.url.query();
    // kind / done (English since add-on 2.0.0) or art / erledigt (widget scripts of version 1.x)
    const kind = String(q.get("kind") || q.get("art") || "");
    const doneRaw = q.get("done") !== "" && q.get("done") != null ? q.get("done") : q.get("erledigt");
    let r;
    try {
        r = require(`${__hooks}/pinn-voice.js`).widgetTick(q.get("token") || "", kind, String(q.get("id") || ""), doneRaw !== "0");
    } catch (err) {
        r = { ok: false, status: 500, error: err.message };
    }
    const status = r.status || 200;
    delete r.status;
    // invalid link from the internet: counted for the security warning (since 1.152.0)
    if (status === 403 && r.code === "invalid_link") { try { require(`${__hooks}/pinn-alarm.js`).countAndReport(e, "key", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ } }
    return e.json(status, r);
}));

["/api/pinn/voice/status", "/api/pinn/sprache/status"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-voice.js`);
    let former = false;
    try { former = String(e.request.url.path || "").indexOf("/api/pinn/sprache") === 0; } catch (err) { former = false; }
    let out;
    try {
        if (e.auth.getString("role") === "guest") out = { active: false, locked: true };
        else out = lib.statusFor(e.auth);
    } catch (err) {
        out = { active: false, error: err.message };
    }
    return e.json(200, former ? lib.toFormer("status", out) : out);
}, $apis.requireAuth("profiles")));

["/api/pinn/voice/setup", "/api/pinn/sprache/einrichten"].forEach((path) => routerAdd("POST", path, (e) => {
    const lib = require(`${__hooks}/pinn-voice.js`);
    let former = false;
    try { former = String(e.request.url.path || "").indexOf("/api/pinn/sprache") === 0; } catch (err) { former = false; }
    try {
        const body = e.requestInfo().body || {};
        const out = lib.setup(e.auth, !!(body.renew || body.neu));
        return e.json(200, former ? lib.toFormer("status", out) : out);
    } catch (err) {
        return e.json(400, { error: err.message, code: err.code || "error" });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/voice/off", "/api/pinn/sprache/ausschalten"].forEach((path) => routerAdd("POST", path, (e) => {
    const lib = require(`${__hooks}/pinn-voice.js`);
    let former = false;
    try { former = String(e.request.url.path || "").indexOf("/api/pinn/sprache") === 0; } catch (err) { former = false; }
    try {
        const out = lib.off(e.auth);
        return e.json(200, former ? lib.toFormer("status", out) : out);
    } catch (err) {
        return e.json(400, { error: err.message, code: err.code || "error" });
    }
}, $apis.requireAuth("profiles")));

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Voice] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-voice.js`).ensureSchema(); } catch (err) { console.log("[Voice] Set-up failed: " + err.message); }
});

onRecordAfterDeleteSuccess((e) => {
    try { require(`${__hooks}/pinn-voice.js`).cleanupUser(e.record.id); } catch (err) { /* ignore */ }
    e.next();
}, "profiles");
