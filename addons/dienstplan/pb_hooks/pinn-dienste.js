// pb_hooks/pinn-dienste.js
// Add-on "dienstplan" (shift planner). Not a *.pb.js file: it is only pulled in with require() (routes and schedule in
// dienste.pb.js). Started by the pinn. user Blacky25 as a private add-on (1.x), public since 2.0.0 (pinn. 1.188.0).
//
// - Every profile (no guests; children too) defines its own shift types and puts them onto days. Only the owner changes
//   a plan. Who else may look at it is set by the owner: everyone of the family (default) or chosen profiles.
// - The plan is the original. Its entries are written ONE WAY into one calendar the owner picks (own pinn. calendar,
//   iCloud, Google or CalDAV) through the calendar functions of pinn. (pinn-kalender.js createEvent / deleteEvent - only
//   used, never changed), so they also show up on phones. Changes made in a calendar app do not come back.
//   In pinn. itself the add-on shows the plan by its own (layer button in the calendar, page "Shift plan"): the written
//   events carry the UID "pinn-dienst-<entry id>" and are hidden there, so nothing appears twice.
// - The written event gets the line "<Assigned>: <family member of the profile>" in the language of the profile
//   (PINN_TEXTKERN.assign), so pinn. puts it next to that person (timeline, split view). "person" in the data = the
//   name last written; when it changes (member linked or renamed) all entries are written again.
// - Data: collection "dienstplaene" (one record per profile: familie, besitzer, daten). Until 2.0.0 the data lay in
//   pb_data/pinn_dienste/<profile ID>.json - it is taken over once (the files stay where they are).
//      daten: { kalender, person, vorlagen: [type], eintraege: [entry], teilen: { alle, ids }, anzeige, ebene,
//               offen: { <entry id>_<calendar id>: wish }, fehler, uebernommen ("1.x" = taken over from the private add-on) }
//      type:  { id, name, kuerzel, icon, art: "dienst"|"zusatz"|"frei", von, bis, pause, farbe, notiz, versteckt }
//      entry: { id, datum, vorlage, name, kuerzel, icon, art, von, bis, pause, farbe, notiz, cal, angepasst }
//      von/bis empty = all day, bis <= von = until the next day
//      anzeige = how shifts are shown in the calendar: "icon" | "text" | "beides" (text = the short name) – until 2.0.1; kept for
//                older apps, derived from symbol since 2.1.0
//      symbol  = the icon is shown in the calendar (since 2.1.0), textArt = "kuerzel" (short name) | "name" (written out)
//      nacht   = shifts past midnight: "start" (only on the day they begin, default) | "beide" (on both days)
//      ansicht = view the page opens with: "day" | "week" | "month" (default) | "year" (since 2.2.0)
//      ebene   = the layer button of the calendar is on (shifts shown in the calendar of pinn.)
// - Calendar writes are queued in "offen" - the newest wish for an entry replaces the older one. They are sent shortly after
//   a change and every minute until they succeed.

const COL = "dienstplaene";
const ANSICHTEN = ["day", "week", "month", "year"];
const OLD_DIR = "/pb_data/pinn_dienste";
const MAX_VORLAGEN = 40;
const MAX_EINTRAEGE = 5000;
const MAX_RANGE_DAYS = 800;
const MAX_ROTATION_DAYS = 365;
const LAUF_MS = 20 * 1000;
const DATA_MAX = 4 * 1024 * 1024;
const ID = /^[a-z0-9]{12}$/;
const ANZEIGE = ["icon", "text", "beides"];

function findCol(name) { try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; } }
function kalenderLib() { return require(`${__hooks}/pinn-kalender.js`); }
function neueId() { return $security.randomStringWithAlphabet(12, "abcdefghijklmnopqrstuvwxyz0123456789"); }
function plain(v) { return JSON.parse(JSON.stringify(v == null ? null : v)); }

// ---------------------------------------------------------------------------------------------
// Collection (set up by the add-on itself, also while it is switched off)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) return true;
    const fam = findCol("familien");
    if (!fam) { console.log("[Dienstplan] Collection \"familien\" missing - set up at the next start."); return false; }
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "familie", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                { name: "besitzer", type: "text", max: 40, required: true },
                { name: "daten", type: "json", maxSize: DATA_MAX },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_dienstplaene_besitzer` ON `" + COL + "` (`besitzer`)", "CREATE INDEX `idx_dienstplaene_familie` ON `" + COL + "` (`familie`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Dienstplan] Collection \"" + COL + "\" created.");
        return true;
    } catch (err) {
        console.log("[Dienstplan] Could not create the collection: " + err.message);
        return false;
    }
}

function record(userId) {
    try { return $app.findFirstRecordByFilter(COL, "besitzer = {:u}", { u: String(userId) }); } catch (e) { return null; }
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
function datenOf(rec) {
    let d = null;
    try { d = readJsonValue(rec.getString("daten")); } catch (e) { d = null; }
    if (!d || typeof d !== "object" || Array.isArray(d)) { try { d = readJsonValue(rec.get("daten")); } catch (e) { d = null; } }
    return d && typeof d === "object" && !Array.isArray(d) ? d : null;
}
function normalize(d, familyId) {
    d = d && typeof d === "object" ? d : {};
    return {
        familie: String(familyId),
        kalender: String(d.kalender || ""),
        person: typeof d.person === "string" ? d.person : undefined,
        vorlagen: Array.isArray(d.vorlagen) ? d.vorlagen : [],
        eintraege: Array.isArray(d.eintraege) ? d.eintraege : [],
        teilen: d.teilen && typeof d.teilen === "object" ? { alle: d.teilen.alle !== false, ids: Array.isArray(d.teilen.ids) ? d.teilen.ids.map(String).filter(x => /^[A-Za-z0-9]{1,30}$/.test(x)) : [] } : { alle: true, ids: [] },
        anzeige: ANZEIGE.indexOf(d.anzeige) >= 0 ? d.anzeige : "beides",
        symbol: typeof d.symbol === "boolean" ? d.symbol : d.anzeige !== "text",
        textArt: d.textArt === "name" ? "name" : "kuerzel",
        nacht: d.nacht === "beide" ? "beide" : "start",
        ansicht: ANSICHTEN.indexOf(d.ansicht) >= 0 ? d.ansicht : "month",
        ebene: !!d.ebene,
        offen: d.offen && typeof d.offen === "object" && !Array.isArray(d.offen) ? d.offen : {},
        fehler: String(d.fehler || ""),
        uebernommen: d.uebernommen ? String(d.uebernommen) : undefined,
    };
}
function laden(userId, familyId) {
    const rec = record(userId);
    if (!rec || rec.getString("familie") !== String(familyId)) return normalize(null, familyId);
    return normalize(datenOf(rec), familyId);
}
function schreiben(userId, familyId, d) {
    let rec = record(userId);
    if (!rec) {
        const col = findCol(COL);
        if (!col) throw new Error("Der Dienstplan ist auf dem Server noch nicht eingerichtet.");
        rec = new Record(col);
        rec.set("besitzer", String(userId));
    }
    rec.set("familie", String(familyId));
    rec.set("daten", d);
    $app.save(rec);
}

// Requests of the same profile run one after another (read - change - write)
function gesperrt(key, fn) {
    const store = $app.store();
    const bis = Date.now() + 8000;
    while (Date.now() < bis) {
        const t = Number(store.get(key) || 0);
        if (!t || Date.now() - t > 15000) break;
        try { sleep(60); } catch (e) { break; }
    }
    store.set(key, Date.now());
    try { return fn(); } finally { store.remove(key); }
}
function aendern(userId, familyId, fn) {
    return gesperrt("pinnDienste:" + userId, () => {
        const d = laden(userId, familyId);
        const out = fn(d);
        schreiben(userId, familyId, d);
        return out;
    });
}

// Plans of the private add-on (until 2.0.0, files in pb_data/pinn_dienste) are taken over once.
// Repair since 2.0.1: 2.0.0 read its own data as empty and wrote empty plans back a minute after taking them over. A plan
// without the mark "uebernommen", without shifts and without entries is taken over from its old file once more (the files
// are never deleted); afterwards the mark keeps a plan emptied on purpose from coming back.
function textOf(path) { return require(`${__hooks}/calendar-sync.js`).bytesToText($os.readFile(path)); }
function emptiedBy200(rec) {
    const d = datenOf(rec) || {};
    if (d.uebernommen) return false;
    return !(Array.isArray(d.vorlagen) && d.vorlagen.length) && !(Array.isArray(d.eintraege) && d.eintraege.length);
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
            const old = JSON.parse(textOf(OLD_DIR + "/" + name));
            if (!old || !old.familie) return;
            const d = normalize(old, old.familie);
            if (had && !d.vorlagen.length && !d.eintraege.length) return;   // nothing to bring back
            d.uebernommen = "1.x";
            // calendar wishes that were still waiting
            try {
                $os.readDir(OLD_DIR + "/" + userId + ".sync").map(x => String(x.name())).filter(f => /\.json$/.test(f)).forEach(f => {
                    try { d.offen[f.replace(/\.json$/, "")] = JSON.parse(textOf(OLD_DIR + "/" + userId + ".sync/" + f)); } catch (e) { /* skip */ }
                });
            } catch (e) { /* no queue */ }
            d.eintraege.forEach(e => { if (!e.icon) e.icon = ""; });
            d.vorlagen.forEach(v => { if (!v.icon) v.icon = ""; });
            schreiben(userId, old.familie, d);
            if (had) again++; else n++;
        } catch (err) { console.log("[Dienstplan] Could not take over " + name + ": " + err.message); }
    });
    if (n) console.log("[Dienstplan] " + n + " plan(s) of the former private add-on taken over.");
    if (again) console.log("[Dienstplan] " + again + " plan(s) emptied by version 2.0.0 restored from the former private add-on.");
    return n + again;
}

// ---------------------------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------------------------
function profileRecord(userId) { try { return $app.findRecordById("benutzer", userId); } catch (e) { return null; } }
// Name of the family member linked to the profile, spelled like pinn. matches it. "" = none linked, null = cannot be told now
function person(userId) {
    try {
        const u = profileRecord(userId);
        if (!u) return null;
        const mid = u.getString("mitglied");
        if (!mid) return "";
        const daten = require(`${__hooks}/pinn-benutzer.js`).loadFamilyDataFor(u.getString("familie")) || {};
        const m = (daten.members || []).find(x => x && x.id === mid);
        if (!m) return null;
        return String((m.displayMode === "role" && m.role) || m.name || "").replace(/[,\r\n]/g, " ").trim();
    } catch (e) { return null; }
}
function langOf(userId) {
    try { const u = profileRecord(userId); return u ? require(`${__hooks}/pinn-pushtext.js`).langOfUser(u) : "de"; } catch (e) { return "de"; }
}
// "Today" in the time zone of the profile (pinn-zeit.js), never UTC
function heuteFuer(userId, familyId) {
    try { return require(`${__hooks}/pinn-zeit.js`).clockOfUser(userId, familyId).wall(Date.now()).iso; } catch (e) { return new Date().toISOString().slice(0, 10); }
}
function darfSehen(d, ownerId, viewerId) {
    if (ownerId === viewerId) return true;
    return d.teilen.alle || d.teilen.ids.indexOf(viewerId) >= 0;
}

// ---------------------------------------------------------------------------------------------
// Checking input
// ---------------------------------------------------------------------------------------------
const kurz = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
const lang = (v) => String(v == null ? "" : v).replace(/\r/g, "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 1000);
function icon(v) { return String(v == null ? "" : v).replace(/[\u0000- <>&"'`\\]/g, "").slice(0, 8); }
function uhrzeit(v) {
    const s = String(v || "").trim();
    if (!s) return "";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new Error("Uhrzeit bitte als HH:MM angeben.");
    return s;
}
function zeiten(v) {
    const von = uhrzeit(v.von), bis = uhrzeit(v.bis);
    if (!von !== !bis) throw new Error("Bitte Beginn und Ende angeben – oder beides leer lassen (ganztägig).");
    return { von: von, bis: bis };
}
function datum(v) {
    const s = String(v || "");
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T00:00:00Z") : null;
    if (!d || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new Error("Ungültiges Datum.");
    return s;
}
function plusTage(iso, n) { const x = new Date(iso + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function tageZwischen(a, b) { return Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 86400000); }
function pause(v) { const n = Math.round(Number(v)); return isFinite(n) && n > 0 ? Math.min(n, 600) : 0; }
function farbe(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || "")) ? String(v) : "#2F4B41"; }
function art(v) { return v === "zusatz" || v === "frei" ? v : "dienst"; }

// ---------------------------------------------------------------------------------------------
// Calendar queue
// ---------------------------------------------------------------------------------------------
function notizen(notiz, line) {
    const n = notiz || "";
    if (!line) return n;
    try { if (require(`${__hooks}/pinn-textkern.js`).assign.parse(n).found) return n; } catch (e) { /* add the line */ }
    return (n ? n + "\n\n" : "") + line;
}
function termin(e, calId, line) {
    const ganz = !e.von;
    const titel = (e.kuerzel && e.kuerzel !== e.name ? e.kuerzel + " · " + e.name : e.name);
    return {
        calendarName: "pinn:" + calId,
        title: (e.icon ? e.icon + " " : "") + titel,
        startDate: e.datum, endDate: !ganz && e.bis <= e.von ? plusTage(e.datum, 1) : e.datum,
        allDay: ganz, startTime: e.von, endTime: e.bis, notes: notizen(e.notiz, line),
        clientUid: "pinn-dienst-" + e.id,
    };
}
function zeile(userId, wer) {
    if (!wer) return "";
    try { return require(`${__hooks}/pinn-textkern.js`).assign.line(langOf(userId), [wer]); } catch (e) { return "Zugewiesen: " + wer; }
}
function vormerken(userId, d, eintrag, calId, op, wer) {
    if (!calId) return;
    d.offen[eintrag.id + "_" + calId] = { op: op, cal: calId, uid: "pinn-dienst-" + eintrag.id, datum: eintrag.datum, ev: op === "put" ? termin(eintrag, calId, zeile(userId, wer)) : null, v: neueId() };
}
function speichern(userId, d, eintrag) { // create or change in the chosen calendar
    if (eintrag.cal && eintrag.cal !== d.kalender) vormerken(userId, d, eintrag, eintrag.cal, "del");
    eintrag.cal = d.kalender;
    const wer = person(userId);
    vormerken(userId, d, eintrag, eintrag.cal, "put", wer === null ? d.person : wer);
}
function ausfuehren(auth, w) {
    const K = kalenderLib();
    const e = { auth: auth }; // the calendar functions only look at the signed-in profile
    if (w.op === "put") { K.createEvent(e, w.ev); return; }
    let rec = null;
    try { rec = $app.findFirstRecordByFilter("kalender_termine", "kalender = {:k} && uid = {:u}", { k: w.cal, u: w.uid }); } catch (err) { rec = null; }
    if (rec) K.deleteEvent(e, "pinn-termin:" + rec.id);
}

// Sends the waiting calendar writes of a profile -> { offen, fehler }
function abgleich(userId) {
    const key = "pinnDiensteAbgleich:" + userId;
    const store = $app.store();
    const seit = Number(store.get(key) || 0);
    const rec = record(userId);
    if (!rec) return { offen: 0, fehler: "" };
    const familyId = rec.getString("familie");
    if (seit && Date.now() - seit < 3 * 60 * 1000) { const d = laden(userId, familyId); return { offen: Object.keys(d.offen).length, fehler: d.fehler }; }
    store.set(key, Date.now());
    try {
        const d0 = laden(userId, familyId);
        const namen = Object.keys(d0.offen).sort();
        if (!namen.length) return { offen: 0, fehler: "" };
        const auth = profileRecord(userId);
        if (!auth) return { offen: namen.length, fehler: "" };
        const fertig = {};
        let fehler = "";
        const ende = Date.now() + LAUF_MS;
        for (let i = 0; i < namen.length && Date.now() < ende; i++) {
            const w = d0.offen[namen[i]];
            if (!w || typeof w !== "object") { fertig[namen[i]] = ""; continue; }
            try {
                ausfuehren(auth, w);
                fertig[namen[i]] = w.v;
            } catch (err) {
                fehler = String(w.datum) + ": " + err.message;
                // the calendar is gone: this wish can never be fulfilled
                if (/Kalender wurde nicht gefunden/.test(err.message)) fertig[namen[i]] = w.v;
            }
        }
        // only remove what was sent and was not replaced by a newer wish in the meantime
        return aendern(userId, familyId, d => {
            Object.keys(fertig).forEach(k => { if (d.offen[k] && (!fertig[k] || d.offen[k].v === fertig[k])) delete d.offen[k]; });
            d.fehler = Object.keys(d.offen).length ? fehler : "";
            return { offen: Object.keys(d.offen).length, fehler: d.fehler };
        });
    } finally {
        store.remove(key);
    }
}

// Writes all calendar entries of a profile again when its person changed (every entry stays in its calendar)
function nachziehen(rec) {
    const userId = rec.getString("besitzer");
    const familyId = rec.getString("familie");
    const d = laden(userId, familyId);
    const wer = person(userId);
    if (wer === null || (d.person || "") === wer) return;
    aendern(userId, familyId, neu => {
        neu.eintraege.filter(e => e.cal).forEach(e => vormerken(userId, neu, e, e.cal, "put", wer));
        neu.person = wer;
    });
}

// Every minute
function run() {
    if (!findCol(COL)) return;
    let recs = [];
    try { recs = $app.findRecordsByFilter(COL, "id != ''", "", 0, 0); } catch (e) { return; }
    const ende = Date.now() + 45 * 1000;
    recs.forEach(rec => { try { nachziehen(rec); } catch (e) { console.log("[Dienstplan] Assignment: " + e.message); } });
    recs.forEach(rec => {
        if (Date.now() >= ende) return;
        const d = datenOf(rec) || {};
        if (!d.offen || !Object.keys(d.offen).length) return;
        try { abgleich(rec.getString("besitzer")); } catch (e) { console.log("[Dienstplan] Calendar: " + e.message); }
    });
}

// ---------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------
function eintragJson(e) {
    return { id: e.id, datum: e.datum, vorlage: e.vorlage, name: e.name, kuerzel: e.kuerzel, icon: e.icon || "", art: e.art, von: e.von, bis: e.bis, pause: e.pause, farbe: e.farbe, notiz: e.notiz, angepasst: !!e.angepasst };
}
function kalenderInfo(familyId, auth, d) {
    if (!d.kalender) return null;
    let rec = null;
    try { rec = $app.findRecordById("kalender_eigene", d.kalender); } catch (e) { rec = null; }
    if (!rec || rec.getString("familie") !== String(familyId)) return { id: d.kalender, gefunden: false };
    let fremd = 0;
    try { fremd = $app.findRecordsByFilter("kalender_termine", "kalender = {:k} && uid !~ 'pinn-dienst-'", "", 0, 0, { k: d.kalender }).length; } catch (e) { fremd = 0; }
    // other plans of the family that write into the same calendar
    let andere = 0;
    try {
        $app.findRecordsByFilter(COL, "familie = {:f} && besitzer != {:u}", "", 0, 0, { f: String(familyId), u: auth.id }).forEach(r => {
            const x = datenOf(r) || {};
            if (x.kalender === d.kalender) andere++;
        });
    } catch (e) { andere = 0; }
    return { id: d.kalender, gefunden: true, name: rec.getString("name"), geteilt: rec.getBool("geteilt"), quelle: rec.getString("quelle"), fremd: fremd, andere: andere };
}
// profile: [{ id, name, mitglied }] of the family without guests (the signed-in one included)
function plan(familyId, auth, von, bis, profile) {
    const userId = auth.id;
    von = datum(von); bis = datum(bis);
    if (bis < von || tageZwischen(von, bis) > MAX_RANGE_DAYS) throw new Error("Ungültiger Zeitraum.");
    const imZeitraum = (d) => d.eintraege.filter(e => e.datum >= plusTage(von, -1) && e.datum <= bis)
        .sort((a, b) => (a.datum + a.von).localeCompare(b.datum + b.von)).map(eintragJson);
    const mein = laden(userId, familyId);
    const ich = profile.find(p => p.id === userId) || { id: userId, name: "", mitglied: "" };
    const personen = [{ id: userId, name: ich.name, mitglied: ich.mitglied || "", mein: true, eintraege: imZeitraum(mein) }];
    profile.filter(p => p.id !== userId).forEach(p => {
        const d = laden(p.id, familyId);
        if (!d.eintraege.length || !darfSehen(d, p.id, userId)) return;
        personen.push({ id: p.id, name: p.name, mitglied: p.mitglied || "", mein: false, eintraege: imZeitraum(d) });
    });
    return {
        von: von, bis: bis, heute: heuteFuer(userId, familyId),
        ich: {
            vorlagen: mein.vorlagen, kalender: mein.kalender, kalenderInfo: kalenderInfo(familyId, auth, mein),
            teilen: mein.teilen, anzeige: mein.anzeige, symbol: mein.symbol, textArt: mein.textArt, nacht: mein.nacht, ansicht: mein.ansicht, ebene: mein.ebene,
            offen: Object.keys(mein.offen).length, fehler: Object.keys(mein.offen).length ? mein.fehler : "",
        },
        personen: personen,
        profile: profile.filter(p => p.id !== userId).map(p => ({ id: p.id, name: p.name })),
    };
}

// ---------------------------------------------------------------------------------------------
// Changing (always the own plan)
// ---------------------------------------------------------------------------------------------
function vorlageAus(v) {
    const name = kurz(v && v.name, 60);
    if (!name) throw new Error("Bitte einen Namen angeben.");
    return Object.assign({
        id: "", name: name, kuerzel: kurz(v.kuerzel, 12) || name.slice(0, 2), icon: icon(v.icon), art: art(v.art), pause: pause(v.pause),
        farbe: farbe(v.farbe), notiz: lang(v.notiz),
    }, zeiten(v));
}
// folgen = which entries of this type change along (times only where they were not changed by hand): "kuenftig" (from today on),
// "vergangen" (before today), "alle", or nothing (only new entries). true = "kuenftig" (apps until 2.0.1).
function vorlageSpeichern(familyId, userId, v, folgen) {
    if (folgen === true) folgen = "kuenftig";
    if (["kuenftig", "vergangen", "alle"].indexOf(folgen) < 0) folgen = "";
    const neu = vorlageAus(v || {});
    const heute = heuteFuer(userId, familyId);
    return aendern(userId, familyId, d => {
        const i = d.vorlagen.findIndex(x => x.id === v.id);
        if (i < 0) {
            if (d.vorlagen.length >= MAX_VORLAGEN) throw new Error("Höchstens " + MAX_VORLAGEN + " Dienste.");
            neu.id = neueId();
            d.vorlagen.push(neu);
            return { id: neu.id, geaendert: 0 };
        }
        const alt = d.vorlagen[i];
        neu.id = alt.id;
        neu.versteckt = !!alt.versteckt;
        d.vorlagen[i] = neu;
        let n = 0;
        if (folgen) {
            d.eintraege.filter(e => e.vorlage === neu.id && (folgen === "alle" || (folgen === "kuenftig" ? e.datum >= heute : e.datum < heute))).forEach(e => {
                const vorher = JSON.stringify(termin(e, "x", ""));
                e.name = neu.name; e.kuerzel = neu.kuerzel; e.icon = neu.icon; e.farbe = neu.farbe; e.art = neu.art;
                if (!e.angepasst) { e.von = neu.von; e.bis = neu.bis; e.pause = neu.pause; e.notiz = neu.notiz; }
                if (JSON.stringify(termin(e, "x", "")) !== vorher) { speichern(userId, d, e); n++; }
            });
        }
        return { id: neu.id, geaendert: n };
    });
}
// How many entries from today on belong to a type (the app asks before they change along)
function kuenftige(familyId, userId, id) {
    return betroffene(familyId, userId, id).kuenftig;
}
// Entries of a type from today on and before today (since 2.1.0 the app offers past and future ones)
function betroffene(familyId, userId, id) {
    const heute = heuteFuer(userId, familyId);
    const list = laden(userId, familyId).eintraege.filter(e => e.vorlage === id);
    return { kuenftig: list.filter(e => e.datum >= heute).length, vergangen: list.filter(e => e.datum < heute).length };
}
// The standard shifts (names in the language of the app, sent by it); only when the plan has none yet
function standard(familyId, userId, liste) {
    return aendern(userId, familyId, d => {
        if (d.vorlagen.length) return 0;
        (Array.isArray(liste) ? liste : []).slice(0, 10).forEach(v => {
            try { const neu = vorlageAus(v); neu.id = neueId(); d.vorlagen.push(neu); } catch (e) { /* skip a broken one */ }
        });
        return d.vorlagen.length;
    });
}
// Order of the shift types (the buttons); versteckt: IDs of the hidden ones (not given = unchanged)
function vorlagenReihenfolge(familyId, userId, ids, versteckt) {
    const liste = Array.isArray(ids) ? ids.map(String) : [];
    return aendern(userId, familyId, d => {
        const platz = (v) => { const i = liste.indexOf(v.id); return i < 0 ? liste.length : i; };
        d.vorlagen = d.vorlagen.map((v, i) => ({ v: v, i: i })).sort((a, b) => platz(a.v) - platz(b.v) || a.i - b.i).map(x => x.v);
        if (Array.isArray(versteckt)) d.vorlagen.forEach(v => { v.versteckt = versteckt.indexOf(v.id) !== -1; });
    });
}
// The entries stay
function vorlageLoeschen(familyId, userId, id) {
    return aendern(userId, familyId, d => { d.vorlagen = d.vorlagen.filter(x => x.id !== id); });
}

function entfernen(userId, d, e) {
    vormerken(userId, d, e, e.cal, "del");
    d.eintraege = d.eintraege.filter(x => x.id !== e.id);
}
function neuerEintrag(v, tag) {
    return { id: neueId(), datum: tag, vorlage: v.id, name: v.name, kuerzel: v.kuerzel, icon: v.icon || "", art: v.art, von: v.von, bis: v.bis, pause: v.pause, farbe: v.farbe, notiz: v.notiz, cal: "", angepasst: false };
}
// Put a type on a day: the same type again removes it; a shift or "free" replaces the other shift / "free" of that day,
// an extra entry is added
function stempeln(familyId, userId, tag, vorlageId) {
    const wann = datum(tag);
    return aendern(userId, familyId, d => {
        const v = d.vorlagen.find(x => x.id === vorlageId);
        if (!v) throw new Error("Diesen Dienst gibt es nicht mehr.");
        const amTag = d.eintraege.filter(e => e.datum === wann);
        const gleich = amTag.filter(e => e.vorlage === v.id);
        if (gleich.length) { gleich.forEach(e => entfernen(userId, d, e)); return; }
        if (v.art !== "zusatz") amTag.filter(e => e.art !== "zusatz").forEach(e => entfernen(userId, d, e));
        if (d.eintraege.length >= MAX_EINTRAEGE) throw new Error("Zu viele Einträge – bitte alte löschen.");
        const e = neuerEintrag(v, wann);
        d.eintraege.push(e);
        speichern(userId, d, e);
    });
}
// Times and note of one entry
function eintragSpeichern(familyId, userId, body) {
    const z = zeiten(body);
    return aendern(userId, familyId, d => {
        const e = d.eintraege.find(x => x.id === body.id);
        if (!e) throw new Error("Diesen Eintrag gibt es nicht mehr.");
        e.von = z.von; e.bis = z.bis; e.notiz = lang(body.notiz); e.angepasst = true;
        speichern(userId, d, e);
    });
}
function eintragLoeschen(familyId, userId, id) {
    return aendern(userId, familyId, d => {
        const e = d.eintraege.find(x => x.id === id);
        if (e) entfernen(userId, d, e);
    });
}

// Rotation: the days von…bis (the pattern, e.g. 5 weeks) are repeated from the day after "bis" until "ende" (at most 365
// days). modus: "pruefen" = only count the days that already have a shift or "free"; "ueberschreiben" = those days take
// the pattern (an empty day of the pattern clears them; extra entries stay); "leer" = only days without a shift are filled.
function rotation(familyId, userId, body) {
    const von = datum(body.von), bis = datum(body.bis), ende = datum(body.ende);
    const laenge = tageZwischen(von, bis) + 1;
    if (laenge < 1 || laenge > MAX_ROTATION_DAYS) throw new Error("Der Rhythmus muss zwischen 1 und 365 Tagen lang sein.");
    const start = plusTage(bis, 1);
    const tage = tageZwischen(start, ende) + 1;
    if (tage < 1) throw new Error("Das Ende muss nach dem Rhythmus liegen.");
    if (tage > MAX_ROTATION_DAYS) throw new Error("Höchstens 365 Tage auf einmal.");
    const modus = ["pruefen", "ueberschreiben", "leer"].indexOf(body.modus) >= 0 ? body.modus : "pruefen";
    const rechne = (d) => {
        const muster = {};
        d.eintraege.filter(e => e.datum >= von && e.datum <= bis).forEach(e => { (muster[e.datum] = muster[e.datum] || []).push(e); });
        if (!Object.keys(muster).length) throw new Error("Im Rhythmus ist noch nichts eingetragen.");
        let belegt = 0, neu = 0;
        const plan = [];
        for (let i = 0; i < tage; i++) {
            const tag = plusTage(start, i);
            const quelle = muster[plusTage(von, i % laenge)] || [];
            const vorhanden = d.eintraege.filter(e => e.datum === tag && e.art !== "zusatz");
            if (vorhanden.length) belegt++;
            plan.push({ tag: tag, quelle: quelle, vorhanden: vorhanden });
            neu += quelle.length;
        }
        return { plan: plan, belegt: belegt, neu: neu };
    };
    if (modus === "pruefen") {
        const r = rechne(laden(userId, familyId));
        return { tage: tage, belegt: r.belegt, eintraege: r.neu };
    }
    return aendern(userId, familyId, d => {
        const r = rechne(d);
        let n = 0;
        r.plan.forEach(p => {
            if (modus === "leer" && p.vorhanden.length) return;
            p.vorhanden.forEach(e => entfernen(userId, d, e));
            p.quelle.forEach(q => {
                // an extra entry of the same type that already stands on the day is not added twice
                if (q.art === "zusatz" && d.eintraege.some(e => e.datum === p.tag && e.vorlage === q.vorlage)) return;
                if (d.eintraege.length >= MAX_EINTRAEGE) throw new Error("Zu viele Einträge – bitte alte löschen.");
                const e = Object.assign(neuerEintrag(q, p.tag), { vorlage: q.vorlage, name: q.name, kuerzel: q.kuerzel, icon: q.icon || "", art: q.art, von: q.von, bis: q.bis, pause: q.pause, farbe: q.farbe, notiz: q.notiz, angepasst: !!q.angepasst });
                d.eintraege.push(e);
                speichern(userId, d, e);
                n++;
            });
        });
        return { tage: tage, belegt: r.belegt, eintraege: n };
    });
}

// Target calendar. Entries from "ab" (first day of the current month) on move there ("" = none).
function kalenderWaehlen(familyId, auth, calId) {
    const id = String(calId || "");
    if (id) {
        const wahl = kalenderLib().listFor({ auth: auth }).find(c => c.id === id);
        if (!wahl || wahl.nurLesen || !wahl.mein) throw new Error("In diesen Kalender kann nicht geschrieben werden.");
    }
    const ab = heuteFuer(auth.id, familyId).slice(0, 8) + "01";
    return aendern(auth.id, familyId, d => {
        if (d.kalender === id) return;
        d.kalender = id;
        d.eintraege.filter(e => e.datum >= ab).forEach(e => speichern(auth.id, d, e));
    });
}
// A new own calendar of pinn. ("for me"), chosen at once
function kalenderNeu(familyId, auth, name, farbeWert) {
    const r = kalenderLib().saveCalendar({ auth: auth }, { name: kurz(name, 60) || "Dienstplan", farbe: farbe(farbeWert), geteilt: false });
    kalenderWaehlen(familyId, auth, r.id);
    return r.id;
}
// Who may look at the plan: { alle } or { alle: false, ids: [profile IDs of the family] }
function teilen(familyId, userId, body, profile) {
    const erlaubt = profile.filter(p => p.id !== userId).map(p => p.id);
    const alle = body && body.alle !== false;
    const ids = alle ? [] : (Array.isArray(body && body.ids) ? body.ids.map(String) : []).filter(x => erlaubt.indexOf(x) >= 0);
    return aendern(userId, familyId, d => { d.teilen = { alle: alle, ids: ids }; });
}
// Display in the calendar, shifts past midnight and the layer button
function einstellungen(familyId, userId, body) {
    return aendern(userId, familyId, d => {
        if (!body) return;
        if (ANZEIGE.indexOf(body.anzeige) >= 0) { d.anzeige = body.anzeige; d.symbol = body.anzeige !== "text"; }
        if (typeof body.symbol === "boolean") { d.symbol = body.symbol; d.anzeige = body.symbol ? "beides" : "text"; }
        if (body.textArt === "name" || body.textArt === "kuerzel") d.textArt = body.textArt;
        if (body.nacht === "start" || body.nacht === "beide") d.nacht = body.nacht;
        if (ANSICHTEN.indexOf(body.ansicht) >= 0) d.ansicht = body.ansicht;
        if (typeof body.ebene === "boolean") d.ebene = body.ebene;
    });
}

module.exports = {
    ensureSchema, migrateFiles, plan, vorlageSpeichern, kuenftige, betroffene, standard, vorlageLoeschen, vorlagenReihenfolge, stempeln,
    eintragSpeichern, eintragLoeschen, rotation, kalenderWaehlen, kalenderNeu, teilen, einstellungen, abgleich, run, ID, COL,
};
