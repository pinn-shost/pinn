# Voice & widgets add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.171 voice control was part of the core; from pinn. 1.172.0 it was the add-on `sprache`. Since version 2.0.0 the add-on is
called `voice` (`addons/voice/`, release tag `addon-voice-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.3 or newer**. Its
manifest names the former ID and collection (`"former": { "id": "sprache", "collections": [["sprache_zugaenge", "voice_access",
{ "benutzer": "profile", "familie": "family" }]] }`): pinn. replaces an installed `sprache` by it on its own and renames the collection –
every personal link stays valid.

## Public API – never break it
Siri shortcuts, Android "HTTP Shortcuts", Scriptable widgets and home automations of the users call these addresses; the ones of version 1.x
stay for good and answer in their former form:

| Now | Version 1.x |
|---|---|
| `GET`/`POST /api/pinn/voice?token=…[&text=…][&json=1]` → text, or `{ ok, answer, kind, changed }` | `/api/pinn/sprache` → `{ ok, antwort, art, geaendert }` |
| `GET /api/pinn/widget?token=…&view=today|tomorrow|shopping|all|tasks|household|house[&list=<id>][&format=text]` | `ansicht=heute|morgen|einkauf|alles|aufgaben|haushalt|haus`, `liste=` (list `essensplanung` = `meal_planning`) |
| `POST /api/pinn/widget/tick?token=…&kind=task|shop&id=…&done=1|0` | `/api/pinn/widget/abhaken` with `art=`, `erledigt=` |
| `GET /api/pinn/voice/status` → `{ active, token, child }`, `POST /api/pinn/voice/setup` `{ renew }`, `POST /api/pinn/voice/off` | `/api/pinn/sprache/status` → `{ aktiv, token, kind }`, `/einrichten` `{ neu }`, `/ausschalten` |

The widget data (`{ ok, language, updated, texts, today, canTick, days, tasks, lists, shopping }`) was English from the start. Kinds of a
command: `shop`, `list`, `task`, `day`, `help` (former `kaufen`, `liste`, `aufgabe`, `tag`, `hilfe`).

## Own files

| File | Purpose |
|---|---|
| `pb_hooks/voice.pb.js` | routes (new and former addresses), set-up, clean-up when a profile is deleted |
| `pb_hooks/pinn-voice.js` | understanding the sentences (14 languages), answers, shopping list / tasks / day overview, widget data and ticking, former answers |
| `pb_public/js/voice.js` | settings card "Voice control & widgets", Siri / Android / Scriptable set-up, widget scripts |
| `pb_public/i18n/voice.<code>.js` | texts in all 20 languages |

Reserved names: add-on id `voice` (former `sprache`), collection `voice_access`, store key `pinnVoice:`, settings card `voice`.

## What the add-on uses from pinn.
- Server: `pinn-areas.js` (`ensureMoved`, `updateArea(familyId, "shopping", fn)`), `pinn-tasks.js` (`listAll`, `saveTask({ …, new: true })`,
  `setDone`), `pinn-notices.js` (`afterSave`, `taskCreated`), `pinn-calendars.js` (`icsAllForFamily`), `calendar-sync.js` (`readCalendarText`),
  `pinn-users.js` (`loadFamilyDataFor`; profiles with `family`, `member`, `role`), `pinn-pushtext.js` (`langOfUser`), `pinn-time.js`,
  `pinn-vocab.js` (`shoppingList`), `pinn-errorlog.js`, `pinn-alarm.js` (`countAndReport`), `pinn-addons.js`.
- App: `pinnAddon.register({ id: 'voice', settings })`, globals `apiFetch`, `copyTextRobust`, `curSym`, `escapeHtml`, `finShowToast`,
  `isCurrentUserGuest`, `events`, `tasks`; the quick-access widget opens `/?page=lists|finance|tasks`.

## History
- 2.0.1: "What's on today?" and the widgets also read events of calendars shared with selected people (pinn. 2.1.0, line
  `X-PINN-MEMBERS` of `icsAllForFamily`); with an older pinn. nothing changes.
- 2.0.0 (pinn. 2.0.3): new ID `voice` (was `sprache`), collection `voice_access`, English addresses, parameters and answers, works with the
  English database of pinn. 2.0 again (before: "This profile has no voice control"); every former address keeps working.

## Faustregel (Deutsch)
Die öffentlichen Adressen oben nie ändern. Wird ein Name aus „What the add-on uses“ in pinn. umbenannt, im selben Schritt das Add-on
„Sprache & Widgets“ (`voice`) anpassen.
