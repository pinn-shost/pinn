# Date polls add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.163.0 to 1.175 the date polls were part of the core (`js/terminabstimmung.js`, `pb_hooks/abstimmung.pb.js`,
`pb_hooks/pinn-abstimmung.js`); since pinn. 1.176.0 they are the add-on `abstimmung` (`addons/abstimmung/`, release tag
`addon-abstimmung-<version>`, list `addons/katalog.json`). Version 1.0.1 needs **pinn. 1.185.1 or newer** (`minCore`; 1.0.0: pinn. 1.176.0); pinn.
1.185.1 asks for at least 1.0.1 (`CARVED[].minVersion`) and fetches it by itself. It changes no file of pinn. If a
pinn. change touches one of the points below, the add-on must be adapted in the same step (new add-on version,
`node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, texts, link, data, files with SHA-256 |
| `pb_hooks/abstimmung.pb.js` | route `POST /api/pinn/abstimmung/push` (signed in, no guests) – answers `{ success: false, aus: true }` while switched off |
| `pb_hooks/pinn-abstimmung.js` | server module: push messages of a poll, each sent once (state file `/pb_data/pinn_abstimmung.json`) |
| `pb_public/js/terminabstimmung.js` | list and editor of the polls inside the event window of pinn. (since 1.0.1; popups `#pollModal`/`#pollEditModal` until 1.0.0), voting, search and the registration with pinn. |
| `pb_public/i18n/abstimmung.<code>.js` | texts in all 20 languages (keys `poll.*` – `poll.title` stays in pinn., the calendar button uses it) |
| `VERSION` | version |

Reserved names: add-on id `abstimmung`, element ids `poll*` (inside `#addEventPollPane`), globals `POLL_*`, `poll*`, link
`?abstimmung=`, route `/api/pinn/abstimmung/push`, push tags `abstimmung-…`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.176.0, interface version 5)
- `pinnAddon.register({ id, ready, sync, search, link, provides })` – no own page: it lives in the calendar of pinn.
- `provides["calendar.rendered"]()` – asked by `renderCalendar` (`js/kalenderansicht.js` of pinn.) with `pinnAddon.callAll` after every redraw
  of the calendar; the add-on updates the number on its button.
- `provides["calendar.pollPane"](pane)` (since pinn. 1.185.1) – asked by `evSegSet('poll')` (`js/termine.js` of pinn.) whenever the switch
  of the event window shows "Date poll"; the add-on draws the list or the editor into `pane` (`#addEventPollPane`).
- Core elements with `data-addon-only="abstimmung"` (since pinn. 1.185.1): the switch `#addEventSeg` with the number `#addEventSegBadge` and the
  pane `#addEventPollPane` (`src/teile/popups/termin.html`), the number `#calAddBadge` on "+" (`src/teile/seiten/kalender.html`). Until pinn.
  1.185.0: the button `#pollOpenBtn` with `#pollOpenBadge`.
- `evSegSet('event' | 'poll')`, `openAddEventModal()`, `closeAddEventModal()` of pinn. – open the window on the poll side, back to the form.
- Manifest: `client.links: ["abstimmung"]`, `client.i18n: ["abstimmung"]`, `data.areas: ["abstimmung"]`.

### 2. Data of pinn.
- `eventPolls` (declared in `js/zustand.js`, loaded/saved by pinn., data area `abstimmung`), also while the add-on is off. The add-on changes
  it and calls `persistState()`.
- "Put into the calendar": `openAddEventModal()` and `fillEventForm({ … })` of pinn. (event form).

### 3. Globals (classic scripts, one global scope)
`apiFetch`, `armModalSnapshot`, `closeAddEventModal`, `currentMember`, `currentView`, `evSegSet`, `currentUser`, `escapeHtml`, `eventPolls`, `familyProfiles`, `fillEventForm`, `gsNorm`, `isCurrentUserAdmin`, `isCurrentUserGuest`, `isViewAllowed`, `memberById`, `memberLabel`, `members`, `newRecordId`, `openAddEventModal`, `persistState`, `setView`, `sysLocale`.

### 4. Server
- `pinn-erweiterungen.js`: `isOn("abstimmung")` – the route sends nothing while switched off.
- `pinn-push.js`, `pinn-benutzer.js`, `calendar-sync.js` (family data).
- Push texts are built in German and translated per recipient by `pinn-pushtext.js` of pinn. (tag `abstimmung-…`, keys `push.poll.*` stay
  in the texts of pinn.).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Terminabstimmung“ anpassen (neue Add-on-Version, neuer Release `addon-abstimmung-<Version>`).
