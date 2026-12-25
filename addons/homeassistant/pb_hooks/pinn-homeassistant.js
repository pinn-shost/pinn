// pb_hooks/pinn-homeassistant.js
// Not a *.pb.js -> NOT loaded automatically as a hook, only included via require() (routes in homeassistant.pb.js).
// Add-on "homeassistant" (since add-on 1.0.0 / pinn. 1.191.0): a dashboard for Home Assistant in the style of pinn.
//
// Rooms hold groups, a group holds devices of ONE kind (lights, sockets, shutters, locks, cameras, sensors …). The kind of a
// device comes from its domain and device class in Home Assistant (kindOf). A group switch is "on" as soon as one device is on;
// switching it off switches every device of the group off.
//
// Data per family: locked collection "homeassistant" (only reachable through homeassistant.pb.js):
//   family
//   settings = { v: 1, rooms: [{ id, name, icon, kids, guests, scenes: [entity],
//                                groups: [{ id, name, icon, kind, devices: [entity] }] }], scenes: [entity],
//                house, energy, alerts, board (since 2.1.0, see pinn-homeassistant-house.js) }
//   memory   = what the alerts already reported (pinn-homeassistant-alerts.js)
//   profile  = { "<profile id>": { fav: { "<room id>": [entity] }, last: { "<room id>": [entity] } } }
// Settings stored by version 1.x (keys raeume/gruppen/geraete/art …, kinds licht/klima …) are read as well (toNew) and written in the
// new form at the next save. The former addresses take the former keys and answer in the former form (toFormer).
// The access to Home Assistant itself (address + token) stays in pinn. (pinn-smarthome.js, collection "smarthome_accounts").
//
// Rights: adults (no guests, no children) see every room and may change rooms and groups. Guests see only rooms with
// "guests: true", children (child lock / kids' page / role child) only rooms with "kids: true" - and they may only switch
// devices of those rooms. Unlocking a lock is for adults only. Only devices that are part of a room or a scene can be switched.
//
// States are read with ONE call (/api/states) and kept for a few seconds in $app.store(), so several phones asking at the
// same time cause only one request to Home Assistant. The app only asks while the page is open and in the foreground.

const COL = "homeassistant";
const CACHE_KEY = "pinnHomeAssistant:";
const CACHE_MS = 2500;
const MAX_ROOMS = 40;
const MAX_GROUPS = 30;
const MAX_DEVICES = 60;
const MAX_SCENES = 24;
const MAX_FAV = 3;
const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;
const ID_RE = /^[a-z0-9]{4,16}$/;

// Kinds of devices and the domains they come from (same ids as HASS_KINDS in js/homeassistant.js)
const KINDS = ["light", "socket", "switch", "fan", "climate", "shutter", "garage", "lock", "camera", "media",
    "vacuum", "mower", "opening", "motion", "detector", "temperature", "humidity", "sensor", "other"];
const SCENE_DOMAINS = ["scene", "script", "button", "input_button"];
const DEVICE_DOMAINS = ["light", "switch", "input_boolean", "fan", "climate", "cover", "lock", "camera", "media_player", "vacuum",
    "lawn_mower", "binary_sensor", "sensor", "valve", "humidifier", "siren", "alarm_control_panel"];
// attributes the app needs (keeps the answer small)
const ATTRS = ["brightness", "current_temperature", "temperature", "target_temp_step", "min_temp", "max_temp", "hvac_action",
    "current_position", "volume_level", "media_title", "media_artist", "battery_level", "supported_features", "unit_of_measurement"];

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function srvMsg(key, vars) { return require(`${__hooks}/pinn-messages.js`).msg(key, vars); }
// an error with a code for the app
function fail(code, text) { const e = new Error(text); e.code = code; return e; }
function house() { return require(`${__hooks}/pinn-homeassistant-house.js`); }
function smart() { return require(`${__hooks}/pinn-smarthome.js`); }
function cleanText(v, max) {
    return String(v || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
function cleanIcon(v) {
    const s = String(v || "").replace(/[\u0000-\u001f\u007f<>"'&]/g, "").trim();
    return s.length <= 8 ? s : "";
}
function newId() {
    try { return $security.randomStringWithAlphabet(10, "abcdefghijklmnopqrstuvwxyz0123456789"); }
    catch (e) { return ("r" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36)).slice(0, 16); }
}
function parseObj(s) {
    try { const o = JSON.parse(s || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
}
function uniqEntities(list, max) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach(x => {
        const id = String(x || "").trim();
        if (ENTITY_RE.test(id) && out.indexOf(id) < 0 && out.length < max) out.push(id);
    });
    return out;
}

// ---------------------------------------------------------------------------------------------
// The form of version 1.x: keys and values (stored settings, app windows with the former script in the cache)
// ---------------------------------------------------------------------------------------------
const FORMER_KEYS = { raeume: "rooms", szenen: "scenes", gruppen: "groups", geraete: "devices", art: "kind", kinder: "kids", gaeste: "guests",
    einstellungen: "settings", mein: "mine", darf: "may", bearbeiten: "edit", aufsperren: "unlock", verbunden: "connected",
    eingeschraenkt: "restricted", fehler: "errors", zeit: "time", aktion: "action", wert: "value", raum: "room", entitaeten: "entities",
    bereiche: "areas", bereich: "area", neu: "added" };
const FORMER_KINDS = { licht: "light", steckdose: "socket", schalter: "switch", ventilator: "fan", klima: "climate", rollladen: "shutter",
    garage: "garage", schloss: "lock", kamera: "camera", medien: "media", sauger: "vacuum", maeher: "mower", fenster: "opening",
    bewegung: "motion", melder: "detector", temperatur: "temperature", feuchte: "humidity", sensor: "sensor", sonstiges: "other", szene: "scene" };
const FORMER_ACTIONS = { an: "on", aus: "off", auf: "open", zu: "close", stopp: "stop", hell: "brightness", temperatur: "temperature",
    lautstaerke: "volume", zusperren: "lock", aufsperren: "unlock", heim: "home" };
function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function invert(o) { const r = {}; Object.keys(o).forEach(k => { r[o[k]] = k; }); return r; }
// Room, profile and entity IDs are keys of "fav", "last" and "e" - below them no key is renamed, only the kind of a state ("k")
function walk(v, keys, kinds, actions) {
    if (Array.isArray(v)) return v.map(x => walk(x, keys, kinds, actions));
    if (!v || typeof v !== "object") return v;
    const out = {};
    Object.keys(v).forEach(k => {
        const n = own(keys, k) ? keys[k] : k;
        if (n !== k && own(v, n)) return;   // a key in the target spelling wins
        let x = v[k];
        if (k === "a" || k === "fav" || k === "last") { out[k] = x; return; }
        if (k === "e" && x && typeof x === "object" && !Array.isArray(x)) {
            const e = {};
            Object.keys(x).forEach(id => { e[id] = walk(x[id], {}, kinds, actions); });
            out.e = e;
            return;
        }
        if ((k === "art" || k === "kind" || k === "k") && own(kinds, x)) x = kinds[x];
        if ((k === "aktion" || k === "action") && own(actions, x)) x = actions[x];
        out[n] = walk(x, keys, kinds, actions);
    });
    return out;
}
function toNew(v) { return walk(v, FORMER_KEYS, FORMER_KINDS, FORMER_ACTIONS); }
function toFormer(v) { return walk(v, invert(FORMER_KEYS), invert(FORMER_KINDS), invert(FORMER_ACTIONS)); }

// Kind of a device from its domain and device class
function kindOf(domain, dc) {
    const c = String(dc || "");
    switch (domain) {
        case "light": return "light";
        case "switch": return c === "outlet" ? "socket" : "switch";
        case "input_boolean": return "switch";
        case "fan": return "fan";
        case "climate": return "climate";
        case "cover": return (c === "garage" || c === "gate" || c === "door") ? "garage" : "shutter";
        case "lock": return "lock";
        case "camera": return "camera";
        case "media_player": return "media";
        case "vacuum": return "vacuum";
        case "lawn_mower": return "mower";
        case "binary_sensor":
            if (/^(door|window|opening|garage_door)$/.test(c)) return "opening";
            if (/^(motion|occupancy|presence)$/.test(c)) return "motion";
            if (/^(smoke|gas|carbon_monoxide|moisture|safety|heat)$/.test(c)) return "detector";
            return "sensor";
        case "sensor":
            if (c === "temperature") return "temperature";
            if (c === "humidity") return "humidity";
            return "sensor";
        default: return "other";
    }
}

// ---------------------------------------------------------------------------------------------
// Collection "homeassistant" (one record per family)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) {
        // fields of version 1.x (familie, einstellungen) still there: rename them (manifest "former", normally done by the installation)
        const has = (n) => { try { return !!findCol(COL).fields.getByName(n); } catch (e) { return true; } };
        // memory of the alerts (since 2.1.0)
        if (!has("memory")) {
            try { const col = findCol(COL); col.fields.add(new TextField({ name: "memory", max: 20000 })); $app.save(col); }
            catch (err) { console.log("[HomeAssistant] Could not add the field \"memory\": " + err.message); }
        }
        if (!has("family")) { try { require(`${__hooks}/pinn-addons.js`).adoptFormerData("homeassistant"); } catch (err) { console.log("[HomeAssistant] Renaming the former fields failed: " + err.message); } }
        return;
    }
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "family", type: "text", max: 40, required: true },
                { name: "settings", type: "text", max: 300000 },
                { name: "profile", type: "text", max: 100000 },
                { name: "memory", type: "text", max: 20000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_homeassistant_family` ON `" + COL + "` (`family`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[HomeAssistant] Collection \"" + COL + "\" created.");
    } catch (err) {
        console.log("[HomeAssistant] Could not create the collection: " + err.message);
    }
}
function loadRec(familyId) {
    if (!familyId || !findCol(COL)) return null;
    try { return $app.findFirstRecordByFilter(COL, "family = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
function loadOrCreateRec(familyId) {
    if (!familyId) throw fail("no_family", "No family.");
    ensureSchema();
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("family", String(familyId));
        rec.set("settings", "{}");
        rec.set("profile", "{}");
    }
    return rec;
}

// Settings as stored (always complete and clean)
function cleanSettings(raw) {
    const src = raw && typeof raw === "object" ? toNew(raw) : {};
    const out = { v: 1, rooms: [], scenes: uniqEntities(src.scenes, MAX_SCENES) };
    const seenRooms = {};
    (Array.isArray(src.rooms) ? src.rooms : []).slice(0, MAX_ROOMS).forEach(r => {
        if (!r || typeof r !== "object") return;
        let id = String(r.id || "");
        if (!ID_RE.test(id) || seenRooms[id]) id = newId();
        seenRooms[id] = true;
        const room = {
            id: id,
            name: cleanText(r.name, 40),
            icon: cleanIcon(r.icon),
            kids: r.kids === true,
            guests: r.guests === true,
            scenes: uniqEntities(r.scenes, MAX_SCENES),
            groups: [],
        };
        const seenGroups = {};
        (Array.isArray(r.groups) ? r.groups : []).slice(0, MAX_GROUPS).forEach(g => {
            if (!g || typeof g !== "object") return;
            let gid = String(g.id || "");
            if (!ID_RE.test(gid) || seenGroups[gid]) gid = newId();
            seenGroups[gid] = true;
            room.groups.push({
                id: gid,
                name: cleanText(g.name, 40),
                icon: cleanIcon(g.icon),
                kind: KINDS.indexOf(g.kind) >= 0 ? g.kind : "other",
                devices: uniqEntities(g.devices, MAX_DEVICES),
            });
        });
        out.rooms.push(room);
    });
    // the picture of the house, energy, alerts and the own dashboard (since 2.1.0)
    return Object.assign(out, house().cleanExtras(src));
}
function readSettings(rec) {
    return cleanSettings(parseObj(rec ? rec.getString("settings") : "{}"));
}
function readProfiles(rec) {
    return parseObj(rec ? rec.getString("profile") : "{}");
}

// ---------------------------------------------------------------------------------------------
// Who asks: adult, guest or child
// ---------------------------------------------------------------------------------------------
function whoOf(e) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const user = e.auth;
    const out = { familyId: lib.familyOf(e), profileId: user ? String(user.id) : "", guest: lib.isGuest(e), child: false, admin: lib.isAdmin(e) };
    if (!out.guest && !out.admin && user) {
        try {
            const mid = user.getString("member");
            if (mid) {
                const dash = require(`${__hooks}/pinn-dashboard.js`);
                const m = dash.membersOf(user.getString("family")).find(x => x && x.id === mid);
                if (m) out.child = !!(m.childLock || dash.memberKidsOnly(m) || require(`${__hooks}/pinn-push.js`).isChildMember(m));
            }
        } catch (err) { /* treat as adult */ }
    }
    out.restricted = out.guest || out.child;
    return out;
}
function roomVisible(room, who) {
    if (!who.restricted) return true;
    return who.guest ? room.guests === true : room.kids === true;
}
// Entities the asking profile may see and switch: devices of its rooms, scenes of its rooms, the global scenes (adults)
function allowedEntities(settings, who) {
    const set = {};
    settings.rooms.forEach(r => {
        if (!roomVisible(r, who)) return;
        r.scenes.forEach(x => { set[x] = true; });
        r.groups.forEach(g => g.devices.forEach(x => { set[x] = true; }));
    });
    if (!who.restricted) settings.scenes.forEach(x => { set[x] = true; });
    return set;
}

// ---------------------------------------------------------------------------------------------
// States from Home Assistant (one call, kept a few seconds)
// ---------------------------------------------------------------------------------------------
function haConnected(familyId) {
    try { smart().haOf(familyId); return true; } catch (e) { return false; }
}
function allStates(familyId, fresh) {
    if (!fresh) {
        try {
            const raw = $app.store().get(CACHE_KEY + familyId);
            if (raw) {
                const c = JSON.parse(String(raw));
                if (c && c.t > Date.now() - CACHE_MS && Array.isArray(c.l)) return c.l;
            }
        } catch (e) { /* load again */ }
    }
    const S = smart();
    const list = S.haRequest(S.haOf(familyId), "GET", "/api/states") || [];
    const arr = Array.isArray(list) ? list : [];
    try { $app.store().set(CACHE_KEY + familyId, JSON.stringify({ t: Date.now(), l: arr })); } catch (e) { /* no cache */ }
    return arr;
}
function dropCache(familyId) {
    try { $app.store().remove(CACHE_KEY + familyId); } catch (e) { /* never mind */ }
}
function shortState(s) {
    const id = String(s.entity_id || "");
    const a = s.attributes || {};
    const domain = id.split(".")[0];
    const out = { s: String(s.state || ""), n: String(a.friendly_name || id), d: domain, k: kindOf(domain, a.device_class), a: {} };
    if (a.device_class && (domain === "binary_sensor" || domain === "cover")) out.c = String(a.device_class);   // door or window
    ATTRS.forEach(k => { if (a[k] !== undefined && a[k] !== null && typeof a[k] !== "object") out.a[k] = a[k]; });
    if (SCENE_DOMAINS.indexOf(domain) >= 0) out.k = "scene";
    return out;
}

// GET data: settings (only the visible rooms), own favourites and last used, rights
function data(e) {
    const who = whoOf(e);
    const rec = loadRec(who.familyId);
    const settings = readSettings(rec);
    const mine = readProfiles(rec)[who.profileId] || {};
    const rooms = settings.rooms.filter(r => roomVisible(r, who));
    return {
        connected: haConnected(who.familyId),
        settings: who.restricted
            // children and guests: the house shows their rooms only, no energy, alerts or own dashboard
            ? { v: 1, rooms: rooms, scenes: [], house: { show: settings.house.show, rooms: settings.house.rooms, hide: settings.house.hide } }
            : Object.assign({}, settings, { rooms: rooms }),
        mine: { fav: mine.fav && typeof mine.fav === "object" ? mine.fav : {}, last: mine.last && typeof mine.last === "object" ? mine.last : {} },
        may: { edit: !who.restricted, unlock: !who.restricted },
        restricted: who.restricted,
    };
}

// GET states: states of all devices the profile may see
function states(e, fresh) {
    const who = whoOf(e);
    const settings = readSettings(loadRec(who.familyId));
    const allowed = allowedEntities(settings, who);
    const map = {}, extra = {}, people = [];
    const list = allStates(who.familyId, !!fresh);
    // adults: also the entities behind the house and the energy figures ("x", kept apart from the devices of the rooms)
    const found = who.restricted ? { roles: {}, auto: {} } : house().rolesOf(who.familyId, settings, () => list);
    const wanted = {};
    Object.keys(found.roles).forEach(r => { wanted[found.roles[r]] = true; });
    list.forEach(s => {
        const id = String(s && s.entity_id || "");
        if (allowed[id]) map[id] = shortState(s);
        if (wanted[id]) extra[id] = shortState(s);
        if (!who.restricted && id.indexOf("person.") === 0 && people.length < 12) people.push({ n: String((s.attributes || {}).friendly_name || id), home: s.state === "home" });
    });
    Object.keys(allowed).forEach(id => { if (!map[id]) map[id] = { s: "missing", n: id, d: id.split(".")[0], k: "other", a: {} }; });
    const out = { time: new Date().toISOString(), e: map };
    if (!who.restricted) {
        out.x = extra;
        out.roles = found.roles;
        out.auto = found.auto;
        out.people = people;
        try { const b = JSON.parse(String($app.store().get("pinnHomeAssistantRing:" + who.familyId) || "null")); if (b && b.at > Date.now() - 120000) out.bell = b.at; } catch (e2) { /* no ring */ }
    }
    return out;
}

// GET entities (adults, editor): every device and scene of Home Assistant with its kind and area
function entities(e) {
    const who = whoOf(e);
    if (who.restricted) throw fail("not_allowed", "Not allowed.");
    const S = smart();
    const ha = S.haOf(who.familyId);
    const areaOf = {};
    const areas = areasOf(ha);
    areas.forEach(a => a.e.forEach(id => { if (!areaOf[id]) areaOf[id] = a.name; }));
    const out = [], bells = [];
    allStates(who.familyId, true).forEach(s => {
        const id = String(s && s.entity_id || "");
        const domain = id.split(".")[0];
        const at = (s && s.attributes) || {};
        if (domain === "event" || domain === "binary_sensor" || domain === "input_button") bells.push({ id: id, name: String(at.friendly_name || id) });
        if (DEVICE_DOMAINS.indexOf(domain) < 0 && SCENE_DOMAINS.indexOf(domain) < 0) return;
        const x = shortState(s);
        const row = { id: id, name: x.n, k: x.k, s: x.s, area: areaOf[id] || "" };
        if (domain === "sensor" && /^(W|kW|MW|%)$/.test(String(at.unit_of_measurement || ""))) row.u = String(at.unit_of_measurement);
        out.push(row);
    });
    out.sort((a, b) => a.name.localeCompare(b.name));
    bells.sort((a, b) => a.name.localeCompare(b.name));
    return { entities: out.slice(0, 3000), areas: areas.map(a => a.name), bells: bells.slice(0, 1000) };
}

// Symbol of a room from its name (rooms taken over from Home Assistant), in the languages of pinn.
const ROOM_ICONS = [
    ["\ud83e\uddf8", /kind|kid|child|nurser|enfant|ni[nñ]o|bambin|crian|barn|lasten|gyerek|d[eě]tsk|детск|дитяч|[çc]ocuk|dziec|子供|儿童|아이/],
    ["\ud83d\udecb\ufe0f", /wohn|living|lounge|salon|soggiorno|^sala$|sala de estar|woonkamer|stue|vardagsrum|olohuone|nappali|ob[yý]v|гостин|вітальн|oturma|リビング|客厅|거실/],
    ["\ud83e\uddfa", /wasch|laundry|buanderie|lavadero|lavander|wasruimte|vask|tv[äa]tt|kodinhoito|mos[óo]kony|prádeln|прачеч|çama[şs]ır|pralni|洗濯|洗衣/],
    ["\ud83c\udf73", /k[üu]che|kueche|kitchen|cuisine|cocina|cucina|cozinha|keuken|k[øo]kken|kjøkken|k[öo]k$|keitti|konyha|kuchy|кухн|mutfak|kuchni|キッチン|厨房|주방|부엌/],
    ["\ud83c\udf7d\ufe0f", /(^|\s)ess|dining|salle [àa] manger|comedor|sala da pranzo|eetkamer|spisestue|matsal|ruokailu|étkez|jídeln|столов|yemek|jadaln|ダイニング|餐厅|식당/],
    ["\ud83d\udecf\ufe0f", /schlaf|bed|chambre|dormitor|camera da letto|quarto|slaapkamer|sovrum|sovev|soverom|makuu|h[áa]l[óo]|lo[žz]nic|спальн|yatak|sypialn|寝室|卧室|침실/],
    ["\ud83d\udec1", /(^|\s)bad|bath|salle de bain|ba[ñn]o|bagno|banheir|badkamer|badev|kylpy|f[üu]rd[őo]|koupel|ванн|banyo|[łl]azien|浴室|お風呂|욕실/],
    ["\ud83d\udcbb", /b[üu]ro|buero|office|arbeit|bureau|oficina|ufficio|escrit[óo]rio|kantoor|kontor|ty[öo]huone|iroda|kancel|кабинет|офіс|ofis|biuro|書斎|书房|서재/],
    ["\ud83d\ude97", /garage|gara[żz]|garasje|autotalli|gar[áa]zs|гараж/],
    ["\ud83c\udf33", /garten|garden|au[ßs]en|outside|outdoor|terras|balkon|balcon|jard[ií]n|giardino|jardim|tuin|(^|\s)have$|hage|tr[äa]dg[åa]rd|puutarha|kert|zahrad|(^|\s)сад|bah[çc]e|ogr[óo]d|庭|花园|정원/],
    ["\ud83d\udeaa", /flur|diele|eingang|hall|entr[ée]e|couloir|pasillo|corridoio|corredor|gang|eteinen|el[őo]szoba|chodba|коридор|прихож|koridor|korytarz|玄関|走廊|현관/],
];
function guessRoomIcon(name) {
    const n = String(name || "").toLowerCase();
    const hit = ROOM_ICONS.find(x => x[1].test(n));
    return hit ? hit[0] : "";
}

// Areas of Home Assistant with their entities (directly and through their devices)
function areasOf(ha) {
    const tpl = "{% set ns = namespace(o=[]) %}{% for a in areas() %}{% set n2 = namespace(e=area_entities(a)) %}"
        + "{% for d in area_devices(a) %}{% set n2.e = n2.e + device_entities(d) %}{% endfor %}"
        + "{% set ns.o = ns.o + [{'id': a, 'name': area_name(a), 'e': n2.e}] %}{% endfor %}{{ ns.o | tojson }}";
    try {
        const list = smart().haRequest(ha, "POST", "/api/template", { template: tpl });
        if (!Array.isArray(list)) return [];
        return list.map(a => ({ id: String(a && a.id || ""), name: cleanText(a && a.name, 40), e: uniqEntities(a && a.e, 2000) }))
            .filter(a => a.name);
    } catch (err) {
        return [];
    }
}

// ---------------------------------------------------------------------------------------------
// Saving (adults)
// ---------------------------------------------------------------------------------------------
function save(e, body) {
    const who = whoOf(e);
    if (who.restricted) throw fail("not_allowed", "Not allowed.");
    const rec = loadOrCreateRec(who.familyId);
    // an app window with the script of version 2.0 does not know house, energy, alerts and board: keep what is stored
    const sent = Object.assign({}, body && body.settings && typeof body.settings === "object" ? body.settings : {});
    const stored = readSettings(rec);
    ["house", "energy", "alerts", "board"].forEach(k => { if (sent[k] === undefined) sent[k] = stored[k]; });
    const settings = cleanSettings(sent);
    rec.set("settings", JSON.stringify(settings));
    $app.save(rec);
    return data(e);
}

// Rooms from the areas of Home Assistant: one room per area, one group per kind (adults)
function importAreas(e) {
    const who = whoOf(e);
    if (who.restricted) throw fail("not_allowed", "Not allowed.");
    const S = smart();
    const ha = S.haOf(who.familyId);
    const areas = areasOf(ha);
    const kinds = {};
    allStates(who.familyId, true).forEach(s => {
        const id = String(s && s.entity_id || "");
        const domain = id.split(".")[0];
        if (DEVICE_DOMAINS.indexOf(domain) < 0 && SCENE_DOMAINS.indexOf(domain) < 0) return;
        kinds[id] = shortState(s).k;
    });
    const rec = loadOrCreateRec(who.familyId);
    const settings = readSettings(rec);
    const have = {};
    settings.rooms.forEach(r => { have[r.name.toLowerCase()] = true; });
    let added = 0;
    areas.forEach(a => {
        if (have[a.name.toLowerCase()] || settings.rooms.length >= MAX_ROOMS) return;
        const room = { id: newId(), name: a.name, icon: guessRoomIcon(a.name), kids: false, guests: false, scenes: [], groups: [] };
        const byKind = {};
        a.e.forEach(id => {
            const k = kinds[id];
            if (!k) return;
            if (k === "scene") { if (room.scenes.length < MAX_SCENES && /^(scene|script)\./.test(id)) room.scenes.push(id); return; }
            if (k === "sensor" || k === "other") return;   // too many technical entities - the user adds them by hand
            (byKind[k] = byKind[k] || []).push(id);
        });
        KINDS.forEach(k => {
            if (byKind[k] && room.groups.length < MAX_GROUPS) room.groups.push({ id: newId(), name: "", icon: "", kind: k, devices: byKind[k].slice(0, MAX_DEVICES) });
        });
        if (!room.groups.length && !room.scenes.length) return;
        settings.rooms.push(room);
        added++;
    });
    rec.set("settings", JSON.stringify(cleanSettings(settings)));
    $app.save(rec);
    const out = data(e);
    out.added = added;
    out.areas = areas.length;
    return out;
}

// Favourites of the asking profile for one room (at most 3)
function favorites(e, body) {
    const who = whoOf(e);
    const roomId = String(body && body.room || "");
    if (!ID_RE.test(roomId)) throw fail("no_room", "The room is missing.");
    const rec = loadOrCreateRec(who.familyId);
    const settings = readSettings(rec);
    const room = settings.rooms.find(r => r.id === roomId);
    if (!room || !roomVisible(room, who)) throw fail("no_room", "Room not found.");
    const inRoom = {};
    room.groups.forEach(g => g.devices.forEach(x => { inRoom[x] = true; }));
    const list = uniqEntities(body.devices, MAX_FAV).filter(x => inRoom[x]);
    const prof = readProfiles(rec);
    const mine = prof[who.profileId] || {};
    mine.fav = mine.fav && typeof mine.fav === "object" ? mine.fav : {};
    if (list.length) mine.fav[roomId] = list; else delete mine.fav[roomId];
    prof[who.profileId] = mine;
    rec.set("profile", JSON.stringify(prof));
    $app.save(rec);
    return { fav: mine.fav };
}

// ---------------------------------------------------------------------------------------------
// Switching
// ---------------------------------------------------------------------------------------------
// One action for a list of entities: groups the entities by domain and calls one service per domain
const ON_OFF_DOMAINS = ["light", "switch", "input_boolean", "fan", "media_player", "climate", "humidifier", "siren"];
function serviceFor(domain, action, value) {
    const v = Number(value);
    switch (action) {
        case "on": return ON_OFF_DOMAINS.indexOf(domain) >= 0 ? { s: domain + ".turn_on" } : null;
        case "off": return ON_OFF_DOMAINS.indexOf(domain) >= 0 ? { s: domain + ".turn_off" } : null;
        case "open":
            if (domain === "cover") return { s: "cover.open_cover" };
            if (domain === "valve") return { s: "valve.open_valve" };
            return null;
        case "close":
            if (domain === "cover") return { s: "cover.close_cover" };
            if (domain === "valve") return { s: "valve.close_valve" };
            return null;
        case "stop": return domain === "cover" ? { s: "cover.stop_cover" } : null;
        case "position":
            return domain === "cover" && isFinite(v) ? { s: "cover.set_cover_position", d: { position: Math.max(0, Math.min(100, Math.round(v))) } } : null;
        case "brightness":
            return domain === "light" && isFinite(v) ? { s: "light.turn_on", d: { brightness_pct: Math.max(1, Math.min(100, Math.round(v))) } } : null;
        case "temperature":
            return domain === "climate" && isFinite(v) ? { s: "climate.set_temperature", d: { temperature: Math.round(v * 10) / 10 } } : null;
        case "volume":
            return domain === "media_player" && isFinite(v) ? { s: "media_player.volume_set", d: { volume_level: Math.max(0, Math.min(1, Math.round(v) / 100)) } } : null;
        case "play": return domain === "media_player" ? { s: "media_player.media_play_pause" } : null;
        case "lock": return domain === "lock" ? { s: "lock.lock" } : null;
        case "unlock": return domain === "lock" ? { s: "lock.unlock" } : null;
        case "start":
            if (domain === "vacuum") return { s: "vacuum.start" };
            if (domain === "lawn_mower") return { s: "lawn_mower.start_mowing" };
            if (domain === "scene") return { s: "scene.turn_on" };
            if (domain === "script") return { s: "script.turn_on" };
            if (domain === "button") return { s: "button.press" };
            if (domain === "input_button") return { s: "input_button.press" };
            return null;
        case "pause":
            if (domain === "vacuum") return { s: "vacuum.pause" };
            if (domain === "lawn_mower") return { s: "lawn_mower.pause" };
            return null;
        case "home":
            if (domain === "vacuum") return { s: "vacuum.return_to_base" };
            if (domain === "lawn_mower") return { s: "lawn_mower.dock" };
            return null;
        default: return null;
    }
}
const ACTIONS = ["on", "off", "open", "close", "stop", "position", "brightness", "temperature", "volume", "play", "lock", "unlock", "start", "pause", "home"];

// POST switch { devices: [entity], action, value?, room? } -> { ok, errors }
function switchDevices(e, body) {
    const who = whoOf(e);
    const action = String(body && body.action || "");
    if (ACTIONS.indexOf(action) < 0) throw fail("unknown_action", "Unknown action.");
    if (action === "unlock" && who.restricted) throw fail("not_allowed", "Not allowed.");
    const rec = loadRec(who.familyId);
    const settings = readSettings(rec);
    const allowed = allowedEntities(settings, who);
    const list = uniqEntities(body.devices, MAX_DEVICES).filter(x => allowed[x]);
    if (!list.length) throw fail("no_device", "No device found.");
    const S = smart();
    const ha = S.haOf(who.familyId);
    const byService = {};
    list.forEach(id => {
        const svc = serviceFor(id.split(".")[0], action, body.value);
        if (!svc) return;
        const key = svc.s + "|" + JSON.stringify(svc.d || {});
        (byService[key] = byService[key] || { s: svc.s, d: svc.d || {}, e: [] }).e.push(id);
    });
    const keys = Object.keys(byService);
    if (!keys.length) throw fail("not_supported", "This device cannot do that.");
    const errors = [];
    keys.forEach(k => {
        const x = byService[k];
        const parts = x.s.split(".");
        try { S.haRequest(ha, "POST", "/api/services/" + parts[0] + "/" + parts[1], Object.assign({}, x.d, { entity_id: x.e })); }
        catch (err) { errors.push(err.message); }
    });
    if (errors.length === keys.length) throw new Error(errors[0]);
    // last used devices of this profile in this room (for rooms without favourites)
    if (list.length === 1 && ID_RE.test(String(body.room || "")) && rec && action !== "start") {
        try {
            const roomId = String(body.room);
            const prof = readProfiles(rec);
            const mine = prof[who.profileId] || {};
            mine.last = mine.last && typeof mine.last === "object" ? mine.last : {};
            const before = mine.last[roomId] || [];
            const next = [list[0]].concat(before.filter(x => x !== list[0])).slice(0, MAX_FAV);
            if (JSON.stringify(next) !== JSON.stringify(before)) {
                mine.last[roomId] = next;
                prof[who.profileId] = mine;
                rec.set("profile", JSON.stringify(prof));
                $app.save(rec);
            }
        } catch (err) { /* only a convenience */ }
    }
    dropCache(who.familyId);
    return { ok: true, errors: errors };
}

// GET camera?entity=camera.x -> picture of the camera (through pinn., the token of Home Assistant stays on the server)
function camera(e, entity) {
    const who = whoOf(e);
    const id = String(entity || "");
    if (!ENTITY_RE.test(id) || id.indexOf("camera.") !== 0) throw fail("no_camera", "Not a camera.");
    const settings = readSettings(loadRec(who.familyId));
    let ok = !!allowedEntities(settings, who)[id];
    if (!ok && !who.restricted) ok = house().rolesOf(who.familyId, settings, () => allStates(who.familyId, false)).roles.bellCam === id;
    if (!ok) throw fail("not_allowed", "Not allowed.");
    return cameraPicture(who.familyId, id);
}
function cameraPicture(familyId, id) {
    const ha = smart().haOf(familyId);
    const token = String(ha.token || "").trim().replace(/^authorization\s*:\s*/i, "").replace(/^bearer\s+/i, "").replace(/^["']|["']$/g, "").replace(/\s+/g, "");
    let res;
    try {
        res = $http.send({ url: ha.url + "/api/camera_proxy/" + id, method: "GET", timeout: 10, headers: { "Authorization": "Bearer " + token } });
    } catch (err) {
        throw fail("unreachable", srvMsg("srv.haUnreachable", { url: ha.url }));
    }
    if (res.statusCode !== 200) throw fail("no_picture", "No picture (status " + res.statusCode + ").");
    let bytes = null;
    try { bytes = res.body; } catch (err) { bytes = null; }
    if (!bytes || typeof bytes === "string") throw fail("no_picture", "No picture.");
    let type = "image/jpeg";
    try {
        const h = res.headers || {};
        const t = h["Content-Type"] || h["content-type"];
        const v = Array.isArray(t) ? t[0] : t;
        if (v && /^image\/[a-z0-9.+-]+$/i.test(String(v).split(";")[0].trim())) type = String(v).split(";")[0].trim();
    } catch (err) { /* keep jpeg */ }
    return { type: type, bytes: bytes };
}

module.exports = {
    COL, KINDS, ensureSchema, kindOf, guessRoomIcon, cleanSettings, whoOf, data, states, entities, save, importAreas,
    favorites, switchDevices, camera, cameraPicture, readSettings, allStates, shortState, toNew, toFormer,
};
