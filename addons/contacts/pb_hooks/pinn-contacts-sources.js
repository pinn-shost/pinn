// pb_hooks/pinn-contacts-sources.js
// Add-on "contacts": reads and (only after the owner has switched it on) writes the contacts of a personal account. Only via require().
//
// Uses the accounts every profile connects under Settings → Calendar (pinn-calendar-accounts.js): iCloud and an own CardDAV server
// (same sign-in as CalDAV, same allow list PINN_CALDAV_HOSTS) speak CardDAV, Google the People API.
//
// open(userId, kind) -> { items, groups, books, fetch(remotes), acc }
//   items  [{ remote, uid, etag, name, sub, birthday, groups: [id], book, phones, emails }]   the whole list – only ever goes to the owner of the account.
//          Nothing of it is stored or written to a log.
//   groups [{ id, name, count }]     id "g:<uid>" = group card (iCloud), "c:<name>" = category, otherwise a label of Google
//   books  [{ id, name, count }]     address books of a CardDAV server (id = address)
//   fetch  the complete cards of the chosen ones: [{ remote, uid, etag, data, raw, photo, photoTag }]
//   acc    = access(userId, kind): get(remotes) (as fetch, with everything needed to write), write(card, change), create(d),
//            remove(remote), canWrite(). A card is always read right before it is written and only replaced while it is unchanged
//            (If-Match / etag of Google); otherwise err.code = "changed" and the caller starts again. What pinn. does not know stays.
// Errors carry a text for the app; err.code = "google_scope" when Google has not shared the contacts yet, "none" without an account,
// "google_write" when Google only allows reading, "read_only" / "write_failed" when the server refuses, "missing" when the card is gone.

function vcard() { return require(`${__hooks}/pinn-contacts-vcard.js`); }
function accounts() { return require(`${__hooks}/pinn-calendar-accounts.js`); }
function google() { return require(`${__hooks}/pinn-google.js`); }
function caldav() { return require(`${__hooks}/pinn-caldav.js`); }
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }

const ICLOUD = "https://contacts.icloud.com";
const NS = 'xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav"';
const CHUNK = 40;
const PHOTO_MAX = 700000;       // characters of base64
const PHOTO_FETCH_MAX = 400000; // bytes of a picture behind an address
const PERSON_FIELDS = "names,nicknames,organizations,birthdays,phoneNumbers,emailAddresses,addresses,urls,events,relations,biographies,photos,memberships,metadata";

function fail(code, text) { const e = new Error(text); e.code = code; return e; }
function sha(s) { try { return $security.sha256(String(s)).slice(0, 24); } catch (e) { return String(String(s).length); } }
function displayOf(d) {
    const n = d.name || {};
    return String(n.full || [n.first, n.middle, n.last].filter(Boolean).join(" ") || d.nick || d.company || (d.emails[0] && d.emails[0].v) || (d.phones[0] && d.phones[0].v) || "").trim();
}

// ---------------------------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------------------------
function base64Bytes(b) {
    const C = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const out = [];
    for (let i = 0; i < b.length; i += 3) {
        const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
        out.push(C.charAt(n >> 18) + C.charAt((n >> 12) & 63) + (i + 1 < b.length ? C.charAt((n >> 6) & 63) : "=") + (i + 2 < b.length ? C.charAt(n & 63) : "="));
    }
    return out.join("");
}
function mimeOf(b) { return b[0] === 0x89 && b[1] === 0x50 ? "image/png" : b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : b[0] === 0x47 && b[1] === 0x49 ? "image/gif" : ""; }
function photoOf(ph, load) {
    try {
        if (!ph) return "";
        if (ph.base64) return ph.base64.length <= PHOTO_MAX && /^image\/(jpeg|png|gif)$/.test(ph.mime) && /^[A-Za-z0-9+\/=]+$/.test(ph.base64) ? "data:" + ph.mime + ";base64," + ph.base64 : "";
        const body = ph.url ? load(ph.url) : null;
        if (!body || !body.length || body.length > PHOTO_FETCH_MAX) return "";
        const mime = mimeOf(body);
        return mime ? "data:" + mime + ";base64," + base64Bytes(body) : "";
    } catch (e) { return ""; } // a contact without its picture is better than none
}

// ---------------------------------------------------------------------------------------------
// CardDAV
// ---------------------------------------------------------------------------------------------
function hostOf(url) { const m = /^https:\/\/([^\/:?#@\\]+)(:443)?(\/|$)/i.exec(String(url || "")); return m ? m[1].toLowerCase() : ""; }
function davClient(userId, kind) {
    let cred;
    try { cred = accounts().credentials(userId, kind); } catch (e) { throw fail("none", e.message); }
    const dav = caldav();
    if (kind === "caldav") {
        if (!dav.available()) throw new Error(dav.MSG.off);
        if (!dav.allowed(cred.server)) throw new Error(dav.MSG.notAllowed);
        const ctx = { server: cred.server, user: cred.user, password: cred.password, key: userId };
        const u = dav.parseUrl(cred.server);
        const start = [u.origin + u.path, "/.well-known/carddav", "/dav.php/", "/baikal/html/dav.php/", "/baikal/dav.php/", "/remote.php/dav/", "/carddav/", "/dav/", "/"];
        return {
            send: (o) => dav.send(ctx, o),
            resolve: (href, base) => dav.resolve(ctx, href, base),
            start: start.map(p => (p.charAt(0) === "/" ? u.origin + p : p)).filter((p, i, a) => a.indexOf(p) === i),
            photo: (url) => { if (!dav.allowed(url)) return null; const r = dav.send(ctx, { url: url, method: "GET", timeout: 30 }); return r.statusCode === 200 ? r.body : null; },
        };
    }
    // iCloud: Basic sign-in with the app-specific password, only ever to servers of iCloud
    const auth = "Basic " + dav.base64(cred.user + ":" + cred.password);
    const send = (o) => {
        if (!/(^|\.)icloud\.com$/.test(hostOf(o.url))) throw new Error(srvMsg("srv.icloudContactsNoAccount"));
        const r = $http.send({ url: o.url, method: o.method, timeout: o.timeout || 60, headers: Object.assign({}, o.headers || {}, { Authorization: auth }), body: o.body || "" });
        return { statusCode: r.statusCode, text: String(r.raw || ""), body: r.body };
    };
    return {
        send: send,
        resolve: (href, base) => (/^https?:\/\//i.test(href) ? href : /^(https:\/\/[^\/]+)/.exec(base || ICLOUD)[1] + (href.charAt(0) === "/" ? "" : "/") + href),
        start: [ICLOUD + "/"],
        photo: (url) => { const r = send({ url: url, method: "GET", timeout: 30 }); return r.statusCode === 200 ? r.body : null; },
    };
}
function dav(cl, kind, method, url, depth, body) {
    const r = cl.send({ url: url, method: method, timeout: 90, headers: { Depth: String(depth), "Content-Type": "text/xml; charset=utf-8" }, body: '<?xml version="1.0" encoding="utf-8"?>' + body });
    if (r.statusCode === 401) throw new Error(kind === "apple" ? srvMsg("srv.icloudContacts401") : caldav().MSG.auth);
    return r;
}
function books(cl, kind) {
    const D = caldav(), X = D.xml;
    const find = (url, depth, props) => dav(cl, kind, "PROPFIND", url, depth, "<d:propfind " + NS + "><d:prop>" + props + "</d:prop></d:propfind>");
    let home = "", base = "";
    for (let i = 0; i < cl.start.length && !home; i++) {
        const url = cl.start[i];
        const r = find(url, 0, "<d:current-user-principal/><card:addressbook-home-set/>");
        if (!D.isMulti(r)) continue;
        const props = X.okProps(X.responses(r.text)[0] || r.text);
        home = X.hrefInside(props, "addressbook-home-set");
        base = url;
        const principal = home ? "" : X.hrefInside(props, "current-user-principal");
        if (!principal) continue;
        base = cl.resolve(principal, url);
        const p = find(base, 0, "<card:addressbook-home-set/>");
        if (D.isMulti(p)) home = X.hrefInside(X.okProps(X.responses(p.text)[0] || p.text), "addressbook-home-set");
    }
    if (!home) throw new Error(kind === "apple" ? srvMsg("srv.icloudContactsNoFolder") : D.MSG.notFound);
    home = cl.resolve(home, base);
    const out = [];
    const r = find(home, 1, "<d:resourcetype/><d:displayname/>");
    if (D.isMulti(r)) X.responses(r.text).forEach(c => {
        const rt = X.element(X.okProps(c), "resourcetype");
        if (!rt || !X.hasChild(rt, "addressbook")) return;
        try { out.push({ url: cl.resolve(X.hrefOf(c), home), name: caldav().decodeXml((X.element(X.okProps(c), "displayname") || "").trim()) }); } catch (e) { /* another server that is not allowed */ }
    });
    if (!out.length && kind === "apple") out.push({ url: home.replace(/\/?$/, "/") + "card/", name: "" }); // iCloud has exactly this one
    return out;
}
function cardsOf(text, cl, base) {
    const X = caldav().xml, out = [];
    X.responses(text).forEach(c => {
        const props = X.okProps(c);
        const data = X.element(props, "address-data");
        if (!data || data.indexOf("VCARD") < 0) return;
        // the text of a card inside XML: only one level of decoding
        const cards = vcard().parse(caldav().decodeXml(data));
        if (!cards.length) return;
        let remote;
        try { remote = cl.resolve(X.hrefOf(c), base); } catch (e) { return; }
        out.push({ remote: remote, etag: caldav().decodeXml((X.element(props, "getetag") || "").trim()), card: cards[0] });
    });
    return out;
}
const bookUrl = (remote) => String(remote).replace(/[^\/]*$/, "");
// Complete cards by address
function multiget(cl, kind, remotes) {
    const D = caldav(), byBook = {}, out = [];
    remotes.forEach(r => { (byBook[bookUrl(r)] = byBook[bookUrl(r)] || []).push(r); });
    Object.keys(byBook).forEach(url => {
        for (let i = 0; i < byBook[url].length; i += CHUNK) {
            const hrefs = byBook[url].slice(i, i + CHUNK).map(r => "<d:href>" + r.replace(/^https?:\/\/[^\/]+/i, "").replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</d:href>").join("");
            const r = dav(cl, kind, "REPORT", url, 1, "<card:addressbook-multiget " + NS + "><d:prop><d:getetag/><card:address-data/></d:prop>" + hrefs + "</card:addressbook-multiget>");
            if (!D.isMulti(r)) throw new Error(srvMsg("srv.contactsLoadFailed", { status: r.statusCode }));
            cardsOf(r.text, cl, url).forEach(x => {
                const photo = photoOf(x.card.photo, cl.photo);
                out.push({ remote: x.remote, uid: x.card.uid, etag: x.etag, data: x.card.data, raw: x.card.raw, lines: x.card.lines, group: x.card.group, members: x.card.members, photo: photo, photoTag: photo ? sha(photo) : "" });
            });
        }
    });
    return out;
}
function davAccess(cl, kind) {
    const put = (url, text, head) => {
        const r = cl.send({ url: url, method: "PUT", timeout: 60, headers: Object.assign({ "Content-Type": "text/vcard; charset=utf-8" }, head), body: text });
        if (r.statusCode >= 200 && r.statusCode < 300) return;
        refuse(r.statusCode, kind);
    };
    const get = (remotes) => multiget(cl, kind, remotes);
    const one = (remote) => { const x = get([remote])[0]; if (!x) throw fail("missing", "missing"); return x; };
    // the group card again right before it is written – somebody may have changed it on the phone
    const join = (group, uid) => {
        for (let i = 0; i < 3; i++) {
            const g = one(group);
            if (g.members.indexOf(uid) >= 0) return;
            try { put(group, vcard().withMember(g.lines, uid), { "If-Match": g.etag }); return; } catch (e) { if (e.code !== "changed" || i === 2) throw e; }
        }
    };
    return {
        get: get,
        canWrite: () => true, // a server only tells when something is written
        write: (x, change, keyOf, names) => {
            if (!x.etag) throw fail("write_failed", "no etag"); // without it a change made meanwhile would be lost
            put(x.remote, vcard().patch(x.lines, change, keyOf, names), { "If-Match": x.etag });
            return one(x.remote);
        },
        // d: { uid, data, display, photo, names, book, group (address of a group card), category }
        create: (d) => {
            const url = d.book.replace(/\/?$/, "/") + (/^[A-Za-z0-9._-]{1,100}$/.test(d.uid) ? d.uid : sha(d.uid)) + ".vcf";
            const data = Object.assign({}, d.data, { groups: d.category ? [d.category] : [] });
            let existed = false;
            try { put(url, vcard().build(d.uid, data, d.display, d.names, d.photo), { "If-None-Match": "*" }); } catch (e) { if (e.code !== "changed") throw e; existed = true; } // already there: written before, the answer got lost
            const x = one(url);
            x.existed = existed;
            if (d.group) join(d.group, x.uid);
            return x;
        },
        join: join,
        newGroup: (name, book) => {
            const uid = "pinn-" + $security.randomString(24), url = book.replace(/\/?$/, "/") + uid + ".vcf";
            put(url, vcard().groupCard(uid, name), { "If-None-Match": "*" });
            return "g:" + uid;
        },
        remove: (remote) => {
            for (let i = 0; i < 3; i++) {
                const x = get([remote])[0];
                if (!x) return;
                const r = cl.send({ url: remote, method: "DELETE", timeout: 60, headers: x.etag ? { "If-Match": x.etag } : {} });
                if ((r.statusCode >= 200 && r.statusCode < 300) || r.statusCode === 404 || r.statusCode === 410) return;
                if (r.statusCode !== 412 || i === 2) refuse(r.statusCode, kind);
            }
        },
    };
}
function refuse(status, kind) {
    if (status === 401) throw new Error(kind === "apple" ? srvMsg("srv.icloudContacts401") : caldav().MSG.auth);
    const e = fail(status === 412 || status === 409 ? "changed" : status === 404 || status === 410 ? "missing" : status === 403 || status === 405 ? "read_only" : "write_failed", "status " + status);
    e.vals = { status: status };
    throw e;
}
function openDav(userId, kind) {
    const cl = davClient(userId, kind);
    const D = caldav();
    const all = books(cl, kind), list = all.map(b => b.url);
    // only what the choice needs – no numbers, no pictures
    const light = "<card:address-data>" + ["VERSION", "UID", "FN", "N", "NICKNAME", "ORG", "BDAY", "CATEGORIES", "EMAIL", "TEL", "KIND", "MEMBER", "X-ADDRESSBOOKSERVER-KIND", "X-ADDRESSBOOKSERVER-MEMBER"].map(n => '<card:prop name="' + n + '"/>').join("") + "</card:address-data>";
    const filter = '<card:filter><card:prop-filter name="FN"/></card:filter>';
    const found = [];
    let failed = 0, last = 0;
    list.forEach(url => {
        const ask = (data, f) => dav(cl, kind, "REPORT", url, 1, "<card:addressbook-query " + NS + "><d:prop><d:getetag/>" + data + "</d:prop>" + f + "</card:addressbook-query>");
        const tries = [[light, filter], ["<card:address-data/>", filter], ["<card:address-data/>", ""]];
        for (let i = 0; i < tries.length; i++) {
            const r = ask(tries[i][0], tries[i][1]);
            last = r.statusCode;
            if (!D.isMulti(r)) continue;
            const got = cardsOf(r.text, cl, url);
            if (!got.length && i < tries.length - 1) continue;
            got.forEach(x => found.push(Object.assign(x, { book: url })));
            return;
        }
        failed++;
    });
    if (failed && failed === list.length) throw new Error(srvMsg("srv.contactsLoadFailed", { status: last }));
    const groups = [], inGroup = {};
    found.filter(x => x.card.group).forEach(x => {
        const id = "g:" + (x.card.uid || x.remote);
        groups.push({ id: id, name: x.card.data.name.full || displayOf(x.card.data), count: 0, remote: x.remote, book: x.book });
        x.card.members.forEach(m => { (inGroup[m] = inGroup[m] || []).push(id); });
    });
    const bookOf = {};
    const items = found.filter(x => !x.card.group).map(x => {
        const d = x.card.data, g = (inGroup[x.card.uid] || []).slice();
        d.groups.forEach(n => { const id = "c:" + n; g.push(id); if (!groups.some(y => y.id === id)) groups.push({ id: id, name: n, count: 0 }); });
        g.forEach(id => { const y = groups.find(z => z.id === id); if (y) y.count++; });
        bookOf[x.remote] = x.book;
        return { remote: x.remote, uid: x.card.uid, etag: x.etag, name: displayOf(d), sub: d.company && d.company !== displayOf(d) ? d.company : "", birthday: d.birthday, groups: g, book: x.book, phones: d.phones, emails: d.emails };
    });
    const names = {};
    groups.forEach(g => { names[g.id] = g.name; });
    const groupsOf = {};
    items.forEach(i => { groupsOf[i.remote] = i.groups; });
    const acc = davAccess(cl, kind);
    const fetch = (remotes) => acc.get(remotes.filter(r => bookOf[r])).map(x => {
        x.data.groups = (groupsOf[x.remote] || []).map(id => names[id]).filter((n, k, a) => n && a.indexOf(n) === k);
        return x;
    });
    return { items: items, groups: groups.filter(g => g.name), books: all.map(b => ({ id: b.url, name: b.name, count: items.filter(i => i.book === b.url).length })), fetch: fetch, acc: acc };
}

// ---------------------------------------------------------------------------------------------
// Google (People API)
// ---------------------------------------------------------------------------------------------
function one(arr) { const l = (arr || []).filter(Boolean); return l.find(x => x.metadata && x.metadata.primary) || l[0] || null; }
function text(v, max) { return String(v || "").trim().slice(0, max || 200); }
function dateText(d) {
    if (!d || !(d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= 31)) return "";
    const p = (n) => (n < 10 ? "0" : "") + n;
    return (d.year > 1604 ? ("000" + d.year).slice(-4) + "-" : "--") + p(d.month) + "-" + p(d.day);
}
const GOOGLE_LABELS = {
    phones: { mobile: "mobile", workmobile: "mobile", home: "home", work: "work", homefax: "fax", workfax: "fax", otherfax: "fax", other: "other", main: "other" },
    emails: { home: "home", work: "work", other: "other" }, addresses: { home: "home", work: "work", other: "other" },
    urls: { home: "home", homepage: "home", work: "work", profile: "other", other: "other" }, dates: { anniversary: "anniversary", other: "other" },
    relations: { spouse: "partner", partner: "partner", domesticpartner: "partner", child: "child", mother: "parent", father: "parent", parent: "parent", brother: "sibling", sister: "sibling" },
};
function person(p, groupNames) {
    const n = one(p.names) || {}, o = one(p.organizations) || {};
    const list = (key, arr, map) => (arr || []).map(x => {
        const it = map(x);
        if (!it) return null;
        const id = GOOGLE_LABELS[key][String(x.type || "").toLowerCase()];
        it.label = id || (x.type ? "custom" : "");
        if (!id && x.type) it.text = text(x.formattedType || x.type, 60);
        if (key !== "dates" && key !== "relations" && x.metadata && x.metadata.primary && arr.length > 1) it.pref = true;
        return it;
    }).filter(Boolean).slice(0, 40);
    const name = {};
    [["prefix", n.honorificPrefix], ["first", n.givenName], ["middle", n.middleName], ["last", n.familyName], ["suffix", n.honorificSuffix], ["full", n.displayName]].forEach(x => { if (text(x[1])) name[x[0]] = text(x[1], 160); });
    return {
        name: name, nick: text((one(p.nicknames) || {}).value, 80), company: text(o.name, 120), department: text(o.department, 120), job: text(o.title, 120),
        birthday: dateText((one((p.birthdays || []).filter(b => b.date)) || {}).date), note: text((one(p.biographies) || {}).value, 4000),
        phones: list("phones", p.phoneNumbers, x => text(x.value) && { v: text(x.value, 60) }),
        emails: list("emails", p.emailAddresses, x => text(x.value) && { v: text(x.value, 160) }),
        addresses: list("addresses", p.addresses, x => (x.streetAddress || x.city || x.postalCode || x.formattedValue) && {
            street: text(x.streetAddress || (x.city ? "" : x.formattedValue)), extra: text(x.extendedAddress), city: text(x.city, 100), region: text(x.region, 100), zip: text(x.postalCode, 20), country: text(x.country, 80) }),
        urls: list("urls", p.urls, x => text(x.value) && { v: text(x.value, 500) }),
        dates: list("dates", p.events, x => dateText(x.date) && { v: dateText(x.date) }),
        relations: list("relations", p.relations, x => text(x.person) && { v: text(x.person, 120) }),
        groups: (p.memberships || []).map(m => groupNames[(m.contactGroupMembership || {}).contactGroupResourceName]).filter(Boolean),
    };
}
const PEOPLE = "https://people.googleapis.com/v1/";
// call(url, method, body) for the People API with the sign-in of the profile
function googleCall(userId) {
    const acc = accounts(), g = google();
    let token = "";
    return (url, method, body) => {
        token = token || acc.googleToken(userId);
        const write = !!method && method !== "GET";
        const once = () => $http.send({ url: url, method: method || "GET", timeout: 60, headers: Object.assign({ Authorization: "Bearer " + token }, write ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : "" });
        let r = once();
        if (r.statusCode === 401) { token = acc.googleToken(userId, true); r = once(); }
        if (r.statusCode === 200) return JSON.parse(r.raw || "{}");
        if (g.isScopeMissing(r.raw)) throw write ? fail("google_write", srvMsg("srv.googleContactsScope")) : fail("google_scope", srvMsg("srv.googleContactsScope"));
        if (g.isApiDisabled(r.raw)) throw fail("google_api", srvMsg("srv.googleApiOff", { api: "People API" }));
        if (write && r.statusCode === 400 && /etag|FAILED_PRECONDITION/i.test(String(r.raw))) throw fail("changed", "changed");
        if (write || r.statusCode === 404) refuse(r.statusCode, "google");
        throw new Error(srvMsg("srv.contactsLoadFailed", { status: r.statusCode }));
    };
}
// Values of pinn. -> fields of the People API
function googleDate(v) { const m = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(v); return Object.assign(m[1] === "-" ? {} : { year: Number(m[1]) }, { month: Number(m[2]), day: Number(m[3]) }); }
const GOOGLE_FIELDS = { phones: "phoneNumbers", emails: "emailAddresses", addresses: "addresses", urls: "urls", dates: "events", relations: "relations" };
function googleItem(list, x, names) {
    const id = x.label === "custom" ? "" : x.label || "";
    const known = { mobile: "mobile", home: "home", work: "work", fax: "homeFax", other: "other", anniversary: "anniversary", partner: "partner", child: "child", parent: "parent" };
    const type = x.label === "custom" ? x.text : !id ? "" : (names && names[list + "." + id]) && !known[id] ? names[list + "." + id] : known[id] || id;
    const out = type ? { type: type } : {};
    if (list === "addresses") return Object.assign(out, { streetAddress: x.street || "", extendedAddress: x.extra || "", postalCode: x.zip || "", city: x.city || "", region: x.region || "", country: x.country || "" });
    if (list === "dates") return Object.assign(out, { date: googleDate(x.v) });
    if (list === "relations") return Object.assign(out, { person: x.v });
    return Object.assign(out, { value: x.v });
}
// Changed fields of a person; everything Google knows beyond that stays in the lists (metadata of the entries, further names …)
function googlePatch(p, change, keyOf, names) {
    const body = {}, s = change.singles || {}, has = (k) => Object.prototype.hasOwnProperty.call(s, k);
    // Google only accepts entries of the contact itself, not those it adds from profiles
    const own = (l) => (l || []).filter(x => !x.metadata || !x.metadata.source || x.metadata.source.type === "CONTACT");
    if (change.name) { const n = change.name; body.names = [{ honorificPrefix: n.prefix || "", givenName: n.first || (n.last ? "" : n.full || ""), middleName: n.middle || "", familyName: n.last || "", honorificSuffix: n.suffix || "" }]; }
    if (has("nick")) body.nicknames = s.nick ? [{ value: s.nick }] : [];
    if (["company", "department", "job"].some(has)) {
        const l = own(p.organizations), o = Object.assign({}, one(l) || {}), rest = l.filter(x => x !== one(l));
        if (has("company")) o.name = s.company;
        if (has("department")) o.department = s.department;
        if (has("job")) o.title = s.job;
        body.organizations = (o.name || o.department || o.title ? [o] : []).concat(rest);
    }
    if (has("birthday")) body.birthdays = s.birthday ? [{ date: googleDate(s.birthday) }] : [];
    if (has("note")) body.biographies = s.note ? [{ value: s.note, contentType: "TEXT_PLAIN" }] : [];
    Object.keys(change.lists || {}).forEach(list => {
        const c = change.lists[list], f = GOOGLE_FIELDS[list];
        if (!f) return;
        const cur = own(p[f]).map(x => { const d = person({ [f]: [x] }, {})[list][0]; return { x: x, k: d ? keyOf(list, d) : "" }; });
        body[f] = cur.filter(o => !(c.remove && c.remove[o.k])).map(o => (c.set && c.set[o.k] ? googleItem(list, c.set[o.k], names) : o.x)).concat((c.add || []).map(x => googleItem(list, x, names)));
    });
    return body;
}
function googleAccess(userId) {
    const call = googleCall(userId);
    const picture = (p) => {
        const ph = one((p.photos || []).filter(x => x && x.url && !x.default)), url = ph ? String(ph.url).replace(/=s\d+[^=\/]*$/, "=s256") : "";
        return /(^|\.)googleusercontent\.com$/.test(hostOf(url)) ? photoOf({ url: url }, u => { const x = $http.send({ url: u, method: "GET", timeout: 20 }); return x.statusCode === 200 ? x.body : null; }) : "";
    };
    const card = (p, names) => { const photo = picture(p); return { remote: p.resourceName, uid: "google-" + String(p.resourceName).replace(/^people\//, ""), etag: String(p.etag || ""), data: person(p, names || {}), raw: "", person: p, photo: photo, photoTag: photo ? sha(photo) : "" }; };
    const read = (remote) => card(call(PEOPLE + remote + "?personFields=" + PERSON_FIELDS));
    const setPhoto = (remote, photo) => {
        const m = /^data:image\/[a-z]+;base64,(.+)$/.exec(photo || "");
        if (m) call(PEOPLE + remote + ":updateContactPhoto", "PATCH", { photoBytes: m[1] }); else call(PEOPLE + remote + ":deleteContactPhoto", "DELETE");
    };
    return {
        card: card,
        get: (remotes) => remotes.map(r => { try { return read(r); } catch (e) { if (e.code === "missing") return null; throw e; } }).filter(Boolean),
        canWrite: () => {
            // the token itself knows what it may do
            const r = $http.send({ url: "https://oauth2.googleapis.com/tokeninfo", method: "POST", timeout: 20, headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "access_token=" + encodeURIComponent(accounts().googleToken(userId)) });
            if (r.statusCode !== 200) return true; // unknown: Google refuses the first change if it must not be
            let scope = "";
            try { scope = String(JSON.parse(r.raw).scope || ""); } catch (e) { return true; }
            return scope.split(/\s+/).indexOf("https://www.googleapis.com/auth/contacts") >= 0;
        },
        write: (x, change, keyOf, names) => {
            const body = googlePatch(x.person, change, keyOf, names), fields = Object.keys(body);
            if (fields.length) call(PEOPLE + x.remote + ":updateContact?updatePersonFields=" + fields.join(","), "PATCH", Object.assign({ etag: x.etag }, body));
            if (change.photo !== undefined) setPhoto(x.remote, change.photo);
            return read(x.remote);
        },
        create: (d) => {
            const lists = {};
            Object.keys(GOOGLE_FIELDS).forEach(k => { if ((d.data[k] || []).length) lists[k] = { add: d.data[k] }; });
            const singles = {};
            ["nick", "company", "department", "job", "birthday", "note"].forEach(k => { if (d.data[k]) singles[k] = d.data[k]; });
            const body = googlePatch({}, { name: Object.keys(d.data.name).length ? d.data.name : null, singles: singles, lists: lists }, () => "", d.names);
            const mem = (id) => ({ contactGroupMembership: { contactGroupResourceName: id } });
            body.memberships = [mem("contactGroups/myContacts")].concat(d.group ? [mem(d.group)] : []);
            const p = call(PEOPLE + "people:createContact", "POST", body);
            // the contact exists now: a picture that fails must not lead to a second one
            if (d.photo) try { setPhoto(p.resourceName, d.photo); } catch (e) { /* without its picture */ }
            return read(p.resourceName);
        },
        join: (group, uid, remote) => { call(PEOPLE + group + "/members:modify", "POST", { resourceNamesToAdd: [remote] }); },
        newGroup: (name) => call(PEOPLE + "contactGroups", "POST", { contactGroup: { name: name } }).resourceName,
        remove: (remote) => { try { call(PEOPLE + remote + ":deleteContact", "DELETE"); } catch (e) { if (e.code !== "missing") throw e; } },
    };
}
function openGoogle(userId) {
    const acc = accounts();
    if (!acc.isConnected(userId, "google")) throw fail("none", srvMsg("srv.googleNoAccount"));
    const get = googleCall(userId);
    const names = {}, groups = [], people = {};
    (get("https://people.googleapis.com/v1/contactGroups?pageSize=200&groupFields=name,groupType").contactGroups || []).forEach(x => {
        // system groups: only "starred" is a choice, "myContacts" would be everybody
        if (x.groupType === "SYSTEM_CONTACT_GROUP" && x.resourceName !== "contactGroups/starred") return;
        names[x.resourceName] = text(x.formattedName || x.name, 60);
        groups.push({ id: x.resourceName, name: names[x.resourceName], count: 0 });
    });
    const items = [];
    let page = "";
    for (let i = 0; i < 10; i++) {
        const b = get("https://people.googleapis.com/v1/people/me/connections?pageSize=1000&sortOrder=FIRST_NAME_ASCENDING&personFields=" + PERSON_FIELDS + (page ? "&pageToken=" + encodeURIComponent(page) : ""));
        (b.connections || []).forEach(p => {
            const d = person(p, names), remote = String(p.resourceName || "");
            if (!remote || !displayOf(d)) return;
            const g2 = (p.memberships || []).map(m => (m.contactGroupMembership || {}).contactGroupResourceName).filter(id => names[id]);
            g2.forEach(id => { groups.find(x => x.id === id).count++; });
            people[remote] = { d: d, p: p };
            items.push({ remote: remote, uid: "google-" + remote.replace(/^people\//, ""), etag: String(p.etag || ""), name: displayOf(d), sub: d.company !== displayOf(d) ? d.company : "", birthday: d.birthday, groups: g2, book: "", phones: d.phones, emails: d.emails });
        });
        page = b.nextPageToken || "";
        if (!page) break;
    }
    const access = googleAccess(userId);
    const fetch = (remotes) => remotes.filter(r => people[r]).map(r => access.card(people[r].p, names));
    return { items: items, groups: groups, books: [], fetch: fetch, acc: access };
}

function open(userId, kind) { return kind === "google" ? openGoogle(userId) : openDav(userId, kind); }

// Only the access to single cards, without loading the list
function access(userId, kind) {
    if (kind !== "google") return davAccess(davClient(userId, kind), kind);
    if (!accounts().isConnected(userId, "google")) throw fail("none", srvMsg("srv.googleNoAccount"));
    return googleAccess(userId);
}

module.exports = { open, access, displayOf, photoOf, sha, _test: { googlePatch, person } };
