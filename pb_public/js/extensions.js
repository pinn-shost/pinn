/* pinn. – Add-ons: interface and loader (js/extensions.js, since 1.171.0; interface version 2 since 1.172.0, 3 since 1.174.0,
   4 since 1.175.0, 5 since 1.176.0, 6 since 1.178.0, 7 since 1.184.0, 8 since 1.188.0, 9 since 1.189.0, 10 since 1.190.0, 11 since 1.191.0)
   Classic script, no build step: shares the global scope with the other files in js/. Loaded right before js/outlook.js.

   The server says which add-ons are switched on (GET /api/pinn/addons/load, pb_hooks/pinn-addons.js). This file
   - declares them at once from the last known list (localStorage "pinn.extensions"), before the app starts: menu entry, page
     container, menu lists (guests, child lock, menu lock), so saved settings and "continue where you left off" know them,
   - fetches the current list, loads the scripts and styles of the add-ons (not twice: an old add-on that still adds its own line to
     index.html is left alone) and keeps them in the offline cache; texts of an add-on (client.i18n, e.g. ["chat"]) come first:
     i18n/<name>.en.js and i18n/<name>.<language>.js,
   - offers the interface window.pinnAddon.register(def). The add-on describes there what it brings; the core asks it at the right
     places (it never calls a function of an add-on by name):
       view       { show(el), hide(el), label() }                 own page; el = the page container
       tiles      [{ id, icon, label(), hint(), big, available(), render(body) }]     overview tiles
       shortcuts  [{ id, label(), c: [colour, colour], g: '<svg paths>', view, available(), run() }]
       search(words, q)  -> [{ icon, title, sub, hay, run }]      search hits
       notices()  -> [{ key, icon, title, text, when, run }]      bell (removing one is remembered on the device)
       settings   [{ id, icon, title(), subtitle(), admin, after, render(body) }]   own cards in the settings (after = id of the card
                                                                  of pinn. it follows, since 1.172.0; otherwise right before "Help";
                                                                  group, section, keywords since 1.184.0, see below)
       lockSubs   [[area id, label()]]                            areas of its page that can be locked (menu lock)
       taskAction(task) -> { run } | null                         "tick off with an input"
       link(params)     -> true when handled                      deep links (?<param>= from pushes, the bell, widgets)
       help       { icon, title(), quick(), detail() }            chapter of the help (quick: one step per line, detail: "Title::Text")
       exportLabels { <collection>: () => label }                 names in the data export
     since 1.172.0 (interface version 2):
       ready()          called once as soon as the app has started and the family data is there (at once if that happened already)
       sync()           called after the family data changed (pulled from the server, js/familysync.js)
       provides { name: fn }   services for the core and other add-ons: pinnAddon.has(name), pinnAddon.call(name, …args).
                        Names the core uses: "share.can"/"share.open" (chat: discuss a task, an event …), "board.compose"
                        (pin board: note to a member), "board.photoUrl" (pin board: picture of a note)
       outlook   { kind (until 2.0.3 art), icon, color, due(date) -> key|'', defaultKey(), banner(key) -> { title, sub }, render(body, key) }
                        an extra page of the outlook (js/outlook.js: banner, page, push link ?ausblick=<art>)
       bell      { <type>: { view, allowed(a), text(a, h) -> { ico, main, sub }, link(a, q) -> url } }   entries of the server for the
                        bell (pb_hooks/pinn-notices.js) of types the add-on records itself; h = { nm, n, first, listNames, q, k }
       tiles[].legacyId / shortcuts[].legacyId   id the tile / shortcut had while the function was part of the core (keeps the
                        saved order and the hidden tiles of everybody); shortcuts[].sheet(body) = own quick window
     since 1.174.0 (interface version 3):
       manifest client.view.before   the menu entry goes right in front of that view of pinn. (e.g. "finance"), otherwise after "after"
       provides "resume.<view>"      details of an own page for "continue where you left off" (js/resume.js); the add-on takes
                        them back with resumeTake(<view>) when its page opens
       providers the core asks:  "vehicles.*" (Vehicles add-on: list, get, name, open, forDoc, setDocVehicles … – used by Documents,
                        Contracts, Finance, the bell and the PDF reader; see addons/fahrzeuge/COMPATIBILITY.md)
       Nothing is drawn by an add-on before the app has started (sign-in screen, profile selection of the family dashboard):
       its ready() and the redraw of the overview wait for paAppReady.
     since 1.175.0 (interface version 4):
       pinnAddon.callAll(name, …args) / paCallAll   asks EVERY switched-on add-on that provides the name (call asks only the first)
                        and returns the list of their answers – for places that several add-ons may fill:
         "sos.below"(where) -> html, "sos.belowWire"(box, where)   own content right below the SOS button of the core
                        (where = "family": Family → Location / Overview, "shortcut": quick window of the shortcut "SOS")
         "sos.data"(body), "sos.applied"(), "sos.poll"() -> "open"|"active"|""   the SOS query of the core (/api/pinn/sos)
                        carries more data for add-ons (ways home, shops nearby) and polls faster while they need it
         "view.changed"(view)   a page of pinn. was opened
       providers the core asks:  "location.*" (Location add-on: tab "location" of the family page, family tile, profiles, bell,
                        map start, home), "shops.*" (addresses of the shopping lists, planned shopping trips) – see
                        addons/location/COMPATIBILITY.md
     since 1.176.0 (interface version 5), more places for pinnAddon.callAll:
       "lists.tabs"() -> [{ id, icon, label(), intro(), newLabel(), count(), render(el), create() }]   own tabs on the Lists page next to
                        Packing, Gifts … (js/lists.js; e.g. "leihe" of the add-on "lending"); render draws into #listsExtra,
                        create is the button "+ New"
       "calendar.rendered"()   the calendar was drawn again (js/calendarview.js renderCalendar; e.g. the number on the button of the
                        add-on "polls")
     since 1.178.0 (interface version 6):
       shortcuts[].badge() -> text   small number under the icon of the shortcut (e.g. "1.2 of 2 l" for drinking)
       shortcuts[].guests: false     the shortcut is not offered to guest accounts (also not in Settings → Shortcuts)
       shortcuts[].open()            the button "Open" of its quick window (otherwise the page of the add-on)
       A shortcut of an add-on with a group of pinn. now stands with the other apps of that group (before: at the end of the tile).
       providers the core asks:  "family.pane.gesundheit" / "family.shown.gesundheit" (tab "Health" of the family page – without them
                        the core shows the emergency numbers and emergency passes there), "health.reset" (tab changed),
                        "health.travelMeds"() -> Promise<[{ mid, med: { name, dose }, info: { perDay, left } }]> (travel pharmacy of a
                        packing list, js/lists.js) – see addons/gesundheit/COMPATIBILITY.md
     since 1.184.0 (interface version 7):
       settings[].group     where the card stands in the menu of the settings page: one of pinnAddon.settingsGroups ("profile",
                        "appearance", "start", "notifications", "family", "everyday", "tech", "admin", "help"; English since
                        2.0.0, the former German IDs are still understood); without it the card stands in "More add-ons"
       settings[].section   sub heading in that group (text or function returning text; a heading of pinn. with the same text
                        is shared), otherwise the title of the card
       settings[].keywords  [words] found by the search of the settings page
       pinnAddon.openSettings(id)   opens the settings page at a card (id of an element of the settings, e.g. "paSet_<addon>_<card>")
       "back.depth"() -> number, "back.step"()   levels inside the page of an add-on for the back button of the phone and the browser
                        (js/returnkey.js, asked with callAll); while pinnAddon.backButton() is true the add-on must not add
                        own entries to the history of the browser
     since 1.188.0 (interface version 8):
       client.view.calendar: true   (manifest) the page of the add-on IS the calendar of pinn. (all its views); view.show(bar) and
                        view.hide(bar) get the bar above the calendar (#calHostBar) to draw into; meals and "+ appointment" are hidden there
       "calendar.events"() -> [event]   own entries for the calendar (pinnHoliday 'addon', pinnColor, pinnBadge; read only)
       "calendar.hide"() -> function(event) -> true   events of the calendar the add-on shows itself (e.g. its own written copies)
       "calendar.layers"() -> [{ id, icon, label(), on(), toggle() }]   a round button next to the view button of the calendar
     since 1.189.0 (interface version 9):
       "calendar.yearMarks"(year) -> { 'YYYY-MM-DD': { fill: ['#rrggbb', …], dots: ['#rrggbb', …] } }   year view: fill = round
                        background of the day in these colours (shared in equal parts), dots = up to three dots under the number
       pinnAddon.openSettings(id) from the page of an add-on: the way back of the settings (button, phone, browser) leads to that page
     since 1.191.0 (interface version 11):
       provides "dashboard.keepOpen"() -> bool: a full-screen view stays open on a family dashboard (since 2.2.0, interface version 14)
       provides "kidpage.has"(memberId) -> bool, "kidpage.open"(memberId), "kidpage.keepOpen"() -> bool, "kidpage.label"(memberId) -> text
                        an add-on takes over the kids' page of a member (example: the night view of "baby" for a member linked to a baby);
                        the core asks in js/kidsdata.js (kidPageAddonTakes, openKidPage, kidGateNeeded), js/dashboardsession.js (idle
                        return), js/settings.js (label "Baby page only") and js/familytile.js (no task ring / star for such a member)
     since 1.192.0 (interface version 12, js/extensionapi.js):
       pinnAddon.api(id)    fixed, versioned way into the core (user, members, family, ui, format, nav, server, tasks, calendar, shopping,
                        on(event, fn)); what needs a permission only works with "permissions" in the manifest
       navButtons [{ id, icon, label(), run(), badge(), available(), kids }]   own buttons for the menu bar at the bottom and "More"
       pinnAddon.badge(id, value), pinnAddon.refreshNav()   number or dot at the menu entry of the page of the add-on
       manifest "requires": { "<add-on>": "<oldest version>" }   add-ons that build on other add-ons: the server loads the base first
                        and leaves an add-on out while its base is off or too old; switching on asks to switch the base on as well
       manifest "permissions": ["tasks", "calendar", "shopping", "push", "smarthome", "network"]   shown before switching it on
       errors inside an add-on go to the error log of the app (area "Add-ons")
     since 1.190.0 (interface version 10):
       view.calendarMode() -> 'day'|'week'|'month'|'year'   a calendar page of an add-on opens in this view (on every device)
       calAddonEventSave(uid, payload), calAddonEventDelete(uid), calWritableCalendars()   (js/offline.js) appointments of an
                        add-on in a calendar of the family, found again by an own UID "pinn-<add-on>-<id>"; offline through the queue
     since 2.4.0 (interface version 16):
       manifest client.view.guests: "ask"   guests see the page only after a release: provides "guests.released"(view) -> bool
       provides "contacts.name"(contactId) -> text   name of a contact linked to a gift list or a gift (js/lists.js)
       provides "contacts.googleReturn"({ ok, text })   back from a Google sign-in started with { contacts: true | "write" }
       "event.links"(event) -> [{ label, href | run() }]   own links in the popup of an appointment (asked with callAll, js/eventdetails.js)
       data-contact="person" | "place" on an input field: the add-on "contacts" suggests contacts there; data-contact-tel and
                        data-contact-address = id of the fields that get the number and the address, data-contact-urgent = emergency number
       server module: birthdays(familyId)   birthday list of the family from an add-on (pb_hooks/pinn-birthdays.js)
     since 2.11.0 (interface version 20):
       provides "family.tiles"() -> [{ id, icon, label(), info(), for(m), has(m), sub(m), open(m), html(m), lock, share, all }]   own tiles on the
                        page of a person and under "All" (js/familypage.js, all fields: addons/README.md)
       "family.pane.<tab>"(memberId), "family.shown.<tab>"(memberId)   get the person whose area is open ('' = the whole family)
       fmpSheet(title, html, onClick), fmpCloseSheet(), fmpSetRow(), fmpSwitch(), fmpSwipeHtml(id, slides), famShowTab(tab, memberId)
     since 2.8.0 (interface version 19):
       provides "page.refresh"(view) -> Promise   somebody pulled down to refresh on this page (js/pullrefresh.js): load your data again
     since 2.7.1 (interface version 18), server only:
       manifest permission "location"   pinn-addonapi.js location() and, in the server module, positionSaved(position) (addons/README.md, part 5)
     since 2.6.0 (interface version 17), manifest:
       "author": { name, github }   a community add-on: the card shows "Garden by <name>" (add-ons of pinn. have no author)
       "languages": ["en", …], "regions": ["DE", …]   made for these languages / countries only (without the field: no limit). Profiles with
                        another language or country (Settings → Language & region) do not get the add-on at all – no menu entry, no
                        files –, unless they switch on "Show add-ons for other languages and countries" there (paAnywhere, design
                        value "addonsAnywhere"). An add-on that builds on a hidden one is hidden as well.
       "link"           its discussion on GitHub
     since 2.0.2 (stage G, interface version 13): the add-ons have English IDs (pinnwand → board, ortung → location …; table
                        "addon" in js/vocab.js). An add-on that still registers with its former ID, its former page ID, tile and
                        shortcut IDs or provider names ("family.pane.ortung", "resume.fahrzeuge") is understood: paIdNew / paProvider
                        below. Tiles and shortcuts that had an ID of the core (legacyId) are "<add-on>.<id>" now.
     Elements of the core that only make sense with an add-on carry data-addon-only="<id>" – they are hidden without it.
   Every call into an add-on is guarded: a faulty add-on can only make its own parts disappear, never break the app. */

const PA_LS = 'pinn.extensions';
const PA_LS_DONE = 'pinn.extensions.deleted';
const PA_LS_NOTICES = 'pinn.extensions.notices';
const PA_API = '/api/pinn/addons/load';
let paList = [];                 // switched-on add-ons this profile sees (entries of the load list)
let paHiddenList = [];           // switched-on add-ons made for another language or country (since 2.6.0)
const PA_LS_ANYWHERE = 'pinn.extensions.anywhere';
let paAnywhere = (function () { try { return localStorage.getItem(PA_LS_ANYWHERE) === '1'; } catch (e) { return false; } })();
const paDefs = {};               // registered add-ons (pinnAddon.register)
const paViews = {};              // view id -> { addon, v }
const paLoaded = {};             // add-on id -> version whose files were put into the page
let paFetchedAt = 0;
let paIsReady = false;           // the app has started (paAppReady from js/appstart.js)
const paStartedAt = Date.now();
const paReadyDone = {};          // add-on id -> ready() was called
let paPendingResume = '';        // a remembered page of an add-on that was not there yet at the start
const paUrlAtStart = (function () { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); } })();

/* ---------- small helpers ---------- */
function paLang() { try { return PINN_I18N.language.code || 'en'; } catch (e) { return 'en'; } }
function paPick(map) {
  if (!map || typeof map !== 'object') return '';
  return map[paLang()] || map.en || map.de || Object.keys(map).map(k => map[k]).find(Boolean) || '';
}
// English ID of an add-on (since 2.0.2; an add-on not adapted yet still uses its former one)
function paIdNew(id) { return typeof id === 'string' && window.PINN_VOCAB ? PINN_VOCAB.value('addon', id) : id; }
function paEntry(id) { id = paIdNew(id); return paList.find(x => x.id === id) || null; }
function paName(id) {
  id = paIdNew(id);
  const d = paDefs[id], e = paEntry(id);
  try { if (d && d.view && typeof d.view.label === 'function') { const l = d.view.label(); if (l) return String(l); } } catch (e2) { /* manifest name below */ }
  return paPick(e && e.name) || id;
}
// aid/where (since 1.192.0): an error inside an add-on is reported to the error log of the app (js/extensionapi.js paReport)
function paSafe(fn, fallback, aid, where) {
  try { return fn(); } catch (e) {
    if (aid && typeof paReport === 'function') paReport(aid, where || 'call', e);
    return fallback;
  }
}
function paReadLs(key, def) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
function paWriteLs(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage full or blocked */ } }
// Entries of the load list with the English IDs of the add-on and of its page (an add-on not adapted to 2.0.2 keeps its
// former ones in its manifest)
function paCleanList(list) {
  return (Array.isArray(list) ? list : []).filter(x => x && /^[a-z][a-z0-9]{1,23}$/.test(String(x.id || '')) && x.client && typeof x.client === 'object')
    .map(x => {
      const id = paIdNew(x.id), v = x.client.view;
      const view = v && typeof v === 'object' && typeof v.id === 'string' && viewNew(v.id) !== v.id ? Object.assign({}, v, { id: viewNew(v.id) }) : v;
      if (id === x.id && view === v) return x;
      return Object.assign({}, x, { id: id, client: Object.assign({}, x.client, { view: view }) });
    });
}
function paViewOk(v) { return !!(v && /^[a-z][a-z0-9_]{1,30}$/.test(String(v.id || ''))); }
function paSectionId(v) { return v.section && /^[A-Za-z][A-Za-z0-9_-]{1,40}$/.test(v.section) ? v.section : 'addonPage_' + v.id; }

/* ---------- languages and countries (since 2.6.0) ---------- */
// Is the add-on made for the language and the country of this profile? (the same rule as fitsProfile in pb_hooks/pinn-addons.js)
function paFits(x) {
  const ls = Array.isArray(x.languages) ? x.languages : [], rs = Array.isArray(x.regions) ? x.regions : [];
  const country = window.PINN_REGION ? PINN_REGION.countryCode : '';
  return !(ls.length && !ls.includes(paLang())) && !(rs.length && country && !rs.includes(country));
}
// Splits the load list into what this profile sees and what stays hidden (the server lists a base before the add-ons built on it)
function paSplit(list) {
  const hidden = [];
  const seen = list.filter(x => {
    const ok = paAnywhere || (paFits(x) && !Object.keys(x.requires || {}).some(d => hidden.some(h => h.id === paIdNew(d))));
    if (!ok) hidden.push(x);
    return ok;
  });
  paHiddenList = hidden;
  return seen;
}
// The choice of the profile (js/design.js applyPersonalDesign, or the switch in Settings → Add-ons)
function paSetAnywhere(on) {
  on = !!on;
  if (on === paAnywhere) return;
  paAnywhere = on;
  try { if (on) localStorage.setItem(PA_LS_ANYWHERE, '1'); else localStorage.removeItem(PA_LS_ANYWHERE); } catch (e) { /* only for now */ }
  const c = paReadLs(PA_LS, null);
  if (!c || !Array.isArray(c.list)) return;
  const known = paList.map(x => x.id);
  paApplyList(c.list);
  paList.forEach(paLoadFiles);
  // an add-on whose scripts are already on this page comes back at once
  paList.filter(x => !known.includes(x.id) && paDefs[x.id] && paIsReady).forEach(x => { paCallReady(paDefs[x.id]); paAfterRegister(paDefs[x.id]); });
  paSafe(() => { if (typeof refreshOverviewTiles === 'function') refreshOverviewTiles(); });
  paSafe(() => { if (currentView === 'settings') paRenderSettingsCards(); });
}
// Settings → Add-ons: the switch of the own profile. Admins always see it, everybody else as soon as there is an add-on with such a limit
// (js/extensioncard.js paCardShow: then the card holds only this switch, without the list for admins)
function paLimited() { return paList.concat(paHiddenList).some(x => (x.languages || []).length || (x.regions || []).length); }
function paRenderAnywhere() {
  const input = document.getElementById('addonsAnywhereToggle');
  if (!input) return;
  if (!input.dataset.paWired) {
    input.dataset.paWired = '1';
    input.addEventListener('change', () => { paSetAnywhere(input.checked); savePersonalDesign(); paRenderAnywhere(); if (paCard && isCurrentUserAdmin()) paCardRender(); });
  }
  input.checked = paAnywhere;
  const note = document.getElementById('addonsAnywhereNow');
  note.textContent = paHiddenList.length ? tk('addon.anywhereHidden', { list: paHiddenList.map(x => paPick(x.name) || x.id).join(', ') }) : '';
  note.classList.toggle('hidden', !note.textContent);
  if (typeof paCardShow === 'function') paCardShow();
}

/* ---------- declaring (menu, page, lists) ---------- */
function paDeclare(entry) {
  const v = entry.client && entry.client.view;
  if (!paViewOk(v)) return;
  paViews[v.id] = { addon: entry.id, v: v };
  const label = () => paName(entry.id);
  paSafe(() => {
    if (!ALL_MENU_TABS.some(t => t.id === v.id)) ALL_MENU_TABS.push({ id: v.id, icon: v.icon || entry.icon || '🧩', key: 'addon.' + entry.id, addon: entry.id, get label() { return label(); } });
  });
  paSafe(() => { if (!v.kids && !CHILD_BLOCKED_VIEWS.includes(v.id)) CHILD_BLOCKED_VIEWS.push(v.id); });
  paSafe(() => {
    if (!v.guests) { if (!GUEST_BLOCKED_VIEWS.includes(v.id)) GUEST_BLOCKED_VIEWS.push(v.id); }
    else if (v.guests !== 'ask' && !GUEST_SELECTABLE_VIEWS.includes(v.id)) GUEST_SELECTABLE_VIEWS.push(v.id);
  });
  paSafe(() => { if (!MLS_VIEWS.some(x => x[0] === v.id)) MLS_VIEWS.push([v.id, label]); });
  paMountPage(v, entry.id);
  paMountNav(v, entry.id);
}
function paUndeclare(id) {
  Object.keys(paViews).forEach(viewId => {
    if (paViews[viewId].addon !== id) return;
    const v = paViews[viewId].v;
    delete paViews[viewId];
    paSafe(() => { const i = ALL_MENU_TABS.findIndex(t => t.id === viewId); if (i >= 0) ALL_MENU_TABS.splice(i, 1); });
    paSafe(() => { const i = MLS_VIEWS.findIndex(x => x[0] === viewId); if (i >= 0) MLS_VIEWS.splice(i, 1); });
    paSafe(() => { const i = GUEST_SELECTABLE_VIEWS.indexOf(viewId); if (i >= 0) GUEST_SELECTABLE_VIEWS.splice(i, 1); });
    document.querySelectorAll('.nav-item[data-view="' + viewId + '"]').forEach(b => b.remove());
    paSafe(() => { if (typeof navUpdateDividers === 'function') navUpdateDividers(); });
    paSafe(() => { if (typeof nbRefresh === 'function') nbRefresh(); }); // menu bar at the bottom (js/menubar.js, since 1.181.0)
    const sec = document.getElementById(paSectionId(v));
    if (sec) { sec.classList.add('hidden'); sec.classList.remove('flex', 'flex-col'); }
    paSafe(() => { if (currentView === viewId) setView(firstAllowedView()); });
  });
}
function paMountPage(v, id) {
  const sid = paSectionId(v);
  if (document.getElementById(sid)) return;
  const anchor = document.getElementById('settingsView');
  if (!anchor || !anchor.parentNode) return;
  const sec = document.createElement('div');
  sec.id = sid;
  sec.className = 'hidden flex-1 min-h-0 bg-white/40 pinn-addon-page';
  sec.dataset.addon = id;
  anchor.parentNode.insertBefore(sec, anchor.nextSibling);
}
function paMountNav(v, id) {
  if (document.querySelector('.nav-item[data-view="' + v.id + '"]')) return;
  // before (since 1.174.0): the entry goes right in front of that view (e.g. "finance"); after: one view or a list
  // ("pinnwand,uebersicht") - the first one that is in the menu. Since 1.179.0 "before" also finds the entry of an add-on and the
  // mark of a menu that left the core (<span data-nav-slot="home">: Home is the add-on "home", Vehicles goes "before": "home").
  let before = null;
  String(v.before || '').split(',').filter(Boolean).map(viewNew).some(b => {
    before = document.querySelector('.nav-item[data-view="' + b + '"]') || document.querySelector('#sidebarScroll > [data-nav-slot="' + b + '"]');
    return !!before;
  });
  const afterList = String(v.after || '').split(',').filter(Boolean).map(viewNew); // former page IDs of manifests before 2.0.0
  let ref = null;
  afterList.some(a => { ref = document.querySelector('.nav-item[data-view="' + a + '"]'); return !!ref; });
  // nothing found: at the end of the menu (right above the mark of Home, like before 1.179.0 after "Home")
  if (!ref && !before) before = document.querySelector('#sidebarScroll > [data-nav-slot]');
  ref = ref || document.querySelector('.nav-item[data-view]');
  if (before) ref = before;
  if (!ref || !ref.parentNode) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  // copy the classes of the neighbour without its "active" state - whole class names only, so "hover:bg-white/10" stays
  // (the mark of a menu that left the core is no menu entry: then the classes of "Documents")
  const proto = ref.classList.contains('nav-item') ? ref : (document.querySelector('#sidebarScroll > .nav-item[data-view="documents"]') || document.querySelector('.nav-item[data-view]') || ref);
  btn.className = proto.className.split(/\s+/).filter(c => c && c !== 'bg-white/10' && c !== 'border-mustard' && c !== 'border-transparent').concat('border-transparent').join(' ');
  if (!/\bhover:bg-white\/10\b/.test(btn.className)) btn.className += ' hover:bg-white/10 transition';
  btn.dataset.view = v.id;
  btn.dataset.addon = id;
  // the name sits in a span of its own, so an add-on can put a badge next to it
  const label = document.createElement('span');
  label.className = 'pa-nav-label';
  label.textContent = paName(id);
  btn.appendChild(label);
  btn.addEventListener('click', () => setView(v.id));
  ref.parentNode.insertBefore(btn, before ? ref : ref.nextSibling);
  if (typeof navUpdateDividers === 'function') navUpdateDividers(); // a divider above may have been hidden while nothing stood below it
  paSafe(() => { if (typeof nbRefresh === 'function') nbRefresh(); }); // menu bar at the bottom: the menu can be chosen and shown (since 1.181.0)
  paSafe(() => { if (typeof paApplyBadge === 'function') paApplyBadge(id); });   // number or dot of the add-on (since 1.192.0)
}
// Texts of the menu entries after a change of the language or after the add-on registered its own label
function paRelabel() {
  document.querySelectorAll('.nav-item[data-addon]').forEach(b => {
    const l = b.querySelector('.pa-nav-label');
    if (l) l.textContent = paName(b.dataset.addon); else b.textContent = paName(b.dataset.addon);
  });
}
// Elements of the core that belong to an add-on (data-addon-only="<id>"): only visible while it is switched on
function paToggleOnly(root) {
  (root || document).querySelectorAll('[data-addon-only]').forEach(el => {
    el.classList.toggle('pa-off', !paEntry(el.getAttribute('data-addon-only')));
  });
}

/* ---------- loading the files ---------- */
function paHasTag(sel, file) {
  return Array.from(document.querySelectorAll(sel)).some(el => {
    const u = el.getAttribute(sel.indexOf('script') === 0 ? 'src' : 'href') || '';
    return u === file || u.indexOf(file + '?') === 0 || u.indexOf('/' + file) >= 0;
  });
}
function paLoadFiles(entry) {
  if (entry.old || entry.alt || paLoaded[entry.id]) return;   // an old add-on loads itself through its line in index.html ("alt": cache of an older version)
  paLoaded[entry.id] = entry.version || '1';
  const q = '?v=' + encodeURIComponent(entry.version || '1');
  const urls = [];
  // texts first (the scripts may need them at once): English as the base for missing keys, then the file of the language
  (entry.client.i18n || []).forEach(name => {
    if (!/^[a-z][a-z0-9-]{1,30}$/.test(String(name))) return;
    // shown although it is not translated into this language (since 2.6.0): English
    const ls = Array.isArray(entry.languages) ? entry.languages : [];
    const lang = ls.length && !ls.includes(paLang()) ? 'en' : paLang();
    const file = 'i18n/' + name + '.' + lang + '.js';
    if (paHasTag('script[src]', file)) return;
    const add = (src, onerror) => {
      const s = document.createElement('script');
      s.src = src + q;
      s.async = false;
      if (onerror) s.onerror = onerror;
      document.body.appendChild(s);
      urls.push(src + q);
    };
    if (lang !== 'en') add('i18n/' + name + '.en.js');
    add(file, () => { console.warn('[Add-ons] ' + entry.id + ': ' + file + ' could not be loaded'); });
  });
  (entry.client.css || []).forEach(f => {
    if (paHasTag('link[rel="stylesheet"]', f)) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = f + q;
    document.head.appendChild(l);
    urls.push(f + q);
  });
  (entry.client.js || []).forEach(f => {
    if (paHasTag('script[src]', f)) return;
    const s = document.createElement('script');
    s.src = f + q;
    s.async = false;   // keep the order of the manifest
    s.onerror = () => { console.warn('[Add-ons] ' + entry.id + ': ' + f + ' could not be loaded'); };
    document.body.appendChild(s);
    urls.push(f + q);
  });
  paWarmCache(urls);
}
// Keep the files in the offline cache of the app (the service worker answers from every cache whose name contains "pinn")
function paWarmCache(urls) {
  try {
    if (!urls.length || !window.caches || !caches.keys) return;
    caches.keys().then(names => names.filter(n => /pinn/i.test(n)).forEach(n => caches.open(n).then(c => c.addAll(urls)).catch(() => { /* ignore */ }))).catch(() => { /* ignore */ });
  } catch (e) { /* ignore */ }
}
// Data of an add-on was deleted on the server: remove what it kept on this device (once)
function paCleanDeleted(map) {
  const done = paReadLs(PA_LS_DONE, {});
  let changed = false;
  Object.keys(map || {}).forEach(id => {
    const d = map[id] || {};
    const t = Number(d.t) || 0;
    if (!t || Number(done[id]) >= t) return;
    (Array.isArray(d.ls) ? d.ls : []).forEach(prefix => {
      if (!/^pinn\.[a-z0-9.]+$/.test(prefix)) return;
      try { Object.keys(localStorage).filter(k => k.indexOf(prefix) === 0).forEach(k => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
    });
    done[id] = t;
    changed = true;
  });
  if (changed) paWriteLs(PA_LS_DONE, done);
}
function paApplyList(list) {
  const next = paSplit(paCleanList(list));
  const ids = next.map(x => x.id);
  paList.filter(x => ids.indexOf(x.id) < 0).forEach(x => paUndeclare(x.id));
  paList = next;
  paList.forEach(paDeclare);
  paSafe(() => { if (typeof applyRoleRestrictions === 'function') applyRoleRestrictions(); });
  paRelabel();
  paToggleOnly();
  paSafe(paRenderAnywhere);
}
async function paFetch() {
  try {
    const res = await fetch(PA_API, { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) throw new Error(String(res.status));
    const d = await res.json();
    paFetchedAt = Date.now();
    paWriteLs(PA_LS, { at: paFetchedAt, core: d.core || '', list: d.list || [], deleted: d.deleted || {} });
    paApplyList(d.list);
    paCleanDeleted(d.deleted);
  } catch (e) { /* offline or an older server: keep the last list */ }
  paList.forEach(paLoadFiles);
}

/* ---------- the interface for the add-ons ---------- */
function paRegister(def) {
  if (!def || !/^[a-z][a-z0-9]{1,23}$/.test(String(def.id || ''))) return false;
  def.id = paIdNew(def.id);   // former ID of an add-on not adapted to 2.0.2
  paDefs[def.id] = def;
  paSafe(() => paRegisterTiles(def));
  paSafe(() => paRegisterShortcuts(def));
  paSafe(() => paRegisterHelp(def));
  paSafe(() => { if (Array.isArray(def.lockSubs) && def.view) { const v = paViewOf(def.id); if (v) MLS_SUBS[v.id] = def.lockSubs.filter(x => Array.isArray(x) && x[0]); } });
  paRelabel();
  paToggleOnly();
  // the address of the page asks for this add-on (?<param>=…)
  paStartLink(def);
  // Before the app has started (sign-in screen, profile selection of the family dashboard) nothing is drawn:
  // drawing the overview there asked the server for data without a login – the answer 401 made the
  // dashboard reload again and again (fixed in 1.174.0). paAppReady catches up on it.
  if (!paIsReady) return true;
  paCallReady(def);
  paAfterRegister(def);
  return true;
}
// Draw what a newly registered add-on adds to pinn. (only once the app has started)
function paAfterRegister(def) {
  paSafe(() => {
    if (!def.outlook || typeof abRenderBanner !== 'function') return;
    abRenderBanner();
    if (typeof abRenderSettings === 'function') abRenderSettings();
    if (typeof abAddonOutlook === 'function') abAddonOutlook(PINN_VOCAB.value('outlookLink', String(def.outlook.kind || def.outlook.art || '')));
  });
  // the page was open when the add-on was not there yet (reload, "continue where you left off")
  const v = paViewOf(def.id);
  if (v && paPendingResume === v.id) { paPendingResume = ''; setTimeout(() => paSafe(() => setView(v.id)), 0); }
  else if (v && currentView === v.id) setTimeout(() => paSafe(() => setView(v.id)), 0);
  paSafe(() => { if (typeof refreshOverviewTiles === 'function') refreshOverviewTiles(); });
  paSafe(() => { if (currentView === 'settings') paRenderSettingsCards(); });
  // own tabs on the Lists page (since 1.176.0): show them, open the one "continue where you left off" remembered
  paSafe(() => { if (def.provides && typeof def.provides['lists.tabs'] === 'function' && typeof lsAddonTabsChanged === 'function') lsAddonTabsChanged(); });
  // own buttons for the menu bar (since 1.192.0): they can be chosen and shown now
  paSafe(() => { if (Array.isArray(def.navButtons) && def.navButtons.length && typeof nbRefresh === 'function') nbRefresh(); });
}
function paViewOf(id) {
  id = paIdNew(id);
  const k = Object.keys(paViews).find(x => paViews[x].addon === id);
  return k ? paViews[k].v : null;
}
function paStartLink(def) {
  const e = paEntry(def.id);
  const params = (e && e.client && e.client.links) || [];
  if (!params.length || typeof def.link !== 'function' || !params.some(p => paUrlAtStart.get(p))) return;
  setTimeout(() => {
    if (!paSafe(() => def.link(paUrlAtStart), false)) return;
    try {
      const q = new URLSearchParams(location.search);
      params.forEach(p => q.delete(p));
      const rest = q.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    } catch (err) { /* ignore */ }
  }, 600);
}
/* ---------- start, data, services (interface version 2) ---------- */
function paCallReady(def) {
  if (!def || paReadyDone[def.id] || typeof def.ready !== 'function' || !paEntry(def.id)) return;
  paReadyDone[def.id] = true;
  paSafe(() => def.ready(), undefined, def.id, 'ready');
}
// The app has started and the family data is there (js/appstart.js)
function paAppReady() {
  if (paIsReady) return;
  paIsReady = true;
  Object.keys(paDefs).forEach(id => paCallReady(paDefs[id]));
  Object.keys(paDefs).forEach(id => paAfterRegister(paDefs[id]));
  if (typeof paEmit === 'function') paEmit('app.ready', null);
}
// The family data changed (js/familysync.js): every switched-on add-on may redraw what it shows
function paSync() {
  Object.keys(paDefs).forEach(id => {
    const def = paDefs[id];
    if (typeof def.sync !== 'function' || !paEntry(id)) return;
    paSafe(() => def.sync(), undefined, id, 'sync');
  });
  if (typeof paEmit === 'function') paEmit('data.synced', null);
}
// A view that is neither a page of pinn. nor of a switched-on add-on (js/dashboard.js isViewAllowed: not allowed)
function paUnknownView(view) {
  view = String(view || '');
  if (!view || view === 'household' || view === 'account' || view === 'settings' || paViews[view]) return false;
  return !ALL_MENU_TABS.some(t => t.id === view && !t.addon);
}
// Are switched-on add-ons still loading? (shortly after the start: a link for one of them waits for it, e.g. js/outlook.js)
function paAwaiting() {
  return paList.some(e => !paDefs[e.id]) && Date.now() - paStartedAt < 20000;
}
// Services of the add-ons (provides). Names with the ID of a page or a tab of the family page in them may come in the former
// spelling from an add-on not adapted to 2.0.2 ("family.pane.ortung", "resume.fahrzeuge").
function paProviderFormer(name) {
  const m = /^(family\.pane|family\.shown|resume)\.([a-z][a-z0-9_]*)$/.exec(String(name || ''));
  if (!m || !window.PINN_VOCAB) return '';
  const f = PINN_VOCAB.former(m[1] === 'resume' ? 'view' : 'famTab', m[2]);
  return f !== m[2] ? m[1] + '.' + f : '';
}
function paProvides(p, name) {
  if (!p) return null;
  if (typeof p[name] === 'function') return p[name];
  const f = paProviderFormer(name);
  return f && typeof p[f] === 'function' ? p[f] : null;
}
function paProvider(name) {
  for (const id of Object.keys(paDefs)) {
    const fn = paProvides(paDefs[id].provides, name);
    if (fn && paEntry(id)) return fn;
  }
  return null;
}
function paHas(name) { return !!paProvider(name); }
// Every switched-on add-on that provides the name (interface version 4, since 1.175.0) – list of the answers
function paCallAll(name, ...args) {
  const out = [];
  Object.keys(paDefs).forEach(id => {
    const fn = paProvides(paDefs[id].provides, name);
    if (!fn || !paEntry(id)) return;
    try { out.push(fn(...args)); } catch (e) { if (typeof paReport === 'function') paReport(id, name, e); else console.warn('[Add-ons] ' + id + ' ' + name, e); }
  });
  return out;
}
function paCall(name, ...args) {
  const fn = paProvider(name);
  if (!fn) return undefined;
  try { return fn(...args); } catch (e) {
    const id = Object.keys(paDefs).find(x => paProvides(paDefs[x].provides, name) === fn) || '';
    if (id && typeof paReport === 'function') paReport(id, name, e); else console.warn('[Add-ons] ' + name, e);
    return undefined;
  }
}
// "Discuss in the chat" buttons of the core (tasks, events, documents, contracts …): only with an add-on that can share
function paCanShare() { return paHas('share.open') && paCall('share.can') !== false; }
function paShare(ref, onDone) { return paCall('share.open', ref, onDone); }

/* ---------- since 2.4.0 (interface version 16) ---------- */
// Manifest view.guests "ask": guests see the page only while the add-on says so ("guests.released"(view) -> bool) – never before it has
// answered, so a new page is not visible to guests by accident. The server of the add-on has to check it as well.
function paGuestReleased(view) {
  const info = paViews[view];
  if (!info || !info.v || info.v.guests !== 'ask') return true;
  const d = paDefs[info.addon], fn = d && d.provides && d.provides['guests.released'];
  return typeof fn === 'function' && paSafe(() => fn(view) === true, false);
}
// Wait until an add-on provides the service (its files load after the start of the app)
async function paWaitFor(name, ms) {
  const end = Date.now() + (ms || 5000);
  while (!paHas(name) && Date.now() < end) await new Promise(r => setTimeout(r, 200));
  return paHas(name);
}

/* ---------- extra pages of the outlook (js/outlook.js) ---------- */
function paOutlookKinds() {
  const out = [];
  Object.keys(paDefs).forEach(id => {
    const o = paDefs[id].outlook;
    // the kind of the page in English ("jahr" of an add-on not adapted to 2.0.2 → "year"); until 2.0.3 the field was called "art"
    const kind = o ? PINN_VOCAB.value('outlookLink', String(o.kind || o.art || '')) : '';
    if (!o || !paEntry(id) || !/^[a-z]{2,20}$/.test(kind) || kind === 'week' || kind === 'month') return;
    if (typeof o.render !== 'function' || typeof o.due !== 'function') return;
    out.push(Object.assign({ addon: id }, o, { kind: kind }));
  });
  return out;
}
function paOutlookKind(kind) { return paOutlookKinds().find(k => k.kind === kind) || null; }

/* ---------- bell entries recorded by add-ons (js/notices.js) ---------- */
// The notices of the bell carry "kind" since 2.0.0 ("art" before) - until 2.0.3 the entries of add-ons were looked up by "art" only
// and stayed hidden (fixed in 2.0.4).
function paBellKind(a) { return a ? (a.kind || a.art || '') : ''; }
function paBellType(kind) {
  for (const id of Object.keys(paDefs)) {
    const b = paDefs[id].bell;
    if (b && b[kind] && paEntry(id)) return Object.assign({ addon: id }, b[kind]);
  }
  return null;
}
// false = an entry of a type no switched-on add-on knows (e.g. the add-on is switched off): hidden
function paBellAllowed(a) {
  const b = paBellType(paBellKind(a));
  if (!b) return false;
  const view = b.view || (paViewOf(b.addon) || {}).id;
  if (view && (!isViewAllowed(view) || (typeof mlsHidden === 'function' && mlsHidden(view)))) return false;
  return paSafe(() => typeof b.allowed !== 'function' || !!b.allowed(a), false);
}
function paBellText(a, h) {
  const b = paBellType(paBellKind(a));
  return b && typeof b.text === 'function' ? paSafe(() => b.text(a, h), null) : null;
}
function paBellLink(a, q) {
  const b = paBellType(paBellKind(a));
  return b && typeof b.link === 'function' ? paSafe(() => b.link(a, q), '') : '';
}

window.pinnAddon = {
  version: 17,
  register: paRegister,
  isOn: (id) => !!paEntry(id),
  lang: paLang,
  text: paPick,
  name: paName,
  section: (id) => { const v = paViewOf(id); return v ? document.getElementById(paSectionId(v)) : null; },
  has: paHas,
  call: paCall,
  callAll: paCallAll,
  ready: () => paIsReady,
  // since 1.184.0 (interface version 7)
  settingsGroups: Object.freeze(['profile', 'appearance', 'start', 'notifications', 'family', 'everyday', 'tech', 'admin', 'help']),
  // since 1.189.0: opened from the page of an add-on, "back" (button, phone, browser) leads to that page again
  openSettings: (id) => paSafe(() => {
    if (!/^[A-Za-z][A-Za-z0-9_-]{1,60}$/.test(String(id || ''))) return false;
    const from = typeof currentView === 'string' && (paViewInfo(currentView) || currentView === 'family') ? currentView : '';
    let el = document.getElementById(id);
    if (!el && currentView !== 'settings') { setView('settings'); el = document.getElementById(id); }   // cards of add-ons appear with the page
    if (!el || !el.closest('#settingsView')) return false;
    if (currentView !== 'settings') setView('settings');
    if (from && typeof setmReturnTo === 'function') setmReturnTo(from);
    openSettingsCard(el);
    return true;
  }, false),
  backButton: () => paSafe(() => !!(window.pinnBack && window.pinnBack.isOn()), false),
};

/* ---------- pages (called by setView in js/views.js) ---------- */
function paViewInfo(view) { return paViews[view] || null; }
// Calendar page of an add-on (since 1.188.0, manifest client.view.calendar): the page is the calendar of pinn. (all its views),
// the add-on only draws a bar above it (#calHostBar) - view.show(bar) / view.hide(bar) like an own page.
let paCalHostCur = '';
function paIsCalendarView(view) { const i = paViews[view]; return !!(i && i.v && i.v.calendar); }
// The view a calendar page of an add-on opens with (view.calendarMode() -> 'day'|'week'|'month'|'year', since 1.190.0); '' = as before
function paCalHostMode(view) {
  const host = paIsCalendarView(view) ? paViews[view] : null;
  const d = host && paDefs[host.addon];
  if (!d || !d.view || typeof d.view.calendarMode !== 'function') return '';
  const m = paSafe(() => d.view.calendarMode());
  return ['day', 'week', 'month', 'year'].includes(m) ? m : '';
}
function paCalHostSync(view) {
  const bar = document.getElementById('calHostBar');
  const host = paIsCalendarView(view) ? paViews[view] : null;
  if (paCalHostCur && paCalHostCur !== (host ? view : '')) {
    const old = paViews[paCalHostCur], d = old && paDefs[old.addon];
    paSafe(() => { if (d && d.view && typeof d.view.hide === 'function') d.view.hide(bar); });
    paCalHostCur = '';
  }
  document.body.classList.toggle('cal-host', !!host);
  if (!bar) return;
  bar.classList.toggle('hidden', !host);
  if (!host) { bar.innerHTML = ''; delete bar.dataset.paWait; return; }
  paCalHostCur = view;
  const d = paDefs[host.addon];
  if (d && d.view && typeof d.view.show === 'function') paSafe(() => d.view.show(bar));
  else if (!bar.dataset.paWait) {
    bar.dataset.paWait = '1';
    bar.innerHTML = '<div class="pa-wait"><span class="pa-wait-ico">' + escapeHtml(host.v.icon || '🧩') + '</span><span>' + escapeHtml(tk('addon.loading')) + '</span></div>';
  }
}
function paHidePages(except) {
  Object.keys(paViews).forEach(viewId => {
    if (viewId === except) return;
    const info = paViews[viewId];
    const sec = document.getElementById(paSectionId(info.v));
    if (!sec || sec.classList.contains('hidden')) return;
    sec.classList.add('hidden');
    sec.classList.remove('flex', 'flex-col');
    const d = paDefs[info.addon];
    paSafe(() => { if (d && d.view && typeof d.view.hide === 'function') d.view.hide(sec); }, undefined, info.addon, 'view.hide');
  });
}
function paShowPage(view) {
  const info = paViews[view];
  if (!info) return false;
  const sec = document.getElementById(paSectionId(info.v));
  if (!sec) return false;
  sec.classList.remove('hidden');
  sec.classList.add('flex', 'flex-col');
  const d = paDefs[info.addon];
  if (d && d.view && typeof d.view.show === 'function') paSafe(() => d.view.show(sec), undefined, info.addon, 'view.show');
  else if (!sec.dataset.paWait) {
    // the files of the add-on are still on their way (or could not be loaded)
    sec.dataset.paWait = '1';
    sec.innerHTML = '<div class="pa-wait"><span class="pa-wait-ico">' + escapeHtml(info.v.icon || '🧩') + '</span><span>' + escapeHtml(tk('addon.loading')) + '</span></div>';
  }
  return true;
}
// "Continue where you left off" (js/resume.js): a page of an add-on that is not registered yet is opened as soon as it is
function paRememberResume(view) { if (paViews[view]) paPendingResume = view; }

/* ---------- overview tiles ---------- */
// Tiles get the id "<add-on>.<tile>" - or the id they had while they were part of the core (legacyId)
// (since 2.0.2 always in the English form: a legacyId of the core and the former ID of the add-on are converted)
function paTileId(def, t) { return PINN_VOCAB.value('tile', t.legacyId && /^[a-z][a-z0-9]{1,30}$/.test(String(t.legacyId)) ? String(t.legacyId) : def.id + '.' + t.id); }
// Does the tile id belong to an add-on? (js/overview.js)
function paIsAddonTile(id) {
  id = String(id || '');
  if (id.indexOf('.') > 0) return true;
  return Object.keys(paDefs).some(aid => (paDefs[aid].tiles || []).some(t => t && paTileId(paDefs[aid], t) === id));
}
function paRegisterTiles(def) {
  (Array.isArray(def.tiles) ? def.tiles : []).forEach(t => {
    if (!t || !/^[a-z][a-z0-9]{0,20}$/.test(String(t.id || ''))) return;
    const id = paTileId(def, t);
    const secId = 'paTile_' + def.id + '_' + t.id;
    if (!OVERVIEW_TILES.some(x => x.id === id)) {
      OVERVIEW_TILES.push({ id: id, addon: def.id, icon: t.icon || '🧩', big: !!t.big,
        get label() { return paSafe(() => String(t.label()), def.id); }, get hint() { return paSafe(() => String(t.hint ? t.hint() : ''), ''); } });
      OVERVIEW_DEFAULT_ORDER.push(id);
      OVERVIEW_SECTION_IDS[id] = secId;
      if (!overviewOrder.includes(id)) overviewOrder.push(id);
    }
    if (!document.getElementById(secId)) {
      const grid = document.getElementById('mainGrid');
      if (!grid) return;
      const sec = document.createElement('section');
      sec.id = secId;
      sec.className = 'hidden min-h-0 flex flex-col bg-white/40 border-ink/10 pa-tile';
      sec.innerHTML = '<div class="px-6 pt-4 pb-4 min-h-0 overflow-y-auto"><div class="flex items-center justify-between gap-3 mb-2"><h2 class="font-head text-lg pa-tile-title"></h2>'
        + '<button type="button" class="pa-tile-open text-xs text-ink/50 hover:text-pine transition whitespace-nowrap hidden"></button></div><div class="pa-tile-body"></div></div>';
      grid.appendChild(sec);
      const open = sec.querySelector('.pa-tile-open');
      open.addEventListener('click', () => { const v = paViewOf(def.id); if (v) setView(v.id); });
    }
  });
}
function paTileDef(id) {
  id = String(id || '');
  for (const aid of Object.keys(paDefs)) {
    const def = paDefs[aid];
    const t = (def.tiles || []).find(x => x && paTileId(def, x) === id);
    if (t) return paEntry(aid) ? { def: def, t: t } : null;
  }
  return null;
}
// Can the tile of an add-on appear? (called by overviewTileAvailable in js/overview.js)
function paTileAvailable(id) {
  const x = paTileDef(id);
  if (!x || !x.t) return false;
  const v = paViewOf(x.def.id);
  if (v && (!isViewAllowed(v.id) || (typeof mlsHidden === 'function' && mlsHidden(v.id)))) return false;
  return paSafe(() => typeof x.t.available !== 'function' || !!x.t.available(), false);
}
function paRenderTiles() {
  Object.keys(paDefs).forEach(aid => {
    const def = paDefs[aid];
    (def.tiles || []).forEach(t => {
      const sec = t && document.getElementById('paTile_' + aid + '_' + t.id);
      if (!sec) return;
      sec.querySelector('.pa-tile-title').textContent = paSafe(() => String(t.label()), aid);
      const open = sec.querySelector('.pa-tile-open');
      open.textContent = tk('overview.viewAll');
      open.classList.toggle('hidden', !paViewOf(aid));
      if (sec.classList.contains('hidden')) return;
      paSafe(() => t.render(sec.querySelector('.pa-tile-body')), undefined, aid, 'tile ' + t.id);
    });
  });
}

/* ---------- shortcuts ---------- */
function paRegisterShortcuts(def) {
  const list = Array.isArray(def.shortcuts) ? def.shortcuts : [];
  if (!list.length) return;
  list.forEach(s => {
    if (!s || !/^[a-z][a-z0-9]{0,20}$/.test(String(s.id || ''))) return;
    const id = PINN_VOCAB.value('shortcut', s.legacyId && /^[a-z][a-z0-9]{1,30}$/.test(String(s.legacyId)) ? String(s.legacyId) : def.id + '.' + s.id);
    if (KZ_APPS.some(a => a.id === id)) return;
    const v = paViewOf(def.id);
    // group: one of the groups of pinn. (e.g. "everyday"), otherwise the group "Add-ons"
    const group = s.group && KZ_GROUPS.includes(s.group) && s.group !== 'addons' ? s.group : 'addons';
    if (group === 'addons' && !KZ_GROUPS.includes('addons')) KZ_GROUPS.push('addons');
    const app = { id: id, addon: def.id, group: group, c: Array.isArray(s.c) && s.c.length === 2 ? s.c : ['#8A9BA8', '#4E5D6A'], g: String(s.g || '<circle cx="12" cy="12" r="7"/>'),
      view: s.view ? viewNew(s.view) : (v ? v.id : 'overview'), label: s.label, run: s.run, available: s.available, sheet: s.sheet, sheetWire: s.sheetWire,
      badge: typeof s.badge === 'function' ? s.badge : null, open: typeof s.open === 'function' ? s.open : null, notGuest: s.guests === false };
    // with the apps of its group (the tile and Settings → Shortcuts follow the order of KZ_APPS, since 1.178.0)
    const gi = KZ_GROUPS.indexOf(group);
    let at = KZ_APPS.length;
    if (group !== 'addons') { const k = KZ_APPS.findIndex(a => KZ_GROUPS.indexOf(a.group) > gi); if (k >= 0) at = k; }
    KZ_APPS.splice(at, 0, app);
  });
}
// Locked-for-guests rules and the label of shortcuts of add-ons (used by js/shortcuts.js)
function paShortcutOk(a) {
  if (!a.addon) return true;
  if (!paEntry(a.addon)) return false;
  return paSafe(() => typeof a.available !== 'function' || !!a.available(), false);
}

/* ---------- search, bell, tasks, links, export ---------- */
function paSearch(words, q) {
  const out = [];
  Object.keys(paDefs).forEach(aid => {
    const def = paDefs[aid];
    if (typeof def.search !== 'function' || !paEntry(aid)) return;
    const v = paViewOf(aid);
    if (v && (!isViewAllowed(v.id) || (typeof mlsHidden === 'function' && mlsHidden(v.id)))) return;
    paSafe(() => (def.search(words, q) || []).slice(0, 8).forEach(h => {
      if (!h || !h.title || typeof h.run !== 'function') return;
      out.push({ addon: aid, icon: h.icon || (v && v.icon) || '🧩', title: String(h.title), sub: String(h.sub || paName(aid)), hay: String(h.hay || ''), run: h.run });
    }), undefined, aid, 'search');
  });
  return out;
}
function paNotices() {
  const hidden = paReadLs(PA_LS_NOTICES, {});
  const out = [];
  Object.keys(paDefs).forEach(aid => {
    const def = paDefs[aid];
    if (typeof def.notices !== 'function' || !paEntry(aid)) return;
    const v = paViewOf(aid);
    if (v && (!isViewAllowed(v.id) || (typeof mlsHidden === 'function' && mlsHidden(v.id)))) return;
    paSafe(() => (def.notices() || []).slice(0, 10).forEach(n => {
      if (!n || !n.key || !n.title) return;
      const key = aid + ':' + String(n.key).slice(0, 80);
      if (hidden[key]) return;
      out.push({ key: key, addon: aid, icon: n.icon || (v && v.icon) || '🧩', title: String(n.title), text: String(n.text || ''), when: Number(n.when) || 0, run: n.run });
    }), undefined, aid, 'notices');
  });
  return out.sort((a, b) => b.when - a.when);
}
function paNoticeDismiss(key) {
  const hidden = paReadLs(PA_LS_NOTICES, {});
  hidden[key] = Date.now();
  const keys = Object.keys(hidden).sort((a, b) => hidden[b] - hidden[a]).slice(0, 200);
  const keep = {};
  keys.forEach(k => { keep[k] = hidden[k]; });
  paWriteLs(PA_LS_NOTICES, keep);
}
function paNoticeOpen(key) {
  const n = paNotices().find(x => x.key === key);
  if (n && typeof n.run === 'function') paSafe(() => n.run());
}
function paTaskAction(task) {
  for (const aid of Object.keys(paDefs)) {
    const def = paDefs[aid];
    if (typeof def.taskAction !== 'function' || !paEntry(aid)) continue;
    const a = paSafe(() => def.taskAction(task), null, aid, 'taskAction');
    if (a && typeof a.run === 'function') return a;
  }
  return null;
}
// A link of a push, the bell or a widget for an add-on (called by ntOpenLink in js/notices.js)
function paOpenLink(params) {
  for (const e of paList) {
    const links = (e.client && e.client.links) || [];
    if (!links.some(p => params.get(p))) continue;
    const def = paDefs[e.id];
    if (def && typeof def.link === 'function') return paSafe(() => !!def.link(params), false);
    const v = e.client.view;
    if (paViewOk(v)) { setView(v.id); return true; }
  }
  return false;
}
// Address parameters of the add-ons (js/resume.js: they open a place themselves)
function paLinkParams() {
  const out = [];
  paList.forEach(e => ((e.client && e.client.links) || []).forEach(p => out.push(p)));
  return out;
}
function paExportLabel(name) {
  for (const aid of Object.keys(paDefs)) {
    const map = paDefs[aid].exportLabels;
    if (map && typeof map[name] === 'function') { const l = paSafe(() => String(map[name]()), ''); if (l) return l; }
  }
  return '';
}

/* ---------- help ---------- */
function paRegisterHelp(def) {
  const h = def.help;
  if (!h || typeof h.title !== 'function') return;
  const id = 'addon-' + def.id;
  if (HLP_CHAPTERS.some(c => c.id === id)) return;
  const v = paViewOf(def.id);
  const at = HLP_CHAPTERS.findIndex(c => c.id === 'search');
  const chapter = { id: id, view: v ? v.id : null, icon: h.icon || (v && v.icon) || '🧩', addon: def.id, title: h.title, quick: h.quick, detail: h.detail };
  HLP_CHAPTERS.splice(at >= 0 ? at : HLP_CHAPTERS.length, 0, chapter);
}

/* ---------- own cards of the add-ons in the settings ---------- */
function paRenderSettingsCards() {
  const help = document.getElementById('settingsHelpAccordion');
  if (!help || !help.parentNode) return;
  const admin = paSafe(() => isCurrentUserAdmin(), false);
  const full = paSafe(() => settingsFullAccess(), true);
  const want = {};
  Object.keys(paDefs).forEach(aid => {
    const def = paDefs[aid];
    if (!paEntry(aid) || !Array.isArray(def.settings)) return;
    const v = paViewOf(aid);
    if (v && !isViewAllowed(v.id)) return;
    def.settings.forEach(c => {
      if (!c || !/^[a-z][a-z0-9]{0,20}$/.test(String(c.id || '')) || typeof c.render !== 'function') return;
      if (!full || (c.admin && !admin)) return;
      const id = 'paSet_' + aid + '_' + c.id;
      want[id] = true;
      let det = document.getElementById(id);
      if (!det) {
        det = document.createElement('details');
        det.id = id;
        det.className = 'settings-accordion set-card pa-set-card';
        det.dataset.addon = aid;
        det.innerHTML = '<summary class="set-sum"><span class="set-ico"></span><span class="set-head"><span class="sa-title"></span><small></small></span>'
          + '<svg class="accordion-chevron w-3.5 h-3.5 text-ink/30 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"></polyline></svg></summary>'
          + '<div class="set-body"></div>';
        const prev = c.after && /^[A-Za-z][A-Za-z0-9_-]{1,60}$/.test(String(c.after)) ? document.getElementById(c.after) : null;
        if (prev && prev.parentNode === help.parentNode) prev.parentNode.insertBefore(det, prev.nextSibling);
        else help.parentNode.insertBefore(det, help);
        det.addEventListener('toggle', () => { if (det.open) paSafe(() => c.render(det.querySelector('.set-body')), undefined, aid, 'settings ' + c.id); });
      }
      det.querySelector('.set-ico').textContent = c.icon || (v && v.icon) || '🧩';
      det.querySelector('.sa-title').textContent = paSafe(() => String(c.title()), aid);
      det.querySelector('.set-head small').textContent = paSafe(() => String(c.subtitle ? c.subtitle() : paName(aid)), '');
      // where the card stands in the menu of the settings page (interface version 7, js/settingsmenu.js) - only plain text
      det.dataset.setGroup = /^[a-z]{2,20}$/.test(String(c.group || '')) ? PINN_VOCAB.value('settingsGroup', String(c.group)) : '';
      det.dataset.setSection = paSafe(() => String((typeof c.section === 'function' ? c.section() : c.section) || ''), '').slice(0, 60);
      det.dataset.setKeywords = (Array.isArray(c.keywords) ? c.keywords : []).map(k => String(k)).join(' ').slice(0, 300);
      det.dataset.setAdmin = c.admin ? '1' : '';
      if (det.open) paSafe(() => c.render(det.querySelector('.set-body')), undefined, aid, 'settings ' + c.id);
    });
  });
  document.querySelectorAll('details.pa-set-card').forEach(d => { if (!want[d.id]) d.remove(); });
  if (typeof setmRefresh === 'function' && currentView === 'settings') paSafe(() => setmRefresh());
}

/* ---------- start ---------- */
(function paStart() {
  const c = paReadLs(PA_LS, null);
  const cached = c && (Array.isArray(c.list) ? c.list : c.liste);   // the device cache of an older version has "liste"
  if (Array.isArray(cached)) { paList = paSplit(paCleanList(cached)); paList.forEach(paDeclare); }
  const go = () => { paFetch(); };
  if (document.readyState === 'complete') setTimeout(go, 0); else window.addEventListener('load', () => setTimeout(go, 0));
  // back online after a while: the list may have changed (an admin switched an add-on on or off)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - paFetchedAt > 10 * 60000) paFetch(); });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('extensions');
