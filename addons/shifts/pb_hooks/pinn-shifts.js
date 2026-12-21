// pb_hooks/pinn-shifts.js
// Add-on "shifts" (shift planner; until add-on 2.0.0 "dienstplan" with pinn-dienste.js). Not a *.pb.js file: it is only pulled in with
// require() (routes and schedule in shifts.pb.js). Started by the pinn. user Blacky25 as a private add-on (1.x), public since 2.0.0 of
// "dienstplan" (pinn. 1.188.0).
//
// - Every profile (no guests; children too) defines its own shift types and puts them onto days. Only the owner changes
//   a plan. Who else may look at it is set by the owner: everyone of the family (default) or chosen profiles.
// - The plan is the original. Its entries are written ONE WAY into one calendar the owner picks (own pinn. calendar,
//   iCloud, Google or CalDAV) through the calendar functions of pinn. (pinn-calendars.js createEvent / deleteEvent - only
//   used, never changed), so they also show up on phones. Changes made in a calendar app do not come back.
//   In pinn. itself the add-on shows the plan by its own (layer button in the calendar, page "Shift plan"): the written
//   events carry the UID "pinn-dienst-<entry id>" (kept from version 2.x of "dienstplan" – the events in the calendars of the
//   families carry it) and are hidden there, so nothing appears twice.
// - The written event gets the line "<Assigned>: <family member of the profile>" in the language of the profile
//   (PINN_TEXTKERN.assign), so pinn. puts it next to that person (timeline, split view). "person" in the data = the
//   name last written; when it changes (member linked or renamed) all entries are written again.
// - Data: collection "shift_plans" (one record per profile: family, owner, data; until 2.0.0 "dienstplaene" with familie, besitzer,
//   daten – pinn. 2.0.3 renames it when the add-on is updated, see "former" in addon.json). The keys inside "data" are English since
//   2.0.0; a plan in the former form (German keys, written by version 2.x of "dienstplan") is converted when it is read (toNew).
//   Until "dienstplan" 2.0.0 the data lay in pb_data/pinn_dienste/<profile ID>.json - it is taken over once (the files stay).
//      data: { calendar, person, templates: [type], entries: [entry], share: { all, ids }, display, layer,
//              pending: { <entry id>_<calendar id>: wish }, error, adopted ("1.x" = taken over from the private add-on) }
//      type:  { id, name, short, icon, kind: "shift"|"extra"|"off", from, to, pause, color, note, hidden }
//      entry: { id, date, template, name, short, icon, kind, from, to, pause, color, note, cal, custom }
//      from/to empty = all day, to <= from = until the next day
//      display = how shifts are shown in the calendar: "icon" | "text" | "both" (text = the short name) – kept for older apps,
//                derived from symbol
//      symbol  = the icon is shown in the calendar, textKind = "short" (short name) | "name" (written out)
//      night   = shifts past midnight: "start" (only on the day they begin, default) | "both" (on both days)
//      view    = view the page opens with: "day" | "week" | "month" (default) | "year"
//      layer   = the layer button of the calendar is on (shifts shown in the calendar of pinn.)
// - Calendar writes are queued in "pending" - the newest wish for an entry replaces the older one. They are sent shortly after
//   a change and every minute until they succeed.
// - Refused requests throw an Error with an English text and a code (err.pinnCode); the app shows its own text for the code.

const COL = "shift_plans";
const COL_FORMER = "dienstplaene";   // until 2.0.0
const VIEWS = ["day", "week", "month", "year"];
const OLD_DIR = "/pb_data/pinn_dienste";
const MAX_TEMPLATES = 40;
const MAX_ENTRIES = 5000;
const MAX_RANGE_DAYS = 800;
const MAX_ROTATION_DAYS = 365;
const RUN_MS = 20 * 1000;
const DATA_MAX = 4 * 1024 * 1024;
const ID = /^[a-z0-9]{12}$/;
const DISPLAY = ["icon", "text", "both"];

function findCol(name) { try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; } }
function calendarLib() { return require(`${__hooks}/pinn-calendars.js`); }
function newId() { return $security.randomStringWithAlphabet(12, "abcdefghijklmnopqrstuvwxyz0123456789"); }
function plain(v) { return JSON.parse(JSON.stringify(v == null ? null : v)); }

// ---------------------------------------------------------------------------------------------
// Collection (set up by the add-on itself, also while it is switched off)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) return true;
    // the collection "dienstplaene" of an installation from before 2.0.0 gets its English name first (pinn-addons.js, manifest "former")
    try { if (findCol(COL_FORMER) && require(`${__hooks}/pinn-addons.js`).adoptFormerData("shifts") && findCol(COL)) return true; } catch (err) { console.log("[Shifts] Renaming the former collection failed: " + err.message); }
    if (findCol(COL_FORMER)) { console.log("[Shifts] The collection \"" + COL_FORMER + "\" still has its former name - set up again after the next update of the add-on."); return false; }
    const fam = findCol("families");
    if (!fam) { console.log("[Shifts] Collection \"families\" missing - set up at the next start."); return false; }
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                { name: "owner", type: "text", max: 40, required: true },
                { name: "data", type: "json", maxSize: DATA_MAX },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_shift_plans_owner` ON `" + COL + "` (`owner`)", "CREATE INDEX `idx_shift_plans_family` ON `" + COL + "` (`family`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Shifts] Collection \"" + COL + "\" created.");
        return true;
    } catch (err) {
        console.log("[Shifts] Could not create the collection: " + err.message);
        return false;
    }
}

function record(userId) {
    try { return $app.findFirstRecordByFilter(COL, "owner = {:u}", { u: String(userId) }); } catch (e) { return null; }
}
function readJsonValue(v) {
    if (v == null) return null;
    if (typeof v === "string") { try { return JSON.parse(v); } catch (e) { return null; } }
    // a json field read with get() is a byte list in PocketBase (types.JSONRaw), never a plain object
    if (typeof v === "object" && typeof v.length === "number") {
        try { return JSON.parse(require(`${__hooks}/calendar-sync.js`).bytesToText(v)); } catch (e) { return null; }
    }
    try { return plain(v); } catch (e) { return null; }
}
// The stored plan of a record. Since 2.0.1 read as text (getString): get() gives bytes for a json field, and 2.0.0 took
// them for an empty plan - every change and the schedule then wrote an empty plan back (reported on GitHub).
function dataOf(rec) {
    let d = null;
    try { d = readJsonValue(rec.getString("data")); } catch (e) { d = null; }
    if (!d || typeof d !== "object" || Array.isArray(d)) { try { d = readJsonValue(rec.get("data")); } catch (e) { d = null; } }
    return d && typeof d === "object" && !Array.isArray(d) ? toNew(d) : null;
}
// A plan in the former form (German keys and values, "dienstplan" 2.x, the files of the private add-on) -> the English one.
// A plan that is English already is returned unchanged.
const FORMER_TOP = { familie: "family", kalender: "calendar", vorlagen: "templates", eintraege: "entries", teilen: "share", anzeige: "display",
    textArt: "textKind", nacht: "night", ansicht: "view", ebene: "layer", offen: "pending", fehler: "error", uebernommen: "adopted" };
const FORMER_ITEM = { kuerzel: "short", art: "kind", von: "from", bis: "to", farbe: "color", notiz: "note", versteckt: "hidden", datum: "date",
    vorlage: "template", angepasst: "custom" };
const FORMER_VALUES = { kind: { dienst: "shift", zusatz: "extra", frei: "off" }, display: { beides: "both" }, textKind: { kuerzel: "short" },
    night: { beide: "both" } };
function renamed(o, map) {
    if (!o || typeof o !== "object" || Array.isArray(o)) return o;
    const out = {};
    Object.keys(o).forEach(k => { const n = map[k] || k; if (!(n in out) || n === k) out[n] = o[k]; });
    Object.keys(FORMER_VALUES).forEach(k => { if (typeof out[k] === "string" && FORMER_VALUES[k][out[k]]) out[k] = FORMER_VALUES[k][out[k]]; });
    return out;
}
function toNew(d) {
    if (!d || typeof d !== "object" || Array.isArray(d)) return d;
    if (!Object.keys(FORMER_TOP).some(k => k in d)) return d;
    const out = renamed(d, FORMER_TOP);
    ["templates", "entries"].forEach(k => { if (Array.isArray(out[k])) out[k] = out[k].map(x => renamed(x, FORMER_ITEM)); });
    if (out.share && typeof out.share === "object") out.share = { all: out.share.all !== undefined ? out.share.all : out.share.alle, ids: out.share.ids };
    if (out.pending && typeof out.pending === "object") Object.keys(out.pending).forEach(k => { out.pending[k] = renamed(out.pending[k], { datum: "date" }); });
    return out;
}
function normalize(d, familyId) {
    d = toNew(d && typeof d === "object" ? d : {});
    return {
        family: String(familyId),
        calendar: String(d.calendar || ""),
        person: typeof d.person === "string" ? d.person : undefined,
        templates: Array.isArray(d.templates) ? d.templates : [],
        entries: Array.isArray(d.entries) ? d.entries : [],
        share: d.share && typeof d.share === "object" ? { all: d.share.all !== false, ids: Array.isArray(d.share.ids) ? d.share.ids.map(String).filter(x => /^[A-Za-z0-9]{1,30}$/.test(x)) : [] } : { all: true, ids: [] },
        display: DISPLAY.indexOf(d.display) >= 0 ? d.display : "both",
        symbol: typeof d.symbol === "boolean" ? d.symbol : d.display !== "text",
        textKind: d.textKind === "name" ? "name" : "short",
        night: d.night === "both" ? "both" : "start",
        view: VIEWS.indexOf(d.view) >= 0 ? d.view : "month",
        layer: !!d.layer,
        pending: d.pending && typeof d.pending === "object" && !Array.isArray(d.pending) ? d.pending : {},
        error: String(d.error || ""),
        adopted: d.adopted ? String(d.adopted) : undefined,
    };
}
function load(userId, familyId) {
    const rec = record(userId);
    if (!rec || rec.getString("family") !== String(familyId)) return normalize(null, familyId);
    return normalize(dataOf(rec), familyId);
}
function write(userId, familyId, d) {
    let rec = record(userId);
    if (!rec) {
        const col = findCol(COL);
        if (!col) throw fail("not_set_up", "The shift plan is not set up on the server yet.");
        rec = new Record(col);
        rec.set("owner", String(userId));
    }
    rec.set("family", String(familyId));
    rec.set("data", d);
    $app.save(rec);
}

// Requests of the same profile run one after another (read - change - write)
function locked(key, fn) {
    const store = $app.store();
    const to = Date.now() + 8000;
    while (Date.now() < to) {
        const t = Number(store.get(key) || 0);
        if (!t || Date.now() - t > 15000) break;
        try { sleep(60); } catch (e) { break; }
    }
    store.set(key, Date.now());
    try { return fn(); } finally { store.remove(key); }
}
function change(userId, familyId, fn) {
    return locked("pinnShifts:" + userId, () => {
        const d = load(userId, familyId);
        const out = fn(d);
        write(userId, familyId, d);
        return out;
    });
}

// Plans of the private add-on (until 2.0.0, files in pb_data/pinn_dienste) are taken over once.
// Repair since 2.0.1: 2.0.0 read its own data as empty and wrote empty plans back a minute after taking them over. A plan
// without the mark "adopted" (until 2.0.0 "uebernommen"), without shifts and without entries is taken over from its old file once more (the files
// are never deleted); afterwards the mark keeps a plan emptied on purpose from coming back.
function textOf(path) { return require(`${__hooks}/calendar-sync.js`).bytesToText($os.readFile(path)); }
function emptiedBy200(rec) {
    const d = dataOf(rec) || {};
    if (d.adopted) return false;
    return !(Array.isArray(d.templates) && d.templates.length) && !(Array.isArray(d.entries) && d.entries.length);
}
function migrateFiles() {
    if (!findCol(COL)) return 0;
    let list = [];
    try { list = $os.readDir(OLD_DIR); } catch (e) { return 0; }
    let n = 0, again = 0;
    list.map(x => String(x.name())).filter(name => /^[A-Za-z0-9_-]+\.json$/.test(name)).forEach(name => {
        const userId = name.replace(/\.json$/, "");
        const had = record(userId);
        if (had && !emptiedBy200(had)) return;
        try {
            const old = toNew(JSON.parse(textOf(OLD_DIR + "/" + name)));
            if (!old || !old.family) return;
            const d = normalize(old, old.family);
            if (had && !d.templates.length && !d.entries.length) return;   // nothing to bring back
            d.adopted = "1.x";
            // calendar wishes that were still waiting
            try {
                $os.readDir(OLD_DIR + "/" + userId + ".sync").map(x => String(x.name())).filter(f => /\.json$/.test(f)).forEach(f => {
                    try { d.pending[f.replace(/\.json$/, "")] = JSON.parse(textOf(OLD_DIR + "/" + userId + ".sync/" + f)); } catch (e) { /* skip */ }
                });
            } catch (e) { /* no queue */ }
            d.entries.forEach(e => { if (!e.icon) e.icon = ""; });
            d.templates.forEach(v => { if (!v.icon) v.icon = ""; });
            write(userId, old.family, d);
            if (had) again++; else n++;
        } catch (err) { console.log("[Shifts] Could not take over " + name + ": " + err.message); }
    });
    if (n) console.log("[Shifts] " + n + " plan(s) of the former private add-on taken over.");
    if (again) console.log("[Shifts] " + again + " plan(s) emptied by version 2.0.0 restored from the former private add-on.");
    return n + again;
}

// ---------------------------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------------------------
function profileRecord(userId) { try { return $app.findRecordById("profiles", userId); } catch (e) { return null; } }
// Name of the family member linked to the profile, spelled like pinn. matches it. "" = none linked, null = cannot be told now
function person(userId) {
    try {
        const u = profileRecord(userId);
        if (!u) return null;
        const mid = u.getString("member");
        if (!mid) return "";
        const data = require(`${__hooks}/pinn-users.js`).loadFamilyDataFor(u.getString("family")) || {};
        const m = (data.members || []).find(x => x && x.id === mid);
        if (!m) return null;
        return String((m.displayMode === "role" && m.role) || m.name || "").replace(/[,\r\n]/g, " ").trim();
    } catch (e) { return null; }
}
function langOf(userId) {
    try { const u = profileRecord(userId); return u ? require(`${__hooks}/pinn-pushtext.js`).langOfUser(u) : "de"; } catch (e) { return "de"; }
}
// "Today" in the time zone of the profile (pinn-time.js), never UTC
function todayFor(userId, familyId) {
    try { return require(`${__hooks}/pinn-time.js`).clockOfUser(userId, familyId).wall(Date.now()).iso; } catch (e) { return new Date().toISOString().slice(0, 10); }
}
function maySee(d, ownerId, viewerId) {
    if (ownerId === viewerId) return true;
    return d.share.all || d.share.ids.indexOf(viewerId) >= 0;
}

// ---------------------------------------------------------------------------------------------
// Checking input (a refused value throws an English text with a code – the app shows its own text, DP_ERRS in js/shifts.js)
function fail(code, text) { const err = new Error(text); err.pinnCode = code; return err; }
// ---------------------------------------------------------------------------------------------
const clip = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
const clipLong = (v) => String(v == null ? "" : v).replace(/\r/g, "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 1000);
function icon(v) { return String(v == null ? "" : v).replace(/[\u0000- <>&"'`\\]/g, "").slice(0, 8); }
function clockTime(v) {
    const s = String(v || "").trim();
    if (!s) return "";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw fail("time", "Please give the time as HH:MM.");
    return s;
}
function times(v) {
    const from = clockTime(v.from), to = clockTime(v.to);
    if (!from !== !to) throw fail("both_times", "Please give the start and the end – or leave both empty (all day).");
    return { from: from, to: to };
}
function validDate(v) {
    const s = String(v || "");
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T00:00:00Z") : null;
    if (!d || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw fail("date", "Invalid date.");
    return s;
}
function plusDays(iso, n) { const x = new Date(iso + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function daysBetween(a, b) { return Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 86400000); }
function pause(v) { const n = Math.round(Number(v)); return isFinite(n) && n > 0 ? Math.min(n, 600) : 0; }
function cleanColor(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || "")) ? String(v) : "#2F4B41"; }
function cleanKind(v) { return v === "extra" || v === "off" ? v : "shift"; }

// ---------------------------------------------------------------------------------------------
// Calendar queue
// ---------------------------------------------------------------------------------------------
function withAssignLine(note, line) {
    const n = note || "";
    if (!line) return n;
    try { if (require(`${__hooks}/pinn-textcore.js`).assign.parse(n).found) return n; } catch (e) { /* add the line */ }
    return (n ? n + "\n\n" : "") + line;
}
function eventOf(e, calId, line) {
    const allDay = !e.from;
    const title = (e.short && e.short !== e.name ? e.short + " · " + e.name : e.name);
    return {
        calendarName: "pinn:" + calId,
        title: (e.icon ? e.icon + " " : "") + title,
        startDate: e.date, endDate: !allDay && e.to <= e.from ? plusDays(e.date, 1) : e.date,
        allDay: allDay, startTime: e.from, endTime: e.to, notes: withAssignLine(e.note, line),
        clientUid: "pinn-dienst-" + e.id,
    };
}
function assignLine(userId, who) {
    if (!who) return "";
    try { return require(`${__hooks}/pinn-textcore.js`).assign.line(langOf(userId), [who]); } catch (e) { return "Assigned: " + who; }
}
function queueWish(userId, d, entry, calId, op, who) {
    if (!calId) return;
    d.pending[entry.id + "_" + calId] = { op: op, cal: calId, uid: "pinn-dienst-" + entry.id, date: entry.date, ev: op === "put" ? eventOf(entry, calId, assignLine(userId, who)) : null, v: newId() };
}
function writeEntry(userId, d, entry) { // create or change in the chosen calendar
    if (entry.cal && entry.cal !== d.calendar) queueWish(userId, d, entry, entry.cal, "del");
    entry.cal = d.calendar;
    const who = person(userId);
    queueWish(userId, d, entry, entry.cal, "put", who === null ? d.person : who);
}
function perform(auth, w) {
    const K = calendarLib();
    const e = { auth: auth }; // the calendar functions only look at the signed-in profile
    if (w.op === "put") { K.createEvent(e, w.ev); return; }
    let rec = null;
    try { rec = $app.findFirstRecordByFilter("calendar_events", "calendar = {:k} && uid = {:u}", { k: w.cal, u: w.uid }); } catch (err) { rec = null; }
    if (rec) K.deleteEvent(e, "pinn-termin:" + rec.id);
}

// Sends the waiting calendar writes of a profile -> { pending, error }
function sync(userId) {
    const key = "pinnShiftsSync:" + userId;
    const store = $app.store();
    const since = Number(store.get(key) || 0);
    const rec = record(userId);
    if (!rec) return { pending: 0, error: "" };
    const familyId = rec.getString("family");
    if (since && Date.now() - since < 3 * 60 * 1000) { const d = load(userId, familyId); return { pending: Object.keys(d.pending).length, error: d.error }; }
    store.set(key, Date.now());
    try {
        const d0 = load(userId, familyId);
        const names = Object.keys(d0.pending).sort();
        if (!names.length) return { pending: 0, error: "" };
        const auth = profileRecord(userId);
        if (!auth) return { pending: names.length, error: "" };
        const done = {};
        let error = "";
        const until = Date.now() + RUN_MS;
        for (let i = 0; i < names.length && Date.now() < until; i++) {
            const w = d0.pending[names[i]];
            if (!w || typeof w !== "object") { done[names[i]] = ""; continue; }
            try {
                perform(auth, w);
                done[names[i]] = w.v;
            } catch (err) {
                error = String(w.date) + ": " + err.message;
                // the calendar is gone: this wish can never be fulfilled
                if (err.pinnCode === "calendar_missing" || /Calendar not found|Kalender wurde nicht gefunden/.test(err.message)) done[names[i]] = w.v;
            }
        }
        // only remove what was sent and was not replaced by a newer wish in the meantime
        return change(userId, familyId, d => {
            Object.keys(done).forEach(k => { if (d.pending[k] && (!done[k] || d.pending[k].v === done[k])) delete d.pending[k]; });
            d.error = Object.keys(d.pending).length ? error : "";
            return { pending: Object.keys(d.pending).length, error: d.error };
        });
    } finally {
        store.remove(key);
    }
}

// Writes all calendar entries of a profile again when its person changed (every entry stays in its calendar)
function followPerson(rec) {
    const userId = rec.getString("owner");
    const familyId = rec.getString("family");
    const d = load(userId, familyId);
    const who = person(userId);
    if (who === null || (d.person || "") === who) return;
    change(userId, familyId, fresh => {
        fresh.entries.filter(e => e.cal).forEach(e => queueWish(userId, fresh, e, e.cal, "put", who));
        fresh.person = who;
    });
}

// Every minute
function run() {
    if (!findCol(COL)) return;
    let recs = [];
    try { recs = $app.findRecordsByFilter(COL, "id != ''", "", 0, 0); } catch (e) { return; }
    const until = Date.now() + 45 * 1000;
    recs.forEach(rec => { try { followPerson(rec); } catch (e) { console.log("[Shifts] Assignment: " + e.message); } });
    recs.forEach(rec => {
        if (Date.now() >= until) return;
        const d = dataOf(rec) || {};
        if (!d.pending || !Object.keys(d.pending).length) return;
        try { sync(rec.getString("owner")); } catch (e) { console.log("[Shifts] Calendar: " + e.message); }
    });
}

// ---------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------
function entryJson(e) {
    return { id: e.id, date: e.date, template: e.template, name: e.name, short: e.short, icon: e.icon || "", kind: e.kind, from: e.from, to: e.to, pause: e.pause, color: e.color, note: e.note, custom: !!e.custom };
}
function calendarInfo(familyId, auth, d) {
    if (!d.calendar) return null;
    let rec = null;
    try { rec = $app.findRecordById("calendars", d.calendar); } catch (e) { rec = null; }
    if (!rec || rec.getString("family") !== String(familyId)) return { id: d.calendar, found: false };
    let foreign = 0;
    try { foreign = $app.findRecordsByFilter("calendar_events", "calendar = {:k} && uid !~ 'pinn-dienst-'", "", 0, 0, { k: d.calendar }).length; } catch (e) { foreign = 0; }
    // other plans of the family that write into the same calendar
    let others = 0;
    try {
        $app.findRecordsByFilter(COL, "family = {:f} && owner != {:u}", "", 0, 0, { f: String(familyId), u: auth.id }).forEach(r => {
            const x = dataOf(r) || {};
            if (x.calendar === d.calendar) others++;
        });
    } catch (e) { others = 0; }
    return { id: d.calendar, found: true, name: rec.getString("name"), shared: rec.getBool("shared"), source: rec.getString("source"), foreign: foreign, others: others };
}
// profile: [{ id, name, mitglied }] of the family without guests (the signed-in one included)
function plan(familyId, auth, from, to, profiles) {
    const userId = auth.id;
    from = validDate(from); to = validDate(to);
    if (to < from || daysBetween(from, to) > MAX_RANGE_DAYS) throw fail("range", "Invalid period.");
    const inRange = (d) => d.entries.filter(e => e.date >= plusDays(from, -1) && e.date <= to)
        .sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from)).map(entryJson);
    const mine = load(userId, familyId);
    const me = profiles.find(p => p.id === userId) || { id: userId, name: "", member: "" };
    const people = [{ id: userId, name: me.name, member: me.member || "", mine: true, entries: inRange(mine) }];
    profiles.filter(p => p.id !== userId).forEach(p => {
        const d = load(p.id, familyId);
        if (!d.entries.length || !maySee(d, p.id, userId)) return;
        people.push({ id: p.id, name: p.name, member: p.member || "", mine: false, entries: inRange(d) });
    });
    return {
        from: from, to: to, today: todayFor(userId, familyId),
        me: {
            templates: mine.templates, calendar: mine.calendar, calendarInfo: calendarInfo(familyId, auth, mine),
            share: mine.share, display: mine.display, symbol: mine.symbol, textKind: mine.textKind, night: mine.night, view: mine.view, layer: mine.layer,
            pending: Object.keys(mine.pending).length, error: Object.keys(mine.pending).length ? mine.error : "",
        },
        people: people,
        profiles: profiles.filter(p => p.id !== userId).map(p => ({ id: p.id, name: p.name })),
    };
}

// ---------------------------------------------------------------------------------------------
// Changing (always the own plan)
// ---------------------------------------------------------------------------------------------
function templateOf(v) {
    const name = clip(v && v.name, 60);
    if (!name) throw fail("name", "Please give a name.");
    return Object.assign({
        id: "", name: name, short: clip(v.short, 12) || name.slice(0, 2), icon: icon(v.icon), kind: cleanKind(v.kind), pause: pause(v.pause),
        color: cleanColor(v.color), note: clipLong(v.note),
    }, times(v));
}
// follow = which entries of this type change along (times only where they were not changed by hand): "future" (from today on),
// "past" (before today), "all", or nothing (only new entries). true = "future" (apps of "dienstplan" until 2.0.1).
function saveTemplate(familyId, userId, v, follow) {
    if (follow === true) follow = "future";
    if (["future", "past", "all"].indexOf(follow) < 0) follow = "";
    const fresh = templateOf(v || {});
    const today = todayFor(userId, familyId);
    return change(userId, familyId, d => {
        const i = d.templates.findIndex(x => x.id === v.id);
        if (i < 0) {
            if (d.templates.length >= MAX_TEMPLATES) throw fail("too_many_templates", "At most " + MAX_TEMPLATES + " shifts.");
            fresh.id = newId();
            d.templates.push(fresh);
            return { id: fresh.id, changed: 0 };
        }
        const prev = d.templates[i];
        fresh.id = prev.id;
        fresh.hidden = !!prev.hidden;
        d.templates[i] = fresh;
        let n = 0;
        if (follow) {
            d.entries.filter(e => e.template === fresh.id && (follow === "all" || (follow === "future" ? e.date >= today : e.date < today))).forEach(e => {
                const before = JSON.stringify(eventOf(e, "x", ""));
                e.name = fresh.name; e.short = fresh.short; e.icon = fresh.icon; e.color = fresh.color; e.kind = fresh.kind;
                if (!e.custom) { e.from = fresh.from; e.to = fresh.to; e.pause = fresh.pause; e.note = fresh.note; }
                if (JSON.stringify(eventOf(e, "x", "")) !== before) { writeEntry(userId, d, e); n++; }
            });
        }
        return { id: fresh.id, changed: n };
    });
}
// How many entries from today on belong to a type (the app asks before they change along)
function futureCount(familyId, userId, id) {
    return affected(familyId, userId, id).future;
}
// Entries of a type from today on and before today (since 2.1.0 the app offers past and future ones)
function affected(familyId, userId, id) {
    const today = todayFor(userId, familyId);
    const list = load(userId, familyId).entries.filter(e => e.template === id);
    return { future: list.filter(e => e.date >= today).length, past: list.filter(e => e.date < today).length };
}
// The standard shifts (names in the language of the app, sent by it); only when the plan has none yet
function standard(familyId, userId, items) {
    return change(userId, familyId, d => {
        if (d.templates.length) return 0;
        (Array.isArray(items) ? items : []).slice(0, 10).forEach(v => {
            try { const fresh = templateOf(v); fresh.id = newId(); d.templates.push(fresh); } catch (e) { /* skip a broken one */ }
        });
        return d.templates.length;
    });
}
// Order of the shift types (the buttons); hidden: IDs of the hidden ones (not given = unchanged)
function orderTemplates(familyId, userId, ids, hidden) {
    const items = Array.isArray(ids) ? ids.map(String) : [];
    return change(userId, familyId, d => {
        const place = (v) => { const i = items.indexOf(v.id); return i < 0 ? items.length : i; };
        d.templates = d.templates.map((v, i) => ({ v: v, i: i })).sort((a, b) => place(a.v) - place(b.v) || a.i - b.i).map(x => x.v);
        if (Array.isArray(hidden)) d.templates.forEach(v => { v.hidden = hidden.indexOf(v.id) !== -1; });
    });
}
// The entries stay
function deleteTemplate(familyId, userId, id) {
    return change(userId, familyId, d => { d.templates = d.templates.filter(x => x.id !== id); });
}

function removeEntry(userId, d, e) {
    queueWish(userId, d, e, e.cal, "del");
    d.entries = d.entries.filter(x => x.id !== e.id);
}
function newEntry(v, day) {
    return { id: newId(), date: day, template: v.id, name: v.name, short: v.short, icon: v.icon || "", kind: v.kind, from: v.from, to: v.to, pause: v.pause, color: v.color, note: v.note, cal: "", custom: false };
}
// Put a type on a day: the same type again removes it; a shift or "free" replaces the other shift / "free" of that day,
// an extra entry is added
function stampDay(familyId, userId, day, templateId) {
    const when = validDate(day);
    return change(userId, familyId, d => {
        const v = d.templates.find(x => x.id === templateId);
        if (!v) throw fail("gone", "This shift does not exist any more.");
        const onDay = d.entries.filter(e => e.date === when);
        const same = onDay.filter(e => e.template === v.id);
        if (same.length) { same.forEach(e => removeEntry(userId, d, e)); return; }
        if (v.kind !== "extra") onDay.filter(e => e.kind !== "extra").forEach(e => removeEntry(userId, d, e));
        if (d.entries.length >= MAX_ENTRIES) throw fail("too_many", "Too many entries – please delete old ones.");
        const e = newEntry(v, when);
        d.entries.push(e);
        writeEntry(userId, d, e);
    });
}
// Times and note of one entry
function saveEntry(familyId, userId, body) {
    const z = times(body);
    return change(userId, familyId, d => {
        const e = d.entries.find(x => x.id === body.id);
        if (!e) throw fail("gone", "This entry does not exist any more.");
        e.from = z.from; e.to = z.to; e.note = clipLong(body.note); e.custom = true;
        writeEntry(userId, d, e);
    });
}
function deleteEntry(familyId, userId, id) {
    return change(userId, familyId, d => {
        const e = d.entries.find(x => x.id === id);
        if (e) removeEntry(userId, d, e);
    });
}

// Rotation: the days from…to (the pattern, e.g. 5 weeks) are repeated from the day after "to" until "until" (at most 365
// days). mode: "check" = only count the days that already have a shift or "off"; "overwrite" = those days take
// the pattern (an empty day of the pattern clears them; extra entries stay); "empty" = only days without a shift are filled.
function rotation(familyId, userId, body) {
    const from = validDate(body.from), to = validDate(body.to), until = validDate(body.until);
    const span = daysBetween(from, to) + 1;
    if (span < 1 || span > MAX_ROTATION_DAYS) throw fail("rhythm", "The rhythm has to be between 1 and 365 days long.");
    const start = plusDays(to, 1);
    const days = daysBetween(start, until) + 1;
    if (days < 1) throw fail("rotation_end", "The end has to come after the rhythm.");
    if (days > MAX_ROTATION_DAYS) throw fail("rotation_max", "At most 365 days at a time.");
    const mode = ["check", "overwrite", "empty"].indexOf(body.mode) >= 0 ? body.mode : "check";
    const compute = (d) => {
        const pattern = {};
        d.entries.filter(e => e.date >= from && e.date <= to).forEach(e => { (pattern[e.date] = pattern[e.date] || []).push(e); });
        if (!Object.keys(pattern).length) throw fail("rotation_empty", "Nothing is entered in the rhythm yet.");
        let occupied = 0, fresh = 0;
        const plan = [];
        for (let i = 0; i < days; i++) {
            const day = plusDays(start, i);
            const source = pattern[plusDays(from, i % span)] || [];
            const existing = d.entries.filter(e => e.date === day && e.kind !== "extra");
            if (existing.length) occupied++;
            plan.push({ day: day, source: source, existing: existing });
            fresh += source.length;
        }
        return { plan: plan, occupied: occupied, fresh: fresh };
    };
    if (mode === "check") {
        const r = compute(load(userId, familyId));
        return { days: days, occupied: r.occupied, entries: r.fresh };
    }
    return change(userId, familyId, d => {
        const r = compute(d);
        let n = 0;
        r.plan.forEach(p => {
            if (mode === "empty" && p.existing.length) return;
            p.existing.forEach(e => removeEntry(userId, d, e));
            p.source.forEach(q => {
                // an extra entry of the same type that already stands on the day is not added twice
                if (q.kind === "extra" && d.entries.some(e => e.date === p.day && e.template === q.template)) return;
                if (d.entries.length >= MAX_ENTRIES) throw fail("too_many", "Too many entries – please delete old ones.");
                const e = Object.assign(newEntry(q, p.day), { template: q.template, name: q.name, short: q.short, icon: q.icon || "", kind: q.kind, from: q.from, to: q.to, pause: q.pause, color: q.color, note: q.note, custom: !!q.custom });
                d.entries.push(e);
                writeEntry(userId, d, e);
                n++;
            });
        });
        return { days: days, occupied: r.occupied, entries: n };
    });
}

// Target calendar. Entries from the first day of the current month on move there ("" = none).
function chooseCalendar(familyId, auth, calId) {
    const id = String(calId || "");
    if (id) {
        const choice = calendarLib().listFor({ auth: auth }).find(c => c.id === id);
        if (!choice || choice.readOnly || !choice.mine) throw fail("calendar", "This calendar cannot be written to.");
    }
    const fromDay = todayFor(auth.id, familyId).slice(0, 8) + "01";
    return change(auth.id, familyId, d => {
        if (d.calendar === id) return;
        d.calendar = id;
        d.entries.filter(e => e.date >= fromDay).forEach(e => writeEntry(auth.id, d, e));
    });
}
// A new own calendar of pinn. ("for me"), chosen at once
function newCalendar(familyId, auth, name, colorValue) {
    const r = calendarLib().saveCalendar({ auth: auth }, { name: clip(name, 60) || "Shift plan", color: cleanColor(colorValue), shared: false });
    chooseCalendar(familyId, auth, r.id);
    return r.id;
}
// Who may look at the plan: { all } or { all: false, ids: [profile IDs of the family] }
function share(familyId, userId, body, profiles) {
    const allowed = profiles.filter(p => p.id !== userId).map(p => p.id);
    const all = body && body.all !== false;
    const ids = all ? [] : (Array.isArray(body && body.ids) ? body.ids.map(String) : []).filter(x => allowed.indexOf(x) >= 0);
    return change(userId, familyId, d => { d.share = { all: all, ids: ids }; });
}
// Display in the calendar, shifts past midnight and the layer button
function saveSettings(familyId, userId, body) {
    return change(userId, familyId, d => {
        if (!body) return;
        if (DISPLAY.indexOf(body.display) >= 0) { d.display = body.display; d.symbol = body.display !== "text"; }
        if (typeof body.symbol === "boolean") { d.symbol = body.symbol; d.display = body.symbol ? "both" : "text"; }
        if (body.textKind === "name" || body.textKind === "short") d.textKind = body.textKind;
        if (body.night === "start" || body.night === "both") d.night = body.night;
        if (VIEWS.indexOf(body.view) >= 0) d.view = body.view;
        if (typeof body.layer === "boolean") d.layer = body.layer;
    });
}

module.exports = {
    ensureSchema, migrateFiles, plan, saveTemplate, futureCount, affected, standard, deleteTemplate, orderTemplates, stampDay,
    saveEntry, deleteEntry, rotation, chooseCalendar, newCalendar, share, saveSettings, sync, run, ID, COL,
};
