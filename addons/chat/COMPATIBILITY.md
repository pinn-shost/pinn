# Chat add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.171 the chat was part of the core; since pinn. 1.172.0 it is the add-on `chat` (`addons/chat/`, release tag
`addon-chat-<version>`). Version 2.0.0 needs **pinn. 2.0.3 or newer** (`minCore`; 1.0.x needed pinn. 1.172.0). Its manifest names the
collections of 1.x with their German fields (`"former": { "collections": [["chat_schluessel", "chat_keys", { "benutzer": "profile", … }], …] }`):
pinn. 2.0.3 updates an installed 1.x on its own, also with automatic updates off, and renames the collections with all messages and keys
(the encrypted messages stay readable – the room ID `familie` of the family chat is part of their encryption and keeps its name). It changes no file of pinn. If a pinn. change
touches one of the points below, the add-on must be adapted in the same step (new add-on version, `check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest (names/texts in 20 languages, page, texts, server module, data prefix `chat_`, files with SHA-256) |
| `pb_hooks/chat.pb.js` | routes `/api/pinn/chat/*` (each POST route written out; the former German addresses `bild`, `vorschau`, `gruppe`, `gruppe-verlassen`, `gruppe-aufloesen`, `raum`, `modus` and the former request keys still work), start-up (collections, also while switched off), cron `pinnChatCleanup` 03:23 (only while on) |
| `pb_hooks/pinn-chat.js` | server module (keys, messages, files, groups, push, clean-up, `unreadCountsForFamily` for the family dashboard) |
| `pb_public/js/chat.js` | page, encryption (Web Crypto), reading/writing, menu badge, `window.pinnChat` |
| `pb_public/js/chatmedia.js`, `chatvoice.js`, `chatextras.js`, `chatgroups.js` (until 1.0.1 `chatmedien.js`, `chatstimme.js`, `chatgruppen.js`) | photos/videos/PDF, voice messages, polls/locations/search/muting/mode, groups/pinning/pictures |
| `pb_public/js/chatstart.js` | registration with pinn. – loaded last |
| `pb_public/css/chat.css` | own classes `chat-*` |
| `pb_public/i18n/chat.<code>.js` | texts in all 20 languages (keys `chat.*`, `board.pollClosed`, `board.votesN`, …) |

Reserved names: add-on id `chat`, view `chat` (menu entry after the board, otherwise after the overview), page container `#chatSection`
with `#chatRoot`, `#navChatBadge`, `#chatPick`, collections `chat_keys`, `chat_messages`, `chat_files`, `chat_families`,
`chat_groups`, `chat_marks`, `chat_pictures` (until 1.0.1 `chat_schluessel`, `chat_nachrichten`, `chat_dateien`, `chat_familie`, `chat_gruppen`,
`chat_markierungen`, `chat_bilder`), room ID `familie` of the family chat (part of the encryption – never renamed), routes `/api/pinn/chat/*`, cron `pinnChatCleanup`, localStorage `pinn.chat.*`,
IndexedDB of the keys, link `?chat=<room>`, shortcut id `chat`, globals `CHAT_*`, `chat*`, `window.pinnChat`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 2.0.3)
- `pinnAddon.register({ id, view: { label, show, hide }, ready, shortcuts, link, provides })`
  - `provides`: `share.can`, `share.open(ref, onDone)` – the "Discuss in chat" buttons of pinn. (tasks, events, documents, contracts,
    expenses, vehicles, savings goals, notes of the board) call `paShare`; `chat.open(room)`
  - `shortcuts[0].legacyId = "chat"`, `group: "everyday"`, `sheet()`
- Manifest: `client.view` (`section: chatSection`, `after: board,overview`, no guests, child lock allowed), `client.links: ["chat"]`,
  `client.i18n: ["chat"]`, `server.module: pinn-chat.js`, `data.collections` (the seven collections), `data.prefix: ["chat_"]`,
  `data.localStorage: ["pinn.chat."]`
- Core elements with `data-addon-only="chat"`: the chat option under Settings → Notifications.

### 2. Globals (classic scripts, one global scope)
`apiFetch`, `areasPull`, `areasSettle`, `currentUser`, `currentView`, `deriveTasks`, `docById`, `docCategories`, `docEnqueueSave`, `docFlush`,
`escapeHtml`, `famCreateMap`, `famLocationAllowed`, `finOpenExpenseRef`, `finOpenGoalRef`, `finSafeFileName`, `finShowToast`, `finTodayIso`,
`firstAllowedView`, `i18nT`, `isAndroidDevice`, `isAppleMobile`, `isCurrentUserGuest`, `isViewAllowed`, `jumpToDayView`, `loadDocuments`,
`memberById`, `members`, `newRecordId`, `openDocDetail`, `pb`, `persistState`, `pinboard`, `rooms`, `setView`, `vtOpenContract`, `tk`.
Checked with `typeof` (other add-ons): `famShowPoint` (add-on "Location"), `fzVehicle`, `fzVehicles` ("Vehicles"), `hsHomes` ("Home"),
`pwCreatePoll`, `pwVote`, `pwOpenNote` ("Board", only when `chatBoardOn()`). The map itself (`famCreateMap`, tiles `/api/pinn/map/tile/…`) stays in pinn.
Views of pinn. the chat opens for references: `tasks`, `board`, `finance`, `calendar`, `documents`, `vehicles`, `home`, `family`.

### 3. Server
- `pinn-addons.js` `isOn("chat")`, `adoptFormerData("chat")`; `pinn-dashboard.js` asks `unreadCountsForFamily` through `serverModule("chat")`.
- `pinn-schema.js` `ensureCurrent()`, `pinn-push.js` (sending `{ title, notice: false, raw, image }`, personal switch `chat`), `pinn-users.js`
  (`loadFamilyDataFor`), `pinn-pushtext.js` (`langOfUser` – language of a push message).
- Collections of pinn.: `profiles` (`requireAuth("profiles")`; fields `family`, `member`, `role`), `families`.
- Answers and requests use English keys (`publicKey`, `backup`, `room`, `since`, `before`, `data`, `members`, `plain`, `readBy`, `deletedKind` …);
  refused requests answer `{ error }` in English.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–3 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Chat-Add-on anpassen (neue Add-on-Version, neuer Release `addon-chat-<Version>`).

## History
- until pinn. 1.171: part of the core (since 1.127.0).
- 1.0.0 (pinn. 1.172.0): own add-on; registration in `chatstart.js`, texts in 20 languages of its own.
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – dark-mode rules of the chat (then css/dunkelfarbe.css). pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
- 2.0.0 (pinn. 2.0.3): collections and fields in English (`chat_keys` …, `profile`, `family`, `room`, `sender` …), English routes, keys and
  error texts, file names `chatmedia.js`, `chatvoice.js`, `chatgroups.js`; the language of a push message comes from the profile. pinn. 2.0.3
  installs it by itself, also with automatic updates off.
