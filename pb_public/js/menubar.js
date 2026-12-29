/* pinn. – Menu bar at the bottom (js/menubar.js, since 1.181.0)
   A bar with 3 to 5 menus at the bottom edge of the screen that every profile puts together itself. It is stored with the personal
   design of the profile (js/design.js: nbOn, nbPhone, nbTablet, nbDesktop, nbMode, nbItems, nbSet), so it follows the profile to every
   device. Until the profile has chosen its menus, the bar only shows "Set up", which opens Settings → Menu bar.
   Modes: "add" = the bar comes in addition to the side menu; "replace" = the ☰ button disappears and the last place is "More", which opens
   a grid of every menu (add-ons included), the settings and the search.
   Behaviour: slides away while scrolling down and comes back while scrolling up or at the end of a page; scroll areas that reach the
   bottom edge get extra space at their end (class nb-pad), so the bar never hides the last entry. Hidden while the keyboard or the side
   menu is open. Guests (no settings), kids'-page-only profiles and the dashboard's profile choice (nobody signed in) get no bar.
   Menus come from the side menu itself (order, add-ons, rights): what the side menu hides, the bar hides as well. Numbers next to a menu
   entry in the side menu (e.g. unread chats) are mirrored.
   Since 1.192.0 add-ons can offer own buttons (navButtons, js/extensionapi.js): an action instead of a page, e.g. a quick window.
   They are chosen like menus (id "b_<add-on>_<button>"), show their own number (badge()) and stand in "More" after the menus. */

const NB_MIN = 3;
const NB_MAX = 5;
const NB_MODES = ['add', 'replace'];
const NB_DEVICE_KEYS = { phone: 'navbar.phone', tablet: 'navbar.tablet', desktop: 'navbar.desktop' };
// Default since the update to 1.181.0: switched on for phones, in addition to the side menu, nothing chosen yet ("Set up")
let nbPrefs = { on: true, phone: true, tablet: false, desktop: false, mode: 'add', items: [], set: false };
let nbAway = false;
let nbLastTop = new WeakMap();
let nbPadTimer = 0;
let nbBadgeObserver = null;

/* ---------- Stored values (personal design) ---------- */
// a page ("tasks", "garten") or a button of an add-on ("b_garten_water", since 1.192.0)
function nbIdOk(id) { return /^[a-z][a-z0-9_]{1,23}$/.test(id) || /^b_[a-z][a-z0-9]{1,23}_[a-z][a-z0-9]{0,20}$/.test(id); }
function nbIsBtn(id) { return String(id || '').indexOf('b_') === 0; }
function nbButtons() { try { return typeof paNavButtons === 'function' ? paNavButtons() : []; } catch (e) { return []; } }
function nbApplyPrefs(w) {
  w = w || {};
  const bool = (k, fb) => typeof w[k] === 'boolean' ? w[k] : fb;
  const items = Array.isArray(w.nbItems)
    ? w.nbItems.filter((id, i, a) => typeof id === 'string' && nbIdOk(id) && a.indexOf(id) === i).slice(0, NB_MAX)
    : [];
  nbPrefs = {
    on: bool('nbOn', true),
    phone: bool('nbPhone', true),
    tablet: bool('nbTablet', false),
    desktop: bool('nbDesktop', false),
    mode: NB_MODES.includes(w.nbMode) ? w.nbMode : 'add',
    items,
    set: w.nbSet === true && items.length > 0,
  };
  nbRender();
  nbRenderSettings();
}
function nbDesignValues() {
  return {
    nbOn: nbPrefs.on, nbPhone: nbPrefs.phone, nbTablet: nbPrefs.tablet, nbDesktop: nbPrefs.desktop,
    nbMode: nbPrefs.mode, nbItems: nbPrefs.items.slice(0, NB_MAX), nbSet: nbPrefs.set,
  };
}
function nbSave() {
  try { if (typeof savePersonalDesign === 'function') savePersonalDesign(); } catch (e) { /* saved with the next change */ }
  nbRender();
  nbRenderSettings();
}

/* ---------- Device, rights, menus ---------- */
function nbDeviceKind() {
  try {
    if (isMobile()) return 'phone';
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) return 'tablet';
  } catch (e) { /* desktop */ }
  return 'desktop';
}
function nbDeviceOn() { return !!nbPrefs[nbDeviceKind()]; }
// May the signed-in profile have a bar at all? (guests have no settings to set it up, kids'-page-only profiles only see their page)
function nbAllowed() {
  try {
    if (typeof currentUser !== 'function' || !currentUser()) return false;
    if (typeof familyRecordId !== 'undefined' && !familyRecordId) return false;
    if (typeof settingsFullAccess === 'function' && !settingsFullAccess()) return false;
    if (typeof kidsOnlyActive === 'function' && kidsOnlyActive()) return false;
    return true;
  } catch (e) { return false; }
}
function nbActive() { return nbAllowed() && nbPrefs.on && nbDeviceOn(); }
function nbMaxMenus() { return nbPrefs.mode === 'replace' ? NB_MAX - 1 : NB_MAX; }
function nbMinMenus() { return nbPrefs.mode === 'replace' ? NB_MIN - 1 : NB_MIN; }
// Chosen often enough? (an add-on switched off later does not bring "Set up" back – its place is simply left out)
function nbConfigured() { return nbPrefs.set && nbPrefs.items.length >= nbMinMenus(); }
function nbReplacing() { return nbActive() && nbPrefs.mode === 'replace' && nbConfigured(); }

function nbTab(id) {
  const t = nbIsBtn(id) ? nbButtons().find(x => x.id === id) : (typeof ALL_MENU_TABS !== 'undefined' ? ALL_MENU_TABS : []).find(x => x.id === id);
  if (t) nbRememberName(t);
  return t;
}
// Names and icons of chosen menus, remembered on this device: a menu of an add-on that is switched off still shows up (struck through)
// in the settings, so it can be removed
const NB_NAMES_KEY = 'pinn.menuBar.names';
let nbNames = null;
// names stored before 2.0.0 are keyed by the former page IDs ("einkauf" …)
function nbNamesNew(o) {
  const out = {};
  Object.keys(o || {}).forEach(k => { const n = viewNew(k); if (!(n in out) || n === k) out[n] = o[k]; });
  return out;
}
function nbRememberName(t) {
  try {
    if (!nbPrefs.items.includes(t.id)) return;
    if (!nbNames) nbNames = nbNamesNew(JSON.parse(localStorage.getItem(NB_NAMES_KEY) || '{}') || {});
    const label = nbLabel(t), icon = nbIcon(t);
    if (nbNames[t.id] && nbNames[t.id].l === label && nbNames[t.id].i === icon) return;
    nbNames[t.id] = { l: label, i: icon };
    localStorage.setItem(NB_NAMES_KEY, JSON.stringify(nbNames));
  } catch (e) { /* storage full or blocked: then the id is shown */ }
}
function nbKnownTab(id) {
  id = viewNew(id); // names stored until 2.0.0 under the former page ID
  const t = nbTab(id);
  if (t) return t;
  try { if (!nbNames) nbNames = nbNamesNew(JSON.parse(localStorage.getItem(NB_NAMES_KEY) || '{}') || {}); } catch (e) { nbNames = {}; }
  const n = nbNames[id] || {};
  return { id, label: n.l || id, icon: n.i || '🧩' };
}
function nbIcon(t) { try { return String(t.icon || '🧩'); } catch (e) { return '🧩'; } }
function nbLabel(t) { try { return String(t.label || t.id); } catch (e) { return t.id; } }
// Every menu the profile can open right now, in the order of the side menu (add-ons included)
function nbMenus() {
  const ids = [];
  document.querySelectorAll('#sidebarScroll > .nav-item[data-view]').forEach(b => {
    const v = b.dataset.view;
    if (v && !ids.includes(v)) ids.push(v);
  });
  (typeof ALL_MENU_TABS !== 'undefined' ? ALL_MENU_TABS : []).forEach(t => { if (!ids.includes(t.id)) ids.push(t.id); });
  return ids.map(nbTab).filter(t => t && nbViewOk(t.id));
}
function nbViewOk(id) {
  try {
    if (typeof isViewAllowed === 'function' && !isViewAllowed(id)) return false;
    const btn = document.querySelector('#sidebarScroll > .nav-item[data-view="' + id + '"]');
    return !(btn && btn.classList.contains('hidden'));
  } catch (e) { return false; }
}
function nbShownItems() {
  const ok = nbMenus().map(t => t.id).concat(nbButtons().map(b => b.id));
  return nbPrefs.items.filter(id => ok.includes(id)).slice(0, nbMaxMenus()).map(nbTab);
}

/* ---------- Icons ---------- */
function nbIconHtml(emoji) {
  try {
    const name = typeof symName === 'function' ? symName(emoji) : '';
    if (name && typeof wxIcon === 'function') return wxIcon(name, 'nb-i');
  } catch (e) { /* plain emoji */ }
  return `<span class="nb-emo" aria-hidden="true">${escapeHtml(emoji)}</span>`;
}
const NB_SVG_MORE = '<svg class="nb-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">'
  + '<rect x="4" y="4" width="6" height="6" rx="1.6"/><rect x="14" y="4" width="6" height="6" rx="1.6"/><rect x="4" y="14" width="6" height="6" rx="1.6"/>'
  + '<rect x="14" y="14" width="6" height="6" rx="1.6"/></svg>';
const NB_SVG_SETUP = '<svg class="nb-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>';
const NB_SVG_SEARCH = '<svg class="nb-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">'
  + '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5l-4.6-4.6"/></svg>';

/* ---------- The bar ---------- */
function nbEnsureBar() {
  let bar = document.getElementById('nbBar');
  if (bar) return bar;
  bar = document.createElement('nav');
  bar.id = 'nbBar';
  bar.className = 'nb-bar';
  bar.setAttribute('data-keep-emoji', '');
  bar.addEventListener('click', nbBarClick);
  document.body.appendChild(bar);
  return bar;
}
function nbCurrentView() {
  const v = typeof currentView !== 'undefined' ? currentView : '';
  if (v === 'household') return 'tasks';
  if (v === 'account') return 'settings';
  return v;
}
function nbRender() {
  const active = nbActive();
  document.body.classList.toggle('nb-on', active);
  document.body.classList.toggle('nb-replace', active && nbReplacing());
  if (!active) {
    const old = document.getElementById('nbBar');
    if (old) old.innerHTML = '';
    nbUnpadAll();
    return;
  }
  const bar = nbEnsureBar();
  bar.setAttribute('aria-label', tk('navbar.aria'));
  const cur = nbCurrentView();
  let html;
  if (!nbConfigured()) {
    html = `<button type="button" class="nb-setup" data-nb-setup>${NB_SVG_SETUP}<span>${escapeHtml(tk('navbar.setup'))}</span></button>`;
  } else {
    html = nbShownItems().map(t => {
      const label = nbLabel(t);
      if (t.btn) {
        return `<button type="button" class="nb-item nb-btn" data-nb-btn="${escapeHtml(t.id)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">`
          + `${nbIconHtml(nbIcon(t))}<span class="nb-badge hidden" aria-hidden="true"></span></button>`;
      }
      const on = cur === t.id;
      return `<button type="button" class="nb-item${on ? ' on' : ''}" data-nb-view="${escapeHtml(t.id)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"${on ? ' aria-current="page"' : ''}>`
        + `${nbIconHtml(nbIcon(t))}<span class="nb-badge hidden" aria-hidden="true"></span></button>`;
    }).join('');
    if (nbPrefs.mode === 'replace') {
      const label = tk('navbar.more');
      const inBar = nbShownItems().some(t => t.id === cur);
      html += `<button type="button" class="nb-item nb-more${inBar ? '' : ' on'}" data-nb-more aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${NB_SVG_MORE}</button>`;
    }
  }
  bar.innerHTML = `<div class="nb-row">${html}</div>`;
  nbSyncBadges();
  nbWatchBadges();
  nbSetAway(false);
  nbSchedulePad();
}
function nbBarClick(e) {
  const item = e.target.closest('[data-nb-view]');
  if (item) { nbGo(item.dataset.nbView); return; }
  const btn = e.target.closest('[data-nb-btn]');
  if (btn) { nbRunBtn(btn.dataset.nbBtn); return; }
  if (e.target.closest('[data-nb-more]')) { nbOpenMore(); return; }
  if (e.target.closest('[data-nb-setup]')) nbOpenSettings();
}
function nbGo(view) {
  nbCloseMore();
  if (typeof sidebarOpen !== 'undefined' && sidebarOpen && typeof setSidebar === 'function') setSidebar(false);
  if (typeof setView === 'function') setView(view);
}
// A button of an add-on: its action (the page stays as it is)
function nbRunBtn(id) {
  nbCloseMore();
  if (typeof sidebarOpen !== 'undefined' && sidebarOpen && typeof setSidebar === 'function') setSidebar(false);
  if (typeof paNavButtonRun === 'function') paNavButtonRun(id);
}
// Called by setView (js/views.js): mark the open menu, bring the bar back, look for new scroll areas
function nbOnView() {
  const bar = document.getElementById('nbBar');
  if (!bar || !document.body.classList.contains('nb-on')) return;
  const cur = nbCurrentView();
  bar.querySelectorAll('[data-nb-view]').forEach(b => {
    const on = b.dataset.nbView === cur;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  // a page that is not in the bar is reached through "More": mark it then
  const more = bar.querySelector('[data-nb-more]');
  if (more) more.classList.toggle('on', !bar.querySelector('[data-nb-view].on'));
  nbSetAway(false);
  nbSchedulePad();
}
// Rights or menus changed (add-on switched on/off, guest menus, child lock): draw again
function nbRefresh() {
  nbRender();
  const acc = document.getElementById('settingsNavBarAccordion');
  if (acc && acc.open) nbRenderSettings();
}

/* ---------- Numbers next to menu entries (mirrored from the side menu) ---------- */
function nbSyncBadges() {
  const bar = document.getElementById('nbBar');
  if (!bar) return;
  bar.querySelectorAll('[data-nb-view]').forEach(b => {
    const src = document.querySelector('#sidebarScroll > .nav-item[data-view="' + b.dataset.nbView + '"] .pw-nav-badge');
    const el = b.querySelector('.nb-badge');
    if (!el) return;
    const dot = !!(src && !src.classList.contains('hidden') && src.classList.contains('is-dot'));
    const text = src && !src.classList.contains('hidden') ? (dot ? '•' : src.textContent.trim()) : '';
    el.textContent = dot ? '' : text;
    el.classList.toggle('is-dot', dot);
    el.classList.toggle('hidden', !text);
  });
  // buttons of add-ons bring their own number (badge(), since 1.192.0)
  bar.querySelectorAll('[data-nb-btn]').forEach(b => {
    const el = b.querySelector('.nb-badge');
    if (!el) return;
    const text = typeof paNavButtonBadge === 'function' ? paNavButtonBadge(b.dataset.nbBtn) : '';
    const dot = text === '•';
    el.textContent = dot ? '' : text;
    el.classList.toggle('is-dot', dot);
    el.classList.toggle('hidden', !text);
  });
}
function nbWatchBadges() {
  if (nbBadgeObserver || typeof MutationObserver !== 'function') return;
  const root = document.getElementById('sidebarScroll');
  if (!root) return;
  let t = 0;
  nbBadgeObserver = new MutationObserver(() => { clearTimeout(t); t = setTimeout(nbSyncBadges, 80); });
  nbBadgeObserver.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
}

/* ---------- Slide away while scrolling, never hide the end of a page ---------- */
function nbSetAway(away) {
  nbAway = !!away;
  document.body.classList.toggle('nb-away', nbAway);
}
function nbOnScroll(e) {
  if (!document.body.classList.contains('nb-on')) return;
  const el = e.target === document ? document.scrollingElement : e.target;
  if (!el || el.nodeType !== 1 || el.closest('#nbBar, #sidebar, .hp-overlay, .pa-modal')) return;
  // scroll areas inside the visible page only (not pop-ups, not sideways lists)
  if (el.scrollHeight - el.clientHeight < 4) return;
  nbPadOne(el);
  const top = el.scrollTop;
  const last = nbLastTop.has(el) ? nbLastTop.get(el) : top;
  nbLastTop.set(el, top);
  const delta = top - last;
  // Above an input bar (.nb-dock) the list grows and shrinks with the menu bar: count its height in, otherwise the menu bar
  // would come and go several times at the end of the list
  const barH = nbHasDock(el) ? document.getElementById('nbBar').offsetHeight : 0;
  const atEnd = top + el.clientHeight >= el.scrollHeight - 2 - (nbAway ? 0 : barH);
  if (atEnd || top < 24) { nbSetAway(false); return; }
  if (delta > 6) nbSetAway(true);
  else if (delta < -6) nbSetAway(false);
}
// Scroll areas whose lower edge reaches the bar get space at their end (class nb-pad). The calendar fills its height down to
// the bottom (week grids, meals docked below): it ends ABOVE the bar instead (class nb-lift, since 1.187.0) – #calendarBody, and
// on the events page the whole #mainGrid (it only holds the calendar there). Only one of them, never both.
function nbLiftWanted(el) {
  return el.id === 'calendarBody' || (el.id === 'mainGrid' && typeof calIsEventsPage === 'function' && calIsEventsPage());
}
// An input bar stands below this scroll area, above the menu bar (.nb-dock in css/menubar.css, since 2.9.1)
function nbHasDock(el) {
  return !!(el.parentElement && el.parentElement.querySelector(':scope > .nb-dock, :scope > .chat-composer'));
}
function nbPadOne(el) {
  if (!el) return;
  if (el.id === 'calHostBar') { el.classList.remove('nb-pad', 'nb-lift'); return; }   // keeps its own space (css/calendarlanes.css)
  // the input bar keeps the space itself
  if (nbHasDock(el)) { el.classList.remove('nb-pad', 'nb-lift'); return; }
  const want = nbLiftWanted(el) ? 'nb-lift' : 'nb-pad';
  const other = want === 'nb-lift' ? 'nb-pad' : 'nb-lift';
  if (el.classList.contains(other)) el.classList.remove(other);   // #mainGrid changes with the page
  const nested = el.id === 'calendarBody' && el.parentElement && el.parentElement.closest('.nb-pad, .nb-lift');
  if (nested) { el.classList.remove('nb-lift'); return; }
  try {
    // No scroll area any more (#mainGrid scrolls only on the overview): take the space away again. Until 1.188.0 it stayed
    // and left an empty band at the bottom of the next page (tasks, shopping, family, shift plan …) – only after the overview.
    const st = getComputedStyle(el);
    if (!/(auto|scroll)/.test(st.overflowY)) { el.classList.remove('nb-pad', 'nb-lift'); return; }
    // The innermost scroll area gets the space (since 1.189.0). A page that is a scroll area itself AND holds the list that
    // really scrolls (baby: #sleepSection › .sl-scroll) got it twice before: the outer space showed as an empty band.
    const inner = want === 'nb-pad' ? nbInnerScroller(el) : null;
    if (inner) { el.classList.remove('nb-pad'); nbPadOne(inner); return; }
    if (el.classList.contains(want)) return;
    const r = el.getBoundingClientRect();
    if (r.height < 80 || r.bottom < window.innerHeight - 90) return;
    if (want === 'nb-pad') {
      const outer = el.parentElement && el.parentElement.closest('.nb-pad');
      if (outer && nbFillsBottom(el, outer)) outer.classList.remove('nb-pad');
    }
    el.classList.add(want);
  } catch (e) { /* ignore */ }
}
// inner reaches down to the lower edge of the content of outer (without the space of the bar)
function nbFillsBottom(inner, outer) {
  if (!inner.offsetParent) return false;
  const ri = inner.getBoundingClientRect(), ro = outer.getBoundingClientRect();
  if (ri.height < 80 || ri.top < ro.top - 1) return false;
  const pad = outer.classList.contains('nb-pad') ? parseFloat(getComputedStyle(outer).paddingBottom) || 0 : 0;
  return Math.abs(ri.bottom - (ro.bottom - pad)) <= 2 || Math.abs(ri.bottom - ro.bottom) <= 2;
}
// a scroll area inside el (a few levels deep) that fills it down to its lower edge
function nbInnerScroller(el) {
  let level = [el], depth = 0;
  while (level.length && depth < 5) {
    const next = [];
    for (const p of level) for (const c of p.children) {
      if (!c.offsetParent || c.id === 'nbBar') continue;
      if (/(auto|scroll)/.test(getComputedStyle(c).overflowY) && nbFillsBottom(c, el)) return c;
      next.push(c);
    }
    level = next;
    depth++;
  }
  return null;
}
function nbPadScan() {
  if (!document.body.classList.contains('nb-on')) return;
  const roots = ['#mainGrid', '#settingsView', '.pinn-addon-page'];
  const seen = new Set();
  roots.forEach(sel => document.querySelectorAll(sel).forEach(root => {
    if (!root.offsetParent && root.id !== 'mainGrid') return;
    [root, ...root.querySelectorAll('[class*="overflow-y-auto"], [class*="overflow-auto"], [class*="overflow-y-scroll"]')].forEach(el => {
      if (seen.has(el) || !el.offsetParent) return;
      seen.add(el);
      nbPadOne(el);
    });
  }));
}
function nbSchedulePad() {
  clearTimeout(nbPadTimer);
  nbPadTimer = setTimeout(nbPadScan, 120);
}
function nbUnpadAll() { document.querySelectorAll('.nb-pad, .nb-lift').forEach(el => el.classList.remove('nb-pad', 'nb-lift')); }

/* ---------- "More": every menu as a grid (only in the mode "replace") ---------- */
function nbOpenMore() {
  let ov = document.getElementById('nbMore');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'nbMore';
    ov.className = 'hp-overlay hidden';
    ov.setAttribute('data-keep-emoji', '');
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.closest('[data-nb-close]')) { nbCloseMore(); return; }
      const v = e.target.closest('[data-nb-go]');
      if (v) { nbGo(v.dataset.nbGo); return; }
      const b = e.target.closest('[data-nb-btn]');
      if (b) { nbRunBtn(b.dataset.nbBtn); return; }
      if (e.target.closest('[data-nb-search]')) {
        nbCloseMore();
        const btn = document.getElementById('globalSearchBtn');
        if (btn) btn.click();
      }
    });
    document.body.appendChild(ov);
  }
  const cur = nbCurrentView();
  const tile = (attr, icon, label, on) => `<button type="button" class="nb-tile${on ? ' on' : ''}" ${attr}>`
    + `<span class="nb-tile-ico">${icon}</span><span class="nb-tile-label">${escapeHtml(label)}</span></button>`;
  const menus = nbMenus().map(t => tile(`data-nb-go="${escapeHtml(t.id)}"`, nbIconHtml(nbIcon(t)), nbLabel(t), cur === t.id)).join('')
    + nbButtons().map(b => tile(`data-nb-btn="${escapeHtml(b.id)}"`, nbIconHtml(nbIcon(b)), nbLabel(b), false)).join('');
  const extra = tile('data-nb-go="settings"', nbIconHtml('⚙️'), tk('nav.settings'), cur === 'settings')
    + tile('data-nb-search', NB_SVG_SEARCH, tk('nav.search'), false);
  ov.innerHTML = `<div class="hp-sheet nb-sheet" role="dialog" aria-modal="true" aria-label="${escapeHtml(tk('navbar.moreTitle'))}">
    <div class="nb-sheet-head"><h3>${escapeHtml(tk('navbar.moreTitle'))}</h3>
      <button type="button" class="hp-x big" data-nb-close aria-label="${escapeHtml(tk('common.close'))}">×</button></div>
    <div class="nb-grid">${menus}${extra}</div></div>`;
  ov.classList.remove('hidden');
}
function nbCloseMore() {
  const ov = document.getElementById('nbMore');
  if (ov) ov.classList.add('hidden');
}

/* ---------- Settings → Menu bar ---------- */
function nbOpenSettings() {
  if (typeof setView === 'function' && (typeof currentView === 'undefined' || currentView !== 'settings')) setView('settings');
  nbRenderSettings();
  if (typeof openSettingsCard === 'function') openSettingsCard('settingsNavBarAccordion');
}
function nbChip(attr, label, on) {
  return `<button type="button" class="kz-chip${on ? ' on' : ''}" ${attr} aria-pressed="${on}">${escapeHtml(label)}</button>`;
}
function nbRenderSettings() {
  const box = document.getElementById('nbSettingsBox');
  if (!box) return;
  const acc = document.getElementById('settingsNavBarAccordion');
  if (acc) acc.classList.toggle('hidden', !nbAllowed());
  const p = nbPrefs;
  const menus = nbMenus();
  const buttons = nbButtons();
  const okIds = menus.map(t => t.id).concat(buttons.map(b => b.id));
  const chosen = p.items.map(nbKnownTab);
  const max = nbMaxMenus();
  const min = nbMinMenus();
  const full = p.items.length >= max;
  const devices = Object.keys(NB_DEVICE_KEYS).map(k => nbChip(`data-nb-dev="${k}"`, tk(NB_DEVICE_KEYS[k]), !!p[k])).join('');
  const modes = NB_MODES.map(m => nbChip(`data-nb-mode="${m}"`, tk(m === 'add' ? 'navbar.modeAdd' : 'navbar.modeReplace'), p.mode === m)).join('');
  const rows = chosen.map((t, i) => {
    const gone = !okIds.includes(t.id);
    const label = nbLabel(t);
    return `<div class="nb-set-row${gone ? ' is-off' : ''}">
      <span class="nb-set-ico">${nbIconHtml(nbIcon(t))}</span>
      <span class="nb-set-label">${escapeHtml(label)}</span>
      <button type="button" class="nb-set-btn" data-nb-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="${escapeHtml(tk('navbar.up'))}" title="${escapeHtml(tk('navbar.up'))}">↑</button>
      <button type="button" class="nb-set-btn" data-nb-down="${i}" ${i === chosen.length - 1 ? 'disabled' : ''} aria-label="${escapeHtml(tk('navbar.down'))}" title="${escapeHtml(tk('navbar.down'))}">↓</button>
      <button type="button" class="nb-set-btn nb-set-del" data-nb-del="${i}" aria-label="${escapeHtml(tk('navbar.remove'))}" title="${escapeHtml(tk('navbar.remove'))}">×</button>
    </div>`;
  }).join('');
  const more = p.mode === 'replace' ? `<div class="nb-set-row is-fixed">
      <span class="nb-set-ico">${NB_SVG_MORE}</span><span class="nb-set-label">${escapeHtml(tk('navbar.more'))}</span>
      <span class="nb-set-note">${escapeHtml(tk('navbar.moreFixed'))}</span></div>` : '';
  const addBtn = (t) => `<button type="button" class="nb-add" data-nb-add="${escapeHtml(t.id)}" ${full ? 'disabled' : ''}>
      <span class="nb-set-ico">${nbIconHtml(nbIcon(t))}</span><span>${escapeHtml(nbLabel(t))}</span><span class="nb-add-plus" aria-hidden="true">+</span></button>`;
  const free = menus.filter(t => !p.items.includes(t.id)).map(addBtn).join('');
  const freeBtns = buttons.filter(b => !p.items.includes(b.id)).map(addBtn).join('');
  const deviceOffHint = p.on && !nbDeviceOn() ? `<p class="nb-set-hint nb-warn">${escapeHtml(tk('navbar.deviceOff'))}</p>` : '';
  box.innerHTML = `
    <label class="nb-set-main">
      <span class="nb-set-main-label">${escapeHtml(tk('navbar.on'))}</span>
      <span class="ov-set-switch"><input type="checkbox" data-nb-on aria-label="${escapeHtml(tk('navbar.on'))}" ${p.on ? 'checked' : ''} /><span class="ov-track"></span><span class="ov-knob"></span></span>
    </label>
    <p class="nb-set-hint">${escapeHtml(tk('navbar.hint'))}</p>
    <div class="nb-set-body${p.on ? '' : ' is-off'}">
      <p class="nb-set-h">${escapeHtml(tk('navbar.devices'))}</p>
      <div class="kz-chips">${devices}</div>
      ${deviceOffHint}
      <p class="nb-set-h">${escapeHtml(tk('navbar.mode'))}</p>
      <div class="kz-chips">${modes}</div>
      <p class="nb-set-hint">${escapeHtml(tk(p.mode === 'replace' ? 'navbar.modeReplaceHint' : 'navbar.modeAddHint'))}</p>
      <p class="nb-set-h">${escapeHtml(tk('navbar.items'))} <span class="nb-set-count">${p.items.length}/${max}</span></p>
      ${rows}
      ${more}
      ${p.items.length < min ? `<p class="nb-set-hint nb-warn">${escapeHtml(tk('navbar.min', { n: min }))}</p>` : ''}
      ${free ? `<p class="nb-set-h">${escapeHtml(tk('navbar.available'))}</p>${full ? `<p class="nb-set-hint">${escapeHtml(tk('navbar.full'))}</p>` : ''}<div class="nb-add-list">${free}</div>` : ''}
      ${freeBtns ? `<p class="nb-set-h">${escapeHtml(tk('navbar.buttons'))}</p><p class="nb-set-hint">${escapeHtml(tk('navbar.buttonsHint'))}</p><div class="nb-add-list">${freeBtns}</div>` : ''}
    </div>`;
}
function nbSettingsClick(e) {
  const box = document.getElementById('nbSettingsBox');
  if (!box || !box.contains(e.target)) return;
  const p = nbPrefs;
  const num = (attr) => { const b = e.target.closest('[' + attr + ']'); return b && !b.disabled ? Number(b.getAttribute(attr)) : -1; };
  let b;
  if ((b = e.target.closest('[data-nb-dev]'))) { if (NB_DEVICE_KEYS[b.dataset.nbDev]) { p[b.dataset.nbDev] = !p[b.dataset.nbDev]; nbSave(); } return; }
  if ((b = e.target.closest('[data-nb-mode]'))) {
    p.mode = NB_MODES.includes(b.dataset.nbMode) ? b.dataset.nbMode : 'add';
    p.items = p.items.slice(0, nbMaxMenus());
    nbSave();
    return;
  }
  if ((b = e.target.closest('[data-nb-add]')) && !b.disabled) {
    if (p.items.length < nbMaxMenus() && !p.items.includes(b.dataset.nbAdd)) { p.items.push(b.dataset.nbAdd); p.set = true; nbSave(); }
    return;
  }
  let i;
  if ((i = num('data-nb-up')) > 0) { [p.items[i - 1], p.items[i]] = [p.items[i], p.items[i - 1]]; nbSave(); return; }
  if ((i = num('data-nb-down')) >= 0 && i < p.items.length - 1) { [p.items[i + 1], p.items[i]] = [p.items[i], p.items[i + 1]]; nbSave(); return; }
  if ((i = num('data-nb-del')) >= 0) { p.items.splice(i, 1); p.set = p.items.length > 0; nbSave(); }
}
function nbSettingsChange(e) {
  if (!e.target.matches || !e.target.matches('[data-nb-on]')) return;
  nbPrefs.on = !!e.target.checked;
  nbSave();
}

/* ---------- Wiring ---------- */
document.addEventListener('click', nbSettingsClick);
document.addEventListener('change', nbSettingsChange);
document.addEventListener('scroll', nbOnScroll, { capture: true, passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') nbCloseMore(); });
window.addEventListener('resize', () => { clearTimeout(nbPadTimer); nbPadTimer = setTimeout(() => { nbRender(); }, 200); });
(function nbOpenSettingsCard() {
  const acc = document.getElementById('settingsNavBarAccordion');
  if (acc) acc.addEventListener('toggle', () => { if (acc.open) nbRenderSettings(); });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('menubar');
