/* pinn. – Tasks: steps, photo, "Tomorrow" (js/tasksteps.js, since 2.9.0)
   Classic script, no build step; loaded before js/tasks.js, which draws the cards.
   - Steps: a short checklist inside a task. Ticked off on the card, also by children and offline (queueTaskStep).
   - Photo: shrunk on the device (at most TS_PHOTO_EDGE px), kept in a record of its own on the server and only fetched when the
     card is drawn. Offline it waits in the queue (queueTaskPhoto).
   - "Tomorrow": puts an open task that is due off to the next day, with undo. */

const TS_MAX = 50;
const TS_PHOTO_EDGE = 1280;
const TS_PHOTO_CHARS = 700000;
let tsSteps = [];              // steps in the open task window
let tsPhoto = null;            // null = unchanged, '' = remove, data URL = new
const tsPhotoCache = new Map(); // "<task>|<stamp>" -> data URL or Promise

function tsNewId() { return newRecordId().slice(0, 8); }

/* ---------- card ---------- */
function tsCardHtml(task) {
  const steps = Array.isArray(task.steps) ? task.steps : [];
  if (!steps.length && !task.photo) return '';
  const done = steps.filter(s => s.d).length;
  return `<div class="ts-card">${task.photo ? '<button type="button" class="ts-photo" hidden></button>' : ''}
    ${steps.length ? `<div class="ts-list"><div class="ts-count">${done}/${steps.length}</div>${steps.map(s => `<button type="button" class="ts-step${s.d ? ' is-done' : ''}" data-step="${escapeHtml(s.id)}" aria-pressed="${s.d ? 'true' : 'false'}"><i></i><span>${escapeHtml(s.t)}</span></button>`).join('')}</div>` : ''}</div>`;
}
// Due today or earlier, still open, and not something with a day of its own (bins are collected when they are collected)
function tsCanPutOff(task) {
  return !task.done && !!task.dueDate && task.dueDate <= isoDate(new Date()) && !childLockActive() && !isCurrentUserGuest() && !PINN_TEXTKERN.taskTitle.parseWaste(task.title);
}
function tsWireCard(card, task) {
  card.querySelectorAll('.ts-step').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();
    queueTaskStep(task.id, b.dataset.step, !b.classList.contains('is-done'));
    rebuildTaskRecords();
    renderTasks();
    flushOutbox();
  }));
  const later = card.querySelector('.ts-later');
  if (later) later.addEventListener('click', (e) => { e.stopPropagation(); tsPutOff(task.id); });
  const pic = card.querySelector('.ts-photo');
  if (pic) tsPhotoOf(task).then(src => {
    if (!src) return;
    const img = document.createElement('img');
    img.src = src;
    img.alt = tk('tasks.photo');
    pic.replaceChildren(img);
    pic.hidden = false;
    pic.addEventListener('click', (e) => { e.stopPropagation(); tsShowPhoto(src); });
  });
}
function tsPutOff(id) {
  const a = taskRecords.find(x => x.id === id);
  if (!a) return;
  const save = (dueDate) => {
    queueTaskSave({ id: a.id, title: a.title, notes: a.notes || '', dueDate, fromTime: a.fromTime || '', toTime: a.toTime || '', remindAt: a.remindAt || '', steps: a.steps || [] }, false);
    rebuildTaskRecords();
    renderTasks();
    flushOutbox().then(() => notifyIfQueuedOffline());
  };
  save(addDaysToDateStr(isoDate(new Date()), 1));
  undoOffer(tk('tasks.putOff', { title: i18nT(a.title) }), () => save(a.dueDate));
}

/* ---------- photo ---------- */
async function tsPhotoOf(task) {
  if (task.photo === 'local') {
    const op = outboxRead().find(o => o.kind === 'task-photo' && o.id === task.id);
    return op ? op.data : '';
  }
  const key = task.id + '|' + task.photo;
  if (!tsPhotoCache.has(key)) {
    tsPhotoCache.set(key, apiFetch('/api/pinn/tasks/photo?id=' + encodeURIComponent(task.id), { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null)).then(r => (r && r.data) || Promise.reject(new Error('no photo')))
      .catch(() => { tsPhotoCache.delete(key); return ''; }));
  }
  return tsPhotoCache.get(key);
}
function tsShowPhoto(src) {
  const box = document.createElement('div');
  box.className = 'ts-full fixed inset-0';
  const img = document.createElement('img');
  img.src = src;
  img.alt = tk('tasks.photo');
  const x = document.createElement('button');
  x.type = 'button';
  x.textContent = '×';
  x.setAttribute('aria-label', tk('common.close'));
  box.append(img, x);
  box.addEventListener('click', () => box.remove());
  document.body.append(box);
}
// -> data URL of a small JPEG
async function tsShrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error(tk('srv.photoInvalid'))); img.src = url; });
    let edge = TS_PHOTO_EDGE, out = '';
    for (let i = 0; i < 5; i++) {
      const f = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * f));
      c.height = Math.max(1, Math.round(img.naturalHeight * f));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', 0.78);
      if (out.length <= TS_PHOTO_CHARS) break;
      edge = Math.round(edge * 0.75);
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- task window ---------- */
function tsLoadForm(a) {
  tsSteps = ((a && a.steps) || []).map(s => ({ ...s }));
  tsPhoto = null;
  document.getElementById('taskStepNew').value = '';
  tsDrawSteps();
  tsDrawPhoto('');
  if (a && a.photo) { const id = a.id; tsPhotoOf(a).then(src => { if (editingTaskId === id && tsPhoto === null) tsDrawPhoto(src); }); }
}
function tsDrawSteps() {
  const list = document.getElementById('taskStepList');
  list.replaceChildren();
  tsSteps.forEach((s, i) => {
    const row = document.createElement('div');
    row.className = 'ts-edit';
    const input = document.createElement('input');
    Object.assign(input, { type: 'text', value: s.t, maxLength: 200 });
    input.setAttribute('aria-label', tk('tasks.steps') + ' ' + (i + 1));
    input.addEventListener('input', () => { s.t = input.value; });
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = '×';
    del.setAttribute('aria-label', tk('common.delete'));
    del.addEventListener('click', () => { tsSteps.splice(i, 1); tsDrawSteps(); });
    row.append(input, del);
    list.append(row);
  });
}
function tsAddStep() {
  const input = document.getElementById('taskStepNew');
  // several lines pasted at once become several steps
  const lines = input.value.split(/\n|;/).map(x => x.trim()).filter(Boolean);
  if (!lines.length) return;
  tsSteps = tsSteps.concat(lines.map(t => ({ id: tsNewId(), t: t.slice(0, 200), d: false }))).slice(0, TS_MAX);
  input.value = '';
  tsDrawSteps();
}
function tsValue() {
  tsAddStep(); // a step typed but not added yet counts as well
  return tsSteps.map(s => ({ ...s, t: s.t.trim() })).filter(s => s.t);
}
function tsDrawPhoto(src) {
  const box = document.getElementById('taskPhotoBox');
  box.replaceChildren();
  if (src) {
    const img = document.createElement('img');
    img.src = src;
    img.alt = tk('tasks.photo');
    box.append(img);
  }
  document.getElementById('taskPhotoBtn').textContent = '📷 ' + tk('tasks.photo');
  document.getElementById('taskPhotoRemove').classList.toggle('hidden', !src);
}
// after the task itself was queued
function tsSavePhoto(id) {
  if (tsPhoto === null) return;
  const had = taskRecords.find(x => x.id === id);
  if (tsPhoto || (had && had.photo)) queueTaskPhoto(id, tsPhoto);
  tsPhoto = null;
}
document.getElementById('taskStepAdd').addEventListener('click', () => { tsAddStep(); document.getElementById('taskStepNew').focus(); });
document.getElementById('taskStepNew').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); tsAddStep(); } });
document.getElementById('taskPhotoBtn').addEventListener('click', () => document.getElementById('taskPhotoInput').click());
document.getElementById('taskPhotoRemove').addEventListener('click', () => { tsPhoto = ''; tsDrawPhoto(''); });
document.getElementById('taskPhotoInput').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try { tsPhoto = await tsShrink(file); tsDrawPhoto(tsPhoto); }
  catch (err) { document.getElementById('taskFormStatus').textContent = err.message; }
});

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('tasksteps');
