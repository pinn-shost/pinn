# Glossary – German names in pinn.

🇬🇧 [English](#english) · 🇩🇪 [Deutsch](#deutsch)

> **Adapting an add-on to pinn. 2.0?** The compact table of what became what is [MIGRATION-2.0.md](MIGRATION-2.0.md) (as data: [migration-2.0.json](migration-2.0.json)).
>
> **Ein Add-on an pinn. 2.0 anpassen?** Die kompakte Tabelle steht in [MIGRATION-2.0.md](MIGRATION-2.0.md) (als Daten: [migration-2.0.json](migration-2.0.json)).

## English

pinn. started as a German project. Since **1.193.0** every function, variable and constant of the core has an English name, and all comments are in English. A few kinds of names are still German on purpose, because changing them would break existing installations, devices or add-ons:

- ~~database collections and record fields~~ – since **2.0.0** they have English names too (tables below). The update renames them on the first start, all data stays,
- ~~API routes~~ – since **2.0.0** the routes of the core have English addresses (table below). Every former address keeps working and
  answers as before (`pb_hooks/pinn-routes.js`) – app windows open during the update, older add-ons, shortcuts and calendar subscriptions
  use them. Routes of add-ons (e.g. `/api/pinn/ortung/…` for the Traccar Client) follow with the add-ons,
- **add-on IDs and storage keys** (`localStorage`, settings) – ~~area names~~ are English since **2.0.0** (table below),
- what the **routes send to the app and receive from it**: since stage E1 of 2.0 the area names, the fixed values (roles, levels, kinds …)
  and the keys of stored data (push and design settings, dashboard background, `housing`) are English; other object keys such as `fehler`,
  `bereiche`, `stand` stay German until stage E2. Through a former address – or without the header `X-Pinn-Api: 2` that the app of 2.0
  sends – the server answers with the former names (`pb_hooks/pinn-former.js`),
- ~~file names~~ – since **2.0.0** the files of the core have English names too (`js/tasks.js` instead of `js/aufgaben.js`, `pb_hooks/pinn-time.js` instead of `pinn-zeit.js`, `pinn-maintenance.sh` instead of `pinn-wartung.sh` …). The old paths of the server modules and of `pinn-wartung.sh` stay as small forwarding files for add-ons and older containers,
- the **German texts** that were stored as data before 2.0.0 (standard category names and the like, shown through `i18nT`). Names the
  server gives itself are English since 2.0.0 (see "Stored values" below).

This page translates them. The last part lists the former German names of functions and variables that older add-ons may still use – they keep working (`pb_public/js/oldnames.js` on the client, an alias block at the end of each server module), but new code always uses the English names.

### Words you will meet

| German | English |
|---|---|
| `abmelden` | sign out |
| `abstimmung` | poll |
| `adresse` | address |
| `alarm` | alarm, alert |
| `anmeldung`, `anmelden` | sign-in, sign in |
| `ansicht`, `ansichten` | view, views |
| `aufgabe`, `aufgaben` | task, tasks |
| `ausblick` | outlook (weekly / monthly preview) |
| `ausgabe`, `ausgaben` | expense, expenses |
| `ausleihe` | loans (lent and borrowed things) |
| `banner` | banner (header picture) |
| `benutzer` | user (profile, the PocketBase auth collection) |
| `bereich`, `bereiche` | area, areas (one record per family and topic, see below) |
| `bild`, `bilder` | image, images |
| `buchung` | booking, transaction |
| `dashboard` | family dashboard (shared tablet) |
| `datei`, `dateien` | file, files |
| `daten` | data |
| `dienstplan`, `dienste` | shift roster, shifts |
| `dokument`, `dokumente` | document, documents |
| `einkauf` | shopping |
| `einkaufsliste` | shopping list |
| `einrichtung`, `einrichten` | setup, set up |
| `einstellungen` | settings |
| `eintrag`, `einträge` | entry, entries |
| `erweiterung`, `erweiterungen` | add-on, add-ons |
| `essen`, `essensplan` | meal, meal plan |
| `export`, `exportieren` | data export |
| `fahrzeug`, `fahrzeuge` | vehicle, vehicles |
| `familie`, `familien` | family, families |
| `farbe`, `farben` | colour, colours |
| `fehler`, `fehlerprotokoll` | error, error log |
| `feiertage`, `ferien` | public holidays, school holidays |
| `finanzen` | finances |
| `formfenster` | form window (shared popup) |
| `garten` | garden |
| `geburtstag`, `geburtstage` | birthday, birthdays |
| `gerät`, `geräte` | device, devices |
| `gesundheit` | health |
| `glocke` | bell (notification centre) |
| `hauptadmin` | main admin (the first account of an installation) |
| `haushalt` | household (chores) |
| `haustiere` | pets |
| `heimweg` | way home |
| `hilfe` | help |
| `hinweis`, `hinweise` | notice, notices (shown in the bell) |
| `kachel`, `kacheln` | tile, tiles (overview) |
| `kalender` | calendar |
| `kalender_konten` | calendar accounts (per profile) |
| `karte` | map; also card |
| `kasse`, `kassen` | fund, funds (shared money pots, "Funds" in the app) |
| `kassenbon` | receipt (e-receipt) |
| `kategorie` | category |
| `ki` | AI |
| `kind`, `kinder` | child, children (kids' page) |
| `kinderschutz`, `kindersicherung` | child lock |
| `konto` | account |
| `kurs`, `kurse` | price, prices (securities) |
| `kurzbefehle` | shortcuts |
| `laden`, `läden` | shop, shops |
| `liste`, `listen` | list, lists |
| `menüleiste` | menu bar (bottom navigation) |
| `menüsperre` | menu lock |
| `mitglied`, `mitglieder` | member, members (family member) |
| `mitteilungen` | notifications (push) |
| `müll`, `müllkalender` | waste, waste collection calendar |
| `netz` | network |
| `notfall`, `notfallpass` | emergency, emergency card |
| `ort`, `orte` | place, places |
| `ortung` | location (sharing) |
| `packliste` | packing list |
| `pinnwand` | pinboard |
| `profil` | profile |
| `protokoll` | log (admin error log) |
| `rezept`, `rezepte` | recipe, recipes |
| `rückblick` | year in review |
| `schnittstelle` | interface (add-on API) |
| `schule` | school & day care |
| `sicherheit` | security (Home Assistant sensors) |
| `sicherung`, `sicherungen` | backup, backups |
| `sitzung`, `sitzungen` | session, sessions (signed-in devices) |
| `sparen` | savings |
| `speichern` | save |
| `sprache`, `sprachen` | language, languages; voice control (add-on "sprache") |
| `stammladen` | main shop |
| `suche` | search |
| `symbole` | icons (line symbols) |
| `taschengeld` | pocket money |
| `termin`, `termine` | event, events |
| `übersicht` | overview (start page) |
| `verlauf` | history |
| `vertrag`, `verträge` | contract, contracts |
| `vorlage`, `vorlagen` | template, templates |
| `vorrat` | pantry |
| `wetter` | weather |
| `wohnform` | living type (family or flat share) |
| `wohnort` | home location |
| `zeit` | time |
| `zeitrad` | time wheel (date/time picker) |
| `zugang`, `zugänge` | access, credentials |
| `zuhause` | home (house, flat, garden) |
| `zurücktaste` | back button |
| `zustand` | state |

### Database collections

Since 2.0.0 (former name → new name). Collections of add-ons keep their names for now.

| Former name | New name | What it holds |
|---|---|---|
| `benutzer` | `profiles` | profiles (PocketBase auth collection) |
| `familien` | `families` | families |
| `familien_daten` | `family_data` | former family data block (kept for old installations) |
| `familien_bereiche` | `family_areas` | family data by area (recipes, shopping, members …) |
| `rezept_bilder` | `recipe_images` | recipe images |
| `oeffentliche_rezepte` | `public_recipes` | public recipes shared between families |
| `protokoll` | `error_log` | admin error log |
| `sitzungen` | `sessions` | signed-in devices |
| `dashboard_geraete` | `dashboard_devices` | family dashboard devices |
| `dashboard_hintergruende` | `dashboard_backgrounds` | dashboard backgrounds |
| `push_abos` | `push_subscriptions` | push subscriptions |
| `push_nachrichten` | `push_messages` | push messages |
| `hinweise` | `notices` | notices of the bell |
| `apple_zugaenge` | `apple_credentials` | Apple (iCloud) credentials of a family |
| `google_zugaenge` | `google_credentials` | Google credentials of a family |
| `kalender_konten` | `calendar_accounts` | calendar accounts per profile |
| `kalender_eigene` | `calendars` | own calendars |
| `kalender_termine` | `calendar_events` | events of own calendars |
| `aufgaben` | `tasks` | tasks |
| `haushalt_verlauf` | `household_history` | household history (who did what) |
| `ausgaben` | `expenses` | expenses |
| `finanz_dokumente` | `finance_documents` | documents of finances |
| `kassen` | `funds` | funds |
| `dokumente` | `documents` | documents |
| `kurse` | `quotes` | prices of securities |
| `pinnwand_bilder` | `pinnwand_bilder` | pinboard images |
| `muellkalender` | `waste_calendars` | waste collection calendar |
| `ortung` | `ortung` | locations |
| `smarthome_zugaenge` | `smarthome_credentials` | smart home credentials |
| `sprache_zugaenge` | `sprache_zugaenge` | voice control access |
| `zuhause` | `residence` | home location, weather, holidays |
| `pinn_schema` | `pinn_schema` | database version (migrations) |

### Database fields

Since 2.0.0 every field with a German name has an English one, the same in every collection (former → new):

`abgerufen` → `fetched` · `abo` → `subscription` · `alle` → `all_members` · `altbestand` → `legacy` · `altbestand_stufe` → `legacy_level` · `an` → `recipients` · `anzahl` → `count` · `art` → `kind` · `artikel` → `item` · `aufgabe` → `task` · `aufteilen` → `split_costs` · `aufteilung` → `split` · `aussteller` → `issuer` · `behoben` → `fixed` · `benutzer` → `profile` · `bereich` → `area` · `besitzer` → `owner` · `betrag` → `amount` · `bezahlt_von` → `paid_by` · `bezug` → `reference` · `bild` → `image` · `bild_id` → `image_id` · `bis` → `until` · `datei` → `file` · `dateien` → `files` · `daten` → `data` · `datum` → `date` · `design_einstellungen` → `design_settings` · `eigenname` → `custom_name` · `eintraege` → `entries` · `erinnern` → `remind` · `erinnerung` → `reminder` · `erledigt` → `done` · `erledigt_am` → `done_at` · `erledigt_von` → `done_by` · `erstellt_von` → `created_by` · `extern` → `external` · `extern_name` → `external_name` · `faellig` → `due` · `familie` → `family` · `farbe` → `color` · `fehler` → `error` · `gaeste` → `guests` · `garantie_bis` → `warranty_until` · `geaendert_von` → `changed_by` · `gebunden` → `bound` · `geheimnis` → `secret` · `geraet` → `device` · `geraet_id` → `device_id` · `geteilt` → `shared` · `gewaehrleistung_bis` → `statutory_warranty_until` · `groesse` → `size` · `gueltig_bis` → `valid_until` · `haushalt` → `household` · `herkunft` → `origin` · `kalender` → `calendar` · `kasse` → `fund` · `kategorie` → `category` · `kaufdatum` → `purchase_date` · `kennung` → `device_cookie` · `konto` → `account` · `kurs` → `price` · `kurs_datum` → `price_date` · `laden` → `shop` · `liste` → `list` · `meldung` → `message` · `merkmal` → `device_hash` · `mitglied` → `member` · `mitglieder` → `members` · `notiz` → `note` · `notizen` → `notes` · `nur_lesen` → `read_only` · `passwort` → `password` · `push_einstellungen` → `push_settings` · `quelle` → `source` · `regel` → `rule` · `rezept_id` → `recipe_id` · `rolle` → `role` · `schluessel` → `key` · `sicherung` → `backup` · `sicherung_tag` → `backup_day` · `sichtbar` → `visible` · `stand` → `revision` · `stil` → `style` · `stufe` → `level` · `systemrechte` → `system_rights` · `titel` → `title` · `typ` → `type` · `verlauf` → `history` · `verlauf_ab` → `history_from` · `verlauf_geprueft` → `history_checked` · `verpasst` → `missed` · `versuch` → `attempt` · `von` → `time_from` · `vortag` → `prev_close` · `waehrung` → `currency` · `wer` → `who` · `ziel` → `target` · `zuletzt` → `last_seen` · `zustaendig` → `assignee`

### Areas (`family_areas`, field `area`; until 2.0.0 `familien_bereiche`, `bereich`)

English since 2.0.0. Server functions take either name (`pinn-former.js` `area()`), add-on manifests from before 2.0 (`data.areas`) keep
working; the app still gets the former names until stage E.

| Area | Former name | What it holds |
|---|---|---|
| `recipes` | `rezepte` | recipes |
| `meal_plan` | `essensplan` | meal plan |
| `shopping` | `einkauf` | shopping |
| `pantry` | `vorrat` | pantry |
| `pinboard` | `pinnwand` | pinboard |
| `lists` | `listen` | family lists |
| `school` | `schule` | school & day care |
| `pets` | `haustiere` | pets |
| `loans` | `ausleihe` | loans |
| `polls` | `abstimmung` | event polls |
| `home` | `zuhause` | home maintenance |
| `members` | `mitglieder` | members |
| `emergency` | `notfall` | emergency cards |
| `settings` | `einstellungen` | family settings (key `housing`, until 2.0.0 `wohnform`: `family` / `shared_flat`, until 2.0.0 `familie` / `wg`) |
| `tasks` | `aufgaben` | task settings |
| `household` | `haushalt` | household (rooms, bins, devices) |
| `calendar` | `kalender` | calendar settings |

### Stored values (since 2.0.0)

| Collection, field | Former → new |
|---|---|
| `profiles.role` | `hauptadmin` → `main_admin` · `mitglied` → `member` · `gast` → `guest` (`admin` stays; rules compare the new values) |
| `error_log.level` | `fehler` → `error` · `warnung` → `warning` (`info` stays) |
| `error_log.area` | `muell` → `waste` · `anmeldung` → `sign_in` · `sicherheit` → `security` |
| `funds.kind` | `haushalt` → `household` · `privat` → `private` · `gemeinsam` → `shared` · `familie` → `family` |
| `household_history.status` | `erledigt` → `done` · `offen` → `open` · `uebersprungen` → `skipped` · `verpasst` → `missed` |
| `banner_images.kind` | `klassisch` → `classic` · `bild` → `image` (`standard` stays) |
| `dashboard_backgrounds.style` | `{ art, farbe, verlauf, abdunkeln }` → `{ kind, color, gradient, dim }`; kinds `farbe` → `color` · `verlauf` → `gradient` · `bild` → `image` |

Keys of stored JSON data (former → new; the modules read both):

- `profiles.push_settings`: `termine` → `events` · `vorlauf` → `lead` · `ohneZuweisung` → `unassigned` · `tagesuebersicht` → `dailySummary` ·
  `uhrzeit` → `summaryTime` · `tagesHaushalt` → `dailyHousehold` · `zuweisungen` → `assignments` · `alleErledigt` → `allDone` ·
  `kindAufgabe` → `kidTask` · `kindAlle` → `kidAllDone` · `pwAlle` → `boardAll` · `pwMich` → `boardMe` · `pwAntworten` → `boardReplies` ·
  `pwErinnerung` → `boardReminder` · `vorrat` → `pantry` · `muell` → `waste` · `muellZeit` → `wasteTime`
- `profiles.design_settings`: `werte` → `values` · `stand` → `revision`
- `waste_calendars.data`: `quelle` → `source` (`art` → `kind`, `datei` → `file`, `anbieter` → `provider`, `titel` → `title`, `adresse` → `address`,
  `dateiname` → `fileName`) · `termine` → `events` · `arten` → `kinds` (`farbe` → `color`, `anzahl` → `count`) · `ausgeblendet` → `hidden` ·
  `anzeigen` → `show` · `stand` → `revision` · `geprueft` → `checked` · `fehler` → `error` · `von` → `by`
- `sos_alarms.data`: `alarme` → `alarms` (`geraet` → `device`, `zeit` → `time`, `letzte` → `last`, `adresse` → `address`, `quelle` → `source`,
  `anzahl` → `count`, `meldungen` → `reports`, `ende` → `end` with `zeit` → `time`, `wer` → `who`, `von` → `by`)
- `residence.data`: `titel` → `title` · `zusatz` → `addition` · `adresse` → `address` · `ort` → `city` · `plz` → `postcode` · `land` → `country` ·
  `bundesland` → `state` · `bundeslandName` → `stateName` · `kalender` → `calendar` (`feiertage` → `holidays`, `ferien` → `schoolHolidays`) ·
  `von` → `by` · `stand` → `revision`
- `smarthome_credentials.data`: `abruf` → `fetched` · `abrufAnzahl` → `fetchCount` · `belegt` → `busy` (`bis` → `until`, `aktion` → `action`) ·
  `schlange` → `queue` (`versuche` → `attempts`) · `pflanzen` → `plants` · `aus` → `off` · `haLauf` → `haRun` · `haFehler` → `haErrors`;
  field `ha`: `ort` → `location`

Names pinn. gives itself are English since 2.0.0 and are translated in the app (`js/standardnames.js`): titles of automatic household tasks
(`"🗑️ Take out General waste: Kitchen"`, before `"🗑️ Restmüll rausbringen: Küche"`; `pinn-textcore.js` `taskTitle` knows both spellings),
`Household fund`, `Fund`, `Private`, `Family` (funds), `Waste calendar`, the stand-ins `Cleaning` and `Unknown`.

### API routes (since 2.0.0)

The former address works as well and answers like before 2.0.0 (`pb_hooks/pinn-routes.js`). Routes that were English already
(`/api/pinn/login`, `/api/pinn/design`, `/api/pinn/banner`, `/api/create-calendar-event` …) keep their address.

| New address | Former address |
|---|---|
| `/api/pinn/addons` | `/api/pinn/erweiterungen` |
| `/api/pinn/addons/auto` | `/api/pinn/erweiterungen/auto` |
| `/api/pinn/addons/delete-data` | `/api/pinn/erweiterungen/daten-loeschen` |
| `/api/pinn/addons/error` | `/api/pinn/erweiterungen/fehler` |
| `/api/pinn/addons/load` | `/api/pinn/erweiterungen/laden` |
| `/api/pinn/addons/private` | `/api/pinn/erweiterungen/privat` |
| `/api/pinn/addons/private-check` | `/api/pinn/erweiterungen/privat-pruefen` |
| `/api/pinn/addons/restore` | `/api/pinn/erweiterungen/wiederherstellen` |
| `/api/pinn/addons/revert` | `/api/pinn/erweiterungen/zurueck` |
| `/api/pinn/addons/switch` | `/api/pinn/erweiterungen/schalten` |
| `/api/pinn/addons/update` | `/api/pinn/erweiterungen/aktualisieren` |
| `/api/pinn/ai/meter` | `/api/pinn/ki/zaehler` |
| `/api/pinn/ai/package` | `/api/pinn/ki/packung` |
| `/api/pinn/ai/parent-letter` | `/api/pinn/ki/elternbrief` |
| `/api/pinn/ai/recipe` | `/api/pinn/ki/rezept` |
| `/api/pinn/ai/status` | `/api/pinn/ki/status` |
| `/api/pinn/ai/timetable` | `/api/pinn/ki/stundenplan` |
| `/api/pinn/apple/access` | `/api/pinn/apple-zugang` |
| `/api/pinn/apple/access/delete` | `/api/pinn/apple-zugang/loeschen` |
| `/api/pinn/apple/status` | `/api/pinn/apple-status` |
| `/api/pinn/areas` | `/api/pinn/bereiche` |
| `/api/pinn/areas/save` | `/api/pinn/bereiche/speichern` |
| `/api/pinn/banner/image` | `/api/pinn/banner/bild` |
| `/api/pinn/birthday` | `/api/pinn/geburtstag` |
| `/api/pinn/birthday/seen` | `/api/pinn/geburtstag/gesehen` |
| `/api/pinn/birthdays` | `/api/pinn/geburtstage` |
| `/api/pinn/birthdays/refresh` | `/api/pinn/geburtstage/aktualisieren` |
| `/api/pinn/calendar` | `/api/pinn/kalender` |
| `/api/pinn/calendar/accounts` | `/api/pinn/kalender/konten` |
| `/api/pinn/calendar/accounts/apple` | `/api/pinn/kalender/konten/apple` |
| `/api/pinn/calendar/accounts/caldav` | `/api/pinn/kalender/konten/caldav` |
| `/api/pinn/calendar/accounts/disconnect` | `/api/pinn/kalender/konten/trennen` |
| `/api/pinn/calendar/accounts/google-client` | `/api/pinn/kalender/konten/google-client` |
| `/api/pinn/calendar/accounts/google/start` | `/api/pinn/kalender/konten/google/start` |
| `/api/pinn/calendar/accounts/list` | `/api/pinn/kalender/konten/liste` |
| `/api/pinn/calendar/accounts/selection` | `/api/pinn/kalender/konten/auswahl` |
| `/api/pinn/calendar/own` | `/api/pinn/kalender/eigene` |
| `/api/pinn/calendar/own/delete` | `/api/pinn/kalender/eigene/loeschen` |
| `/api/pinn/calendar/own/save` | `/api/pinn/kalender/eigene/speichern` |
| `/api/pinn/contracts/check` | `/api/pinn/vertraege/pruefen` |
| `/api/pinn/dashboard/activate` | `/api/pinn/dashboard/aktivieren` |
| `/api/pinn/dashboard/background` | `/api/pinn/dashboard/hintergrund` |
| `/api/pinn/dashboard/background-image` | `/api/pinn/dashboard/hintergrund-bild` |
| `/api/pinn/dashboard/device-remove` | `/api/pinn/dashboard/geraet-entfernen` |
| `/api/pinn/dashboard/devices` | `/api/pinn/dashboard/geraete` |
| `/api/pinn/dashboard/pin-check` | `/api/pinn/dashboard/pin-pruefen` |
| `/api/pinn/dashboard/pin-remove` | `/api/pinn/dashboard/pin-entfernen` |
| `/api/pinn/dashboard/profiles` | `/api/pinn/dashboard/profile` |
| `/api/pinn/documents/check` | `/api/pinn/dokumente/pruefen` |
| `/api/pinn/errorlog` | `/api/pinn/protokoll` |
| `/api/pinn/errorlog/clear` | `/api/pinn/protokoll/leeren` |
| `/api/pinn/errorlog/short` | `/api/pinn/protokoll/kurz` |
| `/api/pinn/export/collection` | `/api/pinn/export/sammlung` |
| `/api/pinn/export/file` | `/api/pinn/export/datei` |
| `/api/pinn/export/overview` | `/api/pinn/export/uebersicht` |
| `/api/pinn/families` | `/api/pinn/familien` |
| `/api/pinn/families/create` | `/api/pinn/familien/create` |
| `/api/pinn/families/delete` | `/api/pinn/familien/delete` |
| `/api/pinn/families/rename` | `/api/pinn/familien/rename` |
| `/api/pinn/family` | `/api/pinn/familie` |
| `/api/pinn/finance` | `/api/pinn/finanzen` |
| `/api/pinn/finance/delete` | `/api/pinn/finanzen/loeschen` |
| `/api/pinn/finance/save` | `/api/pinn/finanzen/speichern` |
| `/api/pinn/funds` | `/api/pinn/kassen` |
| `/api/pinn/funds/backup` | `/api/pinn/kassen/sicherung` |
| `/api/pinn/funds/delete` | `/api/pinn/kassen/loeschen` |
| `/api/pinn/funds/diagnosis` | `/api/pinn/kassen/diagnose` |
| `/api/pinn/funds/leave` | `/api/pinn/kassen/verlassen` |
| `/api/pinn/funds/rescue` | `/api/pinn/kassen/retten` |
| `/api/pinn/funds/save` | `/api/pinn/kassen/speichern` |
| `/api/pinn/funds/settings` | `/api/pinn/kassen/einstellungen` |
| `/api/pinn/google/delete` | `/api/pinn/google/loeschen` |
| `/api/pinn/google/status` | `/api/pinn/google-status` |
| `/api/pinn/map/search` | `/api/pinn/ortung/suche` |
| `/api/pinn/map/tile/{z}/{x}/{y}` | `/api/pinn/ortung/kachel/{z}/{x}/{y}` |
| `/api/pinn/network/check` | `/api/pinn/netz/pruefen` |
| `/api/pinn/notices` | `/api/pinn/hinweise` |
| `/api/pinn/outlook` | `/api/pinn/ausblick` |
| `/api/pinn/outlook/push` | `/api/pinn/ausblick/push` |
| `/api/pinn/outlook/seen` | `/api/pinn/ausblick/gesehen` |
| `/api/pinn/pantry/barcode` | `/api/pinn/vorrat/barcode` |
| `/api/pinn/pantry/check` | `/api/pinn/vorrat/pruefen` |
| `/api/pinn/push/due` | `/api/pinn/push/faellige` |
| `/api/pinn/push/fetch` | `/api/pinn/push/abholen` |
| `/api/pinn/push/key` | `/api/pinn/push/schluessel` |
| `/api/pinn/push/kids-page` | `/api/pinn/push/kinderseite` |
| `/api/pinn/push/settings` | `/api/pinn/push/einstellungen` |
| `/api/pinn/push/subscription` | `/api/pinn/push/abo` |
| `/api/pinn/push/subscription-delete` | `/api/pinn/push/abo-loeschen` |
| `/api/pinn/push/subscription-renew` | `/api/pinn/push/abo-erneuern` |
| `/api/pinn/quotes` | `/api/pinn/kurse` |
| `/api/pinn/recipes/public` | `/api/pinn/rezepte/oeffentlich` |
| `/api/pinn/residence` | `/api/pinn/zuhause` |
| `/api/pinn/residence/address` | `/api/pinn/zuhause/adresse` |
| `/api/pinn/residence/holidays` | `/api/pinn/zuhause/ferien` |
| `/api/pinn/residence/options` | `/api/pinn/zuhause/optionen` |
| `/api/pinn/residence/remove` | `/api/pinn/zuhause/entfernen` |
| `/api/pinn/residence/search` | `/api/pinn/zuhause/suche` |
| `/api/pinn/residence/travel-weather` | `/api/pinn/zuhause/reisewetter` |
| `/api/pinn/residence/weather` | `/api/pinn/zuhause/wetter` |
| `/api/pinn/residence/weather-day` | `/api/pinn/zuhause/wetter-tag` |
| `/api/pinn/sessions` | `/api/pinn/sitzungen` |
| `/api/pinn/sessions/device` | `/api/pinn/sitzungen/geraet` |
| `/api/pinn/sessions/logout` | `/api/pinn/sitzungen/abmelden` |
| `/api/pinn/sessions/logout-all` | `/api/pinn/sitzungen/alle-abmelden` |
| `/api/pinn/sessions/overview` | `/api/pinn/sitzungen/uebersicht` |
| `/api/pinn/sessions/rename` | `/api/pinn/sitzungen/umbenennen` |
| `/api/pinn/sessions/unlock` | `/api/pinn/sitzungen/entsperren` |
| `/api/pinn/setup` | `/api/pinn/einrichtung` |
| `/api/pinn/setup/finish` | `/api/pinn/einrichtung/abschliessen` |
| `/api/pinn/setup/open` | `/api/pinn/einrichtung/offen` |
| `/api/pinn/setup/restart` | `/api/pinn/einrichtung/neustart` |
| `/api/pinn/setup/save` | `/api/pinn/einrichtung/speichern` |
| `/api/pinn/setup/test` | `/api/pinn/einrichtung/test` |
| `/api/pinn/smart/automatic` | `/api/pinn/smart/automatik` |
| `/api/pinn/smart/ha/connect` | `/api/pinn/smart/ha/verbinden` |
| `/api/pinn/smart/ha/disconnect` | `/api/pinn/smart/ha/trennen` |
| `/api/pinn/smart/ha/entities` | `/api/pinn/smart/ha/entitaeten` |
| `/api/pinn/smart/ha/execute` | `/api/pinn/smart/ha/ausfuehren` |
| `/api/pinn/smart/ha/state` | `/api/pinn/smart/ha/zustand` |
| `/api/pinn/smart/ha/vacuum` | `/api/pinn/smart/ha/sauger` |
| `/api/pinn/smart/reported` | `/api/pinn/smart/gemeldet` |
| `/api/pinn/smart/set-up` | `/api/pinn/smart/einrichten` |
| `/api/pinn/smart/turn-off` | `/api/pinn/smart/ausschalten` |
| `/api/pinn/sos` | `/api/pinn/ortung/sos` |
| `/api/pinn/sos/end` | `/api/pinn/ortung/sos-ende` |
| `/api/pinn/sos/trigger` | `/api/pinn/ortung/sos-ausloesen` |
| `/api/pinn/system/backup` | `/api/pinn/system/sichern` |
| `/api/pinn/system/permissions` | `/api/pinn/system/rechte` |
| `/api/pinn/system/restore` | `/api/pinn/system/wiederherstellen` |
| `/api/pinn/tasks` | `/api/pinn/aufgaben` |
| `/api/pinn/tasks/delete` | `/api/pinn/aufgaben/loeschen` |
| `/api/pinn/tasks/done` | `/api/pinn/aufgaben/erledigt` |
| `/api/pinn/tasks/household-now` | `/api/pinn/aufgaben/haushalt-jetzt` |
| `/api/pinn/tasks/reward` | `/api/pinn/aufgaben/belohnung` |
| `/api/pinn/tasks/save` | `/api/pinn/aufgaben/speichern` |
| `/api/pinn/tasks/statistics` | `/api/pinn/aufgaben/statistik` |
| `/api/pinn/time` | `/api/pinn/zeit` |
| `/api/pinn/users/create-guest` | `/api/pinn/users/create-gast` |
| `/api/pinn/waste` | `/api/pinn/muell` |
| `/api/pinn/waste/apply` | `/api/pinn/muell/uebernehmen` |
| `/api/pinn/waste/file` | `/api/pinn/muell/datei` |
| `/api/pinn/waste/options` | `/api/pinn/muell/optionen` |
| `/api/pinn/waste/refresh` | `/api/pinn/muell/aktualisieren` |
| `/api/pinn/waste/remove` | `/api/pinn/muell/entfernen` |
| `/api/pinn/waste/search` | `/api/pinn/muell/suche` |

### Keys of answers and requests (since 2.0.0)

Answers of the server and requests of the app use English object keys. ONE table (`pb_hooks/pinn-apikeys.js` = `pb_public/js/apikeys.js`):
the server accepts the former key in every request, answers through a former address also carry the former keys, and in the
browser `apiFetch` adds the former keys as hidden getters, so add-ons not adapted to 2.0 keep working. Below `data`, `values`,
`settings`, `manifest`, `records` … (user data) nothing is renamed. The answers of the AI (`/api/pinn/ai/…`) have their own
English keys (`reading`, `packSize`, `lessons`, `closures` …; former ones in `pb_hooks/pinn-former.js` DATA `ai*`).
Since stage E2b also the waste calendar, SOS, residence/weather/holidays and smart home (see the next table for the few keys
whose former name the table uses elsewhere). Values stay as they were until stage F (waste kinds, `"klima"`/`"prognose"`,
`"start"`/`"abhaken"` …).

| New key | Former key |
|---|---|
| `account` | `konto` |
| `accounts` | `konten` |
| `accuracy` | `genau` |
| `action` | `aktion` |
| `actions` | `aktionen` |
| `active` | `aktiv` |
| `addition` | `zusatz` |
| `address` | `adresse` |
| `ai` | `ki` |
| `all` | `alle` |
| `allDone` | `alleErledigt` |
| `allowed` | `darf` |
| `allowedHosts` | `erlaubt` |
| `applied` | `uebernommen` |
| `area` | `bereich` |
| `areas` | `bereiche` |
| `available` | `verfuegbar` |
| `background` | `hintergrund` |
| `backup` | `sicherung` |
| `backups` | `sicherungen` |
| `battery` | `akku` |
| `bound` | `gebunden` |
| `brand` | `marke` |
| `busy` | `belegt` |
| `busyWith` | `belegtMit` |
| `calendars` | `kalender` |
| `canEdit` | `darfAendern` |
| `catalog` | `katalog` |
| `categories` | `kategorien` |
| `category` | `kategorie` |
| `changed` | `geaendert` |
| `changes` | `aenderung` |
| `checked` | `geprueft` |
| `children` | `kinder` |
| `city` | `ort` |
| `clock` | `uhrzeit` |
| `collection` | `sammlung` |
| `collections` | `sammlungen` |
| `color` | `farbe` |
| `company` | `entsorger` |
| `complete` | `vollstaendig` |
| `configured` | `eingerichtet` |
| `connected` | `verbunden` |
| `count` | `anzahl` |
| `country` | `land` |
| `countsSince` | `zaehlerSeit` |
| `current` | `aktuell` |
| `current` | `dieses` |
| `current` | `jetzt` |
| `currentWithoutSession` | `aktuellOhneSitzung` |
| `customName` | `eigenname` |
| `data` | `daten` |
| `dataType` | `datentyp` |
| `date` | `datum` |
| `days` | `tage` |
| `delayed` | `verzoegert` |
| `deleted` | `geloescht` |
| `detected` | `erkannt` |
| `device` | `geraet` |
| `devices` | `geraete` |
| `direction` | `richtung` |
| `done` | `erledigt` |
| `end` | `ende` |
| `entities` | `entitaeten` |
| `entries` | `eintraege` |
| `error` | `fehler` |
| `events` | `termine` |
| `expense` | `ausgabe` |
| `expenses` | `ausgaben` |
| `exportedBy` | `exportiertVon` |
| `external` | `extern` |
| `externalName` | `externName` |
| `failedAttempts` | `fehlversuche` |
| `fallback` | `ersatz` |
| `families` | `familien` |
| `family` | `familie` |
| `familyGroup` | `familiengruppe` |
| `familyName` | `familienName` |
| `feels` | `gef` |
| `feelsMax` | `gefMax` |
| `feelsMin` | `gefMin` |
| `fetchCount` | `abrufAnzahl` |
| `fetched` | `abruf` |
| `field` | `feld` |
| `fields` | `felder` |
| `file` | `datei` |
| `fileName` | `dateiname` |
| `files` | `dateien` |
| `finished` | `fertig` |
| `first` | `erstes` |
| `fixed` | `behoben` |
| `folders` | `ordner` |
| `forecastUntil` | `bisVorhersage` |
| `found` | `gefunden` |
| `fresh` | `frisch` |
| `from` | `ab` |
| `from` | `von` |
| `fund` | `kasse` |
| `funds` | `kassen` |
| `gusts` | `boeen` |
| `haNetwork` | `haNetz` |
| `helperIp` | `hilfsIp` |
| `hidden` | `ausgeblendet` |
| `hint` | `hinweis` |
| `holidays` | `feiertage` |
| `home` | `zuhause` |
| `hours` | `stunden` |
| `householdFund` | `haushaltskasse` |
| `housing` | `wohnform` |
| `humidity` | `feuchte` |
| `image` | `bild` |
| `input` | `eingabe` |
| `installed` | `installiert` |
| `interface` | `karte` |
| `internal` | `intern` |
| `invalid` | `ungueltig` |
| `isDefault` | `standard` |
| `isSet` | `gesetzt` |
| `key` | `schluessel` |
| `kidsPage` | `kinderseite` |
| `kind` | `art` |
| `kinds` | `arten` |
| `language` | `sprache` |
| `last` | `letzte` |
| `last` | `letzter` |
| `lastSeen` | `zuletzt` |
| `latest` | `neueste` |
| `letter` | `brief` |
| `level` | `stufe` |
| `limitReached` | `genug` |
| `list` | `liste` |
| `lock` | `sperre` |
| `locked` | `gesperrt` |
| `mainAdmin` | `hauptadmin` |
| `maintenance` | `wartung` |
| `measures` | `masse` |
| `member` | `mitglied` |
| `members` | `mitglieder` |
| `message` | `meldung` |
| `meter` | `zaehler` |
| `mine` | `mein` |
| `missed` | `verpasst` |
| `missing` | `fehlt` |
| `model` | `modell` |
| `month` | `monat` |
| `network` | `netz` |
| `new` | `neu` |
| `newer` | `neuer` |
| `next` | `naechste` |
| `next` | `naechster` |
| `none` | `keine` |
| `noPlace` | `keinOrt` |
| `noSession` | `ohneSitzung` |
| `notes` | `notizen` |
| `notices` | `hinweise` |
| `notification` | `nachricht` |
| `notIncluded` | `nichtEnthalten` |
| `now` | `sofort` |
| `number` | `nummer` |
| `old` | `alt` |
| `omitted` | `ausgelassen` |
| `on` | `an` |
| `open` | `offen` |
| `options` | `optionen` |
| `origin` | `herkunft` |
| `orphaned` | `verwaist` |
| `outOfRange` | `ausserhalb` |
| `over` | `vorbei` |
| `own` | `eigene` |
| `own` | `eigenes` |
| `owner` | `besitzer` |
| `pack` | `packung` |
| `pages` | `seiten` |
| `parts` | `teile` |
| `password` | `passwort` |
| `past` | `vergangen` |
| `pending` | `ausstehend` |
| `places` | `einrichtungen` |
| `plants` | `pflanzen` |
| `postcode` | `plz` |
| `prerelease` | `vorab` |
| `prereleaseState` | `vorabStand` |
| `previous` | `vorher` |
| `private` | `privat` |
| `profiles` | `profile` |
| `provider` | `anbieter` |
| `pushOnly` | `nurPush` |
| `quantity` | `menge` |
| `queue` | `schlange` |
| `queued` | `eingereiht` |
| `quotes` | `kurse` |
| `rainHours` | `regenStd` |
| `rawType` | `rohtyp` |
| `readOnly` | `nurLesen` |
| `ready` | `bereit` |
| `reason` | `grund` |
| `recipe` | `rezept` |
| `recipeId` | `rezeptId` |
| `recipes` | `rezepte` |
| `record` | `datensatz` |
| `records` | `datensaetze` |
| `redirectUri` | `weiterleitung` |
| `removed` | `weg` |
| `required` | `pflicht` |
| `restart` | `neustart` |
| `restartNeeded` | `neustartNoetig` |
| `restored` | `wiederhergestellt` |
| `result` | `ergebnis` |
| `results` | `treffer` |
| `retired` | `abgebaut` |
| `revision` | `stand` |
| `rhythm` | `rhythmus` |
| `role` | `rolle` |
| `room` | `raum` |
| `rooms` | `raeume` |
| `roomsError` | `raeumeFehler` |
| `rules` | `regeln` |
| `run` | `lauf` |
| `runInfo` | `laufInfo` |
| `runtime` | `betrieb` |
| `same` | `gleich` |
| `saved` | `gespeichert` |
| `schoolClass` | `klasse` |
| `schoolHolidays` | `ferien` |
| `scope` | `umfang` |
| `seconds` | `sekunden` |
| `seen` | `gesehen` |
| `selection` | `auswahl` |
| `sensors` | `sensoren` |
| `sent` | `verschickt` |
| `sessions` | `sitzungen` |
| `shared` | `geteilt` |
| `shops` | `laeden` |
| `short` | `kurz` |
| `shortcut` | `kurzbefehl` |
| `show` | `anzeigen` |
| `showCounts` | `zahlenAnzeigen` |
| `showOpen` | `offenAnzeigen` |
| `signedOut` | `abgemeldet` |
| `since` | `seit` |
| `size` | `groesse` |
| `skipped` | `uebersprungen` |
| `source` | `quelle` |
| `sources` | `quellen` |
| `speed` | `tempo` |
| `stars` | `sterne` |
| `started` | `gestartet` |
| `state` | `bundesland` |
| `state` | `zustand` |
| `stateName` | `bundeslandName` |
| `step` | `schritt` |
| `street` | `strasse` |
| `style` | `stil` |
| `sun` | `sonne` |
| `superseded` | `ueberholt` |
| `systemRights` | `systemrechte` |
| `target` | `ziel` |
| `task` | `aufgabe` |
| `tasks` | `aufgaben` |
| `temperature` | `temperatur` |
| `time` | `zeit` |
| `timetable` | `stundenplan` |
| `title` | `titel` |
| `today` | `heute` |
| `tooOld` | `zuAlt` |
| `transitions` | `wechsel` |
| `type` | `typ` |
| `uncertain` | `unsicher` |
| `unchanged` | `unveraendert` |
| `unit` | `einheit` |
| `until` | `bis` |
| `usedBy` | `fuer` |
| `user` | `benutzer` |
| `value` | `wert` |
| `values` | `werte` |
| `waiting` | `wartend` |
| `warning` | `warnung` |
| `warnings` | `warnungen` |
| `wasOn` | `hatte` |
| `waste` | `muell` |
| `water` | `wasser` |
| `waysHome` | `heimwege` |
| `week` | `woche` |
| `weeks` | `wochen` |
| `where` | `wo` |
| `who` | `wer` |
| `withDeps` | `mit` |
| `wrong` | `falsch` |
| `year` | `jahr` |
| `years` | `jahre` |
| `zoneOnly` | `nurZone` |

#### Keys of single answers (since 2.0.0, stage E2b)

A few former keys of these modules meant something else than the same key in the table above. The module passes its own
map to `withFormer`/`formerGetters` (third argument), so the former address still answers with them:

| Answer | New key | Former key |
|---|---|---|
| waste calendar (`/api/pinn/waste`) | `calendar` | `kalender` |
| waste calendar, source of a file | value `kind: "file"` | value `art: "datei"` |
| SOS (`/api/pinn/sos`) | `now` | `jetzt` |
| SOS, all-clear | `end.by` | `ende.von` |
| residence (`/api/pinn/residence`) | `calendar` | `kalender` |
| weather, day rows | `sunrise`, `sunset` | `auf`, `unter` |
| weather of a day, hours | `isDay` | `tag` |
| holiday weather | `forecastError` | `fehler` |
| smart home status | `ha.location` | `ha.ort` |
| Apple shortcut (`/api/pinn/smart/automatic`) | always both names | `aktionen`, `kurzbefehl`, `eingabe` … |
| dashboard, waste chips | `waste[].color` | `muell[].farbe` |

Server modules that add-ons call directly hand out English objects with the former keys as hidden getters
(`pinn-residence.js` `get()`, `weather()`; `pinn-sos.js` `activeBrief()`, `emergencyCallFor()`) and accept both names
(`pinn-sos.js` `trigger()`, `addTest()`; `pinn-waste.js`, `pinn-residence.js` request bodies).

### Query parameters and headers (since 2.0.0, stage E2b)

`pb_hooks/pinn-params.js`: the former names keep working at every address.

| New | Former |
|---|---|
| `?family=` | `?familie=` |
| `?key=` | `?schluessel=` |
| `?area=` | `?bereich=` |
| `?language=` | `?sprache=` |
| `?check=` | `?pruefen=` |
| `?prerelease=` | `?vorab=` |
| `?collection=` | `?sammlung=` |
| `?record=` | `?datensatz=` |
| `?revision=` | `?stand=` |
| `?days=` | `?tage=` |
| `?year=` | `?jahr=` |
| `?user=` | `?benutzer=` |
| `?wide=` | `?weit=` |
| header `X-Pinn-Device` | `X-Pinn-Geraet` |
| header `X-Pinn-Device-Id` | `X-Pinn-Geraet-Id` |
| header `X-Pinn-Signed-Out` (the server sends both) | `X-Pinn-Abgemeldet` |

### Device storage (since 2.0.0, stage F1)

Keys of `localStorage` / `sessionStorage`. `pb_public/js/storagemove.js` moves them on every start (the former key is removed,
an existing English one wins) and turns stored objects into their English form (`familie` → `family`, funds `art` → `kind`,
expenses `kasse` → `fund`, notices `art, ziel, typ, wer, mitglied, titel, anzahl, eintraege, zeit` → `kind, target, type, who,
member, title, count, entries, time`, banners `art, stand, bild` → `kind, revision, image`, outlook `woche, monat, offen` →
`week, month, open`, outbox `neu` → `new`). Keys whose name stays: `pinn.region`, `pinn.design.<profile>`, `pinn.dashboard`,
`pinn.dashBg`, `pinn.banner`, `pinn.outbox`, `pinn.icsCache`, `pinn.profileCache`, `pinn.sessionOnly`, `pinn.savedFamilies` … .
IndexedDB: `pinn-dokumente`/`ausgang` → `pinn-documents`/`outbox` (taken over), `pinn-geburtstage` → `pinn-birthdays`,
store `hintergrund` → `background` (key `bild` → `image`) in `pinn-dashboard`. Cache Storage: `pinn-daten` → `pinn-data`,
`pinn-bilder-v1` → `pinn-images-v1`. App models with hidden former getters for add-ons: `birthdayData` (`liste`, `geladen` …),
`funds[].art`, expenses `kasse`.

| New | Former |
|---|---|
| `pinn.language` | `pinn.sprache` |
| `pinn.language.reload` | `pinn.sprache.reload` |
| `pinn.languages.all` | `pinn.sprachen.alle` |
| `pinn.livingType` | `pinn.wohnform` |
| `pinn.livingType.reload` | `pinn.wohnform.reload` |
| `pinn.schoolHolidays` | `pinn.schulferien` |
| `pinn.menuLock` | `pinn.menuesperre` |
| `pinn.menuLock.away` | `pinn.menuesperre.weg` |
| `pinn.resume` | `pinn.fortsetzen` |
| `pinn.receipt.pantry` | `pinn.kassenbon.vorrat` |
| `pinn.finance.documents` | `pinn.finanzen.dokumente` |
| `pinn.finance.queue` | `pinn.finanzen.queue` |
| `pinn.finance.cache` | `pinn.finanzen.cache` |
| `pinn.finance.tab` | `pinn.finanzen.tab` |
| `pinn.sosSeen` | `pinn.sosGesehen` |
| `pinn.tripWeather` | `pinn.reisewetter` |
| `pinn.areas` | `pinn.bereiche` |
| `pinn.areas.pending` | `pinn.bereiche.offen` |
| `pinn.documents` | `pinn.dokumente` |
| `pinn.help.mode` | `pinn.hilfe.modus` |
| `pinn.deviceId` | `pinn.geraetId` |
| `pinn.pushWanted` | `pinn.pushGewuenscht` |
| `pinn.pushSettings` | `pinn.pushEinstellungen` |
| `pinn.taskCache` | `pinn.aufgabenCache` |
| `pinn.waste` | `pinn.muell` |
| `pinn.setup.later` | `pinn.einrichtung.spaeter` |
| `pinn.setup.step` | `pinn.einrichtung.schritt` |
| `pinn.menuBar.names` | `pinn.menueleiste.namen` |
| `pinn.timeSync` | `pinn.zeitSync` |
| `pinn.unlock` | `pinn.entsperren` |
| `pinn.unlock.away` | `pinn.entsperren.weg` |
| `pinn.unlock.pin` | `pinn.entsperren.pin` |
| `pinn.home` | `pinn.zuhause` |
| `pinn.bankImport.rules` | `pinn.buchimport.regeln` |
| `pinn.weatherForecast` | `pinn.wetterVorschau` |
| `pinn.season` | `pinn.saison` |
| `pinn.season.santa` | `pinn.saison.santa` |
| `pinn.season.parts` | `pinn.saison.teile` |
| `pinn.notices.seen` | `pinn.hinweise.gelesen` |
| `pinn.notices.hidden` | `pinn.hinweise.ausgeblendet` |
| `pinn.notices.waysHomeHidden` | `pinn.hinweise.heimwegeWeg` |
| `pinn.notices.family` | `pinn.hinweise.familie` |
| `pinn.banner.images` | `pinn.banner.bilder` |
| `pinn.birthdayShown` | `pinn.geburtstagGezeigt` |
| `pinn.extensions` | `pinn.erweiterungen` |
| `pinn.extensions.deleted` | `pinn.erweiterungen.geloescht` |
| `pinn.extensions.notices` | `pinn.erweiterungen.hinweise` |
| `pinn.quotes.cache` | `pinn.kurse.cache` |
| `pinn.lists.importantTop` | `pinn.listen.wichtigOben` |
| `pinn.errorLogSeen` | `pinn.protokollGesehen` |
| `pinn.funds` | `pinn.kassen` |
| `pinn.funds.pending` | `pinn.kassen.pending` |
| `pinn.recipeAi` | `pinnRecipeKi` |
| `pinn.help.tour.…` | `pinn.hilfe.tour.…` |
| `pinn.outlook.…` | `pinn.ausblick.…` |
| `pinn.streaks.…` | `pinn.serien.…` |
| `pinn.funds.rescue.…` | `pinn.kassen.rettung.…` |

### Values of requests and answers (since 2.0.0, stage F1)

The server accepts both; a former route address (or a request without `X-Pinn-Api: 2`) gets the former value back
(`pb_hooks/pinn-former.js` VALUES).

| Where | New | Former |
|---|---|---|
| `/api/pinn/sessions/logout` `id` | `current` | `dieses` |
| outlook kinds (app, links `?ausblick=`) | `week`, `month` | `woche`, `monat` |
| `/api/pinn/errorlog/clear` `kind` | `all`, `fixed` | `alle`, `behoben` |
| `/api/pinn/addons/private-check` `kind` | `new`, `update`, `repair`, `older` | `neu`, `update`, `reparatur`, `aelter` |
| `/api/pinn/funds/diagnosis` `step` | `profile`, `list`, `migration`, `group`, `fund`, `answer` | `profil`, `liste`, `umzug`, `gruppe`, `kasse`, `antwort` |
| diagnosis `owner` / `dataType` | `you`, `others` / `list` | `du`, `andere` / `liste` |
| travel weather `days[].source` | `forecast`, `climate` | `prognose`, `klima` |
| smart home action `kind` (Apple shortcut gets the former value) | `start`, `done` | `start`, `abhaken` |

Server: a fund (`pinn-funds.js metaList()`) is `{ id, family, name, symbol, color, kind, members, all, owner, split, updated,
created, backupDay, guests }` (until 2.0.0 `familie, farbe, art, mitglieder, alle, besitzer, aufteilen, sicherungTag, gaeste`);
`access()` → `{ ids, household, private, householdAll, family, real }` (until 2.0.0 `haushalt, privat, haushaltAll, familie`);
`contractsOfFamily()` → `[{ fund, contracts, userIds }]` (until 2.0.0 `kasse`).

### Stored vocabulary (since 2.0.0, stage F2)

One table for app and server: `pb_public/js/vocab.js` = `pb_hooks/pinn-vocab.js` (byte-identical). Everything new is stored
English; a former value (old backup, old data export, an older app window, an add-on not adapted to 2.0) is understood
everywhere and rewritten once at the start (schema step 6 "English values"). A former route address gets the former values
back; renamed keys inside the area data stay readable in the app as hidden getters (`list.trip.place.titel` …).

| Where | Former → new |
|---|---|
| `notices.kind` | `einkauf` → `shopping` · `einkauf-ab` → `shopping-done` · `einkauf-weg` → `shopping-removed` · `einkaufsliste(-um/-weg)` → `shopping-list(-renamed/-removed)` · `liste(-neu/-ab/-um/-weg)` → `list(-new/-done/-renamed/-removed)` · `essen` → `meal` · `rezept` → `recipe` · `aufgabe(-ab)` → `task(-done)` · `termin` → `event` · `vorrat` → `pantry` · `mitglied` → `member` · `notfallpass` → `emergency-pass` · `ausgabe` → `expense` · `ausgleich` → `settlement` · `fahrzeug(-log)` → `vehicle(-log)` · `vertrag` → `contract` · `dokument` → `document` (`push` stays) |
| `notices.target` / `type` (not for `push`) | `rezepte` → `recipes` · `vorrat` → `pantry` · `familie` → `family` · `aufgaben` → `tasks` · `kalender` → `calendar` · `dokumente` → `documents` / `einkauf` → `shopping` · `haushalt` → `household` |
| `finance_documents.type` | `vertrag` → `contract` · `rechnung` → `invoice` · `beleg` → `receipt` · `kuendigung` → `cancellation` · `bestaetigung` → `confirmation` · `schreiben` → `letter` · `fzschein` → `registration` · `hubericht` → `inspection` · `werkstatt` → `workshop` · `garantie` → `warranty` · `sonstiges` → `other` |
| `finance_documents.reference` | `vertrag:<id>` → `contract:<id>` · `ausgabe:<id>` → `expense:<id>` |
| `dashboard_backgrounds.style.gradient` | `morgen` → `dawn` · `sonne` → `sun` · `lavendel` → `lavender` · `minze` → `mint` · `wald` → `forest` · `meer` → `sea` · `abend` → `evening` · `nacht` → `night` |
| `trashBins[].wasteType` | `restmuell` → `general` · `biomuell` → `organic` · `papier` → `paper` · `gelbersack` → `recycling` · `glas` → `glass` |
| `roomSchedules[].weekdays`, `trashBins[].schedule.weekdays` | `mo di mi do fr sa so` → `mon tue wed thu fri sat sun` |
| `rotate` (bins, cleaning, maintenance) | `reihum` → `round_robin` (`fair` stays) |
| `smart.auto` (bins, cleaning) | key `abhaken` → `tickOff` |
| `familyLists[].trip.place` | keys `titel` → `title` · `zusatz` → `addition` · `land` → `country` |
| `mealPlan[].mealType` | `fruehstueck` → `breakfast` · `mittag` → `lunch` · `abend` → `dinner` |
| `recipes[]` | key `quelle` → `source` (`familie` → `family`, `datei` → `file`) |
| pantry/shopping categories (`pantryItems[].category`, `pantryCategories[].id`, `shoppingItems[].cat`, `shoppingCategoryOrder`) | `obst_gemuese` → `fruit_veg` · `milch` → `dairy` · `fleisch_fisch` → `meat_fish` · `brot` → `bread` · `nudeln_reis` → `pasta_rice` · `konserven` → `canned` · `backen` → `baking` · `gewuerze` → `spices` · `fruehstueck` → `breakfast` · `suesses` → `sweets` · `getraenke` → `drinks` · `tiefkuehl` → `frozen` · `drogerie` → `toiletries` · `haushalt` → `household` · `sonstiges` → `other` |
| storage locations (`pantryItems[].location`, `pantryLocations[].id`) | `kuehlschrank` → `fridge` · `gefrierschrank` → `freezer` · `vorratsschrank` → `cupboard` · `keller` → `cellar` · `bad` → `bathroom` · `sonstiges` → `other` |
| stores (`shoppingLists[].store`, `shoppingIngredientRules[].preset`) | `apotheke` → `pharmacy` · `baecker` → `bakery` · `metzger` → `butcher` · `markt` → `market` · `getraenke` → `drinks_market` · `eigener` → `custom` (brands stay) |
| `shoppingLists[]` | key `kasse` → `fund` |
| list of the meal planning (`shoppingItems[].listId`, `shoppingMealTarget.listId`, `shoppingListOrder`, `shoppingPlans[].listIds`) | `essensplanung` → `meal_planning` |
| household type (app `householdType`, `PINN_I18N.livingType`, device `pinn.livingType`) | `familie` → `family` · `wg` → `shared_flat` (`PINN_I18N.wohnform` still gives the former value) |

Stage F2b (schema step 7 "English finance values"):

| Where | Former → new |
|---|---|
| finance categories (`expenses.category`, fund data `categories[].id`, `recurring[].category`, `listCategories`, `contractCategories[].finCat`) | `lebensmittel` → `groceries` · `drogerie` → `drugstore` · `baumarkt` → `diy` · `haushalt` → `household` · `kleidung` → `clothing` · `gesundheit` → `health` · `mobilitaet` → `transport` · `essen_gehen` → `dining_out` · `freizeit` → `leisure` · `kinder` → `children` · `geschenke` → `gifts` · `abos` → `subscriptions` · `versicherungen` → `insurance` · `sparen` → `savings` · `einkommen` → `income` · `sonstiges` → `other` · `ausgleich` → `settlement` |
| contract categories (`contractCategories[].id`, `contracts[].category`) | `versicherung` → `insurance` · `energie` → `energy` · `mobilfunk` → `mobile` · `wohnen` → `housing` · `auto` → `car` · `freizeit` → `leisure` · `kredit` → `loans` · `zeitung` → `press` · `abgaben` → `taxes` · `sonstiges` → `other` |
| links of bookings (`expenses.reference`, app `link`, `recurring[].link`) | `spar:<id>` → `position:<id>` · `kind:<id>` → `child:<id>` · `fahrzeug:<id>` → `vehicle:<id>` (`depot:` stays) |
| savings (`depots[].id`, `savingsGoals[].depot`, `savingsGoals[].kind`, design `finDepotsOut`) | depot `haupt` → `main` · `aktie` → `share` · `fonds` → `fund` · `derivat` → `derivative` · `anleihe` → `bond` · `wertpapier` → `security` · `ziel` → `goal` |
| documents (`documents.category`, `documentCategories[].id` / `.fields`) | `gesundheit` → `health` · `kaufbelege` → `purchases` · `ausweise` → `ids` · `versicherungen` → `insurance` · `wohnen` → `housing` · `fahrzeuge` → `vehicles` · `arbeit` → `work` · `steuern` → `taxes` · `schule` → `school` · `anleitungen` → `manuals` · `haustiere` → `pets` · `sonstiges` → `other` / fields `kauf` → `purchase` · `ablauf` → `expiry` |
| kids (`members[].kid.stars.rewards[].type`, `kidStarLog[]`) | `geld` → `money` · `medien` → `screen` · `wunsch` → `wish`; `k: tausch` → `exchange`; `s: offen` → `open` · `nein` → `declined` |
| document model of the app (`docAll()`, `docById()`) | database field names: `titel` → `title`, `kategorie` → `category`, `gueltig_bis` → `valid_until`, `kaufdatum` → `purchase_date` … (former names as hidden getters); finance documents `bezug/typ/datum/groesse/datei` → `reference/type/date/size/file` |
| push messages (`notifyUser(userId, msg)`) | `titel` → `title` · `bis` → `until` · `bild` → `image` · `roh` → `raw` · `hinweis` → `notice` (former keys accepted); result `{ sent, devices, errors }` |
| push tags (first part; bell `notices.target/type` of `push`) | `aufgabe(-erinnerung)` → `task(-reminder)` · `termin` → `event` · `zuweisung` → `assignment` · `kind(-alle)` → `child(-all)` · `alle-erledigt` → `all-done` · `tagesuebersicht` → `daily` · `muell` → `waste` · `einkauf` → `shopping` · `belohnung` → `reward` · `vertrag` → `contract` · `dokument` → `document` · `ausgleich` → `settlement` · `kasse` → `fund` · `geburtstag` → `birthday` · `ausblick(-woche/-monat/-jahr)` → `outlook(-week/-month/-year)` · `vorrat(-ablauf)` → `pantry(-expiry)` · `packliste` → `packing-list` · `sicherheit` → `security` (tags of add-ons stay) |
| app links `/?…` (parameters of the core) | `aufgabe` → `task` · `termin` → `event` · `familie` → `family` · `ausblick` → `outlook` (`woche/monat` → `week/month`) · `wobistdu` → `whereAreYou` · `seite` → `page` · `kasse` → `fund` · `heimweg` → `wayHome` · `liste(n)` → `list(s)` · `hinweise` → `notices` · `vorrat` → `pantry` (`ablauf` → `expiry`) · `vertrag` → `contract` · `sterne` → `stars` · `protokoll` → `log` · `packliste` → `packingList` (`titel/von/bis/ort/art/schluessel` → `title/from/until/place/kind/key`) · `dokument` → `document` · `geburtstag` → `birthday` · `konto` → `account` · `ausgabe` → `expense` · `rezept` → `recipe` · `mitglied` → `member` · `fahrzeug` → `vehicle` · `urlaub` → `trip` · `wetter` → `weather` · `essen` → `meals` · `einkauf` → `shopping` · Google return `verbunden/fehler&grund&hinweis&privat` → `connected/error&reason&note&personal`. The app makes a start link English and keeps the former parameter as well (add-ons); duplicate keys of the bell `aufgabe:<id>` → `task:<id>` |

Stage F2c, part 1 (files and answers – no database values; former names are read everywhere):

| Where | Former → new |
|---|---|
| maintenance folder `wartung/` (container `wartung`, `pinn-maintenance.sh`) | job `auftrag.json` → `job.json` { `art` → `kind`, `datei` → `file`, `umfang` → `scope`, `vorab` → `prerelease`, `zeit` → `time` } · sign of life `lebt.json` → `alive.json` { `zeit/uhrzeit/tage/wochen` → `time/clock/days/weeks` } · `status.json` { `art/zustand/schritt/fehler/meldung/datei/umfang/zeit` → `kind/state/step/error/message/file/scope/time` } · `backups.json` { `datei/art/groesse/zeit` → `file/kind/size/time` } · `wartung.log` → `maintenance.log` · `update.laeuft` → `update.running` · `vorab.json` → `prerelease.json` { `zeit/vorher` → `time/before` }. An older script keeps getting `auftrag.json` while its `lebt.json` is the newer sign of life |
| maintenance values (`pinn-vocab.js` kind `maintenance`) | job kinds `sichern` → `backup` · `wiederherstellen` → `restore` · states `wartet/laeuft/fertig/fehler` → `waiting/running/done/error` · steps `warten/sichern/entpacken/stoppen/einspielen/starten/laden/installieren/neustart` → `wait/backup/unpack/stop/apply/launch/download/install/restart` · scope `daten/alles` → `data/all` · backup kinds and file names `_manuell/_vor-update/_vor-wiederherstellung` → `_manual/_pre-update/_pre-restore` · command `pinn-maintenance.sh sichern/liste` → `backup/list` |
| automatic updates (`pb_data/pinn_autoupdate.json`, `POST /api/pinn/system/auto`) | `an/rhythmus/tag/zeit/gespeichert/wechsel/bis/letzter` → `on/rhythm/day/time/saved/transitions/until/last` · `letzter { datum, zeit, ergebnis }` → `last { date, time, result }` · `taeglich/woechentlich` → `daily/weekly` · results `keine/gestartet/fehler/wartet` → `none/started/error/waiting` (answer key `tag` → `day`) |
| system status (`GET /api/pinn/system`, internal) | update info `geprueft/fehler/keine/titel/notizen/datum/installiert/neuer/ueberholt` → `checked/error/none/title/notes/date/installed/newer/superseded` (were English at the API since E2a); `reason` `hauptadmin` → `main_admin`; `pinn_update_hinweis.json` → `pinn_update_notice.json`; `autoCheck()` → `{ action: nothing/none/started/busy/github/error }` |
| error codes (`{ code }` of answers, `err.pinnCode`; kind `errorCode`) | `fehler` → `error` · `rechte` → `rights` · `netz` → `network` · `fehlt` → `missing` · `ungueltig` → `invalid` · `beschaeftigt` → `busy` · `ordner(_fehlt/_schreibschutz)` → `folder(_missing/_read_only)` · `wartung` → `maintenance` · `datei` → `file` · `aktuell` → `up_to_date` · `speichern` → `save` · `zeit` → `time` · `rhythmus` → `rhythm` · `profil` → `profile` · `rolle` → `role` · `startpasswort` → `start_password` · `bestaetigen` → `confirm` · add-ons `an/pfad/pruefsumme/gross/basisFehlt/keineSicherung/unbekannt` → `still_on/path/checksum/too_large/base_missing/no_backup/unknown` · export `keine/familie/sammlung/datensatz/privat` → `none/family/collection/record/private` · set-up tests `ip_fehlt/ko/gesperrt/aus` → `ip_missing/rejected/blocked/unreachable` · jobs `abbruch/defekt/entpacken/laden/paket/installieren` → `aborted/corrupt/unpack/download/package/install`. A former route address or a request without `X-Pinn-Api: 2` gets the former code (`pinn-routes.js answer()`), `err.pinnFeld/pinnListe` → `pinnField/pinnList` |
| data export (ZIP, `pb_public/dataexport.js`, `pinn-export.js`) | format `pinn-familien-export` → `pinn-family-export`, version 3 · folders `daten/` → `data/`, `dateien/` → `files/`, `export-fehler.txt` → `export-errors.txt` · `pinn-export.json` { `exportiert/exportiertVon/sprache/familie/vollstaendig/ausgelassen/nichtEnthalten/sammlungen/dateien/fehlend` → `exportedAt/exportedBy/language/family/complete/omitted/notIncluded/collections/files/missing`; collection `{ datei, anzahl, bezeichnung }` → `{ file, count, label }`; file `{ pfad, sammlung, datensatz, feld, groesse }` → `{ path, collection, record, field, size }` } · `PinnExport.open({ familie })` → `{ family }` (former accepted) |
| set-up wizard (`konfig/`, `pinn-setupwizard.js`, `pb_public/setupwizard.js`) | `einrichtung.json` → `setup.json` { `werte/fertig/gespeichert/abgeschlossen` → `values/finished/saved/finishedAt` } · details `meta` `fernzugriff/homeassistant/sprache` → `remoteAccess/homeAssistant/language`, choices `keiner/geraet/ja` → `none/device/yes` · source `einrichtung` → `setup` · folder state `fehlt/schreibgeschuetzt` → `missing/read_only` · `.neustart` → `.restart` · field definitions `geheim/sauber/pruef` → `secret/clean/check`. The names of the environment variables (`PINN_ADRESSE` …) stay |

Stage F2c, part 2 (stored values – rewritten once by migration step 8 "English design values"; former names are read everywhere and offered to add-ons as hidden getters):

| Where | Former → new |
|---|---|
| personal design (`profiles.design_settings.values`, `pinn-vocab.js` DESIGN, `designToNew/designToFormer/designGetters`) | `sprache` → `language` · `land` → `country` · `waehrung` → `currency` · `zahlen` → `numbers` · `temperatur/tempEinheit` → `temperature/tempUnit` · `laenge/laengeEinheit` → `length/lengthUnit` · `masse/masseEinheit` → `mass/massUnit` · `geldSym/geldVorne/geldDez/geldTsd/geldNk` → `moneySymbol/moneyBefore/moneyDecimal/moneyGroup/moneyDigits` · `notrufPolizei/notrufRettung/notrufFeuer` → `emergencyPolice/emergencyRescue/emergencyFire` · `darkAuto` `aus/zeit/sonne` → `off/time/sun`. A former route address gets the former keys |
| region on the device (`pinn.region`, `PINN_REGION`) | `{ land, waehrung, zahlen, temperatur, laenge, masse }` → `{ country, currency, numbers, temperature, length, mass }` · `PINN_REGION.werte()` → `values()` · `PINN_REGION.land` → `countryCode` (`land` stays as well) |
| kids' page (members area, `m.kid`, `m.kidStarBase`) | `sonne` → `sunset` · `times { morgens, mittags, nachmittags, abends, nacht }` → `{ morning, midday, afternoon, evening, night }` · `kidStarBase { n, bis }` → `{ n, until }` · `KID_TIME_KEYS/KID_TIME_LABELS/KID_DEFAULT_TIMES` English. The period VALUES of the tasks (`ganztags`, `morgens` …) stay until stage G |
| smart home (household area `smartDevices[].type`, kind `smartType`) | `sauger/maeher/bewaesserung/futter/licht/steckdose/lautsprecher/sonstiges` → `vacuum/mower/watering/feeder/light/plug/speaker/other` |
| contracts (fund data, kind `contractAuto`) | `fixkosten` → `fixedCosts` · keys of automatic contracts `haus-miete/haus-kredit/haus-gebaeude/haus-hausgeld/haus-grundsteuer/haus-abgaben/fz-steuer:` → `home-rent/home-loan/home-building/home-service-charge/home-property-tax/home-levies/vehicle-tax:` (also in `contractAutoSkip`; `rec:` stays) |
| push state (`pb_data/pinn_push_status.json`, queue, sent keys) | `tagesuebersicht/aufgabenErinnerung/muell` → `dailySummary/taskReminder/waste` · window `{ bis }` → `{ until }` · queued types `aufgabe/kinderseite` → `task/kids_page`, keys `aufgabe:/kinderseite:` → `task:/kids-page:` · sent keys `pinnKindAufgabe/pinnKindAlle/pinnAlleErledigt/pinnKindSeite(Alle)` → `pinnKidTask/pinnKidAll/pinnAllDone/pinnKidsPage(All)` |
| server modules (internal) | `historyAdd({ regel, titel, aufgabe, faellig, zustaendig, erledigt_von })` → `{ rule, title, task, due, assignee, doneBy }` · `pinn-alarm.js` kinds `ipsperre/profilsperre/pinsperre/startpasswort/verwaltung/ortung/schluessel` → `ip_lock/profile_lock/pin_lock/start_password/admin_access/location/key`, options `familie/profil/geraetName/anzahl/auchInnen` → `family/profile/deviceName/count/inside`, `visitor()` keys English · error log options `{ familie, benutzer }` → `{ family, user }` · `pinn-schema` result `{ ziel, schritt, fehler, pruefungen, neuer }` → `{ target, step, error, checks, newer }`, check labels English · in-memory store keys and cron IDs English (`pinnTasks`, `pinnUpdateNotice`, `pinnSetupRestart` …). The former kinds and option keys are accepted |

Stage F2c, part 3 (files in `pb_data`, device cookie, index names – migration step 9 "English index names"). Every former file is taken over once on start (`pb_hooks/pinn-datafiles.js`: read the new file, otherwise the former one with its keys converted; always write the new one; the former file is deleted afterwards – except the two key files, which stay as a spare copy):

| Where | Former → new |
|---|---|
| push (`pinn-push.js`) | `pinn_push_verzoegert.json` → `pinn_push_delayed.json` · `pinn_push_gesendet.json` → `pinn_push_sent.json` · `pinn_push_fenster.json` → `pinn_push_window.json` · `pinn_push_vapid.sicherung.json` → `pinn_push_vapid.backup.json` (former backup kept and still read) |
| clock per profile (`pinn-time.js`) | `pinn_zeit.json` → `pinn_time.json` { `benutzer` → `profiles`: { `zone`, `wechsel` → `transitions`, `bis` → `until`, `gesetzt` → `set` } } · clock object `bis` → `until` |
| outlook (`pinn-outlook.js`) | `pinn_ausblick.json` → `pinn_outlook.json` { `gesendet` → `sent` · `versendet` → `delivered` · `nutzer` → `profiles` · `zaehler` → `counters` · `zaehlerSeit` → `countersSince`; kinds `woche/monat/jahr` → `week/month/year`; `pushWoche/pushMonat/pushJahr` → `pushWeek/pushMonth/pushYear`; counters `{ a, h }` stay } |
| packing list (`pinn-packinglist.js`) | `pinn_packliste.json` → `pinn_packinglist.json` { `familien` → `families` · `gesendet` → `sent` } |
| reminders sent | `pinn_vorrat_erinnert.json` → `pinn_pantry_reminded.json` · `pinn_vertraege_erinnert.json` → `pinn_contracts_reminded.json` · `pinn_dokumente_erinnert.json` → `pinn_documents_reminded.json` (content was English) |
| birthdays (`pinn-family-birthdays.js`, `pinn-birthdays.js`) | `pinn_familie_geburtstag.json` → `pinn_family_birthday.json` { `familien` → `families` (`liste` → `list`) · `gesendet` → `sent` · `gesehen` → `seen` } · `pinn_geburtstage_<family>.json` → `pinn_birthdays_<family>.json` · `pinn_geburtstage_u_<profile>.json` → `pinn_birthdays_profile_<profile>.json` { `stand/liste/fehler/versuch/konto/quellen` → `updated/list/error/attempt/account/sources` } |
| calendar (`calendar-sync.js`) | `pinn_kalender_<family>.ics` → `pinn_calendar_<family>.ics` (the very old shared `pinn_kalender.ics` is still moved to the family) |
| folders | `pinn_kacheln/` → `pinn_tiles/` · `pinn_ferien/` → `pinn_holidays/` · `pinn_umzug/` → `pinn_migration/` (new backups `family_data_<family>_<date>.json`, former `familien_daten_…` are cleaned up as before). A folder is renamed in one go |
| encryption key (`pinn-apple.js`) | `pinn_schluessel.txt` → `pinn_key.txt` (copied, the former file stays as a spare copy; a key file that exists but cannot be read is never replaced). The environment variable `PINN_SCHLUESSEL` stays |
| device cookie (`pinn-sessions.js`) | `pinn_geraet` → `pinn_device` (the former cookie is recognised and replaced on the next sign-in – nobody is signed out); `deviceKey()` → `{ id, isNew }`. The checksum prefix `pinn-geraet:` stays (stored in `device_hash`) |
| index names of the database (core collections) | `idx_<former collection>_…` → `idx_<collection>_<columns>`, e.g. `idx_aufgaben_haushalt` → `idx_tasks_household` · `idx_hhverlauf_faellig` → `idx_household_history_due` · `idx_protokoll_familie` → `idx_error_log_family` · `idx_pinn_kal_konten` → `idx_calendar_accounts_profile_kind` (full list: `INDEX_NAMES` in `pb_hooks/pinn-schema.js`) |
| temporary files | suffix `.neu` → `.new` · results of the cron jobs `{ gesendet }` → `{ sent }` |

Not renamed: `pinn_push_vapid.json`, `pinn_push_status.json`, `pinn_autoupdate.json`, `pinn_update_notice.json`, `pinn_barcodes.json` (English already); `pinn_erweiterungen/` and the files of add-ons (stage G); the folders `konfig/` and `wartung/` of the installation (`/pinn_konfig`, `/pinn_wartung` in the containers) – they are named in every docker-compose.yaml and stay.

Stage F3, part 1 (IDs of the app – migration step 10 "English page IDs"). The app turns a former ID into the English one wherever it takes one (`setView`, `isViewAllowed`, `kzGo`, `kzRun`, `famSetTab`, `finSetTab`, the menu lock, `before`/`after` in manifests, links); stored lists are rewritten once by step 10 and on loading (`pinn-vocab.js` kinds `view`, `tile`, `finTab`, `shortcut`; `viewNew()` in `js/dashboard.js`). Pages of add-ons keep their IDs until stage G. Add-ons that compare `currentView` with a former ID have to be adapted:

| Where | Former → new |
|---|---|
| pages (`currentView`, `setView()`, `data-view`, `ALL_MENU_TABS`, help chapters, `view.changed`) | `uebersicht` → `overview` · `termine` → `calendar` · `rezepte` → `recipes` · `vorrat` → `pantry` · `einkauf` → `lists` · `aufgaben` → `tasks` · `haushalt` → `household` · `finanzen` → `finance` · `dokumente` → `documents` · `familie` → `family` · `einstellungen` → `settings` · `konto` → `account` |
| stored lists of pages | personal design `nbItems` (menu bar), `defaultViewScopeDesktop/Mobile` (`both` stays); area `settings` `guestHiddenViews`, `defaultViewScopeDesktop/Mobile`; device `pinn.menuLock` `views` (`finanzen:vertraege` → `finance:contracts`; areas of add-ons such as `family:gesundheit` keep their second part), `pinn.menuBar.names`, `pinn.resume` (`view`, `mobileTab` `kalender/rezepte/aufgaben` → `calendar/recipes/tasks`) |
| links | `?page=einkauf|finanzen|aufgaben` → `?page=lists|finance|tasks` (`?seite=` was renamed in stage E2b) |
| tiles of the overview (`ovOrder`, `ovHidden`, `OVERVIEW_TILES`, `OVERVIEW_SECTION_IDS`) | `wetter` → `weather` · `geburtstage` → `birthdays` · `familie` → `family` · `vertraege` → `contracts` · `kalender` → `calendar` · `essen` → `meals` · `aufgaben` → `tasks` (`shortcuts` and tiles of add-ons stay) |
| shortcuts (`ovShortcuts`, `KZ_APPS`, `KZ_SHEETS`, text keys `shortcut.app.<id>`) | `einkauf` → `shopping` · `aufgabe` → `task` · `termin` → `event` · `kochen` → `cook` · `putzplan` → `cleaning` · `vorrat` → `pantry` · `ausgabe` → `expense` · `einnahme` → `income` · `finanzen` → `finance` (`sos` and shortcuts of add-ons stay) |
| tabs of the finances (`finTab`, `data-fintab`, `pinn.finance.tab`) | `ausgaben` → `expenses` · `sparen` → `savings` · `taschengeld` → `allowance` · `vertraege` → `contracts` |
| overview on the phone (`mobileOverviewTab`, `data-section`), family page (`famTab`), tasks page (`data-task-kind`) | `kalender/rezepte/aufgaben` → `calendar/recipes/tasks` · `uebersicht` → `overview` · `aufgaben/haushalt` → `tasks/household` |
| steps of the set-up wizard (`setupwizard.js` `STEPS`) | `sprache` → `language` · `netz` → `network` · `fernzugriff` → `remote` · `ki` → `ai` · `ortung` → `location` · `fertig` → `done` · `pflicht` → `required` (the saved step is a number) |

Stage F3, part 2 (element IDs, CSS classes and internal values of the core). IDs and classes have **no** redirect: an add-on that looks up an element or class of the core by its former name has to be adapted (the add-ons of this repository follow in stage G). Two values are part of the interface and are still understood in their former form: the group of a settings card (`settings[].group`, `pinnAddon.settingsGroups`; `pinn-vocab.js` kind `settingsGroup`) and the column of an account calendar (`selection[].target` of `/api/pinn/calendar/accounts/selection`, `external[].target` of the answer; kind `calendarTarget` – a former route address gets the former values).

| Where | Former → new |
|---|---|
| groups of the settings menu (`settings[].group`, `pinnAddon.settingsGroups`, `SETM_GROUP_IDS`) | `profil` → `profile` · `aussehen` → `appearance` · `mitteilungen` → `notifications` · `familie` → `family` · `alltag` → `everyday` · `haus` → `tech` · `verwaltung` → `admin` · `hilfe` → `help` · `weitere` → `more` (`start` stays) |
| parts of the settings page (`data-set-part`) | `konto` → `account` · `appsperre` → `applock` · `menuesperre` → `menulock` · `dunkel` → `dark` · `farben` → `colors` · `ansicht` → `view` · `sprache` → `language` · `kzapps` → `shortcutapps` · `kzreihen` → `shortcutrows` · `geraet` → `device` · `termine` → `events` · `zuweisungen` → `assignments` · `aufgaben` → `tasks` · `pinnwand` → `board` · `muell` → `waste` · `vorrat` → `pantry` · `mitglieder` → `members` · `wohnform` → `housing` · `kalender` → `calendars` · `feiertage` → `holidays` · `muellkalender` → `wastecalendar` · `geburtstage` → `birthdays` · `stammladen` → `mainshop` · `sonderlisten` → `speciallists` · `kategorien` → `categories` · `haushalt` → `household` · `aufraeumen` → `cleanup` · `sicherungen` → `backups` · `protokoll` → `errorlog` · `netz` → `network` · `daten` → `data` |
| column of an account calendar (`data-target`, was `data-ziel`) | `ich` → `me` · `familie` → `family` |
| element IDs | `muell…` → `waste…` (`muellCard` → `wasteCard` …) · `kasse…` / `kassen…` → `fund…` / `funds…` (`kassenModal` → `fundsModal`, `kasseEditModal` → `fundEditModal`, `cfKasse` → `cfFund`, `docKasseSelect` → `docFundSelect`, `checkoutKasseSelect` → `checkoutFundSelect`, `shoppingListKasseSelect` → `shoppingListFundSelect`, `kassePillFin` → `fundPillFin` …) · `…Stamm…` → `…MainShop…` (`shoppingStammModal` → `shoppingMainShopModal`, `settingsStammBtn` → `settingsMainShopBtn` …) · `finPaneAusgaben/Sparen/Taschengeld/Vertraege` → `finPaneExpenses/Savings/Allowance/Contracts` · `finTabTaschengeldBtn` → `finTabAllowanceBtn` · `einkaufSection` → `shoppingSection` · `settingsAusblickAccordion` → `settingsOutlookAccordion` · `sysVorabActive…` → `sysPreReleaseActive…` · `abRueck…` → `abReview…` · `freitextBlock` → `freeTextBlock` · `recipeKi…` → `recipeAi…` · `pantryMhdDaysSelect` → `pantryExpiryDaysSelect` · `pscanMhd` → `pscanExpiry` · `dashBgArtButtons` → `dashBgStyleButtons` · `smartPanel_geraete` → `smartPanel_devices` · `pushOpt…` named like the push settings (`pushOptTermine` → `pushOptEvents`, `pushOptVorlauf` → `pushOptLead`, `pushOptTages` → `pushOptDailySummary`, `pushOptUhrzeit` → `pushOptSummaryTime`, `pushOptTagesHaushalt` → `pushOptDailyHousehold`, `pushOptZuweisungen` → `pushOptAssignments`, `pushOptOhneZuweisung` → `pushOptUnassigned`, `pushOptAlleErledigt` → `pushOptAllDone`, `pushOptKindAufgabe` → `pushOptKidTask`, `pushOptKindAlle` → `pushOptKidAllDone`, `pushOptPwMich/PwAlle/PwAntworten/PwErinnerung` → `pushOptBoardMe/BoardAll/BoardReplies/BoardReminder`, `pushOptVorrat` → `pushOptPantry`, `pushOptMuell` → `pushOptWaste`, `pushOptMuellZeit` → `pushOptWasteTime`) |
| CSS classes | `muell-…` → `waste-…` · `kasse-…` → `fund-…` · `ab-kasse` → `ab-fund` · `ma-wohnform-btn` → `ma-housing-btn` · `termine-only-mode` → `calendar-only-mode` · `dash-bg-art-btn` → `dash-bg-style-btn` · `shopping-stamm-option` → `shopping-main-shop-option` · `pinn-ruhe` → `pinn-idle` · `t-sym neu` → `t-sym new` (version log) – the switcher of the funds gets `fund-sub` from the core, also in the add-ons |
| data attributes | `data-kasse-pick/edit/icon/color/quick` → `data-fund-…` (`alle`/`ich` → `all`/`me`) · `data-muellart` → `data-waste-kind` · `data-muelltake` → `data-waste-take` · `data-bg-art` → `data-bg-style` · `data-ma-wohnform` → `data-ma-housing` · `data-dieses` → `data-current` · `data-leeren` → `data-clear` (set-up wizard) |
| other internal values | categories `data-cat-add`: `rezepte/geraete/haushalt` → `recipes/devices/household` · documents `data-docvis`: `familie/ich/auswahl` → `family/me/selection` · set-up wizard `data-nav`: `weiter/zurueck/nochmal/schliessen` → `next/back/again/close` · data export `data-px`: `schliessen/abbrechen/starten/teilen/laden` → `close/cancel/start/share/load` · profile popup `data-login-mode`: `neu/bestehend` → `new/existing` · recipe input `data-mode`: `freitext/strukturiert` → `freetext/structured` · recipe list `data-source`: `eigene/oeffentlich` → `own/public` · recipe sort: `hinzugefuegt/titel/schnellste/geplant/beliebt/lange/guenstig` → `added/title/fastest/planned/rated/longAgo/cheapest` · contract sort: `frist/kosten` → `deadline/cost` · pantry `data-pgroup`: `mhd` → `expiry` · smart home tabs (`data-tab`, `data-smart-open`, `openSmartHomeModal()`): `geraete` → `devices` · SOS `data-sosact`: `ende` → `end` · calendar accounts `data-pcs`: `konten/trennen` → `accounts/disconnect` · family tile `data-ofs`: `aufgabe/zettel/danke/gratulieren/profil` → `openTask/note/thanks/congratulate/profile` |


Stage F3, part 3 (text keys and the remaining internal values of the core). Text keys have **no** redirect: an add-on that calls `tk()` with a former key of the core shows the key itself and has to be adapted (stage G). Keys that add-ons of this repository use stay until stage G (`home.*` of the add-on "zuhause", `school.newFilesKiPb`, the placeholders `{rettung}`/`{polizei}` of `family.call2`/`family.call3`). The data format of the version log is English; `changelogEntry()` in `js/versionlog.js` still reads the former form, e.g. a log that an add-on brings along.

| Where | Former → new |
|---|---|
| help chapters (`help.ch.<chapter>.*`) | named like the pages: `uebersicht` → `overview` · `termine` → `calendar` · `rezepte` → `recipes` · `vorrat` → `pantry` · `einkauf` → `lists` · `aufgaben` → `tasks` · `familie` → `family` · `finanzen` → `finance` · `dokumente` → `documents` · `suche` → `search` · `einstellungen` → `settings` |
| standard names (`std.*`, `js/standardnames.js`) | named like the stored values of `pinn-vocab.js`: `std.finCat.lebensmittel` → `std.finCat.groceries` · `std.contractCat.energie` → `std.contractCat.energy` · `std.docCat.kaufbelege` → `std.docCat.purchases` · `std.pantryCat.obstGemuese` → `std.pantryCat.fruitVeg` · `std.place.kuehlschrank` → `std.place.fridge` · `std.recipeCat.fruehstueck` → `std.recipeCat.breakfast` · `std.tool.kuechenmaschine` → `std.tool.foodProcessor` · `std.cleanCat.reinigung/aufraeumen` → `cleaning/tidying` · `std.role.mama/papa/kind/oma/opa` → `mum/dad/child/grandma/grandpa` · `std.unit.stueck` → `std.unit.piece`, `packung` → `pack`, `dose` → `can` … (all of them in the language files) |
| waste types (`waste.type.*`, `std.waste.*`) | named like the waste kinds: `restmuell` → `general` · `biomuell` → `organic` · `papier` → `paper` · `gelbersack` → `recycling` · `glas` → `glass` |
| deadlines of documents (`doc.deadline.*`) | `gueltigBis` → `validUntil` · `garantieBis` → `warrantyUntil` · `gewaehrleistungBis` → `statutoryWarrantyUntil` (each with `…Long`) |
| errors of add-on cards (`addon.err.*`) | named like the codes: `fehlt` → `missing` · `pfad` → `path` · `rechte` → `rights` · `an` → `stillOn` · `pruefsumme` → `checksum` |
| outlook (`outlook.*`; `abT('<id>')` reads `outlook.<id>`) | `heute/morgen` → `today/tomorrow` · `frei` → `nothingPlanned` · `ganz` → `allDay` · `fruehstueck/mittag/abend` → `breakfast/lunch/dinner` (= the meal types) · `vtFrist/vtEnde/vtErinn` → `contractDeadline/contractEnd/contractReminder` · `mhd` → `bestBefore` · `uWasser` → `tripWater` · `uKlima` → `tripClimate` · `tierFaellig/tierUeber/tierGeb` → `petDue/petOverdue/petBirthday` · `mSaldo` → `mBalance` … (the former IDs `m_ein`, `m_saldo`, `r_termine`, `tier_*` that add-ons pass are still understood); placeholders `{monat}` → `{month}`, `{kw}` → `{week}`; kinds of a deadline `frist/ende/erinn` → `deadline/end/reminder` |
| other keys | `contract.filesVertraegePbJs/vertraegePbJsPinn` → `contract.hookFilesMissing/hookMissing` · `doc.dokumentePbJsPinn` → `doc.hookMissing` · `weather.pbHooksZuhausePb` → `weather.hookMissing` (the texts name the English file names) · placeholders `{docKasseName}` → `{fund}` (`doc.fund`), `{adresse}` → `{address}` (`sos.trigger`) · new `famTile.congratulate` |
| set-up wizard (`setupwizard.js`, own texts) | `titel` → `title` · `weiter/zurueck` → `next/back` · `pflichtInfo` → `requiredInfo` · `leerLassen` → `leaveEmpty` · `gespeichertGeheim` → `savedSecret` · `t_sprache` → `t_language` · `t_netz` → `t_network` · `t_fern` → `t_remote` · `t_ki` → `t_ai` · `t_ortung` → `t_location` · `t_fertig` → `t_summary` … (`L_<NAME>` keep the names of the environment variables); placeholders `{ADRESSE}` → `{ADDRESS}`, `{VORSCHLAG}` → `{SUGGESTION}`; state of a summary row `aus` → `off` |
| data export (`dataexport.js`, own texts) | `titel` → `title` · `familieWaehlen` → `chooseFamily` · `schliessen/abbrechen/starten` → `close/cancel/start` · `liesmich` → `readmeName` …; labels of the collections (`S`) under the English collection names (`familien` → `families`, `kassen` → `funds` …; `pinnwand_bilder` and `ortung` of the add-ons stay until stage G) |
| version log (`PINN_CHANGELOG`) | `{ v, datum, titel, punkte, rueckblick }` → `{ v, date, title, points, recap }` · type `neu` → `new` · commands of the terminal English only (`liste` → `list`, `neueste` → `latest`, `hilfe`/`hallo` are gone) |

Still German until a later stage: IDs, classes, text keys and values that belong to add-ons (their pages, family tabs, shortcuts, the fund switchers `kassePillFz`/`kassePillHs`, the species of pets `pn-sp-…`, the time-of-day values of the kids' tasks, the states of contracts `aktiv`/`gekuendigt`/`beendet`, the keys `home.*` of the add-on "zuhause"), the period values of the kids' tasks and the home data of the add-on "zuhause" (stage G) – and the names of folders, containers and environment variables of the installation (`wartung`, `konfig`, `BACKUP_UHRZEIT` …), which stay.

### Add-ons (`addons/<id>`)

| ID | Name |
|---|---|
| `abstimmung` | event polls |
| `ausleihe` | loans |
| `baby` | baby |
| `chat` | chat |
| `dienstplan` | shift roster |
| `fahrzeuge` | vehicles |
| `gesundheit` | health |
| `haustiere` | pets |
| `homeassistant` | Home Assistant |
| `kinder` | kids' page & stars |
| `ortung` | location |
| `pinnwand` | pinboard |
| `rueckblick` | year in review |
| `schule` | school & day care |
| `sicherheit` | security |
| `sprache` | voice & widgets |
| `zuhause` | home |

### Former names (renamed in 1.193.0)

<details><summary>Client: global functions and variables (202)</summary>

| Old name | New name |
|---|---|
| `abForEachKasse` | `abForEachFund` |
| `abOpenArt` | `abOpenKind` |
| `activeKasse` | `activeFund` |
| `activeKasseId` | `activeFundId` |
| `aufgaben` | `taskRecords` |
| `aufgabenLastRaw` | `taskRecordsLastRaw` |
| `aufgabenLastRenderAt` | `taskRecordsLastRenderAt` |
| `aufgabenLoaded` | `taskRecordsLoaded` |
| `aufgabenServer` | `taskRecordsServer` |
| `ausgaben` | `expenses` |
| `ausgabenLoaded` | `expensesLoaded` |
| `checkoutKasseId` | `checkoutFundId` |
| `closeKasseEdit` | `closeFundEdit` |
| `closeKassenModal` | `closeFundsModal` |
| `closeKasseSettle` | `closeFundSettle` |
| `closeShoppingStammModal` | `closeShoppingMainModal` |
| `deleteKasseFromEdit` | `deleteFundFromEdit` |
| `docKasseInfo` | `docFundInfo` |
| `docKasseInit` | `docFundInit` |
| `docKasseName` | `docFundName` |
| `docKasseStart` | `docFundStart` |
| `docKasseValue` | `docFundValue` |
| `ERRLOG_BEREICHE` | `ERRLOG_AREAS` |
| `errLogBereich` | `errLogArea` |
| `famOrtungAllowed` | `famLocationAllowed` |
| `finIsKasseTab` | `finIsFundTab` |
| `HOME_LAENDER` | `HOME_COUNTRIES` |
| `homeBundesland` | `homeState` |
| `KASSE_GUEST_COLORS` | `FUND_GUEST_COLORS` |
| `KASSE_ICONS` | `FUND_ICONS` |
| `kasseBalances` | `fundBalances` |
| `kasseBookPurchase` | `fundBookPurchase` |
| `kasseById` | `fundById` |
| `kasseCheckoutSetup` | `fundCheckoutSetup` |
| `kasseCheckoutSplitUi` | `fundCheckoutSplitUi` |
| `kasseDefaultId` | `fundDefaultId` |
| `kasseDescribe` | `fundDescribe` |
| `kasseDisplayName` | `fundDisplayName` |
| `kasseEditDraft` | `fundEditDraft` |
| `kasseEditGuestsBind` | `fundEditGuestsBind` |
| `kasseEditGuestsHtml` | `fundEditGuestsHtml` |
| `kasseFamilie` | `fundFamily` |
| `kasseForList` | `fundForList` |
| `kasseGuestAvatar` | `fundGuestAvatar` |
| `kasseGuestById` | `fundGuestById` |
| `kasseGuests` | `fundGuests` |
| `kasseGuestUsed` | `fundGuestUsed` |
| `kasseHandleUrl` | `fundHandleUrl` |
| `kasseHaushalt` | `fundHousehold` |
| `kasseHaushaltId` | `fundHouseholdId` |
| `kasseIsGuestId` | `fundIsGuestId` |
| `kasseIsReal` | `fundIsReal` |
| `kasseIsShared` | `fundIsShared` |
| `kasseListModalSetup` | `fundListModalSetup` |
| `kasseListModalValue` | `fundListModalValue` |
| `kasseMemberChip` | `fundMemberChip` |
| `kasseMemberIds` | `fundMemberIds` |
| `kassen` | `funds` |
| `KASSEN_RESCUE_STUFE` | `FUNDS_RESCUE_LEVEL` |
| `kassenActiveMode` | `fundsActiveMode` |
| `kassenApplyActive` | `fundsApplyActive` |
| `kassenCacheRead` | `fundsCacheRead` |
| `kassenCacheWrite` | `fundsCacheWrite` |
| `kassenCapture` | `fundsCapture` |
| `kassenErrorRender` | `fundsErrorRender` |
| `kasseNetError` | `fundNetError` |
| `kasseNewGuestId` | `fundNewGuestId` |
| `kassenFilterEntries` | `fundsFilterEntries` |
| `kassenFinanceHasContent` | `fundsFinanceHasContent` |
| `kassenFlush` | `fundsFlush` |
| `kassenFlushing` | `fundsFlushing` |
| `kassenFlushTimer` | `fundsFlushTimer` |
| `kassenLastError` | `fundsLastError` |
| `kassenLoad` | `fundsLoad` |
| `kassenLoadedAt` | `fundsLoadedAt` |
| `kassenLoading` | `fundsLoading` |
| `kassenOnFamilyData` | `fundsOnFamilyData` |
| `kassenPendingMemory` | `fundsPendingMemory` |
| `kassenPendingRead` | `fundsPendingRead` |
| `kassenPendingWrite` | `fundsPendingWrite` |
| `kassenReal` | `fundsReal` |
| `kassenRealSorted` | `fundsRealSorted` |
| `kassenRerender` | `fundsRerender` |
| `kassenRescueKey` | `fundsRescueKey` |
| `kassenRescueRunning` | `fundsRescueRunning` |
| `kassenRetryLater` | `fundsRetryLater` |
| `kassenRetryTimer` | `fundsRetryTimer` |
| `kassenSendRescue` | `fundsSendRescue` |
| `kassenSeq` | `fundsSeq` |
| `kassenServer` | `fundsServer` |
| `kassenSetActive` | `fundsSetActive` |
| `kassenSorted` | `fundsSorted` |
| `kassenStashRescue` | `fundsStashRescue` |
| `kassenUserTag` | `fundsUserTag` |
| `kasseOpenFromUrl` | `fundOpenFromUrl` |
| `kasseOwn` | `fundOwn` |
| `kassePartById` | `fundPartById` |
| `kassePendingOpen` | `fundPendingOpen` |
| `kassePeople` | `fundPeople` |
| `kassePlanRowHtml` | `fundPlanRowHtml` |
| `kasseProfileAvatar` | `fundProfileAvatar` |
| `kasseProfileName` | `fundProfileName` |
| `kasseRemoveLocal` | `fundRemoveLocal` |
| `kasseSplitHint` | `fundSplitHint` |
| `kasseSplitKasse` | `fundSplitFund` |
| `kasseSplitLabel` | `fundSplitLabel` |
| `kasseSplitSetupExpense` | `fundSplitSetupExpense` |
| `kasseSplitState` | `fundSplitState` |
| `kasseSplitValue` | `fundSplitValue` |
| `kasseStandard` | `fundDefault` |
| `kasseUserIds` | `fundUserIds` |
| `kasseWorkingData` | `fundWorkingData` |
| `kasseWorkingJson` | `fundWorkingJson` |
| `leaveKasseFromEdit` | `leaveFundFromEdit` |
| `loadAufgaben` | `loadTaskRecords` |
| `loadAusgaben` | `loadExpenses` |
| `loadMuell` | `loadWaste` |
| `loadPinnCalKonten` | `loadPinnCalAccounts` |
| `LS_AUFGABEN_CACHE` | `LS_TASK_RECORDS_CACHE` |
| `LS_KASSEN` | `LS_FUNDS` |
| `LS_KASSEN_PENDING` | `LS_FUNDS_PENDING` |
| `LS_MUELL` | `LS_WASTE` |
| `MUELL_ERR_MAP` | `WASTE_ERR_MAP` |
| `muellApply` | `wasteApply` |
| `muellArtFarbe` | `wasteKindColor` |
| `muellArtFarbeFrom` | `wasteKindColorFrom` |
| `muellBusy` | `wasteBusy` |
| `muellCalendarEvents` | `wasteCalendarEvents` |
| `muellCanEdit` | `wasteCanEdit` |
| `muellConfirmReplace` | `wasteConfirmReplace` |
| `muellData` | `wasteData` |
| `muellDoneMsg` | `wasteDoneMsg` |
| `muellErrText` | `wasteErrText` |
| `muellFmtLong` | `wasteFmtLong` |
| `muellFmtShort` | `wasteFmtShort` |
| `muellHits` | `wasteHits` |
| `muellHomeAddress` | `wasteHomeAddress` |
| `muellKi` | `wasteAi` |
| `muellList` | `wasteList` |
| `muellLoadCache` | `wasteLoadCache` |
| `muellLoading` | `wasteLoading` |
| `muellManualMode` | `wasteManualMode` |
| `muellOfflineMsg` | `wasteOfflineMsg` |
| `muellPost` | `wastePost` |
| `muellProgressTimer` | `wasteProgressTimer` |
| `muellRenderResults` | `wasteRenderResults` |
| `muellSearch` | `wasteSearch` |
| `muellServerMissing` | `wasteServerMissing` |
| `muellSetOptions` | `wasteSetOptions` |
| `muellSetStatus` | `wasteSetStatus` |
| `muellSig` | `wasteSig` |
| `muellStartProgress` | `wasteStartProgress` |
| `muellStopProgress` | `wasteStopProgress` |
| `muellTake` | `wasteTake` |
| `muellWriteCache` | `wasteWriteCache` |
| `ntKasseBalanceHtml` | `ntFundBalanceHtml` |
| `ntKasseName` | `ntFundName` |
| `ntSwitchKasse` | `ntSwitchFund` |
| `ntTerminZ` | `ntEventZ` |
| `OFS_POLL_RUHE_MS` | `OFS_POLL_QUIET_MS` |
| `onVtKasseChanged` | `onVtFundChanged` |
| `openKasseEdit` | `openFundEdit` |
| `openKassenModal` | `openFundsModal` |
| `openKasseSettle` | `openFundSettle` |
| `openShoppingStammModal` | `openShoppingMainModal` |
| `PINN_EXPORT_TEXTE` | `PINN_EXPORT_TEXTS` |
| `PINN_SETUP_TEXTE` | `PINN_SETUP_TEXTS` |
| `pinnCalKonten` | `pinnCalAccounts` |
| `pinnCalKontenErr` | `pinnCalAccountsErr` |
| `pnReptilArt` | `pnReptileKind` |
| `readAufgabenCache` | `readTaskRecordsCache` |
| `rebuildAufgaben` | `rebuildTaskRecords` |
| `rebuildAusgaben` | `rebuildExpenses` |
| `recipeDetailOpenedFromUebersicht` | `recipeDetailOpenedFromOverview` |
| `regionNotruf` | `regionEmergencyCall` |
| `regionNotrufText` | `regionEmergencyCallText` |
| `renderKasseEdit` | `renderFundEdit` |
| `renderKassenModal` | `renderFundsModal` |
| `renderKassePills` | `renderFundPills` |
| `renderKasseSplitCard` | `renderFundSplitCard` |
| `renderKasseSplitPicker` | `renderFundSplitPicker` |
| `renderMuellSettings` | `renderWasteSettings` |
| `renderShoppingListModalStamm` | `renderShoppingListModalMain` |
| `renderShoppingStammModal` | `renderShoppingMainModal` |
| `runKassenDiagnose` | `runFundsDiagnose` |
| `saveKasseEdit` | `saveFundEdit` |
| `saveKasseSettle` | `saveFundSettle` |
| `saveShoppingStammModal` | `saveShoppingMainModal` |
| `shoppingListModalStamm` | `shoppingListModalMain` |
| `shoppingListModalStammMode` | `shoppingListModalMainMode` |
| `shoppingStammladenId` | `shoppingMainShopId` |
| `shoppingStammModalListId` | `shoppingMainModalListId` |
| `shoppingStammModalMode` | `shoppingMainModalMode` |
| `SYS_FEHLER` | `SYS_ERROR` |
| `VT_ABGABE_RE` | `VT_SUBMISSION_RE` |
| `vtKasseInfo` | `vtFundInfo` |
| `vtSetupKasse` | `vtSetupFund` |
| `writeAufgabenCache` | `writeTaskRecordsCache` |
| `ZEIT_KEY` | `TIME_KEY` |
| `ZEIT_RENEW_MS` | `TIME_RENEW_MS` |
| `zeitSync` | `timeSync` |
| `zeitSyncing` | `timeSyncing` |

</details>

<details><summary>Server: exports of the modules in pb_hooks/ (121)</summary>

| Module | Old name | New name |
|---|---|---|
| `calendar-sync.js` | `kalenderPfad` | `calendarPath` |
| `calendar-sync.js` | `LEGACY_KALENDER_FILE_PATH` | `LEGACY_CALENDAR_FILE_PATH` |
| `pinn-alarm.js` | `melde` | `report` |
| `pinn-alarm.js` | `zaehle` | `count` |
| `pinn-alarm.js` | `zaehleUndMelde` | `countAndReport` |
| `pinn-alarm.js` | `besucher` | `visitor` |
| `pinn-aufgaben.js` | `statistik` | `statistics` |
| `pinn-aufgaben.js` | `ensureVerlauf` | `ensureHistory` |
| `pinn-aufgaben.js` | `muellInfo` | `wasteInfo` |
| `pinn-aufgaben.js` | `AUFGABEN` | `TASKS` |
| `pinn-banner.js` | `ARTEN` | `KINDS` |
| `pinn-banner.js` | `cleanArt` | `cleanKind` |
| `pinn-benutzer.js` | `FAMILIEN` | `FAMILIES` |
| `pinn-dashboard.js` | `GERAETE` | `DEVICES` |
| `pinn-dashboard.js` | `HINTERGRUND` | `BACKGROUND` |
| `pinn-dashboard.js` | `doppelteZusammenfuehren` | `mergeDuplicates` |
| `pinn-dokumente.js` | `DOKS` | `DOCS` |
| `pinn-einrichtung.js` | `FELDER` | `FIELDS` |
| `pinn-einrichtung.js` | `offen` | `open` |
| `pinn-einrichtung.js` | `neustart` | `restart` |
| `pinn-einrichtung.js` | `neustartFaellig` | `restartDue` |
| `pinn-einrichtung.js` | `neustartErledigt` | `restartDone` |
| `pinn-einrichtung.js` | `fehler` | `error` |
| `pinn-einrichtung.js` | `ordnerStatus` | `folderStatus` |
| `pinn-einrichtung.js` | `wert` | `value` |
| `pinn-export.js` | `uebersicht` | `overview` |
| `pinn-export.js` | `sammlung` | `collection` |
| `pinn-export.js` | `datei` | `file` |
| `pinn-export.js` | `sammlungen` | `collections` |
| `pinn-hinweise.js` | `kasseDataSaved` | `fundDataSaved` |
| `pinn-kalender-konten.js` | `ARTEN` | `KINDS` |
| `pinn-kalender-konten.js` | `validArt` | `validKind` |
| `pinn-kalender-konten.js` | `kontoName` | `accountName` |
| `pinn-kalender.js` | `FARBEN` | `COLORS` |
| `pinn-kassen.js` | `KASSEN` | `FUNDS` |
| `pinn-kassen.js` | `defaultKasse` | `defaultFund` |
| `pinn-kassen.js` | `parseDaten` | `parseData` |
| `pinn-kurse.js` | `getKurse` | `getQuotes` |
| `pinn-muell.js` | `uebernehmen` | `take` |
| `pinn-muell.js` | `datei` | `file` |
| `pinn-muell.js` | `optionen` | `options` |
| `pinn-muell.js` | `entfernen` | `remove` |
| `pinn-muell.js` | `aktualisieren` | `update` |
| `pinn-muell.js` | `suche` | `search` |
| `pinn-muell.js` | `termineAm` | `eventsOn` |
| `pinn-muell.js` | `naechsteTage` | `nextDays` |
| `pinn-netz.js` | `ENV_NETZE` | `ENV_NETWORKS` |
| `pinn-netz.js` | `isIntern` | `isInternal` |
| `pinn-netz.js` | `vonAussen` | `fromOutside` |
| `pinn-netz.js` | `sperrSchluessel` | `lockKey` |
| `pinn-protokoll.js` | `BEREICHE` | `AREAS` |
| `pinn-protokoll.js` | `eintrag` | `entry` |
| `pinn-protokoll.js` | `fehler` | `error` |
| `pinn-protokoll.js` | `warnung` | `warning` |
| `pinn-protokoll.js` | `behoben` | `fixed` |
| `pinn-protokoll.js` | `liste` | `list` |
| `pinn-protokoll.js` | `kurz` | `short` |
| `pinn-protokoll.js` | `leeren` | `clear` |
| `pinn-protokoll.js` | `aufraeumen` | `cleanup` |
| `pinn-push.js` | `PUSH_ABOS` | `PUSH_SUBSCRIPTIONS` |
| `pinn-push.js` | `PUSH_NACHRICHTEN` | `PUSH_MESSAGES` |
| `pinn-pushtext.js` | `wohnformOf` | `livingTypeOf` |
| `pinn-rezepte.js` | `OEFFENTLICH` | `PUBLIC` |
| `pinn-rezepte.js` | `REZEPTE_FAMILIE` | `RECIPES_FAMILY` |
| `pinn-sitzungen.js` | `pruefe` | `check` |
| `pinn-sitzungen.js` | `beimAnmelden` | `onLogin` |
| `pinn-sitzungen.js` | `geraetKennung` | `deviceKey` |
| `pinn-sitzungen.js` | `merkmalOf` | `traitOf` |
| `pinn-sitzungen.js` | `agentOhneVersion` | `agentWithoutVersion` |
| `pinn-sitzungen.js` | `doppelteZusammenfuehren` | `mergeDuplicates` |
| `pinn-sitzungen.js` | `kurzId` | `shortId` |
| `pinn-sitzungen.js` | `liste` | `list` |
| `pinn-sitzungen.js` | `uebersicht` | `overview` |
| `pinn-sitzungen.js` | `waisenPushEntfernen` | `removeOrphanPush` |
| `pinn-sitzungen.js` | `abmelden` | `logout` |
| `pinn-sitzungen.js` | `alleAbmelden` | `logoutAll` |
| `pinn-sitzungen.js` | `entferneAndere` | `removeOthers` |
| `pinn-sitzungen.js` | `entsperren` | `unlock` |
| `pinn-sitzungen.js` | `geraetMelden` | `reportDevice` |
| `pinn-sitzungen.js` | `umbenennen` | `rename` |
| `pinn-sitzungen.js` | `merkePush` | `rememberPush` |
| `pinn-sitzungen.js` | `vergissPush` | `forgetPush` |
| `pinn-sitzungen.js` | `erneuerePush` | `renewPush` |
| `pinn-sitzungen.js` | `hatPush` | `hasPush` |
| `pinn-sitzungen.js` | `aboLebt` | `subscriptionAlive` |
| `pinn-sitzungen.js` | `ipGesperrt` | `ipBlocked` |
| `pinn-sitzungen.js` | `ipFehlversuch` | `ipFailedAttempt` |
| `pinn-sitzungen.js` | `meldeSperre` | `reportLock` |
| `pinn-sitzungen.js` | `aufraeumen` | `cleanup` |
| `pinn-smarthome.js` | `automatik` | `automatic` |
| `pinn-smarthome.js` | `einrichten` | `setUp` |
| `pinn-smarthome.js` | `ausschalten` | `turnOff` |
| `pinn-smarthome.js` | `gemeldet` | `reported` |
| `pinn-smarthome.js` | `haVerbinden` | `haConnect` |
| `pinn-smarthome.js` | `haTrennen` | `haDisconnect` |
| `pinn-smarthome.js` | `haEntitaeten` | `haEntities` |
| `pinn-smarthome.js` | `haAusfuehren` | `haExecute` |
| `pinn-smarthome.js` | `haSauger` | `haVacuum` |
| `pinn-sos.js` | `notrufFuer` | `emergencyCallFor` |
| `pinn-sos.js` | `aktiv` | `active` |
| `pinn-system.js` | `updateHinweise` | `updateNotices` |
| `pinn-system.js` | `autoLesen` | `autoRead` |
| `pinn-system.js` | `autoSetzen` | `autoSet` |
| `pinn-system.js` | `autoFaellig` | `autoDue` |
| `pinn-system.js` | `autoNaechste` | `autoNext` |
| `pinn-system.js` | `autoPruefen` | `autoCheck` |
| `pinn-system.js` | `autoBereinigen` | `autoClean` |
| `pinn-system.js` | `autoAnsicht` | `autoView` |
| `pinn-system.js` | `setzeRechte` | `setRights` |
| `pinn-system.js` | `kurzStatus` | `shortStatus` |
| `pinn-system.js` | `rechte` | `rights` |
| `pinn-system.js` | `sichern` | `backup` |
| `pinn-system.js` | `wiederherstellen` | `restore` |
| `pinn-system.js` | `installierteVersion` | `installedVersion` |
| `pinn-system.js` | `vergleiche` | `compareVersions` |
| `pinn-system.js` | `releasePruefen` | `checkRelease` |
| `pinn-system.js` | `vorabPruefen` | `checkPrerelease` |
| `pinn-system.js` | `vorabInfo` | `prereleaseInfo` |
| `pinn-system.js` | `vorabStand` | `prereleaseState` |
| `pinn-vertraege.js` | `DOKS` | `DOCS` |
| `pinn-zuhause.js` | `LAENDER` | `COUNTRIES` |

</details>

## Deutsch

pinn. ist als deutsches Projekt entstanden. Seit **1.193.0** haben alle Funktionen, Variablen und Konstanten des Cores englische Namen, alle Kommentare sind englisch. Einige Namen bleiben bewusst deutsch, weil ein Umbenennen bestehende Installationen, Geräte oder Add-ons brechen würde: Add-on-IDs, Speicher-Schlüssel und vor 2.0.0 deutsch gespeicherte Standardnamen. Seit **2.0.0** haben auch die Dateien des Cores englische Namen (`js/tasks.js` statt `js/aufgaben.js`, `pb_hooks/pinn-time.js` statt `pinn-zeit.js`, `pinn-maintenance.sh` statt `pinn-wartung.sh` …); die alten Pfade der Server-Module und `pinn-wartung.sh` bleiben als kleine Weiterleitung für Add-ons und ältere Container. Ebenfalls seit **2.0.0** haben die Sammlungen und Felder der Datenbank englische Namen (Tabellen oben), ebenso die Bereiche, feste Werte (Rollen, Stufen, Kassenarten …) und die Schlüssel gespeicherter Daten; das Update stellt sie beim ersten Start um, alle Daten bleiben erhalten. Seit **2.0.0** haben auch die Routen des Cores englische Adressen (Tabelle „API routes“ oben); jede alte Adresse funktioniert weiter und antwortet wie bisher (`pb_hooks/pinn-routes.js`, `pb_hooks/pinn-former.js`). Bereichsnamen, feste Werte und die Schlüssel gespeicherter Daten schickt der Server der App seit Stufe E1 englisch; seit Stufe E2a auch die übrigen Schlüssel der Antworten und Anfragen (`list` statt `liste`, `error` statt `fehler` … – Tabelle „Keys of answers and requests“ oben); ältere Add-ons bekommen die alten Schlüssel weiter. Seit Stufe E2b auch Müllkalender, SOS, Wohnort/Wetter/Ferien und Smart Home (die wenigen Schlüssel, deren alter Name in der Tabelle etwas anderes bedeutet, stehen in „Keys of single answers“), die Adress-Parameter (`?family=` statt `?familie=` …) und die Kopfzeilen (`X-Pinn-Device` statt `X-Pinn-Geraet`, `X-Pinn-Signed-Out` statt `X-Pinn-Abgemeldet`) – Tabelle „Query parameters and headers“; die alten Namen funktionieren überall weiter. Seit Stufe F sind auch gespeicherte feste Werte englisch (Müllarten, Kategorien, Glocke …, Tabelle „Stored vocabulary“), ebenso die Dateien der Wartung (`job.json`, `alive.json`, Sicherungen `…_manual`), der Datenexport (`data/`, `files/`, `pinn-export.json`), die Einrichtung (`konfig/setup.json`) und die Fehlercodes der Antworten (`network` statt `netz` …); alte Werte und Dateien werden weiter gelesen, alte Adressen bekommen die alten Codes. Ebenso das persönliche Design (Sprache, Region, Geldformat, Notrufnummern: `language`, `country`, `moneySymbol` …), die Zeiten der Kinderseite, die Smarthome-Gerätetypen und die Schlüssel der Verträge (`fixedCosts`, `home-rent:` …). Ebenso die Dateien des Cores in `pb_data` (`pinn_time.json`, `pinn_outlook.json`, `pinn_key.txt` … – Tabelle „Stage F2c, part 3“), das Geräte-Cookie `pinn_device` und die Namen der Datenbank-Indizes; alte Dateien werden einmal übernommen, die Schlüssel-Dateien bleiben als Reserve liegen. Ebenso die Namen der Seiten (`lists` statt `einkauf`, `finance` statt `finanzen` …), der Kacheln, Shortcuts, Finanz-Reiter und Einrichtungsschritte (Tabelle „Stage F3, part 1“); gespeicherte Listen (Menüleiste, Kachel-Reihenfolge, Gast-Sperren, Menü-Sperren) werden umgestellt, alte Namen in Links, Manifesten und Aufrufen werden weiter verstanden. Ebenso die Element-IDs, CSS-Klassen und internen Werte des Cores (Tabelle „Stage F3, part 2“) – ohne Umleitung; nur die Gruppen der Einstellungen für Add-on-Karten (`alltag` …) und die Spalte eines Konto-Kalenders (`ich`/`familie`) werden in alter Form weiter verstanden. Ebenso die Textschlüssel des Cores (`help.ch.overview.*` statt `help.ch.uebersicht.*`, `std.unit.piece` statt `std.unit.stueck` … – Tabelle „Stage F3, part 3“), die eigenen Texte von Einrichtung und Datenexport und das Datenformat des Versions-Logs (`date`, `title`, `points`; ältere Logs werden weiter gelesen) – ohne Umleitung der Schlüssel; Schlüssel, die Add-ons noch nutzen, bleiben bis zu deren Anpassung. Namen, die pinn. selbst vergibt (Titel automatischer Haushaltsaufgaben, „Household fund“ …), sind seit 2.0.0 englisch und werden in der App übersetzt; ältere deutsche werden weiter erkannt.

Die Tabellen oben übersetzen sie. Die früheren deutschen Namen von Funktionen und Variablen funktionieren für ältere Add-ons weiter (`pb_public/js/oldnames.js` im Browser, ein Alias-Block am Ende jedes Server-Moduls) – neuer Code nimmt immer die englischen Namen.

