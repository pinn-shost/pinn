// pb_hooks/ai.pb.js
// AI evaluation with Google Gemini (recipes, meter readings, timetables, parent letters). The logic lives in pinn-ai.js.
//
// Routes (signed-in profiles of a family only). Keys English since 2.0.0; the former addresses (/api/pinn/ki/…) answer
// with the former keys (pinn-former.js DATA ai*), requests are read with either keys.
//   GET  /api/pinn/ai/status   { active, model } - is a Gemini key entered on the server?
//   POST /api/pinn/ai/recipe   { text, files: [{ mime, data }], categories[], tools[], language, measures, temperature }
//                              -> { recipe: { title, ingredients, steps, servings, prepTime, cookTime,
//                                              categories, tools, image, source, model } }
//                              Error -> { error } with status 4xx/5xx; the app then evaluates
//                              by itself as before.
//   POST /api/pinn/ai/meter  { files: [{ mime, data }], kind, unit, last, number, language }
//                              -> { meter: { reading, number, confidence, note, model } }  (menu "House" → Meters;
//                              not for guest accounts)
//   POST /api/pinn/ai/package  { files: [{ mime, data }], language }
//                              -> { pack: { name, strength, packSize, unit, prescription, expiry, note, model } }
//   POST /api/pinn/ai/timetable  { files: [{ mime, data }], child, schoolClass, language }
//                              -> { timetable: { times: [{ from, until }], lessons: [{ day, period, subject, room }], note } }
//   POST /api/pinn/ai/parent-letter  { files: [{ mime, data }], today, children[], places[], language }
//                              (note, title, summary come in the app language, since 1.167.0)
//                              -> { letter: { title, sender, action, deadline, amount, summary,
//                                            closures: [{ from, until, reason }], note } }
//                              (Family → School & daycare; not for guest accounts)
// The Gemini key is only in the .env (PINN_GEMINI_KEY) and is never delivered.

["/api/pinn/ai/status", "/api/pinn/ki/status"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, require(`${__hooks}/pinn-ai.js`).status()));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { active: false, model: "", error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/ai/recipe", "/api/pinn/ki/rezept"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-ai.js`);
    if (!lib.isAvailable()) return e.json(503, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.aiNotSetUp") }));
    if (!e.auth.getString("family")) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyProfilesOnly") }));
    let body = {};
    try { body = require(`${__hooks}/pinn-routes.js`).input(e) || {}; } catch (err) { body = {}; }
    const started = Date.now();
    try {
        const recipe = lib.analyzeRecipe(body);
        console.log("[AI] Recipe \"" + recipe.title + "\" read (" + recipe.model + ", "
            + Math.round((Date.now() - started) / 100) / 10 + " s, " + recipe.ingredients.length + " ingredients, "
            + recipe.steps.length + " steps).");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { recipe: require(`${__hooks}/pinn-routes.js`).data(e, "aiRecipe", recipe) }));
    } catch (err) {
        console.log("[AI] Recipe analysis failed: " + err.message);
        return e.json(422, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/ai/meter", "/api/pinn/ki/zaehler"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-ai.js`);
    if (!lib.isAvailable()) return e.json(503, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.aiNotSetUp") }));
    if (!e.auth.getString("family") || e.auth.getString("role") === "guest") return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyProfilesOnly") }));
    let body = {};
    try { body = require(`${__hooks}/pinn-routes.js`).input(e) || {}; } catch (err) { body = {}; }
    try {
        const z = lib.analyzeMeter(body);
        console.log("[AI] Meter reading read (" + z.model + ", confidence " + Math.round(z.confidence * 100) + " %).");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { meter: require(`${__hooks}/pinn-routes.js`).data(e, "aiMeter", z) }));
    } catch (err) {
        console.log("[AI] Meter reading not readable: " + err.message);
        return e.json(422, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/ai/package", "/api/pinn/ki/packung"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-ai.js`);
    if (!lib.isAvailable()) return e.json(503, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.aiNotSetUp") }));
    if (!e.auth.getString("family") || e.auth.getString("role") === "guest") return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyProfilesOnly") }));
    let body = {};
    try { body = require(`${__hooks}/pinn-routes.js`).input(e) || {}; } catch (err) { body = {}; }
    try {
        const z = lib.analyzePack(body);
        console.log("[AI] Pack read (" + z.model + ").");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { pack: require(`${__hooks}/pinn-routes.js`).data(e, "aiPack", z) }));
    } catch (err) {
        console.log("[AI] Pack not readable: " + err.message);
        return e.json(422, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/ai/timetable", "/api/pinn/ki/stundenplan"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-ai.js`);
    if (!lib.isAvailable()) return e.json(503, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.aiNotSetUp") }));
    if (!e.auth.getString("family") || e.auth.getString("role") === "guest") return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyProfilesOnly") }));
    let body = {};
    try { body = require(`${__hooks}/pinn-routes.js`).input(e) || {}; } catch (err) { body = {}; }
    try {
        const r = lib.analyzeTimetable(body);
        console.log("[AI] Timetable read (" + r.model + ", " + (r.lessons || []).length + " lessons).");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { timetable: require(`${__hooks}/pinn-routes.js`).data(e, "aiTimetable", r) }));
    } catch (err) {
        console.log("[AI] Timetable not readable: " + err.message);
        return e.json(422, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));

["/api/pinn/ai/parent-letter", "/api/pinn/ki/elternbrief"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    e.response.header().set("Cache-Control", "no-store");
    const lib = require(`${__hooks}/pinn-ai.js`);
    if (!lib.isAvailable()) return e.json(503, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.aiNotSetUp") }));
    if (!e.auth.getString("family") || e.auth.getString("role") === "guest") return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyProfilesOnly") }));
    let body = {};
    try { body = require(`${__hooks}/pinn-routes.js`).input(e) || {}; } catch (err) { body = {}; }
    try {
        const r = lib.analyzeLetter(body);
        console.log("[AI] Parent letter read (" + r.model + ", " + (r.closures || []).length + " closing days).");
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { letter: require(`${__hooks}/pinn-routes.js`).data(e, "aiLetter", r) }));
    } catch (err) {
        console.log("[AI] Parent letter not readable: " + err.message);
        return e.json(422, require(`${__hooks}/pinn-routes.js`).answer(e, { error: err.message }));
    }
}, $apis.requireAuth("profiles")));
