// pb_hooks/pinn-contacts.js
// Add-on "contacts": the address book of the family. Only pulled in via require() (routes in contacts.pb.js).
//
// The book belongs to pinn., the accounts of the family members only feed it. Collections (all rules null – only the routes here):
//   contacts          one record per person: family, uid (stable vCard UID), name (display name), data = values entered in pinn.,
//                     photo (data URL set in pinn.), member (ID of a family member), aliases (IDs of merged contacts – links to them
//                     keep working), apart (IDs that are not the same person), author, created, updated
//   contact_sources   one record per card that feeds a contact: contact, family, owner (profile; empty once it is deleted), kind
//                     (apple | google | caldav | file), remote (address in the account), remote_uid, etag, data = values of the source,
//                     raw = the card without its picture (keeps entries pinn. does not know), photo, photo_tag, gone (no longer in the
//                     account or no longer chosen there – the contact stays), role ("" = feeds the contact, "link" = a copy pinn. keeps up to
//                     date in an account, it holds no values; "main" = the card itself while an account is the book), sync (state of
//                     writing, see pinn-contacts-sync.js)
//   contact_feeds     what a profile feeds from an account: family, owner, kind, choice { all, groups: [{ id, name }], picks: [remote],
//                     excluded: [remote] }, state { at, error, count }, out = what is written into this account (pinn-contacts-sync.js)
//   contact_settings  one record per family: data { mode: "pinn" | "account", guests, birthdays: { active }, account }
//                     (mode: "pinn" = the book of pinn.; "account" = an account of a family member is the book, see
//                     pinn-contacts-sync.js – then only the card of that account counts, other sources hand their changes over to it)
//
// Two layers: values of the sources and values entered in pinn. are stored apart. The sync only ever writes the sources, so it never
// overwrites what somebody entered in pinn. merged() puts both together:
//   - name (as one unit) and single fields: value of pinn. if there is one ("" = emptied on purpose), otherwise the oldest source
//   - lists: entries of pinn., then those of the sources, compared one by one (key(): +49 171 … = 0171 …); data.hidden names the entries
//     of a source that were removed or changed in pinn.
// save() gets the state the person started from (base) and the state they want (data) and only takes over the difference – two people
// changing different things at the same time (or offline) do not undo each other.
//
// Never stored, never shown to others and never written to a log: contacts an owner did not choose.

const CONTACTS = "contacts", SOURCES = "contact_sources", FEEDS = "contact_feeds", SETTINGS = "contact_settings";
const LINK = "link", MAIN = "main"; // role of a source
const SINGLES = ["nick", "company", "department", "job", "birthday", "note"];
const LISTS = ["phones", "emails", "addresses", "urls", "dates", "relations", "groups"];
const NAME_PARTS = ["prefix", "first", "middle", "last", "suffix"];
const KINDS = ["apple", "google", "caldav"];
const MAX_CONTACTS = 3000;
const MAX_FILE = 1000;
const PHOTO_MAX = 700000;
const ID_RE = /^[a-z0-9]{15}$/;

function vcard() { return require(`${__hooks}/pinn-contacts-vcard.js`); }
function sync() { return require(`${__hooks}/pinn-contacts-sync.js`); }
function sources() { return require(`${__hooks}/pinn-contacts-sources.js`); }
function fail(code, status, vals) { const e = new Error(code); e.code = code; e.status = status || 400; e.vals = vals || null; return e; }
function findCol(name) { try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; } }
function json(rec, field, fallback) {
    try { const v = JSON.parse(rec.getString(field) || "null"); return v === null || v === undefined ? fallback : v; } catch (e) { return fallback; }
}

// ---------------------------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    if ([CONTACTS, SOURCES, FEEDS, SETTINGS].every(n => !!findCol(n))) return true;
    const fam = findCol("families"), users = findCol("profiles");
    if (!fam || !users) { console.log("[Contacts] Collection \"families\" or \"profiles\" missing - set up at the next start."); return false; }
    const make = (name, fields, indexes) => {
        if (findCol(name)) return;
        $app.save(new Collection({
            type: "base", name: name, listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
            fields: [{ name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: true }].concat(fields, [
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ]),
            indexes: indexes,
        }));
        console.log("[Contacts] Collection \"" + name + "\" created.");
    };
    const t = (name, max) => ({ name: name, type: "text", max: max });
    const j = (name, max) => ({ name: name, type: "json", maxSize: max });
    const ix = (name, unique, cols) => "CREATE " + (unique ? "UNIQUE " : "") + "INDEX `idx_" + name + "_" + cols.replace(/[^a-z]+/g, "_") + "` ON `" + name + "` (" + cols + ")";
    make(CONTACTS, [t("uid", 200), t("name", 300), j("data", 200000), t("photo", PHOTO_MAX + 100), t("photo_tag", 40), t("member", 40), j("aliases", 20000), j("apart", 20000), t("author", 20)],
        [ix(CONTACTS, false, "`family`"), ix(CONTACTS, false, "`family`, `uid`")]);
    const con = findCol(CONTACTS);
    make(SOURCES, [
        { name: "contact", type: "relation", collectionId: con.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: true },
        { name: "owner", type: "relation", collectionId: users.id, cascadeDelete: false, maxSelect: 1, minSelect: 0, required: false },
        t("kind", 10), t("remote", 600), t("remote_uid", 200), t("etag", 200), j("data", 200000), t("raw", 70000), t("photo", PHOTO_MAX + 100), t("photo_tag", 40), { name: "gone", type: "bool" }, { name: "clash", type: "bool" }, t("role", 10), j("sync", 400000),
    ], [ix(SOURCES, false, "`family`"), ix(SOURCES, false, "`contact`"), ix(SOURCES, false, "`owner`, `kind`")]);
    make(FEEDS, [
        { name: "owner", type: "relation", collectionId: users.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: true },
        t("kind", 10), j("choice", 2000000), j("state", 5000), j("out", 2000000),
    ], [ix(FEEDS, true, "`owner`, `kind`")]);
    make(SETTINGS, [j("data", 20000)], [ix(SETTINGS, true, "`family`")]);
    return true;
}

// ---------------------------------------------------------------------------------------------
// Who may do what
// ---------------------------------------------------------------------------------------------
// { id, familyId, memberId, guest, admin, edit, see }: children (child lock, kids' page, role) only look; guests only after a release
function person(e) {
    const u = require(`${__hooks}/pinn-addonapi.js`).forAddon("contacts").user(e);
    if (!u) throw fail("login", 401);
    if (!u.familyId) throw fail("no_family", 400);
    const st = settings(u.familyId);
    return { id: u.id, familyId: u.familyId, memberId: u.memberId, guest: u.guest, admin: !!u.admin && !u.guest, edit: !u.guest && (u.admin || !u.child), see: !u.guest || !!st.guests, lang: u.lang,
        // adult: may let pinn. write into the own account – stricter than edit: an admin with a child profile may not either
        adult: !u.guest && !u.child && !u.kidsOnly && !sync().under18(u.familyId, u.memberId) };
}
function editor(e) { const p = person(e); if (!p.edit) throw fail("not_allowed", 403); return p; }
function admin(e) { const p = person(e); if (!p.admin) throw fail("admins_only", 403); return p; }

function settingsRec(familyId) { try { return $app.findFirstRecordByFilter(SETTINGS, "family = {:f}", { f: familyId }); } catch (e) { return null; } }
function settings(familyId) {
    const r = settingsRec(familyId);
    return Object.assign({ mode: "pinn", guests: false, birthdays: {} }, r ? json(r, "data", {}) : {});
}
function saveSettings(familyId, change) {
    let r = settingsRec(familyId);
    if (!r) { r = new Record(findCol(SETTINGS)); r.set("family", familyId); }
    const s = Object.assign(settings(familyId), change);
    r.set("data", s);
    $app.save(r);
    return s;
}

// ---------------------------------------------------------------------------------------------
// Comparing entries
// ---------------------------------------------------------------------------------------------
const DIAL = { DE: "49", AT: "43", CH: "41", LI: "423", LU: "352", FR: "33", BE: "32", NL: "31", GB: "44", IE: "353", IT: "39", ES: "34", PT: "351", PL: "48", CZ: "420", SK: "421", HU: "36", DK: "45", SE: "46", NO: "47", FI: "358",
    TR: "90", UA: "380", RU: "7", US: "1", CA: "1", BR: "55", MX: "52", AR: "54", CN: "86", JP: "81", KR: "82", TW: "886", AU: "61", NZ: "64", IN: "91", ZA: "27", GR: "30", RO: "40", BG: "359", HR: "385", SI: "386", RS: "381", IL: "972" };
const LANG_COUNTRY = { de: "DE", fr: "FR", es: "ES", it: "IT", pt: "PT", zh: "CN", ja: "JP", ko: "KR", ru: "RU", nl: "NL", tr: "TR", pl: "PL", uk: "UA", cs: "CZ", sv: "SE", da: "DK", nb: "NO", fi: "FI", hu: "HU" };
// Dialling code of the family: country of the home address, otherwise the region or language of a profile
function dialOf(familyId) {
    let c = "";
    try { const h = require(`${__hooks}/pinn-residence.js`).get(familyId); c = h ? h.country : ""; } catch (e) { c = ""; }
    if (!DIAL[c]) try {
        $app.findRecordsByFilter("profiles", "family = {:f}", "created", 20, 0, { f: familyId }).some(r => {
            const v = require(`${__hooks}/pinn-design.js`).readDesign(r).values || {};
            c = String(v.country || "").toUpperCase();
            if (!DIAL[c]) c = LANG_COUNTRY[String(v.language || "")] || "";
            return !!DIAL[c];
        });
    } catch (e) { /* unknown */ }
    return DIAL[c] || "";
}
function phoneKey(v, dial) {
    let s = String(v || "").replace(/\(0\)/g, "").replace(/[^\d+*#]/g, "");
    if (/[*#]/.test(s)) return s;
    // country unknown: long numbers are compared by their end (+49 171 2345678 = 0171 2345678)
    if (!dial && s.replace(/^(\+|0+)/, "").length >= 8) return "~" + s.slice(-8);
    if (s.charAt(0) === "+") return s.slice(1);
    if (s.slice(0, 2) === "00") return s.slice(2);
    if (!dial || s.length < 6) return s; // short numbers (112, 116117) stay as they are
    if (dial === "39") return dial + s;  // Italy dials the leading 0 from abroad as well
    if (s.charAt(0) === "0") return dial + s.slice(1);
    if (dial === "1") return s.length === 10 ? "1" + s : s;
    // countries without a leading 0 (ES, PT, DK, NO, PL, CZ …); elsewhere a local number without its area code stays as it is
    return ["34", "351", "45", "47", "48", "420", "30", "86", "852"].indexOf(dial) >= 0 ? dial + s : s;
}
function plain(s) {
    let t = String(s || "").toLowerCase();
    try { t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) { /* as it is */ }
    return t.replace(/ß/g, "ss").replace(/[^0-9a-z\u0080-\uffff]+/g, " ").trim();
}
function key(list, x, dial) {
    if (list === "groups") return plain(x);
    if (list === "phones") return phoneKey(x.v, dial);
    if (list === "emails") return String(x.v || "").trim().toLowerCase();
    if (list === "urls") return String(x.v || "").trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
    if (list === "addresses") return plain([x.street, x.zip, x.city].join(" ")).replace(/str(asse)?\b/g, "str") || plain([x.extra, x.region, x.country].join(" "));
    if (list === "dates") return (x.label || "") + "|" + plain(x.text) + "|" + x.v;
    return plain(x.v) + "|" + (x.memberId || x.contactId || ""); // relations
}

// ---------------------------------------------------------------------------------------------
// Cleaning what the app sends
// ---------------------------------------------------------------------------------------------
function str(v, max) { return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, max); }
function dateOk(v) { return /^(\d{4}|-)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : ""; }
function cleanItem(list, x) {
    if (list === "groups") return str(x, 60).replace(/\s+/g, " ");
    if (!x || typeof x !== "object") return null;
    const out = {};
    if (list === "addresses") {
        [["street", 200], ["extra", 200], ["zip", 20], ["city", 100], ["region", 100], ["country", 80]].forEach(f => { out[f[0]] = str(x[f[0]], f[1]); });
        if (!Object.keys(out).some(k => out[k])) return null;
    } else {
        out.v = list === "dates" ? dateOk(str(x.v, 10)) : str(x.v, list === "urls" ? 500 : 160);
        if (list === "relations") {
            if (/^[A-Za-z0-9_-]{1,40}$/.test(String(x.memberId || ""))) out.memberId = String(x.memberId);
            else if (ID_RE.test(String(x.contactId || ""))) out.contactId = String(x.contactId);
        }
        if (!out.v) return null;
        // only addresses of the web: they become a link
        if (list === "urls" && /^[a-z][a-z0-9+.-]*:/i.test(out.v) && !/^https?:\/\//i.test(out.v)) return null;
    }
    const label = String(x.label || "");
    out.label = label === "custom" || vcard().LABELS[list].indexOf(label) >= 0 ? label : "";
    if (out.label === "custom") { out.text = str(x.text, 60); if (!out.text) { out.label = ""; delete out.text; } }
    if (x.pref === true && ["phones", "emails", "addresses", "urls"].indexOf(list) >= 0) out.pref = true;
    return out;
}
// Complete state of a person as the app shows and edits it
function cleanState(d) {
    d = d && typeof d === "object" ? d : {};
    const n = d.name && typeof d.name === "object" ? d.name : {};
    const out = { name: {} };
    NAME_PARTS.forEach(k => { const v = str(n[k], 80).replace(/\s+/g, " "); if (v) out.name[k] = v; });
    const full = str(n.full, 160).replace(/\s+/g, " ");
    if (full) out.name.full = full;
    SINGLES.forEach(k => { out[k] = k === "note" ? str(d[k], 4000) : k === "birthday" ? dateOk(str(d[k], 10)) : str(d[k], 120); });
    LISTS.forEach(k => { out[k] = (Array.isArray(d[k]) ? d[k] : []).slice(0, 60).map(x => cleanItem(k, x)).filter(Boolean); });
    out.allergies = (Array.isArray(d.allergies) ? d.allergies : []).slice(0, 40).map(x => str(x, 80)).filter(Boolean);
    out.member = /^[A-Za-z0-9_-]{1,40}$/.test(String(d.member || "")) ? String(d.member) : "";
    out.fav = d.fav === true;
    return out;
}

// ---------------------------------------------------------------------------------------------
// Putting both layers together
// ---------------------------------------------------------------------------------------------
function displayName(n, d) {
    const own = [n.first, n.middle, n.last].filter(Boolean);
    if (n.full) return n.full;
    if (own.length) {
        if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(own.join(""))) return [n.last, n.first].filter(Boolean).join(/[a-z]/i.test(own.join("")) ? " " : "");
        return own.join(" ") + (n.suffix ? " " + n.suffix : "");
    }
    return d.nick || d.company || (d.emails[0] && d.emails[0].v) || (d.phones[0] && d.phones[0].v) || "";
}
// own = data of the contact, src = data of its sources (oldest first). Every list entry gets k (key) and s (true = from a source).
function mergeLayers(own, src, dial) {
    const out = { allergies: own.allergies || [], fav: own.fav === true };
    const withName = own.name ? own : src.find(s => s.name && Object.keys(s.name).length) || {};
    out.name = Object.assign({}, withName.name || {});
    SINGLES.forEach(k => { const s = own[k] !== undefined ? own : src.find(x => x[k]) || {}; out[k] = s[k] || ""; });
    LISTS.forEach(k => {
        const seen = {}, items = [], hidden = (own.hidden && own.hidden[k]) || {};
        const add = (x, s) => {
            const id = key(k, x, dial);
            if (!id || seen[id] || (s && hidden[id])) return;
            // an account only knows the name of a linked person
            if (s && k === "relations" && items.some(y => plain(y.v) === plain(x.v))) return;
            seen[id] = true;
            if (k === "groups") items.push(x); else items.push(Object.assign({}, x, { k: id, s: s }));
        };
        (own[k] || []).forEach(x => add(x, false));
        src.forEach(d => (d[k] || []).forEach(x => add(x, true)));
        const at = items.findIndex(x => x.pref);
        if (at > 0) items.unshift(items.splice(at, 1)[0]);
        if (k !== "groups") items.forEach((x, i) => { if (i) delete x.pref; });
        out[k] = items;
    });
    out.display = displayName(out.name, out).slice(0, 160);
    return out;
}
function sourceRecs(where, params) { try { return $app.findRecordsByFilter(SOURCES, where, "created", 0, 0, params); } catch (e) { return []; } }
function contactRec(familyId, id) {
    if (!ID_RE.test(String(id || ""))) throw fail("gone", 404);
    let r = null;
    try { r = $app.findRecordById(CONTACTS, String(id)); } catch (e) { r = null; }
    if (r && r.getString("family") === familyId) return r;
    // merged into another contact meanwhile
    try { r = $app.findRecordsByFilter(CONTACTS, "family = {:f} && aliases ~ {:a}", "", 1, 0, { f: familyId, a: '"' + id + '"' })[0] || null; } catch (e) { r = null; }
    if (!r) throw fail("gone", 404);
    return r;
}
// Sources that count for the shown state: not the copies in other accounts; where an account is the book only its card
function counting(recs) {
    const main = recs.find(s => s.getString("role") === MAIN);
    return main ? [main] : recs.filter(s => s.getString("role") !== LINK);
}
function layersOf(rec) { return counting(sourceRecs("contact = {:c}", { c: rec.id })).map(s => json(s, "data", {})); }
// Picture that is shown: { tag, rec } – rec = record that holds it
function photoRec(rec, own, recs) {
    if (rec.getString("photo_tag")) return { tag: rec.getString("photo_tag"), rec: rec };
    const s = own.noPhoto ? null : counting(recs).find(x => x.getString("photo_tag")) || recs.find(x => x.getString("role") !== LINK && x.getString("photo_tag"));
    return s ? { tag: s.getString("photo_tag"), rec: s } : { tag: "", rec: null };
}
// Stored name follows the merged state (sorting, texts of other parts of pinn.)
function saveContact(rec, own, dial, app) {
    const m = mergeLayers(own, layersOf(rec), dial);
    rec.set("data", own);
    rec.set("name", m.display);
    (app || $app).save(rec);
    return m;
}

// The whole book for the app
function list(e) {
    const p = person(e);
    if (!p.see) return { released: false, contacts: [], me: { edit: false, admin: false, guest: true } };
    const dial = dialOf(p.familyId), st = settings(p.familyId);
    const names = {};
    try {
        const fam = require(`${__hooks}/pinn-addonapi.js`).forAddon("contacts").family(p.familyId);
        fam.users.forEach(u => { const m = fam.members.find(x => x.id === u.memberId); names[u.id] = (m && m.name) || u.name; });
    } catch (err) { /* no names */ }
    const bySource = {};
    sourceRecs("family = {:f}", { f: p.familyId }).forEach(s => { const c = s.getString("contact"); (bySource[c] = bySource[c] || []).push(s); });
    const out = sync().writers(p.familyId);
    const people = $app.findRecordsByFilter(CONTACTS, "family = {:f}", "name", 0, 0, { f: p.familyId }).map(r => {
        const src = bySource[r.id] || [], own = json(r, "data", {});
        const m = mergeLayers(own, counting(src).map(s => json(s, "data", {})), dial);
        m.id = r.id;
        m.member = r.getString("member");
        m.aliases = json(r, "aliases", []);
        m.photo = photoRec(r, own, src).tag;
        m.updated = r.getString("updated");
        if (!p.guest) m.sources = src.map(s => ({ id: s.id, kind: s.getString("kind"), who: names[s.getString("owner")] || "", mine: s.getString("owner") === p.id, gone: s.getBool("gone"), role: s.getString("role") }));
        if (p.edit) m.out = out.targets(r, src, m.groups).map(t => ({ kind: t.kind, who: names[t.owner] || "", mine: t.owner === p.id }));
        m.apart = json(r, "apart", []);
        return m;
    });
    const res = { released: true, contacts: people, dial: dial, me: { edit: p.edit, admin: p.admin, guest: p.guest, adult: p.adult }, mode: st.mode };
    if (p.edit) { res.doubles = doubles(people, dial); res.clashes = sync().clashCount(p); res.book = sync().bookInfo(p.familyId, p.id, names); res.outNew = out.list.filter(x => x.w.all).map(x => ({ kind: x.kind, who: names[x.owner] || "", mine: x.owner === p.id })); }
    if (p.admin) res.settings = { guests: !!st.guests };
    people.forEach(c => { delete c.apart; });
    return res;
}

// Possible doubles: [[id, id, reason]] – the same name, mail address or mobile number. A shared landline or emergency number is no sign of the same person.
function doubles(list, dial) {
    const seen = {}, pairs = {}, out = [];
    const put = (k, c, why) => {
        if (!k) return;
        (seen[k] = seen[k] || []).forEach(o => {
            const id = [o.id, c.id].sort().join("|");
            if (o.id === c.id || pairs[id] || (o.apart || []).indexOf(c.id) >= 0 || (c.apart || []).indexOf(o.id) >= 0) return;
            pairs[id] = true;
            if (out.length < 200) out.push([o.id, c.id, why]);
        });
        if (seen[k].length < 20) seen[k].push(c);
    };
    list.forEach(c => {
        const n = plain(c.display).split(" ").sort().join(" ");
        if (n.length > 2) put("n:" + n, c, "name");
        c.emails.forEach(x => put("e:" + key("emails", x, dial), c, "email"));
        c.phones.forEach(x => { const k = key("phones", x, dial); if (k.length >= 7 && ["home", "work", "fax", "emergency"].indexOf(x.label) < 0) put("p:" + k, c, "phone"); });
    });
    return out;
}

// ---------------------------------------------------------------------------------------------
// Changing a person
// ---------------------------------------------------------------------------------------------
function same(a, b) {
    const norm = (x) => { if (!x || typeof x !== "object") return x; const o = {}; Object.keys(x).sort().forEach(k => { if (k !== "k" && k !== "s" && x[k] !== "" && x[k] !== undefined) o[k] = x[k]; }); return o; };
    return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}
// Takes the difference base -> want over into the values of pinn. (own). src = data of the sources
function applyChange(own, src, base, want, dial) {
    const o = JSON.parse(JSON.stringify(own || {}));
    const fromSource = mergeLayers({}, src, dial);
    if (!same(base.name, want.name)) {
        // changed parts: the complete name of the source ("full") no longer fits
        const n = Object.assign({}, want.name);
        if (n.full && n.full === (base.name || {}).full) delete n.full;
        if (same(n, fromSource.name)) delete o.name; else o.name = n;
    }
    SINGLES.forEach(k => {
        if (base[k] === want[k]) return;
        if (want[k] === fromSource[k]) delete o[k]; else o[k] = want[k];
    });
    LISTS.forEach(k => {
        const keyOf = (x) => key(k, x, dial);
        const before = {}, after = {};
        base[k].forEach(x => { before[keyOf(x)] = x; });
        want[k].forEach(x => { after[keyOf(x)] = x; });
        const inSource = {};
        fromSource[k].forEach(x => { inSource[keyOf(x)] = x; });
        o.hidden = o.hidden || {};
        const hidden = o.hidden[k] || {};
        let items = o[k] || [];
        Object.keys(before).forEach(id => {
            if (after[id]) return;
            items = items.filter(x => keyOf(x) !== id);
            if (inSource[id]) hidden[id] = 1;
            if (k === "relations" && inSource[plain(before[id].v) + "|"]) hidden[plain(before[id].v) + "|"] = 1;
        });
        want[k].forEach(x => {
            const id = keyOf(x);
            if (before[id] && same(before[id], x)) return;
            const at = items.findIndex(y => keyOf(y) === id);
            if (inSource[id] && same(inSource[id], x)) { delete hidden[id]; if (at >= 0) items.splice(at, 1); return; }
            if (at >= 0) items[at] = x; else items.push(x);
        });
        // only one entry is the preferred one
        const pref = want[k].find(x => x && x.pref);
        if (pref) items.forEach(x => { if (x.pref && keyOf(x) !== keyOf(pref)) delete x.pref; });
        if (items.length) o[k] = items; else delete o[k];
        if (Object.keys(hidden).length) o.hidden[k] = hidden; else delete o.hidden[k];
        if (!Object.keys(o.hidden).length) delete o.hidden;
    });
    if (JSON.stringify(base.allergies) !== JSON.stringify(want.allergies)) {
        // added and removed ones, so an entry somebody else added meanwhile stays
        const cur = (o.allergies || []).filter(x => base.allergies.indexOf(x) < 0 || want.allergies.indexOf(x) >= 0);
        want.allergies.forEach(x => { if (cur.indexOf(x) < 0) cur.push(x); });
        if (cur.length) o.allergies = cur; else delete o.allergies;
    }
    if (base.fav !== want.fav) { if (want.fav) o.fav = true; else delete o.fav; }
    return o;
}
function photoOk(v) {
    const s = String(v || "");
    if (!s) return "";
    if (s.length > PHOTO_MAX || !/^data:image\/(jpeg|png|gif);base64,[A-Za-z0-9+\/=]+$/.test(s)) throw fail("photo", 400);
    return s;
}
// body: { id, base, data, photo? ("" = remove), key?, only? (true = do not hand this change over to linked accounts) } – without id a new person; key makes a repeated offline request harmless
function save(e, body) {
    const p = editor(e), dial = dialOf(p.familyId);
    const want = cleanState(body.data);
    if (!displayName(want.name, want)) throw fail("no_name", 400);
    let rec, own = {}, src = [], base = cleanState({});
    if (body.id) {
        rec = contactRec(p.familyId, body.id);
        own = json(rec, "data", {});
        src = layersOf(rec);
        base = cleanState(body.base);
    } else {
        const uid = /^[A-Za-z0-9-]{8,60}$/.test(String(body.key || "")) ? "pinn-" + body.key : "pinn-" + $security.randomString(24);
        try { const had = $app.findFirstRecordByFilter(CONTACTS, "family = {:f} && uid = {:u}", { f: p.familyId, u: uid }); if (had) return { id: had.id, out: sync().waiting(had) }; } catch (err) { /* new */ }
        full(p.familyId, 1);
        rec = new Record(findCol(CONTACTS));
        rec.set("family", p.familyId);
        rec.set("uid", uid);
        rec.set("author", p.id);
    }
    const before = rec.isNew() ? null : sync().stateOf(rec, own);
    own = applyChange(own, src, base, want, dial);
    if (base.member !== want.member) rec.set("member", want.member);
    if (body.photo !== undefined) {
        const ph = photoOk(body.photo);
        rec.set("photo", ph);
        rec.set("photo_tag", ph ? sources().sha(ph) : "");
        if (ph) delete own.noPhoto; else own.noPhoto = true;
    }
    saveContact(rec, own, dial);
    if (body.only === true) sync().keepInside(rec, before);
    // out: something is waiting to be written into an account – the app asks for it right after ("push"), otherwise the night does it
    return { id: rec.id, out: sync().waiting(rec) };
}
function full(familyId, more) {
    let n = 0;
    try { n = $app.countRecords(CONTACTS, $dbx.hashExp({ family: familyId })); } catch (e) { n = 0; }
    if (n + more > MAX_CONTACTS) throw fail("too_many", 400, { n: MAX_CONTACTS });
}
// Deleting only touches pinn., never the account of anybody – except where an account is the book: there it is the same card (the app
// says so before). The feeds remember it, so the next sync does not bring the person back.
function remove(e, body) {
    const p = editor(e), rec = contactRec(p.familyId, body.id);
    const recs = sourceRecs("contact = {:c}", { c: rec.id }), main = recs.find(s => s.getString("role") === MAIN);
    if (main) sync().removeCard(p.familyId, main); // throws: the person stays in both places
    forget(rec, recs);
    return {};
}
function forget(rec, recs) {
    recs.filter(s => !s.getString("role")).forEach(s => exclude(s.getString("owner"), s.getString("kind"), s.getString("remote")));
    // a copy in an account stays there, only pinn. no longer writes it – and does not write it anew either
    recs.filter(s => s.getString("role") === LINK).forEach(s => exclude(s.getString("owner"), s.getString("kind"), s.getString("remote")));
    $app.delete(rec);
}
function feedRec(owner, kind) { try { return $app.findFirstRecordByFilter(FEEDS, "owner = {:o} && kind = {:k}", { o: owner, k: kind }); } catch (e) { return null; } }
// The record exists for writing as well: feeding = contacts were chosen here
function feeding(rec) { return !!rec && json(rec, "choice", {}).all !== undefined; }
function choiceOf(rec) {
    const c = rec ? json(rec, "choice", {}) : {};
    return { all: c.all === true, groups: Array.isArray(c.groups) ? c.groups : [], picks: Array.isArray(c.picks) ? c.picks : [], excluded: Array.isArray(c.excluded) ? c.excluded : [] };
}
function exclude(owner, kind, remote) {
    const f = owner ? feedRec(owner, kind) : null;
    if (!f) return;
    const c = choiceOf(f);
    c.picks = c.picks.filter(x => x !== remote);
    if (c.excluded.indexOf(remote) < 0) c.excluded.push(remote);
    if (!feeding(f)) delete c.all; // only written to so far
    f.set("choice", c);
    $app.save(f);
}
// body: { keep, other, take: { name|nick|…: "other" } } – both become one person; for contradicting single values "take" names the ones of
// the other contact that should stay
function merge(e, body) {
    const p = editor(e), dial = dialOf(p.familyId);
    const a = contactRec(p.familyId, body.keep), b = contactRec(p.familyId, body.other);
    if (a.id === b.id) throw fail("gone", 404);
    if (sync().isAccountBook(p.familyId)) return sync().mergeMain(p, a, b, body.take && typeof body.take === "object" ? body.take : {});
    const ownA = json(a, "data", {}), ownB = json(b, "data", {}), mA = mergeLayers(ownA, layersOf(a), dial), mB = mergeLayers(ownB, layersOf(b), dial);
    const take = body.take && typeof body.take === "object" ? body.take : {};
    const own = JSON.parse(JSON.stringify(ownA));
    ["name"].concat(SINGLES).forEach(k => {
        const has = (m) => (k === "name" ? Object.keys(m.name).length > 0 : !!m[k]);
        if (has(mB) && (take[k] === "other" || !has(mA))) own[k] = mB[k];
        else if (has(mA) && has(mB) && !same(mA[k], mB[k])) own[k] = mA[k]; // the choice stays, whatever the sources say later
    });
    LISTS.forEach(k => {
        const have = {};
        mA[k].forEach(x => { have[key(k, x, dial)] = true; });
        const add = (ownB[k] || []).filter(x => !have[key(k, x, dial)]).map(x => { if (k === "groups") return x; const c = Object.assign({}, x); delete c.pref; return c; });
        if (add.length) own[k] = (own[k] || []).concat(add);
        const hb = ownB.hidden && ownB.hidden[k];
        if (hb) { own.hidden = own.hidden || {}; own.hidden[k] = Object.assign({}, hb, own.hidden[k] || {}); }
        // an entry one side shows is not hidden by the other one
        if (own.hidden && own.hidden[k]) mA[k].concat(mB[k]).forEach(x => {
            const id = key(k, x, dial);
            if (own.hidden[k][id] && !(own[k] || []).some(y => key(k, y, dial) === id)) delete own.hidden[k][id];
        });
    });
    const al = (ownA.allergies || []).concat((ownB.allergies || []).filter(x => (ownA.allergies || []).indexOf(x) < 0));
    if (al.length) own.allergies = al;
    if (ownB.fav) own.fav = true;
    let after = () => {};
    $app.runInTransaction((tx) => {
        after = moveSources(tx, a, b);
        if (!a.getString("photo_tag") && b.getString("photo_tag") && !mergedPhoto(a)) { a.set("photo", b.getString("photo")); a.set("photo_tag", b.getString("photo_tag")); }
        if (!a.getString("member")) a.set("member", b.getString("member"));
        a.set("aliases", json(a, "aliases", []).concat([b.id], json(b, "aliases", [])).slice(0, 200));
        a.set("apart", json(a, "apart", []).concat(json(b, "apart", [])).filter(x => x !== a.id && x !== b.id).slice(0, 200));
        a.set("data", own);
        tx.save(a);
        tx.delete(b);
    });
    after();
    saveContact(a, own, dial);
    return { id: a.id };
}
// Sources of b go to a. pinn. keeps one copy per account: a second one stays in the account, only no longer looked after.
// Returns what has to happen after the transaction (a write outside of it would wait for its end forever)
function moveSources(tx, a, b) {
    const have = {}, left = [];
    sourceRecs("contact = {:c}", { c: a.id }).forEach(s => { have[s.getString("owner") + s.getString("kind")] = true; });
    sourceRecs("contact = {:c}", { c: b.id }).forEach(s => {
        if (s.getString("role") === LINK && have[s.getString("owner") + s.getString("kind")]) { left.push([s.getString("owner"), s.getString("kind"), s.getString("remote")]); tx.delete(s); return; }
        s.set("contact", a.id);
        tx.save(s);
    });
    return () => left.forEach(x => exclude(x[0], x[1], x[2]));
}
function mergedPhoto(rec) { return sourceRecs("contact = {:c}", { c: rec.id }).some(s => !!s.getString("photo_tag")); }
// "Not the same person"
function apart(e, body) {
    const p = editor(e);
    const a = contactRec(p.familyId, body.a), b = contactRec(p.familyId, body.b);
    a.set("apart", json(a, "apart", []).filter(x => x !== b.id).concat([b.id]).slice(-200));
    $app.save(a);
    return {};
}
// Take one source out of a contact again (merged by mistake): it becomes a person of its own
function detach(e, body) {
    const p = editor(e), dial = dialOf(p.familyId);
    let s = null;
    try { s = $app.findRecordById(SOURCES, String(body.source || "")); } catch (err) { s = null; }
    if (!s || s.getString("family") !== p.familyId) throw fail("gone", 404);
    const old = contactRec(p.familyId, s.getString("contact"));
    if (s.getString("role")) throw fail("last_source", 400); // the card of the book itself or a copy
    if (sourceRecs("contact = {:c}", { c: old.id }).filter(x => !x.getString("role")).length < 2 && !Object.keys(json(old, "data", {})).length) throw fail("last_source", 400);
    const r = new Record(findCol(CONTACTS));
    r.set("family", p.familyId);
    r.set("uid", "pinn-" + $security.randomString(24));
    r.set("author", p.id);
    r.set("apart", [old.id]);
    r.set("data", {});
    $app.save(r);
    s.set("contact", r.id);
    s.set("sync", null);
    $app.save(s);
    saveContact(r, {}, dial);
    saveContact(old, json(old, "data", {}), dial);
    return { id: r.id };
}
function photo(e, id) {
    const p = person(e);
    if (!p.see) throw fail("not_allowed", 403);
    const r = contactRec(p.familyId, id);
    const ph = photoRec(r, json(r, "data", {}), sourceRecs("contact = {:c}", { c: r.id })).rec;
    return { photo: ph ? ph.getString("photo") : "" };
}
// The app shrinks a big picture of a source and hands it back once (photo_tag stays: the next sync does not load it again)
function thumb(e, body) {
    const p = editor(e), r = contactRec(p.familyId, body.id), ph = photoOk(body.photo);
    const s = sourceRecs("contact = {:c} && photo_tag = {:t}", { c: r.id, t: String(body.tag || "") })[0];
    if (!s || !ph || ph.length >= s.getString("photo").length) return {};
    s.set("photo", ph);
    $app.save(s);
    return {};
}

// ---------------------------------------------------------------------------------------------
// Feeding: accounts and files
// ---------------------------------------------------------------------------------------------
function feeds(e) {
    const p = editor(e), acc = require(`${__hooks}/pinn-calendar-accounts.js`), st = acc.status(p.id, "");
    const out = KINDS.map(k => {
        const f = feedRec(p.id, k), c = choiceOf(f), s = f ? json(f, "state", {}) : {};
        return Object.assign({ kind: k, connected: !!st[k].connected, available: k === "apple" || !!st[k].available, account: st[k].account || "", on: feeding(f), all: c.all, groups: c.groups.map(g => g.name), count: Number(s.count) || 0, at: s.at || "", error: s.error || "", code: s.code || "" }, sync().feedInfo(p, k, f));
    });
    return { feeds: out, files: sourceRecs("owner = {:o} && kind = 'file'", { o: p.id }).length };
}
// The contacts of the own account to choose from – only for the owner, nothing is stored
function browse(e, body) {
    const p = editor(e), kind = kindOk(body.kind);
    notTheBook(p, kind);
    const o = sources().open(p.id, kind), c = choiceOf(feedRec(p.id, kind));
    const have = {}, copy = {};
    // copies written by pinn. come from the book, there is nothing to choose
    sourceRecs("owner = {:o} && kind = {:k}", { o: p.id, k: kind }).forEach(s => { if (s.getString("role") === LINK) copy[s.getString("remote")] = true; else have[s.getString("remote")] = s.getBool("gone") ? 0 : 1; });
    return {
        kind: kind, all: c.all, chosen: c.groups.map(g => g.id), groups: o.groups.map(g => ({ id: g.id, name: g.name, count: g.count })), first: !feeding(feedRec(p.id, kind)),
        items: o.items.filter(i => !copy[i.remote]).map(i => ({ id: i.remote, name: i.name, sub: i.sub, birthday: !!i.birthday, groups: i.groups, on: have[i.remote] === 1, off: c.excluded.indexOf(i.remote) >= 0 }))
            .sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)),
    };
}
// The account that is the book feeds nothing into itself
function notTheBook(p, kind) { if (sync().isBook(p.familyId, p.id, kind)) throw fail("is_book", 400); }
function kindOk(k) { if (KINDS.indexOf(String(k || "")) < 0) throw fail("kind", 400); return String(k); }
// body: { kind, all, groups: [id], picks: [remote], excluded: [remote] }
function choose(e, body) {
    const p = editor(e), kind = kindOk(body.kind);
    notTheBook(p, kind);
    const o = sources().open(p.id, kind);
    const known = {};
    o.items.forEach(i => { known[i.remote] = true; });
    const strs = (a) => (Array.isArray(a) ? a : []).map(String).filter((x, i, l) => l.indexOf(x) === i);
    const wantG = strs(body.groups);
    const c = {
        all: body.all === true, groups: o.groups.filter(g => wantG.indexOf(g.id) >= 0).map(g => ({ id: g.id, name: g.name })),
        picks: strs(body.picks).filter(x => known[x]), excluded: strs(body.excluded).filter(x => known[x]),
    };
    let f = feedRec(p.id, kind);
    if (!f) { f = new Record(findCol(FEEDS)); f.set("family", p.familyId); f.set("owner", p.id); f.set("kind", kind); }
    f.set("choice", c);
    $app.save(f);
    // no longer chosen: this source leaves the book. The person stays if somebody else feeds them or something was entered in pinn.
    const on = wanted(o.items, c);
    sourceRecs("owner = {:o} && kind = {:k}", { o: p.id, k: kind }).forEach(s => { if (s.getString("role") !== LINK && known[s.getString("remote")] && !on[s.getString("remote")]) dropSource(s); });
    return syncFeed(f, o);
}
function wanted(items, c) {
    const on = {}, off = {}, g = {};
    c.excluded.forEach(x => { off[x] = true; });
    c.groups.forEach(x => { g[x.id] = true; });
    c.picks.forEach(x => { on[x] = true; });
    items.forEach(i => { if (!off[i.remote] && (c.all || i.groups.some(x => g[x]))) on[i.remote] = true; });
    return on;
}
function dropSource(s) {
    let c = null;
    try { c = $app.findRecordById(CONTACTS, s.getString("contact")); } catch (e) { return; }
    const others = sourceRecs("contact = {:c}", { c: c.id }).filter(x => x.getString("role") !== LINK).length - 1;
    const own = json(c, "data", {});
    const entered = Object.keys(own).some(k => k !== "hidden" && k !== "noPhoto") || !!c.getString("photo_tag") || !!c.getString("member");
    if (!others && !entered) { $app.delete(c); return; }
    // entered in pinn. but nothing else left: the name of the source stays with the person
    if (!others && !own.name) { const n = (json(s, "data", {}).name) || {}; own.name = Object.keys(n).length ? n : { full: c.getString("name") }; }
    $app.delete(s);
    saveContact(c, own, dialOf(c.getString("family")));
}
// Card of a source -> contact. ctx: { familyId, owner, kind, dial }. Returns "new" | "changed"
function putCard(ctx, x, old) {
    let s = old, c = null, state = "changed";
    if (!s) {
        // the same card (same UID) is already in the book through somebody else: the same person
        if (x.uid) try { c = $app.findFirstRecordByFilter(CONTACTS, "family = {:f} && uid = {:u}", { f: ctx.familyId, u: x.uid }); } catch (e) { c = null; }
        if (!c) {
            state = "new";
            c = new Record(findCol(CONTACTS));
            c.set("family", ctx.familyId);
            c.set("uid", x.uid || "pinn-" + $security.randomString(24));
            c.set("author", ctx.owner);
            c.set("data", {});
            $app.save(c);
        }
        s = new Record(findCol(SOURCES));
        s.set("family", ctx.familyId);
        s.set("contact", c.id);
        s.set("owner", ctx.owner);
        s.set("kind", ctx.kind);
    } else c = $app.findRecordById(CONTACTS, s.getString("contact"));
    const was = old ? json(old, "data", {}) : null;
    fillSource(s, x);
    $app.save(s);
    let own = json(c, "data", {});
    // an account is the book: what is new here is handed over to its card, like a change somebody made in pinn.
    if (!s.getString("role") && state !== "new") own = sync().handOver(c, own, was, json(s, "data", {}), ctx.dial);
    saveContact(c, own, ctx.dial);
    return state;
}
// Values of a card into its record
function fillSource(s, x) {
    const d = cleanState(x.data);
    ["allergies", "member", "fav"].forEach(k => { delete d[k]; });
    s.set("remote", x.remote);
    s.set("remote_uid", x.uid);
    s.set("etag", x.etag);
    s.set("data", d);
    s.set("raw", x.raw);
    s.set("gone", false);
    if (s.getString("photo_tag") !== x.photoTag) { s.set("photo", x.photo); s.set("photo_tag", x.photoTag); }
}
// One feed: load what is new or changed. o = already opened account
function syncFeed(f, o) {
    const owner = f.getString("owner"), kind = f.getString("kind"), familyId = f.getString("family");
    const res = { added: 0, changed: 0, count: 0 };
    try {
        o = o || sources().open(owner, kind);
        const on = wanted(o.items, choiceOf(f)), have = {}, byUid = {}, ctx = { familyId: familyId, owner: owner, kind: kind, dial: dialOf(familyId) }, copy = {};
        sourceRecs("owner = {:o} && kind = {:k}", { o: owner, k: kind }).forEach(s => { if (s.getString("role") === LINK) { copy[s.getString("remote")] = true; return; } have[s.getString("remote")] = s; if (s.getString("remote_uid")) byUid[s.getString("remote_uid")] = s; });
        const known = {}, load = [], oldOf = {};
        o.items.forEach(i => {
            known[i.remote] = true;
            if (!on[i.remote] || copy[i.remote]) return;
            res.count++;
            const s = have[i.remote] || (i.uid && byUid[i.uid]) || null;
            oldOf[i.remote] = s;
            if (!s || s.getBool("gone") || !i.etag || s.getString("etag") !== i.etag) load.push(i.remote);
        });
        full(familyId, load.filter(r => !oldOf[r]).length);
        const words = sync().wordsOf(f);
        if (load.length) o.fetch(load).forEach(x => { x.data = sync().relabel(x.data, words); if (putCard(ctx, x, oldOf[x.remote]) === "new") res.added++; else res.changed++; });
        // no longer there or no longer in a chosen group: the person stays, only without further changes from there
        const used = {};
        Object.keys(oldOf).forEach(r => { if (oldOf[r]) used[oldOf[r].id] = true; });
        Object.keys(have).forEach(r => { const s = have[r]; if (!used[s.id] && !s.getBool("gone")) { s.set("gone", true); $app.save(s); } });
        f.set("state", { at: new Date().toISOString(), error: "", count: res.count });
        $app.save(f);
        return res;
    } catch (err) {
        const was = json(f, "state", {});
        f.set("state", { at: was.at || "", count: Number(was.count) || 0, error: String(err.message || err).slice(0, 500), code: err.code || "", tried: new Date().toISOString() });
        try { $app.save(f); } catch (e2) { /* shown at the next sync */ }
        throw err;
    }
}
function refresh(e, body) {
    const p = editor(e), kind = kindOk(body.kind), f = feedRec(p.id, kind);
    if (!feeding(f)) throw fail("no_feed", 400);
    const store = "pinnContactsRun:" + p.id + ":" + kind;
    if (Date.now() - (Number($app.store().get(store)) || 0) < 20000) throw fail("just_synced", 429);
    $app.store().set(store, Date.now());
    return syncFeed(f);
}
// Stop feeding from an account. keep = true: the contacts stay in the book as they are
function stop(e, body) {
    const p = editor(e), kind = kindOk(body.kind), f = feedRec(p.id, kind);
    sourceRecs("owner = {:o} && kind = {:k} && role = ''", { o: p.id, k: kind }).forEach(s => {
        if (body.keep === true) { s.set("gone", true); $app.save(s); } else dropSource(s);
    });
    if (f && sync().writes(f)) { f.set("choice", {}); f.set("state", {}); $app.save(f); } else if (f) $app.delete(f);
    return {};
}
// vCard file: body { text } -> { cards: [{ i, name, sub, birthday }] } (nothing stored) or { text, take: [i] } -> { added, changed }
function file(e, body) {
    const p = editor(e);
    const S = sources();
    const cards = vcard().parse(String(body.text || "")).filter(c => !c.group && S.displayOf(c.data));
    if (!cards.length) throw fail("no_cards", 400);
    if (cards.length > MAX_FILE) throw fail("too_many_cards", 400, { n: MAX_FILE });
    if (!Array.isArray(body.take)) return { cards: cards.map((c, i) => { const n = S.displayOf(c.data); return { i: i, name: n, sub: c.data.company !== n ? c.data.company : "", birthday: !!c.data.birthday, groups: c.data.groups }; }) };
    const chosen = body.take.map(Number).filter((i, n, a) => cards[i] && a.indexOf(i) === n);
    full(p.familyId, chosen.length);
    const ctx = { familyId: p.familyId, owner: p.id, kind: "file", dial: dialOf(p.familyId) }, res = { added: 0, changed: 0 };
    chosen.forEach(i => {
        const c = cards[i];
        const uid = c.uid || "file-" + S.sha([S.displayOf(c.data), c.data.birthday].concat(c.data.phones.map(x => x.v)).join("|"));
        const ph = S.photoOf(c.photo && c.photo.base64 ? c.photo : null);
        const old = sourceRecs("owner = {:o} && kind = 'file' && remote = {:r}", { o: p.id, r: uid })[0] || null;
        if (putCard(ctx, { remote: uid, uid: uid, etag: "", data: c.data, raw: c.raw, photo: ph, photoTag: ph ? S.sha(ph) : "" }, old) === "new") res.added++; else res.changed++;
    });
    return res;
}
// All feeds, one after another (schedule), then everything pinn. writes into accounts
function runCron() {
    sync().runBooks();
    runFeeds();
    sync().runAll();
}
function runFeeds() {
    let list = [];
    try { list = $app.findRecordsByFilter(FEEDS, "id != ''", "", 0, 0); } catch (e) { return; }
    list.filter(feeding).forEach(f => {
        try { syncFeed(f); } catch (e) {
            const st = json(f, "state", {});
            // a disconnected account is no error: the contacts stay as they are
            if (st.code === "none") return;
            console.log("[Contacts] Sync (" + f.getString("kind") + ") of profile " + f.getString("owner") + " failed.");
            try { require(`${__hooks}/pinn-addonapi.js`).forAddon("contacts").log("warning", "sync (" + f.getString("kind") + "): " + e.message, { familyId: f.getString("family"), userId: f.getString("owner") }); } catch (e2) { /* ignore */ }
        }
    });
}

// ---------------------------------------------------------------------------------------------
// vCard for the phone
// ---------------------------------------------------------------------------------------------
// ids empty = the whole book. Allergies and gift ideas never leave pinn.
function exportCards(e, ids, names) {
    const p = person(e);
    if (!p.see) throw fail("not_allowed", 403);
    const dial = dialOf(p.familyId);
    const recs = ids.length ? ids.slice(0, 200).map(id => contactRec(p.familyId, id)) : $app.findRecordsByFilter(CONTACTS, "family = {:f}", "name", 0, 0, { f: p.familyId });
    return recs.map(r => {
        const m = mergeLayers(json(r, "data", {}), layersOf(r), dial);
        let ph = r.getString("photo");
        if (!ph && ids.length) ph = photo(e, r.id).photo; // the whole book goes without the pictures of the accounts: small enough for a phone
        return vcard().build(r.getString("uid"), m, m.display, names || {}, ph);
    }).join("");
}

// ---------------------------------------------------------------------------------------------
// Birthdays of the family (pinn-birthdays.js asks every add-on)
// ---------------------------------------------------------------------------------------------
// In charge as soon as an admin has switched over – or right away where no family account delivered birthdays before
function birthdaysActive(familyId) {
    const b = settings(familyId).birthdays || {};
    if (b.active === true) return true;
    if (b.active === false) return false;
    let src = { apple: true };
    try { src = require(`${__hooks}/pinn-birthdays.js`).sourcesOf(familyId); } catch (e) { return false; }
    return !src.apple && !src.google;
}
function birthdayList(familyId) {
    const dial = dialOf(familyId), out = [], by = {};
    let newest = "";
    sourceRecs("family = {:f}", { f: familyId }).forEach(s => { const c = s.getString("contact"); (by[c] = by[c] || []).push(s); });
    Object.keys(by).forEach(c => { by[c] = counting(by[c]).map(s => json(s, "data", {})); });
    $app.findRecordsByFilter(CONTACTS, "family = {:f}", "name", 0, 0, { f: familyId }).forEach(r => {
        const u = r.getString("updated");
        if (u > newest) newest = u;
        const m = mergeLayers(json(r, "data", {}), by[r.id] || [], dial);
        const d = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(m.birthday);
        if (!d || !m.display) return;
        const also = [];
        (by[r.id] || []).forEach(x => { const n = sources().displayOf(Object.assign({ emails: [], phones: [] }, x)); if (n && n !== m.display && also.indexOf(n) < 0) also.push(n); });
        out.push({ n: m.display.slice(0, 80), m: Number(d[2]), d: Number(d[3]), y: d[1] === "-" ? null : Number(d[1]), c: r.id, also: also });
    });
    return { updated: newest ? newest.replace(" ", "T") : "", list: out };
}
function birthdays(familyId) {
    if (!findCol(CONTACTS) || !birthdaysActive(familyId)) return null;
    return birthdayList(familyId);
}
// What the former family account delivers and which of it is not in the book yet
function birthdayState(e) {
    const p = admin(e);
    const active = birthdaysActive(p.familyId);
    let old = null;
    if (!active) try { old = require(`${__hooks}/pinn-birthdays.js`).familyPart(p.familyId); } catch (err) { old = null; }
    const have = {};
    const nk = (n, x) => plain(n).split(" ").sort().join(" ") + "|" + x.m + "|" + x.d;
    if (old) birthdayList(p.familyId).list.forEach(x => [x.n].concat(x.also).forEach(n => { have[nk(n, x)] = true; }));
    const all = old ? old.list : [];
    return { active: active, total: all.length, missing: all.filter(x => !have[nk(x.n, x)]).map(x => ({ id: nk(x.n, x), n: x.n, m: x.m, d: x.d, y: x.y || null })) };
}
// body: { active, adopt: [id] } – adopt = birthdays of the former list that are entered as contacts, so nobody disappears
function birthdaySwitch(e, body) {
    const p = admin(e);
    if (body.active === false) { saveSettings(p.familyId, { birthdays: { active: false } }); return birthdayState(e); }
    const st = birthdayState(e), pick = Array.isArray(body.adopt) ? body.adopt.map(String) : [];
    const two = (n) => (n < 10 ? "0" : "") + n;
    st.missing.filter(x => pick.indexOf(x.id) >= 0).forEach(x => {
        const w = x.n.split(" ");
        save(e, { data: { name: w.length > 1 ? { first: w.slice(0, -1).join(" "), last: w[w.length - 1] } : { first: x.n }, birthday: (x.y || "-") + "-" + two(x.m) + "-" + two(x.d) } });
    });
    saveSettings(p.familyId, { birthdays: { active: true } });
    return birthdayState(e);
}
function setGuests(e, body) { const p = admin(e); saveSettings(p.familyId, { guests: body.on === true }); return { settings: { guests: body.on === true } }; }

const ACTIONS = { save, delete: remove, merge, apart, detach, thumb, feeds, browse, choose, refresh, stop, file, "birthday-state": birthdayState, "birthday-switch": birthdaySwitch, guests: setGuests };
function action(e, name, body) {
    const more = sync().ACTIONS;
    if (Object.prototype.hasOwnProperty.call(more, name)) return more[name](e, body || {});
    if (!Object.prototype.hasOwnProperty.call(ACTIONS, name)) throw fail("unknown", 404);
    return ACTIONS[name](e, body || {});
}

module.exports = {
    ensureSchema, list, photo, action, exportCards, runCron, birthdays,
    // for pinn-contacts-sync.js
    core: { CONTACTS, SOURCES, FEEDS, SINGLES, LISTS, KINDS, LINK, MAIN, fail, findCol, json, person, editor, admin, settings, saveSettings, dialOf, plain, key, cleanState, displayName, mergeLayers,
        sourceRecs, contactRec, counting, layersOf, photoRec, saveContact, same, applyChange, full, feedRec, feeding, choiceOf, exclude, forget, kindOk, moveSources, mergedPhoto, putCard, fillSource, syncFeed },
    _test: { phoneKey, mergeLayers, applyChange, cleanState, doubles },
};
