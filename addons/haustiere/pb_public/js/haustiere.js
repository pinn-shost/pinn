/* pinn. add-on "Pets" (js/haustiere.js, add-on 1.0.0 – since pinn. 1.173.0; until 1.172 part of js/familie.js)
   Classic script, loaded by pinn. after the start (js/erweiterungen.js) – after its texts i18n/haustiere.<language>.js and
   css/haustiere.css. Shares the global scope with pinn.
   Contents (moved unchanged from js/familie.js, only the popup container and the wiring at the end are new):
   - tab "Pets" of the family page: list, profile of a pet, care (vaccination …), diary (walks, feeding, medication),
     feeding times, roster, weight, pet feeder (Home Assistant), sitter text, missing poster,
   - the pets in the family tile, in the weekly preview and in Health (emergency data), the quick card on the family page,
   - shortcut "Pet" (id "haustier" as before) with its quick window, search, link ?haustier=<id>.
   Push reminders: pb_hooks/haustiere.pb.js + pinn-haustiere.js of the add-on. The data stays in the family data of pinn.
   (pets, petLog; declared in js/zustand.js of pinn., data area "haustiere") – switching the add-on off only hides it.
   What pinn. provides for it: see COMPATIBILITY.md. */

// The popup of the pets (until pinn. 1.172 in src/teile/popups/familie.html)
function ptEnsureModal() {
  if (document.getElementById('ptModal')) return;
  const tpl = document.createElement('template');
  tpl.innerHTML = PT_MODAL_HTML;
  const el = tpl.content.firstElementChild;
  document.body.appendChild(el);
  try { if (window.PINN_I18N && PINN_I18N.apply) PINN_I18N.apply(el); } catch (e) { /* texts follow with the next language change */ }
}
var PT_MODAL_HTML = `<div id="ptModal" class="hidden fixed inset-0 bg-ink/30 backdrop-blur-sm z-[300] grid place-items-center p-4 sm:p-6">
  <div class="relative bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 max-h-[90vh] overflow-y-auto fade-in">
    <button data-tk-attr="aria-label:common.close" id="ptModalClose" type="button" class="absolute top-3 right-3 w-7 h-7 rounded-full text-ink/40 hover:text-ink hover:bg-ink/5 transition grid place-items-center text-lg leading-none select-none" aria-label="Close">×</button>
    <div id="ptModalBody"></div>
  </div>
</div>`;
ptEnsureModal();

/* ==========================================================
   Family → Pets
   ----------------------------------------------------------
   Pets are not family members with a profile, they stand on their own in the family data –
   so they can be changed offline and are merged without overwriting each other (lists with IDs):
   - pets: [{ id, name, species, emoji, photo, color, breed, sex ('m'|'w'), neutered, birth, since,
       chip, passNo, insurance, insuranceNo, vet, vetPhone, vetAddress, emergencyVet, emergencyVetPhone,
       allergies, conditions, notes (nature & quirks), sitter (for the pet sitter),
       feed: { brand, amount, times: ['07:00', …], pantryId }, walks (walk goal per day),
       feeder: { on, every (refill every x days), last, entity (fill level sensor in Home Assistant), below } (1.62),
       roster: { '1'…'7': [member IDs] } (who is on duty on which weekday), owners: [member IDs],
       trackerId (device from the location), push (reminders), meds: [{ id, name, dose, times }],
       care: [{ id, type, title, last, every (days, 0 = once), next, note }],
       weights: [{ id, date, kg }], gone (date, rainbow bridge), created, updated }]
   - petLog: [{ id, pet, kind: 'gassi'|'futter'|'med'|'notiz'|'vorsorge', day, at, by (member ID), min, slot, note, careId + prev (vorsorge) }]
     (only the last 60 days are kept)
   Push reminders (care due, birthday, pet feeder): pb_hooks/haustiere.pb.js + pinn-haustiere.js.
   ========================================================== */
var PT_SPECIES = [
  { id: 'hund', emoji: '🐶', label: tk('pet.dog'), walks: 3, feed: ['07:00', '18:00'], emojis: ['🐶', '🐕', '🦮', '🐕‍🦺', '🐩'] },
  { id: 'katze', emoji: '🐱', label: tk('pet.cat'), walks: 0, feed: ['07:00', '18:00'], emojis: ['🐱', '🐈', '🐈‍⬛'] },
  { id: 'kaninchen', emoji: '🐰', label: tk('pet.rabbit'), walks: 0, feed: ['08:00', '18:00'], emojis: ['🐰', '🐇'] },
  { id: 'meerschweinchen', emoji: '🐹', label: tk('pet.guineaPig'), walks: 0, feed: ['08:00', '18:00'], emojis: ['🐹'] },
  { id: 'hamster', emoji: '🐹', label: tk('pet.hamsterMouse'), walks: 0, feed: ['19:00'], emojis: ['🐹', '🐭', '🐁'] },
  { id: 'vogel', emoji: '🐦', label: tk('pet.bird'), walks: 0, feed: ['08:00'], emojis: ['🐦', '🦜', '🐤'] },
  { id: 'fisch', emoji: '🐠', label: tk('pet.fish'), walks: 0, feed: ['08:00'], emojis: ['🐠', '🐟', '🐡'] },
  { id: 'reptil', emoji: '🦎', label: tk('pet.reptile'), walks: 0, feed: [], emojis: ['🦎', '🐢', '🐍'] },
  { id: 'pferd', emoji: '🐴', label: tk('pet.horse'), walks: 0, feed: ['07:00', '18:00'], emojis: ['🐴', '🐎'] },
  { id: 'sonstiges', emoji: '🐾', label: tk('pet.otherPet'), walks: 0, feed: [], emojis: ['🐾', '🐿️', '🦔', '🐓', '🐐'] },
];
var PT_CARE_TYPES = [
  { id: 'impfung', icon: '💉', label: tk('pet.vaccination') },
  { id: 'wurmkur', icon: '🪱', label: tk('pet.deworming') },
  { id: 'parasiten', icon: '🛡️', label: tk('lists.t.i.fleaTickProtection') },
  { id: 'tierarzt', icon: '🩺', label: tk('family.vet') },
  { id: 'medikament', icon: '💊', label: tk('family.medication') },
  { id: 'zahn', icon: '🦷', label: tk('pet.teeth') },
  { id: 'krallen', icon: '✂️', label: tk('pet.clawsHooves') },
  { id: 'pflege', icon: '🛁', label: tk('pet.grooming') },
  { id: 'reinigung', icon: '🧽', label: tk('pet.cleaning') },
  { id: 'sonstiges', icon: '📌', label: tk('contract.docType.other') },
];
// Suggestions per species: [species, title, every x days]
var PT_CARE_PRESETS = {
  hund: [['impfung', tk('pet.rabiesVaccination'), 1095], ['impfung', tk('pet.combinedVaccinationDhppiL'), 365], ['wurmkur', tk('pet.deworming'), 90], ['parasiten', tk('lists.t.i.fleaTickProtection'), 30], ['tierarzt', tk('pet.annualVetCheckUp'), 365], ['krallen', tk('pet.trimClaws'), 42]],
  katze: [['impfung', tk('pet.catFluPanleukopeniaRcp'), 365], ['impfung', tk('pet.rabiesVaccinationOutdoorCat'), 1095], ['wurmkur', tk('pet.deworming'), 90], ['parasiten', tk('lists.t.i.fleaTickProtection'), 30], ['tierarzt', tk('pet.annualVetCheckUp'), 365]],
  kaninchen: [['impfung', tk('pet.rhdVaccination'), 365], ['impfung', tk('pet.myxomatosisVaccination'), 365], ['krallen', tk('pet.trimClaws'), 42], ['zahn', tk('pet.checkTeeth'), 180], ['reinigung', tk('pet.deepCleanHutch'), 14]],
  meerschweinchen: [['krallen', tk('pet.trimClaws'), 42], ['zahn', tk('pet.checkTeeth'), 180], ['reinigung', tk('pet.deepCleanHutch'), 14], ['tierarzt', tk('pet.healthCheck'), 365]],
  hamster: [['reinigung', tk('pet.deepCleanCage'), 30], ['tierarzt', tk('pet.healthCheck'), 365]],
  vogel: [['reinigung', tk('pet.deepCleanCage'), 14], ['krallen', tk('pet.checkClawsBeak'), 90], ['tierarzt', tk('pet.healthCheck'), 365]],
  fisch: [['reinigung', tk('pet.partialWaterChange'), 7], ['reinigung', tk('pet.cleanFilter'), 30], ['sonstiges', tk('pet.testWaterQuality'), 14]],
  reptil: [['reinigung', tk('pet.cleanTerrarium'), 30], ['sonstiges', tk('pet.replaceUvLamp'), 365], ['tierarzt', tk('pet.healthCheck'), 365]],
  pferd: [['krallen', tk('pet.farrier'), 49], ['wurmkur', tk('pet.deworming'), 90], ['impfung', tk('pet.fluTetanusVaccination'), 180], ['zahn', tk('pet.dentalCheck'), 365]],
  sonstiges: [['tierarzt', tk('pet.healthCheck'), 365]],
};
var PT_LOG_DAYS = 60;
var PT_COLORS = ['#B5651D', '#8D6E63', '#C0567A', '#3B7EA1', '#2A9D8F', '#5E8C31', '#9C4DCC', '#D4A017', '#546E7A', '#D9822B'];
var ptDetailId = null;   // opened pet (tab "Pets")
var ptModalState = null; // { kind, … }
var ptShowGone = false;

function ptList() { return (Array.isArray(pets) ? pets : []).filter(p => p && p.id && p.name); }
function ptActive() { return ptList().filter(p => !p.gone); }
function ptById(id) { return ptList().find(p => p.id === id) || null; }
function ptSpecies(id) { return PT_SPECIES.find(s => s.id === id) || PT_SPECIES[PT_SPECIES.length - 1]; }
function ptCareType(id) { return PT_CARE_TYPES.find(t => t.id === id) || PT_CARE_TYPES[PT_CARE_TYPES.length - 1]; }
function ptId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function ptToday() { return isoDate(new Date()); }
function ptIso(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')); }
function ptCanEdit() { return !isCurrentUserGuest() && !childLockActive(); }
function ptColor(p) { return (p && p.color) || '#B5651D'; }
function ptAvatarInner(p) {
  if (p && p.photo) return `<span class="fam-ava-in"><img src="${famAttr(p.photo)}" alt="" /></span>`;
  return `<span class="fam-ava-in">${escapeHtml((p && p.emoji) || ptSpecies(p && p.species).emoji)}</span>`;
}
function ptAge(p) {
  if (!p || !ptIso(p.birth)) return null;
  const [y, m, d] = p.birth.split('-').map(Number);
  const end = ptIso(p.gone) ? new Date(p.gone + 'T12:00:00') : new Date();
  let months = (end.getFullYear() - y) * 12 + (end.getMonth() + 1 - m);
  if (end.getDate() < d) months--;
  if (months < 0) return null;
  return { years: Math.floor(months / 12), months };
}
function ptAgeText(p) {
  const a = ptAge(p);
  if (!a) return '';
  if (a.years >= 1) return tk('family.ageYears', { n: a.years });
  return tk('pet.ageMonths', { n: a.months });
}
function ptSubLine(p) {
  const sp = ptSpecies(p.species);
  const sex = p.sex === 'm' ? '♂' : p.sex === 'w' ? '♀' : '';
  return [p.breed || sp.label, ptAgeText(p), sex ? sex + (p.neutered ? (' ' + tk('pet.neutered')) : '') : ''].filter(Boolean).join(' · ');
}
// Birthday: days until the next one (0 = today), null without a date
function ptBirthdayIn(p) {
  if (!p || !ptIso(p.birth) || p.gone) return null;
  const [, m, d] = p.birth.split('-').map(Number);
  const now = new Date(); now.setHours(0, 0, 0, 0);
  let next = birthdayInYear(now.getFullYear(), m, d);
  if (next < now) next = birthdayInYear(now.getFullYear() + 1, m, d);
  return Math.round((next - now) / 86400000);
}

/* ---------- Care ---------- */
function ptCareNext(c) {
  if (!c) return '';
  if (ptIso(c.next)) return c.next;
  const every = Number(c.every) || 0;
  if (ptIso(c.last) && every > 0) return addDaysToDateStr(c.last, every);
  return '';
}
function ptCareDays(c) {
  const n = ptCareNext(c);
  return n ? daysBetweenDateStrs(ptToday(), n) : null;
}
function ptCareState(c) {
  const d = ptCareDays(c);
  if (d === null) return 'none';
  if (d < 0) return 'over';
  if (d === 0) return 'today';
  if (d <= 14) return 'soon';
  return 'ok';
}
function ptCareSorted(p) {
  const rank = { over: 0, today: 1, soon: 2, ok: 3, none: 4 };
  return (Array.isArray(p.care) ? p.care : []).slice().sort((a, b) => {
    const ra = rank[ptCareState(a)], rb = rank[ptCareState(b)];
    if (ra !== rb) return ra - rb;
    return String(ptCareNext(a) || '9999').localeCompare(String(ptCareNext(b) || '9999'));
  });
}
function ptCareDueText(c) {
  const d = ptCareDays(c);
  if (d === null) return c.last ? tk('pet.lastOn', { date: famFmtDate(c.last) }) : tk('pet.noDateYet');
  if (d < 0) return d === -1 ? tk('pet.dueSinceYesterday') : tk('pet.overdueDays', { n: -d });
  if (d === 0) return tk('pet.dueToday');
  if (d === 1) return tk('pet.dueTomorrow');
  if (d <= 60) return tk('pet.days2', { days: d });
  return 'am ' + famFmtDate(ptCareNext(c));
}
function ptOverdue(p) { return p.gone ? [] : (Array.isArray(p.care) ? p.care : []).filter(c => ['over', 'today'].includes(ptCareState(c))); }
function ptSoon(p, days) { return p.gone ? [] : (Array.isArray(p.care) ? p.care : []).filter(c => { const d = ptCareDays(c); return d !== null && d >= 0 && d <= days; }); }

/* ---------- Diary (walks, feeding, medication) ---------- */
function ptLog() { return Array.isArray(petLog) ? petLog : []; }
function ptLogOf(petId, kind, day) { return ptLog().filter(x => x && x.pet === petId && (!kind || x.kind === kind) && (!day || x.day === day)); }
function ptTrimLog(list) {
  const old = addDaysToDateStr(ptToday(), -PT_LOG_DAYS);
  return list.filter(x => x && x.day && x.day >= old);
}
function ptAddLog(entry) {
  const me = currentMember();
  const now = new Date();
  const e = { id: ptId('pl'), day: isoDate(now), at: now.getTime(), by: me ? me.id : '', ...entry };
  Object.keys(e).forEach(k => { if (e[k] === '' || e[k] === undefined || e[k] === null) delete e[k]; });
  petLog = ptTrimLog([...ptLog(), e]);
  persistState();
  return e;
}
function ptRemoveLog(id) {
  petLog = ptLog().filter(x => x.id !== id);
  persistState();
}
function ptFeedTimes(p) { return (p.feed && Array.isArray(p.feed.times) ? p.feed.times : []).filter(t => /^\d{2}:\d{2}$/.test(t)).sort(); }
function ptFedSlot(p, t, day) { return ptLogOf(p.id, 'futter', day || ptToday()).find(x => x.slot === t) || null; }
function ptWalksToday(p) { return ptLogOf(p.id, 'gassi', ptToday()); }
function ptOnDuty(p, day) {
  const d = day ? new Date(day + 'T12:00:00') : new Date();
  const wd = String(((d.getDay() + 6) % 7) + 1); // 1 = Monday
  const ids = (p.roster && Array.isArray(p.roster[wd])) ? p.roster[wd] : [];
  return ids.map(id => memberById(id)).filter(Boolean);
}
function ptWhoName(id) { const m = id ? memberById(id) : null; return m ? memberLabel(m) : ''; }
function ptTimeOf(ms) { return new Date(ms).toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' }); }

/* ---------- Saving ---------- */
function ptUpdate(id, fn) {
  pets = ptList().map(p => (p.id === id ? { ...fn(p), updated: Date.now() } : p));
  persistState();
}
function ptRefresh() {
  if (currentView === 'familie') renderFamily();
  try { if (currentView === 'uebersicht') renderFamilyTile(); } catch (e) { /* ignore */ }
}

/* ---------- Tab "Pets" ---------- */
function ptLegacyMembers() {
  const taken = new Set(ptList().map(p => p.fromMember).filter(Boolean));
  return members.filter(m => famIsPet(m) && !taken.has(m.id));
}
/* ---------- Banner of the pets page ----------
   Since 1.162.0 calm banners (js/banner.js): the list shows the species of the family as thin line icons, every pet has
   its own banner by species (pnPetBandHtml). (1.138.0 – 1.161.x: meadow with walking figures.) */
function ptSceneHtml(list) {
  return pnPetsBandHtml(list);
}
function ptListHeroHtml(act) {
  const feedAll = act.reduce((n, p) => n + ptFeedTimes(p).length, 0);
  const fedAll = act.reduce((n, p) => n + ptFeedTimes(p).filter(t => ptFedSlot(p, t)).length, 0);
  const walkAll = act.reduce((n, p) => n + (Number(p.walks) || 0), 0);
  const walkDone = act.reduce((n, p) => n + ((Number(p.walks) || 0) ? Math.min(ptWalksToday(p).length, Number(p.walks) || 0) : 0), 0);
  const chips = [];
  if (act.length) chips.push(`<span class="vt-chip">🐾 ${act.length}</span>`);
  if (feedAll) chips.push(`<span class="vt-chip${fedAll >= feedAll ? '' : ' muted'}">🍖 ${fedAll}/${feedAll}</span>`);
  if (walkAll) chips.push(`<span class="vt-chip${walkDone >= walkAll ? '' : ' muted'}">🦮 ${walkDone}/${walkAll}</span>`);
  return `<div class="fz-hero pt-listhero" style="--fz:var(--c-pine)">
    ${bwBand('tiere', ptSceneHtml(act), { classic: () => pnClassicPetsHtml(act) })}
    <div class="pt-listhero-body"><h3 class="font-serif text-xl leading-tight">${tk('pet.pets')}</h3>${chips.length ? `<div class="flex items-center gap-1.5 flex-wrap">${chips.join('')}</div>` : ''}</div>
  </div>`;
}
function ptPaneHtml() {
  if (ptDetailId && ptById(ptDetailId)) return ptProfileHtml(ptById(ptDetailId));
  ptDetailId = null;
  const act = ptActive();
  const gone = ptList().filter(p => p.gone);
  const can = ptCanEdit();
  const out = [ptListHeroHtml(act)];
  if (!act.length && !gone.length) {
    out.push(`<div class="fam-card pt-empty">
      <div class="pt-empty-paws" aria-hidden="true"><span>🐾</span><span>🐶</span><span>🐱</span><span>🐰</span><span>🐾</span></div>
      <div class="font-serif text-lg mb-1">${tk('pet.pets')}</div>
      <p class="text-sm text-ink/55 mb-3">${tk('pet.feedingWalksVaccinationsVet')}</p>
      ${can ? ('<button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-pt="new">' + tk('pet.addPet') + '</button>') : ''}
    </div>`);
  } else {
    out.push(`<div class="pt-grid">${act.map(ptCardHtml).join('')}${can ? `<button type="button" class="pt-card pt-add" data-pt="new"><span class="pt-add-ic">＋</span><span class="text-sm font-medium">${tk('search.type.pet')}</span></button>` : ''}</div>`);
    const due = [];
    act.forEach(p => ptSoon(p, 7).concat(ptOverdue(p)).forEach(c => { if (!due.some(x => x.c.id === c.id)) due.push({ p, c }); }));
    due.sort((a, b) => String(ptCareNext(a.c)).localeCompare(String(ptCareNext(b.c))));
    if (due.length) {
      out.push(`<div class="fam-card"><div class="fz-h">${tk('pet.comingUp')}</div>${due.slice(0, 8).map(({ p, c }) => ptCareRowHtml(p, c, true)).join('')}</div>`);
    }
    const walkers = ptActive().filter(p => (Number(p.walks) || 0) > 0);
    if (walkers.length) out.push(ptWalkWeekHtml(walkers));
  }
  const legacy = ptLegacyMembers();
  if (legacy.length && can) {
    out.push(`<div class="fam-card pt-legacy"><div class="fz-h">${tk('pet.movePets')}</div>
      <p class="text-xs text-ink/55 mb-2">${tk('pet.theseAnimalsStillSet')}</p>
      <div class="flex flex-wrap gap-2">${legacy.map(m => `<button type="button" class="fz-mini-btn" data-pt="adopt" data-id="${famAttr(m.id)}">${escapeHtml(m.avatar || '🐾')} <span>${escapeHtml(memberLabel(m))}</span></button>`).join('')}</div></div>`);
  }
  if (gone.length) {
    out.push(`<div class="fam-card pt-gone-card"><button type="button" class="pt-gone-h" data-pt="togglegone"><span>${tk('pet.memory')}</span><b>${gone.length}</b><span class="ml-auto text-ink/40">${ptShowGone ? '▾' : '▸'}</span></button>
      ${ptShowGone ? `<div class="pt-grid mt-2">${gone.map(ptCardHtml).join('')}</div>` : ''}</div>`);
  }
  return out.join('');
}
function ptCardHtml(p) {
  const color = ptColor(p);
  const over = ptOverdue(p);
  const bd = ptBirthdayIn(p);
  const feed = ptFeedTimes(p);
  const fed = feed.filter(t => ptFedSlot(p, t)).length;
  const walks = Number(p.walks) || 0;
  const w = ptWalksToday(p).length;
  const stats = [];
  if (!p.gone && feed.length) stats.push(`<span class="pt-stat${fed >= feed.length ? ' ok' : ''}">🍖 <b>${fed}/${feed.length}</b></span>`);
  if (!p.gone && walks) stats.push(`<span class="pt-stat${w >= walks ? ' ok' : ''}">🦮 <b>${w}/${walks}</b></span>`);
  let badge = '';
  if (bd === 0) badge = '<span class="pt-badge bday">🎂</span>';
  else if (over.length) badge = `<span class="pt-badge warn" title="${escapeHtml(tk('pet.due'))}">${over.length}</span>`;
  return `<button type="button" class="pt-card${p.gone ? ' gone' : ''}" data-pt="open" data-id="${famAttr(p.id)}" style="--pt:${famAttr(color)}">
    <span class="pt-card-band"></span>
    <span class="fam-ava pt-ava" style="--fam:${famAttr(color)}">${ptAvatarInner(p)}${badge}</span>
    <span class="pt-card-name">${escapeHtml(p.name)}</span>
    <span class="pt-card-sub">${escapeHtml(p.gone ? '🌈' : (p.breed || ptSpecies(p.species).label))}</span>
    ${stats.length ? `<span class="pt-stats">${stats.join('')}</span>` : ''}
  </button>`;
}
function ptCareRowHtml(p, c, withName) {
  const st = ptCareState(c);
  const t = ptCareType(c.type);
  const can = ptCanEdit() && !p.gone;
  return `<div class="pt-care-row ${st}">
    <button type="button" class="pt-care-main" data-pt="care" data-id="${famAttr(p.id)}" data-cid="${famAttr(c.id)}"${can ? '' : ' disabled'}>
      <span class="pt-care-ic">${t.icon}</span>
      <span class="min-w-0 flex-1 text-left">
        <span class="block text-sm truncate">${withName ? `<b>${escapeHtml(p.name)}</b> · ` : ''}<span>${escapeHtml(c.title || t.label)}</span></span>
        <span class="pt-care-when">${escapeHtml(ptCareDueText(c))}</span>
      </span>
    </button>
    ${can && st !== 'none' ? `<button type="button" class="pt-done-btn" data-pt="caredone" data-id="${famAttr(p.id)}" data-cid="${famAttr(c.id)}" title="${escapeHtml(tk('school.done2'))}">✓</button>` : ''}
  </div>`;
}
// Walks of the last 7 days (minutes per day, who was out the most)
function ptWalkWeekHtml(list) {
  const days = [...Array(7)].map((_, i) => addDaysToDateStr(ptToday(), i - 6));
  const per = days.map(d => list.reduce((s, p) => s + ptLogOf(p.id, 'gassi', d).reduce((a, x) => a + (Number(x.min) || 20), 0), 0));
  const max = Math.max(30, ...per);
  const by = {};
  list.forEach(p => ptLog().filter(x => x.pet === p.id && x.kind === 'gassi' && x.day >= days[0]).forEach(x => { if (x.by) by[x.by] = (by[x.by] || 0) + (Number(x.min) || 20); }));
  const top = Object.keys(by).sort((a, b) => by[b] - by[a]).filter(id => memberById(id));
  const total = per.reduce((a, b) => a + b, 0);
  return `<div class="fam-card"><div class="fz-h">🦮 ${tk('pet.walks7Days')}</div>
    <div class="pt-bars">${days.map((d, i) => `<div class="pt-bar${d === ptToday() ? ' today' : ''}"><span class="pt-bar-col"><span style="height:${Math.round(per[i] / max * 100)}%"></span></span><small>${escapeHtml(new Date(d + 'T12:00:00').toLocaleDateString(sysLocale(), { weekday: 'narrow' }))}</small></div>`).join('')}</div>
    <div class="pt-walk-sum"><span><b>${Math.round(total / 60 * 10) / 10}</b> <span>${tk('pet.hrsOutWalking')}</span></span>${top.length ? `<span>🏆 <b>${escapeHtml(ptWhoName(top[0]))}</b></span>` : ''}</div>
  </div>`;
}

/* ---------- Profile of a pet ---------- */
function ptProfileHtml(p) {
  const color = ptColor(p);
  const sp = ptSpecies(p.species);
  const can = ptCanEdit() && !p.gone;
  const bd = ptBirthdayIn(p);
  const age = ptAge(p);
  const btns = [];
  if (!p.gone && (Number(p.walks) || 0) > 0 && can) btns.push(`<button type="button" class="fz-act-btn primary" data-pt="walk" data-id="${famAttr(p.id)}"><span class="fz-ti">🦮</span>${tk('pet.walk')}</button>`);
  if (!p.gone && ptFeedTimes(p).length && can) btns.push(`<button type="button" class="fz-act-btn" data-pt="feednext" data-id="${famAttr(p.id)}"><span class="fz-ti">🍖</span>${tk('pet.fed')}</button>`);
  if (p.vetPhone) btns.push(`<a class="fz-act-btn" href="${famAttr(famTel(p.vetPhone))}"><span class="fz-ti">🩺</span>${tk('family.vet')}</a>`);
  if (ptCanEdit()) btns.push(`<button type="button" class="fz-act-btn" data-pt="edit" data-id="${famAttr(p.id)}"><span class="fz-ti">✏️</span>${tk('common.edit')}</button>`);
  const out = [];
  out.push(`<button type="button" class="self-start text-sm text-ink/55 hover:text-pine -mb-1" data-pt="back">${tk('pet.pets2')}</button>`);
  out.push(`<div class="fz-hero pt-hero" style="--fz:${famAttr(color)}">
    ${bwBand(bwKey('tier', p.id), pnPetBandHtml(p.species, color), { classic: () => pnClassicPetHtml(p.species) })}
    <div class="fam-hero-ava"><span class="fam-ava big" style="--fam:${famAttr(color)}">${ptAvatarInner(p)}</span></div>
    <div class="fam-hero-body">
      <div class="flex items-center gap-2 flex-wrap">
        <div class="font-serif text-xl">${escapeHtml(p.name)}</div>
        ${bd === 0 ? ('<span class="pt-pill bday">🎂 <span>' + tk('pet.birthday') + '</span></span>') : bd !== null && bd <= 14 ? `<span class="pt-pill">🎂 <span>${escapeHtml(bd === 1 ? tk('contract.tomorrow') : tk('pet.days2', { days: bd }))}</span></span>` : ''}
      </div>
      <div class="text-xs text-ink/50 mt-0.5">${escapeHtml(ptSubLine(p))}</div>
      ${btns.length ? `<div class="flex gap-2 mt-3">${btns.join('')}</div>` : ''}
    </div>
  </div>`);
  if (bd === 0) out.push(`<div class="pt-bday-card"><span class="pt-bday-ic">🎂</span><div><div class="text-sm font-semibold">${escapeHtml(p.name)} <span>${tk('pet.hasBirthdayToday')}</span></div>${age && age.years ? `<div class="text-xs" style="opacity:.8">${escapeHtml(age.years === 1 ? tk('rotation.year') : age.years + (' ' + tk('family.years')))} 🐾</div>` : ''}</div></div>`);
  if (p.gone) out.push(`<div class="fam-card pt-memorial"><div class="text-3xl mb-1">🌈</div><div class="font-serif text-lg">${tk('pet.memory2')}</div><p class="text-sm text-ink/55">${escapeHtml([ptIso(p.birth) ? famFmtDate(p.birth) : '', famFmtDate(p.gone)].filter(Boolean).join(' – '))}</p></div>`);

  if (!p.gone) {
    out.push(ptTodayHtml(p));
    // Care
    const care = ptCareSorted(p);
    const presets = (PT_CARE_PRESETS[p.species] || []).filter(([, title]) => !(p.care || []).some(c => c.title === title));
    out.push(`<div class="fam-card"><div class="flex items-center justify-between gap-2 mb-1"><div class="fz-h" style="margin-bottom:0">${tk('pet.healthPrevention')}</div>${can ? `<button type="button" class="fz-mini-btn" data-pt="careadd" data-id="${famAttr(p.id)}">${tk('pet.prevention')}</button>` : ''}</div>
      ${care.length ? care.map(c => ptCareRowHtml(p, c, false)).join('') : ('<p class="text-sm text-ink/50 py-1">' + tk('pet.vaccinationsDewormingFleaTick') + '</p>')}
      ${can && presets.length ? `<button type="button" class="pt-suggest" data-pt="presets" data-id="${famAttr(p.id)}">✨ <span>${tk('pet.suggestions')}</span> <b>${escapeHtml(sp.label)}</b> <span class="text-ink/45">(${presets.length})</span></button>` : ''}
    </div>`);
    // Medication
    const meds = (Array.isArray(p.meds) ? p.meds : []).filter(m => m && m.name);
    if (meds.length) {
      out.push(`<div class="fam-card"><div class="fz-h">${tk('pet.medication')}</div>${meds.map(m => {
        const todayN = ptLogOf(p.id, 'med', ptToday()).filter(x => x.note === m.name).length;
        return `<div class="pt-med-row"><span class="min-w-0 flex-1"><span class="block text-sm font-medium">${escapeHtml(m.name)}</span>${m.dose || m.times ? `<span class="block text-[11px] text-ink/50">${escapeHtml([m.dose, m.times].filter(Boolean).join(' · '))}</span>` : ''}</span>
          ${can ? `<button type="button" class="fz-mini-btn${todayN ? ' primary' : ''}" data-pt="medgiven" data-id="${famAttr(p.id)}" data-name="${famAttr(m.name)}">${todayN ? '✓ ' + todayN + '×' : ('<span>' + tk('pet.given') + '</span>')}</button>` : ''}</div>`;
      }).join('')}</div>`);
    }
  }
  // Weight
  out.push(ptWeightHtml(p));
  // Food
  if (!p.gone) {
    const f = p.feed || {};
    const times = ptFeedTimes(p);
    const pi = f.pantryId ? (pantryItems || []).find(x => x.id === f.pantryId) : null;
    if (f.brand || f.amount || times.length || pi) {
      const low = pi && Number(pi.minQty) > 0 && Number(pi.qty) <= Number(pi.minQty);
      out.push(`<div class="fam-card"><div class="fz-h">${tk('pet.food')}</div>
        ${famRow(tk('pet.food2'), f.brand)}${famRow(tk('pet.amountPerMeal'), f.amount)}${famRow(tk('pet.feedingTimes'), times.map(t => (ptMealNote(p, t) ? t + ' (' + ptMealNote(p, t) + ')' : t)).join(' · '))}
        ${pi ? `<div class="fam-row"><div class="fam-k">${tk('pet.pantry')}</div><div class="fam-v"><b>${escapeHtml(String(pi.qty != null ? pi.qty : '–'))}</b> ${escapeHtml(pi.unit || '')} <span class="text-ink/50">· ${escapeHtml(pi.name)}</span>${low ? ' <span class="pt-pill warn">knapp</span>' : ''}</div></div>` : ''}
        ${can ? `<div class="flex gap-2 mt-2 flex-wrap"><button type="button" class="fz-mini-btn" data-pt="foodshop" data-id="${famAttr(p.id)}">🛒 <span>${tk('pet.addShoppingList')}</span></button>${pi && isViewAllowed('vorrat') ? ('<button type="button" class="fz-mini-btn" data-pt="pantry">🥫 <span>' + tk('nav.pantry') + '</span></button>') : ''}</div>` : ''}
      </div>`);
    }
    out.push(ptFeederHtml(p));
    if (Object.values(p.roster || {}).some(a => Array.isArray(a) && a.length) || can) out.push(ptRosterHtml(p));
  }
  // Tracker
  const g = p.trackerId && famOrtungAllowed() ? famDevice(p.trackerId) : null;
  if (g) {
    const pos = g.teilen ? g.position : null;
    const pl = pos ? famPlace(pos.ort) : null;
    out.push(`<div class="fam-card"><div class="fz-h">${tk('pet.tracker')}</div>
      <div class="flex items-center gap-3"><span class="text-2xl">${famIsLive(g) ? '<span class="fam-dot"></span>' : ''}${escapeHtml(g.emoji || '📡')}</span>
        <div class="min-w-0 flex-1"><div class="text-sm font-medium">${escapeHtml(pl ? pl.emoji + ' ' + pl.name : (pos ? (famIsLive(g) ? tk('loc.statusOnTheWay') : tk('loc.statusLastSeen')) : tk('pet.noLocation')))}</div>${pos ? `<div class="text-[11px] text-ink/50">${escapeHtml(famAgo(pos.zeit))}</div>` : ''}</div>
        ${pos ? `<button type="button" class="fz-mini-btn" data-pt="map" data-id="${famAttr(g.id)}">🗺 <span>${tk('family.map')}</span></button>` : ''}</div></div>`);
  }
  // Profile sheet
  const facts = [
    famRow(tk('pet.species'), ptSpecies(p.species).label), famRow(tk('pet.breed'), p.breed), famRow(tk('family.dateBirth'), famFmtDate(p.birth)), famRow(tk('pet.usSince'), famFmtDate(p.since)),
    famRow(tk('family.chipNumber'), p.chip), famRow(tk('pet.petPassport'), p.passNo),
    famRow(tk('family.allergiesIntolerances'), p.allergies), famRow(tk('family.illnesses'), p.conditions),
    famRow(tk('family.insurance'), [p.insurance, p.insuranceNo].filter(Boolean).join(' · ')),
    famRow(tk('pet.mainCarers'), (p.owners || []).map(ptWhoName).filter(Boolean).join(', ')),
  ].join('');
  out.push(`<div class="fam-card"><div class="fz-h">${tk('pet.profile')}</div>${facts}${p.notes ? `<div class="fam-row"><div class="fam-k">${tk('pet.personalityQuirks')}</div><div class="fam-v">${escapeHtml(p.notes)}</div></div>` : ''}</div>`);
  const vets = [famRow(tk('family.vet'), [p.vet, p.vetAddress].filter(Boolean).join('\n') || p.vetPhone, famCallBtn(p.vetPhone)), famRow(tk('pet.emergencyVet'), p.emergencyVet || p.emergencyVetPhone, famCallBtn(p.emergencyVetPhone))].join('');
  if (vets) out.push(`<div class="fam-card"><div class="fz-h">${tk('pet.vetEmergencyService')}</div>${vets}</div>`);
  // Tools
  const tools = [];
  tools.push(`<button type="button" class="pt-tool" data-pt="sitter" data-id="${famAttr(p.id)}"><span>🧑‍🍼</span><b>${tk('pet.petSitter')}</b><small>${tk('pet.shareProfile')}</small></button>`);
  if (!p.gone) tools.push(`<button type="button" class="pt-tool" data-pt="poster" data-id="${famAttr(p.id)}"><span>🔎</span><b>${tk('pet.missing')}</b><small>${tk('pet.printPoster')}</small></button>`);
  if (isViewAllowed('dokumente')) tools.push(`<button type="button" class="pt-tool" data-pt="docs"><span>📄</span><b>${tk('nav.documents')}</b><small>${tk('pet.vaccinationRecordInvoices')}</small></button>`);
  if (isViewAllowed('einkauf') && !p.gone) tools.push(`<button type="button" class="pt-tool" data-pt="packlist" data-id="${famAttr(p.id)}"><span>🧳</span><b>${tk('lists.type.packOne')}</b><small>${tk('pet.holidayPet')}</small></button>`);
  out.push(`<div class="pt-tools">${tools.join('')}</div>`);
  // Diary
  const recent = ptLog().filter(x => x.pet === p.id && x.day >= addDaysToDateStr(ptToday(), -6)).sort((a, b) => b.at - a.at).slice(0, 12);
  if (recent.length) {
    out.push(`<div class="fam-card"><div class="fz-h">${tk('pet.diary')}</div>${recent.map(x => ptLogRowHtml(p, x)).join('')}</div>`);
  }
  if (p.updated) out.push(`<p class="text-[11px] text-ink/40 text-center"><span>${tk('pet.lastChanged')}</span> ${escapeHtml(new Date(p.updated).toLocaleDateString(sysLocale()))}</p>`);
  return out.join('');
}
function ptLogRowHtml(p, x) {
  const ic = { gassi: '🦮', futter: '🍖', med: '💊', notiz: '📝', vorsorge: '💉' }[x.kind] || '•';
  const label = x.kind === 'gassi' ? tk('pet.walk') : x.kind === 'futter' ? tk('pet.fed') : x.kind === 'med' ? (x.note || tk('family.medication')) : x.kind === 'vorsorge' ? tk('pet.careDoneLog', { title: x.note || '–' }) : (x.note || tk('fin.csv.note'));
  const day = x.day === ptToday() ? tk('contract.today') : x.day === addDaysToDateStr(ptToday(), -1) ? tk('pet.yesterday') : new Date(x.day + 'T12:00:00').toLocaleDateString(sysLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
  const can = ptCanEdit();
  return `<div class="pt-log-row"><span class="pt-log-ic">${ic}</span><span class="min-w-0 flex-1"><span class="block text-sm"><span>${escapeHtml(label)}</span>${x.kind === 'gassi' && x.min ? ` <span class="text-ink/50">· ${tk('loc.durMin', { n: escapeHtml(String(x.min)) })}</span>` : ''}${x.kind === 'gassi' && x.note ? ` <span class="text-ink/50">· ${escapeHtml(x.note)}</span>` : ''}</span>
    <span class="block text-[11px] text-ink/45"><span>${escapeHtml(day)}</span> · ${escapeHtml(ptTimeOf(x.at))}${x.by ? ' · ' + escapeHtml(ptWhoName(x.by)) : ''}</span></span>
    ${can ? `<button type="button" class="fam-x" data-pt="logdel" data-id="${famAttr(x.id)}" aria-label="${escapeHtml(tk('common.remove'))}">×</button>` : ''}</div>`;
}
function ptTodayHtml(p) {
  const can = ptCanEdit();
  const times = ptFeedTimes(p);
  const walks = Number(p.walks) || 0;
  const duty = ptOnDuty(p);
  if (!times.length && !walks && !duty.length) return '';
  const now = new Date();
  const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const feed = times.map(t => {
    const x = ptFedSlot(p, t);
    const late = !x && t < hm;
    return `<button type="button" class="pt-slot${x ? ' done' : ''}${late ? ' late' : ''}" data-pt="feed" data-id="${famAttr(p.id)}" data-slot="${famAttr(t)}"${can ? '' : ' disabled'}>
      <span class="pt-slot-ic">${x ? '✓' : '🍖'}</span><span class="pt-slot-t">${escapeHtml(t)}</span><small>${x ? escapeHtml(ptWhoName(x.by) || ptTimeOf(x.at)) : escapeHtml(ptMealNote(p, t))}</small></button>`;
  }).join('');
  const done = ptWalksToday(p);
  const dots = walks ? [...Array(Math.max(walks, done.length))].map((_, i) => `<span class="pt-dot${i < done.length ? ' on' : ''}">${i < done.length ? '🐾' : ''}</span>`).join('') : '';
  const mins = done.reduce((s, x) => s + (Number(x.min) || 0), 0);
  return `<div class="fam-card pt-today"><div class="flex items-center justify-between gap-2 mb-2"><div class="fz-h" style="margin-bottom:0">${tk('pet.today')}</div>
      ${duty.length ? `<span class="pt-duty">${duty.map(m => `<span class="pt-duty-ava" style="border-color:${memberBorderColor(m) === 'transparent' ? '#fff' : memberBorderColor(m)}">${memberAvatarInnerHTML(m)}</span>`).join('')}<span><span>${tk('rotation.upNow')}</span> ${escapeHtml(duty.map(memberLabel).join(', '))}</span></span>` : ''}</div>
    ${times.length ? `<div class="pt-slots">${feed}</div>` : ''}
    ${walks ? `<div class="pt-walks"><div class="pt-dots">${dots}</div><div class="text-[11px] text-ink/55"><b>${done.length}</b> <span>${tk('family.of')}</span> <b>${walks}</b> <span>${tk('pet.walks')}</span>${mins ? ` · <b>${mins}</b> <span>${tk('smart.min')}</span>` : ''}</div>${can ? `<button type="button" class="fz-mini-btn primary" data-pt="walk" data-id="${famAttr(p.id)}">+ <span>${tk('pet.walk')}</span></button>` : ''}</div>` : ''}
  </div>`;
}
function ptRosterHtml(p) {
  const wd = [tk('weekday.mo'), tk('weekday.di'), tk('weekday.mi'), tk('weekday.do'), tk('weekday.fr'), tk('weekday.sa'), tk('weekday.so')];
  const today = String(((new Date().getDay() + 6) % 7) + 1);
  const can = ptCanEdit();
  return `<div class="fam-card"><div class="flex items-center justify-between gap-2 mb-2"><div class="fz-h" style="margin-bottom:0">📋 ${tk('pet.whoseTurn')}</div>${can ? `<button type="button" class="fz-mini-btn" data-pt="roster" data-id="${famAttr(p.id)}">${tk('common.edit')}</button>` : ''}</div>
    <div class="pt-roster">${wd.map((d, i) => {
      const k = String(i + 1);
      const ms = ((p.roster && p.roster[k]) || []).map(id => memberById(id)).filter(Boolean);
      return `<div class="pt-roster-d${k === today ? ' today' : ''}"><small>${d}</small><span class="pt-roster-avas">${ms.length ? ms.slice(0, 3).map(m => `<span class="pt-duty-ava" title="${famAttr(memberLabel(m))}" style="border-color:${memberBorderColor(m) === 'transparent' ? '#fff' : memberBorderColor(m)}">${memberAvatarInnerHTML(m)}</span>`).join('') : '<span class="text-ink/40">–</span>'}</span></div>`;
    }).join('')}</div></div>`;
}
function ptWeightHtml(p) {
  const ws = (Array.isArray(p.weights) ? p.weights : []).filter(w => w && ptIso(w.date) && Number(w.kg) > 0).sort((a, b) => a.date.localeCompare(b.date));
  const can = ptCanEdit() && !p.gone;
  if (!ws.length && !can) return '';
  const head = `<div class="flex items-center justify-between gap-2 mb-1"><div class="fz-h" style="margin-bottom:0">${tk('pet.weight')}</div>${can ? `<button type="button" class="fz-mini-btn" data-pt="weight" data-id="${famAttr(p.id)}">+ <span>${tk('family.weight')}</span></button>` : ''}</div>`;
  if (!ws.length) return `<div class="fam-card">${head}<p class="text-sm text-ink/50">${tk('pet.weighingRegularlyHelpsNotice')}</p></div>`;
  const last = ws[ws.length - 1];
  const prev = ws.length > 1 ? ws[ws.length - 2] : null;
  const diff = prev ? Math.round((PINN_REGION.wTo(last.kg) - PINN_REGION.wTo(prev.kg)) * 100) / 100 : 0;
  const fmt = n => Number(n).toLocaleString(sysLocale(), { maximumFractionDigits: 2 });
  let chart = '';
  if (ws.length > 1) {
    const W = 300, H = 90, pad = 8;
    const t0 = new Date(ws[0].date).getTime(), t1 = new Date(last.date).getTime();
    ws.forEach(w => { w.kd = PINN_REGION.wTo(w.kg); }); // shown value (kg or lb)
    const kMin = Math.min(...ws.map(w => w.kd)), kMax = Math.max(...ws.map(w => w.kd));
    const span = Math.max(0.5, kMax - kMin);
    const pts = ws.map(w => {
      const x = pad + (t1 > t0 ? (new Date(w.date).getTime() - t0) / (t1 - t0) : 0.5) * (W - 2 * pad);
      const y = H - pad - ((w.kd - kMin) / span) * (H - 2 * pad);
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    const line = pts.map((q, i) => (i ? 'L' : 'M') + q[0] + ' ' + q[1]).join(' ');
    const area = line + ` L${pts[pts.length - 1][0]} ${H} L${pts[0][0]} ${H} Z`;
    chart = `<svg class="pt-wchart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="${area}"/><path class="l" d="${line}"/>${pts.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="2.6"/>`).join('')}</svg>
      <div class="pt-wscale"><span>${escapeHtml(famFmtDate(ws[0].date))}</span><span>${escapeHtml(fmt(kMin))}–${escapeHtml(fmt(kMax))} ${famWUnit()}</span><span>${escapeHtml(famFmtDate(last.date))}</span></div>`;
  }
  return `<div class="fam-card">${head}
    <div class="pt-wnow"><b>${escapeHtml(fmt(PINN_REGION.wTo(last.kg)))}</b> <span>${famWUnit()}</span>${prev ? `<span class="pt-wdiff ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '▲' : diff < 0 ? '▼' : '='} ${escapeHtml(fmt(Math.abs(diff)))} ${famWUnit()}</span>` : ''}<small>${escapeHtml(famFmtDate(last.date))}</small></div>
    ${chart}
    ${can && ws.length ? `<button type="button" class="pt-suggest" data-pt="weights" data-id="${famAttr(p.id)}"><span>${tk('pet.allValues')}</span> (${ws.length})</button>` : ''}
  </div>`;
}

/* ---------- Emergency tab & overview ---------- */
function ptNotfallHtml() {
  const list = ptActive();
  if (!list.length) return '';
  return `<div class="fam-card"><div class="fz-h">${tk('pet.pets3')}</div><div class="flex flex-col">${list.map(p => {
    const facts = [p.chip ? '🔖 ' + p.chip : '', p.allergies ? '⚠️ ' + String(p.allergies).split(/[,;\n]/)[0].trim() : '', p.vetPhone ? '🩺 ' + (p.vet || tk('family.vet')) : ''].filter(Boolean).join(' · ');
    return `<button type="button" class="fam-pass-row" data-pt="open" data-id="${famAttr(p.id)}" style="--fam:${famAttr(ptColor(p))}">
      <span class="fam-ava sm">${ptAvatarInner(p)}</span>
      <span class="min-w-0 flex-1 text-left"><span class="block text-sm font-medium truncate">${escapeHtml(p.name)}</span><span class="block text-[11px] text-ink/55 truncate">${escapeHtml(facts || ptSpecies(p.species).label)}</span></span>
      ${p.emergencyVetPhone ? `<a class="fz-mini-btn" href="${famAttr(famTel(p.emergencyVetPhone))}" onclick="event.stopPropagation()">🚨 <span>${tk('pet.emergency')}</span></a>` : '<span class="text-ink/30 text-lg leading-none">›</span>'}
    </button>`;
  }).join('')}</div></div>`;
}
function ptQuickCardHtml() {
  const list = ptActive();
  const over = list.reduce((s, p) => s + ptOverdue(p).length, 0);
  return `<button type="button" class="fam-quick" data-famtabgo="tiere">
      <span class="fam-quick-ic">🐾</span>
      <span class="fam-quick-t">${tk('pet.pets4')}</span>
      <span class="fam-quick-s">${list.length ? (over ? `<b>${over}</b> <span>${tk('pet.due2')}</span>` : escapeHtml(list.map(p => p.name).join(', '))) : tk('pet.feedingWalksVaccinations')}</span>
    </button>`;
}
function ptOpen(id) {
  if (!ptById(id)) id = null;
  famTab = 'tiere';
  famDetailId = null;
  ptDetailId = id;
  if (currentView !== 'familie') setView('familie'); else renderFamily();
  famStopPolling();
  if (famPollWanted()) famStartPolling();
  const sc = document.getElementById('famScroll');
  if (sc) sc.scrollTop = 0;
}

/* ---------- Popups ---------- */
function ptOpenModal(html, state) {
  ptModalState = state || null;
  document.getElementById('ptModalBody').innerHTML = html;
  document.getElementById('ptModal').classList.remove('hidden');
  armModalSnapshot('ptModal');
}
function ptCloseModal() {
  document.getElementById('ptModal').classList.add('hidden');
  document.getElementById('ptModalBody').innerHTML = '';
  ptModalState = null;
}
function ptVal(id) { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
function ptChecked(id) { const el = document.getElementById(id); return !!(el && el.checked); }
function ptPeople() { return members.filter(m => !famIsPet(m)); }
function ptMemberChips(attr, selected) {
  return ptPeople().map(m => `<button type="button" class="fz-member-chip pt-mchip${selected.includes(m.id) ? ' active' : ''}" data-${attr}="${famAttr(m.id)}"><span class="pt-duty-ava">${memberAvatarInnerHTML(m)}</span><span>${escapeHtml(memberLabel(m))}</span></button>`).join('');
}
var PT_EVERY = [[0, tk('pet.once')], [7, tk('pocket.rhythm.weekly')], [14, tk('contract.interval.biweekly')], [30, tk('pocket.rhythm.monthly')], [42, tk('pet.every6Weeks')], [60, tk('pet.every2Months')], [90, tk('pocket.rhythm.quarterly')], [180, tk('pet.every6Months')], [365, tk('pocket.rhythm.yearly')], [730, tk('pet.every2Years')], [1095, tk('pet.every3Years')]];

/* Add / edit pet */
function ptOpenEdit(id) {
  if (!ptCanEdit()) return;
  const p = id ? ptById(id) : null;
  const sp = ptSpecies(p ? p.species : 'hund');
  const st = {
    kind: 'pet', id: p ? p.id : '', species: sp.id, emoji: p ? (p.emoji || sp.emoji) : sp.emoji, photo: p ? (p.photo || '') : '',
    color: p ? ptColor(p) : PT_COLORS[ptList().length % PT_COLORS.length], sex: p ? (p.sex || '') : '',
    owners: p && Array.isArray(p.owners) ? p.owners.slice() : [],
    meds: p && Array.isArray(p.meds) ? p.meds.map(x => ({ ...x })) : [],
    meals: ptInitMeals(p, sp),
  };
  const f = (p && p.feed) || {};
  const fd = (p && p.feeder) || {};
  const trackers = famOrtungAllowed() ? famDevices().filter(g => g.typ === 'tracker') : [];
  const pantry = (pantryItems || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'de'));
  const html = `
    <h3 class="font-serif text-lg mb-3">${p ? ('<span>' + tk('pet.editPet') + '</span>') : ('<span>' + tk('pet.newPet') + '</span>')}</h3>
    <label class="fz-lbl">${tk('pet.species')}</label>
    <div class="fz-type-row mb-3" id="ptF_species">${PT_SPECIES.map(x => `<button type="button" class="fz-type-chip${x.id === st.species ? ' active' : ''}" data-ptm="species" data-v="${x.id}"><span class="fz-ti">${x.emoji}</span><span>${escapeHtml(x.label)}</span></button>`).join('')}</div>
    <div class="flex items-center gap-3 mb-3">
      <span id="ptF_preview" class="fam-ava big" style="--fam:${famAttr(st.color)}"></span>
      <div class="flex flex-col gap-1.5 min-w-0">
        <label class="fz-mini-btn text-center cursor-pointer">📷 <span>${tk('pet.choosePhoto')}</span><input id="ptF_photo" type="file" accept="image/*" class="hidden" /></label>
        <button type="button" class="fz-mini-btn" data-ptm="nophoto"><span>${tk('pet.removePhoto')}</span></button>
      </div>
    </div>
    <div id="ptF_emojis" class="flex flex-wrap gap-1.5 mb-3"></div>
    <div class="flex flex-wrap gap-2 mb-3" id="ptF_colors">${PT_COLORS.map(c => `<button type="button" class="fz-color-btn${c === st.color ? ' active' : ''}" style="background:${c}" data-ptm="color" data-v="${c}" aria-label="${escapeHtml(tk('account.dashBg.color'))}"></button>`).join('')}</div>
    <div class="fz-grid2">${famIn('ptF_name', tk('common.name'), p ? p.name : '', ('maxlength="40" autocomplete="off" placeholder="' + escapeHtml(tk('pet.eGBuddy')) + '"'))}${famIn('ptF_breed', tk('pet.breed'), p ? p.breed : '', ('maxlength="60" autocomplete="off" placeholder="' + escapeHtml(tk('family.eGLabrador')) + '"'))}</div>
    <label class="fz-lbl">${tk('pet.sex')}</label>
    <div class="flex items-center gap-2 mb-3 flex-wrap">
      ${[['m', tk('pet.male')], ['w', tk('pet.female')], ['', '–']].map(([v, l]) => `<button type="button" class="fz-filter-chip px-3 py-1.5 text-sm${st.sex === v ? ' active' : ''}" data-ptm="sex" data-v="${v}">${escapeHtml(l)}</button>`).join('')}
      <label class="fz-check ml-1" style="margin-bottom:0"><input id="ptF_neutered" type="checkbox"${p && p.neutered ? ' checked' : ''} /><span>${tk('pet.neutered')}</span></label>
    </div>
    <div class="fz-grid2">${famIn('ptF_birth', tk('family.dateBirth'), p ? p.birth : '', 'type="date"')}${famIn('ptF_since', tk('pet.usSince'), p ? p.since : '', 'type="date"')}</div>
    <label class="fz-lbl">${tk('pet.mainCarers')}</label>
    <div class="flex flex-wrap gap-1.5 mb-1" id="ptF_owners">${ptMemberChips('ptowner', st.owners)}</div>
    <p class="text-[11px] text-ink/45 mb-3">${tk('pet.theyGetRemindersIf')}</p>

    <div class="fz-h mt-2">${tk('pet.feedingWalks')}</div>
    <div class="fz-grid2">${famIn('ptF_food', tk('pet.food2'), f.brand, ('maxlength="80" autocomplete="off" placeholder="' + escapeHtml(tk('pet.eGAdultDry')) + '"'))}${famIn('ptF_amount', tk('pet.amountPerMeal'), f.amount, 'maxlength="40" autocomplete="off" placeholder="z. B. 150 g"')}</div>
    <label class="fz-lbl">${tk('pet.feedingTimes')}</label>
    <div id="ptF_meals" class="flex flex-col gap-2 mb-2"></div>
    <button type="button" class="fz-mini-btn mb-3" data-ptm="addmeal">+ <span>${tk('pet.addFeedingTime')}</span></button>
    <div class="fz-grid2">${famIn('ptF_walks', tk('pet.walksPerDay'), p ? (p.walks || '') : (sp.walks || ''), 'inputmode="numeric" maxlength="2" placeholder="0"')}</div>
    ${pantry.length ? `<div class="fz-field"><label class="fz-lbl" for="ptF_pantry">${tk('pet.foodPantry')}</label><select id="ptF_pantry" class="fz-in"><option value="">${tk('pet.notLinked')}</option>${pantry.map(x => `<option value="${famAttr(x.id)}"${f.pantryId === x.id ? ' selected' : ''}>${escapeHtml(x.name)}</option>`).join('')}</select></div>` : ''}
    <label class="fz-check"><input id="ptF_feederOn" type="checkbox"${fd.on ? ' checked' : ''} /><span>🍽️ <span>${tk('smart.type.feeder')}</span></span></label>
    <div id="ptF_feederWrap" class="${fd.on ? '' : 'hidden'}">
      <div class="fz-grid2">${famIn('ptF_feederEvery', tk('pet.refillEveryDays'), fd.every || '', 'inputmode="numeric" maxlength="3" placeholder="z. B. 10"')}${famIn('ptF_feederLast', tk('pet.lastRefilled'), fd.last || '', 'type="date"')}</div>
      <div class="fz-field"><label class="fz-lbl" for="ptF_feederEntity">${tk('pet.fillLevelFromHome')}</label><select id="ptF_feederEntity" class="fz-in">${ptFeederEntityOptions(fd.entity || '')}</select><p id="ptF_feederEntityHint" class="text-[11px] text-ink/45 mt-1"></p></div>
      <div id="ptF_feederBelowWrap" class="${fd.entity ? '' : 'hidden'}">${famIn('ptF_feederBelow', tk('pet.remindFillLevelMost'), fd.below || '', 'inputmode="decimal" maxlength="6" placeholder="z. B. 20"')}</div>
      <p class="text-[11px] text-ink/45 mb-3">${tk('pet.pinnRemindsPushWhen')}</p>
    </div>

    <div class="fz-h mt-2">${tk('pet.health')}</div>
    ${famTa('ptF_allergies', tk('family.allergiesIntolerances'), p ? p.allergies : '', tk('pet.eGChickenGrain'))}
    ${famTa('ptF_conditions', tk('family.illnesses'), p ? p.conditions : '', tk('pet.eGArthritisEpilepsy'))}
    <label class="fz-lbl">${tk('lists.t.i.medication')}</label>
    <div id="ptF_meds" class="flex flex-col gap-2 mb-2"></div>
    <button type="button" class="fz-mini-btn mb-4" data-ptm="addmed">+ <span>${tk('family.medication')}</span></button>

    <div class="fz-h mt-2">${tk('pet.vetDocuments')}</div>
    <div class="fz-grid2">${famIn('ptF_vet', tk('family.vet'), p ? p.vet : '', 'maxlength="80" autocomplete="off"')}${famIn('ptF_vetPhone', tk('family.vetsPhone'), p ? p.vetPhone : '', 'type="tel" inputmode="tel" maxlength="40"')}</div>
    ${famIn('ptF_vetAddress', tk('pet.vetAddress'), p ? p.vetAddress : '', 'maxlength="160" autocomplete="off"')}
    <div class="fz-grid2">${famIn('ptF_eVet', tk('pet.emergencyVetAnimalClinic'), p ? p.emergencyVet : '', 'maxlength="80" autocomplete="off"')}${famIn('ptF_eVetPhone', tk('pet.emergencyPhone'), p ? p.emergencyVetPhone : '', 'type="tel" inputmode="tel" maxlength="40"')}</div>
    <div class="fz-grid2">${famIn('ptF_chip', tk('family.chipNumber'), p ? p.chip : '', 'inputmode="numeric" maxlength="20" autocomplete="off"')}${famIn('ptF_pass', tk('pet.petPassportNo'), p ? p.passNo : '', 'maxlength="30" autocomplete="off"')}</div>
    <div class="fz-grid2">${famIn('ptF_ins', tk('family.insurance'), p ? p.insurance : '', ('maxlength="80" autocomplete="off" placeholder="' + escapeHtml(tk('pet.eGDogLiability')) + '"'))}${famIn('ptF_insNo', tk('family.insuranceNo'), p ? p.insuranceNo : '', 'maxlength="40" autocomplete="off"')}</div>
    ${trackers.length ? `<div class="fz-field"><label class="fz-lbl" for="ptF_tracker">${tk('pet.gpsTrackerLocation')}</label><select id="ptF_tracker" class="fz-in"><option value="">${tk('pet.none')}</option>${trackers.map(g => `<option value="${famAttr(g.id)}"${p && p.trackerId === g.id ? ' selected' : ''}>${escapeHtml((g.emoji ? g.emoji + ' ' : '') + g.name)}</option>`).join('')}</select></div>` : ''}

    <div class="fz-h mt-2">${tk('pet.personalityPetSitter')}</div>
    ${famTa('ptF_notes', tk('pet.personalityQuirks'), p ? p.notes : '', tk('pet.eGGoodChildren'))}
    ${famTa('ptF_sitter', tk('pet.notesPetSitter'), p ? p.sitter : '', tk('pet.eGLeadHangs'))}
    <label class="fz-check"><input id="ptF_push" type="checkbox"${!p || p.push !== false ? ' checked' : ''} /><span>${tk('pet.pushRemindersPreventionBirthday')}</span></label>
    ${!p ? ('<label class="fz-check"><input id="ptF_presets" type="checkbox" checked /><span>' + tk('pet.suggestSuitablePreventionVaccinations') + '</span></label>') : ''}

    <p id="ptF_err" class="text-xs text-red-600 min-h-[1em] mt-2"></p>
    <div class="flex items-center justify-between gap-2 mt-2 flex-wrap">
      <div class="flex gap-2">
        ${p ? `<button type="button" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50" data-ptm="delete">${tk('loc.delete')}</button>` : ''}
        ${p ? `<button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:bg-ink/5" data-ptm="gone">${p.gone ? ('↺ <span>' + tk('pet.restore') + '</span>') : ('🌈 <span>' + tk('pet.passedAway') + '</span>')}</button>` : ''}
      </div>
      <div class="flex gap-2 ml-auto">
        <button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-ptm="cancel">${tk('common.cancel')}</button>
        <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ptm="savepet">${p ? tk('common.save') : tk('common.create')}</button>
      </div>
    </div>`;
  ptOpenModal(html, st);
  ptDrawEditBits();
  ptFeederWire(fd.entity || '');
  armModalSnapshot('ptModal');
}
/* ---------- Pet feeder (1.62) ---------- */
// Sensors from Home Assistant for the fill level (sensor.* and binary_sensor.*)
function ptFeederEntityOptions(selected) {
  let list = [];
  try { list = (smartHaEntities || []).filter(e => e.domain === 'sensor' || e.domain === 'binary_sensor'); } catch (e) { list = []; }
  if (selected && !list.some(e => e.id === selected)) list = [{ id: selected, name: selected }, ...list];
  return ('<option value="">' + tk('pet.noSensor') + '</option>') + list.map(e => `<option value="${famAttr(e.id)}"${e.id === selected ? ' selected' : ''}>${escapeHtml(e.name + (e.state ? ' (' + e.state + ')' : ''))}</option>`).join('');
}
async function ptFeederWire(selected) {
  const on = document.getElementById('ptF_feederOn');
  const wrap = document.getElementById('ptF_feederWrap');
  const sel = document.getElementById('ptF_feederEntity');
  const hint = document.getElementById('ptF_feederEntityHint');
  if (!on || !wrap || !sel) return;
  on.addEventListener('change', () => wrap.classList.toggle('hidden', !on.checked));
  sel.addEventListener('change', () => document.getElementById('ptF_feederBelowWrap').classList.toggle('hidden', !sel.value));
  let st = null;
  try { st = smartStatus || await loadSmartStatus(); } catch (e) { st = null; }
  if (!document.getElementById('ptF_feederEntity')) return;
  if (!st || !st.ha || !st.ha.verbunden) { hint.textContent = tk('pet.fillLevelConnectHome'); return; }
  try { if (!smartHaEntities) await loadSmartHaEntities(); } catch (e) { /* keep the list empty */ }
  const cur = document.getElementById('ptF_feederEntity');
  if (cur) cur.innerHTML = ptFeederEntityOptions(cur.value || selected);
  hint.textContent = tk('pet.numberEGPercent');
}
function ptFeederValue(old) {
  const on = document.getElementById('ptF_feederOn');
  if (!on) return old && old.feeder;
  if (!on.checked) return old && old.feeder ? { ...old.feeder, on: false } : undefined;
  const every = Math.max(0, Math.min(365, parseInt(ptVal('ptF_feederEvery'), 10) || 0));
  const last = /^\d{4}-\d{2}-\d{2}$/.test(ptVal('ptF_feederLast')) ? ptVal('ptF_feederLast') : (old && old.feeder && old.feeder.last) || ptToday();
  const below = parseFloat(String(ptVal('ptF_feederBelow') || '').replace(',', '.'));
  const out = { on: true, every, last };
  if (ptVal('ptF_feederEntity')) out.entity = ptVal('ptF_feederEntity');
  if (out.entity && isFinite(below) && below > 0) out.below = below;
  return out;
}
// Live fill level (cached for 2 minutes)
const ptFeederLevels = {};
function ptFeederFetch(p) {
  const fd = p.feeder;
  if (!fd || !fd.entity || isCurrentUserGuest()) return;
  const c = ptFeederLevels[p.id];
  if (c && (c.loading || Date.now() - c.at < 2 * 60 * 1000) && c.entity === fd.entity) return;
  ptFeederLevels[p.id] = { loading: true, at: Date.now(), entity: fd.entity };
  apiFetch('/api/pinn/smart/ha/zustand', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entity: fd.entity }) })
    .then(r => r.json())
    .then(j => {
      ptFeederLevels[p.id] = { at: Date.now(), entity: fd.entity, text: j && !j.error ? (j.state + (j.unit ? ' ' + j.unit : '')) : '' };
      if (ptDetailId === p.id) ptRefresh();
    })
    .catch(() => { ptFeederLevels[p.id] = { at: Date.now(), entity: fd.entity, text: '' }; });
}
function ptFeederHtml(p) {
  const fd = p.feeder;
  if (!fd || !fd.on || p.gone) return '';
  const can = ptCanEdit();
  const rows = [];
  if (Number(fd.every) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(fd.last || '')) {
    const next = addDaysToDateStr(fd.last, Number(fd.every));
    const days = daysBetweenDateStrs(ptToday(), next);
    const when = days < 0 ? `${tk('pet.overdueDays', { n: -days })}` : days === 0 ? tk('contract.today') : days === 1 ? tk('contract.tomorrow') : `${tk('pet.days2', { days })}`;
    rows.push(famRow(tk('pet.nextRefill'), when + ' · ' + famFmtDate(next)));
  }
  if (fd.last) rows.push(famRow(tk('pet.lastRefilled'), famFmtDate(fd.last)));
  if (fd.entity) {
    ptFeederFetch(p);
    const lv = ptFeederLevels[p.id];
    rows.push(famRow(tk('pet.fillLevel'), lv && lv.text ? lv.text : '…'));
  }
  const due = Number(fd.every) > 0 && fd.last && addDaysToDateStr(fd.last, Number(fd.every)) <= ptToday();
  return `<div class="fam-card"><div class="flex items-center justify-between gap-2 mb-1"><div class="fz-h" style="margin-bottom:0">${tk('pet.petFeeder')}</div>${can ? `<button type="button" class="fz-mini-btn${due ? ' primary' : ''}" data-pt="feederfilled" data-id="${famAttr(p.id)}">✓ <span>${tk('pet.refilled')}</span></button>` : ''}</div>${rows.join('')}</div>`;
}
function ptFeederFilled(id) {
  const p = ptById(id);
  if (!p || !p.feeder || !ptCanEdit()) return;
  pets = ptList().map(x => (x.id === id ? { ...x, feeder: { ...x.feeder, last: ptToday() }, updated: Date.now() } : x));
  persistState();
  ptRefresh();
  finShowToast(tk('pet.refilled2'));
}
function ptDrawEditBits() {
  const st = ptModalState;
  if (!st || st.kind !== 'pet') return;
  const prev = document.getElementById('ptF_preview');
  if (prev) {
    prev.style.setProperty('--fam', st.color);
    prev.innerHTML = st.photo ? `<span class="fam-ava-in"><img src="${famAttr(st.photo)}" alt="" /></span>` : `<span class="fam-ava-in">${escapeHtml(st.emoji)}</span>`;
  }
  const em = document.getElementById('ptF_emojis');
  if (em) em.innerHTML = [...new Set([st.emoji, ...ptSpecies(st.species).emojis])].map(e => `<button type="button" class="ls-pick emoji${!st.photo && e === st.emoji ? ' active' : ''}" data-ptm="emoji" data-v="${famAttr(e)}">${escapeHtml(e)}</button>`).join('');
  ptDrawMeds();
  ptSyncMeals();
  ptDrawMeals();
}
function ptSyncMeds() {
  const st = ptModalState;
  if (!st || !st.meds) return;
  st.meds = st.meds.map((x, i) => ({
    id: x.id || ptId('pm'),
    name: (document.querySelector(`[data-ptmedname="${i}"]`) || {}).value || '',
    dose: (document.querySelector(`[data-ptmeddose="${i}"]`) || {}).value || '',
    times: (document.querySelector(`[data-ptmedtimes="${i}"]`) || {}).value || '',
  }));
}
function ptDrawMeds() {
  const st = ptModalState;
  const box = document.getElementById('ptF_meds');
  if (!box || !st) return;
  box.innerHTML = st.meds.length ? st.meds.map((x, i) => `<div class="fam-contact-row">
      <div class="fam-list-row"><input class="fz-in" data-ptmedname="${i}" value="${famAttr(x.name || '')}" placeholder="${escapeHtml(tk('family.medication'))}" maxlength="60" />
        <button type="button" class="fam-x" data-ptm="rmmed" data-i="${i}" aria-label="${escapeHtml(tk('common.remove'))}">×</button></div>
      <div class="fam-list-row mt-1"><input class="fz-in" data-ptmeddose="${i}" value="${famAttr(x.dose || '')}" placeholder="${escapeHtml(tk('pet.doseEG1'))}" maxlength="40" />
        <input class="fz-in" data-ptmedtimes="${i}" value="${famAttr(x.times || '')}" placeholder="${escapeHtml(tk('pet.eGMorningEvening'))}" maxlength="40" /></div>
    </div>`).join('') : ('<p class="text-xs text-ink/40">' + tk('family.noMedicationEntered') + '</p>');
}
// Feeding times of a pet (since 1.138.0): feed.meals = [{ time: 'HH:MM', note }] – note = amount / food of this meal (optional).
// feed.times (sorted times only) is kept in sync, because slots, cards and older data use it.
function ptInitMeals(p, sp) {
  const f = (p && p.feed) || {};
  if (Array.isArray(f.meals) && f.meals.length) return f.meals.map(m => ({ time: String(m.time || ''), note: String(m.note || '') }));
  return (p ? (Array.isArray(f.times) ? f.times : []) : sp.feed).map(time => ({ time, note: '' }));
}
function ptMealNote(p, t) {
  const m = p && p.feed && Array.isArray(p.feed.meals) ? p.feed.meals.find(x => x && x.time === t) : null;
  return m && m.note ? String(m.note) : '';
}
function ptSyncMeals() {
  const st = ptModalState;
  if (!st || !st.meals || !document.getElementById('ptF_meals') || !document.querySelector('[data-ptmealtime]')) return;
  st.meals = st.meals.map((x, i) => ({
    time: (document.querySelector(`[data-ptmealtime="${i}"]`) || {}).value || '',
    note: (document.querySelector(`[data-ptmealnote="${i}"]`) || {}).value || '',
  }));
}
function ptDrawMeals() {
  const st = ptModalState;
  const box = document.getElementById('ptF_meals');
  if (!box || !st || !st.meals) return;
  box.innerHTML = st.meals.length ? st.meals.map((x, i) => `<div class="fam-list-row">
      <input class="fz-in" type="time" style="max-width:7.5rem" data-ptmealtime="${i}" value="${famAttr(x.time || '')}" />
      <input class="fz-in" data-ptmealnote="${i}" value="${famAttr(x.note || '')}" placeholder="${escapeHtml(tk('pet.mealNote'))}" maxlength="40" autocomplete="off" />
      <button type="button" class="fam-x" data-ptm="rmmeal" data-i="${i}" aria-label="${escapeHtml(tk('common.remove'))}">×</button></div>`).join('')
    : ('<p class="text-xs text-ink/40">' + tk('pet.noFeedingTime') + '</p>');
}
// Meals for saving: valid times only, one entry per time, sorted, at most 12
function ptCleanMeals(list) {
  const seen = new Set();
  return (list || []).map(m => ({ time: String(m.time || '').trim(), note: String(m.note || '').trim().slice(0, 40) }))
    .filter(m => /^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) && !seen.has(m.time) && seen.add(m.time))
    .sort((a, b) => a.time.localeCompare(b.time)).slice(0, 12);
}
function ptParseTimes(v) {
  return [...new Set(String(v || '').split(/[,;\s]+/).map(t => {
    const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(t.trim());
    if (!m) return '';
    const h = Number(m[1]), mi = Number(m[2] || 0);
    return h < 24 && mi < 60 ? `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}` : '';
  }).filter(Boolean))].sort().slice(0, 6);
}
function ptPresetCare(species) {
  const today = ptToday();
  return (PT_CARE_PRESETS[species] || []).map(([type, title, every]) => ({ id: ptId('pc'), type, title, every, last: '', next: addDaysToDateStr(today, Math.min(every, 14)) }));
}
function ptSavePet() {
  const st = ptModalState;
  if (!st || st.kind !== 'pet') return;
  ptSyncMeds();
  ptSyncMeals();
  const name = ptVal('ptF_name');
  const err = document.getElementById('ptF_err');
  if (!name) { err.textContent = tk('common.needName'); return; }
  const old = st.id ? ptById(st.id) : null;
  const walks = Math.max(0, Math.min(12, parseInt(ptVal('ptF_walks'), 10) || 0));
  const meals = ptCleanMeals(st.meals);
  const p = {
    ...(old || {}),
    id: old ? old.id : ptId('pt'),
    name, species: st.species, emoji: st.emoji, photo: st.photo || '', color: st.color, breed: ptVal('ptF_breed'),
    sex: st.sex, neutered: ptChecked('ptF_neutered'), birth: ptVal('ptF_birth'), since: ptVal('ptF_since'),
    owners: st.owners.filter(id => memberById(id)),
    feed: { brand: ptVal('ptF_food'), amount: ptVal('ptF_amount'), times: meals.map(m => m.time), meals, pantryId: ptVal('ptF_pantry') },
    feeder: ptFeederValue(old),
    walks,
    allergies: ptVal('ptF_allergies'), conditions: ptVal('ptF_conditions'),
    meds: st.meds.map(x => ({ id: x.id || ptId('pm'), name: String(x.name || '').trim(), dose: String(x.dose || '').trim(), times: String(x.times || '').trim() })).filter(x => x.name),
    vet: ptVal('ptF_vet'), vetPhone: ptVal('ptF_vetPhone'), vetAddress: ptVal('ptF_vetAddress'),
    emergencyVet: ptVal('ptF_eVet'), emergencyVetPhone: ptVal('ptF_eVetPhone'),
    chip: ptVal('ptF_chip'), passNo: ptVal('ptF_pass'), insurance: ptVal('ptF_ins'), insuranceNo: ptVal('ptF_insNo'),
    trackerId: ptVal('ptF_tracker') || (document.getElementById('ptF_tracker') ? '' : (old && old.trackerId) || ''),
    notes: ptVal('ptF_notes'), sitter: ptVal('ptF_sitter'),
    push: ptChecked('ptF_push'),
    updated: Date.now(),
  };
  if (!old) {
    p.created = Date.now();
    p.care = ptChecked('ptF_presets') ? ptPresetCare(p.species) : [];
    p.weights = [];
    p.roster = {};
  }
  Object.keys(p).forEach(k => { if (p[k] === '') delete p[k]; });
  pets = old ? ptList().map(x => (x.id === p.id ? p : x)) : [...ptList(), p];
  persistState();
  ptCloseModal();
  ptDetailId = p.id;
  ptRefresh();
  finShowToast(old ? tk('common.saved') : `${tk('pet.nowPartFamily', { name: p.name })}`);
}
function ptDeletePet() {
  const st = ptModalState;
  const p = st && ptById(st.id);
  if (!p) return;
  if (!confirm(`${tk('pet.reallyDeletePreventionWeight', { name: p.name })}`)) return;
  pets = ptList().filter(x => x.id !== p.id);
  petLog = ptLog().filter(x => x.pet !== p.id);
  persistState();
  ptCloseModal();
  ptDetailId = null;
  ptRefresh();
}
function ptToggleGone() {
  const st = ptModalState;
  const p = st && ptById(st.id);
  if (!p) return;
  if (p.gone) {
    ptUpdate(p.id, x => { const c = { ...x }; delete c.gone; return c; });
  } else {
    const d = prompt(`${tk('pet.whenDidPassAway', { name: p.name })}`, famFmtDate(ptToday()));
    if (d === null) return;
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(d.trim());
    const iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ptToday();
    ptUpdate(p.id, x => ({ ...x, gone: iso, push: false }));
  }
  ptCloseModal();
  ptRefresh();
}
function ptAdoptMember(mid) {
  const m = memberById(mid);
  if (!m || !ptCanEdit()) return;
  const pass = famPass(mid) || {};
  const sp = PT_SPECIES.find(x => x.emojis.includes(m.avatar)) || ptSpecies('sonstiges');
  const p = {
    id: ptId('pt'), fromMember: m.id, name: m.name || memberLabel(m), species: sp.id, emoji: m.avatar || sp.emoji,
    photo: m.photo || '', color: (m.color && m.color !== 'transparent') ? m.color : PT_COLORS[0],
    breed: pass.species || '', birth: pass.birth || '', chip: pass.chip || '', vet: pass.vet || '', vetPhone: pass.vetPhone || '',
    insurance: pass.insurance || '', insuranceNo: pass.insuranceNo || '', allergies: pass.allergies || '', conditions: pass.conditions || '',
    notes: pass.notes || '', meds: (pass.meds || []).filter(x => x && x.name).map(x => ({ id: ptId('pm'), name: x.name, dose: x.dose || '' })),
    weights: Number(pass.weight) > 0 ? [{ id: ptId('pw'), date: ptToday(), kg: Number(String(pass.weight).replace(',', '.')) }] : [],
    care: ptPresetCare(sp.id), walks: sp.walks, feed: { times: sp.feed.slice() }, roster: {}, push: true, created: Date.now(), updated: Date.now(),
  };
  Object.keys(p).forEach(k => { if (p[k] === '') delete p[k]; });
  pets = [...ptList(), p];
  persistState();
  ptDetailId = p.id;
  ptRefresh();
  finShowToast(`${tk('pet.nowPets', { name: p.name })}`);
}

/* Care */
function ptOpenCare(petId, careId, presetType) {
  const p = ptById(petId);
  if (!p || !ptCanEdit()) return;
  const c = careId ? (p.care || []).find(x => x.id === careId) : null;
  const st = { kind: 'care', petId, careId: c ? c.id : '', type: c ? c.type : (presetType || 'impfung') };
  const every = c ? (Number(c.every) || 0) : 365;
  const html = `
    <h3 class="font-serif text-lg mb-1">${c ? ('<span>' + tk('pet.editPrevention') + '</span>') : ('<span>' + tk('pet.newPreventionItem') + '</span>')}</h3>
    <p class="text-xs text-ink/50 mb-3">${escapeHtml(p.name)}</p>
    <div class="fz-type-row mb-3">${PT_CARE_TYPES.map(t => `<button type="button" class="fz-type-chip${t.id === st.type ? ' active' : ''}" data-ptm="ctype" data-v="${t.id}"><span class="fz-ti">${t.icon}</span><span>${escapeHtml(t.label)}</span></button>`).join('')}</div>
    ${famIn('ptC_title', tk('pet.name'), c ? c.title : '', ('maxlength="60" autocomplete="off" placeholder="' + escapeHtml(tk('pet.eGRabiesVaccination')) + '"'))}
    <div class="fz-grid2">${famIn('ptC_last', tk('pet.lastDone'), c ? c.last : '', 'type="date"')}
      <div class="fz-field"><label class="fz-lbl" for="ptC_every">${tk('pet.repeat')}</label><select id="ptC_every" class="fz-in">${PT_EVERY.map(([v, l]) => `<option value="${v}"${v === every ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('')}${PT_EVERY.some(([v]) => v === every) ? '' : `<option value="${every}" selected>${every}</option>`}</select></div></div>
    ${famIn('ptC_next', tk('pet.nextTimeOptional'), c && ptIso(c.next) ? c.next : '', 'type="date"')}
    <p id="ptC_hint" class="text-[11px] text-ink/50 -mt-1 mb-3"></p>
    ${famTa('ptC_note', tk('fin.csv.note'), c ? c.note : '', tk('pet.eGVaccineBatch'))}
    <div class="flex items-center justify-between gap-2 mt-3">
      ${c ? ('<button type="button" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50" data-ptm="caredel">' + tk('loc.delete') + '</button>') : '<span></span>'}
      <div class="flex gap-2"><button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-ptm="cancel">${tk('common.cancel')}</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ptm="savecare">${tk('common.save')}</button></div>
    </div>`;
  ptOpenModal(html, st);
  ptCareHint();
}
function ptCareHint() {
  const el = document.getElementById('ptC_hint');
  if (!el) return;
  const next = ptVal('ptC_next');
  const last = ptVal('ptC_last');
  const every = Number(ptVal('ptC_every')) || 0;
  const n = ptIso(next) ? next : (ptIso(last) && every ? addDaysToDateStr(last, every) : '');
  el.textContent = n ? (tk('tasks.dueOn') + ' ') + famFmtDate(n) : (every ? tk('pet.noDateYetSimply') : '');
}
function ptSaveCare() {
  const st = ptModalState;
  if (!st || st.kind !== 'care') return;
  const title = ptVal('ptC_title') || ptCareType(st.type).label;
  const every = Number(ptVal('ptC_every')) || 0;
  const c = { id: st.careId || ptId('pc'), type: st.type, title, last: ptVal('ptC_last'), every, next: ptVal('ptC_next'), note: ptVal('ptC_note') };
  // Only keep "Next time" if it differs from the calculated date
  if (c.next && ptIso(c.last) && every && addDaysToDateStr(c.last, every) === c.next) c.next = '';
  Object.keys(c).forEach(k => { if (c[k] === '') delete c[k]; });
  ptUpdate(st.petId, p => {
    const list = Array.isArray(p.care) ? p.care.slice() : [];
    const i = list.findIndex(x => x.id === c.id);
    if (i >= 0) list[i] = c; else list.push(c);
    return { ...p, care: list };
  });
  ptCloseModal();
  ptRefresh();
}
function ptDeleteCare() {
  const st = ptModalState;
  if (!st || !st.careId || !confirm(tk('pet.deletePreventionItem'))) return;
  ptUpdate(st.petId, p => ({ ...p, care: (p.care || []).filter(x => x.id !== st.careId) }));
  ptCloseModal();
  ptRefresh();
}
// opts (since 1.168.0): { date (YYYY-MM-DD, done on that day), note } from the short popup of vet appointments
function ptCareDone(petId, careId, opts = {}) {
  const p = ptById(petId);
  const c = p && (p.care || []).find(x => x.id === careId);
  if (!c || !ptCanEdit()) return;
  const today = opts.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date) && opts.date <= ptToday() ? opts.date : ptToday();
  const every = Number(c.every) || 0;
  // Diary entry (since 1.150.10): remembers the state before, so a mistaken tap can be undone from the diary
  const note = [c.title || '', opts.note || ''].filter(Boolean).join(' – ');
  ptAddLog({ pet: petId, kind: 'vorsorge', note, careId: careId, prev: { last: c.last || '', next: c.next || '' } });
  ptUpdate(petId, x => ({ ...x, care: (x.care || []).map(y => {
    if (y.id !== careId) return y;
    const n = { ...y, last: today };
    delete n.next;
    return n;
  }) }));
  ptRefresh();
  finShowToast(every ? tk('pet.doneNextOn', { date: famFmtDate(addDaysToDateStr(today, every)) }) : tk('pet.done'));
}
/* Vet appointments (vaccination, check-up; since 1.168.0): "done" opens a short popup - the day (if it was earlier),
   the cost (booked in Finance under "Other", title = pet + appointment) and a note for the diary. Everything else
   (deworming, claws, cleaning …) is ticked off right away as before. */
const PT_CARE_INPUT = ['impfung', 'tierarzt'];
function ptCareDoneAsk(petId, careId) {
  const p = ptById(petId);
  const c = p && (p.care || []).find(x => x.id === careId);
  if (!c || !ptCanEdit()) return;
  if (!PT_CARE_INPUT.includes(c.type) || typeof fzOpenModal2 !== 'function') { ptCareDone(petId, careId); return; }
  const t = ptCareType(c.type);
  const fin = !isCurrentUserGuest() && typeof finance !== 'undefined' && finance && typeof finQueueSave === 'function';
  fzOpenModal2(`
    <h3 class="font-serif text-lg mb-1 pr-6">${t.icon} ${escapeHtml(c.title || t.label)}</h3>
    <div class="text-xs text-ink/50 mb-3">${escapeHtml(p.name)}</div>
    ${fzIn('ptqDate', tk('fin.csv.date'), ptToday(), { type: 'date' })}
    ${fin ? `<div class="fz-grid2">
      ${fzIn('ptqAmount', tk('qdone.costOptional'), '', { mode: 'decimal', unit: curSym() })}
      <div class="fin-paidby-wrap min-w-0">${fzSel('ptqPaidBy', tk('fin.csv.paidBy'), fzMemberOptions(), currentMember() ? currentMember().id : '')}</div>
    </div>` : ''}
    ${fzIn('ptqNote', tk('fin.csv.note'), '', { ph: tk('qdone.petNotePh'), max: 200 })}
    <p id="ptqError" class="hidden text-xs text-red-500 mt-2"></p>
    <div class="flex items-center gap-2 mt-3">
      <div class="flex-1"></div>
      <button type="button" id="ptqCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${tk('common.cancel')}</button>
      <button type="button" id="ptqSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">✓ ${escapeHtml(tk('school.done2'))}</button>
    </div>`, () => {
    document.getElementById('ptqCancel').addEventListener('click', fzCloseModal2);
    document.getElementById('ptqSave').addEventListener('click', () => {
      const date = fzVal('ptqDate');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > ptToday()) { fzShowErr('ptqError', tk('fin.err.needDate')); return; }
      const raw = fin ? fzVal('ptqAmount') : '';
      const amount = raw ? parseEuro(raw) : 0;
      if (raw && (!isFinite(amount) || amount < 0 || amount > 1000000)) { fzShowErr('ptqError', tk('home.pleaseEnterValidAmount')); return; }
      const note = fzVal('ptqNote').slice(0, 200);
      fzCloseModal2();
      if (amount > 0) {
        finQueueSave({
          id: newRecordId(), amount: Math.round(amount * 100) / 100, date, category: 'sonstiges',
          title: p.name + ' · ' + (c.title || t.label), note, paidBy: fzVal('ptqPaidBy'), link: '',
          store: '', listId: '', items: [], createdBy: (currentUser() && currentUser().id) || '', created: new Date().toISOString(),
        });
      }
      ptCareDone(petId, careId, { date, note: note + (amount > 0 ? (note ? ' · ' : '') + fmtEur(amount) : '') });
    });
  });
}
// Takes a "done" back: the care task gets its old dates again (only while nobody has ticked it off again since)
function ptUndoCare(entry) {
  const prev = entry.prev || {};
  ptUpdate(entry.pet, x => ({ ...x, care: (x.care || []).map(y => {
    if (y.id !== entry.careId || y.last !== entry.day) return y;
    const n = { ...y };
    if (prev.last) n.last = prev.last; else delete n.last;
    if (prev.next) n.next = prev.next; else delete n.next;
    return n;
  }) }));
}
function ptAddPresets(petId) {
  const p = ptById(petId);
  if (!p) return;
  const have = new Set((p.care || []).map(c => c.title));
  const add = ptPresetCare(p.species).filter(c => !have.has(c.title));
  if (!add.length) return;
  ptUpdate(petId, x => ({ ...x, care: [...(x.care || []), ...add] }));
  ptRefresh();
  finShowToast(tk('pet.suggestionsAddedAdjustDates'));
}

/* Weight */
function ptOpenWeight(petId) {
  const p = ptById(petId);
  if (!p) return;
  const html = `<h3 class="font-serif text-lg mb-1"><span>${tk('pet.logWeight')}</span></h3><p class="text-xs text-ink/50 mb-3">${escapeHtml(p.name)}</p>
    <div class="fz-grid2">${famIn('ptW_date', tk('fin.csv.date'), ptToday(), 'type="date"')}<div class="fz-field"><label class="fz-lbl" for="ptW_kg">${tk('family.weight')}</label><div class="fz-unit"><input id="ptW_kg" class="fz-in" inputmode="decimal" autocomplete="off" maxlength="7" placeholder="z. B. 24,5" /><span>${famWUnit()}</span></div></div></div>
    <p id="ptW_err" class="text-xs text-red-600 min-h-[1em]"></p>
    <div class="flex justify-end gap-2 mt-2"><button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-ptm="cancel">${tk('common.cancel')}</button>
    <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ptm="saveweight">${tk('common.save')}</button></div>`;
  ptOpenModal(html, { kind: 'weight', petId });
  if (!isMobile()) setTimeout(() => { const el = document.getElementById('ptW_kg'); if (el) el.focus(); }, 60);
}
function ptSaveWeight() {
  const st = ptModalState;
  const kg = PINN_REGION.wFrom(Number(ptVal('ptW_kg').replace(',', '.'))); // typed in kg or lb, stored in kg
  const date = ptVal('ptW_date') || ptToday();
  if (!(kg > 0 && kg < 2000)) { document.getElementById('ptW_err').textContent = tk('pet.pleaseEnterWeight'); return; }
  ptUpdate(st.petId, p => ({ ...p, weights: [...(p.weights || []).filter(w => w.date !== date), { id: ptId('pw'), date, kg: Math.round(kg * 100) / 100 }].sort((a, b) => a.date.localeCompare(b.date)) }));
  ptCloseModal();
  ptRefresh();
}
function ptOpenWeights(petId) {
  const p = ptById(petId);
  if (!p) return;
  const ws = (p.weights || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const html = `<h3 class="font-serif text-lg mb-3"><span>${tk('family.weight')}</span> · ${escapeHtml(p.name)}</h3>
    <div class="flex flex-col">${ws.map(w => `<div class="fam-row"><div class="fam-v">${escapeHtml(famFmtDate(w.date))}</div><b class="text-sm">${escapeHtml(Number(PINN_REGION.wTo(w.kg)).toLocaleString(sysLocale()))} ${famWUnit()}</b>${ptCanEdit() ? `<button type="button" class="fam-x" data-ptm="wdel" data-v="${famAttr(w.id)}" aria-label="${escapeHtml(tk('common.remove'))}">×</button>` : ''}</div>`).join('')}</div>
    <div class="flex justify-end mt-3"><button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ptm="cancel">${tk('common.done')}</button></div>`;
  ptOpenModal(html, { kind: 'weights', petId });
}

/* Walks */
function ptOpenWalk(petId) {
  const p = ptById(petId);
  if (!p || !ptCanEdit()) return;
  const me = currentMember();
  const st = { kind: 'walk', petId, min: 30, by: me ? me.id : '' };
  const html = `<h3 class="font-serif text-lg mb-1">🦮 <span>${tk('pet.logWalk')}</span></h3><p class="text-xs text-ink/50 mb-3">${escapeHtml(p.name)}</p>
    <label class="fz-lbl">${tk('loc.howLong')}</label>
    <div class="flex flex-wrap gap-1.5 mb-3">${[10, 20, 30, 45, 60, 90, 120].map(n => `<button type="button" class="fz-filter-chip px-3 py-1.5 text-sm${n === st.min ? ' active' : ''}" data-ptm="wmin" data-v="${n}"><b>${n}</b> <span>${tk('smart.min')}</span></button>`).join('')}</div>
    <label class="fz-lbl">${tk('pet.whoWentOut')}</label>
    <div class="flex flex-wrap gap-1.5 mb-3">${ptMemberChips('ptwho', st.by ? [st.by] : [])}</div>
    ${famIn('ptK_note', tk('pet.noteOptional'), '', ('maxlength="80" autocomplete="off" placeholder="' + escapeHtml(tk('pet.eGDogPark')) + '"'))}
    <div class="flex justify-end gap-2 mt-2"><button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-ptm="cancel">${tk('common.cancel')}</button>
    <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ptm="savewalk">${tk('fund.enter')}</button></div>`;
  ptOpenModal(html, st);
}
function ptSaveWalk() {
  const st = ptModalState;
  if (!st) return;
  const p = ptById(st.petId);
  ptAddLog({ pet: st.petId, kind: 'gassi', min: st.min, by: st.by, note: ptVal('ptK_note') });
  ptCloseModal();
  ptRefresh();
  const n = p ? ptWalksToday(p).length : 0;
  const goal = p ? Number(p.walks) || 0 : 0;
  finShowToast(goal && n >= goal ? tk('pet.allWalksDoneToday') : tk('pet.walkLogged'));
}

/* Feeding & medication */
function ptToggleFeed(petId, slot) {
  const p = ptById(petId);
  if (!p || !ptCanEdit()) return;
  const x = ptFedSlot(p, slot);
  if (x) {
    if (!confirm(`${tk('pet.markFeedingNotDone', { slot })}`)) return;
    ptRemoveLog(x.id);
  } else {
    ptAddLog({ pet: petId, kind: 'futter', slot });
    try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) { /* ignore */ }
  }
  ptRefresh();
}
function ptFeedNext(petId) {
  const p = ptById(petId);
  if (!p) return;
  const open = ptFeedTimes(p).filter(t => !ptFedSlot(p, t));
  if (!open.length) { finShowToast(tk('pet.alreadyFedToday')); return; }
  const now = new Date();
  const hm = `${String(now.getHours() + 1).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const slot = open.filter(t => t <= hm).pop() || open[0];
  ptAddLog({ pet: petId, kind: 'futter', slot });
  ptRefresh();
  finShowToast(`${tk('pet.fed2', { name: p.name, slot })}`);
}
function ptMedGiven(petId, name) {
  ptAddLog({ pet: petId, kind: 'med', note: name });
  ptRefresh();
  finShowToast(`${name} ✓`);
}

/* Duty roster */
function ptOpenRoster(petId) {
  const p = ptById(petId);
  if (!p || !ptCanEdit()) return;
  const st = { kind: 'roster', petId, roster: JSON.parse(JSON.stringify(p.roster || {})) };
  const wd = [tk('school.monday'), tk('school.tuesday'), tk('school.wednesday'), tk('school.thursday'), tk('school.friday'), tk('pet.saturday'), tk('pet.sunday')];
  const html = `<h3 class="font-serif text-lg mb-1">📋 <span>${tk('pet.whoseTurn')}</span></h3><p class="text-xs text-ink/50 mb-3">${escapeHtml(p.name)} · <span>${tk('pet.feedingWalksCleaning')}</span></p>
    ${wd.map((d, i) => { const k = String(i + 1); return `<div class="pt-rost-edit"><div class="text-xs font-semibold text-ink/60 mb-1">${escapeHtml(d)}</div><div class="flex flex-wrap gap-1.5">${ptMemberChips('ptrost-' + k, st.roster[k] || [])}</div></div>`; }).join('')}
    <div class="flex items-center justify-between gap-2 mt-3 flex-wrap">
      <button type="button" class="fz-mini-btn" data-ptm="rostauto">🔄 <span>${tk('pet.takeTurns')}</span></button>
      <div class="flex gap-2"><button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-ptm="cancel">${tk('common.cancel')}</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ptm="saveroster">${tk('common.save')}</button></div>
    </div>`;
  ptOpenModal(html, st);
}
function ptRosterAuto() {
  const st = ptModalState;
  const p = ptById(st.petId);
  const pool = (p && p.owners && p.owners.length ? p.owners.map(id => memberById(id)).filter(Boolean) : ptPeople().filter(m => !m.childLock || isKidPageEnabled(m)));
  if (!pool.length) return;
  for (let i = 1; i <= 7; i++) st.roster[String(i)] = [pool[(i - 1) % pool.length].id];
  for (let i = 1; i <= 7; i++) {
    document.querySelectorAll(`#ptModalBody [data-ptrost-${i}]`).forEach(b => b.classList.toggle('active', st.roster[String(i)].includes(b.getAttribute('data-ptrost-' + i))));
  }
}
function ptSaveRoster() {
  const st = ptModalState;
  ptUpdate(st.petId, p => ({ ...p, roster: st.roster }));
  ptCloseModal();
  ptRefresh();
}

/* Pet sitter sheet */
function ptSitterText(p) {
  const L = [];
  const sp = ptSpecies(p.species);
  L.push(`🐾 ${p.name} – ${[p.breed || sp.label, ptAgeText(p)].filter(Boolean).join(', ')}`);
  const f = p.feed || {};
  const times = ptFeedTimes(p);
  if (f.brand || f.amount || times.length) L.push('', '🥣 ' + tk('pet.food2') + ': ' + [f.brand, f.amount ? f.amount + ' ' + tk('pet.perMeal') : '', times.length ? times.join(' & ') : ''].filter(Boolean).join(', '));
  if (Number(p.walks) > 0) L.push('🦮 ' + tk('pet.walk') + ': ' + p.walks + '× ' + tk('pet.day'));
  const meds = (p.meds || []).filter(m => m.name);
  if (meds.length) L.push('💊 ' + tk('lists.t.i.medication') + ': ' + meds.map(m => [m.name, m.dose, m.times].filter(Boolean).join(' – ')).join('; '));
  if (p.allergies) L.push('⚠️ ' + tk('family.allergies') + ': ' + p.allergies);
  if (p.conditions) L.push('🩺 ' + tk('family.illnesses') + ': ' + p.conditions);
  if (p.notes) L.push('', '💬 ' + p.notes);
  if (p.sitter) L.push('', '📝 ' + p.sitter);
  L.push('');
  if (p.vet || p.vetPhone) L.push('🏥 ' + tk('family.vet') + ': ' + [p.vet, p.vetPhone, p.vetAddress].filter(Boolean).join(', '));
  if (p.emergencyVet || p.emergencyVetPhone) L.push('🚨 ' + tk('pet.emergencyVet') + ': ' + [p.emergencyVet, p.emergencyVetPhone].filter(Boolean).join(', '));
  if (p.chip) L.push('🔖 ' + tk('family.chipNumber') + ': ' + p.chip);
  const owners = (p.owners && p.owners.length ? p.owners : []).map(id => memberById(id)).filter(Boolean);
  const phones = owners.map(m => { const ph = (famPass(m.id) || {}).phone; return ph ? memberLabelRaw(m) + ' ' + ph : ''; }).filter(Boolean);
  if (phones.length) L.push('📞 ' + phones.join(' · '));
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function ptOpenSitter(petId) {
  const p = ptById(petId);
  if (!p) return;
  const txt = ptSitterText(p);
  const html = `<h3 class="font-serif text-lg mb-1">🧑‍🍼 <span>${tk('pet.petSitter2')}</span></h3><p class="text-xs text-ink/50 mb-3">${tk('pet.everythingImportantAboutCopy', { name: escapeHtml(p.name) })}</p>
    <pre class="pt-sitter" data-no-i18n>${escapeHtml(txt)}</pre>
    <div class="flex justify-end gap-2 mt-3 flex-wrap">
      <button type="button" class="px-3 py-2 rounded-lg border border-ink/15 text-sm" data-ptm="sittercopy">📋 <span>${tk('common.copy')}</span></button>
      ${navigator.share ? ('<button type="button" class="px-3 py-2 rounded-lg border border-ink/15 text-sm" data-ptm="sittershare"><span>' + tk('shop.share') + '</span></button>') : ''}
      <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ptm="cancel">${tk('common.done')}</button>
    </div>`;
  ptOpenModal(html, { kind: 'sitter', petId, text: txt });
}

/* Missing poster */
function ptPosterHtml(p) {
  const owners = (p.owners && p.owners.length ? p.owners.map(id => memberById(id)).filter(Boolean) : ptPeople());
  const phones = owners.map(m => (famPass(m.id) || {}).phone ? { n: memberLabelRaw(m), ph: famPass(m.id).phone } : null).filter(Boolean).slice(0, 3);
  const sex = p.sex === 'm' ? '♂' : p.sex === 'w' ? '♀' : '';
  return `<div class="pt-poster">
    <div class="pt-poster-h">${tk('pet.missing2')}</div>
    <div class="pt-poster-img">${p.photo ? `<img src="${famAttr(p.photo)}" alt="" />` : `<span>${escapeHtml(p.emoji || '🐾')}</span>`}</div>
    <div class="pt-poster-name">${escapeHtml(p.name)}</div>
    <div class="pt-poster-sub">${escapeHtml([p.breed || ptSpecies(p.species).label, sex, ptAgeText(p)].filter(Boolean).join(' · '))}</div>
    ${p.notes ? `<div class="pt-poster-note">${escapeHtml(p.notes)}</div>` : ''}
    ${p.chip ? `<div class="pt-poster-chip"><span>${tk('pet.microchipped')}</span>: ${escapeHtml(p.chip)}</div>` : ''}
    <div class="pt-poster-call"><span>${tk('pet.pleaseCall')}</span>${phones.length ? phones.map(x => `<b>${escapeHtml(x.ph)}</b><small>${escapeHtml(x.n)}</small>`).join('') : '<b>__________________</b>'}</div>
    <div class="pt-poster-foot"><span>${tk('pet.pleaseDontChaseSpeak')}</span></div>
  </div>`;
}
function ptOpenPoster(petId) {
  const p = ptById(petId);
  if (!p) return;
  const html = `<h3 class="font-serif text-lg mb-1">🔎 <span>${tk('pet.missingPoster')}</span></h3><p class="text-xs text-ink/50 mb-3">${tk('pet.printSavePdfPhone')}</p>
    <div class="pt-poster-wrap">${ptPosterHtml(p)}</div>
    <div class="flex justify-end gap-2 mt-3"><button type="button" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink" data-ptm="cancel">${tk('common.close')}</button>
    <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-ptm="print">🖨️ <span>${tk('pet.print')}</span></button></div>`;
  ptOpenModal(html, { kind: 'poster', petId });
}
function ptPrintPoster() {
  const st = ptModalState;
  const p = st && ptById(st.petId);
  if (!p) return;
  let host = document.getElementById('ptPrint');
  if (!host) { host = document.createElement('div'); host.id = 'ptPrint'; document.body.appendChild(host); }
  host.innerHTML = ptPosterHtml(p);
  document.documentElement.classList.add('pt-printing');
  const done = () => { document.documentElement.classList.remove('pt-printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => { try { window.print(); } catch (e) { done(); } setTimeout(done, 60000); }, 120);
}

/* Food on the shopping list, packing list */
function ptFoodToShopping(petId) {
  const p = ptById(petId);
  if (!p) return;
  const f = p.feed || {};
  const pi = f.pantryId ? (pantryItems || []).find(x => x.id === f.pantryId) : null;
  const name = pi ? pi.name : (f.brand || tk('pet.petFood'));
  const listId = (typeof shoppingStammladenId === 'function' && shoppingStammladenId()) || '';
  const target = listId === SHOPPING_MEAL_LIST_ID ? '' : listId;
  const exists = shoppingItems.some(it => !it.done && (it.listId || '') === target && normalizeForGrouping(it.name || '') === normalizeForGrouping(name));
  if (exists) { finShowToast(tk('pet.alreadyShoppingList')); return; }
  shoppingItems = [...shoppingItems, { id: 'si' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name, qty: '', note: (tk('pet.for') + ' ') + p.name, done: false, createdAt: Date.now(), listId: target }];
  persistState();
  const l = getShoppingList(listId);
  finShowToast(`${name} → ${l ? l.name : tk('shop.shareTitle')} ✓`);
}
var PT_PACK = {
  hund: [[tk('lists.t.s.foodWater'), [tk('lists.t.i.foodAllDaysSpare'), tk('pet.treatsChews'), tk('lists.t.i.foodWaterBowl'), tk('lists.t.i.travelWaterBottle')]], [tk('lists.t.s.go2'), [tk('lists.t.i.leadCollarHarness'), tk('pet.longLine'), tk('lists.t.i.poopBags'), tk('pet.muzzleIfRequired'), tk('pet.dogBlanketBasket'), tk('lists.t.i.petCarrierSafetyBelt'), tk('lists.t.i.favouriteToy'), tk('lists.t.i.towel')]], [tk('lists.t.s.healthPapers'), [tk('lists.t.i.euPetPassport'), tk('lists.t.i.vaccinationRecordRabies'), tk('lists.t.i.medication'), tk('lists.t.i.fleaTickProtection'), tk('lists.t.i.tickTweezers'), tk('lists.t.i.vetAddressDestination')]]],
  katze: [[tk('lists.t.s.foodWater'), [tk('lists.t.i.foodAllDaysSpare'), tk('lists.t.i.treats'), tk('lists.t.i.foodWaterBowl')]], [tk('lists.t.s.go2'), [tk('pet.petCarrier'), tk('pet.litterTrayLitter'), tk('pet.cosyBlanket'), tk('pet.scratchingBoard'), tk('pet.toys'), tk('pet.harnessLead')]], [tk('lists.t.s.healthPapers'), [tk('lists.t.i.euPetPassport'), tk('pet.vaccinationRecord'), tk('lists.t.i.medication'), tk('pet.fleaProtection')]]],
  default: [[tk('lists.t.s.foodWater'), [tk('lists.t.i.foodAllDaysSpare'), tk('pet.bowlWaterDispenser')]], [tk('lists.t.s.go2'), [tk('pet.carrierCage'), tk('pet.bedding'), tk('lists.t.i.blanket'), tk('pet.toys')]], [tk('lists.t.s.healthPapers'), [tk('pet.petPassport'), tk('lists.t.i.medication'), tk('lists.t.i.vetAddressDestination')]]],
};
function ptMakePackList(petId) {
  const p = ptById(petId);
  if (!p || !isViewAllowed('einkauf')) return;
  const secs = PT_PACK[p.species] || PT_PACK.default;
  const now = Date.now();
  let n = 0;
  const items = [];
  secs.forEach(([sec, arr]) => arr.forEach(text => items.push({ id: lsId('fi'), text, done: false, section: sec, createdAt: now + (n++) })));
  (p.meds || []).filter(m => m.name).forEach(m => items.push({ id: lsId('fi'), text: m.name + (m.dose ? ' (' + m.dose + ')' : ''), done: false, section: tk('lists.t.s.healthPapers'), createdAt: now + (n++) }));
  const l = { id: lsId('fl'), type: 'pack', name: tk('pet.holidayWith', { name: p.name }), icon: p.emoji || '🐾', createdAt: now, createdBy: lsMyUserId(), items };
  familyLists = [...familyLists, l];
  persistState();
  setView('einkauf');
  lsOpenList(l.id);
  finShowToast(tk('pet.packingListCreatedAdd'));
}

/* ---------- Wiring ---------- */
function ptPaneClick(e) {
  const b = e.target.closest('[data-pt]');
  if (!b || b.disabled) return false;
  const id = b.dataset.id || '';
  switch (b.dataset.pt) {
    case 'new': ptOpenEdit(''); break;
    case 'open': ptOpen(id); break;
    case 'back': ptDetailId = null; renderFamily(); { const sc = document.getElementById('famScroll'); if (sc) sc.scrollTop = 0; } break;
    case 'edit': ptOpenEdit(id); break;
    case 'adopt': ptAdoptMember(id); break;
    case 'togglegone': ptShowGone = !ptShowGone; renderFamily(); break;
    case 'care': ptOpenCare(id, b.dataset.cid); break;
    case 'caredone': ptCareDoneAsk(id, b.dataset.cid); break;
    case 'feederfilled': ptFeederFilled(id); break;
    case 'careadd': ptOpenCare(id, ''); break;
    case 'presets': ptAddPresets(id); break;
    case 'weight': ptOpenWeight(id); break;
    case 'weights': ptOpenWeights(id); break;
    case 'walk': ptOpenWalk(id); break;
    case 'feed': ptToggleFeed(id, b.dataset.slot); break;
    case 'feednext': ptFeedNext(id); break;
    case 'medgiven': ptMedGiven(id, b.dataset.name); break;
    case 'roster': ptOpenRoster(id); break;
    case 'logdel': {
      const entry = ptLog().find(x => x.id === id);
      const undo = !!(entry && entry.kind === 'vorsorge' && entry.careId);
      if (!confirm(tk(undo ? 'pet.undoCare' : 'pet.removeEntry'))) break;
      if (undo) ptUndoCare(entry);
      ptRemoveLog(id); ptRefresh();
      break;
    }
    case 'sitter': ptOpenSitter(id); break;
    case 'poster': ptOpenPoster(id); break;
    case 'docs': docFilterCategory = 'haustiere'; setView('dokumente'); break;
    case 'pantry': setView('vorrat'); break;
    case 'foodshop': ptFoodToShopping(id); break;
    case 'packlist': ptMakePackList(id); break;
    case 'map': famShowOnMap(id); break;
    default: return false;
  }
  return true;
}
(function ptWire() {
  const modal = document.getElementById('ptModal');
  if (!modal) return;
  const body = document.getElementById('ptModalBody');
  document.getElementById('ptModalClose').addEventListener('click', () => attemptCloseModal('ptModal', ptCloseModal));
  wireModalOutsideClick('ptModal', ptCloseModal);
  body.addEventListener('click', (e) => {
    const st = ptModalState;
    const own = e.target.closest('[data-ptowner]');
    if (own && st) { const id = own.dataset.ptowner; st.owners = st.owners.includes(id) ? st.owners.filter(x => x !== id) : st.owners.concat(id); own.classList.toggle('active', st.owners.includes(id)); return; }
    const who = e.target.closest('[data-ptwho]');
    if (who && st) { st.by = st.by === who.dataset.ptwho ? '' : who.dataset.ptwho; body.querySelectorAll('[data-ptwho]').forEach(x => x.classList.toggle('active', x.dataset.ptwho === st.by)); return; }
    for (let i = 1; i <= 7; i++) {
      const r = e.target.closest(`[data-ptrost-${i}]`);
      if (r && st && st.roster) {
        const k = String(i), id = r.getAttribute('data-ptrost-' + i);
        const cur = st.roster[k] || [];
        st.roster[k] = cur.includes(id) ? cur.filter(x => x !== id) : cur.concat(id);
        r.classList.toggle('active', st.roster[k].includes(id));
        return;
      }
    }
    const b = e.target.closest('[data-ptm]');
    if (!b) return;
    const v = b.dataset.v;
    switch (b.dataset.ptm) {
      case 'cancel': attemptCloseModal('ptModal', ptCloseModal); break;
      case 'species': {
        const old = ptSpecies(st.species);
        st.species = v;
        const sp = ptSpecies(v);
        if (old.emojis.includes(st.emoji)) st.emoji = sp.emoji;
        body.querySelectorAll('[data-ptm="species"]').forEach(x => x.classList.toggle('active', x === b));
        if (!st.id) {
          const w = document.getElementById('ptF_walks'); if (w && (!w.value || w.value === String(old.walks))) w.value = sp.walks ? String(sp.walks) : '';
          ptSyncMeals();
          if (!st.meals.length || (st.meals.every(m => !m.note) && st.meals.map(m => m.time).join(',') === old.feed.join(','))) { st.meals = sp.feed.map(time => ({ time, note: '' })); ptDrawMeals(); }
        }
        ptDrawEditBits();
        break;
      }
      case 'emoji': st.emoji = v; st.photo = ''; ptDrawEditBits(); break;
      case 'nophoto': st.photo = ''; ptDrawEditBits(); break;
      case 'color': st.color = v; body.querySelectorAll('[data-ptm="color"]').forEach(x => x.classList.toggle('active', x === b)); ptDrawEditBits(); break;
      case 'sex': st.sex = v; body.querySelectorAll('[data-ptm="sex"]').forEach(x => x.classList.toggle('active', x === b)); break;
      case 'addmed': ptSyncMeds(); st.meds.push({ id: ptId('pm'), name: '', dose: '', times: '' }); ptDrawMeds(); break;
      case 'addmeal': ptSyncMeals(); if (st.meals.length < 12) st.meals.push({ time: '', note: '' }); ptDrawMeals(); break;
      case 'rmmeal': ptSyncMeals(); st.meals.splice(Number(b.dataset.i), 1); ptDrawMeals(); break;
      case 'rmmed': ptSyncMeds(); st.meds.splice(Number(b.dataset.i), 1); ptDrawMeds(); break;
      case 'savepet': ptSavePet(); break;
      case 'delete': ptDeletePet(); break;
      case 'gone': ptToggleGone(); break;
      case 'ctype': {
        st.type = v;
        body.querySelectorAll('[data-ptm="ctype"]').forEach(x => x.classList.toggle('active', x === b));
        const t = document.getElementById('ptC_title');
        if (t && !t.value.trim()) t.placeholder = ptCareType(v).label;
        break;
      }
      case 'savecare': ptSaveCare(); break;
      case 'caredel': ptDeleteCare(); break;
      case 'saveweight': ptSaveWeight(); break;
      case 'wdel':
        ptUpdate(st.petId, p => ({ ...p, weights: (p.weights || []).filter(w => w.id !== v) }));
        ptOpenWeights(st.petId); ptRefresh();
        break;
      case 'wmin': st.min = Number(v) || 30; body.querySelectorAll('[data-ptm="wmin"]').forEach(x => x.classList.toggle('active', x === b)); break;
      case 'savewalk': ptSaveWalk(); break;
      case 'rostauto': ptRosterAuto(); break;
      case 'saveroster': ptSaveRoster(); break;
      case 'sittercopy': famCopy(st.text); break;
      case 'sittershare': try { navigator.share({ text: st.text }).catch(() => {}); } catch (err) { /* ignore */ } break;
      case 'print': ptPrintPoster(); break;
    }
  });
  body.addEventListener('change', async (e) => {
    const st = ptModalState;
    if (!st) return;
    if (e.target.id === 'ptF_photo' && e.target.files && e.target.files[0]) {
      try { st.photo = await readAvatarPhotoFile(e.target.files[0]); ptDrawEditBits(); }
      catch (err) { if (!(err && err.cancelled)) finShowToast(err.message, true); } // cancelled crop: no message
      e.target.value = '';
    }
    if (['ptC_last', 'ptC_every', 'ptC_next'].includes(e.target.id)) ptCareHint();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.classList.contains('hidden')) attemptCloseModal('ptModal', ptCloseModal); });
})();

/* ---------- Pets in the tile "Family members" ---------- */
function ptTileHtml(anySub) {
  if (!isViewAllowed('familie')) return '';
  return ptActive().map(p => {
    const over = ptOverdue(p);
    const bd = ptBirthdayIn(p);
    const walks = Number(p.walks) || 0;
    const w = ptWalksToday(p).length;
    let badge = '';
    if (bd === 0) badge = '🎂';
    else if (over.length) badge = ptCareType(over[0].type).icon;
    let sub = '';
    if (over.length) sub = tk('pet.due2');
    else if (walks) sub = `🦮 ${w}/${walks}`;
    else if (ptFeedTimes(p).length) { const f = ptFeedTimes(p).filter(t => ptFedSlot(p, t)).length; sub = `🍖 ${f}/${ptFeedTimes(p).length}`; }
    const color = ptColor(p);
    return `<button type="button" class="ov-fam-item is-pet${bd === 0 ? ' is-bday' : ''}" data-pet="${escapeHtml(p.id)}" aria-label="${escapeHtml(p.name)}">
      <span class="ov-fam-ava-wrap"><span class="ov-fam-ava" style="border-color:${escapeHtml(color)}">${memberAvatarInnerHTML({ photo: p.photo || '', avatar: p.emoji || ptSpecies(p.species).emoji, name: p.name, color })}</span>${badge ? `<span class="ov-fam-badge">${badge}</span>` : ''}</span>
      <span class="ov-fam-name">${escapeHtml(p.name)}</span>${anySub ? `<span class="ov-fam-sub${over.length ? ' warn' : ''}">${escapeHtml(sub)}</span>` : ''}
    </button>`;
  }).join('');
}
function ptTileWire(body) {
  body.querySelectorAll('.ov-fam-item.is-pet').forEach(b => b.addEventListener('click', () => ptOpen(b.dataset.pet)));
}

function abPetHighlights(mondayIso, endIso) {
  const hl = [];
  let list = [];
  try { list = ptActive(); } catch (e) { list = []; }
  list.forEach(p => {
    (p.care || []).forEach(c => {
      const n = ptCareNext(c);
      if (!n || n > endIso) return;
      const over = n < mondayIso;
      hl.push({ date: n, html: `<div class="ab-hl" style="--ab-tone:${over ? '#C0392B' : '#8D6E63'}"><span class="i">${ptCareType(c.type).icon}</span><span>${abEsc(p.name)}: ${abEsc(abTx(c.title || ''))}<small>${abEsc(over ? abT('tier_ueber') : abT('tier_faellig'))}</small></span><span class="when">${abEsc(abShort(n))}</span></div>` });
    });
    if (ptIso(p.birth)) {
      const [, m, d] = p.birth.split('-').map(Number);
      [Number(mondayIso.slice(0, 4)), Number(endIso.slice(0, 4))].forEach(y => {
        const iso = isoDate(birthdayInYear(y, m, d));
        if (iso >= mondayIso && iso <= endIso && !hl.some(x => x.bday === p.id)) hl.push({ date: iso, bday: p.id, html: `<div class="ab-hl" style="--ab-tone:#D6336C"><span class="i">🎂</span><span>${abEsc(p.name)}<small>${abEsc(abT('tier_geb'))}</small></span><span class="when">${abEsc(abShort(iso))}</span></div>` });
      });
    }
  });
  return hl.sort((a, b) => a.date.localeCompare(b.date)).map(x => x.html);
}

/* ---------- Registration with pinn. (add-on interface, since add-on 1.0.0 / pinn. 1.173.0) ----------
   Until pinn. 1.172 the family page, the family tile, the weekly preview, Health, the shortcuts, the search and the links
   called the functions above by name. Now pinn. asks the add-on through window.pinnAddon. The id of the shortcut
   ("haustier") stays as it was, so the saved order of every profile is kept. */
function ptSearch(words, q) {
  if (!isViewAllowed('familie')) return [];
  return ptList().filter(p => p && p.name).map(p => ({
    icon: p.emoji || '🐾', title: p.name,
    sub: [tk('search.type.pet'), p.breed || ptSpecies(p.species).label, p.chip ? tk('search.chip', { chip: p.chip }) : ''].filter(Boolean).join(' · '),
    hay: [p.name, p.breed, ptSpecies(p.species).label, 'haustier tier pet', p.chip].join(' '),
    run: () => ptOpen(p.id),
  }));
}
// Quick window of the shortcut "Pet": feeding times of today
function ptKzSheet() {
  const list = ptActive();
  if (!list.length) return kzEmpty(tk('shortcut.sheet.petsNone'));
  return list.map(p => {
    const times = ptFeedTimes(p);
    const fed = times.filter(t => ptFedSlot(p, t)).length;
    const slots = times.length
      ? `<div class="kz-chips">${times.map(t => `<button type="button" class="kz-chip${ptFedSlot(p, t) ? ' on' : ''}" data-ptkz="toggle" data-pet="${escapeHtml(p.id)}" data-slot="${escapeHtml(t)}">${ptFedSlot(p, t) ? '✓ ' : ''}${escapeHtml(t)}</button>`).join('')}</div>`
      : `<p class="kz-hint">${escapeHtml(tk('shortcut.sheet.petNoTimes'))}</p>`;
    return `<div class="kz-pet"><div class="kz-pet-h"><b>${escapeHtml(p.name)}</b>${times.length ? `<small>${fed} / ${times.length} ${escapeHtml(tk('shortcut.sheet.petFed'))}</small>` : ''}</div>${slots}${times.length && fed < times.length ? `<button type="button" class="kz-btn primary wide" data-ptkz="next" data-pet="${escapeHtml(p.id)}">🍽 ${escapeHtml(tk('shortcut.sheet.petFeed'))}</button>` : ''}</div>`;
  }).join('');
}
function ptKzSheetWire(root) {
  if (!root) return;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ptkz]');
    if (!b) return;
    if (typeof childLockActive === 'function' && childLockActive()) { if (typeof childLockEditNotice === 'function') childLockEditNotice(); return; }
    const p = ptById(b.dataset.pet);
    if (b.dataset.ptkz === 'next') ptFeedNext(b.dataset.pet);
    else if (b.dataset.ptkz === 'toggle') {
      const was = p ? !!ptFedSlot(p, b.dataset.slot) : true;
      ptToggleFeed(b.dataset.pet, b.dataset.slot);
      if (p && !was && ptFedSlot(p, b.dataset.slot)) finShowToast(tk('pet.fed2', { name: p.name, slot: b.dataset.slot }));
    }
    if (typeof kzSheetRender === 'function') kzSheetRender();
  });
}
let ptPendingOpen = null;   // ?haustier=<id> asked for before the app had started
(function ptRegisterAddon() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  const on = () => window.pinnAddon.isOn('haustiere');
  // clicks in the family page: in the capture phase, so pinn. does not handle them as well
  const pane = document.getElementById('famPane');
  if (pane) pane.addEventListener('click', (e) => { if (on() && ptPaneClick(e)) e.stopImmediatePropagation(); }, true);
  window.pinnAddon.register({
    id: 'haustiere',
    ready: () => {
      try { if (currentView === 'familie') renderFamily(); } catch (e) { /* ignore */ }
      try { if (typeof renderFamilyTile === 'function') renderFamilyTile(); } catch (e) { /* ignore */ }
      if (ptPendingOpen !== null) { const id = ptPendingOpen; ptPendingOpen = null; setTimeout(() => ptOpen(ptById(id) ? id : ''), 300); }
    },
    shortcuts: [{
      id: 'pet', legacyId: 'haustier', group: 'home', c: ['#C9935A', '#8F5E2B'], view: 'familie',
      g: '<ellipse cx="12" cy="16" rx="4.2" ry="3.4"/><circle cx="6.5" cy="11" r="1.8"/><circle cx="10" cy="7" r="1.8"/><circle cx="14" cy="7" r="1.8"/><circle cx="17.5" cy="11" r="1.8"/>',
      label: () => tk('shortcut.app.haustier'),
      available: () => isViewAllowed('familie'),
      run: () => { if (typeof kzSheetOpen === 'function') kzSheetOpen('haustier'); else ptOpen(''); },
      sheet: ptKzSheet, sheetWire: ptKzSheetWire,
    }],
    search: ptSearch,
    // ?haustier=<pet id> (push message) - anything else opens the list
    link: (p) => {
      const id = p.get('haustier');
      if (!id) return false;
      if (!isViewAllowed('familie') || isCurrentUserGuest()) return true;
      if (!window.pinnAddon.ready()) { ptPendingOpen = id; return true; }
      ptOpen(ptById(id) ? id : '');
      return true;
    },
    provides: {
      'family.pane.tiere': () => ptPaneHtml(),
      'pets.reset': () => { ptDetailId = null; },
      'pets.wantsPolling': () => !!ptDetailId && !!(ptById(ptDetailId) || {}).trackerId,
      'pets.quickCard': () => ptQuickCardHtml(),
      'pets.tileHtml': (anySub) => ptTileHtml(anySub),
      'pets.tileWire': (body) => ptTileWire(body),
      'pets.outlookHighlights': (a, b) => abPetHighlights(a, b),
      'pets.emergencyHtml': () => ptNotfallHtml(),
      'pets.open': (id) => ptOpen(id),
    },
  });
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('haustiere');
