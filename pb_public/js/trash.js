/* pinn. – Trash (js/trash.js, since 2.9.0)
   Classic script, no build step. The window "Trash": everything that was deleted in the last 30 days, newest first, with
   restore and delete for good. The entries come from the server (pb_hooks/pinn-trash.js), deleted recipes from their own bin
   inside the family data (js/recipeactions.js). Opened under Settings → Profile → Trash and through the search.
   Everybody sees what they deleted themselves, admins also what others deleted (never private entries). */

let trashList = [];
let trashFilter = '';   // '' = all, otherwise the group
let trashBusy = false;

// first part of the kind -> [symbol, text key of the menu]
const TRASH_GROUPS = {
  task: ['✅', 'nav.tasks'], event: ['📅', 'nav.calendar'], expense: ['💶', 'nav.finance'], document: ['📄', 'nav.documents'],
  receipt: ['🧾', 'nav.finance'], recipe: ['🍽️', 'nav.recipes'], recipeCollections: ['🍽️', 'nav.recipes'], mealPlan: ['🍝', 'nav.recipes'],
  shoppingItems: ['🛒', 'nav.lists'], shoppingLists: ['🛒', 'nav.lists'], shoppingPlans: ['🛒', 'nav.lists'], shoppingIngredientRules: ['🛒', 'nav.lists'],
  familyLists: ['📝', 'nav.lists'], listTemplates: ['📝', 'nav.lists'], loans: ['🤝', 'nav.lists'],
  pantryItems: ['🥫', 'nav.pantry'], pantryCategories: ['🥫', 'nav.pantry'], pantryLocations: ['🥫', 'nav.pantry'],
  pinboard: ['📌', 'nav.board'], eventPolls: ['📊', 'nav.calendar'], houseMaintenance: ['🏠', 'nav.home'],
  rooms: ['🧹', 'nav.tasks'], roomSchedules: ['🧹', 'nav.tasks'], trashBins: ['🗑️', 'nav.tasks'], smartDevices: ['💡', 'nav.tasks'],
  schoolProfiles: ['🎒', 'nav.family'], schoolHomework: ['📚', 'nav.family'], schoolLetters: ['✉️', 'nav.family'], schoolClosures: ['🏫', 'nav.family'],
  pets: ['🐾', 'nav.family'], petLog: ['🐾', 'nav.family'], homes: ['🏠', 'nav.home'],
};
function trashGroup(x) { return TRASH_GROUPS[String(x.kind).split('.')[0]] || (x.source === 'fund' ? ['💶', 'nav.finance'] : ['📦', 'contract.docType.other']); }

function trashAllowed() { try { return !!currentUser() && !isCurrentUserGuest() && !childLockActive(); } catch (e) { return false; } }

async function trashLoad() {
  const body = document.getElementById('trashBody');
  try {
    const res = await apiFetch('/api/pinn/trash', { cache: 'no-store' });
    const r = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(r.entries)) throw new Error(r.error || tk('common.error'));
    trashList = r.entries;
  } catch (e) {
    trashList = [];
    if (body) { body.textContent = tk('common.noConnection'); body.dataset.state = 'error'; }
    return;
  }
  const me = currentUser();
  recipeTrashEntries().forEach(x => {
    if (x.by !== me.username && !isCurrentUserAdmin()) return;
    trashList.push({ id: 'recipe:' + x.id, kind: 'recipe', title: x.recipe.title || tk('meal.noTitle'), source: 'recipe', by: x.by || '', mine: x.by === me.username, at: Number(x.deletedAt) || 0, files: 0, parent: '' });
  });
  trashList.sort((a, b) => b.at - a.at);
  trashDraw();
}
function trashEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function trashButton(cls, label, run) {
  const b = trashEl('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', run);
  return b;
}
function trashDraw() {
  const body = document.getElementById('trashBody');
  const chips = document.getElementById('trashChips');
  if (!body) return;
  delete body.dataset.state;
  const groups = [...new Set(trashList.map(x => trashGroup(x)[1]))];
  if (!groups.includes(trashFilter)) trashFilter = '';
  chips.replaceChildren();
  if (groups.length > 1) ['', ...groups].forEach(g => {
    chips.append(trashButton('trash-chip' + (trashFilter === g ? ' is-on' : ''), g ? tk(g) : tk('lists.filterAll'), () => { trashFilter = g; trashDraw(); }));
  });
  document.getElementById('trashEmptyBtn').classList.toggle('hidden', !trashList.length);
  const list = trashList.filter(x => !trashFilter || trashGroup(x)[1] === trashFilter);
  body.replaceChildren();
  if (!list.length) { body.append(trashEl('p', 'trash-none', tk('recipe.trash.empty'))); return; }
  const now = Date.now();
  let day = '';
  list.forEach(x => {
    const d = new Date(x.at);
    const label = d.toLocaleDateString(sysLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
    if (label !== day) { day = label; body.append(trashEl('h4', 'trash-day', label)); }
    const g = trashGroup(x);
    const row = trashEl('div', 'trash-row');
    const text = trashEl('div', 'trash-text');
    text.append(trashEl('div', 'trash-title', x.title || tk('trash.unnamed')));
    const sub = [tk(g[1])];
    if (x.parent) sub.push(x.parent);
    if (!x.mine && x.by) sub.push(x.by);
    sub.push(tk('recipe.trash.daysLeft', { n: Math.max(1, Math.ceil((x.at + RECIPE_TRASH_MS - now) / RECIPE_TRASH_DAY_MS)) }));
    text.append(trashEl('div', 'trash-sub', sub.join(' · ')));
    const del = trashButton('trash-x', '×', () => trashDelete(x));
    del.setAttribute('aria-label', tk('recipe.trash.deleteForever'));
    del.title = tk('recipe.trash.deleteForever');
    row.append(trashEl('span', 'trash-ico', g[0]), text, trashButton('trash-back', tk('recipe.trash.restore'), () => trashRestore(x)), del);
    body.append(row);
  });
}
async function trashCall(url, payload) {
  const res = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const r = await res.json().catch(() => ({}));
  if (!res.ok || r.error) throw new Error(r.error || tk('common.error'));
  return r;
}
async function trashRestore(x) {
  if (trashBusy) return;
  trashBusy = true;
  try {
    if (x.kind === 'recipe') restoreRecipeFromTrash(x.id.slice(7));
    else {
      await areasSettle();
      const r = await trashCall('/api/pinn/trash/restore', { id: x.id });
      if (r.event) trashEventBack(r.event);
      await trashReload(x);
    }
    trashList = trashList.filter(y => y !== x);
    trashDraw();
    finShowToast(tk('trash.restored', { name: x.title || tk('trash.unnamed') }));
  } catch (e) { finShowToast(e.message, true); }
  finally { trashBusy = false; }
}
// Event of a linked calendar: written like a new one, so it reaches iCloud or Google as well
function trashEventBack(ev) {
  const p = parseRawEventForEdit(ev.ics);
  const known = calWritableCalendars().filter(c => c.group !== 'viewOnly').map(c => c.value);
  const calendarName = known.includes(ev.calendarName) ? ev.calendarName : known[0];
  if (!calendarName) throw new Error(tk('event.setupCalendarFirst'));
  const names = p.assigneeIds.map(id => memberLabelRaw(memberById(id))).filter(Boolean);
  queueEventCreate({ title: p.title, calendarName, allDay: p.allDay, startDate: p.startDate, startTime: p.startTime, endDate: p.endDate || p.startDate, endTime: p.endTime,
    location: p.location, notes: names.length ? (p.notes ? p.notes + '\n\n' : '') + buildAssignLine(names) : p.notes, url: p.url,
    repeat: p.repeat, repeatInterval: p.repeatInterval, repeatEnd: p.repeatEnd, repeatCount: p.repeatCount, repeatUntil: p.repeatUntil, alert: p.alert });
  rebuildEvents();
  renderCalendar();
  flushOutbox();
}
// Fetches what came back, so it is there when the window closes
async function trashReload(x) {
  if (x.source === 'area') { areaLoadedAt = 0; await areasRefresh(); }
  else if (x.source === 'fund') { fundsLoadedAt = 0; await fundsLoad(true); }
  else if (x.kind === 'task') await loadTaskRecords();
  else if (x.kind === 'event') { await syncAppleCalendarFile(false); }
  else if (x.kind === 'expense') await loadExpenses();
  else if (x.kind === 'document') await loadDocuments(true);
  else if (x.kind === 'receipt') { await loadFinDocs(true); finDocsChanged(); }
}
async function trashDelete(x) {
  if (!confirm(tk('recipe.trash.confirmForever', { name: x.title || tk('trash.unnamed') }))) return;
  try {
    if (x.kind === 'recipe') removeRecipeForever(x.id.slice(7));
    else await trashCall('/api/pinn/trash/delete', { id: x.id });
    trashList = trashList.filter(y => y !== x);
    trashDraw();
  } catch (e) { finShowToast(e.message, true); }
}
async function trashEmptyAll() {
  if (!confirm(tk('trash.confirmEmpty'))) return;
  try {
    await trashCall('/api/pinn/trash/empty', {});
    trashList.filter(x => x.kind === 'recipe').forEach(x => removeRecipeForever(x.id.slice(7)));
    trashList = [];
    trashDraw();
  } catch (e) { finShowToast(e.message, true); }
}
function openTrash() {
  if (!trashAllowed()) return;
  undoCommit();
  document.getElementById('trashModal').classList.remove('hidden');
  document.getElementById('trashBody').textContent = tk('common.loading');
  // what was deleted a moment ago has to reach the server first
  Promise.all([areasSettle(), flushOutbox()]).catch(() => {}).then(trashLoad);
}
function closeTrash() { document.getElementById('trashModal').classList.add('hidden'); }
document.getElementById('openTrashBtn').addEventListener('click', openTrash);
document.getElementById('closeTrashBtn').addEventListener('click', closeTrash);
document.getElementById('trashEmptyBtn').addEventListener('click', trashEmptyAll);
document.getElementById('trashModal').addEventListener('click', (e) => { if (e.target.id === 'trashModal') closeTrash(); });

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('trash');
