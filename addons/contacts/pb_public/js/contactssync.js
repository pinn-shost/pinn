/* pinn. add-on "Contacts" (js/contactssync.js, add-on "contacts" 1.0.0 – pinn. 2.4.0)
   Classic script, loaded by pinn. after the start before js/contacts.js (which holds the data and the helpers ctcEsc, ctcT …).
   Everything pinn. writes into accounts (server: pb_hooks/pinn-contacts-sync.js):
   - ctcWrite*: contacts of the family in the own account – explanation, choice (window of js/contactssetup.js), preview, run
   - ctcBook*:  an own account as the address book of the family – both ways side by side, set-up, preview, way back
   - ctcClash*: details that differ between the address book and an account: the person decides, nothing is overwritten silently
   - ctcPush:   right after saving the change is handed over to the accounts, without making the person wait
   Nothing is written before the preview was confirmed. */

// Words for labels address books have no standard name for
function ctcWords() {
  const out = {};
  ['phones.emergency', 'addresses.holiday', 'addresses.billing', 'dates.nameday'].forEach(k => { const key = 'contacts.label.' + k; out[k] = tk(key); });
  return out;
}
function ctcOutNames(list) { return [...new Set((list || []).map(x => (CTC_KINDS[x.kind] || x.kind) + (x.who ? ' · ' + x.who : '')))].join(', '); }
function ctcBookName(b) { return (CTC_KINDS[b.kind] || b.kind) + (b.who ? ' · ' + b.who : '') + (b.name ? ' · ' + b.name : ''); }

/* ---------- after saving ---------- */
async function ctcPush(id) {
  try {
    const r = await ctcCall('push', { id });
    if (r.failed && r.failed.length) finShowToast(tk('contacts.out.failed', { name: ctcOutNames(r.failed) }), true);
    await ctcLoad(true);
  } catch (e) { /* the server tries again at night */ }
}

/* ---------- running ---------- */
// The server writes a few cards per request: ask again until nothing is left. Shows the progress in el
async function ctcRunAll(first, act, body, el) {
  const sum = { added: 0, changed: 0, pending: 0, clashes: 0 };
  let r = first;
  for (let i = 0; r && i < 500; i++) {
    sum.added += r.added || 0; sum.changed += r.changed || 0; sum.pending = r.pending || 0; sum.clashes = r.clashes || 0;
    if (!r.left) break;
    if (el) el.textContent = tk('contacts.out.left', { n: r.left });
    r = await ctcAgain(() => ctcCall(act, body));
  }
  return sum;
}
// Another run (e.g. the night) is busy with the same account: wait a little
async function ctcAgain(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) { if (e.code !== 'busy' || i > 20) throw e; await new Promise(res => setTimeout(res, 3000)); }
  }
}
async function ctcRunDone(sum) {
  fzCloseModal();
  await ctcLoad(true);
  loadBirthdays(true);
  ctcSetupRedraw();
  finShowToast(tk('contacts.feed.done', { added: sum.added, changed: sum.changed }));
  if (sum.clashes) ctcClashOpen();
}
// Google has to allow changing first: explain, sign in, come back to the same place (ctcGoogleReturn)
async function ctcWriteScope(err, after) {
  if (err.code !== 'google_write') throw err;
  if (!await ctcAsk(tk('contacts.google.title'), tk('contacts.google.writeText'), tk('contacts.google.allow'))) return;
  try { sessionStorage.setItem('pinn.contacts.after', after); } catch (e) { /* only the return is less comfortable */ }
  await ctcGoogleAllow('write');
}

/* ---------- people who may already be there ---------- */
function ctcMatchHtml(list, skip) {
  return !list.length ? '' : `<p class="ct-hint">${ctcT('contacts.match.text')}</p><div class="ct-pickbox">${list.map(m => `<div class="ct-match"><span><b>${ctcEsc(m.name)}</b><small>${ctcT('contacts.match.found', { name: m.match })} · ${ctcT('contacts.doubles.why.' + m.why)}</small></span><select class="fz-in" data-join="${ctcEsc(m.id)}" aria-label="${ctcEsc(m.name)}"><option value="${ctcEsc(m.remote)}">${ctcT('contacts.match.same')}</option><option value="new">${ctcT('contacts.match.new')}</option>${skip ? `<option value="skip">${ctcT('contacts.match.skip')}</option>` : ''}</select></div>`).join('')}</div>`;
}
function ctcMatchRead(box) { const out = {}; box.querySelectorAll('[data-join]').forEach(s => { out[s.dataset.join] = s.value; }); return out; }
// Window with a preview and one button that starts the work. run(join, progress element) does it
function ctcPreview(o) {
  fzOpenModal(`<div class="ct-pickwin"><h3 class="font-head text-lg mb-1">${ctcEsc(o.title)}</h3>${o.lines.map(t => `<p class="ct-hint">${ctcEsc(t)}</p>`).join('')}${ctcMatchHtml(o.matches, o.skip)}
    <p id="ctvErr" class="ct-err hidden"></p><div class="ct-foot"><button type="button" class="ct-btn" id="ctvNo">${ctcT('common.cancel')}</button><button type="button" class="ct-btn is-main" id="ctvGo">${ctcEsc(o.ok)}</button></div></div>`, box => {
    box.querySelector('#ctvNo').addEventListener('click', () => fzCloseModal());
    const go = box.querySelector('#ctvGo');
    go.addEventListener('click', async () => {
      const join = ctcMatchRead(box);
      box.querySelectorAll('button, select').forEach(x => { x.disabled = true; });
      go.textContent = tk('contacts.pick.busy');
      try { await ctcRunDone(await o.run(join, go)); } catch (e) {
        const el = document.getElementById('ctvErr');
        ctcLoad(true).then(ctcSetupRedraw);
        if (!el) { ctcSetupErr(e); return; }
        box.querySelectorAll('button, select').forEach(x => { x.disabled = false; });
        go.textContent = o.ok;
        el.textContent = pinnCalServerText(ctcError(e));
        el.classList.remove('hidden');
      }
    });
  });
}

/* ---------- A) contacts of the family in the own account ---------- */
async function ctcWriteStart(kind) {
  const ok = await paCardAsk({ title: tk('contacts.out.title', { name: CTC_KINDS[kind] }), text: tk('contacts.out.ask'), list: [tk('contacts.out.rule1'), tk('contacts.out.rule2'), tk('contacts.out.rule3'), tk('contacts.out.rule4')], buttons: [{ v: 'ok', label: tk('contacts.out.next'), primary: true }] });
  if (ok === 'ok') ctcWriteChoose(kind, null);
}
function ctcWriteChoose(kind, w) {
  const items = ctcList().filter(c => !c.waiting).map(c => ({ id: c.id, name: c.display, sub: c.company !== c.display ? c.company : '', birthday: !!c.birthday, groups: c.groups || [] })).sort((a, b) => a.name.localeCompare(b.name, sysLocale()));
  const names = [...new Set(items.flatMap(i => i.groups))].sort((a, b) => a.localeCompare(b, sysLocale()));
  ctcPick = { kind, write: true, items, groups: names.map(n => ({ id: n, name: n, count: items.filter(i => i.groups.includes(n)).length })), all: !!(w && w.all), chosen: new Set(w ? w.groups : []), picks: new Set(w ? w.picks : []), off: new Set(w ? w.off : []), q: '' };
  ctcPickShow();
}
async function ctcWritePreview(p) {
  const body = { kind: p.kind, all: p.all, groups: [...p.chosen], picks: p.items.filter(i => p.picks.has(i.id) && !ctcPickAuto(i)).map(i => i.id), off: p.items.filter(i => p.off.has(i.id) && ctcPickAuto(i)).map(i => i.id) };
  let d;
  try { d = await ctcCall('write-plan', body); } catch (e) { await ctcWriteScope(e, 'write.' + p.kind); return; }
  const lines = [tk('contacts.out.plan', { name: CTC_KINDS[p.kind] })];
  if (d.fresh) lines.push(tk('contacts.out.planNew', { n: d.fresh }));
  if (d.linked) lines.push(tk('contacts.out.planLinked', { n: d.linked }));
  if (!d.total) lines.push(tk('contacts.out.planNone'));
  ctcPreview({ title: tk('contacts.out.title', { name: CTC_KINDS[p.kind] }), lines, matches: d.matches, skip: true, ok: tk('contacts.out.go'),
    run: async (join, el) => {
      const off = body.off.concat(Object.keys(join).filter(id => join[id] === 'skip'));
      Object.keys(join).forEach(id => { if (join[id] === 'skip') delete join[id]; });
      return ctcRunAll(await ctcAgain(() => ctcCall('write-on', { ...body, off, join, names: ctcWords(), confirm: true })), 'write-run', { kind: p.kind }, el);
    } });
}
// Contacts that came later and seem to be in the account already
async function ctcWritePending(kind) {
  const d = await ctcCall('write-plan', { kind, pending: true });
  ctcPreview({ title: tk('contacts.match.title'), lines: [], matches: d.matches, skip: true, ok: tk('common.save'), run: async (join, el) => ctcRunAll(await ctcAgain(() => ctcCall('write-join', { kind, join })), 'write-run', { kind }, el) });
}
async function ctcWriteStop(kind) {
  if (!await ctcAsk(tk('contacts.out.stop'), tk('contacts.out.stopText'), tk('contacts.out.stop'))) return;
  await ctcCall('write-off', { kind });
  await ctcLoad(true);
  ctcSetupRedraw();
}
// Part of an account in the settings
function ctcWriteHtml(x) {
  if (!x.connected || !ctcMe().adult || x.book) return '';
  const o = x.out, k = x.kind, btn = (s, text, main) => `<button type="button" class="ct-btn${main ? ' is-main' : ''}" data-s="${s}" data-k="${k}">${text}</button>`;
  if (!o) return `<div class="ct-outbox"><small>${ctcT('contacts.out.text')}</small><div class="ct-feedbtns">${btn('write', ctcT('contacts.out.start'))}</div></div>`;
  return `<div class="ct-outbox"><small>✍️ ${ctcT('contacts.out.on', { n: o.count })}${o.left ? ' · ' + ctcT('contacts.out.left', { n: o.left }) : ''}</small>${o.error ? `<small class="ct-err">${ctcEsc(pinnCalServerText(ctcError({ code: o.code, message: o.error })))}</small>` : ''}
    <div class="ct-feedbtns">${o.clashes ? btn('clashes', ctcT('contacts.clash.n', { n: o.clashes }), true) : ''}${o.pending ? btn('write-pending', ctcT('contacts.match.n', { n: o.pending }), true) : ''}${o.code === 'google_write' ? btn('write-google', ctcT('contacts.google.allow'), true) : ''}${btn('write-change', ctcT('contacts.feed.change'))}${btn('write-stop', ctcT('contacts.out.stop'))}</div></div>`;
}

/* ---------- B) an own account as the address book of the family ---------- */
function ctcBookHtml(feeds) {
  const b = ctcData && ctcData.book, me = ctcMe();
  if (!b) return `<div class="ct-book"><b>${ctcT('contacts.set.book')}</b><small>${ctcT('contacts.set.bookText')}</small></div>`;
  const when = b.at ? new Date(b.at).toLocaleString(sysLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  const btn = (s, text, main) => `<button type="button" class="ct-btn${main ? ' is-main' : ''}" data-s="${s}">${text}</button>`;
  return `<div class="ct-book"><b>${ctcT('contacts.book.is', { name: ctcBookName(b) })}</b><small>${ctcT(b.lost ? 'contacts.book.lost' : 'contacts.book.text')}${when ? ' · ' + ctcEsc(when) : ''}</small>
    ${b.code === 'many_gone' ? `<small class="ct-err">${ctcT('contacts.err.many_gone', { n: b.gone })}</small>` : b.error ? `<small class="ct-err">${ctcEsc(pinnCalServerText(ctcError({ code: b.code, message: b.error })))}</small>` : ''}
    <div class="ct-feedbtns">${b.lost ? '' : btn('book-run', ctcT('contacts.feed.refresh'))}${ctcData.clashes ? btn('clashes', ctcT('contacts.clash.n', { n: ctcData.clashes }), true) : ''}${b.pending ? btn('book-pending', ctcT('contacts.match.n', { n: b.pending }), true) : ''}${me.admin && b.code === 'many_gone' ? btn('book-force', ctcT('contacts.book.force')) : ''}${me.admin ? btn('book-off', ctcT('contacts.book.off'), b.lost) : ''}</div></div>`;
}
function ctcBookOffer(feeds) {
  const me = ctcMe();
  if (!me.admin || !me.adult || (ctcData && ctcData.book)) return '';
  return `<h4>${ctcT('contacts.book.title')}</h4><p class="ct-hint">${ctcT('contacts.book.offer')}</p><button type="button" class="ct-btn" data-s="book">${ctcT('contacts.book.start')}</button>`;
}
async function ctcBookStart() {
  const f = await ctcCall('feeds'), list = f.feeds.filter(x => x.connected);
  const way = (key, n) => `<div class="ct-way"><b>${ctcT('contacts.book.' + key)}</b><ul>${Array.from({ length: n }, (x, i) => `<li>${ctcT('contacts.book.' + key + (i + 1))}</li>`).join('')}</ul></div>`;
  fzOpenModal(`<div class="ct-pickwin"><h3 class="font-head text-lg mb-1">${ctcT('contacts.book.title')}</h3><div class="ct-ways">${way('wayA', 4)}${way('wayB', 5)}</div>
    <p class="ct-hint">${ctcT(list.length ? 'contacts.book.which' : 'contacts.book.noAccount')}</p><p id="ctvErr" class="ct-err hidden"></p>
    <div class="ct-foot"><button type="button" class="ct-btn" data-w="">${ctcT('contacts.book.stay')}</button>${list.length ? list.map(x => `<button type="button" class="ct-btn is-main" data-w="${x.kind}">${CTC_KINDS[x.kind]}</button>`).join('') : `<button type="button" class="ct-btn is-main" data-w="connect">${ctcT('contacts.feed.connect')}</button>`}</div></div>`, box => {
    box.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', async () => {
      const k = b.dataset.w;
      if (!k || k === 'connect') { fzCloseModal(); if (k) openSettingsCard('pinnCalSettings'); return; }
      b.disabled = true;
      try { await ctcBookScope(k); } catch (e) { b.disabled = false; const el = document.getElementById('ctvErr'); if (el) { el.textContent = pinnCalServerText(ctcError(e)); el.classList.remove('hidden'); } }
    }));
  });
}
// Which part of the account? A group of its own is the recommendation: otherwise the family sees everything
async function ctcBookScope(kind) {
  let d;
  try { d = await ctcCall('book-scopes', { kind }); } catch (e) { await ctcWriteScope(e, 'book.' + kind); return; }
  const row = (v, html, on) => `<label class="ct-check"><input type="radio" name="ctScope" value="${ctcEsc(v)}"${on ? ' checked' : ''}><span>${html}</span></label>`;
  const count = (n) => ` <small>${ctcT('contacts.feed.count', { n })}</small>`;
  fzOpenModal(`<div class="ct-pickwin"><h3 class="font-head text-lg mb-1">${ctcT('contacts.book.scope', { name: CTC_KINDS[kind] })}</h3><p class="ct-hint">${ctcT('contacts.book.scopeText')}</p>
    ${row('new', ctcT('contacts.book.newGroup'), true)}<input id="ctScopeName" class="fz-in" maxlength="60" autocomplete="off" aria-label="${ctcT('contacts.book.newGroup')}" value="${ctcT('contacts.book.groupName')}">
    ${d.groups.map((g, i) => row('g' + i, ctcT('contacts.book.group', { name: g.name }) + count(g.count))).join('')}${d.books.length > 1 ? d.books.map((b, i) => row('b' + i, ctcT('contacts.book.addressbook', { name: b.name || CTC_KINDS[kind] }) + count(b.count))).join('') : ''}${row('all', ctcT('contacts.pick.all') + count(d.total))}
    <p id="ctvErr" class="ct-err hidden"></p><div class="ct-foot"><button type="button" class="ct-btn" id="ctsNo">${ctcT('common.cancel')}</button><button type="button" class="ct-btn is-main" id="ctsGo">${ctcT('contacts.out.next')}</button></div></div>`, box => {
    box.querySelector('#ctsNo').addEventListener('click', () => fzCloseModal());
    box.querySelector('#ctScopeName').addEventListener('focus', () => { box.querySelector('input[value="new"]').checked = true; });
    box.querySelector('#ctsGo').addEventListener('click', async e => {
      const v = box.querySelector('input[name="ctScope"]:checked').value, name = box.querySelector('#ctScopeName').value.trim();
      const err = (t) => { const el = document.getElementById('ctvErr'); el.textContent = t; el.classList.remove('hidden'); };
      if (v === 'new' && !name) { err(tk('contacts.err.no_name')); return; }
      const scope = v === 'new' ? { type: 'group', create: name } : v === 'all' ? { type: 'all' } : v.charAt(0) === 'g' ? { type: 'group', id: d.groups[Number(v.slice(1))].id } : { type: 'book', id: d.books[Number(v.slice(1))].id };
      e.target.disabled = true;
      try { await ctcBookPreview(kind, scope); } catch (x) { e.target.disabled = false; err(pinnCalServerText(ctcError(x))); }
    });
  });
}
async function ctcBookPreview(kind, scope) {
  const d = await ctcCall('book-plan', { kind, scope });
  const lines = [tk('contacts.book.plan')];
  if (d.fresh) lines.push(tk('contacts.book.planOut', { n: d.fresh, name: CTC_KINDS[kind] }));
  if (d.same) lines.push(tk('contacts.out.planLinked', { n: d.same }));
  if (d.visible) lines.push(tk('contacts.book.planIn', { n: d.visible }));
  lines.push(tk('contacts.book.planDelete'));
  ctcPreview({ title: tk('contacts.book.title'), lines, matches: d.matches, ok: tk('contacts.book.go'),
    run: async (join, el) => ctcRunAll(await ctcAgain(() => ctcCall('book-on', { kind, scope, join, names: ctcWords(), confirm: true })), 'book-run', {}, el) });
}
async function ctcBookClick(act) {
  if (act === 'book') return ctcBookStart();
  if (act === 'book-pending') {
    const d = await ctcCall('book-plan', { pending: true });
    return ctcPreview({ title: tk('contacts.match.title'), lines: [], matches: d.matches, ok: tk('common.save'), run: async (join, el) => ctcRunAll(await ctcAgain(() => ctcCall('book-join', { join })), 'book-run', {}, el) });
  }
  if (act === 'book-off') {
    if (!await ctcAsk(tk('contacts.book.off'), tk('contacts.book.offText'), tk('contacts.book.off'))) return;
    await ctcCall('book-off', { confirm: true });
    await ctcLoad(true);
    ctcSetupRedraw();
    return;
  }
  const force = act === 'book-force';
  if (force && !await ctcAsk(tk('contacts.book.force'), tk('contacts.err.many_gone', { n: ctcData.book.gone }), tk('contacts.book.force'), true)) return;
  let r;
  try { r = await ctcRunAll(await ctcAgain(() => ctcCall('book-run', { force })), 'book-run', { force }, null); } catch (e) { await ctcLoad(true); ctcSetupRedraw(); throw e; }
  await ctcRunDone(r);
}

/* ---------- details that differ ---------- */
async function ctcClashOpen() {
  const d = await ctcCall('clashes');
  if (!d.list.length) { await ctcLoad(true); return; }
  const F = (k) => ctcT(k === 'name' ? 'contacts.f.name' : k === 'birthday' || k === 'note' ? 'contacts.' + k : 'contacts.f.' + k);
  const show = (f, v) => ctcEsc(f === 'birthday' ? ctcDateText(v) : v);
  fzOpenModal(`<div class="ct-pickwin"><h3 class="font-head text-lg mb-1">${ctcT('contacts.clash.title')}</h3><p class="ct-hint">${ctcT('contacts.clash.text')}</p>
    ${d.list.map((x, n) => `<section class="ct-card" data-src="${ctcEsc(x.source)}"><h4>${ctcEsc(x.name)} · ${ctcEsc(CTC_KINDS[x.kind] || x.kind)}</h4>${x.items.map(i => { const name = `ctx_${n}_${i.f}`, row = (v, html, on) => `<label><input type="radio" name="${name}" data-f="${i.f}" value="${v}"${on ? ' checked' : ''}> <span>${html}</span></label>`; return `<fieldset class="ct-clash"><legend class="fz-lbl">${F(i.f)}</legend>${row('book', show(i.f, i.book) + ` <small>${ctcT(x.book ? 'contacts.clash.pinn' : 'contacts.clash.book')}</small>`, true)}${row('account', show(i.f, i.account) + ` <small>${ctcEsc(CTC_KINDS[x.kind] || x.kind)}</small>`)}${x.book ? '' : row('keep', ctcT('contacts.clash.keep'))}</fieldset>`; }).join('')}</section>`).join('')}
    <p id="ctvErr" class="ct-err hidden"></p><div class="ct-foot"><button type="button" class="ct-btn" id="ctxNo">${ctcT('contacts.clash.later')}</button><button type="button" class="ct-btn is-main" id="ctxGo">${ctcT('common.save')}</button></div></div>`, box => {
    box.querySelector('#ctxNo').addEventListener('click', () => fzCloseModal());
    box.querySelector('#ctxGo').addEventListener('click', async e => {
      e.target.disabled = true;
      let bad = null;
      for (const s of box.querySelectorAll('[data-src]')) {
        const take = {};
        s.querySelectorAll('input:checked').forEach(i => { take[i.dataset.f] = i.value; });
        try { const r = await ctcCall('settle', { source: s.dataset.src, take }); s.remove(); if (r.out) ctcPush(r.id); } catch (err) { if (err.code === 'gone') s.remove(); else bad = err; }
      }
      await ctcLoad(true);
      loadBirthdays(true);
      ctcSetupRedraw();
      if (!bad) { fzCloseModal(); return; }
      e.target.disabled = false;
      const el = document.getElementById('ctvErr');
      if (el) { el.textContent = pinnCalServerText(ctcError(bad)); el.classList.remove('hidden'); }
    });
  });
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('contactssync');
