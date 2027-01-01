/* pinn. add-on "health" – the health page of one person (js/healthpage.js, since 2.1.0)
   Classic script like js/health.js (loaded before it; everything here runs only once both are there). js/health.js keeps the data,
   the forms and the single blocks; this file draws the page in the style of the family page (classes fmp-* of pinn., css/familypage.css):
   the cards with their gear, the drinking tank, the sheets with the settings, what other adults may see, the tile on the family page.

   Plan for drinking: between drink.from and drink.to (default 7:00 to 21:00) the goal is spread evenly; ghPlan() says how much
   that is at this moment. The mark on the tank, the bar of the tile and the push reminders (pinn-health.js) use the same rule.
   Sharing: data.share = { <block>: true } – set by the person. The server then sends these blocks to the other adults of the family
   (list "shared", read only). Children never get values of adults, adults always see those of children. */

Object.assign(WX_ICON_PATHS, {
  sad: '<circle cx="12" cy="12" r="9"/><path d="M8.500 16.200c.9-1.300 2-2 3.500-2s2.600.7 3.500 2"/><path d="M9 9.800h.01M15 9.800h.01"/>',
});
var GH_TANK_STEPS = 4;         // marks beside the tank: quarters of the goal
var GH_SWIPE = ['drink', 'meds', 'fruit', 'sleep'];   // what the tile on the family page shows, one after the other
var GH_TOP_DRINKS = [['wasser', 250], ['tee', 250], ['wasser', 500]];   // the three buttons until there is enough to count
var ghCheered = {};            // memberId -> day of the last "Cheer on"
var ghSheet = null;            // open sheet of this add-on: { title, draw }
var ghPop = null;              // { memberId, ml, at }: shown once on the tank after an entry
var ghTankTimer = 0;

/* ---------- Who sees what ---------- */
function ghShared(memberId) { return ghState.shared[memberId] || null; }
function ghMaySee(memberId) { return ghCanSee(memberId) || !!ghShared(memberId); }
function ghIsOwn(memberId) { return !!ghState.me && ghState.me === memberId; }
// The own page of an adult: only there is something to share
function ghMayShare(memberId) { const p = ghState.people[memberId]; return !!p && ghIsOwn(memberId) && !p.child && ghCanEdit(memberId); }
function ghSharedBlocks(d) { return GH_BLOCKS.filter(b => d.blocks[b.id] && d.share[b.id] === true); }
function ghBlockOf(id) { return GH_BLOCKS.find(b => b.id === id); }
function ghShareLabel(m) {
  const p = ghState.people[m.id];
  if (p && p.child) return tk('fmp.visAdults');
  if (!ghIsOwn(m.id)) return '';
  const n = ghSharedBlocks(ghData(m.id)).length;
  return n ? tk('gh.share.some', { n }) : tk('fmp.visMe');
}

/* ---------- Plan of the day ---------- */
function ghClockMin(t) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; }
function ghPlan(d) {
  const now = new Date(), min = now.getHours() * 60 + now.getMinutes();
  const goal = Number(d.drink.goal) || 2000, total = ghDrinkTotal(d, ghToday());
  const from = ghClockMin(d.drink.from), to = Math.max(from + 60, ghClockMin(d.drink.to));
  const part = Math.max(0, Math.min(1, (min - from) / (to - from)));
  const due = Math.round(goal * part / 10) * 10, diff = total - due;
  return { goal, total, part, due, diff, over: min >= to, state: total >= goal ? 'done' : Math.abs(diff) < 50 ? 'on' : diff > 0 ? 'ahead' : 'behind' };
}
function ghPlanText(p) {
  if (p.state === 'done') return tk('gh.drink.goalDone');
  if (p.state === 'on') return tk('gh.drink.planOn');
  return ghTkV(p.state === 'ahead' ? 'gh.drink.planAhead' : 'gh.drink.planBehind', { ml: ghMlN(Math.abs(p.diff)) });
}
function ghNowText() { const n = new Date(); return pad2(n.getHours()) + ':' + pad2(n.getMinutes()); }

/* ---------- Cards ---------- */
// One block as a card: title, one line below it, on the right "+" (lists) and the gear
function ghCard(kind, sub, body, m, edit, add) {
  const label = tk(ghBlockOf(kind).key), mem = `data-member="${famAttr(m.id)}"`;
  const btn = (act, icon, text) => `<button type="button" class="fmp-ib" ${act} ${mem} aria-label="${ghAttr(text)}" title="${ghAttr(text)}">${wxIcon(icon)}</button>`;
  return `<section class="fmp-card gh-card" data-kind="${kind}"><div class="gh-head"><div class="gh-head-t"><h3 class="fmp-t">${escapeHtml(label)}</h3>${sub ? `<div class="fmp-s">${escapeHtml(sub)}</div>` : ''}</div>${edit ? `<div class="gh-head-b">${add ? btn(`data-ghact="${add}"`, 'plus', label + ': ' + tk('gh.add')) : ''}${btn(`data-ghact="settings" data-kind="${kind}"`, 'gear', tk('gh.adjust', { name: label }))}</div>` : ''}</div>${body}</section>`;
}
// A large button that is ticked or not (medicine taken, sunscreen applied …)
function ghTickBtn(attr, on, icon, label, sub, edit) {
  return `<button type="button" class="gh-tick" ${attr} aria-pressed="${!!on}"${edit ? '' : ' disabled'}>${wxIcon(on ? 'check' : icon)}<span>${escapeHtml(label)}${sub ? `<span class="fmp-s">${escapeHtml(sub)}</span>` : ''}</span></button>`;
}
function ghRow(label, control, sub) { return fmpSetRow('', label, sub || '', control); }
// Switch that works through data-ghchange like a tick box
function ghSwitch(attr, on, label) {
  return `<label class="fmp-sw gh-sw"><input type="checkbox" role="switch" class="fam-sr" ${attr}${on ? ' checked' : ''} aria-label="${ghAttr(label)}"><i></i></label>`;
}
function ghTimeField(attr, value, label) { return `<input type="time" class="fmp-num gh-time" ${attr} value="${ghAttr(value)}" aria-label="${ghAttr(label)}">`; }

/* ---------- The page ---------- */
function ghPaneHtml(memberId) {
  ghEnsureLoaded();
  let m = memberById(memberId);
  if (!m && ghState.me && memberById(ghState.me)) { m = memberById(ghState.me); famPersonId = m.id; }   // opened without a person: the own page
  const back = ghReturn && ghReturn.label ? `<button type="button" class="fmp-wide gh-return" data-ghact="back">${wxIcon('undo')}${escapeHtml(ghReturn.label)}</button>` : '';
  const err = ghState.error ? `<p class="text-xs text-red-600" role="status">${escapeHtml(ghState.error)}</p>` : '';
  if (!m) return `<div class="fmp">${back}${err}${ghGoalsCard() || `<div class="fmp-card"><p class="fmp-s">${escapeHtml(tk(ghState.loaded ? 'gh.values.empty' : 'common.loading'))}</p></div>`}</div>`;
  if (!ghMaySee(m.id)) {
    const text = ghState.loaded ? tk('gh.share.nothing', { name: memberLabelRaw(m) }) : tk('common.loading');
    return `<div class="fmp">${back}${err}<div class="fmp-card gh-empty">${ghState.loaded ? wxIcon('lock') : ''}<p>${escapeHtml(text)}</p></div></div>`;
  }
  const edit = ghCanEdit(m.id), d = ghData(m.id), person = ghState.people[m.id];
  const list = GH_BLOCKS.filter(b => d.blocks[b.id]);
  // two columns on a wide page: each card goes to the shorter one; on the phone "order" keeps the usual order
  const cols = [[], []], height = [0, 0], tall = { drink: 5, meds: 2.5, checkup: 2, vaccines: 2, values: 2 };
  list.forEach((b, i) => {
    const c = height[1] < height[0] ? 1 : 0;
    height[c] += tall[b.id] || 1.5;
    cols[c].push(ghBlockHtml(b.id, m, d, edit).replace('<section ', `<section style="order:${i}" `));
  });
  const more = edit && list.length < GH_BLOCKS.length ? `<button type="button" class="fmp-tile is-add gh-more" data-ghact="add-block" data-member="${famAttr(m.id)}">${wxIcon('plus')}${escapeHtml(tk('gh.add'))}</button>` : '';
  const names = ghSharedBlocks(d).map(b => tk(b.key)).join(', ');
  const note = !person ? tk('gh.share.seen', { name: memberLabelRaw(m) }) : person.child ? tk('gh.visibleAdults') : names ? tk('gh.share.now', { list: names }) : tk('gh.visibleOwn');
  return `<div class="fmp">${back}${err}
    <div class="gh-top"><span class="fmp-s">${escapeHtml(note)}</span>${ghMayShare(m.id) ? `<button type="button" class="gh-share" data-ghact="share" data-member="${famAttr(m.id)}">${wxIcon('eye')}${escapeHtml(tk('gh.share'))}</button>` : ''}</div>
    <div class="gh-grid">${cols.map(c => `<div class="gh-col">${c.join('')}</div>`).join('')}</div>${more}</div>`;
}

/* ---------- Drinking: the tank ---------- */
function ghWave(cls, fill, depth) {
  return `<svg class="gh-wave${cls}" aria-hidden="true" width="1200" height="24" viewBox="0 0 1200 24"><path fill="${fill}" d="M0 12q15-${depth} 30 0${'t30 0'.repeat(39)}V24H0Z"/></svg>`;
}
// The three drinks (kind and amount) that were entered most often; the latest one first when they are equal
function ghTopDrinks(d) {
  const count = {};
  Object.keys(d.drink.log).forEach(day => (d.drink.log[day] || []).forEach(x => {
    const k = x.kind + '|' + x.ml, c = count[k] || (count[k] = { kind: x.kind, ml: Number(x.ml) || 0, n: 0, last: '' });
    c.n++;
    if (day + x.t > c.last) c.last = day + x.t;
  }));
  const top = Object.values(count).filter(c => c.ml > 0).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).slice(0, 3);
  GH_TOP_DRINKS.forEach(([kind, ml]) => { if (top.length < 3 && !top.some(c => c.kind === kind && c.ml === ml)) top.push({ kind, ml }); });
  return top;
}
function ghTankMarkHtml(p) { return `${escapeHtml(tk('gh.drink.until', { time: ghNowText() }))}<br>${ghMlN(p.due)} ${PINN_REGION.mlUnit()}`; }
function ghDrinkHtml(m, d, edit) {
  const p = ghPlan(d), mid = famAttr(m.id), unit = PINN_REGION.mlUnit();
  const to = Math.min(100, p.total / p.goal * 100);
  // the level starts where the tank on the screen stands right now, then ghShown() lets it run to the new one
  const old = document.querySelector(`.gh-tank[data-member="${CSS.escape(m.id)}"] .gh-fill`);
  const from = old && old.parentElement.clientHeight ? Math.min(100, old.offsetHeight / old.parentElement.clientHeight * 100) : 0;
  const ticks = [];
  for (let i = GH_TANK_STEPS; i >= 0; i--) ticks.push(`<span>${ghMlN(Math.round(p.goal * i / GH_TANK_STEPS / 10) * 10)}</span>`);
  const pop = ghPop && ghPop.memberId === m.id && Date.now() - ghPop.at < 1500 ? `<div class="gh-pop">+${ghMlN(ghPop.ml)} ${unit}</div>` : '';
  const mark = p.state === 'done' || p.over ? '' : `<div class="gh-mark" style="bottom:${(p.part * 100).toFixed(1)}%"></div><div class="gh-mark-l" style="bottom:${Math.min(81, p.part * 100).toFixed(1)}%">${ghTankMarkHtml(p)}</div>`;
  const quick = edit ? `<div class="gh-quick">${ghTopDrinks(d).map(q => {
    const dr = ghDrinkById(q.kind);
    return `<button type="button" data-ghact="drink-quick" data-member="${mid}" data-drink="${famAttr(q.kind)}" data-ml="${q.ml}">${ghVesselSvg(dr, q.ml / 500)}<span>${escapeHtml(tk(dr.key))}<small>${ghMlN(q.ml)} ${unit}</small></span></button>`;
  }).join('')}<button type="button" class="is-plus" data-ghact="drink-add" data-member="${mid}" aria-label="${ghAttr(tk('gh.drink.other'))}">${wxIcon('plus')}</button></div>` : '';
  const body = `<div class="gh-now"><b>${ghMlN(p.total)}</b><span>${escapeHtml(tk('gh.drink.ofGoalShort', { goal: ghMlN(p.goal), unit }))}</span></div>
    <div class="gh-pill is-${p.state}">${escapeHtml(ghPlanText(p))}</div>
    <div class="gh-drink${edit ? '' : ' is-view'}">
      <div class="gh-ticks" aria-hidden="true">${ticks.join('')}</div>
      <div class="gh-tank" data-member="${mid}" role="progressbar" aria-label="${ghAttr(tk('gh.block.drink'))}" aria-valuemin="0" aria-valuemax="${p.goal}" aria-valuenow="${Math.min(p.goal, p.total)}" aria-valuetext="${ghAttr(ghTkV('gh.drink.ofGoal', { ml: ghMlN(p.total), goal: ghMlN(p.goal) }) + ', ' + ghPlanText(p))}">
        <div class="gh-glass"><div class="gh-fill" style="height:${from.toFixed(1)}%" data-to="${to.toFixed(1)}">${p.total ? ghWave(' is-back', '#A9DBEF', 13) + ghWave('', '#62B3D8', 11) + '<i></i><i></i><i></i>' : ''}</div></div>${mark}${pop}
      </div>${quick}
    </div>${ghCheerHtml(m, p)}`;
  return ghCard('drink', '', body, m, edit);
}
// After every drawing of the page: let the water rise, move the mark with the clock
function ghShown() {
  clearTimeout(ghTankTimer);
  const fills = document.querySelectorAll('#famPane .gh-fill');
  if (!fills.length) return;
  fills.forEach(f => { void f.offsetHeight; f.style.height = f.dataset.to + '%'; });
  ghTankTimer = setTimeout(() => { if (!document.hidden && currentView === 'family' && famTab === 'health' && !famDetailId) ghMoveMark(); }, 60000);
}
function ghMoveMark() {
  document.querySelectorAll('#famPane .gh-tank').forEach(t => {
    const p = ghPlan(ghData(t.dataset.member)), line = t.querySelector('.gh-mark'), label = t.querySelector('.gh-mark-l');
    const pill = t.closest('.gh-card').querySelector('.gh-pill');
    if (pill) { pill.className = 'gh-pill is-' + p.state; pill.textContent = ghPlanText(p); }
    if (!line || !label) return;
    line.style.bottom = p.part * 100 + '%';
    label.style.bottom = Math.min(81, p.part * 100) + '%';
    label.innerHTML = ghTankMarkHtml(p);
  });
  ghShown();
}

/* ---------- Cheer somebody on ---------- */
function ghCheerHtml(m, p) {
  if (ghIsOwn(m.id) || !profileForMember(m.id) || isCurrentUserGuest() || (p.state === 'done')) return '';
  const done = ghCheered[m.id] === ghToday();
  return `<button type="button" class="fmp-wide gh-cheer${done ? ' is-done' : ''}" data-ghact="cheer" data-member="${famAttr(m.id)}"${done ? ' disabled' : ''}>${wxIcon(done ? 'check' : 'thumb')}${escapeHtml(tk(done ? 'gh.cheered' : 'gh.cheer', { name: memberLabelRaw(m) }))}</button>`;
}
async function ghCheer(memberId) {
  if (ghCheered[memberId] === ghToday()) return;
  ghCheered[memberId] = ghToday();
  ghRefresh();
  try {
    const res = await apiFetch('/api/pinn/health/cheer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ member: memberId }) });
    if (!res.ok) throw new Error(ghServerError(await res.json().catch(() => ({}))));
  } catch (e) {
    delete ghCheered[memberId];
    finShowToast(e.message || tk('common.noConnectionVpn'), true);
    ghRefresh();
  }
}

/* ---------- Sheets ---------- */
function ghOpenSheet(title, draw, onClick) {
  ghSheet = { title, draw, onClick };
  fmpSheet(title, draw(), onClick);
}
// Data changed while a sheet is open: draw it again, but never under the finger (a field that is being filled in)
function ghSheetRedraw() {
  if (!ghSheet) return;
  const box = document.querySelector('#fmpSheet .fmp-sheet'), head = document.getElementById('fmpSheetT');
  if (!box || !head || head.textContent !== ghSheet.title) { ghSheet = null; return; }
  const a = document.activeElement;
  if (a && box.contains(a) && a.matches('input[type="time"],input[type="number"],select')) return;
  const key = a && box.contains(a) ? a.dataset.ghkey || '' : '';
  fmpSheet(ghSheet.title, ghSheet.draw(), ghSheet.onClick);
  const again = key && document.querySelector(`#fmpSheet [data-ghkey="${CSS.escape(key)}"]`);
  if (again) again.focus({ preventScroll: true });
}
// What was drunk: kind and amount in one sheet, the amount enters it
function ghOpenDrinkPopup(memberId) {
  if (!ghCanEdit(memberId)) return;
  let kind = ghTopDrinks(ghData(memberId))[0].kind;
  const draw = () => {
    const dr = ghDrinkById(kind);
    return `<div class="gh-kinds">${GH_DRINKS.map(x => `<button type="button" data-drink="${x.id}" aria-pressed="${x.id === kind}">${escapeHtml(tk(x.key))}</button>`).join('')}</div>
      <div class="gh-amounts">${GH_AMOUNTS.map(ml => `<button type="button" data-ml="${ml}">${ghVesselSvg(dr, ml / 520)}<span>${ghMlN(ml)} ${PINN_REGION.mlUnit()}</span></button>`).join('')}</div>`;
  };
  const click = (ev, el) => {
    if (el.dataset.drink) { kind = el.dataset.drink; fmpSheet(tk('gh.drink.what'), draw(), click); const on = document.querySelector('#fmpSheet [aria-pressed="true"]'); if (on) on.focus({ preventScroll: true }); }
    else if (el.dataset.ml) { fmpCloseSheet(); ghLogDrink(memberId, kind, Number(el.dataset.ml)); }
  };
  ghSheet = null;
  fmpSheet(tk('gh.drink.what'), draw(), click);
}
// Gear of a block: its settings, reminders, sharing, hiding
function ghSettingsSheet(kind, memberId) {
  const m = memberById(memberId), block = ghBlockOf(kind);
  if (!m || !block || !ghCanEdit(memberId)) return;
  const label = tk(block.key), mem = `data-member="${famAttr(m.id)}"`;
  ghOpenSheet(label, () => {
    const d = ghData(memberId), rows = ghSettingsRows(kind, m, d, mem);
    const share = ghMayShare(memberId) ? `<div class="fmp-card is-list">${ghShareRow(block, d, mem, tk('gh.share.block'), tk('gh.share.hint'))}</div>` : '';
    return `<div class="fmp-stack">${rows}${share}<button type="button" class="fmp-wide is-danger" data-hide="1">${escapeHtml(tk('gh.hide'))}</button></div>`;
  }, (ev, el) => {
    if (!el.dataset.hide) return;
    fmpCloseSheet();
    ghChange(memberId, (d) => { d.blocks[kind] = false; });
  });
}
function ghList(rows) { return rows ? `<div class="fmp-card is-list">${rows}</div>` : ''; }
function ghSettingsRows(kind, m, d, mem) {
  const opt = (v, cur, text) => `<option value="${v}"${v === cur ? ' selected' : ''}>${text}</option>`;
  if (kind === 'drink') {
    const goal = Number(d.drink.goal) || 2000;
    const goals = GH_GOALS.concat(GH_GOALS.includes(goal) ? [] : [goal]).sort((a, b) => a - b);
    const list = (d.drink.log[ghToday()] || []).slice().sort((a, b) => String(a.t).localeCompare(String(b.t)));
    return ghList(ghRow(tk('gh.drink.goal'), `<select class="fmp-sel" data-ghchange="goal" ${mem} aria-label="${ghAttr(tk('gh.drink.goal'))}">${goals.map(g => opt(g, goal, `${ghMlN(g)} ${PINN_REGION.mlUnit()}`)).join('')}</select>`)
      + ghRow(tk('gh.drink.dayFrom'), ghTimeField(`data-ghchange="drink-from" ${mem}`, d.drink.from, tk('gh.drink.dayFrom')))
      + ghRow(tk('gh.drink.dayTo'), ghTimeField(`data-ghchange="drink-to" ${mem}`, d.drink.to, tk('gh.drink.dayTo'))))
      + `<p class="fmp-hint">${escapeHtml(tk('gh.drink.planHint'))}</p>`
      + ghRemindHtml('drink', m, d.drink.remind, true)
      + `<div><h4 class="fmp-t gh-h4">${escapeHtml(tk('gh.drink.todayList'))}</h4>${list.length ? ghList(list.map(x => ghRow(tk(ghDrinkById(x.kind).key) + ', ' + ghMlN(x.ml) + ' ' + PINN_REGION.mlUnit(), `<button type="button" class="fmp-ib" data-ghact="drink-del" ${mem} data-id="${famAttr(x.id)}" aria-label="${ghAttr(tk('common.delete'))}">${wxIcon('trash')}</button>`, x.t)).join('')) : `<p class="fmp-hint">${escapeHtml(tk('gh.drink.nothingYet'))}</p>`}</div>`;
  }
  if (kind === 'meds') {
    return ghList(d.meds.list.map(x => ghRow(x.name, `<button type="button" class="fmp-ib" data-ghact="med-edit" ${mem} data-id="${famAttr(x.id)}" aria-label="${ghAttr(x.name + ': ' + tk('common.edit'))}">${wxIcon('pencil')}</button>`, [x.dose, x.prn ? tk('gh.meds.prnList') : (x.times || []).filter(Boolean).join(', ')].filter(Boolean).join(' · '))).join(''))
      + `<button type="button" class="fmp-wide" data-ghact="med-new" ${mem}>${wxIcon('plus')}${escapeHtml(tk('gh.meds.new'))}</button>` + ghRemindHtml('meds', m, d.meds.remind, true);
  }
  if (kind === 'hands') return ghRemindHtml('hands', m, d.hands.remind, true) + `<p class="fmp-hint">${escapeHtml(tk('gh.hands.tip'))}</p>`;
  if (kind === 'sun') return ghRemind2Html('sun', m, d.sun.remind, true, 'gh.sun.remindOn', [{ f: 'time', label: tk('gh.remind.at') }]) + `<p class="fmp-hint">${escapeHtml(tk('gh.sun.tip', { uv: GH_UV_MIN }))}</p>`;
  if (kind === 'tick') return ghRemind2Html('tick', m, d.tick.remind, true, 'gh.tick.remindOn', [{ f: 'time', label: tk('gh.remind.at') }]);
  if (kind === 'sleep') {
    return ghList(ghRow(tk('gh.sleep.bedtime'), ghTimeField(`data-ghchange="sleep-bed" ${mem}`, d.sleep.bed, tk('gh.sleep.bedtime'))))
      + ghRemind2Html('sleep', m, d.sleep.remind, true, 'gh.sleep.remindOn', [], [{ f: 'morning', label: tk('gh.sleep.morningOn'), time: 'morningTime', timeLabel: tk('gh.sleep.morningAt') }]);
  }
  if (kind === 'fruit') {
    const goal = ghFruitGoal(d);
    return ghList(ghRow(tk('gh.fruit.goal'), `<select class="fmp-sel" data-ghchange="fruit-goal" ${mem} aria-label="${ghAttr(tk('gh.fruit.goal'))}">${[3, 4, 5, 6, 7, 8].map(g => opt(g, goal, escapeHtml(tk('gh.fruit.goalOpt', { n: g })))).join('')}</select>`))
      + `<p class="fmp-hint">${escapeHtml(tk('gh.fruit.tip'))}</p>` + ghRemind2Html('fruit', m, d.fruit.remind, true, 'gh.fruit.remindOn', [{ f: 'times', label: tk('gh.remind.times') }]);
  }
  if (kind === 'checkup') {
    const p = ghState.people[m.id];
    return ghRemind2Html('checkup', m, d.checkup.remind, true, 'gh.checkup.remindOn', [])
      + (p && p.child && ghUsesUExams() ? ghList(ghRow(tk('gh.checkup.uOn'), ghSwitch(`data-ghchange="u-on" data-ghkey="u" ${mem}`, d.checkup.u, tk('gh.checkup.uOn')))) : '');
  }
  return '';
}
function ghShareRow(b, d, mem, label, sub) {
  return fmpSetRow('', label, sub, ghSwitch(`data-ghchange="share" data-kind="${b.id}" data-ghkey="share-${b.id}" ${mem}`, d.share[b.id] === true, label));
}
// What other adults may see (button "Share" on the own page, also from the sheet "My tiles" of the family page)
function ghShareSheet(memberId) {
  const p = ghState.people[memberId], mem = `data-member="${famAttr(memberId)}"`;
  if (!p) return;
  if (!ghMayShare(memberId)) { fmpSheet(tk('gh.share.title'), `<div class="fmp-info" style="margin-top:0">${escapeHtml(tk(p.child ? 'gh.visibleAdults' : 'gh.visibleOwn'))}</div>`); return; }
  ghOpenSheet(tk('gh.share.title'), () => {
    const d = ghData(memberId);
    return `<div class="fmp-stack">${ghList(GH_BLOCKS.filter(b => d.blocks[b.id]).map(b => ghShareRow(b, d, mem, tk(b.key), '')).join(''))}<div class="fmp-info" style="margin-top:0">${escapeHtml(tk('gh.share.hint'))}</div></div>`;
  });
}
function ghAddBlockSheet(memberId) {
  const d = ghData(memberId);
  const rows = GH_BLOCKS.filter(b => !d.blocks[b.id]).map(b => `<button type="button" class="fmp-set w-full text-left" data-block="${b.id}">${fmpIcon(b.ic)}<span class="fmp-set-main">${escapeHtml(tk(b.key))}</span>${wxIcon('plus')}</button>`).join('');
  ghSheet = null;
  fmpSheet(tk('gh.add'), ghList(rows), (ev, el) => {
    if (!el.dataset.block) return;
    fmpCloseSheet();
    ghChange(memberId, (x) => { x.blocks[el.dataset.block] = true; });
  });
}

/* ---------- Tile on the family page (service "family.tiles" of pinn. 2.11.0) ---------- */
function ghBar(parts, mark) {
  return `<span class="gh-bar">${parts.map(w => `<span><i style="width:${Math.max(0, Math.min(100, w)).toFixed(0)}%"></i></span>`).join('')}${mark == null ? '' : `<b style="left:${(mark * 100).toFixed(1)}%"></b>`}</span>`;
}
function ghSlide(kind, d) {
  const today = ghToday(), label = tk(ghBlockOf(kind).key);
  let big = '', sub = '', bar = '';
  if (kind === 'drink') {
    const p = ghPlan(d);
    big = `${ghMlN(p.total)} ${PINN_REGION.mlUnit()}`; sub = ghPlanText(p);
    bar = ghBar([p.total / p.goal * 100], p.state === 'done' || p.over ? null : p.part);
  } else if (kind === 'meds') {
    const slots = ghMedSlots(d), taken = d.meds.taken[today] || [], n = slots.filter(s => taken.includes(s.key)).length;
    if (!slots.length) return null;
    const open = slots.find(s => !taken.includes(s.key));
    big = ghNum(n) + '/' + ghNum(slots.length); sub = open ? open.med.name + (open.time ? ', ' + open.time : '') : tk('shortcut.sheet.medsDone');
    bar = ghBar(slots.length > 12 ? [n / slots.length * 100] : slots.map((s, i) => (i < n ? 100 : 0)));
  } else if (kind === 'fruit') {
    const n = Number(d.fruit.log[today]) || 0, goal = ghFruitGoal(d);
    big = ghNum(n) + '/' + ghNum(goal); sub = n >= goal ? tk('gh.fruit.done') : tk('gh.fruit.goalOpt', { n: goal });
    bar = ghBar(Array.from({ length: goal }, (x, i) => (i < n ? 100 : 0)));
  } else {
    const f = GH_SLEEP_FACES.find(x => x.v === Number(d.sleep.log[today]));
    big = f ? tk(f.key) : '–'; sub = f ? tk('gh.sleep.week') : tk('gh.sleep.notYet'); bar = ghNightsHtml(d);
  }
  return { label, html: `<button type="button" class="gh-slide" data-fmp-tile="health"><span class="gh-slide-t">${fmpIcon(ghBlockOf(kind).ic)}<span><span class="fmp-s">${escapeHtml(label)}</span><span class="gh-slide-big">${escapeHtml(big)}</span></span><span class="fmp-s gh-slide-sub">${escapeHtml(sub)}</span></span>${bar}</button>` };
}
function ghTileHtml(m) {
  const d = ghData(m.id);
  const slides = GH_SWIPE.filter(k => d.blocks[k]).map(k => ghSlide(k, d)).filter(Boolean);
  return slides.length ? fmpSwipeHtml('health-' + m.id, slides) : '';
}
// "All": the drinking goals of everybody whose drinking the profile may see
function ghDrinkers() { return fmpPeople().filter(m => !famIsPet(m) && ghMaySee(m.id) && ghData(m.id).blocks.drink); }
function ghGoalsCard() {
  ghEnsureLoaded();
  const rows = ghDrinkers().map(m => {
    const p = ghPlan(ghData(m.id));
    return `<button type="button" class="gh-goal" data-ghopen="${famAttr(m.id)}"><span class="fmp-row-ava">${famAvatarInner(m)}</span><span class="gh-goal-main"><span class="gh-goal-t"><b>${escapeHtml(memberLabel(m))}</b><span class="fmp-s">${escapeHtml(ghTkV('gh.drink.ofGoal', { ml: ghMlN(p.total), goal: ghMlN(p.goal) }))}</span></span>${ghBar([p.total / p.goal * 100], p.state === 'done' || p.over ? null : p.part)}</span></button>`;
  }).join('');
  return rows ? `<div class="fmp-card"><div class="fmp-t">${escapeHtml(tk('gh.drink.goalsToday'))}</div>${rows}</div>` : '';
}
function ghFamilyTiles() {
  if (isCurrentUserGuest()) return [];
  ghEnsureLoaded();
  return [{
    id: 'health', icon: 'heart', lock: 'health', label: () => tk('gh.title'), info: () => tk('gh.tileInfo'),
    for: m => !famIsPet(m) && ghMaySee(m.id), has: () => true,
    sub: () => tk('gh.tileInfo'), html: m => ghTileHtml(m), open: m => { ghReturn = null; famShowTab('health', m.id); },
    share: {
      label: m => ghShareLabel(m), open: m => ghShareSheet(m.id),
      seen: (m, adult) => { const p = ghState.people[m.id]; return !!p && adult && (p.child || ghSharedBlocks(ghData(m.id)).length > 0); },
    },
    all: { for: () => ghDrinkers().length > 0, html: () => ghGoalsCard() },
  }];
}

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('healthpage');
