// pb_hooks/pinn-geburtstage.js – former name of pinn-birthdays.js (until 1.193). Not a *.pb.js file -> not loaded as a hook.
// Kept since 2.0.0 so that add-ons which still load the old path (require(`${__hooks}/pinn-geburtstage.js`)) get the same module.
// New code: require(`${__hooks}/pinn-birthdays.js`).
module.exports = require(`${__hooks}/pinn-birthdays.js`);
