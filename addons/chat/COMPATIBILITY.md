# Chat add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.171 the chat was part of the core; since pinn. 1.172.0 it is the add-on `chat` (`addons/chat/`, release tag
`addon-chat-<version>`). It needs **pinn. 1.172.0 or newer** (add-on interface version 2). It changes no file of pinn. If a pinn. change
touches one of the points below, the add-on must be adapted in the same step (new add-on version, `check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest (names/texts in 20 languages, page, texts, server module, data prefix `chat_`, files with SHA-256) |
| `pb_hooks/chat.pb.js` | routes `/api/pinn/chat/*`, start-up (collections, also while switched off), cron `pinnChatCleanup` 03:23 (only while on) |
| `pb_hooks/pinn-chat.js` | server module (keys, messages, files, groups, push, clean-up, `unreadCountsForFamily` for the family dashboard) |
| `pb_public/js/chat.js` | page, encryption (Web Crypto), reading/writing, menu badge, `window.pinnChat` |
| `pb_public/js/chatmedien.js`, `chatstimme.js`, `chatextras.js`, `chatgruppen.js` | photos/videos/PDF, voice messages, polls/locations/search/muting/mode, groups/pinning/pictures |
| `pb_public/js/chatstart.js` | registration with pinn. – loaded last |
| `pb_public/css/chat.css` | own classes `chat-*` |
| `pb_public/i18n/chat.<code>.js` | texts in all 20 languages (keys `chat.*`, `board.pollClosed`, `board.votesN`, …) |

Reserved names: add-on id `chat`, view `chat` (menu entry after the board, otherwise after the overview), page container `#chatSection`
with `#chatRoot`, `#navChatBadge`, `#chatPick`, collections `chat_schluessel`, `chat_nachrichten`, `chat_dateien`, `chat_familie`,
`chat_gruppen`, `chat_markierungen`, `chat_bilder`, routes `/api/pinn/chat/*`, cron `pinnChatCleanup`, localStorage `pinn.chat.*`,
IndexedDB of the keys, link `?chat=<room>`, shortcut id `chat`, globals `CHAT_*`, `chat*`, `window.pinnChat`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.172.0, version 2)
- `pinnAddon.register({ id, view: { label, show, hide }, ready, shortcuts, link, provides })`
  - `provides`: `share.can`, `share.open(ref, onDone)` – the "Discuss in chat" buttons of pinn. (tasks, events, documents, contracts,
    expenses, vehicles, savings goals, notes of the board) call `paShare`; `chat.open(room)`
  - `shortcuts[0].legacyId = "chat"`, `group: "everyday"`, `sheet()`
- Manifest: `client.view` (`section: chatSection`, `after: pinnwand,uebersicht`, no guests, child lock allowed), `client.links: ["chat"]`,
  `client.i18n: ["chat"]`, `server.module: pinn-chat.js`, `data.prefix: ["chat_"]`, `data.localStorage: ["pinn.chat."]`
- Core elements with `data-addon-only="chat"`: the chat option under Settings → Notifications.

### 2. Globals (classic scripts, one global scope)
`apiFetch`, `areasPull`, `areasSettle`, `currentUser`, `currentView`, `deriveTasks`, `docById`, `docCategories`, `docEnqueueSave`, `docFlush`,
`escapeHtml`, `famCreateMap`, `famOrtungAllowed`, `famPlaces`, `famShowPoint`, `familyRecordId`, `finOpenExpenseRef`, `finOpenGoalRef`,
`finSafeFileName`, `finShowToast`, `finTodayIso`, `firstAllowedView`, `fzAfterChange`, `fzName`, `fzOpenVehicle`, `fzSetDocVehicles`,
`fzVehicle`, `fzVehicles`, `hsAfterChange`, `hsCanEdit`, `hsDefects`, `hsHomes`, `hsLinkDoc`, `hsName`, `i18nT`, `isAndroidDevice`,
`isAppleMobile`, `isCurrentUserGuest`, `isViewAllowed`, `jumpToDayView`, `loadDocuments`, `memberById`, `members`, `newRecordId`,
`openDocDetail`, `pb`, `persistState`, `pinboard`, `readAvatarPhotoFile`, `rooms`, `setView`, `vtOpenContract`, `tk`.
Since pinn. 1.175.0 `famPlaces` and `famShowPoint` come from the add-on "Location" (`ortung`) – the chat checks them with `typeof` and
`famOrtungAllowed()`, the map itself (`famCreateMap`, tiles `/api/pinn/ortung/kachel/…`) stays in pinn.
Optional (only with the add-on `pinnwand`, checked with `chatBoardOn()`): `pwCreatePoll`, `pwVote`, `pwMyKeys`, `pwOpenNote`.

### 3. Server
- `pinn-erweiterungen.js` `isOn("chat")`; `pinn-dashboard.js` asks `unreadCountsForFamily` through `serverModule("chat")`.
- `pinn-schema.js` `ensureCurrent()`, `pinn-push.js` (sending, personal switch `chat`), `pinn-benutzer.js`, `pinn-design.js`.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–3 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Chat-Add-on anpassen (neue Add-on-Version, neuer Release `addon-chat-<Version>`).

## History
- until pinn. 1.171: part of the core (since 1.127.0).
- 1.0.0 (pinn. 1.172.0): own add-on; registration in `chatstart.js`, texts in 20 languages of its own.
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – dark-mode rules of the chat (css/dunkelfarbe.css). pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
