// pb_hooks/pinn-tasks.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Tasks now live directly on the NAS in the PocketBase collection "aufgaben" - no longer in the
// Apple tasks calendar. The former calendar variant is commented out in calendar-sync.js
// (search for "AUSGEKLAMMERT") in case it is needed once more.
//
// Gentle on CPU and memory:
//  - no iCloud access: creating, ticking off, editing and deleting are single database accesses
//  - household tasks (cleaning, trash bin, collection dates) are only checked once per hour
//    (plus immediately when a household rule is changed)
//  - the family data is only re-read when it has changed (cache)
//  - for the collection date detection, the calendar is only read from the file that exists anyway
//    and only parsed if there is anything in it for tomorrow
//  - completed tasks are deleted after 2 days at the latest, depending on the setting
//
// Fields of the collection "tasks" (until 2.0.0 "aufgaben"):
//   title, notes (incl. the "assigned" line), due (YYYY-MM-DD),
//   time_from/until (HH:MM, empty = all day), done, done_at (ISO time),
//   household (rule key for automatically generated tasks, otherwise empty),
//   missed (how often the household task was not completed before),
//   family (which family the task belongs to - each family only sees its own)
// Access only via the signed-in routes in tasks.pb.js (collection API locked).
//
// Rotation & statistics (since 1.26): collection "household_history" - one small entry per generated household task
// (rule, title, task, due, assignee, done_by, status: open|done|missed|skipped).
// It stays even if the task itself is deleted after ticking off (entries older than 400 days
// are cleared away by the hourly run). From it result:
//  - Rotation (rule with rotate = 'round_robin' | 'fair' and at least two responsible people): each new task
//    goes to exactly one person - in turn, or to whoever has completed the least
//    in the last 30 days. If the previous task was missed, the same person stays responsible.
//  - Statistics "Who does how much?" (GET /api/pinn/tasks/statistics).
//
// Maintenance plan (since 1.28, menu "House"): familien_daten → houseMaintenance
//   [{ id, title, icon, months, next ('YYYY-MM-DD', next due date set by hand), nextSet (when it was set),
//      last (last completed, maintained by the app), lead (create this many days beforehand), assignedMemberIds, rotate, active }]
//   Unlike cleaning/waste: the task stays open until it is completed (no "missed"). The next
//   due date counts from the completion day (+ interval in months). History entries with rule "w:<ID>";
//   if a maintenance task is deleted, it counts as skipped (status "uebersprungen") - it then
//   only comes back in the next cycle.
//
// Waste collection (since 1.31): collection dates come from the family's waste calendar (pinn-waste.js) AND as
// before from the calendar file. For every bin whose waste type is collected tomorrow, the task
// "... take out" is created today (on the day before). Once the collection is over (collection day from 12 o'clock), the still
// open task is ticked off automatically - it then does not count as missed (in the history: completed by the
// responsible person). The reminder on the day before is sent by pinn-push.js (wasteInfo).
//
// Extra reminder (since 1.57): field "erinnerung" (HH:MM, empty = off). On the due date,
// pinn-push.js (runTaskReminders) sends a push to the responsible people at this time. Automatically generated
// tasks take over the time from their rule when created (remindAt for cleaning, trash bin and
// maintenance); vehicle tasks bring it along from the app. After that it can be changed per task.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const TASKS = "tasks";
const HOUR_MS = 3600000, DAY_MS = 86400000;
const FAMILY_CACHE_KEY = "pinnTasksFamily:"; // + family ID
const LOCK_KEY = "pinnTasksLock";
const HISTORY = "household_history";

// --- Time (clock of the family, pinn-time.js: time zone of a family admin; Europe/Berlin without a stored zone) ---
// "Wall time" = UTC milliseconds shifted by the offset of the family's zone, so getUTC...() gives the local date and time.
// Without a family ID (server-wide upkeep) Europe/Berlin.
function famClock(familyId) {
    const Z = require(`${__hooks}/pinn-time.js`);
    return familyId ? Z.clockOfFamily(familyId) : Z.berlinClock();
}
function tzOffsetMs(utcMs, familyId) { return famClock(familyId).offsetMs(utcMs); }
function wallNow(familyId) { const n = Date.now(); return n + tzOffsetMs(n, familyId); }
function pad2(n) { return (n < 10 ? "0" : "") + n; }
function wallIso(wall) { const d = new Date(wall); return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate()); }
function isoToWall(iso) { const p = String(iso).split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
function isIsoDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }
function isTime(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || "")); }

// =============================================================================================
// Create the collection (on start, only if it is missing)
// =============================================================================================
function familyCollection() {
    try { return $app.findCollectionByNameOrId("families"); } catch (e) { return null; }
}

// Create the collection if it is missing. The field "familie" on an existing collection is added by
// pinn-users.js. It is created in the format new Collection({...}) - this works reliably in this
// PocketBase version.
function ensureSchema() {
    ensureHistory();
    let col = null;
    try { col = $app.findCollectionByNameOrId(TASKS); } catch (err) { col = null; }
    if (col) { ensureReminderField(col); ensureSteps(); return; }
    try {
        const fam = familyCollection();
        const fields = [
            { name: "title", type: "text", required: true, max: 300 },
            { name: "notes", type: "text", max: 5000 },
            { name: "due", type: "text", max: 10 },
            { name: "time_from", type: "text", max: 5 },
            { name: "until", type: "text", max: 5 },
            { name: "done", type: "bool" },
            { name: "done_at", type: "text", max: 30 },
            { name: "household", type: "text", max: 300 },
            { name: "missed", type: "number", onlyInt: true },
            { name: "reminder", type: "text", max: 5 },
            { name: "steps", type: "json", maxSize: 60000 },
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
            { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ];
        if (fam) fields.push({ name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false });
        // Reachable only via the checked routes
        $app.save(new Collection({
            type: "base",
            name: TASKS,
            fields: fields,
            indexes: [
                "CREATE INDEX `idx_tasks_household` ON `" + TASKS + "` (`household`)",
                "CREATE INDEX `idx_tasks_done` ON `" + TASKS + "` (`done`, `done_at`)",
            ],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Tasks] Collection \"" + TASKS + "\" created.");
        ensureSteps();
    } catch (err) {
        console.log("[Tasks] Could not create the collection: " + err.message);
    }
}

// Steps and photo of a task (since 2.9.0): field "steps" [{ id, t (text), d (done) }] and the collection "task_photos"
// (task, family, stamp, data = JPEG as data URL, already shrunk by the app). The photo has a record of its own, so that the
// task list, which every device loads again and again, stays small.
const PHOTOS = "task_photos";
const PHOTO_MAX = 1200000;
function ensureSteps() {
    try { require(`${__hooks}/pinn-users.js`).addField(TASKS, { name: "steps", type: "json", maxSize: 60000 }); } catch (e) { console.log("[Tasks] Field \"steps\": " + e.message); }
    try { if ($app.findCollectionByNameOrId(PHOTOS)) return; } catch (e) { /* missing */ }
    try {
        const fam = familyCollection();
        const col = $app.findCollectionByNameOrId(TASKS);
        const fields = [
            { name: "task", type: "relation", collectionId: col.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
            { name: "stamp", type: "text", max: 20 },
            { name: "data", type: "text", max: PHOTO_MAX },
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        ];
        if (fam) fields.push({ name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false });
        $app.save(new Collection({ type: "base", name: PHOTOS, fields: fields,
            indexes: ["CREATE INDEX `idx_task_photos_task` ON `" + PHOTOS + "` (`task`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null }));
        console.log("[Tasks] Collection \"" + PHOTOS + "\" created.");
    } catch (e) { console.log("[Tasks] Collection \"" + PHOTOS + "\": " + e.message); }
}
function cleanSteps(v) {
    const used = {};
    return (Array.isArray(v) ? v : []).slice(0, 50).map(s => ({
        id: /^[a-z0-9]{4,20}$/.test(String((s && s.id) || "")) ? String(s.id) : $security.randomStringWithAlphabet(8, "abcdefghijklmnopqrstuvwxyz0123456789"),
        t: String((s && s.t) || "").replace(/\s+/g, " ").trim().slice(0, 200), d: !!(s && s.d),
    })).filter(s => s.t && !used[s.id] && (used[s.id] = true));
}
function stepsOf(rec) {
    try { const v = JSON.parse(rec.getString("steps") || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
// Tick off one step (kids too). Unknown steps are ignored - somebody removed it in the meantime.
function setStep(familyId, id, stepId, done) {
    const rec = findOwn(familyId, id);
    const steps = stepsOf(rec);
    const s = steps.find(x => x.id === String(stepId || ""));
    if (s && s.d !== !!done) { s.d = !!done; rec.set("steps", steps); $app.save(rec); }
    return toClient(rec, photoStamps(familyId, rec.id));
}
function photoRecord(taskId) {
    try { return $app.findFirstRecordByFilter(PHOTOS, "task = {:t}", { t: String(taskId) }); } catch (e) { return null; }
}
// { <task>: stamp } without reading the pictures themselves
function photoStamps(familyId, taskId) {
    const out = {};
    try {
        const rows = arrayOf(new DynamicModel({ task: "", stamp: "" }));
        $app.db().newQuery("SELECT task, stamp FROM " + PHOTOS + " WHERE family = {:f}" + (taskId ? " AND task = {:t}" : "")).bind({ f: String(familyId), t: String(taskId || "") }).all(rows);
        for (let i = 0; i < rows.length; i++) out[rows[i].task] = rows[i].stamp;
    } catch (e) { /* no photos yet */ }
    return out;
}
function photoValid(data) { return typeof data === "string" && data.length <= PHOTO_MAX && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+\/=]+$/.test(data); }
// data = "" removes the photo
function setPhoto(familyId, id, data) {
    const task = findOwn(familyId, id);
    let rec = photoRecord(task.id);
    if (!data) { if (rec) $app.delete(rec); return toClient(task, {}); }
    if (!photoValid(data)) throw new Error(srvMsg("srv.photoInvalid"));
    if (!rec) { rec = new Record($app.findCollectionByNameOrId(PHOTOS)); rec.set("task", task.id); rec.set("family", familyId); }
    rec.set("data", data);
    rec.set("stamp", String(Date.now()));
    $app.save(rec);
    return toClient(task, photoStamps(familyId, task.id));
}
function photoOf(familyId, id) {
    const task = findOwn(familyId, id);
    const rec = photoRecord(task.id);
    return rec ? { data: rec.getString("data"), stamp: rec.getString("stamp") } : { data: "", stamp: "" };
}
// Trash: the photo comes back with the task
function restoreExtra(familyId, taskId, extra) {
    if (extra && photoValid(extra.photo)) setPhoto(familyId, taskId, extra.photo);
}

// Add the field "erinnerung" (since 1.57) to an already existing collection
function ensureReminderField(col) {
    try {
        try { if (col.fields.getByName("reminder")) return; } catch (e) { /* missing */ }
        let field = null;
        try { if (typeof TextField === "function") field = new TextField({ name: "reminder", max: 5 }); } catch (e) { field = null; }
        if (!field) {
            const tmp = new Collection({ type: "base", name: "pinn_tmp_erinnerung", fields: [{ name: "reminder", type: "text", max: 5 }] });
            field = tmp.fields.getByName("reminder");
        }
        col.fields.add(field);
        $app.save(col);
        console.log("[Tasks] Field \"erinnerung\" added.");
    } catch (err) {
        console.log("[Tasks] Field \"erinnerung\" could not be created: " + err.message);
    }
}
function remindOf(v) { return isTime(v) ? String(v) : ""; }
function hasReminderField(rec) {
    try { return !!rec.collection().fields.getByName("reminder"); } catch (e) { return false; }
}

// History of the household tasks (rotation & statistics) - only create if it is missing
function ensureHistory() {
    try { if ($app.findCollectionByNameOrId(HISTORY)) return true; } catch (err) { /* missing */ }
    try {
        const fam = familyCollection();
        const fields = [
            { name: "rule", type: "text", max: 100 },
            { name: "title", type: "text", max: 300 },
            { name: "task", type: "text", max: 30 },
            { name: "due", type: "text", max: 10 },
            { name: "assignee", type: "text", max: 100 },
            { name: "done_by", type: "text", max: 100 },
            { name: "status", type: "text", max: 20 },
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
            { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ];
        if (fam) fields.push({ name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false });
        $app.save(new Collection({
            type: "base",
            name: HISTORY,
            fields: fields,
            indexes: [
                "CREATE INDEX `idx_household_history_rule` ON `" + HISTORY + "` (`rule`, `due`)",
                "CREATE INDEX `idx_household_history_task` ON `" + HISTORY + "` (`task`)",
                "CREATE INDEX `idx_household_history_due` ON `" + HISTORY + "` (`due`)",
            ],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Tasks] Collection \"" + HISTORY + "\" created.");
        return true;
    } catch (err) {
        console.log("[Tasks] Could not create collection \"" + HISTORY + "\": " + err.message);
        return false;
    }
}
function historyOk() {
    try { return !!$app.findCollectionByNameOrId(HISTORY); } catch (e) { return false; }
}
function historyFor(familyId, taskId) {
    if (!taskId || !historyOk()) return null;
    try {
        const r = $app.findRecordsByFilter(HISTORY, "family = {:f} && task = {:a}", "-created", 1, 0, { f: familyId, a: String(taskId) });
        return r.length ? r[0] : null;
    } catch (e) { return null; }
}
function historyAdd(familyId, data) {
    if (!historyOk()) return null;
    try {
        const rec = new Record($app.findCollectionByNameOrId(HISTORY));
        rec.set("family", familyId);
        rec.set("rule", String(data.rule || "").slice(0, 100));
        rec.set("title", String(data.title || "").slice(0, 300));
        rec.set("task", String(data.task || ""));
        rec.set("due", String(data.due || ""));
        rec.set("assignee", String(data.assignee || ""));
        rec.set("done_by", String(data.doneBy || ""));
        rec.set("status", data.status || "open");
        $app.save(rec);
        return rec;
    } catch (e) {
        console.log("[Household history] " + e.message);
        return null;
    }
}
// Remove open history entries of deleted tasks (completed ones stay for the statistics)
function historyDropOpen(familyId, taskId) {
    const v = historyFor(familyId, taskId);
    if (v && v.getString("status") === "open") { try { $app.delete(v); } catch (e) { /* ignore */ } }
}
// Member behind a profile
function memberOfUser(userId) {
    if (!userId) return "";
    try { return $app.findRecordById("profiles", userId).getString("member"); } catch (e) { return ""; }
}

// =============================================================================================
// Reading / writing
// =============================================================================================
// stamps = photoStamps() of the family
function toClient(r, stamps) {
    return {
        id: r.id,
        title: r.getString("title"),
        notes: r.getString("notes"),
        dueDate: r.getString("due"),
        fromTime: r.getString("time_from"),
        toTime: r.getString("until"),
        done: r.getBool("done"),
        doneAt: r.getString("done_at"),
        household: r.getString("household"),
        missed: r.getInt("missed"),
        remindAt: remindOf(r.getString("reminder")),
        steps: stepsOf(r),
        photo: (stamps && stamps[r.id]) || "",
    };
}

function listAll(familyId) {
    if (!familyId) return [];
    let recs = [];
    try { recs = $app.findRecordsByFilter(TASKS, "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { recs = []; }
    const stamps = photoStamps(familyId);
    return recs.map(r => toClient(r, stamps));
}

// Only find a task if it belongs to the given family
function findOwn(familyId, id) {
    const rec = $app.findRecordById(TASKS, String(id || ""));
    if (!familyId || rec.getString("family") !== familyId) throw new Error(srvMsg("srv.taskNotFound"));
    return rec;
}

// Creates a task or changes it. body: {id?, neu?, title, notes, dueDate, fromTime?, toTime?}
function saveTask(body, actorUserId, familyId) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    if (!familyId) throw new Error(srvMsg("srv.profileNoFamily"));
    const title = String(body.title || "").trim().slice(0, 300);
    if (!title) throw new Error(srvMsg("srv.enterTitle"));
    const dueDate = String(body.dueDate || "");
    if (!isIsoDate(dueDate)) throw new Error(srvMsg("srv.enterDueDate"));
    const fromTime = isTime(body.fromTime) ? String(body.fromTime) : "";
    const toTime = isTime(body.toTime) ? String(body.toTime) : "";
    const hasWindow = !!(fromTime && toTime);
    const notes = String(body.notes || "").slice(0, 5000);

    // New tasks can bring their identifier along from the app (body.neu + body.id), so that they can
    // be created offline and submitted later without duplicates: if a task with this identifier
    // already exists (e.g. because the first transmission arrived but the response did not), it is
    // only updated.
    let rec = null;
    let previousNotes = "";
    let isUpdate = false;
    const clientId = String(body.id || "");
    if (clientId) {
        try { rec = findOwn(familyId, clientId); } catch (e) { rec = null; }
        if (rec) {
            isUpdate = true;
            previousNotes = rec.getString("notes");
        } else if (!body.new || !/^[a-z0-9]{15}$/.test(clientId)) {
            throw new Error(srvMsg("srv.taskNotFound"));
        }
    }
    if (!rec) {
        rec = new Record($app.findCollectionByNameOrId(TASKS));
        if (clientId) rec.set("id", clientId);
        rec.set("done", false);
        rec.set("done_at", "");
        rec.set("household", "");
        rec.set("missed", 0);
        rec.set("family", familyId);
    }
    rec.set("title", title);
    rec.set("notes", notes);
    rec.set("due", dueDate);
    rec.set("time_from", hasWindow ? fromTime : "");
    rec.set("until", hasWindow ? toTime : "");
    // Extra reminder: only change it if the app sends it along (older devices leave it as it is)
    if (body.remindAt !== undefined && body.remindAt !== null && hasReminderField(rec)) rec.set("reminder", remindOf(body.remindAt));
    // Steps (since 2.9.0): the same, an app that does not know them leaves them alone
    if (Array.isArray(body.steps)) rec.set("steps", cleanSteps(body.steps));
    $app.save(rec);

    try {
        require(`${__hooks}/pinn-push.js`).notifyAssignment({
            isTask: true,
            title: title,
            notes: notes,
            startDate: dueDate,
            allDay: !hasWindow,
            startTime: fromTime,
            uid: rec.id,
        }, actorUserId, isUpdate ? previousNotes : []);
    } catch (err) {
        console.log("[Push] " + err.message);
    }
    return toClient(rec, photoStamps(familyId, rec.id));
}

// Tick off / remove the tick. When ticking off, it is checked whether the person (member of the signed-in
// profile) has thereby completed all tasks that are due so far:
//  - due on an earlier day or today
//  - today with a time window: only if the time window has already started
//  - assigned to the person or "All"
// The result goes to the app immediately (animation). The notifications (pinn-push.js) only go out
// 10 seconds later - if the tick is removed again before that, the message is dropped.
// If a task is reset later and ticked off again, a notification is sent again
// (the lock against duplicate messages hangs on the ticking-off time "erledigt_am").
function setDone(familyId, id, done, actorUserId) {
    const rec = findOwn(familyId, id);
    const wasDone = rec.getBool("done");
    const wasAt = rec.getString("done_at");
    rec.set("done", !!done);
    rec.set("done_at", done ? new Date().toISOString() : "");
    $app.save(rec);
    // Year-in-review counter (since 1.142.2): +1 when newly ticked off, -1 when a tick of the same year is removed
    try {
        const outlook = require(`${__hooks}/pinn-outlook.js`);
        if (done && !wasDone) outlook.countDone(familyId, 1, !!rec.getString("household"), rec.getString("done_at"));
        else if (!done && wasDone && wasAt) outlook.countDone(familyId, -1, !!rec.getString("household"), wasAt);
    } catch (err) { /* counting is optional */ }
    if (rec.getString("household")) {
        try { historyDone(familyId, rec, !!done, actorUserId); } catch (err) { console.log("[Household history] " + err.message); }
    }
    const out = toClient(rec, photoStamps(familyId, rec.id));
    out.allDone = false;
    let push = null;
    try { push = require(`${__hooks}/pinn-push.js`); } catch (err) { push = null; }
    const key = "task:" + rec.id;
    if (!done) {
        // Discard a not yet sent message for this task
        if (push) try { push.cancelDelayed(key); } catch (err) { /* ignore */ }
        return out;
    }
    try {
        const ev = evaluateDone(familyId, rec, actorUserId, false);
        if (ev) out.allDone = ev.own.allDone;
    } catch (err) {
        console.log("[Tasks] Check \"all done\" failed: " + err.message);
    }
    if (push) try {
        push.queueDelayed(key, {
            type: "task",
            familyId: familyId,
            taskId: rec.id,
            actorUserId: actorUserId || "",
            stamp: rec.getString("done_at"),
        });
    } catch (err) {
        console.log("[Push] Notification could not be queued: " + err.message);
    }
    return out;
}

// Household task ticked off: note in the history who it was (without a linked member: whoever was responsible)
function historyDone(familyId, rec, done, actorUserId) {
    if (!historyOk()) return;
    let v = historyFor(familyId, rec.id);
    const members = loadHouseholdData(familyId).members || [];
    let from = memberOfUser(actorUserId);
    if (!members.some(m => m.id === from)) from = "";
    if (!v) {
        if (!done) return;
        v = historyAdd(familyId, { rule: "", title: rec.getString("household"), task: rec.id, due: rec.getString("due"), assignee: "", status: "open" });
        if (!v) return;
    }
    v.set("status", done ? "done" : "open");
    v.set("done_by", done ? (from || v.getString("assignee")) : "");
    $app.save(v);
}

// Who ticked off, does the task belong to them, are all due tasks thereby completed
// and which children are affected? withChildren = false skips the children check (only for the app).
function evaluateDone(familyId, rec, actorUserId, withChildren) {
    const members = loadHouseholdData(familyId).members || [];
    if (!members.length) return null;
    const push = require(`${__hooks}/pinn-push.js`);
    let memberId = "";
    if (actorUserId) {
        try { memberId = $app.findRecordById("profiles", actorUserId).getString("member"); } catch (e) { memberId = ""; }
        if (!members.some(m => m.id === memberId)) memberId = "";
    }
    const assignOf = r => push.assigneesFromText(r.getString("notes"), members);
    const assign = assignOf(rec);
    const assignedTo = mid => r => assignOf(r).memberIds.indexOf(mid) !== -1;

    // Person who ticked it off
    const taskIsOwn = !!memberId && assign.memberIds.indexOf(memberId) !== -1;
    const own = taskIsOwn ? allDoneUntilNow(familyId, assignedTo(memberId)) : { allDone: false, signature: "" };

    // Children to whom the task belongs: explicitly assigned - or, for "All", the child
    // who ticks it off themselves
    const children = !withChildren ? [] : members.filter(m => push.isChildMember(m) && (
        (!assign.all && assign.memberIds.indexOf(m.id) !== -1) || (assign.all && m.id === memberId)
    )).map(m => {
        const c = m.id === memberId ? own : allDoneUntilNow(familyId, assignedTo(m.id));
        return { memberId: m.id, allDone: c.allDone, signature: c.signature };
    });
    return { members: members, memberId: memberId, taskIsOwn: taskIsOwn, own: own, children: children };
}

// Send the queued message after the 10 seconds have passed (called from pinn-push.js).
// Only if the task is still ticked off exactly as when it was queued.
function notifyDoneDelayed(entry) {
    let rec = null;
    try { rec = findOwn(entry.familyId, entry.taskId); } catch (e) { return false; }
    if (!rec.getBool("done") || rec.getString("done_at") !== entry.stamp) return false;
    const ev = evaluateDone(entry.familyId, rec, entry.actorUserId, true);
    if (!ev) return false;
    require(`${__hooks}/pinn-push.js`).notifyTaskDone({
        familyId: entry.familyId,
        members: ev.members,
        actorUserId: entry.actorUserId || "",
        actorMemberId: ev.memberId,
        task: { id: rec.id, title: rec.getString("title"), stamp: entry.stamp },
        taskIsOwn: ev.taskIsOwn,
        allDone: ev.own.allDone,
        allSignature: ev.own.signature,
        children: ev.children,
    });
    return true;
}

// Are all tasks of this person that are due so far completed? (just one database query)
function allDoneUntilNow(familyId, assigned) {
    const nowWall = wallNow(familyId);
    const todayIso = wallIso(nowWall);
    const d = new Date(nowWall);
    const hm = pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes());
    let recs = [];
    try { recs = $app.findRecordsByFilter(TASKS, "family = {:f} && due != '' && due <= {:d}", "", 0, 0, { f: familyId, d: todayIso }); } catch (e) { recs = []; }
    const ids = [];
    for (let i = 0; i < recs.length; i++) {
        const r = recs[i];
        const due = r.getString("due");
        if (!isIsoDate(due) || due > todayIso) continue;
        const from = r.getString("time_from");
        if (due === todayIso && from && from > hm) continue; // time window has not started yet
        if (!assigned(r)) continue;
        if (!r.getBool("done")) return { allDone: false, signature: "" };
        ids.push(r.id + "@" + r.getString("done_at")); // newly ticked off = new signature = new message
    }
    ids.sort();
    return { allDone: ids.length > 0, signature: ids.join(",") };
}

// Members of the family (from the cache) - e.g. for the kids' page notification
function familyMembers(familyId) {
    if (!familyId) return [];
    return loadHouseholdData(familyId).members || [];
}

// user (since 2.9.0): who deletes it - the task goes to the trash of the family
function removeTask(familyId, id, user) {
    try {
        const rec = findOwn(familyId, id);
        if (rec.getString("household")) {
            // Maintenance task deleted = skip this cycle (otherwise it would come right back)
            const v = historyFor(familyId, rec.id);
            if (v && v.getString("status") === "open" && v.getString("rule").indexOf("w:") === 0) {
                try { v.set("status", "skipped"); $app.save(v); } catch (e) { /* ignore */ }
            } else historyDropOpen(familyId, rec.id);
        }
        if (user) {
            const photo = photoOf(familyId, rec.id).data;
            require(`${__hooks}/pinn-trash.js`).keepRecord(user, rec, { kind: "task", title: rec.getString("title"), extra: photo ? { photo: photo } : null });
        }
        $app.delete(rec);
    } catch (e) { /* already gone */ }
    return true;
}

// Delete all automatically generated household tasks (self-created ones stay).
function deleteHouseholdTasks(familyId) {
    if (!familyId) return 0;
    let recs = [];
    try { recs = $app.findRecordsByFilter(TASKS, "family = {:f} && household != ''", "", 0, 0, { f: familyId }); } catch (e) { recs = []; }
    let count = 0;
    recs.forEach(r => { try { historyDropOpen(familyId, r.id); $app.delete(r); count++; } catch (e) { /* ignore */ } });
    return count;
}

// Delete TODAY's task of a household rule (rule changed or deleted).
// baseTitle: the title (= key) of the rule; titles: further spellings the app knows (since 2.0.0). Every spelling of
// the title counts (pinn-textcore.js taskTitle.variants) – the task may still have its German title from before 2.0.0.
function deleteTodayHouseholdTask(familyId, baseTitle, titles) {
    const key = String(baseTitle || "");
    if (!key || !familyId) return false;
    const T = require(`${__hooks}/pinn-textcore.js`).taskTitle;
    let keys = T.variants(key);
    (Array.isArray(titles) ? titles : []).slice(0, 4).forEach(t => { T.variants(String(t || "")).forEach(v => { if (v && keys.indexOf(v) < 0) keys.push(v); }); });
    keys = keys.slice(0, 8);
    const params = { f: familyId, d: wallIso(wallNow(familyId)) };
    keys.forEach((k, i) => { params["k" + i] = k; });
    let recs = [];
    try { recs = $app.findRecordsByFilter(TASKS, "family = {:f} && due = {:d} && (" + keys.map((k, i) => "household = {:k" + i + "}").join(" || ") + ")", "", 0, 0, params); } catch (e) { recs = []; }
    recs.forEach(r => { try { historyDropOpen(familyId, r.id); $app.delete(r); } catch (e) { /* ignore */ } });
    return recs.length > 0;
}

// =============================================================================================
// Family data (only the part that the household detection needs) - cached per family
// as long as the record does not change. We query the change time directly via SQL, without
// loading the (large) data itself.
// =============================================================================================
function loadHouseholdData(familyId) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const stamp = lib.familyDataStamp(familyId);
    const key = FAMILY_CACHE_KEY + familyId;
    if (stamp) {
        try {
            const cached = $app.store().get(key);
            if (cached && cached.stamp === stamp) return JSON.parse(cached.json);
        } catch (e) { /* continue without cache */ }
    }
    const data = lib.loadFamilyDataFor(familyId) || {};
    const sub = {
        rooms: data.rooms || [],
        roomSchedules: data.roomSchedules || [],
        trashBins: data.trashBins || [],
        cleaningCategories: data.cleaningCategories || [],
        members: data.members || [],
        doneTaskCleanupDays: data.doneTaskCleanupDays,
        houseMaintenance: Array.isArray(data.houseMaintenance) ? data.houseMaintenance : [],
    };
    if (stamp) {
        try { $app.store().set(key, { stamp: stamp, json: JSON.stringify(sub) }); } catch (e) { /* ignore */ }
    }
    return sub;
}

// =============================================================================================
// Household tasks (same rules as before in the calendar)
// =============================================================================================
// Stored vocabulary (pinn-vocab.js): a former value (e.g. waste kind "papier", weekday "mo") -> the English one
function vocabValue(kind, v) { return require(`${__hooks}/pinn-vocab.js`).value(kind, v); }
function wasteId(id) { return vocabValue("wasteKind", id); }
const WASTE_TYPES = [
    { id: 'general', icon: '\ud83d\uddd1\ufe0f', taskLabel: 'Restmüll', keywords: ['restmüll', 'restabfall', 'restmülltonne', 'hausmüll', 'graue tonne', 'schwarze tonne', 'rest-'] },
    { id: 'organic', icon: '\ud83c\udf42', taskLabel: 'Biomüll', keywords: ['biomüll', 'bioabfall', 'biotonne', 'bio-tonne', 'braune tonne', 'grünabfall', 'kompost'] },
    { id: 'paper', icon: '\ud83d\udce6', taskLabel: 'Papiermüll', keywords: ['papier', 'pappe', 'papiertonne', 'blaue tonne', 'altpapier', 'ppk'] },
    { id: 'recycling', icon: '\u267b\ufe0f', taskLabel: 'Gelber Sack', keywords: ['gelber sack', 'gelbe tonne', 'gelbe säcke', 'verpackung', 'wertstoff', 'leichtverpackung', 'lvp'] },
    { id: 'glass', icon: '\ud83c\udf7e', taskLabel: 'Altglas', keywords: ['altglas', 'glas'] },
];
const WEEKDAY_IDS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]; // index = getUTCDay() of the wall time (English since 2.0.0)

function isScheduleDue(sched, todayIso, todayWeekday) {
    if (!sched) return false;
    if (sched.scheduleType === "weekdays") return (sched.weekdays || []).map(w => vocabValue("weekday", w)).indexOf(todayWeekday) !== -1;
    if (sched.scheduleType === "interval" && sched.intervalDays) {
        const ref = isIsoDate(sched.createdDate) ? sched.createdDate : todayIso;
        const daysSince = Math.round((isoToWall(todayIso) - isoToWall(ref)) / DAY_MS);
        return daysSince >= 0 && daysSince % sched.intervalDays === 0;
    }
    return false;
}

function memberLabel(m) { return (m.displayMode === "role" && m.role) ? m.role : m.name; }
// Assignment line in the language of the family (its first admin, since 1.185.1) – read in every language
function buildAssignedNotes(ids, members, familyId) {
    const labels = (ids || []).map(id => {
        const m = (members || []).find(x => x.id === id);
        return m ? memberLabel(m) : null;
    }).filter(Boolean);
    return require(`${__hooks}/pinn-textcore.js`).assign.line(familyLang(familyId), labels);
}
function familyLang(familyId) {
    if (!familyId) return "de";
    try { return require(`${__hooks}/pinn-pushtext.js`).langOfFamily(familyId); } catch (e) { return "de"; }
}
// Titles of the automatic household tasks = keys of their rules (pinn-textcore.js taskTitle): English since 2.0.0,
// tasks created before keep their German title – binKeys/cleaningKeys give every spelling, the English one first
function roomName(rooms, id) { const r = (rooms || []).find(x => x.id === id); return r ? r.name : ""; }
function titles() { return require(`${__hooks}/pinn-textcore.js`).taskTitle; }
function binKeys(bin, rooms) {
    const wt = WASTE_TYPES.find(w => w.id === wasteId(bin.wasteType));
    return titles().wasteBoth(wt ? wt.icon : "\ud83d\uddd1\ufe0f", wt ? wt.id : "", roomName(rooms, bin.roomId));
}
function cleaningKeys(sched, rooms, categories) {
    const cat = (categories || []).find(c => c.id === sched.category);
    return titles().cleaningBoth(cat ? cat.label : "", roomName(rooms, sched.roomId));
}
function binTitle(bin, rooms) { return binKeys(bin, rooms)[0]; }
function cleaningTitle(sched, rooms, categories) { return cleaningKeys(sched, rooms, categories)[0]; }
// Tasks of a rule under any of its keys, latest due date first
function tasksOfKeys(byKey, keys) {
    const out = [];
    (keys || []).forEach(k => (byKey[k] || []).forEach(r => { if (out.indexOf(r) < 0) out.push(r); }));
    return out.sort((a, b) => (a.getString("due") < b.getString("due") ? 1 : a.getString("due") > b.getString("due") ? -1 : 0));
}

// Waste types for a title ("Gelbe Tonne" -> recycling)
function wasteTypesOf(title) {
    const t = String(title || "").toLowerCase();
    return WASTE_TYPES.filter(wt => wt.keywords.some(kw => t.indexOf(kw) !== -1)).map(wt => wt.id);
}
// Collections on a day: { types: { <waste type>: true }, names: ["Restmüll", ...] }
// Sources: the family's waste calendar (Settings → Calendar) and the calendar file (iCloud/Google).
function pickupsFor(dateIso, familyId) {
    const out = { types: {}, names: [] };
    try {
        require(`${__hooks}/pinn-waste.js`).eventsOn(familyId, dateIso).forEach(name => {
            if (out.names.indexOf(name) === -1) out.names.push(name);
            wasteTypesOf(name).forEach(id => { out.types[id] = true; });
        });
    } catch (e) { /* no waste calendar */ }
    const cal = pickupTypesFor(dateIso, familyId);
    Object.keys(cal).forEach(id => {
        if (out.types[id]) return;
        out.types[id] = true;
        const wt = WASTE_TYPES.find(w => w.id === id);
        if (wt && out.names.indexOf(wt.taskLabel) === -1) out.names.push(wt.taskLabel);
    });
    return out;
}
// Waste types for which the family's calendar file shows a collection TOMORROW. Reads only the
// file that exists anyway (no iCloud access) and only parses it if the date occurs at all.
function pickupTypesFor(dateIso, familyId) {
    const found = {};
    let text = "";
    try {
        text = require(`${__hooks}/calendar-sync.js`).readCalendarText(familyId);
    } catch (e) { return found; }
    if (!text) return found;
    const digits = dateIso.replace(/-/g, "");
    if (text.indexOf(digits) === -1) return found;
    const blocks = text.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
    blocks.forEach(raw => {
        if (raw.indexOf(digits) === -1) return;
        const block = raw.replace(/\r?\n[ \t]/g, "");
        if (/(^|\n)RRULE[:;]/.test(block)) return; // do not take recurring events into account, as before
        const start = block.match(/(?:^|\n)DTSTART[^:\n]*:(\d{8})/);
        if (!start || start[1] !== digits) return;
        const sum = block.match(/(?:^|\n)SUMMARY[^:\n]*:([^\r\n]*)/);
        const title = sum ? sum[1].toLowerCase() : "";
        if (!title) return;
        WASTE_TYPES.forEach(wt => {
            if (wt.keywords.some(kw => title.indexOf(kw) !== -1)) found[wt.id] = true;
        });
    });
    return found;
}

// Rotation: who is next? ids = responsible people in their order, mode 'round_robin' (until 2.0.0 'reihum') | 'fair'.
// 'fair' takes the person with the fewest completed household tasks of the last 30 days (in
// case of a tie, in turn).
function lastAssignee(familyId, ruleId) {
    if (!ruleId || !historyOk()) return null;
    try {
        const r = $app.findRecordsByFilter(HISTORY, "family = {:f} && rule = {:r} && assignee != ''", "-due,-created", 1, 0, { f: familyId, r: ruleId });
        return r.length ? r[0] : null;
    } catch (e) { return null; }
}
function doneCounts(familyId, days) {
    const out = {};
    if (!historyOk()) return out;
    const from = wallIso(wallNow(familyId) - days * DAY_MS);
    let recs = [];
    try { recs = $app.findRecordsByFilter(HISTORY, "family = {:f} && status = 'done' && due >= {:d}", "", 0, 0, { f: familyId, d: from }); } catch (e) { recs = []; }
    recs.forEach(r => { const id = r.getString("done_by"); if (id) out[id] = (out[id] || 0) + 1; });
    return out;
}
function pickNext(familyId, rule, members, counts) {
    const ids = (rule.ids || []).filter(id => (members || []).some(m => m.id === id));
    if (!ids.length) return "";
    const last = lastAssignee(familyId, rule.id);
    const lastId = last ? last.getString("assignee") : "";
    const start = ids.indexOf(lastId) + 1; // -1 + 1 = 0: start with the first person
    const order = i => ids[(start + i) % ids.length];
    if (rule.rotate !== "fair") return order(0);
    const c = counts || doneCounts(familyId, 30);
    let best = order(0);
    for (let i = 1; i < ids.length; i++) {
        const id = order(i);
        if ((c[id] || 0) < (c[best] || 0)) best = id;
    }
    return best;
}
function isRotating(rule) {
    return !!(rule && (rule.rotate === "round_robin" || rule.rotate === "reihum" || rule.rotate === "fair") && (rule.ids || []).length >= 2);
}

// EXACTLY ONE task per rule and cycle. If the previous one was not completed by its deadline (due date + 1 day,
// 4 a.m.), it is replaced and the counter "verpasst" is increased.
// Rotation: the new task gets exactly one responsible person; after a missed task the same one.
function processRule(byKey, rule, todayIso, nowWall, col, familyId, members) {
    const key = rule.key;
    const list = tasksOfKeys(byKey, rule.keys || [key]);
    if (list.some(r => r.getString("due") === todayIso)) return 0;
    const last = list[0]; // sorted by due date, descending
    let missed = 0;
    let stay = "";
    if (last && !last.getBool("done")) {
        const lastDue = last.getString("due");
        if (isIsoDate(lastDue) && nowWall < isoToWall(lastDue) + DAY_MS + 4 * HOUR_MS) return 0; // deadline is still running
        missed = last.getInt("missed") + 1;
        const v = historyFor(familyId, last.id);
        if (v) {
            stay = v.getString("assignee");
            try { v.set("status", "missed"); $app.save(v); } catch (e) { /* ignore */ }
        }
        try { $app.delete(last); } catch (e) { /* ignore */ }
    }
    let state = "";
    let notes = rule.notes;
    if (isRotating(rule)) {
        state = (stay && rule.ids.indexOf(stay) !== -1) ? stay : pickNext(familyId, rule, members);
        if (state) notes = buildAssignedNotes([state], members, familyId);
    } else if ((rule.ids || []).length === 1) {
        state = rule.ids[0];
    }
    const rec = new Record(col);
    rec.set("title", key);
    rec.set("notes", notes || "");
    rec.set("due", todayIso);
    rec.set("time_from", "");
    rec.set("until", "");
    rec.set("done", false);
    rec.set("done_at", "");
    rec.set("household", key);
    rec.set("missed", missed);
    rec.set("family", familyId);
    if (rule.remindAt && hasReminderField(rec)) rec.set("reminder", rule.remindAt);
    $app.save(rec);
    historyAdd(familyId, { rule: rule.id || "", title: key, task: rec.id, due: todayIso, assignee: state, status: "open" });
    byKey[key] = [rec].concat(list);
    console.log("[Household task] Created: " + key + (missed ? " (" + missed + "x not done)" : ""));
    return 1;
}

function runHousehold(familyId, data) {
    if (!familyId) return 0;
    const nowWall = wallNow(familyId);
    const todayIso = wallIso(nowWall);
    const tomorrowIso = wallIso(nowWall + DAY_MS);
    const weekday = WEEKDAY_IDS[new Date(nowWall).getUTCDay()];

    // Collect due rules (key = task title as before)
    const rules = [];
    const seen = {};
    const add = (keys, ids, src) => {
        const key = keys[0];
        if (seen[key]) return;
        keys.forEach(k => { seen[k] = true; });
        rules.push({ key: key, keys: keys, notes: buildAssignedNotes(ids, data.members, familyId), ids: (ids || []).slice(), id: String((src && src.id) || ""), rotate: (src && src.rotate) || "", remindAt: remindOf(src && src.remindAt) });
    };
    (data.roomSchedules || []).forEach(s => {
        if (isScheduleDue(s, todayIso, weekday)) add(cleaningKeys(s, data.rooms, data.cleaningCategories), s.assignedMemberIds, s);
    });
    const bins = data.trashBins || [];
    bins.forEach(b => {
        if (b.schedule && isScheduleDue(b.schedule, todayIso, weekday)) add(binKeys(b, data.rooms), b.assignedMemberIds, b);
    });
    // Collection dates: the family's waste calendar and the calendar file (iCloud/Google)
    if (bins.length) {
        const pickups = pickupsFor(tomorrowIso, familyId).types;
        bins.forEach(b => { if (pickups[wasteId(b.wasteType)]) add(binKeys(b, data.rooms), b.assignedMemberIds, b); });
    }
    // Maintenance tasks with the same name would have the same key and share their task - only the first counts
    // (since 1.57 the app renames duplicate entries itself, e.g. "Mow the lawn (2)").
    // Since 1.179.0 the maintenance plan is edited in the add-on "home" (Home): while it is switched off no new maintenance tasks
    // are created (open ones stay and can be ticked off; the plan itself stays in the family data).
    const maintSeen = {};
    const maint = (maintAddonOn() ? (data.houseMaintenance || []) : []).filter(maintActive).filter(m => {
        const k = maintKey(m).toLowerCase();
        if (maintSeen[k]) return false;
        maintSeen[k] = true;
        return true;
    });

    let existing = [];
    if (rules.length || maint.length || bins.length) {
        try { existing = $app.findRecordsByFilter(TASKS, "family = {:f} && household != ''", "-due", 0, 0, { f: familyId }); } catch (e) { existing = []; }
    }
    const byKey = {};
    existing.forEach(r => { const k = r.getString("household"); (byKey[k] = byKey[k] || []).push(r); });
    // Over: tick off open waste tasks after the collection (before new ones are created)
    if (bins.length) {
        try { closePassedBinTasks(familyId, data, byKey, nowWall, seen); } catch (e) { console.log("[Household task] Tick off waste: " + e.message); }
    }
    if (!rules.length && !maint.length) return 0;

    const col = $app.findCollectionByNameOrId(TASKS);
    let created = 0;
    rules.forEach(rule => {
        try { created += processRule(byKey, rule, todayIso, nowWall, col, familyId, data.members || []); }
        catch (e) { console.log("[Household task] Error at \"" + rule.key + "\": " + e.message); }
    });
    maint.forEach(item => {
        try { created += processMaintenance(byKey, item, todayIso, col, familyId, data.members || []); }
        catch (e) { console.log("[Maintenance task] Error at \"" + maintKey(item) + "\": " + e.message); }
    });
    return created;
}

// An open waste task (due D) is over if on D+1 its waste type was collected according to the calendar and
// it is collection day 12 o'clock - or if the next task for the same bin becomes due today.
const BIN_CLOSE_HOUR = 12;
function closePassedBinTasks(familyId, data, byKey, nowWall, dueKeys) {
    const todayIso = wallIso(nowWall);
    const keyTypes = {};
    (data.trashBins || []).forEach(b => binKeys(b, data.rooms).forEach(k => { (keyTypes[k] = keyTypes[k] || []).push(wasteId(b.wasteType)); }));
    const pickCache = {};
    const pick = iso => (pickCache[iso] = pickCache[iso] || pickupsFor(iso, familyId).types);
    let closed = 0;
    Object.keys(keyTypes).forEach(key => {
        (byKey[key] || []).forEach(rec => {
            if (rec.getBool("done")) return;
            const due = rec.getString("due");
            if (!isIsoDate(due) || due >= todayIso) return; // at the earliest on the collection day
            const pickupDay = wallIso(isoToWall(due) + DAY_MS);
            const passed = nowWall >= isoToWall(pickupDay) + BIN_CLOSE_HOUR * HOUR_MS || !!(dueKeys && dueKeys[key]);
            if (!passed) return;
            const types = pick(pickupDay);
            if (!keyTypes[key].some(t => types[t])) return; // no collection -> normal rule (missed)
            rec.set("done", true);
            rec.set("done_at", new Date().toISOString());
            $app.save(rec);
            try { require(`${__hooks}/pinn-outlook.js`).countDone(familyId, 1, !!rec.getString("household"), rec.getString("done_at")); } catch (err) { /* counting is optional */ }
            const v = historyFor(familyId, rec.id);
            if (v) {
                try { v.set("status", "done"); v.set("done_by", v.getString("assignee")); $app.save(v); } catch (e) { /* ignore */ }
            }
            closed++;
            console.log("[Household task] Ticked off after the collection: " + key);
        });
    });
    return closed;
}

// For the reminder on the day before (pinn-push.js): what is collected tomorrow and which waste tasks are
// due today? -> { tomorrow, names: [..], tasks: [{ id, title, kind, notes, done }] }
function wasteInfo(familyId, data) {
    const nowWall = wallNow(familyId);
    const todayIso = wallIso(nowWall);
    const tomorrow = wallIso(nowWall + DAY_MS);
    const p = pickupsFor(tomorrow, familyId);
    const out = { tomorrow: tomorrow, names: p.names, tasks: [] };
    if (!p.names.length) return out;
    const bins = (data && data.trashBins) || [];
    const rooms = (data && data.rooms) || [];
    const byKey = {};
    bins.forEach(b => { if (p.types[wasteId(b.wasteType)]) binKeys(b, rooms).forEach(k => { byKey[k] = b; }); });
    const keys = Object.keys(byKey);
    if (!keys.length) return out;
    let recs = [];
    try { recs = $app.findRecordsByFilter(TASKS, "family = {:f} && due = {:d} && household != ''", "", 0, 0, { f: familyId, d: todayIso }); } catch (e) { recs = []; }
    recs.forEach(r => {
        const b = byKey[r.getString("household")];
        if (!b) return;
        const wt = WASTE_TYPES.find(w => w.id === wasteId(b.wasteType));
        out.tasks.push({ id: r.id, title: r.getString("title"), kind: wt ? wt.taskLabel : "Müll", notes: r.getString("notes"), done: r.getBool("done") });
    });
    return out;
}

// For the extra reminder (pinn-push.js): open tasks with a reminder that are due today
// -> [{ id, title, notes, reminder }]
function remindersDue(familyId, todayIso) {
    if (!familyId) return [];
    let recs = [];
    try {
        recs = $app.findRecordsByFilter(TASKS, "family = {:f} && done = false && due = {:d} && reminder != ''", "", 200, 0, { f: familyId, d: todayIso });
    } catch (e) { return []; } // Field does not exist yet (before the first start with 1.57)
    return recs.map(r => ({ id: r.id, title: r.getString("title"), notes: r.getString("notes"), reminder: remindOf(r.getString("reminder")) })).filter(x => x.reminder);
}

// =============================================================================================
// Maintenance plan (menu "House"): recurring household tasks in months
// =============================================================================================
// The add-on "home" (Home) is switched on (or the add-on state cannot be read - then as before 1.179.0)
function maintAddonOn() {
    try { return require(`${__hooks}/pinn-addons.js`).isOn("home"); } catch (e) { return true; }
}
function maintActive(m) {
    return !!(m && m.id && m.active !== false && String(m.title || "").trim() && Number(m.months) > 0);
}
// Task title = key (as with the other household tasks)
function maintKey(m) {
    const icon = String(m.icon || "").trim();
    return ((icon ? icon + " " : "") + String(m.title || "").trim()).slice(0, 300);
}
function isoAddMonths(iso, n) {
    const p = String(iso).split("-").map(Number);
    const idx = p[0] * 12 + (p[1] - 1) + n;
    const y = Math.floor(idx / 12), mo = idx - y * 12;
    const dim = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return y + "-" + pad2(mo + 1) + "-" + pad2(Math.min(p[2], dim));
}
function isoAddDays(iso, n) { return wallIso(isoToWall(iso) + n * DAY_MS); }
function isoOfStamp(s, familyId) {
    const t = Date.parse(String(s || "").replace(" ", "T"));
    return isFinite(t) ? wallIso(t + tzOffsetMs(t, familyId)) : "";
}
// Last completion: from the history (completed = day of ticking off, skipped = due date),
// from still existing completed tasks and from "last", which the app maintains
function maintLastDone(familyId, item, list) {
    let best = isIsoDate(item.last) ? item.last : "";
    const take = d => { if (isIsoDate(d) && d > best) best = d; };
    (list || []).forEach(r => { if (r.getBool("done")) take(isoOfStamp(r.getString("done_at"), familyId) || r.getString("due")); });
    if (historyOk()) {
        try {
            const recs = $app.findRecordsByFilter(HISTORY, "family = {:f} && rule = {:r} && (status = 'done' || status = 'skipped')", "-updated", 3, 0, { f: familyId, r: "w:" + item.id });
            recs.forEach(v => take(v.getString("status") === "done" ? (isoOfStamp(v.getString("updated"), familyId) || v.getString("due")) : v.getString("due")));
        } catch (e) { /* ignore */ }
    }
    return best;
}
function maintNextDue(item, lastDone, todayIso) {
    const months = Math.max(1, Math.min(120, Math.round(Number(item.months) || 12)));
    const manual = isIsoDate(item.next) ? item.next : "";
    const setAt = isIsoDate(item.nextSet) ? item.nextSet : "";
    if (manual && (!lastDone || lastDone < setAt)) return manual;
    if (lastDone) return isoAddMonths(lastDone, months);
    return manual || todayIso;
}
// At most ONE open task per maintenance; it stays until it is completed
function processMaintenance(byKey, item, todayIso, col, familyId, members) {
    const key = maintKey(item);
    const list = byKey[key] || [];
    if (list.some(r => !r.getBool("done"))) return 0;
    const next = maintNextDue(item, maintLastDone(familyId, item, list), todayIso);
    const lead = Math.max(0, Math.min(60, Math.round(Number(item.lead) || 0)));
    if (todayIso < isoAddDays(next, -lead)) return 0;
    const due = next < todayIso ? todayIso : next;
    if (list.some(r => r.getString("due") === due)) return 0;
    const rule = { id: "w:" + item.id, ids: Array.isArray(item.assignedMemberIds) ? item.assignedMemberIds.slice() : [], rotate: item.rotate || "" };
    let state = "";
    let notes = buildAssignedNotes(rule.ids, members, familyId);
    if (isRotating(rule)) {
        state = pickNext(familyId, rule, members);
        if (state) notes = buildAssignedNotes([state], members, familyId);
    } else if (rule.ids.length === 1) {
        state = rule.ids[0];
    }
    const extra = String(item.note || "").trim();
    if (extra) notes = notes + "\n" + extra.slice(0, 1000);
    const rec = new Record(col);
    rec.set("title", key);
    rec.set("notes", notes);
    rec.set("due", due);
    rec.set("time_from", "");
    rec.set("until", "");
    rec.set("done", false);
    rec.set("done_at", "");
    rec.set("household", key);
    rec.set("missed", 0);
    rec.set("family", familyId);
    if (remindOf(item.remindAt) && hasReminderField(rec)) rec.set("reminder", remindOf(item.remindAt));
    $app.save(rec);
    historyAdd(familyId, { rule: rule.id, title: key, task: rec.id, due: due, assignee: state, status: "open" });
    byKey[key] = [rec].concat(list);
    console.log("[Maintenance task] Created: " + key + " (due " + due + ")");
    return 1;
}

// Delete completed tasks: 0 = immediately, 1 or 2 days after ticking off (default 2).
// Household tasks from today stay until tomorrow - this is how the detection recognises that
// today's task is already completed (otherwise it would be created again immediately).
function cleanupDone(familyId, days) {
    const d = (days === 0 || days === 1 || days === 2) ? days : 2;
    const cutoff = new Date(Date.now() - d * DAY_MS).toISOString();
    const todayIso = wallIso(wallNow(familyId));
    let recs = [];
    try { recs = $app.findRecordsByFilter(TASKS, "family = {:f} && done = true && done_at != '' && done_at <= {:c}", "", 500, 0, { f: familyId, c: cutoff }); } catch (e) { recs = []; }
    let count = 0;
    recs.forEach(r => {
        if (r.getString("household") && r.getString("due") >= todayIso) return;
        try { $app.delete(r); count++; } catch (e) { /* ignore */ }
    });
    if (count) console.log("[Tasks clean-up] " + count + " completed task(s) deleted.");
    return count;
}

// Prevents the hourly run and an immediate run from the app from creating tasks for the
// SAME family at the same time. The lock applies per family - a run for family A does not block family B.
function lockKey(familyId) {
    return LOCK_KEY + ":" + String(familyId || "");
}
function withLock(familyId, fn) {
    const store = $app.store();
    const key = lockKey(familyId);
    let t = null;
    try { t = store.get(key); } catch (e) { t = null; }
    if (typeof t === "number" && Date.now() - t < 60000) return null;
    try { store.set(key, Date.now()); } catch (e) { /* ignore */ }
    try { return fn(); }
    finally { try { store.remove(key); } catch (e) { /* ignore */ } }
}

// Hourly run: check household tasks for every family + clean up completed ones.
// Each family gets its own lock; if a family is currently busy because of an immediate run,
// only that one is skipped in this pass (the next hourly run catches up).
function runCron() {
    let families = [];
    try { families = $app.findRecordsByFilter("families", "", "created", 0, 0); } catch (e) { families = []; }
    let created = 0, removed = 0;
    families.forEach(f => {
        try {
            const r = withLock(f.id, () => {
                const data = loadHouseholdData(f.id);
                return { created: runHousehold(f.id, data), removed: cleanupDone(f.id, data.doneTaskCleanupDays) };
            });
            if (r) {
                created += r.created;
                removed += r.removed;
            }
        } catch (e) {
            console.log("[Tasks] Error at family \"" + f.getString("name") + "\": " + e.message);
        }
    });
    // Clean up history older than 400 days (500 per run at most)
    if (historyOk()) {
        try {
            const cut = wallIso(wallNow() - 400 * DAY_MS);
            $app.findRecordsByFilter(HISTORY, "due != '' && due < {:d}", "", 500, 0, { d: cut }).forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } });
        } catch (e) { /* ignore */ }
    }
    // Clean up older tasks without a family (should no longer occur after the migration)
    try {
        $app.findRecordsByFilter(TASKS, "family = '' && done = true", "", 200, 0).forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } });
    } catch (e) { /* ignore */ }
    return { created: created, removed: removed };
}

// Immediate run from the app (after changing a household rule / "Regenerate now").
function runHouseholdNow(familyId) {
    const r = withLock(familyId, () => ({ created: runHousehold(familyId, loadHouseholdData(familyId)) }));
    return r || { created: 0, busy: true };
}

// =============================================================================================
// Statistics "Who does how much?" (household page)
// =============================================================================================
function statistics(familyId, daysValue) {
    const days = [30, 90, 365].indexOf(Number(daysValue)) !== -1 ? Number(daysValue) : 30;
    const out = { days: days, members: {}, rules: [], ready: historyOk() };
    if (!familyId || !out.ready) return out;
    const from = wallIso(wallNow(familyId) - days * DAY_MS);
    let recs = [];
    try { recs = $app.findRecordsByFilter(HISTORY, "family = {:f} && due >= {:d}", "", 0, 0, { f: familyId, d: from }); } catch (e) { recs = []; }
    const per = out.members;
    const slot = id => (per[id] = per[id] || { done: 0, missed: 0, open: 0 });
    recs.forEach(r => {
        const st = r.getString("status");
        const z = r.getString("assignee");
        if (st === "done") { const v = r.getString("done_by") || z; if (v) slot(v).done++; }
        else if (st === "missed") { if (z) slot(z).missed++; }
        else if (st === "open") { if (z) slot(z).open++; }
    });
    const data = loadHouseholdData(familyId);
    const members = data.members || [];
    const counts = doneCounts(familyId, 30);
    const rules = [];
    (data.roomSchedules || []).forEach(s => rules.push({ id: String(s.id || ""), ids: (s.assignedMemberIds || []).slice(), rotate: s.rotate || "", title: cleaningTitle(s, data.rooms, data.cleaningCategories) }));
    (data.trashBins || []).forEach(b => rules.push({ id: String(b.id || ""), ids: (b.assignedMemberIds || []).slice(), rotate: b.rotate || "", title: binTitle(b, data.rooms) }));
    (data.houseMaintenance || []).filter(maintActive).forEach(m => rules.push({ id: "w:" + m.id, ids: (m.assignedMemberIds || []).slice(), rotate: m.rotate || "", title: maintKey(m) }));
    rules.filter(isRotating).forEach(rule => {
        const last = lastAssignee(familyId, rule.id);
        const lastSt = last ? last.getString("status") : "";
        const now = last && (lastSt === "open" || lastSt === "missed") ? last.getString("assignee") : "";
        // After a missed task the same person stays responsible - "danach" then shows the one after next
        const next = pickNext(familyId, rule, members, counts);
        out.rules.push({ id: rule.id, title: rule.title, current: now, next: next !== now ? next : "", kind: rule.rotate });
    });
    return out;
}

// =============================================================================================
// Kids' page: child wants to exchange stars -> notification to the parents
// (all profiles of the family except the child themselves, children, parental controls and guests)
// =============================================================================================
const REWARD_TEXT = {
    de: { t: "⭐ Belohnung angefragt", b: "{k} möchte „{w}“ für {n} Sterne eintauschen." },
    en: { t: "⭐ Reward requested", b: "{k} would like to trade {n} stars for “{w}”." },
    fr: { t: "⭐ Récompense demandée", b: "{k} aimerait échanger {n} étoiles contre « {w} »." },
    es: { t: "⭐ Recompensa solicitada", b: "{k} quiere canjear {n} estrellas por «{w}»." },
    it: { t: "⭐ Premio richiesto", b: "{k} vorrebbe scambiare {n} stelle con «{w}»." },
    pt: { t: "⭐ Recompensa solicitada", b: "{k} quer trocar {n} estrelas por “{w}”." },
    zh: { t: "⭐ 有人申请兑换奖励", b: "{k} 想用 {n} 颗星星兑换“{w}”。" },
    ja: { t: "⭐ ごほうびのリクエスト", b: "{k}が星{n}個を「{w}」と交換したいそうです。" },
    ko: { t: "⭐ 보상 요청", b: "{k}님이 별 {n}개를 “{w}”(으)로 바꾸고 싶어 해요." },
    ru: { t: "⭐ Запрос награды", b: "{k} хочет обменять {n} ⭐ на «{w}»." },
    nl: { t: "⭐ Beloning aangevraagd", b: "{k} wil {n} sterren inwisselen voor “{w}”." },
    tr: { t: "⭐ Ödül istendi", b: "{k}, {n} yıldızı “{w}” ile takas etmek istiyor." },
    pl: { t: "⭐ Prośba o nagrodę", b: "{k} chce wymienić gwiazdki ({n}) na „{w}”." },
    uk: { t: "⭐ Запит нагороди", b: "{k} хоче обміняти зірки ({n}) на «{w}»." },
    cs: { t: "⭐ Žádost o odměnu", b: "{k} chce vyměnit hvězdičky ({n}) za „{w}“." },
    sv: { t: "⭐ Önskemål om belöning", b: "{k} vill byta {n} stjärnor mot ”{w}”." },
    da: { t: "⭐ Ønske om belønning", b: "{k} vil bytte {n} stjerner til »{w}«." },
    nb: { t: "⭐ Ønske om belønning", b: "{k} vil bytte {n} stjerner mot «{w}»." },
    fi: { t: "⭐ Palkintotoive", b: "{k} haluaa vaihtaa {n} tähteä palkintoon ”{w}”." },
    hu: { t: "⭐ Jutalomkívánság", b: "{k} be szeretne váltani {n} csillagot erre: „{w}”." },
};
function notifyReward(familyId, actorUserId, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    if (!familyId) return 0;
    const members = loadHouseholdData(familyId).members || [];
    const kid = members.find(m => m.id === String((body && body.memberId) || ""));
    if (!kid) return 0;
    const wish = String((body && body.title) || "").replace(/\s+/g, " ").trim().slice(0, 60);
    const stars = Math.max(1, Math.min(9999, Math.round(Number(body && body.stars) || 0)));
    if (!wish) return 0;
    const push = require(`${__hooks}/pinn-push.js`);
    let pt = null;
    try { pt = require(`${__hooks}/pinn-pushtext.js`); } catch (e) { pt = null; }
    let users = [];
    try { users = $app.findRecordsByFilter("profiles", "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { users = []; }
    let sent = 0;
    users.forEach(u => {
        if (u.id === actorUserId) return;
        const role = u.getString("role");
        if (role === "guest" || role === "main_admin") return;
        const mid = u.getString("member");
        if (mid === kid.id) return;
        const m = members.find(x => x.id === mid);
        if (m && (push.isChildMember(m) || m.childLock) && role !== "admin") return;
        let lang = "de";
        try { if (pt && typeof pt.langOfUser === "function") lang = pt.langOfUser(u); } catch (e) { lang = "de"; }
        const tx = REWARD_TEXT[lang] || REWARD_TEXT.de;
        try {
            sent += push.notifyUser(u.id, {
                title: tx.t,
                text: tx.b.replace("{k}", memberLabel(kid)).replace("{w}", wish).replace("{n}", String(stars)),
                url: "/?stars=" + encodeURIComponent(kid.id),
                tag: "reward-" + kid.id,
            }) ? 1 : 0;
        } catch (e) { console.log("[Push] Belohnung: " + e.message); }
    });
    return sent;
}

module.exports = {
    statistics, notifyReward, ensureHistory, wasteInfo, pickupsFor, loadHouseholdData, remindersDue,
    TASKS, ensureSchema, listAll, saveTask, setDone, setStep, setPhoto, photoOf, restoreExtra, notifyDoneDelayed, removeTask, familyMembers,
    deleteHouseholdTasks, deleteTodayHouseholdTask, runCron, runHouseholdNow,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    statistik: module.exports.statistics,
    ensureVerlauf: module.exports.ensureHistory,
    muellInfo: module.exports.wasteInfo,
    AUFGABEN: module.exports.TASKS
});
