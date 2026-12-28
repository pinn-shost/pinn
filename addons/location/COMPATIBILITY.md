# Location add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.174 the location was part of the core; from pinn. 1.175.0 it was the add-on `ortung`. Since version 2.0.0 the add-on is called
`location` (`addons/location/`, release tag `addon-location-<version>`, list `addons/catalog.json`) and needs **pinn. 2.0.4 or newer**
(`minCore`). Its manifest names the former ID and collection (`"former": { "id": "ortung", "collections": [["ortung", "locations",
{ "familie": "family", "daten": "data" }]] }`): pinn. replaces an installed `ortung` by it on its own and renames the collection. Data with
German keys, the files in `pb_data/` and what the app kept in the browser are taken over on the first access. It changes no file of pinn. If a
pinn. change touches one of the points below, the add-on must be adapted in the same step (new add-on version,
`node .github/scripts/check-addons.js --write`).

What stays in the core: the **SOS** (`pb_hooks/sos.pb.js` + `pinn-sos.js`, button, popup and banner in `js/family.js`), the **map**
(`famCreateMap` in `js/family.js`, tiles and address search: `pb_hooks/map.pb.js` + `pinn-map.js`, same addresses as before) and the stacking
of the notices at the top (`hwLayout`, `hwBannerOffset` in `js/notices.js`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, links, server module, data, files with SHA-256 |
| `pb_hooks/location.pb.js` | routes `/api/pinn/location/…` (status, device, device-delete, sharing, share, share-once, position, place, place-delete, shop, plans, way, track, sos-test, log) and the former `/api/pinn/ortung/…`, OsmAnd reports, schedule `pinnLocation` every minute, `onBootstrap` (collection `locations`) |
| `pb_hooks/pinn-location-routes.js` | one handler for all routes of the add-on (new and former address) |
| `pb_hooks/pinn-location.js` | server module: positions, Traccar, places, way home, shops, distress calls of devices; asked by the core: `sosLivePos`, `sosButtonPos`, `sosExtras`, `syncHome`; `toNew` / `toFormer` for data and requests of 1.x |
| `pb_hooks/whereareyou.pb.js`, `pb_hooks/pinn-whereareyou.js` | "Where are you?" (routes `/api/pinn/whereareyou`, `/answer`, former `/api/pinn/wobistdu`, `/antwort`; file `pb_data/pinn_whereareyou.json`) |
| `pb_public/js/shops.js` | addresses of the shopping lists (block `#shoppingListAddrBlock` of the core), offline queue, planned shopping trips; loaded first: takes over the browser storage of 1.x |
| `pb_public/js/whereareyou.js` | "Where are you?" in the app |
| `pb_public/js/wayhome.js` | way home (banner, popup, SOS countdown, bell section), shopping notice ("Going shopping?") – adds `#hwOverlay`, `#hwBanner`, `#lpBanner` |
| `pb_public/js/location.js` | tab "Location", sharing, devices, places, services for the core and the registration with pinn. |
| `pb_public/css/location.css` | styles of the way home, the location tiles, "Where are you?", the map slot and the setup steps |
| `pb_public/i18n/location.<code>.js` | texts in all 20 languages (keys `loc.*`, `wb.*`, `bell.hw.*`, `bell.shop.*`, `shop.addr.*`, `family.*` of the location …) |
| `VERSION` | version |

Files in `pb_data/`: `pinn_location_state.json` (until 1.0.1 `pinn_ortung_status.json`), `pinn_positions.json` (`pinn_positionen.json`),
`pinn_tracks/` (`pinn_spuren/`), `pinn_whereareyou.json` (`pinn_wobistdu.json`), `pinn_traccar.json`.

Reserved names: add-on id `location` (former `ortung`), tab `location` of the family page, collection `locations`, routes `/api/pinn/location/*`,
`/api/pinn/ortung/*` (except the former addresses of the core: `sos`, `sos-ende`, `sos-ausloesen`, `suche`, `kachel`), `/api/pinn/whereareyou*`,
`/api/pinn/wobistdu*`, cron `pinnLocation`, globals `FAM_POLL_*`, `FAM_LIVE_MS`, `FAM_PLACE_EMOJIS`, `LOC_ERR`, `LS_FAM_STATUS`, `LS_MY_SHARE`, `LS_LP_*`,
`LS_HW_*`, `LS_SHOP_*`, `LS_WB_*`, `SHOP_MAX_BRANCHES`, `HW_SOS_SEC`, `WB_*`, `famStatus*`, `famTakeStatus`, `famDevice*`, `famPlace*`, `famHome`, `famIsLive`,
`famOnWay`, `famMyDevice`, `famMyPhone`, `famMap*`, `famFollow*`, `famTrail*`, `famSelected`, `famHidden`, `famAddress`, `famFitted`, `famPin*`, `famShow*`,
`famShare*`, `famSetSharing`, `famSetOnWay`, `famSendOnce`, `famTogglePermanent`, `famGetPosition`, `famPosPayload`, `famPost`, `famLoad*`, `famOpenSetup`,
`famOpenDeviceForm`, `famSaveDevice`, `famDeleteDevice`, `famOpenGuide`, `famOpenPlace*`, `famSavePlace`, `famDeletePlace`, `famSetPick`, `famDrawPick`,
`famSosTest`, `famRender*` (except `famRenderLists`), `famAttachMap`, `famDrawMap`, `famFitAll`, `famStartView`, `famMarkerHtml`, `famVisibleDevices`,
`famOsmandUrl`, `famNewUniqueId`, `famLocationHtml`, `share*`, `shop*` of `js/shops.js`, `lp*`, `hw*` (except `hwLayout`, `hwBannerOffset`, `hwSosVibrate`,
`hwSosBrowserPos` of the core), `ntHw*`, `ntWaysHome`, `wb*`, `loc*`; browser storage `pinn.location.*`; push tags `location-*`, `location-share-*`,
`location-way-*`, `location-once-*`, `shop-*`, `shopping-*`, `whereareyou-*`; links `?whereAreYou=`, `?wayHome=` (the former `?wobistdu=`, `?heimweg=` still work).

**`/api/pinn/ortung/osmand` must stay for good:** this address is entered in "Traccar Client" on the phones.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.175.0, interface version 4)
- `pinnAddon.register({ id, ready, shortcuts, link, exportLabels, provides })` – no own page: it lives in the family page of pinn.
  - shortcut `way` (ID `location.way`, until pinn. 2.0.1 `unterwegs`) with `group: "safety"`, `sheet()` / `sheetWire(root)` (quick window "I'm on my way")
  - `link`: `?whereAreYou=<id>`, `?wayHome=<id>` (manifest `client.links`)
- `provides` asked by the core (`paCall`):
  - family page (`js/family.js`): `family.pane.location()`, `family.shown.location()`, `location.devices()` (also: "is the add-on there?" for
    `famLocationAllowed`), `location.startPolling()`, `location.stopPolling()`, `location.refreshLive()`, `location.homePoint()`,
    `location.memberCard(m)`, `location.memberLive(memberId)`, `location.personInfo(m)` → `{ live, sub }`, `location.profileButton(m)`,
    `location.quickCard()`, `location.openMember(memberId)`, `location.resetView()`
  - `js/residence.js`: `location.homeChanged()`; `js/views.js`: `location.resetView()`
  - family tile (`js/familytile.js`): `location.cached()`, `location.fresh()`, `location.refresh()` → `{ noServer }`, `location.memberState(m)`
    → `{ g, live, place, low, hw (with distText), soon }`, `location.sheetHtml(m, st, isMe, "status"|"mine")`, `location.sheetActs(m, st)` →
    `[[key, icon, label]]`, `location.sheetAction(key, button, m, st)`, `location.sheetShare(input)`, `location.sheetOpened()`, `location.sheetTick()`
  - bell (`js/notices.js`): `location.bellActive()`, `location.bellHtml()`, `location.openWayHome(id)`
  - shops (`js/shoppinglists.js`, `js/familysync.js`, `js/tasks.js`, `js/pantry2.js`, `js/notices.js`): `shops.editOpen(listId)`,
    `shops.editSave(listId, name)`, `shops.delete(listId)`, `shops.sync(force)`, `shops.start()`, `shops.flush()`
- `provides` asked by the core with `paCallAll` (several add-ons): `sos.data(body)`, `sos.applied()`, `sos.poll()` (SOS query of the core,
  `sosCheck` in `js/family.js`), `view.changed(view)` (`js/views.js`).
- Clicks: the add-on listens on `#famPane`, `#famModalBody`, `#famModal2Body` (capture phase: `data-famchip`, `data-famact` of the location,
  `data-famemoji`, `data-famhit`, `data-famdev`, `data-famrcpt`, `data-famplace`, `data-famtyp`) and wires `#famPlacesBtn`, `#famSetupBtn` (pinn. before 2.8.0). The card in the settings
  (`js/locationsettings.js`) uses the same handlers; `.set-own` on its body keeps it usable with the child lock.
- Core elements with `data-addon-only="location"`: the tab button "Location", `#famLocationGear` (since 2.8.0, calls the service `location.openSettings`), `#famPlacesBtn`, `#famSetupBtn`
  (only shown for an add-on before 2.1.0), `#shoppingListAddrBlock`.
  Menu lock: `MLS_SUBS.family` entry `location` (third entry = add-on id).

### 2. SOS and map of the core (js/family.js, js/notices.js)
`sosButtonHtml(where, act)`, `sosBelowWire(root, where)`, `sosCheck`, `sosSchedule`, `sosOpen`, `sosEnabled`, `sosActiveFor`, `sosClock`,
`sosStarted`, `sosForceId`, `sosOpenId`, `famSosLabel`, `famCreateMap(host, opts)`, `famDistM`, `famHomePoint`, `famRefreshLive`, `famStartPolling`,
`famLocationAllowed`, `famPollWanted`, `hwLayout`, `hwSosVibrate`, `hwSosBrowserPos`, `regionEmergencyCall`, `regionEmergencyCallText`.

### 3. Other names of pinn. (generated with `uses.js`)
`apiFetch`, `childLockActive`, `currentMember`, `currentShoppingListId`, `currentShoppingPlanTaskId`, `currentUser`, `currentView`, `escapeHtml`, `famAgo`, `famAttr`, `famAvatarInner`, `famCanEdit`, `famCloseModal`, `famCloseModal2`, `famColor`, `famCreateMap`, `famDetailId`, `famDistM`, `famHomePoint`, `familyProfiles`, `familyRecordId`, `famIn`, `famIsPet`, `famLocationAllowed`, `famModalState`, `famMyMemberId`, `famNow`, `famOpenModal`, `famOpenModal2`, `famPass`, `famPickMap`, `famPollWanted`, `famRefreshLive`, `famSetTab`, `famSkew`, `famStartPolling`, `famTab`, `famTel`, `famVal`, `finShowToast`, `getShoppingList`, `homeInfo`, `hwLayout`, `hwSosBrowserPos`, `hwSosVibrate`, `isAndroidDevice`, `isAppleMobile`, `isCurrentUserAdmin`, `isCurrentUserGuest`, `isViewAllowed`, `kzSheetApp`, `kzSheetOpen`, `kzSheetRender`, `listHasRecipeItems`, `LS_NT_HIDDEN_HW`, `memberById`, `memberLabel`, `memberLabelRaw`, `members`, `ntApplyAuto`, `ntClock`, `ntDur`, `ntFamily`, `ntHiddenRead`, `ntK`, `ntOpenLink`, `ntReadLs`, `ntRefresh`, `ntShortAddr`, `ntWriteLs`, `numDec`, `ofsClose`, `ofsOpenId`, `ofsRefreshSheet`, `paUrlAtStart`, `postJson`, `regionEmergencyCall`, `regionEmergencyCallText`, `renderFamily`, `renderFamilyTile`, `setView`, `SHOPPING_MEAL_LIST_ID`, `shoppingListLogoHtml`, `shoppingLists`, `shoppingListSummary`, `shoppingMainShopId`, `shoppingPlans`, `showShoppingOverview`, `sosActiveFor`, `sosBelowWire`, `sosButtonHtml`, `sosCheck`, `sosClock`, `sosEnabled`, `sosForceId`, `sosOpen`, `sosOpenId`, `sosSchedule`, `sosStarted`, `sysLocale`, `taskRecords`.

### 4. Server
- `pinn-addons.js` `isOn("location")`; switched off: `forwardOsmand` and the schedule only look for distress calls.
- `pinn-sos.js` (core): `trigger(familyId, { memberId, device, name, pos, source })`, `addTest(familyId, userId, info)`, `activeBrief(familyId)`.
- `pinn-map.js` (core): `shortAddress`, `currentAddress`.
- `pinn-schema.js` `ensureCurrent()`, `pinn-users.js`, `pinn-push.js`, `pinn-time.js`, `pinn-residence.js` `get`, `pinn-tasks.js`,   `pinn-network.js`, `calendar-sync.js` `bytesToText`, `pinn-datafiles.js` (`readJson`, `adoptDir`), `pinn-pushtext.js` (`text`, `tk`, `langOfUser`,
  `langOfFamily` – English texts `push.share.*`, `push.place.*`, `push.wayHome.*`, `push.shop.*`, translated per receiver by the rules of the tags),
  `pinn-vocab.js` (`shoppingList`), `pinn-alarm.js` (`report`), `pinn-addons.js` `adoptFormerData`.
- The core asks the module (`serverModule("location")`): `sosLivePos`, `sosButtonPos`, `sosExtras` (pinn-sos.js) and `syncHome` (pinn-residence.js,
  also while switched off).
- For other add-ons (pinn. 2.8.0, interface 19; `pinn-location-use.js`): `pinn-addonapi.js` `location()` asks `addonDevices(familyId, addonId)`, `addonPlaces`,
  `distM` and needs `ADDON_CONSENT`; the add-on asks `pinn-addons.js` for `LOCATION_CONSENT`, `locationAddons()`, `tellAddon()` and calls
  `positionSaved(position, ids)`. On an older pinn. nothing is passed on. Children: `pinn-areas.js` `readMany` (`members`, `emergency`), `pinn-push.js`
  `isChildMember`. Texts `push.addonUse.*` (tag `location-addon-`). Never passed on: locations without consent, device IDs.

### 5. Other add-ons that use this add-on
- **Pets** (`pets` 2.0.0): the GPS tracker of a pet – `famDevice`, `famDevices`, `famIsLive`, `famPlace`, `famShowOnMap`, only after
  `famLocationAllowed()` of the core (false without this add-on).
- **Chat** (`chat` 1.0.0): a location in a message – `famPlaces`, `famShowPoint` (with `typeof` checks).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – way home, location tiles, "Where are you?", map slot and setup steps (css/hinweise.css, css/notfall.css, css/familienkachel.css, css/glocke.css) – new file css/ortung.css. pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
- 2.0.0 (pinn. 2.0.4): new ID `location` (was `ortung`), collection `locations` with `family`, `data`, English routes, keys, values, push texts, tags,
  links, files and browser storage. The list of the meal planning is recognised again at the shop (its ID is `meal_planning` since pinn. 2.0.0). Push
  messages about sharing are translated now; refusals carry a `code` and are shown in the language of the app.
- 2.0.1 (pinn. 2.7.1): other add-ons with the permission `location` can read shared locations and places and hear about new ones.
- 2.1.0 (pinn. 2.8.0): settings card `paSet_location_main` (`js/locationsettings.js`); `famCreateMap` options `fullBtn`, `onFull`, `fullZ` and `setFull()/isFull()`
  (an older pinn. ignores them: ⤢ shows everybody there, as before).
- 2.1.0 (pinn. 2.8.0): everybody decides for every other add-on whether it gets their location (`js/locationuse.js`, `pinn-location-use.js`).
