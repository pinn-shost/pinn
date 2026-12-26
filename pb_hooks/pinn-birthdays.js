// pb_hooks/pinn-birthdays.js
// Not a *.pb.js -> NOT loaded automatically as a hook, only included via require()
// (route in birthdays.pb.js).
//
// Birthdays for the app. Since 2.4.1 pinn. itself no longer reads birthdays from iCloud or Google contacts:
//  - The birthdays of the family members come from the date of birth in the emergency pass; the app adds them itself
//    (pb_public/js/birthdays.js), the push messages are in pinn-family-birthdays.js.
//  - Everything from contacts is the job of an add-on (interface version 16): the server module of a switched-on add-on may export
//    birthdays(familyId) -> null (not in charge) or { updated, list: [{ n, m, d, y, c, member }] }. c = id of the contact,
//    member = ID of the family member the contact belongs to. Used by the add-on "contacts".
//  - familyPart() only reads the list the former family accounts saved last (pb_data/pinn_birthdays_<family id>.json), so the
//    add-on can offer to take those people over. Nothing writes that file any more.

const MAX_ENTRIES = 3000;

function validFamilyId(id) {
    return /^[a-z0-9]{15}$/.test(String(id || ""));
}

// Birthday list of an add-on or null
function bookPart(familyId) {
    if (!validFamilyId(familyId)) return null;
    let mods = [];
    try { mods = require(`${__hooks}/pinn-addons.js`).modules(); } catch (e) { mods = []; }
    for (let i = 0; i < mods.length; i++) {
        if (typeof mods[i].mod.birthdays !== "function") continue;
        try {
            const r = mods[i].mod.birthdays(familyId);
            if (r && Array.isArray(r.list)) return { updated: String(r.updated || ""), list: r.list };
        } catch (e) { console.log("[Birthdays] Add-on \"" + mods[i].id + "\": " + e.message); }
    }
    return null;
}

// For the app: the list of the add-on (configured = an add-on is in charge)
function forFamily(familyId) {
    const book = bookPart(familyId);
    const list = (book ? book.list : []).slice(0, MAX_ENTRIES).map(b => ({ n: b.n, m: b.m, d: b.d, y: b.y || null, q: "c", c: String(b.c || ""), member: String(b.member || "") }));
    return {
        configured: !!book,
        revision: book ? book.updated : "",
        list: list,
        error: "",
        sources: { apple: false, google: false, book: !!book },
        count: { apple: 0, google: 0, book: list.length },
    };
}

// Last saved list of the former family accounts or null
function familyPart(familyId) {
    if (!validFamilyId(familyId)) return null;
    try {
        const path = require(`${__hooks}/pinn-datafiles.js`).prefixed("pinn_birthdays_", familyId);
        const o = JSON.parse(toString($os.readFile(path)));
        return o && Array.isArray(o.list) ? { updated: o.updated || "", list: o.list, error: "" } : null;
    } catch (e) {
        return null;
    }
}

// For versions of the add-on "contacts" before 1.1.0: there is no family account for birthdays any more
function sourcesOf() {
    return { apple: false, google: false };
}

module.exports = { forFamily, familyPart, sourcesOf };
