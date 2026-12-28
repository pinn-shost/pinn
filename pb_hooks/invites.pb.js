// pb_hooks/invites.pb.js
// Invitations by QR code (since 2.9.0), logic in pinn-invites.js.
//   POST /api/pinn/invites/create   { id: profile } admins only -> { key, expires, hours, username }
//   POST /api/pinn/invites/open     { key } without signing in -> { family, username, expires }
//   POST /api/pinn/invites/accept   { key, password } without signing in -> signed in like /api/pinn/login

routerAdd("POST", "/api/pinn/invites/create", (e) => {
    const routes = require(`${__hooks}/pinn-routes.js`);
    try { return e.json(200, routes.answer(e, require(`${__hooks}/pinn-invites.js`).create(e, (routes.input(e) || {}).id))); }
    catch (err) { return e.json(400, routes.answer(e, { error: err.message })); }
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/invites/open", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const routes = require(`${__hooks}/pinn-routes.js`);
    const r = require(`${__hooks}/pinn-invites.js`).use(e, routes.input(e) || {}, false);
    return e.json(r.status, routes.answer(e, r.body));
});

routerAdd("POST", "/api/pinn/invites/accept", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const routes = require(`${__hooks}/pinn-routes.js`);
    let r = null;
    try { r = require(`${__hooks}/pinn-invites.js`).use(e, routes.input(e) || {}, true); }
    catch (err) { return e.json(400, routes.answer(e, { error: err.message })); }
    if (r.record) return $apis.recordAuthResponse(e, r.record);
    return e.json(r.status, routes.answer(e, r.body));
});
