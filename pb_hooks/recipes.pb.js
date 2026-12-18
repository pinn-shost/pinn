// pb_hooks/recipes.pb.js
// Public recipes across all families. The logic lives in pinn-recipes.js.
//
// On start (via pinn-schema.js): creates the collection "oeffentliche_rezepte" or adds missing fields.
// It is filled when saving the family data (save_family_data.pb.js) - every recipe with the
// tick "Share recipe publicly" set ends up there, removed ticks/deleted recipes
// disappear again.
//
// If a family is deleted, its public recipes (including images) are kept and
// afterwards appear for everyone under "Rezepte Familie" (see pinn-recipes.js, detachFamily).
//
// Route (signed in only):
//   GET /api/pinn/recipes/public   all public recipes of all families
//                                        (own ones are marked with "eigene: true")

// Before deleting a family: move public recipes into the "Rezepte Familie".
// An error here is only logged and does not prevent the deletion.
onRecordDelete((e) => {
    try {
        require(`${__hooks}/pinn-recipes.js`).detachFamily(e.app, e.record.id);
    } catch (err) {
        console.log("[Recipes] The public recipes of the family could not be secured: " + err.message);
    }
    e.next();
}, "families");

["/api/pinn/recipes/public", "/api/pinn/rezepte/oeffentlich"].forEach((path) => routerAdd("GET", path, (e) => {
    e.response.header().set("Cache-Control", "no-store");
    try {
        const list = require(`${__hooks}/pinn-recipes.js`).listPublic(e.auth.getString("family"));
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { recipes: list }));
    } catch (err) {
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { recipes: [], error: err.message }));
    }
}, $apis.requireAuth("profiles")));
