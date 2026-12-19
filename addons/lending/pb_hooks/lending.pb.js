// pb_hooks/lending.pb.js
// Add-on "lending" (Lending; since pinn. 1.176.0, from 1.163.0 to 1.175 part of the core; until add-on 2.0.0 "ausleihe"): reminders
// of the lending list (Lists → Lending). The logic lives in pinn-lending.js, the data is in the family data of pinn. (key "loans", area
// "loans") – changeable offline and without its own collection. Switched off (Settings → Add-ons): nothing is sent.
//
// Schedule: every 10 minutes – at most one push per profile a day, at the time of the own daily overview
// (Settings → Notifications, default 07:00):
//   - the person who has the thing: the day before, on the due day and again every 1 / 3 / 7 days while it is overdue
//   - the person who lent it: on the due day and again every 1 / 3 / 7 days while it is still not back
// Private entries only reach their creator. Things without a due date or with reminders switched off are left alone.

cronAdd("pinnLending", "*/10 * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("lending")) return;
        require(`${__hooks}/pinn-lending.js`).runCron();
    } catch (err) {
        console.log("[Lending] Schedule error: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Lending: " + err.message); } catch (e2) { /* ignore */ }
    }
});
