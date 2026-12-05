/* pinn. – Quick windows of the shortcuts (js/kurzfenster.js, since 1.150.0)
   Part of the pinn. web app (pb_public/index.html). Classic script, no build step: all top-level names share
   one global scope with the other files in js/ (prefix kz…, CSS classes kz-… on the sheet .hp-overlay / .hp-sheet).

   A tap (most apps, since 1.150.2) or a long press (or right click) on an app of the shortcuts tile opens a small
   window at the bottom for exactly this function with its most important actions – e.g. shopping: add an item and tick items off
   (drinking, hand washing and medication come with the add-on "Health" since 1.178.0). The window stays open after an action, so several things can
   be done in a row; every action shows a short notice at the bottom (since 1.150.2). The button "Open" at the bottom
   closes the window and goes to the page of the function (js/kurzbefehle.js → kzOpenPage).
   Every window is built by one function in KZ_SHEETS (returns the HTML of the body); actions are in kzSheetAct. Shortcuts of
   add-ons bring their window (sheet) and its wiring (sheetWire) themselves. */

var kzSheetApp = '';
var kzSheetOpenedAt = 0;
var kzSheetState = {};
var kzSheetTimer = 0;                // timer of a quick window that redraws itself (add-ons: clear it on close)

function kzT(key, vars) { return tk('shortcut.sheet.' + key, vars); }
function kzToday() { return isoDate(new Date()); }
function kzBtn(act, label, extra, cls) {
  return `<button type="button" class="${cls || 'kz-btn'}" data-kzs="${act}"${extra || ''}>${label}</button>`;
}
function kzData(pairs) { return Object.keys(pairs).map(k => ` data-${k}="${escapeHtml(String(pairs[k]))}"`).join(''); }
function kzRow(act, check, text, sub, pairs) {
  return `<button type="button" class="kz-row${check === 'on' ? ' is-on' : ''}" data-kzs="${act}"${kzData(pairs || {})}>
    ${check ? `<span class="kz-check">${check === 'on' ? '✓' : ''}</span>` : ''}
    <span class="kz-row-text">${escapeHtml(text)}</span>${sub ? `<span class="kz-row-sub">${escapeHtml(sub)}</span>` : ''}</button>`;
}
function kzEmpty(text) { return `<p class="kz-empty">${escapeHtml(text)}</p>`; }

/* ---------- Shopping ---------- */
function kzShopListId() { return getShoppingList(kzSheetState.list) ? kzSheetState.list : activeShoppingListId(); }
function kzShopSheet() {
  const listId = kzShopListId();
  const lists = allShoppingLists();
  const open = shoppingItemsOfList(listId).filter(x => !x.done);
  const sel = lists.length > 1 ? `<select class="kz-select" data-kzs-change="shoplist" aria-label="${escapeHtml(kzT('list'))}">${lists.map(l => `<option value="${escapeHtml(l.id)}"${l.id === listId ? ' selected' : ''}>${escapeHtml(l.name)}</option>`).join('')}</select>` : '';
  return `${sel}<div class="kz-add"><input type="text" class="kz-input" id="kzShopInput" data-kz-enter="shopadd" placeholder="${escapeHtml(kzT('shopPlaceholder'))}" autocomplete="off" />${kzBtn('shopadd', escapeHtml(kzT('add')), '', 'kz-btn primary')}</div>` +
    (open.length ? open.slice(0, 8).map(it => kzRow('shoptick', 'off', it.name, it.qty || '', { id: it.id })).join('') + (open.length > 8 ? `<p class="kz-hint">+ ${open.length - 8}</p>` : '') : kzEmpty(kzT('shopEmpty')));
}
function kzShopAdd() {
  const input = document.getElementById('kzShopInput');
  const name = input ? input.value.trim().replace(/\s+/g, ' ') : '';
  if (!name) { if (input) input.focus(); return; }
  const listId = kzShopListId();
  const dup = shoppingItemsOfList(listId).find(it => !it.done && (it.name || '').trim().toLowerCase() === name.toLowerCase());
  if (dup) { finShowToast(kzT('shopDup', { name })); return; }
  const now = Date.now();
  const hist = shoppingHistory.find(x => x.id === shoppingHistoryKey(name));
  const item = { id: 'si' + now + Math.random().toString(36).slice(2, 6), name, qty: (hist && hist.lastQty) || '', note: '', cat: (hist && hist.cat) || '', done: false, createdAt: now, listId };
  const pItem = typeof pantryItemForShopping === 'function' ? pantryItemForShopping({ name }) : null;
  if (pItem) item.pantryId = pItem.id;
  shoppingItems = [item, ...shoppingItems];
  rememberShoppingInput(name, item.qty, undefined);
  persistState();
  try { renderShoppingList(); } catch (e) { /* page not built */ }
  finShowToast(kzT('shopAdded', { name }));
}
function kzShopTick(id) {
  const it = shoppingItems.find(x => x.id === id);
  if (!it) return;
  shoppingItems = shoppingItems.map(x => x.id === id ? { ...x, done: !x.done } : x);
  if (!it.done) finShowToast(kzT('shopTicked', { name: it.name }));
  if (!it.done && it.pantryId && typeof removePantrySiblings === 'function') removePantrySiblings([it]);
  persistState();
  try { renderShoppingList(); } catch (e) { /* page not built */ }
}

/* ---------- Tasks, cleaning plan, events, meals ---------- */
function kzOpenTasks(household) {
  const today = kzToday();
  return deriveTasks().filter(t => !t.done && !!t.household === household && (!t.dueDate || t.dueDate <= today))
    .sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')));
}
function kzTaskSheet(household) {
  const list = kzOpenTasks(household);
  const rows = list.slice(0, 8).map(t => kzRow('task', 'off', t.title, t.dueDate && t.dueDate < kzToday() ? new Date(t.dueDate + 'T12:00:00').toLocaleDateString(sysLocale(), { day: 'numeric', month: 'short' }) : (t.fromTime || ''), { id: t.id })).join('');
  const more = list.length > 8 ? `<p class="kz-hint">+ ${list.length - 8}</p>` : '';
  return (rows ? rows + more : kzEmpty(kzT(household ? 'noCleaning' : 'noTasks'))) + (household ? '' : kzBtn('newtask', '＋ ' + escapeHtml(kzT('newTask')), '', 'kz-btn primary wide'));
}
function kzTaskTick(id) {
  const t = deriveTasks().find(x => x.id === id);
  if (!t) return;
  // Task with its own input (since 1.167.0): the short popup opens instead (it ticks the task off itself)
  if (typeof taskActionFor === 'function' && taskActionFor(t)) { kzSheetClose(); toggleTaskDone(t); return; }
  toggleTaskDone(t);
  finShowToast(kzT('taskDone', { name: t.title }));
}
function kzEventSheet() {
  const today = kzToday();
  const list = events.filter(e => e.date === today && isEventVisibleAsCalendarEntry(e)).sort(calListCompare);
  const rows = list.slice(0, 8).map(ev => `<div class="kz-row static"><span class="kz-row-sub first">${escapeHtml((ev.fullDayFiller || !ev.time) ? tk('cal.allDay') : ev.time + (ev.endTime ? '–' + ev.endTime : ''))}</span><span class="kz-row-text">${escapeHtml(ev.title)}</span></div>`).join('');
  return (rows || kzEmpty(kzT('noEvents'))) + (list.length > 8 ? `<p class="kz-hint">+ ${list.length - 8}</p>` : '') + kzBtn('newevent', '＋ ' + escapeHtml(kzT('newEvent')), '', 'kz-btn primary wide');
}
function kzMealSheet() {
  const today = kzToday();
  const meals = mealPlan.filter(p => p.date === today).sort((a, b) => mealTypeRank(a.mealType) - mealTypeRank(b.mealType));
  const rows = meals.map(p => {
    const recipe = p.recipeId ? recipes.find(r => r.id === p.recipeId) : null;
    const title = recipe ? recipe.title : (p.title || tk('common.untitled'));
    return `<div class="kz-meal"><div class="kz-meal-t"><span>${mealTypeIcon(p.mealType)}</span><b>${escapeHtml(title)}</b><small>${escapeHtml(mealTypeLabel(p.mealType, true))}</small></div>
      <div class="kz-meal-b">${recipe ? kzBtn('recipe', escapeHtml(kzT('recipe')), kzData({ id: recipe.id })) : ''}${p.cooked ? `<span class="kz-done">✓ ${escapeHtml(kzT('cooked'))}</span>` : kzBtn('cooked', '✓ ' + escapeHtml(kzT('cooked')), kzData({ id: p.id }))}</div></div>`;
  }).join('');
  return (rows || kzEmpty(kzT('noMeals'))) + kzBtn('planmeal', '＋ ' + escapeHtml(kzT('planMeal')), '', 'kz-btn primary wide');
}

/* ---------- Home, pantry (the quick windows of the board and the chat come from their add-ons since 1.172.0, the one of the pets since 1.173.0) ---------- */
function kzHomeSheet() {
  const tabs = [['uebersicht', 'homeOverview'], ['garten', 'homeGarden'], ['wartung', 'homeMaint'], ['zaehler', 'homeMeters'], ['maengel', 'homeDefects'], ['kosten', 'homeCosts']];
  return `<div class="kz-chips">${tabs.map(([id, k]) => kzBtn('hsopen', escapeHtml(kzT(k)), kzData({ tab: id }), 'kz-chip')).join('')}</div>`;
}
function kzPantrySheet() {
  const low = pantryItems.filter(p => pantryIsLow(p));
  const exp = pantryItems.filter(p => pantryIsExpiring(p) && !pantryIsLow(p));
  const part = (title, list) => list.length ? `<h5 class="kz-group">${escapeHtml(title)}</h5>` + list.slice(0, 6).map(p => `<div class="kz-row static"><span class="kz-row-text">${escapeHtml(p.name)}</span><span class="kz-row-sub">${escapeHtml(p.qty != null && p.qty !== '' ? String(p.qty) + (p.unit ? ' ' + p.unit : '') : '')}</span></div>`).join('') : '';
  return (part(kzT('pantryLow'), low) + part(kzT('pantryExpiring'), exp)) || kzEmpty(kzT('pantryOk'));
}

/* ---------- Finances ---------- */
function kzExpenseSheet(income) {
  const cats = income ? '' : `<div class="kz-chips">${finActiveCategories().filter(c => c.id !== FIN_INCOME_CATEGORY).map(c => `<button type="button" class="kz-chip${kzSheetState.cat === c.id ? ' on' : ''}" data-kzs="expcat" data-id="${escapeHtml(c.id)}">${escapeHtml(c.icon || '')} ${escapeHtml(i18nT(c.label))}</button>`).join('')}</div>`;
  return `<div class="kz-add"><input type="text" inputmode="decimal" class="kz-input kz-amount" id="kzAmountInput" placeholder="${escapeHtml(kzT('amount'))}" autocomplete="off" /></div>
    <div class="kz-add"><input type="text" class="kz-input" id="kzTitleInput" data-kz-enter="expsave" placeholder="${escapeHtml(kzT(income ? 'incomeTitle' : 'expenseTitle'))}" autocomplete="off" /></div>
    ${cats}${kzBtn('expsave', escapeHtml(kzT('save')), kzData({ income: income ? 1 : 0 }), 'kz-btn primary wide')}`;
}
function kzExpenseSave(income) {
  const raw = (document.getElementById('kzAmountInput') || {}).value || '';
  const title = ((document.getElementById('kzTitleInput') || {}).value || '').trim();
  const amount = parseEuro(raw);
  if (!isFinite(amount) || amount <= 0) { const i = document.getElementById('kzAmountInput'); if (i) i.focus(); return; }
  const category = income ? (finDefaultIncomeCategory() || undefined) : (kzSheetState.cat || undefined);
  const preset = { amountText: (income ? '-' : '') + raw.trim().replace(/^[-−–—]\s*/, ''), title };
  if (category) preset.category = category;
  kzSheetClose();
  // The normal saving path (categories, cash boxes, budget notice): open the form filled in and save it
  openExpenseModal({ preset });
  saveExpenseFromModal();
}
function kzFinanceSheet() {
  return `<div class="kz-chips">${kzBtn('newexp', '− ' + escapeHtml(tk('shortcut.app.ausgabe')), '', 'kz-chip')}${kzBtn('newinc', '+ ' + escapeHtml(tk('shortcut.app.einnahme')), '', 'kz-chip')}</div>`;
}

/* ---------- Safety ---------- */
// SOS (core): the button and below it the place for add-ons (sos.below, e.g. emergency numbers – since 1.175.0)
function kzSosSheet() {
  return `<p class="kz-hint">${escapeHtml(kzT('sosHint'))}</p>${sosButtonHtml('shortcut', 'data-kzs="sos"')}`;
}

var KZ_SHEETS = {
  einkauf: kzShopSheet, aufgabe: () => kzTaskSheet(false), putzplan: () => kzTaskSheet(true), termin: kzEventSheet, kochen: kzMealSheet,
  pflanzen: kzHomeSheet, vorrat: kzPantrySheet,
  ausgabe: () => kzExpenseSheet(false), einnahme: () => kzExpenseSheet(true), finanzen: kzFinanceSheet,
  sos: kzSosSheet,
};

/* ---------- Window ---------- */
function kzSheetEl() {
  let ov = document.getElementById('kzSheetOverlay');
  if (ov) return ov;
  ov = document.createElement('div');
  ov.id = 'kzSheetOverlay';
  ov.className = 'hp-overlay kz-overlay fixed inset-0 hidden';
  ov.addEventListener('click', (e) => {
    if (e.target === ov) { if (Date.now() - kzSheetOpenedAt > 400) kzSheetClose(); return; }
    const b = e.target.closest('[data-kzs]');
    if (b && !b.disabled) kzSheetAct(b.dataset.kzs, b);
  });
  ov.addEventListener('change', (e) => {
    const s = e.target.closest('[data-kzs-change]');
    if (s && s.dataset.kzsChange === 'shoplist') { kzSheetState.list = s.value; kzSheetRender(); }
  });
  ov.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { kzSheetClose(); return; }
    const f = e.target.closest ? e.target.closest('[data-kz-enter]') : null;
    if (f && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); kzSheetAct(f.dataset.kzEnter, f); }
  });
  document.body.appendChild(ov);
  return ov;
}
function kzSheetRender() {
  const a = kzApp(kzSheetApp);
  const ov = document.getElementById('kzSheetOverlay');
  if (!a || !ov) return;
  let body = '';
  // shortcuts of add-ons bring their own quick window (sheet, js/erweiterungen.js, since 1.172.0)
  const sheetOf = a.addon ? (typeof a.sheet === 'function' ? a.sheet : null) : KZ_SHEETS[a.id];
  try { body = (sheetOf || (() => ''))(); } catch (e) { console.error('kurzfenster', a.id, e); body = kzEmpty(tk('shortcut.unavailable')); }
  ov.innerHTML = `<div class="hp-sheet kz-sheet" role="dialog" aria-modal="true" aria-label="${escapeHtml(kzLabel(a))}">
    <div class="kz-sheet-head">${kzIconHtml(a, true)}<div class="kz-sheet-title">${escapeHtml(kzLabel(a))}</div><button type="button" class="hp-x big" data-kzs="close" aria-label="${escapeHtml(tk('common.close'))}">×</button></div>
    <div class="kz-sheet-body">${body}</div>
    <div class="kz-sheet-foot">${kzBtn('open', escapeHtml(kzT('open')) + ' ›', '', 'kz-open')}</div>
  </div>`;
  if (a.addon && typeof a.sheetWire === 'function') { try { a.sheetWire(ov.querySelector('.kz-sheet-body'), kzSheetClose); } catch (e) { console.error('kurzfenster', a.id, e); } }
  if (a.id === 'sos') sosBelowWire(ov.querySelector('.kz-sheet-body'), 'shortcut');
}
async function kzSheetOpen(id) {
  const a = kzApp(id);
  if (!a || !kzAvailable(a)) return;
  if (kzSheetApp === id && !document.getElementById('kzSheetOverlay').classList.contains('hidden')) return;
  kzSheetApp = id;
  kzSheetState = {};
  kzSheetOpenedAt = Date.now();
  const ov = kzSheetEl();
  kzSheetRender();
  ov.classList.remove('hidden');
}
function kzSheetClose() {
  // A running SOS countdown is cancelled with the window (nothing is sent by accident)
  try { if (typeof famSosUntil !== 'undefined' && famSosUntil) famSosPress(); } catch (e) { /* ignore */ }
  clearTimeout(kzSheetTimer);
  const ov = document.getElementById('kzSheetOverlay');
  if (ov) ov.classList.add('hidden');
  kzSheetApp = '';
  try { renderShortcutsTile(); } catch (e) { /* tile not built */ }
}
function kzSheetAct(act, el) {
  const a = kzApp(kzSheetApp);
  if (!a) return;
  // Pop-ups of other pages are only called from inside this function (child lock)
  switch (act) {
    case 'close': kzSheetClose(); return;
    case 'open': kzSheetClose(); kzOpenPage(a.id); return;
    case 'shopadd': kzShopAdd(); { const i = document.getElementById('kzShopInput'); kzSheetRender(); const n = document.getElementById('kzShopInput'); if (n && i) n.focus(); } return;
    case 'shoptick': kzShopTick(el.dataset.id); break;
    case 'task': kzTaskTick(el.dataset.id); setTimeout(kzSheetRender, 120); return;
    case 'newtask': kzSheetClose(); openTaskModal(); return;
    case 'newevent': kzSheetClose(); openAddEventModal(); return;
    case 'planmeal': kzSheetClose(); openMealModal(kzToday(), 'abend'); return;
    case 'recipe': kzSheetClose(); openRecipeDetailPage(el.dataset.id); return;
    case 'cooked': kzMealCooked(el.dataset.id); break;
    case 'hsopen': kzSheetClose(); hsOpen(el.dataset.tab); return;
    case 'expcat': kzSheetState.cat = kzSheetState.cat === el.dataset.id ? '' : el.dataset.id; kzSheetKeepInputs(); return;
    case 'expsave': kzExpenseSave(kzSheetApp === 'einnahme' || el.dataset.income === '1'); return;
    case 'newexp': kzSheetClose(); openExpenseModal(); return;
    case 'newinc': kzSheetClose(); openExpenseModal({ preset: { amountText: '-' } }); return;
    case 'sos': famSosPress(); return;
  }
  kzSheetRender();
}
function kzMealCooked(planId) {
  const p = mealPlan.find(x => x.id === planId);
  markMealCooked(planId, null);
  if (!p) return;
  const recipe = p.recipeId ? recipes.find(r => r.id === p.recipeId) : null;
  finShowToast(kzT('mealCooked', { name: recipe ? recipe.title : (p.title || tk('common.untitled')) }));
}
// Re-draw but keep what was typed into the fields
function kzSheetKeepInputs() {
  const keep = {};
  document.querySelectorAll('#kzSheetOverlay input, #kzSheetOverlay textarea').forEach(i => { if (i.id) keep[i.id] = i.value; });
  kzSheetRender();
  Object.keys(keep).forEach(id => { const i = document.getElementById(id); if (i) i.value = keep[id]; });
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('kurzfenster');
