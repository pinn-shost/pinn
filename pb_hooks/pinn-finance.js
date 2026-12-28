// pb_hooks/pinn-finance.js
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Finance: expenses and income (income = negative amount) live in a dedicated PocketBase collection "ausgaben" (not in
// familien_daten), so that the family record does not grow with every purchase.
// Budget, categories and recurring expenses are small and still live in familien_daten
// (key "finance") - there they are synchronised between the devices like everything else.
//
// Gentle on CPU and memory:
//  - only single database accesses per action, no schedule, no background work
//  - evaluations (weeks/months/years, categories) are calculated by the app itself
//  - the app generates the ID of a new entry itself; an entry sent again (e.g. after
//    a connection loss in the store) is therefore only updated, never created twice
//
// Fields of the collection "ausgaben":
//   amount (euro, 2 decimal places; negative = income), date (YYYY-MM-DD), category (category ID from the app),
//   titel, laden, liste (ID of the shopping list, if booked from shopping),
//   artikel (purchased items, one line per item), bezahlt_von (ID of the family member),
//   notiz, erstellt_von (profile ID), familie (relation - each family only sees its own),
//   reference (assignment: "position:<position ID>" or "depot:<depot ID>" for the category Savings,
//          "child:<member ID>" for the category Children, "vehicle:<vehicle ID>" for entries from "Vehicles";
//          until 2.0.0 stage F2b: spar:, kind:, fahrzeug:),
//   kasse (ID of the fund, see pinn-funds.js - empty = household fund),
//   aufteilung (member IDs among whom an expense in a shared fund is split; empty = all;
//               for a settlement (category "settlement", until 2.0.0 "ausgleich") the person who received the money)
// Access only via the signed-in routes in finance.pb.js (collection API locked).
// Every profile only sees the bookings of the funds of which it is a member.
// New bookings appear for the other members of the fund under the 🔔 bell (pinn-notices.js).

// English message for the app, translated there (since 2.0.0, pinn-messages.js)
function srvMsg(key, vals) { return require(`${__hooks}/pinn-messages.js`).msg(key, vals); }
const EXPENSES = "expenses";

function findCol(name) {
    try { return $app.findCollectionByNameOrId(name); } catch (e) { return null; }
}
function hasField(col, name) {
    try { return !!col.fields.getByName(name); } catch (e) { return false; }
}
function makeField(def) {
    const tmp = new Collection({ type: "base", name: "pinn_tmp_" + def.name, fields: [def] });
    return tmp.fields.getByName(def.name);
}
function familyRelationDef(famCol) {
    return { name: "family", type: "relation", collectionId: famCol.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false };
}

// Create the collection if it is missing; add the field "familie" if the collection was created before the
// families collection.
function ensureSchema() {
    const fam = findCol("families");
    let col = findCol(EXPENSES);
    if (!col) {
        try {
            const fields = [
                { name: "amount", type: "number", required: false },
                { name: "date", type: "text", max: 10 },
                { name: "category", type: "text", max: 60 },
                { name: "title", type: "text", max: 200 },
                { name: "shop", type: "text", max: 100 },
                { name: "list", type: "text", max: 60 },
                { name: "item", type: "text", max: 6000 },
                { name: "paid_by", type: "text", max: 100 },
                { name: "note", type: "text", max: 1000 },
                { name: "created_by", type: "text", max: 30 },
                { name: "reference", type: "text", max: 60 },
                { name: "fund", type: "text", max: 30 },
                { name: "split", type: "text", max: 600 },
                { name: "created", type: "autodate", onCreate: true, onUpdate: false },
                { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
            ];
            if (fam) fields.push(familyRelationDef(fam));
            $app.save(new Collection({
                type: "base",
                name: EXPENSES,
                fields: fields,
                indexes: [
                    "CREATE INDEX `idx_expenses_date` ON `" + EXPENSES + "` (`date`)",
                    "CREATE INDEX `idx_expenses_fund` ON `" + EXPENSES + "` (`fund`)",
                ],
                listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
            }));
            console.log("[Finance] Collection \"" + EXPENSES + "\" created.");
        } catch (err) {
            console.log("[Finance] Could not create the collection: " + err.message);
        }
        return;
    }
    if (fam && !hasField(col, "family")) {
        try {
            col.fields.add(makeField(familyRelationDef(fam)));
            $app.save(col);
            console.log("[Finance] Field \"familie\" added to \"" + EXPENSES + "\".");
        } catch (err) {
            console.log("[Finance] Field \"familie\" could not be created: " + err.message);
        }
    }
    // Add the assignment to a savings goal or child (Savings / Pocket money)
    if (!hasField(col, "reference")) {
        try {
            col = findCol(EXPENSES);
            col.fields.add(makeField({ name: "reference", type: "text", max: 60 }));
            $app.save(col);
            console.log("[Finance] Field \"bezug\" added to \"" + EXPENSES + "\".");
        } catch (err) {
            console.log("[Finance] Field \"bezug\" could not be created: " + err.message);
        }
    }
    // Funds: add the assignment of the booking and the splitting
    [{ name: "fund", type: "text", max: 30 }, { name: "split", type: "text", max: 600 }].forEach(def => {
        col = findCol(EXPENSES);
        if (!col || hasField(col, def.name)) return;
        try {
            col.fields.add(makeField(def));
            if (def.name === "fund") col.indexes.push("CREATE INDEX `idx_expenses_fund` ON `" + EXPENSES + "` (`fund`)");
            $app.save(col);
            console.log("[Finance] Field \"" + def.name + "\" added to \"" + EXPENSES + "\".");
        } catch (err) {
            console.log("[Finance] Field \"" + def.name + "\" could not be created: " + err.message);
        }
    });
}

function isIsoDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }
function isRecordId(s) { return /^[a-z0-9]{15}$/.test(String(s || "")); }
function cleanLink(v) {
    const s = String(v == null ? "" : v).trim();
    // English prefixes since 2.0.0 (stage F2b); the former ones (spar, kind, fahrzeug) are still accepted
    return /^(position|child|depot|vehicle|spar|kind|fahrzeug):[A-Za-z0-9_-]{1,50}$/.test(s) ? s : "";
}
function cleanText(v, max) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max); }
function cleanSplit(v) {
    const arr = Array.isArray(v) ? v : String(v == null ? "" : v).split(",");
    return arr.map(x => String(x || "").trim()).filter((x, i, a) => /^[A-Za-z0-9_-]{1,40}$/.test(x) && a.indexOf(x) === i).slice(0, 30);
}
function funds() { return require(`${__hooks}/pinn-funds.js`); }
// Fund of a booking (old bookings without a fund belong to the household fund)
function fundOf(rec, acc) { return rec.getString("fund") || acc.householdAll || ""; }

// English stored values (category, link prefix; since 2.0.0 stage F2b) - an older booking or an imported old export
// is answered English as well
function toClient(r) {
    const items = r.getString("item");
    return require(`${__hooks}/pinn-vocab.js`).expenseToNew({
        id: r.id,
        amount: Math.round(r.getFloat("amount") * 100) / 100,
        date: r.getString("date"),
        category: r.getString("category"),
        title: r.getString("title"),
        store: r.getString("shop"),
        listId: r.getString("list"),
        items: items ? items.split("\n").filter(Boolean) : [],
        paidBy: r.getString("paid_by"),
        note: r.getString("note"),
        createdBy: r.getString("created_by"),
        link: r.getString("reference"),
        fund: r.getString("fund"),
        split: cleanSplit(r.getString("split")),
        created: r.getString("created"),
    });
}

// All bookings of the funds of which the profile is a member
function listAll(user) {
    const familyId = user ? user.getString("family") : "";
    if (!familyId) return [];
    if (!findCol(EXPENSES)) ensureSchema();
    const acc = funds().access(user);
    if (!acc.ids.length) return [];
    const params = { f: familyId };
    const parts = acc.ids.map((id, i) => { params["k" + i] = id; return "fund = {:k" + i + "}"; });
    if (acc.household) parts.push("fund = ''");
    let recs = [];
    try { recs = $app.findRecordsByFilter(EXPENSES, "family = {:f} && (" + parts.join(" || ") + ")", "-date", 0, 0, params); } catch (e) { recs = []; }
    return recs.map(r => {
        const c = toClient(r);
        if (!c.fund) c.fund = acc.household;
        return c;
    });
}

// Creates an expense/income or changes it (the ID is assigned by the app).
// body: {id, amount (negative = income), date, category, title?, store?, listId?, items?, paidBy?, note?, link?, kasse?, split?}
// link and split are only changed if they are sent along (older app versions do not send them).
// kasse: fund to book into (must be an own one); if it is missing, the booking ends up in the
// household fund, otherwise in the own or first fund and, without a fund, in the family group.
function saveExpense(body, user) {
    // former (German) keys are accepted as well (add-ons not adapted to 2.0 call this directly)
    body = require(`${__hooks}/pinn-apikeys.js`).toNew(body || {});
    const familyId = user ? user.getString("family") : "";
    const actorUserId = user ? user.id : "";
    if (!familyId) throw new Error(srvMsg("srv.profileNoFamily"));
    const acc = funds().access(user);
    if (!acc.ids.length) throw new Error(srvMsg("srv.youNoFinance"));
    if (!findCol(EXPENSES)) ensureSchema();
    const id = String(body.id || "");
    if (!isRecordId(id)) throw new Error(srvMsg("srv.invalidId"));
    const amount = Math.round(Number(body.amount) * 100) / 100;
    // Negative amount = income (in the app: minus in front of the sum)
    if (!isFinite(amount) || amount === 0 || Math.abs(amount) > 1000000) throw new Error(srvMsg("srv.validAmount"));
    const date = String(body.date || "");
    if (!isIsoDate(date)) throw new Error(srvMsg("srv.enterDate"));
    const V = require(`${__hooks}/pinn-vocab.js`);
    // former category IDs (older app, add-on not adapted to 2.0) are stored English
    let category = V.value("finCategory", String(body.category || ""));
    if (!/^[a-z0-9_-]{1,60}$/.test(category)) category = "other";
    const items = Array.isArray(body.items) ? body.items.map(x => cleanText(x, 100)).filter(Boolean).slice(0, 200) : [];

    let rec = null;
    try { rec = $app.findRecordById(EXPENSES, id); } catch (e) { rec = null; }
    let fund = String(body.fund || "");
    if (fund && acc.ids.indexOf(fund) < 0) throw new Error(srvMsg("srv.fundNoPermission"));
    const isNew = !rec;
    if (rec) {
        if (rec.getString("family") !== familyId) throw new Error(srvMsg("srv.expenseNotFound"));
        if (acc.ids.indexOf(fundOf(rec, acc)) < 0) throw new Error(srvMsg("srv.expenseNotFound"));
        if (!fund) fund = fundOf(rec, acc);
    } else {
        rec = new Record($app.findCollectionByNameOrId(EXPENSES));
        rec.set("id", id);
        rec.set("family", familyId);
        rec.set("created_by", String(actorUserId || ""));
    }
    rec.set("amount", amount);
    rec.set("date", date);
    rec.set("category", category);
    rec.set("title", cleanText(body.title, 200));
    rec.set("shop", cleanText(body.store, 100));
    rec.set("list", cleanText(body.listId, 60));
    rec.set("item", items.join("\n").slice(0, 6000));
    rec.set("paid_by", cleanText(body.paidBy, 100));
    rec.set("note", String(body.note || "").trim().slice(0, 1000));
    if (body.link !== undefined && hasField(rec.collection(), "reference")) rec.set("reference", V.ref(cleanLink(body.link)));
    if (!fund) fund = funds().defaultFund ? funds().defaultFund(acc) : (acc.household || acc.private || acc.ids[0]);
    if (hasField(rec.collection(), "fund")) rec.set("fund", fund);
    if (body.split !== undefined && hasField(rec.collection(), "split")) rec.set("split", cleanSplit(body.split).join(","));
    $app.save(rec);
    if (isNew && category === "settlement") notifySettlement(user, rec);
    // The other members of the fund see the new booking under the 🔔 bell (pinn-notices.js)
    if (isNew) {
        try { require(`${__hooks}/pinn-notices.js`).expenseCreated(rec, user); }
        catch (e) { console.log("[Notices] Buchung: " + e.message); }
    }
    return toClient(rec);
}

// Amount in the format a profile has set in pinn. (Settings → Language & region: currency,
// symbol before/after, decimal and thousands separator - stored in the profile together with the personal design).
// Without a setting as before: 1.234,56 €
function formatAmount(amount, userId) {
    let w = {};
    try { w = require(`${__hooks}/pinn-design.js`).readDesign($app.findRecordById("profiles", userId)).values || {}; } catch (e) { w = {}; }
    const str = (v, fb) => (typeof v === "string" && v.length && v.length <= 8) ? v : fb;
    const sym = str(w.moneySymbol, "€"), dec = str(w.moneyDecimal, ","), tsd = typeof w.moneyGroup === "string" && w.moneyGroup.length <= 2 ? w.moneyGroup : ".";
    const nk = (typeof w.moneyDigits === "number" && w.moneyDigits >= 0 && w.moneyDigits <= 3) ? Math.round(w.moneyDigits) : 2;
    const front = w.moneyBefore === true;
    const neg = amount < 0;
    const fixed = Math.abs(amount).toFixed(nk).split(".");
    const whole = fixed[0].replace(/\B(?=(\d{3})+(?!\d))/g, tsd);
    const number = whole + (nk ? dec + fixed[1] : "");
    const single = sym.length > 1 && /[A-Za-z]$/.test(sym); // "CHF", "kr" → with a space
    const withSym = front ? sym + (single ? " " : "") + number : number + " " + sym;
    return (neg ? "-" : "") + withSym;
}

// Settlement in a shared fund: notify the person who gets the money by push
function notifySettlement(user, rec) {
    try {
        const toMember = cleanSplit(rec.getString("split"))[0];
        if (!toMember) return;
        const target = $app.findFirstRecordByFilter("profiles", "family = {:f} && member = {:m}", { f: rec.getString("family"), m: toMember });
        if (!target || target.id === user.id) return;
        const amount = Math.round(rec.getFloat("amount") * 100) / 100;
        const euro = formatAmount(amount, target.id);
        require(`${__hooks}/pinn-push.js`).notifyUser(target.id, {
            title: "💸 " + require(`${__hooks}/pinn-pushtext.js`).text("push.settle.title", { text: euro }),
            text: require(`${__hooks}/pinn-pushtext.js`).text("push.settle.recorded", { what: rec.getString("title") || require(`${__hooks}/pinn-pushtext.js`).text("push.word.aSettlement") }),
            url: "/?fund=" + encodeURIComponent(rec.getString("fund")) + "&expense=" + encodeURIComponent(rec.id),
            tag: "settlement-" + rec.id,
            urgency: "normal",
        });
    } catch (e) { /* push is just an extra */ }
}

// Deletes an expense from an own fund. If it is already gone, that counts as done.
function removeExpense(user, id) {
    const familyId = user ? user.getString("family") : "";
    if (!familyId) throw new Error(srvMsg("srv.profileNoFamily"));
    let rec = null;
    try { rec = $app.findRecordById(EXPENSES, String(id || "")); } catch (e) { return; }
    if (rec.getString("family") !== familyId) throw new Error(srvMsg("srv.expenseNotFound"));
    const acc = funds().access(user);
    if (acc.ids.indexOf(fundOf(rec, acc)) < 0) throw new Error(srvMsg("srv.expenseNotFound"));
    require(`${__hooks}/pinn-trash.js`).keepRecord(user, rec, { kind: "expense", title: rec.getString("title") || rec.getString("shop") });
    $app.delete(rec);
}

module.exports = { ensureSchema, listAll, saveExpense, removeExpense };
