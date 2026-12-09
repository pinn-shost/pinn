# School & daycare add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.172 School & daycare was part of the core (`js/familie.js`); since pinn. 1.173.0 it is the add-on `schule`
(`addons/schule/`, release tag `addon-schule-<version>`, list `addons/katalog.json`). It needs **pinn. 1.173.0 or newer** (`minCore`).
It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step
(new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, texts, data, files with SHA-256 |
| `pb_public/js/schule.js` | school & daycare (profiles, timetable, days, homework, letters, closure days, AI photo) and the registration with pinn. |
| `pb_public/css/schule.css` | own classes `sk-*` and `kid-hw*` (the dark-mode rules stay in `css/familie.css` of pinn.) |
| `pb_public/i18n/schule.<code>.js` | texts in all 20 languages (keys `school.*`, `qdone.letter*`, …) |
| `VERSION` | version |

Reserved names: add-on id `schule`, tab `schule` of the family page, element ids `sk*`/`skq*`, globals `SK_*`, `sk*`,
`schoolCalendarEvents`, `kidHomeworkHtml`, calendar events with `pinnHoliday: "schule"`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.173.0)
- `pinnAddon.register({ id, ready, sync, taskAction, provides })` – no own page: it lives in the family page of pinn.
- `provides` (pinn. calls them, nothing by name any more):
  `family.pane.schule()` (tab content), `family.shown.schule()` (after drawing: AI status), `school.todayCard()`, `school.profiles()`,
  `school.profile(memberId)`, `school.icon(p)`, `school.typeLabel(p)`, `school.memberCard(m, p)`, `school.syncTasks()`,
  `school.homeworkOf(memberId)`, `school.lettersOf(memberId)`, `school.canTick()`, `school.open(memberId, letterId)`,
  `school.toggleHomework(id)`, `school.kidHomework(m)` (kids' page), `school.calendarEvents()` (calendar, `js/offline.js`)
- Clicks: the add-on listens on `#famPane` (capture phase, `data-sk`) and on `#famModalBody` (popups of the family page).
- Core elements with `data-addon-only="schule"`: the tab button of the family page. Menu lock: `MLS_SUBS.familie` entry `schule`.
- Manifest: `client.i18n: ["schule"]`, `data.areas: ["schule"]`.

### 2. Data of pinn.
- `schoolProfiles`, `schoolHomework`, `schoolLetters`, `schoolClosures` (declared in `js/zustand.js`, loaded/saved by pinn., data area
  `schule`), also while the add-on is off. The add-on changes them and calls `persistState()`.
- Tasks of pinn. (`aufgaben`, `queueTaskSave`, `queueTaskDone`, `queueTaskDelete`) for letters with a task; Finance (`finance`,
  `finQueueSave`) for "paid?".

### 3. Globals (classic scripts, one global scope)
`addDaysToDateStr`, `apiFetch`, `attemptCloseModal`, `aufgaben`, `aufgabenLoaded`, `buildAssignedNotes`, `curSym`, `currentMember`, `currentUser`, `currentView`, `escapeHtml`, `famAttr`, `famAvatarInner`, `famCanEdit`, `famCloseModal`, `famColor`, `famDetailId`, `famFmtDate`, `famIsPet`, `famOpenModal`, `famSetTab`, `famTa`, `famTab`, `famTel`, `famVal`, `finQueueSave`, `finShowToast`, `finTodayIso`, `finance`, `flushOutbox`, `fmtEur`, `fzChecked`, `fzCloseModal2`, `fzIn`, `fzMemberOptions`, `fzOpenModal2`, `fzSel`, `fzShowErr`, `fzVal`, `homeCalendarEvents`, `hsDec`, `hsDecInput`, `isCurrentUserGuest`, `isViewAllowed`, `isoDate`, `kidAttr`, `kidPageMemberId`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `newRecordId`, `pad2`, `persistState`, `queueTaskDelete`, `queueTaskDone`, `queueTaskSave`, `rebuildAufgaben`, `rebuildEvents`, `recipeKiFilePart`, `recipeKiImagePart`, `recipeKiLoadStatus`, `recipeKiLocale`, `renderCalendar`, `renderFamily`, `renderFamilyTile`, `renderKidPage`, `renderTasks`, `schoolClosures`, `schoolHomework`, `schoolLetters`, `schoolProfiles`, `setView`, `skKiOn`.
Pop-ups of pinn.: `famOpenModal`/`famCloseModal` (`#famModal`) and `fzOpenModal2`/`fzCloseModal2` (`js/formfenster.js` of pinn. since 1.174.0, until 1.173 `js/fahrzeuge.js`). AI: `recipeKi*` and the routes `/api/pinn/ki/stundenplan` and `/api/pinn/ki/elternbrief` of pinn.

### 4. Server
None of its own: the data is in the family data, the AI routes belong to pinn. (`pb_hooks/pinn-ki.js`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Schule & Kita“ anpassen (neue Add-on-Version, neuer Release `addon-schule-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – dark-mode rules of the school page (css/familie.css). pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
- 1.1.0 (pinn. 1.188.1): several entries per child (types `schule`, `kita`, `hort`, `kurs`), `placeId` on homework and `places` on letters and
  closure days, A/B weeks (`ab`, `abStart`, lessons with `wk: 'B'`), courses with Saturday/Sunday (`days['6']`, `days['7']`). Nothing new from
  pinn.: `school.profile(memberId)` gives the first entry of the child as before, `school.memberCard(m, p)` shows every entry of the child.
  Older versions (1.0.x) on other devices see only the first entry of a child and keep working with the same data.
- 1.2.0 (pinn. 1.190.0): drop-off and pick-up with several people – `days[n].bringWho` / `pickWho` (member IDs and `n:<name>` for people without a profile); `bring` / `pick` keep the first member for older versions. Uses `famIsPet`, `memberLabel`, `famVal` of pinn. (as before).
