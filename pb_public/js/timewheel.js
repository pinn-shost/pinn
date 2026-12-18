/* pinn. – Time wheel for every date and time field (js/timewheel.js, since 1.185.1)
   Classic script, no build step: loaded right after js/popups.js (order in src/frame.html and pinn-setup.sh).
   Prefix zr… (functions, variables), CSS classes zr-* in css/timewheel.css.
   Every <input type="date">, "time" and "datetime-local" of the app – also those of add-ons and those drawn later – opens a wheel
   like an alarm clock instead of the picker of the browser (the same kind of wheel as in the add-on "Baby"). Above the wheel the value
   stands in a text field: it can also be typed with the keyboard (date in the order of the language, e.g. 24.12.2026 or 12/24/2026,
   time as 18:30 or 1830). "OK" writes the value into the field in the usual form (YYYY-MM-DD, HH:MM) and sends the events "input" and
   "change", so the code of the field works as before; min/max of the field are kept, "Clear" only appears on fields that are not
   required. A field opts out with data-no-wheel (on the field or a parent). The fields are made read-only, so the browser does not
   open its own picker; a tap, a click, Enter, Space or Arrow down opens the wheel.
   For add-ons: window.pinnTimeWheel.open(input) opens the wheel for a field, pinnTimeWheel.isOn() tells whether the wheel is active,
   pinnTimeWheel.duration({ title, secs, onDone(secs) }) asks for a duration (hours, minutes, seconds – e.g. the timers of the cooking mode).
   Since 1.186.0 a tap on a phone never reaches the field itself (touchend is caught), so the picker of the device cannot open after the
   wheel; the wheel always starts with the value of the field (local time of the device), only an empty field starts with now.
   Since 1.187.0 "now" of an empty field is rounded up to 5 minutes (11:27 → 11:30; the button "Now" stays exact), and new entries
   start there too: pinnTimeWheel.newSlot(dayIso, minutes) gives { startDate, startTime, endDate, endTime } (e.g. new appointments). */

const ZR_ITEM = 44;      // height of one line (px)
const ZR_COPIES = 5;     // looping columns repeat their values, so they turn round like a clock
const ZR_TYPES = ['date', 'time', 'datetime-local'];
let zrState = null;      // { input, kind, cols: { key: el }, fmt }

function zrPad(n) { return String(n).padStart(2, '0'); }
function zrIsTarget(el) {
  return !!el && el.nodeType === 1 && el.tagName === 'INPUT' && ZR_TYPES.includes(el.type) && !el.disabled && !el.closest('[data-no-wheel]');
}
function zrLocale() { try { return sysLocale(); } catch (e) { return undefined; } }

// Order and separator of a date in the language: { order: ['d','m','y'], sep: '.' }
function zrDateFormat() {
  try {
    const parts = new Intl.DateTimeFormat(zrLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(new Date(2026, 10, 25));
    const order = parts.filter(p => p.type === 'day' || p.type === 'month' || p.type === 'year').map(p => p.type[0]);
    const lit = parts.find(p => p.type === 'literal');
    if (order.length === 3) return { order, sep: lit ? lit.value.trim().slice(0, 1) || lit.value.slice(0, 1) : '.' };
  } catch (e) { /* default below */ }
  return { order: ['d', 'm', 'y'], sep: '.' };
}
function zrFmtDate(o, f) {
  const map = { d: zrPad(o.d), m: zrPad(o.m), y: String(o.y) };
  return f.order.map(k => map[k]).join(f.sep);
}
function zrFmtTime(o) { return zrPad(o.h) + ':' + zrPad(o.min); }
function zrDaysIn(y, m) { return new Date(y, m, 0).getDate(); }

// Reads typed text: { d, m, y } / { h, min } / both – or null
function zrParseDate(text, f) {
  const nums = String(text || '').match(/\d+/g);
  if (!nums || nums.length < 3) return null;
  const o = {};
  f.order.forEach((k, i) => { o[k] = Number(nums[i]); });
  if (o.y < 100) o.y += 2000;
  if (o.m < 1 || o.m > 12 || o.y < 1000 || o.y > 9999 || o.d < 1 || o.d > zrDaysIn(o.y, o.m)) return null;
  return { d: o.d, m: o.m, y: o.y };
}
function zrParseTime(text) {
  const s = String(text || '').trim();
  let h, min;
  const m1 = s.match(/^(\d{1,2})\s*[:.h]\s*(\d{1,2})$/);
  const m2 = s.match(/^(\d{3,4})$/);
  if (m1) { h = Number(m1[1]); min = Number(m1[2]); } else if (m2) { h = Number(m2[1].slice(0, -2)); min = Number(m2[1].slice(-2)); } else return null;
  if (h > 23 || min > 59) return null;
  return { h, min };
}
// Now, rounded UP to the next step of minutes (since 1.187.0: new entries and empty fields start here, e.g. 11:27 → 11:30)
function zrNowRounded(step) {
  const d = new Date();
  const s = Math.max(1, Number(step) || 5) * 60000;
  d.setSeconds(0, 0);
  return new Date(Math.ceil(d.getTime() / s) * s);
}
// Start and end of a new entry on a day (ISO date; default today): start = now rounded up, end = start + minutes (default 60)
function zrNewSlot(dayIso, minutes) {
  const r = zrNowRounded(5);
  // a start after midnight stays on the chosen day (23:58 → 23:55)
  let h = r.getHours(), m = r.getMinutes();
  if (r.getDate() !== new Date().getDate()) { h = 23; m = 55; }
  const base = /^\d{4}-\d{2}-\d{2}$/.test(String(dayIso || '')) ? dayIso.split('-').map(Number) : null;
  const start = base ? new Date(base[0], base[1] - 1, base[2], h, m) : new Date(new Date().setHours(h, m, 0, 0));
  const end = new Date(start.getTime() + (Number(minutes) || 60) * 60000);
  const iso = d => d.getFullYear() + '-' + zrPad(d.getMonth() + 1) + '-' + zrPad(d.getDate());
  return { startDate: iso(start), startTime: zrPad(start.getHours()) + ':' + zrPad(start.getMinutes()), endDate: iso(end), endTime: zrPad(end.getHours()) + ':' + zrPad(end.getMinutes()) };
}
// Value of a field → parts; empty → now (time rounded up to 5 minutes, since 1.187.0)
function zrFromValue(kind, v, exact) {
  const now = exact || String(v || '') ? new Date() : zrNowRounded(5);
  const out = { d: now.getDate(), m: now.getMonth() + 1, y: now.getFullYear(), h: now.getHours(), min: now.getMinutes() };
  const dm = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dm) { out.y = Number(dm[1]); out.m = Number(dm[2]); out.d = Number(dm[3]); }
  const tm = String(v || '').match(/(?:^|T)(\d{2}):(\d{2})/);
  if (tm && kind !== 'date') { out.h = Number(tm[1]); out.min = Number(tm[2]); }
  return out;
}
function zrFmtDur(o) { return o.h + ':' + zrPad(o.min) + ':' + zrPad(o.s); }
// "10" = 10 minutes, "1:30" = 1 h 30 min, "0:10:30" = 10 min 30 s
function zrParseDur(text) {
  const nums = String(text || '').trim().match(/\d+/g);
  if (!nums || nums.length > 3) return null;
  const n = nums.map(Number);
  const o = n.length === 1 ? { h: Math.floor(n[0] / 60), min: n[0] % 60, s: 0 } : (n.length === 2 ? { h: n[0], min: n[1], s: 0 } : { h: n[0], min: n[1], s: n[2] });
  if (o.h > 23 || o.min > 59 || o.s > 59 || (o.h + o.min + o.s) === 0) return null;
  return o;
}
function zrToValue(kind, o) {
  const date = o.y + '-' + zrPad(o.m) + '-' + zrPad(o.d);
  const time = zrFmtTime(o);
  return kind === 'date' ? date : (kind === 'time' ? time : date + 'T' + time);
}

/* ---------- Columns ---------- */
function zrColHtml(key, values, loop, label) {
  let items = '';
  const copies = loop ? ZR_COPIES : 1;
  for (let c = 0; c < copies; c++) values.forEach((x, i) => { items += `<div class="zr-item" data-i="${i}">${escapeHtml(x)}</div>`; });
  return `<div class="zr-col zr-col-${key}" data-key="${key}" data-n="${values.length}" data-loop="${loop ? 1 : 0}" tabindex="0" role="spinbutton" aria-label="${escapeHtml(label)}" aria-valuemin="0" aria-valuemax="${values.length - 1}">${items}</div>`;
}
function zrColIndex(col) {
  const n = Number(col.dataset.n);
  const i = Math.round(col.scrollTop / ZR_ITEM);
  return col.dataset.loop === '1' ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i));
}
function zrColSet(col, i, smooth) {
  const n = Number(col.dataset.n);
  const top = ((col.dataset.loop === '1' ? Math.floor(ZR_COPIES / 2) * n : 0) + i) * ZR_ITEM;
  if (smooth && col.scrollTo) col.scrollTo({ top, behavior: 'smooth' }); else col.scrollTop = top;
}
// Tilts the lines like a drum and fades the ones far from the middle
function zrPaint(col) {
  const pad = (col.clientHeight - ZR_ITEM) / 2;
  const mid = col.scrollTop + col.clientHeight / 2;
  const items = col.children;
  col.querySelectorAll('.zr-item.on').forEach(x => x.classList.remove('on'));
  const first = Math.max(0, Math.floor(col.scrollTop / ZR_ITEM) - 2), last = Math.min(items.length - 1, first + 9);
  for (let i = first; i <= last; i++) {
    const dist = (pad + (i + 0.5) * ZR_ITEM - mid) / ZR_ITEM;
    const a = Math.max(-1, Math.min(1, dist / 3));
    items[i].style.transform = 'rotateX(' + (-a * 62).toFixed(1) + 'deg) scale(' + (1 - Math.abs(a) * 0.12).toFixed(3) + ')';
    items[i].style.opacity = (1 - Math.min(0.8, Math.abs(dist) * 0.3)).toFixed(2);
    items[i].classList.toggle('on', Math.abs(dist) < 0.5);
  }
  col.setAttribute('aria-valuenow', zrColIndex(col));
}

/* ---------- The window ---------- */
function zrEnsureModal() {
  let m = document.getElementById('zrModal');
  if (m) return m;
  m = document.createElement('div');
  m.id = 'zrModal';
  m.className = 'zr-modal fixed inset-0 hidden';
  m.setAttribute('data-keep-scroll', '');
  m.setAttribute('data-no-wheel', '');
  m.innerHTML = `<div class="zr-dialog" role="dialog" aria-modal="true" aria-labelledby="zrTitle">
      <div id="zrTitle" class="zr-title"></div>
      <input id="zrText" class="zr-text" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" />
      <p id="zrErr" class="zr-err" aria-live="polite"></p>
      <div id="zrWheels" class="zr-wheels"></div>
      <div class="zr-foot">
        <button type="button" id="zrClear" class="zr-btn zr-link"></button>
        <button type="button" id="zrNow" class="zr-btn zr-link"></button>
        <span class="zr-fill"></span>
        <button type="button" id="zrCancel" class="zr-btn"></button>
        <button type="button" id="zrOk" class="zr-btn zr-primary"></button>
      </div>
    </div>`;
  document.body.appendChild(m);
  m.addEventListener('click', (e) => { if (e.target === m) zrClose(); });
  m.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zrClose(); }
  });
  document.getElementById('zrCancel').addEventListener('click', zrClose);
  document.getElementById('zrOk').addEventListener('click', zrConfirm);
  document.getElementById('zrClear').addEventListener('click', () => zrCommit(''));
  document.getElementById('zrNow').addEventListener('click', () => { zrSetParts(zrFromValue(zrState.kind, '', true), true); zrSyncText(); });
  const text = document.getElementById('zrText');
  // touching the wheel ends typing: the text follows the wheel again
  document.getElementById('zrWheels').addEventListener('pointerdown', () => { if (document.activeElement === text) text.blur(); });
  text.addEventListener('blur', () => { if (zrState && zrReadText()) zrSyncText(); });
  text.addEventListener('input', () => {
    const o = zrReadText();
    document.getElementById('zrErr').textContent = '';
    if (o) zrSetParts(o, true);
  });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); zrConfirm(); } });
  return m;
}
// Parts typed into the text field, or null
function zrReadText() {
  if (!zrState) return null;
  const t = document.getElementById('zrText').value;
  if (zrState.kind === 'duration') return zrParseDur(t);
  const cur = zrCurrent();
  if (zrState.kind === 'time') { const x = zrParseTime(t); return x ? Object.assign(cur, x) : null; }
  if (zrState.kind === 'date') { const x = zrParseDate(t, zrState.fmt); return x ? Object.assign(cur, x) : null; }
  const parts = t.trim().split(/\s+/);
  const d = zrParseDate(parts[0], zrState.fmt);
  const tm = zrParseTime(parts.slice(1).join(''));
  return d && tm ? Object.assign(cur, d, tm) : null;
}
function zrCurrent() {
  const c = zrState.cols;
  if (zrState.kind === 'duration') return { h: zrColIndex(c.h), min: zrColIndex(c.min), s: zrColIndex(c.s) };
  const o = zrFromValue(zrState.kind, '');
  if (c.d) { o.d = zrColIndex(c.d) + 1; o.m = zrColIndex(c.m) + 1; o.y = zrState.years[zrColIndex(c.y)]; }
  if (c.h) { o.h = zrColIndex(c.h); o.min = zrColIndex(c.min); }
  if (c.d) o.d = Math.min(o.d, zrDaysIn(o.y, o.m));
  return o;
}
function zrSetParts(o, smooth) {
  const c = zrState.cols;
  if (c.s) zrColSet(c.s, o.s || 0, smooth);
  if (c.d) {
    const yi = zrState.years.indexOf(o.y);
    zrColSet(c.d, o.d - 1, smooth); zrColSet(c.m, o.m - 1, smooth); zrColSet(c.y, yi < 0 ? 0 : yi, smooth);
  }
  if (c.h) { zrColSet(c.h, o.h, smooth); zrColSet(c.min, o.min, smooth); }
  if (!smooth) Object.values(c).forEach(zrPaint);
}
function zrText(o) {
  if (zrState.kind === 'duration') return zrFmtDur(o);
  if (zrState.kind === 'time') return zrFmtTime(o);
  if (zrState.kind === 'date') return zrFmtDate(o, zrState.fmt);
  return zrFmtDate(o, zrState.fmt) + ' ' + zrFmtTime(o);
}
// The text follows the wheel – not while somebody types in it
function zrSyncText() {
  const t = document.getElementById('zrText');
  if (document.activeElement === t) return;
  t.value = zrText(zrCurrent());
}
function zrTitleOf(input, kind) {
  let label = '';
  if (input.id) { const l = document.querySelector('label[for="' + CSS.escape(input.id) + '"]'); if (l) label = l.textContent; }
  if (!label) label = input.getAttribute('aria-label') || input.title || '';
  if (!label) { const l = input.closest('label'); if (l) label = l.textContent; }
  if (!label) {
    const box = input.parentElement;
    const prev = box && box.querySelector('label');
    if (prev && prev.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING) label = prev.textContent;
  }
  label = String(label || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return label || tk(kind === 'time' ? 'zr.time' : (kind === 'date' ? 'zr.date' : 'zr.dateTime'));
}

function zrOpen(input) {
  if (!zrIsTarget(input)) return;
  const m = zrEnsureModal();
  const kind = input.type === 'datetime-local' ? 'datetime' : input.type;
  const fmt = zrDateFormat();
  const o = zrFromValue(kind, input.value);
  const minY = /^\d{4}/.test(input.min || '') ? Number(input.min.slice(0, 4)) : Math.min(o.y, new Date().getFullYear() - 110);
  const maxY = /^\d{4}/.test(input.max || '') ? Number(input.max.slice(0, 4)) : Math.max(o.y, new Date().getFullYear() + 15);
  const years = [];
  for (let y = minY; y <= maxY; y++) years.push(y);
  zrState = { input, kind, fmt, years, cols: {} };
  const months = [];
  for (let i = 0; i < 12; i++) months.push(new Date(2026, i, 1).toLocaleDateString(zrLocale(), { month: 'short' }).replace(/\.$/, ''));
  const days = [];
  for (let i = 1; i <= 31; i++) days.push(String(i));
  const hours = [], mins = [];
  for (let i = 0; i < 24; i++) hours.push(zrPad(i));
  for (let i = 0; i < 60; i++) mins.push(zrPad(i));
  // date columns in the order of the language (day month year, month day year, year month day)
  const dateCols = { d: zrColHtml('d', days, true, tk('zr.day')), m: zrColHtml('m', months, true, tk('zr.month')), y: zrColHtml('y', years.map(String), false, tk('zr.year')) };
  let html = '<div class="zr-band" aria-hidden="true"></div>';
  if (kind !== 'time') html += '<div class="zr-group">' + fmt.order.map(k => dateCols[k]).join('') + '</div>';
  if (kind !== 'date') html += '<div class="zr-group">' + zrColHtml('h', hours, true, tk('zr.hour')) + '<span class="zr-sep" aria-hidden="true">:</span>' + zrColHtml('min', mins, true, tk('zr.minute')) + '</div>';
  const wheels = document.getElementById('zrWheels');
  wheels.innerHTML = html;
  wheels.className = 'zr-wheels is-' + kind;
  wheels.querySelectorAll('.zr-col').forEach(col => { zrState.cols[col.dataset.key] = col; zrWireCol(col); });
  document.getElementById('zrTitle').textContent = zrTitleOf(input, kind);
  const text = document.getElementById('zrText');
  text.placeholder = kind === 'time' ? '18:30' : (kind === 'date' ? zrFmtDate({ d: 24, m: 12, y: 2026 }, fmt) : zrFmtDate({ d: 24, m: 12, y: 2026 }, fmt) + ' 18:30');
  text.setAttribute('aria-label', tk('zr.typeHint'));
  document.getElementById('zrErr').textContent = '';
  const clear = document.getElementById('zrClear');
  clear.textContent = tk('zr.clear');
  clear.classList.toggle('hidden', !!input.required);
  const nowBtn = document.getElementById('zrNow');
  nowBtn.textContent = tk(kind === 'date' ? 'common.today' : 'zr.now');
  nowBtn.classList.remove('hidden');
  document.getElementById('zrCancel').textContent = tk('common.cancel');
  document.getElementById('zrOk').textContent = tk('zr.ok');
  m.classList.remove('hidden');
  zrSetParts(o, false);
  text.value = zrText(o);
  // a mouse/keyboard device can type at once; on touch devices the keyboard only comes when the field is tapped
  if (zrFinePointer()) { text.focus(); text.select(); } else (document.getElementById('zrOk')).focus({ preventScroll: true });
}
function zrWireCol(col) {
  let frame = 0, settle = 0;
  col.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; zrPaint(col); if (zrState) zrSyncText(); });
    clearTimeout(settle);
    settle = setTimeout(() => {
      if (!zrState) return;
      // looping column: back to the middle copy (same value, the jump cannot be seen)
      if (col.dataset.loop === '1') {
        const n = Number(col.dataset.n), i = zrColIndex(col);
        if (Math.abs(col.scrollTop - (Math.floor(ZR_COPIES / 2) * n + i) * ZR_ITEM) > n * ZR_ITEM / 2) zrColSet(col, i, false);
      }
      // a day the month does not have (31 February) moves to the last day of the month
      const c = zrState.cols;
      if (c.d) {
        const o = zrCurrent();
        const di = zrColIndex(c.d) + 1;
        if (di > zrDaysIn(o.y, o.m)) zrColSet(c.d, zrDaysIn(o.y, o.m) - 1, true);
      }
    }, 160);
  }, { passive: true });
  col.addEventListener('click', (ev) => {
    const it = ev.target.closest('.zr-item');
    if (it) col.scrollTo({ top: Array.prototype.indexOf.call(col.children, it) * ZR_ITEM, behavior: 'smooth' });
  });
  col.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); zrConfirm(); return; }
    if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
    ev.preventDefault();
    const n = Number(col.dataset.n);
    let i = zrColIndex(col) + (ev.key === 'ArrowUp' ? -1 : 1);
    i = col.dataset.loop === '1' ? (i + n) % n : Math.max(0, Math.min(n - 1, i));
    zrColSet(col, i, true);
  });
}
function zrClose() {
  const m = document.getElementById('zrModal');
  if (m) m.classList.add('hidden');
  const input = zrState && zrState.input;
  zrState = null;
  // back to the field only with mouse/keyboard – on a phone the focus would open the picker of the device after the wheel
  if (input && document.contains(input) && zrFinePointer()) { try { input.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}
function zrFinePointer() { return !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches); }

// A duration: hours, minutes, seconds (since 1.186.0, e.g. own timers of the cooking mode)
function zrOpenDuration(opts) {
  opts = opts || {};
  zrEnsureModal();
  const m = document.getElementById('zrModal');
  const secs = Math.max(0, Math.round(Number(opts.secs) || 600));
  const o = { h: Math.min(23, Math.floor(secs / 3600)), min: Math.floor(secs / 60) % 60, s: secs % 60 };
  zrState = { input: null, kind: 'duration', cols: {}, onDone: typeof opts.onDone === 'function' ? opts.onDone : null };
  const hours = [], sixty = [];
  for (let i = 0; i < 24; i++) hours.push(String(i));
  for (let i = 0; i < 60; i++) sixty.push(zrPad(i));
  const wheels = document.getElementById('zrWheels');
  wheels.innerHTML = '<div class="zr-band" aria-hidden="true"></div><div class="zr-group">' + zrColHtml('h', hours, true, tk('zr.hour'))
    + '<span class="zr-sep" aria-hidden="true">:</span>' + zrColHtml('min', sixty, true, tk('zr.minute'))
    + '<span class="zr-sep" aria-hidden="true">:</span>' + zrColHtml('s', sixty, true, tk('zr.second')) + '</div>';
  wheels.className = 'zr-wheels is-duration';
  wheels.querySelectorAll('.zr-col').forEach(col => { zrState.cols[col.dataset.key] = col; zrWireCol(col); });
  document.getElementById('zrTitle').textContent = String(opts.title || tk('zr.duration')).slice(0, 60);
  const text = document.getElementById('zrText');
  text.placeholder = '0:10:00';
  text.setAttribute('aria-label', tk('zr.typeHint'));
  document.getElementById('zrErr').textContent = '';
  document.getElementById('zrClear').classList.add('hidden');
  document.getElementById('zrNow').classList.add('hidden');
  document.getElementById('zrCancel').textContent = tk('common.cancel');
  document.getElementById('zrOk').textContent = tk('zr.ok');
  m.classList.remove('hidden');
  zrSetParts(o, false);
  text.value = zrText(o);
  if (zrFinePointer()) { text.focus(); text.select(); } else document.getElementById('zrOk').focus({ preventScroll: true });
}
function zrConfirm() {
  if (!zrState) return;
  const text = document.getElementById('zrText');
  let o = zrCurrent();
  // typed text that does not match the wheel (e.g. typed, then OK at once): the text wins if it is valid
  if (text.value.trim() && text.value !== zrText(o)) {
    const t = zrReadText();
    if (!t) {
      document.getElementById('zrErr').textContent = tk('zr.invalid', { example: text.placeholder });
      return;
    }
    o = t;
  }
  if (zrState.kind === 'duration') {
    const done = zrState.onDone;
    const secs = o.h * 3600 + o.min * 60 + o.s;
    if (!secs) { document.getElementById('zrErr').textContent = tk('zr.invalid', { example: text.placeholder }); return; }
    zrClose();
    if (done) done(secs);
    return;
  }
  let v = zrToValue(zrState.kind, o);
  const input = zrState.input;
  // min / max of the field
  if (input.min && v < input.min) v = input.min;
  if (input.max && v > input.max) v = input.max;
  zrCommit(v);
}
function zrCommit(v) {
  if (!zrState) return;
  const input = zrState.input;
  const changed = input.value !== v;
  input.value = v;
  zrClose();
  if (changed) {
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

/* ---------- Every date and time field of the app ---------- */
function zrPrepare(root) {
  const list = root && root.nodeType === 1 ? (zrIsTarget(root) ? [root] : Array.from(root.querySelectorAll('input[type="date"], input[type="time"], input[type="datetime-local"]'))) : [];
  list.forEach(el => {
    if (el.dataset.zr === '1' || !zrIsTarget(el)) return;
    el.dataset.zr = '1';
    el.readOnly = true;   // keeps the picker of the browser away; the value stays in the usual form
    el.classList.add('zr-field');
  });
}
function zrFromEvent(e) {
  const el = e.target && e.target.closest ? e.target.closest('input') : null;
  return el && el.dataset.zr === '1' && zrIsTarget(el) ? el : null;
}
document.addEventListener('click', (e) => {
  const el = zrFromEvent(e);
  if (!el) return;
  e.preventDefault();
  zrOpen(el);
}, true);
// Phones: the tap is caught at touchend, so the field never gets the focus (no picker of the device after the wheel)
let zrTouch = null;
document.addEventListener('touchstart', (e) => {
  const el = zrFromEvent(e);
  const t = e.touches && e.touches[0];
  zrTouch = el && t ? { el, x: t.clientX, y: t.clientY } : null;
}, { capture: true, passive: true });
document.addEventListener('touchend', (e) => {
  if (!zrTouch) return;
  const start = zrTouch;
  zrTouch = null;
  const t = e.changedTouches && e.changedTouches[0];
  if (!t || zrFromEvent(e) !== start.el || Math.abs(t.clientX - start.x) > 10 || Math.abs(t.clientY - start.y) > 10) return;
  e.preventDefault();
  zrOpen(start.el);
}, { capture: true, passive: false });
// safety net: a field that still gets the focus on a touch device (label, assistive tools) gives it away at once
document.addEventListener('focusin', (e) => {
  const el = zrFromEvent(e);
  if (el && !zrFinePointer()) el.blur();
}, true);
document.addEventListener('keydown', (e) => {
  const el = zrFromEvent(e);
  if (!el || !['Enter', ' ', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  zrOpen(el);
}, true);
if (document.body) {
  zrPrepare(document.body);
  new MutationObserver((list) => {
    list.forEach(m => {
      if (m.type === 'childList') m.addedNodes.forEach(n => zrPrepare(n));
      else if (m.type === 'attributes' && zrIsTarget(m.target)) zrPrepare(m.target);
    });
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'disabled'] });
}

window.pinnTimeWheel = {
  isOn: () => true,
  open: (input) => zrOpen(input),
  duration: (opts) => zrOpenDuration(opts),
  newSlot: (dayIso, minutes) => zrNewSlot(dayIso, minutes),
};

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('timewheel');
