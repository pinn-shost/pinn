/* pinn. – text core: plural rules and filling of key-based texts
   This exact file exists twice and both copies must stay byte-identical (.github/scripts/check-lang.js checks it):
     pb_public/js/textcore.js     in the app, loaded with <script src> right before js/languages.js
     pb_hooks/pinn-textcore.js    on the server, require(`${__hooks}/pinn-textcore.js`) – no *.pb.js, so
                                  PocketBase does not run it as a hook by itself
   One table for both places: the app and the push messages of the server always choose the same plural form.
   (The browser could do this with Intl.PluralRules, the JavaScript engine of PocketBase cannot.)

   A text in a language file (pb_public/i18n/<code>.i18n.js) is either a string or an object with plural forms:
     "tasks.open": "{n} open tasks"
     "tasks.open": { "one": "{n} open task", "other": "{n} open tasks" }
   Placeholders have names: {n}, {name}, {date} … They are filled from the values given to tk(key, values).
   The plural form is chosen by the value "n" (a number or a numeric string such as "1.5").
   Plural categories follow the CLDR cardinal rules (https://cldr.unicode.org): one, few, many, other.
   FORMS lists the categories every language file has to provide for a plural text.

   New language: add a rule to RULES and its categories to FORMS – in BOTH files (copy this file over the other).
   Not included on purpose: the CLDR form "many" for round millions in fr, es, it and pt (only used for
   compact numbers like "1 million de …") – these languages use one/other here. */
(function (root) {
  'use strict';

  // i = integer digits, v = number of visible fraction digits ("1.50" → 2), n = absolute value
  function oneIfOneInt(n, i, v) { return i === 1 && v === 0 ? 'one' : 'other'; }
  function oneIfZeroOrOne(n, i) { return i === 0 || i === 1 ? 'one' : 'other'; }
  function onlyOther() { return 'other'; }

  var RULES = {
    de: oneIfOneInt,
    en: oneIfOneInt,
    it: oneIfOneInt,
    nl: oneIfOneInt,
    sv: oneIfOneInt,
    da: function (n) { return n === 1 || (n > 0 && n < 2 && n !== Math.floor(n)) ? 'one' : 'other'; },   // Danish (CLDR): 1 and decimals between 0 and 2 are singular
    nb: function (n) { return n === 1 ? 'one' : 'other'; },   // Norwegian Bokmål (CLDR): only n = 1 is singular (1.0 too)
    fi: oneIfOneInt,   // Finnish (CLDR): 1 is singular, fractions (also 1.0) are plural
    hu: function (n) { return n === 1 ? 'one' : 'other'; },   // Hungarian (CLDR): only n = 1 is singular
    tr: function (n) { return n === 1 ? 'one' : 'other'; },   // Turkish (CLDR): only 1 is singular
    es: function (n) { return n === 1 ? 'one' : 'other'; },
    fr: oneIfZeroOrOne,
    pt: oneIfZeroOrOne,          // Brazilian Portuguese (CLDR "pt"): 0 and 1 are singular
    zh: onlyOther,
    ja: onlyOther,
    ko: onlyOther,
    // Russian: 1, 21, 31 … → one · 2–4, 22–24 … → few · 0, 5–20, 25–30 … → many · fractions → other
    ru: function (n, i, v) {
      if (v !== 0) return 'other';
      var m10 = i % 10, m100 = i % 100;
      if (m10 === 1 && m100 !== 11) return 'one';
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few';
      return 'many';
    },
    // Ukrainian (CLDR): same pattern as Russian – 1, 21, 31 … → one · 2–4, 22–24 … → few · 0, 5–20, 25–30 … → many · fractions → other
    uk: function (n, i, v) {
      if (v !== 0) return 'other';
      var m10 = i % 10, m100 = i % 100;
      if (m10 === 1 && m100 !== 11) return 'one';
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few';
      return 'many';
    },
    // Polish (CLDR): 1 → one · 2–4, 22–24 … → few · 0, 5–21, 25–31 … → many · fractions → other
    pl: function (n, i, v) {
      if (v !== 0) return 'other';
      if (i === 1) return 'one';
      var m10 = i % 10, m100 = i % 100;
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few';
      return 'many';
    },
    // Czech (CLDR): 1 → one · 2–4 → few · 0, 5 and more → other · fractions: CLDR says "many", here they use "other" (like the other
    // languages without a real "many" for round numbers) – the form of "other" (genitive plural) is also used for 0 and 5+
    cs: function (n, i, v) {
      if (v !== 0) return 'other';
      if (i === 1) return 'one';
      if (i >= 2 && i <= 4) return 'few';
      return 'other';
    },
  };

  // Categories a language file must contain for every plural text
  var FORMS = {
    de: ['one', 'other'], en: ['one', 'other'], it: ['one', 'other'], es: ['one', 'other'], nl: ['one', 'other'], tr: ['one', 'other'],
    fr: ['one', 'other'], pt: ['one', 'other'],
    zh: ['other'], ja: ['other'], ko: ['other'],
    ru: ['one', 'few', 'many'],   // "other" (fractions) is optional and falls back to "few" (genitive singular)
    pl: ['one', 'few', 'many'],   // "other" (fractions) is optional and falls back to "many"
    uk: ['one', 'few', 'many'],   // "other" (fractions) is optional and falls back to "few" (genitive singular)
    sv: ['one', 'other'],
    da: ['one', 'other'],
    nb: ['one', 'other'],
    fi: ['one', 'other'],
    hu: ['one', 'other'],
    cs: ['one', 'few', 'other'],  // "other" = 0, 5 and more and fractions (genitive plural)
  };
  // Where to look when a form is missing in a text
  var FALLBACK = { ru: { other: ['few', 'many'] }, pl: { other: ['many', 'few'] }, uk: { other: ['few', 'many'] } };

  // Operands of a number: integer part, count of visible fraction digits, absolute value
  function operands(x) {
    var s = typeof x === 'number' ? String(Math.abs(x)) : String(x == null ? '' : x).trim().replace(/^[-+]/, '').replace(',', '.');
    if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') { var f = Math.abs(Number(x)) || 0; s = String(f); }
    var parts = s.split('.');
    return { n: Number(s) || 0, i: parseInt(parts[0] || '0', 10) || 0, v: parts[1] ? parts[1].length : 0 };
  }

  function base(lang) { return String(lang || '').slice(0, 2).toLowerCase(); }

  // Plural category of a number in a language ("other" for unknown languages)
  function plural(lang, x) {
    var rule = RULES[base(lang)];
    if (!rule) return 'other';
    var o = operands(x);
    return rule(o.n, o.i, o.v);
  }

  function isPlural(entry) { return !!entry && typeof entry === 'object' && !Array.isArray(entry); }

  // The string of an entry for a language and its values (chooses the plural form by values.n)
  function pick(entry, lang, vals) {
    if (!isPlural(entry)) return entry == null ? '' : String(entry);
    var cat = plural(lang, vals && vals.n != null ? vals.n : 0);
    if (typeof entry[cat] === 'string') return entry[cat];
    var fb = (FALLBACK[base(lang)] || {})[cat] || [];
    for (var i = 0; i < fb.length; i++) if (typeof entry[fb[i]] === 'string') return entry[fb[i]];
    if (typeof entry.other === 'string') return entry.other;
    for (var k in entry) if (Object.prototype.hasOwnProperty.call(entry, k) && typeof entry[k] === 'string') return entry[k];
    return '';
  }

  // Fill {name} placeholders; unknown names stay visible as {name} (easy to spot while testing)
  function fill(text, vals) {
    if (!vals) return text;
    return text.replace(/\{(\w+)\}/g, function (all, name) {
      return Object.prototype.hasOwnProperty.call(vals, name) && vals[name] != null ? String(vals[name]) : all;
    });
  }

  // The line that tells whom an appointment or a task belongs to ("Zugewiesen: Mia, Lena" – since 1.185.1 in the
  // language of the person who saves it; it is also visible in iCloud/Google). Every language is read, the old German
  // line too. [label, word for "everyone"] per language.
  var ASSIGN = {
    de: ['Zugewiesen', 'Alle'], en: ['Assigned', 'Everyone'], es: ['Asignado', 'Todos'], fr: ['Attribué', 'Tous'],
    it: ['Assegnato', 'Tutti'], pt: ['Atribuído', 'Todos'], zh: ['分配给', '所有人'], ja: ['担当', '全員'],
    ko: ['담당', '모두'], ru: ['Назначено', 'Все'], nl: ['Toegewezen', 'Iedereen'], tr: ['Atanan', 'Herkes'],
    pl: ['Przypisano', 'Wszyscy'], uk: ['Призначено', 'Усі'], cs: ['Přiřazeno', 'Všichni'], sv: ['Tilldelad', 'Alla'],
    da: ['Tildelt', 'Alle'], nb: ['Tildelt', 'Alle'], fi: ['Vastuussa', 'Kaikki'], hu: ['Felelős', 'Mindenki']
  };
  var ASSIGN_LABELS = [], ASSIGN_ALL = [];
  for (var al in ASSIGN) {
    if (!Object.prototype.hasOwnProperty.call(ASSIGN, al)) continue;
    if (ASSIGN_LABELS.indexOf(ASSIGN[al][0]) < 0) ASSIGN_LABELS.push(ASSIGN[al][0]);
    if (ASSIGN_ALL.indexOf(ASSIGN[al][1].toLowerCase()) < 0) ASSIGN_ALL.push(ASSIGN[al][1].toLowerCase());
  }
  // one line, at the start of a line: "<label>: names" (also with the full-width colon)
  var ASSIGN_RE = new RegExp('(?:^|\\n)[ \\t]*(?:' + ASSIGN_LABELS.join('|') + ')[ \\t]*[:\\uFF1A][ \\t]*([^\\n]+)', 'i');
  var ASSIGN_STRIP = new RegExp('\\n*[ \\t]*(?:' + ASSIGN_LABELS.join('|') + ')[ \\t]*[:\\uFF1A][^\\n]*', 'i');
  var assign = {
    WORDS: ASSIGN,
    // "<label>: names" in a language; names = list of labels, null/empty = everyone
    line: function (lang, names) {
      var w = ASSIGN[base(lang)] || ASSIGN.de;
      return w[0] + ': ' + (names && names.length ? names.join(', ') : w[1]);
    },
    // { found, all, names (lower case) } of a text
    parse: function (text) {
      var m = String(text || '').match(ASSIGN_RE);
      if (!m) return { found: false, all: false, names: [] };
      var names = [];
      var parts = m[1].split(/[,\uFF0C\u3001]/);
      for (var i = 0; i < parts.length; i++) { var n = parts[i].replace(/^\s+|\s+$/g, '').toLowerCase(); if (n) names.push(n); }
      var all = false;
      for (var j = 0; j < names.length; j++) if (ASSIGN_ALL.indexOf(names[j]) >= 0) all = true;
      return { found: true, all: all, names: names, raw: m[1] };
    },
    isAllWord: function (name) { return ASSIGN_ALL.indexOf(String(name || '').replace(/^\s+|\s+$/g, '').toLowerCase()) >= 0; },
    // the text without the line
    strip: function (text) { return String(text || '').replace(ASSIGN_STRIP, '').replace(/^\s+|\s+$/g, ''); }
  };

  // Who brings and who picks up (since 2.9.0), one line each in the notes of an event, so it can also be read in
  // iCloud/Google: "🚗→ Brings: Dad" and "🚗← Picks up: Mum". The label is in the language of the person who saves it,
  // only the car with the arrow is read again.
  var RIDE_MARK = { bring: '\uD83D\uDE97\u2192', pickup: '\uD83D\uDE97\u2190' };
  function rideRe(kind, flags) { return new RegExp('(^|\\n)[ \\t]*' + RIDE_MARK[kind] + '[^:\\uFF1A\\n]*[:\\uFF1A][ \\t]*([^\\n]*)', flags || ''); }
  var rides = {
    line: function (kind, label, name) { return RIDE_MARK[kind] + ' ' + label + ': ' + name; },
    // { bring, pickup } names as written ('' = nobody)
    parse: function (text) {
      var out = { bring: '', pickup: '' };
      for (var k in RIDE_MARK) {
        if (!Object.prototype.hasOwnProperty.call(RIDE_MARK, k)) continue;
        var m = rideRe(k).exec(String(text || ''));
        if (m) out[k] = m[2].replace(/^\s+|\s+$/g, '');
      }
      return out;
    },
    strip: function (text) {
      return String(text || '').replace(rideRe('bring', 'g'), '').replace(rideRe('pickup', 'g'), '').replace(/^\s+|\s+$/g, '');
    }
  };

  // Titles of automatic household tasks. The title is also the key of the rule ("household" field of the task).
  // Since 2.0.0 they are written in English; tasks created before keep their German title, so everything that looks a
  // task up by its title uses both spellings (both / variants), and the app translates both for display.
  //   waste bin:    "<icon> Take out <waste type>: <room>"     former: "<icon> <Müllart> rausbringen: <room>"
  //   cleaning:     "<category>: <room>"                       (only the stand-ins for a missing category/room differ)
  // [former German, English] per waste type ID (the IDs are those of WASTE_TYPES in the app and on the server; English
  // since 2.0.0 stage F2 – the former IDs are still understood, see vocab.js wasteKind)
  var WASTE_LABELS = {
    general: ['Restmüll', 'General waste'], organic: ['Biomüll', 'Organic waste'], paper: ['Papiermüll', 'Paper waste'],
    recycling: ['Gelber Sack', 'Recycling bag'], glass: ['Altglas', 'Waste glass']
  };
  var FORMER_WASTE_IDS = { restmuell: 'general', biomuell: 'organic', papier: 'paper', gelbersack: 'recycling', glas: 'glass' };
  var TASK_WORDS = { waste: ['Müll', 'Waste'], unknown: ['Unbekannt', 'Unknown'], cleaning: ['Reinigung', 'Cleaning'] };
  var TAKE_OUT_EN = /^(\S+) Take out (.+?): (.+)$/;
  var TAKE_OUT_DE = /^(\S+) (.+?) rausbringen: (.+)$/;
  function wasteLabel(typeId, i) {
    if (Object.prototype.hasOwnProperty.call(FORMER_WASTE_IDS, typeId)) typeId = FORMER_WASTE_IDS[typeId];
    return Object.prototype.hasOwnProperty.call(WASTE_LABELS, typeId) ? WASTE_LABELS[typeId][i] : TASK_WORDS.waste[i];
  }
  function wasteTypeOfLabel(label) {
    for (var id in WASTE_LABELS) {
      if (Object.prototype.hasOwnProperty.call(WASTE_LABELS, id) && (WASTE_LABELS[id][0] === label || WASTE_LABELS[id][1] === label)) return id;
    }
    return '';
  }
  function uniq(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) if (out.indexOf(list[i]) < 0) out.push(list[i]);
    return out;
  }
  var taskTitle = {
    WASTE_LABELS: WASTE_LABELS,
    WORDS: TASK_WORDS,
    // former = true: the German title of versions before 2.0.0. room = name of the room ('' = unknown)
    waste: function (icon, typeId, room, former) {
      var i = former ? 0 : 1;
      var r = room || TASK_WORDS.unknown[i];
      return former ? icon + ' ' + wasteLabel(typeId, 0) + ' rausbringen: ' + r : icon + ' Take out ' + wasteLabel(typeId, 1) + ': ' + r;
    },
    // label = name of the cleaning category ('' = missing)
    cleaning: function (label, room, former) {
      var i = former ? 0 : 1;
      return (label || TASK_WORDS.cleaning[i]) + ': ' + (room || TASK_WORDS.unknown[i]);
    },
    // [English, former] (one entry if both are the same)
    wasteBoth: function (icon, typeId, room) { return uniq([taskTitle.waste(icon, typeId, room), taskTitle.waste(icon, typeId, room, true)]); },
    cleaningBoth: function (label, room) { return uniq([taskTitle.cleaning(label, room), taskTitle.cleaning(label, room, true)]); },
    // A waste title of either spelling -> { icon, typeId, label, room, former } (room '' = unknown), otherwise null
    parseWaste: function (title) {
      var t = String(title || '');
      var m = TAKE_OUT_EN.exec(t);
      var former = false;
      if (!m) { m = TAKE_OUT_DE.exec(t); former = true; }
      if (!m) return null;
      var room = (m[3] === TASK_WORDS.unknown[0] || m[3] === TASK_WORDS.unknown[1]) ? '' : m[3];
      return { icon: m[1], typeId: wasteTypeOfLabel(m[2]), label: m[2], room: room, former: former };
    },
    // Every spelling a stored title may have (for looking a task up by a title the app sent): a waste title in both
    // spellings, a cleaning title with both stand-ins for a missing category or room
    variants: function (title) {
      var t = String(title || '');
      var w = taskTitle.parseWaste(t);
      if (w && (w.typeId || w.label === TASK_WORDS.waste[0] || w.label === TASK_WORDS.waste[1])) return uniq([t].concat(taskTitle.wasteBoth(w.icon, w.typeId, w.room)));
      var m = /^([^:]{1,80}): (.+)$/.exec(t);
      if (!m) return [t];
      var label = (m[1] === TASK_WORDS.cleaning[0] || m[1] === TASK_WORDS.cleaning[1]) ? '' : m[1];
      var room = (m[2] === TASK_WORDS.unknown[0] || m[2] === TASK_WORDS.unknown[1]) ? '' : m[2];
      if (label && room) return [t];
      return uniq([t].concat(taskTitle.cleaningBoth(label, room)));
    }
  };

  var api = {
    RULES: RULES,
    assign: assign,
    rides: rides,
    taskTitle: taskTitle,
    FORMS: FORMS,
    forms: function (lang) { return (FORMS[base(lang)] || ['other']).slice(); },
    plural: plural,
    isPlural: isPlural,
    pick: pick,
    fill: fill,
    // Finished text: plural form + placeholders
    text: function (entry, lang, vals) { return fill(pick(entry, lang, vals), vals); },
  };

  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else if (root) {
    root.PINN_TEXTKERN = api;
    // Marks this file as loaded – the start check in index.html reports missing app files
    (root.PINN_PARTS = root.PINN_PARTS || []).push('textcore');
  }
})(typeof window !== 'undefined' ? window : this);
