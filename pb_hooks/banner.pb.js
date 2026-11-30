// pb_hooks/banner.pb.js
// Own banners of the family (since 1.173.0, helper functions: pinn-banner.js).
//
//   GET  /api/pinn/banner                       -> { banner: [{ schluessel, art, pos, stand, bild }] }  (without pictures)
//   GET  /api/pinn/banner/bild?schluessel=<key> -> { stand, bild }                                       (one picture)
//   POST /api/pinn/banner { schluessel, art, pos, bild? } -> { success, banner }   (not for guests)

routerAdd("GET", "/api/pinn/banner", (e) => {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const bn = require(`${__hooks}/pinn-banner.js`);
    e.response.header().set("Cache-Control", "no-store");
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(200, { banner: [] });
    return e.json(200, { banner: bn.list(familyId) });
}, $apis.requireAuth("benutzer"));

routerAdd("GET", "/api/pinn/banner/bild", (e) => {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const bn = require(`${__hooks}/pinn-banner.js`);
    e.response.header().set("Cache-Control", "no-store");
    const familyId = lib.familyOf(e);
    if (!familyId) return e.json(404, { error: "Kein Banner." });
    const key = bn.cleanKey(e.request.url.query().get("schluessel"));
    if (!key) return e.json(400, { error: "Ungültiger Banner." });
    const img = bn.image(familyId, key);
    if (!img.bild) return e.json(404, { error: "Kein Banner." });
    return e.json(200, img);
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/banner", (e) => {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const bn = require(`${__hooks}/pinn-banner.js`);
    const familyId = lib.familyOf(e);
    if (!familyId || lib.isGuest(e)) return e.json(403, { error: "Gäste können Banner nicht ändern." });
    try {
        const banner = bn.save(familyId, e.auth.id, e.requestInfo().body || {});
        return e.json(200, { success: true, banner: banner });
    } catch (err) {
        return e.json(400, { error: "Banner konnte nicht gespeichert werden: " + err.message });
    }
}, $apis.requireAuth("benutzer"));
