# Year in review add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.171 the year in review was part of the outlook; from pinn. 1.172.0 it was the add-on `rueckblick`. Since version 2.0.0 the
add-on is called `review` (`addons/review/`, release tag `addon-review-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.2 or
newer** (`minCore`). Its manifest names the former ID (`"former": { "id": "rueckblick" }`): pinn. 2.0.2 replaces an installed `rueckblick`
by it on its own. It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same
step.

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest (`former`, names/texts in 20 languages, server module, files with SHA-256) |
| `pb_hooks/pinn-review.js` | server module: `outlookPush(lang, "year", year)` – text of the push on 28 December, already in the language of the recipient |
| `pb_public/js/review.js` | the page (expenses, meals, trips, appointments & tasks, birthdays) and the registration as an outlook page |
| `pb_public/css/review.css` | classes `ab-y*`, `ab-ph*` (the rest of the page uses the outlook classes `ab-*` of pinn.) |
| `pb_public/i18n/review.<code>.js` | texts in all 20 languages (keys `outlook.y*`, `outlook.bY*`) |

Reserved names: add-on id `review` (former `rueckblick`), outlook page `year` (former `jahr`; server: "seen"/"sent" kind `year`, push
link `?outlook=year`), globals `RB_KEYS`, `rbT`, `rbBoardOn`, `abYearKey`, `abYearDefault`, `abYear*`, `abTripPhotos`, `abFillTripPhotos`,
`abRenderYear`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.2, interface version 13)
- `pinnAddon.register({ id, outlook: { art: "year", icon, color, due(date), defaultKey(), banner(key), render(body, key) } })` – pinn.
  shows the banner, opens the overlay of the outlook, remembers "seen" and opens the page from the link `?outlook=year`. Buttons of the
  page: `data-abkey` / `data-abart` (other year), `data-abgo` (go to calendar, tasks, finances) – handled by pinn.
- Optional `pinnAddon.call("board.photoUrl", photo)` of the add-on `board` (trip photos), `pinnAddon.isOn("board")`.
- Manifest: `client.i18n: ["review"]`, `server.module: pinn-review.js`.
- Core elements with `data-addon-only="review"`: intro text, the button "Year in review" and the push switch under Settings → Outlook.

### 2. Globals of the outlook and of pinn.
`abEnsureFinance`, `abEsc`, `abFinanceOk`, `abFmt`, `abForEachFund`, `abLoadServer`, `abLocale`, `abServer` (with `counts` / `countsSince`:
completed tasks counted by the server), `abShort`, `abT` (keys `mIncome`, `mBalance`, `rEvents` of the outlook), `abTx`,
`FIN_SAVINGS_CATEGORY`, `finCategory`, `finRound`, `finStats`, `fmtEur0`, `fundDisplayName`, `birthdayData`, `birthdayInYear`,
`isBirthdayHidden`, `loadBirthdays`, `daysBetweenDateStrs`, `events`, `isEventVisibleAsCalendarEntry`, `isCalendarHiddenForGuest`,
`familyLists`, `lsVisible`, `tripName`, `tripTo`, `tripValid`, `mealPlan`, `recipes`, `pinboard`, `isCurrentUserGuest`, `isViewAllowed`
(page IDs `recipes`, `calendar`, `tasks`, `board`), `isoDate`, `tk`.

### 3. Server
- `pinn-outlook.js` sends the push on 28 December from 6 pm (per profile, its own clock) only while the add-on is installed and on
  (`serverModule("review").outlookPush`), and keeps "seen"/"sent" and the switch "Year in review by push". `pinn-tasks.js` counts the
  completed tasks per family and year (`countDone`), shown by the page.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–3 bleiben – besonders die Hilfsfunktionen des
Ausblicks (`ab…`). Wird eins davon umbenannt oder entfernt, im selben Schritt den Jahresrückblick anpassen (neuer Release
`addon-review-<Version>`).

## History
- until pinn. 1.171: part of the outlook (since 1.142.0; income, appointments, tasks, birthdays and trip photos since 1.142.2).
- 1.0.0 (pinn. 1.172.0): own add-on `rueckblick` as an outlook page.
- 2.0.0 (pinn. 2.0.2): English ID `review`, English names, kind `year`.
