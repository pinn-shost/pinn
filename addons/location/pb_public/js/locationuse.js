/* pinn. add-on "location" – may other add-ons use my location? (js/locationuse.js, since add-on 2.1.0, needs pinn. 2.8.0)
   Classic script, loaded by pinn. before js/location.js. Prefix lu… (functions), texts loc.use.*.

   - Section "Location for add-ons" in Settings → Family → Location (js/locationsettings.js): one switch per add-on with the permission "location", only for the person
     themselves. Children see what their parents have chosen. Below it (admins): children and trackers.
   - The question "… would like to use your location": once per device for every add-on that is not answered yet, one after the other.
     Closing it without an answer means no – it can be answered in the settings at any time.
   The rules live on the server (pb_hooks/pinn-location-use.js); the data come with the status of the locations (addonUse). */

const LS_LU_ASKED = 'pinn.location.useAsked'; // { "<profile>:<add-on>:<kind>": 1 } – shown on this device
let luTimer = 0;
let luBusy = false;

function luData() { const u = famStatus && famStatus.addonUse; return u && Array.isArray(u.addons) && u.addons.length ? u : null; }
function luAddon(id) { const d = luData(); return (d && d.addons.find(a => a.id === id)) || null; }
// "Garden by Someone": the author is always named for add-ons that are not from pinn.
function luName(a) {
  const n = a.name || {};
  const name = n[PINN_I18N.language.code] || n.en || n.de || a.id;
  return a.author ? name + ' by ' + a.author : name;
}
function luFacts(a) {
  return [tk(a.personal ? 'loc.use.personal' : 'loc.use.shared'), a.network ? tk('loc.use.network') : ''].filter(Boolean).join(' ');
}

/* ---------- Section in the settings ---------- */
const LU_RULE = { off: 'loc.use.rule.off', on: 'loc.use.rule.on', self: 'loc.use.rule.self' };
function luHtml(d) {
  const mine = d.mine && d.mine.items.length ? d.mine : null;
  const manage = Array.isArray(d.manage) ? d.manage : [];
  if (!mine && !manage.length && !isCurrentUserAdmin()) return '';
  const rows = mine ? mine.items.map(it => {
    const a = luAddon(it.addon);
    if (!a) return '';
    return `<label class="fz-check"${it.own ? '' : ' style="cursor:default"'}><input type="checkbox" data-luown="${famAttr(a.id)}"${it.answer === 'yes' ? ' checked' : ''}${it.own ? '' : ' disabled'} />
      <span>${escapeHtml(a.icon)} ${escapeHtml(luName(a))}<span class="block text-[11px] text-ink/45">${escapeHtml((it.own ? '' : tk('loc.use.byParents') + ' ') + luFacts(a))}</span></span></label>`;
  }).join('') : '';
  const RULES = { child: ['off', 'on', 'self'], tracker: ['off', 'on'] };
  const people = manage.map(p => {
    const m = memberById(p.memberId);
    const sel = p.items.map(it => {
      const a = luAddon(it.addon);
      if (!a) return '';
      return `<div class="flex items-center justify-between gap-2 mt-1.5">
        <span class="text-xs min-w-0 truncate">${escapeHtml(a.icon)} ${escapeHtml(luName(a))}</span>
        <select class="fam-sel" style="max-width:55%" data-lurule="${famAttr(a.id)}" data-who="${famAttr(p.who)}" aria-label="${famAttr(luName(a))}">${
          RULES[p.kind === 'child' ? 'child' : 'tracker'].map(r => `<option value="${r}"${it.rule === r ? ' selected' : ''}>${escapeHtml(tk(LU_RULE[r]))}</option>`).join('')}</select>
      </div>`;
    }).join('');
    return `<div class="mt-3"><div class="text-sm font-medium">${escapeHtml(p.kind === 'child' && m ? memberLabel(m) : p.name || (m ? memberLabel(m) : ''))}</div>${sel}</div>`;
  }).join('');
  return `<h4 class="set-sub-title">${tk('loc.use.title')}</h4>
    ${mine ? `<p class="text-xs text-ink/55 mb-2">${tk('loc.use.intro')}</p>${rows}<p class="text-[11px] text-ink/45">${tk('loc.use.trust')}</p>` : ''}
    ${people || isCurrentUserAdmin() ? `<div class="text-sm font-semibold${mine ? ' mt-4' : ''}">${tk('loc.use.manage')}</div><p class="text-xs text-ink/55">${tk('loc.use.manageIntro')} ${tk('loc.use.whoIsChild')}</p>${people}` : ''}`;
}
async function luSave(payload) {
  if (luBusy) return false;
  luBusy = true;
  try {
    await famPost('addon-use', payload);
    finShowToast(tk('common.saved'));
    return true;
  } catch (e) {
    finShowToast(e.message, true);
    return false;
  } finally {
    luBusy = false;
    await famLoadStatus();
    locSetRefresh(true);
  }
}
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t || !t.dataset || !t.closest('#locSettings')) return;
  if (t.dataset.luown) luSave({ addon: t.dataset.luown, allow: !!t.checked });
  else if (t.dataset.lurule) luSave({ addon: t.dataset.lurule, who: t.dataset.who, rule: t.value });
});

/* ---------- Question ---------- */
function luAsked() { try { return JSON.parse(localStorage.getItem(LS_LU_ASKED) || '{}') || {}; } catch (e) { return {}; } }
function luAskKey(a) { return ((currentUser() && currentUser().id) || '') + ':' + a.id + ':' + (a.personal ? 'personal' : 'family') + ':' + (a.author || ''); }
function luRemember(a) { const all = luAsked(); all[luAskKey(a)] = 1; try { localStorage.setItem(LS_LU_ASKED, JSON.stringify(all)); } catch (e) { /* asked again next time */ } }
function luNext() {
  const d = luData();
  if (!d || !d.mine) return null;
  const asked = luAsked();
  const it = d.mine.items.find(x => { const a = x.ask && luAddon(x.addon); return a && !asked[luAskKey(a)]; });
  return it ? luAddon(it.addon) : null;
}
// Never over another window, not while typing and not on the profile selection of a dashboard
function luFree() {
  if (document.hidden || isTypingField(document.activeElement) || !window.pinnAddon.ready()) return false;
  return !Array.from(document.querySelectorAll('.fixed.inset-0, #sosOverlay, #hwOverlay, #abOverlay, #hlpTour, #hlpOverlay, .km-root')).some(x => !x.classList.contains('hidden') && x.getClientRects().length);
}
function luAskSoon() {
  if (luTimer || !luNext()) return;
  luTimer = setTimeout(() => {
    luTimer = 0;
    const a = luNext();
    if (!a) return;
    if (luFree()) luAsk(a); else luAskSoon();
  }, 4000);
}
function luAsk(a) {
  luRemember(a);
  famOpenModal(`
    <div class="text-3xl mb-2" aria-hidden="true">📍</div>
    <h3 class="font-head text-lg mb-2">${escapeHtml(tk('loc.use.ask', { name: luName(a) }))}</h3>
    <p class="text-sm mb-2">${escapeHtml(luFacts(a))}</p>
    <p class="text-xs text-ink/55 mb-4">${tk('loc.use.trust')} ${tk('loc.use.later')}</p>
    <div class="flex flex-wrap justify-end gap-2">
      <button type="button" class="px-4 py-2 rounded-lg border border-ink/15 text-sm font-medium" data-luanswer="0">${tk('loc.use.deny')}</button>
      <button type="button" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium" data-luanswer="1">${tk('loc.use.allow')}</button>
    </div>`, (body) => {
    body.querySelectorAll('[data-luanswer]').forEach(b => b.addEventListener('click', async () => {
      famCloseModal();
      await luSave({ addon: a.id, allow: b.dataset.luanswer === '1' });
      luAskSoon();
    }));
  });
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('locationuse');
