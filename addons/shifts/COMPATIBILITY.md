# Shift plan add-on – what it needs from pinn. (compatibility ledger)

Started as a private add-on of a pinn. user (1.x, files in `pb_data/pinn_dienste`); public from version 2.0.0 to 2.2.0 as `dienstplan`
(needed pinn. 1.188.0 or newer). Since version 2.0.0 of the new ID the add-on is called `shifts` (`addons/shifts/`, release tag
`addon-shifts-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.3 or newer** (`minCore`). Its manifest names the former ID and
collection (`"former": { "id": "dienstplan", "collections": [["dienstplaene", "shift_plans", { "familie": "family", "besitzer": "owner",
"daten": "data" }]] }`): pinn. 2.0.3 replaces an installed `dienstplan` by it on its own and renames the collection with all plans; stored
plans with German keys are converted when they are read. It changes no file of pinn. If a pinn. change touches one of the points below, the
add-on must be adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, `former`, names and texts in 20 languages, page `shifts` as a calendar page (`client.view.calendar`), collection `shift_plans`, files with SHA-256 |
| `pb_hooks/shifts.pb.js` | `onBootstrap` (collection, takes over the files of 1.x), schedule `pinnShifts` (every minute: waiting calendar writes, renamed members), routes `GET /api/pinn/shifts`, `POST /api/pinn/shifts/{action}` (the former addresses `/api/pinn/dienste…` with the German actions and keys still work) |
| `pb_hooks/pinn-shifts.js` | server module: plans, sharing, stamping rules, rotation, calendar queue, conversion of plans stored with German keys (`toNew`) |
| `pb_public/js/shifts.js` | bar of the calendar page, popups, settings card, entries and layer button for the calendar, shortcut, registration |
| `pb_public/css/shifts.css` | styles `dp-*` |
| `pb_public/i18n/shifts.<code>.js` | texts in all 20 languages (keys `dp.*`) |
| `VERSION` | version |

Reserved names: add-on id `shifts` (former `dienstplan`), view `shifts`, element ids `dp*` (inside `#calHostBar`, the popups and the settings
card `paSet_shifts_calendar`), globals `DP_*`, `dp*`, routes `/api/pinn/shifts…` and `/api/pinn/dienste…`, schedule `pinnShifts`, collection
`shift_plans`, store keys `pinnShifts:` / `pinnShiftsSync:`, `localStorage` `pinn.shifts.bar` / `pinn.shifts.view` (until 2.0.0
`pinn.dienstplan.leiste` / `.ansicht` – moved once), UIDs `pinn-dienst-…` of the written events (kept, so that written events are still found).

## Routes

- `GET /api/pinn/shifts?from=YYYY-MM-DD&to=YYYY-MM-DD` → `{ from, to, today, me: { templates, calendar, calendarInfo, share, display, symbol,
  textKind, night, view, layer, pending, error }, people: [{ id, name, member, mine, entries }], profiles }`; switched off: `{ off: true, people: [] }`.
- `POST /api/pinn/shifts/{action}`: `template` (with `follow`: `all` | `future` | `past` | empty), `affected` → `{ count, past }`, `standard` →
  `{ count }`, `template-delete`, `order`, `day`, `entry`, `entry-delete`, `rotation` → `{ days, occupied, entries }`, `calendar`,
  `calendar-new`, `share` (`{ all, ids }`), `settings` (`display`, `textKind` = `short` | `name`, `night` = `start` | `both`, `symbol`, `view`,
  `layer`), `sync`.
- Refused: `{ error, code }` with `code` = `name`, `time`, `both_times`, `date`, `range`, `gone`, `too_many`, `too_many_templates`, `calendar`,
  `rhythm`, `rotation_end`, `rotation_max`, `rotation_empty`, `not_set_up`.
- Stored plan: `templates[{ id, name, short, icon, kind: shift | extra | off, from, to, pause, color, note, hidden }]`, `entries[{ id, date,
  template, name, short, icon, kind, from, to, pause, color, note, cal, custom }]`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.3)
- Manifest `client.view.calendar: true` – `setView('shifts')` builds the page like "Events"; `view.show(bar)` / `view.hide(bar)` get `#calHostBar`
  (`paCalHostSync` in `js/extensions.js`). On this page pinn. hides meals, "+ appointment" and the person chips (`body.cal-host`).
- `view.calendarMode()` – the view the page opens with (setting "Default view"; `paCalHostMode`, `js/extensions.js`).
- `provides["calendar.events"]()` and `provides["calendar.hide"]()` – asked by `rebuildEvents` (`js/offline.js`).
- `provides["calendar.layers"]()` – button in `#calLayerSlot` (`js/calendarview.js`); after `toggle()` pinn. calls `rebuildEvents()` and `renderCalendar()`.
- `provides["calendar.rendered"]()` – after every redraw (loads the range shown, redraws the bar).
- `provides["calendar.yearMarks"](year)` – days of the year view in the colours of the shifts (only on the page of the add-on).
- `settings` with id `calendar`, `group: 'everyday'`, `section` = text of `settings.calendar.title`, `keywords`; `pinnAddon.openSettings('paSet_shifts_calendar')`
  from the page – "back" in the settings leads to the shift plan again.
- `shortcuts` (id `app`, `legacyId` `dienstplan` of 1.x) with `sheet()` / `sheetWire(body)` (quick window: `kzSheetState`, `kzSheetRender`,
  own attribute `data-dpkz`), `help`, `ready`, `sync`.
- Calendars of the own profile for the settings card: `GET /api/pinn/calendar/own` (`calendars[{ id, name, mine, allowed, readOnly, source, shared }]`).

### 2. Functions and variables of pinn. (client)
`tk`, `escapeHtml`, `hexToRgba`, `apiFetch`, `finShowToast`, `setView`, `openSettingsCard`, `rebuildEvents`, `renderCalendar`, `currentView`,
`calendarMode`, `dayOffset`, `monthOffset`, `yearOffset`, `currentWeekRange`, `activeMemberFilter`, `members`, `memberById`, `memberLabel`,
`memberLabelRaw`, `buildAssignLine`, `isCurrentUserGuest`, `isMobile`, `sysLocale`, `famFmtDate`, `kzSheetRender`, `kzSheetState`, `PINN_I18N`,
`pb.authStore`; popups `fzOpenModal`, `fzCloseModal`, `fzOpenModal2`, `fzCloseModal2`, `fzIn`, `fzSel`, `fzVal`, `fzShowErr`, `attemptCloseModal`;
text keys of pinn. `cal.allDay`, `cal.day`, `cal.week`, `cal.month`, `cal.year`, `common.cancel`, `common.save`, `common.actionFailed`,
`tasks.everyone`, `member.me`, `addon.loading`, `settings.calendar.title`.
Day cells of the calendar carry `data-day`, `data-cell-day` or `data-open-day` (headings – left alone); event objects `id`, `date`, `time`,
`endTime`, `pinnHoliday`, `pinnColor`, `pinnBadge`; written events of a calendar have the id `ics-<UID>-<date>`. The order on the phone
(calendar on top, bar below) and the space above the menu bar come from `css/calendarlanes.css`.

### 3. Server of pinn.
`pinn-addons.js` `isOn`, `adoptFormerData`; `pinn-users.js` `familyOf`, `isGuest`, `loadFamilyDataFor`; `pinn-calendars.js` `listFor`, `createEvent`,
`deleteEvent`, `saveCalendar` (`{ name, color, shared }`), a missing calendar is recognised by `err.pinnCode === "calendar_missing"`;
`pinn-textcore.js` `assign.line` / `assign.parse`; `pinn-pushtext.js` `langOfUser`; `pinn-time.js` `clockOfUser(...).wall().iso`;
`calendar-sync.js` `bytesToText`; `pinn-schema.js` `ensureCurrent`. Collections `profiles` (`requireAuth("profiles")`; fields `family`,
`member`, `role`), `families`, `calendars`, `calendar_events` (read).

## PocketBase notes

- The field `data` is a json field. `record.get("data")` returns **bytes** (`types.JSONRaw`), not text and not an object – read it with
  `record.getString("data")` (`dataOf()`); test stand-ins must return bytes from `get()` for json fields.
- Route handlers run in their own context: the path is read from `e.request.url.path`, not from a variable of the surrounding `forEach`.

## History
- 2.0.0–2.2.0 as `dienstplan` (pinn. 1.188.0–2.0.2): calendar page, rotation, sharing, writing into own calendars (2.0.x), bar, shortcut and year
  colours (2.1.0), default view (2.2.0).
- 2.0.0 as `shifts` (pinn. 2.0.3): new ID, collection `shift_plans` with `family`, `owner`, `data`, English routes, actions, keys, values and
  error codes; plans stored with German keys are converted. pinn. 2.0.3 installs it by itself, also with automatic updates off.
- 2.0.1 (pinn. 2.8.0): service `page.refresh` – pulling down to refresh loads the plans again. Older versions of pinn. never ask for it.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–3 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Dienstplan“ (`shifts`) anpassen (neue Add-on-Version, neuer Release `addon-shifts-<Version>`).
