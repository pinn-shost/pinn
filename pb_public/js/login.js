/* pinn. – Login and logout (js/login.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: changing the own password (changeOwnPassword), the forced password change (showForcePasswordScreen), making sure a profile is logged in (ensureAuthenticated, incl. the family dashboard) and logout (logout). ensureAuthenticated is called by bootApp in js/appstart.js, only after everything has loaded. */

async function changeOwnPassword(oldPassword, newPassword) {
  const res = await apiFetch('/api/pinn/password', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPassword, newPassword }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.token) throw new Error(body.error || body.message || tk('login.passwordChangeFailed'));
  pb.authStore.save(body.token, body.record); // the server replaced the old login
}

function showForcePasswordScreen() {
  return new Promise(resolve => {
    const screen = document.getElementById('forcePasswordScreen');
    const oldWrap = document.getElementById('forcePasswordOldWrap');
    const err = document.getElementById('forcePasswordError');
    oldWrap.classList.toggle('hidden', !!lastLoginPassword);
    screen.classList.remove('hidden');
    document.getElementById('forcePasswordForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const oldPw = lastLoginPassword || document.getElementById('forcePasswordOld').value;
      const newPw = document.getElementById('forcePasswordNew').value;
      const repeat = document.getElementById('forcePasswordRepeat').value;
      err.classList.add('hidden');
      if (newPw.length < 8) { err.textContent = tk('login.minLength'); err.classList.remove('hidden'); return; }
      if (newPw !== repeat) { err.textContent = tk('login.passwordsMismatch'); err.classList.remove('hidden'); return; }
      try {
        await changeOwnPassword(oldPw, newPw);
        lastLoginPassword = null;
        screen.classList.add('hidden');
        resolve();
      } catch (e) {
        err.textContent = e.message;
        err.classList.remove('hidden');
        if (e.message === tk('srv.currentPasswordWrong') || /aktuelle Passwort/.test(e.message)) { /* message of the server, already translated */ lastLoginPassword = null; oldWrap.classList.remove('hidden'); }
      }
    };
  });
}

// Before loading the data, make sure a profile is logged in.
async function ensureAuthenticated() {
  // Invited by QR code (since 2.9.0): choose a password, then signed in. Not on the family dashboard.
  const invite = inviteKeyFromUrl();
  if (invite && !readDashboardConfig()) {
    if (await showInviteScreen(invite)) return;
  } else if (invite) inviteClearUrl();
  // Family dashboard: profile selection instead of login. A profile opened at the dashboard only counts
  // while the app is open (sessionStorage) - after that the profile selection appears again.
  const dash = readDashboardConfig();
  if (dash) {
    // A profile of another family that signed in with a password stays signed in (normal session, no dashboard)
    if (ssGet(SS_DASH_ACTIVE) !== '1' && ssGet(SS_DASH_FOREIGN) !== '1') pb.authStore.clear();
    if (pb.authStore.isValid) {
      try {
        await pb.collection(PINN_USERS).authRefresh();
      } catch (e) {
        if (!(e && e.status === 0)) pb.authStore.clear(); // offline: keep working with the existing login
      }
    }
    if (pb.authStore.isValid) return;
    ssSet(SS_DASH_ACTIVE, null);
    ssSet(SS_DASH_FOREIGN, null);
    ssSet(SS_DASH_KID, null);
    const result = await showDashboardScreen(dash);
    if (result === 'ok') return; // no forced password change at the dashboard (access via profile/PIN)
    if (result === 'password') {
      await showLoginScreen();
      const u0 = currentUser();
      if (isOtherFamilyThanDashboard(u0)) {
        // The dashboard of this device belongs to another family: a normal session, "Log out" ends it
        ssSet(SS_DASH_FOREIGN, '1');
      } else {
        ssSet(SS_DASH_ACTIVE, '1'); // counts as a dashboard session: afterwards back to the profile selection
      }
      if (u0 && u0.mustChangePassword) await showForcePasswordScreen();
      return;
    }
    // 'invalid': the device is no dashboard any more -> normal login
  }
  applySessionOnlyRule();
  if (pb.authStore.isValid) {
    try {
      await pb.collection(PINN_USERS).authRefresh(); // extends the login at every start
    } catch (e) {
      if (e && e.status === 0) {
        // offline: keep working with the stored login
      } else {
        pb.authStore.clear();
      }
    }
  }
  if (!pb.authStore.isValid) await showLoginScreen();
  try { sessionStorage.setItem(SS_SESSION_ALIVE, '1'); } catch (e) { /* ignore */ }
  const u = currentUser();
  if (u && u.mustChangePassword) await showForcePasswordScreen();
}

async function logout() {
  // At the family dashboard "Abmelden" means: back to the profile selection (data stays on the device)
  if (isDashboardSession()) { returnToDashboard(); return; }
  try { undoCommit(); await flushOutbox(); await finFlushQueue(); } catch (e) { /* offline */ } // deletions still waiting for the undo bar
  let hasPending = false;
  try { hasPending = !!localStorage.getItem('pinn.pendingSync') || !!localStorage.getItem('pinn.outbox') || !!localStorage.getItem(LS_AREAS_PENDING_KEY); } catch (e) { /* ignore */ }
  if (hasPending && !confirm(tk('app.logoutUnsynced'))) return;
  clearAppBadgeNow(); // logged out: no number on the app icon any more
  try { resumeForget(); } catch (e) { /* ignore */ } // the next login starts at the overview
  // After logging out, this device should not receive personal notifications any more
  try { await Promise.race([disablePushOnThisDevice(), new Promise(r => setTimeout(r, 3000))]); } catch (e) { /* ignore */ }
  // device management: end the session of this device on the server
  remoteLogoutDone = true;
  authExpiredHandled = true;
  try {
    await Promise.race([
      apiFetch('/api/pinn/sessions/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'current' }) }),
      new Promise(r => setTimeout(r, 3000)),
    ]);
  } catch (e) { /* ignore */ }
  pb.authStore.clear();
  try {
    ['pinn.cache', 'pinn.pendingSync', 'pinn.outbox', 'pinn.taskCache', 'pinn.icsCache', 'pinn.profileCache', LS_AREAS_KEY, LS_AREAS_PENDING_KEY, LS_SESSION_ONLY].forEach(k => localStorage.removeItem(k));
    sessionStorage.removeItem(SS_SESSION_ALIVE);
    sessionStorage.removeItem(SS_DASH_FOREIGN);
  } catch (e) { /* ignore */ }
  try { if (window.caches) { await caches.delete('pinn-data'); await caches.delete('pinn-daten'); } } catch (e) { /* ignore */ }
  location.reload();
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('login');
