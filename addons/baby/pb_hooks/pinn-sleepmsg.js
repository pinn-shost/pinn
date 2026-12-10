// pb_hooks/pinn-sleepmsg.js (module of the add-on "Baby", since add-on 1.2.0)
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Push messages of the add-on "Baby" besides the sleep / feeding reminders (those live in pinn-sleep.js):
//  - "Somebody logged something": a new record in baby_entries (feeding, diaper, medicine, bath ...) or a sleep that starts / ends
//    goes to everybody of the family who switched it on - except the person who logged it. Entries that are logged late
//    (older than 3 hours, e.g. sent after being offline) stay quiet.
//  - Warning thresholds: no feeding (not while the child sleeps) or no diaper for longer than the hours set for the child.
//    Checked every 5 minutes; one message per last entry, remembered in the field "warn_sent" of the child, so a restart of
//    the server does not repeat it.
// Settings (written by the app, js/sleep.js): the thresholds in the field "modules" of the child (modules.warn = { feed, diaper }
// hours, 0 = off); who wants which message in "notify" ({ u, l, ..., warn: bool, log: bool }).
// Texts: the 20 languages of pinn.

const KIDS = "sleep_children";
const LOGS = "sleep_logs";
const ENTRIES = "baby_entries";
const HOUR = 3600000;

// One line per language: names of the kinds of entries, sleep, the two warnings and the units of a duration
const L = {
    de: { feed: "Fütterung", pump: "Abpumpen", diaper: "Windel", medicine: "Medizin", bath: "Baden", activity: "Aktivität", milestone: "Meilenstein", tummy: "Bauchlage", temp: "Temperatur", growth: "Messung", note: "Notiz",
        asleep: "{name} schläft jetzt", awake: "{name} ist wach", nap: "Nickerchen", night: "Nachtschlaf",
        wfT: "⚠️ {name}: lange nicht gefüttert", wfX: "Die letzte Fütterung ist {t} her.", wdT: "⚠️ {name}: Windel prüfen", wdX: "Die letzte Windel ist {t} her.", h: "Std", m: "Min" },
    en: { feed: "Feeding", pump: "Pumping", diaper: "Diaper", medicine: "Medicine", bath: "Bath", activity: "Activity", milestone: "Milestone", tummy: "Tummy time", temp: "Temperature", growth: "Measurement", note: "Note",
        asleep: "{name} is asleep now", awake: "{name} is awake", nap: "Nap", night: "Night sleep",
        wfT: "⚠️ {name}: no feeding for a while", wfX: "The last feeding was {t} ago.", wdT: "⚠️ {name}: check the diaper", wdX: "The last diaper was {t} ago.", h: "h", m: "min" },
    fr: { feed: "Repas", pump: "Tire-lait", diaper: "Couche", medicine: "Médicament", bath: "Bain", activity: "Activité", milestone: "Étape", tummy: "Sur le ventre", temp: "Température", growth: "Mesure", note: "Note",
        asleep: "{name} dort maintenant", awake: "{name} est réveillé(e)", nap: "Sieste", night: "Nuit",
        wfT: "⚠️ {name} : pas de repas depuis un moment", wfX: "Le dernier repas remonte à {t}.", wdT: "⚠️ {name} : vérifier la couche", wdX: "La dernière couche remonte à {t}.", h: "h", m: "min" },
    es: { feed: "Toma", pump: "Extracción", diaper: "Pañal", medicine: "Medicina", bath: "Baño", activity: "Actividad", milestone: "Hito", tummy: "Boca abajo", temp: "Temperatura", growth: "Medición", note: "Nota",
        asleep: "{name} se ha dormido", awake: "{name} está despierto/a", nap: "Siesta", night: "Sueño nocturno",
        wfT: "⚠️ {name}: lleva tiempo sin comer", wfX: "La última toma fue hace {t}.", wdT: "⚠️ {name}: revisar el pañal", wdX: "El último pañal fue hace {t}.", h: "h", m: "min" },
    it: { feed: "Pasto", pump: "Tiralatte", diaper: "Pannolino", medicine: "Medicina", bath: "Bagnetto", activity: "Attività", milestone: "Traguardo", tummy: "Pancia in giù", temp: "Temperatura", growth: "Misurazione", note: "Nota",
        asleep: "{name} si è addormentato/a", awake: "{name} è sveglio/a", nap: "Pisolino", night: "Sonno notturno",
        wfT: "⚠️ {name}: da un po’ senza pasto", wfX: "L’ultimo pasto risale a {t} fa.", wdT: "⚠️ {name}: controlla il pannolino", wdX: "L’ultimo pannolino risale a {t} fa.", h: "h", m: "min" },
    pt: { feed: "Refeição", pump: "Extração", diaper: "Fralda", medicine: "Medicamento", bath: "Banho", activity: "Atividade", milestone: "Marco", tummy: "De barriga para baixo", temp: "Temperatura", growth: "Medição", note: "Nota",
        asleep: "{name} adormeceu", awake: "{name} está acordado(a)", nap: "Soneca", night: "Sono noturno",
        wfT: "⚠️ {name}: há algum tempo sem mamar", wfX: "A última refeição foi há {t}.", wdT: "⚠️ {name}: verificar a fralda", wdX: "A última fralda foi há {t}.", h: "h", m: "min" },
    zh: { feed: "喂养", pump: "吸奶", diaper: "尿布", medicine: "药物", bath: "洗澡", activity: "活动", milestone: "里程碑", tummy: "趴着", temp: "体温", growth: "测量", note: "笔记",
        asleep: "{name} 睡着了", awake: "{name} 醒了", nap: "小睡", night: "夜间睡眠",
        wfT: "⚠️ {name}：很久没喂了", wfX: "上一次喂养在 {t}前。", wdT: "⚠️ {name}：检查尿布", wdX: "上一次换尿布在 {t}前。", h: "小时", m: "分钟" },
    ja: { feed: "授乳・食事", pump: "搾乳", diaper: "おむつ", medicine: "お薬", bath: "お風呂", activity: "活動", milestone: "できたこと", tummy: "うつぶせ", temp: "体温", growth: "計測", note: "メモ",
        asleep: "{name} が寝ました", awake: "{name} が起きました", nap: "お昼寝", night: "夜の睡眠",
        wfT: "⚠️ {name}：しばらく授乳・食事がありません", wfX: "最後の授乳・食事は {t}前です。", wdT: "⚠️ {name}：おむつを確認", wdX: "最後のおむつ替えは {t}前です。", h: "時間", m: "分" },
    ko: { feed: "수유·식사", pump: "유축", diaper: "기저귀", medicine: "약", bath: "목욕", activity: "활동", milestone: "발달 이정표", tummy: "엎드리기", temp: "체온", growth: "측정", note: "메모",
        asleep: "{name}이(가) 잠들었어요", awake: "{name}이(가) 깼어요", nap: "낮잠", night: "밤잠",
        wfT: "⚠️ {name}: 한동안 수유·식사 기록이 없어요", wfX: "마지막 수유·식사는 {t} 전이에요.", wdT: "⚠️ {name}: 기저귀 확인", wdX: "마지막 기저귀 교체는 {t} 전이에요.", h: "시간", m: "분" },
    ru: { feed: "Кормление", pump: "Сцеживание", diaper: "Подгузник", medicine: "Лекарство", bath: "Купание", activity: "Занятие", milestone: "Достижение", tummy: "На животике", temp: "Температура", growth: "Измерение", note: "Заметка",
        asleep: "{name} уснул(а)", awake: "{name} проснулся(лась)", nap: "Дневной сон", night: "Ночной сон",
        wfT: "⚠️ {name}: давно не кормили", wfX: "Последнее кормление было {t} назад.", wdT: "⚠️ {name}: проверьте подгузник", wdX: "Последний подгузник был {t} назад.", h: "ч", m: "мин" },
    nl: { feed: "Voeding", pump: "Afkolven", diaper: "Luier", medicine: "Medicijn", bath: "Bad", activity: "Activiteit", milestone: "Mijlpaal", tummy: "Buikligging", temp: "Temperatuur", growth: "Meting", note: "Notitie",
        asleep: "{name} slaapt nu", awake: "{name} is wakker", nap: "Dutje", night: "Nachtslaap",
        wfT: "⚠️ {name}: al een tijd geen voeding", wfX: "De laatste voeding was {t} geleden.", wdT: "⚠️ {name}: luier checken", wdX: "De laatste luier was {t} geleden.", h: "u", m: "min" },
    tr: { feed: "Beslenme", pump: "Süt sağma", diaper: "Bez", medicine: "İlaç", bath: "Banyo", activity: "Etkinlik", milestone: "Gelişim adımı", tummy: "Yüz üstü", temp: "Ateş", growth: "Ölçüm", note: "Not",
        asleep: "{name} şimdi uyudu", awake: "{name} uyandı", nap: "Şekerleme", night: "Gece uykusu",
        wfT: "⚠️ {name}: uzun süredir beslenmedi", wfX: "Son beslenme {t} önceydi.", wdT: "⚠️ {name}: bezi kontrol et", wdX: "Son bez {t} önceydi.", h: "sa", m: "dk" },
    pl: { feed: "Karmienie", pump: "Odciąganie", diaper: "Pielucha", medicine: "Lek", bath: "Kąpiel", activity: "Aktywność", milestone: "Kamień milowy", tummy: "Na brzuszku", temp: "Temperatura", growth: "Pomiar", note: "Notatka",
        asleep: "{name} zasnął/zasnęła", awake: "{name} się obudził(a)", nap: "Drzemka", night: "Sen nocny",
        wfT: "⚠️ {name}: dawno bez karmienia", wfX: "Ostatnie karmienie było {t} temu.", wdT: "⚠️ {name}: sprawdź pieluchę", wdX: "Ostatnia pielucha była {t} temu.", h: "godz.", m: "min" },
    uk: { feed: "Годування", pump: "Зціджування", diaper: "Підгузок", medicine: "Ліки", bath: "Купання", activity: "Заняття", milestone: "Досягнення", tummy: "На животику", temp: "Температура", growth: "Вимірювання", note: "Нотатка",
        asleep: "{name} заснув(ла)", awake: "{name} прокинувся(лась)", nap: "Денний сон", night: "Нічний сон",
        wfT: "⚠️ {name}: давно не годували", wfX: "Останнє годування було {t} тому.", wdT: "⚠️ {name}: перевірте підгузок", wdX: "Останній підгузок був {t} тому.", h: "год", m: "хв" },
    cs: { feed: "Krmení", pump: "Odsávání", diaper: "Plena", medicine: "Lék", bath: "Koupání", activity: "Aktivita", milestone: "Milník", tummy: "Na bříšku", temp: "Teplota", growth: "Měření", note: "Poznámka",
        asleep: "{name} usnul(a)", awake: "{name} se probudil(a)", nap: "Zdřímnutí", night: "Noční spánek",
        wfT: "⚠️ {name}: dlouho bez krmení", wfX: "Poslední krmení bylo před {t}.", wdT: "⚠️ {name}: zkontroluj plenu", wdX: "Poslední plena byla před {t}.", h: "hod", m: "min" },
    sv: { feed: "Matning", pump: "Pumpning", diaper: "Blöja", medicine: "Medicin", bath: "Bad", activity: "Aktivitet", milestone: "Milstolpe", tummy: "Magläge", temp: "Temperatur", growth: "Mätning", note: "Anteckning",
        asleep: "{name} sover nu", awake: "{name} är vaken", nap: "Tupplur", night: "Nattsömn",
        wfT: "⚠️ {name}: inte matad på ett tag", wfX: "Senaste måltiden var för {t} sedan.", wdT: "⚠️ {name}: kolla blöjan", wdX: "Senaste blöjan var för {t} sedan.", h: "tim", m: "min" },
    da: { feed: "Fodring", pump: "Udpumpning", diaper: "Ble", medicine: "Medicin", bath: "Bad", activity: "Aktivitet", milestone: "Milepæl", tummy: "Mavetid", temp: "Temperatur", growth: "Måling", note: "Notat",
        asleep: "{name} sover nu", awake: "{name} er vågen", nap: "Lur", night: "Nattesøvn",
        wfT: "⚠️ {name}: ikke fodret i et stykke tid", wfX: "Seneste fodring var for {t} siden.", wdT: "⚠️ {name}: tjek blen", wdX: "Seneste ble var for {t} siden.", h: "t", m: "min" },
    nb: { feed: "Mating", pump: "Pumping", diaper: "Bleie", medicine: "Medisin", bath: "Bad", activity: "Aktivitet", milestone: "Milepæl", tummy: "Mageleie", temp: "Temperatur", growth: "Måling", note: "Notat",
        asleep: "{name} sover nå", awake: "{name} er våken", nap: "Lur", night: "Nattesøvn",
        wfT: "⚠️ {name}: ikke matet på en stund", wfX: "Siste måltid var for {t} siden.", wdT: "⚠️ {name}: sjekk bleien", wdX: "Siste bleie var for {t} siden.", h: "t", m: "min" },
    fi: { feed: "Syöttö", pump: "Lypsy", diaper: "Vaippa", medicine: "Lääke", bath: "Kylpy", activity: "Toiminta", milestone: "Virstanpylväs", tummy: "Mahallaan", temp: "Lämpötila", growth: "Mittaus", note: "Muistiinpano",
        asleep: "{name} nukkuu nyt", awake: "{name} on hereillä", nap: "Päiväunet", night: "Yöuni",
        wfT: "⚠️ {name}: ei ole syötetty vähään aikaan", wfX: "Viimeisestä syötöstä on {t}.", wdT: "⚠️ {name}: tarkista vaippa", wdX: "Viimeisestä vaipasta on {t}.", h: "t", m: "min" },
    hu: { feed: "Etetés", pump: "Fejés", diaper: "Pelenka", medicine: "Gyógyszer", bath: "Fürdetés", activity: "Tevékenység", milestone: "Mérföldkő", tummy: "Hason fekvés", temp: "Hőmérséklet", growth: "Mérés", note: "Jegyzet",
        asleep: "{name} elaludt", awake: "{name} felébredt", nap: "Szundi", night: "Éjszakai alvás",
        wfT: "⚠️ {name}: régen volt etetés", wfX: "Az utolsó etetés {t} ezelőtt volt.", wdT: "⚠️ {name}: nézd meg a pelenkát", wdX: "Az utolsó pelenka {t} ezelőtt volt.", h: "ó", m: "p" },
};
const ICON = { feed: "🍼", pump: "🫙", diaper: "🧷", medicine: "💊", bath: "🛁", activity: "🎈", milestone: "⭐", tummy: "🧸", temp: "🌡️", growth: "📏", note: "📝" };

function tx(lang) { return L[lang] || L.en; }
function fill(s, vars) { Object.keys(vars).forEach(k => { s = s.split("{" + k + "}").join(vars[k]); }); return s; }
function jsonOf(raw, empty) { try { const v = JSON.parse(raw || ""); return v && typeof v === "object" ? v : empty; } catch (e) { return empty; } }
function on() { try { return require(`${__hooks}/pinn-sleep.js`).addonOn(); } catch (e) { return false; } }
function dur(t, ms) {
    const min = Math.max(1, Math.round(ms / 60000));
    const h = Math.floor(min / 60), m = min % 60;
    return h ? h + " " + t.h + (m ? " " + m + " " + t.m : "") : m + " " + t.m;
}
function config(kid) {
    const m = jsonOf(kid.getString("modules"), {});
    const list = jsonOf(kid.getString("notify"), []);
    return { warn: m.warn && typeof m.warn === "object" ? m.warn : {}, subs: Array.isArray(list) ? list : [] };
}
// People of the same family who want this kind of message ("warn" = warnings, "log" = somebody logged something), without the author
function recipients(kid, flag, exceptUser) {
    const out = [];
    config(kid).subs.forEach(s => {
        if (!s || !s.u || !s[flag] || s.u === exceptUser) return;
        let user = null;
        try { user = $app.findRecordById("benutzer", String(s.u)); } catch (e) { user = null; }
        if (!user || user.getString("familie") !== kid.getString("familie")) return;
        out.push({ u: String(s.u), l: String(s.l || "en") });
    });
    return out;
}
function send(people, build) {
    let sent = 0;
    people.forEach(p => {
        try { require(`${__hooks}/pinn-push.js`).notifyUser(p.u, build(p.l)); sent++; } catch (e) { console.log("[Baby] Push failed: " + e.message); }
    });
    return sent;
}
function authorName(by) {
    if (!by) return "";
    try { return $app.findRecordById("benutzer", String(by)).getString("username") || ""; } catch (e) { return ""; }
}
function kidOf(rec) {
    try { return $app.findRecordById(KIDS, rec.getString("child")); } catch (e) { return null; }
}
// "Medicine: Name" - the kind of entry, plus the one detail that helps (medicine name, milestone, bottle amount, temperature)
function whatText(rec, t) {
    const d = jsonOf(rec.getString("data"), {});
    const type = rec.getString("type");
    const base = t[type] || type;
    let more = "";
    if (type === "feed" && d.kind === "bottle" && Number(d.ml) > 0) more = Math.round(Number(d.ml)) + " ml";
    else if (type === "medicine") more = String(d.name || "").slice(0, 40);
    else if (type === "milestone") more = String(d.title || "").slice(0, 60);
    else if (type === "temp" && Number(d.c) > 0) more = d.c + " °C";
    return more ? base + ": " + more : base;
}

// A new record in baby_entries
function onEntry(rec) {
    if (!on()) return 0;
    const kid = kidOf(rec);
    if (!kid) return 0;
    const start = Date.parse(rec.getString("start"));
    if (isNaN(start) || Date.now() - start > 3 * HOUR) return 0;   // entered late (e.g. sent after being offline): no message
    const by = rec.getString("by");
    const people = recipients(kid, "log", by);
    if (!people.length) return 0;
    const who = authorName(by);
    const type = rec.getString("type");
    return send(people, (lang) => {
        const what = whatText(rec, tx(lang));
        return { titel: (ICON[type] || "👶") + " " + (kid.getString("name") || "?"), text: who ? who + ": " + what : what,
            url: "/?pinnsleep=" + kid.id, tag: "sleep-log-" + kid.id };
    });
}
// A sleep starts (started = true) or ends (started = false)
function onSleep(rec, started) {
    if (!on()) return 0;
    const kid = kidOf(rec);
    if (!kid) return 0;
    const start = Date.parse(rec.getString("start"));
    if (isNaN(start) || Date.now() - start > 12 * HOUR) return 0;
    const by = rec.getString("by");
    const people = recipients(kid, "log", by);
    if (!people.length) return 0;
    return send(people, (lang) => {
        const t = tx(lang);
        const night = rec.getString("kind") === "night";
        const name = kid.getString("name") || "?";
        return { titel: (started ? (night ? "🌙" : "😴") : "☀️") + " " + name, text: fill(started ? t.asleep : t.awake, { name: name }) + (started ? " (" + (night ? t.night : t.nap) + ")" : ""),
            url: "/?pinnsleep=" + kid.id, tag: "sleep-log-" + kid.id };
    });
}

function lastOf(kidId, type) {
    try { return $app.findRecordsByFilter(ENTRIES, "child = {:c} && type = {:t}", "-start", 1, 0, { c: kidId, t: type })[0] || null; } catch (e) { return null; }
}
function asleep(kidId) {
    try { $app.findFirstRecordByFilter(LOGS, "child = {:c} && end = ''", { c: kidId }); return true; } catch (e) { return false; }
}
// Every 5 minutes: thresholds exceeded?
function runWarnings(nowMs) {
    if (!on()) return 0;
    const now = nowMs || Date.now();
    let rows = [];
    try { rows = $app.findRecordsByFilter(KIDS, "id != ''", "", 0, 0); } catch (e) { return 0; }
    let sent = 0;
    rows.forEach(kid => {
        try {
            const cfg = config(kid);
            const marks = jsonOf(kid.getString("warn_sent"), {});
            let changed = false;
            ["feed", "diaper"].forEach(type => {
                const hours = Number(cfg.warn[type]);
                if (!(hours > 0) || hours > 48) return;
                const last = lastOf(kid.id, type);
                if (!last) return;
                if (type === "feed" && last.getString("end") === "") return;   // a breastfeeding runs right now
                const at = Date.parse(last.getString("end") || last.getString("start"));
                if (isNaN(at) || now - at < hours * HOUR || now - at > 3 * 24 * HOUR) return;   // not yet, or the log is old: stay quiet
                if (type === "feed" && asleep(kid.id)) return;                                   // no feeding warning while the child sleeps
                const stamp = last.getString("start");
                if (marks[type] === stamp) return;
                marks[type] = stamp; changed = true;
                sent += send(recipients(kid, "warn", ""), (lang) => {
                    const t = tx(lang);
                    const v = { name: kid.getString("name") || "?", t: dur(t, now - at) };
                    return type === "feed" ? { titel: fill(t.wfT, v), text: fill(t.wfX, v), url: "/?pinnsleep=" + kid.id + "&pinntab=feed", tag: "sleep-warn-feed-" + kid.id }
                        : { titel: fill(t.wdT, v), text: fill(t.wdX, v), url: "/?pinnsleep=" + kid.id + "&pinntab=diaper", tag: "sleep-warn-diaper-" + kid.id };
                });
            });
            if (changed) { kid.set("warn_sent", marks); $app.save(kid); }
        } catch (err) { console.log("[Baby] Warning check failed: " + err.message); }
    });
    return sent;
}

module.exports = { onEntry, onSleep, runWarnings, whatText, dur, L };
