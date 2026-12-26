// pb_hooks/birthdays.pb.js
// Birthdays an add-on delivers for the family (logic: pinn-birthdays.js). Since 2.4.1 there is no sync with
// iCloud or Google contacts here any more.
//
//   GET /api/pinn/birthdays -> { configured, revision, list: [{n, m, d, y, q, c, member}], error, sources, count }
//
// Guest accounts get no birthdays (contact data of the family).

["/api/pinn/birthdays", "/api/pinn/geburtstage"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    e.response.header().set("Cache-Control", "no-store");
    const empty = { configured: false, revision: "", list: [], error: "" };
    if (lib.isGuest(e)) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, empty));
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, empty));
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-birthdays.js`).forFamily(familyId)));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, Object.assign({}, empty, { error: srvMsg("srv.birthdaysReadFailed", { error: err.message }) })));
    }
}, $apis.requireAuth("profiles")));
