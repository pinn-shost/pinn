// pb_hooks/residence.pb.js
// Settings → Home (per family). The logic lives in pinn-residence.js.
//
// On start (via pinn-schema.js): creates the locked collection "residence".
//
// Signed in:
//   GET  /api/pinn/residence                       { home, options, canEdit }
//   POST /api/pinn/residence                       save the address (hit from the search)          (admins only)
//   POST /api/pinn/residence/options               { holidays?, schoolHolidays?, state? }           (admins only)
//   POST /api/pinn/residence/remove                                                                (admins only)
//   GET  /api/pinn/residence/search?q=...(&wide=1)  address suggestions while typing (wide: travel destinations)  (no guests)
//   GET  /api/pinn/residence/address?lat=&lon=     address for the current location                (no guests)
//   GET  /api/pinn/residence/holidays?year=2026     school holidays of the family's federal state
//   POST /api/pinn/residence/weather-day           { date, lat?, lon? }  hourly course of a day (without lat/lon: Home)
//   POST /api/pinn/residence/travel-weather        { lat, lon, from, until } holiday weather: forecast + empirical values
//
// Signed in OR with the key of the family dashboard (weather even before the profile selection):
//   POST /api/pinn/residence/weather               { key?, lat?, lon? }  lat/lon only as long as no Home is set
//
// English keys and parameters since 2.0.0 (stage E2b); the former addresses (/api/pinn/zuhause/…) and requests without
// "X-Pinn-Api: 2" get the former keys as well (zuhause, optionen, darfAendern, tage …), ?weit= and ?jahr= still work.
//
// No schedule - something only runs when the app asks (weather 15 min., hourly course and holiday weather 30 min.,
// empirical values 7 days, holidays 14 days cached).

["/api/pinn/residence", "/api/pinn/zuhause"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const R = require(`${__hooks}/pinn-routes.js`);
    const Z = require(`${__hooks}/pinn-residence.js`);
    if (!familyId) return e.json(200, R.answer(e, { home: null, options: null, canEdit: false }, Z.FORMER_KEYS));
    try {
        const out = Z.info(familyId);
        out.canEdit = lib.isAdmin(e);
        return e.json(200, R.answer(e, out, Z.FORMER_KEYS));
    } catch (err) {
        return e.json(200, R.answer(e, { home: null, options: null, canEdit: false, error: err.message }, Z.FORMER_KEYS));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/residence", "/api/pinn/zuhause"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const Z = require(`${__hooks}/pinn-residence.js`);
        const out = Z.save(e, require(`${__hooks}/pinn-routes.js`).input(e));
        out.canEdit = true;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out, Z.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/residence/options", "/api/pinn/zuhause/optionen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const Z = require(`${__hooks}/pinn-residence.js`);
        const out = Z.setOptions(e, require(`${__hooks}/pinn-routes.js`).input(e));
        out.canEdit = true;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out, Z.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/residence/remove", "/api/pinn/zuhause/entfernen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const Z = require(`${__hooks}/pinn-residence.js`);
        const out = Z.remove(e);
        out.canEdit = true;
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, out, Z.FORMER_KEYS));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/residence/search", "/api/pinn/zuhause/suche"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    try {
        const P = require(`${__hooks}/pinn-params.js`);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-residence.js`).suggest(e, P.get(e, "q") || "", P.get(e, "wide") === "1")));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { results: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/residence/address", "/api/pinn/zuhause/adresse"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, { error: srvMsg("srv.notAllowed") });
    const q = e.request.url.query();
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-residence.js`).reverse(Number(q.get("lat")), Number(q.get("lon")))));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { results: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/residence/holidays", "/api/pinn/zuhause/ferien"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    const familyId = lib.familyOf(e);
    const R = require(`${__hooks}/pinn-routes.js`);
    if (!familyId) return e.json(200, R.answer(e, { state: "", schoolHolidays: [] }));
    const z = require(`${__hooks}/pinn-residence.js`);
    const year = require(`${__hooks}/pinn-params.js`).get(e, "year") || String(new Date().getFullYear());
    try {
        const opt = z.optionsOf(familyId);
        return e.json(200, R.answer(e, z.schoolHolidays(opt.state, year)));
    } catch (err) {
        return e.json(200, R.answer(e, { state: "", schoolHolidays: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/residence/weather", "/api/pinn/zuhause/wetter"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    const R = require(`${__hooks}/pinn-routes.js`);
    const body = R.input(e);
    let familyId = "";
    let loggedIn = false;
    try { loggedIn = !!(e.auth && e.auth.collection().name === lib.USERS); } catch (err) { loggedIn = false; }
    if (loggedIn) {
        familyId = lib.familyOf(e);
    } else {
        // Family dashboard before the profile selection: only with a valid device key
        const dev = require(`${__hooks}/pinn-dashboard.js`).findDevice(body.key);
        if (!dev) {
            sleep(300);
            try { require(`${__hooks}/pinn-alarm.js`).countAndReport(e, "key", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ }
            return e.json(403, { error: srvMsg("srv.notSignedIn") });
        }
        familyId = dev.getString("family");
    }
    try {
        const Z = require(`${__hooks}/pinn-residence.js`);
        return e.json(200, R.answer(e, Z.weather(familyId, body.lat, body.lon), Z.FORMER_KEYS));
    } catch (err) {
        return e.json(200, { error: err.message });
    }
}));

["/api/pinn/residence/weather-day", "/api/pinn/zuhause/wetter-tag"].forEach((path) => routerAdd("POST", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-users.js`);
    const R = require(`${__hooks}/pinn-routes.js`);
    const Z = require(`${__hooks}/pinn-residence.js`);
    const body = R.input(e);
    try {
        return e.json(200, R.answer(e, Z.weatherDay(lib.familyOf(e), body.date, body.lat, body.lon), Z.FORMER_KEYS));
    } catch (err) {
        return e.json(200, R.answer(e, { hours: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/residence/travel-weather", "/api/pinn/zuhause/reisewetter"].forEach((path) => routerAdd("POST", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const R = require(`${__hooks}/pinn-routes.js`);
    const Z = require(`${__hooks}/pinn-residence.js`);
    const body = R.input(e);
    try {
        const out = Z.tripWeather(Number(body.lat), Number(body.lon), body.from, body.until);
        if (R.former(e)) out.days = out.days.map(r => Object.assign({}, r, { source: R.value(e, "weatherSource", r.source) }));   // "prognose" / "klima"
        return e.json(200, R.answer(e, out, Z.FORMER_KEYS));
    } catch (err) {
        return e.json(200, R.answer(e, { days: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));
