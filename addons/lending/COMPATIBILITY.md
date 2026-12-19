# Lending add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.163.0 to 1.175 Lending was part of the core; from pinn. 1.176.0 it was the add-on `ausleihe`. Since version 2.0.0 the add-on
is called `lending` (`addons/lending/`, release tag `addon-lending-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.2 or
newer** (`minCore`). Its manifest names the former ID (`"former": { "id": "ausleihe" }`): pinn. 2.0.2 replaces an installed `ausleihe` by
it on its own. It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step
(new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, `former`, names and texts in 20 languages, link, data, files with SHA-256 |
| `pb_hooks/lending.pb.js` | cron `pinnLending` (every 10 minutes) – only while switched on |
| `pb_hooks/pinn-lending.js` | server module: reminders of the lending list (state file `/pb_data/pinn_lending.json`, until 2.0.0 `pinn_ausleihe.json` – taken over once) |
| `pb_public/js/lending.js` | the tab "Lending" (list, editor popup `#loanModal`, "got it back"), search and the registration with pinn. |
| `pb_public/i18n/lending.<code>.js` | texts in all 20 languages (keys `loan.*`) |
| `VERSION` | version |

Reserved names: add-on id `lending` (former `ausleihe`), list tab `loans` (former `leihe`), popup `#loanModal`, element ids `loan*`, globals
`LOAN_*`, `loan*`, link `?loan=` (former `?leihe=`), cron job `pinnLending`, push tags `loan-…` (former `ausleihe-…`).

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.2, interface version 13)
- `pinnAddon.register({ id, ready, sync, search, link, provides })` – no own page: it lives in the Lists page of pinn.
- `provides["lists.tabs"]()` → `[{ id: "loans", icon, label(), intro(), newLabel(), count(), render(el), create() }]` – asked by
  `js/lists.js` of pinn. with `pinnAddon.callAll` (`lsTypes`, `renderListsTabs`, `lsRenderOverview`, button "+ New"). `render(el)` draws into
  `#listsExtra`.
- "Continue where you left off" keeps the tab `loans` (`js/resume.js` remembers it until the add-on registered, `lsAddonTabsChanged`; a
  remembered `leihe` becomes `loans`).
- Manifest: `client.links: ["loan", "leihe"]`, `client.i18n: ["lending"]`, `data.areas: ["loans"]`.

### 2. Data of pinn.
- `loans` (declared in `js/state.js`, loaded/saved by pinn., data area `loans`), also while the add-on is off. The add-on changes it and
  calls `persistState()`.

### 3. Globals (classic scripts, one global scope)
`armModalSnapshot`, `attemptCloseModal`, `currentMember`, `currentUser`, `currentView`, `escapeHtml`, `finShowToast`, `gsNorm`,
`isCurrentUserGuest`, `isViewAllowed`, `listsSetTab`, `listsTab`, `loans`, `memberById`, `memberLabel`, `members`, `newRecordId`,
`persistState`, `renderListsTabs`, `renderShoppingList`, `setView`, `sysLocale`, `wireModalOutsideClick`; page ID `lists`.

### 4. Server
- `pinn-addons.js`: `isOn("lending")` – the cron is quiet while switched off.
- `pinn-push.js` (`notifyUser`, `readSettings` → `summaryTime`), `pinn-time.js`, `pinn-users.js`, `calendar-sync.js` (family data),
  `pinn-errorlog.js` (in the cron); collection `profiles` (fields `family`, `member`, `role`; roles `guest`, `main_admin`).
- Push texts are built in English with `text()` of `pinn-pushtext.js` (keys `push.loan.*` of pinn.) and translated per recipient
  (tag `loan-…`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Ausleihe“ anpassen (neue Add-on-Version, neuer Release `addon-lending-<Version>`).
