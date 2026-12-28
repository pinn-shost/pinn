// pb_hooks/calendars.pb.js
// Own calendars per profile (Settings → Calendar → Own calendars). The logic lives in pinn-calendars.js.
//
// On start (via pinn-schema.js): creates the locked collections "kalender_eigene" and "kalender_termine".
//
// Signed in (profiles of a family):
//   GET  /api/pinn/calendar/own            { kalender: [{ id, name, farbe, geteilt, mein, von, darf }] }
// Signed in, no guests:
//   POST /api/pinn/calendar/own/save  { id?, name, color, shared, members?, viewOnly? }  -> { calendars, id }   (members = profile IDs, since 2.1.0;
//                                        viewOnly = no changes by hand, only from the owner, since 2.3.0)
//   POST /api/pinn/calendar/own/delete   { id }                         -> { kalender }  (with all events)
//
// Personal accounts per profile (iCloud/Google/CalDAV, pinn-calendar-accounts.js), no guests:
//   GET  /api/pinn/calendar/accounts?origin=…        { apple: {verbunden, konto, fehler},
//                                                    google: {verfuegbar, verbunden, konto, fehler, client, weiterleitung, einrichtbar},
//                                                    caldav: {verfuegbar, erlaubt, verbunden, konto, server, benutzer, fehler} }
//   POST /api/pinn/calendar/accounts/apple           { appleId, appPassword }  -> { konten, extern }
//   POST /api/pinn/calendar/accounts/caldav          { server, benutzer, passwort } -> { konten, extern }   (since 1.182.0, own CalDAV server)
//   POST /api/pinn/calendar/accounts/list           { kind }                  -> { external: [{name, href, readOnly, target, id}] }
//   POST /api/pinn/calendar/accounts/selection         { art, auswahl: [{href, ziel: "ich"|"familie"|""}] } -> { kalender, hinweis }
//   POST /api/pinn/calendar/accounts/google/start    { origin }                -> { url }      (return via /api/pinn/google/callback)
//   POST /api/pinn/calendar/accounts/disconnect         { art }                   -> { konten, kalender }
//   POST /api/pinn/calendar/accounts/google-client   { clientId, clientSecret, origin } -> { konten }  (admins only, only without an .env entry)
//   POST /api/pinn/calendar/accounts/service          { file, origin }     -> { accounts, external }   Google service account (since 2.7.0):
//   POST /api/pinn/calendar/accounts/service/add      { address, origin }  -> { accounts, external, hint }   key file, calendar shared with
//   POST /api/pinn/calendar/accounts/service/remove   { origin }           -> { accounts, calendars }        it, remove (pinn-google-service.js)
// Sync of the linked calendars: cron every 15 minutes (offset from the family sync) and on
// "Refresh now" (trigger_sync.pb.js).
//
// The events themselves run via the known event routes (create_/update_/delete_calendar_event.pb.js,
// get_calendar_event_raw.pb.js); the calendar file /api/pinn/calendar (users.pb.js) contains them.
//
// Clean-up: if a profile is deleted, its private calendars disappear (shared ones stay with the
// family); if a family is deleted, all its own calendars.

onRecordAfterDeleteSuccess((e) => {
    try { require(`${__hooks}/pinn-calendars.js`).cleanupUser(e.record.id); } catch (err) { console.log("[Calendars] Tidying up (profile) failed: " + err.message); }
    e.next();
}, "profiles");

onRecordAfterDeleteSuccess((e) => {
    try { require(`${__hooks}/pinn-calendars.js`).cleanupFamily(e.record.id); } catch (err) { console.log("[Calendars] Tidying up (family) failed: " + err.message); }
    e.next();
}, "families");

["/api/pinn/calendar/own", "/api/pinn/kalender/eigene"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { calendars: require(`${__hooks}/pinn-calendars.js`).listFor(e) }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { calendars: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/own/save", "/api/pinn/kalender/eigene/speichern"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).saveCalendar(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/own/delete", "/api/pinn/kalender/eigene/loeschen"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).deleteCalendar(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

// The app was opened or came back to the front (since 2.1.0): bring all calendars the profile sees up to date.
// { now: true } (since 2.8.0) = the person pulled down to refresh: hardly any waiting time since the last sync
routerAdd("POST", "/api/pinn/calendar/opened", (e) => {
    try {
        const familyId = require(`${__hooks}/pinn-users.js`).familyOf(e);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { synced: require(`${__hooks}/pinn-calendars.js`).syncOnOpen(familyId, e.auth.id, (require(`${__hooks}/pinn-routes.js`).input(e) || {}).now === true) }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { synced: false, error: err.message }));
    }
}, $apis.requireAuth("profiles"));

// Sync linked calendars (iCloud/Google/CalDAV) of all profiles - offset from the family cron (*/15)
cronAdd("pinnOwnCalendarsSync", "7,22,37,52 * * * *", () => {
    try { require(`${__hooks}/pinn-calendars.js`).syncAllLinked(); } catch (err) {
        console.log("[Calendars] Syncing the linked calendars failed: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("sync", "Syncing the linked calendars failed: " + err.message); } catch (e2) { /* ignore */ }
    }
});

["/api/pinn/calendar/accounts", "/api/pinn/kalender/konten"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        let origin = "";
        try { origin = String((e.requestInfo().query || {}).origin || ""); } catch (err) { origin = ""; }
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).accountStatus(e, origin)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/accounts/apple", "/api/pinn/kalender/konten/apple"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).connectApple(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/accounts/caldav", "/api/pinn/kalender/konten/caldav"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).connectCaldav(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/accounts/list", "/api/pinn/kalender/konten/liste"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).accountCalendars(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/accounts/google/start", "/api/pinn/kalender/konten/google/start"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).startGoogle(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/accounts/disconnect", "/api/pinn/kalender/konten/trennen"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).disconnect(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/accounts/selection", "/api/pinn/kalender/konten/auswahl"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).saveSelection(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/calendar/accounts/google-client", "/api/pinn/kalender/konten/google-client"].forEach((path) => routerAdd("POST", path, (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).saveGoogleClient(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

routerAdd("POST", "/api/pinn/calendar/accounts/service", (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).connectService(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/calendar/accounts/service/add", (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).addServiceCalendar(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/calendar/accounts/service/remove", (e) => {
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-calendars.js`).disconnectService(e, require(`${__hooks}/pinn-routes.js`).input(e) || {})));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles"));
