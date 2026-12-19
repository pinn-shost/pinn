// pb_hooks/pinn-review.js
// Add-on "review" (the year in review, since pinn. 1.172.0; until 1.171 part of the outlook of pinn.; until add-on 2.0.0 "rueckblick"
// with pinn-rueckblick.js).
// Not a *.pb.js file -> not loaded as a hook, only through require(): pinn. reaches it through pinn-addons.js#serverModule
// ("server.module" in addon.json). The outlook of pinn. (pinn-outlook.js) sends the push on 28 December from 6 p.m. and remembers
// "sent" / "seen" (kind "year") - only while this add-on is installed and switched on; this module only gives the text, already in the
// language of the recipient.

function yearMessage(lang, year) {
    if (lang === "de") return { title: "🎁 Euer Jahresrückblick " + year, text: "Ausgaben, gekochte Gerichte und Urlaube – so war euer Jahr." };
    if (lang === "fr") return { title: "🎁 Votre bilan de l’année " + year, text: "Dépenses, repas cuisinés et voyages – voici votre année." };
    if (lang === "es") return { title: "🎁 Vuestro resumen del año " + year, text: "Gastos, comidas cocinadas y viajes: así fue vuestro año." };
    if (lang === "it") return { title: "🎁 Il riepilogo del vostro " + year, text: "Spese, piatti cucinati e viaggi: ecco com’è andato il vostro anno." };
    if (lang === "pt") return { title: "🎁 O resumo do vosso ano " + year, text: "Despesas, refeições cozinhadas e viagens – assim foi o vosso ano." };
    if (lang === "zh") return { title: "🎁 你们的 " + year + " 年度回顾", text: "支出、做过的菜和旅行——这就是你们的一年。" };
    if (lang === "ja") return { title: "🎁 " + year + "年のふりかえり", text: "支出、作った料理、旅行 – 今年のまとめです。" };
    if (lang === "ko") return { title: "🎁 " + year + "년 돌아보기", text: "지출, 만든 요리, 여행 – 올해를 한눈에 돌아보세요." };
    if (lang === "ru") return { title: "🎁 Итоги вашего " + year + " года", text: "Расходы, приготовленные блюда и поездки – таким был ваш год." };
    if (lang === "nl") return { title: "🎁 Jullie jaaroverzicht " + year, text: "Uitgaven, gekookte gerechten en reizen – zo was jullie jaar." };
    if (lang === "tr") return { title: "🎁 " + year + " yıl özetiniz hazır", text: "Harcamalar, pişirilen yemekler ve geziler – işte yılınız." };
    if (lang === "pl") return { title: "🎁 Wasze podsumowanie roku " + year, text: "Wydatki, ugotowane dania i wyjazdy – tak wyglądał wasz rok." };
    if (lang === "uk") return { title: "🎁 Підсумки вашого " + year + " року", text: "Витрати, приготовані страви та подорожі – таким був ваш рік." };
    if (lang === "cs") return { title: "🎁 Tvůj rok " + year + " v přehledu", text: "Výdaje, uvařená jídla a cesty – takový byl tvůj rok." };
    if (lang === "sv") return { title: "🎁 Ditt år " + year + " i översikt", text: "Utgifter, lagade måltider och resor – så var ditt år." };
    if (lang === "da") return { title: "🎁 Dit år " + year + " i overblik", text: "Udgifter, lavede måltider og rejser – sådan var dit år." };
    if (lang === "nb") return { title: "🎁 Året ditt " + year + " i oversikt", text: "Utgifter, lagde måltider og reiser – slik var året ditt." };
    if (lang === "fi") return { title: "🎁 Vuotesi " + year + " yhteenveto", text: "Menot, valmistetut ateriat ja matkat – tällainen oli vuotesi." };
    if (lang === "hu") return { title: "🎁 A te " + year + " éved összefoglalva", text: "Kiadások, elkészített ételek és utazások – ilyen volt az éved." };
    return { title: "🎁 Your year in review " + year, text: "Expenses, meals cooked and trips – this was your year." };
}

// Called by pinn-outlook.js: text of the push of an outlook page of this add-on (kind "year"; "jahr" from pinn. before 2.0.2)
function outlookPush(lang, kind, key) {
    if ((kind !== "year" && kind !== "jahr") || !/^\d{4}$/.test(String(key || ""))) return null;
    return yearMessage(lang, String(key));
}

module.exports = { outlookPush, yearMessage };
