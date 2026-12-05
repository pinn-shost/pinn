# Home add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.28 to 1.178 the page "Home" was part of the core (`js/zuhause.js`, the page `src/teile/seiten/zuhause.html`, its styles in
`css/fahrzeuge.css` and `css/vertraege.css`, the shortcut "Plants" in `js/kurzbefehle.js` and `js/kurzfenster.js`); since pinn. 1.179.0 it is the
add-on `zuhause` (`addons/zuhause/`, release tag `addon-zuhause-<version>`, list `addons/katalog.json`). It needs **pinn. 1.179.0 or newer**
(`minCore`). It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new
add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, script, style, texts, the page `haus`, files with SHA-256 |
| `pb_public/js/zuhause.js` | the page (`HS_PAGE`, `hsEnsurePage`, `renderHouse`) with overview, defects, costs & renovation, meters & forecast, maintenance plan, garden & plants, keys, contracts and documents of a home; the popups; the scene in the header; "read meters" and "maintenance done" (`hsTaskAction`); the card on the household page (`renderHouseholdMaintenance`); the shortcut "Plants" with its quick window; the search; the registration with pinn. |
| `pb_public/css/zuhause.css` | styles of the page: tabs, the parts of the house and city scene, purchase costs, building blocks, plants, smart home button |
| `pb_public/i18n/zuhause.<code>.js` | texts in all 20 languages (keys `home.*` that only the add-on uses, `help.ch.haus.*`, `shortcut.app.pflanzen`, `shortcut.sheet.home*`) |
| `VERSION` | version |

Reserved names: add-on id `zuhause`, view `haus`, container `houseSection`, elements `hsTabs`, `hsScroll`, `hsPane`, `hsHeaderBtn`, `kassePillHs`,
globals `HS_*` and `hs*` (except `hsDec` and `hsDecInput`, which belong to pinn.), attributes `data-hsact`, `data-hstab`, `data-hsdetails`,
`data-hskz`, shortcut id `pflanzen`, task key of the maintenance plan (icon + title, `pinn-aufgaben.js maintKey`).

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.179.0, interface version 6)
- `pinnAddon.register({ id, view, ready, sync, taskAction, search, shortcuts, help, provides })`.
- `view`: own page `haus` in the container `houseSection` (manifest `client.view`: `before: "haus"` = the mark `<span data-nav-slot="haus">` at the
  end of the side menu, `after: "dokumente"`, no guests, no kids). `view.show()` builds the page once (`hsEnsurePage`, wires the fund switch
  `#kassePillHs` with `openKassenModal`), takes the tab of "continue where you left off" (`resumeTake('haus')`), draws it and loads bookings and
  documents (`loadAusgaben`, `loadDocuments`).
- `ready()` / `sync()` – redraw the page or the card on the household page.
- Providers pinn. asks (`paCall`):
  - `house.render()` – Documents, Contracts, the funds and the menu lock of pinn. changed something while the page is shown.
  - `house.afterChange()` → `true` – a document was linked or deleted: save and redraw (without the add-on pinn. only saves).
  - `house.linkDoc(ref, docId)` → changed? – a document uploaded from Home (`docDraft.hsRef`, "home:" / "log:" / "defect:" / "project:" + ID).
  - `house.weatherChanged()` – the home weather was loaded (`js/wetter.js`): garden tips and the overview.
  - `house.smartStrip()` / `house.smartPlants(status)` – smart home devices were removed / new soil moisture (`js/smarthome.js`).
  - `house.householdCard()` – the household page (`renderHousehold`) draws the next maintenance into `#hhMaintCard`; the element carries
    `data-addon-only="zuhause"` and is hidden without the add-on.
  - `resume.haus()` → `{ tab }` – "continue where you left off" (pinn. 1.178 and older stored the tab as `houseTab`; pinn. hands it over too).
- `shortcuts` with `legacyId` `pflanzen` (group `home`), `guests: false`, `open()`, `sheet()` + `sheetWire(body, close)` (own attribute
  `data-hskz` with `stopPropagation`; frame `kzSheetOpen`/`kzSheetClose` and classes `kz-*` from `js/kurzfenster.js`). The menu lock of the area
  "haus:garten" (`KZ_LOCK_SUBS` in pinn.) keeps hiding it.
- `taskAction(task)` – "read meters" opens the reading popup one meter after the other, maintenance that costs something asks for cost and note
  (`js/aufgabenextras.js` → `paTaskAction`).
- `search(words)` – homes, open defects, meters, maintenance and plants (respects the menu lock of the areas).
- Menu lock: the areas of Home stay listed in `MLS_SUBS.haus` of pinn. (with the add-on id as third entry, so a stored lock survives while the
  add-on loads or is off); the page asks `mlsSubLocked` / `mlsLockedPaneHtml`.

### 2. Data of pinn. (stay in the core, also while the add-on is off)
- Finance data of the shown fund (`finance`): `homes`, `homeLog`, `homeDefects`, `homeProjects`, `homeMeters`, `homeReadings`, `homePlants`,
  `homeKeys` …, fixed costs as recurring bookings (`finance.recurring`, field `home`, link `haus:<ID>`), booked invoices as expenses
  (`finQueueSave`). The contracts of the fixed costs are made by `vtAutoLink` (`js/vertraege.js`, name `vtHomeName`).
- Family data: `houseMaintenance` (area `zuhause`); the server creates the maintenance tasks (`pb_hooks/pinn-aufgaben.js`, only while
  `isOn("zuhause")`), the completed ones are noted in `last` (`hsMaintSyncFromTasks`).
- Documents: deleted documents leave the homes through `docUnlinkHome` (`js/dokumente.js`).

### 3. Globals (classic scripts, one global scope)
`FIN_INCOME_CATEGORY`, `apiFetch`, `attemptCloseModal`, `aufgaben`, `ausgaben`, `bwBand`, `bwKey`, `childLockActive`, `curSym`, `currentMember`,
`currentUser`, `currentView`, `docAll`, `docById`, `docCategories`, `docCategory`, `docDeadline`, `docPickFiles`, `escapeHtml`, `euroInputValue`,
`finEndRecurring`, `finIntervalInfo`, `finQueueDelete`, `finQueueSave`, `finRecDates`, `finRecInterval`, `finRecIsRunning`, `finRecMonthly`,
`finRecStart`, `finRecurringAmountFor`, `finShowToast`, `finTodayIso`, `finUpsertRecurring`, `finance`, `flushOutbox`, `fmtEur`, `fmtEur0`,
`fzBarsHtml`, `fzCard`, `fzChecked`, `fzCloseModal`, `fzCloseModal2`, `fzIn`, `fzMemberOptions`, `fzMonthName`, `fzOpenModal`, `fzOpenModal2`,
`fzSceneIsNight`, `fzSel`, `fzShowErr`, `fzTile`, `fzVal`, `gsNorm`, `houseMaintenance`, `hsDec`, `hsDecInput`, `i18nT`, `isCurrentUserGuest`,
`isViewAllowed`, `isoDate`, `kzSheetClose`, `loadAusgaben`, `loadDocuments`, `loadSmartStatus`, `memberById`, `memberLabel`, `memberLabelRaw`,
`members`, `mlsHidden`, `mlsLockedPaneHtml`, `mlsSubLocked`, `newRecordId`, `openContractDetail`, `openContractModal`, `openDocDetail`,
`openDocEditModal`, `openEditTaskModal`, `openKassenModal`, `pad2`, `parseEuro`, `persistState`, `queueTaskDelete`, `queueTaskDone`,
`rebuildAufgaben`, `recipeKiImagePart`, `recipeKiLoadStatus`, `recipeKiLocale`, `recipeKiStatus`, `renderFinRecurringEditor`, `renderFinance`,
`renderKassePills`, `renderTasks`, `resumeTake`, `rooms`, `runSmartShortcut`, `scFig`, `setView`, `showSmartBar`, `smartActionById`,
`smartAllActions`, `smartCanRun`, `smartDevices`, `smartSystem`, `sympInput`, `sysLocale`, `tNum`, `taskRemindApplyOpen`, `taskRemindHtml`,
`taskRemindValue`, `taskRemindWire`, `tkPair`, `triggerHouseholdResync`, `vtAddDays`, `vtAddMonths`, `vtAutoLink`, `vtCatColor`, `vtCategory`,
`vtContract`, `vtContracts`, `vtCost`, `vtDiffDays`, `vtDim`, `vtFmt`, `vtIntervalLabel`, `vtIsIso`, `vtIso`, `vtRec`, `vtStatus`,
`vtStatusView`, `weatherDaily`.

### 4. Styles of pinn.
The shared form and card styles (`fz-*`, `vt-*` in `css/fahrzeuge.css` and `css/vertraege.css`), the shared parts of the animated scenes
(`hs-scene`, `hs-sun`, `hs-moon`, `hs-star`, `hs-cloud`, `hs-mover`, `hs-anim`, `hs-lamp`, `hs-car` with the lights at night, the keyframes
`hsMoveLeft`, `hsMoveRight`, `hsCloud`, `hsTwinkle`, `hsGlow`), the dark-mode accents (`css/dunkelfarbe.css`) and the power-saving rules
(`css/energiesparen.css`). The tab arrows of the page come from `js/tabpfeile.js` (`[role=tablist]`).

### 5. Server
No hooks of its own. AI readings of a meter photo use the AI service of pinn. (`pinn-ki.js analyzeMeter`, route `/api/pinn/ki/zaehler`), the
weather `pinn-zuhause.js` (home address of the family). The maintenance tasks come from `pinn-aufgaben.js` of pinn.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–5 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Zuhause“ anpassen (neue Add-on-Version, neuer Release `addon-zuhause-<Version>`).
