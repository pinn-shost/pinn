// pb_hooks/pinn-contacts-vcard.js
// Add-on "contacts": reads and writes vCards. Only pulled in via require(). No access to the database or the network.
//
// Read: 2.1 (quoted-printable, as exported by many Android phones), 3.0 and 4.0. Write: 3.0 for a new card (build); patch() changes an
// existing card in its own version and leaves every line alone that pinn. does not know.
// parse(text) -> [{ uid, group, members, categories, data, photo: { url | base64, mime }, raw, lines }]
//   group = true for a group card (KIND:group / X-ADDRESSBOOKSERVER-KIND:group), members = UIDs of its people
//   raw   = the card without its picture – entries pinn. does not know are kept with the source;
//   lines = the unfolded lines of the complete card (for patch)
//   data  = the form of a contact in the whole add-on:
//     { name: { prefix, first, middle, last, suffix, full }, nick, company, department, job, birthday ("YYYY-MM-DD" | "--MM-DD"), note,
//       phones|emails|urls: [{ v, label, text, pref }], addresses: [{ street, extra, zip, city, region, country, label, text, pref }],
//       dates: [{ v, label, text }], relations: [{ v, label, text }], groups: [text] }
//   label = an ID of LABELS; "custom" = own text of the person in "text"; "" = none.

const LABELS = {
    phones: ["mobile", "home", "work", "fax", "emergency", "other"],
    emails: ["home", "work", "other"],
    addresses: ["home", "work", "holiday", "billing", "other"],
    urls: ["home", "work", "other"],
    dates: ["anniversary", "nameday", "other"],
    relations: ["partner", "child", "parent", "sibling", "other"],
};
// Labels of Apple (_$!<Home>!$_) and TYPE values in lower case -> our IDs
const LABEL_IDS = {
    mobile: "mobile", cell: "mobile", iphone: "mobile", home: "home", work: "work", homepage: "home", homefax: "fax", workfax: "fax", otherfax: "fax", fax: "fax",
    emergency: "emergency", other: "other", main: "other", holiday: "holiday", billing: "billing", anniversary: "anniversary", nameday: "nameday",
    spouse: "partner", partner: "partner", child: "child", son: "child", daughter: "child", mother: "parent", father: "parent", parent: "parent",
    brother: "sibling", sister: "sibling", sibling: "sibling",
};
const MAX_RAW = 60000;

function splitOn(s, ch) {
    const out = [];
    let cur = "";
    for (let i = 0; i < s.length; i++) {
        const c = s.charAt(i);
        if (c === "\\" && i + 1 < s.length) { cur += c + s.charAt(++i); continue; }
        if (c === ch) { out.push(cur); cur = ""; continue; }
        cur += c;
    }
    out.push(cur);
    return out;
}
function unesc(s) {
    return String(s || "").replace(/\\([nN,;:\\])/g, (m, c) => (c === "n" || c === "N" ? "\n" : c)).trim();
}
function line1(s, max) { return unesc(s).replace(/\s+/g, " ").trim().slice(0, max || 200); }
function qp(s) {
    if (!/=[0-9A-Fa-f]{2}/.test(s)) return s;
    try { return decodeURIComponent(s.replace(/%/g, "%25").replace(/=([0-9A-Fa-f]{2})/g, "%$1")); } catch (e) {
        return s.replace(/=([0-9A-Fa-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16))); // Latin-1
    }
}
// One line -> { group, name, params: { TYPE: [..] }, value } or null
function property(line) {
    let quoted = false, at = -1;
    for (let i = 0; i < line.length; i++) {
        const c = line.charAt(i);
        if (c === '"') quoted = !quoted;
        else if (c === ":" && !quoted) { at = i; break; }
    }
    if (at < 1) return null;
    const parts = [];
    let cur = "";
    quoted = false;
    const left = line.slice(0, at);
    for (let i = 0; i < left.length; i++) {
        const c = left.charAt(i);
        if (c === '"') { quoted = !quoted; continue; }
        if (c === ";" && !quoted) { parts.push(cur); cur = ""; } else cur += c;
    }
    parts.push(cur);
    const nm = parts[0].split(".");
    const p = { group: nm.length > 1 ? nm[0].toLowerCase() : "", name: nm[nm.length - 1].toUpperCase(), params: {}, value: line.slice(at + 1) };
    parts.slice(1).forEach(x => {
        const eq = x.indexOf("=");
        const k = eq < 0 ? (/^(base64|quoted-printable)$/i.test(x) ? "ENCODING" : "TYPE") : x.slice(0, eq).toUpperCase();
        (eq < 0 ? x : x.slice(eq + 1)).split(",").forEach(v => { (p.params[k] = p.params[k] || []).push(v.trim()); });
    });
    if (/^quoted-printable$/i.test((p.params.ENCODING || [])[0] || "")) p.value = qp(p.value);
    return p;
}
function dateOf(value, params) {
    const v = String(value || "").trim();
    let m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(v);
    let y = "", mo, d;
    if (m) { y = m[1]; mo = m[2]; d = m[3]; } else {
        m = /^--(\d{2})-?(\d{2})/.exec(v);
        if (!m) return "";
        mo = m[1]; d = m[2];
    }
    if (!(+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31)) return "";
    // Apple writes "without year" as 1604
    if (!y || +y <= 1604 || (params && params["X-APPLE-OMIT-YEAR"])) return "--" + mo + "-" + d;
    return y + "-" + mo + "-" + d;
}
function labelOf(list, p, xlabel) {
    const own = LABELS[list];
    if (xlabel) {
        const apple = /^_\$!<(.+)>!\$_$/.exec(xlabel);
        const id = LABEL_IDS[(apple ? apple[1] : xlabel).toLowerCase().replace(/[^a-z]/g, "")];
        if (id && own.indexOf(id) >= 0) return { label: id, text: "" };
        return { label: "custom", text: (apple ? apple[1] : xlabel).slice(0, 60) };
    }
    const types = (p.params.TYPE || []).map(t => t.toLowerCase());
    if (list === "phones") {
        if (types.indexOf("fax") >= 0) return { label: "fax", text: "" };
        if (types.indexOf("cell") >= 0 || types.indexOf("iphone") >= 0) return { label: "mobile", text: "" };
    }
    for (let i = 0; i < types.length; i++) {
        const id = LABEL_IDS[types[i]];
        if (id && own.indexOf(id) >= 0) return { label: id, text: "" };
    }
    const x = (p.params.TYPE || []).find(t => /^x-/i.test(t));
    if (x) return { label: "custom", text: x.slice(2, 62) };
    return { label: "", text: "" };
}
// Property of a list -> { list, item } or null. labels = { group: X-ABLabel }
function entry(p, labels) {
    const v = p.value;
    const mk = (list, item) => {
        const l = labelOf(list, p, p.group ? labels[p.group] : "");
        item.label = l.label;
        if (l.text) item.text = l.text;
        if (isPref(p)) item.pref = true;
        return { list: list, item: item };
    };
    switch (p.name) {
        case "TEL": { const t = line1(v, 60).replace(/^tel:/i, ""); return t ? mk("phones", { v: t }) : null; }
        case "EMAIL": { const t = line1(v, 160).replace(/^mailto:/i, ""); return t ? mk("emails", { v: t }) : null; }
        case "URL": { const t = line1(v, 500); return t ? mk("urls", { v: t }) : null; }
        case "ADR": {
            const a = splitOn(v, ";").map(x => unesc(x));
            const it = { street: (a[2] || "").slice(0, 200), extra: [a[0], a[1]].filter(Boolean).join(", ").slice(0, 200), city: line1(a[3], 100), region: line1(a[4], 100), zip: line1(a[5], 20), country: line1(a[6], 80) };
            return Object.keys(it).some(k => it[k]) ? mk("addresses", it) : null;
        }
        case "ANNIVERSARY": case "X-ANNIVERSARY": { const t = dateOf(v, p.params); return t ? { list: "dates", item: { v: t, label: "anniversary" } } : null; }
        case "X-ABDATE": { const t = dateOf(v, p.params); return t ? mk("dates", { v: t }) : null; }
        case "X-ABRELATEDNAMES": { const t = line1(v, 120); return t ? mk("relations", { v: t }) : null; }
        case "RELATED": { const t = line1(v, 120); return t && !/^(urn|https?):/i.test(t) ? mk("relations", { v: t }) : null; }
    }
    return null;
}
function isPref(p) { return (p.params.TYPE || []).some(t => /^pref$/i.test(t)) || !!p.params.PREF; }

function card(lines) {
    const props = [], labels = {}, kept = [];
    lines.forEach(l => {
        const p = property(l);
        if (!p) return;
        if (p.name === "X-ABLABEL") labels[p.group] = unesc(p.value);
        props.push(p);
        if (p.name !== "PHOTO" && p.name !== "LOGO" && p.name !== "SOUND") kept.push(l);
    });
    const d = { name: {}, nick: "", company: "", department: "", job: "", birthday: "", note: "", phones: [], emails: [], addresses: [], urls: [], dates: [], relations: [], groups: [] };
    const out = { uid: "", group: false, members: [], categories: d.groups, data: d, photo: null, raw: kept.join("\r\n").slice(0, MAX_RAW), lines: lines };
    props.forEach(p => {
        const v = p.value, e = entry(p, labels);
        if (e) { if (d[e.list].length < 40) d[e.list].push(e.item); return; }
        switch (p.name) {
            case "UID": out.uid = unesc(v).replace(/^urn:uuid:/i, "").slice(0, 200); break;
            case "KIND": case "X-ADDRESSBOOKSERVER-KIND": if (/^group$/i.test(v.trim())) out.group = true; break;
            case "MEMBER": case "X-ADDRESSBOOKSERVER-MEMBER": out.members.push(unesc(v).replace(/^urn:uuid:/i, "")); break;
            case "FN": if (!d.name.full) d.name.full = line1(v, 160); break;
            case "N": {
                const n = splitOn(v, ";").map(x => splitOn(x, ",").map(y => line1(y, 80)).filter(Boolean).join(" "));
                ["last", "first", "middle", "prefix", "suffix"].forEach((k, i) => { if (n[i]) d.name[k] = n[i]; });
                break;
            }
            case "NICKNAME": d.nick = d.nick || line1(v, 80); break;
            case "ORG": { const o = splitOn(v, ";").map(x => line1(x, 120)); d.company = o[0] || ""; d.department = o[1] || ""; break; }
            case "TITLE": d.job = line1(v, 120); break;
            case "ROLE": d.job = d.job || line1(v, 120); break;
            case "BDAY": d.birthday = dateOf(v, p.params); break;
            case "NOTE": d.note = (d.note ? d.note + "\n" : "") + unesc(v).slice(0, 4000); break;
            case "CATEGORIES": splitOn(v, ",").forEach(x => { const t = line1(x, 60); if (t && d.groups.indexOf(t) < 0) d.groups.push(t); }); break;
            case "PHOTO": {
                const val = v.trim();
                const data = /^data:(image\/[a-z+.-]+);base64\\?,(.+)$/i.exec(val);
                if (data) out.photo = { mime: data[1].toLowerCase(), base64: data[2].replace(/\s+/g, "") };
                else if (/^https:\/\//i.test(val)) out.photo = { url: val };
                else if (/^(b|base64)$/i.test((p.params.ENCODING || [])[0] || "")) {
                    const b = val.replace(/\s+/g, "");
                    out.photo = { mime: b.slice(0, 5) === "iVBOR" ? "image/png" : b.slice(0, 4) === "R0lG" ? "image/gif" : "image/jpeg", base64: b };
                }
                break;
            }
        }
    });
    // FN of a company without a person is the name of the company: nothing to keep twice
    if (d.name.full && !d.name.first && !d.name.last && d.company && d.name.full === d.company) d.name.full = "";
    return out;
}

function parse(text) {
    const out = [];
    let cur = null;
    String(text || "")
        .replace(/=\r?\n(?=[^\r\n]*)/g, (m, at, all) => {
            // soft line break of quoted-printable (2.1) – only inside such a property
            const start = Math.max(0, all.lastIndexOf("\n", at) + 1);
            return /ENCODING=QUOTED-PRINTABLE|;QUOTED-PRINTABLE/i.test(all.slice(start, at)) || /^[^:\r\n]*=[0-9A-F]{2}/i.test(all.slice(at + m.length, at + m.length + 80)) ? "" : m;
        })
        .replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n").forEach(l => {
            if (/^BEGIN:VCARD\s*$/i.test(l)) { cur = []; return; }
            if (/^END:VCARD\s*$/i.test(l)) { if (cur) out.push(card(cur)); cur = null; return; }
            if (cur && l) cur.push(l);
        });
    return out;
}

// ---------------------------------------------------------------------------------------------
// Write (3.0)
// ---------------------------------------------------------------------------------------------
function esc(s) { return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;"); }
function utf8Len(c) { return c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xd800 && c <= 0xdfff) ? 2 : 3; }
// Lines of at most 75 bytes, never inside a character
function fold(l) {
    let out = "", n = 0;
    for (let i = 0; i < l.length; i++) {
        const c = l.charCodeAt(i), high = c >= 0xd800 && c <= 0xdbff && i + 1 < l.length;
        const size = high ? 4 : utf8Len(c);
        if (n + size > 74) { out += "\r\n "; n = 1; }
        out += l.charAt(i) + (high ? l.charAt(++i) : "");
        n += size;
    }
    return out;
}
const APPLE = { anniversary: "_$!<Anniversary>!$_", other: "_$!<Other>!$_", partner: "_$!<Partner>!$_", child: "_$!<Child>!$_", parent: "_$!<Parent>!$_", sibling: "_$!<Sibling>!$_", home: "_$!<Home>!$_", work: "_$!<Work>!$_" };
const TYPES = { mobile: "CELL", home: "HOME", work: "WORK", fax: "FAX" };

const ITEM_LISTS = ["phones", "emails", "addresses", "urls", "dates", "relations"];
function bdayLine(v, v4) {
    if (v.slice(0, 2) !== "--") return "BDAY" + (v4 ? "" : ";VALUE=date") + ":" + (v4 ? v.replace(/-/g, "") : v);
    return v4 ? "BDAY:--" + v.slice(2).replace(/-/g, "") : "BDAY;X-APPLE-OMIT-YEAR=1604:1604" + v.slice(1);
}
function photoLine(photo, v4) {
    const ph = /^data:image\/(jpeg|png|gif);base64,(.+)$/.exec(photo || "");
    return !ph ? "" : v4 ? "PHOTO:data:image/" + ph[1] + ";base64\\," + ph[2] : "PHOTO;ENCODING=b;TYPE=" + ph[1].toUpperCase() + ":" + ph[2];
}
// Entry of a list -> its lines (two with a label of its own). group() gives the next free prefix
function itemLines(list, x, names, v4, group) {
    const name = { phones: "TEL", emails: "EMAIL", addresses: "ADR", urls: "URL", dates: "X-ABDATE", relations: "X-ABRELATEDNAMES" }[list];
    const value = list === "addresses" ? ["", x.extra, x.street, x.city, x.region, x.zip, x.country].map(esc).join(";")
        : list === "dates" ? (x.v.slice(0, 2) === "--" ? "1604" + x.v.slice(1) : x.v) : esc(x.v);
    const id = x.label === "custom" ? "" : x.label || "";
    const type = (TYPES[id] ? ";TYPE=" + TYPES[id] : "") + (x.pref ? (v4 ? ";PREF=1" : ";TYPE=PREF") : "");
    const text = x.label === "custom" ? x.text : (id && !TYPES[id] ? (APPLE[id] || (names && names[list + "." + id]) || id) : "");
    if (!text && list !== "dates" && list !== "relations") return [name + type + ":" + value];
    const g = group();
    return [g + "." + name + type + ":" + value, g + ".X-ABLabel:" + esc(text || APPLE.other)];
}

// names: { "<list>.<label>": text } = words of the app language for labels vCard has no TYPE for (holiday, billing, emergency, name day)
function build(uid, d, display, names, photo) {
    const L = ["BEGIN:VCARD", "VERSION:3.0", "PRODID:-//pinn.//Contacts//EN", "UID:" + esc(uid)];
    const n = d.name || {};
    let item = 0;
    const add = (list, x) => itemLines(list, x, names, false, () => "item" + (++item)).forEach(l => L.push(l));
    L.push("N:" + [n.last, n.first, n.middle, n.prefix, n.suffix].map(esc).join(";"));
    L.push("FN:" + esc(display));
    if (d.nick) L.push("NICKNAME:" + esc(d.nick));
    if (d.company || d.department) L.push("ORG:" + esc(d.company) + (d.department ? ";" + esc(d.department) : ""));
    if (d.job) L.push("TITLE:" + esc(d.job));
    if (d.company && !n.first && !n.last) L.push("X-ABShowAs:COMPANY");
    if (d.birthday) L.push(bdayLine(d.birthday, false));
    ITEM_LISTS.forEach(k => (d[k] || []).forEach(x => add(k, x)));
    if ((d.groups || []).length) L.push("CATEGORIES:" + d.groups.map(esc).join(","));
    if (d.note) L.push("NOTE:" + esc(d.note));
    const ph = photoLine(photo, false);
    if (ph) L.push(ph);
    L.push("END:VCARD");
    return L.map(fold).join("\r\n") + "\r\n";
}

// Changes an existing card and keeps everything else as it is: unknown lines, parameters, the order and the version of the card.
// lines = lines of parse(); change = { name, display, singles: { nick, company, … }, photo (data URL, "" = remove),
//   lists: { phones: { add: [item], set: { key: item }, remove: { key: 1 } } }, groups: [name] (added to CATEGORIES) }
// keyOf(list, item) = key an entry is recognised by. Returns the text of the card.
function patch(lines, change, keyOf, names) {
    const props = lines.map(l => ({ l: l, p: property(l) }));
    const v4 = props.some(x => x.p && x.p.name === "VERSION" && /^4/.test(x.p.value.trim()));
    const labels = {};
    let item = 0;
    props.forEach(x => {
        if (!x.p) return;
        if (x.p.name === "X-ABLABEL") labels[x.p.group] = unesc(x.p.value);
        const m = /^item(\d+)$/.exec(x.p.group);
        if (m) item = Math.max(item, Number(m[1]));
    });
    const group = () => "item" + (++item);
    let out = props.map(x => ({ p: x.p, lines: [x.l] }));
    const drop = (e) => { e.lines = []; if (e.p.group) out.forEach(o => { if (o.p && o.p.group === e.p.group) o.lines = []; }); };
    // the first line of this name gets the new value, further ones go; "" removes it
    const single = (name, line) => {
        const have = out.filter(o => o.p && o.p.name === name && o.lines.length);
        have.slice(line ? 1 : 0).forEach(drop);
        if (!line) return;
        if (have[0]) have[0].lines = [(have[0].p.group ? have[0].p.group + "." : "") + line]; else out.push({ p: null, lines: [line] });
    };
    Object.keys(change.lists || {}).forEach(list => {
        const c = change.lists[list];
        out.slice().forEach(o => {
            const e = o.p && o.lines.length ? entry(o.p, labels) : null;
            if (!e || e.list !== list) return;
            const k = keyOf(list, e.item);
            if (c.remove && c.remove[k]) { drop(o); return; }
            if (c.set && c.set[k]) { const x = c.set[k]; drop(o); o.lines = itemLines(list, x, names, v4, group); }
        });
        (c.add || []).forEach(x => out.push({ p: null, lines: itemLines(list, x, names, v4, group) }));
    });
    const s = change.singles || {}, has = (k) => Object.prototype.hasOwnProperty.call(s, k);
    if (change.name) {
        const n = change.name;
        single("N", "N:" + [n.last, n.first || (n.last ? "" : n.full), n.middle, n.prefix, n.suffix].map(esc).join(";"));
    }
    if (change.display) single("FN", "FN:" + esc(change.display));
    if (has("nick")) single("NICKNAME", s.nick ? "NICKNAME:" + esc(s.nick) : "");
    if (has("company") || has("department")) {
        const cur = props.find(x => x.p && x.p.name === "ORG"), o = cur ? splitOn(cur.p.value, ";") : [];
        if (has("company")) o[0] = esc(s.company);
        if (has("department")) o[1] = esc(s.department);
        while (o.length && !o[o.length - 1]) o.pop();
        single("ORG", o.length ? "ORG:" + o.map(x => x || "").join(";") : "");
    }
    if (has("job")) {
        // pinn. shows ROLE only where there is no TITLE
        if (!s.job) single("ROLE", "");
        single("TITLE", s.job ? "TITLE:" + esc(s.job) : "");
    }
    if (has("birthday")) single("BDAY", s.birthday ? bdayLine(s.birthday, v4) : "");
    if (has("note")) single("NOTE", s.note ? "NOTE:" + esc(s.note) : "");
    if (change.photo !== undefined) single("PHOTO", photoLine(change.photo, v4));
    if ((change.groups || []).length) {
        const cur = props.find(x => x.p && x.p.name === "CATEGORIES"), l = cur ? splitOn(cur.p.value, ",") : [];
        change.groups.forEach(g => { if (!l.some(x => unesc(x) === g)) l.push(esc(g)); });
        single("CATEGORIES", "CATEGORIES:" + l.join(","));
    }
    return finish(out.reduce((a, o) => a.concat(o.lines), []));
}
function finish(lines) { return ["BEGIN:VCARD"].concat(lines, ["END:VCARD"]).map(fold).join("\r\n") + "\r\n"; }
// Group card (iCloud style): the same card with a person added
function groupCard(uid, name) {
    return finish(["VERSION:3.0", "PRODID:-//pinn.//Contacts//EN", "UID:" + esc(uid), "N:" + esc(name) + ";;;;", "FN:" + esc(name), "X-ADDRESSBOOKSERVER-KIND:group"]);
}
function withMember(lines, uid) {
    const v4 = lines.some(l => /^KIND:/i.test(l));
    return finish(lines.concat([(v4 ? "MEMBER" : "X-ADDRESSBOOKSERVER-MEMBER") + ":urn:uuid:" + uid]));
}

module.exports = { LABELS, parse, build, patch, groupCard, withMember };
