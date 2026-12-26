# Contacts add-on – what it needs from pinn. (compatibility ledger)

New in version 1.0.0 (`addons/contacts/`, release tag `addon-contacts-<version>`, list `addons/catalog.json`), needs **pinn. 2.4.1 or newer**
(`minCore`, interface version 16). It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in
the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, page (guests `"ask"`), data, files with SHA-256 |
| `pb_hooks/contacts.pb.js` | routes `/api/pinn/contacts…`, cron `pinnContacts` (once a night, only while switched on) |
| `pb_hooks/pinn-contacts.js` | server module: address book, merging, sources, doubles, birthdays, guests |
| `pb_hooks/pinn-contacts-sources.js` | reading and writing accounts: CardDAV (iCloud, own server) and the Google People API |
| `pb_hooks/pinn-contacts-sync.js` | everything written into accounts: copies in the own account, an account as the address book |
| `pb_hooks/pinn-contacts-vcard.js` | reading and writing vCards |
| `pb_public/js/contacts.js` | data, page, tile, search, gift ideas, registration with pinn. |
| `pb_public/js/contactscode.js` | QR code for calling |
| `pb_public/js/contactsform.js` | form, possible doubles |
| `pb_public/js/contactssetup.js` | card in the settings, choosing contacts |
| `pb_public/js/contactssync.js` | writing into accounts, contradictions |
| `pb_public/js/contactslinks.js` | emergency numbers, suggestions while typing, "entered as", place of an appointment |
| `pb_public/css/contacts.css` | own classes `ct-*` |
| `pb_public/i18n/contacts.<code>.js` | texts in all 20 languages (keys `contacts.*`) |
| `VERSION` | version |

Reserved names: add-on id and page `contacts`, section `contactsSection`, globals `CTC_*`, `ctc*`, element ids `ct*`, tile `favourites`, settings
card `main`, link `?contact=<id>` (`1` = only open the page), collections `contacts`, `contact_sources`, `contact_feeds`, `contact_settings`, cron
`pinnContacts`, browser storage `pinn.contacts.*`, IndexedDB `pinn-contacts`.

## What the add-on uses from pinn.

### 1. Add-on interface
- `pinnAddon.register({ id, view, ready, sync, tiles, settings, search, link, help, exportLabels, provides })`, `pinnAddon.api`,
  `pinnAddon.section`, `pinnAddon.openSettings`, `pinnAddon.isOn`.
- `provides`: `guests.released`, `contacts.name(id)`, `contacts.googleReturn({ ok, text })`, `event.links(event)` (new in interface 16),
  `sos.below`, `sos.belowWire`, `back.depth`, `back.step`.
- Input fields with `data-contact`, `data-contact-tel`, `data-contact-address`, `data-contact-urgent` (family.js, src/parts/popups/event.html).
- Fields of other add-ons, found by their id (`CTC_FIELDS` in contactslinks.js): `pollPlaceInput` (polls), `hpApWho` (health), `ptF_vet`,
  `ptF_vetPhone`, `ptF_vetAddress`, `ptF_eVet`, `ptF_eVetPhone` (pets), `slDName`, `slDPhone`, `slDAddr` (baby). Without them only the suggestions
  there are missing. `pets.open` (pets) opens a pet.
- Server module: `birthdays(familyId)` (asked by `pinn-birthdays.js`).

### 2. Data of pinn.
- `familyLists` (type `gift`): `contactId` on a list or a gift links it to a contact. Read only through `lsVisible` / `lsView`, so a gift stays
  hidden from the person who gets it. pinn. keeps the link while the add-on is off.
- `emergencyPasses` (doctor, vet, emergency contacts), pets and doctors of the baby: only read to show where a contact is entered; changed only by
  the button "Use …".

### 3. Globals (classic scripts, one global scope)
`apiFetch`, `applyRoleRestrictions`, `birthdayInYear`, `childLockActive`, `currentUser`, `currentView`, `emergencyPasses`, `escapeHtml`, `familyLists`, `famIsPet`, `famOpenPass`, `famPass`, `finShowToast`, `fzCloseModal`, `fzCloseModal2`, `fzOpenModal`, `fzOpenModal2`, `gsNorm`, `gsWords`, `isAndroidDevice`, `isAppleMobile`, `isCurrentUserGuest`, `isMobile`, `isViewAllowed`, `loadBirthdays`, `LS_GIFT_STATUS`, `lsCommit`, `lsId`, `lsMoney`, `lsMyMemberId`, `lsMyUserId`, `lsOpenList`, `lsPrice`, `lsUpdateItem`, `lsUpdateList`, `lsView`, `lsVisible`, `memberById`, `memberLabelRaw`, `members`, `mlsSubLocked`, `nbRefresh`, `newRecordId`, `openSettingsCard`, `OVERVIEW_BDAY_DAY_OPTIONS`, `overviewBdayDays`, `overviewBdayHidden`, `overviewBdayOnlyUpcoming`, `paCall`, `paCardAsk`, `paHas`, `persistState`, `PINN_CAL_SRC_ICON`, `pinnCalServerText`, `postJson`, `refreshOverviewTiles`, `saveOverviewPrefs`, `setView`, `sysLocale`.

### 4. Server
- `pinn-calendar-accounts.js`: `credentials(userId, kind)`, `googleToken(userId, forceNew)`, `isConnected`, `status` – the accounts of the calendar.
- `pinn-caldav.js`: `available`, `allowed`, `parseUrl`, `send`, `resolve`, `base64`, `decodeXml`, `xml`, `isMulti` (CardDAV speaks the same way).
- `pinn-google.js`: `isScopeMissing`, `isApiDisabled`, the personal sign-in with `{ contacts: true | "write" }` (`pinn-calendars.js`).
- `pinn-birthdays.js`: `familyPart` (the last list of the former family account, offered for taking over).
- `pinn-addonapi.js` (`forAddon("contacts")`), `pinn-addons.js` (`isOn`), `pinn-schema.js` (`ensureCurrent`), `pinn-areas.js` (`readMany`),
  `pinn-residence.js` (`get`) and `pinn-design.js` (`readDesign`) for the dialling code of the country, `pinn-messages.js` (`msg`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Kontakte“ anpassen (neue Add-on-Version, neuer Release `addon-contacts-<Version>`).

## History
- 1.0.0 (pinn. 2.4.0): first version.
- 1.1.0 (pinn. 2.4.1): birthdays from contacts only come through this add-on; options of the birthday tile in its settings.
