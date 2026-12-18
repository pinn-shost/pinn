/// <reference path="../pb_data/types.d.ts" />
// pinn. – files under the former collection names (since 2.0.0)
//
// The collections got English names in 2.0.0 (pinn-schema.js renameToEnglish). Saved data may still hold file paths
// with the former name, e.g. recipe images "/api/files/rezept_bilder/<id>/<file>" in the recipes of a family.
// These routes forward to the same file under the new name (query such as ?thumb= or ?token= included).

routerAdd("GET", "/api/files/rezept_bilder/{id}/{file}", (e) => require(`${__hooks}/pinn-files.js`).forward(e, "recipe_images"));
routerAdd("GET", "/api/files/dashboard_hintergruende/{id}/{file}", (e) => require(`${__hooks}/pinn-files.js`).forward(e, "dashboard_backgrounds"));
routerAdd("GET", "/api/files/banner_bilder/{id}/{file}", (e) => require(`${__hooks}/pinn-files.js`).forward(e, "banner_images"));
routerAdd("GET", "/api/files/dokumente/{id}/{file}", (e) => require(`${__hooks}/pinn-files.js`).forward(e, "documents"));
routerAdd("GET", "/api/files/finanz_dokumente/{id}/{file}", (e) => require(`${__hooks}/pinn-files.js`).forward(e, "finance_documents"));
routerAdd("GET", "/api/files/push_nachrichten/{id}/{file}", (e) => require(`${__hooks}/pinn-files.js`).forward(e, "push_messages"));
