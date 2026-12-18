// pb_hooks/pinn-schnittstelle.js – former name of pinn-addonapi.js (until 1.193). Not a *.pb.js file -> not loaded as a hook.
// Kept since 2.0.0 so that add-ons which still load the old path (require(`${__hooks}/pinn-schnittstelle.js`)) get the same module.
// New code: require(`${__hooks}/pinn-addonapi.js`).
module.exports = require(`${__hooks}/pinn-addonapi.js`);
