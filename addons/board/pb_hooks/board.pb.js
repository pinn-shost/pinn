// pb_hooks/board.pb.js
// Add-on "board" (since pinn. 1.172.0; until 1.171 part of the core; until add-on 2.0.0 "pinnwand"): the family's pinboard
// (logic: pinn-board.js).
//
// On start: sets up the collection "board_images" (photos of the notes; protected files, only for the own family; renames
// "pinnwand_bilder" of version 1.x) - also while the add-on is switched off, so the photos stay reachable as soon as it is
// switched on again. Uploading/downloading goes directly via the PocketBase collection API with sign-in or a file token.
//
// The notes themselves live in the family data of pinn. (key "pinboard", data area "pinboard") and are saved via
// /api/pinn/areas - pinn. then calls pinn-board.js#afterAreaSave, which queues new notes, replies, reactions and
// reminders for the push sending (only while the add-on is switched on, pinn-addons.js#serverModule).
//
// Schedule: every minute - sends what was queued (about 20 seconds after saving) and due note reminders. It only reads a
// small state from the cache for this; the family data is only read if there is really something to send. Once a day
// (from 3 a.m.) photos that no longer belong to any note are deleted. Switched off (Settings → Add-ons): nothing happens.

onBootstrap((e) => {
    e.next();
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Board] App schema check failed: " + err.message); }
    try { require(`${__hooks}/pinn-board.js`).ensureSchema(); } catch (err) { console.log("[Board] Set-up failed: " + err.message); }
});

cronAdd("pinnBoard", "* * * * *", () => {
    try {
        if (!require(`${__hooks}/pinn-addons.js`).isOn("board")) return;
        require(`${__hooks}/pinn-board.js`).runCron();
    } catch (err) {
        console.log("[Board] Schedule error: " + err.message);
    }
});
