// pb_hooks/pinn-design.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
// Personal design settings per profile (across devices).
//
// Stored in the profile (collection "profiles") in the hidden JSON field "design_settings":
//   { values: { key: value, ... }, revision: <timestamp in ms> }   (until 2.0.0 { werte, stand } – read as well;
//   a former route address answers with the former keys, readDesign() offers them to add-ons as well)
// The values have English keys since 2.0.0 stage F2c (language, country, moneySymbol, emergencyPolice … – pinn-vocab.js
// DESIGN); the former ones (sprache, land, geldSym, notrufPolizei …) are understood and readable as hidden getters.
// "revision" is the time of the last change on the device. The server always keeps the
// newer state - so a device that submits old settings after being offline does not overwrite any
// newer changes from another device.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const FIELD = "design_settings";
const MAX_KEYS = 60;
const MAX_KEY_LEN = 40;
const MAX_STRING_LEN = 300;

// Make sure the field exists in the profile. true = present.
function ensureField() {
    const lib = require(`${__hooks}/pinn-users.js`);
    const col = lib.findCol(lib.USERS);
    if (!col) return false;
    if (lib.hasField(col, FIELD)) return true;
    try {
        col.fields.add(lib.makeField({ name: FIELD, type: "json", maxSize: 20000, hidden: true }));
        $app.save(col);
        console.log("[Design] Field \"" + FIELD + "\" created in the profiles.");
        return true;
    } catch (err) {
        console.log("[Design] Field \"" + FIELD + "\" could not be created: " + err.message);
        return false;
    }
}

// Only allow simple values (text, number, yes/no, lists of text/numbers).
function cleanValue(v) {
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return isFinite(v) ? v : undefined;
    if (typeof v === "string") return v.slice(0, MAX_STRING_LEN);
    if (Array.isArray(v)) {
        const out = [];
        for (let i = 0; i < v.length && out.length < 30; i++) {
            const x = v[i];
            if (typeof x === "string") out.push(x.slice(0, MAX_STRING_LEN));
            else if (typeof x === "number" && isFinite(x)) out.push(x);
            else if (typeof x === "boolean") out.push(x);
        }
        return out;
    }
    return undefined;
}

function cleanDesign(input) {
    const src = require(`${__hooks}/pinn-former.js`).toNew("design", (input && typeof input === "object" && !Array.isArray(input)) ? input : {});
    const rawValues = (src.values && typeof src.values === "object" && !Array.isArray(src.values)) ? src.values : {};
    const values = {};
    let n = 0;
    Object.keys(rawValues).forEach(k => {
        if (n >= MAX_KEYS) return;
        if (!/^[A-Za-z0-9_.-]+$/.test(k) || k.length > MAX_KEY_LEN) return;
        const v = cleanValue(rawValues[k]);
        if (v === undefined) return;
        values[k] = v;
        n++;
    });
    let revision = parseInt(src.revision, 10);
    if (!isFinite(revision) || revision < 0) revision = 0;
    // Do not take over a device time that lies far in the future
    const maxRevision = Date.now() + 24 * 60 * 60 * 1000;
    if (revision > maxRevision) revision = maxRevision;
    return { values: values, revision: revision };
}

function readDesign(userRec) {
    let raw = {};
    try {
        raw = require(`${__hooks}/calendar-sync.js`).parseRecordData(userRec.get(FIELD)) || {};
    } catch (err) { raw = {}; }
    const design = cleanDesign(raw);
    require(`${__hooks}/pinn-vocab.js`).designGetters(design.values);
    return require(`${__hooks}/pinn-former.js`).withFormer("design", design);
}
// The design with the former keys { werte, stand } (answers through a former address; kept for add-ons)
function forApp(design) { return require(`${__hooks}/pinn-former.js`).toFormer("design", design || {}); }

// Saves if the new state is not older. Returns { design, applied, error }.
function saveDesign(userId, input) {
    const incoming = cleanDesign(input);
    if (!incoming.revision) incoming.revision = Date.now();
    ensureField();
    const rec = $app.findRecordById("profiles", userId);
    const current = readDesign(rec);
    if (current.revision > incoming.revision) {
        // Changed later on another device -> that state applies
        return { design: current, applied: false, error: "" };
    }
    rec.set(FIELD, incoming);
    $app.save(rec);
    let saved = incoming;
    try { saved = readDesign($app.findRecordById("profiles", userId)); } catch (err) { saved = incoming; }
    if (JSON.stringify(saved) !== JSON.stringify(incoming)) {
        return { design: saved, applied: false, error: srvMsg("srv.designNotSaved", { field: FIELD }) };
    }
    return { design: saved, applied: true, error: "" };
}

module.exports = { FIELD, ensureField, cleanDesign, readDesign, saveDesign, forApp };
