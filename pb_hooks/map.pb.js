// pb_hooks/map.pb.js
// Map service of pinn. (core since 1.175.0; until 1.174 the routes were part of ortung.pb.js). The logic lives in pinn-map.js.
// The addresses stay the same, so maps already open in the app and the chat keep working.
//
// Without sign-in:
//   GET  /api/pinn/map/tile/{z}/{x}/{y}   map tile (OpenStreetMap, cached in pb_data/pinn_tiles)
// Signed in, not for guest accounts:
//   GET  /api/pinn/map/search?q=...          address search (or ?lat=&lon= for the address of a point)

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-map.js`).ensureDir(); } catch (err) { console.log("[Karte] " + err.message); }
});

// Keep the tile cache small (since 2.10.0)
cronAdd("pinnMapTiles", "37 3 * * *", () => {
    try { require(`${__hooks}/pinn-map.js`).tidyTiles(); } catch (err) { console.log("[Map] Clean-up failed: " + err.message); }
});

["/api/pinn/map/tile/{z}/{x}/{y}", "/api/pinn/ortung/kachel/{z}/{x}/{y}"].forEach((path) => routerAdd("GET", path, (e) => {
    let bytes = null;
    try {
        bytes = require(`${__hooks}/pinn-map.js`).tile(e.request.pathValue("z"), e.request.pathValue("x"), e.request.pathValue("y"), e);
    } catch (err) {
        bytes = null;
    }
    if (!bytes) return e.string(404, "");
    e.response.header().set("Cache-Control", "public, max-age=604800");
    return e.blob(200, "image/png", bytes);
}));

["/api/pinn/map/search", "/api/pinn/ortung/suche"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (require(`${__hooks}/pinn-users.js`).isGuest(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.notAllowed") }));
    const q = e.request.url.query();
    try {
        const lat = q.get("lat"), lon = q.get("lon");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-map.js`).search(q.get("q") || "", lat === "" ? NaN : Number(lat), lon === "" ? NaN : Number(lon))));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { results: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));
