#!/usr/bin/env node
/* pinn. – tool for community add-ons (addons/pinn-addon.js, since pinn. 2.6.0)

   Creates the skeleton of an add-on, checks it, raises its version and packs it as <id>-<version>.zip for the discussions on GitHub
   (category "Add-ons"). One file, no packages. On a computer it needs Node.js 18 or newer; in a browser the same file offers
   window.PinnAddonKit (used by the add-on builder on pinn-app.com).

     node pinn-addon.js new                         asks for everything and creates the folder <id>/
     node pinn-addon.js check <folder | zip>        checks an add-on
     node pinn-addon.js version <folder> <x.y.z>    raises the version (addon.json, VERSION, CHANGELOG.md)
     node pinn-addon.js pack <folder>               checks and writes <id>-<version>.zip and the text for the discussion
     node pinn-addon.js help                        all options of "new" without questions

   PinnAddonKit (pure functions, a file is { path, text }, paths without the folder of the add-on):
     DATA                      languages, regions, icons, permissions … for forms
     create(options)           -> [file]     options: see normalize()
     check(files)              -> { ok, errors: [text], warnings: [text], id, version, label, zipName }
     setVersion(files, v)      -> [file]
     post(files)               -> { title, body }   title and text of the discussion
     zip(files, folder)        -> Uint8Array
     unzip(Uint8Array)         -> Promise<[file]>   (paths without the folder around addon.json)

   The guide is addons/README.md in the repository of pinn. – the block DATA below is written by
   .github/scripts/check-addons.js --write from the files of pinn., never by hand. */

(function (root) {
  'use strict';

  /* DATA-START */
  const DATA = {
    languages: {"en":{"name":"English","en":"English"},"fr":{"name":"Français","en":"French"},"es":{"name":"Español","en":"Spanish"},"it":{"name":"Italiano","en":"Italian"},"pt":{"name":"Português","en":"Portuguese"},"zh":{"name":"中文","en":"Chinese"},"ja":{"name":"日本語","en":"Japanese"},"ko":{"name":"한국어","en":"Korean"},"de":{"name":"Deutsch","en":"German"},"ru":{"name":"Русский","en":"Russian"},"nl":{"name":"Nederlands","en":"Dutch"},"tr":{"name":"Türkçe","en":"Turkish"},"pl":{"name":"Polski","en":"Polish"},"uk":{"name":"Українська","en":"Ukrainian"},"cs":{"name":"Čeština","en":"Czech"},"sv":{"name":"Svenska","en":"Swedish"},"da":{"name":"Dansk","en":"Danish"},"nb":{"name":"Norsk","en":"Norwegian"},"fi":{"name":"Suomi","en":"Finnish"},"hu":{"name":"Magyar","en":"Hungarian"}},
    forms: {"en":["one","other"],"fr":["one","other"],"es":["one","other"],"it":["one","other"],"pt":["one","other"],"zh":["other"],"ja":["other"],"ko":["other"],"de":["one","other"],"ru":["one","few","many"],"nl":["one","other"],"tr":["one","other"],"pl":["one","few","many"],"uk":["one","few","many"],"cs":["one","few","other"],"sv":["one","other"],"da":["one","other"],"nb":["one","other"],"fi":["one","other"],"hu":["one","other"]},
    regions: ["DE","AT","CH","LI","LU","BE","NL","FR","MC","ES","AD","PT","IT","MT","GB","IE","DK","NO","SE","FI","IS","PL","CZ","SK","HU","SI","HR","BA","RO","BG","GR","CY","TR","EE","LV","LT","UA","RU","US","CA","MX","BR","AR","CL","CO","PE","AU","NZ","ZA","IL","AE","SA","EG","MA","IN","CN","JP","KR","TW","HK","SG","TH","PH","ID","MY","VN"],
    permissions: ["tasks","calendar","shopping","push","smarthome","location","network"],
    icons: ["⏰","❔","❗","❓","🍅","🍊","🍋","🍌","🍎","🗄","🍼","🎒","⚽","🎾","🏀","🛝","🪀","🎈","🩹","🏛","🏦","📊","🔢","🧺","🚿","🛁","⛱","🏖","🏝","🛏","🛌","🍺","🔔","🔕","🚲","🚴","⚡","📖","📚","📜","🔖","🍾","🍝","🥗","🥣","📦","📮","🍞","🥖","🧱","🧹","🫧","🪣","🏗","🏙","🏢","🏪","🏬","🏰","💡","🚌","🍰","🎂","📅","📆","🗓","☎","📞","📷","📸","🥫","🧂","🚐","🚓","🚕","🚗","🚙","💳","🥕","🥦","🛒","💬","🗣","☑","✅","✔","🧀","🍫","🍬","⛪","💒","📎","📋","⌚","🕐","🕒","🕓","☁","☕","🍵","💰","💵","💶","💸","🪙","🔘","🎚","🧭","❌","🥛","🥤","🧁","🍽","📄","📰","🚪","🟢","🟩","🔴","🟡","💦","💧","🚰","🏋","🥚","🧯","👀","👁","🔭","🍿","🎞","🎥","🎬","♨","🔥","🏁","🚩","❄","🧪","🌷","🌸","🌺","🌻","🌼","💐","🌫","📁","🗂","⛽","🎮","🎲","⚙","🎀","🎁","🛍","👓","🌍","🌐","⛏","🔨","✋","👋","🙋","🙏","🤝","🎧","♥","❤","💓","💖","💚","💛","💜","🏘","🏚","🏠","🏡","🏥","⌛","⏳","🧊","🍦","🍨","🪪","🧥","🔑","🗝","🪜","💻","🖥","🍁","🍂","🛟","🔗","🔐","🔒","✉","📨","🍖","🥩","🦴","📟","🎙","🌙","💤","😴","🏍","🛵","⛰","⛷","🏔","🎡","🎵","🎶","🎸","🔇","⛔","🚫","📝","🎨","🍳","🅿","⛅","🌤","🎉","🎊","🥳","🐾","✍","✏","📱","📲","📴","🖼","🐷","💊","📍","🗺","🎄","🎅","🍕","✈","🛰","🌵","🌾","🪴","🔌","➕","🔋","🪫","🖨","📌","🧷","🧩","🌦","🌧","🌈","🧾","♻","🔁","🔄","💍","🤖","📏","📐","⚖","🎓","🏫","✂","🛴","🔍","🔎","🛡","⛵","🚢","👔","👕","👖","👗","👚","👜","👟","🧦","🩳","📡","🆘","🚑","🚒","🚨","😂","😊","😎","😮","🙂","🤗","🧼","🛋","🪑","🎤","🔊","✨","🆕","🧽","🌱","🌿","🍃","⭐","🌟","🩺","⛈","💼","🧳","☀","🌞","🌅","🌇","🧴","🏊","💉","🩸","🏷","🎯","⛺","🏕","🌡","🤒","👍","💪","🙌","🎟","🎫","🚽","🦷","🪥","🧸","🧻","🚆","🚉","🚊","🗑","⬇","📥","⬆","📤","🌳","🌴","🪵","📉","📈","🏅","🏆","🚚","🚛","📺","🛞","↩","🕷","😐","🙁","☔","🔓","👤","👥","📇","🕶","🏃","🚶","🥾","👛","⚠","🌊","〰","📶","🛜","🌀","🌬","💨","🪟","🛤","🎛","🍷","👷","🔧","🛠","🌹","🪻","🌲","🍀","🍄","🍓","🌽","🌶","🚘","🛻","🏎","🚜","🛖","🧑","🧒","👦","👧","👨","👩","👴","👵","👶","👨‍👩‍👧","👨‍👩‍👦","👨‍👩‍👧‍👦","👪","🧑‍🤝‍🧑","👫","💑","🧑‍🍼","💇","💇‍♀","💇‍♂","🐶","🐕","🦮","🐩","🐕‍🦺","🐱","🐈","🐈‍⬛","🐰","🐇","🐹","🐭","🐁","🐿","🦔","🐦","🦜","🦉","🐓","🐤","🐣","🐥","🐠","🐟","🐡","🐴","🐎","🐢","🐍","🦎"],
    addonIds: ["baby","board","chat","contacts","health","home","homeassistant","kids","lending","location","pets","polls","review","school","security","shifts","vehicles","voice"],
    textPrefixes: ["account","addon","admin","app","avatar","bday","bell","bimp","bw","cal","calForm","calLink","cat","chat","clash","common","contract","cook","dashBg","dashboard","dashc","dashw","depot","devices","doc","emergency","errorLog","event","famTile","family","fin","fmp","fund","gh","guests","help","holiday","home","household","invite","kb","kid","lists","loc","lock","lockc","login","mainAdmin","maint","meal","member","mlock","nav","navbar","offline","outlook","overview","pantry","pdf","pet","pocket","poll","push","qdone","quick","quiet","recipe","refresh","repeat","ride","rotation","rp","school","search","security","setm","settings","shop","shortcut","smart","sos","sr","srv","stars","state","std","sys","tasks","tfa","trash","undo","unit","vehicle","waste","weather","weekday","wx","zr"],
    reservedIds: ["abstimmung","account","addon","addons","admin","ai","alerts","apikeys","app","appbadge","apple","appstart","areas","aufgaben","ausblick","ausleihe","autodark","avatar","baby","backups","bankimport","banner","bannerpicker","bannerscenes","base","basics","bday","bell","bereiche","bimp","birthday","birthdayparty","birthdays","board","business","bw","cal","calendar","calendaraccount","calendarfile","calendarlanes","calendarservice","calendarsources","calendartouch","calendarview","cat","celebrations","chat","clash","clashes","comfort","common","connection","contacts","contract","contracts","cook","cooking","cookmode","core","darkcolors","dashboard","dashboardaccount","dashboardbackground","dashboardsession","dashc","dashw","depot","design","devices","dienstplan","doc","documents","dokumente","dp","einrichtung","emergency","errorlog","erweiterungen","event","eventdetails","events","export","extensionapi","extensioncard","extensions","fahrzeuge","familie","familien","families","family","familyadmin","familypage","familysync","familytile","fin","finance","finanzen","fmp","fonts","formwindow","fund","funds","garten","geburtstag","geburtstage","gesundheit","gh","google","guests","haustiere","health","help","hinweise","holiday","holidays","home","homeassistant","household","icsparser","idlemode","invite","invites","kalender","kassen","kb","keyboard","ki","kid","kids","kidsdata","kinder","kurse","langsettings","languages","lending","lists","loan","loc","location","lock","lockc","login","loginscreen","mainadmin","maint","map","meal","mealplan","member","members","menubar","menulock","merge","mlock","mobile","muell","nav","navbar","network","netz","notices","offline","oldnames","ortung","outlook","overview","overviewsettings","pantry","pantry2","password","pdf","pdfreader","persist","pet","pets","pinentry","pinn","pinnwand","pocket","poll","polls","popups","powersave","profilepicker","profilepicture","profiles","protokoll","pullrefresh","push","qdone","qrcode","quick","quickentry","quickwindows","quiet","quotes","receipts","recipe","recipeactions","recipeamounts","recipedialog","recipeframe","recipeimages","recipeparser","recipeplus","recipes","refresh","region","repeat","residence","resume","returnkey","review","rezepte","ride","rotation","rp","rueckblick","save","savings","scenes","school","schule","search","security","serveraccess","servermessages","sessions","setm","settings","settingsmenu","setup","setupstart","shifts","shop","shopping","shoppinginput","shoppinglists","shortcut","shortcuts","sicherheit","sidebar","sitzungen","smart","smarthome","sos","sprache","sr","srv","standardnames","stars","state","std","storagemove","streaks","supplement","symbolcolors","symbolpicker","symbols","symbols2","symbols3","sys","system","tabarrows","taskdata","taskextras","tasks","tasksteps","terminal","textcore","tfa","time","timelayout","timewheel","timezone","trash","trips","two","twofactor","uistate","undo","unit","unlock","user","users","vehicle","vehicles","versioncheck","versionlog","vertraege","views","vocab","voice","vorrat","waste","wastecalendar","wb","weather","weathericons","weathertile","weekday","winterlook","wx","zeit","zr","zuhause"],
  };
  /* DATA-END */

  const MIN_CORE = '2.6.0';   // oldest pinn. that knows community add-ons (author, languages, regions)
  const REPO = 'https://github.com/pinn-shost/pinn';
  const ID_RE = /^[a-z][a-z0-9]{1,23}$/;
  const VERSION_RE = /^\d+\.\d+\.\d+$/;
  const GITHUB_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
  // Words ad blockers block in file names
  const BLOCKED_RE = /^ads?$|adver|analytic|track|push|banner|telemetr/;
  const RESERVED_AUTHOR_RE = /^pinn(app|shost|official|team)?$/;
  const PATH_RE = /^pb_hooks\/[a-z0-9][a-z0-9._-]*\.js$|^pb_public\/(js|css|i18n|img)\/[a-z0-9][a-z0-9._-]*\.(js|css|json|svg)$/;
  // Files next to pb_hooks/ and pb_public/ that belong into the ZIP
  const DOCS = ['addon.json', 'VERSION', 'README.md', 'CHANGELOG.md', 'COMPATIBILITY.md', 'LICENSE'];

  /* ---------- small helpers ---------- */
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
  const fill = (text, vars) => text.replace(/\{\{([a-zA-Z]+)\}\}/g, (all, k) => (vars[k] === undefined ? all : String(vars[k])));
  const byPath = (files, p) => files.find(f => f.path === p) || null;
  const placeholders = (v) => uniq(JSON.stringify(v).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(' ');
  function cmp(a, b) {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1; }
    return 0;
  }
  function forms(lang) { return DATA.forms[lang] || ['one', 'other']; }
  // "Garden by Blacky25 1.0.0" – the name an add-on has everywhere outside the menu
  function label(man) {
    const name = (man.name && man.name.en) || man.id, a = man.author && man.author.name;
    return name + (a ? ' by ' + a : '') + (man.version ? ' ' + man.version : '');
  }
  function idProblem(id) {
    if (!ID_RE.test(id)) return 'The ID needs 2 to 24 lower case letters or digits and starts with a letter.';
    if (DATA.reservedIds.includes(id)) return 'The ID "' + id + '" is used by pinn. itself. Please choose another one.';
    if (BLOCKED_RE.test(id)) return 'The ID "' + id + '" contains a word that ad blockers block. Please choose another one.';
    return '';
  }
  function authorProblem(name) {
    if (!String(name || '').trim()) return 'The name of the author is missing.';
    if (String(name).length > 40) return 'The name of the author is too long (40 characters at most).';
    if (/[<>]/.test(name) || RESERVED_AUTHOR_RE.test(String(name).toLowerCase().replace(/[^a-z0-9]/g, ''))) return 'This name cannot be used as an author.';
    return '';
  }
  const cleanIcon = (s) => String(s || '').replace(/\uFE0F/g, '');

  /* ---------- templates ----------
     {{id}} = ID, {{Name}} = English name, {{label}} = "Garden by Blacky25", {{fn}} = ID with a capital letter.
     No template literals inside the templates; the hooks join their paths with "+". */
  const T_JS = `/* pinn. community add-on "{{id}}": {{label}} (js/{{id}}.js)
   Classic script, loaded by pinn. after its texts i18n/{{id}}.<language>.js. Everything stays inside this function, so no name meets one of
   pinn. or of another add-on. Contents: {{contents}}, the registration with pinn.
   Guide: ${REPO}/blob/main/addons/README.md */
(function {{id}}Addon() {
  'use strict';
  if (!window.pinnAddon || typeof window.pinnAddon.register !== 'function') return;
  const api = window.pinnAddon.api('{{id}}');
  const esc = api.ui.escape;
{{body}}
  window.pinnAddon.register({
    id: '{{id}}',
{{register}}
    help: { icon: '{{icon}}', title: () => tk('{{id}}.title'), quick: () => tk('{{id}}.help.quick'), detail: () => tk('{{id}}.help.detail') },
  });
})();
`;
  const JS_SERVER = `
  let items = null;     // entries of the family, null = not loaded yet
  let failed = false;

  async function load() {
    try { items = (await api.server.get('/items')).items || []; failed = false; } catch (e) { failed = true; }
    draw();
  }
  async function send(path, body) {
    try { items = (await api.server.post(path, body)).items || []; } catch (e) { api.ui.toast(tk('{{id}}.error'), true); return false; }
    draw();
    return true;
  }
  // Redraws what is visible. Text of people always through esc() or textContent, never as HTML.
  function draw() {
{{drawCalls}}
  }
  function listHtml() {
    if (failed) return '<p class="{{id}}-note">' + esc(tk('{{id}}.error')) + '</p>';
    if (!items) return '<p class="{{id}}-note">…</p>';
    if (!items.length) return '<p class="{{id}}-note">' + esc(tk('{{id}}.empty')) + '</p>';
    return '<ul class="{{id}}-list">' + items.map(x => '<li><span>' + esc(x.text) + '</span>'
      + (canEdit() ? '<button type="button" data-remove="' + esc(x.id) + '" aria-label="' + esc(tk('{{id}}.remove')) + '">×</button>' : '') + '</li>').join('') + '</ul>';
  }
  // Guests and child-locked profiles only look (the server checks it as well)
  function canEdit() {
    const u = api.user.current();
    return !!u && !u.guest && !u.child;
  }
`;
  const JS_LOCAL = `
  // Redraws what is visible. Text of people always through esc() or textContent, never as HTML.
  function draw() {
{{drawCalls}}
  }
  function listHtml() { return '<p class="{{id}}-note">' + esc(tk('{{id}}.empty')) + '</p>'; }
`;
  const JS_PAGE_SERVER = `
  /* ---------- page ---------- */
  let page = null;
  function showPage(el) {
    page = el;
    if (!el.querySelector('.{{id}}-page')) {
      el.innerHTML = '<div class="{{id}}-page"><h2 class="font-head"></h2><p class="{{id}}-intro"></p>'
        + '<form class="{{id}}-form"><input type="text" maxlength="200" autocomplete="off"><button type="submit"></button></form><div class="{{id}}-body"></div></div>';
      el.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = el.querySelector('input'), text = input.value.trim();
        if (text && await send('/add', { text: text })) input.value = '';
      });
      el.querySelector('.{{id}}-body').addEventListener('click', (e) => {
        const b = e.target.closest('[data-remove]');
        if (b) send('/remove', { id: b.dataset.remove });
      });
    }
    el.querySelector('h2').textContent = tk('{{id}}.title');
    el.querySelector('.{{id}}-intro').textContent = tk('{{id}}.intro');
    el.querySelector('input').placeholder = tk('{{id}}.placeholder');
    el.querySelector('input').setAttribute('aria-label', tk('{{id}}.placeholder'));
    el.querySelector('form button').textContent = tk('{{id}}.add');
    el.querySelector('form').classList.toggle('hidden', !canEdit());
    load();
  }
  function drawPage() {
    const body = page && page.querySelector('.{{id}}-body');
    if (body) body.innerHTML = listHtml();
  }
`;
  const JS_PAGE_LOCAL = `
  /* ---------- page ---------- */
  let page = null;
  function showPage(el) {
    page = el;
    if (!el.querySelector('.{{id}}-page')) el.innerHTML = '<div class="{{id}}-page"><h2 class="font-head"></h2><p class="{{id}}-intro"></p><div class="{{id}}-body"></div></div>';
    el.querySelector('h2').textContent = tk('{{id}}.title');
    el.querySelector('.{{id}}-intro').textContent = tk('{{id}}.intro');
    draw();
  }
  function drawPage() {
    const body = page && page.querySelector('.{{id}}-body');
    if (body) body.innerHTML = listHtml();
  }
`;
  const JS_TILE = `
  /* ---------- tile of the overview ---------- */
  let tile = null;
  function drawTile() {
    if (tile) tile.innerHTML = {{tileHtml}};
  }
`;
  const T_CSS = `/* pinn. community add-on "{{id}}": {{label}} (css/{{id}}.css)
   Every class starts with the ID. Colours of the app: var(--c-pine), var(--c-mustard); dark mode: html.dark. */
.{{id}}-page { flex: 1; min-height: 0; width: 100%; max-width: 44rem; margin: 0 auto; padding: 1.25rem 1.25rem 6rem; overflow-y: auto; }
.{{id}}-page h2 { font-size: 1.35rem; }
.{{id}}-intro, .{{id}}-note { font-size: .875rem; line-height: 1.5; color: rgba(37, 35, 31, .62); margin: .35rem 0 1rem; }
.{{id}}-form { display: flex; gap: .5rem; margin-bottom: 1rem; }
.{{id}}-form.hidden { display: none; }
.{{id}}-form input { flex: 1; min-width: 0; padding: .6rem .8rem; border-radius: .7rem; border: 1px solid rgba(37, 35, 31, .15); background: #fff; font-size: 16px; }
.{{id}}-form button { padding: .6rem 1rem; border-radius: .7rem; background: var(--c-pine); color: #fff; font-size: .875rem; font-weight: 500; }
.{{id}}-list { display: flex; flex-direction: column; gap: .4rem; }
.{{id}}-list li { display: flex; align-items: center; justify-content: space-between; gap: .75rem; padding: .6rem .8rem; border: 1px solid rgba(37, 35, 31, .1); border-radius: .8rem; background: #fff; overflow-wrap: anywhere; }
.{{id}}-list button { width: 2rem; height: 2rem; flex-shrink: 0; border-radius: 999px; font-size: 1.1rem; opacity: .55; }
.{{id}}-list button:hover { opacity: 1; }
html.dark .{{id}}-intro, html.dark .{{id}}-note { color: rgba(237, 234, 226, .66); }
html.dark .{{id}}-form input, html.dark .{{id}}-list li { background: rgba(255, 255, 255, .06); border-color: rgba(255, 255, 255, .12); color: inherit; }
`;
  const T_HOOK = `// pb_hooks/{{id}}.pb.js
// pinn. community add-on "{{id}}": {{label}} – routes. The work is done in pinn-{{id}}.js.
// Every handler runs on its own: nothing declared at the top level of this file can be used inside a handler.
//   GET  /api/pinn/{{id}}/items            entries of the family
//   POST /api/pinn/{{id}}/add     { text } new entry (not for guests and child-locked profiles)
//   POST /api/pinn/{{id}}/remove  { id }   delete an entry (not for guests and child-locked profiles)

onBootstrap((e) => {
    e.next();
    try { require(__hooks + "/pinn-schema.js").ensureCurrent(); } catch (err) { console.log("[{{id}}] App schema check failed: " + err.message); }
    try { require(__hooks + "/pinn-{{id}}.js").ensureSchema(); } catch (err) { console.log("[{{id}}] Set-up failed: " + err.message); }
});

routerAdd("GET", "/api/pinn/{{id}}/items", (e) => {
    const api = require(__hooks + "/pinn-addonapi.js").forAddon("{{id}}");
    if (!api.isOn()) return api.off(e);
    const u = api.user(e);
    if (!u || !u.familyId) return api.deny(e, 401);{{guestCheck}}
    return e.json(200, { items: require(__hooks + "/pinn-{{id}}.js").list(u.familyId) });
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/{{id}}/add", (e) => {
    const api = require(__hooks + "/pinn-addonapi.js").forAddon("{{id}}");
    if (!api.isOn()) return api.off(e);
    const u = api.user(e);
    if (!u || !u.familyId) return api.deny(e, 401);
    if (u.guest || u.child) return api.deny(e, 403);
    const text = String((e.requestInfo().body || {}).text || "").trim().slice(0, 200);
    if (!text) return api.deny(e, 400, "The text is missing.");
    const lib = require(__hooks + "/pinn-{{id}}.js");
    lib.add(u.familyId, u.id, text);{{notify}}
    return e.json(200, { items: lib.list(u.familyId) });
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/{{id}}/remove", (e) => {
    const api = require(__hooks + "/pinn-addonapi.js").forAddon("{{id}}");
    if (!api.isOn()) return api.off(e);
    const u = api.user(e);
    if (!u || !u.familyId) return api.deny(e, 401);
    if (u.guest || u.child) return api.deny(e, 403);
    const lib = require(__hooks + "/pinn-{{id}}.js");
    lib.remove(u.familyId, String((e.requestInfo().body || {}).id || ""));
    return e.json(200, { items: lib.list(u.familyId) });
}, $apis.requireAuth("profiles"));
`;
  const T_MODULE = `// pb_hooks/pinn-{{id}}.js
// pinn. community add-on "{{id}}": {{label}} – server module, only loaded with require() by {{id}}.pb.js.
// Collection "{{id}}_items": family (relation, deleted with the family), owner (ID of the profile), text. No access rules: only the
// routes of the add-on read and write it, always with the family of the signed-in profile.

const COL = "{{id}}_items";

function findCol(name) { try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; } }

// Creates the collection at the first start; also while the add-on is switched off, so the data stays reachable
function ensureSchema() {
    if (findCol(COL)) return true;
    const fam = findCol("families");
    if (!fam) return false;
    $app.save(new Collection({
        type: "base",
        name: COL,
        fields: [
            { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: true },
            { name: "owner", type: "text", max: 40 },
            { name: "text", type: "text", max: 200, required: true },
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        ],
        indexes: ["CREATE INDEX idx_{{id}}_items_family ON " + COL + " (family)"],
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    }));
    return true;
}
function list(familyId) {
    return $app.findRecordsByFilter(COL, "family = {:f}", "-created", 500, 0, { f: familyId })
        .map(r => ({ id: r.id, text: r.getString("text"), owner: r.getString("owner") }));
}
function add(familyId, userId, text) {
    const r = new Record(findCol(COL));
    r.set("family", familyId);
    r.set("owner", userId);
    r.set("text", text);
    $app.save(r);
    return r.id;
}
function remove(familyId, id) {
    let r = null;
    try { r = $app.findRecordById(COL, id); } catch (e) { return false; }
    if (r.getString("family") !== familyId) return false;
    $app.delete(r);
    return true;
}

module.exports = { ensureSchema, list, add, remove };
`;
  const NOTIFY = `
    // English texts: for other languages choose the text with api.lang(userId) and use api.notify([userId], …)
    try { api.notifyFamily(u.familyId, { title: "{{Name}}", text: text, url: "/{{link}}", tag: "new" }, { except: u.id }); } catch (err) { api.log("warning", "notification: " + err.message); }`;
  const T_README = `# {{icon}} {{label}}

Community add-on for [pinn.](${REPO}), not made by pinn. itself.

{{text}}

- **ID:** \`{{id}}\`
- **Needs** pinn. {{minCore}} or newer
- **Languages:** {{languages}}
- **Made for:** {{regions}}
- **Install:** Settings → Add-ons → "Upload an add-on as a ZIP" (admins), file \`{{id}}-<version>.zip\`
- **Data:** {{data}}
- **Permissions:** {{permissions}}

What changed: [CHANGELOG.md](CHANGELOG.md). What it uses from pinn.: [COMPATIBILITY.md](COMPATIBILITY.md).
{{german}}`;
  const T_README_DE = `
---

## Deutsch

Community-Add-on für [pinn.](${REPO}), nicht von pinn. selbst.

{{textDe}}

**Einrichten:** Einstellungen → Add-ons → „Add-on als ZIP hochladen“ (Admins), Datei \`{{id}}-<version>.zip\`. Braucht pinn. {{minCore}} oder neuer.
`;
  const T_COMPAT = `# {{label}} – what it uses from pinn.

List every name of pinn. here that your add-on uses. When pinn. changes one of them, you see at once what to adapt.

- Interface 18 (\`pinnAddon.register\`, \`pinnAddon.api('{{id}}')\`), \`tk\`
{{server}}`;
  const T_DEVELOP = `# Building {{label}}

This file stays with you, it is not part of the ZIP. You can also give it to an AI that helps you.

1. Change the files below \`pb_hooks/\` and \`pb_public/\`.
2. \`node pinn-addon.js check {{id}}\`
3. New version: \`node pinn-addon.js version {{id}} 1.0.1\`, then write what changed into \`CHANGELOG.md\`.
4. \`node pinn-addon.js pack {{id}}\` writes \`{{id}}-<version>.zip\` and the text for the discussion.
5. Upload the ZIP to your own pinn. (Settings → Add-ons) and try it: on and off, as admin, guest and child, phone and PC, light and dark.
6. New add-on: open a discussion in the category "Add-ons" (${REPO}/discussions). New version: change title, text and ZIP of the same
   discussion and add a short comment, so everybody who follows it gets a message.

## Rules

- The ID is \`{{id}}\`. File names, text keys (\`{{id}}.title\`), CSS classes, collections (\`{{id}}_items\`), routes (\`/api/pinn/{{id}}/…\`) and browser
  storage (\`pinn.{{id}}.\`) start with it. Never change it later, otherwise pinn. sees another add-on.
- No visible text in the code: \`tk('{{id}}.…')\` and one file per language in \`pb_public/i18n/\`. English is always there, every other language
  in \`languages\` of \`addon.json\` has the same keys. Code, comments and file names are English.
- \`languages\` = languages it is translated into, \`regions\` = countries it is made for (without the field: everywhere). Profiles with another
  language or country do not see the add-on, unless they switch that on in the settings.
- Use \`pinnAddon.api('{{id}}')\` and, on the server, \`pinn-addonapi.js\` instead of inner functions of pinn.; what needs a permission stands in \`permissions\`.
- Never change a file or a function of pinn., load no code from other servers, never put text of people into the page as HTML.
- On the server always check \`isOn()\`, the sign-in and the family. No private data, addresses or passwords in the files.

Guide: ${REPO}/blob/main/addons/README.md
`;
  // Texts of the skeleton
  const TEXTS = {
    en: { intro: 'This is the page of your add-on.', empty: 'Nothing here yet.', add: 'Add', placeholder: 'New entry', remove: 'Remove', error: 'That did not work. Please try again.',
      quick: 'Open the add-on in the menu.', detail: 'What is it for?::Describe your add-on here.' },
    de: { intro: 'Das ist die Seite deines Add-ons.', empty: 'Hier ist noch nichts.', add: 'Hinzufügen', placeholder: 'Neuer Eintrag', remove: 'Entfernen', error: 'Das hat nicht geklappt. Bitte versuche es noch einmal.',
      quick: 'Öffne das Add-on im Menü.', detail: 'Wofür ist es da?::Beschreibe hier dein Add-on.' },
  };

  /* ---------- create ---------- */
  // Options: id, name { en, … }, text { en, … }, author, github, languages ['en', …], regions ['DE', …] ([] = everywhere), icon,
  // page, tile, server, push (true/false), guests, kids (may they open the page), link
  function normalize(o) {
    o = o || {};
    const out = {
      id: String(o.id || '').trim(), name: Object.assign({}, o.name), text: Object.assign({}, o.text), author: String(o.author || '').trim(), github: String(o.github || '').trim().replace(/^@/, ''),
      languages: uniq(['en'].concat(o.languages || [])), regions: uniq((o.regions || []).map(x => String(x).toUpperCase())), icon: cleanIcon(o.icon) || '🧩', link: String(o.link || ''),
      page: o.page !== false, tile: !!o.tile, server: !!(o.server || o.push), push: !!o.push, guests: !!o.guests, kids: !!o.kids,
    };
    const bad = [idProblem(out.id), authorProblem(out.author)];
    if (out.github && !GITHUB_RE.test(out.github)) bad.push('The GitHub name is not valid.');
    if (!String(out.name.en || '').trim()) bad.push('The English name is missing.');
    if (!String(out.text.en || '').trim()) bad.push('The English description is missing.');
    out.languages.forEach(l => { if (!DATA.languages[l]) bad.push('pinn. does not know the language "' + l + '".'); });
    out.regions.forEach(r => { if (!DATA.regions.includes(r)) bad.push('pinn. does not know the country "' + r + '".'); });
    if (!DATA.icons.includes(out.icon)) bad.push('pinn. has no symbol for ' + out.icon + '. Please choose another icon.');
    if (!out.page && !out.tile) bad.push('Choose a page, a tile or both.');
    const err = bad.filter(Boolean);
    if (err.length) { const e = new Error(err.join('\n')); e.list = err; throw e; }
    return out;
  }
  function create(options) {
    const o = normalize(options);
    const id = o.id, langs = Object.keys(DATA.languages).filter(l => o.languages.includes(l));
    const pick = (map, l) => String(map[l] || map.en).trim();
    const man = {
      id: id, version: '1.0.0', minCore: MIN_CORE, icon: o.icon,
      author: o.github ? { name: o.author, github: o.github } : { name: o.author },
      languages: langs.slice(), regions: o.regions.slice(),
      name: {}, text: {},
      client: { css: ['css/' + id + '.css'], js: ['js/' + id + '.js'], i18n: [id] },
    };
    langs.forEach(l => { man.name[l] = pick(o.name, l); man.text[l] = pick(o.text, l); });
    if (o.link) man.link = o.link;
    if (o.page) {
      man.client.view = { id: id, section: id + 'Section', icon: o.icon, after: 'family', guests: o.guests, kids: o.kids };
      man.client.links = [id];
    }
    man.data = { collections: o.server ? [id + '_items'] : [], localStorage: ['pinn.' + id + '.'] };
    man.permissions = o.push ? ['push'] : [];

    const v = { id: id, Name: man.name.en, label: label({ name: man.name, id: id, author: man.author }), icon: o.icon, minCore: MIN_CORE, text: man.text.en, textDe: man.text.de || '' };
    const body = [fill(o.server ? JS_SERVER : JS_LOCAL, { id: id, drawCalls: [o.page && '    drawPage();', o.tile && '    drawTile();'].filter(Boolean).join('\n') })];
    if (o.page) body.push(fill(o.server ? JS_PAGE_SERVER : JS_PAGE_LOCAL, v));
    if (o.tile) body.push(fill(JS_TILE, { tileHtml: 'listHtml()' }));
    const reg = [];
    if (o.page) {
      reg.push("    view: { label: () => tk('" + id + ".title'), show: (el) => showPage(el), hide: () => { page = null; } },");
      reg.push("    link: (params) => { if (!params.get('" + id + "')) return false; api.ui.openView('" + id + "'); return true; },");
    }
    if (o.tile) reg.push("    tiles: [{ id: 'main', icon: '" + o.icon + "', label: () => tk('" + id + ".title'), hint: () => ''," + (o.page && !o.guests ? " available: () => !(api.user.current() || {}).guest," : '') + " render: (el) => { tile = el; draw(); } }],");
    if (o.server) reg.push('    ready: () => { load(); },');
    if (o.server && o.tile) body[body.length - 1] += '\n  // Taps on "×" in the tile\n  document.addEventListener(\'click\', (e) => {\n    const b = tile && tile.contains(e.target) && e.target.closest(\'[data-remove]\');\n    if (b) send(\'/remove\', { id: b.dataset.remove });\n  });\n';

    const files = [
      { path: 'addon.json', text: JSON.stringify(man, null, 2) + '\n' },
      { path: 'VERSION', text: man.version + '\n' },
      { path: 'CHANGELOG.md', text: '# Changelog\n\n## 1.0.0\n\n- First version.\n' },
      { path: 'DEVELOP.md', text: fill(T_DEVELOP, v) },
      { path: 'README.md', text: fill(T_README, Object.assign({}, v, {
        languages: langs.map(l => DATA.languages[l].en).join(', '), regions: o.regions.length ? o.regions.join(', ') : 'every country',
        data: o.server ? 'own collection `' + id + '_items` on your server' : 'none on the server', permissions: man.permissions.join(', ') || 'none',
        german: man.text.de ? fill(T_README_DE, v) : '' })) },
      { path: 'COMPATIBILITY.md', text: fill(T_COMPAT, Object.assign({}, v, { server: o.server ? '- Server: `pinn-addonapi.js` (`forAddon("' + id + '")`), `pinn-schema.js` (`ensureCurrent`), collections `families` and `profiles`\n' : '' })) },
      { path: 'pb_public/css/' + id + '.css', text: fill(T_CSS, v) },
      { path: 'pb_public/js/' + id + '.js', text: fill(T_JS, Object.assign({}, v, { contents: [o.page && 'the page', o.tile && 'the tile of the overview'].filter(Boolean).join(', '),
        body: body.join(''), register: reg.join('\n') })) },
    ];
    langs.forEach(l => {
      const t = TEXTS[l] || TEXTS.en, k = {};
      k[id + '.title'] = man.name[l];
      if (o.page) k[id + '.intro'] = t.intro;
      k[id + '.empty'] = t.empty;
      if (o.server) Object.assign(k, { [id + '.remove']: t.remove, [id + '.error']: t.error });
      if (o.server && o.page) Object.assign(k, { [id + '.add']: t.add, [id + '.placeholder']: t.placeholder });
      k[id + '.help.quick'] = t.quick;
      k[id + '.help.detail'] = t.detail;
      files.push({ path: 'pb_public/i18n/' + id + '.' + l + '.js', text: textFile(v.label, id, l, k) });
    });
    if (o.server) {
      const guestCheck = o.guests || !o.page ? '' : '\n    if (u.guest) return api.deny(e, 403);';
      files.push({ path: 'pb_hooks/' + id + '.pb.js', text: fill(T_HOOK, Object.assign({}, v, { guestCheck: guestCheck, notify: o.push ? fill(NOTIFY, Object.assign({}, v, { Name: v.Name.replace(/["\\]/g, ''), link: o.page ? '?' + id + '=1' : '' })) : '' })) });
      files.push({ path: 'pb_hooks/pinn-' + id + '.js', text: fill(T_MODULE, v) });
    }
    return files.sort((a, b) => (a.path < b.path ? -1 : 1));
  }
  function textFile(name, id, lang, keys) {
    return '/* pinn. community add-on "' + id + '": ' + name + ' (i18n/' + id + '.' + lang + '.js), ' + DATA.languages[lang].en + ' */\n'
      + "window.PINN_I18N && window.PINN_I18N.addKeys('" + lang + "', " + JSON.stringify(keys, null, 2) + ');\n';
  }

  /* ---------- check ---------- */
  // The texts of a file: the object in addKeys('<language>', { … }) has to be JSON
  function readTexts(text) {
    const m = /addKeys\(\s*['"]([a-z]{2})['"]\s*,/.exec(text);
    if (!m) return null;
    const rest = text.slice(m.index + m[0].length);
    try { return { lang: m[1], keys: JSON.parse(rest.slice(rest.indexOf('{'), rest.lastIndexOf('}') + 1)) }; } catch (e) { return null; }
  }
  const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
  function check(files) {
    const errors = [], warnings = [];
    const bad = (t) => errors.push(t), hint = (t) => warnings.push(t);
    const done = (man) => ({ ok: !errors.length, errors: errors, warnings: warnings, id: (man && man.id) || '', version: (man && man.version) || '', label: man ? label(man) : '',
      zipName: man && man.id && man.version ? man.id + '-' + man.version + '.zip' : '' });
    const manFile = byPath(files, 'addon.json');
    if (!manFile) { bad('addon.json is missing.'); return done(null); }
    let man;
    try { man = JSON.parse(manFile.text); } catch (e) { bad('addon.json is no valid JSON: ' + e.message); return done(null); }
    if (!man || typeof man !== 'object' || Array.isArray(man)) { bad('addon.json has to be an object.'); return done(null); }
    const id = String(man.id || '');
    const problem = idProblem(id);
    if (problem) { bad('addon.json: ' + problem); if (!ID_RE.test(id)) return done(man); }
    const strings = (x) => (Array.isArray(x) ? x.map(String) : []);

    // who, version
    const author = man.author && typeof man.author === 'object' ? man.author : {};
    const ap = authorProblem(author.name);
    if (ap) bad('addon.json, author: ' + ap);
    if (author.github !== undefined && !GITHUB_RE.test(String(author.github))) bad('addon.json: author.github is not a GitHub name.');
    if (!VERSION_RE.test(String(man.version || ''))) bad('addon.json: version has to look like 1.0.0.');
    const vf = byPath(files, 'VERSION');
    if (!vf || vf.text.trim() !== man.version) bad('VERSION and addon.json have different versions (use "version").');
    const log = byPath(files, 'CHANGELOG.md');
    if (!log || !notesOf(log.text, man.version)) hint('CHANGELOG.md says nothing about version ' + man.version + '.');
    if (!VERSION_RE.test(String(man.minCore || '')) || cmp(man.minCore, MIN_CORE) < 0) bad('addon.json: minCore has to be ' + MIN_CORE + ' or newer.');
    if (man.link !== undefined && man.link !== '' && !/^https:\/\/github\.com\/[A-Za-z0-9_.\/-]{1,200}(#[A-Za-z0-9_-]{1,60})?$/.test(String(man.link))) bad('addon.json: link has to be a page on github.com, best your discussion.');

    // languages and countries
    if (!Array.isArray(man.languages) || !man.languages.length) bad('addon.json: languages is missing, e.g. ["en", "de"].');
    const langs = uniq(strings(man.languages));
    if (langs.length && !langs.includes('en')) bad('addon.json: English ("en") has to be in languages.');
    langs.forEach(l => { if (!DATA.languages[l]) bad('addon.json: pinn. does not know the language "' + l + '".'); });
    if (man.regions !== undefined && !Array.isArray(man.regions)) bad('addon.json: regions has to be a list, e.g. ["DE", "AT"], or [] for every country.');
    strings(man.regions).forEach(r => { if (!DATA.regions.includes(r)) bad('addon.json: pinn. does not know the country "' + r + '" (two capital letters, e.g. "DE").'); });
    [['name', 60], ['text', 300]].forEach(([f, max]) => {
      const m = man[f] && typeof man[f] === 'object' ? man[f] : {};
      uniq(['en'].concat(langs)).forEach(l => { if (typeof m[l] !== 'string' || !m[l].trim()) bad('addon.json: ' + f + ' has no text for "' + l + '".'); else if (m[l].length > max) bad('addon.json: ' + f + ' for "' + l + '" is longer than ' + max + ' characters.'); });
      langs.forEach(l => { if (l !== 'en' && f === 'text' && m[l] && m[l] === m.en) hint('addon.json: text for "' + l + '" is still English.'); });
      Object.keys(m).forEach(l => { if (!langs.includes(l)) bad('addon.json: ' + f + ' has "' + l + '", but languages has not.'); });
    });

    // files: allowed places, names that start with the ID, author in the code
    const code = files.filter(f => /^pb_(hooks|public)\//.test(f.path));
    const own = (p) => { const n = p.split('/').pop(); return n.indexOf(id) === 0 || (p.indexOf('pb_hooks/') === 0 && n.indexOf('pinn-' + id) === 0); };
    if (!code.length) bad('The folders pb_public/ and pb_hooks/ are empty.');
    if (code.length > 200) bad('An add-on may have 200 files at most.');
    code.forEach(f => {
      if (!PATH_RE.test(f.path)) { bad(f.path + ' is not at an allowed place (pb_hooks/<name>.js or pb_public/js|css|i18n|img/<name>).'); return; }
      if (!own(f.path)) bad(f.path + ': the file name has to start with "' + id + '"' + (f.path.indexOf('pb_hooks/') === 0 ? ' or "pinn-' + id + '".' : '.'));
      if (f.path.indexOf('pb_public/') === 0 && BLOCKED_RE.test(f.path.split('/').pop().slice(id.length).replace(/\..*$/, ''))) hint(f.path + ': ad blockers may block this name.');
      if (f.text.length > 3 * 1024 * 1024) bad(f.path + ' is larger than 3 MB.');
      if (/\.(js|css)$/.test(f.path) && author.name && f.text.slice(0, 600).indexOf('by ' + author.name) < 0) bad(f.path + ': the comment at the top has to say "by ' + author.name + '".');
    });
    files.filter(f => !code.includes(f) && !DOCS.includes(f.path) && f.path !== 'DEVELOP.md').forEach(f => hint(f.path + ' does not belong to an add-on and is left out of the ZIP.'));
    ['README.md', 'COMPATIBILITY.md'].forEach(n => { const f = byPath(files, n); if (!f || !f.text.trim()) bad(n + ' is missing.'); });

    // manifest: page, scripts, data, permissions
    const c = man.client && typeof man.client === 'object' ? man.client : {};
    strings(c.js).concat(strings(c.css)).forEach(p => { if (!byPath(files, 'pb_public/' + p)) bad('addon.json: the file ' + p + ' in client is missing.'); });
    code.filter(f => /^pb_public\/(js|css)\//.test(f.path)).forEach(f => { if (!strings(c.js).concat(strings(c.css)).includes(f.path.slice(10))) hint(f.path + ' is not in client of addon.json, so pinn. does not load it.'); });
    if (c.view) {
      if (String(c.view.id || '').indexOf(id) !== 0) bad('addon.json: client.view.id has to start with "' + id + '".');
      if (String(c.view.section || '').indexOf(id) !== 0) bad('addon.json: client.view.section has to start with "' + id + '".');
    }
    const icon = cleanIcon((c.view && c.view.icon) || man.icon);
    if (!DATA.icons.includes(icon)) (c.view ? bad : hint)('addon.json: pinn. has no symbol for the icon ' + (icon || '(empty)') + '.');
    strings(c.links).forEach(l => { if (l.indexOf(id) !== 0) bad('addon.json: the link "' + l + '" has to start with "' + id + '".'); });
    const data = man.data && typeof man.data === 'object' ? man.data : {};
    strings(data.collections).forEach(n => { if (n !== id && n.indexOf(id + '_') !== 0) bad('addon.json: the collection "' + n + '" has to start with "' + id + '_".'); });
    strings(data.prefix).forEach(n => { if (n.indexOf(id + '_') !== 0) bad('addon.json: the prefix "' + n + '" has to start with "' + id + '_".'); });
    strings(data.localStorage).forEach(n => { if (n.indexOf('pinn.' + id + '.') !== 0) bad('addon.json: the storage "' + n + '" has to start with "pinn.' + id + '.".'); });
    if (strings(data.areas).length) bad('addon.json: data.areas is only for add-ons of pinn. Use an own collection.');
    const perms = strings(man.permissions);
    if (man.locationUse !== undefined && !['family', 'personal'].includes(man.locationUse)) bad('addon.json: locationUse has to be "family" or "personal".');
    if (perms.includes('location') && man.locationUse === undefined) hint('addon.json: locationUse is missing. "personal" = the location of a person is only shown to that person, "family" (default) = others see it as well.');
    perms.forEach(p => { if (!DATA.permissions.includes(p)) bad('addon.json: pinn. does not know the permission "' + p + '".'); });
    if (man.server && man.server.module && !byPath(files, 'pb_hooks/' + man.server.module)) bad('addon.json: the server module ' + man.server.module + ' is missing.');
    Object.keys(man.requires || {}).forEach(d => { if (!DATA.addonIds.includes(d)) bad('addon.json: requires can only name add-ons of pinn., not "' + d + '".'); });

    // texts: one file per language with the keys of English, keys start with the ID
    const names = strings(c.i18n), english = {};
    if (!names.length) bad('addon.json: client.i18n is missing, every visible text comes from a text file.');
    names.forEach(n => {
      const read = (l) => {
        const p = 'pb_public/i18n/' + n + '.' + l + '.js', f = byPath(files, p);
        if (!f) { bad(p + ' is missing.'); return null; }
        const t = readTexts(f.text);
        if (!t) { bad(p + ': the texts have to be written as JSON inside addKeys(\'' + l + '\', { … }).'); return null; }
        if (t.lang !== l) bad(p + ' says addKeys(\'' + t.lang + '\', …), it has to be \'' + l + '\'.');
        return t.keys;
      };
      const en = read('en');
      if (!en) return;
      Object.assign(english, en);
      Object.keys(en).forEach(k => {
        if (k.indexOf(id + '.') !== 0) bad('Text key "' + k + '" has to start with "' + id + '.".');
        const val = en[k];
        if (val && typeof val === 'object' ? !val.one || !val.other : typeof val !== 'string') bad('English text "' + k + '" has to be a text or { "one": …, "other": … }.');
      });
      langs.filter(l => l !== 'en' && DATA.languages[l]).forEach(l => {
        const t = read(l);
        if (!t) return;
        const missing = Object.keys(en).filter(k => t[k] === undefined), extra = Object.keys(t).filter(k => en[k] === undefined);
        if (missing.length) bad(n + '.' + l + '.js: missing ' + missing.slice(0, 5).join(', ') + (missing.length > 5 ? ' and ' + (missing.length - 5) + ' more' : '') + '.');
        if (extra.length) bad(n + '.' + l + '.js: not in English: ' + extra.slice(0, 5).join(', ') + '.');
        let same = 0;
        Object.keys(en).filter(k => t[k] !== undefined).forEach(k => {
          if (en[k] && typeof en[k] === 'object') {
            const f = forms(l).filter(x => !t[k] || typeof t[k][x] !== 'string');
            if (f.length) bad(n + '.' + l + '.js: "' + k + '" needs the plural forms ' + forms(l).join(', ') + '.');
          } else if (typeof t[k] !== 'string') bad(n + '.' + l + '.js: "' + k + '" has to be a text.');
          else {
            if (placeholders(en[k]) !== placeholders(t[k])) bad(n + '.' + l + '.js: "' + k + '" has other placeholders than English.');
            if (en[k].length > 12 && en[k] === t[k]) same++;
          }
        });
        if (same) hint(n + '.' + l + '.js: ' + same + ' text(s) are still English.');
      });
    });
    code.filter(f => /^pb_public\/i18n\//.test(f.path)).forEach(f => {
      const m = /^(.+)\.([a-z]{2})\.js$/.exec(f.path.split('/').pop());
      if (!m || !names.includes(m[1])) bad(f.path + ' is not in client.i18n of addon.json.');
      else if (!langs.includes(m[2])) bad(f.path + ': the language "' + m[2] + '" is not in languages of addon.json.');
    });

    // scripts of the app
    const used = new Set(), need = {};
    code.filter(f => /^pb_public\/js\/.*\.js$/.test(f.path)).forEach(f => {
      const src = withoutComments(f.text);
      let m;
      [/\btk\(\s*['"]([a-zA-Z0-9_.]+)['"]/g, /\bapi\.t\(\s*['"]([a-zA-Z0-9_.]+)['"]/g, /data-tk="([a-zA-Z0-9_.]+)"/g].forEach(re => { while ((m = re.exec(src))) used.add(m[1]); });
      const re = /\bapi\.(tasks|calendar|shopping)\./g;
      while ((m = re.exec(src))) need[m[1]] = f.path;
      if (/^(function|const|let|class|async function)\s/m.test(src)) hint(f.path + ': names outside of a function are visible for pinn. and every add-on. Put everything inside (function () { … })();');
      if (/(src\s*=\s*|import\s*\(?\s*|importScripts\s*\(\s*|\.src\s*=\s*)['"]https?:\/\//.test(src)) bad(f.path + ' loads code or pictures from another server. Put the files into the add-on.');
      if (/\bfetch\(\s*['"]https?:\/\//.test(src)) need.network = f.path;
    });
    used.forEach(k => {
      if (k.indexOf(id + '.') === 0) { if (english[k] === undefined) bad('The text "' + k + '" is used, but missing in the English file.'); }
      else if (!DATA.textPrefixes.includes(k.split('.')[0])) bad('The text "' + k + '" is neither yours nor one of pinn.');
    });
    const all = code.filter(f => !/^pb_public\/i18n\//.test(f.path)).map(f => f.text).join('\n');
    const unused = Object.keys(english).filter(k => all.indexOf(k) < 0);
    if (unused.length) hint('Texts nobody uses: ' + unused.slice(0, 5).join(', ') + (unused.length > 5 ? ' …' : ''));

    // server
    code.filter(f => /^pb_hooks\//.test(f.path)).forEach(f => {
      const src = withoutComments(f.text);
      let m;
      const re = /routerAdd\(\s*["'`][A-Z]+["'`]\s*,\s*["'`]([^"'`]+)["'`]/g;
      while ((m = re.exec(src))) { if (m[1].indexOf('/api/pinn/' + id + '/') !== 0) bad(f.path + ': the route ' + m[1] + ' has to start with /api/pinn/' + id + '/.'); }
      if (/\.pb\.js$/.test(f.path) && /routerAdd|cronAdd/.test(src) && !/isOn\(/.test(src)) bad(f.path + ' never asks isOn(). Routes and schedules have to stay quiet while the add-on is switched off.');
      if (/\.pb\.js$/.test(f.path) && /^(function|const|let|var|class)\s/m.test(src)) hint(f.path + ': names at the top level cannot be used inside a handler. Shared code belongs into pinn-' + id + '.js.');
      if (/\bapi\.notify(Family)?\(/.test(src)) need.push = f.path;
      if (/\bapi\.smarthome\(/.test(src)) need.smarthome = f.path;
      if (/\bapi\.location\(/.test(src) || /\b(positionSaved|locationRevoked)\b/.test(src)) need.location = f.path;
      if (/\$http\.send\(/.test(src)) need.network = f.path;
    });
    Object.keys(need).forEach(p => { if (!perms.includes(p)) bad(need[p] + ' needs "' + p + '" in permissions of addon.json.'); });
    return done(man);
  }

  /* ---------- version, discussion ---------- */
  // Lines of CHANGELOG.md below "## <version>"
  function notesOf(text, version) {
    const lines = String(text || '').split(/\r?\n/), from = lines.findIndex(l => /^##\s/.test(l) && l.replace(/^##\s+v?/, '').split(/\s/)[0] === version);
    if (from < 0) return '';
    const rest = lines.slice(from + 1), to = rest.findIndex(l => /^##?\s/.test(l));
    const out = (to < 0 ? rest : rest.slice(0, to)).join('\n').trim();
    return /[^\s*-]/.test(out) ? out : '';   // only the empty bullet point of "version": nothing written yet
  }
  function setVersion(files, version) {
    if (!VERSION_RE.test(String(version || ''))) throw new Error('The version has to look like 1.0.1.');
    const man = JSON.parse(byPath(files, 'addon.json').text);
    if (cmp(version, man.version) <= 0) throw new Error('The new version has to be higher than ' + man.version + '.');
    man.version = version;
    const out = files.filter(f => !['addon.json', 'VERSION', 'CHANGELOG.md'].includes(f.path));
    const log = byPath(files, 'CHANGELOG.md'), old = log ? log.text.replace(/^# [^\n]*\n+/, '') : '';
    out.push({ path: 'addon.json', text: JSON.stringify(man, null, 2) + '\n' }, { path: 'VERSION', text: version + '\n' },
      { path: 'CHANGELOG.md', text: '# Changelog\n\n' + (old.split(/\r?\n/).includes('## ' + version) ? '' : '## ' + version + '\n\n- \n\n') + old });
    return out;
  }
  function post(files) {
    const man = JSON.parse(byPath(files, 'addon.json').text), log = byPath(files, 'CHANGELOG.md');
    const zipName = man.id + '-' + man.version + '.zip';
    const langs = (man.languages || []).map(l => DATA.languages[l].en).join(', ');
    const body = [man.text.en, '',
      '| | |', '|---|---|', '| ID | `' + man.id + '` |', '| Version | ' + man.version + ' |', '| Needs | pinn. ' + man.minCore + ' or newer |', '| Languages | ' + langs + ' |',
      '| Made for | ' + ((man.regions || []).join(', ') || 'every country') + ' |', '| Permissions | ' + ((man.permissions || []).join(', ') || 'none') + ' |', '',
      '**What is new in ' + man.version + '**', '', (log && notesOf(log.text, man.version)) || '-', '',
      '**Install:** download `' + zipName + '`, then in pinn. Settings → Add-ons → "Upload an add-on as a ZIP" (admins).'];
    if (man.text.de) body.push('', '---', '', '**Deutsch:** ' + man.text.de, '', '**Einrichten:** `' + zipName + '` herunterladen, dann in pinn. Einstellungen → Add-ons → „Add-on als ZIP hochladen“ (Admins).');
    return { title: label(man), body: body.join('\n') + '\n' };
  }

  /* ---------- ZIP (stored, no compression – works everywhere) ---------- */
  const CRC = (function () { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files, folder) {
    const enc = new TextEncoder(), parts = [], central = [];
    let at = 0;
    const push = (list, size, write) => { const b = new Uint8Array(size), d = new DataView(b.buffer); write(d); list.push(b); return size; };
    const packed = files.filter(f => /^pb_(hooks|public)\//.test(f.path) || DOCS.includes(f.path) || folder === undefined);
    packed.forEach(f => {
      const name = enc.encode((folder ? folder + '/' : '') + f.path), data = enc.encode(f.text), crc = crc32(data), start = at;
      const head = (d, o) => { d.setUint16(o, 20, true); d.setUint16(o + 2, 0x0800, true); d.setUint16(o + 6, 0, true); d.setUint16(o + 8, 0x5C21, true); d.setUint32(o + 10, crc, true); d.setUint32(o + 14, data.length, true); d.setUint32(o + 18, data.length, true); d.setUint16(o + 22, name.length, true); };
      at += push(parts, 30, d => { d.setUint32(0, 0x04034b50, true); head(d, 4); });
      parts.push(name, data);
      at += name.length + data.length;
      push(central, 46, d => { d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); head(d, 6); d.setUint32(42, start, true); });
      central.push(name);
    });
    const size = central.reduce((n, b) => n + b.length, 0);
    push(central, 22, d => { d.setUint32(0, 0x06054b50, true); d.setUint16(8, packed.length, true); d.setUint16(10, packed.length, true); d.setUint32(12, size, true); d.setUint32(16, at, true); });
    const out = new Uint8Array(at + size + 22);
    let p = 0;
    parts.concat(central).forEach(b => { out.set(b, p); p += b.length; });
    return out;
  }
  async function unzip(buf) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), dec = new TextDecoder();
    let end = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error('This is not a ZIP file.');
    const out = [];
    let p = dv.getUint32(end + 16, true);
    for (let n = dv.getUint16(end + 10, true); n > 0; n--) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('The ZIP file is damaged.');
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), at = dv.getUint32(p + 42, true);
      const name = dec.decode(buf.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
      if (name.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(name)) continue;
      const start = at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true);
      let data = buf.subarray(start, start + size);
      if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else if (method !== 0) throw new Error('The ZIP file uses an unknown compression.');
      out.push({ path: name, text: dec.decode(data) });
    }
    const man = out.filter(f => /(^|\/)addon\.json$/.test(f.path)).sort((a, b) => a.path.length - b.path.length)[0];
    const base = man ? man.path.slice(0, -'addon.json'.length) : '';
    return out.filter(f => f.path.indexOf(base) === 0).map(f => ({ path: f.path.slice(base.length), text: f.text }));
  }

  const KIT = Object.freeze({ DATA: DATA, MIN_CORE: MIN_CORE, create: create, check: check, setVersion: setVersion, post: post, zip: zip, unzip: unzip, label: label, idProblem: idProblem, authorProblem: authorProblem });
  if (typeof module === 'object' && module.exports) module.exports = KIT; else root.PinnAddonKit = KIT;

  /* ---------- command line ---------- */
  if (typeof require !== 'function' || typeof module !== 'object' || require.main !== module) return;
  const fs = require('fs'), path = require('path');
  const fail = (text) => { console.error('✗ ' + String(text).split('\n').join('\n✗ ')); process.exit(1); };
  function readFolder(dir) {
    if (!dir || !fs.existsSync(dir)) fail('Folder not found: ' + (dir || '(none given)'));
    const out = [];
    (function walk(d) {
      fs.readdirSync(d).sort().forEach(n => {
        if (n[0] === '.' || n === 'node_modules') return;
        const full = path.join(d, n), rel = path.relative(dir, full).split(path.sep).join('/');
        if (fs.statSync(full).isDirectory()) walk(full);
        else out.push({ path: rel, text: fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n') });
      });
    })(dir);
    return out;
  }
  function writeFolder(dir, files) {
    files.forEach(f => { const p = path.join(dir, f.path); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, f.text); });
  }
  function syntax(files) {
    const vm = require('vm'), out = [];
    files.filter(f => /^pb_.*\.js$/.test(f.path)).forEach(f => { try { new vm.Script('(function(){' + f.text + '\n})', { filename: f.path }); } catch (e) { out.push(f.path + ': ' + e.message); } });
    return out;
  }
  function report(files) {
    const r = check(files);
    syntax(files).forEach(t => r.errors.push(t));
    r.warnings.forEach(t => console.log('  ! ' + t));
    r.errors.forEach(t => console.log('  ✗ ' + t));
    r.ok = !r.errors.length;
    console.log(r.ok ? '✓ ' + r.label + ' is fine.' : '✗ ' + r.errors.length + ' problem(s) in ' + (r.label || 'this add-on') + '.');
    return r;
  }
  function flags(args) {
    const o = {};
    for (let i = 0; i < args.length; i++) {
      const m = /^--([a-z]+)(?:\.([a-z]{2}))?$/.exec(args[i]);
      if (!m) fail('Unknown option: ' + args[i]);
      const next = args[i + 1] !== undefined && args[i + 1].indexOf('--') !== 0 ? args[++i] : true;
      if (m[1] === 'name' || m[1] === 'text') { o[m[1]] = o[m[1]] || {}; o[m[1]][m[2] || 'en'] = next; }
      else if (m[1] === 'languages' || m[1] === 'regions') o[m[1]] = String(next === true ? '' : next).split(/[\s,]+/).filter(Boolean);
      else if (m[1] === 'no' && next !== true) o[next] = false;
      else o[m[1]] = next;
    }
    return o;
  }
  async function ask() {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
    const q = (text) => new Promise(r => rl.question(text + ' ', a => r(a.trim())));
    const until = async (text, problem, def) => { for (;;) { const a = (await q(text)) || def || ''; const p = problem(a); if (!p) return a; console.log('  ' + p); } };
    const yes = async (text, def) => { const a = (await q(text + (def ? ' [Y/n]' : ' [y/N]'))).toLowerCase(); return a ? a[0] === 'y' || a[0] === 'j' : def; };
    const list = (a) => a.split(/[\s,]+/).filter(Boolean);
    const o = { name: {}, text: {} };
    console.log('\nNew add-on for pinn. – English first, the other languages follow.\n');
    o.id = await until('ID (lower case, e.g. garden):', idProblem);
    o.name.en = await until('Name in English (e.g. Garden):', a => (a ? '' : 'Please enter a name.'));
    o.text.en = await until('What does it do? One sentence in English:', a => (a ? '' : 'Please describe it.'));
    o.author = await until('Your name, shown as "' + o.name.en + ' by …":', authorProblem);
    o.github = await until('Your GitHub name (empty = none):', a => (!a || GITHUB_RE.test(a) ? '' : 'This is not a GitHub name.'));
    console.log('Languages: ' + Object.keys(DATA.languages).join(' '));
    o.languages = list(await until('Languages next to English (e.g. de fr, empty = only English):', a => list(a).filter(l => !DATA.languages[l]).map(l => 'Unknown language: ' + l).join(' ')));
    for (const l of o.languages.filter(x => x !== 'en')) {
      o.name[l] = await q('Name in ' + DATA.languages[l].en + ' (empty = later):');
      o.text[l] = await q('Description in ' + DATA.languages[l].en + ' (empty = later):');
    }
    o.regions = list((await until('Only for certain countries? (e.g. DE AT CH, empty = everywhere):', a => list(a.toUpperCase()).filter(r => !DATA.regions.includes(r)).map(r => 'Unknown country: ' + r).join(' '))).toUpperCase());
    o.icon = await until('Icon, one emoji (empty = 🧩):', a => (DATA.icons.includes(cleanIcon(a)) ? '' : 'pinn. has no symbol for it. Some that work: ' + DATA.icons.slice(0, 40).join(' ')), '🧩');
    o.page = await yes('Own page in the menu?', true);
    if (o.page) { o.guests = await yes('May guests open it?', false); o.kids = await yes('May child profiles open it?', false); }
    o.tile = await yes('Tile on the overview?', !o.page);
    o.server = await yes('Save data on the server?', true);
    o.push = o.server && await yes('Send notifications?', false);
    rl.close();
    return o;
  }
  async function main() {
    const [cmd, a, b] = process.argv.slice(2);
    if (cmd === 'new') {
      const args = process.argv.slice(3);
      let files;
      const o = args.length ? flags(args) : await ask();
      try { files = create(o); } catch (e) { fail(e.message); }
      if (fs.existsSync(o.id)) fail('The folder ' + o.id + ' exists already.');
      writeFolder(o.id, files);
      console.log('\n✓ ' + o.id + '/ created (' + files.length + ' files). Next: read ' + o.id + '/DEVELOP.md');
    } else if (cmd === 'check') {
      const files = /\.zip$/i.test(a || '') ? await unzip(new Uint8Array(fs.readFileSync(a))) : readFolder(a);
      if (!report(files).ok) process.exit(1);
    } else if (cmd === 'version') {
      const files = readFolder(a);
      let out;
      try { out = setVersion(files, b); } catch (e) { fail(e.message); }
      writeFolder(a, out.filter(f => ['addon.json', 'VERSION', 'CHANGELOG.md'].includes(f.path)));
      console.log('✓ Version ' + b + '. Now write what changed into ' + path.join(a, 'CHANGELOG.md') + '.');
    } else if (cmd === 'pack') {
      const files = readFolder(a), r = report(files);
      if (!r.ok) process.exit(1);
      const p = post(files), textName = r.zipName.replace(/\.zip$/, '.md');
      fs.writeFileSync(r.zipName, zip(files, r.id));
      fs.writeFileSync(textName, p.title + '\n\n' + p.body);
      console.log('✓ ' + r.zipName + ' and ' + textName + ' written.\n  Discussion (category "Add-ons"): ' + REPO + '/discussions');
      console.log('  Title: ' + p.title);
    } else {
      console.log(['pinn. – tool for community add-ons', '', '  node pinn-addon.js new                        with questions', '  node pinn-addon.js check <folder | zip>', '  node pinn-addon.js version <folder> <x.y.z>',
        '  node pinn-addon.js pack <folder>', '', 'Without questions:', '  node pinn-addon.js new --id garden --name "Garden" --name.de "Garten" --text "Beds and harvest." --text.de "Beete und Ernte."',
        '    --author Blacky25 --github Blacky25 --languages de,fr --regions DE,AT --icon 🌱 --server --tile [--push] [--guests] [--kids] [--no page]', '',
        'Languages: ' + Object.keys(DATA.languages).join(' '), 'Countries: ' + DATA.regions.join(' ')].join('\n'));
      if (cmd && cmd !== 'help' && cmd !== '--help') process.exit(1);
    }
  }
  main().catch(e => fail(e.message));
})(typeof window !== 'undefined' ? window : globalThis);
