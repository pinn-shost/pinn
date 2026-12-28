# Health add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.149 to 1.177 the health page was part of the core; from pinn. 1.178.0 it was the add-on `gesundheit`. Since version 2.0.0 the
add-on is called `health` (`addons/health/`, release tag `addon-health-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.4 or
newer** (`minCore`). Its manifest names the former ID and collection (`"former": { "id": "gesundheit", "collections": [["gesundheit",
"health", { "familie": "family", "mitglied": "member", "daten": "data" }]] }`): pinn. 2.0.4 replaces an installed `gesundheit` by it on its
own and renames the collection with all data. It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must
be adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, `former`, names and texts in 20 languages, script, style, texts, links, collection, files with SHA-256 |
| `pb_public/js/health.js` | tab "Health" of the family page (`ghPaneHtml`), the page of one person (`ghPersonHtml`) with all blocks, drink popup, medicine supply, photo/barcode of a pack, task "get a prescription" (`ghRunRxTasks`, `ghTaskAction`), link with the pantry (`ghSyncPantry`), push link, the shortcuts "Drinking", "Hand washing", "Medication" with their quick windows, search, the registration with pinn. |
| `pb_public/css/health.css` | styles of the health page, the blocks and the drink choice (`hp-*`, without the sheet itself) |
| `pb_public/i18n/health.<code>.js` | texts in all 20 languages (keys `gh.*`, `qdone.rx*`, `shortcut.app.drink` / `hands` / `meds`) |
| `pb_hooks/health.pb.js` | own set-up of the collection (`onBootstrap`), routes `GET`/`POST /api/pinn/health` (the former address `/api/pinn/gesundheit` still works and answers in the former form), schedule `pinnHealth` (push reminders every 5 minutes) |
| `pb_hooks/pinn-health.js` | collection `health` (until 2.0.0 `gesundheit`), who may see what, saving with conflict check, reminders (`runCron`, `dueReminders`) |
| `VERSION` | version |

Reserved names: add-on id `health` (former `gesundheit`), collection `health`, routes `/api/pinn/health` and `/api/pinn/gesundheit`, schedule
`pinnHealth`, marker file `pb_data/pinn_health_push.json` (until 2.0.0 `pinn_gesundheit_push.json` – taken over once), globals `GH_*` and
`gh*`, attributes `data-ghact`, `data-ghchange`, `data-ghopen`, `data-ghfold`, `data-ghkz`, link `?health=<drink|meds|hands|sun|bed|slept|fruit|
tick|checkup>&person=<member>` (the former `?gesundheit=trinken …` still opens), push tags `health-…`, shortcut ids `drink`, `hands`, `meds`
(old ids `trinken`, `haende`, `medikamente` as `legacyId`).

## Answers of the routes

- `GET /api/pinn/health` → `{ people: [{ member, child, data, updated }], me }`; switched off: `{ people: [], off: true }`.
- `POST /api/pinn/health` `{ member, data, expected }` → `{ success, updated }`; changed meanwhile: 409 `{ conflict: true, data, updated }`.
- Refused: `{ error, code }` with `code` = `no_family`, `unknown_person`, `no_data`, `too_large`, `no_collection`, `not_allowed` (403),
  `guest`, `off`.
- The former address answers `{ personen: [{ mitglied, kind, daten, updated }], ich }` and takes `mitglied` / `daten`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.4)
- `pinnAddon.register({ id, ready, link, search, taskAction, shortcuts, exportLabels, provides })` – no own page in the menu: the health page is the
  tab `health` of the family page of pinn.
- `ready()` opens a waiting push link and redraws the family page and the shortcuts (pinn. started before the add-on was there).
- Providers pinn. asks (`paCall`):
  - `family.pane.health()` → HTML of the tab "Health" (list of the persons or the page of one person). Without it pinn. shows the tab
    "Emergency" (`famEmergencyPaneHtml` in `js/family.js`) and names the tab and the quick card on the overview of the family page that way.
  - `health.reset()` – the family page changed its tab (`famSetTab`): back to the list of the persons.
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

### 2. Family page, emergency pass and banners of pinn.
- State and drawing of the family page: `famTab`, `famDetailId`, `famDetailMode`, `famPassFrom` (`'health'`), `famSetTab`, `renderFamily`, element `#famScroll`.
- Emergency pass (data of pinn., area `emergency`): `famPass`, `famPassFilled`, `famOpenEdit`, `regionEmergencyCall` (`{ police, rescue, fire,
  general }`); family helpers `famAttr`, `famAvatarInner`, `famColor`, `famIsPet`, `famCanEdit`, `famOpenModal`, `famCloseModal`.
- Banners: `pnHealthBandHtml`, `pnClassicHealthHtml` (`js/banner.js`), `bwBand`, `bwKey` (`js/bannerpicker.js`) with the keys `gesundheit` and
  `gesundheit:<member>` (stored choices of the profiles – they keep this name).
- Menu lock: `mlsHidden(['family', 'family:health'])` (also covers the emergency pass, so it stays in pinn.).

### 3. Globals (classic scripts, one global scope)
`apiFetch`, `buildAssignedNotes`, `bwBand`, `bwKey`, `currentUser`, `currentView`, `escapeHtml`, `famAttr`, `famAvatarInner`, `famCanEdit`, `famCloseModal`,
`famColor`, `famDetailId`, `famDetailMode`, `famIsPet`, `famOpenEdit`, `famOpenModal`, `famPass`, `famPassFilled`, `famPassFrom`, `famSetTab`, `famTab`,
`finFamilyKey`, `finShowToast`, `flushOutbox`, `fmtQtyUnit`, `fzCloseModal2`, `fzIn`, `fzOpenModal2`, `fzShowErr`, `fzTaskId`, `gsNorm`, `i18nT`,
`isCurrentUserGuest`, `isoDate`, `isViewAllowed`, `kzSheetApp`, `kzSheetOpen`, `kzSheetRender`, `kzSheetState`, `kzSheetTimer`, `memberById`,
`memberLabel`, `members`, `mlsHidden`, `paCall`, `pad2`, `paIsReady`, `pantryCommit`, `pantryItems`, `pantryLookupBarcode`, `pantryScanDecodePhoto`,
`pb`, `pnClassicHealthHtml`, `pnHealthBandHtml`, `queueTaskDone`, `queueTaskSave`, `rebuildTaskRecords`, `recipeAiImagePart`, `recipeAiLocale`,
`regionEmergencyCall`, `renderFamily`, `renderShortcutsTile`, `renderTasks`, `setView`, `skAiOn`, `sysLocale`, `taskRecords`, `weatherDaily`, `wxIcon`.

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
