// pb_hooks/pinn-banner.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Own banners (since 1.173.0): every banner at the top of a page (vehicle, home, health, pets, a person …) can be
// personalised by the family: keep the standard picture, take the classic one of earlier versions (where there is
// one) or upload an own photo. One record per family and banner key in the collection "banner_images":
//   family (relation), key ("<kind>" or "<kind>:<id>", e.g. "fahrzeug:abc123"), kind ("standard" | "classic" | "image" or the name
//   of a moving picture, see SCENES;
//   until 2.0.0 "klassisch" / "bild" – a former route address gets these former values, pinn-routes.js), image (data URL of a small
//   JPEG/PNG/WebP, only with kind = "image"), pos (0..100 = vertical position of the photo in the banner),
//   pos_x (0..100 = horizontal position) and zoom (1..3) since 2.11.0 - zoom 0 = saved before, then pos_x counts as 50,
//   revision (time stamp of the last change), changed_by (profile ID).
// Choosing "standard" removes the record. Routes: banner.pb.js.

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const COLLECTION = "banner_images";
// the moving pictures (since 2.11.0) are drawn by the app, js/bannerscenes.js - the server only keeps the name
const SCENES = ["lake", "coast", "balloons", "winter", "train"];
const KINDS = ["standard", "classic", "image"].concat(SCENES);
const MAX_CHARS = 700000;      // ~500 KB picture; the app scales photos down to 1600 px before sending
const MAX_PER_FAMILY = 200;    // more banners than that cannot exist in practice
const KEY_RE = /^[a-z]{2,20}(:[A-Za-z0-9_-]{1,40})?$/;

function base() { return require(`${__hooks}/pinn-users.js`); }

function ensureSchema() {
    const lib = base();
    const existing = lib.findCol(COLLECTION);
    if (existing) return addFields(existing);
    const fam = lib.findCol(lib.FAMILIES);
    if (!fam) return false;
    try {
        lib.createCollection({
            type: "base",
            name: COLLECTION,
            fields: [
                { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                { name: "key", type: "text", max: 80 },
                { name: "kind", type: "text", max: 12 },
                { name: "image", type: "text", max: MAX_CHARS + 100 },
                { name: "pos", type: "number" },
                { name: "pos_x", type: "number" },
                { name: "zoom", type: "number" },
                { name: "revision", type: "text", max: 30 },
                { name: "changed_by", type: "text", max: 30 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_banner_images_family_key` ON `" + COLLECTION + "` (`family`, `key`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        });
        console.log("[Banner] Collection \"" + COLLECTION + "\" created.");
        return true;
    } catch (err) {
        console.log("[Banner] Collection \"" + COLLECTION + "\" could not be created: " + err.message);
        return false;
    }
}

// Fields of 2.11.0 on a collection from before
function addFields(col) {
    const missing = ["pos_x", "zoom"].filter(n => !col.fields.getByName(n));
    if (!missing.length) return true;
    try {
        missing.forEach(n => col.fields.add(new NumberField({ name: n })));
        $app.save(col);
        return true;
    } catch (err) {
        console.log("[Banner] New fields could not be added: " + err.message);
        return false;
    }
}

function cleanKey(v) {
    const s = String(v || "").trim();
    return KEY_RE.test(s) ? s : "";
}
// Kind of either name (former values from the app and old records) -> English
function cleanKind(v) {
    const s = require(`${__hooks}/pinn-former.js`).value("bannerKind", String(v || ""));
    return KINDS.indexOf(s) >= 0 ? s : "standard";
}
function cleanPos(v) {
    const n = Math.round(Number(v));
    if (!isFinite(n)) return 50;
    return Math.max(0, Math.min(100, n));
}
function cleanZoom(v) {
    const n = Number(v);
    return isFinite(n) && n >= 1 ? Math.min(3, Math.round(n * 100) / 100) : 1;
}
// Only small pictures as data URL (JPEG, PNG, WebP) with clean base64
function cleanImage(v) {
    const s = String(v || "");
    if (!s || s.length > MAX_CHARS) return "";
    const m = /^data:image\/(jpeg|png|webp);base64,/.exec(s.slice(0, 40));
    if (!m) return "";
    const data = s.slice(m[0].length);
    if (data.length < 100 || /[^A-Za-z0-9+/=]/.test(data)) return "";
    return s;
}

function records(familyId) {
    if (!familyId || !base().findCol(COLLECTION)) return [];
    try {
        return $app.findRecordsByFilter(COLLECTION, "family = {:f}", "key", MAX_PER_FAMILY, 0, { f: String(familyId) }) || [];
    } catch (e) {
        return [];
    }
}
function record(familyId, key) {
    if (!familyId || !key || !base().findCol(COLLECTION)) return null;
    try {
        return $app.findFirstRecordByFilter(COLLECTION, "family = {:f} && key = {:k}", { f: String(familyId), k: String(key) });
    } catch (e) {
        return null;
    }
}
// Small description (without the picture) of a record
function meta(rec) {
    const kind = cleanKind(rec.getString("kind"));
    const hasImage = rec.getString("image").length > 0;
    return {
        key: rec.getString("key"),
        kind: kind === "image" && !hasImage ? "standard" : kind,   // English since 2.0.0 (banner.pb.js answers former values if asked)
        pos: cleanPos(rec.get("pos")),
        posX: Number(rec.get("zoom")) >= 1 ? cleanPos(rec.get("pos_x")) : 50,
        zoom: cleanZoom(rec.get("zoom")),
        revision: rec.getString("revision"),
        image: hasImage,
    };
}

// All choices of a family (without pictures)
function list(familyId) {
    return records(familyId).map(meta).filter(m => m.kind !== "standard");
}
// The picture of one banner ("" without one)
function image(familyId, key) {
    const rec = record(familyId, cleanKey(key));
    if (!rec) return { revision: "", image: "" };
    return { revision: rec.getString("revision"), image: rec.getString("image") };
}

// Saves the choice of a banner. bild: undefined = keep the picture, "" / null = remove it, otherwise a new picture.
// art "standard" deletes the record. Returns the new meta (art "standard" when deleted).
function save(familyId, userId, body) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    if (!ensureSchema()) throw new Error(srvMsg("srv.collectionMissing", { name: COLLECTION }));
    const key = cleanKey(body && body.key);
    if (!key) throw new Error(srvMsg("srv.invalidBanner"));
    const kind = cleanKind(body && body.kind);
    let rec = record(familyId, key);
    if (kind === "standard") {
        if (rec) $app.delete(rec);
        return { key: key, kind: "standard", pos: 50, posX: 50, zoom: 1, revision: "", image: false };
    }
    if (!rec) {
        if (records(familyId).length >= MAX_PER_FAMILY) throw new Error(srvMsg("srv.tooManyBanners"));
        rec = new Record($app.findCollectionByNameOrId(COLLECTION));
        rec.set("family", familyId);
        rec.set("key", key);
        rec.set("image", "");
    }
    const raw = body ? body.image : undefined;
    if (raw !== undefined) {
        if (raw === null || raw === "") rec.set("image", "");
        else {
            const img = cleanImage(raw);
            if (!img) throw new Error(srvMsg("srv.imageTooBigOrNoImage"));
            rec.set("image", img);
        }
    }
    if (kind === "image" && !rec.getString("image")) throw new Error(srvMsg("srv.pickImageFirst"));
    // only the own photo needs a picture - an old one is dropped so the record stays small
    if (kind !== "image") rec.set("image", "");
    rec.set("kind", kind);
    rec.set("pos", cleanPos(body && body.pos));
    rec.set("pos_x", cleanPos(body && body.posX));
    rec.set("zoom", cleanZoom(body && body.zoom));
    rec.set("revision", new Date().toISOString());
    rec.set("changed_by", String(userId || ""));
    $app.save(rec);
    return meta(rec);
}

module.exports = { COLLECTION, KINDS, SCENES, MAX_CHARS, ensureSchema, cleanKey, cleanKind, cleanPos, cleanImage, list, image, save };

// Former German export names, kept so that add-ons written before 1.193.0 keep working (see MIGRATION-2.0.md).
Object.assign(module.exports, {
    ARTEN: ["standard", "klassisch", "bild"],
    cleanArt: module.exports.cleanKind
});
