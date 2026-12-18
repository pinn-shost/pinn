// pb_hooks/banner.pb.js
// Own banners of the family (since 1.173.0, helper functions: pinn-banner.js).
//
//   GET  /api/pinn/banner                       -> { banner: [{ schluessel, art, pos, stand, bild }] }  (without pictures)
//   GET  /api/pinn/banner/image?key=<key> (?schluessel= still works) -> { revision, image }                                       (one picture)
//   POST /api/pinn/banner { schluessel, art, pos, bild? } -> { success, banner }   (not for guests)

routerAdd("GET", "/api/pinn/banner", (e) => {
    const lib = require(`${__hooks}/pinn-users.js`);
    const bn = require(`${__hooks}/pinn-banner.js`);
    e.response.header().set("Cache-Control", "no-store");
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { banner: [] }));
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { banner: bn.list(familyId).map(b => Object.assign(b, { kind: require(`${__hooks}/pinn-routes.js`).value(e, "bannerKind", b.kind) })) }));
}, $apis.requireAuth("profiles"));

["/api/pinn/banner/image", "/api/pinn/banner/bild"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const bn = require(`${__hooks}/pinn-banner.js`);
    e.response.header().set("Cache-Control", "no-store");
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.noBanner") }));
    const key = bn.cleanKey(require(`${__hooks}/pinn-params.js`).get(e, "key"));
    if (!key) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.invalidBanner") }));
    const img = bn.image(familyId, key);
    if (!img.image) return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.noBanner") }));
    if (img.kind) img.kind = require(`${__hooks}/pinn-routes.js`).value(e, "bannerKind", img.kind);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, img));
}, $apis.requireAuth("profiles")));

routerAdd("POST", "/api/pinn/banner", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const bn = require(`${__hooks}/pinn-banner.js`);
    const familyId = lib.familyOf(e);
    if (!familyId || lib.isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestsNoBanner") }));
    try {
        const banner = bn.save(familyId, e.auth.id, require(`${__hooks}/pinn-routes.js`).input(e) || {});
        if (banner && banner.kind) banner.kind = require(`${__hooks}/pinn-routes.js`).value(e, "bannerKind", banner.kind);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, banner: banner }));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.bannerSaveFailed", { error: err.message }) }));
    }
}, $apis.requireAuth("profiles"));
