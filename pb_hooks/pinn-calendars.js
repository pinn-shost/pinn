// pb_hooks/pinn-calendars.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Calendars per profile (Settings → Calendar → Add calendar)
//
// - Every profile of a family (except guests) signs in with THEIR iCloud or Google account and
//   ticks the calendars from it in two columns:
//     geteilt = false  "For me" - only this profile sees the calendar and its events
//     geteilt = true   "Family" - all profiles of the family (also guests) see and use it; the
//                      others only see a note in the settings with a masked
//                      account (e.g. m**l@g***l.com)
//     shared = false + members  "Selected" (since 2.1.0) - only the owner and the chosen profiles see and use it; only the
//                      owner changes the calendar and the choice, admins who are not chosen do not see it
//   (saveSelection). Calendars without an account (events only on the pinn. server) still exist.
//   The former family calendars from iCloud/Google (calendar-sync.js) keep running unchanged.
// - "View only" (view_only, since 2.3.0): the owner locks a calendar against changes by hand. Everybody still sees it, but the
//   app does not offer it and the event routes refuse to create, change, move or delete events in it (assertEditable).
//   createEvent/deleteEvent themselves are not locked: add-ons (e.g. "shifts") and automatic functions of the server keep
//   writing. An add-on that writes from the app (calAddonEventSave) is let through for its own events only.
//   Not the same as read_only, which comes from Google/CalDAV and means that nobody can write there.
// - The events live on this server. In the app the calendars are called "pinn:<id>" (X-PINN-CALNAME),
//   their events "pinn-termin:<id>" (X-PINN-HREF).
// - Calendars from the profile's PERSONAL iCloud or Google account or own CalDAV server are linked
//   (quelle = "apple" | "google" | "caldav", accounts: pinn-calendar-accounts.js; CalDAV since 1.182.0, pinn-caldav.js).
//   Then iCloud/Google is the storage location: creating, changing and deleting go directly there, and every
//   15 minutes (or on "Refresh now" and when the app is opened) syncLinkedCalendar() fetches the state from there and
//   mirrors it into "kalender_termine" (field extern = address of the resource at iCloud/Google). This way
//   the calendar file, offline display, moving and push work for these events exactly as for
//   all other own calendars. "Remove" or unticking only deletes the link in pinn.,
//   never the calendar in iCloud/Google. Events in family calendars of an account are created by pinn. via the
//   owner's account.
// - GET /api/pinn/calendar (users.pb.js) appends to the family's calendar file the events
//   that the signed-in profile may see, and before them one line per calendar
//   X-PINN-KALENDER:{"id","name","color","shared","mine","from","allowed"} (English keys since 2.0.0) - so the list arrives with
//   the same request and is also available offline (cached calendar file).
// - Creating/changing/deleting/raw text of events run via the known routes
//   (create_/update_/delete_calendar_event.pb.js, get_calendar_event_raw.pb.js), which branch here for "pinn:"
//   calendars or "pinn-termin:" addresses. Moving between iCloud/Google and
//   own calendars works in both directions.
// - Push (pinn-push.js) reads all events of the family via icsAllForFamily(); private ones carry
//   X-PINN-OWNER and only go to their profile. Calendars for selected people also carry X-PINN-MEMBERS (the other
//   profiles, comma separated); a reader that only knows X-PINN-OWNER keeps such events to the owner.
//
// Collections (locked, only via the routes):
//   kalender_eigene:  familie, besitzer (profile ID), name, farbe, geteilt,
//                     quelle ("" | "apple" | "google" | "caldav"), extern (calendar address), extern_name, nur_lesen,
//                     view_only (since 2.3.0)
//   kalender_termine: familie, kalender (ID from kalender_eigene), uid, ics (VEVENT blocks only),
//                     extern (address of the event resource at iCloud/Google, only for linked calendars)

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL_CAL = "calendars";
const COL_TER = "calendar_events";
const CAL_PREFIX = "pinn:";
const HREF_PREFIX = "pinn-termin:";
const ID_RE = /^[a-z0-9]{15}$/;
const MAX_ICS = 60000;
const LINKED = ["apple", "google", "caldav"];
const LINKED_FILTER = "(source = 'apple' || source = 'google' || source = 'caldav')";
const COLORS = ["#2F4B41", "#3E7CA6", "#7A5C8E", "#B85C5C", "#B9842E", "#5C8A3E", "#2A9D8F", "#C0567A", "#D9822B", "#546E7A"];

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function userLib() {
    return require(`${__hooks}/pinn-users.js`);
}
function cleanText(v, max) {
    return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 60);
}
function cleanColor(v) {
    const s = String(v || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : "";
}
function userIdOf(e) {
    try { return e.auth ? String(e.auth.id || "") : ""; } catch (err) { return ""; }
}
function isPinnCalName(name) {
    const s = String(name || "");
    return s.indexOf(CAL_PREFIX) === 0 && ID_RE.test(s.slice(CAL_PREFIX.length));
}
function isPinnHref(href) {
    const s = String(href || "");
    return s.indexOf(HREF_PREFIX) === 0 && ID_RE.test(s.slice(HREF_PREFIX.length));
}
function accountsLib() {
    return require(`${__hooks}/pinn-calendar-accounts.js`);
}
function cs() {
    return require(`${__hooks}/calendar-sync.js`);
}
function isLinked(cal) {
    const q = cal ? cal.getString("source") : "";
    return LINKED.indexOf(q) !== -1;
}
function hrefPath(url) {
    return String(url || "").replace(/^https?:\/\/[^\/]+/i, "");
}
function syncErrKey(calId) { return "pinnCalSyncErr:" + calId; }
function setSyncError(calId, msg) { try { $app.store().set(syncErrKey(calId), String(msg || "")); } catch (e) { /* ignore */ } }
function clearSyncError(calId) { try { $app.store().remove(syncErrKey(calId)); } catch (e) { /* ignore */ } }
function getSyncError(calId) { try { const v = $app.store().get(syncErrKey(calId)); return v ? String(v) : ""; } catch (e) { return ""; } }
function nameOfUser(id) {
    if (!id) return "";
    try { return $app.findRecordById("profiles", id).getString("username"); } catch (e) { return ""; }
}

// ---------------------------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (!findCol(COL_CAL)) {
        try {
            $app.save(new Collection({
                type: "base",
                name: COL_CAL,
                fields: [
                    { name: "family", type: "text", max: 40, required: true },
                    { name: "owner", type: "text", max: 40, required: true },
                    { name: "name", type: "text", max: 80 },
                    { name: "color", type: "text", max: 20 },
                    { name: "shared", type: "bool" },
                    { name: "members", type: "text", max: 2000 },
                    { name: "source", type: "text", max: 10 },
                    { name: "external", type: "text", max: 1000 },
                    { name: "external_name", type: "text", max: 200 },
                    { name: "read_only", type: "bool" },
                    { name: "view_only", type: "bool" },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ],
                indexes: [
                    "CREATE INDEX `idx_calendars_family` ON `" + COL_CAL + "` (`family`)",
                    "CREATE INDEX `idx_calendars_owner` ON `" + COL_CAL + "` (`owner`)",
                ],
                listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
            }));
            console.log("[Calendars] Collection \"" + COL_CAL + "\" created.");
        } catch (err) {
            console.log("[Calendars] Could not create collection \"" + COL_CAL + "\": " + err.message);
        }
    }
    if (!findCol(COL_TER)) {
        try {
            $app.save(new Collection({
                type: "base",
                name: COL_TER,
                fields: [
                    { name: "family", type: "text", max: 40, required: true },
                    { name: "calendar", type: "text", max: 40, required: true },
                    { name: "uid", type: "text", max: 200 },
                    { name: "ics", type: "text", max: MAX_ICS },
                    { name: "external", type: "text", max: 1000 },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ],
                indexes: [
                    "CREATE INDEX `idx_calendar_events_family` ON `" + COL_TER + "` (`family`)",
                    "CREATE INDEX `idx_calendar_events_calendar` ON `" + COL_TER + "` (`calendar`)",
                    "CREATE INDEX `idx_calendar_events_uid` ON `" + COL_TER + "` (`uid`)",
                ],
                listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
            }));
            console.log("[Calendars] Collection \"" + COL_TER + "\" created.");
        } catch (err) {
            console.log("[Calendars] Could not create collection \"" + COL_TER + "\": " + err.message);
        }
    }
    // Add fields for linked calendars (iCloud/Google) to existing collections
    addFields(COL_CAL, [
        { name: "source", type: "text", max: 10 },
        { name: "external", type: "text", max: 1000 },
        { name: "external_name", type: "text", max: 200 },
        { name: "read_only", type: "bool" },
        { name: "members", type: "text", max: 2000 },
        { name: "view_only", type: "bool" },
    ]);
    addFields(COL_TER, [{ name: "external", type: "text", max: 1000 }]);
    try { accountsLib().setup(); } catch (err) { console.log("[Calendars] Collection for personal accounts could not be created: " + err.message); }
}
function addFields(colName, defs) {
    const col = findCol(colName);
    if (!col) return;
    const lib = userLib();
    let changed = false;
    defs.forEach(def => {
        if (lib.hasField(col, def.name)) return;
        try { col.fields.add(lib.makeField(def)); changed = true; } catch (err) { console.log("[Calendars] Field \"" + def.name + "\" could not be created: " + err.message); }
    });
    if (!changed) return;
    try {
        $app.save(col);
        console.log("[Calendars] Fields added to \"" + colName + "\".");
    } catch (err) {
        console.log("[Calendars] Fields in \"" + colName + "\" could not be saved: " + err.message);
    }
}
function ready() {
    return !!(findCol(COL_CAL) && findCol(COL_TER));
}

// ---------------------------------------------------------------------------------------------
// Calendars: visibility and permissions
// ---------------------------------------------------------------------------------------------
function calRecord(id) {
    if (!ID_RE.test(String(id || ""))) return null;
    try { return $app.findRecordById(COL_CAL, String(id)); } catch (e) { return null; }
}
// Chosen profiles of a calendar for selected people, stored as "|<id>|<id>|" ([] = family or private calendar)
function membersOf(rec) {
    if (!rec || rec.getBool("shared")) return [];
    return rec.getString("members").split("|").filter(id => ID_RE.test(id));
}
function setMembers(rec, ids) { rec.set("members", ids && ids.length ? "|" + ids.join("|") + "|" : ""); }
// Only profiles of the same family, without the owner and without duplicates
function cleanMembers(raw, familyId, ownerId) {
    const out = [];
    (Array.isArray(raw) ? raw.slice(0, 60) : []).forEach(x => {
        const id = String(x || "");
        if (!ID_RE.test(id) || id === ownerId || out.indexOf(id) !== -1) return;
        let p = null;
        try { p = $app.findRecordById("profiles", id); } catch (e) { p = null; }
        if (p && p.getString("family") === familyId) out.push(id);
    });
    return out;
}
// Who may know about an event of this calendar: { isPrivate, audience } - audience = null (whole family) or profile IDs
function reachOf(cal) {
    if (cal.getBool("shared")) return { isPrivate: false, audience: null };
    const ids = membersOf(cal);
    return { isPrivate: !ids.length, audience: [cal.getString("owner")].concat(ids) };
}
function canSee(rec, familyId, userId) {
    if (!rec || !familyId || rec.getString("family") !== familyId) return false;
    if (rec.getBool("shared")) return true;
    return !!userId && (rec.getString("owner") === userId || membersOf(rec).indexOf(userId) !== -1);
}
// Change/delete: always the owner; for shared calendars additionally the admins of the family
function canManage(e, rec) {
    const lib = userLib();
    const familyId = lib.familyOf(e);
    if (!rec || !familyId || lib.isGuest(e) || rec.getString("family") !== familyId) return false;
    if (rec.getString("owner") === userIdOf(e)) return true;
    return rec.getBool("shared") && lib.isAdmin(e);
}
// "View only" is switched by the owner alone. If the owner's profile no longer exists (shared calendars stay with the family),
// the admins of the family can do it – otherwise nobody could ever unlock the calendar again.
function canSwitchViewOnly(rec, userId, isAdmin, isGuest) {
    if (!rec || !userId || isGuest) return false;
    const owner = rec.getString("owner");
    if (owner === userId) return true;
    if (!isAdmin || !rec.getBool("shared")) return false;
    try { return !$app.findRecordById("profiles", owner); } catch (e) { return true; }
}
function visibleCalendars(familyId, userId) {
    if (!familyId || !ready()) return [];
    try {
        return $app.findRecordsByFilter(COL_CAL, "family = {:f} && (shared = true || owner = {:u} || members ~ {:m})", "created", 0, 0,
            { f: String(familyId), u: String(userId || "-"), m: "|" + String(userId || "-") + "|" });
    } catch (e) { return []; }
}
function calJson(rec, userId, isAdmin, isGuest, names) {
    const owner = rec.getString("owner");
    const mine = !!userId && owner === userId;
    let from = "";
    if (!mine) {
        if (!(owner in names)) names[owner] = nameOfUser(owner);
        from = names[owner];
    }
    const linked = isLinked(rec);
    let account = "";
    if (linked) {
        const key = "k:" + owner + ":" + rec.getString("source");
        if (!(key in names)) {
            let raw = "";
            try { raw = accountsLib().accountName(owner, rec.getString("source")); } catch (err) { raw = ""; }
            names[key] = raw;
        }
        account = mine ? names[key] : accountsLib().maskAccount(names[key]);
    }
    return {
        id: rec.id,
        name: rec.getString("name") || "Kalender",
        color: rec.getString("color") || COLORS[0],
        shared: rec.getBool("shared"),
        members: membersOf(rec),
        mine: mine,
        from: from,
        allowed: !isGuest && (mine || (rec.getBool("shared") && isAdmin)),
        source: linked ? rec.getString("source") : "",
        externalName: linked ? rec.getString("external_name") : "",
        readOnly: linked && rec.getBool("read_only"),
        viewOnly: rec.getBool("view_only"),
        viewOnlySwitch: canSwitchViewOnly(rec, userId, isAdmin, isGuest),
        account: account,
        error: (linked && mine) ? getSyncError(rec.id) : "",
    };
}
function listFor(e) {
    const lib = userLib();
    const familyId = lib.familyOf(e);
    const userId = userIdOf(e);
    const isAdmin = lib.isAdmin(e), isGuest = lib.isGuest(e);
    const names = {};
    return visibleCalendars(familyId, userId).map(r => calJson(r, userId, isAdmin, isGuest, names));
}

// Find a calendar in the personal account (via its address)
function findExternCal(acc, href) {
    const want = cs().normUrl(href);
    return (acc.calendars || []).find(c => cs().normUrl(c.href) === want) || null;
}

// Take over "For me" / "Family" / "Selected" from { shared, members }. Without members (an app window of a version before
// 2.1.0) the chosen people stay as they are.
function applyVisibility(rec, familyId, shared, members, mustChoose) {
    rec.set("shared", !!shared);
    if (shared) { setMembers(rec, []); return; }
    if (!Array.isArray(members)) return;
    const ids = cleanMembers(members, familyId, rec.getString("owner"));
    if (!ids.length && (mustChoose || members.length)) throw new Error(srvMsg("srv.calChoosePeople"));
    setMembers(rec, ids);
}

// Create or change a calendar: { id?, name, color, shared?, members?, viewOnly?, source?, external? }
// viewOnly (since 2.3.0) only counts from the owner; if it is not sent along, it stays as it is.
// quelle/extern only when creating: links the new calendar with a calendar from the personal
// iCloud (quelle "apple") or Google account (quelle "google"). When changing, "geteilt" stays as it is if it is
// not sent along.
function saveCalendar(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const lib = userLib();
    const familyId = lib.familyOf(e);
    const userId = userIdOf(e);
    if (!familyId || !userId) throw new Error(srvMsg("srv.calOwnFamilyOnly"));
    if (lib.isGuest(e)) throw new Error(srvMsg("srv.guestsNoCalendars"));
    ensureSchema();
    if (!ready()) throw new Error(srvMsg("srv.calCollectionsFailed"));
    const name = cleanText(body.name, 60);
    if (!name) throw new Error(srvMsg("srv.enterCalendarName"));
    const color = cleanColor(body.color) || COLORS[0];
    let rec;
    let newLinked = false;
    if (body.id) {
        rec = calRecord(body.id);
        if (!rec || !canSee(rec, familyId, userId)) throw new Error(srvMsg("srv.calNotFound"));
        if (!canManage(e, rec)) throw new Error(srvMsg("srv.calOwnerChange"));
        // Only the owner decides whether a calendar is "For me", "Family" or for selected people
        if (rec.getString("owner") === userId && typeof body.shared === "boolean") applyVisibility(rec, familyId, body.shared, body.members);
    } else {
        rec = new Record(findCol(COL_CAL));
        rec.set("family", familyId);
        rec.set("owner", userId);
        const source = String(body.source || "");
        if (LINKED.indexOf(source) !== -1) {
            const accounts = accountsLib();
            if (!accounts.hasCalendars(userId, source)) throw new Error(srvMsg("srv.connectAccountFirst", { provider: accounts.label(source) }));
            const href = String(body.external || "").trim();
            if (!href || href.length > 1000) throw new Error(srvMsg("srv.chooseCalendarFrom", { provider: accounts.label(source) }));
            const acc = accounts.account(userId, source, true);
            const ext = findExternCal(acc, href);
            if (!ext) throw new Error(srvMsg("srv.calNotInAccount", { provider: accounts.label(source) }));
            const dup = findLinked(userId, source, ext.href);
            if (dup) throw new Error(srvMsg("srv.calAlreadyLinked", { name: dup.getString("name") || "–" }));
            rec.set("source", source);
            rec.set("external", String(ext.href));
            rec.set("external_name", cleanText(accounts.displayName(acc, ext.name), 200));
            rec.set("read_only", source !== "apple" && ext.writable === false);
            newLinked = true;
        }
        applyVisibility(rec, familyId, body.shared, body.members);
    }
    if (typeof body.viewOnly === "boolean" && canSwitchViewOnly(rec, userId, lib.isAdmin(e), false)) rec.set("view_only", body.viewOnly);
    rec.set("name", name);
    rec.set("color", color);
    $app.save(rec);
    let notice = "";
    if (newLinked) {
        // Fetch events right away so that the calendar is not empty until the next sync
        try {
            const n = syncLinkedCalendar(rec);
            notice = srvMsg("srv.eventsTakenOver", { n: n, provider: accountsLib().label(rec.getString("source")) });
        } catch (err) {
            notice = srvMsg("srv.linkedNotLoaded", { error: err.message });
        }
    }
    return { calendars: listFor(e), id: rec.id, hint: notice };
}
function findLinked(userId, source, href) {
    let recs = [];
    try { recs = $app.findRecordsByFilter(COL_CAL, "owner = {:u} && source = {:q}", "", 0, 0, { u: String(userId), q: String(source) }); } catch (e) { recs = []; }
    const want = cs().normUrl(href);
    return recs.find(r => cs().normUrl(r.getString("external")) === want) || null;
}

// Take over the selection from an account (ticks "For me" / "Family"):
//   { kind: "apple"|"google"|"caldav", selection: [{ href, target: "me" | "family" | "selected" | "", members? }] }
//   members = profile IDs, only for "selected" (since 2.1.0)
// (the former keys art / auswahl / ziel and the former values "ich" / "familie" are understood as well)
// Newly ticked -> link the calendar (name from the account, free colour) and fetch events right away;
// column changed -> only switch "geteilt"; tick removed -> remove the link in pinn. (everything
// in the account stays). Calendars that do not appear in the selection stay unchanged.
function saveSelection(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const p = requireOwnProfile(e);
    ensureSchema();
    if (!ready()) throw new Error(srvMsg("srv.calCollectionsFailed"));
    const kind = String(body.kind || "");
    const accounts = accountsLib();
    if (!accounts.validKind(kind)) throw new Error(srvMsg("srv.unknownAccountKind"));
    if (!accounts.hasCalendars(p.userId, kind)) throw new Error(srvMsg("srv.connectAccountFirst", { provider: accounts.label(kind) }));
    const selection = Array.isArray(body.selection) ? body.selection.slice(0, 200) : [];
    const acc = accounts.account(p.userId, kind, true);
    const col = findCol(COL_CAL);
    let mine = [];
    try { mine = $app.findRecordsByFilter(COL_CAL, "family = {:f}", "", 0, 0, { f: p.familyId }); } catch (err) { mine = []; }
    const usedColors = mine.map(r => String(r.getString("color") || "").toUpperCase());
    const isNew = [];
    let added = 0, changed = 0, removed = 0;
    // Check the chosen people first, so that nothing is half applied
    selection.forEach(item => {
        if (item && item.target === "selected" && !cleanMembers(item.members, p.familyId, p.userId).length) throw new Error(srvMsg("srv.calChoosePeople"));
    });
    selection.forEach(item => {
        if (!item || typeof item !== "object") return;
        const href = String(item.href || "").trim();
        if (!href || href.length > 1000) return;
        const want = item.target !== undefined ? item.target : item.ziel;   // "target" since 2.0.0, "ziel" before
        const target = require(`${__hooks}/pinn-vocab.js`).value("calendarTarget", String(want || ""));
        const rec = findLinked(p.userId, kind, href);
        if (target !== "me" && target !== "family" && target !== "selected") {
            if (rec) { try { removeCalendarWithEvents(rec); removed++; } catch (err) { /* next time */ } }
            return;
        }
        const shared = target === "family";
        const members = target === "selected" ? item.members : [];
        if (rec) {
            const before = rec.getBool("shared") + rec.getString("members");
            applyVisibility(rec, p.familyId, shared, members);
            if (rec.getBool("shared") + rec.getString("members") !== before) { $app.save(rec); changed++; }
            return;
        }
        const ext = findExternCal(acc, href);
        if (!ext) return; // not (any more) in the account
        const color = COLORS.find(c => usedColors.indexOf(c.toUpperCase()) === -1) || COLORS[(mine.length + added) % COLORS.length];
        usedColors.push(color.toUpperCase());
        const extName = cleanText(accounts.displayName(acc, ext.name), 200);
        const r = new Record(col);
        r.set("family", p.familyId);
        r.set("owner", p.userId);
        r.set("name", cleanText(extName, 60) || "Kalender");
        r.set("color", color);
        applyVisibility(r, p.familyId, shared, members);
        r.set("source", kind);
        r.set("external", String(ext.href));
        r.set("external_name", extName);
        r.set("read_only", kind !== "apple" && ext.writable === false);
        $app.save(r);
        isNew.push(r);
        added++;
    });
    // Fetch the events of the new calendars right away so that they are not empty until the next sync
    let events = 0;
    const error = [];
    isNew.forEach(r => {
        try { events += syncLinkedCalendar(r); } catch (err) { error.push(srvMsg("srv.calNotLoaded", { name: r.getString("name") || "–", error: err.message })); }
    });
    // one message per line – the app translates each line on its own
    const parts = [];
    if (added) parts.push(srvMsg("srv.calsAdded", { n: added }));
    if (added && events) parts.push(srvMsg("srv.eventsLoaded", { n: events }));
    if (changed) parts.push(srvMsg("srv.calsSwitched", { n: changed }));
    if (removed) parts.push(srvMsg("srv.calsRemoved", { n: removed }));
    if (!parts.length) parts.push(srvMsg("srv.noChanges"));
    const notice = parts.concat(error).join("\n");
    return { calendars: listFor(e), hint: notice };
}

// Delete a calendar with all its events. For linked calendars only the link in pinn. -
// the calendar and its events in iCloud/Google stay untouched.
function deleteCalendar(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const lib = userLib();
    const familyId = lib.familyOf(e);
    const rec = calRecord(body && body.id);
    if (!rec || !canSee(rec, familyId, userIdOf(e))) throw new Error(srvMsg("srv.calNotFound"));
    if (!canManage(e, rec)) throw new Error(srvMsg("srv.calOwnerDelete"));
    removeCalendarWithEvents(rec);
    return { calendars: listFor(e) };
}
function removeCalendarWithEvents(rec) {
    let terms = [];
    try { terms = $app.findRecordsByFilter(COL_TER, "calendar = {:k}", "", 0, 0, { k: rec.id }); } catch (e) { terms = []; }
    terms.forEach(t => { try { $app.delete(t); } catch (e) { /* next time */ } });
    clearSyncError(rec.id);
    forgetStoreTag(rec.id);
    [syncBusyKey(rec.id), syncAtKey(rec.id)].forEach(k => { try { $app.store().remove(k); } catch (e) { /* ignore */ } });
    $app.delete(rec);
}

// Clean up: profile deleted -> its private calendars (shared ones stay with the family) and
// its personal accounts
function cleanupUser(userId) {
    if (!userId) return;
    if (ready()) {
        let recs = [];
        // private calendars and all linked to an account of the profile (the account goes with it)
        try { recs = $app.findRecordsByFilter(COL_CAL, "owner = {:u} && (shared = false || source = 'apple' || source = 'google' || source = 'caldav')", "", 0, 0, { u: String(userId) }); } catch (e) { recs = []; }
        recs.forEach(r => {
            try {
                // A calendar on this server that was shared with selected people lives on: the first of them becomes the owner
                const ids = isLinked(r) ? [] : cleanMembers(membersOf(r), r.getString("family"), String(userId));
                if (ids.length) { r.set("owner", ids[0]); setMembers(r, ids.slice(1)); $app.save(r); return; }
                removeCalendarWithEvents(r);
            } catch (e) { /* ignore */ }
        });
        // … and the profile leaves the calendars other people shared with it
        try { recs = $app.findRecordsByFilter(COL_CAL, "members ~ {:m}", "", 0, 0, { m: "|" + String(userId) + "|" }); } catch (e) { recs = []; }
        recs.forEach(r => { try { setMembers(r, membersOf(r).filter(id => id !== String(userId))); $app.save(r); } catch (e) { /* ignore */ } });
    }
    try { accountsLib().removeAll(userId); } catch (e) { /* already deleted with the profile */ }
}
// Family deleted -> everything of this family
function cleanupFamily(familyId) {
    if (!familyId || !ready()) return;
    [COL_TER, COL_CAL].forEach(col => {
        let recs = [];
        try { recs = $app.findRecordsByFilter(col, "family = {:f}", "", 0, 0, { f: String(familyId) }); } catch (e) { recs = []; }
        recs.forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } });
    });
}

// ---------------------------------------------------------------------------------------------
// Personal accounts (iCloud/Google) - routes of the settings
// ---------------------------------------------------------------------------------------------
function requireOwnProfile(e) {
    const lib = userLib();
    const familyId = lib.familyOf(e);
    const userId = userIdOf(e);
    if (!familyId || !userId) throw new Error(srvMsg("srv.calOwnFamilyOnly"));
    if (lib.isGuest(e)) throw new Error(srvMsg("srv.guestsNoAccounts"));
    return { familyId: familyId, userId: userId };
}
function accountStatus(e, origin) {
    const p = requireOwnProfile(e);
    const st = accountsLib().status(p.userId, origin);
    // Admins may store the Google access (OAuth client) in the app - only if it is not in the .env
    st.google.einrichtbar = st.google.client !== "env" && userLib().isAdmin(e);
    // Service account that still waits: linked calendars that are not shared with it yet
    st.google.service.missing = st.google.service.connected && !st.google.service.active ? serviceMissing(p.userId) : [];
    return st;
}
// ----- Google service account (since 2.7.0) -----
// Names of the calendars linked through the Google sign-in that the service account cannot change yet. Until the list is empty
// the sign-in keeps running, so that nothing disappears while somebody is still sharing calendars.
function serviceMissing(userId) {
    const linked = linkedOf(userId, "google");
    if (!linked.length) return [];
    let acc = null;
    try { acc = accountsLib().serviceAccount(userId); } catch (err) { acc = { calendars: [] }; }
    return linked.filter(r => {
        const c = findExternCal(acc, r.getString("external"));
        return !c || (c.writable === false && !r.getBool("read_only"));
    }).map(r => r.getString("external_name") || r.getString("name"));
}
function linkedOf(userId, kind) {
    if (!ready()) return [];
    try { return $app.findRecordsByFilter(COL_CAL, "owner = {:u} && source = {:q}", "", 0, 0, { u: String(userId), q: kind }); } catch (err) { return []; }
}
// Switch over as soon as every linked calendar is there (without a sign-in there is nothing to wait for)
function serviceSwitch(userId) {
    const accounts = accountsLib();
    if (accounts.serviceActive(userId)) return;
    if (accounts.isConnected(userId, "google") && serviceMissing(userId).length) return;
    accounts.setServiceActive(userId, true);
    try { syncLinkedForUser(userId, "google"); } catch (err) { /* next sync */ }
}
function serviceAnswer(e, body, hint) {
    let external = [];
    try { external = accountCalendars(e, { kind: "google" }).external; } catch (err) { external = []; }
    return { accounts: accountStatus(e, body.origin), external: external, hint: hint || "" };
}
// { file: text of the key file }
function connectService(e, body) {
    const p = requireOwnProfile(e);
    ensureSchema();
    accountsLib().saveService(p.userId, body.file);
    serviceSwitch(p.userId);
    return serviceAnswer(e, body);
}
// { address: address of a shared calendar }
function addServiceCalendar(e, body) {
    const p = requireOwnProfile(e);
    const warning = accountsLib().addServiceCalendar(p.userId, body.address);
    serviceSwitch(p.userId);
    return serviceAnswer(e, body, warning);
}
// Remove the service account: with a Google sign-in the calendars go on through it, otherwise they leave pinn.
function disconnectService(e, body) {
    const p = requireOwnProfile(e);
    const accounts = accountsLib();
    if (!accounts.isConnected(p.userId, "google")) linkedOf(p.userId, "google").forEach(r => { try { removeCalendarWithEvents(r); } catch (err) { /* ignore */ } });
    accounts.remove(p.userId, accounts.SERVICE);
    console.log("[Calendar accounts] Google service account of profile " + p.userId + " removed.");
    return { accounts: accountStatus(e, body.origin), calendars: listFor(e) };
}
// Store Google's OAuth client in the app (admins; only if it is not in the .env)
function saveGoogleClient(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const lib = userLib();
    if (!lib.isAdmin(e)) throw new Error(srvMsg("srv.googleClientAdminOnly"));
    require(`${__hooks}/pinn-google.js`).saveClient(body.clientId, body.clientSecret);
    let accounts = null;
    try { accounts = accountStatus(e, body.origin); } catch (err) { accounts = null; }
    return { accounts: accounts };
}
function connectApple(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const p = requireOwnProfile(e);
    const accounts = accountsLib();
    accounts.saveApple(p.userId, body.appleId, body.appPassword);
    // Sync already linked iCloud calendars again right away (e.g. after a new password)
    try { syncLinkedForUser(p.userId, "apple"); } catch (err) { /* next sync */ }
    let external = [];
    try { external = accountCalendars(e, { kind: "apple" }).external; } catch (err) { external = []; }
    return { accounts: accountStatus(e, body.origin), external: external };
}
// Own CalDAV server: { server, benutzer, passwort } (checked at the server beforehand)
function connectCaldav(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const p = requireOwnProfile(e);
    const accounts = accountsLib();
    accounts.saveCaldav(p.userId, body.server, body.user, body.password);
    try { syncLinkedForUser(p.userId, "caldav"); } catch (err) { /* next sync */ }
    let external = [];
    try { external = accountCalendars(e, { kind: "caldav" }).external; } catch (err) { external = []; }
    return { accounts: accountStatus(e, body.origin), external: external };
}
function accountCalendars(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const p = requireOwnProfile(e);
    const kind = String(body.kind || "");
    const accounts = accountsLib();
    if (!accounts.validKind(kind)) throw new Error(srvMsg("srv.unknownAccountKind"));
    // Per calendar: current selection ("me" / "family" / "") from the profile's linked calendars; a former route address
    // gets the former values "ich" / "familie"
    let linked = [];
    try { linked = $app.findRecordsByFilter(COL_CAL, "owner = {:u} && source = {:q}", "", 0, 0, { u: p.userId, q: kind }); } catch (err) { linked = []; }
    const byHref = {};
    linked.forEach(r => { byHref[cs().normUrl(r.getString("external"))] = r; });
    const V = require(`${__hooks}/pinn-vocab.js`);
    const old = !!(e && require(`${__hooks}/pinn-routes.js`).former(e));
    const external = accounts.listCalendars(p.userId, kind).map(c => {
        const r = byHref[cs().normUrl(c.href)];
        const people = r ? membersOf(r) : [];
        const target = r ? (r.getBool("shared") ? "family" : people.length ? "selected" : "me") : "";
        return Object.assign({}, c, { target: old && target ? V.former("calendarTarget", target) : target, members: people, id: r ? r.id : "" });
    });
    return { external: external };
}
function startGoogle(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const p = requireOwnProfile(e);
    return { url: require(`${__hooks}/pinn-google.js`).startPersonalAuth(p.familyId, p.userId, body.origin, { contacts: body.contacts === "write" ? "write" : body.contacts === true }) };
}
// Disconnect an account: linked calendars of this account disappear from pinn. (they stay in iCloud/Google)
function disconnect(e, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const p = requireOwnProfile(e);
    const kind = String(body.kind || "");
    const accounts = accountsLib();
    if (!accounts.validKind(kind)) throw new Error(srvMsg("srv.unknownAccountKind"));
    // Google: calendars that come through the service account stay
    if (ready() && !(kind === "google" && accounts.serviceActive(p.userId))) {
        let recs = [];
        try { recs = $app.findRecordsByFilter(COL_CAL, "owner = {:u} && source = {:q}", "", 0, 0, { u: p.userId, q: kind }); } catch (err) { recs = []; }
        recs.forEach(r => { try { removeCalendarWithEvents(r); } catch (err) { /* ignore */ } });
    }
    accounts.remove(p.userId, kind);
    console.log("[Calendar accounts] " + accounts.label(kind) + " account of profile " + p.userId + " disconnected.");
    return { accounts: accountStatus(e, body.origin), calendars: listFor(e) };
}

// ---------------------------------------------------------------------------------------------
// Sync of linked calendars (iCloud/Google -> mirror in kalender_termine)
// ---------------------------------------------------------------------------------------------
function linkedAccount(cal) {
    return accountsLib().account(cal.getString("owner"), cal.getString("source"));
}
function linkedTarget(cal) {
    const acc = linkedAccount(cal);
    const c = findExternCal(acc, cal.getString("external"));
    if (!c) {
        throw new Error(srvMsg("srv.linkedCalGone", { name: cal.getString("external_name") || cal.getString("name"),
            provider: accountsLib().label(cal.getString("source")) }));
    }
    return { acc: acc, c: c };
}
function uidOfIcs(ics) {
    const m = String(ics || "").match(/^UID:(.*)$/m);
    return m ? cleanUid(m[1]) : "";
}

// Sync one linked calendar. Returns: number of events. Throws on errors (the previous
// state then stays in place instead of losing events) and returns -1 if this calendar is being synced right now
// (cron, "Refresh now" and opening the app may meet – two runs at once would create events twice).
// onlyIfChanged (opening the app): iCloud and Google are asked for their change marker first as well. The cron always
// loads everything from them, so a marker that does not move can never hold events back for longer than 15 minutes.
function syncBusyKey(id) { return "pinnCalSyncBusy:" + id; }
function syncAtKey(id) { return "pinnCalSyncAt:" + id; }
function storeTime(key) { try { return Number($app.store().get(key)) || 0; } catch (e) { return 0; } }
function syncLinkedCalendar(cal, onlyIfChanged) {
    if (!isLinked(cal)) return 0;
    if (Date.now() - storeTime(syncBusyKey(cal.id)) < 120000) return -1;
    try { $app.store().set(syncBusyKey(cal.id), Date.now()); $app.store().set(syncAtKey(cal.id), Date.now()); } catch (e) { /* optional */ }
    try {
        return syncLinkedCalendarNow(cal, onlyIfChanged);
    } finally {
        try { $app.store().remove(syncBusyKey(cal.id)); } catch (e) { /* ignore */ }
    }
}
function syncLinkedCalendarNow(cal, onlyIfChanged) {
    try {
        const t = linkedTarget(cal);
        // Own CalDAV server: skip the download while the change marker (ctag/sync-token) stays the same
        let tag = "";
        const own = t.acc.kind === "caldav";
        if (own) { try { tag = require(`${__hooks}/pinn-caldav.js`).collectionTag(t.acc.dav, cs().collectionUrl(t.acc, t.c)); } catch (err) { tag = ""; } }
        else tag = cs().changeTag(t.acc, t.c.href);
        if (own || onlyIfChanged) {
            const known = storeTag(cal.id);
            if (tag && known && known.tag === tag && known.n >= 0) {
                clearSyncError(cal.id);
                return known.n;
            }
        }
        // State before the download: events that people enter meanwhile must not be taken for deleted ones
        let existing = [];
        try { existing = $app.findRecordsByFilter(COL_TER, "calendar = {:k}", "", 0, 0, { k: cal.id }); } catch (err) { existing = []; }
        let resources;
        try {
            resources = cs().downloadCalendarEvents(t.acc.host, t.acc.xmlHeaders, t.c.href, t.acc);
        } catch (err) {
            if (t.acc.kind === "google") {
                const g = require(`${__hooks}/pinn-google.js`);
                if (err.body && g.isApiDisabled(err.body)) throw new Error(g.CALDAV_DISABLED_MESSAGE);
                if (err.status === 403 || err.status === 404 || err.status === 405) throw new Error(srvMsg("srv.googleCalUnreadable", { status: err.status }));
            }
            throw err;
        }
        // Name/write permission changed at iCloud/Google? Follow along.
        const extName = cleanText(accountsLib().displayName(t.acc, t.c.name), 200);
        const ro = t.acc.kind !== "apple" && t.c.writable === false;
        if (extName !== cal.getString("external_name") || ro !== cal.getBool("read_only")) {
            cal.set("external_name", extName);
            cal.set("read_only", ro);
            try { $app.save(cal); } catch (err) { /* next time */ }
        }
        const byExt = {};
        existing.forEach(r => { const k = cs().normUrl(r.getString("external")); if (k) byExt[k] = r; });
        const seen = {};
        let count = 0;
        const col = findCol(COL_TER);
        resources.forEach(res => {
            const key = cs().normUrl(res.href);
            if (!key || seen[key]) return;
            seen[key] = true;
            const ics = res.veventBlocks.join("\r\n");
            if (ics.length > MAX_ICS) return; // too large - keep the previous state (if there is one)
            count++;
            let rec = byExt[key];
            if (rec && rec.getString("ics") === ics) return; // unchanged
            if (rec) {
                // changed or deleted in pinn. during the download: the next sync decides
                let now = null;
                try { now = $app.findRecordById(COL_TER, rec.id); } catch (err) { now = null; }
                if (!now || now.getString("ics") !== rec.getString("ics")) return;
            } else {
                const twin = findTermInCal(cal.id, uidOfIcs(ics));
                if (twin && cs().normUrl(twin.getString("external")) === key) return; // entered during the download
                rec = new Record(col);
                rec.set("family", cal.getString("family"));
                rec.set("calendar", cal.id);
                rec.set("external", hrefPath(res.href));
            }
            rec.set("uid", uidOfIcs(ics));
            rec.set("ics", ics);
            try { $app.save(rec); } catch (err) { console.log("[Calendars] Event not taken over: " + err.message); }
        });
        // Deleted at iCloud/Google -> here too (events without extern are not uploaded yet: they stay)
        existing.forEach(r => {
            const k = cs().normUrl(r.getString("external"));
            if (k && !seen[k]) { try { $app.delete(r); } catch (err) { /* next time */ } }
        });
        clearSyncError(cal.id);
        if (tag) setStoreTag(cal.id, tag, count);
        return count;
    } catch (err) {
        setSyncError(cal.id, err.message);
        throw err;
    }
}
// Last change marker of a linked CalDAV calendar (memory only - after a restart the next sync loads everything)
function storeTag(calId) { try { return $app.store().get("pinnCaldavTag:" + calId) || null; } catch (e) { return null; } }
function setStoreTag(calId, tag, n) { try { $app.store().set("pinnCaldavTag:" + calId, { tag: String(tag), n: n }); } catch (e) { /* optional */ } }
function forgetStoreTag(calId) { try { $app.store().remove("pinnCaldavTag:" + calId); } catch (e) { /* ignore */ } }

function linkedCalendars(filter, params) {
    if (!ready()) return [];
    try { return $app.findRecordsByFilter(COL_CAL, filter, "created", 0, 0, params || {}); } catch (e) { return []; }
}
// Admin error log (pinn-errorlog.js) - if the file is missing, it stays with the Docker log
function plog(kind, area, message, opts) {
    try { require(`${__hooks}/pinn-errorlog.js`)[kind](area, message, opts || {}); } catch (e) { /* log not available */ }
}
function syncList(cals, onlyIfChanged) {
    cals.forEach(c => {
        try {
            const n = syncLinkedCalendar(c, onlyIfChanged);
            if (n < 0) return; // already running
            console.log("[Calendars] Linked calendar " + c.id + " (" + c.getString("source") + "): " + n + " events.");
            plog("fixed", "sync", c.getString("family"));
        } catch (err) {
            console.log("[Calendars] Linked calendar " + c.id + " – error: " + err.message);
            const label = c.getString("external_name") || c.getString("name") || c.id;
            plog("error", "sync", "Linked calendar \"" + label + "\" (" + accountsLib().label(c.getString("source")) + "): " + err.message,
                { family: c.getString("family"), user: c.getString("owner") });
        }
    });
}
// Cron: all linked calendars of all families
function syncAllLinked() {
    syncList(linkedCalendars(LINKED_FILTER));
}
// "Refresh now": the linked calendars that a profile sees (own + family calendars of others)
function syncLinkedVisible(familyId, userId) {
    if (!familyId) { syncLinkedForUser(userId); return; }
    syncList(visibleCalendars(familyId, userId).filter(isLinked));
}
// The app was opened (since 2.1.0): bring the calendars this profile sees up to date – each at most every 3 minutes, no
// matter how many devices are opened. Returns true if something was asked for (the app then reads the calendar file again).
const OPEN_SYNC_MS = 3 * 60 * 1000;
const PULL_SYNC_MS = 15 * 1000;   // pulled down to refresh (since 2.8.0): only keeps repeated pulling away from iCloud and Google
function syncOnOpen(familyId, userId, now) {
    const minMs = now ? PULL_SYNC_MS : OPEN_SYNC_MS;
    if (!familyId) return false;
    let asked = false;
    try { asked = cs().syncFamilyOnOpen(familyId, minMs); } catch (err) { console.log("[Calendars] Sync on opening: " + err.message); }
    const due = visibleCalendars(familyId, userId).filter(c => isLinked(c) && Date.now() - storeTime(syncAtKey(c.id)) > minMs);
    if (due.length) { syncList(due, true); asked = true; }
    return asked;
}
// After (re)connecting: the linked calendars of a profile
function syncLinkedForUser(userId, kind) {
    if (!userId) return;
    const q = kind ? "owner = {:u} && source = {:q}" : "owner = {:u} && " + LINKED_FILTER;
    syncList(linkedCalendars(q, { u: String(userId), q: String(kind || "") }));
}

// ---------------------------------------------------------------------------------------------
// Termine
// ---------------------------------------------------------------------------------------------
function escapeICSText(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function utcStampNow() {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    return now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) +
        'T' + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z';
}
// Random part of a new UID: PocketBase's secure random generator (not a simple random); the counter
// keeps UIDs unique should the generator ever be unavailable.
let uidCounter = 0;
function uidSuffix() {
    try {
        const s = $security.randomStringWithAlphabet(10, "abcdefghijklmnopqrstuvwxyz0123456789");
        if (typeof s === 'string' && s.length >= 4) return s;
    } catch (e) { /* fall through */ }
    uidCounter += 1;
    return 'c' + uidCounter.toString(36) + Date.now().toString(36);
}
function newUid(ev) {
    const clientUid = (ev && typeof ev.clientUid === 'string') ? ev.clientUid : '';
    return /^pinn-[A-Za-z0-9-]{4,80}$/.test(clientUid)
        ? clientUid
        : 'pinn-' + Date.now() + '-' + uidSuffix();
}
function cleanUid(uid) {
    const s = String(uid || "").replace(/[\r\n]/g, "").trim();
    return s && s.length <= 190 ? s : "";
}
function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }
function validTime(s) { return /^\d{2}:\d{2}$/.test(String(s || "")); }

// VEVENT block as in calendar-sync.js (buildVEventICS) - "floating" local time, all-day with
// exclusive DTEND, repeat and reminder.
function buildVEvent(uid, ev) {
    if (!validDate(ev.startDate) || !validDate(ev.endDate)) throw new Error(srvMsg("srv.startEndRequired"));
    const lines = [];
    lines.push('BEGIN:VEVENT');
    lines.push('UID:' + uid);
    lines.push('DTSTAMP:' + utcStampNow());
    lines.push('SUMMARY:' + escapeICSText(cleanText(ev.title, 300) || 'Untitled'));
    if (ev.allDay) {
        lines.push('DTSTART;VALUE=DATE:' + ev.startDate.replace(/-/g, ''));
        const p = ev.endDate.split('-').map(Number);
        const endD = new Date(Date.UTC(p[0], p[1] - 1, p[2] + 1));
        const pad = n => String(n).padStart(2, '0');
        lines.push('DTEND;VALUE=DATE:' + endD.getUTCFullYear() + pad(endD.getUTCMonth() + 1) + pad(endD.getUTCDate()));
    } else {
        const st = validTime(ev.startTime) ? ev.startTime : '09:00';
        const et = validTime(ev.endTime) ? ev.endTime : st;
        lines.push('DTSTART:' + ev.startDate.replace(/-/g, '') + 'T' + st.replace(':', '') + '00');
        lines.push('DTEND:' + ev.endDate.replace(/-/g, '') + 'T' + et.replace(':', '') + '00');
    }
    if (ev.location) lines.push('LOCATION:' + escapeICSText(String(ev.location).slice(0, 500)));
    if (ev.notes) lines.push('DESCRIPTION:' + escapeICSText(String(ev.notes).slice(0, 8000)));
    if (ev.url) lines.push('URL:' + String(ev.url).replace(/[\r\n]/g, '').slice(0, 1000));
    const freq = String(ev.repeat || 'none').toLowerCase();
    if (['daily', 'weekly', 'monthly', 'yearly'].indexOf(freq) !== -1) {
        let rrule = 'FREQ=' + freq.toUpperCase();
        const interval = parseInt(ev.repeatInterval, 10);
        if (interval > 1) rrule += ';INTERVAL=' + Math.min(interval, 999);
        const count = parseInt(ev.repeatCount, 10);
        if (ev.repeatEnd === 'count' && count > 0) rrule += ';COUNT=' + Math.min(count, 9999);
        if (ev.repeatEnd === 'until' && validDate(ev.repeatUntil)) rrule += ';UNTIL=' + ev.repeatUntil.replace(/-/g, '') + 'T000000Z';
        lines.push('RRULE:' + rrule);
    }
    if (ev.alert && ev.alert !== 'none' && !isNaN(parseInt(ev.alert, 10))) {
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('DESCRIPTION:Erinnerung');
        lines.push('TRIGGER:-PT' + parseInt(ev.alert, 10) + 'M');
        lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
    const ics = lines.join('\r\n');
    if (ics.length > MAX_ICS) throw new Error(srvMsg("srv.eventTooLong"));
    return ics;
}

// Calendar the signed-in profile may write to (otherwise an error)
function writableCalendar(e, calendarName) {
    const familyId = userLib().familyOf(e);
    const rec = isPinnCalName(calendarName) ? calRecord(String(calendarName).slice(CAL_PREFIX.length)) : null;
    if (!rec || !canSee(rec, familyId, userIdOf(e))) {
        // the add-on "shifts" recognises the code (since 2.0.3; before, it looked for the German text of 2.0.2)
        const err = new Error(srvMsg("srv.calNotFound"));
        err.pinnCode = "calendar_missing";
        throw err;
    }
    if (isLinked(rec) && rec.getBool("read_only")) throw new Error(srvMsg("srv.calReadOnlyIn", { name: rec.getString("name") || "–", provider: accountsLib().label(rec.getString("source")) }));
    return rec;
}
// Event the signed-in profile may see (otherwise an error)
function accessibleTerm(e, href) {
    const familyId = userLib().familyOf(e);
    let term = null;
    if (isPinnHref(href)) {
        try { term = $app.findRecordById(COL_TER, String(href).slice(HREF_PREFIX.length)); } catch (err) { term = null; }
    }
    if (!term || term.getString("family") !== familyId) throw new Error(srvMsg("srv.eventNotFound"));
    const cal = calRecord(term.getString("calendar"));
    if (!cal || !canSee(cal, familyId, userIdOf(e))) throw new Error(srvMsg("srv.eventNotFound"));
    return { term: term, cal: cal };
}
function findTermInCal(calId, uid) {
    if (!uid) return null;
    try { return $app.findFirstRecordByFilter(COL_TER, "calendar = {:k} && uid = {:u}", { k: String(calId), u: String(uid) }); } catch (e) { return null; }
}

// The add-on an event belongs to, going by its UID "pinn-<add-on>-…" – "" if there is none or it is not installed and on.
// (Events entered by hand have a number there: "pinn-<time>-…".)
function addonOfUid(uid) {
    const m = /^pinn-([a-z][a-z0-9]{1,23})-/.exec(String(uid || ""));
    if (!m) return "";
    try {
        const addons = require(`${__hooks}/pinn-addons.js`);
        const id = addons.installedId(m[1]);
        return addons.readManifest(id) && addons.isOn(id) ? id : "";
    } catch (err) { return ""; }
}
// For the event routes of the app (since 2.3.0): refuses changes by hand in calendars that are "View only".
//   target = { href?, calendarName?, uid?, byAddon? } – the event to change or delete and/or the calendar to write to.
// byAddon = sent by calAddonEventSave/-Delete of the app; it only counts for events with the UID of an installed add-on.
// Unknown or foreign calendars are left to the functions below, which answer "not found".
function assertEditable(e, target) {
    const familyId = userLib().familyOf(e);
    const userId = userIdOf(e);
    const cals = [];
    let uid = String(target.uid || "");
    if (isPinnHref(target.href)) {
        let term = null;
        try { term = $app.findRecordById(COL_TER, String(target.href).slice(HREF_PREFIX.length)); } catch (err) { term = null; }
        if (term) { uid = term.getString("uid"); cals.push(calRecord(term.getString("calendar"))); }
    }
    if (isPinnCalName(target.calendarName)) cals.push(calRecord(String(target.calendarName).slice(CAL_PREFIX.length)));
    const locked = cals.find(c => c && c.getBool("view_only") && canSee(c, familyId, userId));
    if (!locked || (target.byAddon === true && addonOfUid(uid))) return;
    const err = new Error(srvMsg("srv.calViewOnly", { name: locked.getString("name") || "–" }));
    err.pinnCode = "calendar_view_only";
    throw err;
}

// Write an event into a calendar. term = existing record in THIS calendar (change) or
// null (new). Linked calendars: first create/change at iCloud/Google, then mirror here
// (the next sync fetches the final version from there).
function writeTerm(familyId, cal, uid, ev, term) {
    if (!term) {
        term = new Record(findCol(COL_TER));
        term.set("family", familyId);
    }
    if (isLinked(cal)) {
        if (cal.getBool("read_only")) throw new Error(srvMsg("srv.calReadOnly", { name: cal.getString("name") || "–" }));
        const t = linkedTarget(cal);
        const evx = Object.assign({}, ev, { calendarName: t.c.name });
        const ext = term.getString("external");
        if (ext) {
            cs().updateEventAcrossAccounts(t.acc, t.acc, ext, uid, evx);
        } else {
            const r = cs().createEventInAccount(t.acc, t.c.name, Object.assign({}, evx, { clientUid: uid }));
            uid = r.uid;
            term.set("external", hrefPath(cs().resourceUrlFor(t.acc, t.c, uid)));
        }
    } else {
        term.set("external", "");
    }
    term.set("calendar", cal.id);
    term.set("uid", uid);
    term.set("ics", buildVEvent(uid, ev));
    $app.save(term);
    return term;
}

// Remove an event - for linked calendars also at iCloud/Google
function removeTerm(term, cal) {
    if (cal && isLinked(cal) && term.getString("external")) {
        if (cal.getBool("read_only")) throw new Error(srvMsg("srv.calReadOnly", { name: cal.getString("name") || "–" }));
        cs().deleteEventInAccount(linkedAccount(cal), term.getString("external"));
    }
    $app.delete(term);
}

// New event in an own calendar. Returns { isPrivate, audience } (reachOf) - private events trigger no
// notices/pushes to the rest of the family, those for selected people only reach them.
function createEvent(e, ev) {
    const familyId = userLib().familyOf(e);
    if (!familyId) throw new Error(srvMsg("srv.calOwnFamilyOnly"));
    if (!ev || !ev.title || !ev.startDate || !ev.endDate) throw new Error(srvMsg("srv.titleStartEndRequired"));
    const cal = writableCalendar(e, ev.calendarName);
    const uid = newUid(ev);
    // Event queued offline that is sent again: update the same record
    writeTerm(familyId, cal, uid, ev, findTermInCal(cal.id, uid));
    return reachOf(cal);
}

// Change an existing event - also move between own (local and linked) calendars and the
// family calendars from iCloud/Google.
function updateEvent(e, href, uid, ev) {
    const familyId = userLib().familyOf(e);
    if (!familyId) throw new Error(srvMsg("srv.calOwnFamilyOnly"));
    const srcPinn = isPinnHref(href);
    const dstPinn = isPinnCalName(ev.calendarName);
    const calendarSync = cs();
    const partial = (err) => new Error(srvMsg("srv.movePartialOwn", { error: err.message }));

    if (srcPinn && dstPinn) {
        const src = accessibleTerm(e, href);
        const cal = writableCalendar(e, ev.calendarName);
        const u = cleanUid(src.term.getString("uid")) || newUid(ev);
        if (src.cal.id === cal.id) {
            writeTerm(familyId, cal, u, ev, src.term);
        } else if (!isLinked(src.cal) && !isLinked(cal)) {
            // between two calendars on this server: simply re-attach the record
            src.term.set("calendar", cal.id);
            src.term.set("ics", buildVEvent(u, ev));
            $app.save(src.term);
        } else {
            // iCloud/Google involved: create in the target, then remove the old version
            writeTerm(familyId, cal, u, ev, findTermInCal(cal.id, u));
            try { removeTerm(src.term, src.cal); } catch (err) { throw partial(err); }
        }
        return reachOf(cal);
    }
    if (srcPinn && !dstPinn) {
        // Own calendar -> family calendar (iCloud/Google): create there, then delete here
        const src = accessibleTerm(e, href);
        const u = cleanUid(src.term.getString("uid"));
        calendarSync.createEventForFamily(familyId, ev.calendarName, Object.assign({}, ev, { clientUid: u }));
        try { removeTerm(src.term, src.cal); } catch (err) { throw partial(err); }
        try { calendarSync.syncCalendarFileOnly(familyId); } catch (err) { /* next sync */ }
        return { isPrivate: false, audience: null };
    }
    if (!srcPinn && dstPinn) {
        // Family calendar -> own calendar: create here (same UID), then delete there
        const cal = writableCalendar(e, ev.calendarName);
        const u = cleanUid(uid) || newUid(ev);
        const rec = writeTerm(familyId, cal, u, ev, findTermInCal(cal.id, u));
        try {
            calendarSync.deleteEventForFamily(familyId, href);
        } catch (err) {
            try { removeTerm(rec, cal); } catch (e2) { /* ignore */ }
            throw new Error(srvMsg("srv.moveFailed", { error: err.message }));
        }
        try { calendarSync.syncCalendarFileOnly(familyId); } catch (err) { /* next sync */ }
        return reachOf(cal);
    }
    throw new Error(srvMsg("srv.noOwnCalendar"));
}

function deleteEvent(e, href) {
    const t = accessibleTerm(e, href);
    const reach = reachOf(t.cal);
    const kept = { href: href, ics: t.term.getString("ics"), calendarName: CAL_PREFIX + t.cal.id, private: !!(reach.isPrivate || reach.audience),
        local: isLinked(t.cal) ? null : { calendar: t.cal.id, uid: t.term.getString("uid") } };
    removeTerm(t.term, t.cal);
    require(`${__hooks}/pinn-trash.js`).keepEvent(e.auth, kept);   // since 2.9.0
    return true;
}

// Trash: writes an event back into a calendar on this server exactly as it was (also a series with exceptions).
// false = the calendar is gone or linked now, then the app creates the event again
function restoreLocal(e, calId, uid, ics) {
    const familyId = userLib().familyOf(e);
    const cal = calRecord(calId);
    if (!cal || !canSee(cal, familyId, userIdOf(e)) || isLinked(cal) || !uid || !ics) return false;
    if (findTermInCal(cal.id, uid)) return true;
    const term = new Record(findCol(COL_TER));
    term.set("family", familyId);
    term.set("calendar", cal.id);
    term.set("uid", uid);
    term.set("external", "");
    term.set("ics", ics);
    $app.save(term);
    return true;
}

function rawEvent(e, href) {
    const t = accessibleTerm(e, href);
    return "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//pinn//DE\r\n" + t.term.getString("ics") + "\r\nEND:VCALENDAR\r\n";
}

// ---------------------------------------------------------------------------------------------
// Calendar file
// ---------------------------------------------------------------------------------------------
function blockWithMeta(term, cal, owner, members) {
    const head = 'BEGIN:VEVENT\r\nX-PINN-HREF:' + HREF_PREFIX + term.id + '\r\nX-PINN-CALNAME:' + CAL_PREFIX + cal.id
        + (owner ? '\r\nX-PINN-OWNER:' + owner : '') + (members && members.length ? '\r\nX-PINN-MEMBERS:' + members.join(',') : '');
    // A resource can have several VEVENT blocks (exceptions of a series) - mark each one
    return String(term.getString("ics") || "").split('BEGIN:VEVENT').join(head);
}
function termsOfFamily(familyId) {
    try { return $app.findRecordsByFilter(COL_TER, "family = {:f}", "", 0, 0, { f: String(familyId) }); } catch (e) { return []; }
}

// Lines for the signed-in profile's calendar file (calendar list + visible events)
function icsLinesFor(e) {
    const lib = userLib();
    const familyId = lib.familyOf(e);
    if (!familyId || !ready()) return "";
    const userId = userIdOf(e);
    const cals = visibleCalendars(familyId, userId);
    if (!cals.length) return "";
    const isAdmin = lib.isAdmin(e), isGuest = lib.isGuest(e);
    const names = {};
    const byId = {};
    const out = [];
    cals.forEach(c => {
        byId[c.id] = c;
        out.push("X-PINN-KALENDER:" + JSON.stringify(calJson(c, userId, isAdmin, isGuest, names)));
    });
    termsOfFamily(familyId).forEach(t => {
        const cal = byId[t.getString("calendar")];
        if (cal && t.getString("ics")) out.push(blockWithMeta(t, cal, ""));
    });
    return out.join("\r\n");
}

// Extend the family's calendar file with the profile's own calendars
function mergeInto(text, e) {
    let extra = "";
    try { extra = icsLinesFor(e); } catch (err) { extra = ""; }
    if (!extra) return text;
    let t = String(text || "").replace(/END:VCALENDAR\s*$/, "");
    if (t.indexOf("BEGIN:VCALENDAR") === -1) t = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\n";
    if (!/\n$/.test(t)) t += "\r\n";
    return t + extra + "\r\nEND:VCALENDAR\r\n";
}

// For push: all events of the family in own calendars; private ones with X-PINN-OWNER
function icsAllForFamily(familyId) {
    if (!familyId || !ready()) return "";
    let cals = [];
    try { cals = $app.findRecordsByFilter(COL_CAL, "family = {:f}", "", 0, 0, { f: String(familyId) }); } catch (e) { cals = []; }
    if (!cals.length) return "";
    const byId = {};
    cals.forEach(c => { byId[c.id] = c; });
    const out = [];
    termsOfFamily(familyId).forEach(t => {
        const cal = byId[t.getString("calendar")];
        if (!cal || !t.getString("ics")) return;
        out.push(blockWithMeta(t, cal, cal.getBool("shared") ? "" : (cal.getString("owner") || "-"), membersOf(cal)));
    });
    return out.join("\r\n");
}

module.exports = {
    ensureSchema, ready, isPinnCalName, isPinnHref, listFor, saveCalendar, deleteCalendar, cleanupUser, cleanupFamily,
    createEvent, updateEvent, deleteEvent, restoreLocal, rawEvent, assertEditable, mergeInto, icsAllForFamily, COLORS,
    // personal accounts + linked calendars (iCloud/Google)
    accountStatus, connectApple, connectCaldav, accountCalendars, startGoogle, disconnect, saveSelection, saveGoogleClient,
    connectService, addServiceCalendar, disconnectService,
    syncLinkedCalendar, syncAllLinked, syncLinkedForUser, syncLinkedVisible, syncOnOpen, membersOf,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    FARBEN: module.exports.COLORS
});
