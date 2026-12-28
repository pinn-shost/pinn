/* pinn. – Undo instead of "Really delete?" (js/undo.js, since 2.9.0)
   Classic script, no build step; loaded right after js/areas.js, before every file that deletes something.
   Deleting happens at once; a bar at the bottom offers "Undo" for UNDO_MS. After that the entry can still be brought back
   from the trash for 30 days (js/trash.js, pb_hooks/pinn-trash.js).

   How a screen uses it:
     undoBegin(name)       right before it deletes. Everything it changes in the next moment belongs to this step.
     undoLater(fn)         something that cannot be taken back (e.g. deleting a file on the server) runs when the bar is gone;
                           without an open step it runs at once.
   How it works:
   - Family areas and funds (lists, pantry, contracts …): undoOnCapture gets the state before and after from areasCapture and
     fundsCapture. Undo merges the step backwards into the current state (mergeFamilyData), so what somebody else changed
     in the meantime stays. The IDs that disappeared are sent along with the save, the server puts these entries into the
     trash. What pinn. removes on its own is never marked.
   - Tasks, events, bookings and documents: the delete waits in its queue (holdUntil) until the bar is gone. Undo takes it
     out of the queue; the server has never heard of it.
   - Add-ons still ask with confirm(). A "yes" opens a silent step: if entries of an add-on disappear from the family data,
     the bar and the trash work for them too, without a change in the add-on. */

const UNDO_MS = 7000;
const UNDO_CATCH_MS = 1500;   // changes this soon after undoBegin belong to the step
// Data of add-ons in the family areas and in the funds. Entries of the core only count in steps the core opened itself,
// e.g. "Clear the ticked items?" after shopping is a yes as well, but nothing anybody wants in the trash.
const UNDO_ADDON_AREAS = ['pinboard', 'school', 'pets', 'loans', 'polls', 'home'];
const UNDO_CORE_FUND_KEYS = ['recurring', 'contracts', 'savingsGoals', 'depots', 'etfTrades', 'pocketMoney', 'pocketLedger', 'budget', 'categories', 'settlements'];

let undoStep = null;   // { name, auto, until, catchUntil, back: [fn], later: [fn], shown, timer }

function undoBegin(name) {
  undoCommit();
  undoStep = { name: String(name || ''), auto: false, until: Date.now() + UNDO_MS, catchUntil: Date.now() + UNDO_CATCH_MS, back: [], later: [], shown: false, timer: 0 };
  undoArm(undoStep);
  return true;
}
function undoArm(step) {
  clearTimeout(step.timer);
  step.timer = setTimeout(() => { if (undoStep === step) undoCommit(); }, Math.max(0, step.until - Date.now()) + 50);
}
// The step new deletions belong to (null = delete right away, as before)
function undoOpen() { return undoStep && Date.now() < undoStep.catchUntil ? undoStep : null; }
// For the queues: until when a delete has to wait; back = how to take it out of the queue again
function undoHold(back) {
  const s = undoOpen();
  if (!s) return 0;
  s.back.push(back);
  if (!s.auto) undoShow(s);
  return s.until;
}
function undoLater(fn) {
  const s = undoOpen();
  if (!s) { fn(); return; }
  s.later.push(fn);
}

/* ---------- entries inside the family data ---------- */
// IDs of the entries that were there before and are gone now: [{ id, key }] (key = first key on the way)
function undoRemoved(before, after) {
  const out = [];
  const idOf = x => (x && typeof x === 'object' && !Array.isArray(x) && x.id !== undefined && x.id !== null && x.id !== '' ? String(x.id) : '');
  const walk = (a, b, key, depth) => {
    if (depth > 7 || a === b) return;
    if (Array.isArray(a)) {
      const now = new Map((Array.isArray(b) ? b : []).map(x => [idOf(x), x]));
      a.forEach(x => {
        const id = idOf(x);
        if (!id) return;
        if (now.has(id)) walk(x, now.get(id), key, depth + 1);
        else out.push({ id, key });
      });
    } else if (a && b && typeof a === 'object' && typeof b === 'object') {
      Object.keys(a).forEach(k => { if (a[k] && typeof a[k] === 'object') walk(a[k], b[k], key || k, depth + 1); });
    }
  };
  walk(before || {}, after || {}, '', 0);
  return out;
}
// kind 'area' | 'fund', id = name of the area or ID of the fund; both states as JSON. -> IDs for the trash of the server
function undoOnCapture(kind, id, beforeJson, afterJson) {
  const s = undoOpen();
  if (!s || !beforeJson) return [];
  let before, after;
  try { before = JSON.parse(beforeJson); after = JSON.parse(afterJson); } catch (e) { return []; }
  let gone = undoRemoved(before, after);
  if (s.auto) {
    gone = gone.filter(x => (kind === 'area' ? UNDO_ADDON_AREAS.includes(id) : !UNDO_CORE_FUND_KEYS.includes(x.key)));
    if (!gone.length) return [];
  }
  s.back.push(() => undoRevert(kind, id, before, after));
  undoShow(s);
  return gone.map(x => x.id).slice(0, 500);
}
function undoRevert(kind, id, before, after) {
  if (kind === 'area') {
    const st = areaState[id];
    if (!st) return;
    const all = collectFamilyState();
    const keys = st.keys || [];
    const merged = mergeFamilyData(after, before, areaPick(all, keys));
    applyFamilyData(JSON.parse(JSON.stringify({ ...composeFamilyState(), ...all, ...merged })));
    return;
  }
  if (finance && id === activeFundId) finance = normalizeFinance(mergeFamilyData(after, before, JSON.parse(JSON.stringify(finance))));
}

/* ---------- bar ---------- */
function undoBar() {
  let el = document.getElementById('undoBar');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'undoBar';
  el.className = 'undo-bar';
  el.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.className = 'undo-text';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'undo-btn';
  btn.addEventListener('click', undoRun);
  const line = document.createElement('i');
  line.className = 'undo-line';
  el.append(text, btn, line);
  document.body.appendChild(el);
  return el;
}
function undoShow(s) {
  if (s.shown) return;
  s.shown = true;
  s.until = Date.now() + UNDO_MS;
  undoArm(s);
  const el = undoBar();
  const name = s.name.replace(/\s+/g, ' ').trim();
  el.querySelector('.undo-text').textContent = s.text ? s.text : tk('undo.deletedNamed', { name: name.length > 40 ? name.slice(0, 39) + '…' : name || tk('trash.unnamed') });
  el.querySelector('.undo-btn').textContent = tk('undo.button');
  el.classList.remove('is-on');
  void el.offsetWidth; // restarts the line that runs out
  el.classList.add('is-on');
}
// Something changed and can be taken back, with a text of its own (moved event, task put off …)
function undoOffer(text, back) {
  undoCommit();
  undoStep = { name: '', text, auto: false, until: 0, catchUntil: 0, back: [back], later: [], shown: false, timer: 0 };
  undoShow(undoStep);
}
function undoHide() {
  const el = document.getElementById('undoBar');
  if (el) el.classList.remove('is-on');
}
function undoRun() {
  const s = undoStep;
  if (!s) return;
  undoStep = null;
  clearTimeout(s.timer);
  undoHide();
  s.back.reverse().forEach(fn => { try { fn(); } catch (e) { console.warn('Undo failed', e); } });
  persistState();
  try { rebuildTaskRecords(); rebuildEvents(); rebuildExpenses(); } catch (e) { /* not loaded yet */ }
  rerenderAfterRemoteChange();
  try { if (currentView === 'settings') renderSettings(); } catch (e) { /* ignore */ }
}
// The bar is gone: now the waiting deletions are sent
function undoCommit() {
  const s = undoStep;
  if (!s) return;
  undoStep = null;
  clearTimeout(s.timer);
  undoHide();
  s.later.forEach(fn => { try { fn(); } catch (e) { console.warn('Deleting failed', e); } });
  try { undoReleaseHolds(); } catch (e) { /* the queues take over */ }
}
function undoReleaseHolds() {
  if (outboxRead().some(o => o.holdUntil)) outboxReplaceOwn(outboxRead().map(o => { const c = { ...o }; delete c.holdUntil; return c; }));
  if (finQueueRead().some(o => o.holdUntil)) finQueueWrite(finQueueRead().map(o => { const c = { ...o }; delete c.holdUntil; return c; }));
  (Array.isArray(docOutbox) ? docOutbox : []).forEach(o => { delete o.holdUntil; });
  flushOutbox();
  finFlushQueue();
  docFlush();
}
window.addEventListener('pagehide', undoCommit);

// Questions of the add-ons and the remaining ones of the core: a "yes" opens a silent step
const undoAsk = window.confirm.bind(window);
window.confirm = function (text) {
  const yes = undoAsk(text);
  if (yes) {
    undoCommit();
    undoStep = { name: '', auto: true, until: Date.now() + UNDO_CATCH_MS, catchUntil: Date.now() + UNDO_CATCH_MS, back: [], later: [], shown: false, timer: 0 };
    undoArm(undoStep);
  }
  return yes;
};

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('undo');
