#!/usr/bin/env node
/* pinn. – tool for the key-based language files (.github/scripts/i18n-keys.js, since 1.111.0; rewritten in 1.119.3)

   pb_public/i18n/<code>.i18n.js holds every text of a language under a key – German included, English is the
   reference. Since 1.119.3 the old dictionaries (pb_public/lang/) are gone, so new texts are written by hand in
   every language. This tool writes them into the files in the standard layout (sorted, one line per key) and adds
   the flat share variant "<key>#wg" automatically wherever the flat share terms below change the text.

   Usage:
     node .github/scripts/i18n-keys.js put <map.json>                  many keys in every language at once
     node .github/scripts/i18n-keys.js set <key> <lang> "<text>"        one text of one language by hand
     node .github/scripts/i18n-keys.js remove <key>                     a key (and its flat share variant) everywhere
     node .github/scripts/i18n-keys.js format                           rewrite every file in the standard layout
     node .github/scripts/i18n-keys.js todo <lang> <out.json> [prefix …] keys a language still lacks, with the English text
     node .github/scripts/i18n-keys.js lang <lang> <map.json>           many texts of ONE language (e.g. a hidden language)

   put      reads a JSON file { "<key>": { "de": "…", "en": "…", "fr": "…", … }, "<old key>": null } – every
            language that is offered (not hidden) is required; hidden languages are written when given. A plural
            text is an object of forms ({ "one": "…", "other": "…" }; js/textcore.js → FORMS says which forms a
            language needs, e.g. Russian one/few/many/other); zh, ja and ko keep only "other". null removes the key.
            The "#wg" variant is created from the flat share terms – except for keys of the areas that always keep
            the family terms (NO_WG below). An own variant can be given as "<key>#wg": { … } after the plain key.
   todo     (since 1.120.0) writes { "<key>": <English text>, … } of every key the language does not have yet –
            only keys starting with one of the prefixes, if given (e.g. common. nav. settings.). Translate the
            texts in this file and write them back with "lang".
   lang     (since 1.120.0) reads { "<key>": "<text>" | { plural forms } | null } and writes only this language –
            for a language that is translated step by step (a language with hidden: true in js/languages.js; Russian until 1.120.9). Plural forms,
            placeholders and unknown keys are checked against English; the "#wg" variant is created as with put.
   set      writes one text as it is (a text starting with "{" is read as JSON, e.g. plural forms); no "#wg" variant
            is created – set "<key>#wg" by hand if needed.
   Check the result with  node .github/scripts/check-keys.js. */

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT } = require('./common');

const I18N_DIR = path.join(ROOT, 'pb_public', 'i18n');
const LANGUAGES_FILE = path.join(ROOT, 'pb_public', 'js', 'languages.js');
const K = require(path.join(ROOT, 'pb_hooks', 'pinn-textcore.js'));
// Keys of these areas never get a flat share variant: their screens keep the family terms (data-no-term).
// maint.* = backups & updates: they always concern every family on the server.
// std.* = standard names of stored data (categories, places, units …): shown as they are, see js/standardnames.js.
const NO_WG = ['login.', 'mainAdmin.', 'settings.household.', 'maint.', 'std.'];
const noWg = key => NO_WG.some(p => key.startsWith(p));

/* ---------- languages (from PINN_LANGUAGES in js/languages.js) ---------- */
function languages() {
  const src = fs.readFileSync(LANGUAGES_FILE, 'utf8');
  const block = src.slice(src.indexOf('window.PINN_LANGUAGES = ['), src.indexOf('];', src.indexOf('window.PINN_LANGUAGES = [')));
  const out = [];
  const re = /\{\s*code:\s*'([a-z]{2})',\s*name:\s*'([^']*)'[^\n]*/g;
  let m;
  while ((m = re.exec(block))) out.push({ code: m[1], name: m[2], hidden: /hidden:\s*true/.test(m[0]) });
  return out;
}

/* ---------- key files ---------- */
function keyFile(code) { return path.join(I18N_DIR, code + '.i18n.js'); }
function loadKeys(code) {
  const file = keyFile(code);
  if (!fs.existsSync(file)) return null;
  const calls = [];
  const window = { PINN_I18N: { keys: (c, data) => calls.push({ code: c, data }) } };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window }, { filename: file, timeout: 10000 });
  if (calls.length !== 1) throw new Error(path.basename(file) + ': needs exactly one PINN_I18N.keys(…) call, found ' + calls.length);
  return calls[0];
}
// Sort: by key without variant, the plain key before its "#wg" variant
function order(a, b) {
  const [ab, av = ''] = a.split('#'), [bb, bv = ''] = b.split('#');
  return ab < bb ? -1 : ab > bb ? 1 : av < bv ? -1 : av > bv ? 1 : 0;
}
function writeKeys(lang, data) {
  const keys = Object.keys(data).sort(order);
  const lines = keys.map((k, i) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(data[k]) + (i < keys.length - 1 ? ',' : ''));
  const head = '/* pinn. – texts ' + (/[äöüÄÖÜß]/.test(lang.name) ? '"' + lang.name + '"' : lang.name) + ' (' + lang.code + '), key based – pb_public/i18n/' + lang.code + '.i18n.js\n' +
    '   One line per key, sorted. A text is a string or an object with plural forms (' + K.forms(lang.code).join(', ') + ').\n' +
    '   Placeholders {name} are filled by the app. "<key>#wg" = variant for a flat share.\n' +
    '   English (en) is the reference. How to add or change texts: .github/CONTRIBUTING.md → "Texts". */\n';
  const body = 'window.PINN_I18N && window.PINN_I18N.keys(' + JSON.stringify(lang.code) + ', {\n' + lines.join('\n') + (lines.length ? '\n' : '') + '});\n';
  fs.mkdirSync(I18N_DIR, { recursive: true });
  fs.writeFileSync(keyFile(lang.code), head + body);
}

/* ---------- flat share terms ----------
   Applied to a finished text to suggest its "#wg" variant (moved here from js/languages.js in 1.119.3 – the app
   itself only uses the variants in the files). keep: terms that stay (e.g. Familienstammbuch). A new language
   needs its own entry, otherwise the German rules are used (which change nothing in other scripts). */
function cap(up, s) { return up ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
const FAM_EMOJI = /\uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67(?:\u200D\uD83D\uDC66)?/g;
const WG_EMOJI = '\uD83E\uDDD1\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1';
// Russian case endings: член семьи → сосед, семья → квартира, семейный → общий
const RU_NEIGHBOUR = { '': '', 'а': 'а', 'у': 'у', 'ом': 'ом', 'е': 'е', 'ы': 'и', 'ов': 'ей', 'ам': 'ям', 'ами': 'ями', 'ах': 'ях' };
const RU_FLAT = { 'ья': 'а', 'ьи': 'ы', 'ье': 'е', 'ью': 'у', 'ьёй': 'ой', 'ьей': 'ой', 'ей': '', 'ьям': 'ам', 'ьями': 'ами', 'ьях': 'ах' };
const RU_COMMON = { 'ый': 'ий', 'ая': 'ая', 'ое': 'ее', 'ые': 'ие', 'ого': 'его', 'ому': 'ему', 'ой': 'ей', 'ом': 'ем', 'ых': 'их', 'ым': 'им', 'ую': 'ую', 'ыми': 'ими' };
// Turkish endings: aile + ending → ev + ending (vowel harmony and the buffer letters y/s/n change)
const TR_HOME = { nin: 'in', ndeki: 'indeki', nde: 'inde', nden: 'inden', ne: 'ine', ni: 'ini', n: 'in',
  sinin: 'inin', sine: 'ine', sini: 'ini', sinde: 'inde', sinden: 'inden', si: 'i', ye: 'e', yi: 'i', yle: 'le' };
// "aile üyesi" + ending → "ev arkadaşı" + ending
const TR_MATE = { si: 'ı', leri: 'ları', sinin: 'ının', lerinin: 'larının', sine: 'ına', lerine: 'larına', sini: 'ını', lerini: 'larını',
  sinde: 'ında', lerinde: 'larında', sinden: 'ından', lerinden: 'larından' };
// Ukrainian (since 1.135.0): "сім’я" + case ending → "квартира" in the same case; "член сім’ї" → "співмешканець"
const UK_MATE = { '': 'співмешканець', 'а': 'співмешканця', 'у': 'співмешканцю', 'ом': 'співмешканцем', 'і': 'співмешканці', 'ові': 'співмешканцеві',
  'и': 'співмешканці', 'ів': 'співмешканців', 'ам': 'співмешканцям', 'ами': 'співмешканцями', 'ах': 'співмешканцях' };
const UK_FLAT = { 'я': 'а', 'ї': 'и', 'ю': 'у', 'єю': 'ою', 'ям': 'ам', 'ями': 'ами', 'ях': 'ах', 'ей': '' };
// Polish (since 1.132.0): "rodzina" + case ending → "wspólne mieszkanie" in the same case; "członek rodziny" → "współlokator"
const PL_HOME = { '': 'wspólnych mieszkań', a: 'wspólne mieszkanie', y: 'wspólnego mieszkania', ie: 'wspólnym mieszkaniu', 'ę': 'wspólne mieszkanie',
  'ą': 'wspólnym mieszkaniem', o: 'wspólne mieszkanie', om: 'wspólnym mieszkaniom', ami: 'wspólnymi mieszkaniami', ach: 'wspólnych mieszkaniach' };
const PL_MATE = { ek: 'współlokator', ka: 'współlokatora', kowi: 'współlokatorowi', kiem: 'współlokatorem', ku: 'współlokatorze',
  kowie: 'współlokatorzy', 'ków': 'współlokatorów', kom: 'współlokatorom', kami: 'współlokatorami', kach: 'współlokatorach' };
// Polish: a feminine determiner before "rodzina" (twoja, cała, każda, ta …) becomes neuter in the case of the noun
// ("całej rodziny" → "całego wspólnego mieszkania", "twojej rodzinie" → "twoim wspólnym mieszkaniu")
function plDet(stem, end) {
  const kind = end === undefined || end === 'a' || end === 'o' || end === 'ę' ? 'nom' : end === 'y' ? 'gen' : 'loc';
  if (kind === 'nom') return stem === 't' ? 'to' : stem === 'jedn' ? 'jedno' : stem + 'e';
  if (kind === 'gen') return stem + 'ego';
  return stem === 'twoj' ? 'twoim' : stem + 'ym';
}
// Czech (since 1.155.0): rodina → domácnost, člen rodiny → spolubydlící, rodinný → společný (all cases, singular and plural)
const CS_HOME = { '': 'domácností', a: 'domácnost', u: 'domácnost', y: 'domácnosti', 'ě': 'domácnosti', o: 'domácnosti', ou: 'domácností',
  'ám': 'domácnostem', 'ách': 'domácnostech', ami: 'domácnostmi' };
const CS_MATE = { '': 'spolubydlící', a: 'spolubydlícího', u: 'spolubydlícímu', ovi: 'spolubydlícímu', em: 'spolubydlícím', 'ové': 'spolubydlící',
  y: 'spolubydlící', 'ů': 'spolubydlících', 'ům': 'spolubydlícím', ech: 'spolubydlících' };
// Swedish (since 1.156.0): familj → hushåll (neuter: "en familj" → "ett hushåll", "familjen" → "hushållet"), familjemedlem → medboende,
// familje- (compound prefix) → hushålls-
const SV_END = { '': 'hushåll', en: 'hushållet', ens: 'hushållets', er: 'hushåll', erna: 'hushållen', ernas: 'hushållens' };
// Danish (since 1.157.0): "familie" -> "husstand" (both common gender, so determiners stay), "familiemedlem" (neuter) -> "bofælle" (common gender,
// the word in front changes: "et familiemedlem" -> "en bofælle"), "familie-" (compound prefix) -> "husstands-".
const DA_HOME = { '': 'husstand', n: 'husstanden', ns: 'husstandens', r: 'husstande', rne: 'husstandene', rnes: 'husstandenes', rs: 'husstandes' };
const DA_MATE = { '': 'bofælle', met: 'bofællen', mer: 'bofæller', merne: 'bofællerne', mets: 'bofællens', mers: 'bofællers', mernes: 'bofællernes' };
const DA_DET = { et: 'en', dit: 'din', mit: 'min', sit: 'sin', hvert: 'hver', ethvert: 'enhver', intet: 'ingen', noget: 'nogen', andet: 'anden', nyt: 'ny', dette: 'denne' };
// Norwegian Bokmål (since 1.158.0): "familie" -> "husstand" (masculine), "familiemedlem" (neuter) -> "bofelle" (masculine, the word in front
// changes: "et familiemedlem" -> "en bofelle"), "familie-" (compound prefix) -> "husstands-".
const NB_HOME = { '': 'husstand', en: 'husstanden', ens: 'husstandens', er: 'husstander', ene: 'husstandene', enes: 'husstandenes', ers: 'husstanders' };
const NB_MATE = { '': 'bofelle', met: 'bofellen', mer: 'bofeller', mene: 'bofellene', mets: 'bofellens', mers: 'bofellers', menes: 'bofellenes' };
const NB_DET = { et: 'en', ditt: 'din', mitt: 'min', sitt: 'sin', hvert: 'hver', ethvert: 'enhver', intet: 'ingen', annet: 'annen', nytt: 'ny', dette: 'denne' };
// Finnish (since 1.159.0): "perhe" -> "kotitalous", "perheenjäsen" -> "asukas" (case endings are mapped one by one because the stems differ),
// "perhe-" (compound prefix) -> "kotitalous-". Write source texts without possessive suffixes on "perheenjäsen".
const FI_HOME = { '': 'kotitalous', en: 'kotitalouden', ttä: 'kotitaloutta', essä: 'kotitaloudessa', estä: 'kotitaloudesta', eseen: 'kotitalouteen', ellä: 'kotitaloudella', eltä: 'kotitaloudelta', elle: 'kotitaloudelle', enä: 'kotitaloutena', eksi: 'kotitaloudeksi', et: 'kotitaloudet', iden: 'kotitalouksien', itä: 'kotitalouksia', issä: 'kotitalouksissa', istä: 'kotitalouksista', isiin: 'kotitalouksiin', illä: 'kotitalouksilla', iltä: 'kotitalouksilta', ille: 'kotitalouksille', iksi: 'kotitalouksiksi', inä: 'kotitalouksina', esi: 'kotitaloutesi', emme: 'kotitaloutemme', enne: 'kotitaloutenne' };
const FI_MATE = { '': 'asukas', en: 'asukkaan', tä: 'asukasta', essä: 'asukkaassa', estä: 'asukkaasta', een: 'asukkaaseen', ellä: 'asukkaalla', eltä: 'asukkaalta', elle: 'asukkaalle', enä: 'asukkaana', eksi: 'asukkaaksi', et: 'asukkaat', ten: 'asukkaiden', iä: 'asukkaita', issä: 'asukkaissa', istä: 'asukkaista', iin: 'asukkaisiin', illä: 'asukkailla', iltä: 'asukkailta', ille: 'asukkaille', inä: 'asukkaina', iksi: 'asukkaiksi' };
const SV_DET = { en: 'ett', din: 'ditt', min: 'mitt', sin: 'sitt', er: 'ert', 'vår': 'vårt', ny: 'nytt', annan: 'annat', ingen: 'inget', 'någon': 'något', denna: 'detta' };
// Hungarian (since 1.160.0): "család" -> "háztartás", "családtag" -> "lakótárs". Both stems have back vowels, so the suffixes stay the same;
// only "j" of the possessive is dropped ("családja" -> "háztartása") and "d" of "-dal/-dá" becomes "s" ("családdal" -> "háztartással").
function huRest(r) {
  if (/^j/.test(r)) r = r.slice(1);
  else if (/^d(al|el|á|é)/.test(r)) r = 's' + r.slice(1);
  return r;
}
function huMate(r) {
  if (/^j/.test(r)) r = r.slice(1);
  else if (/^gal/.test(r)) r = 's' + r.slice(1);
  else if (/^o(k|t)/.test(r)) r = 'a' + r.slice(1);
  return r;
}
const TERMS = {
  de: { keep: /Familienstammbuch|Familienkutsche/g, rules: [
    [/\b([Jj])edes Familienmitglied\b/g, '$1eder Mitbewohner'],
    [/\b([Dd])as Familienmitglied\b/g, '$1er Mitbewohner'],
    [/\b([Ee])in weiteres Familienmitglied\b/g, '$1inen weiteren Mitbewohner'],
    [/\b(an|für|über|Bitte|bitte) ein Familienmitglied\b/g, '$1 einen Mitbewohner'],
    [/\b([Nn])eues Familienmitglied\b/g, '$1euer Mitbewohner'],
    [/Familienmitgliedern/g, 'Mitbewohnern'],
    [/Familienmitglieds/g, 'Mitbewohners'],
    [/Familienmitglieder/g, 'Mitbewohner'],
    [/Familienmitglied/g, 'Mitbewohner'],
    [/\b(den|allen|zwischen) Familien(?![-\wÄÖÜäöüß])/g, '$1 Haushalten'],
    [/\bFamilien(?![-\wÄÖÜäöüß])/g, 'Haushalte'],
    [/\b[Ff]amilien-(?=[A-Za-zÄÖÜäöü])/g, 'WG-'],
    [/\b([Ff])amilien([a-zäöüß])/g, function (m, f, c) { return 'WG-' + (f === 'F' ? c.toUpperCase() : c); }],
    [/\b[Ff]amilie\b/g, 'WG'],
  ] },
  en: { keep: /family register|[Ff]amily bus/g, rules: [
    [/\b([Ff])amily members\b/g, function (m, f) { return cap(f === 'F', 'flatmates'); }],
    [/\b([Ff])amily member\b/g, function (m, f) { return cap(f === 'F', 'flatmate'); }],
    [/\b([Ff])amilies\b/g, function (m, f) { return cap(f === 'F', 'households'); }],
    [/\b([Ff])amily\b/g, function (m, f) { return cap(f === 'F', 'flatshare'); }],
  ] },
  fr: { keep: /livret de famille|nom de famille|voiture familiale/g, rules: [
    [/\b([Mm])embres de (?:la|ta|votre|cette) famille\b/g, function (m, f) { return cap(f === 'M', 'colocataires'); }],
    [/\b([Mm])embre de (?:la|ta|votre|cette) famille\b/g, function (m, f) { return cap(f === 'M', 'colocataire'); }],
    [/\b([Tt])outes les familles\b/g, '$1ous les foyers'],
    [/\b([Ff])amilles\b/g, function (m, f) { return cap(f === 'F', 'foyers'); }],
    [/\bfamili(?:aux|ales|ale|al)\b/g, 'de la colocation'],
    [/\b([Ff])amille\b/g, function (m, f) { return cap(f === 'F', 'colocation'); }],
  ] },
  es: { keep: /libro de familia|coche familiar/g, rules: [
    [/\b([Mm])iembros de (?:la|tu|esta) familia\b/g, function (m, f) { return cap(f === 'M', 'compañeros de piso'); }],
    [/\b([Mm])iembro de (?:la|tu|esta) familia\b/g, function (m, f) { return cap(f === 'M', 'compañero de piso'); }],
    [/\b([Tt])odas las familias\b/g, '$1odos los hogares'],
    [/\b([Ll])as familias\b/g, '$1os hogares'],
    [/\b([Ff])amilias\b/g, function (m, f) { return cap(f === 'F', 'hogares'); }],
    [/\bde la familia\b/g, 'del piso compartido'],
    [/\ba la familia\b/g, 'al piso compartido'],
    [/\b([Tt])oda la familia\b/g, '$1odo el piso compartido'],
    [/\b([Ll])a familia\b/g, function (m, f) { return cap(f === 'L', 'el piso compartido'); }],
    [/\b([Uu])na familia\b/g, function (m, f) { return cap(f === 'U', 'un piso compartido'); }],
    [/\b([Ee])sta familia\b/g, function (m, f) { return cap(f === 'E', 'este piso compartido'); }],
    [/\b([Oo])tra familia\b/g, function (m, f) { return cap(f === 'O', 'otro piso compartido'); }],
    [/\b([Nn])inguna familia\b/g, function (m, f) { return cap(f === 'N', 'ningún piso compartido'); }],
    [/\bfamiliares\b/g, 'del piso'],
    [/\bfamiliar\b/g, 'del piso'],
    [/\b([Ff])amilia\b/g, function (m, f) { return cap(f === 'F', 'piso compartido'); }],
  ] },
  it: { keep: /libro di famiglia|auto di famiglia/g, rules: [
    [/\b([Mm])embri della famiglia\b/g, function (m, f) { return cap(f === 'M', 'coinquilini'); }],
    [/\b([Mm])embro della famiglia\b/g, function (m, f) { return cap(f === 'M', 'coinquilino'); }],
    [/\b([Tt])utta la famiglia\b/g, '$1utta la casa'],
    [/\b([Tt])utte le famiglie\b/g, '$1utte le case'],
    [/\b([Ll])e famiglie\b/g, '$1e case'],
    [/\b([Ff])amiglie\b/g, function (m, f) { return cap(f === 'F', 'case'); }],
    [/\bfamiliari\b/g, 'coinquilini'],
    [/\bfamiliare\b/g, 'della casa'],
    [/\b([Ff])amiglia\b/g, function (m, f) { return cap(f === 'F', 'casa condivisa'); }],
  ] },
  pt: { keep: /livro de família|carro de família|carro da família/g, rules: [
    [/\b([Mm])embros da família\b/g, function (m, f) { return cap(f === 'M', 'colegas de casa'); }],
    [/\b([Mm])embro da família\b/g, function (m, f) { return cap(f === 'M', 'colega de casa'); }],
    [/\b([Tt])oda a família\b/g, '$1oda a casa'],
    [/\b([Tt])odas as famílias\b/g, '$1odas as casas'],
    [/\b([Ff])amília toda\b/g, function (m, f) { return cap(f === 'F', 'casa toda'); }],
    [/\b([Ff])amílias\b/g, function (m, f) { return cap(f === 'F', 'casas'); }],
    [/\bfamiliares\b/g, 'da casa'],
    [/\bfamiliar\b/g, 'da casa'],
    [/\b([Ff])amília\b/g, function (m, f) { return cap(f === 'F', 'casa compartilhada'); }],
  ] },
  zh: { keep: /家庭医生/g, rules: [
    [/家庭成员/g, '室友'],
    [/全家/g, '整个合租'],
    [/家庭/g, '合租'],
  ] },
  ja: { keep: /家族登録簿/g, rules: [
    [/家族メンバー/g, 'ルームメイト'],
    [/家族全員/g, 'ルームシェア全員'],
    [/家族/g, 'ルームシェア'],
  ] },
  ko: { keep: /가족관계 등록부|가족용 밴/g, rules: [
    [/가족 구성원이/g, '룸메이트가'],
    [/가족 구성원은/g, '룸메이트는'],
    [/가족 구성원을/g, '룸메이트를'],
    [/가족 구성원과/g, '룸메이트와'],
    [/가족 구성원으로/g, '룸메이트로'],
    [/가족 구성원/g, '룸메이트'],
    [/온 가족/g, '셰어하우스 전체'],
    [/가족 전체/g, '셰어하우스 전체'],
    [/가족이/g, '셰어하우스가'],
    [/가족은/g, '셰어하우스는'],
    [/가족을/g, '셰어하우스를'],
    [/가족과/g, '셰어하우스와'],
    [/가족으로/g, '셰어하우스로'],
    [/가족/g, '셰어하우스'],
  ] },
  // Dutch (since 1.123.0): gezin → woongroep, gezinslid → huisgenoot
  nl: { keep: /gezinsarts|gezinsauto|stamboek/gi, rules: [
    [/\b([Gg])ezinsleden\b/g, function (m, f) { return cap(f === 'G', 'huisgenoten'); }],
    [/\b([Gg])ezinslid\b/g, function (m, f) { return cap(f === 'G', 'huisgenoot'); }],
    [/\b([Hh])et hele gezin\b/g, '$1et hele huis'],
    [/\b([Aa])lle gezinnen\b/g, '$1lle woongroepen'],
    [/\b([Dd])it gezin\b/g, function (m, f) { return f === 'D' ? 'Deze woongroep' : 'deze woongroep'; }],
    [/\b([Ee])lk gezin\b/g, function (m, f) { return f === 'E' ? 'Elke woongroep' : 'elke woongroep'; }],
    [/\bgeen enkel gezin\b/g, 'geen enkele woongroep'],
    [/\b([Hh])et gezin\b/g, function (m, f) { return f === 'H' ? 'De woongroep' : 'de woongroep'; }],
    [/\b([Gg])ezinnen\b/g, function (m, f) { return cap(f === 'G', 'woongroepen'); }],
    [/\b([Gg])ezins(?=[a-z])/g, function (m, f) { return cap(f === 'G', 'huis'); }],
    [/\b([Gg])ezin\b/g, function (m, f) { return cap(f === 'G', 'woongroep'); }],
  ] },
  // Turkish (since 1.130.0): "aile" → "ortak ev", "aile üyesi" → "ev arkadaşı". Turkish adds endings to the word, so the
  // endings of "aile" are mapped to the matching endings of "ev" ("ailenin" → "ortak evin", "aileye" → "ortak eve",
  // "ailen" → "ortak evin", "ailesi" → "ortak evi"). The lookarounds replace \b, which does not work for "ç ğ ı ö ş ü".
  tr: { keep: /(?<![\p{L}\p{N}])aile\s+(?:doktor|hekim|araba|bütçe)\p{L}*/giu, rules: [
    [/(?<![\p{L}\p{N}])([Aa])ile üye(sinin|lerinin|sine|lerine|sini|lerini|sinde|lerinde|sinden|lerinden|leri|si)(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'A', 'ev arkadaş' + TR_MATE[end]); }],
    [/(?<![\p{L}\p{N}])([Tt])üm aile(?![\p{L}\p{N}])/gu, function (m, c) { return cap(c === 'T', 'tüm ev'); }],
    [/(?<![\p{L}\p{N}])([Aa])ile(nin|ndeki|nde|nden|ne|ni|n|sinin|sine|sini|sinde|sinden|si|ye|yi|yle|de|den|deki|ler|lerin|lere|leri|lerde)?(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'A', 'ortak ' + (end === undefined ? 'ev' : 'ev' + (TR_HOME[end] === undefined ? end : TR_HOME[end]))); }],
  ] },
  // Russian (since 1.120.0): \b does not work for Cyrillic, so the rules use Unicode lookarounds (flag u).
  // семья → квартира and член(ы) семьи → сосед(и) decline in parallel, so each case maps to the same case.
  ru: { keep: /семейн\p{L}*\s+(?:врач|автомобил|бюджет)\p{L}*/giu, rules: [
    [/(?<![\p{L}\p{N}])([Чч])лен(|а|у|ом|е|ы|ов|ам|ами|ах)(\s+(?:вашей|твоей|нашей|этой|своей|всей)?\s*)семьи(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'Ч', 'сосед' + RU_NEIGHBOUR[end]); }],
    [/(?<![\p{L}\p{N}])([Сс])ем(ья|ьи|ье|ью|ьёй|ьей|ей|ьям|ьями|ьях)(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'С', 'квартир' + RU_FLAT[end]); }],
    [/(?<![\p{L}\p{N}])([Сс])емейн(ый|ая|ое|ые|ого|ому|ой|ом|ых|ым|ую|ыми)(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'С', 'общ' + RU_COMMON[end]); }],
  ] },
  // Polish (since 1.132.0): \b does not work for ą ć ę ł ń ó ś ź ż, so the rules use Unicode lookarounds (flag u).
  // Adjectives (rodzinny → wspólny) keep their ending; "rodzina" becomes a neuter noun, so a few sentences read slightly
  // different in the flat share variant – the texts are written so that this stays correct.
  pl: { keep: /(?<![\p{L}\p{N}])(?:rodzinn\p{L}*\s+(?:lekarz|samoch|budżet)\p{L}*|(?:lekarz|samochód|budżet)\p{L}*\s+rodzinn\p{L}*)/giu, rules: [
    [/(?<![\p{L}\p{N}])([Cc])złon(ek|ka|kowi|kiem|ku|kowie|ków|kom|kami|kach)\s+(?:(?:Twojej|twojej|waszej|naszej|tej|całej)\s+)?rodziny(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'C', PL_MATE[end]); }],
    [/(?<![\p{L}\p{N}])([Tt]woj|[Cc]ał|[Kk]ażd|[Nn]asz|[Ww]asz|[Jj]edn|[Żż]adn)(?:a|ą|ej)\s+([Rr])odzin(a|y|ie|ę|ą|o)?(?![\p{L}\p{N}])/gu,
      function (m, stem, c, end) { return cap(stem.charAt(0) === stem.charAt(0).toUpperCase(), plDet(stem.toLowerCase(), end)) + ' ' + PL_HOME[end === undefined ? '' : end]; }],
    [/(?<![\p{L}\p{N}])([Tt])(?:a|ę|ą|ej)\s+([Rr])odzin(a|y|ie|ę|ą|o)?(?![\p{L}\p{N}])/gu,
      function (m, t, c, end) { return cap(t === 'T', plDet('t', end)) + ' ' + PL_HOME[end === undefined ? '' : end]; }],
    [/(?<![\p{L}\p{N}])([Rr])odzin(a|y|ie|ę|ą|o|om|ami|ach)?(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'R', PL_HOME[end === undefined ? '' : end]); }],
    [/(?<![\p{L}\p{N}])([Rr])odzinn(y|a|e|ego|ej|emu|ym|ą|ych|ymi)(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'R', 'wspólny'.slice(0, -1) + end); }],
    // "w" / "z" before the new words need a vowel ("w wspólnym" → "we wspólnym", "z współlokatorem" → "ze współlokatorem")
    [/(?<![\p{L}\p{N}])([WwZz]) (wspóln\p{L}*|współlokator\p{L}*)/gu, function (m, c, word) { return c + 'e ' + word; }],
  ] },
  // Ukrainian (since 1.135.0): \b does not work for Cyrillic, so the rules use Unicode lookarounds (flag u).
  // сім’я → квартира and член сім’ї → співмешканець decline in parallel; both nouns are feminine/masculine like the originals,
  // so determiners (вашої, цієї, кожної …) stay unchanged. "сім’ї" is genitive singular and nominative plural alike → "квартири";
  // only after у/в/на/при/по it is the locative and becomes "квартирі" (write source texts so that a dative "сім’ї" does not occur).
  uk: { keep: /сімейн\p{L}*\s+(?:лікар|автомобіл|авто|бюджет)\p{L}*/giu, rules: [
    [/(?<![\p{L}\p{N}])([Чч])лен(|а|у|ом|і|ові|и|ів|ам|ами|ах)(\s+(?:вашої|твоєї|нашої|цієї|своєї|усієї|всієї|цілої|кожної)?\s*)сім[’'ʼ]ї(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'Ч', UK_MATE[end]); }],
    [/(?<![\p{L}\p{N}])([Уу]|[Вв]|[Пп]ри|[Нн]а|[Пп]о)(\s+(?:вашій|твоїй|нашій|цій|своїй|усій|всій|цілій|кожній)?\s*)сім[’'ʼ]ї(?![\p{L}\p{N}])/gu,
      function (m, prep, det) { return prep + det + 'квартирі'; }],
    [/(?<![\p{L}\p{N}])([Сс])ім[’'ʼ](я|ї|ю|єю|ям|ями|ях)(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'С', 'квартир' + UK_FLAT[end]); }],
    [/(?<![\p{L}\p{N}])([Сс])імей(?![\p{L}\p{N}])/gu, function (m, c) { return cap(c === 'С', 'квартир'); }],
    [/(?<![\p{L}\p{N}])([Сс])імейн(ий|а|е|і|ого|ому|ої|ій|ім|им|их|у|ою|ими)(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'С', 'спільн' + end); }],
    // "з" before the new words needs a vowel ("з співмешканцями" → "зі співмешканцями")
    [/(?<![\p{L}\p{N}])([Зз]) (співмешканц\p{L}*|спільн\p{L}*)/gu, function (m, c, word) { return c + 'і ' + word; }],
  ] },
  // Czech (since 1.155.0): Unicode lookarounds (flag u). rodina and domácnost are both feminine, so determiners (vaše, naší, této, celé …)
  // stay unchanged. Write source texts so that "s členy rodiny" (instrumental plural = accusative plural) does not occur.
  sv: { keep: /familjeläkare\p{L}*|familjebil\p{L}*|familjebuss\p{L}*/giu, rules: [
    [/(?<![\p{L}\p{N}])([Ff])amiljemedlem(men|mar|marna|mens|mars|marnas)?(?![\p{L}\p{N}])/gu,
      function (m, f, end) { return cap(f === 'F', 'medboende') + (end && end.slice(-1) === 's' ? 's' : ''); }],
    // a neuter noun needs the neuter form of the word in front ("din familj" → "ditt hushåll")
    [/(?<![\p{L}\p{N}])(en|din|min|sin|er|vår|ny|annan|ingen|någon|denna)(\s+)familj(?![\p{L}\p{N}])/giu,
      function (m, d, sp) { var r = SV_DET[d.toLowerCase()]; return (d.charAt(0) === d.charAt(0).toUpperCase() ? r.charAt(0).toUpperCase() + r.slice(1) : r) + sp + 'hushåll'; }],
    [/(?<![\p{L}\p{N}])([Dd])en (här|nya|andra|valda|aktuella) familjen(?![\p{L}\p{N}])/gu,
      function (m, c, w) { return (c === 'D' ? 'Det ' : 'det ') + w + ' hushållet'; }],
    [/(?<![\p{L}\p{N}])([Ff])amilj(ernas|erna|er|ens|en)?(?![\p{L}\p{N}])/gu,
      function (m, f, end) { return cap(f === 'F', SV_END[end === undefined ? '' : end]); }],
    [/(?<![\p{L}\p{N}])([Ff])amilje(?=\p{L})/gu, function (m, f) { return cap(f === 'F', 'hushålls'); }],
  ] },
  da: { keep: /familielæge\p{L}*|familiebil\p{L}*|familiebus\p{L}*/giu, rules: [
    // "et nyt familiemedlem" -> "en ny bofælle", "det nye familiemedlem" -> "den nye bofælle"
    [/(?<![\p{L}\p{N}])([Ee]t)(\s+)(nyt|andet)(\s+)familiemedlem(?![\p{L}\p{N}])/gu,
      function (m, d, sp, adj, sp2) { return (d.charAt(0) === 'E' ? 'En' : 'en') + sp + DA_DET[adj] + sp2 + 'bofælle'; }],
    [/(?<![\p{L}\p{N}])([Dd])et (nye|valgte|aktuelle|andre|øvrige) familiemedlem(?![\p{L}\p{N}])/gu,
      function (m, c, w) { return (c === 'D' ? 'Den ' : 'den ') + w + ' bofælle'; }],
    // a common-gender noun needs the common-gender form of the word in front ("dit familiemedlem" -> "din bofælle")
    [/(?<![\p{L}\p{N}])(et|dit|mit|sit|hvert|ethvert|intet|noget|andet|nyt|dette)(\s+)familiemedlem(?![\p{L}\p{N}])/giu,
      function (m, d, sp) { var r = DA_DET[d.toLowerCase()]; return (d.charAt(0) === d.charAt(0).toUpperCase() ? r.charAt(0).toUpperCase() + r.slice(1) : r) + sp + 'bofælle'; }],
    [/(?<![\p{L}\p{N}])([Ff])amiliemedlem(met|mer|merne|mets|mers|mernes)?(?![\p{L}\p{N}])/gu,
      function (m, f, end) { return cap(f === 'F', DA_MATE[end === undefined ? '' : end]); }],
    [/(?<![\p{L}\p{N}])([Ff])amili(en|ens|e|erne|ernes|ers|er)(?![\p{L}\p{N}])/gu,
      function (m, f, end) { return cap(f === 'F', DA_HOME[end === 'e' ? '' : end.slice(1)]); }],
    [/(?<![\p{L}\p{N}])([Ff])amilie(?=\p{L})/gu, function (m, f) { return cap(f === 'F', 'husstands'); }],
  ] },
  nb: { keep: /familielege\p{L}*|familiebil\p{L}*|familiebuss\p{L}*/giu, rules: [
    // "et nytt familiemedlem" -> "en ny bofelle", "det nye familiemedlemmet" -> "den nye bofellen"
    [/(?<![\p{L}\p{N}])([Ee]t)(\s+)(nytt|annet)(\s+)familiemedlem(?:met)?(?![\p{L}\p{N}])/gu,
      function (m, d, sp, adj, sp2) { return (d.charAt(0) === 'E' ? 'En' : 'en') + sp + NB_DET[adj] + sp2 + 'bofelle'; }],
    [/(?<![\p{L}\p{N}])([Dd])et (nye|valgte|aktuelle|andre|øvrige) familiemedlem(?:met)?(?![\p{L}\p{N}])/gu,
      function (m, c, w) { return (c === 'D' ? 'Den ' : 'den ') + w + ' bofellen'; }],
    // a masculine noun needs the masculine form of the word in front ("ditt familiemedlem" -> "din bofelle")
    [/(?<![\p{L}\p{N}])(et|ditt|mitt|sitt|hvert|ethvert|intet|annet|nytt|dette)(\s+)familiemedlem(?![\p{L}\p{N}])/giu,
      function (m, d, sp) { var r = NB_DET[d.toLowerCase()]; return (d.charAt(0) === d.charAt(0).toUpperCase() ? r.charAt(0).toUpperCase() + r.slice(1) : r) + sp + 'bofelle'; }],
    [/(?<![\p{L}\p{N}])([Ff])amiliemedlem(met|mer|mene|mets|mers|menes)?(?![\p{L}\p{N}])/gu,
      function (m, f, end) { return cap(f === 'F', NB_MATE[end === undefined ? '' : end]); }],
    [/(?<![\p{L}\p{N}])([Ff])amili(ens|en|ene|enes|ers|er|e)(?![\p{L}\p{N}])/gu,
      function (m, f, end) { return cap(f === 'F', NB_HOME[end === 'e' ? '' : end]); }],
    [/(?<![\p{L}\p{N}])([Ff])amilie(?=\p{L})/gu, function (m, f) { return cap(f === 'F', 'husstands'); }],
  ] },
  fi: { keep: /perhelääkäri\p{L}*|perheauto\p{L}*|perhekirja\p{L}*/giu, rules: [
    [/(?<![\p{L}\p{N}])([Pp])erheenjäsen(en|tä|essä|estä|een|ellä|eltä|elle|enä|eksi|et|ten|iä|issä|istä|iin|illä|iltä|ille|inä|iksi)?(?![\p{L}\p{N}])/gu,
      function (m, f, end) { return cap(f === 'P', FI_MATE[end === undefined ? '' : end]); }],
    [/(?<![\p{L}\p{N}])([Pp])erhe(en|ttä|essä|estä|eseen|ellä|eltä|elle|enä|eksi|et|iden|itä|issä|istä|isiin|illä|iltä|ille|iksi|inä|esi|emme|enne)?(?![\p{L}\p{N}])/gu,
      function (m, f, end) { return cap(f === 'P', FI_HOME[end === undefined ? '' : end]); }],
    [/(?<![\p{L}\p{N}])([Pp])erhe(?=\p{L})/gu, function (m, f) { return cap(f === 'P', 'kotitalous'); }],
  ] },
  hu: { keep: /csal[aá]dorvos\p{L}*|csal[aá]dn[eé]v\p{L}*|csal[aá]dfa\p{L}*|csal[aá]di\s+(?:orvos|aut[oó])\p{L}*/giu, rules: [
    [/(?<![\p{L}\p{N}])([Cc])sal[aá]dtag(\p{L}*)/gu, function (m, f, r) { return (f === 'C' ? 'L' : 'l') + 'akótárs' + huMate(r); }],
    [/(?<![\p{L}\p{N}])([Cc])sal[aá]d(\p{L}*)/gu, function (m, f, r) { return (f === 'C' ? 'H' : 'h') + 'áztartás' + huRest(r); }],
  ] },
  cs: { keep: /rodinn\p{L}*\s+(?:lékař|auto|rozpočet|doktor)\p{L}*|(?:lékař|auto|rozpočet|doktor)\p{L}*\s+rodinn\p{L}*/giu, rules: [
    // instrumental plural ("s členy rodiny" → "se spolubydlícími"; the plural accusative "členy" is handled below)
    [/(?<![\p{L}\p{N}])([Ss]) členy(\s+(?:vaší|tvé|naší|své|této|celé|každé)?\s*)rodiny(?![\p{L}\p{N}])/gu, function (m, c) { return c + 'e spolubydlícími'; }],
    [/(?<![\p{L}\p{N}])([Čč])len(|a|u|ovi|em|ové|y|ů|ům|ech)(\s+(?:vaší|tvé|naší|své|této|celé|každé)?\s*)rodiny(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'Č', CS_MATE[end]); }],
    [/(?<![\p{L}\p{N}])([Rr])odin(ou|ám|ách|ami|a|u|y|ě|o)?(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'R', CS_HOME[end === undefined ? '' : end]); }],
    [/(?<![\p{L}\p{N}])([Rr])odinn(ý|á|é|í|ého|ému|ém|ým|ou|ých|ými)(?![\p{L}\p{N}])/gu,
      function (m, c, end) { return cap(c === 'R', 'společn' + end); }],
    // v / s / z / k before the new words need a vowel ("s společnou" → "se společnou")
    [/(?<![\p{L}\p{N}])([VvSsZzKk]) (spolubydl\p{L}*|společn\p{L}*)/gu, function (m, c, word) { return c + 'e ' + word; }],
  ] },
};

function wgText(code, s) {
  const t = TERMS[code] || TERMS.de;
  const kept = [];
  s = s.replace(t.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; });
  for (const [re, rep] of t.rules) s = s.replace(re, rep);
  s = s.replace(FAM_EMOJI, WG_EMOJI);
  if (kept.length) s = s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]);
  return s;
}
// Flat share variant of an entry (string or plural object), or null if nothing changes
function wgEntry(code, entry) {
  if (typeof entry === 'string') { const w = wgText(code, entry); return w !== entry ? w : null; }
  const out = {};
  let changed = false;
  for (const f of Object.keys(entry)) { out[f] = wgText(code, entry[f]); if (out[f] !== entry[f]) changed = true; }
  return changed ? out : null;
}

/* ---------- the table of server messages (since 2.0.0) ----------
   The server writes its messages in English (pb_hooks/pinn-messages.js → msg('srv.<name>', { … })), the app finds the key
   again and shows the text in the language of the profile (js/servermessages.js, used by apiFetch in js/serveraccess.js).
   Both files are the same and are written here from the English texts of every key srv.* of en.i18n.js – every
   "put", "set", "remove" and "format" renews them. check-keys.js checks that they match. */
const MSG_APP = path.join(ROOT, 'pb_public', 'js', 'servermessages.js');
const MSG_HOOK = path.join(ROOT, 'pb_hooks', 'pinn-messages.js');
function serverMessagesSource(en) {
  const keys = Object.keys(en).filter(k => k.startsWith('srv.') && !k.includes('#')).sort();
  const rows = keys.map(k => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(en[k]) + ',');
  return [
    '/* pinn. – messages of the server (since 2.0.0). Written by .github/scripts/i18n-keys.js – do not edit by hand.',
    '   This exact file exists twice: pb_public/js/servermessages.js (app) and pb_hooks/pinn-messages.js (server).',
    '   The server writes every message for the app in English: msg(\'srv.<name>\', { name: … }) fills the English text of the key.',
    '   The app recognises the text again (match → key and values) and shows it in the language of the profile – also when',
    '   the message comes back inside another one ("Could not save: {error}"). New message: add the key srv.<name> with all',
    '   languages (node .github/scripts/i18n-keys.js put <map.json>), then use msg() on the server. */',
    '(function (root) {',
    "  'use strict';",
    '  var T = {',
    ...rows,
    '  };',
    '',
    '  // English text of a key, placeholders {name} filled (plural object: "one" for n = 1, otherwise "other")',
    '  function msg(key, vals) {',
    '    var t = T[key];',
    '    if (t === undefined) return key;',
    "    if (typeof t === 'object') t = (vals && Number(vals.n) === 1 && t.one) ? t.one : t.other;",
    '    return String(t).replace(/\\{(\\w+)\\}/g, function (m, k) { return vals && vals[k] !== undefined && vals[k] !== null ? String(vals[k]) : m; });',
    '  }',
    '',
    '  // Text of the server → { key, vals } (null if it is not one of these messages)',
    '  var exact = null, patterns = null;',
    '  function index() {',
    '    exact = {}; patterns = [];',
    '    Object.keys(T).forEach(function (key) {',
    "      var forms = typeof T[key] === 'object' ? Object.keys(T[key]).map(function (f) { return T[key][f]; }) : [T[key]];",
    '      forms.forEach(function (t) {',
    '        if (t.indexOf(\'{\') < 0) { if (!exact[t]) exact[t] = key; return; }',
    '        var names = [];',
    "        var src = t.split(/(\\{\\w+\\})/).map(function (part) {",
    '          var m = /^\\{(\\w+)\\}$/.exec(part);',
    "          if (m) { names.push(m[1]); return '([\\\\s\\\\S]*?)'; }",
    "          return part.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');",
    "        }).join('');",
    "        patterns.push({ key: key, names: names, re: new RegExp('^' + src + '$'), fixed: t.replace(/\\{\\w+\\}/g, '').length });",
    '      });',
    '    });',
    '    // the most specific text first (more fixed words)',
    '    patterns.sort(function (a, b) { return b.fixed - a.fixed; });',
    '  }',
    '  function match(text) {',
    "    if (typeof text !== 'string') return null;",
    '    if (!exact) index();',
    '    var s = text.trim();',
    '    if (exact[s]) return { key: exact[s], vals: {} };',
    '    for (var i = 0; i < patterns.length; i++) {',
    '      var m = patterns[i].re.exec(s);',
    '      if (!m) continue;',
    '      var vals = {};',
    '      patterns[i].names.forEach(function (n, j) { vals[n] = m[j + 1]; });',
    '      return { key: patterns[i].key, vals: vals };',
    '    }',
    '    return null;',
    '  }',
    '',
    '  var api = { T: T, msg: msg, match: match, has: function (key) { return T[key] !== undefined; } };',
    "  if (typeof module === 'object' && module && module.exports) module.exports = api;",
    '  else if (root) {',
    '    root.PINN_SERVER_MESSAGES = api;',
    '    // Marks this file as loaded – the start check in index.html reports missing app files',
    "    (root.PINN_PARTS = root.PINN_PARTS || []).push('servermessages');",
    '  }',
    "})(typeof window !== 'undefined' ? window : this);",
    '',
  ].join('\n');
}
function writeServerMessages(en) {
  const src = serverMessagesSource(en);
  for (const f of [MSG_APP, MSG_HOOK]) if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== src) fs.writeFileSync(f, src);
}

/* ---------- one entry for one language ---------- */
function fit(code, key, e) {
  if (typeof e === 'string') return e;
  if (!e || typeof e !== 'object') throw new Error(key + ' (' + code + '): a text must be a string or an object of plural forms');
  const forms = K.forms(code);
  // zh, ja, ko have a single form: the "other" text of the given forms is kept
  if (forms.length === 1) {
    if (typeof e.other !== 'string') throw new Error(key + ' (' + code + '): plural form "other" missing');
    return { other: e.other };
  }
  const out = {};
  for (const f of forms) {
    if (typeof e[f] !== 'string') throw new Error(key + ' (' + code + '): plural form "' + f + '" missing (' + code + ' needs ' + forms.join(', ') + ')');
    out[f] = e[f];
  }
  // "other" may always be given in addition (Russian: fractions, otherwise js/textcore.js falls back to "few")
  if (typeof e.other === 'string' && !forms.includes('other')) out.other = e.other;
  for (const f of Object.keys(e)) if (!forms.includes(f) && f !== 'other') throw new Error(key + ' (' + code + '): unknown plural form "' + f + '"');
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const langs = languages();
  const files = {};
  for (const l of langs) { const f = loadKeys(l.code); if (f) files[l.code] = f.data; }
  const save = () => { for (const l of langs) if (files[l.code]) writeKeys(l, files[l.code]); if (files.en) writeServerMessages(files.en); };
  const keyOk = key => /^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9]+)+(#wg)?$/.test(key);

  if (cmd === 'put') {
    if (!args[1]) return usage();
    const map = JSON.parse(fs.readFileSync(path.resolve(args[1]), 'utf8'));
    const errors = [];
    for (const [key, spec] of Object.entries(map)) {
      if (!keyOk(key)) { errors.push(key + ': keys look like area.part.name (letters and digits, dots between)'); continue; }
      if (spec === null) { for (const c of Object.keys(files)) { delete files[c][key]; delete files[c][key + '#wg']; } continue; }
      const own = key.endsWith('#wg');
      for (const l of langs) {
        if (spec[l.code] === undefined) { if (!l.hidden) errors.push(key + ': text for "' + l.code + '" missing'); continue; }
        if (!files[l.code]) { if (l.hidden) files[l.code] = {}; else { errors.push(l.code + '.i18n.js missing'); continue; } }
        try {
          const e = fit(l.code, key, spec[l.code]);
          files[l.code][key] = e;
          if (own) continue;
          delete files[l.code][key + '#wg'];
          const wg = noWg(key) ? null : wgEntry(l.code, e);
          if (wg) files[l.code][key + '#wg'] = wg;
        } catch (e) { errors.push(e.message); }
      }
    }
    if (errors.length) { errors.forEach(e => console.error('✗ ' + e)); console.error('nothing written'); process.exit(1); }
    save();
    console.log('✓ ' + Object.keys(map).length + ' key(s) written');
  } else if (cmd === 'todo') {
    const [, code, out, ...prefixes] = args;
    if (!code || !out || !langs.some(l => l.code === code)) return usage();
    const en = files.en || {};
    const have = files[code] || {};
    const todo = {};
    for (const key of Object.keys(en).sort(order)) {
      if (key.includes('#') || Object.prototype.hasOwnProperty.call(have, key)) continue;
      if (prefixes.length && !prefixes.some(p => key.startsWith(p))) continue;
      todo[key] = en[key];
    }
    fs.writeFileSync(path.resolve(out), JSON.stringify(todo, null, 1) + '\n');
    const total = Object.keys(en).filter(k => !k.includes('#')).length;
    const done = Object.keys(have).filter(k => !k.includes('#') && Object.prototype.hasOwnProperty.call(en, k)).length;
    console.log('✓ ' + Object.keys(todo).length + ' key(s) to translate written to ' + out + ' (' + code + ': ' + done + ' of ' + total + ' done)');
  } else if (cmd === 'lang') {
    const [, code, file] = args;
    const lang = langs.find(l => l.code === code);
    if (!lang || !file) return usage();
    if (code === 'en') throw new Error('English is the reference – use put for new keys');
    const map = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
    const en = files.en || {};
    const names = e => { const s = new Set(); (typeof e === 'string' ? [e] : Object.values(e)).forEach(t => (String(t).match(/\{(\w+)\}/g) || []).forEach(n => s.add(n))); return [...s].sort().join(','); };
    const data = files[code] = files[code] || {};
    const errors = [];
    for (const [key, spec] of Object.entries(map)) {
      const plain = key.split('#')[0];
      if (!keyOk(key)) { errors.push(key + ': keys look like area.part.name (letters and digits, dots between)'); continue; }
      if (!Object.prototype.hasOwnProperty.call(en, plain)) { errors.push(key + ': not in en.i18n.js'); continue; }
      if (spec === null) { delete data[key]; if (key === plain) delete data[key + '#wg']; continue; }
      try {
        const e = fit(code, key, spec);
        if (names(e) !== names(en[plain])) throw new Error(key + ' (' + code + '): placeholders ' + (names(e) || '–') + ' instead of ' + (names(en[plain]) || '–'));
        data[key] = e;
        if (key !== plain) continue;
        delete data[key + '#wg'];
        const wg = noWg(key) ? null : wgEntry(code, e);
        if (wg) data[key + '#wg'] = wg;
      } catch (e) { errors.push(e.message); }
    }
    if (errors.length) { errors.forEach(e => console.error('✗ ' + e)); console.error('nothing written'); process.exit(1); }
    writeKeys(lang, data);
    const total = Object.keys(en).filter(k => !k.includes('#')).length;
    const done = Object.keys(data).filter(k => !k.includes('#') && Object.prototype.hasOwnProperty.call(en, k)).length;
    console.log('✓ ' + Object.keys(map).length + ' text(s) written to ' + code + '.i18n.js (' + done + ' of ' + total + ' keys)');
  } else if (cmd === 'set') {
    const [, key, code, text] = args;
    const lang = langs.find(l => l.code === code);
    if (!key || !lang || text == null) return usage();
    if (!keyOk(key)) throw new Error(key + ': keys look like area.part.name (letters and digits, dots between)');
    files[code] = files[code] || {};
    files[code][key] = /^\s*\{/.test(text) ? JSON.parse(text) : text;
    save();
    console.log('✓ ' + key + ' (' + code + ')');
  } else if (cmd === 'remove') {
    const key = args[1];
    if (!key) return usage();
    for (const code of Object.keys(files)) { delete files[code][key]; delete files[code][key + '#wg']; }
    save();
    console.log('✓ removed ' + key);
  } else if (cmd === 'format') {
    save();
    console.log('✓ formatted');
  } else usage();
}
function usage() {
  console.log('usage: node .github/scripts/i18n-keys.js put <map.json>\n' +
    '       node .github/scripts/i18n-keys.js set <key> <lang> "<text>"\n' +
    '       node .github/scripts/i18n-keys.js remove <key>\n' +
    '       node .github/scripts/i18n-keys.js format\n' +
    '       node .github/scripts/i18n-keys.js todo <lang> <out.json> [prefix …]\n' +
    '       node .github/scripts/i18n-keys.js lang <lang> <map.json>');
  process.exitCode = 1;
}

module.exports = { languages, loadKeys, writeKeys, wgText, wgEntry, noWg, NO_WG, I18N_DIR, serverMessagesSource, writeServerMessages, MSG_APP, MSG_HOOK };
if (require.main === module) {
  try { main(); } catch (e) { console.error('✗ ' + e.message); process.exit(1); }
}
