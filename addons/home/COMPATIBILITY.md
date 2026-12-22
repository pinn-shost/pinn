# Home add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.28 to 1.178 the page "Home" was part of the core; from pinn. 1.179.0 it was the add-on `zuhause`. Since version 2.0.0 the add-on is
called `home` (`addons/home/`, release tag `addon-home-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.4 or newer** (`minCore`). Its
manifest names the former ID (`"former": { "id": "zuhause" }`): pinn. replaces an installed `zuhause` by it on its own. It changes no file of
pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new add-on version,
`node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, script, style, texts, the page `home`, files with SHA-256 |
| `pb_public/js/home.js` | the page (`HS_PAGE`, `hsEnsurePage`, `renderHouse`) with overview, defects, costs & renovation, meters & forecast, maintenance plan, garden & plants, keys, contracts and documents of a home; the popups; the scene in the header; "read meters" and "maintenance done" (`hsTaskAction`); the card on the household page (`renderHouseholdMaintenance`); the shortcut "Plants" with its quick window; the search; the registration with pinn. |
| `pb_public/css/home.css` | styles of the page: tabs, the parts of the house and city scene, purchase costs, building blocks, plants, smart home button |
| `pb_public/i18n/home.<code>.js` | texts in all 20 languages (keys `home.*` that only the add-on uses, `help.ch.home.*`, `shortcut.app.plants`, `shortcut.sheet.home*`) |
| `VERSION` | version |

Reserved names: add-on id `home` (former `zuhause`), page `home` (former `haus`), container `houseSection`, elements `hsTabs`, `hsScroll`, `hsPane`, `hsHeaderBtn`, `fundPillHs`,
globals `HS_*` and `hs*` (except `hsDec` and `hsDecInput`, which belong to pinn.), attributes `data-hsact`, `data-hstab`, `data-hsdetails`,
`data-hskz`, shortcut `home.plants` (former `pflanzen`), task key of the maintenance plan (icon + title, `pinn-tasks.js maintKey`). The banner key
`haus:<id>` stays as it is (stored with the chosen banner).

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.179.0, interface version 6)
- `pinnAddon.register({ id, view, ready, sync, taskAction, search, shortcuts, help, provides })`.
- `view`: own page `home` in the container `houseSection` (manifest `client.view`: `before: "home"` = the mark `<span data-nav-slot="home">` at the
  end of the side menu, `after: "documents"`, no guests, no kids). `view.show()` builds the page once (`hsEnsurePage`, wires the fund switch
  `#fundPillHs` with `openFundsModal`), takes the tab of "continue where you left off" (`resumeTake('home')`), draws it and loads bookings and
  documents (`loadExpenses`, `loadDocuments`).
- `ready()` / `sync()` – redraw the page or the card on the household page.
- Providers pinn. asks (`paCall`):
  - `house.render()` – Documents, Contracts, the funds and the menu lock of pinn. changed something while the page is shown.
  - `house.afterChange()` → `true` – a document was linked or deleted: save and redraw (without the add-on pinn. only saves).
  - `house.linkDoc(ref, docId)` → changed? – a document uploaded from Home (`docDraft.hsRef`, "home:" / "log:" / "defect:" / "project:" + ID).
  - `house.weatherChanged()` – the home weather was loaded (`js/weather.js`): garden tips and the overview.
  - `house.smartStrip()` / `house.smartPlants(status)` – smart home devices were removed / new soil moisture (`js/smarthome.js`).
  - `house.householdCard()` – the household page (`renderHousehold`) draws the next maintenance into `#hhMaintCard`; the element carries
    `data-addon-only="home"` and is hidden without the add-on.
  - `resume.home()` → `{ tab }` – "continue where you left off" (pinn. 1.178 and older stored the tab as `houseTab`; pinn. hands it over too).
- `shortcuts` (`home.plants`, `legacyId` `pflanzen`) (group `home`), `guests: false`, `open()`, `sheet()` + `sheetWire(body, close)` (own attribute
  `data-hskz` with `stopPropagation`; frame `kzSheetOpen`/`kzSheetClose` and classes `kz-*` from `js/quickwindows.js`). The menu lock of the area
  "home:garden" (`KZ_LOCK_SUBS` in pinn.) keeps hiding it.
- `taskAction(task)` – "read meters" opens the reading popup one meter after the other, maintenance that costs something asks for cost and note
  (`js/taskextras.js` → `paTaskAction`).
- `search(words)` – homes, open defects, meters, maintenance and plants (respects the menu lock of the areas).
- Menu lock: the areas of Home stay listed in `MLS_SUBS.home` of pinn. (with the add-on id as third entry, so a stored lock survives while the
  add-on loads or is off); the page asks `mlsSubLocked` / `mlsLockedPaneHtml`.

### 2. Data of pinn. (stay in the core, also while the add-on is off)
- Finance data of the shown fund (`finance`): `homes`, `homeLog`, `homeDefects`, `homeProjects`, `homeMeters`, `homeReadings`, `homePlants`,
  `homeKeys` …, fixed costs as recurring bookings (`finance.recurring`, field `home`, link `home:<ID>`), booked invoices as expenses
  (`finQueueSave`). The contracts of the fixed costs are made by `vtAutoLink` (`js/contracts.js`, name `vtHomeName`).
- Family data: `houseMaintenance` (area `home`); the server creates the maintenance tasks (`pb_hooks/pinn-tasks.js`, only while
  `isOn("home")`), the completed ones are noted in `last` (`hsMaintSyncFromTasks`).
- Documents: deleted documents leave the homes through `docUnlinkHome` (`js/documents.js`).

- Stored values (vocabulary of pinn., `pinn-vocab.js`, kinds `home…`), rewritten from the German values of 1.x by schema step 14 of pinn.: use `rent`, `owned`,
  `let`; type `flat`, `house`, `terraced`, `apartment_building`, `room`, `garage`; keys of the fixed costs `rent`, `utilities`, `heat`, `parking`, `loan`,
  `service_charge`, `property_tax`, `levies`, `building_insurance`, `let_rent`, `let_utilities`, `let_park` (pinn. reads them in `vtAutoLink`); building blocks =
  tabs = areas of the menu lock `defects`, `costs`, `meters`, `maintenance`, `garden`, `keys`; place of a plant `indoor`, `balcony`, `garden` (read by
  `pinn-smarthome.js`); kinds of invoices, defects, projects, meters, readings, plants and maintenance templates.

### 3. Globals (classic scripts, one global scope)
`apiFetch`, `attemptCloseModal`, `bwBand`, `bwKey`, `childLockActive`, `currentMember`, `currentUser`, `currentView`, `curSym`, `docAll`, `docById`, `docCategories`, `docCategory`, `docDeadline`, `docPickFiles`, `escapeHtml`, `euroInputValue`, `expenses`, `FIN_INCOME_CATEGORY`, `finance`, `finEndRecurring`, `finIntervalInfo`, `finQueueDelete`, `finQueueSave`, `finRecDates`, `finRecInterval`, `finRecIsRunning`, `finRecMonthly`, `finRecStart`, `finRecurringAmountFor`, `finShowToast`, `finTodayIso`, `finUpsertRecurring`, `flushOutbox`, `fmtEur`, `fmtEur0`, `fzBarsHtml`, `fzCard`, `fzChecked`, `fzCloseModal`, `fzCloseModal2`, `fzIn`, `fzMemberOptions`, `fzMonthName`, `fzOpenModal`, `fzOpenModal2`, `fzSceneIsNight`, `fzSel`, `fzShowErr`, `fzTile`, `fzVal`, `gsNorm`, `houseMaintenance`, `hsDec`, `hsDecInput`, `i18nT`, `isCurrentUserGuest`, `isoDate`, `isViewAllowed`, `kzSheetClose`, `loadDocuments`, `loadExpenses`, `loadSmartStatus`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `mlsHidden`, `mlsLockedPaneHtml`, `mlsSubLocked`, `newRecordId`, `openContractDetail`, `openContractModal`, `openDocDetail`, `openDocEditModal`, `openEditTaskModal`, `openFundsModal`, `pad2`, `parseEuro`, `persistState`, `queueTaskDelete`, `queueTaskDone`, `rebuildTaskRecords`, `recipeKiImagePart`, `recipeKiLoadStatus`, `recipeKiLocale`, `recipeKiStatus`, `renderFinance`, `renderFinRecurringEditor`, `renderFundPills`, `renderTasks`, `resumeTake`, `rooms`, `runSmartShortcut`, `scFig`, `setView`, `showSmartBar`, `smartActionById`, `smartAllActions`, `smartCanRun`, `smartDevices`, `smartSystem`, `sympInput`, `sysLocale`, `taskRecords`, `taskRemindApplyOpen`, `taskRemindHtml`, `taskRemindValue`, `taskRemindWire`, `tkPair`, `tNum`, `triggerHouseholdResync`, `vtAddDays`, `vtAddMonths`, `vtAutoLink`, `vtCatColor`, `vtCategory`, `vtContract`, `vtContracts`, `vtCost`, `vtDiffDays`, `vtDim`, `vtFmt`, `vtIntervalLabel`, `vtIsIso`, `vtIso`, `vtStatus`, `vtStatusView`, `weatherDaily`.

### 4. Styles of pinn.
The shared form and card styles (`fz-*`, `vt-*` in `css/vehicles.css` and `css/contracts.css`), the shared parts of the animated scenes
(`hs-scene`, `hs-sun`, `hs-moon`, `hs-star`, `hs-cloud`, `hs-mover`, `hs-anim`, `hs-lamp`, `hs-car` with the lights at night, the keyframes
`hsMoveLeft`, `hsMoveRight`, `hsCloud`, `hsTwinkle`, `hsGlow`), the dark-mode accents (`css/darkcolors.css`) and the power-saving rules
(`css/powersave.css`). The tab arrows of the page come from `js/tabarrows.js` (`[role=tablist]`).

### 5. Server
No hooks of its own. AI readings of a meter photo use the AI service of pinn. (`pinn-ai.js analyzeMeter`, route `/api/pinn/ai/meter`), the
weather `pinn-residence.js` (home address of the family). The maintenance tasks come from `pinn-tasks.js` of pinn.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–5 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Zuhause“ anpassen (neue Add-on-Version, neuer Release `addon-home-<Version>`).

## History
- 2.0.0 (pinn. 2.0.4): new ID `home` (was `zuhause`), English files, page, tabs, values, links and text keys. Works again on pinn. 2.0:
  the page redraws after changes in Documents, Contracts and the funds, contracts for levies, categories of energy, insurance and loan costs; the costs of a year count every booking of a contract.
