// pb_hooks/contacts.pb.js
// Add-on "contacts" (since pinn. 2.4.0): address book of the family. The logic lives in pinn-contacts.js.
//
//   GET  /api/pinn/contacts               -> { released, contacts, doubles, me, settings, dial }   guests: released = false until an admin
//                                            has shared the book in the settings
//   GET  /api/pinn/contacts/photo/{id}    -> { photo: data URL | "" }
//   POST /api/pinn/contacts/export        { ids?, names? } -> vCard file (without ids the whole book)
//   POST /api/pinn/contacts/do/{action}   save, delete, merge, apart, detach, thumb, feeds, browse, choose, refresh, stop, file,
//                                         birthday-state, birthday-switch, guests (see ACTIONS in pinn-contacts.js); writing into accounts:
//                                         push, clashes, settle, write-plan|on|join|run|off, book-scopes|plan|on|join|run|off (see ACTIONS
//                                         in pinn-contacts-sync.js)
// Refused: { error, code, vals } – the app translates the code; a text of an account (sign-in, Google …) comes in "error".
// Children only read, writing into an account is for adults. Switched off: { off: true }, no schedule.
//
// Schedule: once a night the accounts of everybody who feeds the book, one after another, then what pinn. writes into accounts.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Contacts] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-contacts.js`).ensureSchema(); } catch (err) { console.log("[Contacts] Set-up failed: " + err.message); }
});

cronAdd("pinnContacts", "10 4 * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("contacts")) return;
        require(`${__hooks}/pinn-contacts.js`).runCron();
    } catch (err) { console.log("[Contacts] Schedule error: " + err.message); }
});

routerAdd("GET", "/api/pinn/contacts", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-addons.js`).isOn("contacts")) return e.json(200, { off: true, released: false, contacts: [] });
    try { return e.json(200, require(`${__hooks}/pinn-contacts.js`).list(e)); } catch (err) { return e.json(err.status || 400, { error: err.message, code: err.code || "error" }); }
}, $apis.requireAuth("profiles"));

routerAdd("GET", "/api/pinn/contacts/photo/{id}", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-addons.js`).isOn("contacts")) return e.json(403, { error: "off", code: "off" });
    try { return e.json(200, require(`${__hooks}/pinn-contacts.js`).photo(e, e.request.pathValue("id"))); } catch (err) { return e.json(err.status || 400, { error: err.message, code: err.code || "error" }); }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/contacts/export", (e) => {
    if (!require(`${__hooks}/pinn-addons.js`).isOn("contacts")) return e.json(403, { error: "off", code: "off" });
    try {
        const b = e.requestInfo().body || {};
        const text = require(`${__hooks}/pinn-contacts.js`).exportCards(e, Array.isArray(b.ids) ? b.ids.map(String) : [], b.names);
        e.response.header().set("Cache-Control", "no-store");
        return e.blob(200, "text/vcard; charset=utf-8", text);
    } catch (err) { return e.json(err.status || 400, { error: err.message, code: err.code || "error" }); }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/contacts/do/{action}", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-addons.js`).isOn("contacts")) return e.json(403, { error: "off", code: "off" });
    try {
        return e.json(200, Object.assign({ ok: true }, require(`${__hooks}/pinn-contacts.js`).action(e, e.request.pathValue("action"), e.requestInfo().body || {})));
    } catch (err) {
        return e.json(err.status || 400, { error: err.message, code: err.code || "error", vals: err.vals || undefined });
    }
}, $apis.requireAuth("profiles"), $apis.bodyLimit(30 * 1024 * 1024));
