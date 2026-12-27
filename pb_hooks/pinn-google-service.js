// pb_hooks/pinn-google-service.js (since 2.7.0)
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Google calendars through a SERVICE ACCOUNT: an account that belongs to pinn. instead of a person. Somebody creates it once in
// the Google Cloud, gives pinn. its key file (JSON) and shares the calendars with its address in Google Calendar, the same
// way as with a person. No sign-in, no "Testing" status, and so nothing that ends after 7 days.
//
// This file only knows the key file and Google: reading the file, signing (RS256), fetching the access key and putting a shared
// calendar on the list of the service account. Google does not do the last step by itself: for a person a shared calendar
// appears after a click in the mail, a service account has to add it through the API with the address of the calendar.
// Who owns which service account: pinn-calendar-accounts.js (one per profile, so that nobody sees the calendars of others).
//
// PocketBase can only sign with HS256. Google wants RS256, therefore the signature is calculated here with BigInt (a few
// milliseconds, about once an hour).

// English message for the app, translated there (pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
function google() { return require(`${__hooks}/pinn-google.js`); }

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CALENDAR_LIST_URL = "https://www.googleapis.com/calendar/v3/users/me/calendarList";
const SCOPE = "https://www.googleapis.com/auth/calendar";
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const MAX_FILE = 10000;

// ---------------------------------------------------------------------------------------------
// Bytes
// ---------------------------------------------------------------------------------------------
function bytesFromBase64(text) {
    const out = [];
    let buf = 0, bits = 0;
    const s = String(text || "");
    for (let i = 0; i < s.length; i++) {
        const v = B64.indexOf(s.charAt(i));
        if (v < 0) continue;
        buf = (buf << 6) | v;
        bits += 6;
        if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); buf &= (1 << bits) - 1; }
    }
    return out;
}
function base64Url(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
        const chars = B64.charAt(n >> 18) + B64.charAt((n >> 12) & 63) + B64.charAt((n >> 6) & 63) + B64.charAt(n & 63);
        out += chars.slice(0, Math.min(4, bytes.length - i + 1));
    }
    return out.replace(/\+/g, "-").replace(/\//g, "_");
}
function asciiBytes(text) {
    const out = [];
    for (let i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 255);
    return out;
}
function hexOf(bytes) { return bytes.map(b => (b < 16 ? "0" : "") + b.toString(16)).join(""); }
function bytesOfHex(hex) {
    const out = [];
    for (let i = 0; i < hex.length; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16));
    return out;
}

// ---------------------------------------------------------------------------------------------
// Private key: PKCS#8 (Google) or PKCS#1 -> { p, q, dp, dq, qi, size }, null if it is something else
// ---------------------------------------------------------------------------------------------
function derItem(bytes, at) {
    let len = bytes[at + 1], start = at + 2;
    if (len === undefined) return null;
    if (len & 128) {
        const n = len & 127;
        if (n < 1 || n > 3) return null;
        len = 0;
        for (let i = 0; i < n; i++) len = len * 256 + bytes[start + i];
        start += n;
    }
    if (!(start + len <= bytes.length)) return null;
    return { tag: bytes[at], start: start, end: start + len };
}
function derChildren(bytes, item) {
    const out = [];
    let at = item.start;
    while (at < item.end) {
        const x = derItem(bytes, at);
        if (!x || x.end > item.end) return [];
        out.push(x);
        at = x.end;
    }
    return out;
}
function parseKey(pem) {
    const m = /-----BEGIN (RSA )?PRIVATE KEY-----([\s\S]+?)-----END (RSA )?PRIVATE KEY-----/.exec(String(pem || ""));
    if (!m) return null;
    let bytes = bytesFromBase64(m[2]);
    let top = derItem(bytes, 0);
    if (!top || top.tag !== 0x30) return null;
    let parts = derChildren(bytes, top);
    if (parts.length >= 3 && parts[1].tag === 0x30 && parts[2].tag === 0x04) {
        bytes = bytes.slice(parts[2].start, parts[2].end);
        top = derItem(bytes, 0);
        if (!top || top.tag !== 0x30) return null;
        parts = derChildren(bytes, top);
    }
    if (parts.length < 9 || parts.slice(0, 9).some(x => x.tag !== 0x02)) return null;
    const num = i => BigInt("0x" + (hexOf(bytes.slice(parts[i].start, parts[i].end)) || "0"));
    // version, n, e, d, p, q, dp, dq, qi
    const n = num(1);
    const key = { p: num(4), q: num(5), dp: num(6), dq: num(7), qi: num(8), size: Math.ceil(n.toString(16).length / 2) };
    if (key.size < 256 || key.size > 512 || key.p * key.q !== n) return null;
    return key;
}

// ---------------------------------------------------------------------------------------------
// Signature (RSASSA-PKCS1-v1_5 with SHA-256) and access key
// ---------------------------------------------------------------------------------------------
function modPow(base, exp, mod) {
    const zero = BigInt(0), one = BigInt(1);
    let result = one, b = base % mod, x = exp;
    while (x > zero) {
        if (x & one) result = result * b % mod;
        b = b * b % mod;
        x >>= one;
    }
    return result;
}
function sign(text, key) {
    const info = "3031300d060960864801650304020105000420" + $security.sha256(text);
    const pad = key.size - 3 - info.length / 2;
    const m = BigInt("0x0001" + "ff".repeat(pad) + "00" + info);
    const a = modPow(m, key.dp, key.p), b = modPow(m, key.dq, key.q);
    const s = b + key.q * ((((a - b) % key.p + key.p) % key.p) * key.qi % key.p);
    let hex = s.toString(16);
    while (hex.length < key.size * 2) hex = "0" + hex;
    return base64Url(bytesOfHex(hex));
}
function jwt(account, now) {
    const key = parseKey(account.key);
    if (!key) throw new Error(srvMsg("srv.gserviceFile"));
    const part = obj => base64Url(asciiBytes(JSON.stringify(obj)));
    const at = Math.floor((now || Date.now()) / 1000) - 30; // the clock of the server may be a little fast
    const text = part({ alg: "RS256", typ: "JWT" }) + "." + part({ iss: account.email, scope: SCOPE, aud: TOKEN_URL, iat: at, exp: at + 3600 });
    return text + "." + sign(text, key);
}

// Key file of Google -> { email, key }. Everything else in it (project, addresses) is not needed and not stored; above all
// the addresses in the file are not used, the key only ever goes to Google.
function parseFile(text) {
    const raw = String(text || "");
    let o = null;
    if (raw && raw.length <= MAX_FILE) { try { o = JSON.parse(raw.replace(/^\ufeff/, "")); } catch (e) { o = null; } }
    const email = String((o && o.client_email) || "").trim();
    if (!o || o.type !== "service_account" || !/^[a-z0-9.-]{1,100}@[a-z0-9.-]{1,100}\.gserviceaccount\.com$/.test(email) || !parseKey(o.private_key)) {
        throw new Error(srvMsg("srv.gserviceFile"));
    }
    return { email: email, key: String(o.private_key).trim() };
}

function bodyOf(res) { try { return JSON.parse(res.raw || "") || {}; } catch (e) { return {}; } }
function errorOf(body, status) {
    if (typeof body.error === "string") return body.error + (body.error_description ? " – " + body.error_description : "");
    if (body.error && typeof body.error === "object") return String(body.error.message || body.error.status || "Status " + status);
    return "Status " + status;
}

// Fetch an access key: { token, ttlMs }
function accessToken(account) {
    const res = $http.send({
        url: TOKEN_URL, method: "POST", timeout: 30,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + jwt(account),
    });
    const body = bodyOf(res);
    if (res.statusCode !== 200 || !body.access_token) throw new Error(srvMsg("srv.gserviceRefused", { error: errorOf(body, res.statusCode).replace(/\.$/, "") }));
    return { token: String(body.access_token), ttlMs: Math.max(300, parseInt(body.expires_in, 10) || 3600) * 1000 };
}

// ---------------------------------------------------------------------------------------------
// Calendars
// ---------------------------------------------------------------------------------------------
// Address of a calendar as people copy it: the Gmail address, the "Calendar ID" or one of the links of Google Calendar
function cleanCalendarId(raw) {
    let s = String(raw || "").trim();
    const m = /[?&](?:src|cid)=([^&#]+)/.exec(s) || /\/calendar\/(?:ical|embed)\/([^\/?#]+)/.exec(s);
    if (m) {
        try { s = decodeURIComponent(m[1]); } catch (e) { s = m[1]; }
        if (s.indexOf("@") < 0) s = bytesFromBase64(s.replace(/-/g, "+").replace(/_/g, "/")).map(b => String.fromCharCode(b)).join("");
    }
    s = s.replace(/^mailto:/i, "").trim();
    return /^[^\s@<>"'\/]{1,150}@[A-Za-z0-9.-]{3,120}$/.test(s) ? s : "";
}

// Put a shared calendar on the list of the service account. Returns the entry of Google.
function addCalendar(token, email, rawId) {
    const id = cleanCalendarId(rawId);
    if (!id || id === email) throw new Error(srvMsg("srv.gserviceAddress"));
    const res = $http.send({
        url: CALENDAR_LIST_URL, method: "POST", timeout: 30,
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
        body: JSON.stringify({ id: id }),
    });
    const body = bodyOf(res);
    if (res.statusCode === 404) throw new Error(srvMsg("srv.gserviceNotShared", { calendar: id, email: email }));
    if (res.statusCode !== 200) {
        if (google().isApiDisabled(res.raw)) throw new Error(srvMsg("srv.googleApiOff", { api: "Google Calendar API" }));
        throw new Error(srvMsg("srv.googleCalListFailed", { error: errorOf(body, res.statusCode) }));
    }
    if (body.accessRole === "freeBusyReader") throw new Error(srvMsg("srv.gserviceFreeBusy", { calendar: id }));
    return body;
}
// List of Google -> calendars for pinn.: without the empty calendar that belongs to the service account itself
function calendarsOf(items, email) {
    return google().calendarsFromItems((items || []).filter(it => it && String(it.id) !== email && !it.primary)
        .map(it => Object.assign({}, it, { primary: false })));
}

module.exports = { parseFile, parseKey, jwt, accessToken, cleanCalendarId, addCalendar, calendarsOf };
