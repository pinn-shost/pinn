# Board add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.171 the board was part of the core; since pinn. 1.172.0 it is the add-on `pinnwand` (`addons/pinnwand/`, release tag
`addon-pinnwand-<version>`, list `addons/katalog.json`). It needs **pinn. 1.172.0 or newer** (`minCore`, add-on interface version 2).
It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step
(new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, page, texts, server module, data, files with SHA-256 |
| `pb_hooks/pinnwand.pb.js` | start-up (collection `pinnwand_bilder`, also while switched off), cron `pinnPinnwand` every minute (only while switched on) |
| `pb_hooks/pinn-pinnwand.js` | server module: push messages after saving (`afterAreaSave`), bell entries (`bellAfterSave`), reminders, photo clean-up |
| `pb_public/js/pinnwandseite.js` | HTML of the page and the pop-ups (until 1.171 part of index.html) – loaded first |
| `pb_public/js/pinnwand.js` | the board (notes, lists, photos, polls, thank-you notes, countdowns, archive, moving) and the registration with pinn. |
| `pb_public/css/pinnwand.css` | own classes `pw-*` |
| `pb_public/i18n/pinnwand.<code>.js` | texts in all 20 languages (keys `board.*`, `bell.act.board*`, `bell.act.reply*`, `help.ch.pinnwand.*`, …) |
| `VERSION` | version |

Reserved names: add-on id `pinnwand`, view `pinnwand` (menu entry right after the overview), page container `#pinboardSection`, element ids
`pinboard*`, `pw*`, `navPinboardBadge`, collection `pinnwand_bilder`, cron job `pinnPinnwand`, state file `/pb_data/pinn_pinnwand.json`,
localStorage `pinn.pinnwand.gesehen.*`, IndexedDB `pinn-pinnwand`, cache `pinn-pinnwand-fotos`, link `?pinnwand=<note id>`, overview tile id
`pinnwand`, shortcut id `zettel`, bell types `pinnwand` and `pinnwand-antwort`, globals `PW_*`, `pw*`, `pwArr`, `renderPinboard`,
`openPinboardEditor`, `openPinboardDetail`, `normalizePinboard`, `renderBoardTile`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.172.0, version 2)
- `pinnAddon.register({ id, view, ready, sync, tiles, shortcuts, search, link, bell, help, provides })`
  - `tiles[0].legacyId = "pinnwand"`, `shortcuts[0].legacyId = "zettel"` with `group: "everyday"`, `sheet()` / `sheetWire(root)` (quick window)
  - `provides`: `board.compose(type, text, to[], { color })` (family tile of pinn.), `board.photoUrl(photo)` (year in review),
    `board.normalize(list)` (pinn. calls it when it loads the family data)
- `paCanShare()` / `paShare(ref, onDone)` – "Discuss in chat" (only with the add-on `chat`)
- Manifest: `client.view` (`section: pinboardSection`, `after: uebersicht`, guests and child lock allowed), `client.links: ["pinnwand"]`,
  `client.i18n: ["pinnwand"]`, `server.module: pinn-pinnwand.js`, `data.areas: ["pinnwand"]`
- Core elements with `data-addon-only="pinnwand"`: the board options under Settings → Notifications.

### 2. Data of pinn.
- The global `pinboard` (array of notes, declared in `js/zustand.js`) – loaded, merged and saved by pinn. (data area `pinnwand`, key
  `pinboard`), also while the add-on is off. The add-on changes it and calls `persistState()`.

### 3. Globals (classic scripts, one global scope)
`armModalSnapshot`, `attemptCloseModal`, `childLockActive`, `childLockEditNotice`, `compressImageDataUrl`, `currentMember`, `currentUser`,
`currentView`, `ensureFinDocToken`, `escapeHtml`, `familyProfiles`, `familyRecordId`, `finShowToast`, `isCurrentUserAdmin`, `isMobile`,
`isViewAllowed`, `isoDate`, `memberAvatarInnerHTML`, `memberBorderColor`, `memberById`, `memberLabel`, `members`, `pb`, `persistState`,
`refreshOverviewTiles`, `setView`, `sysLocale`, `wireModalOutsideClick`, `tk`, `PINN_I18N`, `escapeHtml`, the bell helpers it gets as
`h` (`nm`, `n`, `first`, `listNames`, `q`, `k`). Popups use `fixed inset-0` (keyboard handling of `tastatur.js`), dark mode `html.dark`.
The child lock selectors of pinn. (`CHILD_LOCK_EDIT_SELECTOR` in `js/dashboard.js`) still name the buttons of the board.

### 4. Server
- `pinn-erweiterungen.js`: `isOn("pinnwand")`; pinn. calls `afterAreaSave` / `bellAfterSave` of the module only while switched on.
- `pinn-schema.js` `ensureCurrent()`, `pinn-push.js` (sending, personal switches `pwAlle`, `pwMich`, `pwAntworten`, `pwErinnerung`),
  `pinn-zeit.js`, `pinn-benutzer.js`, `calendar-sync.js` (`bytesToText`). The texts of the push messages in other languages come from
  `pinn-pushtext.js` (tags `pinnwand-*`).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Pinnwand-Add-on anpassen (neue Add-on-Version, neuer Release `addon-pinnwand-<Version>`).

## History
- until pinn. 1.171: part of the core.
- 1.0.0 (pinn. 1.172.0): own add-on; HTML of the page in `pinnwandseite.js`, texts in 20 languages of its own, registration with pinn.
