/* pinn. add-on "location" – "Where are you?" – asking where someone is (js/whereareyou.js)
   Add-on "Location" since pinn. 1.175.0 (until 1.174 a file of the core with the same name). Classic script, loaded by pinn.
   (js/extensions.js) after the page has loaded – it shares the global scope with pinn. The family tile of the core asks for it
   through the services "location.sheet…" (js/location.js), the start and the links through the registration there.
   Contents: asking a person for their location (wbAsk), answering with the location or a quick button (wbReply), showing
   open questions on opening pinn. (wbCheckIncoming) and the answer with map and address (wbRenderAnswer).
   Server side: pb_hooks/whereareyou.pb.js + pinn-whereareyou.js. */

/* ---------- "Where are you?" ----------
   Asking: quick actions of a person who is not sharing a live location right now. The person gets a
   push message (/?whereAreYou=<ID>) and answers with their location (once from the browser, nothing is
   shared permanently) or briefly with a button. The answer comes back as a push and appears with
   map and address. Open questions to me also open the next time pinn. is opened (≤ 30 min.).
   Server: pb_hooks/whereareyou.pb.js + pinn-whereareyou.js. */
var WB_CODES = [
  ['home', '🏠', 'wb.atHome'], ['on_way', '🚶', 'wb.onTheWay'], ['soon', '⏱️', 'wb.almostThere'],
  ['good', '👍', 'wb.allGood'], ['call', '📞', 'wb.callMe'],
];
var LS_WB_DONE = 'pinn.location.askDone';
var wbItems = [];
var wbLoadedAt = 0;
var wbNoServer = false;
var wbBusy = false;
function wbAnswerText(code) {
  const c = WB_CODES.find(x => x[0] === code);
  return c ? c[1] + ' ' + tk(c[2]) : '“' + String(code || '') + '”';
}
function wbHasProfile(memberId) {
  if (!Array.isArray(familyProfiles) || !familyProfiles.length) return true; // unknown: the server checks
  return familyProfiles.some(p => p && p.member === memberId && p.role !== 'guest');
}
function wbCanAsk(m, st) {
  if (!m || wbNoServer || famIsPet(m) || m.id === famMyMemberId()) return false;
  if (isCurrentUserGuest() || !currentMember()) return false;
  if (st && st.live) return false; // live on the map – no need to ask
  return wbHasProfile(m.id);
}
function wbLastAskTo(memberId) {
  return wbItems.filter(x => x.mine && x.to === memberId && Date.now() - Number(x.time) < 6 * 3600 * 1000)
    .sort((a, b) => Number(b.time) - Number(a.time))[0] || null;
}
function wbWaiting() { return wbItems.some(x => x.mine && !x.answer && Date.now() - Number(x.time) < 15 * 60 * 1000); }
async function wbLoad() {
  if (wbNoServer || isCurrentUserGuest() || !familyRecordId) return wbItems;
  try {
    const res = await apiFetch('/api/pinn/whereareyou', { cache: 'no-store' });
    if (res.status === 404) { wbNoServer = true; return wbItems; }
    const body = await res.json().catch(() => null);
    if (body && Array.isArray(body.requests)) {
      if (body.now) famSkew = Number(body.now) - Date.now();
      wbItems = body.requests;
      wbLoadedAt = Date.now();
    }
  } catch (e) { /* offline */ }
  return wbItems;
}
async function wbAsk(memberId, btn) {
  const m = memberById(memberId);
  const me = currentMember();
  if (!m) return;
  if (btn) btn.disabled = true;
  try {
    const r = await locPost('/api/pinn/whereareyou', { to: memberId, name: me ? (me.name || memberLabel(me)) : '', toName: m.name || memberLabel(m) });
    finShowToast(r.already ? tk('wb.alreadyAsked') : tk('wb.askedGetsMessage', { name: m.name || memberLabel(m) }));
    await wbLoad();
  } catch (e) {
    finShowToast(e.message || tk('fund.noConnection'), true);
  } finally {
    if (btn) btn.disabled = false;
  }
  ofsRefreshSheet();
}
function wbDoneMap() { try { const o = JSON.parse(localStorage.getItem(LS_WB_DONE) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; } }
function wbMarkDone(id) {
  const o = wbDoneMap();
  o[id] = Date.now();
  Object.keys(o).forEach(k => { if (Date.now() - Number(o[k]) > 2 * 86400000) delete o[k]; });
  try { localStorage.setItem(LS_WB_DONE, JSON.stringify(o)); } catch (e) { /* ignore */ }
}
// When pinn. opens: show a still open question to me (≤ 30 min.) right away
async function wbCheckIncoming() {
  if (wbNoServer || isCurrentUserGuest() || !currentMember() || !familyRecordId) return;
  await wbLoad();
  const done = wbDoneMap();
  const open = wbItems.filter(x => x.toMe && !x.answer && !done[x.id] && Date.now() - Number(x.time) < 30 * 60 * 1000)
    .sort((a, b) => Number(b.time) - Number(a.time))[0];
  const modal = document.getElementById('famModal');
  if (open && modal && modal.classList.contains('hidden')) wbOpen(open.id);
}
function wbName(x, which) {
  const id = which === 'by' ? x.byMember : x.to;
  const m = id ? memberById(id) : null;
  return m ? (m.name || memberLabel(m)) : (which === 'by' ? x.byName : x.toName) || tk('lists.someone');
}
async function wbOpen(id) {
  let x = wbItems.find(i => i.id === id);
  if (!x || Date.now() - wbLoadedAt > 5000) { await wbLoad(); x = wbItems.find(i => i.id === id); }
  if (!x) { finShowToast(tk('wb.questionGone'), true); return; }
  ofsOpenId = '';
  if (x.toMe) wbRenderAsk(x); else wbRenderAnswer(x);
}
// View for the person asked
function wbRenderAsk(x) {
  const name = wbName(x, 'by');
  const vm = x.byMember ? memberById(x.byMember) : null;
  const html = `<div class="ofs">
    <div class="ofs-head">
      ${vm ? `<span class="fam-ava big" style="--fam:${famAttr(famColor(vm))}">${famAvatarInner(vm)}</span>` : '<span class="text-4xl">📍</span>'}
      <div class="min-w-0"><div class="font-serif text-xl">${escapeHtml(name)}</div><div class="text-sm text-ink/60">${tk('wb.asksWhere')}</div><div class="text-[11px] text-ink/40">${escapeHtml(famAgo(x.time))}</div></div>
    </div>
    ${x.answer ? `<p class="text-xs text-ink/50">${escapeHtml(tk('wb.alreadyAnswered', { answer: x.answer.lat != null ? tk('loc.location') : wbAnswerText(x.answer.text) }))}</p>` : ''}
    <button type="button" class="wb-big" data-wb="place">📍 <span>${tk('wb.sendLocation')}</span></button>
    <p class="text-[11px] text-ink/45 -mt-1">${tk('wb.onceNothingPermanent')}</p>
    <p id="wbErr" class="text-xs text-red-600 hidden"></p>
    <div class="text-xs text-ink/50">${tk('wb.orQuickReply')}</div>
    <div class="wb-quick">${WB_CODES.map(c => `<button type="button" data-wb="${c[0]}">${c[1]} <span>${escapeHtml(tk(c[2]))}</span></button>`).join('')}</div>
  </div>`;
  famOpenModal(html, body => {
    body.querySelectorAll('[data-wb]').forEach(b => b.addEventListener('click', () => wbReply(x, b.dataset.wb, b)));
  });
}
function wbErr(text) {
  const el = document.getElementById('wbErr');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('hidden', !text);
}
async function wbReply(x, what, btn) {
  if (wbBusy) return;
  const me = currentMember();
  const name = me ? (me.name || memberLabel(me)) : '';
  wbBusy = true;
  if (btn) btn.disabled = true;
  try {
    let payload;
    if (what === 'place') {
      if (!navigator.geolocation) throw new Error(tk('wb.noGeolocation'));
      wbErr('');
      if (btn) btn.querySelector('span').textContent = tk('settings.home.locating');
      const pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 }))
        .catch(err => { throw new Error(err && err.code === 1 ? tk('wb.locationNotAllowed') : tk('wb.locationFailed')); });
      payload = { id: x.id, lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy, name };
    } else {
      payload = { id: x.id, text: what, name };
    }
    await locPost('/api/pinn/whereareyou/answer', payload);
    wbMarkDone(x.id);
    famCloseModal();
    finShowToast(tk('wb.answerSent'));
    wbLoad();
  } catch (e) {
    wbErr(e.message || tk('fund.noConnection'));
    if (btn && what === 'place') btn.querySelector('span').textContent = tk('wb.sendLocation');
  } finally {
    wbBusy = false;
    if (btn) btn.disabled = false;
  }
}
// View for the person asking
function wbRenderAnswer(x) {
  const name = wbName(x, 'to');
  const m = memberById(x.to);
  const a = x.answer;
  let main;
  if (!a) main = `<div class="wb-bubble">⏳ <span>${tk('wb.noAnswerYet')}</span></div><p class="text-[11px] text-ink/45 text-center">${escapeHtml(tk('wb.askedAgo', { ago: famAgo(x.time) }))}</p>`;
  else if (a.lat == null) main = `<div class="wb-bubble">${escapeHtml(wbAnswerText(a.text))}</div><p class="text-[11px] text-ink/45 text-center">${escapeHtml(famAgo(a.time))}</p>`;
  else {
    const maps = isAppleMobile() ? `https://maps.apple.com/?q=${a.lat},${a.lon}` : (isAndroidDevice() ? `geo:${a.lat},${a.lon}?q=${a.lat},${a.lon}` : `https://www.openstreetmap.org/?mlat=${a.lat}&mlon=${a.lon}#map=17/${a.lat}/${a.lon}`);
    main = `<div id="wbMapHost" class="wb-map"></div>
      <div class="text-sm"><span id="wbAddr" class="font-medium">${tk('wb.searchingAddress')}</span></div>
      <div class="text-[11px] text-ink/50">${escapeHtml(famAgo(a.time) + (a.accuracy ? ' (± ' + a.accuracy + ' m)' : ''))}</div>
      <a class="fz-mini-btn self-start" href="${famAttr(maps)}" target="_blank" rel="noopener">🧭 ${tk('wb.openInMaps')}</a>`;
  }
  const phone = String(((famPass(x.to) || {}).phone) || '').trim();
  const html = `<div class="ofs">
    <div class="ofs-head">
      ${m ? `<span class="fam-ava big" style="--fam:${famAttr(famColor(m))}">${famAvatarInner(m)}</span>` : '<span class="text-4xl">📍</span>'}
      <div class="min-w-0"><div class="font-serif text-xl">${escapeHtml(name)}</div><div class="text-sm text-ink/60">${a ? tk('wb.hasAnswered') : tk('wb.wasAsked')}</div></div>
    </div>
    ${main}
    ${phone ? `<div class="flex gap-2"><a class="fz-act-btn" href="${famAttr(famTel(phone))}"><span class="fz-ti">📞</span><span>${tk('family.callBtn')}</span></a><a class="fz-act-btn" href="${famAttr('sms:' + phone.replace(/[^\d+]/g, ''))}"><span class="fz-ti">💬</span><span>${tk('famTile.message')}</span></a></div>` : ''}
  </div>`;
  famOpenModal(html, body => {
    if (!a || a.lat == null) return;
    const host = body.querySelector('#wbMapHost');
    try {
      if (famPickMap) { famPickMap.destroy(); famPickMap = null; }
      famPickMap = famCreateMap(host, {}); // is removed again with the popup (famCloseModal)
      requestAnimationFrame(() => {
        if (!famPickMap) return;
        famPickMap.setView(Number(a.lat), Number(a.lon), a.accuracy && a.accuracy > 300 ? 14 : 16);
        famPickMap.setMarkers([{ id: 'wb', lat: Number(a.lat), lon: Number(a.lon), html: `<div class="fm-mk" style="--fam:${famAttr(famColor(m))}"><div class="fm-mk-ava">${m ? famAvatarInner(m) : '📍'}</div><div class="fm-mk-lbl">${escapeHtml(name)}</div></div>` }]);
        if (a.accuracy) famPickMap.setCircles([{ lat: Number(a.lat), lon: Number(a.lon), r: Math.max(5, Number(a.accuracy)), color: famColor(m) }]);
      });
    } catch (e) { host.classList.add('hidden'); }
    apiFetch(`/api/pinn/map/search?lat=${a.lat}&lon=${a.lon}`).then(r => r.json()).then(b => {
      const t = Array.isArray(b.results) && b.results[0];
      const el = document.getElementById('wbAddr');
      if (el) el.textContent = t ? t.name : (Number(a.lat).toFixed(5) + ', ' + Number(a.lon).toFixed(5));
    }).catch(() => {
      const el = document.getElementById('wbAddr');
      if (el) el.textContent = Number(a.lat).toFixed(5) + ', ' + Number(a.lon).toFixed(5);
    });
  });
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('whereareyou');
