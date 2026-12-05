# Security add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.153 to 1.179 the security overview was part of the core (`js/sicherheit.js`, `css/sicherheit.css`, `src/teile/popups/sicherheit.html`,
`pb_hooks/sicherheit.pb.js`, `pb_hooks/pinn-sicherheit.js`, the tile in `js/uebersicht.js` and `src/teile/seiten/kacheln.html`); since pinn. 1.180.0 it
is the add-on `sicherheit` (`addons/sicherheit/`, release tag `addon-sicherheit-<version>`, list `addons/katalog.json`). It needs **pinn. 1.180.0 or
newer** (`minCore`). It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step (new
add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, script, style, texts, collection, files with SHA-256 |
| `pb_public/js/sicherheit.js` | overview tile (`renderSecurityTile`, `secTileAvailable`, lock button `secLock`), bar of the family dashboard (`secDashStart`, `secDashStop`, `secDashLoad`), Settings → Admin → Security (`secRenderSettingsAccess`, `renderSecuritySettings`, `secSaveSettings`), the group editor (popup `#secGroupModal` from the template `SEC_MODAL_HTML`), the registration with pinn. |
| `pb_public/css/sicherheit.css` | styles of the bar, the tile, the settings and the group editor (`sec-*`) |
| `pb_public/i18n/sicherheit.<code>.js` | texts in all 20 languages (keys `security.*` except the two of the settings card, `overview.tile.security`, `overview.tileHint.security`) |
| `pb_hooks/sicherheit.pb.js` | own set-up of the collection (`onBootstrap`), routes `/api/pinn/sicherheit/*` (dashboard, status, zusperren, einstellungen, entitaeten), schedule `pinnSicherheitAbend` (evening check every minute) |
| `pb_hooks/pinn-sicherheit.js` | collection `sicherheit`, groups and their state from Home Assistant (one call, kept 15 s), locking, evening check |
| `VERSION` | version |

Reserved names: add-on id `sicherheit`, collection `sicherheit`, routes `/api/pinn/sicherheit/*`, schedule `pinnSicherheitAbend`, store key
`pinnSicherheit:`, push tag `sicherheit-abend`, globals `SEC_*` and `sec*`, `renderSecurityTile`, `renderSecuritySettings`, attributes `data-sec-*`,
element ids `secGroup*`, `secShow*`, `secEvening*`, `secAddGroupBtn`, `secOpenHaBtn`, `secSettingsSaved`, overview tile id `sicherheit`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.180.0, interface version 6)
- `pinnAddon.register({ id, ready, tiles, exportLabels, provides })` – no own page in the menu.
- `tiles` with `legacyId: "sicherheit"` (the id the tile had in pinn.: saved order and "hidden" of every profile stay); `available()` also asks the
  menu lock of "Home" (`mlsHidden('haus')`, as before 1.180.0). The time of the last answer goes into the head of the tile section pinn. creates.
- `ready()` shows the card in the settings for admins and asks for the first status.
- Providers pinn. asks (`paCall`):
  - `security.dashStart(key)` / `security.dashStop()` – `js/profilauswahl.js` (profile selection of the family dashboard, also before sign-in).
    pinn. keeps the key in `dashSecurityKey`; the add-on usually loads after the screen is shown and starts the bar itself then.
  - `security.settingsAccess()` – `js/einstellungen.js renderSettings`: card visible for admins only.
- `pinnAddon.isOn('sicherheit')` – switched off while the page is open, the timers stay quiet.
- Manifest: `client.i18n: ["sicherheit"]`, `client.css: ["css/sicherheit.css"]`, `data.collections: ["sicherheit"]`.

### 2. Places in the HTML of pinn. (kept empty for the add-on, `data-addon-only="sicherheit"`)
- `#settingsSecurityAccordion` with `#secSettingsStatus` and `#secSettingsBody` (Settings → Admin, `src/teile/seiten/einstellungen.html`).
- `#dashSecurity` (class `sec-dash`, family dashboard, `src/teile/dashboard.html`).
- Classes of the smart home settings `sh-chip`, `sh-icon` (`css/mobil.css`, dark mode in `css/dunkelfarbe.css` of pinn.) in the group editor.

### 3. Globals (classic scripts, one global scope)
`apiFetch`, `currentMember`, `currentView`, `dashSecurityKey`, `escapeHtml`, `familyRecordId`, `isCurrentUserAdmin`, `isCurrentUserGuest`,
`memberIsChild`, `mlsHidden`, `openSmartHomeModal`, `refreshOverviewTiles`, `tk`, `PINN_I18N`.

### 4. Server (modules of pinn.)
- `pinn-erweiterungen.js` (`isOn("sicherheit")` – switched off: no evening check, status answers `{ aktiv: false, gruppen: [], aus: true }`, all other
  routes 403 `{ aus: true }`), `pinn-schema.js` (`ensureCurrent`).
- `pinn-smarthome.js` – the access to Home Assistant (`haOf`, `haRequest` for `/api/states`, `haCall` for the service `lock.lock`).
- `pinn-benutzer.js` (`familyOf`, `isAdmin`, `isGuest`), `pinn-dashboard.js` (`findDevice`, `membersOf`), `pinn-push.js` (`notifyUser`, `isChildMember`),
  `pinn-pushtext.js` (`tk`, `langOfUser`, `wohnformOf` – the texts `push.security.eveningTitle` and `push.security.disarmed` stay in the texts of
  pinn.), `pinn-zeit.js` (clock of each admin for the evening check), `pinn-alarm.js` (`zaehleUndMelde` – guessed dashboard keys).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Add-on „Sicherheit“ anpassen (neue Add-on-Version, neuer Release `addon-sicherheit-<Version>`).
