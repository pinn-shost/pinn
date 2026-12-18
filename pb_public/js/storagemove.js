/* pinn. – Device storage move to English names (js/storagemove.js, since 2.0.0)
   Classic script, loaded first in the <head> of index.html (before js/idlemode.js), so it runs before any other
   app file reads localStorage or sessionStorage.
   Until 2.0.0 most keys on the device had German names (pinn.sprache, pinn.kassen …) and some stored objects
   German property names (familie, stand, stil …). On every start this file
     1. moves keys with a former name to the English name (localStorage and sessionStorage) and removes the former
        key – if both exist, the English one wins,
     2. turns the stored objects into their English form (only when they still have the former form, so a second
        run changes nothing; an older app window that wrote the former form again is caught on the next start).
   IndexedDB and Cache Storage are moved where they are used (js/documents.js, js/birthdays.js,
   js/dashboardbackground.js, js/offline.js), because they only work asynchronously.
   window.PINN_STORAGE_MOVE lists the names (for tests and the migration table of add-on developers).
   New code: only English names and properties. Never add a key here that is still in use. */

(function () {
  'use strict';

  // former key -> English key (exact match)
  var KEYS = {
    'pinn.sprache': 'pinn.language',
    'pinn.sprache.reload': 'pinn.language.reload',
    'pinn.sprachen.alle': 'pinn.languages.all',
    'pinn.wohnform': 'pinn.livingType',
    'pinn.wohnform.reload': 'pinn.livingType.reload',
    'pinn.schulferien': 'pinn.schoolHolidays',
    'pinn.menuesperre': 'pinn.menuLock',
    'pinn.menuesperre.weg': 'pinn.menuLock.away',
    'pinn.fortsetzen': 'pinn.resume',
    'pinn.kassenbon.vorrat': 'pinn.receipt.pantry',
    'pinn.finanzen.dokumente': 'pinn.finance.documents',
    'pinn.finanzen.queue': 'pinn.finance.queue',
    'pinn.finanzen.cache': 'pinn.finance.cache',
    'pinn.finanzen.tab': 'pinn.finance.tab',
    'pinn.sosGesehen': 'pinn.sosSeen',
    'pinn.reisewetter': 'pinn.tripWeather',
    'pinn.bereiche': 'pinn.areas',
    'pinn.bereiche.offen': 'pinn.areas.pending',
    'pinn.dokumente': 'pinn.documents',
    'pinn.hilfe.modus': 'pinn.help.mode',
    'pinn.geraetId': 'pinn.deviceId',
    'pinn.pushGewuenscht': 'pinn.pushWanted',
    'pinn.pushEinstellungen': 'pinn.pushSettings',
    'pinn.aufgabenCache': 'pinn.taskCache',
    'pinn.muell': 'pinn.waste',
    'pinn.einrichtung.spaeter': 'pinn.setup.later',
    'pinn.einrichtung.schritt': 'pinn.setup.step',
    'pinn.menueleiste.namen': 'pinn.menuBar.names',
    'pinn.zeitSync': 'pinn.timeSync',
    'pinn.entsperren': 'pinn.unlock',
    'pinn.entsperren.weg': 'pinn.unlock.away',
    'pinn.entsperren.pin': 'pinn.unlock.pin',
    'pinn.zuhause': 'pinn.home',
    'pinn.buchimport.regeln': 'pinn.bankImport.rules',
    'pinn.wetterVorschau': 'pinn.weatherForecast',
    'pinn.saison': 'pinn.season',
    'pinn.saison.santa': 'pinn.season.santa',
    'pinn.saison.teile': 'pinn.season.parts',
    'pinn.hinweise.gelesen': 'pinn.notices.seen',
    'pinn.hinweise.ausgeblendet': 'pinn.notices.hidden',
    'pinn.hinweise.heimwegeWeg': 'pinn.notices.waysHomeHidden',
    'pinn.hinweise.familie': 'pinn.notices.family',
    'pinn.banner.bilder': 'pinn.banner.images',
    'pinn.geburtstagGezeigt': 'pinn.birthdayShown',
    'pinn.erweiterungen': 'pinn.extensions',
    'pinn.erweiterungen.geloescht': 'pinn.extensions.deleted',
    'pinn.erweiterungen.hinweise': 'pinn.extensions.notices',
    'pinn.kurse.cache': 'pinn.quotes.cache',
    'pinn.listen.wichtigOben': 'pinn.lists.importantTop',
    'pinn.protokollGesehen': 'pinn.errorLogSeen',
    'pinn.kassen': 'pinn.funds',
    'pinn.kassen.pending': 'pinn.funds.pending',
    'pinnRecipeKi': 'pinn.recipeAi'
  };
  // former prefix -> English prefix (the rest of the key is kept: profile ID, family ID …)
  var PREFIXES = [
    ['pinn.hilfe.tour.', 'pinn.help.tour.'],
    ['pinn.ausblick.', 'pinn.outlook.'],
    ['pinn.serien.', 'pinn.streaks.'],
    ['pinn.kassen.rettung.', 'pinn.funds.rescue.']
  ];
  // former keys without a successor (left over by older versions)
  var DROP_PREFIXES = ['pinn.geburtstage.'];

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  // { familie: … } -> { family: … } (the English property wins)
  function family(o) {
    if (!isObj(o) || !Object.prototype.hasOwnProperty.call(o, 'familie')) return o;
    if (!Object.prototype.hasOwnProperty.call(o, 'family')) o.family = o.familie;
    delete o.familie;
    return o;
  }
  function rename(o, map) {
    if (!isObj(o)) return o;
    Object.keys(map).forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) return;
      if (!Object.prototype.hasOwnProperty.call(o, map[k])) o[map[k]] = o[k];
      delete o[k];
    });
    return o;
  }

  // English key -> function(parsed value) returning the English form (JSON values only)
  var CONTENT = {
    'pinn.areas': family,
    'pinn.areas.pending': function (v) { if (isObj(v)) Object.keys(v).forEach(function (n) { family(v[n]); }); return v; },
    'pinn.finance.documents': family,
    // expenses: "kasse" -> "fund"
    'pinn.finance.cache': function (v) { family(v); if (v && Array.isArray(v.list)) v.list.forEach(function (x) { rename(x, { kasse: 'fund' }); }); return v; },
    'pinn.finance.queue': function (v) { family(v); if (v && Array.isArray(v.ops)) v.ops.forEach(function (op) { if (op && isObj(op.data)) rename(op.data, { kasse: 'fund' }); }); return v; },
    // funds: "art" -> "kind" with English values
    'pinn.funds': function (v) {
      if (v && Array.isArray(v.list)) v.list.forEach(function (k) { rename(k, { art: 'kind' }); if (k && FUND_KINDS[k.kind]) k.kind = FUND_KINDS[k.kind]; });
      return v;
    },
    'pinn.documents': family,
    'pinn.taskCache': family,
    'pinn.profileCache': family,
    // notices of the family: { family, user, list: [notice], seenAt, hidden }
    'pinn.notices.family': function (v) {
      family(v);
      if (v && Array.isArray(v.list)) v.list.forEach(function (n) { rename(n, NOTICE_KEYS); });
      return v;
    },
    'pinn.dashboard': family,
    // banners: { f, list: { <key>: { art, pos, stand, bild } } } and pictures { f, list: { <key>: { stand, bild } } }
    'pinn.banner': function (v) {
      if (v && isObj(v.list)) Object.keys(v.list).forEach(function (k) { rename(v.list[k], { art: 'kind', stand: 'revision', bild: 'image' }); });
      return v;
    },
    'pinn.banner.images': function (v) {
      if (v && isObj(v.list)) Object.keys(v.list).forEach(function (k) { rename(v.list[k], { stand: 'revision', bild: 'image' }); });
      return v;
    },
    'pinn.dashBg': function (v) { return rename(family(v), { stand: 'revision', stil: 'style', bild: 'image' }); },
    'pinn.outbox': function (v) {
      if (!Array.isArray(v)) return v;
      v.forEach(function (op) { family(op); if (op && isObj(op.data)) rename(op.data, { neu: 'new' }); });
      return v;
    }
  };
  var NOTICE_KEYS = { art: 'kind', ziel: 'target', typ: 'type', wer: 'who', mitglied: 'member', titel: 'title', anzahl: 'count', eintraege: 'entries', zeit: 'time' };
  var FUND_KINDS = { haushalt: 'household', privat: 'private', gemeinsam: 'shared', familie: 'family' };
  // the calendar file can be large: only parse it when it still starts with the former property
  var CONTENT_PREFIX = { 'pinn.icsCache': '{"familie":' };
  // outlook "seen" per profile: { woche, monat, <add-on kind>, offen: { <kind>: key } } -> { week, month, …, open }
  var CONTENT_PREFIX_KEYS = [['pinn.outlook.', function (v) {
    rename(v, { woche: 'week', monat: 'month', offen: 'open' });
    if (v && isObj(v.open)) rename(v.open, { woche: 'week', monat: 'month' });
    return v;
  }]];

  function contentFor(key) {
    if (CONTENT[key]) return CONTENT[key];
    if (CONTENT_PREFIX[key]) return family;
    for (var i = 0; i < CONTENT_PREFIX_KEYS.length; i++) if (key.indexOf(CONTENT_PREFIX_KEYS[i][0]) === 0) return CONTENT_PREFIX_KEYS[i][1];
    return null;
  }
  function convert(key, raw) {
    var fn = contentFor(key);
    if (!fn || raw == null) return raw;
    if (CONTENT_PREFIX[key] && raw.indexOf(CONTENT_PREFIX[key]) !== 0) return raw;
    if (!CONTENT_PREFIX[key] && raw.indexOf('"familie"') === -1 && !/"(neu|stand|stil|bild|woche|monat|jahr|offen|kasse|art|zeit)"/.test(raw)) return raw;
    try { return JSON.stringify(fn(JSON.parse(raw))); } catch (e) { return raw; }
  }
  function newName(k) {
    if (Object.prototype.hasOwnProperty.call(KEYS, k)) return KEYS[k];
    for (var i = 0; i < PREFIXES.length; i++) {
      var p = PREFIXES[i];
      if (k.indexOf(p[0]) === 0) {
        var rest = k.slice(p[0].length);
        if (p[0] === 'pinn.kassen.rettung.') rest = rest.replace(/\.fertig$/, '.done');
        return p[1] + rest;
      }
    }
    return '';
  }

  function move(store) {
    if (!store) return;
    var all = [];
    for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k) all.push(k); }
    all.forEach(function (k) {
      if (DROP_PREFIXES.some(function (p) { return k.indexOf(p) === 0; })) { store.removeItem(k); return; }
      var n = newName(k);
      if (n) {
        if (store.getItem(n) == null) store.setItem(n, convert(n, store.getItem(k)));
        store.removeItem(k);
        return;
      }
      var raw = store.getItem(k);
      var c = convert(k, raw);
      if (c !== raw) store.setItem(k, c);
    });
  }

  try { move(window.localStorage); } catch (e) { /* storage not available (private mode) – nothing to move */ }
  try { move(window.sessionStorage); } catch (e) { /* storage not available */ }

  window.PINN_STORAGE_MOVE = { keys: KEYS, prefixes: PREFIXES, dropped: DROP_PREFIXES };
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('storagemove');
