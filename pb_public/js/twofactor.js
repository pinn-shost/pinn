/* pinn. – Two-factor sign-in (js/twofactor.js, since 2.10.0; server: pb_hooks/pinn-twofactor.js)
   Classic script, no build step; loaded before js/login.js.
   - Sign-in: tfaAskAtLogin(payload) asks for the code after the right password (js/loginscreen.js).
   - Settings → Logged in as → "Two-factor sign-in" (also on the screen of the main admin): the window openTwoFactor() with the steps
     off → password → QR code and first code → backup codes, or on → new backup codes / switch off.
   - Admins: switch it off for somebody who lost the phone (tfaAdminButton in "Manage profile", the family list of the main admin).
   Everything is written with textContent, nothing from the server becomes HTML. */

/* ---------- sign-in ---------- */
// -> true = signed in, false = cancelled
function tfaAskAtLogin(payload) {
  return new Promise(resolve => {
    const form = document.getElementById('loginCodeForm'), before = document.getElementById('loginForm');
    const input = document.getElementById('loginCode'), err = document.getElementById('loginCodeError'), btn = document.getElementById('loginCodeSubmit');
    const others = ['loginToggleCreateBtn', 'loginMainAdminBtn', 'loginSetupHint'].map(id => document.getElementById(id)).filter(el => !el.classList.contains('hidden'));
    const finish = ok => {
      form.classList.add('hidden');
      before.classList.remove('hidden');
      others.forEach(el => el.classList.remove('hidden'));
      input.value = '';
      resolve(ok);
    };
    others.forEach(el => el.classList.add('hidden'));
    before.classList.add('hidden');
    form.classList.remove('hidden');
    err.classList.add('hidden');
    input.value = '';
    input.focus();
    document.getElementById('loginCodeCancel').onclick = () => finish(false);
    form.onsubmit = async ev => {
      ev.preventDefault();
      if (!input.value.trim() || btn.disabled) return;
      btn.disabled = true;
      err.classList.add('hidden');
      try {
        await loginRequest({ ...payload, code: input.value, trust: document.getElementById('loginCodeTrust').checked });
        finish(true);
      } catch (e) {
        err.textContent = e.message;
        err.classList.remove('hidden');
        input.select();
      } finally { btn.disabled = false; }
    };
  });
}

/* ---------- window in the settings ---------- */
let tfaStatus = null; // last answer of the server { on, since, codesLeft, profiles? }
async function tfaLoad() {
  try {
    const res = await apiFetch('/api/pinn/two-factor', { cache: 'no-store' });
    tfaStatus = res.ok ? await res.json() : null;
  } catch (e) { tfaStatus = null; }
  return tfaStatus;
}
function tfaEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function tfaShow(...els) {
  document.getElementById('twoFactorStatus').textContent = '';
  document.getElementById('twoFactorBody').replaceChildren(...els);
}
function tfaButton(text, main, run) {
  const b = tfaEl('button', main ? 'w-full px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90 transition'
    : 'w-full px-3 py-2 rounded-lg border border-ink/15 text-sm text-ink/60 hover:text-pine hover:border-pine transition', text);
  b.type = 'button';
  b.addEventListener('click', async () => {
    const status = document.getElementById('twoFactorStatus');
    status.textContent = '';
    b.disabled = true;
    try { await run(); } catch (e) { status.textContent = e.message; } finally { b.disabled = false; }
  });
  return b;
}
function tfaInput(label, type) {
  const i = tfaEl('input', 'w-full rounded-lg border border-ink/15 px-3 py-2 text-sm');
  i.type = type;
  i.placeholder = label;
  i.setAttribute('aria-label', label);
  i.autocomplete = type === 'password' ? 'current-password' : 'one-time-code';
  if (type !== 'password') { i.maxLength = 12; i.autocapitalize = 'none'; i.spellcheck = false; }
  return i;
}
function tfaEnter(input, button) { input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); button.click(); } }); }
const tfaHint = text => tfaEl('p', 'text-xs text-ink/50', text);

async function openTwoFactor() {
  tfaShow(tfaHint(tk('common.loading')));
  pinnModalToTop('twoFactorModal').classList.remove('hidden');
  await tfaLoad();
  if (!tfaStatus) { tfaShow(tfaHint(tk('common.noConnection'))); return; }
  if (tfaStatus.on) tfaViewOn(); else tfaViewOff();
}
function closeTwoFactor() {
  document.getElementById('twoFactorModal').classList.add('hidden');
  tfaShow(); // key and backup codes do not stay in the page
}
function tfaViewOff() {
  const pw = tfaInput(tk('account.password.current'), 'password');
  const go = tfaButton(tk('tfa.setUp'), true, async () => {
    if (!pw.value) { pw.focus(); return; }
    tfaViewScan(await postJson('/api/pinn/two-factor/start', { password: pw.value }));
  });
  tfaEnter(pw, go);
  tfaShow(tfaEl('p', 'text-ink/70', tk('tfa.intro')), pw, go);
}
function tfaViewScan(setup) {
  const qr = tfaEl('div', 'mx-auto bg-white rounded-xl p-1');
  qr.style.width = '190px';
  qr.appendChild(qrSvg(setup.link));
  const open = tfaEl('a', 'text-center text-pine underline', tk('tfa.openApp'));
  if (/^otpauth:\/\/totp\//.test(setup.link)) open.href = setup.link;
  const key = tfaEl('code', 'block text-center text-xs break-all select-all', setup.secret.replace(/(.{4})(?=.)/g, '$1 '));
  key.setAttribute('data-no-i18n', '');
  const code = tfaInput(tk('tfa.codeLabel'), 'text');
  code.inputMode = 'numeric';
  const go = tfaButton(tk('tfa.turnOn'), true, async () => {
    if (!code.value.trim()) { code.focus(); return; }
    tfaViewCodes((await postJson('/api/pinn/two-factor/confirm', { code: code.value })).codes);
  });
  tfaEnter(code, go);
  tfaShow(tfaEl('p', 'text-ink/70', tk('tfa.scan')), qr, open, tfaHint(tk('tfa.manual')), key, code, go);
}
function tfaViewCodes(codes) {
  const list = tfaEl('div', 'grid grid-cols-2 gap-2 text-center rounded-xl border border-ink/10 p-3');
  list.setAttribute('data-no-i18n', '');
  codes.forEach(c => list.appendChild(tfaEl('code', 'text-sm select-all', c)));
  const copy = tfaButton(tk('common.copy'), false, async () => {
    try { await navigator.clipboard.writeText(codes.join('\n')); } catch (e) {
      // no clipboard without https: select the codes, so they can be copied by hand
      getSelection().selectAllChildren(list);
      return;
    }
    copy.textContent = tk('common.copied');
  });
  tfaShow(tfaEl('p', 'text-pine font-medium', tk('tfa.isOn')), tfaEl('p', 'font-medium', tk('tfa.codesTitle')), tfaHint(tk('tfa.codesHint')), list, copy,
    tfaButton(tk('common.done'), true, async () => closeTwoFactor()));
}
function tfaViewOn() {
  const code = tfaInput(tk('tfa.anyCode'), 'text');
  const need = run => async () => { if (!code.value.trim()) { code.focus(); return; } await run(); };
  tfaShow(tfaEl('p', 'text-pine font-medium', tk('tfa.isOn')), tfaHint(tk('tfa.codesLeft', { n: tfaStatus.codesLeft })), code,
    tfaButton(tk('tfa.newCodes'), false, need(async () => tfaViewCodes((await postJson('/api/pinn/two-factor/codes', { code: code.value })).codes))),
    tfaButton(tk('tfa.turnOff'), false, need(async () => {
      await postJson('/api/pinn/two-factor/off', { code: code.value });
      tfaShow(tfaEl('p', 'text-ink/70', tk('tfa.nowOff')));
    })),
    tfaHint(tk(isCurrentUserMainAdmin() ? 'tfa.lostMain' : 'tfa.lost')));
}
document.getElementById('openTwoFactorBtn').addEventListener('click', openTwoFactor);
document.getElementById('twoFactorClose').addEventListener('click', closeTwoFactor);

/* ---------- admins: switch it off for somebody else ---------- */
function tfaAdminButton(btn, profile) {
  btn.classList.add('hidden');
  const me = currentUser();
  if (!me || profile.id === me.id || profile.role === 'guest') return;
  tfaLoad().then(s => { if (profileManageId === profile.id) btn.classList.toggle('hidden', !(s && s.profiles && s.profiles[profile.id])); });
  btn.onclick = async () => {
    if (!confirm(tk('tfa.adminOffConfirm', { name: profile.username }))) return;
    if (await profileManageCall('/api/pinn/two-factor/off-for', { id: profile.id }, tk('tfa.nowOff'))) btn.classList.add('hidden');
  };
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('twofactor');
