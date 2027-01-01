/* pinn. – Family page: persons, tiles, sheets (js/familypage.js, since 2.11.0)
   Classic script, no build step: loaded before js/family.js (load order: src/frame.html); all names share one global scope.
   The page: a bar with the persons at the top, below it "All" (list of the persons, tiles of the family) or the chosen person
   (banner, tiles). js/family.js decides what is shown (renderFamily) and keeps the emergency pass, SOS and the maps.

   Tiles of a person come from the core (emergency pass, location, school & daycare, kids' page) and from add-ons through the
   service "family.tiles" (interface version 20, see addons/README.md) – a list of
     { id, icon, label(), info(), for(m), has(m), sub(m), open(m), html(m), lock, share: { label(m), open(m) }, all: { for(), sub(), open(), html() } }
   Everybody chooses the own tiles and who sees them; stored in the member: famTiles = { <tile>: { on, vis: 'me' | 'adults' | 'all' } }.
   Adults always see the tiles of children. This only arranges the page – what somebody may read at all is decided by the server.

   Contents: small helpers, what a person has next, tiles and their visibility, bar, "All", person, sheets, swiping, wiring. */

Object.assign(WX_ICON_PATHS, {
  sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  place: '<path d="M12 21c4.2-4.6 6.5-8 6.5-11a6.500 6.500 0 0 0-13 0c0 3 2.300 6.400 6.500 11z"/><circle cx="12" cy="10" r="2.400"/>',
});

var famPersonId = '';        // person the open area (health, school …) belongs to; '' = none
var FMP_HOLD_MS = 550;       // long press on a person, the same time as in the family tile of the overview
var FMP_PERSON_TABS = ['health', 'school', 'location'];   // areas that can change the person while they are open

/* ---------- Small helpers ---------- */
function fmpIcon(name) { return wxIcon(name) || wxIcon('dotg'); }
function fmpText(v, m) { try { return String((typeof v === 'function' ? v(m) : v) || ''); } catch (e) { return ''; } }
function fmpLocked(sub) { return !!sub && typeof mlsSubLocked === 'function' && mlsSubLocked('family', sub, true); }
function fmpIsMe(m) { return !!m && m.id === famMyMemberId(); }
// Somebody who does not manage the own page: children with a child lock, pets, members without a profile
function fmpIsCared(m) { return memberIsChild(m) || famIsPet(m) || !profileForMember(m.id); }
// Is the signed-in profile an adult? (no guest, no child lock)
function fmpViewerAdult() { return famCanEdit(); }
function fmpMayEdit(m) { return !!m && famCanEdit() && (fmpIsMe(m) || fmpIsCared(m)); }
function fmpLight(color) {
  const c = /^#([0-9a-f]{6})$/i.exec(String(color || ''));
  if (!c) return false;
  const part = [0, 2, 4].map(i => parseInt(c[1].slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * part[0] + 0.7152 * part[1] + 0.0722 * part[2] > 0.3;
}
// The own person first, then in the order of the settings
function fmpPeople() { const me = famMyMemberId(); return members.filter(m => m.id === me).concat(members.filter(m => m.id !== me)); }
// Pets of the add-on "Pets" (pets that are family members are already among the persons)
function fmpPets() {
  if (!famAddonTab('pets') || fmpLocked('pets')) return [];
  return (Array.isArray(pets) ? pets : []).filter(p => p && p.id && !p.gone);
}
function fmpPetAva(p) {
  return p.photo ? `<span class="fam-ava-in"><img src="${famAttr(p.photo)}" alt=""></span>` : `<span class="fam-ava-in">${p.emoji ? escapeHtml(p.emoji) : wxIcon('paw')}</span>`;
}
function fmpPetOpenId() { return famTab === 'pets' && !famDetailId && typeof ptDetailId !== 'undefined' ? ptDetailId || '' : ''; }
// Where somebody is: { sub, live } of the add-on "Location"
function fmpPlace(m) { return famLocationAllowed() ? paCall('location.personInfo', m) || {} : {}; }

/* ---------- What comes next today ---------- */
function fmpNext(m) {
  const t = ofsTodayItems(m);
  const now = new Date().toTimeString().slice(0, 5);
  const ev = t.evs.find(e => /^\d{2}:\d{2}/.test(e.time || '') && e.time.slice(0, 5) >= now) || t.evs.find(e => !e.time);
  if (ev) return ev.title + (ev.time ? ', ' + ev.time : '');
  return t.tasks.length ? i18nT(t.tasks[0].title) : '';
}

/* ---------- Tiles ---------- */
function fmpCoreTiles() {
  const list = [{
    id: 'pass', icon: 'lifebuoy', fixed: true, lock: 'health', label: () => tk('family.emergencyCard2'),
    sub: m => tk(famPassFilled(famPass(m.id)) ? 'fmp.passFilled' : 'family.noEmergencyCardYet'),
    open: m => { famOpenPass(m.id, 'profile'); },
  }];
  if (famAddonTab('location')) list.push({
    id: 'location', icon: 'place', label: () => tk('family.location3'), info: () => tk('fmp.mapPlaces'),
    for: m => !!(paCall('location.memberState', m) || {}).g, has: () => true,
    sub: m => fmpPlace(m).sub || tk('fmp.noPlace'), open: m => { paCall('location.openMember', m.id); },
  });
  if (famAddonTab('school')) list.push({
    id: 'school', icon: 'school', label: m => { const p = paCall('school.profile', m.id); return (p && paCall('school.typeLabel', p)) || tk('school.title'); },
    info: () => tk('family.timetableHomeworkParentLetters'),
    for: m => !famIsPet(m), has: m => !!paCall('school.profile', m.id),
    sub: m => {
      if (!paCall('school.profile', m.id)) return tk('family.setUp');
      const s = ofsSchool(m);
      if (!s) return tk('fmp.nothingOpen');
      return [s.hw.length ? tk('fmp.homework', { n: s.hw.length }) : '', s.letters.length ? tk('fmp.letters', { n: s.letters.length }) : ''].filter(Boolean).join(', ');
    },
    open: m => {
      if (!paCall('school.profile', m.id) && typeof skOpenProfile === 'function') { skOpenProfile('', m.id); return; }
      paCall('school.open', m.id);
    },
  });
  list.push({
    id: 'kids', icon: 'star', label: () => tk('famTile.kidsPage'), info: () => tk('famTile.kidTasks'),
    for: m => kidPageAvailable(m) || kidPageAddonTakes(m.id), has: () => true,
    sub: m => { const s = ofsStars(m); return s ? tk('fmp.stars', { n: s.balance }) : ''; },
    open: m => { openKidPage(m.id); },
  });
  return list;
}
function fmpAllTiles() {
  const own = [];
  (typeof paCallAll === 'function' ? paCallAll('family.tiles') : []).forEach(x => (Array.isArray(x) ? x : []).forEach(t => {
    if (t && /^[a-z][a-zA-Z0-9]{1,23}$/.test(t.id || '') && typeof t.open === 'function') own.push(t);
  }));
  // the add-on "Health" before 2.1.0 has no tile of its own yet
  if (famHealthOn() && !isCurrentUserGuest() && !own.some(t => t.id === 'health')) own.unshift({ id: 'health', icon: 'heart', lock: 'health', label: () => tk('gh.title'), sub: () => tk('gh.quickSub'), for: m => !famIsPet(m), has: () => true, open: () => famSetTab('health') });
  const wide = own.filter(t => t.html), rest = own.filter(t => !t.html);
  return wide.concat(fmpCoreTiles(), rest);
}
// The tile as the person set it: { on, vis }
function fmpSetting(m, t) {
  const c = ((m && m.famTiles) || {})[t.id] || {};
  let has = true;
  if (t.has) { try { has = t.has(m) === true; } catch (e) { has = false; } }
  return { on: t.fixed ? true : (typeof c.on === 'boolean' ? c.on : has), vis: t.fixed ? 'all' : (['me', 'adults', 'all'].includes(c.vis) ? c.vis : 'all') };
}
function fmpFits(m, t) { if (!t.for) return true; try { return t.for(m) === true; } catch (e) { return false; } }
// Does somebody of this kind (adult / child) see the tile of another person?
function fmpVisibleFor(m, t, adult) {
  const s = fmpSetting(m, t);
  if (!s.on) return false;
  if (t.share) return true;   // the add-on itself decides what others see (its "for" answers for the one who looks)
  return adult ? fmpIsCared(m) || s.vis !== 'me' : s.vis === 'all';
}
function fmpTilesOf(m) {
  const me = fmpIsMe(m), adult = fmpViewerAdult();
  return fmpAllTiles().filter(t => fmpFits(m, t) && (me ? fmpSetting(m, t).on : fmpVisibleFor(m, t, adult)));
}
function fmpVisLabel(m, t) {
  if (t.fixed) return '';
  if (t.share) return fmpText(t.share.label, m);
  const v = fmpSetting(m, t).vis;
  return tk(v === 'me' && !fmpIsCared(m) ? 'fmp.visMe' : v === 'all' ? 'fmp.visAll' : 'fmp.visAdults');
}
function fmpSaveTile(m, id, change) {
  const i = members.findIndex(x => x.id === m.id);
  if (i < 0 || !fmpMayEdit(m)) return;
  const now = members[i].famTiles || {};
  members[i] = { ...members[i], famTiles: { ...now, [id]: { ...(now[id] || {}), ...change } } };
  persistState();
  renderFamily();
}

/* ---------- Head and the bar with the persons ---------- */
function fmpHeadHtml() {
  const m = famDetailId ? memberById(famDetailId) : null;
  const pass = m && famDetailMode === 'pass';
  const title = pass ? tk('family.emergencyCard2') : m ? '' : { school: tk('school.title'), pets: tk('pet.pets4'), location: tk('fmp.whereIs'), health: tk('gh.title'), emergency: tk('family.emergency') }[famTab];
  if (title) return `<button type="button" class="fmp-back" data-fmp="back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span class="fam-sr">${escapeHtml(tk('cal.back'))}: </span><span class="fmp-title">${escapeHtml(title)}</span></button>`;
  return `<h2 class="fmp-title">${escapeHtml(tk('app.family'))}</h2>${fmpMayEdit(m) ? `<button type="button" class="fmp-ib" data-fmp="menus" aria-label="${escapeHtml(tk('fmp.visibility'))}" title="${escapeHtml(tk('fmp.visibility'))}">${wxIcon('sliders')}</button>` : ''}`;
}
function fmpSelected() {
  if (famDetailId) return famDetailId;
  const pet = fmpPetOpenId();
  if (pet) return 'pet:' + pet;
  if (famTab === 'overview') return 'all';
  return FMP_PERSON_TABS.includes(famTab) && memberById(famPersonId) ? famPersonId : '';
}
function fmpBarHtml() {
  const on = fmpSelected();
  const who = (id, label, full, inner, cls, color) => `<button type="button" class="fmp-who${cls}" data-fmp-who="${famAttr(id)}" aria-pressed="${on === id}" aria-label="${escapeHtml(full)}"${color ? ` style="--fam:${famAttr(color)}"` : ''}><span class="fmp-dot">${inner}</span><span>${escapeHtml(label)}</span></button>`;
  return who('all', tk('fmp.all'), tk('fmp.all'), wxIcon('users'), ' is-all', '')
    + fmpPeople().map(m => who(m.id, memberLabel(m), memberLabelRaw(m), famAvatarInner(m) + (fmpPlace(m).live ? '<span class="fam-ping"></span>' : ''), sosActiveFor(m.id) ? ' sos' : '', famColor(m))).join('')
    + fmpPets().map(p => who('pet:' + p.id, p.name || tk('search.type.pet'), p.name || '', fmpPetAva(p), '', p.color || '')).join('');
}
function fmpDrawFrame() {
  const head = document.getElementById('fmpHead'), bar = document.getElementById('fmpBar');
  if (!head || !bar) return;
  const pick = (root) => { const a = document.activeElement; return a && root.contains(a) ? a.dataset.fmpWho || a.dataset.fmp || '' : ''; };
  const focus = pick(head) || pick(bar), left = bar.scrollLeft;
  head.innerHTML = fmpHeadHtml();
  bar.classList.toggle('hidden', !members.length);
  bar.innerHTML = fmpBarHtml();
  bar.scrollLeft = left;
  const sel = bar.querySelector('[aria-pressed="true"]');
  if (sel && bar.dataset.sel !== sel.dataset.fmpWho) {
    bar.dataset.sel = sel.dataset.fmpWho;
    const r = sel.getBoundingClientRect(), b = bar.getBoundingClientRect();
    if (r.left < b.left || r.right > b.right) bar.scrollLeft += r.left - b.left - (b.width - r.width) / 2;
  }
  if (focus) { const el = bar.querySelector(`[data-fmp-who="${CSS.escape(focus)}"]`) || head.querySelector(`[data-fmp="${CSS.escape(focus)}"]`); if (el) el.focus({ preventScroll: true }); }
}

/* ---------- "All" ---------- */
function fmpTileHtml(attr, icon, label, sub, cls, vis) {
  return `<button type="button" class="fmp-tile${cls || ''}" ${attr}><span class="fmp-tile-top">${fmpIcon(icon)}${vis ? `<span class="fmp-vis">${escapeHtml(vis)}</span>` : ''}</span><span><span class="fmp-t">${escapeHtml(label)}</span>${sub ? `<span class="fmp-s">${escapeHtml(sub)}</span>` : ''}</span></button>`;
}
function fmpRowHtml(m) {
  const sos = sosActiveFor(m.id), pl = fmpPlace(m);
  return `<button type="button" class="fmp-row" data-${sos ? 'sosopen' : 'famopen'}="${famAttr(sos ? sos.id : m.id)}">
    <span class="fmp-row-ava">${famAvatarInner(m)}${pl.live ? `<span class="fam-ping" title="${escapeHtml(tk('family.liveLocation'))}"></span>` : ''}</span>
    <span class="fmp-row-main"><span class="fmp-t">${escapeHtml(memberLabel(m))}</span><span class="fmp-s">${escapeHtml(fmpNext(m) || tk('fmp.nothingToday'))}</span></span>
    <span class="fmp-row-end${sos ? ' sos' : ''}">${escapeHtml(sos ? tk('family.sosActive') : pl.sub || '')}</span>
  </button>`;
}
function fmpListHtml() {
  return fmpPeople().map(fmpRowHtml).join('') + fmpPets().map(p => `<button type="button" class="fmp-row" data-fmp-who="${famAttr('pet:' + p.id)}"><span class="fmp-row-ava">${fmpPetAva(p)}</span><span class="fmp-row-main"><span class="fmp-t">${escapeHtml(p.name || '')}</span><span class="fmp-s">${escapeHtml(tk('search.type.pet'))}</span></span></button>`).join('');
}
function fmpAllHtml() {
  if (!members.length) return `<div class="fmp"><div class="fmp-card" style="text-align:center;padding:28px 16px"><span class="fmp-t">${tk('family.noFamilyMembersYet')}</span><span class="fmp-s">${tk('family.adminCreatesMembersUnder')}</span></div></div>`;
  const tiles = [], blocks = [];
  if (famAddonTab('location')) tiles.push(fmpTileHtml('data-famtabgo="location"', 'place', tk('fmp.whereIs'), tk('fmp.mapPlaces')));
  tiles.push(fmpTileHtml('data-famtabgo="emergency"', 'lifebuoy', tk('family.emergency'), tk('fmp.emergencySub', { number: regionEmergencyCall().rescue }), ' is-alarm'));
  if (famAddonTab('school')) tiles.push(fmpTileHtml('data-famtabgo="school"', 'school', tk('school.title'), tk('family.timetableParentLettersClosure')));
  if (famAddonTab('pets')) tiles.push(fmpTileHtml('data-famtabgo="pets"', 'paw', tk('pet.pets4'), ''));
  fmpAllTiles().forEach(t => {
    const a = t.all;
    if (!a || fmpLocked(t.lock)) return;
    try {
      if (a.for && !a.for()) return;
      if (a.html) { const h = a.html(); if (h) blocks.push(h); }
      if (a.open) tiles.push(fmpTileHtml(`data-fmp-all="${famAttr(t.id)}"`, t.icon, fmpText(a.label || t.label), fmpText(a.sub)));
    } catch (e) { console.warn('[family] ' + t.id, e); }
  });
  const today = !fmpLocked('school') && paHas('school.todayCard') ? paCall('school.todayCard') || '' : '';
  return `<div class="fmp fmp-all"><div class="fmp-card is-list" id="famGrid">${fmpListHtml()}</div>
    <div class="fmp-stack"><div class="fmp-tiles">${tiles.join('')}</div>${blocks.join('')}${today}</div></div>`;
}

/* ---------- One person ---------- */
function fmpHeroSub(m) {
  const pl = fmpPlace(m), p = famPass(m.id) || {}, age = famAge(p.birth);
  if (pl.sub) return pl.sub;
  return [m.role && memberLabel(m) !== m.role ? m.role : '', age != null ? tk('family.ageYears', { n: age }) : '', famIsPet(m) && p.species ? p.species : ''].filter(Boolean).join(' · ');
}
// Banner with name, place and the buttons call / message / change the picture; also used by the emergency pass
function fmpHeroHtml(m, next) {
  const p = famPass(m.id) || {}, color = famColor(m), key = bwKey('person', m.id);
  const phone = fmpIsMe(m) ? '' : String(p.phone || '').trim();
  const band = bwBand(key, '<div class="fam-band fmp-flat" aria-hidden="true"></div>', { scenes: true, button: false });
  const btn = (attr, icon, label, tag) => `<${tag} ${attr} class="fmp-ib" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${wxIcon(icon)}</${tag}>`;
  return `<div class="fmp-hero${bwIsPicture(key) ? ' is-pic' : ''}${fmpLight(color) ? ' is-light' : ''}" data-bw-host style="--fz:${famAttr(color)}">${band}
    <div class="fmp-hero-in">
      <div style="min-width:0"><div class="fmp-hero-name">${escapeHtml(memberLabelRaw(m))}</div><div class="fmp-hero-sub" id="fmpHeroSub">${escapeHtml(fmpHeroSub(m))}</div></div>
      <div class="fmp-hero-btns">
        ${phone ? btn(`href="${famAttr(famTel(phone))}"`, 'call', tk('family.callBtn'), 'a') + btn(`href="${famAttr('sms:' + phone.replace(/[^\d+]/g, ''))}"`, 'chat', tk('famTile.message'), 'a') : ''}
        ${fmpMayEdit(m) && bwCanEdit() ? btn(`type="button" data-bw-edit="${famAttr(key)}"`, 'picture', tk('bw.edit'), 'button') : ''}
      </div>
    </div>
    ${next ? `<div class="fmp-hero-next"><b>${escapeHtml(tk('fmp.next'))}</b> ${escapeHtml(next)}</div>` : ''}
  </div>`;
}
function fmpPersonHtml(m) {
  const edit = fmpMayEdit(m);
  const tiles = fmpTilesOf(m).map(t => {
    const label = fmpText(t.label, m), vis = edit ? fmpVisLabel(m, t) : '', attr = `data-fmp-tile="${famAttr(t.id)}"`;
    if (fmpLocked(t.lock || t.id)) return fmpTileHtml(attr, 'lock', label, tk('fmp.locked'), '', vis);
    if (t.html) {
      const inner = fmpText(t.html, m);
      if (inner) return `<div class="fmp-tile-wide"><button type="button" class="fmp-tile-wide-head" ${attr}><span>${escapeHtml(label)}</span>${vis ? `<span class="fmp-vis">${escapeHtml(vis)}</span>` : ''}</button>${inner}</div>`;
    }
    return fmpTileHtml(attr, t.icon, label, fmpText(t.sub, m), '', vis);
  });
  if (edit) tiles.push(`<button type="button" class="fmp-tile is-add" data-fmp="add">${wxIcon('plus')}${escapeHtml(tk('common.add'))}</button>`);
  const next = famIsPet(m) && !fmpNext(m) ? '' : fmpNext(m) || tk('fmp.nothingToday');
  return `<div class="fmp">${fmpHeroHtml(m, next)}<div class="fmp-tiles">${tiles.join('')}</div></div>`;
}
// Redraw what changes with new locations or an SOS
function fmpRefreshLive() {
  const grid = document.getElementById('famGrid');
  if (grid) grid.innerHTML = fmpListHtml();
  const sub = document.getElementById('fmpHeroSub'), m = memberById(famDetailId);
  if (sub && m) sub.textContent = fmpHeroSub(m);
  fmpDrawFrame();
}

/* ---------- Going around ---------- */
// An area (health, school …) of a person; memberId '' = of the family
function famShowTab(tab, memberId) {
  famSetTab(tab);
  famPersonId = memberById(memberId) ? memberId : '';
  if (currentView !== 'family') setView('family'); else renderFamily();
}
function fmpPick(id) {
  if (id === 'all') { famSetTab('overview'); return; }
  if (id.indexOf('pet:') === 0) { paCall('pets.open', id.slice(4)); return; }
  const m = memberById(id);
  if (!m) return;
  const sos = sosActiveFor(id);
  if (sos) { sosOpen(sos.id); return; }
  if (famDetailId && famDetailMode === 'pass') { famOpenPass(id, 'profile'); return; }
  if (!famDetailId && FMP_PERSON_TABS.includes(famTab)) {
    const t = fmpTilesOf(m).find(x => x.id === famTab);
    if (t && (famTab !== 'school' || paCall('school.profile', id))) { t.open(m); if (famTab === t.id) { famPersonId = id; renderFamily(); } return; }
  }
  famOpenMember(id);
}
function fmpOpenTile(m, id) {
  const t = fmpTilesOf(m).find(x => x.id === id);
  if (!t) return;
  t.open(m);
  // an area that belongs to this person: the way back leads to the person
  if (currentView === 'family' && !famDetailId && famTab !== 'overview') { famPersonId = m.id; renderFamily(); }
}
function fmpDepth() {
  if (currentView !== 'family') return 0;
  if (famDetailId) return 1 + (famDetailMode === 'pass' && famPassFrom === 'profile' ? 1 : 0) + (famTab !== 'overview' ? 1 : 0);
  return famTab === 'overview' ? 0 : 1 + (memberById(famPersonId) ? 1 : 0);
}
function fmpBack() {
  if (famDetailId && famDetailMode === 'pass' && famPassFrom === 'profile') famOpenMember(famDetailId);
  else if (!famDetailId && memberById(famPersonId)) famOpenMember(famPersonId);
  else if (famDetailId && famTab !== 'overview') { famDetailId = null; renderFamily(); }
  else famSetTab('overview');
}

/* ---------- Sheets ----------
   fmpSheet(title, html, onClick): a sheet in the style of the page, also for add-ons. onClick(event, element) gets every click
   inside (element = the closest button, link or [data-go]); onInput(event) every change. Closes with ✕, a tap beside it, Escape. */
var fmpOpenSheet = null;
function fmpSheet(title, html, onClick, onInput) {
  const again = !!document.getElementById('fmpSheet');
  let wrap = document.getElementById('fmpSheet');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'fmpSheet';
    wrap.className = 'hp-overlay';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', ev => {
      if (ev.target === wrap || ev.target.closest('[data-fmp-close]')) { fmpCloseSheet(); return; }
      const el = ev.target.closest('button, a, [data-go]');
      if (el && fmpOpenSheet && fmpOpenSheet.onClick) fmpOpenSheet.onClick(ev, el);
    });
    wrap.addEventListener('change', ev => { if (fmpOpenSheet && fmpOpenSheet.onInput) fmpOpenSheet.onInput(ev); });
  }
  const back = again && fmpOpenSheet ? fmpOpenSheet.back : document.activeElement;
  const old = wrap.querySelector('.fmp-sheet'), top = old && fmpOpenSheet && fmpOpenSheet.title === title ? old.scrollTop : 0;
  fmpOpenSheet = { title: title, onClick: onClick, onInput: onInput, back: back };
  wrap.innerHTML = `<div class="hp-sheet fmp-sheet${again ? ' no-anim' : ''}" role="dialog" aria-modal="true" aria-labelledby="fmpSheetT"><div class="fmp-sheet-head"><h3 id="fmpSheetT">${escapeHtml(title)}</h3><button type="button" class="fmp-ib" data-fmp-close aria-label="${escapeHtml(tk('common.close'))}">${wxIcon('cross')}</button></div>${html}</div>`;
  const now = wrap.querySelector('.fmp-sheet');
  now.scrollTop = top;
  if (!again) { now.tabIndex = -1; now.focus({ preventScroll: true }); }
  return now;
}
function fmpCloseSheet() {
  const wrap = document.getElementById('fmpSheet'), back = fmpOpenSheet && fmpOpenSheet.back;
  if (wrap) wrap.remove();
  fmpOpenSheet = null;
  if (back && back.isConnected) { try { back.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && fmpOpenSheet) fmpCloseSheet(); });
// A switch: data-go="…" tells the click handler what it is for
function fmpSwitch(go, on, label) {
  return `<button type="button" role="switch" class="fmp-sw" data-go="${famAttr(go)}" aria-checked="${!!on}" aria-label="${escapeHtml(label)}"><i></i></button>`;
}
// One line of a sheet: icon, text, control
function fmpSetRow(icon, label, sub, control) {
  return `<div class="fmp-set">${icon ? fmpIcon(icon) : ''}<span class="fmp-set-main">${escapeHtml(label)}${sub ? `<span class="fmp-s">${escapeHtml(sub)}</span>` : ''}</span>${control || ''}</div>`;
}
function fmpOwnerTitle(m) { return fmpIsMe(m) ? tk('fmp.tilesMe') : tk('fmp.tilesOf', { name: memberLabelRaw(m) }); }
function fmpMenusSheet(memberId) {
  const m = memberById(memberId);
  if (!fmpMayEdit(m)) return;
  const tiles = fmpAllTiles().filter(t => fmpFits(m, t)), cared = fmpIsCared(m);
  const rows = tiles.map(t => {
    const s = fmpSetting(m, t), label = fmpText(t.label, m);
    if (t.fixed) return fmpSetRow(t.icon, label, '', `<span class="fmp-s">${escapeHtml(tk('fmp.visFixed'))}</span>`);
    const opts = (cared ? ['adults', 'all'] : ['me', 'adults', 'all']).map(v => `<option value="${v}"${(cared && s.vis === 'me' ? 'adults' : s.vis) === v ? ' selected' : ''}>${escapeHtml(tk({ me: 'fmp.visMe', adults: 'fmp.visAdults', all: 'fmp.visAll' }[v]))}</option>`).join('');
    const who = !s.on ? '' : t.share ? `<button type="button" class="fmp-sel" data-go="share:${famAttr(t.id)}">${escapeHtml(fmpText(t.share.label, m))}</button>`
      : `<select class="fmp-sel" data-fmp-vis="${famAttr(t.id)}" aria-label="${escapeHtml(tk('fmp.whoSees', { name: label }))}">${opts}</select>`;
    return fmpSetRow(t.icon, label, '', who + fmpSwitch('tile:' + t.id, s.on, tk('fmp.show', { name: label })));
  }).join('');
  const see = adult => tiles.filter(t => fmpVisibleFor(m, t, adult) && !(t.share && !(t.share.seen && t.share.seen(m, adult)))).map(t => fmpText(t.label, m)).join(', ') || tk('fmp.nobody');
  fmpSheet(fmpOwnerTitle(m), `<div class="fmp-card is-list">${rows}</div>
    <div class="fmp-info"><b>${escapeHtml(tk('fmp.othersSee'))}</b><span>${escapeHtml(tk('fmp.visAdults'))}: ${escapeHtml(see(true))}</span><span>${escapeHtml(tk('fmp.kids'))}: ${escapeHtml(see(false))}</span>${cared && !famIsPet(m) ? `<span class="fmp-hint">${escapeHtml(tk('fmp.childNote'))}</span>` : ''}</div>`,
  (ev, el) => {
    const go = el.dataset.go || '', id = go.slice(go.indexOf(':') + 1), t = tiles.find(x => x.id === id);
    if (!t) return;
    if (go.indexOf('share:') === 0) { t.share.open(m); return; }
    if (go.indexOf('tile:') === 0) { fmpSaveTile(m, id, { on: !fmpSetting(memberById(m.id), t).on }); fmpMenusSheet(m.id); }
  }, ev => {
    const id = ev.target.dataset && ev.target.dataset.fmpVis;
    if (id) { fmpSaveTile(m, id, { vis: ev.target.value }); fmpMenusSheet(m.id); }
  });
}
function fmpAddSheet(memberId) {
  const m = memberById(memberId);
  if (!fmpMayEdit(m)) return;
  const free = fmpAllTiles().filter(t => !t.fixed && fmpFits(m, t) && !fmpSetting(m, t).on);
  const rows = free.map(t => `<button type="button" class="fmp-set w-full text-left" data-go="${famAttr(t.id)}">${fmpIcon(t.icon)}<span class="fmp-set-main">${escapeHtml(fmpText(t.label, m))}<span class="fmp-s">${escapeHtml(fmpText(t.info, m))}</span></span>${wxIcon('plus')}</button>`).join('');
  fmpSheet(tk('common.add'), rows ? `<div class="fmp-card is-list">${rows}</div>` : `<div class="fmp-card"><p>${escapeHtml(tk('fmp.addNone'))}</p></div>`,
    (ev, el) => {
      if (!el.dataset.go) return;
      fmpCloseSheet();
      fmpSaveTile(m, el.dataset.go, { on: true, vis: fmpIsCared(m) ? 'all' : 'me' });
    });
}

/* ---------- Swiping through several values in one tile (also for add-ons) ----------
   slides: [{ label, html }]; id stays the same while the tile is drawn again, so the shown slide is kept. */
function fmpSwipeHtml(id, slides) {
  const at = Math.min(fmpSwipeAt[id] || 0, slides.length - 1);
  return `<div class="fmp-track" data-fmp-track="${famAttr(id)}">${slides.map(s => `<div class="fmp-slide">${s.html}</div>`).join('')}</div>`
    + (slides.length > 1 ? `<div class="fmp-dots">${slides.map((s, i) => `<button type="button" data-fmp-slide="${i}" aria-label="${escapeHtml(s.label)}" aria-pressed="${i === at}"><i></i></button>`).join('')}</div>` : '');
}
var fmpSwipeAt = {};
function fmpSwipeRestore(root) {
  root.querySelectorAll('[data-fmp-track]').forEach(t => { const at = fmpSwipeAt[t.dataset.fmpTrack] || 0; if (at) t.scrollLeft = at * t.clientWidth; });
}
function fmpSwiped(t) {
  if (!t.clientWidth) return;
  const at = Math.round(t.scrollLeft / t.clientWidth);
  if (fmpSwipeAt[t.dataset.fmpTrack] === at) return;
  fmpSwipeAt[t.dataset.fmpTrack] = at;
  const dots = t.nextElementSibling;
  if (dots) dots.querySelectorAll('[data-fmp-slide]').forEach((d, i) => d.setAttribute('aria-pressed', String(i === at)));
}

/* ---------- Wiring (called by wireFamily in js/family.js) ---------- */
function fmpWire() {
  const head = document.getElementById('fmpHead'), bar = document.getElementById('fmpBar'), pane = document.getElementById('famPane');
  const act = ev => {
    const b = ev.target.closest('[data-fmp]');
    if (!b) return false;
    const a = b.dataset.fmp;
    if (a === 'back') fmpBack();
    else if (a === 'menus') fmpMenusSheet(famDetailId);
    else if (a === 'add') fmpAddSheet(famDetailId);
    return true;
  };
  head.addEventListener('click', act);
  // the persons: a tap chooses, holding opens the same popup as the family tile of the overview
  let timer = 0, held = false, at = null;
  const stop = () => { clearTimeout(timer); at = null; };
  const hold = b => { stop(); if (held || !memberById(b.dataset.fmpWho)) return; held = true; if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) { /* ignore */ } } ofsOpen(b.dataset.fmpWho); };
  bar.addEventListener('pointerdown', ev => {
    const b = ev.target.closest('[data-fmp-who]');
    held = false; stop();
    if (!b || ev.button) return;
    at = [ev.clientX, ev.clientY];
    timer = setTimeout(() => hold(b), FMP_HOLD_MS);
  });
  bar.addEventListener('pointermove', ev => { if (at && Math.hypot(ev.clientX - at[0], ev.clientY - at[1]) > 10) stop(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => bar.addEventListener(n, stop));
  bar.addEventListener('contextmenu', ev => { const b = ev.target.closest('[data-fmp-who]'); if (b) { ev.preventDefault(); hold(b); } });
  bar.addEventListener('click', ev => {
    const b = ev.target.closest('[data-fmp-who]');
    if (held) { held = false; return; }
    if (b) fmpPick(b.dataset.fmpWho);
  });
  pane.addEventListener('click', ev => {
    if (act(ev)) return;
    const who = ev.target.closest('[data-fmp-who]');
    if (who) { fmpPick(who.dataset.fmpWho); return; }
    const dot = ev.target.closest('[data-fmp-slide]');
    if (dot) {
      const t = dot.parentElement.previousElementSibling;
      t.scrollTo({ left: Number(dot.dataset.fmpSlide) * t.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    const all = ev.target.closest('[data-fmp-all]');
    if (all) { const t = fmpAllTiles().find(x => x.id === all.dataset.fmpAll); if (t) t.all.open(); return; }
    const tile = ev.target.closest('[data-fmp-tile]');
    if (tile && famDetailId) fmpOpenTile(memberById(famDetailId), tile.dataset.fmpTile);
  });
  pane.addEventListener('scroll', ev => { if (ev.target.dataset && ev.target.dataset.fmpTrack) fmpSwiped(ev.target); }, { capture: true, passive: true });
  // the back button of the phone; js/returnkey.js is loaded later
  document.addEventListener('DOMContentLoaded', () => { if (typeof ztAddLevels === 'function') ztAddLevels({ depth: fmpDepth, step: fmpBack }); });
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('familypage');
