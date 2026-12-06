# Pets add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.172 Pets was part of the core (`js/familie.js`, `pb_hooks/haustiere.pb.js`, `pb_hooks/pinn-haustiere.js`); since pinn. 1.173.0
it is the add-on `haustiere` (`addons/haustiere/`, release tag `addon-haustiere-<version>`, list `addons/katalog.json`). It needs
**pinn. 1.173.0 or newer** (`minCore`). It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be
adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, texts, link, data, files with SHA-256 |
| `pb_hooks/haustiere.pb.js` | crons `pinnHaustiere` (every 5 minutes) and `pinnFutterautomat` (every 10 minutes) – only while switched on |
| `pb_hooks/pinn-haustiere.js` | server module: care, birthday and pet-feeder reminders (state file `/pb_data/pinn_haustiere.json`) |
| `pb_public/js/haustiere.js` | the pets (list, profile, care, diary, roster, weight, feeder, sitter, poster), its popup and the registration with pinn. |
| `pb_public/css/haustiere.css` | own classes `pt-*` (the dark-mode rules stay in `css/dunkelfarbe.css` of pinn.) |
| `pb_public/i18n/haustiere.<code>.js` | texts in all 20 languages (keys `pet.*`, `shortcut.app.haustier`, `shortcut.sheet.pet*`, …) |
| `VERSION` | version |

Reserved names: add-on id `haustiere`, tab `tiere` of the family page, popup `#ptModal`, element ids `pt*`, globals `PT_*`, `pt*`,
`abPetHighlights`, shortcut id `haustier`, link `?haustier=<pet id>`, cron jobs `pinnHaustiere`, `pinnFutterautomat`, push tags of the pets.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.173.0)
- `pinnAddon.register({ id, ready, shortcuts, search, link, provides })` – no own page: it lives in the family page of pinn.
  - `shortcuts[0].legacyId = "haustier"` with `group: "home"`, `sheet()` / `sheetWire(root)` (quick window with today's feeding times)
- `provides`: `family.pane.tiere()` (tab content), `pets.reset()`, `pets.wantsPolling()` (location of a tracker), `pets.quickCard()`,
  `pets.tileHtml(anySub)` / `pets.tileWire(body)` (family tile), `pets.outlookHighlights(monday, end)` (weekly preview),
  `pets.emergencyHtml()` (Health), `pets.open(id)`
- Banners: `bwBand(key, html, { classic })`, `bwKey('tier', id)`, `pnPetsBandHtml`, `pnPetBandHtml`, `pnClassicPetsHtml`, `pnClassicPetHtml`
  (`js/banner.js`, `js/bannerwahl.js` – own banners since 1.173.0).
- Clicks: the add-on listens on `#famPane` (capture phase, `data-pt`).
- Core elements with `data-addon-only="haustiere"`: the tab button of the family page. Menu lock: `MLS_SUBS.familie` entry `tiere`.
- Manifest: `client.links: ["haustier"]`, `client.i18n: ["haustiere"]`, `data.areas: ["haustiere"]`.

### 2. Data of pinn.
- `pets`, `petLog` (declared in `js/zustand.js`, loaded/saved by pinn., data area `haustiere`), also while the add-on is off. The add-on
  changes them and calls `persistState()`. Shopping list and pantry of pinn. for food, Finance for costs, the location for trackers (since pinn. 1.175.0 the add-on
  "Location" `ortung`: `famDevice`, `famDevices`, `famIsLive`, `famPlace`, `famShowOnMap` only after `famOrtungAllowed()` of pinn., which is false
  without it; `famStartPolling` / `famStopPolling` stay in pinn.).

### 3. Globals (classic scripts, one global scope)
`SHOPPING_MEAL_LIST_ID`, `abEsc`, `abShort`, `abT`, `abTx`, `addDaysToDateStr`, `apiFetch`, `armModalSnapshot`, `attemptCloseModal`, `birthdayInYear`, `bwBand`, `bwKey`, `childLockActive`, `childLockEditNotice`, `curSym`, `currentMember`, `currentUser`, `currentView`, `daysBetweenDateStrs`, `docFilterCategory`, `escapeHtml`, `famAgo`, `famAttr`, `famCallBtn`, `famCopy`, `famDetailId`, `famDevice`, `famDevices`, `famFmtDate`, `famIn`, `famIsLive`, `famIsPet`, `famOrtungAllowed`, `famPass`, `famPlace`, `famPollWanted`, `famRow`, `famShowOnMap`, `famStartPolling`, `famStopPolling`, `famTa`, `famTab`, `famTel`, `famWUnit`, `familyLists`, `finQueueSave`, `finShowToast`, `finance`, `fmtEur`, `fzCloseModal2`, `fzIn`, `fzMemberOptions`, `fzOpenModal2`, `fzSel`, `fzShowErr`, `fzVal`, `getShoppingList`, `isCurrentUserGuest`, `isKidPageEnabled`, `isMobile`, `isViewAllowed`, `isoDate`, `kzEmpty`, `kzSheetOpen`, `kzSheetRender`, `loadSmartHaEntities`, `loadSmartStatus`, `lsId`, `lsMyUserId`, `lsOpenList`, `memberAvatarInnerHTML`, `memberBorderColor`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `newRecordId`, `normalizeForGrouping`, `pantryItems`, `parseEuro`, `persistState`, `petLog`, `pets`, `pnClassicPetHtml`, `pnClassicPetsHtml`, `pnPetBandHtml`, `pnPetsBandHtml`, `readAvatarPhotoFile`, `renderFamily`, `renderFamilyTile`, `setView`, `shoppingItems`, `shoppingStammladenId`, `smartHaEntities`, `smartStatus`, `sysLocale`, `wireModalOutsideClick`.
Pop-ups of pinn.: `fzOpenModal2`/`fzCloseModal2` and the form helpers `fzIn`, `fzSel`, `fzVal`, `fzShowErr`, `fzMemberOptions` (`js/formfenster.js` of pinn. since 1.174.0, until 1.173 `js/fahrzeuge.js`).

### 4. Server
- `pinn-erweiterungen.js`: `isOn("haustiere")` – both crons are quiet while switched off.
- `pinn-push.js`, `pinn-zeit.js`, `pinn-benutzer.js`, `pinn-design.js`, `calendar-sync.js` (family data), `pinn-smarthome.js` (fill level), `pinn-protokoll.js` (in the crons).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Haustiere“ anpassen (neue Add-on-Version, neuer Release `addon-haustiere-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – pet quick window (css/kurzbefehle.css), empty paws (css/banner.css), dark-mode rules. pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
