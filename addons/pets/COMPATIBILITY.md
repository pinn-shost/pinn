# Pets add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.172 Pets was part of the core; from pinn. 1.173.0 it was the add-on `haustiere`. Since version 2.0.0 the add-on is called
`pets` (`addons/pets/`, release tag `addon-pets-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.4 or newer** (`minCore`). Its
manifest names the former ID (`"former": { "id": "haustiere" }`): pinn. replaces an installed `haustiere` by it on its own. It changes no
file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new add-on version,
`node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, texts, link, data, files with SHA-256 |
| `pb_hooks/pets.pb.js` | crons `pinnPets` (every 5 minutes) and `pinnPetFeeder` (every 10 minutes) – only while switched on |
| `pb_hooks/pinn-pets.js` | server module: care, birthday and pet-feeder reminders (state files `/pb_data/pinn_pets.json`, `/pb_data/pinn_pet_feeder.json`; those of 1.x, `pinn_haustiere.json` and `pinn_futter.json`, are taken over once) |
| `pb_public/js/pets.js` | the pets (list, profile, care, diary, roster, weight, feeder, sitter, poster), its popup and the registration with pinn. |
| `pb_public/css/pets.css` | own classes `pt-*` |
| `pb_public/i18n/pets.<code>.js` | texts in all 20 languages (keys `pet.*`, `shortcut.app.pet`, `shortcut.sheet.pet*`, …) |
| `VERSION` | version |

Reserved names: add-on id `pets` (former `haustiere`), tab `pets` of the family page, popup `#ptModal`, element ids `pt*`, globals `PT_*`, `pt*`,
`abPetHighlights`, shortcut `pets.pet` (former `haustier`), link `?pet=<pet id>` (former `?haustier=`), cron jobs `pinnPets`, `pinnPetFeeder`,
push tags `pets-<date>` and `feeder-<pet id>`. The banner keys `tiere` and `tier:<id>` stay as they are (stored with the chosen banner).

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.173.0)
- `pinnAddon.register({ id, ready, shortcuts, search, link, provides })` – no own page: it lives in the family page of pinn.
  - `shortcuts[0].legacyId = "haustier"` (so an order saved before 2.0.2 is kept) with `group: "home"`, `sheet()` / `sheetWire(root)` (quick window with today's feeding times)
- `provides`: `family.pane.pets()` (tab content), `pets.reset()`, `pets.wantsPolling()` (location of a tracker), `pets.quickCard()`,
  `pets.tileHtml(anySub)` / `pets.tileWire(body)` (family tile), `pets.outlookHighlights(monday, end)` (weekly preview),
  `pets.emergencyHtml()` (Health), `pets.open(id)`
- Banners: `bwBand(key, html, { classic })`, `bwKey('tier', id)`, `pnPetsBandHtml`, `pnPetBandHtml`, `pnClassicPetsHtml`, `pnClassicPetHtml`
  (`js/banner.js`, `js/bannerpicker.js`; the species as English values).
- Clicks: the add-on listens on `#famPane` (capture phase, `data-pt`).
- Core elements with `data-addon-only="pets"`: the tab button of the family page. Menu lock: `MLS_SUBS.family` entry `pets`.
- Manifest: `client.links: ["pet", "haustier"]`, `client.i18n: ["pets"]`, `data.areas: ["pets"]`.

### 2. Data of pinn.
- `pets`, `petLog` (declared in `js/state.js`, loaded/saved by pinn., data area `pets`), also while the add-on is off. The add-on
  changes them and calls `persistState()`. Shopping list and pantry of pinn. for food, Finance for costs, the location for trackers (since pinn. 1.175.0 the add-on
  "Location" `location`: `famDevice`, `famDevices`, `famIsLive`, `famPlace`, `famShowOnMap` only after `famLocationAllowed()` of pinn., which is false
  without it; `famStartPolling` / `famStopPolling` stay in pinn.).

- Stored values (vocabulary of pinn., `pinn-vocab.js` `petSpecies`, `petCare`, `petLogKind`, `petSex`): species `dog`, `cat`, `rabbit`, `guinea_pig`, `hamster`,
  `bird`, `fish`, `reptile`, `horse`, `other`; care `vaccination`, `deworming`, `parasites`, `vet`, `medication`, `teeth`, `claws`, `grooming`, `cleaning`, `other`;
  diary `walk`, `feed`, `med`, `note`, `care`; sex `m`, `f`. Schema step 14 of pinn. rewrote the German values of 1.x.

### 3. Globals (classic scripts, one global scope)
`abEsc`, `abShort`, `abT`, `abTx`, `addDaysToDateStr`, `apiFetch`, `armModalSnapshot`, `attemptCloseModal`, `birthdayInYear`, `bwBand`, `bwKey`, `childLockActive`, `childLockEditNotice`, `currentMember`, `currentUser`, `currentView`, `curSym`, `daysBetweenDateStrs`, `docFilterCategory`, `escapeHtml`, `famAgo`, `famAttr`, `famCallBtn`, `famCopy`, `famDetailId`, `famFmtDate`, `familyLists`, `famIn`, `famIsPet`, `famLocationAllowed`, `famPass`, `famPollWanted`, `famRow`, `famStartPolling`, `famStopPolling`, `famTa`, `famTab`, `famTel`, `famWUnit`, `finance`, `finQueueSave`, `finShowToast`, `fmtEur`, `fzCloseModal2`, `fzIn`, `fzMemberOptions`, `fzOpenModal2`, `fzSel`, `fzShowErr`, `fzVal`, `getShoppingList`, `isCurrentUserGuest`, `isKidPageEnabled`, `isMobile`, `isoDate`, `isViewAllowed`, `kzEmpty`, `kzSheetOpen`, `kzSheetRender`, `loadSmartHaEntities`, `loadSmartStatus`, `lsId`, `lsMyUserId`, `lsOpenList`, `memberAvatarInnerHTML`, `memberBorderColor`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `newRecordId`, `normalizeForGrouping`, `pantryItems`, `parseEuro`, `persistState`, `petLog`, `pets`, `pnClassicPetHtml`, `pnClassicPetsHtml`, `pnPetBandHtml`, `pnPetsBandHtml`, `readAvatarPhotoFile`, `renderFamily`, `renderFamilyTile`, `setView`, `SHOPPING_MEAL_LIST_ID`, `shoppingItems`, `shoppingMainShopId`, `smartHaEntities`, `smartStatus`, `sysLocale`, `wireModalOutsideClick`.
Pop-ups of pinn.: `fzOpenModal2`/`fzCloseModal2` and the form helpers `fzIn`, `fzSel`, `fzVal`, `fzShowErr`, `fzMemberOptions` (`js/formwindow.js` of pinn.).

### 4. Server
- `pinn-addons.js`: `isOn("pets")` – both crons are quiet while switched off.
- `pinn-push.js`, `pinn-pushtext.js` (`langOfUser`), `pinn-time.js`, `pinn-users.js` (family data), `calendar-sync.js` (reading files), `pinn-smarthome.js`
  (`haStateOf`: fill level; collection `smarthome_credentials`), `pinn-errorlog.js` (in the crons).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Haustiere“ anpassen (neue Add-on-Version, neuer Release `addon-pets-<Version>`).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – pet quick window (css/kurzbefehle.css), empty paws (css/banner.css), dark-mode rules. pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
- 2.0.0 (pinn. 2.0.4): new ID `pets` (was `haustiere`), English files, values, tab, link, crons, state files and text keys; reminders and the pet feeder
  work again (the server part of 1.x did not run on pinn. 2.0); the low-stock mark of the food and the example values of the forms are no longer German.
