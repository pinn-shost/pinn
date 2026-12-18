// pb_hooks/get_calendar_event_raw.pb.js
// Loads the raw ICS text of a single event - called when opening "Edit",
// so that the app can read repeat/reminder/link that it does not know otherwise.
// Works for iCloud and Google events (Android); the account is derived from the address.
// Events in own calendars ("pinn-termin:<id>") come from this server (pinn-calendars.js).
// The credentials of the OWN family are always used (calendarSync.fetchRawEventForFamily).

// Only for profiles of a family (see pinn-users.js).
routerAdd("POST", "/api/get-calendar-event-raw", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const denied = lib.calendarDenied(e);
    if (denied) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: denied }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const href = body.href;

    if (!href) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.fieldMissing", { field: "href" }) }));
    }

    try {
        if (/^pinn-termin:[a-z0-9]{15}$/.test(String(href))) {
            return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ics: require(`${__hooks}/pinn-calendars.js`).rawEvent(e, href) }));
        }
        const calendarSync = require(`${__hooks}/calendar-sync.js`);
        const ics = calendarSync.fetchRawEventForFamily(lib.familyOf(e), href);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { ics: ics }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles"));
