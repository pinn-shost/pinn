/* pinn. – Task data (js/taskdata.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the task constants (TASK_ALL, DONE_EMOJI), loading the tasks from the NAS (loadTaskRecords – cached state
   first, offline queue, no redraw when nothing changed), deriveTasks, assigneesForTask and fmtDateTime. The old variant
   via the Apple tasks calendar is kept commented out. The task list and popup are in js/tasks.js, the server logic
   in pb_hooks/pinn-tasks.js. */

/* ==========================================================
   Tasks - now stored directly on the NAS (PocketBase collection "aufgaben", server logic in
   pb_hooks/pinn-tasks.js). No more iCloud access when creating, checking off or deleting.
   The earlier variant via the Apple tasks calendar is commented out below.
   ========================================================== */
const TASK_ALL = '__all__';
const DONE_EMOJI = '\u2705 ';

var taskRecordsLastRaw = '';
var taskRecordsLastRenderAt = 0;
async function loadTaskRecords() {
  // The first time, show the cached state right away (important without a connection)
  if (!taskRecordsLoaded) {
    const cached = readTaskRecordsCache();
    if (cached) { taskRecordsServer = cached; taskRecordsLoaded = true; rebuildTaskRecords(); renderTasks(); }
  }
  const hadPending = outboxHasPending();
  await flushOutbox(); // submit what was created/changed offline first
  try {
    const res = await apiFetch('/api/pinn/tasks', { cache: 'no-store' });
    if (res.ok) {
      const result = await res.json();
      if (Array.isArray(result.tasks) && !result.error) {
        // Saving energy: same state as last time -> do not redraw (but at the latest every 10 minutes)
        const raw = JSON.stringify(result.tasks);
        if (taskRecordsLoaded && raw === taskRecordsLastRaw && !hadPending && !outboxHasPending()
            && Date.now() - taskRecordsLastRenderAt < 10 * 60 * 1000) {
          try { if (typeof ntActFetch === 'function') ntActFetch(false); } catch (e) { /* Bell not ready yet */ }
          return;
        }
        taskRecordsLastRaw = raw;
        taskRecordsServer = result.tasks;
        taskRecordsLoaded = true;
        writeTaskRecordsCache();
        pruneShoppingPlans();
      }
    }
  } catch (err) {
    // Offline or NAS not reachable - keep working with the cached state
  }
  if (!taskRecordsLoaded && outboxHasPending()) taskRecordsLoaded = true; // show tasks created offline anyway
  rebuildTaskRecords();
  renderTasks();
  taskRecordsLastRenderAt = Date.now();
  try { if (typeof ntActFetch === 'function') ntActFetch(false); } catch (e) { /* Bell not ready yet */ }
}

function deriveTasks() {
  return taskRecords.map(a => ({
    id: a.id,
    title: a.title,
    description: a.notes,
    dueDate: a.dueDate,
    hasTimeWindow: !!(a.fromTime && a.toTime),
    fromTime: a.fromTime,
    toTime: a.toTime,
    done: !!a.done,
    household: a.household || '',
    missed: a.missed || 0,
    remindAt: a.remindAt || '',
    steps: Array.isArray(a.steps) ? a.steps : [],
    photo: a.photo || '',
    pending: !!a.pending,
  }));
}

/* ===== COMMENTED OUT: tasks from the Apple tasks calendar =====
// Derives the task list directly from the loaded calendar events (no separate
// sync/storage needed) - only events from the calendar marked as "Aufgaben-Kalender" (tasks calendar).
function deriveTasksFromEvents() {
  if (!appleCalendar.taskCalendarName) return [];
  return events
    .filter(ev => ev.pinnCalName === appleCalendar.taskCalendarName)
    .map(ev => {
      const done = ev.title.startsWith(DONE_EMOJI);
      return {
        id: ev.id,
        pinnHref: ev.pinnHref,
        title: done ? ev.title.slice(DONE_EMOJI.length) : ev.title,
        description: ev.description,
        dueDate: ev.date,
        hasTimeWindow: !ev.fullDayFiller && !!ev.time,
        fromTime: ev.time,
        toTime: ev.endTime,
        done: done,
      };
    });
}
===== END COMMENTED OUT ===== */

function assigneesForTask(task) {
  return getAssignedMembersForEvent(task);
}

function fmtDateTime(dateStr, timeStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  const dateLabel = d.toLocaleDateString(sysLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
  return timeStr ? `${dateLabel}, ${tk('cal.timeAt', { time: timeStr })}` : dateLabel;
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('taskdata');
