// pb_hooks/pinn-homeassistant.js
// Not a *.pb.js -> NOT loaded automatically as a hook, only included via require() (routes in homeassistant.pb.js).
// Add-on "homeassistant" (since add-on 1.0.0 / pinn. 1.191.0): a dashboard for Home Assistant in the style of pinn.
//
// Rooms hold groups, a group holds devices of ONE kind (lights, sockets, shutters, locks, cameras, sensors …). The kind of a
// device comes from its domain and device class in Home Assistant (kindOf). A group switch is "on" as soon as one device is on;
// switching it off switches every device of the group off.
//
// Data per family: locked collection "homeassistant" (only reachable through homeassistant.pb.js):
//   familie
//   einstellungen = { v: 1, raeume: [{ id, name, icon, kinder, gaeste, szenen: [entity],
//                                     gruppen: [{ id, name, icon, art, geraete: [entity] }] }], szenen: [entity] }
//   profile       = { "<profile id>": { fav: { "<room id>": [entity] }, last: { "<room id>": [entity] } } }
// The access to Home Assistant itself (address + token) stays in pinn. (pinn-smarthome.js, collection "smarthome_zugaenge").
//
// Rights: adults (no guests, no children) see every room and may change rooms and groups. Guests see only rooms with
// "gaeste: true", children (child lock / kids' page / role child) only rooms with "kinder: true" - and they may only switch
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

// Kinds of devices and the domains they come from (same ids as HA_KINDS in js/homeassistant.js)
const KINDS = ["licht", "steckdose", "schalter", "ventilator", "klima", "rollladen", "garage", "schloss", "kamera", "medien",
    "sauger", "maeher", "fenster", "bewegung", "melder", "temperatur", "feuchte", "sensor", "sonstiges"];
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

// Kind of a device from its domain and device class
function kindOf(domain, dc) {
    const c = String(dc || "");
    switch (domain) {
        case "light": return "licht";
        case "switch": return c === "outlet" ? "steckdose" : "schalter";
        case "input_boolean": return "schalter";
        case "fan": return "ventilator";
        case "climate": return "klima";
        case "cover": return (c === "garage" || c === "gate" || c === "door") ? "garage" : "rollladen";
        case "lock": return "schloss";
        case "camera": return "kamera";
        case "media_player": return "medien";
        case "vacuum": return "sauger";
        case "lawn_mower": return "maeher";
        case "binary_sensor":
            if (/^(door|window|opening|garage_door)$/.test(c)) return "fenster";
            if (/^(motion|occupancy|presence)$/.test(c)) return "bewegung";
            if (/^(smoke|gas|carbon_monoxide|moisture|safety|heat)$/.test(c)) return "melder";
            return "sensor";
        case "sensor":
            if (c === "temperature") return "temperatur";
            if (c === "humidity") return "feuchte";
            return "sensor";
        default: return "sonstiges";
    }
}

// ---------------------------------------------------------------------------------------------
// Collection "homeassistant" (one record per family)
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if (findCol(COL)) return;
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "familie", type: "text", max: 40, required: true },
                { name: "einstellungen", type: "text", max: 300000 },
                { name: "profile", type: "text", max: 100000 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_homeassistant_familie` ON `" + COL + "` (`familie`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[HomeAssistant] Sammlung \"" + COL + "\" angelegt.");
    } catch (err) {
        console.log("[HomeAssistant] Konnte Sammlung nicht anlegen: " + err.message);
    }
}
function loadRec(familyId) {
    if (!familyId || !findCol(COL)) return null;
    try { return $app.findFirstRecordByFilter(COL, "familie = {:f}", { f: String(familyId) }); } catch (e) { return null; }
}
function loadOrCreateRec(familyId) {
    if (!familyId) throw new Error("Keine Familie.");
    ensureSchema();
    let rec = loadRec(familyId);
    if (!rec) {
        rec = new Record(findCol(COL));
        rec.set("familie", String(familyId));
        rec.set("einstellungen", "{}");
        rec.set("profile", "{}");
    }
    return rec;
}

// Settings as stored (always complete and clean)
function cleanSettings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const out = { v: 1, raeume: [], szenen: uniqEntities(src.szenen, MAX_SCENES) };
    const seenRooms = {};
    (Array.isArray(src.raeume) ? src.raeume : []).slice(0, MAX_ROOMS).forEach(r => {
        if (!r || typeof r !== "object") return;
        let id = String(r.id || "");
        if (!ID_RE.test(id) || seenRooms[id]) id = newId();
        seenRooms[id] = true;
        const room = {
            id: id,
            name: cleanText(r.name, 40),
            icon: cleanIcon(r.icon),
            kinder: r.kinder === true,
            gaeste: r.gaeste === true,
            szenen: uniqEntities(r.szenen, MAX_SCENES),
            gruppen: [],
        };
        const seenGroups = {};
        (Array.isArray(r.gruppen) ? r.gruppen : []).slice(0, MAX_GROUPS).forEach(g => {
            if (!g || typeof g !== "object") return;
            let gid = String(g.id || "");
            if (!ID_RE.test(gid) || seenGroups[gid]) gid = newId();
            seenGroups[gid] = true;
            room.gruppen.push({
                id: gid,
                name: cleanText(g.name, 40),
                icon: cleanIcon(g.icon),
                art: KINDS.indexOf(g.art) >= 0 ? g.art : "sonstiges",
                geraete: uniqEntities(g.geraete, MAX_DEVICES),
            });
        });
        out.raeume.push(room);
    });
    return out;
}
function readSettings(rec) {
    return cleanSettings(parseObj(rec ? rec.getString("einstellungen") : "{}"));
}
function readProfiles(rec) {
    return parseObj(rec ? rec.getString("profile") : "{}");
}

// ---------------------------------------------------------------------------------------------
// Who asks: adult, guest or child
// ---------------------------------------------------------------------------------------------
function whoOf(e) {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const user = e.auth;
    const out = { familyId: lib.familyOf(e), profileId: user ? String(user.id) : "", guest: lib.isGuest(e), child: false, admin: lib.isAdmin(e) };
    if (!out.guest && !out.admin && user) {
        try {
            const mid = user.getString("mitglied");
            if (mid) {
                const dash = require(`${__hooks}/pinn-dashboard.js`);
                const m = dash.membersOf(user.getString("familie")).find(x => x && x.id === mid);
                if (m) out.child = !!(m.childLock || dash.memberKidsOnly(m) || require(`${__hooks}/pinn-push.js`).isChildMember(m));
            }
        } catch (err) { /* treat as adult */ }
    }
    out.restricted = out.guest || out.child;
    return out;
}
function roomVisible(room, who) {
    if (!who.restricted) return true;
    return who.guest ? room.gaeste === true : room.kinder === true;
}
// Entities the asking profile may see and switch: devices of its rooms, scenes of its rooms, the global scenes (adults)
function allowedEntities(settings, who) {
    const set = {};
    settings.raeume.forEach(r => {
        if (!roomVisible(r, who)) return;
        r.szenen.forEach(x => { set[x] = true; });
        r.gruppen.forEach(g => g.geraete.forEach(x => { set[x] = true; }));
    });
    if (!who.restricted) settings.szenen.forEach(x => { set[x] = true; });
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
    ATTRS.forEach(k => { if (a[k] !== undefined && a[k] !== null && typeof a[k] !== "object") out.a[k] = a[k]; });
    if (SCENE_DOMAINS.indexOf(domain) >= 0) out.k = "szene";
    return out;
}

// GET daten: settings (only the visible rooms), own favourites and last used, rights
function daten(e) {
    const who = whoOf(e);
    const rec = loadRec(who.familyId);
    const settings = readSettings(rec);
    const mine = readProfiles(rec)[who.profileId] || {};
    const raeume = settings.raeume.filter(r => roomVisible(r, who));
    return {
        verbunden: haConnected(who.familyId),
        einstellungen: { v: 1, raeume: raeume, szenen: who.restricted ? [] : settings.szenen },
        mein: { fav: mine.fav && typeof mine.fav === "object" ? mine.fav : {}, last: mine.last && typeof mine.last === "object" ? mine.last : {} },
        darf: { bearbeiten: !who.restricted, aufsperren: !who.restricted },
        eingeschraenkt: who.restricted,
    };
}

// GET zustaende: states of all devices the profile may see
function zustaende(e, fresh) {
    const who = whoOf(e);
    const settings = readSettings(loadRec(who.familyId));
    const allowed = allowedEntities(settings, who);
    const map = {};
    allStates(who.familyId, !!fresh).forEach(s => {
        const id = String(s && s.entity_id || "");
        if (allowed[id]) map[id] = shortState(s);
    });
    Object.keys(allowed).forEach(id => { if (!map[id]) map[id] = { s: "missing", n: id, d: id.split(".")[0], k: "sonstiges", a: {} }; });
    return { zeit: new Date().toISOString(), e: map };
}

// GET entitaeten (adults, editor): every device and scene of Home Assistant with its kind and area
function entitaeten(e) {
    const who = whoOf(e);
    if (who.restricted) throw new Error("Nicht erlaubt.");
    const S = smart();
    const ha = S.haOf(who.familyId);
    const areaOf = {};
    const areas = areasOf(ha);
    areas.forEach(a => a.e.forEach(id => { if (!areaOf[id]) areaOf[id] = a.name; }));
    const out = [];
    allStates(who.familyId, true).forEach(s => {
        const id = String(s && s.entity_id || "");
        const domain = id.split(".")[0];
        if (DEVICE_DOMAINS.indexOf(domain) < 0 && SCENE_DOMAINS.indexOf(domain) < 0) return;
        const x = shortState(s);
        out.push({ id: id, name: x.n, k: x.k, s: x.s, bereich: areaOf[id] || "" });
    });
    out.sort((a, b) => a.name.localeCompare(b.name));
    return { entitaeten: out.slice(0, 3000), bereiche: areas.map(a => a.name) };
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
function speichern(e, body) {
    const who = whoOf(e);
    if (who.restricted) throw new Error("Nicht erlaubt.");
    const rec = loadOrCreateRec(who.familyId);
    const settings = cleanSettings(body && body.einstellungen);
    rec.set("einstellungen", JSON.stringify(settings));
    $app.save(rec);
    return daten(e);
}

// Rooms from the areas of Home Assistant: one room per area, one group per kind (adults)
function bereicheUebernehmen(e) {
    const who = whoOf(e);
    if (who.restricted) throw new Error("Nicht erlaubt.");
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
    settings.raeume.forEach(r => { have[r.name.toLowerCase()] = true; });
    let added = 0;
    areas.forEach(a => {
        if (have[a.name.toLowerCase()] || settings.raeume.length >= MAX_ROOMS) return;
        const room = { id: newId(), name: a.name, icon: guessRoomIcon(a.name), kinder: false, gaeste: false, szenen: [], gruppen: [] };
        const byKind = {};
        a.e.forEach(id => {
            const k = kinds[id];
            if (!k) return;
            if (k === "szene") { if (room.szenen.length < MAX_SCENES && /^(scene|script)\./.test(id)) room.szenen.push(id); return; }
            if (k === "sensor" || k === "sonstiges") return;   // too many technical entities - the user adds them by hand
            (byKind[k] = byKind[k] || []).push(id);
        });
        KINDS.forEach(k => {
            if (byKind[k] && room.gruppen.length < MAX_GROUPS) room.gruppen.push({ id: newId(), name: "", icon: "", art: k, geraete: byKind[k].slice(0, MAX_DEVICES) });
        });
        if (!room.gruppen.length && !room.szenen.length) return;
        settings.raeume.push(room);
        added++;
    });
    rec.set("einstellungen", JSON.stringify(cleanSettings(settings)));
    $app.save(rec);
    const out = daten(e);
    out.neu = added;
    out.bereiche = areas.length;
    return out;
}

// Favourites of the asking profile for one room (at most 3)
function favoriten(e, body) {
    const who = whoOf(e);
    const roomId = String(body && body.raum || "");
    if (!ID_RE.test(roomId)) throw new Error("Raum fehlt.");
    const rec = loadOrCreateRec(who.familyId);
    const settings = readSettings(rec);
    const room = settings.raeume.find(r => r.id === roomId);
    if (!room || !roomVisible(room, who)) throw new Error("Raum nicht gefunden.");
    const inRoom = {};
    room.gruppen.forEach(g => g.geraete.forEach(x => { inRoom[x] = true; }));
    const list = uniqEntities(body.geraete, MAX_FAV).filter(x => inRoom[x]);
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
function serviceFor(domain, aktion, wert) {
    const v = Number(wert);
    switch (aktion) {
        case "an": return ON_OFF_DOMAINS.indexOf(domain) >= 0 ? { s: domain + ".turn_on" } : null;
        case "aus": return ON_OFF_DOMAINS.indexOf(domain) >= 0 ? { s: domain + ".turn_off" } : null;
        case "auf":
            if (domain === "cover") return { s: "cover.open_cover" };
            if (domain === "valve") return { s: "valve.open_valve" };
            return null;
        case "zu":
            if (domain === "cover") return { s: "cover.close_cover" };
            if (domain === "valve") return { s: "valve.close_valve" };
            return null;
        case "stopp": return domain === "cover" ? { s: "cover.stop_cover" } : null;
        case "position":
            return domain === "cover" && isFinite(v) ? { s: "cover.set_cover_position", d: { position: Math.max(0, Math.min(100, Math.round(v))) } } : null;
        case "hell":
            return domain === "light" && isFinite(v) ? { s: "light.turn_on", d: { brightness_pct: Math.max(1, Math.min(100, Math.round(v))) } } : null;
        case "temperatur":
            return domain === "climate" && isFinite(v) ? { s: "climate.set_temperature", d: { temperature: Math.round(v * 10) / 10 } } : null;
        case "lautstaerke":
            return domain === "media_player" && isFinite(v) ? { s: "media_player.volume_set", d: { volume_level: Math.max(0, Math.min(1, Math.round(v) / 100)) } } : null;
        case "play": return domain === "media_player" ? { s: "media_player.media_play_pause" } : null;
        case "zusperren": return domain === "lock" ? { s: "lock.lock" } : null;
        case "aufsperren": return domain === "lock" ? { s: "lock.unlock" } : null;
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
        case "heim":
            if (domain === "vacuum") return { s: "vacuum.return_to_base" };
            if (domain === "lawn_mower") return { s: "lawn_mower.dock" };
            return null;
        default: return null;
    }
}
const ACTIONS = ["an", "aus", "auf", "zu", "stopp", "position", "hell", "temperatur", "lautstaerke", "play", "zusperren", "aufsperren", "start", "pause", "heim"];

// POST schalten { geraete: [entity], aktion, wert?, raum? } -> { ok, e: { entity: state } }
function schalten(e, body) {
    const who = whoOf(e);
    const aktion = String(body && body.aktion || "");
    if (ACTIONS.indexOf(aktion) < 0) throw new Error("Unbekannte Aktion.");
    if (aktion === "aufsperren" && who.restricted) throw new Error("Nicht erlaubt.");
    const rec = loadRec(who.familyId);
    const settings = readSettings(rec);
    const allowed = allowedEntities(settings, who);
    const list = uniqEntities(body.geraete, MAX_DEVICES).filter(x => allowed[x]);
    if (!list.length) throw new Error("Kein Gerät gefunden.");
    const S = smart();
    const ha = S.haOf(who.familyId);
    const byService = {};
    list.forEach(id => {
        const svc = serviceFor(id.split(".")[0], aktion, body.wert);
        if (!svc) return;
        const key = svc.s + "|" + JSON.stringify(svc.d || {});
        (byService[key] = byService[key] || { s: svc.s, d: svc.d || {}, e: [] }).e.push(id);
    });
    const keys = Object.keys(byService);
    if (!keys.length) throw new Error("Das kann dieses Gerät nicht.");
    const fehler = [];
    keys.forEach(k => {
        const x = byService[k];
        const parts = x.s.split(".");
        try { S.haRequest(ha, "POST", "/api/services/" + parts[0] + "/" + parts[1], Object.assign({}, x.d, { entity_id: x.e })); }
        catch (err) { fehler.push(err.message); }
    });
    if (fehler.length === keys.length) throw new Error(fehler[0]);
    // last used devices of this profile in this room (for rooms without favourites)
    if (list.length === 1 && ID_RE.test(String(body.raum || "")) && rec && aktion !== "start") {
        try {
            const roomId = String(body.raum);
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
    return { ok: true, fehler: fehler };
}

// GET kamera?entity=camera.x -> picture of the camera (through pinn., the token of Home Assistant stays on the server)
function kamera(e, entity) {
    const who = whoOf(e);
    const id = String(entity || "");
    if (!ENTITY_RE.test(id) || id.indexOf("camera.") !== 0) throw new Error("Keine Kamera.");
    const settings = readSettings(loadRec(who.familyId));
    if (!allowedEntities(settings, who)[id]) throw new Error("Nicht erlaubt.");
    const ha = smart().haOf(who.familyId);
    const token = String(ha.token || "").trim().replace(/^authorization\s*:\s*/i, "").replace(/^bearer\s+/i, "").replace(/^["']|["']$/g, "").replace(/\s+/g, "");
    let res;
    try {
        res = $http.send({ url: ha.url + "/api/camera_proxy/" + id, method: "GET", timeout: 10, headers: { "Authorization": "Bearer " + token } });
    } catch (err) {
        throw new Error("Home Assistant nicht erreichbar.");
    }
    if (res.statusCode !== 200) throw new Error("Kein Bild (Status " + res.statusCode + ").");
    let bytes = null;
    try { bytes = res.body; } catch (err) { bytes = null; }
    if (!bytes || typeof bytes === "string") throw new Error("Kein Bild.");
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
    COL, KINDS, ensureSchema, kindOf, guessRoomIcon, cleanSettings, whoOf, daten, zustaende, entitaeten, speichern, bereicheUebernehmen,
    favoriten, schalten, kamera,
};
