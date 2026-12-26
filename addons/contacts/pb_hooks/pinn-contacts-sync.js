// pb_hooks/pinn-contacts-sync.js
// Add-on "contacts": everything that is written into the accounts of the family. Only pulled in via require() (used by pinn-contacts.js).
//
// A) Contacts of the book in the own account. Every adult switches it on for the OWN account only (never children, guests or anybody under
//    18, with a confirmation) and chooses what: contact_feeds.out = { on, all, groups: [name], picks: [id], off: [id], names, join, state }.
//      - The card is one that already feeds the contact (role "") or a copy (role "link", holds no values).
//      - A person who seems to be in the account already is never merged without asking: state.pending → plan → join { id: remote | "new" }.
// B) An account as the book of the family (contact_settings.data.mode = "account", account = { owner, kind, type: book | group | all,
//    id, name, names, join, drop, state }). Every contact has exactly one card there (role "main"); the shown state is this card plus what never
//    leaves pinn. (allergies, member, favourite). A change waits in the values of pinn. until the account has taken it, so nothing is lost
//    while it cannot be reached.
//
// Writing compares three states: the book now, the card now (read right before) and both at the last time (contact_sources.sync):
//   sync = { t: fingerprint of the book, a: fingerprint of the card, f: hash of the complete fingerprint, d: dialling code, ph: picture came
//   from pinn., c: contradictions [{ f, book, account }] }. Fingerprints are hashes: what somebody has in the own card and the book does
//   not know is neither stored nor shown.
//   - only the book changed -> written; only the card changed -> new entries of a copy go into the book, never the private note;
//     a removed entry stays in the book
//   - single values that differ without it being clear which one is newer: nothing is written, the owner is asked (clashes / settle)
//   - unknown lines of a card stay, a card changed meanwhile is read again (If-Match), a card deleted on the phone is not created again
//   - deleting a contact in pinn. never deletes a card – except the card of the book itself (B)

const FIELDS = ["name", "nick", "company", "department", "job", "birthday", "note", "photo"];
const ENTRIES = ["phones", "emails", "addresses", "urls", "dates", "relations"]; // groups stay on each side
const BUDGET = 20;       // cards written per request – the app asks again while something is left
const LOCK_MS = 90000;

function K() { return require(`${__hooks}/pinn-contacts.js`).core; }
function S() { return require(`${__hooks}/pinn-contacts-sources.js`); }
function api() { return require(`${__hooks}/pinn-addonapi.js`).forAddon("contacts"); }
function h(x) { return S().sha(typeof x === "string" ? x : JSON.stringify(x)); }
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function strs(a, max) { return (Array.isArray(a) ? a : []).map(x => String(x).slice(0, 600)).filter((x, i, l) => x && l.indexOf(x) === i).slice(0, max || 3000); }
function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
function log(text, familyId, userId) { try { api().log("warning", text, { familyId: familyId, userId: userId }); } catch (e) { /* ignore */ } }

// ---------------------------------------------------------------------------------------------
// Who may write
// ---------------------------------------------------------------------------------------------
// Only a date that is known counts: emergency pass or the contact that belongs to the member
function under18(familyId, memberId) {
    if (!memberId) return false;
    const days = [];
    try { const d = require(`${__hooks}/pinn-areas.js`).readMany(familyId, ["emergency"]).emergencyPasses || {}; if (d[memberId]) days.push(d[memberId].birth); } catch (e) { /* none */ }
    try {
        const c = K(), r = $app.findFirstRecordByFilter(c.CONTACTS, "family = {:f} && member = {:m}", { f: familyId, m: memberId });
        days.push(c.mergeLayers(c.json(r, "data", {}), c.layersOf(r), "").birthday);
    } catch (e) { /* none */ }
    return days.some(v => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ""));
        return !!m && new Date(Number(m[1]) + 18, Number(m[2]) - 1, Number(m[3])).getTime() > Date.now();
    });
}
// Checked again for every run: a child lock set later stops writing as well
function adultUser(familyId, userId) {
    const f = api().family(familyId), u = f.users.find(x => x.id === userId);
    if (!u || u.guest) return false;
    const m = f.members.find(x => x.id === u.memberId);
    return !(m && m.child) && !under18(familyId, u.memberId);
}
function adult(e) { const p = K().editor(e); if (!p.adult) throw K().fail("adults_only", 403); return p; }

// ---------------------------------------------------------------------------------------------
// States and their fingerprints
// ---------------------------------------------------------------------------------------------
// Shown state of a contact, cleaned, with display and photo (tag)
function stateOf(rec, own) {
    const c = K(), recs = c.sourceRecs("contact = {:c}", { c: rec.id });
    own = own || c.json(rec, "data", {});
    const m = c.mergeLayers(own, c.counting(recs).map(s => c.json(s, "data", {})), c.dialOf(rec.getString("family")));
    return Object.assign(c.cleanState(m), { display: m.display, photo: c.photoRec(rec, own, recs).tag });
}
function cardState(x) { return Object.assign(K().cleanState(x.data), { photo: x.photoTag }); }
function nameText(n) { n = n || {}; return ["prefix", "first", "middle", "last", "suffix"].map(k => n[k]).filter(Boolean).join(" ") || n.full || ""; }
function valueOf(st, f) { return f === "name" ? K().plain(nameText(st.name)) : String(st[f] || "").replace(/\s+/g, " ").trim(); }
function print(st, dial) {
    const c = K(), out = { l: {} };
    FIELDS.forEach(f => { const v = valueOf(st, f); out[f] = v ? h(v) : ""; });
    ENTRIES.forEach(k => { out.l[k] = {}; (st[k] || []).forEach(x => { const y = clone(x); delete y.pref; delete y.k; delete y.s; delete y.memberId; delete y.contactId; Object.keys(y).forEach(z => { if (!y[z]) delete y[z]; }); out.l[k][h(c.key(k, plainItem(k, x), dial))] = h(JSON.stringify(Object.keys(y).sort().map(z => [z, y[z]]))); }); });
    return out;
}
// Links to members or contacts only exist in pinn.
function plainItem(list, x) { if (list !== "relations" || (!x.memberId && !x.contactId)) return x; const y = clone(x); delete y.memberId; delete y.contactId; return y; }
function dialFor(rec, familyId) { const s = K().json(rec, "sync", null); return s && s.d !== undefined ? s.d : K().dialOf(familyId); }

// Words of the app language pinn. writes for labels without a standard name – and recognises when it reads them again
function cleanNames(n) {
    const out = {};
    Object.keys(n && typeof n === "object" ? n : {}).slice(0, 40).forEach(k => { if (/^[a-z]+\.[a-z]+$/.test(k)) out[k] = String(n[k]).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 60); });
    return out;
}
function relabel(d, names) {
    const labels = require(`${__hooks}/pinn-contacts-vcard.js`).LABELS;
    ENTRIES.forEach(k => (d[k] || []).forEach(x => {
        if (x.label !== "custom") return;
        const id = labels[k].find(l => (names && names[k + "." + l] === x.text) || l === String(x.text).toLowerCase());
        if (id) { x.label = id; delete x.text; }
    }));
    return d;
}
function wordsOf(f) { return (K().json(f, "out", {}) || {}).names || {}; }

// ---------------------------------------------------------------------------------------------
// What has to happen (no access to anything – see the header)
// ---------------------------------------------------------------------------------------------
// t = book, r = card, base = sync of the last time or null, link = copy in an account
function decide(t, r, base, link, dial) {
    const c = K(), ft = print(t, dial), fr = print(r, dial), bt = (base && base.t) || {}, ba = (base && base.a) || {};
    const change = { singles: {}, lists: {} }, pull = { singles: {}, lists: {} }, clash = [];
    let any = false, pulls = false;
    const put = (f) => {
        any = true;
        if (f === "name") change.name = clone(t.name); else if (f === "photo") change.photo = t.photo; else change.singles[f] = t[f] || "";
    };
    const take = (f) => { pulls = true; if (f === "name") pull.name = clone(r.name); else pull.singles[f] = r[f]; };
    FIELDS.forEach(f => {
        const T = ft[f], R = fr[f], first = bt[f] === undefined;
        if (T === R) return;
        const tc = first ? !!T : T !== bt[f], rc = first ? !!R : R !== ba[f];
        const agreed = !first && (bt[f] === ba[f] || (f === "photo" && !!base.ph));
        const quiet = f === "photo" || (link && f === "note"); // never asked, never taken over: a note in the own address book is private
        if (!T) { if (tc && !rc && agreed) put(f); else if (rc && !first && link && !quiet) take(f); return; }
        if (!R) { if (tc) put(f); return; }
        if (f === "birthday" && String(t.birthday).slice(-5) === String(r.birthday).slice(-5) && (t.birthday.charAt(0) === "-" || r.birthday.charAt(0) === "-")) {
            if (r.birthday.charAt(0) === "-") { if (tc) put(f); } else if (link && rc && !first) take(f);
            return;
        }
        if (tc && !rc && agreed) put(f); else if ((tc || rc) && !quiet) clash.push(f);
    });
    ENTRIES.forEach(k => {
        const map = (st) => { const o = {}; (st[k] || []).forEach(x => { const y = plainItem(k, x), key = c.key(k, y, dial); o[h(key)] = { x: y, key: key }; }); return o; };
        const tl = map(t), rl = map(r), first = !bt.l || !bt.l[k], B = first ? {} : bt.l[k], A = first ? {} : (ba.l || {})[k] || {};
        const add = [], set = {}, remove = {};
        Object.keys(tl).forEach(id => {
            const x = clone(tl[id].x);
            delete x.pref;
            if (!rl[id]) { if (first || !B[id]) add.push(x); return; }
            if (B[id] && B[id] !== ft.l[k][id] && A[id] === fr.l[k][id] && ft.l[k][id] !== fr.l[k][id]) set[rl[id].key] = tl[id].x;
        });
        Object.keys(rl).forEach(id => {
            if (tl[id]) return;
            if (B[id] && A[id]) remove[rl[id].key] = 1;
            else if (!first && !A[id] && link) { const x = clone(rl[id].x); delete x.pref; (pull.lists[k] = pull.lists[k] || []).push(x); pulls = true; }
        });
        if (add.length || Object.keys(set).length || Object.keys(remove).length) { change.lists[k] = { add: add, set: set, remove: remove }; any = true; }
    });
    if (any && (change.name || (!nameText(t.name) && Object.keys(change.singles).length))) change.display = t.display;
    return { change: any ? change : null, pull: pulls ? pull : null, clash: clash };
}
function baseFor(t, r, old, clash, dial, ph) {
    const ft = print(t, dial), out = { t: ft, a: print(r, dial), f: h(ft), d: dial, ph: !!ph, at: new Date().toISOString(), c: clash.map(f => ({ f: f, book: f === "name" ? nameText(t.name) : t[f], account: f === "name" ? nameText(r.name) : r[f] })) };
    // undecided: the last common state stays, so it is still recognised next time
    out.t = clone(ft);
    clash.forEach(f => { const b = old || {}; if (b.t && b.t[f] !== undefined) { out.t[f] = b.t[f]; out.a[f] = b.a[f]; } else { delete out.t[f]; delete out.a[f]; } });
    return out;
}
// Values of pinn. that the card holds as well are given up: later changes on the phone get through again
function prune(own, src, dial) {
    const c = K(), o = clone(own), from = c.mergeLayers({}, src, dial), inSrc = {};
    if (o.name && nameText(from.name) && c.plain(nameText(o.name)) === c.plain(nameText(from.name))) delete o.name;
    c.SINGLES.forEach(k => { if (o[k] !== undefined && o[k] === from[k]) delete o[k]; });
    c.LISTS.forEach(k => {
        const keys = {};
        src.forEach(d => (d[k] || []).forEach(x => { keys[c.key(k, x, dial)] = true; }));
        const left = (o[k] || []).filter(x => { const s = (from[k] || []).find(y => c.key(k, y, dial) === c.key(k, x, dial)); return !(s && (k === "groups" || c.same(s, x))); });
        if (left.length) o[k] = left; else delete o[k];
        if (o.hidden && o.hidden[k]) { Object.keys(o.hidden[k]).forEach(id => { if (!keys[id]) delete o.hidden[k][id]; }); if (!Object.keys(o.hidden[k]).length) delete o.hidden[k]; }
    });
    if (o.hidden && !Object.keys(o.hidden).length) delete o.hidden;
    return o;
}
// own so that the shown state becomes want
function reach(own, src, want, dial) { const c = K(); return c.applyChange(own, src, c.cleanState(c.mergeLayers(own, src, dial)), Object.assign({}, c.cleanState(want), { allergies: own.allergies || [], fav: own.fav === true }), dial); }
function union(a, b, dial) {
    const c = K(), w = c.cleanState(a);
    if (!nameText(w.name)) w.name = clone(b.name || {});
    c.SINGLES.forEach(k => { if (!w[k]) w[k] = b[k] || ""; });
    c.LISTS.forEach(k => { const seen = {}; w[k].forEach(x => { seen[c.key(k, x, dial)] = true; }); (b[k] || []).forEach(x => { if (!seen[c.key(k, x, dial)]) { const y = k === "groups" ? x : clone(x); if (k !== "groups") delete y.pref; w[k].push(y); } }); });
    return w;
}

// ---------------------------------------------------------------------------------------------
// One card
// ---------------------------------------------------------------------------------------------
// ctx: { familyId, owner, kind, names, acc, group (name of the scope, not shown as a group) }
function pictureOf(contact) { const c = K(), p = c.photoRec(contact, c.json(contact, "data", {}), c.sourceRecs("contact = {:c}", { c: contact.id })).rec; return p ? p.getString("photo") : ""; }
function putSync(rec, base) { rec.set("sync", base); rec.set("clash", !!(base && base.c && base.c.length)); }
function fresh(id) { try { return $app.findRecordById(K().CONTACTS, id); } catch (e) { return null; } }
function writeCard(ctx, contactId, rec) {
    const c = K(), link = rec.getString("role") === c.LINK, main = rec.getString("role") === c.MAIN, keyOf = (l, x) => c.key(l, x, dial);
    const dial = dialFor(rec, ctx.familyId);
    for (let n = 0; n < 3; n++) {
        let x = ctx.acc.get([rec.getString("remote")])[0];
        const contact = fresh(contactId); // read after the network: somebody may have changed it meanwhile
        if (!contact) return "gone";
        if (!x) {
            if (main) return "gone"; // the next run of the book decides
            rec.set("gone", true);
            putSync(rec, Object.assign({}, c.json(rec, "sync", null) || {}, { f: h(print(stateOf(contact), dial)), c: [], missing: true }));
            $app.save(rec);
            return "gone";
        }
        let own = c.json(contact, "data", {});
        const fill = (y) => {
            relabel(y.data, ctx.names);
            if (link) { rec.set("etag", y.etag); return; }
            y.data.groups = c.json(rec, "data", {}).groups || y.data.groups; // memberships come with the list of the account
            c.fillSource(rec, y);
            $app.save(rec);
            own = prune(own, c.layersOf(contact), dial);
        };
        fill(x);
        const base = c.json(rec, "sync", null);
        let t = stateOf(contact, own);
        const d = decide(t, cardState(x), base && base.t ? base : null, link, dial);
        let ph = !!(base && base.ph);
        if (d.change) {
            const w = d.change;
            if (w.photo !== undefined) { w.photo = t.photo ? pictureOf(contact) : ""; ph = !!w.photo; }
            try { x = plainer(w, () => ctx.acc.write(x, w, keyOf, ctx.names)); } catch (e) { if (e.code === "changed" && n < 2) continue; throw e; }
            if (w.photo === undefined) ph = !!(base && base.ph);
            if (main && w.photo !== undefined) {
                if (w.photo && x.photoTag) { contact.set("photo", ""); contact.set("photo_tag", ""); }
                if (!w.photo) delete own.noPhoto;
            }
            fill(x);
        }
        if (d.pull) {
            const want = c.cleanState(t);
            if (d.pull.name) want.name = d.pull.name;
            Object.assign(want, d.pull.singles);
            Object.keys(d.pull.lists).forEach(k => { want[k] = want[k].concat(d.pull.lists[k]); });
            own = reach(own, c.layersOf(contact), want, dial);
        }
        c.saveContact(contact, own, dial);
        t = stateOf(contact, own);
        rec.set("gone", false);
        putSync(rec, baseFor(t, cardState(x), base, d.clash, dial, ph));
        $app.save(rec);
        return "ok";
    }
    return "changed";
}
// Some servers refuse a card because of its picture (size, format): rather without it than not at all
function plainer(o, fn) {
    try { return fn(); } catch (e) {
        if (e.code !== "write_failed" || !o.photo) throw e;
        delete o.photo;
        return fn();
    }
}
function newRec(ctx, contact, remote, role) {
    const rec = new Record(K().findCol(K().SOURCES));
    rec.set("family", ctx.familyId); rec.set("contact", contact.id); rec.set("owner", ctx.owner); rec.set("kind", ctx.kind); rec.set("remote", remote); rec.set("role", role);
    return rec;
}
// A new card for a contact. place: { book, group, category }
function createCard(ctx, contact, role, place) {
    const c = K(), dial = c.dialOf(ctx.familyId), t = stateOf(contact), photo = pictureOf(contact);
    const d = { uid: contact.getString("uid"), data: t, display: t.display, photo: photo || undefined, names: ctx.names, book: place.book, group: place.group, category: place.category };
    const x = plainer(d, () => ctx.acc.create(d));
    if (x.existed) return joinCard(ctx, contact, x.remote, role);
    relabel(x.data, ctx.names);
    const rec = newRec(ctx, contact, x.remote, role);
    rec.set("remote_uid", x.uid); rec.set("etag", x.etag);
    if (role === c.MAIN) becomeMain(ctx, contact, rec, x, t); else $app.save(rec);
    const now = stateOf(fresh(contact.id));
    putSync(rec, baseFor(now, cardState(x), null, [], dial, !!d.photo));
    $app.save(rec);
    return "ok";
}
// The card becomes the source of truth for the contact; want = the state shown so far
function becomeMain(ctx, contact, rec, x, want) {
    const c = K(), dial = c.dialOf(ctx.familyId);
    x.data.groups = (x.data.groups || []).filter(g => g !== ctx.group);
    rec.set("role", c.MAIN);
    c.fillSource(rec, x);
    $app.save(rec);
    const src = c.layersOf(contact);
    if (x.photoTag && contact.getString("photo_tag")) { contact.set("photo", ""); contact.set("photo_tag", ""); }
    c.saveContact(contact, prune(reach(c.json(contact, "data", {}), src, want, dial), src, dial), dial);
}
// A contact and an existing card are the same person
function joinCard(ctx, contact, remote, role) {
    const c = K(), dial = c.dialOf(ctx.familyId);
    const x = ctx.acc.get([remote])[0];
    if (!x) return "gone";
    relabel(x.data, ctx.names);
    const own = c.sourceRecs("contact = {:c} && owner = {:o} && kind = {:k}", { c: contact.id, o: ctx.owner, k: ctx.kind });
    let rec = own.find(s => s.getString("remote") === remote) || null;
    const t = stateOf(contact);
    if (!rec) rec = newRec(ctx, contact, remote, role);
    if (role === c.MAIN) {
        own.filter(s => s.id !== rec.id && s.getString("role") === c.LINK).forEach(s => $app.delete(s));
        putSync(rec, null);
        const tag = contact.getString("photo_tag"), pic = contact.getString("photo");
        becomeMain(ctx, contact, rec, x, union(t, c.cleanState(x.data), dial));
        // a picture chosen in pinn. does not get lost, it simply stays the shown one
        if (tag) { const f2 = fresh(contact.id); f2.set("photo", pic); f2.set("photo_tag", tag); $app.save(f2); }
    } else { rec.set("remote_uid", x.uid); putSync(rec, null); $app.save(rec); }
    return writeCard(ctx, contact.id, rec);
}

// ---------------------------------------------------------------------------------------------
// Finding a person in an account
// ---------------------------------------------------------------------------------------------
// -> match(contact, state) = { remote, name, why } | null. The same signs as for possible doubles
function finder(items, dial) {
    const c = K(), by = {};
    const put = (k, i) => { if (!by[k]) by[k] = i; };
    items.forEach(i => {
        if (i.uid) put("u:" + i.uid, i);
        const n = c.plain(i.name).split(" ").sort().join(" ");
        if (n.length > 2) put("n:" + n, i);
        (i.emails || []).forEach(x => put("e:" + c.key("emails", x, dial), i));
        (i.phones || []).forEach(x => { const k = c.key("phones", x, dial); if (k.length >= 7 && ["home", "work", "fax"].indexOf(x.label) < 0) put("p:" + k, i); });
    });
    return (uid, t) => {
        const hit = (k, why) => (by[k] ? { remote: by[k].remote, name: by[k].name, why: why } : null);
        let m = uid ? hit("u:" + uid, "uid") : null;
        (t.phones || []).forEach(x => { if (!m && ["home", "work", "fax"].indexOf(x.label) < 0) { const k = c.key("phones", x, dial); if (k.length >= 7) m = hit("p:" + k, "phone"); } });
        (t.emails || []).forEach(x => { if (!m) m = hit("e:" + c.key("emails", x, dial), "email"); });
        const n = c.plain(t.display).split(" ").sort().join(" ");
        return m || (n.length > 2 ? hit("n:" + n, "name") : null);
    };
}
function contactsOf(familyId) { return $app.findRecordsByFilter(K().CONTACTS, "family = {:f}", "created", 0, 0, { f: familyId }); }

// ---------------------------------------------------------------------------------------------
// A) Contacts of the book in the own account
// ---------------------------------------------------------------------------------------------
function outOf(f) {
    const w = f ? K().json(f, "out", {}) || {} : {};
    return { on: w.on === true, all: w.all === true, groups: strs(w.groups), picks: strs(w.picks), off: strs(w.off), names: w.names || {}, join: w.join || {}, state: w.state || {} };
}
function writes(f) { return outOf(f).on; }
function setOut(f, w) { f.set("out", w); $app.save(f); }
function chosen(w, rec, groups) {
    const ids = [rec.id].concat(K().json(rec, "aliases", []));
    if (ids.some(id => w.off.indexOf(id) >= 0)) return false;
    return w.all || ids.some(id => w.picks.indexOf(id) >= 0) || (groups || []).some(g => w.groups.indexOf(g) >= 0);
}
// Everybody whose account pinn. writes into: .targets(contact, its sources, its groups) -> [{ owner, kind, f, w }]
function writers(familyId) {
    let list = [];
    try { list = $app.findRecordsByFilter(K().FEEDS, "family = {:f}", "", 0, 0, { f: familyId }); } catch (e) { list = []; }
    const ok = {};
    const act = list.map(f => ({ f: f, w: outOf(f), owner: f.getString("owner"), kind: f.getString("kind") })).filter(x => {
        if (!x.w.on) return false;
        if (ok[x.owner] === undefined) ok[x.owner] = adultUser(familyId, x.owner);
        return ok[x.owner] && !isBook(familyId, x.owner, x.kind);
    });
    return {
        list: act,
        targets: (rec, recs, groups) => act.filter(x => chosen(x.w, rec, groups) && !recs.some(s => s.getString("owner") === x.owner && s.getString("kind") === x.kind && s.getBool("gone") && (K().json(s, "sync", null) || {}).missing)),
    };
}
function recFor(recs, x) { const l = recs.filter(s => s.getString("owner") === x.owner && s.getString("kind") === x.kind && s.getString("role") !== K().MAIN); return l.find(s => !s.getBool("gone")) || l.find(s => s.getString("role") === K().LINK) || null; }
function due(rec, t, familyId) { const s = K().json(rec, "sync", null); return !s || !s.f || s.f !== h(print(t, dialFor(rec, familyId))); }
// Number of cards that still have to hear of the current state of a contact
function waiting(rec) {
    const c = K(), familyId = rec.getString("family"), recs = c.sourceRecs("contact = {:c}", { c: rec.id }), t = stateOf(rec);
    let n = writers(familyId).targets(rec, recs, t.groups).filter(x => { const r = recFor(recs, x); return !r || due(r, t, familyId); }).length;
    if (isAccountBook(familyId)) { const m = recs.find(s => s.getString("role") === c.MAIN); if (!m || due(m, t, familyId)) n++; }
    return n;
}
// "Only in pinn.": the change counts as known to every account, so it is not written later either
function keepInside(rec, before) {
    if (!before) return;
    const c = K(), after = stateOf(rec);
    c.sourceRecs("contact = {:c}", { c: rec.id }).forEach(s => {
        const base = c.json(s, "sync", null);
        if (!base || !base.t || s.getString("role") === c.MAIN) return;
        const a = print(before, base.d), b = print(after, base.d);
        FIELDS.forEach(f => { if (a[f] !== b[f] && base.t[f] !== undefined) base.t[f] = b[f]; });
        ENTRIES.forEach(k => {
            const l = base.t.l[k] || (base.t.l[k] = {});
            Object.keys(a.l[k]).forEach(id => { if (!b.l[k][id]) delete l[id]; });
            Object.keys(b.l[k]).forEach(id => { if (a.l[k][id] !== b.l[k][id]) l[id] = b.l[k][id]; });
        });
        base.f = h(b);
        s.set("sync", base);
        $app.save(s);
    });
}
function placeIn(o) { return { book: o.books.length ? o.books[0].id : "", group: "", category: "" }; }
// One run for an account; at most budget cards. -> { left, added, changed, pending, clashes }
function runOut(f, budget) {
    const c = K(), familyId = f.getString("family"), owner = f.getString("owner"), kind = f.getString("kind"), dial = c.dialOf(familyId);
    let w = outOf(f);
    if (!w.on || !adultUser(familyId, owner)) return { left: 0, added: 0, changed: 0, pending: 0, clashes: 0 };
    return locked("out:" + owner + ":" + kind, () => {
        const res = { left: 0, added: 0, changed: 0, pending: 0, clashes: 0 }, pending = [];
        let err = null, count = 0;
        try {
            const o = S().open(owner, kind), ctx = { familyId: familyId, owner: owner, kind: kind, names: w.names, acc: o.acc }, at = {};
            o.items.forEach(i => { at[i.remote] = i; });
            const mine = {}, taken = {};
            c.sourceRecs("owner = {:o} && kind = {:k} && role != 'main'", { o: owner, k: kind }).forEach(s => { const id = s.getString("contact"); (mine[id] = mine[id] || []).push(s); taken[s.getString("remote")] = true; });
            const find = finder(o.items.filter(i => !taken[i.remote]), dial), used = {};
            const spend = () => { if (budget <= 0) { res.left++; return false; } budget--; return true; };
            contactsOf(familyId).forEach(rec => {
                const t = stateOf(rec), recs = mine[rec.id] || [], s = recFor(recs, { owner: owner, kind: kind });
                if (!chosen(w, rec, t.groups)) {
                    // no longer chosen: the card stays, pinn. only forgets it
                    recs.forEach(x => { if (x.getString("role") === c.LINK) $app.delete(x); else if (x.getString("sync") && x.getString("sync") !== "null") { putSync(x, null); $app.save(x); } });
                    return;
                }
                count++;
                try {
                    if (s) {
                        if (!at[s.getString("remote")] && (c.json(s, "sync", null) || {}).missing) return;
                        if (at[s.getString("remote")] && at[s.getString("remote")].etag === s.getString("etag") && !due(s, t, familyId)) return;
                        if (spend() && writeCard(ctx, rec.id, s) === "ok") res.changed++;
                        return;
                    }
                    const j = w.join[rec.id], m = j === "new" ? null : j ? (at[j] && !taken[j] ? { remote: j, why: "uid" } : null) : find(rec.getString("uid"), t);
                    if (m && m.why !== "uid") { pending.push(rec.id); return; }
                    if (!spend()) return;
                    if (m && !used[m.remote]) { used[m.remote] = true; if (joinCard(ctx, rec, m.remote, c.LINK) === "ok") res.changed++; } else { createCard(ctx, rec, c.LINK, placeIn(o)); res.added++; }
                } catch (e) { if (stops(e)) throw e; err = err || e; }
            });
        } catch (e) { err = e; }
        const now = c.feedRec(owner, kind); // choice may have been changed meanwhile
        if (now) {
            w = outOf(now);
            w.state = { at: err ? w.state.at || "" : new Date().toISOString(), count: err ? w.state.count || count : count, left: res.left, pending: pending, error: err ? String(err.message || err).slice(0, 500) : "", code: err ? err.code || "error" : "" };
            setOut(now, w);
        }
        res.pending = pending.length;
        res.clashes = c.sourceRecs("owner = {:o} && kind = {:k} && clash = true", { o: owner, k: kind }).length;
        if (err) throw err;
        return res;
    });
}
// Errors that concern the whole account; others only skip one card
function stops(e) { return ["missing", "changed", "write_failed"].indexOf(e.code) < 0; }
function locked(name, fn) {
    const c = K(), key = "pinnContactsLock:" + name, st = $app.store();
    if (Date.now() - (Number(st.get(key)) || 0) < LOCK_MS) throw c.fail("busy", 429);
    st.set(key, Date.now());
    try { return fn(); } finally { st.set(key, 0); }
}
function choiceFrom(body, familyId) {
    const known = {};
    contactsOf(familyId).forEach(r => { known[r.id] = true; });
    const join = {};
    Object.keys(body.join && typeof body.join === "object" ? body.join : {}).forEach(id => { if (known[id]) join[id] = String(body.join[id]).slice(0, 600); });
    return { all: body.all === true, groups: strs(body.groups, 200), picks: strs(body.picks).filter(id => known[id]), off: strs(body.off).filter(id => known[id]), join: join };
}
// Preview: nothing is written. body: { kind, all, groups, picks, off } or { kind, pending: true } for the open questions of a running one
function writePlan(e, body) {
    const c = K(), p = adult(e), kind = c.kindOk(body.kind);
    if (isBook(p.familyId, p.id, kind)) throw c.fail("is_book", 400);
    const o = S().open(p.id, kind), dial = c.dialOf(p.familyId), taken = {}, linked = {}, f = c.feedRec(p.id, kind);
    if (!o.acc.canWrite()) throw c.fail("google_write", 400);
    const w = body.pending === true ? outOf(f) : choiceFrom(body, p.familyId);
    c.sourceRecs("owner = {:o} && kind = {:k} && role != 'main'", { o: p.id, k: kind }).forEach(s => { taken[s.getString("remote")] = true; linked[s.getString("contact")] = true; });
    const find = finder(o.items.filter(i => !taken[i.remote]), dial), res = { total: 0, linked: 0, fresh: 0, matches: [] };
    contactsOf(p.familyId).forEach(rec => {
        const t = stateOf(rec);
        if (!chosen(w, rec, t.groups)) return;
        res.total++;
        if (linked[rec.id]) { res.linked++; return; }
        const m = w.join[rec.id] ? { why: "uid" } : find(rec.getString("uid"), t);
        if (!m) res.fresh++; else if (m.why === "uid") res.linked++; else res.matches.push({ id: rec.id, name: t.display, remote: m.remote, match: m.name, why: m.why });
    });
    return res;
}
// body: { kind, confirm: true, all, groups, picks, off, join, names }
function writeOn(e, body) {
    const c = K(), p = adult(e), kind = c.kindOk(body.kind);
    if (body.confirm !== true) throw c.fail("confirm", 400);
    if (isBook(p.familyId, p.id, kind)) throw c.fail("is_book", 400);
    if (!S().access(p.id, kind).canWrite()) throw c.fail("google_write", 400);
    let f = c.feedRec(p.id, kind);
    const old = outOf(f), w = choiceFrom(body, p.familyId);
    if (!w.all && !w.groups.length && !w.picks.length) return writeOff(e, body);
    if (!f) { f = new Record(c.findCol(c.FEEDS)); f.set("family", p.familyId); f.set("owner", p.id); f.set("kind", kind); f.set("choice", {}); f.set("state", {}); }
    setOut(f, Object.assign(w, { on: true, names: cleanNames(body.names), join: Object.assign({}, old.join, w.join), state: old.state }));
    // chosen again: a card deleted on the phone once may be created anew
    c.sourceRecs("owner = {:o} && kind = {:k} && role = 'link' && gone = true", { o: p.id, k: kind }).forEach(s => $app.delete(s));
    return runOut(c.feedRec(p.id, kind), BUDGET);
}
function writeJoin(e, body) {
    const c = K(), p = adult(e), kind = c.kindOk(body.kind), f = c.feedRec(p.id, kind), w = outOf(f);
    if (!w.on) throw c.fail("no_feed", 400);
    const j = choiceFrom(body, p.familyId).join;
    Object.keys(j).forEach(id => { if (j[id] === "skip") { if (w.off.indexOf(id) < 0) w.off.push(id); } else w.join[id] = j[id]; });
    setOut(f, w);
    return runOut(f, BUDGET);
}
function writeRun(e, body) { const c = K(), p = adult(e), f = c.feedRec(p.id, c.kindOk(body.kind)); if (!writes(f)) throw c.fail("no_feed", 400); return runOut(f, BUDGET); }
// Nothing in the account is touched
function writeOff(e, body) {
    const c = K(), p = c.editor(e), kind = c.kindOk(body.kind), f = c.feedRec(p.id, kind);
    c.sourceRecs("owner = {:o} && kind = {:k} && role != 'main'", { o: p.id, k: kind }).forEach(s => { if (s.getString("role") === c.LINK) $app.delete(s); else { putSync(s, null); $app.save(s); } });
    if (f) { if (c.feeding(f)) setOut(f, {}); else $app.delete(f); }
    return { left: 0, added: 0, changed: 0, pending: 0, clashes: 0 };
}
function feedInfo(p, kind, f) {
    const w = outOf(f), s = w.state;
    return {
        book: isBook(p.familyId, p.id, kind),
        out: !w.on ? null : { all: w.all, groups: w.groups, picks: w.picks, off: w.off, count: Number(s.count) || 0, left: Number(s.left) || 0, pending: (s.pending || []).length, at: s.at || "", error: s.error || "", code: s.code || "",
            clashes: K().sourceRecs("owner = {:o} && kind = {:k} && clash = true && role != 'main'", { o: p.id, k: kind }).length },
    };
}

// ---------------------------------------------------------------------------------------------
// Contradictions
// ---------------------------------------------------------------------------------------------
function clashRecs(p) { return K().sourceRecs("family = {:f} && clash = true && (owner = {:o} || role = 'main')", { f: p.familyId, o: p.id }); }
function clashCount(p) { return clashRecs(p).length; }
function clashes(e) {
    const c = K(), p = c.editor(e);
    return { list: clashRecs(p).map(s => { const r = fresh(s.getString("contact")); return { source: s.id, id: s.getString("contact"), name: r ? r.getString("name") : "", kind: s.getString("kind"), book: s.getString("role") === c.MAIN, items: (c.json(s, "sync", {}) || {}).c || [] }; }) };
}
// body: { source, take: { field: "book" | "account" | "keep" } } – keep: both stay as they are
function settle(e, body) {
    const c = K(), p = c.editor(e), s = clashRecs(p).find(x => x.id === String(body.source || ""));
    if (!s) throw c.fail("gone", 404);
    const main = s.getString("role") === c.MAIN, familyId = p.familyId, owner = s.getString("owner"), kind = s.getString("kind"), dial = dialFor(s, familyId);
    if (!main && !p.adult) throw c.fail("adults_only", 403);
    const contact = fresh(s.getString("contact")), acc = S().access(owner, kind), x = acc.get([s.getString("remote")])[0];
    if (!contact || !x) throw c.fail("gone", 404);
    const names = main ? (c.settings(familyId).account || {}).names || {} : wordsOf(c.feedRec(owner, kind));
    relabel(x.data, names);
    const r = cardState(x), t = stateOf(contact), base = c.json(s, "sync", {}), fr = print(r, dial), want = c.cleanState(t), take = body.take || {};
    base.t = base.t || { l: {} }; base.a = base.a || { l: {} };
    let own = c.json(contact, "data", {});
    (base.c || []).forEach(q => {
        const f = q.f, v = main && take[f] === "keep" ? "book" : take[f];
        if (["book", "account", "keep"].indexOf(v) < 0) return;
        if (v === "account") want[f] = f === "name" ? clone(r.name) : r[f];
        // as if the card had been known like this and the book had changed since: gets written by writeCard
        base.a[f] = fr[f];
        base.t[f] = v === "book" ? fr[f] : v === "keep" ? print(t, dial)[f] : fr[f];
    });
    own = reach(own, c.layersOf(contact), want, dial);
    c.saveContact(contact, own, dial);
    s.set("sync", base);
    $app.save(s);
    writeCard({ familyId: familyId, owner: owner, kind: kind, names: names, acc: acc }, contact.id, s);
    return { id: contact.id, out: waiting(fresh(contact.id)) };
}

// Right after saving in the app: hand one contact over to every account that wants it. -> { failed: [{ kind, who, code }] }
function push(e, body) {
    const c = K(), p = c.editor(e), rec = c.contactRec(p.familyId, body.id), failed = [], familyId = p.familyId;
    const recs = c.sourceRecs("contact = {:c}", { c: rec.id });
    const attempt = (owner, kind, fn) => { try { fn(); } catch (err) { if (err.code !== "busy") failed.push({ kind: kind, mine: owner === p.id, code: err.code || "error" }); } };
    if (isAccountBook(familyId)) {
        const a = c.settings(familyId).account, m = recs.find(s => s.getString("role") === c.MAIN);
        attempt(a.owner, a.kind, () => {
            if (!adultUser(familyId, a.owner)) throw c.fail("book_lost", 400);
            if (m && !(a.drop || []).length) { if (due(m, stateOf(rec), familyId)) locked("card:" + rec.id, () => writeCard({ familyId: familyId, owner: a.owner, kind: a.kind, names: a.names || {}, acc: S().access(a.owner, a.kind) }, rec.id, m)); } else runBook(familyId, BUDGET);
        });
    }
    const t = stateOf(fresh(rec.id) || rec);
    writers(familyId).targets(rec, recs, t.groups).forEach(x => attempt(x.owner, x.kind, () => {
        const s = recFor(recs, x);
        if (!s) runOut(x.f, BUDGET); else if (due(s, t, familyId)) locked("card:" + s.id, () => writeCard({ familyId: familyId, owner: x.owner, kind: x.kind, names: x.w.names, acc: S().access(x.owner, x.kind) }, rec.id, s));
    }));
    return { failed: failed };
}

// ---------------------------------------------------------------------------------------------
// B) An account as the book of the family
// ---------------------------------------------------------------------------------------------
function accountOf(familyId) { const s = K().settings(familyId); return s.mode === "account" && s.account ? s.account : null; }
function isAccountBook(familyId) { return !!accountOf(familyId); }
function isBook(familyId, userId, kind) { const a = accountOf(familyId); return !!a && a.owner === userId && a.kind === kind; }
function saveAccount(familyId, change) { const a = accountOf(familyId); if (a) K().saveSettings(familyId, { account: Object.assign(a, change) }); }
function bookInfo(familyId, userId, names) {
    const a = accountOf(familyId);
    if (!a) return null;
    const s = a.state || {};
    let on = false;
    try { on = adultUser(familyId, a.owner) && require(`${__hooks}/pinn-calendar-accounts.js`).isConnected(a.owner, a.kind); } catch (e) { on = false; }
    return { kind: a.kind, who: names[a.owner] || "", mine: a.owner === userId, type: a.type, name: a.name || "", lost: !on, at: s.at || "", error: on ? s.error || "" : "", code: s.code || "", gone: Number(s.gone) || 0, left: Number(s.left) || 0, pending: a.owner === userId ? (s.pending || []).length : 0 };
}
function inScope(a, i) { return a.type === "all" || (a.type === "book" ? i.book === a.id : i.groups.indexOf(a.id) >= 0); }
function placeOf(a, o) {
    if (a.type === "book") return { book: a.id };
    if (a.type === "all" || a.kind === "google") return Object.assign(placeIn(o), { group: a.type === "group" ? a.id : "" });
    if (a.id.slice(0, 2) === "c:") return Object.assign(placeIn(o), { category: a.id.slice(2) });
    const g = o.groups.find(x => x.id === a.id);
    return { book: g.book, group: g.remote };
}
// Puts an existing card of the account into the group of the book
function enter(a, o, acc, item) {
    const pl = placeOf(a, o);
    if (pl.group) acc.join(pl.group, item.uid, item.remote);
    else if (pl.category) { const x = acc.get([item.remote])[0]; if (x) acc.write(x, { groups: [pl.category] }, () => "", a.names || {}); }
}
function runBook(familyId, budget, force) {
    const c = K();
    return locked("book:" + familyId, () => {
        const a = accountOf(familyId), res = { left: 0, added: 0, changed: 0, pending: 0, clashes: 0 };
        if (!a) return res;
        const pending = [];
        let err = null, goneN = 0;
        try {
            if (!adultUser(familyId, a.owner)) throw c.fail("book_lost", 400);
            const o = S().open(a.owner, a.kind), dial = c.dialOf(familyId), acc = o.acc;
            if (a.type === "group" && !o.groups.some(g => g.id === a.id)) throw c.fail("scope_gone", 400);
            if (a.type === "book" && !o.books.some(b => b.id === a.id)) throw c.fail("scope_gone", 400);
            const ctx = { familyId: familyId, owner: a.owner, kind: a.kind, names: a.names || {}, acc: acc, group: a.type === "group" ? a.name : "" };
            const spend = () => { if (budget <= 0) { res.left++; return false; } budget--; return true; };
            // second cards of merged people
            const held = {};
            (a.drop || []).slice().forEach(remote => {
                held[remote] = true;
                acc.remove(remote);
                saveAccount(familyId, { drop: (accountOf(familyId).drop || []).filter(x => x !== remote) });
            });
            const at = {}, mains = {}, mainOf = {}, others = {};
            o.items.forEach(i => { if (!held[i.remote]) at[i.remote] = i; });
            c.sourceRecs("family = {:f} && role = 'main'", { f: familyId }).forEach(s => { mains[s.getString("remote")] = s; mainOf[s.getString("contact")] = s; });
            c.sourceRecs("owner = {:o} && kind = {:k} && role != 'main'", { o: a.owner, k: a.kind }).forEach(s => { const id = s.getString("contact"); if (at[s.getString("remote")] && !others[id]) others[id] = s.getString("remote"); });
            // deleted (or taken out of the group) in the account: gone here as well. Suddenly more than half of them: rather ask
            const gone = Object.keys(mains).filter(r => !at[r] || !inScope(a, at[r]));
            if (gone.length > 5 && gone.length > Object.keys(mains).length / 2 && !force) { goneN = gone.length; throw c.fail("many_gone", 400, { n: goneN }); }
            gone.forEach(r => { const rec = fresh(mains[r].getString("contact")); if (rec) c.forget(rec, c.sourceRecs("contact = {:c}", { c: rec.id })); delete mainOf[mains[r].getString("contact")]; delete mains[r]; });
            // people of pinn. without a card
            const free = Object.keys(at).filter(r => !mains[r]).map(r => at[r]);
            const near = finder(free.filter(i => inScope(a, i)), dial), far = a.type === "book" ? () => null : finder(free.filter(i => !inScope(a, i)), dial);
            const place = placeOf(a, o), join = a.join || {};
            contactsOf(familyId).forEach(rec => {
                if (mainOf[rec.id]) return;
                const t = stateOf(rec), j = join[rec.id];
                let m = j === "new" ? null : j && at[j] ? { remote: j, why: "uid" } : others[rec.id] ? { remote: others[rec.id], why: "uid" } : near(rec.getString("uid"), t) || far(rec.getString("uid"), t);
                if (m && a.type === "book" && at[m.remote].book !== a.id) m = null; // another address book: gets a card of its own here
                if (m && mains[m.remote]) m = null;
                if (m && m.why !== "uid") { pending.push(rec.id); held[m.remote] = true; return; }
                if (m) held[m.remote] = true;
                if (!spend()) return;
                try {
                    if (m) { if (!inScope(a, at[m.remote])) enter(a, o, acc, at[m.remote]); joinCard(ctx, rec, m.remote, c.MAIN); mains[m.remote] = true; res.changed++; } else { createCard(ctx, rec, c.MAIN, place); res.added++; }
                } catch (e) { if (stops(e)) throw e; err = err || e; }
            });
            // people of the account that are new to pinn.
            const fresh2 = free.filter(i => inScope(a, i) && !held[i.remote] && mains[i.remote] !== true);
            c.full(familyId, fresh2.length);
            const now = fresh2.slice(0, 200);
            res.left += fresh2.length - now.length;
            if (now.length) o.fetch(now.map(i => i.remote)).forEach(x => { importCard(ctx, x, dial); res.added++; });
            // changed on either side
            const reload = [];
            Object.keys(mains).forEach(r => {
                const s = mains[r];
                if (s === true) return;
                const rec = fresh(s.getString("contact")), sy = c.json(s, "sync", {}) || {};
                if (!rec) return;
                const waits = due(s, stateOf(rec), familyId), groups = at[r].groups.map(id => (o.groups.find(g => g.id === id) || {}).name).filter(n => n && n !== ctx.group).sort().join("|");
                const moved = at[r].etag !== s.getString("etag") || groups !== (c.json(s, "data", {}).groups || []).slice().sort().join("|");
                if (moved && !waits && !(sy.c || []).length) { reload.push(s); return; }
                if (!waits && !moved) return;
                if (!spend()) return;
                try { if (writeCard(ctx, rec.id, s) === "ok") res.changed++; } catch (e) { if (stops(e)) throw e; err = err || e; }
            });
            const byRemote = {};
            reload.forEach(s => { byRemote[s.getString("remote")] = s; });
            if (reload.length) o.fetch(Object.keys(byRemote)).forEach(x => {
                const s = byRemote[x.remote], rec = s && fresh(s.getString("contact"));
                if (!rec) return;
                relabel(x.data, ctx.names);
                x.data.groups = (x.data.groups || []).filter(g => g !== ctx.group);
                c.fillSource(s, x);
                $app.save(s);
                c.saveContact(rec, c.json(rec, "data", {}), dial);
                putSync(s, baseFor(stateOf(rec), cardState(x), null, [], dialFor(s, familyId), (c.json(s, "sync", {}) || {}).ph));
                $app.save(s);
                res.changed++;
            });
        } catch (e) { err = e; }
        const was = (accountOf(familyId) || {}).state || {};
        saveAccount(familyId, { state: { at: err ? was.at || "" : new Date().toISOString(), left: res.left, pending: err && !pending.length ? was.pending || [] : pending, gone: goneN, error: err ? String(err.message || err).slice(0, 500) : "", code: err ? err.code || "error" : "" } });
        res.pending = pending.length;
        res.clashes = c.sourceRecs("family = {:f} && clash = true && role = 'main'", { f: familyId }).length;
        if (err) throw err;
        return res;
    });
}
function importCard(ctx, x, dial) {
    const c = K(), rec = new Record(c.findCol(c.CONTACTS));
    relabel(x.data, ctx.names);
    x.data.groups = (x.data.groups || []).filter(g => g !== ctx.group);
    rec.set("family", ctx.familyId); rec.set("uid", x.uid || "pinn-" + $security.randomString(24)); rec.set("author", ctx.owner); rec.set("data", {});
    $app.save(rec);
    const s = newRec(ctx, rec, x.remote, c.MAIN);
    c.fillSource(s, x);
    $app.save(s);
    c.saveContact(rec, {}, dial);
    putSync(s, baseFor(stateOf(rec), cardState(x), null, [], dial, false));
    $app.save(s);
}
// Change of somebody who feeds the book (was -> now) taken over like an edit in pinn. A value the family changed itself is not replaced
function handOver(contact, own, was, now, dial) {
    const c = K(), recs = c.sourceRecs("contact = {:c}", { c: contact.id }), main = recs.find(s => s.getString("role") === c.MAIN);
    if (!main) return own;
    const src = [c.json(main, "data", {})], st = c.cleanState(c.mergeLayers(own, src, dial)), want = clone(st), val = (d, f) => valueOf(d || {}, f);
    ["name"].concat(c.SINGLES).forEach(f => {
        const n = val(now, f);
        if (!n || n === val(was, f) || (val(st, f) && !(was && val(st, f) === val(was, f)))) return;
        want[f] = clone(now[f]);
    });
    ENTRIES.forEach(k => {
        const keys = (d) => { const o = {}; ((d || {})[k] || []).forEach(x => { o[c.key(k, x, dial)] = x; }); return o; };
        const b = keys(st), w = keys(was), n = keys(now);
        Object.keys(n).forEach(id => { if (!w[id] && !b[id]) { const x = clone(n[id]); delete x.pref; want[k].push(x); } });
        // removed at its source and never changed here
        Object.keys(w).forEach(id => { if (!n[id] && b[id] && c.same(w[id], b[id])) want[k] = want[k].filter(x => c.key(k, x, dial) !== id); });
    });
    return reach(own, src, want, dial);
}
// Two people of the book become one: the card of a stays, the one of b is deleted in the account (the app says so before)
function mergeMain(p, a, b, take) {
    const c = K(), dial = c.dialOf(p.familyId), ownA = c.json(a, "data", {}), ownB = c.json(b, "data", {}), mA = stateOf(a), mB = stateOf(b);
    const want = union(mA, mB, dial);
    ["name"].concat(c.SINGLES).forEach(k => { if (take[k] === "other" && (k === "name" ? nameText(mB.name) : mB[k])) want[k] = clone(mB[k]); });
    const mainOf = (r) => c.sourceRecs("contact = {:c} && role = 'main'", { c: r.id })[0] || null, ma = mainOf(a), mb = mainOf(b), pic = a.getString("photo_tag") || mA.photo ? null : pictureOf(b);
    let after = () => {};
    $app.runInTransaction((tx) => {
        if (ma && mb) tx.delete(mb);
        after = c.moveSources(tx, a, b);
        if (pic) { a.set("photo", pic); a.set("photo_tag", S().sha(pic)); }
        if (!a.getString("member")) a.set("member", b.getString("member"));
        a.set("aliases", c.json(a, "aliases", []).concat([b.id], c.json(b, "aliases", [])).slice(0, 200));
        a.set("apart", c.json(a, "apart", []).concat(c.json(b, "apart", [])).filter(x => x !== a.id && x !== b.id).slice(0, 200));
        tx.save(a);
        tx.delete(b);
    });
    after();
    if (ma && mb) saveAccount(p.familyId, { drop: (accountOf(p.familyId).drop || []).concat([mb.getString("remote")]) });
    const own = reach(ownA, c.layersOf(a), want, dial), al = (ownA.allergies || []).concat((ownB.allergies || []).filter(x => (ownA.allergies || []).indexOf(x) < 0));
    if (al.length) own.allergies = al;
    if (ownB.fav) own.fav = true;
    c.saveContact(a, own, dial);
    return { id: a.id, out: waiting(a) || 1 };
}
function removeCard(familyId, main) {
    const c = K(), a = accountOf(familyId);
    if (!a || !adultUser(familyId, a.owner)) throw c.fail("book_lost", 400);
    try { S().access(a.owner, a.kind).remove(main.getString("remote")); } catch (e) { if (e.code === "none") throw c.fail("book_lost", 400); throw e; }
}
function scopeOk(o, s) {
    s = s || {};
    if (s.type === "all") return { type: "all", id: "", name: "" };
    if (s.type === "book") { const b = o.books.find(x => x.id === s.id); if (b) return { type: "book", id: b.id, name: b.name }; }
    if (s.type === "group") { const g = o.groups.find(x => x.id === s.id); if (g) return { type: "group", id: g.id, name: g.name }; }
    return null;
}
function groupName(v) { return String(v || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 60); }
function owner(e) { const p = adult(e); if (!p.admin) throw K().fail("admins_only", 403); return p; }
// Address books and groups of the own account to choose from
function bookScopes(e, body) {
    const c = K(), p = owner(e), kind = c.kindOk(body.kind), o = S().open(p.id, kind);
    if (!o.acc.canWrite()) throw c.fail("google_write", 400);
    return { total: o.items.length, books: o.books, groups: o.groups.map(g => ({ id: g.id, name: g.name, count: g.count })) };
}
// Preview of the change. body: { kind, scope: { type, id } | { type: "group", create: name } } or { pending: true }
function bookPlan(e, body) {
    const c = K(), p = owner(e), run = body.pending === true ? accountOf(p.familyId) : null, kind = run ? run.kind : c.kindOk(body.kind);
    if (run && run.owner !== p.id) throw c.fail("not_allowed", 403);
    const o = S().open(p.id, kind), dial = c.dialOf(p.familyId), create = !run && body.scope ? groupName(body.scope.create) : "";
    // a group of this name that exists already is used (bookOn) – the preview has to count the people in it
    const there = create && o.groups.find(g => g.name === create), a = run || (there ? { type: "group", id: there.id } : create ? { type: "group", id: "\n" } : scopeOk(o, body.scope));
    if (!a) throw c.fail("scope_gone", 400);
    const inside = o.items.filter(i => inScope(a, i)), mine = {}, mains = {}, mainOf = {}, at = {}, res = { inside: inside.length, visible: 0, fresh: 0, same: 0, matches: [] };
    o.items.forEach(i => { at[i.remote] = i; });
    c.sourceRecs("owner = {:o} && kind = {:k}", { o: p.id, k: kind }).forEach(s => { if (run && s.getString("role") === c.MAIN) { mains[s.getString("remote")] = true; mainOf[s.getString("contact")] = true; } else if (at[s.getString("remote")]) mine[s.getString("contact")] = s.getString("remote"); });
    const usable = o.items.filter(i => !mains[i.remote] && (a.type !== "book" || i.book === a.id)), find = finder(usable, dial), used = {};
    contactsOf(p.familyId).forEach(rec => {
        if (mainOf[rec.id]) return;
        const t = stateOf(rec), m = mine[rec.id] && (a.type !== "book" || at[mine[rec.id]].book === a.id) ? { remote: mine[rec.id], why: "uid" } : find(rec.getString("uid"), t);
        if (!m) { res.fresh++; return; }
        used[m.remote] = true;
        if (m.why === "uid") res.same++; else res.matches.push({ id: rec.id, name: t.display, remote: m.remote, match: m.name, why: m.why });
    });
    res.visible = inside.filter(i => !used[i.remote] && !mains[i.remote]).length;
    return res;
}
// body: { kind, scope, confirm: true, join, names }
function bookOn(e, body) {
    const c = K(), p = owner(e), kind = c.kindOk(body.kind);
    if (body.confirm !== true) throw c.fail("confirm", 400);
    if (isAccountBook(p.familyId)) throw c.fail("book_already", 400);
    const o = S().open(p.id, kind);
    if (!o.acc.canWrite()) throw c.fail("google_write", 400);
    let a = scopeOk(o, body.scope);
    const name = groupName((body.scope || {}).create);
    if (!a && name) {
        const g = o.groups.find(x => x.name === name);
        a = { type: "group", id: g ? g.id : o.acc.newGroup(name, o.books.length ? o.books[0].id : ""), name: name };
    }
    if (!a) throw c.fail("scope_gone", 400);
    const f = c.feedRec(p.id, kind);
    if (f) $app.delete(f); // the account no longer feeds the book, it is the book
    c.saveSettings(p.familyId, { mode: "account", account: Object.assign(a, { owner: p.id, kind: kind, names: cleanNames(body.names), join: choiceFrom(body, p.familyId).join, drop: [], state: {} }) });
    return runBook(p.familyId, BUDGET);
}
function bookJoin(e, body) {
    const c = K(), p = owner(e), a = accountOf(p.familyId);
    if (!a || a.owner !== p.id) throw c.fail("not_allowed", 403);
    saveAccount(p.familyId, { join: Object.assign({}, a.join, choiceFrom(body, p.familyId).join) });
    return runBook(p.familyId, BUDGET);
}
// force only for admins: they have seen how many people are gone in the account
function bookRun(e, body) { const c = K(), p = c.editor(e); if (!isAccountBook(p.familyId)) throw c.fail("no_feed", 400); return runBook(p.familyId, BUDGET, body.force === true && p.admin); }
// Back to the book of pinn.: everything shown now stays, nothing in the account is touched – works without the account as well
function bookOff(e, body) {
    const c = K(), p = c.admin(e), dial = c.dialOf(p.familyId);
    if (body.confirm !== true) throw c.fail("confirm", 400);
    if (!isAccountBook(p.familyId)) return {};
    $app.runInTransaction((tx) => {
        c.sourceRecs("family = {:f} && role = 'main'", { f: p.familyId }).forEach(s => {
            const rec = fresh(s.getString("contact"));
            if (!rec) return;
            const st = stateOf(rec), all = c.sourceRecs("contact = {:c}", { c: rec.id }).filter(x => x.getString("role") !== c.LINK).map(x => c.json(x, "data", {}));
            rec.set("data", reach(c.json(rec, "data", {}), all, st, dial));
            tx.save(rec);
            s.set("role", ""); s.set("gone", true);
            putSync(s, null);
            tx.save(s);
        });
    });
    c.saveSettings(p.familyId, { mode: "pinn", account: null });
    return {};
}

// ---------------------------------------------------------------------------------------------
// Schedule
// ---------------------------------------------------------------------------------------------
function rounds(fn) { for (let i = 0; i < 200; i++) if (!fn().left) return; }
function runBooks() {
    let list = [];
    try { list = $app.findRecordsByFilter("contact_settings", "id != ''", "", 0, 0); } catch (e) { return; }
    list.map(r => r.getString("family")).filter(isAccountBook).forEach(f => {
        try { rounds(() => runBook(f, BUDGET)); } catch (e) { if (["none", "book_lost"].indexOf(e.code) < 0) log("book in an account: " + e.message, f, (accountOf(f) || {}).owner); }
    });
}
function runAll() {
    runBooks(); // what the feeds have brought meanwhile
    let list = [];
    try { list = $app.findRecordsByFilter(K().FEEDS, "id != ''", "", 0, 0); } catch (e) { return; }
    list.filter(writes).forEach(f => {
        try { rounds(() => runOut(K().feedRec(f.getString("owner"), f.getString("kind")), BUDGET)); } catch (e) { if (e.code !== "none") log("writing (" + f.getString("kind") + "): " + e.message, f.getString("family"), f.getString("owner")); }
    });
}

const ACTIONS = {
    push, clashes, settle, "write-plan": writePlan, "write-on": writeOn, "write-join": writeJoin, "write-run": writeRun, "write-off": writeOff,
    "book-scopes": bookScopes, "book-plan": bookPlan, "book-on": bookOn, "book-join": bookJoin, "book-run": bookRun, "book-off": bookOff,
};

module.exports = {
    ACTIONS, under18, stateOf, writers, writes, waiting, keepInside, feedInfo, clashCount, relabel, wordsOf, handOver, mergeMain, removeCard, isAccountBook, isBook, bookInfo, runBooks, runAll,
    _test: { decide, print, baseFor },
};
