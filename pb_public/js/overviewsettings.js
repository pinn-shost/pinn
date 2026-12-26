/* pinn. – Settings → Overview (js/overviewsettings.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the overview settings (renderOverviewSettings: order and visibility of the tiles, reset) and saving them with the
   personal design (saveOverviewPrefs). The options of the birthday tile are part of the add-on "contacts" since 2.4.1. */

/* ---------- Settings → Overview ---------- */
function renderOverviewSettings() {
  const list = document.getElementById('overviewTileSettingsList');
  if (!list) return;
  // only tiles that exist right now (a tile of a switched-off add-on keeps its place in the saved order, but is not listed)
  const ids = overviewOrder.filter(id => !!overviewTile(id));
  const shownCount = ids.filter(id => !overviewHidden.includes(id)).length;
  list.innerHTML = ids.map((id, i) => {
    const t = overviewTile(id);
    const on = !overviewHidden.includes(id);
    const lastOn = on && shownCount <= 1;
    return `
      <div class="ov-set-row${on ? '' : ' is-off'}">
        <span class="ov-set-icon">${t.icon}</span>
        <div class="ov-set-text">
          <div class="ov-set-label">${escapeHtml(t.label)}</div>
          <div class="ov-set-hint">${escapeHtml(t.hint)}</div>
          ${id === 'shortcuts' ? `<button type="button" class="ov-set-kz" data-ov-kz="1">${escapeHtml(tk('shortcut.chooseApps'))} ›</button>` : ''}
        </div>
        <button type="button" class="ov-set-move" data-ov-move="-1" data-ov-id="${id}" aria-label="${escapeHtml(tk('settings.overview.moveUp', { name: t.label }))}" ${i === 0 ? 'disabled' : ''}>▲</button>
        <button type="button" class="ov-set-move" data-ov-move="1" data-ov-id="${id}" aria-label="${escapeHtml(tk('settings.overview.moveDown', { name: t.label }))}" ${i === ids.length - 1 ? 'disabled' : ''}>▼</button>
        <label class="ov-set-switch" title="${escapeHtml(lastOn ? tk('settings.overview.keepOne') : (on ? tk('settings.overview.hide') : tk('settings.overview.show')))}">
          <input type="checkbox" data-ov-toggle="${id}" aria-label="${escapeHtml(tk('settings.overview.showTile', { name: t.label }))}" ${on ? 'checked' : ''} ${lastOn ? 'disabled' : ''} />
          <span class="ov-track"></span>
          <span class="ov-knob"></span>
        </label>
      </div>`;
  }).join('');
  const resetVt = document.getElementById('resetHiddenContractsBtn');
  if (resetVt) {
    const n = overviewVtHidden ? overviewVtHidden.size : 0;
    resetVt.disabled = !n;
    resetVt.classList.toggle('opacity-40', !n);
    resetVt.textContent = n ? tk('settings.overview.showHiddenContracts', { n }) : tk('settings.overview.noContractsHidden');
  }
  kzRenderSettings();
}
function saveOverviewPrefs() {
  renderOverviewSettings();
  savePersonalDesign();
  refreshOverviewTiles();
}
document.getElementById('overviewTileSettingsList').addEventListener('click', (e) => {
  if (e.target.closest('[data-ov-kz]')) { kzOpenSettings(); return; }
  const btn = e.target.closest('[data-ov-move]');
  if (!btn || btn.disabled) return;
  const id = btn.dataset.ovId;
  const i = overviewOrder.indexOf(id);
  // the neighbour among the tiles that exist right now (ids of switched-off add-ons in between are skipped)
  let j = i + Number(btn.dataset.ovMove);
  while (j >= 0 && j < overviewOrder.length && !overviewTile(overviewOrder[j])) j += Number(btn.dataset.ovMove);
  if (i < 0 || j < 0 || j >= overviewOrder.length) return;
  const order = overviewOrder.slice();
  [order[i], order[j]] = [order[j], order[i]];
  overviewOrder = order;
  saveOverviewPrefs();
  // Keep the focus on the moved entry (convenient for moving several times)
  const again = document.querySelector(`#overviewTileSettingsList [data-ov-id="${id}"][data-ov-move="${btn.dataset.ovMove}"]`);
  if (again && !again.disabled) again.focus();
});
document.getElementById('overviewTileSettingsList').addEventListener('change', (e) => {
  const box = e.target.closest('[data-ov-toggle]');
  if (!box) return;
  const id = box.dataset.ovToggle;
  if (box.checked) {
    overviewHidden = overviewHidden.filter(x => x !== id);
  } else {
    if (overviewOrder.filter(x => !overviewHidden.includes(x) && overviewTile(x)).length <= 1) { box.checked = true; return; }
    overviewHidden = [...overviewHidden.filter(x => x !== id), id];
  }
  saveOverviewPrefs();
});
document.getElementById('resetHiddenContractsBtn').addEventListener('click', () => {
  overviewVtHidden = new Set();
  saveOverviewPrefs();
});
document.getElementById('resetOverviewBtn').addEventListener('click', () => {
  overviewOrder = OVERVIEW_DEFAULT_ORDER.slice();
  overviewHidden = [];
  overviewBdayDays = 14;
  overviewBdayOnlyUpcoming = true;
  saveOverviewPrefs();
});
// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('overviewsettings');
