# Health add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.149 to 1.177 the health page was part of the core; from pinn. 1.178.0 it was the add-on `gesundheit`. Since version 2.0.0 the
add-on is called `health` (`addons/health/`, release tag `addon-health-<version>`, list `addons/catalog.json`) and needs **pinn. 2.11.0 or
newer** (`minCore`, since 2.1.0). Its manifest names the former ID and collection (`"former": { "id": "gesundheit", "collections": [["gesundheit",
"health", { "familie": "family", "mitglied": "member", "daten": "data" }]] }`): pinn. 2.0.4 replaces an installed `gesundheit` by it on its
own and renames the collection with all data. It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must
be adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, `former`, names and texts in 20 languages, script, style, texts, links, collection, files with SHA-256 |
| `pb_public/js/health.js` | data of the persons (loading, saving with conflict check), the blocks and their forms, medicine supply, photo/barcode of a pack, task "get a prescription" (`ghRunRxTasks`, `ghTaskAction`), link with the pantry (`ghSyncPantry`), push link, shortcuts with quick windows, search, registration |
| `pb_public/js/healthpage.js` | the page of one person (`ghPaneHtml`), drinking tank and plan of the day (`ghPlan`), sheets (settings of a block, adding, sharing, drinks), cheering on, tile on the family page (`ghFamilyTiles`) |
| `pb_public/css/health.css` | styles of the health page (`gh-*`) and of lists, forms and quick windows (`hp-*`, `kz-*`) |
| `pb_public/i18n/health.<code>.js` | texts in all 20 languages (keys `gh.*`, `qdone.rx*`, `shortcut.app.drink` / `hands` / `meds`) |
| `pb_hooks/health.pb.js` | own set-up of the collection (`onBootstrap`), routes `GET`/`POST /api/pinn/health`, `POST /api/pinn/health/cheer` (the former address `/api/pinn/gesundheit` still works and answers in the former form), schedule `pinnHealth` (push reminders every 5 minutes) |
| `pb_hooks/pinn-health.js` | collection `health` (until 2.0.0 `gesundheit`), who may see what, saving with conflict check, reminders (`runCron`, `dueReminders`) |
| `VERSION` | version |

Reserved names: add-on id `health` (former `gesundheit`), collection `health`, routes `/api/pinn/health` and `/api/pinn/gesundheit`, schedule
`pinnHealth`, marker file `pb_data/pinn_health_push.json` (until 2.0.0 `pinn_gesundheit_push.json` – taken over once), globals `GH_*` and
`gh*`, attributes `data-ghact`, `data-ghchange`, `data-ghopen`, `data-ghkey`, `data-ghkz`, link `?health=<drink|meds|hands|sun|bed|slept|fruit|
tick|checkup>&person=<member>` (the former `?gesundheit=trinken …` still opens), push tags `health-…`, shortcut ids `drink`, `hands`, `meds`
(old ids `trinken`, `haende`, `medikamente` as `legacyId`).

## Answers of the routes

- `GET /api/pinn/health` → `{ people: [{ member, child, data, updated }], shared: [{ member, data }], me }`; `shared` (since 2.1.0) = blocks
  other adults released (`data.share`), read only, without reminders and supply, day logs of 8 days; empty for children and guests; switched off: `{ people: [], off: true }`.
- `POST /api/pinn/health` `{ member, data, expected }` → `{ success, updated }`; changed meanwhile: 409 `{ conflict: true, data, updated }`.
- `POST /api/pinn/health/cheer` `{ member }` (since 2.1.0) → `{ success, sent }`: push message `push.health.cheer*`, at most every 30 minutes.
- Refused: `{ error, code }` with `code` = `no_family`, `unknown_person`, `no_data`, `too_large`, `no_collection`, `not_allowed` (403),
  `guest`, `off`.
- The former address answers `{ personen: [{ mitglied, kind, daten, updated }], ich }` and takes `mitglied` / `daten`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.4)
- `pinnAddon.register({ id, ready, link, search, taskAction, shortcuts, exportLabels, provides })` – no own page in the menu: the health page is the
  tab `health` of the family page of pinn.
- `ready()` opens a waiting push link and redraws the family page and the shortcuts (pinn. started before the add-on was there).
- Providers pinn. asks (`paCall`):
  - `family.pane.health(memberId)` → HTML of the area "Health" of a person (without one: the own page), `family.shown.health()` after drawing.
    Without the add-on pinn. shows "Emergency" (`famEmergencyPaneHtml` in `js/family.js`).
  - `family.tiles()` (pinn. 2.11.0, interface version 20) – the tile `health` on the page of a person and "Drinking goals today" under "All".
  - `health.reset()` – the family page changed its area (`famSetTab`).
  - `health.travelMeds()` → Promise of `[{ mid, med: { name, dose }, info: { perDay, left } }]` – regular medicines for the travel pharmacy of a
    packing list (`js/lists.js`; without the add-on only the first-aid items).
  - `view.changed(view)` (`paCallAll`) – leaving the family page forgets the way back of `health.openMeds`.
- Service for other add-ons (1.1.0): `health.openMeds(memberId, { label, run })` – the medication of a person, the back button of the health page
  shows `label` and runs `run()` (the add-on "Baby" opens it from its tab "Medicine").
- `shortcuts` with the ids `drink` / `hands` / `meds` and `legacyId` `trinken` / `haende` / `medikamente` (group `health`), `badge()`, `guests: false`,
  `open()`, `sheet()` + `sheetWire(body)` (quick window; the frame, `kzSheetOpen('health.<id>')`, `kzSheetApp`, `kzSheetRender`, `kzSheetState`,
  `kzSheetTimer` and the classes `kz-*` come from `js/quickwindows.js`, the sheet `.hp-overlay` / `.hp-sheet` / `.hp-x` from `css/shortcuts.css`).
  The menu lock of the area `family:health` keeps hiding them.
- `taskAction(task)` – "get a prescription": ticking off opens "Prescription collected" (`js/taskextras.js` → `paTaskAction`).
- `link(params)` – `?health=…&person=…` from push messages and the bell (`ntOpenLink` → `paOpenLink`; at the start `paStartLink`).
- `exportLabels: { health, gesundheit }` – name of the collection in the data export.
- Manifest: `client.links: ["health", "gesundheit"]`, `client.i18n: ["health"]`, `client.css: ["css/health.css"]`, `data.collections: ["health"]`.

### 2. Family page of pinn.
- State and drawing: `famTab`, `famPersonId`, `famDetailId`, `famDetailMode`, `famShowTab`, `famSetTab`, `renderFamily`, element `#famScroll`, `#famPane`.
- Building blocks of `js/familypage.js`: `fmpIcon`, `fmpPeople`, `fmpSetRow`, `fmpSheet`, `fmpCloseSheet` (elements `#fmpSheet`, `#fmpSheetT`),
  `fmpSwipeHtml`, attribute `data-fmp-tile`, the classes `fmp-*` and colours `--fmp-*` of `css/familypage.css`, texts `fmp.visMe`, `fmp.visAdults`.
- Helpers: `famAttr`, `famAvatarInner`, `famIsPet`, `famOpenModal`, `famCloseModal`, `famPass` (birthday for the U/J examinations), `memberLabelRaw`,
  `profileForMember`.
- Menu lock: `mlsHidden(['family', 'family:health'])` (also covers the emergency pass, so it stays in pinn.).

### 3. Globals (classic scripts, one global scope)
`apiFetch`, `buildAssignedNotes`, `bwBand`, `currentUser`, `currentView`, `escapeHtml`, `famAttr`, `famAvatarInner`, `famCloseModal`,
`famDetailId`, `famDetailMode`, `famIsPet`, `famOpenModal`, `famPass`, `famPersonId`, `famSetTab`, `famShowTab`, `famTab`, `finFamilyKey`,
`finShowToast`, `flushOutbox`, `fmpCloseSheet`, `fmpIcon`, `fmpPeople`, `fmpSetRow`, `fmpSheet`, `fmpSwipeHtml`, `fmtQtyUnit`, `fzCloseModal2`,
`fzIn`, `fzOpenModal2`, `fzShowErr`, `fzTaskId`, `gsNorm`, `i18nT`, `isCurrentUserGuest`, `isoDate`, `isViewAllowed`, `kzSheetApp`,
`kzSheetOpen`, `kzSheetRender`, `kzSheetState`, `kzSheetTimer`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `mlsHidden`, `pad2`,
`paIsReady`, `pantryCommit`, `pantryItems`, `pantryLookupBarcode`, `pantryScanDecodePhoto`, `pb`, `pnHealthBandHtml`, `profileForMember`,
`queueTaskDone`, `queueTaskSave`, `rebuildTaskRecords`, `recipeAiImagePart`, `recipeAiLocale`, `renderFamily`, `renderShortcutsTile`,
`renderTasks`, `setView`, `skAiOn`, `sysLocale`, `taskRecords`, `weatherDaily`, `WX_ICON_PATHS`, `wxIcon`.

### 4. Server (modules of pinn.)
- `pinn-addons.js` (`isOn("health")` – switched off: no reminders, `GET` answers `{ people: [], off: true }`, `POST` is refused; `adoptFormerData`),
  `pinn-schema.js` (`ensureCurrent`), `pinn-users.js` (`familyOf`, `loadFamilyDataFor`, `isGuest`, profiles with `family`, `member`, `role`),
  `pinn-push.js`, `pinn-pushtext.js` (`tk`, `langOfUser` – the texts `push.health.*` stay in the texts of pinn.), `pinn-time.js` (clock of the
  profile / family), `pinn-residence.js` (`weather().days` – UV index), `calendar-sync.js` (`parseRecordData`), `pinn-errorlog.js`.
- Collections of pinn.: `profiles` (`requireAuth("profiles")`), `families`.
- The photo of a pack is read by the AI service of pinn. (`POST /api/pinn/ai/package`); the barcode lookup by `/api/pinn/pantry/barcode`.
- Known server messages are translated by `SERVER_MESSAGE_KEYS` in `js/serveraccess.js` of pinn. (`srv.health*`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Gesundheit“ (`health`) anpassen (neue Add-on-Version, neuer Release `addon-health-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – counters and buttons of the drink/health quick windows and a dark-mode rule. pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
- 1.1.0 (pinn. 1.190.0): service `health.openMeds` for other add-ons – opens the medication of a person (block switched on if it was off) and the back button of the health page leads back to the add-on that opened it.
- 2.0.0 (pinn. 2.0.4): new ID `health` (was `gesundheit`), collection `health` with the fields `family`, `member`, `data`, English routes, answers, error codes, link values and shortcut ids; the quick windows of the shortcuts open again (in 2.0.2 they did not). pinn. 2.0.4 installs it by itself, also with automatic updates off.
- 2.0.1 (pinn. 2.8.0): service `page.refresh` – pulling down to refresh loads the health data again. Older versions of pinn. never ask for it.
- 2.1.0 (pinn. 2.11.0): new page in the style of the family page – drinking tank with the plan of the day, a gear on every block, tile on the page of a person, sharing single blocks with other adults (`data.share`), "Cheer on"; drinking reminders only behind the plan (`drink.from` / `drink.to`). The emergency card is no longer part of the health page.
