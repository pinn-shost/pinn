/* pinn. add-on "location" – Settings → Family → Location (js/locationsettings.js, since add-on 2.1.0)
   Classic script, loaded by pinn. before js/location.js. Prefix locSet….

   One card with everything to set: my location (send permanently, push, background app), location for add-ons (js/locationuse.js),
   places and shops (adults), devices, SOS test and server data (admins). The gear on Family → Location opens it.
   Its buttons are handled by the same functions as those of the page and its popups (locWireFamily in js/location.js). */

const LOC_CARD_ID = 'paSet_location_main';
const LOC_SETTINGS_CARD = {
  id: 'main', icon: '📍', group: 'family', after: 'homeSettingsAccordion',
  title: () => tk('family.location3'), subtitle: () => tk('family.mapPlaces'),
  keywords: ['GPS', 'Traccar', 'SOS', 'tracker'],
  render: (box) => locSetRender(box),
};
let locSetShown = ''; // what the card shows right now: only drawn again after a change, so an open selection stays open

function locOpenSettings() { if (window.pinnAddon && typeof window.pinnAddon.openSettings === 'function') window.pinnAddon.openSettings(LOC_CARD_ID); }

/* ---------- Sections ---------- */
function locSetMineHtml() {
  if (!famMyMemberId()) return '';
  const title = `<h4 class="set-sub-title">${tk('family.myLocation')}</h4>`;
  if (!famStatus) return title + `<p class="text-xs text-ink/55">${tk('family.loading')}</p>`;
  const g = famMyPhone(), p = g ? g.position : null;
  const permanent = !!(g && g.sharing && !g.onceOnly);
  const appFresh = !!(p && p.source === 'app' && famNow() - p.time < 30 * 60 * 1000);
  return `${title}
    ${locShareHead(g)}
    ${permanent && !appFresh ? `<div class="fz-note-box mb-2"><span>💤</span><span class="text-xs">${tk('loc.whilePinnOpen')}</span></div>` : ''}
    <label class="fz-check"><input type="checkbox" data-famact="permanent"${permanent ? ' checked' : ''} /><span>${tk('loc.sendPermanently')}<span class="block text-[11px] text-ink/45">${tk('loc.familySeesLiveDuration')}</span></span></label>
    <label class="fz-check"><input type="checkbox" id="famMinePush"${famSharePushPref() ? ' checked' : ''} /><span>🔔 ${tk('loc.notifyFamilyPush')}<span class="block text-[11px] text-ink/45">${tk('loc.whenSwitchingOnSos')}</span></span></label>
    <div class="flex flex-wrap gap-2">
      ${permanent ? '<button type="button" class="fz-mini-btn" data-famact="share">⏱ ' + tk('loc.changeDuration') + '</button>' : ''}
      ${g ? `<button type="button" class="fz-mini-btn" data-famact="guide" data-id="${famAttr(g.id)}">⚙︎ ${tk('loc.backgroundApp')}</button>` : ''}
    </div>`;
}
function locSetPlacesHtml() {
  if (!famCanEdit()) return '';
  shopCacheFromStatus(famStatus);
  const shopAll = famPlaces().filter(o => o.shop);
  const shopRows = shopAll.map(o => {
    const list = getShoppingList(o.shop);
    const sib = shopAll.filter(x => x.shop === o.shop);
    const fil = sib.length > 1 ? ` <span class="text-[11px] text-ink/45 font-normal">${tk('loc.branch', { v: sib.indexOf(o) + 1, n: sib.length })}</span>` : '';
    return `<button type="button" class="fz-pick-row" data-famplace="${famAttr(o.id)}">
      ${list ? shoppingListLogoHtml(list, 30) : '<span class="text-2xl leading-none">🛒</span>'}
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(o.name)}${fil}${list ? '' : (' <span class="text-[11px] text-red-600 font-normal">' + tk('loc.listDeleted') + '</span>')}</div>
        <div class="text-[11px] text-ink/50 truncate">${escapeHtml(o.address || tk('shop.addr.mapOnly'))}</div>
        <div class="text-[11px] text-ink/50">${o.tickOff === false ? tk('loc.noAutoCheckOff') : tk('loc.checkOffAfterMin', { n: Number(o.stay) || 10 })}${o.remind === false ? '' : (' ' + tk('loc.reminder'))}${o.arrive ? (' ' + tk('loc.pushArrival')) : ''}</div>
      </div>
      <span class="text-ink/30">›</span>
    </button>`;
  }).join('');
  const rows = famPlaces().filter(o => !o.shop).map(o => `<button type="button" class="fz-pick-row" data-famplace="${famAttr(o.id)}">
      <span class="text-2xl leading-none">${escapeHtml(o.emoji || '📍')}</span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(o.name)}${o.home ? (' <span class="text-[11px] text-ink/45 font-normal">' + tk('loc.home') + '</span>') : ''}</div>
        <div class="text-[11px] text-ink/50">${Math.round(o.radius)} m · ${[o.arrive ? tk('loc.arrival') : '', o.leave ? tk('fund.leave') : ''].filter(Boolean).join(' & ') || tk('loc.noNotification')}</div>
      </div>
      <span class="text-ink/30">›</span>
    </button>`).join('');
  return `<h4 class="set-sub-title">${tk('family.places')}</h4>
    <p class="text-xs text-ink/50 mb-3">${tk('loc.ifSomeoneArrivesLeaves')}</p>
    ${famStatus && famStatus.home ? '' : ('<div class="fz-note-box mb-3"><span>🏠</span><span class="text-xs">' + tk('loc.tipSetAddressUnder') + '</span></div>')}
    <div class="flex flex-col gap-2 mb-3">${rows || ('<p class="text-xs text-ink/40">' + tk('loc.noPlacesYet') + '</p>')}</div>
    <div class="text-sm font-semibold mt-4 mb-1">${tk('loc.shops')}</div>
    <div class="flex flex-col gap-2 mb-2">${shopRows || ('<p class="text-xs text-ink/40">' + tk('loc.noShopsAddressYet') + '</p>')}</div>
    <p class="text-[11px] text-ink/45 mb-3">${tk('loc.enterShopAddressesUnder')}</p>
    <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="addplace">${tk('loc.place')}</button>`;
}
function locSetDevicesHtml() {
  if (!isCurrentUserAdmin()) return '';
  const devs = famDevices();
  const trackersOff = devs.some(g => g.type === 'tracker') && famStatus && famStatus.traccar && famStatus.traccar !== 'on';
  const ok = famStatus && !famStatusErr && !trackersOff;
  const rows = devs.map(g => {
    const m = memberById(g.memberId);
    const p = g.position;
    return `<div class="fz-pick-row">
      <span class="fam-ava sm" style="--fam:${famAttr(famColor(m))}">${m ? famAvatarInner(m) : `<span class="fam-ava-in">${escapeHtml(g.emoji || '📍')}</span>`}</span>
      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium truncate">${escapeHtml(famDeviceName(g))} <span class="text-ink/45 font-normal">· ${g.type === 'tracker' ? tk('loc.gpsTracker') : tk('settings.display.phone')}</span></div>
        <div class="text-[11px] text-ink/50 truncate">ID ${escapeHtml(g.uniqueId || '')} · ${!g.sharing ? tk('loc.sharingOff') : p ? escapeHtml(tk('loc.statusLastSeen')) + ' ' + escapeHtml(famAgo(p.time)) : tk('loc.noLocationYet')}</div>
      </div>
      <button type="button" class="fz-mini-btn" data-famact="guide" data-id="${famAttr(g.id)}">${tk('loc.instructions')}</button>
      <button type="button" class="fam-x" data-famact="deldevice" data-id="${famAttr(g.id)}" aria-label="${escapeHtml(tk('loc.deleteDevice'))}">×</button>
    </div>`;
  }).join('');
  return `<h4 class="set-sub-title">${tk('smart.devices')}</h4>
    <p class="text-xs text-ink/50 mb-3">${tk('loc.setupIntro')}</p>
    <div class="fz-note-box ${ok ? 'ok' : 'warn'} mb-3"><span>${ok ? '✅' : '⚠️'}</span><span class="text-xs">${ok ? tk('loc.readyPhonesDirect') : escapeHtml(famStatusErr || (famStatus && famStatus.problem) || tk('loc.trackersNeedContainer'))}</span></div>
    <div class="flex flex-col gap-2 mb-3">${rows || ('<p class="text-xs text-ink/40">' + tk('loc.noDevicesYet') + '</p>')}</div>
    <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-famact="adddevice">${tk('loc.addDevice')}</button>
    ${devs.length ? `
    <div class="text-sm font-semibold mt-5">🆘 SOS</div>
    <p class="text-xs text-ink/50 mb-2">${tk('loc.testSameProcessReal')}</p>
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <select id="famSosTestDev" class="fam-sel">${devs.map(g => `<option value="${famAttr(g.id)}">${escapeHtml(famDeviceName(g))}</option>`).join('')}</select>
      <button type="button" class="fz-mini-btn primary" data-famact="sostest">${tk('loc.sosTestMe')}</button>
    </div>
    <details id="famLogBox" class="fz-tool">
      <summary class="text-sm font-medium py-1">${tk('loc.latestReportsFromPhones')}</summary>
      <p class="text-[11px] text-ink/45 mt-1">${tk('loc.showsWhatTraccarClient')}</p>
      <div id="famLogList" class="flex flex-col gap-1.5 mt-2 text-xs"></div>
      <button type="button" class="fz-mini-btn mt-2" data-famact="reloadlog">${tk('loc.refresh')}</button>
    </details>` : ''}
    <details id="locServerBox" class="fz-tool mt-5">
      <summary class="text-sm font-medium py-1">${tk('loc.serverData')}</summary>
      <div class="text-xs text-ink/60 mt-2 leading-relaxed">
        <div class="mb-1">${tk('loc.phonesTraccarDirect')}</div>
        <div class="fam-copy"><code>${escapeHtml(famOsmandUrl())}</code><button type="button" class="fz-mini-btn" data-famcopy="${famAttr(famOsmandUrl())}">${tk('common.copy')}</button></div>
        <div class="mt-3 mb-1">${tk('loc.trackerPorts')}</div>
      </div>
    </details>`;
}

/* ---------- Card ---------- */
function locSetHtml() {
  if (!famLocationAllowed()) return '';
  // the area "Location" may be locked with a PIN (menu lock of pinn.): then its settings are as well
  if (typeof mlsSubLocked === 'function' && mlsSubLocked('family', 'location')) return mlsLockedPaneHtml('family', 'location');
  const use = luData();
  const parts = [locSetMineHtml(), use ? luHtml(use) : '', locSetPlacesHtml(), locSetDevicesHtml()].filter(Boolean);
  return parts.map((h, i) => `<div${i ? ' class="set-sub"' : ''}>${h}</div>`).join('');
}
function locSetRender(body) {
  body.classList.add('set-own'); // with the child lock too: sharing the own location is up to the person
  if (!body.querySelector('#locSettings')) { body.innerHTML = '<div id="locSettings"></div>'; locSetShown = ''; }
  locSetRefresh();
  if (!locFresh()) famLoadStatus(); // draws again when it is there
}
function locSetRefresh(force) {
  const box = document.getElementById('locSettings');
  if (!box || !box.closest('details').open) return;
  const html = locSetHtml();
  if (!force && box.childNodes.length && html === locSetShown) return;
  locSetShown = html;
  const open = Array.from(box.querySelectorAll('details[open][id]')).map(d => d.id);
  box.innerHTML = html;
  open.forEach(id => { const d = document.getElementById(id); if (d) d.open = true; });
}
// Clicks: like on the page and in its popups (capture, as there)
function locSetWire(onModalClick) {
  const view = document.getElementById('settingsView');
  if (!view) return;
  const mine = (e) => !!(e.target && e.target.closest && e.target.closest('#locSettings'));
  view.addEventListener('click', (e) => {
    if (!mine(e)) return;
    const cp = e.target.closest('[data-famcopy]');
    if (cp) { famCopy(cp.dataset.famcopy); return; }
    locPaneClick(e);
    if (!e.cancelBubble) onModalClick(e);
  }, true);
  view.addEventListener('change', (e) => { if (mine(e)) locPaneChange(e); });
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('locationsettings');
