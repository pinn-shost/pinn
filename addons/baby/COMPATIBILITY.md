# Baby add-on – what it needs from pinn. (compatibility ledger)

The add-on lives in the pinn. repository under `addons/baby/` and is installed from Settings → Add-ons (release tag `addon-baby-<version>`,
list `addons/katalog.json`). It needs **pinn. 1.191.0 or newer** (`minCore` in `addon.json`; since 1.2.0 for the interface `kidpage.*`). It changes no file of pinn. If a pinn. change touches
one of the points below, the add-on must be adapted in the same step (new add-on version, `node .github/scripts/check-addons.js --write`).

## Own files

| File | Purpose |
|---|---|
| `addon.json` | manifest: version, `minCore`, names and texts in 20 languages, files with SHA-256, page, data |
| `pb_hooks/sleep.pb.js` | start-up hook, reminders (cron `pinnSleepNotify`, */2, only while switched on), clean-up on delete |
| `pb_hooks/pinn-sleep.js` | collections, access rules, reminder push in 20 languages, `addonOn()` (`require`d, not a hook itself) |
| `pb_public/js/sleep.js` | core: children, page, sleep model, time wheel, areas on/off, offline queue, reminders, registration with pinn. (own names `sl*` / `SL_*`) |
| `pb_public/js/sleep-baby.js` | feeding (forecast), pumping, diapers, growth, tummy time, temperature, notes, overview |
| `pb_public/js/sleep-med.js` | tab "Medicine": doctors, doctor's appointments (calendar of the family), link to the medication of the add-on "Gesundheit" (1.1.0) |
| `pb_public/js/sleep-more.js` | bath, activities, milestones and medicine doses (1.2.0); plugs into `SL_X` of `sleep.js` |
| `pb_public/js/sleep-night.js` | night view for the nursery (1.2.0, ported from the private add-on "Kinderzimmer"); offers the services `kidpage.*` through `window.SL_NIGHT` |
| `pb_hooks/pinn-sleepmsg.js` | push when somebody logs something, warning thresholds every 5 minutes (cron `pinnSleepWarn`), texts in 20 languages (1.2.0) |
| `pb_public/js/sleep-who.js` | WHO LMS tables 0–24 months (`window.SL_WHO`) |
| `pb_public/css/sleep.css` | own classes `sl-*` |
| `pb_public/i18n/sleep.<code>.js` | texts of the page in the 20 languages of pinn. (own loader `SL_I18N.keys`, English is the fallback) – not `client.i18n`, so the keys never mix with keys of pinn. |
| `VERSION` | version |

Reserved names: add-on id `baby`, view id `sleep`, element `#sleepSection`, collections `sleep_children`, `sleep_logs`, `baby_entries`,
localStorage keys `pinn.sleep.*`, cron job `pinnSleepNotify`, URL parameters `?pinnsleep=<child id>&pinntab=<tab>` (push links), globals `SL_I18N`, `SL_WHO`, `SL_FEED_NEXT`, element ids `slToast`, `slEntryModal`, `slLogModal`, `slKidModal`, `slPickModal`,
`slWheelModal`. Fields of `sleep_children` for the areas and "wakes up soon": `modules` (areas switched off), `wake_at`, `wake_label`, `wake_sent`.

## What the add-on uses from pinn.

### 1. Add-on interface (pinn. 1.171.0)
- Server: `require(`${__hooks}/pinn-erweiterungen.js`).isOn("baby")` – no reminders while switched off.
- Client: `window.pinnAddon.register({ id, view: { label, show, hide }, link, search, shortcuts, help, exportLabels })`.
  pinn. creates `#sleepSection`, the menu entry after `familie`, the entries in the menu lists (allowed for guests and under the child lock),
  shows / hides the page and hands over the push links (`links: ["pinnsleep"]` in the manifest).

- Since 1.1.0 (optional, each checked before use): `pinnAddon.has` / `pinnAddon.call('health.openMeds', memberId, { label, run })` of the
  add-on "Gesundheit"; pinn. 1.190.0: `calAddonEventSave(uid, payload)`, `calAddonEventDelete(uid)`, `calWritableCalendars()` (js/offline.js),
  `buildAssignLine(names)`, `memberLabel`, `famIsPet`, the options of `#eventAlertSelect` (reminder). Without them the appointment stays in the
  add-on and the tab says so.

### 2. Globals (classic scripts, one global scope)
Functions: `setView` (opening the page from the search / shortcut), `currentUser` (fields `id`, `familie`).
Optional: `PINN_TEXTKERN.text` (plural forms; without it `Intl.PluralRules`), `Notification.requestPermission`.
Family members: `members` (fields `id`, `name`, `color`, `birthday`, `childLock`, `kid.enabled`, `role`), `emergencyPasses[id].birth`,
`memberAvatarInnerHTML(m)`, `memberLabelRaw(m)`, `familyProfiles` (fields `id`, `mitglied`, `username`; "logged by"). Renaming one of them only
makes the picker empty / pictures fall back to letters; linked children keep their stored name and birthday.
Variables: `currentView` (read), `pb` (PocketBase client: `collection().getFullList/getOne/create/update/delete`, `filter`),
`PINN_I18N.language.code/.locale`.

### 3. Page structure
- Popups use `fixed inset-0` (keyboard handling of `tastatur.js`). CSS variables `--c-pine`, `--c-mustard`, `--dk-gold`, animation `fadeIn`, dark mode `html.dark`.
- Emoji in the page (😴 ☀️ 🧸 🌡️ 📝 ⚙️ …) are turned into line symbols by `js/symbole.js` of pinn.; the tab band gets its arrows from `js/tabpfeile.js` (`role="tablist"`).
- Offline: the add-on copies its files into every Cache Storage cache whose name contains "pinn" (`caches.keys()`), so the service worker of pinn. can serve them offline if it answers with `caches.match`.

### 4. Server
- `pb_hooks/pinn-schema.js` exports `ensureCurrent()`; collection `familien` (relation target, cascade delete); profile collection `benutzer` with field `familie`.
- `pb_hooks/pinn-push.js` exports `notifyUser(profileId, { titel, text, url, tag })`.
- Access rules use `@request.auth.familie` only (all profiles of the family, guests included).

## Faustregel (Deutsch)
pinn. darf sich frei weiterentwickeln, solange die Namen und Bauteile aus Abschnitt 1–4 bleiben. Wird eins davon umbenannt oder entfernt,
im selben Schritt das Baby-Add-on anpassen (neue Add-on-Version, neuer Release `addon-baby-<Version>`).

## History
- 1.0.0: first release. Sleep with forecast, feeding, pumping, diapers, growth (WHO), tummy time, temperature, notes; areas on/off per child,
  time wheel, reminders (sleep window, feed, "wakes up soon"), texts and push messages in 20 languages.
- 1.1.0 (pinn. 1.190.0): tab "Medicine" (doctors, doctor's appointments with drop-off / pick-up – members or own names – written into a calendar
  of the family with the UID `pinn-baby-<entry id>`, link to the medication of the add-on "Gesundheit"); the time wheel opens with the time shown
  on the button (an empty one with now) and no longer jumps to 00:00 on iPhones. `baby_entries` types `doctor` and `appt` are loaded for good.

## Interface of pinn. used since 1.2.0 (interface 11, pinn. 1.191.0)

The add-on offers the services `kidpage.has`, `kidpage.open`, `kidpage.keepOpen`, `kidpage.label` (registration in `js/sleep.js`, code in `js/sleep-night.js`).
The core asks for them in `js/kinderdaten.js` (`kidPageAddonTakes`, `openKidPage`, `kidGateNeeded`), `js/dashboardsitzung.js`, `js/einstellungen.js`
(`memberKidsOnlyLabel`) and `js/familienkachel.js`. Besides: `isDashboardKidSession`, `kidsOnlyActive`, `dashboardKidMemberId`, `currentMember`, `kidPageMemberId`,
`kidPageTimer`, `openKidPage`, `kidGateNeeded` (read in the night view), and the Wake Lock of the browser (needs HTTPS). The push of `pb_hooks/pinn-push.js` (`notifyUser`).
