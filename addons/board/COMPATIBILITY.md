# Board add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.171 the board was part of the core; from pinn. 1.172.0 it was the add-on `pinnwand`. Since version 2.0.0 the add-on is called
`board` (`addons/board/`, release tag `addon-board-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.4 or newer** (`minCore`).
Its manifest names the former ID and collection (`"former": { "id": "pinnwand", "collections": [["pinnwand_bilder", "board_images",
{ "bild": "image", "erstellt_von": "created_by", "familie": "family" }]] }`): pinn. 2.0.4 replaces an installed `pinnwand` by it on its own
and renames the collection (rules included) with all photos. It changes no file of pinn. If a pinn. change touches one of the points below,
the add-on must be adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, `former`, names and texts in 20 languages, page `board` (section `pinboardSection`, after `overview`), collection, data area `pinboard`, files with SHA-256 |
| `pb_public/js/boardpage.js` | page and pop-ups (HTML templates, mounted into `#pinboardSection`) |
| `pb_public/js/board.js` | notes, lists, photos, polls, thank-yous, countdowns, archive, arranging, overview tile, shortcut, search, bell, links, registration |
| `pb_public/css/board.css` | styles `pw-*` |
| `pb_public/i18n/board.<code>.js` | texts in all 20 languages (keys `board.*`, `help.ch.board.*`, `shortcut.app.note`) |
| `pb_hooks/board.pb.js` | set-up of `board_images` (`onBootstrap`, also while switched off), schedule `pinnBoard` (every minute) |
| `pb_hooks/pinn-board.js` | push messages (new notes, replies, reactions, votes, reminders), daily clean-up of photos without a note, bell entries |
| `VERSION` | version |

Reserved names: add-on id `board` (former `pinnwand`), view `board`, collection `board_images`, schedule `pinnBoard`, state file
`pb_data/pinn_board.json` (until 2.0.0 `pinn_pinnwand.json` – taken over once), store key `pinnBoardState`, globals `PW_*`, `pw*`,
`renderPinboard`, `openPinboardEditor`, `openPinboardDetail`, `normalizePinboard`, link `?board=<note>` (the former `?pinnwand=` still opens),
push tags `board-…`, `board-reply-`, `board-reaction-`, `board-vote-`, `board-reminder-` (until 2.0.0 `pinnwand-…`), bell kinds `pinnwand` and
`pinnwand-antwort` and the bell key `pinnwand:<note>` (kept – they are stored in the notices), device storage `pinn-pinnwand` (IndexedDB of
photos waiting for the upload) and `pinn-pinnwand-fotos` (cache, kept), `localStorage` `pinn.board.seen.<profile>` (until 2.0.0
`pinn.pinnwand.gesehen.` – moved once). Note colours `yellow`, `pink`, `mint`, `sky`, `lavender`, `peach`, `white`; notes of version 1.x keep
`gelb`, `rosa`, `himmel` … and are shown the same (`PW_COLOR_FORMER`).

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.4)
- `pinnAddon.register({ id: 'board', view, ready, sync, tiles, shortcuts, search, bell, help, link, provides })`; tile `board` (legacy id
  `pinnwand`), shortcut `note` (legacy id `zettel`).
- Services for pinn. and other add-ons: `board.compose(type, text, to, opts)` (family tile – `opts.color` also takes a former colour),
  `board.photoUrl(photo)` (add-on "review"), `board.normalize(list)` (js/persist.js).
- Bell: entries `pinnwand` / `pinnwand-antwort` read `count`, `entries`, `target`, `title` of the notice (pinn. 2.0.4 finds the entries of
  add-ons by `kind` – until 2.0.3 they stayed hidden).
- Server: `server.module` = `pinn-board.js` – pinn. calls `afterAreaSave(area, familyId, data, actor)` (area `pinboard`, `pinnwand` until
  2.0.2) and `bellAfterSave(oldData, newData, ctx)` (pinn-notices.js).

### 2. Globals (classic scripts, one global scope)
`armModalSnapshot`, `attemptCloseModal`, `childLockActive`, `childLockEditNotice`, `compressImageDataUrl`, `currentMember`, `currentUser`,
`currentView`, `ensureFinDocToken`, `escapeHtml`, `familyProfiles`, `finShowToast`, `isCurrentUserAdmin`, `isMobile`, `isoDate`,
`isViewAllowed`, `memberAvatarInnerHTML`, `memberBorderColor`, `memberById`, `memberLabel`, `members`, `paCanShare`, `paShare`, `pb`,
`persistState`, `pinboard` (the notes belong to pinn., js/state.js), `refreshOverviewTiles`, `setView`, `sysLocale`, `wireModalOutsideClick`.

### 3. Server of pinn.
`pinn-addons.js` (`isOn`, `adoptFormerData`), `pinn-users.js` (`loadFamilyDataFor`), `pinn-push.js` (`engineSupportsPush`,
`subscribedPeople` with the settings `boardAll`, `boardMe`, `boardReplies`, `boardReminder`, `notifyUser({ title, text, url, tag, urgency })`),
`pinn-pushtext.js` (`text`, `names` – English texts `push.board.*`, translated per receiver by the rules of the tags `board-…`), `pinn-time.js`
(`wallOf`, `clockOfFamily`, `berlinClock`), `calendar-sync.js` (`bytesToText`), `pinn-schema.js` (`ensureCurrent`). Collection `families`
(relation), rules on `@request.auth.family`.

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. moved into the add-on.
- 2.0.0 (pinn. 2.0.4): new ID `board` (was `pinnwand`), collection `board_images` with `image`, `created_by`, `family`, English push texts and
  tags, link `?board=`, English colours, filters and file names; pinn. 2.0.4 installs it by itself, also with automatic updates off.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–3 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Pinnwand“ (`board`) anpassen (neue Add-on-Version, neuer Release `addon-board-<Version>`).
