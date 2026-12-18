// pb_hooks/pinn-routes.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// English routes since 2.0.0 (stage E). Every route that had a German address keeps it as a second address:
//   ["/api/pinn/areas", "/api/pinn/bereiche"].forEach((path) => routerAdd("POST", path, (e) => { … }));
// Both addresses run the same handler. Who still uses a former address: app windows that were open during the
// update, the service worker of an older version, add-ons not adapted to 2.0 (also private ones), and addresses
// that people set up outside pinn. (shortcuts with /api/pinn/smart/automatik, calendar subscriptions). So the former
// addresses stay – do not remove them.
//
// A handler asks former(e) whether to answer like before (former area names, values and keys – pinn-former.js):
// through the former address always; through an address that did not change (it was English already) when the
// request does not come from the app of 2.0.0 (header "X-Pinn-Api: 2", sent by apiFetch). Otherwise in English.
//
// ROUTES: new address -> former address (path parameters like {z} are part of both).

const ROUTES = {
    "/api/pinn/addons": "/api/pinn/erweiterungen",
    "/api/pinn/addons/auto": "/api/pinn/erweiterungen/auto",
    "/api/pinn/addons/delete-data": "/api/pinn/erweiterungen/daten-loeschen",
    "/api/pinn/addons/error": "/api/pinn/erweiterungen/fehler",
    "/api/pinn/addons/load": "/api/pinn/erweiterungen/laden",
    "/api/pinn/addons/private": "/api/pinn/erweiterungen/privat",
    "/api/pinn/addons/private-check": "/api/pinn/erweiterungen/privat-pruefen",
    "/api/pinn/addons/restore": "/api/pinn/erweiterungen/wiederherstellen",
    "/api/pinn/addons/revert": "/api/pinn/erweiterungen/zurueck",
    "/api/pinn/addons/switch": "/api/pinn/erweiterungen/schalten",
    "/api/pinn/addons/update": "/api/pinn/erweiterungen/aktualisieren",
    "/api/pinn/ai/meter": "/api/pinn/ki/zaehler",
    "/api/pinn/ai/package": "/api/pinn/ki/packung",
    "/api/pinn/ai/parent-letter": "/api/pinn/ki/elternbrief",
    "/api/pinn/ai/recipe": "/api/pinn/ki/rezept",
    "/api/pinn/ai/status": "/api/pinn/ki/status",
    "/api/pinn/ai/timetable": "/api/pinn/ki/stundenplan",
    "/api/pinn/apple/access": "/api/pinn/apple-zugang",
    "/api/pinn/apple/access/delete": "/api/pinn/apple-zugang/loeschen",
    "/api/pinn/apple/status": "/api/pinn/apple-status",
    "/api/pinn/areas": "/api/pinn/bereiche",
    "/api/pinn/areas/save": "/api/pinn/bereiche/speichern",
    "/api/pinn/banner/image": "/api/pinn/banner/bild",
    "/api/pinn/birthday": "/api/pinn/geburtstag",
    "/api/pinn/birthday/seen": "/api/pinn/geburtstag/gesehen",
    "/api/pinn/birthdays": "/api/pinn/geburtstage",
    "/api/pinn/birthdays/refresh": "/api/pinn/geburtstage/aktualisieren",
    "/api/pinn/calendar": "/api/pinn/kalender",
    "/api/pinn/calendar/accounts": "/api/pinn/kalender/konten",
    "/api/pinn/calendar/accounts/apple": "/api/pinn/kalender/konten/apple",
    "/api/pinn/calendar/accounts/caldav": "/api/pinn/kalender/konten/caldav",
    "/api/pinn/calendar/accounts/disconnect": "/api/pinn/kalender/konten/trennen",
    "/api/pinn/calendar/accounts/google-client": "/api/pinn/kalender/konten/google-client",
    "/api/pinn/calendar/accounts/google/start": "/api/pinn/kalender/konten/google/start",
    "/api/pinn/calendar/accounts/list": "/api/pinn/kalender/konten/liste",
    "/api/pinn/calendar/accounts/selection": "/api/pinn/kalender/konten/auswahl",
    "/api/pinn/calendar/own": "/api/pinn/kalender/eigene",
    "/api/pinn/calendar/own/delete": "/api/pinn/kalender/eigene/loeschen",
    "/api/pinn/calendar/own/save": "/api/pinn/kalender/eigene/speichern",
    "/api/pinn/contracts/check": "/api/pinn/vertraege/pruefen",
    "/api/pinn/dashboard/activate": "/api/pinn/dashboard/aktivieren",
    "/api/pinn/dashboard/background": "/api/pinn/dashboard/hintergrund",
    "/api/pinn/dashboard/background-image": "/api/pinn/dashboard/hintergrund-bild",
    "/api/pinn/dashboard/device-remove": "/api/pinn/dashboard/geraet-entfernen",
    "/api/pinn/dashboard/devices": "/api/pinn/dashboard/geraete",
    "/api/pinn/dashboard/pin-check": "/api/pinn/dashboard/pin-pruefen",
    "/api/pinn/dashboard/pin-remove": "/api/pinn/dashboard/pin-entfernen",
    "/api/pinn/dashboard/profiles": "/api/pinn/dashboard/profile",
    "/api/pinn/documents/check": "/api/pinn/dokumente/pruefen",
    "/api/pinn/errorlog": "/api/pinn/protokoll",
    "/api/pinn/errorlog/clear": "/api/pinn/protokoll/leeren",
    "/api/pinn/errorlog/short": "/api/pinn/protokoll/kurz",
    "/api/pinn/export/collection": "/api/pinn/export/sammlung",
    "/api/pinn/export/file": "/api/pinn/export/datei",
    "/api/pinn/export/overview": "/api/pinn/export/uebersicht",
    "/api/pinn/families": "/api/pinn/familien",
    "/api/pinn/families/create": "/api/pinn/familien/create",
    "/api/pinn/families/delete": "/api/pinn/familien/delete",
    "/api/pinn/families/rename": "/api/pinn/familien/rename",
    "/api/pinn/family": "/api/pinn/familie",
    "/api/pinn/finance": "/api/pinn/finanzen",
    "/api/pinn/finance/delete": "/api/pinn/finanzen/loeschen",
    "/api/pinn/finance/save": "/api/pinn/finanzen/speichern",
    "/api/pinn/funds": "/api/pinn/kassen",
    "/api/pinn/funds/backup": "/api/pinn/kassen/sicherung",
    "/api/pinn/funds/delete": "/api/pinn/kassen/loeschen",
    "/api/pinn/funds/diagnosis": "/api/pinn/kassen/diagnose",
    "/api/pinn/funds/leave": "/api/pinn/kassen/verlassen",
    "/api/pinn/funds/rescue": "/api/pinn/kassen/retten",
    "/api/pinn/funds/save": "/api/pinn/kassen/speichern",
    "/api/pinn/funds/settings": "/api/pinn/kassen/einstellungen",
    "/api/pinn/google/delete": "/api/pinn/google/loeschen",
    "/api/pinn/google/status": "/api/pinn/google-status",
    "/api/pinn/map/search": "/api/pinn/ortung/suche",
    "/api/pinn/map/tile/{z}/{x}/{y}": "/api/pinn/ortung/kachel/{z}/{x}/{y}",
    "/api/pinn/network/check": "/api/pinn/netz/pruefen",
    "/api/pinn/notices": "/api/pinn/hinweise",
    "/api/pinn/outlook": "/api/pinn/ausblick",
    "/api/pinn/outlook/push": "/api/pinn/ausblick/push",
    "/api/pinn/outlook/seen": "/api/pinn/ausblick/gesehen",
    "/api/pinn/pantry/barcode": "/api/pinn/vorrat/barcode",
    "/api/pinn/pantry/check": "/api/pinn/vorrat/pruefen",
    "/api/pinn/push/due": "/api/pinn/push/faellige",
    "/api/pinn/push/fetch": "/api/pinn/push/abholen",
    "/api/pinn/push/key": "/api/pinn/push/schluessel",
    "/api/pinn/push/kids-page": "/api/pinn/push/kinderseite",
    "/api/pinn/push/settings": "/api/pinn/push/einstellungen",
    "/api/pinn/push/subscription": "/api/pinn/push/abo",
    "/api/pinn/push/subscription-delete": "/api/pinn/push/abo-loeschen",
    "/api/pinn/push/subscription-renew": "/api/pinn/push/abo-erneuern",
    "/api/pinn/quotes": "/api/pinn/kurse",
    "/api/pinn/recipes/public": "/api/pinn/rezepte/oeffentlich",
    "/api/pinn/residence": "/api/pinn/zuhause",
    "/api/pinn/residence/address": "/api/pinn/zuhause/adresse",
    "/api/pinn/residence/holidays": "/api/pinn/zuhause/ferien",
    "/api/pinn/residence/options": "/api/pinn/zuhause/optionen",
    "/api/pinn/residence/remove": "/api/pinn/zuhause/entfernen",
    "/api/pinn/residence/search": "/api/pinn/zuhause/suche",
    "/api/pinn/residence/travel-weather": "/api/pinn/zuhause/reisewetter",
    "/api/pinn/residence/weather": "/api/pinn/zuhause/wetter",
    "/api/pinn/residence/weather-day": "/api/pinn/zuhause/wetter-tag",
    "/api/pinn/sessions": "/api/pinn/sitzungen",
    "/api/pinn/sessions/device": "/api/pinn/sitzungen/geraet",
    "/api/pinn/sessions/logout": "/api/pinn/sitzungen/abmelden",
    "/api/pinn/sessions/logout-all": "/api/pinn/sitzungen/alle-abmelden",
    "/api/pinn/sessions/overview": "/api/pinn/sitzungen/uebersicht",
    "/api/pinn/sessions/rename": "/api/pinn/sitzungen/umbenennen",
    "/api/pinn/sessions/unlock": "/api/pinn/sitzungen/entsperren",
    "/api/pinn/setup": "/api/pinn/einrichtung",
    "/api/pinn/setup/finish": "/api/pinn/einrichtung/abschliessen",
    "/api/pinn/setup/open": "/api/pinn/einrichtung/offen",
    "/api/pinn/setup/restart": "/api/pinn/einrichtung/neustart",
    "/api/pinn/setup/save": "/api/pinn/einrichtung/speichern",
    "/api/pinn/setup/test": "/api/pinn/einrichtung/test",
    "/api/pinn/smart/automatic": "/api/pinn/smart/automatik",
    "/api/pinn/smart/ha/connect": "/api/pinn/smart/ha/verbinden",
    "/api/pinn/smart/ha/disconnect": "/api/pinn/smart/ha/trennen",
    "/api/pinn/smart/ha/entities": "/api/pinn/smart/ha/entitaeten",
    "/api/pinn/smart/ha/execute": "/api/pinn/smart/ha/ausfuehren",
    "/api/pinn/smart/ha/state": "/api/pinn/smart/ha/zustand",
    "/api/pinn/smart/ha/vacuum": "/api/pinn/smart/ha/sauger",
    "/api/pinn/smart/reported": "/api/pinn/smart/gemeldet",
    "/api/pinn/smart/set-up": "/api/pinn/smart/einrichten",
    "/api/pinn/smart/turn-off": "/api/pinn/smart/ausschalten",
    "/api/pinn/sos": "/api/pinn/ortung/sos",
    "/api/pinn/sos/end": "/api/pinn/ortung/sos-ende",
    "/api/pinn/sos/trigger": "/api/pinn/ortung/sos-ausloesen",
    "/api/pinn/system/backup": "/api/pinn/system/sichern",
    "/api/pinn/system/permissions": "/api/pinn/system/rechte",
    "/api/pinn/system/restore": "/api/pinn/system/wiederherstellen",
    "/api/pinn/tasks": "/api/pinn/aufgaben",
    "/api/pinn/tasks/delete": "/api/pinn/aufgaben/loeschen",
    "/api/pinn/tasks/done": "/api/pinn/aufgaben/erledigt",
    "/api/pinn/tasks/household-now": "/api/pinn/aufgaben/haushalt-jetzt",
    "/api/pinn/tasks/reward": "/api/pinn/aufgaben/belohnung",
    "/api/pinn/tasks/save": "/api/pinn/aufgaben/speichern",
    "/api/pinn/tasks/statistics": "/api/pinn/aufgaben/statistik",
    "/api/pinn/time": "/api/pinn/zeit",
    "/api/pinn/users/create-guest": "/api/pinn/users/create-gast",
    "/api/pinn/waste": "/api/pinn/muell",
    "/api/pinn/waste/apply": "/api/pinn/muell/uebernehmen",
    "/api/pinn/waste/file": "/api/pinn/muell/datei",
    "/api/pinn/waste/options": "/api/pinn/muell/optionen",
    "/api/pinn/waste/refresh": "/api/pinn/muell/aktualisieren",
    "/api/pinn/waste/remove": "/api/pinn/muell/entfernen",
    "/api/pinn/waste/search": "/api/pinn/muell/suche",
};

// Former address -> new address (built once)
let back = null;
function formerToNew() {
    if (back) return back;
    back = {};
    Object.keys(ROUTES).forEach(n => { back[ROUTES[n]] = n; });
    return back;
}
// Turns a route pattern into a test for a concrete path ("/a/{x}/b" -> /^\/a\/[^\/]+\/b$/)
function patternTest(pattern) {
    const rx = new RegExp("^" + pattern.split("/").map(p => (/^\{[^}]+\}$/.test(p) ? "[^/]+" : p.replace(/[.*+?^$()|[\]\\]/g, "\\$&"))).join("/") + "/?$");
    return (p) => rx.test(p);
}
let tests = null;
function formerTests() {
    if (tests) return tests;
    tests = Object.keys(formerToNew()).filter(p => p.indexOf("{") >= 0).map(patternTest);
    return tests;
}
// Path of a request ("" if unknown)
function pathOf(e) {
    try { return String(e.request.url.path || ""); } catch (err) { return ""; }
}
// Is p a former address? (concrete path, e.g. "/api/pinn/ortung/kachel/3/4/2")
function isFormerPath(p) {
    const s = String(p || "").replace(/\/+$/, "") || "/";
    if (Object.prototype.hasOwnProperty.call(formerToNew(), s)) return true;
    return formerTests().some(t => t(s));
}
// Does the request come from the app of 2.0.0 or newer? apiFetch (js/serveraccess.js) sends "X-Pinn-Api: 2".
function fromNewApp(e) {
    try { return Number(e.request.header.get("X-Pinn-Api") || 0) >= 2; } catch (err) { return false; }
}
// Answer like before 2.0.0? -> true
//   - the request came through the former (German) address of a route, or
//   - the route kept its address (it was English already, e.g. /api/pinn/banner, /api/pinn/design) and the request
//     does not come from the app of 2.0.0 (an app window of an older version, an add-on with its own fetch()).
function former(e) {
    const p = pathOf(e).replace(/\/+$/, "") || "/";
    if (Object.prototype.hasOwnProperty.call(ROUTES, p)) return false;
    if (isFormerPath(p)) return true;
    return p.indexOf("/api/pinn/") === 0 && !fromNewApp(e);
}
// New address of a former one ("" if it has none)
function newPathOf(formerPath) {
    const m = formerToNew();
    return Object.prototype.hasOwnProperty.call(m, formerPath) ? m[formerPath] : "";
}

// A fixed value for the answer (pinn-former.js VALUES, e.g. "role"): English, or the former value ("gast" …)
// when the request came through the former address
function value(e, kind, v) {
    return former(e) ? require(`${__hooks}/pinn-former.js`).formerValue(kind, v) : v;
}
// Data of a domain (pinn-former.js DATA, e.g. "push"): English, or with the former keys through the former address
function data(e, domain, d) {
    return former(e) ? require(`${__hooks}/pinn-former.js`).toFormer(domain, d) : d;
}

// Object keys of answers and requests (stage E2, table in pinn-apikeys.js):
//   e.json(200, answer(e, { list: … }))  - English; through a former address the former keys are added (liste …)
//   const body = input(e)                 - the request body with English keys (former keys are accepted everywhere)
// Answer of a route: English keys; through a former address (or without "X-Pinn-Api: 2") the former keys as well.
// more = the answer's own former names of keys that the table maps elsewhere ({ calendar: "kalender" } …)
// Error codes ({ code: "network" … }) are English since stage F2c; a former answer gets the former code ("netz" …,
// pinn-vocab.js kind "errorCode").
function answer(e, v, more) {
    if (!former(e)) return v;
    let out = require(`${__hooks}/pinn-apikeys.js`).withFormer(v, 0, more);
    if (out && typeof out === "object" && !Array.isArray(out) && typeof out.code === "string") {
        const c = require(`${__hooks}/pinn-vocab.js`).former("errorCode", out.code);
        if (c !== out.code) out = Object.assign({}, out, { code: c });
    }
    return out;
}
function input(e) {
    let body = null;
    try { body = e.requestInfo().body; } catch (err) { body = null; }
    return require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
}

module.exports = { ROUTES, former, fromNewApp, isFormerPath, newPathOf, pathOf, value, data, answer, input };
