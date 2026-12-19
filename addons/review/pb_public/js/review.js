/* pinn. add-on "review" – the year in review (js/review.js, since add-on 1.0.0 / pinn. 1.172.0; until add-on 2.0.0 "rueckblick" with
   js/rueckblick.js)
   Until pinn. 1.171 part of the outlook of pinn. (since 1.142.0; income, appointments, tasks, birthdays and trip photos since 1.142.2).
   From 28 December 6 pm until 10 January the year that just ended: expenses (with income and balance), meals cooked, trips with
   their pin board photos, appointments and tasks, birthdays. The arrows on the page switch to earlier years; Settings → Outlook
   opens it at any time.
   It is a page of the outlook of pinn. (js/outlook.js): this file registers it with pinnAddon.register({ outlook }) - pinn. shows
   the banner, opens the overlay, remembers "seen" (kind "year" on the server) and passes the push link ?outlook=year. The push
   text itself comes from the server module of this add-on (pb_hooks/pinn-review.js). Everything is calculated from data pinn.
   has already loaded - the helpers of the outlook (abEsc, abFmt, abForEachFund, abFinanceOk, abEnsureFinance, abServer …) are
   used as they are (see COMPATIBILITY.md). Texts: keys outlook.y* / outlook.bY* in i18n/review.<language>.js. */

// Text keys of the page - rbT('y_title') -> tk('outlook.yTitle'); other keys go to the outlook of pinn. (abT)
const RB_KEYS = {
  y_kicker: 'outlook.yKicker', y_title: 'outlook.yTitle', y_sub: 'outlook.ySub', b_y: 'outlook.bY', b_y_s: 'outlook.bYS',
  y_prev: 'outlook.yPrev', y_next: 'outlook.yNext', y_partial: 'outlook.yPartial',
  y_exp: 'outlook.yExp', y_exp_spent: 'outlook.yExpSpent', y_exp_avg: 'outlook.yExpAvg', y_exp_peak: 'outlook.yExpPeak',
  y_exp_saved: 'outlook.yExpSaved', y_exp_months: 'outlook.yExpMonths', y_exp_cat: 'outlook.yExpCat', y_exp_big: 'outlook.yExpBig',
  y_exp_no: 'outlook.yExpNo', y_exp_lock: 'outlook.yExpLock',
  y_meals: 'outlook.yMeals', y_meals_n: 'outlook.yMealsN', y_meals_r: 'outlook.yMealsR', y_meals_top: 'outlook.yMealsTop',
  y_meals_no: 'outlook.yMealsNo',
  y_trips: 'outlook.yTrips', y_trips_n: 'outlook.yTripsN', y_trips_d: 'outlook.yTripsD', y_trips_long: 'outlook.yTripsLong',
  y_trips_no: 'outlook.yTripsNo',
  y_bal_note: 'outlook.yBalNote',
  y_act: 'outlook.yAct', y_act_busy: 'outlook.yActBusy', y_act_tasks: 'outlook.yActTasks', y_act_house: 'outlook.yActHouse',
  y_act_since: 'outlook.yActSince', y_act_evpart: 'outlook.yActEvPart',
  y_bday: 'outlook.yBday', y_bday_n: 'outlook.yBdayN', y_bday_top: 'outlook.yBdayTop', y_bday_age: 'outlook.yBdayAge',
  y_bday_no: 'outlook.yBdayNo', y_photos: 'outlook.yPhotos', y_photos_note: 'outlook.yPhotosNote',
};
function rbT(k, vars) { return RB_KEYS[k] ? tk(RB_KEYS[k], vars) : abT(k, vars); }
// Trip photos come from the add-on "board" (if it is there)
function rbBoardOn() {
  try { return !!(window.pinnAddon && window.pinnAddon.isOn('board') && window.pinnAddon.has('board.photoUrl')); } catch (e) { return false; }
}

// Year in review: from 28 December 6 pm until 10 January the year that just ended (YYYY), otherwise ''
function abYearKey(now) {
  const d = new Date(now || Date.now());
  const m = d.getMonth() + 1, day = d.getDate();
  if (m === 12 && (day > 28 || (day === 28 && d.getHours() >= 18))) return String(d.getFullYear());
  if (m === 1 && day <= 10) return String(d.getFullYear() - 1);
  return '';
}
// Which year the settings button opens: the year in review if it is due, otherwise the current year (so far)
function abYearDefault() { return abYearKey() || String(new Date().getFullYear()); }

// Expenses of a year over all own cash boxes: total without savings, savings, per month, per category, biggest single expense
function abYearFin(year) {
  const range = { startIso: year + '-01-01', endIso: year + '-12-31' };
  const months = new Array(12).fill(0);
  const cats = new Map();
  const perFund = [];
  let total = 0, saved = 0, count = 0, big = null;
  abForEachFund(k => {
    const st = finStats(range);
    let kTotal = 0;
    st.entries.forEach(e => {
      const amt = Number(e.amount) || 0;
      if (amt <= 0) return;
      const cat = finCategory(e.category);
      if (cat.id === FIN_SAVINGS_CATEGORY) { saved += amt; return; }
      kTotal += amt;
      count++;
      months[Math.max(0, Math.min(11, Number(String(e.date).slice(5, 7)) - 1))] += amt;
      const c = cats.get(cat.id) || { id: cat.id, label: abTx(cat.label), icon: cat.icon || '', color: cat.color || '#7A6F5A', total: 0 };
      c.total += amt;
      cats.set(cat.id, c);
      if (!big || amt > big.amount) big = { amount: amt, date: e.date, title: e.title || e.store || abTx(cat.label), icon: cat.icon || '' };
    });
    total += kTotal;
    if (k) perFund.push({ name: fundDisplayName(k), total: finRound(kTotal) });
  });
  return {
    total: finRound(total), saved: finRound(saved), count, big,
    months: months.map(finRound),
    byCat: [...cats.values()].map(c => ({ ...c, total: finRound(c.total) })).sort((a, b) => b.total - a.total),
    funds: perFund,
  };
}
// Meals marked as cooked in a year: number, number of different dishes and the most cooked ones
function abYearMeals(year) {
  const from = year + '-01-01', to = year + '-12-31';
  const per = new Map();
  let cooked = 0;
  mealPlan.filter(p => p.cooked && p.date >= from && p.date <= to).forEach(p => {
    cooked++;
    const r = p.recipeId ? recipes.find(x => x.id === p.recipeId) : null;
    const title = String((r && r.title) || p.title || '').trim();
    if (!title) return;
    const key = p.recipeId ? 'r' + p.recipeId : 't' + title.toLowerCase();
    const e = per.get(key) || { title, n: 0 };
    e.n++;
    per.set(key, e);
  });
  const top = [...per.values()].sort((a, b) => b.n - a.n || a.title.localeCompare(b.title)).slice(0, 5);
  return { cooked, different: per.size, top };
}
// Trips (packing lists with destination and period) of a year; only what has started, days counted inside the year and up to today
function abYearTrips(year, todayIso) {
  const yFrom = year + '-01-01', yTo = year + '-12-31';
  let lists = [];
  try { lists = (familyLists || []).filter(l => l && l.type === 'pack' && lsVisible(l) && tripValid(l)); } catch (e) { lists = []; }
  const out = [];
  lists.forEach(l => {
    const from = l.trip.from > yFrom ? l.trip.from : yFrom;
    let to = tripTo(l);
    if (to > yTo) to = yTo;
    if (to > todayIso) to = todayIso;
    if (l.trip.from > todayIso || to < from) return;
    out.push({
      id: l.id, icon: l.icon || '🧳', name: l.name || tripName(l), where: [l.trip.place.titel, l.trip.place.zusatz].filter(Boolean).join(', '),
      from: l.trip.from, to: tripTo(l), days: daysBetweenDateStrs(from, to) + 1,
    });
  });
  out.sort((a, b) => a.from.localeCompare(b.from));
  const days = out.reduce((s, t) => s + t.days, 0);
  const longest = out.reduce((m, t) => (!m || t.days > m.days ? t : m), null);
  return { list: out, days, longest };
}
// Income and balance of a year over all own cash boxes (income = negative amounts, see finStats)
function abYearIncome(year) {
  const range = { startIso: year + '-01-01', endIso: year + '-12-31' };
  let income = 0;
  abForEachFund(() => { income += finStats(range).income; });
  return finRound(income);
}
// Appointments of a year: same filter as the weekly review (no holidays, no all-day fillers), per month
function abYearEvents(year) {
  const from = year + '-01-01', to = year + '-12-31';
  const months = new Array(12).fill(0);
  let n = 0;
  events.forEach(e => {
    if (e.pinnHoliday || !e.date || e.date < from || e.date > to || !isEventVisibleAsCalendarEntry(e) || e.fullDayFiller) return;
    n++;
    months[Math.max(0, Math.min(11, Number(String(e.date).slice(5, 7)) - 1))]++;
  });
  const peak = months.reduce((m, v, i) => (v > months[m] ? i : m), 0);
  // recurring appointments are only expanded from one year before today on (js/icsparser.js)
  const start = new Date(); start.setFullYear(start.getFullYear() - 1);
  return { n, months, peak, partial: from < isoDate(start) };
}
// Completed tasks of a year: counted by the server since 1.142.2 (completed tasks are deleted after a few days)
function abYearTasks(year) {
  const z = abServer && abServer.counts;
  if (!z || typeof z !== 'object') return null;
  const since = String((abServer && abServer.countsSince) || '');
  const own = z[String(year)] || null;
  if (!own && !(since && since.slice(0, 4) === String(year))) return null;
  return { all: own ? own.a : 0, house: own ? own.h : 0, since: since && since.slice(0, 4) === String(year) && since > year + '-01-01' ? since : '' };
}
// Birthdays (contacts) that already took place in a year; special ones = 18 and every full ten
function abYearBirthdays(year, todayIso) {
  const list = (birthdayData && birthdayData.eingerichtet && Array.isArray(birthdayData.liste)) ? birthdayData.liste : [];
  const out = [];
  list.forEach(b => {
    if (isBirthdayHidden(b)) return;
    const iso = isoDate(birthdayInYear(year, b.m, b.d));
    if (iso > todayIso) return;
    out.push({ n: b.n, iso, age: b.y ? year - b.y : null });
  });
  out.sort((a, b) => a.iso.localeCompare(b.iso) || a.n.localeCompare(b.n, abLocale()));
  const special = out.filter(b => b.age && (b.age === 18 || (b.age >= 10 && b.age % 10 === 0)));
  return { list: out, special };
}
// Pinboard photos posted while a trip was on (by creation day), newest last - only with the add-on "board"
function abTripPhotos(trip) {
  let notes = [];
  try { notes = rbBoardOn() && Array.isArray(pinboard) ? pinboard : []; } catch (e) { notes = []; }
  return notes.filter(n => {
    if (!n || n.type !== 'photo' || !n.photo || !n.createdAt) return false;
    const d = isoDate(new Date(Number(n.createdAt)));
    return d >= trip.from && d <= trip.to;
  }).sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
}
// Fill the photo thumbnails of the trips (the photos load one by one, a missing one stays an empty frame)
function abFillTripPhotos(root) {
  root.querySelectorAll('[data-abph]').forEach(el => {
    const n = Array.isArray(pinboard) ? pinboard.find(x => x && x.id === el.dataset.abph) : null;
    if (!n || !n.photo || !rbBoardOn()) return;
    Promise.resolve(window.pinnAddon.call('board.photoUrl', n.photo)).then(url => {
      if (!url || !el.isConnected) return;
      el.innerHTML = `<img src="${abEsc(url)}" alt="" />`;
      el.classList.add('on');
    }).catch(() => { /* stays an empty frame */ });
  });
}
async function abRenderYear(body, key) {
  const year = /^\d{4}$/.test(key) ? Number(key) : new Date().getFullYear();
  const now = new Date();
  const todayIso = isoDate(now);
  const thisYear = now.getFullYear();
  const partial = year === thisYear && !abYearKey();
  const canFin = abFinanceOk();
  const canMeals = isViewAllowed('recipes');
  const canCal = !(typeof isCalendarHiddenForGuest === 'function' && isCalendarHiddenForGuest()) && isViewAllowed('calendar');
  const canTasks = isViewAllowed('tasks');
  const canBoard = rbBoardOn() && isViewAllowed('board');
  const guest = isCurrentUserGuest();
  if (canFin) await abEnsureFinance();
  if (!abServer && canTasks) await abLoadServer();
  if (!guest && typeof birthdayData !== 'undefined' && !birthdayData.geladen) { try { await loadBirthdays(); } catch (e) { /* no contacts */ } }
  const fin = canFin ? abYearFin(year) : null;
  const income = canFin ? abYearIncome(year) : 0;
  const meals = canMeals ? abYearMeals(year) : null;
  const trips = abYearTrips(year, todayIso);
  const evs = canCal ? abYearEvents(year) : null;
  const taskCount = canTasks ? abYearTasks(year) : null;
  const bdays = guest ? null : abYearBirthdays(year, todayIso);
  const mName = i => new Date(year, i, 1).toLocaleDateString(abLocale(), { month: 'long' });
  const num = n => new Intl.NumberFormat(abLocale()).format(n);
  const chips = [];
  if (fin && fin.total) chips.push(`<span class="ab-chip">💶 <b>${abEsc(fmtEur0(fin.total))}</b> ${abEsc(rbT('y_exp_spent'))}</span>`);
  if (meals && meals.cooked) chips.push(`<span class="ab-chip">🍽️ <b>${num(meals.cooked)}</b> ${abEsc(rbT('y_meals_n'))}</span>`);
  if (trips.list.length) chips.push(`<span class="ab-chip">🧳 <b>${num(trips.list.length)}</b> ${abEsc(rbT('y_trips_n'))}</span>`);
  let html = `<div class="ab-hero">
    <div class="ab-kicker">${abEsc(rbT('y_kicker'))}</div>
    <div class="ab-h1">${abEsc(rbT('y_title', { year }))}</div>
    <div class="ab-hsub">${abEsc(rbT(partial ? 'y_partial' : 'y_sub'))}</div>
    <div class="ab-chips">${chips.join('')}</div>
    <div class="ab-ynav">
      <button type="button" class="ab-ynav-b" data-abart="year" data-abkey="${year - 1}" aria-label="${abEsc(rbT('y_prev'))}"${year <= 2020 ? ' disabled' : ''}>‹</button>
      <b>${year}</b>
      <button type="button" class="ab-ynav-b" data-abart="year" data-abkey="${year + 1}" aria-label="${abEsc(rbT('y_next'))}"${year >= thisYear ? ' disabled' : ''}>›</button>
    </div>
  </div><div class="ab-wrap">`;

  // Expenses
  if (!canFin) {
    html += `<div class="ab-card ab-empty"><span class="i">🔒</span>${abEsc(rbT('y_exp_lock'))}</div>`;
  } else if (!fin.total && !income) {
    html += `<div class="ab-card"><div class="ab-h2">💶 ${abEsc(rbT('y_exp'))}</div><p class="ab-note">${abEsc(rbT('y_exp_no'))}</p></div>`;
  } else {
    const monthsElapsed = year < thisYear ? 12 : now.getMonth() + 1;
    const peak = fin.months.reduce((m, v, i) => (v > fin.months[m] ? i : m), 0);
    const maxM = Math.max(1, ...fin.months);
    const tiles = [
      `<div class="ab-tile hero"><small>${abEsc(rbT('y_exp_spent'))}</small><b>${abEsc(fmtEur0(fin.total))}</b></div>`,
      `<div class="ab-tile"><small>${abEsc(rbT('y_exp_avg'))}</small><b>${abEsc(fmtEur0(fin.total / monthsElapsed))}</b></div>`,
      `<div class="ab-tile"><small>${abEsc(rbT('y_exp_peak'))}</small><b>${abEsc(mName(peak))} · ${abEsc(fmtEur0(fin.months[peak]))}</b></div>`,
    ];
    if (fin.saved > 0) tiles.push(`<div class="ab-tile good"><small>${abEsc(rbT('y_exp_saved'))}</small><b>${abEsc(fmtEur0(fin.saved))}</b></div>`);
    if (income > 0) {
      const bal = finRound(income - fin.total);
      tiles.push(`<div class="ab-tile good"><small>${abEsc(abT('mIncome'))}</small><b>${abEsc(fmtEur0(income))}</b></div>`);
      tiles.push(`<div class="ab-tile ${bal >= 0 ? 'good' : 'bad'}"><small>${abEsc(abT('mBalance'))}</small><b>${bal < 0 ? '−' : ''}${abEsc(fmtEur0(Math.abs(bal)))}</b></div>`);
    }
    const bars = fin.months.map((v, i) => `<div class="ab-ybar${i === peak ? ' peak' : ''}" title="${abEsc(mName(i) + ': ' + fmtEur0(v))}"><div class="t"><i style="height:${Math.max(2, Math.round(v / maxM * 100))}%"></i></div><span>${abEsc(mName(i).charAt(0).toUpperCase())}</span></div>`).join('');
    const topMax = Math.max(1, fin.byCat[0] ? fin.byCat[0].total : 1);
    const cats = fin.byCat.slice(0, 5).map(c => `<div class="ab-ycat"><div class="h"><span>${abEsc(c.icon)} ${abEsc(c.label)}</span><b>${abEsc(fmtEur0(c.total))}</b></div><div class="ab-bar"><span style="width:${Math.max(3, Math.round(c.total / topMax * 100))}%;background:${abEsc(c.color)}"></span></div></div>`).join('');
    html += `<div class="ab-card"><div class="ab-h2">💶 ${abEsc(rbT('y_exp'))}<small>${year}</small></div>
      <div class="ab-tiles">${tiles.join('')}</div>
      <div class="ab-ysub">${abEsc(rbT('y_exp_months'))}</div><div class="ab-ybars">${bars}</div>
      <div class="ab-ysub">${abEsc(rbT('y_exp_cat'))}</div>${cats}
      ${fin.big ? `<div class="ab-ysub">${abEsc(rbT('y_exp_big'))}</div><div class="ab-row"><span class="d">${abEsc(abShort(fin.big.date))}</span><span class="n">${abEsc(fin.big.icon)} ${abEsc(fin.big.title)}</span><span class="a">${abEsc(fmtEur0(fin.big.amount))}</span></div>` : ''}
      ${fin.funds.length > 1 ? fin.funds.map(k => `<div class="ab-row"><span class="n">${abEsc(k.name)}</span><span class="a">${abEsc(fmtEur0(k.total))}</span></div>`).join('') : ''}
      ${income > 0 ? `<p class="ab-note">${abEsc(rbT('y_bal_note'))}</p>` : ''}
    </div>`;
  }

  // Meals cooked
  if (canMeals) {
    if (!meals.cooked) {
      html += `<div class="ab-card"><div class="ab-h2">🍽️ ${abEsc(rbT('y_meals'))}</div><p class="ab-note">${abEsc(rbT('y_meals_no'))}</p></div>`;
    } else {
      const topMax = Math.max(1, meals.top[0] ? meals.top[0].n : 1);
      html += `<div class="ab-card"><div class="ab-h2">🍽️ ${abEsc(rbT('y_meals'))}<small>${year}</small></div>
        <div class="ab-tiles"><div class="ab-tile hero"><small>${abEsc(rbT('y_meals_n'))}</small><b>${num(meals.cooked)}</b></div>
        <div class="ab-tile"><small>${abEsc(rbT('y_meals_r'))}</small><b>${num(meals.different)}</b></div></div>
        ${meals.top.length ? `<div class="ab-ysub">${abEsc(rbT('y_meals_top'))}</div>` + meals.top.map(t => `<div class="ab-ycat"><div class="h"><span>${abEsc(t.title)}</span><b>${t.n}×</b></div><div class="ab-bar"><span style="width:${Math.max(6, Math.round(t.n / topMax * 100))}%;background:#C2703D"></span></div></div>`).join('') : ''}
      </div>`;
    }
  }

  // Appointments and tasks
  if (canCal || canTasks) {
    const tiles = [];
    if (evs) {
      tiles.push(`<div class="ab-tile hero"><small>${abEsc(abT('rEvents'))}</small><b>${num(evs.n)}</b></div>`);
      if (evs.n) tiles.push(`<div class="ab-tile"><small>${abEsc(rbT('y_act_busy'))}</small><b>${abEsc(mName(evs.peak))} · ${num(evs.months[evs.peak])}</b></div>`);
    }
    if (taskCount) {
      tiles.push(`<div class="ab-tile${evs ? '' : ' hero'}"><small>${abEsc(rbT('y_act_tasks'))}</small><b>${num(taskCount.all)}</b></div>`);
      if (taskCount.house > 0) tiles.push(`<div class="ab-tile"><small>${abEsc(rbT('y_act_house'))}</small><b>${num(taskCount.house)}</b></div>`);
    }
    if (tiles.length) {
      const notes = [];
      if (taskCount && taskCount.since) notes.push(rbT('y_act_since', { date: abFmt(taskCount.since, { day: 'numeric', month: 'long', year: 'numeric' }) }));
      if (evs && evs.partial && evs.n) notes.push(rbT('y_act_evpart'));
      html += `<div class="ab-card"><div class="ab-h2">📅 ${abEsc(rbT('y_act'))}<small>${year}</small></div>
        <div class="ab-tiles">${tiles.join('')}</div>${notes.map(t => `<p class="ab-note">${abEsc(t)}</p>`).join('')}
      </div>`;
    }
  }

  // Birthdays
  if (bdays) {
    if (!bdays.list.length) {
      html += `<div class="ab-card"><div class="ab-h2">🎂 ${abEsc(rbT('y_bday'))}</div><p class="ab-note">${abEsc(rbT('y_bday_no'))}</p></div>`;
    } else {
      html += `<div class="ab-card"><div class="ab-h2">🎂 ${abEsc(rbT('y_bday'))}<small>${year}</small></div>
        <div class="ab-tiles"><div class="ab-tile hero"><small>${abEsc(rbT('y_bday_n'))}</small><b>${num(bdays.list.length)}</b></div></div>
        ${bdays.special.length ? `<div class="ab-ysub">${abEsc(rbT('y_bday_top'))}</div>` + bdays.special.slice(0, 8).map(b => `<div class="ab-row"><span class="d">${abEsc(abShort(b.iso))}</span><span class="n">${abEsc(rbT('y_bday_age', { name: b.n, age: b.age }))}</span></div>`).join('') : ''}
      </div>`;
    }
  }

  // Trips
  if (!trips.list.length) {
    html += `<div class="ab-card"><div class="ab-h2">🧳 ${abEsc(rbT('y_trips'))}</div><p class="ab-note">${abEsc(rbT('y_trips_no'))}</p></div>`;
  } else {
    let anyPhotos = false;
    const rows = trips.list.map(t => {
      const range = abShort(t.from) + (t.to !== t.from ? ' – ' + abShort(t.to) : '');
      const photos = canBoard ? abTripPhotos(t) : [];
      if (photos.length) anyPhotos = true;
      const strip = photos.length ? `<div class="ab-phs" aria-label="${abEsc(rbT('y_photos'))}">${photos.slice(0, 4).map(n => `<span class="ab-ph" data-abph="${abEsc(n.id)}"></span>`).join('')}<span class="ab-phn">📷 ${num(photos.length)}</span></div>` : '';
      return `<div class="ab-row ab-trip"><span class="i">${abEsc(t.icon)}</span><span class="n"><b>${abEsc(t.name)}</b>${t.where && t.where !== t.name ? `<small class="ab-ysmall">${abEsc(t.where)}</small>` : ''}${strip}</span><span class="a ab-ydates">${abEsc(range)}</span></div>`;
    }).join('');
    html += `<div class="ab-card"><div class="ab-h2">🧳 ${abEsc(rbT('y_trips'))}<small>${year}</small></div>
      <div class="ab-tiles"><div class="ab-tile hero"><small>${abEsc(rbT('y_trips_n'))}</small><b>${num(trips.list.length)}</b></div>
      <div class="ab-tile"><small>${abEsc(rbT('y_trips_d'))}</small><b>${num(trips.days)}</b></div>
      ${trips.longest && trips.list.length > 1 ? `<div class="ab-tile"><small>${abEsc(rbT('y_trips_long'))}</small><b>${abEsc(trips.longest.name)}</b></div>` : ''}</div>
      <div class="ab-ysub"></div>${rows}${anyPhotos ? `<p class="ab-note">${abEsc(rbT('y_photos_note'))}</p>` : ''}
    </div>`;
  }
  body.innerHTML = html + '</div>';
  abFillTripPhotos(body);
}

/* ---------- Registration with pinn. (outlook page "year") ---------- */
(function rbRegisterAddon() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  window.pinnAddon.register({
    id: 'review',
    outlook: {
      art: 'year', icon: '🎁', color: 'var(--c-mustard)',
      due: (d) => abYearKey(d),
      defaultKey: () => abYearDefault(),
      banner: (key) => ({ title: rbT('b_y', { year: key }), sub: rbT('b_y_s') }),
      render: (body, key) => abRenderYear(body, key),
    },
  });
})();

// Marks this file as loaded
(window.PINN_PARTS = window.PINN_PARTS || []).push('review');
