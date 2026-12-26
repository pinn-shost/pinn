// pb_hooks/pinn-caldav.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Own CalDAV servers (Baïkal, Radicale, Nextcloud, Synology Calendar …) as the third kind of personal
// calendar account next to iCloud and Google (since 1.182.0). The account itself (server address, user
// name, encrypted password) lives in the locked collection "kalender_konten" (pinn-calendar-accounts.js,
// art "caldav"); this module only speaks to the server.
//
// Security
//  - Allow list: the server only ever talks to addresses from the environment value PINN_CALDAV_HOSTS
//    (set-up → "Advanced", or the .env). Every request is checked - also every address the CalDAV server
//    hands back (calendar home, calendars, events). An empty list switches CalDAV off.
//  - Only HTTPS. Plain HTTP only for home-network addresses (private IPv4, Tailscale 100.64.0.0/10,
//    names without a dot, .local/.lan/.home/.home.arpa/.internal/.fritz.box) that are written WITH
//    "http://" in the list.
//  - Sign-in: Basic or Digest. The first request goes out without a password; the server's answer decides
//    which way is used - so a Digest server never sees the password in plain text.
//  - The password never leaves the server (encrypted in "kalender_konten", same key as iCloud).
//  - Redirects: the HTTP client of PocketBase follows them by itself; it never forwards the sign-in to
//    another host, and the servers on the list are chosen by the admin.
//
// Allow list (space or comma separated):
//   dav.example.org            HTTPS, any port
//   dav.example.org:8443       HTTPS, only this port
//   *.example.org              HTTPS, every sub-domain of example.org
//   https://dav.example.org    the same as without a scheme
//   http://192.168.1.20:5232   plain HTTP - only for home-network addresses
//
// An account object for calendar-sync.js: { kind: "caldav", host, xmlHeaders, calendars, dav }.
// dav = { server, user, password, key, base } - calendar-sync.js sends every request of such an account
// through send() below (allow list + sign-in).

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const ENV = "PINN_CALDAV_HOSTS";
const LIST_CACHE_MS = 10 * 60 * 1000;
const TIMEOUT = 30;

// Messages for the app (English, translated in the app – pinn-messages.js, keys srv.caldav*). Getters: the text is made when it is used.
const MSG = {
    get off() { return srvMsg("srv.caldavOff"); },
    get notAllowed() { return srvMsg("srv.caldavNotAllowed"); },
    get httpHome() { return srvMsg("srv.caldavHttpHome"); },
    get badUrl() { return srvMsg("srv.caldavBadUrl"); },
    get missing() { return srvMsg("srv.caldavMissing"); },
    get auth() { return srvMsg("srv.caldavAuth"); },
    get notFound() { return srvMsg("srv.caldavNotFound"); },
    get unreachable() { return srvMsg("srv.caldavUnreachable"); },
    get server() { return srvMsg("srv.caldavServer"); },
    get badAddress() { return srvMsg("srv.caldavBadAddress"); },
};

function fail(key, status) {
    const err = new Error(MSG[key] || String(key));
    err.caldav = key;
    if (status) err.status = status;
    return err;
}

// ---------------------------------------------------------------------------------------------
// Allow list
// ---------------------------------------------------------------------------------------------
function readEnv() {
    try { return String($os.getenv(ENV) || ""); } catch (e) { return ""; }
}

function isIpv4(host) {
    return /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(host);
}

// Home network: private IPv4, loopback, Tailscale, names without a dot and typical home suffixes
function isHomeHost(host) {
    const h = String(host || "").toLowerCase();
    if (!h) return false;
    if (isIpv4(h)) {
        const p = h.split(".").map(Number);
        if (p[0] === 10 || p[0] === 127) return true;
        if (p[0] === 192 && p[1] === 168) return true;
        if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
        if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true; // Tailscale / CGNAT
        return false;
    }
    if (h.indexOf(".") === -1) return /^[a-z0-9-]{1,63}$/.test(h); // e.g. a Docker service "baikal"
    return /\.(local|lan|home|home\.arpa|internal|fritz\.box)$/.test(h);
}

// One entry of the list -> { scheme, host, port, wildcard, text } or null
function parseEntry(raw) {
    let s = String(raw || "").trim().toLowerCase();
    if (!s) return null;
    let scheme = "https";
    const m = /^(https?):\/\//.exec(s);
    if (m) { scheme = m[1]; s = s.slice(m[0].length); }
    s = s.replace(/\/+$/, "");
    const hm = /^(\*\.)?([a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*)(:(\d{1,5}))?$/.exec(s);
    if (!hm) return null;
    const wildcard = !!hm[1];
    const host = hm[2];
    const port = hm[7] || "";
    if (port && (Number(port) < 1 || Number(port) > 65535)) return null;
    if (wildcard && host.indexOf(".") === -1) return null; // "*.lan" alone is too wide
    if (scheme === "http" && (wildcard || !isHomeHost(host))) return null; // plain HTTP only for home addresses
    return { scheme: scheme, host: host, port: port, wildcard: wildcard, text: (scheme === "http" ? "http://" : "") + (wildcard ? "*." : "") + host + (port ? ":" + port : "") };
}

// { entries, invalid } of the list in the environment (or of a given text - for the set-up check)
function parseList(text) {
    const raw = text === undefined ? readEnv() : String(text || "");
    const entries = [];
    const invalid = [];
    raw.split(/[\s,;]+/).forEach(part => {
        if (!part) return;
        const e = parseEntry(part);
        if (e) entries.push(e); else invalid.push(part);
    });
    return { entries: entries, invalid: invalid };
}

function available() {
    return parseList().entries.length > 0;
}

// For the app: the allowed servers as text (e.g. "dav.example.org", "http://192.168.1.20:5232")
function allowedForDisplay() {
    return parseList().entries.map(e => e.text);
}

// Address -> { scheme, host, port, origin, path } or null (no user info, no spaces, no IPv6)
function parseUrl(url) {
    const m = /^(https?):\/\/([^\/?#]*)([^#]*)/i.exec(String(url || ""));
    if (!m) return null;
    const auth = m[2];
    if (!auth || /[@\\\s\[\]]/.test(auth)) return null;
    const hp = /^([a-z0-9.-]+)(:(\d{1,5}))?$/i.exec(auth);
    if (!hp) return null;
    const scheme = m[1].toLowerCase();
    const host = hp[1].toLowerCase();
    const port = hp[3] || "";
    const path = m[3] || "/";
    if (/[\s\\]/.test(path)) return null;
    return { scheme: scheme, host: host, port: port, origin: scheme + "://" + host + (port ? ":" + port : ""), path: path.charAt(0) === "/" ? path : "/" + path };
}

function entryMatches(entry, u) {
    if (entry.scheme !== u.scheme) return false;
    const hostOk = entry.wildcard ? (u.host.length > entry.host.length + 1 && u.host.slice(-(entry.host.length + 1)) === "." + entry.host) : u.host === entry.host;
    if (!hostOk) return false;
    if (!entry.port) return true;
    return (u.port || (u.scheme === "https" ? "443" : "80")) === entry.port;
}

function allowed(url) {
    const u = parseUrl(url);
    if (!u) return false;
    if (u.scheme === "http" && !isHomeHost(u.host)) return false;
    return parseList().entries.some(e => entryMatches(e, u));
}

// Address typed in by the user -> full address, or an error with a message for the app
function normalizeServer(input) {
    let s = String(input || "").trim();
    if (!s) throw fail("missing");
    if (!/^[a-z]+:\/\//i.test(s)) s = "https://" + s;
    const u = parseUrl(s);
    if (!u || !/^https?:$/i.test(u.scheme + ":")) throw fail("badUrl");
    if (!available()) throw fail("off");
    if (allowed(u.origin + u.path)) return u.origin + u.path;
    if (u.scheme === "http") throw fail("httpHome");
    throw fail("notAllowed");
}

// href from the server (absolute or a path) -> full, allowed address
function resolve(ctx, href, base) {
    const h = String(href == null ? "" : href).replace(/&amp;/g, "&").trim();
    const b = parseUrl(base || ctx.base || ctx.server);
    let url;
    if (/^https?:\/\//i.test(h)) {
        url = h;
    } else if (h.charAt(0) === "/" && h.charAt(1) !== "/" && !/[\\\s]/.test(h)) {
        if (!b) throw fail("badUrl");
        url = b.origin + h;
    } else if (h && h.charAt(0) !== "/" && !/[\\\s:]/.test(h) && b) {
        const dir = b.path.replace(/[^\/]*$/, "");
        url = b.origin + dir + h;
    } else {
        throw fail("badAddress");
    }
    if (!allowed(url)) throw fail("badAddress");
    return url;
}

// ---------------------------------------------------------------------------------------------
// Sign-in (Basic / Digest)
// ---------------------------------------------------------------------------------------------
function utf8Bytes(str) {
    const out = [];
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
            const d = s.charCodeAt(i + 1);
            if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
        }
        if (c < 0x80) out.push(c);
        else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
}

function base64(str) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const b = utf8Bytes(str);
    let out = "";
    for (let i = 0; i < b.length; i += 3) {
        const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
        out += chars.charAt((n >> 18) & 63) + chars.charAt((n >> 12) & 63) +
            (i + 1 < b.length ? chars.charAt((n >> 6) & 63) : "=") + (i + 2 < b.length ? chars.charAt(n & 63) : "=");
    }
    return out;
}

// MD5 in JavaScript - only used if PocketBase has no $security.md5
function md5js(str) {
    const bytes = utf8Bytes(str);
    const K = [], S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    const len = bytes.length;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const bits = len * 8;
    for (let i = 0; i < 8; i++) bytes.push(i < 4 ? (bits >>> (8 * i)) & 255 : (i === 4 ? Math.floor(bits / 4294967296) & 255 : 0));
    let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    for (let off = 0; off < bytes.length; off += 64) {
        const M = [];
        for (let i = 0; i < 16; i++) M[i] = bytes[off + i * 4] | (bytes[off + i * 4 + 1] << 8) | (bytes[off + i * 4 + 2] << 16) | (bytes[off + i * 4 + 3] << 24);
        let A = a0, B = b0, C = c0, D = d0;
        for (let i = 0; i < 64; i++) {
            let F, g;
            if (i < 16) { F = (B & C) | (~B & D); g = i; }
            else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
            else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
            else { F = C ^ (B | ~D); g = (7 * i) % 16; }
            const tmp = D;
            D = C;
            C = B;
            const x = (A + F + K[i] + M[g]) | 0;
            B = (B + ((x << S[i]) | (x >>> (32 - S[i])))) | 0;
            A = tmp;
        }
        a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    let hex = "";
    [a0, b0, c0, d0].forEach(w => { for (let i = 0; i < 4; i++) hex += ((w >>> (8 * i)) & 255).toString(16).padStart(2, "0"); });
    return hex;
}

function md5(str) {
    try {
        if (typeof $security !== "undefined" && typeof $security.md5 === "function") return String($security.md5(String(str))).toLowerCase();
    } catch (e) { /* fall back */ }
    return md5js(str);
}
function sha256(str) {
    return String($security.sha256(String(str))).toLowerCase();
}

function headerValues(res, name) {
    const h = res && res.headers;
    if (!h) return [];
    const want = String(name).toLowerCase();
    const out = [];
    try {
        Object.keys(h).forEach(k => {
            if (String(k).toLowerCase() !== want) return;
            const v = h[k];
            if (Array.isArray(v)) v.forEach(x => out.push(String(x)));
            else if (v !== undefined && v !== null) out.push(String(v));
        });
    } catch (e) { /* no headers */ }
    return out;
}

// WWW-Authenticate -> { basic, digest: { realm, nonce, qop, opaque, algorithm, stale } | null }
function parseChallenges(res) {
    const out = { basic: false, digest: null };
    headerValues(res, "WWW-Authenticate").forEach(v => {
        const parts = String(v).split(/(?=\b(?:Basic|Digest|Bearer|Negotiate|NTLM)\b)/i);
        parts.forEach(p => {
            const t = p.trim();
            if (/^basic\b/i.test(t)) { out.basic = true; return; }
            if (!/^digest\b/i.test(t)) return;
            const params = {};
            const re = /([a-z0-9_-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]*))/gi;
            let m;
            while ((m = re.exec(t.slice(6))) !== null) params[m[1].toLowerCase()] = m[2] !== undefined ? m[2].replace(/\\(.)/g, "$1") : m[3];
            const alg = String(params.algorithm || "MD5").toUpperCase();
            if (["MD5", "MD5-SESS", "SHA-256", "SHA-256-SESS"].indexOf(alg) === -1) return;
            // prefer SHA-256 if the server offers both
            if (out.digest && /^SHA-256/.test(out.digest.algorithm) && !/^SHA-256/.test(alg)) return;
            out.digest = {
                realm: params.realm || "", nonce: params.nonce || "", opaque: params.opaque || "",
                qop: params.qop || "", algorithm: alg, stale: /^true$/i.test(params.stale || ""),
            };
        });
    });
    return out;
}

function storeGet(key) { try { return $app.store().get(key); } catch (e) { return null; } }
function storeSet(key, value) { try { $app.store().set(key, value); } catch (e) { /* optional */ } }
function storeRemove(key) { try { $app.store().remove(key); } catch (e) { /* ignore */ } }
function authKey(ctx) { return "pinnCaldavAuth:" + (ctx.key || ctx.user + "@" + ctx.server); }

function authState(ctx) {
    if (!ctx.auth) {
        const saved = storeGet(authKey(ctx));
        ctx.auth = saved && saved.mode ? { mode: saved.mode, ch: saved.ch || null, nc: Number(saved.nc) || 0 } : { mode: "", ch: null, nc: 0 };
    }
    return ctx.auth;
}
function saveAuth(ctx) {
    const a = ctx.auth || {};
    storeSet(authKey(ctx), { mode: a.mode || "", ch: a.ch || null, nc: a.nc || 0 });
}
function resetAuth(ctx) {
    ctx.auth = null;
    storeRemove(authKey(ctx));
}

function randomHex(n) {
    try { return String($security.randomStringWithAlphabet(n, "0123456789abcdef")); } catch (e) { /* fall back */ }
    let s = "";
    for (let i = 0; i < n; i++) s += "0123456789abcdef".charAt(Math.floor(Math.random() * 16));
    return s;
}

function digestHeader(ctx, method, url) {
    const a = authState(ctx);
    const ch = a.ch || {};
    const u = parseUrl(url);
    const uri = u ? u.path : "/";
    const hash = /^SHA-256/.test(ch.algorithm) ? sha256 : md5;
    const qop = String(ch.qop || "").split(/\s*,\s*/).indexOf("auth") !== -1 ? "auth" : "";
    a.nc = (a.nc || 0) + 1;
    const nc = ("00000000" + a.nc.toString(16)).slice(-8);
    const cnonce = randomHex(16);
    let ha1 = hash(ctx.user + ":" + ch.realm + ":" + ctx.password);
    if (/-SESS$/.test(ch.algorithm)) ha1 = hash(ha1 + ":" + ch.nonce + ":" + cnonce);
    const ha2 = hash(String(method).toUpperCase() + ":" + uri);
    const response = qop ? hash(ha1 + ":" + ch.nonce + ":" + nc + ":" + cnonce + ":" + qop + ":" + ha2) : hash(ha1 + ":" + ch.nonce + ":" + ha2);
    const q = (v) => '"' + String(v).replace(/(["\\])/g, "\\$1") + '"';
    let h = "Digest username=" + q(ctx.user) + ", realm=" + q(ch.realm) + ", nonce=" + q(ch.nonce) + ", uri=" + q(uri) +
        ", algorithm=" + ch.algorithm + ", response=" + q(response);
    if (ch.opaque) h += ", opaque=" + q(ch.opaque);
    if (qop) h += ", qop=" + qop + ", nc=" + nc + ", cnonce=" + q(cnonce);
    return h;
}

function authHeader(ctx, method, url) {
    const a = authState(ctx);
    if (a.mode === "basic") return "Basic " + base64(ctx.user + ":" + ctx.password);
    if (a.mode === "digest" && a.ch) return digestHeader(ctx, method, url);
    return "";
}

function textOf(res) {
    if (!res) return "";
    if (typeof res.raw === "string") return res.raw;
    try {
        const b = res.body;
        if (b === undefined || b === null) return "";
        if (typeof b === "string") return b;
        if (typeof toString === "function") {
            const t = toString(b);
            if (typeof t === "string" && t.indexOf("[object") !== 0) return t;
        }
        let s = "";
        for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
        try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
    } catch (e) { return ""; }
}

// One request to the CalDAV server (allow list + sign-in). opts: { url, method, headers, body, timeout }.
// Returns a plain copy of the PocketBase answer with .text (body as text). Network errors -> MSG.unreachable.
function send(ctx, opts) {
    const url = String(opts.url || "");
    if (!allowed(url)) throw fail("badAddress");
    const method = String(opts.method || "GET").toUpperCase();
    const base = {};
    Object.keys(opts.headers || {}).forEach(k => {
        const v = opts.headers[k];
        if (String(k).toLowerCase() === "authorization" || v === undefined || v === null) return;
        base[k] = String(v);
    });
    const once = () => {
        const headers = Object.assign({}, base);
        const auth = authHeader(ctx, method, url);
        if (auth) headers.Authorization = auth;
        let res;
        try {
            res = $http.send({ url: url, method: method, timeout: opts.timeout || TIMEOUT, headers: headers, body: opts.body === undefined ? "" : String(opts.body) });
        } catch (e) {
            const err = fail("unreachable");
            err.detail = e && e.message;
            throw err;
        }
        // The answer of $http.send is a Go object: new fields cannot be added to it (they are silently lost).
        // Copy what we need into a plain object instead.
        return { statusCode: res.statusCode, headers: res.headers, cookies: res.cookies, raw: res.raw, body: res.body, text: textOf(res) };
    };
    let res = once();
    if (res.statusCode !== 401) return res;
    // 401: learn the sign-in from the server's challenge and try once more
    const a = authState(ctx);
    const ch = parseChallenges(res);
    const had = a.mode;
    if (ch.digest && (had !== "digest" || ch.digest.stale || !a.ch || a.ch.nonce !== ch.digest.nonce)) {
        a.mode = "digest";
        a.ch = ch.digest;
        a.nc = 0;
    } else if (!ch.digest && had !== "basic" && (ch.basic || !had)) {
        a.mode = "basic";
        a.ch = null;
    } else {
        return res; // the same way failed again: wrong password
    }
    saveAuth(ctx);
    res = once();
    if (res.statusCode !== 401 && a.mode === "digest") saveAuth(ctx); // keep the nonce counter
    return res;
}

// ---------------------------------------------------------------------------------------------
// Little XML helpers (the answers are small and well known - no full XML parser)
// ---------------------------------------------------------------------------------------------
function decodeXml(s) {
    return String(s || "")
        .replace(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/, "$1")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/&amp;/g, "&");
}
function responses(raw) {
    const out = [];
    const re = /<(?:[a-z0-9_-]+:)?response(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?response\s*>/gi;
    let m;
    while ((m = re.exec(String(raw || ""))) !== null) out.push(m[1]);
    return out;
}
// Inner text of the first element with this local name (in an OK propstat if there are several)
function element(chunk, name) {
    const re = new RegExp("<(?:[a-z0-9_-]+:)?" + name + "(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</(?:[a-z0-9_-]+:)?" + name + "\\s*>)", "i");
    const m = re.exec(String(chunk || ""));
    return m ? (m[1] === undefined ? "" : m[1]) : null;
}
function okProps(chunk) {
    // join the propstat blocks with status 200 (404 blocks name the properties the server does not have)
    const blocks = [];
    const re = /<(?:[a-z0-9_-]+:)?propstat(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-z0-9_-]+:)?propstat\s*>/gi;
    let m;
    while ((m = re.exec(String(chunk || ""))) !== null) {
        const st = element(m[1], "status") || "";
        if (!st || / 2\d\d /.test(st + " ")) blocks.push(m[1]);
    }
    return blocks.length ? blocks.join("\n") : String(chunk || "");
}
function hrefOf(chunk) {
    const v = element(chunk, "href");
    return v === null ? "" : decodeXml(v.trim());
}
function hrefInside(chunk, name) {
    const inner = element(chunk, name);
    return inner ? hrefOf(inner) : "";
}
function hasChild(inner, name) {
    return new RegExp("<(?:[a-z0-9_-]+:)?" + name + "[\\s/>]", "i").test(String(inner || ""));
}

// ---------------------------------------------------------------------------------------------
// Find the calendars
// ---------------------------------------------------------------------------------------------
const XML_HEADERS = { "Content-Type": "text/xml; charset=utf-8" };
const NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:cs="http://calendarserver.org/ns/" xmlns:ic="http://apple.com/ns/ical/"';

function propfind(ctx, url, depth, props) {
    return send(ctx, {
        url: url, method: "PROPFIND",
        headers: Object.assign({ Depth: String(depth) }, XML_HEADERS),
        body: '<?xml version="1.0" encoding="utf-8"?><d:propfind ' + NS + '><d:prop>' + props + '</d:prop></d:propfind>',
    });
}
function isMulti(res) { return res && (res.statusCode === 207 || (res.statusCode === 200 && /multistatus/i.test(res.text))); }

// Addresses to try, in order: the address typed in, /.well-known/caldav and the usual paths
function candidates(server) {
    const u = parseUrl(server);
    if (!u) return [];
    const list = [u.origin + u.path];
    ["/.well-known/caldav", "/dav.php/", "/baikal/html/dav.php/", "/baikal/dav.php/", "/remote.php/dav/", "/caldav/", "/dav/", "/"].forEach(p => {
        const x = u.origin + p;
        if (list.indexOf(x) === -1 && list.indexOf(x.replace(/\/$/, "")) === -1) list.push(x);
    });
    return list;
}

// -> calendar home address. Errors: auth (wrong password), notFound, unreachable
function discoverHome(ctx) {
    const tried = candidates(ctx.server);
    for (let i = 0; i < tried.length; i++) {
        const url = tried[i];
        if (!allowed(url)) continue;
        const res = propfind(ctx, url, 0, "<d:current-user-principal/><c:calendar-home-set/><d:resourcetype/>");
        if (res.statusCode === 401) throw fail("auth", 401);
        if (!isMulti(res)) continue;
        const props = okProps(responses(res.text)[0] || res.text);
        let home = hrefInside(props, "calendar-home-set");
        if (home) return resolve(ctx, home, url);
        const principal = hrefInside(props, "current-user-principal");
        if (principal) {
            const purl = resolve(ctx, principal, url);
            const pres = propfind(ctx, purl, 0, "<c:calendar-home-set/>");
            if (pres.statusCode === 401) throw fail("auth", 401);
            if (isMulti(pres)) {
                home = hrefInside(okProps(responses(pres.text)[0] || pres.text), "calendar-home-set");
                if (home) return resolve(ctx, home, purl);
            }
        }
        // the address of a single calendar or of the home itself was typed in
        const rt = element(props, "resourcetype");
        if (rt && hasChild(rt, "calendar")) return url.replace(/[^\/]*\/?$/, "");
    }
    throw fail("notFound");
}

// Calendars (events) in the home: [{ name, href, writable, ctag, color }]
function listCalendars(ctx, home) {
    const res = propfind(ctx, home, 1, "<d:displayname/><d:resourcetype/><c:supported-calendar-component-set/><d:current-user-privilege-set/><cs:getctag/><d:sync-token/><ic:calendar-color/>");
    if (res.statusCode === 401) throw fail("auth", 401);
    if (!isMulti(res)) throw fail("server", res.statusCode);
    const homePath = (parseUrl(home) || {}).path || "";
    const out = [];
    responses(res.text).forEach(chunk => {
        const href = hrefOf(chunk);
        if (!href) return;
        const props = okProps(chunk);
        const rt = element(props, "resourcetype");
        if (!rt || !hasChild(rt, "calendar")) return;
        let full;
        try { full = resolve(ctx, href, home); } catch (e) { return; } // not on the allow list: leave it out
        const path = (parseUrl(full) || {}).path || href;
        if (path.replace(/\/$/, "") === homePath.replace(/\/$/, "")) return;
        const comps = element(props, "supported-calendar-component-set");
        if (comps && /VEVENT|VTODO|VJOURNAL/i.test(comps) && !/["']VEVENT["']/i.test(comps)) return; // task list only
        const priv = element(props, "current-user-privilege-set");
        let writable;
        if (priv !== null && priv !== "") writable = /<(?:[a-z0-9_-]+:)?(write|write-content|all|bind)[\s/>]/i.test(priv);
        let name = decodeXml((element(props, "displayname") || "").trim());
        if (!name) {
            const seg = path.replace(/\/$/, "").split("/").pop() || "Kalender";
            try { name = decodeURIComponent(seg); } catch (e) { name = seg; }
        }
        const color = decodeXml((element(props, "calendar-color") || "").trim());
        out.push({
            name: name.slice(0, 200),
            href: path,
            writable: writable,
            ctag: decodeXml((element(props, "getctag") || element(props, "sync-token") || "").trim()),
            color: /^#[0-9a-f]{6}/i.test(color) ? color.slice(0, 7).toUpperCase() : "",
        });
    });
    return out;
}

// Account object for calendar-sync.js (list cached 10 minutes, like iCloud)
function account(ctx, forceFresh) {
    const cacheKey = "pinnCaldavCals:" + (ctx.key || ctx.user + "@" + ctx.server);
    if (!forceFresh) {
        const c = storeGet(cacheKey);
        if (c && c.server === ctx.server && c.user === ctx.user && (Date.now() - c.ts) < LIST_CACHE_MS && allowed(c.home)) {
            ctx.base = c.home;
            return { kind: "caldav", host: parseUrl(c.home).origin, xmlHeaders: Object.assign({}, XML_HEADERS), calendars: c.calendars, dav: ctx };
        }
    }
    const home = discoverHome(ctx);
    ctx.base = home;
    const calendars = listCalendars(ctx, home);
    storeSet(cacheKey, { ts: Date.now(), server: ctx.server, user: ctx.user, home: home, calendars: calendars });
    return { kind: "caldav", host: parseUrl(home).origin, xmlHeaders: Object.assign({}, XML_HEADERS), calendars: calendars, dav: ctx };
}

function forget(key) {
    storeRemove("pinnCaldavCals:" + key);
    storeRemove("pinnCaldavAuth:" + key);
}

// Change marker of one calendar (ctag or sync-token) - "" if the server has none
function collectionTag(ctx, url) {
    try {
        const res = propfind(ctx, url, 0, "<cs:getctag/><d:sync-token/>");
        if (!isMulti(res)) return "";
        const props = okProps(responses(res.text)[0] || res.text);
        return decodeXml((element(props, "getctag") || element(props, "sync-token") || "").trim());
    } catch (e) { return ""; }
}

module.exports = {
    ENV, MSG, available, allowed, allowedForDisplay, parseList, parseEntry, isHomeHost, parseUrl, normalizeServer, resolve,
    send, account, forget, collectionTag, resetAuth, parseChallenges, base64, md5, md5js, decodeXml,
    // helpers for the answers of a DAV server (since 2.4.0 also used by the add-on "contacts" for CardDAV)
    xml: { responses, element, okProps, hrefOf, hrefInside, hasChild }, isMulti,
};
