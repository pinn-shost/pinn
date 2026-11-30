// pb_hooks/pinn-haustiere.js
// Not a *.pb.js -> NOT loaded automatically as a hook, only included via require().
// Part of the add-on "haustiere" (Pets) since pinn. 1.173.0 – unchanged otherwise.
//
// Reminders for the pets of the family (family data → pets):
//   pets: [{ id, name, emoji, birth, gone, push, owners: [member IDs], feeder: { on, every, last, entity, below },
//            care: [{ id, type, title, last, every (days, 0 = once), next }] }]
//   A care item is due on the date "next" – or, if it is missing, "last" + "every" days.
//
// Gentle like the other reminders: the schedule reads the (large) family data at most once
// a day per family – and again only if it changed since. Markers in
// pb_data/pinn_haustiere.json, entries older than two days are dropped. No message after 21:00.
// Time: since 1.150.3 the day and the hour follow the time zone of the receiving profile (pinn-zeit.js).

const STATUS_FILE = "/pb_data/pinn_haustiere.json";
const SEND_UNTIL_HOUR = 21;
const DEFAULT_TIME = "07:00";
const DAY_MS = 24 * 60 * 60 * 1000;

module.exports = { runCron, runFeederCron, duesFromData };

// ---------------------------------------------------------------------------------------------
// Time of day (clock of the receiving profile, pinn-zeit.js)
// ---------------------------------------------------------------------------------------------
function wallNow(clock) { return require(`${__hooks}/pinn-zeit.js`).wallOf(clock); }
function toMin(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
function isIso(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); }
function utcOf(iso) { const p = iso.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }
function addDays(iso, n) { return new Date(utcOf(iso) + n * DAY_MS).toISOString().slice(0, 10); }
function diffDays(a, b) { return Math.round((utcOf(b) - utcOf(a)) / DAY_MS); }
function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

// ---------------------------------------------------------------------------------------------
// Markers in pb_data
// ---------------------------------------------------------------------------------------------
function readStatus() {
    let o = null;
    try {
        const calendarSync = require(`${__hooks}/calendar-sync.js`);
        o = JSON.parse(calendarSync.bytesToText($os.readFile(STATUS_FILE)));
    } catch (e) { o = null; }
    if (!o || typeof o !== "object") o = { familien: {}, gesendet: {} };
    if (!o.familien || typeof o.familien !== "object") o.familien = {};
    if (!o.gesendet || typeof o.gesendet !== "object") o.gesendet = {};
    // entries older than two days are dropped (keys contain the local date)
    const limit = Date.now() - 2 * 86400000;
    Object.keys(o.gesendet).forEach(k => { if (!(Number(o.gesendet[k]) > limit)) delete o.gesendet[k]; });
    Object.keys(o.familien).forEach(k => { if (!(Number(o.familien[k] && o.familien[k].at) > limit)) delete o.familien[k]; });
    return o;
}
function writeStatus(s) {
    try { $os.writeFile(STATUS_FILE, JSON.stringify(s), 420); } catch (e) { console.log("[Haustiere] " + STATUS_FILE + " nicht speicherbar: " + e.message); }
}

// ---------------------------------------------------------------------------------------------
// What is due today? [{ pet, name, emoji, owners, kind: 'care'|'geburtstag'|'futter', title, tage, alter }]
// ---------------------------------------------------------------------------------------------
function nextDue(c) {
    if (!c) return "";
    if (isIso(c.next)) return c.next;
    const every = Number(c.every) || 0;
    if (isIso(c.last) && every > 0) return addDays(c.last, every);
    return "";
}
function duesFromData(data, w) {
    const pets = Array.isArray(data && data.pets) ? data.pets : [];
    const out = [];
    pets.forEach(p => {
        if (!p || !p.id || p.gone || p.push === false) return;
        const base = { pet: String(p.id), name: String(p.name || ""), emoji: String(p.emoji || "🐾"), owners: Array.isArray(p.owners) ? p.owners.map(String) : [] };
        (Array.isArray(p.care) ? p.care : []).forEach(c => {
            const due = nextDue(c);
            if (!due) return;
            const tage = diffDays(w.iso, due);
            // 3 days before, on the day itself, then once a week
            if (tage === 3 || tage === 0 || (tage < 0 && (-tage) % 7 === 0 && tage >= -84)) {
                out.push(Object.assign({}, base, { kind: "care", type: String(c.type || ""), title: String(c.title || ""), tage: tage }));
            }
        });
        // Pet feeder (1.62): refill every x days - on the due day and then daily for up to two weeks
        const fd = p.feeder;
        if (fd && fd.on && Number(fd.every) > 0 && isIso(fd.last)) {
            const tage = diffDays(w.iso, addDays(fd.last, Number(fd.every)));
            if (tage <= 0 && tage >= -14) out.push(Object.assign({}, base, { kind: "futter", tage: tage }));
        }
        const mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(p.birth || ""));
        if (mm) {
            let bm = Number(mm[2]), bd = Number(mm[3]);
            if (bm === 2 && bd === 29 && !isLeap(w.y)) bd = 28;
            if (bm === w.m && bd === w.d) {
                const alter = w.y - Number(mm[1]);
                out.push(Object.assign({}, base, { kind: "geburtstag", alter: alter > 0 && alter < 60 ? alter : null }));
            }
        }
    });
    return out;
}
function duesToday(familyId, status, w) {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const stamp = lib.familyDataStamp(familyId);
    const ck = familyId + "|" + w.iso;   // the list depends on the local date
    const c = status.familien[ck];
    if (c && c.stamp === stamp && Array.isArray(c.liste)) return c;
    let data = {};
    try { data = lib.loadFamilyDataFor(familyId) || {}; } catch (e) { data = {}; }
    const members = Array.isArray(data.members) ? data.members : [];
    const kinder = members.filter(m => m && m.childLock).map(m => String(m.id));
    const out = { stamp: stamp, liste: duesFromData(data, w), kinder: kinder, at: Date.now() };
    status.familien[ck] = out;
    status.dirty = true;
    return out;
}

// ---------------------------------------------------------------------------------------------
// Texts (language of the profile)
// ---------------------------------------------------------------------------------------------
function langOf(u) {
    let w = {};
    try { w = require(`${__hooks}/pinn-design.js`).readDesign(u).werte || {}; } catch (e) { w = {}; }
    const s = String(w.sprache || "");
    if (["de", "en", "fr", "es", "it", "pt", "zh", "ja", "ko", "ru", "nl", "tr", "pl", "uk", "cs", "sv", "da", "nb", "fi", "hu"].indexOf(s) >= 0) return s;
    if (/^[a-z]{2}$/.test(s)) return "en";
    const land = String(w.land || "").toUpperCase();
    if (["DE", "AT", "CH", "LI", "LU"].indexOf(land) >= 0) return "de";
    if (["FR", "BE", "MC"].indexOf(land) >= 0) return "fr";
    if (["ES", "MX", "AR", "CO", "CL", "PE"].indexOf(land) >= 0) return "es";
    if (["IT", "SM", "VA"].indexOf(land) >= 0) return "it";
    if (["BR", "PT", "AO", "MZ"].indexOf(land) >= 0) return "pt";
    if (["CN"].indexOf(land) >= 0) return "zh";
    if (["JP"].indexOf(land) >= 0) return "ja";
    if (["KR"].indexOf(land) >= 0) return "ko";
    if (["RU"].indexOf(land) >= 0) return "ru";
    if (["NL", "SR", "AW", "CW", "SX"].indexOf(land) >= 0) return "nl";
    if (["TR"].indexOf(land) >= 0) return "tr";
    if (["PL"].indexOf(land) >= 0) return "pl";
    if (["UA"].indexOf(land) >= 0) return "uk";
    if (["CZ"].indexOf(land) >= 0) return "cs";
    if (["SE", "AX"].indexOf(land) >= 0) return "sv";
    if (["DK", "GL", "FO"].indexOf(land) >= 0) return "da";
    if (["NO", "SJ"].indexOf(land) >= 0) return "nb";
    if (["FI"].indexOf(land) >= 0) return "fi";
    if (["HU"].indexOf(land) >= 0) return "hu";
    return "en";
}
const T = {
    de: { futter: "Futterautomat auffüllen", futterHeute: "heute auffüllen", futterUeber: "seit {n} Tagen fällig", leer: "Futterautomat fast leer", leerText: "Füllstand {v} – bitte auffüllen.", leerText0: "Bitte auffüllen.", heute: "heute fällig", in3: "in 3 Tagen fällig", ueber: "seit {n} Tagen überfällig", geb: "{name} hat heute Geburtstag!", gebAlt: "{name} wird heute {n} 🐾",
          gebText: "Heute gibt's ein Leckerli extra 🦴", mehr: "🐾 Für eure Tiere steht etwas an", kurzHeute: "heute", kurzIn3: "in 3 Tagen", kurzUeber: "überfällig" },
    en: { futter: "Refill the pet feeder", futterHeute: "refill today", futterUeber: "due for {n} days", leer: "Pet feeder almost empty", leerText: "Fill level {v} – please refill.", leerText0: "Please refill.", heute: "due today", in3: "due in 3 days", ueber: "overdue for {n} days", geb: "It's {name}'s birthday today!", gebAlt: "{name} turns {n} today 🐾",
          gebText: "Time for an extra treat 🦴", mehr: "🐾 Something's coming up for your pets", kurzHeute: "today", kurzIn3: "in 3 days", kurzUeber: "overdue" },
    fr: { futter: "Remplir le distributeur", futterHeute: "à remplir aujourd'hui", futterUeber: "à faire depuis {n} jours", leer: "Distributeur presque vide", leerText: "Niveau {v} – à remplir.", leerText0: "À remplir.", heute: "à faire aujourd'hui", in3: "à faire dans 3 jours", ueber: "en retard de {n} jours", geb: "C'est l'anniversaire de {name} !", gebAlt: "{name} a {n} ans aujourd'hui 🐾",
          gebText: "Une friandise en plus aujourd'hui 🦴", mehr: "🐾 Quelque chose est prévu pour vos animaux", kurzHeute: "aujourd'hui", kurzIn3: "dans 3 jours", kurzUeber: "en retard" },
    es: { futter: "Rellenar el comedero", futterHeute: "rellenar hoy", futterUeber: "pendiente desde hace {n} días", leer: "Comedero casi vacío", leerText: "Nivel {v} – por favor, rellénalo.", leerText0: "Por favor, rellénalo.", heute: "toca hoy", in3: "toca en 3 días", ueber: "con {n} días de retraso", geb: "¡Hoy es el cumpleaños de {name}!", gebAlt: "{name} cumple {n} hoy 🐾",
          gebText: "Hoy toca un premio extra 🦴", mehr: "🐾 Hay algo pendiente para vuestras mascotas", kurzHeute: "hoy", kurzIn3: "en 3 días", kurzUeber: "con retraso" },
    it: { futter: "Riempi il distributore", futterHeute: "da riempire oggi", futterUeber: "da fare da {n} giorni", leer: "Distributore quasi vuoto", leerText: "Livello {v} – riempilo, per favore.", leerText0: "Riempilo, per favore.", heute: "scade oggi", in3: "scade tra 3 giorni", ueber: "in ritardo di {n} giorni", geb: "Oggi è il compleanno di {name}!", gebAlt: "{name} compie {n} anni oggi 🐾",
          gebText: "Oggi un premietto in più 🦴", mehr: "🐾 C’è qualcosa in programma per i vostri animali", kurzHeute: "oggi", kurzIn3: "tra 3 giorni", kurzUeber: "in ritardo" },
    pt: { futter: "Reabastecer o comedouro", futterHeute: "reabastecer hoje", futterUeber: "pendente há {n} dias", leer: "Comedouro quase vazio", leerText: "Nível {v} – reabasteça, por favor.", leerText0: "Reabasteça, por favor.", heute: "vence hoje", in3: "vence em 3 dias", ueber: "atrasado há {n} dias", geb: "Hoje é aniversário de {name}!", gebAlt: "{name} faz {n} anos hoje 🐾",
          gebText: "Hoje tem petisco extra 🦴", mehr: "🐾 Há algo planejado para os seus animais", kurzHeute: "hoje", kurzIn3: "em 3 dias", kurzUeber: "atrasado" },
    zh: { futter: "给喂食器补充食物", futterHeute: "今天补充", futterUeber: "已拖延 {n} 天", leer: "喂食器快空了", leerText: "余量 {v}——请补充。", leerText0: "请补充。", heute: "今天到期", in3: "3 天后到期", ueber: "已逾期 {n} 天", geb: "今天是 {name} 的生日！", gebAlt: "{name} 今天 {n} 岁了 🐾",
          gebText: "今天多给一份小零食 🦴", mehr: "🐾 你们的宠物有事项要处理", kurzHeute: "今天", kurzIn3: "3 天后", kurzUeber: "已逾期" },
    ja: { futter: "給餌器を補充", futterHeute: "今日補充", futterUeber: "{n}日前から期限切れ", leer: "給餌器がほぼ空です", leerText: "残量 {v} – 補充してください。", leerText0: "補充してください。", heute: "今日が期限", in3: "3日後が期限", ueber: "{n}日超過", geb: "今日は{name}の誕生日です！", gebAlt: "{name}は今日で{n}歳 🐾",
          gebText: "今日はおやつを少し多めに 🦴", mehr: "🐾 ペットの予定があります", kurzHeute: "今日", kurzIn3: "3日後", kurzUeber: "超過" },
    ko: { futter: "급식기 채우기", futterHeute: "오늘 채우기", futterUeber: "{n}일째 밀림", leer: "급식기가 거의 비었어요", leerText: "남은 양 {v} – 채워 주세요.", leerText0: "채워 주세요.", heute: "오늘 마감", in3: "3일 후 마감", ueber: "{n}일 지남", geb: "오늘은 {name}의 생일이에요!", gebAlt: "{name}이(가) 오늘 {n}살이 돼요 🐾",
          gebText: "오늘은 간식을 하나 더 🦴", mehr: "🐾 반려동물 일정이 있어요", kurzHeute: "오늘", kurzIn3: "3일 후", kurzUeber: "지남" },
    // Russian: numbers without inflection (word before the number), pet ages as ordinal ("5-й день рождения")
    ru: { futter: "Наполнить кормушку", futterHeute: "наполнить сегодня", futterUeber: "не наполнено дней: {n}", leer: "Кормушка почти пуста", leerText: "Уровень {v} – пожалуйста, наполните.", leerText0: "Пожалуйста, наполните.", heute: "срок – сегодня", in3: "срок – через 3 дня", ueber: "просрочено дней: {n}", geb: "Сегодня день рождения: {name}!", gebAlt: "{name} отмечает {n}-й день рождения 🐾",
          gebText: "Сегодня – дополнительное лакомство 🦴", mehr: "🐾 Для ваших питомцев есть дела", kurzHeute: "сегодня", kurzIn3: "через 3 дня", kurzUeber: "просрочено" },
    nl: { futter: "Voerautomaat bijvullen", futterHeute: "vandaag bijvullen", futterUeber: "al {n} dagen aan de beurt", leer: "Voerautomaat bijna leeg", leerText: "Vulniveau {v} – graag bijvullen.", leerText0: "Graag bijvullen.", heute: "vandaag aan de beurt", in3: "over 3 dagen aan de beurt", ueber: "{n} dagen te laat", geb: "{name} is vandaag jarig!", gebAlt: "{name} wordt vandaag {n} 🐾",
          gebText: "Vandaag een extra snoepje 🦴", mehr: "🐾 Er staat iets op de planning voor jullie huisdieren", kurzHeute: "vandaag", kurzIn3: "over 3 dagen", kurzUeber: "te laat" },
    tr: { futter: "Mama makinesini doldur", futterHeute: "bugün doldur", futterUeber: "{n} gündür bekliyor", leer: "Mama makinesi neredeyse boş", leerText: "Doluluk {v} – lütfen doldur.", leerText0: "Lütfen doldur.", heute: "bugün vadesi geliyor", in3: "3 gün sonra vadesi geliyor", ueber: "{n} gün gecikmiş", geb: "Bugün doğum günü: {name}!", gebAlt: "{name} bugün {n} yaşına giriyor 🐾",
          gebText: "Bugün fazladan bir ödül zamanı 🦴", mehr: "🐾 Evcil hayvanların için bir şeyler yaklaşıyor", kurzHeute: "bugün", kurzIn3: "3 gün sonra", kurzUeber: "gecikmiş" },
    // Polish: numbers without inflection ("dni: {n}"), pet ages as "wiek: {n}"
    pl: { futter: "Uzupełnij karmnik", futterHeute: "uzupełnij dziś", futterUeber: "zaległe (dni: {n})", leer: "Karmnik prawie pusty", leerText: "Poziom {v} – uzupełnij, proszę.", leerText0: "Uzupełnij, proszę.", heute: "termin dzisiaj", in3: "termin za 3 dni", ueber: "zaległe (dni: {n})", geb: "Dziś urodziny: {name}!", gebAlt: "{name} – wiek: {n} 🐾",
          gebText: "Dziś dodatkowy smakołyk 🦴", mehr: "🐾 Dla waszych zwierząt coś się zbliża", kurzHeute: "dzisiaj", kurzIn3: "za 3 dni", kurzUeber: "zaległe" },
    // Ukrainian: numbers without inflection (word before the number), pet ages as "вік: {n}"
    uk: { futter: "Наповнити годівницю", futterHeute: "наповнити сьогодні", futterUeber: "прострочено днів: {n}", leer: "Годівниця майже порожня", leerText: "Рівень {v} – будь ласка, наповни.", leerText0: "Будь ласка, наповни.", heute: "термін – сьогодні", in3: "термін – через 3 дні", ueber: "прострочено днів: {n}", geb: "Сьогодні день народження: {name}!", gebAlt: "{name} – вік: {n} 🐾",
          gebText: "Сьогодні – додаткові ласощі 🦴", mehr: "🐾 Для твоїх улюбленців є справи", kurzHeute: "сьогодні", kurzIn3: "через 3 дні", kurzUeber: "прострочено" },
    // Czech: numbers without inflection (word before the number), pet ages as "věk: {n}"
    cs: { futter: "Doplnit krmítko", futterHeute: "doplnit dnes", futterUeber: "po termínu (dnů: {n})", leer: "Krmítko je skoro prázdné", leerText: "Úroveň {v} – doplň prosím.", leerText0: "Doplň prosím.", heute: "termín dnes", in3: "termín za 3 dny", ueber: "po termínu (dnů: {n})", geb: "Dnes má narozeniny: {name}!", gebAlt: "{name} – věk: {n} 🐾",
          gebText: "Dnes extra pamlsek 🦴", mehr: "🐾 U tvých mazlíčků se něco blíží", kurzHeute: "dnes", kurzIn3: "za 3 dny", kurzUeber: "po termínu" },
    sv: { futter: "Fyll på foderautomaten", futterHeute: "fyll på i dag", futterUeber: "försenad ({n} dagar)", leer: "Foderautomaten är nästan tom", leerText: "Nivå {v} – fyll på.", leerText0: "Fyll på.", heute: "aktuellt i dag", in3: "aktuellt om 3 dagar", ueber: "försenad ({n} dagar)", geb: "{name} fyller år i dag!", gebAlt: "{name} – ålder: {n} 🐾",
          gebText: "Extra godis i dag 🦴", mehr: "🐾 Något närmar sig hos dina husdjur", kurzHeute: "i dag", kurzIn3: "om 3 dagar", kurzUeber: "försenad" },
    da: { futter: "Fyld foderautomaten op", futterHeute: "fyld op i dag", futterUeber: "forsinket ({n} dage)", leer: "Foderautomaten er næsten tom", leerText: "Niveau {v} – fyld op.", leerText0: "Fyld op.", heute: "aktuelt i dag", in3: "aktuelt om 3 dage", ueber: "forsinket ({n} dage)", geb: "{name} har fødselsdag i dag!", gebAlt: "{name} – alder: {n} 🐾",
          gebText: "Ekstra godbidder i dag 🦴", mehr: "🐾 Noget nærmer sig hos dine kæledyr", kurzHeute: "i dag", kurzIn3: "om 3 dage", kurzUeber: "forsinket" },
    nb: { futter: "Fyll opp fôrautomaten", futterHeute: "fyll opp i dag", futterUeber: "forsinket ({n} dager)", leer: "Fôrautomaten er nesten tom", leerText: "Nivå {v} – fyll opp.", leerText0: "Fyll opp.", heute: "aktuelt i dag", in3: "aktuelt om 3 dager", ueber: "forsinket ({n} dager)", geb: "{name} har bursdag i dag!", gebAlt: "{name} – alder: {n} 🐾",
          gebText: "Ekstra godbiter i dag 🦴", mehr: "🐾 Noe nærmer seg hos kjæledyrene dine", kurzHeute: "i dag", kurzIn3: "om 3 dager", kurzUeber: "forsinket" },
    fi: { futter: "Täytä lemmikin ruoka-automaatti", futterHeute: "täytä tänään", futterUeber: "myöhässä {n} päivää", leer: "Ruoka-automaatti melkein tyhjä", leerText: "Täyttötaso {v} – täytä uudelleen.", leerText0: "Täytä uudelleen.", heute: "erääntyy tänään", in3: "erääntyy 3 päivän päästä", ueber: "myöhässä {n} päivää", geb: "{name} täyttää tänään vuosia!", gebAlt: "{name} täyttää tänään {n} vuotta 🐾",
          gebText: "Aika lisäherkulle 🦴", mehr: "🐾 Lemmikeillesi on jotain tulossa", kurzHeute: "tänään", kurzIn3: "3 päivän päästä", kurzUeber: "myöhässä" },
    hu: { futter: "Töltsd fel a kedvenc etetőjét", futterHeute: "töltsd fel ma", futterUeber: "{n} napja késik", leer: "Az etető majdnem üres", leerText: "Töltöttség: {v} – töltsd újra.", leerText0: "Töltsd újra.", heute: "ma esedékes", in3: "3 nap múlva esedékes", ueber: "{n} napja késik", geb: "{name} ma születésnapos!", gebAlt: "{name} ma {n} éves 🐾",
          gebText: "Ideje egy extra jutalomfalatnak 🦴", mehr: "🐾 Történik valami a kedvenceiddel", kurzHeute: "ma", kurzIn3: "3 nap múlva", kurzUeber: "késésben" },
};
function tx(lang, k, vars) {
    let s = (T[lang] || T.en)[k] || T.en[k] || k;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, n) => (vars[n] != null ? String(vars[n]) : ""));
    return s;
}
const CARE_ICON = { impfung: "💉", wurmkur: "🪱", parasiten: "🛡️", tierarzt: "🩺", medikament: "💊", zahn: "🦷", krallen: "✂️", pflege: "🛁", reinigung: "🧽", sonstiges: "📌" };
function message(lang, list) {
    if (list.length === 1) {
        const x = list[0];
        if (x.kind === "geburtstag") return { titel: "🎂 " + tx(lang, "geb", { name: x.name }), text: x.alter ? tx(lang, "gebAlt", { name: x.name, n: x.alter }) : tx(lang, "gebText") };
        if (x.kind === "futter") return { titel: "🍽️ " + x.name + ": " + tx(lang, "futter"), text: x.tage === 0 ? tx(lang, "futterHeute") : tx(lang, "futterUeber", { n: -x.tage }) };
        const when = x.tage === 0 ? tx(lang, "heute") : x.tage > 0 ? tx(lang, "in3") : tx(lang, "ueber", { n: -x.tage });
        return { titel: (CARE_ICON[x.type] || "🐾") + " " + x.name + ": " + x.title, text: when };
    }
    const parts = list.map(x => {
        if (x.kind === "geburtstag") return "🎂 " + x.name;
        if (x.kind === "futter") return "🍽️ " + x.name + ": " + tx(lang, "futter");
        const when = x.tage === 0 ? tx(lang, "kurzHeute") : x.tage > 0 ? tx(lang, "kurzIn3") : tx(lang, "kurzUeber");
        return x.name + ": " + x.title + " (" + when + ")";
    });
    return { titel: tx(lang, "mehr"), text: parts.join(" · ") };
}

// ---------------------------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------------------------
function allUsers() {
    try { return $app.findRecordsByFilter("benutzer", "familie != ''", "", 0, 0); } catch (e) { return []; }
}
function sendTime(push, u) {
    let st = null;
    try { st = push.readSettings(u); } catch (e) { st = null; }
    const t = toMin(st && st.uhrzeit);
    return t == null ? toMin(DEFAULT_TIME) : t;
}

function runCron() {
    const Z = require(`${__hooks}/pinn-zeit.js`);
    const status = readStatus();
    const users = allUsers().filter(u => {
        const r = u.getString("rolle");
        return r !== "hauptadmin" && r !== "gast";
    });
    let push = null;
    let sent = 0;
    users.forEach(u => {
        const familyId = u.getString("familie");
        if (!familyId) return;
        // wall clock of the receiving profile (its own time zone)
        const w = wallNow(Z.clockOfUser(u.id, familyId));
        if (w.hour >= SEND_UNTIL_HOUR) return;
        const nowMin = w.hour * 60 + w.min;
        if (nowMin < 4 * 60) return;
        const key = w.iso + "|" + u.id;
        if (status.gesendet[key]) return;
        const info = duesToday(familyId, status, w);
        if (!info.liste.length) return;
        const me = u.getString("mitglied");
        const mine = info.liste.filter(x => {
            if (x.owners.length) return x.owners.indexOf(me) >= 0;
            return info.kinder.indexOf(me) < 0; // without caregivers: no children with parental controls
        });
        if (!mine.length) return;
        if (!push) push = require(`${__hooks}/pinn-push.js`);
        if (nowMin < sendTime(push, u)) return;
        status.gesendet[key] = Date.now();
        status.dirty = true;
        const msg = message(langOf(u), mine);
        try {
            sent += push.notifyUser(u.id, {
                titel: msg.titel, text: msg.text,
                url: "/?haustier=" + encodeURIComponent(mine[0].pet),
                tag: "haustiere-" + w.iso, urgency: "normal",
            }) || 0;
        } catch (e) {
            console.log("[Haustiere] Push: " + e.message);
        }
    });
    if (status.dirty) { delete status.dirty; writeStatus(status); }
    if (sent) console.log("[Haustiere] " + sent + " Erinnerung(en) verschickt.");
    return { gesendet: sent };
}

// ---------------------------------------------------------------------------------------------
// Pet feeder with a fill level sensor in Home Assistant (1.62)
// Every 10 minutes (only families with Home Assistant and a feeder sensor): if the level is low,
// one push to the people caring for the pet - again only after it was refilled (level back up).
// Not at night: a low level found after 21:30 is reported at 07:00. Markers in pb_data/pinn_futter.json.
// ---------------------------------------------------------------------------------------------
const FEEDER_FILE = "/pb_data/pinn_futter.json";
function readFeederStatus() {
    let o = null;
    try { o = JSON.parse(require(`${__hooks}/calendar-sync.js`).bytesToText($os.readFile(FEEDER_FILE))); } catch (e) { o = null; }
    if (!o || typeof o !== "object") o = {};
    if (!o.familien || typeof o.familien !== "object") o.familien = {};
    if (!o.leer || typeof o.leer !== "object") o.leer = {};
    return o;
}
function feederLow(st, below) {
    const v = String(st.state || "").trim();
    if (!v || v === "unknown" || v === "unavailable") return false;
    if (/^binary_sensor\./.test(st.entity)) return v === "on";
    if (/^-?\d+([.,]\d+)?$/.test(v)) return parseFloat(v.replace(",", ".")) <= (Number(below) > 0 ? Number(below) : 20);
    return /(low|empty|leer|niedrig|insufficient|lack|shortage|vide|vac[ií]o)/i.test(v);
}
function feedersOf(familyId, status) {
    const lib = require(`${__hooks}/pinn-benutzer.js`);
    const stamp = lib.familyDataStamp(familyId);
    const c = status.familien[familyId];
    if (c && c.stamp === stamp && Array.isArray(c.liste)) return c;
    let data = {};
    try { data = lib.loadFamilyDataFor(familyId) || {}; } catch (e) { data = {}; }
    const members = Array.isArray(data.members) ? data.members : [];
    const liste = (Array.isArray(data.pets) ? data.pets : []).filter(p => p && p.id && !p.gone && p.feeder && p.feeder.on && p.feeder.entity).map(p => ({
        pet: String(p.id), name: String(p.name || ""), owners: Array.isArray(p.owners) ? p.owners.map(String) : [],
        entity: String(p.feeder.entity), below: Number(p.feeder.below) || 0,
    }));
    const out = { stamp: stamp, liste: liste, kinder: members.filter(m => m && m.childLock).map(m => String(m.id)) };
    status.familien[familyId] = out;
    status.dirty = true;
    return out;
}
function runFeederCron() {
    let recs = [];
    try { recs = $app.findRecordsByFilter("smarthome_zugaenge", "ha != ''", "", 0, 0); } catch (e) { return { skipped: "kein Home Assistant" }; }
    if (!recs.length) return { skipped: "kein Home Assistant" };
    const Z = require(`${__hooks}/pinn-zeit.js`);
    const status = readFeederStatus();
    const smart = require(`${__hooks}/pinn-smarthome.js`);
    let push = null, sent = 0;
    const seen = {};
    recs.forEach(rec => {
        const familyId = rec.getString("familie");
        // "daytime" follows the clock of the family (admin's time zone, see pinn-zeit.js)
        const wf = wallNow(Z.clockOfFamily(familyId));
        const nowMin = wf.hour * 60 + wf.min;
        const daytime = nowMin >= 7 * 60 && nowMin <= 21 * 60 + 30;
        const info = feedersOf(familyId, status);
        info.liste.forEach(f => {
            seen[f.pet] = true;
            let st = null;
            try { st = smart.haStateOf(familyId, f.entity); } catch (e) { return; }
            if (!feederLow(st, f.below)) {
                if (status.leer[f.pet]) { delete status.leer[f.pet]; status.dirty = true; }
                return;
            }
            const mark = status.leer[f.pet] || (status.leer[f.pet] = { seit: Date.now(), gesendet: 0 });
            status.dirty = true;
            if (mark.gesendet || !daytime) return;
            mark.gesendet = Date.now();
            let users = [];
            try { users = $app.findRecordsByFilter("benutzer", "familie = {:f}", "", 0, 0, { f: familyId }); } catch (e) { users = []; }
            if (!push) push = require(`${__hooks}/pinn-push.js`);
            users.forEach(u => {
                const r = u.getString("rolle");
                if (r === "hauptadmin" || r === "gast") return;
                const me = u.getString("mitglied");
                if (f.owners.length ? f.owners.indexOf(me) < 0 : info.kinder.indexOf(me) >= 0) return;
                const lang = langOf(u);
                const v = st.state && /^-?\d/.test(st.state) ? st.state + (st.unit ? " " + st.unit : "") : "";
                try {
                    sent += push.notifyUser(u.id, {
                        titel: "🍽️ " + f.name + ": " + tx(lang, "leer"), text: v ? tx(lang, "leerText", { v: v }) : tx(lang, "leerText0"),
                        url: "/?haustier=" + encodeURIComponent(f.pet), tag: "futter-" + f.pet, urgency: "high",
                    }) || 0;
                } catch (e) { console.log("[Haustiere] Push: " + e.message); }
            });
        });
    });
    Object.keys(status.leer).forEach(k => { if (!seen[k]) { delete status.leer[k]; status.dirty = true; } });
    if (status.dirty) {
        delete status.dirty;
        try { $os.writeFile(FEEDER_FILE, JSON.stringify(status), 420); } catch (e) { console.log("[Haustiere] " + FEEDER_FILE + " nicht speicherbar: " + e.message); }
    }
    return { gesendet: sent };
}
