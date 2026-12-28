/* pinn. – Interface of the core for add-ons (js/extensionapi.js, since 1.192.0 = interface version 12)
   Classic script, no build step: shares the global scope with the other files in js/. Loaded right after js/extensions.js and
   before js/outlook.js (the load order is in src/frame.html and in pinn-setup.sh).

   Until 1.191 an add-on used the global names of pinn. directly (tk, members, setView, apiFetch …) and listed them in its
   COMPATIBILITY.md. That still works, but every change of the core could break it. This file adds a fixed, versioned way in:

     const api = pinnAddon.api('garten');     // once, at the top of the script of the add-on
     api.user.current()                       // { id, name, memberId, familyId, admin, mainAdmin, guest, child, kidsOnly, lang }
     api.members.list()                       // [{ id, name, label, color, child, userId }]
     api.tasks.add({ title, dueDate, assignees })            needs the permission "tasks"
     api.on('task.done', (task) => { … })                     events of the core (see PA_EVENTS)

   The object only offers what the add-on declared in its manifest ("permissions", shown to the admin before switching it on).
   A function without the permission throws an Error that names the missing permission. Everything an add-on gets is a copy:
   changing it never changes the data of pinn.

   What else this file brings (interface version 12):
     register({ navButtons: [{ id, icon, label(), run(), badge(), available(), kids }] })   own buttons for the menu bar at the
                  bottom and its grid "More" (js/menubar.js) – not a page, an action (e.g. a quick window)
     pinnAddon.badge(addonId, value)      number or dot at the menu entry of the page of the add-on (side menu and menu bar):
                  value = number, short text (max. 4 characters), true (= dot) or '' / 0 / false (= none)
     pinnAddon.refreshNav()               draw the menu bar again (e.g. after the badge() of a button changed)
     errors of add-ons                    every guarded call into an add-on and every uncaught error from a file of an add-on
                  ends up in the error log of the app (Settings → System → Error log, area "Add-ons"), at most once per
                  message and session
   Every call into an add-on stays guarded: a faulty add-on can only make its own parts disappear. */

const PA_API_VERSION = 18;
// Permissions an add-on can ask for in its manifest ("permissions": ["tasks", …]). The texts are shown before switching it on.
const PA_PERMS = ['tasks', 'calendar', 'shopping', 'push', 'smarthome', 'location', 'network'];
const PA_PERM_KEYS = {
  tasks: 'addon.perm.tasks', calendar: 'addon.perm.calendar', shopping: 'addon.perm.shopping',
  push: 'addon.perm.push', smarthome: 'addon.perm.smarthome', location: 'addon.perm.location', network: 'addon.perm.network',
};
// Events of the core: name -> permission needed to listen ('' = none)
const PA_EVENTS = {
  'app.ready': '', 'view.changed': '', 'data.synced': '', 'theme.changed': '',
  'task.saved': 'tasks', 'task.done': 'tasks', 'event.saved': 'calendar', 'shopping.added': 'shopping', 'shopping.checked': 'shopping',
};
const paApis = {};          // add-on id -> its api object
const paListeners = {};     // event name -> [{ id, fn }]
const paBadges = {};        // add-on id -> value of the badge at its menu entry

/* ---------- permissions ---------- */
function paPermsOf(id) {
  const e = paEntry(id);
  return (e && Array.isArray(e.permissions) ? e.permissions : []).filter(p => PA_PERMS.includes(p));
}
function paCan(id, perm) { return paPermsOf(id).includes(perm); }
function paPermLabel(perm) { return PA_PERM_KEYS[perm] ? tk(PA_PERM_KEYS[perm]) : String(perm); }

/* ---------- errors of add-ons -> error log ---------- */
const paReported = {};
let paReportCount = 0;
function paReport(id, where, err) {
  try {
    if (!/^[a-z][a-z0-9]{1,23}$/.test(String(id || ''))) return;
    id = paIdNew(id);   // former ID of an add-on not adapted to 2.0.2
    const msg = String((err && (err.message || err)) || 'error').slice(0, 300);
    console.warn('[Add-ons] ' + id + ' (' + where + ')', err);
    const key = id + '|' + where + '|' + msg;
    if (paReported[key] || paReportCount >= 20) return;
    paReported[key] = true;
    paReportCount++;
    if (typeof currentUser !== 'function' || !currentUser()) return;
    const stack = String((err && err.stack) || '').split('\n').slice(0, 4).join('\n').slice(0, 600);
    apiFetch('/api/pinn/addons/error', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: id, where: String(where || '').slice(0, 60), message: msg, details: stack, version: (paEntry(id) || {}).version || '' }),
    }).catch(() => { /* offline: the console has it */ });
  } catch (e) { /* never break the app while reporting */ }
}
// Uncaught errors whose file belongs to an add-on (asynchronous code, timers, event handlers of the add-on)
function paAddonOfFile(file) {
  const f = String(file || '').split('?')[0];
  if (!f) return '';
  const hit = paList.find(e => ((e.client && e.client.js) || []).some(js => f.endsWith('/' + js) || f === js));
  return hit ? hit.id : '';
}
window.addEventListener('error', (ev) => {
  const id = paAddonOfFile(ev && ev.filename);
  if (id) paReport(id, 'script', ev.error || ev.message);
});
window.addEventListener('unhandledrejection', (ev) => {
  const r = ev && ev.reason;
  const id = paAddonOfFile(r && r.stack && (String(r.stack).match(/(?:https?:\/\/[^\s)]+|\/js\/[^\s):]+)/) || [''])[0]);
  if (id) paReport(id, 'promise', r);
});

/* ---------- events ---------- */
function paCopy(v) {
  if (v === undefined || v === null || typeof v !== 'object') return v;
  try { return JSON.parse(JSON.stringify(v)); } catch (e) { return null; }
}
function paOn(id, name, fn) {
  if (!Object.prototype.hasOwnProperty.call(PA_EVENTS, name)) throw new Error('pinn.: unknown event "' + name + '"');
  if (typeof fn !== 'function') throw new Error('pinn.: a function is needed for "' + name + '"');
  const perm = PA_EVENTS[name];
  if (perm && !paCan(id, perm)) throw new Error('pinn.: add-on "' + id + '" needs the permission "' + perm + '" to listen to "' + name + '"');
  (paListeners[name] = paListeners[name] || []).push({ id: id, fn: fn });
  return () => { paListeners[name] = (paListeners[name] || []).filter(l => l.fn !== fn); };
}
// Called by the core at the places listed in PA_EVENTS. Listeners run after the current step of pinn. (never in its way).
function paEmit(name, payload) {
  const list = paListeners[name];
  if (!list || !list.length) return;
  const data = paCopy(payload);
  setTimeout(() => list.slice().forEach(l => {
    if (!paEntry(l.id)) return;
    try { l.fn(paCopy(data)); } catch (e) { paReport(l.id, 'on ' + name, e); }
  }), 0);
}

/* ---------- own buttons in the menu bar (js/menubar.js) ---------- */
// Id of a button in the stored list of the menu bar: "b_<add-on>_<button>"
function paNavButtonId(aid, bid) { return 'b_' + aid + '_' + bid; }
function paNavButtons() {
  const out = [];
  Object.keys(paDefs).forEach(aid => {
    const def = paDefs[aid];
    if (!Array.isArray(def.navButtons) || !paEntry(aid)) return;
    def.navButtons.slice(0, 6).forEach(b => {
      if (!b || !/^[a-z][a-z0-9]{0,20}$/.test(String(b.id || '')) || typeof b.run !== 'function') return;
      if (b.kids === false && paSafe(() => childLockActive(), false)) return;
      if (typeof b.available === 'function' && !paSafe(() => !!b.available(), false, aid, 'navButtons.available')) return;
      out.push({
        id: paNavButtonId(aid, b.id), addon: aid, btn: true,
        icon: String(b.icon || (paViewOf(aid) || {}).icon || paEntry(aid).icon || '🧩'),
        get label() { return paSafe(() => String(b.label()), paName(aid), aid, 'navButtons.label'); },
        run: b.run, badge: typeof b.badge === 'function' ? b.badge : null,
      });
    });
  });
  return out;
}
function paNavButton(id) { return paNavButtons().find(b => b.id === id) || null; }
function paNavButtonRun(id) {
  const b = paNavButton(id);
  if (b) paSafe(() => b.run(), undefined, b.addon, 'navButtons.run');
}
function paBadgeText(v) {
  if (v === true) return '•';
  if (typeof v === 'number') return v > 0 ? (v > 99 ? '99+' : String(Math.floor(v))) : '';
  if (typeof v === 'string') return v.trim().slice(0, 4);
  return '';
}
function paNavButtonBadge(id) {
  const b = paNavButton(id);
  return b && b.badge ? paBadgeText(paSafe(() => b.badge(), '', b.addon, 'navButtons.badge')) : '';
}

/* ---------- number or dot at the menu entry of an add-on page ---------- */
function paSetBadge(aid, value) {
  if (!/^[a-z][a-z0-9]{1,23}$/.test(String(aid || ''))) return false;
  aid = paIdNew(aid);
  paBadges[aid] = value;
  return paApplyBadge(aid);
}
// Called after the menu entry was put into the side menu (paMountNav) – the value survives switching it off and on
function paApplyBadge(aid) {
  const v = paViewOf(aid);
  if (!v) return false;
  const btn = document.querySelector('#sidebarScroll > .nav-item[data-view="' + v.id + '"]');
  if (!btn) return false;
  let el = btn.querySelector('.pa-nav-badge');
  const text = paBadgeText(paBadges[aid]);
  if (!el) {
    if (!text) return true;
    el = document.createElement('span');
    el.className = 'pw-nav-badge pa-nav-badge';
    el.setAttribute('aria-hidden', 'true');
    btn.appendChild(el);
  }
  const dot = paBadges[aid] === true;
  el.textContent = dot ? '' : text;
  el.classList.toggle('is-dot', dot);
  el.classList.toggle('hidden', !text);
  return true;
}

/* ---------- the api object of one add-on ---------- */
function paNeed(id, perm, what) {
  if (!paCan(id, perm)) throw new Error('pinn.: add-on "' + id + '" needs the permission "' + perm + '" for ' + what + ' (manifest "permissions")');
}
function paNoKids(what) {
  if (paSafe(() => isCurrentUserGuest() || childLockActive(), false)) throw new Error('pinn.: ' + what + ' is not allowed for guests and child-locked profiles');
}
function paTaskView(t) {
  if (!t) return null;
  const ids = paSafe(() => membersOfAssignLine(t.notes || t.description || '').map(m => m.id), []);
  return {
    id: t.id, title: String(t.title || ''), notes: paSafe(() => stripAssignedLine(t.notes || ''), String(t.notes || '')).trim(),
    dueDate: t.dueDate || '', fromTime: t.fromTime || '', toTime: t.toTime || '', done: !!t.done, doneAt: t.doneAt || '',
    household: !!t.household, assignees: ids, pending: !!t.pending,
  };
}
function paEventView(ev) {
  return {
    id: String(ev.id || ev.pinnHref || ''), title: String(ev.title || ''), date: ev.date || '', time: ev.time || '', endDate: ev.endDate || ev.date || '',
    endTime: ev.endTime || '', allDay: !ev.time, calendar: String(ev.calendarName || ev.pinnCalendar || ''),
    notes: paSafe(() => stripAssignedLine(ev.description || ''), '').trim(),
    assignees: paSafe(() => getAssignedMembersForEvent(ev).map(m => m.id), []), readOnly: !!ev.pinnHoliday,
  };
}
function paIsoDay(d) {
  const x = d instanceof Date ? d : new Date(d);
  if (isNaN(x)) return '';
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}
function paFreeze(o) {
  Object.keys(o).forEach(k => { if (o[k] && typeof o[k] === 'object' && !Object.isFrozen(o[k])) paFreeze(o[k]); });
  return Object.freeze(o);
}
function paApiFor(id) {
  id = String(id || '');
  if (!/^[a-z][a-z0-9]{1,23}$/.test(id)) throw new Error('pinn.: pinnAddon.api needs the id of the add-on');
  // the routes of the add-on keep the ID it was called with (an add-on not adapted to 2.0.2 has them under its former ID)
  const base = '/api/pinn/' + id;
  id = paIdNew(id);
  if (paApis[base]) return paApis[base];
  const serverCall = async (method, path, body) => {
    path = String(path || '');
    if (path && !/^\/[A-Za-z0-9/_.\-?=&%]*$/.test(path)) throw new Error('pinn.: invalid path "' + path + '"');
    const opt = { method: method, cache: 'no-store' };
    if (body !== undefined) { opt.headers = { 'Content-Type': 'application/json' }; opt.body = JSON.stringify(body); }
    const res = await apiFetch(base + path, opt);
    let d = {};
    try { d = await res.json(); } catch (e) { d = {}; }
    if (!res.ok || (d && d.error)) { const err = new Error(String((d && d.error) || ('HTTP ' + res.status))); err.status = res.status; err.data = d; throw err; }
    return d;
  };
  const api = {
    version: PA_API_VERSION,
    addon: id,
    can: (perm) => paCan(id, perm),
    permissions: () => paPermsOf(id).slice(),
    isOn: () => !!paEntry(id),
    on: (name, fn) => paOn(id, name, fn),
    t: (key, vars) => tk(key, vars),
    user: {
      current: () => paSafe(() => {
        const u = currentUser();
        if (!u) return null;
        const m = currentMember();
        return {
          id: u.id, name: m ? memberLabelRaw(m) : String(u.username || ''), memberId: m ? m.id : '', familyId: u.family || '',
          admin: !!(isCurrentUserAdmin() || isCurrentUserMainAdmin()), mainAdmin: !!isCurrentUserMainAdmin(),
          guest: !!isCurrentUserGuest(), child: !!childLockActive(), kidsOnly: !!kidsOnlyActive(), lang: paLang(),
        };
      }, null),
    },
    members: {
      list: () => paSafe(() => (members || []).map(m => {
        const p = profileForMember(m.id);
        return { id: m.id, name: memberLabelRaw(m), label: memberLabel(m), color: m.color || '', child: !!(m.childLock || (m.kid && m.kid.enabled)), userId: p ? p.id : '' };
      }), []),
      label: (memberId) => paSafe(() => { const m = memberById(memberId); return m ? memberLabel(m) : ''; }, ''),
    },
    family: {
      id: () => paSafe(() => (currentUser() && currentUser().family) || '', ''),
      flatShare: () => paSafe(() => isHouseholdWG(), false),
    },
    ui: {
      toast: (text, isError) => paSafe(() => finShowToast(String(text || ''), !!isError)),
      confirm: (o) => {
        o = o || {};
        return paCardAsk({ title: String(o.title || ''), text: String(o.text || ''), list: Array.isArray(o.list) ? o.list.map(String) : null,
          buttons: [{ v: 'ok', label: String(o.ok || 'OK'), primary: !o.danger, danger: !!o.danger }] }).then(v => v === 'ok');
      },
      modal: (html, onReady) => fzOpenModal2(html, onReady),
      closeModal: () => paSafe(() => fzCloseModal2()),
      openView: (view) => paSafe(() => { if (isViewAllowed(view)) { setView(view); return true; } return false; }, false),
      openSettings: (cardId) => window.pinnAddon.openSettings(cardId),
      openShortcut: (sid) => paSafe(() => {
        const a = KZ_APPS.find(x => x.addon === id && (x.id === id + '.' + sid || x.id === sid));
        if (!a) return false;
        if (typeof a.sheet === 'function') kzSheetOpen(a.id); else kzRun(a.id);
        return true;
      }, false),
      icon: (emoji, cls) => paSafe(() => { const n = symName(String(emoji || '')); return n ? wxIcon(n, cls || '') : escapeHtml(String(emoji || '')); }, ''),
      escape: (s) => escapeHtml(String(s == null ? '' : s)),
    },
    format: {
      locale: () => paSafe(() => sysLocale(), 'en-GB'),
      money: (v, dec) => paSafe(() => PINN_REGION.money(v, dec), String(v)),
      num: (v, minD, maxD) => paSafe(() => PINN_REGION.num(v, minD, maxD), String(v)),
      parseNumber: (s) => paSafe(() => PINN_REGION.parse(s), NaN),
      date: (d, opts) => paSafe(() => new Date(d).toLocaleDateString(sysLocale(), opts || { day: 'numeric', month: 'short', year: 'numeric' }), ''),
      time: (d) => paSafe(() => new Date(d).toLocaleTimeString(sysLocale(), { hour: '2-digit', minute: '2-digit' }), ''),
      relative: (ms) => paSafe(() => {
        const s = Math.round((Number(ms) - Date.now()) / 1000), a = Math.abs(s);
        const rtf = new Intl.RelativeTimeFormat(sysLocale(), { numeric: 'auto' });
        if (a < 60) return rtf.format(s, 'second');
        if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
        if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
        return rtf.format(Math.round(s / 86400), 'day');
      }, ''),
      today: () => paIsoDay(new Date()),
    },
    nav: {
      badge: (value) => paSetBadge(id, value),
      refresh: () => paSafe(() => nbRefresh()),
    },
    server: {
      get: (path) => serverCall('GET', path),
      post: (path, body) => serverCall('POST', path, body === undefined ? {} : body),
    },
    tasks: {
      list: (o) => {
        paNeed(id, 'tasks', 'tasks.list');
        o = o || {};
        const me = paSafe(() => currentMember(), null);
        return paSafe(() => (taskRecords || []).map(paTaskView).filter(t => t && (!o.open || !t.done) && (!o.mine || !t.assignees.length || (me && t.assignees.includes(me.id)))), []);
      },
      add: async (o) => {
        paNeed(id, 'tasks', 'tasks.add');
        paNoKids('tasks.add');
        o = o || {};
        const title = String(o.title || '').trim().slice(0, 200);
        if (!title) throw new Error('pinn.: tasks.add needs a title');
        const due = /^\d{4}-\d{2}-\d{2}$/.test(String(o.dueDate || '')) ? String(o.dueDate) : paIsoDay(new Date());
        const time = (s) => /^\d{2}:\d{2}$/.test(String(s || '')) ? String(s) : '';
        const ids = o.assignees === 'all' ? [TASK_ALL] : (Array.isArray(o.assignees) ? o.assignees.filter(x => memberById(x)) : []);
        const payload = {
          id: newRecordId(), title: title, notes: buildAssignedNotes(String(o.notes || '').slice(0, 2000), ids),
          dueDate: due, fromTime: time(o.fromTime), toTime: time(o.fromTime) ? time(o.toTime) : '', remindAt: '',
        };
        queueTaskSave(payload, true);
        taskRecordsLoaded = true;
        rebuildTaskRecords();
        paSafe(() => renderTasks());
        paEmit('task.saved', paTaskView(taskRecords.find(t => t.id === payload.id) || payload));
        await flushOutbox();
        return payload.id;
      },
      done: async (taskId, done) => {
        paNeed(id, 'tasks', 'tasks.done');
        const t = (taskRecords || []).find(x => x.id === taskId);
        if (!t) return false;
        if (!!t.done === (done !== false)) return true;
        await toggleTaskDone(t, { plain: true });
        return true;
      },
    },
    calendar: {
      calendars: () => { paNeed(id, 'calendar', 'calendar.calendars'); return paCopy(paSafe(() => calWritableCalendars(), [])) || []; },
      events: (o) => {
        paNeed(id, 'calendar', 'calendar.events');
        o = o || {};
        const from = String(o.from || ''), to = String(o.to || o.from || '');
        return paSafe(() => (events || []).filter(ev => ev && ev.date && (!from || (ev.endDate || ev.date) >= from) && (!to || ev.date <= to))
          .slice(0, 2000).map(paEventView), []);
      },
      // Appointment of the add-on in a calendar of the family; key = own id, the UID becomes "pinn-<add-on>-<key>"
      save: (key, payload) => {
        paNeed(id, 'calendar', 'calendar.save');
        paNoKids('calendar.save');
        if (!/^[A-Za-z0-9_-]{1,60}$/.test(String(key || ''))) throw new Error('pinn.: calendar.save needs a key of letters, digits, "-" and "_"');
        return calAddonEventSave('pinn-' + id + '-' + key, payload);
      },
      remove: (key) => {
        paNeed(id, 'calendar', 'calendar.remove');
        paNoKids('calendar.remove');
        if (!/^[A-Za-z0-9_-]{1,60}$/.test(String(key || ''))) return false;
        return calAddonEventDelete('pinn-' + id + '-' + key);
      },
    },
    shopping: {
      lists: () => { paNeed(id, 'shopping', 'shopping.lists'); return paSafe(() => allShoppingLists().map(l => ({ id: l.id, name: String(l.name || ''), builtIn: !!l.builtIn })), []); },
      items: (listId) => {
        paNeed(id, 'shopping', 'shopping.items');
        return paSafe(() => shoppingItemsOfList(listId || activeShoppingListId()).map(x => ({ id: x.id, name: String(x.name || ''), qty: String(x.qty || ''), note: String(x.note || ''), done: !!x.done, important: !!x.important })), []);
      },
      add: (o) => {
        paNeed(id, 'shopping', 'shopping.add');
        paNoKids('shopping.add');
        o = o || {};
        const name = String(o.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
        if (!name) throw new Error('pinn.: shopping.add needs a name');
        const listId = o.listId && getShoppingList(o.listId) ? o.listId : activeShoppingListId();
        const item = { id: 'si' + Date.now() + Math.random().toString(36).slice(2, 6), name: name, qty: String(o.qty || '').slice(0, 40), note: String(o.note || '').slice(0, 200),
          cat: paSafe(() => shoppingAutoCategory(name), '') || '', done: false, createdAt: Date.now(), listId: listId };
        if (o.important) item.important = true;
        shoppingItems = [item, ...shoppingItems];
        persistState();
        paSafe(() => { if (currentView === 'lists') renderShoppingList(); });
        paEmit('shopping.added', { id: item.id, name: item.name, qty: item.qty, listId: listId });
        return item.id;
      },
    },
  };
  paApis[base] = paFreeze(api);
  return paApis[base];
}

/* ---------- additions to window.pinnAddon (js/extensions.js) ---------- */
Object.assign(window.pinnAddon, {
  version: PA_API_VERSION,
  api: paApiFor,
  badge: paSetBadge,
  refreshNav: () => paSafe(() => nbRefresh()),
  permissions: Object.freeze(PA_PERMS.slice()),
  events: Object.freeze(Object.keys(PA_EVENTS)),
});

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('extensionapi');
