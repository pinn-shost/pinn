// pb_hooks/whereareyou.pb.js
// Add-on "location" (since pinn. 1.175.0; until 1.174 part of the core):
// "Where are you?" - ask a person for their location. The logic lives in pinn-whereareyou.js, the handlers in
// pinn-location-routes.js. Switched off: no new questions.
//
// Routes (signed in only), refused: { error, code }:
//   GET  /api/pinn/whereareyou          own questions (with answers) and questions to me, last 24 hours
//   POST /api/pinn/whereareyou          { to: <member ID>, name, toName }   ask (push to the person)
//   POST /api/pinn/whereareyou/answer   { id, lat, lon, accuracy } or { id, text } answer (push back)
// The addresses of version 1.x (/api/pinn/wobistdu, /api/pinn/wobistdu/antwort) still work with the former keys.

routerAdd("GET", "/api/pinn/whereareyou", (e) => require(`${__hooks}/pinn-location-routes.js`).whereAreYou(e, "list", false), $apis.requireAuth("profiles"));
routerAdd("GET", "/api/pinn/wobistdu", (e) => require(`${__hooks}/pinn-location-routes.js`).whereAreYou(e, "list", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/whereareyou", (e) => require(`${__hooks}/pinn-location-routes.js`).whereAreYou(e, "ask", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/wobistdu", (e) => require(`${__hooks}/pinn-location-routes.js`).whereAreYou(e, "ask", true), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/whereareyou/answer", (e) => require(`${__hooks}/pinn-location-routes.js`).whereAreYou(e, "answer", false), $apis.requireAuth("profiles"));
routerAdd("POST", "/api/pinn/wobistdu/antwort", (e) => require(`${__hooks}/pinn-location-routes.js`).whereAreYou(e, "answer", true), $apis.requireAuth("profiles"));
