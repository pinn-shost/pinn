// pb_hooks/pinn-banner.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Own banners (since 1.173.0): every banner at the top of a page (vehicle, home, health, pets, a person …) can be
// personalised by the family: keep the standard picture, take the classic one of earlier versions (where there is
// one) or upload an own photo. One record per family and banner key in the collection "banner_bilder":
//   familie (relation), schluessel ("<kind>" or "<kind>:<id>", e.g. "fahrzeug:abc123"), art ("standard" |
//   "klassisch" | "bild"), bild (data URL of a small JPEG/PNG/WebP, only with art = "bild"), pos (0..100 = vertical
//   position of the photo in the banner), stand (time stamp of the last change), geaendert_von (profile ID).
// Choosing "standard" removes the record. Routes: banner.pb.js.

const COLLECTION = "banner_bilder";
const ARTEN = ["standard", "klassisch", "bild"];
const MAX_CHARS = 700000;      // ~500 KB picture; the app scales photos down to 1600 px before sending
const MAX_PER_FAMILY = 200;    // more banners than that cannot exist in practice
const KEY_RE = /^[a-z]{2,20}(:[A-Za-z0-9_-]{1,40})?$/;

function base() { return require(`${__hooks}/pinn-benutzer.js`); }

function ensureSchema() {
    const lib = base();
    if (lib.findCol(COLLECTION)) return true;
    const fam = lib.findCol(lib.FAMILIEN);
    if (!fam) return false;
    try {
        lib.createCollection({
            type: "base",
            name: COLLECTION,
            fields: [
                { name: "familie", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false },
                { name: "schluessel", type: "text", max: 80 },
                { name: "art", type: "text", max: 12 },
                { name: "bild", type: "text", max: MAX_CHARS + 100 },
                { name: "pos", type: "number" },
                { name: "stand", type: "text", max: 30 },
                { name: "geaendert_von", type: "text", max: 30 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX `idx_banner_bilder_familie_schluessel` ON `" + COLLECTION + "` (`familie`, `schluessel`)"],
            listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        });
        console.log("[Banner] Sammlung \"" + COLLECTION + "\" angelegt.");
        return true;
    } catch (err) {
        console.log("[Banner] Sammlung \"" + COLLECTION + "\" nicht anlegbar: " + err.message);
        return false;
    }
}

function cleanKey(v) {
    const s = String(v || "").trim();
    return KEY_RE.test(s) ? s : "";
}
function cleanArt(v) {
    const s = String(v || "");
    return ARTEN.indexOf(s) >= 0 ? s : "standard";
}
function cleanPos(v) {
    const n = Math.round(Number(v));
    if (!isFinite(n)) return 50;
    return Math.max(0, Math.min(100, n));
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
        return $app.findRecordsByFilter(COLLECTION, "familie = {:f}", "schluessel", MAX_PER_FAMILY, 0, { f: String(familyId) }) || [];
    } catch (e) {
        return [];
    }
}
function record(familyId, key) {
    if (!familyId || !key || !base().findCol(COLLECTION)) return null;
    try {
        return $app.findFirstRecordByFilter(COLLECTION, "familie = {:f} && schluessel = {:k}", { f: String(familyId), k: String(key) });
    } catch (e) {
        return null;
    }
}
// Small description (without the picture) of a record
function meta(rec) {
    const art = cleanArt(rec.getString("art"));
    const hasImage = rec.getString("bild").length > 0;
    return {
        schluessel: rec.getString("schluessel"),
        art: art === "bild" && !hasImage ? "standard" : art,
        pos: cleanPos(rec.get("pos")),
        stand: rec.getString("stand"),
        bild: hasImage,
    };
}

// All choices of a family (without pictures)
function list(familyId) {
    return records(familyId).map(meta).filter(m => m.art !== "standard");
}
// The picture of one banner ("" without one)
function image(familyId, key) {
    const rec = record(familyId, cleanKey(key));
    if (!rec) return { stand: "", bild: "" };
    return { stand: rec.getString("stand"), bild: rec.getString("bild") };
}

// Saves the choice of a banner. bild: undefined = keep the picture, "" / null = remove it, otherwise a new picture.
// art "standard" deletes the record. Returns the new meta (art "standard" when deleted).
function save(familyId, userId, body) {
    if (!ensureSchema()) throw new Error("Die Sammlung \"" + COLLECTION + "\" fehlt.");
    const key = cleanKey(body && body.schluessel);
    if (!key) throw new Error("Ungültiger Banner.");
    const art = cleanArt(body && body.art);
    let rec = record(familyId, key);
    if (art === "standard") {
        if (rec) $app.delete(rec);
        return { schluessel: key, art: "standard", pos: 50, stand: "", bild: false };
    }
    if (!rec) {
        if (records(familyId).length >= MAX_PER_FAMILY) throw new Error("Zu viele eigene Banner.");
        rec = new Record($app.findCollectionByNameOrId(COLLECTION));
        rec.set("familie", familyId);
        rec.set("schluessel", key);
        rec.set("bild", "");
    }
    const raw = body ? body.bild : undefined;
    if (raw !== undefined) {
        if (raw === null || raw === "") rec.set("bild", "");
        else {
            const img = cleanImage(raw);
            if (!img) throw new Error("Das Bild ist zu groß oder kein Bild.");
            rec.set("bild", img);
        }
    }
    if (art === "bild" && !rec.getString("bild")) throw new Error("Bitte zuerst ein Bild auswählen.");
    // the classic look needs no picture - an old one is dropped so the record stays small
    if (art === "klassisch") rec.set("bild", "");
    rec.set("art", art);
    rec.set("pos", cleanPos(body && body.pos));
    rec.set("stand", new Date().toISOString());
    rec.set("geaendert_von", String(userId || ""));
    $app.save(rec);
    return meta(rec);
}

module.exports = { COLLECTION, ARTEN, MAX_CHARS, ensureSchema, cleanKey, cleanArt, cleanPos, cleanImage, list, image, save };
