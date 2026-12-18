// pb_hooks/pinn-ai.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// AI evaluation with Google Gemini: recipes (recipe popup), meter readings (menu "House" → Meters),
// timetables and parent letters (Family → School & daycare).
// The app NEVER talks to Google directly: text, photos, PDFs or a recipe link go to the
// own server (ai.pb.js), which sends them to Google with the Gemini key from the .env and
// returns only the finished, sorted recipe. The key never leaves the server.
//
// Set-up (once for the whole server) in the .env next to docker-compose.yaml:
//   PINN_GEMINI_KEY=<API key from https://aistudio.google.com/apikey>
//   PINN_GEMINI_MODELL=            (optional, empty = automatically the current Flash model)
// Without a key the AI is off and the app uses its own evaluator as before.
//
// Result (always in this format, matching the recipe form):
//   { title, ingredients[], steps[], servings, prepTime, cookTime, categories[], tools[], image, source, model }
//   ingredients: "amount unit ingredient" (e.g. "200 g Spaghetti"), subheadings with ":"
//   categories/tools: only names that already exist in the family
//   image: for recipe links the recipe image as a data: URL (if loadable), otherwise ""
// Language (since 1.164.1): the recipe keeps the language it was written in - it is NOT translated.
// Only if the user asks for another language in the text, that one is used; if the language cannot be
// recognised, the app language (input.language) is used. Units follow the region (input.measures, input.temperature).
// Since 2.0.0 the instructions, the JSON fields Gemini answers with and the answers to the app are English
// (ai.pb.js answers the former keys through the former addresses, pinn-former.js DATA ai*). Requests are read with
// either keys (pinn-apikeys.js).

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const KEY_ENV = "PINN_GEMINI_KEY";
const MODEL_ENV = "PINN_GEMINI_MODELL";
// At Google, "gemini-flash-latest" always points to the current Flash model; the fixed names
// serve as a fallback in case the alias is ever unavailable.
// The Lite models are overloaded much less often at Google and are entirely sufficient for sorting
// a recipe. Models that do not (or no longer) exist are skipped automatically.
const DEFAULT_MODELS = [
    "gemini-flash-latest", "gemini-2.5-flash",
    "gemini-flash-lite-latest", "gemini-2.5-flash-lite",
    "gemini-2.0-flash", "gemini-2.0-flash-lite",
];
// Waiting times on "overloaded" (503/500) before the 2nd and 3rd attempt with the same model
const BUSY_WAITS = [2000, 5000];
// Total time for all Gemini attempts together (the app gives up after 150 s)
const GEMINI_BUDGET_MS = 110000;
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";

const MAX_FILES = 6;
const MAX_TOTAL_BASE64 = 18 * 1024 * 1024;   // Google allows ~20 MB per request
const MAX_TEXT = 60000;
const MAX_PAGE_TEXT = 45000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
function readEnv(name) {
    try { return String($os.getenv(name) || "").trim(); } catch (e) { return ""; }
}
function apiKey() { return readEnv(KEY_ENV); }
function isAvailable() { return !!apiKey(); }
function models() {
    const own = readEnv(MODEL_ENV);
    const list = own ? [own] : [];
    DEFAULT_MODELS.forEach(m => { if (list.indexOf(m) < 0) list.push(m); });
    return list;
}

function cleanText(v, max) {
    return String(v === undefined || v === null ? "" : v).replace(/\u0000/g, "").trim().slice(0, max);
}
function cleanList(v, maxItems, maxLen) {
    if (!Array.isArray(v)) return [];
    const out = [];
    for (let i = 0; i < v.length && out.length < maxItems; i++) {
        const s = cleanText(v[i], maxLen);
        if (s) out.push(s);
    }
    return out;
}
function cleanNumber(v, max) {
    const n = Number(v);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(Math.round(n), max);
}

function bodyText(res) {
    try { if (typeof res.raw === "string" && res.raw) return res.raw; } catch (e) { /* continue */ }
    try { return toString(res.body); } catch (e) { /* continue */ }
    return "";
}
function parseJson(res) {
    try { return JSON.parse(bodyText(res) || ""); } catch (e) { /* continue */ }
    try { if (res.json && typeof res.json === "object") return res.json; } catch (e) { /* ignore */ }
    return {};
}
function googleError(obj, status) {
    if (obj && obj.error && typeof obj.error === "object") return String(obj.error.message || obj.error.status || ("Status " + status));
    return "Status " + status;
}
function headerValue(res, name) {
    try {
        const h = res.headers || {};
        const keys = Object.keys(h);
        for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === name.toLowerCase()) {
                const v = h[keys[i]];
                return String(Array.isArray(v) ? v[0] : v || "");
            }
        }
    } catch (e) { /* ignore */ }
    return "";
}

// ---------------------------------------------------------------------------------------------
// Base64 (Goja has no btoa) - for the recipe image from a link
// ---------------------------------------------------------------------------------------------
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function bytesOf(res) {
    let b = null;
    try { b = res.body; } catch (e) { b = null; }
    if (!b) return null;
    try { if (typeof ArrayBuffer !== "undefined" && b instanceof ArrayBuffer) return new Uint8Array(b); } catch (e) { /* continue */ }
    if (typeof b === "string") return null;
    return b;
}
function base64FromBytes(bytes) {
    const len = bytes.length;
    const parts = [];
    let chunk = "";
    for (let i = 0; i < len; i += 3) {
        const a = bytes[i] & 255;
        const b = i + 1 < len ? bytes[i + 1] & 255 : 0;
        const c = i + 2 < len ? bytes[i + 2] & 255 : 0;
        const n = (a << 16) | (b << 8) | c;
        chunk += B64[(n >> 18) & 63] + B64[(n >> 12) & 63]
            + (i + 1 < len ? B64[(n >> 6) & 63] : "=")
            + (i + 2 < len ? B64[n & 63] : "=");
        if (chunk.length >= 8192) { parts.push(chunk); chunk = ""; }
    }
    parts.push(chunk);
    return parts.join("");
}

// ---------------------------------------------------------------------------------------------
// Recipe link: load the page on the server (public addresses only, never the home network)
// ---------------------------------------------------------------------------------------------
function isUrl(text) {
    return /^https?:\/\/[^\s]+$/i.test(String(text || "").trim());
}
function isPrivateHost(host) {
    const h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
    if (!h || h === "localhost" || /\.(local|lan|home|internal|fritz\.box|duckdns\.org)$/.test(h) || h === "fritz.box") return true;
    if (h.indexOf(":") >= 0) return true; // IPv6 addresses directly: not allowed
    const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return /^[a-z0-9-]+$/.test(h); // a single host name without a dot = home network
    const a = +m[1], b = +m[2];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
        || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
function hostOf(url) {
    const m = String(url).match(/^https?:\/\/(?:[^@\/]*@)?(\[[^\]]+\]|[^\/:?#]+)/i);
    return m ? m[1] : "";
}
function absoluteUrl(base, rel) {
    const r = String(rel || "").trim();
    if (!r) return "";
    if (/^https?:\/\//i.test(r)) return r;
    if (/^\/\//.test(r)) return "https:" + r;
    const m = String(base).match(/^(https?:\/\/[^\/?#]+)(\/[^?#]*)?/i);
    if (!m) return "";
    if (r.charAt(0) === "/") return m[1] + r;
    const dir = (m[2] || "/").replace(/[^\/]*$/, "");
    return m[1] + dir + r;
}
function decodeEntities(s) {
    return String(s)
        .replace(/&nbsp;/gi, " ").replace(/&quot;/gi, "\"").replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
        .replace(/&frac12;/gi, "1/2").replace(/&frac14;/gi, "1/4").replace(/&frac34;/gi, "3/4")
        .replace(/&auml;/g, "ä").replace(/&ouml;/g, "ö").replace(/&uuml;/g, "ü")
        .replace(/&Auml;/g, "Ä").replace(/&Ouml;/g, "Ö").replace(/&Uuml;/g, "Ü").replace(/&szlig;/g, "ß")
        .replace(/&#(\d+);/g, (x, n) => { try { return String.fromCharCode(parseInt(n, 10)); } catch (e) { return ""; } })
        .replace(/&#x([0-9a-f]+);/gi, (x, n) => { try { return String.fromCharCode(parseInt(n, 16)); } catch (e) { return ""; } })
        .replace(/&amp;/gi, "&"); // last, so that "&amp;lt;" does not become "<" (no double decoding)
}
// Loads the recipe page. Some pages (e.g. Chefkoch) briefly block repeated requests -
// then wait a moment and try again with a desktop browser identifier.
const PAGE_AGENTS = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
];
function fetchText(url, lang) {
    if (isPrivateHost(hostOf(url))) throw new Error(srvMsg("srv.recipeAddressNotAllowed"));
    let lastStatus = 0;
    for (let i = 0; i < PAGE_AGENTS.length; i++) {
        if (i > 0) pause(1500);
        let res;
        try {
            // Safe fetch (since 1.165.1): checks where the name really points to and every redirect
            res = require(`${__hooks}/pinn-safefetch.js`).fetch(url, {
                timeout: 25, maxBytes: 8 * 1024 * 1024,
                headers: {
                    "User-Agent": PAGE_AGENTS[i],
                    "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
                    "Accept-Language": acceptLanguage(lang),
                },
            });
        } catch (err) {
            if (/not allowed|does not exist/.test(err.message)) throw err; // messages of pinn-safefetch.js
            if (i < PAGE_AGENTS.length - 1) continue;
            throw new Error(srvMsg("srv.recipePageUnreachable", { error: err.message }));
        }
        if (res.statusCode >= 200 && res.statusCode < 300) return bodyText(res);
        lastStatus = res.statusCode;
        if (res.statusCode === 404 || res.statusCode === 410) break; // does not exist - no second attempt
    }
    if (lastStatus === 404 || lastStatus === 410) throw new Error(srvMsg("srv.recipePageGone"));
    if (lastStatus === 403 || lastStatus === 429) throw new Error(srvMsg("srv.recipePageBlocked", { status: lastStatus }));
    throw new Error(srvMsg("srv.recipePageStatus", { status: lastStatus }));
}
function pause(ms) {
    try { if (typeof sleep === "function") sleep(ms); } catch (e) { /* ignore */ }
}
// From the page: structured recipe data (JSON-LD), image address and readable text
function pageContent(url, lang) {
    const html = String(fetchText(url, lang) || "").slice(0, 3 * 1024 * 1024);
    if (!html) throw new Error(require(`${__hooks}/pinn-messages.js`).msg("srv.recipePageEmpty"));
    const ld = [];
    const ldRe = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = ldRe.exec(html)) && ld.join("").length < 40000) {
        const t = m[1].trim();
        if (/recipe/i.test(t)) ld.push(t.slice(0, 40000));
    }
    let image = "";
    let recipe = null;
    ld.some(t => {
        let obj = null;
        try { obj = JSON.parse(t); } catch (e) { obj = null; }
        const r = findLdRecipe(obj, 0);
        if (!r) return false;
        if (!recipe) recipe = r;
        if (r.image) {
            const img = Array.isArray(r.image) ? r.image[0] : r.image;
            image = typeof img === "string" ? img : (img && (img.url || img.contentUrl)) || "";
        }
        return !!image;
    });
    if (!image) {
        const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
            || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
        if (og) image = decodeEntities(og[1]);
    }
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    let text = html
        .replace(/<(script|style|noscript|svg|iframe|template|head)[\s\S]*?<\/\1>/gi, " ")
        .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|li|h\d)[^>]*>/gi, "\n")
        .replace(/<[^>]+>/g, " ");
    text = decodeEntities(text).replace(/[ \t\r\f\v]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, MAX_PAGE_TEXT);
    return {
        title: titleMatch ? decodeEntities(titleMatch[1]).trim().slice(0, 200) : "",
        jsonLd: ld.join("\n").slice(0, 40000),
        text: text,
        image: absoluteUrl(url, image),
        recipe: recipe,
    };
}

// ---------------------------------------------------------------------------------------------
// Fallback without AI: recipe directly from the page's structured data (schema.org/Recipe)
// Almost all large recipe sites provide it. It is used if Gemini is overloaded
// or the quota is used up - then the recipe is still delivered (just without translation).
// ---------------------------------------------------------------------------------------------
function findLdRecipe(o, depth) {
    if (!o || typeof o !== "object" || depth > 6) return null;
    if (Array.isArray(o)) {
        for (let i = 0; i < o.length; i++) { const r = findLdRecipe(o[i], depth + 1); if (r) return r; }
        return null;
    }
    const type = [].concat(o["@type"] || []).join(" ");
    if (/(^|\s)recipe(\s|$)/i.test(type)) return o;
    return findLdRecipe(o["@graph"], depth + 1) || findLdRecipe(o.mainEntity, depth + 1)
        || findLdRecipe(o.mainEntityOfPage, depth + 1);
}
function ldText(v) {
    if (v === undefined || v === null) return "";
    if (typeof v === "object") v = v.text || v.name || "";
    return decodeEntities(String(v).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
        .replace(/[ \t\r\f\v]+/g, " ").replace(/ ([.,;:!?])/g, "$1").trim();
}
function ldMinutes(v) {
    // ISO 8601: PT1H30M, P0DT0H20M, PT45M ... or already a number
    if (typeof v === "number") return v;
    const s = String(v || "").trim().toUpperCase();
    const m = s.match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
    if (!m) { const n = s.match(/\d+/); return n ? Number(n[0]) : 0; }
    return Math.round((Number(m[1] || 0) * 1440) + (Number(m[2] || 0) * 60) + Number(m[3] || 0) + (Number(m[4] || 0) / 60));
}
function ldYield(v) {
    const list = [].concat(v || []);
    for (let i = 0; i < list.length; i++) {
        const n = String(list[i]).match(/\d+/);
        if (n) return Number(n[0]);
    }
    return 0;
}
function ldSteps(v, out, depth) {
    if (v === undefined || v === null || depth > 5) return out;
    if (typeof v === "string") {
        ldText(v).split(/\n+/).forEach(line => { const s = line.trim(); if (s) out.push(s); });
        return out;
    }
    if (Array.isArray(v)) { v.forEach(x => ldSteps(x, out, depth + 1)); return out; }
    if (typeof v === "object") {
        const type = [].concat(v["@type"] || []).join(" ");
        if (/HowToSection/i.test(type) || (v.itemListElement && !v.text)) {
            const head = ldText(v.name);
            if (head) out.push(head.replace(/:?\s*$/, ":"));
            ldSteps(v.itemListElement, out, depth + 1);
            return out;
        }
        const t = ldText(v.text || v.name || v.description);
        if (t) out.push(t);
    }
    return out;
}
function recipeFromLd(page, categories) {
    const r = page && page.recipe;
    if (!r) return null;
    const ingredients = [].concat(r.recipeIngredient || r.ingredients || [])
        .map(ldText).map(normalizeIngredient).filter(Boolean).slice(0, 300);
    const steps = ldSteps(r.recipeInstructions, [], 0).map(normalizeStep).filter(Boolean).slice(0, 200);
    if (!ingredients.length || !steps.length) return null;
    // Categories: only existing family categories that occur in the page's category/cuisine/keywords
    const hay = [].concat(r.recipeCategory || [], r.recipeCuisine || [], r.keywords || [])
        .map(ldText).join(", ").toLowerCase();
    const cats = hay ? categories.filter(c => hay.indexOf(c.toLowerCase()) >= 0).slice(0, 3) : [];
    let prep = ldMinutes(r.prepTime);
    let cook = ldMinutes(r.cookTime);
    if (!prep && !cook && r.totalTime) cook = ldMinutes(r.totalTime);
    return {
        title: ldText(r.name),
        servings: ldYield(r.recipeYield),
        prepMinutes: prep,
        cookMinutes: cook,
        ingredients: ingredients,
        steps: steps,
        categories: cats,
        tools: [],
        isRecipe: true,
        __model: "page data (without AI)",
    };
}
// Recipe image as a data: URL (for the image field in the form). Error = no image.
function fetchImageDataUrl(url) {
    try {
        if (!url || !/^https?:\/\//i.test(url) || isPrivateHost(hostOf(url))) return "";
        const res = require(`${__hooks}/pinn-safefetch.js`).fetch(url, { timeout: 20, maxBytes: MAX_IMAGE_BYTES, headers: { "User-Agent": "Mozilla/5.0 (pinn.)", "Accept": "image/*" } });
        if (res.statusCode !== 200) return "";
        let mime = headerValue(res, "Content-Type").split(";")[0].trim().toLowerCase();
        if (!/^image\/(jpeg|jpg|png|webp)$/.test(mime)) return "";
        if (mime === "image/jpg") mime = "image/jpeg";
        const bytes = bytesOf(res);
        if (!bytes || !bytes.length || bytes.length > MAX_IMAGE_BYTES) return "";
        return "data:" + mime + ";base64," + base64FromBytes(bytes);
    } catch (e) {
        console.log("[AI] Recipe picture could not be loaded: " + e.message);
        return "";
    }
}

// ---------------------------------------------------------------------------------------------
// Language and units of the user (recipes)
// ---------------------------------------------------------------------------------------------
// App languages (code -> English name for the AI). Unknown codes fall back to English.
const LANGUAGE_NAMES = {
    de: "German", en: "English", fr: "French", es: "Spanish", it: "Italian", pt: "Portuguese",
    zh: "Chinese (simplified)", ja: "Japanese", ko: "Korean", ru: "Russian", nl: "Dutch", tr: "Turkish",
    pl: "Polish", uk: "Ukrainian", cs: "Czech", sv: "Swedish", da: "Danish", nb: "Norwegian (Bokmål)",
    fi: "Finnish", hu: "Hungarian", el: "Greek", ro: "Romanian", ar: "Arabic", he: "Hebrew", hi: "Hindi",
};
function languageCode(v) {
    const c = String(v || "").toLowerCase().split(/[-_]/)[0].replace(/[^a-z]/g, "");
    return LANGUAGE_NAMES[c] ? c : "";
}
function languageName(code) { return LANGUAGE_NAMES[code] || "English"; }
// Rule for the short note of the photo readers (meter, pack, timetable, letter): in the app language (since 1.167.0)
function noteRule(lang) { return "- note: a short note in " + (lang || "German") + " if something is unclear, otherwise empty."; }
// Page request: the app language first, then any language (so the page is not forced into German)
function acceptLanguage(code) {
    const c = languageCode(code);
    if (!c) return "*;q=0.8";
    return c === "en" ? "en,*;q=0.5" : c + "," + "en;q=0.6,*;q=0.5";
}
// Measuring system of the region: "metric" | "us" | "uk"; temperature "C" | "F"
function recipeContext(data) {
    const measures = String(data.measures || "").toLowerCase();
    return {
        lang: languageCode(data.language),
        measures: measures === "us" || measures === "uk" ? measures : "metric",
        temp: String(data.temperature || "").toUpperCase() === "F" ? "F" : "C",
    };
}

// ---------------------------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------------------------
function instructions(categories, tools, ctx) {
    const c = ctx || { lang: "", measures: "metric", temp: "C" };
    const appLang = languageName(c.lang || "en");
    const units = c.measures === "us"
        ? "- Units: keep the measures of the recipe (cups, oz, lb, tbsp, tsp as well as g/ml). Do not convert them."
        : "- Units: metric. Convert American/imperial measures (cups, oz, lb, fl oz, sticks of butter) into g/ml"
            + (c.measures === "uk" ? " (spoons such as tbsp/tsp may stay)." : ".");
    const temp = c.temp === "F"
        ? "- Oven temperatures in °F (convert °C into °F, keep a gas mark if given)."
        : "- Oven temperatures in °C (convert °F into °C, keep a gas mark if given).";
    return [
        "You are the recipe assistant of the family app pinn.",
        "You receive a recipe as text, photo(s), PDF or web page and return it neatly sorted as JSON.",
        "LANGUAGE (most important rule):",
        "- Write title, ingredients and steps in the SAME language the recipe is written in. Do NOT translate.",
        "  Example: a Dutch recipe stays Dutch, an English one stays English, a German one stays German.",
        "- Only if the user's own text explicitly asks for another language (e.g. \"in English please\", \"auf Deutsch übersetzen\",",
        "  \"vertaal naar het Duits\"), translate everything into that language.",
        "- If the language of the recipe cannot be recognised (e.g. no readable text), use " + appLang + ".",
        "- Ingredient names, units, sub-headings and sentences all in that one language - never mix languages.",
        "Rules:",
        units,
        temp,
        "- title: short, natural recipe name without advertising, blog or site names.",
        "- ingredients: exactly one ingredient per entry in the format \"amount unit ingredient\", amount always FIRST",
        "  (e.g. German \"200 g Spaghetti\", \"2 EL Olivenöl\"; Dutch \"200 g spaghetti\", \"2 el olijfolie\"; English \"200 g spaghetti\", \"2 tbsp olive oil\").",
        "  Use the usual unit abbreviations of the recipe's language (German EL/TL, Dutch el/tl, English tbsp/tsp …) and its decimal separator.",
        "  Fractions as \"1/2\" (never ½). Ranges as \"1-2\".",
        "  Additions like \"finely chopped\" go at the end after a comma. Never invent an amount: if there is none (e.g. salt and pepper), write the ingredient without an amount.",
        "  If the recipe has components (dough, filling, sauce …), put a short sub-heading ending with a colon before their ingredients (e.g. \"Für die Soße:\", \"Voor de saus:\", \"For the sauce:\").",
        "- steps: one step per entry, without numbering, complete sentences. Sub-headings with a colon are allowed like for the ingredients.",
        "  Join separate lines, page breaks or several photos/screenshots into one continuous recipe; take over overlaps only once.",
        "- Ignore advertising, comments, ratings, nutrition facts, navigation and cookie texts, image captions.",
        "- servings: number of servings/persons as an integer (for \"one springform pan\" or similar 12, for \"1 baking tray\" 16; unknown: 0).",
        "- prepMinutes: active working/preparation time in minutes; cookMinutes: cooking, baking or simmering time in minutes (resting/cooling time not counted). Unknown: 0.",
        categories.length
            ? "- categories: 0 to 3 matching categories ONLY from this list (spelled exactly like this): " + categories.join(", ") + "."
            : "- categories: empty list.",
        tools.length
            ? "- tools: required kitchen appliances ONLY from this list (spelled exactly like this, only if really needed): " + tools.join(", ") + "."
            : "- tools: empty list.",
        "- isRecipe: false if the content is clearly not a recipe; then leave all lists empty.",
        "- Do not add anything that is not in the recipe - except a requested translation, the unit conversion and the category/appliance assignment.",
    ].join("\n");
}
function schema(categories, tools) {
    const strList = (enumList) => {
        const items = { type: "STRING" };
        if (enumList && enumList.length) items.enum = enumList;
        return { type: "ARRAY", items: items };
    };
    return {
        type: "OBJECT",
        properties: {
            isRecipe: { type: "BOOLEAN" },
            title: { type: "STRING" },
            servings: { type: "INTEGER" },
            prepMinutes: { type: "INTEGER" },
            cookMinutes: { type: "INTEGER" },
            ingredients: strList(null),
            steps: strList(null),
            categories: strList(categories),
            tools: strList(tools),
        },
        required: ["isRecipe", "title", "servings", "prepMinutes", "cookMinutes", "ingredients", "steps", "categories", "tools"],
        propertyOrdering: ["isRecipe", "title", "servings", "prepMinutes", "cookMinutes", "ingredients", "steps", "categories", "tools"],
    };
}

// custom = { system, schema } for evaluations other than recipes (e.g. meter readings)
function callGemini(parts, categories, tools, custom, ctx) {
    const key = apiKey();
    if (!key) throw new Error(srvMsg("srv.aiKeyMissing"));
    const payload = JSON.stringify({
        systemInstruction: { parts: [{ text: custom ? custom.system : instructions(categories, tools, ctx) }] },
        contents: [{ role: "user", parts: parts }],
        generationConfig: {
            temperature: custom ? 0 : 0.2,
            responseMimeType: "application/json",
            responseSchema: custom ? custom.schema : schema(categories, tools),
        },
    });
    const list = models();
    const deadline = Date.now() + GEMINI_BUDGET_MS;
    let lastError = "";
    let quotaHit = false;
    let busyHit = false;
    let netError = "";
    let timeUp = false;
    for (let i = 0; i < list.length && !timeUp; i++) {
        const model = list[i];
        let res = null;
        // "Overloaded" (503/500) with Gemini often only lasts briefly: wait a moment and try the same
        // model again (up to 3 times), then the next model.
        for (let attempt = 0; attempt <= BUSY_WAITS.length; attempt++) {
            if (attempt > 0) {
                if (Date.now() + BUSY_WAITS[attempt - 1] + 10000 > deadline) break;
                pause(BUSY_WAITS[attempt - 1]);
            }
            const left = Math.floor((deadline - Date.now()) / 1000);
            if (left < 10) { timeUp = true; break; }
            try {
                res = $http.send({
                    url: API_BASE + encodeURIComponent(model) + ":generateContent",
                    method: "POST", timeout: Math.min(75, left),
                    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
                    body: payload,
                });
            } catch (err) {
                // Timeout/network error with a model: try the next model
                res = null;
                netError = err.message;
                console.log("[AI] " + model + " not reachable: " + err.message);
                break;
            }
            if (res.statusCode < 500) break;
            console.log("[AI] " + model + " busy (" + res.statusCode + "), attempt " + (attempt + 1));
        }
        if (!res) continue;
        const body = parseJson(res);
        if (res.statusCode === 404) { lastError = "model " + model + " not found"; continue; }
        if (res.statusCode === 400 && /API key not valid|API_KEY_INVALID/i.test(bodyText(res))) {
            throw new Error(srvMsg("srv.aiBadKey"));
        }
        if (res.statusCode === 400 && /schema|enum|propertyOrdering/i.test(googleError(body, 400)) && i < list.length - 1) {
            lastError = googleError(body, 400); continue;
        }
        // At Google the quota applies per model - try the remaining models first
        if (res.statusCode === 429) { quotaHit = true; lastError = "quota of " + model + " used up"; continue; }
        if (res.statusCode === 403) {
            throw new Error(srvMsg("srv.aiDenied", { error: googleError(body, 403) }));
        }
        if (res.statusCode >= 500) { busyHit = true; lastError = "Google error " + res.statusCode + ": " + googleError(body, res.statusCode); continue; }
        if (res.statusCode !== 200) throw new Error(srvMsg("srv.geminiError", { error: googleError(body, res.statusCode) }));

        if (body.promptFeedback && body.promptFeedback.blockReason) {
            throw new Error(srvMsg("srv.geminiRefused", { reason: body.promptFeedback.blockReason }));
        }
        const cand = body.candidates && body.candidates[0];
        const text = cand && cand.content && Array.isArray(cand.content.parts)
            ? cand.content.parts.filter(p => p && typeof p.text === "string" && !p.thought).map(p => p.text).join("")
            : "";
        if (!text) {
            throw new Error(cand && cand.finishReason ? srvMsg("srv.geminiNoAnswerReason", { reason: cand.finishReason }) : srvMsg("srv.geminiNoAnswer"));
        }
        let parsed;
        try { parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")); }
        catch (e) { throw new Error(srvMsg("srv.aiUnreadable")); }
        parsed.__model = model;
        return parsed;
    }
    if (quotaHit) throw new Error(srvMsg("srv.aiQuota"));
    if (busyHit || timeUp) throw new Error(srvMsg("srv.aiBusy"));
    if (netError) throw new Error(srvMsg("srv.geminiUnreachable", { error: netError }));
    throw new Error(srvMsg("srv.noGeminiModel", { error: lastError }));
}

// Only take over categories/devices if they exist in the family (same spelling as there)
function matchNames(list, allowed) {
    const byLower = {};
    allowed.forEach(a => { byLower[a.toLowerCase()] = a; });
    const out = [];
    list.forEach(n => {
        const hit = byLower[String(n).toLowerCase()];
        if (hit && out.indexOf(hit) < 0) out.push(hit);
    });
    return out;
}
function normalizeIngredient(line) {
    return String(line)
        .replace(/½/g, "1/2").replace(/¼/g, "1/4").replace(/¾/g, "3/4").replace(/⅓/g, "1/3").replace(/⅔/g, "2/3")
        .replace(/^\s*[-*•·]\s*/, "")
        .replace(/\s+/g, " ")
        .trim();
}
function normalizeStep(line) {
    return String(line).replace(/^\s*(\d+[.)]|(?:schritt|step|stap|stappe|étape|etape|paso|passo|krok|adım|lépés|vaihe|steg|trin)\s*\d+[.:]?|[-*•·])\s*/i, "").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------------------------
// Entry point for the route
// ---------------------------------------------------------------------------------------------
// input: { text, files: [{ mime, data (base64 without the data: prefix), name }], categories[], tools[],
//          language (app language code), measures ("metric" | "us" | "uk"), temperature ("C" | "F") }
//        (the former keys dateien/daten, kategorien, geraete, sprache, masse, temperatur are read as well)
function analyzeRecipe(input) {
    const data = inputOf(input);
    const ctx = recipeContext(data);
    const categories = cleanList(data.categories, 80, 60);
    const tools = cleanList(data.tools || data.devices, 80, 60);   // "geraete" turns into "devices" in the key table
    const text = cleanText(data.text, MAX_TEXT);
    const files = Array.isArray(data.files) ? data.files.slice(0, MAX_FILES) : [];

    const parts = [];
    let source = "";
    let imageUrl = "";
    let pageTitle = "";
    let page = null;

    if (text && isUrl(text)) {
        source = text;
        page = pageContent(text, ctx.lang);
        imageUrl = page.image;
        pageTitle = page.title;
        if (!page.jsonLd && page.text.length < 200 && !files.length) throw new Error(srvMsg("srv.aiNoRecipePage"));
        parts.push({
            text: "Recipe from the web page " + text + (page.title ? " (page title: " + page.title + ")" : "") + ".\n"
                + (page.jsonLd ? "Structured recipe data of the page (JSON-LD):\n" + page.jsonLd + "\n\n" : "")
                + "Page text:\n" + page.text,
        });
    } else if (text) {
        parts.push({ text: "Recipe text (and possibly a wish of the user, e.g. a language):\n" + text });
    }

    let total = 0;
    files.forEach((f, i) => {
        if (!f || typeof f !== "object") return;
        let mime = String(f.mime || "").toLowerCase();
        if (mime === "image/jpg") mime = "image/jpeg";
        const b64 = String(f.data || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
        if (ALLOWED_MIME.indexOf(mime) < 0 || !b64 || !/^[A-Za-z0-9+\/=]+$/.test(b64)) return;
        total += b64.length;
        if (total > MAX_TOTAL_BASE64) throw new Error(srvMsg("srv.aiFilesTooBig"));
        parts.push({ inline_data: { mime_type: mime, data: b64 } });
    });
    const fileCount = parts.filter(p => p.inline_data).length;
    if (fileCount > 1) parts.unshift({ text: "The following " + fileCount + " files belong to ONE recipe (e.g. several screenshots or pages, possibly in the wrong order)." });
    if (!parts.length) throw new Error(srvMsg("srv.aiNoRecipeGiven"));

    let r;
    try {
        r = callGemini(parts, categories, tools, null, ctx);
    } catch (err) {
        // Recipe link and Gemini is currently not working: take over the recipe from the page data
        const fallback = page ? recipeFromLd(page, categories) : null;
        if (!fallback) throw err;
        console.log("[AI] Gemini not usable (" + err.message + ") – recipe taken from the page data.");
        r = fallback;
    }
    const ingredients = cleanList(r.ingredients, 300, 500).map(normalizeIngredient).filter(Boolean);
    const steps = cleanList(r.steps, 200, 3000).map(normalizeStep).filter(Boolean);
    if (r.isRecipe === false || (!ingredients.length && !steps.length)) {
        throw new Error(srvMsg("srv.aiNoRecipe"));
    }
    return {
        title: cleanText(r.title, 300) || pageTitle || "",
        ingredients: ingredients,
        steps: steps,
        servings: cleanNumber(r.servings, 1000),
        prepTime: cleanNumber(r.prepMinutes, 100000),
        cookTime: cleanNumber(r.cookMinutes, 100000),
        categories: matchNames(cleanList(r.categories, 10, 60), categories),
        tools: matchNames(cleanList(r.tools, 20, 60), tools),
        image: imageUrl ? fetchImageDataUrl(imageUrl) : "",
        source: source,
        model: String(r.__model || ""),
    };
}

// ---------------------------------------------------------------------------------------------
// Meter reading from a photo (menu "House" → Meters)
// ---------------------------------------------------------------------------------------------
// input: { files: [{ mime, data }], kind (e.g. "Strom"), unit ("kWh" | "m³"), last (number), number, language }
// -> { reading, number, confidence (0..1), note, model }  (note in the app language, since 1.167.0)
function meterInstructions(kind, unit, last, number, lang) {
    return [
        "You read meter readings from a photo for the family app pinn.",
        "Meter type according to the user: " + (kind || "unknown") + ", unit: " + (unit || "unknown") + ".",
        last > 0 ? "Last known reading: " + last + " " + unit + " (the new reading is normally the same or slightly higher)." : "",
        number ? "Known meter number: " + number + "." : "",
        "Rules:",
        "- reading: the reading currently shown, as a number with a dot as decimal separator.",
        "- Roller counters (gas, water): black/white digits = whole units, red digits or digits after the comma = decimals. Rollers turned half way: take the lower digit.",
        "- Digital electricity meters: take the value for consumption (1.8.0 or 1.8.x, symbol ⇥ or +A), not feed-in (2.8.0) and not the current power (W/kW). For feed-in meters (PV) take 2.8.0.",
        "- Leave out leading zeros. Meter number, calibration year, barcode or rating plate numbers are NOT a reading.",
        "- number: the meter number or meter ID if readable, otherwise empty.",
        "- confidence: 0 to 1 – how sure it is that the reading was read correctly (blurred, covered, reflecting = low).",
        "- isMeter: false if no meter can be seen.",
        noteRule(lang),
    ].filter(Boolean).join("\n");
}
const METER_SCHEMA = {
    type: "OBJECT",
    properties: {
        isMeter: { type: "BOOLEAN" },
        reading: { type: "NUMBER" },
        number: { type: "STRING" },
        confidence: { type: "NUMBER" },
        note: { type: "STRING" },
    },
    required: ["isMeter", "reading", "number", "confidence", "note"],
    propertyOrdering: ["isMeter", "reading", "number", "confidence", "note"],
};
function analyzeMeter(input) {
    const data = inputOf(input);
    const files = Array.isArray(data.files) ? data.files.slice(0, 2) : [];
    const parts = [];
    let total = 0;
    files.forEach(f => {
        if (!f || typeof f !== "object") return;
        let mime = String(f.mime || "").toLowerCase();
        if (mime === "image/jpg") mime = "image/jpeg";
        const b64 = String(f.data || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
        if (ALLOWED_MIME.indexOf(mime) < 0 || mime === "application/pdf" || !b64 || !/^[A-Za-z0-9+\/=]+$/.test(b64)) return;
        total += b64.length;
        if (total > MAX_TOTAL_BASE64) throw new Error(srvMsg("srv.aiPhotoTooBig"));
        parts.push({ inline_data: { mime_type: mime, data: b64 } });
    });
    if (!parts.length) throw new Error(srvMsg("srv.aiNoPhoto"));
    const kind = cleanText(data.kind, 40);
    const unit = cleanText(data.unit, 10);
    const last = Number(data.last) > 0 ? Number(data.last) : 0;
    const number = cleanText(data.number, 40);
    parts.unshift({ text: "Please read the meter reading on this photo." });
    const r = callGemini(parts, [], [], { system: meterInstructions(kind, unit, last, number, languageName(languageCode(data.language) || "de")), schema: METER_SCHEMA });
    const reading = Number(r.reading);
    if (r.isMeter === false || !isFinite(reading) || reading < 0) throw new Error(srvMsg("srv.aiNoMeter"));
    const safe = Number(r.confidence);
    return {
        reading: Math.round(reading * 1000) / 1000,
        number: cleanText(r.number, 40),
        confidence: isFinite(safe) ? Math.max(0, Math.min(1, safe)) : 0.5,
        note: cleanText(r.note, 200),
        model: String(r.__model || ""),
    };
}

// ---------------------------------------------------------------------------------------------
// Medicine pack from a photo (Health -> medication supply, since 1.161.0)
// ---------------------------------------------------------------------------------------------
// input: { files: [{ mime, data }], language }
// -> { name, strength, packSize, unit, prescription, expiry, note, model }  (note in the app language, since 1.167.0)
const PACK_SCHEMA = {
    type: "OBJECT",
    properties: {
        isPack: { type: "BOOLEAN" },
        name: { type: "STRING" },
        strength: { type: "STRING" },
        packSize: { type: "NUMBER" },
        unit: { type: "STRING" },
        prescription: { type: "BOOLEAN" },
        expiry: { type: "STRING" },
        note: { type: "STRING" },
    },
    required: ["isPack", "name", "strength", "packSize", "unit", "prescription", "expiry", "note"],
    propertyOrdering: ["isPack", "name", "strength", "packSize", "unit", "prescription", "expiry", "note"],
};
function packInstructions(lang) {
    // The unit values stay German (the app stores them)
    return [
        "You read the details of a medicine or vitamin pack from a photo for the family app pinn.",
        "Rules:",
        "- name: name of the product without strength and without pack size.",
        "- strength: amount of active ingredient per unit, e.g. \"400 mg\", otherwise empty.",
        "- packSize: content of the pack as a number (e.g. 20 for \"20 tablets\" or 100 for \"100 ml\"), otherwise 0.",
        "- unit: exactly one of these values: Tablette (tablet), Kapsel (capsule), Stück (piece), ml, Beutel (sachet) – the unit that fits the pack size; otherwise empty.",
        "- prescription: true only if \"Rp\", \"prescription only\" (German \"verschreibungspflichtig\") or a prescription note can be seen; without such a note false.",
        "- expiry: expiry date as YYYY-MM-DD (for month/year the last day of the month), otherwise empty.",
        "- isPack: false if no pack can be seen.",
        noteRule(lang) + " Never give a dosage recommendation.",
    ].join("\n");
}
function analyzePack(input) {
    const data = inputOf(input);
    const parts = schoolParts(data, 2);
    parts.unshift({ text: "Please read the pack on this photo." });
    const r = callGemini(parts, [], [], { system: packInstructions(languageName(languageCode(data.language) || "de")), schema: PACK_SCHEMA });
    if (r.isPack === false || !cleanText(r.name, 80)) throw new Error(srvMsg("srv.aiNoPack"));
    const units = ["Tablette", "Kapsel", "Stück", "ml", "Beutel"];
    const unit = cleanText(r.unit, 12);
    const pack = Number(r.packSize);
    return {
        name: cleanText(r.name, 80),
        strength: cleanText(r.strength, 40),
        packSize: isFinite(pack) && pack > 0 && pack < 100000 ? Math.round(pack * 100) / 100 : 0,
        unit: units.indexOf(unit) >= 0 ? unit : "",
        prescription: r.prescription === true,
        expiry: isIso(r.expiry) ? r.expiry : "",
        note: cleanText(r.note, 200),
        model: String(r.__model || ""),
    };
}

// ---------------------------------------------------------------------------------------------
// School & daycare: shared file check (photos and PDF)
// ---------------------------------------------------------------------------------------------
function schoolParts(data, maxFiles) {
    const files = Array.isArray(data.files) ? data.files.slice(0, maxFiles) : [];
    const parts = [];
    let total = 0;
    files.forEach(f => {
        if (!f || typeof f !== "object") return;
        let mime = String(f.mime || "").toLowerCase();
        if (mime === "image/jpg") mime = "image/jpeg";
        const b64 = String(f.data || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
        if (ALLOWED_MIME.indexOf(mime) < 0 || !b64 || !/^[A-Za-z0-9+\/=]+$/.test(b64)) return;
        total += b64.length;
        if (total > MAX_TOTAL_BASE64) throw new Error(srvMsg("srv.aiFileTooBig"));
        parts.push({ inline_data: { mime_type: mime, data: b64 } });
    });
    if (!parts.length) throw new Error(srvMsg("srv.aiNoPhoto"));
    return parts;
}
function hm(v) { const t = cleanText(v, 5).replace(".", ":"); return t.length === 4 ? "0" + t : t; }
function isHm(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || "")); }
function isIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }

// ---------------------------------------------------------------------------------------------
// Timetable from a photo (Family → School & daycare)
// ---------------------------------------------------------------------------------------------
// input: { files: [{ mime, data }], child, schoolClass, language }
// -> { times: [{ from, until }], lessons: [{ day 1–5, period from 1, subject, room }], note, model }
function timetableInstructions(kind, cssClass, lang) {
    return [
        "You read school timetables from a photo or PDF for the family app pinn.",
        kind ? "Child: " + kind + (cssClass ? ", class " + cssClass : "") + ". If there are several classes on the sheet, take only this one." : "",
        "Rules:",
        "- times: start (from) and end (until) of every lesson (HH:MM, 24 hours) in the order of the lessons. Breaks are NOT a lesson. If there are no times on the plan, leave times empty.",
        "- lessons: every occupied lesson as its own entry. day: 1 = Monday to 5 = Friday (leave out Saturday and Sunday). period: number of the lesson from 1, matching the order in times.",
        "- Double lessons as two entries. Leave out empty slots.",
        "- subject: the subject written out in " + lang + ". Resolve abbreviations (German plans e.g. D = Deutsch, M/Ma = Mathe, E/En = Englisch, SU/Sach = Sachunterricht, Sp = Sport, Mu = Musik, Ku/BK = Kunst, Rel/ev/kath = Religion, Eth = Ethik, Bio = Biologie, Ge = Geschichte, Ek/Erd = Erdkunde, Ph = Physik, Ch = Chemie, F/Fr = Französisch, L = Latein, Inf = Informatik) and name the subject in " + lang + ". Keep unknown abbreviations as they are.",
        "- room: room if given, otherwise empty. Do NOT take teacher abbreviations as a room.",
        "- isTimetable: false if no timetable can be seen.",
        noteRule(lang) + " (e.g. A/B weeks)",
    ].filter(Boolean).join("\n");
}
const TIMETABLE_SCHEMA = {
    type: "OBJECT",
    properties: {
        isTimetable: { type: "BOOLEAN" },
        times: { type: "ARRAY", items: { type: "OBJECT", properties: { from: { type: "STRING" }, until: { type: "STRING" } }, required: ["from", "until"] } },
        lessons: { type: "ARRAY", items: { type: "OBJECT", properties: { day: { type: "INTEGER" }, period: { type: "INTEGER" }, subject: { type: "STRING" }, room: { type: "STRING" } }, required: ["day", "period", "subject"] } },
        note: { type: "STRING" },
    },
    required: ["isTimetable", "times", "lessons", "note"],
    propertyOrdering: ["isTimetable", "times", "lessons", "note"],
};
function analyzeTimetable(input) {
    const data = inputOf(input);
    const parts = schoolParts(data, 2);
    parts.unshift({ text: "Please read this timetable." });
    const r = callGemini(parts, [], [], { system: timetableInstructions(cleanText(data.child || data.kind, 60), cleanText(data.schoolClass, 30), languageName(languageCode(data.language) || "de")), schema: TIMETABLE_SCHEMA });
    if (r.isTimetable === false) throw new Error(srvMsg("srv.aiNoTimetable"));
    const times = (Array.isArray(r.times) ? r.times : []).slice(0, 14)
        .map(z => ({ from: hm(z && z.from), until: hm(z && z.until) }))
        .filter(z => isHm(z.from) && isHm(z.until) && z.until > z.from);
    const lessons = (Array.isArray(r.lessons) ? r.lessons : []).slice(0, 80)
        .map(x => ({ day: Math.round(Number(x && x.day)), period: Math.round(Number(x && x.period)), subject: cleanText(x && x.subject, 60), room: cleanText(x && x.room, 30) }))
        .filter(x => x.day >= 1 && x.day <= 5 && x.period >= 1 && x.period <= 14 && x.subject);
    if (!lessons.length) throw new Error(srvMsg("srv.aiNoTimetable"));
    return { times: times, lessons: lessons, note: cleanText(r.note, 200), model: String(r.__model || "") };
}

// ---------------------------------------------------------------------------------------------
// Parent letter from a photo or PDF (Family → School & daycare)
// ---------------------------------------------------------------------------------------------
// input: { files: [{ mime, data }], today (YYYY-MM-DD), children[], places[], language }
// title, summary, reason and note come in the app language (since 1.167.0) - a letter in German is
// summarised e.g. in Ukrainian for a family that uses the app in Ukrainian.
// -> { title, sender, action, deadline, amount, summary, closures: [{ from, until, reason }], note, model }
const LETTER_ACTIONS = ["unterschreiben", "bezahlen", "mitbringen", "anmelden", "lesen"];
function letterInstructions(today, kids, places, lang) {
    // The action values stay German (the app stores them)
    return [
        "You read parent letters from school or daycare (photo or PDF) for the family app pinn.",
        "Today is " + today + ". Convert relative dates like \"by Friday\" or \"by next week\" into a date counted from today. Dates without a year: the next matching date from today.",
        kids.length ? "Children of the family: " + kids.join(", ") + "." : "",
        places.length ? "Schools and daycare: " + places.join(", ") + "." : "",
        "Rules:",
        "- title: what it is about, short (max. 60 characters), e.g. \"Trip to the zoo\" or \"Parents' evening\" – written in " + lang + ".",
        "- sender: who writes the letter (e.g. the class teacher Mrs Müller, the daycare management), otherwise empty.",
        "- action: what the parents have to do – unterschreiben (sign: return a slip or consent), bezahlen (pay: give money along or transfer it), mitbringen (bring: give things along), anmelden (register: reply, sign up, confirm an appointment) or lesen (read: information only).",
        "- deadline: by when (YYYY-MM-DD), otherwise empty. For an event without a return deadline: the date of the event.",
        "- amount: amount as a number (in the currency of the letter), otherwise 0.",
        "- summary: the most important points in 1–3 short sentences in " + lang + " (date, time, what to bring).",
        "- closures: all days named in the letter on which the school or daycare is closed or there are no lessons/no care (closing days, team days, bridge days, closing times), per period from/until (YYYY-MM-DD) and reason (in " + lang + "). Normal school holidays only if they are named explicitly as closing time. Otherwise empty.",
        "- isLetter: false if no letter or notice can be seen.",
        noteRule(lang),
    ].filter(Boolean).join("\n");
}
const LETTER_SCHEMA = {
    type: "OBJECT",
    properties: {
        isLetter: { type: "BOOLEAN" },
        title: { type: "STRING" },
        sender: { type: "STRING" },
        action: { type: "STRING", enum: LETTER_ACTIONS },
        deadline: { type: "STRING" },
        amount: { type: "NUMBER" },
        summary: { type: "STRING" },
        closures: { type: "ARRAY", items: { type: "OBJECT", properties: { from: { type: "STRING" }, until: { type: "STRING" }, reason: { type: "STRING" } }, required: ["from", "until", "reason"] } },
        note: { type: "STRING" },
    },
    required: ["isLetter", "title", "sender", "action", "deadline", "amount", "summary", "closures", "note"],
    propertyOrdering: ["isLetter", "title", "sender", "action", "deadline", "amount", "summary", "closures", "note"],
};
function analyzeLetter(input) {
    const data = inputOf(input);
    const parts = schoolParts(data, 4);
    if (parts.length > 1) parts.unshift({ text: "The following " + parts.length + " files belong to ONE letter (several pages)." });
    parts.unshift({ text: "Please read this parent letter." });
    const today = isIso(data.today) ? data.today : new Date().toISOString().slice(0, 10);
    const r = callGemini(parts, [], [], { system: letterInstructions(today, cleanList(data.children, 8, 60), cleanList(data.places, 8, 120), languageName(languageCode(data.language) || "de")), schema: LETTER_SCHEMA });
    if (r.isLetter === false) throw new Error(srvMsg("srv.aiNoLetter"));
    const amount = Number(r.amount);
    const closures = (Array.isArray(r.closures) ? r.closures : []).slice(0, 20)
        .map(c => ({ from: cleanText(c && c.from, 10), until: cleanText(c && c.until, 10), reason: cleanText(c && c.reason, 100) }))
        .filter(c => isIso(c.from)).map(c => ({ from: c.from, until: isIso(c.until) && c.until >= c.from ? c.until : c.from, reason: c.reason }));
    return {
        title: cleanText(r.title, 150),
        sender: cleanText(r.sender, 100),
        action: LETTER_ACTIONS.indexOf(r.action) >= 0 ? r.action : "lesen",
        deadline: isIso(r.deadline) ? r.deadline : "",
        amount: isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0,
        summary: cleanText(r.summary, 600),
        closures: closures,
        note: cleanText(r.note, 200),
        model: String(r.__model || ""),
    };
}

// Request of the app or an add-on: English keys, the former ones are read as well (dateien/daten, sprache …)
function inputOf(input) {
    const data = require(`${__hooks}/pinn-apikeys.js`).toNew(input && typeof input === "object" ? input : {});
    if (Array.isArray(data.files)) data.files = data.files.map(f => (f && typeof f === "object" && f.data === undefined && f.daten !== undefined) ? Object.assign({}, f, { data: f.daten }) : f);
    return data;
}

function status() {
    return { active: isAvailable(), model: readEnv(MODEL_ENV) || DEFAULT_MODELS[0] };
}

module.exports = { isAvailable, status, analyzeRecipe, analyzeMeter, analyzePack, analyzeTimetable, analyzeLetter, languageCode, languageName };
