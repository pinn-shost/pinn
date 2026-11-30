# Year in review add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.171 the year in review was part of the outlook (`js/ausblick.js`, `pb_hooks/pinn-ausblick.js`); since pinn. 1.172.0 it is the
add-on `rueckblick` (`addons/rueckblick/`, release tag `addon-rueckblick-<version>`). It needs **pinn. 1.172.0 or newer**. It changes no file
of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step.

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest (names/texts in 20 languages, texts, server module, files with SHA-256) |
| `pb_hooks/pinn-rueckblick.js` | server module: `outlookPush(lang, "jahr", year)` – text of the push on 28 December |
| `pb_public/js/rueckblick.js` | the page (expenses, meals, trips, appointments & tasks, birthdays) and the registration as an outlook page |
| `pb_public/css/rueckblick.css` | classes `ab-y*`, `ab-ph*` (the rest of the page uses the outlook classes `ab-*` of pinn.) |
| `pb_public/i18n/rueckblick.<code>.js` | texts in all 20 languages (keys `outlook.y*`, `outlook.bY*`) |

Reserved names: add-on id `rueckblick`, outlook page `jahr` (server: "seen"/"sent" art `jahr`, push link `?ausblick=jahr`), globals `RB_KEYS`,
`rbT`, `rbBoardOn`, `abYearKey`, `abYearDefault`, `abYear*`, `abTripPhotos`, `abFillTripPhotos`, `abRenderYear`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.172.0, version 2)
- `pinnAddon.register({ id, outlook: { art: "jahr", icon, color, due(date), defaultKey(), banner(key), render(body, key) } })` – pinn. shows the
  banner, opens the overlay of the outlook, remembers "seen" and opens the page from the link `?ausblick=jahr`. Buttons of the page:
  `data-abkey` / `data-abart` (other year), `data-abgo` (go to calendar, tasks, finances) – handled by pinn.
- Optional `pinnAddon.call("board.photoUrl", photo)` of the add-on `pinnwand` (trip photos).
- Manifest: `client.i18n: ["rueckblick"]`, `server.module: pinn-rueckblick.js`.
- Core elements with `data-addon-only="rueckblick"`: intro text, the button "Year in review" and the push switch under Settings → Outlook.

### 2. Globals of the outlook and of pinn.
`abEnsureFinance`, `abEsc`, `abFinanceOk`, `abFmt`, `abForEachKasse`, `abLoadServer`, `abLocale`, `abServer` (with `zaehler` / `zaehlerSeit`:
completed tasks counted by the server), `abShort`, `abT`, `abTx`, `FIN_SAVINGS_CATEGORY`, `finCategory`, `finRound`, `finStats`, `fmtEur0`,
`kasseDisplayName`, `kassen`, `birthdayData`, `birthdayInYear`, `isBirthdayHidden`, `loadBirthdays`, `daysBetweenDateStrs`, `events`,
`isEventVisibleAsCalendarEntry`, `isCalendarHiddenForGuest`, `familyLists`, `lsVisible`, `tripName`, `tripTo`, `tripValid`, `mealPlan`,
`recipes`, `pinboard`, `isCurrentUserGuest`, `isViewAllowed`, `isoDate`, `tk`.

### 3. Server
- `pinn-ausblick.js` sends the push on 28 December from 6 pm (per profile, its own clock) only while the add-on is installed and on
  (`serverModule("rueckblick").outlookPush`), and keeps "seen"/"sent" and the switch "Year in review by push". `pinn-aufgaben.js` counts the
  completed tasks per family and year (`countDone`), shown by the page.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–3 bleiben – besonders die Hilfsfunktionen des
Ausblicks (`ab…`). Wird eins davon umbenannt oder entfernt, im selben Schritt den Jahresrückblick anpassen (neuer Release
`addon-rueckblick-<Version>`).

## History
- until pinn. 1.171: part of the outlook (since 1.142.0; income, appointments, tasks, birthdays and trip photos since 1.142.2).
- 1.0.0 (pinn. 1.172.0): own add-on as an outlook page.
