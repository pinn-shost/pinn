# Home Assistant add-on – what it needs from pinn. (compatibility ledger)

The add-on `homeassistant` (`addons/homeassistant/`, release tag `addon-homeassistant-<version>`, list `addons/catalog.json`) needs
**pinn. 2.0.3 or newer** (`minCore`; version 1.0.0: pinn. 1.191.0). Its manifest names the former fields of its collection
(`"former": { "collections": [["homeassistant", "homeassistant", { "familie": "family", "einstellungen": "settings" }]] }`): pinn. renames
them on its own; settings stored with German keys are read and written English at the next save. It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be
adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, page (`client.view`), script, style, texts, link, collection, browser storage, files with SHA-256 |
| `pb_public/js/homeassistant.js` | the page (rooms, groups, filter chips, favourites, scenes), long press to move, editors (room, group, scenes), device window, camera pictures, search, deep link, help, registration |
| `pb_public/css/homeassistant.css` | styles (`hass-*`), dark mode |
| `pb_public/i18n/homeassistant.<code>.js` | texts in all 20 languages (keys `homeassistant.*`) |
| `pb_hooks/homeassistant.pb.js` | own set-up of the collection (`onBootstrap`), routes `/api/pinn/homeassistant/*` (data, states, switch, favorites, camera, entities, save, areas) and the former addresses (daten, zustaende, schalten, favoriten, kamera, entitaeten, speichern, bereiche) |
| `pb_hooks/pinn-homeassistant-routes.js` | one handler for all routes (new and former address) |
| `pb_hooks/pinn-homeassistant.js` | collection `homeassistant`, kinds of devices, rights (adults / guests / children), states from Home Assistant (one call, kept 2.5 s), switching, areas of Home Assistant, camera picture; `toNew` / `toFormer` for data and requests of version 1.0.0 |
| `VERSION` | version |

Reserved names: add-on id and page `homeassistant`, section `homeAssistantSection`, collection `homeassistant`, routes `/api/pinn/homeassistant/*`,
store key `pinnHomeAssistant:`, browser storage `pinn.hass.`, globals `HASS_*` and `hass*`, classes `hass-*`, element ids `hass*`, attributes `data-hass-*`,
link `?homeassistant=<room id>`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.191.0)
- `pinnAddon.register({ id, view, sync, search, link, help, exportLabels, provides })`, `pinnAddon.section(id)`.
- `client.view` with `section`, `icon` 💡 (line symbol in `SYM_MAP`), `before: "home"` (end of the menu), `guests: true`, `kids: true`.
- `provides`: `back.depth` / `back.step` (one level: an open room) – interface 7.

### 2. Server (pb_hooks of pinn.)
- `pinn-smarthome.js`: `haOf(familyId)`, `haRequest(ha, method, path, body)` – the connection to Home Assistant (address + token) and its error texts.
  The camera route reads `haOf(...).url` / `.token` itself (raw picture, `$http.send`).
- `pinn-users.js`: `familyOf(e)`, `isGuest(e)`, `isAdmin(e)`.
- `pinn-dashboard.js`: `membersOf(familyId)`, `memberKidsOnly(member)`; `pinn-push.js`: `isChildMember(member)`; member field `childLock`.
- `pinn-addons.js`: `isOn("homeassistant")`; `pinn-schema.js`: `ensureCurrent()`.
- Auth collection `profiles` (fields `member`, `family`), `$apis.requireAuth("profiles")`.
- Home Assistant REST API: `/api/states`, `/api/services/<domain>/<service>`, `/api/template` (areas: `areas()`, `area_name`, `area_entities`,
  `area_devices`, `device_entities`), `/api/camera_proxy/<entity>`.

### 3. App (pb_public/js of pinn.)
- `tk`, `PINN_I18N.language.locale`, `escapeHtml`, `apiFetch`, `setView`, `currentView`, `familyRecordId`, `finShowToast`.
- Popups and form helpers of `js/formwindow.js`: `fzOpenModal`, `fzCloseModal`, `fzIn`, `fzVal`, `fzChecked`, `fzShowErr` and the classes
  `fz-in`, `fz-lbl`, `fz-field`.
- `openSmartHomeModal('ha')` of `js/smarthome.js` (button "Connect Home Assistant").
- Text keys of pinn.: `common.loading`, `common.save`, `common.cancel`, `common.delete`, `common.needName`, `smart.serverNoAnswer`.
- Theme: `--c-pine`, `--c-mustard`, `html.dark`, `--dk-gold*`; utility classes of `vendor/pinn.css`.

## History
- 2.0.0 (pinn. 2.0.3): collection fields `family`, `settings`, English routes, keys, kinds (`light`, `socket`, `camera`, `shutter`, `lock`, `climate`,
  `vacuum`, `mower`, `media`, `fan`, `switch`, `opening`, `detector`, `motion`, `temperature`, `humidity`, `other`) and actions; refusals carry a `code`.
