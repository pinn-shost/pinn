// pb_hooks/pinn-erweiterungen.js
// Add-ons (since 1.171.0): catalogue, installing, updating, switching on/off, deleting data, protection of existing installations.
// Not a *.pb.js file -> only pulled in via require() (erweiterungen.pb.js and the hooks of the add-ons).
//
// What an add-on is
//   An add-on is a set of files of its own (hooks, scripts, styles, texts) plus a manifest "addon.json". It changes no file of pinn.
//   Public add-ons live in the repository (folder addons/<id>/, list addons/katalog.json) and are released with a tag of their own,
//   addon-<id>-<version>. The server reads the list from GitHub and downloads the files of that tag one by one from
//   raw.githubusercontent.com; every file is checked against the SHA-256 checksum in the manifest, the manifest against the list.
//   Private add-ons (Business) are not in the list: their own installer puts the manifest into pb_hooks/erweiterungen/<id>.json.
//
// Where things live
//   pb_hooks/erweiterungen/<id>.json         manifest of every installed add-on (also written for add-ons found at the first start)
//   /pb_data/pinn_erweiterungen/zustand.json  on/off, "keep up to date", installed version per add-on (whole installation, all families)
//   /pb_data/pinn_erweiterungen/dateien/<id>/ copy of the downloaded files; the image (docker/entrypoint.sh) puts them back after a
//                                             new container, the normal setup keeps them anyway (pinn-setup.sh never removes unknown files)
//   /pb_data/pinn_erweiterungen/sicherungen/  automatic backup of the data of an add-on before it is deleted (JSON, can be restored)
//
// Switching off hides the add-on (the app no longer loads it, its hooks ask isOn() and stay quiet). Files and data stay.
// Deleting the data is a step of its own, only after a second confirmation, and always makes a backup first.
//
// Since 1.192.0 (interface version 12):
//   "requires": { "<add-on>": "<oldest version>" }  an add-on that builds on other add-ons. The load list puts the base first and
//       leaves the add-on out while a base is off, missing or too old. Switching on asks (code "abhaengig") and, confirmed with
//       "mit": true, installs/switches on the bases first; switching a base off asks (code "gebraucht") and switches the add-ons
//       built on it off as well. An update that needs a newer base updates the base first.
//   "permissions": ["tasks", …]  what the add-on may do through the interface of the core (pinnAddon.api / pinn-schnittstelle.js);
//       shown to the admin before switching it on.
//   Add-ons can be uploaded as a ZIP in Settings → Add-ons (installPrivate): same checks as a download. Since 1.192.1 also as an
//   update or repair of an installed add-on (zipPlan first), with a backup of the version before (restorePrevious).
//
// Protection of existing installations: at the very first start of this version every add-on that is already there (Baby, Business,
// installed with their own scripts before 1.171.0) is taken over switched on. Add-ons that leave the core later (CARVED below) are
// installed automatically for every installation that already ran a version that still had the function.

const DIR = "/pb_data/pinn_erweiterungen";
const F_STATE = DIR + "/zustand.json";
const F_RESTART = DIR + "/neustart";
const FILES_DIR = DIR + "/dateien";
const BACKUP_DIR = DIR + "/sicherungen";
const PUBLIC_DIR = "/pb_public";
const INDEX_HTML = PUBLIC_DIR + "/index.html";
const CATALOG_PATH = "addons/katalog.json";
const CATALOG_KEY = "pinnAddonCatalog";
const CATALOG_TTL = 6 * 3600 * 1000;
const BOOT_KEY = "pinnAddonBoot";
const MAX_FILE = 3 * 1024 * 1024;
const ID_RE = /^[a-z][a-z0-9]{1,23}$/;
const VER_RE = /^[0-9]+(\.[0-9]+){0,3}([-.][0-9A-Za-z.]{1,20})?$/;
const PERMS = ["tasks", "calendar", "shopping", "push", "smarthome", "network"];
const MAX_PRIVATE_TOTAL = 12 * 1024 * 1024;
const LANGS = ["de", "en", "fr", "es", "it", "pt", "zh", "ja", "ko", "ru", "nl", "tr", "pl", "uk", "cs", "sv", "da", "nb", "fi", "hu"];

// Add-ons that were part of the core until the given version ("since" = first core version without them). An installation that
// already ran an older version keeps them: pinn-setup.sh installs them from the same release folder (addons/<id>/), and if that did not
// happen (Docker image, a package without the folder), the server installs them from the catalogue (cron, every 2 minutes).
//   files        paths the function had in the core - the add-on may overwrite them (they were never files of the add-on before)
//   collections  collections the add-on creates itself from now on (left out of the check of schema step 1, pinn-schema.js)
// minVersion (since 1.183.0): the oldest version of the add-on that fits this core (e.g. styles that left the css of the core). An
// installed, switched-on add-on below it is fetched from GitHub like a pending install – also when its automatic updates are off.
const CARVED = [
    { id: "pinnwand", since: "1.172.0", files: ["pb_public/js/pinnwand.js", "pb_public/css/pinnwand.css", "pb_hooks/pinnwand.pb.js", "pb_hooks/pinn-pinnwand.js"],
        collections: ["pinnwand_bilder"] },
    { id: "chat", since: "1.172.0", minVersion: "1.0.1", files: ["pb_public/js/chat.js", "pb_public/js/chatmedien.js", "pb_public/js/chatstimme.js", "pb_public/js/chatextras.js",
        "pb_public/js/chatgruppen.js", "pb_public/css/chat.css", "pb_hooks/chat.pb.js", "pb_hooks/pinn-chat.js"], collections: [] },
    { id: "rueckblick", since: "1.172.0", files: [], collections: [] },
    { id: "sprache", since: "1.172.0", files: ["pb_public/js/sprachsteuerung.js", "pb_hooks/sprache.pb.js", "pb_hooks/pinn-sprache.js"],
        collections: ["sprache_zugaenge"] },
    // since 1.173.0: School & daycare (was part of js/familie.js) and Pets (js/familie.js + two hooks)
    { id: "schule", since: "1.173.0", minVersion: "1.0.1", files: [], collections: [] },
    { id: "haustiere", since: "1.173.0", minVersion: "1.0.1", files: ["pb_hooks/haustiere.pb.js", "pb_hooks/pinn-haustiere.js"], collections: [] },
    // since 1.174.0: Vehicles (js/fahrzeuge.js and js/kennzeichen.js; the data stays in the finance data of pinn.)
    { id: "fahrzeuge", since: "1.174.0", minVersion: "1.0.1", files: ["pb_public/js/fahrzeuge.js", "pb_public/js/kennzeichen.js"], collections: [] },
    // since 1.175.0: Location (js/familie.js, js/hinweise.js, js/wobistdu.js and four hooks; the SOS, the map tiles and the address
    // search stay in the core: pinn-sos.js, pinn-karte.js)
    { id: "ortung", since: "1.175.0", minVersion: "1.0.1", files: ["pb_public/js/wobistdu.js", "pb_hooks/ortung.pb.js", "pb_hooks/pinn-ortung.js",
        "pb_hooks/wobistdu.pb.js", "pb_hooks/pinn-wobistdu.js"], collections: ["ortung"] },
    // since 1.176.0: Lending and Date polls (one script and two hooks each; the data stays in the family data of pinn.)
    { id: "ausleihe", since: "1.176.0", files: ["pb_public/js/ausleihe.js", "pb_hooks/ausleihe.pb.js", "pb_hooks/pinn-ausleihe.js"], collections: [] },
    { id: "abstimmung", since: "1.176.0", minVersion: "1.0.1", files: ["pb_public/js/terminabstimmung.js", "pb_hooks/abstimmung.pb.js", "pb_hooks/pinn-abstimmung.js"],
        collections: [] },
    // since 1.177.0: the kids' page with stars & rewards (three scripts; the data of the members, pocket money and the
    // protection of "kids' page only" profiles stay in pinn.)
    { id: "kinder", since: "1.177.0", minVersion: "1.0.1", files: ["pb_public/js/kinderseite.js", "pb_public/js/kinderroutine.js", "pb_public/js/sterne.js"],
        collections: [] },
    // since 1.178.0: Health (the health page per person, its shortcuts and push reminders, collection "gesundheit"; the emergency
    // pass, the emergency numbers and the push texts stay in pinn.)
    { id: "gesundheit", since: "1.178.0", minVersion: "1.0.1", files: ["pb_public/js/gesundheit.js", "pb_public/css/gesundheit.css", "pb_hooks/gesundheit.pb.js",
        "pb_hooks/pinn-gesundheit.js"], collections: ["gesundheit"] },
    // since 1.179.0: Home (the page "Zuhause" with homes, defects, costs, meters, maintenance and garden; the data stays in the finance and
    // family data of pinn., home address, weather and the smart home connection stay in the core)
    { id: "zuhause", since: "1.179.0", files: ["pb_public/js/zuhause.js"], collections: [] },
    // since 1.180.0: Security (groups of Home Assistant devices: overview tile, bar of the family dashboard, Settings → Admin → Security,
    // evening check, collection "sicherheit"; the smart home connection and the push texts stay in pinn.)
    { id: "sicherheit", since: "1.180.0", files: ["pb_public/js/sicherheit.js", "pb_public/css/sicherheit.css", "pb_hooks/sicherheit.pb.js",
        "pb_hooks/pinn-sicherheit.js"], collections: ["sicherheit"] },
];
function carvedEntry(id) { return CARVED.find(c => c.id === id) || null; }
// Collections that left the core with an add-on (pinn-schema.js: not required by the check of schema step 1 any more)
function carvedCollections() {
    const out = [];
    CARVED.forEach(c => (c.collections || []).forEach(n => { if (out.indexOf(n) < 0) out.push(n); }));
    return out;
}

// Add-ons that were installed with their own scripts before 1.171.0. Found by a file, taken over at the first start.
// The manifest describes the files of the last version before the add-on interface (for the protection of existing files and
// for "delete data"); the new versions bring their own manifest.
const LEGACY = {
    baby: {
        id: "baby", version: "2.2.0", icon: "👶", privat: false, detect: "pb_hooks/sleep.pb.js", marker: "<!-- pinn-addon:sleep -->",
        name: { de: "Baby", en: "Baby", fr: "Bébé", es: "Bebé", it: "Bebè", pt: "Bebê", zh: "宝宝", ja: "ベビー", ko: "아기", ru: "Малыш", nl: "Baby", tr: "Bebek", pl: "Niemowlę", uk: "Малюк", cs: "Miminko", sv: "Bebis", da: "Baby", nb: "Baby", fi: "Vauva", hu: "Baba" },
        text: {
            de: "Schlaf mit Schlaffenstern, Stillen und Fläschchen, Windeln, Wachstum (WHO) – für Babys und Kleinkinder.",
            en: "Sleep with predicted nap windows, breastfeeding and bottles, diapers, growth (WHO) – for babies and toddlers.",
            fr: "Sommeil avec fenêtres de sieste prévues, allaitement et biberons, couches, croissance (OMS) – pour bébés et tout-petits.",
            es: "Sueño con ventanas de siesta previstas, lactancia y biberones, pañales, crecimiento (OMS) – para bebés y niños pequeños.",
            it: "Sonno con finestre del pisolino previste, allattamento e biberon, pannolini, crescita (OMS) – per neonati e bambini piccoli.",
            pt: "Sono com janelas de soneca previstas, amamentação e mamadeiras, fraldas, crescimento (OMS) – para bebês e crianças pequenas.",
            zh: "睡眠（预测小睡时段）、母乳与奶瓶喂养、尿布、生长曲线（WHO）——适合婴幼儿。",
            ja: "お昼寝の予測つき睡眠、授乳とミルク、おむつ、成長曲線（WHO）――赤ちゃんと幼児向け。",
            ko: "낮잠 시간 예측이 있는 수면, 모유·분유 수유, 기저귀, 성장(WHO) – 아기와 유아를 위해.",
            ru: "Сон с прогнозом окон для дневного сна, кормление грудью и из бутылочки, подгузники, рост (ВОЗ) – для малышей.",
            nl: "Slaap met voorspelde dutjesvensters, borst- en flesvoeding, luiers, groei (WHO) – voor baby's en peuters.",
            tr: "Tahmini uyku pencereli uyku, emzirme ve biberon, bez, büyüme (DSÖ) – bebekler ve küçük çocuklar için.",
            pl: "Sen z przewidywanymi oknami drzemek, karmienie piersią i butelką, pieluchy, wzrost (WHO) – dla niemowląt i maluchów.",
            uk: "Сон із прогнозом вікон для денного сну, годування груддю та з пляшечки, підгузки, ріст (ВООЗ) – для малюків.",
            cs: "Spánek s předpovědí oken pro zdřímnutí, kojení a lahve, pleny, růst (WHO) – pro miminka a batolata.",
            sv: "Sömn med förutsagda tuppluresfönster, amning och flaska, blöjor, tillväxt (WHO) – för bebisar och småbarn.",
            da: "Søvn med forventede lurvinduer, amning og flaske, bleer, vækst (WHO) – til babyer og småbørn.",
            nb: "Søvn med forventede hvilevinduer, amming og flaske, bleier, vekst (WHO) – for babyer og småbarn.",
            fi: "Uni ennustetuilla päiväuni-ikkunoilla, imetys ja pullo, vaipat, kasvu (WHO) – vauvoille ja taaperoille.",
            hu: "Alvás előre jelzett szunyókálási ablakokkal, szoptatás és cumisüveg, pelenkák, növekedés (WHO) – babáknak és kisgyerekeknek.",
        },
        client: { css: ["css/sleep.css"], js: ["js/sleep.js"], view: { id: "sleep", section: "sleepSection", icon: "👶", after: "familie", guests: true, kids: true }, links: ["pinnsleep"] },
        files: ["pb_hooks/sleep.pb.js", "pb_hooks/pinn-sleep.js", "pb_public/js/sleep.js", "pb_public/js/sleep-baby.js", "pb_public/js/sleep-who.js",
            "pb_public/css/sleep.css", "pb_public/i18n/sleep.de.js", "pb_public/i18n/sleep.en.js"],
        data: { collections: ["sleep_children", "sleep_logs", "baby_entries"], localStorage: ["pinn.sleep."] },
    },
    business: {
        id: "business", version: "1.20.0", icon: "🏢", privat: true, detect: "pb_hooks/business.pb.js", marker: "<!-- pinn-addon:business -->",
        name: { de: "Unternehmen", en: "Business", fr: "Entreprise", es: "Empresa", it: "Impresa", pt: "Empresa", zh: "企业", ja: "事業", ko: "사업", ru: "Бизнес", nl: "Onderneming", tr: "İşletme", pl: "Firma", uk: "Бізнес", cs: "Podnikání", sv: "Företag", da: "Virksomhed", nb: "Bedrift", fi: "Yritys", hu: "Vállalkozás" },
        text: {
            de: "Buchhaltung, Rechnungen, Lager und Verkäufe kleiner Unternehmen (privat, nicht im Katalog).",
            en: "Bookkeeping, invoices, stock and sales of small businesses (private, not in the catalogue).",
            fr: "Comptabilité, factures, stock et ventes de petites entreprises (privé, hors catalogue).",
            es: "Contabilidad, facturas, almacén y ventas de pequeñas empresas (privado, fuera del catálogo).",
            it: "Contabilità, fatture, magazzino e vendite di piccole imprese (privato, non nel catalogo).",
            pt: "Contabilidade, faturas, estoque e vendas de pequenas empresas (privado, fora do catálogo).",
            zh: "小型企业的记账、发票、库存与销售（私有，不在目录中）。",
            ja: "小規模事業の帳簿、請求書、在庫、販売（非公開、カタログ外）。",
            ko: "소규모 사업의 장부, 청구서, 재고, 판매(비공개, 카탈로그에 없음).",
            ru: "Учёт, счета, склад и продажи малого бизнеса (частное, не в каталоге).",
            nl: "Boekhouding, facturen, voorraad en verkoop van kleine ondernemingen (privé, niet in de catalogus).",
            tr: "Küçük işletmeler için muhasebe, faturalar, stok ve satışlar (özel, katalogda değil).",
            pl: "Księgowość, faktury, magazyn i sprzedaż małych firm (prywatne, poza katalogiem).",
            uk: "Облік, рахунки, склад і продажі малого бізнесу (приватне, не в каталозі).",
            cs: "Účetnictví, faktury, sklad a prodeje malých firem (soukromé, mimo katalog).",
            sv: "Bokföring, fakturor, lager och försäljning för små företag (privat, inte i katalogen).",
            da: "Bogføring, fakturaer, lager og salg for små virksomheder (privat, ikke i kataloget).",
            nb: "Regnskap, fakturaer, lager og salg for små bedrifter (privat, ikke i katalogen).",
            fi: "Pienyritysten kirjanpito, laskut, varasto ja myynti (yksityinen, ei luettelossa).",
            hu: "Kisvállalkozások könyvelése, számlái, raktára és eladásai (privát, nincs a katalógusban).",
        },
        client: { css: ["css/business.css"], js: ["js/business.js"], view: { id: "business", section: "businessSection", icon: "🏢", after: "dokumente", guests: false, kids: false }, links: [] },
        files: [],   // the whole list is in the manifest of the new version; the old installer kept its own list
        filePrefix: ["pb_hooks/business", "pb_hooks/pinn-business", "pb_public/js/business", "pb_public/css/business", "pb_public/i18n/business"],
        data: { collections: [], prefix: ["biz_"], localStorage: ["pinn.business."] },
    },
};

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function textOf(raw) {
    try { return require(`${__hooks}/calendar-sync.js`).bytesToText(raw); } catch (e) { /* continue */ }
    try { return toString(raw); } catch (e) { return String(raw || ""); }
}
function readText(path) { try { return textOf($os.readFile(path)); } catch (e) { return ""; } }
function readJson(path) { const t = readText(path); if (!t) return null; try { return JSON.parse(t); } catch (e) { return null; } }
function exists(path) { try { $os.stat(path); return true; } catch (e) { return false; } }
function mkdirs(path) { try { $os.mkdirAll(path, 0o755); } catch (e) { /* exists or no right */ } }
function dirOf(path) { const i = path.lastIndexOf("/"); return i > 0 ? path.slice(0, i) : "/"; }
function writeText(path, text, perm) { mkdirs(dirOf(path)); $os.writeFile(path, text, perm || 0o644); }
function writeJson(path, obj) { writeText(path, JSON.stringify(obj, null, 1), 0o600); }
function env(name) { try { return String($os.getenv(name) || "").trim(); } catch (e) { return ""; } }
function store() { try { return $app.store(); } catch (e) { return null; } }
function storeGet(key) { const s = store(); try { return s ? s.get(key) : null; } catch (e) { return null; } }
function storeSet(key, val) { const s = store(); try { if (s) s.set(key, val); } catch (e) { /* ignore */ } }
function sys() { return require(`${__hooks}/pinn-system.js`); }
function coreVersion() { try { return sys().installierteVersion() || ""; } catch (e) { return ""; } }
function cmp(a, b) { try { return sys().vergleiche(a, b); } catch (e) { return String(a) === String(b) ? 0 : (String(a) > String(b) ? 1 : -1); } }
function repo() {
    const r = env("PINN_REPO");
    return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r) ? r : "pinn-shost/pinn";
}
function branch() {
    const b = env("PINN_ADDON_BRANCH");
    return /^[A-Za-z0-9_.\/-]{1,60}$/.test(b) ? b : "main";
}
function fehler(code, text) { const e = new Error(text); e.pinnCode = code; return e; }
function sha256(text) { return String($security.sha256(String(text))).toLowerCase(); }
function nowIso() { return new Date().toISOString(); }
function stamp() {
    const d = new Date(), p = (n) => (n < 10 ? "0" : "") + n;
    return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + "-" + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds());
}
function hooksDir() { return String(__hooks); }
function manifestDir() { return hooksDir() + "/erweiterungen"; }
function manifestPath(id) { return manifestDir() + "/" + id + ".json"; }
// "pb_hooks/x.js" / "pb_public/js/x.js" -> path on the server
function livePath(rel) {
    if (rel.indexOf("pb_hooks/") === 0) return hooksDir() + "/" + rel.slice(9);
    if (rel.indexOf("pb_public/") === 0) return PUBLIC_DIR + "/" + rel.slice(10);
    return "";
}
// Only files of the add-on's own kind, never a sub folder of pb_hooks, never index.html
function allowedPath(rel) {
    rel = String(rel || "");
    if (rel.indexOf("..") >= 0 || rel.indexOf("//") >= 0) return false;
    if (/^pb_hooks\/[a-z0-9][a-z0-9._-]*\.js$/.test(rel)) return true;
    return /^pb_public\/(js|css|i18n|img)\/[a-z0-9][a-z0-9._-]*\.(js|css|json|svg)$/.test(rel);
}
function cleanLangMap(m, max) {
    const out = {};
    if (!m || typeof m !== "object") return out;
    LANGS.forEach(l => { if (typeof m[l] === "string" && m[l].trim()) out[l] = m[l].trim().slice(0, max || 300); });
    return out;
}

// ---------------------------------------------------------------------------------------------
// State (one file for the whole installation)
// ---------------------------------------------------------------------------------------------
function emptyState() { return { v: 1, seit: coreVersion() || "", angelegt: nowIso(), addons: {}, geloescht: {}, ausgegliedert: {} }; }
// Does this server already have families? (then it ran an older version, even if this is the first start with add-ons - e.g. an
// update from 1.170 straight to a version that carved functions out: they must stay)
function hasFamilies() {
    try { return $app.countRecords("familien") > 0; } catch (e) { return false; }
}
function readState() {
    const s = readJson(F_STATE);
    if (!s || typeof s !== "object" || !s.addons) return null;
    if (!s.geloescht || typeof s.geloescht !== "object") s.geloescht = {};
    if (!s.ausgegliedert || typeof s.ausgegliedert !== "object") s.ausgegliedert = {};
    return s;
}
function state() { return readState() || emptyState(); }
function saveState(s) { writeJson(F_STATE, s); storeSet("pinnAddonStateAt", Date.now()); }
// Is the add-on switched on? Called by the hooks of the add-ons (cheap: the file is small; unknown add-on = on, so a hook of an
// add-on that was installed by hand keeps working until somebody switches it off)
function isOn(id) {
    try {
        const s = readState();
        if (!s) return true;
        const a = s.addons[String(id || "")];
        return !a || a.an !== false;
    } catch (e) { return true; }
}

// ---------------------------------------------------------------------------------------------
// Manifests
// ---------------------------------------------------------------------------------------------
// "requires" of a manifest or the catalogue: { id: oldest version } (at most 10, never the add-on itself)
function cleanRequires(r, self) {
    const out = {};
    if (!r || typeof r !== "object" || Array.isArray(r)) return out;
    Object.keys(r).slice(0, 10).forEach(k => {
        if (!ID_RE.test(k) || k === self) return;
        const v = String(r[k] || "").trim().replace(/^v/, "");
        out[k] = VER_RE.test(v) ? v.slice(0, 30) : "";
    });
    return out;
}
function cleanPerms(p) { return (Array.isArray(p) ? p : []).map(String).filter((x, i, a) => PERMS.indexOf(x) >= 0 && a.indexOf(x) === i); }
function cleanManifest(m, id) {
    if (!m || typeof m !== "object" || m.id !== id || !ID_RE.test(id)) return null;
    const c = m.client && typeof m.client === "object" ? m.client : {};
    const v = c.view && typeof c.view === "object" ? c.view : null;
    const list = (x, re) => (Array.isArray(x) ? x : []).map(String).filter(s => re.test(s)).slice(0, 40);
    const out = {
        id: id, version: String(m.version || "").slice(0, 30), minCore: String(m.minCore || "").slice(0, 30), icon: String(m.icon || "🧩").slice(0, 8),
        privat: !!m.privat, name: cleanLangMap(m.name, 60), text: cleanLangMap(m.text, 300), marker: String(m.marker || "").slice(0, 80),
        client: {
            css: list(c.css, /^css\/[a-z0-9][a-z0-9._-]*\.css$/), js: list(c.js, /^js\/[a-z0-9][a-z0-9._-]*\.js$/),
            links: list(c.links, /^[a-z][a-z0-9_]{1,30}$/),
            i18n: list(c.i18n, /^[a-z][a-z0-9-]{1,30}$/),
            view: v && /^[a-z][a-z0-9_]{1,30}$/.test(String(v.id || "")) ? {
                id: String(v.id), section: /^[A-Za-z][A-Za-z0-9_-]{1,40}$/.test(String(v.section || "")) ? String(v.section) : "",
                icon: String(v.icon || m.icon || "🧩").slice(0, 8),
                after: /^[a-z][a-z0-9_]{1,30}(,[a-z][a-z0-9_]{1,30}){0,4}$/.test(String(v.after || "")) ? String(v.after) : "",
                // since 1.174.0: the menu entry goes right in front of this view of pinn. (older apps ignore it and use "after")
                before: /^[a-z][a-z0-9_]{1,30}(,[a-z][a-z0-9_]{1,30}){0,4}$/.test(String(v.before || "")) ? String(v.before) : "",
                guests: !!v.guests, kids: !!v.kids,
                // since 1.188.0: the page shows the calendar of pinn. with a bar of the add-on on top ("calendar page")
                calendar: !!v.calendar,
            } : null,
        },
        files: (Array.isArray(m.files) ? m.files : []).filter(f => f && allowedPath(f.path) && /^[0-9a-f]{64}$/.test(String(f.sha256 || "")))
            .map(f => ({ path: String(f.path), sha256: String(f.sha256) })).slice(0, 200),
        server: { module: m.server && /^pinn-[a-z0-9-]{1,40}\.js$/.test(String(m.server.module || "")) ? String(m.server.module) : "" },
        filePrefix: (Array.isArray(m.filePrefix) ? m.filePrefix : []).map(String).filter(p => /^pb_(hooks|public)\//.test(p)).slice(0, 20),
        data: {
            collections: list(m.data && m.data.collections, /^[a-z][a-z0-9_]{1,40}$/),
            prefix: list(m.data && m.data.prefix, /^[a-z][a-z0-9_]{1,20}_$/),
            areas: list(m.data && m.data.areas, /^[a-z][a-z0-9_]{1,30}$/),
            localStorage: list(m.data && m.data.localStorage, /^pinn\.[a-z0-9.]{1,40}$/),
        },
    };
    out.requires = cleanRequires(m.requires, id);
    out.permissions = cleanPerms(m.permissions);
    if (Array.isArray(m.legacyFiles)) out.legacyFiles = m.legacyFiles.map(String).filter(allowedPath).slice(0, 200);
    return out;
}
function readManifest(id) { return cleanManifest(readJson(manifestPath(id)), id); }
function installedIds() {
    let entries = [];
    try { entries = $os.readDir(manifestDir()); } catch (e) { return []; }
    const out = [];
    entries.forEach(en => {
        let n = "";
        try { n = String(en.name()); } catch (e) { n = ""; }
        const m = /^([a-z][a-z0-9]{1,23})\.json$/.exec(n);
        if (m) out.push(m[1]);
    });
    return out.sort();
}
function legacyManifest(id) {
    const L = LEGACY[id];
    if (!L) return null;
    return cleanManifest({ id: id, version: L.version, icon: L.icon, privat: L.privat, name: L.name, text: L.text, marker: L.marker, client: L.client,
        files: [], filePrefix: L.filePrefix || [], data: L.data, legacyFiles: L.files }, id);
}
// Files the add-on owns (for the protection of core files): the files of its manifest, the files of the old installer, the prefixes
function ownsPath(man, rel) {
    if (!man) return false;
    if ((man.files || []).some(f => f.path === rel)) return true;
    if ((man.legacyFiles || []).indexOf(rel) >= 0) return true;
    return (man.filePrefix || []).some(p => rel.indexOf(p) === 0);
}

// ---------------------------------------------------------------------------------------------
// First start: take over add-ons that are already there, install carved-out functions
// ---------------------------------------------------------------------------------------------
function ensureState() {
    let s = readState();
    const fresh = !s;
    if (!s) { s = emptyState(); if (hasFamilies()) s.seit = "0"; }
    let changed = fresh;
    Object.keys(LEGACY).forEach(id => {
        const L = LEGACY[id];
        const there = exists(livePath(L.detect));
        if (!there) return;
        if (!readManifest(id)) {
            try { writeJson(manifestPath(id), legacyManifest(id)); console.log("[Add-ons] \"" + id + "\" was installed by hand - taken over (switched on)."); } catch (e) { console.log("[Add-ons] Manifest for \"" + id + "\" could not be written: " + e.message); }
        }
        if (!s.addons[id]) { s.addons[id] = { an: true, auto: !L.privat, version: L.version, quelle: "bestand", am: nowIso() }; changed = true; }
    });
    // manifests of add-ons installed by their own installer (private ones) without an entry yet: switched on
    installedIds().forEach(id => {
        const m = readManifest(id);
        if (!m) return;
        // an add-on taken over from an old version that its own installer has since updated to the new interface
        if (s.addons[id] && s.addons[id].quelle === "bestand" && !m.legacyFiles) {
            s.addons[id].quelle = m.privat ? "lokal" : "katalog";
            s.addons[id].version = m.version;
            changed = true;
            return;
        }
        if (s.addons[id]) return;
        s.addons[id] = { an: true, auto: !m.privat, version: m.version, quelle: m.privat ? "lokal" : "katalog", am: nowIso() };
        changed = true;
    });
    // functions that left the core: whoever already had them keeps them
    CARVED.forEach(c => {
        if (s.ausgegliedert[c.id]) return;
        s.ausgegliedert[c.id] = nowIso();
        changed = true;
        if (s.seit && cmp(s.seit, c.since) < 0 && !s.addons[c.id]) s.addons[c.id] = { an: true, auto: true, version: "", quelle: "katalog", ausstehend: true, am: nowIso() };
    });
    if (changed) { try { saveState(s); } catch (e) { console.log("[Add-ons] State could not be saved: " + e.message); } }
    cleanMarkers(s);
    return s;
}
// New add-on versions are loaded by the app itself: the marker line an old installer put into index.html goes away.
// (Old versions that still add it are skipped by the app, js/erweiterungen.js, so nothing is loaded twice.)
function cleanMarkers(s) {
    let html = readText(INDEX_HTML);
    if (!html || html.indexOf("<!-- pinn-addon:") < 0) return 0;
    let n = 0;
    installedIds().forEach(id => {
        const a = s.addons[id];
        const m = readManifest(id);
        if (!m || !m.marker || (a && a.quelle === "bestand")) return;
        const at = html.indexOf(m.marker);
        if (at < 0) return;
        const end = html.indexOf("\n", at);
        html = html.slice(0, at) + (end >= 0 ? html.slice(end + 1) : "");
        n++;
    });
    if (n) { try { $os.writeFile(INDEX_HTML, html, 0o644); console.log("[Add-ons] " + n + " old loader line(s) removed from index.html."); } catch (e) { /* read-only */ } }
    return n;
}

// ---------------------------------------------------------------------------------------------
// Catalogue from GitHub
// ---------------------------------------------------------------------------------------------
function rawUrl(ref, path) { return "https://raw.githubusercontent.com/" + repo() + "/" + encodeURIComponent(ref).replace(/%2F/g, "/") + "/" + path; }
function fetchText(url) {
    let res;
    try { res = $http.send({ url: url, method: "GET", timeout: 20, headers: { "User-Agent": "pinn-addons", "Cache-Control": "no-cache" } }); } catch (e) { throw fehler("github", "GitHub ist gerade nicht erreichbar."); }
    if (res.statusCode === 404) throw fehler("fehlt", "Datei auf GitHub nicht gefunden: " + url);
    if (res.statusCode !== 200) throw fehler("github", "GitHub antwortet nicht (" + res.statusCode + ").");
    const t = textOf(res.body);
    if (t.length > MAX_FILE) throw fehler("gross", "Datei ist zu groß: " + url);
    return t;
}
function cleanCatalogEntry(x) {
    if (!x || !ID_RE.test(String(x.id || ""))) return null;
    const tag = String(x.tag || "addon-" + x.id + "-" + x.version);
    if (!/^addon-[a-z][a-z0-9]{1,23}-[0-9][0-9A-Za-z.-]{0,30}$/.test(tag)) return null;
    return { id: String(x.id), version: String(x.version || "").slice(0, 30), tag: tag, minCore: String(x.minCore || "").slice(0, 30), icon: String(x.icon || "🧩").slice(0, 8),
        name: cleanLangMap(x.name, 60), text: cleanLangMap(x.text, 300), sha256: /^[0-9a-f]{64}$/.test(String(x.sha256 || "")) ? String(x.sha256) : "",
        requires: cleanRequires(x.requires, String(x.id)), permissions: cleanPerms(x.permissions) };
}
function catalog(force) {
    const c = storeGet(CATALOG_KEY);
    if (!force && c && Date.now() - (c.at || 0) < CATALOG_TTL) return c;
    const out = { at: Date.now(), fehler: "", liste: [] };
    try {
        const k = JSON.parse(fetchText(rawUrl(branch(), CATALOG_PATH)));
        out.liste = (Array.isArray(k && k.addons) ? k.addons : []).map(cleanCatalogEntry).filter(Boolean);
    } catch (e) {
        out.fehler = e.pinnCode || "github";
        if (c && c.liste && c.liste.length) { out.liste = c.liste; out.alt = true; }
    }
    storeSet(CATALOG_KEY, out);
    return out;
}
function catalogEntry(id, force) { return (catalog(force).liste || []).find(x => x.id === id) || null; }

// ---------------------------------------------------------------------------------------------
// Add-ons that build on other add-ons (since 1.192.0)
// ---------------------------------------------------------------------------------------------
// What the add-on needs: from its manifest, otherwise (not installed yet) from the catalogue
function requiresOf(id) {
    const m = readManifest(id);
    if (m) return m.requires || {};
    const k = catalogEntry(id, false);
    return (k && k.requires) || {};
}
// State of one base: { id, min, installiert, an, version, katalog, ok }
function depState(dep, min, st) {
    const m = readManifest(dep);
    const a = (st || state()).addons[dep];
    const k = catalogEntry(dep, false);
    const on = !!m && !(a && a.an === false);
    const ver = m ? m.version : "";
    return { id: dep, min: min || "", installiert: !!m, an: on, version: ver, katalog: k ? k.version : "", name: (m && m.name) || (k && k.name) || {},
        ok: on && (!min || cmp(ver, min) >= 0) };
}
// Every base that is not ready, bases of bases first (a cycle is cut, the add-on itself never appears)
function missingDeps(id, seen) {
    seen = seen || {};
    seen[id] = true;
    const st = state();
    const out = [];
    const req = requiresOf(id);
    Object.keys(req).forEach(dep => {
        if (seen[dep]) return;
        missingDeps(dep, Object.assign({}, seen)).forEach(x => { if (!out.some(y => y.id === x.id)) out.push(x); });
        const d = depState(dep, req[dep], st);
        if (!d.ok && !out.some(y => y.id === dep)) out.push(d);
    });
    return out;
}
// Switched-on add-ons that build on id (directly or through another one), the farthest first
function dependents(id) {
    const st = state();
    const out = [];
    const walk = (base, depth) => {
        if (depth > 10) return;
        installedIds().forEach(x => {
            if (x === id || out.indexOf(x) >= 0) return;
            const a = st.addons[x];
            if (a && a.an === false) return;
            const m = readManifest(x);
            if (!m || !m.requires || !Object.prototype.hasOwnProperty.call(m.requires, base)) return;
            walk(x, depth + 1);
            if (out.indexOf(x) < 0) out.push(x);
        });
    };
    walk(id, 0);
    return out;
}
// The bases in the order they have to come up: the bases of each base first
function depChain(list) {
    const chain = [];
    list.forEach(d => {
        missingDeps(d.id).forEach(x => { if (!chain.some(y => y.id === x.id)) chain.push(x); });
        if (!chain.some(y => y.id === d.id)) chain.push(d);
    });
    return chain;
}
function depError(code, text, list) {
    const e = fehler(code, text);
    e.pinnListe = list;
    return e;
}
// Bring every missing base up: install (new or too old) or switch on. Returns true when a restart is needed.
function bringUpDeps(list) {
    let restartNeeded = false;
    list.forEach(d => {
        const k = catalogEntry(d.id, true);
        const tooOld = d.installiert && d.min && cmp(d.version, d.min) < 0;
        if (!d.installiert || tooOld) {
            if (!k) throw depError("basisFehlt", "Eine Grundlage fehlt im Katalog: " + d.id, [d]);
            if (d.min && cmp(k.version, d.min) < 0) throw depError("basisFehlt", "Die Grundlage gibt es noch nicht in der nötigen Version: " + d.id + " " + d.min, [d]);
            const r = install(d.id, { deps: true, mit: true });
            if (r && r.neustart) restartNeeded = true;
        } else {
            const st = state();
            st.addons[d.id] = Object.assign({ auto: true, version: d.version, quelle: "katalog" }, st.addons[d.id] || {}, { an: true, geaendert: nowIso() });
            delete st.addons[d.id].ausstehend;
            saveState(st);
        }
    });
    return restartNeeded;
}

// ---------------------------------------------------------------------------------------------
// Install / update
// ---------------------------------------------------------------------------------------------
// Downloads every file of a catalogue entry (checked), then writes them. Throws with pinnCode on any problem - then nothing was written.
function install(id, opts) {
    opts = opts || {};
    const entry = catalogEntry(id, true);
    if (!entry) throw fehler("unbekannt", "Dieses Add-on steht nicht im Katalog.");
    const core = coreVersion();
    if (entry.minCore && core && cmp(core, entry.minCore) < 0) throw fehler("core", "Für dieses Add-on muss pinn. erst auf " + entry.minCore + " aktualisiert werden.");
    const base = "addons/" + id + "/";
    const manText = fetchText(rawUrl(entry.tag, base + "addon.json"));
    if (entry.sha256 && sha256(manText) !== entry.sha256) throw fehler("pruefsumme", "Prüfsumme des Add-ons stimmt nicht.");
    let raw;
    try { raw = JSON.parse(manText); } catch (e) { throw fehler("manifest", "Beschreibung des Add-ons ist fehlerhaft."); }
    const man = cleanManifest(raw, id);
    if (!man || man.version !== entry.version) throw fehler("manifest", "Beschreibung des Add-ons passt nicht zum Katalog.");
    if (!man.files.length) throw fehler("manifest", "Das Add-on enthält keine Dateien.");
    // bases (since 1.192.0): a base that is only too old is updated first (it is switched on already); a missing or switched-off
    // base needs the confirmation of the admin (mit = true) – automatic updates leave the add-on as it is then
    let depRestart = false;
    const stNow = state();
    const missing = Object.keys(man.requires || {}).map(dep => depState(dep, man.requires[dep], stNow)).filter(d => !d.ok);
    if (missing.length) {
        const onlyOld = missing.every(d => d.an);
        if (!onlyOld && !opts.mit) throw depError("abhaengig", "Dieses Add-on braucht weitere Add-ons.", missing);
        depRestart = bringUpDeps(depChain(missing));
    }
    const prev = readManifest(id);
    const st = state();
    const others = installedIds().filter(x => x !== id).map(readManifest).filter(Boolean);
    const loaded = [];
    man.files.forEach(f => {
        const target = livePath(f.path);
        if (!target) throw fehler("pfad", "Unerlaubter Pfad: " + f.path);
        if (others.some(o => ownsPath(o, f.path))) throw fehler("pfad", "Die Datei gehört zu einem anderen Add-on: " + f.path);
        const carved = carvedEntry(id);
        const wasCore = !!(carved && (carved.files || []).indexOf(f.path) >= 0);
        if (exists(target) && !wasCore && !ownsPath(prev, f.path) && !ownsPath(legacyManifest(id), f.path)) throw fehler("pfad", "Die Datei gehört zu pinn. und wird nicht überschrieben: " + f.path);
        const text = fetchText(rawUrl(entry.tag, base + f.path));
        if (sha256(text) !== f.sha256) throw fehler("pruefsumme", "Prüfsumme stimmt nicht: " + f.path);
        loaded.push({ path: f.path, target: target, text: text });
    });
    // everything is there and checked: keep the installed version as the backup (since 1.192.1), then write
    if (prev && prev.version !== man.version) saveBackup(id, prev, (st.addons[id] || {}).quelle || "katalog");
    let hooksChanged = false;
    loaded.forEach(x => {
        const before = readText(x.target);
        if (before !== x.text) {
            if (x.path.indexOf("pb_hooks/") === 0) hooksChanged = true;
            writeText(x.target, x.text, 0o644);
        }
        try { writeText(FILES_DIR + "/" + id + "/" + x.path, x.text, 0o644); } catch (e) { /* copy for the image only */ }
    });
    // files of the old version that the new one no longer has: out of the way (kept in the copy folder "_alt")
    const keep = {};
    man.files.forEach(f => { keep[f.path] = true; });
    const oldFiles = (prev ? (prev.files || []).map(f => f.path).concat(prev.legacyFiles || []) : []);
    oldFiles.forEach(rel => {
        if (keep[rel] || !allowedPath(rel)) return;
        const p = livePath(rel);
        if (!exists(p)) return;
        try {
            writeText(FILES_DIR + "/_alt/" + id + "-" + stamp() + "/" + rel, readText(p), 0o644);
            $os.remove(p);
            if (rel.indexOf("pb_hooks/") === 0) hooksChanged = true;
        } catch (e) { /* stays */ }
        try { $os.remove(FILES_DIR + "/" + id + "/" + rel); } catch (e) { /* not there */ }
    });
    const manOut = Object.assign({}, man);
    delete manOut.legacyFiles;
    writeJson(manifestPath(id), manOut);
    try { writeJson(FILES_DIR + "/" + id + "/pb_hooks/erweiterungen/" + id + ".json", manOut); } catch (e) { /* copy for the image only */ }
    const before = st.addons[id] || {};
    st.addons[id] = { an: true, auto: before.auto !== undefined ? before.auto !== false : true, version: man.version, quelle: "katalog", am: nowIso() };
    saveState(st);
    cleanMarkers(st);
    console.log("[Add-ons] \"" + id + "\" " + man.version + " installed" + (opts.auto ? " (automatic update)" : "") + ".");
    if ((hooksChanged || depRestart) && !opts.deps) restart();
    return { ok: true, version: man.version, neustart: hooksChanged || depRestart };
}

// ---------------------------------------------------------------------------------------------
// Add-on from a ZIP (Settings → Add-ons, since 1.192.0). The app unpacks the ZIP and sends the manifest and the text files;
// the server checks them like a download (paths, size, files of pinn. and of other add-ons are never overwritten) and computes
// the checksums itself.
// Since 1.192.1 a ZIP can also update or repair an installed add-on:
//   zipPlan()   compares the ZIP with what is installed – kind "neu" | "update" | "reparatur" (same version) | "aelter", and how
//               many files are changed / new / dropped / unchanged (a damaged or missing file counts as changed). Nothing is written.
//   installPrivate()   writes it. A new add-on from a ZIP is private (never updated from GitHub). An add-on that came from GitHub
//               stays connected: its source stays "katalog", so a newer version on GitHub replaces the ZIP version as usual.
//   Before a different version is written, the installed one is kept as a backup (one per add-on, also for updates from GitHub):
//   restorePrevious() brings it back and keeps the replaced version as the new backup (switch back and forth). Data is never touched.
// ---------------------------------------------------------------------------------------------
const PREV_DIR = FILES_DIR + "/_vorher";
function zipPrepare(raw, files) {
    if (!raw || typeof raw !== "object") throw fehler("manifest", "Im ZIP fehlt die Datei addon.json.");
    const id = String(raw.id || "");
    if (!ID_RE.test(id)) throw fehler("manifest", "Die ID des Add-ons ist ungültig.");
    const prev = readManifest(id);
    // ids of former functions of pinn. only as an update of the installed add-on
    if (!prev && (carvedEntry(id) || LEGACY[id])) throw fehler("pfad", "Diese ID gehört zu einer Funktion von pinn.");
    const core = coreVersion();
    if (raw.minCore && core && cmp(core, String(raw.minCore)) < 0) throw fehler("core", "Für dieses Add-on muss pinn. erst auf " + raw.minCore + " aktualisiert werden.");
    const list = (Array.isArray(files) ? files : []).slice(0, 201);
    if (!list.length) throw fehler("manifest", "Das Add-on enthält keine Dateien.");
    if (list.length > 200) throw fehler("gross", "Das Add-on hat zu viele Dateien.");
    let total = 0;
    const seen = {};
    const loaded = list.map(f => {
        const rel = String((f && f.path) || "");
        const text = String((f && f.text) || "");
        if (!allowedPath(rel) || seen[rel]) throw fehler("pfad", "Unerlaubter Pfad: " + rel);
        seen[rel] = true;
        if (text.length > MAX_FILE) throw fehler("gross", "Datei ist zu groß: " + rel);
        total += text.length;
        return { path: rel, target: livePath(rel), text: text, sha256: sha256(text) };
    });
    if (total > MAX_PRIVATE_TOTAL) throw fehler("gross", "Das Add-on ist zu groß.");
    const st = state();
    const a = st.addons[id] || {};
    // came from GitHub and is still in the catalogue: stays connected (source "katalog" / "bestand")
    const linked = !!(prev && !prev.privat && (a.quelle === "katalog" || a.quelle === "bestand") && catalogEntry(id, false));
    const man = cleanManifest(Object.assign({}, raw, { privat: !linked, files: loaded.map(f => ({ path: f.path, sha256: f.sha256 })) }), id);
    if (!man) throw fehler("manifest", "Beschreibung des Add-ons ist fehlerhaft.");
    if (!man.version) throw fehler("manifest", "Im Manifest fehlt die Version.");
    const others = installedIds().filter(x => x !== id).map(readManifest).filter(Boolean);
    const carved = carvedEntry(id);
    loaded.forEach(f => {
        if (!f.target) throw fehler("pfad", "Unerlaubter Pfad: " + f.path);
        if (others.some(o => ownsPath(o, f.path))) throw fehler("pfad", "Die Datei gehört zu einem anderen Add-on: " + f.path);
        const wasCore = !!(carved && prev && (carved.files || []).indexOf(f.path) >= 0);
        if (exists(f.target) && !wasCore && !ownsPath(prev, f.path) && !ownsPath(legacyManifest(id), f.path)) throw fehler("pfad", "Die Datei gehört zu pinn. und wird nicht überschrieben: " + f.path);
    });
    return { id: id, man: man, prev: prev, loaded: loaded, seen: seen, linked: linked, state: a };
}
// What the ZIP would do – shown to the admin before anything is written
function zipPlan(raw, files) {
    const z = zipPrepare(raw, files);
    const prevFiles = {};
    ((z.prev && z.prev.files) || []).forEach(f => { prevFiles[f.path] = true; });
    const c = { geaendert: 0, neu: 0, weg: 0, gleich: 0 };
    let hooks = !z.prev && z.loaded.some(f => f.path.indexOf("pb_hooks/") === 0);
    z.loaded.forEach(f => {
        if (!prevFiles[f.path]) { c.neu++; if (f.path.indexOf("pb_hooks/") === 0) hooks = true; return; }
        if (readText(f.target) === f.text && exists(f.target)) c.gleich++;
        else { c.geaendert++; if (f.path.indexOf("pb_hooks/") === 0) hooks = true; }
    });
    Object.keys(prevFiles).forEach(rel => { if (!z.seen[rel] && exists(livePath(rel) || "")) { c.weg++; if (rel.indexOf("pb_hooks/") === 0) hooks = true; } });
    const art = !z.prev ? "neu" : cmp(z.man.version, z.prev.version) > 0 ? "update" : cmp(z.man.version, z.prev.version) < 0 ? "aelter" : "reparatur";
    return {
        ok: true, id: z.id, name: z.man.name, version: z.man.version, installiert: z.prev ? z.prev.version : "", art: art,
        github: z.linked, aenderung: c, neustart: hooks, permissions: z.man.permissions || [], vorher: prevInfo(z.id),
        fehlt: Object.keys(z.man.requires || {}).map(dep => depState(dep, z.man.requires[dep], state())).filter(d => !d.ok).map(d => d.id),
    };
}
function installPrivate(raw, files, opts) {
    opts = opts || {};
    const z = zipPrepare(raw, files);
    const id = z.id, man = z.man, prev = z.prev, loaded = z.loaded, seen = z.seen;
    const missing = Object.keys(man.requires || {}).map(dep => depState(dep, man.requires[dep], state())).filter(d => !d.ok);
    if (missing.length && !opts.mit) throw depError("abhaengig", "Dieses Add-on braucht weitere Add-ons.", missing);
    const depRestart = missing.length ? bringUpDeps(depChain(missing)) : false;
    // a different version replaces the installed one: keep that as the backup first (a repair keeps the existing backup)
    if (prev && prev.version !== man.version) saveBackup(id, prev, z.state.quelle || "");
    let hooksChanged = false;
    loaded.forEach(x => {
        if (readText(x.target) !== x.text || !exists(x.target)) {
            if (x.path.indexOf("pb_hooks/") === 0) hooksChanged = true;
            writeText(x.target, x.text, 0o644);
        }
        try { writeText(FILES_DIR + "/" + id + "/" + x.path, x.text, 0o644); } catch (e) { /* copy for the image only */ }
    });
    if (dropOldFiles(id, prev, seen)) hooksChanged = true;
    writeJson(manifestPath(id), man);
    try { writeJson(FILES_DIR + "/" + id + "/pb_hooks/erweiterungen/" + id + ".json", man); } catch (e) { /* copy for the image only */ }
    const st = state();
    const a = st.addons[id] || {};
    st.addons[id] = z.linked
        ? { an: true, auto: a.auto !== false, version: man.version, quelle: a.quelle, am: nowIso(), zip: true }
        : { an: true, auto: false, version: man.version, quelle: "lokal", am: nowIso() };
    saveState(st);
    console.log("[Add-ons] \"" + id + "\" " + man.version + " from a ZIP (" + loaded.length + " files" + (z.linked ? ", stays connected to GitHub" : ", private") + ").");
    const restartNeeded = depRestart || hooksChanged;
    if (restartNeeded) restart();
    return { ok: true, id: id, version: man.version, neustart: !!restartNeeded, github: z.linked };
}
// Files of the old version that the new one no longer has: out of the way (kept in the copy folder "_alt"). True = a hook went.
function dropOldFiles(id, prev, keep) {
    let hooks = false;
    ((prev && prev.files) || []).map(f => f.path).concat((prev && prev.legacyFiles) || []).forEach(rel => {
        if (keep[rel] || !allowedPath(rel)) return;
        const p = livePath(rel);
        if (!p || !exists(p)) return;
        try {
            writeText(FILES_DIR + "/_alt/" + id + "-" + stamp() + "/" + rel, readText(p), 0o644);
            $os.remove(p);
            if (rel.indexOf("pb_hooks/") === 0) hooks = true;
        } catch (e) { /* stays */ }
        try { $os.remove(FILES_DIR + "/" + id + "/" + rel); } catch (e) { /* not there */ }
    });
    return hooks;
}
// The backup of the version before: PREV_DIR/<id>/info.json { version, zeit, quelle, manifest } + dateien/<path>
function prevInfo(id) {
    const info = readJson(PREV_DIR + "/" + id + "/info.json");
    return info && info.version && info.manifest ? { version: String(info.version), zeit: String(info.zeit || "") } : null;
}
function snapshot(id, man) {
    return ((man && man.files) || []).map(f => {
        const p = livePath(f.path);
        return p && exists(p) ? { path: f.path, text: readText(p) } : null;
    }).filter(Boolean);
}
function writeBackup(id, man, quelle, files) {
    const old = readJson(PREV_DIR + "/" + id + "/info.json");
    ((old && old.manifest && old.manifest.files) || []).forEach(f => { try { $os.remove(PREV_DIR + "/" + id + "/dateien/" + f.path); } catch (e) { /* not there */ } });
    files.forEach(f => writeText(PREV_DIR + "/" + id + "/dateien/" + f.path, f.text, 0o644));
    writeJson(PREV_DIR + "/" + id + "/info.json", { version: man.version, zeit: nowIso(), quelle: quelle || "", manifest: man });
}
function saveBackup(id, man, quelle) {
    try { writeBackup(id, man, quelle, snapshot(id, man)); } catch (e) { console.log("[Add-ons] backup of \"" + id + "\" failed: " + e.message); }
}
// Back to the version before. The replaced version becomes the backup. Automatic updates of this add-on go off (otherwise the
// next check would bring the newer version straight back); the admin can switch them on again in the card.
function restorePrevious(id) {
    if (!ID_RE.test(String(id || ""))) throw fehler("unbekannt", "Unbekanntes Add-on.");
    const info = readJson(PREV_DIR + "/" + id + "/info.json");
    const cur = readManifest(id);
    if (!info || !info.manifest || !cur) throw fehler("keineSicherung", "Für dieses Add-on gibt es keine vorherige Version.");
    const man = cleanManifest(info.manifest, id);
    if (!man) throw fehler("keineSicherung", "Für dieses Add-on gibt es keine vorherige Version.");
    const core = coreVersion();
    if (man.minCore && core && cmp(core, man.minCore) < 0) throw fehler("core", "Für dieses Add-on muss pinn. erst auf " + man.minCore + " aktualisiert werden.");
    const others = installedIds().filter(x => x !== id).map(readManifest).filter(Boolean);
    const files = (man.files || []).map(f => {
        const p = livePath(f.path);
        if (!p) throw fehler("pfad", "Unerlaubter Pfad: " + f.path);
        if (others.some(o => ownsPath(o, f.path))) throw fehler("pfad", "Die Datei gehört zu einem anderen Add-on: " + f.path);
        if (exists(p) && !ownsPath(cur, f.path) && !ownsPath(man, f.path)) throw fehler("pfad", "Die Datei gehört zu pinn. und wird nicht überschrieben: " + f.path);
        const text = readText(PREV_DIR + "/" + id + "/dateien/" + f.path);
        if (!exists(PREV_DIR + "/" + id + "/dateien/" + f.path) || (f.sha256 && sha256(text) !== f.sha256)) throw fehler("pruefsumme", "Die Sicherung ist unvollständig: " + f.path);
        return { path: f.path, target: p, text: text };
    });
    const st = state();
    const a = st.addons[id] || {};
    const curFiles = snapshot(id, cur);
    let hooksChanged = false;
    const keep = {};
    files.forEach(x => {
        keep[x.path] = true;
        if (readText(x.target) !== x.text || !exists(x.target)) {
            if (x.path.indexOf("pb_hooks/") === 0) hooksChanged = true;
            writeText(x.target, x.text, 0o644);
        }
        try { writeText(FILES_DIR + "/" + id + "/" + x.path, x.text, 0o644); } catch (e) { /* copy for the image only */ }
    });
    if (dropOldFiles(id, cur, keep)) hooksChanged = true;
    writeJson(manifestPath(id), man);
    try { writeJson(FILES_DIR + "/" + id + "/pb_hooks/erweiterungen/" + id + ".json", man); } catch (e) { /* copy for the image only */ }
    try { writeBackup(id, cur, a.quelle || "", curFiles); } catch (e) { /* the restore itself worked */ }
    const quelle = info.quelle || a.quelle || "lokal";
    st.addons[id] = { an: a.an !== false, auto: false, version: man.version, quelle: quelle, am: nowIso() };
    saveState(st);
    console.log("[Add-ons] \"" + id + "\" back to " + man.version + " (backup; " + cur.version + " kept).");
    if (hooksChanged) restart();
    return { ok: true, id: id, version: man.version, vorher: cur.version, neustart: hooksChanged };
}

// ---------------------------------------------------------------------------------------------
// Restart of PocketBase (new hooks are only read at the start) - like the set-up wizard
// ---------------------------------------------------------------------------------------------
function restart() {
    try { writeText(F_RESTART, String(Date.now()), 0o600); } catch (e) { /* the cron job then drops out */ }
    try { const cmd = $os.cmd("sh", "-c", "sleep 3; kill -TERM 1"); cmd.start(); return true; } catch (e) {
        console.log("[Add-ons] Restart not possible right now (" + e.message + ") - done by the cron job.");
        return false;
    }
}
function markBoot() { storeSet(BOOT_KEY, Date.now()); }
function restartDue() {
    const t = Number(readText(F_RESTART).trim()) || 0;
    const boot = Number(storeGet(BOOT_KEY)) || 0;
    return t > 0 && Date.now() - t > 20000 && t > boot;
}
function restartDone() { try { if (exists(F_RESTART)) $os.remove(F_RESTART); } catch (e) { /* ignore */ } }
function restartPending() {
    const t = Number(readText(F_RESTART).trim()) || 0;
    const boot = Number(storeGet(BOOT_KEY)) || 0;
    return t > 0 && t > boot;
}

// ---------------------------------------------------------------------------------------------
// Data of an add-on: count, back up, delete, restore
// ---------------------------------------------------------------------------------------------
function findCol(name) { try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; } }
function dataCollections(man) {
    if (!man || !man.data) return [];
    const out = (man.data.collections || []).filter(n => !!findCol(n));
    const pre = man.data.prefix || [];
    if (pre.length) {
        let all = [];
        try { all = $app.findAllCollections(); } catch (e) { all = []; }
        all.forEach(c => {
            let n = "";
            try { n = String(c.name); } catch (e) { n = ""; }
            if (n && pre.some(p => n.indexOf(p) === 0) && out.indexOf(n) < 0) out.push(n);
        });
    }
    return out.sort();
}
function countData(man) {
    const out = { n: 0, teile: [] };
    dataCollections(man).forEach(name => {
        let n = 0;
        try { n = $app.countRecords(name); } catch (e) { n = 0; }
        if (n) { out.n += n; out.teile.push({ s: name, n: n }); }
    });
    // Since 1.192.2 only areas with content count: pinn-bereiche.js migrateFamily() creates every missing area again (empty)
    // at the next start of the app, so an empty container must not show up as "1 entry left" after deleting the data.
    (man && man.data && man.data.areas || []).forEach(area => {
        let n = 0;
        try {
            $app.findRecordsByFilter("familien_bereiche", "bereich = {:b}", "", 0, 0, { b: area }).forEach(r => { if (!areaEmpty(areaData(r))) n++; });
        } catch (e) { n = 0; }
        if (n) { out.n += n; out.teile.push({ s: "familien_bereiche:" + area, n: n }); }
    });
    return out;
}
// Content of an area record as a plain value (the JSON field may come back as bytes).
function areaData(rec) {
    let raw = null;
    try { raw = rec.get("data"); } catch (e) { return null; }
    try { return require(`${__hooks}/calendar-sync.js`).parseRecordData(raw); } catch (e) { /* continue */ }
    if (typeof raw === "string") { try { return JSON.parse(raw); } catch (e) { return null; } }
    return raw;
}
// Empty = nothing, "", [] or {} – also nested (an object whose keys are all empty). 0 and false are real values.
function areaEmpty(v, depth) {
    depth = depth || 0;
    if (v === undefined || v === null || v === "") return true;
    if (depth > 20) return false;
    if (Array.isArray(v)) return v.every(x => areaEmpty(x, depth + 1));
    if (typeof v === "object") return Object.keys(v).every(k => areaEmpty(v[k], depth + 1));
    return false;
}
function plain(rec) { try { return JSON.parse(JSON.stringify(rec)); } catch (e) { return null; } }
function backupList(id) {
    let entries = [];
    try { entries = $os.readDir(BACKUP_DIR); } catch (e) { return []; }
    const out = [];
    entries.forEach(en => {
        let n = "";
        try { n = String(en.name()); } catch (e) { n = ""; }
        const m = /^([a-z][a-z0-9]{1,23})-(\d{8}-\d{6})\.json$/.exec(n);
        if (!m || m[1] !== id) return;
        const head = readJson(BACKUP_DIR + "/" + n);
        out.push({ datei: n, zeit: head && head.zeit || "", n: head && head.anzahl || 0 });
    });
    return out.sort((a, b) => (a.datei < b.datei ? 1 : -1)).slice(0, 10);
}
// Writes every record of the add-on into one JSON file. Returns { datei, anzahl }. Files of file fields are not part of it.
function backup(id, man) {
    const out = { format: "pinn-addon-backup", v: 1, id: id, version: man && man.version || "", zeit: nowIso(), anzahl: 0, sammlungen: {}, bereiche: [] };
    dataCollections(man).forEach(name => {
        const rows = [];
        try { $app.findRecordsByFilter(name, "id != ''", "", 0, 0).forEach(r => { const p = plain(r); if (p) rows.push(p); }); } catch (e) { /* empty */ }
        out.sammlungen[name] = rows;
        out.anzahl += rows.length;
    });
    (man && man.data && man.data.areas || []).forEach(area => {
        try { $app.findRecordsByFilter("familien_bereiche", "bereich = {:b}", "", 0, 0, { b: area }).forEach(r => { const p = plain(r); if (p) { out.bereiche.push(p); out.anzahl++; } }); } catch (e) { /* none */ }
    });
    const name = id + "-" + stamp() + ".json";
    writeText(BACKUP_DIR + "/" + name, JSON.stringify(out), 0o600);
    return { datei: name, anzahl: out.anzahl };
}
function deleteData(id) {
    const man = readManifest(id) || legacyManifest(id);
    if (!man) throw fehler("unbekannt", "Unbekanntes Add-on.");
    const a = state().addons[id];
    if (a && a.an !== false) throw fehler("an", "Bitte das Add-on zuerst ausschalten.");
    const b = backup(id, man);
    let n = 0;
    dataCollections(man).forEach(name => {
        let rows = [];
        try { rows = $app.findRecordsByFilter(name, "id != ''", "", 0, 0); } catch (e) { rows = []; }
        rows.forEach(r => { try { $app.delete(r); n++; } catch (e) { console.log("[Add-ons] Could not delete a record of " + name + ": " + e.message); } });
    });
    (man.data && man.data.areas || []).forEach(area => {
        try { $app.findRecordsByFilter("familien_bereiche", "bereich = {:b}", "", 0, 0, { b: area }).forEach(r => { try { $app.delete(r); n++; } catch (e) { /* next */ } }); } catch (e) { /* none */ }
    });
    const st = state();
    st.geloescht[id] = Date.now();
    saveState(st);
    console.log("[Add-ons] Data of \"" + id + "\" deleted (" + n + " records), backup " + b.datei + ".");
    return { ok: true, geloescht: n, sicherung: b.datei };
}
function restoreData(id, datei) {
    if (!/^[a-z][a-z0-9]{1,23}-\d{8}-\d{6}\.json$/.test(String(datei || "")) || String(datei).indexOf(id + "-") !== 0) throw fehler("datei", "Unbekannte Sicherung.");
    const b = readJson(BACKUP_DIR + "/" + datei);
    if (!b || b.format !== "pinn-addon-backup" || b.id !== id) throw fehler("datei", "Die Sicherung ist fehlerhaft.");
    let n = 0, skip = 0;
    const put = (colName, row) => {
        const col = findCol(colName);
        if (!col || !row || !row.id) { skip++; return; }
        try { $app.findRecordById(colName, row.id); skip++; return; } catch (e) { /* not there: create */ }
        try {
            const rec = new Record(col);
            Object.keys(row).forEach(k => { if (["collectionId", "collectionName", "expand", "created", "updated"].indexOf(k) < 0) rec.set(k, row[k]); });
            $app.save(rec);
            n++;
        } catch (e) { skip++; }
    };
    Object.keys(b.sammlungen || {}).forEach(name => (b.sammlungen[name] || []).forEach(row => put(name, row)));
    (b.bereiche || []).forEach(row => put("familien_bereiche", row));
    const st = state();
    delete st.geloescht[id];
    saveState(st);
    console.log("[Add-ons] Data of \"" + id + "\" restored from " + datei + " (" + n + " records, " + skip + " skipped).");
    return { ok: true, wiederhergestellt: n, uebersprungen: skip };
}

// ---------------------------------------------------------------------------------------------
// Switches
// ---------------------------------------------------------------------------------------------
function setOn(id, on, opts) {
    opts = opts || {};
    if (!ID_RE.test(String(id || ""))) throw fehler("unbekannt", "Unbekanntes Add-on.");
    // since 1.192.0: bases first when switching on, add-ons built on it as well when switching off – only after a confirmation
    if (on) {
        const missing = missingDeps(id);
        if (missing.length && !opts.mit) throw depError("abhaengig", "Dieses Add-on braucht weitere Add-ons.", missing);
        if (missing.length) {
            const needRestart = bringUpDeps(missing);
            const r = readManifest(id) ? setOn(id, true, {}) : install(id, { mit: true, deps: true });
            const restartNow = needRestart || !!(r && r.neustart);
            if (restartNow) restart();
            return Object.assign({}, r, { neustart: restartNow, mit: missing.map(d => d.id) });
        }
    } else {
        const deps = dependents(id);
        if (deps.length && !opts.mit) throw depError("gebraucht", "Andere Add-ons bauen auf diesem Add-on auf.", deps.map(x => depState(x, "", state())));
        if (deps.length) {
            const st0 = state();
            deps.forEach(x => { st0.addons[x] = Object.assign({ auto: true, version: "", quelle: "katalog" }, st0.addons[x] || {}, { an: false, geaendert: nowIso() }); });
            saveState(st0);
        }
    }
    const st = state();
    const a = st.addons[id];
    if (on && !readManifest(id)) return install(id);     // not on the server yet: download it
    if (!a && !readManifest(id)) throw fehler("unbekannt", "Unbekanntes Add-on.");
    st.addons[id] = Object.assign({ auto: true, version: "", quelle: "katalog" }, a || {}, { an: !!on, geaendert: nowIso() });
    if (on) delete st.addons[id].ausstehend;
    saveState(st);
    return { ok: true, an: !!on };
}
function setAuto(id, on) {
    const st = state();
    if (!st.addons[id]) throw fehler("unbekannt", "Das Add-on ist nicht installiert.");
    st.addons[id].auto = !!on;
    saveState(st);
    return { ok: true, auto: !!on };
}

// ---------------------------------------------------------------------------------------------
// Server modules of add-ons (since 1.172.0)
// ---------------------------------------------------------------------------------------------
// An add-on can name one module of its own in the manifest (server.module, e.g. "pinn-chat.js"). The core calls it at a few places
// by agreed function names, never a file of an add-on by its name:
//   afterAreaSave(area, familyId, saved, actorUserId)   after a data area of the add-on (data.areas) was saved
//   bellAfterSave(oldData, newData, ctx)                  entries for the bell from a saved family state (pinn-hinweise.js)
//   unreadCountsForFamily(familyId, profileIds)           numbers for the family dashboard (pinn-dashboard.js, add-on "chat")
//   outlookPush(lang, art, key)                           text of an outlook push (pinn-ausblick.js, add-on "rueckblick")
// serverModule(id) returns the module only while the add-on is installed and switched on (opts.evenOff: also when switched off).
function serverModule(id, opts) {
    try {
        const m = readManifest(String(id || ""));
        if (!m || !m.server || !m.server.module) return null;
        if (!(opts && opts.evenOff) && !isOn(id)) return null;
        if (!exists(hooksDir() + "/" + m.server.module)) return null;
        return require(hooksDir() + "/" + m.server.module);
    } catch (e) { return null; }
}
// All modules of switched-on add-ons: [{ id, mod, man }]
function modules() {
    const out = [];
    installedIds().forEach(id => {
        const mod = serverModule(id);
        if (mod) out.push({ id: id, mod: mod, man: readManifest(id) });
    });
    return out;
}
// A data area was saved (pinn-bereiche.js): the add-on that owns the area gets it
function areaSaved(area, familyId, saved, actorUserId) {
    modules().forEach(x => {
        if (!x.man || !x.man.data || (x.man.data.areas || []).indexOf(area) < 0 || typeof x.mod.afterAreaSave !== "function") return;
        try { x.mod.afterAreaSave(area, familyId, saved, actorUserId); } catch (e) { console.log("[Add-ons] " + x.id + ": after saving \"" + area + "\" failed: " + e.message); }
    });
}
// Is the add-on installed and switched on? (installed = its manifest is there)
function active(id) { return !!readManifest(String(id || "")) && isOn(id); }

// ---------------------------------------------------------------------------------------------
// What the app needs
// ---------------------------------------------------------------------------------------------
// Load list for every device (no sign-in needed: only names, versions and file names of the switched-on add-ons)
function loadList() {
    const st = state();
    const core = coreVersion();
    // deleted data: the devices remove what the add-on kept on them (localStorage keys of the manifest)
    const geloescht = {};
    Object.keys(st.geloescht || {}).forEach(id => {
        const m = readManifest(id) || legacyManifest(id);
        geloescht[id] = { t: Number(st.geloescht[id]) || 0, ls: (m && m.data && m.data.localStorage) || [] };
    });
    const out = { core: core, liste: [], geloescht: geloescht };
    // candidates: switched on, manifest fine, core new enough
    const cand = {};
    installedIds().forEach(id => {
        const a = st.addons[id];
        if (a && a.an === false) return;
        const m = readManifest(id);
        if (!m || !m.client) return;
        if (m.minCore && core && cmp(core, m.minCore) < 0) return;
        cand[id] = { m: m, a: a };
    });
    // since 1.192.0: an add-on only comes with all its bases (on, new enough) – and after them, so their scripts are there first
    const placed = {};
    const place = (id, path) => {
        if (placed[id] !== undefined) return placed[id];
        if (!cand[id] || path.indexOf(id) >= 0) return false;
        const req = cand[id].m.requires || {};
        const ok = Object.keys(req).every(dep => place(dep, path.concat(id)) && (!req[dep] || cmp(cand[dep].m.version, req[dep]) >= 0));
        placed[id] = ok;
        if (!ok) return false;
        const m = cand[id].m, a = cand[id].a;
        const legacy = !!(a && a.quelle === "bestand" && m.legacyFiles);
        out.liste.push({ id: id, version: m.version, icon: m.icon, name: m.name, client: m.client, data: { localStorage: m.data.localStorage || [] }, alt: legacy,
            requires: m.requires || {}, permissions: m.permissions || [] });
        return true;
    };
    Object.keys(cand).sort().forEach(id => place(id, []));
    return out;
}
// Everything the card "Settings → Add-ons" shows (admins)
function overview(e, force) {
    const st = state();
    const core = coreVersion();
    const kat = catalog(!!force);
    const ids = {};
    (kat.liste || []).forEach(x => { ids[x.id] = true; });
    installedIds().forEach(id => { ids[id] = true; });
    Object.keys(st.addons).forEach(id => { if (readManifest(id) || (kat.liste || []).some(x => x.id === id)) ids[id] = true; });
    const liste = Object.keys(ids).sort().map(id => {
        const k = (kat.liste || []).find(x => x.id === id) || null;
        const m = readManifest(id);
        const a = st.addons[id] || null;
        const installed = !!m;
        const ver = m ? m.version : "";
        const neu = installed && k && ver && cmp(k.version, ver) > 0 ? k.version : "";
        const daten = countData(m || legacyManifest(id) || (k ? { data: {} } : null));
        return {
            id: id, icon: (m && m.icon) || (k && k.icon) || "🧩", name: (k && Object.keys(k.name).length ? k.name : (m && m.name)) || {}, text: (k && Object.keys(k.text).length ? k.text : (m && m.text)) || {},
            version: ver, katalog: k ? k.version : "", neu: neu, minCore: (k && k.minCore) || (m && m.minCore) || "",
            zuAlt: !!(k && k.minCore && core && cmp(core, k.minCore) < 0 && !installed),
            installiert: installed, an: installed && !(a && a.an === false), auto: !!(a && a.auto !== false), quelle: (a && a.quelle) || (k ? "katalog" : "lokal"),
            privat: !!(m && m.privat) || !k, alt: !!(a && a.quelle === "bestand"), ausstehend: !!(a && a.ausstehend),
            daten: daten, sicherungen: backupList(id), vorher: installed ? prevInfo(id) : null,
            requires: (m && m.requires) || (k && k.requires) || {}, permissions: (m && m.permissions) || (k && k.permissions) || [],
            fehlt: missingDeps(id).map(d => d.id), fuer: installed ? dependents(id) : [],
        };
    });
    return { core: core, betrieb: env("PINN_BETRIEB") || "", katalog: { fehler: kat.fehler || "", alt: !!kat.alt, at: kat.at || 0 }, liste: liste, neustart: restartPending() };
}

// ---------------------------------------------------------------------------------------------
// Cron (every 2 minutes): pending installs (carved-out functions) and automatic updates (once a day, at night)
// ---------------------------------------------------------------------------------------------
function cron() {
    const st = readState();
    if (!st) return 0;
    let n = 0;
    // pending installs (functions that left the core): right after the start, then at most every 10 minutes per add-on
    const pending = Object.keys(st.addons).filter(id => st.addons[id].ausstehend && st.addons[id].an !== false);
    pending.forEach(id => {
        const key = "pinnAddonTry:" + id;
        const last = Number(storeGet(key)) || 0;
        if (Date.now() - last < 10 * 60000) return;
        storeSet(key, Date.now());
        try { install(id, { auto: true }); n++; } catch (e) { console.log("[Add-ons] \"" + id + "\" could not be installed yet: " + e.message); }
    });
    // add-ons that this core needs in a newer version (minVersion in CARVED)
    CARVED.forEach(c => {
        if (!c.minVersion || pending.indexOf(c.id) >= 0) return;
        const a = st.addons[c.id];
        if (!a || a.an === false || a.quelle === "lokal") return;
        const m = readManifest(c.id);
        if (!m || cmp(m.version, c.minVersion) >= 0) return;
        const key = "pinnAddonTry:" + c.id;
        const last = Number(storeGet(key)) || 0;
        if (Date.now() - last < 10 * 60000) return;
        storeSet(key, Date.now());
        try { install(c.id, { auto: true }); n++; } catch (e) { console.log("[Add-ons] \"" + c.id + "\" " + m.version + " is too old for this pinn. (needs " + c.minVersion + "), update failed: " + e.message); }
    });
    const h = new Date().getHours();
    const today = new Date().toISOString().slice(0, 10);
    if (h >= 3 && h < 6 && storeGet("pinnAddonAutoDay") !== today) {
        storeSet("pinnAddonAutoDay", today);
        let kat = null;
        try { kat = catalog(true); } catch (e) { kat = null; }
        (kat && kat.liste || []).forEach(k => {
            const a = st.addons[k.id];
            const m = readManifest(k.id);
            if (!a || a.an === false || a.auto === false || !m || a.quelle === "lokal") return;
            if (!(cmp(k.version, m.version) > 0)) return;
            try { install(k.id, { auto: true }); n++; } catch (e) { console.log("[Add-ons] Automatic update of \"" + k.id + "\" failed: " + e.message); }
        });
    }
    return n;
}

module.exports = {
    isOn, active, serverModule, modules, installPrivate, zipPlan, restorePrevious, prevInfo, missingDeps, dependents, PERMS, areaSaved, carvedCollections, ensureState, cleanMarkers, catalog, install, setOn, setAuto, deleteData, restoreData, backup, countData, areaEmpty, loadList, overview, cron,
    restartDue, restartDone, restartPending, markBoot, readManifest, legacyManifest, installedIds, allowedPath, cleanManifest, sha256,
    LEGACY, CARVED, LANGS,
};
