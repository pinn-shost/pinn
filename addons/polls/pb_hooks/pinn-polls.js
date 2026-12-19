// pb_hooks/pinn-polls.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
// Part of the add-on "polls" (Date polls) since pinn. 1.176.0 (until 1.175 part of the core; until add-on 2.0.0 the add-on
// "abstimmung" with pinn-abstimmung.js).
//
// Date polls in the calendar (since 1.163.0). The polls themselves live in the family data (key "eventPolls", area "polls") and
// are synchronised between the devices like everything else. This file only sends the push messages. The app calls
// POST /api/pinn/polls/push after saving; the server reads the saved poll itself (it never takes a text from the request), so
// nobody can send arbitrary messages:
//   kind "new"       a new poll   -> everybody invited except the sender
//   kind "complete"  everybody has answered -> the creator
//   kind "decided"   the creator picked a date -> everybody invited except the sender
//   (the former kinds "neu", "komplett", "entschieden" of an app with the script of version 1.x are understood)
// Every message is sent once per poll (and winning date): markers in pb_data/pinn_polls.json (until 2.0.0 pinn_abstimmung.json –
// taken over once), kept 120 days.
// Texts are built in English with the keys push.poll.* of pinn. (pinn-pushtext.js text()) and translated per recipient by
// pinn-pushtext.js (tag "poll-<ID>").

const STATUS_FILE = "/pb_data/pinn_polls.json";
const STATUS_FORMER = "/pb_data/pinn_abstimmung.json";
const KEEP_DAYS = 120;
const KINDS = { neu: "new", komplett: "complete", entschieden: "decided" };

function readStatus() {
    const text = (path) => require(`${__hooks}/calendar-sync.js`).bytesToText($os.readFile(path));
    try {
        const o = JSON.parse(text(STATUS_FILE));
        if (o && typeof o === "object" && o.sent && typeof o.sent === "object") return o;
    } catch (e) { /* no file yet */ }
    // the file of version 1.x: markers "family|poll|<kind>|win" with the former kinds
    try {
        const o = JSON.parse(text(STATUS_FORMER));
        if (o && typeof o === "object" && o.sent && typeof o.sent === "object") {
            const sent = {};
            Object.keys(o.sent).forEach(k => {
                const p = k.split("|");
                if (p.length >= 3 && KINDS[p[2]]) p[2] = KINDS[p[2]];
                sent[p.join("|")] = o.sent[k];
            });
            return { sent: sent, former: true };
        }
    } catch (e) { /* none either */ }
    return { sent: {} };
}
function writeStatus(s) {
    const cutoff = Date.now() - KEEP_DAYS * 86400000;
    Object.keys(s.sent).forEach(k => { if (!(s.sent[k] > cutoff)) delete s.sent[k]; });
    try {
        $os.writeFile(STATUS_FILE, JSON.stringify({ sent: s.sent }), 420);
        if (s.former) { try { $os.remove(STATUS_FORMER); } catch (e) { /* gone already */ } }
    } catch (e) { console.log("[Polls] " + STATUS_FILE + " could not be saved: " + e.message); }
}
function isIso(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); }
function clean(v, n) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n); }

function memberName(data, id) {
    const list = Array.isArray(data.members) ? data.members : [];
    const m = list.find(x => x && x.id === id);
    return m ? clean((m.displayMode === "role" && m.role) ? m.role : m.name, 60) : "";
}
// Members invited to the poll (empty list = every member)
function inviteeIds(poll, data) {
    const all = (Array.isArray(data.members) ? data.members : []).filter(m => m && m.id).map(m => String(m.id));
    const ids = Array.isArray(poll.invitees) ? poll.invitees.map(String).filter(id => all.indexOf(id) >= 0) : [];
    return ids.length ? ids : all;
}
// "<date> · <time>" of the winning date – both pieces are translated one by one by pinn-pushtext.js
function winText(poll) {
    const o = (Array.isArray(poll.options) ? poll.options : []).find(x => x && x.id === poll.win);
    if (!o || !isIso(o.date)) return "";
    const T = require(`${__hooks}/pinn-pushtext.js`);
    const date = T.text("push.date.full", { d: o.date.slice(8, 10), m: o.date.slice(5, 7), y: o.date.slice(0, 4) });
    return date + (/^\d{2}:\d{2}$/.test(o.start || "") ? " · " + T.text("push.time", { time: o.start }) : "");
}

// body: { poll: ID, kind: "new" | "complete" | "decided" } -> { sent: n }
function send(familyId, senderRec, body) {
    const raw = String((body && body.kind) || "");
    const kind = KINDS[raw] || raw;
    const pollId = String((body && body.poll) || "");
    if (["new", "complete", "decided"].indexOf(kind) < 0 || !pollId) return { sent: 0, skipped: "invalid" };
    const users = require(`${__hooks}/pinn-users.js`);
    const data = users.loadFamilyDataFor(familyId) || {};
    const poll = (Array.isArray(data.eventPolls) ? data.eventPolls : []).find(p => p && p.id === pollId);
    if (!poll) return { sent: 0, skipped: "unknown" };
    const senderId = senderRec.id;
    const isOwner = poll.by === senderId || senderRec.getString("role") === "admin";
    if ((kind === "new" || kind === "decided") && !isOwner) return { sent: 0, skipped: "not_allowed" };
    if (kind === "decided" && (poll.status !== "decided" || !winText(poll))) return { sent: 0, skipped: "not_decided" };
    if (kind === "complete" && poll.status !== "open") return { sent: 0, skipped: "not_open" };

    const status = readStatus();
    const key = [familyId, pollId, kind, kind === "decided" ? poll.win : ""].join("|");
    if (status.sent[key]) return { sent: 0, skipped: "sent_already" };

    let profiles = [];
    try { profiles = $app.findRecordsByFilter("profiles", "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { profiles = []; }
    const invited = inviteeIds(poll, data);
    let targets;
    if (kind === "complete") targets = profiles.filter(u => u.id === poll.by);
    else targets = profiles.filter(u => invited.indexOf(u.getString("member")) >= 0);
    targets = targets.filter(u => u.id !== senderId && u.getString("role") !== "guest" && u.getString("role") !== "main_admin");

    const T = require(`${__hooks}/pinn-pushtext.js`);
    const title = clean(poll.title, 100) || T.text("push.word.untitled");
    let pushTitle, text;
    if (kind === "new") {
        const by = memberName(data, poll.byMember) || T.text("push.word.someone");
        pushTitle = "📊 " + T.text("push.poll.newTitle", { title: title });
        text = T.text("push.poll.newText", { name: by });
    } else if (kind === "complete") {
        pushTitle = "✅ " + T.text("push.poll.completeTitle", { title: title });
        text = T.text("push.poll.completeText");
    } else {
        pushTitle = "📅 " + T.text("push.poll.decidedTitle", { title: title });
        text = winText(poll) + (clean(poll.place, 80) ? " · " + clean(poll.place, 80) : "");
    }
    const push = require(`${__hooks}/pinn-push.js`);
    let sent = 0;
    targets.forEach(u => {
        try {
            sent += push.notifyUser(u.id, { title: pushTitle, text: text, url: "/?poll=" + encodeURIComponent(pollId), tag: "poll-" + pollId, urgency: "normal" }) || 0;
        } catch (e) { console.log("[Polls] Push failed: " + e.message); }
    });
    status.sent[key] = Date.now();
    writeStatus(status);
    return { sent: sent };
}

module.exports = { send };
