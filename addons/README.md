# 🧩 Building add-ons for pinn.

**English** · [Deutsch](#deutsch)

pinn. is a core app plus add-ons. An add-on brings its own page, tiles, shortcuts, texts and – if it needs one – its own server part.
Admins switch add-ons on and off in **Settings → Add-ons**; pinn. downloads them from this repository, checks every file against a
SHA-256 checksum and can keep them up to date on its own. This page tells you everything you need to build one.

**Coming from pinn. 1.x?** pinn. 2.0 renamed the collections, fields, values, routes and keys of the core to English. What became what – and
what your add-on has to change – is in [MIGRATION-2.0.md](../MIGRATION-2.0.md) (as data: [migration-2.0.json](../migration-2.0.json)).

**The fastest start:** the tool [`pinn-addon.js`](pinn-addon.js) creates a working add-on, checks it and packs it for the community –
see [10. Community add-ons](#10-community-add-ons).

The add-ons in this folder are real, working examples – read them side by side with this guide:

| Add-on | Good example for |
|---|---|
| [`board`](board/) | own page, overview tile, server hooks with an own collection, bell entries, data area |
| [`chat`](chat/) | own page, menu badge, services for the core (`share.open`), server module the core asks |
| [`review`](review/) | no page of its own – an extra page of the outlook (`outlook`) |
| [`voice`](voice/) | a card in the settings, server routes |
| [`school`](school/), [`pets`](pets/) | a tab inside a page of the core (`family.pane.<tab>`), shortcut with a quick window, crons |
| [`vehicles`](vehicles/) | own page with a menu position (`before`), "continue where you left off", services the core asks (`vehicles.*`) |
| [`location`](location/) | a tab of the family page plus parts of other core pages (family tile, profiles, bell), banners at the top, server module the core asks (`sosExtras`) |
| [`lending`](lending/) | an own tab on the Lists page (`lists.tabs`), search, a cron with push reminders |
| [`polls`](polls/) | a button inside a page of the core (`data-addon-only`, `calendar.rendered`), a route the app calls after saving |
| [`kids`](kids/) | a full-screen page with its own popups (template in the script), a section of a core popup (`data-addon-only`), services the core asks (`kids.*`) while the core keeps the data – and a safe fallback of the core while the add-on is off or still loading |
| [`health`](health/) | the content of a tab of a core page while the core keeps its own fallback there (`family.pane.health`), shortcuts with a number under the icon and an own quick window (`badge`, `sheet`, `sheetWire`), a service a core feature asks (`health.travelMeds`), own collection + cron |
| [`home`](home/) | a former core page as an add-on: own page at the old menu position (`before: "home"`), the data stays in the core, services for core pages (`house.*`), a card on a core page (`data-addon-only`), shortcut with a quick window, search, task actions |
| [`security`](security/) | no page of its own: an overview tile with its old id (`legacyId`), a card inside the settings of the core and a bar on the family dashboard that the core keeps empty (`data-addon-only`) and asks for (`security.*`), also on the profile selection before sign-in; own collection, schedule and routes that use a service of the core (smart home) |
| [`baby`](baby/) | own page with its own text files and loader, own collections, offline queue, push reminders in 20 languages, appointments in a calendar of the family (`calAddonEventSave`), a service of another add-on with a way back (`health.openMeds`) |
| [`shifts`](shifts/) | a calendar page (`view.calendar`: the calendar of pinn. with an own bar on top), own entries and a layer button in the calendar (`calendar.events`, `calendar.hide`, `calendar.layers`), popups of the core (`fzOpenModal`), own collection, a schedule that writes into calendars of pinn. |
| [`homeassistant`](homeassistant/) | own page with rooms and groups that the server fills from Home Assistant through the smart home connection of pinn. (`haOf`, `haRequest` of `pinn-smarthome.js`), rights for children and guests on the server, long press to move cards, `back.depth` / `back.step`, pictures through an own route (`e.blob`) |
| [`contacts`](contacts/) | a page guests only see after a release (`guests: "ask"`), services for the core (`event.links`, `contacts.name`, `sos.below`), suggestions in input fields of the core (`data-contact`), a server module that answers the core (`birthdays`), own collections with an offline queue, accounts of the calendar used for CardDAV and Google contacts |

## 1. Folder

```
addons/<id>/
├── addon.json          manifest (see 2.)
├── VERSION             the version, e.g. 1.0.0 (same as in addon.json)
├── README.md           what it does – English first, then German
├── COMPATIBILITY.md    which names of pinn. it uses (see 7.)
├── pb_hooks/           server part (optional): <name>.pb.js (routes, crons, hooks) + pinn-<name>.js (module)
└── pb_public/
    ├── js/             scripts of the app
    ├── css/            styles
    ├── i18n/           texts: <name>.<language>.js for all 20 languages
    └── img/            pictures (svg)
```

- `<id>`: lower case letters and digits, 2–24 characters, e.g. `garden`.
- The files keep their paths on the server: `addons/garden/pb_public/js/garden.js` becomes `pb_public/js/garden.js`. Allowed are only
  `pb_hooks/<name>.js` and `pb_public/(js|css|i18n|img)/<name>.(js|css|json|svg)`. A file of pinn. or of another add-on is never overwritten –
  choose names nobody else uses.
- File names in English, lower case, **no hyphen in app files** and never words that ad blockers block (`ad`, `ads`, `push`,
  `track`, `analytics` …). Hook files take a dot: `garden.pb.js`, never `garden_pb.js`.

## 2. Manifest `addon.json`

```json
{
  "id": "garden",
  "version": "1.0.0",
  "minCore": "2.0.4",
  "icon": "🌱",
  "name": { "de": "Garten", "en": "Garden", "…": "all 20 languages" },
  "text": { "de": "Beete, Gießplan und Ernte.", "en": "Beds, watering plan and harvest.", "…": "all 20 languages" },
  "client": {
    "css": ["css/garden.css"],
    "js": ["js/garden.js"],
    "i18n": ["garden"],
    "view": { "id": "garden", "section": "gardenSection", "icon": "🌱", "after": "home", "guests": false, "kids": true },
    "links": ["garden"]
  },
  "server": { "module": "pinn-garden.js" },
  "data": { "collections": ["garden_photos"], "areas": [], "localStorage": ["pinn.garden."] },
  "requires": { "home": "2.0.0" },
  "permissions": ["tasks", "push"],
  "files": []
}
```

- `minCore`: the oldest pinn. version it runs on. The 20 languages are `de en fr es it pt zh ja ko ru nl tr pl uk cs sv da nb fi hu`.
- `former` (since pinn. 2.0.2): what the add-on was called before – `{ "id": "<former ID>", "collections": [["<former name>", "<new name>",
  { "<former field>": "<new field>" }]] }`. pinn. replaces an add-on installed under the former ID by this one on its own (switched on or off
  as before) and renames those collections with their fields, rules and indexes before the new hooks start. Only needed when an add-on gets
  a new ID or new collection names; since pinn. 2.0.5 this also works for a private add-on uploaded as a ZIP (before, only for add-ons from
  the catalogue); the add-ons of this repository got English IDs in pinn. 2.0 this way (`abstimmung` → `polls` …).
- `client.js` / `client.css`: loaded in this order after the app has started; `client.i18n`: text files loaded **before** the scripts.
- `client.view` (only if it has a page): `section` = id of the page container pinn. creates for you; since 1.188.0 `calendar: true` = the page is the calendar of pinn. (every view of it) and `view.show(bar)` draws into the bar above it instead of an own page (example `shifts`); `after` / `before` = position in the menu
  (an id of a page of pinn., e.g. `overview`, `calendar`, `recipes`, `lists`, `tasks`, `finance`, `documents`, `family`; the former German IDs
  are still understood; `before` also finds the menu entry of another add-on and `"home"` = the end of the menu, where Home stood before it
  became an add-on);
  `guests` / `kids` = may guest accounts / child profiles open it. Since 2.4.0 (interface 16) also `"guests": "ask"`: guests see the page only while
  your add-on says so with the service `guests.released(view)` → `true`; before it has answered, the page stays hidden. Check it on your server as well.
  `icon` = the emoji of the menu entry. Since 1.181.0 the menu bar at the bottom and its "More" grid show menus as line symbols only, so
  the emoji must have one in `pb_public/js/symbols*.js` (`SYM_MAP`) – `check-addons.js` reports an emoji without one.
- `client.links`: address parameters the add-on handles (`/?garden=…` from a push message or the bell).
- `data`: what belongs to the add-on – PocketBase collections, data areas of the family data, prefixes in the browser storage. "Delete data"
  in the settings uses this list (always with a backup first).
- `requires` (since 1.192.0): add-ons yours builds on, each with the oldest version it needs (`""` = any). pinn. loads them **before** yours and
  leaves yours out while one of them is off, missing or too old. Switching yours on asks the admin to switch the bases on as well; switching a
  base off asks to switch yours off too; an update that needs a newer base updates the base first. Only public add-ons of this repository,
  no circles – `check-addons.js` checks it.
- `permissions` (since 1.192.0): what your add-on may do through the interface of the core (3a. and 5.). The admin sees the list before switching
  it on. Known: `tasks` (read and create tasks), `calendar` (read the calendar, add appointments), `shopping` (read and add to shopping lists),
  `push` (send notifications), `smarthome` (use the smart home connection), `location` (use the location of everyone who
  agrees, since 2.7.1), `network` (talks to services on the internet – only shown).
  A function of the interface without its permission throws an error that names it; `check-addons.js` reports a missing one.
- `locationUse` (since 2.8.0, only with the permission `location`): `"personal"` = the location of a person is only used for and shown to that person
  (e.g. an own location history); your add-on then also gets it while the person does not share it with the family. `"family"` (default) = others can see
  it in your add-on; it then only comes while the family sees the person on the map. pinn. tells people which of the two it is before they agree.
- `regions` (since 2.6.0): countries the add-on is made for, two capital letters each (`["DE", "AT", "CH"]`). Without the field or with `[]`: every
  country. Which country a profile has is chosen in Settings → Language & region.
- `author`, `languages`, `link` (since 2.6.0): only for community add-ons, see 10.
- `files` is written for you (see 6.).

## 3. Registering in the app

At the end of your script you tell pinn. what the add-on brings. pinn. never calls your functions by name – it asks the add-on at the
right places, and every call is guarded: a mistake in an add-on only makes its own parts disappear.

```js
(function gardenRegister() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  window.pinnAddon.register({
    id: 'garden',
    view: {
      label: () => tk('garden.title'),
      show: (sec) => { if (!sec.querySelector('.garden-root')) sec.innerHTML = '<div class="garden-root"></div>'; gardenRender(); },
      hide: () => { /* stop timers */ },
    },
    ready: () => { /* once, as soon as the family data is there */ },
    sync: () => { if (currentView === 'garden') gardenRender(); },   // the family data changed
    search: (words, q) => [{ icon: '🌱', title: 'Tomatoes', sub: tk('garden.title'), hay: 'tomatoes bed', run: () => setView('garden') }],
    link: (params) => { if (!params.get('garden')) return false; setView('garden'); return true; },
    help: { icon: '🌱', title: () => tk('garden.title'), quick: () => tk('garden.help.quick'), detail: () => tk('garden.help.detail') },
  });
})();
```

Everything you can register:

| Field | What for |
|---|---|
| `view` `{ show(el), hide(el), label() }` | own page; `el` is the container from `client.view.section`; a calendar page (`client.view.calendar`) may add `calendarMode()` → `'day'`/`'week'`/`'month'`/`'year'` = the view it opens with (since 1.190.0, interface 10; example `shifts`) |
| `tiles` `[{ id, icon, label(), hint(), big, available(), render(body) }]` | tiles of the overview |
| `shortcuts` `[{ id, label(), c: [colour, colour], g: '<svg paths>', view, group, available(), run(), sheet(), sheetWire(root, close), badge(), open(), guests }]` | shortcuts (with an optional quick window); since pinn. 1.178.0 also `badge()` = small text under the icon, `open()` = button "Open" of the quick window, `guests: false` = not for guest accounts; a shortcut with a `group` of pinn. stands with that group |
| `search(words, q)` → `[{ icon, title, sub, hay, run }]` | hits of the search |
| `notices()` → `[{ key, icon, title, text, when, run }]` | entries of the bell |
| `settings` `[{ id, icon, title(), subtitle(), admin, render(body), group, section, keywords }]` | own cards in the settings. Since pinn. 1.184.0 the settings page is a menu: `group` = where the card stands (one of `pinnAddon.settingsGroups`: `profile`, `appearance`, `start`, `notifications`, `family`, `everyday`, `tech`, `admin`, `help` – English since pinn. 2.0.0, the former German IDs `profil`, `aussehen`, `mitteilungen`, `familie`, `alltag`, `haus`, `verwaltung`, `hilfe` still work; without it: "More add-ons"), `section` = sub heading (text or function; the same text as a heading of pinn. shares it), `keywords` = `[words]` for the search of the settings page. `pinnAddon.openSettings('paSet_<id>_<card id>')` opens the page at your card (`after` is no longer needed); since 1.189.0, called from your page, the way back of the settings (button, phone, browser) leads to your page again |
| `lockSubs` `[[area id, label()]]` | parts of the page that can be locked (menu lock) |
| `taskAction(task)` → `{ run }` \| `null` | "tick off with an input" for tasks the add-on created |
| `link(params)` → `true` when handled | deep links (`client.links`) |
| `help` `{ icon, title(), quick(), detail() }` | chapter of the help (`quick`: one step per line, `detail`: `Title::Text` blocks) |
| `exportLabels` `{ <collection>: () => label }` | names in the data export |
| `ready()` / `sync()` | start once the app is ready / redraw after new family data |
| `provides` `{ name: fn }` | services for pinn. and other add-ons (`pinnAddon.has(name)`, `pinnAddon.call(name, …args)`; `pinnAddon.callAll(name, …args)` asks every add-on that provides the name – since pinn. 1.175.0) |
| `outlook` `{ kind, icon, color, due(date), defaultKey(), banner(key), render(body, key) }` | an extra page of the outlook; `kind` = its name in links, e.g. `"year"` (until pinn. 2.0.3 the field was called `art`, still understood) |
| `bell` `{ <type>: { view, allowed(a), text(a, h), link(a, q) } }` | bell entries the server records for the add-on |
| `navButtons` `[{ id, icon, label(), run(), badge(), available(), kids }]` | own buttons for the menu bar at the bottom and its grid "More" (since 1.192.0): an action instead of a page, e.g. `api.ui.openShortcut('water')`. Every profile chooses them in Settings → Menu bar like a menu; `badge()` = number or `true` for a dot, `kids: false` = not for child-locked profiles. After a change of the badge call `pinnAddon.refreshNav()` |

Number or dot at the menu entry of your page (side menu and menu bar, since 1.192.0): `pinnAddon.badge('garden', 3)` – a number, a short text
(4 characters), `true` for a dot, `0` / `''` for none.

### 3a. The interface of the core (since 1.192.0, interface version 12)

Instead of the global names of pinn. (below), take the fixed, versioned way in. It stays the same when the inside of pinn. changes, and it
only offers what your manifest declares in `permissions`. Everything you get is a copy – changing it never changes the data of pinn.

```js
const api = pinnAddon.api('garden');          // once, at the top of your script
api.user.current();                            // { id, name, memberId, familyId, admin, mainAdmin, guest, child, kidsOnly, lang }
api.members.list();                            // [{ id, name, label, color, child, userId }]
api.family.id(); api.family.flatShare();
api.ui.toast(text); await api.ui.confirm({ title, text, list, ok, danger }); api.ui.modal(html, onReady); api.ui.closeModal();
api.ui.openView('calendar'); api.ui.openSettings('paSet_garden_main'); api.ui.openShortcut('water'); api.ui.icon('🌱'); api.ui.escape(text);
api.format.money(12.5); api.format.date(iso); api.format.time(iso); api.format.relative(ms); api.format.today(); api.format.parseNumber('1,5');
api.nav.badge(2); api.nav.refresh();
await api.server.get('/beds');               // GET /api/pinn/garden/beds (signed in, JSON)
await api.server.post('/bed', { name });
api.t('garden.title');
// with "permissions": ["tasks"]
api.tasks.list({ open: true, mine: true }); await api.tasks.add({ title, dueDate, fromTime, toTime, notes, assignees: [memberId] | 'all' });
await api.tasks.done(taskId, true);
// with "calendar"
api.calendar.calendars(); api.calendar.events({ from, to }); api.calendar.save('watering-1', payload); api.calendar.remove('watering-1');
//   calendars(): [{ value, label, group }] – since 2.3.0 (interface 15) also the ones that are "View only" (group 'viewOnly', always last):
//   nobody writes there by hand, but add-ons may, for their own events (UID pinn-<id>-…)
// with "shopping"
api.shopping.lists(); api.shopping.items(listId); api.shopping.add({ name, qty, note, listId, important });
// events of the core
const stop = api.on('task.done', (task) => { … });   // stop() ends it
```

Since 2.9.0: entries of the family areas an add-on removes right after a confirmed `confirm()` get “Undo” and go to the recycle bin for 30 days
on their own (`js/undo.js`). `undoBegin(name)` right before removing does the same without a question.

| Event | Payload | Permission |
|---|---|---|
| `app.ready` | – | – |
| `view.changed` | id of the page | – |
| `data.synced` | – (new family data) | – |
| `theme.changed` | `{ dark }` | – |
| `task.saved`, `task.done` | `{ id, title, notes, dueDate, fromTime, toTime, done, assignees }` | `tasks` |
| `event.saved` | `{ title, date, time, endDate, endTime, allDay, isNew }` | `calendar` |
| `shopping.added`, `shopping.checked` | `{ id, name, qty, listId }` / `{ id, name, done, listId }` | `shopping` |

Listeners run right after the step of pinn. that caused them, never in its way. Guests and child-locked profiles cannot create anything
through the interface (`tasks.add`, `calendar.save`, `shopping.add` throw).

**Errors.** Every call of pinn. into your add-on is guarded. Since 1.192.0 an error there – and every uncaught error from one of your script
files – is written to the error log of the app (Settings → System → Error log, area "Add-ons") with your id, version and the place
(`view.show`, `tile water`, `on task.done` …), once per message and session.


`tk(key, vars)` (texts), `escapeHtml`, `setView(view)`, `currentView`, `currentUser()`, `members`, `memberById`, `memberLabel`, `persistState()`,
`apiFetch(url, opts)` (signed-in requests), `isCurrentUserGuest()`, `childLockActive()`, `finShowToast(text)`, since 1.190.0 appointments in a
calendar of the family with an own UID `pinn-<id>-<…>` – `calWritableCalendars()`, `calAddonEventSave(uid, payload)`, `calAddonEventDelete(uid)`
(`js/offline.js`, through the queue of pinn., also offline; example `baby`), the popups and form helpers of
`js/formwindow.js` (`fzOpenModal2(html, onReady)`, `fzCloseModal2()`, `fzIn`, `fzSel`, `fzVal`, `fzShowErr`, `fzCard` …) and the banners
`bwBand(key, html)` (`js/bannerpicker.js`). Elements of pinn. with `data-addon-only="<id>"` are only shown while your add-on is on.

Places of pinn. that several add-ons may fill at the same time (pinn. asks all of them with `callAll`, since 1.175.0):

| Service | What for |
|---|---|
| `sos.below(where)` → html, `sos.belowWire(box, where)` | own content right below the SOS button (`where`: `"family"` = Family → Location or Overview, `"shortcut"` = quick window of the shortcut "SOS") – e.g. emergency numbers from the contacts. Keep it short: it is an emergency. |
| `sos.data(body)`, `sos.applied()`, `sos.poll()` → `"open"`/`"active"`/`""` | the SOS query of pinn. (`/api/pinn/sos`) carries more data for add-ons; ask for faster polling while you need it |
| `view.changed(view)` | a page of pinn. was opened |
| `page.refresh(view)` → Promise | somebody pulled down to refresh (since 2.8.0, interface 19): load your data from the server again; pinn. waits for the promise. Asked on every page (`view` = the open one). Examples: `shifts`, `health` |
| `family.tiles()` → `[{ id, icon, label(m), info(m), for(m), has(m), sub(m), open(m), html(m), lock, share, all }]` | own tiles on the family page (since 2.11.0, interface 20; `m` = the member). Only `id`, `icon` (name of a drawn icon, `wxIcon`), `label` and `open` are needed. `for` = does the tile fit this person, `has` = on from the start, otherwise it is offered under "Add" with the text `info`; `sub` = second line; `html` = a wide tile with your own content, several values to swipe through with `fmpSwipeHtml(id, [{ label, html }])`; `lock` = area of the menu lock. Everybody decides in pinn. who sees the tile. If your add-on decides that itself: `share: { label(m), open(m), seen(m, adult) }`. `all: { for(), sub(), open(), html() }` = a tile or card under "All". For settings use the sheet `fmpSheet(title, html, onClick(event, element))`. This only arranges the page, your server still has to check who may read the data. Example: `health` |
| `lists.tabs()` → `[{ id, icon, label(), intro(), newLabel(), count(), render(el), create() }]` | own tabs on the Lists page next to Packing, Gifts … (since 1.176.0): `count` = number on the tab, `render(el)` draws the tab, `create` = button "+ New". Example: `lending` |
| `calendar.rendered()` | the calendar was drawn again (since 1.176.0) – e.g. to update a number on an own button. Example: `polls` |
| `calendar.events()` → `[event]` | own entries in the calendar (since 1.188.0, interface 8): `{ id, date, time, endTime, title, description, pinnHoliday: 'addon', pinnColor, pinnBadge }` – read only, the assignment line in `description` puts them into the lane of a person. Example: `shifts` |
| `calendar.hide()` → `function(event)` | return `true` for events of the calendar your add-on shows itself (e.g. copies it wrote into a calendar) (since 1.188.0) |
| `calendar.layers()` → `[{ id, icon, label(), on(), toggle() }]` | a round button next to the view button of the calendar that switches your entries on and off (since 1.188.0); after `toggle` pinn. builds the events again |
| `calendar.yearMarks(year)` → `{ 'YYYY-MM-DD': { fill: ['#rrggbb'], dots: ['#rrggbb'] } }` | year view (since 1.189.0, interface 9): `fill` = round background of the day in these colours (several = equal slices), `dots` = dots under the number (at most three per day). Example: `shifts` (only on its own page) |
| `kidpage.has(memberId)` → bool, `kidpage.open(memberId)`, `kidpage.keepOpen()` → bool, `kidpage.label(memberId)` → text | take over the kids' page of a family member (since 1.191.0, interface 11): tapping the member opens your own full-screen page instead; `keepOpen()` = it stays open also when the dashboard would go back to the profile selection; `label()` renames the switch “Kids' page only” in the member settings. Example: `baby` (night view) |
| `dashboard.keepOpen()` → bool | return `true` while a full-screen view of your add-on should stay open on a family dashboard although nobody touches it (since 2.2.0, interface 14). When it closes, lead back with `returnToDashboard()` if `isDashboardSession()`. Example: `homeassistant` (wall view) |
| `event.links(event)` → `[{ label, href \| run() }]` | own buttons in the popup of an appointment (since 2.4.0, interface 16): `href` opens a link, `run` calls your function after the popup has closed. Example: `contacts` (route, contact) |
| `contacts.name(contactId)` → text, `contacts.googleReturn({ ok, text })` | only for the add-on `contacts` (since 2.4.0): name of a contact linked to a gift list (`contactId`), way back from a Google sign-in that also asked for the contacts |
| `back.depth()` → number, `back.step()` | levels inside your page for the back button of the phone and the browser (since 1.184.0): `depth` = how many levels are open (e.g. 1 while a detail of your page is shown), `step` = go one back. pinn. keeps the history itself – while `pinnAddon.backButton()` is `true`, never add own entries with `history.pushState` |

**Suggestions from the contacts** (since 2.4.0, interface 16). Put `data-contact="person"` (doctor, craftsman …) or `data-contact="place"` on an input
field and the add-on `contacts` suggests matching contacts there while typing. One tap fills in the name and, if you name the fields,
the number and the address: `data-contact-tel="<id of the number field>"`, `data-contact-address="<id of the address field>"`;
`data-contact-urgent` prefers the emergency number. The fields get normal `input` and `change` events. Without the add-on nothing happens.

## 4. Texts in 20 languages

`pb_public/i18n/<name>.<language>.js`, one file per language with exactly the keys of the English file:

```js
window.PINN_I18N && window.PINN_I18N.addKeys('de', {
  "garden.title": "Garten",
  "garden.beds": { "one": "{n} Beet", "other": "{n} Beete" }
});
```

- In the code: `tk('garden.title')`, in HTML: `data-tk="garden.title"` (English text inside the element) and `PINN_I18N.apply(el)`.
- English is the reference and the fallback. Keys of pinn. always win – start your keys with your id.
- Plural forms per language: `ru`/`pl`/`uk` `one`/`few`/`many`, `cs` `one`/`few`/`other`, `zh`/`ja`/`ko` only `other`.
- Dates and numbers with `PINN_I18N.language.locale` (or `sysLocale()`), never a fixed `'de-DE'`; times in the time zone of the device.

## 5. Server part (optional)

- `pb_hooks/garden.pb.js` holds routes, crons and hooks; **no declarations at the top level** – shared code goes into the module
  `pb_hooks/pinn-garden.js`, which the handlers load with `require(`${__hooks}/pinn-garden.js`)`.
- Own collections are created in your own `onBootstrap` – also while the add-on is switched off, so the data stays reachable:

```js
onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Garden] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-garden.js`).ensureSchema(); } catch (err) { console.log("[Garden] Set-up failed: " + err.message); }
});

cronAdd("pinnGarden", "*/10 * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("garden")) return;   // quiet while switched off
        require(`${__hooks}/pinn-garden.js`).runCron();
    } catch (err) { console.log("[Garden] Schedule error: " + err.message); }
});
```

- Routes start with `/api/pinn/<id>/…`, check the login (`e.auth`) and the family, and answer `{ error: "…" }` with a fitting status.
  Public routes answer "switched off" while the add-on is off.
- `server.module` in the manifest: pinn. may call these exported functions of your module – `afterAreaSave(area, familyId, saved, userId)`
  (a data area of yours was saved) and `bellAfterSave(oldData, newData, ctx)` (entries for the bell). Times of reminders always in the time
  zone of the user: `require(`${__hooks}/pinn-time.js`).clockOfUser(profileId, familyId).wall()`.
  Since 2.4.0 (interface 16) also `birthdays(familyId)` → `null` (not in charge) or `{ updated, list: [{ n, m, d, y, c, member }] }`: your list replaces the
  birthdays from contacts on the overview (`c` = your id of the person, `member` = family member it belongs to, so nobody appears twice; pinn. adds the members itself).
  With the permission `location` also (since 2.7.1, **since 2.8.0 only for people who agreed to your add-on**):
  `positionSaved(position)`: a new location, from "Traccar Client" or from pinn. itself. `position` = `{ familyId, deviceId, memberId, name, type, sharing,
  lat, lon, time, accuracy, speed, course, battery, charging, source }` (`time` in milliseconds, `speed` in km/h, `source` `"app"` = Traccar Client or `"pinn"`).
  `sharing: false` = the family does not see this location, so only ever show it to the person themselves (only with `locationUse: "personal"`). It can be an
  older one that the phone sends late, so go by `time`. The phone waits for your answer: only store the position here and send it on in a schedule. GPS
  trackers with a SIM card report to Traccar and are only in `devices()`.
  `locationRevoked({ familyId, memberId, deviceIds })` (since 2.8.0): the person (or the parents of a child) no longer agrees – delete what you still keep.
- After new or changed hooks pinn. restarts PocketBase by itself when the add-on is installed or updated.
- **Interface of the core for hooks** (since 1.192.0, `pb_hooks/pinn-addonapi.js`) – use it instead of the inner modules of pinn.:

```js
routerAdd("GET", "/api/pinn/garden/beds", (e) => {
    const api = require(`${__hooks}/pinn-addonapi.js`).forAddon("garden");
    if (!api.isOn()) return api.off(e);
    const u = api.user(e);                     // { id, name, familyId, memberId, role ("main_admin" | "admin" | "member" | "guest"), admin, mainAdmin, guest, child, kidsOnly, lang }
    if (!u) return api.deny(e, 401);
    if (u.guest) return api.deny(e, 403);
    return e.json(200, { beds: [] });
}, $apis.requireAuth("profiles"));
```

  `api.family(familyId)` → `{ members: [{ id, name, child, userId }], users: [{ id, name, role, memberId, guest, lang }] }`,
  `api.clock(userId, familyId)` / `api.familyClock(familyId)` → wall clock `{ y, m, d, wd, min, iso }` in the time zone of the person,
  `api.lang(userId)`, `api.notify(userIds, { title, text, url, tag, urgent })` and `api.notifyFamily(familyId, msg, { except, adminsOnly })`
  (push + bell, permission `push`, the tag gets your id in front, nothing is sent while the add-on is off), `api.smarthome()` (permission
  `smarthome`), `api.log("error" | "warning" | "info", text, { familyId, userId, details })` (error log, area "Add-ons").

  `api.location()` (since 2.7.1, permission `location`) → the locations from the add-on `location`, or `null` while it is missing, switched off or older than
  2.1.0: `devices(familyId)` → `[{ id, memberId, name, type, allowed, sharing, placeId, position }]`, `places(familyId)` → `[{ id, name, emoji, lat, lon, radius,
  home, shop }]`, `distance(lat1, lon1, lat2, lon2)` → metres. `placeId` is the place the person is at right now.
  **Consent (since 2.8.0):** everybody is asked for every add-on and can change their answer under Settings → Family → Location. Without consent `allowed` is `false`,
  `position` is `null` and `positionSaved` stays quiet. For children (under 18) the parents choose off, on or "child decides"; for trackers of members without
  a profile an admin does. `sharing: false` with a position = the family does not see it. When a child turns 18 the answer starts again at "not agreed" without a
  call of `locationRevoked`, so check `allowed` before you use stored locations. Say `"minCore": "2.8.0"` and `"requires": { "location": "2.1.0" }`.

## 6. Rules and checks

- No event attributes in your HTML (`onclick="…"`, `onerror="…"`) and no inline `<script>`: use `addEventListener`. Since 2.10.0 the browser only runs
  files of pinn. (content security policy). Event attributes of an installed add-on still work, but they weaken this protection for the whole
  installation. Scripts from other servers are blocked.
- An add-on **never changes a file of pinn.** and never wraps a function of pinn. If you need something new from the core, open an issue
  or a pull request for the interface first.
- Comments in English. Every input field must stay visible when the on-screen keyboard opens – `js/keyboard.js` of pinn. does that for every
  ordinary field inside a scrolling container; check it on a phone if you build your own layouts.
- Data that pinn. itself loads and saves stays declared in pinn. – switching an add-on off only hides it.
- After **every** change of a file of the add-on:

```sh
node .github/scripts/check-addons.js --write   # file list with SHA-256 checksums in addon.json + addons/catalog.json
node .github/scripts/check-all.js              # all checks (the same as GitHub Actions "Checks")
```

`check-addons.js` checks the manifest, the 20 languages of name and text, the allowed paths, the checksums, `node --check` of every script,
that every text key you use exists, and the catalogue (`addons/catalog.json`; `addons/katalog.json` is the frozen catalogue of pinn. versions
before 2.0.2 and is never written again).

## 7. Compatibility ledger

`COMPATIBILITY.md` lists every name of pinn. your add-on uses (functions, variables, element ids, providers, routes). When pinn. changes one of
them, the add-on is adapted in the same step. The tool behind the list: compare the globals of `pb_public/js/*.js` with the names in your
script – see [`vehicles/COMPATIBILITY.md`](vehicles/COMPATIBILITY.md) for a complete example.

## 8. Trying it out

- Since 1.192.0 the easiest way: **Settings → Add-ons → "Upload a private add-on (ZIP)"** (main admin, or an admin with the right for
  updates). Zip the folder `addons/<id>/` (with `addon.json`, `pb_hooks/`, `pb_public/`); the browser unpacks it, the server checks the paths
  and sizes like a download, never overwrites a file of pinn. or of another add-on, computes the checksums itself and restarts PocketBase when
  hooks came with it. Since 1.192.1 the same button also **updates or repairs** an installed add-on: pinn. compares the ZIP with what is
  installed and shows "update", "repair" (same version: only damaged or different files are written again) or "older version", with the
  number of changed, new, dropped and unchanged files. Your data is never touched, only collections listed in `former` get their new names. The version before is kept as a backup – "Back to
  version x.y" in the card switches back (and keeps the replaced one, so you can switch again). An add-on that came from GitHub stays
  connected: a newer release on GitHub replaces the ZIP version as usual. A new add-on from a ZIP is private.
- By hand: copy the files of your add-on (same paths) into a test installation of pinn., put `addon.json` there as
  `pb_hooks/addons/<id>.json` with `"private": true` and restart PocketBase. The card "Add-ons" then shows it as "private" and you can
  switch it on and off. Private add-ons are never in the catalogue and are not updated from GitHub.
- Test with the add-on on and off, as admin, guest and child profile, on the phone and the PC, and in at least one other language.

## 9. Publishing

1. Fork the repository, add `addons/<id>/`, run the checks (6.), open a pull request (template: `.github/pull_request_template.md`,
   see also [CONTRIBUTING.md](../.github/CONTRIBUTING.md)).
2. After merging, the maintainer creates the release with the tag `addon-<id>-<version>` (target: `main`). From then on every pinn. ≥ `minCore`
   offers the add-on under Settings → Add-ons.
3. New version: change the files, raise `version` in `addon.json` and `VERSION`, run `check-addons.js --write`, write release notes
   (English first, then German), new release `addon-<id>-<new version>`. Installations with "keep up to date" switched on update at night.

## 10. Community add-ons

You do not need a pull request to share an add-on. A **community add-on** (since pinn. 2.6.0, interface 17) follows the same pattern as the
add-ons in this folder, but you offer it yourself as a ZIP in the [discussions, category "Add-ons"](https://github.com/pinn-shost/pinn/discussions/categories/add-ons).
Everybody installs it with Settings → Add-ons → "Upload an add-on as a ZIP". pinn. shows it as **"Garden by Blacky25"** with its version; add-ons of
pinn. have no "by". It is never updated on its own: who follows your discussion hears about a new version and uploads the new ZIP.

### The tool

[`pinn-addon.js`](pinn-addon.js) is one file without packages; it needs [Node.js](https://nodejs.org) 18 or newer.

```sh
node pinn-addon.js new                      # asks for ID, name, languages, countries … and creates the folder garden/
node pinn-addon.js check garden             # checks everything below, also a ZIP: check garden-1.0.0.zip
node pinn-addon.js version garden 1.0.1     # new version in addon.json, VERSION and CHANGELOG.md
node pinn-addon.js pack garden              # writes garden-1.0.1.zip and garden-1.0.1.md (title and text for the discussion)
```

The new add-on works right away: page, tile, texts, and if you like a server part with an own collection and notifications.
`DEVELOP.md` in the folder sums up the rules, also for an AI that helps you.

### The manifest

Like in 2., with these fields:

```json
{
  "id": "garden",
  "version": "1.0.0",
  "minCore": "2.6.0",
  "author": { "name": "Blacky25", "github": "Blacky25" },
  "languages": ["en", "de"],
  "regions": ["DE", "AT"],
  "link": "https://github.com/pinn-shost/pinn/discussions/123",
  "name": { "en": "Garden", "de": "Garten" },
  "text": { "en": "Beds, watering plan and harvest.", "de": "Beete, Gießplan und Ernte." }
}
```

- `author.name`: shown behind the name, at most 40 characters; `author.github` is optional.
- `languages`: the languages it is translated into. **English is always one of them.** `name`, `text` and the text files have exactly these languages.
- `regions`: countries it is made for, `[]` = every country. Language and country are independent: an add-on for a German tax form can have
  `["de", "en"]` and `["DE"]`, a garden planner in English and German `["en", "de"]` and `[]`.
- `link` (optional): your discussion. You know the address only after opening it, so add it with the next version.
- `files` is not needed, pinn. computes the checksums itself.

**Who sees it:** a profile whose language is not in `languages` or whose country is not in `regions` does not get the add-on: no menu entry, no
files, no notifications. Everybody can change that for the own profile in Settings → Add-ons → "Show add-ons for other languages and
countries". Texts without a translation then appear in English.

### Names

Everything starts with the ID, so nothing meets pinn. or another add-on: files (`garden.js`, `gardenplan.js`, `pinn-garden.js`), text keys
(`garden.title`), CSS classes, collections (`garden_items`), routes (`/api/pinn/garden/…`), links (`?garden=`) and browser storage (`pinn.garden.`).
IDs of pinn. and its add-ons are taken; look into the discussions before you choose one. Never change the ID later: for pinn. it would be another add-on.
The first comment of every script and stylesheet names the add-on and its author ("Garden by Blacky25").

pinn. itself refuses a community add-on whose ID belongs to pinn., that has no English texts, or whose text keys and collections do not start with
the ID. Is an add-on of somebody else with the same ID installed, it asks before replacing it.

### Versions and publishing

1. `x.y.z`: the last number for corrections, the middle one for new functions, the first one when old data or habits change. Never offer two different ZIPs with the
   same version: pinn. would call it a repair.
2. The ZIP is called `<id>-<version>.zip`. `pack` takes care of it.
3. New add-on: one discussion in the category "Add-ons", title `Garden by Blacky25 1.0.0`, text and ZIP from `pack`.
4. New version: `version`, write the changes into `CHANGELOG.md`, `pack`, then change title, text and ZIP of the **same** discussion and add a short comment.
5. An add-on runs with the rights of pinn. on somebody's own server. Keep it readable (no minified code), load nothing from other servers, name what it does in
   `permissions`.

An add-on many people use can move into this repository later (9.): `author`, `languages` and `link` go, all 20 languages and `files` come.

---

## Deutsch

**Am schnellsten geht es** mit dem Werkzeug [`pinn-addon.js`](pinn-addon.js): Es legt ein lauffähiges Add-on an, prüft es und packt es für die Community
(siehe unten **10. Community-Add-ons**).

pinn. besteht aus dem Kern und aus Add-ons. Ein Add-on bringt eine eigene Seite, Kacheln, Kurzbefehle, Texte und – wenn nötig – einen eigenen
Server-Teil mit. Admins schalten Add-ons unter **Einstellungen → Add-ons** ein und aus; pinn. lädt sie aus diesem Repository, prüft jede Datei
mit einer SHA-256-Prüfsumme und kann sie selbst aktuell halten. Hier steht alles, was du zum Bauen brauchst.

**Von pinn. 1.x?** pinn. 2.0 hat Sammlungen, Felder, Werte, Routen und Schlüssel des Kerns englisch benannt. Was zu was geworden ist – und was
ein Add-on ändern muss – steht in [MIGRATION-2.0.md](../MIGRATION-2.0.md) (als Daten: [migration-2.0.json](../migration-2.0.json)).

Die Add-ons in diesem Ordner sind echte, laufende Beispiele – am besten neben dieser Anleitung lesen (Tabelle oben: wofür welches ein gutes
Beispiel ist).

**1. Ordner** – `addons/<id>/` mit `addon.json`, `VERSION`, `README.md` (erst Englisch, dann Deutsch), `COMPATIBILITY.md`, optional `pb_hooks/` und
`pb_public/(js|css|i18n|img)/`. Die Dateien behalten ihre Pfade auf dem Server; erlaubt sind nur `pb_hooks/<name>.js` und
`pb_public/(js|css|i18n|img)/<name>.(js|css|json|svg)`. Dateien von pinn. oder anderen Add-ons werden nie überschrieben – eindeutige Namen wählen.
Dateinamen klein, App-Dateien ohne Bindestrich, nie Wörter, die Werbeblocker sperren (`ad`, `push`, `track`, `analytics` …). Hook-Dateien mit
Punkt: `garden.pb.js`.

**2. Manifest** – siehe Beispiel oben: `id`, `version`, `minCore` (älteste passende pinn.-Version), `former` (seit pinn. 2.0.2: frühere ID und
umbenannte Sammlungen – pinn. ersetzt ein unter der früheren ID installiertes Add-on selbst und benennt die Sammlungen um, seit 2.0.5 auch bei
privaten Add-ons aus einer ZIP), `icon`, `name` und `text` in allen 20 Sprachen,
`client` (Skripte, Styles, Texte, eigene Seite mit Position im Menü `after`/`before`, Gäste/Kinder, Links), `server.module`, `data` (Sammlungen,
Datenbereiche, Browser-Speicher – für „Daten löschen“, immer mit Sicherung). `files` füllt das Prüfskript. Seit 1.181.0 braucht eine eigene Seite ein Symbol
(`client.view.icon`), für das pinn. ein Linien-Symbol hat (`SYM_MAP` in `pb_public/js/symbols*.js`) – die Menüleiste unten zeigt nur Symbole.

**3. In der App anmelden** – am Ende des Skripts `pinnAddon.register({ … })` (Beispiel und Tabelle aller Felder oben). pinn. ruft nie eine Funktion
des Add-ons beim Namen auf, sondern fragt das Add-on an den passenden Stellen; jeder Aufruf ist abgesichert. Nutzbare Bausteine von pinn.:
`tk`, `escapeHtml`, `setView`, `currentUser()`, `members`, `persistState()`, `apiFetch`, die Fenster und Formular-Helfer aus `js/formwindow.js`
(`fzOpenModal2`, `fzIn`, `fzSel` …) und die Banner (`bwBand`). Elemente von pinn. mit `data-addon-only="<id>"` erscheinen nur, solange das Add-on an ist.
Stellen, die mehrere Add-ons zugleich füllen dürfen (seit 1.175.0, `pinnAddon.callAll`): `sos.below(where)` / `sos.belowWire(box, where)` = eigener
Inhalt direkt unter dem SOS-Knopf (z. B. Notfallnummern aus den Kontakten; `where`: `"family"` oder `"shortcut"`), `sos.data` / `sos.applied` /
`sos.poll` = Daten der SOS-Abfrage, `view.changed(view)` = eine Seite wurde geöffnet; seit 2.8.0 (Schnittstelle 19) `page.refresh(view)` → Promise = jemand hat zum Aktualisieren heruntergezogen, eigene Daten neu laden; seit 2.11.0 (Schnittstelle 20) `family.tiles()` = eigene Kacheln auf der Familienseite (`id`, `icon`, `label`, `open`, dazu freiwillig `info`, `for`, `has`, `sub`, `html`, `lock`, `share`, `all` wie in der englischen Tabelle; Einstellungen mit `fmpSheet`, Wischen mit `fmpSwipeHtml`, Beispiel `health`); seit 1.176.0 `lists.tabs()` = eigene Reiter in den Listen
(Beispiel `lending`) und `calendar.rendered()` = der Kalender wurde neu gezeichnet (Beispiel `polls`).
Seit 1.188.0 (Schnittstelle 8): `client.view.calendar: true` = die Seite des Add-ons ist der Kalender von pinn. mit allen Ansichten, `view.show(bar)` zeichnet
nur die Leiste darüber; `calendar.events()` = eigene Einträge im Kalender (nur lesen, mit Zuweisungszeile in der Spur der Person), `calendar.hide()` =
Funktion, die Termine ausblendet, die das Add-on selbst zeigt, `calendar.layers()` = runder Knopf neben dem Ansicht-Knopf (Beispiel `shifts`).
Seit 1.190.0 (Schnittstelle 10): `view.calendarMode()` einer Kalender-Seite = Ansicht, in der sie sich öffnet (`day`/`week`/`month`/`year`, Beispiel
`shifts`); `calWritableCalendars()`, `calAddonEventSave(uid, payload)`, `calAddonEventDelete(uid)` (`js/offline.js`) = Termine des Add-ons in einem
Kalender der Familie mit eigener UID `pinn-<id>-<…>`, über die Warteschlange von pinn. auch offline (Beispiel `baby`).
Seit 2.3.0 (Schnittstelle 15): Kalender können auf „Nur ansehen“ stehen. Von Hand schreibt dort niemand, Add-ons schon: auf dem Server über
`createEvent`/`deleteEvent` aus `pinn-calendars.js`, in der App über `calAddonEventSave`/`calAddonEventDelete` für Termine mit der eigenen UID
`pinn-<id>-<…>`. `calWritableCalendars()` nennt sie zuletzt, mit `group: 'viewOnly'`.
Seit 2.4.0 (Schnittstelle 16, Beispiel `contacts`): `"guests": "ask"` im Manifest = Gäste sehen die Seite erst, wenn das Add-on sie freigibt
(`guests.released(view)` → `true`, auf dem eigenen Server ebenfalls prüfen); `event.links(event)` → `[{ label, href | run() }]` = eigene Knöpfe im
Termin-Fenster; `data-contact="person"` oder `"place"` an einem Eingabefeld = das Add-on `contacts` schlägt dort beim Tippen Kontakte vor
(`data-contact-tel`, `data-contact-address` = IDs der Felder für Nummer und Adresse, `data-contact-urgent` = Notfallnummer zuerst); im
Server-Modul `birthdays(familyId)` = Geburtstage aus Kontakten für die Kachel; die der Familienmitglieder ergänzt pinn. selbst (`null` = nicht zuständig).
Seit 1.189.0 (Schnittstelle 9): `calendar.yearMarks(year)` = Tage der Jahresansicht einfärben (`fill` = runder Hintergrund in den Farben, `dots` = höchstens drei
Punkte unter der Zahl); `pinnAddon.openSettings` von der eigenen Seite aus: „Zurück“ in den Einstellungen führt wieder auf diese Seite.
Seit 1.184.0 (Schnittstelle 7): Die Einstellungen sind ein Menü – eigene Einstellungs-Karten (`settings`) sagen mit `group` (einer von
`pinnAddon.settingsGroups`: `profile`, `appearance`, `start`, `notifications`, `family`, `everyday`, `tech`, `admin`, `help` – seit 2.0.0 englisch, die
früheren deutschen IDs gelten weiter; ohne Angabe
„Weitere Add-ons“), `section` (Zwischenüberschrift) und `keywords` (Suchwörter), wo sie stehen; `pinnAddon.openSettings('paSet_<id>_<karte>')` öffnet
die Seite bei der Karte. Die Zurück-Taste des Handys und des Browsers verwaltet pinn. selbst: Ebenen der eigenen Seite meldet das Add-on mit
`back.depth()` (Anzahl offener Ebenen) und `back.step()` (eine zurück) über `provides`; solange `pinnAddon.backButton()` wahr ist, keine eigenen
Einträge mit `history.pushState` anlegen.
Beispiel `kids` (seit 1.177.0, bis 2.0.3 `kinder`): Daten und Sicherheit bleiben in pinn., das Add-on liefert Seite und Fenster; pinn. fragt es über `paCall('kids.…')`
und zeigt einen sicheren Ersatz, solange es aus ist oder noch lädt. Beispiel `health` (seit 1.178.0, bis 2.0.2 `gesundheit`): füllt den Reiter „Gesundheit“ der
Familienseite (`family.pane.health`) – ohne Add-on zeigt pinn. dort selbst Notrufnummern und Notfallpässe; Kurzbefehle mit kleiner Zahl unter
dem Symbol (`badge()`), eigenem Kurzfenster (`sheet`, `sheetWire`) und Knopf „Öffnen“ (`open()`), `guests: false` = nicht für Gäste.
Beispiel `home` (seit 1.179.0, bis 2.0.3 `zuhause`): eine frühere Seite von pinn. als Add-on – eigene Seite an der alten Stelle im Menü (`before: "home"` = Ende des
Menüs; `before` findet seit 1.179.0 auch den Menüeintrag eines anderen Add-ons), die Daten bleiben in pinn., pinn. fragt es über `paCall('house.…')`,
eine Karte auf der Haushaltsseite mit `data-addon-only`, Kurzbefehl mit Kurzfenster, Suche und Aufgaben mit Eingabe.
Beispiel `security` (seit 1.180.0, bis 2.0.3 `sicherheit`): ganz ohne eigene Seite – eine Kachel der Übersicht mit ihrer alten ID (`legacyId`), eine Karte in den
Einstellungen und eine Leiste am Familien-Dashboard, die pinn. leer bereithält (`data-addon-only`) und über `paCall('security.…')` füllen lässt –
auch auf der Profilauswahl vor der Anmeldung; eigene Sammlung, Zeitplan und Routen, die die Smart-Home-Anbindung von pinn. nutzen.

**3a. Schnittstelle zum Kern (seit 1.192.0, Schnittstelle 12)** – statt der globalen Namen von pinn. der feste, versionierte Weg:
`const api = pinnAddon.api('<id>')` mit `user`, `members`, `family`, `ui` (toast, confirm, modal, openView, openSettings, openShortcut, icon,
escape), `format` (money, date, time, relative, today, parseNumber), `nav` (badge, refresh), `server` (get/post auf `/api/pinn/<id>/…`), `t`, und mit
Rechten im Manifest `tasks` (list, add, done), `calendar` (calendars, events, save, remove), `shopping` (lists, items, add) sowie
`api.on(event, fn)` für `app.ready`, `view.changed`, `data.synced`, `theme.changed`, `task.saved`/`task.done` (Recht `tasks`), `event.saved`
(`calendar`), `shopping.added`/`shopping.checked` (`shopping`). Alles ist eine Kopie; Gäste und Kinderprofile legen darüber nichts an.
Eigene Knöpfe für die Menüleiste unten und „Mehr“: `navButtons: [{ id, icon, label(), run(), badge(), available(), kids }]` in `register`.
Zahl oder Punkt am eigenen Menüpunkt: `pinnAddon.badge('<id>', 3 | true | 0)`, danach ggf. `pinnAddon.refreshNav()`.
Fehler in einem Add-on (abgesicherte Aufrufe und nicht abgefangene Fehler aus seinen Skripten) landen im Fehlerprotokoll der App, Bereich „Add-ons“.
Manifest: `"requires": { "<add-on>": "<älteste Version>" }` = baut auf anderen Add-ons auf (pinn. lädt sie zuerst, fragt beim Einschalten, schaltet
beim Ausschalten der Grundlage nach Rückfrage mit aus); `"permissions": ["tasks", "calendar", "shopping", "push", "smarthome", "location", "network"]` = was das
Add-on darf, der Admin sieht die Liste vor dem Einschalten. `check-addons.js` prüft beides.

**4. Texte in 20 Sprachen** – `pb_public/i18n/<name>.<sprache>.js` mit `PINN_I18N.addKeys`, genau die Schlüssel der englischen Datei; im Code
`tk('…')`, im HTML `data-tk`. Englisch ist Vorlage und Rückfall, Schlüssel von pinn. gewinnen – eigene Schlüssel mit der Add-on-ID beginnen.
Mehrzahlformen je Sprache beachten; Datum mit `PINN_I18N.language.locale`, Uhrzeiten in der Zeitzone des Geräts.

**5. Server-Teil (optional)** – Routen, Crons und Hooks in `<name>.pb.js` (keine Deklarationen auf oberster Ebene), gemeinsamer Code im Modul
`pinn-<name>.js`. Eigene Sammlungen im eigenen `onBootstrap` anlegen (auch ausgeschaltet), Crons fragen `isOn("<id>")` und bleiben sonst ruhig.
Routen unter `/api/pinn/<id>/…`, mit Anmelde- und Familienprüfung. Über `server.module` darf pinn. `afterAreaSave` und `bellAfterSave` aufrufen.
Seit 1.192.0 gibt es für Hooks `require(`${__hooks}/pinn-addonapi.js`).forAddon("<id>")` mit `isOn`, `user(e)`, `family`, `clock`,
`familyClock`, `lang`, `notify`/`notifyFamily` (Recht `push`), `smarthome()` (Recht `smarthome`), `location()` (Recht `location`, seit 2.7.1), `log` (`"error"`, `"warning"`, `"info"`), `deny`, `off` – Beispiel oben in Teil 5.
Standorte (Recht `location`, seit 2.7.1, **seit 2.8.0 nur mit Zustimmung jeder Person**): `api.location()` liefert `devices(familyId)`, `places(familyId)`
und `distance(…)` aus dem Add-on `location` (`null`, wenn es fehlt, aus ist oder älter als 2.1.0). Exportiert das Modul aus `server.module` die Funktion
`positionSaved(position)`, ruft pinn. sie bei jedem neuen Standort einer Person auf, die zugestimmt hat. Darin nur speichern und per Zeitplan weitersenden,
denn das Handy wartet auf die Antwort. `locationRevoked({ familyId, memberId, deviceIds })` heißt: Zustimmung zurückgezogen, noch Gespeichertes löschen.
Im Manifest `"locationUse": "personal"`, wenn der Standort nur der Person selbst dient (z. B. eigener Verlauf): Dann kommt er auch, wenn sie ihn nicht mit der
Familie teilt (`sharing: false`, niemals anderen zeigen). Sonst (`"family"`, Standard) kommt er nur, solange die Familie sie auf der Karte sieht. Ohne
Zustimmung ist `allowed` `false` und `position` `null`. Für Kinder unter 18 entscheiden die Eltern oder überlassen es dem Kind, mit 18 beginnt es wieder ohne
Zustimmung. Dazu `"minCore": "2.8.0"` und `"requires": { "location": "2.1.0" }`.
Anmeldung immer mit `$apis.requireAuth("profiles")`, Rollen sind `main_admin`, `admin`, `member`, `guest`.

**6. Regeln und Prüfungen** – ein Add-on ändert **nie** eine Datei von pinn. und umhüllt keine Funktion; was fehlt, zuerst als Issue oder Pull
Request für die Schnittstelle vorschlagen. Kommentare auf Englisch. Nach **jeder** Änderung `node .github/scripts/check-addons.js --write`, dann
`node .github/scripts/check-all.js`.

**7. Verträglichkeits-Liste** – `COMPATIBILITY.md` nennt alle Namen von pinn., die das Add-on benutzt; Beispiel:
[`vehicles/COMPATIBILITY.md`](vehicles/COMPATIBILITY.md).

**8. Ausprobieren** – seit 1.192.0 am einfachsten unter Einstellungen → Add-ons → „Privates Add-on hochladen (ZIP)“ (Ordner `addons/<id>/` zippen;
der Server prüft wie bei einem Download und überschreibt nie Dateien von pinn. oder anderen Add-ons). Seit 1.192.1 aktualisiert oder repariert
derselbe Knopf auch installierte Add-ons: pinn. vergleicht vorher und zeigt, was sich ändert; die vorherige Version bleibt als Sicherung („Zurück zu
Version …“), Add-ons von GitHub bleiben mit GitHub verbunden, Daten werden nie angefasst (nur in `former` genannte Sammlungen bekommen ihre neuen Namen). Von Hand: Dateien in eine Test-Installation kopieren, `addon.json` als `pb_hooks/addons/<id>.json` mit `"private": true` ablegen,
PocketBase neu starten: die Karte „Add-ons“ zeigt es als „privat“. Ein- und ausgeschaltet testen, als Admin, Gast und Kinderprofil, am Handy und
am PC, in mindestens einer weiteren Sprache.

**9. Veröffentlichen** – Repository forken, `addons/<id>/` anlegen, Prüfungen laufen lassen, Pull Request stellen (siehe
[CONTRIBUTING.md](../.github/CONTRIBUTING.md)). Nach dem Zusammenführen legt der Betreuer den Release `addon-<id>-<version>` an (Ziel `main`);
ab dann bietet jedes pinn. ab `minCore` das Add-on an. Neue Version: Dateien ändern, `version` und `VERSION` erhöhen, `check-addons.js --write`,
Release Notes (erst Englisch, dann Deutsch), neuer Release.

**10. Community-Add-ons** (seit 2.6.0, Schnittstelle 17) – Zum Teilen brauchst du keinen Pull Request. Ein Community-Add-on folgt demselben Schema wie die
Add-ons in diesem Ordner, du bietest es aber selbst als ZIP in den [Diskussionen, Kategorie „Add-ons“](https://github.com/pinn-shost/pinn/discussions/categories/add-ons) an.
Eingespielt wird es über Einstellungen → Add-ons → „Add-on als ZIP hochladen“. pinn. zeigt es als **„Garden by Blacky25“** mit Version, bei den Add-ons von pinn. fehlt
das „by“. Es aktualisiert sich nie von selbst: Wer deiner Diskussion folgt, erfährt von der neuen Version und lädt die neue ZIP hoch.

*Werkzeug* (eine Datei, braucht nur [Node.js](https://nodejs.org) ab 18):

```sh
node pinn-addon.js new                      # fragt nach ID, Name, Sprachen, Ländern … und legt den Ordner garden/ an
node pinn-addon.js check garden             # prüft alles, auch eine ZIP: check garden-1.0.0.zip
node pinn-addon.js version garden 1.0.1     # neue Version in addon.json, VERSION und CHANGELOG.md
node pinn-addon.js pack garden              # schreibt garden-1.0.1.zip und garden-1.0.1.md (Titel und Text für die Diskussion)
```

Das neue Add-on läuft sofort: Seite, Kachel, Texte und auf Wunsch ein Server-Teil mit eigener Sammlung und Mitteilungen. `DEVELOP.md` im Ordner fasst die Regeln
zusammen, auch für eine KI, die dir hilft.

*Manifest* (Beispiel oben): `author` (`name`, höchstens 40 Zeichen, `github` optional), `languages` = Sprachen, in die es übersetzt ist – **Englisch ist immer
dabei**, `name`, `text` und die Textdateien haben genau diese Sprachen –, `regions` = Länder, für die es gemacht ist (`[]` = überall), `link` = deine Diskussion
(optional). Sprache und Land sind unabhängig: ein Add-on zur deutschen Steuer kann `["de", "en"]` und `["DE"]` haben, ein Gartenplaner auf Englisch und Deutsch
`["en", "de"]` und `[]`.

*Wer es sieht:* Profile mit einer anderen Sprache oder einem anderen Land bekommen das Add-on nicht: kein Menüpunkt, keine Dateien, keine Mitteilungen. Jeder kann das
für sein Profil ändern: Einstellungen → Add-ons → „Add-ons für andere Sprachen und Länder anzeigen“. Ohne Übersetzung erscheinen die Texte auf Englisch.

*Namen:* Alles beginnt mit der ID, damit sich nichts mit pinn. oder anderen Add-ons überschneidet: Dateien (`garden.js`, `pinn-garden.js`), Textschlüssel (`garden.title`),
CSS-Klassen, Sammlungen (`garden_items`), Routen (`/api/pinn/garden/…`), Links (`?garden=`) und Browser-Speicher (`pinn.garden.`). Vor der Wahl der ID in die Diskussionen schauen und
sie später nie ändern. Der erste Kommentar jeder Datei nennt Add-on und Urheber („Garden by Blacky25“). pinn. lehnt beim Hochladen ab: IDs von pinn., fehlende englische Texte,
Textschlüssel und Sammlungen ohne die ID. Ist schon ein Add-on von jemand anderem mit derselben ID da, fragt pinn. nach.

*Versionen und Veröffentlichen:* `x.y.z` – hinten Korrekturen, Mitte neue Funktionen, vorne große Änderungen; nie zwei verschiedene ZIPs mit derselben Version. Neues Add-on: eine
Diskussion in der Kategorie „Add-ons“, Titel `Garden by Blacky25 1.0.0`, Text und ZIP aus `pack`. Neue Version: Titel, Text und ZIP **derselben** Diskussion ändern und kurz kommentieren.
Ein Add-on läuft mit den Rechten von pinn. auf dem Server anderer Leute: Code lesbar lassen (nicht minifiziert), nichts von fremden Servern laden, in `permissions` nennen, was es tut.
Ein Add-on, das viele nutzen, kann später in dieses Repository umziehen (9.).
