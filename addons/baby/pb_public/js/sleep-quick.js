/* pinn. add-on "Baby" – shortcuts with a small quick window per area (js/sleep-quick.js, add-on 1.0.2)
   Loaded by js/sleep.js together with the other module files. One shortcut per area (sleep, feeding, diaper, growth, tummy time,
   temperature, note); each one is offered only while at least one child has that area switched on (Settings of the child).
   The quick window (sheet of pinn.'s shortcut tile, js/kurzfenster.js) shows the state of the chosen child and the main actions:
   start/stop sleep and timers, a diaper with one tap, and the forms of the add-on for everything with details.
   Classic script: all top-level names share one global scope with the app (prefix slq…). Every text comes from slT() and is escaped. */

const SLQ_AREAS = [
  { id: 'sleep', tab: 'sleep', c: ['#A9B8F0', '#5B6CC4'],
    g: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/><path d="M15 4h3l-3 3.5h3"/>' },
  { id: 'feed', tab: 'feed', c: ['#F6B38A', '#D9743C'],
    g: '<path d="M10 3h4M10.5 3v3l-2 2.5V19a2 2 0 0 0 2 2h3a2 2 0 0 0 2-2V8.5l-2-2.5V3"/><path d="M8.5 12h4M8.5 15h4"/>' },
  { id: 'diaper', tab: 'diaper', c: ['#8FD3C2', '#2F9A86'],
    g: '<path d="M3.5 7h17v3.5a8.5 8.5 0 0 1-17 0z"/><path d="M8 7v2.5M16 7v2.5"/>' },
  { id: 'growth', tab: 'growth', c: ['#B7D97A', '#5E9A2E'],
    g: '<rect x="8" y="3" width="8" height="18" rx="1.5"/><path d="M8 7h3M8 11h4M8 15h3M8 19h4"/>' },
  { id: 'tummy', tab: 'tummy', c: ['#F2C46B', '#C48A1E'],
    g: '<circle cx="7" cy="9" r="2.5"/><path d="M4 16c2-3 5-4 8-4h4.5a3.5 3.5 0 0 1 0 7H6"/>' },
  { id: 'temp', tab: 'temp', c: ['#F39A9A', '#C9484A'],
    g: '<path d="M10 4.5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>' },
  { id: 'note', tab: 'note', c: ['#C3B2EC', '#7A5FC2'],
    g: '<path d="M6 3.5h9l3 3V20.5H6z"/><path d="M9 10h6M9 13.5h6M9 17h4"/>' },
];
let slqKid = '';          // child chosen in the quick window
let slqLoadedAt = 0;

/* ---------- Data ---------- */
// cached children and entries of the family right away, fresh data from the server at most once a minute
function slqReady() {
  try {
    const fam = slFam();
    if (fam && slCacheFor !== fam) {
      const c = slRead('cache.' + fam, null);
      slKids = c && Array.isArray(c.kids) ? c.kids : [];
      slLogs = c && Array.isArray(c.logs) ? c.logs : [];
      slEntries = c && Array.isArray(c.entries) ? c.entries : [];
      slCacheFor = fam;
    }
    if (Date.now() - slqLoadedAt > 60000) {
      slqLoadedAt = Date.now();
      slLoad().then(() => slqRedraw()).catch(() => { /* offline: the cache is shown */ });
    }
  } catch (e) { /* not signed in */ }
}
function slqKidsWith(tab) { return (slKids || []).filter(k => k && slTabOn(k, tab)); }
function slqCurrent(tab) {
  const list = slqKidsWith(tab);
  return list.find(k => k.id === slqKid) || list.find(k => k.id === slActive) || list[0] || null;
}
function slqRedraw() {
  try { if (typeof kzSheetApp !== 'undefined' && String(kzSheetApp).indexOf(SL_ADDON + '.') === 0) kzSheetRender(); } catch (e) { /* window closed */ }
  try { if (typeof renderShortcutsTile === 'function' && currentView === 'uebersicht') renderShortcutsTile(); } catch (e) { /* tile not built */ }
}
function slqAgo(d) { return slDur((Date.now() - slDate(d)) / SL_MIN); }

/* ---------- Window ---------- */
function slqBtn(act, label, cls, data) {
  return '<button type="button" class="' + (cls || 'kz-btn') + '" data-slq="' + act + '"' + Object.keys(data || {}).map(k => ' data-' + k + '="' + slEsc(data[k]) + '"').join('') + '>' + label + '</button>';
}
function slqHead(area, kid) {
  const list = slqKidsWith(area.tab);
  const chips = list.length > 1
    ? '<div class="kz-chips">' + list.map(k => '<button type="button" class="kz-chip' + (k.id === kid.id ? ' on' : '') + '" data-slq="kid" data-id="' + slEsc(k.id) + '">' + slEsc(k.name || '') + '</button>').join('') + '</div>'
    : '';
  return chips;
}
function slqLastLine(kid, type) {
  const last = slSorted(slEntriesOf(kid.id, type), true)[0];
  return '<p class="kz-hint">' + (last ? slEsc(slT('quick.last', { d: slqAgo(last.start), what: slEntryText(last) })) : slEsc(slT('quick.none'))) + '</p>';
}
function slqTimer(kid, type, startAct, startLabel) {
  const run = slRunning(kid.id, type);
  if (run) {
    return '<div class="kz-big">' + slEsc(slEntryText(run).split(' · ').slice(0, 2).join(' · ')) + ' · ' + slEsc(slClock((Date.now() - slDate(run.start)) / SL_MIN)) + '</div>'
      + '<div class="slq-acts">' + (type === 'feed' && run.data && run.data.side !== 'both' ? slqBtn('switch', '⇄ ' + slEsc(slT('feed.switch')), 'kz-btn', { id: run.id }) : '')
      + slqBtn('stop', slEsc(slT('act.stop')), 'kz-btn primary', { id: run.id }) + '</div>';
  }
  return startAct ? '<div class="slq-acts">' + startAct + '</div>' : '';
}
function slqSheet(area) {
  slqReady();
  const kid = slqCurrent(area.tab);
  if (!kid) return '<p class="kz-empty">' + slEsc(slT('quick.none')) + '</p>';
  const now = new Date();
  let html = '<div class="slq" style="--sl-c:' + slEsc(slColor(kid)) + '">' + slqHead(area, kid);
  if (area.id === 'sleep') {
    const run = slLogsOf(kid.id).filter(l => !l.end).pop();
    if (run) {
      html += '<div class="kz-big">' + slEsc(slT(run.kind === 'night' ? 'state.night' : 'state.nap')) + ' ' + slEsc(slClock((now - slDate(run.start)) / SL_MIN)) + '</div>'
        + '<div class="slq-acts">' + slqBtn('wake', '☀️ ' + slEsc(slT('act.wake')), 'kz-btn primary') + '</div>';
    } else {
      const last = slLogsOf(kid.id).filter(l => l.end).sort((a, b) => slDate(b.end) - slDate(a.end))[0];
      html += '<div class="kz-big">' + slEsc(slT('state.awake')) + ' ' + slEsc(last ? slTime(slDate(last.end)) : '–') + '</div>'
        + '<div class="slq-acts">' + slqBtn('sleep', '🌙 ' + slEsc(slT('act.sleep')), 'kz-btn primary') + '</div>';
    }
    html += '<div class="slq-acts">' + slqBtn('addlog', '＋ ' + slEsc(slT('act.add'))) + '</div>';
  } else if (area.id === 'feed') {
    const sides = slFeedOn(kid, 'breast')
      ? ['left', 'right'].map(s => slqBtn('breast', slEsc(slT('feed.breast')) + ' · ' + slEsc(slT('side.' + s)), 'kz-btn', { side: s })).join('') : '';
    html += slqTimer(kid, 'feed', sides, '');
    const more = [['bottle', 'feed.bottle'], ['solid', 'feed.solid']].filter(x => slFeedOn(kid, x[0]))
      .map(x => slqBtn('feedform', '＋ ' + slEsc(slT(x[1])), 'kz-btn', { kind: x[0] })).join('');
    if (more) html += '<div class="slq-acts">' + more + '</div>';
    html += slqLastLine(kid, 'feed');
  } else if (area.id === 'diaper') {
    html += '<div class="slq-acts three">' + ['wet', 'solid', 'both'].map(v => slqBtn('diaper', '<span>' + SL_DIAPER_ICON[v] + '</span>' + slEsc(slT('diaper.' + v)), 'kz-btn slq-dia', { v: v })).join('') + '</div>'
      + '<div class="slq-acts">' + slqBtn('form', '＋ ' + slEsc(slT('diaper.details')), 'kz-btn', { type: 'diaper' }) + '</div>' + slqLastLine(kid, 'diaper');
  } else if (area.id === 'tummy') {
    html += slqTimer(kid, 'tummy', slqBtn('tummy', slEsc(slT('tummy.start')), 'kz-btn primary'), '')
      + '<div class="slq-acts">' + slqBtn('form', '＋ ' + slEsc(slT('act.add')), 'kz-btn', { type: 'tummy' }) + '</div>' + slqLastLine(kid, 'tummy');
  } else {
    const label = { growth: 'growth.add', temp: 'temp.add', note: 'note.add' }[area.id];
    html += '<div class="slq-acts">' + slqBtn('form', '＋ ' + slEsc(slT(label)), 'kz-btn primary', { type: area.id }) + '</div>' + slqLastLine(kid, area.id);
  }
  return html + '</div>';
}
function slqWire(area) {
  return (root, close) => {
    if (!root) return;
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-slq]');
      if (!b) return;
      ev.stopPropagation();
      const kid = slqCurrent(area.tab);
      const act = b.dataset.slq;
      if (act === 'kid') { slqKid = b.dataset.id || ''; slqRedraw(); return; }
      if (!kid) return;
      // the actions of the add-on work on the child that is active there
      slActive = kid.id; slStore('active', kid.id);
      const form = (fn) => { if (typeof close === 'function') close(); setTimeout(fn, 60); };
      switch (act) {
        case 'sleep': slStart(); break;
        case 'wake': slStop(); break;
        case 'addlog': form(() => slOpenLog('')); return;
        case 'breast': slStartTimer('feed', { kind: 'breast', side: b.dataset.side }); break;
        case 'tummy': slStartTimer('tummy', { milestone: '' }); break;
        case 'stop': slStopTimer(b.dataset.id); break;
        case 'switch': SL_HANDLERS['feed-switch'] && SL_HANDLERS['feed-switch'](b); break;
        case 'diaper': SL_HANDLERS['diaper-quick'] && SL_HANDLERS['diaper-quick'](b); break;
        case 'feedform': form(() => slOpenEntry('feed', '', { kind: b.dataset.kind })); return;
        case 'form': form(() => slOpenEntry(b.dataset.type, '')); return;
        default: return;
      }
      slqRedraw();
    });
  };
}
function slqOpen(area) {
  const kid = slqCurrent(area.tab);
  if (kid) { slActive = kid.id; slStore('active', kid.id); }
  slTab = area.tab;
  try { setView(SL_VIEW); } catch (e) { /* ignore */ }
}
function slqAvailable(area) {
  return () => {
    try { if (typeof isCurrentUserGuest === 'function' && isCurrentUserGuest()) return false; } catch (e) { /* ignore */ }
    slqReady();
    return slqKidsWith(area.tab).length > 0;
  };
}
// shortcuts for pinn. (registered by slRegister in js/sleep.js)
function slqShortcuts() {
  return SLQ_AREAS.map(area => ({
    id: area.id, c: area.c, g: area.g,
    label: () => slT('tab.' + area.tab),
    available: slqAvailable(area),
    run: () => { try { kzSheetOpen(SL_ADDON + '.' + area.id); } catch (e) { slqOpen(area); } },
    open: () => slqOpen(area),
    sheet: () => slqSheet(area),
    sheetWire: slqWire(area),
  }));
}
window.SL_QUICK_SHORTCUTS = slqShortcuts;
