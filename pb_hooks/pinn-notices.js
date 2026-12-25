// pb_hooks/pinn-notices.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require()
// (set-up, retrieval and documents hook in notices.pb.js; calls from save_family_data.pb.js,
// tasks.pb.js, create_calendar_event.pb.js, pinn-push.js, pinn-finance.js and pinn-funds.js).
//
// Everything that appears under the 🔔 bell in the app (except ways home, open shopping amounts
// and version news, which the app knows itself):
//
//   1. Push messages (kind "push"): EVERY personal push message additionally ends up as a notice
//      for the recipient - even if no notification is arriving on their device right now. With a link to the
//      matching place (the same address as when tapping the notification). Identical messages
//      (same day/"tag") on the same day replace each other, reminders expire after their event.
//   2. Family news - what the others enter or change:
//      - Shopping:  new items, ticked-off/removed items, new/renamed/deleted shopping lists
//      - Lists:     packing list / checklist / idea list / wish list: new, renamed, deleted,
//                   new and ticked-off entries (gift lists and private lists NEVER - surprises
//                   stay secret; for wish lists only what the person puts on their own list themselves)
//      - Meals:     newly planned meals             - Recipes:  new recipes
//      - Tasks:     newly created and completed tasks
//      - Events:    newly entered events            - Pantry:   new pantry items
//      - Board:     new notes and replies           - Family:   new family members, emergency pass changed
//      - Finance:   new bookings (shopping with an amount, fuel & co. from "Vehicles", settlements) -
//                   ONLY to the members of the respective fund; who still owes whom something is calculated
//                   by the app when displaying, from the fund's bookings
//      - Contracts & vehicles: newly created (only members of the fund)
//      - Documents: newly filed (only whoever may see the document)
//
// Stored in the collection "notices" (access only via /api/pinn/notices, collection API locked):
//   kind, target, type, who (profile ID), member (member ID), name (user name as a fallback),
//   title, text (push text), link (push address), recipients (",profile ID,profile ID," = only for these
//   profiles; empty = whole family), until (ms - do not show after that; 0 = never), count,
//   entries (JSON text: [{ id, t, d?, z?, k?, b?, f? }]), family, created, updated
//   kind, target and type are English since 2.0.0 (stage F2, pinn-vocab.js: "aufgabe-ab" -> "task-done" …); a former
//   value (e.g. from an add-on) is converted when recording, a former route address gets the former values back.
//   k = key against duplicates ("task:<ID>"; until 2.0.0 "aufgabe:<ID>"): if someone already has a personal push message
//       in the bell for the same thing, the general family notice is dropped for them.
//
// Gentle on CPU and memory:
//   - The family data is not additionally read: only the old state is compared with the one just
//     received, which save_family_data.pb.js has in hand anyway (lookup via maps).
//   - Several changes by the same person at the same place within 20 minutes are merged into
//     ONE notice ("Anna put 5 items on Rewe").
//   - Notices older than 4 days are deleted when new notices of the family are created - no schedule.
//   - An error here never prevents the saving or the sending itself.

const COL = "notices";
function vocab() { return require(`${__hooks}/pinn-vocab.js`); }
const MIN_MS = 60000, HOUR_MS = 3600000, DAY_MS = 86400000;
const MERGE_MS = 20 * MIN_MS;     // merge within 20 minutes
const PUSH_MERGE_MS = 14 * HOUR_MS; // an identical push message (same tag) replaces the previous one
const KEEP_MS = 4 * DAY_MS;       // keep on the server
const SHOW_MS = 3 * DAY_MS;       // deliver to the app
const MAX_ENTRIES = 40;           // stored entries per notice
const ITEM_MAX_AGE = 3 * DAY_MS;  // do not report older items (e.g. after a long offline sync)
// The bell already shows these push messages in its own way (way-home card, add shopping amount)
const PUSH_SKIP_URL = /[?&](wayHome|notices|heimweg|hinweise)=/;   // English since 2.0.0 (stage F2b), the former ones still
// Order in which the key against duplicates is formed from a push address
// link parameters that name one thing (English since 2.0.0 stage F2b; "board" is the parameter of the add-on Board since 2.0.4,
// "pinnwand" before - both give the key "pinnwand:<note>", so a message of either version replaces the other)
const DK_KEYS = ["task", "expense", "document", "contract", "board", "pinnwand", "recipe", "member", "sos", "vehicle"];

const EXTRA_FIELDS = [
    { name: "text", type: "text", max: 2000 },
    { name: "link", type: "text", max: 400 },
    { name: "recipients", type: "text", max: 2000 },
    { name: "until", type: "number", required: false },
];

function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function hasField(col, name) {
    try { return !!col.fields.getByName(name); } catch (e) { return false; }
}
function makeField(def) {
    const tmp = new Collection({ type: "base", name: "pinn_tmp_" + def.name, fields: [def] });
    return tmp.fields.getByName(def.name);
}

function ensureSchema() {
    let col = findCol(COL);
    if (col) {
        // Add fields of later versions
        let changed = false;
        EXTRA_FIELDS.forEach(def => {
            if (hasField(col, def.name)) return;
            try { col.fields.add(makeField(def)); changed = true; }
            catch (err) { console.log("[Notices] Field \"" + def.name + "\" could not be created: " + err.message); }
        });
        if (changed) {
            try { $app.save(col); console.log("[Notices] New fields added (push mirror, recipients, links)."); }
            catch (err) { console.log("[Notices] Fields not saved: " + err.message); }
        }
        return;
    }
    const fam = findCol("families");
    try {
        const fields = [
            { name: "kind", type: "text", max: 30 },
            { name: "target", type: "text", max: 80 },
            { name: "type", type: "text", max: 20 },
            { name: "who", type: "text", max: 30 },
            { name: "member", type: "text", max: 60 },
            { name: "name", type: "text", max: 80 },
            { name: "title", type: "text", max: 200 },
            { name: "count", type: "number", required: false },
            { name: "entries", type: "text", max: 12000 },
        ].concat(EXTRA_FIELDS).concat([
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
            { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ]);
        if (fam) fields.push({ name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false });
        else fields.push({ name: "family", type: "text", max: 30 });
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: fields,
            indexes: [
                "CREATE INDEX `idx_notices_updated` ON `" + COL + "` (`updated`)",
            ],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Notices] Collection \"" + COL + "\" created.");
    } catch (err) {
        console.log("[Notices] Could not create the collection: " + err.message);
    }
}
let schemaChecked = false;
function ready() {
    if (schemaChecked) return !!findCol(COL);
    schemaChecked = true;
    ensureSchema();
    return !!findCol(COL);
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function pbDate(ms) { return new Date(ms).toISOString().replace("T", " "); }
function parseDate(s) {
    const t = Date.parse(String(s || "").replace(" ", "T"));
    return isFinite(t) ? t : 0;
}
function cleanText(v, max) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max); }
function arr(v) { return Array.isArray(v) ? v : []; }
function byId(list) {
    const s = {};
    arr(list).forEach(x => { if (x && x.id) s[String(x.id)] = x; });
    return s;
}
const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
// "2026-10-06" -> "Di 06.10."
function niceDate(ymd) {
    const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return "";
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return WD[d.getUTCDay()] + " " + m[3] + "." + m[2] + ".";
}
function todayYmd() {
    // The server mostly runs in UTC - a day's buffer is enough for "not in the past"
    return new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
}
function readEntries(rec) {
    try {
        const v = JSON.parse(rec.getString("entries") || "[]");
        return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
}
function authInfo(auth) {
    if (!auth) return null;
    return {
        id: auth.id,
        mitglied: auth.getString("member"),
        name: auth.getString("username") || "Jemand",
    };
}
function getStr(rec, name) { try { return rec.getString(name); } catch (e) { return ""; } }
// Recipient list -> ",id1,id2," (empty = whole family)
function anText(ids) {
    const list = arr(ids).map(x => String(x || "")).filter(x => /^[a-z0-9]{15}$/.test(x));
    const uniq = list.filter((x, i) => list.indexOf(x) === i);
    return uniq.length ? ("," + uniq.join(",") + ",").slice(0, 2000) : "";
}
// Key against duplicates from an app address ("/?task=abc" -> "task:abc"; a former address is read English)
function dkFromUrl(url) {
    const q = String(require(`${__hooks}/pinn-vocab.js`).link(String(url || ""))).split("?")[1] || "";
    const params = {};
    q.split("&").forEach(p => {
        const i = p.indexOf("=");
        if (i > 0) { try { params[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); } catch (e) { params[p.slice(0, i)] = p.slice(i + 1); } }
    });
    for (let i = 0; i < DK_KEYS.length; i++) {
        const v = params[DK_KEYS[i]];
        if (v && v !== "1") return (DK_KEYS[i] === "board" ? "pinnwand" : DK_KEYS[i]) + ":" + String(v).slice(0, 60);
    }
    return "";
}
// Duplicate key "<kind>:<id>" English (an add-on not adapted to 2.0 may send "aufgabe:<id>")
const DK_FORMER = { aufgabe: "task", ausgabe: "expense", dokument: "document", vertrag: "contract", rezept: "recipe", mitglied: "member", fahrzeug: "vehicle" };
function dkNew(k) {
    const s = String(k || "");
    const i = s.indexOf(":");
    return i > 0 && DK_FORMER[s.slice(0, i)] ? DK_FORMER[s.slice(0, i)] + s.slice(i) : s;
}
function cleanEntry(x) {
    const o = { id: String(x.id || "").slice(0, 60), t: cleanText(x.t, 120) };
    if (x.d) o.d = String(x.d).slice(0, 10);
    if (x.z) o.z = cleanText(x.z, 60);
    if (x.k) o.k = dkNew(x.k).slice(0, 80);
    if (typeof x.b === "number" && isFinite(x.b)) o.b = Math.round(x.b * 100) / 100;
    if (x.f) o.f = String(x.f).slice(0, 60);
    return o;
}

// Remove old notices of the family (only when creating a new notice, 60 at once at most)
function cleanup(familyId) {
    let old = [];
    try {
        old = $app.findRecordsByFilter(COL, "family = {:f} && updated < {:d}", "", 60, 0, { f: familyId, d: pbDate(Date.now() - KEEP_MS) });
    } catch (e) { old = []; }
    old.forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } });
}

// ---------------------------------------------------------------------------------------------
// Create a notice or merge it with a fresh notice of the same person
// items: [{ id, t, d?, z?, k?, b?, f? }]
// opts:  { recipients: [profile IDs] (only for these), replace: true (replace entries instead of appending) }
// ---------------------------------------------------------------------------------------------
function record(familyId, who, kind, target, type, title, items, opts) {
    if (!familyId || !who || !who.id) return;
    const V = vocab();
    kind = V.value("noticeKind", kind);
    target = V.value("noticeTarget", target);
    type = V.value("noticeType", V.value("listType", type));
    const o = opts || {};
    const list = arr(items).filter(x => x && x.t).map(cleanEntry);
    if (!list.length) return;
    if (!ready()) return;
    const recipients = o.recipients ? anText(o.recipients) : "";
    if (o.recipients && !recipients) return; // nobody else may see it
    let rec = null;
    try {
        const found = $app.findRecordsByFilter(COL,
            "family = {:f} && kind = {:a} && target = {:z} && who = {:w} && recipients = {:recipients} && updated >= {:s}",
            "-updated", 1, 0,
            { f: familyId, a: kind, z: String(target || "").slice(0, 80), w: who.id, recipients: recipients, s: pbDate(Date.now() - MERGE_MS) });
        rec = found[0] || null;
    } catch (e) { rec = null; }

    if (rec) {
        const old = readEntries(rec);
        const known = {};
        old.forEach(x => { if (x && x.id) known[x.id] = 1; });
        const fresh = list.filter(x => !x.id || !known[x.id]);
        if (!fresh.length) return;
        rec.set("entries", JSON.stringify(fresh.concat(old).slice(0, MAX_ENTRIES)));
        rec.set("count", (rec.getInt("count") || old.length) + fresh.length);
        if (title) rec.set("title", cleanText(title, 200));
        $app.save(rec);
        return;
    }
    cleanup(familyId);
    rec = new Record($app.findCollectionByNameOrId(COL));
    rec.set("family", familyId);
    rec.set("kind", kind);
    rec.set("target", String(target || "").slice(0, 80));
    rec.set("type", String(type || "").slice(0, 20));
    rec.set("who", who.id);
    rec.set("member", String(who.mitglied || "").slice(0, 60));
    rec.set("name", cleanText(who.name, 80));
    rec.set("title", cleanText(title, 200));
    rec.set("count", list.length);
    rec.set("entries", JSON.stringify(list.slice(0, MAX_ENTRIES)));
    if (recipients) rec.set("recipients", recipients);
    $app.save(rec);
}

// Take an entry out again (e.g. tick removed again right away)
function unrecord(familyId, who, kind, entryId) {
    if (!familyId || !who || !who.id || !entryId || !ready()) return;
    kind = vocab().value("noticeKind", kind);
    let recs = [];
    try {
        recs = $app.findRecordsByFilter(COL, "family = {:f} && kind = {:a} && who = {:w} && updated >= {:s}", "-updated", 3, 0,
            { f: familyId, a: kind, w: who.id, s: pbDate(Date.now() - DAY_MS) });
    } catch (e) { recs = []; }
    recs.forEach(rec => {
        const old = readEntries(rec);
        const rest = old.filter(x => !x || x.id !== entryId);
        if (rest.length === old.length) return;
        try {
            if (!rest.length) { $app.delete(rec); return; }
            rec.set("entries", JSON.stringify(rest));
            rec.set("count", Math.max(rest.length, (rec.getInt("count") || old.length) - 1));
            $app.save(rec);
        } catch (e) { /* ignore */ }
    });
}

// ---------------------------------------------------------------------------------------------
// 1. Mirror a push message into the recipient's bell (from pinn-push.js#notifyUserDetailed)
// msg: { title, text, url, tag, until? (ms), dk? } (former keys titel/bis are taken over, see pinn-vocab.js pushToNew)
// ---------------------------------------------------------------------------------------------
function pushMirror(userId, msg) {
    if (!userId || !msg) return;
    msg = require(`${__hooks}/pinn-vocab.js`).pushToNew(msg);
    const url = String(msg.url || "/");
    if (PUSH_SKIP_URL.test(url)) return;
    const tag = String(msg.tag || "").slice(0, 80);
    if (tag === "test") return;
    let user = null;
    try { user = $app.findRecordById("profiles", String(userId)); } catch (e) { return; }
    const familyId = getStr(user, "family");
    if (!familyId || !ready()) return;
    const recipients = anText([userId]);
    const title = cleanText(msg.title || "pinn.", 200);
    const text = String(msg.text || "").trim().slice(0, 2000);
    const dk = String(dkNew(msg.dk) || dkFromUrl(url) || "").slice(0, 80);
    const until = Number(msg.until) > 0 ? Math.round(Number(msg.until)) : 0;
    let rec = null;
    if (tag) {
        try {
            const found = $app.findRecordsByFilter(COL, "family = {:f} && kind = 'push' && recipients = {:recipients} && target = {:z} && updated >= {:s}", "-updated", 1, 0,
                { f: familyId, recipients: recipients, z: tag, s: pbDate(Date.now() - PUSH_MERGE_MS) });
            rec = found[0] || null;
        } catch (e) { rec = null; }
    }
    if (!rec) {
        cleanup(familyId);
        rec = new Record($app.findCollectionByNameOrId(COL));
        rec.set("family", familyId);
        rec.set("kind", "push");
        rec.set("target", tag);
        rec.set("who", "");
        rec.set("recipients", recipients);
        rec.set("count", 1);
    }
    rec.set("type", (tag.split("-")[0] || "").slice(0, 20));
    rec.set("title", title);
    rec.set("text", text);
    rec.set("link", url.slice(0, 400));
    rec.set("until", until);
    rec.set("entries", JSON.stringify(dk ? [{ id: "p", t: title.slice(0, 120), k: dk }] : []));
    $app.save(rec);
}

// ---------------------------------------------------------------------------------------------
// 1b. Update notice (since 1.118.1, from pinn-system.js#updateHinweise): ONE card per profile that is
//     refreshed daily - even if it is older than a day. Swiped away, it comes back the
//     next day until the update is installed. true = saved.
// ---------------------------------------------------------------------------------------------
function updateNotice(userId, msg) {
    if (!userId || !msg || !ready()) return false;
    let user = null;
    try { user = $app.findRecordById("profiles", String(userId)); } catch (e) { return false; }
    const familyId = getStr(user, "family");
    if (!familyId) return false;
    const recipients = anText([userId]);
    let rec = null;
    try {
        rec = $app.findRecordsByFilter(COL, "family = {:f} && kind = 'push' && recipients = {:recipients} && type = 'update'", "-updated", 1, 0, { f: familyId, recipients: recipients })[0] || null;
    } catch (e) { rec = null; }
    if (!rec) {
        cleanup(familyId);
        rec = new Record($app.findCollectionByNameOrId(COL));
        rec.set("family", familyId);
        rec.set("kind", "push");
        rec.set("who", "");
        rec.set("recipients", recipients);
        rec.set("count", 1);
    }
    rec.set("target", String(msg.tag || "update").slice(0, 80));
    rec.set("type", "update");
    rec.set("title", cleanText(msg.title || msg.titel || "pinn.", 200));
    rec.set("text", String(msg.text || "").trim().slice(0, 1900));
    rec.set("link", String(msg.url || "/?system=update").slice(0, 400));
    rec.set("until", 0);
    rec.set("entries", JSON.stringify([{ id: "u", t: new Date().toISOString().slice(0, 10) }]));
    $app.save(rec);
    return true;
}
// Update installed: remove the update cards of all profiles
function updateNoticeClear() {
    if (!ready()) return;
    try {
        $app.findRecordsByFilter(COL, "kind = 'push' && type = 'update'", "", 200, 0)
            .forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } });
    } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------------------------
// 2. After saving the family data: compare the old with the new state
// ---------------------------------------------------------------------------------------------
function itemLabel(it) { return it.qty ? it.name + " (" + it.qty + ")" : it.name; }
function afterSave(familyId, oldData, newData, auth) {
    if (!familyId || !oldData || typeof oldData !== "object" || !newData || typeof newData !== "object") return;
    const who = authInfo(auth);
    if (!who) return;
    const now = Date.now();
    const fresh = it => !it.createdAt || Number(it.createdAt) >= now - ITEM_MAX_AGE;

    // --- Shopping lists: new, renamed, deleted ---
    const oldListMap = byId(oldData.shoppingLists);
    const lists = arr(newData.shoppingLists);
    const newListMap = byId(lists);
    const listName = lid => {
        if (lid === "meal_planning") return "Essensplanung";
        const l = newListMap[lid] || oldListMap[lid];
        return l ? (l.name || "Einkaufsliste") : "";
    };
    lists.forEach(l => {
        if (!l || !l.id || l.id === "meal_planning") return;
        const prev = oldListMap[l.id];
        if (!prev) {
            record(familyId, who, "shopping-list", l.id, "shopping", l.name || "Einkaufsliste", [{ id: l.id, t: l.name || "Einkaufsliste" }]);
        } else if (cleanText(prev.name, 80) && cleanText(l.name, 80) && cleanText(prev.name, 80) !== cleanText(l.name, 80)) {
            record(familyId, who, "shopping-list-renamed", l.id, "shopping", l.name, [{ id: l.id + ":" + cleanText(l.name, 40), t: l.name, z: prev.name }]);
        }
    });
    if (Array.isArray(oldData.shoppingLists)) {
        arr(oldData.shoppingLists).forEach(l => {
            if (!l || !l.id || l.id === "meal_planning" || newListMap[l.id]) return;
            record(familyId, who, "shopping-list-removed", l.id, "shopping", l.name || "Einkaufsliste", [{ id: l.id, t: l.name || "Einkaufsliste" }]);
        });
    }

    // --- Shopping: new, ticked-off and removed items, merged per list ---
    const oldItems = byId(oldData.shoppingItems);
    const newItems = arr(newData.shoppingItems);
    const newItemMap = byId(newItems);
    const added = {}, ticked = {}, removed = {};
    const push = (map, lid, e) => { (map[lid] = map[lid] || []).push(e); };
    newItems.forEach(it => {
        if (!it || !it.id || !it.name) return;
        const lid = it.listId || "meal_planning";
        const prev = oldItems[it.id];
        if (!prev) {
            if (!it.done && fresh(it)) push(added, lid, { id: it.id, t: itemLabel(it) });
        } else if (it.done && !prev.done) {
            push(ticked, lid, { id: it.id, t: itemLabel(it) });
        }
    });
    if (Array.isArray(oldData.shoppingItems)) {
        arr(oldData.shoppingItems).forEach(it => {
            if (!it || !it.id || !it.name || it.done || newItemMap[it.id]) return;
            const lid = it.listId || "meal_planning";
            if (lid !== "meal_planning" && !newListMap[lid]) return; // whole list deleted - already reported above
            push(removed, lid, { id: it.id, t: itemLabel(it) });
        });
    }
    const each = (map, kind) => Object.keys(map).forEach(lid => {
        const title = listName(lid);
        if (!title) return; // the list does not exist (any more)
        record(familyId, who, kind, lid, "shopping", title, map[lid]);
    });
    each(added, "shopping");
    each(ticked, "shopping-done");
    each(removed, "shopping-removed");

    // --- Further lists (packing, checklists, ideas, wishes) ---
    const oldFam = byId(oldData.familyLists);
    const newFamMap = byId(newData.familyLists);
    const secret = l => !l || l.type === "gift" || !!l.privateTo || (l.type === "wish" && (!who.mitglied || l.memberId !== who.mitglied));
    arr(newData.familyLists).forEach(l => {
        if (!l || !l.id || !l.type || secret(l)) return; // Gifts & private stuff stay secret, only own wishes
        const prev = oldFam[l.id];
        if (!prev) {
            // new list (only if there was list data at all before)
            if (Array.isArray(oldData.familyLists)) {
                record(familyId, who, "list-new", l.id, l.type, l.name || "Liste", [{ id: l.id, t: l.name || "Liste" }]);
            }
            return;
        }
        if (prev.privateTo) return; // was private - do not report changes from it
        if (cleanText(prev.name, 80) && cleanText(l.name, 80) && cleanText(prev.name, 80) !== cleanText(l.name, 80)) {
            record(familyId, who, "list-renamed", l.id, l.type, l.name, [{ id: l.id + ":" + cleanText(l.name, 40), t: l.name, z: prev.name }]);
        }
        const had = byId(prev.items);
        const newEntries = [], doneEntries = [];
        arr(l.items).forEach(it => {
            if (!it || !it.id || !it.text) return;
            const p = had[it.id];
            if (!p) { if (!it.done && fresh(it)) newEntries.push({ id: it.id, t: it.text }); }
            else if (it.done && !p.done) doneEntries.push({ id: it.id, t: it.text });
        });
        if (newEntries.length) record(familyId, who, "list", l.id, l.type, l.name || "Liste", newEntries);
        if (doneEntries.length) record(familyId, who, "list-done", l.id, l.type, l.name || "Liste", doneEntries);
    });
    if (Array.isArray(oldData.familyLists)) {
        arr(oldData.familyLists).forEach(l => {
            if (!l || !l.id || !l.type || newFamMap[l.id] || secret(l)) return;
            record(familyId, who, "list-removed", l.id, l.type, l.name || "Liste", [{ id: l.id, t: l.name || "Liste" }]);
        });
    }

    // --- Meal planning ---
    const oldMeals = byId(oldData.mealPlan);
    const recipes = arr(newData.recipes);
    const recipeMap = byId(recipes);
    const minDay = todayYmd();
    const meals = arr(newData.mealPlan).filter(m => m && m.id && !oldMeals[m.id] && String(m.date || "") >= minDay).map(m => {
        const r = m.recipeId ? recipeMap[m.recipeId] : null;
        const title = (r && r.title) || m.title || "";
        return title ? { id: m.id, t: title, d: m.date } : null;
    }).filter(Boolean);
    if (meals.length) record(familyId, who, "meal", "plan", "", "Essensplanung", meals);

    // --- Rezepte ---
    const oldRecipes = byId(oldData.recipes);
    // Recipes restored from the recycle bin are not new (since 1.118.3)
    const oldTrash = byId(oldData.recipeTrash);
    const newRecipes = recipes.filter(r => r && r.id && !oldRecipes[r.id] && !oldTrash[r.id] && r.title).map(r => ({ id: r.id, t: r.title, k: "recipe:" + r.id }));
    if (newRecipes.length && newRecipes.length <= 30) record(familyId, who, "recipe", "recipes", "", "Rezepte", newRecipes);

    // --- Pantry: new items ---
    if (Array.isArray(oldData.pantryItems)) {
        const oldPantry = byId(oldData.pantryItems);
        const newPantry = arr(newData.pantryItems).filter(p => p && p.id && p.name && !oldPantry[p.id])
            .map(p => ({ id: p.id, t: p.name + (p.qty ? " (" + p.qty + (p.unit ? " " + p.unit : "") + ")" : "") }));
        if (newPantry.length && newPantry.length <= 40) record(familyId, who, "pantry", "pantry", "", "Vorrat", newPantry);
    }

    // --- Family: new members ---
    if (Array.isArray(oldData.members)) {
        const oldMembers = byId(oldData.members);
        const newMembers = arr(newData.members).filter(m => m && m.id && m.name && !oldMembers[m.id])
            .map(m => ({ id: m.id, t: m.name, z: m.role || "", k: "member:" + m.id }));
        if (newMembers.length) record(familyId, who, "member", "family", "", "Familie", newMembers);
    }

    // --- Emergency pass changed (per member) ---
    const oldPasses = (oldData.emergencyPasses && typeof oldData.emergencyPasses === "object") ? oldData.emergencyPasses : null;
    const newPasses = (newData.emergencyPasses && typeof newData.emergencyPasses === "object") ? newData.emergencyPasses : null;
    if (oldPasses && newPasses) {
        const memberMap = byId(newData.members);
        Object.keys(newPasses).forEach(mid => {
            let a = "", b = "";
            try { a = JSON.stringify(oldPasses[mid] || null); b = JSON.stringify(newPasses[mid] || null); } catch (e) { return; }
            if (a === b || b === "null") return;
            const m = memberMap[mid];
            if (!m) return;
            record(familyId, who, "emergency-pass", mid, "", m.name || "Notfallpass", [{ id: mid + ":" + new Date().toISOString().slice(0, 13), t: m.name || "Notfallpass" }]);
        });
    }

    // --- Add-ons (since 1.172.0, e.g. new notes and replies of the board): each add-on adds its own entries ---
    let addons = [];
    try { addons = require(`${__hooks}/pinn-addons.js`).modules(); } catch (e) { addons = []; }
    addons.forEach(x => {
        if (typeof x.mod.bellAfterSave !== "function") return;
        const ctx = {
            now: now, maxAge: ITEM_MAX_AGE, byId: byId, arr: arr, cleanText: cleanText,
            record: (type, ref, sub, title, items) => record(familyId, who, type, ref, sub, title, items),
        };
        try { x.mod.bellAfterSave(oldData, newData, ctx); } catch (e) { console.log("[Notices] Add-on " + x.id + ": " + e.message); }
    });
}

// ---------------------------------------------------------------------------------------------
// Tasks (from tasks.pb.js) - household tasks are created by the schedule, those are not reported
// ---------------------------------------------------------------------------------------------
function taskCreated(familyId, task, auth) {
    if (!task || !task.id || !task.title || task.household) return;
    const who = authInfo(auth);
    if (!who) return;
    record(familyId, who, "task", "tasks", "", "Aufgaben", [{ id: task.id, t: task.title, d: task.dueDate || "", k: "task:" + task.id }]);
}
// Task ticked off (done = true) or tick removed again
function taskDone(familyId, task, auth, done) {
    if (!task || !task.id || !task.title) return;
    const who = authInfo(auth);
    if (!who) return;
    if (!done) { unrecord(familyId, who, "task-done", task.id); return; }
    record(familyId, who, "task-done", "tasks", task.household ? "household" : "", "Aufgaben", [{ id: task.id, t: task.title }]);
}

// New event (from create_calendar_event.pb.js)
// audience = profile IDs of a calendar for selected people, null = whole family
function eventCreated(familyId, body, auth, audience) {
    if (!body || !body.title) return;
    const who = authInfo(auth);
    if (!who) return;
    const id = "t" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const day = String(body.startDate || "").slice(0, 10);
    const when = [niceDate(body.startDate), (!body.allDay && body.startTime) ? String(body.startTime).slice(0, 5) + " Uhr" : ""].filter(Boolean).join(", ");
    record(familyId, who, "event", "calendar", "", "Kalender", [{ id: id, t: body.title, d: day, z: when, k: termKey(day, body.title) }],
        audience ? { recipients: audience.filter(id => id !== who.id) } : undefined);
}
// Same key as for the assignment push (pinn-push.js)
function termKey(day, title) { return "termin:" + String(day || "").slice(0, 10) + ":" + cleanText(title, 40); }

// ---------------------------------------------------------------------------------------------
// Finance: new booking (from pinn-finance.js) - only to the members of the fund
// ---------------------------------------------------------------------------------------------
function fundInfo(familyId, fundId) {
    if (!fundId) return null;
    try {
        const funds = require(`${__hooks}/pinn-funds.js`);
        const k = funds.metaList(familyId).find(x => x.id === fundId);
        if (!k) return null;
        return { meta: k, userIds: funds.memberUserIds(k) };
    } catch (e) { return null; }
}
function expenseCreated(rec, user) {
    if (!rec || !user) return;
    const familyId = getStr(rec, "family");
    const fundId = getStr(rec, "fund");
    const info = fundInfo(familyId, fundId);
    if (!info) return;
    const who = authInfo(user);
    const recipients = info.userIds.filter(id => id !== who.id);
    if (!recipients.length) return; // own fund - nobody else
    const amount = Math.round(rec.getFloat("amount") * 100) / 100;
    const cat = getStr(rec, "category");
    const load = cleanText(getStr(rec, "shop"), 60);
    const title = cleanText(getStr(rec, "title"), 120) || load || "Buchung";
    const ref = getStr(rec, "reference");
    // reference of a vehicle entry: "vehicle:<id>" (until 2.0.0 "fahrzeug:<id>"); category of a settlement: "ausgleich"
    const fzMatch = /^(?:vehicle|fahrzeug):(.*)$/.exec(ref);
    const fz = fzMatch ? fzMatch[1] : "";
    const kind = (cat === "ausgleich" || cat === "settlement") ? "settlement" : (fz ? "vehicle-log" : "expense");
    const n = getStr(rec, "item") ? getStr(rec, "item").split("\n").filter(Boolean).length : 0;
    record(familyId, who, kind, fundId, cat.slice(0, 20), info.meta.name || "Fund", [{
        id: rec.id, t: title, b: amount, z: load || (n ? n + " Artikel" : ""), f: fz,
        k: "expense:" + rec.id, d: getStr(rec, "date"),
    }], { recipients: recipients });
}

// ---------------------------------------------------------------------------------------------
// Fund data saved (from pinn-funds.js#saveData): new contracts and vehicles
// ---------------------------------------------------------------------------------------------
function fundDataSaved(meta, oldData, newData, user) {
    if (!meta || !user || !oldData || !newData || typeof oldData !== "object" || typeof newData !== "object") return;
    const who = authInfo(user);
    let ids = [];
    try { ids = require(`${__hooks}/pinn-funds.js`).memberUserIds(meta); } catch (e) { ids = []; }
    const recipients = ids.filter(id => id !== who.id);
    if (!recipients.length) return;
    const familyId = meta.family;
    const name = meta.name || "Fund";
    if (Array.isArray(oldData.contracts)) {
        const had = byId(oldData.contracts);
        const fresh = arr(newData.contracts).filter(c => c && c.id && !had[c.id])
            .map(c => ({ id: c.id, t: cleanText(c.name, 100) || cleanText(c.provider, 100) || "Vertrag", z: c.provider && c.name ? cleanText(c.provider, 60) : "", k: "contract:" + c.id }));
        if (fresh.length && fresh.length <= 20) record(familyId, who, "contract", meta.id, "", name, fresh, { recipients: recipients });
    }
    if (Array.isArray(oldData.vehicles)) {
        const had = byId(oldData.vehicles);
        const fresh = arr(newData.vehicles).filter(v => v && v.id && !had[v.id])
            .map(v => ({ id: v.id, t: cleanText(v.name, 80) || [v.make, v.model].filter(Boolean).join(" ") || "Fahrzeug", z: cleanText(v.plate, 20).toUpperCase(), k: "vehicle:" + v.id }));
        if (fresh.length && fresh.length <= 10) record(familyId, who, "vehicle", meta.id, "", name, fresh, { recipients: recipients });
    }
}

// ---------------------------------------------------------------------------------------------
// Document newly filed (from notices.pb.js, after creating it via the collection API)
// Recipients: profiles of the family (no guests), restricted to "visible" and the fund
// ---------------------------------------------------------------------------------------------
function documentCreated(rec, auth) {
    if (!rec || !auth) return;
    const familyId = getStr(rec, "family");
    if (!familyId || getStr(auth, "family") !== familyId) return;
    const who = authInfo(auth);
    let users = [];
    try { users = $app.findRecordsByFilter("profiles", "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { users = []; }
    let ids = users.filter(u => getStr(u, "role") !== "guest" && getStr(u, "role") !== "main_admin").map(u => u.id);
    const vis = getStr(rec, "visible").split(",").map(x => x.trim()).filter(Boolean);
    if (vis.length) ids = ids.filter(id => vis.indexOf(id) >= 0);
    const fundId = getStr(rec, "fund");
    if (fundId) {
        const info = fundInfo(familyId, fundId);
        const allowed = info ? info.userIds : [];
        ids = ids.filter(id => allowed.indexOf(id) >= 0);
    }
    ids = ids.filter(id => id !== who.id);
    if (!ids.length) return;
    const title = cleanText(getStr(rec, "title"), 120) || "Dokument";
    record(familyId, who, "document", "documents", "", "Dokumente", [{
        id: rec.id, t: title, z: cleanText(getStr(rec, "category"), 40), k: "document:" + rec.id,
    }], { recipients: ids });
}

// ---------------------------------------------------------------------------------------------
// Retrieval for the app: notices of the last 3 days, without the own ones - only what is meant for this profile;
// family notices about things for which the profile already has a push message in the
// bell are dropped (key k)
// ---------------------------------------------------------------------------------------------
function listFor(familyId, userId, opts) {
    const V = vocab();
    const old = !!(opts && opts.former);   // former route address: former kinds/targets/types
    const out1 = (kind, v) => old ? V.former(kind, v) : V.value(kind, v);
    const pushTag = (t) => old ? V.formerTag(t) : V.tag(t);
    if (!familyId) return [];
    if (!ready()) return [];
    const me = String(userId || "");
    const now = Date.now();
    let recs = [];
    try {
        recs = $app.findRecordsByFilter(COL,
            "family = {:f} && who != {:w} && updated >= {:s} && (recipients = '' || recipients ~ {:me}) && (until = 0 || until > {:n})",
            "-updated", 100, 0,
            { f: familyId, w: me, s: pbDate(now - SHOW_MS), me: "," + me + ",", n: now });
    } catch (e) {
        // Fallback in case the new fields are (still) missing
        try {
            recs = $app.findRecordsByFilter(COL, "family = {:f} && who != {:w} && updated >= {:s}", "-updated", 80, 0,
                { f: familyId, w: me, s: pbDate(now - SHOW_MS) });
        } catch (e2) { recs = []; }
    }
    const pushKeys = {};
    recs.forEach(r => {
        if (r.getString("kind") !== "push") return;
        readEntries(r).forEach(x => { if (x && x.k) pushKeys[dkNew(x.k)] = 1; });
    });
    const out = [];
    recs.forEach(r => {
        const kind = r.getString("kind");
        let entries = readEntries(r);
        let count = r.getInt("count");
        if (kind !== "push") {
            const before = entries.length;
            entries = entries.filter(x => !(x && x.k && pushKeys[dkNew(x.k)]));
            if (!entries.length && before) return; // everything is already there as a personal message
            count = Math.max(entries.length, count - (before - entries.length));
        }
        out.push({
            id: r.id,
            kind: out1("noticeKind", kind),
            // a push notice: target and type are the tag of the push message (English since stage F2b; a former address
            // gets the former tag)
            target: kind === "push" ? pushTag(r.getString("target")) : out1("noticeTarget", r.getString("target")),
            type: kind === "push" ? (pushTag(r.getString("target")).split("-")[0] || r.getString("type")).slice(0, 20)
                : (old ? V.former("noticeType", r.getString("type")) : V.value("noticeType", V.value("listType", r.getString("type")))),
            who: r.getString("who"),
            member: r.getString("member"),
            name: r.getString("name"),
            title: r.getString("title"),
            text: getStr(r, "text"),
            link: old ? V.formerLink(getStr(r, "link")) : V.link(getStr(r, "link")),
            count: count,
            entries: entries.slice(0, 12).map(x => (x && x.k ? Object.assign({}, x, { k: dkNew(x.k) }) : x)),
            time: parseDate(r.getString("updated")),
        });
    });
    return out;
}

module.exports = {
    ensureSchema, afterSave, taskCreated, taskDone, eventCreated, termKey, listFor,
    pushMirror, updateNotice, updateNoticeClear, expenseCreated, fundDataSaved, documentCreated, COL,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    kasseDataSaved: module.exports.fundDataSaved
});
