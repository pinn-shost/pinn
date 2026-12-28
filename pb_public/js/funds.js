/* pinn. – js/funds.js
   Part of the pinn. web app (pb_public/index.html). Loaded as a classic <script>, no build step:
   all top-level functions and variables share one global scope with the inline script in
   index.html and the other files in js/. Load order matters – see index.html.
   Loaded first of the files in js/, right before js/pantry.js (js/outlook.js stays last and
   starts the app with bootApp()).

   Contents (moved unchanged from index.html in 1.55.0, only the comments were translated):
   - Cash boxes (Kassen) – separate finance areas: household box, personal box per profile, shared
     boxes (flat share, holiday, couple …) with members and guests without a profile
   - Loading, switching and saving a box (offline queue, conflict protection, rescue of old cached
     finance data), the box switcher in Finanzen and Fahrzeuge, the popups for boxes and settlements
   - Splitting expenses („Wer schuldet wem“), booking a purchase into a box with a private share,
     assigning shopping lists to a box, pocket money on the children's page
   84 functions and 24 variables, 3 statements run while this file loads (the listeners for
   visibilitychange and online, and initFundsUi, which only wires clicks and input events; no timers
   and no calls into other files).
   index.html only calls the functions of this file later (when the user acts or from bootApp),
   never while it is still loading. */

/* ==========================================================
   Cash boxes (Kassen) – separate finance areas (pb_hooks/funds.pb.js + pinn-funds.js)
   ----------------------------------------------------------
   - Household box (default): all profiles of the family or only selected ones (e.g. without teenagers).
   - Personal box per profile („Meine Kasse“): only oneself – optionally shared with selected people.
   - Shared boxes (flat share, holiday, couple …): the person who creates one chooses the members.
   - Every box has its own finance data (budget, categories, recurring bookings, savings,
     pocket money, contracts, vehicles) and its own bookings. Whoever is not a member gets none of it
     from the server – not even receipts.
   - The app always shows ONE box (switcher at the top of Finanzen and Fahrzeuge). The global variable
     `finance` holds its finance data, `expenses` its bookings – everything else calculates as before.
   - „Ausgaben aufteilen“ (splitting expenses): bookings have „Bezahlt von“ (paid by) and „Aufteilen auf“
     (split between; split, member IDs; empty = everyone). From this results „Wer schuldet wem“ (who owes
     whom); a settlement is a booking of the category „ausgleich“ (paidBy = pays, split[0] = receives)
     and never counts as an expense.
   - Shopping lists can be assigned to a box (edit list). When a shopping trip is finished, the amount
     lands there – split in a shared box, a private share in the personal box.
   - Offline-capable like the family data: changes to `finance` are detected when saving (persistState),
     queued locally and sent with conflict protection (merging like mergeFamilyData).
   ========================================================== */
const LS_FUNDS = 'pinn.funds';
const LS_FUNDS_PENDING = 'pinn.funds.pending';
const FIN_SETTLE_CATEGORY = 'settlement';
const FUND_ICONS = ['🏠', '👤', '👥', '🍕', '🏖️', '💑', '🎓', '🚗', '🐾', '🎉', '🛒', '💶', '🏡', '⚽', '🎸', '✈️'];
let funds = [];             // { id, name, icon, color, kind, members, all, owner, split, updated, canManage, guests, data } – see fundModel
// Kind of a fund: 'household' | 'private' | 'shared' | 'family'. Until 2.0.0 the app model called it "art" with the values
// 'haushalt' | 'privat' | 'gemeinsam' | 'familie' – a device cache of that time is still read.
const FUND_FORMER_KINDS = { haushalt: 'household', privat: 'private', gemeinsam: 'shared', familie: 'family' };
// A fund of the server or of the device cache -> the app's model (English since 2.0.0). Add-ons may still read the
// former name "art": a hidden getter (not stored).
function fundModel(k) {
  if (!k || typeof k !== 'object') return k;
  const out = { ...k };
  if (out.kind === undefined && out.art !== undefined) out.kind = out.art;
  delete out.art;
  if (FUND_FORMER_KINDS[out.kind]) out.kind = FUND_FORMER_KINDS[out.kind];
  return PINN_API_KEYS.formerGetters(out);
}
let fundsServer = null;     // null = unknown, true = server with boxes, false = older server without boxes
let activeFundId = '';
let fundWorkingJson = '';
let fundsLoading = null;
let fundsLoadedAt = 0;
let fundsFlushing = false;
let fundsFlushTimer = null;
let fundsRetryTimer = null;
let fundsPendingMemory = null;
let fundsSeq = Date.now();
let fundPendingOpen = '';
let fundsLastError = '';
const fundSplitState = { expense: [], checkout: [] };
const fundSplitFund = { expense: '', checkout: '' };
let checkoutFundId = '';

function fundsUserTag() {
  const u = currentUser();
  return u ? (u.id + '|' + (u.family || '')) : '';
}
function fundsCacheRead() {
  try {
    const c = JSON.parse(localStorage.getItem(LS_FUNDS) || 'null');
    if (c && c.user === fundsUserTag() && Array.isArray(c.list)) return c;
  } catch (e) { /* ignore */ }
  return null;
}
function fundsCacheWrite() {
  try { localStorage.setItem(LS_FUNDS, JSON.stringify({ user: fundsUserTag(), list: funds, active: activeFundId })); } catch (e) { /* full – memory only */ }
}
function fundsPendingRead() {
  let p = fundsPendingMemory;
  try { const raw = localStorage.getItem(LS_FUNDS_PENDING); if (raw) p = JSON.parse(raw); } catch (e) { p = fundsPendingMemory; }
  if (!p || p.user !== fundsUserTag() || !p.items || typeof p.items !== 'object') return {};
  return p.items;
}
function fundsPendingWrite(items) {
  const p = { user: fundsUserTag(), items: items || {} };
  fundsPendingMemory = p;
  try { localStorage.setItem(LS_FUNDS_PENDING, JSON.stringify(p)); } catch (e) { /* memory only */ }
}

function fundById(id) { return id ? (funds.find(k => k.id === id) || null) : null; }
function activeFund() { return fundById(activeFundId); }
function fundHousehold() { return funds.find(k => k.kind === 'household') || null; }
function fundHouseholdId() { const h = fundHousehold(); return h ? h.id : ''; }
function fundOwn() { const u = currentUser(); return u ? (funds.find(k => k.kind === 'private' && k.owner === u.id) || null) : null; }
// Family group („Familie (alle)“): belongs to everyone, takes contracts without a box of their own – in
// expenses and savings it is not a box
function fundIsReal(k) { return !!k && k.kind !== 'family'; }
function fundsReal() { return funds.filter(fundIsReal); }
function fundsRealSorted() { return fundsSorted().filter(fundIsReal); }
function fundFamily() { return funds.find(k => k.kind === 'family') || null; }
function fundDefault() { return fundsRealSorted()[0] || null; }
function fundDefaultId() {
  const s = fundDefault(); if (s) return s.id;
  const f = fundFamily(); if (f) return f.id;
  return funds[0] ? funds[0].id : '';
}
// Finanzen → Ausgaben or Sparen (only real boxes count there)
function finIsFundTab() { return currentView === 'finance' && (finTab === 'expenses' || finTab === 'savings'); }
function fundsActiveMode() { return fundsServer === true && !isCurrentUserGuest(); }
function fundPeople() { return familyProfiles.filter(p => p && p.role !== 'guest' && p.role !== 'main_admin'); }
function fundUserIds(k) {
  if (!k) return [];
  return k.all ? fundPeople().map(p => p.id) : (Array.isArray(k.members) ? k.members : []);
}
// Family members (IDs) of a box – via the link between profile ↔ member
// … plus the guests without a profile (they count like members when splitting)
function fundMemberIds(k) {
  if (!k) return [];
  let out = [];
  fundUserIds(k).forEach(uid => {
    const p = familyProfiles.find(x => x.id === uid);
    if (p && p.member && memberById(p.member) && !out.includes(p.member)) out.push(p.member);
  });
  if (!out.length && k.all) out = members.map(m => m.id);
  fundGuests(k).forEach(g => { if (!out.includes(g.id)) out.push(g.id); });
  return out;
}
/* ---------- Guests without a profile (e.g. friends on holiday) ----------
   Stored on the server in the box (field „gaeste“): { id: 'gast-…', name, color, removed? }. They do not see
   the box, but are available for selection at „Bezahlt von“, „Aufteilen auf“ and „Wer schuldet wem“.
   A guest looks like a family member (name, color) – memberLabel & co. therefore work with it. */
const FUND_GUEST_COLORS = ['#8A8F98', '#C0846A', '#6A8FB0', '#9B7FB8', '#7FA37A', '#C7A55A', '#B87A8F', '#5F9EA0'];
function fundIsGuestId(id) { return /^gast-[a-z0-9]{6,20}$/.test(String(id || '')); }
function fundGuests(k, withRemoved) {
  const list = k && Array.isArray(k.guests) ? k.guests.filter(g => g && fundIsGuestId(g.id)) : [];
  return withRemoved ? list : list.filter(g => !g.removed);
}
function fundGuestById(id) {
  if (!fundIsGuestId(id)) return null;
  for (const k of funds) {
    const g = (Array.isArray(k.guests) ? k.guests : []).find(x => x && x.id === id);
    if (g) return { id: g.id, name: g.name || tk('dashboard.guest'), color: g.color || FUND_GUEST_COLORS[0], guest: true, removed: !!g.removed };
  }
  return null;
}
// Family member or guest of a box
function fundPartById(id) { return (id && memberById(id)) || fundGuestById(id); }
function fundNewGuestId() {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
  return 'gast-' + s;
}
function fundGuestAvatar(g, size = 26) {
  const m = { name: g.name || '?', color: g.color || FUND_GUEST_COLORS[0] };
  return `<span style="width:${size}px;height:${size}px;border-color:${memberBorderColor(m)}" class="inline-block rounded-full overflow-hidden border-2 shrink-0">${memberAvatarInnerHTML(m)}</span>`;
}
// Does a guest appear in bookings of this box (including recurring ones)?
function fundGuestUsed(fundId, gid) {
  if (!fundId || !gid) return false;
  const k = fundById(fundId);
  const h = fundHouseholdId();
  const hit = e => e && (e.paidBy === gid || (Array.isArray(e.split) && e.split.includes(gid)));
  const lists = [finServerList || []];
  if (fundId === activeFundId) lists.push(expenses || []);
  if (lists.some(l => l.some(e => (e.fund || h) === fundId && hit(e)))) return true;
  const d = k ? fundWorkingData(k) : null;
  return !!(d && Array.isArray(d.recurring) && d.recurring.some(hit));
}
function fundIsShared(k) { return !!(k && k.split && fundMemberIds(k).length > 1); }
function fundProfileName(uid) {
  const p = familyProfiles.find(x => x.id === uid);
  if (!p) return 'jemand';
  const m = p.member ? memberById(p.member) : null;
  return m ? memberLabel(m) : (p.username || 'jemand');
}
function fundProfileAvatar(uid, size = 22) {
  const p = familyProfiles.find(x => x.id === uid);
  const m = p && p.member ? memberById(p.member) : null;
  const inner = m ? memberAvatarInnerHTML(m) : `<span class="flex items-center justify-center w-full h-full text-white text-[10px] font-semibold" style="background:#9A9A92">${escapeHtml(((p && p.username) || '?').charAt(0).toUpperCase())}</span>`;
  return `<span style="width:${size}px;height:${size}px;border-color:${m ? memberBorderColor(m) : 'transparent'}" class="inline-block rounded-full overflow-hidden border-2 shrink-0">${inner}</span>`;
}
// Default name of an own fund: "Private" since 2.0.0, "Privat" before
function fundDefaultPrivate(name) { return name === 'Privat' || name === 'Private'; }
function fundDisplayName(k) {
  if (!k) return '';
  if (k.kind === 'family') return tk('fund.familyAll');
  const u = currentUser();
  if (k.kind === 'private') {
    if (u && k.owner === u.id) return k.name && !fundDefaultPrivate(k.name) ? k.name : tk('fund.myFund');
    return k.name && !fundDefaultPrivate(k.name) ? tk('fund.ofPerson', { fund: k.name, name: fundProfileName(k.owner) }) : tk('fund.fundOf', { name: fundProfileName(k.owner) });
  }
  return i18nT(k.name) || tk('shop.complete.fund');   // "Household fund"/"Fund" (before 2.0.0 "Haushaltskasse"/"Kasse") = names the server gives by default
}
function fundDescribe(k) {
  const u = currentUser();
  const n = fundUserIds(k).length;
  let t;
  if (k.kind === 'family') return tk('fund.allProfilesFamilyContracts');
  if (k.kind === 'household') t = k.all ? tk('fund.allProfilesFamily') : tk('fund.peopleN', { n });
  else if (k.kind === 'private') {
    if (u && k.owner === u.id) t = n > 1 ? tk('fund.yoursSharedN', { n: n - 1 }) : tk('fund.onlyYou');
    else t = tk('fund.sharedWithYou');
  } else t = tk('fund.peopleN', { n });
  const gn = fundGuests(k).length;
  if (gn) t += ' ' + tk('fund.plusGuestsN', { n: gn });
  if (k.split && n + gn > 1) t += (' ' + tk('fund.expensesAreSplit'));
  return t;
}
function fundsSorted() {
  const u = currentUser();
  const rank = k => k.kind === 'family' ? 5 : k.kind === 'household' ? 0 : (k.kind === 'private' && u && k.owner === u.id) ? 1 : k.kind === 'shared' ? 2 : 3;
  return funds.slice().sort((a, b) => rank(a) - rank(b) || fundDisplayName(a).localeCompare(fundDisplayName(b), 'de'));
}
function fundWorkingData(k) {
  if (!k) return null;
  const p = fundsPendingRead()[k.id];
  return p && p.local ? p.local : (k.data || {});
}
// Bookings of the box currently shown (old bookings without a box belong to the household box)
function fundsFilterEntries(list) {
  if (fundsServer !== true) return list;
  const h = fundHouseholdId();
  return list.filter(e => (e.fund || h) === activeFundId);
}
// Box that a purchase from this list is booked into
function fundForList(listId) {
  const list = getShoppingList(listId);
  const want = list && list.fund;   // until 2.0.0 "kasse" (moved by js/vocab.js)
  if (want && fundById(want)) return want;
  const s = fundDefault();
  return s ? s.id : activeFundId;
}

/* ---------- Loading, switching, saving ---------- */
function fundsRerender() {
  try {
    renderFundPills();
    if (currentView === 'finance') renderFinance();
    if (typeof paCall === 'function') paCall('vehicles.render'); // add-on "vehicles" (since 1.174.0)
    if (currentView === 'home' && typeof paCall === 'function') paCall('house.render'); // add-on "home" (since 1.179.0)
    if (kidPageMemberId) renderKidPage();
    refreshOverviewTiles();
  } catch (e) { console.warn('Funds: redraw failed', e); }
}
function fundsApplyActive(render) {
  const k = activeFund();
  finance = normalizeFinance(k ? fundWorkingData(k) : null);
  fundWorkingJson = JSON.stringify(finance);
  try { rebuildExpenses(); } catch (e) { /* finance not ready yet */ }
  if (render) fundsRerender(); else { try { renderFundPills(); } catch (e) { /* ignore */ } }
}
// From applyFamilyData: finance data comes from the box – from the family data only without a box server
function fundsOnFamilyData(data) {
  if (isCurrentUserGuest()) { finance = normalizeFinance(data.finance); return; }
  if (fundsServer === true) { if (!finance) fundsApplyActive(false); return; }
  if (fundsServer === null) {
    const c = fundsCacheRead();
    if (c && c.list.length) {
      funds = c.list.map(fundModel);
      activeFundId = c.active || '';
      fundsServer = true;
      if (!fundById(activeFundId)) activeFundId = fundDefaultId();
      fundsApplyActive(false);
      return;
    }
  }
  // Without (known) boxes: like before from the family data – but never replace existing data
  // with an empty state (after the move „finance“ is missing in the family record)
  if (data.finance && typeof data.finance === 'object') finance = normalizeFinance(data.finance);
  else if (!finance) finance = normalizeFinance(null);
}

/* ---------- Rescue: finance data from the old cached state of this device ----------
   Before the move the finance data lived in the family record. If this device still has an older
   cached state of it, it is backed up before the first load and sent to the server once.
   The server only adds to the household box what is missing there (never deletes anything). */
function fundsRescueKey() {
  const fam = (currentUser() && currentUser().family) || '';
  return fam ? 'pinn.funds.rescue.' + fam : '';
}
function fundsFinanceHasContent(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return false;
  return ['vehicles', 'homes', 'contracts', 'recurring', 'depots', 'savingsGoals', 'pocketMoney', 'pocketLedger'].some(k => Array.isArray(f[k]) && f[k].length) || Number(f.budget) > 0;
}
function fundsStashRescue() {
  try {
    const key = fundsRescueKey();
    if (!key || isCurrentUserGuest() || localStorage.getItem(key + '.done') === FUNDS_RESCUE_LEVEL) return;
    const c = readCache();
    const p = readPending();
    const cands = [p && p.local && p.local.finance, c && c.data && c.data.finance].filter(fundsFinanceHasContent);
    if (!cands.length) return;
    const best = cands.map(f => JSON.stringify(f)).sort((a, b) => b.length - a.length)[0];
    const prev = localStorage.getItem(key);
    if (!prev || prev.length < best.length) localStorage.setItem(key, best);
  } catch (e) { /* storage full – then so be it */ }
}
let fundsRescueRunning = false;
const FUNDS_RESCUE_LEVEL = '2';
async function fundsSendRescue() {
  const key = fundsRescueKey();
  if (!key || fundsRescueRunning || !fundHousehold()) return;
  let raw = null;
  try { if (localStorage.getItem(key + '.done') === FUNDS_RESCUE_LEVEL) return; raw = localStorage.getItem(key); } catch (e) { return; }
  if (!raw) return;
  fundsRescueRunning = true;
  try {
    const body = await postJson('/api/pinn/funds/rescue', { data: JSON.parse(raw) });
    if (body.success || body.expired) {
      try { localStorage.setItem(key + '.done', FUNDS_RESCUE_LEVEL); } catch (e) { /* ignore – the cached state is kept */ }
      if (body.added > 0) {
        finShowToast(tk('fund.missingFinanceEntriesVehicles', { v: body.added }));
        fundsLoadedAt = 0;
        fundsLoad(true);
      }
    }
  } catch (e) { /* offline – next time */ }
  finally { fundsRescueRunning = false; }
}
// Detect changes to finance of the box shown and queue them for sending
function fundsCapture() {
  if (!fundsActiveMode() || !finance || !activeFundId) return;
  const k = activeFund();
  if (!k) return;
  let j;
  try { j = JSON.stringify(finance); } catch (e) { return; }
  if (j === fundWorkingJson) return;
  const gone = undoOnCapture('fund', k.id, fundWorkingJson, j);   // undo and trash (js/undo.js, since 2.9.0)
  fundWorkingJson = j;
  const items = fundsPendingRead();
  const p = items[k.id];
  items[k.id] = { seq: ++fundsSeq, base: p ? p.base : (k.data || {}), baseUpdated: p ? p.baseUpdated : (k.updated || ''), local: JSON.parse(j) };
  if (gone.length || (p && p.deleted)) items[k.id].deleted = [...new Set([...((p && p.deleted) || []), ...gone])];
  fundsPendingWrite(items);
  clearTimeout(fundsFlushTimer);
  fundsFlushTimer = setTimeout(fundsFlush, 300);
}
function fundsRetryLater() {
  clearTimeout(fundsRetryTimer);
  fundsRetryTimer = setTimeout(fundsFlush, 20 * 1000);
}
async function fundsFlush() {
  if (fundsFlushing || fundsServer !== true) return;
  fundsFlushing = true;
  try {
    for (let guard = 0; guard < 25; guard++) {
      const items = fundsPendingRead();
      const ids = Object.keys(items);
      if (!ids.length) break;
      const id = ids[0];
      const sent = items[id];
      const k = fundById(id);
      if (!k || !sent || !sent.local) { delete items[id]; fundsPendingWrite(items); continue; }
      let res, body;
      try {
        res = await apiFetch('/api/pinn/funds/save', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, expectedUpdated: sent.baseUpdated || '', data: sent.local, ...(sent.deleted ? { deleted: sent.deleted } : {}) }),
        });
        body = await res.json().catch(() => ({}));
      } catch (e) { fundsRetryLater(); return; }
      const now = fundsPendingRead();
      const cur = now[id];
      if (res.ok && body.success) {
        k.data = sent.local;
        k.updated = body.updated || k.updated;
        if (cur && cur.seq === sent.seq) delete now[id];
        else if (cur) {
          cur.base = sent.local; cur.baseUpdated = k.updated;
          if (cur.deleted && sent.deleted) cur.deleted = cur.deleted.filter(x => !sent.deleted.includes(x));
        }
        fundsPendingWrite(now);
        fundsCacheWrite();
        continue;
      }
      if (res.status === 409 && body.conflict) {
        const remote = body.data || {};
        const latest = cur || sent;
        const merged = mergeFamilyData(latest.base || {}, latest.local, remote);
        k.data = remote;
        k.updated = body.updated || '';
        now[id] = { seq: ++fundsSeq, base: remote, baseUpdated: k.updated, local: merged, ...(latest.deleted ? { deleted: latest.deleted } : {}) };
        fundsPendingWrite(now);
        fundsCacheWrite();
        if (id === activeFundId) {
          finance = normalizeFinance(merged);
          fundWorkingJson = JSON.stringify(finance);
          fundsRerender();
        }
        continue;
      }
      if (body.gone || res.status === 403 || res.status === 404) {
        delete now[id];
        fundsPendingWrite(now);
        fundsLoad(true);
        continue;
      }
      fundsRetryLater();
      return;
    }
  } finally {
    fundsFlushing = false;
  }
}
async function fundsLoad(force) {
  if (isCurrentUserGuest() || !currentUser() || !currentUser().family) return;
  if (fundsLoading) return fundsLoading;
  if (!force && fundsLoadedAt && Date.now() - fundsLoadedAt < 25 * 1000) return;
  fundsLoading = (async () => {
    let res, body;
    try {
      const stand = {};
      funds.forEach(k => { if (k.data && k.updated) stand[k.id] = k.updated; });
      res = await apiFetch('/api/pinn/funds', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ revision: stand }),
      });
      body = await res.json().catch(() => ({}));
    } catch (e) { fundsLastError = navigator.onLine ? tk('calLink.serverUnreachable') : tk('fund.noConnection'); fundsErrorRender(); return; } // offline – carry on with the cached state
    if (res.status === 404 && !Array.isArray(body.funds)) {
      if (fundsServer !== true) fundsServer = false;
      fundsLastError = tk('fund.serverDoesnTKnow');
      fundsErrorRender();
      return;
    }
    if (!res.ok || !Array.isArray(body.funds)) {
      const why = body && (body.error || body.message);
      fundsLastError = why ? tk('fund.serverError', { error: why }) : tk('fund.fundsCouldNotLoaded', { v: res.status });
      console.warn('Funds:', res.status, body);
      fundsErrorRender();
      return;
    }
    fundsLastError = '';
    fundsLoadedAt = Date.now();
    fundsCapture(); // do not overwrite unsaved changes
    const first = fundsServer !== true;
    fundsServer = true;
    const before = activeFund();
    const beforeId = before ? before.id : '';
    const beforeUpdated = before ? before.updated : '';
    const old = new Map(funds.map(k => [k.id, k]));
    funds = body.funds.map(k => {
      const o = old.get(k.id);
      return fundModel({ ...k, data: k.data !== undefined ? k.data : (o && o.data ? o.data : {}) });
    });
    const items = fundsPendingRead();
    Object.keys(items).forEach(id => { if (!fundById(id)) delete items[id]; });
    fundsPendingWrite(items);
    if (!fundById(activeFundId)) activeFundId = fundDefaultId();
    fundsCacheWrite();
    const act = activeFund();
    const changed = first || !act || act.id !== beforeId || act.updated !== beforeUpdated;
    if (changed && !(act && items[act.id])) fundsApplyActive(true);
    else renderFundPills();
    fundHandleUrl();
    fundsFlush();
    setTimeout(fundsSendRescue, 500);
  })();
  try { await fundsLoading; } finally { fundsLoading = null; }
}
function fundsErrorRender() {
  renderFundPills();
  if (currentView === 'finance') { try { renderFinance(); } catch (e) { /* ignore */ } }
}
function fundsSetActive(id) {
  if (!fundById(id)) return;
  fundsCapture();
  activeFundId = id;
  finCategoryFilter = null;
  fundsCacheWrite();
  fundsApplyActive(true);
  fundsFlush();
}
// Push message „… hat dich zur Kasse hinzugefügt“ (added you to the fund): /?fund=<ID> (until 2.0.0 /?kasse=<ID>)
function fundOpenFromUrl() {
  try {
    const params = new URLSearchParams(location.search);
    const id = params.get('fund');
    if (!id) return;
    fundPendingOpen = id;
    PINN_VOCAB.dropParam(params, 'fund');
    const q = params.toString();
    history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
    fundsLoad(true);
  } catch (e) { /* ignore */ }
}
function fundHandleUrl() {
  if (!fundPendingOpen) return;
  const id = fundPendingOpen;
  fundPendingOpen = '';
  if (!fundById(id)) return;
  fundsSetActive(id);
  try { setView('finance'); } catch (e) { /* ignore */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') fundsCapture();
  else if (fundsServer === true) fundsFlush();
});
window.addEventListener('online', () => { if (fundsServer === true) fundsFlush(); });

/* ---------- Switcher at the top (finance; the add-ons vehicles and home show the same switcher) ---------- */
const FUND_PILL_IDS = ['fundPillFin', 'fundPillFz', 'fundPillHs'];
function renderFundPills() {
  FUND_PILL_IDS.forEach(id => {
    const b = document.getElementById(id);
    if (!b) return;
    b.classList.add('fund-sub');
    const k = fundsActiveMode() ? activeFund() : null;
    const show = !isCurrentUserGuest() && !!currentUser();
    b.classList.toggle('hidden', !show);
    if (!show) return;
    const noReal = id === 'fundPillFin' && finIsFundTab() && !fundIsReal(k);
    const kk = noReal ? null : k;
    b.style.setProperty('--k', kk ? (kk.color || '#2F4B41') : '#9A9A92');
    const label = kk ? fundDisplayName(kk) : (fundsLastError ? tk('fund.error.title') : (noReal && fundsActiveMode()) ? tk('fund.empty.title') : tk('fund.funds'));
    b.innerHTML = `<span class="fund-sub-dot"></span><span class="truncate">${escapeHtml(label)}</span><span class="text-ink/35 shrink-0">${escapeHtml(tk('fund.switch'))}</span><svg class="shrink-0" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"></path></svg>`;
    b.title = kk ? tk('fund.switchOrCreate', { info: fundDescribe(kk) }) : tk('fund.funds');
  });
}

/* ---------- Popup: Kassen ---------- */
function openFundsModal() {
  renderFundsModal();
  document.getElementById('fundsModal').classList.remove('hidden');
  fundsLoad(true).then(() => { if (!document.getElementById('fundsModal').classList.contains('hidden')) renderFundsModal(); });
}
function closeFundsModal() { document.getElementById('fundsModal').classList.add('hidden'); }
function renderFundsModal() {
  const wrap = document.getElementById('fundsList');
  wrap.innerHTML = fundsSorted().filter(k => !(k.kind === 'family' && finIsFundTab())).map(k => {
    const ids = fundUserIds(k);
    const avs = ids.slice(0, 5).map(uid => fundProfileAvatar(uid, 22)).join('');
    const more = ids.length > 5 ? `<span class="text-[11px] text-ink/40 ml-1 self-center">+${ids.length - 5}</span>` : '';
    const on = k.id === activeFundId;
    return `
      <div class="fund-row ${on ? 'active' : ''}" style="--k:${escapeHtml(k.color || '#2F4B41')}">
        <button type="button" class="flex items-center gap-3 flex-1 min-w-0 text-left" data-fund-pick="${escapeHtml(k.id)}">
          <span class="fund-dot">${escapeHtml(k.icon || '💶')}</span>
          <span class="flex-1 min-w-0">
            <span class="block text-sm font-medium truncate">${escapeHtml(fundDisplayName(k))}${on ? ' <span class="text-pine">✓</span>' : ''}</span>
            <span class="block text-[11px] text-ink/45 truncate">${escapeHtml(fundDescribe(k))}</span>
            <span class="fund-avs mt-1">${avs}${more}</span>
          </span>
        </button>
        <button type="button" class="shrink-0 w-9 h-9 rounded-lg border border-ink/15 text-ink/50 hover:text-pine hover:border-pine transition grid place-items-center" data-fund-edit="${escapeHtml(k.id)}" aria-label="${escapeHtml(tk('fund.fundSettings'))}" title="${k.canManage ? tk('fund.setUp') : tk('fund.viewMembers')}">⚙︎</button>
      </div>`;
  }).join('') || `<p class="text-sm ${fundsLastError ? 'text-red-500' : 'text-ink/40 italic'}">${escapeHtml(fundsLastError || tk('fund.loading.title'))}</p>`;
  document.getElementById('fundNewBtn').classList.toggle('hidden', !fundsActiveMode());
  wrap.querySelectorAll('[data-fund-pick]').forEach(b => b.addEventListener('click', () => {
    fundsSetActive(b.dataset.fundPick);
    closeFundsModal();
    finShowToast((tk('fund.fund') + ' ') + fundDisplayName(activeFund()));
  }));
  wrap.querySelectorAll('[data-fund-edit]').forEach(b => b.addEventListener('click', () => openFundEdit(b.dataset.fundEdit)));
}

/* ---------- Popup: create / edit a box ---------- */
let fundEditDraft = null;
function openFundEdit(id) {
  const k = id ? fundById(id) : null;
  const me = currentUser() ? currentUser().id : '';
  fundEditDraft = k
    ? { id: k.id, kind: k.kind, name: k.name || '', icon: k.icon || '💶', color: k.color || PALETTE[0], members: new Set(k.all ? fundUserIds(k) : (k.members || [])), all: !!k.all, split: !!k.split, canManage: !!k.canManage, owner: k.owner || '', guests: fundGuests(k, true).map(g => ({ ...g })) }
    : { id: '', kind: 'shared', name: '', icon: '💶', color: PALETTE[fundsReal().length % PALETTE.length] || '#B9842E', members: new Set([me]), all: false, split: false, canManage: true, owner: me, guests: [] };
  document.getElementById('fundEditError').classList.add('hidden');
  renderFundEdit();
  document.getElementById('fundEditModal').classList.remove('hidden');
  if (!k && !isMobile()) setTimeout(() => { const n = document.getElementById('fundEditName'); if (n) n.focus(); }, 60);
}
function closeFundEdit() { document.getElementById('fundEditModal').classList.add('hidden'); fundEditDraft = null; }
function renderFundEdit() {
  const d = fundEditDraft;
  if (!d) return;
  const ro = !d.canManage;
  const me = currentUser() ? currentUser().id : '';
  const nameEl = document.getElementById('fundEditName');
  if (nameEl) d.name = nameEl.value;
  const kindText = d.kind === 'family'
    ? tk('fund.familyGroupAutomaticallyBelongs')
    : d.kind === 'household'
    ? tk('fund.householdFundDefaultPurchases')
    : d.kind === 'private'
      ? tk('fund.yourOwnFundNobody')
      : tk('fund.chooseWhoBelongsFund');
  const people = fundPeople();
  const peopleHtml = people.map(p => {
    const fixed = d.kind !== 'household' && p.id === d.owner;
    const checked = (d.kind === 'household' && d.all) || d.members.has(p.id) || fixed;
    const dis = ro || fixed || (d.kind === 'household' && d.all);
    const sub = p.role === 'admin' ? tk('common.admin') : '';
    return `
      <label class="flex items-center gap-2.5 py-1.5 ${dis ? '' : 'cursor-pointer'} select-none">
        <input type="checkbox" class="fund-person-cb w-4 h-4 shrink-0" value="${escapeHtml(p.id)}" ${checked ? 'checked' : ''} ${dis ? 'disabled' : ''} />
        ${fundProfileAvatar(p.id, 26)}
        <span class="flex-1 min-w-0 text-sm truncate">${escapeHtml(fundProfileName(p.id))}${p.id === me ? ' <span class="text-ink/40">(' + escapeHtml(tk('fund.youLower')) + ')</span>' : ''}</span>
        <span class="text-[10px] text-ink/40">${fixed ? (d.kind === 'private' ? tk('fund.owner') : 'angelegt') : escapeHtml(sub)}</span>
      </label>`;
  }).join('');
  const isOwnPrivate = d.kind === 'private' && d.owner === me;
  const title = !d.id ? tk('fund.newFund') : ro ? (fundDisplayName(fundById(d.id)) || tk('shop.complete.fund')) : tk('fund.fundSettings');
  document.getElementById('fundEditTitle').textContent = title;
  document.getElementById('fundEditBody').innerHTML = `
    <p class="text-xs text-ink/50 mb-4 leading-snug">${escapeHtml(kindText)}</p>
    <label class="block text-xs uppercase tracking-wide text-ink/40 mb-1" for="fundEditName">${escapeHtml(tk('common.name'))}</label>
    <input id="fundEditName" type="text" maxlength="60" autocomplete="off" placeholder="${d.kind === 'private' ? tk('fund.myFund') : tk('fund.eGFlatShare')}" class="w-full rounded-lg border border-ink/15 px-3 py-2 text-base mb-3" value="${escapeHtml(d.kind === 'private' && fundDefaultPrivate(d.name) ? '' : d.name)}" ${ro ? 'disabled' : ''} />
    ${ro ? '' : `
    <span class="block text-xs uppercase tracking-wide text-ink/40 mb-1.5">${escapeHtml(tk('household.icon'))}</span>
    <div class="flex flex-wrap gap-1.5 mb-3">${FUND_ICONS.map(ic => `<button type="button" class="fund-icon-btn ${ic === d.icon ? 'active' : ''}" data-fund-icon="${ic}">${ic}</button>`).join('')}</div>
    <span class="block text-xs uppercase tracking-wide text-ink/40 mb-1.5">${escapeHtml(tk('account.dashBg.color'))}</span>
    <div class="flex flex-wrap gap-2 mb-4">${PALETTE.map(c => `<button type="button" class="fund-color-btn ${c === d.color ? 'active' : ''}" style="background:${c}" data-fund-color="${c}" aria-label="${escapeHtml(tk('account.dashBg.colorLabel', { color: c }))}"></button>`).join('')}</div>`}
    <div class="flex items-center justify-between gap-2 mb-1.5">
      <span class="block text-xs uppercase tracking-wide text-ink/40">${d.kind === 'private' ? (isOwnPrivate ? tk('fund.shareWith') : tk('fund.sharedWith')) : d.id ? tk('fund.members') : tk('fund.whoBelongs')}</span>
      ${(!ro && d.kind !== 'household' && d.kind !== 'family') ? `<span class="flex items-center gap-1.5"><button type="button" class="fund-quick-btn" data-fund-quick="all">${escapeHtml(tk('errorLog.all'))}</button><button type="button" class="fund-quick-btn" data-fund-quick="me">${escapeHtml(tk('fund.onlyMe'))}</button></span>` : ''}
    </div>
    ${d.kind === 'household' ? `
    <label class="flex items-start gap-2.5 mb-2 ${ro ? '' : 'cursor-pointer'} select-none rounded-lg bg-ink/[0.04] px-3 py-2">
      <input id="fundEditAll" type="checkbox" class="w-4 h-4 mt-0.5 shrink-0" ${d.all ? 'checked' : ''} ${ro ? 'disabled' : ''} />
      <span class="min-w-0"><span class="block text-sm font-medium">${escapeHtml(tk('fund.allProfilesFamily'))}</span><span class="block text-[11px] text-ink/45 leading-snug">${escapeHtml(tk('fund.newlyCreatedProfilesAre'))}</span></span>
    </label>` : ''}
    <div class="rounded-xl border border-ink/10 px-3 py-1 mb-4">${peopleHtml || ('<p class="text-sm text-ink/40 italic py-2">' + escapeHtml(tk('fund.noProfilesFound')) + '</p>')}</div>
    ${d.kind === 'family' ? '' : fundEditGuestsHtml(d, ro)}
    <label class="${d.kind === 'family' ? 'hidden ' : ''}flex items-start gap-2.5 mb-2 ${ro ? '' : 'cursor-pointer'} select-none">
      <input id="fundEditSplit" type="checkbox" class="w-4 h-4 mt-0.5 shrink-0" ${d.split ? 'checked' : ''} ${ro ? 'disabled' : ''} />
      <span class="min-w-0"><span class="block text-sm font-medium">${escapeHtml(tk('fund.splitExpensesWhoOwes'))}</span><span class="block text-[11px] text-ink/45 leading-snug">${escapeHtml(tk('fund.splitHint'))}</span></span>
    </label>
    ${d.id && fundById(d.id) && fundById(d.id).backupDay ? `
    <div class="mt-3 rounded-xl border border-ink/10 px-3 py-2.5">
      <span class="block text-sm font-medium">${escapeHtml(tk('fund.backup'))}</span>
      <span class="block text-[11px] text-ink/45 leading-snug mb-2">${escapeHtml(tk('fund.stateBeforeFirstChange', { date: vtFmt(fundById(d.id).backupDay) }))}</span>
      <button type="button" id="fundBackupBtn" class="px-3 py-1.5 rounded-lg border border-ink/15 text-xs text-ink/70 hover:text-pine hover:border-pine transition">${escapeHtml(tk('fund.restoreMissingItems'))}</button>
    </div>` : ''}
    ${ro && d.kind !== 'household' ? `<p class="text-[11px] text-ink/45 mt-2">${escapeHtml(tk('fund.onlyCanChange', { name: fundProfileName(d.owner) }))}</p>` : ''}
    ${ro && d.kind === 'household' ? ('<p class="text-[11px] text-ink/45 mt-2">' + escapeHtml(tk('fund.adminsSetHouseholdFund')) + '</p>') : ''}`;
  const body = document.getElementById('fundEditBody');
  body.querySelectorAll('[data-fund-icon]').forEach(b => b.addEventListener('click', () => { d.icon = b.dataset.fundIcon; renderFundEdit(); }));
  body.querySelectorAll('[data-fund-color]').forEach(b => b.addEventListener('click', () => { d.color = b.dataset.fundColor; renderFundEdit(); }));
  body.querySelectorAll('[data-fund-quick]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.fundQuick === 'all') fundPeople().forEach(p => d.members.add(p.id));
    else d.members = new Set([d.owner || me]);
    renderFundEdit();
  }));
  body.querySelectorAll('.fund-person-cb').forEach(cb => cb.addEventListener('change', () => {
    if (cb.checked) d.members.add(cb.value); else d.members.delete(cb.value);
  }));
  const all = document.getElementById('fundEditAll');
  if (all) all.addEventListener('change', () => { d.all = all.checked; if (!d.all && !d.members.size) fundPeople().forEach(p => d.members.add(p.id)); renderFundEdit(); });
  const sp = document.getElementById('fundEditSplit');
  if (sp) sp.addEventListener('change', () => { d.split = sp.checked; });
  fundEditGuestsBind(d, body);
  const bk = document.getElementById('fundBackupBtn');
  if (bk) bk.addEventListener('click', async () => {
    bk.disabled = true;
    try {
      fundsCapture();
      await fundsFlush();
      const body = await postJson('/api/pinn/funds/backup', { id: d.id });
      if (body.error) throw new Error(body.error);
      fundsLoadedAt = 0;
      await fundsLoad(true);
      finShowToast(body.added > 0 ? tk('fund.entriesRestored', { v: body.added }) : tk('fund.nothingMissingEverythingS'));
    } catch (e) {
      const errEl = document.getElementById('fundEditError');
      errEl.textContent = fundNetError(e);
      errEl.classList.remove('hidden');
    } finally { bk.disabled = false; }
  });
  const k = d.id ? fundById(d.id) : null;
  document.getElementById('fundEditSaveBtn').classList.toggle('hidden', ro);
  document.getElementById('fundEditCancelBtn').textContent = ro ? tk('common.close') : tk('common.cancel');
  document.getElementById('fundEditDeleteBtn').classList.toggle('hidden', !(k && k.kind !== 'family' && d.canManage));
  document.getElementById('fundEditLeaveBtn').classList.toggle('hidden', !(k && k.kind !== 'household' && k.kind !== 'family' && !d.canManage && k.owner !== me));
}
// Section „Gäste ohne Profil“ in the popup „Kasse einstellen“
function fundEditGuestsHtml(d, ro) {
  const list = (d.guests || []).map((g, i) => ({ g, i })).filter(x => !x.g.removed);
  if (ro && !list.length) return '';
  const rows = list.map(({ g, i }) => `
      <div class="flex items-center gap-2.5 py-1.5">
        ${fundGuestAvatar(g, 26)}
        ${ro
          ? `<span class="flex-1 min-w-0 text-sm truncate">${escapeHtml(g.name)}</span>`
          : `<input type="text" maxlength="40" autocomplete="off" class="fund-guest-name flex-1 min-w-0 rounded-lg border border-ink/15 px-2.5 py-1.5 text-base" data-guest-idx="${i}" value="${escapeHtml(g.name)}" />
        <button type="button" class="fund-guest-del shrink-0 w-8 h-8 rounded-lg border border-ink/15 text-ink/50 hover:text-red-500 hover:border-red-300 transition" data-guest-idx="${i}" aria-label="${escapeHtml(tk('fund.removeGuest'))}" title="${escapeHtml(tk('fund.removeGuest'))}">✕</button>`}
        <span class="text-[10px] text-ink/40 shrink-0">${escapeHtml(tk('dashboard.guest'))}</span>
      </div>`).join('');
  return `
    <span class="block text-xs uppercase tracking-wide text-ink/40 mb-1.5">${escapeHtml(tk('fund.guestsWithoutProfile'))}</span>
    <div class="rounded-xl border border-ink/10 px-3 py-1 mb-2">
      ${rows || ('<p class="text-sm text-ink/40 italic py-2">' + escapeHtml(tk('fund.noGuestsYet')) + '</p>')}
      ${ro ? '' : `
      <div class="flex items-center gap-2 py-1.5 ${rows ? 'border-t border-dashed border-ink/10' : ''}">
        <input id="fundGuestNew" type="text" maxlength="40" autocomplete="off" placeholder="${escapeHtml(tk('fund.nameEGTom'))}" class="flex-1 min-w-0 rounded-lg border border-ink/15 px-2.5 py-1.5 text-base" />
        <button type="button" id="fundGuestAddBtn" class="shrink-0 px-3 py-1.5 rounded-lg border border-ink/15 text-sm text-ink/70 hover:text-pine hover:border-pine transition">${escapeHtml(tk('account.profiles.addGuest'))}</button>
      </div>`}
    </div>
    <p class="text-[11px] text-ink/45 mb-4 leading-snug">${escapeHtml(tk('fund.guestsHint'))}${d.split ? '' : escapeHtml(' ' + tk('fund.onlyTakesEffectWith'))}</p>`;
}
function fundEditGuestsBind(d, body) {
  const errEl = document.getElementById('fundEditError');
  const add = () => {
    const inp = document.getElementById('fundGuestNew');
    const name = (inp ? inp.value : '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name) { if (inp) inp.focus(); return; }
    const active = d.guests.filter(g => !g.removed);
    if (active.length >= 30) { errEl.textContent = tk('fund.atMost30Guests'); errEl.classList.remove('hidden'); return; }
    errEl.classList.add('hidden');
    d.guests.push({ id: fundNewGuestId(), name, color: FUND_GUEST_COLORS[d.guests.length % FUND_GUEST_COLORS.length] });
    if (!d.split) d.split = true;
    renderFundEdit();
    const again = document.getElementById('fundGuestNew');
    if (again && !isMobile()) again.focus();
  };
  const addBtn = body.querySelector('#fundGuestAddBtn');
  if (addBtn) addBtn.addEventListener('click', add);
  const newInp = body.querySelector('#fundGuestNew');
  if (newInp) newInp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } });
  body.querySelectorAll('.fund-guest-name').forEach(inp => inp.addEventListener('input', () => {
    const g = d.guests[Number(inp.dataset.guestIdx)];
    if (g) g.name = inp.value;
  }));
  body.querySelectorAll('.fund-guest-del').forEach(b => b.addEventListener('click', () => {
    const idx = Number(b.dataset.guestIdx);
    const g = d.guests[idx];
    if (!g) return;
    const saved = d.id && fundGuests(fundById(d.id), true).some(x => x.id === g.id);
    if (saved && fundGuestUsed(d.id, g.id)
      && !confirm(tk('fund.confirmRemoveGuest', { name: g.name || tk('dashboard.guest') }))) return;
    if (saved) g.removed = true; else d.guests.splice(idx, 1);
    renderFundEdit();
  }));
}
function fundNetError(e) {
  return (e instanceof TypeError || /fetch|network|Load failed/i.test(String(e && e.message))) ? tk('fund.onlyWorksWithConnection') : (e && e.message) || tk('common.actionFailed');
}
async function saveFundEdit() {
  const d = fundEditDraft;
  if (!d || !d.canManage) return;
  const errEl = document.getElementById('fundEditError');
  errEl.classList.add('hidden');
  const name = document.getElementById('fundEditName').value.trim();
  if (!d.id && !name) { errEl.textContent = tk('common.needName'); errEl.classList.remove('hidden'); return; }
  const guests = (d.guests || []).map(g => ({ id: g.id, name: String(g.name || '').replace(/\s+/g, ' ').trim().slice(0, 40), color: g.color || FUND_GUEST_COLORS[0], removed: !!g.removed }));
  if (guests.some(g => !g.removed && !g.name)) { errEl.textContent = tk('fund.pleaseGiveEachGuest'); errEl.classList.remove('hidden'); return; }
  const btn = document.getElementById('fundEditSaveBtn');
  btn.disabled = true;
  try {
    const body = await postJson('/api/pinn/funds/settings', {
      id: d.id, name: name || (d.kind === 'private' ? 'Private' : ''), icon: d.icon, color: d.color,
      members: [...d.members], all: d.all, split: d.split,
      ...(d.kind !== 'family' ? { guests } : {}),
    });
    const nk = fundModel(body.fund);
    const old = fundById(nk.id);
    if (old) Object.assign(old, { ...nk, data: old.data });
    else funds.push(fundModel({ ...nk, data: nk.data || {} }));
    fundsCacheWrite();
    const wasNew = !d.id;
    closeFundEdit();
    if (wasNew) fundsSetActive(nk.id); else fundsRerender();
    if (!document.getElementById('fundsModal').classList.contains('hidden')) renderFundsModal();
    finShowToast(wasNew ? tk('fund.fundCreated', { name: nk.name }) : tk('fund.fundSaved'));
  } catch (e) {
    errEl.textContent = fundNetError(e);
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
  }
}
async function deleteFundFromEdit() {
  const d = fundEditDraft;
  const k = d && fundById(d.id);
  if (!k) return;
  if (!confirm(tk('fund.reallyDeleteFundAll', { name: fundDisplayName(k) }))) return;
  try {
    await postJson('/api/pinn/funds/delete', { id: k.id });
    fundRemoveLocal(k.id);
    closeFundEdit();
    finShowToast(tk('fund.fundDeleted'));
  } catch (e) {
    const errEl = document.getElementById('fundEditError');
    errEl.textContent = fundNetError(e);
    errEl.classList.remove('hidden');
  }
}
async function leaveFundFromEdit() {
  const d = fundEditDraft;
  const k = d && fundById(d.id);
  if (!k) return;
  if (!confirm(tk('fund.leaveFundYouWon', { name: fundDisplayName(k) }))) return;
  try {
    await postJson('/api/pinn/funds/leave', { id: k.id });
    fundRemoveLocal(k.id);
    closeFundEdit();
    finShowToast(tk('fund.fundLeft'));
  } catch (e) {
    const errEl = document.getElementById('fundEditError');
    errEl.textContent = fundNetError(e);
    errEl.classList.remove('hidden');
  }
}
function fundRemoveLocal(id) {
  funds = funds.filter(k => k.id !== id);
  const items = fundsPendingRead();
  delete items[id];
  fundsPendingWrite(items);
  finServerList = finServerList.filter(e => e.fund !== id);
  try { finCacheWrite(); } catch (e) { /* ignore */ }
  if (activeFundId === id) { activeFundId = fundDefaultId(); fundsCacheWrite(); fundsApplyActive(true); }
  else { fundsCacheWrite(); fundsRerender(); }
  if (!document.getElementById('fundsModal').classList.contains('hidden')) renderFundsModal();
}

/* ---------- Splitting: choosing the people ---------- */
function renderFundSplitPicker(key, containerId, k, selected) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  const ids = fundMemberIds(k);
  fundSplitFund[key] = k ? k.id : '';
  const sel = (Array.isArray(selected) && selected.length) ? selected.filter(id => ids.includes(id)) : ids.slice();
  fundSplitState[key] = sel.length ? sel : ids.slice();
  const draw = () => {
    wrap.innerHTML = ids.map(mid => {
      const m = fundPartById(mid);
      if (!m) return '';
      const on = fundSplitState[key].includes(mid);
      return `<button type="button" class="fund-chip ${on ? 'on' : ''}" data-mid="${escapeHtml(mid)}"><span class="w-6 h-6 rounded-full overflow-hidden border-2 shrink-0" style="border-color:${memberBorderColor(m)}">${memberAvatarInnerHTML(m)}</span><span>${escapeHtml(memberLabel(m))}</span></button>`;
    }).join('');
    wrap.querySelectorAll('.fund-chip').forEach(b => b.addEventListener('click', () => {
      const mid = b.dataset.mid;
      const cur = fundSplitState[key];
      if (cur.includes(mid)) { if (cur.length > 1) fundSplitState[key] = cur.filter(x => x !== mid); }
      else fundSplitState[key] = [...cur, mid];
      draw();
      fundSplitHint(key);
    }));
  };
  draw();
  fundSplitHint(key);
}
// Only a partial selection is stored – empty means „all members of the box“
function fundSplitValue(key) {
  const k = fundById(fundSplitFund[key]);
  if (!fundsActiveMode() || !fundIsShared(k)) return [];
  const ids = fundMemberIds(k);
  const sel = fundSplitState[key].filter(id => ids.includes(id));
  return sel.length && sel.length < ids.length ? sel : [];
}
function fundSplitHint(key) {
  const el = document.getElementById(key === 'expense' ? 'expenseSplitHint' : 'checkoutSplitHint');
  if (!el) return;
  const n = fundSplitState[key].length || 1;
  let amount = 0;
  if (key === 'expense') amount = Math.abs(parseEuro(document.getElementById('expenseAmountInput').value) || 0);
  else {
    amount = (parseEuro(document.getElementById('checkoutAmountInput').value) || 0) - (parseEuro(document.getElementById('checkoutPrivateInput').value) || 0);
  }
  el.textContent = amount > 0 ? tk('fund.eachForN', { amount: fmtEur(amount / n), n }) : tk('fund.splitAmongN', { n });
}
function fundSplitSetupExpense(src) {
  const wrap = document.getElementById('expenseSplitWrap');
  const k = activeFund();
  const show = fundsActiveMode() && fundIsShared(k);
  wrap.classList.toggle('hidden', !show);
  if (show) renderFundSplitPicker('expense', 'expenseSplitPicker', k, src && Array.isArray(src.split) ? src.split : []);
  else { fundSplitFund.expense = ''; fundSplitState.expense = []; }
}
function fundSplitLabel(e) {
  if (!fundsActiveMode()) return '';
  const k = activeFund();
  if (!fundIsShared(k)) return '';
  const n = Array.isArray(e.split) && e.split.length ? e.split.length : fundMemberIds(k).length;
  return '÷ ' + n;
}

/* ---------- Booking a purchase into a box (with a private share) ---------- */
function fundBookPurchase(base, fundId, split, priv) {
  if (!fundsActiveMode()) { finQueueSave(base); return { note: '' }; }
  const k = fundById(fundId) || activeFund();
  if (!k) { finQueueSave(base); return { note: '' }; }
  const shared = fundIsShared(k);
  const own = fundOwn();
  const p = (shared && own && own.id !== k.id) ? Math.round((Number(priv) || 0) * 100) / 100 : 0;
  if (p < 0 || p > base.amount) return { error: tk('shop.done.privateTooBig') };
  const where = k.id !== activeFundId ? ` ${tk('fund.booked', { name: fundDisplayName(k) })}` : '';
  if (p > 0) {
    const rest = Math.round((base.amount - p) * 100) / 100;
    if (rest > 0) finQueueSave({ ...base, amount: rest, fund: k.id, split: split || [] });
    finQueueSave({
      ...base, id: newRecordId(), amount: p, fund: own.id, split: [],
      title: tk('fund.privateTitle', { title: base.title || base.store || tk('lists.type.shop') }).slice(0, 200),
    });
    return { note: tk('fund.private', { where, amount: fmtEur(p), name: fundDisplayName(own) }) };
  }
  finQueueSave({ ...base, fund: k.id, split: shared ? (split || []) : [] });
  return { note: where };
}
function fundCheckoutSetup(listId) {
  const wrap = document.getElementById('checkoutFundWrap');
  const sel = document.getElementById('checkoutFundSelect');
  document.getElementById('checkoutPrivateInput').value = '';
  if (!fundsActiveMode() || !fundsReal().length) {
    wrap.classList.add('hidden');
    document.getElementById('checkoutSplitWrap').classList.add('hidden');
    checkoutFundId = '';
    return;
  }
  checkoutFundId = fundForList(listId);
  if (!fundIsReal(fundById(checkoutFundId))) checkoutFundId = fundsRealSorted()[0].id;
  sel.innerHTML = fundsRealSorted().map(k => `<option value="${escapeHtml(k.id)}">${escapeHtml((k.icon || '') + ' ' + fundDisplayName(k))}</option>`).join('');
  sel.value = checkoutFundId;
  wrap.classList.toggle('hidden', fundsReal().length < 2);
  fundCheckoutSplitUi();
}
function fundCheckoutSplitUi() {
  const k = fundById(checkoutFundId);
  // „Bezahlt von“: add the guests of the chosen box (the selection is kept)
  const pb = document.getElementById('checkoutPaidBySelect');
  if (pb) fillFinPaidBySelect('checkoutPaidBySelect', pb.value, fundsActiveMode() ? k : null);
  const shared = fundsActiveMode() && fundIsShared(k);
  document.getElementById('checkoutSplitWrap').classList.toggle('hidden', !shared);
  const own = fundOwn();
  document.getElementById('checkoutPrivateBlock').classList.toggle('hidden', !(shared && own && own.id !== (k && k.id)));
  if (shared) renderFundSplitPicker('checkout', 'checkoutSplitPicker', k, []);
  else { fundSplitFund.checkout = ''; fundSplitState.checkout = []; }
}
// Purchase done (several stores): one row per store with box and, if any, private share
function fundPlanRowHtml(row, keep) {
  if (!fundsActiveMode() || !fundsReal().length) return '';
  const k = fundById(fundForList(row.listId));
  if (!k) return '';
  const shared = fundIsShared(k);
  const own = fundOwn();
  const privOk = shared && own && own.id !== k.id;
  return `
    <div class="flex items-center gap-1.5 text-[11px] text-ink/50 mb-2" style="--k:${escapeHtml(k.color || '#2F4B41')}">
      <span class="fund-dot" style="width:18px;height:18px;font-size:10px">${escapeHtml(k.icon || '💶')}</span>
      <span class="truncate">${escapeHtml(fundDisplayName(k))}${shared ? ' · ' + escapeHtml(tk('fund.splitAmongN', { n: fundMemberIds(k).length })) : ''}</span>
    </div>
    ${privOk ? `
    <div class="flex items-center gap-2 mb-2">
      <label class="text-[11px] uppercase tracking-wide text-ink/40 shrink-0">${escapeHtml(tk('fund.whichPrivate'))}</label>
      <input type="text" inputmode="decimal" autocomplete="off" placeholder="${curZero()}" class="plan-private flex-1 min-w-0 rounded-lg border border-ink/15 px-2.5 py-1.5 text-base text-right" value="${escapeHtml((keep && keep.priv) || '')}" />
      <span class="cur-sym text-ink/40 text-sm">${curSym()}</span>
    </div>` : ''}`;
}

/* ---------- Edit shopping list: box ---------- */
function fundListModalSetup(existing) {
  const block = document.getElementById('shoppingListFundBlock');
  const sel = document.getElementById('shoppingListFundSelect');
  if (!fundsActiveMode() || !fundsReal().length) { block.classList.add('hidden'); return; }
  const h = fundDefault();
  const cur = (existing && existing.fund) || '';
  const opts = [`<option value="">${escapeHtml(h ? (h.icon || '💶') + ' ' + fundDisplayName(h) + ' ' + tk('fund.default') : tk('fund.defaultFund'))}</option>`];
  fundsRealSorted().filter(k => !h || k.id !== h.id).forEach(k => opts.push(`<option value="${escapeHtml(k.id)}">${escapeHtml((k.icon || '') + ' ' + fundDisplayName(k))}</option>`));
  if (cur && !fundById(cur)) opts.push(`<option value="${escapeHtml(cur)}">${escapeHtml(tk('fund.anotherPersonSFund'))}</option>`);
  sel.innerHTML = opts.join('');
  sel.value = cur;
  block.classList.remove('hidden');
}
function fundListModalValue(prev) {
  const block = document.getElementById('shoppingListFundBlock');
  if (!block || block.classList.contains('hidden')) return prev || '';
  return document.getElementById('shoppingListFundSelect').value || '';
}

/* ---------- Who owes whom ---------- */
function fundBalances(k) {
  const ids = fundMemberIds(k);
  const bal = {};
  ids.forEach(id => { bal[id] = 0; });
  const today = finTodayIso();
  const settlements = [];
  const entries = expenses.filter(e => e.date <= today).concat(finRecurringEntries('1970-01-01', today));
  entries.forEach(e => {
    const a = Number(e.amount) || 0;
    if (!a) return;
    if (e.category === FIN_SETTLE_CATEGORY) {
      const to = Array.isArray(e.split) ? e.split[0] : '';
      if (e.paidBy in bal) bal[e.paidBy] += a;
      if (to in bal) bal[to] -= a;
      settlements.push(e);
      return;
    }
    if (!(e.paidBy in bal)) return;
    const parts = (Array.isArray(e.split) && e.split.length ? e.split : ids).filter(id => id in bal);
    if (!parts.length) return;
    bal[e.paidBy] += a;
    parts.forEach(id => { bal[id] -= a / parts.length; });
  });
  Object.keys(bal).forEach(id => { bal[id] = Math.round(bal[id] * 100) / 100; });
  // As few transfers as possible: whoever owes the most pays the one who receives the most
  const cred = ids.filter(id => bal[id] > 0.004).map(id => ({ id, v: bal[id] })).sort((a, b) => b.v - a.v);
  const debt = ids.filter(id => bal[id] < -0.004).map(id => ({ id, v: -bal[id] })).sort((a, b) => b.v - a.v);
  const transfers = [];
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const x = Math.min(debt[i].v, cred[j].v);
    if (x > 0.004) transfers.push({ from: debt[i].id, to: cred[j].id, amount: Math.round(x * 100) / 100 });
    debt[i].v -= x; cred[j].v -= x;
    if (debt[i].v < 0.005) i++;
    if (cred[j].v < 0.005) j++;
  }
  settlements.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { ids, bal, transfers, settlements };
}
function fundMemberChip(mid, size = 24) {
  const m = fundPartById(mid);
  if (!m) return '';
  return `<span class="inline-flex items-center gap-1.5 min-w-0"><span class="rounded-full overflow-hidden border-2 shrink-0" style="width:${size}px;height:${size}px;border-color:${memberBorderColor(m)}">${memberAvatarInnerHTML(m)}</span><span class="truncate">${escapeHtml(memberLabel(m))}</span></span>`;
}
function renderFundSplitCard() {
  const el = document.getElementById('finSplitCard');
  if (!el) return;
  const k = activeFund();
  if (!fundsActiveMode() || !fundIsShared(k)) { el.innerHTML = ''; return; }
  const { ids, bal, transfers, settlements } = fundBalances(k);
  const rows = ids.map(mid => {
    const b = bal[mid] || 0;
    const color = b > 0.004 ? FIN_GREEN : b < -0.004 ? FIN_RED : '';
    return `<div class="flex items-center gap-2 py-1.5 text-sm">${fundMemberChip(mid)}<span class="flex-1"></span><span class="font-semibold"${color ? ` style="color:${color}"` : ''}>${b > 0.004 ? '+ ' : ''}${fmtEur(b)}</span></div>`;
  }).join('');
  const tHtml = transfers.length ? transfers.map((t, i) => `
    <div class="flex items-center gap-2 py-2 border-t border-dashed border-ink/10 text-sm">
      <span class="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">${fundMemberChip(t.from, 20)}<span class="text-ink/40">→</span>${fundMemberChip(t.to, 20)}</span>
      <b class="shrink-0">${fmtEur(t.amount)}</b>
      <button type="button" class="shrink-0 px-2.5 py-1 rounded-lg border border-ink/15 text-xs text-ink/70 hover:text-pine hover:border-pine transition" data-settle="${i}">${escapeHtml(tk('fund.settle'))}</button>
    </div>`).join('') : ('<p class="text-sm text-pine py-2 border-t border-dashed border-ink/10">' + escapeHtml(tk('fund.allSettled')) + '</p>');
  const sHtml = settlements.slice(0, 5).map(s => `
    <button type="button" class="w-full flex items-center gap-2 py-1.5 text-left text-xs text-ink/55 hover:text-ink transition" data-settle-id="${escapeHtml(s.id)}" title="${escapeHtml(tk('fund.tapDelete'))}">
      <span class="shrink-0">${escapeHtml(finDayLabel(s.date))}</span>
      <span class="flex-1 min-w-0 truncate">${escapeHtml(fundPartById(s.paidBy) ? memberLabel(fundPartById(s.paidBy)) : '?')} → ${escapeHtml(fundPartById((s.split || [])[0]) ? memberLabel(fundPartById(s.split[0])) : '?')}${s.pending ? ' ⏳' : ''}</span>
      <span class="shrink-0">${fmtEur(s.amount)}</span>
    </button>`).join('');
  el.innerHTML = `
    <div class="rounded-2xl bg-white border border-ink/10 shadow-sm p-4 sm:p-5">
      <div class="flex items-center justify-between gap-3 mb-1">
        <h3 class="font-head text-base">${escapeHtml(tk('fund.whoOwesWhom'))}</h3>
        <button type="button" id="fundSettleNewBtn" class="px-2.5 py-1 rounded-lg border border-ink/15 text-xs text-ink/60 hover:text-pine hover:border-pine transition">${escapeHtml(tk('fund.settlement'))}</button>
      </div>
      <p class="text-[11px] text-ink/45 mb-2">${escapeHtml(tk('fund.plusGetsMoneyBack'))}</p>
      ${rows}
      <div class="mt-2">${tHtml}</div>
      ${sHtml ? `<div class="mt-3 pt-2 border-t border-ink/10"><span class="block text-[10px] uppercase tracking-wide text-ink/40 mb-1">${escapeHtml(tk('fund.recentSettlements'))}</span>${sHtml}</div>` : ''}
    </div>`;
  el.querySelectorAll('[data-settle]').forEach(b => b.addEventListener('click', () => {
    const t = transfers[Number(b.dataset.settle)];
    if (t) openFundSettle(t);
  }));
  el.querySelector('#fundSettleNewBtn').addEventListener('click', () => openFundSettle(transfers[0] || null));
  el.querySelectorAll('[data-settle-id]').forEach(b => b.addEventListener('click', () => {
    const s = expenses.find(x => x.id === b.dataset.settleId);
    if (!s) return;
    if (!confirm(tk('fund.deleteSettlement', { amount: fmtEur(s.amount) }))) return;
    finQueueDelete(s.id);
    renderFinance();
  }));
}

/* ---------- Popup: enter a settlement ---------- */
function openFundSettle(t) {
  const k = activeFund();
  if (!k) return;
  const ids = fundMemberIds(k);
  const opts = ids.map(id => { const m = fundPartById(id); return m ? `<option value="${escapeHtml(id)}">${escapeHtml(memberLabel(m) + (m.guest ? ' ' + tk('fund.guest') : ''))}</option>` : ''; }).join('');
  const from = document.getElementById('fundSettleFrom');
  const to = document.getElementById('fundSettleTo');
  from.innerHTML = opts; to.innerHTML = opts;
  const me = currentMember() ? currentMember().id : '';
  from.value = t ? t.from : (ids.includes(me) ? me : ids[0] || '');
  to.value = t ? t.to : (ids.find(id => id !== from.value) || '');
  document.getElementById('fundSettleAmount').value = t ? euroInputValue(t.amount) : '';
  document.getElementById('fundSettleDate').value = finTodayIso();
  document.getElementById('fundSettleNote').value = '';
  document.getElementById('fundSettleError').classList.add('hidden');
  document.getElementById('fundSettleModal').classList.remove('hidden');
  finAutoFocusAmount(document.getElementById('fundSettleAmount'));
}
function closeFundSettle() { document.getElementById('fundSettleModal').classList.add('hidden'); }
function saveFundSettle() {
  const err = document.getElementById('fundSettleError');
  const show = (t) => { err.textContent = t; err.classList.remove('hidden'); };
  const from = document.getElementById('fundSettleFrom').value;
  const to = document.getElementById('fundSettleTo').value;
  const amount = parseEuro(document.getElementById('fundSettleAmount').value);
  const date = document.getElementById('fundSettleDate').value || finTodayIso();
  if (!from || !to || from === to) return show(tk('fund.pleaseChooseTwoDifferent'));
  if (!(amount > 0)) return show(tk('fund.pleaseEnterAmount'));
  const fm = fundPartById(from), tm = fundPartById(to);
  finQueueSave({
    id: newRecordId(), amount, date, category: FIN_SETTLE_CATEGORY,
    title: tk('fund.settlement2', { name: fm ? memberLabelRaw(fm) : '', name2: tm ? memberLabelRaw(tm) : '' }).trim(),
    store: '', listId: '', items: [], paidBy: from, split: [to], link: '',
    note: document.getElementById('fundSettleNote').value.trim(),
    fund: activeFundId,
    createdBy: (currentUser() && currentUser().id) || '',
    created: new Date().toISOString(),
  });
  closeFundSettle();
  renderFinance();
  finShowToast(tk('fund.settlementEntered', { amount: fmtEur(amount) }));
}

/* ---------- Pocket money on the children's page: from the box it is stored in ---------- */
function kidAllowanceHtml(m) {
  if (!fundsActiveMode() || !m || !m.kid || !m.kid.showAllowance) return kidAllowanceHtmlInner(m);
  const order = [activeFund(), ...fundsSorted().filter(k => k.id !== activeFundId)].filter(Boolean);
  const saved = finance;
  try {
    for (const k of order) {
      const f = k.id === activeFundId ? saved : normalizeFinance(fundWorkingData(k));
      if (!f.recurring.some(r => r.allowanceFor === m.id) && !f.pocketMoney.some(p => p.id === m.id)) continue;
      finance = f;
      return kidAllowanceHtmlInner(m);
    }
  } finally {
    finance = saved;
  }
  return '';
}

/* ---------- Events ---------- */
(function initFundsUi() {
  FUND_PILL_IDS.forEach(id => { const b = document.getElementById(id); if (b) b.addEventListener('click', openFundsModal); });
  document.getElementById('finSettingsFundsBtn').addEventListener('click', openFundsModal);
  document.getElementById('closeFundsModalBtn').addEventListener('click', closeFundsModal);
  document.getElementById('fundsModal').addEventListener('click', (e) => { if (e.target.id === 'fundsModal') closeFundsModal(); });
  document.getElementById('fundNewBtn').addEventListener('click', () => openFundEdit(''));
  document.getElementById('closeFundEditBtn').addEventListener('click', closeFundEdit);
  document.getElementById('fundEditCancelBtn').addEventListener('click', closeFundEdit);
  document.getElementById('fundEditModal').addEventListener('click', (e) => { if (e.target.id === 'fundEditModal') closeFundEdit(); });
  document.getElementById('fundEditSaveBtn').addEventListener('click', saveFundEdit);
  document.getElementById('fundEditDeleteBtn').addEventListener('click', deleteFundFromEdit);
  document.getElementById('fundEditLeaveBtn').addEventListener('click', leaveFundFromEdit);
  document.getElementById('closeFundSettleBtn').addEventListener('click', closeFundSettle);
  document.getElementById('fundSettleCancelBtn').addEventListener('click', closeFundSettle);
  document.getElementById('fundSettleSaveBtn').addEventListener('click', saveFundSettle);
  document.getElementById('fundSettleModal').addEventListener('click', (e) => { if (e.target.id === 'fundSettleModal') closeFundSettle(); });
  document.getElementById('fundSettleAmount').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveFundSettle(); } });
  document.getElementById('expenseAmountInput').addEventListener('input', () => { if (fundSplitFund.expense) fundSplitHint('expense'); });
  document.getElementById('checkoutAmountInput').addEventListener('input', () => { if (fundSplitFund.checkout) fundSplitHint('checkout'); });
  document.getElementById('checkoutPrivateInput').addEventListener('input', () => { if (fundSplitFund.checkout) fundSplitHint('checkout'); });
  document.getElementById('checkoutFundSelect').addEventListener('change', (e) => {
    checkoutFundId = e.target.value;
    document.getElementById('checkoutPrivateInput').value = '';
    fundCheckoutSplitUi();
    updateCheckoutBudgetHint();
  });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('funds');
