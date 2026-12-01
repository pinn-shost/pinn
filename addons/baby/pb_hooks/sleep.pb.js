// pb_hooks/sleep.pb.js
// Add-on "Baby" for pinn.: sleep with predicted nap windows, feeding with a forecast, diapers, growth
// (WHO percentiles), tummy time, temperature and notes, with reminders.
// The logic and the set-up of the collections live in pinn-sleep.js.
// The add-on is installed and switched on/off in pinn. (Settings → Add-ons, pinn. 1.171.0 or newer); pinn. loads the page files itself.
//
//   start       creates the collections "sleep_children", "sleep_logs" and "baby_entries"
//   cron */2    push shortly before the next sleep window / feed (only for people who switched the reminder on, only while the
//               add-on is switched on)
//   delete      deleting a child deletes its sleep log and all other entries
//
// Everything is built defensively: an error here is only logged and never prevents the server from starting.

onBootstrap((e) => {
    e.next();
    // let the app set up its own database first (it knows the collection "familien")
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Sleep] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-sleep.js`).ensureSchema(); } catch (err) { console.log("[Sleep] Set-up failed: " + err.message); }
});

cronAdd("pinnSleepNotify", "*/2 * * * *", () => {
    try {
        const lib = require(`${__hooks}/pinn-sleep.js`);
        if (!lib.addonOn()) return;
        lib.runNotices();
    } catch (err) { console.log("[Sleep] Reminder check failed: " + err.message); }
});

onRecordAfterDeleteSuccess((e) => {
    try { require(`${__hooks}/pinn-sleep.js`).cleanupChild(e.record.id); } catch (err) { console.log("[Sleep] Clean-up failed: " + err.message); }
    e.next();
}, "sleep_children");
