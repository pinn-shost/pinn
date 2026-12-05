/* pinn. – js/formfenster.js (since 1.174.0)
   Part of the pinn. web app (pb_public/index.html). Loaded as a classic <script>, no build step: all top-level functions and
   variables share one global scope with the other files in js/.

   What it does: the shared popups and form helpers of pinn. Until 1.173 they lived in js/fahrzeuge.js; since 1.174.0 Vehicles is
   the add-on "fahrzeuge" and these helpers stay in the core, because Home, Health, Lists, Recipes, receipts, the cooking mode,
   Documents, Contracts and the add-ons (School & daycare, Pets, Vehicles …) use them. The names were kept (fz… = "form"), so
   nothing that calls them had to change.
   - Popups: #fzModal (fzOpenModal / fzCloseModal, state fzModalState) and #fzModal2 on top of it (fzOpenModal2 / fzCloseModal2);
     the markup is src/teile/popups/formfenster.html, the styles of the fields css/fahrzeuge.css (shared form styles).
   - Fields: fzIn (text/number with unit), fzSel (selection), fzVal, fzChecked, fzShowErr, fzMemberOptions.
   - Units in the chosen region: fzU, fzImp, fzDL, FZ_MI (km ↔ miles).
   - Small building blocks: fzCard, fzTile, fzBarsHtml (bar chart), fzMonthName, tkPair (option pairs with a translated label),
     fzTaskId (fixed task ID from a seed, so two devices never create the same automatic task twice).
   - Decimal numbers in the chosen region: hsDec (read) and hsDecInput (write into a field). Until 1.178 they lived in js/zuhause.js;
     since 1.179.0 Home is the add-on "zuhause" and the two stay here, because the add-on "schule" (School & daycare) uses them too.
   The night check of the banners (fzSceneIsNight) moved to js/banner.js. */

function fzMonthName(i, style) {
  return new Date(Date.UTC(2020, i, 15)).toLocaleDateString(sysLocale(), { month: style || 'long', timeZone: 'UTC' });
}
// Pair lists [id, label]: index 1 is a getter, so the label follows the chosen language (used by zuhause.js too)
function tkPair(id, key, pre) {
  return Object.defineProperty([id], 1, { get: () => (pre || '') + tk(key), enumerable: true });
}
let fzModalState = null;     // state of the open popup #fzModal (set by whoever opens it, cleared by fzCloseModal)
// Unit signs in the chosen language ("l/100 km" → "л/100 км"), see PINN_REGION.unit in js/region.js
function fzU(s) {
  if (s === 'km' && fzImp()) return 'mi';
  return window.PINN_REGION && PINN_REGION.unit ? PINN_REGION.unit(s) : String(s);
}
// Imperial regions (miles): data is always stored in km, only display and input are converted
const FZ_MI = 1.609344;
function fzImp() { return !!(window.PINN_REGION && PINN_REGION.imperial && PINN_REGION.imperial()); }
// Swap the km sign inside a translated text for "mi" (labels like "Full cost / km")
function fzDL(t) { return fzImp() ? String(t).split(PINN_REGION.unit('km')).join('mi').replace(/\bkm\b/g, 'mi') : t; }
// Fixed task ID from family, vehicle and occasion (15 characters a-z0-9 as with PocketBase)
function fzTaskId(seed) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let round = 0; out.length < 15; round++) {
    const str = seed + '#' + round;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    for (let j = 0; j < 5 && out.length < 15; j++) { out += chars[h % 36]; h = Math.floor(h / 36); }
  }
  return out;
}
function fzCard(inner, extra = '') { return `<div class="rounded-2xl bg-white border border-ink/10 shadow-sm p-4 sm:p-5 ${extra}">${inner}</div>`; }
function fzTile(label, value, sub = '') { return finTile(escapeHtml(label), value, sub ? escapeHtml(sub) : ''); }
function fzBarsHtml(values, labels, color, opts = {}) {
  const H = opts.height || 110;
  const max = Math.max(1e-9, ...values, opts.avg || 0);
  const avgLine = opts.avg ? `<span class="fz-avg-line" style="bottom:${opts.avg / max * H + 16}px"><span class="fz-avg-tag">Ø ${escapeHtml(opts.avgLabel || '')}</span></span>` : '';
  const cols = values.map((val, i) => `
    <span class="fz-bar-col" title="${escapeHtml((labels[i] || '') + ': ' + (opts.fmt ? opts.fmt(val) : val))}">
      <span class="text-[9px] text-ink/45 whitespace-nowrap">${val > 0 ? escapeHtml(opts.short ? opts.short(val) : '') : ''}</span>
      <span class="fz-bar-track" style="height:${H}px"><span style="height:${val > 0 ? Math.max(3, val / max * H) : 0}px;background:${opts.colors ? opts.colors[i] : color}"></span></span>
      <span class="text-[9px] text-ink/45 leading-tight text-center">${escapeHtml(labels[i] || '')}</span>
    </span>`).join('');
  return `<div class="relative"><div class="fz-bars">${cols}</div>${avgLine}</div>`;
}
function fzOpenModal(html, onReady) {
  document.getElementById('fzModalBody').innerHTML = html;
  document.getElementById('fzModal').classList.remove('hidden');
  if (onReady) onReady(document.getElementById('fzModalBody'));
  armModalSnapshot('fzModal');
}
function fzCloseModal() {
  document.getElementById('fzModal').classList.add('hidden');
  document.getElementById('fzModalBody').innerHTML = '';
  fzModalState = null;
}
function fzOpenModal2(html, onReady) {
  document.getElementById('fzModal2Body').innerHTML = html;
  document.getElementById('fzModal2').classList.remove('hidden');
  if (onReady) onReady(document.getElementById('fzModal2Body'));
  armModalSnapshot('fzModal2');
}
function fzCloseModal2() {
  document.getElementById('fzModal2').classList.add('hidden');
  document.getElementById('fzModal2Body').innerHTML = '';
}
function fzVal(id) { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
function fzChecked(id) { const el = document.getElementById(id); return !!(el && el.checked); }
function fzShowErr(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function fzIn(id, label, value, opts = {}) {
  const type = opts.type || 'text';
  const mode = opts.mode ? ` inputmode="${opts.mode}"` : '';
  const input = `<input id="${id}" type="${type}"${mode} autocomplete="off" ${opts.max ? `maxlength="${opts.max}"` : ''} placeholder="${escapeHtml(opts.ph || '')}" value="${escapeHtml(value == null ? '' : value)}" class="fz-in" />`;
  return `<div class="fz-field${opts.cls ? ' ' + opts.cls : ''}"${opts.wrapId ? ` id="${opts.wrapId}"` : ''}><label class="fz-lbl" for="${id}">${escapeHtml(label)}</label>${opts.unit ? `<div class="fz-unit">${input}<span${opts.unit === curSym() ? ' class="cur-sym"' : ''}>${escapeHtml(opts.unit === curSym() ? opts.unit : fzDL(fzU(opts.unit)))}</span></div>` : input}</div>`;
}
function fzSel(id, label, options, value, opts = {}) {
  return `<div class="fz-field${opts.cls ? ' ' + opts.cls : ''}"${opts.wrapId ? ` id="${opts.wrapId}"` : ''}><label class="fz-lbl" for="${id}">${escapeHtml(label)}</label><select id="${id}" class="fz-in">${options.map(o => `<option value="${escapeHtml(o[0])}"${String(o[0]) === String(value) ? ' selected' : ''}>${escapeHtml(o[1])}</option>`).join('')}</select></div>`;
}
function fzMemberOptions(empty = '–') { return [['', empty]].concat(members.map(m => [m.id, memberLabel(m)])); }

// Close buttons and a tap outside close the popups
(function initFormPopups() {
  document.getElementById('fzModalClose').addEventListener('click', () => attemptCloseModal('fzModal', fzCloseModal));
  document.getElementById('fzModal2Close').addEventListener('click', fzCloseModal2);
  wireModalOutsideClick('fzModal', fzCloseModal);
  wireModalOutsideClick('fzModal2', fzCloseModal2);
})();

// Decimal numbers in the format of the chosen region (js/region.js): read a field, write a value into a field
function hsDec(s) { const v = window.PINN_REGION ? PINN_REGION.parse(String(s || '')) : parseFloat(String(s || '').replace(',', '.')); return isFinite(v) ? v : NaN; }
function hsDecInput(v, dec = 2) { if (v === '' || v == null || !isFinite(Number(v))) return ''; return window.PINN_REGION ? PINN_REGION.input(Number(v), dec) : String(Number(v)).replace('.', ','); }

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('formfenster');
