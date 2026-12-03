// pb_hooks/karte.pb.js
// Map service of pinn. (core since 1.175.0; until 1.174 the routes were part of ortung.pb.js). The logic lives in pinn-karte.js.
// The addresses stay the same, so maps already open in the app and the chat keep working.
//
// Without sign-in:
//   GET  /api/pinn/ortung/kachel/{z}/{x}/{y}   map tile (OpenStreetMap, cached in pb_data/pinn_kacheln)
// Signed in, not for guest accounts:
//   GET  /api/pinn/ortung/suche?q=...          address search (or ?lat=&lon= for the address of a point)

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-karte.js`).ensureDir(); } catch (err) { console.log("[Karte] " + err.message); }
});

routerAdd("GET", "/api/pinn/ortung/kachel/{z}/{x}/{y}", (e) => {
    let bytes = null;
    try {
        bytes = require(`${__hooks}/pinn-karte.js`).tile(e.request.pathValue("z"), e.request.pathValue("x"), e.request.pathValue("y"));
    } catch (err) {
        bytes = null;
    }
    if (!bytes) return e.string(404, "");
    e.response.header().set("Cache-Control", "public, max-age=604800");
    return e.blob(200, "image/png", bytes);
});

routerAdd("GET", "/api/pinn/ortung/suche", (e) => {
    if (require(`${__hooks}/pinn-benutzer.js`).isGuest(e)) return e.json(403, { error: "Nicht erlaubt." });
    const q = e.request.url.query();
    try {
        const lat = q.get("lat"), lon = q.get("lon");
        return e.json(200, require(`${__hooks}/pinn-karte.js`).search(q.get("q") || "", lat === "" ? NaN : Number(lat), lon === "" ? NaN : Number(lon)));
    } catch (err) {
        return e.json(200, { treffer: [], error: err.message });
    }
}, $apis.requireAuth("benutzer"));
