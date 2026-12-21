// pb_hooks/shifts.pb.js
// Add-on "shifts" (shift planner; until add-on 2.0.0 "dienstplan" with dienste.pb.js). The logic lives in pinn-shifts.js, the data
// in the collection "shift_plans" (the add-on sets it up itself, also while it is switched off, and takes over the plans of the former
// private add-on once). Signed-in profiles of a family, no guests. Reading shows the own plan and the plans shared with the signed-in
// profile, every change concerns only the own plan:
//   GET  /api/pinn/shifts?from=YYYY-MM-DD&to=YYYY-MM-DD
//   POST /api/pinn/shifts/{action}   with the actions "template", "affected", "standard", "template-delete", "order", "day",
//        "entry", "entry-delete", "rotation", "calendar", "calendar-new", "share", "settings", "sync"
// The former addresses /api/pinn/dienste (?von=&bis=, older apps ?monat=YYYY-MM) and /api/pinn/dienste/{aktion} with the German action
// names and keys of version 2.x still work for an app that has the script of that version in its cache (FORMER_ACTIONS, input());
// the answers are English.
// Refused requests answer { error, code } (English text, code for the app – see fail() in pinn-shifts.js).
// Switched off (Settings → Add-ons): GET answers { off: true, people: [] }, POST is refused, the schedule stays quiet.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Shifts] App schema check failed: " + err.message); }
    try {
        const S = require(`${__hooks}/pinn-shifts.js`);
        if (S.ensureSchema()) S.migrateFiles();
    } catch (err) { console.log("[Shifts] Set-up failed: " + err.message); }
});

// Calendar writes that are still open (e.g. a CalDAV server was not reachable)
cronAdd("pinnShifts", "* * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("shifts")) return; // quiet while switched off
        require(`${__hooks}/pinn-shifts.js`).run();
    } catch (err) {
        console.log("[Shifts] Schedule error: " + err.message);
    }
});

["/api/pinn/shifts", "/api/pinn/dienste"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-addons.js`).isOn("shifts")) return e.json(200, { off: true, people: [] });
    const users = require(`${__hooks}/pinn-users.js`);
    const familyId = users.familyOf(e);
    if (!familyId || users.isGuest(e)) return e.json(403, { error: "Not allowed.", code: "not_allowed" });
    try {
        const profiles = $app.findRecordsByFilter("profiles", "family = {:f} && role != 'guest'", "username", 0, 0, { f: familyId })
            .map(r => ({ id: r.id, name: r.getString("username"), member: r.getString("member") }));
        const q = e.requestInfo().query || {};
        let from = String(q.from || q.von || ""), to = String(q.to || q.bis || "");
        const month = String(q.month || q.monat || "");
        if (!from && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
            const [y, m] = month.split("-").map(Number);
            from = month + "-01";
            to = month + "-" + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0");
        }
        return e.json(200, require(`${__hooks}/pinn-shifts.js`).plan(familyId, e.auth, from, to, profiles));
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "error" });
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/shifts/{action}", "/api/pinn/dienste/{action}"].forEach((path) => routerAdd("POST", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-addons.js`).isOn("shifts")) return e.json(403, { error: "The shift plan is switched off.", code: "off", off: true });
    const users = require(`${__hooks}/pinn-users.js`);
    const familyId = users.familyOf(e);
    if (!familyId || users.isGuest(e)) return e.json(403, { error: "Not allowed.", code: "not_allowed" });
    // the actions and keys of version 2.x of "dienstplan" (app with the former script in its cache)
    const FORMER_ACTIONS = { "vorlage": "template", "kuenftige": "affected", "vorlage-loeschen": "template-delete", "reihenfolge": "order",
        "tag": "day", "eintrag": "entry", "eintrag-loeschen": "entry-delete", "kalender": "calendar", "kalender-neu": "calendar-new",
        "teilen": "share", "einstellungen": "settings", "abgleich": "sync" };
    const FORMER_KEYS = { vorlage: "template", vorlagen: "templates", folgen: "follow", versteckt: "hidden", datum: "date", von: "from",
        bis: "to", notiz: "note", ende: "until", modus: "mode", kalender: "calendar", farbe: "color", alle: "all", anzeige: "display",
        textArt: "textKind", nacht: "night", ansicht: "view", ebene: "layer", kuerzel: "short", art: "kind" };
    const FORMER_VALUES = { follow: { kuenftig: "future", vergangen: "past", alle: "all" }, mode: { pruefen: "check", ueberschreiben: "overwrite", leer: "empty" },
        kind: { dienst: "shift", zusatz: "extra", frei: "off" }, display: { beides: "both" }, textKind: { kuerzel: "short" }, night: { beide: "both" } };
    const input = (o) => {
        if (!o || typeof o !== "object" || Array.isArray(o)) return o;
        const out = {};
        Object.keys(o).forEach(k => {
            const n = Object.prototype.hasOwnProperty.call(FORMER_KEYS, k) ? FORMER_KEYS[k] : k;
            let v = o[k];
            if (v && typeof v === "object" && !Array.isArray(v)) v = input(v);
            else if (Array.isArray(v)) v = v.map(x => (x && typeof x === "object") ? input(x) : x);
            if (typeof v === "string" && FORMER_VALUES[n] && FORMER_VALUES[n][v]) v = FORMER_VALUES[n][v];
            if (!(n in out) || n === k) out[n] = v;
        });
        return out;
    };
    try {
        const S = require(`${__hooks}/pinn-shifts.js`);
        const body = input(e.requestInfo().body || {});
        const me = e.auth.id;
        const profiles = () => $app.findRecordsByFilter("profiles", "family = {:f} && role != 'guest'", "username", 0, 0, { f: familyId })
            .map(r => ({ id: r.id, name: r.getString("username") }));
        const raw = String(e.request.pathValue("action") || "");
        const action = FORMER_ACTIONS[raw] || raw;
        switch (action) {
            case "template": return e.json(200, S.saveTemplate(familyId, me, body.template || {}, body.follow === true ? true : String(body.follow || "")));
            case "affected": { const b = S.affected(familyId, me, String(body.id || "")); return e.json(200, { count: b.future, past: b.past }); }
            case "standard": return e.json(200, { count: S.standard(familyId, me, body.templates) });
            case "template-delete": S.deleteTemplate(familyId, me, String(body.id || "")); break;
            case "order": S.orderTemplates(familyId, me, body.ids, body.hidden); break;
            case "day": S.stampDay(familyId, me, body.date, String(body.template || "")); break;
            case "entry": S.saveEntry(familyId, me, body); break;
            case "entry-delete": S.deleteEntry(familyId, me, String(body.id || "")); break;
            case "rotation": return e.json(200, S.rotation(familyId, me, body));
            case "calendar": S.chooseCalendar(familyId, e.auth, body.calendar); break;
            case "calendar-new": return e.json(200, { id: S.newCalendar(familyId, e.auth, body.name, body.color) });
            case "share": S.share(familyId, me, body, profiles()); break;
            case "settings": S.saveSettings(familyId, me, body); break;
            case "sync": return e.json(200, S.sync(me));
            default: return e.json(404, { error: "Unknown action.", code: "unknown" });
        }
        return e.json(200, { ok: true });
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "error" });
    }
}, $apis.requireAuth("profiles")));
