/* pinn. add-on "Contacts" (js/contactslinks.js, add-on "contacts" 1.0.0 – pinn. 2.4.0)
   Classic script, loaded by pinn. after the start before js/contacts.js (which holds the data and the helpers ctcEsc, ctcT …).
   Where the address book meets the rest of pinn.:
   - Emergency numbers: every number with the label "Emergency" stands below the SOS button (services "sos.below", "sos.belowWire").
     Read from the copy on the device, so they are there without a connection as well.
   - Suggestions: input fields for a doctor, a vet, an emergency contact or a place offer matching contacts while typing. One tap fills in
     name, number and address. Fields of pinn. and of other add-ons carry data-contact (see ctcFieldOf); the add-ons that came before
     this one are listed in CTC_FIELDS.
   - Entered elsewhere: the emergency passes, pets and doctors of the baby keep a copy of name and number (it has to be there without
     this add-on, too). The page of a contact shows where it is entered; when the number there differs it can be taken over – pinn. never
     changes it by itself.
   - Appointments: a place that is a contact (its address or just its name) gets a route and a way to the contact ("event.links"). */

// Fields of add-ons that do not carry data-contact themselves: id -> { place } | { tel, address: ids of the other fields, urgent }
const CTC_FIELDS = {
  pollPlaceInput: { place: true },
  hpApWho: {},
  ptF_vet: { tel: 'ptF_vetPhone', address: 'ptF_vetAddress' },
  ptF_eVet: { tel: 'ptF_eVetPhone', urgent: true },
  slDName: { tel: 'slDPhone', address: 'slDAddr' },
};
const CTC_SUGGEST_MAX = 8;
let ctcSug = null;       // { input, field, box } – suggestions that are open

/* ---------- comparing ---------- */
function ctcPlain(s) { return gsNorm(s).replace(/str(asse|\.)?(?![a-z])/g, 'str').replace(/[^0-9a-z\u0080-\uffff]+/g, ' ').trim(); }
function ctcTelKey(v) { return String(v || '').replace(/\(0\)/g, '').replace(/[^\d]/g, '').replace(/^0+/, ''); }
// +49 171 2345678 = 0171 2345678; short numbers (112, 19222) only match exactly
function ctcTelSame(a, b) {
  const x = ctcTelKey(a), y = ctcTelKey(b);
  if (!x || !y) return false;
  return x === y || (x.length >= 8 && y.length >= 8 && x.slice(-8) === y.slice(-8));
}
// The number to enter for a contact: the emergency number where that is asked for, otherwise the preferred one, never a fax first
function ctcBestTel(c, urgent) {
  const list = c.phones || [];
  const x = (urgent && list.find(p => p.label === 'emergency')) || list.find(p => p.pref) || list.find(p => p.label !== 'fax' && p.label !== 'emergency') || list.find(p => p.label !== 'fax') || list[0];
  return x ? x.v : '';
}
function ctcAddrText(a) { return [String(a.street || '').replace(/\s*\n\s*/g, ', '), [a.zip, a.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || [a.region, a.country].filter(Boolean).join(', '); }

/* ---------- emergency numbers below the SOS button ---------- */
function ctcSosList() {
  const out = [];
  ctcList().slice().sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || ctcSortKey(a).localeCompare(ctcSortKey(b), sysLocale()))
    .forEach(c => (c.phones || []).filter(p => p.label === 'emergency').forEach(p => { if (!out.some(x => ctcTelSame(x.v, p.v))) out.push({ c, v: p.v }); }));
  return out;
}
function ctcSosRows() {
  return ctcSosList().map(x => `<div class="ct-sosrow"><a href="${ctcEsc(ctcTel(x.v))}"><span aria-hidden="true">📞</span><span class="ct-rowtext"><b>${ctcEsc(x.c.display)}</b><small>${ctcEsc(x.v)}</small></span></a>${ctcQrBtn(x.v)}</div>`).join('');
}
// The place is there even while it is empty: the contacts may arrive after the page was drawn
function ctcSosHtml() { return `<div class="ct-sos" data-ct-sos>${ctcSosRows()}</div>`; }
function ctcSosWire(box) {
  const el = box.querySelector('[data-ct-sos]');
  if (!el || el.dataset.wired) return;
  el.dataset.wired = '1';
  // the code opens in place: a window would end up behind the quick window of the shortcut
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-ct="qr"]');
    if (!b) return;
    const row = b.closest('.ct-sosrow'), open = row.nextElementSibling && row.nextElementSibling.matches('.ct-sosqr');
    el.querySelectorAll('.ct-sosqr').forEach(x => x.remove());
    if (!open) row.insertAdjacentHTML('afterend', `<div class="ct-sosqr"><div class="ct-qr">${ctcQrSvg(ctcTel(b.dataset.v))}</div><p class="ct-hint">${ctcT('contacts.qr.text')}</p></div>`);
  });
}
function ctcSosRefresh() {
  const html = ctcSosRows();
  document.querySelectorAll('[data-ct-sos]').forEach(el => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } });
}

/* ---------- suggestions in input fields ---------- */
// data-contact="person" | "place", data-contact-tel / data-contact-address = id of the field for the number / the address, data-contact-urgent
function ctcFieldOf(el) {
  if (!el || el.tagName !== 'INPUT' || el.readOnly || el.disabled) return null;
  const d = el.dataset;
  if (d.contact) return { place: d.contact === 'place', tel: d.contactTel || '', address: d.contactAddress || '', urgent: d.contactUrgent !== undefined };
  return Object.prototype.hasOwnProperty.call(CTC_FIELDS, el.id) ? CTC_FIELDS[el.id] : null;
}
function ctcSuggestions(f, text) {
  const words = gsWords(text), used = f.place ? null : ctcUseMap();
  const rank = (c) => (used && used.has(c.id) ? 4 : 0) + (c.fav ? 2 : 0) + (c.company ? 1 : 0);
  const list = ctcList().filter(c => (f.place ? (c.addresses || []).some(a => ctcAddrText(a)) : c.display) && words.every(w => ctcHay(c).includes(w)))
    .sort((a, b) => (words.length ? (gsNorm(b.display).startsWith(words[0]) ? 1 : 0) - (gsNorm(a.display).startsWith(words[0]) ? 1 : 0) : 0) || rank(b) - rank(a) || ctcSortKey(a).localeCompare(ctcSortKey(b), sysLocale()));
  const out = [];
  list.forEach(c => {
    if (!f.place) out.push({ c, sub: ctcBestTel(c, f.urgent) });
    else c.addresses.filter(a => ctcAddrText(a)).forEach(a => out.push({ c, a, sub: ctcAddrText(a) }));
  });
  return out.slice(0, CTC_SUGGEST_MAX);
}
function ctcSuggestClose() { if (ctcSug) { ctcSug.box.remove(); ctcSug = null; } }
function ctcSuggest(input) {
  const f = ctcFieldOf(input);
  if (!f || !ctcData) { ctcSuggestClose(); return; }
  if (ctcSug && ctcSug.input !== input) ctcSuggestClose();
  const items = ctcSuggestions(f, input.value);
  // exactly what is already entered is no suggestion
  const rest = items.filter(x => (f.place ? ctcPlaceText(x) : x.c.display) !== input.value.trim());
  if (!rest.length) { ctcSuggestClose(); return; }
  if (!ctcSug) {
    const box = document.createElement('div');
    box.className = 'ct-suggest';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', tk('contacts.suggest'));
    // below the whole row: two fields side by side are too narrow on a phone
    (input.closest('.fz-grid2, .fam-list-row') || input).insertAdjacentElement('afterend', box);
    // the field keeps the focus, so the keyboard does not jump
    box.addEventListener('mousedown', e => e.preventDefault());
    box.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b && ctcSug) ctcSuggestTake(ctcSug.items[Number(b.dataset.i)]); });
    ctcSug = { input, field: f, box };
  }
  ctcSug.items = rest;
  ctcSug.box.innerHTML = rest.map((x, i) => `<button type="button" data-i="${i}"><b>${ctcEsc(x.c.display)}</b>${x.sub ? `<small>${ctcEsc(x.sub)}</small>` : ''}</button>`).join('');
  ctcSug.box.scrollLeft = 0;
}
function ctcPlaceText(x) { return x.c.display + ', ' + ctcAddrText(x.a); }
function ctcSuggestTake(x) {
  const { input, field: f } = ctcSug;
  const put = (el, v) => {
    if (!el) return;
    el.value = el.maxLength > 0 ? v.slice(0, el.maxLength) : v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (f.place) put(input, ctcPlaceText(x));
  else {
    put(input, x.c.display);
    // number and address belong to the name: those of the person before must not stay
    if (f.tel) put(document.getElementById(f.tel), ctcBestTel(x.c, f.urgent));
    if (f.address) put(document.getElementById(f.address), x.c.addresses && x.c.addresses.length ? ctcAddrText(x.c.addresses[0]) : '');
  }
  ctcSuggestClose();
}
document.addEventListener('focusin', e => { if (ctcFieldOf(e.target)) ctcSuggest(e.target); });
document.addEventListener('input', e => { if (e.isTrusted && ctcFieldOf(e.target)) ctcSuggest(e.target); });
document.addEventListener('focusout', e => { const s = ctcSug; if (s && s.input === e.target) setTimeout(() => { if (ctcSug === s && document.activeElement !== s.input) ctcSuggestClose(); }, 200); });

/* ---------- where a contact is entered ---------- */
// [{ text, name, tel, urgent, set(number) | null, open() }] – only what the person looking may see in pinn. anyway
function ctcUseList() {
  const out = [], edit = ctcCanEdit();
  if (isCurrentUserGuest()) return out;
  const locked = (sub) => typeof mlsSubLocked === 'function' && mlsSubLocked('family', sub, true);
  const put = (role, who, name, tel, urgent, set, open) => { const key = 'contacts.use.' + role; if (String(name || '').trim() || String(tel || '').trim()) out.push({ text: tk(key, { name: who }), name: String(name || ''), tel: String(tel || ''), urgent, set: edit ? set : null, open }); };
  if (isViewAllowed('family') && !locked('health')) members.forEach(m => {
    const p = famPass(m.id);
    if (!p) return;
    const who = memberLabelRaw(m), open = () => famOpenPass(m.id);
    const save = (fn) => { const now = famPass(m.id); if (!now) return; emergencyPasses = { ...famPasses(), [m.id]: { ...now, ...fn(now), updated: new Date().toISOString(), updatedBy: (currentUser() && currentUser().id) || '' } }; persistState(); };
    if (famIsPet(m)) put('vet', who, p.vet, p.vetPhone, false, v => save(() => ({ vetPhone: v })), open);
    else put('doctor', who, p.doctor, p.doctorPhone, false, v => save(() => ({ doctorPhone: v })), open);
    (Array.isArray(p.contacts) ? p.contacts : []).forEach(x => { if (x) put('contact', who, x.name, x.phone, false, v => save(now => ({ contacts: now.contacts.map(y => (y && y.name === x.name && y.phone === x.phone ? { ...y, phone: v } : y)) })), open); });
  });
  // add-on "Pets"
  if (isViewAllowed('family') && !locked('pets') && typeof ptActive === 'function' && paHas('pets.open')) ptActive().forEach(p => {
    const open = () => paCall('pets.open', p.id);
    put('vet', p.name, p.vet, p.vetPhone, false, v => ptUpdate(p.id, x => ({ ...x, vetPhone: v })), open);
    put('emergencyVet', p.name, p.emergencyVet, p.emergencyVetPhone, true, v => ptUpdate(p.id, x => ({ ...x, emergencyVetPhone: v })), open);
  });
  // add-on "Baby"
  if (typeof slEntries !== 'undefined' && typeof slKids !== 'undefined' && window.pinnAddon.isOn('baby') && isViewAllowed('sleep')) slEntries.filter(e => e && e.type === 'doctor' && e.data).forEach(e => {
    const kid = slKids.find(k => k.id === e.child);
    if (kid) put(e.data.kind === 'ped' ? 'pediatrician' : 'doctor', kid.name || '?', e.data.name, e.data.phone, false, v => slDo(SL_ENTRIES, 'update', e.id, { data: Object.assign({}, e.data, { phone: v }) }), () => setView('sleep'));
  });
  return out;
}
// contact id -> [entry]. The number decides; without a match the exact name, as long as only one contact has it (then: diff)
function ctcUseMap() {
  const map = new Map(), add = (c, u, diff) => { if (!map.has(c.id)) map.set(c.id, []); map.get(c.id).push(Object.assign({ diff }, u)); };
  const uses = ctcUseList();
  if (!uses.length) return map;
  const all = ctcList(), named = (c, n) => !!n && [c.display, c.nick].some(x => ctcPlain(x) === n);
  uses.forEach(u => {
    const n = ctcPlain(u.name), tel = u.tel ? all.filter(c => (c.phones || []).some(p => ctcTelSame(p.v, u.tel))) : [], both = tel.filter(c => named(c, n));
    if (tel.length) { (both.length ? both : tel).forEach(c => add(c, u, false)); return; }
    const same = all.filter(c => named(c, n));
    if (same.length === 1) add(same[0], u, !!ctcBestTel(same[0], u.urgent));
  });
  return map;
}
function ctcUseHtml(c) {
  const list = ctcUseMap().get(c.id) || [];
  if (!list.length) return '';
  return `<section class="ct-card"><h4>${ctcT('contacts.use.title')}</h4>${list.map((u, i) => ctcLine('', `<button type="button" class="ct-link" data-ct="use-open" data-v="${i}">${ctcEsc(u.text)}</button>`
    + (u.diff ? `<small class="ct-sub ct-diff">${u.tel ? ctcT('contacts.use.other', { number: u.tel }) : ctcT('contacts.use.none')}</small>` : ''),
  u.diff && u.set ? `<button type="button" class="ct-btn" data-ct="use-take" data-v="${i}">${ctcT('contacts.use.take', { number: ctcBestTel(c, u.urgent) })}</button>` : '')).join('')}</section>`;
}
// People whose number is a different one somewhere: line above the list
function ctcUseDiffs() { return ctcCanEdit() ? [...ctcUseMap()].filter(x => x[1].some(u => u.diff && u.set)).map(x => x[0]) : []; }
function ctcUseClick(act, v, c) {
  const u = (ctcUseMap().get(c.id) || [])[Number(v)];
  if (!u) return;
  if (act === 'use-open') { u.open(); return; }
  if (!u.set || !u.diff) return;
  u.set(ctcBestTel(c, u.urgent));
  finShowToast(tk('common.saved'));
  ctcRender();
}

/* ---------- place of an appointment ---------- */
// { a: address, c: contact | null } of a text; several people at the same address: the one named in the text, otherwise only the address
function ctcPlaceOf(text) {
  const t = ' ' + ctcPlain(text) + ' ';
  if (t.length < 4) return null;
  const has = (x) => { const p = ctcPlain(x); return !!p && t.includes(' ' + p + ' '); };
  const hits = [];
  ctcList().forEach(c => (c.addresses || []).forEach(a => { if (a.street && has(a.street) && ((!a.zip && !a.city) || has(a.zip) || has(a.city))) hits.push({ a, c }); }));
  if (hits.length) {
    const named = hits.filter(h => has(h.c.display));
    if (named.length) return named[0];
    return hits.every(h => h.c === hits[0].c) ? hits[0] : { a: hits[0].a, c: null };
  }
  const byName = ctcList().filter(c => [c.display, c.nick].some(x => x && ' ' + ctcPlain(x) + ' ' === t));
  if (byName.length !== 1) return null;
  return { a: (byName[0].addresses || []).find(a => ctcAddrText(a)) || null, c: byName[0] };
}
function ctcEventLinks(ev) {
  const hit = ev && ev.location ? ctcPlaceOf(ev.location) : null;
  if (!hit) return [];
  const out = [];
  if (hit.a) out.push({ label: '🧭 ' + tk('contacts.route') + ' · ' + ctcAddrText(hit.a), href: ctcRoute(hit.a) });
  if (hit.c && isViewAllowed(CTC_ID)) out.push({ label: '📇 ' + hit.c.display, run: () => { ctcSel = hit.c.id; setView(CTC_ID); } });
  return out;
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('contactslinks');
