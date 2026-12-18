// pb_hooks/pinn-packinglist.js
// Not a *.pb.js -> NOT loaded automatically as a hook, only included via require() (packinglist.pb.js).
//
// Offer a packing list in good time (1.62): appointments in the family calendar that sound like a trip
// ("Urlaub", "Dienstreise", "Kurztrip", "vacation", "business trip", "vacances", "voyage", "vacaciones",
// "viaje" …) and start within the next 14 days get ONE push per event – shown under the 🔔 bell as well.
// Tapping it opens a new packing list with name and period of the appointment already filled in
// (link /?packingList=1&title=…&from=…&until=…&place=…; until 2.0.0 /?packliste=1&titel=…&von=…&bis=…&ort=…).
// Nothing is sent if the family already has a packing list for that time.
//
// Gentle: each family is checked once a day (first run from 09:00, until 20:00). Markers in
// pb_data/pinn_packinglist.json (until 2.0.0 pinn_packliste.json – taken over once) – sent events are kept 60 days, so nothing comes twice.
// Recipients: all profiles of the family except guests, the main admin and children with parental
// controls; appointments of a private calendar only reach their owner.
// Time: since 1.150.3 the day and the hour follow the clock of the family (pinn-time.js: time zone of a family admin).

const STATUS_FILE = "/pb_data/pinn_packinglist.json";
const STATUS_FORMER = "/pb_data/pinn_packliste.json";
const LEAD_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

module.exports = { runCron, travelKind };

// ---------------------------------------------------------------------------------------------
// Time (clock of the family, pinn-time.js)
// ---------------------------------------------------------------------------------------------
function wallNow(clock) { return require(`${__hooks}/pinn-time.js`).wallOf(clock); }
function utcOf(iso) { const p = iso.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }
function addDays(iso, n) { return new Date(utcOf(iso) + n * DAY_MS).toISOString().slice(0, 10); }
function diffDays(a, b) { return Math.round((utcOf(b) - utcOf(a)) / DAY_MS); }
function isIso(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); }

// ---------------------------------------------------------------------------------------------
// Does the title sound like a trip? "" = no, otherwise "urlaub" | "geschaeftsreise"
// ---------------------------------------------------------------------------------------------
const TRAVEL_WORDS = ["kurztrip", "städtetrip", "staedtetrip", "wochenendtrip", "klassenfahrt", "kreuzfahrt", "roadtrip",
    "vacation", "vacations", "holiday", "holidays", "trip", "travel", "journey", "cruise",
    "vacances", "voyage", "séjour", "sejour", "congés", "conges", "croisière", "croisiere",
    "vacaciones", "viaje", "escapada", "crucero"];
const NOT_TRAVEL = ["preise", "preisen", "kreise", "kreisen", "greise", "reisebüro", "reisekosten", "reisekostenabrechnung"];
function travelKind(title) {
    const t = " " + String(title || "").toLowerCase() + " ";
    if (/(bank holiday|public holiday|feiertag|urlaubsantrag|urlaubsplanung)/.test(t)) return "";
    if (/(dienstreise|geschäftsreise|geschaeftsreise|business trip|viaje de negocios|déplacement|deplacement|voyage d'affaires)/.test(t)) return "geschaeftsreise";
    const words = t.match(/[a-zäöüßéèêàâçñáíóúû]+/g) || [];
    const hit = words.some(w => NOT_TRAVEL.indexOf(w) < 0 && (w.indexOf("urlaub") >= 0 || /reisen?$/.test(w) || TRAVEL_WORDS.indexOf(w) >= 0));
    if (hit || /ferien (in|auf|am|an|bei|im)\b/.test(t)) return "urlaub";
    return "";
}

// ---------------------------------------------------------------------------------------------
// Calendar of a family (shared file + own calendars) – only what is needed here
// ---------------------------------------------------------------------------------------------
function icsDate(value) {
    const m = String(value || "").trim().match(/^(\d{4})(\d{2})(\d{2})(T(\d{2})(\d{2}))?/);
    if (!m) return null;
    return { iso: m[1] + "-" + m[2] + "-" + m[3], allDay: !m[4] };
}
function unescapeIcs(s) { return String(s || "").replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim(); }
function loadEvents(familyId) {
    const cs = require(`${__hooks}/calendar-sync.js`);
    let text = "";
    try { text = cs.readCalendarText(familyId) || ""; } catch (e) { text = ""; }
    try { text += "\n" + require(`${__hooks}/pinn-calendars.js`).icsAllForFamily(familyId); } catch (e) { /* no own calendars */ }
    const blocks = String(text).replace(/\r?\n[ \t]/g, "").match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
    const out = [];
    blocks.forEach(b => {
        const ev = {};
        let alarm = false;
        b.split(/\r?\n/).forEach(line => {
            if (/^BEGIN:VALARM/.test(line)) { alarm = true; return; }
            if (/^END:VALARM/.test(line)) { alarm = false; return; }
            if (alarm) return;
            const c = line.indexOf(":");
            if (c < 1) return;
            const head = line.slice(0, c), value = line.slice(c + 1);
            const name = head.split(";")[0].toUpperCase();
            if (name === "SUMMARY") ev.title = unescapeIcs(value);
            else if (name === "LOCATION") ev.location = unescapeIcs(value);
            else if (name === "UID") ev.uid = value.trim();
            else if (name === "DTSTART") ev.start = icsDate(value);
            else if (name === "DTEND") ev.end = icsDate(value);
            else if (name === "STATUS") ev.status = value.trim().toUpperCase();
            else if (name === "RECURRENCE-ID") ev.recurrence = true;
            else if (name === "X-PINN-OWNER") ev.owner = value.trim();
        });
        if (!ev.title || !ev.start || ev.status === "CANCELLED") return;
        let to = ev.start.iso;
        if (ev.end && ev.end.iso > ev.start.iso) to = ev.end.allDay ? addDays(ev.end.iso, -1) : ev.end.iso;
        out.push({ uid: ev.uid || "", title: ev.title, location: ev.location || "", from: ev.start.iso, to: to < ev.start.iso ? ev.start.iso : to, owner: ev.owner || "" });
    });
    return out;
}

// ---------------------------------------------------------------------------------------------
// Texts (language of the profile)
// ---------------------------------------------------------------------------------------------
const T = {
    de: { title: "🧳 Packliste für „{t}“?", heute: "Heute geht's los", morgen: "Morgen geht's los", tage: "In {n} Tagen geht's los", text: "{w} – antippen, dann ist sie mit Termin und Zeitraum angelegt." },
    en: { title: "🧳 Packing list for “{t}”?", heute: "It starts today", morgen: "It starts tomorrow", tage: "It starts in {n} days", text: "{w} – tap to create it with the dates already filled in." },
    fr: { title: "🧳 Liste de bagages pour « {t} » ?", heute: "C'est aujourd'hui", morgen: "C'est demain", tage: "C'est dans {n} jours", text: "{w} – touchez pour la créer avec les dates déjà remplies." },
    es: { title: "🧳 ¿Lista de equipaje para «{t}»?", heute: "Empieza hoy", morgen: "Empieza mañana", tage: "Empieza en {n} días", text: "{w}: toca para crearla con las fechas ya puestas." },
    it: { title: "🧳 Lista dei bagagli per «{t}»?", heute: "Si parte oggi", morgen: "Si parte domani", tage: "Si parte tra {n} giorni", text: "{w}: tocca per crearla con le date già inserite." },
    pt: { title: "🧳 Lista de mala para “{t}”?", heute: "Começa hoje", morgen: "Começa amanhã", tage: "Começa em {n} dias", text: "{w} – toque para criá-la com as datas já preenchidas." },
    zh: { title: "🧳 要为“{t}”创建打包清单吗？", heute: "今天出发", morgen: "明天出发", tage: "{n} 天后出发", text: "{w}——点按即可创建，日期已填好。" },
    ja: { title: "🧳 「{t}」の持ち物リストを作りますか？", heute: "今日出発です", morgen: "明日出発です", tage: "{n}日後に出発です", text: "{w} – タップすると日程入りで作成します。" },
    ko: { title: "🧳 “{t}” 짐 싸기 목록을 만들까요?", heute: "오늘 출발해요", morgen: "내일 출발해요", tage: "{n}일 후에 출발해요", text: "{w} – 탭하면 날짜가 채워진 목록이 만들어져요." },
    ru: { title: "🧳 Создать список вещей для «{t}»?", heute: "Отправление сегодня", morgen: "Отправление завтра", tage: "Отправление через {n} дн.", text: "{w} – нажмите, чтобы создать список с уже заполненными датами." },
    nl: { title: "🧳 Paklijst maken voor “{t}”?", heute: "Het begint vandaag", morgen: "Het begint morgen", tage: "Het begint over {n} dagen", text: "{w} – tik om de lijst te maken met de data al ingevuld." },
    tr: { title: "🧳 “{t}” için bavul listesi oluşturulsun mu?", heute: "Bugün başlıyor", morgen: "Yarın başlıyor", tage: "{n} gün sonra başlıyor", text: "{w} – dokun, tarihler zaten doldurulmuş olarak oluşturulsun." },
    pl: { title: "🧳 Utworzyć listę pakowania dla „{t}”?", heute: "Zaczyna się dzisiaj", morgen: "Zaczyna się jutro", tage: "Zaczyna się za {n} dni", text: "{w} – dotknij, a lista powstanie od razu z datami." },
    uk: { title: "🧳 Створити список речей для «{t}»?", heute: "Виїзд сьогодні", morgen: "Виїзд завтра", tage: "Виїзд через {n} дн.", text: "{w} – торкнись, щоб створити список із уже заповненими датами." },
    cs: { title: "🧳 Vytvořit balicí seznam pro „{t}“?", heute: "Začíná dnes", morgen: "Začíná zítra", tage: "Začíná za {n} d.", text: "{w} – klepni a seznam se hned vytvoří s vyplněnými daty." },
    sv: { title: "🧳 Skapa en packlista för ”{t}”?", heute: "Börjar i dag", morgen: "Börjar i morgon", tage: "Börjar om {n} d.", text: "{w} – tryck så skapas listan direkt med ifyllda datum." },
    da: { title: "🧳 Opret en pakkeliste til »{t}«?", heute: "Starter i dag", morgen: "Starter i morgen", tage: "Starter om {n} d.", text: "{w} – tryk, så oprettes listen med det samme med udfyldte datoer." },
    nb: { title: "🧳 Opprette en pakkeliste for «{t}»?", heute: "Starter i dag", morgen: "Starter i morgen", tage: "Starter om {n} d.", text: "{w} – trykk, så opprettes listen med en gang med utfylte datoer." },
    fi: { title: "🧳 Pakkauslista matkalle ”{t}”?", heute: "Alkaa tänään", morgen: "Alkaa huomenna", tage: "Alkaa {n} päivän päästä", text: "{w} – napauta, niin lista luodaan päivämäärät valmiiksi täytettyinä." },
    hu: { title: "🧳 Csomaglista a(z) „{t}” utazáshoz?", heute: "Ma kezdődik", morgen: "Holnap kezdődik", tage: "{n} nap múlva kezdődik", text: "{w} – koppints, és a lista elkészül kitöltött dátumokkal." },
};
function tx(lang, k, vars) {
    let s = (T[lang] || T.en)[k] || T.en[k];
    Object.keys(vars || {}).forEach(v => { s = s.split("{" + v + "}").join(String(vars[v])); });
    return s;
}
function langOf(u) {
    try { return require(`${__hooks}/pinn-pushtext.js`).langOfUser(u) || "de"; } catch (e) { return "de"; }
}

// ---------------------------------------------------------------------------------------------
// Markers in pb_data
// ---------------------------------------------------------------------------------------------
function readStatus() {
    let o = null;
    try { o = require(`${__hooks}/pinn-datafiles.js`).readJson(STATUS_FILE, STATUS_FORMER); } catch (e) { o = null; }
    if (!o || typeof o !== "object") o = {};
    if (!o.families || typeof o.families !== "object") o.families = {};
    if (!o.sent || typeof o.sent !== "object") o.sent = {};
    return o;
}
function writeStatus(s) {
    const limit = Date.now() - 60 * DAY_MS;
    Object.keys(s.sent).forEach(k => { if (!(s.sent[k] > limit)) delete s.sent[k]; });
    try {
        $os.writeFile(STATUS_FILE, JSON.stringify(s), 420);
        require(`${__hooks}/pinn-datafiles.js`).written(STATUS_FILE, STATUS_FORMER);
    } catch (e) { console.log("[Packing list] " + STATUS_FILE + " could not be saved: " + e.message); }
}

// Is there already a packing list for this time? (start of the list within the trip or up to 3 days before)
function hasPackingList(data, ev, key) {
    return (Array.isArray(data.familyLists) ? data.familyLists : []).some(l => {
        if (!l || l.type !== "pack") return false;
        if (l.eventKey === key) return true;
        const from = l.trip && isIso(l.trip.from) ? l.trip.from : (isIso(l.date) ? l.date : "");
        return !!from && from >= addDays(ev.from, -3) && from <= ev.to;
    });
}

function runCron() {
    const Z = require(`${__hooks}/pinn-time.js`);
    const status = readStatus();
    let users = [];
    try { users = $app.findRecordsByFilter("profiles", "family != ''", "", 0, 0); } catch (e) { users = []; }
    const byFamily = {};
    users.forEach(u => {
        const r = u.getString("role");
        if (r === "main_admin" || r === "guest") return;
        (byFamily[u.getString("family")] = byFamily[u.getString("family")] || []).push(u);
    });
    let sent = 0, dirty = false;
    Object.keys(byFamily).forEach(familyId => {
        const w = wallNow(Z.clockOfFamily(familyId));
        if (w.hour < 9 || w.hour >= 20) return;
        if (status.families[familyId] === w.iso) return;
        status.families[familyId] = w.iso;
        dirty = true;
        let events = [];
        try { events = loadEvents(familyId); } catch (e) { events = []; }
        const trips = events.filter(ev => {
            const n = diffDays(w.iso, ev.from);
            return n >= 0 && n <= LEAD_DAYS && !!travelKind(ev.title);
        });
        if (!trips.length) return;
        let data = {};
        try { data = require(`${__hooks}/pinn-users.js`).loadFamilyDataFor(familyId) || {}; } catch (e) { data = {}; }
        const kids = (Array.isArray(data.members) ? data.members : []).filter(m => m && m.childLock).map(m => String(m.id));
        let push = null;
        trips.forEach(ev => {
            const key = (ev.uid || ev.title).slice(0, 120) + "|" + ev.from;
            if (status.sent[familyId + "|" + key] || hasPackingList(data, ev, key)) return;
            status.sent[familyId + "|" + key] = Date.now();
            const n = diffDays(w.iso, ev.from);
            const url = "/?packingList=1&title=" + encodeURIComponent(ev.title.slice(0, 80)) + "&from=" + ev.from + "&until=" + ev.to +
                (ev.location ? "&place=" + encodeURIComponent(ev.location.slice(0, 80)) : "") + "&kind=" + travelKind(ev.title) + "&key=" + encodeURIComponent(key);
            if (!push) push = require(`${__hooks}/pinn-push.js`);
            byFamily[familyId].forEach(u => {
                if (ev.owner && ev.owner !== u.id) return;
                if (kids.indexOf(u.getString("member")) >= 0) return;
                const lang = langOf(u);
                const when = n === 0 ? tx(lang, "heute") : n === 1 ? tx(lang, "morgen") : tx(lang, "tage", { n: n });
                try {
                    sent += push.notifyUser(u.id, {
                        title: tx(lang, "title", { t: ev.title.slice(0, 60) }), text: tx(lang, "text", { w: when }),
                        url: url.slice(0, 300), tag: "packing-list-" + ev.from + "-" + (ev.uid || ev.title).slice(0, 40), urgency: "normal",
                    }) || 0;
                } catch (e) { console.log("[Packing list] Push: " + e.message); }
            });
        });
    });
    if (dirty) writeStatus(status);
    if (sent) console.log("[Packing list] " + sent + " notice(s) sent.");
    return { sent: sent };
}
