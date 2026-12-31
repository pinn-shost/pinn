// pb_hooks/pinn-headers.js
// Not a *.pb.js file -> not loaded as a hook automatically, only pulled in via require() (network.pb.js, for every answer).
//
// Security headers (own module since 2.10.0):
//  - Embedding (since 1.165.1): pinn. may only be shown inside a frame of its own pages. A foreign web page could otherwise load
//    pinn. invisibly and catch clicks ("clickjacking"). Whoever wants to show pinn. in Home Assistant (webpage card) or a similar
//    page names its address in PINN_EINBETTEN (space or comma separated, e.g. "http://192.168.1.10:8123 https://ha.example.org").
//  - Content security policy of the app page: the browser only runs the files of pinn. itself and the inline scripts that are in
//    index.html (their checksums are taken from the installed file, so an update needs nothing here). Code smuggled in through
//    some text is not run. Event attributes (onclick="…") only run if they are listed in HANDLERS. An installed add-on that still
//    uses others keeps working: then event attributes are allowed in general, and the server log says so. PINN_CSP=off: no policy.
//  - Uploaded files (/api/files/): nothing in them is ever run (sandbox) - except PDF files, the viewers of the browsers need it.
//  - HSTS: only for https on the normal port, i.e. behind an own reverse proxy. With a port in the address (DuckDNS, :8443) it
//    would also force https on the other ports of the same name and lock people out of http://…:8090. PINN_HSTS=off: never.
//  - Scripts of foreign web pages may not read answers (CORS): only the pages in PINN_EINBETTEN. /api/health stays open.

const INDEX = "/pb_public/index.html";
const CACHE = "pinnPagePolicy";
// Event attributes used by pinn. and its add-ons, exactly as in the HTML (check-hooks.js compares them with the code)
const HANDLERS = [
    "event.stopPropagation()",
    "this.remove()",
    "if(this.naturalWidth&&this.naturalWidth<24)this.remove()",
    "PINN_I18N.keysFail()",
    "location.href=location.pathname+'?_r='+Date.now()",
];

function env(name) { try { return String($os.getenv(name) || "").trim(); } catch (e) { return ""; } }
function isOff(name) { return /^(off|aus|0|no|nein|false)$/i.test(env(name)); }
function embedders() {
    return env("PINN_EINBETTEN").split(/[\s,]+/).map(x => x.trim().replace(/\/+$/, ""))
        .filter(v => /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(v) || /^https?:\/\/\[[0-9A-Fa-f:]+\](:\d{1,5})?$/.test(v));
}
// Hex text -> base64 (the policy wants its checksums in base64)
function hexToBase64(hex) {
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    for (let i = 0; i < hex.length; i += 6) {
        const part = hex.slice(i, i + 6), n = parseInt((part + "000000").slice(0, 6), 16);
        out += abc[(n >> 18) & 63] + abc[(n >> 12) & 63] + (part.length > 2 ? abc[(n >> 6) & 63] : "=") + (part.length > 4 ? abc[n & 63] : "=");
    }
    return out;
}
function checksum(text) { return "'sha256-" + hexToBase64(String($security.sha256(text))) + "'"; }
// Contents of the inline scripts of a page, in the order a browser reads them (comments of the HTML are skipped)
function inlineScripts(html) {
    const out = [];
    let at = 0;
    for (;;) {
        const s = html.indexOf("<script", at), c = html.indexOf("<!--", at);
        if (s < 0) return out;
        if (c >= 0 && c < s) { at = html.indexOf("-->", c + 4) + 3; if (at < 3) return out; continue; }
        const open = html.indexOf(">", s) + 1, end = html.indexOf("</script>", open);
        if (!open || end < 0) return out;
        if (!/\ssrc\s*=/.test(html.slice(s, open))) out.push(html.slice(open, end));
        at = end + 9;
    }
}
// Event attributes in code that are not in HANDLERS
function unknownHandlers(lines) {
    return lines.map(l => l.replace(/^[^=]*=\\?["']/, "").replace(/\\$/, "")).filter(h => h && !HANDLERS.some(k => k === h));
}
function addonsNeedInline() {
    let text = "";
    try {
        text = toString($os.cmd("grep", "-rhoE", "[[:space:]]on(click|dblclick|error|load|change|input|submit|keydown|keyup|focus|blur|mouse[a-z]+|touch[a-z]+|pointer[a-z]+|toggle)=\\\\?\"[^\"]*", "/pb_public/js").output());
    } catch (e) { return !/exit status 1$/.test(String(e && e.message || e).trim()); }   // 1 = nothing found; tool missing -> allow
    return unknownHandlers(text.split("\n")).length > 0;
}
function pagePolicy() {
    let stamp = "";
    try { const f = $os.stat(INDEX); stamp = f.size() + "." + f.modTime().unixMilli(); } catch (e) { return ""; }
    let c = null;
    try { c = $app.store().get(CACHE); } catch (e) { c = null; }
    if (c && c.stamp === stamp) return c.text;
    const scripts = inlineScripts(toString($os.readFile(INDEX))).map(checksum);
    const inline = addonsNeedInline();
    if (inline) console.log("[Network] An add-on uses event attributes in its HTML – the content security policy allows them.");
    const text = [
        "default-src 'self'",
        "script-src 'self' 'wasm-unsafe-eval' " + scripts.join(" "),
        "script-src-attr " + (inline ? "'unsafe-inline'" : "'unsafe-hashes' " + HANDLERS.map(checksum).join(" ")),
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: http: https:",
        "font-src 'self' data:",
        "connect-src 'self' data: blob: https:",
        "media-src 'self' data: blob: http: https:",
        "worker-src 'self' blob:",
        "frame-src 'self' data: blob: http: https:",
        "object-src 'none'", "base-uri 'self'", "form-action 'self'",
    ].join("; ");
    try { $app.store().set(CACHE, { stamp: stamp, text: text }); } catch (e) { /* next time */ }
    return text;
}

function set(e) {
    const h = e.response.header(), path = String(e.request.url.path || ""), extra = embedders();
    const frame = "frame-ancestors 'self'" + (extra.length ? " " + extra.join(" ") : "");
    let policy = "";
    if (path.indexOf("/api/files/") === 0) {
        if (!/\.pdf$/i.test(path)) policy = "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; sandbox";
    } else if (path.indexOf("/api/") !== 0 && path.indexOf("/_") !== 0 && (!/\.[A-Za-z0-9]+$/.test(path) || /\.html$/i.test(path)) && !isOff("PINN_CSP")) {
        try { policy = pagePolicy(); } catch (err) { console.log("[Network] Content security policy not built: " + err.message); }
    }
    h.set("Content-Security-Policy", (policy ? policy + "; " : "") + frame);
    if (!extra.length) h.set("X-Frame-Options", "SAMEORIGIN");
    if (!h.get("X-Content-Type-Options")) h.set("X-Content-Type-Options", "nosniff");
    h.set("Referrer-Policy", "strict-origin-when-cross-origin");
    h.set("Permissions-Policy", "usb=(), serial=(), hid=(), midi=(), payment=(), browsing-topics=()");
    const host = String(e.request.host || "");
    if (host && !/:\d+$/.test(host) && !isOff("PINN_HSTS") && require(`${__hooks}/pinn-sessions.js`).isHttps(e)) h.set("Strict-Transport-Security", "max-age=15552000");
    // CORS: PocketBase itself allows every origin
    if (path !== "/api/health" && h.get("Access-Control-Allow-Origin")) {
        const origin = String(e.request.header.get("Origin") || "");
        h.add("Vary", "Origin");
        if (origin && extra.indexOf(origin) >= 0) h.set("Access-Control-Allow-Origin", origin);
        else h.del("Access-Control-Allow-Origin");
    }
}

module.exports = { HANDLERS, set, hexToBase64, inlineScripts, unknownHandlers };
