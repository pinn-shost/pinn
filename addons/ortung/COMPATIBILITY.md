# Location add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.174 the location was part of the core (`js/familie.js`, `js/hinweise.js`, `js/wobistdu.js`, `pb_hooks/ortung.pb.js`,
`pb_hooks/pinn-ortung.js`, `pb_hooks/wobistdu.pb.js`, `pb_hooks/pinn-wobistdu.js`); since pinn. 1.175.0 it is the add-on `ortung`
(`addons/ortung/`, release tag `addon-ortung-<version>`, list `addons/katalog.json`). It needs **pinn. 1.175.0 or newer** (`minCore`).
It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new add-on
version, `node .github/scripts/check-addons.js --write`).

What stays in the core: the **SOS** (`pb_hooks/sos.pb.js` + `pinn-sos.js`, button, popup and banner in `js/familie.js`), the **map**
(`famCreateMap` in `js/familie.js`, tiles and address search: `pb_hooks/karte.pb.js` + `pinn-karte.js`, same addresses as before) and the stacking
of the notices at the top (`hwLayout`, `hwBannerOffset` in `js/hinweise.js`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, links, server module, data, files with SHA-256 |
| `pb_hooks/ortung.pb.js` | routes `/api/pinn/ortung/…` (status, devices, sharing, places, shops, way home, trail, SOS test, log, OsmAnd reports), schedule `pinnOrtung` every minute, `onBootstrap` (collection `ortung`) |
| `pb_hooks/pinn-ortung.js` | server module: positions, Traccar, places, way home, shops, distress calls of devices; asked by the core: `sosLivePos`, `sosButtonPos`, `sosExtras`, `syncHome` |
| `pb_hooks/wobistdu.pb.js`, `pb_hooks/pinn-wobistdu.js` | "Where are you?" (routes `/api/pinn/wobistdu`, file `pb_data/pinn_wobistdu.json`) |
| `pb_public/js/ortung.js` | tab "Location", sharing, devices, places, services for the core and the registration with pinn. |
| `pb_public/js/heimweg.js` | way home (banner, popup, SOS countdown, bell section), shopping notice ("Going shopping?") – adds `#hwOverlay`, `#hwBanner`, `#lpBanner` |
| `pb_public/js/laeden.js` | addresses of the shopping lists (block `#shoppingListAddrBlock` of the core), offline queue, planned shopping trips |
| `pb_public/js/wobistdu.js` | "Where are you?" in the app |
| `pb_public/css/ortung.css` | styles of the way home, the location tiles, "Where are you?", the map slot and the setup steps (since 1.0.1; until then in the css of pinn.) |
| `pb_public/i18n/ortung.<code>.js` | texts in all 20 languages (keys `loc.*`, `wb.*`, `bell.hw.*`, `bell.shop.*`, `shop.addr.*`, `family.*` of the location …) |
| `VERSION` | version |

Reserved names: add-on id `ortung`, tab `ortung` of the family page, collection `ortung`, routes `/api/pinn/ortung/*` (except `sos`, `sos-ende`,
`sos-ausloesen`, `suche`, `kachel` of the core) and `/api/pinn/wobistdu*`, cron `pinnOrtung`, globals `FAM_POLL_*`, `FAM_LIVE_MS`, `FAM_PLACE_EMOJIS`,
`LS_FAM_STATUS`, `LS_TEILEN`, `LS_LP_*`, `LS_HW_*`, `LS_LADEN_*`, `LADEN_*`, `HW_SOS_SEC`, `WB_*`, `famStatus*`, `famDevice*`, `famPlace*`, `famHome`,
`famIsLive`, `famUnterwegs`, `famMyDevice`, `famMyPhone`, `famMap*`, `famFollow*`, `famTrail*`, `famSelected`, `famHidden`, `famAddress`,
`famFitted`, `famPin*`, `famShow*`, `famShare*`, `famSetSharing`, `famSetUnterwegs`, `famSendOnce`, `famToggleDauerhaft`, `famGetPosition`,
`famPosPayload`, `famPost`, `famLoad*`, `famOpenSetup`, `famOpenDeviceForm`, `famSaveDevice`, `famDeleteDevice`, `famOpenGuide`, `famOpenPlace*`,
`famSavePlace`, `famDeletePlace`, `famPlaceSearch`, `famSetPick`, `famDrawPick`, `famSosTest`, `famRender*` (except `famRenderLists`),
`famAttachMap`, `famDrawMap`, `famFitAll`, `famStartView`, `famMarkerHtml`, `famVisibleDevices`, `famDeviceColor`, `famDeviceName`,
`famOsmandUrl`, `famNewUniqueId`, `famOrtungHtml`, `famShareUntil`, `pinnTeilen*`, `lp*`, `hw*` (except `hwLayout`, `hwBannerOffset`, `hwSosVibrate`,
`hwSosBrowserPos` of the core), `ntHw*`, `ntHeimwege`, `laden*`, `wb*`, `loc*`; localStorage `pinn.ortung.*`, `pinn.laden*`, `pinn.heimweg*`,
`pinn.wobistdu*`, `pinn.teilen*`, `pinn.mein*`; push tags `ortung-*`, `laden-*`, `einkauf-*`, `wobistdu-*`, links `?wobistdu=`, `?heimweg=`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.175.0, interface version 4)
- `pinnAddon.register({ id, ready, shortcuts, link, exportLabels, provides })` – no own page: it lives in the family page of pinn.
  - `shortcuts[0].legacyId = "unterwegs"` with `group: "safety"`, `sheet()` / `sheetWire(root)` (quick window "I'm on my way")
  - `link`: `?wobistdu=<id>`, `?heimweg=<id>` (manifest `client.links`)
- `provides` asked by the core (`paCall`):
  - family page (`js/familie.js`): `family.pane.ortung()`, `family.shown.ortung()`, `location.devices()` (also: "is the add-on there?" for
    `famOrtungAllowed`), `location.startPolling()`, `location.stopPolling()`, `location.refreshLive()`, `location.homePoint()`,
    `location.memberCard(m)`, `location.memberLive(memberId)`, `location.personInfo(m)` → `{ live, sub }`, `location.profileButton(m)`,
    `location.quickCard()`, `location.openMember(memberId)`, `location.resetView()`
  - `js/wohnort.js`: `location.homeChanged()`; `js/ansichten.js`: `location.resetView()`
  - family tile (`js/familienkachel.js`): `location.cached()`, `location.fresh()`, `location.refresh()` → `{ noServer }`, `location.memberState(m)`
    → `{ g, live, place, low, hw (with distText), soon }`, `location.sheetHtml(m, st, isMe, "status"|"mine")`, `location.sheetActs(m, st)` →
    `[[key, icon, label]]`, `location.sheetAction(key, button, m, st)`, `location.sheetShare(input)`, `location.sheetOpened()`, `location.sheetTick()`
  - bell (`js/hinweise.js`): `location.bellActive()`, `location.bellHtml()`, `location.openWayHome(id)`
  - shops (`js/einkaufslisten.js`, `js/familiensync.js`, `js/aufgaben.js`, `js/vorrat2.js`, `js/hinweise.js`): `shops.editOpen(listId)`,
    `shops.editSave(listId, name)`, `shops.delete(listId)`, `shops.sync(force)`, `shops.start()`, `shops.flush()`
- `provides` asked by the core with `paCallAll` (several add-ons): `sos.data(body)`, `sos.applied()`, `sos.poll()` (SOS query of the core,
  `sosCheck` in `js/familie.js`), `view.changed(view)` (`js/ansichten.js`).
- Clicks: the add-on listens on `#famPane`, `#famModalBody`, `#famModal2Body` (capture phase: `data-famchip`, `data-famact` of the location,
  `data-famemoji`, `data-famhit`, `data-famdev`, `data-famrcpt`, `data-famplace`, `data-famtyp`) and wires `#famPlacesBtn`, `#famSetupBtn`.
- Core elements with `data-addon-only="ortung"`: the tab button "Location", `#famPlacesBtn`, `#famSetupBtn`, `#shoppingListAddrBlock`.
  Menu lock: `MLS_SUBS.familie` entry `ortung` (third entry = add-on id).

### 2. SOS and map of the core (js/familie.js, js/hinweise.js)
`sosButtonHtml(where, act)`, `sosBelowWire(root, where)`, `sosCheck`, `sosSchedule`, `sosOpen`, `sosEnabled`, `sosActiveFor`, `sosClock`,
`sosStarted`, `sosForceId`, `sosOpenId`, `famSosLabel`, `famCreateMap(host, opts)`, `famDistM`, `famHomePoint`, `famRefreshLive`, `famStartPolling`,
`famOrtungAllowed`, `famPollWanted`, `hwLayout`, `hwSosVibrate`, `hwSosBrowserPos`, `regionNotruf`, `regionNotrufText`.

### 3. Other names of pinn. (generated with `uses.js`)
`apiFetch`, `postJson`, `pb`, `currentUser`, `currentMember`, `currentView`, `members`, `memberById`, `memberLabel`, `memberLabelRaw`,
`familyProfiles`, `familyRecordId`, `homeInfo`, `isCurrentUserAdmin`, `isCurrentUserGuest`, `childLockActive`, `isViewAllowed`, `setView`,
`escapeHtml`, `finShowToast`, `sysLocale`, `numDec`, `isAppleMobile`, `isAndroidDevice`, `famAgo`, `famAttr`, `famAvatarInner`, `famCanEdit`,
`famColor`, `famDetailId`, `famTab`, `famSetTab`, `famIn`, `famVal`, `famModalState`, `famPickMap`, `famMyMemberId`, `famNow`, `famSkew`, `famPass`,
`famIsPet`, `famTel`, `famOpenModal`, `famCloseModal`, `famOpenModal2`, `famCloseModal2`, `renderFamily`, `renderFamilyTile`, `ofsClose`,
`ofsRefreshSheet`, `ofsOpenId`, `kzSheetApp`, `kzSheetOpen`, `kzSheetRender`, `paUrlAtStart`, `ntShortAddr`, `ntReadLs`, `ntWriteLs`, `ntFamily`,
`ntApplyAuto`, `ntClock`, `ntDur`, `ntK`, `ntHiddenRead`, `ntOpenLink`, `ntRefresh`, `LS_NT_HIDDEN_HW`, `getShoppingList`, `shoppingLists`,
`shoppingPlans`, `shoppingStammladenId`, `shoppingListSummary`, `shoppingListLogoHtml`, `listHasRecipeItems`, `showShoppingOverview`,
`currentShoppingListId`, `currentShoppingPlanTaskId`, `SHOPPING_MEAL_LIST_ID`, `aufgaben`.

### 4. Server
- `pinn-erweiterungen.js` `isOn("ortung")`; switched off: `forwardOsmand` and the schedule only look for distress calls.
- `pinn-sos.js` (core): `trigger(familyId, { memberId, geraet, name, pos, quelle })`, `addTest(familyId, userId, info)`, `activeBrief(familyId)`.
- `pinn-karte.js` (core): `shortAddress`, `currentAddress`.
- `pinn-schema.js` `ensureCurrent()`, `pinn-benutzer.js`, `pinn-push.js`, `pinn-zeit.js`, `pinn-zuhause.js` `get`, `pinn-aufgaben.js`, `pinn-design.js`,
  `pinn-netz.js`, `calendar-sync.js` `bytesToText`.
- The core asks the module (`serverModule("ortung")`): `sosLivePos`, `sosButtonPos`, `sosExtras` (pinn-sos.js) and `syncHome` (pinn-zuhause.js,
  also while switched off).

### 5. Other add-ons that use this add-on
- **Pets** (`haustiere` 1.0.0): the GPS tracker of a pet – `famDevice`, `famDevices`, `famIsLive`, `famPlace`, `famShowOnMap`, only after
  `famOrtungAllowed()` of the core (false without this add-on).
- **Chat** (`chat` 1.0.0): a location in a message – `famPlaces`, `famShowPoint` (with `typeof` checks).

## History
- 1.0.1 (pinn. 1.183.0): its styles that were still in the css of pinn. are now in the add-on – way home, location tiles, "Where are you?", map slot and setup steps (css/hinweise.css, css/notfall.css, css/familienkachel.css, css/glocke.css) – new file css/ortung.css. pinn. 1.183.0 and newer no longer have them and fetch this version by themselves (`minVersion` in `CARVED`).
