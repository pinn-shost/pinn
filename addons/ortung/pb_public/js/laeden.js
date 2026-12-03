/* pinn. add-on "ortung" – js/laeden.js
   Add-on "Location" (since pinn. 1.175.0; until 1.174 part of js/hinweise.js of the core). Classic script, loaded by pinn.
   (js/erweiterungen.js) after the page has loaded – it shares the global scope with pinn.

   Shops with an address:
   - One or more addresses (branches) per shopping list (Lists → Edit list, block #shoppingListAddrBlock of the core, shown only
     with this add-on: data-addon-only="ortung"). Stored as "shop" places on the NAS (pinn-ortung.js, route /laden), so they also
     show up under Family → Places. Without a connection the change is queued and sent later.
   - Open "Plan shopping" tasks and the open items per list are reported to the server (/api/pinn/ortung/einkaeufe). If a phone
     stays in the shop for "verweil" minutes (default 10), the server ticks off the task – ntApplyAuto (core) notes it for the bell.
   The core asks for all of it through the services "shops.*" (js/ortung.js): editOpen, editSave, delete, sync, start, flush. */

var LS_LADEN_ORTE = 'pinn.ladenOrte';
var LS_LADEN_QUEUE = 'pinn.ladenQueue';
var LS_LADEN_SENT = 'pinn.ladenPlaeneGesendet';
var ladenSyncTimer = null;
var ladenSyncBusy = false;
var ladenFlushBusy = false;
var ladenModalState = null;
var ladenSearchTimer = null;
var ladenSearchSeq = 0;
function ladenCacheFromStatus(st) {
  if (!st || !Array.isArray(st.orte)) return;
  ntWriteLs(LS_LADEN_ORTE, { orte: st.orte.filter(o => o && o.laden), at: Date.now() });
}
function ladenCachedPlaces() { const c = ntReadLs(LS_LADEN_ORTE); return c && Array.isArray(c.orte) ? c.orte : []; }
function ladenQueueRead() { const q = ntReadLs(LS_LADEN_QUEUE); return q && q.ops && typeof q.ops === 'object' ? q.ops : {}; }
function ladenQueueWrite(ops) { ntWriteLs(LS_LADEN_QUEUE, { ops }); }
var LADEN_MAX_FILIALEN = 10;
function ladenNewId() { let s = 'f'; const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (let i = 0; i < 11; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
// Queued save as a shop with branches (older format { ort } is converted)
function ladenQueuedShop(listId, op) {
  if (!op || op.op !== 'save') return null;
  if (op.laden && Array.isArray(op.laden.filialen)) return op.laden;
  const o = op.ort;
  if (!o) return null;
  const known = ladenCachedPlaces().find(x => x.laden === listId);
  return {
    laden: listId, name: o.name || tk('shop.list.shop'),
    filialen: [{ id: o.id || (known ? known.id : '') || ladenNewId(), lat: o.lat, lon: o.lon, adresse: o.adresse || '' }],
    verweil: o.verweil, abhaken: o.abhaken !== false, erledigtPush: o.erledigtPush !== false, erinnern: o.erinnern !== false, ankunft: !!o.ankunft,
  };
}
// Places (branches) of a shop – queued changes take precedence over the server state
function ladenPlacesFor(listId) {
  if (!listId) return [];
  const cached = ladenCachedPlaces().filter(o => o.laden === listId);
  const q = ladenQueueRead()[listId];
  if (!q) return cached;
  const shop = ladenQueuedShop(listId, q);
  if (!shop) return [];
  return shop.filialen.map(f => ({
    ...(cached.find(o => o.id === f.id) || {}),
    id: f.id, laden: listId, name: shop.name, lat: f.lat, lon: f.lon, adresse: f.adresse || '',
    verweil: shop.verweil, abhaken: shop.abhaken, erledigtPush: shop.erledigtPush, erinnern: shop.erinnern, ankunft: shop.ankunft,
  }));
}
async function ladenRefreshCache() {
  if (isCurrentUserGuest() || !ntFamily()) return false;
  try {
    const res = await apiFetch('/api/pinn/ortung/status', { cache: 'no-store' });
    if (!res.ok) return false;
    const body = await res.json().catch(() => null);
    if (body && Array.isArray(body.orte)) { ladenCacheFromStatus(body); return true; }
  } catch (e) { /* offline */ }
  return false;
}
function ladenQueueSave(listId, shop) {
  const ops = ladenQueueRead();
  ops[listId] = { op: 'save', laden: shop, at: Date.now() };
  ladenQueueWrite(ops);
  ladenFlush();
}
function ladenQueueDelete(listId) {
  if (!listId || isCurrentUserGuest()) return;
  const ops = ladenQueueRead();
  const known = ladenCachedPlaces().some(o => o.laden === listId);
  if (!known && !ops[listId]) return; // never had an address
  if (!known) delete ops[listId]; else ops[listId] = { op: 'del', at: Date.now() };
  ladenQueueWrite(ops);
  ladenFlush();
}
async function ladenFlush() {
  if (ladenFlushBusy || isCurrentUserGuest() || !ntFamily()) return;
  const ids = Object.keys(ladenQueueRead());
  if (!ids.length) return;
  ladenFlushBusy = true;
  let sent = false;
  try {
    for (const listId of ids) {
      const op = ladenQueueRead()[listId];
      if (!op) continue;
      let res;
      const shop = ladenQueuedShop(listId, op);
      try {
        res = shop
          ? await apiFetch('/api/pinn/ortung/laden', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(shop) })
          : await apiFetch('/api/pinn/ortung/ort-loeschen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ laden: listId }) });
      } catch (e) { break; } // no connection - try again later
      if (res.status === 404) break; // server files not installed yet
      if (!res.ok && res.status !== 400 && res.status !== 403) break; // server not ready right now
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        finShowToast(tk('bell.shopAddrNotSaved', { error: b.error || tk('common.error') }), true);
      }
      const cur = ladenQueueRead();
      if (cur[listId] && cur[listId].at === op.at) { delete cur[listId]; ladenQueueWrite(cur); }
      sent = true;
    }
  } finally {
    ladenFlushBusy = false;
  }
  if (sent) { await ladenRefreshCache(); ladenPlansSync(true); }
}
function ladenModalOpen(listId) {
  const block = document.getElementById('shoppingListAddrBlock');
  if (!block) return;
  const allowed = !isCurrentUserGuest();
  block.classList.toggle('hidden', !allowed);
  if (!allowed) { ladenModalState = null; return; }
  const ps = ladenPlacesFor(listId);
  ladenModalState = { listId, filialen: [], orig: ps, dirty: false, adding: false };
  ladenModalFill(ps);
  document.getElementById('shoppingListAddrInput').value = '';
  document.getElementById('shoppingListAddrResults').innerHTML = '';
  ladenModalRender();
  // Reload the server state (e.g. changed on another device)
  if (listId) ladenRefreshCache().then(ok => {
    if (!ok || !ladenModalState || ladenModalState.listId !== listId || ladenModalState.dirty) return;
    if (document.getElementById('shoppingListModal').classList.contains('hidden')) return;
    const fresh = ladenPlacesFor(listId);
    ladenModalState.orig = fresh;
    ladenModalFill(fresh);
    ladenModalRender();
  });
}
function ladenModalFill(ps) {
  if (!ladenModalState) return;
  const list = (Array.isArray(ps) ? ps : []).filter(x => x && isFinite(Number(x.lat)) && isFinite(Number(x.lon)));
  ladenModalState.filialen = list.map(x => ({ id: x.id || ladenNewId(), adresse: x.adresse || '', lat: Number(x.lat), lon: Number(x.lon) }));
  ladenModalState.adding = false;
  const p = list[0] || null;
  document.getElementById('shoppingListAddrStay').value = String(p && p.verweil ? [5, 10, 15, 20, 30, 45, 60].reduce((a, b) => Math.abs(b - p.verweil) < Math.abs(a - p.verweil) ? b : a) : 10);
  document.getElementById('shoppingListAddrDone').checked = !p || p.abhaken !== false;
  document.getElementById('shoppingListAddrDonePush').checked = !p || p.erledigtPush !== false;
  document.getElementById('shoppingListAddrRemind').checked = !p || p.erinnern !== false;
  document.getElementById('shoppingListAddrArrive').checked = !!(p && p.ankunft);
}
function ladenModalRender() {
  const st = ladenModalState;
  if (!st) return;
  const chosen = document.getElementById('shoppingListAddrChosen');
  const n = st.filialen.length;
  const has = n > 0;
  const full = n >= LADEN_MAX_FILIALEN;
  chosen.classList.toggle('hidden', !has);
  document.getElementById('shoppingListAddrSearchWrap').classList.toggle('hidden', has && (!st.adding || full));
  document.getElementById('shoppingListAddrAdd').classList.toggle('hidden', !has || st.adding || full);
  document.getElementById('shoppingListAddrOpts').classList.toggle('hidden', !has);
  const input = document.getElementById('shoppingListAddrInput');
  input.placeholder = has ? tk('shop.addr.searchMore') : tk('shop.list.addressPlaceholder');
  chosen.innerHTML = st.filialen.map((f, i) => `<div class="ntl-chosen">
      <span class="text-lg leading-none">📍</span>
      <span class="min-w-0 flex-1 text-sm leading-snug">${n > 1 ? `<span class="block text-[10px] uppercase tracking-wide text-ink/40">${escapeHtml(tk('shop.addr.branch', { n: i + 1 }))}</span>` : ''}${escapeHtml(f.adresse || tk('shop.addr.mapOnly'))}</span>
      <button type="button" class="fz-mini-btn" data-ladenact="remove" data-ladenidx="${i}" aria-label="${escapeHtml(tk('bell.removeAddress'))}">✕</button>
    </div>`).join('');
}
async function ladenSearch(q) {
  const box = document.getElementById('shoppingListAddrResults');
  const seq = ++ladenSearchSeq;
  if (String(q || '').trim().length < 3) { box.innerHTML = ''; return; }
  box.innerHTML = '<p class="text-xs text-ink/40 px-1">' + escapeHtml(tk('shop.addr.searching')) + '</p>';
  try {
    const res = await apiFetch('/api/pinn/ortung/suche?q=' + encodeURIComponent(q.trim()));
    const body = await res.json().catch(() => ({}));
    if (seq !== ladenSearchSeq) return;
    const list = Array.isArray(body.treffer) ? body.treffer : [];
    box.innerHTML = list.length
      ? list.map((t, i) => `<button type="button" class="fz-pick-row text-xs" data-ladenhit="${i}">📍 <span class="min-w-0 flex-1">${escapeHtml(ntShortAddr(t.name))}</span></button>`).join('')
      : `<p class="text-xs text-ink/40 px-1">${escapeHtml(res.status === 404 ? tk('shop.addr.noHook') : (body.error || tk('shop.addr.nothing')))}</p>`;
    box._hits = list;
  } catch (e) {
    if (seq === ladenSearchSeq) box.innerHTML = '<p class="text-xs text-red-600 px-1">' + escapeHtml(tk('shop.addr.offline')) + '</p>';
  }
}
function ladenModalSave(listId, name) {
  const st = ladenModalState;
  ladenModalState = null;
  if (!st || isCurrentUserGuest() || !listId) return;
  const orig = Array.isArray(st.orig) ? st.orig : [];
  if (!st.filialen.length) {
    if (orig.length) ladenQueueDelete(listId);
    return;
  }
  const shop = {
    laden: listId, name: String(name || tk('shop.list.shop')).slice(0, 40),
    filialen: st.filialen.slice(0, LADEN_MAX_FILIALEN).map(f => ({ id: f.id, lat: f.lat, lon: f.lon, adresse: f.adresse || '' })),
    verweil: Number(document.getElementById('shoppingListAddrStay').value) || 10,
    abhaken: document.getElementById('shoppingListAddrDone').checked,
    erledigtPush: document.getElementById('shoppingListAddrDonePush').checked,
    erinnern: document.getElementById('shoppingListAddrRemind').checked,
    ankunft: document.getElementById('shoppingListAddrArrive').checked,
  };
  if (orig.length) {
    const o = orig[0];
    const sameBranches = orig.length === shop.filialen.length && shop.filialen.every((f, i) => {
      const x = orig[i];
      return x && x.id === f.id && Number(x.lat) === Number(f.lat) && Number(x.lon) === Number(f.lon) && String(x.adresse || '') === f.adresse;
    });
    const same = sameBranches && orig.every(x => String(x.name || '') === shop.name)
      && String(o.verweil == null ? 10 : o.verweil) === String(shop.verweil)
      && (o.abhaken !== false) === shop.abhaken && (o.erledigtPush !== false) === shop.erledigtPush
      && (o.erinnern !== false) === shop.erinnern && !!o.ankunft === shop.ankunft;
    if (same) return;
  }
  ladenQueueSave(listId, shop);
  const n = shop.filialen.length;
  finShowToast(tk('shop.addr.saved', { n }));
}
function ladenPlansPayload() {
  const stamm = shoppingStammladenId();
  return shoppingPlans
    .filter(p => !p.bookedAt)
    .map(p => {
      const t = aufgaben.find(a => a.id === p.id);
      if (!t || t.done) return null;
      const listen = p.listIds
        .map(id => (id === SHOPPING_MEAL_LIST_ID ? stamm : id))
        .filter(id => id && shoppingLists.some(l => l.id === id))
        .filter((x, i, a) => a.indexOf(x) === i);
      return listen.length ? { aufgabe: p.id, titel: String(t.title || '').slice(0, 120), listen } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (a.aufgabe < b.aufgabe ? -1 : 1));
}
// Open items per shopping list with a shop address – for "Going shopping?" on arrival.
// Meal planning counts for the main shop unless it is shown there anyway.
function ladenOpenCount(listId) {
  let n = 0;
  try { n = shoppingListSummary(listId).count; } catch (e) { n = 0; }
  try {
    if (listId === shoppingStammladenId() && !listHasRecipeItems(listId)) n += shoppingListSummary(SHOPPING_MEAL_LIST_ID).count;
  } catch (e) { /* ignore */ }
  return n;
}
function ladenOffenPayload() {
  const withAddr = new Set(ladenCachedPlaces().map(o => o && o.laden).filter(Boolean));
  const out = {};
  shoppingLists.forEach(l => {
    if (!l || !l.id || l.id === SHOPPING_MEAL_LIST_ID || !withAddr.has(l.id)) return;
    const n = ladenOpenCount(l.id);
    if (n > 0) out[l.id] = n;
  });
  return out;
}
function ladenPlansSync(force) {
  clearTimeout(ladenSyncTimer);
  ladenSyncTimer = setTimeout(() => ladenPlansSyncNow(!!force), force ? 50 : 1200);
}
async function ladenPlansSyncNow(force) {
  try { lpRenderBanner(); } catch (e) { /* list changed: update the shopping notice at the top */ }
  if (ladenSyncBusy || isCurrentUserGuest() || !ntFamily() || !pb.authStore.isValid) return;
  const plaene = ladenPlansPayload();
  const offen = ladenOffenPayload();
  const json = JSON.stringify({ plaene, offen });
  const last = ntReadLs(LS_LADEN_SENT);
  if (!force) {
    if (last && last.json === json && Date.now() - (last.at || 0) < 30 * 60 * 1000) return;
    if (!last && !plaene.length && !Object.keys(offen).length) return;
  }
  ladenSyncBusy = true;
  try {
    const res = await apiFetch('/api/pinn/ortung/einkaeufe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plaene, offen }) });
    if (!res.ok) return;
    const body = await res.json().catch(() => ({}));
    ntWriteLs(LS_LADEN_SENT, { json, at: Date.now() });
    if (Array.isArray(body.erledigt)) ntApplyAuto(body.erledigt);
  } catch (e) {
    /* offline - try again next time */
  } finally {
    ladenSyncBusy = false;
  }
}

/* ---------- "Edit list" popup: address ---------- */
(function wireLadenModal() {
  const input = document.getElementById('shoppingListAddrInput');
  const box = document.getElementById('shoppingListAddrResults');
  if (!input || !box) return;
  input.addEventListener('input', () => {
    clearTimeout(ladenSearchTimer);
    ladenSearchTimer = setTimeout(() => ladenSearch(input.value), 450);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    clearTimeout(ladenSearchTimer);
    ladenSearch(input.value);
  });
  input.addEventListener('focus', () => {
    // Keyboard: keep the field visible
    setTimeout(() => { try { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }, 300);
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ladenhit]');
    if (!b || !ladenModalState) return;
    const t = (box._hits || [])[Number(b.dataset.ladenhit)];
    if (!t) return;
    const lat = Number(t.lat), lon = Number(t.lon);
    const st = ladenModalState;
    // Do not add the same branch twice
    if (st.filialen.some(f => Math.abs(f.lat - lat) < 0.0002 && Math.abs(f.lon - lon) < 0.0002)) {
      finShowToast(tk('shop.addr.duplicate'), true);
      return;
    }
    if (st.filialen.length >= LADEN_MAX_FILIALEN) return;
    st.filialen.push({ id: ladenNewId(), adresse: ntShortAddr(t.name), lat, lon });
    st.adding = false;
    st.dirty = true;
    box.innerHTML = '';
    input.value = '';
    input.blur();
    ladenModalRender();
  });
  document.getElementById('shoppingListAddrChosen').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ladenact="remove"]');
    if (!b || !ladenModalState) return;
    const i = Number(b.dataset.ladenidx);
    if (!(i >= 0)) return;
    ladenModalState.filialen.splice(i, 1);
    ladenModalState.dirty = true;
    ladenModalRender();
  });
  // Another branch: show the search, pre-filled with the list's name
  document.getElementById('shoppingListAddrAdd').addEventListener('click', () => {
    if (!ladenModalState) return;
    ladenModalState.adding = true;
    ladenModalRender();
    box.innerHTML = '';
    input.value = document.getElementById('shoppingListNameInput').value.trim() + ' ';
    input.focus();
  });
  ['shoppingListAddrStay', 'shoppingListAddrDone', 'shoppingListAddrDonePush', 'shoppingListAddrRemind', 'shoppingListAddrArrive'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => { if (ladenModalState) ladenModalState.dirty = true; });
  });
})();


// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('laeden');
