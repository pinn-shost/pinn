# Health add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.149 to 1.177 the health page was part of the core (`js/gesundheit.js`, `css/gesundheit.css`, `pb_hooks/gesundheit.pb.js`,
`pb_hooks/pinn-gesundheit.js`, the health shortcuts in `js/kurzbefehle.js` and `js/kurzfenster.js`); since pinn. 1.178.0 it is the add-on
`gesundheit` (`addons/gesundheit/`, release tag `addon-gesundheit-<version>`, list `addons/katalog.json`). It needs **pinn. 1.178.0 or newer**
(`minCore`). It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new
add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, script, style, texts, link, collection, files with SHA-256 |
| `pb_public/js/gesundheit.js` | tab "Health" of the family page (`ghPaneHtml`), the page of one person (`ghPersonHtml`) with all blocks, drink popup, medicine supply, photo/barcode of a pack, task "get a prescription" (`ghRunRxTasks`, `ghTaskAction`), link with the pantry (`ghSyncPantry`), push link, the shortcuts "Drinking", "Hand washing", "Medication" with their quick windows, search, the registration with pinn. |
| `pb_public/css/gesundheit.css` | styles of the health page, the blocks and the drink choice (`hp-*`, without the sheet itself) |
| `pb_public/i18n/gesundheit.<code>.js` | texts in all 20 languages (keys `gh.*`, `qdone.rx*`, the health keys of `shortcut.*` that only the add-on uses) |
| `pb_hooks/gesundheit.pb.js` | own set-up of the collection (`onBootstrap`), routes `GET`/`POST /api/pinn/gesundheit`, schedule `pinnGesundheit` (push reminders every 5 minutes) |
| `pb_hooks/pinn-gesundheit.js` | collection `gesundheit`, who may see what, saving with conflict check, reminders (`runCron`, `dueReminders`) |
| `VERSION` | version |

Reserved names: add-on id `gesundheit`, collection `gesundheit`, route `/api/pinn/gesundheit`, schedule `pinnGesundheit`, marker file
`pb_data/pinn_gesundheit_push.json`, globals `GH_*` and `gh*`, attributes `data-ghact`, `data-ghchange`, `data-ghopen`, `data-ghfold`, `data-ghkz`,
link `?gesundheit=` (with `&person=`), shortcut ids `trinken`, `haende`, `medikamente`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.178.0, interface version 6)
- `pinnAddon.register({ id, ready, link, search, taskAction, shortcuts, exportLabels, provides })` – no own page in the menu: the health page is the
  tab "gesundheit" of the family page of pinn.
- `ready()` opens a waiting push link and redraws the family page and the shortcuts (pinn. started before the add-on was there).
- Providers pinn. asks (`paCall`):
  - `family.pane.gesundheit()` → HTML of the tab "Health" (list of the persons or the page of one person). Without it pinn. shows the tab
    "Emergency" (`famEmergencyPaneHtml` in `js/familie.js`) and names the tab and the quick card on the overview of the family page that way.
  - `health.reset()` – the family page changed its tab (`famSetTab`): back to the list of the persons.
  - `health.travelMeds()` → Promise of `[{ mid, med: { name, dose }, info: { perDay, left } }]` – regular medicines for the travel pharmacy of a
    packing list (`lsOpenTravelPharmacy` in `js/listen.js`; without the add-on only the first-aid items).
  - `view.changed(view)` (`paCallAll`, interface 4) – leaving the family page forgets the way back of `health.openMeds`.
- Service for other add-ons (1.1.0): `health.openMeds(memberId, { label, run })` – the medication of a person, the back button of the health page
  shows `label` and runs `run()` (the add-on "Baby" opens it from its tab "Medicine").
- `shortcuts` with `legacyId` `trinken` / `haende` / `medikamente` (group `health`), `badge()` (number under the icon), `guests: false`, `open()`
  (button "Open" of the quick window), `sheet()` + `sheetWire(body)` (quick window; the frame, `kzSheetOpen`, `kzSheetRender`, `kzSheetState`,
  `kzSheetTimer` and the classes `kz-*` come from `js/kurzfenster.js`, the sheet `.hp-overlay` / `.hp-sheet` / `.hp-x` from `css/kurzbefehle.css`).
  The menu lock of the area "gesundheit" (`MLS_SUBS`, `KZ_LOCK_SUBS` in pinn.) keeps hiding them.
- `taskAction(task)` – "get a prescription": ticking off opens "Prescription collected" (`js/aufgabenextras.js` → `paTaskAction`).
- `link(params)` – `?gesundheit=<trinken|medikamente|haende|schlaf|geschlafen|sonne|obst|zecken|vorsorge>&person=<member>` from push messages and
  the bell (`ntOpenLink` → `paOpenLink`; at the start `paStartLink`).
- Manifest: `client.links: ["gesundheit"]`, `client.i18n: ["gesundheit"]`, `client.css: ["css/gesundheit.css"]`, `data.collections: ["gesundheit"]`.

### 2. Family page, emergency pass and banners of pinn.
- State and drawing of the family page: `famTab`, `famDetailId`, `famDetailMode`, `famPassFrom`, `famSetTab`, `renderFamily`, element `#famScroll`.
- Emergency pass (data of pinn., area `notfall`): `famPass`, `famPassFilled`, `famOpenEdit`, `regionNotruf`; family helpers `famAttr`,
  `famAvatarInner`, `famColor`, `famIsPet`, `famCanEdit`, `famOpenModal`, `famCloseModal`; pets' emergency passes: `paCall('pets.emergencyHtml')`.
- Banners: `pnHealthBandHtml`, `pnClassicHealthHtml` (`js/banner.js`), `bwBand`, `bwKey` (`js/bannerwahl.js`) with the keys `gesundheit` and
  `gesundheit:<member>`.
- Menu lock: `mlsHidden` (area `familie:gesundheit` – also covers the emergency pass, so it stays in pinn.).

### 3. Globals (classic scripts, one global scope)
`apiFetch`, `aufgaben`, `buildAssignedNotes`, `bwBand`, `bwKey`, `currentUser`, `currentView`, `escapeHtml`, `famAttr`, `famAvatarInner`, `famCanEdit`,
`famCloseModal`, `famColor`, `famDetailId`, `famDetailMode`, `famIsPet`, `famOpenEdit`, `famOpenModal`, `famPass`, `famPassFilled`, `famPassFrom`,
`famSetTab`, `famTab`, `familyRecordId`, `finFamilyKey`, `finShowToast`, `flushOutbox`, `fmtQtyUnit`, `fzCloseModal2`, `fzIn`, `fzOpenModal2`,
`fzShowErr`, `fzTaskId`, `gsNorm`, `i18nT`, `isCurrentUserGuest`, `isViewAllowed`, `isoDate`, `kzSheetApp`, `kzSheetOpen`, `kzSheetRender`,
`kzSheetState`, `kzSheetTimer`, `memberById`, `memberLabel`, `members`, `mlsHidden`, `paCall`, `paIsReady`, `pad2`, `pantryCommit`, `pantryItems`,
`pantryLookupBarcode`, `pantryScanDecodePhoto`, `pb`, `pnClassicHealthHtml`, `pnHealthBandHtml`, `queueTaskDone`, `queueTaskSave`, `rebuildAufgaben`,
`recipeKiImagePart`, `recipeKiLoadStatus`, `recipeKiLocale`, `regionNotruf`, `renderFamily`, `renderShortcutsTile`, `renderTasks`, `setView`,
`skKiOn`, `sysLocale`, `weatherDaily`, `wxIcon`.

### 4. Server (modules of pinn.)
- `pinn-erweiterungen.js` (`isOn("gesundheit")` – switched off: no reminders, `GET` answers `{ personen: [], aus: true }`, `POST` is refused),
  `pinn-schema.js` (`ensureCurrent`), `pinn-benutzer.js` (`familyOf`, `loadFamilyDataFor`, `isGuest`, profiles), `pinn-push.js`, `pinn-pushtext.js`
  (`tk`, `langOfUser` – the texts `push.health.*` stay in the texts of pinn.), `pinn-zeit.js` (clock of the profile / family), `pinn-zuhause.js`
  (`weather` – UV index), `calendar-sync.js` (`parseRecordData`), `pinn-protokoll.js`.
- The photo of a pack is read by the AI service of pinn. (`POST /api/pinn/ki/packung`, `pinn-ki.js analyzePack`); the barcode lookup by
  `/api/pinn/vorrat/barcode` (pantry).
- Known server messages are translated by `SERVER_MESSAGE_KEYS` in `js/serverzugriff.js` of pinn. (`srv.health*`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Gesundheit“ anpassen (neue Add-on-Version, neuer Release `addon-gesundheit-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – counters and buttons of the drink/health quick windows (css/kurzbefehle.css) and a dark-mode rule. pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
- 1.1.0 (pinn. 1.190.0): service `health.openMeds` for other add-ons – opens the medication of a person (block switched on if it was off) and the back button of the health page leads back to the add-on that opened it.
