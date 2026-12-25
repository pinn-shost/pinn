// pb_hooks/update_calendar_event.pb.js
// Updates an EXISTING event FOR REAL in the calendar (PUT to the same resource/UID) - in
// iCloud or in the connected Google account (Android). If the calendar is changed, the event is
// moved, also between iCloud and Google.
// Own calendars (pinn-calendars.js): events with the address "pinn-termin:<id>" or target calendar
// "pinn:<id>" are changed on this server - moving between own calendars and
// iCloud/Google works in both directions.
// Calendars set to "View only" refuse changes by hand, also moving into or out of them (pinn-calendars.js assertEditable).
// Expects a POST with {href, uid, ...event fields as when creating} in the body. Afterwards immediately triggers
// a new sync so that the calendar file is up to date.
// Whoever was NEWLY assigned by the change gets a push notification (not again for those
// already assigned - e.g. when ticking off a task). Not for private calendars.
// The credentials of the OWN family are always used (calendarSync.updateEventForFamily).

// Only for profiles of a family (see pinn-users.js).
routerAdd("POST", "/api/update-calendar-event", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const denied = lib.calendarDenied(e);
    if (denied) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: denied }));
    const familyId = lib.familyOf(e);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);

    if (!body.href || !body.uid || !body.title || !body.startDate || !body.endDate) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.eventFieldsRequired") }));
    }

    let previousAssignees = [];
    try {
        previousAssignees = require(`${__hooks}/pinn-push.js`).assigneesForHref(body.href, familyId);
    } catch (err) { previousAssignees = []; }

    let isPrivate = false;
    let audience = null; // calendar for selected people: only they are told
    const pinnInvolved = /^pinn-termin:[a-z0-9]{15}$/.test(String(body.href)) || /^pinn:[a-z0-9]{15}$/.test(String(body.calendarName || ""));
    if (pinnInvolved) {
        // Own calendar involved (change or move)
        try {
            const cals = require(`${__hooks}/pinn-calendars.js`);
            cals.assertEditable(e, { href: body.href, calendarName: body.calendarName, uid: body.uid, byAddon: body.byAddon });
            const reach = cals.updateEvent(e, body.href, body.uid, body);
            isPrivate = reach.isPrivate;
            audience = reach.audience;
        } catch (err) {
            return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "" }));
        }
    } else {
        try {
            const calendarSync = require(`${__hooks}/calendar-sync.js`);
            calendarSync.updateEventForFamily(familyId, body.href, body.uid, body);
            calendarSync.syncCalendarFileOnly(familyId); // only update the calendar file - NO household detection (otherwise deleted tasks that are "still due today" come right back)
        } catch (err) {
            return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
        }
    }
    if (isPrivate) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));

    try {
        require(`${__hooks}/pinn-push.js`).notifyAssignment(body, e.auth.id, previousAssignees, audience);
    } catch (err) {
        console.log("[Push] " + err.message);
    }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles"));
