// pb_hooks/pinn-sleep.js (core of the add-on "Baby")
// Not a *.pb.js file -> it is NOT loaded automatically as a hook, only pulled in via require().
//
// Add-on "Baby": a baby and toddler sleep log with predicted nap windows (the model runs in the app, js/sleep.js).
//  - Collection "sleep_children": one record per child (name, birthday, optional due date for babies born early,
//    colour, optional targets for the morning wake-up and the bedtime) plus the reminder data:
//      notify     [{ u: profile id, l: language code, lead: minutes before the window }]  (written by the app)
//      next_at    start of the next sleep window (ISO, UTC) - written by the app after every change, '' while asleep
//      next_label the window as the app shows it ("13:35-13:55"), next_kind "nap" | "bed"
//      next_sent  { profile id: next_at } - which window each person already got a push for (written by the server)
//  - Collection "sleep_logs": one record per sleep (child, start, end - empty while the child sleeps -, kind "nap" | "night", note).
//  - Collection "baby_entries": everything besides sleep - feed, pump, diaper, growth, tummy, temp, note (field "type",
//    details in the JSON field "data", note photos as a small JPEG data URL). Running timers have an empty "end".
//  - Feeding reminder: feed_next_at / feed_next_label / feed_sent work like next_at for sleep; notify entries carry
//    { sleep: bool, feed: bool } (an entry with neither means sleep only).
//  - "Wakes up soon": wake_at / wake_label / wake_sent, written by the app while the child sleeps (expected wake-up);
//    sent only while that sleep still runs, to people whose notify entry has { wake: true }.
//  - Areas: field "modules" of the child = { off: [area or kind of feeding] }, written by the app (tab "Settings");
//    empty = everything on.
//  Everything is scoped to the own family. Guest accounts of the family may log too (a babysitter), unless the admin hides
//  the menu for guests. The app talks to the collections directly through the PocketBase API (rules below).
//  Installed through the add-on interface of pinn. (2.0.3 or newer, pb_hooks/pinn-addons.js); the reminders only run
//  while the add-on is switched on (addonOn). The field "family" (relation to "families") was called "familie" until 2.0.0.

const KIDS = "sleep_children";
const LOGS = "sleep_logs";
const ENTRIES = "baby_entries";
const ADDON_ID = "baby";
const ADDON_VERSION = "2.0.0";

// ---------------------------------------------------------------------------------------------
// Rules: own family only
// ---------------------------------------------------------------------------------------------
// (until 2.0.0 the field of the own collections was called "familie" and the profiles "benutzer" – pinn. 2.0.3 renames it when the add-on
// is updated, see "former" in addon.json; ensureSchema() asks for it once more at every start)
const BASE = "@request.auth.id != '' && @request.auth.family != ''";
const READ = BASE + " && family = @request.auth.family";
const CREATE = BASE + " && @request.body.family = @request.auth.family";
const UPDATE = READ + " && (@request.body.family:isset = false || @request.body.family = @request.auth.family)";
const RULES = { listRule: READ, viewRule: READ, createRule: CREATE, updateRule: UPDATE, deleteRule: READ };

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
function stamps() {
    return [
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ];
}
// Switched on in pinn. (Settings → Add-ons)? Without the add-on interface of pinn. it counts as on.
function addonOn() {
    try { return require(`${__hooks}/pinn-addons.js`).isOn(ADDON_ID); } catch (e) { return true; }
}

// Create a collection if it is missing, otherwise add missing fields and keep the rules up to date
function ensureCollection(def, fieldDefs, rules) {
    let col = findCol(def.name);
    if (!col) {
        $app.save(new Collection(Object.assign({ type: "base", fields: fieldDefs.concat(stamps()) }, def, rules)));
        console.log("[Sleep] Collection \"" + def.name + "\" created.");
        return;
    }
    fieldDefs.forEach(fd => {
        if (hasField(col, fd.name)) return;
        try {
            col = findCol(def.name);
            col.fields.add(makeField(fd));
            $app.save(col);
            console.log("[Sleep] Field \"" + fd.name + "\" added to \"" + def.name + "\".");
        } catch (err) { console.log("[Sleep] Could not add field \"" + fd.name + "\": " + err.message); }
    });
    col = findCol(def.name);
    let changed = false;
    Object.keys(rules).forEach(k => { if (String(col[k]) !== String(rules[k])) { col[k] = rules[k]; changed = true; } });
    if (changed) { $app.save(col); console.log("[Sleep] Rules of \"" + def.name + "\" updated."); }
}

function ensureSchema() {
    if ($app.store().get("sleepSchema")) return;
    // the field "familie" of an installation from before 2.0.0 gets its English name first (pinn-addons.js, manifest "former")
    try { require(`${__hooks}/pinn-addons.js`).adoptFormerData(ADDON_ID); } catch (err) { console.log("[Sleep] Renaming the former fields failed: " + err.message); }
    // never a second field next to the former one (the data would be split): wait until it is renamed
    const stale = [KIDS, LOGS, ENTRIES].filter(n => { const c = findCol(n); return c && hasField(c, "familie") && !hasField(c, "family"); });
    if (stale.length) { console.log("[Sleep] \"" + stale.join("\", \"") + "\" still use the former field \"familie\" - set up again after the next update of the add-on."); return; }
    const fam = findCol("families");
    if (!fam) { console.log("[Sleep] Collection \"families\" is missing yet - the sleep add-on is set up on the next start."); return; }
    const family = { name: "family", type: "relation", collectionId: fam.id, cascadeDelete: true, maxSelect: 1, minSelect: 0, required: false };
    ensureCollection({ name: KIDS }, [
        family,
        { name: "name", type: "text", max: 80 },
        { name: "birth", type: "text", max: 10 },        // "YYYY-MM-DD"
        { name: "due", type: "text", max: 10 },          // due date ("YYYY-MM-DD"), only for babies born early: corrected age
        { name: "color", type: "text", max: 7 },
        { name: "wake_target", type: "text", max: 5 },   // "HH:MM" or empty
        { name: "bed_target", type: "text", max: 5 },    // "HH:MM" or empty
        { name: "notify", type: "json", maxSize: 20000 },
        { name: "next_at", type: "text", max: 30 },
        { name: "next_label", type: "text", max: 40 },
        { name: "next_kind", type: "text", max: 10 },
        { name: "next_sent", type: "json", maxSize: 20000 },
        { name: "sex", type: "text", max: 1 },           // "f" | "m" | "" (for the WHO growth curves)
        { name: "feed_next_at", type: "text", max: 30 },
        { name: "feed_next_label", type: "text", max: 40 },
        { name: "feed_sent", type: "json", maxSize: 20000 },
        { name: "member", type: "text", max: 30 },       // id of the linked family member of pinn. (name and birthday come from there)
        { name: "modules", type: "json", maxSize: 2000 }, // 1.0.0: { off: [...] } areas and kinds of feeding switched off for this child; 1.2.0: warn: { feed, diaper } hours
        { name: "wake_at", type: "text", max: 30 },        // 1.0.0: expected wake-up of the running sleep (ISO, UTC), '' while awake
        { name: "wake_label", type: "text", max: 40 },
        { name: "wake_sent", type: "json", maxSize: 20000 },
        { name: "warn_sent", type: "json", maxSize: 2000 },   // 1.2.0: { feed: start of the entry warned about, diaper: ... } (pinn-sleepmsg.js)
    ], RULES);
    ensureCollection({ name: LOGS, indexes: [
        "CREATE INDEX `idx_sleep_logs_child` ON `" + LOGS + "` (`child`, `start`)",
        "CREATE INDEX `idx_sleep_logs_family` ON `" + LOGS + "` (`family`, `start`)",
    ] }, [
        family,
        { name: "child", type: "text", max: 30 },
        { name: "start", type: "text", max: 30 },        // ISO time (UTC)
        { name: "end", type: "text", max: 30 },          // ISO time (UTC), empty while the child sleeps
        { name: "kind", type: "text", max: 10 },         // "nap" | "night"
        { name: "note", type: "text", max: 500 },
        { name: "by", type: "text", max: 30 },           // profile id of the person who logged it
    ], RULES);
    ensureCollection({ name: ENTRIES, indexes: [
        "CREATE INDEX `idx_baby_entries_child` ON `" + ENTRIES + "` (`child`, `type`, `start`)",
        "CREATE INDEX `idx_baby_entries_family` ON `" + ENTRIES + "` (`family`, `start`)",
    ] }, [
        family,
        { name: "child", type: "text", max: 30 },
        { name: "type", type: "text", max: 10 },
        { name: "start", type: "text", max: 30 },
        { name: "end", type: "text", max: 30 },
        { name: "data", type: "json", maxSize: 20000 },
        { name: "note", type: "text", max: 2000 },
        { name: "photo", type: "text", max: 400000 },
        { name: "by", type: "text", max: 30 },
    ], RULES);
    $app.store().set("sleepSchema", true);
}

// A child was deleted: its sleep log and all other entries go too
function cleanupChild(childId) {
    if (!childId) return 0;
    let n = 0;
    [LOGS, ENTRIES].forEach(col => {
        if (!findCol(col)) return;
        $app.findRecordsByFilter(col, "child = {:c}", "", 0, 0, { c: childId }).forEach(rec => {
            try { $app.delete(rec); n++; } catch (err) { console.log("[Sleep] Clean-up failed: " + err.message); }
        });
    });
    return n;
}

// ---------------------------------------------------------------------------------------------
// Reminders: a push shortly before the next sleep window opens. The app works the window out and stores it in
// next_at; this runs every few minutes and only compares times, so it costs almost nothing.
// ---------------------------------------------------------------------------------------------
// Push texts in the 20 languages of pinn. (the language of the person who switched the reminder on)
const TEXTS = {
    de: { napT: "😴 {name}: Schlaffenster", napX: "Das nächste Nickerchen passt gegen {label}.", bedT: "🌙 {name}: bald Schlafenszeit", bedX: "Schlafenszeit gegen {label}.",
        feedT: "🍼 {name}: bald Hunger", feedX: "Die nächste Mahlzeit ist etwa {label} dran.", wakeT: "☀️ {name} wacht bald auf", wakeX: "Voraussichtlich gegen {label}." },
    en: { napT: "😴 {name}: sleep window", napX: "The next nap fits around {label}.", bedT: "🌙 {name}: bedtime soon", bedX: "Bedtime around {label}.",
        feedT: "🍼 {name}: hungry soon", feedX: "The next feed is due about {label}.", wakeT: "☀️ {name} will wake up soon", wakeX: "Probably around {label}." },
    fr: { napT: "😴 {name} : fenêtre de sieste", napX: "La prochaine sieste convient vers {label}.", bedT: "🌙 {name} : bientôt l’heure du coucher", bedX: "Coucher vers {label}.",
        feedT: "🍼 {name} : bientôt faim", feedX: "Le prochain repas est prévu vers {label}.", wakeT: "☀️ {name} va bientôt se réveiller", wakeX: "Probablement vers {label}." },
    es: { napT: "😴 {name}: ventana de siesta", napX: "La próxima siesta encaja hacia las {label}.", bedT: "🌙 {name}: pronto a dormir", bedX: "Hora de dormir hacia las {label}.",
        feedT: "🍼 {name}: pronto tendrá hambre", feedX: "La próxima toma toca hacia las {label}.", wakeT: "☀️ {name} se despertará pronto", wakeX: "Probablemente hacia las {label}." },
    it: { napT: "😴 {name}: finestra del pisolino", napX: "Il prossimo pisolino va bene verso le {label}.", bedT: "🌙 {name}: presto a nanna", bedX: "A letto verso le {label}.",
        feedT: "🍼 {name}: presto fame", feedX: "La prossima poppata è prevista verso le {label}.", wakeT: "☀️ {name} si sveglia presto", wakeX: "Probabilmente verso le {label}." },
    pt: { napT: "😴 {name}: janela de soneca", napX: "A próxima soneca cabe por volta das {label}.", bedT: "🌙 {name}: hora de dormir em breve", bedX: "Hora de dormir por volta das {label}.",
        feedT: "🍼 {name}: fome em breve", feedX: "A próxima mamada é por volta das {label}.", wakeT: "☀️ {name} vai acordar em breve", wakeX: "Provavelmente por volta das {label}." },
    zh: { napT: "😴 {name}：小睡时间", napX: "下一次小睡大约在 {label}。", bedT: "🌙 {name}：快到睡觉时间了", bedX: "大约 {label} 睡觉。",
        feedT: "🍼 {name}：快饿了", feedX: "下一次喂奶大约在 {label}。", wakeT: "☀️ {name} 快醒了", wakeX: "预计在 {label} 左右。" },
    ja: { napT: "😴 {name}：お昼寝の時間", napX: "次のお昼寝は {label} ごろがちょうどいいです。", bedT: "🌙 {name}：もうすぐ寝る時間", bedX: "寝る時間は {label} ごろです。",
        feedT: "🍼 {name}：もうすぐおなかがすく頃", feedX: "次の授乳・食事は {label} ごろです。", wakeT: "☀️ {name} がもうすぐ起きます", wakeX: "{label} ごろの見込みです。" },
    ko: { napT: "😴 {name}: 낮잠 시간", napX: "다음 낮잠은 {label}쯤이 좋아요.", bedT: "🌙 {name}: 곧 잘 시간", bedX: "{label}쯤 잘 시간이에요.",
        feedT: "🍼 {name}: 곧 배고플 시간", feedX: "다음 수유는 {label}쯤이에요.", wakeT: "☀️ {name}이(가) 곧 깨요", wakeX: "{label}쯤 깰 것 같아요." },
    ru: { napT: "😴 {name}: окно для сна", napX: "Следующий дневной сон — около {label}.", bedT: "🌙 {name}: скоро спать", bedX: "Отбой около {label}.",
        feedT: "🍼 {name}: скоро проголодается", feedX: "Следующее кормление — около {label}.", wakeT: "☀️ {name} скоро проснётся", wakeX: "Примерно в {label}." },
    nl: { napT: "😴 {name}: slaapvenster", napX: "Het volgende dutje past rond {label}.", bedT: "🌙 {name}: bijna bedtijd", bedX: "Bedtijd rond {label}.",
        feedT: "🍼 {name}: bijna honger", feedX: "De volgende voeding is rond {label}.", wakeT: "☀️ {name} wordt zo wakker", wakeX: "Waarschijnlijk rond {label}." },
    tr: { napT: "😴 {name}: uyku penceresi", napX: "Bir sonraki şekerleme yaklaşık {label} için uygun.", bedT: "🌙 {name}: yakında uyku vakti", bedX: "Uyku vakti yaklaşık {label}.",
        feedT: "🍼 {name}: yakında acıkacak", feedX: "Bir sonraki beslenme yaklaşık {label}.", wakeT: "☀️ {name} yakında uyanacak", wakeX: "Muhtemelen {label} civarında." },
    pl: { napT: "😴 {name}: okno drzemki", napX: "Następna drzemka pasuje około {label}.", bedT: "🌙 {name}: wkrótce pora spania", bedX: "Pora spania około {label}.",
        feedT: "🍼 {name}: wkrótce głodne", feedX: "Następne karmienie około {label}.", wakeT: "☀️ {name} wkrótce się obudzi", wakeX: "Prawdopodobnie około {label}." },
    uk: { napT: "😴 {name}: вікно для сну", napX: "Наступний денний сон — близько {label}.", bedT: "🌙 {name}: скоро спати", bedX: "Час спати близько {label}.",
        feedT: "🍼 {name}: скоро зголодніє", feedX: "Наступне годування — близько {label}.", wakeT: "☀️ {name} скоро прокинеться", wakeX: "Імовірно, близько {label}." },
    cs: { napT: "😴 {name}: okno na zdřímnutí", napX: "Další zdřímnutí se hodí kolem {label}.", bedT: "🌙 {name}: brzy spát", bedX: "Do postele kolem {label}.",
        feedT: "🍼 {name}: brzy hlad", feedX: "Další krmení přijde na řadu kolem {label}.", wakeT: "☀️ {name} se brzy probudí", wakeX: "Nejspíš kolem {label}." },
    sv: { napT: "😴 {name}: sovfönster", napX: "Nästa tupplur passar runt {label}.", bedT: "🌙 {name}: snart läggdags", bedX: "Läggdags runt {label}.",
        feedT: "🍼 {name}: snart hungrig", feedX: "Nästa mål är runt {label}.", wakeT: "☀️ {name} vaknar snart", wakeX: "Troligen runt {label}." },
    da: { napT: "😴 {name}: søvnvindue", napX: "Næste lur passer omkring {label}.", bedT: "🌙 {name}: snart sengetid", bedX: "Sengetid omkring {label}.",
        feedT: "🍼 {name}: snart sulten", feedX: "Næste måltid er omkring {label}.", wakeT: "☀️ {name} vågner snart", wakeX: "Sandsynligvis omkring {label}." },
    nb: { napT: "😴 {name}: sovevindu", napX: "Neste lur passer rundt {label}.", bedT: "🌙 {name}: snart leggetid", bedX: "Leggetid rundt {label}.",
        feedT: "🍼 {name}: snart sulten", feedX: "Neste måltid er rundt {label}.", wakeT: "☀️ {name} våkner snart", wakeX: "Trolig rundt {label}." },
    fi: { napT: "😴 {name}: uni-ikkuna", napX: "Seuraavat päiväunet sopivat noin klo {label}.", bedT: "🌙 {name}: pian nukkumaan", bedX: "Nukkumaanmeno noin klo {label}.",
        feedT: "🍼 {name}: pian nälkä", feedX: "Seuraava syöttö on noin klo {label}.", wakeT: "☀️ {name} herää pian", wakeX: "Todennäköisesti noin klo {label}." },
    hu: { napT: "😴 {name}: alvásablak", napX: "A következő szundi {label} körül esedékes.", bedT: "🌙 {name}: hamarosan lefekvés", bedX: "Lefekvés {label} körül.",
        feedT: "🍼 {name}: hamarosan éhes lesz", feedX: "A következő etetés {label} körül esedékes.", wakeT: "☀️ {name} hamarosan felébred", wakeX: "Valószínűleg {label} körül." },
};
function fill(s, vars) { Object.keys(vars).forEach(k => { s = s.split("{" + k + "}").join(vars[k]); }); return s; }
function jsonOf(raw, empty) { try { const v = JSON.parse(raw || ""); return v && typeof v === "object" ? v : empty; } catch (e) { return empty; } }

function message(kid, lang, what) {
    const t = TEXTS[lang] || TEXTS.en;
    if (what === "wake") {
        const v = { name: kid.getString("name") || "?", label: kid.getString("wake_label") || "" };
        return { title: fill(t.wakeT, v), text: fill(t.wakeX, v), url: "/?pinnsleep=" + kid.id + "&pinntab=sleep", tag: "sleep-wake-" + kid.id };
    }
    if (what === "feed") {
        const v = { name: kid.getString("name") || "?", label: kid.getString("feed_next_label") || "" };
        return { title: fill(t.feedT, v), text: fill(t.feedX, v), url: "/?pinnsleep=" + kid.id + "&pinntab=feed", tag: "sleep-feed-" + kid.id };
    }
    const bed = kid.getString("next_kind") === "bed";
    const vars = { name: kid.getString("name") || "?", label: kid.getString("next_label") || "" };
    return { title: fill(bed ? t.bedT : t.napT, vars), text: fill(bed ? t.bedX : t.napX, vars), url: "/?pinnsleep=" + kid.id, tag: "sleep-" + kid.id };
}

function running(col, kidId, extra) {
    if (!findCol(col)) return false;
    try { $app.findFirstRecordByFilter(col, "child = {:c} && end = ''" + (extra || ""), { c: kidId }); return true; } catch (e) { return false; }
}

// One reminder kind for one child: "sleep" (fields next_at, next_sent), "feed" (feed_next_at, feed_sent) or "wake" (wake_at, wake_sent)
const FIELDS = { sleep: ["next_at", "next_sent"], feed: ["feed_next_at", "feed_sent"], wake: ["wake_at", "wake_sent"] };
function notifyKind(kid, list, now, what) {
    const atField = FIELDS[what][0], sentField = FIELDS[what][1];
    const nextAt = kid.getString(atField);
    if (!nextAt) return 0;
    const people = list.filter(s => s && s.u && (what === "sleep" ? s.sleep !== false : !!s[what]));
    if (!people.length) return 0;
    const at = Date.parse(nextAt);
    if (isNaN(at) || now > at + 20 * 60000) return 0;   // old window: nobody logged since, stay quiet
    // checked right before sending: the sleep window / bedtime and the feed only while the child is awake (a child that already
    // sleeps needs no "bedtime" push), "wakes up soon" only while it still sleeps; no feeding push while a feed runs
    const asleep = running(LOGS, kid.id);
    if (what === "wake" ? !asleep : asleep) return 0;
    if (what === "feed" && running(ENTRIES, kid.id, " && type = 'feed'")) return 0;
    const done = jsonOf(kid.getString(sentField), {});
    let sent = 0, changed = false;
    people.forEach(s => {
        if (done[s.u] === nextAt) return;
        const lead = Math.max(0, Math.min(60, Number(s.lead) || 0));
        if (now < at - lead * 60000) return;
        let user = null;
        try { user = $app.findRecordById("profiles", s.u); } catch (e) { user = null; }
        done[s.u] = nextAt; changed = true;
        if (!user || user.getString("family") !== kid.getString("family")) return;   // only people of the same family
        try { require(`${__hooks}/pinn-push.js`).notifyUser(s.u, message(kid, String(s.l || "en"), what)); sent++; } catch (e) { console.log("[Sleep] Push failed: " + e.message); }
    });
    if (changed) kid.set(sentField, done);
    return changed ? sent + 0.5 : 0;   // .5 marks "save the record"
}

function runNotices(nowMs) {
    if (!findCol(KIDS)) return 0;
    const now = nowMs || Date.now();
    let rows = [];
    try { rows = $app.findRecordsByFilter(KIDS, "next_at != '' || feed_next_at != '' || wake_at != ''", "", 0, 0); }
    catch (e) {   // a server that has not added the field wake_at yet (set up on the next start)
        try { rows = $app.findRecordsByFilter(KIDS, "next_at != '' || feed_next_at != ''", "", 0, 0); } catch (e2) { return 0; }
    }
    let sent = 0;
    rows.forEach(kid => {
        try {
            const list = jsonOf(kid.getString("notify"), []);
            if (!Array.isArray(list) || !list.length) return;
            const r = ["sleep", "feed", "wake"].map(w => { try { return notifyKind(kid, list, now, w); } catch (e) { return 0; } });
            sent += r.reduce((x, v) => x + Math.floor(v), 0);
            if (r.some(v => v % 1)) $app.save(kid);
        } catch (err) { console.log("[Sleep] Reminder check failed: " + err.message); }
    });
    return sent;
}

module.exports = { ensureSchema, cleanupChild, runNotices, message, addonOn, TEXTS, KIDS, LOGS, ENTRIES, ADDON_ID, ADDON_VERSION };
