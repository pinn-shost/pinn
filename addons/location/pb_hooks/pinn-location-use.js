// pb_hooks/pinn-location-use.js
// Not a *.pb.js -> only included via require() (pinn-location.js, pinn-location-routes.js; add-on "location", since add-on 2.1.0).
//
// May another add-on use the location of a person? (needs pinn. 2.8.0) Asked separately for every person and every add-on with the
// permission "location"; without an answer the add-on gets nothing.
//   - Adults decide for themselves. Nobody else can switch it on or off for them, admins included.
//   - Children (under 18 by the date of birth in the emergency pass; without a date: child lock or kids' page, never
//     the role - a son can be 20): the family admins set "off" (default), "on" or "self" = the child decides. An answer given as a child no longer
//     counts once the person is an adult - they are asked again.
//   - GPS trackers of a member without a profile (e.g. the dog): the family admins switch it on per device.
//   - Kind of the add-on (manifest "locationUse"): "personal" = only for the person themselves - gets the location also while the person
//     does not share it with the family. Everything else ("family") may show it to others and therefore only gets it while the family
//     sees it on the map as well.
//   - An answer belongs to the add-on as it was described: another author with the same ID, or an add-on that turns from "family"
//     into "personal", has to ask again (until then it keeps to the smaller right).
//
// Stored in the family record of the collection "locations": addonUse = [{ who: "m:<member ID>" | "d:<device ID>", addon, author,
//   personal, at, own: true | false (answer of the person), asChild, rule: "off" | "on" | "self" (set by an admin) }]

const MAX = 400;
const RULES = ["off", "on", "self"];
function loc() { return require(`${__hooks}/pinn-location.js`); }
function core() { return require(`${__hooks}/pinn-addons.js`); }
function fail(code, text) { const e = new Error(text); e.code = code; return e; }

// Switched-on add-ons with the permission "location": [{ id, name, icon, author, personal, network }] - null on a pinn. before 2.8.0
function addons() {
    const c = core();
    return typeof c.locationAddons === "function" ? c.locationAddons() : null;
}
function clean(list) {
    return (Array.isArray(list) ? list : []).filter(x => x && /^[md]:[A-Za-z0-9_-]{1,40}$/.test(String(x.who || "")) && /^[a-z][a-z0-9]{1,23}$/.test(String(x.addon || ""))).slice(-MAX);
}
function find(cfg, who, addon) { return (cfg.addonUse || []).find(x => x.who === who && x.addon === addon) || null; }

function ageOf(birth) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth || ""));
    if (!m) return null;
    const now = new Date();
    let a = now.getUTCFullYear() - Number(m[1]);
    if (now.getUTCMonth() + 1 < Number(m[2]) || (now.getUTCMonth() + 1 === Number(m[2]) && now.getUTCDate() < Number(m[3]))) a--;
    return a >= 0 && a < 130 ? a : null;
}
// Who decides for a member? kind(memberId) -> "adult" (the person), "child" (family admins), "none" (nobody signs in as this member)
function people(familyId) {
    let members = [], passes = {}, profiles = [];
    try {
        const d = require(`${__hooks}/pinn-areas.js`).readMany(familyId, ["members", "emergency"]);
        members = Array.isArray(d.members) ? d.members : [];
        passes = d.emergencyPasses || {};
    } catch (e) { /* nobody known: nothing is passed on */ }
    try { profiles = $app.findRecordsByFilter("profiles", "family = {:f}", "", 0, 0, { f: String(familyId) }); } catch (e) { profiles = []; }
    const passOf = (id) => (Array.isArray(passes) ? passes.find(p => p && (p.memberId === id || p.id === id)) : passes[id]) || {};
    return {
        kind: (memberId) => {
            const m = members.find(x => x && x.id === memberId);
            if (!m) return "none";
            const p = profiles.find(x => x.getString("member") === memberId);
            const role = p ? p.getString("role") : "";
            if (role === "admin") return "adult";
            if (role === "guest") return "none";
            const age = ageOf(passOf(memberId).birth);
            let child = false;
            if (age !== null) child = age < 18;
            else child = !!m.childLock || !!(m.kid && m.kid.enabled);
            return child ? "child" : p ? "adult" : "none";
        },
        userIds: (memberId) => profiles.filter(x => x.getString("member") === memberId && x.getString("role") !== "guest").map(x => x.id),
    };
}
// Whose answer counts for a device: { who, kind: "adult" | "child" | "tracker" } or null (nobody can agree)
function subject(g, folk) {
    const kind = folk.kind(g.memberId);
    if (kind !== "none") return { who: "m:" + g.memberId, kind: kind };
    return g.type === "tracker" ? { who: "d:" + g.id, kind: "tracker" } : null;
}
// "yes" | "no" | "open" (not answered yet)
function answer(entry, kind, info) {
    if (!entry || String(entry.author || "") !== String(info.author || "")) return kind === "adult" ? "open" : "no";
    if (kind === "tracker") return entry.rule === "on" ? "yes" : "no";
    if (kind === "child" && entry.rule !== "self") return entry.rule === "on" ? "yes" : "no";
    if (typeof entry.own !== "boolean" || (kind === "adult" && entry.asChild)) return "open";
    return entry.own ? "yes" : "no";
}
// May this add-on have the location of this device? { ok, unshared: also while the family does not see it }
function may(cfg, g, folk, info) {
    const s = info ? subject(g, folk) : null;
    if (!s) return { ok: false, unshared: false };
    const e = find(cfg, s.who, info.id);
    const ok = answer(e, s.kind, info) === "yes";
    return { ok: ok, unshared: ok && !!info.personal && !!e.personal && s.kind !== "tracker" };
}
function infoOf(id) { return (addons() || []).find(x => x.id === id) || null; }

// For the app (status of pinn-location.js): what I have to answer, and what an admin sets for children and trackers
function forStatus(familyId, cfg, me, admin) {
    const list = addons();
    if (!list || !list.length) return null;
    const folk = people(familyId);
    const out = { addons: list, mine: null, manage: [] };
    if (me && cfg.devices.some(g => g.memberId === me)) {
        const kind = folk.kind(me);
        if (kind !== "none") {
            out.mine = { child: kind === "child", items: list.map(a => {
                const e = find(cfg, "m:" + me, a.id);
                const v = answer(e, kind, a);
                const own = kind === "adult" || !!(e && e.rule === "self" && String(e.author || "") === String(a.author || ""));
                // agreed to an add-on that has since become "only for yourself": ask once more
                return { addon: a.id, answer: v, own: own, ask: own && (v === "open" || (v === "yes" && a.personal && !e.personal)) };
            }) };
        }
    }
    if (admin) {
        const seen = {};
        cfg.devices.forEach(g => {
            const s = subject(g, folk);
            if (!s || s.kind === "adult" || seen[s.who]) return;
            seen[s.who] = true;
            out.manage.push({ who: s.who, kind: s.kind, memberId: g.memberId, name: g.name, items: list.map(a => {
                const e = find(cfg, s.who, a.id);
                const rule = e && String(e.author || "") === String(a.author || "") && RULES.indexOf(e.rule) >= 0 ? e.rule : "off";
                // only that the child decides, and what applies now
                return { addon: a.id, rule: rule, on: answer(e, s.kind, a) === "yes" };
            }) });
        });
    }
    return out;
}

// body: { addon, allow } = my own answer · { addon, who, rule } = an admin for a child or a tracker
function set(e, body) {
    const users = require(`${__hooks}/pinn-users.js`);
    const familyId = users.familyOf(e);
    if (!familyId) throw fail("no_family", "No family.");
    const info = infoOf(String(body.addon || ""));
    if (!info) throw fail("no_addon", "This add-on does not use locations or is switched off.");
    const folk = people(familyId);
    const L = loc();
    let told = null;   // { who, was, now }
    const rule = body.rule !== undefined ? String(body.rule) : "";
    L.locked(familyId, () => {
        const cfg = L.loadCfg(familyId);
        let who = "", kind = "";
        if (rule) {
            if (!users.isAdmin(e)) throw fail("not_allowed", "Admins only.");
            const g = cfg.devices.find(x => { const s = subject(x, folk); return s && s.who === String(body.who || ""); });
            if (!g) throw fail("device_not_found", "Device not found.");
            const s = subject(g, folk);
            who = s.who; kind = s.kind;
            if (kind === "adult") throw fail("only_person", "Only the person themselves can change this.");
            if (RULES.indexOf(rule) < 0 || (kind === "tracker" && rule === "self")) throw fail("bad_rule", "Unknown setting.");
        } else {
            const me = e.auth ? e.auth.getString("member") : "";
            kind = me ? folk.kind(me) : "none";
            who = "m:" + me;
            if (kind === "none") throw fail("not_linked", "Your profile is not linked to a family member.");
            const cur = find(cfg, who, info.id);
            if (kind === "child" && !(cur && cur.rule === "self" && String(cur.author || "") === String(info.author || ""))) throw fail("by_parents", "Your parents decide this.");
            if (typeof body.allow !== "boolean") throw fail("bad_rule", "Unknown setting.");
        }
        const old = find(cfg, who, info.id);
        const was = answer(old, kind, info);
        // an answer given to another author or as a child does not carry over
        const same = !!old && String(old.author || "") === String(info.author || "");
        const x = { who: who, addon: info.id, author: info.author || "", personal: !!info.personal, at: Date.now() };
        if (rule) {
            x.rule = rule;
            // the child's own answer stays while the parents switch back and forth
            if (same && typeof old.own === "boolean") { x.own = old.own; x.asChild = !!old.asChild; }
        } else {
            x.own = body.allow;
            if (kind === "child") { x.asChild = true; x.rule = "self"; }
        }
        cfg.addonUse = (cfg.addonUse || []).filter(y => !(y.who === who && y.addon === info.id)).concat([x]);
        L.saveCfg(familyId, cfg);
        told = { who: who, kind: kind, was: was, now: answer(x, kind, info), changed: !same || old.rule !== x.rule,
            devices: cfg.devices.filter(g => { const s = subject(g, folk); return s && s.who === who; }).map(g => ({ id: g.id, memberId: g.memberId })) };
    });
    // The add-on can drop what it still keeps
    if (told.was === "yes" && told.now !== "yes") {
        try { core().tellAddon(info.id, "locationRevoked", { familyId: familyId, memberId: told.devices.length ? told.devices[0].memberId : "", deviceIds: told.devices.map(d => d.id) }); } catch (err) { console.log("[Location] Telling the add-on: " + err.message); }
    }
    // A child always hears about it when the parents change something
    if (rule && told.kind === "child" && told.changed) {
        const who = e.auth.getString("username"), id = told.who.slice(2);
        try {
            const T = require(`${__hooks}/pinn-pushtext.js`), nameFor = (u) => { try { return info.name[T.langOfUser(u)] || info.name.en || info.id; } catch (x) { return info.name.en || info.id; } };
            folk.userIds(id).filter(u => u !== e.auth.id).forEach(u => L.sendPush(u, {
                title: "📍 " + T.text("push.addonUse.title"), text: T.text("push.addonUse." + rule, { name: who, addon: nameFor(u) }),
                url: "/?family=" + encodeURIComponent(id), tag: "location-addon-" + info.id,
            }));
        } catch (err) { console.log("[Location] Push failed: " + err.message); }
    }
    return { ok: true };
}

module.exports = { addons, clean, people, may, infoOf, forStatus, set };
