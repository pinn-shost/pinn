/* pinn. – Moving banner pictures (js/bannerscenes.js, since 2.11.0)
   Classic script, no build step: loaded before js/bannerpicker.js (load order: src/frame.html and pinn-setup.sh).
   Five drawn pictures for the banner of a person: mountain lake with a sailing boat, lighthouse, balloons, winter hut and autumn
   railway. They are drawn by pinn. itself as SVG (no files, no requests, sharp at every size) and move a little.
   Moving costs energy, so a picture stands still while it is off the screen, while the app is in the background or idle
   (html.pinn-idle, js/idlemode.js) and always with "reduce motion". The previews in the chooser never move.
     bnScenes()          -> [{ id, name, hint }]
     bnIsScene(kind)     -> is this kind one of the pictures?
     bnSceneHtml(kind)   -> the moving picture for a page
     bnSceneStill(kind)  -> CSS url("…") of the picture standing still */

// The lake of the first picture: sky, mountains, water, trees
const BN_SKY = `<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#5B8FB5"/><stop offset="1" stop-color="#F7DDB8"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop stop-color="#E3B48E"/><stop offset=".35" stop-color="#5E8CA6"/><stop offset="1" stop-color="#1F4A5E"/></linearGradient></defs><rect width="1600" height="620" fill="url(#a)"/><circle cx="1080" cy="400" r="74" fill="#FFF1D2"/><path d="M0 480L220 300 380 420 600 210 820 430 980 330 1240 500 1420 380 1600 470V640H0Z" fill="#7E93A8"/><path d="M0 560L180 440 420 540 700 400 980 560 1240 470 1600 570V660H0Z" fill="#4C6B7C"/><rect y="620" width="1600" height="380" fill="url(#b)"/><path d="M980 660h200M1000 700h160M1020 745h120" stroke="#FFF1D2" stroke-width="12" stroke-linecap="round" opacity=".6"/><path d="M0 640C160 600 300 650 420 630L380 1000H0Z" fill="#23424A"/><path d="M90 640l60-200 60 200zM190 660l50-170 50 170zM20 650l40-140 40 140z" fill="#1B353C"/>`;

// One picture, drawn in 1600 x 1000 units. still = without any movement
function bnDraw(kind, still) {
  const go = (vals, dur, off, body, type) => `<g${still ? ` transform="${type || 'translate'}(${vals[1]})"` : ''}>${still ? '' : `<animateTransform attributeName="transform" type="${type || 'translate'}" values="${vals.join(';')}" dur="${dur}s" begin="-${off}s" repeatCount="indefinite"/>`}${body}</g>`;
  const fade = (vals, dur, off) => still ? '' : `<animate attributeName="opacity" values="${vals.join(';')}" dur="${dur}s" begin="-${off}s" repeatCount="indefinite"/>`;
  const sky = (...st) => `<defs><linearGradient id="a" x2="0" y2="1">${st.map((x, i) => `<stop offset="${i / (st.length - 1)}" stop-color="${x}"/>`).join('')}</linearGradient></defs><rect width="1600" height="1000" fill="url(#a)"/>`;
  const swell = (y, amp, per, fill, dur, dir) => go([dir > 0 ? `${-per} 0` : '0 0', dir > 0 ? '0 0' : `${-per} 0`], dur, 0, `<path d="M0 ${y}q${per / 4} ${-amp} ${per / 2} 0${`t${per / 2} 0`.repeat(Math.ceil(3600 / per))}V1000H0Z" fill="${fill}"/>`);
  const cloud = (y, k, dur, off, op) => go(['-500 0', '700 0', '1900 0'], dur, off, `<path transform="translate(0 ${y}) scale(${k})" d="M40 60a34 34 0 0 1 8-67 56 56 0 0 1 106-10 42 42 0 0 1 62 30 24 24 0 0 1-4 47z" fill="#fff" opacity="${op}"/>`);
  let b = '';
  if (kind === 'lake') b = BN_SKY
    + `<path d="M980 660h200M1000 700h160M1020 745h120" stroke="#FFF1D2" stroke-width="10" stroke-linecap="round" opacity=".5">${fade([0.2, 0.8, 0.2], 5, 0)}</path>`
    + go(['-260 0', '900 0', '1750 0'], 70, 36, go(['-2 0 690', '2 0 690', '-2 0 690'], 5, 0, '<path d="M-110 655h220l-34 52H-78z" fill="#7A3E2C"/><path d="M0 650V450l100 180z" fill="#FDF6E8"/><path d="M-10 650V490l-70 140z" fill="#F0D9B5"/><path d="M-90 722h180" stroke="#FFF1D2" stroke-width="6" stroke-linecap="round" opacity=".5"/>', 'rotate'));
  else if (kind === 'coast') b = sky('#5BB4D6', '#BFE6EC', '#FBE9C8') + '<circle cx="420" cy="330" r="70" fill="#FFF3C4"/>'
    + cloud(300, 1.3, 120, 30, 0.85) + cloud(220, 0.9, 150, 95, 0.7) + swell(600, 14, 400, '#4FA3BF', 16, -1)
    + '<path d="M1040 690C1090 560 1180 520 1290 510 1420 500 1520 540 1600 530V1000H1000Z" fill="#5E8F6B"/><path d="M1000 1000C1010 800 1050 690 1120 620 1150 700 1130 820 1200 1000Z" fill="#C9A77C"/>'
    + '<path d="M1270 515L1290 265h70l20 250z" fill="#FDF8EF"/><path d="M1285 335h80l4 55h-88zM1277 430h98l4 52h-106z" fill="#C8463C"/><rect x="1282" y="215" width="86" height="52" rx="6" fill="#2F4858"/><path d="M1274 215l51-46 51 46z" fill="#C8463C"/>'
    + `<g opacity="${still ? 0.5 : 0}"><linearGradient id="l" x1="1"  x2="0"><stop stop-color="#FFF3C4" stop-opacity=".75"/><stop offset="1" stop-color="#FFF3C4" stop-opacity="0"/></linearGradient><path d="M1325 240L640 150v170z" fill="url(#l)"/>${fade([0, 0.9, 0, 0], 7, 2)}</g><circle cx="1325" cy="241" r="17" fill="#FFE9A3"/>`
    + [[0, 30, 1], [5, 34, 0.75], [19, 38, 0.9]].map(([off, dur, k], i) => go(['-120 60', '760 -40', '1750 30'], dur, off + 12, `<g transform="translate(0 ${390 + i * 46}) scale(${k})"><path d="M-46 0Q-24-30 0 0 24-30 46 0" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">${still ? '' : '<animate attributeName="d" values="M-46 0Q-24-30 0 0 24-30 46 0;M-46-14Q-24 6 0 0 24 6 46-14;M-46 0Q-24-30 0 0 24-30 46 0" dur="1.5s" repeatCount="indefinite"/>'}</path></g>`)).join('')
    + swell(690, 20, 320, '#3A8BAA', 11, 1) + swell(790, 24, 400, '#2A6F8F', 9, -1);
  else if (kind === 'balloons') {
    const ball = (c1, c2) => `<path d="M0-120a105 105 0 0 1 105 105C105 50 45 90 24 128h-48C-45 90-105 50-105-15A105 105 0 0 1 0-120z" fill="${c1}"/><path d="M0-120C60-90 60 60 14 128h-28C-60 60-60-90 0-120z" fill="${c2}"/><path d="M-20 128l6 34M20 128l-6 34" stroke="#5A4632" stroke-width="4"/><rect x="-20" y="160" width="40" height="30" rx="5" fill="#8A5A34"/>`;
    b = sky('#7FB4D8', '#F6C9B0', '#FCE8C8') + '<circle cx="330" cy="470" r="80" fill="#FFF4D6"/>' + cloud(260, 1.2, 160, 110, 0.6)
      + '<path d="M0 620Q300 480 640 590T1240 560 1600 600V1000H0Z" fill="#9DB89A"/>'
      + go(['-200 20', '650 -60', '1800 10'], 130, 47, `<g transform="translate(0 380) scale(.62)">${ball('#3F8F8B', '#F3E3C0')}</g>`)
      + go(['-200 0', '560 -50', '1800 -10'], 160, 128, `<g transform="translate(0 340) scale(.45)">${ball('#6C62B5', '#F2B8C6')}</g>`)
      + '<path d="M0 720Q380 590 800 690T1600 670V1000H0Z" fill="#6F9F74"/>'
      + go(['-200 30', '900 -40', '1800 20'], 100, 54, `<g transform="translate(0 420)">${ball('#D9574A', '#F7C65B')}</g>`)
      + '<path d="M0 840Q420 720 860 800T1600 770V1000H0Z" fill="#4D7F5A"/><path d="M120 830l300 170M420 790l420 210M760 785l480 215M1120 775l420 225" stroke="#3F6E4C" stroke-width="10" opacity=".55"/>';
  } else if (kind === 'winter') {
    const tree = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0-230l60 100H30l56 90H20V0h-40v-40h-66l56-90h-30z" fill="#27485A"/><path d="M0-230l34 56-34-12-34 12zM30-130l30 48-60-14-60 14 30-48 30 10z" fill="#E8F1F6"/></g>`;
    b = sky('#16324A', '#35637F', '#9DB9C8') + `<circle cx="1180" cy="290" r="58" fill="#F6F0DC"/>` + [[200, 220], [420, 300], [640, 210], [860, 280], [1020, 200], [1400, 240], [1500, 340]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff" opacity=".8">${fade([0.9, 0.2, 0.9], 3 + i % 3, i)}</circle>`).join('')
      + '<path d="M0 620L260 400 460 560 720 340 980 570 1220 420 1600 620V1000H0Z" fill="#6E8FA3"/><path d="M720 340l-92 78 60-8 34 36 38-34 62 10zM260 400l-70 60 48-4 30 26 54-34z" fill="#F2F7FA"/>'
      + '<path d="M0 690Q420 580 860 670T1600 640V1000H0Z" fill="#DCE8EF"/>' + tree(760, 690, 0.8) + tree(1440, 700, 1.1) + tree(1540, 720, 0.8)
      + [0, 2.6, 5.2].map((o) => still ? '' : go(['1207 500', '1240 400', '1290 300'], 8, o, `<circle r="24" fill="#fff" opacity="0">${fade([0.6, 0.3, 0], 8, o)}</circle>`)).join('')
      + '<path d="M1190 590v-80h36v100z" fill="#5B3A2A"/><rect x="1010" y="610" width="270" height="130" fill="#7A4B33"/><path d="M970 620l175-120 175 120-20 22-155-106-155 106z" fill="#F4F8FB"/><rect x="1120" y="650" width="56" height="90" fill="#4A2D1F"/>'
      + `<path d="M1040 650h52v46h-52zM1204 650h52v46h-52z" fill="#FFD27A">${fade([1, 0.75, 1, 0.85, 1], 4, 0)}</path>`
      + '<path d="M0 800Q500 700 980 760T1600 740V1000H0Z" fill="#F4F8FB"/>'
      + [[0, 14, 7, 0.9], [1, 20, 5, 0.7], [2, 27, 4, 0.55]].map(([n, dur, rr, op]) => go(['0 -1000', '-40 -500', '0 0'], dur, 0, Array.from({ length: 22 }, (_, i) => { const x = (i * 157 + n * 61) % 1600, y = (i * 263 + n * 97) % 1000; return `<circle cx="${x}" cy="${y}" r="${rr}"/><circle cx="${x}" cy="${y + 1000}" r="${rr}"/>`; }).join('').replace(/^/, `<g fill="#fff" opacity="${op}">`) + '</g>')).join('');
  } else if (kind === 'train') {
    const car = (x, col) => `<rect x="${x}" y="-92" width="190" height="82" rx="12" fill="${col}"/><path d="M${x + 18}-74h42v32h-42zM${x + 74}-74h42v32h-42zM${x + 130}-74h42v32h-42z" fill="#FFE6A8"/><circle cx="${x + 42}" cy="-8" r="13" fill="#2B2B2E"/><circle cx="${x + 148}" cy="-8" r="13" fill="#2B2B2E"/><path d="M${x + 190}-22h16" stroke="#2B2B2E" stroke-width="8"/>`;
    b = sky('#6FA3B8', '#F3C9A0', '#F9E2BE') + '<circle cx="1120" cy="330" r="66" fill="#FFF1D2"/>' + cloud(250, 1, 140, 60, 0.6)
      + '<path d="M0 600L240 420 480 560 760 360 1040 560 1320 400 1600 560V1000H0Z" fill="#A9877A"/><path d="M0 690Q260 540 560 640T1120 610 1600 650V1000H0Z" fill="#B8683A"/>'
      + [[90, 640], [190, 610], [330, 610], [500, 640], [700, 640], [900, 620], [1080, 620], [1250, 625], [1420, 640], [1540, 650]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="54" ry="62" fill="${['#D98A3D', '#C2562F', '#E3AE4B'][i % 3]}"/>`).join('')
      + go(['-1100 0', '760 0', '2100 0'], 46, 21, `<g transform="translate(0 600)">${car(-412, '#2F6F74')}${car(-206, '#2F6F74')}<rect x="0" y="-78" width="190" height="66" rx="14" fill="#8C2F2B"/><rect x="0" y="-112" width="74" height="100" rx="8" fill="#8C2F2B"/><path d="M14-98h44v34H14z" fill="#FFE6A8"/><path d="M142-78v-40h28v40z" fill="#2B2B2E"/><circle cx="36" cy="-10" r="17" fill="#2B2B2E"/><circle cx="96" cy="-10" r="17" fill="#2B2B2E"/><circle cx="156" cy="-10" r="17" fill="#2B2B2E"/>${[0, 1, 2].map((o) => go(['156 -130', '70 -190', '-60 -240'], 3, o, `<circle r="26" fill="#fff" opacity=".4">${fade([0.8, 0.45, 0], 3, o)}</circle>`)).join('')}</g>`)
      + `<path d="M0 600H1600V640H0Z" fill="#8E7B6C"/><path d="M0 640H1600V1000H1550${[...Array(7)].map((_, i) => `V760a90 90 0 0 0-180 0V1000h-46`).join('')}H0Z" fill="#A89382"/>`
      + '<path d="M0 900Q400 820 800 880T1600 850V1000H0Z" fill="#7C4A2C"/>';
  }
  return b;
}

const BN_BOX = '0 150 1600 720';
const BN_KINDS = ['lake', 'coast', 'balloons', 'winter', 'train'];
const bnStills = {};
let bnCount = 0;

function bnIsScene(kind) { return BN_KINDS.includes(kind); }
function bnScenes() { return BN_KINDS.map(id => ({ id, name: tk('bw.scene.' + id), hint: tk('bw.scene.' + id + 'Hint') })); }
function bnReduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
function bnSceneStill(kind) {
  if (!bnIsScene(kind)) return '';
  if (!bnStills[kind]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BN_BOX}" width="800" height="360" preserveAspectRatio="xMidYMid slice">${bnDraw(kind, true)}</svg>`;
    bnStills[kind] = `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')}")`;
  }
  return bnStills[kind];
}
// Inside the page the picture is a real <svg>, so it can be stopped; its gradients get IDs of their own
function bnSceneHtml(kind) {
  if (!bnIsScene(kind)) return '';
  const p = 'bn' + (++bnCount) + '-';
  const inner = bnDraw(kind, bnReduced()).replace(/ id="(\w+)"/g, ` id="${p}$1"`).replace(/url\(#(\w+)\)/g, `url(#${p}$1)`);
  setTimeout(bnWatch, 0);
  return `<svg class="bn-scene" viewBox="${BN_BOX}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/* ---------- Energy: only move while somebody can see it ---------- */
const bnSeen = new WeakMap();   // svg -> is it on the screen?
let bnObserver = null;
function bnApply(svg) {
  const run = bnSeen.get(svg) && !document.hidden && !document.documentElement.classList.contains('pinn-idle') && !bnReduced();
  try {
    if (run && svg.animationsPaused()) {
      // one clock for all: after the page was drawn again the boat goes on where it was
      svg.setCurrentTime((Date.now() / 1000) % 100000);
      svg.unpauseAnimations();
    } else if (!run && !svg.animationsPaused()) svg.pauseAnimations();
  } catch (e) { /* no animation control: the browser decides */ }
}
function bnApplyAll() { document.querySelectorAll('svg.bn-scene').forEach(bnApply); }
function bnWatch() {
  if (!bnObserver && 'IntersectionObserver' in window) {
    bnObserver = new IntersectionObserver(list => list.forEach(e => { bnSeen.set(e.target, e.isIntersecting); bnApply(e.target); if (!e.target.isConnected) bnObserver.unobserve(e.target); }));
  }
  document.querySelectorAll('svg.bn-scene').forEach(svg => {
    if (bnSeen.has(svg)) return;
    bnSeen.set(svg, true);
    try { svg.pauseAnimations(); } catch (e) { /* see bnApply */ }
    bnApply(svg);
    if (bnObserver) bnObserver.observe(svg);
  });
}
document.addEventListener('visibilitychange', bnApplyAll);
try { new MutationObserver(bnApplyAll).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* ignore */ }

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('bannerscenes');
