/* pinn. – Baby add-on, everything besides sleep (js/sleep-baby.js)
   Part of the add-on "Baby" (not part of pinn.). Loaded by js/sleep.js (the core: children, sleep, page, offline queue).
   Classic script, shared global scope: every name starts with "sl" / "SL_".

   Topics (all stored in the collection "baby_entries", one record per entry, field "type"):
     feed    breastfeeding (timer, side), bottle (milk, ml), solid food        data { kind, side, milk, ml, food }
     pump    pumping (timer, ml, side)                                         data { ml, side }
     diaper  wet / dirty, colour, amount                                       data { wet, solid, color, amount }
     growth  weight, length, head circumference -> BMI and WHO percentiles     data { kg, cm, head }
     tummy   tummy time (timer), milestone                                     data { milestone }
     temp    temperature                                                       data { c }
     note    note with an optional photo                                       field photo (small JPEG as data URL)
   Running timers have an empty "end" (like a running sleep).

   Feeding forecast: the interval between feeds is learned from the last 4 days (day and night apart, recent days count
   more), blended with typical intervals for the age; feeds less than 30 minutes apart count as one (side change, cluster).
   The next feed is shown as a window that gets narrower with steadier data, plus the side to start with.

   Tummy time, temperature and notes are tabs of their own; everything respects the areas and
   kinds of feeding that are switched off for the child (slOn / slFeedOn / slTabOn in js/sleep.js). */

const SL_TYPES = ['feed', 'pump', 'diaper', 'growth', 'tummy', 'temp', 'note'];
// Own line icons in the style of pinn. (24 grid, stroke 1.8, round ends; class "a" = accent colour) for what has no fitting emoji
const SL_SVG = {
  breast: '<circle cx="8.4" cy="4.9" r="2.5"/><path d="M5 21v-5.6a6 6 0 0 1 5.2-5.9"/><path d="M7.6 15.4c3.1 3.4 8.9 4 12.6.9"/><circle class="a" cx="13.4" cy="12.3" r="2.4"/><path class="a" d="M15.7 13.1c1.9.2 3.5 1 4.5 2.3"/>',
  pump: '<path d="M6.5 3.5h11L14 8.5h-4z"/><path d="M10 8.5V11M14 8.5V11"/><rect x="7.5" y="11" width="9" height="9.5" rx="2.2"/><path class="a" d="M12 13.6c1.2 1.4 1.9 2.5 1.9 3.4a1.9 1.9 0 0 1-3.8 0c0-.9.7-2 1.9-3.4z"/>',
  poop: '<path d="M6.3 20.5h11.4a2.6 2.6 0 0 0 .2-5.2 2.3 2.3 0 0 0-1.4-4.1 2.1 2.1 0 0 0-1.8-3.2c-.5 0-1 .1-1.3.4.2-1.4-.5-2.6-2-3.3.4 1.4-.4 2.6-1.6 2.9A2.1 2.1 0 0 0 8.4 11.2 2.3 2.3 0 0 0 6.2 15.3a2.6 2.6 0 0 0 .1 5.2z"/><path d="M8.4 15.3h7.2M9.6 11.2h4.8"/>',
  bottle: '<path d="M10.4 6.4V4.6c0-1.2.7-2.1 1.6-2.1s1.6.9 1.6 2.1v1.8"/><path d="M8 6.4h8"/><path d="M8.6 6.4v2.4h6.8V6.4"/><rect x="7.6" y="8.8" width="8.8" height="12.7" rx="2.6"/><path class="a" d="M7.6 14.2h8.8"/><path d="M10 17h1.8M10 11.5h1.8"/>',
  drop: '<path d="M12 3.6c3.3 4 5.6 7.3 5.6 10.3a5.6 5.6 0 0 1-11.2 0c0-3 2.3-6.3 5.6-10.3z"/><path class="a" d="M9.6 14.4a2.6 2.6 0 0 0 2.2 2.4"/>',
};
function slIcon(name) { return '<svg class="sl-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (SL_SVG[name] || '') + '</svg>'; }
const SL_ICON = { feed: slIcon('bottle'), breast: slIcon('breast'), bottle: slIcon('bottle'), solid: '🥣', pump: slIcon('pump'), diaper: '🧷', growth: '📏', tummy: '🧸', temp: '🌡️', note: '📝', sleep: '😴', night: '🌙', wake: '☀️' };
const SL_DIAPER_ICON = { wet: slIcon('drop'), solid: slIcon('poop'), both: slIcon('drop') + slIcon('poop') };
const SL_DIAPER_COLORS = ['yellow', 'brown', 'green', 'black', 'red', 'white', 'orange', 'gray'];
const SL_DIAPER_HEX = { yellow: '#E2B93B', brown: '#8A5A2B', green: '#5E8C31', black: '#2A2622', red: '#C23B32', white: '#F2EFE6', orange: '#E07A2E', gray: '#9A968C' };
let slFeedTab = 'feed';     // feed | pump
let slGrowthTab = 'weight'; // weight | length | head

/* ---------- Helpers ---------- */
function slNum(str) {
  const s = String(str == null ? '' : str).trim();
  if (!s) return NaN;
  try { if (window.PINN_REGION && typeof PINN_REGION.parse === 'function') { const v = PINN_REGION.parse(s); if (typeof v === 'number' && !isNaN(v)) return v; } } catch (e) { /* fall back below */ }
  let t = s.replace(/\s/g, '');
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else t = t.replace(',', '.');
  const v = parseFloat(t);
  return isNaN(v) ? NaN : v;
}
function slFmt(v, digits) { try { return Number(v).toLocaleString(slLocale(), { minimumFractionDigits: 0, maximumFractionDigits: digits == null ? 1 : digits }); } catch (e) { return String(Math.round(v * 10) / 10); } }
function slNumField(v) { return v === '' || v == null || isNaN(v) ? '' : slFmt(v, 2); }
function slEntriesOf(kidId, type) { return slEntries.filter(e => e.child === kidId && (!type || e.type === type) && slDate(e.start)); }
function slSorted(list, desc) { return list.slice().sort((a, b) => desc ? slDate(b.start) - slDate(a.start) : slDate(a.start) - slDate(b.start)); }
function slRunning(kidId, type) { return slEntriesOf(kidId, type).find(e => !e.end) || null; }
function slSeg(act, cur, items) {
  return '<div class="sl-seg-sw" role="group">' + items.map(i => '<button type="button" class="' + (cur === i[0] ? 'on' : '') + '" data-sl="' + act + '" data-v="' + i[0] + '">' + slEsc(i[1]) + '</button>').join('') + '</div>';
}
function slAddEntry(type, start, end, data, extra) {
  const kid = slKid();
  if (!kid) return '';
  const id = slId();
  slDo(SL_ENTRIES, 'create', id, Object.assign({ family: slFam(), child: kid.id, type: type, start: slIso(start), end: end === '' ? '' : (end ? slIso(end) : slIso(start)), data: data || {}, note: '', photo: '', by: slMe().id || '' }, extra || {}));
  return id;
}
// Short text of an entry (lists, timeline)
function slEntryText(e) {
  for (const f of SL_X.text) { const t = f(e); if (t != null) return t; }   // 1.2.0: doses, bath, activities, milestones (js/sleep-more.js)
  const d = e.data || {};
  const dur = e.end && e.end !== e.start ? slDur((slDate(e.end) - slDate(e.start)) / SL_MIN) : '';
  if (e.type === 'feed') {
    if (d.kind === 'bottle') return [slT('feed.bottle'), d.ml ? slFmt(d.ml, 0) + ' ml' : '', d.milk ? slT('milk.' + d.milk) : ''].filter(Boolean).join(' · ');
    if (d.kind === 'solid') return [slT('feed.solid'), d.food || '', d.amount || ''].filter(Boolean).join(' · ');
    return [slT('feed.breast'), d.side ? slT('side.' + d.side) : '', e.end ? dur : slT('log.running')].filter(Boolean).join(' · ');
  }
  if (e.type === 'pump') return [slT('pump.title'), d.ml ? slFmt(d.ml, 0) + ' ml' : '', d.side ? slT('side.' + d.side) : '', e.end ? dur : slT('log.running')].filter(Boolean).join(' · ');
  if (e.type === 'diaper') return [d.wet && d.solid ? slT('diaper.both') : d.solid ? slT('diaper.solid') : d.wet ? slT('diaper.wet') : slT('diaper.dry'), d.color ? slT('color.' + d.color) : '', d.amount ? slT('amount.' + d.amount) : ''].filter(Boolean).join(' · ');
  if (e.type === 'growth') return [d.kg ? slFmt(d.kg, 3) + ' kg' : '', d.cm ? slFmt(d.cm, 1) + ' cm' : '', d.head ? slT('growth.headShort') + ' ' + slFmt(d.head, 1) + ' cm' : ''].filter(Boolean).join(' · ');
  if (e.type === 'tummy') return [slT('tummy.title'), e.end ? dur : slT('log.running'), d.milestone || ''].filter(Boolean).join(' · ');
  if (e.type === 'temp') return slFmt(d.c, 1) + ' °C';
  if (e.type === 'note') return String(e.note || '').split('\n')[0] || slT('note.title');
  return e.type;
}
function slEntryIcon(e) {
  const d = e.data || {};
  if (e.type === 'feed') return SL_ICON[d.kind] || SL_ICON.feed;
  if (e.type === 'diaper') return d.wet && d.solid ? SL_DIAPER_ICON.both : d.solid ? SL_DIAPER_ICON.solid : d.wet ? SL_DIAPER_ICON.wet : SL_ICON.diaper;
  return SL_ICON[e.type] || '•';
}
function slEntryRow(e, now) {
  const s = slDate(e.start);
  const sub = e.type !== 'note' && e.note ? '<span class="sl-sub">' + slEsc(e.note) + '</span>' : '';
  const ph = e.type === 'note' && (e.photo || e._ph) ? ' 📷' : '';
  const warn = e.type === 'temp' && (e.data || {}).c >= 38 ? ' sl-hot' : '';
  return '<div class="sl-row tap' + (e.end ? '' : ' run') + '" data-sl="edit-entry" data-id="' + slEsc(e.id) + '"><span class="sl-row-ico">' + slEntryIcon(e) + '</span><span class="sl-grow' + warn + '">'
    + slEsc(slEntryText(e)) + ph + sub + '</span><span class="sl-row-t">' + slEsc(slTime(s)) + '</span></div>';
}
function slDayGroups(list, max) {
  const groups = {};
  list.forEach(e => { const k = slDayKey(slDate(e.start)); (groups[k] = groups[k] || []).push(e); });
  return Object.keys(groups).sort().reverse().slice(0, max || 14).map(k => ({ key: k, list: slSorted(groups[k], true) }));
}
function slSumHtml(v) { return v && v.html ? v.html : slEsc(v); }   // a day sum: text, or { html } with icons
function slListHtml(list, now, sumFn) {
  if (!list.length) return '<div class="sl-card sl-empty"><span class="sl-ico">📖</span>' + slEsc(slT('log.empty')) + '</div>';
  return slDayGroups(list, 14).map(g => '<div class="sl-card"><div class="sl-card-h sl-dayh"><span>' + slEsc(slDayLabel(g.key)) + '</span><span>' + slSumHtml(sumFn ? sumFn(g.list) : '') + '</span></div>'
    + g.list.map(e => slEntryRow(e, now)).join('') + '</div>').join('');
}
// Bars for the last 7 days: series = [{ cls, val(dayKey) }]
function slBars7(now, series, unit) {
  const today = slDayKey(now);
  const keys = [];
  for (let i = 6; i >= 0; i--) keys.push(slAddDays(today, -i));
  const tot = keys.map(k => series.reduce((s, x) => s + x.val(k), 0));
  const top = Math.max(1, ...tot) * 1.15;
  const W = 320, H = 130, pad = 8, bw = (W - pad) / 7;
  let svg = '';
  keys.forEach((k, i) => {
    const x = pad + i * bw + bw * 0.2, w = bw * 0.6;
    let y = H - 18;
    series.forEach(s => {
      const h = s.val(k) / top * (H - 34);
      if (h > 0) svg += '<rect class="' + s.cls + '" x="' + x.toFixed(1) + '" y="' + (y - h).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3"/>';
      y -= h;
    });
    if (tot[i] > 0) svg += '<text class="sl-axis sl-val" x="' + (x + w / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle">' + slEsc(slFmt(tot[i], 0) + (unit || '')) + '</text>';
    svg += '<text class="sl-axis" x="' + (x + w / 2).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle">' + slEsc(slWeekday(k)) + '</text>';
  });
  return '<svg class="sl-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' + svg + '</svg>';
}
function slLegend(items) { return '<div class="sl-legend">' + items.map(i => '<span><i class="' + i[0] + '"></i>' + slEsc(i[1]) + '</span>').join('') + '</div>'; }
function slAgeDays(kid, now) { const b = slDate(kid.birth ? kid.birth + 'T12:00:00' : ''); return b ? (now - b) / 86400000 : null; }

/* =========================================================================================================
   Feeding forecast
   ========================================================================================================= */
const SL_FEED_AGE = [[2, 150], [6, 170], [12, 190], [17, 210], [26, 225], [39, 240], [52, 270], [1e9, 300]];   // age in weeks -> minutes between feeds by day
function slIsDay(d) { const h = d.getHours(); return h >= 6 && h < 20; }
// Milk feeds as sessions: feeds that start within 30 minutes of the end of the one before count as one session
function slFeedSessions(kidId) {
  const list = slSorted(slEntriesOf(kidId, 'feed').filter(e => (e.data || {}).kind !== 'solid'));
  const out = [];
  list.forEach(e => {
    const s = slDate(e.start), en = slDate(e.end) || s;
    const last = out[out.length - 1];
    if (last && s - last.end < 30 * SL_MIN) { last.end = new Date(Math.max(last.end, en)); last.items.push(e); }
    else out.push({ start: s, end: en, items: [e] });
  });
  return out;
}
function slFeedModel(kid, now) {
  const weeks = slAgeWeeks(kid, now);
  const baseDay = (SL_FEED_AGE.find(r => weeks < r[0]) || SL_FEED_AGE[SL_FEED_AGE.length - 1])[1];
  const baseNight = baseDay * (weeks < 6 ? 1.15 : 1.4);
  const ses = slFeedSessions(kid.id);
  const obs = { day: [], night: [] };
  for (let i = 1; i < ses.length; i++) {
    const a = ses[i - 1].start, b = ses[i].start;
    const ageDays = (now - b) / 86400000;
    if (ageDays > 4 || b > now) continue;
    const gap = (b - a) / SL_MIN;
    const day = slIsDay(a);
    if (gap < 45 || gap > (day ? 480 : 720)) continue;
    obs[day ? 'day' : 'night'].push([gap, Math.pow(0.5, ageDays / 1.5)]);
  }
  const blend = (list, base) => {
    const clamp = list.map(p => [Math.min(base * 2, Math.max(base * 0.4, p[0])), p[1]]);
    const m = slWMean(clamp), w = slWSum(clamp), k = Math.min(0.85, w / (w + 3));
    return m == null ? base : base * (1 - k) + m * k;
  };
  const day = blend(obs.day, baseDay), night = blend(obs.night, baseNight);
  let cv = 0;
  if (obs.day.length >= 3) {
    const v = obs.day.map(p => p[0]), mean = v.reduce((s, x) => s + x, 0) / v.length;
    cv = Math.sqrt(v.reduce((s, x) => s + (x - mean) * (x - mean), 0) / v.length) / mean;
  }
  const conf = Math.min(1, obs.day.length / 12) * (1 - Math.min(0.5, cv));
  const last = ses.filter(s => s.start <= now).pop() || null;
  const M = { weeks: weeks, day: day, night: night, conf: conf, n: obs.day.length + obs.night.length, last: last, sessions: ses };
  if (last) {
    const iv = slIsDay(last.start) ? day : night;
    const at = new Date(last.start.getTime() + iv * SL_MIN);
    const r = Math.round(15 + 25 * (1 - conf));
    M.next = { at: at, from: new Date(at.getTime() - r * SL_MIN), to: new Date(at.getTime() + r * SL_MIN), interval: iv };
    M.over = now > M.next.to.getTime() + 15 * SL_MIN;
    // the side to start with: the other one than the last breast side
    const lastBreast = slSorted(slEntriesOf(kid.id, 'feed').filter(e => (e.data || {}).kind === 'breast' && (e.data || {}).side)).pop();
    if (lastBreast) { const sd = lastBreast.data.side; M.side = sd === 'left' ? 'right' : sd === 'right' ? 'left' : ''; M.lastSide = sd; }
  }
  return M;
}
// For the reminder push (called by the core)
function slFeedNext(kid, now) {
  const M = slFeedModel(kid, now);
  if (!M.next || slRunning(kid.id, 'feed')) return null;
  return { at: M.next.from, label: slTime(M.next.at) };
}

/* =========================================================================================================
   Growth: WHO percentiles
   ========================================================================================================= */
function slLms(measure, sex, months) {
  const t = window.SL_WHO && SL_WHO[measure] && SL_WHO[measure][sex];
  if (!t || months < 0 || months > 24) return null;
  const i = Math.min(23, Math.floor(months)), f = months - i;
  const a = t[i], b = t[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
function slPhi(z) {   // normal distribution (Abramowitz/Stegun 7.1.26)
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
  return 0.5 * (1 + (z >= 0 ? y : -y));
}
function slZ(lms, x) { const L = lms[0], M = lms[1], S = lms[2]; return Math.abs(L) < 1e-6 ? Math.log(x / M) / S : (Math.pow(x / M, L) - 1) / (L * S); }
function slAtZ(lms, z) { const L = lms[0], M = lms[1], S = lms[2]; return Math.abs(L) < 1e-6 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L); }
function slMonths(kid, d) { const b = slDate(kid.birth ? kid.birth + 'T12:00:00' : ''); return b ? (d - b) / (30.4375 * 86400000) : null; }
function slPercentile(kid, measure, value, d) {
  if (!value || (kid.sex !== 'f' && kid.sex !== 'm')) return null;
  const mo = slMonths(kid, d);
  if (mo == null) return null;
  const lms = slLms(measure, kid.sex, mo);
  return lms ? slPhi(slZ(lms, value)) * 100 : null;
}
function slPctText(p) { if (p == null) return ''; return p < 1 ? '<1' : p > 99 ? '>99' : String(Math.round(p)); }
const SL_GROWTH_KEY = { weight: 'kg', length: 'cm', head: 'head' };
function slGrowthChart(kid, list, measure, now) {
  const key = SL_GROWTH_KEY[measure];
  const pts = list.map(e => ({ m: slMonths(kid, slDate(e.start)), v: Number((e.data || {})[key]) })).filter(p => p.m != null && p.v > 0 && p.m >= 0).sort((a, b) => a.m - b.m);
  const ageNow = slMonths(kid, now) || 0;
  const xMax = Math.min(24, Math.max(6, Math.ceil(Math.max(ageNow, ...pts.map(p => p.m), 0) + 2)));
  const sexOk = kid.sex === 'f' || kid.sex === 'm';
  const Z = [-1.881, -1.036, 0, 1.036, 1.881];   // P3, P15, P50, P85, P97
  const curves = sexOk ? Z.map(z => { const c = []; for (let mo = 0; mo <= xMax; mo += 0.5) { const l = slLms(measure, kid.sex, mo); if (l) c.push([mo, slAtZ(l, z)]); } return c; }) : [];
  let yMin = Infinity, yMax = -Infinity;
  curves.forEach(c => c.forEach(p => { yMin = Math.min(yMin, p[1]); yMax = Math.max(yMax, p[1]); }));
  pts.filter(p => p.m <= xMax).forEach(p => { yMin = Math.min(yMin, p.v); yMax = Math.max(yMax, p.v); });
  if (!isFinite(yMin)) return '';
  const span = yMax - yMin || 1;
  yMin -= span * 0.05; yMax += span * 0.05;
  const W = 320, H = 200, L0 = 30, B0 = 18, T0 = 6;
  const X = (m) => L0 + (m / xMax) * (W - L0 - 6), Y = (v) => T0 + (1 - (v - yMin) / (yMax - yMin)) * (H - T0 - B0);
  const line = (c) => c.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ');
  const band = (lo, hi) => line(lo) + ' ' + hi.slice().reverse().map(p => 'L' + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ') + ' Z';
  let svg = '';
  const step = (yMax - yMin) > 20 ? 5 : (yMax - yMin) > 8 ? 2 : 1;
  for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) svg += '<line class="sl-grid" x1="' + L0 + '" x2="' + W + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="sl-axis" x="' + (L0 - 4) + '" y="' + (Y(v) + 3).toFixed(1) + '" text-anchor="end">' + v + '</text>';
  for (let m = 0; m <= xMax; m += xMax > 12 ? 3 : 2) svg += '<text class="sl-axis" x="' + X(m).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle">' + m + '</text>';
  if (curves.length) {
    svg += '<path class="sl-band1" d="' + band(curves[0], curves[4]) + '"/><path class="sl-band2" d="' + band(curves[1], curves[3]) + '"/>';
    svg += curves.map((c, i) => '<path class="sl-pline' + (i === 2 ? ' mid' : '') + '" d="' + line(c) + '"/>').join('');
    [[0, 'P3'], [2, 'P50'], [4, 'P97']].forEach(x => { const c = curves[x[0]], p = c[c.length - 1]; svg += '<text class="sl-axis" x="' + (X(p[0]) - 2).toFixed(1) + '" y="' + (Y(p[1]) - 3).toFixed(1) + '" text-anchor="end">' + x[1] + '</text>'; });
  }
  const vis = pts.filter(p => p.m <= xMax);
  if (vis.length > 1) svg += '<path class="sl-gline" d="' + line(vis.map(p => [p.m, p.v])) + '"/>';
  vis.forEach(p => { svg += '<circle class="sl-gdot" cx="' + X(p.m).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="4"/>'; });
  return '<svg class="sl-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + slEsc(slT('growth.' + measure)) + '">' + svg + '</svg>'
    + '<div class="sl-legend"><span>' + slEsc(slT('growth.axisMonths')) + '</span>' + (curves.length ? '<span><i class="sl-band1"></i>P3–P97</span><span><i class="sl-band2"></i>P15–P85</span>' : '') + '</div>';
}

/* =========================================================================================================
   Pages
   ========================================================================================================= */
function slHint(icon, key, vars, warn) { return '<div class="sl-card sl-tip' + (warn ? ' warn' : '') + '"><span class="sl-tip-ico">' + icon + '</span><span>' + slEsc(slT(key, vars)) + '</span></div>'; }
function slCareHints(kid, now) {
  let html = '';
  const temps = slSorted(slEntriesOf(kid.id, 'temp'), true);
  const t = temps[0];
  if (slOn(kid, 'temp') && t && now - slDate(t.start) < 6 * 3600000 && (t.data || {}).c >= 38) {
    const days = slAgeDays(kid, now);
    html += slHint('🌡️', days != null && days < 91 ? 'hint.feverYoung' : 'hint.fever', { c: slFmt(t.data.c, 1) }, true);
  }
  const days = slAgeDays(kid, now);
  if (slOn(kid, 'diaper') && days != null && days >= 6) {
    const dia = slEntriesOf(kid.id, 'diaper').map(e => ({ t: slDate(e.start), wet: !!(e.data || {}).wet }));
    const last24 = dia.filter(d => now - d.t < 86400000), prev = dia.filter(d => now - d.t >= 86400000 && now - d.t < 2 * 86400000);
    const wet = last24.filter(d => d.wet).length;
    if (prev.length >= 4 && last24.length >= 2 && wet < 5) html += slHint(slIcon('drop'), 'hint.fewWet', { n: wet }, false);
  }
  return html;
}
// Running timers (sleep, breastfeeding, pumping, tummy time) with a stop button
function slTimersHtml(kid, now) {
  const rows = [];
  const run = slLogsOf(kid.id).filter(l => !l.end).pop();
  if (run) rows.push('<div class="sl-timer"><span class="sl-row-ico">' + (run.kind === 'night' ? '🌙' : '😴') + '</span><span class="sl-grow">' + slEsc(slT(run.kind === 'night' ? 'state.night' : 'state.nap')) + ' <b>' + slEsc(slClock((now - slDate(run.start)) / SL_MIN)) + '</b></span><button type="button" class="sl-btn primary small" data-sl="stop">' + slEsc(slT('act.wake')) + '</button></div>');
  ['feed', 'pump', 'tummy'].forEach(type => {
    const e = slRunning(kid.id, type);
    if (!e) return;
    rows.push('<div class="sl-timer"><span class="sl-row-ico">' + slEntryIcon(e) + '</span><span class="sl-grow">' + slEsc(slEntryText(e).split(' · ').slice(0, 2).join(' · ')) + ' <b>' + slEsc(slClock((now - slDate(e.start)) / SL_MIN)) + '</b></span>'
      + (type === 'feed' && e.data.side !== 'both' ? '<button type="button" class="sl-btn small" data-sl="feed-switch" data-id="' + slEsc(e.id) + '">⇄ ' + slEsc(slT('feed.switch')) + '</button>' : '')
      + '<button type="button" class="sl-btn primary small" data-sl="timer-stop" data-id="' + slEsc(e.id) + '">' + slEsc(slT('act.stop')) + '</button></div>');
  });
  return rows.length ? '<div class="sl-card sl-timers"><div class="sl-card-h">' + slEsc(slT('home.running')) + '</div>' + rows.join('') + '</div>' : '';
}

/* ---------- Overview ---------- */
function slPageHome(kid, now) {
  const P = slPlan(kid, slLogsOf(kid.id), now);
  const F = slFeedModel(kid, now);
  const asleep = P.state === 'nap' || P.state === 'night';
  let html = SL_X.homeTop.map(f => f(kid, now)).join('') + slTimersHtml(kid, now) + slCareHints(kid, now);   // 1.2.0: warning cards on top
  // quick buttons
  const q = (act, icon, label, extra) => '<button type="button" class="sl-quick" data-sl="' + act + '"' + (extra || '') + '><span>' + icon + '</span><small>' + slEsc(label) + '</small></button>';
  const quick = [];
  if (slOn(kid, 'sleep')) quick.push(asleep ? q('stop', '☀️', slT('act.wake')) : q('start', '😴', slT('act.sleep')));
  if (slFeedOn(kid, 'breast')) quick.push(q('new-feed', SL_ICON.breast, slT('feed.breast'), ' data-kind="breast"'));
  if (slFeedOn(kid, 'bottle')) quick.push(q('new-feed', SL_ICON.bottle, slT('feed.bottle'), ' data-kind="bottle"'));
  if (slFeedOn(kid, 'solid')) quick.push(q('new-feed', '🥣', slT('feed.solid'), ' data-kind="solid"'));
  if (slOn(kid, 'diaper')) quick.push(q('new-entry', '🧷', slT('diaper.title'), ' data-type="diaper"'));
  if (slFeedOn(kid, 'pump')) quick.push(q('new-entry', SL_ICON.pump, slT('pump.title'), ' data-type="pump"'));
  if (slOn(kid, 'tummy')) quick.push(q('new-entry', '🧸', slT('tummy.short'), ' data-type="tummy"'));
  if (slOn(kid, 'temp')) quick.push(q('new-entry', '🌡️', slT('temp.short'), ' data-type="temp"'));
  if (slOn(kid, 'growth')) quick.push(q('new-entry', '📏', slT('growth.short'), ' data-type="growth"'));
  if (slOn(kid, 'note')) quick.push(q('new-entry', '📝', slT('note.title'), ' data-type="note"'));
  SL_X.quick.forEach(f => { f(kid).forEach(b => quick.push(b)); });   // 1.2.0: doses, bath, activity, milestone
  if (quick.length) html += '<div class="sl-quickgrid">' + quick.join('') + '</div>';
  // status cards
  const sleepLine = asleep ? slT(P.state === 'night' ? 'state.night' : 'state.nap') + ' ' + slClock((now - P.since) / SL_MIN)
    : P.next ? slT(P.next.kind === 'bed' ? 'next.bed' : 'next.nap') + ' ' + slT('plan.about', { time: slTime(P.next.at) }) : slT('state.awake');
  const sleepSub = asleep ? (P.expectWake ? slT('state.wakeAround', { time: slTime(P.expectWake) }) : '') : P.awakeMin != null ? slT('state.awake') + ' ' + slDur(P.awakeMin) : '';
  const feedLine = F.next ? slT('feed.nextAbout', { time: slTime(F.next.at) }) : slT('feed.none');
  const feedSub = F.last ? slT('feed.lastAgo', { d: slDur((now - F.last.start) / SL_MIN) }) + (F.side ? ' · ' + slT('feed.startSide', { side: slT('side.' + F.side) }) : '') : '';
  const dia = slEntriesOf(kid.id, 'diaper').filter(e => slDayKey(slDate(e.start)) === slDayKey(now));
  const lastDia = slSorted(slEntriesOf(kid.id, 'diaper'), true)[0];
  // line: text, or { html } for a line with icons
  const card = (tab, icon, title, line, sub, cls) => '<button type="button" class="sl-card sl-status' + (cls || '') + '" data-sl="tab" data-tab="' + tab + '"><span class="sl-status-ico">' + icon + '</span><span class="sl-grow"><small>' + slEsc(title) + '</small><b>' + (line && line.html ? line.html : slEsc(line)) + '</b>' + (sub ? '<span>' + slEsc(sub) + '</span>' : '') + '</span><span class="sl-chev">›</span></button>';
  const feedCard = SL_FEED_KINDS.some(k => k !== 'pump' && slFeedOn(kid, k));
  if (slOn(kid, 'sleep')) html += card('sleep', asleep ? '🌙' : '😴', slT('tab.sleep'), sleepLine, sleepSub, P.state === 'over' ? ' over' : '');
  if (feedCard) html += card('feed', SL_ICON.bottle, slT('tab.feed'), feedLine, feedSub, F.over ? ' over' : '');
  if (typeof slMedHomeHtml === 'function') html += slMedHomeHtml(kid, now);   // the next doctor's appointment (1.1.0)
  if (slOn(kid, 'diaper')) html += card('diaper', '🧷', slT('tab.diaper'), { html: slEsc(slT('diaper.todayLabel')) + ' ' + SL_DIAPER_ICON.wet + ' ' + dia.filter(e => e.data.wet).length + ' · ' + SL_DIAPER_ICON.solid + ' ' + dia.filter(e => e.data.solid).length }, lastDia ? slT('diaper.lastAgo', { d: slDur((now - slDate(lastDia.start)) / SL_MIN) }) : '');
  // today's timeline (all topics)
  const today = slDayKey(now);
  // doctors and doctor's appointments (js/sleep-med.js) are not part of the day log
  const shown = (e) => e.type === 'doctor' || e.type === 'appt' ? false : e.type === 'feed' ? slFeedOn(kid, (e.data || {}).kind || 'breast') : e.type === 'pump' ? slFeedOn(kid, 'pump') : e.type === 'medicine' ? slOn(kid, 'med') : slOn(kid, e.type);
  const items = slEntriesOf(kid.id).filter(e => slDayKey(slDate(e.start)) === today && shown(e)).map(e => ({ t: slDate(e.start), html: slEntryRow(e, now) }));
  (slOn(kid, 'sleep') ? slLogsOf(kid.id) : []).forEach(l => {
    const s = slDate(l.start), e = slDate(l.end);
    [[s, l.kind === 'night' ? '🌙' : '😴', slT(l.kind === 'night' ? 'kind.night' : 'kind.nap') + (e ? ' · ' + slDur((e - s) / SL_MIN) : ' · ' + slT('log.running'))], e ? [e, '☀️', slT('plan.wake')] : null].forEach(x => {
      if (x && slDayKey(x[0]) === today) items.push({ t: x[0], html: '<div class="sl-row tap" data-sl="edit-log" data-id="' + slEsc(l.id) + '"><span class="sl-row-ico">' + x[1] + '</span><span class="sl-grow">' + slEsc(x[2]) + '</span><span class="sl-row-t">' + slEsc(slTime(x[0])) + '</span></div>' });
    });
  });
  items.sort((a, b) => b.t - a.t);
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('home.today')) + '</div>' + (items.length ? items.map(i => i.html).join('') : '<p class="sl-hint">' + slEsc(slT('home.nothing')) + '</p>') + '</div>';
  return html;
}

/* ---------- Feeding ---------- */
function slPageFeed(kid, now) {
  const anyFeed = ['breast', 'bottle', 'solid'].some(k => slFeedOn(kid, k)), pumpOn = slFeedOn(kid, 'pump');
  if (!pumpOn) slFeedTab = 'feed';
  else if (!anyFeed) slFeedTab = 'pump';
  let html = (anyFeed && pumpOn ? '<div class="sl-actions">' + slSeg('feed-tab', slFeedTab, [['feed', slT('tab.feed')], ['pump', slT('pump.title')]]) + '</div>' : '') + slTimersHtml(kid, now);
  if (slFeedTab === 'pump') {
    const list = slEntriesOf(kid.id, 'pump');
    const today = list.filter(e => slDayKey(slDate(e.start)) === slDayKey(now));
    html += '<div class="sl-actions"><button type="button" class="sl-btn primary" data-sl="pump-start">▶ ' + slEsc(slT('pump.start')) + '</button><button type="button" class="sl-btn" data-sl="new-entry" data-type="pump">＋ ' + slEsc(slT('act.add')) + '</button></div>'
      + '<div class="sl-stats"><div class="sl-stat"><small>' + slEsc(slT('pump.today')) + '</small><b>' + slFmt(today.reduce((s, e) => s + (Number(e.data.ml) || 0), 0), 0) + ' ml</b></div>'
      + '<div class="sl-stat"><small>' + slEsc(slT('pump.count')) + '</small><b>' + today.length + '</b></div><div class="sl-stat"><small>' + slEsc(slT('pump.avg7')) + '</small><b>' + slFmt(list.filter(e => now - slDate(e.start) < 7 * 86400000).reduce((s, e) => s + (Number(e.data.ml) || 0), 0) / 7, 0) + ' ml</b></div></div>'
      + '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('pump.week')) + '</div>' + slBars7(now, [{ cls: 'sl-b-day', val: k => list.filter(e => slDayKey(slDate(e.start)) === k).reduce((s, e) => s + (Number(e.data.ml) || 0), 0) }], '') + '</div>'
      + slListHtml(list, now, l => slFmt(l.reduce((s, e) => s + (Number(e.data.ml) || 0), 0), 0) + ' ml');
    return html;
  }
  const F = slFeedModel(kid, now);
  const run = slRunning(kid.id, 'feed');
  if (F.next && !run) {
    const open = now >= F.next.from;
    html += '<div class="sl-card sl-next' + (F.over ? ' over' : open ? ' open' : '') + '"><div class="sl-card-h">' + slEsc(slT('feed.next')) + '</div>'
      + '<div class="sl-next-row"><b class="sl-window">' + slEsc(slTime(F.next.at)) + '</b><span class="sl-chip">'
      + slEsc(F.over ? slT('next.over') : open ? slT('next.now') : slT('next.in', { d: slDur((F.next.from - now) / SL_MIN) })) + '</span></div>'
      + '<div class="sl-bar"><span style="width:' + Math.max(0, Math.min(100, (now - F.last.start) / (F.next.interval * SL_MIN) * 100)).toFixed(1) + '%"></span></div>'
      + '<p class="sl-hint">' + slEsc(slT('next.window', { from: slTime(F.next.from), to: slTime(F.next.to) }) + ' · ' + slT('feed.lastAgo', { d: slDur((now - F.last.start) / SL_MIN) }) + ' · ' + slT('feed.every', { d: slDur(F.next.interval) })) + '</p></div>';
  }
  if (F.n < 6) html += slHint('🌱', 'hint.feedLearning', null, false);
  if (!run && slFeedOn(kid, 'breast')) {
    html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('feed.breastStart')) + (F.side ? ' · ' + slEsc(slT('feed.startSide', { side: slT('side.' + F.side) })) : '') + '</div><div class="sl-sides">'
      + ['left', 'right'].map(s => '<button type="button" class="sl-side' + (F.side === s ? ' on' : '') + '" data-sl="breast-start" data-side="' + s + '">' + slEsc(slT('side.' + s)) + '</button>').join('') + '</div>'
      + '</div>';
  }
  // bottle, solids, add a feed later (only the kinds that are switched on)
  if (!run) {
    const btns = (slFeedOn(kid, 'bottle') ? '<button type="button" class="sl-btn" data-sl="new-feed" data-kind="bottle">' + SL_ICON.bottle + ' ' + slEsc(slT('feed.bottle')) + '</button>' : '')
      + (slFeedOn(kid, 'solid') ? '<button type="button" class="sl-btn" data-sl="new-feed" data-kind="solid">🥣 ' + slEsc(slT('feed.solid')) + '</button>' : '')
      + (slFeedOn(kid, 'breast') ? '<button type="button" class="sl-btn" data-sl="new-feed" data-kind="breast">＋ ' + slEsc(slT('act.add')) + '</button>' : '');
    if (btns) html += '<div class="sl-actions">' + btns + '</div>';
  }
  const all = slEntriesOf(kid.id, 'feed');
  const today = all.filter(e => slDayKey(slDate(e.start)) === slDayKey(now));
  const ses = F.sessions.filter(s => slDayKey(s.start) === slDayKey(now));
  const breastMin = today.filter(e => e.data.kind === 'breast' && e.end).reduce((s, e) => s + (slDate(e.end) - slDate(e.start)) / SL_MIN, 0);
  html += '<div class="sl-stats"><div class="sl-stat"><small>' + slEsc(slT('feed.countToday')) + '</small><b>' + ses.length + '</b></div>'
    + '<div class="sl-stat"><small>' + slEsc(slT('feed.mlToday')) + '</small><b>' + slFmt(today.reduce((s, e) => s + (e.data.kind === 'bottle' ? Number(e.data.ml) || 0 : 0), 0), 0) + ' ml</b></div>'
    + '<div class="sl-stat"><small>' + slEsc(slT('feed.breastToday')) + '</small><b>' + slEsc(slDur(breastMin)) + '</b></div></div>';
  const count = k => F.sessions.filter(s => slDayKey(s.start) === k).length;
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('feed.week')) + '</div>' + slBars7(now, [{ cls: 'sl-b-day', val: count }], '') + '</div>';
  html += slListHtml(all, now, l => slT('feed.nFeeds', { n: l.length }));
  return html;
}

/* ---------- Diapers ---------- */
function slPageDiaper(kid, now) {
  const all = slEntriesOf(kid.id, 'diaper');
  const today = all.filter(e => slDayKey(slDate(e.start)) === slDayKey(now));
  const last = slSorted(all, true)[0];
  let html = slCareHints(kid, now)
    + '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('diaper.quick')) + '</div><div class="sl-sides three">'
    + ['wet', 'solid', 'both'].map(v => '<button type="button" class="sl-side" data-sl="diaper-quick" data-v="' + v + '"><span>' + SL_DIAPER_ICON[v] + '</span>' + slEsc(slT('diaper.' + v)) + '</button>').join('') + '</div>'
    + '<div class="sl-actions" style="margin-top:10px"><button type="button" class="sl-btn" data-sl="new-entry" data-type="diaper">＋ ' + slEsc(slT('diaper.details')) + '</button></div></div>'
    + '<div class="sl-stats"><div class="sl-stat"><small>' + slEsc(slT('diaper.wetToday')) + '</small><b>' + today.filter(e => e.data.wet).length + '</b></div>'
    + '<div class="sl-stat"><small>' + slEsc(slT('diaper.solidToday')) + '</small><b>' + today.filter(e => e.data.solid).length + '</b></div>'
    + '<div class="sl-stat"><small>' + slEsc(slT('diaper.last')) + '</small><b>' + slEsc(last ? slDur((now - slDate(last.start)) / SL_MIN) : '–') + '</b></div></div>';
  const of = (k, f) => all.filter(e => slDayKey(slDate(e.start)) === k && f(e.data || {})).length;
  html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('diaper.week')) + '</div>' + slBars7(now, [{ cls: 'sl-b-wet', val: k => of(k, d => d.wet && !d.solid) }, { cls: 'sl-b-solid', val: k => of(k, d => d.solid) }], '')
    + slLegend([['sl-b-wet', slT('diaper.wet')], ['sl-b-solid', slT('diaper.withSolid')]]) + '</div>';
  html += slListHtml(all, now, l => ({ html: SL_DIAPER_ICON.wet + ' ' + l.filter(e => e.data.wet).length + ' ' + SL_DIAPER_ICON.solid + ' ' + l.filter(e => e.data.solid).length }));
  return html;
}

/* ---------- Growth ---------- */
function slPageGrowth(kid, now) {
  const all = slSorted(slEntriesOf(kid.id, 'growth'), true);
  let html = '<div class="sl-actions">' + slSeg('growth-tab', slGrowthTab, [['weight', slT('growth.weight')], ['length', slT('growth.length')], ['head', slT('growth.head')]])
    + '<button type="button" class="sl-btn primary" data-sl="new-entry" data-type="growth">＋ ' + slEsc(slT('growth.add')) + '</button></div>';
  if (kid.sex !== 'f' && kid.sex !== 'm') html += slHint('ℹ️', 'growth.needSex', null, false);
  if (!kid.birth) html += slHint('ℹ️', 'growth.needBirth', null, false);
  const key = SL_GROWTH_KEY[slGrowthTab];
  const list = all.filter(e => Number((e.data || {})[key]) > 0);
  const latest = list[0];
  if (latest) {
    const p = slPercentile(kid, slGrowthTab, Number(latest.data[key]), slDate(latest.start));
    html += '<div class="sl-card sl-gnow"><div class="sl-card-h">' + slEsc(slT('growth.latest')) + ' · ' + slEsc(slDayLabel(slDayKey(slDate(latest.start)))) + '</div><div class="sl-next-row"><b class="sl-window">'
      + slEsc(slFmt(latest.data[key], key === 'kg' ? 3 : 1) + (key === 'kg' ? ' kg' : ' cm')) + '</b>' + (p != null ? '<span class="sl-chip">' + slEsc(slT('growth.pct', { p: slPctText(p) })) + '</span>' : '') + '</div>'
      + (p != null ? '<p class="sl-hint">' + slEsc(slT('growth.pctExplain', { p: slPctText(p) })) + '</p>' : '') + '</div>';
  }
  const chart = kid.birth ? slGrowthChart(kid, list, slGrowthTab, now) : '';
  if (chart) html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('growth.curve')) + '</div>' + chart + '</div>';
  if ((slMonths(kid, now) || 0) > 24) html += slHint('ℹ️', 'growth.over24', null, false);
  // all measurements
  if (!all.length) html += '<div class="sl-card sl-empty"><span class="sl-ico">📏</span>' + slEsc(slT('growth.empty')) + '</div>';
  else html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('growth.all')) + '</div>' + all.map(e => {
    const d = e.data || {}, t = slDate(e.start);
    const bits = [];
    [['weight', 'kg', 3, ' kg'], ['length', 'cm', 1, ' cm'], ['head', 'head', 1, ' cm']].forEach(x => {
      if (!(Number(d[x[1]]) > 0)) return;
      const p = slPercentile(kid, x[0], Number(d[x[1]]), t);
      bits.push((x[0] === 'head' ? slT('growth.headShort') + ' ' : '') + slFmt(d[x[1]], x[2]) + x[3] + (p != null ? ' (P' + slPctText(p) + ')' : ''));
    });
    if (d.kg > 0 && d.cm > 0) bits.push('BMI ' + slFmt(d.kg / Math.pow(d.cm / 100, 2), 1));
    return '<div class="sl-row tap" data-sl="edit-entry" data-id="' + slEsc(e.id) + '"><span class="sl-row-ico">📏</span><span class="sl-grow">' + slEsc(bits.join(' · ')) + (e.note ? '<span class="sl-sub">' + slEsc(e.note) + '</span>' : '') + '</span><span class="sl-row-t">' + slEsc(slDayLabel(slDayKey(t))) + '</span></div>';
  }).join('') + '<p class="sl-hint" style="margin-top:8px">' + slEsc(slT('growth.who')) + '</p></div>';
  return html;
}

/* ---------- Tummy time, temperature, notes (one tab each) ---------- */
function slPageTummy(kid, now) {
  let html = '';
  {
    const list = slEntriesOf(kid.id, 'tummy');
    const today = list.filter(e => slDayKey(slDate(e.start)) === slDayKey(now));
    const min = (l) => l.reduce((s, e) => s + ((slDate(e.end) || now) - slDate(e.start)) / SL_MIN, 0);
    html += slTimersHtml(kid, now) + '<div class="sl-actions">' + (slRunning(kid.id, 'tummy') ? '' : '<button type="button" class="sl-btn primary" data-sl="tummy-start">▶ ' + slEsc(slT('tummy.start')) + '</button>')
      + '<button type="button" class="sl-btn" data-sl="new-entry" data-type="tummy">＋ ' + slEsc(slT('act.add')) + '</button></div>'
      + '<div class="sl-stats"><div class="sl-stat"><small>' + slEsc(slT('tummy.today')) + '</small><b>' + slEsc(slDur(min(today))) + '</b></div><div class="sl-stat"><small>' + slEsc(slT('tummy.count')) + '</small><b>' + today.length + '</b></div>'
      + '<div class="sl-stat"><small>' + slEsc(slT('tummy.avg7')) + '</small><b>' + slEsc(slDur(min(list.filter(e => now - slDate(e.start) < 7 * 86400000)) / 7)) + '</b></div></div>';
    const ms = slSorted(list.filter(e => e.data.milestone), true);
    if (ms.length) html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('tummy.milestones')) + '</div>' + ms.map(e => '<div class="sl-row"><span class="sl-row-ico">⭐</span><span class="sl-grow">' + slEsc(e.data.milestone) + '</span><span class="sl-row-t">' + slEsc(slDayLabel(slDayKey(slDate(e.start)))) + '</span></div>').join('') + '</div>';
    html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('tummy.week')) + '</div>' + slBars7(now, [{ cls: 'sl-b-day', val: k => min(list.filter(e => slDayKey(slDate(e.start)) === k)) }], '′') + '</div>';
    html += slListHtml(list, now, l => slDur(min(l)));
  }
  return html;
}
function slPageTemp(kid, now) {
  let html = '';
  {
    const list = slEntriesOf(kid.id, 'temp');
    html += slCareHints(kid, now) + '<div class="sl-actions"><button type="button" class="sl-btn primary" data-sl="new-entry" data-type="temp">＋ ' + slEsc(slT('temp.add')) + '</button></div>';
    const recent = slSorted(list.filter(e => now - slDate(e.start) < 7 * 86400000));
    if (recent.length > 1) {
      const W = 320, H = 120, t0 = now.getTime() - 7 * 86400000, vals = recent.map(e => Number(e.data.c));
      const lo = Math.min(36, ...vals) - 0.3, hi = Math.max(38.5, ...vals) + 0.3;
      const X = (t) => 10 + (t - t0) / (7 * 86400000) * (W - 20), Y = (v) => 6 + (1 - (v - lo) / (hi - lo)) * (H - 24);
      let svg = '<line class="sl-fever" x1="10" x2="' + (W - 10) + '" y1="' + Y(38).toFixed(1) + '" y2="' + Y(38).toFixed(1) + '"/><text class="sl-axis" x="' + (W - 10) + '" y="' + (Y(38) - 3).toFixed(1) + '" text-anchor="end">38 °C</text>';
      svg += '<path class="sl-gline" d="' + recent.map((e, i) => (i ? 'L' : 'M') + X(slDate(e.start).getTime()).toFixed(1) + ' ' + Y(Number(e.data.c)).toFixed(1)).join(' ') + '"/>';
      recent.forEach(e => { svg += '<circle class="sl-gdot' + (e.data.c >= 38 ? ' hot' : '') + '" cx="' + X(slDate(e.start).getTime()).toFixed(1) + '" cy="' + Y(Number(e.data.c)).toFixed(1) + '" r="4"/>'; });
      html += '<div class="sl-card"><div class="sl-card-h">' + slEsc(slT('temp.week')) + '</div><svg class="sl-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' + svg + '</svg></div>';
    }
    html += slListHtml(list, now, null);
  }
  return html;
}
function slPageNote(kid, now) {
  let html = '';
  {
    const list = slEntriesOf(kid.id, 'note');
    html += '<div class="sl-actions"><button type="button" class="sl-btn primary" data-sl="new-entry" data-type="note">＋ ' + slEsc(slT('note.add')) + '</button></div>';
    if (!list.length) html += '<div class="sl-card sl-empty"><span class="sl-ico">📝</span>' + slEsc(slT('log.empty')) + '</div>';
    html += slSorted(list, true).slice(0, 60).map(e => '<button type="button" class="sl-card sl-note" data-sl="edit-entry" data-id="' + slEsc(e.id) + '">'
      + (e.photo ? '<img src="' + slEsc(e.photo) + '" alt="">' : '') + '<span class="sl-note-t">' + slEsc(e.note || '') + '</span><small>' + slEsc(slDayLabel(slDayKey(slDate(e.start)))) + ' · ' + slEsc(slTime(slDate(e.start))) + '</small></button>').join('');
  }
  return html;
}

/* =========================================================================================================
   Popups
   ========================================================================================================= */
// Name of the person who logged an entry (profile id -> member of pinn.); '' when unknown
function slByName(profileId) {
  if (!profileId) return '';
  try {
    const p = typeof familyProfiles !== 'undefined' && Array.isArray(familyProfiles) ? familyProfiles.find(x => x && x.id === profileId) : null;
    if (!p) return '';
    const mid = p.member || p.mitglied;   // "mitglied" = alias of the app before 2.0
    const mem = mid ? slMembers().find(x => x.id === mid) : null;
    return (mem && slMemberName(mem)) || p.username || '';
  } catch (e) { return ''; }
}
function slResizePhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 900, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let q = 0.72, out = c.toDataURL('image/jpeg', q);
      while (out.length > 260000 && q > 0.35) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}
function slField(id, label, html) { return '<div class="sl-field"><label for="' + id + '">' + slEsc(label) + '</label>' + html + '</div>'; }
function slInput(id, value, attrs) { return '<input class="sl-input" id="' + id + '" value="' + slEsc(value == null ? '' : value) + '"' + (attrs || '') + '>'; }

// One popup for every entry type. opts.kind (feed), opts.side, opts.run (start a timer now)
function slOpenEntry(type, id, opts) {
  const kid = slKid();
  if (!kid) return;
  opts = opts || {};
  for (const f of SL_X.open) { if (f(type, id, opts) === true) return; }   // 1.2.0: popups of the areas in js/sleep-more.js
  const e = id ? slEntries.find(x => x.id === id) : null;
  if (e) type = e.type;
  const d = Object.assign({}, e ? e.data : {});
  const now = new Date();
  const timed = type === 'feed' || type === 'pump' || type === 'tummy';
  let kind = e ? d.kind || 'breast' : opts.kind || 'breast';
  if (type === 'feed' && !e && kind === 'breast' && !d.side) { const F = slFeedModel(kid, now); d.side = F.side || 'left'; }
  if (type === 'pump' && !d.side) d.side = 'both';
  let photo = e ? e.photo || '' : '';
  const start = e ? slDate(e.start) : opts.run || !timed || kind !== 'breast' && type === 'feed' ? now : new Date(now.getTime() - 15 * SL_MIN);
  const end = e ? slDate(e.end) : now;
  const titleKey = (e ? 'entry.edit.' : 'entry.new.') + (type === 'feed' ? 'feed' : type);
  let body = '';
  if (type === 'feed') {
    body += '<div class="sl-seg-sw wide" id="slEKind">' + ['breast', 'bottle', 'solid'].map(k => '<button type="button" data-v="' + k + '" class="' + (kind === k ? 'on' : '') + '">' + slEsc(slT('feed.' + k)) + '</button>').join('') + '</div>';
    body += '<div data-only="breast">' + slField('slESide', slT('feed.side'), '<div class="sl-seg-sw wide" id="slESide">' + ['left', 'right', 'both'].map(s => '<button type="button" data-v="' + s + '" class="' + (d.side === s ? 'on' : '') + '">' + slEsc(slT('side.' + s)) + '</button>').join('') + '</div>') + '</div>';
    body += '<div data-only="bottle"><div class="sl-two">' + slField('slEMilk', slT('feed.milk'), '<select class="sl-input" id="slEMilk">' + ['breast', 'formula', 'fortified'].map(m => '<option value="' + m + '"' + ((d.milk || 'breast') === m ? ' selected' : '') + '>' + slEsc(slT('milk.' + m)) + '</option>').join('') + '</select>')
      + slField('slEMl', slT('feed.ml'), slInput('slEMl', slNumField(d.ml), ' inputmode="decimal" autocomplete="off" placeholder="120"')) + '</div></div>';
    body += '<div data-only="solid"><div class="sl-two">' + slField('slEFood', slT('feed.food'), slInput('slEFood', d.food || '', ' maxlength="80" placeholder="' + slEsc(slT('feed.foodPh')) + '"'))
      + slField('slEAmount', slT('feed.amount'), slInput('slEAmount', d.amount || '', ' maxlength="40" placeholder="' + slEsc(slT('feed.amountPh')) + '"')) + '</div></div>';
  } else if (type === 'pump') {
    body += '<div class="sl-two">' + slField('slEMl', slT('feed.ml'), slInput('slEMl', slNumField(d.ml), ' inputmode="decimal" autocomplete="off"'))
      + slField('slESide', slT('feed.side'), '<select class="sl-input" id="slESideSel">' + ['both', 'left', 'right'].map(s => '<option value="' + s + '"' + (d.side === s ? ' selected' : '') + '>' + slEsc(slT('side.' + s)) + '</option>').join('') + '</select>') + '</div>';
  } else if (type === 'diaper') {
    body += '<div class="sl-sides" id="slEDia">' + [['wet', SL_DIAPER_ICON.wet], ['solid', SL_DIAPER_ICON.solid]].map(x => '<button type="button" class="sl-side' + (d[x[0]] ? ' on' : '') + '" data-v="' + x[0] + '"><span>' + x[1] + '</span>' + slEsc(slT('diaper.' + x[0])) + '</button>').join('') + '</div>'
      + slField('slEColor', slT('diaper.color'), '<div class="sl-swatches" id="slEColor">' + SL_DIAPER_COLORS.map(c => '<button type="button" class="sl-swatch' + (d.color === c ? ' on' : '') + '" data-v="' + c + '" style="background:' + SL_DIAPER_HEX[c] + '" aria-label="' + slEsc(slT('color.' + c)) + '" title="' + slEsc(slT('color.' + c)) + '"></button>').join('') + '</div>')
      + slField('slEAmountSel', slT('diaper.amount'), '<div class="sl-seg-sw wide" id="slEAmountSel">' + ['s', 'm', 'l'].map(a => '<button type="button" data-v="' + a + '" class="' + (d.amount === a ? 'on' : '') + '">' + slEsc(slT('amount.' + a)) + '</button>').join('') + '</div>');
  } else if (type === 'growth') {
    body += '<div class="sl-two">' + slField('slEKg', slT('growth.weightKg'), slInput('slEKg', slNumField(d.kg), ' inputmode="decimal" autocomplete="off" placeholder="4,25"'))
      + slField('slECm', slT('growth.lengthCm'), slInput('slECm', slNumField(d.cm), ' inputmode="decimal" autocomplete="off" placeholder="55"')) + '</div>'
      + slField('slEHead', slT('growth.headCm'), slInput('slEHead', slNumField(d.head), ' inputmode="decimal" autocomplete="off" placeholder="38"'));
  } else if (type === 'tummy') {
    body += slField('slEMile', slT('tummy.milestone'), slInput('slEMile', d.milestone || '', ' maxlength="120" placeholder="' + slEsc(slT('tummy.milestonePh')) + '"'));
  } else if (type === 'temp') {
    body += slField('slEC', slT('temp.value'), slInput('slEC', slNumField(d.c), ' inputmode="decimal" autocomplete="off" placeholder="37,2"'));
  } else if (type === 'note') {
    body += slField('slENote', slT('note.text'), '<textarea class="sl-input sl-textarea" id="slENote" maxlength="2000">' + slEsc(e ? e.note : '') + '</textarea>')
      + '<div class="sl-photo" id="slEPhoto"></div><div class="sl-actions"><button type="button" class="sl-btn small" id="slEPick">📷 ' + slEsc(slT('note.photo')) + '</button><button type="button" class="sl-btn small" id="slEDelPh">' + slEsc(slT('note.photoRemove')) + '</button><input type="file" accept="image/*" id="slEFile" class="sl-hide"></div>';
  }
  // times
  const dateOnly = type === 'growth';
  body += '<div class="sl-two">' + slField('slEStart', slT(timed ? 'entry.start' : dateOnly ? 'entry.date' : 'entry.time'), '<input class="sl-input" type="' + (dateOnly ? 'date' : 'datetime-local') + '" id="slEStart" value="' + slEsc(dateOnly ? slDayKey(start) : slLocalInput(start)) + '">')
    + (timed ? slField('slEEnd', slT('entry.end'), '<input class="sl-input" type="datetime-local" id="slEEnd" value="' + (end ? slEsc(slLocalInput(end)) : '') + '">') : '') + '</div>';
  if (timed) body += '<label class="sl-check" data-hide-solid><input type="checkbox" id="slERun"' + ((e && !e.end) || (!e && opts.run) ? ' checked' : '') + '><span>' + slEsc(slT('entry.running')) + '</span></label>';
  if (type !== 'note') body += slField('slENote2', slT('log.note'), slInput('slENote2', e ? e.note : '', ' maxlength="500"'));
  const who = e ? slByName(e.by) : '';
  const m = slModal('slEntryModal', '<h3>' + slEsc(slT(titleKey)) + '</h3>' + body + (who ? '<p class="sl-hint">' + slEsc(slT('entry.by', { name: who })) + '</p>' : '') + '<p class="sl-error" id="slEErr"></p>'
    + '<div class="sl-foot">' + (e ? '<button type="button" class="sl-btn danger" id="slEDel">' + slEsc(slT('btn.delete')) + '</button>' : '') + '<span class="sl-fill"></span>'
    + '<button type="button" class="sl-btn" data-sl-close>' + slEsc(slT('btn.cancel')) + '</button><button type="button" class="sl-btn primary" id="slESave">' + slEsc(slT('btn.save')) + '</button></div>');
  const $ = (s) => m.querySelector(s);
  const pick = (sel, cb) => m.querySelectorAll(sel + ' [data-v]').forEach(b => { b.onclick = () => { m.querySelectorAll(sel + ' [data-v]').forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset.v); }; });
  const showKind = () => {
    m.querySelectorAll('[data-only]').forEach(x => x.classList.toggle('sl-hide', x.dataset.only !== kind));
    const solidOrBottle = type === 'feed' && kind !== 'breast';
    const endF = $('#slEEnd'), runL = m.querySelector('[data-hide-solid]');
    if (endF) endF.closest('.sl-field').classList.toggle('sl-hide', solidOrBottle);
    if (runL) runL.classList.toggle('sl-hide', solidOrBottle);
    const lab = m.querySelector('label[for="slEStart"]');
    if (lab && type === 'feed') lab.textContent = slT(solidOrBottle ? 'entry.time' : 'entry.start');
  };
  if (type === 'feed') { pick('#slEKind', v => { kind = v; showKind(); }); pick('#slESide', v => { d.side = v; }); showKind(); }
  if (type === 'diaper') {
    m.querySelectorAll('#slEDia [data-v]').forEach(b => { b.onclick = () => { d[b.dataset.v] = !d[b.dataset.v]; b.classList.toggle('on', !!d[b.dataset.v]); }; });
    m.querySelectorAll('#slEColor [data-v]').forEach(b => { b.onclick = () => { d.color = d.color === b.dataset.v ? '' : b.dataset.v; m.querySelectorAll('#slEColor [data-v]').forEach(x => x.classList.toggle('on', x.dataset.v === d.color)); }; });
    pick('#slEAmountSel', v => { d.amount = v; });
  }
  const runBox = $('#slERun'), endEl = $('#slEEnd');
  if (runBox && endEl) { const sync = () => { endEl.disabled = runBox.checked; }; runBox.onchange = sync; sync(); }
  if (type === 'note') {
    const show = () => { $('#slEPhoto').innerHTML = photo ? '<img src="' + slEsc(photo) + '" alt="">' : ''; $('#slEDelPh').classList.toggle('sl-hide', !photo); };
    show();
    $('#slEPick').onclick = () => { const f = $('#slEFile'); f.value = ''; f.click(); };
    $('#slEDelPh').onclick = () => { photo = ''; show(); };
    $('#slEFile').onchange = (ev) => { const f = ev.target.files && ev.target.files[0]; if (!f) return; slResizePhoto(f).then(p => { photo = p; show(); }).catch(() => { $('#slEErr').textContent = slT('err.photo'); }); };
    if (e && e._ph && !e.photo && slOnline() && typeof pb !== 'undefined') pb.collection(SL_ENTRIES).getOne(e.id, { requestKey: null }).then(r => { if (r.photo && !photo) { photo = r.photo; show(); } }).catch(() => { /* offline */ });
  }
  $('#slESave').onclick = () => {
    const err = $('#slEErr');
    const sv = $('#slEStart').value;
    const s = dateOnly ? (sv === slDayKey(new Date()) ? new Date() : slDate(sv ? sv + 'T12:00:00' : '')) : slDate(sv);   // a measurement of today counts from now
    if (!s) { err.textContent = slT('err.start'); return; }
    if (s > new Date(Date.now() + 5 * SL_MIN)) { err.textContent = slT('err.future'); return; }
    const pointOnly = !timed || (type === 'feed' && kind !== 'breast');
    const running = !pointOnly && runBox && runBox.checked;
    let en = pointOnly ? s : running ? null : slDate(endEl.value);
    if (!pointOnly && !running && !en) { err.textContent = slT('err.end'); return; }
    if (en && en < s) { err.textContent = slT('err.order'); return; }
    if (en && en - s > 6 * 3600000 && !pointOnly) { err.textContent = slT('err.long6'); return; }
    if (running && slEntriesOf(kid.id, type).some(x => !x.end && (!e || x.id !== e.id))) { err.textContent = slT('err.timerRunning'); return; }
    const data = {};
    if (type === 'feed') {
      data.kind = kind;
      if (kind === 'breast') data.side = d.side || 'left';
      if (kind === 'bottle') { data.milk = $('#slEMilk').value; const ml = slNum($('#slEMl').value); if (isNaN(ml) || ml <= 0 || ml > 500) { err.textContent = slT('err.ml'); return; } data.ml = Math.round(ml); }
      if (kind === 'solid') { data.food = $('#slEFood').value.trim().slice(0, 80); data.amount = $('#slEAmount').value.trim().slice(0, 40); }
    } else if (type === 'pump') {
      const ml = slNum($('#slEMl').value); data.ml = isNaN(ml) || ml < 0 ? 0 : Math.round(ml); data.side = $('#slESideSel').value;
    } else if (type === 'diaper') {
      if (!d.wet && !d.solid) { err.textContent = slT('err.diaper'); return; }
      Object.assign(data, { wet: !!d.wet, solid: !!d.solid, color: d.solid ? d.color || '' : '', amount: d.amount || '' });
    } else if (type === 'growth') {
      const kg = slNum($('#slEKg').value), cm = slNum($('#slECm').value), head = slNum($('#slEHead').value);
      if (isNaN(kg) && isNaN(cm) && isNaN(head)) { err.textContent = slT('err.growth'); return; }
      if ((!isNaN(kg) && (kg < 0.3 || kg > 60)) || (!isNaN(cm) && (cm < 25 || cm > 150)) || (!isNaN(head) && (head < 20 || head > 65))) { err.textContent = slT('err.growthRange'); return; }
      if (!isNaN(kg)) data.kg = Math.round(kg * 1000) / 1000;
      if (!isNaN(cm)) data.cm = Math.round(cm * 10) / 10;
      if (!isNaN(head)) data.head = Math.round(head * 10) / 10;
    } else if (type === 'tummy') {
      data.milestone = $('#slEMile').value.trim().slice(0, 120);
    } else if (type === 'temp') {
      const c = slNum($('#slEC').value);
      if (isNaN(c) || c < 33 || c > 43) { err.textContent = slT('err.temp'); return; }
      data.c = Math.round(c * 10) / 10;
    }
    const note = type === 'note' ? $('#slENote').value.trim().slice(0, 2000) : $('#slENote2').value.trim().slice(0, 500);
    if (type === 'note' && !note && !photo) { err.textContent = slT('err.note'); return; }
    const rec = { start: slIso(s), end: running ? '' : slIso(en || s), data: data, note: note };
    if (type === 'note' && (photo !== (e ? e.photo || '' : '') || !e)) rec.photo = photo;
    if (e) slDo(SL_ENTRIES, 'update', e.id, rec);
    else slDo(SL_ENTRIES, 'create', slId(), Object.assign({ family: slFam(), child: kid.id, type: type, photo: '', by: slMe().id || '' }, rec));
    slCloseModal('slEntryModal');
    renderSleep();
  };
  const del = $('#slEDel');
  if (del) del.onclick = () => { if (!confirm(slT('log.confirmDelete'))) return; slDo(SL_ENTRIES, 'delete', e.id); slCloseModal('slEntryModal'); renderSleep(); };
}

/* =========================================================================================================
   Actions (called by the click handler of the core)
   ========================================================================================================= */
function slStopTimer(id) {
  const e = slEntries.find(x => x.id === id);
  if (!e || e.end) { renderSleep(); return; }
  const now = new Date();
  if (now - slDate(e.start) < 20000) slDo(SL_ENTRIES, 'delete', e.id);   // tapped by mistake
  else slDo(SL_ENTRIES, 'update', e.id, { end: slIso(now) });
  renderSleep();
}
function slStartTimer(type, data) {
  const kid = slKid();
  if (!kid) return;
  if (slRunning(kid.id, type)) { renderSleep(); return; }
  slAddEntry(type, new Date(), '', data);
  renderSleep();
}
const SL_ACTIONS = {
  'new-feed': (el) => slOpenEntry('feed', '', { kind: el.dataset.kind, run: el.dataset.kind === 'breast' }),
  'new-entry': (el) => slOpenEntry(el.dataset.type, '', { run: ['pump', 'tummy'].includes(el.dataset.type) }),
  'edit-entry': (el) => slOpenEntry('', el.dataset.id),
  'timer-stop': (el) => slStopTimer(el.dataset.id),
  'breast-start': (el) => slStartTimer('feed', { kind: 'breast', side: el.dataset.side }),
  'pump-start': () => slStartTimer('pump', { side: 'both', ml: 0 }),
  'tummy-start': () => slStartTimer('tummy', { milestone: '' }),
  'feed-switch': (el) => {   // change sides: end this side now, start the other one
    const e = slEntries.find(x => x.id === el.dataset.id);
    if (!e || e.end) return;
    const now = new Date();
    slDo(SL_ENTRIES, 'update', e.id, { end: slIso(now) });
    slAddEntry('feed', now, '', { kind: 'breast', side: e.data.side === 'left' ? 'right' : 'left' });
    renderSleep();
  },
  'diaper-quick': (el) => {
    const v = el.dataset.v;
    slAddEntry('diaper', new Date(), null, { wet: v !== 'solid', solid: v !== 'wet', color: '', amount: '' });
    renderSleep();
    slToast(slT('diaper.saved'));
  },
  'feed-tab': (el) => { slFeedTab = el.dataset.v; renderSleep(); },
  'growth-tab': (el) => { slGrowthTab = el.dataset.v; renderSleep(); },
};
function slToast(text) {
  let t = document.getElementById('slToast');
  if (!t) { t = document.createElement('div'); t.id = 'slToast'; t.className = 'sl-toast'; document.body.appendChild(t); }
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 1800);
}

Object.assign(SL_PAGES, { home: slPageHome, feed: slPageFeed, diaper: slPageDiaper, growth: slPageGrowth, tummy: slPageTummy, temp: slPageTemp, note: slPageNote });
Object.assign(SL_HANDLERS, SL_ACTIONS);
window.SL_FEED_NEXT = slFeedNext;
