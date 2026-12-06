# Kids' page & stars add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.0 to 1.176 the kids' page was part of the core (`js/kinderseite.js`, `js/kinderroutine.js`, `js/sterne.js`,
`src/teile/popups/kinderseite.html`); since pinn. 1.177.0 it is the add-on `kinder` (`addons/kinder/`, release tag `addon-kinder-<version>`, list
`addons/katalog.json`). It needs **pinn. 1.177.0 or newer** (`minCore`). It changes no file of pinn. If a pinn. change touches one of the points
below, the add-on must be adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, scripts, styles, texts, link, files with SHA-256 |
| `pb_public/js/kinderseite.js` | the popups and the full-screen page (`KID_HTML`, created while the file loads – load it first), the kids' page itself (`kidRenderPage`, `kidOpenPage`, `closeKidPage`, `kidToggleTask`, `kidTick`) |
| `pb_public/js/kinderroutine.js` | the section "Kids' page" of the member popup (`kidMemberSectionInit`, `updateMemberKidSection`) and the routine editor (`openKidRoutineEditor` – checks the child lock itself) |
| `pb_public/js/sterne.js` | star counter, reward shop, confirming, payout into the pocket money, stars under Finance → Pocket money, rewards editor, push link `?sterne=`, the registration with pinn. |
| `pb_public/css/kinderseite.css` | styles of the page, the shop and the editor |
| `pb_public/i18n/kinder.<code>.js` | texts in all 20 languages (keys `kid.*` and `stars.*` that only the add-on uses) |
| `VERSION` | version |

Reserved names: add-on id `kinder`, elements `#kidPage`, `#kidDeco`, `#kidContent`, `#kidPageClose`, `#kidPageSound`, `#kidRoutineModal`, `#kidRewardsModal`
and the ids inside them, globals `KID_CARD_COLORS`, `KID_EMOJIS`, `KID_HTML`, `kid*` (except the names of pinn. listed below), link `?sterne=`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.177.0, interface version 5)
- `pinnAddon.register({ id, ready, link, provides })` – no own page in the menu: the kids' page is a full-screen layer.
- `ready()` opens the kids' page of a "kids' page only" profile or of a kid at the family dashboard (pinn. started before the add-on was there).
- Providers pinn. asks (`paCall`):
  - `kids.open(memberId)` – called by `openKidPage` of pinn. (family tile, dashboard, "kids' page only")
  - `kids.render()` – called by `renderKidPage` of pinn. after data changes (members, finance, funds, home, school add-on)
  - `kids.memberSection(existing)` – called by `initMemberKidSection` of pinn. when the member popup opens
  - `kids.finHtml(m)`, `kids.finAction(kidId, act, id)` – stars per child under Finance → Pocket money (`js/sparen.js`)
- Core element with `data-addon-only="kinder"`: the section `#memberKidSection` of the member popup (`src/teile/popups/mitglied.html`, with
  `#memberKidMode`, `#memberKidOptions`, `#memberKidSummary`, `#memberKidEdit`, `#memberKidShowAllowance`, `#memberKidStars`, `#memberKidStarsOpts`,
  `#memberKidStarsSummary`, `#memberKidRewardsEdit`, `#memberKidConfigState`); the add-on wires it.
- Manifest: `client.links: ["sterne"]`, `client.i18n: ["kinder"]`, `client.css: ["css/kinderseite.css"]`.

### 2. Data and rules of pinn. (`js/kinderdaten.js`)
- The data stays in the members of pinn. (`m.kid`, `m.kidDone`, `m.kidStarLog`, `m.kidStarBase`, `m.kidsOnly`), saved with `saveMembers()` – also
  while the add-on is off. `pendingKidConfig` (setting being edited in the member popup) is saved by `js/mitglied.js`.
- Model: `KID_TASK_GROUPS`, `KID_TIME_KEYS`, `KID_TIME_LABELS`, `KID_REWARD_TYPES`, `normalizeKidConfig`, `normalizeKidStars`, `kidDefaultTasks`,
  `kidToMin`, `kidUid`, `kidEffectiveTimes`, `kidCurrentPeriod`, `kidTasksForPeriod`, `kidIsDone`, `isKidPageEnabled`, `kidStarsOn`, `kidStarLog`,
  `kidStarBalance`, `kidStarPending`.
- State: `kidPageMemberId` (member whose page is open – pinn. redraws through `renderKidPage` while it is set).
- Sound and confetti: `LS_KID_SOUND`, `kidSoundOn`, `kidPlaySound`, `kidConfettiBurst`, `kidConfettiRain`; push after ticking off: `scheduleDelayedPush`.
- Gate for "kids' page only" profiles: `kidGateUpdate()` – the add-on calls it after opening the page (the gate disappears).
- Pocket money stays part of Finance: `kidAllowanceHtml` (`js/kassen.js`), `finPocket`, `FIN_KIDS_CATEGORY`, `finQueueSave`, `rebuildAusgaben`, the funds
  (`activeKasse`, `kasseById`, `kasseWorkingData` …).

### 3. Globals (classic scripts, one global scope)
`kinderseite.js`: `apiFetch`, `bdayCheck`, `currentMember`, `escapeHtml`, `i18nT`, `isDashboardKidSession`, `isDashboardSession`, `isoDate`, `kidAttr`,
`kidsOnlyActive`, `logout`, `memberById`, `paCall`, `returnToDashboard`, `saveMembers`, `updateKidPageCloseButton`.
`kinderroutine.js`: `armModalSnapshot`, `attemptCloseModal`, `childLockActive`, `childLockEditNotice`, `escapeHtml`, `homeFmtTime`, `homeSunTimes`,
`kidAttr`, `wgHidesKids`, `wireModalOutsideClick`.
`sterne.js`: `FIN_KIDS_CATEGORY`, `activeKasse`, `activeKasseId`, `apiFetch`, `armModalSnapshot`, `attemptCloseModal`, `childLockActive`, `currentMember`,
`currentUser`, `currentView`, `escapeHtml`, `euroInputValue`, `finPocket`, `finQueueSave`, `finRound`, `finShowToast`, `finTodayIso`, `finance`, `fmtEur`,
`isCurrentUserGuest`, `isDashboardKidSession`, `isoDate`, `kasseById`, `kasseDefaultId`, `kasseWorkingData`, `kasseWorkingJson`, `kassenActiveMode`,
`kassenCapture`, `kidAttr`, `memberById`, `memberLabel`, `memberLabelRaw`, `newRecordId`, `normalizeFinance`, `openDashboardKidPageIfNeeded`, `parseEuro`,
`rebuildAusgaben`, `renderFinance`, `saveMembers`, `wireModalOutsideClick`.
Further add-ons asked with `paCall`: `school.kidHomework`, `school.homeworkOf`, `school.toggleHomework` (add-on `schule`, optional).

### 4. Server (all part of pinn.)
- `POST /api/pinn/push/kinderseite` (something was ticked off – push to the family after 10 s), `POST /api/pinn/push/faellige`,
  `POST /api/pinn/aufgaben/belohnung` (a child wants to trade stars – push with the link `?sterne=`). Push texts are translated per recipient by
  `pinn-pushtext.js` of pinn. (keys `push.kid.*` stay in the texts of pinn.).
- "Kids' page only" profiles are limited by the server of pinn. (`pinn-kinderschutz.js`), with or without the add-on.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Kinderseite & Sterne“ anpassen (neue Add-on-Version, neuer Release `addon-kinder-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – sun options, empty pocket money and three animations (css/wohnort.css, css/sparen.css, css/kinderaufgaben.css). pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
