// pb_hooks/pinn-errorlog.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require()
// (routes and schedule in errorlog.pb.js).
//
// Admin error log: errors of the server hooks (calendar sync, push, waste calendar, sign-in ...)
// end up, in addition to the Docker log, in the locked collection "protokoll". Admins see them in the
// app under Settings → System → "Error log", the main admin via "🧾 Error log".
//
//  - Identical messages (same area, same family, same text) within 24 hours
//    are merged into ONE entry - with a counter ("12×") and the time of the last occurrence.
//    This way a sync error that returns every 15 minutes does not fill the database.
//  - fixed(area, family): if something works again (e.g. the next sync), the open
//    errors of this area are marked as "ok again". So that this does not query
//    the database on every successful run, the memory remembers whether there are any open errors at all.
//  - Retention: 30 days, 1000 entries at most (cleaned up at night, see errorlog.pb.js).
//  - Visibility: main admin everything; family admins the entries of their family - and the entries
//    without a family (server in general) if there is only one family on the server.
//  - An error while logging itself is only logged and never changes the actual flow.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL = "error_log";
// Areas and levels with English values since 2.0.0 (former values: pinn-former.js – callers such as add-ons may still use
// them, a former route address answers with them). "security" since 1.152.0 (pinn-alarm.js), "addons" since 1.192.0 (errors of add-ons)
const AREAS = ["sync", "push", "waste", "sign_in", "security", "system", "addons"];
const LEVELS = ["error", "warning", "info"];
function areaOf(a) { return require(`${__hooks}/pinn-former.js`).value("logArea", String(a || "")); }
function levelOf(l) { return require(`${__hooks}/pinn-former.js`).value("level", String(l || "")); }
const SUMMARIZE_MS = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 30;
const MAX_ENTRIES = 1000;
const OPEN_PREFIX = "pinnLogOpen:";
const SCHEMA_KEY = "pinnLogSchema";

function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}

// ---------------------------------------------------------------------------------------------
// Einrichtung
// ---------------------------------------------------------------------------------------------
function ensureSchema() {
    try { if ($app.store().get(SCHEMA_KEY) === "1") return true; } catch (e) { /* check again */ }
    if (findCol(COL)) {
        try { $app.store().set(SCHEMA_KEY, "1"); } catch (e) { /* ignore */ }
        return true;
    }
    try {
        $app.save(new Collection({
            type: "base",
            name: COL,
            fields: [
                { name: "area", type: "text", max: 20 },
                { name: "level", type: "text", max: 10 },
                { name: "message", type: "text", max: 500 },
                { name: "details", type: "text", max: 4000 },
                { name: "family", type: "text", max: 40 },
                { name: "profile", type: "text", max: 40 },
                { name: "key", type: "text", max: 64 },
                { name: "count", type: "number" },
                { name: "last_seen", type: "text", max: 30 },
                { name: "fixed", type: "bool" },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: [
                "CREATE INDEX `idx_error_log_key` ON `" + COL + "` (`key`)",
                "CREATE INDEX `idx_error_log_last_seen` ON `" + COL + "` (`last_seen`)",
                "CREATE INDEX `idx_error_log_family` ON `" + COL + "` (`family`)",
            ],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        }));
        console.log("[Error log] Collection \"" + COL + "\" created.");
        try { $app.store().set(SCHEMA_KEY, "1"); } catch (e) { /* ignore */ }
        return true;
    } catch (err) {
        console.log("[Error log] Collection \"" + COL + "\" could not be created: " + err.message);
        return false;
    }
}

// ---------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------
function clean(s, max) {
    return String(s === undefined || s === null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
}
// For merging: long numbers (timestamps, sizes) and IDs do not count as a difference
function normForKey(s) {
    return String(s || "").toLowerCase().replace(/\d{4,}/g, "#").replace(/[a-z0-9]{15}/g, "~").replace(/\s+/g, " ").trim();
}
function familyOfUser(userId) {
    if (!userId) return "";
    try { return $app.findRecordById("profiles", String(userId)).getString("family"); } catch (e) { return ""; }
}

// opts: { family, user, details } (until 2.0.0 { familie, benutzer, details } – still accepted, e.g. from add-ons)
function entry(area, level, message, opts) {
    const o = Object.assign({}, opts || {});
    if (o.family === undefined && o.familie !== undefined) o.family = o.familie;
    if (o.user === undefined && o.benutzer !== undefined) o.user = o.benutzer;
    const b = AREAS.indexOf(areaOf(area)) >= 0 ? areaOf(area) : "system";
    const st = LEVELS.indexOf(levelOf(level)) >= 0 ? levelOf(level) : "error";
    const msg = clean(message, 500);
    if (!msg) return;
    try {
        if (!ensureSchema()) return;
        let fam = clean(o.family, 40);
        const user = clean(o.user, 40);
        if (!fam && user) fam = familyOfUser(user);
        const details = clean(o.details, 4000);
        const key = $security.sha256(b + "|" + st + "|" + fam + "|" + normForKey(msg)).slice(0, 48);
        const now = new Date();
        const nowIso = now.toISOString();
        let rec = null;
        try {
            rec = $app.findFirstRecordByFilter(COL, "key = {:k} && last_seen >= {:t}", {
                k: key, t: new Date(now.getTime() - SUMMARIZE_MS).toISOString(),
            });
        } catch (e) { rec = null; }
        if (rec) {
            rec.set("count", (rec.getInt("count") || 1) + 1);
            rec.set("last_seen", nowIso);
            rec.set("message", msg);
            if (details) rec.set("details", details);
            rec.set("fixed", false);
        } else {
            rec = new Record($app.findCollectionByNameOrId(COL));
            rec.set("area", b);
            rec.set("level", st);
            rec.set("message", msg);
            rec.set("details", details);
            rec.set("family", fam);
            rec.set("profile", user);
            rec.set("key", key);
            rec.set("count", 1);
            rec.set("last_seen", nowIso);
            rec.set("fixed", false);
        }
        $app.save(rec);
        if (st === "error") {
            try { $app.store().set(OPEN_PREFIX + b + ":" + fam, "1"); } catch (e) { /* ignore */ }
        }
    } catch (err) {
        console.log("[Error log] Entry not saved: " + err.message);
    }
}
function error(area, message, opts) { entry(area, "error", message, opts); }
function warning(area, message, opts) { entry(area, "warning", message, opts); }
function info(area, message, opts) { entry(area, "info", message, opts); }

// It worked again: mark open errors of this area (and this family) as "ok again".
// Only queries the database if an error of this area has been logged since the start - or
// once after a restart (then the memory is empty and there could be old open ones).
function fixed(area, family) {
    area = areaOf(area);
    const fam = clean(family, 40);
    const key = OPEN_PREFIX + area + ":" + fam;
    let flag = null;
    try { flag = $app.store().get(key); } catch (e) { flag = null; }
    if (flag === "0") return;
    try {
        if (findCol(COL)) {
            const recs = $app.findRecordsByFilter(COL, "area = {:b} && family = {:f} && level = 'error' && fixed = false", "", 200, 0, { b: area, f: fam });
            recs.forEach(r => {
                r.set("fixed", true);
                try { $app.save(r); } catch (e) { /* next time */ }
            });
        }
        $app.store().set(key, "0");
    } catch (err) {
        console.log("[Error log] Marking failed: " + err.message);
    }
}

// ---------------------------------------------------------------------------------------------
// Reading (for the routes)
// ---------------------------------------------------------------------------------------------
function onlyOneFamily() {
    try { return $app.countRecords("families") <= 1; } catch (e) { return false; }
}
// Filter (SQL-like for PocketBase) for what the signed-in user may see. null = nothing.
function viewFilter(e) {
    const lib = require(`${__hooks}/pinn-users.js`);
    if (lib.isMainAdmin(e)) return { filter: "id != ''", params: {}, all: true };
    if (!lib.isAdmin(e) || lib.isGuest(e)) return null;
    const fam = lib.familyOf(e);
    if (!fam) return null;
    if (onlyOneFamily()) return { filter: "(family = {:f} || family = '')", params: { f: fam }, all: true };
    return { filter: "family = {:f}", params: { f: fam }, all: false };
}

// ---------------------------------------------------------------------------------------------
// Language of the entries (since 1.153.2)
// ---------------------------------------------------------------------------------------------
// The server writes its messages in German. Whoever reads the log in German sees them as they are, everybody
// else gets English: the entries are translated when they are READ (the stored text never changes, so merging
// of identical messages keeps working). Free text that comes from outside (e.g. the error text of a library) stays
// as it is. Rules are tried in order; "„...“" quotes become English quotes at the end.
const EN_RULES = [
    // security warnings (pinn-alarm.js)
    [/Viele falsche Anmeldeversuche von einer Adresse – sie ist vorübergehend gesperrt\./g, "Many wrong sign-in attempts from one address – it is temporarily blocked."],
    [/Zu viele falsche Passwörter für „(.*?)“\. Das Profil ist vorübergehend gesperrt – die Sperre lässt sich unter Konto → Profile verwalten aufheben\./g, "Too many wrong passwords for “$1”. The profile is temporarily locked – the lock can be lifted under Account → Manage profiles."],
    [/Zu viele falsche PINs für „(.*?)“ am Familien-Dashboard – das Profil ist vorübergehend gesperrt\./g, "Too many wrong PINs for “$1” on the family dashboard – the profile is temporarily locked."],
    [/Jemand hat versucht, sich aus dem Internet mit dem Start-Passwort anzumelden – abgewiesen\./g, "Someone tried to sign in from the internet with the start password – rejected."],
    [/Zugriffsversuche auf die PocketBase-Verwaltung aus dem Internet – abgewiesen\./g, "Access attempts to the PocketBase admin from the internet – rejected."],
    [/Viele Ortungsmeldungen mit unbekannten Geräte-IDs – die Adresse wird 1 Stunde ignoriert\./g, "Many location reports with unknown device IDs – the address is ignored for 1 hour."],
    [/Viele ungültige Zugangsschlüssel \(Familien-Dashboard, Widget oder Smart Home\) von einer Adresse – abgewiesen\./g, "Many invalid access keys (family dashboard, widget or smart home) from one address – rejected."],
    [/Adresse: (.*?) \(aus dem Internet\)/g, "Address: $1 (from the internet)"],
    [/Adresse: (.*?) \(Heimnetz\)/g, "Address: $1 (home network)"],
    // sign-in locks (pinn-sessions.js)
    [/Viele fehlgeschlagene Anmeldungen von der Adresse (.*?) – für (.*?) gesperrt\./g, "Many failed sign-ins from address $1 – blocked for $2."],
    [/Zu viele falsche Passwörter für „(.*?)“ – Profil für (.*?) gesperrt\./g, "Too many wrong passwords for “$1” – profile locked for $2."],
    [/Geräteverwaltung: Sammlung „sitzungen“ konnte nicht angelegt werden\./g, "Device management: the collection “sitzungen” could not be created."],
    [/Geräteverwaltung: Eine Anmeldung konnte nicht mit ihrem Gerät verknüpft werden – einzelnes Abmelden geht dafür nur über „Überall abmelden“\./g, "Device management: a sign-in could not be linked to its device – signing out just that device does not work for it, only “Sign out everywhere”."],
    // database set-up (pinn-schema.js)
    [/Datenbank-Einrichtung „(.*?)“ fehlgeschlagen: /g, "Database set-up „$1“ failed: "],
    [/Datenbank-Schema: Sammlung "(.*?)" nicht anlegbar: /g, "Database schema: collection \"$1\" could not be created: "],
    [/Datenbank-Schema: Schritt (\d+) „(.*?)“ fehlgeschlagen: /g, "Database schema: step $1 „$2“ failed: "],
    [/Datenbank-Schema: Schritt (\d+) lief, ließ sich aber nicht vermerken: /g, "Database schema: step $1 ran but could not be recorded: "],
    [/Die Datenbank hat Schema (\d+), diese pinn\.-Version kennt nur bis (\d+)\. Es wird nichts verändert – bitte die passende neuere Version installieren oder eine Sicherung zurückspielen\./g, "The database has schema $1, this pinn. version only knows up to $2. Nothing is changed – please install the matching newer version or restore a backup."],
    [/Schritt meldet einen Fehler\./g, "Step reports an error."],
    [/: nicht eingerichtet$/g, ": not set up"],
    // automatic update (pinn-system.js)
    [/Automatisches Update auf (.*?) fehlgeschlagen \(/g, "Automatic update to $1 failed ("],
    [/Automatisches Update nicht gestartet: /g, "Automatic update not started: "],
    // hooks (prefix before the error text)
    [/^Geburtstage in der Familie: /, "Birthdays in the family: "],
    [/^Abgleich verknüpfter Kalender fehlgeschlagen: /, "Sync of linked calendars failed: "],
    [/^Vorgemerkte Meldungen nach dem Neustart nicht wiederhergestellt: /, "Queued notifications could not be restored after the restart: "],
    [/^Push ist auf dem Server nicht verfügbar: /, "Push is not available on the server: "],
    [/^Push-Selbsttest fehlgeschlagen: /, "Push self-test failed: "],
    [/^Verzögerte Meldungen: /, "Delayed notifications: "],
    [/^Push-Zeitplan fehlgeschlagen: /, "Push schedule failed: "],
    [/^Müllkalender-Zeitplan fehlgeschlagen: /, "Waste calendar schedule failed: "],
    [/^Müllkalender-Suche fehlgeschlagen: /, "Waste calendar search failed: "],
    [/^Ausblick \(Wochenvorschau\/Monatsausblick\): /, "Outlook (weekly preview / monthly outlook): "],
    [/^Kalender-Sync-Zeitplan fehlgeschlagen: /, "Calendar sync schedule failed: "],
    [/^Packliste: /, "Packing list: "],
    [/^Gesundheit: /, "Health: "],
    [/^Haustiere: /, "Pets: "],
    [/^Futterautomat: /, "Pet feeder: "],
    // frequent error texts that the hooks pass on
    [/Die KI ist auf dem Server nicht eingerichtet \(PINN_GEMINI_KEY fehlt in der \.env\)\./g, "The AI is not set up on the server (PINN_GEMINI_KEY is missing in the .env)."],
    [/Der Gemini-Schlüssel \(PINN_GEMINI_KEY\) ist ungültig\./g, "The Gemini key (PINN_GEMINI_KEY) is invalid."],
    // wait times (pinn-dashboard.js waitText)
    [/einer Minute/g, "one minute"],
    [/(\d+) Minuten/g, "$1 minutes"],
    [/(\d+) Sekunden/g, "$1 seconds"],
    // detail lines of the security warnings (start of a line)
    [/^Art: /gm, "Kind: "],
    [/^Zeit: /gm, "Time: "],
    [/^Direkter Absender \(Proxy\): /gm, "Direct sender (proxy): "],
    [/^Gerät: /gm, "Device: "],
    [/^Gerätename aus der App: /gm, "Device name from the app: "],
    [/^Browser-Kennung: /gm, "Browser ID: "],
    [/^Sprache: /gm, "Language: "],
    [/^Anfrage: /gm, "Request: "],
    [/^Familie: /gm, "Family: "],
    [/^Profil: /gm, "Profile: "],
    [/^Familien-Dashboard: /gm, "Family dashboard: "],
    [/^Versuche: /gm, "Attempts: "],
    [/^Gesperrt für: /gm, "Locked for: "],
    [/^Selbst nachschlagen \(öffnet eine fremde Seite\): /gm, "Look it up yourself (opens a third-party page): "],
];
// Since 2.0.0 the server writes new entries in English. For German readers these rules bring them back to German
// (older German entries are not touched by them). Messages of pinn-messages.js inside an entry are translated by the
// app (js/errorlog.js), in every language.
const DE_RULES = [
    // security warnings (pinn-alarm.js, since 2.0.0 written in English)
    [/Many wrong sign-in attempts from one address – it is locked for now\./g, "Viele falsche Anmeldeversuche von einer Adresse – sie ist vorübergehend gesperrt."],
    [/Too many wrong passwords for “(.*?)”\. The profile is temporarily locked – you can unlock it under Account → Manage profiles\./g, "Zu viele falsche Passwörter für „$1“. Das Profil ist vorübergehend gesperrt – die Sperre lässt sich unter Konto → Profile verwalten aufheben."],
    [/Too many wrong PINs for “(.*?)” on the family dashboard – the profile is locked for now\./g, "Zu viele falsche PINs für „$1“ am Familien-Dashboard – das Profil ist vorübergehend gesperrt."],
    [/Someone tried to sign in from the internet with the start password – refused\./g, "Jemand hat versucht, sich aus dem Internet mit dem Start-Passwort anzumelden – abgewiesen."],
    [/Attempts to reach the PocketBase administration from the internet – refused\./g, "Zugriffsversuche auf die PocketBase-Verwaltung aus dem Internet – abgewiesen."],
    [/Many location reports with unknown device IDs – the address is ignored for 1 hour\./g, "Viele Ortungsmeldungen mit unbekannten Geräte-IDs – die Adresse wird 1 Stunde ignoriert."],
    [/Many invalid access keys \(family dashboard, widget or smart home\) from one address – refused\./g, "Viele ungültige Zugangsschlüssel (Familien-Dashboard, Widget oder Smart Home) von einer Adresse – abgewiesen."],
    [/Two-factor sign-in of “(.*?)” was switched off by “(.*?)”\./g, "Die Zwei-Faktor-Anmeldung von „$1“ wurde von „$2“ ausgeschaltet."],
    [/Two-factor sign-in of the main admin was switched off with the file pinn_2fa_reset\./g, "Die Zwei-Faktor-Anmeldung des Hauptadmins wurde mit der Datei pinn_2fa_reset ausgeschaltet."],
    [/The unused PocketBase collection “users” was open and holds (\d+) account\(s\) that pinn\. did not create\. It is locked now, the accounts can no longer do anything\./g, "Die ungenutzte PocketBase-Sammlung „users“ war offen und enthält $1 Konto/Konten, die pinn. nicht angelegt hat. Sie ist jetzt gesperrt, die Konten können nichts mehr tun."],
    [/Address: (.*?) \(from the internet\)/g, "Adresse: $1 (aus dem Internet)"],
    [/Address: (.*?) \(home network\)/g, "Adresse: $1 (Heimnetz)"],
    [/^Kind: /gm, "Art: "],
    [/^Time: /gm, "Zeit: "],
    [/^Direct sender \(proxy\): /gm, "Direkter Absender (Proxy): "],
    [/^Device: /gm, "Gerät: "],
    [/^Device name from the app: /gm, "Gerätename aus der App: "],
    [/^Browser identifier: /gm, "Browser-Kennung: "],
    [/^Language: /gm, "Sprache: "],
    [/^Request: /gm, "Anfrage: "],
    [/^Family: /gm, "Familie: "],
    [/^Profile: /gm, "Profil: "],
    [/^Family dashboard: /gm, "Familien-Dashboard: "],
    [/^Attempts: /gm, "Versuche: "],
    [/^Look it up yourself \(opens an outside page\): /gm, "Selbst nachschlagen (öffnet eine fremde Seite): "],
    // sign-in locks (pinn-sessions.js)
    [/Many failed sign-ins from the address (.*?) – locked for (.*?)\./g, "Viele fehlgeschlagene Anmeldungen von der Adresse $1 – für $2 gesperrt."],
    [/Too many wrong passwords for “(.*?)” – profile locked for (.*?)\./g, "Zu viele falsche Passwörter für „$1“ – Profil für $2 gesperrt."],
    [/Device management: the collection “sitzungen” could not be created\./g, "Geräteverwaltung: Sammlung „sitzungen“ konnte nicht angelegt werden."],
    [/Device management: a sign-in could not be linked to its device – it can only be signed out with “Sign out everywhere”\./g, "Geräteverwaltung: Eine Anmeldung konnte nicht mit ihrem Gerät verknüpft werden – einzelnes Abmelden geht dafür nur über „Überall abmelden“."],
    // database set-up (pinn-schema.js)
    [/Database set-up “(.*?)” failed: /g, "Datenbank-Einrichtung „$1“ fehlgeschlagen: "],
    [/Database schema: collection "(.*?)" could not be created: /g, "Datenbank-Schema: Sammlung \"$1\" nicht anlegbar: "],
    [/Database schema: step (\d+) “(.*?)” failed: /g, "Datenbank-Schema: Schritt $1 „$2“ fehlgeschlagen: "],
    [/Database schema: step (\d+) ran but could not be recorded: /g, "Datenbank-Schema: Schritt $1 lief, ließ sich aber nicht vermerken: "],
    [/The database has schema (\d+), this pinn\. version only knows up to (\d+)\./g, "Die Datenbank hat Schema $1, diese pinn.-Version kennt nur bis $2."],
    [/Step reports an error\./g, "Schritt meldet einen Fehler."],
    [/: not set up$/g, ": nicht eingerichtet"],
    // automatic update (pinn-system.js)
    [/Automatic update to (.*?) failed \(/g, "Automatisches Update auf $1 fehlgeschlagen ("],
    [/Automatic update not started: /g, "Automatisches Update nicht gestartet: "],
    // hooks (prefix before the error text)
    [/^Birthdays in the family: /, "Geburtstage in der Familie: "],
    [/^Syncing the linked calendars failed: /, "Abgleich verknüpfter Kalender fehlgeschlagen: "],
    [/^Queued notifications not restored after the restart: /, "Vorgemerkte Meldungen nach dem Neustart nicht wiederhergestellt: "],
    [/^Push is not available on the server: /, "Push ist auf dem Server nicht verfügbar: "],
    [/^Push self-test failed: /, "Push-Selbsttest fehlgeschlagen: "],
    [/^Delayed notifications: /, "Verzögerte Meldungen: "],
    [/^Push schedule failed: /, "Push-Zeitplan fehlgeschlagen: "],
    [/^Waste calendar schedule failed: /, "Müllkalender-Zeitplan fehlgeschlagen: "],
    [/^Waste calendar search failed: /, "Müllkalender-Suche fehlgeschlagen: "],
    [/^Waste calendar: the collection could not be created\./, "Müllkalender: Sammlung konnte nicht angelegt werden."],
    [/^The waste calendar could not be reloaded: /, "Müllkalender konnte nicht neu geladen werden: "],
    [/^Calendar sync schedule failed: /, "Kalender-Sync-Zeitplan fehlgeschlagen: "],
    [/^Calendar sync failed: /, "Kalender-Sync fehlgeschlagen: "],
    [/^Calendar sync: not readable and skipped: /, "Kalender-Sync: nicht lesbar und übersprungen: "],
    [/^Linked calendar "(.*?)" \((.*?)\): /, "Verknüpfter Kalender „$1“ ($2): "],
    // notifications (pinn-push.js, since 2.0.0 written in English)
    [/^The push status could not be saved \(pb_data\)\.$/, "Push-Status konnte nicht gespeichert werden (pb_data)."],
    [/^Push: file (.*?) could not be saved\.$/, "Push: Datei $1 nicht speicherbar."],
    [/^The push key was not readable and was restored from the backup – all devices stay registered\.$/, "Push-Schlüssel war nicht lesbar und wurde aus der Sicherung wiederhergestellt – alle Geräte bleiben angemeldet."],
    [/^Push: a new key was created although (\d+) device\(s\) were registered – switch notifications on again once on these devices\.$/, "Push: Ein neuer Schlüssel wurde erzeugt, obwohl $1 Gerät(e) angemeldet waren – auf diesen Geräten Benachrichtigungen einmal neu einschalten."],
    [/^Sending a push failed: /, "Push-Versand fehlgeschlagen: "],
    [/^Push service not reachable: /, "Push-Dienst nicht erreichbar: "],
    [/^Reminders could not be checked: /, "Erinnerungen konnten nicht geprüft werden: "],
    [/^Event reminders failed: /, "Terminerinnerungen fehlgeschlagen: "],
    [/^Daily overview failed: /, "Tagesübersicht fehlgeschlagen: "],
    [/^Task reminder failed: /, "Aufgaben-Erinnerung fehlgeschlagen: "],
    [/^Waste reminder failed: /, "Müll-Erinnerung fehlgeschlagen: "],
    [/^(Daily overview|Task reminder|Waste reminder) for “(.*?)” not delivered: /, (m, a, n) => ({ "Daily overview": "Tagesübersicht", "Task reminder": "Aufgaben-Erinnerung", "Waste reminder": "Müll-Erinnerung" }[a]) + " für „" + n + "“ nicht zugestellt: "],
    [/^Notification about an assignment failed: /, "Benachrichtigung über eine Zuweisung fehlgeschlagen: "],
    [/^Notice “task done” failed: /, "Hinweis „Aufgabe erledigt“ fehlgeschlagen: "],
    [/^Delayed notification failed: /, "Verzögerte Meldung fehlgeschlagen: "],
    [/ refuses \(status /g, " lehnt ab (Status "],
    [/ – the sender of the registration is not accepted \(currently: /g, " - Absender der Anmeldung wird nicht akzeptiert (aktuell: "],
    [/ – please switch notifications off and on again on the device/g, " - bitte auf dem Gerät deaktivieren und neu aktivieren"],
    [/The device is no longer registered with the (.*?) service – please switch notifications on again/g, "Gerät ist beim $1-Dienst nicht mehr angemeldet - bitte neu aktivieren"],
    [/The server cannot reach the push service: /g, "Server erreicht den Push-Dienst nicht: "],
    // wait times (pinn-dashboard.js waitText)
    [/\b1 minute\b/g, "1 Minute"],
    [/(\d+) minutes/g, "$1 Minuten"],
    [/\b1 second\b/g, "1 Sekunde"],
    [/(\d+) seconds/g, "$1 Sekunden"],
];
// German readers: English entries back to German (DE_RULES); every other language gets English (EN_RULES)
function inLanguage(text, lang) {
    const t = String(text || "");
    if (!t) return t;
    if (String(lang || "").toLowerCase().slice(0, 2) === "de") {
        let de = t;
        for (let i = 0; i < DE_RULES.length; i++) de = de.replace(DE_RULES[i][0], DE_RULES[i][1]);
        return de;
    }
    let out = t;
    for (let i = 0; i < EN_RULES.length; i++) out = out.replace(EN_RULES[i][0], EN_RULES[i][1]);
    return out.replace(/„([^“”]*)“/g, "“$1”");
}

function familiesNames() {
    const out = {};
    try { $app.findRecordsByFilter("families", "", "", 0, 0).forEach(f => { out[f.id] = f.getString("name"); }); } catch (e) { /* ignore */ }
    return out;
}

function list(e, opts) {
    const view = viewFilter(e);
    if (!view) throw new Error(srvMsg("srv.logAdminsOnly"));
    if (!findCol(COL)) return { entries: [], all: view.all, mainAdmin: require(`${__hooks}/pinn-users.js`).isMainAdmin(e) };
    const o = opts || {};
    let filter = view.filter;
    const params = Object.assign({}, view.params);
    if (o.area && AREAS.indexOf(areaOf(o.area)) >= 0) {
        filter += " && area = {:b}";
        params.b = areaOf(o.area);
    }
    const F = require(`${__hooks}/pinn-former.js`);
    const old = require(`${__hooks}/pinn-routes.js`).former(e);
    const limit = Math.max(1, Math.min(500, parseInt(o.limit, 10) || 300));
    let recs = [];
    try { recs = $app.findRecordsByFilter(COL, filter, "-last_seen", limit, 0, params); } catch (err) { recs = []; }
    const isMain = require(`${__hooks}/pinn-users.js`).isMainAdmin(e);
    const names = isMain ? familiesNames() : {};
    return {
        mainAdmin: isMain,
        all: view.all,
        entries: recs.map(r => ({
            id: r.id,
            // English values since 2.0.0; former values ("muell", "fehler" …) through a former address (pinn-routes.js)
            area: old ? F.formerValue("logArea", r.getString("area")) : r.getString("area"),
            level: old ? F.formerValue("level", r.getString("level")) : r.getString("level"),
            message: inLanguage(r.getString("message"), o.language),
            details: inLanguage(r.getString("details"), o.language),
            family: r.getString("family"),
            familyName: r.getString("family") ? (names[r.getString("family")] || "") : "",
            count: r.getInt("count") || 1,
            first: r.getString("created"),
            lastSeen: r.getString("last_seen"),
            fixed: r.getBool("fixed"),
        })),
    };
}

// Short version for Settings → System: open errors of the last 7 days and the latest entry
function short(e) {
    const view = viewFilter(e);
    if (!view) return { allowed: false };
    if (!findCol(COL)) return { allowed: true, open: 0, warnings: 0, latest: "" };
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    let open = 0, warnings = 0, newest = "";
    try {
        open = $app.findRecordsByFilter(COL, view.filter + " && level = 'error' && fixed = false && last_seen >= {:s}", "", 0, 0, Object.assign({ s: since }, view.params)).length;
        warnings = $app.findRecordsByFilter(COL, view.filter + " && level = 'warning' && last_seen >= {:s}", "", 0, 0, Object.assign({ s: since }, view.params)).length;
        const last = $app.findRecordsByFilter(COL, view.filter, "-last_seen", 1, 0, view.params);
        if (last.length) newest = last[0].getString("last_seen");
    } catch (err) { /* leave empty */ }
    return { allowed: true, open: open, warnings: warnings, latest: newest };
}

// Delete: kind = "fixed" (only ok again / warnings / notices), "all" or a single id (former values "behoben", "alle" too)
function clear(e, kind, id) {
    kind = require(`${__hooks}/pinn-former.js`).value("errorLogClear", String(kind || ""));
    const view = viewFilter(e);
    if (!view) throw new Error(srvMsg("srv.logAdminsOnly"));
    if (!findCol(COL)) return 0;
    let filter = view.filter;
    const params = Object.assign({}, view.params);
    if (id) { filter += " && id = {:id}"; params.id = String(id); }
    else if (kind === "fixed") filter += " && (fixed = true || level != 'error')";
    let n = 0;
    try {
        $app.findRecordsByFilter(COL, filter, "", 2000, 0, params).forEach(r => {
            try { $app.delete(r); n++; } catch (err) { /* ignore */ }
        });
    } catch (err) { /* ignore */ }
    return n;
}

// At night: delete old entries, limit the total number
function cleanup() {
    if (!findCol(COL)) return;
    try {
        const limit = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
        $app.db().newQuery("DELETE FROM `" + COL + "` WHERE last_seen < {:g}").bind({ g: limit }).execute();
        $app.db().newQuery("DELETE FROM `" + COL + "` WHERE id NOT IN (SELECT id FROM `" + COL + "` ORDER BY last_seen DESC LIMIT " + MAX_ENTRIES + ")").execute();
    } catch (err) {
        console.log("[Error log] Tidying up failed: " + err.message);
    }
}

module.exports = {
    COL, AREAS,
    ensureSchema, entry, error, warning, info, fixed, familyOfUser,
    list, short, clear, cleanup, inLanguage,
};

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    BEREICHE: ["sync", "push", "muell", "anmeldung", "sicherheit", "system", "addons"],
    eintrag: module.exports.entry,
    fehler: module.exports.error,
    warnung: module.exports.warning,
    behoben: module.exports.fixed,
    liste: module.exports.list,
    kurz: module.exports.short,
    leeren: module.exports.clear,
    aufraeumen: module.exports.cleanup
});
