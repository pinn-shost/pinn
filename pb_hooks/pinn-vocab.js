/* pinn. – stored vocabulary (since 2.0.0, stage F2). The ONE table of former (German) VALUES that the app and the
   server store in data, with their English replacements. This exact file exists twice: pb_public/js/vocab.js (app) and
   pb_hooks/pinn-vocab.js (server) – check-keys.js makes sure both are byte-identical.
   Rule "store English, recognise the former": everything new is stored with the English value; a former value (old
   backup, old data export, an offline queue of an older app, an add-on not adapted to 2.0) is understood everywhere
   and rewritten once at the start of the server (pinn-schema.js, step 6 "English values").
   - value(kind, v)      former -> English (anything else is returned unchanged)
   - former(kind, v)     English -> former (answers through a former route address)
   - ref(s) / formerRef(s)   "vertrag:<id>" <-> "contract:<id>" (references of finance documents, expense categories)
   - areaToNew(key, v) / areaToFormer(key, v)   values and keys inside the data of a family area (pantryItems,
     trashBins …; AREA below). areaDataToNew/areaDataToFormer take a whole { key: value } object.
   - formerGetters(data)   renamed keys of area data as hidden getters with their former name (for add-ons)
   - changed(kind, v)    true if v is a former value of that kind
   - fundDataToNew/fundDataToFormer(data)   the finance data of a fund (categories, recurring entries, contracts,
     depots, positions …; FUND below)
   - expenseToNew/expenseToFormer(e)   category and link of a booking ({ category, link } or { category, reference })
   - pushToNew(msg)      a push message { title, text, url, tag, until, image, raw, notice, dk } – the former keys (titel,
     bis, bild, roh, hinweis) are taken over; url and tag English (stage F2b)
   - link(url) / linkBoth(url)   app link: parameters and values English (linkBoth keeps the former ones as well, for
     add-ons not adapted to 2.0); tag(t) / formerTag(t)   prefix of a push tag
   - designToNew/designToFormer(values) / designGetters(values)   the values of the personal design of a profile
    (language, region, money format, emergency numbers, automatic dark mode; DESIGN below, stage F2c; the menu bar, the
    tiles and shortcuts of the overview and the default scope of the calendar view, stage F3a)
   - kinds of IDs of the app (stage F3a): "view" (pages; also the value of the link parameter "page"), "tile", "finTab",
    "shortcut" – the app turns a former ID into the English one wherever it takes one (setView, isViewAllowed, menu locks,
    manifests of add-ons …); stage F3b: "settingsGroup" (group of an add-on card in the settings menu) and
    "calendarTarget" (column "for me" / "family" of an account calendar)
   - kinds without data of their own (stage F2c): "maintenance" (status of the maintenance script, automatic updates),
    "errorCode" ({ code } of answers – pinn-routes.js answer() gives a former address the former code), "setup" (choices
    of the set-up wizard)
  A value renamed later: add "former": "new" to its kind below. A new kind: add it to VOCAB (and, if it lives in area
   data, to AREA). */
(function (root) {
  'use strict';
  var VOCAB = {
    // notices (the bell): kind of a notice
    noticeKind: {
      'einkauf': 'shopping', 'einkauf-ab': 'shopping-done', 'einkauf-weg': 'shopping-removed',
      'einkaufsliste': 'shopping-list', 'einkaufsliste-um': 'shopping-list-renamed', 'einkaufsliste-weg': 'shopping-list-removed',
      'liste': 'list', 'liste-neu': 'list-new', 'liste-ab': 'list-done', 'liste-um': 'list-renamed', 'liste-weg': 'list-removed',
      'essen': 'meal', 'rezept': 'recipe', 'aufgabe': 'task', 'aufgabe-ab': 'task-done', 'termin': 'event', 'vorrat': 'pantry',
      'mitglied': 'member', 'notfallpass': 'emergency-pass', 'ausgabe': 'expense', 'ausgleich': 'settlement',
      'fahrzeug-log': 'vehicle-log', 'vertrag': 'contract', 'fahrzeug': 'vehicle', 'dokument': 'document',
    },
    // notices: fixed targets (otherwise the target is an ID)
    noticeTarget: { 'rezepte': 'recipes', 'vorrat': 'pantry', 'familie': 'family', 'aufgaben': 'tasks', 'kalender': 'calendar',
      'dokumente': 'documents' },
    // notices: type (list type, household task, shopping)
    noticeType: { 'einkauf': 'shopping', 'haushalt': 'household' },
    // finance documents: type of the document
    finDocType: { 'vertrag': 'contract', 'rechnung': 'invoice', 'beleg': 'receipt', 'kuendigung': 'cancellation',
      'bestaetigung': 'confirmation', 'schreiben': 'letter', 'fzschein': 'registration', 'hubericht': 'inspection',
      'werkstatt': 'workshop', 'garantie': 'warranty', 'sonstiges': 'other' },
    // prefixes of references "<prefix>:<id>" (finance documents, links of bookings and recurring entries)
    refPrefix: { 'vertrag': 'contract', 'ausgabe': 'expense', 'spar': 'position', 'kind': 'child', 'fahrzeug': 'vehicle',
      'haus': 'home' },   // home: link of bookings of the add-on Home (stage G5, 2.0.4)
    // finances: default categories of bookings ("ausgleich" = settlement in a shared fund)
    finCategory: { 'lebensmittel': 'groceries', 'drogerie': 'drugstore', 'baumarkt': 'diy', 'haushalt': 'household',
      'kleidung': 'clothing', 'gesundheit': 'health', 'mobilitaet': 'transport', 'essen_gehen': 'dining_out',
      'freizeit': 'leisure', 'kinder': 'children', 'geschenke': 'gifts', 'abos': 'subscriptions', 'versicherungen': 'insurance',
      'sparen': 'savings', 'einkommen': 'income', 'sonstiges': 'other', 'ausgleich': 'settlement' },
    // finances → contracts: default categories
    contractCategory: { 'versicherung': 'insurance', 'energie': 'energy', 'mobilfunk': 'mobile', 'wohnen': 'housing',
      'auto': 'car', 'freizeit': 'leisure', 'kredit': 'loans', 'zeitung': 'press', 'abgaben': 'taxes', 'sonstiges': 'other' },
    // documents: default categories and their extra fields
    docCategory: { 'gesundheit': 'health', 'kaufbelege': 'purchases', 'ausweise': 'ids', 'versicherungen': 'insurance',
      'wohnen': 'housing', 'fahrzeuge': 'vehicles', 'arbeit': 'work', 'steuern': 'taxes', 'schule': 'school',
      'anleitungen': 'manuals', 'haustiere': 'pets', 'sonstiges': 'other' },
    docFields: { 'kauf': 'purchase', 'ablauf': 'expiry' },
    // savings: kind of a position and the fixed ID of the main depot
    goalKind: { 'aktie': 'share', 'fonds': 'fund', 'derivat': 'derivative', 'anleihe': 'bond', 'wertpapier': 'security',
      'ziel': 'goal' },
    depotId: { 'haupt': 'main' },
    // kids: rewards for stars, kind and state of a star log entry
    rewardType: { 'geld': 'money', 'medien': 'screen', 'wunsch': 'wish' },
    starKind: { 'tausch': 'exchange' },
    // period of a task of the kids' page (stage G, 2.0.4; 'nacht' = the time without tasks)
    kidPeriod: { 'ganztags': 'allday', 'morgens': 'morning', 'mittags': 'midday', 'nachmittags': 'afternoon', 'abends': 'evening',
      'nacht': 'night' },
    starState: { 'offen': 'open', 'nein': 'declined' },
    // push: first part of a tag ("<prefix>-<id>"; the bell uses it as the type of a push notice)
    tagPrefix: { 'aufgabe': 'task', 'aufgabe-erinnerung': 'task-reminder', 'termin': 'event', 'zuweisung': 'assignment',
      'kind': 'child', 'kind-alle': 'child-all', 'alle-erledigt': 'all-done', 'tagesuebersicht': 'daily', 'muell': 'waste',
      'einkauf': 'shopping', 'belohnung': 'reward', 'vertrag': 'contract', 'dokument': 'document', 'ausgleich': 'settlement',
      'kasse': 'fund', 'geburtstag': 'birthday', 'ausblick-woche': 'outlook-week', 'ausblick-monat': 'outlook-month',
      'ausblick': 'outlook', 'ausblick-jahr': 'outlook-year', 'vorrat': 'pantry', 'vorrat-ablauf': 'pantry-expiry', 'packliste': 'packing-list', 'sicherheit': 'security',
      // add-ons (stage G, 2.0.2; health 2.0.3; board 2.0.4)
      'abstimmung': 'poll', 'ausleihe': 'loan', 'gesundheit': 'health', 'pinnwand': 'board', 'pinnwand-antwort': 'board-reply',
      'pinnwand-reaktion': 'board-reaction', 'pinnwand-stimme': 'board-vote', 'pinnwand-erinnerung': 'board-reminder',
      'ortung': 'location', 'ortung-teilen': 'location-share', 'ortung-unterwegs': 'location-way', 'ortung-einmal': 'location-once',
      'laden': 'shop', 'wobistdu': 'whereareyou', 'haustiere': 'pets', 'futter': 'feeder' },
    // app links "/?<parameter>=<value>": parameters of the core (add-ons keep theirs until they are adapted)
    linkParam: { 'aufgabe': 'task', 'termin': 'event', 'familie': 'family', 'ausblick': 'outlook', 'wobistdu': 'whereAreYou',
      'seite': 'page', 'kasse': 'fund', 'heimweg': 'wayHome', 'liste': 'list', 'hinweise': 'notices', 'hinweis': 'note',
      'vorrat': 'pantry', 'vertrag': 'contract', 'sterne': 'stars', 'protokoll': 'log', 'packliste': 'packingList',
      'titel': 'title', 'dokument': 'document', 'geburtstag': 'birthday', 'konto': 'account', 'grund': 'reason',
      'privat': 'personal', 'ausgabe': 'expense', 'rezept': 'recipe', 'mitglied': 'member', 'fahrzeug': 'vehicle',
      'von': 'from', 'bis': 'until', 'ort': 'place', 'art': 'kind', 'schluessel': 'key', 'urlaub': 'trip', 'wetter': 'weather',
      'essen': 'meals', 'listen': 'lists', 'einkauf': 'shopping',
      // parameters of add-ons (stage G, 2.0.2; health 2.0.3; board, pet 2.0.4)
      'abstimmung': 'poll', 'leihe': 'loan', 'gesundheit': 'health', 'pinnwand': 'board', 'haustier': 'pet' },
    // values of some link parameters (English parameter name -> kind)
    // (the page "jahr" of the add-on Year review keeps its kind until the add-on is adapted)
    outlookLink: { 'woche': 'week', 'monat': 'month', 'jahr': 'year' },   // 'jahr': page of the add-on Year review (stage G, 2.0.2)
    pantryLink: { 'ablauf': 'expiry' },
    // ?health=<kind> of the add-on Health (stage G, 2.0.3)
    healthLink: { 'trinken': 'drink', 'medikamente': 'meds', 'haende': 'hands', 'sonne': 'sun', 'schlaf': 'bed', 'geschlafen': 'slept',
      'obst': 'fruit', 'zecken': 'tick', 'vorsorge': 'checkup' },
    googleLink: { 'verbunden': 'connected', 'fehler': 'error' },
    // dashboard background: gradient presets
    gradient: { 'morgen': 'dawn', 'sonne': 'sun', 'lavendel': 'lavender', 'minze': 'mint', 'wald': 'forest', 'meer': 'sea',
      'abend': 'evening', 'nacht': 'night' },
    // household: kinds of waste (bins, waste calendar)
    wasteKind: { 'restmuell': 'general', 'biomuell': 'organic', 'papier': 'paper', 'gelbersack': 'recycling', 'glas': 'glass' },
    // household: weekdays of a schedule (index of Date.getDay(): sun = 0)
    weekday: { 'so': 'sun', 'mo': 'mon', 'di': 'tue', 'mi': 'wed', 'do': 'thu', 'fr': 'fri', 'sa': 'sat' },
    // household: rotation of a rule ('fair' stays)
    rotate: { 'reihum': 'round_robin' },
    // lists: type of a list (the others were English already)
    // list templates (IDs; also "kind" of the link of a packing list reminder), state of a gift, organ donor card (2.0.4)
    listTemplate: { 'sommer': 'summer', 'kurztrip': 'citytrip', 'haustier': 'pet', 'krankenhaus': 'hospital', 'geburt': 'birth', 'kindergeburtstag': 'kidsbirthday', 'wickeltasche': 'changingbag', 'wandern': 'hiking', 'schwimmbad': 'swimming', 'geschaeftsreise': 'business', 'weihnachten': 'christmas', 'geburtstag': 'birthday', 'ostern': 'easter', 'muttertag': 'mothersday', 'vatertag': 'fathersday', 'hochzeit': 'wedding', 'einschulung': 'enrolment', 'ideen': 'ideas', 'wunsch': 'wish', 'wunsch_xmas': 'wish_xmas', 'wunsch_geb': 'wish_birthday', 'umzug': 'moving', 'schulstart': 'schoolstart', 'hauscheck': 'housecheck', 'ausfluege': 'trips', 'filme': 'films', 'buecher': 'books', 'reiseziele': 'destinations', 'urlaub': 'holiday' },
    giftStatus: { 'idee': 'idea', 'besorgt': 'bought', 'verpackt': 'wrapped', 'verschenkt': 'given' },
    organDonor: { 'ja': 'yes', 'nein': 'no', 'teilweise': 'partial' },
    listType: { 'einkauf': 'shopping', 'leihe': 'loans' },   // 'leihe': tab of the add-on Lending (stage G, 2.0.2)
    // meal plan: meal of the day
    mealType: { 'fruehstueck': 'breakfast', 'mittag': 'lunch', 'abend': 'dinner' },
    // pantry + shopping: default categories
    pantryCategory: { 'obst_gemuese': 'fruit_veg', 'milch': 'dairy', 'fleisch_fisch': 'meat_fish', 'brot': 'bread',
      'nudeln_reis': 'pasta_rice', 'konserven': 'canned', 'backen': 'baking', 'gewuerze': 'spices', 'fruehstueck': 'breakfast',
      'suesses': 'sweets', 'getraenke': 'drinks', 'tiefkuehl': 'frozen', 'drogerie': 'toiletries', 'haushalt': 'household',
      'sonstiges': 'other' },
    // pantry: default storage locations
    pantryLocation: { 'kuehlschrank': 'fridge', 'gefrierschrank': 'freezer', 'vorratsschrank': 'cupboard', 'keller': 'cellar',
      'bad': 'bathroom', 'sonstiges': 'other' },
    // shopping lists: generic stores (brands keep their key) and presets of the special lists
    store: { 'apotheke': 'pharmacy', 'baecker': 'bakery', 'metzger': 'butcher', 'markt': 'market', 'getraenke': 'drinks_market',
      'eigener': 'custom' },
    // shopping: fixed ID of the list of the meal planning
    shoppingList: { 'essensplanung': 'meal_planning' },
    // type of household (app; stored in the settings area as "housing" since 2.0.0 stage D2)
    householdType: { 'familie': 'family', 'wg': 'shared_flat' },
    // maintenance (container "wartung", pinn-maintenance.sh, stage F2c): kind, state and steps of a job, kinds of
    // backups, scope of a restore, plan and result of automatic updates (status.json, backups.json,
    // pb_data/pinn_autoupdate.json)
    maintenance: { 'sichern': 'backup', 'wiederherstellen': 'restore', 'wartet': 'waiting', 'laeuft': 'running',
      'fertig': 'done', 'fehler': 'error', 'warten': 'wait', 'entpacken': 'unpack', 'stoppen': 'stop',
      'einspielen': 'apply', 'starten': 'launch', 'laden': 'download', 'installieren': 'install', 'neustart': 'restart',
      'manuell': 'manual', 'vor-update': 'pre-update', 'vor-wiederherstellung': 'pre-restore', 'alles': 'all',
      'daten': 'data', 'taeglich': 'daily', 'woechentlich': 'weekly', 'keine': 'none', 'gestartet': 'started' },
    // error codes: { code } of route answers, errors of maintenance jobs, reasons (stage F2c); a former route address
    // gets the former code (pinn-routes.js answer())
    errorCode: { 'fehler': 'error', 'rechte': 'rights', 'bestaetigen': 'confirm', 'netz': 'network',
      'startpasswort': 'start_password', 'fehlt': 'missing', 'ungueltig': 'invalid', 'ip_fehlt': 'ip_missing',
      'ko': 'rejected', 'gesperrt': 'blocked', 'aus': 'unreachable', 'unbekannt': 'unknown', 'ordner': 'folder',
      'ordner_fehlt': 'folder_missing', 'ordner_schreibschutz': 'folder_read_only', 'beschaeftigt': 'busy',
      'wartung': 'maintenance', 'datei': 'file', 'aktuell': 'up_to_date', 'speichern': 'save', 'zeit': 'time',
      'rhythmus': 'rhythm', 'profil': 'profile', 'rolle': 'role', 'an': 'still_on', 'pfad': 'path',
      'pruefsumme': 'checksum', 'gross': 'too_large', 'basisFehlt': 'base_missing', 'keineSicherung': 'no_backup',
      'abhaengig': 'needs_bases', 'gebraucht': 'needed_by',   // add-ons (stage G, 2.0.2)
      'keine': 'none', 'familie': 'family', 'sammlung': 'collection', 'datensatz': 'record', 'privat': 'private',
      'abbruch': 'aborted', 'defekt': 'corrupt', 'sichern': 'backup', 'entpacken': 'unpack', 'laden': 'download',
      'paket': 'package', 'installieren': 'install', 'hauptadmin': 'main_admin', 'alt': 'old' },
    // set-up wizard (konfig/setup.json, until 2.0.0 einrichtung.json): choices, source of a value, state of the folder
    setup: { 'keiner': 'none', 'geraet': 'device', 'ja': 'yes', 'einrichtung': 'setup', 'fehlt': 'missing',
      'schreibgeschuetzt': 'read_only' },
    // groups of the settings menu (stage F3b): settings[].group of add-on manifests, pinnAddon.settingsGroups
    settingsGroup: { 'profil': 'profile', 'aussehen': 'appearance', 'mitteilungen': 'notifications', 'familie': 'family',
      'alltag': 'everyday', 'haus': 'tech', 'verwaltung': 'admin', 'hilfe': 'help', 'weitere': 'more' },
    // column of a calendar of an Apple/Google/CalDAV account (stage F3b): selection[].target of the route
    // /api/pinn/calendar/accounts/selection and external[].target of the answer
    calendarTarget: { 'ich': 'me', 'familie': 'family' },
    // pages of the app (view IDs, stage F3a): setView(), links ?page=, the menu bar, guest rights, menu locks, the default
    // scope of the calendar view, help chapters … (pages of add-ons keep their IDs until the add-ons are adapted)
    view: { 'uebersicht': 'overview', 'termine': 'calendar', 'rezepte': 'recipes', 'vorrat': 'pantry', 'einkauf': 'lists',
      'aufgaben': 'tasks', 'haushalt': 'household', 'finanzen': 'finance', 'dokumente': 'documents', 'familie': 'family',
      'einstellungen': 'settings', 'konto': 'account',
      // pages of add-ons (stage G, 2.0.2; also the mark of a menu that left the core, data-nav-slot)
      'pinnwand': 'board', 'fahrzeuge': 'vehicles', 'dienste': 'shifts', 'haus': 'home' },
    // IDs of the add-ons (stage G, 2.0.2): folder addons/<id>, manifest, state of the installation, release tags
    // addon-<id>-<version>, prefix of the IDs of their tiles and shortcuts ("<add-on>.<id>"). Baby, Chat and Home Assistant
    // kept their IDs.
    addon: { 'abstimmung': 'polls', 'ausleihe': 'lending', 'dienstplan': 'shifts', 'fahrzeuge': 'vehicles',
      'gesundheit': 'health', 'haustiere': 'pets', 'kinder': 'kids', 'ortung': 'location', 'pinnwand': 'board',
      'rueckblick': 'review', 'schule': 'school', 'sicherheit': 'security', 'sprache': 'voice', 'zuhause': 'home' },
    // tabs of the family page (famSetTab, provider names "family.pane.<tab>" / "family.shown.<tab>", areas of a menu lock
    // "family:<tab>"; stage G, 2.0.2)
    famTab: { 'schule': 'school', 'tiere': 'pets', 'ortung': 'location', 'gesundheit': 'health', 'notfall': 'health' },
    // tiles of the overview (personal design ovOrder/ovHidden, stage F3a). Tiles of add-ons are "<add-on>.<id>" (the prefix
    // follows "addon"); the IDs they kept from the core (legacyId) became that form in stage G.
    tile: { 'wetter': 'weather', 'geburtstage': 'birthdays', 'familie': 'family', 'vertraege': 'contracts', 'kalender': 'calendar',
      'essen': 'meals', 'aufgaben': 'tasks', 'pinnwand': 'board.board', 'sicherheit': 'security.status' },
    // tabs of the finance page (also the areas of a menu lock "finance:<tab>", stage F3a)
    finTab: { 'ausgaben': 'expenses', 'sparen': 'savings', 'taschengeld': 'allowance', 'vertraege': 'contracts' },
    // shortcuts of the overview (personal design ovShortcuts, stage F3a; shortcuts of add-ons keep their IDs)
    shortcut: { 'einkauf': 'shopping', 'aufgabe': 'task', 'termin': 'event', 'kochen': 'cook', 'putzplan': 'cleaning',
      'vorrat': 'pantry', 'ausgabe': 'expense', 'einnahme': 'income', 'finanzen': 'finance',
      // shortcuts of add-ons with the ID they kept from the core (legacyId; stage G: "<add-on>.<id>" like the others)
      'zettel': 'board.note', 'trinken': 'health.drink', 'haende': 'health.hands', 'medikamente': 'health.meds',
      'unterwegs': 'location.way', 'dienstplan': 'shifts.app', 'pflanzen': 'home.plants', 'haustier': 'pets.pet' },
    // personal design: automatic dark mode (stage F2c)
    darkAuto: { 'aus': 'off', 'zeit': 'time', 'sonne': 'sun' },
    // school (add-on, stage G4, 2.0.4): kind of an entry of a child, what the parents have to do with a letter
    schoolType: { 'schule': 'school', 'kita': 'daycare', 'hort': 'afterschool', 'kurs': 'course' },
    letterAction: { 'unterschreiben': 'sign', 'bezahlen': 'pay', 'mitbringen': 'bring', 'anmelden': 'register', 'lesen': 'read' },
    // vehicles (add-on, stage G4, 2.0.4): kind, drive, fuel, type of a log entry, tire change, tires, result of the inspection
    vehicleKind: { 'auto': 'car', 'motorrad': 'motorcycle', 'wohnmobil': 'camper', 'anhaenger': 'trailer', 'fahrrad': 'bicycle' },
    vehicleDrive: { 'benzin': 'petrol', 'elektro': 'electric', 'wasserstoff': 'hydrogen' },
    vehicleFuel: { 'benzin': 'petrol', 'strom': 'electricity' },
    vehicleLogType: { 'tanken': 'refuel', 'laden': 'charge', 'wartung': 'service', 'reparatur': 'repair', 'reifen': 'tires',
      'pflege': 'care', 'parken': 'parking', 'zubehoer': 'accessories', 'sonstiges': 'other' },
    tireMode: { 'wechsel': 'seasonal', 'ganzjahr': 'allseason', 'keine': 'none' },
    tireSeason: { 'sommer': 'summer', 'ganzjahr': 'allseason' },
    huResult: { 'ohne Mängel': 'none', 'geringe Mängel': 'minor', 'erhebliche Mängel': 'major' },
    // pets (add-on, stage G5, 2.0.4): species, kind of a care item, kind of a diary entry, sex
    petSpecies: { 'hund': 'dog', 'katze': 'cat', 'kaninchen': 'rabbit', 'meerschweinchen': 'guinea_pig', 'vogel': 'bird',
      'fisch': 'fish', 'reptil': 'reptile', 'pferd': 'horse', 'sonstiges': 'other' },
    petCare: { 'impfung': 'vaccination', 'wurmkur': 'deworming', 'parasiten': 'parasites', 'tierarzt': 'vet', 'medikament': 'medication',
      'zahn': 'teeth', 'krallen': 'claws', 'pflege': 'grooming', 'reinigung': 'cleaning', 'sonstiges': 'other' },
    petLogKind: { 'gassi': 'walk', 'futter': 'feed', 'notiz': 'note', 'vorsorge': 'care' },
    petSex: { 'w': 'f' },
    // home (add-on, stage G5, 2.0.4): how a home is used, type, heating, fixed costs (keys of homes[].fix and homeFix of a
    // recurring booking), kind of rent, kind of an invoice, defects, projects, meters, readings, building blocks (= tabs of the
    // page, areas of a menu lock "home:<tab>"), plants, templates of the maintenance plan
    homeMode: { 'miete': 'rent', 'eigentum': 'owned', 'vermietet': 'let' },
    homeType: { 'wohnung': 'flat', 'haus': 'house', 'reihenhaus': 'terraced', 'mfh': 'apartment_building', 'zimmer': 'room' },
    homeHeating: { 'oel': 'oil', 'fernwaerme': 'district', 'waermepumpe': 'heat_pump', 'strom': 'electricity', 'sonstige': 'other' },
    homeFix: { 'nk': 'utilities', 'stellplatz': 'parking', 'hausgeld': 'service_charge', 'grundsteuer': 'property_tax',
      'abgaben': 'levies', 'gebaeude': 'building_insurance', 'let_nk': 'let_utilities' },
    homeRentKind: { 'staffel': 'graduated' },
    homeLogType: { 'moebel': 'furniture', 'geraet': 'appliance', 'boden': 'floor', 'handwerker': 'tradesman', 'reparatur': 'repair',
      'garten': 'garden', 'nebenkosten': 'service_charges', 'energie': 'energy', 'steuer': 'tax', 'versicherung': 'insurance',
      'sonstiges': 'other' },
    homeDefectStatus: { 'offen': 'open', 'gemeldet': 'reported', 'behoben': 'fixed' },
    homeSeverity: { 'klein': 'minor', 'mittel': 'medium', 'gross': 'major' },
    homeProjectStatus: { 'idee': 'idea', 'geplant': 'planned', 'laufend': 'running', 'fertig': 'done' },
    homeProjectArea: { 'dach': 'roof', 'fassade': 'facade', 'fenster': 'windows', 'heizung': 'heating', 'bad': 'bathroom',
      'kueche': 'kitchen', 'elektrik': 'electrics', 'boden': 'floor', 'waende': 'walls', 'keller': 'cellar', 'garten': 'garden',
      'sonstiges': 'other' },
    homeMeterType: { 'strom': 'electricity', 'wasser': 'water', 'warmwasser': 'hot_water', 'waerme': 'heat',
      'heizstrom': 'heating_electricity' },
    homeReadingSource: { 'hand': 'manual', 'ki': 'ai' },
    homeModule: { 'uebersicht': 'overview', 'maengel': 'defects', 'kosten': 'costs', 'zaehler': 'meters', 'wartung': 'maintenance',
      'garten': 'garden', 'schluessel': 'keys' },
    homePlantPlace: { 'innen': 'indoor', 'balkon': 'balcony', 'garten': 'garden' },
    homePlantTemplate: { 'gruen': 'green', 'orchidee': 'orchid', 'kaktus': 'cactus', 'kraeuter': 'herbs', 'balkon': 'balcony',
      'kuebel': 'tub', 'tomate': 'tomato', 'beet': 'bed', 'jung': 'young_tree', 'rasen': 'lawn', 'maehen': 'mow' },
    homeMaintTemplate: { 'rauchmelder': 'smoke_alarm', 'entlueften': 'bleed_radiators', 'heizwartung': 'heating_service',
      'dachrinne': 'gutter', 'dunstabzug': 'cooker_hood', 'lueftung': 'ventilation', 'wasserfilter': 'water_filter', 'abfluss': 'drain',
      'waschmaschine': 'washing_machine', 'kuehlschrank': 'fridge', 'fi': 'rcd', 'aussenwasser': 'outdoor_tap', 'fugen': 'joints',
      'fenster': 'windows', 'feuerloescher': 'fire_extinguisher', 'zaehler': 'meters', 'g_obstbaum': 'g_fruit_trees', 'g_beete': 'g_beds',
      'g_vertikutieren': 'g_scarify', 'g_rasenduenger': 'g_lawn_feed', 'g_teich': 'g_pond', 'g_balkon': 'g_balcony', 'g_hecke': 'g_hedge',
      'g_kuebel': 'g_tubs', 'g_laub': 'g_leaves', 'g_moebel': 'g_furniture', 'g_maeher': 'g_mower', 'g_regentonne': 'g_rain_barrel' },
    // smart home: type of a device (area "household" → smartDevices[].type)
    smartType: { 'sauger': 'vacuum', 'maeher': 'mower', 'bewaesserung': 'watering', 'futter': 'feeder', 'licht': 'light',
      'steckdose': 'plug', 'lautsprecher': 'speaker', 'sonstiges': 'other' },
    // finance → contracts: prefix of the key of an automatically created contract ("haus-miete:<home ID>" →
    // "home-rent:<home ID>"; contracts[].auto and the list contractAutoSkip). "rec:" stays.
    contractAuto: { 'haus-miete': 'home-rent', 'haus-kredit': 'home-loan', 'haus-gebaeude': 'home-building',
      'haus-hausgeld': 'home-service-charge', 'haus-grundsteuer': 'home-property-tax', 'haus-abgaben': 'home-levies',
      'fz-steuer': 'vehicle-tax' },
  };
  // kinds whose values are "<prefix>:<rest>" – only the prefix is converted
  var PREFIXED = { contractAuto: true };
  // kinds whose values may be "<add-on>.<id>": a value that is not in the table gets its prefix converted (stage G)
  var DOTTED = { tile: true, shortcut: true };

  // Values and keys inside the data of family areas: { <area key>: spec }
  //   values: { field: kind } (a list of values: every value)   each: spec of every entry (array) / every value (object)
  //   keys: { former: new }     children: { field: spec }   list: kind (array of plain values)
  var SMART = { children: { auto: { keys: { 'abhaken': 'tickOff' } } } };
  var AREA = {
    trashBins: { each: { values: { wasteType: 'wasteKind', rotate: 'rotate' },
      children: { smart: SMART, schedule: { values: { weekdays: 'weekday' } } } } },
    roomSchedules: { each: { values: { rotate: 'rotate', weekdays: 'weekday' }, children: { smart: SMART } } },
    houseMaintenance: { each: { values: { rotate: 'rotate', tpl: 'homeMaintTemplate' }, children: { smart: SMART } } },
    familyLists: { each: { values: { type: 'listType' },
      children: { trip: { children: { place: { keys: { 'titel': 'title', 'zusatz': 'addition', 'land': 'country' } } } },
        items: { each: { values: { status: 'giftStatus' } } } } } },
    emergencyPasses: { each: { values: { organDonor: 'organDonor' } } },
    listTemplates: { each: { values: { type: 'listType' } } },
    mealPlan: { each: { values: { mealType: 'mealType' } } },
    recipes: { each: { keys: { 'quelle': 'source', 'oeffentlich': 'public' }, children: { source: { keys: { 'familie': 'family', 'datei': 'file' } } } } },
    pantryItems: { each: { values: { category: 'pantryCategory', location: 'pantryLocation' } } },
    pantryCategories: { each: { values: { id: 'pantryCategory' } } },
    pantryLocations: { each: { values: { id: 'pantryLocation' } } },
    shoppingItems: { each: { values: { cat: 'pantryCategory', listId: 'shoppingList' } } },
    shoppingHistory: { each: { values: { cat: 'pantryCategory' } } },   // remembered category of an item (since 2.0.6)
    shoppingCategoryOrder: { list: 'pantryCategory' },
    shoppingLists: { each: { keys: { 'kasse': 'fund' }, values: { store: 'store' } } },
    shoppingIngredientRules: { each: { values: { preset: 'store' } } },
    shoppingMealTarget: { values: { listId: 'shoppingList' } },
    shoppingListOrder: { list: 'shoppingList' },
    shoppingPlans: { each: { values: { listIds: 'shoppingList' },
      children: { auto: { keys: { 'zeit': 'time', 'wer': 'who', 'minuten': 'minutes', 'listen': 'lists' }, values: { lists: 'shoppingList' } } } } },   // keys: stage G4, 2.0.4
    // stage G4, 2.0.4 (add-on School)
    schoolProfiles: { each: { values: { type: 'schoolType' } } },
    schoolLetters: { each: { values: { action: 'letterAction' } } },
    // stage G5, 2.0.4 (add-on Pets)
    pets: { each: { values: { species: 'petSpecies', sex: 'petSex' }, children: { care: { each: { values: { type: 'petCare' } } } } } },
    petLog: { each: { values: { kind: 'petLogKind' } } },
    // stage F2b (kid times of day and kidStarBase: stage F2c; the period VALUES of the tasks: stage G, 2.0.4)
    members: { each: { children: {
      kid: { keys: { 'sonne': 'sunset' }, children: {
        times: { keys: { 'morgens': 'morning', 'mittags': 'midday', 'nachmittags': 'afternoon', 'abends': 'evening',
          'nacht': 'night' } },
        tasks: { each: { values: { period: 'kidPeriod' } } },
        stars: { children: { rewards: { each: { values: { type: 'rewardType' } } } } } } },
      kidStarLog: { each: { values: { k: 'starKind', s: 'starState', typ: 'rewardType' } } },
      kidStarBase: { keys: { 'bis': 'until' } } } } },
    // stage F2c
    smartDevices: { each: { values: { type: 'smartType' } } },
    documentCategories: { each: { values: { id: 'docCategory', fields: 'docFields' } } },
    // stage F3a (area "settings"): menus hidden for guests, default scope of the calendar view
    guestHiddenViews: { list: 'view' },
    defaultViewScopeDesktop: { value: 'view' },
    defaultViewScopeMobile: { value: 'view' },
  };
  // The finance data of a fund (funds.data)
  var FUND = {
    categories: { each: { values: { id: 'finCategory' } } },
    recurring: { each: { values: { category: 'finCategory', link: 'ref', homeFix: 'homeFix' } } },
    listCategories: { each: { value: 'finCategory' } },
    contractCategories: { each: { values: { id: 'contractCategory', finCat: 'finCategory' } } },
    contracts: { each: { keys: { 'fixkosten': 'fixedCosts' }, values: { category: 'contractCategory', auto: 'contractAuto' } } },
    contractAutoSkip: { list: 'contractAuto' },
    depots: { each: { values: { id: 'depotId' } } },
    savingsGoals: { each: { values: { kind: 'goalKind', depot: 'depotId' } } },
    // stage G4, 2.0.4 (add-on Vehicles)
    vehicles: { each: { values: { kind: 'vehicleKind', drive: 'vehicleDrive' },
      children: { tires: { values: { mode: 'tireMode', mounted: 'tireSeason' }, children: { sets: { keys: { 'sommer': 'summer', 'ganzjahr': 'allseason' } } } } } } },
    vehicleLog: { each: { values: { type: 'vehicleLogType', fuel: 'vehicleFuel', huResult: 'huResult', tireSwitch: 'tireSeason' } } },
    // stage G5, 2.0.4 (add-on Home)
    homes: { each: { values: { mode: 'homeMode', type: 'homeType', heating: 'homeHeating', modules: 'homeModule' },
      children: { fix: { keys: VOCAB.homeFix }, rent: { values: { kind: 'homeRentKind' } } } } },
    homeLog: { each: { values: { type: 'homeLogType' } } },
    homeDefects: { each: { values: { status: 'homeDefectStatus', severity: 'homeSeverity' } } },
    homeProjects: { each: { values: { status: 'homeProjectStatus', area: 'homeProjectArea' } } },
    homeMeters: { each: { values: { type: 'homeMeterType' } } },
    homeReadings: { each: { values: { source: 'homeReadingSource' } } },
    homePlants: { each: { values: { place: 'homePlantPlace', tpl: 'homePlantTemplate' } } },
  };
  // The values of the personal design of a profile (profiles.design_settings.values, stage F2c)
  var DESIGN = {
    keys: { 'sprache': 'language', 'land': 'country', 'waehrung': 'currency', 'zahlen': 'numbers',
      'temperatur': 'temperature', 'tempEinheit': 'tempUnit', 'laenge': 'length', 'laengeEinheit': 'lengthUnit',
      'masse': 'mass', 'masseEinheit': 'massUnit', 'geldSym': 'moneySymbol', 'geldVorne': 'moneyBefore',
      'geldDez': 'moneyDecimal', 'geldTsd': 'moneyGroup', 'geldNk': 'moneyDigits', 'notrufPolizei': 'emergencyPolice',
      'notrufRettung': 'emergencyRescue', 'notrufFeuer': 'emergencyFire' },
    values: { darkAuto: 'darkAuto', nbItems: 'view', ovOrder: 'tile', ovHidden: 'tile', ovShortcuts: 'shortcut',
      defaultViewScopeDesktop: 'view', defaultViewScopeMobile: 'view' },
  };
  // Push tags and the parameters/values of app links
  var LINK_VALUES = { outlook: 'outlookLink', pantry: 'pantryLink', google: 'googleLink', page: 'view', health: 'healthLink' };

  function own(map, k) { return !!map && Object.prototype.hasOwnProperty.call(map, k); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  var INVERSE = {};
  Object.keys(VOCAB).forEach(function (kind) {
    var m = VOCAB[kind], inv = {};
    Object.keys(m).forEach(function (k) { inv[m[k]] = k; });
    INVERSE[kind] = inv;
  });

  function value(kind, v) {
    if (kind === 'ref') return ref(v);
    if (own(PREFIXED, kind)) return prefixed(VOCAB[kind], v);
    var m = VOCAB[kind];
    if (typeof v === 'string' && own(m, v)) return m[v];
    return own(DOTTED, kind) ? dotted(VOCAB.addon, v) : v;
  }
  function former(kind, v) {
    if (kind === 'ref') return formerRef(v);
    if (own(PREFIXED, kind)) return prefixed(INVERSE[kind], v);
    var m = INVERSE[kind];
    if (typeof v === 'string' && own(m, v)) return m[v];
    return own(DOTTED, kind) ? dotted(INVERSE.addon, v) : v;
  }
  function changed(kind, v) {
    if (kind === 'ref') return ref(v) !== v;
    if (own(PREFIXED, kind) || own(DOTTED, kind)) return value(kind, v) !== v;
    return typeof v === 'string' && own(VOCAB[kind], v);
  }
  // "<add-on>.<rest>" with the add-on looked up in map
  function dotted(map, s) {
    if (typeof s !== 'string') return s;
    var i = s.indexOf('.');
    return i > 0 && own(map, s.slice(0, i)) ? map[s.slice(0, i)] + s.slice(i) : s;
  }
  // "<prefix>:<rest>" with the prefix looked up in map
  function prefixed(map, s) {
    if (typeof s !== 'string') return s;
    var i = s.indexOf(':');
    return i > 0 && own(map, s.slice(0, i)) ? map[s.slice(0, i)] + s.slice(i) : s;
  }
  // Both spellings of a value (English first) – for comparisons with data that may not be converted yet
  function both(kind, v) {
    var n = value(kind, v), f = former(kind, n);
    return f !== n ? [n, f] : [n];
  }
  function ref(s) {
    if (typeof s !== 'string') return s;
    var i = s.indexOf(':');
    return i > 0 ? value('refPrefix', s.slice(0, i)) + s.slice(i) : s;
  }
  function formerRef(s) {
    if (typeof s !== 'string') return s;
    var i = s.indexOf(':');
    return i > 0 ? former('refPrefix', s.slice(0, i)) + s.slice(i) : s;
  }

  // Converts data along a spec ("new" or "former"); returns a NEW object/array only where something changed
  function convert(spec, src, dir) {
    if (!spec || src === null || src === undefined) return src;
    var map = dir === 'new' ? value : former;
    if (spec.value) return map(spec.value, src);
    if (spec.list) {
      if (!Array.isArray(src)) return src;
      var outL = null;
      src.forEach(function (x, i) { var y = map(spec.list, x); if (y !== x) { outL = outL || src.slice(); outL[i] = y; } });
      return outL || src;
    }
    if (spec.each) {
      if (Array.isArray(src)) {
        var outA = null;
        src.forEach(function (x, i) { var y = convert(spec.each, x, dir); if (y !== x) { outA = outA || src.slice(); outA[i] = y; } });
        return outA || src;
      }
      if (!isObj(src)) return src;
      var outE = null;
      Object.keys(src).forEach(function (k) { var y = convert(spec.each, src[k], dir); if (y !== src[k]) { outE = outE || copy(src); outE[k] = y; } });
      return outE || src;
    }
    if (!isObj(src)) return src;
    var out = null;
    var keys = spec.keys || {};
    Object.keys(keys).forEach(function (oldK) {
      var newK = keys[oldK];
      var from = dir === 'new' ? oldK : newK, to = dir === 'new' ? newK : oldK;
      if (!visible(src, from)) return;
      out = out || copy(src);
      if (!visible(out, to)) { var v = out[from]; delete out[to]; out[to] = v; }   // a key in the target spelling wins
      delete out[from];
      // the former key stays readable as a hidden getter (add-ons not adapted to 2.0; JSON and storing ignore it)
      if (dir === 'new') formerGetter(out, from, to);
    });
    var cur = out || src;
    // values/children name the English field; in the former direction it has its former name by now
    var nameOf = function (f) {
      if (dir === 'new') return f;
      for (var o in keys) if (own(keys, o) && keys[o] === f) return o;
      return f;
    };
    var values = spec.values || {};
    Object.keys(values).forEach(function (f0) {
      var f = nameOf(f0);
      if (!visible(cur, f)) return;
      var y = Array.isArray(cur[f]) ? convert({ list: values[f0] }, cur[f], dir) : map(values[f0], cur[f]);
      if (y !== cur[f]) { out = out || copy(src); cur = out; out[f] = y; }
    });
    var children = spec.children || {};
    Object.keys(children).forEach(function (f0) {
      var f = nameOf(f0);
      if (!visible(cur, f)) return;
      var y = convert(children[f0], cur[f], dir);
      if (y !== cur[f]) { out = out || copy(src); cur = out; out[f] = y; }
    });
    return out || src;
  }
  function copy(o) {
    var c = {};
    Object.keys(o).forEach(function (k) { c[k] = o[k]; });
    // hidden getters of former keys come along
    Object.getOwnPropertyNames(o).forEach(function (k) {
      if (Object.prototype.propertyIsEnumerable.call(o, k)) return;
      var d = Object.getOwnPropertyDescriptor(o, k);
      if (d && d.get) { try { Object.defineProperty(c, k, d); } catch (e) { /* ignore */ } }
    });
    return c;
  }
  // an enumerable own key (hidden getters of former keys do not count)
  function visible(o, k) { return !!o && Object.prototype.propertyIsEnumerable.call(o, k); }
  function formerGetter(o, from, to) {
    try {
      Object.defineProperty(o, from, { configurable: true, enumerable: false,
        get: function () { return this[to]; }, set: function (v) { this[to] = v; } });
    } catch (e) { /* frozen */ }
  }

  function areaToNew(key, v) { return own(AREA, key) ? convert(AREA[key], v, 'new') : v; }
  function areaToFormer(key, v) { return own(AREA, key) ? convert(AREA[key], v, 'former') : v; }
  function areaData(data, dir) {
    if (!isObj(data)) return data;
    var out = null;
    Object.keys(data).forEach(function (k) {
      if (!own(AREA, k)) return;
      var y = convert(AREA[k], data[k], dir);
      if (y !== data[k]) { out = out || copy(data); out[k] = y; }
    });
    return out || data;
  }
  // Adds the former keys as hidden getters to area data that is English already (in place; the app calls it after
  // loading, for add-ons not adapted to 2.0 that still read e.g. list.trip.place.titel)
  function attach(spec, v) {
    if (!spec || !v || typeof v !== 'object') return;
    if (spec.each) {
      if (Array.isArray(v)) v.forEach(function (x) { attach(spec.each, x); });
      else Object.keys(v).forEach(function (k) { attach(spec.each, v[k]); });
      return;
    }
    if (Array.isArray(v)) return;
    var keys = spec.keys || {};
    Object.keys(keys).forEach(function (o) { if (visible(v, keys[o]) && !own(v, o)) formerGetter(v, o, keys[o]); });
    var children = spec.children || {};
    Object.keys(children).forEach(function (f) { if (visible(v, f)) attach(children[f], v[f]); });
  }
  function formerGetters(data) {
    if (!isObj(data)) return data;
    Object.keys(data).forEach(function (k) { if (own(AREA, k)) attach(AREA[k], data[k]); });
    return data;
  }
  function areaDataToNew(data) { return areaData(data, 'new'); }
  // Values of the personal design: English keys and values (a former key stays readable as a hidden getter)
  function designToNew(values) { return isObj(values) ? convert(DESIGN, values, 'new') : values; }
  function designToFormer(values) { return isObj(values) ? convert(DESIGN, values, 'former') : values; }
  // Adds the former keys as hidden getters to design values that are English already (in place)
  function designGetters(values) { if (isObj(values)) attach(DESIGN, values); return values; }
  function areaDataToFormer(data) { return areaData(data, 'former'); }

  // Finance data of a fund (same rules as area data; a new object only where something changed)
  function fundData(data, dir) {
    if (!isObj(data)) return data;
    var out = null;
    Object.keys(FUND).forEach(function (k) {
      if (!visible(data, k)) return;
      var y = convert(FUND[k], data[k], dir);
      if (y !== data[k]) { out = out || copy(data); out[k] = y; }
    });
    return out || data;
  }
  function fundDataToNew(data) { return fundData(data, 'new'); }
  function fundDataToFormer(data) { return fundData(data, 'former'); }
  // A booking: category + link (app: "link", database: "reference")
  function expense(e, dir) {
    if (!isObj(e)) return e;
    var map = dir === 'new' ? value : former;
    var out = null;
    ['category', 'link', 'reference'].forEach(function (k) {
      if (!visible(e, k)) return;
      var y = map(k === 'category' ? 'finCategory' : 'ref', e[k]);
      if (y !== e[k]) { out = out || copy(e); out[k] = y; }
    });
    return out || e;
  }
  function expenseToNew(e) { return expense(e, 'new'); }
  function expenseToFormer(e) { return expense(e, 'former'); }

  // Push tag "<prefix>-<rest>" (prefixes may contain "-": the longest known one wins)
  function tagWith(t, kind) {
    if (typeof t !== 'string' || !t) return t;
    var m = VOCAB[kind];
    if (own(m, t)) return m[t];
    var best = '';
    Object.keys(m).forEach(function (p) { if (t.indexOf(p + '-') === 0 && p.length > best.length) best = p; });
    return best ? m[best] + t.slice(best.length) : t;
  }
  function tag(t) { return tagWith(t, 'tagPrefix'); }
  function formerTag(t) {
    if (typeof t !== 'string' || !t) return t;
    var m = INVERSE.tagPrefix;
    if (own(m, t)) return m[t];
    var best = '';
    Object.keys(m).forEach(function (p) { if (t.indexOf(p + '-') === 0 && p.length > best.length) best = p; });
    return best ? m[best] + t.slice(best.length) : t;
  }
  // App link: query parameters (and some values) English. both = the former parameters stay as well
  // (add-ons not adapted to 2.0 still read them). Only links of the app itself ("/?…", "?…") are touched.
  function linkConvert(url, mode) {
    if (typeof url !== 'string') return url;
    var q = url.indexOf('?');
    if (q < 0) return url;
    var head = url.slice(0, q), rest = url.slice(q + 1), hash = '';
    var h = rest.indexOf('#');
    if (h >= 0) { hash = rest.slice(h); rest = rest.slice(0, h); }
    if (head && (head.charAt(0) !== '/' || head.indexOf('//') >= 0)) return url;   // only links of the app itself
    if (!rest) return url;
    var parts = rest.split('&'), out = [], seen = {}, touched = false;
    parts.forEach(function (p) {
      var i = p.indexOf('='), k = i >= 0 ? p.slice(0, i) : p, v = i >= 0 ? p.slice(i + 1) : null;
      var nk = mode === 'former' ? former('linkParam', k) : value('linkParam', k);
      var vk = LINK_VALUES[mode === 'former' ? k : nk];
      var nv = v;
      if (vk && v !== null) {
        var dv; try { dv = decodeURIComponent(v); } catch (e) { dv = v; }
        var cv = mode === 'former' ? former(vk, dv) : value(vk, dv);
        if (cv !== dv) nv = encodeURIComponent(cv);
      }
      if (nk !== k || nv !== v) touched = true;
      if (!seen[nk]) { seen[nk] = true; out.push(v === null ? nk : nk + '=' + nv); }
      if (mode === 'both') {
        var fk = former('linkParam', nk), fv = v;
        if (vk && v !== null) {
          var dv2; try { dv2 = decodeURIComponent(v); } catch (e) { dv2 = v; }
          var cv2 = former(vk, value(vk, dv2));
          fv = cv2 !== dv2 ? encodeURIComponent(cv2) : v;
        }
        if (fk !== nk && !seen[fk]) { seen[fk] = true; out.push(v === null ? fk : fk + '=' + fv); touched = true; }
      }
    });
    return touched ? head + '?' + out.join('&') + hash : url;
  }
  // Removes a link parameter from URLSearchParams in its English and its former spelling
  function dropParam(q, name) {
    if (!q || typeof q.delete !== 'function') return q;
    q.delete(name);
    var f = former('linkParam', name);
    if (f !== name) q.delete(f);
    return q;
  }
  function link(url) { return linkConvert(url, 'new'); }
  function linkBoth(url) { return linkConvert(url, 'both'); }
  function formerLink(url) { return linkConvert(url, 'former'); }
  // Push message: English keys (the former ones of add-ons not adapted to 2.0 are taken over), url and tag English
  var PUSH_KEYS = { titel: 'title', bis: 'until', bild: 'image', roh: 'raw', hinweis: 'notice' };
  function pushToNew(msg) {
    if (!isObj(msg)) return msg;
    var out = copy(msg);
    Object.keys(PUSH_KEYS).forEach(function (o) {
      var n = PUSH_KEYS[o];
      if (visible(out, o)) { if (!visible(out, n)) out[n] = out[o]; delete out[o]; }
    });
    if (typeof out.url === 'string') out.url = link(out.url);
    if (typeof out.tag === 'string') out.tag = tag(out.tag);
    return out;
  }

  var api = { VOCAB: VOCAB, AREA: AREA, value: value, former: former, changed: changed, both: both, ref: ref,
    formerRef: formerRef, areaToNew: areaToNew, areaToFormer: areaToFormer, areaDataToNew: areaDataToNew,
    areaDataToFormer: areaDataToFormer, formerGetters: formerGetters, FUND: FUND, fundDataToNew: fundDataToNew,
    fundDataToFormer: fundDataToFormer, expenseToNew: expenseToNew, expenseToFormer: expenseToFormer, tag: tag,
    formerTag: formerTag, link: link, linkBoth: linkBoth, dropParam: dropParam, formerLink: formerLink, pushToNew: pushToNew,
    DESIGN: DESIGN, designToNew: designToNew, designToFormer: designToFormer, designGetters: designGetters };
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else if (root) {
    root.PINN_VOCAB = api;
    // App opened from a link of an older version (push message, bookmark): the parameters become English, the former
    // ones stay as well for add-ons not adapted to 2.0 – before any script reads location.search
    try {
      var loc = root.location;
      if (loc && loc.search && root.history && typeof root.history.replaceState === 'function') {
        var fixed = linkBoth(loc.pathname + loc.search);
        if (fixed !== loc.pathname + loc.search) root.history.replaceState(root.history.state, '', fixed + (loc.hash || ''));
      }
    } catch (e) { /* the link stays as it is */ }
    // Marks this file as loaded – the start check in index.html reports missing app files
    (root.PINN_PARTS = root.PINN_PARTS || []).push('vocab');
  }
})(typeof window !== 'undefined' ? window : this);
