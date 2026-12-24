# pinn. 2.0 – migration table for add-ons

🇬🇧 [English](#english) · 🇩🇪 [Deutsch](#deutsch)

## English

pinn. 2.0 gave every name of the core an English name: database collections and fields, stored values, routes, keys of answers, server modules and global functions. This page lists what became what, so that you can adapt your own add-on. The same tables are in [`migration-2.0.json`](migration-2.0.json) – you can hand that file to Claude or another AI together with your add-on. Generated from the code of pinn. 2.0.4.

### Adapting your own add-on, step by step

The 17 add-ons of the catalogue are adapted, pinn. replaces them on its own. An add-on you built yourself you adapt yourself. You do not have to be a developer for it, an AI such as Claude can do most of the work:

1. Make a backup of pinn. (Settings → System) and keep the ZIP of your add-on.
2. Give the AI three things: your add-on, this file and [`addons/README.md`](addons/README.md). You can use this text:
   > This is an add-on for pinn. 1.x. Adapt it to pinn. 2.0 with the tables and the checklist in MIGRATION-2.0.md. Go through every file in pb_hooks and pb_public. All stored data must be kept. Raise the version, set "minCore" to "2.0.5" and give me the complete add-on as a ZIP with addon.json at the top.
3. Upload the complete ZIP under Settings → Add-ons → "Upload an add-on as a ZIP".
4. Open every page of the add-on once and check that your former entries are there. If something is wrong, "Back to version x.y" brings back the former files. Collections and fields that were renamed keep their new names, for those you need the backup.

An add-on without a server part (no `pb_hooks` folder) often keeps working as it is. Try it out first.

### What breaks, what keeps working

| Name | Before | Since 2.0 | Former name still works? |
|---|---|---|---|
| auth collection | `requireAuth("benutzer")` | `requireAuth("profiles")` | **no** – the route answers 403 |
| collections and fields of the core | `familien`, `familie` … | `families`, `family` … | **no** – queries find nothing ("no rows") |
| stored values | `mitglied`, `gast` … | `member`, `guest` … | **no** in queries and rules; the app maps them |
| routes of the core | `/api/pinn/bereiche` … | `/api/pinn/areas` … | yes – but the answer keeps the former form |
| keys of answers and requests | `liste`, `fehler` … | `list`, `error` … | requests: yes; answers: only through a former address or without `X-Pinn-Api: 2` |
| server modules (`require`) | `pinn-aufgaben.js` … | `pinn-tasks.js` … | yes (forwarding files, former export names) |
| global functions of the app | `aufgaben` … | `taskRecords` … | yes (`js/oldnames.js`) |
| add-on IDs | `dienstplan` … | `shifts` … | the adapted add-on replaces the former one by itself |
| texts of the core (`tk()`) | `home.fix.hausgeld`, `home.module.zaehler` … | `home.fix.serviceCharge`, `home.module.meters` … | **no** – a former key shows the key itself |
| state of a contract (`vtStatus(c).state`) | `aktiv`, `gekuendigt`, `beendet` | `active`, `cancelled`, `ended` (2.0.4) | **no** |
| sunrise and sunset (`homeSunTimes()`) | `auf`, `unter` | `sunrise`, `sunset` (2.0.4) | yes (hidden getters) |
| public recipe | `recipe.oeffentlich` | `recipe.public` (2.0.4) | reading: yes (hidden getter) |
| role in the server interface (`forAddon(id).user(e).role`) | `hauptadmin`, `mitglied`, `gast` | `main_admin`, `member`, `guest` (2.0.4) | only for add-ons with a `minCore` below 2.0.0 |
| level in the server interface (`forAddon(id).log(level, …)`) | `fehler`, `warnung` | `error`, `warning` (2.0.4) | yes |
| extra page of the outlook (`register({ outlook })`) | `art` | `kind` (2.0.4) | yes |

### What stays German on purpose

These names are part of installations, devices or other apps. Renaming them would break something, and nothing is gained for an add-on:

- the folders `konfig/`, `wartung/` and `_alt/`, the container `wartung`, the script `pinn-wartung.sh` (hands over to `pinn-maintenance.sh`) and the settings `PINN_ADRESSE`, `PINN_SCHLUESSEL` … in `.env` and `docker-compose.yaml`,
- `/api/pinn/ortung/osmand` – entered in the app Traccar Client on the phones,
- all former route addresses and module paths (`pb_hooks/pinn-zeit.js` …) – they only forward,
- marks inside stored IDs, for example of tasks (`reifen:`, `hu:`), banners (`fahrzeug:<id>`, `haus:<id>`) and reminders already sent,
- standard names of categories and storage places that an older version stored in German – pinn. shows them translated (`js/standardnames.js`).

Comments in the code mention "stage A" to "stage G": these were the steps of the renaming.

### Checklist for your add-on

1. Server: `requireAuth("profiles")`; read profiles with `family`, `role`, `member` (roles `main_admin`, `admin`, `member`, `guest`).
2. Use the new names of collections and fields in queries, filters and rules (tables below).
3. Your own collections: give them English names and list the old ones in `addon.json`:
   `"former": { "collections": [["old_name", "new_name", { "old_field": "new_field" }]] }` – pinn. renames them with all data when the add-on is installed. A field-only rename (same collection name) needs `"minCore": "2.0.3"`. For a private add-on uploaded as a ZIP this works since pinn. 2.0.5.
4. New add-on ID: `"former": { "id": "old-id" }` – pinn. replaces the installed add-on with the old ID by the new one.
5. App side: call routes with `apiFetch` (sends `X-Pinn-Api: 2`) and read the English keys; use the new route addresses.
6. Keep your own former routes and request keys as a second address for a while (app windows with the old script in the cache).
7. Set `"minCore": "2.0.0"` or higher. Add-ons with a lower `minCore` are shown as "not adapted to pinn. 2.0" in Settings → Add-ons.

### Add-ons of the catalogue

| Former ID | ID | Adapted |
|---|---|---|
| `abstimmung` | `polls` | 2.0.0 (minCore 2.0.2) |
| `ausleihe` | `lending` | 2.0.0 (minCore 2.0.2) |
| `baby` | `baby` | 2.0.0 (minCore 2.0.3) |
| `chat` | `chat` | 2.0.0 (minCore 2.0.3) |
| `dienstplan` | `shifts` | 2.0.0 (minCore 2.0.3) |
| `fahrzeuge` | `vehicles` | 2.0.0 (minCore 2.0.4) |
| `gesundheit` | `health` | 2.0.0 (minCore 2.0.4) |
| `haustiere` | `pets` | 2.0.0 (minCore 2.0.4) |
| `homeassistant` | `homeassistant` | 2.0.0 (minCore 2.0.3) |
| `kinder` | `kids` | 2.0.0 (minCore 2.0.4) |
| `ortung` | `location` | 2.0.0 (minCore 2.0.4) |
| `pinnwand` | `board` | 2.0.0 (minCore 2.0.4) |
| `rueckblick` | `review` | 2.0.0 (minCore 2.0.4) |
| `schule` | `school` | 2.0.0 (minCore 2.0.4) |
| `sicherheit` | `security` | 2.0.0 (minCore 2.0.3) |
| `sprache` | `voice` | 2.0.0 (minCore 2.0.3) |
| `zuhause` | `home` | 2.0.0 (minCore 2.0.4) |

<details><summary>Collections of add-ons (13)</summary>

| Former | New | Add-on |
|---|---|---|
| `chat_bilder` | `chat_pictures` | chat |
| `chat_dateien` | `chat_files` | chat |
| `chat_familie` | `chat_families` | chat |
| `chat_gruppen` | `chat_groups` | chat |
| `chat_markierungen` | `chat_marks` | chat |
| `chat_nachrichten` | `chat_messages` | chat |
| `chat_schluessel` | `chat_keys` | chat |
| `dienstplaene` | `shift_plans` | shifts |
| `gesundheit` | `health` | health |
| `ortung` | `locations` | location |
| `pinnwand_bilder` | `board_images` | board |
| `sicherheit` | `security` | security |
| `sprache_zugaenge` | `voice_access` | voice |

</details>
<details><summary>Fields of add-on collections (62)</summary>

| Collection | Former field | New field |
|---|---|---|
| `baby_entries` | `familie` | `family` |
| `board_images` | `erstellt_von` | `created_by` |
| `board_images` | `familie` | `family` |
| `board_images` | `bild` | `image` |
| `chat_families` | `familie` | `family` |
| `chat_families` | `medien_tage` | `media_days` |
| `chat_families` | `klartext` | `plain` |
| `chat_families` | `text_tage` | `text_days` |
| `chat_files` | `familie` | `family` |
| `chat_files` | `datei` | `file` |
| `chat_files` | `art` | `kind` |
| `chat_files` | `nachricht` | `message` |
| `chat_files` | `raum` | `room` |
| `chat_files` | `von` | `sender` |
| `chat_files` | `groesse` | `size` |
| `chat_files` | `zeit` | `time` |
| `chat_groups` | `ersteller` | `creator` |
| `chat_groups` | `familie` | `family` |
| `chat_groups` | `mitglieder` | `members` |
| `chat_groups` | `zeit` | `time` |
| `chat_keys` | `gesichert` | `backup` |
| `chat_keys` | `familie` | `family` |
| `chat_keys` | `benutzer` | `profile` |
| `chat_keys` | `oeffentlich` | `public_key` |
| `chat_keys` | `lese_aus` | `receipts_off` |
| `chat_keys` | `zeit` | `time` |
| `chat_marks` | `daten` | `data` |
| `chat_marks` | `familie` | `family` |
| `chat_marks` | `benutzer` | `profile` |
| `chat_messages` | `aktualisiert` | `changed` |
| `chat_messages` | `daten` | `data` |
| `chat_messages` | `geloescht` | `deleted` |
| `chat_messages` | `dart` | `deleted_kind` |
| `chat_messages` | `familie` | `family` |
| `chat_messages` | `vtoken` | `preview_token` |
| `chat_messages` | `gelesen` | `read_by` |
| `chat_messages` | `empf` | `recipients` |
| `chat_messages` | `raum` | `room` |
| `chat_messages` | `von` | `sender` |
| `chat_messages` | `leise` | `silent` |
| `chat_messages` | `zeit` | `time` |
| `chat_pictures` | `familie` | `family` |
| `chat_pictures` | `bild` | `image` |
| `chat_pictures` | `raum` | `room` |
| `chat_pictures` | `zeit` | `time` |
| `health` | `daten` | `data` |
| `health` | `familie` | `family` |
| `health` | `mitglied` | `member` |
| `homeassistant` | `familie` | `family` |
| `homeassistant` | `einstellungen` | `settings` |
| `locations` | `daten` | `data` |
| `locations` | `familie` | `family` |
| `security` | `familie` | `family` |
| `security` | `gesendet` | `sent` |
| `security` | `einstellungen` | `settings` |
| `shift_plans` | `daten` | `data` |
| `shift_plans` | `familie` | `family` |
| `shift_plans` | `besitzer` | `owner` |
| `sleep_children` | `familie` | `family` |
| `sleep_logs` | `familie` | `family` |
| `voice_access` | `familie` | `family` |
| `voice_access` | `benutzer` | `profile` |

</details>
<details><summary>Routes of add-ons (47)</summary>

| Former | New |
|---|---|
| `/api/pinn/abstimmung/push` | `/api/pinn/polls/push` |
| `/api/pinn/chat/bild` | `/api/pinn/chat/picture` |
| `/api/pinn/chat/gruppe` | `/api/pinn/chat/group` |
| `/api/pinn/chat/gruppe-aufloesen` | `/api/pinn/chat/group-dissolve` |
| `/api/pinn/chat/gruppe-verlassen` | `/api/pinn/chat/group-leave` |
| `/api/pinn/chat/modus` | `/api/pinn/chat/mode` |
| `/api/pinn/chat/raum` | `/api/pinn/chat/room` |
| `/api/pinn/chat/vorschau` | `/api/pinn/chat/preview` |
| `/api/pinn/dienste` | `/api/pinn/shifts` |
| `/api/pinn/dienste/{action}` | `/api/pinn/shifts/{action}` |
| `/api/pinn/gesundheit` | `/api/pinn/health` |
| `/api/pinn/homeassistant/bereiche` | `/api/pinn/homeassistant/areas` |
| `/api/pinn/homeassistant/daten` | `/api/pinn/homeassistant/data` |
| `/api/pinn/homeassistant/entitaeten` | `/api/pinn/homeassistant/entities` |
| `/api/pinn/homeassistant/favoriten` | `/api/pinn/homeassistant/favorites` |
| `/api/pinn/homeassistant/kamera` | `/api/pinn/homeassistant/camera` |
| `/api/pinn/homeassistant/schalten` | `/api/pinn/homeassistant/switch` |
| `/api/pinn/homeassistant/speichern` | `/api/pinn/homeassistant/save` |
| `/api/pinn/homeassistant/zustaende` | `/api/pinn/homeassistant/states` |
| `/api/pinn/ortung/einkaeufe` | `/api/pinn/location/plans` |
| `/api/pinn/ortung/geraet` | `/api/pinn/location/device` |
| `/api/pinn/ortung/geraet-loeschen` | `/api/pinn/location/device-delete` |
| `/api/pinn/ortung/laden` | `/api/pinn/location/shop` |
| `/api/pinn/ortung/ort` | `/api/pinn/location/place` |
| `/api/pinn/ortung/ort-loeschen` | `/api/pinn/location/place-delete` |
| `/api/pinn/ortung/osmand` | `/api/pinn/location/osmand` |
| `/api/pinn/ortung/protokoll` | `/api/pinn/location/log` |
| `/api/pinn/ortung/sos-test` | `/api/pinn/location/sos-test` |
| `/api/pinn/ortung/spur` | `/api/pinn/location/track` |
| `/api/pinn/ortung/standort` | `/api/pinn/location/position` |
| `/api/pinn/ortung/standort-einmal` | `/api/pinn/location/share-once` |
| `/api/pinn/ortung/standort-teilen` | `/api/pinn/location/share` |
| `/api/pinn/ortung/status` | `/api/pinn/location/status` |
| `/api/pinn/ortung/teilen` | `/api/pinn/location/sharing` |
| `/api/pinn/ortung/unterwegs` | `/api/pinn/location/way` |
| `/api/pinn/sicherheit/dashboard` | `/api/pinn/security/dashboard` |
| `/api/pinn/sicherheit/einstellungen` | `/api/pinn/security/settings` |
| `/api/pinn/sicherheit/entitaeten` | `/api/pinn/security/entities` |
| `/api/pinn/sicherheit/status` | `/api/pinn/security/status` |
| `/api/pinn/sicherheit/zusperren` | `/api/pinn/security/lock` |
| `/api/pinn/sprache` | `/api/pinn/voice` |
| `/api/pinn/sprache/ausschalten` | `/api/pinn/voice/off` |
| `/api/pinn/sprache/einrichten` | `/api/pinn/voice/setup` |
| `/api/pinn/sprache/status` | `/api/pinn/voice/status` |
| `/api/pinn/widget/abhaken` | `/api/pinn/widget/tick` |
| `/api/pinn/wobistdu` | `/api/pinn/whereareyou` |
| `/api/pinn/wobistdu/antwort` | `/api/pinn/whereareyou/answer` |

Shift plan actions (`/api/pinn/shifts/{action}`):

| Former | New |
|---|---|
| `vorlage` | `template` |
| `kuenftige` | `affected` |
| `vorlage-loeschen` | `template-delete` |
| `reihenfolge` | `order` |
| `tag` | `day` |
| `eintrag` | `entry` |
| `eintrag-loeschen` | `entry-delete` |
| `kalender` | `calendar` |
| `kalender-neu` | `calendar-new` |
| `teilen` | `share` |
| `einstellungen` | `settings` |
| `abgleich` | `sync` |

</details>

### Database

<details><summary>Collections of the core (30)</summary>

| Former | New |
|---|---|
| `apple_zugaenge` | `apple_credentials` |
| `aufgaben` | `tasks` |
| `ausgaben` | `expenses` |
| `banner_bilder` | `banner_images` |
| `benutzer` | `profiles` |
| `dashboard_geraete` | `dashboard_devices` |
| `dashboard_hintergruende` | `dashboard_backgrounds` |
| `dokumente` | `documents` |
| `familien` | `families` |
| `familien_bereiche` | `family_areas` |
| `familien_daten` | `family_data` |
| `finanz_dokumente` | `finance_documents` |
| `google_zugaenge` | `google_credentials` |
| `haushalt_verlauf` | `household_history` |
| `hinweise` | `notices` |
| `kalender_eigene` | `calendars` |
| `kalender_konten` | `calendar_accounts` |
| `kalender_termine` | `calendar_events` |
| `kassen` | `funds` |
| `kurse` | `quotes` |
| `muellkalender` | `waste_calendars` |
| `oeffentliche_rezepte` | `public_recipes` |
| `protokoll` | `error_log` |
| `push_abos` | `push_subscriptions` |
| `push_nachrichten` | `push_messages` |
| `rezept_bilder` | `recipe_images` |
| `sitzungen` | `sessions` |
| `smarthome_zugaenge` | `smarthome_credentials` |
| `sos_alarme` | `sos_alarms` |
| `zuhause` | `residence` |

</details>
<details><summary>Fields (100) – the same field name became the same new name in every collection</summary>

| Former | New |
|---|---|
| `abgerufen` | `fetched` |
| `abo` | `subscription` |
| `alle` | `all_members` |
| `altbestand` | `legacy` |
| `altbestand_stufe` | `legacy_level` |
| `an` | `recipients` |
| `anzahl` | `count` |
| `art` | `kind` |
| `artikel` | `item` |
| `aufgabe` | `task` |
| `aufteilen` | `split_costs` |
| `aufteilung` | `split` |
| `aussteller` | `issuer` |
| `behoben` | `fixed` |
| `benutzer` | `profile` |
| `bereich` | `area` |
| `besitzer` | `owner` |
| `betrag` | `amount` |
| `bezahlt_von` | `paid_by` |
| `bezug` | `reference` |
| `bild` | `image` |
| `bild_id` | `image_id` |
| `bis` | `until` |
| `datei` | `file` |
| `dateien` | `files` |
| `daten` | `data` |
| `datum` | `date` |
| `design_einstellungen` | `design_settings` |
| `eigenname` | `custom_name` |
| `eintraege` | `entries` |
| `erinnern` | `remind` |
| `erinnerung` | `reminder` |
| `erledigt` | `done` |
| `erledigt_am` | `done_at` |
| `erledigt_von` | `done_by` |
| `erstellt_von` | `created_by` |
| `extern` | `external` |
| `extern_name` | `external_name` |
| `faellig` | `due` |
| `familie` | `family` |
| `farbe` | `color` |
| `fehler` | `error` |
| `gaeste` | `guests` |
| `garantie_bis` | `warranty_until` |
| `geaendert_von` | `changed_by` |
| `gebunden` | `bound` |
| `geheimnis` | `secret` |
| `geraet` | `device` |
| `geraet_id` | `device_id` |
| `geteilt` | `shared` |
| `gewaehrleistung_bis` | `statutory_warranty_until` |
| `groesse` | `size` |
| `gueltig_bis` | `valid_until` |
| `haushalt` | `household` |
| `herkunft` | `origin` |
| `kalender` | `calendar` |
| `kasse` | `fund` |
| `kategorie` | `category` |
| `kaufdatum` | `purchase_date` |
| `kennung` | `device_cookie` |
| `konto` | `account` |
| `kurs` | `price` |
| `kurs_datum` | `price_date` |
| `laden` | `shop` |
| `liste` | `list` |
| `meldung` | `message` |
| `merkmal` | `device_hash` |
| `mitglied` | `member` |
| `mitglieder` | `members` |
| `notiz` | `note` |
| `notizen` | `notes` |
| `nur_lesen` | `read_only` |
| `passwort` | `password` |
| `push_einstellungen` | `push_settings` |
| `quelle` | `source` |
| `regel` | `rule` |
| `rezept_id` | `recipe_id` |
| `rolle` | `role` |
| `schluessel` | `key` |
| `sicherung` | `backup` |
| `sicherung_tag` | `backup_day` |
| `sichtbar` | `visible` |
| `stand` | `revision` |
| `stil` | `style` |
| `stufe` | `level` |
| `systemrechte` | `system_rights` |
| `titel` | `title` |
| `typ` | `type` |
| `verlauf` | `history` |
| `verlauf_ab` | `history_from` |
| `verlauf_geprueft` | `history_checked` |
| `verpasst` | `missed` |
| `versuch` | `attempt` |
| `von` | `time_from` |
| `vortag` | `prev_close` |
| `waehrung` | `currency` |
| `wer` | `who` |
| `ziel` | `target` |
| `zuletzt` | `last_seen` |
| `zustaendig` | `assignee` |

</details>
<details><summary>Areas (`family_areas.area`, 17)</summary>

| Former | New |
|---|---|
| `abstimmung` | `polls` |
| `aufgaben` | `tasks` |
| `ausleihe` | `loans` |
| `einkauf` | `shopping` |
| `einstellungen` | `settings` |
| `essensplan` | `meal_plan` |
| `haushalt` | `household` |
| `haustiere` | `pets` |
| `kalender` | `calendar` |
| `listen` | `lists` |
| `mitglieder` | `members` |
| `notfall` | `emergency` |
| `pinnwand` | `pinboard` |
| `rezepte` | `recipes` |
| `schule` | `school` |
| `vorrat` | `pantry` |
| `zuhause` | `home` |

</details>
<details><summary>Stored values (6 fields)</summary>

**`profiles.role`**

| Former | New |
|---|---|
| `hauptadmin` | `main_admin` |
| `mitglied` | `member` |
| `gast` | `guest` |

**`error_log.level`**

| Former | New |
|---|---|
| `fehler` | `error` |
| `warnung` | `warning` |

**`error_log.area`**

| Former | New |
|---|---|
| `muell` | `waste` |
| `anmeldung` | `sign_in` |
| `sicherheit` | `security` |

**`funds.kind`**

| Former | New |
|---|---|
| `haushalt` | `household` |
| `privat` | `private` |
| `gemeinsam` | `shared` |
| `familie` | `family` |

**`household_history.status`**

| Former | New |
|---|---|
| `erledigt` | `done` |
| `offen` | `open` |
| `uebersprungen` | `skipped` |
| `verpasst` | `missed` |

**`banner_images.kind`**

| Former | New |
|---|---|
| `bild` | `image` |
| `klassisch` | `classic` |

</details>

<details><summary>Keys inside stored data (50; `[]` = every entry)</summary>

| Former | New key |
|---|---|
| `trashBins[].smart.auto.abhaken` | `tickOff` |
| `roomSchedules[].smart.auto.abhaken` | `tickOff` |
| `houseMaintenance[].smart.auto.abhaken` | `tickOff` |
| `familyLists[].trip.place.titel` | `title` |
| `familyLists[].trip.place.zusatz` | `addition` |
| `familyLists[].trip.place.land` | `country` |
| `recipes[].quelle` | `source` |
| `recipes[].oeffentlich` | `public` |
| `recipes[].source.familie` | `family` |
| `recipes[].source.datei` | `file` |
| `shoppingLists[].kasse` | `fund` |
| `shoppingPlans[].auto.zeit` | `time` |
| `shoppingPlans[].auto.wer` | `who` |
| `shoppingPlans[].auto.minuten` | `minutes` |
| `shoppingPlans[].auto.listen` | `lists` |
| `members[].kid.sonne` | `sunset` |
| `members[].kid.times.morgens` | `morning` |
| `members[].kid.times.mittags` | `midday` |
| `members[].kid.times.nachmittags` | `afternoon` |
| `members[].kid.times.abends` | `evening` |
| `members[].kid.times.nacht` | `night` |
| `members[].kidStarBase.bis` | `until` |
| `funds.data.contracts[].fixkosten` | `fixedCosts` |
| `funds.data.vehicles[].tires.sets.sommer` | `summer` |
| `funds.data.vehicles[].tires.sets.ganzjahr` | `allseason` |
| `funds.data.homes[].fix.nk` | `utilities` |
| `funds.data.homes[].fix.stellplatz` | `parking` |
| `funds.data.homes[].fix.hausgeld` | `service_charge` |
| `funds.data.homes[].fix.grundsteuer` | `property_tax` |
| `funds.data.homes[].fix.abgaben` | `levies` |
| `funds.data.homes[].fix.gebaeude` | `building_insurance` |
| `funds.data.homes[].fix.let_nk` | `let_utilities` |
| `profiles.design_settings.values.sprache` | `language` |
| `profiles.design_settings.values.land` | `country` |
| `profiles.design_settings.values.waehrung` | `currency` |
| `profiles.design_settings.values.zahlen` | `numbers` |
| `profiles.design_settings.values.temperatur` | `temperature` |
| `profiles.design_settings.values.tempEinheit` | `tempUnit` |
| `profiles.design_settings.values.laenge` | `length` |
| `profiles.design_settings.values.laengeEinheit` | `lengthUnit` |
| `profiles.design_settings.values.masse` | `mass` |
| `profiles.design_settings.values.masseEinheit` | `massUnit` |
| `profiles.design_settings.values.geldSym` | `moneySymbol` |
| `profiles.design_settings.values.geldVorne` | `moneyBefore` |
| `profiles.design_settings.values.geldDez` | `moneyDecimal` |
| `profiles.design_settings.values.geldTsd` | `moneyGroup` |
| `profiles.design_settings.values.geldNk` | `moneyDigits` |
| `profiles.design_settings.values.notrufPolizei` | `emergencyPolice` |
| `profiles.design_settings.values.notrufRettung` | `emergencyRescue` |
| `profiles.design_settings.values.notrufFeuer` | `emergencyFire` |

</details>

### Server

<details><summary>Module paths (31) – the former path forwards</summary>

| Former file | New file |
|---|---|
| `pinn-aufgaben.js` | `pinn-tasks.js` |
| `pinn-ausblick.js` | `pinn-outlook.js` |
| `pinn-benutzer.js` | `pinn-users.js` |
| `pinn-bereiche.js` | `pinn-areas.js` |
| `pinn-dokumente.js` | `pinn-documents.js` |
| `pinn-einrichtung.js` | `pinn-setupwizard.js` |
| `pinn-erweiterungen.js` | `pinn-addons.js` |
| `pinn-familie-geburtstag.js` | `pinn-family-birthdays.js` |
| `pinn-finanzen.js` | `pinn-finance.js` |
| `pinn-geburtstage.js` | `pinn-birthdays.js` |
| `pinn-hinweise.js` | `pinn-notices.js` |
| `pinn-kalender-konten.js` | `pinn-calendar-accounts.js` |
| `pinn-kalender.js` | `pinn-calendars.js` |
| `pinn-karte.js` | `pinn-map.js` |
| `pinn-kassen.js` | `pinn-funds.js` |
| `pinn-ki.js` | `pinn-ai.js` |
| `pinn-kinderschutz.js` | `pinn-kidsguard.js` |
| `pinn-kurse.js` | `pinn-quotes.js` |
| `pinn-muell.js` | `pinn-waste.js` |
| `pinn-netz.js` | `pinn-network.js` |
| `pinn-packliste.js` | `pinn-packinglist.js` |
| `pinn-protokoll.js` | `pinn-errorlog.js` |
| `pinn-rezepte.js` | `pinn-recipes.js` |
| `pinn-schnittstelle.js` | `pinn-addonapi.js` |
| `pinn-sicherabruf.js` | `pinn-safefetch.js` |
| `pinn-sitzungen.js` | `pinn-sessions.js` |
| `pinn-textkern.js` | `pinn-textcore.js` |
| `pinn-vertraege.js` | `pinn-contracts.js` |
| `pinn-vorrat.js` | `pinn-pantry.js` |
| `pinn-zeit.js` | `pinn-time.js` |
| `pinn-zuhause.js` | `pinn-residence.js` |

</details>
<details><summary>Former export names (25 modules)</summary>

**`calendar-sync.js`**

| Former | New |
|---|---|
| `kalenderPfad` | `calendarPath` |
| `LEGACY_KALENDER_FILE_PATH` | `LEGACY_CALENDAR_FILE_PATH` |

**`pinn-alarm.js`**

| Former | New |
|---|---|
| `besucher` | `visitor` |
| `melde` | `report` |
| `zaehle` | `count` |
| `zaehleUndMelde` | `countAndReport` |

**`pinn-banner.js`**

| Former | New |
|---|---|
| `cleanArt` | `cleanKind` |

**`pinn-calendar-accounts.js`**

| Former | New |
|---|---|
| `ARTEN` | `KINDS` |
| `kontoName` | `accountName` |
| `validArt` | `validKind` |

**`pinn-calendars.js`**

| Former | New |
|---|---|
| `FARBEN` | `COLORS` |

**`pinn-contracts.js`**

| Former | New |
|---|---|
| `DOKS` | `DOCS` |

**`pinn-dashboard.js`**

| Former | New |
|---|---|
| `doppelteZusammenfuehren` | `mergeDuplicates` |
| `GERAETE` | `DEVICES` |
| `HINTERGRUND` | `BACKGROUND` |

**`pinn-documents.js`**

| Former | New |
|---|---|
| `DOKS` | `DOCS` |

**`pinn-errorlog.js`**

| Former | New |
|---|---|
| `aufraeumen` | `cleanup` |
| `behoben` | `fixed` |
| `eintrag` | `entry` |
| `fehler` | `error` |
| `kurz` | `short` |
| `leeren` | `clear` |
| `liste` | `list` |
| `warnung` | `warning` |

**`pinn-export.js`**

| Former | New |
|---|---|
| `datei` | `file` |
| `sammlung` | `collection` |
| `sammlungen` | `collections` |
| `uebersicht` | `overview` |

**`pinn-funds.js`**

| Former | New |
|---|---|
| `defaultKasse` | `defaultFund` |
| `KASSEN` | `FUNDS` |
| `parseDaten` | `parseData` |

**`pinn-network.js`**

| Former | New |
|---|---|
| `ENV_NETZE` | `ENV_NETWORKS` |
| `isIntern` | `isInternal` |
| `sperrSchluessel` | `lockKey` |
| `vonAussen` | `fromOutside` |

**`pinn-notices.js`**

| Former | New |
|---|---|
| `kasseDataSaved` | `fundDataSaved` |

**`pinn-push.js`**

| Former | New |
|---|---|
| `PUSH_ABOS` | `PUSH_SUBSCRIPTIONS` |
| `PUSH_NACHRICHTEN` | `PUSH_MESSAGES` |

**`pinn-quotes.js`**

| Former | New |
|---|---|
| `getKurse` | `getQuotes` |

**`pinn-recipes.js`**

| Former | New |
|---|---|
| `OEFFENTLICH` | `PUBLIC` |
| `REZEPTE_FAMILIE` | `RECIPES_FAMILY` |

**`pinn-residence.js`**

| Former | New |
|---|---|
| `LAENDER` | `COUNTRIES` |

**`pinn-sessions.js`**

| Former | New |
|---|---|
| `abmelden` | `logout` |
| `aboLebt` | `subscriptionAlive` |
| `agentOhneVersion` | `agentWithoutVersion` |
| `alleAbmelden` | `logoutAll` |
| `aufraeumen` | `cleanup` |
| `beimAnmelden` | `onLogin` |
| `doppelteZusammenfuehren` | `mergeDuplicates` |
| `entferneAndere` | `removeOthers` |
| `entsperren` | `unlock` |
| `erneuerePush` | `renewPush` |
| `geraetKennung` | `deviceKey` |
| `geraetMelden` | `reportDevice` |
| `hatPush` | `hasPush` |
| `ipFehlversuch` | `ipFailedAttempt` |
| `ipGesperrt` | `ipBlocked` |
| `kurzId` | `shortId` |
| `liste` | `list` |
| `meldeSperre` | `reportLock` |
| `merkePush` | `rememberPush` |
| `merkmalOf` | `traitOf` |
| `pruefe` | `check` |
| `uebersicht` | `overview` |
| `umbenennen` | `rename` |
| `vergissPush` | `forgetPush` |
| `waisenPushEntfernen` | `removeOrphanPush` |

**`pinn-setupwizard.js`**

| Former | New |
|---|---|
| `fehler` | `error` |
| `FELDER` | `FIELDS` |
| `neustart` | `restart` |
| `neustartErledigt` | `restartDone` |
| `neustartFaellig` | `restartDue` |
| `offen` | `open` |
| `ordnerStatus` | `folderStatus` |
| `wert` | `value` |

**`pinn-smarthome.js`**

| Former | New |
|---|---|
| `ausschalten` | `turnOff` |
| `automatik` | `automatic` |
| `einrichten` | `setUp` |
| `gemeldet` | `reported` |
| `haAusfuehren` | `haExecute` |
| `haEntitaeten` | `haEntities` |
| `haSauger` | `haVacuum` |
| `haTrennen` | `haDisconnect` |
| `haVerbinden` | `haConnect` |

**`pinn-sos.js`**

| Former | New |
|---|---|
| `aktiv` | `active` |
| `notrufFuer` | `emergencyCallFor` |

**`pinn-system.js`**

| Former | New |
|---|---|
| `autoAnsicht` | `autoView` |
| `autoBereinigen` | `autoClean` |
| `autoFaellig` | `autoDue` |
| `autoLesen` | `autoRead` |
| `autoNaechste` | `autoNext` |
| `autoPruefen` | `autoCheck` |
| `autoSetzen` | `autoSet` |
| `installierteVersion` | `installedVersion` |
| `kurzStatus` | `shortStatus` |
| `rechte` | `rights` |
| `releasePruefen` | `checkRelease` |
| `setzeRechte` | `setRights` |
| `sichern` | `backup` |
| `updateHinweise` | `updateNotices` |
| `vergleiche` | `compareVersions` |
| `vorabInfo` | `prereleaseInfo` |
| `vorabPruefen` | `checkPrerelease` |
| `vorabStand` | `prereleaseState` |
| `wiederherstellen` | `restore` |

**`pinn-tasks.js`**

| Former | New |
|---|---|
| `AUFGABEN` | `TASKS` |
| `ensureVerlauf` | `ensureHistory` |
| `muellInfo` | `wasteInfo` |
| `statistik` | `statistics` |

**`pinn-users.js`**

| Former | New |
|---|---|
| `FAMILIEN` | `FAMILIES` |

**`pinn-waste.js`**

| Former | New |
|---|---|
| `aktualisieren` | `update` |
| `datei` | `file` |
| `entfernen` | `remove` |
| `naechsteTage` | `nextDays` |
| `optionen` | `options` |
| `suche` | `search` |
| `termineAm` | `eventsOn` |
| `uebernehmen` | `take` |

</details>
<details><summary>Routes of the core (146)</summary>

| Former | New |
|---|---|
| `/api/pinn/apple-status` | `/api/pinn/apple/status` |
| `/api/pinn/apple-zugang` | `/api/pinn/apple/access` |
| `/api/pinn/apple-zugang/loeschen` | `/api/pinn/apple/access/delete` |
| `/api/pinn/aufgaben` | `/api/pinn/tasks` |
| `/api/pinn/aufgaben/belohnung` | `/api/pinn/tasks/reward` |
| `/api/pinn/aufgaben/erledigt` | `/api/pinn/tasks/done` |
| `/api/pinn/aufgaben/haushalt-jetzt` | `/api/pinn/tasks/household-now` |
| `/api/pinn/aufgaben/loeschen` | `/api/pinn/tasks/delete` |
| `/api/pinn/aufgaben/speichern` | `/api/pinn/tasks/save` |
| `/api/pinn/aufgaben/statistik` | `/api/pinn/tasks/statistics` |
| `/api/pinn/ausblick` | `/api/pinn/outlook` |
| `/api/pinn/ausblick/gesehen` | `/api/pinn/outlook/seen` |
| `/api/pinn/ausblick/push` | `/api/pinn/outlook/push` |
| `/api/pinn/banner/bild` | `/api/pinn/banner/image` |
| `/api/pinn/bereiche` | `/api/pinn/areas` |
| `/api/pinn/bereiche/speichern` | `/api/pinn/areas/save` |
| `/api/pinn/dashboard/aktivieren` | `/api/pinn/dashboard/activate` |
| `/api/pinn/dashboard/geraet-entfernen` | `/api/pinn/dashboard/device-remove` |
| `/api/pinn/dashboard/geraete` | `/api/pinn/dashboard/devices` |
| `/api/pinn/dashboard/hintergrund` | `/api/pinn/dashboard/background` |
| `/api/pinn/dashboard/hintergrund-bild` | `/api/pinn/dashboard/background-image` |
| `/api/pinn/dashboard/pin-entfernen` | `/api/pinn/dashboard/pin-remove` |
| `/api/pinn/dashboard/pin-pruefen` | `/api/pinn/dashboard/pin-check` |
| `/api/pinn/dashboard/profile` | `/api/pinn/dashboard/profiles` |
| `/api/pinn/dokumente/pruefen` | `/api/pinn/documents/check` |
| `/api/pinn/einrichtung` | `/api/pinn/setup` |
| `/api/pinn/einrichtung/abschliessen` | `/api/pinn/setup/finish` |
| `/api/pinn/einrichtung/neustart` | `/api/pinn/setup/restart` |
| `/api/pinn/einrichtung/offen` | `/api/pinn/setup/open` |
| `/api/pinn/einrichtung/speichern` | `/api/pinn/setup/save` |
| `/api/pinn/einrichtung/test` | `/api/pinn/setup/test` |
| `/api/pinn/erweiterungen` | `/api/pinn/addons` |
| `/api/pinn/erweiterungen/aktualisieren` | `/api/pinn/addons/update` |
| `/api/pinn/erweiterungen/auto` | `/api/pinn/addons/auto` |
| `/api/pinn/erweiterungen/daten-loeschen` | `/api/pinn/addons/delete-data` |
| `/api/pinn/erweiterungen/fehler` | `/api/pinn/addons/error` |
| `/api/pinn/erweiterungen/laden` | `/api/pinn/addons/load` |
| `/api/pinn/erweiterungen/privat` | `/api/pinn/addons/private` |
| `/api/pinn/erweiterungen/privat-pruefen` | `/api/pinn/addons/private-check` |
| `/api/pinn/erweiterungen/schalten` | `/api/pinn/addons/switch` |
| `/api/pinn/erweiterungen/wiederherstellen` | `/api/pinn/addons/restore` |
| `/api/pinn/erweiterungen/zurueck` | `/api/pinn/addons/revert` |
| `/api/pinn/export/datei` | `/api/pinn/export/file` |
| `/api/pinn/export/sammlung` | `/api/pinn/export/collection` |
| `/api/pinn/export/uebersicht` | `/api/pinn/export/overview` |
| `/api/pinn/familie` | `/api/pinn/family` |
| `/api/pinn/familien` | `/api/pinn/families` |
| `/api/pinn/familien/create` | `/api/pinn/families/create` |
| `/api/pinn/familien/delete` | `/api/pinn/families/delete` |
| `/api/pinn/familien/rename` | `/api/pinn/families/rename` |
| `/api/pinn/finanzen` | `/api/pinn/finance` |
| `/api/pinn/finanzen/loeschen` | `/api/pinn/finance/delete` |
| `/api/pinn/finanzen/speichern` | `/api/pinn/finance/save` |
| `/api/pinn/geburtstag` | `/api/pinn/birthday` |
| `/api/pinn/geburtstag/gesehen` | `/api/pinn/birthday/seen` |
| `/api/pinn/geburtstage` | `/api/pinn/birthdays` |
| `/api/pinn/geburtstage/aktualisieren` | `/api/pinn/birthdays/refresh` |
| `/api/pinn/google-status` | `/api/pinn/google/status` |
| `/api/pinn/google/loeschen` | `/api/pinn/google/delete` |
| `/api/pinn/hinweise` | `/api/pinn/notices` |
| `/api/pinn/kalender` | `/api/pinn/calendar` |
| `/api/pinn/kalender/eigene` | `/api/pinn/calendar/own` |
| `/api/pinn/kalender/eigene/loeschen` | `/api/pinn/calendar/own/delete` |
| `/api/pinn/kalender/eigene/speichern` | `/api/pinn/calendar/own/save` |
| `/api/pinn/kalender/konten` | `/api/pinn/calendar/accounts` |
| `/api/pinn/kalender/konten/apple` | `/api/pinn/calendar/accounts/apple` |
| `/api/pinn/kalender/konten/auswahl` | `/api/pinn/calendar/accounts/selection` |
| `/api/pinn/kalender/konten/caldav` | `/api/pinn/calendar/accounts/caldav` |
| `/api/pinn/kalender/konten/google-client` | `/api/pinn/calendar/accounts/google-client` |
| `/api/pinn/kalender/konten/google/start` | `/api/pinn/calendar/accounts/google/start` |
| `/api/pinn/kalender/konten/liste` | `/api/pinn/calendar/accounts/list` |
| `/api/pinn/kalender/konten/trennen` | `/api/pinn/calendar/accounts/disconnect` |
| `/api/pinn/kassen` | `/api/pinn/funds` |
| `/api/pinn/kassen/diagnose` | `/api/pinn/funds/diagnosis` |
| `/api/pinn/kassen/einstellungen` | `/api/pinn/funds/settings` |
| `/api/pinn/kassen/loeschen` | `/api/pinn/funds/delete` |
| `/api/pinn/kassen/retten` | `/api/pinn/funds/rescue` |
| `/api/pinn/kassen/sicherung` | `/api/pinn/funds/backup` |
| `/api/pinn/kassen/speichern` | `/api/pinn/funds/save` |
| `/api/pinn/kassen/verlassen` | `/api/pinn/funds/leave` |
| `/api/pinn/ki/elternbrief` | `/api/pinn/ai/parent-letter` |
| `/api/pinn/ki/packung` | `/api/pinn/ai/package` |
| `/api/pinn/ki/rezept` | `/api/pinn/ai/recipe` |
| `/api/pinn/ki/status` | `/api/pinn/ai/status` |
| `/api/pinn/ki/stundenplan` | `/api/pinn/ai/timetable` |
| `/api/pinn/ki/zaehler` | `/api/pinn/ai/meter` |
| `/api/pinn/kurse` | `/api/pinn/quotes` |
| `/api/pinn/muell` | `/api/pinn/waste` |
| `/api/pinn/muell/aktualisieren` | `/api/pinn/waste/refresh` |
| `/api/pinn/muell/datei` | `/api/pinn/waste/file` |
| `/api/pinn/muell/entfernen` | `/api/pinn/waste/remove` |
| `/api/pinn/muell/optionen` | `/api/pinn/waste/options` |
| `/api/pinn/muell/suche` | `/api/pinn/waste/search` |
| `/api/pinn/muell/uebernehmen` | `/api/pinn/waste/apply` |
| `/api/pinn/netz/pruefen` | `/api/pinn/network/check` |
| `/api/pinn/ortung/kachel/{z}/{x}/{y}` | `/api/pinn/map/tile/{z}/{x}/{y}` |
| `/api/pinn/ortung/sos` | `/api/pinn/sos` |
| `/api/pinn/ortung/sos-ausloesen` | `/api/pinn/sos/trigger` |
| `/api/pinn/ortung/sos-ende` | `/api/pinn/sos/end` |
| `/api/pinn/ortung/suche` | `/api/pinn/map/search` |
| `/api/pinn/protokoll` | `/api/pinn/errorlog` |
| `/api/pinn/protokoll/kurz` | `/api/pinn/errorlog/short` |
| `/api/pinn/protokoll/leeren` | `/api/pinn/errorlog/clear` |
| `/api/pinn/push/abholen` | `/api/pinn/push/fetch` |
| `/api/pinn/push/abo` | `/api/pinn/push/subscription` |
| `/api/pinn/push/abo-erneuern` | `/api/pinn/push/subscription-renew` |
| `/api/pinn/push/abo-loeschen` | `/api/pinn/push/subscription-delete` |
| `/api/pinn/push/einstellungen` | `/api/pinn/push/settings` |
| `/api/pinn/push/faellige` | `/api/pinn/push/due` |
| `/api/pinn/push/kinderseite` | `/api/pinn/push/kids-page` |
| `/api/pinn/push/schluessel` | `/api/pinn/push/key` |
| `/api/pinn/rezepte/oeffentlich` | `/api/pinn/recipes/public` |
| `/api/pinn/sitzungen` | `/api/pinn/sessions` |
| `/api/pinn/sitzungen/abmelden` | `/api/pinn/sessions/logout` |
| `/api/pinn/sitzungen/alle-abmelden` | `/api/pinn/sessions/logout-all` |
| `/api/pinn/sitzungen/entsperren` | `/api/pinn/sessions/unlock` |
| `/api/pinn/sitzungen/geraet` | `/api/pinn/sessions/device` |
| `/api/pinn/sitzungen/uebersicht` | `/api/pinn/sessions/overview` |
| `/api/pinn/sitzungen/umbenennen` | `/api/pinn/sessions/rename` |
| `/api/pinn/smart/ausschalten` | `/api/pinn/smart/turn-off` |
| `/api/pinn/smart/automatik` | `/api/pinn/smart/automatic` |
| `/api/pinn/smart/einrichten` | `/api/pinn/smart/set-up` |
| `/api/pinn/smart/gemeldet` | `/api/pinn/smart/reported` |
| `/api/pinn/smart/ha/ausfuehren` | `/api/pinn/smart/ha/execute` |
| `/api/pinn/smart/ha/entitaeten` | `/api/pinn/smart/ha/entities` |
| `/api/pinn/smart/ha/sauger` | `/api/pinn/smart/ha/vacuum` |
| `/api/pinn/smart/ha/trennen` | `/api/pinn/smart/ha/disconnect` |
| `/api/pinn/smart/ha/verbinden` | `/api/pinn/smart/ha/connect` |
| `/api/pinn/smart/ha/zustand` | `/api/pinn/smart/ha/state` |
| `/api/pinn/system/rechte` | `/api/pinn/system/permissions` |
| `/api/pinn/system/sichern` | `/api/pinn/system/backup` |
| `/api/pinn/system/wiederherstellen` | `/api/pinn/system/restore` |
| `/api/pinn/users/create-gast` | `/api/pinn/users/create-guest` |
| `/api/pinn/vertraege/pruefen` | `/api/pinn/contracts/check` |
| `/api/pinn/vorrat/barcode` | `/api/pinn/pantry/barcode` |
| `/api/pinn/vorrat/pruefen` | `/api/pinn/pantry/check` |
| `/api/pinn/zeit` | `/api/pinn/time` |
| `/api/pinn/zuhause` | `/api/pinn/residence` |
| `/api/pinn/zuhause/adresse` | `/api/pinn/residence/address` |
| `/api/pinn/zuhause/entfernen` | `/api/pinn/residence/remove` |
| `/api/pinn/zuhause/ferien` | `/api/pinn/residence/holidays` |
| `/api/pinn/zuhause/optionen` | `/api/pinn/residence/options` |
| `/api/pinn/zuhause/reisewetter` | `/api/pinn/residence/travel-weather` |
| `/api/pinn/zuhause/suche` | `/api/pinn/residence/search` |
| `/api/pinn/zuhause/wetter` | `/api/pinn/residence/weather` |
| `/api/pinn/zuhause/wetter-tag` | `/api/pinn/residence/weather-day` |

</details>
<details><summary>Query parameters (13) and headers (3)</summary>

| Former | New |
|---|---|
| `benutzer` | `user` |
| `bereich` | `area` |
| `datensatz` | `record` |
| `familie` | `family` |
| `jahr` | `year` |
| `pruefen` | `check` |
| `sammlung` | `collection` |
| `schluessel` | `key` |
| `sprache` | `language` |
| `stand` | `revision` |
| `tage` | `days` |
| `vorab` | `prerelease` |
| `weit` | `wide` |

| Former | New |
|---|---|
| `X-Pinn-Abgemeldet` | `X-Pinn-Signed-Out` |
| `X-Pinn-Geraet` | `X-Pinn-Device` |
| `X-Pinn-Geraet-Id` | `X-Pinn-Device-Id` |

</details>
<details><summary>Keys of answers and requests (291)</summary>

| Former | New |
|---|---|
| `ab` | `from` |
| `abgebaut` | `retired` |
| `abgemeldet` | `signedOut` |
| `abruf` | `fetched` |
| `abrufAnzahl` | `fetchCount` |
| `adresse` | `address` |
| `aenderung` | `changes` |
| `akku` | `battery` |
| `aktion` | `action` |
| `aktionen` | `actions` |
| `aktiv` | `active` |
| `aktuell` | `current` |
| `aktuellOhneSitzung` | `currentWithoutSession` |
| `alle` | `all` |
| `alleErledigt` | `allDone` |
| `alt` | `old` |
| `an` | `on` |
| `anbieter` | `provider` |
| `anzahl` | `count` |
| `anzeigen` | `show` |
| `art` | `kind` |
| `arten` | `kinds` |
| `aufgabe` | `task` |
| `aufgaben` | `tasks` |
| `ausgabe` | `expense` |
| `ausgaben` | `expenses` |
| `ausgeblendet` | `hidden` |
| `ausgelassen` | `omitted` |
| `ausserhalb` | `outOfRange` |
| `ausstehend` | `pending` |
| `auswahl` | `selection` |
| `behoben` | `fixed` |
| `belegt` | `busy` |
| `belegtMit` | `busyWith` |
| `benutzer` | `user` |
| `bereich` | `area` |
| `bereiche` | `areas` |
| `bereit` | `ready` |
| `besitzer` | `owner` |
| `betrieb` | `runtime` |
| `bild` | `image` |
| `bis` | `until` |
| `bisVorhersage` | `forecastUntil` |
| `boeen` | `gusts` |
| `brief` | `letter` |
| `bundesland` | `state` |
| `bundeslandName` | `stateName` |
| `darf` | `allowed` |
| `darfAendern` | `canEdit` |
| `datei` | `file` |
| `dateien` | `files` |
| `dateiname` | `fileName` |
| `daten` | `data` |
| `datensaetze` | `records` |
| `datensatz` | `record` |
| `datentyp` | `dataType` |
| `datum` | `date` |
| `dieses` | `current` |
| `eigene` | `own` |
| `eigenes` | `own` |
| `eigenname` | `customName` |
| `eingabe` | `input` |
| `eingereiht` | `queued` |
| `eingerichtet` | `configured` |
| `einheit` | `unit` |
| `einrichtungen` | `places` |
| `eintraege` | `entries` |
| `ende` | `end` |
| `entitaeten` | `entities` |
| `entsorger` | `company` |
| `ergebnis` | `result` |
| `erkannt` | `detected` |
| `erlaubt` | `allowedHosts` |
| `erledigt` | `done` |
| `ersatz` | `fallback` |
| `erstes` | `first` |
| `exportiertVon` | `exportedBy` |
| `extern` | `external` |
| `externName` | `externalName` |
| `falsch` | `wrong` |
| `familie` | `family` |
| `familien` | `families` |
| `familiengruppe` | `familyGroup` |
| `familienName` | `familyName` |
| `farbe` | `color` |
| `fehler` | `error` |
| `fehlt` | `missing` |
| `fehlversuche` | `failedAttempts` |
| `feiertage` | `holidays` |
| `feld` | `field` |
| `felder` | `fields` |
| `ferien` | `schoolHolidays` |
| `fertig` | `finished` |
| `feuchte` | `humidity` |
| `frisch` | `fresh` |
| `fuer` | `usedBy` |
| `geaendert` | `changed` |
| `gebunden` | `bound` |
| `gef` | `feels` |
| `gefMax` | `feelsMax` |
| `gefMin` | `feelsMin` |
| `gefunden` | `found` |
| `geloescht` | `deleted` |
| `genau` | `accuracy` |
| `genug` | `limitReached` |
| `geprueft` | `checked` |
| `geraet` | `device` |
| `geraete` | `devices` |
| `gesehen` | `seen` |
| `gesetzt` | `isSet` |
| `gespeichert` | `saved` |
| `gesperrt` | `locked` |
| `gestartet` | `started` |
| `geteilt` | `shared` |
| `gleich` | `same` |
| `groesse` | `size` |
| `grund` | `reason` |
| `haNetz` | `haNetwork` |
| `hatte` | `wasOn` |
| `hauptadmin` | `mainAdmin` |
| `haushaltskasse` | `householdFund` |
| `heimwege` | `waysHome` |
| `herkunft` | `origin` |
| `heute` | `today` |
| `hilfsIp` | `helperIp` |
| `hintergrund` | `background` |
| `hinweis` | `hint` |
| `hinweise` | `notices` |
| `installiert` | `installed` |
| `intern` | `internal` |
| `jahr` | `year` |
| `jahre` | `years` |
| `jetzt` | `current` |
| `kalender` | `calendars` |
| `karte` | `interface` |
| `kasse` | `fund` |
| `kassen` | `funds` |
| `katalog` | `catalog` |
| `kategorie` | `category` |
| `kategorien` | `categories` |
| `keine` | `none` |
| `keinOrt` | `noPlace` |
| `ki` | `ai` |
| `kinder` | `children` |
| `kinderseite` | `kidsPage` |
| `klasse` | `schoolClass` |
| `konten` | `accounts` |
| `konto` | `account` |
| `kurse` | `quotes` |
| `kurz` | `short` |
| `kurzbefehl` | `shortcut` |
| `laeden` | `shops` |
| `land` | `country` |
| `lauf` | `run` |
| `laufInfo` | `runInfo` |
| `letzte` | `last` |
| `letzter` | `last` |
| `liste` | `list` |
| `marke` | `brand` |
| `masse` | `measures` |
| `mein` | `mine` |
| `meldung` | `message` |
| `menge` | `quantity` |
| `mit` | `withDeps` |
| `mitglied` | `member` |
| `mitglieder` | `members` |
| `modell` | `model` |
| `monat` | `month` |
| `muell` | `waste` |
| `nachricht` | `notification` |
| `naechste` | `next` |
| `naechster` | `next` |
| `netz` | `network` |
| `neu` | `new` |
| `neuer` | `newer` |
| `neueste` | `latest` |
| `neustart` | `restart` |
| `neustartNoetig` | `restartNeeded` |
| `nichtEnthalten` | `notIncluded` |
| `notizen` | `notes` |
| `nummer` | `number` |
| `nurLesen` | `readOnly` |
| `nurPush` | `pushOnly` |
| `nurZone` | `zoneOnly` |
| `offen` | `open` |
| `offenAnzeigen` | `showOpen` |
| `ohneSitzung` | `noSession` |
| `optionen` | `options` |
| `ordner` | `folders` |
| `ort` | `city` |
| `packung` | `pack` |
| `passwort` | `password` |
| `pflanzen` | `plants` |
| `pflicht` | `required` |
| `plz` | `postcode` |
| `privat` | `private` |
| `profile` | `profiles` |
| `quelle` | `source` |
| `quellen` | `sources` |
| `raeume` | `rooms` |
| `raeumeFehler` | `roomsError` |
| `raum` | `room` |
| `regeln` | `rules` |
| `regenStd` | `rainHours` |
| `rezept` | `recipe` |
| `rezepte` | `recipes` |
| `rezeptId` | `recipeId` |
| `rhythmus` | `rhythm` |
| `richtung` | `direction` |
| `rohtyp` | `rawType` |
| `rolle` | `role` |
| `sammlung` | `collection` |
| `sammlungen` | `collections` |
| `schlange` | `queue` |
| `schluessel` | `key` |
| `schritt` | `step` |
| `seit` | `since` |
| `seiten` | `pages` |
| `sekunden` | `seconds` |
| `sensoren` | `sensors` |
| `sicherung` | `backup` |
| `sicherungen` | `backups` |
| `sitzungen` | `sessions` |
| `sofort` | `now` |
| `sonne` | `sun` |
| `sperre` | `lock` |
| `sprache` | `language` |
| `stand` | `revision` |
| `standard` | `isDefault` |
| `sterne` | `stars` |
| `stil` | `style` |
| `strasse` | `street` |
| `stufe` | `level` |
| `stunden` | `hours` |
| `stundenplan` | `timetable` |
| `systemrechte` | `systemRights` |
| `tage` | `days` |
| `teile` | `parts` |
| `temperatur` | `temperature` |
| `tempo` | `speed` |
| `termine` | `events` |
| `titel` | `title` |
| `treffer` | `results` |
| `typ` | `type` |
| `ueberholt` | `superseded` |
| `uebernommen` | `applied` |
| `uebersprungen` | `skipped` |
| `uhrzeit` | `clock` |
| `umfang` | `scope` |
| `ungueltig` | `invalid` |
| `unsicher` | `uncertain` |
| `unveraendert` | `unchanged` |
| `verbunden` | `connected` |
| `verfuegbar` | `available` |
| `vergangen` | `past` |
| `verpasst` | `missed` |
| `verschickt` | `sent` |
| `verwaist` | `orphaned` |
| `verzoegert` | `delayed` |
| `vollstaendig` | `complete` |
| `von` | `from` |
| `vorab` | `prerelease` |
| `vorabStand` | `prereleaseState` |
| `vorbei` | `over` |
| `vorher` | `previous` |
| `warnung` | `warning` |
| `warnungen` | `warnings` |
| `wartend` | `waiting` |
| `wartung` | `maintenance` |
| `wasser` | `water` |
| `wechsel` | `transitions` |
| `weg` | `removed` |
| `weiterleitung` | `redirectUri` |
| `wer` | `who` |
| `wert` | `value` |
| `werte` | `values` |
| `wiederhergestellt` | `restored` |
| `wo` | `where` |
| `woche` | `week` |
| `wochen` | `weeks` |
| `wohnform` | `housing` |
| `zaehler` | `meter` |
| `zaehlerSeit` | `countsSince` |
| `zahlenAnzeigen` | `showCounts` |
| `zeit` | `time` |
| `ziel` | `target` |
| `zuAlt` | `tooOld` |
| `zuhause` | `home` |
| `zuletzt` | `lastSeen` |
| `zusatz` | `addition` |
| `zustand` | `state` |

</details>

### App

<details><summary>Global functions and variables (220)</summary>

| Former | New |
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
| `LS_RECIPE_KI` | `LS_RECIPE_AI` |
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
| `pinnRuhe` | `pinnIdle` |
| `pnReptilArt` | `pnReptileKind` |
| `readAufgabenCache` | `readTaskRecordsCache` |
| `rebuildAufgaben` | `rebuildTaskRecords` |
| `rebuildAusgaben` | `rebuildExpenses` |
| `RECIPE_KI_MAX_PDF` | `RECIPE_AI_MAX_PDF` |
| `recipeDetailOpenedFromUebersicht` | `recipeDetailOpenedFromOverview` |
| `recipeKiApply` | `recipeAiApply` |
| `recipeKiBusy` | `recipeAiBusy` |
| `recipeKiEnabled` | `recipeAiEnabled` |
| `recipeKiFilePart` | `recipeAiFilePart` |
| `recipeKiImagePart` | `recipeAiImagePart` |
| `recipeKiImport` | `recipeAiImport` |
| `recipeKiLoadStatus` | `recipeAiLoadStatus` |
| `recipeKiLocale` | `recipeAiLocale` |
| `recipeKiReadBase64` | `recipeAiReadBase64` |
| `recipeKiShowInfo` | `recipeAiShowInfo` |
| `recipeKiStatus` | `recipeAiStatus` |
| `recipeKiStatusPromise` | `recipeAiStatusPromise` |
| `recipeKiUpdateToggle` | `recipeAiUpdateToggle` |
| `recipeKiWanted` | `recipeAiWanted` |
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
| `skKiOn` | `skAiOn` |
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
<details><summary>Stored vocabulary (78 tables: link parameters, tags, categories, views, tiles …)</summary>

**`addon`**

| Former | New |
|---|---|
| `abstimmung` | `polls` |
| `ausleihe` | `lending` |
| `dienstplan` | `shifts` |
| `fahrzeuge` | `vehicles` |
| `gesundheit` | `health` |
| `haustiere` | `pets` |
| `kinder` | `kids` |
| `ortung` | `location` |
| `pinnwand` | `board` |
| `rueckblick` | `review` |
| `schule` | `school` |
| `sicherheit` | `security` |
| `sprache` | `voice` |
| `zuhause` | `home` |

**`calendarTarget`**

| Former | New |
|---|---|
| `ich` | `me` |
| `familie` | `family` |

**`contractAuto`**

| Former | New |
|---|---|
| `haus-miete` | `home-rent` |
| `haus-kredit` | `home-loan` |
| `haus-gebaeude` | `home-building` |
| `haus-hausgeld` | `home-service-charge` |
| `haus-grundsteuer` | `home-property-tax` |
| `haus-abgaben` | `home-levies` |
| `fz-steuer` | `vehicle-tax` |

**`contractCategory`**

| Former | New |
|---|---|
| `versicherung` | `insurance` |
| `energie` | `energy` |
| `mobilfunk` | `mobile` |
| `wohnen` | `housing` |
| `auto` | `car` |
| `freizeit` | `leisure` |
| `kredit` | `loans` |
| `zeitung` | `press` |
| `abgaben` | `taxes` |
| `sonstiges` | `other` |

**`darkAuto`**

| Former | New |
|---|---|
| `aus` | `off` |
| `zeit` | `time` |
| `sonne` | `sun` |

**`depotId`**

| Former | New |
|---|---|
| `haupt` | `main` |

**`docCategory`**

| Former | New |
|---|---|
| `gesundheit` | `health` |
| `kaufbelege` | `purchases` |
| `ausweise` | `ids` |
| `versicherungen` | `insurance` |
| `wohnen` | `housing` |
| `fahrzeuge` | `vehicles` |
| `arbeit` | `work` |
| `steuern` | `taxes` |
| `schule` | `school` |
| `anleitungen` | `manuals` |
| `haustiere` | `pets` |
| `sonstiges` | `other` |

**`docFields`**

| Former | New |
|---|---|
| `kauf` | `purchase` |
| `ablauf` | `expiry` |

**`errorCode`**

| Former | New |
|---|---|
| `fehler` | `error` |
| `rechte` | `rights` |
| `bestaetigen` | `confirm` |
| `netz` | `network` |
| `startpasswort` | `start_password` |
| `fehlt` | `missing` |
| `ungueltig` | `invalid` |
| `ip_fehlt` | `ip_missing` |
| `ko` | `rejected` |
| `gesperrt` | `blocked` |
| `aus` | `unreachable` |
| `unbekannt` | `unknown` |
| `ordner` | `folder` |
| `ordner_fehlt` | `folder_missing` |
| `ordner_schreibschutz` | `folder_read_only` |
| `beschaeftigt` | `busy` |
| `wartung` | `maintenance` |
| `datei` | `file` |
| `aktuell` | `up_to_date` |
| `speichern` | `save` |
| `zeit` | `time` |
| `rhythmus` | `rhythm` |
| `profil` | `profile` |
| `rolle` | `role` |
| `an` | `still_on` |
| `pfad` | `path` |
| `pruefsumme` | `checksum` |
| `gross` | `too_large` |
| `basisFehlt` | `base_missing` |
| `keineSicherung` | `no_backup` |
| `abhaengig` | `needs_bases` |
| `gebraucht` | `needed_by` |
| `keine` | `none` |
| `familie` | `family` |
| `sammlung` | `collection` |
| `datensatz` | `record` |
| `privat` | `private` |
| `abbruch` | `aborted` |
| `defekt` | `corrupt` |
| `sichern` | `backup` |
| `entpacken` | `unpack` |
| `laden` | `download` |
| `paket` | `package` |
| `installieren` | `install` |
| `hauptadmin` | `main_admin` |
| `alt` | `old` |

**`famTab`**

| Former | New |
|---|---|
| `schule` | `school` |
| `tiere` | `pets` |
| `ortung` | `location` |
| `gesundheit` | `health` |
| `notfall` | `health` |

**`finCategory`**

| Former | New |
|---|---|
| `lebensmittel` | `groceries` |
| `drogerie` | `drugstore` |
| `baumarkt` | `diy` |
| `haushalt` | `household` |
| `kleidung` | `clothing` |
| `gesundheit` | `health` |
| `mobilitaet` | `transport` |
| `essen_gehen` | `dining_out` |
| `freizeit` | `leisure` |
| `kinder` | `children` |
| `geschenke` | `gifts` |
| `abos` | `subscriptions` |
| `versicherungen` | `insurance` |
| `sparen` | `savings` |
| `einkommen` | `income` |
| `sonstiges` | `other` |
| `ausgleich` | `settlement` |

**`finDocType`**

| Former | New |
|---|---|
| `vertrag` | `contract` |
| `rechnung` | `invoice` |
| `beleg` | `receipt` |
| `kuendigung` | `cancellation` |
| `bestaetigung` | `confirmation` |
| `schreiben` | `letter` |
| `fzschein` | `registration` |
| `hubericht` | `inspection` |
| `werkstatt` | `workshop` |
| `garantie` | `warranty` |
| `sonstiges` | `other` |

**`finTab`**

| Former | New |
|---|---|
| `ausgaben` | `expenses` |
| `sparen` | `savings` |
| `taschengeld` | `allowance` |
| `vertraege` | `contracts` |

**`giftStatus`**

| Former | New |
|---|---|
| `idee` | `idea` |
| `besorgt` | `bought` |
| `verpackt` | `wrapped` |
| `verschenkt` | `given` |

**`goalKind`**

| Former | New |
|---|---|
| `aktie` | `share` |
| `fonds` | `fund` |
| `derivat` | `derivative` |
| `anleihe` | `bond` |
| `wertpapier` | `security` |
| `ziel` | `goal` |

**`googleLink`**

| Former | New |
|---|---|
| `verbunden` | `connected` |
| `fehler` | `error` |

**`gradient`**

| Former | New |
|---|---|
| `morgen` | `dawn` |
| `sonne` | `sun` |
| `lavendel` | `lavender` |
| `minze` | `mint` |
| `wald` | `forest` |
| `meer` | `sea` |
| `abend` | `evening` |
| `nacht` | `night` |

**`healthLink`**

| Former | New |
|---|---|
| `trinken` | `drink` |
| `medikamente` | `meds` |
| `haende` | `hands` |
| `sonne` | `sun` |
| `schlaf` | `bed` |
| `geschlafen` | `slept` |
| `obst` | `fruit` |
| `zecken` | `tick` |
| `vorsorge` | `checkup` |

**`homeDefectStatus`**

| Former | New |
|---|---|
| `offen` | `open` |
| `gemeldet` | `reported` |
| `behoben` | `fixed` |

**`homeFix`**

| Former | New |
|---|---|
| `nk` | `utilities` |
| `stellplatz` | `parking` |
| `hausgeld` | `service_charge` |
| `grundsteuer` | `property_tax` |
| `abgaben` | `levies` |
| `gebaeude` | `building_insurance` |
| `let_nk` | `let_utilities` |

**`homeHeating`**

| Former | New |
|---|---|
| `oel` | `oil` |
| `fernwaerme` | `district` |
| `waermepumpe` | `heat_pump` |
| `strom` | `electricity` |
| `sonstige` | `other` |

**`homeLogType`**

| Former | New |
|---|---|
| `moebel` | `furniture` |
| `geraet` | `appliance` |
| `boden` | `floor` |
| `handwerker` | `tradesman` |
| `reparatur` | `repair` |
| `garten` | `garden` |
| `nebenkosten` | `service_charges` |
| `energie` | `energy` |
| `steuer` | `tax` |
| `versicherung` | `insurance` |
| `sonstiges` | `other` |

**`homeMaintTemplate`**

| Former | New |
|---|---|
| `rauchmelder` | `smoke_alarm` |
| `entlueften` | `bleed_radiators` |
| `heizwartung` | `heating_service` |
| `dachrinne` | `gutter` |
| `dunstabzug` | `cooker_hood` |
| `lueftung` | `ventilation` |
| `wasserfilter` | `water_filter` |
| `abfluss` | `drain` |
| `waschmaschine` | `washing_machine` |
| `kuehlschrank` | `fridge` |
| `fi` | `rcd` |
| `aussenwasser` | `outdoor_tap` |
| `fugen` | `joints` |
| `fenster` | `windows` |
| `feuerloescher` | `fire_extinguisher` |
| `zaehler` | `meters` |
| `g_obstbaum` | `g_fruit_trees` |
| `g_beete` | `g_beds` |
| `g_vertikutieren` | `g_scarify` |
| `g_rasenduenger` | `g_lawn_feed` |
| `g_teich` | `g_pond` |
| `g_balkon` | `g_balcony` |
| `g_hecke` | `g_hedge` |
| `g_kuebel` | `g_tubs` |
| `g_laub` | `g_leaves` |
| `g_moebel` | `g_furniture` |
| `g_maeher` | `g_mower` |
| `g_regentonne` | `g_rain_barrel` |

**`homeMeterType`**

| Former | New |
|---|---|
| `strom` | `electricity` |
| `wasser` | `water` |
| `warmwasser` | `hot_water` |
| `waerme` | `heat` |
| `heizstrom` | `heating_electricity` |

**`homeMode`**

| Former | New |
|---|---|
| `miete` | `rent` |
| `eigentum` | `owned` |
| `vermietet` | `let` |

**`homeModule`**

| Former | New |
|---|---|
| `uebersicht` | `overview` |
| `maengel` | `defects` |
| `kosten` | `costs` |
| `zaehler` | `meters` |
| `wartung` | `maintenance` |
| `garten` | `garden` |
| `schluessel` | `keys` |

**`homePlantPlace`**

| Former | New |
|---|---|
| `innen` | `indoor` |
| `balkon` | `balcony` |
| `garten` | `garden` |

**`homePlantTemplate`**

| Former | New |
|---|---|
| `gruen` | `green` |
| `orchidee` | `orchid` |
| `kaktus` | `cactus` |
| `kraeuter` | `herbs` |
| `balkon` | `balcony` |
| `kuebel` | `tub` |
| `tomate` | `tomato` |
| `beet` | `bed` |
| `jung` | `young_tree` |
| `rasen` | `lawn` |
| `maehen` | `mow` |

**`homeProjectArea`**

| Former | New |
|---|---|
| `dach` | `roof` |
| `fassade` | `facade` |
| `fenster` | `windows` |
| `heizung` | `heating` |
| `bad` | `bathroom` |
| `kueche` | `kitchen` |
| `elektrik` | `electrics` |
| `boden` | `floor` |
| `waende` | `walls` |
| `keller` | `cellar` |
| `garten` | `garden` |
| `sonstiges` | `other` |

**`homeProjectStatus`**

| Former | New |
|---|---|
| `idee` | `idea` |
| `geplant` | `planned` |
| `laufend` | `running` |
| `fertig` | `done` |

**`homeReadingSource`**

| Former | New |
|---|---|
| `hand` | `manual` |
| `ki` | `ai` |

**`homeRentKind`**

| Former | New |
|---|---|
| `staffel` | `graduated` |

**`homeSeverity`**

| Former | New |
|---|---|
| `klein` | `minor` |
| `mittel` | `medium` |
| `gross` | `major` |

**`homeType`**

| Former | New |
|---|---|
| `wohnung` | `flat` |
| `haus` | `house` |
| `reihenhaus` | `terraced` |
| `mfh` | `apartment_building` |
| `zimmer` | `room` |

**`householdType`**

| Former | New |
|---|---|
| `familie` | `family` |
| `wg` | `shared_flat` |

**`huResult`**

| Former | New |
|---|---|
| `ohne Mängel` | `none` |
| `geringe Mängel` | `minor` |
| `erhebliche Mängel` | `major` |

**`kidPeriod`**

| Former | New |
|---|---|
| `ganztags` | `allday` |
| `morgens` | `morning` |
| `mittags` | `midday` |
| `nachmittags` | `afternoon` |
| `abends` | `evening` |
| `nacht` | `night` |

**`letterAction`**

| Former | New |
|---|---|
| `unterschreiben` | `sign` |
| `bezahlen` | `pay` |
| `mitbringen` | `bring` |
| `anmelden` | `register` |
| `lesen` | `read` |

**`linkParam`**

| Former | New |
|---|---|
| `aufgabe` | `task` |
| `termin` | `event` |
| `familie` | `family` |
| `ausblick` | `outlook` |
| `wobistdu` | `whereAreYou` |
| `seite` | `page` |
| `kasse` | `fund` |
| `heimweg` | `wayHome` |
| `liste` | `list` |
| `hinweise` | `notices` |
| `hinweis` | `note` |
| `vorrat` | `pantry` |
| `vertrag` | `contract` |
| `sterne` | `stars` |
| `protokoll` | `log` |
| `packliste` | `packingList` |
| `titel` | `title` |
| `dokument` | `document` |
| `geburtstag` | `birthday` |
| `konto` | `account` |
| `grund` | `reason` |
| `privat` | `personal` |
| `ausgabe` | `expense` |
| `rezept` | `recipe` |
| `mitglied` | `member` |
| `fahrzeug` | `vehicle` |
| `von` | `from` |
| `bis` | `until` |
| `ort` | `place` |
| `art` | `kind` |
| `schluessel` | `key` |
| `urlaub` | `trip` |
| `wetter` | `weather` |
| `essen` | `meals` |
| `listen` | `lists` |
| `einkauf` | `shopping` |
| `abstimmung` | `poll` |
| `leihe` | `loan` |
| `gesundheit` | `health` |
| `pinnwand` | `board` |
| `haustier` | `pet` |

**`listTemplate`**

| Former | New |
|---|---|
| `sommer` | `summer` |
| `kurztrip` | `citytrip` |
| `haustier` | `pet` |
| `krankenhaus` | `hospital` |
| `geburt` | `birth` |
| `kindergeburtstag` | `kidsbirthday` |
| `wickeltasche` | `changingbag` |
| `wandern` | `hiking` |
| `schwimmbad` | `swimming` |
| `geschaeftsreise` | `business` |
| `weihnachten` | `christmas` |
| `geburtstag` | `birthday` |
| `ostern` | `easter` |
| `muttertag` | `mothersday` |
| `vatertag` | `fathersday` |
| `hochzeit` | `wedding` |
| `einschulung` | `enrolment` |
| `ideen` | `ideas` |
| `wunsch` | `wish` |
| `wunsch_xmas` | `wish_xmas` |
| `wunsch_geb` | `wish_birthday` |
| `umzug` | `moving` |
| `schulstart` | `schoolstart` |
| `hauscheck` | `housecheck` |
| `ausfluege` | `trips` |
| `filme` | `films` |
| `buecher` | `books` |
| `reiseziele` | `destinations` |
| `urlaub` | `holiday` |

**`listType`**

| Former | New |
|---|---|
| `einkauf` | `shopping` |
| `leihe` | `loans` |

**`maintenance`**

| Former | New |
|---|---|
| `sichern` | `backup` |
| `wiederherstellen` | `restore` |
| `wartet` | `waiting` |
| `laeuft` | `running` |
| `fertig` | `done` |
| `fehler` | `error` |
| `warten` | `wait` |
| `entpacken` | `unpack` |
| `stoppen` | `stop` |
| `einspielen` | `apply` |
| `starten` | `launch` |
| `laden` | `download` |
| `installieren` | `install` |
| `neustart` | `restart` |
| `manuell` | `manual` |
| `vor-update` | `pre-update` |
| `vor-wiederherstellung` | `pre-restore` |
| `alles` | `all` |
| `daten` | `data` |
| `taeglich` | `daily` |
| `woechentlich` | `weekly` |
| `keine` | `none` |
| `gestartet` | `started` |

**`mealType`**

| Former | New |
|---|---|
| `fruehstueck` | `breakfast` |
| `mittag` | `lunch` |
| `abend` | `dinner` |

**`noticeKind`**

| Former | New |
|---|---|
| `einkauf` | `shopping` |
| `einkauf-ab` | `shopping-done` |
| `einkauf-weg` | `shopping-removed` |
| `einkaufsliste` | `shopping-list` |
| `einkaufsliste-um` | `shopping-list-renamed` |
| `einkaufsliste-weg` | `shopping-list-removed` |
| `liste` | `list` |
| `liste-neu` | `list-new` |
| `liste-ab` | `list-done` |
| `liste-um` | `list-renamed` |
| `liste-weg` | `list-removed` |
| `essen` | `meal` |
| `rezept` | `recipe` |
| `aufgabe` | `task` |
| `aufgabe-ab` | `task-done` |
| `termin` | `event` |
| `vorrat` | `pantry` |
| `mitglied` | `member` |
| `notfallpass` | `emergency-pass` |
| `ausgabe` | `expense` |
| `ausgleich` | `settlement` |
| `fahrzeug-log` | `vehicle-log` |
| `vertrag` | `contract` |
| `fahrzeug` | `vehicle` |
| `dokument` | `document` |

**`noticeTarget`**

| Former | New |
|---|---|
| `rezepte` | `recipes` |
| `vorrat` | `pantry` |
| `familie` | `family` |
| `aufgaben` | `tasks` |
| `kalender` | `calendar` |
| `dokumente` | `documents` |

**`noticeType`**

| Former | New |
|---|---|
| `einkauf` | `shopping` |
| `haushalt` | `household` |

**`organDonor`**

| Former | New |
|---|---|
| `ja` | `yes` |
| `nein` | `no` |
| `teilweise` | `partial` |

**`outlookLink`**

| Former | New |
|---|---|
| `woche` | `week` |
| `monat` | `month` |
| `jahr` | `year` |

**`pantryCategory`**

| Former | New |
|---|---|
| `obst_gemuese` | `fruit_veg` |
| `milch` | `dairy` |
| `fleisch_fisch` | `meat_fish` |
| `brot` | `bread` |
| `nudeln_reis` | `pasta_rice` |
| `konserven` | `canned` |
| `backen` | `baking` |
| `gewuerze` | `spices` |
| `fruehstueck` | `breakfast` |
| `suesses` | `sweets` |
| `getraenke` | `drinks` |
| `tiefkuehl` | `frozen` |
| `drogerie` | `toiletries` |
| `haushalt` | `household` |
| `sonstiges` | `other` |

**`pantryLink`**

| Former | New |
|---|---|
| `ablauf` | `expiry` |

**`pantryLocation`**

| Former | New |
|---|---|
| `kuehlschrank` | `fridge` |
| `gefrierschrank` | `freezer` |
| `vorratsschrank` | `cupboard` |
| `keller` | `cellar` |
| `bad` | `bathroom` |
| `sonstiges` | `other` |

**`petCare`**

| Former | New |
|---|---|
| `impfung` | `vaccination` |
| `wurmkur` | `deworming` |
| `parasiten` | `parasites` |
| `tierarzt` | `vet` |
| `medikament` | `medication` |
| `zahn` | `teeth` |
| `krallen` | `claws` |
| `pflege` | `grooming` |
| `reinigung` | `cleaning` |
| `sonstiges` | `other` |

**`petLogKind`**

| Former | New |
|---|---|
| `gassi` | `walk` |
| `futter` | `feed` |
| `notiz` | `note` |
| `vorsorge` | `care` |

**`petSex`**

| Former | New |
|---|---|
| `w` | `f` |

**`petSpecies`**

| Former | New |
|---|---|
| `hund` | `dog` |
| `katze` | `cat` |
| `kaninchen` | `rabbit` |
| `meerschweinchen` | `guinea_pig` |
| `vogel` | `bird` |
| `fisch` | `fish` |
| `reptil` | `reptile` |
| `pferd` | `horse` |
| `sonstiges` | `other` |

**`refPrefix`**

| Former | New |
|---|---|
| `vertrag` | `contract` |
| `ausgabe` | `expense` |
| `spar` | `position` |
| `kind` | `child` |
| `fahrzeug` | `vehicle` |
| `haus` | `home` |

**`rewardType`**

| Former | New |
|---|---|
| `geld` | `money` |
| `medien` | `screen` |
| `wunsch` | `wish` |

**`rotate`**

| Former | New |
|---|---|
| `reihum` | `round_robin` |

**`schoolType`**

| Former | New |
|---|---|
| `schule` | `school` |
| `kita` | `daycare` |
| `hort` | `afterschool` |
| `kurs` | `course` |

**`settingsGroup`**

| Former | New |
|---|---|
| `profil` | `profile` |
| `aussehen` | `appearance` |
| `mitteilungen` | `notifications` |
| `familie` | `family` |
| `alltag` | `everyday` |
| `haus` | `tech` |
| `verwaltung` | `admin` |
| `hilfe` | `help` |
| `weitere` | `more` |

**`setup`**

| Former | New |
|---|---|
| `keiner` | `none` |
| `geraet` | `device` |
| `ja` | `yes` |
| `einrichtung` | `setup` |
| `fehlt` | `missing` |
| `schreibgeschuetzt` | `read_only` |

**`shoppingList`**

| Former | New |
|---|---|
| `essensplanung` | `meal_planning` |

**`shortcut`**

| Former | New |
|---|---|
| `einkauf` | `shopping` |
| `aufgabe` | `task` |
| `termin` | `event` |
| `kochen` | `cook` |
| `putzplan` | `cleaning` |
| `vorrat` | `pantry` |
| `ausgabe` | `expense` |
| `einnahme` | `income` |
| `finanzen` | `finance` |
| `zettel` | `board.note` |
| `trinken` | `health.drink` |
| `haende` | `health.hands` |
| `medikamente` | `health.meds` |
| `unterwegs` | `location.way` |
| `dienstplan` | `shifts.app` |
| `pflanzen` | `home.plants` |
| `haustier` | `pets.pet` |

**`smartType`**

| Former | New |
|---|---|
| `sauger` | `vacuum` |
| `maeher` | `mower` |
| `bewaesserung` | `watering` |
| `futter` | `feeder` |
| `licht` | `light` |
| `steckdose` | `plug` |
| `lautsprecher` | `speaker` |
| `sonstiges` | `other` |

**`starKind`**

| Former | New |
|---|---|
| `tausch` | `exchange` |

**`starState`**

| Former | New |
|---|---|
| `offen` | `open` |
| `nein` | `declined` |

**`store`**

| Former | New |
|---|---|
| `apotheke` | `pharmacy` |
| `baecker` | `bakery` |
| `metzger` | `butcher` |
| `markt` | `market` |
| `getraenke` | `drinks_market` |
| `eigener` | `custom` |

**`tagPrefix`**

| Former | New |
|---|---|
| `aufgabe` | `task` |
| `aufgabe-erinnerung` | `task-reminder` |
| `termin` | `event` |
| `zuweisung` | `assignment` |
| `kind` | `child` |
| `kind-alle` | `child-all` |
| `alle-erledigt` | `all-done` |
| `tagesuebersicht` | `daily` |
| `muell` | `waste` |
| `einkauf` | `shopping` |
| `belohnung` | `reward` |
| `vertrag` | `contract` |
| `dokument` | `document` |
| `ausgleich` | `settlement` |
| `kasse` | `fund` |
| `geburtstag` | `birthday` |
| `ausblick-woche` | `outlook-week` |
| `ausblick-monat` | `outlook-month` |
| `ausblick` | `outlook` |
| `ausblick-jahr` | `outlook-year` |
| `vorrat` | `pantry` |
| `vorrat-ablauf` | `pantry-expiry` |
| `packliste` | `packing-list` |
| `sicherheit` | `security` |
| `abstimmung` | `poll` |
| `ausleihe` | `loan` |
| `gesundheit` | `health` |
| `pinnwand` | `board` |
| `pinnwand-antwort` | `board-reply` |
| `pinnwand-reaktion` | `board-reaction` |
| `pinnwand-stimme` | `board-vote` |
| `pinnwand-erinnerung` | `board-reminder` |
| `ortung` | `location` |
| `ortung-teilen` | `location-share` |
| `ortung-unterwegs` | `location-way` |
| `ortung-einmal` | `location-once` |
| `laden` | `shop` |
| `wobistdu` | `whereareyou` |
| `haustiere` | `pets` |
| `futter` | `feeder` |

**`tile`**

| Former | New |
|---|---|
| `wetter` | `weather` |
| `geburtstage` | `birthdays` |
| `familie` | `family` |
| `vertraege` | `contracts` |
| `kalender` | `calendar` |
| `essen` | `meals` |
| `aufgaben` | `tasks` |
| `pinnwand` | `board.board` |
| `sicherheit` | `security.status` |

**`tireMode`**

| Former | New |
|---|---|
| `wechsel` | `seasonal` |
| `ganzjahr` | `allseason` |
| `keine` | `none` |

**`tireSeason`**

| Former | New |
|---|---|
| `sommer` | `summer` |
| `ganzjahr` | `allseason` |

**`vehicleDrive`**

| Former | New |
|---|---|
| `benzin` | `petrol` |
| `elektro` | `electric` |
| `wasserstoff` | `hydrogen` |

**`vehicleFuel`**

| Former | New |
|---|---|
| `benzin` | `petrol` |
| `strom` | `electricity` |

**`vehicleKind`**

| Former | New |
|---|---|
| `auto` | `car` |
| `motorrad` | `motorcycle` |
| `wohnmobil` | `camper` |
| `anhaenger` | `trailer` |
| `fahrrad` | `bicycle` |

**`vehicleLogType`**

| Former | New |
|---|---|
| `tanken` | `refuel` |
| `laden` | `charge` |
| `wartung` | `service` |
| `reparatur` | `repair` |
| `reifen` | `tires` |
| `pflege` | `care` |
| `parken` | `parking` |
| `zubehoer` | `accessories` |
| `sonstiges` | `other` |

**`view`**

| Former | New |
|---|---|
| `uebersicht` | `overview` |
| `termine` | `calendar` |
| `rezepte` | `recipes` |
| `vorrat` | `pantry` |
| `einkauf` | `lists` |
| `aufgaben` | `tasks` |
| `haushalt` | `household` |
| `finanzen` | `finance` |
| `dokumente` | `documents` |
| `familie` | `family` |
| `einstellungen` | `settings` |
| `konto` | `account` |
| `pinnwand` | `board` |
| `fahrzeuge` | `vehicles` |
| `dienste` | `shifts` |
| `haus` | `home` |

**`wasteKind`**

| Former | New |
|---|---|
| `restmuell` | `general` |
| `biomuell` | `organic` |
| `papier` | `paper` |
| `gelbersack` | `recycling` |
| `glas` | `glass` |

**`weekday`**

| Former | New |
|---|---|
| `so` | `sun` |
| `mo` | `mon` |
| `di` | `tue` |
| `mi` | `wed` |
| `do` | `thu` |
| `fr` | `fri` |
| `sa` | `sat` |

</details>

<details><summary>Device storage (57; keys of `localStorage` and `sessionStorage`, moved once on the start of the app)</summary>

| Former | New |
|---|---|
| `pinn.sprache` | `pinn.language` |
| `pinn.sprache.reload` | `pinn.language.reload` |
| `pinn.sprachen.alle` | `pinn.languages.all` |
| `pinn.wohnform` | `pinn.livingType` |
| `pinn.wohnform.reload` | `pinn.livingType.reload` |
| `pinn.schulferien` | `pinn.schoolHolidays` |
| `pinn.menuesperre` | `pinn.menuLock` |
| `pinn.menuesperre.weg` | `pinn.menuLock.away` |
| `pinn.fortsetzen` | `pinn.resume` |
| `pinn.kassenbon.vorrat` | `pinn.receipt.pantry` |
| `pinn.finanzen.dokumente` | `pinn.finance.documents` |
| `pinn.finanzen.queue` | `pinn.finance.queue` |
| `pinn.finanzen.cache` | `pinn.finance.cache` |
| `pinn.finanzen.tab` | `pinn.finance.tab` |
| `pinn.sosGesehen` | `pinn.sosSeen` |
| `pinn.reisewetter` | `pinn.tripWeather` |
| `pinn.bereiche` | `pinn.areas` |
| `pinn.bereiche.offen` | `pinn.areas.pending` |
| `pinn.dokumente` | `pinn.documents` |
| `pinn.hilfe.modus` | `pinn.help.mode` |
| `pinn.geraetId` | `pinn.deviceId` |
| `pinn.pushGewuenscht` | `pinn.pushWanted` |
| `pinn.pushEinstellungen` | `pinn.pushSettings` |
| `pinn.aufgabenCache` | `pinn.taskCache` |
| `pinn.muell` | `pinn.waste` |
| `pinn.einrichtung.spaeter` | `pinn.setup.later` |
| `pinn.einrichtung.schritt` | `pinn.setup.step` |
| `pinn.menueleiste.namen` | `pinn.menuBar.names` |
| `pinn.zeitSync` | `pinn.timeSync` |
| `pinn.entsperren` | `pinn.unlock` |
| `pinn.entsperren.weg` | `pinn.unlock.away` |
| `pinn.entsperren.pin` | `pinn.unlock.pin` |
| `pinn.zuhause` | `pinn.home` |
| `pinn.buchimport.regeln` | `pinn.bankImport.rules` |
| `pinn.wetterVorschau` | `pinn.weatherForecast` |
| `pinn.saison` | `pinn.season` |
| `pinn.saison.santa` | `pinn.season.santa` |
| `pinn.saison.teile` | `pinn.season.parts` |
| `pinn.hinweise.gelesen` | `pinn.notices.seen` |
| `pinn.hinweise.ausgeblendet` | `pinn.notices.hidden` |
| `pinn.hinweise.heimwegeWeg` | `pinn.notices.waysHomeHidden` |
| `pinn.hinweise.familie` | `pinn.notices.family` |
| `pinn.banner.bilder` | `pinn.banner.images` |
| `pinn.geburtstagGezeigt` | `pinn.birthdayShown` |
| `pinn.erweiterungen` | `pinn.extensions` |
| `pinn.erweiterungen.geloescht` | `pinn.extensions.deleted` |
| `pinn.erweiterungen.hinweise` | `pinn.extensions.notices` |
| `pinn.kurse.cache` | `pinn.quotes.cache` |
| `pinn.listen.wichtigOben` | `pinn.lists.importantTop` |
| `pinn.protokollGesehen` | `pinn.errorLogSeen` |
| `pinn.kassen` | `pinn.funds` |
| `pinn.kassen.pending` | `pinn.funds.pending` |
| `pinnRecipeKi` | `pinn.recipeAi` |
| `pinn.hilfe.tour.…` | `pinn.help.tour.…` |
| `pinn.ausblick.…` | `pinn.outlook.…` |
| `pinn.serien.…` | `pinn.streaks.…` |
| `pinn.kassen.rettung.…` | `pinn.funds.rescue.…` |

</details>

## Deutsch

pinn. 2.0 hat jedem Namen des Cores einen englischen Namen gegeben: Sammlungen und Felder der Datenbank, gespeicherte Werte, Routen, Schlüssel der Antworten, Server-Module und globale Funktionen. Die Tabellen oben zeigen, was zu was geworden ist. Dieselben Tabellen stehen maschinenlesbar in [`migration-2.0.json`](migration-2.0.json) – die Datei kann man zusammen mit dem eigenen Add-on z. B. Claude geben.

### Ein eigenes Add-on anpassen, Schritt für Schritt

Die 17 Add-ons aus dem Katalog sind umgestellt, pinn. ersetzt sie von allein. Ein selbst gebautes Add-on passt du selbst an. Du musst dafür nicht programmieren können, eine KI wie Claude nimmt dir das meiste ab:

1. Sicherung von pinn. machen (Einstellungen → System) und die ZIP deines Add-ons aufheben.
2. Der KI drei Dinge geben: dein Add-on, diese Datei und [`addons/README.md`](addons/README.md). Diesen Text kannst du übernehmen:
   > Das ist ein Add-on für pinn. 1.x. Passe es mit den Tabellen und der Checkliste aus MIGRATION-2.0.md an pinn. 2.0 an. Geh jede Datei in pb_hooks und pb_public durch. Alle gespeicherten Daten müssen erhalten bleiben. Erhöhe die Version, setze "minCore" auf "2.0.5" und gib mir das vollständige Add-on als ZIP mit addon.json ganz oben.
3. Die vollständige ZIP unter Einstellungen → Add-ons → „Add-on als ZIP hochladen“ hochladen.
4. Jede Seite des Add-ons einmal öffnen und prüfen, ob die alten Einträge da sind. Stimmt etwas nicht, holt „Zurück zu Version x.y“ die alten Dateien zurück. Umbenannte Sammlungen und Felder behalten ihre neuen Namen, dafür brauchst du die Sicherung.

Ein Add-on ohne Server-Teil (kein Ordner `pb_hooks`) läuft oft unverändert weiter. Probier es zuerst aus.

### Was bricht, was weiter geht

- **Bricht:** `requireAuth("benutzer")` (403) sowie alte Sammlungs- und Feldnamen und alte Werte in Abfragen und Regeln („no rows“).
- **Bricht auch:** frühere Textschlüssel des Cores in `tk()` (z. B. `home.fix.hausgeld`) und die Vertragszustände `aktiv`/`gekuendigt`/`beendet` (seit 2.0.4 `active`/`cancelled`/`ended`).
- **Geändert mit 2.0.4:** Rollen in `forAddon(id).user(e)` sind englisch (ein Add-on mit `minCore` unter 2.0.0 bekommt weiter die alten), `log()` nimmt `error`/`warning`/`info` (`fehler`/`warnung` gelten weiter), eine Extraseite im Ausblick heißt `kind` statt `art` (beides geht), ein öffentliches Rezept hat `public` statt `oeffentlich`.
- **Geht weiter:** alte Routen-Adressen (antworten in alter Form), alte Schlüssel in Anfragen, alte Modul-Pfade und Export-Namen auf dem Server, alte globale Namen in der App.

### Was absichtlich deutsch bleibt

Diese Namen gehören zu Installationen, Geräten oder anderen Apps, ein Umbenennen würde dort etwas kaputt machen: die Ordner `konfig/`, `wartung/` und `_alt/`, der Container `wartung`, das Skript `pinn-wartung.sh` (ruft `pinn-maintenance.sh` auf), Einstellungen wie `PINN_ADRESSE` in `.env`, die Adresse `/api/pinn/ortung/osmand` (in Traccar Client eingetragen), alle alten Adressen und Modul-Pfade (sie leiten nur weiter), Kennungen in gespeicherten IDs (`reifen:`, `fahrzeug:<id>` …) und Standardnamen, die eine ältere Version deutsch gespeichert hat (die App zeigt sie übersetzt). „stage A“ bis „stage G“ in Kommentaren sind die Schritte der Umbenennung.

### Checkliste für ein eigenes Add-on

1. Server: `requireAuth("profiles")`; Profile mit `family`, `role`, `member` lesen (Rollen `main_admin`, `admin`, `member`, `guest`).
2. Neue Namen der Sammlungen und Felder in Abfragen, Filtern und Regeln verwenden.
3. Eigene Sammlungen englisch benennen und die alten in `addon.json` eintragen: `"former": { "collections": [["alt", "neu", { "altes_feld": "neues_feld" }]] }` – pinn. benennt sie beim Installieren mit allen Daten um. Nur Felder umbenennen (gleicher Sammlungsname) braucht `"minCore": "2.0.3"`. Bei einem privaten Add-on aus einer ZIP geht das seit pinn. 2.0.5.
4. Neue Add-on-ID: `"former": { "id": "alte-id" }` – pinn. ersetzt das installierte Add-on mit der alten ID selbst.
5. App: Routen mit `apiFetch` aufrufen (schickt `X-Pinn-Api: 2`), englische Schlüssel lesen, neue Adressen nutzen.
6. Eigene alte Routen und Anfrage-Schlüssel eine Weile als zweite Adresse behalten (App-Fenster mit altem Skript im Cache).
7. `"minCore": "2.0.0"` oder höher setzen. Add-ons mit kleinerem `minCore` zeigt pinn. unter Einstellungen → Add-ons als „nicht an pinn. 2.0 angepasst“.
