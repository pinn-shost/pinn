// pb_hooks/quotes.pb.js
// Prices for ETFs / securities that are saved for in "Savings". The logic lives in pinn-quotes.js.
//
// Route (signed in only, not for guest accounts):
//   POST /api/pinn/quotes   { isins: [{ isin, ab: "YYYY-MM-DD", bis: "YYYY-MM-DD" }], frisch: false }
//     -> { kurse: { <ISIN>: { name, currency, price, priceDate, prev, source, fetchedAt, histFrom, delta, history, error } } }
//
// No schedule - prices are only fetched when someone views "Savings" in the app.

["/api/pinn/quotes", "/api/pinn/kurse"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoFinance") }));
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { quotes: require(`${__hooks}/pinn-quotes.js`).getQuotes(require(`${__hooks}/pinn-routes.js`).input(e)) }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { quotes: {}, error: err.message }));
    }
}, $apis.requireAuth("profiles")));
