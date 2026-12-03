# Lending add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.163.0 to 1.175 Lending was part of the core (`js/ausleihe.js`, `pb_hooks/ausleihe.pb.js`, `pb_hooks/pinn-ausleihe.js`); since
pinn. 1.176.0 it is the add-on `ausleihe` (`addons/ausleihe/`, release tag `addon-ausleihe-<version>`, list `addons/katalog.json`). It needs
**pinn. 1.176.0 or newer** (`minCore`). It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be
adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, texts, link, data, files with SHA-256 |
| `pb_hooks/ausleihe.pb.js` | cron `pinnAusleihe` (every 10 minutes) – only while switched on |
| `pb_hooks/pinn-ausleihe.js` | server module: reminders of the lending list (state file `/pb_data/pinn_ausleihe.json`) |
| `pb_public/js/ausleihe.js` | the tab "Lending" (list, editor popup `#loanModal`, "got it back"), search and the registration with pinn. |
| `pb_public/i18n/ausleihe.<code>.js` | texts in all 20 languages (keys `loan.*`) |
| `VERSION` | version |

Reserved names: add-on id `ausleihe`, list tab `leihe`, popup `#loanModal`, element ids `loan*`, globals `LOAN_*`, `loan*`, link
`?leihe=`, cron job `pinnAusleihe`, push tags `ausleihe-…`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.176.0, interface version 5)
- `pinnAddon.register({ id, ready, sync, search, link, provides })` – no own page: it lives in the Lists page of pinn.
- `provides["lists.tabs"]()` → `[{ id: "leihe", icon, label(), intro(), newLabel(), count(), render(el), create() }]` – asked by `js/listen.js`
  of pinn. with `pinnAddon.callAll` (`lsTypes`, `renderListsTabs`, `lsRenderOverview`, button "+ New"). `render(el)` draws into `#listsExtra`.
- "Continue where you left off" keeps the tab `leihe` (`js/fortsetzen.js` remembers it until the add-on registered, `lsAddonTabsChanged`).
- Manifest: `client.links: ["leihe"]`, `client.i18n: ["ausleihe"]`, `data.areas: ["ausleihe"]`.

### 2. Data of pinn.
- `loans` (declared in `js/zustand.js`, loaded/saved by pinn., data area `ausleihe`), also while the add-on is off. The add-on changes it
  and calls `persistState()`.

### 3. Globals (classic scripts, one global scope)
`armModalSnapshot`, `attemptCloseModal`, `currentMember`, `currentUser`, `currentView`, `escapeHtml`, `finShowToast`, `gsNorm`, `isCurrentUserGuest`, `isViewAllowed`, `listsSetTab`, `listsTab`, `loans`, `memberById`, `memberLabel`, `members`, `newRecordId`, `persistState`, `renderListsTabs`, `renderShoppingList`, `setView`, `sysLocale`, `wireModalOutsideClick`.

### 4. Server
- `pinn-erweiterungen.js`: `isOn("ausleihe")` – the cron is quiet while switched off.
- `pinn-push.js`, `pinn-zeit.js`, `pinn-benutzer.js`, `calendar-sync.js` (family data), `pinn-protokoll.js` (in the cron).
- Push texts are built in German and translated per recipient by `pinn-pushtext.js` of pinn. (tag `ausleihe-…`, keys `push.loan.*` stay
  in the texts of pinn.).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Ausleihe“ anpassen (neue Add-on-Version, neuer Release `addon-ausleihe-<Version>`).
