// pb_hooks/pinn-homeassistant-house.js
// Not a *.pb.js -> only included via require() (pinn-homeassistant.js, pinn-homeassistant-alerts.js). Add-on "homeassistant", since 2.1.0.
//
// The picture of the house, the energy figures, the alerts and the own dashboard: their settings (cleanExtras) and the automatic
// detection of the entities behind them (detect). Home Assistant tells its energy dashboard only over a websocket, which the hooks
// cannot use - so the roles are recognised by unit, device class and name, and every role can be set by hand.
//
// Roles (settings.energy.roles: "" / missing = automatic, "off" = not shown, otherwise an entity):
//   solar, wind          power that is generated
//   grid                 power from the grid (negative = feeding in); gridOut = separate sensor for feeding in
//   battery              power of the battery (positive = discharging); batteryIn = separate sensor for charging; soc = level in %
//   car, heatpump, load  power of the wallbox, of the heat pump and of the whole house
//   bell, bellCam        doorbell and its camera
// settings.energy.invert = { grid, battery }: the sensor counts the other way round.

const ENTITY_RE = /^[a-z_]+\.[a-z0-9_]+$/;
const ID_RE = /^[a-z0-9]{4,16}$/;
const ROLES = ["solar", "wind", "grid", "gridOut", "battery", "batteryIn", "soc", "car", "heatpump", "load", "bell", "bellCam"];
const ENERGY_ROLES = ROLES.slice(0, 10);
const SLOTS = ["u1", "u2", "u3", "u4", "u5", "l1", "l2", "l3", "l4", "off"];   // windows of the house: upper floor, lower floor
const PARTS = ["pv", "wind", "battery", "wallbox", "heatpump", "grid", "garage", "door", "mower", "vacuum", "sprinkler", "people"];
const ALERTS = ["danger", "bell", "heating", "away"];
const DETECT_MS = 10 * 60000;
const DETECT_KEY = "pinnHomeAssistantRoles:";

function plain(v) { return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }

// The settings of version 2.1.0, always complete
function cleanExtras(src) {
    src = plain(src);
    const h = plain(src.house), en = plain(src.energy), al = plain(src.alerts), bo = plain(src.board);
    const house = { show: h.show !== false, rooms: {}, hide: [] };
    Object.keys(plain(h.rooms)).slice(0, 60).forEach(id => { if (ID_RE.test(id) && SLOTS.indexOf(h.rooms[id]) >= 0) house.rooms[id] = h.rooms[id]; });
    PARTS.forEach(p => { if (Array.isArray(h.hide) && h.hide.indexOf(p) >= 0) house.hide.push(p); });
    const energy = { roles: {}, invert: { grid: plain(en.invert).grid === true, battery: plain(en.invert).battery === true } };
    ROLES.forEach(r => {
        const v = String(plain(en.roles)[r] || "");
        if (v === "off" || ENTITY_RE.test(v)) energy.roles[r] = v;
    });
    // smoke, gas and water are reported from the start, everything else once it is switched on
    const alerts = {};
    ALERTS.forEach(a => { alerts[a] = al[a] === undefined ? a === "danger" : al[a] === true; });
    let url = String(bo.url || "").trim().slice(0, 300);
    if (!/^https?:\/\/[^\s"'<>\\]+$/i.test(url)) url = "";
    return { house: house, energy: energy, alerts: alerts, board: { url: url } };
}

// ---------------------------------------------------------------------------------------------
// Detection
// ---------------------------------------------------------------------------------------------
const POWER_NO = /forecast|prognos|predict|peak|max(imum)?\b|_max|rated|nominal|limit|string|mppt|phase|_l[123]\b|\bl[123]\b|reactive|apparent|blind|schein|temperat|setpoint|target|(today|heute|gestern|yesterday)/;
const CHARGE_OUT = /discharg|entlad|decharg|d[ée]charge|descarga|scarica|ontlad|roz[lł]adow/;
const CHARGE_IN = /charg|laden|ladeleist|carga|carica|opladen|[lł]adowan/;
const FEED = /export|einspeis|feed[ _-]?in|feedin|inject|injection|teruglever|vertido|immission|returned|to[ _]grid|ins?[ _]netz/;
const RULES = {
    solar: [/solar|photovolt|fotovolt|(^|[^a-z])pv([^a-z]|$)|balkonkraft|zonne|soleil/, null],
    wind: [/wind[ _-]?(turbine|rad|kraft|power|generator|leistung)|[ée]olien/, null],
    grid: [/(^|[^a-z])(grid|netz|mains|utility)|smart[ _-]?meter|stromz[aä]e?hler|hausanschluss|netzbezug|(^|[^a-z])p1([^a-z]|$)/, FEED],
    car: [/wall[ _-]?box|(^|[^a-z])ev([^a-z]|$)|go[ _-]?e[ _-]?charger|easee|zaptec|open[ _-]?wb|keba|ladestation|car[ _]charg|evcc/, null],
    heatpump: [/heat[ _-]?pump|w(ä|ae)rmepumpe|warmtepomp|pompe [aà] chaleur/, null],
    load: [/(house|home|haus)[ _-]?(consumption|load|power|verbrauch|leistung)|hausverbrauch|load[ _]power|total[ _]load|huisverbruik/, null],
};
const STORAGE = /batter|akku|speicher|power[ _]?wall|storage/;
const HOME_STORAGE = /speicher|power[ _]?wall|storage|home[ _-]?batter|haus[ _-]?(batterie|akku)|state[ _]of[ _]charge|(^|[^a-z])soc([^a-z]|$)|ladestand/;
const BELL = /door[ _-]?bell|klingel|t(ü|ue)rklingel|sonnette|timbre|campanello|deurbel|ring[ _-]?klokke|dzwonek|zvonek|дверной звонок/;
const DOOR = /front|haust|eingang|entr|door|t(ü|ue)r|klingel|bell|porch|voordeur/;

function hay(s) { return (String(s.entity_id || "") + " " + String((s.attributes || {}).friendly_name || "")).toLowerCase(); }
function shortest(list) { return list.length ? list.slice().sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0] : ""; }

// list = answer of /api/states -> { role: entity }
function detect(list) {
    const found = {}, add = (role, id) => { (found[role] = found[role] || []).push(id); };
    (Array.isArray(list) ? list : []).forEach(s => {
        const id = String(s && s.entity_id || "");
        const domain = id.split(".")[0];
        const a = (s && s.attributes) || {};
        if (domain === "sensor") {
            const unit = String(a.unit_of_measurement || "");
            const h = hay(s);
            if (/^(W|kW|MW)$/.test(unit)) {
                if (POWER_NO.test(h)) return;
                if (STORAGE.test(h)) {
                    if (CHARGE_OUT.test(h)) add("batteryOut", id);
                    else if (CHARGE_IN.test(h)) add("batteryIn", id);
                    else add("battery", id);
                    return;
                }
                if (FEED.test(h) && !RULES.solar[0].test(h)) { add("gridOut", id); return; }
                for (const role of ["car", "heatpump", "wind", "solar", "load", "grid"]) {
                    if (RULES[role][0].test(h)) { add(role, id); return; }
                }
            } else if (unit === "%" && a.device_class === "battery" && HOME_STORAGE.test(h) && !/phone|iphone|ipad|tablet|watch|handy|pixel/.test(h)) add("soc", id);
        } else if (domain === "event" || domain === "binary_sensor") {
            if (a.device_class === "doorbell" || BELL.test(hay(s))) add("bell", id);
        } else if (domain === "camera") {
            add(BELL.test(hay(s)) ? "bellCam" : DOOR.test(hay(s)) ? "doorCam" : "cam", id);
        }
    });
    const out = {};
    ["solar", "wind", "grid", "gridOut", "soc", "car", "heatpump", "load"].forEach(r => { if (found[r]) out[r] = shortest(found[r]); });
    // charging and discharging as two sensors only count together, otherwise the one signed sensor
    if (found.batteryOut && found.batteryIn) { out.battery = shortest(found.batteryOut); out.batteryIn = shortest(found.batteryIn); }
    else if (found.battery) out.battery = shortest(found.battery);
    if (found.bell) {
        out.bell = shortest(found.bell.filter(x => x.indexOf("event.") === 0)) || shortest(found.bell);
        const cam = shortest(found.bellCam || []) || shortest(found.doorCam || []);
        if (cam) out.bellCam = cam;
    }
    return out;
}

// Roles of a family: set by hand > detected (the detection is kept for ten minutes); getStates() is only called when needed
function rolesOf(familyId, extras, getStates) {
    let auto = null;
    try {
        const c = JSON.parse(String($app.store().get(DETECT_KEY + familyId) || "null"));
        if (c && c.t > Date.now() - DETECT_MS) auto = c.r;
    } catch (e) { auto = null; }
    if (!auto) {
        const list = getStates();
        auto = detect(list);
        // an empty answer (Home Assistant is just starting) is not kept
        if (list && list.length > 20) { try { $app.store().set(DETECT_KEY + familyId, JSON.stringify({ t: Date.now(), r: auto })); } catch (e) { /* detect again */ } }
    }
    const roles = {};
    ROLES.forEach(r => {
        const own = extras.energy.roles[r];
        if (own === "off") return;
        // the second sensor of a pair only counts with its detected partner
        if (!own && r === "batteryIn" && extras.energy.roles.battery) return;
        if (!own && r === "gridOut" && extras.energy.roles.grid) return;
        const id = own || auto[r];
        if (id) roles[r] = id;
    });
    return { roles: roles, auto: auto };
}

module.exports = { ROLES, ENERGY_ROLES, SLOTS, PARTS, ALERTS, cleanExtras, detect, rolesOf };
