// pb_hooks/users.pb.js
// Sign-in, families, profiles and the link profile <-> family member for pinn.
//
// On start (see pinn-users.js):
// - creates the collections "benutzer" and "familien" or completes them
// - makes the profile "Admin" the main admin (without a family) or creates it ("Admin"/"Admin")
// - on an existing installation, takes over all data into the family "Familie"
// - separates rezept_bilder per family and keeps the dissolved familien_daten locked (since 1.166.0)
// - creates the push collections "push_abos" and "push_nachrichten"
// The Apple calendar credentials per family are managed by apple_credentials.pb.js (pinn-apple.js),
// the Google account (Android calendar) per family by google_credentials.pb.js (pinn-google.js).
// Family dashboard (profile selection, PIN): dashboard.pb.js / pinn-dashboard.js.
//
// Family members: every profile (except guest/main admin) is exactly one family member. When the
// main admin creates a family or profiles, the members are created right away with the profile names
// (syncFamilyMembers in pinn-users.js) - there are no example members any more. If a profile is
// deleted, its member disappears too.
//
// Guest accounts (role "guest", until 2.0.0 "gast"): created by an admin (/api/pinn/users/create-guest). They have a
// random password known to nobody, do not appear in the sign-in form and only get into the app
// via the family dashboard - without access to the finances.
//
// Device management (sessions.pb.js / pinn-sessions.js): every sign-in gets a session per
// device. Failed attempts also count per network address (also unknown families and profiles);
// if a profile is locked, the admins get a push message and it appears in the error log.
// Changing or resetting the password signs out all other devices of the profile.
//
// Everything is built defensively: an error here is only logged and never prevents the server from starting.

onBootstrap((e) => {
    e.next();
    // Database set-up (pinn-schema.js, which also contains pinn-benutzer.ensureSchema)
    try { require(`${__hooks}/pinn-schema.js`).ensureCurrent(); } catch (err) { console.log("[Sign-in] Set-up failed: " + err.message); }
    // Every profile is a family member: create missing members, remove example members
    try {
        require(`${__hooks}/pinn-users.js`).syncAllFamilyMembers();
    } catch (err) {
        console.log("[Families] Matching the family members failed: " + err.message);
    }
});

// ---------------------------------------------------------------------------------------------
// Sign-in form (without signing in)
// ---------------------------------------------------------------------------------------------

// Check the family and return its profile names. Returns ONLY the family name, the profile names and the
// living arrangement ('family' or 'shared_flat'; 'familie' / 'wg' through the former address) - the sign-in form uses it to show "Family" or "Flat share".
["/api/pinn/family", "/api/pinn/familie"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    let sessions = null;
    try { sessions = require(`${__hooks}/pinn-sessions.js`); } catch (err) { sessions = null; }
    e.response.header().set("Cache-Control", "no-store");
    const ipWait = sessions ? sessions.ipBlocked(e) : 0;
    if (ipWait) {
        sleep(300);
        return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.tooManyFailsNet", { wait: sessions.waitText(ipWait) }), lock: ipWait }));
    }
    let name = "";
    try { name = String(e.request.url.query().get("name") || ""); } catch (err) { name = ""; }
    const fam = lib.findFamily(name);
    if (!fam) {
        sleep(300);
        if (sessions) sessions.ipFailedAttempt(e); // Slow down brute-forcing of family names
        return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyUnknown") }));
    }
    let names = [];
    try {
        names = $app.findRecordsByFilter(lib.USERS, "family = {:f}", "", 0, 0, { f: fam.id })
            .filter(r => r.getString("role") !== "guest") // Guests only via the dashboard
            .map(r => r.getString("username"))
            .sort((a, b) => a.localeCompare(b));
    } catch (err) { names = []; }
    let livingType = "family";
    try { livingType = require(`${__hooks}/pinn-pushtext.js`).livingTypeOf(fam.id); } catch (err) { livingType = "family"; }
    const housing = require(`${__hooks}/pinn-routes.js`).value(e, "housing", livingType);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { name: fam.getString("name"), profiles: names, housing: housing }));
}));

// Device management (pinn-sessions.js) - if the file is missing, the sign-in works as before.
// IMPORTANT: in PocketBase every handler runs isolated - helper functions at the top of this file
// are NOT visible in it. That is why pinn-sessions.js is fetched directly in every handler.

// Sign in: {familie, username, password} or {hauptadmin: true, password}; with two-factor sign-in also {code, trust}
// Protection against brute-forcing: after 5 failed attempts for the same profile it is locked
// (30 s, then each time twice as long, 15 minutes at most) - same rule as for the
// dashboard PIN. The lock only lives in memory and only applies to existing profiles.
// In addition, all failed attempts (also for unknown profiles) count per network address - from 20
// within 30 minutes the address is locked (1 minute, then longer, 30 minutes at most).
routerAdd("POST", "/api/pinn/login", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    const dash = require(`${__hooks}/pinn-dashboard.js`);
    let sessions = null;
    try { sessions = require(`${__hooks}/pinn-sessions.js`); } catch (err) { sessions = null; }
    e.response.header().set("Cache-Control", "no-store");
    const ipWait = sessions ? sessions.ipBlocked(e) : 0;
    if (ipWait) {
        sleep(300);
        return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.tooManyFailsNet", { wait: sessions.waitText(ipWait) }), lock: ipWait }));
    }
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const password = String(body.password || "");
    const username = lib.cleanUsername(body.username);
    let candidates = [];
    let lockId = "";
    let lockFamily = "";
    try {
        if (body.mainAdmin) {
            candidates = $app.findRecordsByFilter(lib.USERS, "role = 'main_admin'", "", 0, 0);
            if (username) candidates = candidates.filter(r => r.getString("username") === username);
            lockId = "login:main_admin";
        } else {
            const fam = lib.findFamily(body.family);
            if (fam && username) {
                candidates = $app.findRecordsByFilter(lib.USERS, "family = {:f} && username = {:u}", "", 1, 0, { f: fam.id, u: username });
                lockId = "login:" + fam.id + ":" + username;
                lockFamily = fam.id;
            }
        }
    } catch (err) { candidates = []; }
    candidates = candidates.filter(r => r.getString("role") !== "guest");
    const known = candidates.length > 0;

    if (known) {
        const wait = dash.lockedFor(lockId);
        if (wait) {
            sleep(300);
            return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.tooManyFails", { wait: dash.waitText(wait) }), lock: wait }));
        }
    }

    const rec = password ? (candidates.find(r => r.validatePassword(password)) || null) : null;
    if (!rec) {
        sleep(700); // slows down brute-forcing of passwords
        const ipLock = sessions ? sessions.ipFailedAttempt(e) : 0;
        if (known) {
            const lock = dash.registerFail(lockId);
            if (lock) {
                console.log("[Sign-in] Too many failed attempts – profile locked for " + dash.waitText(lock) + ".");
                if (sessions) {
                    try { sessions.reportLock(lockFamily, candidates[0].getString("username"), lock, e); } catch (err) { /* ignore */ }
                }
                return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.loginLocked", { wait: dash.waitText(lock) }), lock: lock }));
            }
        }
        if (ipLock) {
            return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.loginLockedNet", { wait: sessions.waitText(ipLock) }), lock: ipLock }));
        }
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.loginFailed") }));
    }
    // Since 1.152.0: the well-known start password "Admin" never works from the internet (pinn. behind an own reverse
    // proxy). It has to be changed in the home network first.
    if (password === "Admin") {
        let outside = true;
        try { outside = require(`${__hooks}/pinn-network.js`).fromOutside(e); } catch (err) { outside = true; }
        if (outside) {
            try { require(`${__hooks}/pinn-alarm.js`).report(e, "start_password", { family: rec.getString("family"), profile: rec.getString("username") }); } catch (err) { /* ignore */ }
            return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.startPasswordRemote"), code: "start_password" }));
        }
    }
    // Two-factor sign-in (since 2.10.0, voluntary): body.code = code of the app or a backup code, body.trust = do not ask this
    // device again. A wrong code counts like a wrong password.
    const second = require(`${__hooks}/pinn-twofactor.js`).loginCheck(e, rec, body.code, body.trust === true);
    if (second !== "ok") {
        if (second === "needed") return e.json(401, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.twoFactorNeeded"), code: "two_factor" }));
        sleep(700);
        if (sessions) sessions.ipFailedAttempt(e);
        const lock = dash.registerFail(lockId);
        if (lock) {
            if (sessions) { try { sessions.reportLock(lockFamily, rec.getString("username"), lock, e); } catch (err) { /* ignore */ } }
            return e.json(429, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.loginLocked", { wait: dash.waitText(lock) }), lock: lock }));
        }
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.twoFactorWrong"), code: "two_factor_wrong" }));
    }
    dash.clearFails(lockId);
    // Reconcile the family's members with their profiles (e.g. creates the own member)
    let authRec = rec;
    const famId = rec.getString("family");
    if (famId) {
        try {
            if (lib.syncFamilyMembers(famId)) authRec = $app.findRecordById(lib.USERS, rec.id);
        } catch (err) { authRec = rec; }
    }
    return $apis.recordAuthResponse(e, authRec);
});

// ---------------------------------------------------------------------------------------------
// Own account
// ---------------------------------------------------------------------------------------------

// Change the own password. Returns a new sign-in, because PocketBase invalidates old sign-ins
// on a password change. All other devices of the profile are signed out afterwards
// (including their push notifications) - this device stays signed in.
routerAdd("POST", "/api/pinn/password", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    if (e.auth.getString("role") === "guest") return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoPassword") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const oldPassword = String(body.oldPassword || "");
    const newPassword = String(body.newPassword || "");
    if (newPassword.length < 8) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: require(`${__hooks}/pinn-messages.js`).msg("srv.newPasswordShort") }));
    if (newPassword === oldPassword) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: require(`${__hooks}/pinn-messages.js`).msg("srv.newPasswordSame") }));
    const rec = $app.findRecordById("profiles", e.auth.id);
    if (!rec.validatePassword(oldPassword)) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.currentPasswordWrong") }));
    rec.setPassword(newPassword);
    rec.set("mustChangePassword", false);
    try { rec.refreshTokenKey(); } catch (err) { /* setPassword renews it anyway */ }
    $app.save(rec);
    let sessions = null;
    try { sessions = require(`${__hooks}/pinn-sessions.js`); } catch (err) { sessions = null; }
    if (sessions) { try { sessions.removeOthers(rec.id, sessions.sidOf(e)); } catch (err) { /* ignore */ } }
    require(`${__hooks}/pinn-twofactor.js`).forgetDevices(rec.id, e);
    return $apis.recordAuthResponse(e, rec);
}, $apis.requireAuth("profiles"));

// ---------------------------------------------------------------------------------------------
// Manage profiles (family admins for their family, main admin for all families)
// ---------------------------------------------------------------------------------------------

// Create a profile. Family admins always create in their own family, the main admin passes
// the family along ("familie"). Optionally linked directly to a family member ("mitglied").
routerAdd("POST", "/api/pinn/users/create", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.adminsCreateProfiles") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    let familyId = lib.familyOf(e);
    if (lib.isMainAdmin(e)) {
        const fam = lib.findFamily(body.family);
        if (!fam) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.chooseFamily") }));
        familyId = fam.id;
    }
    if (!familyId) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNoFamily") }));
    const username = lib.cleanUsername(body.username);
    const password = String(body.password || "");
    const role = body.role === "admin" ? "admin" : "member";
    const member = lib.cleanMemberId(body.member);
    if (!username) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.enterUsername") }));
    if (password.length < 8) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: require(`${__hooks}/pinn-messages.js`).msg("srv.passwordShort") }));
    const taken = lib.profileLinkedTo(familyId, member, "");
    if (taken) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.memberLinked", { name: taken.getString("username") }) }));
    try {
        const rec = new Record($app.findCollectionByNameOrId(lib.USERS));
        rec.set("username", username);
        rec.set("role", role);
        rec.set("family", familyId);
        rec.set("mustChangePassword", true);
        rec.set("member", member);
        rec.setPassword(password);
        $app.save(rec);
        // Without a member sent along (e.g. created by the main admin): create a member with the profile name
        // right away and link it. With a member, the app creates it itself.
        if (!member) lib.syncFamilyMembers(familyId);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, id: rec.id }));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileCreateFailed") }));
    }
}, $apis.requireAuth("profiles"));

// Create a guest account: {username} (main admin additionally {familie}). No family member, no
// known password - it is only opened via the family dashboard.
["/api/pinn/users/create-guest", "/api/pinn/users/create-gast"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.adminsCreateGuests") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    let familyId = lib.familyOf(e);
    if (lib.isMainAdmin(e)) {
        const fam = lib.findFamily(body.family);
        if (!fam) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.chooseFamily") }));
        familyId = fam.id;
    }
    if (!familyId) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNoFamily") }));
    const username = lib.cleanUsername(body.username);
    if (!username) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.enterGuestName") }));
    if (!lib.ensureGuestRole()) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestRoleFailed") }));
    try {
        const rec = new Record($app.findCollectionByNameOrId(lib.USERS));
        rec.set("username", username);
        rec.set("role", "guest");
        rec.set("family", familyId);
        rec.set("mustChangePassword", false);
        rec.set("member", "");
        rec.setPassword($security.randomString(40));
        $app.save(rec);
        return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, id: rec.id }));
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestCreateFailed") }));
    }
}, $apis.requireAuth("profiles")));

// Link an existing profile to a family member or remove the link.
routerAdd("POST", "/api/pinn/users/link", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.adminsLinkProfiles") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const member = lib.cleanMemberId(body.member);
    let rec = null;
    try { rec = $app.findRecordById(lib.USERS, String(body.id || "")); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNotFound") })); }
    if (!lib.canManage(e, rec)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileOtherFamily") }));
    if (member && rec.getString("role") === "guest") return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoMember") }));
    const taken = lib.profileLinkedTo(rec.getString("family"), member, rec.id);
    if (taken) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.memberLinked", { name: taken.getString("username") }) }));
    rec.set("member", member);
    $app.save(rec);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/users/reset-password", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.adminsResetPasswords") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const password = String(body.password || "");
    if (password.length < 8) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: require(`${__hooks}/pinn-messages.js`).msg("srv.passwordShort") }));
    let rec = null;
    try { rec = $app.findRecordById(lib.USERS, String(body.id || "")); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNotFound") })); }
    if (!lib.canManage(e, rec)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileOtherFamily") }));
    if (rec.getString("role") === "guest") return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestNoPasswordDash") }));
    rec.setPassword(password);
    rec.set("mustChangePassword", true);
    try { rec.refreshTokenKey(); } catch (err) { /* setPassword renews it anyway */ }
    $app.save(rec);
    // New password: the profile is signed out on all devices (including push)
    let sessions = null;
    try { sessions = require(`${__hooks}/pinn-sessions.js`); } catch (err) { sessions = null; }
    if (sessions) { try { sessions.removeOthers(rec.id, ""); } catch (err) { /* ignore */ } }
    require(`${__hooks}/pinn-twofactor.js`).forgetDevices(rec.id, null);
    try { require(`${__hooks}/pinn-dashboard.js`).clearFails("login:" + rec.getString("family") + ":" + rec.getString("username")); } catch (err) { /* ignore */ }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles"));

routerAdd("POST", "/api/pinn/users/set-role", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.adminsChangeRoles") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const role = body.role === "admin" ? "admin" : "member";
    let rec = null;
    try { rec = $app.findRecordById(lib.USERS, String(body.id || "")); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNotFound") })); }
    if (!lib.canManage(e, rec)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileOtherFamily") }));
    if (rec.getString("role") === "guest") return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.guestRoleFixed") }));
    // Family admins must leave at least one admin; the main admin may change that
    if (!lib.isMainAdmin(e) && role === "member" && rec.getString("role") === "admin" && lib.adminCount(rec.getString("family")) <= 1) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.lastAdmin") }));
    }
    rec.set("role", role);
    $app.save(rec);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles"));

// Delete a profile. Its push subscriptions are removed automatically.
routerAdd("POST", "/api/pinn/users/delete", (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.adminsDeleteProfiles") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const id = String(body.id || "");
    if (id === e.auth.id) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.ownProfileNoDelete") }));
    let rec = null;
    try { rec = $app.findRecordById(lib.USERS, id); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileNotFound") })); }
    if (!lib.canManage(e, rec)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.profileOtherFamily") }));
    if (!lib.isMainAdmin(e) && rec.getString("role") === "admin" && lib.adminCount(rec.getString("family")) <= 1) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.lastAdmin") }));
    }
    const recFamily = rec.getString("family");
    const recMember = rec.getString("member");
    $app.delete(rec);
    // The associated family member disappears with the profile
    if (recFamily && recMember) lib.removeFamilyMember(recFamily, recMember);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles"));

// ---------------------------------------------------------------------------------------------
// Manage families (main admin only)
// ---------------------------------------------------------------------------------------------

["/api/pinn/families", "/api/pinn/familien"].forEach((path) => routerAdd("GET", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminFamilies") }));
    e.response.header().set("Cache-Control", "no-store");
    // Catch up on the set-up if necessary and take over existing profiles/data without a family
    const problem = lib.ensureReady();
    if (!problem) {
        lib.migrateOrphans();
        lib.syncAllFamilyMembers();
    }
    const result = lib.allFamilies().map(f => {
        let profiles = [];
        try {
            profiles = $app.findRecordsByFilter(lib.USERS, "family = {:f}", "", 0, 0, { f: f.id }).map(r => ({
                id: r.id,
                username: r.getString("username"),
                role: require(`${__hooks}/pinn-routes.js`).value(e, "role", r.getString("role")),
                mustChangePassword: r.getBool("mustChangePassword"),
                systemRights: r.getString("role") === "admin" && r.getBool("system_rights"),
            })).sort((a, b) => a.username.localeCompare(b.username));
        } catch (err) { profiles = []; }
        let apple = false;
        try { apple = require(`${__hooks}/pinn-apple.js`).hasCredentials(f.id); } catch (err) { apple = false; }
        let google = false;
        try { google = require(`${__hooks}/pinn-google.js`).hasCredentials(f.id); } catch (err) { google = false; }
        let livingType = "family";
        try { livingType = require(`${__hooks}/pinn-pushtext.js`).livingTypeOf(f.id); } catch (err) { livingType = "family"; }
        const housing = require(`${__hooks}/pinn-routes.js`).value(e, "housing", livingType);
        return { id: f.id, name: f.getString("name"), apple: apple, google: google, housing: housing, profiles: profiles };
    });
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { families: result, warning: problem }));
}, $apis.requireAuth("profiles")));

// New family including the first family admin: {name, adminName, adminPassword, wohnform}
// wohnform: 'family' (default) or 'shared_flat' (former values 'familie'/'wg' are accepted) - is afterwards in the
// settings area (key "housing")
// and can later be changed under Settings → Family members → Living arrangement.
["/api/pinn/families/create", "/api/pinn/familien/create"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminCreateFamily") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const name = lib.cleanFamilyName(body.name);
    const adminName = lib.cleanUsername(body.adminName);
    const adminPassword = String(body.adminPassword || "");
    const livingType = require(`${__hooks}/pinn-former.js`).value("housing", String(body.housing || "")) === "shared_flat" ? "shared_flat" : "family";
    if (!name) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.enterFamilyName") }));
    if (lib.findFamily(name)) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyExists") }));
    if (!adminName) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.enterFamilyAdminName") }));
    if (adminPassword.length < 8) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.startPasswordShort") }));
    const problem = lib.ensureReady();
    if (problem) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: problem }));
    if (!require(`${__hooks}/pinn-areas.js`).ensureSchema()) return e.json(503, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.areasNotReady") }));
    let familyId = "";
    let step = "";
    const adminMember = "m" + Date.now();
    try {
        $app.runInTransaction((tx) => {
            step = srvMsg("srv.stepSaveFamily");
            const fam = new Record(tx.findCollectionByNameOrId(lib.FAMILIES));
            fam.set("name", name);
            tx.save(fam);
            familyId = fam.id;
            step = srvMsg("srv.stepFamilyData");
            // Since 1.166.0 straight into the family areas (pinn-areas.js) - there is no family record any more.
            // No example members: the family starts with only its admin as a member
            const startData = {
                members: [{ id: adminMember, name: adminName, role: "", color: lib.MEMBER_COLORS[0], displayMode: "name" }],
                lastName: lib.lastNameFromFamily(name),
            };
            if (livingType === "shared_flat") startData.housing = "shared_flat";
            require(`${__hooks}/pinn-areas.js`).seedNew(tx, fam.id, startData);
            step = srvMsg("srv.stepFamilyAdmin");
            const u = new Record(tx.findCollectionByNameOrId(lib.USERS));
            u.set("username", adminName);
            u.set("role", "admin");
            u.set("family", fam.id);
            u.set("mustChangePassword", true);
            u.set("member", adminMember);
            u.setPassword(adminPassword);
            tx.save(u);
        });
    } catch (err) {
        console.log("[Families] Creating failed at \"" + step + "\": " + err.message);
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyCreateFailed", { step: step, error: err.message }) }));
    }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true, id: familyId, housing: require(`${__hooks}/pinn-routes.js`).value(e, "housing", livingType) }));
}, $apis.requireAuth("profiles")));

["/api/pinn/families/rename", "/api/pinn/familien/rename"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminRenameFamily") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    const name = lib.cleanFamilyName(body.name);
    if (!name) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.enterFamilyName") }));
    let fam = null;
    try { fam = $app.findRecordById(lib.FAMILIES, String(body.id || "")); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyNotFound") })); }
    const other = lib.findFamily(name);
    if (other && other.id !== fam.id) return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyExists") }));
    fam.set("name", name);
    $app.save(fam);
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles")));

// Delete a family: profiles, family data, recipe images and tasks are deleted with it.
["/api/pinn/families/delete", "/api/pinn/familien/delete"].forEach((path) => routerAdd("POST", path, (e) => {
    const srvMsg = require(`${__hooks}/pinn-messages.js`).msg;
    const lib = require(`${__hooks}/pinn-users.js`);
    if (!lib.isMainAdmin(e)) return e.json(403, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.mainAdminDeleteFamily") }));
    const body = require(`${__hooks}/pinn-routes.js`).input(e);
    let fam = null;
    try { fam = $app.findRecordById(lib.FAMILIES, String(body.id || "")); } catch (err) { return e.json(404, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyNotFound") })); }
    const famId = fam.id;
    try {
        $app.delete(fam); // The family's Apple credentials are deleted automatically
    } catch (err) {
        return e.json(400, require(`${__hooks}/pinn-routes.js`).answer(e, { error: srvMsg("srv.familyDeleteFailed", { error: err.message }) }));
    }
    // Remove the calendar file of the deleted family
    try { require(`${__hooks}/calendar-sync.js`).removeCalendarFile(famId); } catch (err) { /* ignore */ }
    try { $app.store().remove("pinnAppleSync:" + famId); } catch (err) { /* ignore */ }
    return e.json(200, require(`${__hooks}/pinn-routes.js`).answer(e, { success: true }));
}, $apis.requireAuth("profiles")));

// ---------------------------------------------------------------------------------------------
// Calendar file of the OWN family, only for signed-in users. It lives in pb_data instead of the
// public pb_public. Each family gets only its own file.
// In addition come the own calendars (pinn-calendars.js) that the signed-in profile may see:
// shared ones of the family and the own private ones - including the calendar list (X-PINN-KALENDER).
// ---------------------------------------------------------------------------------------------
["/api/pinn/calendar", "/api/pinn/kalender"].forEach((path) => routerAdd("GET", path, (e) => {
    let text = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";
    try {
        const familyId = require(`${__hooks}/pinn-users.js`).familyOf(e);
        if (familyId) {
            const own = require(`${__hooks}/calendar-sync.js`).readCalendarText(familyId);
            if (own) text = own;
        }
    } catch (err) { /* not generated yet */ }
    try {
        text = require(`${__hooks}/pinn-calendars.js`).mergeInto(text, e);
    } catch (err) { /* pinn-calendars.js not available (yet) */ }
    e.response.header().set("Content-Type", "text/calendar; charset=utf-8");
    e.response.header().set("Cache-Control", "no-store");
    return e.string(200, text);
}, $apis.requireAuth("profiles")));
