/* pinn. add-on "Contacts" (js/contacts.js, add-on "contacts" 1.0.0 – pinn. 2.4.0)
   Classic script, loaded by pinn. after the start (js/extensions.js) – after its texts i18n/contacts.<language>.js and after
   js/contactscode.js (QR code), js/contactsform.js (form, doubles), js/contactssetup.js (settings, choosing contacts), js/contactssync.js (writing into accounts) and
   js/contactslinks.js (emergency numbers, suggestions in other forms, places of appointments).
   Shares the global scope with pinn. Everything starts with ctc / CTC_.
   This file: data (server, device cache, offline queue), the page (list on the left, person on the right; one after the other on the
   phone), gift ideas from the lists of pinn., overview tile, search, registration.

   The address book lives on the server (pb_hooks/pinn-contacts.js). The device keeps a copy in IndexedDB "pinn-contacts" (per family and
   profile) and a queue of changes made offline: every change carries the state it started from (base), so the server only takes over
   the difference. Children only look, guests only see the page after an admin has shared it (server and "guests.released"). */

const CTC_ID = 'contacts';
const CTC_COLORS = ['#3B7EA1', '#2A9D8F', '#B86E1B', '#9C4DCC', '#C0567A', '#5E8C31', '#B5543C', '#4A6FA5', '#8A7015', '#546E7A'];
let ctcData = null;         // { released, contacts, doubles, me, settings, mode, book, clashes, outNew }
let ctcFor = '';            // family.profile the data belongs to
let ctcAt = 0;              // last fetch
let ctcSel = '';            // open person
let ctcQuery = '';
let ctcGroup = '';          // group filter ('' = everyone, '*' = favourites)
let ctcQueue = [];          // changes made offline: [{ id, body: { … }, act }]
let ctcBusy = false;
const ctcPhotos = {};       // contact id + tag -> data URL ('' = none)

/* ---------- small helpers ---------- */
function ctcEsc(s) { return escapeHtml(String(s == null ? '' : s)); }
function ctcT(key, vals) { return ctcEsc(tk(key, vals)); }
function ctcMe() { return (ctcData && ctcData.me) || { edit: false, admin: false, guest: true }; }
function ctcList() { return (ctcData && ctcData.contacts) || []; }
function ctcGet(id) { return id ? ctcList().find(c => c.id === id || (c.aliases || []).includes(id)) || null : null; }
function ctcCanEdit() { return !!ctcMe().edit && !childLockActive(); }
function ctcColor(c) { let h = 0; for (const x of String(c.id || c.display)) h = (h * 31 + x.charCodeAt(0)) >>> 0; return CTC_COLORS[h % CTC_COLORS.length]; }
function ctcInitials(c) {
  const n = c.name || {}, w = [n.first, n.last].filter(Boolean);
  const src = w.length ? w : String(c.display || '?').split(/\s+/).slice(0, 2);
  return src.map(x => Array.from(x)[0] || '').join('').toUpperCase().slice(0, 2);
}
// Text of a label: own text or the word of pinn. for its ID
function ctcLabel(list, x) {
  if (x.label === 'custom') return x.text || '';
  const key = 'contacts.label.' + list + '.' + x.label;
  return x.label ? tk(key) : '';
}
function ctcDateText(v) {
  const m = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(v || '');
  if (!m) return '';
  const d = new Date(m[1] === '-' ? 2000 : Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (m[1] !== '-') d.setFullYear(Number(m[1]));
  return d.toLocaleDateString(sysLocale(), m[1] === '-' ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
}
// Next time a day comes round: { days, age }
function ctcNext(v) {
  const m = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(v || '');
  if (!m) return null;
  const t = new Date(); t.setHours(0, 0, 0, 0);
  let n = birthdayInYear(t.getFullYear(), Number(m[2]), Number(m[3]));
  if (n < t) n = birthdayInYear(t.getFullYear() + 1, Number(m[2]), Number(m[3]));
  return { days: Math.round((n - t) / 86400000), age: m[1] === '-' ? 0 : n.getFullYear() - Number(m[1]) };
}
function ctcTel(v) { return 'tel:' + String(v).replace(/[^\d+*#,;]/g, ''); }
function ctcRoute(a) {
  const q = encodeURIComponent([a.street, [a.zip, a.city].filter(Boolean).join(' '), a.country].filter(Boolean).join(', '));
  if (isAppleMobile()) return 'https://maps.apple.com/?daddr=' + q;
  if (isAndroidDevice()) return 'geo:0,0?q=' + q;
  return 'https://www.openstreetmap.org/search?query=' + q;
}
function ctcUrl(v) { return /^https?:\/\//i.test(v) ? v : 'https://' + v; }
function ctcError(err) {
  const key = 'contacts.err.' + ((err && err.code) || '');
  if (window.PINN_I18N && PINN_I18N.has(key)) return tk(key, err.vals || {});
  if (navigator.onLine === false) return tk('contacts.err.offline');
  return (err && err.message) || tk('common.actionFailed');
}

/* ---------- device storage ---------- */
function ctcDb(mode, fn) {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB not available')); return; }
    const req = indexedDB.open('pinn-contacts', 1);
    req.onupgradeneeded = () => { try { req.result.createObjectStore('store'); } catch (e) { /* exists */ } };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction('store', mode), r = fn(tx.objectStore('store'));
        tx.oncomplete = () => { db.close(); resolve(r && r.result); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      } catch (e) { db.close(); reject(e); }
    };
  });
}
function ctcPut(key, val) { return ctcDb('readwrite', s => (val === null ? s.delete(key) : s.put(val, key))).catch(() => { /* no storage: only online then */ }); }
function ctcRead(key) { return ctcDb('readonly', s => s.get(key)).catch(() => null); }
function ctcKey() { const u = currentUser(); return u && u.family && u.id ? u.family + '.' + u.id : ''; }

/* ---------- server ---------- */
async function ctcCall(act, body) {
  const res = await apiFetch('/api/pinn/contacts/do/' + act, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || d.error) { const e = new Error(d.error || d.message || tk('common.actionFailed')); e.code = d.code || ''; e.vals = d.vals; e.status = res.status; throw e; }
  return d;
}
async function ctcLoad(force) {
  const key = ctcKey();
  if (!key) return;
  if (ctcFor !== key) {
    ctcFor = key; ctcData = null; ctcAt = 0; ctcSel = ''; ctcQueue = [];
    Object.keys(ctcPhotos).forEach(k => delete ctcPhotos[k]);
    const [c, q] = [await ctcRead('book.' + key), await ctcRead('queue.' + key)];
    if (ctcFor !== key) return;
    ctcQueue = Array.isArray(q) ? q : [];
    if (c && Array.isArray(c.contacts)) { ctcData = c; ctcOverlay(); ctcChanged(); }
  }
  if (navigator.onLine === false || ctcBusy || (!force && Date.now() - ctcAt < 5 * 60000)) return;
  ctcBusy = true;
  try {
    await ctcFlush();
    const res = await apiFetch('/api/pinn/contacts', { cache: 'no-store' });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d || ctcFor !== key) return;
    ctcAt = Date.now();
    ctcData = d;
    ctcPut('book.' + key, d.released ? d : null);   // not shared (any more): nothing stays on the device
    ctcOverlay();
    ctcChanged();
  } catch (e) { /* offline: the copy of the device stays */ } finally { ctcBusy = false; }
}
let ctcWasReleased = null;
function ctcChanged() {
  const rel = !!(ctcData && ctcData.released);
  if (rel !== ctcWasReleased) { ctcWasReleased = rel; if (isCurrentUserGuest()) { applyRoleRestrictions(); try { nbRefresh(); } catch (e) { /* menu bar not there */ } } }
  if (ctcOpen()) ctcRender();
  ctcSosRefresh();
  try { refreshOverviewTiles(); } catch (e) { /* app not ready */ }
}
function ctcOpen() { return typeof currentView !== 'undefined' && currentView === CTC_ID; }

/* ---------- changes, also offline ---------- */
// The state as the server will show it – only until the next load
function ctcOverlay() {
  if (!ctcData) return;
  ctcQueue.forEach(q => {
    const i = ctcData.contacts.findIndex(c => c.id === q.id);
    if (q.act === 'delete') { if (i >= 0) ctcData.contacts.splice(i, 1); return; }
    const c = Object.assign({ aliases: [], sources: [] }, i >= 0 ? ctcData.contacts[i] : {}, q.body.data, { id: q.id, waiting: true });
    const n = c.name || {};
    c.display = n.full || [n.first, n.middle, n.last].filter(Boolean).join(' ') || c.nick || c.company || c.display || '?';
    if (q.body.photo !== undefined) { c.photo = q.body.photo ? 'local' : ''; ctcPhotos[c.id + 'local'] = q.body.photo; }
    if (i >= 0) ctcData.contacts[i] = c; else ctcData.contacts.push(c);
  });
}
function ctcOffline(e) { return navigator.onLine === false || (e && !e.status && (e.name === 'TypeError' || /fetch|network/i.test(e.message))); }
// act: 'save' | 'delete'. Returns the id of the person
async function ctcChange(act, body) {
  try {
    if (navigator.onLine === false || ctcQueue.length) throw new TypeError('offline');
    const r = await ctcCall(act, body);
    await ctcLoad(true);
    if (r.out) ctcPush(r.id);
    return r.id || body.id;
  } catch (e) {
    if (!ctcOffline(e) && !(e.name === 'TypeError' && e.message === 'offline')) throw e;
  }
  let id = body.id || body.key;
  const old = ctcQueue.find(q => q.id === id && q.act === 'save');
  if (act === 'delete') {
    ctcQueue = ctcQueue.filter(q => q !== old);
    if (!old || old.body.id) ctcQueue.push({ id, act, body });       // a person that never reached the server just disappears
    else if (ctcData) ctcData.contacts = ctcData.contacts.filter(c => c.id !== id);
  } else if (old) Object.assign(old.body, { data: body.data, only: body.only }, body.photo !== undefined ? { photo: body.photo } : {});
  else ctcQueue.push({ id, act, body });
  ctcPut('queue.' + ctcFor, ctcQueue);
  ctcOverlay();
  ctcChanged();
  if (navigator.onLine !== false) ctcLoad(true);
  return id;
}
async function ctcFlush() {
  while (ctcQueue.length) {
    const q = ctcQueue[0];
    try {
      const r = await ctcCall(q.act, q.body);
      if (r.id && ctcSel === q.id) ctcSel = r.id;
      if (r.out) setTimeout(() => ctcPush(r.id), 1500);   // after the queue
    } catch (e) {
      if (ctcOffline(e) || e.status >= 500 || e.status === 401 || e.status === 429) throw e;
      if (!(q.act === 'delete' && e.code === 'gone')) finShowToast(ctcError(e), true);   // refused: not tried again
    }
    ctcQueue.shift();
    await ctcPut('queue.' + ctcFor, ctcQueue.length ? ctcQueue : null);
  }
}

/* ---------- pictures ---------- */
function ctcAvatar(c, cls) {
  const src = c.photo ? ctcPhotos[c.id + c.photo] : '';
  return `<span class="ct-av ${cls || ''}" style="--ct-c:${ctcColor(c)}"${c.photo && src === undefined ? ` data-ct-photo="${ctcEsc(c.id)}"` : ''}>${src ? `<img src="${ctcEsc(src)}" alt="">` : ctcEsc(ctcInitials(c))}</span>`;
}
function ctcShrink(src, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), k = Math.min(size, s), cv = document.createElement('canvas');
      cv.width = cv.height = k;
      cv.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, k, k);
      resolve(cv.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}
// Pictures only come when they are visible – and only once
const ctcSeen = typeof IntersectionObserver === 'function' ? new IntersectionObserver(list => list.forEach(x => { if (x.isIntersecting) { ctcSeen.unobserve(x.target); ctcPhoto(x.target); } })) : null;
function ctcWatchPhotos(root) { root.querySelectorAll('[data-ct-photo]').forEach(el => { if (ctcSeen) ctcSeen.observe(el); else ctcPhoto(el); }); }
async function ctcPhoto(el) {
  const c = ctcGet(el.dataset.ctPhoto);
  if (!c || !c.photo) return;
  const key = c.id + c.photo;
  if (ctcPhotos[key] === undefined) {
    let v = await ctcRead('photo.' + key) || '';
    if (!v && navigator.onLine !== false) {
      try {
        const r = await apiFetch('/api/pinn/contacts/photo/' + encodeURIComponent(c.id));
        v = r.ok ? String((await r.json()).photo || '') : '';
        if (v.length > 60000) {
          v = await ctcShrink(v, 256);
          if (ctcCanEdit()) ctcCall('thumb', { id: c.id, tag: c.photo, photo: v }).catch(() => { /* next time */ });
        }
        if (v) ctcPut('photo.' + key, v);
      } catch (e) { return; }
    }
    ctcPhotos[key] = v;
  }
  if (!/^data:image\//.test(ctcPhotos[key] || '')) return;
  const img = document.createElement('img');
  img.alt = '';
  img.src = ctcPhotos[key];
  document.querySelectorAll('[data-ct-photo="' + c.id + '"]').forEach(x => { x.removeAttribute('data-ct-photo'); x.textContent = ''; x.appendChild(img.cloneNode()); });
}

/* ---------- page ---------- */
function ctcHay(c) {
  return gsNorm([c.display, c.nick, c.company, c.job, c.note, (c.groups || []).join(' '), (c.phones || []).map(x => x.v + ' ' + x.v.replace(/\D/g, '')).join(' '), (c.emails || []).map(x => x.v).join(' '), (c.addresses || []).map(a => a.street + ' ' + a.city).join(' '), (c.relations || []).map(x => x.v).join(' ')].join(' '));
}
function ctcSortKey(c) { const n = c.name || {}; return n.first || n.last ? [n.first, n.last].filter(Boolean).join(' ') : c.display; }
function ctcFiltered() {
  const words = gsWords(ctcQuery);
  return ctcList().filter(c => (!ctcGroup || (ctcGroup === '*' ? c.fav : (c.groups || []).includes(ctcGroup))) && (!words.length || words.every(w => ctcHay(c).includes(w))))
    .sort((a, b) => ctcSortKey(a).localeCompare(ctcSortKey(b), sysLocale()));
}
function ctcRender() {
  const sec = window.pinnAddon.section(CTC_ID);
  if (!sec) return;
  if (!sec.querySelector('.ct-root')) {
    sec.innerHTML = `<div class="ct-root"><div class="ct-side"><div class="ct-top"><h2 class="font-head">${ctcT('contacts.title')}</h2><span class="ct-acts" id="ctActs"></span></div>
      <input type="search" id="ctSearch" class="fz-in" autocomplete="off" placeholder="${ctcT('contacts.search')}" aria-label="${ctcT('contacts.search')}"><div id="ctChips" class="ct-chips"></div><div id="ctNote"></div>
      <div id="ctList" class="ct-list"></div></div><div class="ct-main" id="ctMain"></div></div>`;
    sec.querySelector('#ctSearch').value = ctcQuery;
    sec.querySelector('#ctSearch').addEventListener('input', e => { ctcQuery = e.target.value; ctcRenderList(sec); });
    sec.addEventListener('click', ctcClick);
    sec.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'ctGiftIn') ctcGiftAdd(); });
  }
  sec.querySelector('#ctActs').innerHTML = (!ctcCanEdit() ? '' : `<button type="button" class="ct-round" data-ct="settings" aria-label="${ctcT('contacts.settings')}" title="${ctcT('contacts.settings')}">⚙️</button>`)
    + (ctcCanEdit() ? `<button type="button" class="ct-round is-main" data-ct="new" aria-label="${ctcT('contacts.new')}" title="${ctcT('contacts.new')}">+</button>` : '');
  ctcRenderList(sec);
  ctcRenderDetail(sec);
}
function ctcRenderList(sec) {
  const all = ctcList(), groups = [...new Set(all.flatMap(c => c.groups || []))].sort((a, b) => a.localeCompare(b, sysLocale()));
  if (ctcGroup && ctcGroup !== '*' && !groups.includes(ctcGroup)) ctcGroup = '';
  const favs = all.some(c => c.fav);
  if (ctcGroup === '*' && !favs) ctcGroup = '';
  const chip = (id, text) => `<button type="button" class="ls-pick${ctcGroup === id ? ' active' : ''}" data-ct="group" data-v="${ctcEsc(id)}">${text}</button>`;
  sec.querySelector('#ctChips').innerHTML = groups.length || favs ? chip('', ctcT('contacts.everyone')) + (favs ? chip('*', '★ ' + ctcT('contacts.favourites')) : '') + groups.map(g => chip(g, ctcEsc(g))).join('') : '';
  const dbl = ctcCanEdit() && ctcData && ctcData.doubles ? ctcData.doubles.length : 0;
  const diff = ctcUseDiffs();
  const clash = ctcCanEdit() && ctcData && ctcData.clashes || 0;
  sec.querySelector('#ctNote').innerHTML = (clash ? `<button type="button" class="ct-hintbar" data-ct="clashes">⚖️ ${ctcT('contacts.clash.n', { n: clash })} ›</button>` : '') + (dbl ? `<button type="button" class="ct-hintbar" data-ct="doubles">👥 ${ctcT('contacts.doubles.n', { n: dbl })} ›</button>` : '')
    + (diff.length ? `<button type="button" class="ct-hintbar" data-ct="open" data-v="${ctcEsc(diff[0])}">📞 ${ctcT('contacts.use.n', { n: diff.length })} ›</button>` : '');
  const box = sec.querySelector('#ctList');
  if (!ctcData) { box.innerHTML = `<p class="ct-empty">${ctcT(navigator.onLine === false ? 'contacts.err.offline' : 'contacts.loading')}</p>`; return; }
  if (!all.length) {
    box.innerHTML = `<div class="ct-empty"><p>${ctcT('contacts.empty')}</p>${ctcCanEdit() ? `<button type="button" class="ct-btn is-main" data-ct="settings">${ctcT('contacts.feed.start')}</button><button type="button" class="ct-btn" data-ct="new">${ctcT('contacts.new')}</button>` : ''}</div>`;
    return;
  }
  const list = ctcFiltered();
  let letter = '';
  box.innerHTML = list.map(c => {
    let l = (Array.from(ctcSortKey(c).trim())[0] || '#').normalize('NFD').charAt(0).toUpperCase();
    if (/[\d\W_]/.test(l) && !/[^\x00-\x7f]/.test(l)) l = '#';
    const head = l !== letter ? `<div class="ct-letter">${ctcEsc(l)}</div>` : '';
    letter = l;
    const sub = c.company && c.company !== c.display ? c.company : (c.groups || []).join(', ');
    return head + `<button type="button" class="ct-row${c.id === ctcSel ? ' active' : ''}" data-ct="open" data-v="${ctcEsc(c.id)}">${ctcAvatar(c)}<span class="ct-rowtext"><b>${ctcEsc(c.display)}</b>${sub ? `<small>${ctcEsc(sub)}</small>` : ''}</span>${c.allergies && c.allergies.length ? `<span title="${ctcT('contacts.allergies')}">⚠️</span>` : ''}${c.fav ? '<span class="ct-star">★</span>' : ''}</button>`;
  }).join('') || `<p class="ct-empty">${ctcT('contacts.noHits')}</p>`;
  ctcWatchPhotos(box);
}
function ctcLine(label, main, buttons, attr) {
  return `<div class="ct-line"${attr || ''}><div class="ct-linetext">${label ? `<small>${label}</small>` : ''}<span>${main}</span></div>${buttons || ''}</div>`;
}
function ctcQrBtn(v) { return isMobile() ? '' : `<button type="button" class="ct-round" data-ct="qr" data-v="${ctcEsc(v)}" title="${ctcT('contacts.qr.title')}" aria-label="${ctcT('contacts.qr.title')}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/></svg></button>`; }
function ctcRenderDetail(sec) {
  const box = sec.querySelector('#ctMain'), c = ctcGet(ctcSel);
  if (ctcSel && !c && ctcData) ctcSel = '';
  sec.querySelector('.ct-root').classList.toggle('has-person', !!c);
  if (!c) { box.innerHTML = `<p class="ct-empty ct-pick">${ctcT('contacts.pick')}</p>`; return; }
  const draft = box.querySelector('#ctGiftIn'), typed = draft && box.dataset.id === c.id ? draft.value : '', focus = draft && document.activeElement === draft, top = box.dataset.id === c.id ? box.scrollTop : 0;
  const card = (title, html) => (html ? `<section class="ct-card">${title ? `<h4>${title}</h4>` : ''}${html}</section>` : '');
  const edit = ctcCanEdit(), bd = ctcNext(c.birthday), member = c.member && memberById(c.member);
  const when = (n) => (n.days === 0 ? tk('common.today') + ' 🎉' : n.days === 1 ? tk('overview.tomorrow') : tk('lists.when.inDays', { n: n.days }));
  const rel = (x) => { const o = x.contactId && ctcGet(x.contactId), m = x.memberId && memberById(x.memberId); return o ? `<button type="button" class="ct-link" data-ct="open" data-v="${ctcEsc(o.id)}">${ctcEsc(o.display)}</button>` : ctcEsc(m ? memberLabelRaw(m) : x.v); };
  const job = [c.job, c.department, c.company !== c.display ? c.company : ''].filter(Boolean).join(' · ');
  box.innerHTML = `<div class="ct-head"><button type="button" class="ct-back" data-ct="back" aria-label="${ctcT('contacts.back')}">‹</button>${ctcAvatar(c, 'is-big')}
      <div class="ct-name"><h3>${ctcEsc([c.name && c.name.prefix && !(c.name.full || '').startsWith(c.name.prefix) ? c.name.prefix : '', c.display].filter(Boolean).join(' '))}</h3>${c.nick && c.nick !== c.display ? `<p>„${ctcEsc(c.nick)}“</p>` : ''}${job ? `<p>${ctcEsc(job)}</p>` : ''}${member ? `<p>${ctcT('contacts.isMember', { name: memberLabelRaw(member) })}</p>` : ''}${c.waiting ? `<p>⏳ ${ctcT('contacts.waiting')}</p>` : ''}</div>
      <span class="ct-acts">${edit ? `<button type="button" class="ct-round${c.fav ? ' is-fav' : ''}" data-ct="fav" aria-pressed="${!!c.fav}" aria-label="${ctcT('contacts.favourite')}" title="${ctcT('contacts.favourite')}">${c.fav ? '★' : '☆'}</button><button type="button" class="ct-btn" data-ct="edit">${ctcT('common.edit')}</button>` : ''}</span></div>`
    + (c.allergies && c.allergies.length ? `<div class="ct-allergy">⚠️ <b>${ctcT('contacts.allergies')}:</b> ${ctcEsc(c.allergies.join(', '))}</div>` : '')
    + '<div class="ct-cards">'
    + card('', (c.phones || []).map(x => ctcLine(ctcEsc(ctcLabel('phones', x)), `<a href="${ctcEsc(ctcTel(x.v))}">${ctcEsc(x.v)}</a>${x.pref ? ' <i class="ct-star">★</i>' : ''}`, ctcQrBtn(x.v))).join('')
      + (c.emails || []).map(x => ctcLine(ctcEsc(ctcLabel('emails', x)), `<a href="mailto:${ctcEsc(encodeURIComponent(x.v).replace(/%40/g, '@'))}">${ctcEsc(x.v)}</a>${x.pref ? ' <i class="ct-star">★</i>' : ''}`)).join('')
      + (c.urls || []).map(x => ctcLine(ctcEsc(ctcLabel('urls', x)), `<a href="${ctcEsc(ctcUrl(x.v))}" target="_blank" rel="noopener noreferrer">${ctcEsc(x.v.replace(/^https?:\/\//i, ''))}</a>`)).join(''))
    + card('', (c.addresses || []).map(a => ctcLine(ctcEsc(ctcLabel('addresses', a)), [a.street, a.extra, [a.zip, a.city].filter(Boolean).join(' '), a.region, a.country].filter(Boolean).map(ctcEsc).join('<br>').replace(/\n/g, '<br>'),
      `<a class="ct-btn" href="${ctcEsc(ctcRoute(a))}" target="_blank" rel="noopener noreferrer">${ctcT('contacts.route')}</a>`)).join(''))
    + card('', (c.birthday ? ctcLine(ctcT('contacts.birthday'), '🎂 ' + ctcEsc(ctcDateText(c.birthday)) + `<small class="ct-sub">${ctcEsc(when(bd) + (bd.age > 0 ? ' · ' + tk('famTile.turns', { n: bd.age }) : ''))}</small>`) : '')
      + (c.dates || []).map(x => ctcLine(ctcEsc(ctcLabel('dates', x)), ctcEsc(ctcDateText(x.v)) + `<small class="ct-sub">${ctcEsc(when(ctcNext(x.v)))}</small>`)).join('')
      + (c.relations || []).map(x => ctcLine(ctcEsc(ctcLabel('relations', x)), rel(x))).join('')
      + ((c.groups || []).length ? ctcLine(ctcT('contacts.groups'), ctcEsc(c.groups.join(', '))) : ''))
    + card(ctcT('contacts.note'), c.note ? `<p class="ct-notetext">${ctcEsc(c.note)}</p>` : '')
    + ctcUseHtml(c)
    + ctcGiftHtml(c)
    + ((c.sources || []).length ? card(ctcT('contacts.sources'), c.sources.map(s => ctcLine('', ctcEsc(ctcSourceName(s)) + (s.role === 'main' ? `<small class="ct-sub">${ctcT('contacts.source.main')}</small>` : s.role === 'link' ? `<small class="ct-sub">${ctcT(s.gone ? 'contacts.source.linkGone' : 'contacts.source.link')}</small>` : s.gone ? `<small class="ct-sub">${ctcT('contacts.source.gone')}</small>` : ''),
      edit && !s.role && c.sources.filter(x => !x.role).length > 1 ? `<button type="button" class="ct-btn" data-ct="detach" data-v="${ctcEsc(s.id)}">${ctcT('contacts.source.detach')}</button>` : '')).join('')) : '')
    + `</div><div class="ct-foot">${c.waiting ? '' : `<button type="button" class="ct-btn" data-ct="vcard">${ctcT('contacts.toPhone')}</button>`}${edit ? `<button type="button" class="ct-btn is-danger" data-ct="delete">${ctcT('common.delete')}</button>` : ''}</div>`;
  box.dataset.id = c.id;
  box.scrollTop = top;
  const inp = box.querySelector('#ctGiftIn');
  if (inp && typed) inp.value = typed;
  if (inp && focus) inp.focus();
  ctcWatchPhotos(box);
}
function ctcSourceName(s) { return (s.kind === 'file' ? tk('contacts.kind.file') : { apple: 'iCloud', google: 'Google', caldav: 'CardDAV' }[s.kind] || s.kind) + (s.who ? ' · ' + s.who : ''); }
async function ctcClick(e) {
  const b = e.target.closest('[data-ct]');
  if (!b) return;
  const act = b.dataset.ct, v = b.dataset.v || '', c = ctcGet(ctcSel);
  try {
    if (act === 'open') { ctcSel = v; const m = document.getElementById('ctMain'); if (m) m.scrollTop = 0; ctcRender(); }
    else if (act === 'back') { ctcSel = ''; ctcRender(); }
    else if (act === 'group') { ctcGroup = v; ctcRenderList(window.pinnAddon.section(CTC_ID)); }
    else if (act === 'settings') window.pinnAddon.openSettings('paSet_contacts_main');
    else if (act === 'new') ctcFormOpen(null);
    else if (act === 'edit') ctcFormOpen(c);
    else if (act === 'doubles') ctcDoublesOpen();
    else if (act === 'clashes') await ctcClashOpen();
    else if (act === 'qr') ctcQrOpen(c, v);
    else if (act === 'vcard') await ctcExport([c.id], c.display);
    else if (act === 'fav') await ctcChange('save', { id: c.id, base: c, data: Object.assign({}, c, { fav: !c.fav }) });
    else if (act === 'detach') {
      if (!await ctcAsk(tk('contacts.source.detach'), tk('contacts.source.detachText'), tk('contacts.source.detach'))) return;
      const r = await ctcCall('detach', { source: v });
      await ctcLoad(true);
      ctcSel = r.id;
      ctcRender();
    } else if (act === 'delete') {
      if (!await ctcAsk(tk('contacts.delete.title', { name: c.display }), ctcData.book ? tk('contacts.delete.textBook', { name: ctcBookName(ctcData.book) }) : tk('contacts.delete.text'), tk('common.delete'), true)) return;
      ctcSel = '';
      await ctcChange('delete', { id: c.id });
      loadBirthdays(true);
    } else if (act.indexOf('use-') === 0) ctcUseClick(act, v, c);
    else if (act.indexOf('gift') === 0) ctcGiftClick(act, v, c);
  } catch (err) { finShowToast(ctcError(err), true); }
}
function ctcAsk(title, text, ok, danger) { return window.pinnAddon.api(CTC_ID).ui.confirm({ title, text, ok, danger: !!danger }); }
// Call with the own phone: the code on the screen of the tablet or PC
function ctcQrOpen(c, v) {
  fzOpenModal2(`<h3 class="font-head text-lg mb-1">${ctcEsc(c ? c.display : '')}</h3><p class="ct-hint">${ctcT('contacts.qr.text')}</p><div class="ct-qr">${ctcQrSvg(ctcTel(v))}</div><p class="ct-qrnum">${ctcEsc(v)}</p>`);
}
// vCard to the phone: share sheet if there is one, otherwise a download
async function ctcExport(ids, name) {
  const res = await apiFetch('/api/pinn/contacts/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, names: ctcWords() }) });
  if (!res.ok) { const d = await res.json().catch(() => ({})); const e = new Error(d.error || ''); e.code = d.code; throw e; }
  const file = new File([await res.blob()], String(name || tk('contacts.title')).replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 60) + '.vcf', { type: 'text/vcard' });
  if (isMobile() && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}

/* ---------- gift ideas: the gift lists of pinn. (js/lists.js) ---------- */
// The only place they are stored are the lists. A list or a single gift carries contactId; read only through lsVisible / lsView, so
// private lists, hidden lists and gifts for the person who is looking stay secret here as well.
function ctcGiftsOk(c) {
  return !isCurrentUserGuest() && isViewAllowed('lists') && !(c.member && c.member === lsMyMemberId());
}
function ctcGiftLists(c) {
  const ids = [c.id].concat(c.aliases || []);
  return familyLists.filter(l => l.type === 'gift' && lsVisible(l)).map(lsView).map(l => {
    const whole = ids.includes(l.contactId);
    return { l, whole, items: (l.items || []).filter(i => whole ? !i.contactId || ids.includes(i.contactId) : ids.includes(i.contactId) || (c.member && i.memberId === c.member)) };
  }).filter(x => x.whole || x.items.length);
}
function ctcGiftHtml(c) {
  if (!ctcGiftsOk(c)) return '';
  const lists = ctcGiftLists(c), add = ctcCanEdit() || !childLockActive();
  const rows = lists.map(x => `<button type="button" class="ct-giftlist" data-ct="gift-open" data-v="${ctcEsc(x.l.id)}">${ctcEsc(x.l.icon || '🎁')} ${ctcEsc(x.l.name || '')}${x.l.privateTo ? ' 🔒' : ''} ›</button>`
    + x.items.map(i => { const s = LS_GIFT_STATUS.find(y => y.id === (i.status || 'idea')) || LS_GIFT_STATUS[0]; return `<div class="ct-gift${s.id === 'given' ? ' is-done' : ''}"><button type="button" class="ct-round" data-ct="gift-state" data-v="${ctcEsc(x.l.id + '|' + i.id)}" title="${ctcEsc(s.label)}" aria-label="${ctcEsc(s.label)}">${s.icon}</button><span>${ctcEsc(i.text)}${lsPrice(i.price) !== null ? ` <small>${ctcEsc(lsMoney(lsPrice(i.price)))}</small>` : ''}</span></div>`; }).join('')).join('');
  const free = add && familyLists.some(l => l.type === 'gift' && lsVisible(l) && !l.contactId);
  return `<section class="ct-card"><h4>${ctcT('contacts.gifts')}</h4>${rows}${add ? `<div class="ct-giftadd"><input id="ctGiftIn" class="fz-in" autocomplete="off" maxlength="200" placeholder="${ctcT('contacts.gifts.ph')}"><button type="button" class="ct-round is-main" data-ct="gift-add" aria-label="${ctcT('contacts.gifts.add')}">+</button></div>${free ? `<button type="button" class="ct-link" data-ct="gift-link">${ctcT('contacts.gifts.link')}</button>` : ''}` : ''}</section>`;
}
// Somebody of the family: the gift is hidden from this person by pinn. itself
function ctcGiftFor(c) { return c.member ? { memberId: c.member, contactId: c.id } : { forName: c.display, contactId: c.id }; }
function ctcGiftAdd() {
  const c = ctcGet(ctcSel), inp = document.getElementById('ctGiftIn'), text = inp ? inp.value.trim() : '';
  if (!c || !text) { if (inp) inp.focus(); return; }
  const it = Object.assign({ id: lsId('fi'), text, done: false, status: 'idea', createdAt: Date.now() }, ctcGiftFor(c));
  const own = ctcGiftLists(c).find(x => x.whole);
  if (own) lsUpdateList(own.l.id, l => ({ ...l, items: [...l.items, it] }));
  else familyLists = [...familyLists, Object.assign({ id: lsId('fl'), type: 'gift', name: tk('contacts.gifts.listName', { name: c.display }), icon: '🎁', createdAt: Date.now(), createdBy: lsMyUserId(), privateTo: lsMyUserId(), items: [it], contactId: c.id }, c.member ? { hiddenFrom: [c.member] } : { forName: c.display })];
  inp.value = '';
  lsCommit();
  ctcRenderDetail(window.pinnAddon.section(CTC_ID));
}
function ctcGiftClick(act, v, c) {
  if (act === 'gift-add') ctcGiftAdd();
  else if (act === 'gift-open') { setView('lists'); lsOpenList(v); }
  else if (act === 'gift-state') {
    if (childLockActive()) return;
    const [lid, iid] = v.split('|'), ids = LS_GIFT_STATUS.map(s => s.id);
    lsUpdateItem(lid, iid, i => ({ ...i, status: ids[(ids.indexOf(i.status || 'idea') + 1) % ids.length] }));
    lsCommit();
    ctcRenderDetail(window.pinnAddon.section(CTC_ID));
  } else if (act === 'gift-link') {
    const free = familyLists.filter(l => l.type === 'gift' && lsVisible(l) && !l.contactId);
    fzOpenModal2(`<h3 class="font-head text-lg mb-1">${ctcT('contacts.gifts.link')}</h3><p class="ct-hint">${ctcT('contacts.gifts.linkText', { name: c.display })}</p>${free.map(l => `<button type="button" class="ct-row" data-lid="${ctcEsc(l.id)}"><span class="ct-rowtext"><b>${ctcEsc((l.icon || '🎁') + ' ' + (l.name || ''))}</b></span></button>`).join('')}`, box => {
      box.querySelectorAll('[data-lid]').forEach(b => b.addEventListener('click', () => {
        lsUpdateList(b.dataset.lid, l => Object.assign({}, l, { contactId: c.id }, c.member ? { hiddenFrom: [...new Set((l.hiddenFrom || []).concat(c.member))] } : { forName: l.forName || c.display }));
        fzCloseModal2();
        lsCommit();
        ctcRender();
      }));
    });
  }
}

/* ---------- overview tile ---------- */
function ctcTile(body) {
  const favs = ctcList().filter(c => c.fav).sort((a, b) => ctcSortKey(a).localeCompare(ctcSortKey(b), sysLocale())).slice(0, 12);
  body.innerHTML = `<div class="ct-tile">${favs.map(c => `<button type="button" data-id="${ctcEsc(c.id)}">${ctcAvatar(c, 'is-mid')}<span>${ctcEsc((c.name && c.name.first) || c.display)}</span></button>`).join('')}</div>`;
  body.querySelectorAll('[data-id]').forEach(b => b.addEventListener('click', () => ctcQuick(ctcGet(b.dataset.id))));
  ctcWatchPhotos(body);
}
// Quick window of a favourite: its numbers – to tap on the phone, as a code on the dashboard
function ctcQuick(c) {
  if (!c) return;
  const phones = c.phones || [];
  if (!phones.length) { ctcSel = c.id; setView(CTC_ID); return; }
  const code = (v) => (isMobile() ? '' : `<div class="ct-qr">${ctcQrSvg(ctcTel(v))}</div><p class="ct-hint">${ctcT('contacts.qr.text')}</p>`);
  fzOpenModal2(`<div class="ct-head">${ctcAvatar(c, 'is-mid')}<div class="ct-name"><h3>${ctcEsc(c.display)}</h3></div></div>${c.allergies && c.allergies.length ? `<div class="ct-allergy">⚠️ ${ctcEsc(c.allergies.join(', '))}</div>` : ''}
    ${phones.map(x => ctcLine(ctcEsc(ctcLabel('phones', x)), `<a href="${ctcEsc(ctcTel(x.v))}">${ctcEsc(x.v)}</a>`, ctcQrBtn(x.v))).join('')}<div data-code>${code(phones[0].v)}</div>
    <button type="button" class="ct-btn" data-all>${ctcT('contacts.showAll')}</button>`, box => {
    ctcWatchPhotos(box);
    box.querySelectorAll('[data-ct="qr"]').forEach(b => b.addEventListener('click', () => { box.querySelector('[data-code]').innerHTML = code(b.dataset.v); }));
    box.querySelector('[data-all]').addEventListener('click', () => { fzCloseModal2(); ctcSel = c.id; setView(CTC_ID); });
  });
}

/* ---------- registration (add-on interface of pinn.) ---------- */
(function ctcRegister() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  window.pinnAddon.register({
    id: CTC_ID,
    view: { label: () => tk('contacts.title'), show: () => { ctcRender(); ctcLoad(false); } },
    ready: () => ctcLoad(true),
    // the gift lists may have changed; the form and the fields being typed in are not touched
    sync: () => { if (ctcKey() !== ctcFor) ctcLoad(true); else if (ctcOpen()) { ctcRenderList(window.pinnAddon.section(CTC_ID)); ctcRenderDetail(window.pinnAddon.section(CTC_ID)); } },
    tiles: [{ id: 'favourites', icon: '📇', big: false, label: () => tk('contacts.title'), hint: () => tk('contacts.tile.hint'), available: () => ctcList().some(c => c.fav), render: ctcTile }],
    settings: [{ id: 'main', icon: '📇', title: () => tk('contacts.title'), subtitle: () => tk('contacts.set.subtitle'), group: 'family', keywords: ['iCloud', 'Google', 'CardDAV', 'vCard', 'vcf'], render: (box) => ctcSetup(box) }],
    search: (words) => ctcList().filter(c => { const h = ctcHay(c); return words.every(w => h.includes(w)); }).slice(0, 8)
      .map(c => ({ icon: '📇', title: c.display, sub: (c.phones[0] && c.phones[0].v) || c.company || tk('contacts.title'), hay: ctcHay(c), run: () => { ctcSel = c.id; ctcQuery = ''; ctcGroup = ''; setView(CTC_ID); } })),
    link: (p) => { const id = p.get('contact'); if (!id) return false; if (!isViewAllowed(CTC_ID)) return true; ctcSel = id === '1' ? '' : id; setView(CTC_ID); return true; },
    help: { icon: '📇', title: () => tk('contacts.title'), quick: () => tk('contacts.help.quick'), detail: () => tk('contacts.help.detail') },
    exportLabels: { contacts: () => tk('contacts.title'), contact_sources: () => tk('contacts.sources'), contact_feeds: () => tk('contacts.feed.title'), contact_settings: () => tk('contacts.settings') },
    provides: {
      'guests.released': () => !!(ctcData && ctcData.released),
      'contacts.name': (id) => { const c = ctcGet(id); return c ? c.display : ''; },
      'contacts.googleReturn': ctcGoogleReturn,
      'sos.below': ctcSosHtml,
      'sos.belowWire': ctcSosWire,
      'event.links': ctcEventLinks,
      'back.depth': () => (ctcOpen() && ctcSel && window.pinnAddon.section(CTC_ID).offsetWidth < 760 ? 1 : 0),
      'back.step': () => { ctcSel = ''; ctcRender(); },
    },
  });
})();
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctcFor) ctcLoad(false); });
window.addEventListener('online', () => { if (ctcFor) ctcLoad(true); });

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('contacts');
