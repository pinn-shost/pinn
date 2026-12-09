// pb_hooks/dienste.pb.js
// Add-on "dienstplan" (shift planner). The logic lives in pinn-dienste.js, the data in the collection "dienstplaene" (the add-on
// sets it up itself, also while it is switched off, and takes over the plans of the former private add-on once).
// Signed-in profiles of a family, no guests. Reading shows the own plan and the plans shared with the signed-in profile,
// every change concerns only the own plan:
//   GET  /api/pinn/dienste?von=YYYY-MM-DD&bis=YYYY-MM-DD   (older apps: ?monat=YYYY-MM)
//   POST /api/pinn/dienste/{aktion}   with the actions "vorlage", "kuenftige", "standard", "vorlage-loeschen", "reihenfolge", "tag",
//        "eintrag", "eintrag-loeschen", "rotation", "kalender", "kalender-neu", "teilen", "einstellungen", "abgleich"
// Switched off (Settings → Add-ons): GET answers { aus: true }, POST is refused, the schedule stays quiet.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Dienstplan] App schema check failed: " + err.message); }
    try {
        const D = require(`${__hooks}/pinn-dienste.js`);
        if (D.ensureSchema()) D.migrateFiles();
    } catch (err) { console.log("[Dienstplan] Set-up failed: " + err.message); }
});

// Calendar writes that are still open (e.g. a CalDAV server was not reachable)
cronAdd("pinnDienste", "* * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("dienstplan")) return; // quiet while switched off
        require(`${__hooks}/pinn-dienste.js`).run();
    } catch (err) {
        console.log("[Dienstplan] Schedule error: " + err.message);
    }
});

routerAdd("GET", "/api/pinn/dienste", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("dienstplan")) return e.json(200, { aus: true, personen: [] });
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const familyId = lib.familyOf(e);
    if (!familyId || lib.isGuest(e)) return e.json(403, { error: "Nicht erlaubt." });
    try {
        const profile = $app.findRecordsByFilter("benutzer", "familie = {:f} && rolle != 'gast'", "username", 0, 0, { f: familyId })
            .map(r => ({ id: r.id, name: r.getString("username"), mitglied: r.getString("mitglied") }));
        const q = e.requestInfo().query || {};
        let von = String(q.von || ""), bis = String(q.bis || "");
        const monat = String(q.monat || "");
        if (!von && /^\d{4}-(0[1-9]|1[0-2])$/.test(monat)) {
            const [y, m] = monat.split("-").map(Number);
            von = monat + "-01";
            bis = monat + "-" + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0");
        }
        return e.json(200, require(`${__hooks}/pinn-dienste.js`).plan(familyId, e.auth, von, bis, profile));
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/dienste/{aktion}", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("dienstplan")) return e.json(403, { error: "Der Dienstplan ist ausgeschaltet.", aus: true });
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const familyId = lib.familyOf(e);
    if (!familyId || lib.isGuest(e)) return e.json(403, { error: "Nicht erlaubt." });
    try {
        const D = require(`${__hooks}/pinn-dienste.js`);
        const body = e.requestInfo().body || {};
        const me = e.auth.id;
        const profile = () => $app.findRecordsByFilter("benutzer", "familie = {:f} && rolle != 'gast'", "username", 0, 0, { f: familyId })
            .map(r => ({ id: r.id, name: r.getString("username") }));
        switch (e.request.pathValue("aktion")) {
            case "vorlage": return e.json(200, D.vorlageSpeichern(familyId, me, body.vorlage || {}, body.folgen === true ? true : String(body.folgen || "")));
            case "kuenftige": { const b = D.betroffene(familyId, me, String(body.id || "")); return e.json(200, { anzahl: b.kuenftig, vergangen: b.vergangen }); }
            case "standard": return e.json(200, { anzahl: D.standard(familyId, me, body.vorlagen) });
            case "vorlage-loeschen": D.vorlageLoeschen(familyId, me, String(body.id || "")); break;
            case "reihenfolge": D.vorlagenReihenfolge(familyId, me, body.ids, body.versteckt); break;
            case "tag": D.stempeln(familyId, me, body.datum, String(body.vorlage || "")); break;
            case "eintrag": D.eintragSpeichern(familyId, me, body); break;
            case "eintrag-loeschen": D.eintragLoeschen(familyId, me, String(body.id || "")); break;
            case "rotation": return e.json(200, D.rotation(familyId, me, body));
            case "kalender": D.kalenderWaehlen(familyId, e.auth, body.kalender); break;
            case "kalender-neu": return e.json(200, { id: D.kalenderNeu(familyId, e.auth, body.name, body.farbe) });
            case "teilen": D.teilen(familyId, me, body, profile()); break;
            case "einstellungen": D.einstellungen(familyId, me, body); break;
            case "abgleich": return e.json(200, D.abgleich(me));
            default: return e.json(404, { error: "Unbekannt." });
        }
        return e.json(200, { ok: true });
    } catch (err) {
        return e.json(400, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));
