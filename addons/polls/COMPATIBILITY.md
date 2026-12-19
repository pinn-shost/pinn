# Date polls add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.163.0 to 1.175 the date polls were part of the core; from pinn. 1.176.0 they were the add-on `abstimmung`. Since version
2.0.0 the add-on is called `polls` (`addons/polls/`, release tag `addon-polls-<version>`, list `addons/catalog.json`) and needs
**pinn. 2.0.2 or newer** (`minCore`). Its manifest names the former ID (`"former": { "id": "abstimmung" }`): pinn. 2.0.2 replaces an
installed `abstimmung` by it on its own. It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be
adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, `former`, names and texts in 20 languages, link, data, files with SHA-256 |
| `pb_hooks/polls.pb.js` | route `POST /api/pinn/polls/push` (signed in, no guests; the former address `/api/pinn/abstimmung/push` still works) – answers `{ success: false, off: true }` while switched off |
| `pb_hooks/pinn-polls.js` | server module: push messages of a poll, each sent once (state file `/pb_data/pinn_polls.json`, until 2.0.0 `pinn_abstimmung.json` – taken over once) |
| `pb_public/js/polls.js` | list and editor of the polls inside the event window of pinn., voting, search and the registration with pinn. |
| `pb_public/i18n/polls.<code>.js` | texts in all 20 languages (keys `poll.*` – `poll.title` stays in pinn., the calendar button uses it) |
| `VERSION` | version |

Reserved names: add-on id `polls` (former `abstimmung`), element ids `poll*` (inside `#addEventPollPane`), globals `POLL_*`, `poll*`, link
`?poll=` (former `?abstimmung=`), route `/api/pinn/polls/push`, push tags `poll-…` (former `abstimmung-…`).

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.2, interface version 13)
- `pinnAddon.register({ id, ready, sync, search, link, provides })` – no own page: it lives in the calendar of pinn.
- `provides["calendar.rendered"]()` – asked by `renderCalendar` (`js/calendarview.js`) with `pinnAddon.callAll` after every redraw of the
  calendar; the add-on updates the number on its button.
- `provides["calendar.pollPane"](pane)` – asked by `evSegSet('poll')` (`js/events.js`) whenever the switch of the event window shows
  "Date poll"; the add-on draws the list or the editor into `pane` (`#addEventPollPane`).
- Core elements with `data-addon-only="polls"`: the switch `#addEventSeg` with the number `#addEventSegBadge` and the pane
  `#addEventPollPane` (`src/parts/popups/event.html`), the number `#calAddBadge` on "+" (`src/parts/pages/calendar.html`).
- `evSegSet('event' | 'poll')`, `openAddEventModal()`, `closeAddEventModal()` of pinn. – open the window on the poll side, back to the form.
- Manifest: `client.links: ["poll", "abstimmung"]`, `client.i18n: ["polls"]`, `data.areas: ["polls"]`.

### 2. Data of pinn.
- `eventPolls` (declared in `js/state.js`, loaded/saved by pinn., data area `polls`), also while the add-on is off. The add-on changes it and
  calls `persistState()`.
- "Put into the calendar": `openAddEventModal()` and `fillEventForm({ … })` of pinn. (event form).

### 3. Globals (classic scripts, one global scope)
`apiFetch`, `armModalSnapshot`, `closeAddEventModal`, `currentMember`, `currentView`, `evSegSet`, `currentUser`, `escapeHtml`, `eventPolls`,
`familyProfiles`, `fillEventForm`, `gsNorm`, `isCurrentUserAdmin`, `isCurrentUserGuest`, `isViewAllowed`, `memberById`, `memberLabel`,
`members`, `newRecordId`, `openAddEventModal`, `persistState`, `setView`, `sysLocale`; page IDs `calendar`, `overview`.

### 4. Server
- `pinn-addons.js`: `isOn("polls")` – the route sends nothing while switched off.
- `pinn-users.js` (`isGuest`, `familyOf`, `loadFamilyDataFor`), `pinn-push.js` (`notifyUser`), `calendar-sync.js`; collection `profiles`
  (fields `family`, `member`, `role`; roles `admin`, `guest`, `main_admin`).
- Push texts are built in English with `text()` of `pinn-pushtext.js` (keys `push.poll.*`, `push.date.full`, `push.time`,
  `push.word.*` of pinn.) and translated per recipient (tag `poll-…`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Terminabstimmung“ anpassen (neue Add-on-Version, neuer Release `addon-polls-<Version>`).
