// pb_hooks/pinn-contracts.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Finance → Contracts
//  - The contracts themselves (name, provider, category, term, notice period, reminder, contact ...)
//    live in the finance data of their fund (pinn-funds.js, daten.contracts) and, like everything
//    else, are synchronised between the devices - offline-capable. Only members of the fund get
//    reminders; documents of a fund (field "kasse") are only seen by its members.
//  - The costs of a contract are a perfectly normal recurring booking (finance.recurring, field
//    "contract" = contract ID) and thereby appear automatically in the expenses. If a contract
//    is cancelled, the booking ends at the end of the contract.
//  - Documents (contract, invoice, cancellation, confirmation ...) and receipts for individual expenses are stored
//    as files in the collection "finanz_dokumente" (protected files, only for the own family,
//    not for guest accounts). Field "reference": "contract:<contract ID>" or "expense:<expense ID>" (until 2.0.0
//    "vertrag:" / "ausgabe:"), field "type": invoice, receipt … (until 2.0.0 rechnung, beleg …; pinn-vocab.js finDocType).
//  - Reminders of notice periods come as a personal push message (pinn-push.js).
//
// Gentle on CPU and memory:
//  - The schedule runs hourly, but only really works once a day (from 8 a.m.): then
//    each family's family data is read exactly once.
//  - After saving a contract, the app immediately checks only the own family (between 8 a.m. and
//    9 p.m.) - so a reminder that is already due does not come only the next morning.
//  - Sent reminders are remembered in pb_data (pinn_contracts_reminded.json), so that nothing comes
//    twice after a restart.

const DOCS = "finance_documents";
const STATUS_FILE = "/pb_data/pinn_contracts_reminded.json";
const STATUS_FORMER = "/pb_data/pinn_vertraege_erinnert.json";   // until 2.0.0 - taken over once (pinn-datafiles.js)
const SEND_FROM_HOUR = 8;   // remind at 8 a.m. at the earliest
const SEND_UNTIL_HOUR = 21; // immediate check after saving only until 9 p.m.
const DOC_MIME_TYPES = [
    "application/pdf",
    "image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif",
    "text/plain",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip",
];
const DOC_MAX_BYTES = 25 * 1024 * 1024;

// ---------------------------------------------------------------------------------------------
// Set-up: collection "finanz_dokumente"
// ---------------------------------------------------------------------------------------------
const DOC_BASE_RULE = "@request.auth.id != '' && @request.auth.family != '' && @request.auth.role != 'guest' && family = @request.auth.family";
const DOC_READ_RULE = DOC_BASE_RULE + " && (fund = '' || (@collection.funds:dk.id ?= fund && (@collection.funds:dk.all_members ?= true || @collection.funds:dk.members ?~ @request.auth.id)))";
const DOC_CREATE_RULE = "@request.auth.id != '' && @request.auth.family != '' && @request.auth.role != 'guest' && @request.body.family = @request.auth.family"
    + " && (@request.body.fund:isset = false || @request.body.fund = '' || (@collection.funds:ck.id ?= @request.body.fund && (@collection.funds:ck.all_members ?= true || @collection.funds:ck.members ?~ @request.auth.id)))";
const DOC_UPDATE_RULE = DOC_READ_RULE + " && (@request.body.family:isset = false || @request.body.family = @request.auth.family) && @request.body.fund:isset = false";
// Older rules without funds - in case the new ones cannot be saved (yet)
const DOC_FALLBACK = { listRule: DOC_BASE_RULE, viewRule: DOC_BASE_RULE, createRule: "@request.auth.id != '' && @request.auth.family != '' && @request.auth.role != 'guest' && @request.body.family = @request.auth.family", updateRule: DOC_BASE_RULE + " && (@request.body.family:isset = false || @request.body.family = @request.auth.family)", deleteRule: DOC_BASE_RULE };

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
            console.log("[Contracts] Collection \"familien\" is still missing - documents are set up at the next start.");
            return;
        }
        const withFunds = !!findCol("funds");
        try {
            $app.save(new Collection({
                type: "base",
                name: DOCS,
                fields: [
                    { name: "file", type: "file", maxSelect: 1, maxSize: DOC_MAX_BYTES, mimeTypes: DOC_MIME_TYPES, protected: true },
                    { name: "reference", type: "text", max: 80 },
                    { name: "name", type: "text", max: 200 },
                    { name: "type", type: "text", max: 30 },
                    { name: "date", type: "text", max: 10 },
                    { name: "size", type: "number" },
                    { name: "created_by", type: "text", max: 30 },
                    { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                    // the rules below use "fund" - without it the collection could not be created
                    { name: "fund", type: "text", max: 30 },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ],
                indexes: [
                    "CREATE INDEX `idx_finance_documents_reference` ON `" + DOCS + "` (`reference`)",
                ],
                // fund rules only once "funds" exists (fresh installation: set at a later start)
                listRule: withFunds ? DOC_READ_RULE : DOC_FALLBACK.listRule,
                viewRule: withFunds ? DOC_READ_RULE : DOC_FALLBACK.viewRule,
                createRule: withFunds ? DOC_CREATE_RULE : DOC_FALLBACK.createRule,
                updateRule: withFunds ? DOC_UPDATE_RULE : DOC_FALLBACK.updateRule,
                deleteRule: withFunds ? DOC_READ_RULE : DOC_FALLBACK.deleteRule,
            }));
            console.log("[Contracts] Collection \"" + DOCS + "\" created.");
        } catch (err) {
            console.log("[Contracts] Could not create collection \"" + DOCS + "\": " + err.message);
        }
        return;
    }
    // Create the field "kasse" (funds) before the rules - the rules use it
    if (!hasField(col, "fund")) {
        try {
            col = findCol(DOCS);
            col.fields.add(makeField({ name: "fund", type: "text", max: 30 }));
            $app.save(col);
            console.log("[Contracts] Field \"kasse\" in \"" + DOCS + "\" added.");
        } catch (err) {
            console.log("[Contracts] Field \"kasse\" could not be created: " + err.message);
        }
        col = findCol(DOCS);
    }
    // Keep the rules up to date (e.g. after a manual change); fund rules only once there are funds
    if (!findCol("funds") || !hasField(col, "fund")) {
        try {
            let changed = false;
            Object.keys(DOC_FALLBACK).forEach(k => { if (col[k] !== DOC_FALLBACK[k]) { col[k] = DOC_FALLBACK[k]; changed = true; } });
            if (changed) $app.save(col);
        } catch (err) { console.log("[Contracts] Rules could not be set: " + err.message); }
    } else try {
        let changed = false;
        const want = { listRule: DOC_READ_RULE, viewRule: DOC_READ_RULE, createRule: DOC_CREATE_RULE, updateRule: DOC_UPDATE_RULE, deleteRule: DOC_READ_RULE };
        Object.keys(want).forEach(k => { if (col[k] !== want[k]) { col[k] = want[k]; changed = true; } });
        if (changed) { $app.save(col); console.log("[Contracts] Rules for \"" + DOCS + "\" set (with funds)."); }
    } catch (err) {
        console.log("[Contracts] Fund rules could not be set (" + err.message + ") - documents stay visible to the whole family.");
        try {
            col = findCol(DOCS);
            Object.keys(DOC_FALLBACK).forEach(k => { col[k] = DOC_FALLBACK[k]; });
            $app.save(col);
        } catch (e2) { /* ignore */ }
    }
    [{ name: "size", type: "number" }, { name: "created_by", type: "text", max: 30 }].forEach(def => {
        const name = def.name;
        if (hasField(col, name)) return;
        try {
            col = findCol(DOCS);
            col.fields.add(makeField(def));
            $app.save(col);
            console.log("[Contracts] Field \"" + name + "\" in \"" + DOCS + "\" added.");
        } catch (err) {
            console.log("[Contracts] Field \"" + name + "\" could not be created: " + err.message);
        }
    });
}

// ---------------------------------------------------------------------------------------------
// Date arithmetic (identical to the app, plain texts "YYYY-MM-DD")
// ---------------------------------------------------------------------------------------------
function vtIsIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }
function vtParts(iso) { return [Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))]; }
function vtPad(n) { return (n < 10 ? "0" : "") + n; }
function vtIso(y, m, d) { return y + "-" + vtPad(m) + "-" + vtPad(d); }
function vtDim(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function vtAddDays(iso, n) {
    const p = vtParts(iso);
    const t = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return vtIso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
// keepEom: if the day falls on the last day of the month, it stays on the last day of the month (31.12. + 3 months = 31.03.)
function vtAddMonths(iso, n, keepEom) {
    const p = vtParts(iso);
    const eom = keepEom && p[2] === vtDim(p[0], p[1]);
    const idx = p[0] * 12 + (p[1] - 1) + n;
    const ny = Math.floor(idx / 12), nm = idx - ny * 12 + 1;
    const dim = vtDim(ny, nm);
    return vtIso(ny, nm, eom ? dim : Math.min(p[2], dim));
}
function vtMonthEnd(iso) { const p = vtParts(iso); return vtIso(p[0], p[1], vtDim(p[0], p[1])); }
function vtDiffDays(a, b) {
    const pa = vtParts(a), pb = vtParts(b);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
function vtNotice(c) {
    const n = (c && c.notice && typeof c.notice === "object") ? c.notice : {};
    const v = Math.max(0, Math.min(120, parseInt(n.value, 10) || 0));
    const unit = ["days", "weeks", "months"].indexOf(n.unit) >= 0 ? n.unit : "months";
    return { value: v, unit: unit };
}
function vtMinusNotice(iso, notice) {
    if (!notice.value) return iso;
    if (notice.unit === "days") return vtAddDays(iso, -notice.value);
    if (notice.unit === "weeks") return vtAddDays(iso, -7 * notice.value);
    return vtAddMonths(iso, -notice.value, true);
}
function vtPlusNotice(iso, notice) {
    if (!notice.value) return iso;
    if (notice.unit === "days") return vtAddDays(iso, notice.value);
    if (notice.unit === "weeks") return vtAddDays(iso, 7 * notice.value);
    return vtAddMonths(iso, notice.value, false);
}
function vtTermType(c) { return ["fixed", "open", "once"].indexOf(c && c.termType) >= 0 ? c.termType : "fixed"; }
function vtFirstEnd(c) {
    if (vtIsIso(c.firstEnd)) return c.firstEnd;
    const m = parseInt(c.minMonths, 10) || 0;
    if (vtIsIso(c.start) && m > 0) return vtAddDays(vtAddMonths(c.start, m, false), -1);
    return "";
}
function vtRenew(c) {
    const r = parseInt(c.renewMonths, 10);
    return [1, 3, 6, 12, 24, 36].indexOf(r) >= 0 ? r : 12;
}
// State of a contract on a day.
// { state: 'active'|'cancelled'|'ended', kind, end, termEnd, nextEnd, deadline, daysLeft, earliestEnd, unknown }
function vtStatus(c, today) {
    const kind = vtTermType(c);
    const cancel = c && c.cancel && vtIsIso(c.cancel.effective) ? c.cancel : null;
    if (cancel) return { kind: kind, state: cancel.effective < today ? "ended" : "cancelled", end: cancel.effective };
    const notice = vtNotice(c);
    if (kind === "once") {
        const end = vtFirstEnd(c);
        if (!end) return { kind: kind, state: "active", unknown: true };
        return { kind: kind, state: end < today ? "ended" : "active", end: end, daysLeft: vtDiffDays(today, end) };
    }
    if (kind === "open") {
        let earliest = vtPlusNotice(today, notice);
        if (c.noticeMonthEnd) earliest = vtMonthEnd(earliest);
        return { kind: kind, state: "active", earliestEnd: earliest };
    }
    const first = vtFirstEnd(c);
    if (!first) return { kind: kind, state: "active", unknown: true };
    const R = vtRenew(c);
    let k = 0;
    let end = first;
    if (end < today) {
        const p1 = vtParts(first), p2 = vtParts(today);
        k = Math.max(0, Math.floor(((p2[0] - p1[0]) * 12 + (p2[1] - p1[1])) / R) - 1);
        end = vtAddMonths(first, k * R, true);
        for (let g = 0; g < 400 && end < today; g++) { k++; end = vtAddMonths(first, k * R, true); }
    }
    const termEnd = end;
    let kk = k, nextEnd = end, deadline = vtMinusNotice(end, notice);
    for (let g = 0; g < 400 && deadline < today; g++) { kk++; nextEnd = vtAddMonths(first, kk * R, true); deadline = vtMinusNotice(nextEnd, notice); }
    return { kind: kind, state: "active", termEnd: termEnd, nextEnd: nextEnd, deadline: deadline, daysLeft: vtDiffDays(today, deadline), renew: R, missed: nextEnd !== termEnd };
}
function vtReminder(c) {
    const r = (c && c.reminder && typeof c.reminder === "object") ? c.reminder : {};
    const days = [7, 14, 30, 60, 90].indexOf(parseInt(r.days, 10)) >= 0 ? parseInt(r.days, 10) : 30;
    return { on: r.on !== false, days: days, last: r.last !== false, to: Array.isArray(r.to) ? r.to.filter(x => typeof x === "string") : [] };
}

// ---------------------------------------------------------------------------------------------
// Time (clock of the family, pinn-time.js: time zone of a family admin; Europe/Berlin without a stored zone)
// ---------------------------------------------------------------------------------------------
function wallNow(familyId) {
    const Z = require(`${__hooks}/pinn-time.js`);
    const w = Z.wallOf(familyId ? Z.clockOfFamily(familyId) : Z.berlinClock());
    return { iso: w.iso, hour: w.hour };
}
// Push texts in English (since 2.0.0); pinn-pushtext.js rewrites them for every recipient
function pushText(key, vals) { return require(`${__hooks}/pinn-pushtext.js`).text(key, vals); }
function fmtDate(iso) { return vtIsIso(iso) ? pushText("push.date.full", { d: iso.slice(8, 10), m: iso.slice(5, 7), y: iso.slice(0, 4) }) : ""; }
function inDays(n) { return n <= 0 ? pushText("push.word.today") : n === 1 ? pushText("push.word.tomorrow") : pushText("push.inDays", { n: n }); }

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
    } catch (e) { console.log("[Contracts] " + STATUS_FILE + " could not be saved: " + e.message); }
}
function pruneStatus(s, today) {
    const cutoff = vtAddDays(today, -400);
    Object.keys(s.sent).forEach(k => { if (typeof s.sent[k] !== "string" || s.sent[k] < cutoff) delete s.sent[k]; });
}

// ---------------------------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------------------------
function isChild(m) {
    if (!m) return false;
    if (m.kid && m.kid.enabled) return true;
    return /^(kind|tochter|sohn)$/i.test(String(m.role || "").trim());
}
// Recipients: chosen members; otherwise the contract holder; otherwise all adults (no guests, no children)
function recipientsFor(c, users, members, allowedIds) {
    if (allowedIds) users = users.filter(u => allowedIds.indexOf(u.id) >= 0);
    const rem = vtReminder(c);
    const byMember = {};
    users.forEach(u => { const mid = u.getString("member"); if (mid) byMember[mid] = u; });
    let ids = rem.to.filter(id => byMember[id]);
    if (!ids.length && c.holder && byMember[c.holder]) ids = [c.holder];
    if (!ids.length) ids = members.filter(m => !isChild(m) && byMember[m.id]).map(m => m.id);
    return ids.map(id => byMember[id]).filter(u => u && u.getString("role") !== "guest");
}

// Which reminders are due today for a contract? -> [{ key, title, text }]
function dueMessages(familyId, c, today) {
    const out = [];
    const name = String(c.name || "Vertrag").slice(0, 80);
    const rem = vtReminder(c);
    const s = vtStatus(c, today);
    if (rem.on && s.state === "active") {
        if (s.kind === "fixed" && s.deadline && !s.unknown) {
            const dl = s.deadline;
            const base = pushText("push.contract.cancelBy", { date: fmtDate(dl), when: inDays(s.daysLeft), end: fmtDate(s.nextEnd), n: s.renew });
            const lastDue = rem.last && rem.days > 3 && today >= vtAddDays(dl, -3) && today <= dl;
            const firstDue = today >= vtAddDays(dl, -rem.days) && today <= dl;
            const kFirst = familyId + "|" + c.id + "|frist|" + dl;
            const kLast = familyId + "|" + c.id + "|letzte|" + dl;
            if (lastDue) out.push({ keys: [kLast, kFirst], title: "⏰ " + pushText("push.contract.lastChance", { name: name }), text: base });
            else if (firstDue) out.push({ keys: [kFirst], title: "📄 " + pushText("push.contract.notice", { name: name }), text: base });
        } else if (s.kind === "once" && s.end && !s.unknown) {
            if (today >= vtAddDays(s.end, -rem.days) && today <= s.end) {
                out.push({ keys: [familyId + "|" + c.id + "|ende|" + s.end], title: "📄 " + pushText("push.contract.ends", { name: name }), text: pushText("push.contract.endsOn", { date: fmtDate(s.end), when: inDays(s.daysLeft) }) });
            }
        }
    }
    const x = (c.extraReminder && typeof c.extraReminder === "object") ? c.extraReminder : {};
    if (vtIsIso(x.date) && today >= x.date && today <= vtAddDays(x.date, 3) && s.state !== "ended") {
        out.push({ keys: [familyId + "|" + c.id + "|eigene|" + x.date], title: "🔔 " + name, text: String(x.text || pushText("push.contract.reminder")).slice(0, 300) });
    }
    return out;
}

function remindFamily(familyId, today, status) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const push = require(`${__hooks}/pinn-push.js`);
    // Contracts per fund - reminders only to members of the respective fund
    let groups = [];
    try { groups = require(`${__hooks}/pinn-funds.js`).contractsOfFamily(familyId); } catch (e) { groups = []; }
    let data = null;
    if (!groups.length) {
        // Family still without funds: as before from the family record
        data = lib.loadFamilyDataFor(familyId) || {};
        const fin = (data.finance && typeof data.finance === "object") ? data.finance : {};
        const list = Array.isArray(fin.contracts) ? fin.contracts.filter(c => c && typeof c.id === "string" && c.id) : [];
        if (list.length) groups = [{ contracts: list, userIds: null }];
    }
    if (!groups.length) return 0;
    if (!data) data = lib.loadFamilyDataFor(familyId) || {};
    const members = Array.isArray(data.members) ? data.members : [];
    let users = null;
    let sent = 0;
    groups.forEach(g => g.contracts.forEach(c => {
        dueMessages(familyId, c, today).forEach(msg => {
            if (msg.keys.some(k => status.sent[k])) return;
            if (!users) {
                try { users = $app.findRecordsByFilter("profiles", "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { users = []; }
            }
            const targets = recipientsFor(c, users, members, g.userIds);
            let delivered = 0;
            targets.forEach(u => {
                try {
                    delivered += push.notifyUser(u.id, { title: msg.title, text: msg.text, url: "/?contract=" + encodeURIComponent(c.id), tag: "contract-" + c.id, urgency: "normal" });
                } catch (e) { console.log("[Contracts] Push failed: " + e.message); }
            });
            // Also remember as done without a registered device - otherwise it would come days later
            msg.keys.forEach(k => { status.sent[k] = today; });
            sent += delivered;
        });
    }));
    return sent;
}

// opts: { familyId: only this family (immediate check after saving) }
function runReminders(opts) {
    const o = opts || {};
    const status = readStatus();
    pruneStatus(status, new Date().toISOString().slice(0, 10));
    let sent = 0;
    if (o.familyId) {
        const fam = String(o.familyId);
        const now = wallNow(fam);
        if (now.hour < SEND_FROM_HOUR) return { skipped: "too early" };
        if (now.hour >= SEND_UNTIL_HOUR) return { skipped: "too late" };
        sent = remindFamily(fam, now.iso, status);
        writeStatus(status);
        return { sent: sent };
    }
    const lib = require(`${__hooks}/pinn-users.js`);
    lib.allFamilies().forEach(f => {
        const now = wallNow(f.id);   // each family on its own clock
        if (now.hour < SEND_FROM_HOUR || status.daily[f.id] === now.iso) return;
        try { sent += remindFamily(f.id, now.iso, status); } catch (e) { console.log("[Contracts] Family " + f.id + ": " + e.message); }
        status.daily[f.id] = now.iso;
    });
    writeStatus(status);
    if (sent) console.log("[Contracts] " + sent + " reminder(s) sent.");
    return { sent: sent };
}

// A finance document with a former type or reference prefix (older app window, add-on not adapted to 2.0) -> English
// (before it is saved, contracts.pb.js)
function englishDocValues(rec) {
    if (!rec) return;
    const V = require(`${__hooks}/pinn-vocab.js`);
    const t = rec.getString("type"), ref = rec.getString("reference");
    if (V.changed("finDocType", t)) rec.set("type", V.value("finDocType", t));
    if (V.ref(ref) !== ref) rec.set("reference", V.ref(ref));
}

module.exports = { ensureSchema, runReminders, vtStatus, englishDocValues, DOCS };

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    DOKS: module.exports.DOCS
});
