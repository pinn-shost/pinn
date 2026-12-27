/* pinn. – js/calendaraccount.js
   Part of the pinn. web app (pb_public/index.html). Loaded as a classic <script>, no build step:
   all top-level functions and variables share one global scope with the inline script in
   index.html and the other files in js/. Load order matters – see index.html.
   Loaded first of the files in js/, right before js/finance.js (js/outlook.js stays last and
   starts the app with bootApp()).

   Contents (moved from index.html in 1.59.0; since 1.113.1 every text comes from a text key via tk(),
   see pb_public/i18n/ – names of German federal states via homeStateLabel() in js/holidays.js):
   - Settings → Home (Zuhause) – the family's address with suggestions, taking over the old weather
     location, own location on request, public holidays & school holidays (home…)
   - Settings → Calendar → waste calendar (Müllkalender) – search by place/street, link or file,
     waste types, refresh and remove (muell…)
   - Google Calendar (Android) – connect/remove, return from the Google sign-in (googleReturnFromUrl,
     called by bootApp in js/appstart.js)
   - Apple calendar account – Apple ID and app-specific password of the family, status of iCloud and
     Google, calendar selection with colours and the task calendar, full resync (appleCalendarModal,
     openCalendarModal, triggerFullCalendarResync)
   - Settings → Calendar (add calendar) – own iCloud/Google accounts per profile, calendars „Für mich“
     or „Familie“, calendars only on the pinn. server, the form „Kalender hinzufügen“ /
     „Kalender bearbeiten“ (pinnCal…, openPinnCalModal, pinnCalGoogleReturn)
   67 functions and 25 variables. index.html only calls these functions later (when the user acts or from
   bootApp), never while it is still loading – that is why this file may come after the inline script.
   50 statements run while this file loads: they only attach event listeners to elements of the
   settings page and the calendar forms (including wireModalOutsideClick for #appleCalendarModal);
   no timers, no calls into other files in js/. */

/* ==========================================================
   Apple calendar account & calendar selection (settings)
   ========================================================== */
/* ---------- Settings → Home (Zuhause) ---------- */
var homeSugTimer = null;
var homeSugSeq = 0;
var homeSugHits = [];

function homeSetStatus(text, err) {
  const el = document.getElementById('homeStatus');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('err', !!err);
}
function renderHomeSettings() {
  const card = document.getElementById('homeCard');
  if (!card) return;
  const guest = isCurrentUserGuest();
  const canEdit = homeCanEdit && !guest && !homeServerMissing;
  if (homeServerMissing) {
    card.innerHTML = `<div class="home-card-title">${escapeHtml(tk('settings.home.serverMissing'))}</div><div class="home-card-sub">${escapeHtml(tk('settings.home.serverMissingText'))}</div>`;
  } else if (homeInfo) {
    const sun = homeSunLine();
    card.innerHTML = `<div class="home-card-title">🏠 ${escapeHtml(homeInfo.title || tk('settings.home.title'))}</div>
      <div class="home-card-sub">${escapeHtml([homeInfo.addition, homeInfo.stateName && !String(homeInfo.addition || '').includes(homeInfo.stateName) ? homeStateLabel(homeInfo.state) || homeInfo.stateName : ''].filter(Boolean).join(' · '))}</div>
      ${sun ? `<div class="home-card-sun">${tk('settings.home.sunToday', { sun })}</div>` : ''}`;
  } else {
    card.innerHTML = `<div class="home-card-title">${escapeHtml(tk('settings.home.notSet'))}</div>
      <div class="home-card-sub">${escapeHtml(canEdit ? tk('settings.home.notSetEdit') : tk('settings.home.notSetAdmin'))}</div>`;
  }
  document.getElementById('homeEditBox').classList.toggle('hidden', !canEdit);
  const input = document.getElementById('homeAddressInput');
  input.placeholder = homeInfo ? tk('settings.home.newAddress') : tk('settings.home.addressPlaceholder');
  document.getElementById('homeRemoveBtn').classList.toggle('hidden', !homeInfo);
  // Take over the previous weather location once
  const mig = document.getElementById('homeMigrateBtn');
  const wl = weatherLocation;
  const canMigrate = !homeInfo && wl && wl.lat != null && wl.lon != null;
  mig.classList.toggle('hidden', !canMigrate);
  if (canMigrate) mig.textContent = tk('settings.home.migrateWeather') + (wl.label ? ' (' + wl.label + ')' : '');

  const sel = document.getElementById('homeStateSelect');
  const bl = homeState();
  sel.innerHTML = `<option value="">– ${escapeHtml(bl ? tk('settings.holidays.stateNone') : tk('settings.holidays.statePick'))} –</option>` +
    Object.keys(HOME_COUNTRIES).map(k => `<option value="${k}"${k === bl ? ' selected' : ''}>${escapeHtml(homeStateLabel(k))}</option>`).join('');
  sel.disabled = !canEdit;
  const o = homeOptions || {};
  const hol = document.getElementById('homeShowHolidays');
  const sch = document.getElementById('homeShowSchool');
  hol.checked = o.holidays !== false;
  sch.checked = o.schoolHolidays !== false;
  // Public holidays & school holidays live under Settings → Calendar and need the family's home
  const calOk = !!homeInfo && !homeServerMissing;
  sel.disabled = hol.disabled = sch.disabled = !canEdit || !calOk;
  document.getElementById('homeCalOptions').classList.toggle('set-disabled', !calOk);
  const hint = document.getElementById('homeCalHint');
  if (homeServerMissing) {
    hint.className = 'set-hint';
    hint.innerHTML = `<span>⚠️</span><span>${escapeHtml(tk('settings.holidays.serverMissing'))}</span>`;
  } else if (!calOk) {
    hint.className = 'set-hint';
    hint.innerHTML = `<span>🏠</span><span>${canEdit ? tk('settings.holidays.needHomeEdit') : tk('settings.holidays.needHomeAdmin')}</span>${canEdit ? `<button type="button" class="set-hint-btn" data-open-home>${escapeHtml(tk('settings.holidays.setHome'))}</button>` : ''}`;
  } else {
    hint.className = 'set-hint ok';
    const stateName = homeInfo.state ? homeStateLabel(homeInfo.state) : homeInfo.stateName;
    hint.innerHTML = `<span>🏠</span><span>${escapeHtml(stateName ? tk('settings.holidays.basedOnHomeState', { state: stateName }) : tk('settings.holidays.basedOnHome'))}</span>`;
  }
  try { renderWasteSettings(); } catch (e) { /* waste calendar not built yet */ }
}
function homeSetCalStatus(text, err) {
  const el = document.getElementById('homeCalStatus');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('err', !!err);
}
// "Set home" in the calendar section: open the home section and scroll to it
document.getElementById('homeCalHint').addEventListener('click', (ev) => {
  if (!ev.target.closest('[data-open-home]')) return;
  const det = document.getElementById('homeSettingsAccordion');
  if (!det) return;
  det.open = true;
  setTimeout(() => {
    try { det.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { det.scrollIntoView(); }
    const inp = document.getElementById('homeAddressInput');
    if (inp && !document.getElementById('homeEditBox').classList.contains('hidden') && !window.matchMedia('(pointer: coarse)').matches) inp.focus({ preventScroll: true });
  }, 60);
});
function homeRenderSuggestions(list, msg) {
  const box = document.getElementById('homeSuggest');
  if (!box) return;
  homeSugHits = Array.isArray(list) ? list : [];
  if (msg) { box.innerHTML = `<p class="home-sug-msg">${escapeHtml(msg)}</p>`; return; }
  if (!homeSugHits.length) { box.innerHTML = ''; return; }
  // Best match at the bottom, right above the input field (stays visible above the keyboard)
  box.innerHTML = homeSugHits.slice().reverse().map(h => {
    const i = homeSugHits.indexOf(h);
    return `<button type="button" class="home-sug-row" role="option" data-homehit="${i}">
      <span>📍</span><span class="min-w-0"><b>${escapeHtml(h.title)}</b><span class="home-sug-z">${escapeHtml(h.addition || '')}</span></span>
    </button>`;
  }).join('');
}
async function homeSearch(q) {
  const seq = ++homeSugSeq;
  try {
    const res = await apiFetch('/api/pinn/residence/search?q=' + encodeURIComponent(q), { cache: 'no-store' });
    if (seq !== homeSugSeq) return;
    if (res.status === 404) { homeRenderSuggestions([], tk('settings.home.serverPartMissing')); return; }
    const body = await res.json().catch(() => ({}));
    if (seq !== homeSugSeq) return;
    const list = Array.isArray(body.results) ? body.results : [];
    homeRenderSuggestions(list, list.length ? '' : (body.error || tk('settings.home.noMatch')));
  } catch (e) {
    if (seq === homeSugSeq) homeRenderSuggestions([], tk('settings.home.searchOffline'));
  }
}
async function homeSave(hit) {
  homeSetStatus(tk('common.saving'));
  try {
    const res = await apiFetch('/api/pinn/residence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(hit) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw new Error(body.error || tk('common.saveFailed'));
    document.getElementById('homeAddressInput').value = '';
    homeRenderSuggestions([]);
    homeApply(body, outboxFamily());
    const z = body.home;
    homeSetStatus(z && z.country === 'DE' && !z.state ? tk('settings.home.savedPickState') : tk('common.savedCheck'));
    hcLoadSchoolHolidays(true);
  } catch (e) {
    homeSetStatus(navigator.onLine === false ? tk('settings.home.offline') : e.message, true);
  }
}
async function homeSetOptions(patch) {
  homeSetCalStatus(tk('common.saving'));
  try {
    const res = await apiFetch('/api/pinn/residence/options', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw new Error(body.error || tk('common.saveFailed'));
    homeApply(body, outboxFamily());
    homeSetCalStatus(tk('common.savedCheck'));
    if (patch.state !== undefined || patch.schoolHolidays) hcLoadSchoolHolidays(true);
  } catch (e) {
    homeSetCalStatus(navigator.onLine === false ? tk('common.noNas') : e.message, true);
    renderHomeSettings();
  }
}
async function homeFromCoords(lat, lon, fallbackTitle) {
  homeSetStatus(tk('settings.home.resolving'));
  let hit = null;
  try {
    const res = await apiFetch(`/api/pinn/residence/address?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`, { cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    hit = Array.isArray(body.results) && body.results[0] ? body.results[0] : null;
  } catch (e) { hit = null; }
  const data = hit || { lat, lon, title: fallbackTitle || tk('settings.home.title'), addition: '' };
  const label = [data.title, data.addition].filter(Boolean).join(', ');
  homeSetStatus('');
  if (!confirm(tk('settings.home.confirmUse') + '\n\n' + label)) return;
  await homeSave(data);
}

document.getElementById('homeAddressInput').addEventListener('input', (ev) => {
  const q = ev.target.value.trim();
  clearTimeout(homeSugTimer);
  homeSetStatus('');
  if (q.length < 3) { homeSugSeq++; homeRenderSuggestions([]); return; }
  homeSugTimer = setTimeout(() => homeSearch(q), 350);
});
document.getElementById('homeAddressInput').addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  if (homeSugHits.length) homeSave(homeSugHits[0]);
  else { const q = ev.target.value.trim(); if (q.length >= 3) homeSearch(q); }
});
document.getElementById('homeSuggest').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-homehit]');
  if (!btn) return;
  const hit = homeSugHits[Number(btn.dataset.homehit)];
  if (hit) homeSave(hit);
});
document.getElementById('homeUseLocationBtn').addEventListener('click', () => {
  // Only here – once and on request – the device asks for the location
  if (!navigator.geolocation) { homeSetStatus(tk('settings.home.noGeo'), true); return; }
  const btn = document.getElementById('homeUseLocationBtn');
  btn.disabled = true;
  homeSetStatus(tk('settings.home.locating'));
  navigator.geolocation.getCurrentPosition(
    (pos) => { btn.disabled = false; homeFromCoords(pos.coords.latitude, pos.coords.longitude, tk('settings.home.title')); },
    () => { btn.disabled = false; homeSetStatus(tk('settings.home.geoDenied'), true); },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
});
document.getElementById('homeMigrateBtn').addEventListener('click', () => {
  const wl = weatherLocation;
  if (wl && wl.lat != null && wl.lon != null) homeFromCoords(wl.lat, wl.lon, wl.label || tk('settings.home.title'));
});
document.getElementById('homeRemoveBtn').addEventListener('click', async () => {
  if (!confirm(tk('settings.home.confirmRemove'))) return;
  homeSetStatus(tk('common.removing'));
  try {
    const res = await apiFetch('/api/pinn/residence/remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw new Error(body.error || tk('common.removeFailed'));
    homeApply(body, outboxFamily());
    homeSetStatus(tk('common.removed'));
  } catch (e) {
    homeSetStatus(e.message, true);
  }
});

/* ---------- Settings → Calendar → waste calendar (Müllkalender) ---------- */
var wasteManualMode = false;
var wasteBusy = false;
var wasteHits = [];
var wasteProgressTimer = null;

// The server answers with German texts; show them in the app language (unknown texts stay as they are)
var WASTE_ERR_MAP = [
  [/^Das ist keine Kalenderdatei/, 'notIcs'], [/^Ungültiger oder nicht erlaubter Link/, 'badLink'],
  [/^Der Server des Entsorgers ist nicht erreichbar \((.*)\)\.?$/, 'unreachable', ['err']],
  [/^Unter diesem Link gibt es/, 'gone'], [/^Der Server des Entsorgers antwortet mit Status (\d+)/, 'status', ['code']],
  [/^Die Datei war leer/, 'empty'], [/^Die Datei ist zu groß/, 'tooBig'], [/^In der Datei stehen keine aktuellen/, 'noDates'],
  [/^Dein Profil gehört zu keiner Familie/, 'noFamily'], [/^Nur Admins der Familie/, 'adminOnly'],
  [/^Es ist noch kein Müllkalender/, 'notSetUp'], [/^Dieser Müllkalender stammt aus einer Datei/, 'fromFile'],
  [/^Gerade erst aktualisiert/, 'justUpdated'], [/^Die KI ist auf dem Server nicht eingerichtet \(PINN/, 'aiMissing'],
  [/^Die KI ist auf dem Server nicht eingerichtet/, 'aiOff'], [/^Der Gemini-Schlüssel/, 'aiKeyInvalid'],
  [/^Das kostenlose Gemini-Kontingent/, 'quota'], [/^Google Gemini ist gerade überlastet/, 'busy'],
  [/^Die KI-Suche hat nicht geklappt \((.*)\)\.?$/, 'aiFailed', ['err']],
  [/^Bitte mindestens den Ort oder die Postleitzahl/, 'needAddr'], [/^Die Suche läuft schon/, 'searchRunning'],
  [/^Nicht erlaubt\.?$/, 'denied'],
];
function wasteErrText(msg) {
  // messages of the server since 2.0.0 (English) – translated like apiFetch does; the German ones stay for older stored errors
  const m = typeof serverMessageText === 'function' ? serverMessageText(String(msg == null ? '' : msg)) : String(msg == null ? '' : msg);
  for (const r of WASTE_ERR_MAP) {
    const x = r[0].exec(m);
    if (!x) continue;
    const vars = {};
    (r[2] || []).forEach((n, i) => { vars[n] = x[i + 1]; });
    return tk('settings.waste.err.' + r[1], vars);
  }
  return m;
}
function wasteSetStatus(text, err) {
  const el = document.getElementById('wasteStatus');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('err', !!err);
}
function wasteFmtShort(d) {
  try { return new Date(d + 'T00:00:00').toLocaleDateString(sysLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' }); }
  catch (e) { return d; }
}
function wasteFmtLong(d) { return d ? hcFmtDate(d) : ''; }
function wasteHomeAddress() {
  if (!homeInfo) return '';
  const placePart = [homeInfo.postcode, homeInfo.city].filter(Boolean).join(' ');
  const title = homeInfo.title || '';
  return [title, placePart && !title.includes(placePart) ? placePart : ''].filter(Boolean).join(', ');
}
function wasteKindColorFrom(name, kinds) {
  const a = Array.isArray(kinds) ? kinds.find(y => y.name === name) : null;
  return (a && a.color) || wasteKindColor(name);
}
function renderWasteSettings() {
  const box = document.getElementById('wasteSettings');
  if (!box) return;
  const guest = isCurrentUserGuest();
  const canEdit = wasteCanEdit && !guest && !wasteServerMissing;
  const k = wasteData && wasteData.calendar ? wasteData.calendar : null;

  // Hint
  const hint = document.getElementById('wasteHint');
  if (wasteServerMissing) {
    hint.className = 'set-hint';
    hint.innerHTML = `<span>⚠️</span><span>${escapeHtml(tk('settings.waste.serverMissing'))}</span>`;
  } else if (!k && !canEdit) {
    hint.className = 'set-hint';
    hint.innerHTML = `<span>🗑️</span><span>${escapeHtml(tk('settings.waste.notSetAdmin'))}</span>`;
  } else if (canEdit && !wasteAi) {
    hint.className = 'set-hint';
    hint.innerHTML = `<span>🤖</span><span>${escapeHtml(tk('settings.waste.noAi'))}</span>`;
  } else {
    hint.className = 'set-hint hidden';
    hint.innerHTML = '';
  }

  // Current calendar
  const card = document.getElementById('wasteCard');
  card.classList.toggle('hidden', !k);
  document.getElementById('wasteOptions').classList.toggle('hidden', !k);
  if (k) {
    const q = k.source || {};
    const today = isoDate(new Date());
    const next = (wasteData.events || []).filter(x => x.d >= today && !(k.hidden || []).includes(x.t)).slice(0, 3);
    const sourceLine = q.kind === 'file' || q.kind === 'datei'
      ? escapeHtml(q.fileName ? tk('settings.waste.fromFileNamed', { name: q.fileName }) : tk('settings.waste.fromFile'))
      : escapeHtml(k.checked ? tk('settings.waste.autoWeeklyChecked', { date: new Date(k.checked).toLocaleDateString(sysLocale()) }) : tk('settings.waste.autoWeekly'));
    const soon = k.until && k.until < addDaysToDateStr(today, 30);
    card.innerHTML = `<div class="home-card-title">🗑️ ${escapeHtml(i18nT(q.title) || tk('settings.waste.title'))}</div>
      <div class="home-card-sub">${escapeHtml([q.provider, q.address].filter(Boolean).join(' · '))}</div>
      <div class="home-card-sub">${escapeHtml(k.count ? tk('settings.waste.upcomingUntil', { n: k.count, date: wasteFmtLong(k.until) }) : tk('settings.waste.noUpcoming'))}</div>
      ${next.length ? `<div class="waste-hit-dates">${next.map(x => `<span><i style="background:${escapeHtml(wasteKindColor(x.t))}"></i>${escapeHtml(wasteFmtShort(x.d))} – ${escapeHtml(x.t)}</span>`).join('')}</div>` : ''}
      <div class="home-card-sub" style="margin-top:0.45rem">${sourceLine}</div>
      ${k.error ? `<div class="waste-err" style="margin-top:0.3rem">${escapeHtml(tk('settings.waste.lastCheckFailed', { error: wasteErrText(k.error) }))}</div>` : ''}
      ${soon ? `<div class="waste-err" style="margin-top:0.3rem">${escapeHtml(tk('settings.waste.endsSoon', { date: wasteFmtLong(k.until) }))}</div>` : ''}`;
    const tog = document.getElementById('wasteShowToggle');
    tog.checked = k.show !== false;
    tog.disabled = !canEdit;
    const hidden = Array.isArray(k.hidden) ? k.hidden : [];
    document.getElementById('wasteTypes').innerHTML = (k.kinds || []).map((a, i) =>
      `<button type="button" class="waste-type${hidden.includes(a.name) ? ' off' : ''}" data-waste-kind="${i}"${canEdit ? '' : ' disabled'} aria-pressed="${hidden.includes(a.name) ? 'false' : 'true'}" title="${canEdit ? escapeHtml(tk('settings.waste.tapToToggle')) : ''}"><i style="background:${escapeHtml(a.color || '#7A6F5A')}"></i>${escapeHtml(a.name)}</button>`).join('');
    document.getElementById('wasteCardBtns').classList.toggle('hidden', !canEdit);
    document.getElementById('wasteRefreshBtn').classList.toggle('hidden', q.kind !== 'link');
  }

  // Search / link / file (admins only)
  const edit = document.getElementById('wasteEditBox');
  edit.classList.toggle('hidden', !canEdit);
  if (!canEdit) return;
  document.getElementById('wasteEditTitle').textContent = k ? tk('settings.waste.searchOther') : tk('settings.waste.search');
  const homeAdr = wasteHomeAddress();
  const useHome = !!homeAdr && !wasteManualMode;
  const line = document.getElementById('wasteHomeLine');
  line.classList.toggle('hidden', !useHome);
  if (useHome) line.innerHTML = `<span>🏠</span><span class="min-w-0"><b class="font-medium">${escapeHtml(homeAdr)}</b><small>${escapeHtml(tk('settings.waste.searchForHome'))}</small></span>`;
  document.getElementById('wasteManualBox').classList.toggle('hidden', useHome || !wasteAi);
  const daily = document.getElementById('wasteManualToggle');
  daily.classList.toggle('hidden', !homeAdr || !wasteAi);
  daily.textContent = wasteManualMode ? tk('settings.waste.useHome') : tk('settings.waste.otherAddress');
  document.getElementById('wasteSearchBtn').classList.toggle('hidden', !wasteAi);
  document.getElementById('wasteSearchBtn').disabled = wasteBusy;
  if (!homeAdr && wasteAi) document.getElementById('wastePlaceInput').placeholder = tk('settings.waste.placeNoHome');
  else document.getElementById('wastePlaceInput').placeholder = tk('settings.waste.place');
  if (!wasteAi) document.getElementById('wasteManualDetails').open = true;
}

function wasteStartProgress() {
  const box = document.getElementById('wasteProgress');
  const txt = document.getElementById('wasteProgressText');
  const steps = [tk('settings.waste.progressCollector'), tk('settings.waste.progressLink'), tk('settings.waste.progressPages'), tk('settings.waste.progressCheck'), tk('settings.waste.progressLong')];
  let i = 0;
  txt.textContent = steps[0];
  box.classList.remove('hidden');
  clearInterval(wasteProgressTimer);
  wasteProgressTimer = setInterval(() => { i = Math.min(i + 1, steps.length - 1); txt.textContent = steps[i]; }, 15000);
}
function wasteStopProgress() {
  clearInterval(wasteProgressTimer);
  wasteProgressTimer = null;
  document.getElementById('wasteProgress').classList.add('hidden');
}
function wasteRenderResults(body) {
  const box = document.getElementById('wasteResults');
  wasteHits = Array.isArray(body && body.results) ? body.results : [];
  const pages = Array.isArray(body && body.pages) ? body.pages : [];
  let html = '';
  wasteHits.forEach((h, i) => {
    const kinds = Array.isArray(h.kinds) ? h.kinds : [];
    const dates = (h.next || []).map(x => `<span><i style="background:${escapeHtml(wasteKindColorFrom(x.t, kinds))}"></i>${escapeHtml(wasteFmtShort(x.d))} – ${escapeHtml(x.t)}</span>`).join('');
    html += `<div class="waste-hit">
      <div class="waste-hit-head">
        <div class="min-w-0">
          <div class="waste-hit-title">${escapeHtml(h.title || tk('settings.waste.wasteCalendar'))}</div>
          <div class="waste-hit-sub">${escapeHtml(h.provider || '')} · ${escapeHtml(tk('settings.waste.datesUntil', { n: h.count, date: wasteFmtLong(h.until) }))}</div>
          <div class="waste-hit-sub">${escapeHtml(kinds.map(a => a.name).join(', '))}</div>
        </div>
        <button type="button" class="waste-take" data-waste-take="${i}">${escapeHtml(tk('common.apply'))}</button>
      </div>
      ${dates ? `<div class="waste-hit-dates">${dates}</div>` : ''}
    </div>`;
  });
  if (!wasteHits.length || pages.length) {
    html += `<div class="waste-pages">
      <p>${wasteHits.length ? escapeHtml(tk('settings.waste.morePages')) : (body && body.company ? tk('settings.waste.noFileCollector', { name: escapeHtml(body.company) }) : escapeHtml(tk('settings.waste.noFile'))) + (pages.length ? ' ' + escapeHtml(tk('settings.waste.pagesHere')) : '')}</p>
      ${body && body.hint && !wasteHits.length ? `<p>${escapeHtml(body.hint)}</p>` : ''}
      ${pages.map(s => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title || s.url)}<small>${escapeHtml(s.url)}</small></a>`).join('')}
      ${!wasteHits.length ? `<p>${escapeHtml(tk('settings.waste.pagesHow'))}</p>` : ''}
    </div>`;
  }
  box.innerHTML = html;
  if (!wasteHits.length) document.getElementById('wasteManualDetails').open = true;
}
async function wastePost(path, data) {
  const res = await apiFetch('/api/pinn/waste/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data || {}) });
  if (res.status === 404) throw new Error(tk('settings.waste.serverPartMissing'));
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(wasteErrText(body.error) || tk('common.failed'));
  return body;
}
function wasteConfirmReplace() {
  const k = wasteData && wasteData.calendar;
  if (!k) return true;
  return confirm(tk('settings.waste.confirmReplace', { title: (k.source && i18nT(k.source.title)) || tk('settings.waste.title') }));
}
function wasteOfflineMsg(e) {
  return navigator.onLine === false ? tk('settings.waste.offline') : e.message;
}
function wasteDoneMsg(body) {
  const k = body && body.calendar;
  return k ? tk('settings.waste.applied', { n: k.count }) : tk('common.savedCheck');
}
async function wasteSearch() {
  if (wasteBusy) return;
  const homeAdr = wasteHomeAddress();
  let data;
  if (homeAdr && !wasteManualMode) {
    data = { home: true, address: homeAdr, postcode: homeInfo.postcode || '', city: homeInfo.city || '' };
  } else {
    const street = document.getElementById('wasteStreetInput').value.trim();
    const place = document.getElementById('wastePlaceInput').value.trim();
    if (place.length < 2) { wasteSetStatus(tk('settings.waste.needPlace'), true); document.getElementById('wastePlaceInput').focus(); return; }
    data = { address: [street, place].filter(Boolean).join(', ') };
  }
  wasteBusy = true;
  document.getElementById('wasteResults').innerHTML = '';
  wasteSetStatus('');
  renderWasteSettings();
  wasteStartProgress();
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 160000) : null;
  try {
    data.language = window.PINN_I18N ? PINN_I18N.current : ''; // the AI writes its note in the app language
    const res = await apiFetch('/api/pinn/waste/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: ctrl ? ctrl.signal : undefined });
    if (res.status === 404) throw new Error(tk('settings.waste.serverPartMissing'));
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw new Error(body.error || tk('settings.waste.searchFailed'));
    wasteRenderResults(body);
    wasteSetStatus(body.results && body.results.length ? tk('settings.waste.found', { n: body.results.length }) : '');
  } catch (e) {
    wasteSetStatus(e && e.name === 'AbortError' ? tk('settings.waste.searchTimeout') : wasteOfflineMsg(e), true);
  } finally {
    if (timer) clearTimeout(timer);
    wasteStopProgress();
    wasteBusy = false;
    renderWasteSettings();
  }
}
async function wasteTake(hit, btn) {
  if (!hit || !wasteConfirmReplace()) return;
  if (btn) { btn.disabled = true; btn.textContent = tk('common.loading'); }
  wasteSetStatus(tk('settings.waste.downloading'));
  try {
    const body = await wastePost('apply', { url: hit.url, provider: hit.provider || '', title: hit.title || '', address: wasteManualMode ? '' : wasteHomeAddress() });
    wasteApply(body, outboxFamily());
    document.getElementById('wasteResults').innerHTML = '';
    wasteHits = [];
    wasteSetStatus(wasteDoneMsg(body));
  } catch (e) {
    wasteSetStatus(wasteOfflineMsg(e), true);
    if (btn) { btn.disabled = false; btn.textContent = tk('common.apply'); }
  }
}
async function wasteSetOptions(patch) {
  wasteSetStatus(tk('common.saving'));
  try {
    const body = await wastePost('options', patch);
    wasteApply(body, outboxFamily());
    wasteSetStatus(tk('common.savedCheck'));
  } catch (e) {
    wasteSetStatus(wasteOfflineMsg(e), true);
    renderWasteSettings();
  }
}

document.getElementById('wasteSearchBtn').addEventListener('click', () => wasteSearch());
document.getElementById('wastePlaceInput').addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  ev.target.blur();
  wasteSearch();
});
document.getElementById('wasteStreetInput').addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  document.getElementById('wastePlaceInput').focus();
});
document.getElementById('wasteManualToggle').addEventListener('click', () => {
  wasteManualMode = !wasteManualMode;
  renderWasteSettings();
  if (wasteManualMode && !window.matchMedia('(pointer: coarse)').matches) document.getElementById('wasteStreetInput').focus();
});
document.getElementById('wasteResults').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-waste-take]');
  if (!btn) return;
  wasteTake(wasteHits[Number(btn.dataset.wasteTake)], btn);
});
document.getElementById('wasteLinkBtn').addEventListener('click', async () => {
  const inp = document.getElementById('wasteLinkInput');
  const url = inp.value.trim();
  if (!/^(https?|webcals?):\/\//i.test(url)) { wasteSetStatus(tk('settings.waste.needLink'), true); return; }
  if (!wasteConfirmReplace()) return;
  const btn = document.getElementById('wasteLinkBtn');
  btn.disabled = true;
  wasteSetStatus(tk('settings.waste.downloadingCheck'));
  try {
    const body = await wastePost('apply', { url, address: wasteManualMode ? '' : wasteHomeAddress() });
    wasteApply(body, outboxFamily());
    inp.value = '';
    document.getElementById('wasteResults').innerHTML = '';
    document.getElementById('wasteManualDetails').open = false;
    wasteSetStatus(wasteDoneMsg(body));
  } catch (e) {
    wasteSetStatus(wasteOfflineMsg(e), true);
  } finally {
    btn.disabled = false;
  }
});
document.getElementById('wasteLinkInput').addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  document.getElementById('wasteLinkBtn').click();
});
document.getElementById('wasteFileBtn').addEventListener('click', () => document.getElementById('wasteFileInput').click());
document.getElementById('wasteFileInput').addEventListener('change', async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  if (file.size > 6 * 1024 * 1024) { wasteSetStatus(tk('settings.waste.fileTooBig'), true); return; }
  if (!wasteConfirmReplace()) return;
  wasteSetStatus(tk('settings.waste.checkingFile'));
  try {
    const text = await file.text();
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error(tk('settings.waste.notIcs'));
    const body = await wastePost('file', { name: file.name, text, address: wasteManualMode ? '' : wasteHomeAddress() });
    wasteApply(body, outboxFamily());
    document.getElementById('wasteResults').innerHTML = '';
    document.getElementById('wasteManualDetails').open = false;
    wasteSetStatus(wasteDoneMsg(body));
  } catch (e) {
    wasteSetStatus(wasteOfflineMsg(e), true);
  }
});
document.getElementById('wasteShowToggle').addEventListener('change', (ev) => wasteSetOptions({ show: ev.target.checked }));
document.getElementById('wasteTypes').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-waste-kind]');
  if (!btn || btn.disabled || !wasteData || !wasteData.calendar) return;
  const k = wasteData.calendar;
  const kind = (k.kinds || [])[Number(btn.dataset.wasteKind)];
  if (!kind) return;
  const hidden = Array.isArray(k.hidden) ? k.hidden.slice() : [];
  const i = hidden.indexOf(kind.name);
  if (i >= 0) hidden.splice(i, 1); else hidden.push(kind.name);
  wasteSetOptions({ hidden: hidden });
});
document.getElementById('wasteRefreshBtn').addEventListener('click', async () => {
  const btn = document.getElementById('wasteRefreshBtn');
  btn.disabled = true;
  wasteSetStatus(tk('settings.waste.querying'));
  try {
    const body = await wastePost('refresh', {});
    wasteApply(body, outboxFamily());
    wasteSetStatus(body.changed ? tk('settings.waste.newDates') : tk('settings.waste.upToDate'));
  } catch (e) {
    wasteSetStatus(wasteOfflineMsg(e), true);
    loadWaste(true);
  } finally {
    btn.disabled = false;
  }
});
document.getElementById('wasteRemoveBtn').addEventListener('click', async () => {
  if (!confirm(tk('settings.waste.confirmRemove'))) return;
  wasteSetStatus(tk('common.removing'));
  try {
    const body = await wastePost('remove', {});
    wasteApply(body, outboxFamily());
    wasteSetStatus(tk('common.removedCheck'));
  } catch (e) {
    wasteSetStatus(wasteOfflineMsg(e), true);
  }
});
document.getElementById('homeStateSelect').addEventListener('change', (ev) => homeSetOptions({ state: ev.target.value }));
document.getElementById('homeShowHolidays').addEventListener('change', (ev) => homeSetOptions({ holidays: ev.target.checked }));
document.getElementById('homeShowSchool').addEventListener('change', (ev) => homeSetOptions({ schoolHolidays: ev.target.checked }));

async function fetchAppleServerStatus() {
  try {
    const res = await apiFetch('/api/pinn/apple/status');
    if (res.status === 404) {
      appleServerStatus = { configured: false, account: '', hasAppleId: false, hasAppPassword: false, lastSync: null, canEdit: false, error: tk('calLink.appleHookMissing') };
    } else {
      appleServerStatus = await res.json();
    }
  } catch (err) {
    appleServerStatus = { configured: false, account: '', hasAppleId: false, hasAppPassword: false, lastSync: null, canEdit: false, error: tk('calLink.serverUnreachable') };
  }
  return appleServerStatus;
}

function appleStatusTexts(st) {
  if (!st) return { line: tk('calLink.statusLoading'), detail: '', ok: null };
  if (st.error && !st.canEdit) return { line: tk('calLink.statusUnavailable'), detail: st.error, ok: false };
  if (!st.configured) {
    if (st.error) return { line: tk('calLink.checkAppleId'), detail: st.error, ok: false };
    return {
      line: tk('calLink.notSetUp'),
      detail: st.canEdit ? tk('calLink.noAppleIdAdmin') : tk('calLink.noAppleId'),
      ok: false,
    };
  }
  let detail = '';
  const ls = st.lastSync;
  if (ls && ls.at) {
    const when = new Date(ls.at).toLocaleString(sysLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    detail = (ls.ok ? tk('calLink.lastSync', { when }) : tk('calLink.lastSyncFailed', { when })) + (ls.message ? ' – ' + ls.message : '');
  } else {
    detail = tk('calLink.noSyncYet');
  }
  return { line: tk('calLink.connectedAs', { account: st.account }), detail, ok: !(ls && ls.ok === false) };
}

function renderAppleStatusBox() {
  const t = appleStatusTexts(appleServerStatus);
  const lineEl = document.getElementById('appleCalStatusLine');
  const detailEl = document.getElementById('appleCalStatusDetail');
  const box = document.getElementById('appleCalStatusBox');
  if (!lineEl || !detailEl || !box) return;
  lineEl.textContent = t.line;
  detailEl.textContent = t.detail;
  lineEl.classList.toggle('text-red-600', t.ok === false);
  const loadBtn = document.getElementById('loadAppleCalendarsBtn');
  if (loadBtn) {
    const usable = calendarsUsable();
    loadBtn.disabled = !usable;
    loadBtn.classList.toggle('opacity-50', !usable);
    loadBtn.classList.toggle('hidden', !usable);
  }
  renderAppleCredForm();
  renderGoogleBox();
}

// Is any calendar account connected at all (iCloud and/or Google)?
function calendarsUsable() {
  return !!((appleServerStatus && appleServerStatus.configured) || (googleServerStatus && googleServerStatus.configured));
}

/* ---------- Google Calendar (Android) ---------- */
async function fetchGoogleServerStatus() {
  try {
    const res = await apiFetch('/api/pinn/google/status');
    if (res.status === 404) {
      googleServerStatus = { available: false, configured: false, account: '', error: '', redirectUri: '', lastSync: null, canEdit: false, missingHook: true };
    } else {
      googleServerStatus = await res.json();
    }
  } catch (err) {
    googleServerStatus = { available: false, configured: false, account: '', error: tk('calLink.serverUnreachable'), redirectUri: '', lastSync: null, canEdit: false };
  }
  return googleServerStatus;
}

function googleRedirectUri() {
  const st = googleServerStatus;
  return (st && st.redirectUri) || (location.origin + '/api/pinn/google/callback');
}

function googleStatusTexts(st) {
  if (!st) return { line: tk('calLink.statusLoading'), detail: '', ok: null };
  if (st.missingHook) return { line: tk('calLink.notAvailable'), detail: tk('calLink.googleHookMissing'), ok: false };
  if (!st.configured) {
    if (st.error && !st.canEdit && !st.available) return { line: tk('calLink.statusUnavailable'), detail: st.error, ok: false };
    if (!st.available) {
      return {
        line: tk('calLink.notSetUp'),
        detail: st.canEdit ? tk('calLink.googleMissingAdmin') : tk('calLink.googleMissing'),
        ok: null,
      };
    }
    return {
      line: tk('calLink.notConnected'),
      detail: st.canEdit ? tk('calLink.googleSignInHint') : tk('calLink.googleAdmin'),
      ok: null,
    };
  }
  if (st.error) return { line: tk('calLink.connectedAs', { account: st.account }), detail: st.error, ok: false };
  let detail = '';
  const ls = st.lastSync;
  if (ls && ls.at) {
    const when = new Date(ls.at).toLocaleString(sysLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    detail = (ls.ok ? tk('calLink.lastSync', { when }) : tk('calLink.lastSyncFailed', { when })) + (ls.message ? ' – ' + ls.message : '');
  } else {
    detail = tk('calLink.googlePick');
  }
  return { line: tk('calLink.connectedAs', { account: st.account }), detail, ok: !(ls && ls.ok === false) };
}

function renderGoogleBox() {
  const lineEl = document.getElementById('googleCalStatusLine');
  const detailEl = document.getElementById('googleCalStatusDetail');
  if (!lineEl || !detailEl) return;
  const st = googleServerStatus;
  const t = googleStatusTexts(st);
  lineEl.textContent = t.line;
  detailEl.textContent = t.detail;
  detailEl.classList.toggle('hidden', !t.detail);
  lineEl.classList.toggle('text-red-600', t.ok === false);
  const canEdit = !!(st && st.canEdit);
  const configured = !!(st && st.configured);
  const available = !!(st && st.available);
  document.getElementById('googleCalActions').classList.toggle('hidden', !(canEdit && (available || configured)));
  const connectBtn = document.getElementById('connectGoogleBtn');
  connectBtn.textContent = configured ? tk('calLink.reconnect') : tk('calLink.connectGoogle');
  connectBtn.classList.toggle('hidden', !available);
  connectBtn.classList.toggle('bg-pine', !configured);
  connectBtn.classList.toggle('text-white', !configured);
  connectBtn.classList.toggle('border', configured);
  connectBtn.classList.toggle('border-ink/15', configured);
  connectBtn.classList.toggle('text-ink/70', configured);
  connectBtn.classList.toggle('hover:bg-pine/90', !configured);
  connectBtn.classList.toggle('hover:border-pine', configured);
  connectBtn.classList.toggle('hover:text-pine', configured);
  document.getElementById('removeGoogleBtn').classList.toggle('hidden', !configured);
  document.getElementById('googleServiceBox').classList.toggle('hidden', !configured || isCurrentUserGuest());
  const hint = document.getElementById('googleSetupHint');
  const showHint = canEdit && st && !available && !st.missingHook;
  hint.classList.toggle('hidden', !showHint);
  if (showHint) {
    hint.innerHTML = tk('calLink.googleSetup') + '<br><span class="font-mono text-[10px] text-ink/70" style="word-break:break-all;-webkit-user-select:all;user-select:all">' + escapeHtml(googleRedirectUri()) + '</span>';
  }
}

function showGoogleMsg(text, ok) {
  const el = document.getElementById('googleCalMsg');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('hidden', !text);
  el.classList.toggle('text-red-600', !ok);
  el.classList.toggle('bg-red-50', !ok);
  el.classList.toggle('text-pine', !!ok);
  el.classList.toggle('bg-pine/5', !!ok);
}

document.getElementById('connectGoogleBtn').addEventListener('click', async () => {
  const btn = document.getElementById('connectGoogleBtn');
  showGoogleMsg('', true);
  btn.disabled = true;
  btn.textContent = tk('calLink.toGoogle');
  try {
    const r = await postJson('/api/pinn/google/start', { origin: location.origin });
    if (!r.url) throw new Error(tk('calLink.googleStartFailed'));
    location.href = r.url; // Google asks for the account and permission and sends the user back to pinn.
  } catch (e) {
    showGoogleMsg(e.message, false);
    btn.disabled = false;
    renderGoogleBox();
  }
});

document.getElementById('removeGoogleBtn').addEventListener('click', async () => {
  if (!confirm(tk('calLink.confirmRemoveGoogle'))) return;
  const btn = document.getElementById('removeGoogleBtn');
  btn.disabled = true;
  try {
    await postJson('/api/pinn/google/delete', {});
    await refreshAppleServerStatus();
    showGoogleMsg(tk('calLink.googleRemoved'), true);
    if (calendarsUsable()) {
      await loadAppleCalendarList();
    } else {
      document.getElementById('appleCalListWrap').classList.add('hidden');
      document.getElementById('appleCalList').innerHTML = '';
    }
    armModalSnapshot('appleCalendarModal');
    await syncAppleCalendarFile(true);
  } catch (e) {
    showGoogleMsg(e.message, false);
  } finally {
    btn.disabled = false;
  }
});

// Return from the Google sign-in: /?google=connected or /?google=error&reason=... (until 2.0.0 verbunden/fehler&grund)
async function googleReturnFromUrl() {
  let params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  const result = PINN_VOCAB.value('googleLink', params.get('google') || '');
  if (!result) return;
  const reason = pinnCalServerText(params.get('reason') || ''); // messages of the server, translated
  const note = pinnCalServerText(params.get('note') || '');
  const personal = params.get('personal') === '1';
  // the sign-in was started by an add-on for the contacts (since 2.4.0): it shows the result itself
  if (params.get('contacts') === '1' && !isCurrentUserGuest() && await paWaitFor('contacts.googleReturn', 6000)) {
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* ignore */ }
    paCall('contacts.googleReturn', { ok: result === 'connected', text: reason || note });
    return;
  }
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* ignore */ }
  if (isCurrentUserGuest()) return;
  if (personal) { await pinnCalGoogleReturn(result, reason, note); return; } // own Google account (Eigene Kalender)
  setView('settings');
  openSettingsCard('pinnCalSettings');
  await openCalendarModal();
  if (result === 'connected') {
    showGoogleMsg(note ? tk('calLink.connectedNote', { note }) : tk('calLink.googleConnected'), !note);
  } else {
    showGoogleMsg(reason || tk('calLink.googleConnectFailed'), false);
  }
}

// Input for the Apple ID of the own family – only visible to the family's admins.
function renderAppleCredForm() {
  const wrap = document.getElementById('appleCredWrap');
  const hint = document.getElementById('appleCredHint');
  if (!wrap || !hint) return;
  const st = appleServerStatus;
  const canEdit = !!(st && st.canEdit);
  wrap.classList.toggle('hidden', !canEdit);
  hint.classList.toggle('hidden', canEdit || !st || !!st.configured);
  if (!canEdit) return;
  const idInput = document.getElementById('appleIdInput');
  if (!idInput.dataset.touched) idInput.value = st.account || '';
  document.getElementById('saveAppleCredsBtn').textContent = st.configured ? tk('calLink.changeAppleId') : tk('calLink.saveAppleId');
  document.getElementById('removeAppleCredsBtn').classList.toggle('hidden', !(st.configured || st.hasAppleId));
}

function showAppleCredsStatus(text, ok) {
  const el = document.getElementById('appleCredsStatus');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('hidden', !text);
  el.classList.toggle('text-red-600', !ok);
  el.classList.toggle('bg-red-50', !ok);
  el.classList.toggle('text-pine', !!ok);
  el.classList.toggle('bg-pine/5', !!ok);
}

document.getElementById('appleIdInput').addEventListener('input', (e) => { e.target.dataset.touched = '1'; });

document.getElementById('saveAppleCredsBtn').addEventListener('click', async () => {
  const idInput = document.getElementById('appleIdInput');
  const pwInput = document.getElementById('appleAppPasswordInput');
  const btn = document.getElementById('saveAppleCredsBtn');
  const appleId = idInput.value.trim();
  const appPassword = pwInput.value.trim();
  showAppleCredsStatus('', true);
  if (!appleId || !appPassword) {
    showAppleCredsStatus(tk('calLink.needAppleCreds'), false);
    return;
  }
  btn.disabled = true;
  btn.textContent = tk('calLink.checkingIcloud');
  try {
    const r = await postJson('/api/pinn/apple/access', { appleId, appPassword });
    pwInput.value = '';
    delete idInput.dataset.touched;
    try { document.activeElement && document.activeElement.blur(); } catch (e) { /* ignore */ }
    await refreshAppleServerStatus();
    showAppleCredsStatus(tk('calLink.savedPick'), true);
    document.getElementById('appleCalError').classList.add('hidden');
    if (r.calendars && r.calendars.length) await loadAppleCalendarList(); // iCloud + Google if connected
    armModalSnapshot('appleCalendarModal');
    // If a calendar selection was already saved (e.g. new password), sync again right away
    if (appleCalendar.selectedCalendars.length) triggerFullCalendarResync();
  } catch (e) {
    showAppleCredsStatus(e.message, false);
  } finally {
    btn.disabled = false;
    renderAppleCredForm();
  }
});

document.getElementById('removeAppleCredsBtn').addEventListener('click', async () => {
  if (!confirm(tk('calLink.confirmRemoveApple'))) return;
  const btn = document.getElementById('removeAppleCredsBtn');
  btn.disabled = true;
  try {
    await postJson('/api/pinn/apple/access/delete', {});
    const idInput = document.getElementById('appleIdInput');
    delete idInput.dataset.touched;
    document.getElementById('appleAppPasswordInput').value = '';
    document.getElementById('appleCalListWrap').classList.add('hidden');
    document.getElementById('appleCalList').innerHTML = '';
    await refreshAppleServerStatus();
    showAppleCredsStatus(tk('calLink.appleRemoved'), true);
    if (googleServerStatus && googleServerStatus.configured) {
      // Google stays connected: reload the list and the events, Google events stay
      await loadAppleCalendarList();
      armModalSnapshot('appleCalendarModal');
      await syncAppleCalendarFile(true);
    } else {
      armModalSnapshot('appleCalendarModal');
      events = []; eventsServer = [];
      renderCalendar();
      renderTasks();
    }
  } catch (e) {
    showAppleCredsStatus(e.message, false);
  } finally {
    btn.disabled = false;
  }
});

function renderAppleCalendarSummary() {
  const accountEl = document.getElementById('appleCalendarAccountLine');
  const listEl = document.getElementById('appleCalendarListSummary');
  const t = appleStatusTexts(appleServerStatus);
  accountEl.textContent = 'iCloud: ' + (t.detail ? t.line + ' · ' + t.detail : t.line);
  accountEl.classList.toggle('text-red-600', t.ok === false);
  const gEl = document.getElementById('googleCalendarAccountLine');
  if (gEl) {
    const gs = googleServerStatus;
    const showG = !!(gs && (gs.configured || gs.available));
    gEl.classList.toggle('hidden', !showG);
    if (showG) {
      const gt = googleStatusTexts(gs);
      gEl.textContent = 'Google: ' + (gs.configured && gt.ok === false && gt.detail ? gt.line + ' · ' + gt.detail : gt.line);
      gEl.classList.toggle('text-red-600', gt.ok === false);
    }
  }
  listEl.innerHTML = '';
  try { renderPinnCalLegacy(); } catch (e) { /* settings not built yet */ }
  if (!calendarsUsable()) return;
  // Show event calendars; the task calendar is ALWAYS listed too, even if it is not
  // additionally selected as a normal event calendar – otherwise it would be missing here entirely.
  const namesToShow = [...appleCalendar.selectedCalendars];
  // COMMENTED OUT (tasks now live on the NAS):
  // if (appleCalendar.taskCalendarName && !namesToShow.includes(appleCalendar.taskCalendarName)) {
  //   namesToShow.push(appleCalendar.taskCalendarName);
  // }
  if (!namesToShow.length) {
    listEl.innerHTML = `<li class="text-xs text-ink/40 italic">${escapeHtml(tk('calLink.noneSelected'))}</li>`;
    return;
  }
  namesToShow.forEach(name => {
    const isTaskCal = name === appleCalendar.taskCalendarName;
    const color = appleCalendar.calendarColors[name] || '#9a9284';
    const li = document.createElement('li');
    li.className = 'flex items-center gap-2 text-xs text-ink/70';
    li.innerHTML = `<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span><span class="truncate">${escapeHtml(name)}</span>${isTaskCal ? `<span class="text-ink/40 shrink-0">${escapeHtml(tk('calLink.taskCalendarTag'))}</span>` : ''}`;
    listEl.appendChild(li);
  });
}

// Fetch the status (iCloud + Google) fresh from the server and update the overview + the open modal, if any.
async function refreshAppleServerStatus() {
  await Promise.all([fetchAppleServerStatus(), fetchGoogleServerStatus()]);
  renderAppleCalendarSummary();
  renderAppleStatusBox();
}

let pendingSelectedCalendars = [];
let pendingCalendarColors = {};
let pendingTaskCalendarName = '';
let pendingShowTaskCalendarAsEvents = false;

document.getElementById('editAppleCalendarBtn').addEventListener('click', () => openCalendarModal());
async function openCalendarModal() {
  document.getElementById('appleCalError').classList.add('hidden');
  document.getElementById('appleCalListWrap').classList.add('hidden');
  document.getElementById('appleCalList').innerHTML = '';
  document.getElementById('taskCalendarWrap').classList.add('hidden');
  pendingSelectedCalendars = [...appleCalendar.selectedCalendars];
  pendingCalendarColors = { ...appleCalendar.calendarColors };
  pendingTaskCalendarName = appleCalendar.taskCalendarName || '';
  pendingShowTaskCalendarAsEvents = !!appleCalendar.showTaskCalendarAsEvents;
  document.getElementById('showTaskCalendarAsEventsCheckbox').checked = pendingShowTaskCalendarAsEvents;
  delete document.getElementById('appleIdInput').dataset.touched;
  document.getElementById('appleAppPasswordInput').value = '';
  showAppleCredsStatus('', true);
  showGoogleMsg('', true);
  renderAppleStatusBox();
  document.getElementById('appleCalendarModal').classList.remove('hidden');
  armModalSnapshot('appleCalendarModal');
  // Fetch the status fresh and – if iCloud or Google is set up – load the calendar list right away.
  await refreshAppleServerStatus();
  armModalSnapshot('appleCalendarModal');
  if (calendarsUsable()) {
    await loadAppleCalendarList();
    armModalSnapshot('appleCalendarModal');
  }
}
function closeAppleCalendarModal() { document.getElementById('appleCalendarModal').classList.add('hidden'); }
document.getElementById('cancelAppleCalendar').addEventListener('click', () => attemptCloseModal('appleCalendarModal', closeAppleCalendarModal));
wireModalOutsideClick('appleCalendarModal', closeAppleCalendarModal);
// Keeps the checkbox of the currently chosen task calendar in the calendar list and the
// "Auch als Termine anzeigen" tick in sync, no matter from which side it is changed.
function syncTaskCalendarCheckbox() {
  const cb = [...document.querySelectorAll('.apple-cal-checkbox')].find(c => c.value === pendingTaskCalendarName);
  if (cb) cb.checked = pendingShowTaskCalendarAsEvents;
  if (!pendingTaskCalendarName) return;
  if (pendingShowTaskCalendarAsEvents) {
    if (!pendingSelectedCalendars.includes(pendingTaskCalendarName)) pendingSelectedCalendars.push(pendingTaskCalendarName);
  } else {
    pendingSelectedCalendars = pendingSelectedCalendars.filter(n => n !== pendingTaskCalendarName);
  }
}

document.getElementById('showTaskCalendarAsEventsCheckbox').addEventListener('change', (e) => {
  pendingShowTaskCalendarAsEvents = e.target.checked;
  syncTaskCalendarCheckbox();
});

function renderAppleCalList(names) {
  const wrap = document.getElementById('appleCalList');
  wrap.innerHTML = '';
  names.forEach((name, i) => {
    if (!pendingCalendarColors[name]) pendingCalendarColors[name] = PALETTE[i % PALETTE.length];
    const row = document.createElement('div');
    row.className = 'flex items-center gap-2 text-sm px-2 py-1.5 rounded-lg hover:bg-ink/5';
    row.innerHTML = `
      <label class="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
        <input type="checkbox" class="apple-cal-checkbox" value="${escapeHtml(name)}" ${pendingSelectedCalendars.includes(name) ? 'checked' : ''} />
        <span class="truncate">${escapeHtml(name)}</span>
      </label>
      <button type="button" class="cal-color-swatch w-6 h-6 rounded-full border-2 border-white shadow shrink-0" data-name="${escapeHtml(name)}" style="background:${pendingCalendarColors[name]}" title="${escapeHtml(tk('calLink.changeColor'))}"></button>
    `;
    wrap.appendChild(row);
  });
  wrap.querySelectorAll('.apple-cal-checkbox').forEach(cb => {
    cb.addEventListener('change', () => {
      pendingSelectedCalendars = [...wrap.querySelectorAll('.apple-cal-checkbox:checked')].map(c => c.value);
      // Link: if the checkbox concerns exactly the task calendar, update the tick
      // "Auch als Termine anzeigen" as well instead of risking two independent states.
      if (cb.value === pendingTaskCalendarName) {
        pendingShowTaskCalendarAsEvents = cb.checked;
        const showCb = document.getElementById('showTaskCalendarAsEventsCheckbox');
        if (showCb) showCb.checked = cb.checked;
      }
    });
  });
  wrap.querySelectorAll('.cal-color-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.name;
      const idx = PALETTE.indexOf(pendingCalendarColors[name]);
      const next = PALETTE[(idx + 1) % PALETTE.length];
      pendingCalendarColors[name] = next;
      btn.style.background = next;
    });
  });
  document.getElementById('appleCalListWrap').classList.remove('hidden');

  const taskSel = document.getElementById('taskCalendarSelect');
  taskSel.innerHTML = `<option value="">${escapeHtml(tk('calLink.noTaskCalendar'))}</option>` + names.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
  taskSel.value = pendingTaskCalendarName || '';
  taskSel.onchange = () => {
    pendingTaskCalendarName = taskSel.value;
    document.getElementById('showTaskCalendarAsEventsCheckbox').checked = pendingShowTaskCalendarAsEvents;
    syncTaskCalendarCheckbox();
  };
  // COMMENTED OUT (tasks now live on the NAS): document.getElementById('taskCalendarWrap').classList.remove('hidden');
}

async function loadAppleCalendarList() {
  const errEl = document.getElementById('appleCalError');
  errEl.classList.add('hidden');

  if (!calendarsUsable()) {
    errEl.textContent = (appleServerStatus && appleServerStatus.canEdit)
      ? tk('calLink.needAccountAdmin')
      : tk('calLink.needAccount');
    errEl.classList.remove('hidden');
    return;
  }

  const btn = document.getElementById('loadAppleCalendarsBtn');
  btn.disabled = true;
  btn.textContent = tk('calLink.loadingCalendars');
  try {
    const res = await apiFetch('/api/discover-calendars', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const result = await res.json();
    if (result.error) {
      errEl.textContent = result.error;
      errEl.classList.remove('hidden');
      return;
    }
    if (!result.calendars || result.calendars.length === 0) {
      errEl.textContent = tk('calLink.noneFound');
      errEl.classList.remove('hidden');
      return;
    }
    renderAppleCalList(result.calendars);
    if (result.warning) {
      // One account (iCloud or Google) did not answer – the other calendars are there anyway
      errEl.textContent = result.warning;
      errEl.classList.remove('hidden');
    }
  } catch (err) {
    errEl.textContent = tk('calLink.serverFailed');
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = !calendarsUsable();
    btn.textContent = tk('calLink.load');
  }
}
document.getElementById('loadAppleCalendarsBtn').addEventListener('click', () => loadAppleCalendarList());

// Triggers a REAL sync with iCloud and Google (not just reloading the possibly outdated
// kalender.ics) and then loads the fresh result. Used by the "Jetzt aktualisieren" button
// as well as after saving the calendar selection.
async function triggerFullCalendarResync() {
  const statusEl = document.getElementById('icsSyncStatus');
  if (statusEl) statusEl.textContent = tk('settings.calendar.syncing');
  try {
    await apiFetch('/api/sync-calendar-now', { method: 'POST' });
  } catch (err) {
    console.error('Immediate sync failed', err);
  }
  await syncAppleCalendarFile(true);
  refreshAppleServerStatus();
}

document.getElementById('saveAppleCalendar').addEventListener('click', async () => {
  // Only keep the colours of the calendars actually selected, drop the rest
  const calendarColors = {};
  pendingSelectedCalendars.forEach(name => { calendarColors[name] = pendingCalendarColors[name] || PALETTE[0]; });
  appleCalendar = { selectedCalendars: pendingSelectedCalendars, calendarColors, taskCalendarName: pendingTaskCalendarName, showTaskCalendarAsEvents: pendingShowTaskCalendarAsEvents };
  document.getElementById('appleCalendarModal').classList.add('hidden');
  renderAppleCalendarSummary();
  await persistState();
  await triggerFullCalendarResync();
});

document.getElementById('disconnectAppleCalendar').addEventListener('click', async () => {
  if (!confirm(tk('calLink.confirmReset'))) return;
  appleCalendar = { selectedCalendars: [], calendarColors: {}, taskCalendarName: '', showTaskCalendarAsEvents: false };
  document.getElementById('appleCalendarModal').classList.add('hidden');
  renderAppleCalendarSummary();
  await persistState();
  // Clear locally right away instead of waiting for the server until the next cron run (max. 15 min.)
  events = []; eventsServer = [];
  renderCalendar();
  renderTasks();
});

/* ---------- Settings → Calendar (add calendar) ----------
   Every profile (except guests) signs in with ITS OWN iCloud or Google account and ticks the
   calendars from it in two columns: „Für mich“ (only the own profile sees them) or „Familie“
   (everyone in the family sees and uses them) or „Auswahl“ (only the ticked people, since 2.1.0). The other profiles see other people's family calendars only
   as a hint with a masked account (m**l@g***l.com). Without an account, a calendar can also live only
   on the pinn. server. Server: pinn-calendars.js + pinn-calendar-accounts.js (routes /api/pinn/calendar/…).
   The former family connection (Bearbeiten → „Kalender verbinden“) only appears as long as calendars
   are selected there. */
const PINN_CAL_SRC_LABEL = { apple: 'iCloud', google: 'Google', caldav: 'CalDAV' };
const PINN_CAL_SRC_ICON = { apple: '🍎', google: '🟢', caldav: '📆' };
const PINN_CAL_ARTS = ['apple', 'google', 'caldav'];
// Error texts of the server inside nested answers (account status, calendar list) - translated like apiFetch does
function pinnCalServerText(msg) {
  return typeof serverMessageText === 'function' ? serverMessageText(msg) : msg;
}
function pinnCalSrcTag(c) {
  return c.source ? PINN_CAL_SRC_ICON[c.source] + ' ' + PINN_CAL_SRC_LABEL[c.source] : '🗄 pinn.';
}
function pinnCalSubLabel(c) {
  let t = escapeHtml(c.shared ? tk('settings.calendar.tagFamily')
    : pinnCalForSelected(c) ? tk('settings.calendar.tagSelected') + ': ' + pinnCalPeopleNames(c.members) : tk('settings.calendar.tagMine')) + ' · ' + pinnCalSrcTag(c);
  if (c.source && c.externalName && c.externalName !== c.name) t += ' „' + escapeHtml(c.externalName) + '“';
  if (c.readOnly) t += ' · ' + escapeHtml(tk('settings.calendar.readOnly'));
  if (c.viewOnly) t += ' · 👁 ' + escapeHtml(tk('calForm.viewOnly'));
  return t;
}

/* ----- Calendars for selected people ----- */
// Everyone who can be chosen: the other profiles of the family
function pinnCalPeople() {
  const me = currentUser();
  return familyProfiles.filter(p => p && p.role !== 'main_admin' && !(me && p.id === me.id));
}
function pinnCalPeopleNames(ids) {
  return pinnCalPeople().filter(p => (ids || []).includes(p.id)).map(p => fundProfileName(p.id)).join(', ') || '–';
}
// Chips to tap; attrs says which calendar they belong to
function pinnCalPeopleHtml(ids, attrs, locked) {
  const people = pinnCalPeople();
  if (!people.length) return `<p class="pcs-who-empty">${escapeHtml(tk('calForm.noOthers'))}</p>`;
  return `<div class="pcs-who" role="group" aria-label="${escapeHtml(tk('calForm.whoSees'))}"><small>${escapeHtml(tk('calForm.whoSees'))}</small>${people.map(p => {
    const on = (ids || []).includes(p.id);
    return `<button type="button" class="fund-chip${on ? ' on' : ''}" data-who="${escapeHtml(p.id)}" ${attrs} aria-pressed="${on}"${locked ? ' disabled' : ''}>${fundProfileAvatar(p.id, 22)}<span>${escapeHtml(fundProfileName(p.id))}</span></button>`;
  }).join('')}</div>`;
}
function pinnCalToggle(ids, id) { return ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]; }

let pinnCalAccounts = null;    // Status of the own accounts (null = not loaded yet)
let pinnCalAccountsErr = '';

function renderPinnCalLegacy() {
  const box = document.getElementById('legacyCalBox');
  if (!box) return;
  const legacy = !!(appleCalendar && Array.isArray(appleCalendar.selectedCalendars) && appleCalendar.selectedCalendars.length);
  box.classList.toggle('hidden', !legacy);
  const btn = document.getElementById('editAppleCalendarBtn');
  if (btn) btn.classList.toggle('hidden', !isCurrentUserAdmin());
  const any = legacy || pinnCals.length > 0;
  document.getElementById('refreshCalendarBtn').classList.toggle('hidden', !any);
  document.getElementById('icsSyncStatus').classList.toggle('hidden', !any);
}

function renderPinnCalAccounts() {
  const box = document.getElementById('pinnCalAccounts');
  if (!box) return;
  if (isCurrentUserGuest() || !pinnCalAccounts) { box.innerHTML = ''; return; }
  box.innerHTML = PINN_CAL_ARTS.filter(kind => pinnCalAccounts[kind] && pinnCalAccounts[kind].connected).map(kind => {
    const st = pinnCalAccounts[kind];
    return `<div class="pca-row${st.error ? ' err' : ''}">
      <span class="pca-ico">${PINN_CAL_SRC_ICON[kind]}</span>
      <span class="pca-txt"><b>${escapeHtml(st.account || PINN_CAL_SRC_LABEL[kind])}</b><small>${st.error ? '⚠️ ' + escapeHtml(pinnCalServerText(st.error)) : escapeHtml(tk('settings.calendar.account', { name: PINN_CAL_SRC_LABEL[kind] }))}</small></span>
      <button type="button" class="pc-edit" data-pca="${kind}">${escapeHtml(tk('settings.calendar.pickCalendars'))}</button>
    </div>`;
  }).join('');
}

function renderPinnCalSettings() {
  const list = document.getElementById('pinnCalList');
  if (!list) return;
  const guest = isCurrentUserGuest();
  document.getElementById('pinnCalBtns').classList.toggle('hidden', guest);
  const mine = pinnCals.filter(c => c.mine);
  const rank = c => (c.shared ? 2 : pinnCalForSelected(c) ? 1 : 0);
  const order = [0, 1, 2].flatMap(r => mine.filter(c => rank(c) === r));
  list.innerHTML = order.map(c => `<li class="pinn-cal-item">
      <span class="pc-dot" style="background:${escapeHtml(c.color || PINN_CAL_COLORS[0])}"></span>
      <span class="pc-txt"><b>${escapeHtml(c.name)}</b><small>${pinnCalSubLabel(c)}</small>${c.error ? `<small class="err">⚠️ ${escapeHtml(pinnCalServerText(c.error))}</small>` : ''}</span>
      ${c.allowed ? `<button type="button" class="pc-edit" data-pinncal="${escapeHtml(c.id)}">${escapeHtml(tk('common.edit'))}</button>` : ''}
    </li>`).join('');
  // Calendars of other people (family or shared with me): only as a hint about which (masked) account they come from
  const fam = pinnCals.filter(c => !c.mine);
  const famBox = document.getElementById('pinnCalFamily');
  famBox.classList.toggle('hidden', !fam.length);
  famBox.innerHTML = fam.length ? `<p class="pcf-title">${escapeHtml(tk('settings.calendar.familyCalendars'))}</p>` + fam.map(c => `<div class="pcf-row">
      <span class="pc-dot" style="background:${escapeHtml(c.color || PINN_CAL_COLORS[0])}"></span>
      <span class="pcf-txt"><b>${escapeHtml(c.name)}</b><small>${c.shared ? '' : escapeHtml(tk('settings.calendar.tagSelected')) + ' · '}${escapeHtml(c.source
        ? tk('settings.calendar.via', { account: c.account || PINN_CAL_SRC_LABEL[c.source], source: PINN_CAL_SRC_LABEL[c.source] })
        : (c.from ? tk('settings.calendar.from', { name: c.from }) : tk('settings.calendar.fromFamily')))}${c.readOnly ? ' · ' + escapeHtml(tk('settings.calendar.readOnly')) : ''}${c.viewOnly ? ' · 👁 ' + escapeHtml(tk('calForm.viewOnly')) : ''}</small></span>
    </div>`).join('') : '';
  renderPinnCalLegacy();
  renderPinnCalAccounts();
}
document.getElementById('pinnCalList').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-pinncal]');
  if (!btn) return;
  const c = pinnCals.find(x => x.id === btn.dataset.pinncal);
  if (c) openPinnCalModal(c);
});
document.getElementById('pinnCalAccounts').addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-pca]');
  if (btn) openPinnCalModal(null, { source: btn.dataset.pca });
});
document.getElementById('settingsCalendarAccordion').addEventListener('toggle', (ev) => {
  if (!ev.target.open) return;
  renderPinnCalSettings();
  if (!isCurrentUserGuest()) loadPinnCalAccounts();
});

async function loadPinnCalAccounts() {
  try {
    const res = await apiFetch('/api/pinn/calendar/accounts?origin=' + encodeURIComponent(location.origin));
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw new Error(body.error || tk('settings.calendar.accountsFailed'));
    pinnCalAccounts = body;
    pinnCalAccountsErr = '';
  } catch (err) {
    pinnCalAccounts = null;
    pinnCalAccountsErr = pinnCalErrorText(err);
  }
  renderPinnCalAccounts();
  renderPinnCalSource();
}

/* ----- Form "Add calendar" / "Edit calendar" ----- */
let pinnCalEditing = null;   // Calendar being edited, null = add
let pinnCalColor = PINN_CAL_COLORS[0];
let pinnCalTarget = 'me';    // Calendar without an account or while editing: ticked column 'me' | 'family' | 'selected'
let pinnCalMembers = [];     // … and the chosen people (profile IDs) of 'selected'
let pinnCalSource = 'apple'; // 'apple' | 'google' | 'caldav' | '' (without an account, pinn. server only)
let pinnCalExtern = { apple: null, google: null, caldav: null };   // Calendars of the accounts (null = not loaded yet)
let pinnCalExternErr = { apple: '', google: '', caldav: '' };
let pinnCalSel = { apple: {}, google: {}, caldav: {} };            // href -> 'me' | 'family' | 'selected' | '' (ticked)
let pinnCalSelOrig = { apple: {}, google: {}, caldav: {} };        // State from the server
let pinnCalSelWho = { apple: {}, google: {}, caldav: {} };         // href -> chosen people of 'selected'
let pinnCalSelWhoOrig = { apple: {}, google: {}, caldav: {} };
let pinnCalSrcBusy = false;
let pinnCalSrcMsg = '';

const PINN_CAL_TARGETS = { me: 'calForm.forMe', family: 'calForm.family', selected: 'calForm.selected' };
function pinnCalChecks(cur, attrs, locked) {
  return Object.keys(PINN_CAL_TARGETS).map(z => `<button type="button" class="pcs-chk${cur === z ? ' on' : ''}" data-target="${z}" ${attrs}${locked ? ' disabled' : ''} aria-label="${escapeHtml(tk(PINN_CAL_TARGETS[z]))}" aria-pressed="${cur === z}"></button>`).join('');
}
function pinnCalTableHead(first) {
  return `<div class="pcs-row head"><span>${escapeHtml(first)}</span>${Object.values(PINN_CAL_TARGETS).map(k => `<span>${escapeHtml(tk(k))}</span>`).join('')}</div>`;
}

// Google sign-in (OAuth): the form for client ID and secret as long as they are missing, otherwise the button
function pinnCalGoogleSignInHtml(st) {
  if (!st.available) {
    const uri = st.redirectUri || (location.origin + '/api/pinn/google/callback');
    return `<p><b>${escapeHtml(tk('calForm.googleLocked'))}</b></p>
      ${st.einrichtbar ? `<p>${escapeHtml(tk('calForm.googleCreds'))}</p>
        <input id="pinnCalGClientId" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" placeholder="${escapeHtml(tk('calForm.clientId'))}" />
        <input id="pinnCalGClientSecret" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="${escapeHtml(tk('calForm.clientSecret'))}" />
        <small style="margin-bottom:0.4rem">${escapeHtml(tk('calForm.redirectUri'))}</small>
        <code class="pcs-code">${escapeHtml(uri)}</code>
        <small style="margin-bottom:0.5rem">${escapeHtml(tk('calForm.googleApis'))}</small>
        <button type="button" class="pcs-btn" id="pinnCalGClientSave"${pinnCalSrcBusy ? ' disabled' : ''}>${escapeHtml(pinnCalSrcBusy ? tk('calForm.savingShort') : tk('calForm.unlockGoogle'))}</button>`
      : `<p>${escapeHtml(tk('calForm.adminOnce'))}</p>`}`;
  }
  return `<p>${tk('calForm.googleSignIn')}</p>
    <button type="button" class="pcs-btn" id="pinnCalGoogleConnect"${pinnCalSrcBusy ? ' disabled' : ''}>${escapeHtml(pinnCalSrcBusy ? tk('calLink.toGoogle') : tk('calForm.signInGoogle'))}</button>`;
}

function renderPinnCalSource() {
  const wrap = document.getElementById('pinnCalSourceWrap');
  const body = document.getElementById('pinnCalSourceBody');
  const seg = document.getElementById('pinnCalSourceSeg');
  if (!wrap || !body) return;
  const adding = !pinnCalEditing;
  wrap.classList.toggle('hidden', !adding);
  document.getElementById('pinnCalOwnBox').classList.toggle('hidden', adding && !!pinnCalSource);
  const saveBtn = document.getElementById('pinnCalSaveBtn');
  if (!adding) return;
  seg.querySelectorAll('[data-src]').forEach(b => {
    b.classList.toggle('on', b.dataset.src === pinnCalSource);
    b.disabled = pinnCalSrcBusy;
  });
  const msg = pinnCalSrcMsg ? `<p class="${/^✓/.test(pinnCalSrcMsg) ? 'pcs-ok' : 'pcs-err'}">${escapeHtml(pinnCalSrcMsg)}</p>` : '';
  if (!pinnCalSource) {
    body.innerHTML = `<p>${escapeHtml(tk('calForm.noAccountHint'))}</p>`;
    saveBtn.classList.remove('hidden');
    saveBtn.textContent = tk('common.create');
    return;
  }
  const kind = pinnCalSource;
  const lbl = PINN_CAL_SRC_LABEL[kind];
  saveBtn.classList.add('hidden');
  if (!pinnCalAccounts) {
    body.innerHTML = pinnCalAccountsErr ? `<p class="pcs-err">${escapeHtml(pinnCalAccountsErr)}</p><button type="button" class="pcs-link" data-pcs="accounts">${escapeHtml(tk('common.retry'))}</button>` : `<p>${escapeHtml(tk('calForm.loadingShort'))}</p>`;
    return;
  }
  const st = pinnCalAccounts[kind] || {};
  // Google: the service account is the way for calendars (js/calendarservice.js), the sign-in stays for existing connections and contacts
  if (kind === 'google' && !st.connected && !(st.service && st.service.connected)) {
    body.innerHTML = calServiceSetupHtml(msg) + calServiceSignInHtml(pinnCalGoogleSignInHtml(st));
    return;
  }
  if (kind === 'caldav' && !st.available) {
    body.innerHTML = `<p><b>${escapeHtml(tk('calForm.caldavLocked'))}</b></p><p>${escapeHtml(tk('calForm.caldavUnlock'))}</p>${msg}`;
    return;
  }
  if (!st.connected && kind === 'caldav') {
    const keep = (id, fallback) => { const el = document.getElementById(id); return el ? el.value : (fallback || ''); };
    const srv = keep('pinnCalDavServer', st.server), usr = keep('pinnCalDavUser', st.user), pw = keep('pinnCalDavPw', '');
    body.innerHTML = `<p>${tk('calForm.caldavSignIn')}</p>
      <input id="pinnCalDavServer" type="url" inputmode="url" autocomplete="url" autocapitalize="off" spellcheck="false" enterkeyhint="next" placeholder="${escapeHtml(tk('calForm.caldavServerPh'))}" value="${escapeHtml(srv)}" />
      <input id="pinnCalDavUser" type="text" autocomplete="username" autocapitalize="off" spellcheck="false" enterkeyhint="next" placeholder="${escapeHtml(tk('calForm.caldavUserPh'))}" value="${escapeHtml(usr)}" />
      <input id="pinnCalDavPw" type="password" autocomplete="current-password" enterkeyhint="go" placeholder="${escapeHtml(tk('calForm.caldavPwPh'))}" value="${escapeHtml(pw)}" />
      <small style="margin-bottom:0.5rem">${escapeHtml(tk('calForm.caldavAllowed', { list: (st.allowedHosts || []).join(', ') }))}</small>
      ${msg}
      <button type="button" class="pcs-btn" id="pinnCalDavConnect"${pinnCalSrcBusy ? ' disabled' : ''}>${escapeHtml(pinnCalSrcBusy ? tk('calForm.caldavChecking') : tk('calForm.caldavConnect'))}</button>`;
    return;
  }
  if (!st.connected) {
    const prevId = (document.getElementById('pinnCalAppleId') || {}).value || '';
    body.innerHTML = `<p>${tk('calForm.appleSignIn')}</p>
      <input id="pinnCalAppleId" type="email" autocomplete="username" autocapitalize="off" spellcheck="false" enterkeyhint="next" placeholder="${escapeHtml(tk('calForm.appleIdPh'))}" value="${escapeHtml(prevId)}" />
      <input id="pinnCalApplePw" type="password" autocomplete="off" enterkeyhint="go" placeholder="${escapeHtml(tk('calForm.appPwPh'))}" />
      <small style="margin-bottom:0.5rem">${escapeHtml(tk('calForm.appPwHint'))}</small>
      ${msg}
      <button type="button" class="pcs-btn" id="pinnCalAppleConnect"${pinnCalSrcBusy ? ' disabled' : ''}>${escapeHtml(pinnCalSrcBusy ? tk('calForm.checkingIcloud') : tk('calForm.signInIcloud'))}</button>`;
    return;
  }
  const list = pinnCalExtern[kind];
  let picker;
  if (list === null) {
    picker = `<p>${escapeHtml(tk('calForm.loadingCalendars'))}</p>`;
  } else if (pinnCalExternErr[kind]) {
    picker = `<p class="pcs-err">${escapeHtml(pinnCalExternErr[kind])}</p><button type="button" class="pcs-link" data-pcs="reload">${escapeHtml(tk('common.reload'))}</button>`;
  } else if (!list.length) {
    picker = kind === 'google' && st.service && st.service.active ? '' : `<p>${escapeHtml(tk('calForm.noneInAccount'))}</p>`;
  } else {
    const sel = pinnCalSel[kind];
    picker = `<div class="pcs-tbl">${pinnCalTableHead(tk('calForm.calendar'))}${list.map((c, i) => `<div class="pcs-row">
        <span class="pcs-name">${escapeHtml(c.name)}${c.readOnly ? `<small>${escapeHtml(tk('settings.calendar.readOnly'))}</small>` : ''}</span>
        ${pinnCalChecks(sel[c.href] || '', `data-i="${i}"`, pinnCalSrcBusy)}
      </div>${sel[c.href] === 'selected' ? pinnCalPeopleHtml(pinnCalSelWho[kind][c.href], `data-i="${i}"`, pinnCalSrcBusy) : ''}`).join('')}</div>
      <small style="margin-top:0.5rem">${escapeHtml(tk('calForm.pickHint', { source: lbl }))} ${escapeHtml(tk('calForm.selectedHint'))}</small>`;
    saveBtn.classList.remove('hidden');
    saveBtn.textContent = tk('common.apply');
  }
  const byService = kind === 'google' && st.service && st.service.active;
  const out = byService ? `data-gsv="remove">${escapeHtml(tk('common.remove'))}` : `data-pcs="disconnect">${escapeHtml(tk('common.logOut'))}`;
  body.innerHTML = `<div class="pcs-acc"><span>${byService ? '🔑' : PINN_CAL_SRC_ICON[kind]} ${escapeHtml(st.account || lbl)}</span><button type="button" class="pcs-link red" ${out}</button></div>
    ${kind === 'google' ? calServiceHeadHtml(st) : ''}
    ${st.error ? `<p class="pcs-err">${escapeHtml(pinnCalServerText(st.error))}</p>` : ''}${msg}${picker}`;
}

function renderPinnCalModalParts() {
  const box = document.getElementById('pinnCalColors');
  box.innerHTML = PINN_CAL_COLORS.map(col => `<button type="button" data-col="${col}" class="${col === pinnCalColor ? 'on' : ''}" style="background:${col}" aria-label="${escapeHtml(tk('calForm.colorN', { color: col }))}"></button>`).join('');
  const c = pinnCalEditing;
  const locked = !!(c && !c.mine);
  document.getElementById('pinnCalVisRow').innerHTML = pinnCalTableHead(tk('calForm.visibleFor')) + `<div class="pcs-row">
      <span class="pcs-name">${escapeHtml((document.getElementById('pinnCalNameInput').value || '').trim() || (c ? c.name : tk('calForm.newCalendar')))}</span>
      ${pinnCalChecks(pinnCalTarget, 'data-own="1"', locked)}
    </div>${pinnCalTarget === 'selected' && !locked ? pinnCalPeopleHtml(pinnCalMembers, 'data-own-who="1"', false) : ''}`;
  let hint;
  if (locked) hint = tk('calForm.lockedHint');
  else if (c && c.source) hint = tk('calForm.linkedTo', { source: PINN_CAL_SRC_LABEL[c.source], name: c.externalName || c.name, extra: (c.readOnly ? ' (' + tk('settings.calendar.readOnly') + ')' : '') + (c.account ? ' · ' + c.account : '') });
  else hint = tk({ me: 'calForm.privateHint', family: 'calForm.sharedHint', selected: 'calForm.selectedHint' }[pinnCalTarget]);
  const viewOnly = document.getElementById('pinnCalViewOnlyCheck');
  // "you can add events" would contradict the switch
  document.getElementById('pinnCalShareHint').textContent = viewOnly.checked && !locked && !(c && c.source) && pinnCalTarget !== 'me' ? '' : hint;
  // Switch "View only": for calendars that Google/CalDAV already keeps read-only it would change nothing
  viewOnly.disabled = !!(c && !c.viewOnlySwitch);
  document.getElementById('pinnCalViewOnlyRow').classList.toggle('hidden', !!(c && c.readOnly && !c.viewOnly));
  document.getElementById('pinnCalDeleteBtn').textContent = (c && c.source) ? tk('common.remove') : tk('common.delete');
  renderPinnCalSource();
}

function openPinnCalModal(cal, opts) {
  opts = opts || {};
  pinnCalEditing = cal || null;
  const used = pinnCals.map(c => (c.color || '').toUpperCase());
  pinnCalColor = cal ? (cal.color || PINN_CAL_COLORS[0]) : (PINN_CAL_COLORS.find(c => !used.includes(c.toUpperCase())) || PINN_CAL_COLORS[pinnCals.length % PINN_CAL_COLORS.length]);
  pinnCalTarget = !cal ? 'me' : cal.shared ? 'family' : pinnCalForSelected(cal) ? 'selected' : 'me';
  pinnCalMembers = cal && Array.isArray(cal.members) ? cal.members.slice() : [];
  if (!cal) {
    const on = (kind) => !!(pinnCalAccounts && pinnCalAccounts[kind] && pinnCalAccounts[kind].connected);
    if (opts.source !== undefined) pinnCalSource = opts.source;
    else pinnCalSource = on('apple') ? 'apple' : on('google') ? 'google' : on('caldav') ? 'caldav' : 'apple';
  }
  pinnCalSrcBusy = false;
  pinnCalSrcMsg = opts.msg || '';
  if (!opts.service) calServiceOpen = false;
  calServiceAddress = '';
  pinnCalExtern = { apple: null, google: null, caldav: null };
  pinnCalExternErr = { apple: '', google: '', caldav: '' };
  pinnCalSel = { apple: {}, google: {}, caldav: {} };
  pinnCalSelOrig = { apple: {}, google: {}, caldav: {} };
  pinnCalSelWho = { apple: {}, google: {}, caldav: {} };
  pinnCalSelWhoOrig = { apple: {}, google: {}, caldav: {} };
  document.getElementById('pinnCalModalTitle').textContent = cal ? tk('calForm.editTitle') : tk('calForm.addTitle');
  const saveBtn = document.getElementById('pinnCalSaveBtn');
  saveBtn.textContent = cal ? tk('common.save') : tk('common.create');
  saveBtn.classList.remove('hidden');
  document.getElementById('pinnCalNameInput').value = cal ? cal.name : '';
  document.getElementById('pinnCalViewOnlyCheck').checked = !!(cal && cal.viewOnly);
  document.getElementById('pinnCalModalStatus').textContent = '';
  document.getElementById('pinnCalDeleteBtn').classList.toggle('hidden', !cal);
  renderPinnCalModalParts();
  document.getElementById('pinnCalModal').classList.remove('hidden');
  armModalSnapshot('pinnCalModal');
  if (!cal) loadPinnCalAccounts().then(() => pinnCalEnsureExtern());
}
// Load the calendars of the chosen account as soon as it is connected
function pinnCalEnsureExtern() {
  const kind = pinnCalSource;
  if (!kind || pinnCalEditing || !pinnCalAccounts || !pinnCalAccounts[kind] || !pinnCalAccounts[kind].connected) return;
  if (pinnCalExtern[kind] === null) loadPinnCalExtern(kind);
}
async function loadPinnCalExtern(kind) {
  pinnCalExtern[kind] = null;
  pinnCalExternErr[kind] = '';
  renderPinnCalSource();
  try {
    const res = await postJson('/api/pinn/calendar/accounts/list', { kind: kind });
    pinnCalSetExtern(kind, Array.isArray(res.external) ? res.external : []);
  } catch (err) {
    pinnCalExtern[kind] = [];
    pinnCalExternErr[kind] = pinnCalErrorText(err);
  }
  renderPinnCalSource();
}
function pinnCalSetExtern(kind, list) {
  pinnCalExtern[kind] = list;
  pinnCalSel[kind] = {};
  pinnCalSelOrig[kind] = {};
  pinnCalSelWho[kind] = {};
  pinnCalSelWhoOrig[kind] = {};
  list.forEach(c => { pinnCalSelWho[kind][c.href] = c.members || []; pinnCalSelWhoOrig[kind][c.href] = c.members || []; });
  // the column of each calendar: 'me' / 'family' / 'selected' (a former 'ich' / 'familie' is understood as well)
  list.forEach(c => { const z = c.target ? PINN_VOCAB.value('calendarTarget', c.target) : ''; pinnCalSel[kind][c.href] = z; pinnCalSelOrig[kind][c.href] = z; });
}
function pinnCalSelChanges(kind) {
  const out = [];
  Object.keys(pinnCalSel[kind] || {}).forEach(href => {
    const target = pinnCalSel[kind][href] || '';
    const who = pinnCalSelWho[kind][href] || [], before = pinnCalSelWhoOrig[kind][href] || [];
    const sameWho = target !== 'selected' || (who.length === before.length && who.every(id => before.includes(id)));
    if (target !== (pinnCalSelOrig[kind][href] || '') || !sameWho) out.push(target === 'selected' ? { href, target, members: who } : { href, target });
  });
  return out;
}
function closePinnCalModal() { document.getElementById('pinnCalModal').classList.add('hidden'); }
function attemptClosePinnCalModal() {
  const pending = !pinnCalEditing && pinnCalSource && pinnCalSelChanges(pinnCalSource).length;
  if (pending) {
    if (!confirm(tk('calForm.confirmCancel'))) return;
    closePinnCalModal();
    return;
  }
  attemptCloseModal('pinnCalModal', closePinnCalModal);
}
document.getElementById('pinnCalAddBtn').addEventListener('click', () => openPinnCalModal(null));
document.getElementById('pinnCalCancelBtn').addEventListener('click', attemptClosePinnCalModal);
document.getElementById('pinnCalModal').addEventListener('click', (ev) => {
  if (ev.target.id === 'pinnCalModal') attemptClosePinnCalModal();
});
document.getElementById('pinnCalColors').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-col]');
  if (!b) return;
  pinnCalColor = b.dataset.col;
  renderPinnCalModalParts();
});
document.getElementById('pinnCalNameInput').addEventListener('input', () => {
  const n = document.querySelector('#pinnCalVisRow .pcs-row:not(.head) .pcs-name');
  if (n) n.textContent = document.getElementById('pinnCalNameInput').value.trim() || (pinnCalEditing ? pinnCalEditing.name : tk('calForm.newCalendar'));
});
// Tick for the own calendar (without an account / editing): exactly one column
document.getElementById('pinnCalVisRow').addEventListener('click', (ev) => {
  const who = ev.target.closest('[data-own-who]');
  if (who) { pinnCalMembers = pinnCalToggle(pinnCalMembers, who.dataset.who); document.getElementById('pinnCalModalStatus').textContent = ''; renderPinnCalModalParts(); return; }
  const b = ev.target.closest('[data-own]');
  if (!b || b.disabled) return;
  pinnCalTarget = b.dataset.target;
  document.getElementById('pinnCalModalStatus').textContent = '';
  renderPinnCalModalParts();
});
document.getElementById('pinnCalViewOnlyCheck').addEventListener('change', () => renderPinnCalModalParts());
document.getElementById('pinnCalSourceSeg').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-src]');
  if (!b || b.disabled || pinnCalEditing) return;
  pinnCalSource = b.dataset.src;
  pinnCalSrcMsg = '';
  document.getElementById('pinnCalModalStatus').textContent = '';
  renderPinnCalModalParts();
  if (!pinnCalSource) setTimeout(() => { try { document.getElementById('pinnCalNameInput').focus(); } catch (e) { /* ignore */ } }, 60);
  pinnCalEnsureExtern();
});
document.getElementById('pinnCalSourceBody').addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter') return;
  if (ev.target.id === 'pinnCalAppleId') { ev.preventDefault(); document.getElementById('pinnCalApplePw').focus(); }
  else if (ev.target.id === 'pinnCalApplePw') { ev.preventDefault(); ev.target.blur(); pinnCalConnectApple(); }
  else if (ev.target.id === 'pinnCalDavServer') { ev.preventDefault(); document.getElementById('pinnCalDavUser').focus(); }
  else if (ev.target.id === 'pinnCalDavUser') { ev.preventDefault(); document.getElementById('pinnCalDavPw').focus(); }
  else if (ev.target.id === 'pinnCalDavPw') { ev.preventDefault(); ev.target.blur(); pinnCalConnectCaldav(); }
  else if (ev.target.id === 'pinnCalGClientId') { ev.preventDefault(); document.getElementById('pinnCalGClientSecret').focus(); }
  else if (ev.target.id === 'pinnCalGClientSecret') { ev.preventDefault(); ev.target.blur(); pinnCalSaveGoogleClient(); }
});
// Keep the input fields in the form visible when the keyboard appears
document.getElementById('pinnCalModal').addEventListener('focusin', (ev) => {
  if (!ev.target.matches('input')) return;
  setTimeout(() => { try { ev.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }, 300);
});
async function pinnCalConnectApple() {
  const appleId = (document.getElementById('pinnCalAppleId').value || '').trim();
  const appPassword = (document.getElementById('pinnCalApplePw').value || '').trim();
  if (!appleId || !appPassword) { pinnCalSrcMsg = tk('calLink.needAppleCreds'); renderPinnCalSource(); return; }
  pinnCalSrcBusy = true;
  pinnCalSrcMsg = '';
  renderPinnCalSource();
  try {
    const res = await postJson('/api/pinn/calendar/accounts/apple', { appleId, appPassword, origin: location.origin });
    pinnCalAccounts = res.accounts || pinnCalAccounts;
    pinnCalSetExtern('apple', Array.isArray(res.external) ? res.external : []);
    pinnCalSrcMsg = tk('calForm.signedIn');
    renderPinnCalAccounts();
  } catch (err) {
    pinnCalSrcMsg = pinnCalErrorText(err);
  } finally {
    pinnCalSrcBusy = false;
    renderPinnCalSource();
  }
}
// Own CalDAV server (Baïkal, Radicale, Nextcloud …): the server checks the sign-in and the allow list
async function pinnCalConnectCaldav() {
  const server = (document.getElementById('pinnCalDavServer').value || '').trim();
  const user = (document.getElementById('pinnCalDavUser').value || '').trim();
  const password = document.getElementById('pinnCalDavPw').value || '';
  if (!server || !user || !password) { pinnCalSrcMsg = tk('calForm.caldavNeed'); renderPinnCalSource(); return; }
  pinnCalSrcBusy = true;
  pinnCalSrcMsg = '';
  renderPinnCalSource();
  try {
    const res = await postJson('/api/pinn/calendar/accounts/caldav', { server, user: user, password: password, origin: location.origin });
    pinnCalAccounts = res.accounts || pinnCalAccounts;
    pinnCalSetExtern('caldav', Array.isArray(res.external) ? res.external : []);
    pinnCalSrcMsg = tk('calForm.signedIn');
    renderPinnCalAccounts();
  } catch (err) {
    pinnCalSrcMsg = pinnCalErrorText(err);
  } finally {
    pinnCalSrcBusy = false;
    renderPinnCalSource();
  }
}
async function pinnCalSaveGoogleClient() {
  const clientId = (document.getElementById('pinnCalGClientId').value || '').trim();
  const clientSecret = (document.getElementById('pinnCalGClientSecret').value || '').trim();
  if (!clientId || !clientSecret) { pinnCalSrcMsg = tk('calForm.needClient'); renderPinnCalSource(); return; }
  pinnCalSrcBusy = true;
  pinnCalSrcMsg = '';
  renderPinnCalSource();
  try {
    const res = await postJson('/api/pinn/calendar/accounts/google-client', { clientId, clientSecret, origin: location.origin });
    if (res.accounts) pinnCalAccounts = res.accounts; else await loadPinnCalAccounts();
    pinnCalSrcMsg = tk('calForm.googleUnlocked');
  } catch (err) {
    pinnCalSrcMsg = pinnCalErrorText(err);
  } finally {
    pinnCalSrcBusy = false;
    renderPinnCalSource();
  }
}
document.getElementById('pinnCalSourceBody').addEventListener('click', async (ev) => {
  // People of a calendar with the tick "Selected"
  const who = ev.target.closest('[data-who]');
  if (who) {
    const cal = (pinnCalExtern[pinnCalSource] || [])[parseInt(who.dataset.i, 10)];
    if (!cal) return;
    pinnCalSelWho[pinnCalSource][cal.href] = pinnCalToggle(pinnCalSelWho[pinnCalSource][cal.href] || [], who.dataset.who);
    document.getElementById('pinnCalModalStatus').textContent = '';
    renderPinnCalSource();
    return;
  }
  // Ticks in the account's calendar list: one column per calendar, tap again = untick
  const chk = ev.target.closest('.pcs-chk[data-i]');
  if (chk) {
    if (chk.disabled) return;
    const kind = pinnCalSource;
    const cal = (pinnCalExtern[kind] || [])[parseInt(chk.dataset.i, 10)];
    if (!cal) return;
    const z = chk.dataset.target;
    pinnCalSel[kind][cal.href] = pinnCalSel[kind][cal.href] === z ? '' : z;
    renderPinnCalSource();
    document.getElementById('pinnCalModalStatus').textContent = '';
    return;
  }
  if (ev.target.closest('#pinnCalAppleConnect')) { pinnCalConnectApple(); return; }
  if (ev.target.closest('#pinnCalGClientSave')) { pinnCalSaveGoogleClient(); return; }
  if (ev.target.closest('#pinnCalDavConnect')) { pinnCalConnectCaldav(); return; }
  if (ev.target.closest('#pinnCalGoogleConnect')) {
    pinnCalSrcBusy = true;
    pinnCalSrcMsg = '';
    renderPinnCalSource();
    try {
      const r = await postJson('/api/pinn/calendar/accounts/google/start', { origin: location.origin });
      if (!r.url) throw new Error(tk('calLink.googleStartFailed'));
      location.href = r.url; // Google asks for the account and permission and sends the user back to pinn.
    } catch (err) {
      pinnCalSrcBusy = false;
      pinnCalSrcMsg = pinnCalErrorText(err);
      renderPinnCalSource();
    }
    return;
  }
  const act = ev.target.closest('[data-pcs]');
  if (!act) return;
  const kind = pinnCalSource;
  if (act.dataset.pcs === 'accounts') { loadPinnCalAccounts().then(() => pinnCalEnsureExtern()); return; }
  if (act.dataset.pcs === 'reload') { loadPinnCalExtern(kind); return; }
  if (act.dataset.pcs === 'disconnect') {
    const lbl = PINN_CAL_SRC_LABEL[kind];
    const n = kind === 'google' && ((pinnCalAccounts.google || {}).service || {}).active ? 0 : pinnCals.filter(c => c.mine && c.source === kind).length;
    if (!confirm(tk('calForm.confirmSignOut', { source: lbl }) + (n ? ' ' + tk('calForm.signOutCalendars', { n, source: lbl }) : ''))) return;
    try {
      const res = await postJson('/api/pinn/calendar/accounts/disconnect', { kind: kind, origin: location.origin });
      pinnCalAccounts = res.accounts || null;
      pinnCalExtern[kind] = null;
      pinnCalSel[kind] = {};
      pinnCalSelOrig[kind] = {};
      pinnCalSrcMsg = '';
      renderPinnCalSource();
      await pinnCalAfterChange(res);
    } catch (err) {
      pinnCalSrcMsg = pinnCalErrorText(err);
      renderPinnCalSource();
    }
  }
});
function pinnCalErrorText(err) {
  if (navigator.onLine === false) return tk('calForm.offline');
  if (/404|Not Found/i.test(err && err.message)) return tk('calForm.serverMissing');
  return (err && err.message) || tk('common.actionFailed');
}
async function pinnCalAfterChange(res) {
  if (res && Array.isArray(res.calendars)) setPinnCals(res.calendars);
  renderPinnCalSettings();
  await syncAppleCalendarFile(true); // Fetch the calendar file fresh (new calendars/events)
}
// Take over the ticks from an account
async function pinnCalSaveSelection() {
  const kind = pinnCalSource;
  const st = document.getElementById('pinnCalModalStatus');
  const changes = pinnCalSelChanges(kind);
  if (!changes.length) { closePinnCalModal(); return; }
  if (changes.some(c => c.target === 'selected' && !c.members.length)) { st.textContent = tk('srv.calChoosePeople'); return; }
  const removing = changes.filter(c => !c.target).length;
  if (removing && !confirm(tk('calForm.confirmRemoveN', { n: removing, source: PINN_CAL_SRC_LABEL[kind] }))) return;
  const btn = document.getElementById('pinnCalSaveBtn');
  btn.disabled = true;
  btn.textContent = tk('calForm.applying');
  pinnCalSrcBusy = true;
  st.textContent = '';
  try {
    const res = await postJson('/api/pinn/calendar/accounts/selection', { kind: kind, selection: changes });
    closePinnCalModal();
    document.getElementById('pinnCalStatus').textContent = res.hint || tk('calForm.selectionApplied');
    await pinnCalAfterChange(res);
  } catch (err) {
    st.textContent = pinnCalErrorText(err);
  } finally {
    pinnCalSrcBusy = false;
    btn.disabled = false;
    btn.textContent = tk('common.apply');
    renderPinnCalSource();
  }
}
document.getElementById('pinnCalSaveBtn').addEventListener('click', async () => {
  if (!pinnCalEditing && pinnCalSource) { pinnCalSaveSelection(); return; }
  const name = document.getElementById('pinnCalNameInput').value.trim();
  const st = document.getElementById('pinnCalModalStatus');
  if (!name) { st.textContent = tk('common.needName'); return; }
  const owned = !pinnCalEditing || pinnCalEditing.mine;
  if (owned && pinnCalTarget === 'selected' && !pinnCalMembers.length) { st.textContent = tk('srv.calChoosePeople'); return; }
  const btn = document.getElementById('pinnCalSaveBtn');
  btn.disabled = true;
  st.textContent = '';
  try {
    const payload = { name, color: pinnCalColor };
    if (pinnCalEditing) payload.id = pinnCalEditing.id;
    if (owned) { payload.shared = pinnCalTarget === 'family'; payload.members = pinnCalTarget === 'selected' ? pinnCalMembers : []; }
    // only whoever may switch it sends it along (the owner; the server checks it as well)
    if (!pinnCalEditing || pinnCalEditing.viewOnlySwitch) payload.viewOnly = document.getElementById('pinnCalViewOnlyCheck').checked;
    const res = await postJson('/api/pinn/calendar/own/save', payload);
    closePinnCalModal();
    document.getElementById('pinnCalStatus').textContent = pinnCalEditing
      ? tk('calForm.saved')
      : tk('calForm.created', { name });
    await pinnCalAfterChange(res);
  } catch (err) {
    st.textContent = pinnCalErrorText(err);
  } finally {
    btn.disabled = false;
    btn.textContent = pinnCalEditing ? tk('common.save') : tk('common.create');
  }
});
document.getElementById('pinnCalDeleteBtn').addEventListener('click', async () => {
  const c = pinnCalEditing;
  if (!c) return;
  const q = c.source
    ? (c.shared ? tk('calForm.confirmUnlinkShared', { name: c.name, source: PINN_CAL_SRC_LABEL[c.source] }) : tk('calForm.confirmUnlink', { name: c.name, source: PINN_CAL_SRC_LABEL[c.source] }))
    : (c.shared ? tk('calForm.confirmDeleteShared', { name: c.name }) : tk('calForm.confirmDelete', { name: c.name }));
  if (!confirm(q)) return;
  const st = document.getElementById('pinnCalModalStatus');
  try {
    const res = await postJson('/api/pinn/calendar/own/delete', { id: c.id });
    closePinnCalModal();
    document.getElementById('pinnCalStatus').textContent = c.source ? tk('calForm.unlinked', { name: c.name }) : tk('calForm.deleted', { name: c.name });
    await pinnCalAfterChange(res);
  } catch (err) {
    st.textContent = pinnCalErrorText(err);
  }
});
// Return from the Google sign-in (/?google=…&privat=1)
async function pinnCalGoogleReturn(result, reason, note) {
  setView('settings');
  openSettingsCard('pinnCalSettings'); // Settings → Calendar → calendar accounts (since 1.184.0 an entry of the settings menu)
  openPinnCalModal(null, {
    source: 'google',
    msg: result === 'connected'
      ? (note ? tk('calForm.signedInNote', { note }) : tk('calForm.googleSignedIn'))
      : (reason || tk('calLink.googleConnectFailed')),
  });
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('calendaraccount');
