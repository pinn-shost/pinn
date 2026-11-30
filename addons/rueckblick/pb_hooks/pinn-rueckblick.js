// pb_hooks/pinn-rueckblick.js
// Add-on "rueckblick" (the year in review, since pinn. 1.172.0; until 1.171 part of pinn-ausblick.js).
// Not a *.pb.js file -> not loaded as a hook, only through require(): pinn. reaches it through pinn-erweiterungen.js#serverModule
// ("server.module" in addon.json). The outlook of pinn. (pinn-ausblick.js) sends the push on 28 December from 6 p.m. and remembers
// "sent" / "seen" (art "jahr") - only while this add-on is installed and switched on; this module only gives the text.

function yearMessage(lang, year) {
    if (lang === "de") return { titel: "🎁 Euer Jahresrückblick " + year, text: "Ausgaben, gekochte Gerichte und Urlaube – so war euer Jahr." };
    if (lang === "fr") return { titel: "🎁 Votre bilan de l’année " + year, text: "Dépenses, repas cuisinés et voyages – voici votre année." };
    if (lang === "es") return { titel: "🎁 Vuestro resumen del año " + year, text: "Gastos, comidas cocinadas y viajes: así fue vuestro año." };
    if (lang === "it") return { titel: "🎁 Il riepilogo del vostro " + year, text: "Spese, piatti cucinati e viaggi: ecco com’è andato il vostro anno." };
    if (lang === "pt") return { titel: "🎁 O resumo do vosso ano " + year, text: "Despesas, refeições cozinhadas e viagens – assim foi o vosso ano." };
    if (lang === "zh") return { titel: "🎁 你们的 " + year + " 年度回顾", text: "支出、做过的菜和旅行——这就是你们的一年。" };
    if (lang === "ja") return { titel: "🎁 " + year + "年のふりかえり", text: "支出、作った料理、旅行 – 今年のまとめです。" };
    if (lang === "ko") return { titel: "🎁 " + year + "년 돌아보기", text: "지출, 만든 요리, 여행 – 올해를 한눈에 돌아보세요." };
    if (lang === "ru") return { titel: "🎁 Итоги вашего " + year + " года", text: "Расходы, приготовленные блюда и поездки – таким был ваш год." };
    if (lang === "nl") return { titel: "🎁 Jullie jaaroverzicht " + year, text: "Uitgaven, gekookte gerechten en reizen – zo was jullie jaar." };
    if (lang === "tr") return { titel: "🎁 " + year + " yıl özetiniz hazır", text: "Harcamalar, pişirilen yemekler ve geziler – işte yılınız." };
    if (lang === "pl") return { titel: "🎁 Wasze podsumowanie roku " + year, text: "Wydatki, ugotowane dania i wyjazdy – tak wyglądał wasz rok." };
    if (lang === "uk") return { titel: "🎁 Підсумки вашого " + year + " року", text: "Витрати, приготовані страви та подорожі – таким був ваш рік." };
    if (lang === "cs") return { titel: "🎁 Tvůj rok " + year + " v přehledu", text: "Výdaje, uvařená jídla a cesty – takový byl tvůj rok." };
    if (lang === "sv") return { titel: "🎁 Ditt år " + year + " i översikt", text: "Utgifter, lagade måltider och resor – så var ditt år." };
    if (lang === "da") return { titel: "🎁 Dit år " + year + " i overblik", text: "Udgifter, lavede måltider og rejser – sådan var dit år." };
    if (lang === "nb") return { titel: "🎁 Året ditt " + year + " i oversikt", text: "Utgifter, lagde måltider og reiser – slik var året ditt." };
    if (lang === "fi") return { titel: "🎁 Vuotesi " + year + " yhteenveto", text: "Menot, valmistetut ateriat ja matkat – tällainen oli vuotesi." };
    if (lang === "hu") return { titel: "🎁 A te " + year + " éved összefoglalva", text: "Kiadások, elkészített ételek és utazások – ilyen volt az éved." };
    return { titel: "🎁 Your year in review " + year, text: "Expenses, meals cooked and trips – this was your year." };
}

// Called by pinn-ausblick.js: text of the push of an outlook page of this add-on
function outlookPush(lang, art, key) {
    if (art !== "jahr" || !/^\d{4}$/.test(String(key || ""))) return null;
    return yearMessage(lang, String(key));
}

module.exports = { outlookPush, yearMessage };
