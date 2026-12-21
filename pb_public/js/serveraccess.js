/* pinn. – Server access with login (js/serveraccess.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: apiFetch, which calls the own server routes with the login token and handles an expired or remotely ended login (authExpiredHandled), and applySessionOnlyRule for "Angemeldet bleiben". Almost every part of the app uses apiFetch, but only at runtime.
   The messages of the server (fields error, hinweis, message, fehler of a JSON answer) are shown in the app language:
   since 2.0.0 the server writes them in English with msg('srv.<name>', …) (pb_hooks/pinn-messages.js), and
   PINN_SERVER_MESSAGES.match (js/servermessages.js, the same file) finds the key and the values again. The German texts of
   older servers and add-ons are still known through SERVER_MESSAGE_KEYS (since 1.119.1). Unknown texts stay as they are. */

// Call own server routes with the login. If the login has expired, go back to the
// login screen (pending changes stay saved locally and are sent afterwards).
let authExpiredHandled = false;
// German messages of add-ons and older servers -> text key (the core server writes English since 2.0.0, see above)
const SERVER_MESSAGE_KEYS = {
  "Unbekannte Person.": 'srv.unknownPerson',
  "Die Gesundheitsdaten sind zu groß.": 'srv.healthTooBig',
  "Die Sammlung für Gesundheit fehlt auf dem Server.": 'srv.healthMissing',
  "Diese Gesundheitsdaten darfst du nicht ändern.": 'srv.healthDenied',
  "Anmeldung fehlgeschlagen. Bitte Profil und Passwort prüfen.": 'srv.loginFailed',
  "Das neue Passwort muss mindestens 8 Zeichen lang sein.": 'srv.newPasswordShort',
  "Profil nicht gefunden.": 'srv.profileNotFound',
  "Das Start-Passwort muss mindestens 8 Zeichen lang sein.": 'srv.startPasswordShort',
  // German until 2.0.0 (stage E2b) – an older server
  "Falsche PIN.": 'srv.wrongPin',
  "Falsches Passwort.": 'srv.wrongPassword',
  "Das Passwort muss mindestens 8 Zeichen lang sein.": 'srv.passwordShort',
  "Das neue Passwort muss sich vom alten unterscheiden.": 'srv.newPasswordSame',
  "Nur im Heimnetz erreichbar.": 'srv.homeNetworkOnly',
  "Die Rezeptseite war leer.": 'srv.recipePageEmpty',
  "Die PIN muss aus 4 oder 6 Ziffern bestehen.": 'srv.pinFormat',
  "Keine Kalender gefunden.": 'srv.noCalendars',
  // own CalDAV server (pinn-caldav.js / pinn-calendar-accounts.js, since 1.182.0)
  "CalDAV ist auf diesem Server nicht freigeschaltet.": 'srv.caldavOff',
  "Diese Serveradresse steht nicht in der Liste der erlaubten CalDAV-Server.": 'srv.caldavNotAllowed',
  "Ohne HTTPS geht es nur für Heimnetz-Adressen, die mit http:// in der Liste der erlaubten CalDAV-Server stehen.": 'srv.caldavHttpHome',
  "Bitte eine gültige Serveradresse eingeben (z. B. https://dav.example.org/dav.php).": 'srv.caldavBadUrl',
  "Bitte Serveradresse, Benutzername und Passwort eingeben.": 'srv.caldavMissing',
  "Anmeldung beim CalDAV-Server fehlgeschlagen – Benutzername oder Passwort falsch.": 'srv.caldavAuth',
  "Unter dieser Adresse wurde kein CalDAV-Server gefunden. Bitte die vollständige Adresse angeben (z. B. https://dav.example.org/dav.php).": 'srv.caldavNotFound',
  "Der CalDAV-Server ist nicht erreichbar.": 'srv.caldavUnreachable',
  "Der CalDAV-Server hat mit einem Fehler geantwortet.": 'srv.caldavServer',
  "Der CalDAV-Server nennt eine Adresse, die nicht in der Liste der erlaubten Server steht.": 'srv.caldavBadAddress',
  "Für dein Profil ist noch kein CalDAV-Konto verbunden.": 'srv.caldavNoAccount',
  "Bitte zuerst dein CalDAV-Konto verbinden.": 'srv.caldavConnectFirst',
  "Keine Kalender ausgewählt.": 'srv.noCalendarsSelected',
  "Kalender wurde nicht gefunden.": 'srv.calNotFound', // sent by pinn-calendars.js until 2.0.2 (an answer of an older server)
  "Nicht verbunden": 'srv.notConnected',
  "Bitte ein Fälligkeitsdatum angeben.": 'srv.dueDateNeeded',
  "Bitte zuerst ein Bild auswählen.": 'srv.pickImageFirst',
  "Bitte einen gültigen Betrag eingeben.": 'srv.validAmount',
  "Gerät nicht gefunden.": 'srv.deviceNotFound',
  "Bitte einen Namen eingeben.": 'srv.enterName',
  "Das Fehlerprotokoll sehen nur Admins.": 'srv.logAdminsOnly',
  "Die Geräte dieses Profils kannst du nicht verwalten.": 'srv.cantManageDevices',
  "Sperren heben nur Admins auf.": 'srv.unlockAdminsOnly',
  "Nur für Admins.": 'srv.adminsOnly',
  "Die Zusatzdaten sind kein gültiges JSON.": 'srv.badJson',
  "Für Gastkonten nicht verfügbar.": 'srv.notForGuests',
  "Der Ordner „wartung“ ist nicht eingebunden – bitte einmal sudo sh pinn-setup.sh ausführen.": 'srv.maintNotMounted',
  "Der Ordner „wartung“ ist schreibgeschützt.": 'srv.maintReadOnly',
  "Es läuft gerade schon eine Sicherung oder ein Update.": 'srv.maintBusy',
  "Der Container „wartung“ läuft nicht – bitte einmal sudo sh pinn-setup.sh ausführen.": 'srv.maintNotRunning',
  "pinn. läuft als fertiges Image – Updates bitte in Portainer.": 'srv.maintImage',
  "Der Container „wartung“ hat keinen Zugriff auf Docker.": 'srv.maintNoDocker',
  "Diese Sicherung gibt es nicht (mehr).": 'srv.backupGone',
  "GitHub ist gerade nicht erreichbar.": 'srv.githubDown',
  "Es gibt zurzeit keine Vorabversion.": 'srv.noBeta',
  "Diese Vorabversion ist schon als fertige Version erschienen – bitte das normale Update nutzen.": 'srv.betaReleased',
  "Die Vorabversion ist nicht neuer als die installierte Version.": 'srv.betaNotNewer',
  "Es gibt keine neuere Version.": 'srv.noNewerVersion',
  "Das geht nur bei Admins einer Familie.": 'srv.familyAdminsOnly',
  "Erfahrungswerte gerade nicht abrufbar.": 'srv.typicalUnavailable',
  "Vorhersage gerade nicht abrufbar.": 'srv.forecastUnavailable',
  "Dieses Gerät wurde in pinn. abgemeldet. Bitte melde dich erneut an.": 'srv.deviceSignedOut',
  "Nur Admins sehen Sicherungen und Updates.": 'srv.backupsAdminsOnly',
  "Nur Admins können Sicherungen anlegen.": 'srv.backupCreateAdminsOnly',
  "Wiederherstellen betrifft alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.": 'srv.restoreMainAdmin',
  "Updates betreffen alle Familien auf diesem Server – das kann nur der Hauptadmin oder ein von ihm berechtigter Admin.": 'srv.updateMainAdmin',
  "Nur der Hauptadmin kann dieses Recht vergeben.": 'srv.rightMainAdmin',
  // AI photo readers and recipe import (pb_hooks/pinn-ai.js, ai.pb.js – since 1.167.0)
  "Die KI ist auf dem Server nicht eingerichtet.": 'srv.aiNotSetUp',
  "Nur für Profile einer Familie.": 'srv.familyProfilesOnly',
  "Das Foto ist zu groß für die KI.": 'srv.aiPhotoTooBig',
  "Die Datei ist zu groß für die KI.": 'srv.aiFileTooBig',
  "Die Dateien sind zusammen zu groß für die KI (max. ca. 13 MB).": 'srv.aiFilesTooBig',
  "Kein Foto übergeben.": 'srv.aiNoPhoto',
  "Auf dem Foto war kein Zählerstand zu erkennen.": 'srv.aiNoMeter',
  "Auf dem Foto war keine Packung zu erkennen.": 'srv.aiNoPack',
  "Auf dem Foto war kein Stundenplan zu erkennen.": 'srv.aiNoTimetable',
  "Darin war kein Elternbrief zu erkennen.": 'srv.aiNoLetter',
  "Die KI hat darin kein Rezept erkannt.": 'srv.aiNoRecipe',
  "Auf der Seite war kein Rezept zu finden.": 'srv.aiNoRecipePage',
  "Die Antwort von Gemini war nicht lesbar.": 'srv.aiUnreadable',
  "Das kostenlose Gemini-Kontingent ist gerade aufgebraucht – bitte in einer Minute (oder morgen) noch einmal versuchen.": 'srv.aiQuota',
  "Google Gemini ist gerade überlastet – bitte gleich noch einmal versuchen.": 'srv.aiBusy',
  "Der Gemini-Schlüssel (PINN_GEMINI_KEY) ist ungültig.": 'srv.aiBadKey',
};
function serverMessageText(s, depth) {
  if (typeof s !== 'string' || !window.PINN_I18N) return s;
  const old = SERVER_MESSAGE_KEYS[s.trim()];
  if (old) return PINN_I18N.current !== 'de' && PINN_I18N.has(old) ? tk(old) : s;
  // several messages in one answer are separated by a line break – each one translated on its own
  if (s.indexOf('\n') !== -1) return s.split('\n').map(part => serverMessageText(part, depth)).join(' ');
  const m = window.PINN_SERVER_MESSAGES ? PINN_SERVER_MESSAGES.match(s) : null;
  if (!m || !PINN_I18N.has(m.key)) return s;
  // values may be messages themselves ("Could not save: {error}") – translated as well, two levels deep
  const vals = {};
  for (const k of Object.keys(m.vals)) vals[k] = (depth || 0) < 2 ? serverMessageText(m.vals[k], (depth || 0) + 1) : m.vals[k];
  return tk(m.key, vals);
}
// Translates the message fields of a JSON answer (the object itself is changed and returned)
function localizeServerAnswer(data) {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const f of ['error', 'hint', 'hinweis', 'message', 'fehler', 'roomsError', 'raeumeFehler', 'forecastError']) if (typeof data[f] === 'string') data[f] = serverMessageText(data[f]);
  }
  return data;
}
async function apiFetch(url, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  // Since 2.0.0 the server answers in English (area names, values, keys); without this header it answers like before
  // (app windows of older versions, pb_hooks/pinn-routes.js)
  headers['X-Pinn-Api'] = '2';
  const signedIn = !!pb.authStore.token;
  if (signedIn) headers['Authorization'] = pb.authStore.token;
  const res = await fetch(url, { ...opts, headers });
  try {
    const json = res.json.bind(res);
    // English keys since 2.0.0 (stage E2); the former keys (liste, fehler …) are added as hidden getters for add-ons
    // not adapted to 2.0 – the core reads the English ones (js/apikeys.js)
    res.json = async () => {
      const data = localizeServerAnswer(await json());
      try { if (window.PINN_API_KEYS) PINN_API_KEYS.formerGetters(data); } catch (e) { /* as it is */ }
      return data;
    };
  } catch (e) { /* read-only Response: messages stay German */ }
  // without a login there is no session that could have expired (sign-in screen, profile selection of the dashboard):
  // a 401 then is just the answer – reloading here made the family dashboard reload again and again (1.174.0)
  if (res.status === 401 && !signedIn) return res;
  if (res.status === 401 && pinnSignedOutHeader(res)) { handleRemoteLogout(); return res; }
  if (res.status === 401 && !authExpiredHandled) {
    authExpiredHandled = true;
    if (isDashboardDevice()) { returnToDashboard(); return res; } // dashboard: simply back to the profile selection
    pb.authStore.clear();
    alert(tk('app.sessionHasExpiredPlease'));
    location.reload();
  }
  return res;
}

// "Angemeldet bleiben" not set: the login only counts while the app is open.
function applySessionOnlyRule() {
  try {
    if (localStorage.getItem(LS_SESSION_ONLY) === '1' && !sessionStorage.getItem(SS_SESSION_ALIVE)) {
      pb.authStore.clear();
      localStorage.removeItem(LS_SESSION_ONLY);
    }
  } catch (e) { /* storage not available */ }
}

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('serveraccess');
