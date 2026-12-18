// pb_hooks/kidsguard.pb.js
// Protection for "kids' page only" profiles (since 1.165.1). The logic and the list of allowed requests live in
// pinn-kidsguard.js.
//
// Such a profile signs in at the family dashboard without PIN and password. The server now only allows what the
// kids' page needs; every other request is answered with 403 (not 401, so that the app does not sign out).

routerUse((e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    let refuse = false;
    try { refuse = require(`${__hooks}/pinn-kidsguard.js`).refuse(e); } catch (err) { refuse = false; }
    if (!refuse) return e.next();
    e.response.header().set("Cache-Control", "no-store");
    return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.kidsPageBlocked"), kidsPage: true }));
});
