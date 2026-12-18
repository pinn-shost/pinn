// pb_hooks/finance.pb.js
// Finance: expenses on the NAS (PocketBase collection "ausgaben"). The logic lives in pinn-finance.js.
//
// Routes (all signed-in only; every profile only sees the bookings of the funds of which it is a
// member - see pinn-funds.js):
//   GET  /api/pinn/finance             all expenses of the family
//   POST /api/pinn/finance/save   {id, amount, date, category, title?, store?, listId?, items?, paidBy?, note?, link?, kasse?, split?}
//   POST /api/pinn/finance/delete    {id}
//
// No schedule - something only runs when someone books or views an expense in the app.
// Guest accounts (role "gast") have no access to the finances.

["/api/pinn/finance", "/api/pinn/finanzen"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoFinance") }));
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { expenses: require(`${__hooks}/pinn-finance.js`).listAll(e.auth) }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { expenses: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/finance/save", "/api/pinn/finanzen/speichern"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoFinance") }));
    try {
        const saved = require(`${__hooks}/pinn-finance.js`).saveExpense(require(`${__hooks}/pinn-routes.js`).input(e), e.auth);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, expense: saved }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/finance/delete", "/api/pinn/finanzen/loeschen"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoFinance") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    try {
        require(`${__hooks}/pinn-finance.js`).removeExpense(e.auth, body.id);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));
