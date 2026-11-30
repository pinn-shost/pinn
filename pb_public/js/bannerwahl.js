/* pinn. – Own banners (js/bannerwahl.js, since 1.173.0)
   Classic script, no build step: loaded after js/banner.js (the load order is listed in src/rahmen.html and in pinn-setup.sh).
   What it does: every banner at the top of a page (vehicle, home, health, pets, a pet, a person) can be personalised
   by the family – keep the standard, take the classic banner of earlier versions (health and pets) or an own photo.
   The page that draws a banner calls
     bwBand(key, standardHtml, { classic: () => html })
   key = "<kind>" or "<kind>:<id>" (fahrzeug:<id>, haus:<id>, gesundheit, gesundheit:<member>, tiere, tier:<id>,
   person:<member>). It returns the banner the family chose plus a small round button (top right) that opens the
   chooser. Add-ons use the same function (see COMPATIBILITY.md of an add-on).
   Server: pb_hooks/banner.pb.js + pinn-banner.js (collection banner_bilder). The list (without pictures) and the
   pictures are kept on the device (localStorage pinn.banner / pinn.banner.bilder), so the banners also show offline.
   After loading, the banners on the screen are swapped in place (data-bw-slot) – no page has to be redrawn. */

const BW_LS = 'pinn.banner';
const BW_LS_IMG = 'pinn.banner.bilder';
const BW_KEY_RE = /^[a-z]{2,20}(:[A-Za-z0-9_-]{1,40})?$/;
const BW_MAX_PX = 1600;
const BW_MAX_CHARS = 600000;
let bwList = null;            // { <key>: { art, pos, stand, bild } }
let bwImages = {};            // { <key>: { stand, url } } – url = object URL of the picture
let bwSlots = {};             // { <key>: { std, classic } } – what the page drew last (to swap in place)
let bwLoading = null;
let bwLoadedAt = 0;

function bwRead(name) { try { return JSON.parse(localStorage.getItem(name) || 'null'); } catch (e) { return null; } }
function bwWrite(name, v) { try { localStorage.setItem(name, JSON.stringify(v)); return true; } catch (e) { return false; } }
function bwOwner() {
  try { return pb && pb.authStore && (pb.authStore.record || pb.authStore.model) ? String((pb.authStore.record || pb.authStore.model).familie || '') : ''; } catch (e) { return ''; }
}
function bwEsc(s) { return typeof escapeHtml === 'function' ? escapeHtml(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// The list from the device (only of the own family)
function bwEnsureList() {
  if (bwList) return bwList;
  const c = bwRead(BW_LS);
  bwList = c && c.f === bwOwner() && c.list && typeof c.list === 'object' ? c.list : {};
  const imgs = bwRead(BW_LS_IMG);
  if (imgs && imgs.f === bwOwner() && imgs.list) {
    Object.keys(imgs.list).forEach(k => {
      const it = imgs.list[k];
      if (it && it.bild && bwList[k] && bwList[k].stand === it.stand) bwSetImage(k, it.stand, it.bild);
    });
  }
  return bwList;
}
function bwDataToUrl(data) {
  try {
    const m = /^data:([^;]+);base64,(.*)$/.exec(data || '');
    if (!m) return '';
    const bin = atob(m[2]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([arr], { type: m[1] }));
  } catch (e) { return data || ''; }
}
function bwSetImage(key, stand, data) {
  const old = bwImages[key];
  if (old && old.url && old.url.indexOf('blob:') === 0) { try { URL.revokeObjectURL(old.url); } catch (e) { /* ignore */ } }
  bwImages[key] = { stand: stand, url: bwDataToUrl(data), data: data };
}
// Pictures on the device: as many as fit, the rest is fetched again from the server next time
function bwSaveImages() {
  const list = {};
  Object.keys(bwImages).forEach(k => { if (bwImages[k].data) list[k] = { stand: bwImages[k].stand, bild: bwImages[k].data }; });
  if (bwWrite(BW_LS_IMG, { f: bwOwner(), list: list })) return;
  // too big for the device storage: keep only the newest pictures
  const keys = Object.keys(list).sort((a, b) => String(list[b].stand).localeCompare(String(list[a].stand)));
  while (keys.length) {
    delete list[keys.pop()];
    if (bwWrite(BW_LS_IMG, { f: bwOwner(), list: list })) return;
  }
  try { localStorage.removeItem(BW_LS_IMG); } catch (e) { /* ignore */ }
}

// Load the choices of the family (at most once a minute unless forced) and the pictures that changed
async function bwLoad(force) {
  if (bwLoading) return bwLoading;
  if (!force && Date.now() - bwLoadedAt < 60000) return;
  if (typeof apiFetch !== 'function' || !pb || !pb.authStore || !pb.authStore.token) return;
  bwLoading = (async () => {
    try {
      const res = await apiFetch('/api/pinn/banner');
      if (!res.ok) return;
      const data = await res.json();
      const next = {};
      (Array.isArray(data.banner) ? data.banner : []).forEach(b => {
        if (b && BW_KEY_RE.test(b.schluessel || '') && (b.art === 'klassisch' || b.art === 'bild')) next[b.schluessel] = { art: b.art, pos: Number(b.pos), stand: String(b.stand || ''), bild: !!b.bild };
      });
      bwEnsureList();
      const changed = JSON.stringify(next) !== JSON.stringify(bwList);
      bwList = next;
      bwWrite(BW_LS, { f: bwOwner(), list: next });
      let imgChanged = false;
      for (const k of Object.keys(next)) {
        if (next[k].art !== 'bild' || (bwImages[k] && bwImages[k].stand === next[k].stand)) continue;
        try {
          const r = await apiFetch('/api/pinn/banner/bild?schluessel=' + encodeURIComponent(k));
          if (!r.ok) continue;
          const d = await r.json();
          if (d && d.bild) { bwSetImage(k, String(d.stand || next[k].stand), d.bild); imgChanged = true; }
        } catch (e) { /* offline: try again later */ }
      }
      Object.keys(bwImages).forEach(k => { if (!next[k] || next[k].art !== 'bild') { delete bwImages[k]; imgChanged = true; } });
      if (imgChanged) bwSaveImages();
      bwLoadedAt = Date.now();
      if (changed || imgChanged) bwRefreshSlots();
    } catch (e) { /* offline: the banners from the device stay */ } finally { bwLoading = null; }
  })();
  return bwLoading;
}

// Who may change banners: everyone except guests and children (child lock)
function bwCanEdit() {
  try {
    if (typeof isCurrentUserGuest === 'function' && isCurrentUserGuest()) return false;
    if (typeof childLockActive === 'function' && childLockActive()) return false;
  } catch (e) { return false; }
  return true;
}

// What the family chose for this banner: 'standard' | 'klassisch' | 'bild'
function bwChoice(key) {
  const c = bwEnsureList()[key];
  if (!c) return { art: 'standard', pos: 50 };
  return { art: c.art, pos: isFinite(c.pos) ? Math.max(0, Math.min(100, c.pos)) : 50 };
}
function bwPhotoHtml(url, pos) {
  return `<div class="fam-band bw-photo" style="background-image:url('${bwEsc(url)}');background-position:50% ${Number(pos) || 0}%" aria-hidden="true"></div>`;
}
function bwInner(key, slot, choice) {
  const c = choice || bwChoice(key);
  if (c.art === 'bild' && bwImages[key] && bwImages[key].url) return bwPhotoHtml(bwImages[key].url, c.pos);
  if (c.art === 'klassisch' && slot.classic) { try { return slot.classic(); } catch (e) { /* fall back to standard */ } }
  return slot.std;
}
function bwButtonHtml(key) {
  if (!bwCanEdit()) return '';
  return `<button type="button" class="bw-edit" data-bw-edit="${bwEsc(key)}" title="${bwEsc(tk('bw.edit'))}" aria-label="${bwEsc(tk('bw.edit'))}">${typeof wxIcon === 'function' ? wxIcon('picture') || '🖼' : '🖼'}</button>`;
}

// Key of a banner: kind + ID of the thing it belongs to (characters the server does not take are dropped)
function bwKey(kind, id) {
  const k = String(kind || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 20);
  const i = String(id == null ? '' : id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  return i ? k + ':' + i : k;
}
// The banner of a page. standardHtml = what the page draws by default; opts.classic = function for the classic banner.
function bwBand(key, standardHtml, opts) {
  if (!BW_KEY_RE.test(key || '')) return standardHtml;
  const slot = { std: standardHtml, classic: opts && typeof opts.classic === 'function' ? opts.classic : null };
  bwSlots[key] = slot;
  setTimeout(() => bwLoad(false), 0);
  return `<div class="bw-slot" data-bw-slot="${bwEsc(key)}">${bwInner(key, slot)}${bwButtonHtml(key)}</div>`;
}
// Swap all banners on the screen after a change (without drawing the page again)
function bwRefreshSlots(onlyKey) {
  document.querySelectorAll('[data-bw-slot]').forEach(el => {
    const key = el.getAttribute('data-bw-slot');
    if (onlyKey && key !== onlyKey) return;
    const slot = bwSlots[key];
    if (!slot) return;
    el.innerHTML = bwInner(key, slot) + bwButtonHtml(key);
  });
}

/* ---------- Chooser ---------- */
let bwDlg = null; // { key, art, pos, data (new picture) }
function bwPreviewHtml(art) {
  const d = bwDlg, slot = bwSlots[d.key] || { std: '' };
  if (art === 'bild') {
    const url = d.data ? d.dataUrl : (bwImages[d.key] && bwImages[d.key].url) || '';
    return url ? bwPhotoHtml(url, d.pos) : `<div class="fam-band bw-empty" aria-hidden="true"><span>${typeof wxIcon === 'function' ? wxIcon('picture') || '🖼' : '🖼'}</span></div>`;
  }
  return bwInner(d.key, slot, { art: art, pos: d.pos });
}
function bwDialogHtml() {
  const d = bwDlg, slot = bwSlots[d.key] || {};
  const opts = [['standard', tk('bw.standard'), tk('bw.standardHint')]];
  if (slot.classic) opts.push(['klassisch', tk('bw.classic'), tk('bw.classicHint')]);
  opts.push(['bild', tk('bw.photo'), tk('bw.photoHint')]);
  const hasPhoto = !!(d.data || (bwImages[d.key] && bwImages[d.key].url));
  return `<div class="pa-dialog bw-dialog" role="dialog" aria-modal="true" aria-labelledby="bwTitle">
      <h3 id="bwTitle">${bwEsc(tk('bw.title'))}</h3>
      <div class="pa-dialog-text">${bwEsc(tk('bw.forAll'))}</div>
      <div class="bw-opts">${opts.map(([art, name, hint]) => `
        <label class="bw-opt${d.art === art ? ' on' : ''}">
          <input type="radio" name="bwArt" value="${art}"${d.art === art ? ' checked' : ''}>
          <span class="bw-prev">${bwPreviewHtml(art)}</span>
          <span class="bw-opt-txt"><b>${bwEsc(name)}</b><span>${bwEsc(hint)}</span></span>
        </label>`).join('')}
      </div>
      <div class="bw-photo-tools${d.art === 'bild' ? '' : ' hidden'}">
        <button type="button" class="pa-btn" data-bw-act="pick">${bwEsc(hasPhoto ? tk('bw.pickOther') : tk('bw.pick'))}</button>
        <label class="bw-pos${hasPhoto ? '' : ' hidden'}"><span>${bwEsc(tk('bw.position'))}</span><input type="range" min="0" max="100" step="1" value="${Number(d.pos) || 0}" data-bw-pos></label>
        <input type="file" accept="image/*" class="hidden" data-bw-file>
      </div>
      <div class="bw-msg text-xs text-red-600${d.msg ? '' : ' hidden'}">${bwEsc(d.msg || '')}</div>
      <div class="pa-dialog-btns">
        <button type="button" class="pa-btn" data-bw-act="cancel">${bwEsc(tk('common.cancel'))}</button>
        <button type="button" class="pa-btn primary" data-bw-act="save"${d.busy ? ' disabled' : ''}>${bwEsc(tk('common.save'))}</button>
      </div>
    </div>`;
}
function bwDraw() {
  const wrap = document.getElementById('bwModal');
  if (wrap && bwDlg) { wrap.innerHTML = bwDialogHtml(); if (typeof PINN_I18N !== 'undefined' && PINN_I18N.apply) { try { PINN_I18N.apply(wrap); } catch (e) { /* ignore */ } } }
}
function bwOpen(key) {
  if (!bwCanEdit() || !bwSlots[key]) return;
  const c = bwChoice(key);
  bwDlg = { key: key, art: c.art === 'klassisch' && !bwSlots[key].classic ? 'standard' : c.art, pos: c.pos, data: '', dataUrl: '', msg: '', busy: false };
  let wrap = document.getElementById('bwModal');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'bwModal';
    wrap.className = 'pa-modal fixed inset-0 bw-modal';
    document.body.appendChild(wrap);
  }
  wrap.classList.remove('hidden');
  bwDraw();
}
function bwClose() {
  const wrap = document.getElementById('bwModal');
  if (wrap) wrap.remove();
  if (bwDlg && bwDlg.dataUrl && bwDlg.dataUrl.indexOf('blob:') === 0) { try { URL.revokeObjectURL(bwDlg.dataUrl); } catch (e) { /* ignore */ } }
  bwDlg = null;
}
// Photo from the device, scaled down to a JPEG of at most BW_MAX_PX (long side) and BW_MAX_CHARS
function bwShrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
      URL.revokeObjectURL(url);
      if (!w0 || !h0) { reject(new Error(tk('account.dashBg.unreadable'))); return; }
      let max = BW_MAX_PX, q = 0.82;
      for (let i = 0; i < 8; i++) {
        const s = Math.min(1, max / Math.max(w0, h0));
        const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const data = cv.toDataURL('image/jpeg', q);
        cv.width = 0; cv.height = 0;
        if (/^data:image\/jpeg;base64,/.test(data) && data.length <= BW_MAX_CHARS) { resolve(data); return; }
        if (q > 0.62) q -= 0.1; else max = Math.round(max * 0.8);
      }
      reject(new Error(tk('account.dashBg.unreadable')));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(tk('account.dashBg.unreadable'))); };
    img.src = url;
  });
}
async function bwSave() {
  const d = bwDlg;
  if (!d || d.busy) return;
  if (d.art === 'bild' && !d.data && !(bwImages[d.key] && bwImages[d.key].url)) { d.msg = tk('bw.pickFirst'); bwDraw(); return; }
  d.busy = true; d.msg = ''; bwDraw();
  const body = { schluessel: d.key, art: d.art, pos: d.pos };
  if (d.art === 'bild' && d.data) body.bild = d.data;
  try {
    const res = await apiFetch('/api/pinn/banner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.success) throw new Error(out.error || tk('bw.saveFailed'));
    const b = out.banner || {};
    bwEnsureList();
    if (b.art === 'klassisch' || b.art === 'bild') bwList[d.key] = { art: b.art, pos: Number(b.pos), stand: String(b.stand || ''), bild: !!b.bild };
    else delete bwList[d.key];
    if (b.art === 'bild' && d.data) bwSetImage(d.key, String(b.stand || ''), d.data);
    else if (b.art === 'bild' && bwImages[d.key]) bwImages[d.key].stand = String(b.stand || '');
    else delete bwImages[d.key];
    bwWrite(BW_LS, { f: bwOwner(), list: bwList });
    bwSaveImages();
    const key = d.key;
    bwClose();
    bwRefreshSlots(key);
  } catch (e) {
    d.busy = false;
    d.msg = navigator.onLine === false ? tk('bw.offline') : (e && e.message) || tk('bw.saveFailed');
    bwDraw();
  }
}

document.addEventListener('click', ev => {
  const edit = ev.target.closest && ev.target.closest('[data-bw-edit]');
  if (edit) { ev.preventDefault(); ev.stopPropagation(); bwOpen(edit.getAttribute('data-bw-edit')); return; }
  if (!bwDlg) return;
  const wrap = document.getElementById('bwModal');
  if (!wrap || !wrap.contains(ev.target)) return;
  if (ev.target === wrap) { bwClose(); return; }
  const act = ev.target.closest('[data-bw-act]');
  if (!act) return;
  const a = act.getAttribute('data-bw-act');
  if (a === 'cancel') bwClose();
  else if (a === 'save') bwSave();
  else if (a === 'pick') { const f = wrap.querySelector('[data-bw-file]'); if (f) f.click(); }
}, true);
document.addEventListener('change', async ev => {
  if (!bwDlg || !ev.target.closest || !ev.target.closest('#bwModal')) return;
  if (ev.target.name === 'bwArt') { bwDlg.art = ev.target.value; bwDlg.msg = ''; bwDraw(); return; }
  if (ev.target.hasAttribute('data-bw-file')) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    try {
      const data = await bwShrink(file);
      if (!bwDlg) return;
      if (bwDlg.dataUrl && bwDlg.dataUrl.indexOf('blob:') === 0) { try { URL.revokeObjectURL(bwDlg.dataUrl); } catch (e) { /* ignore */ } }
      bwDlg.data = data; bwDlg.dataUrl = bwDataToUrl(data); bwDlg.art = 'bild'; bwDlg.msg = '';
    } catch (e) { if (bwDlg) bwDlg.msg = (e && e.message) || tk('account.dashBg.unreadable'); }
    bwDraw();
  }
});
document.addEventListener('input', ev => {
  if (!bwDlg || !ev.target.hasAttribute || !ev.target.hasAttribute('data-bw-pos')) return;
  bwDlg.pos = Math.max(0, Math.min(100, Number(ev.target.value) || 0));
  const prev = document.querySelector('#bwModal .bw-opt input[value="bild"]');
  const band = prev && prev.closest('.bw-opt').querySelector('.bw-photo');
  if (band) band.style.backgroundPosition = '50% ' + bwDlg.pos + '%';
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && bwDlg) bwClose(); });

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('bannerwahl');
