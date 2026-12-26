/* pinn. add-on "Contacts" (js/contactssetup.js, add-on "contacts" 1.1.0 – pinn. 2.4.1)
   Classic script, loaded by pinn. after the start before js/contacts.js (which holds the data and the helpers ctcEsc, ctcT …).
   Settings → Family → Contacts: what everybody feeds from the own accounts (iCloud, Google, CardDAV server) or from a file, for admins
   also guests and people of the former family account. Also the options of the birthday tile. ctcPick*: the window to choose contacts. The list of an account only ever goes to its
   owner; nothing that is not chosen is stored – neither on the server nor on the device. */

const CTC_KINDS = { apple: 'iCloud', google: 'Google', caldav: 'CardDAV' };
let ctcPick = null;      // { kind | file text, write (contacts of the family for the own account, js/contactssync.js), items, groups, all, chosen: Set, picks: Set, off: Set, q }
let ctcBdays = null;     // birthday state of the family (admins)

async function ctcSetup(box) {
  const me = ctcMe();
  if (!me.edit) { box.innerHTML = `<p class="ct-hint">${ctcT('contacts.set.adultsOnly')}</p>`; return; }
  if (!box.querySelector('.ct-set')) { box.innerHTML = '<div class="ct-set"></div>'; box.addEventListener('click', ctcSetupClick); box.addEventListener('change', ctcSetupChange); }
  const set = box.querySelector('.ct-set');
  if (!set.innerHTML) set.innerHTML = `<p class="ct-hint">${ctcT('contacts.loading')}</p>`;
  let f = null, err = '';
  try {
    if (!ctcData) await ctcLoad(true);
    f = await ctcCall('feeds');
    if (me.admin) ctcBdays = await ctcCall('birthday-state');
  } catch (e) { err = ctcError(e); }
  if (!set.isConnected) return;
  if (!f) { set.innerHTML = `<p class="ct-err">${ctcEsc(err)}</p>`; return; }
  const when = (iso) => (iso ? new Date(iso).toLocaleString(sysLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
  const feed = (x) => {
    const ico = PINN_CAL_SRC_ICON[x.kind] || '📇', name = CTC_KINDS[x.kind];
    let sub, btn;
    if (x.book) return `<div class="ct-feed"><span class="ct-feedico">${ico}</span><div class="ct-grow"><b>${name}</b><small>${ctcT('contacts.source.main')}</small></div></div>`;
    if (!x.connected) { sub = x.on ? tk('contacts.feed.lost') : tk('contacts.feed.notConnected'); btn = `<button type="button" class="ct-btn" data-s="connect">${ctcT('contacts.feed.connect')}</button>${x.on ? `<button type="button" class="ct-btn" data-s="stop" data-k="${x.kind}">${ctcT('contacts.feed.stop')}</button>` : ''}`; } else {
      sub = x.on ? tk('contacts.feed.count', { n: x.count }) + (x.at ? ' · ' + when(x.at) : '') : x.account;
      btn = `<button type="button" class="ct-btn${x.on ? '' : ' is-main'}" data-s="choose" data-k="${x.kind}">${ctcT(x.on ? 'contacts.feed.change' : 'contacts.feed.choose')}</button>`
        + (x.on ? `<button type="button" class="ct-btn" data-s="refresh" data-k="${x.kind}">${ctcT('contacts.feed.refresh')}</button><button type="button" class="ct-btn" data-s="stop" data-k="${x.kind}">${ctcT('contacts.feed.stop')}</button>` : '');
    }
    return `<div class="ct-feed"><span class="ct-feedico">${ico}</span><div class="ct-grow"><b>${name}</b><small>${ctcEsc(sub)}</small>${x.on && x.groups.length ? `<small>${ctcEsc(x.all ? tk('contacts.pick.all') : x.groups.join(', '))}</small>` : ''}${x.error && x.connected ? `<small class="ct-err">${ctcEsc(pinnCalServerText(x.error))}</small>${x.code === 'google_scope' ? `<button type="button" class="ct-btn is-main" data-s="google">${ctcT('contacts.google.allow')}</button>` : ''}` : ''}<div class="ct-feedbtns">${btn}</div>${ctcWriteHtml(x)}</div></div>`;
  };
  const b = ctcBdays;
  set.innerHTML = `${ctcBookHtml()}
    <h4>${ctcT('contacts.feed.title')}</h4><p class="ct-hint">${ctcT('contacts.feed.text')}</p>
    ${f.feeds.filter(x => x.available || x.connected || x.on).map(feed).join('')}
    <div class="ct-feed"><span class="ct-feedico">📄</span><div class="ct-grow"><b>${ctcT('contacts.kind.file')}</b><small>${ctcT('contacts.file.text')}</small><div class="ct-feedbtns"><label class="ct-btn">${ctcT('contacts.file.choose')}<input type="file" accept=".vcf,text/vcard,text/x-vcard" class="hidden" data-s="file"></label></div></div></div>
    <p id="ctsErr" class="ct-err hidden"></p>
    ${me.admin && b && b.missing.length ? `<h4>${ctcT('contacts.bd.title')}</h4><p class="ct-hint">${ctcT('contacts.bd.missing')}</p><div class="ct-pickbox">${b.missing.map(x => `<label class="ct-check"><input type="checkbox" checked data-bd="${ctcEsc(x.id)}"><span>${ctcEsc(x.n)}</span><small>${ctcEsc(ctcDateText((x.y || '-') + '-' + String(x.m).padStart(2, '0') + '-' + String(x.d).padStart(2, '0')))}</small></label>`).join('')}</div><div class="ct-feedbtns"><button type="button" class="ct-btn is-main" data-s="birthdays">${ctcT('contacts.bd.adopt')}</button><button type="button" class="ct-btn" data-s="birthdays-skip">${ctcT('contacts.bd.skip')}</button></div>` : ''}
    ${ctcTileHtml()}
    ${me.admin ? `<h4>${ctcT('contacts.guests.title')}</h4><label class="ct-check"><input type="checkbox" data-s="guests"${ctcData && ctcData.settings && ctcData.settings.guests ? ' checked' : ''}><span>${ctcT('contacts.guests.text')}</span></label>` : ''}
    <h4>${ctcT('contacts.toPhone')}</h4><p class="ct-hint">${ctcT('contacts.export.text')}</p><button type="button" class="ct-btn" data-s="export">${ctcT('contacts.export.all')}</button>
    ${ctcBookOffer()}`;
}
function ctcSetupErr(e) { const el = document.getElementById('ctsErr'); if (!el) { finShowToast(ctcError(e), true); return; } el.textContent = pinnCalServerText(ctcError(e)); el.classList.remove('hidden'); el.scrollIntoView({ block: 'nearest' }); }
function ctcSetupRedraw() { const s = document.querySelector('#paSet_contacts_main .set-body'); if (s) ctcSetup(s); }
async function ctcSetupClick(e) {
  const b = e.target.closest('button[data-s]');
  if (!b) return;
  const act = b.dataset.s, kind = b.dataset.k;
  b.disabled = true;
  try {
    if (act === 'connect') { openSettingsCard('pinnCalSettings'); return; }
    if (act === 'google') { await ctcGoogleAllow(); return; }
    if (act === 'choose') { await ctcPickOpen(kind); return; }
    if (act === 'write') { await ctcWriteStart(kind); return; }
    if (act === 'write-change') { ctcWriteChoose(kind, (await ctcCall('feeds')).feeds.find(x => x.kind === kind).out); return; }
    if (act === 'write-pending') { await ctcWritePending(kind); return; }
    if (act === 'write-stop') { await ctcWriteStop(kind); return; }
    if (act === 'write-google') { await ctcWriteScope({ code: 'google_write' }, 'write.' + kind); return; }
    if (act === 'clashes') { await ctcClashOpen(); return; }
    if (act.indexOf('book') === 0) { await ctcBookClick(act); return; }
    if (act === 'refresh') { const r = await ctcCall('refresh', { kind }); await ctcLoad(true); finShowToast(tk('contacts.feed.done', { added: r.added, changed: r.changed })); loadBirthdays(true); ctcSetupRedraw(); return; }
    if (act === 'export') { await ctcExport([], tk('contacts.title')); return; }
    if (act === 'tile-unhide') { overviewBdayHidden = new Set(); saveOverviewPrefs(); ctcSetupRedraw(); return; }
    if (act === 'birthdays' || act === 'birthdays-skip') {
      const adopt = act === 'birthdays' ? [...document.querySelectorAll('#paSet_contacts_main [data-bd]')].filter(x => x.checked).map(x => x.dataset.bd) : [];
      await ctcCall('birthday-switch', { adopt });
      await ctcLoad(true);
      loadBirthdays(true);
      ctcSetupRedraw();
      return;
    }
    if (act === 'stop') {
      const v = await paCardAsk({ title: tk('contacts.feed.stop'), text: tk('contacts.feed.stopText'), buttons: [{ v: 'keep', label: tk('contacts.feed.keep'), primary: true }, { v: 'drop', label: tk('contacts.feed.drop'), danger: true }] });
      if (!v) return;
      await ctcCall('stop', { kind, keep: v === 'keep' });
      await ctcLoad(true);
      loadBirthdays(true);
      ctcSetupRedraw();
    }
  } catch (err) {
    if (err.code === 'google_scope') { if (await ctcAsk(tk('contacts.google.title'), tk('contacts.google.text'), tk('contacts.google.allow'))) ctcGoogleAllow().catch(ctcSetupErr); } else ctcSetupErr(err);
  } finally { b.disabled = false; }
}
async function ctcSetupChange(e) {
  const t = e.target;
  if (t.dataset.s === 'tile-days') {
    const n = Number(t.value);
    overviewBdayDays = OVERVIEW_BDAY_DAY_OPTIONS.includes(n) ? n : 14;
    saveOverviewPrefs();
  } else if (t.dataset.s === 'tile-only') {
    overviewBdayOnlyUpcoming = !!t.checked;
    saveOverviewPrefs();
  } else if (t.dataset.s === 'guests') {
    try { await ctcCall('guests', { on: t.checked }); await ctcLoad(true); } catch (err) { t.checked = !t.checked; ctcSetupErr(err); }
  } else if (t.dataset.s === 'file' && t.files[0]) {
    const f = t.files[0];
    t.value = '';
    try { if (f.size > 25 * 1024 * 1024) throw Object.assign(new Error('size'), { code: 'file_size' }); await ctcPickFile(await f.text()); } catch (err) { ctcSetupErr(err); }
  }
}
// Options of the birthday tile on the overview (the tile is part of pinn., its values are the personal ones of the profile)
function ctcTileHtml() {
  const hidden = overviewBdayHidden ? overviewBdayHidden.size : 0;
  return `<h4>${ctcT('contacts.tile.title')}</h4>
    <select class="w-full max-w-xs rounded-lg border border-ink/15 px-3 py-2 text-sm mb-3" data-s="tile-days" aria-label="${ctcT('contacts.tile.title')}">${OVERVIEW_BDAY_DAY_OPTIONS.map(n => `<option value="${n}"${n === overviewBdayDays ? ' selected' : ''}>${ctcT('contacts.tile.next' + n)}</option>`).join('')}</select>
    <label class="ct-check"><input type="checkbox" data-s="tile-only"${overviewBdayOnlyUpcoming ? ' checked' : ''}><span>${ctcT('contacts.tile.onlyUpcoming')}</span></label>
    <div class="ct-feedbtns"><button type="button" class="ct-btn" data-s="tile-unhide"${hidden ? '' : ' disabled'}>${hidden ? ctcEsc(tk('contacts.tile.showHidden', { n: hidden })) : ctcT('contacts.tile.noneHidden')}</button></div>
    <p class="ct-hint">${ctcT('contacts.tile.hideTip')}</p>`;
}
/* ---------- Google: access to the contacts (how = 'write': also to change them) ---------- */
async function ctcGoogleAllow(how) {
  const r = await postJson('/api/pinn/calendar/accounts/google/start', { origin: location.origin, contacts: how || true });
  if (!r.url) throw new Error(tk('calLink.googleStartFailed'));
  location.href = r.url;
}
function ctcGoogleReturn(r) {
  window.pinnAddon.openSettings('paSet_contacts_main');
  if (r && r.text) finShowToast(r.text, !r.ok);
  let after = '';
  try { after = sessionStorage.getItem('pinn.contacts.after') || ''; sessionStorage.removeItem('pinn.contacts.after'); } catch (e) { /* nothing noted */ }
  if (!r || !r.ok) return;
  if (after === 'book.google') ctcBookScope('google').catch(ctcSetupErr);
  else if (after === 'write.google') ctcCall('feeds').then(f => ctcWriteChoose('google', f.feeds.find(x => x.kind === 'google').out)).catch(ctcSetupErr);
  else ctcPickOpen('google').catch(ctcSetupErr);
}

/* ---------- choosing contacts ---------- */
async function ctcPickOpen(kind) {
  const d = await ctcCall('browse', { kind });
  const chosen = new Set(d.chosen), auto = (i) => d.all || i.groups.some(g => chosen.has(g));
  ctcPick = { kind, items: d.items, groups: d.groups, all: d.all, chosen, picks: new Set(d.items.filter(i => i.on && !auto(i)).map(i => i.id)), off: new Set(d.items.filter(i => i.off && auto(i)).map(i => i.id)), q: '' };
  // first time while people of the former family account are still missing: people with a birthday are ticked already
  if (d.first && ctcBdays && ctcBdays.missing.length) d.items.forEach(i => { if (i.birthday) ctcPick.picks.add(i.id); });
  ctcPickShow();
}
async function ctcPickFile(text) {
  // the preview does not need the pictures
  const d = await ctcCall('file', { text: text.replace(/^PHOTO[^\n]*\n(?:[ \t][^\n]*\n)*/gim, '') });
  const names = [...new Set(d.cards.flatMap(c => c.groups || []))];
  ctcPick = { kind: 'file', text, items: d.cards.map(c => ({ id: String(c.i), name: c.name, sub: c.sub, birthday: c.birthday, groups: c.groups || [] })), groups: names.map(n => ({ id: n, name: n, count: 0 })), all: d.cards.length < 6, chosen: new Set(), picks: new Set(), off: new Set(), q: '' };
  ctcPickShow();
}
function ctcPickAuto(i) { return ctcPick.all || i.groups.some(g => ctcPick.chosen.has(g)); }
function ctcPickOn(i) { return ctcPickAuto(i) ? !ctcPick.off.has(i.id) : ctcPick.picks.has(i.id); }
function ctcPickShow() {
  const p = ctcPick;
  fzOpenModal(`<div class="ct-pickwin"><h3 class="font-head text-lg mb-1">${ctcT(p.write ? 'contacts.out.title' : 'contacts.pick.title', { name: p.kind === 'file' ? tk('contacts.kind.file') : CTC_KINDS[p.kind] })}</h3><p class="ct-hint">${ctcT(p.write ? 'contacts.out.pick' : 'contacts.pick.text')}${p.kind === 'file' ? '' : ' ' + ctcT('contacts.pick.groupText')}</p>
    <div class="ct-chips is-wrap" id="ctpGroups"></div><input type="search" id="ctpQ" class="fz-in" autocomplete="off" placeholder="${ctcT('contacts.search')}" aria-label="${ctcT('contacts.search')}">
    <div class="ct-pickacts"><button type="button" class="ct-link" data-pick="birthday">${ctcT('contacts.pick.birthday')}</button><button type="button" class="ct-link" data-pick="none">${ctcT('contacts.pick.none')}</button></div>
    <div class="ct-pickbox" id="ctpList"></div><p id="ctpErr" class="ct-err hidden"></p><div class="ct-foot"><button type="button" class="ct-btn" data-pick="cancel">${ctcT('common.cancel')}</button><button type="button" class="ct-btn is-main" data-pick="save" id="ctpSave"></button></div></div>`, box => {
    ctcPickDraw();
    box.querySelector('#ctpQ').addEventListener('input', e => { p.q = e.target.value; ctcPickDraw(); });
    const w = box.querySelector('.ct-pickwin');
    w.addEventListener('change', e => {
      const id = e.target.dataset.pid, i = id !== undefined && p.items.find(x => x.id === id);
      if (!i) return;
      const set = ctcPickAuto(i) ? p.off : p.picks, add = ctcPickAuto(i) ? !e.target.checked : e.target.checked;
      if (add) set.add(id); else set.delete(id);
      ctcPickCount();
    });
    w.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]');
      if (!b) return;
      const a = b.dataset.pick;
      if (a === 'cancel') { ctcPick = null; fzCloseModal(); return; }
      if (a === 'save') { ctcPickSave(b); return; }
      if (a === 'all') { p.all = !p.all; p.off.clear(); if (p.all) p.picks.clear(); }
      if (a === 'group') { const g = b.dataset.v; if (p.chosen.has(g)) p.chosen.delete(g); else { p.chosen.add(g); p.items.forEach(i => { if (i.groups.includes(g)) { p.off.delete(i.id); p.picks.delete(i.id); } }); } }
      if (a === 'none') { p.all = false; p.chosen.clear(); p.picks.clear(); p.off.clear(); }
      if (a === 'birthday') p.items.forEach(i => { if (i.birthday && !ctcPickOn(i)) { if (ctcPickAuto(i)) p.off.delete(i.id); else p.picks.add(i.id); } });
      ctcPickDraw();
    });
  });
}
function ctcPickCount() { const b = document.getElementById('ctpSave'); if (b && ctcPick) b.textContent = tk('contacts.pick.save', { n: ctcPick.items.filter(ctcPickOn).length }); }
function ctcPickDraw() {
  const p = ctcPick, words = gsWords(p.q), max = 400;
  const chip = (act, v, text, on) => `<button type="button" class="ls-pick${on ? ' active' : ''}" data-pick="${act}" data-v="${ctcEsc(v)}" aria-pressed="${on}">${text}</button>`;
  document.getElementById('ctpGroups').innerHTML = chip('all', '', ctcT('contacts.pick.all'), p.all) + p.groups.map(g => chip('group', g.id, ctcEsc(g.name) + (g.count ? ' · ' + g.count : ''), p.chosen.has(g.id))).join('');
  const list = p.items.filter(i => { const h = gsNorm(i.name + ' ' + i.sub); return words.every(w => h.includes(w)); });
  document.getElementById('ctpList').innerHTML = list.slice(0, max).map(i => `<label class="ct-check"><input type="checkbox" data-pid="${ctcEsc(i.id)}"${ctcPickOn(i) ? ' checked' : ''}><span>${ctcEsc(i.name)}</span>${i.sub ? `<small>${ctcEsc(i.sub)}</small>` : ''}${i.birthday ? '<small>🎂</small>' : ''}</label>`).join('')
    + (list.length > max ? `<p class="ct-hint">${ctcT('contacts.pick.more', { n: list.length - max })}</p>` : '') || `<p class="ct-hint">${ctcT('contacts.noHits')}</p>`;
  ctcPickCount();
}
async function ctcPickSave(btn) {
  const p = ctcPick;
  btn.disabled = true;
  btn.textContent = tk('contacts.pick.busy');
  try {
    if (p.write) { await ctcWritePreview(p); if (document.body.contains(btn)) { btn.disabled = false; ctcPickCount(); } return; }
    const r = p.kind === 'file' ? await ctcCall('file', { text: p.text, take: p.items.filter(ctcPickOn).map(i => Number(i.id)) })
      : await ctcCall('choose', { kind: p.kind, all: p.all, groups: [...p.chosen], picks: p.items.filter(i => p.picks.has(i.id) && !ctcPickAuto(i)).map(i => i.id), excluded: p.items.filter(i => p.off.has(i.id) && ctcPickAuto(i)).map(i => i.id) });
    ctcPick = null;
    fzCloseModal();
    await ctcLoad(true);
    loadBirthdays(true);
    ctcSetupRedraw();
    finShowToast(tk('contacts.feed.done', { added: r.added, changed: r.changed }));
    if (ctcData && (ctcData.doubles || []).length) ctcDoublesOpen();   // the same person from two accounts: ask right away
  } catch (e) {
    btn.disabled = false;
    ctcPickCount();
    const el = document.getElementById('ctpErr');
    if (el) { el.textContent = pinnCalServerText(ctcError(e)); el.classList.remove('hidden'); }
  }
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('contactssetup');
