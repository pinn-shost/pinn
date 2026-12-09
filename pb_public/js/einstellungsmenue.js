/* pinn. – The settings page: menu with groups, sub headings and a search (js/einstellungsmenue.js, since 1.184.0)
   Taken over into the core from the add-on "Einstellungen+" that a user of pinn. built and shared (thank you).
   The page lays a new surface over the cards of the settings: every entry of the menu shows the REAL card of pinn. (or the part
   of it that belongs to the entry). Nothing is rebuilt or moved - the cards stay where they are and are only shown or hidden by
   classes, so every function, right and the child lock keep working.
   - Groups and entries: SETM_GROUPS below; an entry names a card (selector) and optionally a part of it. Parts are marked in
     the HTML with data-set-part="<name> …" (src/teile/seiten/einstellungen.html); a part is every element that carries its name.
   - Add-ons: their cards (settings[] of the interface, js/erweiterungen.js) say where they belong with group (one of
     SETM_GROUP_IDS), section (sub heading) and keywords (search). Cards without a valid group stand in "More add-ons".
   - An entry is offered only while its card (and its part) is not hidden by pinn. itself (rights, add-on off, device).
   - Guests (no full settings) only see the card "Logged in as", as before.
   - openSettingsCard(target) (js/einstellungen.js) opens the matching entry; the global search uses setmSearchItems().
   - Levels (group, card, search) are levels of the back button (js/zuruecktaste.js).
   Texts from the user (search) are only compared as plain text and only ever written with textContent. */

const SETM_GROUP_IDS = ['profil', 'aussehen', 'start', 'mitteilungen', 'familie', 'alltag', 'haus', 'verwaltung', 'hilfe'];
// Public add-ons from before interface version 7 that cannot say their group yet
const SETM_ADDON_HOME = { sprache: 'haus' };
const SETM_NARROW = '(max-width: 719.98px)'; // as in css/einstellungsmenue.css

// [id, icon, text key, [[sub heading key, [[name key, selector, options]]]]]
// options: part = only this part of the card, click = button pressed after opening, own = own row in the list (see SETM_OWN),
//          admin = marked for admins, stop = selector up to which the part counts as visible (parts inside a box that pinn. hides
//          as a whole, e.g. the notification options while notifications are off), device = also show the part "geraet" while
//          the notifications of this device are off
const SETM_DISPLAY = '[data-tk="settings.display.title"]', SETM_MEMBERS = '[data-tk="settings.members.title"]';
const SETM_TASKS = '[data-tk="settings.tasks.title"]', SETM_PUSH = '#pushSection', SETM_CAL = '#settingsCalendarAccordion';
const SETM_LANG = '#settingsLanguageAccordion', SETM_SHORT = '#settingsShortcutsAccordion', SETM_SHOP = '#settingsShoppingAccordion';
const SETM_LOCK = '#settingsLockAccordion', SETM_SYS = '#settingsSystemAccordion';
const SETM_PUSH_OPT = { stop: '#pushSettingsBox', device: true };
const SETM_GROUPS = [
  ['profil', '👤', 'setm.g.profile', [
    ['setm.s.account', [
      ['account.changePassword', '#accountCard', { part: 'konto', click: '#openChangePasswordBtn' }],
      ['devices.title', '#devicesSection'],
      ['common.logOut', '#accountCard', { part: 'konto' }],
    ]],
    ['setm.s.lock', [
      ['setm.e.pin', SETM_LOCK, { part: 'pin' }],
      ['lockc.appTitle', SETM_LOCK, { part: 'appsperre' }],
      ['mlock.title', SETM_LOCK, { part: 'menuesperre' }],
    ]],
  ]],
  ['aussehen', '🎨', 'settings.display.title', [
    ['setm.s.dark', [
      ['settings.display.darkMode', SETM_DISPLAY, { part: 'dunkel', own: 'dunkel' }],
    ]],
    ['setm.s.colors', [
      ['settings.display.customColors', SETM_DISPLAY, { part: 'farben' }],
      ['setm.e.seasons', '#seasonDetails'],
      ['settings.tasks.animation', SETM_TASKS, { part: 'animation' }],
      ['sr.title', '#settingsStreakAccordion'],
    ]],
    ['setm.s.view', [
      ['settings.display.defaultView', SETM_DISPLAY, { part: 'ansicht' }],
      ['navbar.title', '#settingsNavBarAccordion'],
    ]],
    ['settings.region.title', [
      ['settings.region.language', SETM_LANG, { part: 'sprache' }],
      ['setm.e.region', SETM_LANG, { part: 'region' }],
    ]],
  ]],
  ['start', '🏠', 'setm.g.start', [
    ['settings.overview.title', [
      ['settings.overview.subtitle', '[data-tk="settings.overview.title"]'],
    ]],
    ['settings.shortcuts.title', [
      ['setm.e.kzApps', SETM_SHORT, { part: 'kzapps' }],
      ['setm.e.kzLayout', SETM_SHORT, { part: 'kzreihen' }],
    ]],
  ]],
  ['mitteilungen', '🔔', 'account.push.title', [
    ['setm.s.device', [
      ['setm.e.pushDevice', SETM_PUSH, { part: 'geraet' }],
    ]],
    ['setm.s.eventsTasks', [
      ['setm.e.pushEvents', SETM_PUSH, Object.assign({ part: 'termine' }, SETM_PUSH_OPT)],
      ['setm.e.pushAssign', SETM_PUSH, Object.assign({ part: 'zuweisungen' }, SETM_PUSH_OPT)],
      ['account.push.completedTitle', SETM_PUSH, Object.assign({ part: 'aufgaben' }, SETM_PUSH_OPT)],
    ]],
    ['setm.s.messages', [
      ['nav.board', SETM_PUSH, Object.assign({ part: 'pinnwand' }, SETM_PUSH_OPT)],
      ['nav.chat', SETM_PUSH, Object.assign({ part: 'chat' }, SETM_PUSH_OPT)],
    ]],
    ['setm.s.household', [
      ['account.push.wasteTitle', SETM_PUSH, Object.assign({ part: 'muell' }, SETM_PUSH_OPT)],
      ['setm.e.pushPantry', SETM_PUSH, Object.assign({ part: 'vorrat' }, SETM_PUSH_OPT)],
    ]],
    ['setm.s.outlook', [
      ['settings.outlook.title', '#settingsAusblickAccordion'],
      ['setm.e.pushUpdates', SETM_PUSH, Object.assign({ part: 'updates' }, SETM_PUSH_OPT)],
    ]],
  ]],
  ['familie', '👨‍👩‍👧', 'setm.g.family', [
    ['setm.s.people', [
      ['settings.members.title', SETM_MEMBERS, { part: 'mitglieder' }],
      ['setm.e.household', SETM_MEMBERS, { part: 'wohnform' }],
    ]],
    ['settings.home.title', [
      ['setm.e.address', '#homeSettingsAccordion'],
    ]],
  ]],
  ['alltag', '📅', 'setm.g.daily', [
    ['settings.calendar.title', [
      ['setm.e.calAccounts', SETM_CAL, { part: 'kalender' }],
      ['settings.holidays.title', SETM_CAL, { part: 'feiertage' }],
      ['settings.waste.title', SETM_CAL, { part: 'muellkalender' }],
      ['settings.birthdays.title', SETM_CAL, { part: 'geburtstage' }],
    ]],
    ['settings.shopping.title', [
      ['settings.shopping.mainShop', SETM_SHOP, { part: 'stammladen' }],
      ['settings.shopping.specialLists', SETM_SHOP, { part: 'sonderlisten' }],
      ['settings.shopping.categories', SETM_SHOP, { part: 'kategorien' }],
    ]],
    ['settings.tasks.title', [
      ['settings.tasks.householdTasks', SETM_TASKS, { part: 'haushalt' }],
      ['settings.tasks.cleanup', SETM_TASKS, { part: 'aufraeumen' }],
    ]],
  ]],
  ['haus', '💡', 'setm.g.tech', [
    ['settings.smartHome.title', [
      ['setm.e.smartDevices', '#settingsSmartHomeAccordion'],
      ['security.title', '#settingsSecurityAccordion', { admin: true }],
    ]],
  ]],
  ['verwaltung', '🛠️', 'setm.g.admin', [
    ['setm.s.people', [
      ['account.profiles.title', '#settingsProfilesNest', { admin: true }],
      ['guests.title', '#guestMenuWrap', { admin: true }],
    ]],
    ['dashc.title', [
      ['account.dashDevices.title', '#dashDevicesNest', { admin: true }],
      ['account.dashBg.title', '#dashBgWrap', { admin: true }],
      ['account.dashCount.title', '#dashCountWrap', { admin: true }],
      ['dashw.title', '#dashWasteWrap', { admin: true }],
    ]],
    ['setm.s.extensions', [
      ['addon.card.title', '#settingsAddonsAccordion', { admin: true }],
    ]],
    ['settings.system.title', [
      ['settings.system.sync', SETM_SYS, { admin: true, part: 'sync' }],
      ['setm.e.updates', SETM_SYS, { admin: true, part: 'version' }],
      ['settings.system.backups', SETM_SYS, { admin: true, part: 'sicherungen' }],
      ['settings.system.errorLog', SETM_SYS, { admin: true, part: 'protokoll' }],
      ['sys.access.title', SETM_SYS, { admin: true, part: 'netz' }],
      ['settings.system.data', SETM_SYS, { admin: true, part: 'daten' }],
    ]],
  ]],
  ['hilfe', '❓', 'setm.g.help', [
    ['help.title', [
      ['help.settings.title', '#settingsHelpAccordion'],
    ]],
    ['setm.s.about', [
      ['', '#settingsGithubAccordion', { name: 'GitHub' }],
    ]],
  ]],
];

let setmSelected = '';   // group shown
let setmDetail = null;   // { name, card, el, part, device } - the card of pinn. shown right now
let setmQuery = '';
let setmLastView = '';
let setmReturn = '';     // page of an add-on that opened a card (pinnAddon.openSettings): "back" leads there again (since 1.189.0)

const setmById = (id) => document.getElementById(id);
const setmView = () => setmById('settingsView');
const setmIn = (sel) => { const r = setmView(); try { return r ? r.querySelector(sel) : null; } catch (e) { return null; } };
function setmFull() { try { return settingsFullAccess(); } catch (e) { return false; } }
function setmActive() { const v = setmView(); return !!v && v.classList.contains('setm-on'); }
function setmNarrow() { try { return window.matchMedia(SETM_NARROW).matches; } catch (e) { return true; } }
function setmChildLocked() { try { return childLockActive(); } catch (e) { return false; } }
function setmMake(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
function setmButton(cls, run) {
  const b = setmMake('button', cls);
  b.type = 'button';
  b.addEventListener('click', run);
  return b;
}
// plain text for comparing: lower case, without accents
function setmFold(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/* ---------- parts of a card ---------- */
function setmPartNodes(card, part) {
  if (!card || !part) return [];
  const hits = Array.from(card.querySelectorAll('[data-set-part]'))
    .filter(n => n.getAttribute('data-set-part').split(/\s+/).includes(part));
  return hits.filter(n => !hits.some(o => o !== n && o.contains(n))); // only the outermost
}
function setmNodesOf(t) {
  let nodes = setmPartNodes(t.card, t.part);
  // notifications switched off on this device: every part shows how to switch them on
  if (t.device) {
    const box = t.card.querySelector('#pushSettingsBox');
    if (box && box.classList.contains('hidden')) nodes = setmPartNodes(t.card, 'geraet').concat(nodes);
  }
  return nodes;
}

/* ---------- what may be shown ---------- */
const setmCardOf = (el) => el.closest('#accountCard, details');
// hidden by pinn. itself (rights, add-on off, not available on this device), checked from el up to (not including) stop
function setmHidden(el, stop) {
  for (let d = el; d && d !== stop && d.id !== 'settingsView'; d = d.parentElement) {
    if (d.classList.contains('hidden') || d.classList.contains('pa-off') || getComputedStyle(d).display === 'none') return true;
  }
  return false;
}
function setmTarget(sel, o) {
  const el = setmIn(sel);
  const card = el && setmCardOf(el);
  if (!card || setmHidden(card)) return null;
  const t = { el: el, card: card, click: o.click, part: o.part, device: !!o.device };
  if (o.part) {
    const nodes = setmPartNodes(card, o.part);
    const stop = o.stop ? card.querySelector(o.stop) : null;
    if (!nodes.length || nodes.every(n => setmHidden(n, stop || card))) return null;
  }
  return t;
}
function setmNameOf(key, o) {
  if (o && o.name) return o.name;
  try { return tk(key); } catch (e) { return key; }
}
function setmCardTitle(card) {
  const t = card.querySelector(':scope > summary .sa-title') || card.querySelector('.sa-title');
  return t ? t.textContent.trim() : '';
}
function setmGroupIcon(id, icon) {
  if (id === 'familie') { try { return PINN_I18N.famIcon(); } catch (e) { /* the default */ } }
  return icon;
}

// The groups with everything this profile may open right now (looked up without the hiding of the new surface)
function setmBuildMenu() {
  const v = setmView();
  if (!v) return [];
  const on = v.classList.contains('setm-on');
  v.classList.remove('setm-on');
  try { return setmCollect(); } finally { if (on) v.classList.add('setm-on'); }
}
function setmCollect() {
  const used = [];
  const groups = SETM_GROUPS.map(([id, icon, key, sections]) => ({
    id: id, icon: setmGroupIcon(id, icon), label: setmNameOf(key),
    sections: sections.map(([title, entries]) => ({
      title: setmNameOf(title),
      entries: entries.map(([name, sel, opts]) => {
        const o = opts || {}, t = setmTarget(sel, o);
        if (!t) return null;
        used.push(t.card);
        return { name: setmNameOf(name, o), admin: !!o.admin, own: o.own, keywords: '', target: t };
      }).filter(Boolean),
    })),
  }));
  // cards of the add-ons: in the group they ask for, otherwise in "More add-ons" - nothing may get lost
  const more = { id: 'weitere', icon: '🧩', label: setmNameOf('setm.g.more'), sections: [] };
  Array.from(document.querySelectorAll('#settingsView details.pa-set-card')).forEach(card => {
    if (used.includes(card) || setmHidden(card)) return;
    const name = setmCardTitle(card);
    if (!name) return;
    const want = card.dataset.setGroup || SETM_ADDON_HOME[card.dataset.addon] || '';
    const g = SETM_GROUP_IDS.includes(want) ? groups.find(x => x.id === want) : more;
    const title = (card.dataset.setSection || '').trim() || (g === more ? (setmNameOf('addon.card.title')) : name);
    let s = g.sections.find(x => x.title === title);
    if (!s) { s = { title: title, entries: [] }; g.sections.push(s); }
    const small = card.querySelector(':scope > summary .set-head small');
    s.entries.push({
      name: name, admin: card.dataset.setAdmin === '1', keywords: (card.dataset.setKeywords || '') + ' ' + (small ? small.textContent : ''),
      target: { el: card, card: card },
    });
  });
  groups.push(more);
  return groups.map(g => Object.assign(g, { sections: g.sections.filter(x => x.entries.length) })).filter(g => g.sections.length);
}

/* ---------- own rows in the list: they call the functions of pinn., which also save ---------- */
function setmDarkRow(e, hint) {
  const box = setmMake('div', 'setm-own set-card');
  const top = setmMake('label', 'setm-line');
  const head = setmMake('span', 'setm-text');
  head.appendChild(setmMake('span', 'setm-name', e.name));
  if (hint) head.appendChild(setmMake('small', '', hint));
  top.appendChild(head);
  const sw = setmMake('span', 'relative inline-block w-11 h-6');
  const input = setmMake('input', 'setm-dark-on peer sr-only');
  input.type = 'checkbox';
  sw.appendChild(input);
  sw.appendChild(setmMake('span', 'absolute inset-0 rounded-full bg-ink/20 peer-checked:bg-pine transition'));
  sw.appendChild(setmMake('span', 'absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white transition peer-checked:translate-x-5'));
  top.appendChild(sw);
  box.appendChild(top);

  const auto = setmMake('label', 'setm-line');
  auto.appendChild(setmMake('span', 'setm-text', tk('settings.display.darkAuto')));
  const select = setmMake('select', 'setm-dark-auto rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm');
  // the choices (and their texts) are those of the card
  Array.from(setmIn('#darkAutoSelect').options).forEach(o => select.appendChild(new Option(o.textContent, o.value)));
  auto.appendChild(select);
  box.appendChild(auto);

  const times = setmMake('div', 'setm-dark-times setm-line setm-times');
  [['settings.display.darkFrom', 'setm-dark-from'], ['settings.display.darkTo', 'setm-dark-to']].forEach(([key, cls]) => {
    const l = setmMake('label', 'setm-time');
    l.appendChild(setmMake('span', '', tk(key)));
    const i = setmMake('input', cls + ' rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm');
    i.type = 'time';
    l.appendChild(i);
    times.appendChild(l);
  });
  box.appendChild(times);
  box.appendChild(setmMake('p', 'setm-dark-hint setm-note'));
  if (setmChildLocked()) box.appendChild(setmMake('p', 'setm-note', tk('setm.viewOnly')));

  input.addEventListener('change', (ev) => { if (!setmChildLocked()) setDarkMode(ev.target.checked); setmDarkSync(box); });
  // automatic mode: hand the values to the fields of the card and let pinn. take them over from there
  const changed = () => {
    if (!setmChildLocked()) {
      setmIn('#darkAutoSelect').value = select.value;
      setmIn('#darkFromInput').value = box.querySelector('.setm-dark-from').value;
      setmIn('#darkToInput').value = box.querySelector('.setm-dark-to').value;
      darkAutoChanged();
    }
    setmDarkSync(box);
  };
  box.querySelectorAll('select, input[type=time]').forEach(el => el.addEventListener('change', changed));
  setmDarkSync(box);
  return box;
}
// shows the current state of pinn.
function setmDarkSync(box) {
  darkAutoSyncInputs();
  box.querySelector('.setm-dark-on').checked = document.documentElement.classList.contains('dark');
  const card = setmIn('#darkModeToggle');
  if (card) card.checked = document.documentElement.classList.contains('dark');
  box.querySelector('.setm-dark-auto').value = darkAuto;
  box.querySelector('.setm-dark-from').value = darkFrom;
  box.querySelector('.setm-dark-to').value = darkTo;
  box.querySelector('.setm-dark-times').hidden = setmIn('#darkAutoTimes').classList.contains('hidden');
  const hint = setmIn('#darkAutoHint'), mine = box.querySelector('.setm-dark-hint');
  mine.textContent = hint.textContent;
  mine.hidden = hint.classList.contains('hidden');
  box.querySelectorAll('input, select').forEach(el => { el.disabled = setmChildLocked(); });
}
// Own rows only while the functions of pinn. they rely on exist; otherwise the entry opens the card
const SETM_OWN = {
  dunkel: {
    ok: () => typeof setDarkMode === 'function' && typeof darkAutoChanged === 'function' && typeof darkAutoSyncInputs === 'function'
      && !!(setmIn('#darkAutoSelect') && setmIn('#darkFromInput') && setmIn('#darkToInput') && setmIn('#darkAutoTimes') && setmIn('#darkAutoHint')),
    row: setmDarkRow,
  },
};

/* ---------- showing one card (or a part of it) ---------- */
function setmUnmark() {
  document.querySelectorAll('#settingsView .setm-show, #settingsView .setm-path, #settingsView .setm-cut, #settingsView .setm-keep')
    .forEach(el => el.classList.remove('setm-show', 'setm-path', 'setm-cut', 'setm-keep'));
}
// The card itself and the way from the card list down to it
function setmMark(t) {
  setmUnmark();
  const card = t.card;
  card.classList.add('setm-show');
  if (card.tagName === 'DETAILS') card.open = true;
  for (let d = card.parentElement; d && !d.classList.contains('set-pane'); d = d.parentElement) {
    d.classList.add('setm-path');
    if (d.tagName === 'DETAILS') d.open = true;
  }
  setmNodesOf(t).forEach(n => {
    n.classList.add('setm-keep');
    for (let d = n.parentElement; d && card.contains(d); d = d.parentElement) d.classList.add('setm-cut');
  });
}
function setmCloseCards() { const v = setmView(); if (v) v.querySelectorAll('details[open]').forEach(d => { d.open = false; }); }
function setmScrollTop() { const s = setmById('settingsScroll'); if (s) s.scrollTop = 0; }

function setmOpenDetail(name, t) {
  setmCloseCards();
  const el = t.part ? t.card : t.el; // a cut card starts at the top
  setmDetail = { name: name, card: t.card, el: el, part: t.part, device: t.device };
  setmClearSearch();
  setmRender();
  setmScrollTop();
  // pinn. may scroll an opened card by itself - afterwards go to the wanted element, or back to the very top
  setTimeout(() => {
    if (!setmDetail || setmDetail.el !== el) return;
    if (el !== t.card && el.getClientRects().length) el.scrollIntoView({ block: 'start' });
    else setmScrollTop();
  }, 350);
  if (t.click) { const b = setmIn(t.click); if (b) b.click(); }
}
function setmBack() {
  if (setmDetail && setmReturn) {
    const v = setmReturn;
    setmReturn = '';
    setmDetail = null; setmCloseCards();
    setView(v);
    return;
  }
  if (setmDetail) { setmDetail = null; setmCloseCards(); }
  else if (setmQuery.trim()) { /* only the search is closed */ }
  else setmSelected = '';
  setmClearSearch();
  setmRender();
}
function setmHome() {
  setmDetail = null; setmSelected = ''; setmClearSearch(); setmReturn = '';
  if (setmActive()) { setmCloseCards(); setmRender(); setmScrollTop(); }
}

function setmEntryRow(e, hint) {
  const own = e.own && SETM_OWN[e.own];
  if (own) { try { if (own.ok()) return own.row(e, hint); } catch (err) { /* fall back to the plain entry */ } }
  const row = setmButton('setm-row set-card', () => setmOpenDetail(e.name, e.target));
  const head = setmMake('span', 'setm-text');
  const name = setmMake('span', 'setm-name', e.name);
  if (e.admin) {
    const lock = setmMake('span', 'setm-admin', '🔒');
    lock.title = tk('setm.adminOnly');
    name.appendChild(lock);
  }
  head.appendChild(name);
  if (hint) head.appendChild(setmMake('small', '', hint));
  row.appendChild(head);
  row.appendChild(setmMake('span', 'setm-arrow', '›'));
  return row;
}
function setmTextOf(t) {
  const n = t.part ? setmNodesOf(t) : [];
  return (n.length ? n : [t.card]).map(x => x.textContent).join(' ').replace(/\s+/g, ' ');
}
// All entries in one list with their way (group › sub heading)
function setmAll(groups) {
  const all = [];
  groups.forEach(g => g.sections.forEach(x => x.entries.forEach(e => all.push({ gid: g.id, path: g.label + ' › ' + x.title, e: e }))));
  return all;
}
// Matches of the names first; only without any, entries whose content contains the words
function setmSearch(groups, q) {
  const words = setmFold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (text) => { const f = setmFold(text); return words.every(w => f.includes(w)); };
  const all = setmAll(groups);
  const byName = all.filter(a => has(a.path + ' ' + a.e.name + ' ' + (a.e.keywords || '')));
  return byName.length ? byName : all.filter(a => has(setmTextOf(a.e.target)));
}

function setmRender() {
  const v = setmView();
  if (!v) return;
  const full = setmFull();
  v.classList.toggle('setm-on', full);
  if (!full) { setmUnmark(); v.classList.remove('setm-open'); return; }
  const nav = setmById('setmNav'), list = setmById('setmList');
  if (!nav || !list) return;
  if (setmDetail && !setmDetail.card.isConnected) setmDetail = null; // e.g. the add-on of this card was switched off
  setmRenderWho();
  const groups = setmBuildMenu();
  const current = groups.find(g => g.id === setmSelected) || null;
  const q = setmQuery.trim();
  const shown = current || groups[0];
  v.classList.toggle('setm-open', !!(current || q || setmDetail)); // narrow screens: list of groups or content

  nav.textContent = '';
  groups.forEach(g => {
    const b = setmButton('setm-row set-card setm-group' + (!q && shown === g ? ' setm-active' : ''), () => {
      setmSelected = g.id; setmDetail = null; setmCloseCards(); setmClearSearch(); setmRender(); setmScrollTop();
    });
    b.appendChild(setmMake('span', 'set-ico', g.icon));
    const text = setmMake('span', 'setm-text');
    text.appendChild(setmMake('span', 'setm-name', g.label));
    text.appendChild(setmMake('small', '', g.sections.map(x => x.title).join(' · ')));
    b.appendChild(text);
    b.appendChild(setmMake('span', 'setm-arrow', '›'));
    nav.appendChild(b);
  });

  list.textContent = '';
  list.classList.toggle('setm-detail', !!setmDetail && !q); // the way back stays at the top
  const backBtn = (cls, label) => { const b = setmButton(cls, setmBack); b.textContent = '‹ ' + label; return b; };
  if (q) {
    setmUnmark();
    list.appendChild(backBtn('setm-back', tk('setm.back')));
    list.appendChild(setmMake('h3', 'setm-title', tk('setm.results')));
    const hits = setmSearch(groups, q);
    if (!hits.length) list.appendChild(setmMake('p', 'setm-empty', tk('setm.none')));
    hits.forEach(a => list.appendChild(setmEntryRow(a.e, a.path)));
  } else if (setmDetail) {
    setmMark(setmDetail);
    list.appendChild(backBtn('setm-back setm-always', setmReturn ? setmReturnLabel() : (shown ? shown.label : tk('setm.back'))));
    list.appendChild(setmMake('h3', 'setm-title', setmDetail.name));
  } else {
    setmUnmark();
    list.appendChild(backBtn('setm-back', tk('setm.back')));
    if (shown) {
      const title = setmMake('h3', 'setm-title');
      title.appendChild(setmMake('span', 'setm-title-ico', shown.icon));
      title.appendChild(document.createTextNode(shown.label));
      list.appendChild(title);
      shown.sections.forEach(x => {
        list.appendChild(setmMake('h4', 'setm-sub', x.title));
        x.entries.forEach(e => list.appendChild(setmEntryRow(e)));
      });
    }
  }
  if (typeof ztRefresh === 'function') ztRefresh();
}
function setmClearSearch() {
  setmQuery = '';
  const i = setmById('setmSearch');
  if (i) i.value = '';
}
function setmRenderWho() {
  const box = setmById('setmWho'), avatar = setmById('accountAvatar'), name = setmById('accountName');
  if (!box || !avatar || !name) return;
  const a = avatar.cloneNode(true);
  a.removeAttribute('id');
  a.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  box.textContent = '';
  box.appendChild(a);
  box.appendChild(setmMake('span', '', name.textContent));
}

/* ---------- levels for the back button (js/zuruecktaste.js) ---------- */
// pinnAddon.openSettings from the page of an add-on (js/erweiterungen.js): remember the page for "back"
function setmReturnTo(view) { setmReturn = /^[a-z][a-z0-9_-]{0,40}$/.test(String(view || '')) ? view : ''; }
function setmReturnLabel() {
  const n = document.querySelector('#sidebarScroll .nav-item[data-view="' + setmReturn + '"]');
  const t = n ? n.textContent.replace(/\s+/g, ' ').trim() : '';
  return t || tk('setm.back');
}
function setmDepth() {
  if (!setmActive() || currentView !== 'einstellungen') return 0;
  // on wide screens the menu stays beside the content: choosing a group is no level there
  return (setmDetail ? 1 : 0) + (setmQuery.trim() || (setmSelected && setmNarrow()) ? 1 : 0);
}
if (typeof ztAddLevels === 'function') ztAddLevels({ depth: setmDepth, step: () => { if (setmDepth()) setmBack(); } });

/* ---------- called by pinn. ---------- */
// setView (js/ansichten.js): a page is opened. Coming into the settings starts at the top; leaving them closes everything.
function setmOnView(view) {
  try {
    if (view !== 'einstellungen' && view !== 'konto') {
      setmReturn = '';
      if (setmLastView === 'einstellungen') { setmDetail = null; setmSelected = ''; setmClearSearch(); setmUnmark(); setmCloseCards(); }
    } else if (setmLastView !== 'einstellungen') {
      setmDetail = null; setmSelected = ''; setmClearSearch(); setmUnmark(); setmCloseCards();
    }
    setmLastView = view === 'konto' ? 'einstellungen' : view;
  } catch (e) { console.warn('[settings]', e); }
}
// renderSettings (js/einstellungen.js) and the cards of the add-ons: draw anew, but not while a field of an own row is in use
function setmRefresh() {
  setmDrawnOnce = true;
  try {
    const a = document.activeElement;
    if (a && a.closest && a.closest('#settingsView .setm-own')) return;
    setmRender();
  } catch (e) { console.warn('[settings]', e); }
}
// openSettingsCard (js/einstellungen.js): open the entry that shows target (element). Returns false when the surface is off.
function setmOpenTarget(el) {
  if (!el || !setmFull()) return false;
  const v = setmView();
  if (!v || !v.contains(el)) return false;
  if (!setmActive()) setmRender();
  const groups = setmBuildMenu();
  const card = setmCardOf(el) || el;
  const all = setmAll(groups).map(a => a.e).filter(e => e.target.card === card || card.contains(e.target.card));
  const inPart = all.find(e => e.target.part && setmNodesOf(e.target).some(n => n === el || n.contains(el)));
  const whole = all.find(e => !e.target.part && e.target.card === card);
  const pick = inPart || whole || all.find(e => e.target.card !== card && (e.target.card === el || e.target.card.contains(el)));
  const group = pick && groups.find(g => g.sections.some(x => x.entries.includes(pick)));
  if (group) setmSelected = group.id;
  if (pick) setmOpenDetail(pick.name, Object.assign({}, pick.target, { el: el === card ? pick.target.el : el }));
  else setmOpenDetail(setmCardTitle(card) || tk('settings.title'), { el: el, card: card });
  return true;
}
// For the global search (js/listen.js): every entry with its way and the text of its card
// The global search also finds the cards that pinn. only shows once the settings were drawn (cards for admins: profiles, add-ons,
// system …, since 1.186.0): the first search of a session draws them once in the background.
let setmDrawnOnce = false;
function setmSearchItems() {
  if (!setmFull()) return [];
  if (!setmDrawnOnce && typeof renderSettings === 'function') { try { renderSettings(); } catch (e) { /* search what is there */ } }
  return setmAll(setmBuildMenu()).map(a => ({
    name: a.e.name, path: a.path, keywords: a.e.keywords || '', text: setmTextOf(a.e.target),
    open: () => {
      setView('einstellungen');
      setmSelected = a.gid;
      setmOpenDetail(a.e.name, a.e.target);
    },
  }));
}

(function setmStart() {
  const input = setmById('setmSearch');
  if (input) input.addEventListener('input', (ev) => { setmQuery = String(ev.target.value || '').slice(0, 80); setmDetail = null; setmRender(); });
  // the gear: a tap while the settings are open starts at the top again
  document.addEventListener('click', (ev) => {
    const gear = ev.target && ev.target.closest ? ev.target.closest('.nav-item[data-view="einstellungen"]') : null;
    if (gear && currentView === 'einstellungen') setTimeout(setmHome, 0);
  }, true);
  // Other ways into a single card (return from a sign-in of a calendar …) open it directly: follow them
  document.addEventListener('toggle', (ev) => {
    const d = ev.target;
    if (!setmActive() || !d || d.tagName !== 'DETAILS' || !d.open || !setmView().contains(d) || !d.closest('.set-pane')) return;
    if (setmDetail && (setmDetail.card.contains(d) || d.contains(setmDetail.card))) return;
    const name = d.querySelector(':scope > summary .sa-title');
    if (!name || setmQuery.trim()) return;
    setmDetail = { name: name.textContent.trim(), card: d, el: d };
    setmRender();
  }, true);
  // notifications switched on or off while one of their parts is shown: cut the card anew
  const box = setmById('pushSettingsBox');
  if (box) {
    let off = box.classList.contains('hidden');
    new MutationObserver(() => {
      if (off === box.classList.contains('hidden')) return;
      off = !off;
      if (setmActive() && setmDetail && setmDetail.card.contains(box) && !setmQuery.trim()) setmMark(setmDetail);
    }).observe(box, { attributes: true, attributeFilter: ['class'] });
  }
  // the dark mode switches on its own (automatic mode): the own row follows
  new MutationObserver(() => {
    if (!setmActive()) return;
    document.querySelectorAll('#settingsView .setm-dark-on').forEach(i => { i.checked = document.documentElement.classList.contains('dark'); });
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  // turning the phone or resizing changes what counts as a level
  window.addEventListener('resize', () => { if (setmActive() && typeof ztRefresh === 'function') ztRefresh(); });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('einstellungsmenue');
