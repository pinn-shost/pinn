#!/usr/bin/env node
/* pinn. – checks and tests for the server hooks in pb_hooks/ (.github/scripts/check-hooks.js, since 1.102.0)

   Usage:  node .github/scripts/check-hooks.js [--list] [--routes-json <file>]

   PocketBase loads every pb_hooks/*.pb.js at start. Mistakes there only show up on the NAS, so this script runs
   the hooks in a sandbox that stands in for PocketBase (routerAdd, cronAdd, onBootstrap, $app, $apis …) –
   without a database and without network:
   1. Every *.pb.js runs without an error and registers its routes, cron jobs and event hooks with functions.
      A route (method + path) or cron job name registered twice fails; paths must start with "/", methods must be
      known, cron expressions must have 5 valid fields. --list prints all routes, --routes-json writes them to a
      file (for smoke-pocketbase.js).
   2. *.pb.js files declare nothing at the top level: PocketBase runs every handler in its own isolated context,
      so a handler can never see a function or variable declared outside of it – shared code belongs in a
      module (pinn-*.js) that the handler loads with require().
   3. Every shared module (pb_hooks/*.js that is not a *.pb.js) loads, and every property used directly on a
      require() of it – require(`${__hooks}/x.js`).name, a variable holding it (x.name) or { name } = require(…) –
      is exported by that module.
   4. Unit tests: version compare of the update check and reading APP_VERSION from the built
      pb_public/index.html (pinn-system.js) – the update button depends on both.
      Push texts (pinn-pushtext.js, since 1.117.0): the German messages of the modules are recognised and come out
      in the recipient's language from pb_public/i18n (text keys "push.…"), plural forms and flat share variants
      included; a key named by a pattern exists in every language file.
   5. Database schema (pinn-schema.js, since 1.110.0): every module that creates collections or fields is part of
      the start-up checks, the migration list is ascending, unique and named, and the runner is tested against a
      simulated database (fresh install, second start, failing step, newer database, failing check). */

'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { ROOT, rel, read, exists, filesIn, lineOf, scan, reporter } = require('./common');

const r = reporter('Hooks');
const HOOKS = path.join(ROOT, 'pb_hooks');
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

// ---------- sandbox ----------
// A value that accepts everything: any property, any call, "new" – stands in for $app, $apis, Record …
function anything() {
  const fn = function () {};
  return new Proxy(fn, {
    get(t, key) {
      if (key === Symbol.toPrimitive) return () => '';
      if (key === Symbol.iterator) return function* () {};
      if (key === 'then') return undefined; // not a Promise
      return anything();
    },
    apply() { return anything(); },
    construct() { return anything(); },
  });
}
// A value that throws on any use (for "loading must not touch the server")
function forbidden(name) {
  return new Proxy(function () {}, {
    get(t, key) { if (key === Symbol.toPrimitive) return () => name; throw new Error(name + '.' + String(key) + ' used while loading'); },
    apply() { throw new Error(name + '() used while loading'); },
  });
}
// Line in a hook file from the current stack (for messages)
function callerLine(file) {
  const m = String(new Error().stack).split('\n').find(l => l.includes(file));
  const n = m && m.match(/:(\d+):\d+\)?$/);
  return n ? file + ':' + n[1] : file;
}

// Escapes every character with a special meaning in a regular expression (backslash included)
function reEscape(text) { return String(text).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'); }

const PB_NAMES = ['$app', '$apis', '$os', '$http', '$security', '$dbx', '$filesystem', '$mails', '$template', '$tokens',
  'DynamicModel', 'Record', 'Collection', 'ApiError', 'BadRequestError', 'NotFoundError', 'ForbiddenError',
  'UnauthorizedError', 'TooManyRequestsError', 'InternalServerError', 'MailerMessage', 'Cookie', 'SubscriptionMessage',
  'sleep', 'readerToString', 'arrayOf', 'migrate'];

const moduleCache = new Map();
// Run a pb_hooks module like PocketBase's require() does (shared code, not a *.pb.js)
function loadModule(name, globals) {
  const key = name + (globals ? '#custom' : '');
  if (!globals && moduleCache.has(key)) return moduleCache.get(key);
  const file = path.join(HOOKS, name);
  if (!exists(file)) throw new Error('require(' + name + '): no such file in pb_hooks/');
  const sandbox = baseSandbox();
  Object.assign(sandbox, globals || {});
  sandbox.module = { exports: {} };
  sandbox.exports = sandbox.module.exports;
  if (!globals) moduleCache.set(key, sandbox.module.exports);
  vm.runInNewContext(read(file), sandbox, { filename: rel(file) });
  if (!globals) moduleCache.set(key, sandbox.module.exports);
  return sandbox.module.exports;
}
function baseSandbox() {
  const s = { __hooks: HOOKS, console, toString: v => String(v) };
  PB_NAMES.forEach(n => { s[n] = anything(); });
  s.require = id => loadModule(String(id).replace(HOOKS + '/', '').replace(/^\.\//, ''));
  return s;
}

// ---------- 1 + 2: run every *.pb.js ----------
const routes = new Map();   // "GET /api/x" → where
const routeInfo = [];       // for --routes-json (used by smoke-pocketbase.js)
const crons = new Map();    // id → where
const events = {};          // onBootstrap … → count
const CRON_RANGES = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
function validCron(expr) {
  if (/^@(yearly|annually|monthly|weekly|daily|midnight|hourly)$/.test(expr)) return true;
  const fields = expr.trim().split(/\s+/);
  if (fields.length !== 5) return false;
  return fields.every((f, i) => f.split(',').every(part => {
    const m = part.match(/^(\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/);
    if (!m) return false;
    const [lo, hi] = CRON_RANGES[i];
    const nums = [m[2], m[3]].filter(x => x !== undefined).map(Number);
    if (m[4] !== undefined && Number(m[4]) < 1) return false;
    return nums.every(x => x >= lo && x <= hi) && (nums.length < 2 || nums[0] <= nums[1]);
  }));
}

const pbFiles = filesIn('pb_hooks', n => n.endsWith('.pb.js'));
pbFiles.forEach(file => {
  const name = rel(file);
  const code = read(file);
  const s = scan(code);

  // 2) nothing declared at the top level
  code.split('\n').forEach((text, i) => {
    if (s.topLines.has(i) && /^\s*(?:async\s+)?(?:function\b|let\b|const\b|var\b|class\b)/.test(text)) {
      r.fail(name + ':' + (i + 1), 'top-level declaration in a hook file – PocketBase handlers cannot see it; move it into a pinn-*.js module and require() it inside the handler');
    }
  });

  // 1) run it
  const sandbox = baseSandbox();
  sandbox.module = { exports: {} };
  sandbox.exports = sandbox.module.exports;
  sandbox.routerAdd = (method, route, handler, ...middlewares) => {
    const at = callerLine(name);
    const m = String(method).toUpperCase();
    if (!METHODS.includes(m)) r.fail(at, 'unknown HTTP method "' + method + '"');
    if (typeof route !== 'string' || !route.startsWith('/')) r.fail(at, 'route "' + route + '" must start with "/"');
    if (typeof handler !== 'function') r.fail(at, 'route ' + m + ' ' + route + ' has no handler function');
    const key = m + ' ' + route;
    if (routes.has(key)) r.fail(at, 'route ' + key + ' is already registered at ' + routes.get(key));
    else { routes.set(key, at); routeInfo.push({ method: m, path: route, middleware: middlewares.length > 0, at }); }
  };
  sandbox.routerUse = sandbox.routerPre = (handler) => {
    if (typeof handler !== 'function' && typeof handler !== 'object') r.fail(callerLine(name), 'routerUse without a handler');
    events.routerUse = (events.routerUse || 0) + 1;
  };
  sandbox.cronAdd = (id, expr, handler) => {
    const at = callerLine(name);
    if (!validCron(String(expr))) r.fail(at, 'cron job "' + id + '": invalid schedule "' + expr + '"');
    if (typeof handler !== 'function') r.fail(at, 'cron job "' + id + '" has no handler function');
    if (crons.has(id)) r.fail(at, 'cron job "' + id + '" is already registered at ' + crons.get(id));
    else crons.set(id, at);
  };
  sandbox.cronRemove = () => {};
  // Event hooks (onBootstrap, onRecordCreateRequest …): every on… name the file uses
  new Set(s.masked.match(/\bon[A-Z][A-Za-z]*(?=\s*\()/g) || []).forEach(hook => {
    sandbox[hook] = (handler) => {
      if (typeof handler !== 'function') r.fail(callerLine(name), hook + ' without a handler function');
      events[hook] = (events[hook] || 0) + 1;
    };
  });
  try {
    vm.runInNewContext(code, sandbox, { filename: name });
  } catch (e) {
    r.fail(name, 'fails while PocketBase loads it: ' + e.message);
  }
});
const eventCount = Object.values(events).reduce((a, b) => a + b, 0);
r.info(pbFiles.length + ' hook files: ' + routes.size + ' routes, ' + crons.size + ' cron jobs, ' + eventCount + ' event hooks');
if (process.argv.includes('--list')) {
  [...routes.keys()].sort((a, b) => a.split(' ')[1].localeCompare(b.split(' ')[1]) || a.localeCompare(b))
    .forEach(k => r.info('  ' + k.padEnd(52) + ' ' + routes.get(k)));
}

// English routes since 2.0.0 (pb_hooks/pinn-routes.js): every former address is registered with the same methods as its
// new address, and no route of the table is missing
(() => {
  let R = null;
  try { R = loadModule('pinn-routes.js'); } catch (e) { r.fail('pb_hooks/pinn-routes.js', 'fails while loading: ' + e.message); return; }
  const methodsOf = (p) => routeInfo.filter(x => x.path === p).map(x => x.method).sort().join(',');
  let n = 0;
  Object.keys(R.ROUTES || {}).forEach(newName => {
    const old = R.ROUTES[newName];
    const a = methodsOf(newName), b = methodsOf(old);
    if (!a) r.fail('pb_hooks/pinn-routes.js', 'route ' + newName + ' is in ROUTES but not registered');
    else if (a !== b) r.fail('pb_hooks/pinn-routes.js', 'former address ' + old + ' (' + (b || 'missing') + ') does not match ' + newName + ' (' + a + ')');
    else n++;
    if (!R.isFormerPath(old.replace(/\{[^}]+\}/g, '1')) || R.isFormerPath(newName.replace(/\{[^}]+\}/g, '1'))) r.fail('pb_hooks/pinn-routes.js', 'isFormerPath is wrong for ' + old + ' / ' + newName);
  });
  // a German-looking route of the core that has no new address (routes of add-ons follow with their own versions)
  const addonHookFiles = new Set();
  try {
    fs.readdirSync(path.join(ROOT, 'addons')).forEach(id => {
      const d = path.join(ROOT, 'addons', id, 'pb_hooks');
      if (fs.existsSync(d)) fs.readdirSync(d).forEach(f => addonHookFiles.add(f));
    });
  } catch (e) { /* no add-ons folder */ }
  routeInfo.forEach(x => {
    if (addonHookFiles.has(path.basename(String(x.at).split(':')[0]))) return;
    if (/^\/api\/pinn\//.test(x.path) && !R.isFormerPath(x.path.replace(/\{[^}]+\}/g, '1')) && !Object.prototype.hasOwnProperty.call(R.ROUTES, x.path) &&
        /(ae|oe|ue|liste|loeschen|speichern|einstellungen|kalender|aufgaben|bereich|muell|zuhause|sitzung|kasse|erweiterung|einrichtung)/.test(x.path)) {
      r.fail(x.at, 'route ' + x.path + ' looks German but has no English address in pinn-routes.js');
    }
  });
  r.info(n + ' routes with an English and a former address');
})();

const jsonAt = process.argv.indexOf('--routes-json');
if (jsonAt > 0 && process.argv[jsonAt + 1]) fs.writeFileSync(process.argv[jsonAt + 1], JSON.stringify(routeInfo, null, 1));

// ---------- 3: shared modules load and export what is used ----------
const modFiles = filesIn('pb_hooks', n => n.endsWith('.js') && !n.endsWith('.pb.js'));
const exportsOf = new Map();
modFiles.forEach(file => {
  const name = path.basename(file);
  try { exportsOf.set(name, loadModule(name)); }
  catch (e) { r.fail(rel(file), 'fails while loading: ' + e.message); }
});
const REQ = String.raw`require\(\s*(?:\x60\$\{__hooks\}\/([\w.-]+)\x60|__hooks\s*\+\s*["']\/([\w.-]+)["'])\s*\)`;
let usages = 0;
// End of the block that contains position i (bare code: strings and comments already blanked)
function blockEnd(bare, i) {
  let depth = 0;
  for (let j = i; j < bare.length; j++) {
    if (bare[j] === '{') depth++;
    else if (bare[j] === '}' && --depth < 0) return j;
  }
  return bare.length;
}
filesIn('pb_hooks', n => n.endsWith('.js')).forEach(file => {
  const sc = scan(read(file));
  const code = sc.masked, bare = sc.bare;
  const check = (mods, prop, index) => {
    usages++;
    const known = mods.filter(m => exportsOf.has(m));
    if (!known.length) return; // module missing or not loadable – reported elsewhere
    if (!known.some(m => Object.prototype.hasOwnProperty.call(Object(exportsOf.get(m)), prop))) {
      r.fail(rel(file) + ':' + lineOf(code, index), '"' + prop + '" is not exported by ' + known.join(' / '));
    }
  };
  let m;
  // require(…).name
  const direct = new RegExp(REQ + String.raw`\s*\.\s*([A-Za-z_$][\w$]*)`, 'g');
  while ((m = direct.exec(code))) check([m[1] || m[2]], m[3], m.index);
  // const { a, b: c } = require(…)
  const destr = new RegExp(String.raw`(?:const|let|var)\s+\{([^}]*)\}\s*=\s*` + REQ, 'g');
  while ((m = destr.exec(code))) {
    const mod = m[2] || m[3];
    m[1].split(',').map(x => x.split(':')[0].trim()).filter(Boolean).forEach(prop => check([mod], prop, m.index));
  }
  // x = require(…) (with or without const/let/var)  →  x.name, from there to the end of the block of x
  const bind = new RegExp(String.raw`(?<![\w$.])(?:(const|let|var)\s+)?([A-Za-z_$][\w$]*)\s*=\s*` + REQ + String.raw`(?!\s*\.)`, 'g');
  while ((m = bind.exec(code))) {
    const alias = m[2], mod = m[3] || m[4];
    let scopeFrom = m.index;
    if (!m[1]) { // plain assignment: the variable was declared earlier (let x = null; … x = require(…))
      const decl = bare.slice(0, m.index).search(new RegExp(String.raw`(?:let|var)\s+` + reEscape(alias) + String.raw`\b(?![\s\S]*(?:let|var)\s+` + reEscape(alias) + String.raw`\b)`));
      if (decl >= 0) scopeFrom = decl;
    }
    const end = blockEnd(bare, scopeFrom);
    const use = new RegExp(String.raw`(?<![\w$.])` + reEscape(alias) + String.raw`\s*\.\s*([A-Za-z_$][\w$]*)`, 'g');
    use.lastIndex = m.index + m[0].length;
    let u;
    while ((u = use.exec(bare)) && u.index < end) check([mod], u[1], u.index);
  }
});
r.info(modFiles.length + ' shared modules, ' + usages + ' uses of their exports checked');

// ---------- 4: unit tests ----------
let tests = 0;
function test(label, fn) {
  tests++;
  try { const msg = fn(); if (msg) r.fail('test "' + label + '"', msg); }
  catch (e) { r.fail('test "' + label + '"', e.message); }
}
const eq = (got, want) => (JSON.stringify(got) === JSON.stringify(want) ? '' : 'expected ' + JSON.stringify(want) + ', got ' + JSON.stringify(got));

// Two-factor sign-in (since 2.10.0): the codes of RFC 6238 (SHA-1, last 6 digits); HMAC compared with the crypto module of Node
(function twoFactor() {
  const T = loadModule('pinn-twofactor.js', { $app: forbidden('$app'), $os: forbidden('$os'), $security: forbidden('$security') });
  const key = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  test('totp() – values of RFC 6238', () => eq([59, 1111111109, 1111111111, 1234567890, 2000000000, 20000000000].map(t => T.totp(key, Math.floor(t / 30))),
    ['287082', '081804', '050471', '005924', '279037', '353130']));
  test('sha1() – all lengths around a block', () => {
    for (let n = 0; n < 200; n++) { const b = Array.from({ length: n }, (x, i) => (i * 7 + n) & 255); if (Buffer.from(T.sha1(b)).toString('hex') !== require('crypto').createHash('sha1').update(Buffer.from(b)).digest('hex')) return 'length ' + n; }
    return '';
  });
  test('matchStep() – one step before and after, never the same code twice', () => {
    const now = 1111111109000, step = Math.floor(now / 30000), code = T.totp(key, step);
    return eq([T.matchStep(key, code, now, 0), T.matchStep(key, code, now, step), T.matchStep(key, code, now + 30000, 0), T.matchStep(key, code, now + 90000, 0), T.matchStep(key, '12345', now, 0)], [step, 0, step, 0, 0]);
  });
})();

// The service worker is a text inside sw.pb.js: check the text the browser gets, not only the file (a broken worker means no
// push and no offline start on every new device)
test('sw.pb.js – the service worker is valid JavaScript', () => {
  const src = read(path.join(HOOKS, 'sw.pb.js')), a = src.indexOf('const code = `') + 13, b = src.indexOf('\n`;', a);
  if (a < 13 || b < 0) return 'text of the worker not found';
  let code = '';
  try { code = vm.runInNewContext(src.slice(a, b + 2)); new vm.Script(code); } catch (e) { return e.message; }
  return src.slice(a, b).includes('\\') ? 'a backslash in the text of the worker gets lost' : '';
});

// Content security policy (since 2.10.0): every event attribute in the code has to be listed, otherwise the browser does not run it
(function pageHeaders() {
  const H = loadModule('pinn-headers.js', { $app: forbidden('$app'), $os: forbidden('$os'), $security: forbidden('$security') });
  const crypto = require('crypto');
  test('hexToBase64()', () => { const h = crypto.createHash('sha256').update('pinn').digest(); return eq(H.hexToBase64(h.toString('hex')), h.toString('base64')); });
  test('pinn-headers.js HANDLERS knows every event attribute of the app and the add-ons', () => {
    const files = [];
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(x => { const p = path.join(d, x.name); if (x.isDirectory()) walk(p); else if (/\.(js|html)$/.test(x.name) && !/vendor/.test(p)) files.push(p); });
    [path.join(ROOT, 'pb_public'), path.join(ROOT, 'src')].forEach(walk);
    fs.readdirSync(path.join(ROOT, 'addons')).forEach(id => { const p = path.join(ROOT, 'addons', id, 'pb_public'); if (exists(p)) walk(p); });
    const bad = [];
    files.forEach(p => { const found = read(p).match(/\son(click|dblclick|error|load|change|input|submit|keydown|keyup|focus|blur|mouse[a-z]+|touch[a-z]+|pointer[a-z]+|toggle)=\\?"[^"]*/g) || [];
      H.unknownHandlers(found.map(x => x.trim().replace(/\\'/g, "'"))).forEach(h => bad.push(path.basename(p) + ': ' + h)); });
    return bad.length ? bad.join(' | ') : '';
  });
})();

// Google service account (since 2.7.0): reading the key file and the signature, compared with the crypto module of Node
(function googleService() {
  const crypto = require('crypto');
  const sha256 = t => crypto.createHash('sha256').update(t).digest('hex');
  let lib = null;
  test('pinn-google-service.js loads without touching the server', () => { lib = loadModule('pinn-google-service.js', { $app: forbidden('$app'), $os: forbidden('$os'), $http: forbidden('$http'), $security: { sha256 } }); });
  if (!lib) return;
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = type => privateKey.export({ type, format: 'pem' });
  const email = 'pinn@garden-1.iam.gserviceaccount.com';
  test('jwt() – Google can verify the signature (PKCS#8 and PKCS#1, several texts)', () => eq(['pkcs8', 'pkcs1'].flatMap(t => [0, 1, 2, 3].map(i => {
    const p = lib.jwt({ email: 'a'.repeat(i) + email, key: pem(t) }, 1.8e12 + i * 1000).split('.');
    const body = JSON.parse(Buffer.from(p[1], 'base64url'));
    return p.length === 3 && body.exp - body.iat === 3600 && body.iss === 'a'.repeat(i) + email
      && crypto.verify('sha256', Buffer.from(p[0] + '.' + p[1]), publicKey, Buffer.from(p[2], 'base64url'));
  })), Array(8).fill(true)));
  test('parseFile() – only the key file of a service account', () => {
    const good = { type: 'service_account', client_email: email, private_key: pem('pkcs8'), token_uri: 'https://evil.example' };
    const ok = t => { try { return Object.keys(lib.parseFile(t)).join(); } catch (e) { return 'no'; } };
    return eq([good, { ...good, type: 'authorized_user' }, { ...good, client_email: 'me@gmail.com' }, { ...good, private_key: 'x' }].map(o => ok(JSON.stringify(o))).concat(ok(''), ok('{')), ['email,key', 'no', 'no', 'no', 'no', 'no']);
  });
  test('cleanCalendarId() – address, calendar ID or a link of Google Calendar', () => eq([' me@gmail.com ', 'abc123@group.calendar.google.com', 'https://calendar.google.com/calendar/embed?src=me%40gmail.com&ctz=UTC',
    'https://calendar.google.com/calendar/u/0?cid=' + Buffer.from('me@gmail.com').toString('base64url'), 'https://calendar.google.com/calendar/ical/me%40gmail.com/public/basic.ics', 'hello', '../x@y'].map(lib.cleanCalendarId),
  ['me@gmail.com', 'abc123@group.calendar.google.com', 'me@gmail.com', 'me@gmail.com', 'me@gmail.com', '', '']));
})();

// Community add-ons (since 2.6.0): who made it, languages and countries (pinn-addons.js)
(function communityAddons() {
  let lib = null;
  test('pinn-addons.js loads without touching the server', () => {
    lib = loadModule('pinn-addons.js', { $app: forbidden('$app'), $os: forbidden('$os'), $http: forbidden('$http'), $security: forbidden('$security') });
  });
  if (!lib) return;
  test('cleanAuthor() – nobody can call an add-on one of pinn.', () => eq([lib.cleanAuthor({ name: ' Bob ', github: 'bob-1' }), lib.cleanAuthor('Eve'), lib.cleanAuthor({ name: 'pinn.' }), lib.cleanAuthor({ name: 'Bob', github: 'pinn-shost' }), lib.cleanAuthor({ name: '<b>x</b>' }).name, lib.cleanAuthor(null)],
    [{ name: 'Bob', github: 'bob-1' }, { name: 'Eve', github: '' }, null, null, 'bx/b', null]));
  test('cleanLanguages() / cleanRegions()', () => eq([lib.cleanLanguages(['de']), lib.cleanLanguages(undefined), lib.cleanLanguages(lib.LANGS), lib.cleanLanguages(['xx']), lib.cleanRegions(['de', 'AT', 'AT', 'x', 5])],
    [['de', 'en'], [], [], ['en'], ['DE', 'AT']]));
  test('cleanManifest() – cleaning a stored manifest again changes nothing (all languages stay all languages)', () => {
    const texts = Object.fromEntries(lib.LANGS.map(l => [l, 'Garden']));
    return eq([lib.LANGS, ['en', 'de'], ['en'], undefined].map(languages => {
      const once = lib.cleanManifest({ id: 'garden', version: '1.0.0', minCore: '2.6.0', name: texts, text: texts, author: { name: 'Bob', github: 'bob' }, languages, regions: ['DE'], link: 'https://github.com/pinn-shost/pinn/discussions/1' }, 'garden');
      const twice = lib.cleanManifest(JSON.parse(JSON.stringify(once)), 'garden');
      return [JSON.stringify(once) === JSON.stringify(twice), twice.languages, lib.fitsProfile(twice, { language: 'de', country: 'DE' })];
    }), [[true, [], true], [true, ['de', 'en'], true], [true, ['en'], false], [true, [], true]]);
  });
  test('fitsProfile() – hidden for other languages and countries, unless the profile shows all', () => {
    const man = { languages: ['de', 'en'], regions: ['DE', 'AT'] };
    return eq([{ language: 'de', country: 'DE' }, { language: 'es', country: 'DE' }, { language: 'de', country: 'CH' }, { language: 'es', country: 'ES', addonsAnywhere: true }, {}].map(w => lib.fitsProfile(man, w))
      .concat([lib.fitsProfile({ languages: [], regions: [] }, { language: 'es', country: 'ES' }), lib.fitsProfile({ languages: ['en', 'de'] }, { language: 'de', country: 'BR' })]),
    [true, false, false, true, true, true, true]);
  });
})();

if (!exists(path.join(HOOKS, 'pinn-system.js'))) {
  r.fail('pb_hooks/pinn-system.js', 'missing');
} else {
  let sys = null;
  test('pinn-system.js loads without touching the server', () => {
    sys = loadModule('pinn-system.js', { $app: forbidden('$app'), $os: forbidden('$os'), $http: forbidden('$http'), $security: forbidden('$security') });
  });
  if (sys) {
    // Version compare: 1 = first is newer, -1 = older, 0 = same
    const cases = [
      ['1.100.0', '1.99.0', 1], ['1.99.0', '1.100.0', -1], ['v1.100.0', '1.99.0', 1], ['1.102.0', 'v1.102.0', 0],
      ['1.102.0', '1.101.0', 1], ['1.101.1', '1.101.0', 1], ['2.0.0', '1.999.9', 1], ['1.24', '1.23.9', 1],
      ['1.100.0-beta.1', '1.99.0', 1], ['1.100.0-beta.1', '1.100.0', -1], ['1.100.0', '1.100.0-rc.1', 1],
      ['1.67.0-beta.2', '1.67.0-beta.10', -1], ['1.67.0-rc.1', '1.67.0-beta.9', 1], ['1.67.0-beta.1', '1.67.0-beta.1', 0],
    ];
    test('compareVersions() – version compare of the update check', () => cases
      .map(([a, b, want]) => { const got = sys.compareVersions(a, b); return got === want ? '' : a + ' vs ' + b + ': expected ' + want + ', got ' + got; })
      .filter(Boolean).join('; '));

    // Automatic updates (since 1.138.0): when is a run due, next planned run, clean-up of a stored setting
    // Times are wall clock in Europe/Berlin (since 1.144.1 – the container runs in UTC): November = UTC+1, July = UTC+2
    const berlin = (y, mo, d, h, m) => new Date(Date.UTC(y, mo, d, h, m) - (mo >= 3 && mo <= 9 ? 7200000 : 3600000));
    const mon = (h, m) => berlin(2026, 10, 9, h, m);   // Monday 9 Nov 2026
    const plan = (o) => Object.assign({ on: true, rhythm: 'daily', day: 1, time: '04:30', last: null }, o || {});
    test('autoDue() – due from the chosen time for three hours, once a day', () => [
      ['before the time', sys.autoDue(plan(), mon(4, 29)), false],
      ['at the time', sys.autoDue(plan(), mon(4, 30)), true],
      ['end of the window', sys.autoDue(plan(), mon(7, 29)), true],
      ['after the window', sys.autoDue(plan(), mon(7, 30)), false],
      ['already done today', sys.autoDue(plan({ last: { date: '2026-11-09', result: 'none' } }), mon(5, 0)), false],
      ['done yesterday', sys.autoDue(plan({ last: { date: '2026-11-08', result: 'none' } }), mon(5, 0)), true],
      ['switched off', sys.autoDue(plan({ on: false }), mon(5, 0)), false],
      ['weekly, right day', sys.autoDue(plan({ rhythm: 'weekly', day: 1 }), mon(5, 0)), true],
      ['weekly, other day', sys.autoDue(plan({ rhythm: 'weekly', day: 3 }), mon(5, 0)), false],
      ['window ends at midnight', sys.autoDue(plan({ time: '23:30' }), mon(23, 59)), true],
      ['summer time, at the time', sys.autoDue(plan(), berlin(2026, 6, 6, 4, 30)), true],
      ['summer time, before the time', sys.autoDue(plan(), berlin(2026, 6, 6, 4, 29)), false],
      ['UTC 03:40 is 04:40 in Berlin', sys.autoDue(plan(), new Date(Date.UTC(2026, 10, 9, 3, 40))), true],
      ['saved before the time, same day', sys.autoDue(plan({ time: '14:00', saved: mon(13, 50).getTime() }), mon(14, 0)), true],
      ['saved after the time, same day', sys.autoDue(plan({ time: '14:00', saved: mon(14, 10).getTime() }), mon(14, 15)), false],
      ['saved after the time, next day', sys.autoDue(plan({ time: '14:00', saved: mon(14, 10).getTime() }), berlin(2026, 10, 10, 14, 0)), true],
    ].map(([label, got, want]) => (got === want ? '' : label + ': expected ' + want + ', got ' + got)).filter(Boolean).join('; '));
    test('autoNext() – next planned run', () => {
      const d = sys.autoNext(plan(), mon(5, 0));
      const w = sys.autoNext(plan({ rhythm: 'weekly', day: 3 }), mon(5, 0));
      const s = sys.autoNext(plan(), berlin(2026, 6, 6, 5, 0));
      const t = sys.autoNext(plan({ time: '14:00' }), mon(13, 0));
      const u = sys.autoNext(plan({ time: '14:00', last: { date: '2026-11-09', result: 'none' } }), mon(13, 0));
      return eq([d && d.getTime(), w && w.getTime(), s && s.getTime(), t && t.getTime(), u && u.getTime(), sys.autoNext(plan({ on: false }), mon(5, 0))],
        [berlin(2026, 10, 10, 4, 30).getTime(), berlin(2026, 10, 11, 4, 30).getTime(), berlin(2026, 6, 7, 4, 30).getTime(),
          berlin(2026, 10, 9, 14, 0).getTime(), berlin(2026, 10, 10, 14, 0).getTime(), null]);
    });
    // Since 1.146.0: time zone table from the app (here New York: EST -300 until 14 Mar 2027 07:00 UTC, then EDT -240)
    const nyZone = { zone: 'America/New_York', transitions: [[Math.floor(Date.UTC(2026, 10, 1, 6) / 1000), -300], [Math.floor(Date.UTC(2027, 2, 14, 7) / 1000), -240]], until: Math.floor(Date.UTC(2029, 10, 1) / 1000) };
    test('autoDue() – time zone of the region (New York)', () => [
      ['04:30 New York in winter = 09:30 UTC', sys.autoDue(sys.autoClean(plan(nyZone)), new Date(Date.UTC(2026, 10, 9, 9, 30))), true],
      ['04:30 Berlin is not due', sys.autoDue(sys.autoClean(plan(nyZone)), new Date(Date.UTC(2026, 10, 9, 3, 30))), false],
      ['04:30 New York in summer = 08:30 UTC', sys.autoDue(sys.autoClean(plan(nyZone)), new Date(Date.UTC(2027, 5, 1, 8, 30))), true],
      ['broken table is dropped', !!sys.autoClean(plan({ zone: 'a b', transitions: [[1, 5000]] })).zone, false],
    ].map(([label, got, want]) => (got === want ? '' : label + ': expected ' + want + ', got ' + got)).filter(Boolean).join('; '));
    test('autoClean() – broken values fall back to the defaults', () => eq(
      sys.autoClean({ on: 'yes', rhythm: 'x', day: 9, time: '25:99', last: { result: 'boom' } }),
      { on: false, rhythm: 'daily', day: 1, time: '04:30', saved: 0, last: null }));
    // A file stored before 2.0.0 (German keys and values) is understood (stage F2c)
    test('autoClean() – a plan stored before 2.0.0', () => eq(
      sys.autoClean({ an: true, rhythmus: 'woechentlich', tag: 3, zeit: '05:15', gespeichert: 7,
        letzter: { datum: '2026-11-09', zeit: 9, ergebnis: 'keine', version: '1.2.3', code: 'beschaeftigt', jobId: 'x' } }),
      { on: true, rhythm: 'weekly', day: 3, time: '05:15', saved: 7,
        last: { date: '2026-11-09', time: 9, result: 'none', version: '1.2.3', code: 'busy', jobId: 'x' } }));

    // installedVersion() reads APP_VERSION from the built pb_public/index.html
    const indexFile = path.join(ROOT, 'pb_public', 'index.html');
    const versionFile = path.join(ROOT, 'src', 'version.txt');
    if (exists(indexFile) && exists(versionFile)) {
      test('installedVersion() finds the version of src/version.txt in pb_public/index.html', () => {
        const html = fs.readFileSync(indexFile, 'utf8');
        const store = new Map();
        const s2 = loadModule('pinn-system.js', {
          $os: { stat: () => { throw new Error('no stat in the test'); }, readFile: p => { if (p !== '/pb_public/index.html') throw new Error('unexpected file ' + p); return html; } },
          $app: { store: () => ({ get: k => store.get(k), set: (k, v) => store.set(k, v) }) },
          require: () => { throw new Error('use the fallback'); },
        });
        return eq(s2.installedVersion(), read(versionFile).trim());
      });
    }
  }
}
// ---------- 5: database schema (pinn-schema.js) ----------
if (!exists(path.join(HOOKS, 'pinn-schema.js'))) {
  r.fail('pb_hooks/pinn-schema.js', 'missing');
} else {
  const schemaCode = read(path.join(HOOKS, 'pinn-schema.js'));
  const listed = new Set((schemaCode.match(/\$\{__hooks\}\/(pinn-[\w-]+\.js)/g) || []).map(x => x.split('/').pop()));
  modFiles.forEach(file => {
    const name = path.basename(file);
    if (name === 'pinn-schema.js') return;
    const bare = scan(read(file)).bare;
    if (/\bnew\s+Collection\s*\(|\.fields\.add\s*\(/.test(bare) && !listed.has(name)) {
      r.fail(rel(file), 'creates collections or fields but is not part of the start-up checks in pb_hooks/pinn-schema.js');
    }
  });

  // A simulated database: collections by name, records of "pinn_schema", a store, the error log
  function fakeDb(names, applied) {
    const cols = new Set(names);
    const rows = (applied || []).map(v => ({ version: v }));
    const store = new Map();
    const log = [];
    const calls = [];
    const stub = label => new Proxy({}, { get: (t, fn) => () => { calls.push(label + '.' + String(fn)); return true; } });
    const modules = {};
    const globals = {
      $app: {
        store: () => ({ get: k => store.get(k), set: (k, v) => store.set(k, v) }),
        findCollectionByNameOrId: n => { if (!cols.has(n)) throw new Error('missing'); return { name: n }; },
        findRecordsByFilter: (n) => { if (n !== 'pinn_schema' || !cols.has(n)) throw new Error('missing'); return rows.map(x => ({ get: k => x[k] })); },
        save: x => { if (x && x.__col) rows.push(Object.assign({}, x.data)); else if (x && x.name) cols.add(x.name); },
      },
      Collection: function (def) { Object.assign(this, def); },
      Record: function () { this.__col = true; this.data = {}; this.set = (k, v) => { this.data[k] = v; }; },
      console: { log: () => {} },
      require: id => {
        const n = String(id).split('/').pop();
        if (n === 'pinn-errorlog.js') {
          return new Proxy({}, { get: (t, fn) => (...a) => { if (fn === 'error' || fn === 'warning') log.push(fn + ': ' + a[1]); calls.push('pinn-errorlog.js.' + String(fn)); return true; } });
        }
        if (n === 'pinn-system.js') return { installedVersion: () => '9.9.9', ensureSchema: () => { calls.push('pinn-system.js.ensureSchema'); } };
        // the table of former names (2.0.0) is plain data – the real module
        if (n === 'pinn-former.js') return modules[n] || (modules[n] = loadModule('pinn-former.js', {}));
        return modules[n] || (modules[n] = stub(n));
      },
    };
    return { globals, cols, rows, store, log, calls, modules };
  }
  let lib = null;
  test('pinn-schema.js loads without touching the server', () => {
    lib = loadModule('pinn-schema.js', { $app: forbidden('$app'), $os: forbidden('$os'), require: () => { throw new Error('require while loading'); } });
  });
  if (lib) {
    test('MIGRATIONS: versions 1, 2, 3 … in order, each with a name and an up() function', () => {
      const bad = [];
      lib.MIGRATIONS.forEach((m, i) => {
        if (m.version !== i + 1) bad.push('position ' + (i + 1) + ' has version ' + m.version);
        if (!m.name || typeof m.name !== 'string') bad.push('version ' + m.version + ' has no name');
        if (typeof m.up !== 'function') bad.push('version ' + m.version + ' has no up()');
      });
      if (lib.latest() !== lib.MIGRATIONS.length) bad.push('latest() is ' + lib.latest());
      return bad.join('; ');
    });
    const all = lib.BASELINE_COLLECTIONS;
    test('fresh database: all checks in order, then every step once, recorded', () => {
      const db = fakeDb(all);
      const s2 = loadModule('pinn-schema.js', db.globals);
      const st = s2.ensureCurrent();
      const order = db.calls.filter(c => !c.startsWith('pinn-errorlog.js.error')).map(c => c.split('.js.')[0]);
      if (order[0] !== 'pinn-errorlog' || order[1] !== 'pinn-users') return 'checks start with ' + order.slice(0, 2).join(', ');
      if (order.indexOf('pinn-finance') > order.indexOf('pinn-funds')) return 'pinn-finance must come before pinn-funds';
      if (!db.cols.has('pinn_schema')) return 'collection pinn_schema not created';
      return eq({ ok: st.ok, version: st.version, rows: db.rows.map(x => x.version), app: db.rows[0] && db.rows[0].app }, { ok: true, version: lib.latest(), rows: lib.MIGRATIONS.map(m => m.version), app: '9.9.9' });
    });
    test('second call and second start: nothing runs again', () => {
      const db = fakeDb(all.concat('pinn_schema'), lib.MIGRATIONS.map(m => m.version));
      const s2 = loadModule('pinn-schema.js', db.globals);
      s2.ensureCurrent();
      const n = db.calls.length;
      const st = s2.ensureCurrent();
      if (db.calls.length !== n) return 'second ensureCurrent() ran again';
      return eq({ ok: st.ok, version: st.version, rows: db.rows.length }, { ok: true, version: lib.latest(), rows: lib.MIGRATIONS.length });
    });
    test('step 1 with a missing collection: not recorded, reported, retried on the next start', () => {
      const db = fakeDb(all.filter(n => n !== 'ortung'));
      const st = loadModule('pinn-schema.js', db.globals).ensureCurrent();
      if (st.ok || st.step !== 1 || db.rows.length) return 'expected a failed step 1, got ' + JSON.stringify(st);
      if (!db.log.some(l => l.includes('ortung'))) return 'error log does not name the missing collection';
      db.cols.add('ortung'); db.store.clear();
      const st2 = loadModule('pinn-schema.js', db.globals).ensureCurrent();
      return eq({ ok: st2.ok, rows: db.rows.length }, { ok: true, rows: lib.MIGRATIONS.length });
    });
    test('database newer than the code: no step runs, warning in the error log', () => {
      const db = fakeDb(all.concat('pinn_schema'), [1, 999]);
      const st = loadModule('pinn-schema.js', db.globals).ensureCurrent();
      if (!st.newer || st.version !== 999) return 'expected newer with version 999, got ' + JSON.stringify(st);
      if (db.rows.length !== 2) return 'a step ran on a newer database';
      return db.log.some(l => l.startsWith('warning')) ? '' : 'no warning in the error log';
    });
    test('a failing check is reported but does not stop the other checks or the steps', () => {
      const db = fakeDb(all);
      db.modules['pinn-waste.js'] = { ensureSchema: () => { throw new Error('kaputt'); } };
      const st = loadModule('pinn-schema.js', db.globals).ensureCurrent();
      if (!db.calls.some(c => c.startsWith('pinn-residence.js'))) return 'checks after the failing one did not run';
      return eq({ ok: st.ok, checks: st.checks, rows: db.rows.length, logged: db.log.some(l => l.includes('kaputt')) }, { ok: false, checks: ['waste'], rows: lib.MIGRATIONS.length, logged: true });
    });
  }
}

// Push texts of the server: patterns → text keys of pb_public/i18n (since 1.117.0)
if (exists(path.join(HOOKS, 'pinn-pushtext.js'))) {
  let pt = null;
  const memStore = new Map();
  test('pinn-pushtext.js loads and reads the language files next to the hooks', () => {
    pt = loadModule('pinn-pushtext.js', {
      $os: { readFile: p => { if (String(p).startsWith('/pb_public')) throw new Error('not in a container'); return fs.readFileSync(p); } },
      toString: b => (Buffer.isBuffer(b) ? b.toString('utf8') : String(b)),
      $app: { store: () => ({ get: k => memStore.get(k), set: (k, v) => memStore.set(k, v), remove: k => memStore.delete(k) }) },
    });
    return pt.tk('en', 'push.sos.title', { name: 'Anna' }) === 'SOS: Anna needs help!' ? '' : 'push.sos.title not found in en.i18n.js';
  });
  if (pt) {
    test('push messages in English, French and Japanese (plural forms, names, dates)', () => {
      const m = { tag: 'sos-1', titel: 'SOS: Anna braucht Hilfe!', text: 'Deine Familie wurde alarmiert (1 Gerät) und sieht deinen Standort.' };
      const t = { tag: 'termin-1', titel: 'Zahnarzt um 14:30', text: 'In 15 Minuten · mit Anna, Ben und Carla' };
      return eq([pt.translateFor('en', 'familie', m).text, pt.translateFor('fr', 'familie', t).text, pt.translateFor('ja', 'familie', { tag: 'tagesuebersicht-1', titel: 'Mo, 03.11. 09:00' }).titel],
        ['Your family has been alerted (1 device) and can see your location.', 'Dans 15 minutes · avec Anna, Ben et Carla', '11月3日（月） 09:00']);
    });
    test('flat share: the "#wg" variant is used, texts without a pattern keep their words', () => {
      const m = { tag: 'sos-1', titel: 'Dein Hilferuf wurde gesendet', text: 'Deine Familie wurde alarmiert (2 Geräte) und sieht deinen Standort.' };
      return eq([pt.translateFor('de', 'wg', m).text, pt.translateFor('en', 'wg', { tag: 'x', titel: 'Everything for the family' }).titel],
        ['Deine WG wurde alarmiert (2 Geräte) und sieht deinen Standort.', 'Everything for the flatshare']);
    });
    test('security warning with visitor details (since 1.152.0) is translated line by line', () => {
      const m = { tag: 'sicherheit-ipsperre-server', titel: '🚨 Sicherheitswarnung', text: 'Viele falsche Anmeldeversuche von einer Adresse – sie ist vorübergehend gesperrt.\nAdresse: 203.0.113.7 (aus dem Internet)\nGerät: iPhone · Safari\nVersuche: 20\nAlle Angaben im Fehlerprotokoll (Sicherheit).' };
      const r = pt.translateFor('en', 'familie', m);
      return eq([r.titel, r.text], ['🚨 Security warning', 'Many wrong sign-in attempts from one address – it is locked for now.\nAddress: 203.0.113.7 (from the internet)\nDevice: iPhone · Safari\nAttempts: 20\nAll details in the error log (Security).']);
    });
    test('update notice for admins (since 1.118.1) is translated', () => {
      const m = { tag: 'update-1.119.0', titel: '🆕 pinn. 1.119.0 ist da', text: 'Installiert ist 1.118.1. Antippen, um das Update unter Einstellungen → System zu installieren.' };
      const r = pt.translateFor('en', 'familie', m);
      return eq([r.titel, r.text], ['🆕 pinn. 1.119.0 is here', 'Installed: 1.118.1. Tap to install the update under Settings → System.']);
    });
    // Russian (since 1.120.9): three plural forms, dates, quotation marks «…», flat share terms with Cyrillic endings
    test('push messages in Russian (plural forms one/few/many, dates, names stay unchanged)', () => {
      const sos = n => pt.translateFor('ru', 'familie', { tag: 'sos-1', titel: 'SOS: Anna braucht Hilfe!', text: 'Deine Familie wurde alarmiert (' + n + ' Gerät' + (n === 1 ? '' : 'e') + ') und sieht deinen Standort.' });
      const pantry = pt.translateFor('ru', 'familie', { tag: 'vorrat-1', titel: '3 Vorrats-Artikel laufen bald ab', text: 'Milch (in 2 Tagen) · Joghurt (seit 21 Tagen abgelaufen) · Käse (seit gestern abgelaufen)' });
      const day = pt.translateFor('ru', 'familie', { tag: 'tagesuebersicht-1', titel: 'Mo, 03.11. 09:00', text: 'Mittag: Pizza' });
      const board = pt.translateFor('ru', 'familie', { tag: 'pinnwand-1', titel: 'Noch 21 Tage – Urlaub', text: 'Einfach so. 💛' });
      const ev = pt.translateFor('ru', 'familie', { tag: 'termin-1', titel: 'Zahnarzt um 14:30', text: 'In 15 Minuten · mit Anna, Ben und Carla' });
      const kid = pt.translateFor('ru', 'familie', { tag: 'kind-1', titel: 'Max hat alles geschafft! 🏆', text: 'Alle Aufgaben für heute Abend sind erledigt – zuletzt „Zähne putzen“.' });
      return eq([sos(1).text, sos(3).text, sos(5).text, pantry.titel, pantry.text, day.titel + ' / ' + day.text, board.titel, ev.titel + ' / ' + ev.text, kid.text],
        ['Ваша семья оповещена (1 устройство) и видит ваше местоположение.', 'Ваша семья оповещена (3 устройства) и видит ваше местоположение.', 'Ваша семья оповещена (5 устройств) и видит ваше местоположение.',
          '3 позиции в запасах: срок годности скоро истекает', 'Milch (через 2 дня) · Joghurt (срок истёк 21 день назад) · Käse (срок истёк вчера)',
          'Пн, 3.11. 09:00 / Обед: Pizza', 'Остался 21 день – Urlaub', 'Zahnarzt в 14:30 / Через 15 минут · участники: Anna, Ben и Carla',
          'Все задачи выполнены (сегодня вечером) – последняя: «Zähne putzen».']);
    });
    test('push messages of the add-on "board" (English since 2.0.4, tags board-…) are translated', () => {
      const r1 = pt.translateFor('de', 'family', { tag: 'board-reply-n1', title: '💬 Anna replied', text: '“Milk” – ok' });
      const r2 = pt.translateFor('de', 'family', { tag: 'board-n1', title: '📌 Anna pinned something', text: 'Tap to view.' });
      const r3 = pt.translateFor('de', 'family', { tag: 'board-vote-n1', title: '📊 New votes', text: 'Ben voted – “Pizza?”' });
      const r4 = pt.translateFor('de', 'family', { tag: 'board-reminder-n1', title: '⏰ Reminder from the board', text: 'Reminder from the board' });
      return eq([r1.title || r1.titel, r2.title || r2.titel, r2.text, r3.title || r3.titel, r3.text, r4.text], 
        ['💬 Anna hat geantwortet', '📌 Anna hat etwas angepinnt', 'Tippe zum Ansehen.', '📊 Neue Stimmen', 'Ben hat abgestimmt – „Pizza?“', 'Erinnerung von der Pinnwand']);
    });
    test('Russian contract notice: the month count uses the plural form of the number', () => {
      const c = n => pt.translateFor('ru', 'familie', { tag: 'vertrag-1', titel: 'x', text: 'Kündigung bis 30.11.2026 (in 5 Tagen) zum 31.12.2026 – sonst verlängert er sich um ' + (n === 1 ? 'einen Monat' : n + ' Monate') + '.' }).text;
      return eq([c(1), c(3), c(12)], [
        'Расторгните до 30.11.2026 (через 5 дней), чтобы договор закончился 31.12.2026, – иначе он продлится ещё на 1 месяц.',
        'Расторгните до 30.11.2026 (через 5 дней), чтобы договор закончился 31.12.2026, – иначе он продлится ещё на 3 месяца.',
        'Расторгните до 30.11.2026 (через 5 дней), чтобы договор закончился 31.12.2026, – иначе он продлится ещё на 12 месяцев.']);
    });
    test('Russian flat share: "#wg" variants and the Cyrillic flat share terms (cases are kept, "семейный врач" stays)', () => {
      const m = { tag: 'sos-1', titel: 'x', text: 'Kein Gerät deiner Familie ist für Push angemeldet – bitte zusätzlich anrufen (112).' };
      const free = pt.translateFor('ru', 'wg', { tag: 'x', titel: 'Члены семьи и семейный врач', text: 'Вся семья, всей семье, семьёй. Семейный бюджет и Семейные дела' });
      return eq([pt.translateFor('ru', 'wg', m).text, free.titel, free.text, pt.applyTerms('Для семьи: новые члены семьи', 'ru'), pt.applyTerms('Член семьи, членов семьи', 'ru'), pt.applyTerms('Семья и членам семьи', 'ru')],
        ['Ни одно устройство вашей квартиры не подключено к уведомлениям – позвоните дополнительно (112).', 'Соседи и семейный врач', 'Вся квартира, всей квартире, квартирой. Семейный бюджет и Общие дела',
          'Для квартиры: новые соседи', 'Сосед, соседей', 'Квартира и соседям']);
    });
    test('every push text of English exists as its own text in the Russian language file', () => {
      const keysOf = code => new Set((fs.readFileSync(path.join(ROOT, 'pb_public/i18n/' + code + '.i18n.js'), 'utf8').match(/^  "push\.[^"#]+":/gm) || []).map(x => x.replace(/^\s*"|":$/g, '')));
      const en = keysOf('en'), ru = keysOf('ru');
      const missing = [...en].filter(k => !ru.has(k));
      return missing.length ? 'missing in ru: ' + missing.slice(0, 5).join(', ') : '';
    });
    test('every key of the push patterns exists in every language file', () => {
      const keys = new Set();
      pt.GROUPS.forEach(g => g.rules.forEach(rule => { if (typeof rule[1] === 'string') keys.add(rule[1]); }));
      pt.SHARED.forEach(rule => { if (typeof rule[1] === 'string') keys.add(rule[1]); });
      Object.keys(pt.EXACT).forEach(w => keys.add(pt.EXACT[w]));
      const langs = ['de', 'en', 'fr', 'es', 'it', 'pt', 'zh', 'ja', 'ko', 'ru', 'nl'];
      const missing = [];
      keys.forEach(k => langs.forEach(l => { if (pt.tk(l, k, { n: 2 }, false) === null) missing.push(l + ':' + k); }));
      return missing.length ? 'missing ' + missing.slice(0, 5).join(', ') : '';
    });
  }
}

// Voice control (pinn-voice.js of the add-on "voice"; pinn-sprache.js until add-on 2.0.0): Russian sentences (since 1.121.0), nl/it/pt/zh/ja/ko (since 1.128.0), tr/pl/uk (since 1.137.0), the other languages keep working
if (exists(path.join(HOOKS, 'pinn-voice.js'))) {
  let vs = null;
  test('pinn-voice.js loads and still understands German and English', () => {
    vs = loadModule('pinn-voice.js', {});
    return eq([vs.intentOf('Milch und Eier auf die Einkaufsliste').kind, vs.intentOf('Add milk and eggs to the shopping list').items.length], ['shop', 2]);
  });
  if (vs) {
    test('voice control in Russian: shopping list, quantities, list name, read list, task, day overview', () => {
      const a = vs.intentOf('Добавь молоко и яйца в список покупок');
      const b = vs.intentOf('Добавь две пачки макарон в список Пятёрочка');
      const c = vs.intentOf('Добавь 2 кг картофеля и 1 литр молока в список покупок');
      const t = vs.intentOf('Напомни завтра вынести мусор');
      const bad = [];
      if (a.kind !== 'shop' || a.items.map(x => x.name).join() !== 'Молоко,Яйца') bad.push('add');
      if (b.items[0].qty !== '2 пачки' || b.items[0].name !== 'Макароны' || b.store !== 'Пятёрочка') bad.push('pack/list name');
      if (c.items.map(x => x.qty + ' ' + x.name).join() !== '2 кг Картофель,1 л Молоко') bad.push('kg/litre');
      if (vs.intentOf('Что в списке покупок').kind !== 'list' || vs.intentOf('Что нужно купить').kind !== 'list') bad.push('read list');
      if (t.kind !== 'task' || t.rest !== 'Вынести мусор' || !t.iso) bad.push('task');
      if (vs.intentOf('Что запланировано на сегодня').offset !== 0 || vs.intentOf('Что у нас завтра').offset !== 1) bad.push('day');
      if (vs.intentOf('Милая песня').kind !== 'help') bad.push('help');
      return bad.length ? 'wrong: ' + bad.join(', ') : '';
    });
    // Dutch, Italian, Portuguese, Chinese, Japanese, Korean (since 1.128.0): one sentence per command and language
    test('voice control in nl, it, pt, zh, ja, ko: add, read the list, task, day overview, answer texts', () => {
      const bad = [];
      const cs = vs.cleanSentence;
      const items = r => (r.items || []).map(x => (x.qty ? x.qty + ' ' : '') + x.name).join('|');
      const addCases = [
        ['Zet twee pakken pasta op het lijstje van Albert Heijn', '2 pakken Pasta'], ['Aggiungi latte e uova alla lista della spesa', 'Latte|Uova'],
        ['Adicione dois pacotes de macarrão à lista do mercado', '2 pacotes Macarrão'], ['把两包意大利面加到超市清单', '2包 意大利面'],
        ['イオンのリストにパスタを2袋追加して', '2袋 パスタ'], ['이마트 목록에 파스타 두 봉지 추가해 줘', '2봉지 파스타'],
      ];
      addCases.forEach(c => { const r = vs.intentOf(cs(c[0])); if (r.kind !== 'shop' || items(r) !== c[1]) bad.push('add ' + c[0]); });
      ['Wat staat er op het boodschappenlijstje?', 'Cosa c’è nella lista della spesa?', 'O que tem na lista de compras?', '购物清单上有什么？', '買い物リストには何がある？', '장보기 목록에 뭐가 있어?']
        .forEach(t => { if (vs.intentOf(cs(t)).kind !== 'list') bad.push('list ' + t); });
      ['Herinner me morgen aan het afval', 'Ricordami domani di portare fuori i bidoni', 'Lembre-me de levar as lixeiras para fora amanhã', '提醒我明天把垃圾桶拿出去', '明日ごみ出しを思い出させて', '내일 쓰레기 내놓는 거 알려 줘']
        .forEach(t => { const r = vs.intentOf(cs(t)); if (r.kind !== 'task' || !r.iso || !r.rest) bad.push('task ' + t); });
      ['Wat staat er vandaag op het programma?', 'Cosa c’è in programma oggi?', 'O que tem para hoje?', '今天有什么安排？', '今日の予定は？', '오늘 일정이 뭐야?']
        .forEach(t => { const r = vs.intentOf(cs(t)); if (r.kind !== 'day' || r.offset !== 0) bad.push('day ' + t); });
      if (vs.intentOf('Zwei Decken auf die Einkaufsliste').items[0].name !== 'Decken') bad.push('Decken');
      const en = vs.texts.en;
      Object.keys(vs.texts).forEach(l => { const miss = Object.keys(en).filter(k => !(k in vs.texts[l])); if (miss.length) bad.push(l + ' lacks ' + miss.join('/')); });
      return bad.length ? 'wrong: ' + bad.join(', ') : '';
    });
    // Turkish, Polish, Ukrainian (since 1.137.0)
    test('voice control in tr, pl, uk: add, quantities, list name, read the list, task, day overview, texts', () => {
      const bad = [];
      const cs = vs.cleanSentence;
      const items = r => (r.items || []).map(x => (x.qty ? x.qty + ' ' : '') + x.name).join('|');
      // [sentence, language of the profile, expected items, expected list name]
      const addCases = [
        ['Süt ve yumurtayı alışveriş listesine ekle', 'tr', 'Süt|Yumurta', ''], ['Migros listesine iki paket makarna ekle', 'tr', '2 paket Makarna', 'Migros'],
        ['Listeye 2 litre süt ekle', 'tr', '2 l Süt', ''], ['Bize ekmek almamız lazım', 'tr', 'Ekmek', ''], ['İki kilo elma satın al', 'tr', '2 kg Elma', ''],
        ['Dodaj mleko i jajka do listy zakupów', 'pl', 'Mleko|Jajka', ''], ['Dodaj dwie butelki mleka do listy zakupów w Biedronce', 'pl', '2 butelki Mleko', 'Biedronce'],
        ['Dodaj do listy zakupów chleb', 'pl', 'Chleb', ''], ['Wpisz 2 kg jabłek na listę Lidl', 'pl', '2 kg Jabłka', 'Lidl'], ['Potrzebujemy mleka i jajek', 'pl', 'Mleko|Jajka', ''],
        ['Додай молоко і яйця до списку покупок', 'uk', 'Молоко|Яйця', ''], ['Додай два пакети макаронів до списку Сільпо', 'uk', '2 пакети Макарони', 'Сільпо'],
        ['Запиши 2 літри молока у список покупок', 'uk', '2 л Молоко', ''], ['Купи хліб і молоко', 'uk', 'Хліб|Молоко', ''], ['Нам потрібно молоко та яйця', 'uk', 'Молоко|Яйця', ''],
        ['Hey Siri, pinn: Dodaj masło do listy zakupów', 'pl', 'Masło', ''],
      ];
      addCases.forEach(c => { const r = vs.intentOf(cs(c[0]), c[1]); if (r.kind !== 'shop' || items(r) !== c[2] || (r.store || '') !== c[3]) bad.push('add ' + c[0] + ' -> ' + JSON.stringify(r)); });
      ['Alışveriş listesinde ne var?', 'Listeyi oku', 'Ne almam lazım?', 'Co jest na liście zakupów?', 'Przeczytaj listę zakupów', 'Co muszę kupić?', 'Що в списку покупок?', 'Що треба купити?']
        .forEach(t => { if (vs.intentOf(cs(t)).kind !== 'list') bad.push('list ' + t); });
      if (vs.intentOf(cs('Migros listesinde neler var?')).store !== 'migros' || vs.intentOf(cs('Co jest na liście Lidl?')).store !== 'lidl' || vs.intentOf(cs('Що в списку Сільпо?')).store !== 'сільпо') bad.push('list name');
      [['Yarın çöpü çıkarmamı hatırlat', 'Çöpü çıkarmamı'], ['Yeni görev: Salı günü faturayı öde', 'Faturayı öde'], ['Przypomnij mi, żeby w piątek wynieść śmieci', 'Wynieść śmieci'],
        ['Nowe zadanie: umyć okna w sobotę', 'Umyć okna'], ['Нагадай мені завтра про сміття', 'Сміття'], ['Нове завдання: помити вікна в суботу', 'Помити вікна']]
        .forEach(c => { const r = vs.intentOf(cs(c[0])); if (r.kind !== 'task' || !r.iso || r.rest !== c[1]) bad.push('task ' + c[0] + ' -> ' + JSON.stringify(r)); });
      [['Bugün ne var?', 0], ['Yarın neler var', 1], ['Co mam dzisiaj w planie?', 0], ['Co jest jutro w kalendarzu?', 1], ['Що на сьогодні?', 0], ['Які плани на завтра', 1]]
        .forEach(c => { const r = vs.intentOf(cs(c[0])); if (r.kind !== 'day' || r.offset !== c[1]) bad.push('day ' + c[0]); });
      // the day after tomorrow is no \"tomorrow\"
      if (!vs.intentOf(cs('Przypomnij mi pojutrze o wizycie')).iso || vs.intentOf(cs('Нагадай мені післязавтра зателефонувати')).iso === vs.intentOf(cs('Нагадай мені завтра зателефонувати')).iso) bad.push('day after tomorrow');
      // unknown sentences give the help text, the older languages keep working
      ['Ładna piosenka', 'Güzel şarkı', 'Гарна пісня'].forEach(t => { if (vs.intentOf(cs(t)).kind !== 'help') bad.push('help ' + t); });
      if (vs.intentOf('Купи молоко і яйця', 'uk').items.length !== 2 || vs.intentOf('Купи молоко и яйца').items.length !== 2) bad.push('uk before ru');
      // answer texts: every placeholder used by a text exists, the case forms exist for pl / uk
      ['tr', 'pl', 'uk'].forEach(l => {
        const L = vs.texts[l];
        Object.keys(L).forEach(k => { if (typeof L[k] === 'string') { const m = L[k].match(/\{(\w)\}/g) || []; m.forEach(p => { if (!/^\{[lNPidnteowm]\}$/.test(p)) bad.push(l + ' ' + k + ' placeholder ' + p); }); } });
      });
      if (!vs.texts.pl.listNameN || !vs.texts.pl.listNameP || !vs.texts.uk.listNameN || !vs.texts.uk.listNameP) bad.push('case forms');
      return bad.length ? 'wrong: ' + bad.join(', ') : '';
    });
    // Widget data (since 1.140.0, ticking off since 1.141.0): every answer language has its widget texts, a wrong link is refused, the route exists
    test('widget data: texts in every language, wrong link refused (403), route GET /api/pinn/widget', () => {
      const bad = [];
      Object.keys(vs.texts).forEach(l => {
        const W = vs.widgetTexts[l];
        if (!W) { bad.push('texts ' + l); return; }
        ['shop', 'events', 'tasks', 'none', 'empty', 'more', 'household', 'finish'].forEach(k => { if (!W[k]) bad.push(l + '.' + k); });
        if (!/\{n\}/.test(W.more)) bad.push(l + ' more');
      });
      const r = vs.widgetData('zu-kurz', 'heute', 'json');
      if (r.ok !== false || r.status !== 403) bad.push('wrong link');
      if (!routes.has('GET /api/pinn/widget')) bad.push('route');
      // Ticking off from the widget (since 1.141.0): wrong link refused, bad kind refused, route exists
      if (vs.widgetTick('zu-kurz', 'task', 'abc123', true).status !== 403) bad.push('tick wrong link');
      if (!routes.has('POST /api/pinn/widget/abhaken')) bad.push('tick route');
      return bad.length ? 'wrong: ' + bad.join(', ') : '';
    });
  }
}

// The file of a hook module: in the core or in one of the add-ons of this repository ('' if there is none)
function hookFile(name) {
  if (exists(path.join(HOOKS, name))) return path.join(HOOKS, name);
  const dir = path.join(ROOT, 'addons');
  const id = exists(dir) ? fs.readdirSync(dir).find(d => exists(path.join(dir, d, 'pb_hooks', name))) : '';
  return id ? path.join(dir, id, 'pb_hooks', name) : '';
}

// Dutch (since 1.123.12): every hook with its own language list or text table must know "nl", otherwise it sends English
{
  const hooksWithTexts = {
    'pinn-outlook.js': [/"ru", "nl"(?:, "tr")?(?:, "pl")?(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    nl: \["januari"/, /lang === "nl"\) return \{ (?:title|titel): "🗓️/, /lang === "nl"\) return \{ (?:title|titel): "💶/],
    'pinn-family-birthdays.js': [/"ru", "nl"(?:, "tr")?(?:, "pl")?(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /nl: " en "/, /lang === "nl"\) return \{ (?:title|titel): "🎂 " \+ n/, /lang === "nl"\) return \{ (?:title|titel): "🎂 Vandaag jarig/],
    'pinn-pets.js': [/"ru", "nl"(?:, "tr")?(?:, "pl")?(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    nl: \{ feeder:/],
    'pinn-location.js': [/\n    nl: \{ at:/],
    'pinn-whereareyou.js': [/\n    nl: \{ home:/, /nl: "Iemand"/, /lang === "nl"\) return \{ (?:title|titel): "📍 " \+ n \+ " vraagt/, /lang === "nl"\) return \{ (?:title|titel): "📍 " \+ n \+ " heeft geantwoord/],
    'pinn-packinglist.js': [/\n    nl: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    nl: \{ t: "⭐ Beloning/],
  };
  Object.keys(hooksWithTexts).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Dutch (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithTexts[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithTexts[name].length + ' Dutch parts missing' : '';
    });
  });
  test('country codes of the Dutch-speaking regions give Dutch (NL), Belgium stays French', () => {
    const src = read(path.join(HOOKS, 'pinn-outlook.js'));
    return /\["NL", "SR", "AW", "CW", "SX"\]\.indexOf\(country\) >= 0\) return "nl"/.test(src) && /\["FR", "BE", "MC"\]/.test(src) ? '' : 'country mapping for nl missing';
  });
}

// Turkish (since 1.130.11): the same hooks must know "tr" (language list, country TR and the texts)
{
  const hooksWithTurkish = {
    'pinn-outlook.js': [/"nl", "tr"(?:, "pl")?(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    tr: \["Ocak"/, /lang === "tr"\) return \{ (?:title|titel): "🗓️/, /lang === "tr"\) return \{ (?:title|titel): "💶/, /\["TR"\]\.indexOf\((?:land|country)\) >= 0\) return "tr"/],
    'pinn-family-birthdays.js': [/"nl", "tr"(?:, "pl")?(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /tr: " ve "/, /lang === "tr"\) return \{ (?:title|titel): "🎂 Bugün doğum günü: "/, /lang === "tr"\) return \{ (?:title|titel): "🎂 Bugün doğum günü olanlar/, /\["TR"\]\.indexOf\((?:land|country)\) >= 0\) return "tr"/],
    'pinn-pets.js': [/"nl", "tr"(?:, "pl")?(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    tr: \{ feeder:/],
    'pinn-location.js': [/\n    tr: \{ at:/],
    'pinn-whereareyou.js': [/\n    tr: \{ home:/, /tr: "Biri"/, /lang === "tr"\) return \{ (?:title|titel): "📍 " \+ n \+ " soruyor/, /lang === "tr"\) return \{ (?:title|titel): "📍 " \+ n \+ " yanıtladı/],
    'pinn-packinglist.js': [/\n    tr: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    tr: \{ t: "⭐ Ödül/],
    'pinn-chat.js': [/"nl", "tr"(?:, "pl")?(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    tr: \{ group:/],   // the country → language rule of the chat is pinn-pushtext.js langOfUser since add-on 2.0.0
    'pinn-pushtext.js': [/"nl", "tr"(?:, "pl")?(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    tr: \{ keep:/, /TR_HOME/, /TR_MATE/],
  };
  Object.keys(hooksWithTurkish).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Turkish (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithTurkish[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithTurkish[name].length + ' Turkish parts missing' : '';
    });
  });
}

// Polish (since 1.132.16): the same hooks must know "pl" (language list, country PL and the texts)
{
  const hooksWithPolish = {
    'pinn-outlook.js': [/"tr", "pl"(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    pl: \["styczeń"/, /lang === "pl"\) return \{ (?:title|titel): "🗓️/, /lang === "pl"\) return \{ (?:title|titel): "💶/, /\["PL"\]\.indexOf\((?:land|country)\) >= 0\) return "pl"/, /MONTHS_PL_GEN/, /MONTHS_PL_LOC/],
    'pinn-family-birthdays.js': [/"tr", "pl"(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /pl: " i "/, /lang === "pl"\) return \{ (?:title|titel): "🎂 Dziś urodziny: "/, /lang === "pl"\) return \{ (?:title|titel): "🎂 Dziś urodziny mają/, /\["PL"\]\.indexOf\((?:land|country)\) >= 0\) return "pl"/],
    'pinn-pets.js': [/"tr", "pl"(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    pl: \{ feeder:/],
    'pinn-location.js': [/\n    pl: \{ at:/],
    'pinn-whereareyou.js': [/\n    pl: \{ home:/, /pl: "Ktoś"/, /lang === "pl"\) return \{ (?:title|titel): "📍 " \+ n \+ " pyta/, /lang === "pl"\) return \{ (?:title|titel): "📍 " \+ n \+ ": odpowiedź/],
    'pinn-packinglist.js': [/\n    pl: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    pl: \{ t: "⭐ Prośba/],
    'pinn-chat.js': [/"tr", "pl"(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    pl: \{ group:/],   // the country → language rule of the chat is pinn-pushtext.js langOfUser since add-on 2.0.0
    'pinn-pushtext.js': [/"tr", "pl"(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    pl: \{ keep:/, /PL_HOME/, /PL_MATE/, /plDet/],
    'pinn-setupwizard.js': [/"tr", "pl"(?:, "uk")?(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?, ""\]/],
  };
  Object.keys(hooksWithPolish).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Polish (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithPolish[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithPolish[name].length + ' Polish parts missing' : '';
    });
  });
  // The flat share rules for Polish must work without lookbehind (the pattern engine of PocketBase has none)
  test('pinn-pushtext.js: Polish flat share rules work (case endings, determiners, "w" -> "we")', () => {
    const src = read(path.join(HOOKS, 'pinn-pushtext.js'));
    const a = src.indexOf('function cap('), b = src.indexOf('function applyTerms');
    if (a < 0 || b < 0) return 'rules not found';
    let T;
    try { T = (new Function(src.slice(a, b) + ';return {TERMS, TERM_HINT};'))(); } catch (e) { return 'rules not runnable: ' + e.message; }
    const run = (s) => { const x = T.TERMS.pl; if (!T.TERM_HINT.test(s)) return s; const kept = []; s = s.replace(x.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; }); x.rules.forEach(q => { s = s.replace(q[0], q[1]); }); return s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]); };
    const cases = [
      ['Rodzina ma nowego członka rodziny.', 'Wspólne mieszkanie ma nowego współlokatora.'],
      ['Wszyscy członkowie rodziny w rodzinie.', 'Wszyscy współlokatorzy we wspólnym mieszkaniu.'],
      ['Dla całej rodziny: kalendarz rodzinny.', 'Dla całego wspólnego mieszkania: kalendarz wspólny.'],
      ['Każda rodzina ma lekarz rodzinny.', 'Każde wspólne mieszkanie ma lekarz rodzinny.'],
    ];
    for (const c of cases) { const got = run(c[0]); if (got !== c[1]) return 'got "' + got + '" instead of "' + c[1] + '"'; }
    return '';
  });
}

// Ukrainian (since 1.135.16): the same hooks must know "uk" (language list, country UA and the texts)
{
  const hooksWithUkrainian = {
    'pinn-outlook.js': [/"pl", "uk"(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    uk: \["січень"/, /lang === "uk"\) return \{ (?:title|titel): "🗓️/, /lang === "uk"\) return \{ (?:title|titel): "💶/, /\["UA"\]\.indexOf\((?:land|country)\) >= 0\) return "uk"/, /MONTHS_UK_GEN/, /MONTHS_UK_LOC/],
    'pinn-family-birthdays.js': [/"pl", "uk"(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /uk: " і "/, /lang === "uk"\) return \{ (?:title|titel): "🎂 Сьогодні день народження: " \+ n/, /lang === "uk"\) return \{ (?:title|titel): "🎂 Сьогодні день народження: " \+ names/, /\["UA"\]\.indexOf\((?:land|country)\) >= 0\) return "uk"/],
    'pinn-pets.js': [/"pl", "uk"(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    uk: \{ feeder:/],
    'pinn-location.js': [/\n    uk: \{ at:/],
    'pinn-whereareyou.js': [/\n    uk: \{ home:/, /uk: "Хтось"/, /lang === "uk"\) return \{ (?:title|titel): "📍 " \+ n \+ " питає/, /lang === "uk"\) return \{ (?:title|titel): "📍 " \+ n \+ ": відповідь/],
    'pinn-packinglist.js': [/\n    uk: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    uk: \{ t: "⭐ Запит/],
    'pinn-chat.js': [/"pl", "uk"(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    uk: \{ group:/],   // the country → language rule of the chat is pinn-pushtext.js langOfUser since add-on 2.0.0
    'pinn-pushtext.js': [/"pl", "uk"(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    uk: \{ keep:/, /UK_MATE/, /UK_FLAT/],
    'pinn-setupwizard.js': [/"pl", "uk"(?:, "cs")?(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?, ""\]/],
  };
  Object.keys(hooksWithUkrainian).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Ukrainian (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithUkrainian[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithUkrainian[name].length + ' Ukrainian parts missing' : '';
    });
  });
  // The flat share rules for Ukrainian must work without lookbehind (the pattern engine of PocketBase has none)
  test('pinn-pushtext.js: Ukrainian flat share rules work (case endings, locative, "з" -> "зі")', () => {
    const src = read(path.join(HOOKS, 'pinn-pushtext.js'));
    const a = src.indexOf('function cap('), b = src.indexOf('function applyTerms');
    if (a < 0 || b < 0) return 'rules not found';
    let T;
    try { T = (new Function(src.slice(a, b) + ';return {TERMS, TERM_HINT};'))(); } catch (e) { return 'rules not runnable: ' + e.message; }
    const run = (s) => { const x = T.TERMS.uk; if (!T.TERM_HINT.test(s)) return s; const kept = []; s = s.replace(x.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; }); x.rules.forEach(q => { s = s.replace(q[0], q[1]); }); return s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]); };
    const cases = [
      ['Сім’я має нового члена сім’ї.', 'Квартира має нового співмешканця.'],
      ['Усі члени сім’ї у сім’ї.', 'Усі співмешканці у квартирі.'],
      ['Для вашої сім’ї: сімейний календар.', 'Для вашої квартири: спільний календар.'],
      ['Разом з членами сім’ї.', 'Разом зі співмешканцями.'],
      ['Кожна сім’я має сімейний лікар.', 'Кожна квартира має сімейний лікар.'],
    ];
    for (const c of cases) { const got = run(c[0]); if (got !== c[1]) return 'got "' + got + '" instead of "' + c[1] + '"'; }
    return '';
  });
}

// Czech (since 1.155.0): the same hooks must know "cs" (language list, country CZ and the texts)
{
  const hooksWithCzech = {
    'pinn-outlook.js': [/"uk", "cs"(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    cs: \["leden"/, /lang === "cs"\) return \{ (?:title|titel): "🗓️/, /lang === "cs"\) return \{ (?:title|titel): "💶/, /\["CZ"\]\.indexOf\((?:land|country)\) >= 0\) return "cs"/, /MONTHS_CS_GEN/, /MONTHS_CS_LOC/],
    'pinn-family-birthdays.js': [/"uk", "cs"(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /cs: " a "/, /lang === "cs"\) return \{ (?:title|titel): "🎂 Dnes má narozeniny: " \+ n/, /lang === "cs"\) return \{ (?:title|titel): "🎂 Dnes mají narozeniny: " \+ names/, /\["CZ"\]\.indexOf\((?:land|country)\) >= 0\) return "cs"/],
    'pinn-pets.js': [/"uk", "cs"(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    cs: \{ feeder:/],
    'pinn-location.js': [/\n    cs: \{ at:/],
    'pinn-whereareyou.js': [/\n    cs: \{ home:/, /cs: "Někdo"/, /lang === "cs"\) return \{ (?:title|titel): "📍 " \+ n \+ " se ptá/, /lang === "cs"\) return \{ (?:title|titel): "📍 " \+ n \+ ": odpověď/],
    'pinn-packinglist.js': [/\n    cs: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    cs: \{ t: "⭐ Žádost/],
    'pinn-chat.js': [/"uk", "cs"(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    cs: \{ group:/],   // the country → language rule of the chat is pinn-pushtext.js langOfUser since add-on 2.0.0
    'pinn-pushtext.js': [/"uk", "cs"(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    cs: \{ keep:/, /CS_HOME/, /CS_MATE/],
    'pinn-setupwizard.js': [/"uk", "cs"(?:, "sv")?(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?, ""\]/],
  };
  Object.keys(hooksWithCzech).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Czech (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithCzech[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithCzech[name].length + ' Czech parts missing' : '';
    });
  });
  // The flat share rules for Czech must work without lookbehind (the pattern engine of PocketBase has none)
  test('pinn-pushtext.js: Czech flat share rules work (case endings, "v/s/z/k" + "e")', () => {
    const src = read(path.join(HOOKS, 'pinn-pushtext.js'));
    const a = src.indexOf('function cap('), b = src.indexOf('function applyTerms');
    if (a < 0 || b < 0) return 'rules not found';
    let T;
    try { T = (new Function(src.slice(a, b) + ';return {TERMS, TERM_HINT};'))(); } catch (e) { return 'rules not runnable: ' + e.message; }
    const run = (s) => { const x = T.TERMS.cs; if (!T.TERM_HINT.test(s)) return s; const kept = []; s = s.replace(x.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; }); x.rules.forEach(q => { s = s.replace(q[0], q[1]); }); return s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]); };
    const cases = [
      ['Rodina má nového člena rodiny.', 'Domácnost má nového spolubydlícího.'],
      ['Společný kalendář rodiny.', 'Společný kalendář domácnosti.'],
      ['Pro tvou rodinu: rodinný kalendář.', 'Pro tvou domácnost: společný kalendář.'],
      ['S členy rodiny.', 'Se spolubydlícími.'],
      ['Rodinný lékař a rodinné auto.', 'Rodinný lékař a rodinné auto.'],
    ];
    for (const c of cases) { const got = run(c[0]); if (got !== c[1]) return 'got "' + got + '" instead of "' + c[1] + '"'; }
    return '';
  });
}

// Swedish (since 1.156.0): the same hooks must know "sv" (language list, country SE and the texts)
{
  const hooksWithSwedish = {
    'pinn-outlook.js': [/"uk", "cs", "sv"(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    sv: \["januari"/, /lang === "sv"\) return \{ (?:title|titel): "🗓️/, /lang === "sv"\) return \{ (?:title|titel): "💶/, /\["SE", "AX"\]\.indexOf\((?:land|country)\) >= 0\) return "sv"/],
    'pinn-family-birthdays.js': [/"uk", "cs", "sv"(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /sv: " och "/, /lang === "sv"\) return \{ (?:title|titel): "🎂 " \+ n/, /lang === "sv"\) return \{ (?:title|titel): "🎂 Födelsedagar i dag: " \+ names/, /\["SE", "AX"\]\.indexOf\((?:land|country)\) >= 0\) return "sv"/],
    'pinn-pets.js': [/"uk", "cs", "sv"(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    sv: \{ feeder:/],
    'pinn-location.js': [/\n    sv: \{ at:/],
    'pinn-whereareyou.js': [/\n    sv: \{ home:/, /sv: "Någon"/, /lang === "sv"\) return \{ (?:title|titel): "📍 " \+ n \+ " frågar/, /lang === "sv"\) return \{ (?:title|titel): "📍 " \+ n \+ ": svar/],
    'pinn-packinglist.js': [/\n    sv: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    sv: \{ t: "⭐ Önskemål/],
    'pinn-chat.js': [/"uk", "cs", "sv"(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    sv: \{ group:/],   // the country → language rule of the chat is pinn-pushtext.js langOfUser since add-on 2.0.0
    'pinn-pushtext.js': [/"uk", "cs", "sv"(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    sv: \{ keep:/, /SV_END/, /SV_DET/],
    'pinn-setupwizard.js': [/"uk", "cs", "sv"(?:, "da")?(?:, "nb")?(?:, "fi")?(?:, "hu")?, ""\]/],
  };
  Object.keys(hooksWithSwedish).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Swedish (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithSwedish[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithSwedish[name].length + ' Swedish parts missing' : '';
    });
  });
  // The flat share rules for Swedish must work without lookbehind (the pattern engine of PocketBase has none)
  test('pinn-pushtext.js: Swedish flat share rules work (neuter forms, endings, compounds)', () => {
    const src = read(path.join(HOOKS, 'pinn-pushtext.js'));
    const a = src.indexOf('function cap('), b = src.indexOf('function applyTerms');
    if (a < 0 || b < 0) return 'rules not found';
    let T;
    try { T = (new Function(src.slice(a, b) + ';return {TERMS, TERM_HINT};'))(); } catch (e) { return 'rules not runnable: ' + e.message; }
    const run = (s) => { const x = T.TERMS.sv; if (!T.TERM_HINT.test(s)) return s; const kept = []; s = s.replace(x.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; }); x.rules.forEach(q => { s = s.replace(q[0], q[1]); }); return s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]); };
    const cases = [
      ['Familjen har en ny familjemedlem.', 'Hushållet har en ny medboende.'],
      ['Din familj ser kalendern.', 'Ditt hushåll ser kalendern.'],
      ['Det här är familjens kalender.', 'Det här är hushållets kalender.'],
      ['Den här familjen är ny.', 'Det här hushållet är ny.'],
      ['Familjekalender för alla familjer.', 'Hushållskalender för alla hushåll.'],
      ['Familjeläkare och familjebil.', 'Familjeläkare och familjebil.'],
    ];
    for (const c of cases) { const got = run(c[0]); if (got !== c[1]) return 'got "' + got + '" instead of "' + c[1] + '"'; }
    return '';
  });
}

// Danish (since 1.157.0): the same hooks must know "sv" (language list, country SE and the texts)
{
  const hooksWithDanish = {
    'pinn-outlook.js': [/"cs", "sv", "da"(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    da: \["januar"/, /lang === "da"\) return \{ (?:title|titel): "🗓️/, /lang === "da"\) return \{ (?:title|titel): "💶/, /\["DK", "GL", "FO"\]\.indexOf\((?:land|country)\) >= 0\) return "da"/],
    'pinn-family-birthdays.js': [/"cs", "sv", "da"(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /da: " og "/, /lang === "da"\) return \{ (?:title|titel): "🎂 " \+ n/, /lang === "da"\) return \{ (?:title|titel): "🎂 Fødselsdage i dag: " \+ names/, /\["DK", "GL", "FO"\]\.indexOf\((?:land|country)\) >= 0\) return "da"/],
    'pinn-pets.js': [/"cs", "sv", "da"(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    da: \{ feeder:/],
    'pinn-location.js': [/\n    da: \{ at:/],
    'pinn-whereareyou.js': [/\n    da: \{ home:/, /da: "Nogen"/, /lang === "da"\) return \{ (?:title|titel): "📍 " \+ n \+ " spørger/, /lang === "da"\) return \{ (?:title|titel): "📍 " \+ n \+ ": svar/],
    'pinn-packinglist.js': [/\n    da: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    da: \{ t: "⭐ Ønske/],
    'pinn-chat.js': [/"cs", "sv", "da"(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    da: \{ group:/],   // the country → language rule of the chat is pinn-pushtext.js langOfUser since add-on 2.0.0
    'pinn-pushtext.js': [/"cs", "sv", "da"(?:, "nb")?(?:, "fi")?(?:, "hu")?\]/, /\n    da: \{ keep:/, /DA_HOME/, /DA_MATE/, /DA_DET/],
    'pinn-setupwizard.js': [/"sv", "da"(?:, "nb")?(?:, "fi")?(?:, "hu")?, ""\]/],
  };
  Object.keys(hooksWithDanish).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Danish (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithDanish[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithDanish[name].length + ' Danish parts missing' : '';
    });
  });
  // The flat share rules for Swedish must work without lookbehind (the pattern engine of PocketBase has none)
  test('pinn-pushtext.js: Danish flat share rules work (neuter forms, endings, compounds)', () => {
    const src = read(path.join(HOOKS, 'pinn-pushtext.js'));
    const a = src.indexOf('function cap('), b = src.indexOf('function applyTerms');
    if (a < 0 || b < 0) return 'rules not found';
    let T;
    try { T = (new Function(src.slice(a, b) + ';return {TERMS, TERM_HINT};'))(); } catch (e) { return 'rules not runnable: ' + e.message; }
    const run = (s) => { const x = T.TERMS.da; if (!T.TERM_HINT.test(s)) return s; const kept = []; s = s.replace(x.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; }); x.rules.forEach(q => { s = s.replace(q[0], q[1]); }); return s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]); };
    const cases = [
      ['Familien har et nyt familiemedlem.', 'Husstanden har en ny bofælle.'],
      ['Din familie ser kalenderen.', 'Din husstand ser kalenderen.'],
      ['Det er familiens kalender.', 'Det er husstandens kalender.'],
      ['Det nye familiemedlem er klar.', 'Den nye bofælle er klar.'],
      ['Familiekalender for alle familier.', 'Husstandskalender for alle husstande.'],
      ['Familiemedlemmerne og familierne.', 'Bofællerne og husstandene.'],
      ['Familielæge og familiebil.', 'Familielæge og familiebil.'],
    ];
    for (const c of cases) { const got = run(c[0]); if (got !== c[1]) return 'got "' + got + '" instead of "' + c[1] + '"'; }
    return '';
  });
}

// Norwegian Bokmål (since 1.158.0): the same hooks must know "nb" (language list, countries NO/SJ and the texts)
{
  const hooksWithNorwegian = {
    'pinn-outlook.js': [/"sv", "da", "nb"(?:, "fi")?(?:, "hu")?\]/, /\n    nb: \["januar"/, /lang === "nb"\) return \{ (?:title|titel): "🗓️/, /lang === "nb"\) return \{ (?:title|titel): "💶/, /\["NO", "SJ"\]\.indexOf\((?:land|country)\) >= 0\) return "nb"/],
    'pinn-family-birthdays.js': [/"sv", "da", "nb"(?:, "fi")?(?:, "hu")?\]/, /nb: " og "/, /lang === "nb"\) return \{ (?:title|titel): "🎂 " \+ n/, /lang === "nb"\) return \{ (?:title|titel): "🎂 Bursdager i dag: " \+ names/, /\["NO", "SJ"\]\.indexOf\((?:land|country)\) >= 0\) return "nb"/],
    'pinn-pets.js': [/"sv", "da", "nb"(?:, "fi")?(?:, "hu")?\]/, /\n    nb: \{ feeder:/],
    'pinn-location.js': [/\n    nb: \{ at:/],
    'pinn-whereareyou.js': [/\n    nb: \{ home:/, /nb: "Noen"/, /lang === "nb"\) return \{ (?:title|titel): "📍 " \+ n \+ " spør/, /lang === "nb"\) return \{ (?:title|titel): "📍 " \+ n \+ ": svar/],
    'pinn-packinglist.js': [/\n    nb: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    nb: \{ t: "⭐ Ønske/],
    'pinn-chat.js': [/"sv", "da", "nb"(?:, "fi")?(?:, "hu")?\]/, /\n    nb: \{ group:/],   // the country → language rule of the chat is pinn-pushtext.js langOfUser since add-on 2.0.0
    'pinn-pushtext.js': [/"sv", "da", "nb"(?:, "fi")?(?:, "hu")?\]/, /\n    nb: \{ keep:/, /NB_HOME/, /NB_MATE/, /NB_DET/],
    'pinn-setupwizard.js': [/"da", "nb"(?:, "fi")?(?:, "hu")?, ""\]/],
  };
  Object.keys(hooksWithNorwegian).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Norwegian (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithNorwegian[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithNorwegian[name].length + ' Norwegian parts missing' : '';
    });
  });
  // The flat share rules for Norwegian must work without lookbehind (the pattern engine of PocketBase has none)
  test('pinn-pushtext.js: Norwegian flat share rules work (neuter forms, endings, compounds)', () => {
    const src = read(path.join(HOOKS, 'pinn-pushtext.js'));
    const a = src.indexOf('function cap('), b = src.indexOf('function applyTerms');
    if (a < 0 || b < 0) return 'rules not found';
    let T;
    try { T = (new Function(src.slice(a, b) + ';return {TERMS, TERM_HINT};'))(); } catch (e) { return 'rules not runnable: ' + e.message; }
    const run = (s) => { const x = T.TERMS.nb; if (!T.TERM_HINT.test(s)) return s; const kept = []; s = s.replace(x.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; }); x.rules.forEach(q => { s = s.replace(q[0], q[1]); }); return s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]); };
    const cases = [
      ['Familien har et nytt familiemedlem.', 'Husstanden har en ny bofelle.'],
      ['Din familie ser kalenderen.', 'Din husstand ser kalenderen.'],
      ['Det er familiens kalender.', 'Det er husstandens kalender.'],
      ['Det nye familiemedlemmet er klart.', 'Den nye bofellen er klart.'],
      ['Familiekalender for alle familier.', 'Husstandskalender for alle husstander.'],
      ['Familiemedlemmene og familiene.', 'Bofellene og husstandene.'],
      ['Familielege og familiebil.', 'Familielege og familiebil.'],
    ];
    for (const c of cases) { const got = run(c[0]); if (got !== c[1]) return 'got "' + got + '" instead of "' + c[1] + '"'; }
    return '';
  });
}

// Finnish (since 1.159.0): the same hooks must know "fi" (language list, country FI and the texts)
{
  const hooksWithFinnish = {
    'pinn-outlook.js': [/"da", "nb", "fi"(?:, "hu")?\]/, /\n    fi: \["tammikuu"/, /lang === "fi"\) return \{ (?:title|titel): "🗓️/, /lang === "fi"\) \{\n[^\n]*\n        return \{ (?:title|titel): "💶/, /\["FI"\]\.indexOf\((?:land|country)\) >= 0\) return "fi"/],
    'pinn-family-birthdays.js': [/"da", "nb", "fi"(?:, "hu")?\]/, /lang === "fi"\) return \{ (?:title|titel): "🎂 " \+ n/, /lang === "fi"\) return \{ (?:title|titel): "🎂 Tänään syntymäpäivää/, /\["FI"\]\.indexOf\((?:land|country)\) >= 0\) return "fi"/],
    'pinn-pets.js': [/"da", "nb", "fi"(?:, "hu")?\]/, /\n    fi: \{ feeder:/],
    'pinn-location.js': [/\n    fi: \{ at:/],
    'pinn-whereareyou.js': [/\n    fi: \{ home:/, /lang === "fi"\) return \{ (?:title|titel): "📍 " \+ n \+ " kysyy/, /lang === "fi"\) return \{ (?:title|titel): "📍 " \+ n \+ ": vastaus/],
    'pinn-packinglist.js': [/\n    fi: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    fi: \{ t: "⭐ Palkintotoive/],
    'pinn-chat.js': [/"da", "nb", "fi"(?:, "hu")?\]/, /\n    fi: \{ group:/],
    'pinn-pushtext.js': [/"da", "nb", "fi"(?:, "hu")?\]/, /\n    fi: \{ keep:/, /FI_HOME/, /FI_MATE/],
    'pinn-setupwizard.js': [/"da", "nb", "fi"(?:, "hu")?, ""\]/],
  };
  Object.keys(hooksWithFinnish).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Finnish (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithFinnish[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithFinnish[name].length + ' Finnish parts missing' : '';
    });
  });
  // The flat share rules for Finnish must work without lookbehind (the pattern engine of PocketBase has none)
  test('pinn-pushtext.js: Finnish flat share rules work (case endings, compounds, kept words)', () => {
    const src = read(path.join(HOOKS, 'pinn-pushtext.js'));
    const a = src.indexOf('function cap('), b = src.indexOf('function applyTerms');
    if (a < 0 || b < 0) return 'rules not found';
    let T;
    try { T = (new Function(src.slice(a, b) + ';return {TERMS, TERM_HINT};'))(); } catch (e) { return 'rules not runnable: ' + e.message; }
    const run = (s) => { const x = T.TERMS.fi; if (!T.TERM_HINT.test(s)) return s; const kept = []; s = s.replace(x.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; }); x.rules.forEach(q => { s = s.replace(q[0], q[1]); }); return s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]); };
    const cases = [
      ['Perhe on valmis.', 'Kotitalous on valmis.'],
      ['Perheen kalenteri.', 'Kotitalouden kalenteri.'],
      ['Perheessä on uusi perheenjäsen.', 'Kotitaloudessa on uusi asukas.'],
      ['Perhekalenteri kaikille perheille.', 'Kotitalouskalenteri kaikille kotitalouksille.'],
      ['Perhelääkäri ja perheauto.', 'Perhelääkäri ja perheauto.'],
    ];
    for (const c of cases) { const got = run(c[0]); if (got !== c[1]) return 'got "' + got + '" instead of "' + c[1] + '"'; }
    return '';
  });
}

// Hungarian (since 1.160.0): the same hooks must know "hu" (language list, country HU and the texts)
{
  const hooksWithHungarian = {
    'pinn-outlook.js': [/"da", "nb", "fi", "hu"\]/, /\n    hu: \["január"/, /lang === "hu"\) return \{ (?:title|titel): "🗓️/, /lang === "hu"\) \{\n[^\n]*\n[^\n]*return \{ (?:title|titel): "💶/, /\["HU"\]\.indexOf\((?:land|country)\) >= 0\) return "hu"/],
    'pinn-family-birthdays.js': [/"da", "nb", "fi", "hu"\]/, /lang === "hu"\) return \{ (?:title|titel): "🎂 " \+ n/, /lang === "hu"\) return \{ (?:title|titel): "🎂 Ma születésnapos/, /\["HU"\]\.indexOf\((?:land|country)\) >= 0\) return "hu"/],
    'pinn-pets.js': [/"da", "nb", "fi", "hu"\]/, /\n    hu: \{ feeder:/],
    'pinn-location.js': [/\n    hu: \{ at:/],
    'pinn-whereareyou.js': [/\n    hu: \{ home:/, /lang === "hu"\) return \{ (?:title|titel): "📍 " \+ n \+ " kérdezi/, /lang === "hu"\) return \{ (?:title|titel): "📍 " \+ n \+ ": válasz/],
    'pinn-packinglist.js': [/\n    hu: \{ (?:title|titel):/],
    'pinn-tasks.js': [/\n    hu: \{ t: "⭐ /],
    'pinn-chat.js': [/"da", "nb", "fi", "hu"\]/, /\n    hu: \{ group:/],
    'pinn-pushtext.js': [/"da", "nb", "fi", "hu"\]/, /\n    hu: \{ keep:/, /huRest/, /huMate/],
    'pinn-setupwizard.js': [/"da", "nb", "fi", "hu", ""\]/],
  };
  Object.keys(hooksWithHungarian).forEach(name => {
    if (!hookFile(name)) return;
    test(name + ' knows Hungarian (language list and texts)', () => {
      const src = read(hookFile(name));
      const missing = hooksWithHungarian[name].filter(re => !re.test(src)).length;
      return missing ? missing + ' of ' + hooksWithHungarian[name].length + ' Hungarian parts missing' : '';
    });
  });
  // The flat share rules for Hungarian must work without lookbehind (the pattern engine of PocketBase has none)
  test('pinn-pushtext.js: Hungarian flat share rules work (suffixes, compounds, kept words)', () => {
    const src = read(path.join(HOOKS, 'pinn-pushtext.js'));
    const a = src.indexOf('function cap('), b = src.indexOf('function applyTerms');
    if (a < 0 || b < 0) return 'rules not found';
    let T;
    try { T = (new Function(src.slice(a, b) + ';return {TERMS, TERM_HINT};'))(); } catch (e) { return 'rules not runnable: ' + e.message; }
    const run = (s) => { const x = T.TERMS.hu; if (!T.TERM_HINT.test(s)) return s; const kept = []; s = s.replace(x.keep, m => { kept.push(m); return '\u0001' + (kept.length - 1) + '\u0002'; }); x.rules.forEach(q => { s = s.replace(q[0], q[1]); }); return s.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]); };
    const cases = [
      ['A család kész.', 'A háztartás kész.'],
      ['A család naptára.', 'A háztartás naptára.'],
      ['A családban van egy új családtag.', 'A háztartásban van egy új lakótárs.'],
      ['Családi naptár minden családnak.', 'Háztartási naptár minden háztartásnak.'],
      ['Az új családtagot hozzáadtuk.', 'Az új lakótársat hozzáadtuk.'],
      ['A családtagok és a családok.', 'A lakótársak és a háztartások.'],
      ['Családod látja a naptárt.', 'Háztartásod látja a naptárt.'],
      ['Családorvos és családi autó.', 'Családorvos és családi autó.'],
    ];
    for (const c of cases) { const got = run(c[0]); if (got !== c[1]) return 'got "' + got + '" instead of "' + c[1] + '"'; }
    return '';
  });
}

r.info(tests + ' unit tests');


r.done();
