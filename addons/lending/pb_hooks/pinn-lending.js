// pb_hooks/pinn-lending.js
// Not a *.pb.js -> NOT loaded automatically as a hook, only included via require() (lending.pb.js).
// Part of the add-on "lending" since pinn. 1.176.0 (until 1.175 part of the core; until add-on 2.0.0 the add-on "ausleihe" with
// pinn-ausleihe.js).
//
// Reminders for the lending list (family data → loans, area "loans", since 1.163.0):
//   loans: [{ id, thing, from: { m: member ID } | { n: "Name" }, to: { m } | { n }, date, due, again (1 | 3 | 7),
//             remind, priv, by (user ID), back (YYYY-MM-DD when returned, "" = still out) }]
// Only things that are still out, have a due date and keep "remind" on are looked at. Who gets what:
//   - the person who has it (borrower, if a family member): the day before, on the due day, then again every
//     "again" days while it is overdue ("Give … back")
//   - the person who lent it (lender, if a family member): on the due day, then again every "again" days
//     while it is overdue ("… has not returned … yet")
//   - private entries only reach the profile that made them
// One push per profile and day at the time of the own daily overview (Settings → Notifications, default 07:00),
// several things are put into one message. Reminders stop 180 days after the due date.
//
// Gentle like the other reminders: the family data is read at most once a day per family – and again only if it
// changed. Markers in pb_data/pinn_lending.json (until 2.0.0 pinn_ausleihe.json { familien, gesendet } – taken over once),
// entries older than two days are dropped. No message after 21:00.
// Texts are built in English with the keys push.loan.* of pinn. (pinn-pushtext.js text()) and translated per recipient
// (tag "loan-<date>").

const STATUS_FILE = "/pb_data/pinn_lending.json";
const STATUS_FORMER = "/pb_data/pinn_ausleihe.json";
const SEND_UNTIL_HOUR = 21;
const DEFAULT_TIME = "07:00";
const MAX_OVERDUE_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

module.exports = { runCron, messagesFor };

function wallNow(clock) { return require(`${__hooks}/pinn-time.js`).wallOf(clock); }
function toMin(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
function isIso(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); }
function utcOf(iso) { const p = iso.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }
function diffDays(a, b) { return Math.round((utcOf(b) - utcOf(a)) / DAY_MS); }
function clean(v, n) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n); }

function readStatus() {
    const read = (path) => { try { return JSON.parse(require(`${__hooks}/calendar-sync.js`).bytesToText($os.readFile(path))); } catch (e) { return null; } };
    let o = read(STATUS_FILE);
    if (!o || typeof o !== "object") {
        // the file of version 1.x: { familien, gesendet }
        const f = read(STATUS_FORMER);
        o = f && typeof f === "object" ? { families: f.familien || {}, sent: f.gesendet || {}, dirty: true, former: true } : null;
    }
    if (!o || typeof o !== "object") o = { families: {}, sent: {} };
    if (!o.families || typeof o.families !== "object") o.families = {};
    if (!o.sent || typeof o.sent !== "object") o.sent = {};
    const limit = Date.now() - 2 * DAY_MS;
    Object.keys(o.sent).forEach(k => { if (!(Number(o.sent[k]) > limit)) delete o.sent[k]; });
    Object.keys(o.families).forEach(k => { if (!(Number(o.families[k] && o.families[k].at) > limit)) delete o.families[k]; });
    return o;
}
function writeStatus(s) {
    const former = !!s.former;
    delete s.former;
    try {
        $os.writeFile(STATUS_FILE, JSON.stringify(s), 420);
        if (former) { try { $os.remove(STATUS_FORMER); } catch (e) { /* gone already */ } }
    } catch (e) { console.log("[Lending] " + STATUS_FILE + " could not be saved: " + e.message); }
}

// Only what the reminders need from the family data: open loans with a due date and the member names
function snapshot(familyId, status, w) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const stamp = lib.familyDataStamp(familyId);
    const ck = familyId + "|" + w.iso;
    const c = status.families[ck];
    if (c && c.stamp === stamp && Array.isArray(c.loans)) return c;
    let data = {};
    try { data = lib.loadFamilyDataFor(familyId) || {}; } catch (e) { data = {}; }
    const names = {};
    (Array.isArray(data.members) ? data.members : []).forEach(m => {
        if (m && m.id) names[String(m.id)] = clean((m.displayMode === "role" && m.role) ? m.role : m.name, 60);
    });
    const party = p => (p && p.m) ? { m: String(p.m) } : { n: clean(p && p.n, 60) };
    const loans = (Array.isArray(data.loans) ? data.loans : [])
        .filter(l => l && l.id && l.thing && !l.back && l.remind !== false && isIso(l.due))
        .map(l => ({ id: String(l.id), thing: clean(l.thing, 80), from: party(l.from), to: party(l.to), due: l.due,
            again: [1, 3, 7].indexOf(Number(l.again)) >= 0 ? Number(l.again) : 3, priv: !!l.priv, by: String(l.by || "") }));
    const out = { stamp: stamp, loans: loans, names: names, at: Date.now() };
    status.families[ck] = out;
    status.dirty = true;
    return out;
}

// Messages for one profile today -> [English sentence, …] (pinn-pushtext.js translates every one of them)
function messagesFor(snap, userId, memberId, todayIso) {
    const T = require(`${__hooks}/pinn-pushtext.js`);
    const out = [];
    const nameOf = p => (p.m ? (snap.names[p.m] || "") : p.n) || "?";
    snap.loans.forEach(l => {
        if (l.priv && l.by !== userId) return;
        const lender = !!(l.from.m && l.from.m === memberId);
        const borrower = !!(l.to.m && l.to.m === memberId);
        if (!lender && !borrower) return;
        const d = diffDays(todayIso, l.due);
        if (d < -MAX_OVERDUE_DAYS) return;
        const overdueNow = d < 0 && ((-d - 1) % l.again === 0);
        if (borrower) {
            const to = nameOf(l.from);
            if (d === 1) out.push(T.text("push.loan.borrowTomorrow", { thing: l.thing, name: to }));
            else if (d === 0) out.push(T.text("push.loan.borrowToday", { thing: l.thing, name: to }));
            else if (overdueNow) out.push(T.text("push.loan.borrowOverdue", { thing: l.thing, name: to }));
        } else {
            const who = nameOf(l.to);
            if (d === 0) out.push(T.text("push.loan.lendToday", { thing: l.thing, name: who }));
            else if (overdueNow) out.push(T.text("push.loan.lendOverdue", { thing: l.thing, name: who }));
        }
    });
    return out;
}

function sendTime(push, u) {
    let st = null;
    try { st = push.readSettings(u); } catch (e) { st = null; }
    const t = toMin(st && (st.summaryTime || st.uhrzeit));
    return t == null ? toMin(DEFAULT_TIME) : t;
}

function runCron() {
    const Z = require(`${__hooks}/pinn-time.js`);
    const status = readStatus();
    let profiles = [];
    try { profiles = $app.findRecordsByFilter("profiles", "family != ''", "", 0, 0); } catch (e) { profiles = []; }
    profiles = profiles.filter(u => { const r = u.getString("role"); return r !== "main_admin" && r !== "guest"; });
    let push = null, sent = 0;
    profiles.forEach(u => {
        const familyId = u.getString("family");
        const me = u.getString("member");
        if (!familyId || !me) return;
        const w = wallNow(Z.clockOfUser(u.id, familyId));
        if (w.hour >= SEND_UNTIL_HOUR) return;
        const nowMin = w.hour * 60 + w.min;
        if (nowMin < 4 * 60) return;
        const key = w.iso + "|" + u.id;
        if (status.sent[key]) return;
        const snap = snapshot(familyId, status, w);
        if (!snap.loans.length) return;
        const list = messagesFor(snap, u.id, me, w.iso);
        if (!list.length) return;
        if (!push) push = require(`${__hooks}/pinn-push.js`);
        if (nowMin < sendTime(push, u)) return;
        status.sent[key] = Date.now();
        status.dirty = true;
        try {
            sent += push.notifyUser(u.id, {
                title: "🤝 " + require(`${__hooks}/pinn-pushtext.js`).text("push.loan.title"), text: list.join(" · "), url: "/?loan=1",
                tag: "loan-" + w.iso, urgency: "normal",
            }) || 0;
        } catch (e) { console.log("[Lending] Push: " + e.message); }
    });
    if (status.dirty) { delete status.dirty; writeStatus(status); }
    if (sent) console.log("[Lending] " + sent + " reminder(s) sent.");
    return { sent: sent };
}
