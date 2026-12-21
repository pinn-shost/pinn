// pb_hooks/chat.pb.js
// Add-on "chat" (since pinn. 1.172.0; until 1.171 part of the core): family chat with end-to-end encryption (logic: pinn-chat.js).
// All routes need a login; guests are refused. While the add-on is switched off (Settings → Add-ons) the app does not use the
// routes, the nightly clean-up pauses and the family dashboard shows no chat numbers (pinn-dashboard.js asks the add-on).
// On start the collections of the chat are created (also while switched off, so nothing is lost).
//
// Routes (English since add-on 2.0.0; the former addresses in brackets still work, and so do the German keys of the requests of an
// app that has the script of version 1.x in its cache – the answers are English):
//   GET  /api/pinn/chat/keys                 everybody of the family with the public key, own encrypted key backup
//   POST /api/pinn/chat/keys                 { publicKey, backup, replace? }  store the own key
//   POST /api/pinn/chat/backup               { publicKey, backup }  new recovery code for the same key
//   POST /api/pinn/chat/settings             { receipts }  send read receipts or not
//   GET  /api/pinn/chat/overview             latest message and unread count per room
//   GET  /api/pinn/chat/messages             ?room=&since=&before=  messages of a room
//   POST /api/pinn/chat/send                 { room, data, file?, preview?, silent? }  store an encrypted message, push to the recipients
//   POST /api/pinn/chat/read                 { room }  mark a room as read
//   POST /api/pinn/chat/delete               { id, kind? }  delete an own message for everybody
//   POST /api/pinn/chat/upload?room=&kind=   multipart "file": an ENCRYPTED photo/video (1.127.1) -> { id }; send it with { file: id }
//   GET  /api/pinn/chat/file?id=             the encrypted file (only for people who may see the room)
//   POST /api/pinn/chat/retention            { text, media }  admins: delete messages / photos and videos after N days (0 = keep)
//   POST /api/pinn/chat/group                { id?, name, members: [profile IDs] }  make / change a group (1.127.3); room "gr:<id>"   (gruppe)
//   POST /api/pinn/chat/group-leave          { id }  leave a group (the last one out deletes it)   (gruppe-verlassen)
//   POST /api/pinn/chat/room                 { room, p?, u?, m? }  pin a chat / mark it as unread / mute it   (raum)
//   POST /api/pinn/chat/mode                 { plain }  admins: chat WITHOUT end-to-end encryption (push with text/preview) on or off   (modus)
//   POST /api/pinn/chat/group-dissolve       { id }  creator / admins: dissolve a group for everybody (1.127.4)   (gruppe-aufloesen)
//   GET  /api/pinn/chat/preview              ?m=&t=  preview picture of a photo push message (no login, random token; plain mode only)   (vorschau)
//   GET  /api/pinn/chat/picture              ?room=  picture of the family chat or of a group   (bild)
//   POST /api/pinn/chat/picture              { room, image }  set the picture (family chat: admins; group: creator, admins); image null = remove   (bild)
// Every night at 03:23: automatic deletion as set by the families, plus uploads that were never sent.
// The server never sees the text of a message: "data" is encrypted in the app.

routerAdd("GET", "/api/pinn/chat/keys", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try { return e.json(200, require(`${__hooks}/pinn-chat.js`).roster(e)); } catch (err) { return e.json(400, { error: err.message }); }
}, $apis.requireAuth("profiles"));

// POST routes: each one calls a function of pinn-chat.js through post() (German request keys of an app of version 1.x are taken over there).
// Handlers run in their own context, so every route is written out.
routerAdd("POST", "/api/pinn/chat/keys", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "saveKey"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/backup", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "saveBackup"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/settings", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "saveSettings"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/send", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "send"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/read", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "markRead"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/delete", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "remove"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/retention", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "saveRetention"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/group", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "saveGroup"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/gruppe", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "saveGroup"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/group-leave", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "leaveGroup"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/gruppe-verlassen", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "leaveGroup"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/room", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "setRoomMark"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/raum", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "setRoomMark"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/picture", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "savePicture"), $apis.bodyLimit(400 * 1024), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/bild", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "savePicture"), $apis.bodyLimit(400 * 1024), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/mode", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "saveMode"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/modus", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "saveMode"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/group-dissolve", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "dissolveGroup"), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/chat/gruppe-aufloesen", (e) => require(`${__hooks}/pinn-chat.js`).post(e, "dissolveGroup"), $apis.requireAuth("profiles"));

routerAdd("GET", "/api/pinn/chat/overview", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try { return e.json(200, require(`${__hooks}/pinn-chat.js`).overview(e)); } catch (err) { return e.json(400, { error: err.message }); }
}, $apis.requireAuth("profiles"));

routerAdd("GET", "/api/pinn/chat/messages", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const q = e.request.url.query();
        return e.json(200, require(`${__hooks}/pinn-chat.js`).list(e, { room: q.get("room") || q.get("raum"), since: q.get("since") || q.get("seit"), before: q.get("before") || q.get("vor") }));
    } catch (err) { return e.json(400, { error: err.message }); }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/chat/upload", (e) => {
    try { return e.json(200, require(`${__hooks}/pinn-chat.js`).upload(e)); } catch (err) { return e.json(400, { error: err.message }); }
}, $apis.bodyLimit(70 * 1024 * 1024), $apis.requireAuth("profiles"));

routerAdd("GET", "/api/pinn/chat/file", (e) => {
    try { return require(`${__hooks}/pinn-chat.js`).download(e); } catch (err) { return e.json(404, { error: err.message }); }
}, $apis.requireAuth("profiles"));

["/api/pinn/chat/picture", "/api/pinn/chat/bild"].forEach((p) => routerAdd("GET", p, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const q = e.request.url.query();
        return e.json(200, require(`${__hooks}/pinn-chat.js`).getPicture(e, { room: q.get("room") || q.get("raum") }));
    } catch (err) { return e.json(400, { error: err.message }); }
}, $apis.requireAuth("profiles")));

["/api/pinn/chat/preview", "/api/pinn/chat/vorschau"].forEach((p) => routerAdd("GET", p, (e) => {
    try { return require(`${__hooks}/pinn-chat.js`).preview(e); } catch (err) { return e.json(404, { error: err.message }); }
}));

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Chat] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-chat.js`).ensureSchema(); } catch (err) { console.log("[Chat] Set-up failed: " + err.message); }
});

cronAdd("pinnChatCleanup", "23 3 * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("chat")) return;
        require(`${__hooks}/pinn-chat.js`).cleanup();
    } catch (err) {
        console.log("[Chat] Schedule error: " + err.message);
    }
});
