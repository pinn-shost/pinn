# Security add-on – what it needs from pinn. (compatibility ledger)

From pinn. 1.153.0 to 1.179 the security overview was part of the core; from pinn. 1.180.0 it was the add-on `sicherheit`. Since version
2.0.0 the add-on is called `security` (`addons/security/`, release tag `addon-security-<version>`, list `addons/catalog.json`) and needs
**pinn. 2.0.3 or newer** (`minCore`). Its manifest names the former ID and collection (`"former": { "id": "sicherheit", "collections":
[["sicherheit", "security", { "familie": "family", "einstellungen": "settings", "gesendet": "sent" }]] }`): pinn. replaces an installed
`sicherheit` by it on its own and renames the collection; settings stored with German keys are read and written English at the next save.
It changes no file of pinn. If a pinn. change touches one of the points below, the add-on must be adapted in the same step.

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, `former`, names and texts in 20 languages, collection, files with SHA-256 |
| `pb_hooks/security.pb.js` | set-up (`onBootstrap`), schedule `pinnSecurityEvening`, routes `/api/pinn/security/…` and the former `/api/pinn/sicherheit/…` |
| `pb_hooks/pinn-security-routes.js` | one handler per route (new and former address) |
| `pb_hooks/pinn-security.js` | settings, states from Home Assistant (15 s cache), groups and levels, lock, evening check, former answers (`toFormer`) |
| `pb_public/js/security.js` | settings card content, group editor, overview tile, dashboard bar, registration |
| `pb_public/css/security.css` | styles `sec-*`, levels `lvl-ok|warn|alarm|off|info|offline` |
| `pb_public/i18n/security.<code>.js` | texts in all 20 languages (`security.*`, kinds `security.kind.opening` …) |
| `VERSION` | version |

Reserved names: add-on id `security` (former `sicherheit`), collection `security`, schedule `pinnSecurityEvening`, store key `pinnSecurity:`,
push tag `security-evening`, globals `SEC_*`, `sec*`, element ids `sec*`, tile `status` (legacy id `sicherheit`).

## Routes
- `POST /api/pinn/security/dashboard` `{ key }` and `GET /api/pinn/security/status` → `{ active, dashboard, overview, time, groups: [{ id, name,
  kind, icon, level, count, active: [{ name, state, alarm, entity? }], offline }], error?: connection | ha }`; switched off `{ active: false,
  groups: [], off: true }`.
- `POST /api/pinn/security/lock` `{ entity }`; `GET`/`POST /api/pinn/security/settings` (`{ settings: { groups: [{ id, name, kind, icon,
  evening, devices: [{ entity, name }] }], dashboard, overview, evening: { on, time } }, haConnected }`); `GET /api/pinn/security/entities`.
- Kinds `opening`, `lock`, `camera`, `shutter`, `detector`, `alarm`, `motion` (former `oeffnung`, `schloss`, `kamera`, `rollladen`, `melder`,
  `alarm`, `bewegung`). Refused: `{ error, code }` (`guest`, `off`, `not_allowed`, `admins_only`, `unknown_device`, `invalid_lock`,
  `unknown_lock`). The former addresses answer in the former form.

## What the add-on uses from pinn.
- Add-on interface: `pinnAddon.register({ id: 'security', ready, tiles, exportLabels, provides })` with `security.dashStart(key)`,
  `security.dashStop()`, `security.settingsAccess()`; the card `#settingsSecurityAccordion` (`data-addon-only="security"`, `#secSettingsStatus`,
  `#secSettingsBody`) and the bar `#dashSecurity` stay in pinn.; `dashSecurityKey` (js/profilepicker.js).
- Globals: `apiFetch`, `currentMember`, `currentView`, `escapeHtml`, `isCurrentUserAdmin`, `isCurrentUserGuest`, `memberIsChild`, `mlsHidden`
  (key `home`), `openSmartHomeModal`, `refreshOverviewTiles`, `familyRecordId`, `PINN_I18N`.
- Server: `pinn-smarthome.js` (`haOf`, `haRequest`, `haCall`), `pinn-dashboard.js` (`findDevice`, `membersOf`), `pinn-push.js` (`isChildMember`,
  `notifyUser({ title, raw })`), `pinn-pushtext.js` (`tk`, `langOfUser`, `livingTypeOf`; texts `push.security.*` stay in pinn.),
  `pinn-time.js` (`clockOfUser`), `pinn-users.js`, `pinn-alarm.js` (`countAndReport`), `pinn-addons.js` (`isOn`, `adoptFormerData`).

## History
- 2.0.0 (pinn. 2.0.3): new ID `security` (was `sicherheit`), collection `security` with `family`, `settings`, `sent`, English routes, keys,
  kinds and levels; the overview tile refreshes itself again.

## Faustregel (Deutsch)
Wird ein Name aus diesen Abschnitten in pinn. umbenannt oder entfernt, im selben Schritt das Add-on „Sicherheit“ (`security`) anpassen.
