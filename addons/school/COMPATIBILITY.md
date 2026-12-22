# School & daycare add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.172 School & daycare was part of the core; from pinn. 1.173.0 it was the add-on `schule`. Since version 2.0.0 the add-on is
called `school` (`addons/school/`, release tag `addon-school-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.4 or newer**
(`minCore`). Its manifest names the former ID (`"former": { "id": "schule" }`): pinn. replaces an installed `schule` by it on its own. It
changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new add-on
version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, texts, data, files with SHA-256 |
| `pb_public/js/school.js` | school & daycare (profiles, timetable, days, homework, letters, closure days, AI photo) and the registration with pinn. |
| `pb_public/css/school.css` | own classes `sk-*` and `kid-hw*` (the dark-mode rules stay in `css/family.css` of pinn.) |
| `pb_public/i18n/school.<code>.js` | texts in all 20 languages (keys `school.*`, `qdone.letter*`, …) |
| `VERSION` | version |

Reserved names: add-on id `school` (former `schule`), tab `school` of the family page, element ids `sk*`/`skq*`, globals `SK_*`, `sk*`,
`schoolCalendarEvents`, `kidHomeworkHtml`, calendar events with `pinnHoliday: "school"`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.173.0)
- `pinnAddon.register({ id, ready, sync, taskAction, provides })` – no own page: it lives in the family page of pinn.
- `provides` (pinn. calls them, nothing by name any more):
  `family.pane.school()` (tab content), `family.shown.school()` (after drawing: AI status), `school.todayCard()`, `school.profiles()`,
  `school.profile(memberId)`, `school.icon(p)`, `school.typeLabel(p)`, `school.memberCard(m, p)`, `school.syncTasks()`,
  `school.homeworkOf(memberId)`, `school.lettersOf(memberId)`, `school.canTick()`, `school.open(memberId, letterId)`,
  `school.toggleHomework(id)`, `school.kidHomework(m)` (kids' page), `school.calendarEvents()` (calendar, `js/offline.js`)
- Clicks: the add-on listens on `#famPane` (capture phase, `data-sk`) and on `#famModalBody` (popups of the family page).
- Core elements with `data-addon-only="school"`: the tab button of the family page. Menu lock: `MLS_SUBS.family` entry `school`.
- Manifest: `client.i18n: ["school"]`, `data.areas: ["school"]`.

### 2. Data of pinn.
- `schoolProfiles`, `schoolHomework`, `schoolLetters`, `schoolClosures` (declared in `js/state.js`, loaded/saved by pinn., data area
  `school`), also while the add-on is off. The add-on changes them and calls `persistState()`.
- Stored values (vocabulary of pinn., `pinn-vocab.js` `schoolType`, `letterAction`): kinds of an entry `school`, `daycare`, `afterschool`, `course`
  (until 1.2.0 `schule`, `kita`, `hort`, `kurs`), action of a letter `sign`, `pay`, `bring`, `register`, `read` (until 1.2.0 `unterschreiben`,
  `bezahlen`, `mitbringen`, `anmelden`, `lesen`); schema step 13 of pinn. rewrote them.
- Tasks of pinn. (`taskRecords`, `queueTaskSave`, `queueTaskDone`, `queueTaskDelete`) for letters with a task; Finance (`finance`,
  `finQueueSave`) for "paid?".

### 3. Globals (classic scripts, one global scope)
`addDaysToDateStr`, `apiFetch`, `attemptCloseModal`, `buildAssignedNotes`, `currentMember`, `currentUser`, `currentView`, `curSym`, `escapeHtml`, `famAttr`, `famAvatarInner`, `famCanEdit`, `famCloseModal`, `famColor`, `famDetailId`, `famFmtDate`, `famIsPet`, `famOpenModal`, `famSetTab`, `famTa`, `famTab`, `famTel`, `famVal`, `finance`, `finQueueSave`, `finShowToast`, `finTodayIso`, `flushOutbox`, `fmtEur`, `fzChecked`, `fzCloseModal2`, `fzIn`, `fzMemberOptions`, `fzOpenModal2`, `fzSel`, `fzShowErr`, `fzVal`, `homeCalendarEvents`, `hsDec`, `hsDecInput`, `isCurrentUserGuest`, `isoDate`, `isViewAllowed`, `kidAttr`, `kidPageMemberId`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `newRecordId`, `pad2`, `persistState`, `queueTaskDelete`, `queueTaskDone`, `queueTaskSave`, `rebuildEvents`, `rebuildTaskRecords`, `recipeKiFilePart`, `recipeKiImagePart`, `recipeKiLoadStatus`, `recipeKiLocale`, `renderCalendar`, `renderFamily`, `renderFamilyTile`, `renderKidPage`, `renderTasks`, `schoolClosures`, `schoolHomework`, `schoolLetters`, `schoolProfiles`, `setView`, `skKiOn`, `taskRecords`, `taskRecordsLoaded`.
Pop-ups of pinn.: `famOpenModal`/`famCloseModal` (`#famModal`) and `fzOpenModal2`/`fzCloseModal2` (`js/formwindow.js` of pinn. since 1.174.0, until 1.173 `js/fahrzeuge.js`). AI: `recipeKi*` and the routes `/api/pinn/ai/timetable` and `/api/pinn/ai/parent-letter` of pinn.

### 4. Server
None of its own: the data is in the family data, the AI routes belong to pinn. (`pb_hooks/pinn-ai.js`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Schule & Kita“ anpassen (neue Add-on-Version, neuer Release `addon-school-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – dark-mode rules of the school page (css/family.css). pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
- 1.1.0 (pinn. 1.188.1): several entries per child (types `schule`, `kita`, `hort`, `kurs`), `placeId` on homework and `places` on letters and
  closure days, A/B weeks (`ab`, `abStart`, lessons with `wk: 'B'`), courses with Saturday/Sunday (`days['6']`, `days['7']`). Nothing new from
  pinn.: `school.profile(memberId)` gives the first entry of the child as before, `school.memberCard(m, p)` shows every entry of the child.
  Older versions (1.0.x) on other devices see only the first entry of a child and keep working with the same data.
- 1.2.0 (pinn. 1.190.0): drop-off and pick-up with several people – `days[n].bringWho` / `pickWho` (member IDs and `n:<name>` for people without a profile); `bring` / `pick` keep the first member for older versions. Uses `famIsPet`, `memberLabel`, `famVal` of pinn. (as before).
- 2.0.0 (pinn. 2.0.4): new ID `school` (was `schule`), English kinds, actions, file, tab and class names; the photo of a timetable or a parent letter
  works again (the server of pinn. 2.0.0 to 2.0.3 stopped with an error after reading it).
