// pb_hooks/pinn-board.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
// Since pinn. 1.172.0 part of the add-on "board" (addons/board/; until add-on 2.0.0 "pinnwand" with pinn-pinnwand.js): set-up and
// schedule in board.pb.js; pinn. calls afterAreaSave() after the data area "pinboard" was saved and bellAfterSave() for the bell
// (pinn-addons.js#serverModule, "server.module" in addon.json). Until 1.171 pinn-bereiche.js and pinn-hinweise.js did that by name.
//
// The family's pinboard
//  - The notes themselves are stored small in the family record (key "pinboard") and are synchronised
//    between the devices like everything else - can be created and changed offline:
//      { id, type: 'note'|'list'|'photo'|'poll'|'kudos'|'countdown', title, text, color,
//        author (member), authorUser (profile), authorName, createdAt, updatedAt,
//        to: [member, ...] (empty = whole family), pinned, important, archived,
//        remindAt ('YYYY-MM-DDTHH:MM'), remindAtMs, expires ('YYYY-MM-DD'), date (countdown),
//        items: [{ id, text, done, by, at }], options: [{ id, text }], votes: { <who>: <option> },
//        closed, photo: { rec, file } | { pending }, reactions: { <who>: <emoji> },
//        comments: [{ id, author, authorUser, authorName, text, at }], doneBy: { <who>: <ms> } }
//    <who> = member ID or "u:<profile ID>" for profiles without a member (e.g. guests).
//  - Photos are stored as protected files in the collection "board_images" (until add-on 2.0.0 "pinnwand_bilder"; own family only,
//    retrieval only with sign-in or a short-lived file token).
//
// Push messages (personal settings in pinn-push.js):
//  - boardAll:      new note for the whole family
//  - boardMe:       notes to me, thank-yous to me and important notes
//  - boardReplies:  replies, reactions and votes on my notes (or notes I have replied to)
//  - boardReminder: reminder of a note at the set time (to the addressees or everyone)
// The texts are English (pinn-pushtext.js text(), keys push.board.*); pinn. translates them into the language of each receiver.
// Tags: board-<note>, board-reply-, board-reaction-, board-vote-, board-reminder- (until 2.0.0 pinnwand-, pinnwand-antwort- …).
//
// Gentle on CPU and memory:
//  - After every save of the family data, afterSave() compares the data just received with
//    a small list of already known notes/replies/reactions (no further database query).
//    New things are only queued - sending happens about 20 seconds later via the per-minute schedule.
//    So nothing comes if a note is deleted again right away, and several reactions are merged into
//    one message. Saving never waits for the push sending.
//  - The per-minute schedule only reads this small state from the cache. The (large)
//    family data is only read if there is really something to send for this family.
//  - Once a day (from 3 a.m.) photos that no longer belong to any note are deleted.
//  - The state is additionally backed up in pb_data (pinn_board.json; until 2.0.0 pinn_pinnwand.json - taken over once), so that
//    nothing comes twice after a restart.

const COL = "board_images";
const COL_FORMER = "pinnwand_bilder";
const STATE_FILE = "/pb_data/pinn_board.json";
const STATE_FILE_FORMER = "/pb_data/pinn_pinnwand.json";
const STORE_KEY = "pinnBoardState";
// kinds of queued entries until 2.0.0 -> now
const KIND_FORMER = { neu: "new", antwort: "reply", reaktion: "reaction", stimme: "vote" };
const MIN_MS = 60000, HOUR_MS = 3600000, DAY_MS = 86400000;
const SEND_DELAY_MS = 20000;          // Queued -> sent after 20 seconds at the earliest
const QUEUE_MAX_AGE = 6 * HOUR_MS;    // discard older queued entries (e.g. after a long outage)
const NEW_MAX_AGE = 3 * DAY_MS;       // only report notes/replies of the last 3 days
const REMIND_LATE_MS = 30 * MIN_MS;   // still make up for reminders up to 30 minutes after the time
const PHOTO_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"];
const PHOTO_MAX_BYTES = 15 * 1024 * 1024;

// ---------------------------------------------------------------------------------------------
// Set-up: collection "board_images"
// ---------------------------------------------------------------------------------------------
const READ_RULE = "@request.auth.id != '' && @request.auth.family != '' && family = @request.auth.family";
const CREATE_RULE = "@request.auth.id != '' && @request.auth.family != '' && @request.body.family = @request.auth.family";

function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}

function ensureSchema() {
    // the collection "pinnwand_bilder" of an installation from before 2.0.0 gets its English name first (pinn-addons.js, manifest "former")
    if (!findCol(COL) && findCol(COL_FORMER)) {
        try { require(`${__hooks}/pinn-addons.js`).adoptFormerData("board"); } catch (err) { console.log("[Board] Renaming the former collection failed: " + err.message); }
        if (!findCol(COL)) { console.log("[Board] The collection \"" + COL_FORMER + "\" still has its former name - set up again after the next update of the add-on."); return; }
    }
    const fam = findCol("families");
    const col = findCol(COL);
    if (!col) {
        if (!fam) {
            console.log("[Board] Collection \"families\" missing - photos are set up at the next start.");
            return;
        }
        try {
            $app.save(new Collection({
                type: "base",
                name: COL,
                fields: [
                    { name: "image", type: "file", maxSelect: 1, maxSize: PHOTO_MAX_BYTES, mimeTypes: PHOTO_MIME, protected: true, thumbs: ["640x0"] },
                    { name: "created_by", type: "text", max: 30 },
                    { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ],
                listRule: READ_RULE,
                viewRule: READ_RULE,
                createRule: CREATE_RULE,
                updateRule: null,
                deleteRule: READ_RULE,
            }));
            console.log("[Board] Collection \"" + COL + "\" created.");
        } catch (err) {
            console.log("[Board] Could not create the collection \"" + COL + "\": " + err.message);
        }
        return;
    }
    try {
        let changed = false;
        const want = { listRule: READ_RULE, viewRule: READ_RULE, createRule: CREATE_RULE, deleteRule: READ_RULE };
        Object.keys(want).forEach(k => { if (col[k] !== want[k]) { col[k] = want[k]; changed = true; } });
        if (changed) { $app.save(col); console.log("[Board] Rules of \"" + COL + "\" set."); }
    } catch (err) {
        console.log("[Board] Rules could not be set: " + err.message);
    }
}

// ---------------------------------------------------------------------------------------------
// Small state (cache + pb_data)
// { families: { <family>: { seen: { key: 1 }, reminders: [{ note, at }], sent: { key: ms } } },
//   queue: { key: { familyId, kind, note, ..., dueAt, createdAt } }, cleanupDay: 'YYYY-MM-DD' }
// (a queued entry of version 1.x has "typ" with a German kind - normState gives it "kind")
// ---------------------------------------------------------------------------------------------
function readText(path) {
    try {
        return require(`${__hooks}/calendar-sync.js`).bytesToText($os.readFile(path));
    } catch (e) {
        return "";
    }
}
function emptyState() { return { families: {}, queue: {}, cleanupDay: "" }; }
function normState(o) {
    const s = (o && typeof o === "object") ? o : {};
    if (!s.families || typeof s.families !== "object") s.families = {};
    if (!s.queue || typeof s.queue !== "object" || Array.isArray(s.queue)) s.queue = {};
    if (typeof s.cleanupDay !== "string") s.cleanupDay = "";
    Object.keys(s.queue).forEach(k => {
        const q = s.queue[k];
        if (q && typeof q === "object" && !q.kind && q.typ) { q.kind = KIND_FORMER[q.typ] || q.typ; delete q.typ; }
    });
    return s;
}
function readState() {
    try {
        const raw = $app.store().get(STORE_KEY);
        if (raw) return normState(JSON.parse(String(raw)));
    } catch (e) { /* from the file */ }
    let s = emptyState();
    // the state file of version 1.x is taken over once (written again under the new name by writeState)
    const txt = readText(STATE_FILE) || readText(STATE_FILE_FORMER);
    if (txt) {
        try { s = normState(JSON.parse(txt)); } catch (e) { s = emptyState(); }
    }
    try { $app.store().set(STORE_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
    return s;
}
function writeState(s) {
    const txt = JSON.stringify(s);
    try { $app.store().set(STORE_KEY, txt); } catch (e) { /* ignore */ }
    try { $os.writeFile(STATE_FILE, txt, 420); } catch (e) {
        console.log("[Board] State could not be saved: " + e.message);
    }
    try { if (readText(STATE_FILE_FORMER)) $os.remove(STATE_FILE_FORMER); } catch (e) { /* removed next time */ }
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function str(v, max) { return String(v == null ? "" : v).slice(0, max || 200); }
function cleanId(v) { return String(v || "").replace(/[^A-Za-z0-9_:\-]/g, "").slice(0, 40); }
// Today's date on the clock of the family (pinn-time.js: time zone of a family admin; Europe/Berlin without a stored zone).
// Without a family ID (server-wide upkeep) Europe/Berlin.
function todayOf(familyId) {
    const Z = require(`${__hooks}/pinn-time.js`);
    return Z.wallOf(familyId ? Z.clockOfFamily(familyId) : Z.berlinClock()).iso;
}
function berlinHour() { const Z = require(`${__hooks}/pinn-time.js`); return Z.wallOf(Z.berlinClock()).hour; }
// English text of pinn. (pinn-pushtext.js) - the push sending translates it into the language of each receiver
function T(key, vals) { return require(`${__hooks}/pinn-pushtext.js`).text(key, vals); }

function isArchived(n, today) {
    if (!n) return true;
    if (n.archived) return true;
    if (n.expires && /^\d{4}-\d{2}-\d{2}$/.test(n.expires) && n.expires < today) return true;
    if (n.type === "countdown" && n.date && /^\d{4}-\d{2}-\d{2}$/.test(n.date) && n.date < today) return true;
    return false;
}
function snippet(text, max) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    const m = max || 120;
    return t.length > m ? t.slice(0, m - 1) + "…" : t;
}
function dayDiff(fromIso, toIso) {
    const a = fromIso.split("-").map(Number), b = toIso.split("-").map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / DAY_MS);
}
function joinNames(list) { return require(`${__hooks}/pinn-pushtext.js`).names(list.filter(Boolean)); }

// Name for <who> (member or "u:<profile>")
function whoName(key, members, fallback) {
    const k = String(key || "");
    if (k.indexOf("u:") === 0) {
        try { return $app.findRecordById("profiles", k.slice(2)).getString("username"); } catch (e) { return fallback || T("push.word.someone"); }
    }
    const m = (members || []).find(x => x.id === k);
    return m ? (m.name || T("push.word.someone")) : (fallback || T("push.word.someone"));
}
// <who> key of a recipient
function personKeys(p) {
    const keys = ["u:" + p.userId];
    if (p.memberId) keys.push(p.memberId);
    return keys;
}
function isPerson(p, whoKey) {
    return !!whoKey && personKeys(p).indexOf(String(whoKey)) !== -1;
}
function isAuthor(p, n) {
    return (n.authorUser && n.authorUser === p.userId) || (n.author && p.memberId && n.author === p.memberId);
}
function isAddressed(p, n) {
    const to = Array.isArray(n.to) ? n.to : [];
    return to.some(k => isPerson(p, k));
}

// ---------------------------------------------------------------------------------------------
// After saving: detect new things and queue them
// ---------------------------------------------------------------------------------------------
function afterSave(familyId, data, actorUserId) {
    if (!familyId || !data || typeof data !== "object") return;
    const notes = Array.isArray(data.pinboard) ? data.pinboard : [];
    const state = readState();
    const first = !state.families[familyId];
    const fam = state.families[familyId] || { seen: {}, reminders: [], sent: {} };
    if (!fam.seen || typeof fam.seen !== "object") fam.seen = {};
    const now = Date.now();
    const today = todayOf(familyId);
    // The very first time (switch-over) take over everything existing as known - only freshly
    // created things (last 2 minutes) are still reported.
    const recentLimit = first ? now - 2 * MIN_MS : now - NEW_MAX_AGE;
    const seenNow = {};
    const reminders = [];
    let queued = 0;

    const queue = (key, entry) => {
        const old = state.queue[key];
        entry.familyId = familyId;
        entry.dueAt = now + SEND_DELAY_MS;
        entry.createdAt = old ? old.createdAt : now;
        if (old && Array.isArray(old.who) && Array.isArray(entry.who)) {
            entry.who = old.who.concat(entry.who.filter(w => !old.who.some(o => o.k === w.k && o.e === w.e))).slice(0, 20);
        }
        state.queue[key] = entry;
        queued++;
    };

    notes.forEach(n => {
        if (!n || typeof n !== "object") return;
        const nid = cleanId(n.id);
        if (!nid) return;
        const archived = isArchived(n, today);
        const kN = "n|" + nid;
        seenNow[kN] = 1;
        if (!fam.seen[kN] && !archived && (Number(n.createdAt) || 0) > recentLimit) {
            queue(familyId + "|new|" + nid, { kind: "new", note: nid, actorUser: str(n.authorUser, 30), actor: str(n.author, 40) });
        }
        (Array.isArray(n.comments) ? n.comments : []).forEach(c => {
            const cid = cleanId(c && c.id);
            if (!cid) return;
            const kC = "c|" + nid + "|" + cid;
            seenNow[kC] = 1;
            if (!fam.seen[kC] && (Number(c.at) || 0) > recentLimit) {
                queue(familyId + "|reply|" + nid + "|" + cid, { kind: "reply", note: nid, comment: cid, actorUser: str(c.authorUser, 30), actor: str(c.author, 40) });
            }
        });
        const reactions = (n.reactions && typeof n.reactions === "object") ? n.reactions : {};
        Object.keys(reactions).forEach(k => {
            const emo = str(reactions[k], 8);
            if (!emo) return;
            const kR = "r|" + nid + "|" + cleanId(k) + "|" + emo;
            seenNow[kR] = 1;
            if (!fam.seen[kR] && !first) queue(familyId + "|reaction|" + nid, { kind: "reaction", note: nid, who: [{ k: cleanId(k), e: emo }] });
        });
        const votes = (n.votes && typeof n.votes === "object") ? n.votes : {};
        Object.keys(votes).forEach(k => {
            const kV = "v|" + nid + "|" + cleanId(k);
            seenNow[kV] = 1;
            if (!fam.seen[kV] && !first) queue(familyId + "|vote|" + nid, { kind: "vote", note: nid, who: [{ k: cleanId(k), e: "" }] });
        });
        const at = Number(n.remindAtMs) || 0;
        if (at && !archived && at > now - REMIND_LATE_MS && at < now + 400 * DAY_MS) reminders.push({ note: nid, at: at });
    });

    fam.seen = seenNow;
    fam.reminders = reminders.sort((a, b) => a.at - b.at).slice(0, 200);
    // remember sent reminders for 7 days
    const sent = fam.sent && typeof fam.sent === "object" ? fam.sent : {};
    Object.keys(sent).forEach(k => { if (!(sent[k] > now - 7 * DAY_MS)) delete sent[k]; });
    fam.sent = sent;
    state.families[familyId] = fam;
    writeState(state);
    if (queued) console.log("[Board] " + queued + " notice(s) queued.");
}

// ---------------------------------------------------------------------------------------------
// Build messages
// ---------------------------------------------------------------------------------------------
function noteHeadline(n) {
    if (n.type === "list") return str(n.title, 80) || "List";
    if (n.type === "poll") return str(n.title, 80) || "Poll";
    if (n.type === "countdown") return str(n.title, 80) || T("push.word.countdown");
    if (n.type === "photo") return snippet(n.text, 60) || "Photo";
    return snippet(n.title || n.text, 60) || "Note";
}

function newNoteMessage(n, members, today) {
    const author = whoName(n.author || (n.authorUser ? "u:" + n.authorUser : ""), members, n.authorName);
    const to = Array.isArray(n.to) ? n.to : [];
    const toNames = to.map(k => whoName(k, members, "")).filter(Boolean);
    const imp = n.important ? "❗ " : "";
    let title = "", text = "";
    if (n.type === "kudos") {
        title = "💛 " + T("push.board.thanks", { name: author });
        text = toNames.length ? T("push.board.justBecauseTo", { names: joinNames(toNames) }) : T("push.board.justBecause");
        if (snippet(n.text, 160)) text = (toNames.length ? joinNames(toNames) + ": " : "") + snippet(n.text, 160);
    } else if (n.type === "list") {
        const items = (Array.isArray(n.items) ? n.items : []).filter(i => i && !i.done).map(i => str(i.text, 40));
        title = imp + "✅ " + (str(n.title, 60) ? author + ": " + str(n.title, 60) : T("push.board.newList", { name: author }));
        text = items.length ? snippet(items.slice(0, 4).join(", ") + (items.length > 4 ? " …" : ""), 160) : T("push.board.tapView");
    } else if (n.type === "photo") {
        title = imp + "📷 " + T("push.board.photo", { name: author });
        text = snippet(n.text, 160) || T("push.board.tapView");
    } else if (n.type === "poll") {
        title = imp + "📊 " + T("push.board.poll", { name: author });
        text = T("push.board.voteNow", { question: snippet(n.title, 120) || T("push.word.newPoll") });
    } else if (n.type === "countdown") {
        const rest = snippet(n.text, 100) ? " – " + snippet(n.text, 100) : "";
        let when = "";
        if (n.date && /^\d{4}-\d{2}-\d{2}$/.test(n.date)) {
            const d = dayDiff(today, n.date);
            when = d <= 0 ? T("push.board.today", { rest: rest }) : d === 1 ? T("push.board.tomorrow", { rest: rest }) : T("push.board.daysLeft", { n: d, rest: rest });
        }
        title = imp + "⏳ " + (str(n.title, 60) || T("push.word.countdown"));
        text = when || snippet(n.text, 100) || T("push.board.countdownFrom", { name: author });
    } else {
        title = imp + "📌 " + (n.important ? author : T("push.board.pinned", { name: author }));
        text = snippet(n.title ? n.title + ": " + (n.text || "") : n.text, 180) || T("push.board.tapView");
    }
    if (toNames.length && n.type !== "kudos") title = T("push.board.forNames", { title: title, names: joinNames(toNames) });
    return { title: title, text: text };
}

// ---------------------------------------------------------------------------------------------
// Schedule (every minute): send queued entries and reminders
// ---------------------------------------------------------------------------------------------
function runCron() {
    const state = readState();
    const now = Date.now();
    const dueByFamily = {};
    let changed = false;

    Object.keys(state.queue).forEach(k => {
        const q = state.queue[k];
        if (!q || typeof q.dueAt !== "number" || q.dueAt < now - QUEUE_MAX_AGE) { delete state.queue[k]; changed = true; return; }
        if (q.dueAt <= now) {
            (dueByFamily[q.familyId] = dueByFamily[q.familyId] || { queue: [], reminders: [] }).queue.push({ key: k, entry: q });
        }
    });
    Object.keys(state.families).forEach(fid => {
        const fam = state.families[fid];
        (fam.reminders || []).forEach(r => {
            const sk = r.note + "|" + r.at;
            if (r.at <= now && r.at > now - REMIND_LATE_MS && !(fam.sent && fam.sent[sk])) {
                (dueByFamily[fid] = dueByFamily[fid] || { queue: [], reminders: [] }).reminders.push(r);
            }
        });
    });

    const fids = Object.keys(dueByFamily);
    if (!fids.length) {
        if (changed) writeState(state);
        dailyCleanup(state);
        return;
    }

    const processedKeys = [];
    const sentReminders = {};
    fids.forEach(fid => {
        const due = dueByFamily[fid];
        due.queue.forEach(x => processedKeys.push(x.key));
        try {
            sendForFamily(fid, due, sentReminders);
        } catch (err) {
            console.log("[Board] Sending failed: " + err.message);
        }
    });

    // Read in again (saving may have happened in between) and only remove what was handled
    const fresh = readState();
    processedKeys.forEach(k => {
        const q = fresh.queue[k];
        if (q && q.dueAt <= now) delete fresh.queue[k];
    });
    Object.keys(sentReminders).forEach(fid => {
        const fam = fresh.families[fid];
        if (!fam) return;
        fam.sent = fam.sent || {};
        sentReminders[fid].forEach(sk => { fam.sent[sk] = now; });
    });
    Object.keys(fresh.queue).forEach(k => {
        const q = fresh.queue[k];
        if (!q || typeof q.dueAt !== "number" || q.dueAt < now - QUEUE_MAX_AGE) delete fresh.queue[k];
    });
    writeState(fresh);
    dailyCleanup(fresh);
}

function sendForFamily(familyId, due, sentReminders) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const push = require(`${__hooks}/pinn-push.js`);
    const data = lib.loadFamilyDataFor(familyId) || {};
    const members = Array.isArray(data.members) ? data.members : [];
    const notes = Array.isArray(data.pinboard) ? data.pinboard : [];
    const byId = {};
    notes.forEach(n => { if (n && n.id) byId[cleanId(n.id)] = n; });
    const today = todayOf(familyId);
    sentReminders[familyId] = sentReminders[familyId] || [];

    if (!push.engineSupportsPush()) {
        due.reminders.forEach(r => sentReminders[familyId].push(r.note + "|" + r.at));
        return;
    }
    const people = push.subscribedPeople(familyId, members);
    if (!people.length) {
        due.reminders.forEach(r => sentReminders[familyId].push(r.note + "|" + r.at));
        return;
    }
    const deliver = (p, n, msg, urgency) => {
        try {
            push.notifyUser(p.userId, {
                title: msg.title,
                text: msg.text,
                url: "/?board=" + encodeURIComponent(n.id),
                tag: msg.tag || ("board-" + cleanId(n.id)),
                urgency: urgency || "normal",
            });
        } catch (e) {
            console.log("[Board] Message could not be delivered: " + e.message);
        }
    };

    due.queue.forEach(x => {
        const q = x.entry;
        const n = byId[q.note];
        if (!n || isArchived(n, today)) return; // meanwhile deleted or taken down

        if (q.kind === "new") {
            const msg = newNoteMessage(n, members, today);
            const forAll = !Array.isArray(n.to) || !n.to.length;
            people.forEach(p => {
                if ((q.actorUser && p.userId === q.actorUser) || (q.actor && p.memberId && p.memberId === q.actor)) return;
                const s = p.settings || {};
                const addressed = isAddressed(p, n);
                let ok = false;
                if (addressed || n.important) ok = s.boardMe !== false;
                if (!ok && forAll) ok = s.boardAll !== false;
                if (!forAll && !addressed) ok = false; // Note to others: do not disturb
                if (ok) deliver(p, n, msg, n.important ? "high" : "normal");
            });
        } else if (q.kind === "reply") {
            const c = (Array.isArray(n.comments) ? n.comments : []).find(x2 => cleanId(x2 && x2.id) === q.comment);
            if (!c) return;
            const who = whoName(c.author || (c.authorUser ? "u:" + c.authorUser : ""), members, c.authorName);
            const msg = { title: "💬 " + T("push.board.replied", { name: who }), text: "“" + noteHeadline(n) + "” – " + (snippet(c.text, 150) || "…"), tag: "board-reply-" + cleanId(n.id) };
            const others = (Array.isArray(n.comments) ? n.comments : []).filter(x2 => x2 && x2 !== c);
            people.forEach(p => {
                if ((c.authorUser && p.userId === c.authorUser) || (c.author && p.memberId && p.memberId === c.author)) return;
                const involved = isAuthor(p, n) || isAddressed(p, n) ||
                    others.some(o => (o.authorUser && o.authorUser === p.userId) || (o.author && p.memberId && o.author === p.memberId));
                if (!involved || (p.settings || {}).boardReplies === false) return;
                deliver(p, n, msg);
            });
        } else if (q.kind === "reaction" || q.kind === "vote") {
            const who = (Array.isArray(q.who) ? q.who : []).filter(w => {
                if (q.kind === "reaction") return n.reactions && n.reactions[w.k] === w.e;
                return n.votes && n.votes[w.k] !== undefined;
            });
            if (!who.length) return;
            people.forEach(p => {
                if (!isAuthor(p, n) || (p.settings || {}).boardReplies === false) return;
                const list = who.filter(w => !isPerson(p, w.k));
                if (!list.length) return;
                const names = joinNames(list.map(w => whoName(w.k, members, "")));
                const msg = q.kind === "reaction"
                    ? { title: list.map(w => w.e).filter((e, i, a) => a.indexOf(e) === i).join("") + " " + T("push.board.reaction"),
                        text: T("push.board.reactionLine", { names: joinNames(list.map(w => whoName(w.k, members, "") + " " + w.e)), text: noteHeadline(n) }),
                        tag: "board-reaction-" + cleanId(n.id) }
                    : { title: "📊 " + T("push.board.votes"),
                        text: T(list.length === 1 ? "push.board.voted" : "push.board.votedMany", { name: names, names: names, text: noteHeadline(n) }),
                        tag: "board-vote-" + cleanId(n.id) };
                deliver(p, n, msg);
            });
        }
    });

    due.reminders.forEach(r => {
        sentReminders[familyId].push(r.note + "|" + r.at);
        const n = byId[r.note];
        if (!n || isArchived(n, today) || Number(n.remindAtMs) !== r.at) return; // changed/deleted
        const forAll = !Array.isArray(n.to) || !n.to.length;
        const headline = n.type === "note" || !n.type ? snippet(n.title || n.text, 70) : noteHeadline(n);
        const msg = {
            title: "⏰ " + (headline || T("push.board.reminder")),
            text: (n.type === "note" || !n.type) ? (snippet(n.title ? n.text : "", 150) || T("push.board.reminder")) : (snippet(n.text, 150) || T("push.board.reminder")),
            tag: "board-reminder-" + cleanId(n.id),
        };
        people.forEach(p => {
            if ((p.settings || {}).boardReminder === false) return;
            if (!forAll && !isAddressed(p, n) && !isAuthor(p, n)) return;
            deliver(p, n, msg, "high");
        });
    });
}

// ---------------------------------------------------------------------------------------------
// Once a day: delete photos without a note (older than 1 day, so that offline uploads have time)
// ---------------------------------------------------------------------------------------------
function dailyCleanup(state) {
    const today = todayOf("");
    if (state.cleanupDay === today || berlinHour() < 3) return;
    const fresh = readState();
    fresh.cleanupDay = today;
    writeState(fresh);
    if (!findCol(COL)) return;
    let recs = [];
    try {
        const cutoff = new Date(Date.now() - DAY_MS).toISOString().replace("T", " ");
        recs = $app.findRecordsByFilter(COL, "created < {:c}", "", 2000, 0, { c: cutoff });
    } catch (e) { return; }
    if (!recs.length) return;
    const lib = require(`${__hooks}/pinn-users.js`);
    const refsByFamily = {};
    let removed = 0;
    recs.forEach(rec => {
        const fid = rec.getString("family");
        if (!fid) return;
        if (!refsByFamily[fid]) {
            const refs = {};
            try {
                const data = lib.loadFamilyDataFor(fid) || {};
                (Array.isArray(data.pinboard) ? data.pinboard : []).forEach(n => { if (n && n.photo && n.photo.rec) refs[String(n.photo.rec)] = true; });
                refsByFamily[fid] = refs;
            } catch (e) { refsByFamily[fid] = null; }
        }
        const refs = refsByFamily[fid];
        if (!refs || refs[rec.id]) return;
        try { $app.delete(rec); removed++; } catch (e) { /* next time */ }
    });
    if (removed) console.log("[Board] " + removed + " photo(s) without a note deleted.");
}

// ---------------------------------------------------------------------------------------------
// Called by pinn. (add-on interface, since 1.172.0)
// ---------------------------------------------------------------------------------------------
// After the data area "pinboard" of a family was saved (pinn-areas.js -> pinn-addons.js#areaSaved; an adapted add-on gets the
// English name of the area, "pinnwand" until 2.0.2)
function afterAreaSave(area, familyId, saved, actorUserId) {
    if (area === "pinboard" || area === "pinnwand") afterSave(familyId, saved, actorUserId);
}
// The bell (pinn-notices.js#afterSave): new notes and replies since the last save. ctx = helpers of pinn-notices.js
// { now, maxAge, byId, arr, cleanText, record(type, ref, sub, title, items) }. Moved from pinn-hinweise.js (1.171). The kinds of
// the bell entries ("pinnwand", "pinnwand-antwort") and the key "pinnwand:<note>" keep their names (stored in the notices).
function bellAfterSave(oldData, newData, ctx) {
    if (!Array.isArray(oldData && oldData.pinboard)) return;
    const byId = ctx.byId, arr = ctx.arr, cleanText = ctx.cleanText;
    const oldNotes = byId(oldData.pinboard);
    const fresh2 = ms => !ms || Number(ms) >= ctx.now - ctx.maxAge;
    const newNotes = [];
    arr(newData.pinboard).forEach(n => {
        if (!n || !n.id) return;
        const prev = oldNotes[n.id];
        const head = cleanText(n.title || n.text || (n.type === "photo" ? "Photo" : "Note"), 80) || "Note";
        if (!prev) {
            if (!n.archived && fresh2(n.createdAt)) newNotes.push({ id: n.id, t: head, k: "pinnwand:" + n.id });
            return;
        }
        const hadC = byId(prev.comments);
        const replies = arr(n.comments).filter(c => c && c.id && c.text && !hadC[c.id] && fresh2(c.at))
            .map(c => ({ id: c.id, t: cleanText(c.text, 120) }));
        if (replies.length) ctx.record("pinnwand-antwort", n.id, n.type || "", head, replies);
    });
    if (newNotes.length) ctx.record("pinnwand", "pinnwand", "", "Board", newNotes);
}

module.exports = { ensureSchema, afterSave, afterAreaSave, bellAfterSave, runCron, COL };
