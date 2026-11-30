# Voice & widgets add-on – what it needs from pinn. (compatibility ledger)

Until pinn. 1.171 voice control and widgets were part of the core; since pinn. 1.172.0 they are the add-on `sprache` (`addons/sprache/`,
release tag `addon-sprache-<version>`). It needs **pinn. 1.172.0 or newer**. It changes no file of pinn. If a pinn. change touches one of
the points below, the add-on must be adapted in the same step.

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest (names/texts in 20 languages, texts, data, files with SHA-256) |
| `pb_hooks/sprache.pb.js` | routes `/api/pinn/sprache`, `/api/pinn/widget`, `/api/pinn/widget/abhaken`, `/api/pinn/sprache/status|einrichten|ausschalten`, start-up (collection, also while switched off), clean-up when a profile is deleted |
| `pb_hooks/pinn-sprache.js` | understanding the sentences (14 languages), answers, widget data, ticking off; answers 403 "switched off" while the add-on is off |
| `pb_public/js/sprachsteuerung.js` | the settings card (link, guides, widget scripts) and the registration with pinn. |
| `pb_public/i18n/sprache.<code>.js` | texts in all 20 languages (keys `voice.*`, `settings.voice.*`) |

Reserved names: add-on id `sprache`, settings card `paSet_sprache_voice` (after the card "Smart home"), `#voiceSettingsBody`, collection
`sprache_zugaenge`, the routes above, localStorage `pinnWidgetPick`, globals `voice*`, `widget*`, `WIDGET_PICK_KEY`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.172.0, version 2)
- `pinnAddon.register({ id, settings: [{ id: "voice", icon, title, subtitle, after: "settingsSmartHomeAccordion", render(body) }] })`
- Manifest: `client.i18n: ["sprache"]`, `data.collections: ["sprache_zugaenge"]`.

### 2. Globals
`apiFetch`, `copyTextRobust`, `curSym`, `escapeHtml`, `events`, `finShowToast`, `isCurrentUserGuest`, `tasks`, `tk`. Pages opened from a widget
tile (`?seite=einkauf|finanzen|aufgaben`) are handled by pinn. itself (`openPageFromUrl`).

### 3. Server
`pinn-erweiterungen.js` `isOn("sprache")`, `pinn-schema.js` `ensureCurrent()`, `pinn-alarm.js` (invalid keys from the internet),
`pinn-aufgaben.js`, `pinn-bereiche.js` (shopping lists, tasks), `pinn-kalender.js` (events), `pinn-hinweise.js`, `pinn-protokoll.js`,
`pinn-benutzer.js`, `pinn-design.js`, `pinn-zeit.js`, `calendar-sync.js`.

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–3 bleiben – besonders die Daten von Einkauf, Aufgaben
und Kalender, die die Befehle lesen und schreiben. Wird eins davon umbenannt oder entfernt, im selben Schritt das Add-on anpassen (neuer
Release `addon-sprache-<Version>`).

## History
- until pinn. 1.171: part of the core (voice control since 1.128.0, widgets and Apple Watch since 1.140.0).
- 1.0.0 (pinn. 1.172.0): own add-on; settings card through the add-on interface.
