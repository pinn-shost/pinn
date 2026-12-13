// pb_hooks/erweiterungen.pb.js
// Add-ons (since 1.171.0): routes for the app and the card "Settings → Add-ons". The work is done in pinn-erweiterungen.js.
//
//  GET  /api/pinn/erweiterungen/laden          without sign-in: switched-on add-ons with their files (the app loads them itself)
//  GET  /api/pinn/erweiterungen                admins: catalogue + installed add-ons + amount of data (?pruefen=1 asks GitHub right away)
//  POST /api/pinn/erweiterungen/schalten       { id, an }      on = download if needed and switch on, off = hide (files and data stay)
//  POST /api/pinn/erweiterungen/auto           { id, an }      "keep up to date automatically"
//  POST /api/pinn/erweiterungen/aktualisieren  { id }          install the newest version now
//  POST /api/pinn/erweiterungen/daten-loeschen { id, bestaetigt: id }  back up, then delete the data of the add-on (all families)
//  POST /api/pinn/erweiterungen/wiederherstellen { id, datei }  bring back the data of such a backup
//  since 1.192.0: schalten and aktualisieren take "mit": true = also switch on/update the bases (or switch off the add-ons built on it);
//                without it they answer 400 with code "abhaengig" / "gebraucht" and the list of add-ons in "liste"
//  POST /api/pinn/erweiterungen/privat         { manifest, files: [{ path, text }], mit }   private add-on from a ZIP (unpacked by the app)
//  POST /api/pinn/erweiterungen/privat-pruefen { manifest, files }   since 1.192.1: what the ZIP would do (new / update / repair / older)
//  POST /api/pinn/erweiterungen/zurueck        { id }   since 1.192.1: back to the version before the last update
//  POST /api/pinn/erweiterungen/fehler         { id, wo, meldung, details, version }   any signed-in profile: error inside an add-on -> error log
// Changing anything affects every family on the server: only the main admin, an admin while there is only one family, or an admin
// with the right "updates & restore" (the same rule as for updates, pinn-system.js#rechte).
//
//  start                     takes over add-ons that are already there (protection of existing installations), cleans old loader lines
//  cron „pinnErweiterungen“  every 2 minutes: pending installs (at most every 10 minutes per add-on); at night (03–06 h) the automatic updates
//  cron „pinnErweiterungenNeustart“ every minute: restart after new hooks, if the immediate restart did not work

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Add-ons] App schema check failed: " + err.message); }
    try {
        const lib = require(`${__hooks}/pinn-erweiterungen.js`);
        lib.markBoot();
        lib.restartDone();
        lib.ensureState();
    } catch (err) { console.log("[Add-ons] Start: " + err.message); }
});

cronAdd("pinnErweiterungen", "*/2 * * * *", () => {
    try { require(`${__hooks}/pinn-erweiterungen.js`).cron(); } catch (err) { console.log("[Add-ons] Check failed: " + err.message); }
});

cronAdd("pinnErweiterungenNeustart", "* * * * *", () => {
    try {
        const lib = require(`${__hooks}/pinn-erweiterungen.js`);
        if (lib.restartDue()) {
            console.log("[Add-ons] Restart for new add-on files …");
            lib.restartDone();
            $os.exit(0);
        }
    } catch (err) { /* ignore */ }
});

routerAdd("GET", "/api/pinn/erweiterungen/laden", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-erweiterungen.js`).loadList());
    } catch (err) {
        return e.json(200, { core: "", liste: [], geloescht: {}, fehler: err.message });
    }
});

routerAdd("GET", "/api/pinn/erweiterungen", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    const rechte = require(`${__hooks}/pinn-system.js`).rechte(e);
    if (!rechte.admin) return e.json(403, { error: "Nur Admins sehen die Add-ons." });
    let pruefen = false;
    try { pruefen = String((e.requestInfo().query || {}).pruefen || "") === "1"; } catch (err) { pruefen = false; }
    try {
        const out = require(`${__hooks}/pinn-erweiterungen.js`).overview(e, pruefen);
        out.darf = !!rechte.darf;
        return e.json(200, out);
    } catch (err) {
        return e.json(500, { error: err.message });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/erweiterungen/schalten", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rechte(e).darf) return e.json(403, { error: "Add-ons gelten für alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.", code: "rechte" });
    const body = e.requestInfo().body || {};
    try {
        const out = require(`${__hooks}/pinn-erweiterungen.js`).setOn(String(body.id || ""), body.an === true, { mit: body.mit === true });
        console.log("[Add-ons] \"" + String(body.id) + "\" " + (body.an === true ? "switched on" : "switched off") + " by " + e.auth.getString("username"));
        return e.json(200, out);
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "fehler", liste: err.pinnListe || [] });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/erweiterungen/auto", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rechte(e).darf) return e.json(403, { error: "Add-ons gelten für alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.", code: "rechte" });
    const body = e.requestInfo().body || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-erweiterungen.js`).setAuto(String(body.id || ""), body.an === true));
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "fehler", liste: err.pinnListe || [] });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/erweiterungen/aktualisieren", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rechte(e).darf) return e.json(403, { error: "Add-ons gelten für alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.", code: "rechte" });
    const body = e.requestInfo().body || {};
    try {
        const out = require(`${__hooks}/pinn-erweiterungen.js`).install(String(body.id || ""), { mit: body.mit === true });
        console.log("[Add-ons] \"" + String(body.id) + "\" updated by " + e.auth.getString("username"));
        return e.json(200, out);
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "fehler", liste: err.pinnListe || [] });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/erweiterungen/daten-loeschen", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rechte(e).darf) return e.json(403, { error: "Add-ons gelten für alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.", code: "rechte" });
    const body = e.requestInfo().body || {};
    const id = String(body.id || "");
    if (!id || String(body.bestaetigt || "") !== id) return e.json(400, { error: "Bitte das Löschen bestätigen.", code: "bestaetigen" });
    try {
        const out = require(`${__hooks}/pinn-erweiterungen.js`).deleteData(id);
        console.log("[Add-ons] Data of \"" + id + "\" deleted by " + e.auth.getString("username"));
        return e.json(200, out);
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "fehler", liste: err.pinnListe || [] });
    }
}, $apis.requireAuth("benutzer"));

routerAdd("POST", "/api/pinn/erweiterungen/wiederherstellen", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rechte(e).darf) return e.json(403, { error: "Add-ons gelten für alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.", code: "rechte" });
    const body = e.requestInfo().body || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-erweiterungen.js`).restoreData(String(body.id || ""), String(body.datei || "")));
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "fehler", liste: err.pinnListe || [] });
    }
}, $apis.requireAuth("benutzer"));

// ZIP check (since 1.192.1): what the ZIP would do – new, update, repair or an older version, with the number of files. Writes nothing.
routerAdd("POST", "/api/pinn/erweiterungen/privat-pruefen", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rechte(e).darf) return e.json(403, { error: "Add-ons gelten für alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.", code: "rechte" });
    const body = e.requestInfo().body || {};
    try {
        return e.json(200, require(`${__hooks}/pinn-erweiterungen.js`).zipPlan(body.manifest, body.files));
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "fehler", liste: err.pinnListe || [] });
    }
}, $apis.requireAuth("benutzer"));

// Back to the version before an update (since 1.192.1): { id }
routerAdd("POST", "/api/pinn/erweiterungen/zurueck", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rechte(e).darf) return e.json(403, { error: "Add-ons gelten für alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.", code: "rechte" });
    const body = e.requestInfo().body || {};
    try {
        const out = require(`${__hooks}/pinn-erweiterungen.js`).restorePrevious(String(body.id || ""));
        console.log("[Add-ons] \"" + out.id + "\" back to " + out.version + " by " + e.auth.getString("username"));
        return e.json(200, out);
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "fehler" });
    }
}, $apis.requireAuth("benutzer"));

// Add-on from a ZIP (since 1.192.0; update/repair since 1.192.1): the app unpacks it and sends { manifest, files: [{ path, text }], mit }
routerAdd("POST", "/api/pinn/erweiterungen/privat", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    if (!require(`${__hooks}/pinn-system.js`).rechte(e).darf) return e.json(403, { error: "Add-ons gelten für alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.", code: "rechte" });
    const body = e.requestInfo().body || {};
    try {
        const out = require(`${__hooks}/pinn-erweiterungen.js`).installPrivate(body.manifest, body.files, { mit: body.mit === true });
        console.log("[Add-ons] \"" + out.id + "\" " + out.version + " uploaded as a ZIP by " + e.auth.getString("username"));
        return e.json(200, out);
    } catch (err) {
        return e.json(400, { error: err.message, code: err.pinnCode || "fehler", liste: err.pinnListe || [] });
    }
}, $apis.requireAuth("benutzer"));

// Error inside an add-on, reported by the app (since 1.192.0) -> error log, area "addons". At most 30 a profile per hour,
// only for add-ons that are installed here.
routerAdd("POST", "/api/pinn/erweiterungen/fehler", (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const body = e.requestInfo().body || {};
        const id = String(body.id || "");
        const erw = require(`${__hooks}/pinn-erweiterungen.js`);
        if (!/^[a-z][a-z0-9]{1,23}$/.test(id) || !erw.readManifest(id)) return e.json(200, { ok: false });
        const key = "pinnAddonErr:" + e.auth.id;
        const now = Date.now();
        let c = null;
        try { c = $app.store().get(key); } catch (err) { c = null; }
        if (!c || now - (c.t || 0) > 3600000) c = { t: now, n: 0 };
        if (c.n >= 30) return e.json(200, { ok: false, genug: true });
        c.n++;
        try { $app.store().set(key, c); } catch (err) { /* ignore */ }
        const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001F]+/g, " ").trim().slice(0, max);
        const ver = clean(body.version, 30);
        const where = clean(body.wo, 60);
        require(`${__hooks}/pinn-protokoll.js`).fehler("addons", id + (ver ? " " + ver : "") + (where ? " · " + where : "") + ": " + clean(body.meldung, 300), {
            familie: e.auth.getString("familie"), benutzer: e.auth.id, details: String(body.details || "").slice(0, 1500),
        });
        return e.json(200, { ok: true });
    } catch (err) {
        return e.json(200, { ok: false });
    }
}, $apis.requireAuth("benutzer"));
