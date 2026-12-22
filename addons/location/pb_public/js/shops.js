/* pinn. add-on "location" – js/shops.js
   Add-on "Location" (since pinn. 1.175.0; until 1.174 part of js/notices.js of the core). Classic script, loaded by pinn.
   (js/extensions.js) after the page has loaded – it shares the global scope with pinn.

   Shops with an address:
   - One or more addresses (branches) per shopping list (Lists → Edit list, block #shoppingListAddrBlock of the core, shown only
     with this add-on: data-addon-only="location"). Stored as "shop" places on the NAS (pinn-location.js, route shop), so they also
     show up under Family → Places. Without a connection the change is queued and sent later.
   - Open "Plan shopping" tasks and the open items per list are reported to the server (/api/pinn/location/plans). If a phone
     stays in the shop for "stay" minutes (default 10), the server ticks off the task – ntApplyAuto (core) notes it for the bell.
   The core asks for all of it through the services "shops.*" (js/location.js): editOpen, editSave, delete, sync, start, flush. */

var LS_SHOP_PLACES = 'pinn.location.shopPlaces';
var LS_SHOP_QUEUE = 'pinn.location.shopQueue';
var LS_SHOP_SENT = 'pinn.location.plansSent';
// What this device remembered with add-on 1.x (own names and German keys): taken over once, this file is loaded first
(function locAdoptStorage() {
  const F = { laden: 'shop', ort: 'place', orte: 'places', filialen: 'branches', adresse: 'address', verweil: 'stay', abhaken: 'tickOff', erinnern: 'remind',
    erledigtPush: 'donePush', ankunft: 'arrive', verlassen: 'leave', geraete: 'devices', empfaenger: 'recipients', zuhause: 'home',
    an: 'on', bis: 'until', seit: 'since', familie: 'family' };
  const conv = (v) => {
    if (Array.isArray(v)) return v.map(conv);
    if (!v || typeof v !== 'object') return v;
    const out = {};
    Object.keys(v).forEach(k => { out[Object.prototype.hasOwnProperty.call(F, k) ? F[k] : k] = conv(v[k]); });
    return out;
  };
  const LIST = { 'pinn.ladenOrte': LS_SHOP_PLACES, 'pinn.ladenQueue': LS_SHOP_QUEUE, 'pinn.ladenHinweisAus': 'pinn.location.shopHintHidden',
    'pinn.heimwegAusgeblendet': 'pinn.location.waysHomeHidden', 'pinn.wobistduErledigt': 'pinn.location.askDone',
    'pinn.meinTeilen': 'pinn.location.myShare', 'pinn.teilenPush': 'pinn.location.sharePush' };
  try {
    Object.keys(LIST).forEach(old => {
      const raw = localStorage.getItem(old);
      if (raw === null) return;
      if (localStorage.getItem(LIST[old]) === null) {
        let val = raw;
        try { const o = JSON.parse(raw); if (o && typeof o === 'object') val = JSON.stringify(conv(o)).replace(/\|ende"/g, '|end"'); } catch (e) { /* plain text */ }
        localStorage.setItem(LIST[old], val);
      }
      localStorage.removeItem(old);
    });
    ['pinn.famOrtung', 'pinn.ortung.status', 'pinn.ladenPlaeneGesendet'].forEach(k => localStorage.removeItem(k)); // fetched again
  } catch (e) { /* no storage */ }
})();
var shopSyncTimer = null;
var shopSyncBusy = false;
var shopFlushBusy = false;
var shopModalState = null;
var shopSearchTimer = null;
var shopSearchSeq = 0;
function shopCacheFromStatus(st) {
  if (!st || !Array.isArray(st.places)) return;
  ntWriteLs(LS_SHOP_PLACES, { places: st.places.filter(o => o && o.shop), at: Date.now() });
}
function shopCachedPlaces() { const c = ntReadLs(LS_SHOP_PLACES); return c && Array.isArray(c.places) ? c.places : []; }
function shopQueueRead() { const q = ntReadLs(LS_SHOP_QUEUE); return q && q.ops && typeof q.ops === 'object' ? q.ops : {}; }
function shopQueueWrite(ops) { ntWriteLs(LS_SHOP_QUEUE, { ops }); }
var SHOP_MAX_BRANCHES = 10;
function shopNewId() { let s = 'f'; const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (let i = 0; i < 11; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
// Queued save as a shop with branches (older format { place } is converted)
function shopQueuedShop(listId, op) {
  if (!op || op.op !== 'save') return null;
  if (op.shop && Array.isArray(op.shop.branches)) return op.shop;
  const o = op.place;
  if (!o) return null;
  const known = shopCachedPlaces().find(x => x.shop === listId);
  return {
    shop: listId, name: o.name || tk('shop.list.shop'),
    branches: [{ id: o.id || (known ? known.id : '') || shopNewId(), lat: o.lat, lon: o.lon, address: o.address || '' }],
    stay: o.stay, tickOff: o.tickOff !== false, donePush: o.donePush !== false, remind: o.remind !== false, arrive: !!o.arrive,
  };
}
// Places (branches) of a shop – queued changes take precedence over the server state
function shopPlacesFor(listId) {
  if (!listId) return [];
  const cached = shopCachedPlaces().filter(o => o.shop === listId);
  const q = shopQueueRead()[listId];
  if (!q) return cached;
  const shop = shopQueuedShop(listId, q);
  if (!shop) return [];
  return shop.branches.map(f => ({
    ...(cached.find(o => o.id === f.id) || {}),
    id: f.id, shop: listId, name: shop.name, lat: f.lat, lon: f.lon, address: f.address || '',
    stay: shop.stay, tickOff: shop.tickOff, donePush: shop.donePush, remind: shop.remind, arrive: shop.arrive,
  }));
}
async function shopRefreshCache() {
  if (isCurrentUserGuest() || !ntFamily()) return false;
  try {
    const res = await apiFetch('/api/pinn/location/status', { cache: 'no-store' });
    if (!res.ok) return false;
    const body = await res.json().catch(() => null);
    if (body && Array.isArray(body.places)) { shopCacheFromStatus(body); return true; }
  } catch (e) { /* offline */ }
  return false;
}
function shopQueueSave(listId, shop) {
  const ops = shopQueueRead();
  ops[listId] = { op: 'save', shop: shop, at: Date.now() };
  shopQueueWrite(ops);
  shopFlush();
}
function shopQueueDelete(listId) {
  if (!listId || isCurrentUserGuest()) return;
  const ops = shopQueueRead();
  const known = shopCachedPlaces().some(o => o.shop === listId);
  if (!known && !ops[listId]) return; // never had an address
  if (!known) delete ops[listId]; else ops[listId] = { op: 'del', at: Date.now() };
  shopQueueWrite(ops);
  shopFlush();
}
async function shopFlush() {
  if (shopFlushBusy || isCurrentUserGuest() || !ntFamily()) return;
  const ids = Object.keys(shopQueueRead());
  if (!ids.length) return;
  shopFlushBusy = true;
  let sent = false;
  try {
    for (const listId of ids) {
      const op = shopQueueRead()[listId];
      if (!op) continue;
      let res;
      const shop = shopQueuedShop(listId, op);
      try {
        res = shop
          ? await apiFetch('/api/pinn/location/shop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(shop) })
          : await apiFetch('/api/pinn/location/place-delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shop: listId }) });
      } catch (e) { break; } // no connection - try again later
      if (res.status === 404) break; // server files not installed yet
      if (!res.ok && res.status !== 400 && res.status !== 403) break; // server not ready right now
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        finShowToast(tk('bell.shopAddrNotSaved', { error: locErrText(b, tk('common.error')) }), true);
      }
      const cur = shopQueueRead();
      if (cur[listId] && cur[listId].at === op.at) { delete cur[listId]; shopQueueWrite(cur); }
      sent = true;
    }
  } finally {
    shopFlushBusy = false;
  }
  if (sent) { await shopRefreshCache(); shopPlansSync(true); }
}
function shopModalOpen(listId) {
  const block = document.getElementById('shoppingListAddrBlock');
  if (!block) return;
  const allowed = !isCurrentUserGuest();
  block.classList.toggle('hidden', !allowed);
  if (!allowed) { shopModalState = null; return; }
  const ps = shopPlacesFor(listId);
  shopModalState = { listId, branches: [], orig: ps, dirty: false, adding: false };
  shopModalFill(ps);
  document.getElementById('shoppingListAddrInput').value = '';
  document.getElementById('shoppingListAddrResults').innerHTML = '';
  shopModalRender();
  // Reload the server state (e.g. changed on another device)
  if (listId) shopRefreshCache().then(ok => {
    if (!ok || !shopModalState || shopModalState.listId !== listId || shopModalState.dirty) return;
    if (document.getElementById('shoppingListModal').classList.contains('hidden')) return;
    const fresh = shopPlacesFor(listId);
    shopModalState.orig = fresh;
    shopModalFill(fresh);
    shopModalRender();
  });
}
function shopModalFill(ps) {
  if (!shopModalState) return;
  const list = (Array.isArray(ps) ? ps : []).filter(x => x && isFinite(Number(x.lat)) && isFinite(Number(x.lon)));
  shopModalState.branches = list.map(x => ({ id: x.id || shopNewId(), address: x.address || '', lat: Number(x.lat), lon: Number(x.lon) }));
  shopModalState.adding = false;
  const p = list[0] || null;
  document.getElementById('shoppingListAddrStay').value = String(p && p.stay ? [5, 10, 15, 20, 30, 45, 60].reduce((a, b) => Math.abs(b - p.stay) < Math.abs(a - p.stay) ? b : a) : 10);
  document.getElementById('shoppingListAddrDone').checked = !p || p.tickOff !== false;
  document.getElementById('shoppingListAddrDonePush').checked = !p || p.donePush !== false;
  document.getElementById('shoppingListAddrRemind').checked = !p || p.remind !== false;
  document.getElementById('shoppingListAddrArrive').checked = !!(p && p.arrive);
}
function shopModalRender() {
  const st = shopModalState;
  if (!st) return;
  const chosen = document.getElementById('shoppingListAddrChosen');
  const n = st.branches.length;
  const has = n > 0;
  const full = n >= SHOP_MAX_BRANCHES;
  chosen.classList.toggle('hidden', !has);
  document.getElementById('shoppingListAddrSearchWrap').classList.toggle('hidden', has && (!st.adding || full));
  document.getElementById('shoppingListAddrAdd').classList.toggle('hidden', !has || st.adding || full);
  document.getElementById('shoppingListAddrOpts').classList.toggle('hidden', !has);
  const input = document.getElementById('shoppingListAddrInput');
  input.placeholder = has ? tk('shop.addr.searchMore') : tk('shop.list.addressPlaceholder');
  chosen.innerHTML = st.branches.map((f, i) => `<div class="ntl-chosen">
      <span class="text-lg leading-none">📍</span>
      <span class="min-w-0 flex-1 text-sm leading-snug">${n > 1 ? `<span class="block text-[10px] uppercase tracking-wide text-ink/40">${escapeHtml(tk('shop.addr.branch', { n: i + 1 }))}</span>` : ''}${escapeHtml(f.address || tk('shop.addr.mapOnly'))}</span>
      <button type="button" class="fz-mini-btn" data-shopact="remove" data-shopidx="${i}" aria-label="${escapeHtml(tk('bell.removeAddress'))}">✕</button>
    </div>`).join('');
}
async function shopSearch(q) {
  const box = document.getElementById('shoppingListAddrResults');
  const seq = ++shopSearchSeq;
  if (String(q || '').trim().length < 3) { box.innerHTML = ''; return; }
  box.innerHTML = '<p class="text-xs text-ink/40 px-1">' + escapeHtml(tk('shop.addr.searching')) + '</p>';
  try {
    const res = await apiFetch('/api/pinn/map/search?q=' + encodeURIComponent(q.trim()));
    const body = await res.json().catch(() => ({}));
    if (seq !== shopSearchSeq) return;
    const list = Array.isArray(body.results) ? body.results : [];
    box.innerHTML = list.length
      ? list.map((t, i) => `<button type="button" class="fz-pick-row text-xs" data-shophit="${i}">📍 <span class="min-w-0 flex-1">${escapeHtml(ntShortAddr(t.name))}</span></button>`).join('')
      : `<p class="text-xs text-ink/40 px-1">${escapeHtml(res.status === 404 ? tk('shop.addr.noHook') : (body.error || tk('shop.addr.nothing')))}</p>`;
    box._hits = list;
  } catch (e) {
    if (seq === shopSearchSeq) box.innerHTML = '<p class="text-xs text-red-600 px-1">' + escapeHtml(tk('shop.addr.offline')) + '</p>';
  }
}
function shopModalSave(listId, name) {
  const st = shopModalState;
  shopModalState = null;
  if (!st || isCurrentUserGuest() || !listId) return;
  const orig = Array.isArray(st.orig) ? st.orig : [];
  if (!st.branches.length) {
    if (orig.length) shopQueueDelete(listId);
    return;
  }
  const shop = {
    shop: listId, name: String(name || tk('shop.list.shop')).slice(0, 40),
    branches: st.branches.slice(0, SHOP_MAX_BRANCHES).map(f => ({ id: f.id, lat: f.lat, lon: f.lon, address: f.address || '' })),
    stay: Number(document.getElementById('shoppingListAddrStay').value) || 10,
    tickOff: document.getElementById('shoppingListAddrDone').checked,
    donePush: document.getElementById('shoppingListAddrDonePush').checked,
    remind: document.getElementById('shoppingListAddrRemind').checked,
    arrive: document.getElementById('shoppingListAddrArrive').checked,
  };
  if (orig.length) {
    const o = orig[0];
    const sameBranches = orig.length === shop.branches.length && shop.branches.every((f, i) => {
      const x = orig[i];
      return x && x.id === f.id && Number(x.lat) === Number(f.lat) && Number(x.lon) === Number(f.lon) && String(x.address || '') === f.address;
    });
    const same = sameBranches && orig.every(x => String(x.name || '') === shop.name)
      && String(o.stay == null ? 10 : o.stay) === String(shop.stay)
      && (o.tickOff !== false) === shop.tickOff && (o.donePush !== false) === shop.donePush
      && (o.remind !== false) === shop.remind && !!o.arrive === shop.arrive;
    if (same) return;
  }
  shopQueueSave(listId, shop);
  const n = shop.branches.length;
  finShowToast(tk('shop.addr.saved', { n }));
}
function shopPlansPayload() {
  const mainShop = shoppingMainShopId();
  return shoppingPlans
    .filter(p => !p.bookedAt)
    .map(p => {
      const t = taskRecords.find(a => a.id === p.id);
      if (!t || t.done) return null;
      const lists = p.listIds
        .map(id => (id === SHOPPING_MEAL_LIST_ID ? mainShop : id))
        .filter(id => id && shoppingLists.some(l => l.id === id))
        .filter((x, i, a) => a.indexOf(x) === i);
      return lists.length ? { task: p.id, title: String(t.title || '').slice(0, 120), lists } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (a.task < b.task ? -1 : 1));
}
// Open items per shopping list with a shop address – for "Going shopping?" on arrival.
// Meal planning counts for the main shop unless it is shown there anyway.
function shopOpenCount(listId) {
  let n = 0;
  try { n = shoppingListSummary(listId).count; } catch (e) { n = 0; }
  try {
    if (listId === shoppingMainShopId() && !listHasRecipeItems(listId)) n += shoppingListSummary(SHOPPING_MEAL_LIST_ID).count;
  } catch (e) { /* ignore */ }
  return n;
}
function shopOpenPayload() {
  const withAddr = new Set(shopCachedPlaces().map(o => o && o.shop).filter(Boolean));
  const out = {};
  shoppingLists.forEach(l => {
    if (!l || !l.id || l.id === SHOPPING_MEAL_LIST_ID || !withAddr.has(l.id)) return;
    const n = shopOpenCount(l.id);
    if (n > 0) out[l.id] = n;
  });
  return out;
}
function shopPlansSync(force) {
  clearTimeout(shopSyncTimer);
  shopSyncTimer = setTimeout(() => shopPlansSyncNow(!!force), force ? 50 : 1200);
}
async function shopPlansSyncNow(force) {
  try { lpRenderBanner(); } catch (e) { /* list changed: update the shopping notice at the top */ }
  if (shopSyncBusy || isCurrentUserGuest() || !ntFamily() || !pb.authStore.isValid) return;
  const plans = shopPlansPayload();
  const open = shopOpenPayload();
  const json = JSON.stringify({ plans, open });
  const last = ntReadLs(LS_SHOP_SENT);
  if (!force) {
    if (last && last.json === json && Date.now() - (last.at || 0) < 30 * 60 * 1000) return;
    if (!last && !plans.length && !Object.keys(open).length) return;
  }
  shopSyncBusy = true;
  try {
    const res = await apiFetch('/api/pinn/location/plans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plans, open }) });
    if (!res.ok) return;
    const body = await res.json().catch(() => ({}));
    ntWriteLs(LS_SHOP_SENT, { json, at: Date.now() });
    if (Array.isArray(body.done)) ntApplyAuto(body.done);
  } catch (e) {
    /* offline - try again next time */
  } finally {
    shopSyncBusy = false;
  }
}

/* ---------- "Edit list" popup: address ---------- */
(function wireShopModal() {
  const input = document.getElementById('shoppingListAddrInput');
  const box = document.getElementById('shoppingListAddrResults');
  if (!input || !box) return;
  input.addEventListener('input', () => {
    clearTimeout(shopSearchTimer);
    shopSearchTimer = setTimeout(() => shopSearch(input.value), 450);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    clearTimeout(shopSearchTimer);
    shopSearch(input.value);
  });
  input.addEventListener('focus', () => {
    // Keyboard: keep the field visible
    setTimeout(() => { try { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }, 300);
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-shophit]');
    if (!b || !shopModalState) return;
    const t = (box._hits || [])[Number(b.dataset.shophit)];
    if (!t) return;
    const lat = Number(t.lat), lon = Number(t.lon);
    const st = shopModalState;
    // Do not add the same branch twice
    if (st.branches.some(f => Math.abs(f.lat - lat) < 0.0002 && Math.abs(f.lon - lon) < 0.0002)) {
      finShowToast(tk('shop.addr.duplicate'), true);
      return;
    }
    if (st.branches.length >= SHOP_MAX_BRANCHES) return;
    st.branches.push({ id: shopNewId(), address: ntShortAddr(t.name), lat, lon });
    st.adding = false;
    st.dirty = true;
    box.innerHTML = '';
    input.value = '';
    input.blur();
    shopModalRender();
  });
  document.getElementById('shoppingListAddrChosen').addEventListener('click', (e) => {
    const b = e.target.closest('[data-shopact="remove"]');
    if (!b || !shopModalState) return;
    const i = Number(b.dataset.shopidx);
    if (!(i >= 0)) return;
    shopModalState.branches.splice(i, 1);
    shopModalState.dirty = true;
    shopModalRender();
  });
  // Another branch: show the search, pre-filled with the list's name
  document.getElementById('shoppingListAddrAdd').addEventListener('click', () => {
    if (!shopModalState) return;
    shopModalState.adding = true;
    shopModalRender();
    box.innerHTML = '';
    input.value = document.getElementById('shoppingListNameInput').value.trim() + ' ';
    input.focus();
  });
  ['shoppingListAddrStay', 'shoppingListAddrDone', 'shoppingListAddrDonePush', 'shoppingListAddrRemind', 'shoppingListAddrArrive'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => { if (shopModalState) shopModalState.dirty = true; });
  });
})();


// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('shops');
