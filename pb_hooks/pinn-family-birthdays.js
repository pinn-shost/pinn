// pb_hooks/pinn-family-birthdays.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Birthdays in the family (date of birth from the emergency pass, family data → emergencyPasses):
//   - Push to all OTHER profiles of the family: "🎂 Malea has a birthday today!" - at the same time
//     as the own daily overview (Settings → Notifications, default 07:00). The
//     birthday child themselves gets no message (they get the birthday animation in the app),
//     nor do guest accounts or the main admin. Several birthdays on the same day come in
//     one joint message. Link: /?geburtstag=<member ID> opens the person in pinn.
//   - "Animation already seen" per member and day (only once on all devices):
//       GET  /api/pinn/birthday          { heute, gesehen: [<member ID>, ...] }
//       POST /api/pinn/birthday/seen  { mitglied }
//
// Gentle:
//   - The schedule runs every 5 minutes. It reads the (large) family data at most once a day per
//     family - and only anew if the family data has changed since then (change time).
//   - Marker in pb_data/pinn_family_birthday.json (until 2.0.0 pinn_familie_geburtstag.json – taken over once),
//     entries older than two days are discarded.
//   - After 9 p.m. (e.g. server was off) no more message for the day.
//
// Time: since 1.150.3 the day, the hour and the send time follow the time zone of the receiving profile
// (pinn-time.js; Europe/Berlin without a stored zone). The markers contain the local date, so profiles of one
// family in different time zones never block each other.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const STATUS_FILE = "/pb_data/pinn_family_birthday.json";
const STATUS_FORMER = "/pb_data/pinn_familie_geburtstag.json";
const SEND_UNTIL_HOUR = 21;
const DEFAULT_TIME = "07:00";

module.exports = { runCron, stateFor, markSeen, birthdaysToday };

// ---------------------------------------------------------------------------------------------
// Time of day (clock of the receiving profile, pinn-time.js)
// ---------------------------------------------------------------------------------------------
function wallNow(clock) { return require(`${__hooks}/pinn-time.js`).wallOf(clock); }
function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
function toMin(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

// ---------------------------------------------------------------------------------------------
// Markers in pb_data
// ---------------------------------------------------------------------------------------------
function readStatus() {
    let o = null;
    try { o = require(`${__hooks}/pinn-datafiles.js`).readJson(STATUS_FILE, STATUS_FORMER); } catch (e) { o = null; }
    if (!o || typeof o !== "object") o = { families: {}, sent: {}, seen: {} };
    if (!o.families || typeof o.families !== "object") o.families = {};
    if (!o.sent || typeof o.sent !== "object") o.sent = {};
    if (!o.seen || typeof o.seen !== "object") o.seen = {};
    // entries older than two days are dropped (keys contain the local date, values the time of writing)
    const limit = Date.now() - 2 * 86400000;
    ["sent", "seen"].forEach(k => {
        Object.keys(o[k]).forEach(key => { if (!(Number(o[k][key]) > limit)) delete o[k][key]; });
    });
    Object.keys(o.families).forEach(key => { if (!(Number(o.families[key] && o.families[key].at) > limit)) delete o.families[key]; });
    return o;
}
function writeStatus(s) {
    try {
        $os.writeFile(STATUS_FILE, JSON.stringify(s), 420);
        require(`${__hooks}/pinn-datafiles.js`).written(STATUS_FILE, STATUS_FORMER);
    } catch (e) { console.log("[Birthday] " + STATUS_FILE + " could not be saved: " + e.message); }
}

// ---------------------------------------------------------------------------------------------
// Who has a birthday today?
// ---------------------------------------------------------------------------------------------
function memberName(m) {
    if (!m) return "";
    if (m.displayMode === "role" && m.role) return String(m.role);
    return String(m.name || m.role || "");
}
// List from the family data: [{ id, name, alter }]
function birthdaysFromData(data, w) {
    const members = Array.isArray(data && data.members) ? data.members : [];
    const passes = (data && data.emergencyPasses && typeof data.emergencyPasses === "object") ? data.emergencyPasses : {};
    const out = [];
    members.forEach(m => {
        if (!m || !m.id) return;
        const p = passes[m.id];
        const mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String((p && p.birth) || ""));
        if (!mm) return;
        let bm = Number(mm[2]), bd = Number(mm[3]);
        if (bm === 2 && bd === 29 && !isLeap(w.y)) bd = 28; // 29 February: in other years on the 28th
        if (bm !== w.m || bd !== w.d) return;
        const age = w.y - Number(mm[1]);
        out.push({ id: String(m.id), name: memberName(m), alter: age > 0 && age < 130 ? age : null });
    });
    return out;
}
// With a cache: only read the family data if it has changed today
function birthdaysToday(familyId, status, w) {
    const lib = require(`${__hooks}/pinn-users.js`);
    const stamp = lib.familyDataStamp(familyId);
    const ck = familyId + "|" + w.iso;   // the list depends on the local date
    const c = status.families[ck];
    if (c && c.stamp === stamp && Array.isArray(c.list)) return c.list;
    let data = {};
    try { data = lib.loadFamilyDataFor(familyId) || {}; } catch (e) { data = {}; }
    const list = birthdaysFromData(data, w);
    status.families[ck] = { stamp: stamp, list: list, at: Date.now() };
    status.dirty = true;
    return list;
}

// ---------------------------------------------------------------------------------------------
// Texts (language of the profile)
// ---------------------------------------------------------------------------------------------
function langOf(u) {
    let w = {};
    try { w = require(`${__hooks}/pinn-design.js`).readDesign(u).values || {}; } catch (e) { w = {}; }
    const s = String(w.language || "");
    if (["de", "en", "fr", "es", "it", "pt", "zh", "ja", "ko", "ru", "nl", "tr", "pl", "uk", "cs", "sv", "da", "nb", "fi", "hu"].indexOf(s) >= 0) return s;
    if (/^[a-z]{2}$/.test(s)) return "en";
    const country = String(w.country || "").toUpperCase();
    if (["DE", "AT", "CH", "LI", "LU"].indexOf(country) >= 0) return "de";
    if (["FR", "BE", "MC"].indexOf(country) >= 0) return "fr";
    if (["ES", "MX", "AR", "CO", "CL", "PE"].indexOf(country) >= 0) return "es";
    if (["IT", "SM", "VA"].indexOf(country) >= 0) return "it";
    if (["BR", "PT", "AO", "MZ"].indexOf(country) >= 0) return "pt";
    if (["CN"].indexOf(country) >= 0) return "zh";
    if (["JP"].indexOf(country) >= 0) return "ja";
    if (["KR"].indexOf(country) >= 0) return "ko";
    if (["RU"].indexOf(country) >= 0) return "ru";
    if (["NL", "SR", "AW", "CW", "SX"].indexOf(country) >= 0) return "nl";
    if (["TR"].indexOf(country) >= 0) return "tr";
    if (["PL"].indexOf(country) >= 0) return "pl";
    if (["UA"].indexOf(country) >= 0) return "uk";
    if (["CZ"].indexOf(country) >= 0) return "cs";
    if (["SE", "AX"].indexOf(country) >= 0) return "sv";
    if (["DK", "GL", "FO"].indexOf(country) >= 0) return "da";
    if (["NO", "SJ"].indexOf(country) >= 0) return "nb";
    if (["FI"].indexOf(country) >= 0) return "fi";
    if (["HU"].indexOf(country) >= 0) return "hu";
    return "en";
}
function joinNames(lang, names) {
    if (names.length <= 1) return names[0] || "";
    const and = { de: " und ", en: " and ", fr: " et ", es: " y ", it: " e ", pt: " e ", zh: "和", ja: "と", ko: ", ", ru: " и ", nl: " en ", tr: " ve ", pl: " i ", uk: " і ", cs: " a ", sv: " och ", da: " og ", nb: " og ", fi: " ja ", hu: " és " }[lang] || " and ";
    return names.slice(0, -1).join(", ") + and + names[names.length - 1];
}
function message(lang, list) {
    if (list.length === 1) {
        const b = list[0];
        const n = b.name;
        if (lang === "de") return { title: "🎂 " + n + " hat heute Geburtstag!", text: (b.alter ? n + " wird heute " + b.alter + ". " : "") + "Vergesst nicht zu gratulieren 🎉" };
        if (lang === "fr") return { title: "🎂 C'est l'anniversaire de " + n + " !", text: (b.alter ? n + " a " + b.alter + " ans aujourd'hui. " : "") + "N'oubliez pas de le souhaiter 🎉" };
        if (lang === "es") return { title: "🎂 ¡Hoy es el cumpleaños de " + n + "!", text: (b.alter ? n + " cumple " + b.alter + " años. " : "") + "No olvidéis felicitarle 🎉" };
        if (lang === "it") return { title: "🎂 Oggi è il compleanno di " + n + "!", text: (b.alter ? n + " compie " + b.alter + " anni oggi. " : "") + "Non dimenticate di fare gli auguri 🎉" };
        if (lang === "pt") return { title: "🎂 Hoje é aniversário de " + n + "!", text: (b.alter ? n + " faz " + b.alter + " anos hoje. " : "") + "Não esqueçam de dar os parabéns 🎉" };
        if (lang === "zh") return { title: "🎂 今天是 " + n + " 的生日！", text: (b.alter ? n + " 今天满 " + b.alter + " 岁。" : "") + "别忘了送上祝福 🎉" };
        if (lang === "ja") return { title: "🎂 今日は" + n + "の誕生日です！", text: (b.alter ? n + "は今日で" + b.alter + "歳になります。" : "") + "お祝いを忘れずに 🎉" };
        if (lang === "ko") return { title: "🎂 오늘은 " + n + "님의 생일이에요!", text: (b.alter ? n + "님이 오늘 " + b.alter + "살이 돼요. " : "") + "축하 인사 잊지 마세요 🎉" };
        // Russian: names are never declined, ages are written as an ordinal ("25-й день рождения") to avoid the plural of "год/года/лет"
        if (lang === "ru") return { title: "🎂 Сегодня день рождения: " + n + "!", text: (b.alter ? "Отмечает " + b.alter + "-й день рождения. " : "") + "Не забудьте поздравить 🎉" };
        if (lang === "nl") return { title: "🎂 " + n + " is vandaag jarig!", text: (b.alter ? n + " wordt vandaag " + b.alter + ". " : "") + "Vergeet niet te feliciteren 🎉" };
        if (lang === "tr") return { title: "🎂 Bugün doğum günü: " + n + "!", text: (b.alter ? n + " bugün " + b.alter + " yaşına giriyor. " : "") + "Kutlamayı unutma 🎉" };
        // Polish: names are never declined, the age is written as a number after "wiek" (no "rok/lata/lat" plural)
        if (lang === "pl") return { title: "🎂 Dziś urodziny: " + n + "!", text: (b.alter ? "Wiek: " + b.alter + ". " : "") + "Nie zapomnijcie złożyć życzeń 🎉" };
        // Ukrainian: names are never declined, the age is written as a number after "Вік" (no "рік/роки/років" plural)
        if (lang === "uk") return { title: "🎂 Сьогодні день народження: " + n + "!", text: (b.alter ? "Вік: " + b.alter + ". " : "") + "Не забудьте привітати 🎉" };
        // Czech: names are not declined, the age is written as a number after "věk"
        if (lang === "cs") return { title: "🎂 Dnes má narozeniny: " + n + "!", text: (b.alter ? "Věk: " + b.alter + ". " : "") + "Nezapomeňte popřát 🎉" };
        if (lang === "sv") return { title: "🎂 " + n + " fyller år i dag!", text: (b.alter ? n + " fyller " + b.alter + " i dag. " : "") + "Glöm inte att gratulera 🎉" };
        if (lang === "da") return { title: "🎂 " + n + " har fødselsdag i dag!", text: (b.alter ? n + " fylder " + b.alter + " i dag. " : "") + "Glem ikke at ønske tillykke 🎉" };
        if (lang === "nb") return { title: "🎂 " + n + " har bursdag i dag!", text: (b.alter ? n + " fyller " + b.alter + " i dag. " : "") + "Ikke glem å gratulere 🎉" };
        if (lang === "fi") return { title: "🎂 " + n + " täyttää tänään vuosia!", text: (b.alter ? n + " täyttää tänään " + b.alter + " vuotta. " : "") + "Älä unohda onnitella 🎉" };
        if (lang === "hu") return { title: "🎂 " + n + " ma születésnapos!", text: (b.alter ? n + " ma " + b.alter + " éves. " : "") + "Ne felejtsd el felköszönteni 🎉" };
        return { title: "🎂 It's " + n + "'s birthday today!", text: (b.alter ? n + " turns " + b.alter + " today. " : "") + "Don't forget to say happy birthday 🎉" };
    }
    const names = joinNames(lang, list.map(b => b.name));
    if (lang === "de") return { title: "🎂 Heute haben Geburtstag: " + names, text: "Vergesst nicht zu gratulieren 🎉" };
    if (lang === "fr") return { title: "🎂 Anniversaires aujourd'hui : " + names, text: "N'oubliez pas de les souhaiter 🎉" };
    if (lang === "es") return { title: "🎂 Hoy cumplen años: " + names, text: "No olvidéis felicitarles 🎉" };
    if (lang === "it") return { title: "🎂 Oggi compiono gli anni: " + names, text: "Non dimenticate di fare gli auguri 🎉" };
    if (lang === "pt") return { title: "🎂 Aniversariantes de hoje: " + names, text: "Não esqueçam de dar os parabéns 🎉" };
    if (lang === "zh") return { title: "🎂 今天过生日的人：" + names, text: "别忘了送上祝福 🎉" };
    if (lang === "ja") return { title: "🎂 今日が誕生日の人：" + names, text: "お祝いを忘れずに 🎉" };
    if (lang === "ko") return { title: "🎂 오늘 생일인 사람: " + names, text: "축하 인사 잊지 마세요 🎉" };
    if (lang === "ru") return { title: "🎂 Сегодня день рождения: " + names, text: "Не забудьте поздравить 🎉" };
    if (lang === "nl") return { title: "🎂 Vandaag jarig: " + names, text: "Vergeet niet te feliciteren 🎉" };
    if (lang === "tr") return { title: "🎂 Bugün doğum günü olanlar: " + names, text: "Kutlamayı unutma 🎉" };
    if (lang === "pl") return { title: "🎂 Dziś urodziny mają: " + names, text: "Nie zapomnijcie złożyć życzeń 🎉" };
    if (lang === "uk") return { title: "🎂 Сьогодні день народження: " + names, text: "Не забудьте привітати 🎉" };
    if (lang === "cs") return { title: "🎂 Dnes mají narozeniny: " + names, text: "Nezapomeňte popřát 🎉" };
    if (lang === "sv") return { title: "🎂 Födelsedagar i dag: " + names, text: "Glöm inte att gratulera 🎉" };
    if (lang === "da") return { title: "🎂 Fødselsdage i dag: " + names, text: "Glem ikke at ønske tillykke 🎉" };
    if (lang === "nb") return { title: "🎂 Bursdager i dag: " + names, text: "Ikke glem å gratulere 🎉" };
    if (lang === "fi") return { title: "🎂 Tänään syntymäpäivää viettävät: " + names, text: "Älä unohda onnitella 🎉" };
    if (lang === "hu") return { title: "🎂 Ma születésnaposok: " + names, text: "Ne felejtsd el felköszönteni 🎉" };
    return { title: "🎂 Birthdays today: " + names, text: "Don't forget to say happy birthday 🎉" };
}

// ---------------------------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------------------------
function allUsers() {
    try { return $app.findRecordsByFilter("profiles", "family != ''", "", 0, 0); } catch (e) { return []; }
}
function sendTime(push, u) {
    let st = null;
    try { st = push.readSettings(u); } catch (e) { st = null; }
    const t = toMin(st && st.summaryTime);
    return t == null ? toMin(DEFAULT_TIME) : t;
}

function runCron() {
    const Z = require(`${__hooks}/pinn-time.js`);
    const status = readStatus();
    const users = allUsers().filter(u => {
        const r = u.getString("role");
        return r !== "main_admin" && r !== "guest";
    });
    let push = null;
    let sent = 0;
    users.forEach(u => {
        const familyId = u.getString("family");
        if (!familyId) return;
        // wall clock of the receiving profile (its own time zone)
        const w = wallNow(Z.clockOfUser(u.id, familyId));
        if (w.hour >= SEND_UNTIL_HOUR) return;
        const nowMin = w.hour * 60 + w.min;
        if (nowMin < 4 * 60) return;
        const list = birthdaysToday(familyId, status, w);
        if (!list.length) return;
        const me = u.getString("member");
        const others = list.filter(b => b.id !== me); // the birthday child themselves gets nothing
        if (!others.length) return;
        const key = w.iso + "|" + u.id + "|" + others.map(b => b.id).sort().join(",");
        if (status.sent[key]) return;
        if (!push) push = require(`${__hooks}/pinn-push.js`);
        if (nowMin < sendTime(push, u)) return;
        // remember first: even on an error along the way, the message never comes twice
        status.sent[key] = Date.now();
        status.dirty = true;
        const msg = message(langOf(u), others);
        try {
            sent += push.notifyUser(u.id, {
                title: msg.title, text: msg.text,
                url: "/?birthday=" + encodeURIComponent(others[0].id),
                tag: "birthday-" + w.iso, urgency: "normal",
            }) || 0;
        } catch (e) {
            console.log("[Birthday] Push: " + e.message);
        }
    });
    if (status.dirty) { delete status.dirty; writeStatus(status); }
    if (sent) console.log("[Birthday] " + sent + " birthday push message(s) sent.");
    return { sent: sent };
}

// ---------------------------------------------------------------------------------------------
// For the app: birthday animation only once per member and day (on all devices)
// ---------------------------------------------------------------------------------------------
function stateFor(user) {
    const fam = user.getString("family");
    const w = wallNow(require(`${__hooks}/pinn-time.js`).clockOfUser(user.id, fam));
    const s = readStatus();
    const prefix = fam + "|" + w.iso + "|";
    const seen = Object.keys(s.seen).filter(k => k.indexOf(prefix) === 0).map(k => k.slice(prefix.length));
    return { today: w.iso, seen: seen };
}
function markSeen(user, memberId) {
    const id = String(memberId || "").trim();
    if (!id || id.length > 100 || id.indexOf("|") >= 0) throw new Error(srvMsg("srv.invalidMember"));
    const fam = user.getString("family");
    if (!fam) throw new Error(srvMsg("srv.noFamily"));
    const w = wallNow(require(`${__hooks}/pinn-time.js`).clockOfUser(user.id, fam));
    const s = readStatus();
    s.seen[fam + "|" + w.iso + "|" + id] = Date.now();
    writeStatus(s);
    return stateFor(user);
}
