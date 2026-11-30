// pb_hooks/pinnwand.pb.js
// Add-on "pinnwand" (since pinn. 1.172.0; until 1.171 part of the core): the family's pinboard (logic: pinn-pinnwand.js).
//
// On start: creates the collection "pinnwand_bilder" (photos of the notes; protected files, only for the own family) -
// also while the add-on is switched off, so the photos stay reachable as soon as it is switched on again.
// Uploading/downloading goes directly via the PocketBase collection API with sign-in or a file token.
//
// The notes themselves live in the family data of pinn. (key "pinboard", data area "pinnwand") and are saved via
// /api/pinn/bereiche - pinn. then calls pinn-pinnwand.js#afterAreaSave, which queues new notes, replies, reactions and
// reminders for the push sending (only while the add-on is switched on, pinn-erweiterungen.js#serverModule).
//
// Schedule: every minute - sends what was queued (about 20 seconds after saving) and due note reminders. It only reads a
// small state from the cache for this; the family data is only read if there is really something to send. Once a day
// (from 3 a.m.) photos that no longer belong to any note are deleted. Switched off (Settings → Add-ons): nothing happens.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Pinnwand] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-pinnwand.js`).ensureSchema(); } catch (err) { console.log("[Pinnwand] Set-up failed: " + err.message); }
});

cronAdd("pinnPinnwand", "* * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-erweiterungen.js`).isOn("pinnwand")) return;
        require(`${__hooks}/pinn-pinnwand.js`).runCron();
    } catch (err) {
        console.log("[Pinnwand] Schedule error: " + err.message);
    }
});
