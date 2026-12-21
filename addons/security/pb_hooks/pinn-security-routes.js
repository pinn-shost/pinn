// pb_hooks/pinn-security-routes.js
// Not a *.pb.js -> only included via require() from the routes in security.pb.js (add-on "security", since add-on 2.0.0).
// One handler per action; "former" = the request came through the address of version 1.x (/api/pinn/sicherheit/…), then the answer
// keeps the former form (pinn-security.js toFormer) and the error texts carry the former markers (aus, ungueltig) as well.

function sec() { return require(`${__hooks}/pinn-security.js`); }
function users() { return require(`${__hooks}/pinn-users.js`); }
function isOn() { return require(`${__hooks}/pinn-addons.js`).isOn("security"); }
function noStore(e) { try { e.response.header().set("Cache-Control", "no-store"); } catch (err) { /* never mind */ } }
function off(e, former) {
    const out = { error: "The add-on \"Security\" is switched off.", code: "off", off: true };
    if (former) out.aus = true;
    return e.json(403, out);
}
function refuse(e, status, code, text) { return e.json(status, { error: text, code: code }); }
function failed(e, err) { return e.json(err.status || 400, { error: err.message, code: err.code || "error" }); }
function adminFamily(e) {
    const U = users();
    return U.isAdmin(e) && U.familyOf(e) ? U.familyOf(e) : "";
}

function dashboard(e, former) {
    noStore(e);
    if (!isOn()) return off(e, former);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    const body = e.requestInfo().body || {};
    const dev = dash.findDevice(body.key);
    if (!dev) {
        sleep(300);
        try { require(`${__hooks}/pinn-alarm.js`).countAndReport(e, "key", 20, 15 * 60 * 1000); } catch (err) { /* ignore */ }
        const out = { error: "This device is no (longer a) family dashboard.", code: "unknown_device", invalid: true };
        if (former) out.ungueltig = true;
        return e.json(404, out);
    }
    try {
        const out = sec().status(dev.getString("family"), "dashboard");
        return e.json(200, former ? sec().toFormer("status", out) : out);
    } catch (err) { return failed(e, err); }
}

function status(e, former) {
    noStore(e);
    const U = users();
    if (U.isGuest(e)) return refuse(e, 403, "guest", "Not allowed.");
    if (!isOn()) {
        const out = { active: false, groups: [], off: true };
        return e.json(200, former ? sec().toFormer("status", out) : out);
    }
    try {
        const out = sec().status(U.familyOf(e), "app");
        return e.json(200, former ? sec().toFormer("status", out) : out);
    } catch (err) { return failed(e, err); }
}

function lock(e, former) {
    noStore(e);
    const U = users();
    if (U.isGuest(e) || sec().isChildProfile(e.auth)) return refuse(e, 403, "not_allowed", "Not allowed.");
    if (!isOn()) return off(e, former);
    try { return e.json(200, sec().lock(U.familyOf(e), (e.requestInfo().body || {}).entity)); }
    catch (err) { return failed(e, err); }
}

function settings(e, former) {
    noStore(e);
    const fam = adminFamily(e);
    if (!fam) return refuse(e, 403, "admins_only", "Only admins of a family can do this.");
    if (!isOn()) return off(e, former);
    try {
        const out = sec().settings(fam);
        return e.json(200, former ? sec().toFormer("settings", out) : out);
    } catch (err) { return failed(e, err); }
}

function save(e, former) {
    noStore(e);
    const fam = adminFamily(e);
    if (!fam) return refuse(e, 403, "admins_only", "Only admins of a family can do this.");
    if (!isOn()) return off(e, former);
    try {
        const out = sec().save(fam, e.requestInfo().body || {});
        return e.json(200, former ? sec().toFormer("settings", out) : out);
    } catch (err) { return failed(e, err); }
}

function entities(e, former) {
    noStore(e);
    const fam = adminFamily(e);
    if (!fam) return refuse(e, 403, "admins_only", "Only admins of a family can do this.");
    if (!isOn()) return off(e, former);
    try {
        const out = sec().entities(fam);
        return e.json(200, former ? sec().toFormer("entities", out) : out);
    } catch (err) { return failed(e, err); }
}

module.exports = { dashboard, status, lock, settings, save, entities };
