# Vehicles add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.173 Vehicles was part of the core (`js/fahrzeuge.js`, `js/kennzeichen.js`, `src/teile/seiten/fahrzeuge.html`); since pinn.
1.174.0 it is the add-on `fahrzeuge` (`addons/fahrzeuge/`, release tag `addon-fahrzeuge-<version>`, list `addons/katalog.json`). It needs
**pinn. 1.174.0 or newer** (`minCore`, add-on interface version 3). It changes no file of pinn. If a pinn. change touches one of the points
below, the add-on must be adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, page, link, files with SHA-256 |
| `pb_public/js/kennzeichen.js` | how a number plate looks, per country (`FZ_PLATE_STYLES`, `fzPlateHtml`, `fzPlateNode`) |
| `pb_public/js/fahrzeuge.js` | the vehicles (list, detail, balance, calculators, log, deadlines, automatic tasks, documents), the page and the registration |
| `pb_public/css/fahrzeugseite.css` | own styles: tabs, street scene, number plate, calculators (the shared form styles `fz-*` stay in `css/fahrzeuge.css` of pinn.) |
| `pb_public/i18n/fahrzeuge.<code>.js` | texts in all 20 languages (keys `vehicle.*`, `help.ch.fahrzeuge.*`, `nav.vehicles`, …) |
| `VERSION` | version |

Reserved names: add-on id `fahrzeuge`, page `fahrzeuge` with the container `#vehiclesSection`, element ids `fz*` of the page and its popups,
globals `FZ_*` and `fz*` of the two files, link `?fahrzeug=<id>` (with `&kasse=`), provider names `vehicles.*` and `resume.fahrzeuge`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.174.0, version 3)
- `pinnAddon.register({ id, view, ready, sync, taskAction, link, search, help, provides })`
  - `view.show()` builds the page into `#vehiclesSection` (declared by pinn. from `client.view`: `before: "haus"`, `after: "dokumente"`,
    no guests, no child profiles), `ready()` starts the automatic tasks (`fzStart`), `sync()` redraws after new family data,
    `taskAction(task)` = "tick off with an input" for vehicle tasks, `link(params)` = `?fahrzeug=<id>`.
- `provides` – asked by pinn. (nothing of pinn. calls a function of the add-on by name):
  `vehicles.list`, `vehicles.active`, `vehicles.get(id)`, `vehicles.name(v)`, `vehicles.shortName(v)`, `vehicles.label(v)`, `vehicles.icon(v)`,
  `vehicles.plateText(p)`, `vehicles.isArchived(v)`, `vehicles.linkLabel(id)` (savings goals), `vehicles.logById(id)`, `vehicles.forDoc(docId)`,
  `vehicles.matchInText(text)` (PDF reader), `vehicles.open(id)`, `vehicles.openLog(opts)`, `vehicles.setDocVehicles(docId, ids)`,
  `vehicles.applyDoc(vid, typ, fields)`, `vehicles.afterChange()`, `vehicles.render()`, `vehicles.docsChanged()`, `vehicles.pendingDocs(files)`,
  `resume.fahrzeuge()` ("continue where you left off", taken back with `resumeTake("fahrzeuge")`).
- Users of these providers in pinn.: `js/dokumente.js`, `js/pdflesen.js`, `js/vertraege.js`, `js/finanzen.js`, `js/sparen.js`, `js/kassen.js`,
  `js/hinweise.js`, `js/fortsetzen.js`. Chat (add-on `chat`) uses `fzVehicles`/`fzOpenVehicle` itself, guarded with `typeof`.

### 2. Data of pinn.
- `finance.vehicles`, `finance.vehicleLog` (finance data of the family, `js/finanzen.js` `normalizeFinance`, saved by pinn. with the funds),
  also while the add-on is off. Expenses with `bezug: "fahrzeug:<id>"`, contracts with `vehicle`, documents in "Dokumente" (`docLinks`).
- Server: `pb_hooks/pinn-kassen.js` / `pinn-hinweise.js` record new vehicles and vehicle bookings for the bell (types `fahrzeug`, `fahrzeug-log`
  – the bell of pinn. shows them, also while the add-on is off).

### 3. Globals (classic scripts, one global scope)
`DOC_MAX_BYTES`, `FIN_INCOME_CATEGORY`, `FZ_MI`, `attemptCloseModal`, `aufgaben`, `ausgaben`, `buildAssignedNotes`, `bwBand`, `bwKey`, `curPlain0`, `curSym`, `currentMember`, `currentUser`, `currentView`, `docAll`, `docById`, `docCategories`, `docCategory`, `docDeadline`, `docEnqueueSave`, `docFileLabel`, `docFilterCategory`, `docFilterMember`, `docFlush`, `docIsImageName`, `docIsPdfName`, `docOnlyDue`, `docOutboxLoad`, `docOutboxOp`, `docPickFiles`, `docSearch`, `docServer`, `docsError`, `docsLoaded`, `ensureFinDocToken`, `escapeHtml`, `euroInputValue`, `familyRecordId`, `finDeleteDoc`, `finDeleteDocsFor`, `finDocRowsHtml`, `finDocStatusHint`, `finDocType`, `finDocUrl`, `finDocs`, `finDocsChanged`, `finDocsFor`, `finDocsLoaded`, `finEndRecurring`, `finFamilyKey`, `finPickDocs`, `finQueueDelete`, `finQueueSave`, `finRecDates`, `finRecInterval`, `finRecIsRunning`, `finRecNext`, `finRecStart`, `finRecUntil`, `finRecurringAmountFor`, `finSafeFileName`, `finShowToast`, `finTodayIso`, `finUploadMany`, `finUpsertRecurring`, `finance`, `flushOutbox`, `fmtEur`, `fzBarsHtml`, `fzCard`, `fzChecked`, `fzCloseModal`, `fzCloseModal2`, `fzDL`, `fzImp`, `fzIn`, `fzMemberOptions`, `fzModalState`, `fzMonthName`, `fzOpenModal`, `fzOpenModal2`, `fzSceneIsNight`, `fzSel`, `fzShowErr`, `fzTaskId`, `fzTile`, `fzU`, `fzVal`, `i18nT`, `isCurrentUserGuest`, `isMobile`, `loadAusgaben`, `loadDocuments`, `loadFinDocs`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `newRecordId`, `ntSwitchKasse`, `numDec`, `openContractDetail`, `openContractModal`, `openDocDetail`, `openDocEditModal`, `openKassenModal`, `paCanShare`, `paShare`, `pad2`, `parseEuro`, `pb`, `persistState`, `queueTaskDone`, `queueTaskSave`, `rebuildAufgaben`, `refreshDocLinks`, `renderFinRecurringEditor`, `renderFinance`, `renderKassePills`, `renderTasks`, `resumeTake`, `scFig`, `setView`, `sympInput`, `taskRemindApplyOpen`, `taskRemindHtml`, `taskRemindValid`, `taskRemindValue`, `taskRemindWire`, `vtAddDays`, `vtAddMonths`, `vtCatColor`, `vtCategory`, `vtContract`, `vtContracts`, `vtCopyText`, `vtCost`, `vtDiffDays`, `vtFmt`, `vtIntervalLabel`, `vtIsIso`, `vtIso`, `vtMonthEnd`, `vtRec`, `vtStatus`, `vtStatusView`
Pop-ups and form helpers: `js/formfenster.js` of pinn. (`fzOpenModal`, `fzOpenModal2`, `fzIn`, `fzSel`, `fzCard`, `fzBarsHtml`, `fzTaskId` …),
night of the scenes: `fzSceneIsNight` in `js/banner.js`, own banner: `bwBand`, `bwKey` (`js/bannerwahl.js`).

### 4. Server
- none (the add-on has no hooks). Bookings, funds and documents are served by pinn. (`pinn-finanzen.js`, `pinn-kassen.js`, `pinn-dokumente.js`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Fahrzeuge“ anpassen (neue Add-on-Version, neuer Release `addon-fahrzeuge-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – month/year field and car picture (css/fahrzeuge.css). pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
