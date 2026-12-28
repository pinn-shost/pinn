/* pinn. – Family members (js/members.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: member lookup and labels (memberById, memberLabel = "Me" for the own profile, memberLabelRaw, memberSelfTk, memberAvatarInnerHTML, memberBorderColor), people assigned to
   appointments (assignment line "Zugewiesen:" in every language, colour bar), the member chips and the member filter (passesMemberFilter,
   matchesActiveMemberFilter, memberFilterSortWeight, isEventVisibleAsCalendarEntry) and the emoji/avatar grids of the member
   popup. Profile pictures are in js/profilepicture.js, the member popup in js/member.js. */

/* ==========================================================
   Family members
   ========================================================== */
function memberById(id) { return members.find(m => m.id === id); }

// The assignment line of appointments and tasks ("Zugewiesen: Name, Name" – since 1.185.1 written in the language of
// the person who saves it and read in every language, table in js/textcore.js → PINN_TEXTKERN.assign).
function assignLang() { try { return (PINN_I18N.language && PINN_I18N.language.code) || 'de'; } catch (e) { return 'de'; } }
function parseAssignLine(text) { return PINN_TEXTKERN.assign.parse(text); }
// "<label>: names" in the app language; names = labels, null/empty = everyone
function buildAssignLine(names) { return PINN_TEXTKERN.assign.line(assignLang(), names); }
// Members named in the line (all members for "everyone")
function membersOfAssignLine(text) {
  const a = parseAssignLine(text);
  if (!a.found) return [];
  if (a.all) return members;
  return members.filter(m => a.names.includes(String(memberLabelRaw(m) || '').toLowerCase()) || a.names.includes(String(m.name || '').toLowerCase()));
}
// Reads the assignment line from the appointment description (if present) and returns the matching family members -
// this way appointments created via "+ Termin hinzufügen" with people assigned can be marked in colour (see eventDetailModal).
function getAssignedMembersForEvent(ev) {
  if (!ev || !ev.description) return [];
  return membersOfAssignLine(ev.description);
}
// Notes for display in the app language (since 1.118): the assignment line is shown in the app language whatever
// language it was stored in; the same for the "Aus pinn. → Fahrzeuge → ..." stamp of older vehicle tasks.
function localizeNotes(text) {
  const raw = String(text || '');
  const a = parseAssignLine(raw);
  let out = raw;
  if (a.found) {
    const shown = a.raw.split(/[,\uFF0C\u3001]/).map(n => n.trim()).filter(Boolean)
      .map(n => PINN_TEXTKERN.assign.isAllWord(n) ? tk('tasks.everyone') : localizeOwnName(n)).join(', ');
    const rest = PINN_TEXTKERN.assign.strip(raw);
    out = (rest ? rest + '\n\n' : '') + tk('event.assignedLine', { names: shown });
  }
  // "🚗→ Brings: Dad" in the app language as well (since 2.9.0)
  const rides = PINN_TEXTKERN.rides.parse(out);
  ['bring', 'pickup'].forEach(k => {
    if (!rides[k]) return;
    const mark = PINN_TEXTKERN.rides.line(k, '', '').split(' ')[0];
    out = out.split('\n').map(l => (l.trim().startsWith(mark) ? PINN_TEXTKERN.rides.line(k, tk('ride.' + k), localizeOwnName(rides[k])) : l)).join('\n');
  });
  return out
    .replace(/^Aus pinn\. → Fahrzeuge → (.+)$/m, (m, name) => tk('vehicle.task.fromStamp', { name }))
    .replace(/^Eingelagert:\s*(.+)$/m, (m, place) => tk('vehicle.task.storedAt', { place }));
}
// The own name in a stored assignment line reads "Me" on the screen (since 1.153.1)
function localizeOwnName(n) {
  let me = null;
  try { me = currentMember(); } catch (e) { me = null; }
  return me && n.toLowerCase() === String(memberLabelRaw(me) || '').toLowerCase() ? tk('member.me') : n;
}
// Removes the assignment line (any language) from a text again (for display/the edit form).
function stripAssignedLine(text) {
  return PINN_TEXTKERN.assign.strip(text);
}

// Builds a small colour bar pinned to the left (like for tasks) for an appointment -
// empty if no people are assigned. bar is placed as an absolutely positioned element into the
// (already absolutely positioned) appointment block.
function assignedMembersBarHtml(ev) {
  const assigned = getAssignedMembersForEvent(ev);
  if (!assigned.length) return '';
  const segments = assigned.map(m => `<span class="flex-1" style="background:${escapeHtml(m.color)}"></span>`).join('');
  return `<div class="absolute left-0 top-0 bottom-0 w-1 flex flex-col overflow-hidden">${segments}</div>`;
}
// Label as stored and as other members see it (name, or role when the member chose "show role")
function memberLabelRaw(m) { return (m.displayMode === 'role' && m.role) ? m.role : m.name; }
// true = this member is the signed-in profile
function memberIsMe(m) {
  try { const me = currentMember(); return !!(m && me && me.id === m.id); } catch (e) { return false; }
}
// Label for the screen (since 1.153.1): the own profile reads "Me" in the app language, everyone else by name/role.
// Never store this or put it into data, notes, push texts or matching - use memberLabelRaw there.
function memberLabel(m) { return memberIsMe(m) ? tk('member.me') : memberLabelRaw(m); }
// Sentence with a person in it: the own profile gets its own, properly inflected text (key + "Me", e.g.
// "von {name}" → "von mir"); everyone else the normal text with {name}.
function memberSelfTk(m, key, vals) {
  return memberIsMe(m) ? tk(key + 'Me', vals || {}) : tk(key, Object.assign({}, vals || {}, { name: memberLabelRaw(m) }));
}

function memberAvatarInnerHTML(m) {
  if (m.photo) return `<img src="${escapeHtml(m.photo)}" class="w-full h-full object-cover" alt="" />`;
  if (m.avatar) return `<span class="flex items-center justify-center w-full h-full text-base leading-none">${escapeHtml(m.avatar)}</span>`;
  const bg = (!m.color || m.color === 'transparent') ? '#9A9A92' : m.color;
  const initial = (m.name || '?').trim().charAt(0).toUpperCase() || '?';
  return `<span class="flex items-center justify-center w-full h-full text-white text-xs font-semibold" style="background:${escapeHtml(bg)}">${escapeHtml(initial)}</span>`;
}
function memberBorderColor(m) { return (!m.color || m.color === 'transparent') ? 'transparent' : m.color; }

function renderMemberChips() {
  ['memberChips', 'memberChipsTasks'].forEach(containerId => {
    const wrap = document.getElementById(containerId);
    if (!wrap) return;
    wrap.innerHTML = '';
    members.forEach(m => {
      const isDimmed = activeMemberFilter.size > 0 && !activeMemberFilter.has(m.id);
      const isActive = activeMemberFilter.has(m.id);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'inline-flex items-center gap-1.5 pl-0.5 pr-2.5 py-0.5 rounded-full text-xs font-medium bg-ink/5 transition ' + (isDimmed ? 'opacity-35' : '') + (isActive ? ' ring-2 ring-offset-1 ring-ink/70' : '');
      const avatarHtml = `<span class="w-6 h-6 rounded-full overflow-hidden border-2 shrink-0" style="border-color:${memberBorderColor(m)}">${memberAvatarInnerHTML(m)}</span>`;
      // The kids page is now opened by the overview tile „Familienmitglieder“ (renderFamilyTile)
      chip.innerHTML = `${avatarHtml}<span>${escapeHtml(memberLabel(m))}</span>`;
      chip.title = tk('member.clickHighlightOnlyPersons');
      chip.addEventListener('click', () => {
        if (activeMemberFilter.has(m.id)) activeMemberFilter.delete(m.id);
        else activeMemberFilter.add(m.id);
        renderMemberChips();
        renderCalendar();
        renderTasks();
      });
      wrap.appendChild(chip);
    });
  });
  try { renderFamilyTile(); } catch (e) { /* overview not built yet */ }
}

function passesMemberFilter(memberId) {
  if (!memberId) return true; // imported Apple calendar appointments don't belong to a specific person
  return activeMemberFilter.size === 0 || activeMemberFilter.has(memberId);
}
// Replaces passesMemberFilter for appointments/tasks: checks the REAL assignment (the "Zugewiesen:
// ..." line in the notes) instead of the memberId field, which is unused for imported appointments.
// If no person is selected, everything concerns the active selection (by definition).
function matchesActiveMemberFilter(item) {
  if (activeMemberFilter.size === 0) return true;
  return getAssignedMembersForEvent(item).some(m => activeMemberFilter.has(m.id));
}
// Sort weight: 0 = concerns the active selection (should go to the top), 1 = does not concern it.
// With an empty selection everything gets the same weight (no re-sorting).
function memberFilterSortWeight(item) {
  return matchesActiveMemberFilter(item) ? 0 : 1;
}
// Appointments from the calendar marked as "Aufgaben-Kalender" by default appear ONLY with the
// tasks, not additionally as normal calendar entries - unless the checkbox
// "Auch als Termine anzeigen" is set in the settings.
function isEventVisibleAsCalendarEntry(ev) {
  if (appleCalendar.taskCalendarName && ev.pinnCalName === appleCalendar.taskCalendarName && !appleCalendar.showTaskCalendarAsEvents) {
    return false;
  }
  return true;
}

function renderMemberAvatarPreview() {
  const el = document.getElementById('memberAvatarPreview');
  el.style.borderColor = memberBorderColor({ color: selectedMemberColor });
  el.innerHTML = memberAvatarInnerHTML({ photo: pendingMemberPhoto, avatar: pendingMemberAvatar, color: selectedMemberColor, name: document.getElementById('newMemberName').value });
}

function buildAvatarGrids() {
  Object.keys(AVATARS).forEach(group => {
    const wrap = document.querySelector(`.avatar-group[data-group="${group}"]`);
    wrap.innerHTML = '';
    AVATARS[group].forEach(([emoji, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = tk(label);
      btn.className = 'avatar-option w-9 h-9 rounded-full border-2 border-transparent bg-ink/5 grid place-items-center text-lg hover:border-pine transition';
      btn.textContent = emoji;
      btn.addEventListener('click', () => {
        pendingMemberAvatar = emoji;
        pendingMemberPhoto = null;
        document.getElementById('memberPhotoFile').value = '';
        document.querySelectorAll('.avatar-option').forEach(b => b.classList.remove('border-pine'));
        btn.classList.add('border-pine');
        renderMemberAvatarPreview();
      });
      wrap.appendChild(btn);
    });
  });
}
buildAvatarGrids();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('members');
