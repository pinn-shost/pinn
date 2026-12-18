/* pinn. – Standard names of stored data (js/standardnames.js)
   Since 1.119.1. Classic script, no build step, loaded right after js/langsettings.js.
   pinn. stores the names of its predefined categories, storage locations, kitchen appliances, funds and the
   titles of automatic household tasks as they were created: in German up to 1.193, the names the server creates
   since 2.0.0 in English (STD_NAME_KEYS_EN – funds, waste types, task titles, stand-ins like "Unknown"). The data is
   NEVER changed – only the display is translated (English standard names in German, too):
   - i18nT(name)          a stored name -> name in the app language, if it is one of the known standard names
                          (STD_NAME_KEYS). Renamed or own names are returned unchanged. Also translates the
                          titles of automatic household tasks („Reinigung: Bad“, „🗑️ Restmüll rausbringen: Bad“).
   - stdUnit(unit, n)     a German package unit („Dose“, „Packungen“ …) -> singular/plural in the app language,
                          or '' if it is not a known unit (js/pantry.js → unitForCount uses it).
   The texts are the keys std.* in pb_public/i18n/<code>.i18n.js (no flat share variants). In German nothing
   is looked up. New standard name: add a line here and the key in all language files
   (.github/CONTRIBUTING.md → "Texts"). */

// German standard name (as stored) -> text key
const STD_NAME_KEYS = {
  'Frühstück': 'std.recipeCat.breakfast',
  'Mittagessen': 'std.recipeCat.lunch',
  'Abendessen': 'std.recipeCat.dinner',
  'Warme Speisen': 'std.recipeCat.hotDishes',
  'Kalte Speisen': 'std.recipeCat.coldDishes',
  'Kuchen & Süßes': 'std.recipeCat.cakesSweets',
  'Snacks': 'std.recipeCat.snacks',
  'Getränke': 'std.recipeCat.drinks',
  'Lebensmittel': 'std.finCat.groceries',
  'Drogerie': 'std.finCat.drugstore',
  'Baumarkt': 'std.finCat.diy',
  'Haushalt & Wohnen': 'std.finCat.household',
  'Kleidung': 'std.finCat.clothing',
  'Gesundheit': 'std.finCat.health',
  'Auto & Mobilität': 'std.finCat.transport',
  'Essen gehen': 'std.finCat.diningOut',
  'Freizeit': 'std.finCat.leisure',
  'Kinder': 'std.finCat.children',
  'Geschenke': 'std.finCat.gifts',
  'Abos & Verträge': 'std.finCat.subscriptions',
  'Versicherungen': 'std.finCat.insurance',
  'Sparen': 'std.finCat.savings',
  'Einnahmen': 'std.finCat.income',
  'Sonstiges': 'std.finCat.other',
  'Strom & Gas': 'std.contractCat.energy',
  'Internet & Telefon': 'std.contractCat.internet',
  'Handy': 'std.contractCat.mobile',
  'Streaming & Abos': 'std.contractCat.streaming',
  'Wohnen': 'std.contractCat.housing',
  'Sport & Freizeit': 'std.contractCat.leisure',
  'Kredite & Finanzierung': 'std.contractCat.loans',
  'Zeitung & Magazine': 'std.contractCat.press',
  'Steuern & Abgaben': 'std.contractCat.taxes',
  'Sonstige': 'std.contractCat.other',
  'Obst & Gemüse': 'std.pantryCat.fruitVeg',
  'Milch & Käse': 'std.pantryCat.dairy',
  'Fleisch & Fisch': 'std.pantryCat.meatFish',
  'Brot & Backwaren': 'std.pantryCat.bread',
  'Nudeln, Reis & Co.': 'std.pantryCat.pastaRice',
  'Konserven': 'std.pantryCat.canned',
  'Backen': 'std.pantryCat.baking',
  'Gewürze & Öle': 'std.pantryCat.spices',
  'Süßes & Snacks': 'std.pantryCat.sweets',
  'Tiefkühl': 'std.pantryCat.frozen',
  'Drogerie & Hygiene': 'std.pantryCat.toiletries',
  'Haushalt & Putzen': 'std.pantryCat.household',
  'Kühlschrank': 'std.place.fridge',
  'Gefrierschrank': 'std.place.freezer',
  'Vorratsschrank': 'std.place.cupboard',
  'Keller': 'std.place.cellar',
  'Bad': 'std.place.bathroom',
  'Kaufbelege & Garantie': 'std.docCat.purchases',
  'Ausweise & Urkunden': 'std.docCat.ids',
  'Wohnen & Nebenkosten': 'std.docCat.housing',
  'Auto & Fahrzeuge': 'std.docCat.vehicles',
  'Arbeit & Gehalt': 'std.docCat.work',
  'Steuern & Behörden': 'std.docCat.taxes',
  'Bank & Finanzen': 'std.docCat.bank',
  'Schule & Zeugnisse': 'std.docCat.school',
  'Bedienungsanleitungen': 'std.docCat.manuals',
  'Haustiere': 'std.docCat.pets',
  'Backofen': 'std.tool.oven',
  'Mixer': 'std.tool.blender',
  'Küchenmaschine': 'std.tool.foodProcessor',
  'Thermomix': 'std.tool.thermomix',
  'Heißluftfritteuse': 'std.tool.airfryer',
  'Grill': 'std.tool.grill',
  'Reinigung': 'std.cleanCat.cleaning',
  'Aufräumen': 'std.cleanCat.tidying',
  'Restmüll': 'std.waste.general',
  'Biomüll': 'std.waste.organic',
  'Papiermüll': 'std.waste.paper',
  'Gelber Sack': 'std.waste.recycling',
  'Altglas': 'std.waste.glass',
  'Haushaltskasse': 'std.misc.householdFund',
  'Kasse': 'std.misc.fund',
  'Rezepte Familie': 'std.misc.recipePool',
  'Unbekannt': 'std.misc.unknown',
  'Müll': 'std.misc.waste',
  'Mama': 'std.role.mum',
  'Papa': 'std.role.dad',
  'Kind': 'std.role.child',
  'Oma': 'std.role.grandma',
  'Opa': 'std.role.grandpa',
};
// English standard names the server writes since 2.0.0 (pinn-textcore.js taskTitle, pinn-funds.js, pinn-waste.js) ->
// text key – translated in every language, German included
const STD_NAME_KEYS_EN = {
  'General waste': 'std.waste.general',
  'Organic waste': 'std.waste.organic',
  'Paper waste': 'std.waste.paper',
  'Recycling bag': 'std.waste.recycling',
  'Waste glass': 'std.waste.glass',
  'Cleaning': 'std.cleanCat.cleaning',
  'Household fund': 'std.misc.householdFund',
  'Fund': 'std.misc.fund',
  'Family': 'app.family',
  'Unknown': 'std.misc.unknown',
  'Waste': 'std.misc.waste',
  'Waste calendar': 'settings.waste.title',
};
STD_NAME_KEYS['Familie'] = 'app.family';
STD_NAME_KEYS['Müllkalender'] = 'settings.waste.title';
STD_NAME_KEYS['Abfallkalender'] = 'settings.waste.title';
// German package unit (singular and plural, lower case) -> text key with the forms one/other
const STD_UNIT_KEYS = {
  'stück': 'std.unit.piece',
  'dose': 'std.unit.can',
  'dosen': 'std.unit.can',
  'packung': 'std.unit.pack',
  'packungen': 'std.unit.pack',
  'flasche': 'std.unit.bottle',
  'flaschen': 'std.unit.bottle',
  'kiste': 'std.unit.crate',
  'kisten': 'std.unit.crate',
  'rolle': 'std.unit.roll',
  'rollen': 'std.unit.roll',
  'tube': 'std.unit.tube',
  'tuben': 'std.unit.tube',
  'glas': 'std.unit.jar',
  'gläser': 'std.unit.jar',
  'tüte': 'std.unit.bag',
  'tüten': 'std.unit.bag',
  'tafel': 'std.unit.slab',
  'tafeln': 'std.unit.slab',
  'schachtel': 'std.unit.box',
  'schachteln': 'std.unit.box',
  'beutel': 'std.unit.pouch',
  'becher': 'std.unit.tub',
  'spray': 'std.unit.spray',
  'sprays': 'std.unit.spray',
  'sprühflasche': 'std.unit.sprayBottle',
  'sprühflaschen': 'std.unit.sprayBottle',
  'paket': 'std.unit.package',
  'pakete': 'std.unit.package',
  'karton': 'std.unit.carton',
  'kartons': 'std.unit.carton',
  'sack': 'std.unit.sack',
  'säcke': 'std.unit.sack',
  'netz': 'std.unit.net',
  'netze': 'std.unit.net',
  'bund': 'std.unit.bunch',
  'kopf': 'std.unit.head',
  'köpfe': 'std.unit.head',
  'zehe': 'std.unit.clove',
  'zehen': 'std.unit.clove',
  'scheibe': 'std.unit.slice',
  'scheiben': 'std.unit.slice',
  'stange': 'std.unit.stick',
  'stangen': 'std.unit.stick',
  'kanister': 'std.unit.canister',
  'eimer': 'std.unit.bucket',
  'riegel': 'std.unit.bar',
  'kapsel': 'std.unit.capsule',
  'kapseln': 'std.unit.capsule',
  'tablette': 'std.unit.tablet',
  'tabletten': 'std.unit.tablet',
  'portion': 'std.unit.portion',
  'portionen': 'std.unit.portion',
  'päckchen': 'std.unit.sachet',
};

function stdLangIsGerman() { return !window.PINN_I18N || PINN_I18N.current === 'de'; }
// Text of a key, or '' if the language file does not have it (then the stored name stays)
function stdKeyText(key, vals) { return window.PINN_I18N && PINN_I18N.has && PINN_I18N.has(key) ? tk(key, vals) : ''; }
// Only the bare name: standard name -> translation, otherwise null. onlyEn: only the English names (German app:
// German names are shown as stored)
function stdNameKey(name, onlyEn) {
  if (Object.prototype.hasOwnProperty.call(STD_NAME_KEYS_EN, name)) return STD_NAME_KEYS_EN[name];
  if (onlyEn) return '';
  return Object.prototype.hasOwnProperty.call(STD_NAME_KEYS, name) ? STD_NAME_KEYS[name] : '';
}
function stdNameOnly(name, onlyEn) {
  const key = stdNameKey(name, onlyEn);
  return key ? (stdKeyText(key) || null) : null;
}
// Titles of automatic household tasks (js/textcore.js taskTitle – English since 2.0.0, German before):
// "<icon> Take out <waste type>: <room>" / "<icon> <waste type> rausbringen: <room>" and "<cleaning category>: <room>"
function stdTaskTitle(t, onlyEn) {
  const w = PINN_TEXTKERN.taskTitle.parseWaste(t);
  if (w && !(onlyEn && w.former)) {
    const out = stdKeyText('std.task.takeOut', { waste: stdNameOnly(w.label) || w.label, room: w.room ? (stdNameOnly(w.room, onlyEn) || w.room) : (stdKeyText('std.misc.unknown') || '') });
    return out ? w.icon + ' ' + out : null;
  }
  const m = /^([^:]{2,40}): (.+)$/.exec(t);
  if (m) {
    const key = stdNameKey(m[1], onlyEn);
    const cat = key ? stdKeyText(key) : '';
    if (cat && /^std\.cleanCat\./.test(key)) return cat + ': ' + (stdNameOnly(m[2], onlyEn) || m[2]);
  }
  return null;
}
// Stored name -> display name in the app language (spaces at the edges are kept). In German only the English
// standard names (since 2.0.0) are translated – German ones are shown as stored.
function i18nT(s) {
  if (typeof s !== 'string' || !s) return s;
  const onlyEn = stdLangIsGerman();
  const core = s.trim();
  if (!core) return s;
  const out = stdNameOnly(core, onlyEn) || stdTaskTitle(core, onlyEn);
  if (!out) return s;
  return s.slice(0, s.indexOf(core)) + out + s.slice(s.indexOf(core) + core.length);
}
// German package unit -> unit in the app language with the right singular/plural ('' = unknown or German)
function stdUnit(unit, n) {
  if (stdLangIsGerman()) return '';
  const key = STD_UNIT_KEYS[String(unit || '').trim().toLowerCase()];
  return key ? stdKeyText(key, { n: Number(n) }) : '';
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('standardnames');
