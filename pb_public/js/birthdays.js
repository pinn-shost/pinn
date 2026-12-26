/* pinn. – Overview tile: birthdays (js/birthdays.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: birthdays from the family's iCloud and Google contacts (loadBirthdays, cache), upcoming birthdays, hiding a birthday
   by swiping (hideBirthday, bundled keys) and the birthday tile (renderBirthdayTile). */

/* ---------- Tile: birthdays (the family's iCloud and Google contacts) ---------- */
const BDAY_CACHE_PREFIX = 'pinn.birthdays.';   // key in IndexedDB: prefix + family + '.' + profile
const BIRTHDAY_RELOAD_MS = 6 * 60 * 60 * 1000;
let birthdayData = emptyBirthdayData(false);
let birthdayLoadedFor = null;
let birthdayLastFetch = 0;
let birthdayTileExpanded = false;

// Per profile (since 1.103): besides the family accounts, a profile's own iCloud contacts only count for it
function birthdayCacheKey() {
  const u = currentUser();
  return u && u.family && u.id ? BDAY_CACHE_PREFIX + u.family + '.' + u.id : '';
}
// Without a connected account, look again after 10 minutes (an account may just have been connected)
const BIRTHDAY_RELOAD_EMPTY_MS = 10 * 60 * 1000;
// Model of the birthdays (English since 2.0.0): { loaded, configured, revision, list: [{ n, m, d, y, q }], error, sources, count }.
// Add-ons may still read the former names (geladen, eingerichtet, liste …) – hidden getters, not stored.
function birthdayModel(o) { return PINN_API_KEYS.formerGetters(o, 0, { loaded: 'geladen' }); }
function emptyBirthdayData(loaded) {
  return birthdayModel({ loaded: !!loaded, configured: false, revision: '', list: [], error: '', sources: { apple: false, google: false }, count: { apple: 0, google: 0 } });
}
// body: answer of the server or the device cache (both English since 2.0.0; toNew still reads a former cache)
function normalizeBirthdayData(raw) {
  const body = PINN_API_KEYS.toNew(raw || {});
  const list = Array.isArray(body.list) ? body.list.filter(b => b && typeof b.n === 'string' && b.m >= 1 && b.m <= 12 && b.d >= 1 && b.d <= 31) : [];
  return birthdayModel({
    loaded: true,
    configured: !!body.configured,
    revision: String(body.revision || ''),
    // q: a = iCloud, g = Google, c = address book of the family (add-on "contacts", since 2.4.0; c = id of the contact)
    list: list.map(b => ({ n: b.n, m: Number(b.m), d: Number(b.d), y: b.y ? Number(b.y) : null, q: b.q === 'g' || b.q === 'c' ? b.q : 'a', ...(b.c ? { c: String(b.c) } : {}) })),
    error: String(body.error || ''),
    sources: {
      apple: !!(body.sources ? body.sources.apple : body.configured),
      google: !!(body.sources && body.sources.google),
      book: !!(body.sources && body.sources.book),
    },
    count: {
      apple: list.filter(b => b.q !== 'g' && b.q !== 'c').length,
      google: list.filter(b => b.q === 'g').length,
      book: list.filter(b => b.q === 'c').length,
    },
  });
}
// Device cache of the birthday list: kept in IndexedDB (not in localStorage, since 1.122.1). Until 2.0.0 the database
// was called 'pinn-geburtstage' – only a cache, so it is simply deleted (js/storagemove.js removes the even older
// localStorage entries pinn.geburtstage.*)
const BDAY_IDB_NAME = 'pinn-birthdays';
try { if (window.indexedDB) indexedDB.deleteDatabase('pinn-geburtstage'); } catch (e) { /* no storage */ }
const BDAY_IDB_STORE = 'cache';
function bdayIdbDo(mode, fn) {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB not available')); return; }
    const req = indexedDB.open(BDAY_IDB_NAME, 1);
    req.onupgradeneeded = () => { try { req.result.createObjectStore(BDAY_IDB_STORE); } catch (e) { /* exists */ } };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction(BDAY_IDB_STORE, mode);
        let result;
        const r = fn(tx.objectStore(BDAY_IDB_STORE));
        if (r) r.onsuccess = () => { result = r.result; };
        tx.oncomplete = () => { db.close(); resolve(result); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      } catch (e) { db.close(); reject(e); }
    };
  });
}
function bdayCacheRead(key) { return bdayIdbDo('readonly', s => s.get(key)).catch(() => null); }
function writeBirthdayCache() {
  const k = birthdayCacheKey();
  if (!k) return;
  bdayIdbDo('readwrite', s => s.put(birthdayData, k)).catch(() => { /* no storage - not needed */ });
}
function isLeapYear(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
function birthdayInYear(y, m, d) {
  if (m === 2 && d === 29 && !isLeapYear(y)) return new Date(y, 1, 28);
  return new Date(y, m - 1, d);
}
// Birthdays from today up to "days" days ahead, next one first
function upcomingBirthdays(days) {
  if (!birthdayData || !birthdayData.configured || !Array.isArray(birthdayData.list)) return [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const out = [];
  birthdayData.list.forEach(b => {
    let next = birthdayInYear(today.getFullYear(), b.m, b.d);
    if (next < today) next = birthdayInYear(today.getFullYear() + 1, b.m, b.d);
    const diff = Math.round((next - today) / 86400000);
    if (diff <= days) out.push({ ...b, next, diff, age: b.y ? next.getFullYear() - b.y : null });
  });
  return out.sort((a, b) => (a.diff - b.diff) || a.n.localeCompare(b.n, 'de'));
}
// Short, stable key per contact (name + day + month) - for the list of hidden birthdays
function bdayKey(b) {
  const str = `${b.n}|${b.m}|${b.d}`;
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = (((h << 5) + h) + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
// The server stores at most 30 texts of 300 characters per design value - so the keys are bundled
function bdayPackHidden(set = overviewBdayHidden) {
  const out = [];
  let cur = '';
  [...(set || [])].forEach(k => {
    if (cur && cur.length + k.length + 1 > 290) { out.push(cur); cur = ''; }
    cur += (cur ? ',' : '') + k;
  });
  if (cur) out.push(cur);
  return out.slice(0, 30);
}
function bdayUnpackHidden(v) {
  const set = new Set();
  (Array.isArray(v) ? v : []).forEach(x => String(x).split(',').forEach(k => {
    k = k.trim();
    if (/^[0-9a-z]{1,8}$/.test(k)) set.add(k);
  }));
  return set;
}
function isBirthdayHidden(b) { return !!overviewBdayHidden && overviewBdayHidden.has(bdayKey(b)); }
function visibleUpcomingBirthdays(days) { return upcomingBirthdays(days).filter(b => !isBirthdayHidden(b)); }
function hideBirthday(key) {
  if (!key) return;
  const wrap = document.querySelector(`#birthdayTileBody .ov-bday-swipe[data-bday-key="${key}"]`);
  const finish = () => {
    if (!overviewBdayHidden) overviewBdayHidden = new Set();
    overviewBdayHidden.add(key);
    saveOverviewPrefs();
  };
  if (!wrap) { finish(); return; }
  wrap.classList.add('is-gone');
  setTimeout(finish, 230);
}

function birthdayWhenText(diff) {
  if (diff === 0) return tk('common.today') + ' 🎉';
  if (diff === 1) return tk('overview.tomorrow');
  return tk('lists.when.inDays', { n: diff });
}
function renderBirthdayTile() {
  const body = document.getElementById('birthdayTileBody');
  const range = document.getElementById('birthdayTileRange');
  if (!body || !range) return;
  range.textContent = tk('overview.bday.nextDays', { n: overviewBdayDays });
  if (!birthdayData.loaded) {
    body.innerHTML = '<p class="text-sm text-ink/40 italic">' + escapeHtml(tk('overview.bday.loading')) + '</p>';
    return;
  }
  if (!birthdayData.configured) {
    body.innerHTML = '<p class="text-sm text-ink/40 italic">' + escapeHtml(tk('overview.bday.setup')) + '</p>';
    return;
  }
  const list = visibleUpcomingBirthdays(overviewBdayDays);
  if (!list.length) {
    body.innerHTML = `<p class="text-sm text-ink/40 italic">${birthdayData.error && !birthdayData.list.length
      ? escapeHtml(tk('overview.bday.loadFailed'))
      : escapeHtml(tk('overview.bday.none', { n: overviewBdayDays }))}</p>`;
    return;
  }
  const limit = birthdayTileExpanded ? list.length : 4;
  const rows = list.slice(0, limit).map(b => {
    const month = b.next.toLocaleDateString(sysLocale(), { month: 'short' }).replace('.', '');
    const weekday = b.next.toLocaleDateString(sysLocale(), { weekday: 'long' });
    const sub = [weekday, b.age ? tk('famTile.turns', { n: b.age }) : ''].filter(Boolean).join(' · ');
    const key = bdayKey(b);
    return `
      <div class="ov-bday-swipe" data-bday-key="${key}">
        <button type="button" class="ov-bday-action" data-bday-hide="${key}">${escapeHtml(tk('overview.hide'))}</button>
        <div class="ov-bday-row${b.diff === 0 ? ' is-today' : ''}">
          <div class="ov-bday-date"><b>${b.next.getDate()}</b><span>${escapeHtml(month)}</span></div>
          <div class="ov-bday-text">
            <div class="ov-bday-name">${escapeHtml(b.n)}</div>
            <div class="ov-bday-sub">${escapeHtml(sub)}</div>
          </div>
          <div class="ov-bday-when">${birthdayWhenText(b.diff)}</div>
          <button type="button" class="ov-bday-x" data-bday-hide="${key}" aria-label="${escapeHtml(tk('overview.bday.hideAria'))}" title="${escapeHtml(tk('overview.hide'))}">×</button>
        </div>
      </div>`;
  }).join('');
  const more = list.length > 4
    ? `<button type="button" class="ov-bday-more" data-bday-more="1">${escapeHtml(birthdayTileExpanded ? tk('maint.showLess') : tk('famTile.moreN', { n: list.length - limit }))}</button>`
    : '';
  body.innerHTML = `<div class="ov-bday-list">${rows}${more}</div>`;
}
document.getElementById('birthdayTileBody').addEventListener('click', (e) => {
  const hide = e.target.closest('[data-bday-hide]');
  if (hide) { hideBirthday(hide.dataset.bdayHide); return; }
  if (!e.target.closest('[data-bday-more]')) return;
  birthdayTileExpanded = !birthdayTileExpanded;
  renderBirthdayTile();
});

// Like on the iPhone: swipe a row to the left -> „Ausblenden“ appears; swiping far hides it directly.
// Used by the birthday tile and (since 1.118) by the contracts tile: rows are .ov-bday-swipe with data-bday-key.
function attachOverviewSwipe(box, hideFn) {
  if (!box) return;
  const OPEN = 104;
  let row = null, wrap = null, sx = 0, sy = 0, base = 0, dx = 0, dir = null;
  const closeAll = (except) => box.querySelectorAll('.ov-bday-swipe.is-open').forEach(w => {
    if (w === except) return;
    w.classList.remove('is-open');
    const r = w.querySelector('.ov-bday-row');
    if (r) r.style.transform = '';
  });
  box.addEventListener('touchstart', (e) => {
    const r = e.target.closest('.ov-bday-row');
    if (!r || e.touches.length !== 1 || e.target.closest('[data-bday-hide],[data-vt-hide]')) { row = null; return; }
    row = r; wrap = r.parentElement;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; dir = null;
    base = wrap.classList.contains('is-open') ? -OPEN : 0;
    closeAll(wrap);
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (!row) return;
    const mx = e.touches[0].clientX - sx, my = e.touches[0].clientY - sy;
    if (!dir) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      dir = Math.abs(mx) > Math.abs(my) ? 'h' : 'v';
    }
    if (dir !== 'h') return;
    dx = mx;
    wrap.classList.add('is-moving');
    row.style.transition = 'none';
    row.style.transform = `translateX(${Math.min(0, base + mx)}px)`;
  }, { passive: true });
  const end = () => {
    if (!row) return;
    const r = row, w = wrap;
    row = null;
    r.style.transition = '';
    if (dir !== 'h') return;
    // "Hide" stays visible until the row has slid back (transition .2s)
    setTimeout(() => w.classList.remove('is-moving'), 220);
    const x = Math.min(0, base + dx);
    if (x < -w.offsetWidth * 0.55) {
      r.style.transform = `translateX(-${w.offsetWidth}px)`;
      hideFn(w.dataset.bdayKey);
    } else if (x < -OPEN / 2) {
      w.classList.add('is-open');
      r.style.transform = `translateX(-${OPEN}px)`;
    } else {
      w.classList.remove('is-open');
      r.style.transform = '';
    }
  };
  box.addEventListener('touchend', end);
  box.addEventListener('touchcancel', end);
  document.addEventListener('touchstart', (e) => { if (!box.contains(e.target)) closeAll(null); }, { passive: true });
}
attachOverviewSwipe(document.getElementById('birthdayTileBody'), hideBirthday);

// Loads the birthdays of the own family (at most every 6 hours, otherwise from device storage)
async function loadBirthdays(force) {
  const u = currentUser();
  const key = birthdayCacheKey();
  if (!u || !key || isCurrentUserGuest()) {
    birthdayLoadedFor = null;
    birthdayData = emptyBirthdayData(true);
    refreshOverviewTiles();
    return;
  }
  if (birthdayLoadedFor !== key) {
    birthdayLoadedFor = key;
    birthdayLastFetch = 0;
    birthdayTileExpanded = false;
    const cached = await bdayCacheRead(key);
    if (birthdayLoadedFor !== key) return; // another profile was loaded in the meantime
    birthdayData = cached ? normalizeBirthdayData(cached) : emptyBirthdayData(false);
    refreshOverviewTiles();
    renderBirthdaySettingsStatus();
  }
  if (!navigator.onLine) return;
  const wait = birthdayData.loaded && !birthdayData.configured ? BIRTHDAY_RELOAD_EMPTY_MS : BIRTHDAY_RELOAD_MS;
  if (!force && Date.now() - birthdayLastFetch < wait) return;
  birthdayLastFetch = Date.now();
  try {
    const res = await apiFetch('/api/pinn/birthdays', { cache: 'no-store' });
    if (!res.ok) {
      if (!birthdayData.loaded) { birthdayData.loaded = true; refreshOverviewTiles(); }
      return; // e.g. server hook not installed yet
    }
    const body = await res.json().catch(() => null);
    if (!body || birthdayLoadedFor !== key) return;
    birthdayData = normalizeBirthdayData(body);
    writeBirthdayCache();
    refreshOverviewTiles();
    renderBirthdaySettingsStatus();
  } catch (e) { /* offline - device storage stays */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  loadBirthdays(false);
  refreshOverviewTiles(); // new day: update "Heute"/"Morgen"
});
window.addEventListener('online', () => loadBirthdays(false));

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('birthdays');
