/* pinn. – Region: country, currency, number format, emergency numbers (js/region.js)
   Part of the app code that used to be an inline script in index.html. Classic script, no build step:
   it is loaded with <script src> in the <head> of index.html, at exactly the place of the former inline script, so it
   still runs while the <head> is parsed, after js/idlemode.js and the language script, before all other app files (the load order is listed in index.html
   and in pinn-setup.sh).
   Contents: window.PINN_REGION (countries, currencies, formats, money/num/parse, emergency numbers, temperature unit) and the switch of
   Intl.NumberFormat / Number.prototype.toLocaleString for German formats. Runs after the language script (i18n) and sets
   the class cur-before on <html> before the first paint. */

/* ==========================================================
   Region: country, currency, number format, emergency numbers
   ----------------------------------------------------------
   Applies per profile (Settings → Language & region) and is also remembered on the device, so that
   pinn. formats correctly right from the start. Internally pinn. always calculates with a dot as decimal
   separator; only display and input follow the chosen format.
   - Amounts: Intl.NumberFormat with German format (e.g. „de-DE“ + EUR) is switched automatically to the
     country, currency and number format – symbol in front or behind, as usual in the country.
   - Input: PINN_REGION.parse() understands comma and dot („1.234,56“, „1,234.56“, „12.99“, „5.000“).
   - Emergency numbers per country: emergency pass, SOS popup and „Ich bin unterwegs“.
   New country: one row in COUNTRIES (code, number locale, currency, police, ambulance, fire brigade,
   general emergency number or '').
   ========================================================== */
(function () {
  var KEY = 'pinn.region';
  var COUNTRIES = [
    ['DE', 'de-DE', 'EUR', '110', '112', '112', '112'],
    ['AT', 'de-AT', 'EUR', '133', '144', '122', '112'],
    ['CH', 'de-CH', 'CHF', '117', '144', '118', '112'],
    ['LI', 'de-LI', 'CHF', '117', '144', '118', '112'],
    ['LU', 'fr-LU', 'EUR', '113', '112', '112', '112'],
    ['BE', 'nl-BE', 'EUR', '101', '112', '112', '112'],
    ['NL', 'nl-NL', 'EUR', '112', '112', '112', '112'],
    ['FR', 'fr-FR', 'EUR', '17', '15', '18', '112'],
    ['MC', 'fr-MC', 'EUR', '17', '18', '18', '112'],
    ['ES', 'es-ES', 'EUR', '091', '112', '112', '112'],
    ['AD', 'ca-AD', 'EUR', '110', '118', '118', '112'],
    ['PT', 'pt-PT', 'EUR', '112', '112', '112', '112'],
    ['IT', 'it-IT', 'EUR', '113', '118', '115', '112'],
    ['MT', 'en-MT', 'EUR', '112', '112', '112', '112'],
    ['GB', 'en-GB', 'GBP', '999', '999', '999', '999'],
    ['IE', 'en-IE', 'EUR', '112', '112', '112', '112'],
    ['DK', 'da-DK', 'DKK', '112', '112', '112', '112'],
    ['NO', 'nb-NO', 'NOK', '112', '113', '110', ''],
    ['SE', 'sv-SE', 'SEK', '112', '112', '112', '112'],
    ['FI', 'fi-FI', 'EUR', '112', '112', '112', '112'],
    ['IS', 'is-IS', 'ISK', '112', '112', '112', '112'],
    ['PL', 'pl-PL', 'PLN', '997', '999', '998', '112'],
    ['CZ', 'cs-CZ', 'CZK', '158', '155', '150', '112'],
    ['SK', 'sk-SK', 'EUR', '158', '155', '150', '112'],
    ['HU', 'hu-HU', 'HUF', '107', '104', '105', '112'],
    ['SI', 'sl-SI', 'EUR', '113', '112', '112', '112'],
    ['HR', 'hr-HR', 'EUR', '192', '194', '193', '112'],
    ['RS', 'sr-Latn-RS', 'RSD', '192', '194', '193', ''],
    ['BA', 'bs-BA', 'BAM', '122', '124', '123', ''],
    ['RO', 'ro-RO', 'RON', '112', '112', '112', '112'],
    ['BG', 'bg-BG', 'EUR', '112', '112', '112', '112'],
    ['GR', 'el-GR', 'EUR', '100', '166', '199', '112'],
    ['CY', 'el-CY', 'EUR', '112', '112', '112', '112'],
    ['TR', 'tr-TR', 'TRY', '112', '112', '112', '112'],
    ['EE', 'et-EE', 'EUR', '112', '112', '112', '112'],
    ['LV', 'lv-LV', 'EUR', '110', '113', '112', '112'],
    ['LT', 'lt-LT', 'EUR', '112', '112', '112', '112'],
    ['UA', 'uk-UA', 'UAH', '102', '103', '101', '112'],
    ['RU', 'ru-RU', 'RUB', '102', '103', '101', '112'],
    ['US', 'en-US', 'USD', '911', '911', '911', '911'],
    ['CA', 'en-CA', 'CAD', '911', '911', '911', '911'],
    ['MX', 'es-MX', 'MXN', '911', '911', '911', '911'],
    ['BR', 'pt-BR', 'BRL', '190', '192', '193', ''],
    ['AR', 'es-AR', 'ARS', '911', '107', '100', ''],
    ['CL', 'es-CL', 'CLP', '133', '131', '132', ''],
    ['CO', 'es-CO', 'COP', '123', '123', '123', '123'],
    ['PE', 'es-PE', 'PEN', '105', '106', '116', ''],
    ['AU', 'en-AU', 'AUD', '000', '000', '000', '000'],
    ['NZ', 'en-NZ', 'NZD', '111', '111', '111', '111'],
    ['ZA', 'en-ZA', 'ZAR', '10111', '10177', '10177', '112'],
    ['IL', 'he-IL', 'ILS', '100', '101', '102', ''],
    ['AE', 'en-AE', 'AED', '999', '998', '997', ''],
    ['SA', 'en-SA', 'SAR', '999', '997', '998', ''],
    ['EG', 'en-EG', 'EGP', '122', '123', '180', ''],
    ['MA', 'fr-MA', 'MAD', '19', '15', '15', ''],
    ['IN', 'en-IN', 'INR', '112', '108', '101', '112'],
    ['CN', 'zh-CN', 'CNY', '110', '120', '119', ''],
    ['JP', 'ja-JP', 'JPY', '110', '119', '119', ''],
    ['KR', 'ko-KR', 'KRW', '112', '119', '119', ''],
    ['TW', 'zh-TW', 'TWD', '110', '119', '119', ''],
    ['HK', 'en-HK', 'HKD', '999', '999', '999', '999'],
    ['SG', 'en-SG', 'SGD', '999', '995', '995', ''],
    ['TH', 'th-TH', 'THB', '191', '1669', '199', ''],
    ['PH', 'en-PH', 'PHP', '911', '911', '911', '911'],
    ['ID', 'id-ID', 'IDR', '110', '118', '113', '112'],
    ['MY', 'ms-MY', 'MYR', '999', '999', '994', '999'],
    ['VN', 'vi-VN', 'VND', '113', '115', '114', ''],
  ];
  // Countries that show temperatures in Fahrenheit by default (everything else: Celsius)
  var FAHRENHEIT = ['US', 'LR', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH'];
  // Countries that show lengths in miles / feet / inches by default (everything else: metric)
  var IMPERIAL = ['US', 'GB', 'LR', 'MM'];
  // Weights / liquids / areas: US customary (gallon 3.785 l) or UK imperial (gallon 4.546 l, fuel still sold in litres), else metric
  var MASS_US = ['US', 'LR', 'MM'];
  var MASS_UK = ['GB'];
  // Additional selectable currencies (all national currencies above are included anyway)
  var EXTRA_CURRENCIES = [];
  // Number format: thousands and decimal separator (auto = as usual in the chosen country)
  var FORMATS = {
    de: { group: '.', decimal: ',', sample: '1.234,56' },
    en: { group: ',', decimal: '.', sample: '1,234.56' },
    fr: { group: '\u202f', decimal: ',', sample: '1 234,56' },
    ch: { group: '\u2019', decimal: '.', sample: '1\u2019234.56' },
    sp: { group: ' ', decimal: '.', sample: '1 234.56' },
  };
  var NF = Intl.NumberFormat.__pinnOrig || Intl.NumberFormat;   // original (in case it was already replaced)

  function findCountry(c) { for (var i = 0; i < COUNTRIES.length; i++) if (COUNTRIES[i][0] === c) return COUNTRIES[i]; return null; }
  var CURRENCIES = (function () {
    var seen = {}, out = [];
    COUNTRIES.concat(EXTRA_CURRENCIES.map(function (x) { return [null, null, x]; })).forEach(function (r) { if (!seen[r[2]]) { seen[r[2]] = 1; out.push(r[2]); } });
    return out.sort();
  })();
  function readStored() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  }
  // Country of the device: „de-AT“ → AT; language only („de“) → typical country of that language; otherwise Germany
  function deviceCountry() {
    var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < list.length; i++) {
      var m = /^[a-z]{2,3}[-_]([A-Za-z]{2})\b/.exec(String(list[i] || ''));
      if (m && findCountry(m[1].toUpperCase())) return m[1].toUpperCase();
    }
    var byLang = { de: 'DE', fr: 'FR', es: 'ES', it: 'IT', nl: 'NL', pt: 'PT', pl: 'PL', da: 'DK', sv: 'SE', nb: 'NO', fi: 'FI', cs: 'CZ', hu: 'HU', el: 'GR', tr: 'TR', ja: 'JP', zh: 'CN', ko: 'KR', ru: 'RU', uk: 'UA' };
    for (var j = 0; j < list.length; j++) { var l = String(list[j] || '').slice(0, 2).toLowerCase(); if (byLang[l]) return byLang[l]; }
    return 'DE';
  }
  // Stored selection (device "pinn.region" and personal design): English keys since 2.0.0 (stage F2c) – the former
  // ones (land, waehrung, zahlen, temperatur, laenge, masse) of an older version are still understood
  var FORMER_SET = { land: 'country', waehrung: 'currency', zahlen: 'numbers', temperatur: 'temperature', laenge: 'length', masse: 'mass' };
  function pick(o, k) {
    if (Object.prototype.propertyIsEnumerable.call(o, k)) return o[k];
    for (var f in FORMER_SET) if (FORMER_SET[f] === k && Object.prototype.propertyIsEnumerable.call(o, f)) return o[f];
    return undefined;
  }
  function cleanSettings(o) {
    o = o || {};
    var c = String(pick(o, 'country') || '').toUpperCase();
    var country = findCountry(c) ? c : '';
    var w = String(pick(o, 'currency') || '').toUpperCase();
    var currency = CURRENCIES.indexOf(w) >= 0 ? w : 'auto';
    var n = pick(o, 'numbers'), t = pick(o, 'temperature'), l = pick(o, 'length'), m = pick(o, 'mass');
    var numbers = FORMATS[n] ? n : 'auto';
    var temperature = t === 'C' || t === 'F' ? t : 'auto';
    var length = l === 'metric' || l === 'imperial' ? l : 'auto';
    var mass = m === 'metric' || m === 'us' || m === 'uk' ? m : 'auto';
    return formerNames({ country: country, currency: currency, numbers: numbers, temperature: temperature, length: length, mass: mass });
  }
  // The former keys as hidden getters (add-ons not adapted to 2.0; JSON and storing ignore them)
  function formerNames(set) {
    Object.keys(FORMER_SET).forEach(function (f) {
      try {
        Object.defineProperty(set, f, { configurable: true, enumerable: false,
          get: function () { return this[FORMER_SET[f]]; }, set: function (v) { this[FORMER_SET[f]] = v; } });
      } catch (e) { /* frozen */ }
    });
    return set;
  }

  // Compute the complete settings of a country/format (without the replaced formatters)
  function partsOf(nf, v) { try { return nf.formatToParts(v); } catch (e) { return []; } }
  function localeOf(row) {
    var loc = row[1] + '-u-nu-latn';
    try { new NF(loc); } catch (e) { loc = row[1]; }
    return loc;
  }
  function currencyNF(loc, cur) {
    try { return new NF(loc, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }); }
    catch (e) { return new NF(loc, { style: 'currency', currency: cur }); }
  }
  function compute(set) {
    var row = findCountry(set.country) || findCountry(deviceCountry()) || COUNTRIES[0];
    var loc = localeOf(row);
    var cur = set.currency !== 'auto' ? set.currency : row[2];
    var g = '.', d = ',';
    partsOf(new NF(loc, { minimumFractionDigits: 2, useGrouping: true }), 1234567.5).forEach(function (p) {
      if (p.type === 'group') g = p.value;
      if (p.type === 'decimal') d = p.value;
    });
    var over = FORMATS[set.numbers] || null;
    if (over) { g = over.group; d = over.decimal; }
    if (d !== ',' && d !== '.') d = '.';
    var mnf = currencyNF(loc, cur);
    var nk = 2;
    try { nk = mnf.resolvedOptions().maximumFractionDigits; } catch (e) { nk = 2; }
    var sym = cur, front = false, sawNum = false;
    partsOf(mnf, 1).forEach(function (p) {
      if (p.type === 'integer') sawNum = true;
      if (p.type === 'currency') { sym = p.value; front = !sawNum; }
    });
    var tUnit = set.temperature === 'C' || set.temperature === 'F' ? set.temperature : (FAHRENHEIT.indexOf(row[0]) >= 0 ? 'F' : 'C');
    var lUnit = set.length === 'metric' || set.length === 'imperial' ? set.length : (IMPERIAL.indexOf(row[0]) >= 0 ? 'imperial' : 'metric');
    var mUnit = set.mass === 'metric' || set.mass === 'us' || set.mass === 'uk' ? set.mass : (MASS_US.indexOf(row[0]) >= 0 ? 'us' : (MASS_UK.indexOf(row[0]) >= 0 ? 'uk' : 'metric'));
    return {
      tempUnit: tUnit, lenUnit: lUnit, massUnit: mUnit,
      row: row, locale: loc, currency: cur, group: g, decimal: d, override: over, digits: nk, symbol: sym, before: front,
      emergency: emergencyOf(row),
    };
  }
  // Emergency numbers of a country row (English keys since 2.0.3; the former keys polizei/rettung/feuer/allgemein stay readable as
  // hidden getters for add-ons not adapted to 2.0)
  function emergencyOf(row) {
    var o = { police: row[3], rescue: row[4], fire: row[5], general: row[6] || '' };
    [['polizei', 'police'], ['rettung', 'rescue'], ['feuer', 'fire'], ['allgemein', 'general']].forEach(function (p) {
      Object.defineProperty(o, p[0], { get: function () { return o[p[1]]; }, enumerable: false });
    });
    return o;
  }
  function sameSet(a, b) { return a.country === b.country && a.currency === b.currency && a.numbers === b.numbers && a.temperature === b.temperature && a.length === b.length && a.mass === b.mass; }

  var stored = cleanSettings(readStored());
  var C = compute(stored);
  if (!stored.country) stored.country = C.row[0];

  function relabel(nf) {
    if (!C.override) return nf;
    var fp = nf.formatToParts.bind(nf);
    try {
      Object.defineProperty(nf, 'format', {
        configurable: true,
        value: function (v) { return fp(v).map(function (p) { return p.type === 'decimal' ? C.decimal : p.type === 'group' ? C.group : p.value; }).join(''); },
      });
    } catch (e) { /* keeps the country format */ }
    return nf;
  }
  function isDe(l) {
    if (typeof l === 'string') return /^de(-|$)/i.test(l);
    return Array.isArray(l) && typeof l[0] === 'string' && /^de(-|$)/i.test(l[0]);
  }
  // Formatter in the country or chosen format; EUR becomes the chosen currency
  function makeNF(o) {
    var opt = o ? Object.assign({}, o) : {};
    if (opt.currency && String(opt.currency).toUpperCase() === 'EUR') opt.currency = C.currency;
    if (opt.style === 'currency' && !opt.currencyDisplay) {
      try { return relabel(new NF(C.locale, Object.assign({}, opt, { currencyDisplay: 'narrowSymbol' }))); } catch (e) { /* old browser */ }
    }
    return relabel(new NF(C.locale, opt));
  }
  function PinnNumberFormat(l, o) {
    if (isDe(l)) { try { return makeNF(o); } catch (e) { /* normal below */ } }
    return new NF(l, o);
  }
  PinnNumberFormat.prototype = NF.prototype;
  PinnNumberFormat.supportedLocalesOf = NF.supportedLocalesOf;
  PinnNumberFormat.__pinnOrig = NF;
  try { Intl.NumberFormat = PinnNumberFormat; } catch (e) { /* not overwritable */ }
  var numTL = Number.prototype.toLocaleString.__pinnOrig || Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function (l, o) {
    if (isDe(l)) { try { return makeNF(o).format(Number(this)); } catch (e) { /* normal below */ } }
    return numTL.call(this, l, o);
  };
  Number.prototype.toLocaleString.__pinnOrig = numTL;

  function inputNum(v, dec) {
    if (v === '' || v == null || !isFinite(Number(v))) return '';
    var x = Number(v);
    var s = dec == null ? String(Math.round(x * 1000) / 1000) : x.toFixed(dec);
    return s.replace('.', C.decimal);
  }
  // Number from an input: comma or dot, thousands separators, currency signs and spaces allowed
  function parse(str) {
    var s = String(str == null ? '' : str).replace(/[\u2212\u2013\u2014]/g, '-');
    s = s.replace(/[\s\u00a0\u202f'\u2019\u00b4`]/g, '').replace(/[^\d.,\-]/g, '');
    if (!s || !/\d/.test(s)) return NaN;
    var neg = s.indexOf('-') >= 0;
    s = s.replace(/-/g, '');
    var lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc >= 0 && ld >= 0) {
      var dec = lc > ld ? ',' : '.';
      s = s.split(dec === ',' ? '.' : ',').join('').replace(dec, '.');
      if (s.split('.').length > 2) return NaN;
    } else if (lc >= 0 || ld >= 0) {
      var sep = lc >= 0 ? ',' : '.';
      var cnt = s.split(sep).length - 1;
      if (cnt > 1) s = s.split(sep).join('');
      else if (sep !== C.decimal && /^\d{1,3}[.,]\d{3}$/.test(s)) s = s.replace(sep, ''); // „5.000“ or „5,000“ = thousands
      else s = s.replace(sep, '.');
    }
    var v = Number(s);
    if (!isFinite(v)) return NaN;
    return neg ? -v : v;
  }
  function nameOf(type, code) {
    var loc = (window.PINN_I18N && PINN_I18N.language && PINN_I18N.language.locale) || 'en-GB';
    try { return new Intl.DisplayNames([loc], { type: type }).of(code) || code; } catch (e) { return code; }
  }
  function flag(code) {
    try { return String.fromCodePoint(0x1F1E6 + code.charCodeAt(0) - 65, 0x1F1E6 + code.charCodeAt(1) - 65); } catch (e) { return ''; }
  }
  // Values for the personal design (English keys since 2.0.0, stage F2c – pinn-vocab.js DESIGN knows the former ones)
  function valuesOf(set) {
    var x = compute(set);
    return {
      country: x.row[0], currency: set.currency, numbers: set.numbers, temperature: set.temperature, tempUnit: x.tempUnit, length: set.length, lengthUnit: x.lenUnit, mass: set.mass, massUnit: x.massUnit,
      moneySymbol: x.symbol, moneyBefore: x.before, moneyDecimal: x.decimal, moneyGroup: x.group, moneyDigits: x.digits,
      emergencyPolice: x.emergency.police, emergencyRescue: x.emergency.rescue, emergencyFire: x.emergency.fire,
    };
  }

  window.PINN_REGION = {
    COUNTRIES: COUNTRIES, CURRENCIES: CURRENCIES, FORMATS: FORMATS,
    // country code ("land" = former name, still read by add-ons not adapted to 2.0; country() looks up a country row)
    countryCode: C.row[0], land: C.row[0], currency: C.currency, locale: C.locale,
    decimal: C.decimal, group: C.group, symbol: C.symbol, symbolBefore: C.before, digits: C.digits,
    // emergency numbers { police, rescue, fire, general } ("notruf" = former name with the former keys, add-ons not adapted to 2.0)
    emergency: C.emergency, notruf: C.emergency,
    // Temperature unit shown in the app: 'C' or 'F' (pinn. always calculates in °C internally)
    tempUnit: C.tempUnit, FAHRENHEIT: FAHRENHEIT,
    // Length system shown in the app: 'metric' or 'imperial' (pinn. always stores and calculates metric)
    lenUnit: C.lenUnit, IMPERIAL: IMPERIAL, massUnit: C.massUnit, MASS_US: MASS_US, MASS_UK: MASS_UK,
    // Selection stored on this device (country, currency = code or 'auto', numbers = format or 'auto', temperature, length, mass)
    stored: function () { var s = cleanSettings(readStored()); if (!s.country) s.country = C.row[0]; return s; },
    // Remember the selection. true = differs from the one currently shown (pinn. has to reload)
    save: function (o) {
      var next = cleanSettings(o);
      if (!next.country) next.country = C.row[0];
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* private/full */ }
      return !sameSet(next, stored);
    },
    // Reload so the new selection applies everywhere (at most once per selection – no loop)
    reload: function () {
      var want = JSON.stringify(cleanSettings(readStored()));
      try {
        if (sessionStorage.getItem('pinn.region.reload') === want) return false;
        sessionStorage.setItem('pinn.region.reload', want);
      } catch (e) { return false; }
      location.reload();
      return true;
    },
    // Values for the profile (the server uses them for amounts in push messages and the emergency numbers)
    values: function (set) { return valuesOf(cleanSettings(set || readStored())); },
    // former name of values() (add-ons not adapted to 2.0)
    werte: function (set) { return valuesOf(cleanSettings(set || readStored())); },
    preview: function (set) {
      var x = compute(cleanSettings(set));
      var mnf = currencyNF(x.locale, x.currency);
      var money = partsOf(mnf, 1234.56).map(function (p) { return p.type === 'decimal' ? x.decimal : p.type === 'group' ? x.group : p.value; }).join('');
      return { money: money, emergency: x.emergency, currency: x.currency, row: x.row, tempUnit: x.tempUnit };
    },
    numSample: function (country) {
      var row = findCountry(country) || C.row;
      return partsOf(new NF(localeOf(row), { minimumFractionDigits: 2, useGrouping: true }), 1234.56).map(function (p) { return p.value; }).join('');
    },
    // Unit signs in the chosen language: „l/100 km“ → „л/100 км“ (texts unit.* in i18n/<code>.i18n.js; other languages keep the Latin signs).
    // Only for pure unit strings (never whole sentences): a sign counts only when no letter, digit, ² or ³ is next to it.
    unit: function (s) {
      var K = { 'km/h': 'unit.kmh', kWh: 'unit.kWh', km: 'unit.km', cm: 'unit.cm', mm: 'unit.mm', kg: 'unit.kg', 'm\u00b3': 'unit.m3', ct: 'unit.ct', l: 'unit.l', m: 'unit.m' };
      return String(s == null ? '' : s).replace(/(^|[^A-Za-z\u00b5\u00b2\u00b3])(km\/h|kWh|km|cm|mm|kg|m\u00b3|ct|l|m)(?![A-Za-z0-9\u00b2\u00b3])/g, function (all, pre, u) {
        return pre + (typeof tk === 'function' ? tk(K[u]) : u);
      });
    },
    country: findCountry, flag: flag,
    countryName: function (c) { return nameOf('region', c); },
    currencyName: function (c) { return nameOf('currency', c); },
    // Display
    money: function (v, dec) {
      var o = { style: 'currency', currency: C.currency };
      if (dec != null) { o.minimumFractionDigits = Math.min(dec, C.digits); o.maximumFractionDigits = Math.min(dec, C.digits); }
      return makeNF(o).format(Number(v) || 0);
    },
    num: function (v, minD, maxD) {
      return makeNF({ minimumFractionDigits: minD || 0, maximumFractionDigits: maxD == null ? (minD || 0) : maxD }).format(Number(v) || 0);
    },
    // Number for an input field (without thousands separators)
    input: inputNum,
    parse: parse,
    zero: function () { return C.digits ? '0' + C.decimal + new Array(C.digits + 1).join('0') : '0'; },
    // Decimal point of a finished number („1.5“) in the chosen format („1,5“)
    dec: function (s) { return String(s).replace('.', C.decimal); },
  };
  // Temperature: number in the chosen unit (rounded), from a value in °C
  window.PINN_REGION.temp = function (c, unit) {
    var v = Number(c);
    if (c === null || c === undefined || c === '' || !isFinite(v)) return null;
    return Math.round((unit || C.tempUnit) === 'F' ? v * 9 / 5 + 32 : v);
  };
  // Lengths for display (values are metric internally). Imperial: feet below a tenth of a mile, otherwise miles.
  var R = window.PINN_REGION;
  function lnum(v, d) { return R.num(v, 0, d); }
  R.imperial = function () { return C.lenUnit === 'imperial'; };
  // Distance in metres: „350 m“ / „1,2 km“ – „1150 ft“ / „1.2 mi“
  R.fmtDist = function (m) {
    m = Number(m);
    if (!isFinite(m)) return '';
    if (C.lenUnit !== 'imperial') {
      return m < 1000 ? lnum(Math.round(m / 10) * 10) + ' m' : (m < 10000 ? lnum(m / 1000, 1) : lnum(Math.round(m / 1000))) + ' km';
    }
    var ft = m * 3.28084;
    if (ft < 528) return lnum(Math.round(ft / 10) * 10) + ' ft';
    var mi = m / 1609.344;
    return (mi < 10 ? lnum(mi, 1) : lnum(Math.round(mi))) + ' mi';
  };
  // Small length in metres (accuracy): „± 12 m“ → „39 ft“
  R.fmtSmall = function (m) {
    m = Number(m);
    if (!isFinite(m)) return '';
    return C.lenUnit === 'imperial' ? lnum(Math.round(m * 3.28084)) + ' ft' : lnum(Math.round(m)) + ' m';
  };
  // Speed in km/h
  R.fmtSpeed = function (kmh) {
    kmh = Number(kmh);
    if (!isFinite(kmh)) return '';
    return C.lenUnit === 'imperial' ? lnum(Math.round(kmh / 1.609344)) + ' mph' : lnum(Math.round(kmh)) + ' ' + R.unit('km/h');
  };
  // Precipitation in millimetres
  R.fmtRain = function (mm) {
    mm = Number(mm);
    if (!isFinite(mm)) return '';
    return C.lenUnit === 'imperial' ? lnum(Math.round(mm / 25.4 * 100) / 100, 2) + ' in' : lnum(mm, 1) + ' ' + R.unit('mm');
  };
  // Body height in centimetres: „178 cm“ → „5′10″“
  R.fmtHeight = function (cm) {
    cm = Number(cm);
    if (!isFinite(cm) || cm <= 0) return '';
    if (C.lenUnit !== 'imperial') return lnum(cm) + ' ' + R.unit('cm');
    var inch = Math.round(cm / 2.54), f = Math.floor(inch / 12);
    return f + '\u2032' + (inch - f * 12) + '\u2033';
  };
  // ---- Weights, liquids, areas (values are metric internally: kg, ml, l, m², l/100 km) ----
  var MS = C.massUnit;
  var LB = 2.20462262, FT2 = 10.7639104;
  var GAL = MS === 'uk' ? 4.54609 : 3.78541178, FLOZ = MS === 'uk' ? 28.4130625 : 29.5735296;
  R.massSys = function () { return MS; };
  R.customary = function () { return MS !== 'metric'; };
  function rd(v, d) { var f = Math.pow(10, d || 0); return Math.round(v * f) / f; }
  // Weight: kg ⇄ lb
  R.wUnit = function () { return MS === 'metric' ? 'kg' : 'lb'; };
  R.wTo = function (kg) { return MS === 'metric' ? kg : rd(Number(kg) * LB, 1); };
  R.wFrom = function (v) { return MS === 'metric' ? v : Number(v) / LB; };
  // Small liquid amounts (drinks): ml ⇄ fl oz
  R.mlUnit = function () { return MS === 'metric' ? 'ml' : 'fl oz'; };
  R.mlTo = function (ml) { return MS === 'metric' ? ml : rd(Number(ml) / FLOZ, 0); };
  // Fuel volume: litres ⇄ gallons (the UK keeps litres at the pump, but uses mpg)
  R.gallonFuel = function () { return MS === 'us'; };
  R.fuelUnit = function () { return MS === 'us' ? 'gal' : 'l'; };
  R.fuelTo = function (l) { return MS === 'us' ? Number(l) / GAL : l; };
  R.fuelFrom = function (v) { return MS === 'us' ? Number(v) * GAL : v; };
  // Price per litre ⇄ price per gallon
  R.fuelPriceTo = function (p) { return MS === 'us' ? Number(p) * GAL : p; };
  R.fuelPriceFrom = function (p) { return MS === 'us' ? Number(p) / GAL : p; };
  // Consumption: l/100 km ⇄ miles per gallon (US or imperial gallon)
  R.consUnit = function () { return MS === 'metric' ? 'l/100 km' : 'mpg'; };
  R.consTo = function (l100) { l100 = Number(l100); return MS === 'metric' || !(l100 > 0) ? l100 : 100 * GAL / (1.609344 * l100); };
  R.consFrom = function (mpg) { mpg = Number(mpg); return MS === 'metric' || !(mpg > 0) ? mpg : 100 * GAL / (1.609344 * mpg); };
  // Area: m² ⇄ ft²
  R.areaUnit = function () { return MS === 'metric' ? 'm\u00b2' : 'ft\u00b2'; };
  R.areaFactor = function () { return MS === 'metric' ? 1 : FT2; };
  R.areaTo = function (m2) { return MS === 'metric' ? m2 : rd(Number(m2) * FT2, 0); };
  R.areaFrom = function (v) { return MS === 'metric' ? v : Number(v) / FT2; };
  document.documentElement.classList.toggle('cur-before', C.before);
  try { if (sessionStorage.getItem('pinn.region.reload') === JSON.stringify(cleanSettings(readStored()))) sessionStorage.removeItem('pinn.region.reload'); } catch (e) { /* ignore */ }
})();

// Temperature for display: value in °C → „21°“ (or „70°“ with Fahrenheit); '' without a value
function tDeg(c) {
  const v = window.PINN_REGION && PINN_REGION.temp ? PINN_REGION.temp(c) : (isFinite(Number(c)) && c !== null && c !== '' ? Math.round(Number(c)) : null);
  return v === null ? '' : v + '°';
}
// Temperature as a plain number in the chosen unit (for texts with „{t}°“)
function tNum(c) {
  const v = window.PINN_REGION && PINN_REGION.temp ? PINN_REGION.temp(c) : Math.round(Number(c));
  return v === null ? '' : v;
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('region');
