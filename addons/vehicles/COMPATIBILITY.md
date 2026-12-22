# Vehicles add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.173 Vehicles was part of the core; from pinn. 1.174.0 it was the add-on `fahrzeuge`. Since version 2.0.0 the add-on is called
`vehicles` (`addons/vehicles/`, release tag `addon-vehicles-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.4 or newer**
(`minCore`). Its manifest names the former ID (`"former": { "id": "fahrzeuge" }`): pinn. replaces an installed `fahrzeuge` by it on its own.
It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new add-on
version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, page, link, files with SHA-256 |
| `pb_public/js/plates.js` | how a number plate looks, per country (`FZ_PLATE_STYLES`, `fzPlateHtml`, `fzPlateNode`) |
| `pb_public/js/vehicles.js` | the vehicles (list, detail, balance, calculators, log, deadlines, automatic tasks, documents), the page and the registration |
| `pb_public/css/vehiclespage.css` | own styles: tabs, street scene, number plate, calculators (the shared form styles `fz-*` stay in `css/vehicles.css` of pinn.) |
| `pb_public/i18n/vehicles.<code>.js` | texts in all 20 languages (keys `vehicle.*`, `help.ch.vehicles.*`, `nav.vehicles`, …) |
| `VERSION` | version |

Reserved names: add-on id `vehicles` (former `fahrzeuge`), page `vehicles` with the container `#vehiclesSection`, element ids `fz*` of the page and its popups,
globals `FZ_*` and `fz*` of the two files, link `?vehicle=<id>` (with `&fund=`; the former `?fahrzeug=` and `&kasse=` still work), provider names `vehicles.*` and `resume.vehicles`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.174.0, version 3)
- `pinnAddon.register({ id, view, ready, sync, taskAction, link, search, help, provides })`
  - `view.show()` builds the page into `#vehiclesSection` (declared by pinn. from `client.view`: `before: "home"`, `after: "documents"`,
    no guests, no child profiles), `ready()` starts the automatic tasks (`fzStart`), `sync()` redraws after new family data,
    `taskAction(task)` = "tick off with an input" for vehicle tasks, `link(params)` = `?vehicle=<id>`.
- `provides` – asked by pinn. (nothing of pinn. calls a function of the add-on by name):
  `vehicles.list`, `vehicles.active`, `vehicles.get(id)`, `vehicles.name(v)`, `vehicles.shortName(v)`, `vehicles.label(v)`, `vehicles.icon(v)`,
  `vehicles.plateText(p)`, `vehicles.isArchived(v)`, `vehicles.linkLabel(id)` (savings goals), `vehicles.logById(id)`, `vehicles.forDoc(docId)`,
  `vehicles.matchInText(text)` (PDF reader), `vehicles.open(id)`, `vehicles.openLog(opts)`, `vehicles.setDocVehicles(docId, ids)`,
  `vehicles.applyDoc(vid, docType, fields)`, `vehicles.afterChange()`, `vehicles.render()`, `vehicles.docsChanged()`, `vehicles.pendingDocs(files)`,
  `resume.vehicles()` ("continue where you left off", taken back with `resumeTake("vehicles")`).
- Users of these providers in pinn.: `js/documents.js`, `js/pdfreader.js`, `js/contracts.js`, `js/finance.js`, `js/savings.js`, `js/funds.js`,
  `js/notices.js`, `js/resume.js`. Chat (add-on `chat`) uses `fzVehicles`/`fzOpenVehicle` itself, guarded with `typeof`.

### 2. Data of pinn.
- `finance.vehicles`, `finance.vehicleLog` (finance data of the family, `js/finance.js` `normalizeFinance`, saved by pinn. with the funds),
  also while the add-on is off. Expenses with `reference: "vehicle:<id>"`, contracts with `vehicle`, documents in Documents (`docLinks`).
- Stored values (vocabulary of pinn., `pinn-vocab.js` `vehicleKind`, `vehicleDrive`, `vehicleFuel`, `vehicleLogType`, `tireMode`, `tireSeason`, `huResult`):
  kinds `car`, `motorcycle`, `camper`, `trailer`, `escooter`, `ebike`, `bicycle`; drives `petrol`, `diesel`, `hybrid`, `phev`, `electric`, `lpg`, `cng`,
  `hydrogen`; log `refuel`, `charge`, `service`, `repair`, `tires`, `hu`, `care`, `parking`, `accessories`, `km`, `other`; tires `seasonal`, `allseason`,
  `none` and `summer`, `winter`, `allseason`; inspection `none`, `minor`, `major` (until 1.0.1 German words; schema step 13 of pinn. rewrote them).
  The occasions of the automatic tasks (`reifen:…`, `frist:…`, `hu:…`, `service:…`, `vk:…`) keep their spelling: the task IDs are calculated from them.
- Server: `pb_hooks/pinn-funds.js` / `pinn-notices.js` record new vehicles and vehicle bookings for the bell (types `vehicle`, `vehicle-log`
  – the bell of pinn. shows them, also while the add-on is off).

### 3. Globals (classic scripts, one global scope)
`attemptCloseModal`, `buildAssignedNotes`, `bwBand`, `bwKey`, `curPlain0`, `currentMember`, `currentUser`, `currentView`, `curSym`, `DOC_MAX_BYTES`, `docAll`, `docById`, `docCategories`, `docCategory`, `docDeadline`, `docEnqueueSave`, `docFileLabel`, `docFilterCategory`, `docFilterMember`, `docFlush`, `docIsImageName`, `docIsPdfName`, `docOnlyDue`, `docOutboxLoad`, `docOutboxOp`, `docPickFiles`, `docSearch`, `docsError`, `docServer`, `docsLoaded`, `ensureFinDocToken`, `escapeHtml`, `euroInputValue`, `expenses`, `familyRecordId`, `FIN_INCOME_CATEGORY`, `finance`, `finDeleteDoc`, `finDeleteDocsFor`, `finDocRowsHtml`, `finDocs`, `finDocsChanged`, `finDocsFor`, `finDocsLoaded`, `finDocStatusHint`, `finDocType`, `finDocUrl`, `finEndRecurring`, `finFamilyKey`, `finPickDocs`, `finQueueDelete`, `finQueueSave`, `finRecDates`, `finRecInterval`, `finRecIsRunning`, `finRecNext`, `finRecStart`, `finRecUntil`, `finRecurringAmountFor`, `finSafeFileName`, `finShowToast`, `finTodayIso`, `finUploadMany`, `finUpsertRecurring`, `flushOutbox`, `fmtEur`, `FZ_MI`, `fzBarsHtml`, `fzCard`, `fzChecked`, `fzCloseModal`, `fzCloseModal2`, `fzDL`, `fzImp`, `fzIn`, `fzMemberOptions`, `fzModalState`, `fzMonthName`, `fzOpenModal`, `fzOpenModal2`, `fzSceneIsNight`, `fzSel`, `fzShowErr`, `fzTaskId`, `fzTile`, `fzU`, `fzVal`, `i18nT`, `isCurrentUserGuest`, `isMobile`, `loadDocuments`, `loadExpenses`, `loadFinDocs`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `newRecordId`, `ntSwitchFund`, `numDec`, `openContractDetail`, `openContractModal`, `openDocDetail`, `openDocEditModal`, `openFundsModal`, `paCanShare`, `pad2`, `parseEuro`, `paShare`, `persistState`, `queueTaskDone`, `queueTaskSave`, `rebuildTaskRecords`, `refreshDocLinks`, `renderFinance`, `renderFinRecurringEditor`, `renderFundPills`, `renderTasks`, `resumeTake`, `scFig`, `setView`, `sympInput`, `taskRecords`, `taskRemindApplyOpen`, `taskRemindHtml`, `taskRemindValid`, `taskRemindValue`, `taskRemindWire`, `vtAddDays`, `vtAddMonths`, `vtCatColor`, `vtCategory`, `vtContract`, `vtContracts`, `vtCopyText`, `vtCost`, `vtDiffDays`, `vtFmt`, `vtIntervalLabel`, `vtIsIso`, `vtIso`, `vtMonthEnd`, `vtRec`, `vtStatus`, `vtStatusView`.
Pop-ups and form helpers: `js/formwindow.js` of pinn. (`fzOpenModal`, `fzOpenModal2`, `fzIn`, `fzSel`, `fzCard`, `fzBarsHtml`, `fzTaskId` …),
night of the scenes: `fzSceneIsNight` in `js/banner.js`, own banner: `bwBand`, `bwKey` (`js/bannerpicker.js`).

### 4. Server
- none (the add-on has no hooks). Bookings, funds and documents are served by pinn. (`pinn-finance.js`, `pinn-funds.js`, `pinn-documents.js`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Fahrzeuge“ anpassen (neue Add-on-Version, neuer Release `addon-vehicles-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – month/year field and car picture (css/vehicles.css). pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
- 2.0.0 (pinn. 2.0.4): new ID `vehicles` (was `fahrzeuge`), English kinds, drives, log types, tires and inspection results, file names, page and links.
