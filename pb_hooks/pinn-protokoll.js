// pb_hooks/pinn-protokoll.js – former name of pinn-errorlog.js (until 1.193). Not a *.pb.js file -> not loaded as a hook.
// Kept since 2.0.0 so that add-ons which still load the old path (require(`${__hooks}/pinn-protokoll.js`)) get the same module.
// New code: require(`${__hooks}/pinn-errorlog.js`).
module.exports = require(`${__hooks}/pinn-errorlog.js`);
