// pb_hooks/pinn-smarthome.js
// Not a *.pb.js -> NOT loaded automatically as a hook, only included via require().
//
// Smart home (Settings → Smart home or Household → house icon)
//
// Devices (smartDevices in the family data) belong to one system:
//   - "shortcut": Apple Shortcuts. The app starts them by button; at fixed times a shortcut
//     "pinn Automatik" (iOS automation) fetches the due actions:
//       GET /api/pinn/smart/automatic?token=...  -> { actions: [{ shortcut, input, action, device, task, kind }], waiting, ... }
//     The answer always carries the former keys as well (aktionen [{ kurzbefehl, eingabe, aktion, geraet, aufgabe, art }],
//     wartend …, smarthome.pb.js) – shortcuts set up before 2.0 keep working; the guide in the app names the English keys.
//   - "ha": Home Assistant. This server calls the services itself (REST API with a long-lived token) –
//     by button from any device (Android too) and automatically by schedule (every minute).
//     With a status entity (e.g. vacuum.roborock) the queue waits until the device is really done.
//
// Room cleaning (robot vacuum, e.g. Roborock): action.ha.kind = "segments"
//   { entity: vacuum.…, rooms: "task" | [segment IDs], roomMap: { "16": "Wohnzimmer" }, mode: "vac" | "vacmop" | "mop",
//     fan, water, waterEntity, mopMode, mopModeEntity, repeat }
//   Before the start pinn. sets suction power and water amount (vacuum: water off, mop: suction off) and then sends
//   app_segment_clean with the rooms. "Room of the task" looks up the room name of the household task in the robot map.
//
// Rules (roomSchedules / trashBins, field smart):
//   smart.start: [action IDs]  buttons at the task
//   smart.done:  action ID      "When ticked off" (Home Assistant: the server runs it; Apple: the app, else the automation)
//   smart.auto:  { action, time: "HH:MM", tickOff }  automatically on the due date from that time (until 2.0.0 the key was
//                "abhaken", still read)
//
// One after another instead of at once: actions of the SAME device run in a queue (time, then
// order of the rooms). A device is busy
//   - for the entered duration (action.minutes) or
//   - with Home Assistant and a status entity, as long as it reports e.g. "cleaning"/"returning"
//     (after the start at least 2 minutes, until the robot has set off).
// Actions started by button make the device busy as well; if it is busy, the Home Assistant
// action is queued and starts automatically as soon as the device is free.
//
// Data per family: collection "smarthome_zugaenge" (locked, only via smarthome.pb.js):
//   familie, token (automation link for Apple, empty = off),
//   ha    = { url, token, version, location }  (access to Home Assistant – never in the family data, never in the browser)
//   data  = { log: { "<task>:auto|done": ISO }, fetched, fetchCount,
//             busy: { "<device>": { until, since, action, status, pending { label, taskId, plantId, actionId, attempts }, ok,
//                     startState, finished, error } },
//             queue: [{ taskId, plantId, actionId, at, attempts }], plants: { "<plant>": "YYYY-MM-DD" }, vac, sensor, stop,
//             off: [{ entity, service, at, action }], waiting: [{ action, device, task, from, state }], haRun, haRunInfo, haErrors }
//   (until 2.0.0 with the former keys "ort", "abruf", "abrufAnzahl", "belegt" { "bis", "seit", "aktion" … }, "schlange"
//   [{ "versuche" }], "pflanzen", "aus", "wartend", "haLauf", "haLaufInfo", "haFehler" – readData/readHa still read them)
// Answers have English keys since stage E2b; smarthome.pb.js adds the former ones for former addresses and requests
// without "X-Pinn-Api: 2" (FORMER_KEYS for "location", which the key table maps to "city" elsewhere).
// The server calculates times itself on the clock of the family (since 1.150.3, pinn-time.js: time zone of a family admin;
// Europe/Berlin without a stored zone). The family is set at the start of each entry point (clockFamily).

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL = "smarthome_credentials";
// Former names of answer keys that the key table (pinn-apikeys.js) maps elsewhere – for former route addresses
const FORMER_KEYS = { location: "ort" };
const LOG_DAYS = 3;
const HA_STARTUP_MS = 2 * 60000;          // after the start: the device counts as busy for at least this long
const HA_MAX_BUSY_MS = 4 * 3600000;    // safety limit in case the status entity gets stuck
const HA_BUSY = ["cleaning", "returning", "paused", "on", "playing", "opening", "closing", "heat", "cool", "running", "mowing"];
const HA_DOMAINS = ["script", "scene", "automation", "button", "input_button", "vacuum", "lawn_mower", "light", "switch", "fan", "input_boolean", "cover", "media_player", "climate", "siren", "lock", "valve", "humidifier", "select", "sensor", "binary_sensor"];
// Robot vacuum: pinn. recognises the water amount ("mop intensity") and mop mode by the options of the select entity
const VAC_WATER_HINTS = ["low", "mild", "medium", "moderate", "high", "intense", "extreme", "max", "custom", "custom_water_flow"];
const VAC_MOPMODE_HINTS = ["standard", "deep", "deep_plus", "fast", "smart_mode"];
const VAC_WATER_DEFAULT = ["medium", "moderate", "standard", "low", "mild", "high"];
const VAC_FAN_DEFAULT = ["balanced", "standard", "medium", "turbo", "quiet"];
// Stored vocabulary (pinn-vocab.js): a former value (e.g. waste kind "papier", weekday "mo") -> the English one
function vocabValue(kind, v) { return require(`${__hooks}/pinn-vocab.js`).value(kind, v); }
function wasteId(id) { return vocabValue("wasteKind", id); }
const WASTE_TYPES = [
    { id: "general", icon: "\ud83d\uddd1\ufe0f", taskLabel: "Restmüll" },
    { id: "organic", icon: "\ud83c\udf42", taskLabel: "Biomüll" },
    { id: "paper", icon: "\ud83d\udce6", taskLabel: "Papiermüll" },
    { id: "recycling", icon: "\u267b\ufe0f", taskLabel: "Gelber Sack" },
    { id: "glass", icon: "\ud83c\udf7e", taskLabel: "Altglas" },
];

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function hasField(col, name) {
    try { return !!col.fields.getByName(name); } catch (e) { return false; }
}
function pad(n) { return (n < 10 ? "0" : "") + n; }
// Family whose clock berlin() uses; set at the start of processFamily / automatik / haExecute ("" = Europe/Berlin)
let clockFamily = "";
// Local date and time of the family from a point in time (name kept from the time before 1.150.3), without relying on the time zone of the container
function berlin(ms) {
    const Z = require(`${__hooks}/pinn-time.js`);
    const w = Z.wallOf(clockFamily ? Z.clockOfFamily(clockFamily) : Z.berlinClock(), ms);
    return { iso: w.iso, hm: pad(w.hour) + ":" + pad(w.min) };
}
function cleanTime(v) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || "").trim());
    if (!m) return "";
    const h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
    if (h > 23 || mi > 59) return "";
    return pad(h) + ":" + pad(mi);
}
function parseJson(res) {
    try { if (typeof res.raw === "string" && res.raw) return JSON.parse(res.raw); } catch (e) { /* continue */ }
    try { if (res.json !== undefined && res.json !== null) return res.json; } catch (e) { /* ignore */ }
    try { return JSON.parse(toString(res.body)); } catch (e) { /* ignore */ }
    return null;
}
function actionMinutes(action) {
    const m = parseInt(action && action.minutes, 10);
    return m > 0 && m <= 600 ? m : 0;
}
function deviceSystem(device) {
    return device && device.system === "ha" ? "ha" : "shortcut";
}

// ---------------------------------------------------------------------------------------------
// Collection "smarthome_zugaenge" (one record per family)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    let col = findCol(COL);
    if (!col) {
        try {
            $app.save(new Collection({
                type: "base",
                name: COL,
                fields: [
                    { name: "family", type: "text", max: 40, required: true },
                    { name: "token", type: "text", max: 80 },
                    { name: "ha", type: "text", max: 8000 },
                    { name: "data", type: "text", max: 200000 },
                    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ],
                indexes: [
                    "CREATE UNIQUE INDEX `idx_smarthome_family` ON `" + COL + "` (`family`)",
                    "CREATE INDEX `idx_smarthome_token` ON `" + COL + "` (`token`)",
                ],
                listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
            }));
            console.log("[Smart home] Collection \"" + COL + "\" created.");
        } catch (err) {
            console.log("[Smarthome] Could not create the collection: " + err.message);
        }
        return;
    }
    // Older version without the Home Assistant field: add it
    if (!hasField(col, "ha")) {
        try {
            const tmp = new Collection({ type: "base", name: "pinn_tmp_ha", fields: [{ name: "ha", type: "text", max: 8000 }] });
            col.fields.add(tmp.fields.getByName("ha"));
            $app.save(col);
            console.log("[Smarthome] Field \"ha\" added.");
        } catch (err) {
            console.log("[Smarthome] Field \"ha\" could not be created: " + err.message);
        }
    }
}
function loadRec(familyId) {
    if (!familyId || !findCol(COL)) return null;
    try { return $app.findFirstRecordByFilter(COL, "family = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
function loadOrCreateRec(familyId) {
    if (!familyId) throw new Error(srvMsg("srv.noFamily"));
    ensureSchema();
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("family", String(familyId));
        rec.set("token", "");
        rec.set("data", JSON.stringify({ log: {}, busy: {}, queue: [] }));
    }
    return rec;
}
function loadRecByToken(token) {
    const t = String(token || "").trim();
    if (t.length < 24 || !/^[A-Za-z0-9]+$/.test(t) || !findCol(COL)) return null;
    try { return $app.findFirstRecordByFilter(COL, "token = {:t}", { t: t }); } catch (e) { return null; }
}
// Stored with English keys since 2.0.0 (pinn-former.js, domain "smarthome"); readData also reads data with the former keys.
function readData(rec) {
    const F = require(`${__hooks}/pinn-former.js`);
    let d = null;
    try { d = F.toNew("smarthome", JSON.parse((rec && rec.getString("data")) || "{}")); } catch (e) { d = null; }
    if (!d || typeof d !== "object") d = {};
    if (!d.log || typeof d.log !== "object") d.log = {};
    if (!d.busy || typeof d.busy !== "object") d.busy = {};
    if (!Array.isArray(d.queue)) d.queue = [];
    if (!d.plants || typeof d.plants !== "object") d.plants = {};
    if (!d.vac || typeof d.vac !== "object") d.vac = {};
    if (!d.sensor || typeof d.sensor !== "object") d.sensor = {};
    if (!Array.isArray(d.off)) d.off = [];
    return d;
}
function writeData(rec, data) {
    rec.set("data", JSON.stringify(require(`${__hooks}/pinn-former.js`).toNew("smarthome", data)));
    $app.save(rec);
}
function readHa(rec) {
    const F = require(`${__hooks}/pinn-former.js`);
    try {
        const h = F.toNew("smarthomeHa", JSON.parse((rec && rec.getString("ha")) || "{}"));
        return h && h.url && h.token ? h : null;
    } catch (e) { return null; }
}
function pruneLog(data) {
    const limit = Date.now() - LOG_DAYS * 86400000;
    Object.keys(data.log).forEach(k => {
        const t = Date.parse(data.log[k]);
        if (!t || t < limit) delete data.log[k];
    });
    data.queue = data.queue.filter(q => q && q.at && Date.parse(q.at) > Date.now() - 12 * 3600000);
    // Plants started by pinn.: keep 30 days (the app takes the date over as "last watered/mowed")
    const old = berlin(Date.now() - 30 * 86400000).iso;
    Object.keys(data.plants || {}).forEach(k => { if (!(data.plants[k] > old)) delete data.plants[k]; });
    data.off = (data.off || []).filter(x => x && x.at && x.at > Date.now() - 6 * 3600000);
}
function newToken() {
    try { return $security.randomString(40); } catch (e) { /* continue */ }
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let s = "";
    for (let i = 0; i < 40; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
}

// ---------------------------------------------------------------------------------------------
// Family data (only the smart home part, cached until the next change)
// Since 1.109 rooms, rules and devices live in the area "haushalt" (pinn-areas.js): it is put on top of
// familien_daten (only that area). Since 1.122.0 the plants come from the funds (pinn-kassen.plantsOfFamily);
// the old finance block of familien_daten is only a fallback for families that have not moved yet. The cache
// stamp contains the area stamp (pinn-benutzer.familyDataStamp) and the stamp of the funds.
// ---------------------------------------------------------------------------------------------
function familyStamp(familyId) {
    try { return String(require(`${__hooks}/pinn-users.js`).familyDataStamp(familyId) || ""); } catch (e) { return ""; }
}
function fundsStamp(familyId) {
    try { return String(require(`${__hooks}/pinn-funds.js`).dataStamp(familyId) || ""); } catch (e) { return ""; }
}
function familyData(familyId) {
    const key = "pinnSmartData:" + familyId;
    const stamp = familyStamp(familyId) + "|" + fundsStamp(familyId);
    try {
        const c = $app.store().get(key);
        if (c && stamp && c.stamp === stamp) return c.data;
    } catch (e) { /* continue */ }
    let full = {};
    try {
        const rec = $app.findFirstRecordByFilter("family_data", "family = {:f}", { f: String(familyId) });
        full = require(`${__hooks}/calendar-sync.js`).parseRecordData(rec.get("data")) || {};
    } catch (e) { full = {}; }
    try { require(`${__hooks}/pinn-areas.js`).overlay(familyId, full, ["household"]); } catch (e) { /* no areas yet */ }
    let plants = [];
    try { plants = require(`${__hooks}/pinn-funds.js`).plantsOfFamily(familyId); } catch (e) { plants = []; }
    if (!plants.length && full.finance && Array.isArray(full.finance.homePlants)) plants = full.finance.homePlants.filter(p => p && p.id && p.smart);
    const data = {
        rooms: Array.isArray(full.rooms) ? full.rooms : [],
        cleaningCategories: Array.isArray(full.cleaningCategories) ? full.cleaningCategories : [],
        roomSchedules: Array.isArray(full.roomSchedules) ? full.roomSchedules : [],
        trashBins: Array.isArray(full.trashBins) ? full.trashBins : [],
        smartDevices: Array.isArray(full.smartDevices) ? full.smartDevices : [],
        // Home → garden & plants (1.62): watering / mowing with a smart action
        plants: plants,
    };
    try { $app.store().set(key, { stamp: stamp, data: data }); } catch (e) { /* ignore */ }
    return data;
}
// Rules with the titles of their tasks (pinn-textcore.js taskTitle: English since 2.0.0, the German title of tasks
// created before is recognised as well – titles: every spelling, title: the current one)
function ruleTitles(data) {
    const T = require(`${__hooks}/pinn-textcore.js`).taskTitle;
    const rooms = data.rooms;
    const roomOf = id => rooms.find(r => r && r.id === id) || null;
    const out = [];
    data.roomSchedules.forEach(s => {
        if (!s || !s.smart) return;
        const room = roomOf(s.roomId);
        const cat = data.cleaningCategories.find(c => c && c.id === s.category);
        const titles = T.cleaningBoth(cat ? cat.label : "", room ? room.name : "");
        out.push({ title: titles[0], titles: titles, rule: s, room: room, order: (room ? rooms.indexOf(room) : 999) * 1000 + out.length });
    });
    data.trashBins.forEach(b => {
        if (!b || !b.smart) return;
        const room = roomOf(b.roomId);
        const wt = WASTE_TYPES.find(w => w.id === wasteId(b.wasteType));
        const titles = T.wasteBoth(wt ? wt.icon : "\ud83d\uddd1\ufe0f", wt ? wt.id : "", room ? room.name : "");
        out.push({ title: titles[0], titles: titles, rule: b, room: room, order: (room ? rooms.indexOf(room) : 999) * 1000 + out.length });
    });
    return out;
}
function actionById(data, id) {
    if (!id) return null;
    for (const d of data.smartDevices) {
        const a = (d && Array.isArray(d.actions) ? d.actions : []).find(x => x && x.id === id);
        if (a) return { device: d, action: a };
    }
    return null;
}
function listTasks(familyId) {
    try { return require(`${__hooks}/pinn-tasks.js`).listAll(familyId) || []; } catch (e) { return []; }
}
function setTaskDone(familyId, task) {
    try {
        require(`${__hooks}/pinn-tasks.js`).setDone(familyId, task.id, true, "");
        task.done = true;
        task.doneAt = new Date().toISOString();
    } catch (err) {
        console.log("[Smarthome] Ticking off failed: " + err.message);
    }
}
function canRun(hit) {
    if (!hit) return false;
    if (deviceSystem(hit.device) === "ha") return !!(hit.action.ha && hit.action.ha.entity && hit.action.ha.service);
    return !!hit.action.shortcut;
}

// ---------------------------------------------------------------------------------------------
// Home Assistant
// ---------------------------------------------------------------------------------------------
// Take the address as typed into the browser: "192.168.178.10", "192.168.178.10:8123",
// "http://…" or a copied page (the path is ignored). Without http(s):// or without a port the
// server tries the usual variants (port 8123, port 80, https).
function haCandidates(v) {
    const raw = String(v || "").trim().replace(/\s+/g, "");
    const m = /^(?:(https?):\/\/)?([^\/?#]+)/i.exec(raw);
    if (!m || !m[2]) throw new Error(srvMsg("srv.haEnterAddress"));
    const scheme = m[1] ? m[1].toLowerCase() : "";
    const host = m[2];
    if (/\.local(:\d+)?$/i.test(host)) {
        throw new Error(srvMsg("srv.haLocalName", { host: host }));
    }
    const hasPort = /:\d+$/.test(host) && !/^\[.*\]$/.test(host);
    const out = [];
    const add = u => { if (out.indexOf(u) < 0) out.push(u); };
    if (scheme) {
        add(scheme + "://" + host);
        if (!hasPort && scheme === "http") add("http://" + host + ":8123");
    } else if (hasPort) {
        add("http://" + host);
        add("https://" + host);
    } else {
        add("http://" + host + ":8123");
        add("http://" + host);
        add("https://" + host);
        add("https://" + host + ":8123");
    }
    return out;
}
// Take the token as pasted - also with "Bearer " or "Authorization: Bearer " in front
// and with line breaks. pinn. adds "Bearer " itself when sending.
function cleanHaToken(v) {
    return String(v || "").trim()
        .replace(/^authorization\s*:\s*/i, "")
        .replace(/^bearer\s+/i, "")
        .replace(/^["']|["']$/g, "")
        .replace(/\s+/g, "");
}
// Check one address: { ok } | { rejected } (Home Assistant found, wrong token) | { missing, reason }
function haProbe(url, token) {
    let res;
    try {
        res = $http.send({
            url: url + "/api/", method: "GET", timeout: 6,
            headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
        });
    } catch (err) {
        return { missing: true, reason: "not reachable" };
    }
    const body = parseJson(res);
    if (res.statusCode === 200 && body && body.message) return { ok: true };
    if (res.statusCode === 401 || res.statusCode === 403) return { rejected: true };
    return { missing: true, reason: "Status " + res.statusCode };
}
function haRequest(ha, method, path, body) {
    let res;
    try {
        res = $http.send({
            url: ha.url + path, method: method, timeout: 12,
            headers: { "Authorization": "Bearer " + cleanHaToken(ha.token), "Content-Type": "application/json" },
            body: body === undefined ? "" : JSON.stringify(body),
        });
    } catch (err) {
        throw new Error(srvMsg("srv.haUnreachable", { url: ha.url }));
    }
    if (res.statusCode === 401 || res.statusCode === 403) throw new Error(srvMsg("srv.haDenied"));
    if (res.statusCode === 404) throw new Error(srvMsg("srv.haNotFound", { path: path }));
    if (res.statusCode === 400) {
        const b = parseJson(res);
        throw new Error(srvMsg("srv.haBadRequest", { error: (b && b.message) || srvMsg("srv.haInvalidRequest") }));
    }
    if (res.statusCode < 200 || res.statusCode >= 300) throw new Error(srvMsg("srv.haStatus", { status: res.statusCode }));
    return parseJson(res);
}
function haCall(ha, entity, service, data) {
    const svc = String(service || "").trim();
    const ent = String(entity || "").trim();
    let domain, name;
    if (svc.indexOf(".") > 0) { domain = svc.split(".")[0]; name = svc.split(".").slice(1).join("."); }
    else { domain = ent.split(".")[0]; name = svc; }
    if (!/^[a-z0-9_]+$/.test(domain || "") || !/^[a-z0-9_]+$/.test(name || "")) throw new Error(srvMsg("srv.haBadService", { service: svc }));
    const body = Object.assign({}, data && typeof data === "object" && !Array.isArray(data) ? data : {});
    if (ent) body.entity_id = ent;
    haRequest(ha, "POST", "/api/services/" + domain + "/" + name, body);
}
function haState(ha, entity) {
    const s = haRequest(ha, "GET", "/api/states/" + encodeURIComponent(entity));
    return s && s.state ? String(s.state) : "";
}
function haStateFull(ha, entity) {
    const s = haRequest(ha, "GET", "/api/states/" + encodeURIComponent(entity));
    return s && typeof s === "object" ? s : {};
}
// Switch-off service after a duration (watering: close the valve, turn the switch off again)
function offServiceFor(service) {
    const svc = String(service || "");
    if (svc === "valve.open_valve") return "valve.close_valve";
    const m = /^(switch|light|fan|input_boolean|humidifier|siren)\.turn_on$/.exec(svc);
    return m ? m[1] + ".turn_off" : "";
}
function scheduleOff(store, hit, now) {
    const a = hit.action.ha || {};
    const min = actionMinutes(hit.action);
    const off = offServiceFor(a.service);
    if (!a.offAfter || !min || !off || !a.entity) return;
    store.off = (store.off || []).filter(x => !(x.entity === a.entity && x.service === off));
    store.off.push({ entity: String(a.entity), service: off, at: now + min * 60000, action: String(hit.action.label || "") });
}
function runScheduledOff(store, ha, now, error) {
    const due = (store.off || []).filter(x => x.at <= now);
    if (!due.length) return;
    store.off = store.off.filter(x => x.at > now);
    due.forEach(x => {
        try { haCall(ha, x.entity, x.service, {}); }
        catch (err) { error.push(srvMsg("srv.haOffFailed", { name: x.action || x.entity, error: err.message })); }
    });
}
function runHaAction(ha, hit, inputText) {
    const a = hit.action.ha || {};
    if (a.kind === "segments") { runVacuumSegments(ha, a, inputText); return; }
    let data = a.data;
    if (typeof data === "string") { try { data = data.trim() ? JSON.parse(data) : {}; } catch (e) { throw new Error(srvMsg("srv.haBadJson")); } }
    // Room name as a variable for scripts: {{ raum }} in Home Assistant
    if (a.service === "script.turn_on" || /^script\./.test(a.service || "")) {
        data = Object.assign({}, data || {});
        if (a.service === "script.turn_on") data.variables = Object.assign({ raum: inputText || "" }, data.variables || {});
    }
    haCall(ha, a.entity, a.service, data);
}

// ---------------------------------------------------------------------------------------------
// Robot vacuum: rooms from the map, suction power / water amount and room cleaning
// ---------------------------------------------------------------------------------------------
function haStates(ha) {
    const list = haRequest(ha, "GET", "/api/states") || [];
    return Array.isArray(list) ? list : [];
}
// All entities of the same device (via the template API of Home Assistant), else the same name prefix
function deviceEntityIds(ha, vac, states) {
    try {
        const ids = haRequest(ha, "POST", "/api/template", { template: "{{ device_entities(device_id('" + vac + "')) | tojson }}" });
        if (Array.isArray(ids) && ids.length) return ids.map(String);
    } catch (e) { /* continue with the name prefix */ }
    const obj = vac.split(".")[1] || "";
    return states.map(s => String(s.entity_id || "")).filter(id => id === vac || (id.split(".")[1] || "").indexOf(obj + "_") === 0);
}
function selectInfo(s) {
    const attrs = (s && s.attributes) || {};
    return {
        id: String(s.entity_id), name: String(attrs.friendly_name || s.entity_id), state: String(s.state || ""),
        options: Array.isArray(attrs.options) ? attrs.options.map(String) : [],
    };
}
function isWaterSelect(sel) {
    return sel.options.indexOf("off") >= 0 && sel.options.some(o => VAC_WATER_HINTS.indexOf(o) >= 0);
}
function isMopModeSelect(sel) {
    return sel.options.indexOf("off") < 0 && sel.options.filter(o => VAC_MOPMODE_HINTS.indexOf(o) >= 0).length >= 2;
}
// Rooms from the robot map (Roborock integration: service roborock.get_maps with response)
function haRooms(ha, vac) {
    const r = haRequest(ha, "POST", "/api/services/roborock/get_maps?return_response", { entity_id: vac });
    const resp = (r && r.service_response) || r || {};
    const forVac = resp[vac] || resp[Object.keys(resp)[0]] || {};
    const maps = Array.isArray(forVac.maps) ? forVac.maps : (Array.isArray(forVac) ? forVac : []);
    const out = [];
    maps.forEach(m => {
        const mapName = String((m && m.name) || "");
        const rooms = m && m.rooms;
        if (Array.isArray(rooms)) {
            rooms.forEach(x => {
                const id = parseInt(x && (x.id !== undefined ? x.id : x.segment_id), 10);
                if (id > 0) out.push({ id: id, name: String((x && x.name) || ("Raum " + id)), map: mapName });
            });
        } else if (rooms && typeof rooms === "object") {
            Object.keys(rooms).forEach(k => {
                const id = parseInt(k, 10);
                const v = rooms[k];
                if (id > 0) out.push({ id: id, name: String((v && typeof v === "object" ? v.name : v) || ("Raum " + id)), map: mapName });
            });
        }
    });
    return out;
}
function normRoom(v) {
    return String(v || "").toLowerCase()
        .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
        .replace(/[^a-z0-9]/g, "");
}
// Find the room name of the task among the rooms of the map (exact, else contained)
function matchRoom(list, roomName) {
    const n = normRoom(roomName);
    if (!n) return [];
    let hit = list.filter(r => normRoom(r.name) === n);
    if (!hit.length) hit = list.filter(r => { const x = normRoom(r.name); return x && (x.indexOf(n) >= 0 || n.indexOf(x) >= 0); });
    return hit.map(r => r.id);
}
function runVacuumSegments(ha, a, roomName) {
    const vac = String(a.entity || "").trim();
    if (!/^vacuum\.[a-z0-9_]+$/.test(vac)) throw new Error(srvMsg("srv.vacChooseForDevice"));
    let segs = [];
    if (Array.isArray(a.rooms) && a.rooms.length) {
        segs = a.rooms.map(x => parseInt(x, 10)).filter(x => x > 0);
    } else {
        if (!roomName) throw new Error(srvMsg("srv.vacNoRoom"));
        const map = a.roomMap && typeof a.roomMap === "object" ? a.roomMap : {};
        let list = Object.keys(map).map(k => ({ id: parseInt(k, 10), name: String(map[k]) })).filter(r => r.id > 0);
        segs = matchRoom(list, roomName);
        if (!segs.length) {
            try { list = haRooms(ha, vac); } catch (e) { /* keep the stored list */ }
            segs = matchRoom(list, roomName);
        }
        if (!segs.length) {
            throw new Error(list.length ? srvMsg("srv.vacRoomMissingList", { room: roomName, list: list.map(r => r.name).join(", ") })
                : srvMsg("srv.vacRoomMissing", { room: roomName }));
        }
    }
    if (!segs.length) throw new Error(srvMsg("srv.vacNoRooms"));
    const mode = a.mode === "mop" || a.mode === "vac" ? a.mode : "vacmop";
    const repeat = Math.min(3, Math.max(1, parseInt(a.repeat, 10) || 1));

    // Set suction power and water amount to match the mode
    let states = [];
    try { states = haStates(ha); } catch (e) { states = []; }
    const stateOf = id => states.find(s => s && s.entity_id === id) || null;
    const vs = stateOf(vac);
    const fanList = vs && vs.attributes && Array.isArray(vs.attributes.fan_speed_list) ? vs.attributes.fan_speed_list.map(String) : [];
    const fanNow = vs && vs.attributes ? String(vs.attributes.fan_speed || "") : "";
    let waterId = String(a.waterEntity || "");
    let mopModeId = String(a.mopModeEntity || "");
    if (!waterId && states.length) {
        const ids = deviceEntityIds(ha, vac, states);
        const sel = states.filter(s => ids.indexOf(String(s.entity_id)) >= 0 && /^select\./.test(String(s.entity_id))).map(selectInfo);
        const w = sel.find(isWaterSelect);
        if (w) waterId = w.id;
        if (!mopModeId) { const m = sel.find(isMopModeSelect); if (m) mopModeId = m.id; }
    }
    const water = waterId && stateOf(waterId) ? selectInfo(stateOf(waterId)) : null;

    const pickFirst = (list, prefs, not) => prefs.find(p => list.indexOf(p) >= 0) || list.find(o => o !== not) || "";
    if (mode === "vac") {
        if (water && water.options.indexOf("off") >= 0) {
            if (water.state !== "off") haCall(ha, water.id, "select.select_option", { option: "off" });
        } else if (waterId) {
            throw new Error(srvMsg("srv.vacNoWaterOff"));
        }
        let fan = a.fan && fanList.indexOf(a.fan) >= 0 ? a.fan : "";
        if (!fan && fanNow === "off") fan = pickFirst(fanList, VAC_FAN_DEFAULT, "off");
        if (fan && fan !== "off" && fan !== fanNow) haCall(ha, vac, "vacuum.set_fan_speed", { fan_speed: fan });
    } else {
        if (water) {
            let w = a.water && water.options.indexOf(a.water) >= 0 ? a.water : "";
            if (!w && water.state === "off") w = pickFirst(water.options, VAC_WATER_DEFAULT, "off");
            if (w && w !== water.state) haCall(ha, water.id, "select.select_option", { option: w });
        }
        if (mode === "mop") {
            if (fanList.indexOf("off") >= 0) { if (fanNow !== "off") haCall(ha, vac, "vacuum.set_fan_speed", { fan_speed: "off" }); }
            else throw new Error(srvMsg("srv.vacNoSuctionOff"));
        } else {
            let fan = a.fan && fanList.indexOf(a.fan) >= 0 && a.fan !== "off" ? a.fan : "";
            if (!fan && fanNow === "off") fan = pickFirst(fanList, VAC_FAN_DEFAULT, "off");
            if (fan && fan !== fanNow) haCall(ha, vac, "vacuum.set_fan_speed", { fan_speed: fan });
        }
        if (a.mopMode && mopModeId && stateOf(mopModeId)) {
            const mm = selectInfo(stateOf(mopModeId));
            if (mm.options.indexOf(a.mopMode) >= 0 && mm.state !== a.mopMode) haCall(ha, mm.id, "select.select_option", { option: a.mopMode });
        }
    }
    haCall(ha, vac, "vacuum.send_command", { command: "app_segment_clean", params: [{ segments: segs, repeat: repeat }] });
}
// For the device popup: rooms, suction levels, water amount, mop mode and sensors of the robot vacuum
function haVacuum(familyId, body) {
    const ha = haOf(familyId);
    const vac = String(body.entity || "").trim();
    if (!/^vacuum\.[a-z0-9_]+$/.test(vac)) throw new Error(srvMsg("srv.vacChoose"));
    const states = haStates(ha);
    const vs = states.find(s => s && s.entity_id === vac);
    if (!vs) throw new Error(srvMsg("srv.vacNotFound", { entity: vac }));
    const attrs = vs.attributes || {};
    const ids = deviceEntityIds(ha, vac, states);
    const own = states.filter(s => ids.indexOf(String(s.entity_id)) >= 0);
    const selects = own.filter(s => /^select\./.test(String(s.entity_id))).map(selectInfo);
    const water = selects.find(isWaterSelect) || null;
    const mopMode = selects.find(isMopModeSelect) || null;
    let rooms = [], roomsError = "";
    try { rooms = haRooms(ha, vac); } catch (e) { roomsError = e.message; }
    if (!rooms.length && !roomsError) roomsError = srvMsg("srv.vacMapNoRooms");
    const sensors = own.filter(s => /^(sensor|binary_sensor)\./.test(String(s.entity_id))).slice(0, 60).map(s => ({
        id: String(s.entity_id), name: String((s.attributes && s.attributes.friendly_name) || s.entity_id),
        state: String(s.state || ""), unit: String((s.attributes && s.attributes.unit_of_measurement) || ""),
    }));
    return {
        entity: vac, name: String(attrs.friendly_name || vac), state: String(vs.state || ""),
        battery: attrs.battery_level !== undefined ? attrs.battery_level : null,
        fanSpeeds: Array.isArray(attrs.fan_speed_list) ? attrs.fan_speed_list.map(String) : [], fan: String(attrs.fan_speed || ""),
        water: water, mopMode: mopMode, rooms: rooms, roomsError: roomsError, sensors: sensors,
    };
}

// ---------------------------------------------------------------------------------------------
// Robot vacuums and lawn mowers: live state from Home Assistant (1.62)
// The vacuum entity alone says "docked" while the station washes the mop, empties the bin or dries –
// and also during a wash in the middle of a job. The status sensor of the Roborock integration
// (sensor.<robot>_status) tells these phases apart, so a queued job starts right when the running one
// ends (while the robot is still on its way back) instead of being sent to a busy station and lost.
// ---------------------------------------------------------------------------------------------
const VAC_RUN = ["starting", "cleaning", "segment_cleaning", "zoned_cleaning", "spot_cleaning", "going_to_target", "remote_control_active",
    "manual_mode", "mapping", "room_mopping", "room_clean_mopping", "clean_mop_cleaning", "clean_mop_mopping", "room_clean_mopping_cleaning",
    "paused", "patrol", "egg_attack"];
const VAC_MID = ["going_to_wash_the_mop"];
const VAC_END = ["returning_home", "docking", "emptying_the_bin", "charging", "charging_complete", "idle", "air_drying_stopping",
    "charger_disconnected", "back_to_dock_washing_duster", "drying"];
const MOWER_BUSY = ["mowing", "paused"];
// Error states (vacuum entity "error" or the Roborock status sensor): the robot stopped, e.g. a room could not
// be reached because a door was closed. The job is then given up – never repeated – and reported.
const VAC_ERROR = ["error", "in_error", "charging_problem"];
// Idle at the dock: only in these states a job that never started may be sent again
const VAC_IDLE = ["charging", "charging_complete", "idle", "docked", "charger_disconnected"];
// Station work: a job sent during one of these may simply have been ignored - only then pinn. sends it again
const VAC_STATION = ["washing_the_mop", "going_to_wash_the_mop", "emptying_the_bin", "air_drying", "air_drying_stopping", "returning_home", "returning", "docking"];

// Give a robot job up for today: report it once, drop the jobs still waiting for this device and start nothing
// else on it today (a closed door or a blocked path does not open by itself). A start with the button lifts it.
// key: message of pinn-messages.js with {device} and {action}
function giveUp(store, device, now, key, action) {
    store.haErrors = { at: new Date(now).toISOString(), text: srvMsg(key, { device: device.name || "", action: action || "" }) };
    if (!store.stop || typeof store.stop !== "object") store.stop = {};
    store.stop[device.id] = berlin(now).iso;
    delete store.busy[device.id];
}
function stoppedToday(store, deviceId, now) {
    return !!(store.stop && store.stop[deviceId] && store.stop[deviceId] === berlin(now).iso);
}
function liveDomain(device) {
    const d = String((device && device.statusEntity) || "").split(".")[0];
    return d === "vacuum" || d === "lawn_mower" ? d : "";
}
// Find the detailed status sensor of a robot vacuum once a day (cheap guess first, then the device's entities)
function vacStatusSensor(ha, store, vac, now) {
    const c = store.sensor[vac];
    if (c && c.at && now - c.at < 86400000) return c.id || "";
    let id = "";
    const isCode = v => /^[a-z][a-z0-9_]*$/.test(String(v || "")) && v !== "unknown" && v !== "unavailable";
    const guess = "sensor." + (vac.split(".")[1] || "") + "_status";
    try { if (isCode(haState(ha, guess))) id = guess; } catch (e) { id = ""; }
    if (!id) {
        try {
            const ids = haRequest(ha, "POST", "/api/template", { template: "{{ device_entities(device_id('" + vac + "')) | tojson }}" });
            const cand = (Array.isArray(ids) ? ids.map(String) : []).filter(x => /^sensor\..*_status$/.test(x));
            for (const x of cand) { try { if (isCode(haState(ha, x))) { id = x; break; } } catch (e) { /* next one */ } }
        } catch (e) { /* no template API - vacuum state only */ }
    }
    store.sensor[vac] = { id: id, at: now };
    return id;
}
// { busy, end, state } – end = the job is over (returning, docking, station work), the next one may start
function liveState(ha, store, device, now) {
    const ent = String(device.statusEntity || "");
    const dom = liveDomain(device);
    const mem = store.vac[device.id] || (store.vac[device.id] = {});
    let state = "";
    try { state = haState(ha, ent); } catch (e) { return { busy: false, end: false, state: "", error: e.message }; }
    if (dom === "lawn_mower") {
        if (state === "error") { mem.err = true; return { busy: true, end: false, state: state, error: true }; }
        mem.err = false;
        // Returning to the dock counts as "done": the next mowing job may start right away
        return { busy: MOWER_BUSY.indexOf(state) >= 0, end: state === "returning", state: state };
    }
    let detail = "";
    const sid = vacStatusSensor(ha, store, ent, now);
    if (sid) { try { detail = haState(ha, sid); } catch (e) { detail = ""; } }
    // Error: the robot waits for help. Further jobs wait until it is back at the dock (no new start while it is
    // still standing somewhere in the flat or on its way back after the error).
    if (state === "error" || VAC_ERROR.indexOf(detail) >= 0) {
        mem.err = true; mem.job = false; mem.end = false;
        return { busy: true, end: false, state: detail || state, error: true };
    }
    if (mem.err) {
        if (state === "docked" || detail === "charging" || detail === "charging_complete") mem.err = false;
        else return { busy: true, end: false, state: detail || state, afterError: true };
    }
    if (detail && detail !== "unknown" && detail !== "unavailable") {
        if (VAC_RUN.indexOf(detail) >= 0 || VAC_MID.indexOf(detail) >= 0) { mem.job = true; mem.end = false; return { busy: true, end: false, state: detail }; }
        if (detail === "washing_the_mop") return mem.end ? { busy: false, end: true, state: detail } : { busy: true, end: false, state: detail };
        if (VAC_END.indexOf(detail) >= 0) { mem.end = true; mem.job = false; return { busy: false, end: true, state: detail }; }
        return { busy: false, end: false, state: detail };
    }
    // Without the status sensor: "returning" only ends a job for sure when nothing was mopped
    if (state === "cleaning" || state === "paused") { mem.job = true; mem.end = false; return { busy: true, end: false, state: state }; }
    if (state === "returning") return mem.mode === "vac" ? { busy: false, end: true, state: state } : { busy: true, end: false, state: state };
    mem.end = true;
    return { busy: false, end: false, state: state };
}

// Is the device busy right now? (duration, status entity, or live state of a robot)
function deviceBusy(store, device, ha, now) {
    const b = store.busy[device.id];
    const live = ha && deviceSystem(device) === "ha" && liveDomain(device) ? liveState(ha, store, device, now) : null;
    // The robot took the job: it drives, cleans or is already working on it at the station (washing the mop
    // before mopping). Before 1.103 only driving/cleaning counted – a long mop wash then looked like
    // "not accepted" and the job ran a second time later (the last room was mopped again).
    // liveState counts a mop wash as busy only within a job, not the wash after the previous one.
    if (live && b && !b.ok && !live.error && !live.afterError && (live.busy || VAC_RUN.indexOf(live.state) >= 0)) b.ok = true;
    // Error during a job started by pinn. (e.g. door closed): give the job up, report it once, never repeat it
    if (live && live.error && b && !b.error) {
        giveUp(store, device, now, "srv.vacErrorAbort", b.action);
        return { until: 0, action: b.action || "", state: live.state, error: true };
    }
    // It started but turned back within 3 minutes (no room is cleaned that fast, the way was blocked):
    // give up as well instead of sending the next job out on the same blocked way
    if (b && b.pending && b.ok && !b.finished && live && liveDomain(device) === "vacuum" && now - b.since < 3 * 60000
        && (live.state === "returning_home" || live.state === "returning" || live.state === "docking" || VAC_IDLE.indexOf(live.state) >= 0)) {
        giveUp(store, device, now, "srv.vacTurnedBack", b.pending.label || b.action);
        return { until: 0, action: b.action || "", state: live.state, error: true };
    }
    // Remember the last state: markBusy notes in which state a job was sent (see below)
    if (live) (store.vac[device.id] || (store.vac[device.id] = {})).last = live.state;
    // Started by pinn., but the robot is back idle at the dock without pinn. ever seeing it work on the job
    if (b && b.pending && !b.ok && live && now - b.since >= HA_STARTUP_MS && now - b.since < HA_STARTUP_MS + 4 * 60000
        && (VAC_IDLE.indexOf(live.state) >= 0 || live.state === "docked")) {
        const p = b.pending;
        // It was free when the job came: it took it, drove off and turned back (Roborock "path blocked", closed
        // door). Trying again would end the same way - give up instead of sending it out again and again.
        if (VAC_STATION.indexOf(b.startState || "") < 0) {
            giveUp(store, device, now, "srv.vacBackToDock", p.label || b.action);
            return { until: 0, action: p.label || "", state: live.state, error: true };
        }
        // It was busy at the station when the job came and most likely ignored it: send it once more, keeping its place
        delete store.busy[device.id];
        if ((p.attempts || 0) < 1) {
            store.queue.unshift({ taskId: p.taskId || "", plantId: p.plantId || "", actionId: p.actionId, at: new Date(b.since || now).toISOString(), attempts: (p.attempts || 0) + 1 });
        } else {
            store.haErrors = { at: new Date(now).toISOString(), text: srvMsg("srv.deviceNotAccepted", { device: device.name || "", action: p.label || "" }) };
        }
        return { until: 0, action: p.label || "", state: live.state, retry: true };
    }
    if (b && b.until > now) return b;
    // Old retry path for devices without an idle state (kept for safety, never repeats more than once)
    if (b && b.pending && !b.ok && now - b.since < HA_STARTUP_MS + 4 * 60000) {
        if (live) return Object.assign({ until: 0 }, b, { state: live.state });
        const p = b.pending;
        delete store.busy[device.id];
        if ((p.attempts || 0) < 1) {
            // Keep its place: the original start time, so it is not queued behind later jobs
            store.queue.unshift({ taskId: p.taskId || "", plantId: p.plantId || "", actionId: p.actionId, at: new Date(b.since || now).toISOString(), attempts: (p.attempts || 0) + 1 });
        } else {
            store.haErrors = { at: new Date(now).toISOString(), text: srvMsg("srv.deviceNotAccepted", { device: device.name || "", action: p.label || "" }) };
        }
        return { until: 0, action: p.label || "", state: live ? live.state : "", retry: true };
    }
    if (live) {
        if (live.busy && (!b || !b.since || now - b.since < HA_MAX_BUSY_MS)) return Object.assign({ until: 0, action: b ? b.action : "" }, b || {}, { state: live.state });
        delete store.busy[device.id];
        return null;
    }
    if (!b) return null;
    if (b.status && ha && deviceSystem(device) === "ha" && device.statusEntity && b.since && now - b.since < HA_MAX_BUSY_MS) {
        let state = "";
        try { state = haState(ha, device.statusEntity); } catch (e) { state = ""; }
        if (HA_BUSY.indexOf(state) >= 0) return Object.assign({}, b, { state: state });
    }
    delete store.busy[device.id];
    return null;
}
function markBusy(store, hit, now, pending) {
    const min = actionMinutes(hit.action);
    const status = deviceSystem(hit.device) === "ha" && !!hit.device.statusEntity;
    if (!min && !status) return;
    const until = now + Math.max(min * 60000, status ? HA_STARTUP_MS : 0);
    const b = { until: until, since: now, status: status, action: hit.action.label || "" };
    // Robots: remember the job until the robot really started (see deviceBusy)
    if (pending && liveDomain(hit.device)) b.pending = Object.assign({ label: hit.action.label || "" }, pending);
    // State of the robot when the job was sent (last state deviceBusy saw): free at the dock or busy at the station
    if (liveDomain(hit.device)) b.startState = (store.vac[hit.device.id] || {}).last || "";
    store.busy[hit.device.id] = b;
    if (liveDomain(hit.device) === "vacuum") {
        const mem = store.vac[hit.device.id] || (store.vac[hit.device.id] = {});
        mem.mode = hit.action.ha && hit.action.ha.kind === "segments" ? (hit.action.ha.mode || "vacmop") : "";
        mem.end = false;
    }
}

// ---------------------------------------------------------------------------------------------
// Plants (Home → garden & plants): is watering or mowing due today? Same rules as the app:
// rain from 4 mm (yesterday, the day before or today) counts as watered for outdoor plants that get
// rain, from 28 °C outdoor plants need water twice as often. Mowing waits on rainy days.
// ---------------------------------------------------------------------------------------------
function isIsoDay(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); }
function addDaysIso(iso, n) {
    const p = iso.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2]) + n * 86400000).toISOString().slice(0, 10);
}
function plantInSeason(p, iso) {
    if (!Array.isArray(p.months) || p.months.length !== 2) return true;
    const m = Number(iso.slice(5, 7)), a = Number(p.months[0]), b = Number(p.months[1]);
    if (!(a >= 1 && a <= 12 && b >= 1 && b <= 12)) return true;
    return a <= b ? (m >= a && m <= b) : (m >= a || m <= b);
}
function plantDue(p, store, wx, today) {
    if (!plantInSeason(p, today)) return false;
    const mow = p.act === "mow";
    let last = isIsoDay(p.last) && p.last <= today ? p.last : "";
    const srv = store.plants[p.id];
    if (srv && srv > last && srv <= today) last = srv;
    if (last === today) return false;
    const outdoor = ["balcony", "garden", "balkon", "garten"].indexOf(p.place) >= 0;
    const days = wx ? (wx.past || []).concat((wx.days || []).filter(d => d && d.date === today)) : [];
    const todayWx = wx ? (wx.days || []).find(d => d && d.date === today) || null : null;
    if (mow) {
        // Wet grass: no mowing today, it stays due for tomorrow
        if (todayWx && Number(todayWx.mm) >= 2 && (todayWx.rain == null || Number(todayWx.rain) >= 60)) return false;
    } else if (p.rain && outdoor) {
        let rained = false;
        days.forEach(d => {
            if (!d || !isIsoDay(d.date) || d.date > today || !(Number(d.mm) >= 4)) return;
            if (d.date === today && d.rain != null && Number(d.rain) < 60) return;
            if (!last || d.date > last) { last = d.date; rained = true; }
        });
        if (last === today) return false;
        if (rained) { /* rain counts as watering */ }
    }
    let every = Math.max(1, Number(p.every) || 7);
    if (!mow && outdoor && todayWx && Number(todayWx.max) >= 28) every = Math.max(1, Math.ceil(every / 2));
    const next = last ? addDaysIso(last, every) : today;
    return next <= today;
}

// ---------------------------------------------------------------------------------------------
// Determine and run the due actions of one family
// system: "shortcut" -> only collect (the Apple shortcut starts them), "ha" -> run here
// ---------------------------------------------------------------------------------------------
function processFamily(familyId, rec, store, system, ha) {
    clockFamily = String(familyId || "");
    const now = Date.now();
    const nowValue = berlin(now);
    const data = familyData(familyId);
    const ofSystem = hit => hit && deviceSystem(hit.device) === system && canRun(hit);
    if (!data.smartDevices.some(d => deviceSystem(d) === system)) return { actions: [], waiting: [], errors: [] };

    const rules = ruleTitles(data);
    const tasks = listTasks(familyId);
    const ruleOf = task => rules.find(r => r.titles.indexOf(String(task.title || "").trim()) >= 0) || null;
    const actions = [], waiting = [], error = [];
    if (system === "ha") runScheduledOff(store, ha, now, error);
    // Did the robots started a moment ago really get going? (otherwise the job goes back into the queue)
    if (system === "ha") Object.keys(store.busy).forEach(id => {
        const b = store.busy[id];
        const dev = data.smartDevices.find(d => d && d.id === id);
        if (b && b.pending && !b.ok && dev && now - b.since < HA_STARTUP_MS + 4 * 60000) deviceBusy(store, dev, ha, now);
    });

    const execute = (hit, task, rule, kind, plant) => {
        const input = rule && rule.room ? String(rule.room.name || "") : "";
        if (system === "ha") {
            try { runHaAction(ha, hit, input); }
            catch (err) { error.push(srvMsg("srv.actionFailed", { action: hit.action.label, error: err.message })); return false; }
            scheduleOff(store, hit, now);
        }
        if (plant) store.plants[plant.id] = nowValue.iso;
        actions.push({
            shortcut: String(hit.action.shortcut || ""), input: input,
            action: String(hit.action.label || ""), device: String(hit.device.name || ""),
            task: String(task ? task.title || "" : (plant ? plant.name || "" : "")), kind: kind,
        });
        return true;
    };

    // 1) Queue: queued button starts (Home Assistant only), due automatic starts of tasks and plants
    const due = [];
    if (system === "ha") {
        store.queue.forEach(q => {
            const hit = actionById(data, q.actionId);
            const task = q.taskId ? tasks.find(t => t.id === q.taskId) || null : null;
            const plant = q.plantId ? data.plants.find(p => p.id === q.plantId) || { id: q.plantId, name: "" } : null;
            if (!ofSystem(hit)) return;
            due.push({ hit, task, plant, rule: task ? ruleOf(task) : null, time: berlin(Date.parse(q.at)).hm, order: -1, tickOff: false, queued: q });
        });
    }
    tasks.forEach(task => {
        const rule = ruleOf(task);
        if (!rule || task.done) return;
        const auto = rule.rule.smart && rule.rule.smart.auto;
        const hit = auto ? actionById(data, auto.action) : null;
        const time = auto ? cleanTime(auto.time) : "";
        if (!ofSystem(hit) || !time || task.dueDate !== nowValue.iso || nowValue.hm < time || store.log[task.id + ":auto"]) return;
        due.push({ hit, task, rule: rule, time: time, order: rule.order, tickOff: !!(auto.tickOff || auto.abhaken) });
    });
    let wx = null, wxLoaded = false;
    data.plants.forEach(p => {
        const auto = p.smart && p.smart.auto;
        const hit = auto ? actionById(data, auto.action) : null;
        const time = auto ? cleanTime(auto.time) : "";
        const key = "plant:" + p.id + ":" + nowValue.iso;
        if (!ofSystem(hit) || !time || nowValue.hm < time || store.log[key] || p.home === undefined) return;
        if (!wxLoaded) {
            wxLoaded = true;
            try { wx = require(`${__hooks}/pinn-residence.js`).weather(familyId); if (wx && wx.noPlace) wx = null; } catch (e) { wx = null; }
        }
        if (!plantDue(p, store, wx, nowValue.iso)) return;
        due.push({ hit, task: null, plant: p, rule: null, time: time, order: 900000, tickOff: false, logKey: key });
    });
    due.sort((a, b) => a.time.localeCompare(b.time) || a.order - b.order);

    const devices = [];
    due.forEach(f => { if (!devices.includes(f.hit.device.id)) devices.push(f.hit.device.id); });
    devices.forEach(deviceId => {
        const queue = due.filter(f => f.hit.device.id === deviceId);
        for (let i = 0; i < queue.length; i++) {
            const f = queue[i];
            const busy = deviceBusy(store, f.hit.device, ha, now);
            // Given up for today (error or blocked way): drop the waiting jobs of this device, start nothing
            if (system === "ha" && stoppedToday(store, deviceId, now)) {
                queue.slice(i).forEach(w => {
                    if (w.queued) store.queue = store.queue.filter(q => q !== w.queued);
                    if (w.task) store.log[w.task.id + ":auto"] = new Date(now).toISOString();
                    if (w.logKey) store.log[w.logKey] = new Date(now).toISOString();
                });
                break;
            }
            if (busy) {
                queue.slice(i).forEach(w => waiting.push({
                    action: w.hit.action.label, device: w.hit.device.name, task: w.task ? w.task.title : (w.plant ? w.plant.name || "" : ""),
                    from: busy.until > now ? berlin(busy.until).hm : "", state: busy.state || "",
                }));
                break;
            }
            if (f.queued) store.queue = store.queue.filter(q => q !== f.queued);
            if (f.task) store.log[f.task.id + ":auto"] = new Date(now).toISOString();
            if (f.logKey) store.log[f.logKey] = new Date(now).toISOString();
            if (!execute(f.hit, f.task, f.rule, "start", f.plant)) {
                // Keep a queued job for another try instead of losing it
                if (f.queued && (f.queued.attempts || 0) < 3) store.queue.unshift(Object.assign({}, f.queued, { attempts: (f.queued.attempts || 0) + 1 }));
                continue;
            }
            markBusy(store, f.hit, now, system === "ha" ? { taskId: f.task ? f.task.id : "", plantId: f.plant ? f.plant.id : "", actionId: f.hit.action.id, attempts: f.queued ? f.queued.attempts || 0 : 0 } : null);
            if (f.tickOff && f.task) setTaskDone(familyId, f.task);
            // A robot takes one job at a time: the next one waits for the live state
            if (system === "ha" && liveDomain(f.hit.device) && i + 1 < queue.length) {
                queue.slice(i + 1).forEach(w => waiting.push({ action: w.hit.action.label, device: w.hit.device.name, task: w.task ? w.task.title : (w.plant ? w.plant.name || "" : ""), from: "", state: "" }));
                break;
            }
        }
    });

    // 2) "When ticked off": catch up (Apple) or run (Home Assistant) – only tasks done today
    tasks.forEach(task => {
        const rule = ruleOf(task);
        if (!rule || !task.done) return;
        const hit = actionById(data, rule.rule.smart && rule.rule.smart.done);
        const key = task.id + ":done";
        if (!ofSystem(hit) || store.log[key]) return;
        const doneMs = Date.parse(task.doneAt || "");
        const today = doneMs ? berlin(doneMs).iso === nowValue.iso : task.dueDate === nowValue.iso;
        if (!today) return;
        store.log[key] = new Date(now).toISOString();
        execute(hit, task, rule, "done");
    });

    return { actions: actions, waiting: waiting, errors: error };
}

// ---------------------------------------------------------------------------------------------
// Public (with token): Apple shortcut "pinn Automatik"
// ---------------------------------------------------------------------------------------------
function automatic(token) {
    const rec = loadRecByToken(token);
    if (!rec) { const err = new Error(srvMsg("srv.autoLinkUnknown")); err.unknownToken = true; throw err; }
    const familyId = rec.getString("family");
    clockFamily = String(familyId || "");
    const store = readData(rec);
    pruneLog(store);
    const out = processFamily(familyId, rec, store, "shortcut", null);
    const now = berlin(Date.now());
    store.fetched = new Date().toISOString();
    store.fetchCount = out.actions.length;
    try { writeData(rec, store); } catch (err) { console.log("[Smarthome] Saving failed: " + err.message); }
    return { actions: out.actions, count: out.actions.length, waiting: out.waiting, time: now.hm, date: now.iso };
}

// ---------------------------------------------------------------------------------------------
// Schedule: Home Assistant (every minute, all families with access)
// ---------------------------------------------------------------------------------------------
function haCronFamily(rec, ha) {
    const familyId = rec.getString("family");
    const store = readData(rec);
    const previous = JSON.stringify(store);
    pruneLog(store);
    const out = processFamily(familyId, rec, store, "ha", ha);
    if (out.actions.length) { store.haRun = new Date().toISOString(); store.haRunInfo = out.actions.map(a => a.action + (a.input ? " (" + a.input + ")" : "")).join(", "); }
    if (out.errors.length) { store.haErrors = { at: new Date().toISOString(), text: out.errors.join("\n") }; /* one message per line, the app translates each */ console.log("[Smarthome] Home Assistant: " + out.errors.join(" · ")); }
    store.waiting = out.waiting;
    if (JSON.stringify(store) !== previous) writeData(rec, store);
    return out;
}
function haCron() {
    if (!findCol(COL)) return;
    let recs = [];
    try { recs = $app.findRecordsByFilter(COL, "ha != ''", "", 0, 0); } catch (e) { recs = []; }
    const watch = [];
    recs.forEach(rec => {
        const ha = readHa(rec);
        if (!ha) return;
        try {
            const out = haCronFamily(rec, ha);
            if (out.waiting.length) watch.push(rec.getString("family"));
        } catch (err) {
            console.log("[Smarthome] Schedule for family " + rec.getString("family") + " failed: " + err.message);
        }
    });
    // Something is waiting for a busy robot: look again every 10 seconds within this minute, so the next
    // job starts while the robot is still on its way back (the schedule itself only runs once a minute)
    if (!watch.length || typeof sleep !== "function") return;
    for (let round = 0; round < 4 && watch.length; round++) {
        sleep(10000);
        for (let k = watch.length - 1; k >= 0; k--) {
            const rec = loadRec(watch[k]);
            const ha = readHa(rec);
            if (!rec || !ha) { watch.splice(k, 1); continue; }
            try {
                const out = haCronFamily(rec, ha);
                if (!out.waiting.length || out.actions.length) watch.splice(k, 1);
            } catch (err) { watch.splice(k, 1); }
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Signed in: Apple automation
// ---------------------------------------------------------------------------------------------
function status(familyId) {
    const rec = loadRec(familyId);
    const ha = readHa(rec);
    const d = readData(rec);
    if (rec) pruneLog(d);
    return {
        active: !!(rec && rec.getString("token")),
        token: rec ? rec.getString("token") : "",
        fetched: d.fetched || "", fetchCount: d.fetchCount || 0,
        busy: d.busy || {}, waiting: d.waiting || [], queue: d.queue.length, plants: d.plants || {},
        ha: ha ? { connected: true, url: ha.url, version: ha.version || "", location: ha.location || "", run: d.haRun || "", runInfo: d.haRunInfo || "", error: d.haErrors || null } : { connected: false },
    };
}
function setUp(familyId) {
    const rec = loadOrCreateRec(familyId);
    rec.set("token", newToken());
    $app.save(rec);
    return status(familyId);
}
function turnOff(familyId) {
    const rec = loadRec(familyId);
    if (rec) { rec.set("token", ""); $app.save(rec); }
    return status(familyId);
}
// The app started an Apple shortcut itself -> do not repeat the automation, mark the device busy
function reported(familyId, taskId, kind, actionId) {
    const id = String(taskId || "").trim();
    if (!id || id.length > 60) return { ok: false };
    const rec = loadRec(familyId);
    if (!rec) return { ok: true };
    const d = readData(rec);
    pruneLog(d);
    d.log[id + (kind === "done" ? ":done" : ":auto")] = new Date().toISOString();
    if (actionId && kind !== "done") {
        const hit = actionById(familyData(familyId), String(actionId));
        if (hit) markBusy(d, hit, Date.now());
    }
    writeData(rec, d);
    return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Signed in: Home Assistant
// ---------------------------------------------------------------------------------------------
function haConnect(familyId, body) {
    const rec = loadOrCreateRec(familyId);
    const old = readHa(rec);
    const candidates = haCandidates(body.url);
    // Empty token field = keep the previous token (e.g. only the address changed)
    const token = cleanHaToken(body.token) || (old && old.url ? cleanHaToken(old.token) : "");
    if (!token) throw new Error(srvMsg("srv.haEnterToken"));
    if (token.length > 1000) throw new Error(srvMsg("srv.haTokenTooLong"));
    if (!/^[A-Za-z0-9._-]+$/.test(token)) throw new Error(srvMsg("srv.haTokenChars"));
    let url = "", rejected = "";
    const tried = [];
    for (const k of candidates) {
        const r = haProbe(k, token);
        if (r.ok) { url = k; break; }
        if (r.rejected && !rejected) rejected = k;
        tried.push(k + " (" + (r.rejected ? "token refused" : r.reason) + ")");
    }
    if (!url && rejected) {
        throw new Error(srvMsg("srv.haTokenRejected", { url: rejected }));
    }
    if (!url) {
        throw new Error(srvMsg("srv.haNoAnswer", { list: tried.join(", ") }));
    }
    const ha = { url: url, token: token };
    let cfg = null;
    try { cfg = haRequest(ha, "GET", "/api/config"); } catch (e) { cfg = null; }
    ha.version = cfg && cfg.version ? String(cfg.version) : "";
    ha.location = cfg && cfg.location_name ? String(cfg.location_name) : "";
    rec.set("ha", JSON.stringify(require(`${__hooks}/pinn-former.js`).toNew("smarthomeHa", ha)));
    $app.save(rec);
    return status(familyId);
}
function haDisconnect(familyId) {
    const rec = loadRec(familyId);
    if (rec) { rec.set("ha", ""); $app.save(rec); }
    return status(familyId);
}
function haOf(familyId) {
    const ha = readHa(loadRec(familyId));
    if (!ha) throw new Error(srvMsg("srv.haNotConnected"));
    return ha;
}
function haEntities(familyId) {
    const list = haRequest(haOf(familyId), "GET", "/api/states") || [];
    const out = [];
    (Array.isArray(list) ? list : []).forEach(s => {
        const id = String(s && s.entity_id || "");
        const domain = id.split(".")[0];
        if (HA_DOMAINS.indexOf(domain) < 0) return;
        out.push({ id: id, name: String((s.attributes && s.attributes.friendly_name) || id), domain: domain, state: String(s.state || "") });
    });
    out.sort((a, b) => HA_DOMAINS.indexOf(a.domain) - HA_DOMAINS.indexOf(b.domain) || a.name.localeCompare(b.name));
    return { entities: out.slice(0, 2000) };
}
function haTest(familyId, body) {
    const ha = haOf(familyId);
    if (body.ha && typeof body.ha === "object" && body.ha.kind === "segments") {
        runVacuumSegments(ha, body.ha, String(body.room || "").slice(0, 80));
        return { ok: true };
    }
    runHaAction(ha, { action: { ha: { entity: body.entity, service: body.service, data: body.data } } }, "Test");
    return { ok: true };
}
// Button at a task or plant, or ticking off in the app: run the Home Assistant action or queue it
function haExecute(familyId, body) {
    clockFamily = String(familyId || "");
    const ha = haOf(familyId);
    const kind = body.kind === "done" ? "done" : "start";
    const taskId = String(body.taskId || "").trim().slice(0, 60);
    const plantId = String(body.plantId || "").trim().slice(0, 60);
    const data = familyData(familyId);
    const hit = actionById(data, String(body.actionId || ""));
    if (!hit || deviceSystem(hit.device) !== "ha" || !canRun(hit)) throw new Error(srvMsg("srv.actionNotFound"));
    const rec = loadOrCreateRec(familyId);
    const store = readData(rec);
    pruneLog(store);
    const now = Date.now();
    let input = "";
    if (taskId) {
        const task = listTasks(familyId).find(t => t.id === taskId);
        const rule = task ? ruleTitles(data).find(r => r.titles.indexOf(String(task.title || "").trim()) >= 0) : null;
        input = rule && rule.room ? String(rule.room.name || "") : "";
    }
    if (kind === "done") {
        if (taskId) store.log[taskId + ":done"] = new Date(now).toISOString();
        writeData(rec, store);
        runHaAction(ha, hit, input);
        return { ok: true, started: true };
    }
    if (taskId) store.log[taskId + ":auto"] = new Date(now).toISOString();
    // A start with the button means: try again now (lifts "nothing more today" after an error)
    if (store.stop && store.stop[hit.device.id]) delete store.stop[hit.device.id];
    const busy = deviceBusy(store, hit.device, ha, now);
    const waiting = store.queue.some(q => q.actionId && actionById(data, q.actionId) && actionById(data, q.actionId).device.id === hit.device.id);
    if (busy || waiting) {
        if (!store.queue.some(q => q.taskId === taskId && q.plantId === plantId && q.actionId === hit.action.id)) {
            store.queue.push({ taskId: taskId, plantId: plantId, actionId: hit.action.id, at: new Date(now).toISOString() });
        }
        writeData(rec, store);
        return { ok: true, queued: true, device: hit.device.name, busyWith: (busy && busy.action) || "", from: busy && busy.until > now ? berlin(busy.until).hm : "", state: (busy && busy.state) || "" };
    }
    runHaAction(ha, hit, input);
    markBusy(store, hit, now, { taskId: taskId, plantId: plantId, actionId: hit.action.id, attempts: 0 });
    scheduleOff(store, hit, now);
    if (plantId) store.plants[plantId] = berlin(now).iso;
    writeData(rec, store);
    return { ok: true, started: true };
}
// Current state of one entity (e.g. the fill level of a pet feeder)
function haStateOf(familyId, entity) {
    const ent = String(entity || "").trim();
    if (!/^[a-z_]+\.[a-z0-9_]+$/.test(ent)) throw new Error(srvMsg("srv.invalidEntity"));
    const s = haStateFull(haOf(familyId), ent);
    const attrs = s.attributes || {};
    return { entity: ent, state: String(s.state || ""), unit: String(attrs.unit_of_measurement || ""), name: String(attrs.friendly_name || ent), deviceClass: String(attrs.device_class || "") };
}

module.exports = {
    COL, FORMER_KEYS, ensureSchema, automatic, status, setUp, turnOff, reported, haCron,
    haConnect, haDisconnect, haEntities, haTest, haExecute, haVacuum, haStateOf, offServiceFor,
    // since 1.153.0 also used by pinn-sicherheit.js (security groups; add-on "security" since 1.180.0)
    haOf, haRequest, haCall,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    automatik: module.exports.automatic,
    einrichten: module.exports.setUp,
    ausschalten: module.exports.turnOff,
    gemeldet: module.exports.reported,
    haVerbinden: module.exports.haConnect,
    haTrennen: module.exports.haDisconnect,
    haEntitaeten: module.exports.haEntities,
    haAusfuehren: module.exports.haExecute,
    haSauger: module.exports.haVacuum
});
