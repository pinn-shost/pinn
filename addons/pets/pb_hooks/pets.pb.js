// pb_hooks/pets.pb.js
// Add-on "pets" (since pinn. 1.173.0; until 1.172 part of the core; until add-on 2.0.0 "haustiere"): reminders for the pets
// (Family → Pets). The logic lives in pinn-pets.js, the data is in the family data of pinn. (keys "pets" and "petLog", data area
// "pets") – changeable offline and without its own collection. Switched off (Settings → Add-ons): nothing is sent.
//
// Schedule: every 5 minutes – at most one push per profile a day, at the time of the own
// daily overview (Settings → Notifications, default 07:00):
//   - care (vaccination, deworming, flea/tick protection, vet …): 3 days before, on the day itself and
//     then once a week while it is overdue
//   - birthday of a pet
//   - pet feeder: refill every x days (on the due day, then daily)
// Schedule: every 10 minutes – pet feeder with a fill level sensor in Home Assistant: one push as soon
// as the level is low (again only after refilling).
// Recipients: the caregivers of the pet – without them all profiles of the family except guests,
// the main admin and children with parental controls. Can be switched off per pet ("Reminders by push").

cronAdd("pinnPets", "*/5 * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("pets")) return;
        require(`${__hooks}/pinn-pets.js`).runCron();
    } catch (err) {
        console.log("[Pets] Schedule error: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Pets: " + err.message); } catch (e2) { /* ignore */ }
    }
});

cronAdd("pinnPetFeeder", "*/10 * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("pets")) return;
        require(`${__hooks}/pinn-pets.js`).runFeederCron();
    } catch (err) {
        console.log("[Pets] Pet feeder: " + err.message);
        try { require(`${__hooks}/pinn-errorlog.js`).error("push", "Pet feeder: " + err.message); } catch (e2) { /* ignore */ }
    }
});
