// pb_hooks/pinn-waste.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// The family's waste calendar (Settings → Calendar → Waste calendar)
//
// - EXACTLY ONE waste calendar per family. If a new one is adopted, it replaces the old one completely.
// - Search with AI: the server asks Google Gemini (with Google Search) for the iCal/ICS file of the
//   local waste disposal company for the address (the family's Home or entered by hand). Every
//   link found is downloaded and checked by the server itself - only real
//   calendar files with collection dates are offered. In addition, the server searches the found pages of the
//   disposal companies for ICS links. If no file is found, the pages are offered for downloading yourself.
// - Without AI (no PINN_GEMINI_KEY in the .env) or as a fallback: paste a link to the ICS file or
//   upload the downloaded .ics file.
// - Calendars with a link are re-checked by the server itself once a week (new events for next year).
//
// The app never talks to third-party servers - only this server downloads.
//
// Data per family: collection "waste_calendars" (locked, only via the routes in waste.pb.js), field "data":
//   { source: { kind: "link"|"file", url, provider, title, address, fileName },
//     events: [{ d: "2026-10-05", t: "Restmüll" }], hidden: [name], show: true, revision, checked, error, by }
// (until 2.0.0 with the former keys quelle { art "link"|"datei", anbieter, titel, adresse, dateiname }, termine, arten
// [{ name, farbe, anzahl }], ausgeblendet, anzeigen, stand, geprueft, fehler, von – readData still reads them)
// Answers (since 2.0.0, stage E2b) have English keys; waste.pb.js adds the former ones for former addresses (FORMER_KEYS).

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL = "waste_calendars";
const UA_BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const MAX_ICS_BYTES = 6 * 1024 * 1024;
const MAX_EVENTS = 1500;
const PAST_DAYS = 45;       // events are kept this far back
const FUTURE_DAYS = 550;        // recurrences are calculated this far ahead
const SEARCH_BUDGET_MS = 125000;  // the app waits up to 150 s
const MAX_CANDIDATES = 10;
const MAX_PAGES = 5;
const REFRESH_DAYS = 6;
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";
const MODELS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-2.0-flash"];

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function readEnv(name) {
    try { return String($os.getenv(name) || "").trim(); } catch (e) { return ""; }
}
function aiActive() {
    try { return require(`${__hooks}/pinn-ai.js`).isAvailable(); } catch (e) { return !!readEnv("PINN_GEMINI_KEY"); }
}
function cleanText(v, max) {
    return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 160);
}
function pause(ms) {
    try { if (typeof sleep === "function") sleep(ms); } catch (e) { /* ignore */ }
}
function bodyText(res) {
    try { if (typeof res.raw === "string" && res.raw) return res.raw; } catch (e) { /* continue */ }
    try { return toString(res.body); } catch (e) { /* continue */ }
    return "";
}
function bytesOf(res) {
    let b = null;
    try { b = res.body; } catch (e) { b = null; }
    if (!b || typeof b === "string") return null;
    try { if (typeof ArrayBuffer !== "undefined" && b instanceof ArrayBuffer) return new Uint8Array(b); } catch (e) { /* continue */ }
    return b;
}
// ICS files of some disposal companies are still stored in ISO-8859-1 - then convert them ourselves
function textOf(res) {
    let t = bodyText(res);
    if (t && t.indexOf("\uFFFD") >= 0) {
        const bytes = bytesOf(res);
        if (bytes && bytes.length) {
            const parts = [];
            let chunk = "";
            for (let i = 0; i < bytes.length; i++) {
                chunk += String.fromCharCode(bytes[i] & 255);
                if (chunk.length >= 8192) { parts.push(chunk); chunk = ""; }
            }
            parts.push(chunk);
            t = parts.join("");
        }
    }
    return t;
}
function parseJsonRes(res) {
    try { return JSON.parse(bodyText(res) || ""); } catch (e) { /* continue */ }
    try { if (res.json && typeof res.json === "object") return res.json; } catch (e) { /* ignore */ }
    return {};
}
function isoDate(d) {
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}
function todayIso() {
    // Date in Germany (the server mostly runs in UTC)
    return isoDate(new Date(Date.now() + 2 * 3600 * 1000));
}
function addDays(iso, n) {
    const p = iso.split("-").map(Number);
    return isoDate(new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)));
}

// Public addresses only - never the home network
function hostOf(url) {
    const m = String(url).match(/^https?:\/\/(?:[^@\/]*@)?(\[[^\]]+\]|[^\/:?#]+)/i);
    return m ? m[1] : "";
}
function isPrivateHost(host) {
    const h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
    if (!h || h === "localhost" || /\.(local|lan|home|internal|fritz\.box|duckdns\.org)$/.test(h) || h === "fritz.box") return true;
    if (h.indexOf(":") >= 0) return true;
    const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return /^[a-z0-9-]+$/.test(h);
    const a = +m[1], b = +m[2];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
        || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
function normalizeUrl(u) {
    let s = String(u || "").trim().replace(/&amp;/gi, "&").replace(/[)\].,;'"<>]+$/, "");
    if (/^webcals?:\/\//i.test(s)) s = s.replace(/^webcals?:\/\//i, "https://");
    if (/^\/\//.test(s)) s = "https:" + s;
    if (!/^https?:\/\/[^\s]+$/i.test(s)) return "";
    if (isPrivateHost(hostOf(s))) return "";
    return s.slice(0, 2000);
}
function absoluteUrl(base, rel) {
    const r = String(rel || "").trim().replace(/&amp;/gi, "&");
    if (!r || /^(javascript|mailto|tel|data):/i.test(r)) return "";
    if (/^(https?|webcals?):\/\//i.test(r) || /^\/\//.test(r)) return normalizeUrl(r);
    const m = String(base || "").match(/^(https?:\/\/[^\/?#]+)(\/[^?#]*)?/i);
    if (!m) return "";
    if (r.charAt(0) === "/") return normalizeUrl(m[1] + r);
    if (r.charAt(0) === "?") return normalizeUrl(m[1] + (m[2] || "/") + r);
    const dir = (m[2] || "/").replace(/[^\/]*$/, "");
    return normalizeUrl(m[1] + dir + r);
}

// ---------------------------------------------------------------------------------------------
// Waste types: colour by keyword (like the bins in Germany)
// ---------------------------------------------------------------------------------------------
const COLORS = [
    [/schadstoff|sondermüll|problemabfall|giftmobil|umweltmobil/i, "#C0392B"],
    [/sperr/i, "#8E44AD"],
    [/weihnachtsb|tannenb|christb/i, "#1E7A46"],
    [/grün|gruen|garten|baum|strauch|laub|grünschnitt/i, "#4F8A3C"],
    [/bio|kompost|organ/i, "#8B5A2B"],
    [/gelb|wertstoff|verpackung|lvp|leichtverp|plastik|kunststoff/i, "#D9A400"],
    [/papier|pappe|ppk|karton|blau/i, "#2F6FB5"],
    [/glas/i, "#2AA198"],
    [/elektro|schrott|metall/i, "#6D7B8D"],
    [/rest|grau|schwarz|haus/i, "#4A4F57"],
];
function colorFor(name) {
    for (let i = 0; i < COLORS.length; i++) if (COLORS[i][0].test(name)) return COLORS[i][1];
    return "#7A6F5A";
}
function cleanTitle(s) {
    let t = String(s || "").replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").replace(/\s+/g, " ").trim();
    t = t.replace(/^(abfuhr|abholung|leerung|termin)\s*[:\-–]\s*/i, "");
    return t.slice(0, 80) || "Abfuhr";
}

// ---------------------------------------------------------------------------------------------
// Reading ICS (including simple recurrences)
// ---------------------------------------------------------------------------------------------
function unfold(text) {
    return String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}
// Date (YYYY-MM-DD) from the DTSTART value; shift UTC times to German time (+2 h approximation)
function icsDate(value) {
    const v = String(value || "").trim();
    const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
    if (!m) return "";
    if (m[7] === "Z") {
        const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + 2 * 3600 * 1000);
        return isoDate(d);
    }
    return m[1] + "-" + m[2] + "-" + m[3];
}
function propValue(line) {
    const i = line.indexOf(":");
    return i < 0 ? "" : line.slice(i + 1);
}
function propName(line) {
    const i = line.search(/[;:]/);
    return (i < 0 ? line : line.slice(0, i)).toUpperCase();
}
const WEEKDAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
function expandRule(start, rule, exdates, from, untilValue) {
    const r = {};
    String(rule).split(";").forEach(p => { const kv = p.split("="); if (kv.length === 2) r[kv[0].toUpperCase()] = kv[1]; });
    const freq = String(r.FREQ || "").toUpperCase();
    const interval = Math.max(1, parseInt(r.INTERVAL, 10) || 1);
    const count = parseInt(r.COUNT, 10) || 0;
    const until = r.UNTIL ? icsDate(r.UNTIL) : "";
    const end = until && until < untilValue ? until : untilValue;
    const byday = r.BYDAY ? r.BYDAY.split(",").map(x => WEEKDAYS[x.replace(/^[+-]?\d+/, "").toUpperCase()]).filter(x => x !== undefined) : [];
    const out = [];
    const p = start.split("-").map(Number);
    const startMs = Date.UTC(p[0], p[1] - 1, p[2]);
    let n = 0;
    const push = (iso) => {
        n++;
        if (iso >= from && iso <= end && exdates.indexOf(iso) < 0) out.push(iso);
    };
    if (freq === "DAILY" || (freq === "WEEKLY" && !byday.length)) {
        const step = (freq === "DAILY" ? 1 : 7) * interval;
        for (let i = 0; i < 4000; i++) {
            const iso = isoDate(new Date(startMs + i * step * 86400000));
            if (iso > end || (count && n >= count)) break;
            push(iso);
        }
    } else if (freq === "WEEKLY") {
        const startDow = new Date(startMs).getUTCDay();
        const wkStart = startMs - ((startDow + 6) % 7) * 86400000; // Monday of the starting week
        for (let w = 0; w < 600; w += interval) {
            let stop = false;
            for (let k = 0; k < 7; k++) {
                const ms = wkStart + (w * 7 + k) * 86400000;
                if (ms < startMs) continue;
                const d = new Date(ms);
                if (byday.indexOf(d.getUTCDay()) < 0) continue;
                const iso = isoDate(d);
                if (iso > end || (count && n >= count)) { stop = true; break; }
                push(iso);
            }
            if (stop) break;
        }
    } else if (freq === "MONTHLY" || freq === "YEARLY") {
        for (let i = 0; i < 400; i++) {
            const d = freq === "MONTHLY"
                ? new Date(Date.UTC(p[0], p[1] - 1 + i * interval, p[2]))
                : new Date(Date.UTC(p[0] + i * interval, p[1] - 1, p[2]));
            if (d.getUTCDate() !== p[2]) continue; // skip 31 February and the like
            const iso = isoDate(d);
            if (iso > end || (count && n >= count)) break;
            push(iso);
        }
    } else {
        push(start);
    }
    return out;
}
// -> { events: [{d, t}], name }
function parseIcs(text) {
    const lines = unfold(text);
    if (!lines.some(l => /^BEGIN:VCALENDAR/i.test(l))) throw new Error(srvMsg("srv.wasteNotIcs"));
    const from = addDays(todayIso(), -PAST_DAYS);
    const until = addDays(todayIso(), FUTURE_DAYS);
    let name = "";
    const events = [];
    const seen = {};
    let ev = null;
    let depth = 0;
    lines.forEach(line => {
        if (/^BEGIN:VEVENT/i.test(line)) { ev = { ex: [] }; depth = 0; return; }
        if (!ev) {
            if (/^X-WR-CALNAME/i.test(line)) name = cleanText(cleanTitle(propValue(line)), 100);
            return;
        }
        if (/^BEGIN:/i.test(line)) { depth++; return; }  // z. B. VALARM
        if (/^END:VEVENT/i.test(line)) {
            if (ev.start && ev.status !== "CANCELLED") {
                const t = cleanTitle(ev.summary);
                const dates = ev.rrule ? expandRule(ev.start, ev.rrule, ev.ex, from, until)
                    : (ev.start >= from && ev.start <= until ? [ev.start] : []);
                dates.forEach(d => {
                    const k = d + "|" + t.toLowerCase();
                    if (seen[k] || events.length >= MAX_EVENTS) return;
                    seen[k] = true;
                    events.push({ d: d, t: t });
                });
            }
            ev = null;
            return;
        }
        if (/^END:/i.test(line)) { depth = Math.max(0, depth - 1); return; }
        if (depth > 0) return;
        const pn = propName(line);
        if (pn === "DTSTART") ev.start = icsDate(propValue(line));
        else if (pn === "SUMMARY") ev.summary = propValue(line);
        else if (pn === "RRULE") ev.rrule = propValue(line);
        else if (pn === "STATUS") ev.status = propValue(line).trim().toUpperCase();
        else if (pn === "EXDATE") propValue(line).split(",").forEach(x => { const d = icsDate(x); if (d) ev.ex.push(d); });
    });
    events.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t < b.t ? -1 : 1));
    return { events: events, name: name };
}
function kindsOff(events) {
    const map = {};
    events.forEach(x => { map[x.t] = (map[x.t] || 0) + 1; });
    return Object.keys(map).sort((a, b) => map[b] - map[a] || (a < b ? -1 : 1))
        .map(n => ({ name: n, color: colorFor(n), count: map[n] }));
}
function summary(events) {
    const today = todayIso();
    const upcoming = events.filter(x => x.d >= today);
    return {
        count: upcoming.length,
        until: events.length ? events[events.length - 1].d : "",
        next: upcoming.slice(0, 4),
        kinds: kindsOff(events),
    };
}

// Loads an ICS file from the disposal company and evaluates it (throws on errors)
function loadIcs(url, timeoutSec) {
    const u = normalizeUrl(url);
    if (!u) throw new Error(srvMsg("srv.wasteBadLink"));
    let res;
    try {
        // Safe fetch (since 1.165.1): checks where the name really points to and every redirect
        res = require(`${__hooks}/pinn-safefetch.js`).fetch(u, {
            timeout: timeoutSec || 20, maxBytes: 5 * 1024 * 1024,
            headers: { "User-Agent": UA_BROWSER, "Accept": "text/calendar,text/plain;q=0.9,*/*;q=0.5", "Accept-Language": "de-DE,de;q=0.9" },
        });
    } catch (err) {
        if (/not allowed|does not exist/.test(err.message)) throw new Error(srvMsg("srv.wasteBadLink")); // messages of pinn-safefetch.js
        throw new Error(srvMsg("srv.wasteUnreachable", { error: err.message }));
    }
    if (res.statusCode === 404 || res.statusCode === 410) throw new Error(srvMsg("srv.wasteGone"));
    if (res.statusCode < 200 || res.statusCode >= 300) throw new Error(srvMsg("srv.wasteStatus", { status: res.statusCode }));
    const text = textOf(res);
    if (!text) throw new Error(srvMsg("srv.wasteEmpty"));
    if (text.length > MAX_ICS_BYTES) throw new Error(srvMsg("srv.wasteTooBig"));
    const p = parseIcs(text);
    if (!p.events.length) throw new Error(srvMsg("srv.wasteNoDates"));
    return { url: u, events: p.events, name: p.name };
}

// ---------------------------------------------------------------------------------------------
// Collection "muellkalender" (one record per family)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) return;
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "family", type: "text", max: 40, required: true },
                { name: "data", type: "text", max: 400000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_waste_calendars_family` ON `" + COL + "` (`family`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Waste] Collection \"" + COL + "\" created.");
    } catch (err) {
        console.log("[Waste] Could not create the collection: " + err.message);
        plog("error", "waste", "Waste calendar: the collection could not be created.", { details: err.message });
    }
}
function loadRec(familyId) {
    if (!familyId || !findCol(COL)) return null;
    try { return $app.findFirstRecordByFilter(COL, "family = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
// Stored with English keys since 2.0.0 (pinn-former.js, domain "waste"); readData also reads data with the former keys.
function readData(rec) {
    if (!rec) return null;
    try {
        const d = require(`${__hooks}/pinn-former.js`).toNew("waste", JSON.parse(rec.getString("data") || "{}"));
        return (d && typeof d === "object" && d.source) ? d : null;
    } catch (e) { return null; }
}
function writeData(familyId, data) {
    ensureSchema();
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("family", String(familyId));
    }
    rec.set("data", JSON.stringify(require(`${__hooks}/pinn-former.js`).toNew("waste", data)));
    $app.save(rec);
}
function publicInfo(d) {
    if (!d) return null;
    const z = summary(d.events || []);
    return {
        source: d.source, kinds: z.kinds, count: z.count, until: z.until,
        hidden: Array.isArray(d.hidden) ? d.hidden : [],
        show: d.show !== false, revision: Number(d.revision) || 0, checked: Number(d.checked) || 0,
        error: d.error || "",
    };
}
// For the app. revision = the device's known state -> with the same state only { unchanged: true }
function forFamily(familyId, revision) {
    const d = readData(loadRec(familyId));
    if (!d) return { calendar: null, events: [], revision: 0 };
    if (revision && Number(revision) === Number(d.revision)) return { unchanged: true, revision: Number(d.revision) };
    const from = addDays(todayIso(), -PAST_DAYS);
    return { calendar: publicInfo(d), events: (d.events || []).filter(x => x.d >= from), revision: Number(d.revision) || 0 };
}
// Former names of answer keys that the key table (pinn-apikeys.js) maps elsewhere – for former route addresses
const FORMER_KEYS = { calendar: "kalender" };
// Answer through a former address (pinn-routes former()): former keys (withFormer) and the former source kind "datei"
function forFormer(out) {
    const r = require(`${__hooks}/pinn-apikeys.js`).withFormer(out, 0, FORMER_KEYS);
    const cal = r && r.calendar;
    if (cal && cal.source && cal.source.kind === "file") {
        const src = Object.assign({}, cal.source, { kind: "datei", art: "datei" });
        r.calendar = Object.assign({}, cal, { source: src, quelle: src });
        r.kalender = r.calendar;
    }
    return r;
}

// Collections on a day (YYYY-MM-DD) -> ["Restmüll", "Gelber Sack"]; hidden waste types do not count.
// For the household tasks on the day before (pinn-tasks.js) and the reminder (pinn-push.js).
function eventsOn(familyId, iso) {
    const d = readData(loadRec(familyId));
    if (!d || !Array.isArray(d.events)) return [];
    const hidden = Array.isArray(d.hidden) ? d.hidden : [];
    const out = [];
    d.events.forEach(x => { if (x && x.d === iso && x.t && hidden.indexOf(x.t) === -1 && out.indexOf(x.t) === -1) out.push(x.t); });
    return out;
}
// Collections from yesterday to the day after tomorrow (server dates) with their colour – the dashboard picks today and
// tomorrow by the local date of the device (since 1.186.0). [{ d, t, color }] (until 2.0.0 "farbe")
function nextDays(familyId) {
    const d = readData(loadRec(familyId));
    if (!d || !Array.isArray(d.events) || d.show === false) return [];
    const hidden = Array.isArray(d.hidden) ? d.hidden : [];
    const today = todayIso();
    const from = addDays(today, -1), until = addDays(today, 2);
    const out = [];
    d.events.forEach(x => {
        if (!x || !x.d || !x.t || x.d < from || x.d > until || hidden.indexOf(x.t) !== -1) return;
        if (out.some(o => o.d === x.d && o.t === x.t)) return;
        out.push({ d: x.d, t: String(x.t).slice(0, 60), color: colorFor(String(x.t)) });
    });
    return out.slice(0, 20);
}
// After a change, check the household tasks immediately (otherwise only at the next hourly run)
function triggerTasks(familyId) {
    try { require(`${__hooks}/pinn-tasks.js`).runHouseholdNow(familyId); } catch (e) { /* ignore */ }
}

function requireAdmin(e) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    if (!familyId) throw new Error(srvMsg("srv.profileNoFamily"));
    if (!lib.isAdmin(e)) throw new Error(srvMsg("srv.wasteAdminOnly"));
    return familyId;
}

// New waste calendar -> replaces the family's previous one
function save(familyId, source, events, fromId) {
    const old = readData(loadRec(familyId)) || {};
    const names = {};
    events.forEach(x => { names[x.t] = true; });
    const d = {
        source: source,
        events: events,
        hidden: (Array.isArray(old.hidden) ? old.hidden : []).filter(n => names[n]),
        show: old.show !== false,
        revision: Date.now(), checked: Date.now(), error: "", by: fromId || "",
    };
    writeData(familyId, d);
    triggerTasks(familyId);
    return d;
}

// Request bodies: English keys (route input() converts the former ones; add-ons calling these functions directly may
// still send the former keys - toNew of the key table)
function bodyOf(body) { return require(`${__hooks}/pinn-apikeys.js`).toNew(body || {}); }

function take(e, body) {
    const familyId = requireAdmin(e);
    const b = bodyOf(body);
    const loaded = loadIcs(b.url, 25);
    const source = {
        kind: "link", url: loaded.url,
        provider: cleanText(b.provider, 100) || hostOf(loaded.url).replace(/^www\./, ""),
        title: cleanText(b.title, 120) || loaded.name || "Waste calendar",
        address: cleanText(b.address, 200), fileName: "",
    };
    save(familyId, source, loaded.events, e.auth ? e.auth.id : "");
    console.log("[Waste] Family " + familyId + ": calendar taken over from " + hostOf(loaded.url) + " (" + loaded.events.length + " dates).");
    return forFamily(familyId, 0);
}

function file(e, body) {
    const familyId = requireAdmin(e);
    const b = bodyOf(body);
    const text = String(b.text || "");
    if (!text) throw new Error(srvMsg("srv.wasteEmpty"));
    if (text.length > MAX_ICS_BYTES) throw new Error(srvMsg("srv.wasteTooBig"));
    const p = parseIcs(text);
    if (!p.events.length) throw new Error(srvMsg("srv.wasteNoDates"));
    const source = {
        kind: "file", url: "",
        provider: cleanText(b.provider, 100),
        title: p.name || cleanText(String(b.name || "").replace(/\.(ics|ical|ifb|icalendar)$/i, ""), 120) || "Waste calendar",
        address: cleanText(b.address, 200), fileName: cleanText(b.name, 120),
    };
    save(familyId, source, p.events, e.auth ? e.auth.id : "");
    return forFamily(familyId, 0);
}

function options(e, body) {
    const familyId = requireAdmin(e);
    const d = readData(loadRec(familyId));
    if (!d) throw new Error(srvMsg("srv.wasteNotSetUp"));
    const b = bodyOf(body);
    if (b.show !== undefined) d.show = !!b.show;
    if (Array.isArray(b.hidden)) {
        const names = {};
        (d.events || []).forEach(x => { names[x.t] = true; });
        d.hidden = b.hidden.map(x => cleanText(x, 80)).filter(n => names[n]).slice(0, 50);
    }
    d.revision = Date.now();
    writeData(familyId, d);
    return forFamily(familyId, 0);
}

function remove(e) {
    const familyId = requireAdmin(e);
    const rec = loadRec(familyId);
    if (rec) $app.delete(rec);
    return { calendar: null, events: [], revision: 0 };
}

// Reload a calendar with a link. Error -> old events stay, the error is noted.
function reload(familyId) {
    const d = readData(loadRec(familyId));
    if (!d) throw new Error(srvMsg("srv.wasteNotSetUp"));
    if (d.source.kind !== "link" || !d.source.url) throw new Error(srvMsg("srv.wasteFromFile"));
    try {
        const loaded = loadIcs(d.source.url, 25);
        const previous = JSON.stringify(d.events || []);
        d.checked = Date.now();
        d.error = "";
        if (previous !== JSON.stringify(loaded.events)) {
            const names = {};
            loaded.events.forEach(x => { names[x.t] = true; });
            d.events = loaded.events;
            d.hidden = (d.hidden || []).filter(n => names[n]);
            d.revision = Date.now();
        }
        writeData(familyId, d);
        return { changed: previous !== JSON.stringify(loaded.events) };
    } catch (err) {
        d.checked = Date.now();
        d.error = err.message;
        writeData(familyId, d);
        throw err;
    }
}
function update(e) {
    const familyId = requireAdmin(e);
    const key = "pinnWasteRefresh:" + familyId;
    try {
        const last = $app.store().get(key);
        if (last && Date.now() - last < 2 * 60 * 1000) { const tooSoon = new Error(srvMsg("srv.wasteJustUpdated")); tooSoon.tooSoon = true; throw tooSoon; }
    } catch (err) { if (err.tooSoon) throw err; }
    try { $app.store().set(key, Date.now()); } catch (err) { /* ignore */ }
    const r = reload(familyId);
    const out = forFamily(familyId, 0);
    out.changed = r.changed;
    return out;
}

// Admin error log (pinn-errorlog.js) - if the file is missing, it stays with the Docker log
function plog(kind, area, message, opts) {
    try { require(`${__hooks}/pinn-errorlog.js`)[kind](area, message, opts || {}); } catch (e) { /* log not available */ }
}

// Weekly: check all calendars with a link one after another
function runCron() {
    if (!findCol(COL)) return;
    let recs = [];
    try { recs = $app.findRecordsByFilter(COL, "id != ''", "", 500, 0); } catch (e) { return; }
    const limit = Date.now() - REFRESH_DAYS * 86400000;
    recs.forEach(rec => {
        const d = readData(rec);
        if (!d || d.source.kind !== "link" || Number(d.checked || 0) > limit) return;
        const fam = rec.getString("family");
        try {
            const r = reload(fam);
            console.log("[Waste] Family " + fam + " checked" + (r.changed ? " – new dates taken over." : " – unchanged."));
            plog("fixed", "waste", fam);
        } catch (err) {
            console.log("[Waste] Family " + fam + ": " + err.message);
            plog("error", "waste", "The waste calendar could not be reloaded: " + err.message, { family: fam });
        }
        pause(1500);
    });
}

// ---------------------------------------------------------------------------------------------
// Search with AI (Gemini + Google Search), result is checked by the server
// ---------------------------------------------------------------------------------------------
// Prompt in English (since 2.0.0), JSON field names English since stage E2b (the former German ones are still read).
// The note for the user comes in the app language (lang = English name, e.g. "German").
function suchPrompt(address, lang) {
    return [
        "Find the official waste collection calendar (bin collection dates) for this address in Germany:",
        "\"" + address + "\"",
        "",
        "Goal: a link where the collection dates can be downloaded directly as an iCal/ICS file",
        "(residual waste, organic waste, paper, yellow bag/recyclables etc.) – as exactly as possible for this street or district.",
        "",
        "How to proceed:",
        "1. Find out which waste disposal company is responsible for the place and which system it uses",
        "   (e.g. its own website, AbfallPlus/abfall.io, AbfallNavi/regioit, Awido, C-Trace, MyMüll, Abfall-App).",
        "2. Look for the ICS/iCal/webcal link (often labelled \"Kalender exportieren\", \"iCal\", \"In Kalender übernehmen\", \".ics\").",
        "   If the link depends on the street and you know the pattern of the address for sure, build it for this street.",
        "3. Also name the page(s) of the waste company where the calendar for the street can be fetched by hand.",
        "",
        "Important: only give links that you saw in the search results or whose structure you know for sure.",
        "Answer ONLY with a JSON object (no other text) in this format:",
        "{\"company\": \"name of the waste company\", \"ics\": [{\"url\": \"https://…\", \"description\": \"short, e.g. Abfuhrkalender 2026 Musterstraße\"}],",
        " \"pages\": [{\"url\": \"https://…\", \"title\": \"short\"}], \"note\": \"one sentence in " + (lang || "German") + " on how to get to the ICS file on the page\"}",
        "At most 6 ICS links and 4 pages. If there is nothing, empty lists.",
    ].join("\n");
}
// English name of the app language for the AI (pinn-ai.js), German if unknown
function aiLanguage(code) {
    try { const ai = require(`${__hooks}/pinn-ai.js`); return ai.languageName && code ? ai.languageName(ai.languageCode(code)) : "German"; }
    catch (e) { return "German"; }
}
function jsonFromText(text) {
    const t = String(text || "").replace(/```(?:json)?/gi, "").trim();
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
}
function geminiSearch(address, deadline, lang) {
    const key = readEnv("PINN_GEMINI_KEY");
    if (!key) throw new Error(srvMsg("srv.aiKeyMissing"));
    const own = readEnv("PINN_GEMINI_MODELL");
    const list = own ? [own].concat(MODELS.filter(m => m !== own)) : MODELS.slice();
    const payload = JSON.stringify({
        contents: [{ role: "user", parts: [{ text: suchPrompt(address, lang) }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.1 },
    });
    let lastError = "", quota = false, busy = false;
    for (let i = 0; i < list.length; i++) {
        const left = Math.floor((deadline - Date.now()) / 1000) - 25; // leave time for checking the links
        if (left < 15) break;
        let res;
        try {
            res = $http.send({
                url: API_BASE + encodeURIComponent(list[i]) + ":generateContent",
                method: "POST", timeout: Math.min(70, left),
                headers: { "Content-Type": "application/json", "x-goog-api-key": key },
                body: payload,
            });
        } catch (err) { lastError = err.message; continue; }
        const body = parseJsonRes(res);
        if (res.statusCode === 404) { lastError = "model " + list[i] + " not found"; continue; }
        if (res.statusCode === 429) { quota = true; lastError = "quota used up"; continue; }
        if (res.statusCode >= 500) { busy = true; lastError = "Google error " + res.statusCode; pause(1500); continue; }
        if (res.statusCode === 400 && /API key not valid|API_KEY_INVALID/i.test(bodyText(res))) throw new Error(srvMsg("srv.aiBadKey"));
        if (res.statusCode === 400) { lastError = (body.error && body.error.message) || "Status 400"; continue; }
        if (res.statusCode !== 200) { lastError = "Status " + res.statusCode; continue; }
        const cand = body.candidates && body.candidates[0];
        const text = cand && cand.content && Array.isArray(cand.content.parts)
            ? cand.content.parts.filter(p => p && typeof p.text === "string" && !p.thought).map(p => p.text).join("") : "";
        const sources = [];
        try {
            const gm = cand.groundingMetadata || {};
            (gm.groundingChunks || []).forEach(c => { if (c && c.web && c.web.uri) sources.push({ url: c.web.uri, title: cleanText(c.web.title, 100) }); });
        } catch (err) { /* without sources */ }
        const obj = jsonFromText(text) || {};
        obj.__sources = sources;
        obj.__model = list[i];
        return obj;
    }
    if (quota) throw new Error(srvMsg("srv.wasteQuota"));
    if (busy) throw new Error(srvMsg("srv.wasteBusy"));
    throw new Error(srvMsg("srv.wasteAiFailed", { error: lastError || "no answer" }));
}

// Load the disposal company's page and search it for ICS/webcal links
function icsLinksOnPage(url, deadline) {
    const left = Math.floor((deadline - Date.now()) / 1000);
    if (left < 8) return { links: [], base: "" };
    let res;
    try {
        res = require(`${__hooks}/pinn-safefetch.js`).fetch(url, { timeout: Math.min(10, left - 2), maxBytes: 4 * 1024 * 1024,
            headers: { "User-Agent": UA_BROWSER, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "Accept-Language": "de-DE,de;q=0.9" } });
    } catch (err) { return { links: [], base: "" }; }
    if (res.statusCode < 200 || res.statusCode >= 300) return { links: [], base: "" };
    const html = String(bodyText(res) || "").slice(0, 2 * 1024 * 1024);
    // Calendar file instead of a page?
    if (/BEGIN:VCALENDAR/i.test(html.slice(0, 2000))) return { links: [url], base: url, isIcs: true };
    let base = url;
    const canon = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)
        || html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
    if (canon && /^https?:\/\//i.test(canon[1])) base = canon[1];
    const links = [];
    const re = /(?:href|data-href|data-url|value)\s*=\s*["']([^"']+)["']|(webcals?:\/\/[^\s"'<>]+)/gi;
    let m;
    while ((m = re.exec(html)) && links.length < 12) {
        const raw = m[1] || m[2] || "";
        if (!/\.ics(\b|$|\?)|webcal|ical|icalendar|format=ics|\/ics(\/|\?|$)|type=ics|export=ics/i.test(raw)) continue;
        const abs = absoluteUrl(base, raw);
        if (abs && links.indexOf(abs) < 0) links.push(abs);
    }
    return { links: links, base: base };
}

function search(e, body) {
    const familyId = requireAdmin(e);
    if (!aiActive()) throw new Error(srvMsg("srv.wasteAiOff"));
    const b = bodyOf(body);
    let address = cleanText(b.address, 200);
    if (!address) {
        const parts = [cleanText(b.street, 120), [cleanText(b.postcode, 12), cleanText(b.city, 80)].filter(Boolean).join(" ")].filter(Boolean);
        address = parts.join(", ");
    }
    if (!address && b.home) {
        try {
            const z = require(`${__hooks}/pinn-residence.js`).get(familyId);
            if (z) address = [z.title, [z.postcode, z.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
        } catch (err) { address = ""; }
    }
    if (address.length < 3 || !/[a-zäöüß]{2}|\d{5}/i.test(address)) throw new Error(srvMsg("srv.wasteNeedAddr"));
    // not several times at once / too often
    const lockKey = "pinnWasteSearch:" + familyId;
    try {
        const last = $app.store().get(lockKey);
        if (last && Date.now() - last < 20000) { const busyErr = new Error(srvMsg("srv.wasteSearchRunning")); busyErr.running = true; throw busyErr; }
    } catch (err) { if (err.running) throw err; }
    try { $app.store().set(lockKey, Date.now()); } catch (err) { /* ignore */ }

    const started = Date.now();
    const deadline = started + SEARCH_BUDGET_MS;
    const ai = geminiSearch(address, deadline, aiLanguage(b.language));
    const wasteCompany = cleanText(ai.company || ai.entsorger, 100);

    // Candidates: ICS links from the AI, then links from the found pages
    const candidates = [];
    const description = {};
    const addK = (u, busy) => {
        const n = normalizeUrl(u);
        if (!n || candidates.indexOf(n) >= 0 || candidates.length >= MAX_CANDIDATES) return;
        candidates.push(n);
        if (busy) description[n] = cleanText(busy, 120);
    };
    (Array.isArray(ai.ics) ? ai.ics : []).forEach(x => addK(x && (x.url || x), x && (x.description || x.beschreibung)));

    const pages = [];
    const addS = (u, title) => {
        const n = normalizeUrl(u);
        if (!n || pages.some(s => s.url === n) || pages.length >= 8) return;
        pages.push({ url: n, title: cleanText(title, 100) || hostOf(n).replace(/^www\./, "") });
    };
    const aiPages = Array.isArray(ai.pages) ? ai.pages : (Array.isArray(ai.seiten) ? ai.seiten : []);
    aiPages.forEach(x => addS(x && (x.url || x), x && (x.title || x.titel)));
    const sources = Array.isArray(ai.__sources) ? ai.__sources : [];

    // Search pages for ICS links (AI pages first, then Google's search sources)
    const toScan = pages.map(s => s.url).concat(sources.map(q => q.url)).slice(0, MAX_PAGES + 3);
    let scanned = 0;
    for (let i = 0; i < toScan.length && scanned < MAX_PAGES && candidates.length < MAX_CANDIDATES; i++) {
        if (Date.now() > deadline - 30000) break;
        const r = icsLinksOnPage(toScan[i], deadline);
        scanned++;
        r.links.forEach(l => addK(l, ""));
        // Remember search sources (redirect addresses from Google) as the real page
        if (i >= pages.length && r.base && r.base !== toScan[i]) {
            const q = sources[i - pages.length];
            addS(r.base, q && q.title);
        }
    }

    // Download and check every candidate
    const hits = [];
    const same = {};
    for (let i = 0; i < candidates.length; i++) {
        const left = Math.floor((deadline - Date.now()) / 1000);
        if (left < 6) break;
        try {
            const g = loadIcs(candidates[i], Math.min(12, left - 2));
            const sig = JSON.stringify(g.events.slice(0, 30));
            if (same[sig]) continue; // the same dates under another link
            same[sig] = true;
            const z = summary(g.events);
            if (!z.count) continue;
            hits.push({
                url: g.url, provider: wasteCompany || hostOf(g.url).replace(/^www\./, ""),
                title: description[candidates[i]] || g.name || "Waste calendar",
                count: z.count, until: z.until, next: z.next, kinds: z.kinds,
            });
        } catch (err) { /* not a valid calendar */ }
    }
    // do not offer pure Google redirects as a page
    const pagesOut = pages.filter(s => !/vertexaisearch\.cloud\.google\.com|grounding-api-redirect/i.test(s.url)).slice(0, 5);
    console.log("[Waste] Search \"" + address + "\": " + hits.length + " calendars, " + pagesOut.length + " pages ("
        + Math.round((Date.now() - started) / 100) / 10 + " s, " + ai.__model + ").");
    return {
        address: address, company: wasteCompany,
        results: hits, pages: pagesOut,
        hint: cleanText(ai.note || ai.hinweis, 300),
    };
}

function status() {
    return { ai: aiActive() };
}

module.exports = {
    COL, ensureSchema, forFamily, forFormer, take, file, options, remove, update, runCron, search, status, parseIcs, eventsOn, nextDays,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    uebernehmen: module.exports.take,
    datei: module.exports.file,
    optionen: module.exports.options,
    entfernen: module.exports.remove,
    aktualisieren: module.exports.update,
    suche: module.exports.search,
    termineAm: module.exports.eventsOn,
    naechsteTage: module.exports.nextDays
});
