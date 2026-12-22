/* pinn. add-on "vehicles" – js/vehicles.js
   Until pinn. 1.173 this file was part of pinn. itself; since pinn. 1.174.0 Vehicles is an add-on (until add-on 2.0.0 "fahrzeuge",
   now addons/vehicles/, release tag addon-vehicles-<version>). pinn. loads it after the start (js/extensions.js, after js/plates.js
   of the add-on and the texts i18n/vehicles.<language>.js). All top-level names share one global scope with pinn.
   Stored values (kind, drive, tires, log types, fuels …) are English since 2.0.0: pinn. converts the former German ones
   (table in js/vocab.js, FUND.vehicles / FUND.vehicleLog).

   Contents:
   - Vehicles (fz…) – cars, motorcycles, motorhomes, trailers, e-scooters, e-bikes and bicycles
     with the tabs list, balance and calculators; vehicle detail view with key figures, consumption chart,
     appointments & maintenance, contracts, costs and log (refuelling, charging, workshop, tires, HU …)
   - Notices & deadlines (HU, inspection, tire change, tread depth/age, insurance plate, own deadlines) with
     automatic tasks (fzStart) and the assignment of contracts
   - Link between vehicles and documents (both directions), takeover of older vehicle documents from Finance
   - Popups for vehicle, entry, deadline, sale, contracts and documents, and the wiring of the buttons
   - The animated street scene in the header of the detail view (fzSceneHtml)
   - The page itself (FZ_PAGE, created while this file loads) and the registration with pinn. at the end of the file.
   What stays in pinn.: the data (finance.vehicles, finance.vehicleLog in the finance data of the family – also while the add-on
   is off), the shared popups and form helpers (js/formwindow.js: fzOpenModal, fzIn, fzSel, fzCard, fzTaskId …), Documents,
   Contracts and Finance. pinn. asks this add-on through the providers "vehicles.*" (see COMPATIBILITY.md). */

/* ==========================================================
   Vehicles (fz…)
   ----------------------------------------------------------
   - Cars, motorcycles, motorhomes, trailers, e-scooters, e-bikes and bicycles are kept small in the
     finance data of the family (finance.vehicles) - so they can be created and changed offline, are merged
     entry by entry between the devices and are not visible for guest accounts:
       { id, kind, name, make, model, plate, color, drive, tank, battery, odoStart, firstReg ('YYYY-MM'),
         purchaseDate, purchasePrice, value, valueDate, holder, vin, hsn, tsn, note,
         hu: { due: 'YYYY-MM', months }, service: { months, km, lastDate, lastOdo },
         tires: { mode: 'seasonal' (change) | 'allseason' | 'none',
                  mounted: 'summer' | 'winter', toWinter, toSummer, size,
                  storage, sets: { summer|winter|allseason: { dot, tread } } },
         taxRecId (recurring booking for the vehicle tax), vk (insurance plate), vkDoneYear,
         plateStyle ('' = automatic from the region, 'neutral' or a country code – js/plates.js),
         deadlines: [{ id, label, date }], docLinks: [document IDs from Documents],
         autoTasks: { on, days, to: [member IDs], made: { <key>: { id, at } } },
         archived: { date, price } | null, created, updated }
   - Log (finance.vehicleLog): refuelling, charging, maintenance, repair, tires, HU, care, parking & tolls,
     accessories, odometer reading, other: { id, vehicle, type, date, odo, fuel, qty, price, full, where,
     station, desc, amount, booked, paidBy, note, huResult, inspection, tireSwitch, created }.
     Booked entries are at the same time an ordinary expense (collection "expenses", same ID,
     category "Auto & Mobilität", link "vehicle:<ID>") - so they count in the budget. Receipts are
     stored like those of expenses under "expense:<ID>" in finance_documents.
   - Vehicle documents (registration certificate, HU report, workshop invoice, purchase contract …) have been stored
     since 0.76 under Documents (collection "documents") - with a suitable category and prefilled details.
     The link is kept on the vehicle (docLinks) and maintained in both directions: upload or link it at the
     vehicle, or assign it in Documents in the popup under "Fahrzeug".
     Older vehicle documents from finance_documents ("vehicle:<ID>") are taken over automatically.
   - Contracts (insurance, leasing, financing, breakdown cover …) get the field vehicle.
   - Notices (HU, inspection, tire change "von O bis O" = from October to Easter, tread depth/age of the tires,
     insurance plate, own deadlines) create a task automatically. The task ID is
     calculated from family, vehicle and occasion - so two devices never create two tasks.
   ========================================================== */
const FZ_KINDS = [
  { id: 'car', get label() { return tk('vehicle.kind.car'); }, icon: '🚗', drives: ['petrol', 'diesel', 'hybrid', 'phev', 'electric', 'lpg', 'cng', 'hydrogen'], defaultDrive: 'petrol', hu: 24, huFirst: 36, tires: true, plate: true, insure: true },
  { id: 'motorcycle', get label() { return tk('vehicle.kind.motorcycle'); }, icon: '🏍️', drives: ['petrol', 'electric'], defaultDrive: 'petrol', hu: 24, huFirst: 24, tires: false, plate: true, insure: true },
  { id: 'camper', get label() { return tk('vehicle.kind.camper'); }, icon: '🚐', drives: ['diesel', 'petrol', 'hybrid', 'electric', 'lpg', 'cng'], defaultDrive: 'diesel', hu: 24, huFirst: 24, tires: true, plate: true, insure: true },
  { id: 'trailer', get label() { return tk('vehicle.kind.trailer'); }, icon: '🏕️', drives: [], defaultDrive: '', hu: 24, huFirst: 36, tires: false, plate: true, insure: true },
  { id: 'escooter', get label() { return tk('vehicle.kind.escooter'); }, icon: '🛴', drives: ['electric', 'petrol'], defaultDrive: 'electric', hu: 0, tires: false, plate: false, insure: true, vk: true },
  { id: 'ebike', get label() { return tk('vehicle.kind.ebike'); }, icon: '🚴', drives: ['electric'], defaultDrive: 'electric', hu: 0, tires: false, plate: false, bike: true },
  { id: 'bicycle', get label() { return tk('vehicle.kind.bicycle'); }, icon: '🚲', drives: [], defaultDrive: '', hu: 0, tires: false, plate: false, bike: true },
];
const FZ_DRIVES = [
  { id: 'petrol', get label() { return tk('vehicle.drive.petrol'); }, icon: '⛽', fuels: ['petrol'] },
  { id: 'diesel', get label() { return tk('vehicle.drive.diesel'); }, icon: '⛽', fuels: ['diesel', 'adblue'] },
  { id: 'hybrid', get label() { return tk('vehicle.drive.hybrid'); }, icon: '♻️', fuels: ['petrol'] },
  { id: 'phev', get label() { return tk('vehicle.drive.phev'); }, icon: '🔌', fuels: ['petrol', 'electricity'] },
  { id: 'electric', get label() { return tk('vehicle.drive.electric'); }, icon: '⚡', fuels: ['electricity'] },
  { id: 'lpg', get label() { return tk('vehicle.drive.lpg'); }, icon: '🔥', fuels: ['lpg', 'petrol'] },
  { id: 'cng', get label() { return tk('vehicle.drive.cng'); }, icon: '🔥', fuels: ['cng', 'petrol'] },
  { id: 'hydrogen', get label() { return tk('vehicle.drive.hydrogen'); }, icon: '💧', fuels: ['h2'] },
];
const FZ_NO_DRIVE = { id: '', get label() { return tk('vehicle.noDrive'); }, icon: '', fuels: [] };
// price = suggestion until an own price is known; co2 = kg CO₂ per unit (rough, combustion or electricity mix)
const FZ_FUELS = {
  petrol: { get label() { return tk('vehicle.fuel.petrol'); }, unit: 'l', price: 1.75, co2: 2.37, sorts: ['Super E10', 'Super E5', 'Super Plus'] },
  diesel: { get label() { return tk('vehicle.fuel.diesel'); }, unit: 'l', price: 1.65, co2: 2.65, sorts: ['Diesel', 'HVO100', 'Premium-Diesel'] },
  adblue: { get label() { return tk('vehicle.fuel.adblue'); }, unit: 'l', price: 0.95, co2: 0, extra: true },
  lpg: { get label() { return tk('vehicle.fuel.lpg'); }, unit: 'l', price: 0.95, co2: 1.64 },
  cng: { get label() { return tk('vehicle.fuel.naturalGasCng'); }, unit: 'kg', price: 1.55, co2: 2.75 },
  electricity: { get label() { return tk('vehicle.fuel.electricity'); }, unit: 'kWh', price: 0.35, co2: 0.38 },
  h2: { get label() { return tk('vehicle.fuel.hydrogen'); }, unit: 'kg', price: 13.85, co2: 0 },
};
const FZ_CHARGE_WHERE = [
  { id: 'home', get label() { return tk('vehicle.chargeAt.home'); }, price: 0.35 },
  { id: 'public', get label() { return tk('vehicle.chargeAt.public'); }, price: 0.59 },
  { id: 'work', get label() { return tk('vehicle.chargeAt.work'); }, price: 0 },
];
const FZ_LOG_TYPES = [
  { id: 'refuel', get label() { return tk('vehicle.log.refuel'); }, icon: '⛽', group: 'energy' },
  { id: 'charge', get label() { return tk('vehicle.log.charge'); }, icon: '🔌', group: 'energy' },
  { id: 'service', get label() { return tk('vehicle.log.service'); }, icon: '🔧', group: 'workshop' },
  { id: 'repair', get label() { return tk('vehicle.log.repair'); }, icon: '🛠️', group: 'workshop' },
  { id: 'tires', get label() { return tk('vehicle.log.tires'); }, icon: '🛞', group: 'tires' },
  { id: 'hu', get label() { return tk('vehicle.log.hu'); }, icon: '🔍', group: 'workshop' },
  { id: 'care', get label() { return tk('vehicle.log.care'); }, icon: '🧽', group: 'onroad' },
  { id: 'parking', get label() { return tk('vehicle.log.parking'); }, icon: '🅿️', group: 'onroad' },
  { id: 'accessories', get label() { return tk('vehicle.log.accessories'); }, icon: '🧩', group: 'other' },
  { id: 'km', get label() { return tk('vehicle.log.km'); }, icon: '📍', group: '' },
  { id: 'other', get label() { return tk('vehicle.log.other'); }, icon: '📦', group: 'other' },
];
const FZ_GROUPS = [
  { id: 'energy', get label() { return tk('vehicle.group.energy'); }, icon: '⛽', color: '#D9822B' },
  { id: 'workshop', get label() { return tk('vehicle.group.workshop'); }, icon: '🔧', color: '#3D5A80' },
  { id: 'tires', get label() { return tk('vehicle.group.tires'); }, icon: '🛞', color: '#546E7A' },
  { id: 'contracts', get label() { return tk('vehicle.group.contracts'); }, icon: '🛡️', color: '#4A6FA5' },
  { id: 'fixed', get label() { return tk('vehicle.group.fixed'); }, icon: '🏛️', color: '#8E6BBF' },
  { id: 'onroad', get label() { return tk('vehicle.group.onroad'); }, icon: '🅿️', color: '#2A9D8F' },
  { id: 'other', get label() { return tk('vehicle.group.other'); }, icon: '🧩', color: '#9A9A9A' },
  { id: 'depreciation', get label() { return tk('vehicle.group.depreciation'); }, icon: '📉', color: '#B5543C' },
];
// cat = category under Documents; plate/hu = only for vehicles with a license plate or HU respectively
const FZ_DOC_TYPES = [
  { id: 'registration', get label() { return tk('vehicle.docType.registration'); }, icon: '🪪', cat: 'vehicles', plate: true },
  { id: 'inspection', get label() { return tk('vehicle.docType.inspection'); }, icon: '🔍', cat: 'vehicles', hu: true },
  { id: 'workshop', get label() { return tk('vehicle.docType.workshop'); }, icon: '🔧', cat: 'vehicles' },
  { id: 'invoice', get label() { return tk('vehicle.docType.invoice'); }, icon: '🧾', cat: 'purchases' },
  { id: 'contract', get label() { return tk('vehicle.docType.contract'); }, icon: '📄', cat: 'purchases' },
  { id: 'warranty', get label() { return tk('vehicle.docType.warranty'); }, icon: '🏅', cat: 'purchases' },
  { id: 'insurance', get label() { return tk('vehicle.docType.insurance'); }, icon: '🛡️', cat: 'insurance' },
  { id: 'tax', get label() { return tk('vehicle.docType.tax'); }, icon: '🏛️', cat: 'taxes', plate: true },
  { id: 'other', get label() { return tk('vehicle.docType.other'); }, icon: '📎', cat: 'vehicles' },
];
const FZ_DOC_LINK_MAX = 300;
const FZ_COLORS = ['#2F4B41', '#3D5A80', '#1E4AA8', '#B5543C', '#C0392B', '#D9822B', '#D4A017', '#5E8C31', '#2A9D8F', '#8E6BBF', '#546E7A', '#1F1F1F'];
const FZ_FIN_CATEGORY = 'transport';
const FZ_REMIND_DAYS = [7, 14, 30, 60];
// Month name in the chosen language (i = 0 … 11); style 'long' or 'short'
// HU results: none / minor / major defects (until 2.0.3 stored as German words, pinn-schema.js step 13); fzHuResultLabel shows them
const FZ_HU_RESULTS = ['none', 'minor', 'major'];
function fzHuResultLabel(r, long) {
  if (r === 'none') return long ? tk('vehicle.noDefects2') : tk('vehicle.noDefects');
  if (r === 'minor') return tk('vehicle.minorDefects');
  if (r === 'major') return long ? tk('vehicle.majorDefectsReInspection') : tk('vehicle.majorDefects');
  return r;
}

let fzTab = 'list';          // 'list' | 'balance' | 'calculators'
let fzDetailId = null;       // opened vehicle (detail view)
let fzLogFilter = 'all';
let fzLogLimit = 25;
let fzShowArchived = false;
let fzBalVehicle = '';       // '' = all vehicles
let fzBalPeriod = 'year';    // 'year' | '12m' | 'total'
let fzBalYear = new Date().getFullYear();
let fzToolVehicle = '';
let fzToolsBuilt = false;
let fzLogPending = [];       // receipts for a new entry (uploaded after saving)
let fzAutoTimer = null;
let fzLastAutoRun = 0;
let fzRunningAuto = false;

/* ---------- Animated street scene in the detail header ----------
   Sky (sun & clouds by day, moon & stars at night – same rule as the home scene), hills in the vehicle
   colour, a row of trees and street lamps that slowly passes by, a road with moving lane markings and
   other traffic in both lanes (oncoming traffic on the far lane, overtaking vehicles on the near lane).
   Only transform/opacity animations; the classes hs-anim / hs-mover make sure everything stands still in
   power-saving mode and is hidden with "reduce motion". */
function fzSceneTrees(night) {
  const leaf = night ? ['#22392B', '#2A4635', '#1D3226'] : ['#4F8A3C', '#5E9C47', '#3F7A33'];
  const trunk = night ? '#4A3A2A' : '#7A5230';
  const pole = night ? '#59606A' : '#8A929C';
  // [x, type, shade] – r = round tree, p = pine, b = bush, l = street lamp; one tile is 400 px wide and repeats
  const items = [[16, 'r', 0], [44, 'p', 1], [70, 'b', 2], [96, 'r', 1], [128, 'l'], [158, 'p', 0], [184, 'r', 2], [212, 'b', 0],
    [238, 'r', 0], [266, 'p', 2], [296, 'l'], [326, 'r', 1], [352, 'b', 1], [378, 'p', 0]];
  let g = '';
  items.forEach(([x, t, c]) => {
    if (t === 'r') {
      g += `<rect x="${x - 1.5}" y="25" width="3" height="15" rx="1" fill="${trunk}"/>`
        + `<circle cx="${x}" cy="18" r="10" fill="${leaf[c]}"/><circle cx="${x - 6}" cy="23" r="6" fill="${leaf[(c + 1) % 3]}"/><circle cx="${x + 6}" cy="22" r="6.5" fill="${leaf[(c + 1) % 3]}"/>`;
    } else if (t === 'p') {
      g += `<rect x="${x - 1.2}" y="31" width="2.4" height="9" fill="${trunk}"/>`
        + `<polygon points="${x - 8},33 ${x},14 ${x + 8},33" fill="${leaf[c]}"/><polygon points="${x - 6},24 ${x},6 ${x + 6},24" fill="${leaf[c]}"/>`;
    } else if (t === 'b') {
      g += `<circle cx="${x - 4}" cy="36" r="5" fill="${leaf[c]}"/><circle cx="${x + 3}" cy="35" r="6" fill="${leaf[(c + 2) % 3]}"/>`;
    } else {
      g += `<rect x="${x - 1}" y="8" width="2" height="32" fill="${pole}"/><path d="M${x} 9 q0 -3 6 -3" stroke="${pole}" stroke-width="2" fill="none"/>`
        + `<ellipse cx="${x + 7}" cy="7" rx="3.4" ry="1.8" fill="${night ? '#FFD66B' : '#D7D2C8'}"${night ? ' class="hs-lamp hs-anim"' : ''}/>`
        + (night ? `<circle cx="${x + 7}" cy="9" r="7" fill="#FFD66B" opacity=".18"/>` : '');
    }
  });
  const tile = `<svg viewBox="0 0 400 40" width="400" height="40" aria-hidden="true">${g}</svg>`;
  return `<div class="fz-trees hs-anim">${tile}${tile}${tile}${tile}</div>`;
}
function fzSceneHtml(v) {
  const night = fzSceneIsNight();
  const k = fzKind(v && v.kind);
  const sky = night
    ? [[8, 12], [22, 30], [35, 8], [48, 22], [62, 14], [74, 36], [86, 10], [93, 26], [15, 40], [55, 38]].map(([x, y], i) => `<span class="hs-star${i % 3 === 0 ? ' tw hs-anim' : ''}" style="left:${x}%;top:${y}px;animation-delay:-${i * 0.7}s"></span>`).join('') + '<span class="hs-moon"></span>'
    : '<span class="hs-sun"></span><div class="hs-cloud hs-anim"><i></i></div><div class="hs-cloud c2 hs-anim"><i></i></div>';
  const hills = `<svg class="fz-hills" viewBox="0 0 400 34" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 34 V20 Q40 6 90 16 T190 12 T300 18 T400 10 V34Z" class="fz-hill-far"/>
      <path d="M0 34 V26 Q60 16 130 24 T260 22 T400 24 V34Z" class="fz-hill-near"/></svg>`;
  // [figure (scFig), duration s, delay s]; far lane = oncoming traffic (to the right), near lane = overtaking (to the left)
  const bikes = !!(k.bike || k.id === 'escooter');
  const far = bikes ? [[scFig('car', 0), 9, 2], [scFig('bike', 1), 16, 9], [scFig('bus', 1), 13, 5]] : [[scFig('truck', 1), 11, 3], [scFig('hatch', 2), 8, 7], [scFig('bus', 0), 14, 11], [scFig('moto', 0), 7, 1]];
  const near = bikes ? [[scFig('bike', 3), 12, 4], [scFig('scooter', 0), 15, 10]] : [[scFig('suv', 1), 10, 6], [scFig('taxi'), 13, 1], [scFig('van', 4), 16, 12]];
  const mover = (lane, [emoji, dur, delay]) => `<div class="hs-mover fz-car ${lane} hs-anim${lane === 'far' ? ' ltr' : ''}" style="animation-duration:${dur}s;animation-delay:-${delay}s"><span>${emoji}</span></div>`;
  return `<div class="fz-hero-band hs-scene fz-scene${night ? ' is-night' : ''}" aria-hidden="true">
      ${sky}${hills}${fzSceneTrees(night)}
      <div class="fz-verge"></div>
      <div class="fz-road"><div class="fz-lane hs-anim"></div></div>
      ${far.map(x => mover('far', x)).join('')}${near.map(x => mover('near', x)).join('')}
    </div>`;
}

/* ---------- Basics ---------- */
function fzVehicles() { return (finance && Array.isArray(finance.vehicles)) ? finance.vehicles : []; }
function fzVehicle(id) { return id ? (fzVehicles().find(v => v.id === id) || null) : null; }
function fzIsArchived(v) { return !!(v && v.archived && vtIsIso(v.archived.date)); }
function fzActiveVehicles() { return fzVehicles().filter(v => !fzIsArchived(v)); }
function fzLogs() { return (finance && Array.isArray(finance.vehicleLog)) ? finance.vehicleLog : []; }
function fzLogById(id) { return id ? (fzLogs().find(l => l.id === id) || null) : null; }
function fzLogSort(a, b) { return String(a.date || '').localeCompare(String(b.date || '')) || ((Number(a.odo) || 0) - (Number(b.odo) || 0)) || String(a.id).localeCompare(String(b.id)); }
function fzLogsFor(vid) { return fzLogs().filter(l => l.vehicle === vid).sort(fzLogSort); }
// Symbol of a vehicle: the one picked in the form (line icon set), else the one of its kind
function fzIcon(v) { return (v && v.icon) || fzKind(v && v.kind).icon; }
function fzKind(id) { return FZ_KINDS.find(k => k.id === id) || FZ_KINDS[0]; }
function fzDrive(v) {
  const k = fzKind(v && v.kind);
  if (!k.drives.length) return FZ_NO_DRIVE;
  const id = k.drives.includes(v && v.drive) ? v.drive : k.defaultDrive;
  return FZ_DRIVES.find(d => d.id === id) || FZ_NO_DRIVE;
}
function fzFuels(v) { return fzDrive(v).fuels; }
function fzMainFuels(v) { return fzFuels(v).filter(f => !FZ_FUELS[f].extra); }
function fzCanCharge(v) { return fzFuels(v).includes('electricity'); }
function fzCanFuel(v) { return fzFuels(v).some(f => f !== 'electricity'); }
function fzLogType(id) { return FZ_LOG_TYPES.find(t => t.id === id) || FZ_LOG_TYPES[FZ_LOG_TYPES.length - 1]; }
function fzGroup(id) { return FZ_GROUPS.find(g => g.id === id) || FZ_GROUPS[6]; }
function fzLogFuel(l) { return l.type === 'charge' ? 'electricity' : (FZ_FUELS[l.fuel] ? l.fuel : 'petrol'); }
function fzColor(v) { return /^#[0-9a-fA-F]{6}$/.test((v && v.color) || '') ? v.color : '#2F4B41'; }
function fzName(v) {
  if (!v) return tk('search.type.vehicle');
  const n = String(v.name || '').trim();
  if (n) return n;
  const mm = [v.make, v.model].filter(Boolean).join(' ').trim();
  return mm || fzKind(v.kind).label;
}
function fzShortName(v) { return fzName(v) + (v && v.plate ? ' (' + fzPlateText(v.plate) + ')' : ''); }
function fzPlateText(p) { return String(p || '').toUpperCase().replace(/\s+/g, ' ').trim(); }
// The plate itself (colours, strip and country letters per country) is drawn by js/plates.js
// Insurance plates (e-scooter, moped) are always drawn plain, without country strip
function fzVehiclePlateStyle(v) { return v && fzKind(v.kind).plate ? v.plateStyle : 'neutral'; }
function fzTypesFor(v) {
  const k = fzKind(v.kind);
  return FZ_LOG_TYPES.filter(t => {
    if (t.id === 'refuel') return fzCanFuel(v);
    if (t.id === 'charge') return fzCanCharge(v);
    if (t.id === 'hu') return !!k.hu;
    if (t.id === 'parking') return !k.bike;
    return true;
  });
}

/* ---------- Numbers, dates ---------- */
function fzNum(n, dec = 0) {
  const x = Number(n);
  if (!isFinite(x)) return '–';
  return x.toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
// km → value shown in the field / text (whole miles when imperial)
function fzD(km) { const x = Number(km); return fzImp() && isFinite(x) ? Math.round(x / FZ_MI) : km; }
// cost per km → cost per shown distance unit
function fzPerD(c) { return fzImp() && isFinite(c) ? c * FZ_MI : c; }
function fzKmText(n) { return fzNum(fzD(n), 0) + ' ' + fzU('km'); }
// Whole number typed by the user in km or miles → km
function fzParseKm(t) { const v = fzParseInt(t); return fzImp() && isFinite(v) ? Math.round(v * FZ_MI) : v; }
// Liquid fuels are stored in litres and l/100 km. Where gallons are used (US) the volume is shown in gal; where miles per gallon
// are used (US and UK) the consumption is shown in mpg. Electricity (kWh) and gases (kg) are not converted.
function fzLiq(fuel) { return !!FZ_FUELS[fuel] && FZ_FUELS[fuel].unit === 'l'; }
function fzQV(fuel, q) { return fzLiq(fuel) && PINN_REGION.gallonFuel() ? PINN_REGION.fuelTo(q) : q; }
function fzQU(fuel) { return fzLiq(fuel) && PINN_REGION.gallonFuel() ? 'gal' : fzU(FZ_FUELS[fuel].unit); }
function fzPV(fuel, p) { return fzLiq(fuel) && PINN_REGION.gallonFuel() ? PINN_REGION.fuelPriceTo(p) : p; }
function fzCV(fuel, x) { return fzLiq(fuel) && PINN_REGION.customary() ? PINN_REGION.consTo(x) : x; }
function fzCU(c) { return fzLiq(c.fuel) && PINN_REGION.customary() ? 'mpg' : fzU(c.unit); }
// Tank size (l) of a vehicle for the form
function fzTankV(l) { return PINN_REGION.gallonFuel() ? PINN_REGION.fuelTo(l) : l; }
function fzParseInt(s) {
  const t = String(s == null ? '' : s).replace(/[^\d]/g, '');
  return t ? parseInt(t, 10) : NaN;
}
// Decimal number: comma or dot as decimal separator (1,789 or 1.789 = price per liter). Unlike with
// amounts, a single separator is always the decimal separator – a thousands separator only if there are several or both kinds.
function fzParseDec(s) {
  let t = String(s == null ? '' : s).replace(/[\s\u00a0\u202f'\u2019]/g, '').replace(/[a-zA-Z\/%]+$/, '');
  t = t.replace(/[\u2212\u2013\u2014]/g, '-').replace(/[^\d.,\-]/g, '');
  if (!t) return NaN;
  const lc = t.lastIndexOf(','), ld = t.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) { const dec = lc > ld ? ',' : '.'; t = t.split(dec === ',' ? '.' : ',').join('').replace(dec, '.'); }
  else if (lc >= 0 || ld >= 0) { const sep = lc >= 0 ? ',' : '.'; t = t.split(sep).length > 2 ? t.split(sep).join('') : t.replace(sep, '.'); }
  const x = Number(t);
  return isFinite(x) ? x : NaN;
}
function fzDecInput(v, dec) {
  if (v === '' || v == null || !isFinite(Number(v))) return '';
  const x = Number(v);
  return numDec(dec == null ? String(Math.round(x * 1000) / 1000) : x.toFixed(dec));
}
function fzIsYm(s) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || '')); }
function fzParseYm(s) {
  const t = String(s || '').trim();
  if (fzIsYm(t)) return t;
  let m = /^(\d{1,2})\s*[./-]\s*(\d{2}|\d{4})$/.exec(t);
  if (m) {
    const mo = parseInt(m[1], 10);
    let y = parseInt(m[2], 10);
    if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12) return y + '-' + pad2(mo);
  }
  m = /^(\d{4})-(\d{1,2})-\d{1,2}$/.exec(t);
  if (m && parseInt(m[2], 10) >= 1 && parseInt(m[2], 10) <= 12) return m[1] + '-' + pad2(parseInt(m[2], 10));
  return '';
}
function fzMonthEnd(ym) { return vtMonthEnd(ym + '-01'); }
function fzMonthLabel(ym) { return fzIsYm(ym) ? fzMonthName(Number(ym.slice(5, 7)) - 1) + ' ' + ym.slice(0, 4) : ''; }
function fzSticker(ym) { return fzIsYm(ym) ? ym.slice(5, 7) + '/' + ym.slice(2, 4) : ''; }
function fzWhen(days) {
  if (days < 0) return days === -1 ? tk('vehicle.sinceYesterday') : tk('contract.sinceDaysN', { n: -days });
  if (days === 0) return tk('contract.today');
  if (days === 1) return tk('contract.tomorrow');
  if (days <= 60) return tk('lists.when.inDays', { n: days });
  const mo = Math.round(days / 30.44);
  return mo < 24 ? tk('vehicle.inMonthsN', { n: mo }) : tk('vehicle.inYearsN', { n: Math.round(days / 365) });
}
function fzToneRank(t) { return { urgent: 0, warn: 1, ok: 2, muted: 3 }[t] ?? 4; }

/* ---------- Kilometers ---------- */
function fzOdoPoints(v) {
  const pts = [];
  if (Number(v.odoStart) >= 0 && v.odoStart !== '' && v.odoStart != null) {
    const d = vtIsIso(v.purchaseDate) ? v.purchaseDate : (vtIsIso(v.created) ? v.created : '');
    if (d) pts.push({ date: d, odo: Number(v.odoStart) });
  }
  fzLogsFor(v.id).forEach(l => { if (Number(l.odo) > 0 && vtIsIso(l.date)) pts.push({ date: l.date, odo: Number(l.odo) }); });
  pts.sort((a, b) => a.date.localeCompare(b.date) || a.odo - b.odo);
  return pts;
}
function fzCurrentOdo(v) {
  const pts = fzOdoPoints(v);
  return pts.length ? Math.max(...pts.map(p => p.odo)) : 0;
}
function fzOdoAt(pts, iso) {
  if (!pts.length) return 0;
  if (iso <= pts[0].date) return pts[0].odo;
  const last = pts[pts.length - 1];
  if (iso >= last.date) return last.odo;
  for (let i = 1; i < pts.length; i++) {
    if (iso <= pts[i].date) {
      const a = pts[i - 1], b = pts[i];
      const span = vtDiffDays(a.date, b.date);
      if (span <= 0) return b.odo;
      return a.odo + (b.odo - a.odo) * (vtDiffDays(a.date, iso) / span);
    }
  }
  return last.odo;
}
function fzKmIn(v, s, e) {
  const pts = fzOdoPoints(v);
  if (pts.length < 2) return 0;
  return Math.max(0, Math.round(fzOdoAt(pts, e) - fzOdoAt(pts, s)));
}
// Mileage per day from all readings (at least 30 days apart)
function fzKmPerDay(v) {
  const pts = fzOdoPoints(v);
  if (pts.length < 2) return 0;
  const a = pts[0], b = pts[pts.length - 1];
  const days = vtDiffDays(a.date, b.date);
  if (days < 30 || b.odo <= a.odo) return 0;
  return (b.odo - a.odo) / days;
}

/* ---------- Consumption ---------- */
// Full-tank method: quantity between two full fill-ups / distance driven. Without a full-tank mark
// it is estimated (everything except the first fill-up / distance between the first and the last reading).
function fzConsumption(v, fuel) {
  const logs = fzLogsFor(v.id).filter(l => (l.type === 'refuel' || l.type === 'charge') && fzLogFuel(l) === fuel && Number(l.qty) > 0 && Number(l.odo) > 0)
    .sort((a, b) => (Number(a.odo) - Number(b.odo)) || String(a.date).localeCompare(String(b.date)));
  if (logs.length < 2) return null;
  const unit = FZ_FUELS[fuel].unit + '/100 km';
  const segs = [];
  let lastFull = -1, acc = 0;
  logs.forEach((l, i) => {
    if (lastFull >= 0) acc += Number(l.qty);
    if (l.full) {
      if (lastFull >= 0) {
        const km = Number(l.odo) - Number(logs[lastFull].odo);
        if (km > 0 && acc > 0) segs.push({ date: l.date, km, qty: acc, value: acc / km * 100 });
      }
      lastFull = i; acc = 0;
    }
  });
  if (segs.length) {
    const qty = segs.reduce((s, x) => s + x.qty, 0);
    const km = segs.reduce((s, x) => s + x.km, 0);
    return { fuel, avg: qty / km * 100, segs, km, qty, estimated: false, unit };
  }
  const km = Number(logs[logs.length - 1].odo) - Number(logs[0].odo);
  if (km < 50) return null;
  const qty = logs.slice(1).reduce((s, l) => s + Number(l.qty), 0);
  if (!qty) return null;
  return { fuel, avg: qty / km * 100, segs: [], km, qty, estimated: true, unit };
}
function fzMainConsumption(v) {
  for (const f of fzMainFuels(v)) { const c = fzConsumption(v, f); if (c) return c; }
  return null;
}
// Energy costs per 100 km (all energy sources, without the very first fill-up)
function fzEnergyPer100(v) {
  const logs = fzLogsFor(v.id).filter(l => (l.type === 'refuel' || l.type === 'charge') && fzLogFuel(l) !== 'adblue' && Number(l.amount) > 0);
  const withOdo = logs.filter(l => Number(l.odo) > 0);
  if (withOdo.length < 2) return null;
  const first = withOdo.reduce((a, b) => (Number(a.odo) <= Number(b.odo) ? a : b));
  const maxO = Math.max(...withOdo.map(l => Number(l.odo)));
  const km = maxO - Number(first.odo);
  if (km < 100) return null;
  const cost = logs.filter(l => l !== first && l.date >= first.date).reduce((s, l) => s + Number(l.amount), 0);
  return cost > 0 ? cost / km * 100 : null;
}
// Last price paid per unit
function fzLastPrice(fuel, v, where) {
  const pool = (v ? fzLogsFor(v.id) : fzLogs().slice().sort(fzLogSort)).filter(l => fzLogFuel(l) === fuel && Number(l.price) > 0 && (!where || (l.where || 'home') === where));
  if (pool.length) return Number(pool[pool.length - 1].price);
  if (v) return fzLastPrice(fuel, null, where);
  if (fuel === 'electricity' && where) return (FZ_CHARGE_WHERE.find(w => w.id === where) || FZ_CHARGE_WHERE[0]).price;
  return FZ_FUELS[fuel] ? FZ_FUELS[fuel].price : 0;
}

/* ---------- Contracts & costs ---------- */
function fzContractsFor(vid) { return vtContracts().filter(c => c.vehicle === vid); }
function fzVehicleRecurring(vid) {
  return finance.recurring.filter(r => r.vehicle === vid && !(r.contract && vtContract(r.contract) && vtContract(r.contract).vehicle === vid));
}
function fzStartDate(v) {
  const cands = [];
  if (vtIsIso(v.purchaseDate)) cands.push(v.purchaseDate);
  const logs = fzLogsFor(v.id);
  if (logs.length && vtIsIso(logs[0].date)) cands.push(logs[0].date);
  if (vtIsIso(v.created)) cands.push(v.created);
  return cands.sort()[0] || finTodayIso();
}
function fzEndDate(v) { return fzIsArchived(v) ? v.archived.date : finTodayIso(); }
// Single cost items of a vehicle between s and e (contracts/fixed costs only up to today)
function fzCostItems(v, s, e) {
  const out = [];
  fzLogsFor(v.id).forEach(l => {
    const a = Number(l.amount) || 0;
    if (a > 0 && l.date >= s && l.date <= e) out.push({ date: l.date, amount: a, group: fzLogType(l.type).group || 'other', label: fzLogTitle(l) });
  });
  const today = finTodayIso();
  const to = e < today ? e : today;
  if (to >= s) {
    fzContractsFor(v.id).forEach(c => {
      const r = vtRec(c);
      if (!r) return;
      finRecDates(r, s, to).forEach(d => { const a = finRecurringAmountFor(r, d); if (a > 0) out.push({ date: d, amount: a, group: 'contracts', label: c.name || tk('contract.docType.doc') }); });
    });
    fzVehicleRecurring(v.id).forEach(r => {
      finRecDates(r, s, to).forEach(d => { const a = finRecurringAmountFor(r, d); if (a > 0) out.push({ date: d, amount: a, group: 'fixed', label: r.title || tk('home.fixedCosts') }); });
    });
  }
  return out;
}
// Depreciation (estimated): purchase price → current value or sale price, spread evenly
function fzLossPerDay(v) {
  const price = Number(v.purchasePrice) || 0;
  if (!price || !vtIsIso(v.purchaseDate)) return 0;
  let endVal = null, endDate = '';
  if (fzIsArchived(v) && v.archived.price !== '' && v.archived.price != null && isFinite(Number(v.archived.price))) { endVal = Number(v.archived.price); endDate = v.archived.date; }
  else if (Number(v.value) > 0 && vtIsIso(v.valueDate)) { endVal = Number(v.value); endDate = v.valueDate; }
  if (endVal == null) return 0;
  const days = vtDiffDays(v.purchaseDate, endDate);
  if (days < 30) return 0;
  const perDay = (price - endVal) / days;
  return perDay > 0 ? perDay : 0;
}
function fzValueLoss(v, s, e) {
  const perDay = fzLossPerDay(v);
  if (!perDay) return 0;
  const a = s > v.purchaseDate ? s : v.purchaseDate;
  const own = fzEndDate(v);
  const b = e < own ? e : own;
  if (b < a) return 0;
  return perDay * (vtDiffDays(a, b) + 1);
}
// Balance of a vehicle: { total, groups, byMonth, km, months }
function fzBalanceFor(v, s, e) {
  const items = fzCostItems(v, s, e);
  const groups = {};
  const byMonth = {};
  let total = 0;
  items.forEach(it => {
    groups[it.group] = (groups[it.group] || 0) + it.amount;
    const mk = it.date.slice(0, 7);
    byMonth[mk] = (byMonth[mk] || 0) + it.amount;
    total += it.amount;
  });
  const loss = fzValueLoss(v, s, e);
  if (loss > 0) { groups.depreciation = loss; total += loss; }
  const today = finTodayIso();
  const vs = fzStartDate(v);
  const ve = fzEndDate(v);
  const a = s > vs ? s : vs;
  let b = e < today ? e : today;
  if (b > ve) b = ve;
  const days = b >= a ? vtDiffDays(a, b) + 1 : 0;
  const km = b >= a ? fzKmIn(v, a, b) : 0;
  return { v, items, total, groups, byMonth, loss, km, days, months: Math.max(1, days / 30.44) };
}
function fzMonthlyCost(v) {
  const today = finTodayIso();
  const b = fzBalanceFor(v, vtAddDays(vtAddMonths(today, -12, false), 1), today);
  return b.total > 0 ? b.total / b.months : 0;
}
function fzCostPerKm(v) {
  const today = finTodayIso();
  const b = fzBalanceFor(v, vtAddDays(vtAddMonths(today, -12, false), 1), today);
  return b.km >= 200 && b.total > 0 ? b.total / b.km : null;
}

/* ---------- Notices & deadlines ---------- */
function fzLead(v) {
  const d = parseInt(v && v.autoTasks && v.autoTasks.days, 10);
  return FZ_REMIND_DAYS.includes(d) ? d : 30;
}
function fzTireSetting(v) {
  const t = (v && v.tires && typeof v.tires === 'object') ? v.tires : {};
  const W = parseInt(t.toWinter, 10), S = parseInt(t.toSummer, 10);
  return {
    mode: ['seasonal', 'allseason', 'none'].includes(t.mode) ? t.mode : 'seasonal',
    mounted: t.mounted === 'winter' ? 'winter' : 'summer',
    toWinter: W >= 9 && W <= 12 ? W : 10,
    toSummer: S >= 2 && S <= 5 ? S : 4,
    size: t.size || '', storage: t.storage || '',
    sets: (t.sets && typeof t.sets === 'object') ? t.sets : {},
  };
}
// Next or current tire change: { need, start, key, days }
function fzTireChange(v, today) {
  const t = fzTireSetting(v);
  if (t.mode !== 'seasonal') return null;
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  let need, sy, start;
  if (t.mounted === 'summer') {
    need = 'winter';
    sy = m < t.toSummer ? y - 1 : y;
    start = vtIso(sy, t.toWinter, 1);
  } else {
    need = 'summer';
    sy = m >= t.toWinter ? y + 1 : y;
    start = vtIso(sy, t.toSummer, 1);
  }
  // the key is part of the task ID (fzTaskId) and of autoTasks.made: it keeps the spelling of version 1.x, otherwise tasks would be created twice
  return { need, start, key: 'reifen:' + (need === 'summer' ? 'sommer' : 'winter') + ':' + sy, days: vtDiffDays(today, start) };
}
function fzServiceState(v, today) {
  const sv = (v.service && typeof v.service === 'object') ? v.service : {};
  const months = parseInt(sv.months, 10) || 0;
  const kmInt = parseInt(sv.km, 10) || 0;
  const hasOdo = sv.lastOdo !== '' && sv.lastOdo != null && isFinite(Number(sv.lastOdo));
  if (!months && !kmInt) return null;
  if (!vtIsIso(sv.lastDate) && !hasOdo) return { missing: true };
  const dueDate = months && vtIsIso(sv.lastDate) ? vtAddMonths(sv.lastDate, months, false) : '';
  let kmLeft = null, kmDate = '';
  if (kmInt && hasOdo) {
    kmLeft = Number(sv.lastOdo) + kmInt - fzCurrentOdo(v);
    const perDay = fzKmPerDay(v);
    if (kmLeft <= 0) kmDate = today;
    else if (perDay > 0) kmDate = vtAddDays(today, Math.round(kmLeft / perDay));
  }
  const eff = [dueDate, kmDate].filter(Boolean).sort()[0] || '';
  return { dueDate, kmLeft, kmDate, eff, key: 'service:' + (sv.lastDate || '') + ':' + (hasOdo ? Number(sv.lastOdo) : '') };
}
// All notices of a vehicle. withInfo: also missing details and "all good" entries.
// -> [{ key, type, tone, icon, title, sub, when, date, task?, act, id? }]
function fzDueItems(v, today = finTodayIso(), withInfo = false) {
  const out = [];
  if (!v || fzIsArchived(v)) return out;
  const k = fzKind(v.kind);
  const name = fzShortName(v);
  const lead = fzLead(v);
  const stamp = '\n\n' + tk('vehicle.task.fromStamp', { name: fzName(v) });

  // HU / TÜV (periodic vehicle inspection)
  if (k.hu) {
    const due = v.hu && fzIsYm(v.hu.due) ? v.hu.due : '';
    if (due) {
      const end = fzMonthEnd(due);
      const first = due + '-01';
      const days = vtDiffDays(today, end);
      const tone = days <= 30 ? 'urgent' : days <= 90 ? 'warn' : 'ok';
      out.push({
        key: 'hu:' + due, type: 'hu', tone, icon: '🔍', date: end, act: 'hu',
        title: days < 0 ? tk('vehicle.motOverdue') : tk('vehicle.mot'),
        sub: tk(days < 0 ? 'vehicle.huWasDue' : 'vehicle.huDue', { month: fzMonthLabel(due), sticker: fzSticker(due) }),
        when: days < 0 ? tk('school.overdue') : fzWhen(days),
        task: {
          title: tk('vehicle.task.hu', { name }), due: first > today ? first : today, createAfter: vtAddDays(first, -lead),
          notes: tk('vehicle.task.huNotes', { month: fzMonthLabel(due) }) + (days < -60 ? '\n' + tk('vehicle.task.huLate') : '') + stamp,
        },
      });
    } else if (withInfo) {
      out.push({ key: 'info:hu', type: 'info', tone: 'muted', icon: '🔍', title: tk('vehicle.motDateMissing'), sub: tk('vehicle.enterMonthYearFrom'), when: '', date: '9999', act: 'edit' });
    }
  }

  // Inspection / maintenance
  const svc = fzServiceState(v, today);
  if (svc && svc.missing && withInfo) {
    out.push({ key: 'info:service', type: 'info', tone: 'muted', icon: '🔧', title: tk('vehicle.lastServiceMissing'), sub: tk('vehicle.enterDateOdometerReading'), when: '', date: '9999', act: 'edit' });
  } else if (svc && svc.eff) {
    const days = vtDiffDays(today, svc.eff);
    const over = days < 0 || (svc.kmLeft !== null && svc.kmLeft <= 0);
    const tone = over ? 'urgent' : (days <= 30 || (svc.kmLeft !== null && svc.kmLeft <= 1000)) ? 'warn' : 'ok';
    const parts = [];
    if (svc.dueDate) parts.push(tk(svc.dueDate < today ? 'vehicle.wasDueOn' : 'vehicle.latestOn', { date: vtFmt(svc.dueDate) }));
    if (svc.kmLeft !== null) parts.push(svc.kmLeft > 0 ? tk('vehicle.kmLeft', { km: fzKmText(svc.kmLeft) }) : tk('vehicle.kmOver', { km: fzKmText(-svc.kmLeft) }));
    out.push({
      key: svc.key, type: 'service', tone, icon: '🔧', date: svc.eff, act: 'service',
      title: k.bike ? tk('vehicle.bikeService') : tk('vehicle.service'),
      sub: parts.join(' · '), when: over ? tk('pet.due2') : fzWhen(days),
      task: {
        title: tk('vehicle.task.service', { name }), due: svc.eff > today ? svc.eff : today, createAfter: vtAddDays(svc.eff, -lead),
        notes: tk('vehicle.task.serviceNotes', { info: parts.length ? ' (' + parts.join(', ') + ')' : '' }) + stamp,
      },
    });
  }

  // Tires
  if (k.tires) {
    const t = fzTireSetting(v);
    const ch = fzTireChange(v, today);
    if (ch) {
      const winter = ch.need === 'winter';
      const label = winter ? tk('vehicle.winterTyres') : tk('vehicle.summerTyres');
      const monthName = fzMonthName(Number(ch.start.slice(5, 7)) - 1);
      if (ch.days <= 0) {
        out.push({
          key: ch.key, type: 'tires', tone: ch.days <= -30 ? 'urgent' : 'warn', icon: '🛞', date: ch.start, act: 'tires', need: ch.need,
          title: winter ? tk('vehicle.fitWinterTyres') : tk('vehicle.fitSummerTyres'), sub: tk('vehicle.changeDueSince', { month: monthName }) + (t.storage ? ' · ' + tk('vehicle.tyresStoredAt', { place: i18nT(t.storage) }) : ''),
          when: tk('vehicle.now'),
          task: {
            title: '🛞 ' + (winter ? tk('vehicle.task.fitWinterTyres', { name }) : tk('vehicle.task.fitSummerTyres', { name })), due: today, createAfter: vtAddDays(ch.start, -Math.min(Math.max(lead, 7), 21)),
            notes: (winter ? tk('vehicle.ruleThumbOO') : tk('vehicle.winterSeasonOverSummer')) + (t.storage ? '\n' + tk('vehicle.task.storedAt', { place: t.storage }) : '') + stamp,
          },
        });
      } else {
        out.push({
          key: ch.key, type: 'tires', tone: ch.days <= 21 ? 'warn' : 'ok', icon: '🛞', date: ch.start, act: 'tires', need: ch.need,
          title: tk('vehicle.nextTyreChange'), sub: tk('vehicle.tyresFrom', { tyres: label, month: monthName + ' ' + ch.start.slice(0, 4) }), when: fzWhen(ch.days),
          task: {
            title: '🛞 ' + (winter ? tk('vehicle.task.fitWinterTyres', { name }) : tk('vehicle.task.fitSummerTyres', { name })), due: ch.start, createAfter: vtAddDays(ch.start, -Math.min(Math.max(lead, 7), 21)),
            notes: (winter ? tk('vehicle.ruleThumbOO2') : tk('vehicle.switchBackSummerTyres')) + (t.storage ? '\n' + tk('vehicle.task.storedAt', { place: t.storage }) : '') + stamp,
          },
        });
      }
    }
    // Tread depth and age
    const relevant = t.mode === 'allseason' ? ['allseason'] : t.mode === 'seasonal' ? ['summer', 'winter'] : [];
    const setLabel = { summer: tk('vehicle.summerTyres'), winter: tk('vehicle.winterTyres'), allseason: tk('vehicle.allSeasonTyres') };
    relevant.forEach(sid => {
      const set = t.sets[sid] || {};
      const tread = Number(set.tread);
      if (tread > 0) {
        const min = sid === 'summer' ? 3 : 4;
        if (tread <= 1.6) out.push({ key: 'tread:' + sid, type: 'info', tone: 'urgent', icon: '🛞', title: tk('vehicle.treadDepth', { tyres: setLabel[sid], mm: fzNum(tread, 1) }), sub: tk('vehicle.belowLegalMinimum1'), when: '', date: '0000', act: 'edit' });
        else if (tread < min) out.push({ key: 'tread:' + sid, type: 'info', tone: 'warn', icon: '🛞', title: tk('vehicle.treadDepth', { tyres: setLabel[sid], mm: fzNum(tread, 1) }), sub: tk('vehicle.treadRecommended', { min }), when: '', date: '9990', act: 'edit' });
      }
      const dot = parseInt(set.dot, 10);
      if (dot > 1990) {
        const age = Number(today.slice(0, 4)) - dot;
        if (age >= 8) out.push({ key: 'age:' + sid, type: 'info', tone: 'warn', icon: '🛞', title: tk('vehicle.tyresAge', { tyres: setLabel[sid], n: age }), sub: tk('vehicle.rubberHardensOverTime'), when: '', date: '9991', act: 'edit' });
        else if (age >= 6 && withInfo) out.push({ key: 'age:' + sid, type: 'info', tone: 'muted', icon: '🛞', title: tk('vehicle.tyresAge', { tyres: setLabel[sid], n: age }), sub: tk('vehicle.haveCheckedCarefullyNext'), when: '', date: '9995', act: 'edit' });
      }
    });
  }

  // Insurance plate (e-scooter, moped): valid from 1 March to the end of February each time
  if (k.vk && v.vk !== false) {
    const y = Number(today.slice(0, 4));
    let start = vtIso(y, 3, 1);
    if (today >= start || Number(v.vkDoneYear) >= y) start = vtIso(Number(v.vkDoneYear) >= y + 1 ? y + 2 : y + 1, 3, 1);
    const days = vtDiffDays(today, start);
    if (days <= 45 || withInfo) {
      out.push({
        key: 'vk:' + start.slice(0, 4), type: 'vk', tone: days <= 7 ? 'urgent' : days <= 45 ? 'warn' : 'ok', icon: '🪪', date: start, act: 'vk',
        title: tk('vehicle.newInsurancePlate'), sub: tk('vehicle.vkSub', { year: start.slice(0, 4) }), when: fzWhen(days),
        task: {
          title: tk('vehicle.task.vk', { name }), due: vtAddDays(start, -7) > today ? vtAddDays(start, -7) : today, createAfter: vtAddDays(start, -Math.max(lead, 30)),
          notes: tk('vehicle.task.vkNotes') + stamp,
        },
      });
    }
  }

  // Own deadlines
  (Array.isArray(v.deadlines) ? v.deadlines : []).forEach(d => {
    if (!d || !vtIsIso(d.date)) return;
    const days = vtDiffDays(today, d.date);
    const tone = days <= 7 ? 'urgent' : days <= 30 ? 'warn' : 'ok';
    out.push({
      key: 'frist:' + d.id + ':' + d.date, type: 'deadline', id: d.id, tone, icon: '📅', date: d.date, act: 'deadline',
      title: d.label || tk('school.deadline'), sub: tk(days < 0 ? 'vehicle.wasOn' : 'vehicle.onDate', { date: vtFmt(d.date) }), when: days < 0 ? tk('school.overdue') : fzWhen(days),
      task: { title: '📅 ' + (d.label || tk('school.deadline')) + ': ' + name, due: d.date > today ? d.date : today, createAfter: vtAddDays(d.date, -lead), notes: tk('vehicle.deadlineOn', { date: vtFmt(d.date) }) + stamp },
    });
  });

  // Contracts (insurance & co.) with a notice period
  fzContractsFor(v.id).forEach(c => {
    const vw = vtStatusView(c, today);
    if (vw.tone === 'warn' || vw.tone === 'urgent') {
      out.push({ key: 'vertrag:' + c.id, type: 'contract', id: c.id, tone: vw.tone, icon: '🛡️', title: c.name || tk('contract.docType.doc'), sub: vw.label, when: vw.sub ? vw.sub.split(' · ')[0] : '', date: vw.sortKey, act: 'contract' });
    }
  });
  if (withInfo && k.insure && !fzContractsFor(v.id).length) {
    out.push({ key: 'info:insure', type: 'info', tone: 'muted', icon: '🛡️', title: tk('vehicle.noInsuranceAssigned'), sub: tk('vehicle.assignContractFromFinance'), when: '', date: '9999', act: 'assign' });
  }

  return out
    .filter(it => withInfo || it.tone === 'urgent' || it.tone === 'warn')
    .sort((a, b) => fzToneRank(a.tone) - fzToneRank(b.tone) || String(a.date).localeCompare(String(b.date)));
}

/* ---------- Automatic tasks ---------- */
function fzAutoSettings(v) {
  const a = (v && v.autoTasks && typeof v.autoTasks === 'object') ? v.autoTasks : {};
  return { on: a.on !== false, days: fzLead(v), to: Array.isArray(a.to) ? a.to.filter(id => memberById(id)) : [], made: (a.made && typeof a.made === 'object') ? a.made : {}, remindAt: taskRemindValid(a.remindAt) ? a.remindAt : '' };
}
function fzTaskTargets(v) {
  const a = fzAutoSettings(v);
  if (a.to.length) return a.to;
  return v.holder && memberById(v.holder) ? [v.holder] : [];
}
function fzTaskFor(v, key) {
  const rec = fzAutoSettings(v).made[key];
  if (!rec || !rec.id) return null;
  const t = (typeof taskRecords !== 'undefined' ? taskRecords : []).find(a => a.id === rec.id);
  return { id: rec.id, at: rec.at || '', task: t || null, done: !!(t && t.done) };
}
function fzRunAutoTasks() {
  if (fzRunningAuto || !finance || !familyRecordId || !finFamilyKey() || isCurrentUserGuest()) return 0;
  if (typeof queueTaskSave !== 'function') return 0;
  fzRunningAuto = true;
  let created = 0;
  try {
    const today = finTodayIso();
    const fam = finFamilyKey();
    const next = fzVehicles().map(v => {
      const a = fzAutoSettings(v);
      if (fzIsArchived(v) || !a.on) return v;
      const made = { ...a.made };
      let changed = false;
      fzDueItems(v, today, true).forEach(it => {
        if (!it.task || made[it.key] || created >= 12) return;
        if (it.task.createAfter && today < it.task.createAfter) return;
        const id = fzTaskId('fz|' + fam + '|' + v.id + '|' + it.key);
        queueTaskSave({ id, title: String(it.task.title).slice(0, 200), notes: buildAssignedNotes(it.task.notes || '', fzTaskTargets(v)), dueDate: it.task.due, fromTime: '', toTime: '', remindAt: a.remindAt }, true);
        made[it.key] = { id, at: today };
        changed = true;
        created++;
      });
      if (!changed) return v;
      const keys = Object.keys(made).sort((x, y) => String((made[y] && made[y].at) || '').localeCompare(String((made[x] && made[x].at) || '')));
      keys.slice(40).forEach(key => { delete made[key]; });
      return { ...v, autoTasks: { ...(v.autoTasks || {}), on: a.on, days: a.days, to: a.to, made, remindAt: a.remindAt } };
    });
    if (created) {
      finance.vehicles = next;
      persistState();
      rebuildTaskRecords();
      renderTasks();
      flushOutbox();
      if (currentView === 'vehicles') renderVehicles();
    }
  } catch (err) {
    console.warn('Vehicles: automatic tasks failed', err);
  } finally {
    fzRunningAuto = false;
    fzLastAutoRun = Date.now();
  }
  return created;
}
function fzScheduleAutoTasks(delay = 1500) {
  clearTimeout(fzAutoTimer);
  fzAutoTimer = setTimeout(fzRunAutoTasks, delay);
}
// Tick off the task of a completed occasion
function fzCompleteTask(v, key) {
  const t = fzTaskFor(v, key);
  if (!t || !t.task || t.done || typeof queueTaskDone !== 'function') return;
  queueTaskDone(t.id, true);
  rebuildTaskRecords();
  renderTasks();
  flushOutbox();
}
// Since 1.57: tapping a vehicle task opens the matching entry (HU, inspection, tyres …); saving it ticks the task off
const FZ_TASK_ACT_LABELS = { get hu() { return tk('vehicle.enterInspectionMot'); }, get service() { return tk('vehicle.enterService'); }, get tires() { return tk('vehicle.enterTyreChange'); }, get vk() { return tk('vehicle.enterInsurancePlate'); }, get deadline() { return tk('vehicle.deadlineDone'); } };
function fzTaskAction(task) {
  if (!task || task.done || task.household || !finance || isCurrentUserGuest()) return null;
  for (const v of fzVehicles()) {
    if (fzIsArchived(v)) continue;
    const made = fzAutoSettings(v).made;
    const key = Object.keys(made).find(k => made[k] && made[k].id === task.id);
    if (!key) continue;
    const it = fzDueItems(v, finTodayIso(), true).find(x => x.key === key);
    if (!it || !FZ_TASK_ACT_LABELS[it.act]) return null;
    return { label: FZ_TASK_ACT_LABELS[it.act], run: () => fzDueDone(v.id, key) };
  }
  return null;
}
// Start after the app has loaded: check once, then every 30 minutes (only while visible)
function fzStart() {
  if (isCurrentUserGuest()) return;
  fzScheduleAutoTasks(4000);
  // Move older vehicle documents (Finance) to Documents
  setTimeout(() => {
    if (!fzVehicles().length || isCurrentUserGuest()) return;
    Promise.all([loadFinDocs(), loadDocuments()]).then(() => fzMigrateLegacyDocs()).catch(() => { /* offline */ });
  }, 8000);
  setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - fzLastAutoRun > 25 * 60 * 1000) fzRunAutoTasks();
  }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - fzLastAutoRun > 10 * 60 * 1000) fzScheduleAutoTasks(3000);
  });
}

/* ---------- Titles & labels ---------- */
function fzLogTitle(l) {
  const t = fzLogType(l.type);
  if (l.type === 'refuel' || l.type === 'charge') {
    const f = FZ_FUELS[fzLogFuel(l)];
    const q = Number(l.qty) > 0 ? fzNum(fzQV(fzLogFuel(l), l.qty), f.unit === 'kWh' ? 1 : 2) + ' ' + fzQU(fzLogFuel(l)) + ' ' : '';
    return q + (l.sort || f.label) + (l.type === 'charge' && l.where ? ' · ' + ((FZ_CHARGE_WHERE.find(w => w.id === l.where) || {}).label || '') : '');
  }
  if (l.type === 'km') return (tk('vehicle.odometerReading') + ' ') + fzKmText(l.odo);
  if (l.type === 'hu') return tk('vehicle.log.hu') + (l.huResult ? ' · ' + fzHuResultLabel(l.huResult) : '');
  return l.desc || t.label;
}
function fzExpenseTitle(l, v) {
  const t = fzLogType(l.type);
  if (l.type === 'refuel') return (tk('vehicle.fuelling') + ' ') + fzName(v);
  if (l.type === 'charge') return (tk('vehicle.charging') + ' ') + fzName(v);
  return (l.desc || t.label) + ' · ' + fzName(v);
}
function fzDocTypeLabel(id) {
  const t = FZ_DOC_TYPES.find(x => x.id === id) || (typeof finDocType === 'function' ? finDocType(id) : null);
  return t || FZ_DOC_TYPES[FZ_DOC_TYPES.length - 1];
}
function fzLinkLabel(id) {
  const v = fzVehicle(id);
  return v ? fzIcon(v) + ' ' + fzName(v) : '';
}

/* ---------- Page ---------- */
function fzEur(v) { return fmtEur(v || 0); }
function renderVehicles() {
  renderFundPills();
  const pane = document.getElementById('fzPane');
  if (!pane || !finance) return;
  document.querySelectorAll('.fz-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.fztab === fzTab));
  const hb = document.getElementById('fzHeaderBtn');
  const inDetail = fzTab === 'list' && fzDetailId && fzVehicle(fzDetailId);
  hb.textContent = inDetail ? tk('vehicle.entry') : tk('vehicle.vehicle');
  hb.classList.toggle('hidden', fzTab === 'calculators');
  if (fzTab === 'balance') { fzToolsBuilt = false; renderVehicleBalance(pane); return; }
  if (fzTab === 'calculators') { if (!fzToolsBuilt) renderVehicleTools(pane); return; }
  fzToolsBuilt = false;
  if (inDetail) { renderVehicleDetail(pane, fzVehicle(fzDetailId)); return; }
  fzDetailId = null;
  renderVehicleList(pane);
}
function fzOpenVehicle(id) {
  if (!fzVehicle(id)) return;
  fzDetailId = id;
  fzTab = 'list';
  fzLogFilter = 'all';
  fzLogLimit = 25;
  if (currentView !== 'vehicles') setView('vehicles'); else renderVehicles();
  const sc = document.getElementById('fzScroll');
  if (sc) sc.scrollTop = 0;
  ensureFinDocToken().then(refreshDocLinks);
  Promise.all([loadFinDocs(), loadDocuments()]).then(() => fzMigrateLegacyDocs()).catch(() => { /* offline */ });
}
function fzBackToList() {
  fzDetailId = null;
  renderVehicles();
  const sc = document.getElementById('fzScroll');
  if (sc) sc.scrollTop = 0;
}
function fzDueRowHtml(v, it, showVehicle) {
  const t = it.task ? fzTaskFor(v, it.key) : null;
  const taskChip = t ? (t.done ? ('<span class="vt-chip">' + tk('vehicle.taskDone') + '</span>') : (t.task ? ('<span class="vt-chip muted">' + tk('home.taskCreated') + '</span>') : '')) : '';
  const doneBtn = ['hu', 'service', 'tires', 'vk', 'deadline'].includes(it.act) && it.tone !== 'ok'
    ? `<span role="button" tabindex="0" class="fz-mini-btn primary" data-fzact="due-done" data-v="${escapeHtml(v.id)}" data-key="${escapeHtml(it.key)}">${tk('school.done2')}</span>` : '';
  return `
    <div class="fz-due-row ${it.tone}" role="button" tabindex="0" data-fzact="due-open" data-v="${escapeHtml(v.id)}" data-key="${escapeHtml(it.key)}">
      <span class="fz-due-ic">${escapeHtml(it.icon || '🔔')}</span>
      <span class="flex-1 min-w-0">
        <span class="block text-sm font-medium truncate">${escapeHtml(it.title)}${showVehicle ? ` <span class="text-ink/45 font-normal">· ${escapeHtml(fzName(v))}</span>` : ''}</span>
        <span class="block text-xs text-ink/55 truncate">${escapeHtml(it.sub || '')}</span>
        ${taskChip ? `<span class="flex gap-1 mt-1">${taskChip}</span>` : ''}
      </span>
      ${it.when ? `<span class="vt-chip ${it.tone === 'ok' ? '' : it.tone}">${escapeHtml(it.when)}</span>` : ''}
      ${doneBtn}
    </div>`;
}

/* ---------- List ---------- */
function renderVehicleList(pane) {
  const today = finTodayIso();
  const active = fzActiveVehicles();
  const archived = fzVehicles().filter(fzIsArchived);
  if (!fzVehicles().length) {
    pane.innerHTML = `
      <div class="rounded-2xl bg-white border border-dashed border-ink/20 p-6 text-center">
        <div class="fz-empty-car mb-2">🚗</div>
        <div class="font-serif text-lg mb-1">${tk('vehicle.noVehiclesYet')}</div>
        <p class="text-xs text-ink/50 mb-4">${tk('vehicle.carsECarsMotorbikes')}</p>
        <div class="flex flex-wrap justify-center gap-2">
          ${FZ_KINDS.map(k => `<button type="button" class="fz-kind-btn px-3 py-2 text-sm" data-fzact="new-kind" data-kind="${k.id}">${k.icon} ${escapeHtml(k.label)}</button>`).join('')}
        </div>
      </div>`;
    return;
  }
  const rows = active.map(v => ({ v, monthly: fzMonthlyCost(v), cons: fzMainConsumption(v), due: fzDueItems(v, today), odo: fzCurrentOdo(v) }));
  const totalMonthly = rows.reduce((s, r) => s + r.monthly, 0);
  const kmYear = rows.reduce((s, r) => s + fzKmPerDay(r.v) * 365, 0);
  const allDue = [];
  rows.forEach(r => r.due.forEach(it => allDue.push({ v: r.v, it })));
  allDue.sort((a, b) => fzToneRank(a.it.tone) - fzToneRank(b.it.tone) || String(a.it.date).localeCompare(String(b.it.date)));

  const summary = fzCard(`
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="text-[11px] uppercase tracking-wide text-ink/40">${tk('vehicle.costsAllVehicles')}</div>
        <div class="font-serif text-2xl">${fzEur(totalMonthly)} <span class="text-sm text-ink/45 font-sans">${tk('contract.perMonthSlash')}</span></div>
        <div class="text-xs text-ink/50">${tk('vehicle.averageLast12Months')}</div>
      </div>
      <div class="text-right shrink-0">
        <div class="text-[11px] uppercase tracking-wide text-ink/40">${tk('nav.vehicles')}</div>
        <div class="font-serif text-2xl">${active.length}</div>
        <div class="text-xs text-ink/50">${kmYear > 0 ? escapeHtml(tk('vehicle.kmPerYear', { km: '≈ ' + fzKmText(Math.round(kmYear / 100) * 100) })) : '&nbsp;'}</div>
      </div>
    </div>`);

  const dueHtml = allDue.length ? `
    <div class="rounded-2xl border border-mustard/40 bg-mustard/10 p-4">
      <div class="text-sm font-medium mb-2">${tk('home.glance')}</div>
      <div class="flex flex-col gap-1.5">${allDue.slice(0, 12).map(x => fzDueRowHtml(x.v, x.it, true)).join('')}</div>
    </div>` : '';

  const cards = rows.map(r => {
    const v = r.v;
    const d = fzDrive(v);
    const sub = [[v.make, v.model].filter(Boolean).join(' '), d.id ? d.icon + ' ' + d.label : '', r.odo ? fzKmText(r.odo) : ''].filter(Boolean).map(escapeHtml).join(' · ');
    const firstDue = r.due[0];
    return `
      <button type="button" class="fz-card" style="--fz:${fzColor(v)}" data-fzact="open" data-v="${escapeHtml(v.id)}">
        <span class="fz-icon">${escapeHtml(fzIcon(v))}</span>
        <span class="flex-1 min-w-0">
          <span class="block text-sm font-medium truncate">${escapeHtml(fzName(v))}</span>
          <span class="block text-xs text-ink/45 truncate">${sub || escapeHtml(fzKind(v.kind).label)}</span>
          <span class="flex items-center gap-1.5 mt-1.5 flex-wrap">
            ${fzPlateHtml(v.plate, false, fzVehiclePlateStyle(v))}
            ${firstDue ? `<span class="vt-chip ${firstDue.tone}">${escapeHtml(firstDue.icon + ' ' + firstDue.title)}</span>` : ('<span class="vt-chip">' + tk('vehicle.everythingFine') + '</span>')}
          </span>
        </span>
        <span class="shrink-0 text-right">
          <span class="block text-sm font-semibold">${r.monthly > 0 ? fzEur(r.monthly) : '–'}</span>
          <span class="block text-[11px] text-ink/45">${tk('depot.perMonth')}</span>
          ${r.cons ? `<span class="block text-[11px] text-ink/45 mt-1">${r.cons.estimated ? '≈ ' : 'Ø '}${fzNum(fzCV(r.cons.fuel, r.cons.avg), 1)} ${escapeHtml(fzLiq(r.cons.fuel) && PINN_REGION.customary() ? 'mpg' : fzU(r.cons.unit.replace('/100 km', '')))}</span>` : ''}
        </span>
      </button>`;
  }).join('');

  const archHtml = archived.length ? `
    <details class="vt-more rounded-2xl bg-white border border-ink/10 shadow-sm px-4 py-3"${fzShowArchived ? ' open' : ''} data-fzdetails="archived">
      <summary class="text-sm cursor-pointer select-none">${tk('vehicle.soldDeregistered', { n: archived.length })}</summary>
      <div class="flex flex-col gap-2 mt-3">${archived.map(v => `
        <button type="button" class="fz-card is-archived" style="--fz:${fzColor(v)}" data-fzact="open" data-v="${escapeHtml(v.id)}">
          <span class="fz-icon">${escapeHtml(fzIcon(v))}</span>
          <span class="flex-1 min-w-0">
            <span class="block text-sm font-medium truncate">${escapeHtml(fzName(v))}</span>
            <span class="block text-xs text-ink/45 truncate">${escapeHtml(tk('home.sinceDate', { date: vtFmt(v.archived.date) }))}${Number(v.archived.price) > 0 ? ' · ' + escapeHtml(tk('vehicle.soldFor', { amount: fzEur(v.archived.price) })) : ''}</span>
          </span>
        </button>`).join('')}</div>
    </details>` : '';

  pane.innerHTML = summary + dueHtml + (cards ? `<div class="flex flex-col gap-2">${cards}</div>` : ('<p class="text-sm text-ink/40 italic text-center py-4">' + tk('vehicle.noActiveVehicle') + '</p>')) + archHtml;
  const det = pane.querySelector('[data-fzdetails="archived"]');
  if (det) det.addEventListener('toggle', () => { fzShowArchived = det.open; });
}

/* ---------- Detail ---------- */
function renderVehicleDetail(pane, v) {
  const today = finTodayIso();
  const k = fzKind(v.kind);
  const d = fzDrive(v);
  const archived = fzIsArchived(v);
  const odo = fzCurrentOdo(v);
  const logs = fzLogsFor(v.id);
  const due = fzDueItems(v, today, true);
  const cons = fzMainFuels(v).map(f => fzConsumption(v, f)).filter(Boolean);
  const e100 = fzEnergyPer100(v);
  const monthly = fzMonthlyCost(v);
  const perKm = fzCostPerKm(v);
  const kmYear = fzKmPerDay(v) * 365;
  const holder = v.holder ? memberById(v.holder) : null;

  // Header
  const actions = archived ? `
      <button type="button" class="fz-act-btn" data-fzact="unarchive" data-v="${escapeHtml(v.id)}"><span class="fz-ti">♻️</span>${tk('vehicle.activeAgain')}</button>
      <button type="button" class="fz-act-btn" data-fzact="edit" data-v="${escapeHtml(v.id)}"><span class="fz-ti">✎</span>${tk('common.edit')}</button>` : `
      ${fzCanFuel(v) ? `<button type="button" class="fz-act-btn primary" data-fzact="log-new" data-type="refuel" data-v="${escapeHtml(v.id)}"><span class="fz-ti">⛽</span>${tk('vehicle.fuelling2')}</button>` : ''}
      ${fzCanCharge(v) ? `<button type="button" class="fz-act-btn${fzCanFuel(v) ? '' : ' primary'}" data-fzact="log-new" data-type="charge" data-v="${escapeHtml(v.id)}"><span class="fz-ti">🔌</span>${tk('vehicle.charging2')}</button>` : ''}
      <button type="button" class="fz-act-btn${fzFuels(v).length ? '' : ' primary'}" data-fzact="log-new" data-type="" data-v="${escapeHtml(v.id)}"><span class="fz-ti">➕</span>${tk('lists.item.entry')}</button>
      <button type="button" class="fz-act-btn" data-fzact="edit" data-v="${escapeHtml(v.id)}"><span class="fz-ti">✎</span>${tk('common.edit')}</button>`;
  const hero = `
    <div class="fz-hero" style="--fz:${fzColor(v)}">
      ${bwBand(bwKey('fahrzeug', v.id), fzSceneHtml(v))}
      <div class="fz-hero-icon"><span>${escapeHtml(k.icon)}</span></div>
      <div class="fz-hero-body">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h3 class="font-serif text-xl leading-tight truncate">${escapeHtml(fzName(v))}</h3>
            <div class="text-xs text-ink/50 truncate">${escapeHtml([[v.make, v.model].filter(Boolean).join(' '), k.label].filter(Boolean).join(' · '))}</div>
          </div>
          ${fzPlateHtml(v.plate, true, fzVehiclePlateStyle(v))}
        </div>
        <div class="flex items-center gap-1.5 flex-wrap mt-2">
          ${d.id ? `<span class="vt-chip">${escapeHtml(d.icon + ' ' + d.label)}</span>` : ''}
          ${odo ? `<span class="vt-chip muted">📍 ${escapeHtml(fzKmText(odo))}</span>` : ''}
          ${holder ? `<span class="vt-chip muted">👤 ${escapeHtml(memberLabel(holder))}</span>` : ''}
          ${archived ? `<span class="vt-chip warn">${tk('vehicle.noLongerFamilySince', { vtFmt: escapeHtml(vtFmt(v.archived.date)) })}</span>` : ''}
        </div>
        <div class="flex gap-2 mt-3">${actions}</div>
      </div>
    </div>`;

  // Notices
  const dueHtml = due.length ? fzCard(`
    <div class="fz-h">${tk('vehicle.notificationsEvents')}</div>
    <div class="flex flex-col gap-1.5">${due.map(it => fzDueRowHtml(v, it, false)).join('')}</div>
    ${!archived ? `<p class="text-[11px] text-ink/45 mt-2">${fzAutoSettings(v).on ? escapeHtml(fzTaskTargets(v).length ? tk('vehicle.autoTasksFor', { n: fzLead(v), names: fzTaskTargets(v).map(id => memberLabelRaw(memberById(id))).join(', ') }) : tk('vehicle.autoTasks', { n: fzLead(v) })) : tk('vehicle.autoTasksOff')}</p>` : ''}`) : '';

  // Key figures
  const consTile = cons.length
    ? fzTile(tk('vehicle.consumption') + (cons.length > 1 ? ' · ' + FZ_FUELS[cons[0].fuel].label : ''), (cons[0].estimated ? '≈ ' : '') + fzNum(fzCV(cons[0].fuel, cons[0].avg), 1) + ' <span class="text-xs font-normal">' + escapeHtml(fzCU(cons[0])) + '</span>', cons.length > 1 ? cons.slice(1).map(c => FZ_FUELS[c.fuel].label + ' ' + fzNum(fzCV(c.fuel, c.avg), 1) + ' ' + fzCU(c)).join(' · ') : (cons[0].estimated ? tk('vehicle.estimatedMarkingFullMakes') : tk('vehicle.fromFillUps', { n: cons[0].segs.length })))
    : (fzFuels(v).length ? fzTile(tk('vehicle.consumption'), '–', tk('vehicle.from2EntriesOdometer')) : fzTile(tk('vehicle.mileage'), kmYear > 0 ? fzKmText(Math.round(kmYear)) : '–', tk('vehicle.perYear')));
  const tiles = `
    <div class="grid grid-cols-2 gap-2">
      ${consTile}
      ${fzTile(tk('vehicle.costsMonth'), monthly > 0 ? fzEur(monthly) : '–', tk('vehicle.last12MonthsEverything'))}
      ${fzTile(fzDL(tk('vehicle.fullCostKm')), perKm != null ? fmtEur(fzPerD(perKm)) : '–', e100 != null ? tk('vehicle.energyPer100', { amount: fzEur(e100) }) : fzDL(tk('vehicle.fromFewHundredKm')))}
      ${fzTile(tk('vehicle.mileage'), kmYear > 0 ? fzKmText(Math.round(kmYear / 10) * 10) : '–', kmYear > 0 ? tk('vehicle.perYearExtrapolated') : tk('vehicle.enterOdometerReadings'))}
    </div>`;

  // Consumption chart
  let chart = '';
  const segCons = cons.find(c => c.segs.length >= 2);
  if (segCons) {
    const segs = segCons.segs.slice(-12);
    chart = fzCard(`
      <div class="fz-h">${tk('vehicle.consumptionPerFillUp', { label: escapeHtml(FZ_FUELS[segCons.fuel].label) })}</div>
      ${fzBarsHtml(segs.map(s => s.value), segs.map(s => s.date.slice(8, 10) + '.' + s.date.slice(5, 7) + '.'), fzColor(v), { avg: segCons.avg, avgLabel: fzNum(fzCV(segCons.fuel, segCons.avg), 1), short: val => fzNum(fzCV(segCons.fuel, val), 1), fmt: val => fzNum(fzCV(segCons.fuel, val), 1) + ' ' + fzCU(segCons) })}
      <p class="text-[11px] text-ink/45 mt-2">${escapeHtml(tk('vehicle.segInfo', { unit: fzCU(segCons), km: fzKmText(segCons.km) }))}</p>`);
  }

  // Appointments & maintenance
  const trows = [];
  if (k.hu) trows.push([tk('vehicle.mot2'), v.hu && fzIsYm(v.hu.due) ? fzMonthLabel(v.hu.due) + ' (' + fzSticker(v.hu.due) + ')' : tk('vehicle.notEntered')]);
  const svc = fzServiceState(v, today);
  const sv = v.service || {};
  if (svc && !svc.missing) trows.push([tk('vehicle.nextService'), [svc.dueDate ? vtFmt(svc.dueDate) : '', svc.kmLeft !== null ? (svc.kmLeft > 0 ? tk('vehicle.inKm', { km: fzKmText(svc.kmLeft) }) : fzDL(tk('vehicle.kmReached'))) : ''].filter(Boolean).join(' · ') || '–']);
  if (vtIsIso(sv.lastDate) || Number(sv.lastOdo) > 0) trows.push([tk('vehicle.lastService'), [vtIsIso(sv.lastDate) ? vtFmt(sv.lastDate) : '', Number(sv.lastOdo) > 0 ? fzKmText(sv.lastOdo) : ''].filter(Boolean).join(' · ')]);
  if (parseInt(sv.months, 10) || parseInt(sv.km, 10)) trows.push([tk('household.interval'), [parseInt(sv.months, 10) ? tk('home.everyNMonths', { n: parseInt(sv.months, 10) }) : '', parseInt(sv.km, 10) ? tk('vehicle.everyKm', { km: fzKmText(parseInt(sv.km, 10)) }) : ''].filter(Boolean).join(' ' + tk('vehicle.or') + ' ')]);
  if (k.tires) {
    const t = fzTireSetting(v);
    const lbl = { summer: tk('vehicle.summerTyres'), winter: tk('vehicle.winterTyres') };
    if (t.mode === 'seasonal') trows.push([tk('vehicle.tyres'), tk('vehicle.mountedChange', { tyres: lbl[t.mounted], months: fzMonthName(t.toWinter - 1, 'short') + '/' + fzMonthName(t.toSummer - 1, 'short') })]);
    else if (t.mode === 'allseason') trows.push([tk('vehicle.tyres'), tk('vehicle.allSeasonTyres')]);
    if (t.size) trows.push([tk('vehicle.tyreSize'), t.size]);
    ['summer', 'winter', 'allseason'].forEach(sid => {
      const s = t.sets[sid];
      if (s && (s.dot || s.tread)) trows.push([{ summer: tk('vehicle.summerSet'), winter: tk('vehicle.winterSet'), allseason: tk('vehicle.allSeasonSet') }[sid], [s.dot ? 'DOT ' + s.dot : '', Number(s.tread) > 0 ? tk('vehicle.treadMm', { mm: fzNum(s.tread, 1) }) : ''].filter(Boolean).join(' · ')]);
    });
    if (t.storage) trows.push([tk('vehicle.stored2'), t.storage]);
  }
  const deadlines = (Array.isArray(v.deadlines) ? v.deadlines : []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const datesCard = fzCard(`
    <div class="flex items-center justify-between gap-2 mb-1">
      <div class="fz-h" style="margin:0">${tk('vehicle.datesMaintenance')}</div>
      ${archived ? '' : `<button type="button" class="fz-mini-btn" data-fzact="deadline-new" data-v="${escapeHtml(v.id)}">${tk('vehicle.deadline')}</button>`}
    </div>
    ${trows.length ? `<div>${trows.map(r => `<div class="vt-row"><span>${escapeHtml(r[0])}</span><span>${escapeHtml(r[1])}</span></div>`).join('')}</div>` : ('<p class="text-xs text-ink/45">' + tk('vehicle.enterMotServiceInterval') + '</p>')}
    ${deadlines.length ? `<div class="mt-2">${deadlines.map(x => `<div class="vt-row"><span>📅 ${escapeHtml(x.label || tk('school.deadline'))}</span><span><button type="button" class="hover:text-pine" data-fzact="deadline-edit" data-v="${escapeHtml(v.id)}" data-id="${escapeHtml(x.id)}">${escapeHtml(vtFmt(x.date))} ✎</button></span></div>`).join('')}</div>` : ('<p class="text-[11px] text-ink/45 mt-2">' + tk('vehicle.customDeadlinesEG') + '</p>')}`);

  // Contracts
  const contracts = fzContractsFor(v.id);
  const cRows = contracts.map(c => {
    const vw = vtStatusView(c, today);
    const cost = vtCost(c, today);
    const cat = vtCategory(c.category);
    return `
      <button type="button" class="fz-log-row" data-fzact="contract" data-id="${escapeHtml(c.id)}">
        <span class="fz-log-ic" style="background:${vtCatColor(cat)}22">${escapeHtml(cat.icon || '📄')}</span>
        <span class="flex-1 min-w-0">
          <span class="block text-sm font-medium truncate">${escapeHtml(c.name || tk('contract.docType.doc'))}</span>
          <span class="block text-xs text-ink/45 truncate">${escapeHtml([c.provider, vw.label].filter(Boolean).join(' · '))}</span>
        </span>
        <span class="shrink-0 text-right">
          ${cost ? `<span class="block text-sm font-semibold">${fzEur(cost.amount)}</span><span class="block text-[11px] text-ink/45">${escapeHtml(vtIntervalLabel(cost.interval))}</span>` : ('<span class="block text-[11px] text-ink/40">' + tk('home.withoutCosts') + '</span>')}
        </span>
      </button>`;
  }).join('');
  const taxRec = v.taxRecId ? finance.recurring.find(r => r.id === v.taxRecId) : null;
  const fixRows = fzVehicleRecurring(v.id).map(r => `
      <div class="vt-row"><span>${escapeHtml(r.title || tk('home.fixedCosts'))}</span><span>${fzEur(finRecurringAmountFor(r, today))} ${escapeHtml(vtIntervalLabel(finRecInterval(r)))}${finRecIsRunning(r, today) ? '' : (' ' + tk('contract.ended'))}</span></div>`).join('');
  const contractsCard = fzCard(`
    <div class="flex items-center justify-between gap-2 mb-1">
      <div class="fz-h" style="margin:0">${tk('vehicle.insuranceContracts')}</div>
      ${archived ? '' : `<span class="flex gap-1.5"><button type="button" class="fz-mini-btn" data-fzact="contract-assign" data-v="${escapeHtml(v.id)}">${tk('home.assign')}</button><button type="button" class="fz-mini-btn primary" data-fzact="contract-new" data-v="${escapeHtml(v.id)}">${tk('school.new')}</button></span>`}
    </div>
    ${cRows ? `<div class="flex flex-col">${cRows}</div>` : `<p class="text-xs text-ink/45">${k.insure ? tk('vehicle.assignCarInsuranceBreakdown') : tk('vehicle.eGAssignBike')}</p>`}
    ${fixRows ? `<div class="mt-2">${fixRows}</div>` : ''}
    ${!taxRec && k.plate && d.id && !archived ? ('<p class="text-[11px] text-ink/45 mt-2">' + tk('vehicle.tipEnterVehicleTax') + '</p>') : ''}`);

  // Costs this year
  const yStart = today.slice(0, 4) + '-01-01';
  const bal = fzBalanceFor(v, yStart, today.slice(0, 4) + '-12-31');
  const gRows = FZ_GROUPS.map(g => ({ g, val: bal.groups[g.id] || 0 })).filter(x => x.val > 0).sort((a, b) => b.val - a.val);
  const maxG = gRows.length ? gRows[0].val : 0;
  const costsCard = fzCard(`
    <div class="flex items-center justify-between gap-2 mb-2">
      <div class="fz-h" style="margin:0">${tk('vehicle.costs', { slice: escapeHtml(today.slice(0, 4)) })}</div>
      <button type="button" class="fz-mini-btn" data-fzact="to-balance" data-v="${escapeHtml(v.id)}">${tk('vehicle.balance')}</button>
    </div>
    <div class="flex items-baseline gap-2 mb-3"><span class="font-serif text-2xl">${fzEur(bal.total)}</span>${bal.km > 0 ? `<span class="text-xs text-ink/50">${fzDL(tk('vehicle.km', { fzKmText: escapeHtml(fzKmText(bal.km)), fmtEur: escapeHtml(fmtEur(fzPerD(bal.total / bal.km))) }))}</span>` : ''}</div>
    ${gRows.length ? `<div class="flex flex-col gap-2">${gRows.map(x => `
      <div>
        <div class="flex items-center justify-between gap-2 text-xs mb-1"><span class="truncate">${escapeHtml(x.g.icon + ' ' + x.g.label)}</span><span class="shrink-0 font-medium">${fzEur(x.val)}</span></div>
        <div class="vt-bar"><span style="width:${Math.max(4, Math.round(x.val / maxG * 100))}%;background:${x.g.color}"></span></div>
      </div>`).join('')}</div>` : ('<p class="text-xs text-ink/45">' + tk('home.noCostsYearYet') + '</p>')}`);

  // Log
  const filters = [['all', tk('errorLog.all')], ['energy', tk('vehicle.energy2')], ['workshop', tk('vehicle.workshop')], ['tires', tk('vehicle.tyres2')], ['rest', tk('vehicle.other')]];
  const flt = logs.slice().reverse().filter(l => {
    if (fzLogFilter === 'all') return true;
    const g = fzLogType(l.type).group;
    if (fzLogFilter === 'rest') return !['energy', 'workshop', 'tires'].includes(g);
    return g === fzLogFilter;
  });
  const consBySeg = {};
  cons.forEach(c => c.segs.forEach(s => { consBySeg[c.fuel + '|' + s.date] = s.value; }));
  const logRows = flt.slice(0, fzLogLimit).map(l => {
    const t = fzLogType(l.type);
    const segVal = (l.type === 'refuel' || l.type === 'charge') && l.full ? consBySeg[fzLogFuel(l) + '|' + l.date] : null;
    const sub = [vtFmt(l.date), Number(l.odo) > 0 && l.type !== 'km' ? fzKmText(l.odo) : '', l.station || '', Number(l.price) > 0 ? fzNum(fzPV(fzLogFuel(l), l.price), 3) + ' ' + curSym() + '/' + fzQU(fzLogFuel(l)) : ''].filter(Boolean).join(' · ');
    const nDocs = finDocsFor('expense:' + l.id).length;
    return `
      <button type="button" class="fz-log-row" data-fzact="log-edit" data-id="${escapeHtml(l.id)}">
        <span class="fz-log-ic">${escapeHtml(t.icon)}</span>
        <span class="flex-1 min-w-0">
          <span class="block text-sm font-medium truncate">${escapeHtml(fzLogTitle(l))}${nDocs ? ' <span class="text-xs text-ink/45">📎</span>' : ''}</span>
          <span class="block text-xs text-ink/45 truncate">${escapeHtml(sub)}</span>
        </span>
        <span class="shrink-0 text-right">
          ${Number(l.amount) > 0 ? `<span class="block text-sm font-semibold">${fzEur(l.amount)}</span>` : ''}
          ${segVal ? `<span class="block text-[11px] text-ink/45">${fzNum(fzCV(fzLogFuel(l), segVal), 1)} ${escapeHtml(fzLiq(fzLogFuel(l)) && PINN_REGION.customary() ? 'mpg' : fzU(FZ_FUELS[fzLogFuel(l)].unit) + '/100')}</span>` : (Number(l.amount) > 0 && !l.booked ? ('<span class="block text-[10px] text-ink/40">' + tk('home.notFinance') + '</span>') : '')}
        </span>
      </button>`;
  }).join('');
  const historyCard = fzCard(`
    <div class="flex items-center justify-between gap-2 mb-2">
      <div class="fz-h" style="margin:0">${tk('vehicle.history')} <span class="text-ink/40 font-normal normal-case">${logs.length || ''}</span></div>
      ${archived ? '' : `<button type="button" class="fz-mini-btn primary" data-fzact="log-new" data-type="" data-v="${escapeHtml(v.id)}">${tk('vehicle.entry')}</button>`}
    </div>
    ${logs.length ? `<div class="fz-type-row mb-2">${filters.map(f => `<button type="button" class="fz-filter-chip${fzLogFilter === f[0] ? ' active' : ''}" data-fzact="log-filter" data-f="${f[0]}">${escapeHtml(f[1])}</button>`).join('')}</div>` : ''}
    ${logRows ? `<div class="flex flex-col">${logRows}</div>` : `<p class="text-xs text-ink/45">${logs.length ? tk('home.noEntriesFilter') : tk('vehicle.fuellingChargingWorkshopTyres')}</p>`}
    ${flt.length > fzLogLimit ? `<button type="button" class="w-full mt-2 text-xs text-ink/55 hover:text-pine py-1.5" data-fzact="log-more">${tk('vehicle.showMore', { fzLogLimit: flt.length - fzLogLimit })}</button>` : ''}`);

  // Documents: stored under Documents and linked with the vehicle (in both directions)
  const reference = 'vehicle:' + v.id;
  const legacy = finDocsFor(reference);
  const logIds = new Set(logs.map(l => 'expense:' + l.id));
  const receipts = finDocs.filter(x => logIds.has(x.reference));
  const docKey = x => (vtIsIso(x.date) ? x.date : String(x.created || '').slice(0, 10)) || '';
  const linked = (Array.isArray(v.docLinks) ? v.docLinks : []).map(id => docById(id)).filter(Boolean)
    .sort((a, b) => docKey(b).localeCompare(docKey(a)) || String(a.title || '').localeCompare(String(b.title || ''), 'de'));
  const linkedRows = linked.map(x => {
    const cat = docCategory(x.category);
    const dl = docDeadline(x, today);
    const meta = [i18nT(cat.label), vtIsIso(x.date) ? vtFmt(x.date) : '', x.issuer].filter(Boolean).join(' · ');
    const chips = [];
    if (dl) chips.push(`<span class="vt-chip ${dl.tone}">${escapeHtml(dl.label)}</span>`);
    if (x.amount > 0) chips.push(`<span class="text-[11px] text-ink/45">${escapeHtml(fmtEur(x.amount))}</span>`);
    if (x.pending) chips.push(`<span class="vt-chip muted">${navigator.onLine ? tk('home.transferring') : tk('home.willSubmitted')}</span>`);
    return `
      <button type="button" class="fin-doc-row flex items-center gap-2.5 rounded-xl border border-ink/10 px-2.5 py-2 text-left w-full" data-fzact="doc-open" data-id="${escapeHtml(x.id)}">
        <span class="text-xl leading-none shrink-0">${escapeHtml(cat.icon || '🗂️')}</span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium truncate">${escapeHtml(x.title || tk('search.type.doc'))}</span>
          <span class="block text-[11px] text-ink/45 truncate">${escapeHtml(meta)}</span>
          ${chips.length ? `<span class="flex items-center gap-1.5 mt-1 flex-wrap">${chips.join('')}</span>` : ''}
        </span>
        <span class="shrink-0 text-ink/30 text-sm">›</span>
      </button>`;
  }).join('');
  const legacyHtml = legacy.length ? `
    <div class="mt-2">
      <p class="text-[11px] text-ink/45 mb-1.5">${navigator.onLine ? tk('vehicle.olderVehicleDocumentsBeing') : tk('vehicle.olderVehicleDocumentsWill')}</p>
      <div class="flex flex-col gap-1.5">${finDocRowsHtml(legacy, reference)}</div>
    </div>` : '';
  const docTypes = fzDocTypesFor(v);
  const docsCard = fzCard(`
    <div class="flex items-center justify-between gap-2 mb-2">
      <div class="fz-h" style="margin:0">${tk('contract.documents')} <span class="text-ink/40 font-normal normal-case">${(linked.length + legacy.length) || ''}</span></div>
      ${linked.length ? `<button type="button" class="text-xs text-ink/55 hover:text-pine whitespace-nowrap" data-fzact="doc-all" data-v="${escapeHtml(v.id)}">${tk('vehicle.documents')}</button>` : ''}
    </div>
    ${archived ? '' : `<div class="flex items-center gap-2 mb-2">
      <select id="fzDocTypeSelect" class="flex-1 min-w-0 rounded-lg border border-ink/15 px-2 py-1.5 text-xs bg-white" aria-label="${escapeHtml(tk('contract.typeDocument'))}">${docTypes.map(t => `<option value="${t.id}">${escapeHtml(t.icon + ' ' + t.label)}</option>`).join('')}</select>
      <button type="button" class="shrink-0 px-3 py-1.5 rounded-lg bg-pine text-white text-xs font-medium hover:bg-pine/90 transition whitespace-nowrap" data-fzact="doc-add" data-v="${escapeHtml(v.id)}">${tk('contract.upload')}</button>
    </div>`}
    <div class="flex flex-col gap-1.5">${linkedRows || (legacy.length ? '' : ('<p class="text-xs text-ink/40 italic">' + tk('vehicle.registrationCertificateMotReport') + '</p>'))}</div>
    ${legacyHtml}
    ${finDocStatusHint()}
    ${archived ? '' : `<button type="button" class="mt-2 text-xs text-ink/55 hover:text-pine" data-fzact="doc-link" data-v="${escapeHtml(v.id)}">${tk('home.linkExistingFromDocuments')}</button>`}
    ${receipts.length ? `<details class="vt-more mt-3 rounded-xl border border-ink/10 px-3 py-2"><summary class="text-sm cursor-pointer select-none">${tk('vehicle.receiptsFromHistory', { n: receipts.length })}</summary><div class="flex flex-col gap-1.5 pt-2">${finDocRowsHtml(receipts, '')}</div></details>` : ''}`);

  // Vehicle data
  const drows = [];
  if (v.vin) drows.push([k.bike ? tk('vehicle.frameNumber') : tk('vehicle.vin'), v.vin, true]);
  if (v.hsn || v.tsn) drows.push(['HSN / TSN', [v.hsn, v.tsn].filter(Boolean).join(' / '), true]);
  if (fzIsYm(v.firstReg)) drows.push([k.bike ? tk('home.yearManufacture') : tk('vehicle.firstRegistration'), v.firstReg.slice(5, 7) + '/' + v.firstReg.slice(0, 4)]);
  if (Number(v.tank) > 0) drows.push([tk('vehicle.tank'), fzNum(fzTankV(v.tank), 0) + ' ' + (PINN_REGION.gallonFuel() ? 'gal' : fzU('l'))]);
  if (Number(v.battery) > 0) drows.push([tk('vehicle.battery'), fzNum(v.battery, 1) + ' ' + fzU('kWh')]);
  if (vtIsIso(v.purchaseDate) || Number(v.purchasePrice) > 0) drows.push([tk('vehicle.bought'), [vtIsIso(v.purchaseDate) ? vtFmt(v.purchaseDate) : '', Number(v.purchasePrice) > 0 ? fzEur(v.purchasePrice) : '', v.odoStart !== '' && Number(v.odoStart) >= 0 && v.odoStart != null ? 'bei ' + fzKmText(v.odoStart) : ''].filter(Boolean).join(' · ')]);
  if (Number(v.value) > 0) drows.push([tk('vehicle.currentValue'), fzEur(v.value) + (vtIsIso(v.valueDate) ? ' ' + tk('vehicle.asOfDate', { date: vtFmt(v.valueDate) }) : '')]);
  if (fzLossPerDay(v) > 0) drows.push([tk('vehicle.depreciation'), '≈ ' + tk('home.amountPerMonth', { amount: fzEur(fzLossPerDay(v) * 30.44) })]);
  const dataCard = fzCard(`
    <div class="fz-h">${tk('vehicle.vehicleData')}</div>
    ${drows.length ? `<div>${drows.map(r => `<div class="vt-row"><span>${escapeHtml(r[0])}</span><span>${r[2] ? `<button type="button" class="font-mono text-ink/80 hover:text-pine" data-fzact="copy" data-text="${escapeHtml(r[1])}" title="${escapeHtml(tk('common.copy'))}">${escapeHtml(r[1])} ⧉</button>` : escapeHtml(r[1])}</span></div>`).join('')}</div>` : ('<p class="text-xs text-ink/45">' + tk('vehicle.addVinHsnTsn') + '</p>')}
    ${v.note ? `<p class="text-sm text-ink/70 mt-3" style="white-space:pre-line">${escapeHtml(v.note)}</p>` : ''}
    <div class="flex flex-wrap gap-2 mt-4">
      <button type="button" class="fz-mini-btn" data-fzact="edit" data-v="${escapeHtml(v.id)}">${tk('home.edit')}</button>
      ${(typeof paCanShare === 'function' && paCanShare()) ? '<button type="button" class="fz-mini-btn" data-fzchat="1">💬 ' + escapeHtml(tk('chat.discuss')) + '</button>' : ''}
      ${archived ? '' : `<button type="button" class="fz-mini-btn" data-fzact="archive" data-v="${escapeHtml(v.id)}">${tk('vehicle.soldDeregistered2')}</button>`}
    </div>`);

  pane.innerHTML = `
    <button type="button" class="self-start text-sm text-ink/55 hover:text-pine -mb-1" data-fzact="back">${tk('vehicle.allVehicles')}</button>
    ${hero}${dueHtml}${tiles}${chart}${datesCard}${contractsCard}${costsCard}${historyCard}${docsCard}${dataCard}`;
  const chatBtn = pane.querySelector('[data-fzchat]');
  if (chatBtn) chatBtn.addEventListener('click', () => paShare({ k: 'vehicle', id: v.id, ti: fzName(v) }));
}

/* ---------- Balance ---------- */
function fzBalRange() {
  const today = finTodayIso();
  if (fzBalPeriod === '12m') return { s: vtAddDays(vtAddMonths(today, -12, false), 1), e: today, label: tk('vehicle.last12Months') };
  if (fzBalPeriod === 'total') {
    const list = fzBalVehicle ? [fzVehicle(fzBalVehicle)].filter(Boolean) : fzVehicles();
    const s = list.map(fzStartDate).sort()[0] || today;
    return { s, e: today, label: (tk('vehicle.since') + ' ') + vtFmt(s) };
  }
  return { s: fzBalYear + '-01-01', e: fzBalYear + '-12-31', label: String(fzBalYear) };
}
function renderVehicleBalance(pane) {
  if (!fzVehicles().length) {
    pane.innerHTML = fzCard(('<p class="text-sm text-ink/50 text-center py-4">' + tk('vehicle.noVehiclesYetCreate') + '</p>'));
    return;
  }
  if (fzBalVehicle && !fzVehicle(fzBalVehicle)) fzBalVehicle = '';
  const today = finTodayIso();
  const rng = fzBalRange();
  const list = fzBalVehicle ? [fzVehicle(fzBalVehicle)] : fzVehicles().filter(v => fzStartDate(v) <= rng.e && (!fzIsArchived(v) || v.archived.date >= rng.s));
  const bals = list.map(v => fzBalanceFor(v, rng.s, rng.e));
  const total = bals.reduce((s, b) => s + b.total, 0);
  const km = bals.reduce((s, b) => s + b.km, 0);
  const months = Math.max(1, ...bals.map(b => b.months));
  const groups = {};
  bals.forEach(b => Object.keys(b.groups).forEach(g => { groups[g] = (groups[g] || 0) + b.groups[g]; }));
  const gRows = FZ_GROUPS.map(g => ({ g, val: groups[g.id] || 0 })).filter(x => x.val > 0).sort((a, b) => b.val - a.val);
  const maxG = gRows.length ? gRows[0].val : 0;
  const fixed = (groups.contracts || 0) + (groups.fixed || 0) + (groups.depreciation || 0);

  // Monthly or yearly bars
  let barVals = [], barLabels = [];
  if (fzBalPeriod === 'total') {
    const y0 = Number(rng.s.slice(0, 4)), y1 = Number(today.slice(0, 4));
    for (let y = Math.max(y0, y1 - 11); y <= y1; y++) {
      barLabels.push(String(y));
      barVals.push(bals.reduce((s, b) => s + Object.keys(b.byMonth).filter(mk => mk.startsWith(y + '-')).reduce((t, mk) => t + b.byMonth[mk], 0), 0));
    }
  } else {
    let mk = rng.s.slice(0, 7);
    for (let i = 0; i < 12; i++) {
      barLabels.push(fzMonthName(Number(mk.slice(5, 7)) - 1, 'short'));
      barVals.push(bals.reduce((s, b) => s + (b.byMonth[mk] || 0), 0));
      mk = vtAddMonths(mk + '-01', 1, false).slice(0, 7);
    }
  }

  // Energy
  const energy = {};
  list.forEach(v => fzLogsFor(v.id).forEach(l => {
    if ((l.type !== 'refuel' && l.type !== 'charge') || l.date < rng.s || l.date > rng.e) return;
    const f = fzLogFuel(l);
    const e = energy[f] || (energy[f] = { qty: 0, cost: 0 });
    e.qty += Number(l.qty) || 0;
    e.cost += Number(l.amount) || 0;
  }));
  const co2 = Object.keys(energy).reduce((s, f) => s + energy[f].qty * (FZ_FUELS[f].co2 || 0), 0);
  const energyRows = Object.keys(energy).filter(f => energy[f].qty > 0).map(f => {
    const e = energy[f], u = FZ_FUELS[f].unit;
    return `<div class="vt-row"><span>${escapeHtml(FZ_FUELS[f].label)}</span><span>${fzNum(fzQV(f, e.qty), u === 'kWh' ? 0 : 1)} ${fzQU(f)} · ${fzEur(e.cost)}${e.cost > 0 && e.qty > 0 ? ' · Ø ' + fzNum(fzPV(f, e.cost / e.qty), u === 'kWh' ? 2 : 3) + ' ' + curSym() + '/' + fzQU(f) : ''}</span></div>`;
  }).join('');

  const periodBtns = [['year', tk('cal.year')], ['12m', tk('contract.12Months')], ['total', tk('shop.done.total')]].map(p => `<button type="button" class="contract-status-btn px-3 py-1 rounded-md text-xs text-ink/60 transition${fzBalPeriod === p[0] ? ' active' : ''}" data-fzact="bal-period" data-p="${p[0]}">${p[1]}</button>`).join('');
  const controls = `
    <div class="flex items-center gap-2 flex-wrap">
      <div class="inline-flex rounded-lg border border-ink/15 p-0.5 shrink-0">${periodBtns}</div>
      ${fzBalPeriod === 'year' ? `<div class="flex items-center gap-1">
        <button type="button" class="shrink-0 w-8 h-8 rounded-full text-ink/60 hover:text-pine hover:bg-ink/5 grid place-items-center text-xl leading-none select-none" data-fzact="bal-year" data-d="-1" aria-label="${escapeHtml(tk('vehicle.previousYear'))}">‹</button>
        <span class="text-sm font-medium">${fzBalYear}</span>
        <button type="button" class="shrink-0 w-8 h-8 rounded-full text-ink/60 hover:text-pine hover:bg-ink/5 grid place-items-center text-xl leading-none select-none" data-fzact="bal-year" data-d="1" aria-label="${escapeHtml(tk('vehicle.nextYear'))}">›</button>
      </div>` : ''}
      <select id="fzBalVehicleSel" class="min-w-0 flex-1 rounded-lg border border-ink/15 px-2 py-1.5 text-xs bg-white" aria-label="${escapeHtml(tk('search.type.vehicle'))}">
        <option value="">${tk('vehicle.allVehicles2')}</option>
        ${fzVehicles().map(v => `<option value="${escapeHtml(v.id)}"${v.id === fzBalVehicle ? ' selected' : ''}>${escapeHtml(fzIcon(v) + ' ' + fzName(v) + (fzIsArchived(v) ? ' (' + tk('vehicle.sold') + ')' : ''))}</option>`).join('')}
      </select>
    </div>`;

  const head = fzCard(`
    <div class="text-[11px] uppercase tracking-wide text-ink/40">${escapeHtml(rng.label)}${fzBalVehicle ? ' · ' + escapeHtml(fzName(fzVehicle(fzBalVehicle))) : ''}</div>
    <div class="font-serif text-3xl">${fzEur(total)}</div>
    <div class="grid grid-cols-3 gap-2 mt-3">
      ${fzTile(tk('depot.perMonth2'), fzEur(total / months), tk('vehicle.average'))}
      ${fzTile(tk('vehicle.driven'), km > 0 ? fzKmText(km) : '–', tk('vehicle.fromOdometerReadings'))}
      ${fzTile(fzDL(tk('vehicle.perKm')), km >= 100 ? fmtEur(fzPerD(total / km)) : '–', tk('vehicle.fullCosts'))}
    </div>
    ${total > 0 ? `<div class="mt-3"><div class="flex justify-between text-[11px] text-ink/50 mb-1"><span>${tk('vehicle.fixed', { fzEur: fzEur(fixed) })}</span><span>${tk('vehicle.variable', { fzEur: fzEur(total - fixed) })}</span></div><div class="vt-bar"><span style="width:${Math.round(fixed / total * 100)}%;background:#4A6FA5"></span></div></div>` : ''}`);

  const breakdown = fzCard(`
    <div class="fz-h">${tk('vehicle.what')}</div>
    ${gRows.length ? `<div class="flex flex-col gap-2.5">${gRows.map(x => `
      <div>
        <div class="flex items-center justify-between gap-2 text-xs mb-1"><span class="truncate">${escapeHtml(x.g.icon + ' ' + x.g.label)}</span><span class="shrink-0"><b>${fzEur(x.val)}</b> <span class="text-ink/45">${total ? Math.round(x.val / total * 100) : 0} %</span></span></div>
        <div class="vt-bar"><span style="width:${Math.max(3, Math.round(x.val / maxG * 100))}%;background:${x.g.color}"></span></div>
      </div>`).join('')}</div>` : ('<p class="text-xs text-ink/45">' + tk('vehicle.noCostsPeriod') + '</p>')}
    ${!list.some(v => fzLossPerDay(v) > 0) ? ('<p class="text-[11px] text-ink/45 mt-3">' + tk('vehicle.tipEnterPurchasePrice') + '</p>') : ''}`);

  const trend = barVals.some(x => x > 0) ? fzCard(`
    <div class="fz-h">📅 ${fzBalPeriod === 'total' ? tk('contract.perYear') : tk('depot.perMonth2')}</div>
    ${fzBarsHtml(barVals, barLabels, fzBalVehicle ? fzColor(fzVehicle(fzBalVehicle)) : 'var(--c-pine)', { short: val => curPlain0(val), fmt: val => fzEur(val) })}
    <p class="text-[11px] text-ink/45 mt-2">${tk('vehicle.withoutDepreciationInsuranceTax')}</p>`) : '';

  const cmp = !fzBalVehicle && bals.length > 1 ? fzCard(`
    <div class="fz-h">${tk('vehicle.comparison')}</div>
    <div style="overflow-x:auto"><table class="fz-cmp w-full"><thead><tr><th>${tk('search.type.vehicle')}</th><th>${tk('shop.done.total')}</th><th>${tk('contract.perMonthSlash')}</th><th>${fzU('km')}</th><th>/ ${fzU('km')}</th></tr></thead><tbody>
      ${bals.slice().sort((a, b) => b.total - a.total).map(b => `<tr><td><button type="button" class="text-left hover:text-pine" data-fzact="bal-pick" data-v="${escapeHtml(b.v.id)}">${escapeHtml(fzKind(b.v.kind).icon + ' ' + fzName(b.v))}</button></td><td>${fzEur(b.total)}</td><td>${fzEur(b.total / b.months)}</td><td>${b.km ? fzNum(fzD(b.km)) : '–'}</td><td>${b.km >= 100 ? fmtEur(fzPerD(b.total / b.km)) : '–'}</td></tr>`).join('')}
    </tbody></table></div>`) : '';

  const energyCard = energyRows ? fzCard(`
    <div class="fz-h">${tk('vehicle.energy2')}</div>
    <div>${energyRows}</div>
    ${co2 > 0 ? `<p class="text-[11px] text-ink/45 mt-2">${tk('vehicle.tCo2RoughCombustion', { fzNum: fzNum(co2 / 1000, co2 >= 10000 ? 1 : 2) })}</p>` : ''}`) : '';

  pane.innerHTML = controls + head + breakdown + trend + cmp + energyCard;
  const sel = document.getElementById('fzBalVehicleSel');
  if (sel) sel.addEventListener('change', () => { fzBalVehicle = sel.value; renderVehicles(); });
}

/* ---------- Calculators ---------- */
function fzToolIn(id, label, value, unit, opts = {}) {
  // Liquid-fuel fields: consumption l/100 → mpg, price per l → per gal (the calculation converts back, see fzCalc)
  if (PINN_REGION.customary() && unit === 'l/100') { value = fzDecInput(PINN_REGION.consTo(fzParseDec(value)), 1); unit = 'mpg'; }
  else if (PINN_REGION.gallonFuel() && unit === curSym() + '/l') { value = fzDecInput(PINN_REGION.fuelPriceTo(fzParseDec(value))); unit = curSym() + '/gal'; }
  return `<div class="fz-field"><label class="fz-lbl" for="${id}">${escapeHtml(label)}</label><div class="fz-unit"><input id="${id}" class="fz-in fz-calc" type="text" inputmode="${opts.int ? 'numeric' : 'decimal'}" autocomplete="off" value="${escapeHtml(value)}" />${unit ? `<span${unit === curSym() ? ' class="cur-sym"' : ''}>${escapeHtml(unit === curSym() ? unit : fzDL(fzU(unit)))}</span>` : ''}</div></div>`;
}
function fzToolDefaults() {
  const v = fzVehicle(fzToolVehicle) || fzActiveVehicles()[0] || null;
  const fuel = v ? (fzMainFuels(v)[0] || 'petrol') : 'petrol';
  const cons = v ? fzConsumption(v, fuel) : null;
  const petrolCons = v && fzMainFuels(v).includes('petrol') && fzConsumption(v, 'petrol') ? fzConsumption(v, 'petrol').avg : 7;
  return {
    v, fuel, unit: FZ_FUELS[fuel].unit,
    cons: cons ? Math.round(cons.avg * 10) / 10 : (fuel === 'electricity' ? 18 : fuel === 'diesel' ? 5.8 : 7),
    price: Math.round(fzLastPrice(fuel, v, fuel === 'electricity' ? 'home' : '') * 1000) / 1000,
    perKm: v ? fzCostPerKm(v) : null,
    kmYear: v && fzKmPerDay(v) > 0 ? Math.round(fzKmPerDay(v) * 365 / 500) * 500 : 12000,
    petrol: Math.round(petrolCons * 10) / 10,
    pPetrol: Math.round(fzLastPrice('petrol', null) * 1000) / 1000,
    pDiesel: Math.round(fzLastPrice('diesel', null) * 1000) / 1000,
    pLpg: Math.round(fzLastPrice('lpg', null) * 1000) / 1000,
    pHome: Math.round(fzLastPrice('electricity', null, 'home') * 1000) / 1000,
    pPublic: Math.round(fzLastPrice('electricity', null, 'public') * 1000) / 1000,
  };
}
function renderVehicleTools(pane) {
  const d = fzToolDefaults();
  const dec = x => fzDecInput(x);
  const vSel = fzActiveVehicles().length ? `
    <div class="flex items-center gap-2">
      <span class="text-xs text-ink/50 shrink-0">${tk('vehicle.valuesFrom')}</span>
      <select id="fzToolVehicleSel" class="min-w-0 flex-1 rounded-lg border border-ink/15 px-2 py-1.5 text-xs bg-white">
        ${fzActiveVehicles().map(v => `<option value="${escapeHtml(v.id)}"${d.v && v.id === d.v.id ? ' selected' : ''}>${escapeHtml(fzIcon(v) + ' ' + fzName(v))}</option>`).join('')}
      </select>
    </div>` : '';
  const tool = (id, icon, title, sub, body, open) => `
    <details class="fz-tool rounded-2xl bg-white border border-ink/10 shadow-sm px-4 py-3"${open ? ' open' : ''}>
      <summary><span class="text-sm font-medium">${icon} ${escapeHtml(title)}</span><span class="block text-xs text-ink/50 font-normal">${escapeHtml(sub)}</span></summary>
      <div class="pt-3">${body}<div id="${id}" class="fz-res mt-1"></div></div>
    </details>`;
  pane.innerHTML = vSel
    + tool('fzResTrip', '🧭', tk('vehicle.tripCosts'), tk('vehicle.whatDoesTripCost'), `
      <div class="fz-grid2">${fzToolIn('fzT1Km', tk('vehicle.distance'), String(fzD(120)), 'km', { int: true })}${fzToolIn('fzT1Pers', tk('home.people'), '1', '', { int: true })}</div>
      <label class="fz-check"><input type="checkbox" id="fzT1Back" class="fz-calc" checked /> ${tk('vehicle.returnTrip')}</label>
      <div class="fz-grid2">${fzToolIn('fzT1Cons', tk('vehicle.consumption2'), dec(d.cons), d.unit + '/100')}${fzToolIn('fzT1Price', tk('lists.item.price'), dec(d.price), curSym() + '/' + d.unit)}</div>
      ${fzToolIn('fzT1PerKm', fzDL(tk('vehicle.fullCostPerKm')), d.perKm != null ? fzDecInput(fzPerD(d.perKm), 2) : '', curSym() + '/km')}`, true)
    + tool('fzResEv', '⚡', tk('vehicle.electricCombustion'), tk('vehicle.annualCostsComparedWhen'), `
      ${fzToolIn('fzT2Km', tk('vehicle.mileagePerYear'), String(fzD(d.kmYear)), 'km', { int: true })}
      <div class="text-xs font-semibold text-ink/55 mb-2 mt-1">${tk('vehicle.combustion')}</div>
      <div class="fz-grid2">${fzToolIn('fzT2VCons', tk('vehicle.consumption2'), dec(d.petrol), 'l/100')}${fzToolIn('fzT2VPrice', tk('vehicle.fuelPrice'), dec(d.pPetrol), curSym() + '/l')}</div>
      <div class="fz-grid2">${fzToolIn('fzT2VFix', tk('vehicle.taxInsurance'), '650', curSym() + tk('vehicle.perYearUnit'), { int: true })}${fzToolIn('fzT2VMaint', tk('home.maintenance2'), '450', curSym() + tk('vehicle.perYearUnit'), { int: true })}</div>
      ${fzToolIn('fzT2VBuy', tk('home.purchasePrice'), '30000', curSym(), { int: true })}
      <div class="text-xs font-semibold text-ink/55 mb-2 mt-1">${tk('vehicle.electric')}</div>
      <div class="fz-grid2">${fzToolIn('fzT2ECons', tk('vehicle.consumption2'), '17', 'kWh/100')}${fzToolIn('fzT2EHome', tk('vehicle.shareHome'), '80', '%', { int: true })}</div>
      <div class="fz-grid2">${fzToolIn('fzT2EPHome', tk('vehicle.electricityHome'), dec(d.pHome), curSym() + '/kWh')}${fzToolIn('fzT2EPPub', tk('vehicle.electricityGo'), dec(d.pPublic), curSym() + '/kWh')}</div>
      <div class="fz-grid2">${fzToolIn('fzT2EFix', tk('vehicle.taxInsurance'), '550', curSym() + tk('vehicle.perYearUnit'), { int: true })}${fzToolIn('fzT2EMaint', tk('home.maintenance2'), '300', curSym() + tk('vehicle.perYearUnit'), { int: true })}</div>
      ${fzToolIn('fzT2EBuy', tk('home.purchasePrice'), '36000', curSym(), { int: true })}
      <p class="text-[11px] text-ink/45 mb-2">${tk('vehicle.dependingFirstRegistrationE')}</p>`)
    + tool('fzResLpg', '🔥', tk('vehicle.lpgWorth'), tk('vehicle.savingsPerYearPayback'), `
      <div class="fz-grid2">${fzToolIn('fzT3Cost', tk('vehicle.conversion'), '2800', curSym(), { int: true })}${fzToolIn('fzT3Km', tk('vehicle.mileage'), String(fzD(d.kmYear)), fzDL(tk('vehicle.kmYear')), { int: true })}</div>
      <div class="fz-grid2">${fzToolIn('fzT3Cons', tk('vehicle.petrolConsumption'), dec(d.petrol), 'l/100')}${fzToolIn('fzT3PB', tk('vehicle.petrolPrice'), dec(d.pPetrol), curSym() + '/l')}</div>
      <div class="fz-grid2">${fzToolIn('fzT3More', tk('vehicle.extraLpgConsumption'), '20', '%', { int: true })}${fzToolIn('fzT3PL', tk('vehicle.lpgPrice'), dec(d.pLpg), curSym() + '/l')}</div>
      ${fzToolIn('fzT3Extra', tk('vehicle.additionalCostsGasInspection'), '80', curSym() + tk('vehicle.perYearUnit'), { int: true })}`)
    + tool('fzResBike', '🚲', tk('vehicle.bikeInsteadCar'), tk('vehicle.whatDoesCommutingBike'), `
      <div class="fz-grid2">${fzToolIn('fzT4Km', tk('vehicle.oneWayDistance'), String(fzD(7)), 'km')}${fzToolIn('fzT4Days', tk('vehicle.daysPerWeek'), '3', '', { int: true })}</div>
      <div class="fz-grid2">${fzToolIn('fzT4Weeks', tk('vehicle.weeksPerYear'), '40', '', { int: true })}${fzToolIn('fzT4PerKm', fzDL(tk('vehicle.carCostsPerKm')), d.perKm != null ? fzDecInput(fzPerD(d.perKm), 2) : numDec(fzImp() ? '0.48' : '0.30'), curSym() + '/km')}</div>
      <div class="fz-grid2">${fzToolIn('fzT4Cons', tk('vehicle.carConsumption'), dec(d.fuel === 'electricity' ? 7 : d.cons), 'l/100')}${fzToolIn('fzT4Bike', tk('vehicle.bikeCosts'), '150', curSym() + tk('vehicle.perYearUnit'), { int: true })}</div>
      <label class="fz-check"><input type="checkbox" id="fzT4Ebike" class="fz-calc" /> ${tk('vehicle.eBike')}</label>`)
    + tool('fzResDetour', '📍', tk('vehicle.detourCheaperPetrolStation'), tk('vehicle.detourWorthFewCents'), `
      <div class="fz-grid2">${fzToolIn('fzT5Qty', tk('vehicle.fuelAmount'), '45', 'l', { int: true })}${fzToolIn('fzT5Diff', tk('vehicle.priceDifference'), '6', 'ct/l')}</div>
      <div class="fz-grid2">${fzToolIn('fzT5Km', tk('vehicle.detourBack'), String(fzD(6)), 'km')}${fzToolIn('fzT5Cons', tk('vehicle.consumption2'), dec(d.fuel === 'electricity' ? 7 : d.cons), 'l/100')}</div>
      ${fzToolIn('fzT5Price', tk('vehicle.fuelPrice'), dec(d.fuel === 'electricity' ? d.pPetrol : d.price), curSym() + '/l')}`)
    + ('<p class="text-[11px] text-ink/45 px-1">' + tk('vehicle.allCalculatorsEstimatesSuggested') + '</p>');
  fzToolsBuilt = true;
  const sel = document.getElementById('fzToolVehicleSel');
  if (sel) sel.addEventListener('change', () => { fzToolVehicle = sel.value; renderVehicleTools(pane); });
  fzCalc();
}
function fzCalc() {
  // Fields shown in mpg or per gal are converted back to l/100 km and per litre here
  const n = id => {
    const el = document.getElementById(id);
    if (!el) return NaN;
    const v = fzParseDec(el.value), sp = el.parentElement.querySelector('span'), u = sp ? sp.textContent : '';
    if (u === 'mpg') return PINN_REGION.consFrom(v);
    if (/\/gal$/.test(u)) return PINN_REGION.fuelPriceFrom(v);
    return v;
  };
  // Distance and per-distance fields are typed in the shown unit (km or miles) – the calculations run in km
  const nk = id => n(id) * (fzImp() ? FZ_MI : 1);
  const npk = id => n(id) / (fzImp() ? FZ_MI : 1);
  const ok = x => isFinite(x) && x >= 0;
  const set = (id, html, tone = '') => { const el = document.getElementById(id); if (el) { el.innerHTML = html; el.className = 'fz-res mt-1' + (tone ? ' ' + tone : ''); } };
  const unitOf = id => { const el = document.getElementById(id); const sp = el && el.parentElement.querySelector('span'); return sp ? sp.textContent.replace('/100', '') : 'l'; };

  // 1 Trip costs
  let km = nk('fzT1Km');
  if (document.getElementById('fzT1Back') && document.getElementById('fzT1Back').checked) km *= 2;
  const pers = Math.max(1, Math.round(n('fzT1Pers')) || 1);
  const cons = n('fzT1Cons'), price = n('fzT1Price'), pk = npk('fzT1PerKm');
  if (ok(km) && ok(cons) && ok(price) && km > 0) {
    const qty = km * cons / 100;
    const cost = qty * price;
    let html = tk('vehicle.calc.energy', { amount: `<b>${fzEur(cost)}</b>`, qty: (unitOf('fzT1Cons') === 'mpg' ? fzNum(PINN_REGION.fuelTo(qty), 1) + ' ' + (PINN_REGION.gallonFuel() ? 'gal' : 'l') : fzNum(qty, 1) + ' ' + escapeHtml(unitOf('fzT1Cons'))), km: fzKmText(km) });
    if (pers > 1) html += `<br>${tk('vehicle.perPerson')} <b>${fzEur(cost / pers)}</b>`;
    if (ok(pk) && pk > 0) html += `<br>${tk('vehicle.fullCostsDepreciationInsurance')} <b>${fzEur(km * pk)}</b>${pers > 1 ? ' · ' + fzEur(km * pk / pers) + (' ' + tk('vehicle.perPerson2')) : ''}`;
    set('fzResTrip', html);
  } else set('fzResTrip', tk('vehicle.enterDistanceConsumptionPrice'));

  // 2 Electric vs. combustion
  const kmY = nk('fzT2Km');
  if (ok(kmY) && kmY > 0) {
    const vEnergy = kmY * n('fzT2VCons') / 100 * n('fzT2VPrice');
    const share = Math.min(100, Math.max(0, n('fzT2EHome') || 0)) / 100;
    const kwh = kmY * n('fzT2ECons') / 100;
    const eEnergy = kwh * (share * n('fzT2EPHome') + (1 - share) * n('fzT2EPPub'));
    const vYear = vEnergy + (n('fzT2VFix') || 0) + (n('fzT2VMaint') || 0);
    const eYear = eEnergy + (n('fzT2EFix') || 0) + (n('fzT2EMaint') || 0);
    const diff = vYear - eYear;
    const extra = (n('fzT2EBuy') || 0) - (n('fzT2VBuy') || 0);
    const co2V = kmY * n('fzT2VCons') / 100 * FZ_FUELS.petrol.co2, co2E = kwh * FZ_FUELS.electricity.co2;
    if (isFinite(vYear) && isFinite(eYear)) {
      let html = tk('vehicle.calc.combustion', { amount: `<b>${fzEur(vYear)}</b>`, energy: fzEur(vEnergy) }) + '<br>' + tk('vehicle.calc.electric', { amount: `<b>${fzEur(eYear)}</b>`, energy: fzEur(eEnergy) }) + '<br>';
      html += diff > 0 ? `${tk('vehicle.electricSaves')} <b>${fzEur(diff)}</b> ${tk('vehicle.perYear')}` : `${tk('vehicle.combustionCar')} <b>${fzEur(-diff)}</b> ${tk('vehicle.cheaperPerYear')}`;
      if (extra > 0 && diff > 0) html += ' ' + tk('vehicle.calc.payback', { amount: fzEur(extra), years: `<b>${fzNum(extra / diff, 1)}</b>`, km: fzKmText(Math.round(extra / diff * kmY / 1000) * 1000) });
      else if (extra <= 0 && diff > 0) html += (' ' + tk('vehicle.notMoreExpensiveBuy'));
      else html += '.';
      if (isFinite(co2V) && isFinite(co2E)) html += '<br>' + tk('vehicle.calc.co2', { a: fzNum(co2V / 1000, 1), b: fzNum(co2E / 1000, 1) });
      set('fzResEv', html, diff > 0 ? 'good' : '');
    } else set('fzResEv', tk('vehicle.pleaseEnterAllValues'));
  } else set('fzResEv', tk('vehicle.enterMileage'));

  // 3 LPG
  const kmL = nk('fzT3Km'), consB = n('fzT3Cons');
  if (ok(kmL) && ok(consB) && kmL > 0) {
    const petrolCost = kmL * consB / 100 * n('fzT3PB');
    const lpgCost = kmL * consB * (1 + (n('fzT3More') || 0) / 100) / 100 * n('fzT3PL') + (n('fzT3Extra') || 0) + kmL * consB / 100 * 0.05 * n('fzT3PB');
    const save = petrolCost - lpgCost;
    const conv = n('fzT3Cost') || 0;
    if (isFinite(save)) {
      let html = tk('vehicle.calc.lpgCompare', { petrol: fzEur(petrolCost), lpg: fzEur(lpgCost) }) + '<br>';
      if (save > 0) html += tk('vehicle.calc.lpgSave', { amount: `<b>${fzEur(save)}</b>`, years: `<b>${fzNum(conv / save, 1)}</b>`, km: fzKmText(Math.round(conv / save * kmL / 1000) * 1000) });
      else html += tk('vehicle.conversionDoesntPayOff');
      html += ('<br><span class="text-[11px] opacity-80">' + tk('vehicle.inclApprox5Petrol') + '</span>');
      set('fzResLpg', html, save > 0 ? 'good' : 'bad');
    } else set('fzResLpg', tk('vehicle.pleaseEnterAllValues'));
  } else set('fzResLpg', tk('vehicle.enterMileageConsumption'));

  // 4 Bike instead of car
  const kmB = nk('fzT4Km') * 2 * (n('fzT4Days') || 0) * (n('fzT4Weeks') || 0);
  if (ok(kmB) && kmB > 0) {
    const perKmCar = npk('fzT4PerKm') || 0;
    const saved = kmB * perKmCar - (n('fzT4Bike') || 0);
    const co2 = kmB * (n('fzT4Cons') || 0) / 100 * FZ_FUELS.petrol.co2;
    const ebike = document.getElementById('fzT4Ebike') && document.getElementById('fzT4Ebike').checked;
    const kcal = kmB * (ebike ? 15 : 30);
    set('fzResBike', tk('vehicle.calc.bikeKm', { km: fzKmText(Math.round(kmB)) }) + '<br>' + tk('vehicle.calc.bikeSaved', { amount: `<b>${fzEur(saved)}</b>` }) + (saved < 0 ? ' ' + tk('vehicle.calc.bikeDearer') : '') + '<br>' + tk('vehicle.calc.bikeCo2', { kg: `<b>${fzNum(co2, 0)}</b>`, kcal: fzNum(kcal, 0) }), saved > 0 ? 'good' : '');
  } else set('fzResBike', tk('vehicle.enterDistanceDaysWeeks'));

  // 5 Detour
  const qty5 = n('fzT5Qty'), diff5 = n('fzT5Diff'), km5 = nk('fzT5Km');
  if (ok(qty5) && ok(diff5) && ok(km5)) {
    const gain = qty5 * diff5 / 100;
    const cost5 = km5 * (n('fzT5Cons') || 0) / 100 * (n('fzT5Price') || 0);
    const net = gain - cost5;
    set('fzResDetour', `${tk('vehicle.savingWhenFuellingDetour', { fzEur: fzEur(gain), fzEur2: fzEur(cost5) })}<br>${net > 0.2 ? tk('vehicle.detourWorth', { amount: `<b>${fzEur(net)}</b>` }) : net > 0 ? tk('vehicle.hardlyWorthOnlyFew') : tk('vehicle.detourNotWorth', { amount: `<b>${fzEur(-net)}</b>` })}`, net > 0.2 ? 'good' : 'bad');
  } else set('fzResDetour', tk('vehicle.enterValues'));
}

/* ---------- Popups (general) ---------- */
// Month / year as two plain number fields (numeric keypad) – the slash stays fixed in between
function fzYmIn(id, label, ym, opts = {}) {
  const m = fzIsYm(ym) ? ym.slice(5, 7) : '', y = fzIsYm(ym) ? ym.slice(0, 4) : '';
  return `<div class="fz-field"${opts.wrapId ? ` id="${opts.wrapId}"` : ''}><label class="fz-lbl" for="${id}_m">${escapeHtml(label)}</label>
    <div class="fz-ym">
      <input id="${id}_m" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" placeholder="MM" value="${m}" class="fz-in fz-ym-m" aria-label="${escapeHtml(label + ': ' + tk('vehicle.month'))}" />
      <span class="fz-ym-slash" aria-hidden="true">/</span>
      <input id="${id}_y" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="${escapeHtml(tk('vehicle.yyyy'))}" value="${y}" class="fz-in fz-ym-y" aria-label="${escapeHtml(label + ': ' + tk('vehicle.year'))}" />
    </div>${opts.hint ? `<p class="text-[11px] text-ink/45 mt-1">${escapeHtml(opts.hint)}</p>` : ''}</div>`;
}
// Digits only; after two month digits (or 2–9) the cursor jumps to the year, deleting in an empty year goes back to the month
function fzYmWire(root) {
  root.querySelectorAll('.fz-ym').forEach(w => {
    const m = w.querySelector('.fz-ym-m'), y = w.querySelector('.fz-ym-y');
    m.addEventListener('input', () => {
      let t = m.value.replace(/\D/g, '').slice(0, 2);
      if (t.length === 1 && Number(t) > 1) t = '0' + t;
      if (t.length === 2 && (Number(t) < 1 || Number(t) > 12)) t = t.slice(0, 1);
      m.value = t;
      if (t.length === 2) y.focus();
    });
    m.addEventListener('blur', () => { if (m.value.length === 1 && m.value !== '0') m.value = '0' + m.value; });
    y.addEventListener('input', () => { y.value = y.value.replace(/\D/g, '').slice(0, 4); });
    y.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !y.value) { e.preventDefault(); m.focus(); } });
  });
}
// -> { ym: 'YYYY-MM' | '', empty, invalid }
function fzYmVal(id) {
  const m = fzVal(id + '_m').replace(/\D/g, ''), y = fzVal(id + '_y').replace(/\D/g, '');
  if (!m && !y) return { ym: '', empty: true, invalid: false };
  const mo = parseInt(m, 10);
  let yr = parseInt(y, 10);
  if (y.length === 2) yr += 2000;
  if (!(mo >= 1 && mo <= 12) || !(y.length === 2 || y.length === 4) || !(yr >= 1950 && yr <= 2100)) return { ym: '', empty: false, invalid: true };
  return { ym: yr + '-' + pad2(mo), empty: false, invalid: false };
}
function fzYmSet(id, ym) {
  const m = document.getElementById(id + '_m'), y = document.getElementById(id + '_y');
  if (m) m.value = fzIsYm(ym) ? ym.slice(5, 7) : '';
  if (y) y.value = fzIsYm(ym) ? ym.slice(0, 4) : '';
}
function fzAfterChange() {
  persistState();
  if (currentView === 'vehicles') renderVehicles();
  if (currentView === 'finance') { try { renderFinance(); } catch (e) { /* ignore */ } }
  try { renderFinRecurringEditor(); } catch (e) { /* ignore */ }
  fzScheduleAutoTasks(1500);
}

/* ---------- Popup: create / edit vehicle ---------- */
function fzOpenVehicleModal(id, kindPreset) {
  if (isCurrentUserGuest()) return;
  const v = id ? fzVehicle(id) : null;
  const today = finTodayIso();
  const draft = v ? JSON.parse(JSON.stringify(v)) : { kind: kindPreset || 'car', color: FZ_COLORS[fzVehicles().length % FZ_COLORS.length], autoTasks: { on: true, days: 30, to: [] }, holder: currentMember() ? currentMember().id : '' };
  if (!draft.drive) draft.drive = fzKind(draft.kind).defaultDrive;
  fzModalState = { mode: 'vehicle', id: v ? v.id : null, draft };
  const taxRec = v && v.taxRecId ? finance.recurring.find(r => r.id === v.taxRecId) : null;
  const t = fzTireSetting(draft);
  const sv = draft.service || {};
  const hu = draft.hu || {};
  const a = fzAutoSettings(draft);
  const monthOpts = (from, to) => { const o = []; for (let m = from; m <= to; m++) o.push([String(m), fzMonthName(m - 1)]); return o; };
  const setRow = (sid, label) => `
    <div class="fz-grid3 items-end">
      <div class="fz-field"><span class="fz-lbl">${label}</span><span class="text-xs text-ink/50">${tk('vehicle.set')}</span></div>
      ${fzIn('fzvDot_' + sid, tk('vehicle.dotYear'), (t.sets[sid] || {}).dot || '', { mode: 'numeric', ph: 'z. B. 2022', max: 4 })}
      ${fzIn('fzvTread_' + sid, tk('famTile.profile'), (t.sets[sid] || {}).tread ? fzDecInput((t.sets[sid] || {}).tread) : '', { mode: 'decimal', unit: 'mm' })}
    </div>`;
  const html = `
    <h3 class="font-serif text-lg mb-3 pr-6">${v ? tk('vehicle.editVehicle') : tk('vehicle.newVehicle')}</h3>
    <span class="fz-lbl">${tk('contract.kind')}</span>
    <div class="flex flex-wrap gap-1.5 mb-3" id="fzvKinds">${FZ_KINDS.map(k => `<button type="button" class="fz-kind-btn px-2.5 py-1.5 text-xs${k.id === draft.kind ? ' active' : ''}" data-kind="${k.id}">${k.icon} ${escapeHtml(k.label)}</button>`).join('')}</div>
    <div class="fz-field"><span class="fz-lbl">${escapeHtml(tk('household.icon'))}</span>${sympInput(draft.icon || '', tk('household.icon'), { set: 'vehicles', id: 'fzvIcon', ph: fzKind(draft.kind).icon })}</div>
    ${fzIn('fzvName', tk('common.name'), draft.name || '', { ph: tk('vehicle.eGFamilyBus'), max: 60 })}
    <div class="fz-grid2">${fzIn('fzvMake', tk('vehicle.make'), draft.make || '', { ph: tk('vehicle.eGVw'), max: 40 })}${fzIn('fzvModel', tk('vehicle.model'), draft.model || '', { ph: tk('vehicle.eGGolf8'), max: 60 })}</div>
    <div class="fz-grid2">
      ${fzIn('fzvPlate', tk('vehicle.licencePlate'), draft.plate || '', { ph: fzPlateSample(draft.plateStyle), max: 16, wrapId: 'fzvPlateWrap' })}
      ${fzSel('fzvHolder', tk('vehicle.keeperMainDriver'), fzMemberOptions(), draft.holder || '')}
    </div>
    <div id="fzvPlateStyleWrap">
      ${fzSel('fzvPlateStyle', tk('vehicle.plateStyle'), fzPlateStyleOptions(), fzPlateStyleCode(draft.plateStyle))}
      <div class="fz-plate-preview" id="fzvPlatePreview" aria-hidden="true"></div>
      <p class="text-[11px] text-ink/45 -mt-1 mb-3">${escapeHtml(tk('vehicle.plateStyleHint'))}</p>
    </div>
    <span class="fz-lbl">${tk('account.dashBg.color')}</span>
    <div class="flex flex-wrap gap-2 mb-3" id="fzvColors">${FZ_COLORS.map(c => `<button type="button" class="fz-color-btn${c === fzColor(draft) ? ' active' : ''}" style="background:${c}" data-color="${c}" aria-label="${escapeHtml(tk('vehicle.colourN', { c }))}"></button>`).join('')}</div>
    <div id="fzvDriveWrap">
      <span class="fz-lbl">${tk('vehicle.drive')}</span>
      <div class="flex flex-wrap gap-1.5 mb-3" id="fzvDrives"></div>
    </div>
    <div class="fz-grid2">
      ${fzIn('fzvTank', tk('vehicle.tank'), draft.tank ? fzDecInput(fzTankV(draft.tank), PINN_REGION.gallonFuel() ? 1 : null) : '', { mode: 'decimal', unit: PINN_REGION.gallonFuel() ? 'gal' : 'l', wrapId: 'fzvTankWrap' })}
      ${fzIn('fzvBattery', tk('vehicle.batteryNet'), draft.battery ? fzDecInput(draft.battery) : '', { mode: 'decimal', unit: 'kWh', wrapId: 'fzvBatteryWrap' })}
    </div>

    <h4 class="vt-form-h">${tk('vehicle.motServiceTyres')}</h4>
    <div class="fz-grid2" id="fzvHuWrap">
      ${fzYmIn('fzvHuDue', tk('vehicle.motDueSticker'), hu.due)}
      ${fzSel('fzvHuMonths', tk('vehicle.huInterval'), [['24', tk('pet.every2Years')], ['12', tk('contract.interval.yearly')], ['36', tk('vehicle.after3YearsNew')]], String(parseInt(hu.months, 10) || 24))}
    </div>
    <div class="fz-grid2">
      ${fzSel('fzvSvcMonths', tk('vehicle.serviceEvery'), [['', '–'], ['6', tk('contract.6Months')], ['12', tk('contract.12Months')], ['24', tk('contract.24Months')], ['36', tk('contract.36Months')]], String(parseInt(sv.months, 10) || ''))}
      ${fzIn('fzvSvcKm', tk('vehicle.orEvery'), parseInt(sv.km, 10) ? fzNum(fzD(parseInt(sv.km, 10))) : '', { mode: 'numeric', unit: 'km', ph: fzImp() ? '12,000' : tk('vehicle.egKm') })}
    </div>
    <div class="fz-grid2">
      ${fzIn('fzvSvcDate', tk('vehicle.lastService2'), vtIsIso(sv.lastDate) ? sv.lastDate : '', { type: 'date' })}
      ${fzIn('fzvSvcOdo', tk('vehicle.odometerReading2'), sv.lastOdo !== '' && sv.lastOdo != null && isFinite(Number(sv.lastOdo)) ? fzNum(fzD(sv.lastOdo)) : '', { mode: 'numeric', unit: 'km' })}
    </div>
    <div id="fzvTireWrap">
      <div class="fz-grid2">
        ${fzSel('fzvTireMode', tk('vehicle.tyres'), [['seasonal', tk('vehicle.summerWinter')], ['allseason', tk('vehicle.allSeasonTyres')], ['none', tk('vehicle.notSpecified')]], t.mode)}
        ${fzSel('fzvTireMounted', tk('vehicle.currentlyFitted'), [['summer', tk('vehicle.summerTyres')], ['winter', tk('vehicle.winterTyres')]], t.mounted, { wrapId: 'fzvMountedWrap' })}
      </div>
      <div class="fz-grid2" id="fzvChangeWrap">
        ${fzSel('fzvToWinter', tk('vehicle.winterTyresFrom'), monthOpts(9, 12), String(t.toWinter))}
        ${fzSel('fzvToSummer', tk('vehicle.summerTyresFrom'), monthOpts(2, 5), String(t.toSummer))}
      </div>
      <div class="fz-grid2">
        ${fzIn('fzvTireSize', tk('vehicle.tyreSize'), t.size, { ph: 'z. B. 205/55 R16 91V', max: 40 })}
        ${fzIn('fzvTireStore', tk('vehicle.stored3'), t.storage, { ph: tk('vehicle.eGCellarTyre'), max: 60 })}
      </div>
      <details class="vt-more rounded-xl border border-ink/10 px-3 py-2 mb-3">
        <summary class="text-sm cursor-pointer select-none">${tk('vehicle.tyreSetsAgeTread')}</summary>
        <div class="pt-3">
          <div id="fzvSetSW">${setRow('summer', tk('vehicle.summer'))}${setRow('winter', tk('vehicle.winter'))}</div>
          <div id="fzvSetGJ">${setRow('allseason', tk('vehicle.allSeason'))}</div>
          <p class="text-[11px] text-ink/45">${tk('vehicle.dotYearTyreSidewall')}</p>
        </div>
      </details>
    </div>
    <label class="fz-check" id="fzvVkWrap"><input type="checkbox" id="fzvVk"${draft.vk !== false ? ' checked' : ''} /> <span>${tk('vehicle.remindAboutNewInsurance')}</span></label>

    <h4 class="vt-form-h">${tk('vehicle.purchaseValueTax')}</h4>
    <div class="fz-grid2">
      ${fzIn('fzvBuyDate', tk('vehicle.bought2'), vtIsIso(draft.purchaseDate) ? draft.purchaseDate : '', { type: 'date' })}
      ${fzIn('fzvBuyPrice', tk('home.purchasePrice'), Number(draft.purchasePrice) > 0 ? euroInputValue(draft.purchasePrice) : '', { mode: 'decimal', unit: curSym() })}
    </div>
    <div class="fz-grid2">
      ${fzIn('fzvOdoStart', tk('vehicle.odometerPurchase'), draft.odoStart !== '' && draft.odoStart != null && isFinite(Number(draft.odoStart)) ? fzNum(fzD(draft.odoStart)) : '', { mode: 'numeric', unit: 'km' })}
      ${fzYmIn('fzvFirstReg', tk('vehicle.firstRegistration'), draft.firstReg, { wrapId: 'fzvFirstRegWrap' })}
    </div>
    ${fzIn('fzvValue', tk('vehicle.currentValueEstimated'), Number(draft.value) > 0 ? euroInputValue(draft.value) : '', { mode: 'decimal', unit: curSym(), ph: tk('vehicle.eGFromOnline') })}
    <div class="fz-grid2" id="fzvTaxWrap">
      ${fzIn('fzvTax', tk('vehicle.vehicleTax'), taxRec ? euroInputValue(finRecurringAmountFor(taxRec, today)) : '', { mode: 'decimal', unit: curSym() + tk('vehicle.perYearUnit') })}
      ${fzIn('fzvTaxDate', tk('vehicle.debit'), taxRec ? (finRecNext(taxRec, today) || finRecStart(taxRec)) : '', { type: 'date' })}
    </div>

    <h4 class="vt-form-h">${tk('vehicle.automaticTasks')}</h4>
    <label class="fz-check"><input type="checkbox" id="fzvAutoOn"${a.on ? ' checked' : ''} /> <span>${tk('vehicle.automaticallyCreateTasksMot')}</span></label>
    <div id="fzvAutoWrap">
      ${fzSel('fzvAutoDays', tk('vehicle.leadTime'), FZ_REMIND_DAYS.map(d => [String(d), tk('vehicle.daysBefore', { n: d })]), String(a.days))}
      <span class="fz-lbl">${tk('household.responsible')}</span>
      <div class="flex flex-wrap gap-1.5 mb-1" id="fzvAutoTo">${members.map(m => `<button type="button" class="fz-member-chip px-2.5 py-1.5 text-xs${a.to.includes(m.id) ? ' active' : ''}" data-m="${escapeHtml(m.id)}">${escapeHtml(memberLabel(m))}</button>`).join('')}</div>
      <p class="text-[11px] text-ink/45 mb-2">${tk('vehicle.nobodySelectedTaskGoes')}</p>
      <div class="fz-field">${taskRemindHtml('fzv', a.remindAt, { label: tk('household.extraRemind'), def: '09:00' })}</div>
    </div>

    <details class="vt-more mt-3 rounded-xl border border-ink/10 px-3 py-2"${draft.vin || draft.hsn || draft.tsn || draft.note ? ' open' : ''}>
      <summary class="text-sm cursor-pointer select-none">${tk('vehicle.vehicleDataNote')}</summary>
      <div class="pt-3">
        ${fzIn('fzvVin', tk('vehicle.vinFrameNumber'), draft.vin || '', { max: 40 })}
        <div class="fz-grid2" id="fzvKeyWrap">${fzIn('fzvHsn', 'HSN (2.1)', draft.hsn || '', { max: 4 })}${fzIn('fzvTsn', 'TSN (2.2)', draft.tsn || '', { max: 10 })}</div>
        <div class="fz-field"><label class="fz-lbl" for="fzvNote">${tk('fin.csv.note')}</label><textarea id="fzvNote" rows="3" class="fz-in" maxlength="2000" placeholder="${escapeHtml(tk('vehicle.eGTyrePressure'))}">${escapeHtml(draft.note || '')}</textarea></div>
      </div>
    </details>

    <p id="fzvError" class="hidden text-xs text-red-500 mt-3"></p>
    <div class="flex items-center gap-2 mt-5">
      ${v ? ('<button type="button" id="fzvDelete" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50 transition">' + tk('home.delete') + '</button>') : ''}
      <div class="flex-1"></div>
      <button type="button" id="fzvCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${tk('common.cancel')}</button>
      <button type="button" id="fzvSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">${tk('common.save')}</button>
    </div>`;
  fzOpenModal(html, body => {
    fzYmWire(body);
    body.querySelectorAll('#fzvKinds .fz-kind-btn').forEach(b => b.addEventListener('click', () => {
      draft.kind = b.dataset.kind;
      const k = fzKind(draft.kind);
      if (!k.drives.includes(draft.drive)) draft.drive = k.defaultDrive;
      body.querySelectorAll('#fzvKinds .fz-kind-btn').forEach(x => x.classList.toggle('active', x === b));
      const ib = body.querySelector('#fzvIcon + [data-symp]');
      if (ib && !fzVal('fzvIcon')) ib.textContent = k.icon;
      fzVehicleFormUi();
    }));
    body.querySelectorAll('#fzvColors .fz-color-btn').forEach(b => b.addEventListener('click', () => {
      draft.color = b.dataset.color;
      body.querySelectorAll('#fzvColors .fz-color-btn').forEach(x => x.classList.toggle('active', x === b));
    }));
    body.querySelectorAll('#fzvAutoTo .fz-member-chip').forEach(b => b.addEventListener('click', () => b.classList.toggle('active')));
    taskRemindWire('fzv');
    ['fzvTireMode', 'fzvAutoOn'].forEach(id => document.getElementById(id).addEventListener('change', fzVehicleFormUi));
    document.getElementById('fzvPlate').addEventListener('input', fzPlatePreviewUi);
    document.getElementById('fzvPlateStyle').addEventListener('change', fzPlatePreviewUi);
    document.getElementById('fzvCancel').addEventListener('click', () => attemptCloseModal('fzModal', fzCloseModal));
    document.getElementById('fzvSave').addEventListener('click', fzSaveVehicle);
    const del = document.getElementById('fzvDelete');
    if (del) del.addEventListener('click', () => fzDeleteVehicle(v.id));
    fzVehicleFormUi();
    if (!isMobile() && !v) setTimeout(() => document.getElementById('fzvName').focus(), 50);
  });
}
function fzVehicleFormUi() {
  const st = fzModalState;
  if (!st || st.mode !== 'vehicle') return;
  const draft = st.draft;
  const k = fzKind(draft.kind);
  const drives = k.drives.map(id => FZ_DRIVES.find(d => d.id === id)).filter(Boolean);
  const dWrap = document.getElementById('fzvDrives');
  dWrap.innerHTML = drives.map(d => `<button type="button" class="fz-drive-btn px-2.5 py-1.5 text-xs${d.id === draft.drive ? ' active' : ''}" data-drive="${d.id}">${d.icon} ${escapeHtml(d.label)}</button>`).join('');
  dWrap.querySelectorAll('.fz-drive-btn').forEach(b => b.addEventListener('click', () => { draft.drive = b.dataset.drive; fzVehicleFormUi(); }));
  const fuels = fzFuels(draft);
  const show = (id, on) => { const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !on); };
  show('fzvDriveWrap', drives.length > 1);
  show('fzvTankWrap', fuels.some(f => f !== 'electricity'));
  show('fzvBatteryWrap', fuels.includes('electricity'));
  show('fzvPlateWrap', !k.bike);
  show('fzvPlateStyleWrap', !!k.plate);
  fzPlatePreviewUi();
  document.querySelector('label[for="fzvPlate"]').textContent = k.plate ? tk('vehicle.licencePlate') : tk('vehicle.insurancePlate');
  show('fzvHuWrap', !!k.hu);
  show('fzvTireWrap', !!k.tires);
  const mode = fzVal('fzvTireMode') || 'seasonal';
  show('fzvMountedWrap', mode === 'seasonal');
  show('fzvChangeWrap', mode === 'seasonal');
  show('fzvSetSW', mode !== 'allseason');
  show('fzvSetGJ', mode === 'allseason');
  show('fzvVkWrap', !!k.vk);
  show('fzvTaxWrap', k.plate && fuels.length > 0);
  show('fzvKeyWrap', !!k.plate);
  document.querySelector('label[for="fzvFirstReg_m"]').textContent = k.bike ? tk('vehicle.yearManufactureMonth') : tk('vehicle.firstRegistration');
  document.querySelector('label[for="fzvVin"]').textContent = k.bike ? tk('vehicle.frameNumber') : tk('vehicle.vinVehicleIdentificationNumber');
  show('fzvAutoWrap', fzChecked('fzvAutoOn'));
}
// Live preview of the plate in the vehicle popup (built from DOM nodes, the typed text only via textContent)
function fzPlatePreviewUi() {
  const box = document.getElementById('fzvPlatePreview');
  const inp = document.getElementById('fzvPlate');
  const sel = document.getElementById('fzvPlateStyle');
  if (!box || !inp || !sel) return;
  const code = fzPlateStyleCode(sel.value);
  inp.placeholder = fzPlateSample(code);
  box.replaceChildren(fzPlateNode(inp.value || fzPlateStyle(code).sample, code, true));
  box.classList.toggle('is-sample', !inp.value);
}
function fzSaveVehicle() {
  const st = fzModalState;
  if (!st || st.mode !== 'vehicle') return;
  const today = finTodayIso();
  const existing = st.id ? fzVehicle(st.id) : null;
  const d = st.draft;
  const k = fzKind(d.kind);
  const err = msg => fzShowErr('fzvError', msg);
  const name = fzVal('fzvName').replace(/\s+/g, ' ').slice(0, 60);
  const make = fzVal('fzvMake').slice(0, 40), model = fzVal('fzvModel').slice(0, 60);
  if (!name && !make && !model) return err(tk('vehicle.pleaseEnterNameMake'));
  const huVal = fzYmVal('fzvHuDue');
  const huDue = huVal.ym;
  if (k.hu && huVal.invalid) return err(tk('vehicle.pleaseEnterMotDate'));
  const regVal = fzYmVal('fzvFirstReg');
  const firstReg = regVal.ym;
  if (regVal.invalid) return err(tk('vehicle.pleaseEnterFirstRegistration'));
  const num = (id, parser) => { const raw = fzVal(id); return raw ? parser(raw) : ''; };
  const svcKm = num('fzvSvcKm', fzParseKm);
  const svcOdo = num('fzvSvcOdo', fzParseKm);
  const odoStart = num('fzvOdoStart', fzParseKm);
  const buyPrice = num('fzvBuyPrice', parseEuro);
  const value = num('fzvValue', parseEuro);
  const tax = num('fzvTax', parseEuro);
  const tank = num('fzvTank', t => { const x = fzParseDec(t); return PINN_REGION.gallonFuel() && isFinite(x) ? PINN_REGION.fuelFrom(x) : x; });
  const battery = num('fzvBattery', fzParseDec);
  for (const [x, label] of [[svcKm, tk('vehicle.serviceKm')], [svcOdo, tk('vehicle.odometerReadingService')], [odoStart, tk('vehicle.odometerPurchase')], [buyPrice, tk('home.purchasePrice')], [value, tk('depot.value')], [tax, tk('vehicle.vehicleTax')], [tank, tk('vehicle.tank')], [battery, tk('vehicle.battery')]]) {
    if (x !== '' && (!isFinite(x) || x < 0)) return err(tk('vehicle.enterValidNumber', { label }));
  }
  const taxDate = fzVal('fzvTaxDate');
  if (tax > 0 && !vtIsIso(taxDate)) return err(tk('vehicle.pleaseSpecifyWhenVehicle'));
  const sets = {};
  ['summer', 'winter', 'allseason'].forEach(sid => {
    const dot = fzParseInt(fzVal('fzvDot_' + sid));
    const tread = fzParseDec(fzVal('fzvTread_' + sid));
    const s = {};
    if (dot >= 1990 && dot <= 2100) s.dot = String(dot);
    else if (dot >= 100 && dot <= 9999 && String(dot).length === 4 && dot % 100 >= 0) { const yy = dot % 100; s.dot = String(2000 + yy); } // "2322" = week 23 of 2022
    if (tread > 0 && tread < 20) s.tread = Math.round(tread * 10) / 10;
    if (s.dot || s.tread) sets[sid] = s;
  });
  const id = existing ? existing.id : 'f' + newRecordId().slice(0, 14);
  const valueChanged = value !== '' && (!existing || Number(existing.value) !== Number(value));
  const autoTo = [...document.querySelectorAll('#fzvAutoTo .fz-member-chip.active')].map(b => b.dataset.m).filter(x => memberById(x));
  const prevAuto = fzAutoSettings(existing || {});
  const vehicle = {
    ...(existing || {}),
    id, kind: d.kind, name, make, model, icon: fzVal('fzvIcon'),
    plate: k.bike ? '' : fzPlateText(fzVal('fzvPlate')).slice(0, 16),
    plateStyle: k.plate ? fzPlateStyleCode(fzVal('fzvPlateStyle')) : '',
    color: fzColor(d), drive: k.drives.length ? d.drive : '',
    tank: tank === '' ? '' : Math.round(tank * 10) / 10, battery: battery === '' ? '' : Math.round(battery * 10) / 10,
    holder: fzVal('fzvHolder'),
    hu: k.hu ? { due: huDue, months: parseInt(fzVal('fzvHuMonths'), 10) || 24 } : null,
    service: { months: parseInt(fzVal('fzvSvcMonths'), 10) || 0, km: svcKm === '' ? 0 : svcKm, lastDate: vtIsIso(fzVal('fzvSvcDate')) ? fzVal('fzvSvcDate') : '', lastOdo: svcOdo },
    tires: k.tires ? { mode: fzVal('fzvTireMode') || 'seasonal', mounted: fzVal('fzvTireMounted') || 'summer', toWinter: parseInt(fzVal('fzvToWinter'), 10) || 10, toSummer: parseInt(fzVal('fzvToSummer'), 10) || 4, size: fzVal('fzvTireSize').slice(0, 40), storage: fzVal('fzvTireStore').slice(0, 60), sets } : (existing && existing.tires) || null,
    vk: k.vk ? fzChecked('fzvVk') : (existing ? existing.vk : true),
    purchaseDate: vtIsIso(fzVal('fzvBuyDate')) ? fzVal('fzvBuyDate') : '',
    purchasePrice: buyPrice === '' ? '' : buyPrice,
    odoStart, firstReg,
    value: value === '' ? '' : value,
    valueDate: value === '' ? '' : (valueChanged ? today : ((existing && existing.valueDate) || today)),
    autoTasks: { on: fzChecked('fzvAutoOn'), days: parseInt(fzVal('fzvAutoDays'), 10) || 30, to: autoTo, made: prevAuto.made, remindAt: taskRemindValue('fzv') },
    vin: fzVal('fzvVin').toUpperCase().slice(0, 40), hsn: fzVal('fzvHsn').slice(0, 4), tsn: fzVal('fzvTsn').toUpperCase().slice(0, 10),
    note: (document.getElementById('fzvNote').value || '').trim().slice(0, 2000),
    deadlines: (existing && Array.isArray(existing.deadlines)) ? existing.deadlines : [],
    docLinks: (existing && Array.isArray(existing.docLinks)) ? existing.docLinks : [],
    archived: (existing && existing.archived) || null,
    created: (existing && existing.created) || today,
    updated: today,
  };
  // Vehicle tax as a yearly booking in Finance
  let taxRecId = (existing && existing.taxRecId && finance.recurring.some(r => r.id === existing.taxRecId)) ? existing.taxRecId : '';
  const taxOn = k.plate && fzFuels(vehicle).length > 0 && tax !== '' && tax > 0;
  if (taxOn) {
    const fields = { title: tk('vehicle.taxTitle', { name: fzName(vehicle) }), amount: Math.round(tax * 100) / 100, category: FZ_FIN_CATEGORY, paidBy: vehicle.holder || '', note: '', link: 'vehicle:' + id, interval: 'yearly', start: taxDate };
    if (taxRecId) {
      const r = finance.recurring.find(x => x.id === taxRecId);
      const changed = Math.abs(finRecurringAmountFor(r, today) - fields.amount) > 0.001 || (finRecNext(r, today) || finRecStart(r)) !== taxDate || finRecUntil(r);
      if (changed) {
        const start = finRecStart(r) && finRecStart(r) < taxDate && finRecStart(r).slice(5) === taxDate.slice(5) ? finRecStart(r) : taxDate;
        finUpsertRecurring(taxRecId, { ...fields, note: r.note || '', start }, null);
        finance.recurring = finance.recurring.map(x => x.id === taxRecId ? { ...x, until: '' } : x);
      }
    } else {
      taxRecId = finUpsertRecurring(null, fields).id;
    }
    finance.recurring = finance.recurring.map(x => x.id === taxRecId ? { ...x, vehicle: id } : x);
  } else if (taxRecId) {
    finEndRecurring(taxRecId);
    taxRecId = '';
  }
  vehicle.taxRecId = taxRecId;
  finance.vehicles = existing ? fzVehicles().map(x => x.id === id ? vehicle : x) : [...fzVehicles(), vehicle];
  // Open tasks of this vehicle take over the reminder time right away
  const madeIds = new Set(Object.values(prevAuto.made || {}).map(x => x && x.id).filter(Boolean));
  if (madeIds.size) taskRemindApplyOpen(t => madeIds.has(t.id), vehicle.autoTasks.remindAt);
  fzCloseModal();
  fzDetailId = id;
  fzTab = 'list';
  fzAfterChange();
  finShowToast(existing ? tk('vehicle.vehicleSaved') : tk('vehicle.vehicleCreatedNowEnter'));
}
async function fzDeleteVehicle(id) {
  const v = fzVehicle(id);
  if (!v) return;
  const nLogs = fzLogsFor(id).length;
  let msg = `${tk('vehicle.permanentlyDelete', { fzName: fzName(v) })}`;
  if (nLogs) msg += ' ' + tk('vehicle.entriesDeleted', { n: nLogs });
  if (Array.isArray(v.docLinks) && v.docLinks.length) msg += ` ${tk('vehicle.linkedDocumentsKeptUnder')}`;
  msg += '\n\n' + tk('vehicle.tipSoldKeeps');
  if (!confirm(msg)) return;
  if (v.taxRecId && finance.recurring.some(r => r.id === v.taxRecId)) finEndRecurring(v.taxRecId);
  finance.recurring = finance.recurring.map(r => r.vehicle === id ? { ...r, vehicle: '' } : r);
  finance.contracts = vtContracts().map(c => c.vehicle === id ? { ...c, vehicle: '' } : c);
  finance.vehicleLog = fzLogs().filter(l => l.vehicle !== id);
  finance.vehicles = fzVehicles().filter(x => x.id !== id);
  fzCloseModal();
  fzDetailId = null;
  fzAfterChange();
  finShowToast(tk('vehicle.vehicleDeleted'));
  finDeleteDocsFor('vehicle:' + id);
}

/* ---------- Popup: entry (refuelling, charging, workshop …) ---------- */
function fzOpenLogModal({ vehicleId = '', logId = '', type = '', fromDue = null } = {}) {
  if (isCurrentUserGuest()) return;
  const log = logId ? fzLogById(logId) : null;
  const v = fzVehicle(log ? log.vehicle : vehicleId);
  if (!v) { finShowToast(tk('vehicle.vehicleNoLongerExists'), true); return; }
  const types = fzTypesFor(v);
  let t = log ? log.type : (type || (fzCanFuel(v) ? 'refuel' : fzCanCharge(v) ? 'charge' : 'service'));
  if (!types.some(x => x.id === t) && !log) t = types[0].id;
  const today = finTodayIso();
  const fuels = fzFuels(v).filter(f => f !== 'electricity');
  const l = log || { type: t, date: today, fuel: fuels[0] || 'petrol', where: 'home', full: true, booked: true, paidBy: currentMember() ? currentMember().id : '' };
  if (!log && fromDue && fromDue.type === 'tires') l.tireSwitch = fromDue.need;
  if (!log && fromDue && fromDue.type === 'service') l.inspection = true;
  if (!log && fromDue && fromDue.type === 'vk') l.desc = (tk('vehicle.insurancePlate') + ' ') + (fromDue.key || '').slice(3);
  fzModalState = { mode: 'log', id: log ? log.id : null, vehicle: v.id, type: t, fromDue, lastEdit: [], bookedTouched: !!log };
  fzLogPending = [];
  const k = fzKind(v.kind);
  const lastOdo = fzCurrentOdo(v);
  const huMonths = (v.hu && parseInt(v.hu.months, 10)) || k.hu || 24;
  const nextHu = (() => { const base = vtIsIso(l.date) ? l.date : today; return vtAddMonths(base.slice(0, 7) + '-01', huMonths, false).slice(0, 7); })();
  const fuelOpts = fuels.map(f => [f, FZ_FUELS[f].label]);
  const sortOpts = f => [['', '–']].concat((FZ_FUELS[f] && FZ_FUELS[f].sorts ? FZ_FUELS[f].sorts : []).map(s => [s, s]));
  const html = `
    <h3 class="font-serif text-lg mb-1 pr-6">${log ? tk('lists.item.editTitle') : tk('vehicle.newEntry')}</h3>
    <div class="text-xs text-ink/50 mb-3">${escapeHtml(fzIcon(v) + ' ' + fzShortName(v))}</div>
    <div class="fz-type-row mb-3" id="fzlTypes">${types.map(x => `<button type="button" class="fz-type-chip${x.id === t ? ' active' : ''}" data-type="${x.id}"><span class="fz-ti">${x.icon}</span>${escapeHtml(x.label)}</button>`).join('')}</div>

    <div id="fzlEnergy">
      <div class="fz-grid2" id="fzlFuelRow">
        ${fzSel('fzlFuel', tk('vehicle.fuel'), fuelOpts.length ? fuelOpts : [['petrol', tk('vehicle.petrol')]], l.fuel || (fuels[0] || 'petrol'))}
        ${fzSel('fzlSort', tk('vehicle.grade'), sortOpts(l.fuel || fuels[0] || 'petrol'), l.sort || '')}
      </div>
      ${fzSel('fzlWhere', tk('vehicle.whereCharged'), FZ_CHARGE_WHERE.map(w => [w.id, w.label]), l.where || 'home', { wrapId: 'fzlWhereWrap' })}
      <div class="fz-grid2">
        ${fzIn('fzlQty', tk('shop.entry.quantity'), Number(l.qty) > 0 ? fzDecInput(fzQV(fzLogFuel(l), l.qty)) : '', { mode: 'decimal', unit: PINN_REGION.gallonFuel() ? 'gal' : 'l' })}
        ${fzIn('fzlPrice', tk('vehicle.pricePerUnit'), Number(l.price) > 0 ? fzDecInput(fzPV(fzLogFuel(l), l.price)) : '', { mode: 'decimal', unit: curSym() + (PINN_REGION.gallonFuel() ? '/gal' : '/l') })}
      </div>
      <label class="fz-check"><input type="checkbox" id="fzlFull"${l.full ? ' checked' : ''} /> <span id="fzlFullLabel">${tk('vehicle.fullTank')} <span class="text-ink/45">${tk('vehicle.exactConsumption')}</span></span></label>
      ${fzIn('fzlStation', tk('vehicle.petrolStation'), l.station || '', { ph: tk('vehicle.optionalEGShell'), max: 80, wrapId: 'fzlStationWrap' })}
    </div>
    ${fzIn('fzlDesc', tk('fin.csv.description'), l.desc || '', { ph: tk('vehicle.eGOilChange'), max: 120, wrapId: 'fzlDescWrap' })}
    <label class="fz-check" id="fzlInspWrap"><input type="checkbox" id="fzlInsp"${l.inspection ? ' checked' : ''} /> <span>${tk('vehicle.wasServiceRestartInterval')}</span></label>
    <div id="fzlHuWrap" class="fz-grid2">
      ${fzSel('fzlHuResult', tk('vehicle.result'), FZ_HU_RESULTS.map(r => [r, fzHuResultLabel(r, true)]), l.huResult || 'none')}
      ${fzYmIn('fzlHuNext', tk('vehicle.nextMot'), log ? '' : nextHu, { hint: log ? tk('vehicle.leaveEmptyUnchanged') : '' })}
    </div>
    <div id="fzlTireWrap" class="fz-grid2">
      ${fzSel('fzlTireSwitch', tk('vehicle.changed'), [['', tk('vehicle.noChange')], ['summer', tk('vehicle.summerTyres')], ['winter', tk('vehicle.winterTyres')], ['allseason', tk('vehicle.allSeasonTyres')]], l.tireSwitch || '')}
      ${fzIn('fzlTireDot', tk('vehicle.newTyresDotYear'), l.tireDot || '', { ph: tk('vehicle.onlyNewTyres'), mode: 'numeric', max: 4 })}
    </div>

    <div class="fz-grid2">
      ${fzIn('fzlDate', tk('fin.csv.date'), vtIsIso(l.date) ? l.date : today, { type: 'date' })}
      ${fzIn('fzlOdo', tk('vehicle.odometerReading'), Number(l.odo) > 0 ? fzNum(fzD(l.odo)) : '', { mode: 'numeric', unit: 'km', ph: lastOdo ? tk('vehicle.lastOdoPh', { odo: fzNum(fzD(lastOdo)) }) : '' })}
    </div>
    <div id="fzlMoney">
      <div class="fz-grid2">
        ${fzIn('fzlAmount', tk('depot.amount'), Number(l.amount) > 0 ? euroInputValue(l.amount) : '', { mode: 'decimal', unit: curSym() })}
        <div class="fin-paidby-wrap min-w-0">${fzSel('fzlPaidBy', tk('fin.csv.paidBy'), fzMemberOptions(), l.paidBy || '')}</div>
      </div>
      <label class="fz-check"><input type="checkbox" id="fzlBooked"${l.booked !== false ? ' checked' : ''} /> <span>${tk('vehicle.alsoBookExpenseFinance')} <span class="text-ink/45" id="fzlBookedHint"></span></span></label>
    </div>
    ${fzIn('fzlNote', tk('fin.csv.note'), l.note || '', { ph: tk('doc.optional'), max: 500 })}
    <div id="fzlDocsWrap">
      <div class="flex items-center justify-between gap-2 mb-1.5"><span class="fz-lbl" style="margin:0">${tk('contract.docType.receipt')}</span><button type="button" id="fzlDocAdd" class="fz-mini-btn">${tk('vehicle.photoPdf')}</button></div>
      <div id="fzlDocs" class="flex flex-col gap-1.5 mb-2"></div>
    </div>
    <p id="fzlError" class="hidden text-xs text-red-500 mt-2"></p>
    <div class="flex items-center gap-2 mt-4">
      ${log ? ('<button type="button" id="fzlDelete" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50 transition">' + tk('home.delete') + '</button>') : ''}
      <div class="flex-1"></div>
      <button type="button" id="fzlCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${tk('common.cancel')}</button>
      <button type="button" id="fzlSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">${tk('common.save')}</button>
    </div>`;
  fzOpenModal(html, body => {
    fzYmWire(body);
    body.querySelectorAll('#fzlTypes .fz-type-chip').forEach(b => b.addEventListener('click', () => {
      fzModalState.type = b.dataset.type;
      body.querySelectorAll('#fzlTypes .fz-type-chip').forEach(x => x.classList.toggle('active', x === b));
      fzLogFormUi(true);
    }));
    document.getElementById('fzlFuel').addEventListener('change', () => {
      const f = fzVal('fzlFuel');
      document.getElementById('fzlSort').innerHTML = sortOpts(f).map(o => `<option value="${escapeHtml(o[0])}">${escapeHtml(o[1])}</option>`).join('');
      fzLogFormUi(true);
    });
    document.getElementById('fzlWhere').addEventListener('change', () => fzLogFormUi(true));
    document.getElementById('fzlBooked').addEventListener('change', () => { fzModalState.bookedTouched = true; });
    ['fzlQty', 'fzlPrice', 'fzlAmount'].forEach(id => document.getElementById(id).addEventListener('input', () => fzLogCalc(id)));
    document.getElementById('fzlDate').addEventListener('change', () => {
      if (!log && vtIsIso(fzVal('fzlDate'))) fzYmSet('fzlHuNext', vtAddMonths(fzVal('fzlDate').slice(0, 7) + '-01', huMonths, false).slice(0, 7));
    });
    document.getElementById('fzlDocAdd').addEventListener('click', () => {
      if (fzModalState && fzModalState.id) {
        if (!navigator.onLine) { finShowToast(tk('vehicle.noConnectionReceiptsCan'), true); return; }
        finPickDocs({ mode: 'fzlog', reference: 'expense:' + fzModalState.id, type: 'receipt' });
      } else finPickDocs({ mode: 'fzlog-new', reference: '', type: 'receipt' });
    });
    document.getElementById('fzlCancel').addEventListener('click', () => attemptCloseModal('fzModal', fzCloseModal));
    document.getElementById('fzlSave').addEventListener('click', fzSaveLog);
    const del = document.getElementById('fzlDelete');
    if (del) del.addEventListener('click', () => fzDeleteLog(log.id));
    fzLogFormUi(!log);
    fzRenderLogDocs();
    if (log) { loadFinDocs(); ensureFinDocToken().then(refreshDocLinks); }
  });
}
function fzLogFormUi(setDefaults) {
  const st = fzModalState;
  if (!st || st.mode !== 'log') return;
  const v = fzVehicle(st.vehicle);
  const t = st.type;
  const energy = t === 'refuel' || t === 'charge';
  const show = (id, on) => { const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !on); };
  show('fzlEnergy', energy);
  show('fzlFuelRow', t === 'refuel');
  show('fzlWhereWrap', t === 'charge');
  show('fzlStationWrap', t === 'refuel');
  show('fzlDescWrap', !energy && t !== 'km' && t !== 'hu');
  show('fzlInspWrap', t === 'service');
  show('fzlHuWrap', t === 'hu');
  show('fzlTireWrap', t === 'tires');
  show('fzlMoney', t !== 'km');
  show('fzlDocsWrap', t !== 'km');
  const fuel = t === 'charge' ? 'electricity' : (fzVal('fzlFuel') || 'petrol');
  const unit = FZ_FUELS[fuel] ? FZ_FUELS[fuel].unit : 'l';
  const qtyUnit = document.querySelector('#fzlQty + span');
  if (qtyUnit) qtyUnit.textContent = fzQU(fuel);
  const priceUnit = document.querySelector('#fzlPrice + span');
  if (priceUnit) priceUnit.textContent = curSym() + '/' + fzQU(fuel);
  document.getElementById('fzlFullLabel').innerHTML = t === 'charge' ? (tk('vehicle.fullyCharged') + ' <span class="text-ink/45">' + tk('vehicle.exactConsumption') + '</span>') : (tk('vehicle.fullTank') + ' <span class="text-ink/45">' + tk('vehicle.exactConsumption') + '</span>');
  const home = t === 'charge' && fzVal('fzlWhere') === 'home';
  document.getElementById('fzlBookedHint').textContent = home ? tk('vehicle.homeChargingUsuallyAlready') : '';
  if (setDefaults) {
    if (!st.bookedTouched) document.getElementById('fzlBooked').checked = !home && t !== 'km';
    if (energy) {
      const priceEl = document.getElementById('fzlPrice');
      const where = t === 'charge' ? fzVal('fzlWhere') : '';
      const last = fzLastPrice(fuel, v, where);
      if (!st.priceTouched || !priceEl.value) { priceEl.value = last > 0 ? fzDecInput(fzPV(fuel, last)) : ''; st.priceTouched = false; }
      fzLogCalc('fzlPrice', true);
    }
  }
}
// Quantity × price = amount: calculate the third value from the two most recently entered ones
function fzLogCalc(changedId, silent) {
  const st = fzModalState;
  if (!st || st.mode !== 'log') return;
  if (!silent) {
    if (changedId === 'fzlPrice') st.priceTouched = true;
    st.lastEdit = [changedId, ...st.lastEdit.filter(x => x !== changedId)].slice(0, 2);
  }
  if (st.type !== 'refuel' && st.type !== 'charge') return;
  const qty = fzParseDec(fzVal('fzlQty')), price = fzParseDec(fzVal('fzlPrice')), amount = parseEuro(fzVal('fzlAmount'));
  const edited = st.lastEdit.length ? st.lastEdit : ['fzlQty', 'fzlPrice'];
  const target = ['fzlAmount', 'fzlQty', 'fzlPrice'].find(x => !edited.includes(x)) || 'fzlAmount';
  if (target === 'fzlAmount' && qty > 0 && price > 0) document.getElementById('fzlAmount').value = euroInputValue(Math.round(qty * price * 100) / 100);
  else if (target === 'fzlQty' && amount > 0 && price > 0) document.getElementById('fzlQty').value = fzDecInput(Math.round(amount / price * 100) / 100);
  else if (target === 'fzlPrice' && amount > 0 && qty > 0) document.getElementById('fzlPrice').value = fzDecInput(Math.round(amount / qty * 1000) / 1000);
}
function fzRenderLogDocs() {
  const list = document.getElementById('fzlDocs');
  const st = fzModalState;
  if (!list || !st || st.mode !== 'log') return;
  const reference = st.id ? 'expense:' + st.id : '';
  const docs = reference ? finDocsFor(reference) : [];
  const pending = fzLogPending.map((f, i) => `
    <div class="flex items-center gap-2 rounded-xl border border-dashed border-ink/20 pl-2.5 pr-1 py-1.5">
      <span class="text-lg shrink-0">📎</span>
      <span class="flex-1 min-w-0"><span class="block text-sm truncate">${escapeHtml(f.name || tk('contract.file'))}</span><span class="block text-[11px] text-ink/45">${tk('contract.uploadOnSave')}</span></span>
      <button type="button" data-fzpend="${i}" class="shrink-0 w-8 h-8 rounded-lg text-ink/40 hover:text-red-500 grid place-items-center text-lg leading-none" aria-label="${escapeHtml(tk('common.remove'))}">×</button>
    </div>`).join('');
  list.innerHTML = (finDocRowsHtml(docs, reference) + pending) || ('<p class="text-xs text-ink/40 italic">' + tk('vehicle.fuelReceiptWorkshopInvoice') + '</p>');
  list.querySelectorAll('[data-fzpend]').forEach(b => b.addEventListener('click', () => { fzLogPending.splice(Number(b.dataset.fzpend), 1); fzRenderLogDocs(); }));
}
function fzSaveLog() {
  const st = fzModalState;
  if (!st || st.mode !== 'log') return;
  const v = fzVehicle(st.vehicle);
  if (!v) return;
  const err = msg => fzShowErr('fzlError', msg);
  const today = finTodayIso();
  const existing = st.id ? fzLogById(st.id) : null;
  const t = st.type;
  const date = fzVal('fzlDate');
  if (!vtIsIso(date)) return err(tk('fin.err.needDate'));
  const odoRaw = fzVal('fzlOdo');
  const odo = odoRaw ? fzParseKm(odoRaw) : 0;
  if (odoRaw && (!isFinite(odo) || odo < 0 || odo > 3000000)) return err(tk('vehicle.pleaseEnterValidOdometer'));
  if (t === 'km' && !odo) return err(tk('vehicle.pleaseEnterOdometerReading'));
  const energy = t === 'refuel' || t === 'charge';
  const logFuel = t === 'charge' ? 'electricity' : (fzVal('fzlFuel') || 'petrol');
  // typed in gal / per gal where gallons are used – stored in litres
  const qty = energy ? (fzLiq(logFuel) && PINN_REGION.gallonFuel() ? PINN_REGION.fuelFrom(fzParseDec(fzVal('fzlQty'))) : fzParseDec(fzVal('fzlQty'))) : NaN;
  const price = energy ? (fzLiq(logFuel) && PINN_REGION.gallonFuel() ? PINN_REGION.fuelPriceFrom(fzParseDec(fzVal('fzlPrice'))) : fzParseDec(fzVal('fzlPrice'))) : NaN;
  const amountRaw = t === 'km' ? '' : fzVal('fzlAmount');
  const amount = amountRaw ? parseEuro(amountRaw) : 0;
  if (amountRaw && (!isFinite(amount) || amount < 0 || amount > 1000000)) return err(tk('home.pleaseEnterValidAmount'));
  if (energy && !(qty > 0) && !(amount > 0)) return err(tk('vehicle.pleaseEnterQuantityAmount'));
  // Plausibility of the odometer reading (hint only)
  if (odo) {
    const pts = fzOdoPoints(v).filter(p => !existing || !(p.date === existing.date && p.odo === Number(existing.odo)));
    const before = pts.filter(p => p.date < date).map(p => p.odo);
    const after = pts.filter(p => p.date > date).map(p => p.odo);
    if ((before.length && odo < Math.max(...before)) || (after.length && odo > Math.min(...after))) {
      if (!confirm(tk('vehicle.odometerReadingDoesntFit'))) return;
    }
  }
  let huNext = '';
  if (t === 'hu') {
    const hv = fzYmVal('fzlHuNext');
    huNext = hv.ym;
    if (hv.invalid) return err(tk('vehicle.pleaseEnterNextMot'));
  }
  const booked = t !== 'km' && amount > 0 && fzChecked('fzlBooked');
  const id = existing ? existing.id : newRecordId();
  const tireDot = fzParseInt(fzVal('fzlTireDot'));
  const log = {
    ...(existing || {}),
    id, vehicle: v.id, type: t, date, odo: odo || '',
    fuel: t === 'refuel' ? (fzVal('fzlFuel') || 'petrol') : (t === 'charge' ? 'electricity' : ''),
    sort: t === 'refuel' ? fzVal('fzlSort') : '',
    where: t === 'charge' ? fzVal('fzlWhere') : '',
    qty: energy && qty > 0 ? Math.round(qty * 1000) / 1000 : '',
    price: energy && price > 0 ? Math.round(price * 1000) / 1000 : '',
    full: energy ? fzChecked('fzlFull') : false,
    station: t === 'refuel' ? fzVal('fzlStation').slice(0, 80) : '',
    desc: (!energy && t !== 'km' && t !== 'hu') ? fzVal('fzlDesc').slice(0, 120) : '',
    inspection: t === 'service' ? fzChecked('fzlInsp') : false,
    huResult: t === 'hu' ? fzVal('fzlHuResult') : '',
    tireSwitch: t === 'tires' ? fzVal('fzlTireSwitch') : '',
    tireDot: t === 'tires' && tireDot >= 1990 && tireDot <= 2100 ? String(tireDot) : '',
    amount: amount > 0 ? Math.round(amount * 100) / 100 : '',
    booked, paidBy: fzVal('fzlPaidBy'),
    note: fzVal('fzlNote').slice(0, 500),
    created: (existing && existing.created) || new Date().toISOString(),
  };
  fzCommitLog(v, log, { existing, huNext, fromDue: st.fromDue, pending: fzLogPending.slice(), close: fzCloseModal });
}
// Stores an entry and applies it to the vehicle (next HU, service interval, fitted tyres), books the expense and ticks off
// the task of the occasion. Used by the full entry popup and by the short "done" popups (fzOpenQuickDone, since 1.167.0).
// patch: extra fields for the vehicle (e.g. the new insurance plate, since 1.168.0)
function fzCommitLog(v, log, { existing = null, huNext = '', fromDue = null, pending = [], close = null, patch = null } = {}) {
  const id = log.id, t = log.type, date = log.date, odo = Number(log.odo) || 0, booked = !!log.booked;
  finance.vehicleLog = existing ? fzLogs().map(x => x.id === id ? log : x) : [...fzLogs(), log];

  // Effects on the vehicle
  let nv = { ...v, ...(patch || {}) };
  if (t === 'hu' && huNext) nv.hu = { ...(nv.hu || {}), due: huNext, months: (nv.hu && nv.hu.months) || fzKind(v.kind).hu || 24 };
  if (t === 'service' && log.inspection) {
    const sv = nv.service || {};
    if (!vtIsIso(sv.lastDate) || date >= sv.lastDate) nv.service = { ...sv, lastDate: date, lastOdo: odo || (vtIsIso(sv.lastDate) && date === sv.lastDate ? sv.lastOdo : '') };
  }
  if (t === 'tires' && log.tireSwitch) {
    const tr = fzTireSetting(nv);
    const tires = { ...(nv.tires || {}), mode: tr.mode, toWinter: tr.toWinter, toSummer: tr.toSummer };
    if (log.tireSwitch === 'allseason') tires.mode = 'allseason';
    else { tires.mounted = log.tireSwitch; if (tires.mode === 'allseason' || tires.mode === 'none') tires.mode = 'seasonal'; }
    if (log.tireDot) tires.sets = { ...(tr.sets || {}), [log.tireSwitch]: { dot: log.tireDot, tread: 8 } };
    nv.tires = tires;
  }
  if (fromDue && fromDue.type === 'vk') nv.vkDoneYear = Number(String(fromDue.key || '').slice(3)) || Number(date.slice(0, 4));
  finance.vehicles = fzVehicles().map(x => x.id === v.id ? nv : x);

  // Finance: expense with the same ID
  if (booked) {
    const prev = expenses.find(x => x.id === id);
    finQueueSave({
      id, amount: log.amount, date, category: (prev && prev.category) || FZ_FIN_CATEGORY,
      title: fzExpenseTitle(log, nv), note: log.note, paidBy: log.paidBy, link: 'vehicle:' + v.id,
      store: log.station || '', listId: '', items: [],
      createdBy: prev ? (prev.createdBy || '') : ((currentUser() && currentUser().id) || ''),
      created: prev ? (prev.created || '') : new Date().toISOString(),
    });
  } else if (existing && existing.booked) {
    finQueueDelete(id);
  }
  // Tick off the task of the completed occasion
  if (fromDue && fromDue.key) fzCompleteTask(v, fromDue.key);
  if (close) close();
  fzDetailId = v.id;
  fzAfterChange();
  if (pending.length) finUploadMany(pending, 'expense:' + id, 'receipt');
  const extra = t === 'hu' && huNext ? ' ' + tk('vehicle.nextHuMonth', { month: fzMonthLabel(huNext) }) : (t === 'service' && log.inspection ? (' ' + tk('vehicle.serviceIntervalRestarted')) : (t === 'tires' && log.tireSwitch ? (' ' + tk('vehicle.tyresUpdated')) : ''));
  finShowToast((existing ? tk('vehicle.entrySaved') : tk('vehicle.entrySaved2') + (booked ? ` ${tk('vehicle.bookedFinance', { fzEur: fzEur(log.amount) })}` : '.')) + extra);
}
function fzDeleteLog(id) {
  const l = fzLogById(id);
  if (!l) return;
  const nDocs = finDocsFor('expense:' + id).length;
  if (!confirm(tk('vehicle.confirmDeleteEntry', { name: fzLogTitle(l) }) + (l.booked ? (' ' + tk('home.expenseFinanceWillDeleted')) : '') + (nDocs ? ' ' + tk('vehicle.receiptsToo', { n: nDocs }) : ''))) return;
  finance.vehicleLog = fzLogs().filter(x => x.id !== id);
  if (l.booked) finQueueDelete(id);
  fzCloseModal();
  fzAfterChange();
  finShowToast(tk('vehicle.entryDeleted'));
  finDeleteDocsFor('expense:' + id);
}

/* ---------- Small popups: deadline, sale, assign contracts, link documents ---------- */
function fzOpenDeadline(vid, did) {
  const v = fzVehicle(vid);
  if (!v) return;
  const d = did ? (v.deadlines || []).find(x => x.id === did) : null;
  const presets = [tk('vehicle.firstAidKitValid'), tk('vehicle.manufacturersWarranty'), tk('vehicle.batteryWarranty'), tk('vehicle.endLease'), tk('vehicle.vignette'), tk('vehicle.emissionsSticker'), tk('vehicle.extendedWarranty')];
  fzOpenModal2(`
    <h3 class="font-serif text-lg mb-3 pr-6">${d ? tk('vehicle.editDeadline') : tk('vehicle.newDeadline')}</h3>
    ${fzIn('fzdLabel', tk('vehicle.what2'), d ? d.label : '', { ph: tk('vehicle.eGFirstAid'), max: 60 })}
    <div class="flex flex-wrap gap-1.5 mb-3">${presets.map(p => `<button type="button" class="fz-filter-chip" data-preset="${escapeHtml(p)}">${escapeHtml(p)}</button>`).join('')}</div>
    ${fzIn('fzdDate', tk('fin.csv.date'), d ? d.date : '', { type: 'date' })}
    <p class="text-[11px] text-ink/45 mb-2">${tk('vehicle.notificationIfSwitchedTask')}</p>
    <p id="fzdError" class="hidden text-xs text-red-500 mb-2"></p>
    <div class="flex items-center gap-2 mt-3">
      ${d ? ('<button type="button" id="fzdDelete" class="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50 transition">' + tk('common.remove') + '</button>') : ''}
      <div class="flex-1"></div>
      <button type="button" id="fzdCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${tk('common.cancel')}</button>
      <button type="button" id="fzdSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">${tk('common.save')}</button>
    </div>`, body => {
    body.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => { document.getElementById('fzdLabel').value = b.dataset.preset; }));
    document.getElementById('fzdCancel').addEventListener('click', fzCloseModal2);
    document.getElementById('fzdSave').addEventListener('click', () => {
      const label = fzVal('fzdLabel').slice(0, 60);
      const date = fzVal('fzdDate');
      if (!label) return fzShowErr('fzdError', tk('vehicle.pleaseStateWhatAbout'));
      if (!vtIsIso(date)) return fzShowErr('fzdError', tk('fin.err.needDate'));
      const list = (v.deadlines || []).filter(x => x.id !== (d && d.id));
      if (d && d.date !== date) fzCompleteTask(v, 'frist:' + d.id + ':' + d.date);
      list.push({ id: d ? d.id : 'd' + newRecordId().slice(0, 8), label, date });
      finance.vehicles = fzVehicles().map(x => x.id === v.id ? { ...x, deadlines: list } : x);
      fzCloseModal2();
      fzAfterChange();
    });
    const del = document.getElementById('fzdDelete');
    if (del) del.addEventListener('click', () => {
      fzCompleteTask(v, 'frist:' + d.id + ':' + d.date);
      finance.vehicles = fzVehicles().map(x => x.id === v.id ? { ...x, deadlines: (x.deadlines || []).filter(y => y.id !== d.id) } : x);
      fzCloseModal2();
      fzAfterChange();
    });
  });
}
function fzOpenArchive(vid) {
  const v = fzVehicle(vid);
  if (!v) return;
  const today = finTodayIso();
  const active = fzContractsFor(v.id).filter(c => vtStatus(c, today).state === 'aktiv');
  fzOpenModal2(`
    <h3 class="font-serif text-lg mb-1 pr-6">${tk('vehicle.soldDeregistered3')}</h3>
    <p class="text-xs text-ink/50 mb-3">${tk('vehicle.movesArchiveHistoryKept', { fzShortName: escapeHtml(fzShortName(v)) })}</p>
    <div class="fz-grid2">${fzIn('fzaDate', tk('vehicle.since'), today, { type: 'date' })}${fzIn('fzaPrice', tk('vehicle.salePrice'), '', { mode: 'decimal', unit: curSym(), ph: tk('doc.optional') })}</div>
    <label class="fz-check"><input type="checkbox" id="fzaBook" checked /> <span>${tk('vehicle.bookSalePriceIncome')}</span></label>
    ${active.length ? `<div class="vt-info warn mb-2">${escapeHtml(tk('vehicle.runningContracts', { n: active.length, names: active.map(c => c.name).join(', ') }))}</div>` : ''}
    <p id="fzaError" class="hidden text-xs text-red-500 mb-2"></p>
    <div class="flex items-center gap-2 mt-3">
      <div class="flex-1"></div>
      <button type="button" id="fzaCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${tk('common.cancel')}</button>
      <button type="button" id="fzaSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">${tk('vehicle.archive')}</button>
    </div>`, () => {
    document.getElementById('fzaCancel').addEventListener('click', fzCloseModal2);
    document.getElementById('fzaSave').addEventListener('click', () => {
      const date = fzVal('fzaDate');
      if (!vtIsIso(date)) return fzShowErr('fzaError', tk('fin.err.needDate'));
      const raw = fzVal('fzaPrice');
      const price = raw ? parseEuro(raw) : '';
      if (raw && (!isFinite(price) || price < 0)) return fzShowErr('fzaError', tk('vehicle.pleaseEnterValidPrice'));
      if (v.taxRecId) finance.recurring = finance.recurring.map(r => r.id === v.taxRecId && (!finRecUntil(r) || finRecUntil(r) > date) ? { ...r, until: date } : r);
      finance.vehicles = fzVehicles().map(x => x.id === v.id ? { ...x, archived: { date, price } } : x);
      if (price > 0 && fzChecked('fzaBook')) {
        finQueueSave({ id: newRecordId(), amount: -Math.round(price * 100) / 100, date, category: FIN_INCOME_CATEGORY, title: (tk('depot.sale') + ' ') + fzName(v), note: '', paidBy: v.holder || '', link: 'vehicle:' + v.id, store: '', listId: '', items: [], createdBy: (currentUser() && currentUser().id) || '', created: new Date().toISOString() });
      }
      fzCloseModal2();
      fzAfterChange();
      finShowToast(tk('vehicle.archived') + (active.length ? (' ' + tk('vehicle.rememberContracts')) : ''));
    });
  });
}
function fzUnarchive(vid) {
  const v = fzVehicle(vid);
  if (!v || !confirm(`${tk('vehicle.keepActiveVehicleAgain', { fzName: fzName(v) })}`)) return;
  finance.vehicles = fzVehicles().map(x => x.id === vid ? { ...x, archived: null } : x);
  if (v.taxRecId) finance.recurring = finance.recurring.map(r => r.id === v.taxRecId ? { ...r, until: '' } : r);
  fzAfterChange();
}
function fzOpenContractAssign(vid) {
  const v = fzVehicle(vid);
  if (!v) return;
  const today = finTodayIso();
  const list = vtContracts().filter(c => vtStatus(c, today).state !== 'beendet').slice().sort((a, b) => {
    const pa = ['insurance', 'car'].includes(a.category) ? 0 : 1, pb = ['insurance', 'car'].includes(b.category) ? 0 : 1;
    return pa - pb || String(a.name || '').localeCompare(String(b.name || ''), 'de');
  });
  const rows = list.map(c => {
    const cat = vtCategory(c.category);
    const other = c.vehicle && c.vehicle !== vid ? fzVehicle(c.vehicle) : null;
    return `<button type="button" class="fz-pick-row${c.vehicle === vid ? ' active' : ''}" data-c="${escapeHtml(c.id)}">
      <span class="text-xl shrink-0">${escapeHtml(cat.icon || '📄')}</span>
      <span class="flex-1 min-w-0"><span class="block text-sm font-medium truncate">${escapeHtml(c.name || tk('contract.docType.doc'))}</span><span class="block text-[11px] text-ink/45 truncate">${escapeHtml([c.provider, cat.label, other ? tk('home.previously', { name: fzName(other) }) : ''].filter(Boolean).join(' · '))}</span></span>
      <span class="shrink-0 text-lg">${c.vehicle === vid ? '✓' : ''}</span>
    </button>`;
  }).join('');
  fzOpenModal2(`
    <h3 class="font-serif text-lg mb-1 pr-6">${tk('home.assignContracts')}</h3>
    <p class="text-xs text-ink/50 mb-3">${tk('vehicle.tappingAssignsContractCosts', { fzName: escapeHtml(fzName(v)) })}</p>
    <div class="flex flex-col gap-1.5">${rows || ('<p class="text-sm text-ink/45">' + tk('home.noContractsFinanceContracts') + '</p>')}</div>
    <div class="flex items-center gap-2 mt-4">
      <button type="button" id="fzcNew" class="px-3 py-2 rounded-lg border border-ink/15 text-sm text-ink/70 hover:text-pine hover:border-pine transition">${tk('home.newContract')}</button>
      <div class="flex-1"></div>
      <button type="button" id="fzcDone" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">${tk('common.done')}</button>
    </div>`, body => {
    body.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => {
      const cid = b.dataset.c;
      finance.contracts = vtContracts().map(c => c.id === cid ? { ...c, vehicle: c.vehicle === vid ? '' : vid } : c);
      const on = vtContract(cid).vehicle === vid;
      b.classList.toggle('active', on);
      b.lastElementChild.textContent = on ? '✓' : '';
      persistState();
    }));
    document.getElementById('fzcDone').addEventListener('click', () => { fzCloseModal2(); fzAfterChange(); });
    document.getElementById('fzcNew').addEventListener('click', () => { fzCloseModal2(); fzNewContract(vid); });
  });
}
function fzNewContract(vid) {
  const v = fzVehicle(vid);
  if (!v) return;
  const k = fzKind(v.kind);
  openContractModal({ preset: { name: (k.bike ? (tk('vehicle.bikeInsurance') + ' ') : k.id === 'escooter' ? (tk('family.insurance') + ' ') : (tk('vehicle.carInsurance') + ' ')) + fzName(v), category: 'insurance', vehicle: vid, finCat: 'insurance' } });
}
function fzOpenDocLink(vid) {
  const v = fzVehicle(vid);
  if (!v || typeof docAll !== 'function') return;
  if (typeof loadDocuments === 'function') loadDocuments();
  const render = () => {
    const cur = fzVehicle(vid);
    const links = new Set(Array.isArray(cur.docLinks) ? cur.docLinks : []);
    const all = docAll().slice().sort((a, b) => (a.category === 'vehicles' ? 0 : 1) - (b.category === 'vehicles' ? 0 : 1) || String(a.title || '').localeCompare(String(b.title || ''), 'de'));
    return all.map(x => `<button type="button" class="fz-pick-row${links.has(x.id) ? ' active' : ''}" data-d="${escapeHtml(x.id)}">
      <span class="text-xl shrink-0">${escapeHtml(docCategory(x.category).icon || '📄')}</span>
      <span class="flex-1 min-w-0"><span class="block text-sm font-medium truncate">${escapeHtml(x.title || tk('search.type.doc'))}</span><span class="block text-[11px] text-ink/45 truncate">${escapeHtml(i18nT(docCategory(x.category).label) + (x.date ? ' · ' + vtFmt(x.date) : ''))}</span></span>
      <span class="shrink-0 text-lg">${links.has(x.id) ? '✓' : ''}</span>
    </button>`).join('');
  };
  fzOpenModal2(`
    <h3 class="font-serif text-lg mb-1 pr-6">${tk('home.linkFromDocuments')}</h3>
    <p class="text-xs text-ink/50 mb-3">${tk('vehicle.documentsStayUnderDocuments')}</p>
    <div id="fzDocPick" class="flex flex-col gap-1.5">${render() || ('<p class="text-sm text-ink/45">' + tk('home.noDocumentsYet') + '</p>')}</div>
    <div class="flex items-center gap-2 mt-4"><div class="flex-1"></div><button type="button" id="fzdlDone" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">${tk('common.done')}</button></div>`, body => {
    body.querySelector('#fzDocPick').addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]');
      if (!b) return;
      const did = b.dataset.d;
      finance.vehicles = fzVehicles().map(x => {
        if (x.id !== vid) return x;
        const list = Array.isArray(x.docLinks) ? x.docLinks : [];
        return { ...x, docLinks: list.includes(did) ? list.filter(y => y !== did) : [...list, did].slice(-FZ_DOC_LINK_MAX), updated: finTodayIso() };
      });
      const on = (fzVehicle(vid).docLinks || []).includes(did);
      b.classList.toggle('active', on);
      b.lastElementChild.textContent = on ? '✓' : '';
      persistState();
    });
    document.getElementById('fzdlDone').addEventListener('click', () => { fzCloseModal2(); fzAfterChange(); });
  });
}

/* ---------- Documents ↔ vehicle ---------- */
// The link is kept on the vehicle (docLinks) - changeable offline and the same on all devices.
// Documents reads it via fzVehiclesForDoc() and writes it via fzSetDocVehicles().
function fzDocTypesFor(v) {
  const k = fzKind(v && v.kind);
  return FZ_DOC_TYPES.filter(t => (!t.plate || k.plate) && (!t.hu || k.hu));
}
function fzVehiclesForDoc(docId) {
  if (!docId || !finance) return [];
  return fzVehicles().filter(v => Array.isArray(v.docLinks) && v.docLinks.includes(docId));
}
// Assign a document to exactly these vehicles -> true if something has changed
function fzSetDocVehicles(docId, ids) {
  if (!docId || !finance) return false;
  const want = new Set((ids || []).filter(id => fzVehicle(id)));
  let changed = false;
  finance.vehicles = fzVehicles().map(v => {
    const list = Array.isArray(v.docLinks) ? v.docLinks : [];
    const has = list.includes(docId);
    if (want.has(v.id) === has) return v;
    changed = true;
    return { ...v, docLinks: has ? list.filter(x => x !== docId) : [...list, docId].slice(-FZ_DOC_LINK_MAX), updated: finTodayIso() };
  });
  return changed;
}
// Find the license plate or VIN of a vehicle in a text (e.g. from a PDF)
function fzMatchVehicleInText(text) {
  const flat = String(text || '').toUpperCase().replace(/[\s\-–.:]/g, '');
  if (!flat) return null;
  for (const v of fzVehicles()) {
    const vin = String(v.vin || '').toUpperCase().replace(/\s/g, '');
    if (vin.length >= 8 && flat.includes(vin)) return v;
  }
  for (const v of fzVehicles()) {
    const plate = fzPlateText(v.plate).replace(/[\s\-–]/g, '');
    if (plate.length >= 4 && flat.includes(plate)) return v;
  }
  return null;
}
// License plate, VIN, HSN/TSN … as lines for the note (so that the search finds them too)
function fzDocFacts(v, all = true) {
  const k = fzKind(v.kind);
  const out = [];
  if (v.plate) out.push((tk('vehicle.licencePlate2') + ' ') + fzPlateText(v.plate));
  const mm = [v.make, v.model].filter(Boolean).join(' ').trim();
  if (all && mm && mm !== fzName(v)) out.push((tk('vehicle.vehicle2') + ' ') + mm);
  if (v.vin) out.push((k.bike ? (tk('vehicle.frameNumber2') + ' ') : tk('vehicle.vin') + ': ') + v.vin);
  if (all && (v.hsn || v.tsn)) out.push('HSN/TSN: ' + [v.hsn, v.tsn].filter(Boolean).join(' / '));
  if (all && fzIsYm(v.firstReg)) out.push((k.bike ? (tk('vehicle.yearManufacture') + ' ') : (tk('vehicle.firstRegistration2') + ' ')) + v.firstReg.slice(5, 7) + '/' + v.firstReg.slice(0, 4));
  return out;
}
// Prefill for a document uploaded at the vehicle: category, title, person,
// issuer, purchase & statutory warranty, deadlines, reminder and vehicle data as a note.
// opts.date = date of the document (when taking over old documents)
function fzDocPreset(v, docType, opts = {}) {
  const t = FZ_DOC_TYPES.find(x => x.id === docType) || FZ_DOC_TYPES[FZ_DOC_TYPES.length - 1];
  const k = fzKind(v.kind);
  const today = finTodayIso();
  const date = vtIsIso(opts.date) ? opts.date : today;
  const name = fzShortName(v);
  const odo = fzCurrentOdo(v);
  const odoLine = odo > 0 ? (tk('vehicle.odometer') + ' ') + fzKmText(odo) : '';
  const cats = docCategories();
  const catId = cats.some(c => c.id === t.cat) ? t.cat : (cats.some(c => c.id === 'vehicles') ? 'vehicles' : 'other');
  const insurer = vtContracts().find(c => c.vehicle === v.id && c.category === 'insurance' && vtStatus(c, today).state !== 'beendet') || null;
  const p = {
    docType: t.id, vehicles: [v.id], catId, title: '', member: v.holder && memberById(v.holder) ? v.holder : '',
    date: date, issuer: '', purchase_date: '', amount: 0, statutory_warranty_until: '', warranty_until: '', valid_until: '',
    remind: 0, note: '', buy: false, lawFixed: false,
  };
  const lines = [];
  switch (t.id) {
    case 'registration':
      p.title = (tk('vehicle.registrationCertificate') + ' ') + name;
      p.issuer = tk('vehicle.registrationOffice');
      lines.push(...fzDocFacts(v, true));
      break;
    case 'inspection': {
      p.title = (tk('contract.docType.inspection') + ' ') + name + ' ' + date.slice(0, 4);
      // Next HU: if it already lies in the future, keep it - otherwise recalculate from today
      const due = v.hu && fzIsYm(v.hu.due) ? v.hu.due : '';
      const months = (v.hu && Number(v.hu.months)) || k.hu || 24;
      let next = due && fzMonthEnd(due) > vtAddMonths(date, 6, false) ? due : vtAddMonths(date, months, false).slice(0, 7);
      if (!opts.date) p.valid_until = fzMonthEnd(next);
      p.remind = opts.date ? 0 : 30;
      lines.push(...fzDocFacts(v, false), odoLine);
      break;
    }
    case 'workshop':
      p.title = (tk('contract.docType.workshop') + ' ') + name;
      p.buy = true;
      p.purchase_date = date;
      p.statutory_warranty_until = vtAddMonths(date, 24, false);
      lines.push(...fzDocFacts(v, false), odoLine);
      break;
    case 'invoice':
      p.title = (tk('contract.docType.invoice') + ' ') + name;
      p.buy = true;
      p.purchase_date = date;
      p.statutory_warranty_until = vtAddMonths(date, 24, false);
      p.remind = opts.date ? 0 : 30;
      lines.push(tk('vehicle.forName', { name }));
      break;
    case 'contract': {
      p.title = (tk('vehicle.purchaseContract') + ' ') + name;
      p.buy = true;
      p.lawFixed = true;
      if (vtIsIso(v.purchaseDate)) { p.purchase_date = v.purchaseDate; p.date = opts.date ? date : v.purchaseDate; }
      if (Number(v.purchasePrice) > 0) p.amount = Math.round(Number(v.purchasePrice) * 100) / 100;
      // New car (bought up to 6 months after first registration): 2 years of statutory warranty, otherwise usually 1 year
      const isNewCar = !fzIsYm(v.firstReg) || !vtIsIso(v.purchaseDate) || vtAddMonths(v.firstReg + '-01', 6, false) >= v.purchaseDate;
      if (p.purchase_date) p.statutory_warranty_until = vtAddMonths(p.purchase_date, isNewCar ? 24 : 12, false);
      p.remind = p.statutory_warranty_until && p.statutory_warranty_until > today && !opts.date ? 30 : 0;
      lines.push(...fzDocFacts(v, true));
      if (v.odoStart !== '' && v.odoStart != null && Number(v.odoStart) >= 0) lines.push((tk('vehicle.odometerPurchase2') + ' ') + fzKmText(v.odoStart));
      break;
    }
    case 'warranty':
      p.title = (tk('contract.docType.warranty') + ' ') + name;
      p.buy = true;
      p.lawFixed = true;
      if (vtIsIso(v.purchaseDate)) p.purchase_date = v.purchaseDate;
      p.remind = opts.date ? 0 : 30;
      lines.push(...fzDocFacts(v, false));
      break;
    case 'insurance':
      p.title = (k.vk ? (tk('vehicle.insurancePlate') + ' ') : (tk('vehicle.insuranceCertificate') + ' ')) + name;
      if (insurer) p.issuer = String(insurer.provider || '').slice(0, 200);
      if (k.vk && !opts.date) {
        // The insurance plate is always valid from March to the end of February
        const y = Number(date.slice(0, 4)) + (Number(date.slice(5, 7)) >= 3 ? 1 : 0);
        p.valid_until = vtMonthEnd(y + '-02-01');
        p.remind = 30;
      }
      lines.push(...fzDocFacts(v, false));
      if (insurer && insurer.contractNo) lines.push((tk('vehicle.contractNumber') + ' ') + insurer.contractNo);
      break;
    case 'tax':
      p.title = (tk('vehicle.vehicleTaxNotice') + ' ') + name;
      p.issuer = tk('vehicle.customsOffice');
      lines.push(...fzDocFacts(v, false));
      break;
    default:
      p.title = (tk('search.type.doc') + ' ') + name;
      lines.push(...fzDocFacts(v, false));
  }
  p.note = lines.filter(Boolean).join('\n').slice(0, 4000);
  p.title = p.title.slice(0, 200);
  return p;
}
// Hand details from a saved vehicle document back to the vehicle
// (next HU from the HU report, purchase date/price from the purchase contract - only gaps or newer values)
function fzApplyDocToVehicle(vid, docType, fields) {
  const v = fzVehicle(vid);
  if (!v || !fields) return [];
  const patch = {};
  const notes = [];
  if (docType === 'inspection' && fzKind(v.kind).hu && vtIsIso(fields.valid_until)) {
    const ym = fields.valid_until.slice(0, 7);
    const cur = v.hu && fzIsYm(v.hu.due) ? v.hu.due : '';
    if (!cur || ym > cur) {
      if (cur) fzCompleteTask(v, 'hu:' + cur);
      patch.hu = { ...(v.hu || {}), due: ym, months: (v.hu && v.hu.months) || fzKind(v.kind).hu || 24 };
      notes.push(tk('vehicle.nextHu', { sticker: fzSticker(ym) }));
    }
  }
  if (docType === 'contract') {
    if (!vtIsIso(v.purchaseDate) && vtIsIso(fields.purchase_date)) { patch.purchaseDate = fields.purchase_date; notes.push(tk('pdf.field.purchaseDate')); }
    if (!(Number(v.purchasePrice) > 0) && Number(fields.amount) > 0) { patch.purchasePrice = Math.round(Number(fields.amount) * 100) / 100; notes.push(tk('home.purchasePrice')); }
  }
  if (!notes.length) return [];
  finance.vehicles = fzVehicles().map(x => x.id === vid ? { ...x, ...patch, updated: finTodayIso() } : x);
  return notes;
}
// "+ Hochladen" at the vehicle: prefill the document popup with all details and open the file picker right away
function fzUploadDoc(vid, docType) {
  const v = fzVehicle(vid);
  if (!v || isCurrentUserGuest()) return;
  if (fzIsArchived(v)) { finShowToast(tk('vehicle.vehicleArchived')); return; }
  loadDocuments();
  openDocEditModal(null, { preset: fzDocPreset(v, docType || 'other') });
  docPickFiles(false); // still within the same tap, otherwise iOS blocks the file picker
}
// Move older vehicle documents (Finance, reference "vehicle:<ID>") to Documents.
// The new ID is calculated from the old one - so two devices never create two documents.
// The old document is only deleted once the new one including its file is safely on the NAS.
let fzDocMigrating = false;
let fzDocMigratedAt = 0;
async function fzMigrateLegacyDocs() {
  if (fzDocMigrating || isCurrentUserGuest() || !navigator.onLine || !finFamilyKey() || !finance) return;
  if (!finDocsLoaded || !docsLoaded || docsError) return;
  if (Date.now() - fzDocMigratedAt < 90 * 1000) return;
  const legacy = finDocs.filter(fd => /^vehicle:/.test(fd.reference) && fzVehicle(fd.reference.slice(8)) && (docIsImageName(fd.file) || docIsPdfName(fd.file)));
  if (!legacy.length) return;
  fzDocMigrating = true;
  fzDocMigratedAt = Date.now();
  const done = [];
  try {
    await docOutboxLoad();
    await ensureFinDocToken(true);
    let linkChanged = false;
    for (const fd of legacy) {
      const vid = fd.reference.slice(8);
      const v = fzVehicle(vid);
      if (!v) continue;
      const docId = fzTaskId('fzdoc|' + finFamilyKey() + '|' + fd.id);
      if (!docById(docId)) {
        let blob = null;
        try {
          const res = await fetch(finDocUrl(fd));
          if (res.ok) blob = await res.blob();
        } catch (e) { blob = null; }
        if (!blob || !blob.size || blob.size > DOC_MAX_BYTES) continue;
        const docType = FZ_DOC_TYPES.some(t => t.id === fd.type) ? fd.type : 'other';
        const p = fzDocPreset(v, docType, { date: vtIsIso(fd.date) ? fd.date : String(fd.created || '').slice(0, 10) });
        const fields = {
          title: String(fd.name || '').trim().slice(0, 200) || p.title,
          category: p.catId, member: p.member, date: p.date, issuer: p.issuer,
          amount: p.amount || 0, purchase_date: p.purchase_date, statutory_warranty_until: p.statutory_warranty_until,
          warranty_until: '', valid_until: p.valid_until, remind: 0, note: p.note,
        };
        const name = finSafeFileName(docFileLabel(fd.file) || ('document' + (docIsPdfName(fd.file) ? '.pdf' : '.jpg')));
        await docEnqueueSave(docId, true, fields, [{ id: 'f' + newRecordId(), blob, name, size: blob.size || 0, type: blob.type || '' }], [], []);
      }
      const ids = fzVehiclesForDoc(docId).map(x => x.id);
      if (!ids.includes(vid) && fzSetDocVehicles(docId, [...ids, vid])) linkChanged = true;
      done.push({ fd, docId });
    }
    if (linkChanged) fzAfterChange();
    await docFlush();
    let moved = 0;
    for (const { fd, docId } of done) {
      const d = docServer.find(x => x.id === docId);
      if (!d || !(d.files || []).length || docOutboxOp(docId)) continue;
      try { await finDeleteDoc(fd.id); moved++; } catch (e) { /* next time */ }
    }
    if (moved) {
      finDocsChanged();
      finShowToast(moved === 1 ? tk('vehicle.n1VehicleDocumentMoved') : tk('vehicle.docsMoved', { n: moved }));
    }
  } catch (err) {
    console.warn('Vehicles: moving the documents failed', err);
  } finally {
    fzDocMigrating = false;
  }
}
// "In Documents ›": Documents page with exactly the documents of this vehicle
function fzShowDocsOf(vid) {
  const v = fzVehicle(vid);
  if (!v) return;
  docFilterCategory = '';
  docFilterMember = '';
  docOnlyDue = false;
  docSearch = fzName(v);
  setView('documents');
}

/* ---------- Notice "Erledigt" (done) ----------
   Since 1.167.0 tyre change, HU and service open a short popup with only what that occasion needs (fzOpenQuickDone);
   "More details …" leads to the full entry. Also used when the task of the occasion is ticked off (fzTaskAction). */
function fzDueDone(vid, key) {
  const v = fzVehicle(vid);
  if (!v) return;
  const it = fzDueItems(v, finTodayIso(), true).find(x => x.key === key);
  if (!it) return;
  if (it.act === 'hu' || it.act === 'service' || it.act === 'tires' || it.act === 'vk') return fzOpenQuickDone(v, it);
  if (it.act === 'vk') return fzOpenLogModal({ vehicleId: vid, type: 'other', fromDue: { key, type: 'vk' } });
  if (it.act === 'deadline') {
    if (confirm(`${tk('vehicle.doneDeadlineWillRemoved', { title: it.title })}`)) {
      fzCompleteTask(v, key);
      finance.vehicles = fzVehicles().map(x => x.id === vid ? { ...x, deadlines: (x.deadlines || []).filter(d => d.id !== it.id) } : x);
      fzAfterChange();
    }
  }
}
// Full entry popup for an occasion (the way before 1.167.0)
function fzDueFull(vid, it) {
  const key = it.key;
  if (it.act === 'hu') return fzOpenLogModal({ vehicleId: vid, type: 'hu', fromDue: { key, type: 'hu' } });
  if (it.act === 'service') return fzOpenLogModal({ vehicleId: vid, type: 'service', fromDue: { key, type: 'service' } });
  if (it.act === 'tires') return fzOpenLogModal({ vehicleId: vid, type: 'tires', fromDue: { key, type: 'tires', need: it.need } });
  if (it.act === 'vk') return fzOpenLogModal({ vehicleId: vid, type: 'other', fromDue: { key, type: 'vk' } });
}
// Short popup: tyre change (which tyres are on now), HU (result, next HU) or service – plus date, odometer and cost.
// Saving stores a normal entry (fzCommitLog): the vehicle is updated, the cost booked, the task ticked off.
function fzOpenQuickDone(v, it) {
  if (isCurrentUserGuest()) return;
  const today = finTodayIso();
  const lastOdo = fzCurrentOdo(v);
  const task = fzTaskFor(v, it.key);
  const openTask = !!(task && task.task && !task.done);
  const k = fzKind(v.kind);
  const huMonths = (v.hu && parseInt(v.hu.months, 10)) || k.hu || 24;
  const nextHu = vtAddMonths(today.slice(0, 7) + '-01', huMonths, false).slice(0, 7);
  const st = { tires: it.need || 'winter' };
  const vkYear = it.act === 'vk' ? String(it.key || '').slice(3) : '';
  const title = it.act === 'tires' ? tk('qdone.tyresTitle') : it.act === 'hu' ? tk('qdone.huTitle') : it.act === 'vk' ? tk('qdone.vkTitle', { year: vkYear }) : tk('qdone.serviceTitle');
  const icon = it.act === 'tires' ? '🛞' : it.act === 'hu' ? '🔍' : it.act === 'vk' ? '🪪' : '🔧';
  const tireOpts = [['winter', tk('vehicle.winterTyres')], ['summer', tk('vehicle.summerTyres')], ['allseason', tk('vehicle.allSeasonTyres')]];
  const html = `
    <h3 class="font-serif text-lg mb-1 pr-6">${icon} ${escapeHtml(title)}</h3>
    <div class="text-xs text-ink/50 mb-1">${escapeHtml(fzIcon(v) + ' ' + fzShortName(v))}</div>
    <p class="text-[11px] text-ink/45 mb-3">${escapeHtml(tk(openTask ? 'qdone.intro' : 'qdone.introNoTask'))}</p>
    ${it.act === 'tires' ? `
      <span class="fz-lbl">${escapeHtml(tk('qdone.nowFitted'))}</span>
      <div class="fz-type-row mb-3" id="fzqTires" data-no-tab-arrows="1">${tireOpts.map(o => `<button type="button" class="fz-type-chip${o[0] === st.tires ? ' active' : ''}" data-tire="${o[0]}"><span class="fz-ti">🛞</span>${escapeHtml(o[1])}</button>`).join('')}</div>` : ''}
    ${it.act === 'hu' ? `
      <div class="fz-grid2">
        ${fzSel('fzqHuResult', tk('vehicle.result'), FZ_HU_RESULTS.map(r => [r, fzHuResultLabel(r, true)]), 'none')}
        ${fzYmIn('fzqHuNext', tk('vehicle.nextMot'), nextHu)}
      </div>` : ''}
    ${it.act === 'service' ? fzIn('fzqDesc', tk('fin.csv.description'), '', { ph: tk('vehicle.eGOilChange'), max: 120 }) : ''}
    ${it.act === 'vk' ? fzIn('fzqPlate', tk('qdone.vkPlate'), '', { ph: v.plate ? fzPlateText(v.plate) : tk('doc.optional'), max: 16 }) : ''}
    <div class="fz-grid2">
      ${fzIn('fzqDate', tk('fin.csv.date'), today, { type: 'date' })}
      ${it.act === 'vk' ? '<div></div>' : fzIn('fzqOdo', tk('vehicle.odometerReading'), '', { mode: 'numeric', unit: 'km', ph: lastOdo ? tk('vehicle.lastOdoPh', { odo: fzNum(fzD(lastOdo)) }) : tk('doc.optional') })}
    </div>
    <div class="fz-grid2">
      ${fzIn('fzqAmount', tk('qdone.costOptional'), '', { mode: 'decimal', unit: curSym() })}
      <div class="fin-paidby-wrap min-w-0">${fzSel('fzqPaidBy', tk('fin.csv.paidBy'), fzMemberOptions(), currentMember() ? currentMember().id : '')}</div>
    </div>
    <p class="text-[11px] text-ink/45 -mt-1 mb-2">${escapeHtml(tk('qdone.costHint'))}</p>
    <p id="fzqError" class="hidden text-xs text-red-500 mt-2"></p>
    <div class="flex items-center gap-3 mt-3 flex-wrap">
      <button type="button" id="fzqMore" class="text-xs text-pine hover:underline">${escapeHtml(tk('qdone.more'))}</button>
      ${openTask ? `<button type="button" id="fzqPlain" class="text-xs text-ink/50 hover:text-ink hover:underline">${escapeHtml(tk('qdone.plain'))}</button>` : ''}
    </div>
    <div class="flex items-center gap-2 mt-3">
      <div class="flex-1"></div>
      <button type="button" id="fzqCancel" class="px-3 py-2 rounded-lg text-sm text-ink/60 hover:text-ink">${tk('common.cancel')}</button>
      <button type="button" id="fzqSave" class="px-4 py-2 rounded-lg bg-pine text-white text-sm font-medium hover:bg-pine/90">✓ ${escapeHtml(tk('school.done2'))}</button>
    </div>`;
  fzOpenModal2(html, body => {
    fzYmWire(body);
    body.querySelectorAll('#fzqTires [data-tire]').forEach(b => b.addEventListener('click', () => {
      st.tires = b.dataset.tire;
      body.querySelectorAll('#fzqTires [data-tire]').forEach(x => x.classList.toggle('active', x === b));
    }));
    document.getElementById('fzqDate').addEventListener('change', () => {
      if (it.act === 'hu' && vtIsIso(fzVal('fzqDate'))) fzYmSet('fzqHuNext', vtAddMonths(fzVal('fzqDate').slice(0, 7) + '-01', huMonths, false).slice(0, 7));
    });
    document.getElementById('fzqCancel').addEventListener('click', fzCloseModal2);
    document.getElementById('fzqMore').addEventListener('click', () => { fzCloseModal2(); fzDueFull(v.id, it); });
    const plain = document.getElementById('fzqPlain');
    if (plain) plain.addEventListener('click', () => { fzCloseModal2(); fzCompleteTask(v, it.key); finShowToast(tk('pet.done')); });
    document.getElementById('fzqSave').addEventListener('click', () => fzSaveQuickDone(v.id, it, st));
  });
}
function fzSaveQuickDone(vid, it, st) {
  const v = fzVehicle(vid);
  if (!v) { fzCloseModal2(); return; }
  const err = msg => fzShowErr('fzqError', msg);
  const date = fzVal('fzqDate');
  if (!vtIsIso(date)) return err(tk('fin.err.needDate'));
  const odoRaw = it.act === 'vk' ? '' : fzVal('fzqOdo');
  const odo = odoRaw ? fzParseKm(odoRaw) : 0;
  if (odoRaw && (!isFinite(odo) || odo < 0 || odo > 3000000)) return err(tk('vehicle.pleaseEnterValidOdometer'));
  const amountRaw = fzVal('fzqAmount');
  const amount = amountRaw ? parseEuro(amountRaw) : 0;
  if (amountRaw && (!isFinite(amount) || amount < 0 || amount > 1000000)) return err(tk('home.pleaseEnterValidAmount'));
  let huNext = '';
  if (it.act === 'hu') {
    const hv = fzYmVal('fzqHuNext');
    if (hv.invalid) return err(tk('vehicle.pleaseEnterNextMot'));
    huNext = hv.ym;
  }
  if (odo) {
    const pts = fzOdoPoints(v);
    const before = pts.filter(p => p.date < date).map(p => p.odo);
    const after = pts.filter(p => p.date > date).map(p => p.odo);
    if ((before.length && odo < Math.max(...before)) || (after.length && odo > Math.min(...after))) {
      if (!confirm(tk('vehicle.odometerReadingDoesntFit'))) return;
    }
  }
  const type = it.act === 'tires' ? 'tires' : it.act === 'hu' ? 'hu' : it.act === 'vk' ? 'other' : 'service';
  const log = {
    id: newRecordId(), vehicle: v.id, type, date, odo: odo || '',
    fuel: '', sort: '', where: '', qty: '', price: '', full: false, station: '',
    desc: type === 'service' ? fzVal('fzqDesc').slice(0, 120) : it.act === 'vk' ? tk('vehicle.insurancePlate') + ' ' + String(it.key || '').slice(3) : '',
    inspection: type === 'service',
    huResult: type === 'hu' ? (fzVal('fzqHuResult') || 'none') : '',
    tireSwitch: type === 'tires' ? st.tires : '',
    tireDot: '',
    amount: amount > 0 ? Math.round(amount * 100) / 100 : '',
    booked: amount > 0, paidBy: fzVal('fzqPaidBy'),
    note: '', created: new Date().toISOString(),
  };
  const fromDue = { key: it.key, type: it.act === 'service' ? 'service' : it.act, need: it.need };
  // Insurance plate: the new number replaces the old one on the vehicle (empty = keep it)
  const plate = it.act === 'vk' ? fzPlateText(fzVal('fzqPlate')).slice(0, 16) : '';
  fzCommitLog(v, log, { huNext, fromDue, close: fzCloseModal2, patch: plate ? { plate } : null });
}
function fzDueOpen(vid, key) {
  const v = fzVehicle(vid);
  if (!v) return;
  const it = fzDueItems(v, finTodayIso(), true).find(x => x.key === key);
  if (!it) return;
  if (it.act === 'contract') { openContractDetail(it.id); return; }
  if (it.act === 'assign') { fzOpenContractAssign(vid); return; }
  if (it.act === 'edit') { fzOpenVehicleModal(vid); return; }
  if (it.act === 'deadline') { fzOpenDeadline(vid, it.id); return; }
  if (fzDetailId !== vid || currentView !== 'vehicles') { fzOpenVehicle(vid); return; }
  fzDueDone(vid, key);
}

/* ---------- Events ---------- */
function fzHandleAct(act, ds) {
  switch (act) {
    case 'open': fzOpenVehicle(ds.v); break;
    case 'back': fzBackToList(); break;
    case 'new-kind': fzOpenVehicleModal(null, ds.kind); break;
    case 'edit': fzOpenVehicleModal(ds.v); break;
    case 'log-new': fzOpenLogModal({ vehicleId: ds.v, type: ds.type || '' }); break;
    case 'log-edit': fzOpenLogModal({ logId: ds.id }); break;
    case 'log-filter': fzLogFilter = ds.f; fzLogLimit = 25; renderVehicles(); break;
    case 'log-more': fzLogLimit += 50; renderVehicles(); break;
    case 'due-done': fzDueDone(ds.v, ds.key); break;
    case 'due-open': fzDueOpen(ds.v, ds.key); break;
    case 'deadline-new': fzOpenDeadline(ds.v); break;
    case 'deadline-edit': fzOpenDeadline(ds.v, ds.id); break;
    case 'contract': openContractDetail(ds.id); break;
    case 'contract-assign': fzOpenContractAssign(ds.v); break;
    case 'contract-new': fzNewContract(ds.v); break;
    case 'archive': fzOpenArchive(ds.v); break;
    case 'unarchive': fzUnarchive(ds.v); break;
    case 'doc-add': {
      const sel = document.getElementById('fzDocTypeSelect');
      fzUploadDoc(ds.v, (sel && sel.value) || 'other');
      break;
    }
    case 'doc-link': fzOpenDocLink(ds.v); break;
    case 'doc-open': openDocDetail(ds.id); break;
    case 'doc-all': fzShowDocsOf(ds.v); break;
    case 'copy': vtCopyText(ds.text, tk('common.copied')); break;
    case 'to-balance': fzBalVehicle = ds.v; fzBalPeriod = 'year'; fzBalYear = new Date().getFullYear(); fzTab = 'balance'; renderVehicles(); document.getElementById('fzScroll').scrollTop = 0; break;
    case 'bal-period': fzBalPeriod = ds.p; renderVehicles(); break;
    case 'bal-year': fzBalYear += Number(ds.d) || 0; renderVehicles(); break;
    case 'bal-pick': fzBalVehicle = ds.v; renderVehicles(); break;
    default: break;
  }
}
/* ---------- The page (until pinn. 1.173 src/parts/pages/vehicles.html) ---------- */
const FZ_PAGE = `
      <div class="px-4 sm:px-6 pt-4 pb-3 border-b border-ink/10 shrink-0">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h2 data-tk="nav.vehicles" class="font-serif text-lg leading-tight">Vehicles</h2>
            <button data-tk-attr="aria-label:fin.switchFund" id="fundPillFz" type="button" class="fund-sub hidden" aria-label="Switch fund"></button>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button data-tk="vehicle.vehicle3" id="fzHeaderBtn" type="button" class="px-3 py-1.5 rounded-lg bg-pine text-white text-xs font-medium hover:bg-pine/90 transition whitespace-nowrap">+ Vehicle</button>
          </div>
        </div>
        <!-- Switch: vehicles / balance / calculator -->
        <div data-tk-attr="aria-label:vehicle.vehiclesSection" class="flex items-center gap-1 bg-ink/5 rounded-full p-1 text-xs mt-3 w-full sm:w-fit" role="tablist" aria-label="Vehicles section">
          <button data-tk="nav.vehicles" type="button" data-fztab="list" class="fz-tab-btn flex-1 sm:flex-none px-4 py-1.5 rounded-full transition" role="tab">Vehicles</button>
          <button data-tk="fin.stat.balance" type="button" data-fztab="balance" class="fz-tab-btn flex-1 sm:flex-none px-4 py-1.5 rounded-full transition" role="tab">Balance</button>
          <button data-tk="vehicle.calculators" type="button" data-fztab="calculators" class="fz-tab-btn flex-1 sm:flex-none px-4 py-1.5 rounded-full transition" role="tab">Calculators</button>
        </div>
      </div>
      <div id="fzScroll" class="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4">
        <div id="fzPane" class="max-w-3xl mx-auto flex flex-col gap-4"></div>
      </div>`;
// The container is declared by pinn. (client.view.section in addon.json); without it (should not happen) one of our own
function fzEnsurePage() {
  let sec = document.getElementById('vehiclesSection');
  if (!sec) {
    sec = document.createElement('div');
    sec.id = 'vehiclesSection';
    sec.className = 'hidden flex-1 min-h-0 bg-white/40 pinn-addon-page';
    document.body.appendChild(sec);
  }
  if (document.getElementById('fzPane')) return sec;
  sec.removeAttribute('data-pa-wait');
  sec.dataset.i18nCtx = 'fz';
  sec.innerHTML = FZ_PAGE;
  try { if (window.PINN_I18N && PINN_I18N.apply) PINN_I18N.apply(sec); } catch (e) { /* texts stay English */ }
  return sec;
}

(function initVehiclesUi() {
  fzEnsurePage();
  const pill = document.getElementById('fundPillFz');
  if (pill) pill.addEventListener('click', () => { if (typeof openFundsModal === 'function') openFundsModal(); });
  const pane = document.getElementById('fzPane');
  pane.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-fzact]');
    if (!el || !pane.contains(el)) return;
    ev.stopPropagation();
    fzHandleAct(el.dataset.fzact, el.dataset);
  });
  pane.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const el = ev.target.closest('[role="button"][data-fzact]');
    if (!el) return;
    ev.preventDefault();
    fzHandleAct(el.dataset.fzact, el.dataset);
  });
  pane.addEventListener('input', (ev) => { if (ev.target.classList.contains('fz-calc')) fzCalc(); });
  pane.addEventListener('change', (ev) => { if (ev.target.classList.contains('fz-calc')) fzCalc(); });
  document.querySelectorAll('.fz-tab-btn').forEach(b => b.addEventListener('click', () => {
    if (fzTab === b.dataset.fztab && fzTab === 'list' && fzDetailId) { fzBackToList(); return; }
    fzTab = b.dataset.fztab;
    renderVehicles();
    document.getElementById('fzScroll').scrollTop = 0;
  }));
  document.getElementById('fzHeaderBtn').addEventListener('click', () => {
    if (fzTab === 'list' && fzDetailId && fzVehicle(fzDetailId)) {
      if (fzIsArchived(fzVehicle(fzDetailId))) { finShowToast(tk('vehicle.vehicleArchived')); return; }
      fzOpenLogModal({ vehicleId: fzDetailId });
    } else fzOpenVehicleModal(null);
  });
})();

/* ---------- Registration with pinn. (add-on interface, pinn. 1.174.0) ---------- */
(function fzRegisterAddon() {
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  const fzOnPage = () => currentView === 'vehicles';
  window.pinnAddon.register({
    id: 'vehicles',
    view: {
      label: () => tk('nav.vehicles'),
      show: () => {
        fzEnsurePage();
        // "continue where you left off" (js/resume.js): tab and opened vehicle
        const r = typeof resumeTake === 'function' ? resumeTake('vehicles') : null;
        if (r) {
          const tab = { liste: 'list', bilanz: 'balance', rechner: 'calculators' }[r.tab] || r.tab;   // noted by version 1.x
          if (['list', 'balance', 'calculators'].includes(tab)) fzTab = tab;
          fzDetailId = r.detail || null;
        }
        fzDetailId = fzDetailId && fzVehicle(fzDetailId) ? fzDetailId : null;
        renderVehicles();
        loadExpenses();
        loadFinDocs();
        ensureFinDocToken().then(refreshDocLinks);
      },
    },
    // automatic tasks (inspection, service, tyres …) and the takeover of older vehicle documents
    ready: () => { if (!isCurrentUserGuest()) fzStart(); },
    // the family data changed (another device, a fund was switched)
    sync: () => { if (fzOnPage()) renderVehicles(); },
    taskAction: (task) => fzTaskAction(task),
    link: (p) => {
      const id = p.get('vehicle') || p.get('fahrzeug');
      if (!id) return false;
      if (isCurrentUserGuest()) return true;
      const fund = p.get('fund') || p.get('kasse');
      try { if (fund && typeof ntSwitchFund === 'function') ntSwitchFund(fund); } catch (e) { /* fund unknown */ }
      if (fzVehicle(id)) fzOpenVehicle(id);
      else setView('vehicles');
      return true;
    },
    search: (words, q) => {
      if (isCurrentUserGuest() || !finance) return [];
      return fzVehicles().filter(Boolean).map(v => ({
        icon: fzIcon(v) || '🚗', title: fzName(v),
        sub: [tk('search.type.vehicle'), fzPlateText(v.plate), [v.make, v.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ') || tk('search.openVehicle'),
        hay: [fzName(v), fzPlateText(v.plate), v.make, v.model, v.vin, 'auto fahrzeug vehicle car'].join(' '),
        run: () => fzOpenVehicle(v.id),
      }));
    },
    help: { icon: '🚗', title: () => tk('nav.vehicles'), quick: () => tk('help.ch.vehicles.quick'), detail: () => tk('help.ch.vehicles.detail') },
    provides: {
      // read access for Documents, Contracts, Finance, the bell and the PDF reader of pinn.
      'vehicles.list': () => fzVehicles(),
      'vehicles.active': () => fzActiveVehicles(),
      'vehicles.get': (id) => fzVehicle(id),
      'vehicles.name': (v) => fzName(v),
      'vehicles.shortName': (v) => fzShortName(v),
      'vehicles.label': (v) => fzKind(v && v.kind).icon + ' ' + fzName(v),
      'vehicles.icon': (v) => fzIcon(v),
      'vehicles.plateText': (p) => fzPlateText(p),
      'vehicles.isArchived': (v) => fzIsArchived(v),
      'vehicles.linkLabel': (id) => fzLinkLabel(id),
      'vehicles.logById': (id) => fzLogById(id),
      'vehicles.forDoc': (docId) => fzVehiclesForDoc(docId),
      'vehicles.matchInText': (text) => fzMatchVehicleInText(text),
      // actions
      'vehicles.open': (id) => { if (fzVehicle(id)) fzOpenVehicle(id); else setView('vehicles'); },
      'vehicles.openLog': (opts) => fzOpenLogModal(opts || {}),
      'vehicles.setDocVehicles': (docId, ids) => fzSetDocVehicles(docId, ids),
      'vehicles.applyDoc': (vid, docType, fields) => fzApplyDocToVehicle(vid, docType, fields),
      'vehicles.afterChange': () => fzAfterChange(),
      'vehicles.render': () => { if (fzOnPage()) renderVehicles(); },
      // documents or receipts changed (js/documents.js, js/contracts.js): the open vehicle and an open entry show them
      'vehicles.docsChanged': () => {
        if (fzOnPage() && fzTab === 'list' && fzDetailId) renderVehicles();
        if (fzModalState && fzModalState.mode === 'log') fzRenderLogDocs();
      },
      // receipts picked for a new entry (js/contracts.js, file field of Finance): uploaded after saving
      'vehicles.pendingDocs': (files) => {
        fzLogPending = fzLogPending.concat(Array.from(files || [])).slice(0, 10);
        fzRenderLogDocs();
      },
      'resume.vehicles': () => ({ tab: fzTab, detail: fzDetailId || '' }),
    },
  });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('vehicles');
