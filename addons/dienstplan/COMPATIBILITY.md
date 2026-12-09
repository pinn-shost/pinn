# Shift plan add-on – what it needs from pinn. (compatibility ledger)

Started as a private add-on of a pinn. user (1.x, files in `pb_data/pinn_dienste`); public since version 2.0.0 (`addons/dienstplan/`, release tag
`addon-dienstplan-<version>`, list `addons/katalog.json`). Version 2.0.0 to 2.2.0 need **pinn. 1.188.0 or newer** (`minCore`). It changes no file of pinn.
If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new add-on version,
`node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, page `dienste` as a calendar page (`client.view.calendar`), collection `dienstplaene`, files with SHA-256 |
| `pb_hooks/dienste.pb.js` | `onBootstrap` (collection, takes over the files of 1.x), schedule `pinnDienste` (every minute: waiting calendar writes, renamed members), routes `GET /api/pinn/dienste`, `POST /api/pinn/dienste/{aktion}` – answer "off" while switched off |
| `pb_hooks/pinn-dienste.js` | server module: plans, sharing, stamping rules, rotation, calendar queue |
| `pb_public/js/dienste.js` | bar of the calendar page, popups, settings card, entries and layer button for the calendar, registration |
| `pb_public/css/dienste.css` | styles `dp-*` |
| `pb_public/i18n/dienste.<code>.js` | texts in all 20 languages (keys `dp.*`) |
| `VERSION` | version |

Reserved names: add-on id `dienstplan`, view `dienste`, element ids `dp*` (inside `#calHostBar`, the popups and the settings card), globals `DP_*`,
`dp*` (inside the closure of `dienste.js`), routes `/api/pinn/dienste…`, schedule `pinnDienste`, collection `dienstplaene`, store keys `pinnDienste…`,
UIDs `pinn-dienst-…` of the written events.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.188.0, interface version 8)
- Manifest `client.view.calendar: true` – `setView('dienste')` builds the page like "Events"; `view.show(bar)` / `view.hide(bar)` get `#calHostBar`
  (`paCalHostSync` in `js/erweiterungen.js`). On this page pinn. hides meals, "+ appointment" and the person chips (`body.cal-host`).
- `provides["calendar.events"]()` and `provides["calendar.hide"]()` – asked by `rebuildEvents` (`js/offline.js`).
- `provides["calendar.layers"]()` – button in `#calLayerSlot` (`calRenderLayerBtns`, `js/kalenderansicht.js`); after `toggle()` pinn. calls
  `rebuildEvents()` and `renderCalendar()`.
- `provides["calendar.rendered"]()` – after every redraw (loads the range shown, redraws the bar).
- `settings` with `group: 'alltag'`, `section` = text of `settings.calendar.title`, `keywords` (interface 7); `pinnAddon.openSettings`.
- `shortcuts` (legacy id `dienstplan` of 1.x), `help`, `ready`, `sync`.

### 2. Functions and variables of pinn. (client)
`tk`, `escapeHtml`, `hexToRgba`, `apiFetch`, `postJson`, `finShowToast`, `setView`, `openSettingsCard`, `rebuildEvents`, `renderCalendar`,
`currentView`, `calendarMode`, `dayOffset`, `weekOffset`, `monthOffset`, `yearOffset`, `currentWeekRange`, `activeMemberFilter`, `members`,
`memberById`, `memberLabel`, `memberLabelRaw`, `buildAssignLine`, `isCurrentUserGuest`, `sysLocale`, `famFmtDate`, `PINN_I18N`, `pb.authStore`;
popups `fzOpenModal`, `fzCloseModal`, `fzOpenModal2`, `fzCloseModal2`, `fzIn`, `fzSel`, `fzVal`, `fzShowErr`, `attemptCloseModal`; text keys of pinn.
`cal.allDay`, `common.cancel`, `common.save`, `common.actionFailed`, `tasks.everyone`, `member.me`, `addon.loading`, `settings.calendar.title`.
Day cells of the calendar carry `data-day`, `data-cell-day` or `data-open-day` (headings – left alone); event objects `id`, `date`, `time`,
`endTime`, `pinnHoliday`, `pinnColor`, `pinnBadge`; written events of a calendar have the id `ics-<UID>-<date>`.

### 3. Server of pinn.
`pinn-erweiterungen.js` `isOn`, `pinn-benutzer.js` `familyOf`, `isGuest`, `loadFamilyDataFor`, `pinn-kalender.js` `listFor`, `createEvent`,
`deleteEvent`, `saveCalendar` (only used), `pinn-textkern.js` `assign.line`/`assign.parse`, `pinn-pushtext.js` `langOfUser`, `pinn-zeit.js`
`clockOfUser(...).wall().iso`, `calendar-sync.js` `bytesToText`, `pinn-schema.js` `ensureCurrent`; collections `benutzer`, `familien`,
`kalender_eigene`, `kalender_termine` (read).

## PocketBase notes (since 2.0.1)

- The field `daten` is a json field. `record.get("daten")` returns **bytes** (`types.JSONRaw`), not text and not an object – 2.0.0 read
  them as an empty plan and wrote empty plans back (bug reported on GitHub). Read it with `record.getString("daten")` (`datenOf()`);
  test stand-ins must return bytes from `get()` for json fields (tool `t11881server.js`).

## Since 2.1.0 (pinn. 1.189.0)

- `provides['calendar.yearMarks'](year)` (interface 9): days of the year view in the colours of the shifts (only on the page of the add-on).
  With pinn. 1.188.x it is simply never called.
- `pinnAddon.openSettings('paSet_dienstplan_kalender')` from the page: with pinn. 1.189.0 “back” in the settings leads to the shift plan again.
- The order on the phone (calendar on top, bar below) and the space above the menu bar come from `css/kalenderbahnen.css` of pinn. 1.189.0.
- Shortcut: `shortcuts[].sheet()` / `sheetWire(body)` with the quick window of pinn. (`kzSheetState`, `kzSheetRender`, own attribute `data-dpkz`).
- Server: settings `symbol`, `textArt` (`kuerzel` | `name`), `nacht` (`start` | `beide`); `anzeige` stays for apps of 2.0.x. The route `kuenftige`
  also answers `vergangen`; `vorlage` takes `folgen`: `alle` | `kuenftig` | `vergangen` | empty (`true` of 2.0.x = `kuenftig`).
- `localStorage`: `pinn.dienstplan.leiste` (bar folded or unfolded on this device).

## Since 2.2.0 (pinn. 1.190.0)

- `view.calendarMode()` (interface 10): the view the page opens with (setting "Default view", default month). pinn. asks it in `setView`
  (`paCalHostMode`, `js/erweiterungen.js`); with pinn. 1.188.x / 1.189.x it is never called and the page opens as before.
- Text keys of pinn. `cal.day`, `cal.week`, `cal.month`, `cal.year` (options of the setting).
