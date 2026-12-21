// pb_hooks/pinn-chat.js
// Not a *.pb.js file -> not loaded as a hook by itself, only through require() (routes: chat.pb.js).
// Since pinn. 1.172.0 part of the add-on "chat" (addons/chat/). pinn. reaches it only through pinn-addons.js#serverModule
// ("server.module" in addon.json): unreadCountsForFamily() for the family dashboard.
//
// Family chat with end-to-end encryption (since 1.127.0; photos and videos since 1.127.1; own groups, pinned chats and
// chat pictures since 1.127.3; since 1.127.4: voice messages, locations, polls, PDF files, muting, dissolving groups and an
// optional "no end-to-end encryption" mode per family).
//
// What the SERVER sees and what it never sees:
//   - never: the text of a message, who is mentioned in it, what it links to (all of that is inside the
//     encrypted package "data"), and the private keys of the profiles (they only ever live on the devices;
//     the server keeps a copy that is encrypted with a recovery code the server does not know)
//   - yes: who wrote to which room at what time, the size of a message, who has read it (unless the reader
//     switched read receipts off), and the PUBLIC key of each profile
//
// Collections (locked: only reachable through the routes of this module). English names since add-on 2.0.0 – until then
// chat_schluessel, chat_nachrichten, chat_dateien, chat_familie, chat_gruppen, chat_markierungen, chat_bilder with German fields;
// pinn. 2.0.3 renames them with their fields when the add-on is updated ("former" in addon.json, FORMER below):
//   chat_keys       one record per profile: public key, encrypted backup of the private key, read-receipt choice
//   chat_messages   one record per message: room, sender, time, encrypted package, recipients, read marks
//   chat_files      (1.127.1) one record per photo/video: the ENCRYPTED file (protected, only reachable through the routes)
//   chat_families   (1.127.1) per family: automatic deletion of old messages / old photos and videos (days, 0 = keep)
//   chat_groups     (1.127.3) groups made by the family members: name, members (profile IDs), creator
//   chat_marks      (1.127.3) per profile: pinned chats and chats marked as unread (JSON { room: { p, u, m } })
//   chat_pictures   (1.127.3) picture of the family chat / of a group (small JPEG as a data URL)
//
// 1.127.4 - the mode of a family (chat_families.plain, set by an admin):
//   default (false): end-to-end encrypted as described above, the push message only says "someone wrote".
//   true: messages are stored readable ("data" = { v: 2, s: <sender>, p: <message object> }), everybody of the room gets them
//         (also profiles without a chat key) and the push message carries the text; for photos/videos the app uploads a small
//         preview picture that the push message links to (GET preview, protected by a random token). Switching the mode
//         never changes old messages. Silent messages (used for poll votes) never push and never count as unread.
//
// 1.127.6 - a deleted message keeps its place (deleted = true, data wiped); deleted_kind = "p" when the sender deleted a poll,
// so the app can show "the poll was deleted".
//
// Rooms: "familie" (everybody of the family with a profile – this ID stays: it is part of every encrypted message of the family
// chat), "dm:<idA>:<idB>" (two profile IDs, sorted) and "gr:<ID of the group record>" (the members chosen by the creator - they are
// in the group right away, no invitation). Names and pictures of groups are NOT encrypted (the server needs the members for the
// keys); messages still are.
//
// The encrypted package ("data", JSON) is made and opened in the app (js/chat.js) – its format never changes, so old messages stay
// readable:
//   { v: 1, s: <sender profile ID>, sp: <sender public key>, salt, iv, ct, w: { <profile ID>: { iv, k } } }
//   ct = AES-GCM of the message with a random message key; w[x] = that message key, encrypted for profile x
//   with a key derived from ECDH(sender private key, x public key). The server only checks the shape.
//
// Refused requests throw an Error with an English text (the app shows its own texts).

const FAMILY_ROOM = "familie";
const KEYS = "chat_keys";
const MSGS = "chat_messages";
const MAX_DATA = 100000;         // size of one encrypted package (a message with a photo carries a small preview)
const FILES = "chat_files";
const FAM = "chat_families";
const MAX_FILE = 60 * 1024 * 1024; // one encrypted photo/video
const KEEP_CHOICES = [0, 7, 30, 90, 180, 365]; // days, 0 = keep for ever
const ORPHAN_MS = 24 * 60 * 60 * 1000;     // uploaded but never sent
const MAX_BACKUP = 8000;         // size of the encrypted private key copy
const MAX_RECIPIENTS = 40;
const GROUPS = "chat_groups";
const MARKS = "chat_marks";
const PICS = "chat_pictures";
const MAX_GROUP_NAME = 40;
const MAX_PIC = 130000;          // a chat picture: small JPEG as a data URL (the app makes about 15-40 KB)
const MAX_MARKS = 300;
const DM_RE = /^dm:([a-z0-9]{15}):([a-z0-9]{15})$/;
const GR_RE = /^gr:([a-z0-9]{15})$/;
const UNREAD_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const PAGE = 60;
const LANGS = ["de", "en", "fr", "es", "it", "pt", "zh", "ja", "ko", "ru", "nl", "tr", "pl", "uk", "cs", "sv", "da", "nb", "fi", "hu"];
const MAX_PREVIEW = 200 * 1024;  // preview picture of a photo/video push message (plain mode only)
const MUTE_MAX_MS = 400 * 24 * 60 * 60 * 1000;
const PUSH_TEXT = {
    de: { group: "Neue Nachricht im Gruppenchat", dm: "Neue Nachricht", photo: "Foto", video: "Video", voice: "Sprachnachricht", file: "Datei", loc: "Standort", poll: "Umfrage" },
    en: { group: "New message in the group chat", dm: "New message", photo: "Photo", video: "Video", voice: "Voice message", file: "File", loc: "Location", poll: "Poll" },
    fr: { group: "Nouveau message dans le chat de groupe", dm: "Nouveau message", photo: "Photo", video: "Vidéo", voice: "Message vocal", file: "Fichier", loc: "Position", poll: "Sondage" },
    es: { group: "Mensaje nuevo en el chat grupal", dm: "Mensaje nuevo", photo: "Foto", video: "Vídeo", voice: "Mensaje de voz", file: "Archivo", loc: "Ubicación", poll: "Encuesta" },
    it: { group: "Nuovo messaggio nella chat di gruppo", dm: "Nuovo messaggio", photo: "Foto", video: "Video", voice: "Messaggio vocale", file: "File", loc: "Posizione", poll: "Sondaggio" },
    pt: { group: "Nova mensagem no chat em grupo", dm: "Nova mensagem", photo: "Foto", video: "Vídeo", voice: "Mensagem de voz", file: "Arquivo", loc: "Localização", poll: "Enquete" },
    zh: { group: "群聊中有新消息", dm: "新消息", photo: "照片", video: "视频", voice: "语音消息", file: "文件", loc: "位置", poll: "投票" },
    ja: { group: "グループチャットに新しいメッセージ", dm: "新しいメッセージ", photo: "写真", video: "動画", voice: "ボイスメッセージ", file: "ファイル", loc: "位置情報", poll: "アンケート" },
    ko: { group: "그룹 채팅에 새 메시지", dm: "새 메시지", photo: "사진", video: "동영상", voice: "음성 메시지", file: "파일", loc: "위치", poll: "투표" },
    ru: { group: "Новое сообщение в групповом чате", dm: "Новое сообщение", photo: "Фото", video: "Видео", voice: "Голосовое сообщение", file: "Файл", loc: "Местоположение", poll: "Опрос" },
    nl: { group: "Nieuw bericht in de groepschat", dm: "Nieuw bericht", photo: "Foto", video: "Video", voice: "Spraakbericht", file: "Bestand", loc: "Locatie", poll: "Peiling" },
    tr: { group: "Grup sohbetinde yeni mesaj", dm: "Yeni mesaj", photo: "Fotoğraf", video: "Video", voice: "Sesli mesaj", file: "Dosya", loc: "Konum", poll: "Anket" },
    pl: { group: "Nowa wiadomość na czacie grupowym", dm: "Nowa wiadomość", photo: "Zdjęcie", video: "Wideo", voice: "Wiadomość głosowa", file: "Plik", loc: "Lokalizacja", poll: "Ankieta" },
    uk: { group: "Нове повідомлення в груповому чаті", dm: "Нове повідомлення", photo: "Фото", video: "Відео", voice: "Голосове повідомлення", file: "Файл", loc: "Місцезнаходження", poll: "Опитування" },
    cs: { group: "Nová zpráva ve skupinovém chatu", dm: "Nová zpráva", photo: "Fotka", video: "Video", voice: "Hlasová zpráva", file: "Soubor", loc: "Poloha", poll: "Hlasování" },
    sv: { group: "Nytt meddelande i gruppchatten", dm: "Nytt meddelande", photo: "Foto", video: "Video", voice: "Röstmeddelande", file: "Fil", loc: "Position", poll: "Omröstning" },
    da: { group: "Ny besked i gruppechatten", dm: "Ny besked", photo: "Foto", video: "Video", voice: "Talebesked", file: "Fil", loc: "Position", poll: "Afstemning" },
    nb: { group: "Ny melding i gruppechatten", dm: "Ny melding", photo: "Bilde", video: "Video", voice: "Talemelding", file: "Fil", loc: "Posisjon", poll: "Avstemning" },
    fi: { group: "Uusi viesti ryhmächatissa", dm: "Uusi viesti", photo: "Kuva", video: "Video", voice: "Ääniviesti", file: "Tiedosto", loc: "Sijainti", poll: "Kysely" },
    hu: { group: "Új üzenet a csoportos csevegésben", dm: "Új üzenet", photo: "Fénykép", video: "Videó", voice: "Hangüzenet", file: "Fájl", loc: "Helyzet", poll: "Szavazás" },
};

module.exports = { post, input, ensureSchema, unreadCountsForFamily, roster, saveKey, saveBackup, saveSettings, overview, list, send, markRead, remove, upload, download, saveRetention, cleanup,
    saveGroup, leaveGroup, setRoomMark, getPicture, savePicture, saveMode, dissolveGroup, preview };

// The collections of the versions before 2.0.0 (renamed by pinn-addons.js adoptFormerData with "former" of addon.json)
const FORMER = ["chat_schluessel", "chat_nachrichten", "chat_dateien", "chat_familie", "chat_gruppen", "chat_markierungen", "chat_bilder"];
// The German keys of the requests of version 1.x (an app that has the former script in its cache) -> English
const FORMER_INPUT = { oeffentlich: "publicKey", gesichert: "backup", ersetzen: "replace", lese: "receipts", raum: "room", daten: "data",
    datei: "file", vorschau: "preview", leise: "silent", art: "kind", medien: "media", mitglieder: "members", klartext: "plain", bild: "image" };
function input(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return {};
    const out = {};
    Object.keys(body).forEach(k => { const n = FORMER_INPUT[k] || k; if (!(n in out) || n === k) out[n] = body[k]; });
    return out;
}
// One POST route (chat.pb.js): the function of this module with the request body, the answer as JSON (400 with { error } when refused)
function post(e, fn) {
    try {
        return e.json(200, module.exports[fn](e, input(e.requestInfo().body || {})));
    } catch (err) { return e.json(400, { error: err.message }); }
}
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}

// ---------------------------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------------------------
function create(name, fields, indexes) {
    if (findCol(name)) return;
    try {
        $app.save(new Collection({
            type: "base", name: name,
            fields: fields.concat([
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ]),
            indexes: indexes.map(x => x.replace("{col}", "`" + name + "`")),
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Chat] Collection \"" + name + "\" created.");
    } catch (err) {
        console.log("[Chat] Could not create the collection \"" + name + "\": " + err.message);
    }
}
let formerChecked = false;
function ensureSchema() {
    // the collections of a version before 2.0.0 get their English names first – never a second, empty set next to them
    if (!formerChecked && FORMER.some(findCol)) {
        try { require(`${__hooks}/pinn-addons.js`).adoptFormerData("chat"); } catch (err) { console.log("[Chat] Renaming the former collections failed: " + err.message); }
        if (FORMER.some(findCol)) { console.log("[Chat] The collections still have their former names - set up again after the next update of the add-on."); return false; }
    }
    formerChecked = true;
    create(KEYS, [
        { name: "profile", type: "text", max: 40, required: true },
        { name: "family", type: "text", max: 40, required: true },
        { name: "public_key", type: "text", max: 300 },
        { name: "backup", type: "text", max: MAX_BACKUP },
        { name: "receipts_off", type: "bool" },
        { name: "time", type: "number" },
    ], ["CREATE UNIQUE INDEX `idx_chat_keys_profile` ON {col} (`profile`)"]);
    create(MSGS, [
        { name: "family", type: "text", max: 40, required: true },
        { name: "room", type: "text", max: 100, required: true },
        { name: "sender", type: "text", max: 40, required: true },
        { name: "time", type: "number" },
        { name: "changed", type: "number" },
        { name: "data", type: "text", max: MAX_DATA },
        { name: "recipients", type: "text", max: 2000 },
        { name: "read_by", type: "text", max: 20000 },
        { name: "deleted", type: "bool" },
        { name: "silent", type: "bool" },
        { name: "preview_token", type: "text", max: 40 },
        { name: "deleted_kind", type: "text", max: 4 },
    ], ["CREATE INDEX `idx_chat_messages_room` ON {col} (`family`, `room`, `time`)", "CREATE INDEX `idx_chat_messages_changed` ON {col} (`family`, `room`, `changed`)"]);
    create(FILES, [
        { name: "file", type: "file", maxSelect: 1, maxSize: MAX_FILE, protected: true },
        { name: "family", type: "text", max: 40, required: true },
        { name: "room", type: "text", max: 100 },
        { name: "sender", type: "text", max: 40 },
        { name: "time", type: "number" },
        { name: "size", type: "number" },
        { name: "message", type: "text", max: 40 },
        { name: "kind", type: "text", max: 4 },
    ], ["CREATE INDEX `idx_chat_files_family` ON {col} (`family`, `time`)", "CREATE INDEX `idx_chat_files_message` ON {col} (`message`)"]);
    create(FAM, [
        { name: "family", type: "text", max: 40, required: true },
        { name: "text_days", type: "number" },
        { name: "media_days", type: "number" },
        { name: "plain", type: "bool" },
    ], ["CREATE UNIQUE INDEX `idx_chat_families_family` ON {col} (`family`)"]);
    create(GROUPS, [
        { name: "family", type: "text", max: 40, required: true },
        { name: "name", type: "text", max: 120, required: true },
        { name: "members", type: "text", max: 3000 },
        { name: "creator", type: "text", max: 40 },
        { name: "time", type: "number" },
    ], ["CREATE INDEX `idx_chat_groups_family` ON {col} (`family`)"]);
    create(MARKS, [
        { name: "profile", type: "text", max: 40, required: true },
        { name: "family", type: "text", max: 40, required: true },
        { name: "data", type: "text", max: 20000 },
    ], ["CREATE UNIQUE INDEX `idx_chat_marks_profile` ON {col} (`profile`)"]);
    create(PICS, [
        { name: "family", type: "text", max: 40, required: true },
        { name: "room", type: "text", max: 100, required: true },
        { name: "image", type: "text", max: MAX_PIC + 100 },
        { name: "time", type: "number" },
    ], ["CREATE UNIQUE INDEX `idx_chat_pictures_room` ON {col} (`family`, `room`)"]);
    // fields that installations of version 1.127.0–1.127.3 do not have yet (renamed collections keep what they had)
    addFields(MSGS, [{ name: "silent", type: "bool" }, { name: "preview_token", type: "text", max: 40 }, { name: "deleted_kind", type: "text", max: 4 }]);
    addFields(FAM, [{ name: "plain", type: "bool" }]);
    addFields(FILES, [{ name: "kind", type: "text", max: 4 }]);
    renameIndex(MSGS, "idx_chat_messages_akt", "idx_chat_messages_changed");   // name of the index before 2.0.0 ("aktualisiert")
    return !!(findCol(KEYS) && findCol(MSGS) && findCol(FILES) && findCol(FAM) && findCol(GROUPS) && findCol(MARKS) && findCol(PICS));
}
// Gives an index of a renamed collection the name a new installation uses (cheap when it has it: runs with every request)
function renameIndex(name, from, to) {
    const col = findCol(name);
    if (!col || !Array.isArray(col.indexes) || !col.indexes.some(x => String(x).indexOf("`" + from + "`") >= 0)) return;
    try { col.indexes = col.indexes.map(x => String(x).split("`" + from + "`").join("`" + to + "`")); $app.save(col); }
    catch (err) { console.log("[Chat] Index \"" + from + "\" not renamed: " + err.message); }
}
function makeField(def) {
    try { if (def.type === "bool" && typeof BoolField === "function") return new BoolField({ name: def.name }); } catch (e) { /* use the fallback */ }
    try { if (def.type === "text" && typeof TextField === "function") return new TextField({ name: def.name, max: def.max }); } catch (e) { /* use the fallback */ }
    return new Collection({ type: "base", name: "pinn_tmp_chat_feld", fields: [def] }).fields.getByName(def.name);
}
// Adds fields to a collection that already exists (cheap when everything is there: this runs with every request)
function addFields(name, defs) {
    const col = findCol(name);
    if (!col) return;
    let changed = false;
    defs.forEach(def => {
        let has = false;
        try { has = !!col.fields.getByName(def.name); } catch (e) { has = false; }
        if (has) return;
        try { col.fields.add(makeField(def)); changed = true; } catch (err) { console.log("[Chat] Field \"" + def.name + "\" could not be added: " + err.message); }
    });
    if (changed) {
        try { $app.save(col); console.log("[Chat] Fields added to \"" + name + "\"."); } catch (err) { console.log("[Chat] Fields of \"" + name + "\" not saved: " + err.message); }
    }
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function authUser(e) {
    const u = e.auth;
    if (!u || u.collection().name !== "profiles") throw new Error("Not signed in.");
    if (u.getString("role") === "guest" || !u.getString("family")) throw new Error("Not allowed.");
    ensureSchema();
    return u;
}
function familyUsers(familyId) {
    try { return $app.findRecordsByFilter("profiles", "family = {:f} && role != 'guest'", "", 0, 0, { f: familyId }); } catch (err) { return []; }
}
function keyRec(userId) {
    try { return $app.findFirstRecordByFilter(KEYS, "profile = {:u}", { u: String(userId) }); } catch (err) { return null; }
}
const B64 = /^[A-Za-z0-9+/=_-]+$/;
function cleanB64(v, min, max) {
    const s = String(v || "");
    if (s.length < min || s.length > max || !B64.test(s)) throw new Error("Invalid key.");
    return s;
}
function parseObj(text) {
    try { const o = JSON.parse(String(text || "{}")); return (o && typeof o === "object" && !Array.isArray(o)) ? o : {}; } catch (err) { return {}; }
}
// ---- groups (1.127.3)
function groupRec(id) {
    try { return $app.findRecordById(GROUPS, String(id)); } catch (err) { return null; }
}
function groupIds(rec) {
    try { const a = JSON.parse(rec.getString("members") || "[]"); return Array.isArray(a) ? a.filter(x => typeof x === "string") : []; } catch (err) { return []; }
}
function groupOut(rec) {
    return { id: rec.id, room: "gr:" + rec.id, name: rec.getString("name"), members: groupIds(rec), creator: rec.getString("creator"), time: Number(rec.get("time") || 0) };
}
// The groups this profile is a member of
function groupsOf(u) {
    let recs = [];
    try { recs = $app.findRecordsByFilter(GROUPS, "family = {:f}", "-time", 0, 0, { f: u.getString("family") }); } catch (err) { recs = []; }
    return recs.filter(r => groupIds(r).indexOf(u.id) >= 0);
}
// Members of a room (user records) or an error when this profile may not use the room
function roomMembers(u, room) {
    const fam = u.getString("family");
    const all = familyUsers(fam);
    if (room === FAMILY_ROOM) return all;
    const g = GR_RE.exec(String(room || ""));
    if (g) {
        const rec = groupRec(g[1]);
        if (!rec || rec.getString("family") !== fam || groupIds(rec).indexOf(u.id) < 0) throw new Error("Unknown chat.");
        const ids = groupIds(rec);
        const members = all.filter(x => ids.indexOf(x.id) >= 0);
        if (!members.length) throw new Error("Unknown chat.");
        return members;
    }
    const m = DM_RE.exec(String(room || ""));
    if (!m || m[1] >= m[2] || (m[1] !== u.id && m[2] !== u.id)) throw new Error("Unknown chat.");
    const members = all.filter(x => x.id === m[1] || x.id === m[2]);
    if (members.length !== 2) throw new Error("Unknown chat.");
    return members;
}
// cache: optional object, so that a loop over many messages looks up each group only once
function canSeeRoom(u, room, cache) {
    room = String(room || "");
    if (room === FAMILY_ROOM) return true;
    const m = DM_RE.exec(room);
    if (m) return m[1] === u.id || m[2] === u.id;
    const g = GR_RE.exec(room);
    if (!g) return false;
    const c = cache || {};
    if (!(room in c)) {
        const rec = groupRec(g[1]);
        c[room] = !!rec && rec.getString("family") === u.getString("family") && groupIds(rec).indexOf(u.id) >= 0;
    }
    return c[room];
}
function hasId(list, id) { return String(list || "").indexOf("," + id + ",") >= 0; }
function msgOut(rec, me, receipts) {
    const readMap = parseObj(rec.getString("read_by"));
    const shown = {};
    Object.keys(readMap).forEach(id => { if (id === me || receipts[id]) shown[id] = readMap[id]; });
    const deleted = !!rec.getBool("deleted");
    return {
        id: rec.id, room: rec.getString("room"), sender: rec.getString("sender"), time: Number(rec.get("time") || 0),
        changed: Number(rec.get("changed") || 0), data: deleted ? "" : rec.getString("data"),
        recipients: rec.getString("recipients"), readBy: shown, deleted: deleted, silent: rec.getBool("silent"),
        deletedKind: deleted ? rec.getString("deleted_kind") : "",
    };
}
// Who counts for read marks: profiles that did not switch read receipts off
function receiptMap(familyId) {
    const out = {};
    familyUsers(familyId).forEach(u => { out[u.id] = true; });
    try {
        $app.findRecordsByFilter(KEYS, "family = {:f}", "", 0, 0, { f: familyId }).forEach(k => { if (k.getBool("receipts_off")) out[k.getString("profile")] = false; });
    } catch (err) { /* none */ }
    return out;
}

// ---------------------------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------------------------
// Everybody of the family with the public key (null = not set up yet) and the own backup
function roster(e) {
    const u = authUser(e);
    const fam = u.getString("family");
    const keys = {};
    try { $app.findRecordsByFilter(KEYS, "family = {:f}", "", 0, 0, { f: fam }).forEach(k => { keys[k.getString("profile")] = k; }); } catch (err) { /* none */ }
    const profiles = familyUsers(fam).map(x => ({
        id: x.id, username: x.getString("username"), member: x.getString("member"),
        publicKey: keys[x.id] ? (keys[x.id].getString("public_key") || null) : null,
        receipts: keys[x.id] ? !keys[x.id].getBool("receipts_off") : true,
    }));
    const mine = keys[u.id] ? { publicKey: keys[u.id].getString("public_key"), backup: keys[u.id].getString("backup"), receipts: !keys[u.id].getBool("receipts_off") } : null;
    const keep = retentionOf(fam);
    return { me: u.id, profiles: profiles, mine: mine, now: Date.now(), retention: keep, storage: storageOf(fam), admin: u.getString("role") === "admin",
        groups: groupsOf(u).map(groupOut), pictures: pictureVersions(u), plain: isPlain(fam) };
}
// true = this family chose to run the chat without end-to-end encryption (push messages with text / picture preview)
function isPlain(familyId) {
    const r = famRec(familyId);
    return !!r && r.getBool("plain");
}
// Only admins of the family switch the mode; it only applies to new messages
function saveMode(e, body) {
    const u = authUser(e);
    if (u.getString("role") !== "admin") throw new Error("Admins only.");
    if (!body || typeof body.plain !== "boolean") throw new Error("Invalid value.");
    let rec = famRec(u.getString("family"));
    if (!rec) { rec = new Record($app.findCollectionByNameOrId(FAM)); rec.set("family", u.getString("family")); }
    rec.set("plain", body.plain);
    $app.save(rec);
    return { ok: true, plain: body.plain };
}
function famRec(familyId) {
    try { return $app.findFirstRecordByFilter(FAM, "family = {:f}", { f: familyId }); } catch (err) { return null; }
}
function retentionOf(familyId) {
    const r = famRec(familyId);
    return { text: r ? Number(r.get("text_days") || 0) : 0, media: r ? Number(r.get("media_days") || 0) : 0 };
}
// Space used by the photos and videos of a family (bytes of the encrypted files)
function storageOf(familyId) {
    let sum = 0;
    try { $app.findRecordsByFilter(FILES, "family = {:f}", "", 20000, 0, { f: familyId }).forEach(r => { sum += Number(r.get("size") || 0); }); } catch (err) { /* none */ }
    return sum;
}
// Only admins of the family set the automatic deletion
function saveRetention(e, body) {
    const u = authUser(e);
    if (u.getString("role") !== "admin") throw new Error("Admins only.");
    const text = Number(body && body.text), media = Number(body && body.media);
    if (KEEP_CHOICES.indexOf(text) < 0 || KEEP_CHOICES.indexOf(media) < 0) throw new Error("Invalid value.");
    let rec = famRec(u.getString("family"));
    if (!rec) { rec = new Record($app.findCollectionByNameOrId(FAM)); rec.set("family", u.getString("family")); }
    rec.set("text_days", text);
    rec.set("media_days", media);
    $app.save(rec);
    return { ok: true, retention: { text, media } };
}
// Store the public key and the encrypted backup of the private key.
// An existing key is only replaced with ersetzen = true (then older messages can no longer be read by this profile).
function saveKey(e, body) {
    const u = authUser(e);
    const pub = cleanB64(body && body.publicKey, 80, 300);
    const backup = String((body && body.backup) || "");
    if (!backup || backup.length > MAX_BACKUP) throw new Error("Invalid backup.");
    let rec = keyRec(u.id);
    if (rec && rec.getString("public_key") !== pub && !(body && body.replace === true)) throw new Error("There is a key already.");
    if (!rec) {
        rec = new Record($app.findCollectionByNameOrId(KEYS));
        rec.set("profile", u.id);
        rec.set("family", u.getString("family"));
    }
    rec.set("public_key", pub);
    rec.set("backup", backup);
    rec.set("time", Date.now());
    $app.save(rec);
    return { ok: true };
}
// New recovery code for the same key: only the encrypted backup changes
function saveBackup(e, body) {
    const u = authUser(e);
    const rec = keyRec(u.id);
    const backup = String((body && body.backup) || "");
    if (!rec || rec.getString("public_key") !== String((body && body.publicKey) || "")) throw new Error("The key does not match.");
    if (!backup || backup.length > MAX_BACKUP) throw new Error("Invalid backup.");
    rec.set("backup", backup);
    $app.save(rec);
    return { ok: true };
}
function saveSettings(e, body) {
    const u = authUser(e);
    const rec = keyRec(u.id);
    if (!rec) throw new Error("The chat is not set up.");
    rec.set("receipts_off", !(body && body.receipts !== false));
    $app.save(rec);
    return { ok: true, receipts: !rec.getBool("receipts_off") };
}

// ---------------------------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------------------------
// Latest message and number of unread messages per room (list of chats and the badge in the menu)
function overview(e) {
    const u = authUser(e);
    const fam = u.getString("family");
    const receipts = receiptMap(fam);
    let recs = [];
    try {
        recs = $app.findRecordsByFilter(MSGS, "family = {:f} && time > {:z}", "-time", 1500, 0, { f: fam, z: Date.now() - UNREAD_WINDOW_MS });
    } catch (err) { recs = []; }
    const rooms = {};
    const seen = {};
    recs.forEach(r => {
        const room = r.getString("room");
        if (!canSeeRoom(u, room, seen)) return;
        if (!hasId(r.getString("recipients"), u.id) && r.getString("sender") !== u.id) return;
        if (r.getBool("silent")) return; // poll votes: never the latest message, never unread
        const o = rooms[room] || (rooms[room] = { room: room, latest: null, unread: 0 });
        if (!o.latest) o.latest = msgOut(r, u.id, receipts);
        const mine = r.getString("sender") === u.id;
        if (!mine && !r.getBool("deleted") && hasId(r.getString("recipients"), u.id) && !parseObj(r.getString("read_by"))[u.id]) o.unread++;
    });
    const list = Object.keys(rooms).map(k => rooms[k]);
    return { rooms: list, total: list.reduce((n, x) => n + x.unread, 0), now: Date.now(), marks: marksOf(u) };
}
// Unread chats per profile of ONE family for the dashboard profile selection (since 1.144.0): { <profile ID>: number }.
// Same rule as the number behind "Chat" in the menu of the app (js/chat.js → chatUpdateBadge): unread messages of all
// chats that are not muted, plus chats marked as unread by hand that have no unread message. Only counts - nothing is
// decrypted, the server never sees the text anyway. One pass over the messages, one look-up of groups and marks.
function unreadCountsForFamily(familyId, userIds) {
    const fam = String(familyId || "");
    const out = {};
    const ids = (Array.isArray(userIds) ? userIds : []).map(String).filter(Boolean);
    ids.forEach(id => { out[id] = 0; });
    if (!fam || !ids.length) return out;
    const now = Date.now();
    const groups = {};
    try {
        $app.findRecordsByFilter(GROUPS, "family = {:f}", "", 0, 0, { f: fam }).forEach(g => { groups["gr:" + g.id] = groupIds(g); });
    } catch (err) { /* no groups yet */ }
    const sees = (id, room) => {
        if (room === FAMILY_ROOM) return true;
        const m = DM_RE.exec(room);
        if (m) return m[1] === id || m[2] === id;
        return !!groups[room] && groups[room].indexOf(id) >= 0;
    };
    const perRoom = {}; // { <profile ID>: { <room>: unread messages } }
    ids.forEach(id => { perRoom[id] = {}; });
    let recs = [];
    try {
        recs = $app.findRecordsByFilter(MSGS, "family = {:f} && time > {:z}", "-time", 1500, 0, { f: fam, z: now - UNREAD_WINDOW_MS });
    } catch (err) { recs = []; }
    recs.forEach(r => {
        if (r.getBool("silent") || r.getBool("deleted")) return;
        const room = r.getString("room");
        const from = r.getString("sender");
        const to = r.getString("recipients");
        let read = null;
        ids.forEach(id => {
            if (id === from || !hasId(to, id) || !sees(id, room)) return;
            if (read === null) read = parseObj(r.getString("read_by"));
            if (read[id]) return;
            perRoom[id][room] = (perRoom[id][room] || 0) + 1;
        });
    });
    ids.forEach(id => {
        const rec = marksRec(id);
        const marks = rec ? parseObj(rec.getString("data")) : {};
        const muted = room => {
            const v = marks[room] && marks[room].m ? Number(marks[room].m) : 0;
            return v === 1 || v > now;
        };
        let n = 0;
        Object.keys(perRoom[id]).forEach(room => { if (!muted(room)) n += perRoom[id][room]; });
        Object.keys(marks).forEach(room => {
            if (marks[room] && marks[room].u && !muted(room) && !perRoom[id][room] && sees(id, room)) n++;
        });
        out[id] = n;
    });
    return out;
}
// Messages of a room. seit = only what changed since that time (new, read, deleted; ">=" because several changes can share
// one millisecond - the app ignores what it already has);
// otherwise the latest PAGE messages (vor = older than that time)
function list(e, query) {
    const u = authUser(e);
    const fam = u.getString("family");
    const room = String(query.room || "");
    roomMembers(u, room);
    const receipts = receiptMap(fam);
    const since = Number(query.since || 0);
    const before = Number(query.before || 0);
    let recs = [];
    let more = false;
    if (since > 0) {
        recs = $app.findRecordsByFilter(MSGS, "family = {:f} && room = {:r} && changed >= {:s}", "changed", 300, 0, { f: fam, r: room, s: since });
    } else {
        const filter = before > 0 ? "family = {:f} && room = {:r} && time < {:v}" : "family = {:f} && room = {:r}";
        recs = $app.findRecordsByFilter(MSGS, filter, "-time", PAGE + 1, 0, before > 0 ? { f: fam, r: room, v: before } : { f: fam, r: room });
        if (recs.length > PAGE) { more = true; recs = recs.slice(0, PAGE); }
        recs.reverse();
    }
    const out = recs.filter(r => r.getString("sender") === u.id || hasId(r.getString("recipients"), u.id)).map(r => msgOut(r, u.id, receipts));
    return { messages: out, more: more, now: Date.now() };
}
function senderName(familyId, u) {
    try {
        const data = require(`${__hooks}/pinn-users.js`).loadFamilyDataFor(familyId) || {};
        const mid = u.getString("member");
        const m = mid ? (data.members || []).find(x => x.id === mid) : null;
        if (m && m.name) return String(m.name).slice(0, 40);
    } catch (err) { /* fall back to the profile name */ }
    return u.getString("username").slice(0, 40);
}
// Language of a recipient (as pinn. picks it for every push message: design of the profile, otherwise the country)
function langOf(u) {
    try { const l = require(`${__hooks}/pinn-pushtext.js`).langOfUser(u); return LANGS.indexOf(l) >= 0 ? l : "en"; } catch (err) { return "en"; }
}
// Text for a push message of a message that is readable on the server (plain mode only)
function plainPushText(p, t) {
    const clip = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
    const cap = clip(p && p.x, 140);
    if (!p || typeof p !== "object") return "";
    if (p.p && typeof p.p === "object") return "📊 " + t.poll + (p.p.q ? ": " + clip(p.p.q, 100) : "");
    if (p.l && typeof p.l === "object") return "📍 " + t.loc + (p.l.n ? ": " + clip(p.l.n, 80) : "");
    if (p.m && typeof p.m === "object") {
        const k = p.m.k;
        if (k === "aud") return "🎤 " + t.voice;
        if (k === "pdf") return "📄 " + (clip(p.m.n, 60) || t.file) + (cap ? " – " + cap : "");
        if (k === "vid") return "🎥 " + (cap || t.video);
        return "📷 " + (cap || t.photo);
    }
    if (cap) return cap;
    if (p.r && typeof p.r === "object") return clip(p.r.ti, 100);
    return "";
}
function isMuted(userId, room, now) {
    const rec = marksRec(userId);
    if (!rec) return false;
    const o = parseObj(rec.getString("data"))[room];
    return !!(o && o.m && (Number(o.m) === 1 || Number(o.m) > now));
}
// Push: end-to-end encrypted chat = only "someone wrote" (the server cannot read the text). Plain mode = the text (info.plain)
// and for photos/videos a link to the preview picture (info.preview = { id, token }).
function notify(familyId, sender, room, recipients, info) {
    let push = null;
    try { push = require(`${__hooks}/pinn-push.js`); } catch (err) { return 0; }
    info = info || {};
    const name = senderName(familyId, sender);
    let title = "💬 " + name;
    if (room.indexOf("gr:") === 0) {
        const g = GR_RE.exec(room);
        const rec = g ? groupRec(g[1]) : null;
        if (rec && info.plain) title += " · " + rec.getString("name").slice(0, 40);
    }
    const now = Date.now();
    let sent = 0;
    recipients.forEach(r => {
        try {
            if (push.readSettings(r).chat === false) return;
            if (isMuted(r.id, room, now)) return;
            const t = PUSH_TEXT[langOf(r)] || PUSH_TEXT.en;
            let text = (room === FAMILY_ROOM || room.indexOf("gr:") === 0) ? t.group : t.dm;
            const msg = { title: title, text: text, url: "/?chat=" + encodeURIComponent(room), tag: "chat-" + room, urgency: "high", notice: false };
            if (info.plain) {
                const own = plainPushText(info.plain, t);
                if (own) { msg.text = own; msg.raw = true; }
                if (info.preview) msg.image = "/api/pinn/chat/preview?m=" + encodeURIComponent(info.preview.msgId) + "&t=" + encodeURIComponent(info.preview.token);
            }
            sent += push.notifyUser(r.id, msg) || 0;
        } catch (err) { /* next recipient */ }
    });
    return sent;
}
function randomToken() {
    try { if (typeof $security !== "undefined" && $security.randomString) return $security.randomString(24); } catch (err) { /* fall back */ }
    let t = "";
    for (let i = 0; i < 24; i++) t += "abcdefghijklmnopqrstuvwxyz0123456789".charAt(Math.floor(Math.random() * 36));
    return t;
}
// An uploaded file of this profile for this room that is not attached to a message yet (art: "" = the encrypted file, "v" = preview picture)
function freeFile(u, room, id, kind) {
    let rec = null;
    try { rec = $app.findRecordById(FILES, id); } catch (err) { rec = null; }
    if (!rec || rec.getString("sender") !== u.id || rec.getString("room") !== room || rec.getString("message") || rec.getString("kind") !== kind) throw new Error("Invalid file.");
    return rec;
}
function send(e, body) {
    const u = authUser(e);
    const fam = u.getString("family");
    const room = String((body && body.room) || "");
    const members = roomMembers(u, room);
    const data = String((body && body.data) || "");
    if (!data || data.length > MAX_DATA) throw new Error("Invalid message.");
    let pack = null;
    try { pack = JSON.parse(data); } catch (err) { pack = null; }
    const plain = !!pack && pack.v === 2;
    let recipients = [];
    if (plain) {
        // readable mode: only allowed when the family switched it on; everybody of the room receives it
        if (!isPlain(fam)) throw new Error("Invalid message.");
        if (pack.s !== u.id || !pack.p || typeof pack.p !== "object" || Array.isArray(pack.p)) throw new Error("Invalid message.");
        recipients = members.map(m => m.id).slice(0, MAX_RECIPIENTS);
        if (recipients.indexOf(u.id) < 0) throw new Error("Invalid message.");
    } else {
        if (!pack || pack.v !== 1 || pack.s !== u.id || typeof pack.ct !== "string" || typeof pack.iv !== "string" || typeof pack.salt !== "string" || typeof pack.sp !== "string" || !pack.w || typeof pack.w !== "object") throw new Error("Invalid message.");
        const ids = members.map(m => m.id);
        recipients = Object.keys(pack.w).filter(id => ids.indexOf(id) >= 0).slice(0, MAX_RECIPIENTS);
        if (recipients.indexOf(u.id) < 0) throw new Error("Invalid message.");
        const mine = keyRec(u.id);
        if (!mine || mine.getString("public_key") !== pack.sp) throw new Error("The chat key is not up to date.");
    }
    // optional photo/video/voice/PDF: an uploaded file of this profile for this room that is not attached yet
    let fileRec = null;
    const fileId = String((body && body.file) || "");
    if (fileId) fileRec = freeFile(u, room, fileId, "");
    // optional preview picture for the push message (plain mode only)
    let previewRec = null;
    const previewId = String((body && body.preview) || "");
    if (previewId && plain) previewRec = freeFile(u, room, previewId, "v");
    const quiet = !!(body && body.silent === true);
    const now = Date.now();
    const rec = new Record($app.findCollectionByNameOrId(MSGS));
    rec.set("family", fam);
    rec.set("room", room);
    rec.set("sender", u.id);
    rec.set("time", now);
    rec.set("changed", now);
    rec.set("data", data);
    rec.set("recipients", "," + recipients.join(",") + ",");
    rec.set("read_by", "{}");
    if (quiet) rec.set("silent", true);
    let token = "";
    if (previewRec) { token = randomToken(); rec.set("preview_token", token); }
    $app.save(rec);
    if (fileRec) { fileRec.set("message", rec.id); $app.save(fileRec); }
    if (previewRec) { previewRec.set("message", rec.id); $app.save(previewRec); }
    let pushed = 0;
    if (!quiet) {
        try {
            pushed = notify(fam, u, room, members.filter(m => m.id !== u.id && recipients.indexOf(m.id) >= 0),
                plain ? { plain: pack.p, preview: previewRec ? { msgId: rec.id, token } : null } : null);
        } catch (err) { console.log("[Chat] Push: " + err.message); }
    }
    return { id: rec.id, time: now, push: pushed };
}
// Mark everything in a room as read by this profile
function markRead(e, body) {
    const u = authUser(e);
    const fam = u.getString("family");
    const room = String((body && body.room) || "");
    roomMembers(u, room);
    let recs = [];
    try { recs = $app.findRecordsByFilter(MSGS, "family = {:f} && room = {:r} && sender != {:u}", "-time", 300, 0, { f: fam, r: room, u: u.id }); } catch (err) { recs = []; }
    const now = Date.now();
    let n = 0;
    recs.forEach(r => {
        if (!hasId(r.getString("recipients"), u.id) || r.getBool("deleted")) return;
        const readMap = parseObj(r.getString("read_by"));
        if (readMap[u.id]) return;
        readMap[u.id] = now;
        r.set("read_by", JSON.stringify(readMap));
        r.set("changed", now);
        $app.save(r);
        n++;
    });
    return { ok: true, marked: n };
}
// Delete an own message for everybody (the encrypted package is wiped)
function remove(e, body) {
    const u = authUser(e);
    let rec = null;
    try { rec = $app.findRecordById(MSGS, String((body && body.id) || "")); } catch (err) { rec = null; }
    if (!rec || rec.getString("family") !== u.getString("family") || rec.getString("sender") !== u.id) throw new Error("Not found.");
    rec.set("data", "");
    rec.set("deleted", true);
    // kind of the deleted message, told by the sender (the server cannot read it): "p" = poll, so the chat can say
    // "the poll was deleted" instead of "this message was deleted"
    if (String((body && body.kind) || "") === "p") rec.set("deleted_kind", "p");
    rec.set("changed", Date.now());
    $app.save(rec);
    dropFiles(rec.id);
    return { ok: true };
}
function dropFiles(messageId) {
    try { $app.findRecordsByFilter(FILES, "message = {:m}", "", 20, 0, { m: messageId }).forEach(f => { try { $app.delete(f); } catch (err) { /* next */ } }); } catch (err) { /* none */ }
}

// ---------------------------------------------------------------------------------------------
// Photos and videos (encrypted in the app; the server only stores and hands out the encrypted bytes)
// ---------------------------------------------------------------------------------------------
function upload(e) {
    const u = authUser(e);
    const query = e.request.url.query();
    const room = String(query.get("room") || query.get("raum") || "");
    roomMembers(u, room);
    // art=v: small preview picture of a photo/video for the push message (plain mode only, stored readable)
    const kind = String(query.get("kind") || query.get("art") || "") === "v" ? "v" : "";
    if (kind && !isPlain(u.getString("family"))) throw new Error("Not allowed.");
    let files = null;
    try { files = e.findUploadedFiles("file"); } catch (err) { files = null; }
    if (!files || !files.length) { try { files = e.findUploadedFiles("datei"); } catch (err) { files = null; } }   // app of version 1.x
    if (!files || !files.length) throw new Error("No file.");
    const f = files[0];
    if (Number(f.size) > (kind ? MAX_PREVIEW : MAX_FILE)) throw new Error("The file is too large.");
    const rec = new Record($app.findCollectionByNameOrId(FILES));
    if (kind) rec.set("kind", "v");
    rec.set("family", u.getString("family"));
    rec.set("room", room);
    rec.set("sender", u.id);
    rec.set("time", Date.now());
    rec.set("size", Number(f.size) || 0);
    rec.set("file", f);
    $app.save(rec);
    return { id: rec.id };
}
// Hands out one encrypted file to somebody who may see the room
function download(e) {
    const u = authUser(e);
    let rec = null;
    try { rec = $app.findRecordById(FILES, String(e.request.url.query().get("id") || "")); } catch (err) { rec = null; }
    if (!rec || rec.getString("family") !== u.getString("family") || !canSeeRoom(u, rec.getString("room")) || !rec.getString("file")) throw new Error("Not found.");
    const fsys = $app.newFilesystem();
    try {
        fsys.serve(e.response, e.request, rec.baseFilesPath() + "/" + rec.getString("file"), "chat.bin");
    } finally {
        try { fsys.close(); } catch (err) { /* ignore */ }
    }
    return true;
}

// The preview picture of a photo/video push message: no login (the notification fetches it), the random token of the message is the key
function preview(e) {
    const q = e.request.url.query();
    let msg = null;
    try { msg = $app.findRecordById(MSGS, String(q.get("m") || "")); } catch (err) { msg = null; }
    const token = String(q.get("t") || "");
    if (!msg || !token || msg.getString("preview_token") !== token || msg.getBool("deleted")) throw new Error("Not found.");
    let rec = null;
    try { rec = $app.findFirstRecordByFilter(FILES, "message = {:m} && kind = 'v'", { m: msg.id }); } catch (err) { rec = null; }
    if (!rec || !rec.getString("file")) throw new Error("Not found.");
    e.response.header().set("Cache-Control", "private, max-age=3600");
    const fsys = $app.newFilesystem();
    try {
        fsys.serve(e.response, e.request, rec.baseFilesPath() + "/" + rec.getString("file"), "preview.jpg");
    } finally {
        try { fsys.close(); } catch (err) { /* ignore */ }
    }
    return true;
}

// ---------------------------------------------------------------------------------------------
// Groups, pinned / unread-marked chats, chat pictures (1.127.3)
// ---------------------------------------------------------------------------------------------
function isAdmin(u) { return u.getString("role") === "admin"; }
// Make a group (id empty) or change name / members of one. Everybody chosen is a member right away.
// Changing: the creator and admins of the family; the person changing always stays in (others use "leave").
function saveGroup(e, body) {
    const u = authUser(e);
    const fam = u.getString("family");
    const name = String((body && body.name) || "").replace(/\s+/g, " ").trim().slice(0, MAX_GROUP_NAME);
    if (!name) throw new Error("The name of the group is missing.");
    const valid = {};
    familyUsers(fam).forEach(x => { valid[x.id] = true; });
    let ids = [];
    ((body && Array.isArray(body.members)) ? body.members : []).forEach(id => { if (typeof id === "string" && valid[id] && ids.indexOf(id) < 0) ids.push(id); });
    if (ids.indexOf(u.id) < 0) ids.unshift(u.id);
    if (ids.length < 2) throw new Error("A group needs at least two people.");
    if (ids.length > MAX_RECIPIENTS) throw new Error("Too many people.");
    const id = String((body && body.id) || "");
    let rec = null;
    if (id) {
        rec = groupRec(id);
        if (!rec || rec.getString("family") !== fam || groupIds(rec).indexOf(u.id) < 0) throw new Error("Unknown chat.");
        if (rec.getString("creator") !== u.id && !isAdmin(u)) throw new Error("Only the creator or an admin may change the group.");
    } else {
        rec = new Record($app.findCollectionByNameOrId(GROUPS));
        rec.set("family", fam);
        rec.set("creator", u.id);
        rec.set("time", Date.now());
    }
    rec.set("name", name);
    rec.set("members", JSON.stringify(ids));
    $app.save(rec);
    return { ok: true, group: groupOut(rec) };
}
// Leave a group. The last person leaving deletes the group with its messages, files and picture.
function leaveGroup(e, body) {
    const u = authUser(e);
    const rec = groupRec(String((body && body.id) || ""));
    if (!rec || rec.getString("family") !== u.getString("family") || groupIds(rec).indexOf(u.id) < 0) throw new Error("Unknown chat.");
    const rest = groupIds(rec).filter(x => x !== u.id);
    if (!rest.length) { dropGroup(rec); return { ok: true, deleted: true }; }
    rec.set("members", JSON.stringify(rest));
    if (rec.getString("creator") === u.id) rec.set("creator", rest[0]);
    $app.save(rec);
    return { ok: true, deleted: false };
}
// The creator or an admin of the family dissolves the group for everybody (messages, files and picture are deleted)
function dissolveGroup(e, body) {
    const u = authUser(e);
    const rec = groupRec(String((body && body.id) || ""));
    if (!rec || rec.getString("family") !== u.getString("family")) throw new Error("Unknown chat.");
    if (rec.getString("creator") !== u.id && !isAdmin(u)) throw new Error("Only the creator or an admin may dissolve the group.");
    dropGroup(rec);
    return { ok: true };
}
function dropGroup(rec) {
    const fam = rec.getString("family");
    const room = "gr:" + rec.id;
    for (let i = 0; i < 40; i++) {
        let msgs = [];
        try { msgs = $app.findRecordsByFilter(MSGS, "family = {:f} && room = {:r}", "time", 500, 0, { f: fam, r: room }); } catch (err) { msgs = []; }
        if (!msgs.length) break;
        msgs.forEach(m => { dropFiles(m.id); try { $app.delete(m); } catch (err) { /* next */ } });
    }
    const pic = picRec(fam, room);
    if (pic) { try { $app.delete(pic); } catch (err) { /* ignore */ } }
    try { $app.delete(rec); } catch (err) { /* ignore */ }
}
function marksRec(userId) {
    try { return $app.findFirstRecordByFilter(MARKS, "profile = {:u}", { u: String(userId) }); } catch (err) { return null; }
}
// { room: { p: 1 = pinned, u: 1 = marked as unread } } - only for rooms this profile can still see
function marksOf(u) {
    const rec = marksRec(u.id);
    const o = rec ? parseObj(rec.getString("data")) : {};
    const out = {};
    const seen = {};
    const now = Date.now();
    Object.keys(o).forEach(room => {
        if (!canSeeRoom(u, room, seen)) return;
        const mute = o[room] && o[room].m ? Number(o[room].m) : 0; // 0 = not muted, 1 = for ever, else until that time
        out[room] = { p: o[room] && o[room].p ? 1 : 0, u: o[room] && o[room].u ? 1 : 0, m: (mute === 1 || mute > now) ? mute : 0 };
    });
    return out;
}
// Pin a chat / mark it as unread / mute it (or take the mark away): { raum, p?, u? } with true / false, m: 0 = sound on,
// 1 = muted for ever, a time in ms = muted until then
function setRoomMark(e, body) {
    const u = authUser(e);
    const room = String((body && body.room) || "");
    if (!canSeeRoom(u, room)) throw new Error("Unknown chat.");
    let rec = marksRec(u.id);
    if (!rec) {
        rec = new Record($app.findCollectionByNameOrId(MARKS));
        rec.set("profile", u.id);
        rec.set("family", u.getString("family"));
    }
    const o = parseObj(rec.getString("data"));
    const cur = o[room] || {};
    if (body && typeof body.p === "boolean") cur.p = body.p ? 1 : 0;
    if (body && typeof body.u === "boolean") cur.u = body.u ? 1 : 0;
    if (body && body.m !== undefined) {
        const m = Number(body.m);
        if (m === 0 || m === 1) cur.m = m;
        else if (isFinite(m) && m > Date.now() && m < Date.now() + MUTE_MAX_MS) cur.m = Math.round(m);
        else throw new Error("Invalid value.");
    }
    if (!cur.p && !cur.u && !cur.m) delete o[room]; else o[room] = { p: cur.p ? 1 : 0, u: cur.u ? 1 : 0, m: cur.m ? cur.m : 0 };
    if (Object.keys(o).length > MAX_MARKS) throw new Error("Too many marks.");
    rec.set("data", JSON.stringify(o));
    $app.save(rec);
    return { ok: true, marks: marksOf(u) };
}
function picRec(familyId, room) {
    try { return $app.findFirstRecordByFilter(PICS, "family = {:f} && room = {:r}", { f: familyId, r: String(room) }); } catch (err) { return null; }
}
// Version (time of the last change) of every picture this profile can see: the app only loads a picture again when it changed
function pictureVersions(u) {
    const out = {};
    const seen = {};
    let recs = [];
    try { recs = $app.findRecordsByFilter(PICS, "family = {:f}", "", 0, 0, { f: u.getString("family") }); } catch (err) { recs = []; }
    recs.forEach(r => { const room = r.getString("room"); if (canSeeRoom(u, room, seen)) out[room] = Number(r.get("time") || 0); });
    return out;
}
function getPicture(e, query) {
    const u = authUser(e);
    const room = String((query && query.room) || "");
    if (!canSeeRoom(u, room)) throw new Error("Unknown chat.");
    const rec = picRec(u.getString("family"), room);
    return { image: rec ? rec.getString("image") : "", time: rec ? Number(rec.get("time") || 0) : 0 };
}
// Picture of the family chat: only admins of the family. Picture of a group: its creator and admins. bild = null removes it.
function savePicture(e, body) {
    const u = authUser(e);
    const fam = u.getString("family");
    const room = String((body && body.room) || "");
    if (room === FAMILY_ROOM) {
        if (!isAdmin(u)) throw new Error("Admins only.");
    } else {
        const g = GR_RE.exec(room);
        const grp = g ? groupRec(g[1]) : null;
        if (!grp || grp.getString("family") !== fam || groupIds(grp).indexOf(u.id) < 0) throw new Error("Unknown chat.");
        if (grp.getString("creator") !== u.id && !isAdmin(u)) throw new Error("Only the creator or an admin may change the picture.");
    }
    const image = body ? body.image : null;
    let rec = picRec(fam, room);
    if (image === null || image === undefined || image === "") {
        if (rec) { try { $app.delete(rec); } catch (err) { /* ignore */ } }
        return { ok: true, time: 0 };
    }
    if (typeof image !== "string" || image.length > MAX_PIC || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(image)) throw new Error("Invalid picture.");
    if (!rec) {
        rec = new Record($app.findCollectionByNameOrId(PICS));
        rec.set("family", fam);
        rec.set("room", room);
    }
    const now = Date.now();
    rec.set("image", image);
    rec.set("time", now);
    $app.save(rec);
    return { ok: true, time: now };
}

// Every night: delete what the families asked to be deleted, plus uploads that were never sent
function cleanup() {
    if (!ensureSchema()) return;
    const now = Date.now();
    let msgs = 0, files = 0;
    try {
        $app.findRecordsByFilter(FAM, "text_days > 0 || media_days > 0", "", 500, 0, {}).forEach(f => {
            const fam = f.getString("family");
            const textDays = Number(f.get("text_days") || 0), mediaDays = Number(f.get("media_days") || 0);
            if (textDays > 0) {
                $app.findRecordsByFilter(MSGS, "family = {:f} && time < {:z}", "time", 500, 0, { f: fam, z: now - textDays * 86400000 }).forEach(m => {
                    dropFiles(m.id);
                    try { $app.delete(m); msgs++; } catch (err) { /* next */ }
                });
            }
            if (mediaDays > 0) {
                $app.findRecordsByFilter(FILES, "family = {:f} && time < {:z}", "time", 500, 0, { f: fam, z: now - mediaDays * 86400000 }).forEach(r => {
                    try { $app.delete(r); files++; } catch (err) { /* next */ }
                });
            }
        });
    } catch (err) { console.log("[Chat] Clean-up: " + err.message); }
    try {
        $app.findRecordsByFilter(FILES, "message = '' && time < {:z}", "time", 500, 0, { z: now - ORPHAN_MS }).forEach(r => { try { $app.delete(r); files++; } catch (err) { /* next */ } });
    } catch (err) { /* none */ }
    if (msgs || files) console.log("[Chat] Cleaned up: " + msgs + " messages, " + files + " files.");
}
