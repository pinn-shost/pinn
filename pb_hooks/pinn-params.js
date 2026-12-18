// pb_hooks/pinn-params.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Query parameters and own request/response headers of the API (since 2.0.0, stage E2b).
// The names are English now; the former German names keep working at every address - older app windows, service
// workers, links in push messages and add-ons not adapted to 2.0 still send them:
//   ?family= (?familie=), ?key= (?schluessel=), ?area= (?bereich=), ?language= (?sprache=), ?check= (?pruefen=),
//   ?prerelease= (?vorab=), ?collection= (?sammlung=), ?record= (?datensatz=), ?revision= (?stand=), ?days= (?tage=),
//   ?year= (?jahr=), ?user= (?benutzer=), ?wide= (?weit=)
//   X-Pinn-Device (X-Pinn-Geraet), X-Pinn-Device-Id (X-Pinn-Geraet-Id) – sent by the app;
//   X-Pinn-Signed-Out (X-Pinn-Abgemeldet) – sent by the server, always under both names.
// New parameter or header: English name, nothing to add here.

// English name -> former name
const PARAMS = {
    family: "familie", key: "schluessel", area: "bereich", language: "sprache", check: "pruefen", prerelease: "vorab",
    collection: "sammlung", record: "datensatz", revision: "stand", days: "tage", year: "jahr", user: "benutzer", wide: "weit",
};
const HEADERS = {
    "X-Pinn-Device": "X-Pinn-Geraet", "X-Pinn-Device-Id": "X-Pinn-Geraet-Id", "X-Pinn-Signed-Out": "X-Pinn-Abgemeldet",
};

function own(map, k) { return Object.prototype.hasOwnProperty.call(map, k); }
function raw(e, name) {
    try {
        const v = e.request.url.query().get(name);
        if (v !== undefined && v !== null && String(v) !== "") return String(v);
    } catch (err) { /* continue */ }
    try { return String((e.requestInfo().query || {})[name] || ""); } catch (err) { return ""; }
}
// Value of a query parameter by its English name ("" if missing); the former name counts as well
function get(e, name) {
    const v = raw(e, name);
    if (v !== "" || !own(PARAMS, name)) return v;
    return raw(e, PARAMS[name]);
}
// Value of a request header by its English name; the former name counts as well
function header(e, name) {
    let v = "";
    try { v = String(e.request.header.get(name) || ""); } catch (err) { v = ""; }
    if (v || !own(HEADERS, name)) return v;
    try { return String(e.request.header.get(HEADERS[name]) || ""); } catch (err) { return ""; }
}
// Sets a response header under its English and its former name (older app windows read the former one)
function setHeader(e, name, value) {
    try { e.response.header().set(name, value); } catch (err) { /* ignore */ }
    if (own(HEADERS, name)) { try { e.response.header().set(HEADERS[name], value); } catch (err) { /* ignore */ } }
}

module.exports = { PARAMS, HEADERS, get, header, setHeader };
