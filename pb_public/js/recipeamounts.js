/* pinn. – Recipe times, quantities & scaling (js/recipeamounts.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: total time and duration display (totalTime, formatRecipeDuration), recognising and converting leading quantities of
   ingredient lines (parseLeadingQuantity, applyUnitConversion, formatScaledNumber, scaleIngredientLine; units of all app
   languages in RECIPE_UNITS / recipeUnitAt, since 1.170.0), sub-headings
   (isLikelyGroupHeader), the ingredient/step list (renderRecipeItemsHtml) and the servings control of the recipe form
   (getFormServings, setFormServings). Used by the recipe popup, the recipe pages and the shopping list. */

function totalTime(r) { return (r.prepTime || 0) + (r.cookTime || 0); }

// From 60 minutes on it is shown in hours, rounded to 15-minute steps - if it was actually
// rounded (not a round value like 90 or 120 minutes), a ~ is put in front.
function formatRecipeDuration(totalMinutes) {
  if (!totalMinutes) return null;
  if (totalMinutes < 60) return tk('recipe.minutes', { n: totalMinutes });
  const rounded = Math.round(totalMinutes / 15) * 15;
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  const timeStr = mins === 0 ? tk('recipe.hours', { n: hours }) : tk('recipe.hours', { n: hours }) + ' ' + tk('recipe.minutes', { n: mins });
  return (rounded !== totalMinutes ? '~' : '') + timeStr;
}

/* ---------- Units in all app languages (since 1.170.0) ----------
   One table for recipes, shopping list, pantry and price per serving. "to" converts for adding up and comparing
   (spoons and cups to ml, ounces and pounds to g); the recipe itself keeps showing the unit it was written with.
   unit: canonical id (g, kg, ml, l = weight/volume; pc = something countable). cs: words that only count with
   exactly this spelling ("T" tablespoon, "t" teaspoon). */
const RECIPE_UNITS = [
  { unit: 'g', w: ['g', 'gr', 'gr.', 'gramm', 'gram', 'grams', 'gramme', 'grammes', 'gramo', 'gramos', 'grammo', 'grammi', 'grama', 'gramas', 'gramy', 'gramów',
    'грамм', 'грамма', 'граммов', 'гр', 'г', 'грам', 'грами', 'gramů', 'grammaa', 'gramma', '克', 'グラム', '그램'] },
  { unit: 'kg', w: ['kg', 'kilo', 'kilos', 'kilogramm', 'kilogram', 'kilograms', 'kilogramme', 'kilogramo', 'chilo', 'chilogrammo', 'quilo', 'кг', 'килограмм', 'кілограм', 'kilogramů', 'kiloa', '公斤', '千克', 'キロ', '킬로그램', '킬로'] },
  { unit: 'mg', w: ['mg'] },
  { unit: 'ml', w: ['ml', 'mL', 'milliliter', 'millilitre', 'millilitres', 'mililitro', 'mililitros', 'millilitro', 'millilitri', 'mililitr', 'мл', 'миллилитр', 'мілілітр', 'mililitrů', 'millilitraa', '毫升', 'ミリリットル', '밀리리터', 'cc'] },
  { unit: 'l', w: ['l', 'L', 'ltr', 'liter', 'litre', 'litres', 'liters', 'litro', 'litros', 'litri', 'litr', 'litry', 'litrów', 'литр', 'литра', 'литров', 'л', 'літр', 'літра', 'litrů', 'litraa', 'litra', '升', '公升', 'リットル', '리터'] },
  { unit: 'ml', to: 10, w: ['cl', 'centiliter', 'centilitre', 'cL', 'сл'] },
  { unit: 'ml', to: 100, w: ['dl', 'dL', 'deciliter', 'decilitre', 'децилитр', 'дл'] },
  { unit: 'ml', to: 15, w: ['EL', 'Esslöffel', 'Essl.', 'tbsp', 'tbs', 'tblsp', 'tablespoon', 'tablespoons', 'c. à s.', 'c.à.s.', 'càs', 'cuillère à soupe', 'cuillères à soupe',
    'cuil. à soupe', 'cucharada', 'cucharadas', 'cda', 'cdas', 'cucchiaio', 'cucchiai', 'colher de sopa', 'colheres de sopa', 'c. de sopa', 'eetlepel', 'eetlepels', 'el',
    'łyżka', 'łyżki', 'łyżek', 'ст. л.', 'ст.л.', 'ст л', 'столовая ложка', 'столовые ложки', 'столовых ложек', 'yemek kaşığı', 'yk', 'столова ложка', 'столові ложки',
    'lžíce', 'lžíci', 'msk', 'matsked', 'matskedar', 'spsk', 'spiseskefuld', 'spiseskefulde', 'ss', 'spiseskje', 'spiseskjeer', 'rkl', 'ruokalusikka', 'ruokalusikallista',
    'ek', 'evőkanál', 'evőkanálnyi', '大さじ', '大匙', '汤匙', '大勺', '큰술', '큰스푼', '밥숟가락'], cs: ['T', 'Tbsp', 'Tbs', 'EL', 'El'] },
  { unit: 'ml', to: 5, w: ['TL', 'Teelöffel', 'Teel.', 'tsp', 'teaspoon', 'teaspoons', 'c. à c.', 'c.à.c.', 'càc', 'cuillère à café', 'cuillères à café', 'cuil. à café',
    'cucharadita', 'cucharaditas', 'cdta', 'cdtas', 'cucchiaino', 'cucchiaini', 'colher de chá', 'colheres de chá', 'c. de chá', 'theelepel', 'theelepels', 'tl',
    'łyżeczka', 'łyżeczki', 'łyżeczek', 'ч. л.', 'ч.л.', 'ч л', 'чайная ложка', 'чайные ложки', 'чайных ложек', 'çay kaşığı', 'çk', 'чайна ложка', 'чайні ложки',
    'lžička', 'lžičky', 'lžiček', 'tsk', 'tesked', 'teskedar', 'teskefuld', 'teskefulde', 'ts', 'teskje', 'teskjeer', 'tl', 'teelusikka', 'teelusikallista',
    'kk', 'kávéskanál', 'kávéskanálnyi', 'mk', 'mokkáskanál', '小さじ', '小匙', '茶匙', '小勺', '작은술', '작은스푼', '티스푼'], cs: ['t', 'TL', 'Tl'] },
  { unit: 'ml', to: 240, w: ['cup', 'cups', 'Tasse', 'Tassen', 'tasse', 'tasses', 'taza', 'tazas', 'tazza', 'tazze', 'xícara', 'xícaras', 'chávena', 'chávenas', 'kopje', 'kopjes',
    'szklanka', 'szklanki', 'szklanek', 'стакан', 'стакана', 'стаканов', 'su bardağı', 'sb', 'склянка', 'склянки', 'hrnek', 'hrnky', 'hrnku', 'kopp', 'koppar', 'kop',
    'kopper', 'kuppi', 'kupillinen', 'bögre', 'bögrényi', '杯'] },
  { unit: 'ml', to: 200, w: ['カップ', '컵'] },
  { unit: 'ml', to: 29.57, w: ['fl oz', 'fl. oz.', 'fl.oz.', 'floz', 'fluid ounce', 'fluid ounces'] },
  { unit: 'ml', to: 568, w: ['pint', 'pints', 'pt'] },
  { unit: 'g', to: 28.35, w: ['oz', 'ounce', 'ounces', 'onza', 'onzas', 'oncia', 'once', 'унция'] },
  { unit: 'g', to: 453.6, w: ['lb', 'lbs', 'pound', 'pounds', 'libra', 'libras', 'фунт'] },
  { unit: 'g', to: 1, pinch: true, w: ['Prise', 'Prisen', 'Msp', 'Msp.', 'Messerspitze', 'Messerspitzen', 'pinch', 'pinches', 'dash', 'pincée', 'pincées', 'pizca', 'pizcas',
    'pizzico', 'pizzichi', 'pitada', 'pitadas', 'snufje', 'snufjes', 'mespuntje', 'szczypta', 'szczypty', 'щепотка', 'щепотки', 'щепоть', 'tutam', 'дрібка', 'дрібки',
    'špetka', 'špetky', 'nypa', 'nypor', 'knivsudd', 'knivspids', 'knivspidser', 'klype', 'knivsodd', 'ripaus', 'hyppysellinen', 'csipet', 'csipetnyi', 'késhegynyi',
    'ひとつまみ', '一撮', '꼬집'] },
  { unit: 'pc', w: ['Stück', 'Stk', 'Stk.', 'St.', 'piece', 'pieces', 'pc', 'pcs', 'pièce', 'pièces', 'pieza', 'piezas', 'pezzo', 'pezzi', 'peça', 'peças', 'stuk', 'stuks',
    'sztuka', 'sztuki', 'sztuk', 'szt', 'szt.', 'штука', 'штуки', 'штук', 'шт', 'шт.', 'adet', 'ad.', 'kus', 'kusy', 'kusů', 'ks', 'styck', 'st', 'stk', 'stykke', 'stykker',
    'kpl', 'kappale', 'kappaletta', 'db', 'darab', '個', '个', '只', '颗', '枚', '本', '개', '알'] },
  { unit: 'pc', w: ['Dose', 'Dosen', 'can', 'cans', 'tin', 'tins', 'boîte', 'boîtes', 'lata', 'latas', 'lattina', 'barattolo', 'blik', 'blikken', 'puszka', 'puszki',
    'банка', 'банки', 'kutu', 'konserve', 'plechovka', 'plechovky', 'burk', 'burkar', 'dåse', 'dåser', 'boks', 'bokser', 'tölkki', 'purkki', 'doboz', 'konzerv', '罐', '缶', '캔'] },
  { unit: 'pc', w: ['Pck', 'Pck.', 'Pkg', 'Päckchen', 'Packung', 'Packungen', 'Beutel', 'pack', 'packs', 'packet', 'packets', 'package', 'sachet', 'sachets', 'paquet',
    'paquets', 'sobre', 'sobres', 'paquete', 'paquetes', 'bustina', 'bustine', 'confezione', 'pacote', 'pacotes', 'saqueta', 'zakje', 'zakjes', 'pak', 'pakje', 'opakowanie',
    'torebka', 'paczka', 'пакет', 'пакетик', 'пакета', 'упаковка', 'paket', 'пакетика', 'balení', 'sáček', 'sáčky', 'balíček', 'förpackning', 'påse', 'pakke', 'pakker',
    'brev', 'pose', 'pakkaus', 'pussi', 'pussia', 'csomag', 'tasak', '袋', '包', 'パック', '봉지', '팩'] },
  { unit: 'pc', w: ['Bund', 'bunch', 'bunches', 'botte', 'bottes', 'manojo', 'manojos', 'mazzo', 'mazzetto', 'maço', 'maços', 'bos', 'bosje', 'pęczek', 'pęczki', 'пучок',
    'пучка', 'demet', 'svazek', 'svazky', 'knippe', 'bundt', 'bunt', 'nippu', 'csokor', '把', '束', '단'] },
  { unit: 'pc', w: ['Zehe', 'Zehen', 'clove', 'cloves', 'gousse', 'gousses', 'diente', 'dientes', 'spicchio', 'spicchi', 'dente', 'dentes', 'teen', 'teentje', 'teentjes',
    'ząbek', 'ząbki', 'ząbków', 'зубчик', 'зубчика', 'зубчиков', 'diş', 'зубчики', 'stroužek', 'stroužky', 'klyfta', 'klyftor', 'fed', 'båt', 'fedd', 'kynsi', 'kynttä',
    'gerezd', 'gerezdet', '瓣', '片', '쪽'] },
  { unit: 'pc', w: ['Scheibe', 'Scheiben', 'slice', 'slices', 'tranche', 'tranches', 'rebanada', 'rebanadas', 'loncha', 'lonchas', 'fetta', 'fette', 'fatia', 'fatias',
    'plak', 'plakje', 'plakjes', 'plaster', 'plastry', 'plasterek', 'plasterki', 'ломтик', 'ломтика', 'ломтиков', 'dilim', 'скибка', 'скибки', 'plátek', 'plátky',
    'skiva', 'skivor', 'skive', 'skiver', 'viipale', 'viipaletta', 'szelet', '장'] },
  { unit: 'pc', w: ['Stange', 'Stangen', 'Stängel', 'Stiel', 'Stiele', 'Zweig', 'Zweige', 'stalk', 'stalks', 'stick', 'sticks', 'sprig', 'sprigs', 'branche', 'branches',
    'brin', 'brins', 'rama', 'ramas', 'ramita', 'ramitas', 'tallo', 'tallos', 'gambo', 'gambi', 'rametto', 'rametti', 'talo', 'talos', 'raminho', 'stengel', 'stengels',
    'takje', 'takjes', 'łodyga', 'łodygi', 'gałązka', 'gałązki', 'стебель', 'стебля', 'веточка', 'веточки', 'sap', 'dal', 'стебло', 'гілочка', 'stonek', 'snítka',
    'snítky', 'stjälk', 'stjälkar', 'kvist', 'kvistar', 'stilk', 'stilke', 'kvister', 'varsi', 'vartta', 'oksa', 'oksaa', 'szár', 'ágacska', '根', '대', '줄기'] },
  { unit: 'pc', w: ['Handvoll', 'handful', 'handfuls', 'poignée', 'poignées', 'puñado', 'puñados', 'manciata', 'manciate', 'punhado', 'punhados', 'handvol', 'garść',
    'garście', 'горсть', 'горсти', 'avuç', 'жменя', 'жмені', 'hrst', 'hrsti', 'näve', 'nävar', 'håndfuld', 'neve', 'kourallinen', 'kourallista', 'marék', 'maréknyi', '一握り', '줌'] },
  { unit: 'pc', w: ['Glas', 'Gläser', 'Becher', 'Flasche', 'Flaschen', 'Tropfen', 'Schuss', 'Spritzer', 'Würfel', 'Blatt', 'Blätter', 'Kopf', 'Köpfe', 'Knolle', 'Knollen',
    'Tüte', 'Tüten', 'jar', 'jars', 'bottle', 'bottles', 'drop', 'drops', 'leaf', 'leaves', 'head', 'heads', 'cube', 'cubes', 'pot', 'bocal', 'bouteille', 'goutte', 'gouttes',
    'feuille', 'feuilles', 'tête', 'cube', 'frasco', 'botella', 'gota', 'gotas', 'hoja', 'hojas', 'cabeza', 'vasetto', 'bottiglia', 'goccia', 'gocce', 'foglia', 'foglie',
    'testa', 'cespo', 'frasco', 'garrafa', 'folha', 'folhas', 'cabeça', 'pot', 'potje', 'fles', 'druppel', 'druppels', 'blad', 'blaadjes', 'krop', 'słoik', 'butelka',
    'kropla', 'krople', 'liść', 'liście', 'główka', 'kostka', 'банка', 'бутылка', 'капля', 'капли', 'лист', 'листа', 'листья', 'кочан', 'головка', 'кубик', 'kavanoz',
    'şişe', 'damla', 'yaprak', 'baş', 'küp', 'пляшка', 'крапля', 'краплі', 'листок', 'головка', 'kubík', 'sklenice', 'láhev', 'kapka', 'kapky', 'list', 'listy', 'hlávka',
    'burk', 'flaska', 'droppe', 'droppar', 'blad', 'huvud', 'glas', 'flaske', 'dråbe', 'dråber', 'hoved', 'flaske', 'dråpe', 'dråper', 'hode', 'lasi', 'pullo', 'tippa',
    'tippaa', 'lehti', 'lehteä', 'kerä', 'üveg', 'csepp', 'levél', 'fej', 'kocka', '瓶', '滴', '叶', '頭', '玉', '병', '방울', '잎', '포기'] },
];

// Unit index: every spelling once, longest first ("cuillère à soupe" before "c"), built on first use
let recipeUnitIdx = null;
const RECIPE_CJK = /[぀-ヿ㐀-鿿가-힯]/;
function recipeUnitIndex() {
  if (recipeUnitIdx) return recipeUnitIdx;
  const rows = [];
  RECIPE_UNITS.forEach(u => {
    (u.w || []).forEach(w => rows.push({ w, low: w.toLowerCase(), u, cs: false }));
    (u.cs || []).forEach(w => rows.push({ w, low: w, u, cs: true }));
  });
  rows.sort((a, b) => b.w.length - a.w.length);
  recipeUnitIdx = rows;
  return rows;
}
// Unit at the start of a text ("EL Zucker", "cups flour", "大さじ"): { text, unit, to, pinch, len } – len also covers
// a dot and the spaces after it. A Latin/Cyrillic unit must end there ("2 garlic" is no "g").
function recipeUnitAt(rest) {
  const s = String(rest || '');
  if (!s) return null;
  const low = s.toLowerCase();
  for (const r of recipeUnitIndex()) {
    if (r.cs ? !s.startsWith(r.w) : !low.startsWith(r.low)) continue;
    const next = s.charAt(r.w.length);
    if (next && !RECIPE_CJK.test(r.w) && !/[\s.,;:()/]/.test(next)) continue;
    let len = r.w.length;
    if (s.charAt(len) === '.' && !r.w.endsWith('.')) len++;
    len += (/^\s*/.exec(s.slice(len)) || [''])[0].length;
    return { text: s.slice(0, r.w.length), unit: r.u.unit, to: r.u.to || 0, pinch: !!r.u.pinch, len };
  }
  return null;
}
// Unit at the end of a text ("砂糖 大さじ" + "1"): same result, index = where the unit starts
function recipeUnitAtEnd(text) {
  const s = String(text || '');
  const low = s.toLowerCase();
  for (const r of recipeUnitIndex()) {
    if (r.cs ? !s.endsWith(r.w) : !low.endsWith(r.low)) continue;
    const i = s.length - r.w.length;
    const prev = s.charAt(i - 1);
    if (i <= 0 || (!RECIPE_CJK.test(r.w) && !/\s/.test(prev))) continue;
    return { text: s.slice(i), unit: r.u.unit, to: r.u.to || 0, pinch: !!r.u.pinch, index: i };
  }
  return null;
}
// "2 cups of flour", "2 tazas de harina": the little word after the unit does not belong to the name
const RECIPE_UNIT_OF = /^(?:(?:of|de|di|del|della|dello|da|do|van|av|af|ze|z)\s+|d['’]\s*|l['’]\s*)/i;

// Converts spoons, cups, ounces … to ml or g, so they can be added up with ml/g amounts of the same ingredient on the
// shopping list instead of staying a separate unit (1 EL = 15 ml, 1 TL = 5 ml, 1 cup = 240 ml, 1 oz = 28.35 g …).
function applyUnitConversion(min, max, rest) {
  const u = recipeUnitAt(rest);
  if (!u || !u.to) return { min, max, rest };
  const name = rest.slice(u.len).replace(RECIPE_UNIT_OF, '');
  return { min: min * u.to, max: max * u.to, rest: u.unit + ' ' + name };
}

// Recognises the quantity of an ingredient line. Returns {min, max, rest, pre, post} - for a fixed number min===max, for
// a range ("1-2 Zwiebeln", "2 to 3", "1〜2") min<max, so ranges are carried on correctly when summing over several recipes
// (3 + "1 bis 2" = 4-5). rest = unit + name for adding up (spoons etc. converted, see above); pre/post = the line around
// the number as written, so scaling keeps the original unit ("2 EL" -> "3 EL", "砂糖 大さじ1" -> "砂糖 大さじ1.5").
// Also recognises mixed numbers ("2 1/2"), fractions ("1/2", "½"), decimals (point or comma), a leading "oder"/"or"/"ou" …
// (alternative ingredient), a pinch in all app languages, and quantities after the name – usual in Chinese, Japanese and
// Korean recipes ("鸡蛋 2个"), elsewhere only together with a unit ("Hähnchenbrust 500 g").
const RECIPE_OR = /^(?:oder|or|ou|o|of|lub|albo|или|veya|ya da|або|nebo|eller|tai|vagy|或|または|또는)\s+/i;
const RECIPE_RANGE = '(?:-|~|〜|～|bis|to|à|a|tot|till|til|do|до|ile|až)';
const RECIPE_ARTICLE = '(?:eine|ein|einer|a|an|one|une|un|una|uma|um|een|ett|en|et|egy|bir|jedna|jeden|одна|одну|одна)';
let recipePinchRe = null;
function recipePinchPattern() {
  if (recipePinchRe) return recipePinchRe;
  const words = recipeUnitIndex().filter(r => r.u.pinch).map(r => r.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  recipePinchRe = new RegExp(`^(?:(\\d+)\\s+)?(?:${RECIPE_ARTICLE}\\s+)?(${words.join('|')})(?![\\p{L}])\\.?\\s*(?:(?:of|de|d'|di|van|av|af)\\s+)?(.*)$`, 'iu');
  return recipePinchRe;
}
function parseLeadingQuantity(rawLine) {
  // "oder 200g Butter" -> treat like "200g Butter", only the prefix has to go, quantity and name
  // already follow in the right order.
  let line = String(rawLine || '').replace(RECIPE_OR, '');
  // Allow different dash variants (– — minus) as range separator, not only the
  // plain hyphen - this often comes from copied/pasted recipes and used to be
  // not recognised as a range but pulled the second number into the rest text.
  line = line.replace(/[‒–—−]/g, '-');
  // Full-width digits (Ｏ１２) of Chinese/Japanese input become normal ones
  line = line.replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).replace(/[．]/g, '.').replace(/[／]/g, '/');
  // Convert Unicode fraction characters ("½ Zwiebel", "1½ Tassen") to decimals before the other
  // patterns (which rely on normal digits "1/2") try to match - the character is
  // invisible to \d and used to be missed completely (counted as "no quantity recognised").
  const UNICODE_FRACTIONS = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1/3, '⅔': 2/3, '⅕': 0.2, '⅖': 0.4, '⅗': 0.6, '⅘': 0.8, '⅙': 1/6, '⅚': 5/6, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };
  line = line.replace(/(\d+)?\s?([¼½¾⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (match, whole, frac) => {
    const value = (whole ? parseInt(whole, 10) : 0) + UNICODE_FRACTIONS[frac];
    return String(Math.round(value * 1000) / 1000);
  });
  const num = s => parseFloat(String(s).replace(',', '.'));
  const done = (min, max, rest, pre, post) => ({ ...applyUnitConversion(min, max, rest.trim()), pre, post, omin: min, omax: max });

  let m;
  // A pinch usually has no (or only "eine"/"a") number in front – 1 g per pinch.
  m = line.match(recipePinchPattern());
  if (m) {
    const count = m[1] ? parseInt(m[1], 10) : 1;
    return { min: count, max: count, rest: 'g ' + m[3] };
  }
  // Range: "1-2", "1,5-2,5", "1 bis 2", "2 to 3"
  m = line.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*${RECIPE_RANGE}\\s*(\\d+(?:[.,]\\d+)?)(\\s*)(.*)$`, 'i'));
  if (m) {
    let min = num(m[1]), max = num(m[2]);
    if (!isNaN(min) && !isNaN(max)) {
      if (min > max) { const t = min; min = max; max = t; } // repair a swapped range
      return done(min, max, m[4], '', m[3] + m[4]);
    }
  }
  // Mixed number: "2 1/2"
  m = line.match(/^(\d+)\s+(\d+)\/(\d+)(\s*)(.*)$/);
  if (m && parseInt(m[3], 10)) {
    const value = parseInt(m[1], 10) + parseInt(m[2], 10) / parseInt(m[3], 10);
    return done(value, value, m[5], '', m[4] + m[5]);
  }
  // Plain fraction: "1/2"
  m = line.match(/^(\d+)\/(\d+)(\s*)(.*)$/);
  if (m && parseInt(m[2], 10)) {
    const value = parseInt(m[1], 10) / parseInt(m[2], 10);
    return done(value, value, m[4], '', m[3] + m[4]);
  }
  // Decimal/integer: "2.5", "2,5", "3"
  m = line.match(/^(\d+(?:[.,]\d+)?)(\s*)(.*)$/);
  if (m) {
    const value = num(m[1]);
    if (!isNaN(value)) return done(value, value, m[3], '', m[2] + m[3]);
  }
  // Quantity after the name: "鸡蛋 2个", "砂糖 大さじ1", "설탕 1큰술", "牛乳 200ml", "Hähnchenbrust 500 g"
  m = line.match(new RegExp(`^(.*?\\S)([\\s:：]*)(\\d+(?:[.,]\\d+)?(?:\\/\\d+)?)(?:\\s*${RECIPE_RANGE}\\s*(\\d+(?:[.,]\\d+)?))?(\\s*)([^\\d]*?)\\s*$`, 'iu'));
  if (m && /\p{L}/u.test(m[1])) {
    const cjk = RECIPE_CJK.test(line);
    const after = m[6] ? recipeUnitAt(m[6]) : null;
    const afterOk = !m[6] || (after && after.len >= m[6].trim().length);
    const before = !m[2] || cjk ? recipeUnitAtEnd(m[1]) : null;
    if (afterOk && (after || before || (cjk && !m[6]))) {
      const frac = /^(\d+)\/(\d+)$/.exec(m[3]);
      let min = frac ? parseInt(frac[1], 10) / (parseInt(frac[2], 10) || 1) : num(m[3]);
      let max = m[4] ? num(m[4]) : min;
      if (min > max) { const t = min; min = max; max = t; }
      if (!isNaN(min) && !isNaN(max)) {
        const name = (before ? m[1].slice(0, before.index) : m[1]).trim();
        const unitText = before ? before.text : (after ? after.text : '');
        return done(min, max, (unitText ? unitText + ' ' : '') + name, m[1] + m[2], m[5] + m[6]);
      }
    }
  }
  return null;
}

function formatScaledNumber(n) {
  const oneDecimal = Math.round(n * 10) / 10;
  return Number.isInteger(oneDecimal) ? String(oneDecimal) : numDec(String(oneDecimal));
}

// Recognises sub-heading lines in ingredients/preparation, as they occur in extensive
// recipes with several components ("A) Vorteig:", "Burgersauce:", "Patties:").
// Criterion: the line ends with a colon and is short - this reliably also recognises
// ingredient headings in recipes with many ingredients without quantity (e.g. "Salz", "Ketchup"), where
// a quantity-based detection would wrongly mark almost every ingredient as a heading.
// Also (since 1.170.0, all app languages): "For the dough", "Pour la sauce", "Hamur için", "A tésztához" without a number,
// and headings in brackets or with a marker as in Japanese/Korean/Chinese recipes ("【タレ】", "[양념]", "■ソース").
const RECIPE_HEAD_FOR = /^(?:für|for|pour|para|per|voor|na|do|для|till|til|för|kohteeseen)\s+(?:den|die|das|der|einen|eine|ein|the|a|le|la|les|l'|l’|el|los|las|il|lo|i|gli|o|os|as|de|het|den|det)?\s*\S+(?:\s+\S+){0,3}$/i;
const RECIPE_HEAD_SUFFIX = /^\S+(?:\s+\S+){0,3}\s+(?:için|üçün)$|^a\s+\S+(?:hoz|hez|höz)$/i;
const RECIPE_HEAD_MARK = /^(?:[【\[［〔〈《「『<＜(（][^\]］】〕〉》」』>＞)）]{1,30}[\]］】〕〉》」』>＞)）]|[■□◆◇●○★☆▼▽▶▷※♦]\s*\S.{0,30})$/;
function isLikelyGroupHeader(line) {
  const t = String(line || '').trim();
  if (!t) return false;
  if (/[:：]\s*$/.test(t) && t.split(/\s+/).length <= 6) return true;
  if (RECIPE_HEAD_MARK.test(t) && !/\d/.test(t)) return true;
  // Sub-heading without a colon in the style of Chefkoch & co.: "Für die Marinade",
  // "Für den Teig" - short, starts with "Für der/die/das/den" and contains no quantity.
  return (RECIPE_HEAD_FOR.test(t) || RECIPE_HEAD_SUFFIX.test(t)) && !/\d/.test(t);
}

// Builds ingredients/preparation as a list in which heading lines are set apart visually and the
// numbering of the preparation steps counts through cleanly (headings themselves are not
// counted) - independent of the original numbering in the imported text.
function renderRecipeItemsHtml(items, numbered, transformLine) {
  if (!items.length) return `<p class="text-sm text-ink/30 italic">${escapeHtml(tk('recipe.noDetails'))}</p>`;
  let n = 0;
  return `<div class="flex flex-col ${numbered ? 'gap-2' : 'gap-1'}">` + items.map(line => {
    if (isLikelyGroupHeader(line)) {
      return `<div class="text-xs font-semibold uppercase tracking-wide text-ink/50 mt-2 first:mt-0">${escapeHtml(line)}</div>`;
    }
    n++;
    const displayText = transformLine ? transformLine(line) : line;
    return numbered
      ? `<div class="flex gap-2 text-sm text-ink/80"><span class="text-ink/40 shrink-0">${n}.</span><span>${escapeHtml(displayText)}</span></div>`
      : `<div class="flex gap-2 text-sm text-ink/80"><span class="text-ink/30 shrink-0">•</span><span>${escapeHtml(displayText)}</span></div>`;
  }).join('') + `</div>`;
}

function scaleIngredientLine(line, factor) {
  const parsed = parseLeadingQuantity(line);
  if (!parsed) return line;
  // Since 1.170.0 the line keeps the unit it was written with ("2 EL" -> "3 EL", "鸡蛋 2个" -> "鸡蛋 3个")
  const keep = typeof parsed.post === 'string';
  const min = (keep ? parsed.omin : parsed.min) * factor;
  const max = (keep ? parsed.omax : parsed.max) * factor;
  const scaledText = min === max ? formatScaledNumber(min) : `${formatScaledNumber(min)}-${formatScaledNumber(max)}`;
  if (keep) return `${parsed.pre || ''}${scaledText}${parsed.post}`;
  return parsed.rest ? `${scaledText} ${parsed.rest}` : scaledText;
}

// Servings control in the form: directly sets the stored number of servings of the recipe (no
// additional number field needed any more). Converting the ingredients live is done by the recipe card in
// the list once the recipe is saved - here in the form you simply enter quantities directly for the
// entered number of servings.
function getFormServings() { return parseInt(document.getElementById('rServingsValue').textContent, 10) || 2; }
function setFormServings(n) { document.getElementById('rServingsValue').textContent = Math.max(1, n); }
document.getElementById('rServingsMinusBtn').addEventListener('click', () => setFormServings(getFormServings() - 1));
document.getElementById('rServingsPlusBtn').addEventListener('click', () => setFormServings(getFormServings() + 1));

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('recipeamounts');
