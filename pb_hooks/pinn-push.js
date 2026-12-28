// pb_hooks/pinn-push.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
// Personal push notifications for pinn.:
//  - Event reminders (lead time adjustable per profile)
//  - Daily overview at the desired time (own events, tasks, the day's meals) - tasks come
//    from the PocketBase collection "aufgaben" (pinn-tasks.js), no longer from the calendar
//  - Notice when someone assigns you an event / a task
//  - Notice when someone has completed all tasks that are due so far
//  - Notice when a child has completed a task (kids' page or task list) or all of them
//  - Pinboard: new notes, replies/reactions and note reminders (sent in pinn-pinnwand.js,
//    the settings pwAlle / pwMich / pwAntworten / pwErinnerung live here with the others)
//    Completion messages only go out 10 seconds after ticking off (accidental ticking off
//    is thus not reported). If a task is reset and ticked off again, the
//    message comes again.
//  - Language and living arrangement: every message is rewritten for the recipient before sending
//    (language of their profile, family/flat share from the family data) - translations in pinn-pushtext.js.
//  - Every message additionally appears under the recipient's 🔔 bell (pinn-notices.js#pushMirror),
//    with a link to the matching place (?termin=, ?aufgabe= ...) - event reminders and daily overview
//    disappear there again once they are over.
// Assignment works via the "Zugewiesen: ..." line of the events and the link
// profile (collection "benutzer", field "mitglied") <-> family member.
//
// Technology: standard web push (VAPID, ES256). The signature is computed here in plain JavaScript,
// because PocketBase has no built-in function for it. Only a content-free
// "wake-up call" is sent; the service worker (pb_public/sw.js) then fetches the text itself
// via /api/pinn/push/fetch. This removes the complex payload encryption and
// no content lies with Apple/Google.
// Times: calendar times are treated as Central European Time (CET/CEST).
// Restart/update: device registrations (collection push_abos) and the key (pb_data) are
// kept. In addition, queued messages, "already sent" locks and the time window
// of the event reminders are backed up in pb_data, so that nothing is lost after a restart,
// nothing comes twice and reminders from the downtime (up to 30 min.) are made up for.
// If a device swaps its push address, the service worker reports this via
// /api/pinn/push/subscription-renew - the device thus stays registered without activating again.

// --- P-256 / ES256 (reines JavaScript, BigInt) ---
// Meal of the day of a meal plan entry: "breakfast" | "lunch" | "dinner" (until 2.0.0 "fruehstueck" | "mittag" | "abend")
function mealOf(m) { return require(`${__hooks}/pinn-vocab.js`).value("mealType", (m && m.mealType) || ""); }
function big(v) { return BigInt(v); }
const EC_P = big("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const EC_N = big("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const EC_GX = big("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296");
const EC_GY = big("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5");
const B0 = big(0), B1 = big(1), B2 = big(2), B3 = big(3), B4 = big(4), B8 = big(8);

function emod(a, m) { const r = a % m; return r < B0 ? r + m : r; }
function einv(a, m) {
    let lm = B1, hm = B0, low = emod(a, m), high = m;
    while (low > B1) {
        const r = high / low;
        const nm = hm - lm * r, nw = high - low * r;
        hm = lm; high = low; lm = nm; low = nw;
    }
    return emod(lm, m);
}
// Jacobian coordinates [X, Y, Z]
function jDouble(p) {
    const X = p[0], Y = p[1], Z = p[2];
    if (Y === B0) return [B0, B1, B0];
    const YY = emod(Y * Y, EC_P);
    const S = emod(B4 * X * YY, EC_P);
    const ZZ = emod(Z * Z, EC_P);
    const M = emod(B3 * (X - ZZ) * (X + ZZ), EC_P);
    const X3 = emod(M * M - B2 * S, EC_P);
    const Y3 = emod(M * (S - X3) - B8 * YY * YY, EC_P);
    const Z3 = emod(B2 * Y * Z, EC_P);
    return [X3, Y3, Z3];
}
function jAdd(p, q) {
    if (p[2] === B0) return q;
    if (q[2] === B0) return p;
    const Z1Z1 = emod(p[2] * p[2], EC_P), Z2Z2 = emod(q[2] * q[2], EC_P);
    const U1 = emod(p[0] * Z2Z2, EC_P), U2 = emod(q[0] * Z1Z1, EC_P);
    const S1 = emod(p[1] * q[2] * Z2Z2, EC_P), S2 = emod(q[1] * p[2] * Z1Z1, EC_P);
    if (U1 === U2) return S1 === S2 ? jDouble(p) : [B0, B1, B0];
    const H = emod(U2 - U1, EC_P), R = emod(S2 - S1, EC_P);
    const HH = emod(H * H, EC_P), HHH = emod(H * HH, EC_P), V = emod(U1 * HH, EC_P);
    const X3 = emod(R * R - HHH - B2 * V, EC_P);
    const Y3 = emod(R * (V - X3) - S1 * HHH, EC_P);
    const Z3 = emod(p[2] * q[2] * H, EC_P);
    return [X3, Y3, Z3];
}
function ecMul(k, point) {
    let result = [B0, B1, B0];
    let addend = point ? [point[0], point[1], B1] : [EC_GX, EC_GY, B1];
    let n = k;
    while (n > B0) {
        if ((n & B1) === B1) result = jAdd(result, addend);
        addend = jDouble(addend);
        n = n >> B1;
    }
    const zi = einv(result[2], EC_P), zi2 = emod(zi * zi, EC_P);
    return [emod(result[0] * zi2, EC_P), emod(result[1] * zi2 * zi, EC_P)];
}
function ecAddAffine(a, b) {
    const r = jAdd([a[0], a[1], B1], [b[0], b[1], B1]);
    const zi = einv(r[2], EC_P), zi2 = emod(zi * zi, EC_P);
    return [emod(r[0] * zi2, EC_P), emod(r[1] * zi2 * zi, EC_P)];
}
function ecdsaVerify(hashHex, sigBytes, pub) {
    const r = big("0x" + bytesToHex(sigBytes.slice(0, 32))), s = big("0x" + bytesToHex(sigBytes.slice(32)));
    const w = einv(s, EC_N), z = big("0x" + hashHex);
    const R = ecAddAffine(ecMul(emod(z * w, EC_N)), ecMul(emod(r * w, EC_N), pub));
    return emod(R[0], EC_N) === r;
}
function bytesToHex(b) { let h = ""; for (let i = 0; i < b.length; i++) h += (b[i] < 16 ? "0" : "") + b[i].toString(16); return h; }
function hex64(v) { let h = v.toString(16); while (h.length < 64) h = "0" + h; return h; }
function hexToBytes(h) { const out = []; for (let i = 0; i < h.length; i += 2) out.push(parseInt(h.substr(i, 2), 16)); return out; }
function b64url(bytes) {
    const c = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let o = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, d = i + 2 < bytes.length ? bytes[i + 2] : 0;
        const n = (a << 16) | (b << 8) | d;
        o += c.charAt((n >> 18) & 63) + c.charAt((n >> 12) & 63);
        if (i + 1 < bytes.length) o += c.charAt((n >> 6) & 63);
        if (i + 2 < bytes.length) o += c.charAt(n & 63);
    }
    return o;
}
function b64urlText(s) { const b = []; for (let i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 255); return b64url(b); }
function randomScalar(randHex) { return emod(big("0x" + randHex), EC_N - B1) + B1; }
function publicKeyBytes(d) { const P = ecMul(d); return [4].concat(hexToBytes(hex64(P[0]))).concat(hexToBytes(hex64(P[1]))); }
function ecdsaSign(hashHex, d, randHex) {
    const z = big("0x" + hashHex);
    for (let tries = 0; tries < 10; tries++) {
        const k = randomScalar(randHex(tries));
        const R = ecMul(k);
        const r = emod(R[0], EC_N);
        if (r === B0) continue;
        const s = emod(einv(k, EC_N) * (z + r * d), EC_N);
        if (s === B0) continue;
        return hexToBytes(hex64(r)).concat(hexToBytes(hex64(s)));
    }
    throw new Error("Signing failed");
}

// --- Time & calendar ---
// --- Time (since 1.150.3 on the clock of the person, pinn-time.js; Europe/Berlin without a stored time zone) ---
// "Wall time" = UTC milliseconds shifted by the offset of the zone, so getUTC...() gives the local date and time.
// clock = clockOfUser(userId, familyId) / clockOfFamily(familyId); without one: Europe/Berlin.
const MIN_MS = 60000, HOUR_MS = 3600000, DAY_MS = 86400000;
function timeModule() { return require(`${__hooks}/pinn-time.js`); }
function utcToWall(utcMs, clock) { return utcMs + (clock || timeModule().berlinClock()).offsetMs(utcMs); }
function wallToUtc(wall, clock) { const c = clock || timeModule().berlinClock(); return wall - c.offsetMs(wall - c.offsetMs(wall)); }
function pad2(n) { return (n < 10 ? "0" : "") + n; }
function wallParts(wall) { const d = new Date(wall); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), wd: d.getUTCDay() }; }
function wallIsoDate(wall) { const p = wallParts(wall); return p.y + "-" + pad2(p.m) + "-" + pad2(p.d); }
function wallHHMM(wall) { const p = wallParts(wall); return pad2(p.h) + ":" + pad2(p.mi); }

// --- ICS ---
function icsUnescape(s) { return String(s || "").replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1"); }
let parseClock = null;   // clock of the family whose calendar is being read (set in loadCalendarEvents)
function parseIcsDate(value, params) {
    const v = String(value || "").trim();
    const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
    if (!m) return null;
    const allDay = !m[4] || /VALUE=DATE(?!-)/i.test(params || "");
    let wall = Date.UTC(+m[1], +m[2] - 1, +m[3], allDay ? 0 : +m[4], allDay ? 0 : +m[5], allDay ? 0 : +(m[6] || 0));
    if (!allDay && m[7]) wall = utcToWall(wall, parseClock);
    return { wall: wall, allDay: allDay };
}
function parseIcsEvents(text) {
    const unfolded = String(text || "").replace(/\r?\n[ \t]/g, "");
    const blocks = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
    const events = [];
    blocks.forEach(block => {
        const ev = { exdates: {}, rrule: null };
        let inAlarm = false;
        block.split(/\r?\n/).forEach(line => {
            if (/^BEGIN:VALARM/.test(line)) { inAlarm = true; return; }
            if (/^END:VALARM/.test(line)) { inAlarm = false; return; }
            if (inAlarm) return;
            const colon = line.indexOf(":");
            if (colon < 1) return;
            const head = line.slice(0, colon), value = line.slice(colon + 1);
            const semi = head.indexOf(";");
            const name = (semi === -1 ? head : head.slice(0, semi)).toUpperCase();
            const params = semi === -1 ? "" : head.slice(semi + 1);
            if (name === "SUMMARY") ev.title = icsUnescape(value).trim();
            else if (name === "DESCRIPTION") ev.description = icsUnescape(value);
            else if (name === "LOCATION") ev.location = icsUnescape(value).trim();
            else if (name === "UID") ev.uid = value.trim();
            else if (name === "DTSTART") ev.start = parseIcsDate(value, params);
            else if (name === "RRULE") ev.rrule = value.trim();
            else if (name === "RECURRENCE-ID") ev.recurrenceId = parseIcsDate(value, params);
            else if (name === "STATUS") ev.status = value.trim().toUpperCase();
            else if (name === "X-PINN-CALNAME") ev.calName = value.trim();
            else if (name === "X-PINN-HREF") ev.href = value.trim();
            else if (name === "X-PINN-OWNER") ev.owner = value.trim(); // private own calendar (pinn-calendars.js)
            else if (name === "X-PINN-MEMBERS") ev.sharedWith = value.trim().split(","); // calendar for selected people: the others besides the owner
            else if (name === "EXDATE") value.split(",").forEach(x => { const d = parseIcsDate(x, params); if (d) ev.exdates[d.allDay ? wallIsoDate(d.wall) : String(d.wall)] = true; });
        });
        if (ev.start && ev.title) events.push(ev);
    });
    return events;
}
function parseRrule(s) {
    const r = {};
    String(s || "").split(";").forEach(part => { const i = part.indexOf("="); if (i > 0) r[part.slice(0, i).toUpperCase()] = part.slice(i + 1); });
    return r;
}
const RR_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
function addMonthsWall(start, months) {
    const p = wallParts(start);
    const total = (p.y * 12 + (p.m - 1)) + months;
    const y = Math.floor(total / 12), m = total % 12;
    return { y: y, m: m, h: p.h, mi: p.mi, day: p.d };
}
function daysInMonth(y, m) { return new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); }
function nthWeekdayOfMonth(y, m, wd, nth) {
    if (nth > 0) {
        const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
        const day = 1 + ((wd - first + 7) % 7) + (nth - 1) * 7;
        return day <= daysInMonth(y, m) ? day : null;
    }
    const dim = daysInMonth(y, m);
    const lastWd = new Date(Date.UTC(y, m, dim)).getUTCDay();
    const day = dim - ((lastWd - wd + 7) % 7) + (nth + 1) * 7;
    return day >= 1 ? day : null;
}
// Returns all start points in time (wall-clock ms) of an event within the range [fromWall, toWall].
function occurrencesInRange(ev, fromWall, toWall) {
    const start = ev.start.wall;
    const out = [];
    const push = w => {
        const key = ev.start.allDay ? wallIsoDate(w) : String(w);
        if (w >= fromWall && w <= toWall && !ev.exdates[key]) out.push(w);
    };
    if (!ev.rrule) { push(start); return out; }
    const r = parseRrule(ev.rrule);
    const freq = (r.FREQ || "").toUpperCase();
    const interval = Math.max(1, parseInt(r.INTERVAL || "1", 10) || 1);
    const count = r.COUNT ? parseInt(r.COUNT, 10) : 0;
    let until = Infinity;
    if (r.UNTIL) { const u = parseIcsDate(r.UNTIL, ""); if (u) until = u.allDay ? u.wall + DAY_MS - 1 : u.wall; }
    const limit = Math.min(toWall, until);
    let n = 0, guard = 0;
    const emit = w => { if (w < start) return true; if (w > limit) return false; n++; if (count && n > count) return false; push(w); return true; };
    if (freq === "DAILY" && !r.BYDAY) {
        let i = 0;
        if (!count && fromWall > start) i = Math.max(0, Math.floor((fromWall - start) / (interval * DAY_MS)) - 1);
        for (; guard++ < 5000; i++) { if (!emit(start + i * interval * DAY_MS)) break; }
    } else if (freq === "WEEKLY" || (freq === "DAILY" && r.BYDAY)) {
        const byday = (r.BYDAY ? r.BYDAY.split(",") : [RR_DAYS[wallParts(start).wd]]).map(x => RR_DAYS.indexOf(x.replace(/^[+-]?\d+/, "").toUpperCase())).filter(x => x >= 0).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
        const sp = wallParts(start);
        const weekStart = start - ((sp.wd + 6) % 7) * DAY_MS; // Monday of the starting week
        const stepWeeks = freq === "DAILY" ? 1 : interval;
        let w = 0;
        if (!count && fromWall > start) w = Math.max(0, Math.floor((fromWall - weekStart) / (stepWeeks * 7 * DAY_MS)) - 1);
        outer: for (; guard++ < 5000; w++) {
            const base = weekStart + w * stepWeeks * 7 * DAY_MS;
            if (base > limit) break;
            for (let j = 0; j < byday.length; j++) { if (!emit(base + ((byday[j] + 6) % 7) * DAY_MS)) break outer; }
        }
    } else if (freq === "MONTHLY" || freq === "YEARLY") {
        const step = freq === "MONTHLY" ? interval : interval * 12;
        let i = 0;
        if (!count && fromWall > start) i = Math.max(0, Math.floor(((fromWall - start) / (DAY_MS * 30.44)) / step) - 1);
        for (; guard++ < 2000; i++) {
            const t = addMonthsWall(start, i * step);
            let day = t.day;
            if (freq === "MONTHLY" && r.BYDAY) {
                const mm = r.BYDAY.split(",")[0].match(/^([+-]?\d+)?([A-Z]{2})$/i);
                if (mm) day = nthWeekdayOfMonth(t.y, t.m, RR_DAYS.indexOf(mm[2].toUpperCase()), mm[1] ? parseInt(mm[1], 10) : 1);
            }
            const w = Date.UTC(t.y, t.m, 1, t.h, t.mi);
            if (w > limit) break;
            if (!day || day > daysInMonth(t.y, t.m)) continue;
            if (!emit(Date.UTC(t.y, t.m, day, t.h, t.mi))) break;
        }
    } else {
        push(start);
    }
    return out;
}

// =============================================================================================
// Web push: keys, sending, queue
// =============================================================================================
const PUSH_SUBSCRIPTIONS = "push_subscriptions";
const PUSH_MESSAGES = "push_messages";
const PINN_USERS_P = "profiles";
const VAPID_FILE = "/pb_data/pinn_push_vapid.json";
const HEX = "0123456789abcdef";

// Creates the collections "push_abos" and "push_nachrichten" if they are missing.
// Throws an understandable error if that does not work.
function findCollectionOrNull(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
// New collection in the format of the PocketBase JavaScript environment (new Collection({...})).
function newBaseCollection(def) {
    if (typeof Collection === "function") return new Collection(Object.assign({ type: "base" }, def));
    throw new Error("This PocketBase version cannot create collections from hooks.");
}
function hasFieldNamed(col, name) {
    try { return !!col.fields.getByName(name); } catch (e) { return false; }
}
// Make sure the field "push_einstellungen" exists in the profile - otherwise time & co. are not saved
function ensureSettingsField() {
    let users = findCollectionOrNull(PINN_USERS_P);
    if (!users || hasFieldNamed(users, "push_settings")) return;
    let field = null;
    try {
        if (typeof JSONField === "function") field = new JSONField({ name: "push_settings", maxSize: 20000, hidden: true });
    } catch (e) { field = null; }
    if (!field) {
        const tmp = newBaseCollection({ name: "pinn_tmp_feld", fields: [{ name: "push_settings", type: "json", maxSize: 20000, hidden: true }] });
        field = tmp.fields.getByName("push_settings");
    }
    users.fields.add(field);
    $app.save(users);
    console.log("[Push] Field \"push_settings\" created in the profile.");
}
function ensurePushCollections() {
    const users = findCollectionOrNull(PINN_USERS_P);
    if (!users) throw new Error("Collection \"" + PINN_USERS_P + "\" is missing.");
    try { ensureSettingsField(); } catch (e) { console.log("[Push] Field push_einstellungen could not be created: " + e.message); }
    const closed = { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null };

    let subscriptions = findCollectionOrNull(PUSH_SUBSCRIPTIONS);
    if (!subscriptions) {
        const build = withIndex => newBaseCollection(Object.assign({
            name: PUSH_SUBSCRIPTIONS,
            fields: [
                { name: "profile", type: "relation", collectionId: users.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: true },
                { name: "endpoint", type: "text", required: true, max: 2000 },
                { name: "device", type: "text", max: 200 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: withIndex ? ["CREATE UNIQUE INDEX `idx_push_subscriptions_endpoint` ON `" + PUSH_SUBSCRIPTIONS + "` (`endpoint`)"] : [],
        }, closed));
        try {
            $app.save(build(true));
        } catch (e1) {
            console.log("[Push] push_abos could not be created with an index (" + e1.message + "), trying without.");
            try { $app.save(build(false)); } catch (e2) { throw new Error("Collection \"" + PUSH_SUBSCRIPTIONS + "\" could not be created: " + e2.message); }
        }
        subscriptions = findCollectionOrNull(PUSH_SUBSCRIPTIONS);
        if (!subscriptions) throw new Error("Collection \"" + PUSH_SUBSCRIPTIONS + "\" could not be created.");
        console.log("[Push] Collection \"" + PUSH_SUBSCRIPTIONS + "\" created.");
    }

    if (!findCollectionOrNull(PUSH_MESSAGES)) {
        try {
            $app.save(newBaseCollection(Object.assign({
                name: PUSH_MESSAGES,
                fields: [
                    { name: "subscription", type: "relation", collectionId: subscriptions.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: true },
                    { name: "title", type: "text", max: 200 },
                    { name: "text", type: "text", max: 1000 },
                    { name: "url", type: "text", max: 300 },
                    { name: "tag", type: "text", max: 200 },
                    { name: "image", type: "text", max: 300 },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                ],
            }, closed)));
            console.log("[Push] Collection \"" + PUSH_MESSAGES + "\" created.");
        } catch (e) {
            throw new Error("Collection \"" + PUSH_MESSAGES + "\" could not be created: " + e.message);
        }
    }
    // 1.127.4: optional image of a notification (photo preview in the chat when the family chat is not end-to-end encrypted)
    try {
        const nm = findCollectionOrNull(PUSH_MESSAGES);
        if (nm && !hasFieldNamed(nm, "image")) {
            let field = null;
            try { if (typeof TextField === "function") field = new TextField({ name: "image", max: 300 }); } catch (e) { field = null; }
            if (!field) field = newBaseCollection({ name: "pinn_tmp_feld", fields: [{ name: "image", type: "text", max: 300 }] }).fields.getByName("image");
            nm.fields.add(field);
            $app.save(nm);
            console.log("[Push] Field \"image\" created in \"" + PUSH_MESSAGES + "\".");
        }
    } catch (e) { console.log("[Push] Field bild could not be created: " + e.message); }
    return subscriptions;
}

// Admin error log (pinn-errorlog.js) - if the file is missing, it stays with the Docker log
function plog(kind, area, message, opts) {
    // kind: "error" | "warning" | "fixed" (names of the log functions)
    const fn = { fehler: "error", warnung: "warning", behoben: "fixed" }[kind] || kind;
    try { require(`${__hooks}/pinn-errorlog.js`)[fn](area, message, opts || {}); } catch (e) { /* log not available */ }
}

const STATUS_FILE = "/pb_data/pinn_push_status.json";
// Keys of the status file: { dailySummary, taskReminder, waste: { <profile ID or key>: "YYYY-MM-DD" } }.
// Until 2.0.0 (stage F2c) they were German (tagesuebersicht, aufgabenErinnerung, muell) – taken over when read.
const STATUS_FORMER = { tagesuebersicht: "dailySummary", aufgabenErinnerung: "taskReminder", muell: "waste" };
function loadPushStatus() {
    let s = {};
    try { s = JSON.parse(readTextFile(STATUS_FILE)); } catch (e) { s = {}; }
    if (!s || typeof s !== "object" || Array.isArray(s)) return {};
    Object.keys(STATUS_FORMER).forEach(old => {
        if (!s[old] || typeof s[old] !== "object") { delete s[old]; return; }
        const k = STATUS_FORMER[old];
        s[k] = Object.assign({}, s[old], s[k] && typeof s[k] === "object" ? s[k] : {});
        delete s[old];
    });
    return s;
}
function savePushStatus(s) {
    try { $os.writeFile(STATUS_FILE, JSON.stringify(s)); } catch (e) { console.log("[Push] Status could not be saved: " + e.message); plog("error", "push", "The push status could not be saved (pb_data).", { details: e.message }); }
}

// --- Persistent backup (survives restarts and updates) ---
// English file names since 2.0.0 (stage F2c3); the former files are read once and then removed
const DELAYED_FILE = "/pb_data/pinn_push_delayed.json";
const SENT_FILE = "/pb_data/pinn_push_sent.json";
const WINDOW_FILE = "/pb_data/pinn_push_window.json";
const FORMER_FILES = {
    [DELAYED_FILE]: "/pb_data/pinn_push_verzoegert.json",
    [SENT_FILE]: "/pb_data/pinn_push_gesendet.json",
    [WINDOW_FILE]: "/pb_data/pinn_push_fenster.json",
};
const SENT_KEY = "pinnPushSent";
const SENT_MAX_AGE = 3 * 86400000;
function readJsonFile(path) {
    try {
        const o = JSON.parse(readTextFile(path));
        if (o && typeof o === "object") return o;
    } catch (e) { /* not there - maybe the former file */ }
    const former = FORMER_FILES[path];
    if (!former || fileExists(path)) return null;
    try {
        const o = JSON.parse(readTextFile(former));
        return (o && typeof o === "object") ? o : null;
    } catch (e) { return null; }
}
function writeJsonFile(path, obj) {
    try {
        $os.writeFile(path, JSON.stringify(obj), 420);
        if (FORMER_FILES[path] && fileExists(FORMER_FILES[path])) { try { $os.remove(FORMER_FILES[path]); } catch (e) { /* next time */ } }
    } catch (e) { console.log("[Push] " + path + " could not be saved: " + e.message); plog("error", "push", "Push: file " + path + " could not be saved.", { details: e.message }); }
}
function pruneSent(map) {
    const cutoff = Date.now() - SENT_MAX_AGE;
    Object.keys(map).forEach(k => { if (typeof map[k] !== "number" || map[k] < cutoff) delete map[k]; });
    return map;
}
// On start: load backed-up queued entries, locks and time windows into the cache
function restorePersisted() {
    const store = $app.store();
    const info = { delayed: 0, sent: 0, window: false };
    // former file names (until 2.0.0): write the new file right away, the former one goes
    Object.keys(FORMER_FILES).forEach(path => {
        if (fileExists(path) || !fileExists(FORMER_FILES[path])) return;
        const o = readJsonFile(path);
        if (o) writeJsonFile(path, path === DELAYED_FILE ? (delayedNew(o) || {}) : o);
    });
    const delayed = delayedNew(readJsonFile(DELAYED_FILE));
    if (delayed && Object.keys(delayed).length) {
        try { store.set(DELAY_KEY, JSON.stringify(delayed)); info.delayed = Object.keys(delayed).length; } catch (e) { /* ignore */ }
    }
    const sent = pruneSent(readJsonFile(SENT_FILE) || {});
    try { store.set(SENT_KEY, JSON.stringify(sent)); info.sent = Object.keys(sent).length; } catch (e) { /* ignore */ }
    const until = windowUntil(readJsonFile(WINDOW_FILE));
    if (until !== null) {
        try { store.set(WINDOW_KEY, until); info.window = true; } catch (e) { /* ignore */ }
    }
    return info;
}
// End of the last time window from the backup file { until } (until 2.0.0 { bis })
function windowUntil(win) {
    if (!win) return null;
    if (typeof win.until === "number") return win.until;
    return typeof win.bis === "number" ? win.bis : null;
}
function countSubscriptions() {
    try { return $app.findAllRecords(PUSH_SUBSCRIPTIONS).length; } catch (e) { return 0; }
}

// The service worker reports a new push address of its device (the browser swapped it).
// Only whoever knows the old, secret address can replace it - i.e. only the device itself.
function renewSubscription(oldEndpoint, newEndpoint) {
    const old = String(oldEndpoint || ""), isNew = String(newEndpoint || "");
    if (!old || !/^https:\/\//i.test(isNew) || isNew.length > 2000) return { ok: false, reason: require(`${__hooks}/pinn-messages.js`).msg("srv.pushBadEndpoint") };
    if (old === isNew) return { ok: true };
    let rec = null;
    try { rec = $app.findFirstRecordByFilter(PUSH_SUBSCRIPTIONS, "endpoint = {:e}", { e: old }); } catch (e) { rec = null; }
    if (!rec) return { ok: false, reason: "Unknown old device." };
    let existing = null;
    try { existing = $app.findFirstRecordByFilter(PUSH_SUBSCRIPTIONS, "endpoint = {:e}", { e: isNew }); } catch (e) { existing = null; }
    if (existing) {
        if (existing.getString("profile") !== rec.getString("profile")) {
            existing.set("profile", rec.getString("profile"));
            $app.save(existing);
        }
        $app.delete(rec);
    } else {
        rec.set("endpoint", isNew);
        $app.save(rec);
    }
    console.log("[Push] The push address of a device was renewed.");
    return { ok: true };
}

function randHex() { return $security.randomStringWithAlphabet(64, HEX); }
// Reads a text file. Works without other modules, so that a module being replaced during an update
// (pinn-setup.sh moves files while PocketBase keeps running) can never make the read fail.
function readTextFile(path) {
    const raw = $os.readFile(path);
    try {
        if (typeof toString === "function") {
            const t = toString(raw);
            if (typeof t === "string" && t.indexOf("[object") !== 0) return t;
        }
    } catch (e) { /* continue with the module variant */ }
    const calendarSync = require(`${__hooks}/calendar-sync.js`);
    return calendarSync.bytesToText(raw);
}

function engineSupportsPush() {
    try { return typeof BigInt === "function" && BigInt("0x10") + BigInt(1) === BigInt(17); } catch (e) { return false; }
}

// VAPID key pair: generated randomly on first need and stored in pb_data (not in
// the database, not in the code). Whoever deletes the file has to activate push again on all devices.
//
// Since 1.150.4 the key is protected, because a new key signs out every device at once (the push
// services reject the old subscriptions, the app shows "not active" and push has to be switched on
// again on every phone - this happened after updates):
//  - a NEW key is only made when neither the key file nor its backup copy exists. If a file exists but
//    cannot be read right now (e.g. while an update replaces files), nothing is overwritten - the next
//    attempt reads it again;
//  - every write goes to a temporary file first and is then renamed (never a half-written file);
//  - a backup copy (VAPID_BACKUP) is kept next to it and restores a damaged key file;
//  - the key is kept in memory once it was read and checked;
//  - a newly made key while devices are registered is reported in the error log.
const VAPID_BACKUP = "/pb_data/pinn_push_vapid.backup.json";
// until 2.0.0 the backup was pinn_push_vapid.sicherung.json - still read, never deleted (spare copy)
const VAPID_BACKUP_FORMER = "/pb_data/pinn_push_vapid.sicherung.json";
const VAPID_STORE_KEY = "pinnVapidKey";
function fileExists(path) {
    try { $os.stat(path); return true; } catch (e) { return false; }
}
function writeFileSafely(path, text) {
    const tmp = path + ".new";
    $os.writeFile(tmp, text, 384);
    $os.rename(tmp, path);
}
// Complete and consistent key: the public key must match the private one
function vapidValid(v) {
    if (!v || typeof v !== "object") return false;
    if (!/^[0-9a-f]{64}$/.test(String(v.privateHex || "")) || !v.publicKey) return false;
    try { return b64url(publicKeyBytes(big("0x" + v.privateHex))) === v.publicKey; } catch (e) { return false; }
}
function readVapidFile(path) {
    let v = null;
    try { v = JSON.parse(readTextFile(path)); } catch (e) { v = null; }
    return vapidValid(v) ? { privateHex: v.privateHex, publicKey: v.publicKey, subject: String(v.subject || "") } : null;
}
function writeVapid(v) {
    const text = JSON.stringify(v);
    writeFileSafely(VAPID_FILE, text);
    try { writeFileSafely(VAPID_BACKUP, text); } catch (e) { console.log("[Push] Backup of the key could not be saved: " + e.message); }
    try { $app.store().set(VAPID_STORE_KEY, text); } catch (e) { /* ignore */ }
}
function loadVapid(createIfMissing) {
    // 1. already read and checked since the start
    try {
        const t = $app.store().get(VAPID_STORE_KEY);
        if (t) {
            const v = JSON.parse(String(t));
            if (v && v.privateHex && v.publicKey) return v;
        }
    } catch (e) { /* read the file */ }
    // 2. key file (a second attempt in case a write was just going on)
    let v = readVapidFile(VAPID_FILE) || readVapidFile(VAPID_FILE);
    if (v) {
        try { $app.store().set(VAPID_STORE_KEY, JSON.stringify(v)); } catch (e) { /* ignore */ }
        if (!readVapidFile(VAPID_BACKUP)) {
            try { writeFileSafely(VAPID_BACKUP, JSON.stringify(v)); } catch (e) { /* next time */ }
        }
        return v;
    }
    // 3. backup copy (or its former name): restores a damaged or missing key file
    v = readVapidFile(VAPID_BACKUP) || readVapidFile(VAPID_BACKUP_FORMER);
    if (v) {
        try { writeVapid(v); } catch (e) { try { $app.store().set(VAPID_STORE_KEY, JSON.stringify(v)); } catch (e2) { /* ignore */ } }
        console.log("[Push] Key file restored from the backup.");
        plog("warning", "push", "The push key was not readable and was restored from the backup – all devices stay registered.");
        return v;
    }
    // 4. a file exists but cannot be read: never replace it (that would sign out every device)
    if (fileExists(VAPID_FILE) || fileExists(VAPID_BACKUP) || fileExists(VAPID_BACKUP_FORMER)) {
        console.log("[Push] Key file exists but cannot be read right now – it is not replaced.");
        return null;
    }
    if (!createIfMissing) return null;
    // 5. first start: make a new key pair
    const d = randomScalar(randHex());
    v = { privateHex: hex64(d), publicKey: b64url(publicKeyBytes(d)), subject: "" };
    writeVapid(v);
    console.log("[Push] New VAPID key pair created.");
    let subscriptions = 0;
    try { subscriptions = $app.findAllRecords(PUSH_SUBSCRIPTIONS).length; } catch (e) { subscriptions = 0; }
    if (subscriptions) plog("warning", "push", "Push: a new key was created although " + subscriptions + " device(s) were registered – switch notifications on again once on these devices.");
    return v;
}
// Apple (web.push.apple.com) rejects the wake-up call with "403 BadJwtToken" if the sender (sub)
// does not name a real domain - e.g. an IP address, localhost, *.local or example.org.
// Therefore only a sender that Apple accepts is used.
const FALLBACK_SUBJECT = "https://pocketbase.io";
function isUsableSubject(s) {
    s = String(s || "").trim();
    let host = "";
    let m = s.match(/^mailto:[^@\s]+@([^\s>]+)$/i);
    if (m) host = m[1];
    else {
        m = s.match(/^https:\/\/([^\/:?#\s]+)(?::\d+)?(?:[\/?#].*)?$/i);
        if (m) host = m[1];
    }
    if (!host) return false;
    host = host.toLowerCase();
    if (/^\d+(\.\d+){3}$/.test(host) || host.indexOf(":") !== -1) return false; // IP-Adresse
    if (/(^|\.)(localhost|local|lan|home|internal|intranet|invalid|test|example|localdomain|home\.arpa|fritz\.box)$/.test(host)) return false;
    if (/(^|\.)example\.(com|org|net)$/.test(host)) return false;
    return /\.[a-z]{2,}$/.test(host);
}
// An address like "https://deine-subdomain.duckdns.org:8443" becomes "https://deine-subdomain.duckdns.org"
function subjectFromOrigin(origin) {
    const m = String(origin || "").trim().match(/^(?:https?:\/\/)?([^\/:?#\s,]+)/i);
    if (!m) return "";
    const s = "https://" + m[1].toLowerCase();
    return isUsableSubject(s) ? s : "";
}
function saveVapidSubject(subject) {
    if (!isUsableSubject(subject)) return;
    const v = loadVapid(true);
    if (!v || v.subject === subject) return;
    v.subject = subject;
    writeVapid(v);
    console.log("[Push] Sender for push services: " + subject);
}
// Remembers the public address of pinn. from an app request (Origin or proxy header)
function rememberSubjectFromRequest(e) {
    const header = name => { try { return String(e.request.header.get(name) || ""); } catch (err) { return ""; } };
    let host = "";
    try { host = String(e.request.host || ""); } catch (err) { host = ""; }
    const s = subjectFromOrigin(header("Origin")) ||
        subjectFromOrigin(header("Referer")) ||
        subjectFromOrigin(header("X-Forwarded-Host").split(",")[0]) ||
        subjectFromOrigin(host);
    if (s) { try { saveVapidSubject(s); } catch (err) { /* ignore */ } }
}
function vapidSubject(v) {
    let env = "";
    try { env = String($os.getenv("PINN_PUSH_KONTAKT") || "").trim(); } catch (e) { env = ""; }
    if (env) {
        const s = /^(mailto:|https:)/i.test(env) ? env : (env.indexOf("@") !== -1 ? "mailto:" + env : "https://" + env);
        if (isUsableSubject(s)) return s;
    }
    if (v && isUsableSubject(v.subject)) return v.subject;
    return FALLBACK_SUBJECT;
}

// Self-test on start: generate/load the key, sign and verify the signature again.
function selfTest() {
    if (!engineSupportsPush()) return { ok: false, message: "The JavaScript engine of PocketBase does not support BigInt – push is not possible with this PocketBase version." };
    try {
        const v = loadVapid(true);
        if (!v) return { ok: false, message: "The VAPID key file cannot be read right now (" + VAPID_FILE + ") – please try again later." };
        const d = big("0x" + v.privateHex);
        const pubBytes = publicKeyBytes(d);
        if (b64url(pubBytes) !== v.publicKey) return { ok: false, message: "The VAPID key file is damaged (delete " + VAPID_FILE + ", then a new one is created)." };
        const hash = $security.sha256("pinn-push-selbsttest");
        const sig = ecdsaSign(hash, d, randHex);
        const pubPoint = [big("0x" + bytesToHex(pubBytes.slice(1, 33))), big("0x" + bytesToHex(pubBytes.slice(33)))];
        if (!ecdsaVerify(hash, sig, pubPoint)) return { ok: false, message: "Signature self-test failed." };
        return { ok: true, message: "bereit" };
    } catch (e) {
        return { ok: false, message: "Push-Selbsttest: " + e.message };
    }
}

function vapidAuthHeader(endpoint) {
    const m = String(endpoint).match(/^(https?:\/\/[^\/]+)/i);
    const aud = m ? m[1] : endpoint;
    const store = $app.store();
    const v = loadVapid(true);
    if (!v) throw new Error("Push key cannot be read right now");
    const sub = vapidSubject(v);
    const cacheKey = "pinnVapidJwt:" + aud + "|" + sub + "|" + v.publicKey;
    const nowSec = Math.floor(Date.now() / 1000);
    try {
        const cached = store.get(cacheKey);
        if (cached && cached.exp - 3600 > nowSec) return cached.header;
    } catch (e) { /* no cache */ }
    const exp = nowSec + 12 * 3600;
    const input = b64urlText(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." +
        b64urlText(JSON.stringify({ aud: aud, exp: exp, sub: sub }));
    const sig = ecdsaSign($security.sha256(input), big("0x" + v.privateHex), randHex);
    const header = "vapid t=" + input + "." + b64url(sig) + ", k=" + v.publicKey;
    try { store.set(cacheKey, { header: header, exp: exp }); } catch (e) { /* ignore */ }
    return header;
}

// Sends a (content-free) wake-up call to a device. The service worker then fetches the actual
// text itself via /api/pinn/push/fetch - so no payload encryption is needed.
function sendWakeup(endpoint, urgency) {
    const res = $http.send({
        url: endpoint,
        method: "POST",
        timeout: 15,
        headers: {
            "TTL": "86400",
            "Urgency": urgency || "normal",
            "Authorization": vapidAuthHeader(endpoint),
        },
        body: "",
    });
    let body = "";
    try { body = String(res.raw || ""); } catch (e) { body = ""; }
    return { status: res.statusCode, body: body.slice(0, 300) };
}
function pushServiceName(endpoint) {
    const e = String(endpoint || "");
    if (/push\.apple\.com/i.test(e)) return "Apple";
    if (/googleapis|fcm/i.test(e)) return "Google";
    if (/mozilla/i.test(e)) return "Mozilla";
    if (/windows|notify\.live/i.test(e)) return "Microsoft";
    return "push";
}
function describeFailure(endpoint, status, body) {
    let reason = "";
    try { reason = (JSON.parse(body) || {}).reason || ""; } catch (e) { reason = String(body || "").trim(); }
    let text = pushServiceName(endpoint) + " refuses (status " + status + (reason ? ", " + reason : "") + ")";
    if (/BadJwtToken/i.test(reason)) text += " – the sender of the registration is not accepted (currently: " + vapidSubject(loadVapid(true)) + ")";
    else if (/VapidPkHashMismatch|BadWebPushTopic/i.test(reason) || status === 403) text += " – please switch notifications off and on again on the device";
    return text;
}

// Puts the message into the queue for each device of the profile and wakes the device.
// Result: { sent, geraete, fehler: [text, ...] }
// msg: { title, text, url, tag, until? (ms, bell), image?, raw?, notice?, dk?, urgency? } - add-ons not adapted to 2.0 may
// still send the former keys (titel, bis, bild, roh, hinweis) and former links/tags: pinn-vocab.js pushToNew takes them over.
// -> { sent, devices, errors }
function notifyUserDetailed(userId, msg) {
    const result = { sent: 0, devices: 0, errors: [] };
    msg = require(`${__hooks}/pinn-vocab.js`).pushToNew(msg || {});
    // Text in the recipient's language and matching the living arrangement (family/flat share) - see pinn-pushtext.js.
    // Applies to the phone and the 🔔 bell; on an error, the German text stays.
    // msg.raw = true: text typed by a person (chat without end-to-end encryption) - is never translated
    if (!(msg && msg.raw === true)) {
        try { msg = require(`${__hooks}/pinn-pushtext.js`).localize(userId, msg); }
        catch (e) { console.log("[Push] Translation not available: " + e.message); }
    }
    // Every message additionally appears as a notice under the recipient's 🔔 bell (even without a
    // registered device). msg.notice = false prevents this (e.g. test message).
    if (msg && msg.notice !== false) {
        try { require(`${__hooks}/pinn-notices.js`).pushMirror(userId, msg); }
        catch (e) { console.log("[Push] Notice for the bell not saved: " + e.message); }
    }
    // Quiet hours (since 2.9.0): the bell has it already, the phone gets one message in the morning
    if (quietHold(userId, msg)) { result.held = true; return result; }
    let subscriptions = [];
    try { subscriptions = $app.findRecordsByFilter(PUSH_SUBSCRIPTIONS, "profile = {:u}", "", 0, 0, { u: userId }); } catch (e) { result.errors.push("Collection \"" + PUSH_SUBSCRIPTIONS + "\" not readable: " + e.message); return result; }
    result.devices = subscriptions.length;
    if (!subscriptions.length) return result;
    let msgCol = null;
    try { msgCol = $app.findCollectionByNameOrId(PUSH_MESSAGES); } catch (e) { result.errors.push("Collection \"" + PUSH_MESSAGES + "\" is missing."); return result; }
    subscriptions.forEach(subscription => {
        let rec = null;
        try {
            rec = new Record(msgCol);
            rec.set("subscription", subscription.id);
            rec.set("title", String(msg.title || "pinn.").slice(0, 200));
            rec.set("text", String(msg.text || "").slice(0, 1000));
            rec.set("url", String(msg.url || "/").slice(0, 300));
            rec.set("tag", String(msg.tag || "").slice(0, 200));
            if (msg.image) { try { rec.set("image", String(msg.image).slice(0, 300)); } catch (e4) { /* old installation without the field */ } }
            $app.save(rec);
            const endpoint = subscription.getString("endpoint");
            const r = sendWakeup(endpoint, msg.urgency);
            const status = r.status;
            if (status === 404 || status === 410) {
                console.log("[Push] Device unregistered (status " + status + "), subscription is removed.");
                result.errors.push("The device is no longer registered with the " + pushServiceName(endpoint) + " service – please switch notifications on again");
                $app.delete(subscription);
                try { $app.delete(rec); } catch (e2) { /* ignore */ }
                // The device's session no longer points to the dead address (otherwise the nightly clean-up
                // could take the new address of the same device for a leftover and remove it)
                try { require(`${__hooks}/pinn-sessions.js`).forgetPush(endpoint); } catch (e2) { /* ignore */ }
            } else if (status < 200 || status >= 300) {
                const text = describeFailure(endpoint, status, r.body);
                console.log("[Push] Sending failed: " + text + " | Answer: " + r.body);
                plog("error", "push", "Sending a push failed: " + text, { user: userId, details: r.body });
                result.errors.push(text);
                try { $app.delete(rec); } catch (e2) { /* ignore */ }
            } else {
                result.sent++;
            }
        } catch (e) {
            console.log("[Push] Error while sending: " + e.message);
            plog("error", "push", "Push service not reachable: " + e.message, { user: userId });
            result.errors.push("The server cannot reach the push service: " + e.message);
            if (rec) { try { $app.delete(rec); } catch (e3) { /* ignore */ } }
        }
    });
    return result;
}
// A message held back in the quiet hours counts as delivered, otherwise the schedules would try it again and again
function notifyUser(userId, msg) {
    const r = notifyUserDetailed(userId, msg);
    return r.held ? Math.max(1, r.sent) : r.sent;
}

// =============================================================================================
// Quiet hours (since 2.9.0): per profile, on the clock of the profile. Messages of that time only go to the bell; when the
// quiet hours end, ONE message says how many there were (runQuiet, every minute).
// Never held back:
//   - help and danger: SOS, smoke/gas/water, the door bell, sign-in warnings, "Where are you?"
//   - what the person has chosen a time for: medicine and other health reminders, baby, daily summary, task and waste
//     reminders (msg.timed)
//   - what would be over by then: msg.until before the end of the quiet hours, e.g. an event at 6:30
// Waiting messages: pb_data/pinn_push_quiet.json { <profile>: { n, titles: [], since } }
// =============================================================================================
const QUIET_FILE = "/pb_data/pinn_push_quiet.json";
const QUIET_PASS = /^(sos-|security-|homeassistant-(danger|bell)|whereareyou-|health-|sleep-|feeder-|test$)/;
function clockMin(t) { const p = String(t).split(":"); return (+p[0]) * 60 + (+p[1]); }
// 0 = not quiet right now, otherwise the minutes until the end of the quiet hours. now: minutes of the day
function quietLeft(settings, now) {
    if (!settings || !settings.quiet) return 0;
    const from = clockMin(settings.quietFrom), to = clockMin(settings.quietTo);
    if (from === to) return 0;
    const inside = from < to ? (now >= from && now < to) : (now >= from || now < to);
    return inside ? ((to - now + 1440) % 1440 || 1440) : 0;
}
function quietLeftOf(userRec) {
    const clk = timeModule().clockOfUser(userRec.id, userRec.getString("family"));
    const p = wallParts(utcToWall(Date.now(), clk));
    return quietLeft(readSettings(userRec), p.h * 60 + p.mi);
}
function quietHold(userId, msg) {
    try {
        if (!msg || msg.timed === true || QUIET_PASS.test(String(msg.tag || ""))) return false;
        const u = $app.findRecordById(PINN_USERS_P, String(userId));
        const left = quietLeftOf(u);
        if (!left) return false;
        if (msg.until && Number(msg.until) < Date.now() + left * MIN_MS) return false;
        const map = readJsonFile(QUIET_FILE) || {};
        const q = map[u.id] || { n: 0, titles: [], since: Date.now() };
        q.n++;
        const title = String(msg.title || "").slice(0, 80);
        if (title && q.titles.indexOf(title) < 0) q.titles = q.titles.concat(title).slice(-4);
        map[u.id] = q;
        writeJsonFile(QUIET_FILE, map);
        return true;
    } catch (e) { console.log("[Push] Quiet hours: " + e.message); return false; }
}
function runQuiet() {
    if (!fileExists(QUIET_FILE)) return 0;
    const map = readJsonFile(QUIET_FILE) || {};
    const due = [];
    Object.keys(map).forEach(id => {
        let u = null;
        try { u = $app.findRecordById(PINN_USERS_P, id); } catch (e) { delete map[id]; due.push(null); return; }
        if (quietLeftOf(u)) return;
        due.push({ id: id, q: map[id] });
        delete map[id];
    });
    if (!due.length) return 0;
    if (Object.keys(map).length) writeJsonFile(QUIET_FILE, map);
    else { try { $os.remove(QUIET_FILE); } catch (e) { writeJsonFile(QUIET_FILE, map); } } // first forget, then send: never twice
    let sent = 0;
    due.forEach(d => {
        if (!d || !d.q || !d.q.n) return;
        let lang = "en", flat = false;
        const T = require(`${__hooks}/pinn-pushtext.js`);
        try { const u = $app.findRecordById(PINN_USERS_P, d.id); lang = T.langOfUser(u); flat = T.livingTypeOf(u.getString("family")) === "shared_flat"; } catch (e) { /* English */ }
        // the titles are in the language of the person already, so the whole message is written here and not translated again
        const more = d.q.n - d.q.titles.length;
        const lines = d.q.titles.map(x => "• " + x);
        if (more > 0) lines.push("+" + more);
        sent += notifyUser(d.id, { title: "🌅 " + T.tk(lang, "push.quiet.title", { n: d.q.n }, flat), text: lines.join("\n"),
            url: "/?notices=1", tag: "quiet", notice: false, raw: true, timed: true, urgency: "normal" });
    });
    return sent;
}

// Fetches the NEWEST waiting message of a device (and removes it from the queue).
// Formerly the oldest was taken: if a wake-up call got lost once (device off, iOS discarded
// it), its message stayed around and every following wake-up call showed the previous
// message - e.g. today the daily overview of yesterday. Leftover messages that are older than
// STALE_MS are therefore discarded and never shown any more.
const STALE_MS = 6 * HOUR_MS;
function pbDate(ms) { return new Date(ms).toISOString().replace("T", " "); }
function takeMessage(endpoint) {
    let subscription = null;
    try { subscription = $app.findFirstRecordByFilter(PUSH_SUBSCRIPTIONS, "endpoint = {:e}", { e: String(endpoint || "") }); } catch (e) { return null; }
    // Discard outdated messages of this device
    try {
        $app.findRecordsByFilter(PUSH_MESSAGES, "subscription = {:a} && created < {:c}", "", 200, 0, { a: subscription.id, c: pbDate(Date.now() - STALE_MS) })
            .forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } });
    } catch (e) { /* ignore */ }
    let recs = [];
    try { recs = $app.findRecordsByFilter(PUSH_MESSAGES, "subscription = {:a}", "-created", 1, 0, { a: subscription.id }); } catch (e) { recs = []; }
    if (!recs.length) return null;
    const r = recs[0];
    const out = { title: r.getString("title"), text: r.getString("text"), url: r.getString("url") || "/", tag: r.getString("tag") };
    let picture = "";
    try { picture = r.getString("image"); } catch (e) { picture = ""; }
    if (picture) { out.image = picture; out.bild = picture; }   // "bild" for service workers before 2.0.0
    try { $app.delete(r); } catch (e) { /* ignore */ }
    return out;
}

// =============================================================================================
// App badge: open tasks of a profile that are due so far (same rule as in the app:
// earlier days + today, with a time window only from its start, only assigned ones or "All").
// The service worker receives the number when fetching a message and sets it on the app icon.
// =============================================================================================
// Open, due tasks per member of ONE family in a single pass: { <memberId>: number } for every
// member in "members" (since 1.143.0, also used for the number under the picture on the dashboard)
function openTaskCountsForFamily(familyId, members) {
    const out = {};
    const list = Array.isArray(members) ? members : [];
    list.forEach(m => { if (m && m.id) out[m.id] = 0; });
    if (!familyId || !list.length) return out;
    const nowWall = utcToWall(Date.now(), timeModule().clockOfFamily(familyId));
    const today = wallIsoDate(nowWall), hm = wallHHMM(nowWall);
    let recs = [];
    try {
        recs = $app.findRecordsByFilter("tasks", "family = {:f} && done = false && due != '' && due <= {:d}", "", 0, 0, { f: familyId, d: today });
    } catch (e) { return out; }
    recs.forEach(r => {
        const due = r.getString("due").slice(0, 10);
        if (!due || due > today) return;
        const from = r.getString("time_from");
        if (due === today && from && from > hm) return;
        const assign = assigneesFromText(r.getString("notes"), list);
        assign.memberIds.forEach(id => { if (Object.prototype.hasOwnProperty.call(out, id)) out[id]++; });
    });
    return out;
}
function openTaskCountForUser(userRec) {
    if (!userRec) return 0;
    const familyId = userRec.getString("family");
    const memberId = userRec.getString("member");
    if (!familyId || !memberId) return 0;
    let members = [];
    try {
        const data = require(`${__hooks}/pinn-users.js`).loadFamilyDataFor(familyId) || {};
        members = data.members || [];
    } catch (e) { members = []; }
    if (!members.length) return 0;
    return openTaskCountsForFamily(familyId, members)[memberId] || 0;
}
// Number for the device with this push address; null if unknown (then the worker leaves it as it is)
function badgeForEndpoint(endpoint) {
    try {
        const subscription = $app.findFirstRecordByFilter(PUSH_SUBSCRIPTIONS, "endpoint = {:e}", { e: String(endpoint || "") });
        const userId = subscription.getString("profile");
        if (!userId) return null;
        const user = $app.findRecordById(PINN_USERS_P, userId);
        return openTaskCountForUser(user);
    } catch (e) {
        return null;
    }
}

function cleanupOldMessages() {
    try {
        const old = $app.findRecordsByFilter(PUSH_MESSAGES, "created < {:c}", "", 200, 0, { c: pbDate(Date.now() - STALE_MS) });
        old.forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } });
    } catch (e) { /* ignore */ }
}

// =============================================================================================
// Personal settings (field push_settings; English keys since 2.0.0 – the former key in brackets is read as well,
// a former route address gets the former keys, readSettings() offers them to add-ons not adapted to 2.0)
// =============================================================================================
// events (termine):           reminders of events, lead (vorlauf) minutes before
// unassigned (ohneZuweisung): also events without an assignment
// dailySummary (tagesuebersicht): daily overview at summaryTime (uhrzeit)
// dailyHousehold (tagesHaushalt): include household tasks (rotation/cleaning plan) in the daily overview (default: yes)
// assignments (zuweisungen):  notice when someone assigns you a task
// allDone (alleErledigt):     notice when someone (not a child) has completed all tasks that are due so far
// kidTask (kindAufgabe):      notice when a child has completed a task (kids' page or task list)
// kidAllDone (kindAlle):      notice when a child has completed all tasks
// animation:                  celebration animation in the app when you have completed all tasks yourself (no push)
// boardAll (pwAlle):          pinboard - new note for the whole family
// boardMe (pwMich):           pinboard - notes to me, thank-yous to me and important notes
// boardReplies (pwAntworten): pinboard - replies, reactions and votes on my notes
// boardReminder (pwErinnerung): pinboard - reminders attached to a note
// pantry (vorrat):            pantry - items expire soon (best-before date, pinn-pantry.js)
// quiet, quietFrom, quietTo:  quiet hours (since 2.9.0) - messages wait until quietTo and then come as one, see "Quiet hours" below
// waste (muell):              waste collection - reminder on the day before at wasteTime (muellZeit) (waste calendar, since 1.31)
const DEFAULT_SETTINGS = { events: true, lead: 30, unassigned: true, dailySummary: true, summaryTime: "07:00", dailyHousehold: true, assignments: true, allDone: true, kidTask: true, kidAllDone: true, animation: true, boardAll: true, boardMe: true, boardReplies: true, boardReminder: true, chat: true, pantry: true, waste: true, wasteTime: "18:00", updates: true, quiet: false, quietFrom: "21:00", quietTo: "07:00" };
const BOOL_SETTINGS = ["events", "unassigned", "dailySummary", "dailyHousehold", "assignments", "allDone", "kidTask", "kidAllDone", "animation", "boardAll", "boardMe", "boardReplies", "boardReminder", "chat", "pantry", "waste", "updates", "quiet"];
function isClock(v) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)); }
function normalizeSettings(raw) {
    const src = require(`${__hooks}/pinn-former.js`).toNew("push", (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {});
    const s = Object.assign({}, DEFAULT_SETTINGS, src);
    const lead = parseInt(s.lead, 10);
    s.lead = [5, 10, 15, 30, 60, 120, 1440].indexOf(lead) !== -1 ? lead : DEFAULT_SETTINGS.lead;
    s.summaryTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s.summaryTime)) ? String(s.summaryTime) : DEFAULT_SETTINGS.summaryTime;
    s.wasteTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s.wasteTime)) ? String(s.wasteTime) : DEFAULT_SETTINGS.wasteTime;
    ["quietFrom", "quietTo"].forEach(k => { s[k] = isClock(s[k]) ? String(s[k]) : DEFAULT_SETTINGS[k]; });
    BOOL_SETTINGS.forEach(k => { s[k] = !!s[k]; });
    const out = {};
    Object.keys(DEFAULT_SETTINGS).forEach(k => { out[k] = s[k]; });
    return out;
}
function readSettings(userRec) {
    const calendarSync = require(`${__hooks}/calendar-sync.js`);
    return require(`${__hooks}/pinn-former.js`).withFormer("push", normalizeSettings(calendarSync.parseRecordData(userRec.get("push_settings"))));
}
// The settings with the former keys (answers through a former address; kept for add-ons)
function settingsForApp(settings) { return require(`${__hooks}/pinn-former.js`).toFormer("push", settings || {}); }

// =============================================================================================
// Familie: Mitglieder <-> Profile
// =============================================================================================
function memberLabelServer(m) { return (m.displayMode === "role" && m.role) ? m.role : m.name; }

// Members and profiles of ONE family including their calendar settings (selection, tasks
// calendar). Credentials are not needed here and are therefore not decrypted either.
function loadPeople(familyId) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const data = familyId ? (lib.loadFamilyDataFor(familyId) || {}) : {};
    const config = (data.appleCalendar && typeof data.appleCalendar === "object") ? data.appleCalendar : {};
    const members = data.members || [];
    let users = [];
    if (familyId) {
        try { users = $app.findRecordsByFilter(PINN_USERS_P, "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { users = []; }
    }
    const people = users.map(u => {
        const mid = u.getString("member");
        const m = mid ? members.find(x => x.id === mid) : null;
        return {
            userId: u.id,
            memberId: m ? m.id : "",
            name: m ? m.name : u.getString("username"),
            settings: readSettings(u),
        };
    });
    return { familyId: familyId || "", data: data, config: config, members: members, people: people };
}

// Reads the assignment line ("Zugewiesen: ..." in any language, table in pinn-textcore.js since 1.185.1).
// Result: { line: bool, all: bool, memberIds: [] }
function assigneesFromText(text, members) {
    const a = require(`${__hooks}/pinn-textcore.js`).assign.parse(text);
    if (!a.found) return { line: false, all: false, memberIds: [] };
    const names = a.names;
    if (a.all) return { line: true, all: true, memberIds: members.map(m => m.id) };
    const ids = members.filter(m => names.indexOf(String(memberLabelServer(m) || "").toLowerCase()) !== -1 || names.indexOf(String(m.name || "").toLowerCase()) !== -1).map(m => m.id);
    return { line: true, all: false, memberIds: ids };
}
function isRelevantFor(person, assign) {
    if (!assign.line) return person.settings.unassigned;
    if (assign.all) return true;
    return !!person.memberId && assign.memberIds.indexOf(person.memberId) !== -1;
}
// Private calendars only for their profile, calendars for selected people only for them (there the assignment counts as usual)
function eventReaches(ev, person, assign) {
    if (!ev.owner) return isRelevantFor(person, assign);
    if (!ev.sharedWith) return ev.owner === person.userId;
    return (ev.owner === person.userId || ev.sharedWith.indexOf(person.userId) !== -1) && isRelevantFor(person, assign);
}
// Who brings and picks up (since 2.9.0): { bring: <member ID>, pickup: <member ID> }, "" = nobody or somebody else
function ridesOf(text, members) {
    const r = require(`${__hooks}/pinn-textcore.js`).rides.parse(text);
    const id = (n) => {
        const k = String(n || "").toLowerCase();
        const m = k ? members.find(x => String(memberLabelServer(x) || "").toLowerCase() === k || String(x.name || "").toLowerCase() === k) : null;
        return m ? m.id : "";
    };
    return { bring: id(r.bring), pickup: id(r.pickup) };
}
// The driver gets the reminder of the event too - as long as the driver may see the calendar
function ridesReach(ev, person, members) {
    if (!person.memberId || String(ev.description || "").indexOf("\uD83D\uDE97") < 0) return false;
    if (ev.owner && ev.owner !== person.userId && !(ev.sharedWith && ev.sharedWith.indexOf(person.userId) !== -1)) return false;
    const r = ridesOf(ev.description, members);
    return r.bring === person.memberId || r.pickup === person.memberId;
}
// "You bring" / "You pick up": to a driver who was not chosen before
function notifyRides(ctx, body, actorUserId, previousText, audience, dayWall) {
    const now = ridesOf(body.notes, ctx.members);
    const before = typeof previousText === "string" ? ridesOf(previousText, ctx.members) : { bring: "", pickup: "" };
    const T = require(`${__hooks}/pinn-pushtext.js`);
    ["bring", "pickup"].forEach(kind => {
        if (!now[kind] || now[kind] === before[kind]) return;
        const p = ctx.people.find(x => x.memberId === now[kind]);
        if (!p || p.userId === actorUserId || !p.settings.assignments || (audience && audience.indexOf(p.userId) === -1)) return;
        let lang = "en";
        try { lang = T.langOfUser($app.findRecordById(PINN_USERS_P, p.userId)); } catch (e) { /* English */ }
        const when = dayWall ? T.localize(p.userId, { title: fmtWallDate(dayWall, !body.allDay && /^\d{1,2}:\d\d$/.test(String(body.startTime || "")) ? String(body.startTime) : ""), text: "" }).title : "";
        notifyUser(p.userId, {
            title: "🚗 " + T.tk(lang, "push.ride." + kind, {}),
            text: [String(body.title || ""), when].filter(Boolean).join(" · "),
            url: "/?event=" + String(body.startDate || "").slice(0, 10),
            tag: "ride-" + kind + "-" + (body.uid || body.title) + "-" + body.startDate,
            raw: true,
        });
    });
}
function otherNames(person, assign, members) {
    if (!assign.line || assign.all) return [];
    return assign.memberIds.filter(id => id !== person.memberId).map(id => {
        const m = members.find(x => x.id === id);
        return m ? m.name : null;
    }).filter(Boolean);
}

// =============================================================================================
// Reading the calendar
// =============================================================================================
const DONE_PREFIX = "\u2705 ";
// Events from the calendar file of ONE family
function loadCalendarEvents(familyId) {
    const calendarSync = require(`${__hooks}/calendar-sync.js`);
    const path = calendarSync.calendarPath(familyId);
    if (!path) return [];
    let text = "";
    try { text = readTextFile(path); } catch (e) { text = ""; }
    // The family's own calendars (shared and private - private ones only for their profile, X-PINN-OWNER)
    try { text += "\n" + require(`${__hooks}/pinn-calendars.js`).icsAllForFamily(familyId); } catch (e) { /* does not exist */ }
    // times with "Z" are converted to the wall clock of the family
    parseClock = timeModule().clockOfFamily(familyId);
    const events = parseIcsEvents(text).filter(ev => ev.status !== "CANCELLED");
    // Individually edited events of a series (RECURRENCE-ID) replace the series event
    const overrides = {};
    events.forEach(ev => {
        if (ev.recurrenceId && ev.uid) {
            (overrides[ev.uid] = overrides[ev.uid] || []).push(ev.recurrenceId.allDay ? wallIsoDate(ev.recurrenceId.wall) : String(ev.recurrenceId.wall));
        }
    });
    events.forEach(ev => {
        if (!ev.recurrenceId && ev.rrule && ev.uid && overrides[ev.uid]) overrides[ev.uid].forEach(k => { ev.exdates[k] = true; });
    });
    return events;
}

// Push texts are written in English (since 2.0.0); pinn-pushtext.js rewrites them for every recipient
function pushText(key, vals) { return require(`${__hooks}/pinn-pushtext.js`).text(key, vals); }
function joinNames(list) { return require(`${__hooks}/pinn-pushtext.js`).names(list); }
const WEEKDAY_KEYS = ["push.wd.sun", "push.wd.mon", "push.wd.tue", "push.wd.wed", "push.wd.thu", "push.wd.fri", "push.wd.sat"];
function fmtWallDate(wall, time) {
    const d = new Date(wall);
    const vals = { wd: pushText(WEEKDAY_KEYS[d.getUTCDay()]), d: d.getUTCDate(), m: d.getUTCMonth() + 1, time: time || "" };
    return pushText(time ? "push.date.weekdayTime" : "push.date.weekday", vals);
}
function leadText(min) {
    if (min >= 1440) return pushText("push.word.tomorrowCap");
    if (min >= 60) return pushText("push.inHours", { n: min / 60 });
    return pushText("push.inMinutes", { n: min });
}

// =============================================================================================
// Cron: event reminders + daily overview (every 5 minutes)
// =============================================================================================
const WINDOW_KEY = "pinnPushWindowUntil";
const HALF_STEP = 150000; // 2.5 minutes - the cron runs every 5 minutes, each run covers ±2.5 min

function runPushCron() {
    const now = Date.now();
    const store = $app.store();
    let last = null;
    try { last = store.get(WINDOW_KEY); } catch (e) { last = null; }
    if (typeof last !== "number") {
        // Cache empty (e.g. after a restart) -> use the backed-up time window
        last = windowUntil(readJsonFile(WINDOW_FILE));
    }
    if (typeof last !== "number" || last < now - 30 * 60000 || last > now + 10 * 60000) last = now - HALF_STEP;
    const until = now + HALF_STEP;
    try { store.set(WINDOW_KEY, until); } catch (e) { /* ignore */ }
    writeJsonFile(WINDOW_FILE, { until: until });
    if (until <= last) return;

    cleanupOldMessages();
    if (!engineSupportsPush()) return;

    let subscribed = {};
    try {
        $app.findAllRecords(PUSH_SUBSCRIPTIONS).forEach(a => { subscribed[a.getString("profile")] = true; });
    } catch (e) { return; }
    const subscribedIds = Object.keys(subscribed);
    if (!subscribedIds.length) return;

    // Determine families with registered devices - each family has its own data
    const families = {};
    subscribedIds.forEach(id => {
        try {
            const fam = $app.findRecordById(PINN_USERS_P, id).getString("family");
            if (fam) families[fam] = true;
        } catch (e) { /* profile deleted */ }
    });
    const familyIds = Object.keys(families);
    if (!familyIds.length) return;

    const status = loadPushStatus();
    status.dailySummary = status.dailySummary || {};
    let statusChanged = false;

    familyIds.forEach(familyId => {
        try {
            const ctx = loadPeople(familyId);
            const people = ctx.people.filter(p => subscribed[p.userId]);
            if (!people.length) return;
            const events = loadCalendarEvents(familyId); // each family has its own calendar file
            if (runFamilyReminders(ctx, people, events, last, until, now, status)) statusChanged = true;
        } catch (e) {
            console.log("[Push] Error in one family: " + e.message);
            plog("error", "push", "Reminders could not be checked: " + e.message, { family: familyId });
        }
    });
    if (statusChanged) savePushStatus(status);
}

// Event reminders + daily overview for the registered profiles of ONE family.
// Returns true if the daily overview status has changed.
function runFamilyReminders(ctx, people, events, last, until, now, status) {
    const taskCal = ctx.config.taskCalendarName || "";

    // --- Event reminders ---
    const reminderPeople = people.filter(p => p.settings.events);
    if (reminderPeople.length && events.length) try {
        // every person on the own clock: a floating time such as 10:00 means 10:00 where the person is
        reminderPeople.forEach(p => {
            const clk = timeModule().clockOfUser(p.userId, ctx.familyId);
            const lead = p.settings.lead * 60000;
            const fromWall = utcToWall(last, clk) - HALF_STEP;
            const toWall = utcToWall(until + lead, clk) + HALF_STEP;
            events.forEach(ev => {
                if (ev.start.allDay || (taskCal && ev.calName === taskCal)) return;
                if (ev.title.indexOf(DONE_PREFIX) === 0) return;
                const assign = assigneesFromText(ev.description, ctx.members);
                if (!eventReaches(ev, p, assign) && !ridesReach(ev, p, ctx.members)) return;
                occurrencesInRange(ev, fromWall, toWall).forEach(w => {
                    const startUtc = wallToUtc(w, clk);
                    if (startUtc < now - 60000) return; // The event has already started (during a restart)
                    const fireAt = startUtc - lead;
                    if (fireAt <= last || fireAt > until) return;
                    const others = otherNames(p, assign, ctx.members);
                    const parts = [p.settings.lead >= 1440 ? pushText("push.tomorrowComma", { when: fmtWallDate(w) }) : leadText(p.settings.lead)];
                    if (ev.location) parts.push(ev.location);
                    if (others.length) parts.push(pushText("push.event.with", { names: joinNames(others) }));
                    notifyUser(p.userId, {
                        title: pushText("push.event.at", { title: ev.title, time: wallHHMM(w) }),
                        text: parts.join(" · "),
                        url: "/?event=" + wallIsoDate(w),
                        tag: "event-" + (ev.uid || ev.title) + "-" + w,
                        urgency: "high",
                        until: startUtc + HOUR_MS, // in the bell only until one hour after the start
                    });
                });
            });
        });
    } catch (e) {
        console.log("[Push] Event reminders failed: " + e.message);
        plog("error", "push", "Event reminders failed: " + e.message, { family: ctx && ctx.familyId ? ctx.familyId : "" });
    }

    // --- Daily overview ---
    // Is sent as soon as the desired time is reached and it has not gone out yet today
    // (made up for up to 3 hours, e.g. after a restart or when a run was skipped).
    // Which day has already been sent is stored in pb_data/pinn_push_status.json.
    let changed = false;
    try {
        people.filter(p => p.settings.dailySummary).forEach(p => {
            const clk = timeModule().clockOfUser(p.userId, ctx.familyId);   // clock of this profile
            const nowWall = utcToWall(now, clk);
            const todayIso = wallIsoDate(nowWall);
            const tp = todayIso.split("-");
            const dayWall = Date.UTC(+tp[0], +tp[1] - 1, +tp[2]);
            if (status.dailySummary[p.userId] === todayIso) return;
            const hm = p.settings.summaryTime.split(":");
            const fireWall = dayWall + (+hm[0]) * HOUR_MS + (+hm[1]) * MIN_MS;
            if (nowWall + HALF_STEP < fireWall) return;      // not yet time
            if (nowWall - fireWall > 3 * HOUR_MS) return;     // too long ago -> again tomorrow
            const msg = buildDigest(p, ctx, events, taskCal, dayWall, +hm[0], clk);
            msg.timed = true;
            const r = notifyUserDetailed(p.userId, msg);
            if (r.sent > 0 || !r.devices) {
                status.dailySummary[p.userId] = todayIso;
                changed = true;
                console.log("[Push] Daily overview for " + p.name + " sent to " + r.sent + " device(s).");
            } else {
                console.log("[Push] Daily overview for " + p.name + " not delivered: " + r.errors.join(" | "));
                plog("warning", "push", "Daily overview for “" + p.name + "” not delivered: " + r.errors.filter((x, i, a) => a.indexOf(x) === i).join(" | "), { user: p.userId });
            }
        });
    } catch (e) {
        console.log("[Push] Daily overview failed: " + e.message);
        plog("error", "push", "Daily overview failed: " + e.message, { family: ctx && ctx.familyId ? ctx.familyId : "" });
    }
    // --- Extra reminder for tasks (since 1.57) ---
    try {
        if (runTaskReminders(ctx, people, now, status)) changed = true;
    } catch (e) {
        console.log("[Push] Task reminder failed: " + e.message);
        plog("error", "push", "Task reminder failed: " + e.message, { family: ctx && ctx.familyId ? ctx.familyId : "" });
    }
    // --- Waste collection on the day before ---
    try {
        if (runWasteReminder(ctx, people, now, status)) changed = true;
    } catch (e) {
        console.log("[Push] Waste reminder failed: " + e.message);
        plog("error", "push", "Waste reminder failed: " + e.message, { family: ctx && ctx.familyId ? ctx.familyId : "" });
    }
    return changed;
}

// Extra reminder (since 1.57): open tasks with a time in the field "erinnerung" that are due today.
// Recipients: the assigned ones; for "All" or without assignment all adults (children only if they are
// explicitly assigned). Once per task, profile and day (status.taskReminder);
// made up for up to 3 hours, e.g. after a restart.
function runTaskReminders(ctx, people, now, status) {
    if (!people.length) return false;
    const st = status.taskReminder = status.taskReminder || {};
    let changed = false;
    // entries keep the local date of the profile; anything older than three days is dropped
    const cutoff = new Date(now - 3 * DAY_MS).toISOString().slice(0, 10);
    Object.keys(st).forEach(k => { if (typeof st[k] !== "string" || st[k] < cutoff) { delete st[k]; changed = true; } });
    const lists = {};   // local date -> tasks with a reminder due that day (profiles in other time zones have another date)
    people.forEach(p => {
        const clk = timeModule().clockOfUser(p.userId, ctx.familyId);   // clock of this profile
        const nowWall = utcToWall(now, clk);
        const todayIso = wallIsoDate(nowWall);
        const tp = todayIso.split("-");
        const dayWall = Date.UTC(+tp[0], +tp[1] - 1, +tp[2]);
        if (!lists[todayIso]) lists[todayIso] = require(`${__hooks}/pinn-tasks.js`).remindersDue(ctx.familyId, todayIso);
        lists[todayIso].forEach(t => {
            const hm = t.reminder.split(":");
            const fireWall = dayWall + (+hm[0]) * HOUR_MS + (+hm[1]) * MIN_MS;
            if (nowWall + HALF_STEP < fireWall || nowWall - fireWall > 3 * HOUR_MS) return;
            const assign = assigneesFromText(t.notes, ctx.members);
            const explicit = assign.line && !assign.all;
            const key = t.id + "|" + p.userId;
            if (st[key] === todayIso) return;
            const member = p.memberId ? ctx.members.find(m => m.id === p.memberId) : null;
            const isChild = !!(member && (isChildMember(member) || member.childLock));
            const mine = explicit && !!p.memberId && assign.memberIds.indexOf(p.memberId) !== -1;
            if (explicit ? !mine : isChild) { st[key] = todayIso; changed = true; return; }
            const r = notifyUserDetailed(p.userId, {
                title: "🔔 " + t.title,
                text: pushText(mine ? "push.task.dueYourTurn" : "push.task.due"),
                url: "/?task=" + encodeURIComponent(t.id),
                tag: "task-reminder-" + t.id,
                timed: true,
                until: wallToUtc(dayWall + DAY_MS, clk),
            });
            if (r.sent > 0 || !r.devices) { st[key] = todayIso; changed = true; }
            else if (!r.held) plog("warning", "push", "Task reminder for “" + p.name + "” not delivered: " + r.errors.filter((x, i, a) => a.indexOf(x) === i).join(" | "), { user: p.userId });
        });
    });
    return changed;
}

// Reminder on the day before the waste collection at the own time (setting muellZeit). Adults always
// get it (if switched on), children only if it is their turn to take it out. Once per profile and day
// (status.waste); made up for up to 3 hours. If nothing is due tomorrow, the day counts as done.
function runWasteReminder(ctx, people, now, status) {
    const list = people.filter(p => p.settings.waste);
    if (!list.length) return false;
    status.waste = status.waste || {};
    const own = {};   // per profile: its clock and local date
    const due = list.filter(p => {
        const clk = timeModule().clockOfUser(p.userId, ctx.familyId);
        const nowWall = utcToWall(now, clk);
        const todayIso = wallIsoDate(nowWall);
        const tp = todayIso.split("-");
        const dayWall = Date.UTC(+tp[0], +tp[1] - 1, +tp[2]);
        own[p.userId] = { clk: clk, todayIso: todayIso };
        if (status.waste[p.userId] === todayIso) return false;
        const hm = p.settings.wasteTime.split(":");
        const fireWall = dayWall + (+hm[0]) * HOUR_MS + (+hm[1]) * MIN_MS;
        return nowWall + HALF_STEP >= fireWall && nowWall - fireWall <= 3 * HOUR_MS;
    });
    if (!due.length) return false;
    const info = require(`${__hooks}/pinn-tasks.js`).wasteInfo(ctx.familyId, ctx.data);
    let changed = false;
    due.forEach(p => {
        const todayIso = own[p.userId].todayIso;
        if (!info.names.length) { status.waste[p.userId] = todayIso; changed = true; return; }
        const member = p.memberId ? ctx.members.find(m => m.id === p.memberId) : null;
        const isChild = !!(member && (isChildMember(member) || member.childLock));
        // Whose turn is it? (open waste tasks of today, explicitly assigned)
        const mine = [], others = [];
        info.tasks.filter(a => !a.done).forEach(a => {
            const as = assigneesFromText(a.notes, ctx.members);
            if (!as.line || as.all) return;
            if (p.memberId && as.memberIds.indexOf(p.memberId) !== -1) mine.push(a);
            as.memberIds.filter(id => id !== p.memberId).forEach(id => {
                const m = ctx.members.find(x => x.id === id);
                if (m) others.push(memberLabelServer(m) + " (" + a.kind + ")");
            });
        });
        if (isChild && !mine.length) { status.waste[p.userId] = todayIso; changed = true; return; }
        const lines = [info.names.join(" · ")];
        if (mine.length) lines.push(pushText("push.waste.yourTurn", { bins: mine.map(a => a.kind).filter((x, i, arr) => arr.indexOf(x) === i).join(", ") }));
        if (others.length) lines.push(pushText("push.waste.turn", { names: others.filter((x, i, arr) => arr.indexOf(x) === i).join(", ") }));
        const mw = info.tomorrow.split("-");
        const tomorrowWall = Date.UTC(+mw[0], +mw[1] - 1, +mw[2]);
        const r = notifyUserDetailed(p.userId, {
            title: "🗑️ " + pushText("push.waste.tomorrow"),
            text: lines.join("\n"),
            url: mine.length ? "/?task=" + encodeURIComponent(mine[0].id) : "/?event=" + info.tomorrow,
            tag: "waste-" + info.tomorrow,
            timed: true,
            until: wallToUtc(tomorrowWall + 12 * HOUR_MS, own[p.userId].clk), // in the bell until the collection
        });
        if (r.sent > 0 || !r.devices) {
            status.waste[p.userId] = todayIso;
            changed = true;
        } else {
            plog("warning", "push", "Waste reminder for “" + p.name + "” not delivered: " + r.errors.filter((x, i, a) => a.indexOf(x) === i).join(" | "), { user: p.userId });
        }
    });
    return changed;
}

function buildDigest(person, ctx, events, taskCal, dayWall, hour, clk) {
    const dayEnd = dayWall + DAY_MS - 1;
    const iso = wallIsoDate(dayWall);
    const eventsValue = [], taskRecords = [];
    // A possibly still configured (old) tasks calendar is not shown as events in the app -
    // the same here, unless "also show as events" is set.
    const hideTaskCal = taskCal && !ctx.config.showTaskCalendarAsEvents;
    events.forEach(ev => {
        if (hideTaskCal && ev.calName === taskCal) return;
        const assign = assigneesFromText(ev.description, ctx.members);
        if (!eventReaches(ev, person, assign)) return;
        occurrencesInRange(ev, dayWall, dayEnd).forEach(w => {
            eventsValue.push({ w: w, text: (ev.start.allDay ? "" : wallHHMM(w) + " ") + ev.title, allDay: ev.start.allDay });
        });
    });
    /* ===== COMMENTED OUT: tasks from the tasks calendar =====
    events.forEach(ev => {
        const isTask = taskCal && ev.calName === taskCal;
        if (isTask && ev.title.indexOf(DONE_PREFIX) === 0) return;
        const assign = assigneesFromText(ev.description, ctx.members);
        if (!isRelevantFor(person, assign)) return;
        occurrencesInRange(ev, dayWall, dayEnd).forEach(w => {
            if (isTask) aufgaben.push(ev.title);
            else termine.push({ w: w, text: (ev.start.allDay ? "" : wallHHMM(w) + " ") + ev.title, allDay: ev.start.allDay });
        });
    });
    ===== END COMMENTED OUT ===== */
    // Tasks of the day from the database (open ones only)
    let taskRecs = [];
    if (ctx.familyId) try { taskRecs = $app.findRecordsByFilter("tasks", "family = {:f} && due = {:d} && done = false", "time_from", 0, 0, { f: ctx.familyId, d: iso }); } catch (e) { taskRecs = []; }
    taskRecs.forEach(r => {
        const assign = assigneesFromText(r.getString("notes"), ctx.members);
        if (!isRelevantFor(person, assign)) return;
        if (r.getString("household") && !person.settings.dailyHousehold) return; // household chores only if wanted
        const missed = r.getInt("missed");
        const from = r.getString("time_from");
        const label = (from ? from + " " : "") + r.getString("title");
        taskRecords.push(missed > 0 ? pushText("push.daily.notDone", { task: label, n: missed }) : label);
    });
    eventsValue.sort((a, b) => (a.allDay === b.allDay ? a.w - b.w : (a.allDay ? -1 : 1)));

    // Meal plan and recipes have lived in their own records since 1.104 (pinn-areas.js) - read only
    // once per family, the recipes only if a meal with a recipe is planned today
    if (ctx.areaPlan === undefined) {
        ctx.areaPlan = null;
        try { ctx.areaPlan = require(`${__hooks}/pinn-areas.js`).readMany(ctx.familyId, ["meal_plan"]).mealPlan || null; } catch (e) { ctx.areaPlan = null; }
    }
    const plan = ctx.areaPlan || ctx.data.mealPlan || [];
    const todays = plan.filter(m => m && m.date === iso);
    if (ctx.areaRecipes === undefined && todays.some(m => m.recipeId)) {
        ctx.areaRecipes = null;
        try { ctx.areaRecipes = require(`${__hooks}/pinn-areas.js`).readMany(ctx.familyId, ["recipes"]).recipes || null; } catch (e) { ctx.areaRecipes = null; }
    }
    const recipes = ctx.areaRecipes || ctx.data.recipes || [];
    const meals = todays
        .sort((a, b) => (mealOf(a) === mealOf(b) ? 0 : mealOf(a) === "lunch" ? -1 : 1))
        .map(m => {
            const r = m.recipeId ? recipes.find(x => x.id === m.recipeId) : null;
            return pushText(mealOf(m) === "lunch" ? "push.daily.lunch" : "push.daily.dinner", { meal: r ? r.title : (m.title || pushText("push.word.untitled")) });
        });

    const greeting = hour < 11 ? "push.daily.morning" : hour < 17 ? "push.daily.hello" : "push.daily.evening";
    const lines = [];
    if (eventsValue.length) lines.push("📅 " + eventsValue.map(t => t.text).join(" · "));
    if (taskRecords.length) lines.push("✅ " + taskRecords.join(" · "));
    if (meals.length) lines.push("🍽 " + meals.join(" · "));
    if (!eventsValue.length && !taskRecords.length) lines.unshift(pushText("push.daily.nothing"));
    return {
        title: pushText(greeting, { name: person.name }),
        text: lines.join("\n"),
        url: "/?event=" + iso,
        tag: "daily-" + iso,
        until: wallToUtc(dayWall + DAY_MS, clk), // in the bell only until midnight
    };
}

// =============================================================================================
// New assignment (event/task created or edited in the app)
// =============================================================================================
// Member IDs that were previously assigned to the event with this href (from the calendar file).
// For tasks (database), the previous notes text is passed instead of an ID list.
function assigneesForHref(href, familyId) {
    try {
        if (!familyId) return [];
        const ctx = loadPeople(familyId);
        const ev = loadCalendarEvents(familyId).find(x => x.href === href && !x.recurrenceId);
        if (!ev) return [];
        return assigneesFromText(ev.description, ctx.members).memberIds;
    } catch (e) { return []; }
}

// Key against duplicate cards in the bell (same as pinn-notices.js#termKey)
function termKeyFor(day, title) {
    try { return require(`${__hooks}/pinn-notices.js`).termKey(day, title); } catch (e) { return ""; }
}
// audience: profile IDs that may know about it (calendar for selected people), null = whole family
function notifyAssignment(body, actorUserId, previousMemberIds, audience) {
    try {
        if (!engineSupportsPush()) return;
        let familyId = "";
        try { familyId = $app.findRecordById(PINN_USERS_P, actorUserId).getString("family"); } catch (e) { familyId = ""; }
        if (!familyId) return;
        const ctx = loadPeople(familyId);
        const assign = assigneesFromText(body.notes, ctx.members);
        if (!body.isTask) {
            const rd = String(body.startDate || "").split("-");
            notifyRides(ctx, body, actorUserId, body.ridesBefore, audience, rd.length === 3 ? Date.UTC(+rd[0], +rd[1] - 1, +rd[2]) : 0);
        }
        if (!assign.line) return;
        const before = typeof previousMemberIds === "string"
            ? assigneesFromText(previousMemberIds, ctx.members).memberIds
            : (previousMemberIds || []);
        const actor = ctx.people.find(p => p.userId === actorUserId);
        const isTask = !!body.isTask || (!!ctx.config.taskCalendarName && body.calendarName === ctx.config.taskCalendarName);
        const dp = String(body.startDate || "").split("-");
        const dayWall = dp.length === 3 ? Date.UTC(+dp[0], +dp[1] - 1, +dp[2]) : 0;
        ctx.people.forEach(p => {
            if (p.userId === actorUserId || !p.memberId || !p.settings.assignments) return;
            if (audience && audience.indexOf(p.userId) === -1) return;
            if (assign.memberIds.indexOf(p.memberId) === -1 || before.indexOf(p.memberId) !== -1) return;
            const parts = [String(body.title || "")];
            if (dayWall) {
                if (isTask) parts.push(pushText("push.assign.due", { when: fmtWallDate(dayWall) }));
                else parts.push(fmtWallDate(dayWall, !body.allDay && /^\d{1,2}:\d\d$/.test(String(body.startTime || "")) ? String(body.startTime) : ""));
            }
            if (actor) parts.push(pushText("push.assign.from", { name: actor.name }));
            notifyUser(p.userId, {
                title: pushText(isTask ? "push.assign.task" : "push.assign.event"),
                text: parts.join(" · "),
                url: isTask && body.uid ? "/?task=" + encodeURIComponent(body.uid) : "/?event=" + String(body.startDate || "").slice(0, 10),
                dk: isTask ? "" : termKeyFor(body.startDate, body.title),
                tag: "assignment-" + (body.uid || body.title) + "-" + body.startDate,
            });
        });
    } catch (e) {
        console.log("[Push] Assignment notification failed: " + e.message);
        plog("error", "push", "Notification about an assignment failed: " + e.message);
    }
}

// =============================================================================================
// Completed tasks: "All tasks completed" and the children's progress
// =============================================================================================
// Child = member with the kids' page activated or with the role "Kind" / "Tochter" / "Sohn"
function isChildMember(m) {
    if (!m) return false;
    if (m.kid && m.kid.enabled) return true;
    return /^(kind|tochter|sohn)$/i.test(String(m.role || "").trim());
}
function todayWallIso(familyId) { return wallIsoDate(utcToWall(Date.now(), familyId ? timeModule().clockOfFamily(familyId) : null)); }

// Profiles of the family with a registered device - lightweight: without loading the large family data,
// the members are passed along.
function subscribedPeople(familyId, members) {
    if (!familyId) return [];
    let users = [];
    try { users = $app.findRecordsByFilter(PINN_USERS_P, "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { users = []; }
    if (!users.length) return [];
    const subscribed = {};
    try {
        $app.findAllRecords(PUSH_SUBSCRIPTIONS).forEach(a => { subscribed[a.getString("profile")] = true; });
    } catch (e) { return []; }
    return users.filter(u => subscribed[u.id]).map(u => {
        const mid = u.getString("member");
        const m = mid ? (members || []).find(x => x.id === mid) : null;
        return { userId: u.id, memberId: m ? m.id : "", name: m ? m.name : u.getString("username"), settings: readSettings(u) };
    });
}

// One-time lock in the cache, so that ticking on/off several times does not notify several times.
// It is only locked AFTER a successful send - if that fails, it works the next time.
// The locks are additionally backed up in pb_data, so that nothing comes twice after a restart.
function loadSentMap() {
    let raw = null;
    try { raw = $app.store().get(SENT_KEY); } catch (e) { raw = null; }
    if (raw) {
        try {
            const o = JSON.parse(String(raw));
            if (o && typeof o === "object") return o;
        } catch (e) { /* reload */ }
    }
    const m = pruneSent(readJsonFile(SENT_FILE) || {});
    try { $app.store().set(SENT_KEY, JSON.stringify(m)); } catch (e) { /* ignore */ }
    return m;
}
// Keys of messages already sent (pb_data/pinn_push_sent.json, kept for 3 days). Prefixes English since 2.0.0
// (stage F2c); a key of an older version still counts as sent.
const SENT_FORMER = { pinnKidTask: "pinnKindAufgabe", pinnKidAll: "pinnKindAlle", pinnAllDone: "pinnAlleErledigt",
    pinnKidsPage: "pinnKindSeite", pinnKidsPageAll: "pinnKindSeiteAlle" };
function formerSentKey(key) {
    const i = String(key).indexOf(":");
    const p = i > 0 ? key.slice(0, i) : "";
    return p && SENT_FORMER[p] ? SENT_FORMER[p] + key.slice(i) : "";
}
function alreadySent(key) {
    const m = loadSentMap();
    const f = formerSentKey(key);
    return !!m[key] || !!(f && m[f]);
}
function markSent(key) {
    const m = pruneSent(loadSentMap());
    m[key] = Date.now();
    try { $app.store().set(SENT_KEY, JSON.stringify(m)); } catch (e) { /* ignore */ }
    writeJsonFile(SENT_FILE, m);
}

// A child's progress to the other profiles of the family (never to the child themselves).
// info: { title, emoji, taskKey, allDone, allText, excludeUserId, singleKey, allKey }
// Result: { sent, recipients }
function sendChildProgress(familyId, members, child, info) {
    const result = { sent: 0, recipients: 0 };
    if (!engineSupportsPush() || !child) return result;
    const today = todayWallIso(familyId);
    const people = subscribedPeople(familyId, members)
        .filter(p => p.memberId !== child.id && (!info.excludeUserId || p.userId !== info.excludeUserId));
    const wantAll = !!info.allDone && !alreadySent(info.allKey);
    const wantSingle = !alreadySent(info.singleKey);
    if (!people.length) {
        console.log("[Push] " + child.name + ": no other profile of the family has notifications switched on on a device.");
        return result;
    }
    const single = {
        title: pushText("push.kid.taskDone", { name: child.name }),
        text: ((info.emoji ? info.emoji + " " : "") + String(info.title || "")).trim(),
        url: "/?task=" + encodeURIComponent(info.taskKey || "1"),
        tag: "child-" + child.id + "-" + (info.taskKey || info.title) + "-" + today,
    };
    const all = {
        title: pushText("push.kid.allDone", { name: child.name }),
        text: info.allText || pushText("push.kid.allSoFar"),
        url: "/?task=1",
        tag: "child-all-" + child.id + "-" + today,
        urgency: "high",
    };
    let sentSingle = 0, sentAll = 0;
    people.forEach(p => {
        let msg = null;
        if (wantAll && p.settings.kidAllDone) msg = all;
        else if (wantSingle && p.settings.kidTask) msg = single;
        if (!msg) return;
        result.recipients++;
        const r = notifyUserDetailed(p.userId, msg);
        if (msg === all) sentAll += r.sent; else sentSingle += r.sent;
        if (!r.sent) console.log("[Push] " + child.name + " -> " + p.name + " not delivered: " + (r.errors.join(" | ") || "no device"));
    });
    // Remember as sent as soon as at least one device was reached (or nobody wanted it)
    if (wantSingle && (sentSingle > 0 || sentAll > 0 || !result.recipients)) markSent(info.singleKey);
    if (wantAll && (sentAll > 0 || !result.recipients)) markSent(info.allKey);
    result.sent = sentSingle + sentAll;
    console.log("[Push] " + child.name + ": \"" + info.title + "\" done" + (info.allDone ? " (everything done)" : "") + " -> " + result.sent + " device(s) notified.");
    return result;
}

// After ticking off a task in the task list.
// ctx: { familyId, members, actorUserId, actorMemberId, task: {id, title},
//        taskIsOwn, allDone, allSignature,           <- for the person ticking off
//        children: [{ memberId, allDone, signature }] <- children to whom the task belongs }
// Child notices also come when mum/dad tick off the child's task on their own phone.
function notifyTaskDone(ctx) {
    try {
        if (!engineSupportsPush() || !ctx.familyId) return;
        const members = ctx.members || [];
        const today = todayWallIso(ctx.familyId);

        (ctx.children || []).forEach(c => {
            const child = members.find(m => m.id === c.memberId);
            if (!child) return;
            sendChildProgress(ctx.familyId, members, child, {
                title: ctx.task.title,
                taskKey: ctx.task.id,
                allDone: c.allDone,
                allText: pushText("push.kid.allSoFarLast", { task: ctx.task.title }),
                excludeUserId: ctx.actorUserId,
                singleKey: "pinnKidTask:" + child.id + ":" + ctx.task.id + ":" + (ctx.task.stamp || today),
                allKey: "pinnKidAll:" + child.id + ":" + today + ":" + c.signature,
            });
        });

        // "All completed" for adults
        const actor = ctx.actorMemberId ? members.find(m => m.id === ctx.actorMemberId) : null;
        if (!actor || isChildMember(actor) || !ctx.taskIsOwn || !ctx.allDone) return;
        const key = "pinnAllDone:" + actor.id + ":" + today + ":" + ctx.allSignature;
        if (alreadySent(key)) return;
        const people = subscribedPeople(ctx.familyId, members)
            .filter(p => p.userId !== ctx.actorUserId && p.memberId !== actor.id && p.settings.allDone);
        let sent = 0;
        people.forEach(p => {
            sent += notifyUser(p.userId, {
                title: pushText("push.allDone.title", { name: actor.name }),
                text: pushText("push.allDone.lastChecked", { task: ctx.task.title }),
                url: "/?task=" + encodeURIComponent((ctx.task && ctx.task.id) || "1"),
                tag: "all-done-" + actor.id + "-" + today,
            });
        });
        if (sent > 0 || !people.length) markSent(key);
        console.log("[Push] " + actor.name + " has finished all tasks -> " + sent + " device(s) notified.");
    } catch (e) {
        console.log("[Push] Notice \"task done\" failed: " + e.message);
        plog("error", "push", "Notice “task done” failed: " + e.message);
    }
}

// periods of the kids' page (English since 2.0.4; an app of version 2.0.3 or older sends "morgens" … – read through pinn-vocab.js kidPeriod)
const KID_PERIOD_LABELS = { morning: "push.word.thisMorning", midday: "push.word.thisLunchtime", afternoon: "push.word.thisAfternoon", evening: "push.word.thisEvening" };
// After ticking off on the kids' page. body: { memberId, taskId, allDone, period }
// The kids' page mostly runs on mum's/dad's device - therefore the
// signed-in profile gets the notice here as well (on its other devices anyway).
function notifyKidPage(familyId, members, body) {
    if (!engineSupportsPush()) return { ok: false, reason: "Push is not available on the server" };
    const child = (members || []).find(m => m.id === String(body.memberId || ""));
    if (!child) return { ok: false, reason: "Member not found" };
    if (!child.kid || !child.kid.enabled) return { ok: false, reason: "Kids' page is not switched on for " + child.name };
    const task = (child.kid.tasks || []).find(t => t && t.id === String(body.taskId || ""));
    if (!task) return { ok: false, reason: "Task is no longer on the kids' page" };
    const today = todayWallIso(familyId);
    const askedPeriod = require(`${__hooks}/pinn-vocab.js`).value("kidPeriod", String(body.period || ""));
    const period = KID_PERIOD_LABELS[askedPeriod] ? askedPeriod : "";
    const r = sendChildProgress(familyId, members, child, {
        title: task.title, emoji: task.emoji, taskKey: task.id, allDone: !!body.allDone,
        allText: period ? pushText("push.kid.allPeriodLast", { period: pushText(KID_PERIOD_LABELS[period]), task: task.title }) : pushText("push.kid.allNowLast", { task: task.title }),
        singleKey: "pinnKidsPage:" + child.id + ":" + task.id + ":" + today + (body.stamp ? ":" + body.stamp : ""),
        allKey: "pinnKidsPageAll:" + child.id + ":" + today + ":" + period + (body.stamp ? ":" + body.stamp : ""),
    });
    return { ok: true, sent: r.sent, recipients: r.recipients };
}

// =============================================================================================
// Delayed completion messages (10 seconds)
// =============================================================================================
// When ticking off, the message is only queued. If the tick is removed again within the 10 seconds,
// it is discarded. It is sent as soon as the app asks after the time has passed
// (/api/pinn/push/due) - at the latest by the per-minute schedule (app closed).
// The queued entries live in the cache and are additionally backed up in pb_data. After
// a restart they are sent by the per-minute schedule (older than 30 minutes: discarded).
const DELAY_KEY = "pinnPushDelayed";
const DELAY_MS = 10000;
const DELAY_MAX_AGE = 30 * 60000;

// Queued entries { <key>: { type, familyId, … } }: type "task" | "kids_page", key "task:<ID>" | "kids-page:<member>:<task>".
// Until 2.0.0 (stage F2c) "aufgabe" / "kinderseite" – an entry of an older version is taken over.
const DELAY_FORMER_TYPES = { aufgabe: "task", kinderseite: "kids_page" };
const DELAY_FORMER_KEYS = { aufgabe: "task", kinderseite: "kids-page" };
function delayedNew(map) {
    if (!map || typeof map !== "object") return map;
    let out = null;
    Object.keys(map).forEach(k => {
        const e = map[k];
        const i = k.indexOf(":");
        const nk = i > 0 && DELAY_FORMER_KEYS[k.slice(0, i)] ? DELAY_FORMER_KEYS[k.slice(0, i)] + k.slice(i) : k;
        const ne = e && typeof e === "object" && DELAY_FORMER_TYPES[e.type] ? Object.assign({}, e, { type: DELAY_FORMER_TYPES[e.type] }) : e;
        if (nk === k && ne === e) return;
        out = out || Object.assign({}, map);
        delete out[k];
        if (!out[nk]) out[nk] = ne;
    });
    return out || map;
}
function loadDelayed() {
    try {
        const raw = $app.store().get(DELAY_KEY);
        if (raw) {
            const o = JSON.parse(String(raw));
            if (o && typeof o === "object") return delayedNew(o);
        }
    } catch (e) { /* ignore */ }
    return {};
}
function saveDelayed(map) {
    const empty = !Object.keys(map).length;
    try {
        if (!empty) $app.store().set(DELAY_KEY, JSON.stringify(map));
        else $app.store().remove(DELAY_KEY);
    } catch (e) { /* ignore */ }
    writeJsonFile(DELAYED_FILE, map);
}
// Queue a message (replaces an older queued entry with the same key)
function queueDelayed(key, entry) {
    const map = loadDelayed();
    entry.dueAt = Date.now() + DELAY_MS;
    map[key] = entry;
    saveDelayed(map);
}
// Discard a queued entry. adjust(entry) may adjust other queued entries and then returns true.
// The key may still be one of an add-on not adapted to 2.0 ("aufgabe:<ID>").
function cancelDelayed(key, adjust) {
    const map = loadDelayed();
    let changed = false;
    const k = Object.keys(delayedNew({ [key]: true }))[0];
    if (map[k]) { delete map[k]; changed = true; }
    if (adjust) Object.keys(map).forEach(k => { if (adjust(map[k])) changed = true; });
    if (changed) saveDelayed(map);
}
// Send due queued entries - familyId empty = all families (schedule)
function runDelayed(familyId) {
    const map = loadDelayed();
    const now = Date.now();
    const due = [];
    let dropped = false;
    Object.keys(map).forEach(k => {
        const e = map[k];
        if (!e || typeof e.dueAt !== "number" || e.dueAt < now - DELAY_MAX_AGE) { delete map[k]; dropped = true; return; }
        if (familyId && e.familyId !== familyId) return;
        if (e.dueAt <= now + 1000) { due.push(e); delete map[k]; }
    });
    if (!due.length) {
        if (dropped) saveDelayed(map);
        return 0;
    }
    saveDelayed(map);
    let processed = 0;
    due.forEach(e => {
        try {
            if (e.type === "task") {
                if (require(`${__hooks}/pinn-tasks.js`).notifyDoneDelayed(e)) processed++;
            } else if (e.type === "kids_page") {
                const members = require(`${__hooks}/pinn-tasks.js`).familyMembers(e.familyId);
                const r = notifyKidPage(e.familyId, members, e.body || {});
                if (r.ok) processed++;
                else console.log("[Push] Kids' page: no notice - " + (r.reason || "unknown"));
            }
        } catch (err) {
            console.log("[Push] Delayed notification failed: " + err.message);
            plog("error", "push", "Delayed notification failed: " + err.message, { family: e && e.familyId ? e.familyId : "" });
        }
    });
    return processed;
}

// Kids' page: queue ticking off or remove the tick.
// body: { memberId, taskId, allDone, period, done }
function queueKidPage(familyId, body) {
    const memberId = String(body.memberId || "");
    const taskId = String(body.taskId || "");
    if (!familyId || !memberId || !taskId) return false;
    const key = "kids-page:" + memberId + ":" + taskId;
    if (body.done === false) {
        // Tick removed: discard the message and, for the other queued tasks of this
        // child, take back "all done"
        cancelDelayed(key, e => {
            if (!e || e.type !== "kids_page" || !e.body || e.body.memberId !== memberId || !e.body.allDone) return false;
            e.body.allDone = false;
            return true;
        });
        return true;
    }
    queueDelayed(key, {
        type: "kids_page",
        familyId: familyId,
        body: { memberId: memberId, taskId: taskId, allDone: !!body.allDone, period: String(body.period || ""), stamp: String(Date.now()) },
    });
    return true;
}

module.exports = {
    quietLeft, runQuiet,
    queueDelayed, cancelDelayed, runDelayed, queueKidPage,
    restorePersisted, renewSubscription, countSubscriptions,
    engineSupportsPush, selfTest, ensurePushCollections, loadPushStatus, savePushStatus, loadVapid, saveVapidSubject, rememberSubjectFromRequest, subjectFromOrigin,
    notifyUser, notifyUserDetailed, takeMessage, badgeForEndpoint, openTaskCountForUser, openTaskCountsForFamily,
    normalizeSettings, readSettings, settingsForApp, runPushCron, assigneesForHref, notifyAssignment,
    assigneesFromText, isChildMember, notifyTaskDone, notifyKidPage,
    subscribedPeople,
    PUSH_SUBSCRIPTIONS, PUSH_MESSAGES,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    PUSH_ABOS: module.exports.PUSH_SUBSCRIPTIONS,
    PUSH_NACHRICHTEN: module.exports.PUSH_MESSAGES
});
