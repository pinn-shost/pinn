// pb_hooks/pinn-invites.js
// Not a *.pb.js -> not loaded as a hook automatically, only included via require().
//
// Invitations by QR code (since 2.9.0): an admin shows a code, the new family member scans it, chooses the own password and
// is signed in. The code holds a random key in the fragment of the address (/#invite=<key>), so it never reaches a log.
//   - valid for HOURS hours and once; a new code for the same profile replaces the old one
//   - only a checksum of the key is stored
//   - wrong keys count for the lock per network address, like wrong passwords (pinn-sessions.js)
// Collection "invites" (locked): family, profile, key (SHA-256), expires (ms), by

function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COL = "invites";
const HOURS = 48;
function lib() { return require(`${__hooks}/pinn-users.js`); }
function findCol(name) { try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; } }

function ensureSchema() {
    if (findCol(COL)) return true;
    const fam = findCol("families"), prof = findCol("profiles");
    if (!fam || !prof) return true; // set up at the next start
    $app.save(new Collection({
        type: "base",
        name: COL,
        fields: [
            { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
            { name: "profile", type: "relation", collectionId: prof.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
            { name: "key", type: "text", max: 64 },
            { name: "expires", type: "number" },
            { name: "by", type: "text", max: 30 },
            { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        ],
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    }));
    console.log("[Invites] Collection \"" + COL + "\" created.");
    return true;
}
function sweep() {
    try { $app.findRecordsByFilter(COL, "expires < {:n}", "", 200, 0, { n: Date.now() }).forEach(r => { try { $app.delete(r); } catch (e) { /* ignore */ } }); } catch (e) { /* ignore */ }
}
// e: signed-in admin; id: profile. -> { key, expires, username }
function create(e, id) {
    if (!lib().isAdmin(e)) throw new Error(srvMsg("srv.adminsResetPasswords"));
    let rec = null;
    try { rec = $app.findRecordById("profiles", String(id || "")); } catch (err) { throw new Error(srvMsg("srv.profileNotFound")); }
    if (!lib().canManage(e, rec)) throw new Error(srvMsg("srv.profileOtherFamily"));
    const role = rec.getString("role");
    if (role !== "admin" && role !== "member") throw new Error(srvMsg("srv.guestNoPasswordDash"));
    // the code would lead past the second step
    if (require(`${__hooks}/pinn-twofactor.js`).isOn(rec)) throw new Error(srvMsg("srv.twoFactorInvite"));
    sweep();
    $app.findRecordsByFilter(COL, "profile = {:p}", "", 0, 0, { p: rec.id }).forEach(r => $app.delete(r));
    const key = $security.randomString(32);
    const inv = new Record($app.findCollectionByNameOrId(COL));
    inv.set("family", rec.getString("family"));
    inv.set("profile", rec.id);
    inv.set("key", $security.sha256(key));
    inv.set("expires", Date.now() + HOURS * 3600000);
    inv.set("by", e.auth.id);
    $app.save(inv);
    return { key: key, expires: inv.getInt("expires"), hours: HOURS, username: rec.getString("username") };
}
function find(key) {
    const k = String(key || "");
    if (!/^[A-Za-z0-9]{32}$/.test(k)) return null;
    let inv = null;
    try { inv = $app.findFirstRecordByFilter(COL, "key = {:k}", { k: $security.sha256(k) }); } catch (e) { return null; }
    if (inv.getInt("expires") < Date.now()) { try { $app.delete(inv); } catch (e) { /* ignore */ } return null; }
    try { return { invite: inv, profile: $app.findRecordById("profiles", inv.getString("profile")), family: $app.findRecordById("families", inv.getString("family")) }; } catch (e) { return null; }
}
// -> { status, body } | { record }  (record = signed in now)
function use(e, body, accept) {
    const sessions = require(`${__hooks}/pinn-sessions.js`);
    const wait = sessions.ipBlocked(e);
    if (wait) return { status: 429, body: { error: srvMsg("srv.tooManyFailsNet", { wait: sessions.waitText(wait) }), lock: wait } };
    const hit = find(body.key);
    if (!hit) {
        sleep(500);
        sessions.ipFailedAttempt(e);
        return { status: 404, body: { error: srvMsg("srv.inviteGone") } };
    }
    if (require(`${__hooks}/pinn-twofactor.js`).isOn(hit.profile)) return { status: 400, body: { error: srvMsg("srv.twoFactorInvite") } };
    if (!accept) return { status: 200, body: { family: hit.family.getString("name"), username: hit.profile.getString("username"), expires: hit.invite.getInt("expires") } };
    const password = String(body.password || "");
    if (password.length < 8) return { status: 400, body: { error: srvMsg("srv.passwordShort") } };
    const rec = hit.profile;
    rec.setPassword(password);
    rec.set("mustChangePassword", false);
    try { rec.refreshTokenKey(); } catch (err) { /* setPassword renews it anyway */ }
    $app.runInTransaction((tx) => {
        // the code works once: whoever is second finds nothing any more
        const inv = tx.findRecordById(COL, hit.invite.id);
        tx.delete(inv);
        tx.save(rec);
    });
    try { sessions.removeOthers(rec.id, ""); } catch (err) { /* ignore */ }
    try { require(`${__hooks}/pinn-dashboard.js`).clearFails("login:" + rec.getString("family") + ":" + rec.getString("username")); } catch (err) { /* ignore */ }
    try { lib().syncFamilyMembers(rec.getString("family")); } catch (err) { /* at the next sign-in */ }
    return { record: $app.findRecordById("profiles", rec.id) };
}

module.exports = { ensureSchema, create, use, COL, HOURS };
