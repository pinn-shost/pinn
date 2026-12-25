// pb_hooks/pinn-homeassistant-alerts.js
// Not a *.pb.js -> only included via require() (crons and the picture route in homeassistant.pb.js). Add-on "homeassistant", since 2.1.0.
//
// Alerts of the house as push + bell entry, each one switched on per family (settings.alerts):
//   danger   smoke, gas or water detector of a room reports an alarm            -> everybody, urgent
//   bell     somebody rings (with a picture of the door camera, Android shows it) -> everybody
//   heating  a window of a room is open for 10 minutes while its heating runs     -> adults
//   away     nobody is at home (zone.home of Home Assistant), but something is open or a light is on -> adults
//
// run()       every minute: asks Home Assistant for the few entities it needs with one small template request.
// ringWatch() every minute while "bell" is on: looks at the doorbell every 4 seconds (one tiny request each), so the message comes at once.
// What was reported already is kept in the field "memory" of the family's record; an alert comes again only after it was over.

const COL = "homeassistant";
const RING_KEY = "pinnHomeAssistantRing:";
const WATCH_KEY = "pinnHomeAssistantBell:";
const BUSY_KEY = "pinnHomeAssistantBellBusy";
const PICTURE_MS = 15 * 60000;
const HEATING_MIN = 10;
const AWAY_MIN = 2;

// Texts of the messages in the language of each profile: danger (title), heating (title, text), away (title, open, lights), bell (title, text)
const T = {
    de: ["Alarm: {name}", "Fenster offen, Heizung läuft", "{room}: {name}", "Niemand ist zu Hause", "Noch offen: {names}", "Noch an: {names}", "Es klingelt", "Jemand steht vor der Tür."],
    en: ["Alarm: {name}", "Window open while heating", "{room}: {name}", "Nobody is at home", "Still open: {names}", "Still on: {names}", "The doorbell is ringing", "Somebody is at the door."],
    fr: ["Alarme : {name}", "Fenêtre ouverte, chauffage en marche", "{room} : {name}", "Personne n’est à la maison", "Encore ouvert : {names}", "Encore allumé : {names}", "On sonne à la porte", "Quelqu’un est devant la porte."],
    es: ["Alarma: {name}", "Ventana abierta con la calefacción encendida", "{room}: {name}", "No hay nadie en casa", "Aún abierto: {names}", "Aún encendido: {names}", "Llaman al timbre", "Hay alguien en la puerta."],
    it: ["Allarme: {name}", "Finestra aperta con il riscaldamento acceso", "{room}: {name}", "Non c’è nessuno in casa", "Ancora aperto: {names}", "Ancora acceso: {names}", "Suonano alla porta", "C’è qualcuno alla porta."],
    pt: ["Alarme: {name}", "Janela aberta com o aquecimento ligado", "{room}: {name}", "Não há ninguém em casa", "Ainda aberto: {names}", "Ainda ligado: {names}", "Estão a tocar à campainha", "Está alguém à porta."],
    zh: ["警报：{name}", "窗户开着，暖气在运行", "{room}：{name}", "家里没有人", "仍然开着：{names}", "仍然亮着：{names}", "门铃响了", "有人在门口。"],
    ja: ["警報：{name}", "窓が開いたまま暖房が動いています", "{room}：{name}", "家に誰もいません", "開いたまま：{names}", "ついたまま：{names}", "チャイムが鳴っています", "玄関に誰か来ています。"],
    ko: ["경보: {name}", "창문이 열린 채 난방 중", "{room}: {name}", "집에 아무도 없어요", "아직 열려 있음: {names}", "아직 켜져 있음: {names}", "초인종이 울려요", "문 앞에 누가 있어요."],
    ru: ["Тревога: {name}", "Окно открыто, отопление работает", "{room}: {name}", "Дома никого нет", "Ещё открыто: {names}", "Ещё включено: {names}", "Звонят в дверь", "Кто-то стоит у двери."],
    nl: ["Alarm: {name}", "Raam open terwijl de verwarming aan staat", "{room}: {name}", "Er is niemand thuis", "Nog open: {names}", "Nog aan: {names}", "Er wordt aangebeld", "Er staat iemand voor de deur."],
    tr: ["Alarm: {name}", "Pencere açık, ısıtma çalışıyor", "{room}: {name}", "Evde kimse yok", "Hâlâ açık: {names}", "Hâlâ yanıyor: {names}", "Kapı çalıyor", "Kapıda biri var."],
    pl: ["Alarm: {name}", "Okno otwarte, ogrzewanie działa", "{room}: {name}", "Nikogo nie ma w domu", "Nadal otwarte: {names}", "Nadal włączone: {names}", "Dzwonek do drzwi", "Ktoś stoi przed drzwiami."],
    uk: ["Тривога: {name}", "Вікно відчинене, опалення працює", "{room}: {name}", "Удома нікого немає", "Ще відчинено: {names}", "Ще увімкнено: {names}", "Дзвонять у двері", "Хтось стоїть біля дверей."],
    cs: ["Poplach: {name}", "Okno je otevřené a topí se", "{room}: {name}", "Nikdo není doma", "Stále otevřené: {names}", "Stále zapnuté: {names}", "Někdo zvoní", "Někdo stojí u dveří."],
    sv: ["Larm: {name}", "Fönster öppet medan värmen är på", "{room}: {name}", "Ingen är hemma", "Fortfarande öppet: {names}", "Fortfarande tänt: {names}", "Det ringer på dörren", "Någon står vid dörren."],
    da: ["Alarm: {name}", "Vinduet er åbent, mens varmen er tændt", "{room}: {name}", "Ingen er hjemme", "Stadig åbent: {names}", "Stadig tændt: {names}", "Det ringer på døren", "Der står nogen ved døren."],
    nb: ["Alarm: {name}", "Vinduet er åpent mens varmen er på", "{room}: {name}", "Ingen er hjemme", "Fortsatt åpent: {names}", "Fortsatt på: {names}", "Det ringer på døren", "Noen står ved døren."],
    fi: ["Hälytys: {name}", "Ikkuna on auki lämmityksen ollessa päällä", "{room}: {name}", "Kukaan ei ole kotona", "Yhä auki: {names}", "Yhä päällä: {names}", "Ovikello soi", "Joku on ovella."],
    hu: ["Riasztás: {name}", "Nyitva az ablak, közben megy a fűtés", "{room}: {name}", "Senki sincs otthon", "Még nyitva: {names}", "Még ég: {names}", "Csengetnek", "Valaki áll az ajtónál."],
};
function text(lang, i, vars) {
    return (T[lang] || T.en)[i].replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? String(vars[k]) : m));
}

function lib() { return require(`${__hooks}/pinn-homeassistant.js`); }
function smart() { return require(`${__hooks}/pinn-smarthome.js`); }
function api() { return require(`${__hooks}/pinn-addonapi.js`).forAddon("homeassistant"); }
function families() {
    try { return $app.findRecordsByFilter(COL, "family != ''", "", 0, 0); } catch (e) { return []; }
}
function parse(s, or) { try { const o = JSON.parse(s || ""); return o && typeof o === "object" ? o : or; } catch (e) { return or; } }

// Push to the family: build(lang) -> { title, text }; adults = without children (guests and the main admin never)
function tell(familyId, adults, tag, url, urgent, build, image) {
    const A = api();
    const fam = A.family(familyId);
    const push = require(`${__hooks}/pinn-push.js`);
    fam.users.forEach(u => {
        if (u.guest || /^(main_admin|hauptadmin)$/.test(u.role)) return;
        const m = fam.members.find(x => x.id === u.memberId);
        if (adults && m && m.child) return;
        const msg = build(u.lang || "en");
        try {
            push.notifyUser(u.id, { title: msg.title, text: msg.text, url: url, tag: "homeassistant-" + tag, urgency: urgent ? "high" : "normal", raw: true, image: image || "" });
        } catch (e) { console.log("[HomeAssistant] Push failed: " + e.message); }
    });
}

// ---------------------------------------------------------------------------------------------
// Every minute
// ---------------------------------------------------------------------------------------------
// States of a few entities + how many persons there are + zone.home, in one request; without templates (rights) the whole list
function look(familyId, ha, ids) {
    const tpl = "{% set ns = namespace(o=[]) %}{% for i in " + JSON.stringify(ids) + " %}{% set s = states[i] %}{% if s %}"
        + "{% set ns.o = ns.o + [{'i': i, 's': s.state, 'n': s.name, 'h': s.attributes.get('hvac_action', ''), 't': as_timestamp(s.last_changed)}] %}"
        + "{% endif %}{% endfor %}{{ {'e': ns.o, 'p': states.person | list | count, 'z': states('zone.home'), 'zt': as_timestamp(states.zone.home.last_changed, 0)} | tojson }}";
    try {
        const r = smart().haRequest(ha, "POST", "/api/template", { template: tpl });
        if (r && Array.isArray(r.e)) return r;
    } catch (e) { /* the long way */ }
    const want = {};
    ids.forEach(i => { want[i] = true; });
    const out = { e: [], p: 0, z: "", zt: 0 };
    lib().allStates(familyId, true).forEach(s => {
        const id = String(s && s.entity_id || "");
        const at = Date.parse(String(s && s.last_changed || "")) / 1000 || 0;
        if (id.indexOf("person.") === 0) out.p++;
        if (id === "zone.home") { out.z = String(s.state); out.zt = at; }
        if (want[id]) out.e.push({ i: id, s: String(s.state), n: String((s.attributes || {}).friendly_name || id), h: String((s.attributes || {}).hvac_action || ""), t: at });
    });
    return out;
}

function checkFamily(rec) {
    const familyId = rec.getString("family");
    const S = lib().readSettings(rec);
    const al = S.alerts;
    if (!al.danger && !al.heating && !al.away) return;
    const ids = {};
    S.rooms.forEach(r => r.groups.forEach(g => {
        const use = (g.kind === "detector" && al.danger) || (g.kind === "opening" && (al.heating || al.away)) || (g.kind === "climate" && al.heating)
            || (al.away && /^(light|lock|garage)$/.test(g.kind));
        if (use) g.devices.forEach(x => { ids[x] = true; });
    }));
    const list = Object.keys(ids);
    if (!list.length) return;
    let ha;
    try { ha = smart().haOf(familyId); } catch (e) { return; }
    let got;
    try { got = look(familyId, ha, list); } catch (e) { return; }   // Home Assistant is just not there: try again in a minute
    const st = {};
    got.e.forEach(x => { st[x.i] = x; });
    const now = Date.now() / 1000;
    const before = parse(rec.getString("memory"), {});
    const sent = Object.assign({}, before.sent), next = {};
    const minutes = (x) => (now - Number(x.t || now)) / 60;
    // an alert that still lasts stays in the memory; an entity that is briefly unavailable does not count as "over"
    const keep = (key, active, unknown, send) => {
        if (active) { if (!sent[key]) send(); next[key] = sent[key] || Math.round(now); }
        else if (unknown && sent[key]) next[key] = sent[key];
    };
    const unknown = (x) => !x || /^(unavailable|unknown)$/.test(x.s);

    S.rooms.forEach(r => {
        const dev = (kind) => { const o = []; r.groups.forEach(g => { if (g.kind === kind) g.devices.forEach(x => { if (o.indexOf(x) < 0) o.push(x); }); }); return o; };
        if (al.danger) dev("detector").forEach(id => keep("d:" + id, !!st[id] && st[id].s === "on", unknown(st[id]), () => {
            tell(familyId, false, "danger-" + id, "/?homeassistant=" + r.id, true, (l) => ({ title: "🚨 " + text(l, 0, { name: st[id].n }), text: r.name }));
        }));
        if (al.heating) {
            const heats = dev("climate").some(id => st[id] && (st[id].h ? st[id].h === "heating" : st[id].s === "heat"));
            dev("opening").forEach(id => {
                const open = !!st[id] && st[id].s === "on";
                // reported once per opening: it is over when the window is closed, not when the heating pauses
                keep("h:" + id, open && (!!sent["h:" + id] || (heats && minutes(st[id]) >= HEATING_MIN)), unknown(st[id]), () => {
                    tell(familyId, true, "heating-" + id, "/?homeassistant=" + r.id, false, (l) => ({ title: "🪟 " + text(l, 1), text: text(l, 2, { room: r.name, name: st[id].n }) }));
                });
            });
        }
    });
    if (al.away && Number(got.p) > 0 && /^\d+$/.test(String(got.z))) {
        const empty = Number(got.z) === 0 && (now - Number(got.zt || now)) / 60 >= AWAY_MIN;
        if (Number(got.z) === 0 && !empty && sent.away) next.away = sent.away;
        keep("away", empty, false, () => {
            const open = [], on = [], seen = {};
            S.rooms.forEach(r => r.groups.forEach(g => g.devices.forEach(id => {
                const x = st[id];
                if (!x || seen[id]) return;
                seen[id] = true;
                if ((g.kind === "opening" && x.s === "on") || (g.kind === "garage" && /^(open|opening)$/.test(x.s)) || (g.kind === "lock" && /^(unlocked|open)$/.test(x.s))) open.push(x.n);
                if (g.kind === "light" && x.s === "on") on.push(x.n);
            })));
            if (!open.length && !on.length) return;
            const names = (a) => a.slice(0, 5).join(", ") + (a.length > 5 ? " +" + (a.length - 5) : "");
            tell(familyId, true, "away", "/?homeassistant=1", false, (l) => ({
                title: "🏠 " + text(l, 3),
                text: [open.length ? text(l, 4, { names: names(open) }) : "", on.length ? text(l, 5, { names: names(on) }) : ""].filter(Boolean).join("\n"),
            }));
        });
    }
    if (JSON.stringify(next) !== JSON.stringify(before.sent || {})) {
        const fresh = $app.findRecordById(COL, rec.id);   // somebody may have saved the settings meanwhile
        fresh.set("memory", JSON.stringify(Object.assign({}, before, { sent: next })));
        $app.save(fresh);
    }
}
function run() {
    families().forEach(rec => {
        try { checkFamily(rec); } catch (e) { console.log("[HomeAssistant] Alerts failed: " + e.message); }
    });
}

// ---------------------------------------------------------------------------------------------
// Doorbell
// ---------------------------------------------------------------------------------------------
function pictureFile(familyId) { return $app.dataDir() + "/pinn_homeassistant/door_" + String(familyId).replace(/[^A-Za-z0-9]/g, "") + ".jpg"; }
function ring(familyId, cam) {
    let key = "";
    if (cam) {
        try {
            const pic = lib().cameraPicture(familyId, cam);
            try { $os.mkdirAll($app.dataDir() + "/pinn_homeassistant", 0o700); } catch (e) { /* is there */ }
            $os.writeFile(pictureFile(familyId), pic.bytes, 0o600);
            key = $security.randomString(32);
        } catch (e) { key = ""; }
    }
    $app.store().set(RING_KEY + familyId, JSON.stringify({ at: Date.now(), key: key }));
    tell(familyId, false, "bell", "/?homeassistant=bell", true, (l) => ({ title: "🔔 " + text(l, 6), text: text(l, 7) }), key ? "/api/pinn/homeassistant/picture?key=" + key + "&f=" + familyId : "");
}
// Did it ring since the last look? An event entity carries the time as its state; a binary sensor may be back to "off" already.
function ringed(entity, old, s) {
    if (!old || /^(unavailable|unknown|)$/.test(s.s) || /^(unavailable|unknown|)$/.test(old.s)) return false;
    if (/^(event|input_button)\./.test(entity)) return s.s !== old.s;
    if (s.s === "on") return old.s !== "on" || s.c !== old.c;
    return old.s === "off" && s.c !== old.c;
}
function ringWatch() {
    const now = Date.now();
    try { if (Number($app.store().get(BUSY_KEY) || 0) > now) return; } catch (e) { /* free */ }
    const watch = [];
    families().forEach(rec => {
        const familyId = rec.getString("family");
        try {
            const S = lib().readSettings(rec);
            if (!S.alerts.bell) return;
            const roles = require(`${__hooks}/pinn-homeassistant-house.js`).rolesOf(familyId, S, () => lib().allStates(familyId, false)).roles;
            if (roles.bell) watch.push({ f: familyId, e: roles.bell, cam: roles.bellCam || "", ha: smart().haOf(familyId) });
        } catch (e) { /* not connected or not reachable */ }
    });
    if (!watch.length) return;
    $app.store().set(BUSY_KEY, now + 75000);
    try {
        while (Date.now() - now < 54000 && watch.some(w => !w.gone)) {
            watch.forEach(w => {
                if (w.gone) return;
                const key = WATCH_KEY + w.f + ":" + w.e;
                let s;
                try { const r = smart().haRequest(w.ha, "GET", "/api/states/" + w.e) || {}; s = { s: String(r.state || ""), c: String(r.last_changed || "") }; }
                catch (e) { w.gone = true; $app.store().remove(key); return; }   // again in the next minute, with a fresh start (a restart of Home Assistant is no ring)
                let old = null;
                try { old = JSON.parse(String($app.store().get(key) || "null")); } catch (e) { old = null; }
                $app.store().set(key, JSON.stringify(s));
                if (ringed(w.e, old, s)) { try { ring(w.f, w.cam); } catch (e) { console.log("[HomeAssistant] Doorbell failed: " + e.message); } }
            });
            sleep(4000);
        }
    } finally { $app.store().set(BUSY_KEY, 0); }
}
// GET picture?key=…&f=… (without sign-in: the notification itself loads it; the random key is valid for 15 minutes)
function picture(familyId, key) {
    const r = parse(String($app.store().get(RING_KEY + String(familyId || "")) || ""), null);
    if (!r || !r.key || String(key || "") !== r.key || r.at < Date.now() - PICTURE_MS) return null;
    try { return $os.readFile(pictureFile(familyId)); } catch (e) { return null; }
}

module.exports = { run, ringWatch, ringed, picture, text, T };
