// pb_hooks/twofactor.pb.js
// Two-factor sign-in (since 2.10.0). The logic lives in pinn-twofactor.js, the sign-in itself in users.pb.js.
//
// Signed in:
//   GET  /api/pinn/two-factor             { on, since, codesLeft, profiles? } (profiles: admins, who of the family uses it)
//   POST /api/pinn/two-factor/start       { password }  -> { secret, link } for the authenticator app (valid for 15 minutes)
//   POST /api/pinn/two-factor/confirm     { code }      -> switched on, { codes } (backup codes, shown once)
//   POST /api/pinn/two-factor/codes       { code }      -> new backup codes
//   POST /api/pinn/two-factor/off         { code }      -> switched off
//   POST /api/pinn/two-factor/off-for     { id }        -> admins: switch it off for another profile of the family

routerAdd("GET", "/api/pinn/two-factor", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const r = require(`${__hooks}/pinn-twofactor.js`).status(e);
    return e.json(r.status, r.body);
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/two-factor/{action}", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const T = require(`${__hooks}/pinn-twofactor.js`), R = require(`${__hooks}/pinn-routes.js`);
    const run = { start: T.start, confirm: T.confirm, codes: T.renewCodes, off: T.turnOff, "off-for": T.turnOffFor }[String(e.request.pathValue("action"))];
    if (!run) return e.json(404, { error: "not found" });
    const r = run(e, R.input(e));
    return e.json(r.status, r.body);
}, $apis.requireAuth("profiles"));
