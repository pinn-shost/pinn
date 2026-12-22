// pb_hooks/pinn-whereareyou.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Add-on "location" (since pinn. 1.175.0; until 1.174 part of the core). Switched off (Settings → Add-ons): no new questions.
//
// "Where are you?" (Overview → tile "Family members" → tap a person):
//   - Someone asks a person who is currently not sharing a live location. All profiles that are linked to this
//     family member get a push message (link /?whereAreYou=<ID>).
//   - The person answers in pinn. with their current location (once from the browser - nothing
//     is shared permanently) or with a short reply ("At home", "Be there soon" ...).
//   - Whoever asked gets the reply as a push message and sees it in pinn. on a map.
//
// Data: pb_data/pinn_whereareyou.json (pinn_wobistdu.json until add-on 1.x) - only the last 24 hours, older requests are discarded.
//   [{ id, family, by (profile ID), byMember, byName, to (member ID), toName, time,
//      answer: { time, lat, lon, accuracy, text, who (profile ID) } }]
// At most one open question per asker and person within 2 minutes (no push storm).

const FILE = "/pb_data/pinn_whereareyou.json";
const FILE_FORMER = "/pb_data/pinn_wobistdu.json"; // until add-on 1.x
const KEEP_MS = 24 * 60 * 60 * 1000;
const REPEAT_MS = 2 * 60 * 1000;
const CODES = ["home", "on_way", "soon", "good", "call"];

// Requests and data of add-on 1.x (German keys and codes)
const KEYS = { familie: "family", von: "by", vonMitglied: "byMember", vonName: "byName", an: "to", anName: "toName", zeit: "time", antwort: "answer",
    genau: "accuracy", wer: "who", schon: "already", jetzt: "now", anfragen: "requests", meine: "mine", anMich: "toMe" };
const CODES_FORMER = { zuhause: "home", unterwegs: "on_way", gleich: "soon", gut: "good", anrufen: "call" };
function convert(v, keys, codes) {
    if (Array.isArray(v)) return v.map(x => convert(x, keys, codes));
    if (!v || typeof v !== "object") return v;
    const out = {};
    Object.keys(v).forEach(k => {
        const n = keys[k] || k;
        if (n !== k && Object.prototype.hasOwnProperty.call(v, n)) return;
        out[n] = k === "text" && typeof v[k] === "string" && Object.prototype.hasOwnProperty.call(codes, v[k]) ? codes[v[k]] : convert(v[k], keys, codes);
    });
    return out;
}
function inverse(o) { const r = {}; Object.keys(o).forEach(k => { r[o[k]] = k; }); return r; }
function toNew(v) { return convert(v, KEYS, CODES_FORMER); }
function toFormer(v) { return convert(v, inverse(KEYS), inverse(CODES_FORMER)); }
function fail(code, text) { const e = new Error(text); e.code = code; return e; }

module.exports = { ask, answer, listFor, toNew, toFormer };

function readAll() {
    try {
        const o = require(`${__hooks}/pinn-datafiles.js`).readJson(FILE, FILE_FORMER, toNew);
        if (Array.isArray(o)) return o.filter(x => x && x.id && Date.now() - Number(x.time || 0) < KEEP_MS);
    } catch (e) { /* no file yet */ }
    return [];
}
function writeAll(list) {
    try { $os.writeFile(FILE, JSON.stringify(list.slice(-300)), 420); } catch (e) { console.log("[Where are you] " + FILE + " could not be written: " + e.message); }
}
function newId() { return "w" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function cleanName(v) { return String(v || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, 40); }

function langOf(u) { return require(`${__hooks}/pinn-pushtext.js`).langOfUser(u); }
const CODE_TEXT = {
    de: { home: "🏠 Bin zu Hause", on_way: "🚶 Bin unterwegs", soon: "⏱️ Bin gleich da", good: "👍 Alles gut", call: "📞 Ruf mich an" },
    en: { home: "🏠 I'm at home", on_way: "🚶 I'm on the move", soon: "⏱️ Almost there", good: "👍 All good", call: "📞 Call me" },
    fr: { home: "🏠 Je suis à la maison", on_way: "🚶 Je suis en route", soon: "⏱️ J'arrive bientôt", good: "👍 Tout va bien", call: "📞 Appelle-moi" },
    es: { home: "🏠 Estoy en casa", on_way: "🚶 Estoy en camino", soon: "⏱️ Llego enseguida", good: "👍 Todo bien", call: "📞 Llámame" },
    it: { home: "🏠 Sono a casa", on_way: "🚶 Sono in giro", soon: "⏱️ Arrivo subito", good: "👍 Tutto bene", call: "📞 Chiamami" },
    pt: { home: "🏠 Estou em casa", on_way: "🚶 Estou a caminho", soon: "⏱️ Chego já", good: "👍 Tudo bem", call: "📞 Me ligue" },
    zh: { home: "🏠 我在家", on_way: "🚶 我在路上", soon: "⏱️ 马上到", good: "👍 一切都好", call: "📞 给我打电话" },
    ja: { home: "🏠 家にいます", on_way: "🚶 移動中です", soon: "⏱️ もうすぐ着きます", good: "👍 大丈夫です", call: "📞 電話してください" },
    ko: { home: "🏠 집이에요", on_way: "🚶 이동 중이에요", soon: "⏱️ 곧 도착해요", good: "👍 괜찮아요", call: "📞 전화해 주세요" },
    ru: { home: "🏠 Я дома", on_way: "🚶 Я в пути", soon: "⏱️ Почти на месте", good: "👍 Всё хорошо", call: "📞 Позвони мне" },
    nl: { home: "🏠 Ik ben thuis", on_way: "🚶 Ik ben onderweg", soon: "⏱️ Ben er zo", good: "👍 Alles goed", call: "📞 Bel me" },
    tr: { home: "🏠 Evdeyim", on_way: "🚶 Yoldayım", soon: "⏱️ Neredeyse vardım", good: "👍 Her şey yolunda", call: "📞 Beni ara" },
    pl: { home: "🏠 Jestem w domu", on_way: "🚶 Jestem w drodze", soon: "⏱️ Zaraz będę", good: "👍 Wszystko w porządku", call: "📞 Zadzwoń do mnie" },
    uk: { home: "🏠 Я вдома", on_way: "🚶 Я в дорозі", soon: "⏱️ Майже на місці", good: "👍 Усе добре", call: "📞 Зателефонуй мені" },
    cs: { home: "🏠 Jsem doma", on_way: "🚶 Jsem na cestě", soon: "⏱️ Hned jsem tam", good: "👍 Všechno v pořádku", call: "📞 Zavolej mi" },
    sv: { home: "🏠 Jag är hemma", on_way: "🚶 Jag är på väg", soon: "⏱️ Jag är där snart", good: "👍 Allt är bra", call: "📞 Ring mig" },
    da: { home: "🏠 Jeg er hjemme", on_way: "🚶 Jeg er på vej", soon: "⏱️ Jeg er der snart", good: "👍 Alt er godt", call: "📞 Ring til mig" },
    nb: { home: "🏠 Jeg er hjemme", on_way: "🚶 Jeg er på vei", soon: "⏱️ Jeg er snart der", good: "👍 Alt er bra", call: "📞 Ring meg" },
    fi: { home: "🏠 Olen kotona", on_way: "🚶 Olen matkalla", soon: "⏱️ Olen kohta perillä", good: "👍 Kaikki hyvin", call: "📞 Soita minulle" },
    hu: { home: "🏠 Otthon vagyok", on_way: "🚶 Úton vagyok", soon: "⏱️ Mindjárt ott vagyok", good: "👍 Minden rendben", call: "📞 Hívj fel" },
};
function askMessage(lang, name) {
    const n = name || ({ de: "Jemand", en: "Someone", fr: "Quelqu'un", es: "Alguien", it: "Qualcuno", pt: "Alguém", zh: "有人", ja: "誰か", ko: "누군가", ru: "Кто-то", nl: "Iemand", tr: "Biri", pl: "Ktoś", uk: "Хтось", cs: "Někdo", sv: "Någon", da: "Nogen", nb: "Noen", fi: "Joku", hu: "Valaki" }[lang]);
    if (lang === "de") return { title: "📍 " + n + " fragt: Wo bist du?", text: "Tippe hier, um deinen Standort zu schicken oder kurz zu antworten." };
    if (lang === "fr") return { title: "📍 " + n + " demande : où es-tu ?", text: "Touche ici pour envoyer ta position ou répondre en un mot." };
    if (lang === "es") return { title: "📍 " + n + " pregunta: ¿dónde estás?", text: "Toca aquí para enviar tu ubicación o responder rápido." };
    if (lang === "it") return { title: "📍 " + n + " chiede: dove sei?", text: "Tocca qui per inviare la tua posizione o rispondere al volo." };
    if (lang === "pt") return { title: "📍 " + n + " pergunta: onde você está?", text: "Toque aqui para enviar sua localização ou responder rápido." };
    if (lang === "zh") return { title: "📍 " + n + " 问：你在哪里？", text: "点按这里发送你的位置或快速回复。" };
    if (lang === "ja") return { title: "📍 " + n + "から：今どこ？", text: "タップして位置を送るか、ひとことで返信できます。" };
    if (lang === "ko") return { title: "📍 " + n + "님이 물어요: 어디야?", text: "여기를 탭해 위치를 보내거나 짧게 답하세요." };
    if (lang === "ru") return { title: "📍 " + n + " спрашивает: где ты?", text: "Нажмите здесь, чтобы отправить местоположение или коротко ответить." };
    if (lang === "nl") return { title: "📍 " + n + " vraagt: waar ben je?", text: "Tik hier om je locatie te sturen of kort te antwoorden." };
    if (lang === "tr") return { title: "📍 " + n + " soruyor: neredesin?", text: "Konumunu göndermek veya kısaca yanıtlamak için buraya dokun." };
    if (lang === "pl") return { title: "📍 " + n + " pyta: gdzie jesteś?", text: "Dotknij tutaj, aby wysłać swoją lokalizację lub krótko odpowiedzieć." };
    if (lang === "uk") return { title: "📍 " + n + " питає: де ти?", text: "Торкнись тут, щоб надіслати місцезнаходження або коротко відповісти." };
    if (lang === "cs") return { title: "📍 " + n + " se ptá: kde jsi?", text: "Klepni sem a pošli svou polohu nebo krátce odpověz." };
    if (lang === "sv") return { title: "📍 " + n + " frågar: var är du?", text: "Tryck här för att skicka din position eller svara kort." };
    if (lang === "da") return { title: "📍 " + n + " spørger: hvor er du?", text: "Tryk her for at sende din position eller svar kort." };
    if (lang === "nb") return { title: "📍 " + n + " spør: hvor er du?", text: "Trykk her for å sende posisjonen din eller svar kort." };
    if (lang === "fi") return { title: "📍 " + n + " kysyy: missä olet?", text: "Napauta tästä lähettääksesi sijaintisi tai vastaa lyhyesti." };
    if (lang === "hu") return { title: "📍 " + n + " kérdezi: hol vagy?", text: "Koppints ide a helyzeted elküldéséhez, vagy válaszolj röviden." };
    return { title: "📍 " + n + " asks: where are you?", text: "Tap here to send your location or a quick reply." };
}
function answerMessage(lang, name, a) {
    const n = name || ({ de: "Jemand", en: "Someone", fr: "Quelqu'un", es: "Alguien", it: "Qualcuno", pt: "Alguém", zh: "有人", ja: "誰か", ko: "누군가", ru: "Кто-то", nl: "Iemand", tr: "Biri", pl: "Ktoś", uk: "Хтось", cs: "Někdo", sv: "Någon", da: "Nogen", nb: "Noen", fi: "Joku", hu: "Valaki" }[lang]);
    const t = a.text ? ((CODE_TEXT[lang] || CODE_TEXT.en)[a.text] || ("„" + a.text + "“")) : "";
    if (lang === "de") return { title: "📍 " + n + " hat geantwortet", text: a.lat != null ? "Standort geschickt – tippe zum Ansehen." : t };
    if (lang === "fr") return { title: "📍 " + n + " a répondu", text: a.lat != null ? "Position envoyée – touche pour la voir." : t };
    if (lang === "es") return { title: "📍 " + n + " ha respondido", text: a.lat != null ? "Ubicación enviada: toca para verla." : t };
    if (lang === "it") return { title: "📍 " + n + " ha risposto", text: a.lat != null ? "Posizione inviata: tocca per vederla." : t };
    if (lang === "pt") return { title: "📍 " + n + " respondeu", text: a.lat != null ? "Localização enviada – toque para ver." : t };
    if (lang === "zh") return { title: "📍 " + n + " 回复了", text: a.lat != null ? "位置已发送——点按查看。" : t };
    if (lang === "ja") return { title: "📍 " + n + "から返信がありました", text: a.lat != null ? "位置が送られました – タップして表示。" : t };
    if (lang === "ko") return { title: "📍 " + n + "님이 답했어요", text: a.lat != null ? "위치를 보냈어요 – 탭해서 보기." : t };
    if (lang === "ru") return { title: "📍 " + n + " ответил(а)", text: a.lat != null ? "Местоположение отправлено – нажмите, чтобы посмотреть." : t };
    if (lang === "nl") return { title: "📍 " + n + " heeft geantwoord", text: a.lat != null ? "Locatie gestuurd – tik om te bekijken." : t };
    if (lang === "tr") return { title: "📍 " + n + " yanıtladı", text: a.lat != null ? "Konum gönderildi – görmek için dokun." : t };
    if (lang === "pl") return { title: "📍 " + n + ": odpowiedź", text: a.lat != null ? "Lokalizacja wysłana – dotknij, aby zobaczyć." : t };
    if (lang === "uk") return { title: "📍 " + n + ": відповідь", text: a.lat != null ? "Місцезнаходження надіслано – торкнись, щоб переглянути." : t };
    if (lang === "cs") return { title: "📍 " + n + ": odpověď", text: a.lat != null ? "Poloha odeslána – klepnutím zobrazíš." : t };
    if (lang === "sv") return { title: "📍 " + n + ": svar", text: a.lat != null ? "Position skickad – tryck för att visa." : t };
    if (lang === "da") return { title: "📍 " + n + ": svar", text: a.lat != null ? "Position sendt – tryk for at se." : t };
    if (lang === "nb") return { title: "📍 " + n + ": svar", text: a.lat != null ? "Posisjon sendt – trykk for å se." : t };
    if (lang === "fi") return { title: "📍 " + n + ": vastaus", text: a.lat != null ? "Sijainti lähetetty – napauta nähdäksesi." : t };
    if (lang === "hu") return { title: "📍 " + n + ": válasz", text: a.lat != null ? "Helyzet elküldve – koppints a megtekintéshez." : t };
    return { title: "📍 " + n + " replied", text: a.lat != null ? "Location sent – tap to view." : t };
}

function targetsFor(familyId, memberId) {
    try {
        return $app.findRecordsByFilter("profiles", "family = {:f} && member = {:m} && role != 'guest'", "", 0, 0, { f: familyId, m: memberId });
    } catch (e) { return []; }
}

// Ask a question
function ask(e, body) {
    const u = e.auth;
    const fam = u.getString("family");
    if (!fam || u.getString("role") === "guest") throw fail("not_allowed", "Not allowed.");
    let enabled = true;
    try { enabled = require(`${__hooks}/pinn-addons.js`).isOn("location"); } catch (err) { enabled = true; }
    if (!enabled) throw fail("off", "The add-on \"Location\" is switched off.");
    const to = String((body && body.to) || "").trim().slice(0, 100);
    if (!to) throw fail("no_member", "Please choose a person.");
    if (to === u.getString("member")) throw fail("self", "That is yourself.");
    const targets = targetsFor(fam, to);
    if (!targets.length) throw fail("no_profile", "This person has no profile in pinn. - please call them.");
    const list = readAll();
    const now = Date.now();
    const same = list.filter(x => x.family === fam && x.by === u.id && x.to === to && !x.answer && now - Number(x.time) < REPEAT_MS).pop();
    if (same) return { id: same.id, already: true };
    const item = {
        id: newId(), family: fam, by: u.id, byMember: u.getString("member"), byName: cleanName(body.name),
        to: to, toName: cleanName(body.toName), time: now, answer: null,
    };
    list.push(item);
    writeAll(list);
    let sent = 0;
    try {
        const push = require(`${__hooks}/pinn-push.js`);
        targets.forEach(t => {
            const msg = askMessage(langOf(t), item.byName);
            try { sent += push.notifyUser(t.id, { title: msg.title, text: msg.text, url: "/?whereAreYou=" + item.id, tag: "whereareyou-" + item.id, urgency: "high", raw: true }) || 0; } catch (err) { /* next profile */ }
        });
    } catch (err) {
        console.log("[Where are you] Push: " + err.message);
    }
    return { id: item.id, push: sent };
}

// Answer (only the person asked)
function answer(e, body) {
    const u = e.auth;
    const fam = u.getString("family");
    const id = String((body && body.id) || "");
    const list = readAll();
    const item = list.find(x => x.id === id && x.family === fam);
    if (!item) throw fail("question_gone", "This question is no longer there.");
    if (item.to !== u.getString("member")) throw fail("not_allowed", "Not allowed.");
    const a = { time: Date.now(), who: u.id, lat: null, lon: null, accuracy: null, text: "" };
    const lat = Number(body.lat), lon = Number(body.lon);
    if (body.lat != null && isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)) {
        a.lat = Math.round(lat * 1e6) / 1e6;
        a.lon = Math.round(lon * 1e6) / 1e6;
        const g = Number(body.accuracy);
        a.accuracy = isFinite(g) && g > 0 ? Math.round(g) : null;
    } else {
        const t = String(body.text || "").trim();
        if (CODES.indexOf(t) >= 0) a.text = t;
        else if (t) a.text = t.replace(/[\r\n\t]+/g, " ").slice(0, 80);
        else throw fail("no_answer", "No answer.");
    }
    item.answer = a;
    if (body.name) item.toName = cleanName(body.name);
    writeAll(list);
    let sent = 0;
    try {
        const asker = $app.findRecordById("profiles", item.by);
        const msg = answerMessage(langOf(asker), item.toName, a);
        sent = require(`${__hooks}/pinn-push.js`).notifyUser(item.by, { title: msg.title, text: msg.text, url: "/?whereAreYou=" + item.id, tag: "whereareyou-" + item.id, urgency: "high", raw: true }) || 0;
    } catch (err) {
        console.log("[Where are you] Push of the answer: " + err.message);
    }
    return { ok: true, push: sent };
}

// For the app: own questions (with answers) and questions to me, last 24 hours
function listFor(e) {
    const u = e.auth;
    const fam = u.getString("family");
    const me = u.getString("member");
    const items = readAll().filter(x => x.family === fam && (x.by === u.id || (me && x.to === me))).map(x => ({
        id: x.id, by: x.by, byMember: x.byMember || "", byName: x.byName || "", to: x.to, toName: x.toName || "",
        time: x.time, answer: x.answer || null, mine: x.by === u.id, toMe: !!me && x.to === me,
    }));
    return { now: Date.now(), requests: items };
}
