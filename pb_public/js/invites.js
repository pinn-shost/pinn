/* pinn. – Invite a family member with a QR code (js/invites.js, since 2.9.0; server: pb_hooks/pinn-invites.js)
   Classic script, no build step; loaded after js/qrcode.js and before js/login.js uses it.
   - Admin: the window with the code (openInvite), from "New family member" → "Invite with QR code" and from "Manage profile".
   - New member: opening the address of the code (/#invite=<key>) shows the welcome screen instead of the sign-in; after choosing a
     password the person is signed in on this device. The key stands behind the #, so it is never sent with the address. */

const INVITE_RE = /^#invite=([A-Za-z0-9]{32})$/;
function inviteKeyFromUrl() { const m = INVITE_RE.exec(location.hash || ''); return m ? m[1] : ''; }
function inviteClearUrl() { try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { /* ignore */ } }

/* ---------- admin ---------- */
async function openInvite(profileId) {
  const modal = document.getElementById('inviteModal');
  const code = document.getElementById('inviteCode');
  const status = document.getElementById('inviteStatus');
  code.replaceChildren();
  status.textContent = tk('common.loading');
  document.getElementById('inviteName').textContent = '';
  document.getElementById('inviteShareBtn').classList.add('hidden');
  modal.classList.remove('hidden');
  let r;
  try { r = await postJson('/api/pinn/invites/create', { id: profileId }); }
  catch (e) { status.textContent = e.message; return; }
  const url = location.origin + '/#invite=' + r.key;
  code.append(qrSvg(url));
  document.getElementById('inviteName').textContent = r.username;
  status.textContent = tk('invite.valid', { h: r.hours });
  const share = document.getElementById('inviteShareBtn');
  share.classList.remove('hidden');
  share.onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'pinn.', text: tk('invite.shareText', { name: r.username }), url });
      else { await navigator.clipboard.writeText(url); finShowToast(tk('common.copied')); }
    } catch (e) { /* closed without sharing */ }
  };
}
function closeInvite() {
  document.getElementById('inviteModal').classList.add('hidden');
  document.getElementById('inviteCode').replaceChildren(); // the key does not stay in the page
}
document.getElementById('closeInviteBtn').addEventListener('click', closeInvite);
document.getElementById('inviteModal').addEventListener('click', (e) => { if (e.target.id === 'inviteModal') closeInvite(); });
document.getElementById('profileManageInviteBtn').addEventListener('click', () => {
  const p = accountProfiles.find(x => x.id === profileManageId);
  if (!p) return;
  // the old password stops working as soon as the code is used
  if (!confirm(tk('invite.confirmExisting', { name: p.username }))) return;
  closeProfileManageModal();
  openInvite(p.id);
});

/* ---------- the person who was invited ---------- */
async function inviteCall(url, payload) {
  let res;
  try { res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pinn-Api': '2' }, body: JSON.stringify(payload), cache: 'no-store' }); }
  catch (e) { throw new Error(tk('common.noConnectionVpn')); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(serverMessageText(body.error) || tk('common.error')); err.gone = res.status === 404; throw err; }
  return body;
}
// -> true when the person is signed in now, false = go on with the normal sign-in
function showInviteScreen(key) {
  return new Promise(resolve => {
    const screen = document.getElementById('inviteScreen');
    const form = document.getElementById('inviteForm');
    const err = document.getElementById('inviteError');
    const fail = (text) => { err.textContent = text; err.classList.remove('hidden'); };
    const leave = (ok) => { screen.classList.add('hidden'); inviteClearUrl(); resolve(ok); };
    document.getElementById('inviteToLoginBtn').onclick = () => leave(false);
    screen.classList.remove('hidden');
    form.classList.add('hidden');
    err.classList.add('hidden');
    let info = null;
    inviteCall('/api/pinn/invites/open', { key }).then(r => {
      info = r;
      document.getElementById('inviteHello').textContent = tk('invite.hello', { name: r.username });
      document.getElementById('inviteFamily').textContent = r.family;
      form.classList.remove('hidden');
      document.getElementById('invitePassword').focus();
    }).catch(e => fail(e.message));
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const a = document.getElementById('invitePassword').value, b = document.getElementById('invitePasswordRepeat').value;
      err.classList.add('hidden');
      if (a.length < 8) { fail(tk('login.minLength')); return; }
      if (a !== b) { fail(tk('login.passwordsMismatch')); return; }
      const btn = document.getElementById('inviteSubmit');
      btn.disabled = true;
      try {
        const r = await inviteCall('/api/pinn/invites/accept', { key, password: a });
        pb.authStore.save(r.token, r.record);
        rememberFamily(info.family);
        try {
          localStorage.setItem(LS_LAST_FAMILY, info.family);
          localStorage.setItem(lastProfileKey(info.family), info.username);
          localStorage.removeItem(LS_SESSION_ONLY);
          sessionStorage.setItem(SS_SESSION_ALIVE, '1');
        } catch (e) { /* ignore */ }
        document.getElementById('invitePassword').value = '';
        document.getElementById('invitePasswordRepeat').value = '';
        leave(true);
      } catch (e) { fail(e.message); }
      finally { btn.disabled = false; }
    };
  });
}
// a code scanned while pinn. is already open
window.addEventListener('hashchange', () => { if (inviteKeyFromUrl()) location.reload(); });

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('invites');
