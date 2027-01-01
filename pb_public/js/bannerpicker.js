/* pinn. – Own banners (js/bannerpicker.js, since 1.173.0)
   Classic script, no build step: loaded after js/banner.js (the load order is listed in src/frame.html and in pinn-setup.sh).
   What it does: every banner at the top of a page (vehicle, home, pets, a pet, a person) can be personalised by the family –
   keep the standard, take an own photo (moved with the finger and enlarged, since 2.11.0) and, where the page offers it, one of
   the moving pictures of js/bannerscenes.js (persons, since 2.11.0) or the classic banner of earlier versions (pets).
   The page that draws a banner calls
     bwBand(key, standardHtml, { classic: () => html, scenes: true, button: false })
   key = "<kind>" or "<kind>:<id>" (fahrzeug:<id>, haus:<id>, tiere, tier:<id>, person:<member>). It returns the banner the
   family chose plus a small round button (top right) that opens the chooser; button: false = the page has its own button
   (any element with data-bw-edit="<key>"). Around the banner an element with data-bw-host gets the class "is-pic" while a
   picture is shown. Add-ons use the same function (see COMPATIBILITY.md of an add-on).
   Server: pb_hooks/banner.pb.js + pinn-banner.js (collection banner_images). The list (without pictures) and the
   pictures are kept on the device (localStorage pinn.banner / pinn.banner.images), so the banners also show offline.
   After loading, the banners on the screen are swapped in place (data-bw-slot) – no page has to be redrawn. */

const BW_LS = 'pinn.banner';
const BW_LS_IMG = 'pinn.banner.images';
const BW_KEY_RE = /^[a-z]{2,20}(:[A-Za-z0-9_-]{1,40})?$/;
const BW_MAX_PX = 1600;
const BW_MAX_CHARS = 600000;
let bwList = null;            // { <key>: { kind, pos, posX, zoom, revision, image } } (until 2.0.0 art, stand, bild – moved by js/storagemove.js)
let bwImages = {};            // { <key>: { revision, url, data } } – url = object URL of the picture
let bwSlots = {};             // { <key>: { std, classic, scenes, button } } – what the page drew last (to swap in place)
let bwLoading = null;
let bwLoadedAt = 0;

function bwRead(name) { try { return JSON.parse(localStorage.getItem(name) || 'null'); } catch (e) { return null; } }
function bwWrite(name, v) { try { localStorage.setItem(name, JSON.stringify(v)); return true; } catch (e) { return false; } }
function bwOwner() {
  try { return pb && pb.authStore && (pb.authStore.record || pb.authStore.model) ? String((pb.authStore.record || pb.authStore.model).family || '') : ''; } catch (e) { return ''; }
}
function bwEsc(s) { return typeof escapeHtml === 'function' ? escapeHtml(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// The list from the device (only of the own family)
function bwEnsureList() {
  if (bwList) return bwList;
  const c = bwRead(BW_LS);
  bwList = c && c.f === bwOwner() && c.list && typeof c.list === 'object' ? c.list : {};
  // kinds stored by a version before 2.0.0: 'klassisch' -> 'classic', 'bild' -> 'image'
  Object.keys(bwList).forEach(k => {
    const it = bwList[k];
    if (it && it.kind === 'klassisch') it.kind = 'classic';
    else if (it && it.kind === 'bild') it.kind = 'image';
  });
  const imgs = bwRead(BW_LS_IMG);
  if (imgs && imgs.f === bwOwner() && imgs.list) {
    Object.keys(imgs.list).forEach(k => {
      const it = imgs.list[k];
      if (it && it.image && bwList[k] && bwList[k].revision === it.revision) bwSetImage(k, it.revision, it.image);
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
function bwSetImage(key, revision, data) {
  const old = bwImages[key];
  if (old && old.url && old.url.indexOf('blob:') === 0) { try { URL.revokeObjectURL(old.url); } catch (e) { /* ignore */ } }
  bwImages[key] = { revision: revision, url: bwDataToUrl(data), data: data };
}
// Pictures on the device: as many as fit, the rest is fetched again from the server next time
function bwSaveImages() {
  const list = {};
  Object.keys(bwImages).forEach(k => { if (bwImages[k].data) list[k] = { revision: bwImages[k].revision, image: bwImages[k].data }; });
  if (bwWrite(BW_LS_IMG, { f: bwOwner(), list: list })) return;
  // too big for the device storage: keep only the newest pictures
  const keys = Object.keys(list).sort((a, b) => String(list[b].revision).localeCompare(String(list[a].revision)));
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
        if (b && BW_KEY_RE.test(b.key || '') && bwKnown(b.kind)) next[b.key] = bwEntry(b);
      });
      bwEnsureList();
      const changed = JSON.stringify(next) !== JSON.stringify(bwList);
      bwList = next;
      bwWrite(BW_LS, { f: bwOwner(), list: next });
      let imgChanged = false;
      for (const k of Object.keys(next)) {
        if (next[k].kind !== 'image' || (bwImages[k] && bwImages[k].revision === next[k].revision)) continue;
        try {
          const r = await apiFetch('/api/pinn/banner/image?key=' + encodeURIComponent(k));
          if (!r.ok) continue;
          const d = await r.json();
          if (d && d.image) { bwSetImage(k, String(d.revision || next[k].revision), d.image); imgChanged = true; }
        } catch (e) { /* offline: try again later */ }
      }
      Object.keys(bwImages).forEach(k => { if (!next[k] || next[k].kind !== 'image') { delete bwImages[k]; imgChanged = true; } });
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

function bwKnown(kind) { return kind === 'classic' || kind === 'image' || bnIsScene(kind); }
function bwNum(v, min, max, def) { const n = Number(v); return v === undefined || v === null || !isFinite(n) ? def : Math.max(min, Math.min(max, n)); }
function bwEntry(b) { return { kind: b.kind, pos: bwNum(b.pos, 0, 100, 50), posX: bwNum(b.posX, 0, 100, 50), zoom: bwNum(b.zoom, 1, 3, 1), revision: String(b.revision || ''), image: !!b.image }; }
// What the family chose for this banner: 'standard' | 'classic' | 'image' | one of the moving pictures
function bwChoice(key) {
  const c = bwEnsureList()[key];
  return c ? bwEntry(c) : bwEntry({ kind: 'standard' });
}
// The part of the photo that is shown: posX / pos = 0..100 % of what sticks out of the banner, zoom = 1..3
function bwPhotoStyle(c) {
  const at = `${bwNum(c.posX, 0, 100, 50)}% ${bwNum(c.pos, 0, 100, 50)}%`;
  return `background-position:${at};transform-origin:${at};transform:scale(${bwNum(c.zoom, 1, 3, 1)})`;
}
function bwPhotoHtml(url, c) {
  return `<div class="fam-band bw-photo" aria-hidden="true"><span class="bw-photo-in" style="background-image:url('${bwEsc(url)}');${bwPhotoStyle(c)}"></span></div>`;
}
// Is a picture shown (true) or the standard of the page (false)?
function bwIsPicture(key) {
  const c = bwChoice(key), slot = bwSlots[key] || {};
  if (c.kind === 'image') return !!(bwImages[key] && bwImages[key].url);
  return c.kind === 'classic' ? !!slot.classic : (bnIsScene(c.kind) && !!slot.scenes);
}
function bwInner(key, slot, choice) {
  const c = choice || bwChoice(key);
  if (c.kind === 'image' && bwImages[key] && bwImages[key].url) return bwPhotoHtml(bwImages[key].url, c);
  if (bnIsScene(c.kind) && slot.scenes) return `<div class="fam-band bw-scene" aria-hidden="true">${bnSceneHtml(c.kind)}</div>`;
  if (c.kind === 'classic' && slot.classic) { try { return slot.classic(); } catch (e) { /* fall back to standard */ } }
  return slot.std;
}
function bwButtonHtml(key) {
  if (!bwCanEdit() || (bwSlots[key] && !bwSlots[key].button)) return '';
  return `<button type="button" class="bw-edit" data-bw-edit="${bwEsc(key)}" title="${bwEsc(tk('bw.edit'))}" aria-label="${bwEsc(tk('bw.edit'))}">${typeof wxIcon === 'function' ? wxIcon('picture') || '🖼' : '🖼'}</button>`;
}

// Key of a banner: kind + ID of the thing it belongs to (characters the server does not take are dropped)
function bwKey(kind, id) {
  const k = String(kind || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 20);
  const i = String(id == null ? '' : id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  return i ? k + ':' + i : k;
}
// The banner of a page. standardHtml = what the page draws by default; opts: see the top of this file.
function bwBand(key, standardHtml, opts) {
  if (!BW_KEY_RE.test(key || '')) return standardHtml;
  const o = opts || {};
  const slot = { std: standardHtml, classic: typeof o.classic === 'function' ? o.classic : null, scenes: o.scenes === true, button: o.button !== false };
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
    const host = el.closest('[data-bw-host]');
    if (host) host.classList.toggle('is-pic', bwIsPicture(key));
  });
}

/* ---------- Chooser (since 2.11.0 a sheet with a large preview: the photo is moved right there with the finger) ---------- */
let bwDlg = null; // { key, kind, pos, posX, zoom, ratio (width / height of the photo), data (new picture), dataUrl, msg, busy }
let bwDrag = null;
function bwDlgPhoto() { const d = bwDlg; return d.data ? d.dataUrl : (bwImages[d.key] && bwImages[d.key].url) || ''; }
function bwPreviewHtml() {
  const d = bwDlg, slot = bwSlots[d.key] || { std: '' };
  if (d.kind === 'image') return bwPhotoHtml(bwDlgPhoto(), d);
  return bwInner(d.key, slot, { kind: d.kind });
}
// [kind, name, hint, CSS picture of the small preview ('' = html)]
function bwOptions() {
  const d = bwDlg, slot = bwSlots[d.key] || {};
  const out = slot.scenes ? bnScenes().map(x => [x.id, x.name, x.hint]) : [];
  out.push(['standard', tk(slot.scenes ? 'bw.plain' : 'bw.standard'), tk(slot.scenes ? 'bw.plainHint' : 'bw.standardHint')]);
  if (slot.classic) out.push(['classic', tk('bw.classic'), tk('bw.classicHint')]);
  if (bwDlgPhoto()) out.push(['image', tk('bw.photo'), tk('bw.photoMove')]);
  return out;
}
function bwOptionPrev(kind) {
  const d = bwDlg, slot = bwSlots[d.key] || { std: '' };
  if (bnIsScene(kind)) return `<span class="bw-thumb" style='background-image:${bnSceneStill(kind)}'></span>`;
  return `<span class="bw-thumb">${kind === 'image' ? bwPhotoHtml(bwDlgPhoto(), d) : bwInner(d.key, slot, { kind: kind })}</span>`;
}
function bwDialogHtml() {
  const d = bwDlg;
  const own = d.kind === 'image' && !!bwDlgPhoto();
  return `<div class="hp-sheet fmp-sheet bw-dialog" style="${bwEsc(d.color ? '--fz:' + d.color : '')}" role="dialog" aria-modal="true" aria-labelledby="bwTitle">
      <div class="fmp-sheet-head"><h3 id="bwTitle">${bwEsc(tk('bw.title'))}</h3><button type="button" class="fmp-ib" data-bw-act="cancel" aria-label="${bwEsc(tk('common.close'))}">${wxIcon('cross')}</button></div>
      <div class="bw-big${own ? ' is-own' : ''}"${own ? ` data-bw-drag tabindex="0" role="group" aria-label="${bwEsc(tk('bw.moveKeys'))}"` : ''}>${bwPreviewHtml()}${own ? `<span class="bw-move">${bwEsc(tk('bw.move'))}</span>` : ''}</div>
      ${own ? `<label class="bw-zoom"><span>${bwEsc(tk('bw.size'))}</span><input type="range" min="1" max="3" step="0.05" value="${bwNum(d.zoom, 1, 3, 1)}" data-bw-zoom></label>` : ''}
      <div class="bw-opts">${bwOptions().map(([kind, name, hint]) => `
        <button type="button" class="bw-opt${d.kind === kind ? ' on' : ''}" data-bw-kind="${kind}" aria-pressed="${d.kind === kind}">
          ${bwOptionPrev(kind)}<b>${bwEsc(name)}</b><span class="bw-hint">${bwEsc(hint)}</span>
        </button>`).join('')}
      </div>
      <button type="button" class="fmp-wide" data-bw-act="pick">${wxIcon('picture')}<span>${bwEsc(tk(bwDlgPhoto() ? 'bw.pickOther' : 'bw.pick'))}</span></button>
      <input type="file" accept="image/*" class="hidden" data-bw-file>
      <p class="bw-note">${bwEsc(tk('bw.forAll'))}</p>
      <div class="bw-msg${d.msg ? '' : ' hidden'}" role="alert">${bwEsc(d.msg || '')}</div>
      <button type="button" class="fmp-wide is-main" data-bw-act="save"${d.busy ? ' disabled' : ''}>${bwEsc(tk('common.save'))}</button>
    </div>`;
}
function bwDraw() {
  const wrap = document.getElementById('bwModal');
  if (!wrap || !bwDlg) return;
  const old = wrap.querySelector('.bw-dialog'), top = old ? old.scrollTop : 0;
  wrap.innerHTML = bwDialogHtml();
  if (old) { const now = wrap.querySelector('.bw-dialog'); now.classList.add('no-anim'); now.scrollTop = top; }
}
// Width / height of the photo: needed to move it exactly as far as the finger
function bwMeasure() {
  const d = bwDlg, url = bwDlgPhoto();
  if (!url) return;
  const img = new Image();
  img.onload = () => { if (bwDlg === d && img.naturalHeight) d.ratio = img.naturalWidth / img.naturalHeight; };
  img.src = url;
}
function bwOpen(key) {
  if (!bwCanEdit() || !bwSlots[key]) return;
  const c = bwChoice(key);
  const slotEl = document.querySelector(`[data-bw-slot="${key}"]`);
  const shown = c.kind === 'standard' || bwIsPicture(key) ? c.kind : 'standard';
  bwDlg = { key: key, kind: shown, pos: c.pos, posX: c.posX, zoom: c.zoom, ratio: 1.6, data: '', dataUrl: '', msg: '', busy: false,
    color: slotEl ? getComputedStyle(slotEl).getPropertyValue('--fz').trim() : '' };
  let wrap = document.getElementById('bwModal');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'bwModal';
    wrap.className = 'hp-overlay bw-modal';
    document.body.appendChild(wrap);
  }
  bwDraw();
  bwMeasure();
}
function bwClose() {
  const wrap = document.getElementById('bwModal');
  if (wrap) wrap.remove();
  if (bwDlg && bwDlg.dataUrl && bwDlg.dataUrl.indexOf('blob:') === 0) { try { URL.revokeObjectURL(bwDlg.dataUrl); } catch (e) { /* ignore */ } }
  bwDlg = null;
  bwDrag = null;
}
// Moves the photo by a distance in pixels, starting from the position in "from"
function bwMove(box, dx, dy, from) {
  const d = bwDlg, z = bwNum(d.zoom, 1, 3, 1);
  const w = Math.max(box.width, box.height * d.ratio) * z, h = Math.max(box.height, box.width / d.ratio) * z;
  const at = (p, by, over) => (over < 1 ? p : Math.max(0, Math.min(100, p - by / over * 100)));
  d.posX = at(from.posX, dx, w - box.width);
  d.pos = at(from.pos, dy, h - box.height);
  bwShowMoved();
}
function bwShowMoved() {
  document.querySelectorAll('#bwModal .bw-big .bw-photo-in, #bwModal [data-bw-kind="image"] .bw-photo-in').forEach(el => {
    const at = `${bwDlg.posX}% ${bwDlg.pos}%`;
    el.style.backgroundPosition = at;
    el.style.transformOrigin = at;
    el.style.transform = `scale(${bwDlg.zoom})`;
  });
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
  if (d.kind === 'image' && !d.data && !(bwImages[d.key] && bwImages[d.key].url)) { d.msg = tk('bw.pickFirst'); bwDraw(); return; }
  d.busy = true; d.msg = ''; bwDraw();
  const body = { key: d.key, kind: d.kind, pos: Math.round(d.pos), posX: Math.round(d.posX), zoom: Math.round(d.zoom * 100) / 100 };
  if (d.kind === 'image' && d.data) body.image = d.data;
  try {
    const res = await apiFetch('/api/pinn/banner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.success) throw new Error(out.error || tk('bw.saveFailed'));
    const b = out.banner || {};
    bwEnsureList();
    if (bwKnown(b.kind)) bwList[d.key] = bwEntry(b);
    else delete bwList[d.key];
    if (b.kind === 'image' && d.data) bwSetImage(d.key, String(b.revision || ''), d.data);
    else if (b.kind === 'image' && bwImages[d.key]) bwImages[d.key].revision = String(b.revision || '');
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
  const opt = ev.target.closest('[data-bw-kind]');
  if (opt) { bwDlg.kind = opt.getAttribute('data-bw-kind'); bwDlg.msg = ''; bwDraw(); return; }
  const act = ev.target.closest('[data-bw-act]');
  if (!act) return;
  const a = act.getAttribute('data-bw-act');
  if (a === 'cancel') bwClose();
  else if (a === 'save') bwSave();
  else if (a === 'pick') { const f = wrap.querySelector('[data-bw-file]'); if (f) f.click(); }
}, true);
document.addEventListener('change', async ev => {
  if (!bwDlg || !ev.target.closest || !ev.target.closest('#bwModal') || !ev.target.hasAttribute('data-bw-file')) return;
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  try {
    const data = await bwShrink(file);
    if (!bwDlg) return;
    if (bwDlg.dataUrl && bwDlg.dataUrl.indexOf('blob:') === 0) { try { URL.revokeObjectURL(bwDlg.dataUrl); } catch (e) { /* ignore */ } }
    Object.assign(bwDlg, { data: data, dataUrl: bwDataToUrl(data), kind: 'image', msg: '', pos: 50, posX: 50, zoom: 1 });
    bwMeasure();
  } catch (e) { if (bwDlg) bwDlg.msg = (e && e.message) || tk('account.dashBg.unreadable'); }
  bwDraw();
});
document.addEventListener('input', ev => {
  if (!bwDlg || !ev.target.hasAttribute || !ev.target.hasAttribute('data-bw-zoom')) return;
  bwDlg.zoom = bwNum(ev.target.value, 1, 3, 1);
  bwShowMoved();
});
// Moving the photo in the preview: finger, mouse or arrow keys
document.addEventListener('pointerdown', ev => {
  const box = bwDlg && ev.target.closest && ev.target.closest('[data-bw-drag]');
  if (!box || ev.button) return;
  try { box.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
  bwDrag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, rect: box.getBoundingClientRect(), from: { pos: bwDlg.pos, posX: bwDlg.posX } };
});
document.addEventListener('pointermove', ev => {
  if (!bwDrag || !bwDlg || ev.pointerId !== bwDrag.id) return;
  bwMove(bwDrag.rect, ev.clientX - bwDrag.x, ev.clientY - bwDrag.y, bwDrag.from);
});
['pointerup', 'pointercancel'].forEach(n => document.addEventListener(n, () => { bwDrag = null; }));
document.addEventListener('keydown', ev => {
  const box = bwDlg && ev.target.closest && ev.target.closest('[data-bw-drag]');
  const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[ev.key];
  if (!box || !step) return;
  ev.preventDefault();
  bwMove(box.getBoundingClientRect(), step[0], step[1], { pos: bwDlg.pos, posX: bwDlg.posX });
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && bwDlg) bwClose(); });

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('bannerpicker');
