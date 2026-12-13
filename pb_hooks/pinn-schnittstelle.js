// pb_hooks/pinn-schnittstelle.js
// Not a *.pb.js file -> only pulled in via require() (by the hooks of add-ons).
//
// Interface of the core for the server part of add-ons (since pinn. 1.192.0, interface version 12). Until 1.191 the hooks of
// an add-on required modules of pinn. by their file names (pinn-push.js, pinn-zeit.js …) and used whatever they export. That
// still works, but this module is the fixed, documented way – it stays the same when the inside of pinn. changes:
//
//   const api = require(`${__hooks}/pinn-schnittstelle.js`).forAddon("garten");
//   routerAdd("GET", "/api/pinn/garten/beete", (e) => {
//       const api = require(`${__hooks}/pinn-schnittstelle.js`).forAddon("garten");
//       if (!api.isOn()) return api.off(e);
//       const u = api.user(e);
//       if (!u) return api.deny(e, 401);
//       if (u.guest) return api.deny(e, 403);
//       return e.json(200, { beete: … });
//   }, $apis.requireAuth("benutzer"));
//
// What it offers (see addons/README.md, part 5):
//   isOn(), manifest(), can(perm), permissions()
//   user(e)            -> { id, name, familyId, memberId, role, admin, mainAdmin, guest, kidsOnly, lang } | null
//   family(familyId)   -> { id, members: [{ id, name, child, userId }], users: [{ id, name, role, memberId, guest, lang }] }
//   clock(userId, familyId) / familyClock(familyId)  -> { y, m, d, wd, min, iso } wall clock in the time zone of the person / family
//   lang(userId)       -> app language of the profile ("de", "en", …)
//   notify(userIds, msg) / notifyFamily(familyId, msg, opts)   push + bell entry (permission "push"); msg = { title, text, url, tag }
//   smarthome()        -> the smart home connection of pinn. (pinn-smarthome.js: haOf, haRequest, haCall; permission "smarthome")
//   log(level, text, opts)   entry in the error log of the app (area "Add-ons"; level "fehler" | "warnung" | "info")
//   deny(e, status, text), off(e)   answers in the usual form
// A function that needs a permission the manifest does not declare throws an Error naming it. Switched off, notify() sends nothing.

const VERSION = 12;

function erw() { return require(`${__hooks}/pinn-erweiterungen.js`); }
function str(rec, field) { try { return rec.getString(field) || ""; } catch (e) { return ""; } }
function permsOf(id) {
    try { const m = erw().readManifest(id); return (m && m.permissions) || []; } catch (e) { return []; }
}
function need(id, perm, what) {
    if (permsOf(id).indexOf(perm) < 0) throw new Error("pinn.: add-on \"" + id + "\" needs the permission \"" + perm + "\" for " + what + " (manifest \"permissions\")");
}
function langOf(userRec) {
    try { return require(`${__hooks}/pinn-pushtext.js`).langOfUser(userRec); } catch (e) { return "en"; }
}
function userById(id) {
    try { return $app.findRecordById("benutzer", String(id || "")); } catch (e) { return null; }
}
function cleanMsg(id, msg) {
    msg = msg || {};
    const url = String(msg.url || "/");
    const tag = String(msg.tag || "").replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 120);
    return {
        titel: String(msg.title || msg.titel || "pinn.").slice(0, 200),
        text: String(msg.text || "").slice(0, 1000),
        url: /^\/(?!\/)/.test(url) ? url.slice(0, 300) : "/",
        tag: id + "-" + (tag || "info"),
        urgency: msg.urgent ? "high" : "normal",
    };
}
function membersOf(familyId) {
    try {
        const d = require(`${__hooks}/pinn-bereiche.js`).readMany(familyId, ["mitglieder"]);
        return Array.isArray(d.members) ? d.members : [];
    } catch (e) { return []; }
}
function usersOf(familyId) {
    try { return $app.findRecordsByFilter("benutzer", "familie = {:f}", "", 0, 0, { f: String(familyId || "") }); } catch (e) { return []; }
}
function isChild(m) {
    try { return !!(m && (m.childLock || require(`${__hooks}/pinn-push.js`).isChildMember(m))); } catch (e) { return !!(m && m.childLock); }
}

function forAddon(id) {
    id = String(id || "");
    if (!/^[a-z][a-z0-9]{1,23}$/.test(id)) throw new Error("pinn.: forAddon needs the id of the add-on");
    const api = {
        version: VERSION,
        addon: id,
        isOn: () => { try { return erw().isOn(id); } catch (e) { return true; } },
        manifest: () => { try { return erw().readManifest(id); } catch (e) { return null; } },
        can: (perm) => permsOf(id).indexOf(perm) >= 0,
        permissions: () => permsOf(id).slice(),

        // The signed-in profile of a request (null without sign-in)
        user: (e) => {
            try {
                if (!e || !e.auth || e.auth.collection().name !== "benutzer") return null;
                const b = require(`${__hooks}/pinn-benutzer.js`);
                const role = str(e.auth, "rolle") || "mitglied";
                const familyId = str(e.auth, "familie");
                const memberId = str(e.auth, "mitglied");
                const m = memberId && familyId ? membersOf(familyId).find(x => x && x.id === memberId) : null;
                let kidsOnly = false;
                try { kidsOnly = require(`${__hooks}/pinn-kinderschutz.js`).isKidsOnly(e.auth); } catch (err) { kidsOnly = false; }
                return {
                    id: e.auth.id, name: (m && m.name) || str(e.auth, "username"), familyId: familyId, memberId: memberId, role: role,
                    admin: b.isAdmin(e), mainAdmin: b.isMainAdmin(e), guest: role === "gast", child: isChild(m), kidsOnly: kidsOnly, lang: langOf(e.auth),
                };
            } catch (err) { return null; }
        },
        family: (familyId) => {
            familyId = String(familyId || "");
            const users = usersOf(familyId);
            const byMember = {};
            users.forEach(u => { const mid = str(u, "mitglied"); if (mid) byMember[mid] = u.id; });
            return {
                id: familyId,
                members: membersOf(familyId).filter(Boolean).map(m => ({ id: String(m.id || ""), name: String(m.name || ""), child: isChild(m), userId: byMember[m.id] || "" })),
                users: users.map(u => ({ id: u.id, name: str(u, "username"), role: str(u, "rolle") || "mitglied", memberId: str(u, "mitglied"), guest: str(u, "rolle") === "gast", lang: langOf(u) })),
            };
        },
        clock: (userId, familyId) => require(`${__hooks}/pinn-zeit.js`).clockOfUser(String(userId || ""), String(familyId || "")).wall(),
        familyClock: (familyId) => require(`${__hooks}/pinn-zeit.js`).clockOfFamily(String(familyId || "")).wall(),
        lang: (userId) => { const u = userById(userId); return u ? langOf(u) : "en"; },

        // Push to profiles (and an entry under their bell). Returns the number of devices reached.
        notify: (userIds, msg) => {
            need(id, "push", "notify");
            if (!api.isOn()) return 0;
            const push = require(`${__hooks}/pinn-push.js`);
            const m = cleanMsg(id, msg);
            let sent = 0;
            (Array.isArray(userIds) ? userIds : [userIds]).slice(0, 200).forEach(uid => {
                if (!userById(uid)) return;
                try { sent += push.notifyUser(String(uid), Object.assign({}, m)) || 0; } catch (e) { console.log("[" + id + "] push failed: " + e.message); }
            });
            return sent;
        },
        // Push to every profile of a family (guests and the main admin never; opts.except = id of a profile to leave out,
        // opts.adminsOnly = only admins)
        notifyFamily: (familyId, msg, opts) => {
            need(id, "push", "notifyFamily");
            opts = opts || {};
            const ids = usersOf(familyId).filter(u => {
                const r = str(u, "rolle");
                if (r === "gast" || r === "hauptadmin" || u.id === opts.except) return false;
                return !opts.adminsOnly || r === "admin";
            }).map(u => u.id);
            return api.notify(ids, msg);
        },
        smarthome: () => {
            need(id, "smarthome", "smarthome");
            return require(`${__hooks}/pinn-smarthome.js`);
        },
        log: (level, text, opts) => {
            opts = opts || {};
            const lvl = ["fehler", "warnung", "info"].indexOf(level) >= 0 ? level : "fehler";
            try { require(`${__hooks}/pinn-protokoll.js`).eintrag("addons", lvl, id + ": " + String(text || ""), { familie: opts.familyId || opts.familie || "", benutzer: opts.userId || opts.benutzer || "", details: opts.details || "" }); } catch (e) { /* never break the add-on */ }
        },
        deny: (e, status, text) => e.json(status || 403, { error: String(text || (status === 401 ? "Not signed in." : "Not allowed.")) }),
        off: (e) => e.json(403, { error: "This add-on is switched off.", aus: true }),
    };
    return Object.freeze(api);
}

module.exports = { VERSION, forAddon };
