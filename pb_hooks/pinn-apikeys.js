/* pinn. – keys of the API (since 2.0.0, stage E2). The ONE table of former (German) object keys of route answers and
   requests -> English keys. This exact file exists twice: pb_public/js/apikeys.js (app) and pb_hooks/pinn-apikeys.js
   (server) – check-keys.js makes sure both are byte-identical.
   - Server, requests: toNew(body) – a former key becomes the English one (both names are accepted at every address;
     when a request has both, the English key wins). Only the top level: nested request data is read by the module.
   - Server, answers built from data the server keeps with former keys (no user data inside): deepNew(answer).
   - Server, answers: withFormer(answer) – for a FORMER route address or a request without "X-Pinn-Api: 2"
     (pb_hooks/pinn-routes.js former()) every English key of the table gets its former key next to it (deep copy), so
     older app windows and add-ons not adapted to 2.0 find what they read before.
   - App: formerGetters(answer) – apiFetch adds the former keys as hidden getters (not enumerable: JSON, Object.keys and
     storing ignore them) for add-ons that still read e.g. answer.liste. The core reads the English keys only;
     PINN_FORMER_READS lists the former keys that were read (tests).
   Values below OPAQUE keys are user data or have their own translation (area data, design values, push settings,
   manifests, files) – nothing below them is touched.
   A few former keys point elsewhere in the table (e.g. "kalender" -> "calendars", "von" -> "from"): an answer that used
   them with another meaning passes its own map to withFormer/formerGetters (third argument "more", e.g. { calendar:
   "kalender" }) – since stage E2b for the waste calendar, SOS, residence/weather and smart home.
   New route: English keys only, nothing to add here. A key renamed later: add "former": "new" below. */
(function (root) {
  'use strict';
  var KEYS = {
    "ab": "from",
    "abgebaut": "retired",
    "abgemeldet": "signedOut",
    "abruf": "fetched",
    "abrufAnzahl": "fetchCount",
    "adresse": "address",
    "aenderung": "changes",
    "akku": "battery",
    "aktion": "action",
    "aktionen": "actions",
    "aktiv": "active",
    "aktuell": "current",
    "aktuellOhneSitzung": "currentWithoutSession",
    "alle": "all",
    "alleErledigt": "allDone",
    "alt": "old",
    "an": "on",
    "anbieter": "provider",
    "anzahl": "count",
    "anzeigen": "show",
    "art": "kind",
    "arten": "kinds",
    "aufgabe": "task",
    "aufgaben": "tasks",
    "ausgabe": "expense",
    "ausgaben": "expenses",
    "ausgeblendet": "hidden",
    "ausgelassen": "omitted",
    "ausserhalb": "outOfRange",
    "ausstehend": "pending",
    "auswahl": "selection",
    "behoben": "fixed",
    "belegt": "busy",
    "belegtMit": "busyWith",
    "benutzer": "user",
    "bereich": "area",
    "bereiche": "areas",
    "bereit": "ready",
    "besitzer": "owner",
    "betrieb": "runtime",
    "bild": "image",
    "bis": "until",
    "bisVorhersage": "forecastUntil",
    "boeen": "gusts",
    "brief": "letter",
    "bundesland": "state",
    "bundeslandName": "stateName",
    "darf": "allowed",
    "darfAendern": "canEdit",
    "datei": "file",
    "dateien": "files",
    "dateiname": "fileName",
    "daten": "data",
    "datensaetze": "records",
    "datensatz": "record",
    "datentyp": "dataType",
    "datum": "date",
    "dieses": "current",
    "eigene": "own",
    "eigenes": "own",
    "eigenname": "customName",
    "eingabe": "input",
    "eingereiht": "queued",
    "eingerichtet": "configured",
    "einheit": "unit",
    "einrichtungen": "places",
    "eintraege": "entries",
    "ende": "end",
    "entitaeten": "entities",
    "entsorger": "company",
    "ergebnis": "result",
    "erkannt": "detected",
    "erlaubt": "allowedHosts",
    "erledigt": "done",
    "ersatz": "fallback",
    "erstes": "first",
    "exportiertVon": "exportedBy",
    "extern": "external",
    "externName": "externalName",
    "falsch": "wrong",
    "familie": "family",
    "familien": "families",
    "familienName": "familyName",
    "familiengruppe": "familyGroup",
    "farbe": "color",
    "fehler": "error",
    "fehlt": "missing",
    "fehlversuche": "failedAttempts",
    "feiertage": "holidays",
    "feld": "field",
    "felder": "fields",
    "ferien": "schoolHolidays",
    "fertig": "finished",
    "feuchte": "humidity",
    "frisch": "fresh",
    "fuer": "usedBy",
    "geaendert": "changed",
    "gebunden": "bound",
    "gef": "feels",
    "gefMax": "feelsMax",
    "gefMin": "feelsMin",
    "gefunden": "found",
    "geloescht": "deleted",
    "genau": "accuracy",
    "genug": "limitReached",
    "geprueft": "checked",
    "geraet": "device",
    "geraete": "devices",
    "gesehen": "seen",
    "gesetzt": "isSet",
    "gespeichert": "saved",
    "gesperrt": "locked",
    "gestartet": "started",
    "geteilt": "shared",
    "gleich": "same",
    "groesse": "size",
    "grund": "reason",
    "haNetz": "haNetwork",
    "hatte": "wasOn",
    "hauptadmin": "mainAdmin",
    "haushaltskasse": "householdFund",
    "heimwege": "waysHome",
    "herkunft": "origin",
    "heute": "today",
    "hilfsIp": "helperIp",
    "hintergrund": "background",
    "hinweis": "hint",
    "hinweise": "notices",
    "installiert": "installed",
    "intern": "internal",
    "jahr": "year",
    "jahre": "years",
    "jetzt": "current",
    "kalender": "calendars",
    "karte": "interface",
    "kasse": "fund",
    "kassen": "funds",
    "katalog": "catalog",
    "kategorie": "category",
    "kategorien": "categories",
    "keinOrt": "noPlace",
    "keine": "none",
    "ki": "ai",
    "kinder": "children",
    "kinderseite": "kidsPage",
    "klasse": "schoolClass",
    "konten": "accounts",
    "konto": "account",
    "kurse": "quotes",
    "kurz": "short",
    "kurzbefehl": "shortcut",
    "laeden": "shops",
    "land": "country",
    "lauf": "run",
    "laufInfo": "runInfo",
    "letzte": "last",
    "letzter": "last",
    "liste": "list",
    "marke": "brand",
    "masse": "measures",
    "mein": "mine",
    "meldung": "message",
    "menge": "quantity",
    "mit": "withDeps",
    "mitglied": "member",
    "mitglieder": "members",
    "modell": "model",
    "monat": "month",
    "muell": "waste",
    "nachricht": "notification",
    "naechste": "next",
    "naechster": "next",
    "netz": "network",
    "neu": "new",
    "neuer": "newer",
    "neueste": "latest",
    "neustart": "restart",
    "neustartNoetig": "restartNeeded",
    "nichtEnthalten": "notIncluded",
    "notizen": "notes",
    "nummer": "number",
    "nurLesen": "readOnly",
    "nurPush": "pushOnly",
    "nurZone": "zoneOnly",
    "offen": "open",
    "offenAnzeigen": "showOpen",
    "ohneSitzung": "noSession",
    "optionen": "options",
    "ordner": "folders",
    "ort": "city",
    "packung": "pack",
    "passwort": "password",
    "pflanzen": "plants",
    "pflicht": "required",
    "plz": "postcode",
    "privat": "private",
    "profile": "profiles",
    "quelle": "source",
    "quellen": "sources",
    "raeume": "rooms",
    "raeumeFehler": "roomsError",
    "raum": "room",
    "regeln": "rules",
    "regenStd": "rainHours",
    "rezept": "recipe",
    "rezeptId": "recipeId",
    "rezepte": "recipes",
    "rhythmus": "rhythm",
    "richtung": "direction",
    "rohtyp": "rawType",
    "rolle": "role",
    "sammlung": "collection",
    "sammlungen": "collections",
    "schlange": "queue",
    "schluessel": "key",
    "schritt": "step",
    "seit": "since",
    "seiten": "pages",
    "sekunden": "seconds",
    "sensoren": "sensors",
    "sicherung": "backup",
    "sicherungen": "backups",
    "sitzungen": "sessions",
    "sofort": "now",
    "sonne": "sun",
    "sperre": "lock",
    "sprache": "language",
    "stand": "revision",
    "standard": "isDefault",
    "sterne": "stars",
    "stil": "style",
    "strasse": "street",
    "stufe": "level",
    "stunden": "hours",
    "stundenplan": "timetable",
    "systemrechte": "systemRights",
    "tage": "days",
    "teile": "parts",
    "temperatur": "temperature",
    "tempo": "speed",
    "termine": "events",
    "titel": "title",
    "treffer": "results",
    "typ": "type",
    "ueberholt": "superseded",
    "uebernommen": "applied",
    "uebersprungen": "skipped",
    "uhrzeit": "clock",
    "umfang": "scope",
    "ungueltig": "invalid",
    "unsicher": "uncertain",
    "unveraendert": "unchanged",
    "verbunden": "connected",
    "verfuegbar": "available",
    "vergangen": "past",
    "verpasst": "missed",
    "verschickt": "sent",
    "verwaist": "orphaned",
    "verzoegert": "delayed",
    "vollstaendig": "complete",
    "von": "from",
    "vorab": "prerelease",
    "vorabStand": "prereleaseState",
    "vorbei": "over",
    "vorher": "previous",
    "warnung": "warning",
    "warnungen": "warnings",
    "wartend": "waiting",
    "wartung": "maintenance",
    "wasser": "water",
    "wechsel": "transitions",
    "weg": "removed",
    "weiterleitung": "redirectUri",
    "wer": "who",
    "wert": "value",
    "werte": "values",
    "wiederhergestellt": "restored",
    "wo": "where",
    "woche": "week",
    "wochen": "weeks",
    "wohnform": "housing",
    "zaehler": "meter",
    "zaehlerSeit": "countsSince",
    "zahlenAnzeigen": "showCounts",
    "zeit": "time",
    "ziel": "target",
    "zuAlt": "tooOld",
    "zuhause": "home",
    "zuletzt": "lastSeen",
    "zusatz": "addition",
    "zustand": "state"
  };
  // Keys whose values are never converted (user data, data with its own translation, maps keyed by names or ids)
  var OPAQUE = ["data", "values", "settings", "manifest", "requires", "name", "text", "client", "style", "records", "meta",
    "localStorage", "permissions"];

  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var opaque = {};
  OPAQUE.forEach(function (k) { opaque[k] = true; });
  // English key -> former keys (one English key may stand for more than one former key)
  var FORMER = {};
  Object.keys(KEYS).forEach(function (k) { (FORMER[KEYS[k]] = FORMER[KEYS[k]] || []).push(k); });
  Object.keys(KEYS).forEach(function (k) { if (own(opaque, KEYS[k])) opaque[k] = true; });

  function isList(v) { return Array.isArray(v); }
  // Plain objects only – never objects of the server runtime (records, responses) or of the browser
  function isPlain(v) {
    if (!v || typeof v !== 'object' || isList(v)) return false;
    var p = Object.getPrototypeOf(v);
    return p === Object.prototype || p === null;
  }

  // Request -> English keys (top level). Returns a copy; anything that is not a plain object stays as it is.
  function toNew(body) {
    if (!body || typeof body !== 'object' || isList(body)) return body;
    var out = {};
    var keys = Object.keys(body);
    keys.forEach(function (k) {
      var n = own(KEYS, k) ? KEYS[k] : k;
      if (n !== k && keys.indexOf(n) >= 0) return;   // the English key was sent as well: it wins
      out[n] = body[k];
    });
    return out;
  }

  // Deep copy with English keys – only for answers that hold no user data (e.g. the system status, whose parts the
  // server keeps with their former keys)
  function deepNew(v, depth) {
    depth = depth || 0;
    if (depth > 12) return v;
    if (isList(v)) return v.map(function (x) { return deepNew(x, depth + 1); });
    if (!isPlain(v)) return v;
    var out = toNew(v);
    Object.keys(out).forEach(function (k) { if (!own(opaque, k)) out[k] = deepNew(out[k], depth + 1); });
    return out;
  }

  // Former keys of an English key: those of the table plus, for one answer, its own (more = { english: "former" | [former …] }
  // – for keys whose former name points elsewhere in the table, e.g. the waste calendar "calendar" was "kalender",
  // which the table keeps for "calendars")
  function formersOf(k, more) {
    var list = own(FORMER, k) ? FORMER[k] : [];
    if (more && own(more, k)) list = list.concat(isList(more[k]) ? more[k] : [more[k]]);
    return list;
  }

  // Answer -> copy in which every English key of the table also carries its former key(s)
  function withFormer(v, depth, more) {
    depth = depth || 0;
    if (depth > 12) return v;
    if (isList(v)) return v.map(function (x) { return withFormer(x, depth + 1, more); });
    if (!isPlain(v)) return v;
    var out = {};
    Object.keys(v).forEach(function (k) {
      out[k] = own(opaque, k) ? v[k] : withFormer(v[k], depth + 1, more);
    });
    Object.keys(v).forEach(function (k) {
      formersOf(k, more).forEach(function (f) { if (!own(out, f)) out[f] = out[k]; });
    });
    return out;
  }

  // App (and server modules called by add-ons): adds the former keys as hidden getters (in place) – for add-ons that
  // read answers with the former keys
  var reads = {};
  function formerGetters(v, depth, more) {
    depth = depth || 0;
    if (depth > 12 || !v || typeof v !== 'object') return v;
    if (isList(v)) { v.forEach(function (x) { formerGetters(x, depth + 1, more); }); return v; }
    if (!isPlain(v)) return v;
    Object.keys(v).forEach(function (k) {
      if (!own(opaque, k)) formerGetters(v[k], depth + 1, more);
      formersOf(k, more).forEach(function (f) {
        if (own(v, f)) return;
        try {
          Object.defineProperty(v, f, {
            configurable: true, enumerable: false,
            get: function () { reads[f] = (reads[f] || 0) + 1; return v[k]; },
            set: function (x) { v[k] = x; },
          });
        } catch (e) { /* frozen */ }
      });
    });
    return v;
  }

  // English key of a former one (or the key itself)
  function key(k) { return own(KEYS, k) ? KEYS[k] : k; }

  var api = { KEYS: KEYS, OPAQUE: OPAQUE, FORMER: FORMER, toNew: toNew, deepNew: deepNew, withFormer: withFormer, formerGetters: formerGetters,
    key: key, reads: reads };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else if (root) {
    root.PINN_API_KEYS = api;
    root.PINN_FORMER_READS = reads;
    // Marks this file as loaded – the start check in index.html reports missing app files
    (root.PINN_PARTS = root.PINN_PARTS || []).push('apikeys');
  }
})(typeof window !== 'undefined' ? window : this);
