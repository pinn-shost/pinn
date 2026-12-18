// pb_hooks/design.pb.js
// Personal design settings per profile, across devices (helper functions: pinn-design.js).
//
//   GET  /api/pinn/design   -> { design: { werte, stand } }
//   POST /api/pinn/design   { werte, stand } -> { success, uebernommen, design }
//        uebernommen = false: changed later on another device; "design" then contains
//        the valid (newer) state that the app should take over.

routerAdd("GET", "/api/pinn/design", (e) => {
    const lib = require(`${__hooks}/pinn-design.js`);
    e.response.header().set("Cache-Control", "no-store");
    let design = { values: {}, revision: 0 };
    try { design = lib.readDesign($app.findRecordById("profiles", e.auth.id)); } catch (err) { /* keep the defaults */ }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { design: require(`${__hooks}/pinn-routes.js`).data(e, "design", design) }));
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/design", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-design.js`);
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    try {
        const r = lib.saveDesign(e.auth.id, body);
        if (r.error) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { error: r.error, design: require(`${__hooks}/pinn-routes.js`).data(e, "design", r.design) }));
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, applied: r.applied, design: require(`${__hooks}/pinn-routes.js`).data(e, "design", r.design) }));
    } catch (err) {
        return e.json(500, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.designSaveFailed", { error: err.message }) }));
    }
}, $apis.requireAuth("profiles"));
