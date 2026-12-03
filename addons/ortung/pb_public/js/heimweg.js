/* pinn. add-on "ortung" – js/heimweg.js
   Add-on "Location" (since pinn. 1.175.0; until 1.174 part of js/hinweise.js of the core). Classic script, loaded by pinn.
   (js/erweiterungen.js) after the page has loaded – it shares the global scope with pinn.

   Contents:
   - Shopping notice – "Going shopping?" banner when arriving at a shop (lp…)
   - Way home – "I'm on my way home" banner, popup, map and SOS countdown (hw…), "almost home" notice (hwSoon…)
   - Way home in the bell (ntHw…; the bell of the core asks for it: "location.bellHtml", "location.bellActive")
   The notices at the top (#hwBanner, #lpBanner) and the popup (#hwOverlay) are added here (hwEnsureDom); their stacking below the
   header (hwLayout, hwBannerOffset), the SOS helpers (hwSosVibrate, hwSosBrowserPos) and the SOS itself stay in the core.
   The data comes with the SOS query of the core (sosCheck in js/familie.js → services "sos.data", "sos.applied", "sos.poll" in js/ortung.js). */

/* ---------- Elements at the top (were part of src/teile/popups/hinweise.html until 1.174) ---------- */
function hwEnsureDom() {
  if (document.getElementById('hwBanner')) return;
  const anchor = document.getElementById('sosBanner');
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div id="hwOverlay" class="hidden" role="dialog" aria-modal="true" aria-label="${escapeHtml(tk('famTile.wayHome'))}"><div id="hwCard" class="sos-card"></div></div>
    <div id="hwBanner" class="hidden" role="status"></div>
    <div id="lpBanner" class="hidden" role="status" data-no-i18n></div>`;
  const parent = anchor && anchor.parentNode ? anchor.parentNode : document.body;
  const ref = anchor ? anchor.nextSibling : null;
  Array.from(wrap.children).forEach(el => parent.insertBefore(el, ref));
}
hwEnsureDom();

/* ==========================================================
   Shopping notice – "Going shopping?"
   ----------------------------------------------------------
   - The shops come with the SOS query of the core (/api/pinn/ortung/sos → laeden, added by sosExtras of pinn-ortung.js): all shops (shopping lists with an
     address and the "Remind me on arrival" switch on) within whose radius the user's OWN phone is right now.
     Only while you are there – not if you were there earlier in the day.
   - A shop is only shown if there is something on its list – whether or not a shopping trip is planned.
   - One shop: a tile across the full width. Two shops: the banner splits, one tile per shop with a link
     to its list. Three or more: one tile with a link to the "Lists" page.
   - × hides the notice for this visit (key: shop + arrival time). It is hidden on the "Lists" page.
     The push message on arrival is sent by the server (pinn-ortung.js).
   ========================================================== */
var LS_LP_DISMISS = 'pinn.ladenHinweisAus';
var lpHere = [];
function lpTake(body) {
  lpHere = Array.isArray(body && body.laeden) ? body.laeden.filter(x => x && x.laden) : [];
}
function lpKey(x) { return String(x.laden) + '|' + String(Number(x.seit || 0)); }
function lpDismissed() {
  let o = {};
  try { o = JSON.parse(localStorage.getItem(LS_LP_DISMISS) || '{}') || {}; } catch (e) { o = {}; }
  return (o && typeof o === 'object') ? o : {};
}
function lpDismiss(keys) {
  const o = lpDismissed();
  const now = Date.now();
  keys.forEach(k => { o[k] = now; });
  Object.keys(o).forEach(k => { if (now - Number(o[k] || 0) > 2 * 24 * 60 * 60 * 1000) delete o[k]; });
  try { localStorage.setItem(LS_LP_DISMISS, JSON.stringify(o)); } catch (e) { /* ignore */ }
}
function lpItems() {
  if (!lpHere.length || !sosEnabled() || isCurrentUserGuest() || !isViewAllowed('einkauf')) return [];
  if (currentView === 'einkauf') return [];
  const hidden = lpDismissed();
  return lpHere
    .filter(x => getShoppingList(x.laden) && !hidden[lpKey(x)])
    .map(x => ({ ...x, list: getShoppingList(x.laden), count: ladenOpenCount(x.laden) }))
    .filter(x => x.count > 0);
}
function lpName(x) { return (x.list && x.list.name) || x.name || ''; }
function lpRenderBanner() {
  const b = document.getElementById('lpBanner');
  if (!b) return;
  const items = lpItems();
  if (!items.length) {
    if (!b.classList.contains('hidden')) { b.classList.add('hidden'); b.innerHTML = ''; try { hwLayout(); } catch (e) { /* ignore */ } }
    return;
  }
  const tile = (attr, title, sub, ic) => `<button type="button" class="lp-tile" ${attr}>
      <span class="lp-ic" aria-hidden="true">${ic}</span>
      <span class="lp-txt"><span class="lp-t">${title}</span><span class="lp-s">${escapeHtml(sub)}</span></span>
      <span class="lp-chev" aria-hidden="true">›</span>
    </button>`;
  let tiles;
  if (items.length === 1) {
    const x = items[0];
    tiles = tile(`data-lplist="${escapeHtml(x.laden)}"`, escapeHtml(tk('bell.shop.youreAt', { shop: lpName(x) })), tk('bell.shop.itemsOnList', { n: x.count }), '🛒');
  } else if (items.length === 2) {
    tiles = items.map(x => tile(`data-lplist="${escapeHtml(x.laden)}"`, escapeHtml(lpName(x)), tk('bell.shop.items', { n: x.count }), '🛒')).join('');
  } else {
    tiles = tile('data-lpall="1"', escapeHtml(tk('bell.shop.nearby', { n: items.length })), tk('bell.shop.toLists') + ' · ' + items.map(lpName).join(', '), '🛍️');
  }
  const html = `<div class="lp-head"><span class="lp-q">${escapeHtml(tk('bell.shop.goingShopping'))}</span><button type="button" class="lp-x" data-lpx="1" aria-label="${escapeHtml(tk('bell.shop.dismiss'))}">×</button></div>
    <div class="lp-tiles">${tiles}</div>`;
  b.dataset.keys = items.map(lpKey).join(',');
  const wasHidden = b.classList.contains('hidden');
  if (b.innerHTML !== html) b.innerHTML = html;
  b.classList.remove('hidden');
  if (wasHidden) { try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* ignore */ } }
  try { hwLayout(); } catch (e) { /* ignore */ }
}
(function lpWire() {
  const b = document.getElementById('lpBanner');
  if (!b) return;
  b.addEventListener('click', (e) => {
    if (e.target.closest('[data-lpx]')) {
      e.stopPropagation();
      lpDismiss(String(b.dataset.keys || '').split(',').filter(Boolean));
      lpRenderBanner();
      return;
    }
    const one = e.target.closest('[data-lplist]');
    if (one) { ntOpenLink('/?liste=' + encodeURIComponent(one.dataset.lplist)); return; }
    if (e.target.closest('[data-lpall]')) {
      if (!isViewAllowed('einkauf')) return;
      setView('einkauf');
      try { if (currentShoppingListId || currentShoppingPlanTaskId) showShoppingOverview(); } catch (err) { /* ignore */ }
    }
  });
  window.addEventListener('resize', () => { if (!b.classList.contains('hidden')) { try { hwLayout(); } catch (e) { /* ignore */ } } });
})();

/* ==========================================================
   Way home – "I'm on my way home"
   ----------------------------------------------------------
   - The data comes with the SOS query of the core (/api/pinn/ortung/sos → heimwege, zuhause; service "sos.data"): running trips home
     with current location, address and distance to home (as the crow flies), plus the ones ended in
     the last hour (arrived / ended).
   - A notice (banner) appears at the top. Tapping opens the popup. "Close" keeps a running trip home
     in the banner, arrivals that were looked at disappear. The × removes everything the banner is
     currently reporting at once (on this device, until a new trip home starts or someone arrives).
     The push message "… has arrived home" opens the popup directly.
     All trips home can always be opened from the bell.
   - Family: map with everyone who is on the way, address, time, distance, call/message per person
     (mobile number from the emergency card). Emergency numbers are deliberately not shown here – they
     only come with an SOS.
   - The person themselves: SOS button (tapping starts a 3-second countdown, tapping again cancels;
     then the same alarm as from "Traccar Client" – route /api/pinn/ortung/sos-ausloesen), family
     contacts to call, emergency number 110 and "End way home".
   ========================================================== */



var LS_HW_DISMISS = 'pinn.heimwegAusgeblendet';
var hwList = [];
var hwHome = null;
var hwOpenFlag = false;
var hwForceId = '';
var hwMap = null;
var hwMapFree = false;
var hwRenderedKey = '';
var hwBusy = false;
var HW_SOS_SEC = 3;         // Countdown before the SOS is sent (tap again = cancel)
var hwSosUntil = 0;
var hwSosTimer = null;
var hwSosLastSec = 0;
var hwSosSending = false;
var hwSosError = '';
function hwActive() { return hwList.filter(h => h.aktiv); }
function hwDone() { return hwList.filter(h => !h.aktiv); }
function hwIsMine(h) { const me = famMyMemberId(); return !!me && h.memberId === me; }
function hwMember(h) { return memberById(h.memberId) || null; }
function hwName(h) { const m = hwMember(h); return m ? memberLabelRaw(m) : (h.name || tk('lists.someone')); }
function hwPhone(memberId) { return String((famPass(memberId) || {}).phone || '').trim(); }
function hwKm(m) {
  if (m == null || !isFinite(m)) return '';
  if (PINN_REGION.imperial && PINN_REGION.imperial()) return PINN_REGION.fmtDist(m); // miles / feet
  if (m < 1000) return (Math.round(m / 10) * 10) + ' ' + PINN_REGION.unit('m');
  return (m < 10000 ? numDec((m / 1000).toFixed(1)) : Math.round(m / 1000)) + ' ' + PINN_REGION.unit('km');
}
function hwDur(min) {
  const n = Math.max(1, Math.round(Number(min) || 0));
  return n >= 60 ? tk('bell.durHM', { h: Math.floor(n / 60), m: n % 60 }) : tk('loc.durMin', { n });
}
function hwJoinNames(names) {
  if (names.length <= 1) return names[0] || '';
  return tk('bell.namesAnd', { a: names.slice(0, -1).join(', '), b: names[names.length - 1] });
}
// "… on the way home" for a list of names ("You" first if it is the own trip home)
function hwOnWayTitle(names, mine) {
  return mine ? tk('bell.hw.youAndOthersOnWay', { names: hwJoinNames(names) }) : tk('bell.hw.onWay', { n: names.length, names: hwJoinNames(names) });
}
function hwBannerKey(h) { return h.aktiv ? h.id : h.id + '|ende'; }
function hwDismissed() {
  try {
    const o = JSON.parse(localStorage.getItem(LS_HW_DISMISS) || 'null');
    return o && o.familie === ((currentUser() && currentUser().familie) || '') && o.ids && typeof o.ids === 'object' ? o.ids : {};
  } catch (e) { return {}; }
}
function hwDismiss(keys) {
  const ids = hwDismissed();
  const now = Date.now();
  keys.forEach(k => { ids[k] = now; });
  Object.keys(ids).forEach(k => { if (now - Number(ids[k] || 0) > 2 * 24 * 3600 * 1000) delete ids[k]; });
  try { localStorage.setItem(LS_HW_DISMISS, JSON.stringify({ familie: (currentUser() && currentUser().familie) || '', ids })); } catch (e) { /* ignore */ }
}
// Arrivals of the others in the last hour
function hwArrivals() { return hwDone().filter(h => h.grund === 'angekommen' && !hwIsMine(h)); }
// Everything the banner would report (running trips home and arrivals) – the × removes it all at once,
// otherwise dismissing the running trip home was immediately followed by another person's arrival
function hwPendingKeys() {
  const hidden = hwDismissed();
  return hwActive().concat(hwArrivals()).map(hwBannerKey).filter(k => !hidden[k]);
}
// What the banner currently shows: running trips home; otherwise arrivals of the others in the last hour
function hwBannerItems() {
  if (!sosEnabled()) return [];
  const hidden = hwDismissed();
  const act = hwActive();
  if (act.some(h => !hidden[hwBannerKey(h)])) return act;
  return hwArrivals().filter(h => !hidden[hwBannerKey(h)]);
}
function hwTake(body) {
  hwList = Array.isArray(body && body.heimwege) ? body.heimwege : [];
  hwHome = body && body.zuhause && isFinite(body.zuhause.lat) ? body.zuhause : null;
}
function hwApply() {
  hwRenderBanner();
  try { ntRefresh(); } catch (e) { /* bell not ready yet */ }
  if (hwOpenFlag) {
    if (hwList.length) hwRender(); else hwClose();
    return;
  }
  if (hwForceId) {
    const want = hwForceId;
    hwForceId = '';
    if (hwList.some(h => h.id === want) || hwActive().length) hwOpen(want);
  }
}
function hwRenderBanner() {
  const b = document.getElementById('hwBanner');
  if (!b) return;
  const items = hwBannerItems();
  if (!items.length) { b.classList.add('hidden'); hwLayout(); return; }
  const active = items[0].aktiv;
  const mine = items.find(hwIsMine);
  const others = items.filter(h => !hwIsMine(h));
  let title, sub;
  if (active) {
    if (mine && !others.length) {
      title = '<b>' + escapeHtml(tk('bell.hw.youOnWay')) + '</b>';
      sub = tk('bell.hw.familySeesContacts');
    } else {
      const names = (mine ? [tk('bell.you')] : []).concat(others.map(hwName));
      title = ntK(mine ? 'bell.hw.youAndOthersOnWay' : 'bell.hw.onWay', { n: names.length, names: `<b>${escapeHtml(hwJoinNames(names))}</b>` });
      if (others.length === 1) {
        const h = others[0];
        const parts = [];
        if (h.entfernung != null) parts.push(tk('bell.hw.leftToHome', { dist: hwKm(h.entfernung) }));
        if (h.aktuell && h.aktuell.zeit) parts.push(famAgo(h.aktuell.zeit));
        else parts.push(tk('bell.hw.since', { time: sosClock(h.seit) }));
        sub = parts.join(' · ');
      } else {
        sub = tk('bell.hw.tapMapCall');
      }
    }
  } else {
    title = '🏠 ' + ntK('bell.hw.arrived', { n: others.length, names: `<b>${escapeHtml(hwJoinNames(others.map(hwName)))}</b>` });
    sub = others.length === 1 ? sosClock(others[0].ende) + ' · ' + tk('bell.hw.durOnWay', { dur: hwDur(others[0].minuten) }) : tk('bell.hw.tapDetails');
  }
  const avas = items.slice(0, 3).map(h => {
    const m = hwMember(h);
    return `<span class="fam-ava sm" style="--fam:${famAttr(famColor(m))}">${m ? famAvatarInner(m) : '<span class="fam-ava-in">🚶</span>'}</span>`;
  }).join('');
  b.classList.toggle('done', !active);
  b.classList.toggle('mine', !!active && !!mine && !others.length);
  b.style.setProperty('--hw', active ? famColor(hwMember(others[0] || mine)) : '#2F7D4F');
  b.dataset.id = items[0].id;
  b.innerHTML = `<span class="hw-avas">${avas}</span>
    <span class="hw-txt"><span class="hw-t">${title}</span><span class="hw-s">${active ? '<span class="hw-walk" aria-hidden="true"><i></i><i></i><i></i></span>' : ''}${escapeHtml(sub)}</span></span>
    <span class="hw-chev" aria-hidden="true">›</span>
    <button type="button" class="hw-x" data-hwbanner="x" aria-label="${escapeHtml(tk('bell.removeNotice'))}">×</button>`;
  b.classList.remove('hidden');
  hwLayout();
}
function hwOpen(id) {
  if (!sosEnabled()) return;
  if (!hwList.length) { hwForceId = id || 'x'; sosCheck(); return; }
  hwOpenFlag = true;
  hwRenderedKey = '';
  hwMapFree = false;
  document.getElementById('hwOverlay').classList.remove('hidden');
  hwRender();
  if (id) {
    const h = hwList.find(x => x.id === id);
    if (h && h.aktiv && h.aktuell && hwMap) { hwMapFree = true; hwMap.setView(Number(h.aktuell.lat), Number(h.aktuell.lon), 15); }
  }
  sosSchedule();
}
function hwClose() {
  if (hwSosUntil) { hwSosStop(); finShowToast(tk('sos.cancelled')); }
  hwOpenFlag = false;
  hwRenderedKey = '';
  if (hwMap) { hwMap.destroy(); hwMap = null; }
  const ov = document.getElementById('hwOverlay');
  if (ov) ov.classList.add('hidden');
  const card = document.getElementById('hwCard');
  if (card) card.innerHTML = '';
  // Arrivals looked at in the popup are done – no need to dismiss them in the banner again.
  // Running trips home stay in the banner.
  const seen = hwArrivals().map(hwBannerKey);
  if (seen.length) hwDismiss(seen);
  hwRenderBanner();
  sosSchedule();
}
function hwShowMap() { return hwActive().some(h => !hwIsMine(h) || h.aktuell); }
function hwRender() {
  const card = document.getElementById('hwCard');
  if (!card) return;
  const act = hwActive();
  const mine = act.find(hwIsMine) || null;
  const key = [act.map(h => h.id).join(','), hwDone().map(h => h.id).join(','), mine ? 'm' : '', hwShowMap() ? 'k' : ''].join('|');
  if (hwRenderedKey !== key) {
    if (hwMap) { hwMap.destroy(); hwMap = null; }
    card.innerHTML = hwSkeleton();
    hwRenderedKey = key;
    if (hwShowMap()) requestAnimationFrame(hwAttachMap);
  }
  hwUpdate();
}
function hwSkeleton() {
  const act = hwActive();
  const mine = act.find(hwIsMine) || null;
  const others = act.filter(h => !hwIsMine(h));
  const lead = others[0] || mine || hwDone()[0] || null;
  const m = lead ? hwMember(lead) : null;
  let kicker, title;
  if (!act.length) { kicker = '🏠 ' + tk('famTile.wayHome'); title = tk('bell.hw.allArrived'); }
  else if (mine && !others.length) { kicker = '🚶 ' + tk('bell.hw.yourWayHome'); title = tk('bell.hw.youOnWay'); }
  else {
    const names = (mine ? [tk('bell.you')] : []).concat(others.map(hwName));
    kicker = '🚶 ' + tk('famTile.wayHome');
    title = hwOnWayTitle(names, !!mine);
  }
  const ava = `<span class="fam-ava" style="--fam:#fff">${m ? famAvatarInner(m) : '<span class="fam-ava-in">🚶</span>'}</span>`;
  const canFam = isViewAllowed('familie');
  return `
    <div class="sos-head hw-head${act.length ? '' : ' done'}" style="--hw:${famAttr(act.length ? famColor(m) : '#2F7D4F')}">
      ${ava}
      <div class="min-w-0">
        <div class="sos-kicker">${kicker}</div>
        <div class="sos-title">${escapeHtml(title)}</div>
        <div class="sos-sub" id="hwSub"></div>
      </div>
    </div>
    <div class="sos-body">
      ${mine ? '<div id="hwMine"></div>' : ''}
      ${hwShowMap() ? `<div class="sos-map-slot"><div id="hwMapHost" class="fam-map-host"></div></div>` : ''}
      <div id="hwPeople" class="flex flex-col gap-2"></div>
      <div id="hwDoneList"></div>
    </div>
    <div class="sos-foot">
      ${canFam ? `<button type="button" class="sos-btn-close" data-hwact="familie">${escapeHtml(tk('mainAdmin.family'))}</button>` : ''}
      <button type="button" class="sos-btn-close" data-hwact="close">${escapeHtml(tk('common.close'))}</button>
    </div>`;
}
// Fill the contents with the latest data (without rebuilding the map)
function hwUpdate() {
  const act = hwActive();
  const mine = act.find(hwIsMine) || null;
  const others = act.filter(h => !hwIsMine(h));
  const sub = document.getElementById('hwSub');
  if (sub) {
    if (others.length === 1) sub.textContent = tk('bell.hw.since', { time: sosClock(others[0].seit) }) + (others[0].entfernung != null ? ' · ' + tk('bell.hw.leftCrow', { dist: hwKm(others[0].entfernung) }) : '');
    else if (others.length > 1) sub.textContent = tk('bell.hw.peopleOnWay', { n: others.length });
    else if (mine) sub.textContent = tk('bell.hw.since', { time: sosClock(mine.seit) }) + ' · ' + tk('bell.hw.familySeesLive');
    else sub.textContent = tk('bell.hw.lastHour');
  }
  const mineBox = document.getElementById('hwMine');
  if (mineBox && mine && !hwSosUntil && !hwSosSending) { mineBox.innerHTML = hwMineHtml(mine); hwSosPaint(); }
  const people = document.getElementById('hwPeople');
  if (people) people.innerHTML = others.map(hwPersonHtml).join('');
  const doneBox = document.getElementById('hwDoneList');
  if (doneBox) {
    const done = hwDone();
    doneBox.innerHTML = done.length ? `<div class="hw-sec">${escapeHtml(tk('loc.wayHomeEnded'))}</div>` + done.map(hwDoneHtml).join('') : '';
  }
  hwDrawMap();
}
function hwMineHtml(h) {
  const me = famMyMemberId();
  const seen = new Set();
  const calls = [];
  members.filter(m => m.id !== me && !famIsPet(m)).forEach(m => {
    const ph = hwPhone(m.id);
    const k = ph.replace(/[^\d+]/g, '');
    if (!ph || seen.has(k)) return;
    seen.add(k);
    calls.push(`<a class="sos-call person hw-call" style="--hw:${famAttr(famColor(m))}" href="${famAttr(famTel(ph))}"><span class="ic">📞</span><b>${escapeHtml(memberLabel(m))}</b><span>${escapeHtml(ph)}</span></a>`);
  });
  // own emergency contacts from the emergency card
  const own = famPass(me) || {};
  (Array.isArray(own.contacts) ? own.contacts : []).forEach(c => {
    const ph = String((c && c.phone) || '').trim();
    const k = ph.replace(/[^\d+]/g, '');
    if (!ph || seen.has(k)) return;
    seen.add(k);
    calls.push(`<a class="sos-call person hw-call" href="${famAttr(famTel(ph))}"><span class="ic">📞</span><b>${escapeHtml(c.name || tk('home.contact'))}</b><span>${escapeHtml(c.relation || ph)}</span></a>`);
  });
  const pol = regionNotruf().polizei;
  calls.push(`<a class="sos-call police" href="tel:${escapeHtml(pol)}"><span class="ic">🚓</span><b>${escapeHtml(pol)}</b><span>${escapeHtml(tk('bell.hw.policeCall'))}</span></a>`);
  const pos = h.aktuell;
  return `<div class="hw-mine">
      <div class="hw-mine-h">${pos ? `📍 ${escapeHtml(pos.adresse || (Number(pos.lat).toFixed(5) + ', ' + Number(pos.lon).toFixed(5)))}` : '📍 ' + escapeHtml(tk('bell.hw.noLocationYet'))}</div>
      ${pos ? `<div class="sos-when">🕒 ${escapeHtml(sosClock(pos.zeit))}${pos.genau ? ` <span class="acc">(± ${escapeHtml(String(pos.genau))} m)</span>` : ''}${h.entfernung != null ? ' · 🏠 ' + escapeHtml(tk('bell.hw.left', { dist: hwKm(h.entfernung) })) : ''}</div>` : ''}
      <button type="button" id="hwSosBtn" class="hw-sos" data-hwact="sos" aria-live="assertive">
        <span class="hw-sos-fill"></span>
        <span class="hw-sos-in"><span class="hw-sos-ic" data-sosic>SOS</span><span class="hw-sos-txt"><b data-sost>${escapeHtml(tk('bell.hw.sosTitle'))}</b><small data-soss>${escapeHtml(tk('bell.hw.sosSub'))}</small></span></span>
      </button>
      ${hwSosError ? `<div class="hw-sos-err">⚠️ ${escapeHtml(hwSosError)}</div>` : `<div class="hw-sos-note">${escapeHtml(tk('bell.hw.sosNote', { n: HW_SOS_SEC }))}</div>`}
      <div class="hw-sec">${escapeHtml(tk('bell.hw.callFamily'))}</div>
      <div class="hw-calls">${calls.join('')}</div>
      ${calls.length === 1 ? `<p class="text-[11px] text-ink/50 mt-1">${escapeHtml(tk(famCanEdit() ? 'bell.hw.noPhonesEdit' : 'bell.hw.noPhones'))}</p>` : ''}
      <button type="button" class="hw-end" data-hwact="ende">🏁 ${escapeHtml(tk('bell.hw.arrivedEnd'))}</button>
    </div>`;
}
function hwPersonHtml(h) {
  const m = hwMember(h);
  const name = hwName(h);
  const ph = hwPhone(h.memberId);
  const c = h.aktuell;
  const live = c && famNow() - Number(c.zeit || 0) < 2 * 60 * 1000;
  const meta = [];
  meta.push(escapeHtml(tk('bell.hw.since', { time: sosClock(h.seit) })));
  if (c) meta.push(live ? '<span class="sos-live">' + escapeHtml(tk('family.live')) + '</span>' : escapeHtml(tk('bell.hw.updated', { ago: famAgo(c.zeit) })));
  if (c && c.akku != null) meta.push('🔋 ' + escapeHtml(String(c.akku)) + ' %');
  if (c && c.tempo) meta.push(escapeHtml(PINN_REGION.fmtSpeed(c.tempo)));
  return `<div class="hw-person" style="--hw:${famAttr(famColor(m))}">
      <div class="flex items-center gap-3">
        <span class="fam-ava sm" style="--fam:${famAttr(famColor(m))}">${m ? famAvatarInner(m) : '<span class="fam-ava-in">🚶</span>'}</span>
        <div class="min-w-0 flex-1">
          <div class="text-sm font-semibold leading-snug">${escapeHtml(name)}</div>
          <div class="text-[12.5px] leading-snug break-words">${c ? '📍 ' + escapeHtml(c.adresse || (Number(c.lat).toFixed(5) + ', ' + Number(c.lon).toFixed(5))) + (c.genau ? ` <span class="text-ink/45">(± ${escapeHtml(String(c.genau))} m)</span>` : '') : escapeHtml(tk('sos.locationStillUnknown'))}</div>
          <div class="text-[11px] text-ink/55 leading-snug mt-0.5">${meta.join(' · ')}</div>
        </div>
        ${h.entfernung != null ? `<span class="hw-dist" title="${escapeHtml(tk('bell.hw.crowToHome'))}">🏠 ${escapeHtml(hwKm(h.entfernung))}</span>` : ''}
      </div>
      <div class="flex flex-wrap gap-2 mt-2.5">
        ${ph ? `<a class="fz-mini-btn primary" href="${famAttr(famTel(ph))}">📞 ${escapeHtml(tk('bell.hw.callName', { name }))}</a>
        <a class="fz-mini-btn" href="${famAttr('sms:' + ph.replace(/[^\d+]/g, ''))}">💬 ${escapeHtml(tk('bell.hw.message'))}</a>` : `<span class="text-[11px] text-ink/50 self-center">${escapeHtml(tk(famCanEdit() ? 'bell.hw.noPhoneEdit' : 'bell.hw.noPhone'))}</span>`}
        ${c ? `<button type="button" class="fz-mini-btn" data-hwact="zeigen" data-hwid="${famAttr(h.id)}">📍 ${escapeHtml(tk('bell.hw.onMap'))}</button>` : ''}
      </div>
    </div>`;
}
function hwDoneHtml(h) {
  const mine = hwIsMine(h);
  const vals = { name: `<b>${escapeHtml(mine ? tk('bell.you') : hwName(h))}</b>`, time: escapeHtml(sosClock(h.ende)), dur: escapeHtml(hwDur(h.minuten)) };
  const txt = h.grund === 'angekommen'
    ? ntK(mine ? 'bell.hw.doneArrivedYou' : 'bell.hw.doneArrived', vals)
    : ntK(mine ? 'bell.hw.doneEndedYou' : 'bell.hw.doneEnded', vals);
  return `<div class="hw-done"><span>${h.grund === 'angekommen' ? '🏠' : '🏁'}</span><span>${txt}</span></div>`;
}
function hwAttachMap() {
  const host = document.getElementById('hwMapHost');
  if (!host || hwMap) return;
  hwMap = famCreateMap(host, { fitBtn: true, onFit: () => { hwMapFree = false; hwFit(); }, onUserMove: () => { hwMapFree = true; } });
  hwMapFree = false;
  const h = hwHome || famHomePoint();
  if (h) hwMap.setView(Number(h.lat), Number(h.lon), 13); else hwMap.setView(51.1657, 10.4515, 6);
  hwDrawMap();
}
function hwFit() {
  if (!hwMap) return;
  const pts = hwActive().filter(h => h.aktuell).map(h => [Number(h.aktuell.lat), Number(h.aktuell.lon)]);
  const home = hwHome || famHomePoint();
  if (home) pts.push([Number(home.lat), Number(home.lon)]);
  if (pts.length) hwMap.fit(pts, 16);
}
function hwDrawMap() {
  if (!hwMap) return;
  const marks = [];
  const circles = [];
  const home = hwHome || famHomePoint();
  if (home) {
    marks.push({ lat: Number(home.lat), lon: Number(home.lon), html: '<div class="fm-place">🏠</div>', cls: 'is-place' });
    circles.push({ lat: Number(home.lat), lon: Number(home.lon), r: Number(home.radius) || 150, color: '#2F7D4F', dash: true });
  }
  hwActive().filter(h => h.aktuell).forEach(h => {
    const m = hwMember(h);
    const c = h.aktuell;
    const live = famNow() - Number(c.zeit || 0) < FAM_LIVE_MS;
    marks.push({
      id: h.id, lat: Number(c.lat), lon: Number(c.lon),
      html: `<div class="fm-mk${live ? ' live' : ' stale'}" style="--fam:${famAttr(famColor(m))}">
          <div class="fm-mk-ava">${m ? famAvatarInner(m) : '<span class="fam-ava-in">🚶</span>'}</div>
          <div class="fm-mk-lbl">🚶 ${escapeHtml(hwIsMine(h) ? tk('bell.you') : hwName(h))}</div>
        </div>`,
    });
    if (c.genau) circles.push({ lat: Number(c.lat), lon: Number(c.lon), r: Math.max(5, Number(c.genau)), color: famColor(m) });
  });
  hwMap.setMarkers(marks);
  hwMap.setCircles(circles);
  if (!hwMapFree) hwFit();
}
function hwSosPaint() {
  const b = document.getElementById('hwSosBtn');
  if (!b) return;
  const t = b.querySelector('[data-sost]'), sub = b.querySelector('[data-soss]'), ic = b.querySelector('[data-sosic]'), fill = b.querySelector('.hw-sos-fill');
  b.classList.toggle('counting', !!hwSosUntil && !hwSosSending);
  b.classList.toggle('sending', hwSosSending);
  b.disabled = hwSosSending;
  if (hwSosSending) {
    ic.textContent = '📡'; t.textContent = tk('bell.hw.sending'); sub.textContent = tk('bell.hw.oneMoment');
    fill.style.width = '100%';
  } else if (hwSosUntil) {
    const left = Math.max(0, hwSosUntil - Date.now());
    ic.textContent = String(Math.max(1, Math.ceil(left / 1000)));
    t.textContent = tk('bell.hw.alarmIn', { n: Math.max(1, Math.ceil(left / 1000)) });
    sub.textContent = tk('bell.hw.tapCancel');
    fill.style.width = Math.min(100, 100 - (left / (HW_SOS_SEC * 1000)) * 100).toFixed(1) + '%';
  } else {
    ic.textContent = 'SOS'; t.textContent = tk('bell.hw.sosTitle'); sub.textContent = tk('bell.hw.sosSub');
    fill.style.width = '0';
  }
}
function hwSosStop() {
  clearInterval(hwSosTimer);
  hwSosTimer = null;
  hwSosUntil = 0;
  hwSosPaint();
}
function hwSosPress() {
  if (hwSosSending) return;
  if (hwSosUntil) { hwSosStop(); hwSosVibrate(60); finShowToast(tk('sos.cancelled')); return; }
  hwSosError = '';
  const note = document.querySelector('#hwMine .hw-sos-err');
  if (note) { note.className = 'hw-sos-note'; note.textContent = tk('bell.hw.tapCancelAlarm'); }
  hwSosUntil = Date.now() + HW_SOS_SEC * 1000;
  hwSosLastSec = HW_SOS_SEC;
  hwSosVibrate(200);
  hwSosPaint();
  clearInterval(hwSosTimer);
  hwSosTimer = setInterval(() => {
    if (!hwSosUntil) return;
    const left = hwSosUntil - Date.now();
    if (left <= 0) {
      clearInterval(hwSosTimer);
      hwSosTimer = null;
      hwSosUntil = 0;
      hwSosSend();
      return;
    }
    const sec = Math.ceil(left / 1000);
    if (sec !== hwSosLastSec) { hwSosLastSec = sec; hwSosVibrate(150); }
    hwSosPaint();
  }, 100);
}
async function hwSosSend() {
  hwSosSending = true;
  hwSosPaint();
  let failed = '';
  let id = '';
  if (navigator.onLine === false) {
    failed = tk('loc.noConnectionPinnAlarm');
  } else {
    const pos = await hwSosBrowserPos();
    try {
      const r = await famPost('sos-ausloesen', pos || {});
      id = (r && r.id) || '';
    } catch (e) {
      failed = e.message || tk('loc.alarmCouldNotSent');
    }
  }
  hwSosSending = false;
  if (failed) {
    hwSosError = failed;
    hwSosVibrate([400, 120, 400]);
    const mine = hwActive().find(hwIsMine);
    const box = document.getElementById('hwMine');
    if (box && mine) { box.innerHTML = hwMineHtml(mine); hwSosPaint(); } else hwSosPaint();
    const pol = regionNotruf().polizei;
    if (confirm(failed + '\n\n' + tk('sos.callPoliceNow', { number: pol }))) location.href = 'tel:' + pol;
    return;
  }
  hwSosError = '';
  hwSosVibrate([300, 100, 300]);
  finShowToast(tk('loc.alarmSentFamilyHas'));
  hwClose();
  sosStarted = true;
  if (id) sosForceId = id;
  await sosCheck();
}
async function hwEndMine(btn) {
  if (hwBusy) return;
  if (!confirm(tk('bell.hw.endConfirm'))) return;
  hwBusy = true;
  if (btn) btn.disabled = true;
  try {
    await famPost('unterwegs', { an: false });
    finShowToast(tk('loc.wayHomeEnded'));
    if (currentView === 'familie') famLoadStatus().then(() => famRefreshLive()).catch(() => {});
    await sosCheck();
  } catch (e) {
    finShowToast(e.message || tk('bell.noConnectionRetry'), true);
    if (btn) btn.disabled = false;
  } finally {
    hwBusy = false;
  }
}
// Trips home (running and ended in the last hour) – stay available here even if the banner was removed

/* ---------- "Almost home" ----------
   At most 600 m as the crow flies or at most 5 minutes by speed – the family tile shows it (location.memberState) and pinn.
   shows a short notice once per way home (data from the SOS query that runs anyway). Until 1.174 in js/familienkachel.js. */
function hwSoon(h) {
  if (!h || !h.aktiv || h.entfernung == null || !isFinite(h.entfernung)) return null;
  const tempo = h.aktuell && Number(h.aktuell.tempo) >= 4 ? Number(h.aktuell.tempo) : 4.5; // km/h, otherwise on foot
  const eta = Math.max(1, Math.round(Number(h.entfernung) / 1000 / tempo * 60));
  return (Number(h.entfernung) <= 600 || eta <= 5) ? { eta } : null;
}
var hwSoonSeen = new Set();
function hwSoonCheck() {
  (Array.isArray(hwList) ? hwList : []).forEach(h => {
    if (!h.aktiv || hwIsMine(h) || hwSoonSeen.has(h.id)) return;
    const s = hwSoon(h);
    if (!s) return;
    hwSoonSeen.add(h.id);
    try { finShowToast('🏠 ' + tk('famTile.isAlmostHome', { name: hwName(h), n: s.eta })); } catch (e) { /* ignore */ }
  });
}

/* ---------- Bell: ways home (section of the bell of the core) ---------- */
function ntHwKey(h) { return String(h.id) + ':' + (h.aktiv ? 'a' : 'e'); }
function ntHeimwege() {
  if (!(typeof sosEnabled === 'function' && sosEnabled())) return [];
  const hidden = new Set(ntHiddenRead(LS_NT_HIDDEN_HW));
  return hwList.filter(h => h && !hidden.has(ntHwKey(h)));
}
// Merge trips home of the same person on the same day into ONE card (the running or newest one
// is in front, the others appear as times below it)
function ntHwDay(h) {
  const t = Number(h.aktiv ? h.seit : (h.ende || h.seit)) || Date.now();
  return new Date(t).toDateString();
}
function ntHwTime(h) { return Number(h.aktiv ? h.seit : (h.ende || h.seit)) || 0; }
function ntHwGroups() {
  const map = new Map();
  ntHeimwege().forEach(h => {
    const k = (h.memberId || h.name || h.id) + '|' + ntHwDay(h);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(h);
  });
  return Array.from(map.values()).map(list => {
    list.sort((a, b) => ((b.aktiv ? 1 : 0) - (a.aktiv ? 1 : 0)) || (ntHwTime(b) - ntHwTime(a)));
    return { main: list[0], all: list };
  }).sort((a, b) => ((b.main.aktiv ? 1 : 0) - (a.main.aktiv ? 1 : 0)) || (ntHwTime(b.main) - ntHwTime(a.main)));
}
function ntHwCardHtml(g) {
  const h = g.main;
  const m = hwMember(h);
  const mine = hwIsMine(h);
  const nm = escapeHtml(hwName(h));
  let t, sub;
  if (h.aktiv) {
    t = mine ? escapeHtml(tk('bell.hw.youOnWay')) : ntK('bell.hw.nameOnWay', { name: nm });
    sub = [tk('bell.hw.since', { time: ntClock(h.seit) }), h.entfernung != null ? tk('bell.hw.left', { dist: hwKm(h.entfernung) }) : '', h.aktuell && h.aktuell.adresse ? h.aktuell.adresse : ''].filter(Boolean).join(' · ');
  } else {
    t = h.grund === 'angekommen'
      ? (mine ? escapeHtml(tk('bell.hw.youArrived')) : ntK('bell.hw.nameArrived', { name: nm }))
      : (mine ? escapeHtml(tk('bell.hw.youEnded')) : ntK('bell.hw.nameEnded', { name: nm }));
    sub = ntClock(h.ende) + (h.minuten ? ' · ' + tk('bell.hw.durOnWay', { dur: ntDur(h.minuten) }) : '');
  }
  // More trips home on the same day: count and times
  let more = '';
  if (g.all.length > 1) {
    const today = new Date(ntHwTime(h)).toDateString() === new Date().toDateString();
    const times = g.all.slice(1).sort((a, b) => ntHwTime(a) - ntHwTime(b)).map(x => ntClock(ntHwTime(x))).filter(Boolean);
    more = (today ? tk('bell.hw.waysToday', { n: g.all.length }) : tk('bell.hw.waysThatDay', { n: g.all.length })) + (times.length ? ' · ' + tk('bell.hw.also', { times: times.join(', ') }) : '');
  }
  const key = g.all.map(ntHwKey).join(',');
  return `<div class="nt-card hw${h.aktiv ? '' : ' done'}" style="--hw:${famAttr(h.aktiv ? famColor(m) : '#2F7D4F')}" data-ntact="hw" data-hwid="${famAttr(h.id)}" data-ntkey="hw:${famAttr(key)}" role="button" tabindex="0">
    <button type="button" class="nt-del" data-ntact="del" aria-label="${escapeHtml(tk('bell.removeNotice'))}" title="${escapeHtml(tk('common.remove'))}">×</button>
    <div class="flex items-center gap-2.5">
      <span class="fam-ava sm" style="--fam:${famAttr(famColor(m))}">${m ? famAvatarInner(m) : '<span class="fam-ava-in">🚶</span>'}</span>
      <div class="min-w-0 flex-1" data-no-i18n>
        <div class="text-sm font-medium leading-snug">${h.aktiv ? '🚶 ' : (h.grund === 'angekommen' ? '🏠 ' : '🏁 ')}${t}</div>
        <div class="text-[11px] text-ink/55 leading-snug truncate">${escapeHtml(sub)}</div>
        ${more ? `<div class="text-[11px] text-ink/45 leading-snug">${escapeHtml(more)}</div>` : ''}
      </div>
      <span class="text-ink/30 text-xl leading-none">›</span>
    </div>
  </div>`;
}
// The whole section for the bell (core: ntRenderPanel) and the number of running ways home (ntUpdateBadge)
function ntHwSectionHtml() {
  const hws = ntHwGroups();
  return hws.length ? `<div class="nt-sec">${escapeHtml(tk('famTile.wayHome'))}</div>` + hws.map(ntHwCardHtml).join('') : '';
}
function ntHwActiveCount() { return ntHeimwege().filter(h => h.aktiv).length; }

/* ---------- Start & wiring ---------- */
(function wireHeimweg() {
  const banner = document.getElementById('hwBanner');
  const overlay = document.getElementById('hwOverlay');
  const card = document.getElementById('hwCard');
  if (!banner || !overlay || !card) return;
  banner.addEventListener('click', (e) => {
    if (e.target.closest('[data-hwbanner="x"]')) {
      e.stopPropagation();
      hwDismiss(hwPendingKeys());
      hwRenderBanner();
      finShowToast(tk('bell.removedToast'));
      return;
    }
    hwOpen(banner.dataset.id || '');
  });
  overlay.addEventListener('click', (e) => { if (e.target === overlay) hwClose(); });
  card.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hwact]');
    if (!b) return;
    switch (b.dataset.hwact) {
      case 'close': hwClose(); break;
      case 'ende': hwEndMine(b); break;
      case 'sos': hwSosPress(); break;
      case 'familie': hwClose(); setView('familie'); break;
      case 'zeigen': {
        const h = hwList.find(x => x.id === b.dataset.hwid);
        if (h && h.aktuell && hwMap) {
          hwMapFree = true;
          hwMap.setView(Number(h.aktuell.lat), Number(h.aktuell.lon), Math.max(hwMap.zoom(), 16));
          const slot = card.querySelector('.sos-map-slot');
          if (slot) slot.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
        break;
      }
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && hwOpenFlag && !sosOpenId) hwClose(); });
  window.addEventListener('resize', hwLayout);
  // Notification "… is on the way home" tapped while pinn. is already open
  try {
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (ev) => {
      const d = ev.data || {};
      if (d.type !== 'pinn-open') return;
      let id = '';
      try { id = new URL(d.url || '/', location.origin).searchParams.get('heimweg') || ''; } catch (e) { id = ''; }
      if (!id || !sosEnabled()) return;
      sosStarted = true;
      hwForceId = id;
      sosCheck();
    });
  } catch (e) { /* ignore */ }
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('heimweg');
