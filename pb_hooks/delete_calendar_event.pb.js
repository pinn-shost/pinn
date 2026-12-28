// pb_hooks/delete_calendar_event.pb.js
// Deletes an event FOR REAL in the calendar (not just on our side in the app) - in iCloud or in the
// connected Google account (Android), depending on the event's address. Expects a POST with
// {href: "..."} in the body - the href comes from the X-PINN-HREF field that the sync embeds
// into every event. Afterwards immediately triggers a new sync so that the calendar file is up to date.
// Events in own calendars ("pinn-termin:<id>", pinn-calendars.js) are deleted on this server.
// Calendars set to "View only" refuse deleting by hand (pinn-calendars.js assertEditable).
// The credentials of the OWN family are always used (calendarSync.deleteEventForFamily).

// Only for profiles of a family (see pinn-users.js).
routerAdd("POST", "/api/delete-calendar-event", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const denied = lib.calendarDenied(e);
    if (denied) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: denied }));
    const familyId = lib.familyOf(e);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const eventHref = body.href;
    console.log("[Calendar delete] Endpoint called with href: " + JSON.stringify(eventHref));

    if (!eventHref) {
        console.log("[Calendar delete] Error: no href in the request body.");
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.fieldMissing", { field: "href" }) }));
    }

    if (/^pinn-termin:[a-z0-9]{15}$/.test(String(eventHref))) {
        // Own calendar on the pinn. server
        try {
            const cals = require(`${__hooks}/pinn-calendars.js`);
            cals.assertEditable(e, { href: eventHref, byAddon: body.byAddon });
            cals.deleteEvent(e, eventHref);
            return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
        } catch (err) {
            if (err.pinnCode) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message, code: err.pinnCode }));
            // Already gone (e.g. calendar deleted in the meantime) -> goal reached
            if (/nicht gefunden|not found/i.test(err.message)) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
            return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
        }
    }

    try {
        const calendarSync = require(`${__hooks}/calendar-sync.js`);
        calendarSync.deleteEventForFamily(familyId, eventHref);
        // Trash (since 2.9.0): the app sends the text of the event along, reading it again would take another trip to iCloud/Google
        try { require(`${__hooks}/pinn-trash.js`).keepEvent(e.auth, { href: eventHref, ics: body.ics, calendarName: body.calendarName }); } catch (err) { /* only an extra */ }
        calendarSync.syncCalendarFileOnly(familyId); // only update the calendar file - NO household detection (otherwise deleted tasks that are "still due today" come right back)
        console.log("[Calendar delete] Endpoint finished.");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
    } catch (err) {
        console.log("[Calendar delete] EXCEPTION: " + err.message);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles"));
