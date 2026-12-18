// pinn. – forwarding of file paths with former collection names (since 2.0.0, routes in files.pb.js)

const SAFE = /^[A-Za-z0-9_.-]{1,200}$/;

// Temporary redirect to /api/files/<collection>/<id>/<file>, query kept
function forward(e, collection) {
    const id = String(e.request.pathValue("id") || "");
    const file = String(e.request.pathValue("file") || "");
    if (!SAFE.test(id) || !SAFE.test(file)) return e.json(404, { error: "not found" });
    let query = "";
    try { query = String(e.request.url.rawQuery || ""); } catch (err) { query = ""; }
    return e.redirect(307, "/api/files/" + collection + "/" + id + "/" + file + (query ? "?" + query : ""));
}

module.exports = { forward };
