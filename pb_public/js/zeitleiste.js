/* pinn. – Timeline layout (js/zeitleiste.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: computeEventLayout – lays out overlapping appointments of a day for the timeline views
   (day view and week grid in js/kalenderansicht.js, split view in js/kalenderbahnen.js).
   Since 1.190.0 overlapping appointments are STACKED instead of squeezed into narrow columns: the appointment that starts
   first (or the longer one at the same start) keeps the full width, every appointment that overlaps it lies on top of it,
   indented one step to the right. calStackTexts runs after drawing: when an appointment on top would cover the text of
   the one below (same start or only a few minutes later), its own text moves down one line and the strip above it stays
   free, so both titles can be read. */

const CAL_STACK_STEP = 14;   // indent per level in % of the column
const CAL_STACK_SPAN = 56;   // the deepest level still keeps 100 - 56 = 44 % of the width
let calLayoutSeq = 0;        // keys of the laid-out appointments, unique across all columns of one drawing

/* ---------- Timeline layout: overlapping appointments stacked + colour shading ---------- */
function computeEventLayout(dayEvents) {
  const timed = dayEvents.filter(e => e.time).map(e => ({
    ...e, startMin: toMinutes(e.time), endMin: e.endTime ? toMinutes(e.endTime) : Math.min(toMinutes(e.time) + 60, 1439),
  })).sort((a, b) => (a.startMin - b.startMin) || ((b.endMin - b.startMin) - (a.endMin - a.startMin)));

  const clusters = [];
  let current = [], currentEnd = -1;
  timed.forEach(ev => {
    ev._key = 'c' + (++calLayoutSeq);
    if (current.length === 0 || ev.startMin < currentEnd) {
      current.push(ev);
      currentEnd = Math.max(currentEnd, ev.endMin);
    } else {
      clusters.push(current);
      current = [ev];
      currentEnd = ev.endMin;
    }
  });
  if (current.length) clusters.push(current);

  clusters.forEach(cluster => {
    const placed = [];
    cluster.forEach(ev => {
      const under = placed.filter(p => p.startMin < ev.endMin && ev.startMin < p.endMin);
      ev._lvl = under.length ? Math.max(...under.map(p => p._lvl)) + 1 : 0;
      ev._under = under.map(p => p._key);
      placed.push(ev);
    });
    const depth = placed.reduce((n, ev) => Math.max(n, ev._lvl + 1), 1);
    // _col/_colCount stay for older callers: the level and the number of levels of the cluster
    cluster.forEach(ev => { ev._lvlCount = depth; ev._col = ev._lvl; ev._colCount = depth; });
  });

  return timed;
}

// Position of one laid-out appointment inside its column: { left, width } in %
function calStackBox(ev) {
  const n = ev._lvlCount || 1;
  const step = n > 1 ? Math.min(CAL_STACK_STEP, CAL_STACK_SPAN / (n - 1)) : 0;
  const left = (ev._lvl || 0) * step;
  return { left, width: 100 - left };
}

// Inline style for a block (left, width, stacking order, data for calStackTexts); gapPx = free space on the right
function calStackCss(ev, gapPx, tint, line) {
  const box = calStackBox(ev);
  let css = `left:${box.left}%;width:calc(${box.width}% - ${gapPx}px);z-index:${1 + (ev._lvl || 0)};`;
  if (ev._lvl) css += `--cal-tint:${tint};--cal-line:${line};`;
  return css;
}
function calStackAttrs(ev) {
  return `data-cal-key="${ev._key}" data-cal-lvl="${ev._lvl || 0}" data-cal-under="${(ev._under || []).join(' ')}"`;
}
// The same for blocks built with createElement
function calStackApply(block, ev, gapPx, tint, line) {
  block.style.cssText += ';' + calStackCss(ev, gapPx, tint, line);
  block.dataset.calKey = ev._key;
  block.dataset.calLvl = String(ev._lvl || 0);
  block.dataset.calUnder = (ev._under || []).join(' ');
  if (ev._lvl) block.classList.add('cal-stack');
}

// After drawing: an appointment on top whose start would cover the text (elements .cal-ev-txt) of an appointment
// below gets its text one line lower; the strip above it is cut away (clip-path), so the text below stays readable and
// a tap there still reaches the appointment below. Needs the drawn layout - nothing happens while the view is hidden.
function calStackTexts(root) {
  if (!root || !root.offsetHeight) return;
  const blocks = Array.from(root.querySelectorAll('[data-cal-key]'));
  if (!blocks.some(b => b.dataset.calUnder)) return;
  const byKey = new Map(blocks.map(b => [b.dataset.calKey, b]));
  const textBottom = (b) => {
    let max = 0;
    b.querySelectorAll('.cal-ev-txt').forEach(t => { max = Math.max(max, t.offsetTop + t.offsetHeight); });
    return max;
  };
  blocks
    .filter(b => b.dataset.calUnder)
    .sort((a, b) => Number(a.dataset.calLvl) - Number(b.dataset.calLvl))
    .forEach(b => {
      if (b.offsetParent === null) return;
      let need = 0;
      b.dataset.calUnder.split(' ').forEach(k => {
        const a = byKey.get(k);
        if (!a || a.offsetParent !== b.offsetParent) return;
        need = Math.max(need, a.offsetTop + textBottom(a) - b.offsetTop);
      });
      if (need <= 1) return;
      const cs = getComputedStyle(b);
      const pad = parseFloat(cs.paddingTop) || 0;
      const radius = parseFloat(cs.borderTopLeftRadius) || 6;
      const cut = Math.ceil(need + 1);
      b.style.paddingTop = (cut + pad) + 'px';
      b.style.clipPath = `inset(${cut}px 0 0 0 round ${radius}px)`;
      b.style.setProperty('--cal-push', cut + 'px');
      b.classList.add('cal-pushed');
      // a short appointment gets the room its text needs below the free strip
      const want = textBottom(b) + (parseFloat(cs.paddingBottom) || 0) + 1;
      if (b.offsetHeight < want) b.style.height = want + 'px';
    });
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('zeitleiste');
