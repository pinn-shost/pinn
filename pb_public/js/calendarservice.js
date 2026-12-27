/* pinn. – Google calendars through a service account (js/calendarservice.js, since 2.7.0)
   Part of the app code. Classic script, no build step (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the parts of the window "Add calendar" → Google (js/calendaraccount.js, renderPinnCalSource) that belong to the service
   account: the guide, choosing the key file, sharing a calendar with it and adding it by its address, switching over from the Google
   sign-in, removing it. Server: pinn-calendars.js, pinn-google-service.js (routes /api/pinn/calendar/accounts/service…).
   Status from the server (pinnCalAccounts.google): service { connected, active, email, error, missing: [names] } and signIn { connected,
   account, error }. While linked calendars are not shared with the service account yet, it waits and the sign-in goes on. */
let calServiceOpen = false;     // guide opened although a Google sign-in is connected
let calServiceAddress = '';     // address typed in (survives redrawing)
const CAL_SERVICE_LINKS = {
  project: ['Google Cloud', 'https://console.cloud.google.com/projectcreate'],
  calendarApi: ['Google Calendar API', 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com'],
  caldavApi: ['CalDAV API', 'https://console.cloud.google.com/apis/library/caldav.googleapis.com'],
  accounts: ['Google Cloud → IAM', 'https://console.cloud.google.com/iam-admin/serviceaccounts'],
  calendar: ['Google Calendar', 'https://calendar.google.com/calendar/r/settings'],
};
function calServiceLink(id) {
  const [label, url] = CAL_SERVICE_LINKS[id];
  return `<a href="${url}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} ↗</a>`;
}
function calServiceStep(key, links) {
  return `<li>${escapeHtml(tk(key))}${links.length ? ` <span class="pcs-links">${links.map(calServiceLink).join(' · ')}</span>` : ''}</li>`;
}

// Guide + key file
function calServiceSetupHtml(msg) {
  return `<p>${escapeHtml(tk('calForm.gsvIntro'))}</p>
    <details class="pcs-guide" open><summary>${escapeHtml(tk('calForm.gsvGuide'))}</summary><ol>
      ${calServiceStep('calForm.gsvS1', ['project'])}
      ${calServiceStep('calForm.gsvS2', ['calendarApi', 'caldavApi'])}
      ${calServiceStep('calForm.gsvS3', ['accounts'])}
      ${calServiceStep('calForm.gsvS4', [])}
      ${calServiceStep('calForm.gsvS5', [])}
    </ol></details>
    ${msg}
    <input id="calServiceFile" type="file" accept=".json,application/json" class="hidden" />
    <button type="button" class="pcs-btn" data-gsv="file"${pinnCalSrcBusy ? ' disabled' : ''}>${escapeHtml(tk(pinnCalSrcBusy ? 'calForm.gsvChecking' : 'calForm.gsvFile'))}</button>
    <small class="pcs-gap">${escapeHtml(tk('calForm.gsvOwn'))}</small>`;
}
// The former way: sign-in with an app of one's own at Google (inner = its form)
function calServiceSignInHtml(inner) {
  return `<details class="pcs-guide pcs-other"><summary>${escapeHtml(tk('calForm.gsvOther'))}</summary><p>${escapeHtml(tk('calForm.gsvPersonal'))}</p>${inner}</details>`;
}
// Above the calendar list as soon as there is a sign-in or a service account
function calServiceHeadHtml(st) {
  const sv = st.service || {}, si = st.signIn || {};
  if (!sv.connected) {
    if (calServiceOpen) return `<div class="pcs-box">${calServiceSetupHtml('')}</div>`;
    return `<div class="pcs-box"><p>${escapeHtml(tk('calForm.gsvOffer'))}</p><button type="button" class="pcs-link" data-gsv="open">${escapeHtml(tk('calForm.gsvSwitch'))}</button></div>`;
  }
  const missing = Array.isArray(sv.missing) ? sv.missing : [];
  const busy = pinnCalSrcBusy ? ' disabled' : '';
  // open as long as there is something left to do
  const todo = !sv.active || !(pinnCalExtern.google || []).length;
  return `${!sv.active ? `<div class="pcs-acc"><span>🔑 ${escapeHtml(sv.email)}</span><button type="button" class="pcs-link red" data-gsv="remove">${escapeHtml(tk('common.remove'))}</button></div>` : ''}
    ${sv.error && !sv.active ? `<p class="pcs-err">${escapeHtml(pinnCalServerText(sv.error))}</p>` : ''}
    ${missing.length ? `<p class="pcs-box">${escapeHtml(tk('calForm.gsvWaiting', { names: missing.join(', ') }))}</p>` : ''}
    <details class="pcs-guide"${todo || calServiceAddress ? ' open' : ''}><summary>${escapeHtml(tk('calForm.addTitle'))}</summary><ol>
      <li>${escapeHtml(tk('calForm.gsvShare'))} <span class="pcs-links">${calServiceLink('calendar')}</span>
        <code class="pcs-code">${escapeHtml(sv.email)}</code><button type="button" class="pcs-link" data-gsv="copy">${escapeHtml(tk('common.copy'))}</button></li>
      <li>${escapeHtml(tk('calForm.gsvAddress'))}
        <input id="calServiceAddress" type="email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="name@gmail.com" value="${escapeHtml(calServiceAddress)}" />
        <button type="button" class="pcs-btn" data-gsv="add"${busy}>${escapeHtml(tk(pinnCalSrcBusy ? 'calForm.gsvChecking' : 'calForm.addTitle'))}</button></li>
    </ol></details>
    ${sv.active && si.connected ? `<div class="pcs-acc"><span>${escapeHtml(tk('calForm.gsvSignIn'))}: ${escapeHtml(si.account)}</span><button type="button" class="pcs-link red" data-pcs="disconnect">${escapeHtml(tk('common.logOut'))}</button></div>` : ''}`;
}

function calServiceApply(res, msg) {
  const before = !!(pinnCalAccounts && pinnCalAccounts.google && pinnCalAccounts.google.connected);
  if (res.accounts) pinnCalAccounts = res.accounts;
  if (Array.isArray(res.external)) { pinnCalSetExtern('google', res.external); pinnCalExternErr.google = ''; }
  const sv = (pinnCalAccounts && pinnCalAccounts.google && pinnCalAccounts.google.service) || {};
  pinnCalSrcMsg = res.hint ? pinnCalServerText(res.hint) : msg !== 'switch' ? msg : !sv.active ? '' : tk(before ? 'calForm.gsvSwitched' : 'calForm.gsvAdded'); // still waiting: the box names what is missing
  calServiceOpen = false;
  renderPinnCalAccounts();
}
async function calServiceRun(path, data, done) {
  pinnCalSrcBusy = true;
  pinnCalSrcMsg = '';
  renderPinnCalSource();
  try {
    const res = await postJson('/api/pinn/calendar/accounts/' + path, Object.assign({ origin: location.origin }, data));
    await done(res);
  } catch (err) {
    pinnCalSrcMsg = pinnCalErrorText(err);
  } finally {
    pinnCalSrcBusy = false;
    renderPinnCalSource();
  }
}
async function calServiceSaveFile(file) {
  let text = '';
  try { text = file.size > 10000 ? '' : await file.text(); } catch (e) { text = ''; }
  await calServiceRun('service', { file: text }, res => calServiceApply(res, tk('calForm.gsvSaved')));
}
async function calServiceAdd() {
  const address = calServiceAddress.trim();
  if (!address) { const el = document.getElementById('calServiceAddress'); if (el) el.focus(); return; }
  const waiting = !((pinnCalAccounts.google || {}).service || {}).active;
  await calServiceRun('service/add', { address }, async res => {
    calServiceAddress = '';
    calServiceApply(res, waiting ? 'switch' : tk('calForm.gsvAdded'));
    if (waiting) await pinnCalAfterChange({});
  });
}
async function calServiceRemove() {
  const st = (pinnCalAccounts && pinnCalAccounts.google) || {};
  const n = (st.signIn || {}).connected ? 0 : pinnCals.filter(c => c.mine && c.source === 'google').length;
  if (!confirm(tk('calForm.gsvConfirmRemove') + (n ? ' ' + tk('calForm.signOutCalendars', { n, source: 'Google' }) : ''))) return;
  await calServiceRun('service/remove', {}, async res => {
    pinnCalAccounts = res.accounts || null;
    pinnCalExtern.google = null;
    pinnCalSel.google = {};
    pinnCalSelOrig.google = {};
    renderPinnCalAccounts();
    await pinnCalAfterChange(res);
  });
  pinnCalEnsureExtern();
}

document.getElementById('pinnCalSourceBody').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-gsv]');
  if (!b || b.disabled) return;
  const act = b.dataset.gsv;
  if (act === 'open') { calServiceOpen = true; renderPinnCalSource(); }
  else if (act === 'file') document.getElementById('calServiceFile').click();
  else if (act === 'add') calServiceAdd();
  else if (act === 'remove') calServiceRemove();
  else if (act === 'copy') {
    const text = ((pinnCalAccounts.google || {}).service || {}).email || '';
    const done = () => { b.textContent = tk('common.copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => famCopyFallback(text, done));
    else famCopyFallback(text, done);
  }
});
document.getElementById('pinnCalSourceBody').addEventListener('change', (ev) => {
  if (ev.target.id === 'calServiceFile' && ev.target.files && ev.target.files[0]) calServiceSaveFile(ev.target.files[0]);
});
document.getElementById('pinnCalSourceBody').addEventListener('input', (ev) => {
  if (ev.target.id === 'calServiceAddress') calServiceAddress = ev.target.value;
});
document.getElementById('pinnCalSourceBody').addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target.id === 'calServiceAddress') { ev.preventDefault(); ev.target.blur(); calServiceAdd(); }
});
// Former family connection (Settings → Calendar → Edit): on to the window with the service account
document.getElementById('googleServiceBtn').addEventListener('click', () => {
  document.getElementById('appleCalendarModal').classList.add('hidden');
  calServiceOpen = true;
  openPinnCalModal(null, { source: 'google', service: true });
});

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('calendarservice');
