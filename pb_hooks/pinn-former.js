// pb_hooks/pinn-former.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Former (German) names of stored DATA, since 2.0.0 (stage D2). The database itself uses English everywhere:
//   - area names       (family_areas.area: "rezepte" -> "recipes" …)
//   - fixed values     (profiles.role "gast" -> "guest", error_log.level "fehler" -> "error", funds.kind,
//                       household_history.status, error_log.area, banner_images.kind, the dashboard background)
//   - keys of JSON data (push settings, design settings, dashboard background, waste calendar, SOS, residence,
//                       smart home, the key "wohnform" of the settings area)
// Since stage E1 the app speaks English as well. This module still translates for the FORMER route addresses and
// for requests without the header of the 2.0 app (pinn-routes.js former()): toFormer…() for their answers, toNew…() for
// requests. It also reads stored data with either name (old backups, old data exports, add-ons not adapted to 2.0).
//
// Spec of a data domain: { keys: { former: new }, values: { newKey: { former: new } },
//                          children: { newKey: spec }, each: { newKey: spec } (lists / maps of objects) }
// "each" on an array: every entry; on an object: every value (e.g. belegt: { "<device>": { bis, … } }).

// ---------------------------------------------------------------------------------------------
// Area names (family_areas.area)
// ---------------------------------------------------------------------------------------------
const AREA_NAMES = {
    rezepte: "recipes", essensplan: "meal_plan", einkauf: "shopping", vorrat: "pantry", pinnwand: "pinboard",
    listen: "lists", schule: "school", haustiere: "pets", ausleihe: "loans", abstimmung: "polls", zuhause: "home",
    mitglieder: "members", notfall: "emergency", einstellungen: "settings", aufgaben: "tasks", haushalt: "household",
    kalender: "calendar",
};

// ---------------------------------------------------------------------------------------------
// Fixed values of fields: [collection, field, { former: new }]
// ---------------------------------------------------------------------------------------------
const ROLE = { hauptadmin: "main_admin", mitglied: "member", gast: "guest" };
const LEVEL = { fehler: "error", warnung: "warning" };
const LOG_AREA = { muell: "waste", anmeldung: "sign_in", sicherheit: "security" };
const FUND_KIND = { haushalt: "household", privat: "private", gemeinsam: "shared", familie: "family" };
const HISTORY_STATUS = { erledigt: "done", offen: "open", uebersprungen: "skipped", verpasst: "missed" };
const BANNER_KIND = { bild: "image", klassisch: "classic" };
const BACKGROUND_KIND = { farbe: "color", verlauf: "gradient", bild: "image" };
const HOUSING = { familie: "family", wg: "shared_flat" };
// Values of route requests and answers (since 2.0.0 stage F1; the former values are still accepted, a former route
// address gets them back)
const DIAGNOSIS_STEP = { profil: "profile", liste: "list", umzug: "migration", gruppe: "group", kasse: "fund", antwort: "answer" };
const DIAGNOSIS_OWNER = { du: "you", andere: "others" };
const DIAGNOSIS_TYPE = { liste: "list" };
const ERRORLOG_CLEAR = { alle: "all", behoben: "fixed" };
const ZIP_PLAN = { neu: "new", reparatur: "repair", aelter: "older" };
const WEATHER_SOURCE = { klima: "climate", prognose: "forecast" };
// A position of the SOS (from the browser or from the add-on "Location"): { lat, lon, accuracy, time, battery, speed }
const SOS_POS = { genau: "accuracy", zeit: "time", akku: "battery", tempo: "speed" };
const VALUE_FIELDS = [
    ["profiles", "role", ROLE],
    ["error_log", "level", LEVEL],
    ["error_log", "area", LOG_AREA],
    ["funds", "kind", FUND_KIND],
    ["household_history", "status", HISTORY_STATUS],
    ["banner_images", "kind", BANNER_KIND],
];
const VALUES = { role: ROLE, level: LEVEL, logArea: LOG_AREA, fundKind: FUND_KIND, historyStatus: HISTORY_STATUS,
    bannerKind: BANNER_KIND, backgroundKind: BACKGROUND_KIND, housing: HOUSING,
    diagnosisStep: DIAGNOSIS_STEP, diagnosisOwner: DIAGNOSIS_OWNER, diagnosisType: DIAGNOSIS_TYPE, errorLogClear: ERRORLOG_CLEAR, zipPlan: ZIP_PLAN, weatherSource: WEATHER_SOURCE };

// ---------------------------------------------------------------------------------------------
// Keys of JSON data
// ---------------------------------------------------------------------------------------------
const DATA = {
    // profiles.push_settings
    push: { keys: { termine: "events", vorlauf: "lead", ohneZuweisung: "unassigned", tagesuebersicht: "dailySummary",
        uhrzeit: "summaryTime", tagesHaushalt: "dailyHousehold", zuweisungen: "assignments", alleErledigt: "allDone",
        kindAufgabe: "kidTask", kindAlle: "kidAllDone", pwAlle: "boardAll", pwMich: "boardMe", pwAntworten: "boardReplies",
        pwErinnerung: "boardReminder", vorrat: "pantry", muell: "waste", muellZeit: "wasteTime" } },
    // profiles.design_settings
    design: { keys: { werte: "values", stand: "revision" } },
    // dashboard_backgrounds.style
    // (gradient presets English since stage F2: "morgen" -> "dawn" …, pinn-vocab.js)
    background: { keys: { art: "kind", farbe: "color", verlauf: "gradient", abdunkeln: "dim" },
        values: { kind: BACKGROUND_KIND, gradient: require(`${__hooks}/pinn-vocab.js`).VOCAB.gradient } },
    // waste_calendars.data
    waste: {
        keys: { quelle: "source", termine: "events", arten: "kinds", ausgeblendet: "hidden", anzeigen: "show", stand: "revision",
            geprueft: "checked", fehler: "error", von: "by" },
        children: { source: { keys: { art: "kind", anbieter: "provider", titel: "title", adresse: "address", dateiname: "fileName" },
            values: { kind: { datei: "file" } } } },
        each: { kinds: { keys: { farbe: "color", anzahl: "count" } } },
    },
    // sos_alarms.data
    sos: {
        keys: { alarme: "alarms" },
        each: { alarms: { keys: { geraet: "device", zeit: "time", letzte: "last", adresse: "address", quelle: "source",
            anzahl: "count", meldungen: "reports", ende: "end" },
            children: { end: { keys: { zeit: "time", wer: "who", von: "by" } }, pos: { keys: SOS_POS } } } },
    },
    // residence.data
    residence: {
        keys: { titel: "title", zusatz: "addition", adresse: "address", ort: "city", plz: "postcode", land: "country",
            bundesland: "state", bundeslandName: "stateName", kalender: "calendar", von: "by", stand: "revision" },
        children: { calendar: { keys: { feiertage: "holidays", ferien: "schoolHolidays" } } },
    },
    // smarthome_credentials.data
    smarthome: {
        keys: { abruf: "fetched", abrufAnzahl: "fetchCount", belegt: "busy", schlange: "queue", pflanzen: "plants", aus: "off",
            haLauf: "haRun", haLaufInfo: "haRunInfo", haFehler: "haErrors", wartend: "waiting" },
        each: {
            busy: { keys: { bis: "until", aktion: "action", seit: "since", fertig: "finished", fehler: "error" },
                children: { pending: { keys: { versuche: "attempts" } } } },
            queue: { keys: { versuche: "attempts" } },
            off: { keys: { aktion: "action" } },
            waiting: { keys: { aktion: "action", geraet: "device", aufgabe: "task", ab: "from", zustand: "state" } },
        },
    },
    // smarthome_credentials.ha
    smarthomeHa: { keys: { ort: "location" } },
    // family_areas.data of the area "settings"
    settings: { keys: { wohnform: "housing" }, values: { housing: HOUSING } },
    // Answers of the AI (stage E2; not stored – only for the former route addresses, e.g. add-ons not adapted to 2.0)
    aiRecipe: { keys: { bild: "image", quelle: "source", modell: "model" } },
    aiMeter: { keys: { stand: "reading", nummer: "number", sicher: "confidence", hinweis: "note", modell: "model" } },
    aiPack: { keys: { staerke: "strength", packung: "packSize", einheit: "unit", rezeptpflichtig: "prescription", verfall: "expiry",
        hinweis: "note", modell: "model" } },
    aiTimetable: {
        keys: { zeiten: "times", stunden: "lessons", hinweis: "note", modell: "model" },
        each: { times: { keys: { von: "from", bis: "until" } }, lessons: { keys: { tag: "day", stunde: "period", fach: "subject", raum: "room" } } },
    },
    aiLetter: {
        keys: { titel: "title", absender: "sender", aktion: "action", frist: "deadline", betrag: "amount", zusammenfassung: "summary",
            schliesstage: "closures", hinweis: "note", modell: "model" },
        values: { action: require(`${__hooks}/pinn-vocab.js`).VOCAB.letterAction },
        each: { closures: { keys: { von: "from", bis: "until", grund: "reason" } } },
    },
};

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
function own(map, key) { return !!map && Object.prototype.hasOwnProperty.call(map, key); }
function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function invert(map) {
    const out = {};
    Object.keys(map || {}).forEach(k => { out[map[k]] = k; });
    return out;
}
// Area name of either kind -> the English name ("" if unknown)
function area(name) {
    const n = String(name || "");
    if (own(AREA_NAMES, n)) return AREA_NAMES[n];
    return n;
}
// English area name -> the former name (former route addresses, add-ons not adapted to 2.0)
function formerArea(name) {
    const n = String(name || "");
    const back = invert(AREA_NAMES);
    return own(back, n) ? back[n] : n;
}
// A value of a fixed set (VALUES[kind]) -> English; unknown values stay
function value(kind, v) {
    const map = VALUES[kind] || {};
    return (typeof v === "string" && own(map, v)) ? map[v] : v;
}
function formerValue(kind, v) {
    const back = invert(VALUES[kind] || {});
    return (typeof v === "string" && own(back, v)) ? back[v] : v;
}
// Converts the keys of a data object (deep copy of the parts the spec names). direction: "new" | "former"
function convert(spec, src, direction) {
    if (!spec || !isObj(src)) return src;
    const keys = direction === "former" ? invert(spec.keys) : (spec.keys || {});
    const out = {};
    const present = Object.keys(src);   // enumerable keys only (withFormer getters do not count)
    present.forEach(k => {
        // a key that exists with both names: the one of the target direction wins
        const target = own(keys, k) ? keys[k] : k;
        if (target !== k && present.indexOf(target) >= 0) return;
        out[target] = src[k];
    });
    // the specs name the new keys – look them up with the name they have in "out"
    Object.keys(spec.values || {}).forEach(n => {
        const k = direction === "former" ? formerKey(spec.keys, n) : n;
        if (!own(out, k)) return;
        const map = direction === "former" ? invert(spec.values[n]) : spec.values[n];
        if (typeof out[k] === "string" && own(map, out[k])) out[k] = map[out[k]];
    });
    Object.keys(spec.children || {}).forEach(n => {
        const k = direction === "former" ? formerKey(spec.keys, n) : n;
        if (isObj(out[k])) out[k] = convert(spec.children[n], out[k], direction);
    });
    Object.keys(spec.each || {}).forEach(n => {
        const k = direction === "former" ? formerKey(spec.keys, n) : n;
        const v = out[k];
        if (Array.isArray(v)) out[k] = v.map(x => (isObj(x) ? convert(spec.each[n], x, direction) : x));
        else if (isObj(v)) {
            const m = {};
            Object.keys(v).forEach(id => { m[id] = isObj(v[id]) ? convert(spec.each[n], v[id], direction) : v[id]; });
            out[k] = m;
        }
    });
    return out;
}
function invertKey(keys, n) {
    const back = invert(keys || {});
    return own(back, n) ? back[n] : n;
}
function formerKey(keys, n) { return invertKey(keys, n); }
// Stored data (either names) -> English keys and values
function toNew(domain, data) { return inner(domain, convert(DATA[domain], data, "new"), "new"); }
// English data -> the former keys and values (answers through a former route address)
function toFormer(domain, data) { return inner(domain, convert(DATA[domain], data, "former"), "former"); }
// The values of the personal design (language, region, money format …) follow pinn-vocab.js DESIGN (since stage F2c)
function inner(domain, data, dir) {
    if (domain !== "design" || !isObj(data)) return data;
    const k = dir === "new" ? "values" : "werte";
    if (!isObj(data[k])) return data;
    const v = dir === "new" ? vocab().designToNew(data[k]) : vocab().designToFormer(data[k]);
    if (v === data[k]) return data;
    const out = Object.assign({}, data);
    out[k] = v;
    return out;
}
// A key of a domain (top level): former -> new / new -> former
function key(domain, k) { const m = (DATA[domain] || {}).keys || {}; return own(m, k) ? m[k] : k; }
function formerKeyOf(domain, k) { return invertKey((DATA[domain] || {}).keys, k); }
// Does the data still contain a former key (top level or below)? -> true
function hasFormer(domain, data) {
    if (!isObj(data)) return false;
    return JSON.stringify(toNew(domain, data)) !== JSON.stringify(data);
}

// Adds the former top-level keys as read-only, NOT enumerable getters (JSON, Object.keys and storing ignore them):
// for objects that add-ons not adapted to 2.0 read with the former names (e.g. readDesign(u).werte). Changes obj.
function withFormer(domain, obj) {
    if (!isObj(obj)) return obj;
    const keys = (DATA[domain] || {}).keys || {};
    Object.keys(keys).forEach(old => {
        const newName = keys[old];
        if (own(obj, old)) return;
        try { Object.defineProperty(obj, old, { configurable: true, enumerable: false, get() { return obj[newName]; } }); } catch (e) { /* frozen */ }
    });
    return obj;
}

// Area data at the border: { key: value } of an area -> the former keys/values (answers through a former route address,
// add-ons not adapted to 2.0). Since stage F2 also the stored vocabulary inside the area data (pinn-vocab.js: waste
// kinds, categories, list types …).
function vocab() { return require(`${__hooks}/pinn-vocab.js`); }
function areaDataToFormer(areaName, data) {
    const d = vocab().areaDataToFormer(data);
    return area(areaName) === "settings" ? toFormer("settings", d) : d;
}
function areaDataToNew(areaName, data) {
    const d = vocab().areaDataToNew(data);
    return area(areaName) === "settings" ? toNew("settings", d) : d;
}
// Key lists of an area (the app is told which keys belong to which area)
function areaKeysToFormer(areaName, keys) {
    if (area(areaName) !== "settings") return keys;
    return (keys || []).map(k => formerKeyOf("settings", k));
}

module.exports = {
    AREA_NAMES, VALUE_FIELDS, VALUES, DATA,
    area, formerArea, value, formerValue, toNew, toFormer, key, formerKeyOf, hasFormer, withFormer,
    areaDataToFormer, areaDataToNew, areaKeysToFormer,
};
