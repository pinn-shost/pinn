/* pinn. add-on "Contacts" (js/contactsform.js, add-on "contacts" 1.0.0 – pinn. 2.4.0)
   Classic script, loaded by pinn. after the start before js/contacts.js (which holds the data and the helpers ctcEsc, ctcT …).
   - ctcFormOpen(contact | null): the form. It starts small (name, one number); everything else comes with "+ Add field". Lists (numbers,
     addresses …) may have any number of entries, each with a label (choice or own text), one marked as the preferred one.
   - ctcDoublesOpen(): possible doubles, one pair after the other: put together (asking about contradictions) or keep apart. */

const CTC_LABELS = {
  phones: ['mobile', 'home', 'work', 'fax', 'emergency', 'other'], emails: ['home', 'work', 'other'], addresses: ['home', 'work', 'holiday', 'billing', 'other'],
  urls: ['home', 'work', 'other'], dates: ['anniversary', 'nameday', 'other'], relations: ['partner', 'child', 'parent', 'sibling', 'other'],
};
const CTC_ADDR = ['street', 'extra', 'zip', 'city', 'region', 'country'];
let ctcF = null;   // { c: contact it started from | null, d: state in the form, open: { field: true }, photo: undefined | data URL | '' }

function ctcBlank() { return { name: {}, nick: '', company: '', department: '', job: '', birthday: '', note: '', phones: [], emails: [], addresses: [], urls: [], dates: [], relations: [], groups: [], allergies: [], member: '', fav: false }; }
function ctcFormOpen(c) {
  if (!ctcCanEdit()) return;
  const d = Object.assign(ctcBlank(), c ? JSON.parse(JSON.stringify(c)) : {});
  // a source may only know the complete name: show it in the first field
  if (d.name.full && !d.name.first && !d.name.last) { d.name.first = d.name.full; delete d.name.full; }
  if (!d.phones.length) d.phones.push({ v: '', label: 'mobile' });
  ctcF = { c, d, open: {}, photo: undefined, key: newRecordId() };
  fzOpenModal('<div class="ct-form" id="ctForm"></div>', () => ctcFormDraw());
}
function ctcFormDraw(focusId) {
  const box = document.getElementById('ctForm');
  if (!box || !ctcF) return;
  const d = ctcF.d, open = ctcF.open;
  const input = (path, label, val, max, extra) => `<div class="fz-field"><label class="fz-lbl" for="ctf_${path}">${label}</label><input id="ctf_${path}" class="fz-in" data-p="${path}" autocomplete="off" maxlength="${max || 120}" value="${ctcEsc(val)}"${extra || ''}></div>`;
  const F = (k) => ctcT('contacts.f.' + k);
  const x = (list, i) => `<button type="button" class="ct-round" data-f="rm" data-l="${list}" data-i="${i}" aria-label="${ctcT('common.remove')}" title="${ctcT('common.remove')}">×</button>`;
  const label = (list, i, it) => `<select class="fz-in ct-lab" data-p="${list}.${i}.label" aria-label="${F('label')}"><option value=""${!it.label ? ' selected' : ''}>–</option>${CTC_LABELS[list].map(l => `<option value="${l}"${it.label === l ? ' selected' : ''}>${ctcT('contacts.label.' + list + '.' + l)}</option>`).join('')}<option value="custom"${it.label === 'custom' ? ' selected' : ''}>${ctcT('contacts.label.custom')}</option></select>${it.label === 'custom' ? `<input class="fz-in ct-lab" id="ctf_${list}_${i}_text" data-p="${list}.${i}.text" maxlength="60" autocomplete="off" placeholder="${ctcT('contacts.label.customPh')}" value="${ctcEsc(it.text || '')}">` : ''}`;
  const star = (list, i, it) => (d[list].length > 1 ? `<button type="button" class="ct-round${it.pref ? ' is-fav' : ''}" data-f="pref" data-l="${list}" data-i="${i}" aria-pressed="${!!it.pref}" aria-label="${F('pref')}" title="${F('pref')}">${it.pref ? '★' : '☆'}</button>` : '');
  const simple = (list, type) => d[list].map((it, i) => `<div class="ct-frow">${label(list, i, it)}<input id="ctf_${list}_${i}" class="fz-in ct-grow" data-p="${list}.${i}.v" type="${type}" autocomplete="off" maxlength="${list === 'urls' ? 500 : 160}" aria-label="${F(list)}" value="${ctcEsc(it.v)}">${star(list, i, it)}${x(list, i)}</div>`).join('');
  const people = [...members.map(m => memberLabelRaw(m)), ...ctcList().filter(c => !ctcF.c || c.id !== ctcF.c.id).map(c => c.display)];
  const block = (list, html) => (d[list].length ? `<div class="ct-fblock"><div class="fz-lbl">${F(list)}</div>${html}</div>` : '');
  const has = {
    nick: d.nick, company: d.company || d.department || d.job, birthday: d.birthday, note: d.note, more: d.name.prefix || d.name.middle || d.name.suffix,
    allergies: d.allergies.length, groups: d.groups.length, member: d.member,
  };
  const show = (k) => !!(has[k] || open[k]);
  const photo = ctcF.photo !== undefined ? ctcF.photo : ctcF.c && ctcF.c.photo ? ctcPhotos[ctcF.c.id + ctcF.c.photo] || '' : '';
  const adds = [['phones', 1], ['emails', 1], ['addresses', 1], ['birthday'], ['allergies'], ['groups'], ['company'], ['nick'], ['relations', 1], ['dates', 1], ['urls', 1], ['note'], ['more'], ['member']].filter(a => a[1] || !show(a[0]));
  box.innerHTML = `<h3 class="font-head text-lg mb-3">${ctcT(ctcF.c ? 'contacts.form.edit' : 'contacts.new')}</h3>
    <div class="ct-fhead"><label class="ct-fphoto" title="${F('photo')}">${/^data:image\//.test(photo) ? `<img src="${ctcEsc(photo)}" alt="">` : '<span>📷</span>'}<input type="file" accept="image/*" id="ctfPhoto" class="hidden" aria-label="${F('photo')}"></label>
      <div class="ct-grow">${input('name.first', F('first'), d.name.first, 80)}${input('name.last', F('last'), d.name.last, 80)}</div></div>
    ${photo ? `<button type="button" class="ct-link" data-f="nophoto">${F('noPhoto')}</button>` : ''}
    ${show('more') ? `<div class="ct-f3">${input('name.prefix', F('prefix'), d.name.prefix, 40)}${input('name.middle', F('middle'), d.name.middle, 80)}${input('name.suffix', F('suffix'), d.name.suffix, 40)}</div>` : ''}
    ${show('nick') ? input('nick', F('nick'), d.nick, 80) : ''}
    ${show('company') ? `<div class="ct-f3">${input('company', F('company'), d.company)}${input('department', F('department'), d.department)}${input('job', F('job'), d.job)}</div>` : ''}
    ${block('phones', simple('phones', 'tel') + (d.phones.some(x => x.label === 'emergency') ? `<p class="ct-hint">🆘 ${ctcT('contacts.form.emergency')}</p>` : ''))}${block('emails', simple('emails', 'email'))}
    ${block('addresses', d.addresses.map((a, i) => `<div class="ct-faddr"><div class="ct-frow">${label('addresses', i, a)}<span class="ct-grow"></span>${star('addresses', i, a)}${x('addresses', i)}</div><div class="ct-f2">${CTC_ADDR.map(k => `<input id="ctf_addresses_${i}_${k}" class="fz-in" data-p="addresses.${i}.${k}" maxlength="200" autocomplete="off" placeholder="${F(k)}" aria-label="${F(k)}" value="${ctcEsc(a[k] || '')}">`).join('')}</div></div>`).join(''))}
    ${show('birthday') ? `<div class="ct-fblock"><div class="fz-lbl">${ctcT('contacts.birthday')}</div><div class="ct-frow">${ctcDateIn('birthday', d.birthday)}</div></div>` : ''}
    ${show('allergies') ? `<div class="ct-fblock"><label class="fz-lbl" for="ctf_allergies">${ctcT('contacts.allergies')}</label><input id="ctf_allergies" class="fz-in" data-p="allergies" autocomplete="off" maxlength="500" placeholder="${F('allergiesPh')}" value="${ctcEsc(d.allergies.join(', '))}"></div>` : ''}
    ${show('groups') ? `<div class="ct-fblock"><label class="fz-lbl" for="ctf_groups">${ctcT('contacts.groups')}</label><input id="ctf_groups" class="fz-in" data-p="groups" autocomplete="off" maxlength="500" placeholder="${F('groupsPh')}" value="${ctcEsc(d.groups.join(', '))}"><div class="ct-chips">${[...new Set(ctcList().flatMap(c => c.groups || []))].filter(g => !d.groups.includes(g)).slice(0, 12).map(g => `<button type="button" class="ls-pick" data-f="group" data-v="${ctcEsc(g)}">+ ${ctcEsc(g)}</button>`).join('')}</div></div>` : ''}
    ${block('relations', d.relations.map((it, i) => `<div class="ct-frow">${label('relations', i, it)}<input id="ctf_relations_${i}" class="fz-in ct-grow" data-p="relations.${i}.v" list="ctPeople" autocomplete="off" maxlength="120" aria-label="${F('relations')}" value="${ctcEsc(it.v)}">${x('relations', i)}</div>`).join('') + `<datalist id="ctPeople">${[...new Set(people)].map(n => `<option value="${ctcEsc(n)}"></option>`).join('')}</datalist>`)}
    ${block('dates', d.dates.map((it, i) => `<div class="ct-frow">${label('dates', i, it)}${ctcDateIn('dates.' + i + '.v', it.v)}${x('dates', i)}</div>`).join(''))}
    ${block('urls', simple('urls', 'text'))}
    ${show('member') ? fzSel('ctf_member', tk('contacts.f.member'), fzMemberOptions(), d.member) : ''}
    ${show('note') ? `<div class="ct-fblock"><label class="fz-lbl" for="ctf_note">${ctcT('contacts.note')}</label><textarea id="ctf_note" class="fz-in" data-p="note" rows="4" maxlength="4000">${ctcEsc(d.note)}</textarea></div>` : ''}
    <div class="ct-fblock"><div class="fz-lbl">${F('add')}</div><div class="ct-chips is-wrap">${adds.map(a => `<button type="button" class="ls-pick" data-f="add" data-k="${a[0]}">+ ${a[0] === 'birthday' || a[0] === 'allergies' || a[0] === 'groups' || a[0] === 'note' ? ctcT('contacts.' + a[0]) : F(a[0])}</button>`).join('')}</div></div>
    ${ctcFormOut()}<p id="ctfErr" class="ct-err hidden"></p><div class="ct-foot"><button type="button" class="ct-btn" data-f="cancel">${ctcT('common.cancel')}</button><button type="button" class="ct-btn is-main" data-f="save">${ctcT('common.save')}</button></div>`;
  if (!box.dataset.wired) {
    box.dataset.wired = '1';
    box.addEventListener('input', ctcFormInput);
    box.addEventListener('change', ctcFormInput);
    box.addEventListener('click', ctcFormClick);
  }
  const f = focusId && document.getElementById(focusId);
  if (f) f.focus();
}
// Day, month and an optional year – many birthdays are known without it
function ctcDateIn(path, v) {
  const m = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(v || '') || [], id = 'ctf_' + path.replace(/\./g, '_');
  return `<span class="ct-date" data-date="${path}"><input id="${id}" class="fz-in" inputmode="numeric" maxlength="2" data-d="d" autocomplete="off" placeholder="${ctcT('contacts.f.day')}" aria-label="${ctcT('contacts.f.day')}" value="${m[3] ? Number(m[3]) : ''}"><select class="fz-in" data-d="m" aria-label="${ctcT('contacts.f.month')}"><option value="">${ctcT('contacts.f.month')}</option>${Array.from({ length: 12 }, (x, i) => `<option value="${i + 1}"${Number(m[2]) === i + 1 ? ' selected' : ''}>${ctcEsc(fzMonthName(i))}</option>`).join('')}</select><input class="fz-in" inputmode="numeric" maxlength="4" data-d="y" autocomplete="off" placeholder="${ctcT('contacts.f.year')}" aria-label="${ctcT('contacts.f.year')}" value="${m[1] && m[1] !== '-' ? m[1] : ''}"></span>`;
}
// Where a change goes besides pinn.: said before saving, with the choice to keep it inside
function ctcFormOut() {
  const b = ctcData && ctcData.book, out = ctcF.c ? ctcF.c.out || [] : (ctcData && ctcData.outNew) || [];
  const book = b ? `<p class="ct-hint">${ctcT('contacts.form.book', { name: ctcBookName(b) })}</p>` : '';
  if (!out.length) return book ? `<div class="ct-fblock ct-fout">${book}</div>` : '';
  if (!ctcF.c || b) return `<div class="ct-fblock ct-fout">${book}<p class="ct-hint">✍️ ${ctcT('contacts.form.outNew', { name: ctcOutNames(out) })}</p></div>`;
  const row = (v, text) => `<label class="ct-check"><input type="radio" name="ctfOut" value="${v}"${(ctcF.only ? 'only' : 'all') === v ? ' checked' : ''}><span>${text}</span></label>`;
  return `<div class="ct-fblock ct-fout">${row('all', ctcT('contacts.form.outAll', { name: ctcOutNames(out) }))}${row('only', ctcT('contacts.form.outOnly'))}</div>`;
}
function ctcSet(path, val) {
  const p = path.split('.'), last = p.pop();
  let o = ctcF.d;
  p.forEach(k => { o = o[k]; });
  if (o) o[last] = val;
}
function ctcFormInput(e) {
  const t = e.target;
  if (!ctcF) return;
  if (t.id === 'ctfPhoto') { if (e.type === 'change' && t.files[0]) ctcFormPhoto(t.files[0]); return; }
  if (t.name === 'ctfOut') { ctcF.only = t.value === 'only'; return; }
  if (t.id === 'ctf_member') { ctcF.d.member = t.value; return; }
  const dt = t.closest('[data-date]');
  if (dt) {
    const g = (k) => dt.querySelector('[data-d="' + k + '"]').value.trim(), day = Number(g('d')), mon = Number(g('m')), y = g('y');
    const ok = day >= 1 && mon >= 1 && day <= new Date(2000, mon, 0).getDate() && (!y || /^(1[6-9]|20)\d\d$/.test(y));
    dt.dataset.bad = ok || (!g('d') && !mon && !y) ? '' : '1';
    ctcSet(dt.dataset.date, ok ? (y || '-') + '-' + String(mon).padStart(2, '0') + '-' + String(day).padStart(2, '0') : '');
    return;
  }
  const p = t.dataset.p;
  if (!p) return;
  if (p === 'allergies' || p === 'groups') { ctcF.d[p] = t.value.split(/[,;\n]/).map(s => s.trim()).filter((s, i, a) => s && a.indexOf(s) === i); return; }
  ctcSet(p, t.value);
  if (/\.label$/.test(p) && e.type === 'change') { const [l, i] = p.split('.'); ctcFormDraw(t.value === 'custom' ? `ctf_${l}_${i}_text` : ''); }
}
async function ctcFormPhoto(file) {
  const url = URL.createObjectURL(file);
  try { ctcF.photo = await ctcShrink(url, 320); ctcFormDraw(); } catch (e) { ctcFormErr(tk('contacts.err.photo')); } finally { URL.revokeObjectURL(url); }
}
function ctcFormErr(text) { const el = document.getElementById('ctfErr'); if (!el) return; el.textContent = text; el.classList.toggle('hidden', !text); if (text) el.scrollIntoView({ block: 'nearest' }); }
async function ctcFormClick(e) {
  const b = e.target.closest('[data-f]');
  if (!b || !ctcF) return;
  const d = ctcF.d, l = b.dataset.l, i = Number(b.dataset.i), k = b.dataset.k;
  switch (b.dataset.f) {
    case 'rm': d[l].splice(i, 1); ctcFormDraw(); break;
    case 'pref': { const on = !d[l][i].pref; d[l].forEach(x => { delete x.pref; }); if (on) d[l][i].pref = true; ctcFormDraw(); break; }
    case 'group': d.groups.push(b.dataset.v); ctcFormDraw(); break;
    case 'nophoto': ctcF.photo = ''; ctcFormDraw(); break;
    case 'add':
      if (Array.isArray(d[k]) && CTC_LABELS[k]) { d[k].push(k === 'addresses' ? { street: '', label: 'home' } : { v: '', label: k === 'phones' ? 'mobile' : CTC_LABELS[k][0] }); ctcFormDraw('ctf_' + k + '_' + (d[k].length - 1) + (k === 'addresses' ? '_street' : '')); } else { ctcF.open[k] = true; ctcFormDraw('ctf_' + (k === 'more' ? 'name.prefix' : k)); }
      break;
    case 'cancel': attemptCloseModal('fzModal', fzCloseModal); break;
    case 'save': await ctcFormSave(b); break;
  }
}
async function ctcFormSave(btn) {
  const box = document.getElementById('ctForm'), c = ctcF.c, d = JSON.parse(JSON.stringify(ctcF.d));
  if (box.querySelector('[data-date][data-bad="1"]')) { ctcFormErr(tk('contacts.err.date')); return; }
  // the complete name of a source only fits as long as its parts are unchanged
  if (c && c.name && c.name.full && c.name.full === d.name.first && !d.name.last && !c.name.first) d.name = Object.assign({}, c.name);
  ['phones', 'emails', 'urls', 'dates', 'relations'].forEach(k => { d[k] = d[k].filter(x => String(x.v || '').trim()); });
  d.addresses = d.addresses.filter(a => CTC_ADDR.some(k => String(a[k] || '').trim()));
  d.relations.forEach(x => {
    // the name of a member or a contact becomes a link to it
    const m = members.find(y => memberLabelRaw(y) === x.v.trim()), o = m ? null : ctcList().find(y => y.display === x.v.trim() && (!c || y.id !== c.id));
    delete x.memberId; delete x.contactId;
    if (m) x.memberId = m.id; else if (o && !o.waiting) x.contactId = o.id;
  });
  if (![d.name.first, d.name.last, d.name.full, d.nick, d.company].some(x => String(x || '').trim()) && !d.phones.length && !d.emails.length) { ctcFormErr(tk('contacts.err.no_name')); return; }
  const body = { data: d };
  if (c && !(c.waiting && ctcQueue.some(q => q.id === c.id && !q.body.id))) { body.id = c.id; body.base = c; } else body.key = c ? c.id : ctcF.key;
  if (ctcF.photo !== undefined) body.photo = ctcF.photo;
  if (ctcF.only) body.only = true;
  btn.disabled = true;
  try {
    const id = await ctcChange('save', body);
    ctcF = null;
    fzCloseModal();
    ctcSel = id;
    ctcRender();
    loadBirthdays(true);
  } catch (e) { btn.disabled = false; ctcFormErr(ctcError(e)); }
}

/* ---------- possible doubles ---------- */
function ctcDoublesOpen() { fzOpenModal('<div id="ctDbl"></div>', () => ctcDoublesDraw()); }
function ctcSingleText(k, c) { return k === 'name' ? ['prefix', 'first', 'middle', 'last', 'suffix'].map(x => (c.name || {})[x]).filter(Boolean).join(' ') || (c.name || {}).full || '' : k === 'birthday' ? ctcDateText(c.birthday) : c[k] || ''; }
function ctcDoublesDraw() {
  const box = document.getElementById('ctDbl');
  if (!box) return;
  const list = (ctcData && ctcData.doubles || []).map(p => [ctcGet(p[0]), ctcGet(p[1]), p[2]]).filter(p => p[0] && p[1] && p[0] !== p[1]);
  if (!list.length) { fzCloseModal(); ctcRender(); return; }
  const [a, b, why] = list[0];
  const side = (c) => `<div class="ct-dside">${ctcAvatar(c, 'is-mid')}<b>${ctcEsc(c.display)}</b>${[ctcDateText(c.birthday), ...c.phones.map(x => x.v), ...c.emails.map(x => x.v), ...c.addresses.map(x => [x.street, x.city].filter(Boolean).join(', ')), c.company].filter(Boolean).slice(0, 6).map(t => `<small>${ctcEsc(t)}</small>`).join('')}<small class="ct-sub">${ctcEsc((c.sources || []).filter(s => s.role !== 'link').map(ctcSourceName).join(', '))}</small></div>`;
  const clash = ['name', 'nick', 'company', 'department', 'job', 'birthday', 'note'].filter(k => { const x = ctcSingleText(k, a), y = ctcSingleText(k, b); return x && y && x !== y; });
  const F = (k) => ctcT(k === 'name' ? 'contacts.f.name' : k === 'birthday' || k === 'note' ? 'contacts.' + k : 'contacts.f.' + k);
  box.innerHTML = `<h3 class="font-head text-lg mb-1">${ctcT('contacts.doubles.title')}</h3><p class="ct-hint">${ctcT('contacts.doubles.why.' + why)} · ${ctcT('contacts.doubles.n', { n: list.length })}</p>
    <div class="ct-dbl">${side(a)}${side(b)}</div>
    ${clash.length ? `<p class="ct-hint">${ctcT('contacts.doubles.clash')}</p>${clash.map(k => `<fieldset class="ct-clash"><legend class="fz-lbl">${F(k)}</legend><label><input type="radio" name="ctcl_${k}" value="keep" checked> <span>${ctcEsc(ctcSingleText(k, a))}</span></label><label><input type="radio" name="ctcl_${k}" value="other"> <span>${ctcEsc(ctcSingleText(k, b))}</span></label></fieldset>`).join('')}` : ''}
    ${ctcData.book ? `<p class="ct-hint">${ctcT('contacts.doubles.book', { name: ctcBookName(ctcData.book) })}</p>` : ''}<p id="ctdErr" class="ct-err hidden"></p><div class="ct-foot"><button type="button" class="ct-btn" id="ctdApart">${ctcT('contacts.doubles.apart')}</button><button type="button" class="ct-btn is-main" id="ctdMerge">${ctcT('contacts.doubles.merge')}</button></div>`;
  ctcWatchPhotos(box);
  const run = async (fn) => {
    box.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try { await fn(); await ctcLoad(true); ctcDoublesDraw(); } catch (e) {
      box.querySelectorAll('button').forEach(x => { x.disabled = false; });
      const el = document.getElementById('ctdErr'); el.textContent = ctcError(e); el.classList.remove('hidden');
    }
  };
  document.getElementById('ctdApart').addEventListener('click', () => run(() => ctcCall('apart', { a: a.id, b: b.id })));
  document.getElementById('ctdMerge').addEventListener('click', () => {
    const take = {};
    clash.forEach(k => { const r = box.querySelector(`input[name="ctcl_${k}"]:checked`); if (r && r.value === 'other') take[k] = 'other'; });
    run(async () => { const r = await ctcCall('merge', { keep: a.id, other: b.id, take }); if (r.out) ctcPush(r.id); loadBirthdays(true); });
  });
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('contactsform');
