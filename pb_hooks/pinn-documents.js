// pb_hooks/pinn-documents.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Documents (menu item "Documents")
//  - Fund (field "kasse"): every document can be assigned to a fund (see pinn-funds.js).
//    Then only the members of this fund see it - also the files and reminders. Empty = family:
//    all profiles of the family that may open documents (no guests).
//  - Every document is a record in the collection "dokumente": title, category, person, date,
//    issuer/merchant, note and - depending on the kind - purchase data (purchase date, price, statutory warranty,
//    manufacturer's warranty) or an expiry date ("valid until", e.g. ID card, vehicle inspection).
//  - The pages are stored as protected files in the field "dateien" (up to 20 photos/PDFs per document).
//    Retrievable only with sign-in or a short-lived file token - never public, only for the own
//    family and not for guest accounts.
//  - The categories themselves are stored small in the family record (documentCategories) and, like
//    everything else, are synchronised between the devices offline-capable.
//  - Reminders: if "Remind X days before" is set on a document, a personal push message comes
//    before the expiry date or before the end of the warranty/guarantee - to the assigned adult
//    family member, otherwise to all adults of the family.
//
// Gentle on CPU and memory:
//  - The schedule runs hourly, but only really works once a day (from 8 a.m.). Only the documents
//    with a reminder set are read then (small records, no files).
//  - The large family data is only read if a reminder is actually due
//    (to exclude children as recipients) - and at most once per run per family.
//  - Sent reminders are remembered in pb_data (pinn_documents_reminded.json), so that nothing comes
//    twice after a restart.

const DOCS = "documents";
const STATUS_FILE = "/pb_data/pinn_documents_reminded.json";
const STATUS_FORMER = "/pb_data/pinn_dokumente_erinnert.json";   // until 2.0.0 - taken over once (pinn-datafiles.js)
const SEND_FROM_HOUR = 8;   // remind at 8 a.m. at the earliest
const SEND_UNTIL_HOUR = 21; // immediate check after saving only until 9 p.m.
const MAX_FILES = 20;
const MAX_BYTES = 25 * 1024 * 1024;
const MIME_TYPES = [
    "application/pdf",
    "image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif",
    "text/plain",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

// ---------------------------------------------------------------------------------------------
// Set-up: collection "dokumente"
// ---------------------------------------------------------------------------------------------
// Visibility (field "sichtbar"): empty = whole family, otherwise the profile IDs (separated by commas) that
// may see the document - e.g. only oneself. Whoever is not included does not get it from the server
// (not even the files) and no reminder about it. You can only enter yourself inclusively.
const BASE_RULE = "@request.auth.id != '' && @request.auth.family != '' && @request.auth.role != 'guest' && family = @request.auth.family";
const VIS_RULE = "(visible = '' || visible ~ @request.auth.id)";
const BODY_VIS_RULE = "(@request.body.visible:isset = false || @request.body.visible = '' || @request.body.visible ~ @request.auth.id)";
const READ_RULE = BASE_RULE + " && " + VIS_RULE;
const CREATE_RULE = "@request.auth.id != '' && @request.auth.family != '' && @request.auth.role != 'guest' && @request.body.family = @request.auth.family && " + BODY_VIS_RULE;
const UPDATE_RULE = READ_RULE + " && (@request.body.family:isset = false || @request.body.family = @request.auth.family) && " + BODY_VIS_RULE;
// Rules without visibility - in case the field cannot be created (yet)
// Fund: empty = whole family, otherwise only members of the fund (all = true: all profiles of the family)
const FUND_RULE = "(fund = '' || (@collection.funds:dk.id ?= fund && (@collection.funds:dk.all_members ?= true || @collection.funds:dk.members ?~ @request.auth.id)))";
const BODY_FUND_RULE = "(@request.body.fund:isset = false || @request.body.fund = '' || (@collection.funds:ck.id ?= @request.body.fund && (@collection.funds:ck.all_members ?= true || @collection.funds:ck.members ?~ @request.auth.id)))";
const K_READ_RULE = READ_RULE + " && " + FUND_RULE;
const K_CREATE_RULE = CREATE_RULE + " && " + BODY_FUND_RULE;
const K_UPDATE_RULE = K_READ_RULE + " && (@request.body.family:isset = false || @request.body.family = @request.auth.family) && " + BODY_VIS_RULE + " && " + BODY_FUND_RULE;
const OLD_READ_RULE = BASE_RULE;
const OLD_CREATE_RULE = "@request.auth.id != '' && @request.auth.family != '' && @request.auth.role != 'guest' && @request.body.family = @request.auth.family";
const OLD_UPDATE_RULE = BASE_RULE + " && (@request.body.family:isset = false || @request.body.family = @request.auth.family)";

// All fields except file and family (are added on older states)
const PLAIN_FIELDS = [
    { name: "title", type: "text", max: 200 },
    { name: "category", type: "text", max: 40 },
    { name: "member", type: "text", max: 100 },
    { name: "date", type: "text", max: 10 },
    { name: "issuer", type: "text", max: 200 },
    { name: "amount", type: "number" },
    { name: "purchase_date", type: "text", max: 10 },
    { name: "statutory_warranty_until", type: "text", max: 10 },
    { name: "warranty_until", type: "text", max: 10 },
    { name: "valid_until", type: "text", max: 10 },
    { name: "remind", type: "number" },
    { name: "note", type: "text", max: 4000 },
    { name: "size", type: "number" },
    { name: "created_by", type: "text", max: 30 },
    { name: "visible", type: "text", max: 600 },
    { name: "fund", type: "text", max: 30 },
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
    const fam = findCol("families");
    let col = findCol(DOCS);
    if (!col) {
        if (!fam) {
            console.log("[Documents] Collection \"familien\" is still missing - documents are set up at the next start.");
            return;
        }
        try {
            $app.save(new Collection({
                type: "base",
                name: DOCS,
                fields: [
                    { name: "files", type: "file", maxSelect: MAX_FILES, maxSize: MAX_BYTES, mimeTypes: MIME_TYPES, thumbs: ["400x400"], protected: true },
                ].concat(PLAIN_FIELDS).concat([
                    { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ]),
                indexes: [
                    "CREATE INDEX `idx_documents_family` ON `" + DOCS + "` (`family`)",
                ],
                listRule: READ_RULE,
                viewRule: READ_RULE,
                createRule: CREATE_RULE,
                updateRule: UPDATE_RULE,
                deleteRule: READ_RULE,
            }));
            console.log("[Documents] Collection \"" + DOCS + "\" created.");
        } catch (err) {
            console.log("[Documents] Could not create collection \"" + DOCS + "\": " + err.message);
        }
        return;
    }
    PLAIN_FIELDS.forEach(def => {
        if (hasField(col, def.name)) return;
        try {
            col = findCol(DOCS);
            col.fields.add(makeField(def));
            $app.save(col);
            console.log("[Documents] Field \"" + def.name + "\" in \"" + DOCS + "\" added.");
        } catch (err) {
            console.log("[Documents] Field \"" + def.name + "\" could not be created: " + err.message);
        }
    });
    // Keep the rules up to date (e.g. after a manual change) - with visibility and funds as soon as
    // the fields (and the collection "kassen") exist
    try {
        col = findCol(DOCS);
        const vis = hasField(col, "visible");
        const fund = vis && hasField(col, "fund") && !!findCol("funds");
        const setRules = (fundMode) => {
            const r = fundMode ? K_READ_RULE : (vis ? READ_RULE : OLD_READ_RULE);
            const want = {
                listRule: r, viewRule: r,
                createRule: fundMode ? K_CREATE_RULE : (vis ? CREATE_RULE : OLD_CREATE_RULE),
                updateRule: fundMode ? K_UPDATE_RULE : (vis ? UPDATE_RULE : OLD_UPDATE_RULE),
                deleteRule: r,
            };
            const c = findCol(DOCS);
            let changed = false;
            Object.keys(want).forEach(k => { if (c[k] !== want[k]) { c[k] = want[k]; changed = true; } });
            if (changed) { $app.save(c); console.log("[Documents] Rules for \"" + DOCS + "\" set" + (fundMode ? " (with funds)." : vis ? " (with visibility)." : ".")); }
        };
        if (fund) {
            try { setRules(true); }
            catch (err1) { console.log("[Documents] Fund rules could not be set (" + err1.message + ") - visibility only."); setRules(false); }
        } else setRules(false);
    } catch (err) {
        console.log("[Documents] Rules could not be set: " + err.message);
        try {
            col = findCol(DOCS);
            col.listRule = OLD_READ_RULE; col.viewRule = OLD_READ_RULE; col.createRule = OLD_CREATE_RULE; col.updateRule = OLD_UPDATE_RULE; col.deleteRule = OLD_READ_RULE;
            $app.save(col);
        } catch (e2) { /* ignore */ }
    }
}

// ---------------------------------------------------------------------------------------------
// Date arithmetic (plain texts "YYYY-MM-DD")
// ---------------------------------------------------------------------------------------------
function isIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }
function parts(iso) { return [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))]; }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function isoOf(y, m, d) { return y + "-" + pad(m) + "-" + pad(d); }
function addDays(iso, n) {
    const p = parts(iso);
    const t = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return isoOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
function diffDays(a, b) {
    const pa = parts(a), pb = parts(b);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
// Push texts in English (since 2.0.0); pinn-pushtext.js rewrites them for every recipient
function pushText(key, vals) { return require(`${__hooks}/pinn-pushtext.js`).text(key, vals); }
function fmtDate(iso) { return isIso(iso) ? pushText("push.date.full", { d: iso.slice(8, 10), m: iso.slice(5, 7), y: iso.slice(0, 4) }) : ""; }
function inDays(n) { return n <= 0 ? pushText("push.word.today") : n === 1 ? pushText("push.word.tomorrow") : pushText("push.inDays", { n: n }); }

// Time (clock of the family, pinn-time.js: time zone of a family admin; Europe/Berlin without a stored zone)
function wallNow(familyId) {
    const Z = require(`${__hooks}/pinn-time.js`);
    const w = Z.wallOf(familyId ? Z.clockOfFamily(familyId) : Z.berlinClock());
    return { iso: w.iso, hour: w.hour };
}

// ---------------------------------------------------------------------------------------------
// Record of reminders already sent
// ---------------------------------------------------------------------------------------------
function readStatus() {
    try {
        const o = require(`${__hooks}/pinn-datafiles.js`).readJson(STATUS_FILE, STATUS_FORMER);
        if (o && typeof o === "object") {
            if (!o.sent || typeof o.sent !== "object") o.sent = {};
            if (!o.daily || typeof o.daily !== "object") o.daily = {};
            return o;
        }
    } catch (e) { /* no file yet */ }
    return { daily: {}, sent: {} };
}
function writeStatus(s) {
    try {
        $os.writeFile(STATUS_FILE, JSON.stringify(s), 420);
        require(`${__hooks}/pinn-datafiles.js`).written(STATUS_FILE, STATUS_FORMER);
    } catch (e) { console.log("[Documents] " + STATUS_FILE + " could not be saved: " + e.message); }
}
function pruneStatus(s, today) {
    const cutoff = addDays(today, -400);
    Object.keys(s.sent).forEach(k => { if (typeof s.sent[k] !== "string" || s.sent[k] < cutoff) delete s.sent[k]; });
}

// ---------------------------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------------------------
const DEADLINES = [
    { field: "valid_until", kind: "gueltig" },
    { field: "warranty_until", kind: "garantie" },
    { field: "statutory_warranty_until", kind: "gewaehrleistung" },
];

function isChild(m) {
    if (!m) return false;
    if (m.kid && m.kid.enabled) return true;
    return /^(kind|tochter|sohn)$/i.test(String(m.role || "").trim());
}

// Which reminders are due today for a document? -> [{ key, title, text }]
function dueMessages(familyId, doc, today) {
    const out = [];
    const days = Math.max(0, Math.min(365, Math.round(Number(doc.get("remind")) || 0)));
    if (!days) return out;
    const name = String(doc.getString("title") || "Dokument").slice(0, 80);
    const seen = {};
    DEADLINES.forEach(dl => {
        const date = doc.getString(dl.field);
        if (!isIso(date) || seen[date]) return;
        if (today < addDays(date, -days) || today > date) return;
        seen[date] = true;
        const left = diffDays(today, date);
        const when = inDays(left);
        let title = "", text = "";
        if (dl.kind === "gueltig") {
            title = "⏳ " + pushText("push.doc.expires", { title: name });
            text = pushText("push.doc.validUntil", { date: fmtDate(date), when: when });
        } else if (dl.kind === "garantie") {
            title = "🛡️ " + pushText("push.doc.warrantyEnds", { title: name });
            text = pushText("push.doc.mfrWarranty", { date: fmtDate(date), when: when });
        } else {
            title = "🧾 " + pushText("push.doc.statWarrantyEnds", { title: name });
            text = pushText("push.doc.statWarranty", { date: fmtDate(date), when: when });
        }
        out.push({ key: familyId + "|" + doc.id + "|" + dl.field + "|" + date, title: title, text: text });
    });
    return out;
}

// Recipients: the assigned adult family member (if they have a profile), otherwise all
// adults of the family (no guests, no children).
function recipientsFor(doc, users, members, fundIds) {
    // Only members of the document's fund (fundIds = null: no fund -> whole family)
    if (Array.isArray(fundIds)) users = users.filter(u => fundIds.indexOf(u.id) >= 0);
    // Only profiles that may see the document
    const vis = String(doc.getString("visible") || "").split(",").map(x => x.trim()).filter(Boolean);
    if (vis.length) return users.filter(u => vis.indexOf(u.id) >= 0 && u.getString("role") !== "guest");
    const byMember = {};
    users.forEach(u => { const mid = u.getString("member"); if (mid) byMember[mid] = u; });
    const mid = doc.getString("member");
    const owner = mid ? members.find(m => m && m.id === mid) : null;
    if (owner && !isChild(owner) && byMember[mid] && byMember[mid].getString("role") !== "guest") return [byMember[mid]];
    const adults = users.filter(u => {
        if (u.getString("role") === "guest") return false;
        const m = members.find(x => x && x.id === u.getString("member"));
        return !isChild(m);
    });
    return adults;
}

function remindDocs(docs, today, status) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const push = require(`${__hooks}/pinn-push.js`);
    const famCache = {};
    let sent = 0;
    docs.forEach(doc => {
        const familyId = doc.getString("family");
        if (!familyId) return;
        const msgs = dueMessages(familyId, doc, today).filter(m => !status.sent[m.key]);
        if (!msgs.length) return;
        if (!famCache[familyId]) {
            let users = [];
            try { users = $app.findRecordsByFilter("profiles", "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { users = []; }
            const data = lib.loadFamilyDataFor(familyId) || {};
            famCache[familyId] = { users: users, members: Array.isArray(data.members) ? data.members : [] };
        }
        const fc = famCache[familyId];
        let fundIds = null;
        const fundId = (function () { try { return doc.getString("fund"); } catch (e) { return ""; } })();
        if (fundId) {
            if (!fc.funds) { try { fc.funds = require(`${__hooks}/pinn-funds.js`).metaList(familyId); } catch (e) { fc.funds = []; } }
            const k = fc.funds.find(x => x.id === fundId);
            try { fundIds = k ? require(`${__hooks}/pinn-funds.js`).memberUserIds(k) : []; } catch (e) { fundIds = []; }
        }
        const targets = recipientsFor(doc, fc.users, fc.members, fundIds);
        msgs.forEach(msg => {
            targets.forEach(u => {
                try {
                    sent += push.notifyUser(u.id, { title: msg.title, text: msg.text, url: "/?document=" + encodeURIComponent(doc.id), tag: "document-" + doc.id, urgency: "normal" });
                } catch (e) { console.log("[Documents] Push failed: " + e.message); }
            });
            // Also remember as done without a registered device - otherwise it would come days later
            status.sent[msg.key] = today;
        });
    });
    return sent;
}

// opts: { familyId: only this family (immediate check after saving) }
function runReminders(opts) {
    const o = opts || {};
    if (!findCol(DOCS)) return { skipped: "collection missing" };
    const status = readStatus();
    pruneStatus(status, new Date().toISOString().slice(0, 10));
    if (o.familyId) {
        const fam = String(o.familyId);
        const now = wallNow(fam);
        if (now.hour < SEND_FROM_HOUR) return { skipped: "too early" };
        if (now.hour >= SEND_UNTIL_HOUR) return { skipped: "too late" };
        let docs = [];
        try { docs = $app.findRecordsByFilter(DOCS, "remind > 0 && family = {:f}", "", 0, 0, { f: fam }); } catch (e) { docs = []; }
        const sent = remindDocs(docs, now.iso, status);
        writeStatus(status);
        return { sent: sent };
    }
    let docs = [];
    try { docs = $app.findRecordsByFilter(DOCS, "remind > 0 && family != ''", "", 0, 0); } catch (e) { docs = []; }
    const byFamily = {};
    docs.forEach(d => { const f = d.getString("family"); if (f) (byFamily[f] = byFamily[f] || []).push(d); });
    let sent = 0;
    Object.keys(byFamily).forEach(f => {
        const now = wallNow(f);   // each family on its own clock
        if (now.hour < SEND_FROM_HOUR || status.daily[f] === now.iso) return;
        sent += remindDocs(byFamily[f], now.iso, status);
        status.daily[f] = now.iso;
    });
    writeStatus(status);
    if (sent) console.log("[Documents] " + sent + " reminder(s) sent.");
    return { sent: sent };
}

// Category English (since 2.0.0 stage F2b; record hooks in documents.pb.js)
function englishCategory(rec) {
    if (!rec) return;
    const V = require(`${__hooks}/pinn-vocab.js`);
    const c = rec.getString("category");
    if (V.changed("docCategory", c)) rec.set("category", V.value("docCategory", c));
}

module.exports = { ensureSchema, runReminders, englishCategory, DOCS };

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    DOKS: module.exports.DOCS
});
