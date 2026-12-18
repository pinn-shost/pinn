/* pinn. – Settings (js/settings.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: family name, living arrangement (family or shared flat), settings page and member list,
   categories directly on the pages, default view, theme colours, dark mode, language setting and data reset. */

/* ==========================================================
   Settings
   ========================================================== */
function renderLastName() { document.getElementById('lastNameDisplay').textContent = lastName; }

/* ---------- Living arrangement: family or shared flat (WG) ----------
   Stored in the family data (field "wohnform"), so it applies to all profiles and devices.
   The language layer (PINN_I18N) then uses the flat share variants of the texts ("<key>#wg") – family → WG,
   family members → flatmates etc. –; pinn. reloads once after a change. */
function isHouseholdWG() { return householdType === 'shared_flat'; }
function applyHouseholdType(soft) {
  renderHouseholdTypeSetting();
  if (window.PINN_I18N && PINN_I18N.setLivingType) PINN_I18N.setLivingType(householdType, soft);
}
function renderHouseholdTypeSetting() {
  const admin = isCurrentUserAdmin();
  document.querySelectorAll('.household-type-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.householdType === householdType);
    b.disabled = !admin;
    b.classList.toggle('opacity-60', !admin && b.dataset.householdType !== householdType);
  });
  const input = document.getElementById('settingsLastName');
  if (input) input.placeholder = isHouseholdWG() ? tk('settings.members.flatshareName') : tk('settings.members.lastName');
  applyWgKidVisibility();
}

/* ---------- Shared flat: hide child features ----------
   A shared flat usually has no children: child lock, kids page, pocket money, junior depots and
   the child notifications are hidden. Anything already set up (e.g. an active child lock or
   existing pocket money) stays visible so it can still be edited or switched off.
   The data itself is always kept. */
function wgHidesKids() { return isHouseholdWG(); }
function wgHasKidData() {
  try { return members.some(m => isKidPageEnabled(m) || memberIsChild(m) || /^(kind|tochter|sohn)$/i.test(String(m.role || '').trim())); } catch (e) { return false; }
}
function wgShowAllowanceTab() {
  if (!wgHidesKids()) return true;
  try { return finAllowanceKids().length > 0; } catch (e) { return true; }
}
function applyWgKidVisibility() {
  const hideKidPush = wgHidesKids() && !wgHasKidData();
  ['pushKidTaskRow', 'pushKidAllDoneRow', 'pushKidHint'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('hidden', hideKidPush);
  });
  const tab = document.getElementById('finTabAllowanceBtn');
  if (tab) tab.classList.toggle('hidden', !wgShowAllowanceTab());
}
document.querySelectorAll('.household-type-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    const v = btn.dataset.householdType === 'shared_flat' ? 'shared_flat' : 'family';
    if (v === householdType) return;
    if (!isCurrentUserAdmin()) { alert(tk('settings.household.adminOnly')); return; }
    if (!confirm(tk('settings.household.confirm'))) return;
    householdType = v;
    renderHouseholdTypeSetting();
    btn.disabled = true;
    try { await persistState(); } catch (e) { /* stays saved locally and is submitted later */ }
    applyHouseholdType(false);
  });
});

function renderSettings() {
  renderAccountSettings();
  document.getElementById('settingsLastName').value = lastName;
  renderHouseholdTypeSetting();
  renderAppleCalendarSummary();
  refreshAppleServerStatus();
  renderHomeSettings();
  loadHome();
  renderOverviewSettings();
  loadBirthdays(false);
  document.querySelectorAll('.done-task-cleanup-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.cleanupDays) === doneTaskCleanupDays));
  renderDoneAnimationSetting();

  renderSettingsMemberList();

  document.getElementById('darkModeToggle').checked = document.documentElement.classList.contains('dark');
  if (typeof darkAutoSyncInputs === 'function') darkAutoSyncInputs();
  document.getElementById('colorPaper').value = themeColors.paper;
  document.getElementById('colorPine').value = themeColors.pine;
  document.getElementById('colorMustard').value = themeColors.mustard;

  document.querySelectorAll('.default-view-mode-btn-desktop').forEach(b => b.classList.toggle('active', b.dataset.defaultViewMode === defaultViewModeDesktop));
  document.getElementById('defaultViewScopeSelectDesktop').value = defaultViewScopeDesktop;
  document.querySelectorAll('.default-view-mode-btn-mobile').forEach(b => b.classList.toggle('active', b.dataset.defaultViewMode === defaultViewModeMobile));
  document.getElementById('defaultViewScopeSelectMobile').value = defaultViewScopeMobile;

  renderShoppingSettings();
  paCall('security.settingsAccess'); // Security: family admins only (add-on "sicherheit" since 1.180.0; the card stays hidden without it)
  if (typeof mlsRenderCardAccess === 'function') mlsRenderCardAccess(); // Lock menus: not for guests / dashboard (js/menulock.js)
  if (typeof nbRenderSettings === 'function') nbRenderSettings(); // Menu bar at the bottom: not for guests (js/menubar.js, since 1.181.0)
  if (typeof srRenderSettings === 'function') srRenderSettings(); // Streaks & medals (js/streaks.js, since 1.186.0)
  if (typeof paRenderCard === 'function') paRenderCard(); // Add-ons: card for admins + own cards of the add-ons (js/extensioncard.js)
  if (typeof setmRefresh === 'function') setmRefresh(); // the menu of the settings page (js/settingsmenu.js, since 1.184.0)
}

// Opens a settings card – also one inside another card (e.g. Admin → System) – together with every card around it and
// scrolls to it. target: element or ID. Used by the search, deep links and "Add guest" (since 1.164.0).
// Since 1.184.0 the menu of the settings page opens the entry that shows it (js/settingsmenu.js).
function openSettingsCard(target) {
  const el = typeof target === 'string' ? document.getElementById(target) : target;
  if (!el) return;
  try { if (typeof setmOpenTarget === 'function' && setmOpenTarget(el)) return; } catch (e) { console.warn('[settings]', e); }
  const chain = [];
  for (let d = el; d && d.id !== 'settingsView'; d = d.parentElement) if (d.tagName === 'DETAILS') chain.unshift(d);
  chain.forEach(d => { d.open = true; });
  setTimeout(() => { try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* ignore */ } }, 160);
}

// Family members in the settings - with their linked profile. Creating and removing only for
// admins, because the profile is created or deleted along with the member.
function renderSettingsMemberList() {
  const list = document.getElementById('settingsMemberList');
  const admin = isCurrentUserAdmin();
  document.getElementById('settingsAddMember').classList.toggle('hidden', !admin);
  list.innerHTML = '';
  const unlinked = members.filter(m => !profileForMember(m.id));
  if (admin && unlinked.length) {
    const hint = document.createElement('p');
    hint.className = 'text-xs text-mustard';
    hint.textContent = tk('settings.members.unlinked', { n: unlinked.length });
    list.appendChild(hint);
  }
  members.forEach(m => {
    const profile = profileForMember(m.id);
    const profileText = profile
      ? `<span class="text-ink/40">${escapeHtml(tk('settings.members.profile', { name: profile.username }))}</span>`
      : `<span class="text-mustard">${escapeHtml(tk('settings.members.noProfile'))}</span>`;
    const row = document.createElement('div');
    row.className = 'flex items-center gap-3 px-3 py-2 rounded-lg border border-ink/10 bg-white';
    row.innerHTML = `
      <span class="w-8 h-8 rounded-full overflow-hidden border-2 shrink-0" style="border-color:${memberBorderColor(m)}">${memberAvatarInnerHTML(m)}</span>
      <div class="flex-1 min-w-0">
        <div class="text-sm font-medium truncate">${escapeHtml(m.name)}</div>
        <div class="text-xs text-ink/40 truncate">${escapeHtml(i18nT(m.role) || '–')} · ${escapeHtml(tk(m.displayMode === 'role' ? 'settings.members.showsRole' : 'settings.members.showsName'))} ${profileText}${!admin && memberIsChild(m) ? ' · ' + escapeHtml((memberKidsOnly(m) ? memberKidsOnlyLabel(m) : tk('settings.members.childLock'))) : ''}</div>
        ${admin && !(wgHidesKids() && !memberIsChild(m)) ? memberTypeHtml(m, profile) : ''}
      </div>
      ${canEditMember(m) ? `<button class="edit-settings-member text-ink/30 hover:text-pine text-xs shrink-0" data-id="${m.id}">${escapeHtml(tk('common.edit'))}</button>` : ''}
      ${admin ? `<button class="del-settings-member text-ink/30 hover:text-red-500 text-xs shrink-0" data-id="${m.id}">${escapeHtml(tk('common.remove'))}</button>` : ''}
    `;
    list.appendChild(row);
  });
  list.querySelectorAll('.edit-settings-member').forEach(btn => btn.addEventListener('click', () => openMemberModal(btn.dataset.id)));
  list.querySelectorAll('.del-settings-member').forEach(btn => btn.addEventListener('click', () => removeMemberWithProfile(btn.dataset.id)));
  list.querySelectorAll('[data-member-type]').forEach(btn => btn.addEventListener('click', () => {
    if (btn.disabled) return;
    setMemberType(btn.dataset.memberType, btn.dataset.memberTypeFor);
  }));
  list.querySelectorAll('[data-kids-only]').forEach(cb => cb.addEventListener('change', () => {
    setMemberType(cb.checked ? 'kidsOnly' : 'child', cb.dataset.kidsOnly);
  }));
  const hint = document.getElementById('childLockHint');
  if (hint) hint.classList.toggle('hidden', !admin || (wgHidesKids() && !members.some(memberIsChild)));
  applyWgKidVisibility();
}

/* ---------- Adult or child (since 1.134.0) ----------
   Adult: no restrictions. Child: child lock (PIN and password like everyone else, the app with the child
   lock rules). Child + "kids' page only": nothing but the kids' page, opens at the dashboard with a tap
   (no PIN, no password). Stored in the member: childLock, kidsOnly (false = explicitly off) and kid.enabled. */
function memberIsChild(m) { return !!(m && (m.childLock || memberKidsOnly(m))); }
// For a member that is linked to a baby the add-on "Baby" calls the switch "Baby page only" (same switch kidsOnly, nothing changes on the server)
function memberKidsOnlyLabel(m) {
  let l = '';
  try { l = typeof paCall === 'function' ? paCall('kidpage.label', m.id) : ''; } catch (e) { l = ''; }
  return typeof l === 'string' && l ? l : tk('settings.members.kidsPageOnly');
}
function memberTypeHtml(m, profile) {
  const me = currentMember();
  const self = !!(me && me.id === m.id);
  const locked = !!(profile && (profile.role === 'admin' || profile.role === 'guest')) || self;
  const why = self ? tk('settings.members.lockSelf') : tk('settings.members.lockAdmin');
  const child = !locked && memberIsChild(m);
  const only = child && memberKidsOnly(m);
  const id = kidAttr(m.id);
  const dis = locked ? ' disabled' : '';
  return `<div class="member-type-wrap${locked ? ' is-disabled' : ''}" title="${escapeHtml(locked ? why : tk('settings.members.lockTitle'))}">
      <div class="member-type-seg" role="group" aria-label="${escapeHtml(tk('settings.members.accountType'))}">
        <button type="button" class="member-type-btn${child ? '' : ' active'}" data-member-type="adult" data-member-type-for="${id}"${dis}>${escapeHtml(tk('settings.members.adult'))}</button>
        <button type="button" class="member-type-btn${child ? ' active' : ''}" data-member-type="child" data-member-type-for="${id}"${dis}>${escapeHtml(tk('settings.members.child'))}</button>
      </div>
      ${child && (only || kidsAddonOn() || kidPageAddonTakes(m.id)) ? `<label class="member-lock-row">
        <span class="ov-set-switch"><input type="checkbox" data-kids-only="${id}" ${only ? 'checked' : ''} /><span class="ov-track"></span><span class="ov-knob"></span></span>
        <span>${escapeHtml(memberKidsOnlyLabel(m))}</span>
      </label>` : ''}
    </div>`;
}
// type: 'adult' | 'child' | 'kidsOnly'
function setMemberType(type, memberId) {
  const m = memberById(memberId);
  if (!m || !isCurrentUserAdmin()) return;
  const profile = profileForMember(m.id);
  const me = currentMember();
  if ((profile && (profile.role === 'admin' || profile.role === 'guest')) || (me && me.id === m.id)) return;
  if (type === 'adult') {
    delete m.childLock;
    m.kidsOnly = false;
  } else if (type === 'child') {
    m.childLock = true;
    m.kidsOnly = false;
  } else if (type === 'kidsOnly') {
    m.childLock = true;
    m.kidsOnly = true;
    // the kids' page must exist - switch it on (with the default tasks if there are none yet)
    if (!isKidPageEnabled(m)) {
      const cfg = normalizeKidConfig(m.kid);
      cfg.enabled = true;
      if (!cfg.tasks.length) cfg.tasks = kidDefaultTasks();
      m.kid = { ...(m.kid || {}), ...cfg };
    }
  }
  saveMembers();
  renderSettingsMemberList();
  renderMemberChips();
  applyRoleRestrictions();
}

async function removeMemberWithProfile(memberId) {
  const m = memberById(memberId);
  if (!m) return;
  const profile = profileForMember(memberId);
  const u = currentUser();
  if (profile && u && profile.id === u.id) {
    alert(tk('settings.members.removeSelf'));
    return;
  }
  const question = profile
    ? tk('settings.members.removeWithProfileConfirm', { name: m.name, profile: profile.username })
    : tk('settings.members.removeConfirm', { name: m.name });
  if (!confirm(question)) return;
  if (profile) {
    try {
      await postJson('/api/pinn/users/delete', { id: profile.id });
    } catch (e) {
      alert(e.message);
      return;
    }
    await loadFamilyProfiles();
  }
  members = members.filter(x => x.id !== memberId);
  activeMemberFilter.delete(memberId);
  saveMembers();
  renderMemberChips();
  renderSettings();
}

/* ---------- Categories directly on the pages ----------
   Recipe categories and kitchen appliances (slider icon on the Recipes page) as well as
   household categories (slider icon on the Household page) - in the style of the Pantry page.
   Changes apply immediately: rename when leaving the field, enable/disable with a switch,
   delete with ×. If entries are still in use, the move dialog asks for the target. */
const CAT_EDITOR_TARGETS = { recipes: 'recipeCategoryEditor', devices: 'kitchenToolEditor', household: 'cleaningCategoryEditor' };
// Usage counter per editor (plural forms come from the language file)
const CAT_EDITOR_COUNT = { recipes: 'cat.countRecipes', devices: 'cat.countRecipes', household: 'cat.countCleanings' };
let catEditorNewRow = null; // Area with a freshly added, still empty row

function catEditorEntries(domain) {
  if (domain === 'recipes') return recipeCategories.map(c => ({ key: c, label: c, active: categoryActive[c] !== false, count: recipes.filter(r => (r.categories || []).includes(c)).length }));
  if (domain === 'devices') return kitchenTools.map(t => ({ key: t.id, label: t.label, active: t.active !== false, count: recipes.filter(r => (r.tools || []).includes(t.id)).length }));
  return cleaningCategories.map(c => ({ key: c.id, label: c.label, active: c.active !== false, count: roomSchedules.filter(s => s.category === c.id).length }));
}

function renderCategoryEditor(domain) {
  const wrap = document.getElementById(CAT_EDITOR_TARGETS[domain]);
  if (!wrap) return;
  const toggleHtml = (checked) => `
      <label class="flex items-center cursor-pointer shrink-0" title="${escapeHtml(tk('cat.active'))}">
        <span class="relative inline-block w-11 h-6">
          <input type="checkbox" data-action="toggle" class="peer sr-only" ${checked ? 'checked' : ''} />
          <span class="absolute inset-0 rounded-full bg-ink/20 peer-checked:bg-pine transition"></span>
          <span class="absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white transition peer-checked:translate-x-5"></span>
        </span>
      </label>`;
  let html = catEditorEntries(domain).map(e => `
    <div class="flex items-center gap-2" data-key="${escapeHtml(e.key)}">
      <div class="flex-1 min-w-0">
        <input type="text" data-field="label" value="${escapeHtml(i18nT(e.label))}" maxlength="40" enterkeyhint="done" autocomplete="off" class="w-full min-w-0 rounded-lg border border-ink/15 px-2.5 py-1.5 text-base ${e.active ? '' : 'text-ink/40'}" aria-label="${escapeHtml(tk('common.name'))}" />
        ${e.count ? `<div class="text-[11px] text-ink/40 mt-0.5">${escapeHtml(tk(CAT_EDITOR_COUNT[domain], { n: e.count }))}</div>` : ''}
      </div>
      ${toggleHtml(e.active)}
      <button type="button" data-action="delete" class="shrink-0 w-8 h-8 rounded-lg text-ink/40 hover:text-red-500 hover:bg-red-50 grid place-items-center text-lg leading-none" aria-label="${escapeHtml(tk('common.delete'))}">×</button>
    </div>`).join('');
  if (catEditorNewRow === domain) {
    html += `
    <div class="flex items-center gap-2" data-new="1">
      <input type="text" data-field="new" maxlength="40" enterkeyhint="done" autocomplete="off" placeholder="${escapeHtml(domain === 'devices' ? tk('cat.newTool') : domain === 'household' ? tk('cat.newHousehold') : tk('cat.newRecipe'))}" class="flex-1 min-w-0 rounded-lg border border-ink/15 px-2.5 py-1.5 text-base" aria-label="${escapeHtml(tk('common.name'))}" />
      <span class="w-8 shrink-0"></span>
    </div>`;
  }
  wrap.innerHTML = html || '<p class="text-xs text-ink/40 italic">' + escapeHtml(tk('cat.empty')) + '</p>';

  wrap.querySelectorAll('[data-key]').forEach(row => {
    const key = row.dataset.key;
    const entry = () => catEditorEntries(domain).find(e => e.key === key);
    const input = row.querySelector('input[data-field="label"]');
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); input.blur(); } });
    input.addEventListener('change', () => renameCategoryEntry(domain, key, input.value));
    const toggle = row.querySelector('input[data-action="toggle"]');
    toggle.addEventListener('change', () => {
      const e = entry();
      if (!e) return;
      if (toggle.checked) { setCategoryEntryActive(domain, key); return; }
      requestCategoryChange(domain, key, e.label, 'hide', () => { toggle.checked = true; });
    });
    row.querySelector('[data-action="delete"]').addEventListener('click', () => {
      const e = entry();
      if (!e) return;
      if (!confirm(tk(domain === 'devices' ? 'cat.confirmDeleteTool' : 'cat.confirmDeleteCat', { name: i18nT(e.label) }))) return;
      requestCategoryChange(domain, key, e.label, 'delete', null);
    });
  });
  const newInput = wrap.querySelector('input[data-field="new"]');
  if (newInput) {
    newInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); newInput.blur(); } });
    newInput.addEventListener('change', () => {
      if (addCategoryEntry(domain, newInput.value)) { catEditorNewRow = null; afterCategoryEdit(domain); }
    });
    newInput.addEventListener('blur', () => setTimeout(() => {
      if (catEditorNewRow !== domain || !newInput.isConnected || newInput.value.trim()) return;
      catEditorNewRow = null;
      renderCategoryEditor(domain);
    }, 0));
  }
}
function renderCategoryEditors() {
  Object.keys(CAT_EDITOR_TARGETS).forEach(renderCategoryEditor);
}
// After every change: redraw popups and the affected page
function afterCategoryEdit(domain) {
  renderCategoryEditors();
  if ((domain === 'recipes' || domain === 'devices') && currentView === 'recipes') {
    const detail = document.getElementById('recipeDetailView');
    if (!detail || detail.classList.contains('hidden')) renderRecipesForCurrentView();
  }
  if (domain === 'household' && currentView === 'household') renderRoomList();
}
function setCategoryEntryActive(domain, key) {
  if (domain === 'recipes') categoryActive[key] = true;
  else if (domain === 'devices') { const t = kitchenToolById(key); if (t) t.active = true; }
  else { const c = cleaningCategoryById(key); if (c) c.active = true; }
  persistState();
  afterCategoryEdit(domain);
}
function addCategoryEntry(domain, rawLabel) {
  const label = String(rawLabel || '').trim();
  if (!label) return false;
  if (catEditorEntries(domain).some(e => e.label.toLowerCase() === label.toLowerCase())) {
    alert(tk('cat.exists', { name: label }));
    return false;
  }
  if (domain === 'recipes') { recipeCategories.push(label); categoryActive[label] = true; }
  else if (domain === 'devices') kitchenTools.push({ id: 'tool' + Date.now(), label, active: true });
  else cleaningCategories.push({ id: 'cat' + Date.now(), label, active: true });
  persistState();
  return true;
}
async function renameCategoryEntry(domain, key, rawLabel) {
  const label = String(rawLabel || '').trim();
  const entries = catEditorEntries(domain);
  const cur = entries.find(e => e.key === key);
  if (!cur) return;
  if (!label || label === cur.label || label === i18nT(cur.label)) { renderCategoryEditor(domain); return; }
  if (entries.some(e => e.key !== key && e.label.toLowerCase() === label.toLowerCase())) {
    alert(tk('cat.exists', { name: label }));
    renderCategoryEditor(domain);
    return;
  }
  let oldHouseholdTitles = [];
  if (domain === 'recipes') {
    // Recipe categories are assigned by their name - carry all references along
    recipeCategories = recipeCategories.map(c => c === key ? label : c);
    categoryActive[label] = categoryActive[key] !== false;
    delete categoryActive[key];
    recipes.forEach(r => { if (r.categories && r.categories.includes(key)) r.categories = r.categories.map(c => c === key ? label : c); });
    if (recipeFilterCategory === key) recipeFilterCategory = label;
  } else if (domain === 'devices') {
    const t = kitchenToolById(key);
    if (t) t.label = label;
  } else {
    const c = cleaningCategoryById(key);
    if (!c) return;
    // The household tasks carry the category name in the title ("Category: Room"; js/textcore.js taskTitle)
    oldHouseholdTitles = roomSchedules.filter(s => s.category === key).map(s => {
      const room = rooms.find(r => r.id === s.roomId);
      return PINN_TEXTKERN.taskTitle.cleaningBoth(c.label, room ? room.name : '');
    });
    c.label = label;
  }
  afterCategoryEdit(domain);
  await persistState();
  if (oldHouseholdTitles.length) resyncHouseholdAfterRename(oldHouseholdTitles);
}
// Remove today's tasks with the old category name and recreate them with the new name
async function resyncHouseholdAfterRename(oldTitles) {
  try {
    const done = new Set();
    for (const titles of oldTitles) {
      if (done.has(titles[0])) continue;
      done.add(titles[0]);
      await apiFetch('/api/delete-today-household-task', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: titles[0], titles }) });
    }
    await apiFetch('/api/pinn/tasks/household-now', { method: 'POST' });
    await loadTaskRecords();
  } catch (err) {
    // A silent failure is ok - the next regular run catches up.
  }
}

// Open/close popups (no confirmation on close - changes are already saved)
function openCategorySettingsModal(modalId) {
  catEditorNewRow = null;
  renderCategoryEditors();
  document.getElementById(modalId).classList.remove('hidden');
}
function closeCategorySettingsModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal.contains(document.activeElement)) document.activeElement.blur(); // apply a pending rename
  modal.classList.add('hidden');
  catEditorNewRow = null;
}
['recipeSettingsModal', 'householdSettingsModal'].forEach(modalId => {
  const modal = document.getElementById(modalId);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeCategorySettingsModal(modalId); });
});
document.getElementById('closeRecipeSettingsBtn').addEventListener('click', () => closeCategorySettingsModal('recipeSettingsModal'));
document.getElementById('doneRecipeSettingsBtn').addEventListener('click', () => closeCategorySettingsModal('recipeSettingsModal'));
document.getElementById('closeHouseholdSettingsBtn').addEventListener('click', () => closeCategorySettingsModal('householdSettingsModal'));
document.getElementById('doneHouseholdSettingsBtn').addEventListener('click', () => closeCategorySettingsModal('householdSettingsModal'));
document.getElementById('openHouseholdSettingsBtn').addEventListener('click', () => openCategorySettingsModal('householdSettingsModal'));
document.getElementById('householdRoomFilter').addEventListener('change', (e) => { householdFilterRoom = e.target.value; renderRoomList(); });
document.getElementById('householdCategoryFilter').addEventListener('change', (e) => { householdFilterCategory = e.target.value; renderRoomList(); });
document.querySelectorAll('.cat-editor-add-btn').forEach(btn => btn.addEventListener('click', () => {
  const domain = btn.dataset.catAdd;
  const open = document.querySelector(`#${CAT_EDITOR_TARGETS[domain]} input[data-field="new"]`);
  if (open) { open.focus(); return; }
  catEditorNewRow = domain;
  renderCategoryEditor(domain);
  const input = document.querySelector(`#${CAT_EDITOR_TARGETS[domain]} input[data-field="new"]`);
  if (input) setTimeout(() => input.focus(), 30);
}));

// Generalized move-before-delete/hide logic, shared by recipe AND
// household categories. "key" is the category name itself for recipes, the
// category ID for household - so a single function serves both areas.
let pendingReassign = null; // { domain: 'recipes'|'household', key, action: 'hide'|'delete' }

function requestCategoryChange(domain, key, label, action, revertFn) {
  const affected = domain === 'recipes' ? recipes.filter(r => (r.categories || []).includes(key))
    : domain === 'household' ? roomSchedules.filter(s => s.category === key)
    : recipes.filter(r => (r.tools || []).includes(key));
  const options = domain === 'recipes' ? recipeCategories.filter(c => c !== key && categoryActive[c] !== false).map(c => ({ key: c, label: c }))
    : domain === 'household' ? cleaningCategories.filter(c => c.id !== key && c.active !== false).map(c => ({ key: c.id, label: c.label }))
    : kitchenTools.filter(t => t.id !== key && t.active !== false).map(t => ({ key: t.id, label: t.label }));
  // Text keys: recipe categories and kitchen tools use the …Recipes… texts, household categories the …Cleanings… texts
  const hide = action === 'hide';
  const K = domain === 'household'
    ? { blocked: hide ? 'cat.blockedCleaningsHide' : 'cat.blockedCleaningsDelete', text: hide ? 'cat.reassignCleaningsHide' : 'cat.reassignCleaningsDelete', target: 'cat.reassign.moveCleanings' }
    : { blocked: hide ? 'cat.blockedRecipesHide' : 'cat.blockedRecipesDelete', text: hide ? 'cat.reassignRecipesHide' : 'cat.reassignRecipesDelete', target: 'cat.reassign.moveRecipes' };
  const shown = i18nT(label);

  if (affected.length === 0) {
    applyCategoryChange(domain, key, action, null);
    return;
  }

  if (options.length === 0) {
    if (revertFn) revertFn();
    alert(tk(K.blocked, { name: shown, n: affected.length }));
    return;
  }

  if (revertFn) revertFn(); // Only switch the UI (toggle) for real after confirmation
  pendingReassign = { domain, key, action };
  document.getElementById('categoryReassignTitle').textContent = action === 'hide' ? tk('cat.reassign.hideTitle') : tk('cat.reassign.deleteTitle');
  document.getElementById('categoryReassignText').textContent = tk(K.text, { name: shown, n: affected.length });
  document.getElementById('categoryReassignTargetLabel').textContent = tk(K.target);
  const targetSelect = document.getElementById('categoryReassignTarget');
  targetSelect.innerHTML = options.map(o => `<option value="${escapeHtml(o.key)}">${escapeHtml(i18nT(o.label))}</option>`).join('');
  document.getElementById('confirmCategoryReassign').textContent = action === 'hide' ? tk('cat.reassign.moveHide') : tk('cat.reassign.moveDelete');
  document.getElementById('categoryReassignModal').classList.remove('hidden');
  armModalSnapshot('categoryReassignModal');
}

function applyCategoryChange(domain, key, action, targetKey) {
  if (targetKey) {
    if (domain === 'recipes') recipes.forEach(r => {
      if (!r.categories || !r.categories.includes(key)) return;
      const withoutOld = r.categories.filter(c => c !== key);
      r.categories = withoutOld.includes(targetKey) ? withoutOld : [...withoutOld, targetKey];
    });
    else if (domain === 'household') roomSchedules.forEach(s => { if (s.category === key) s.category = targetKey; });
    else recipes.forEach(r => {
      if (!r.tools || !r.tools.includes(key)) return;
      const withoutOld = r.tools.filter(t => t !== key);
      r.tools = withoutOld.includes(targetKey) ? withoutOld : [...withoutOld, targetKey];
    });
  } else if (domain === 'devices' && action === 'delete') {
    // No target selection (nothing affected or no replacement) - simply remove the references
    recipes.forEach(r => { if (r.tools) r.tools = r.tools.filter(t => t !== key); });
  } else if (domain === 'recipes' && action === 'delete') {
    recipes.forEach(r => { if (r.categories) r.categories = r.categories.filter(c => c !== key); });
  }
  if (action === 'hide') {
    if (domain === 'recipes') categoryActive[key] = false;
    else if (domain === 'household') { const cat = cleaningCategoryById(key); if (cat) cat.active = false; }
    else { const tool = kitchenToolById(key); if (tool) tool.active = false; }
  } else {
    if (domain === 'recipes') { recipeCategories = recipeCategories.filter(c => c !== key); delete categoryActive[key]; }
    else if (domain === 'household') cleaningCategories = cleaningCategories.filter(c => c.id !== key);
    else kitchenTools = kitchenTools.filter(t => t.id !== key);
  }
  if (domain === 'recipes' || domain === 'devices') saveRecipes();
  persistState();
  afterCategoryEdit(domain);
}

function closeCategoryReassignModal() {
  pendingReassign = null;
  document.getElementById('categoryReassignModal').classList.add('hidden');
  renderCategoryEditors(); // Reset the switch state (entry stays active)
}
document.getElementById('cancelCategoryReassign').addEventListener('click', () => attemptCloseModal('categoryReassignModal', closeCategoryReassignModal));
wireModalOutsideClick('categoryReassignModal', closeCategoryReassignModal);

document.getElementById('confirmCategoryReassign').addEventListener('click', () => {
  if (!pendingReassign) return;
  const target = document.getElementById('categoryReassignTarget').value;
  applyCategoryChange(pendingReassign.domain, pendingReassign.key, pendingReassign.action, target);
  pendingReassign = null;
  document.getElementById('categoryReassignModal').classList.add('hidden');
});

document.getElementById('settingsSaveLastName').addEventListener('click', async () => {
  const val = document.getElementById('settingsLastName').value.trim();
  if (!val) return;
  lastName = val;
  renderLastName();
  await persistState();
});

document.querySelectorAll('.default-view-mode-btn-desktop').forEach(btn => {
  btn.addEventListener('click', () => {
    defaultViewModeDesktop = btn.dataset.defaultViewMode;
    document.querySelectorAll('.default-view-mode-btn-desktop').forEach(b => b.classList.toggle('active', b === btn));
    savePersonalDesign();
  });
});
document.getElementById('defaultViewScopeSelectDesktop').addEventListener('change', (e) => {
  defaultViewScopeDesktop = e.target.value;
  savePersonalDesign();
});
document.querySelectorAll('.default-view-mode-btn-mobile').forEach(btn => {
  btn.addEventListener('click', () => {
    defaultViewModeMobile = btn.dataset.defaultViewMode;
    document.querySelectorAll('.default-view-mode-btn-mobile').forEach(b => b.classList.toggle('active', b === btn));
    savePersonalDesign();
  });
});
document.getElementById('defaultViewScopeSelectMobile').addEventListener('change', (e) => {
  defaultViewScopeMobile = e.target.value;
  savePersonalDesign();
});

function handleThemeColorChange() {
  themeColors = {
    paper: document.getElementById('colorPaper').value,
    pine: document.getElementById('colorPine').value,
    mustard: document.getElementById('colorMustard').value,
  };
  applyTheme();
  savePersonalDesign();
}
document.getElementById('colorPaper').addEventListener('input', handleThemeColorChange);
document.getElementById('colorPine').addEventListener('input', handleThemeColorChange);
document.getElementById('colorMustard').addEventListener('input', handleThemeColorChange);
document.getElementById('resetThemeColorsBtn').addEventListener('click', () => {
  themeColors = { ...defaultFamilyData().themeColors };
  applyTheme();
  document.getElementById('colorPaper').value = themeColors.paper;
  document.getElementById('colorPine').value = themeColors.pine;
  document.getElementById('colorMustard').value = themeColors.mustard;
  savePersonalDesign();
});
initLanguageSettings();

// Updates the colour of the system status bar (time/battery at the top) to match dark mode -
// the operating system draws it, not our page content, and it follows
// this meta tag instead of automatically following the rest of the page.
function updateThemeColorMeta() {
  const isDark = document.documentElement.classList.contains('dark');
  document.getElementById('themeColorMeta').setAttribute('content', isDark ? '#1B1B18' : '#FFFBFB');
}

function setDarkMode(on) {
  if (typeof paEmit === 'function') paEmit('theme.changed', { dark: !!on });   // event for add-ons (since 1.192.0)
  document.documentElement.classList.toggle('dark', on);
  updateThemeColorMeta();
  savePersonalDesign();
}
document.getElementById('darkModeToggle').addEventListener('change', (e) => setDarkMode(e.target.checked));

document.getElementById('resetDataBtn').addEventListener('click', async () => {
  if (!confirm(tk('settings.system.resetConfirm'))) return;
  const fresh = defaultFamilyData();
  members = members.filter(m => profileForMember(m.id)); events = fresh.events; mealPlan = fresh.mealPlan;
  recipes = fresh.recipes; categoryActive = fresh.categoryActive;
  // the living arrangement is kept on reset
  appleCalendar = fresh.appleCalendar;
  tasks = fresh.tasks;
  shoppingItems = fresh.shoppingItems; shoppingHistory = fresh.shoppingHistory;
  shoppingLists = fresh.shoppingLists; shoppingTransferred = fresh.shoppingTransferred;
  shoppingPlans = fresh.shoppingPlans;
  shoppingListOrder = [];
  shoppingMealTarget = fresh.shoppingMealTarget;
  shoppingIngredientRules = [];
  shoppingCategoryOrder = [];
  shoppingReceiptRules = []; shoppingReceipts = []; shoppingPrices = [];
  recipeRatings = {}; recipeNotes = {}; recipeCollections = []; recipeMeta = {};
  pantryItems = fresh.pantryItems; pantryCategories = []; pantryLocations = []; pantrySettings = normalizePantrySettings(null);
  familyLists = []; listTemplates = [];
  documentCategories = [];
  document.documentElement.classList.toggle('dark', fresh.darkMode);
  updateThemeColorMeta();
  await persistState();
  location.reload();
});

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('settings');
