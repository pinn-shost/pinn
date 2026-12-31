// pb_hooks/network.pb.js
// Protection for pinn. behind an own reverse proxy (since 1.152.0). The logic lives in pinn-network.js.
//
// Requests from the internet (the visitor address is not in the home network, see pinn-network.js) never reach:
//   /_/                                     the PocketBase administration (dashboard)
//   /api/collections/_superusers/...        sign-in and management of PocketBase superusers
//   /api/settings, /api/backups, /api/logs, /api/crons, /api/collections[/<name>], /api/collections/import
//                                           PocketBase administration interfaces (superusers only anyway)
//   /api/collections/<name>/auth-with-..., request-..., confirm-..., impersonate
//                                           PocketBase's own sign-in ways - pinn. signs in via /api/pinn/login and only
//                                           renews with auth-refresh, which stays allowed
// In the home network (and via Tailscale/WireGuard) everything stays as before.
// Answer: 403 with a short note. Security warning to the admins (pinn-alarm.js): at once for a sign-in attempt
// (POST to auth-with-…/request-…), otherwise after 10 refused requests from the same address within 10 minutes -
// single visits by bots that scan the internet do not cause a push.

routerUse((e) => {
    let path = "";
    try { path = String(e.request.url.path || ""); } catch (err) { return e.next(); }
    const admin = path === "/_" || path.indexOf("/_/") === 0;
    const pbApi = /^\/api\/(settings|backups|logs|crons)(\/|$)/.test(path) ||
        /^\/api\/collections\/?$/.test(path) ||
        /^\/api\/collections\/[^\/]+\/?$/.test(path) ||
        /^\/api\/collections\/_superusers(\/|$)/.test(path) ||
        /^\/api\/collections\/[^\/]+\/(auth-with-|request-|confirm-|impersonate)/.test(path);
    if (!admin && !pbApi) return e.next();
    let outside = true;
    try { outside = require(`${__hooks}/pinn-network.js`).fromOutside(e); } catch (err) { outside = true; }
    if (!outside) return e.next();
    e.response.header().set("Cache-Control", "no-store");
    try {
        const alarm = require(`${__hooks}/pinn-alarm.js`);
        let post = false;
        try { post = String(e.request.method || "").toUpperCase() === "POST"; } catch (err) { post = false; }
        if (post && /\/(auth-with-|request-|confirm-|impersonate)/.test(path)) alarm.report(e, "admin_access", { extra: "Sign-in attempt: " + path });
        else alarm.countAndReport(e, "admin_access", 10, 10 * 60 * 1000);
    } catch (err) { /* ignore */ }
    if (admin) return e.string(403, "pinn.: the PocketBase admin can only be reached from the home network.");
    return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { status: 403, message: require(`${__hooks}/pinn-messages.js`).msg("srv.homeNetworkOnly"), data: {} }));
});

// Check for admins (since 1.165.1): how does pinn. see the device that asks - home network or internet?
// Settings → Admin → System → "Access from outside". Behind an own reverse proxy that does not pass on the real
// visitor (or with Docker's userland proxy) every visitor looks like the home network - then the protection above
// does not work. The admin tests it once on the phone without Wi-Fi.
//   GET /api/pinn/network/check -> { adresse, intern, proxy: { gesetzt, wert } }
["/api/pinn/network/check", "/api/pinn/netz/pruefen"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.adminsOnly") }));
    const n = require(`${__hooks}/pinn-network.js`);
    const ip = n.visitor(e);
    let value = "";
    try { value = String($os.getenv(n.ENV_NETWORKS) || "").trim(); } catch (err) { value = ""; }
    e.response.header().set("Cache-Control", "no-store");
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { address: n.ipText(ip), internal: !!ip && n.isInternal(ip), proxy: { isSet: !!value, value: value.slice(0, 200) } }));
}, $apis.requireAuth("profiles")));

// Headers for every answer (pinn-headers.js): protection against embedding (since 1.165.1), and since 2.10.0 a content security
// policy for the app, HSTS, Referrer-Policy, Permissions-Policy and no access for scripts of foreign web pages (CORS)
routerUse((e) => {
    try { require(`${__hooks}/pinn-headers.js`).set(e); } catch (err) { console.log("[Network] Headers not set: " + err.message); }
    return e.next();
});

// Not too many requests from one address on the internet (since 2.10.0, see pinn-network.js)
onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-network.js`).ensureRateLimits(); } catch (err) { console.log("[Network] Limit for requests not set up: " + err.message); }
});
