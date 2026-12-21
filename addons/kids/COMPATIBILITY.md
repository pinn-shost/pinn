# Kids' page add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.176 the kids' page was part of the core; from pinn. 1.177.0 it was the add-on `kinder`. Since version 2.0.0 the add-on is called
`kids` (`addons/kids/`, release tag `addon-kids-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.4 or newer** (`minCore`; the
periods of the tasks are English there). Its manifest names the former ID (`"former": { "id": "kinder" }`): pinn. 2.0.4 replaces an installed
`kinder` by it on its own. The add-on has no data of its own – everything lives in the members of pinn. It changes no file of pinn. If a pinn.
change touches one of the points below, the add-on must be adapted in the same step (new add-on version, `check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, `former`, names and texts in 20 languages, links `stars` / `sterne`, files with SHA-256 |
| `pb_public/js/kidspage.js` | pop-ups and the full-screen kids' page (KID_HTML), drawing, ticking off, celebration |
| `pb_public/js/kidsroutine.js` | member settings and the routine editor (times of day, tasks per period) |
| `pb_public/js/stars.js` | stars and rewards (shop, approvals, pocket-money payout), push link, Finance → Pocket money, registration |
| `pb_public/css/kidspage.css` | styles of the kids' page (classes `kid-morning` … `kid-night`) |
| `pb_public/i18n/kids.<code>.js` | texts in all 20 languages |
| `VERSION` | version |

Reserved names: add-on id `kids` (former `kinder`), element ids `kid*`, globals `kid*` / `KID_*` of these files, link `?stars=<member>` (the
former `?sterne=` still opens).

## Data model (stays in pinn., js/kidsdata.js)
- `m.kid = { enabled, showAllowance, sunset, times: { morning, midday, afternoon, evening, night }, tasks: [{ id, emoji, title, period, stars }],
  stars: { on, bonus, rewards: [{ id, emoji, title, type: money | screen | wish, value, cost }] } }`.
- `period` = `allday`, `morning`, `midday`, `afternoon`, `evening` (English since pinn. 2.0.4; `ganztags`, `morgens` … of before are read by
  pinn. through pinn-vocab.js `kidPeriod`, schema step 12 rewrites the stored ones); `night` = the time without tasks.
- `m.kidStarLog = [{ id, d, n, k: task | bonus | extra | exchange, t, e, r, typ, val, s: open | ok | declined, ts }]`, `m.kidStarBase = { n, until }`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.4)
- `pinnAddon.register({ id: 'kids', ready, link, provides })` with the providers pinn. asks: `kids.open(memberId)`, `kids.render()`,
  `kids.memberSection(existing)`, `kids.finHtml(m)`, `kids.finAction(kidId, act, id)`, `streak.sources()`.
- The section `#memberKidSection` of the member popup of pinn. (`data-addon-only="kids"`).
- Routes of pinn.: `POST /api/pinn/push/kids-page` (`{ memberId, taskId, allDone, done, period }`), `POST /api/pinn/tasks/reward`
  (`{ memberId, title, stars }`).

### 2. Globals of pinn. (classic scripts, one global scope)
Kids data: `KID_REWARD_TYPES`, `KID_TASK_GROUPS`, `KID_TIME_KEYS`, `KID_TIME_LABELS`, `LS_KID_SOUND`, `isKidPageEnabled`, `kidAllowanceHtml`,
`kidAttr`, `kidConfettiBurst`, `kidConfettiRain`, `kidCurrentPeriod`, `kidDefaultTasks`, `kidEffectiveTimes`, `kidGateUpdate`, `kidIsDone`,
`kidPageMemberId`, `kidPlaySound`, `kidSoundOn`, `kidStarBalance`, `kidStarIs`, `kidStarLog`, `kidStarPending`, `kidStarsOn`,
`kidTasksForPeriod`, `kidToMin`, `kidUid`, `kidsOnlyActive`, `normalizeKidConfig`, `normalizeKidStars`, `openDashboardKidPageIfNeeded`,
`updateKidPageCloseButton`, `wgHidesKids`. Funds and finance: `activeFund`, `activeFundId`, `finance`, `FIN_KIDS_CATEGORY`, `finPocket`,
`finQueueSave`, `finRound`, `finTodayIso`, `fmtEur`, `fundById`, `fundDefaultId`, `fundsActiveMode`, `fundsCapture`, `fundsSorted`,
`fundWorkingData`, `fundWorkingJson`, `normalizeFinance`, `parseEuro`, `euroInputValue`, `rebuildExpenses`, `renderFinance`. Others: `apiFetch`,
`armModalSnapshot`, `attemptCloseModal`, `bdayCheck`, `childLockActive`, `childLockEditNotice`, `currentMember`, `currentUser`, `currentView`,
`escapeHtml`, `finShowToast`, `homeFmtTime`, `homeSunTimes`, `i18nT`, `isCurrentUserGuest`, `isDashboardKidSession`, `isDashboardSession`,
`isoDate`, `logout`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `newRecordId`, `paCall`, `returnToDashboard`, `saveMembers`,
`scheduleDelayedPush`, `tasks`, `wireModalOutsideClick`, `PINN_VOCAB`.

## History
- 1.0.1 / 1.0.2 (pinn. 1.183.0 / 1.186.0): styles moved into the add-on; streaks and medals.
- 2.0.0 (pinn. 2.0.4): new ID `kids` (was `kinder`), English periods, star values and routes, new file names, works with the English
  globals of pinn. 2.0 again (pocket-money rewards were not booked since 2.0.0); pinn. 2.0.4 installs it by itself.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–2 und das Datenmodell bleiben. Wird eins davon
umbenannt oder entfernt, im selben Schritt das Add-on „Kinderseite & Sterne“ (`kids`) anpassen (neuer Release `addon-kids-<Version>`).
