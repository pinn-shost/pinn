// pb_hooks/create_calendar_event.pb.js
// Creates a new event FOR REAL in the calendar (not just on our side in the app) - in iCloud or,
// for calendars with the suffix " (Google)", in the connected Google account (Android). Expects a POST with
// the event fields from the "Add event" form in the body. Afterwards immediately triggers a new
// sync so that the new event shows up in the calendar file right away.
// Own calendars (name "pinn:<id>", see pinn-calendars.js) store the event on this server.
// Calendars set to "View only" refuse events entered by hand (code "calendar_view_only"); byAddon: true is sent by the app for
// events an add-on writes and only counts for UIDs of that add-on (pinn-calendars.js assertEditable).
// Assigned family members (except the person creating the event) get a
// push notification, unless they have switched it off in their settings.
// The credentials of the OWN family are always used (calendarSync.createEventForFamily).
// The rest of the family additionally sees the new event under the bell (pinn-notices.js) - except for
// events in private calendars ("Only for me").

// Only for profiles of a family (see pinn-users.js).
routerAdd("POST", "/api/create-calendar-event", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const denied = lib.calendarDenied(e);
    if (denied) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: denied }));
    const familyId = lib.familyOf(e);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);

    if (!body.title || !body.calendarName || !body.startDate || !body.endDate) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.titleCalStartEndRequired") }));
    }

    let isPrivate = false;
    let audience = null; // calendar for selected people: only they are told
    if (/^pinn:[a-z0-9]{15}$/.test(String(body.calendarName))) {
        // Own calendar on the pinn. server
        try {
            const cals = require(`${__hooks}/pinn-calendars.js`);
            cals.assertEditable(e, { calendarName: body.calendarName, uid: body.clientUid, byAddon: body.byAddon });
            const reach = cals.createEvent(e, body);
            isPrivate = reach.isPrivate;
            audience = reach.audience;
        } catch (err) {
            return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode || "" }));
        }
    } else {
        try {
            const calendarSync = require(`${__hooks}/calendar-sync.js`);
            calendarSync.createEventForFamily(familyId, body.calendarName, body);
            calendarSync.syncCalendarFileOnly(familyId); // only update the calendar file - NO household detection (otherwise deleted tasks that are "still due today" come right back)
        } catch (err) {
            return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
        }
    }
    if (isPrivate) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));

    try {
        require(`${__hooks}/pinn-push.js`).notifyAssignment(body, e.auth.id, [], audience);
    } catch (err) {
        console.log("[Push] " + err.message);
    }
    try {
        require(`${__hooks}/pinn-notices.js`).eventCreated(familyId, body, e.auth, audience);
    } catch (err) {
        console.log("[Hinweise] " + err.message);
    }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles"));
