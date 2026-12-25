/* pinn. – Set-up wizard for the main admin (pb_public/setupwizard.js)
   ----------------------------------------------------------------------------
   Loaded by index.html only when needed (main admin → Set-up, or automatically after
   the first sign-in as main admin). Own texts in German, English, French, Spanish, Italian, Portuguese, Chinese, Japanese, Korean, Russian, Dutch, Turkish, Polish and Ukrainian –
   the app's translation layer does not interfere here (data-no-i18n / data-no-term).
   Server: pb_hooks/setupwizard.pb.js + pinn-setupwizard.js. Every step is saved when tapping
   "Weiter" (Next); at the end pinn. takes over everything with a short restart. */
(function () {
  'use strict';
  if (window.PinnSetup) return;

  // Russian (prepared since 1.120.0, enabled since 1.121.0); hidden languages are only selectable if the app offers them
  var LANGS = ['de', 'en', 'fr', 'es', 'it', 'pt', 'zh', 'ja', 'ko', 'ru', 'nl', 'tr', 'pl', 'uk', 'cs', 'sv', 'da', 'nb', 'fi'];
  var T = {};
  T.de = {
    title: "Einrichtung", loading: "Einrichtung wird geladen …",
    next: "Weiter", back: "Zurück", skip: "Überspringen", later: "Später", close: "Schließen",
    check: "Prüfen", checking: "Prüfe …", saving: "Speichere …", copy: "Kopieren", copied: "Kopiert ✓",
    guide: "Schritt-für-Schritt-Anleitung", optional: "optional", advanced: "Erweitert", show: "Anzeigen",
    savedSecret: "gespeichert: ••••{0}", leaveEmpty: "leer lassen = unverändert", fromEnv: "Wert aus der .env bzw. docker-compose.yaml",
    remove: "Entfernen", willBeRemoved: "wird beim Speichern entfernt", removeQuestion: "Diesen gespeicherten Wert entfernen?",
    step: "Schritt {0} von {1}", fieldError: "Bitte „{0}“ prüfen.", error: "Das hat nicht geklappt.", ok: "In Ordnung ✓",
    networkError: "Keine Verbindung zu pinn. – bitte prüfen, ob du im Heimnetz bist.",
    folderMissing: "Der Ordner „konfig“ fehlt auf dem NAS. Bitte die neue docker-compose.yaml verwenden und das Skript pinn-setup.sh starten (oder „docker compose up -d“). Ohne diesen Ordner kann die Einrichtung nichts speichern.",
    folderReadOnly: "Der Ordner „konfig“ ist schreibgeschützt – bitte pinn-setup.sh erneut starten.",
    serverMissing: "Auf dem Server fehlen noch setupwizard.pb.js und pinn-setupwizard.js (pb_hooks).",
    detected: "Erkannt aus der Adresszeile: {0}", yourAddress: "Deine pinn.-Adresse:", ph_sub: "z. B. familie-meier",
    L_PORT: "HTTPS-Port", h_port: "Nur ändern, wenn du den Port 8443 in der docker-compose.yaml geändert hast.",
    requiredInfo: "Pflicht sind nur die Schritte zu deiner Adresse. Alles andere kannst du überspringen und jederzeit nachholen: Hauptadmin → Einrichtung.",
    serverOk: "pinn. läuft und kann die Einstellungen speichern ✓",
    alreadyDone: "Die Einrichtung wurde schon abgeschlossen. Du kannst alles prüfen und ändern – am Ende mit „Speichern & starten“ übernehmen.",
    pleaseChoose: "Bitte eine Möglichkeit auswählen (oder „Überspringen“).",
    skipRequired: "Ohne diesen Schritt funktionieren HTTPS, Push-Nachrichten und die App auf dem Home-Bildschirm nicht. Trotzdem überspringen?",
    requiredMissing: "Bitte die Felder ausfüllen – oder „Überspringen“.",
    saveAndStart: "Speichern & starten", new: "neu", notSet: "nicht eingerichtet", doneShort: "erledigt", open: "offen",
    setUp: "eingerichtet", off: "aus",

    t_language: "Willkommen bei pinn. 👋",
    i_language: "Wähle die Sprache für die Einrichtung. Sie gilt danach auch für pinn. auf diesem Gerät – jedes Profil kann später seine eigene Sprache wählen.",

    t_start: "Das brauchst du",
    i_start: "In etwa 20–30 Minuten ist pinn. fertig eingerichtet. Jeder Schritt wird beim Tippen auf „Weiter“ gespeichert – du kannst also jederzeit unterbrechen und später an derselben Stelle weitermachen.",
    l_start: [
      "Zugang zu deinem Router (bei der FRITZ!Box: das Kennwort von der Unterseite der Box oder dein eigenes)",
      "dieses Gerät im Heimnetz (WLAN) – am einfachsten ein Computer, ein Handy geht aber auch",
      "ein Konto bei Google, GitHub oder Reddit für den kostenlosen Dienst DuckDNS",
      "optional: ein Google-Konto für Android-Kalender und die KI",
    ],

    t_address: "Wie willst du pinn. aufrufen?",
    i_address: "Für Push-Nachrichten, die App auf dem Home-Bildschirm und Google braucht pinn. eine Adresse mit https://.",
    c_dd: "Kostenlose Adresse über DuckDNS", c_dd_d: "Empfohlen, wenn du noch keine eigene Adresse hast. Die nächsten Schritte führen dich durch.",
    c_own: "Ich habe schon eine eigene Adresse", c_own_d: "Mit eigener Domain und HTTPS, zum Beispiel über Caddy, Nginx Proxy Manager, Traefik oder Cloudflare. DuckDNS brauchst du dann nicht.",
    h_own: "Genau so, wie du pinn. im Browser öffnest, mit https:// und Port, falls nötig.",
    ownError: "{0} antwortet auf diesem Gerät nicht. Prüfe, ob dein Proxy auf http://<NAS-IP>:8090 weiterleitet und das Zertifikat gültig ist.",
    c_own_remote: "Nicht nötig, meine Adresse funktioniert auch unterwegs",

    t_network: "Heimnetz: Adresse des NAS",
    i_network: "pinn. muss wissen, unter welcher Adresse dein NAS im Heimnetz zu finden ist. Damit sich diese Adresse nie ändert, merkt sich der Router sie fest.",
    L_NAS_IP: "IP-Adresse des NAS",
    g_network: [
      "Schau oben in die Adresszeile deines Browsers: Steht dort etwas wie `http://192.168.178.20:8090`, ist die Zahl vor dem Doppelpunkt schon die IP-Adresse des NAS.",
      "Sonst in der FRITZ!Box nachsehen: im Browser [fritz.box](http://fritz.box) öffnen und mit dem FRITZ!Box-Kennwort anmelden.",
      "Links „Heimnetz“ → „Netzwerk“ → Reiter „Netzwerkverbindungen“ öffnen.",
      "Dein NAS in der Liste suchen (meist „UGREEN…“ oder „DXP…“) und rechts auf den Stift (Bearbeiten) tippen.",
      "Die IPv4-Adresse notieren und den Haken „Diesem Netzwerkgerät immer die gleiche IPv4-Adresse zuweisen“ setzen → „Übernehmen“.",
      "Anderer Router: Menü „Heimnetz“, „LAN“ oder „DHCP“ – dort heißt es oft „Adresse reservieren“ oder „statische IP“. In der UGREEN-App steht die Adresse unter Systemsteuerung → Netzwerk.",
    ],

    t_duckdns: "Deine Adresse mit HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS ist ein kostenloser Dienst, der pinn. eine feste Adresse samt Sicherheitszertifikat gibt. Das braucht pinn. für Push-Nachrichten, die App auf dem Home-Bildschirm und die Google-Anmeldung. Eine Portfreigabe im Router ist dafür nicht nötig – pinn. bleibt von außen unsichtbar.",
    L_DUCKDNS_SUBDOMAIN: "Subdomain (frei wählbarer Name)", L_DUCKDNS_TOKEN: "DuckDNS-Token", L_PINN_ADRESSE: "Adresse von pinn.",
    g_duckdns: [
      "[duckdns.org](https://www.duckdns.org) öffnen.",
      "Oben rechts mit einem der angebotenen Konten anmelden (z. B. Google, GitHub oder Reddit) – ein eigenes Passwort gibt es bei DuckDNS nicht.",
      "Im Feld „sub domain“ einen Namen eintippen, z. B. `familie-meier` (nur Kleinbuchstaben, Ziffern und Bindestrich), und „add domain“ tippen. Ist der Name schon vergeben, einen anderen probieren.",
      "Oben auf der Seite steht dein „token“ – eine lange Zeichenkette mit Bindestrichen. Markieren und kopieren.",
      "Subdomain und Token hier einfügen und „Prüfen“ tippen. Die Adresse deines NAS trägt pinn. bei DuckDNS selbst ein – das Feld „current ip“ auf der Webseite musst du nicht ändern.",
      "Der Token ist wie ein Passwort – nicht weitergeben. Ist das doch passiert: auf duckdns.org „recreate token“ tippen und den neuen Token hier eintragen.",
    ],
    test_duckdns_ok: "DuckDNS hat die Adresse übernommen ✓ – {0} zeigt jetzt auf dein NAS ({1}).",
    test_duckdns_rejected: "DuckDNS lehnt ab. Bitte Subdomain und Token prüfen – die Subdomain muss in deinem DuckDNS-Konto angelegt sein.",
    test_duckdns_network: "duckdns.org ist vom NAS aus nicht erreichbar. Hat das NAS Internet?",
    test_duckdns_missing: "Bitte Subdomain und Token eintragen.",
    test_duckdns_invalid: "Subdomain oder Token sehen nicht richtig aus.",
    test_duckdns_ip_missing: "Bitte zuerst im Schritt „Heimnetz“ die IP-Adresse des NAS eintragen.",

    t_rebind: "Router: DNS-Rebind-Schutz",
    i_rebind: "Deine pinn.-Adresse zeigt auf ein Gerät in deinem Heimnetz. Viele Router – auch die FRITZ!Box – blockieren das zum Schutz. Dann öffnet sich pinn. über die Adresse nicht. Eine Ausnahme für genau diese Adresse löst das:",
    g_rebind: [
      "[fritz.box](http://fritz.box) öffnen und anmelden.",
      "„Heimnetz“ → „Netzwerk“ → Reiter „Netzwerkeinstellungen“.",
      "Ganz nach unten scrollen und „weitere Einstellungen“ aufklappen.",
      "Im Abschnitt „DNS-Rebind-Schutz“ bei „Hostnamen-Ausnahmen“ diese Zeile eintragen: `{SUB}.duckdns.org`",
      "„Übernehmen“ tippen und – falls die FRITZ!Box danach fragt – an der Box bestätigen.",
      "Anderer Router: in den Einstellungen nach „DNS Rebind“ oder „Rebind-Schutz“ suchen und dieselbe Adresse als Ausnahme eintragen. Gibt es so eine Einstellung nicht, ist meist nichts zu tun.",
    ],
    rebindDone: "Erledigt – die Ausnahme ist eingetragen",

    t_remote: "Unterwegs nutzen (VPN)",
    i_remote: "pinn. ist absichtlich nicht offen im Internet. Unterwegs verbindet sich das Handy per VPN sicher mit eurem Zuhause – so, als wärt ihr im WLAN. Wie möchtest du das machen?",
    c_wg: "FRITZ!Box mit WireGuard", c_wg_d: "Empfohlen, wenn du eine FRITZ!Box mit FRITZ!OS 7.50 oder neuer hast. Kostenlos, kein weiteres Konto nötig.",
    c_ts: "Tailscale", c_ts_d: "Für andere Router – oder wenn WireGuard nicht klappt (z. B. bei DS-Lite-Anschlüssen). Braucht ein kostenloses Konto bei tailscale.com.",
    c_none: "Nur zu Hause", c_none_d: "pinn. nur im eigenen WLAN nutzen. Lässt sich jederzeit nachholen.",
    L_TS_AUTHKEY: "Tailscale-Schlüssel (Auth key)",
    g_wireguard: [
      "[fritz.box](http://fritz.box) öffnen und anmelden. Unter „System“ → „Update“ muss FRITZ!OS 7.50 oder neuer stehen (sonst dort aktualisieren).",
      "„Internet“ → „Freigaben“ → Reiter „VPN (WireGuard)“ → „Verbindung hinzufügen“.",
      "„Vereinfachte Einrichtung (empfohlen)“ wählen → „Weiter“. Bei der Frage, ob ein einzelnes Gerät verbunden werden soll, „Ja“ wählen.",
      "Einen Namen für das Handy eingeben (z. B. `Handy Anna`) → „Fertigstellen“. Fragt die FRITZ!Box nach einer Bestätigung: eine Taste an der Box drücken bzw. am Telefon bestätigen.",
      "Fragt die FRITZ!Box nach einem MyFRITZ!-Konto: kostenlos einrichten – damit findet das Handy eure Box auch unterwegs.",
      "Es erscheint ein QR-Code. Auf dem Handy die App „WireGuard“ installieren: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "In der WireGuard-App auf „+“ tippen → „QR-Code scannen“ (iPhone: „Aus QR-Code erstellen“) → den Code auf dem Bildschirm scannen → Namen vergeben → das Hinzufügen der VPN-Konfiguration erlauben.",
      "Test: WLAN am Handy ausschalten, in WireGuard den Schalter einschalten und {ADDRESS} öffnen.",
      "Für jedes weitere Handy die Schritte ab „Verbindung hinzufügen“ wiederholen – jedes Gerät bekommt eine eigene Verbindung.",
    ],
    wgOnlyPinnTitle: "Nur pinn. freigeben (z. B. für Verwandte)",
    wgOnlyPinn: "Soll ein Gerät über das VPN nur pinn. erreichen und nicht euer ganzes Heimnetz: in der WireGuard-App die Verbindung antippen → „Bearbeiten“ → bei „Zulässige IPs“ alles ersetzen durch `{NAS_IP}/32, {ROUTER_IP}/32` → „Sichern“. Die zweite Adresse ist der Router (für die Namensauflösung). Hinweis: Die Einschränkung gilt auf diesem Gerät.",
    wgDsLite: "Klappt es unterwegs nicht? Manche Anschlüsse (DS-Lite, oft bei Kabel und Glasfaser) haben keine eigene IPv4-Adresse – dann funktioniert WireGuard nur, wenn das Handy unterwegs IPv6 hat. Nimm in diesem Fall Tailscale.",
    g_tailscale: [
      "[login.tailscale.com](https://login.tailscale.com/start) öffnen und ein kostenloses Konto anlegen (z. B. mit Google, Microsoft oder Apple anmelden).",
      "In der Verwaltung oben „Settings“ → links „Keys“ → „Generate auth key…“.",
      "Voreinstellungen lassen → „Generate key“ → den Schlüssel (beginnt mit `tskey-auth-`) kopieren und oben einfügen.",
      "„Weiter“ tippen. Der Container „tailscale“ auf dem NAS meldet sich damit innerhalb einer Minute an.",
      "Zurück in der Tailscale-Verwaltung: Reiter „Machines“ → beim Gerät „pinn“ auf „…“ → „Edit route settings…“ → Haken bei `{NAS_IP}/32` setzen → „Save“.",
      "Ebenfalls bei „pinn“ unter „…“ → „Disable key expiry“ wählen – sonst muss sich das NAS alle 180 Tage neu anmelden.",
      "Auf jedem Handy die App „Tailscale“ installieren ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) und mit demselben Konto anmelden. Verwandte lädst du in der Verwaltung unter „Users“ ein.",
      "Test: WLAN am Handy ausschalten, Tailscale verbinden und {ADDRESS} öffnen.",
    ],
    noRemote: "Kein Problem – pinn. funktioniert dann im WLAN zu Hause. Den Fernzugriff kannst du jederzeit unter Hauptadmin → Einrichtung nachholen.",

    t_google: "Google: Android-Kalender & Kontakte",
    i_google: "Optional. Nötig, wenn ihr Google-Kalender (Android) oder Geburtstage aus Google-Kontakten in pinn. sehen wollt. Wird einmal für den ganzen Server eingerichtet – danach meldet sich jede Person in pinn. mit ihrem eigenen Google-Konto an. Für iPhone/iCloud ist hier nichts zu tun.",
    googleNeedsHttps: "Für Google wird die HTTPS-Adresse aus dem Schritt „DuckDNS“ gebraucht.",
    L_REDIRECT: "Weiterleitungs-URI (für die Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Client-ID", L_PINN_GOOGLE_CLIENT_SECRET: "Clientschlüssel (Client Secret)",
    g_google: [
      "[console.cloud.google.com](https://console.cloud.google.com) öffnen und mit einem Google-Konto anmelden (beim ersten Mal die Nutzungsbedingungen bestätigen).",
      "Oben auf die Projektauswahl tippen → „Neues Projekt“ → Name `pinn` → „Erstellen“. Danach oben das Projekt „pinn“ auswählen.",
      "Drei Schnittstellen einschalten – jeweils öffnen und „Aktivieren“ tippen: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "[Google Auth Platform](https://console.cloud.google.com/auth/overview) öffnen → „Jetzt starten“: App-Name `pinn.`, Support-E-Mail = deine Adresse → Zielgruppe „Extern“ → Kontakt-E-Mail → zustimmen → „Erstellen“.",
      "Links „Zielgruppe“ → „App veröffentlichen“ → bestätigen. Wichtig: Im Status „Test“ läuft jede Google-Verbindung nach 7 Tagen ab.",
      "Links „Clients“ → „Client erstellen“ → Anwendungstyp „Webanwendung“, Name `pinn.`.",
      "Bei „Autorisierte Weiterleitungs-URIs“ → „URI hinzufügen“ und genau diese Adresse einfügen: `{REDIRECT}` → „Erstellen“.",
      "Client-ID und Clientschlüssel kopieren, hier einfügen und „Prüfen“ tippen. (Den Schlüssel zeigt Google nur einmal an – sonst beim Client „Secret hinzufügen“.)",
      "Beim späteren Verbinden zeigt Google „Google hat diese App nicht überprüft“. Bei eurer privaten App ist das normal: „Erweitert“ → „Weiter zu pinn.“.",
    ],
    test_google_ok: "Google kennt diesen Client ✓",
    test_google_uri: "Client-ID und Schlüssel stimmen, aber im Client fehlt die Weiterleitungs-URI: {0}",
    test_google_invalid: "Google kennt diese Client-ID bzw. diesen Schlüssel nicht – bitte noch einmal kopieren.",
    test_google_network: "Google ist vom NAS aus nicht erreichbar.",
    test_google_missing: "Bitte Client-ID und Clientschlüssel eintragen.",

    t_ai: "KI für Rezepte (Google Gemini)",
    i_ai: "Optional. Die KI liest Rezepte aus Text, Fotos, PDFs und Links deutlich besser ein und findet euren Müllkalender. Der Schlüssel ist kostenlos und bleibt auf dem NAS – die Apps sprechen nie direkt mit Google.",
    L_PINN_GEMINI_KEY: "Gemini-API-Schlüssel", L_PINN_GEMINI_MODELL: "Festes Modell",
    h_model: "Leer = automatisch das aktuelle Flash-Modell.",
    g_ai: [
      "[aistudio.google.com/apikey](https://aistudio.google.com/apikey) öffnen und mit einem Google-Konto anmelden.",
      "„API-Schlüssel erstellen“ (Create API key) tippen. Fragt Google nach einem Projekt, das Projekt „pinn“ aus dem vorigen Schritt wählen oder ein neues anlegen.",
      "Den Schlüssel (beginnt meist mit `AIza` oder `AQ.`) kopieren, hier einfügen und „Prüfen“ tippen.",
      "Gut zu wissen: Im kostenlosen Kontingent darf Google die übermittelten Rezepttexte zur Verbesserung seiner Dienste verwenden.",
    ],
    test_gemini_ok: "Schlüssel gültig ✓",
    test_gemini_invalid: "Google lehnt den Schlüssel ab – bitte noch einmal kopieren.",
    test_gemini_blocked: "Der Schlüssel ist für die Gemini-Schnittstelle gesperrt. Bitte in AI Studio einen neuen Schlüssel erstellen.",
    test_gemini_network: "Google ist vom NAS aus nicht erreichbar.",
    test_gemini_missing: "Bitte den Schlüssel eintragen.",

    t_location: "Ortung (Familie → Live-Standorte)",
    i_location: "Optional. Handys teilen ihren Standort direkt in pinn. – dafür musst du hier nichts eintragen. Den Container „traccar“ braucht es nur für GPS-Tracker mit SIM-Karte.",
    l_location: [
      "Standort teilen geht direkt in pinn. (Familie → Ortung). Damit er auch bei geschlossenem pinn. kommt, installiert man die App „Traccar Client“ – sie sendet direkt an pinn.",
      "Server-Adresse und Geräte-ID zeigt pinn. später je Person unter Familie → ⚙︎ Ortung an.",
      "Unterwegs braucht das Handy dafür das VPN aus dem Schritt „Unterwegs nutzen“.",
      "GPS-Tracker mit SIM-Karte (z. B. am Hundehalsband) senden aus dem Mobilfunknetz – dafür braucht es eine Portfreigabe im Router. Die Anleitung zeigt pinn. beim Hinzufügen des Trackers.",
    ],
    appTraccar: "App „Traccar Client“:",
    h_traccar: "Nur ausfüllen, wenn du in Traccar schon selbst ein Konto angelegt hast. Leer = pinn. legt selbst eins an.",
    L_PINN_TRACCAR_EMAIL: "Traccar-E-Mail", L_PINN_TRACCAR_PASSWORT: "Traccar-Passwort",
    test_traccar_ok: "Traccar läuft ✓",
    test_traccar_unreachable: "Der Container „traccar“ läuft nicht – für Handys nicht nötig. Nur für GPS-Tracker: in der .env COMPOSE_PROFILES=tracker eintragen.",

    t_ha: "Smarthome: Home Assistant",
    i_ha: "Optional. Wo läuft euer Home Assistant?",
    c_ha_none: "Kein Home Assistant",
    c_ha_device: "Auf einem eigenen Gerät", c_ha_device_d: "z. B. Raspberry Pi oder Home Assistant Green.",
    c_ha_vm: "Als virtuelle Maschine auf diesem NAS", c_ha_vm_d: "Dann richtet pinn. einen kleinen Umweg im Netzwerk ein – sonst erreicht das NAS die VM nicht.",
    haDeviceInfo: "Hier ist nichts einzutragen. Die Verbindung richtet jede Familie in pinn. unter Einstellungen → Smarthome ein.",
    L_HA_IP: "IP-Adresse von Home Assistant", L_HILFS_IP: "Freie Hilfs-Adresse", L_NAS_NETZWERKKARTE: "Netzwerkkarte des NAS",
    h_interface: "„auto“ = pinn. erkennt die Netzwerkkarte selbst.",
    g_ha: [
      "IP von Home Assistant: in Home Assistant „Einstellungen“ → „System“ → „Netzwerk“ – oder in der FRITZ!Box unter „Heimnetz“ → „Netzwerk“ das Gerät „homeassistant“ suchen. Dort auch „immer die gleiche IPv4-Adresse zuweisen“ setzen.",
      "Hilfs-Adresse: eine Adresse im Heimnetz, die kein Gerät benutzt und die der Router nie vergibt. In der FRITZ!Box steht unter „Heimnetz“ → „Netzwerk“ → „Netzwerkeinstellungen“ → „IPv4-Einstellungen“, welchen Bereich der Router vergibt (z. B. .20 bis .200). Eine Adresse darüber nehmen, z. B. `{SUGGESTION}`.",
      "„Weiter“ tippen – der Container „ha-netz“ richtet den Umweg innerhalb einer Minute ein. Mit „Prüfen“ siehst du, ob pinn. Home Assistant erreicht.",
      "Den Zugangs-Token für Home Assistant trägt jede Familie später in pinn. unter Einstellungen → Smarthome ein.",
    ],
    haActive: "Umweg aktiv über {0} (Hilfs-Adresse {1}) ✓", haWaiting: "Der Umweg wartet auf die Einstellungen.", haError: "Der Umweg konnte nicht eingerichtet werden (Netzwerkkarte: {0}).",
    test_homeassistant_ok: "Home Assistant ist erreichbar ✓",
    test_homeassistant_unreachable: "Home Assistant ist (noch) nicht erreichbar. Nach „Weiter“ bis zu einer Minute warten und erneut prüfen.",
    test_homeassistant_missing: "Bitte die IP-Adresse von Home Assistant eintragen.",

    t_apps: "Apps & Geräte",
    i_apps: "Fast geschafft! Das brauchen die Familienmitglieder auf ihren Handys:",
    a_home_t: "pinn. auf den Home-Bildschirm (für alle)",
    a_home: [
      "iPhone/iPad: {ADDRESS} in Safari öffnen → Teilen-Symbol (Quadrat mit Pfeil) → „Zum Home-Bildschirm“ → „Hinzufügen“. Nur so gibt es Push-Nachrichten (ab iOS 16.4).",
      "Android: {ADDRESS} in Chrome öffnen → ⋮ oben rechts → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.",
      "Immer die https-Adresse nehmen – nicht die Adresse mit :8090.",
    ],
    a_vpn: "Für unterwegs – Einrichtung siehe Schritt „Unterwegs nutzen“:",
    a_traccar: "Nur für die Ortung:",
    a_icloud_t: "iCloud-Kalender (iPhone)",
    a_icloud: "Jede Familie verbindet ihren iCloud-Kalender selbst in pinn. unter Einstellungen → Kalender. Dafür braucht es ein app-spezifisches Passwort: [account.apple.com](https://account.apple.com) → „Anmeldung und Sicherheit“ → „App-spezifische Passwörter“ → „+“ → Name `pinn.` → das angezeigte Passwort (xxxx-xxxx-xxxx-xxxx) in pinn. eintragen.",
    a_push_t: "Push-Nachrichten",
    a_push: "Jede Person schaltet sie in pinn. unter Einstellungen → Benachrichtigungen → „Auf diesem Gerät aktivieren“ ein – am iPhone nur in der App vom Home-Bildschirm.",

    t_summary: "Zusammenfassung",
    i_summary: "Prüfe die Angaben. Mit „Speichern & starten“ übernimmt pinn. alles und startet einmal kurz neu (etwa 10–20 Sekunden).",
    S_ADDRESS: "Adresse", S_REBIND: "DNS-Rebind-Ausnahme", S_REMOTE: "Unterwegs", S_AI: "KI", S_LOCATION: "Ortung",
    L_PINN_PUSH_KONTAKT: "Kontakt für Push-Dienste",
    h_push: "Apple und Google verlangen für Push-Nachrichten eine Kontaktadresse (E-Mail). Leer = pinn. nimmt die eigene Adresse.",
    L_PINN_CALDAV_HOSTS: "Erlaubte CalDAV-Server",
    h_caldav: "Nur für eigene Kalender-Server (Baïkal, Radicale, Nextcloud …). Adressen mit Leerzeichen trennen, z. B. dav.example.org. Ohne HTTPS nur Heimnetz-Adressen mit http:// davor, z. B. http://192.168.1.20:5232. Leer = CalDAV aus.",
    restart: "pinn. startet neu …", restartOk: "neu gestartet ✓", restartError: "pinn. meldet sich nicht zurück. Bitte in ein bis zwei Minuten neu laden.",
    checkingHttps: "HTTPS wird geprüft …", checkingAll: "Alles wird geprüft …",
    certificateTakes: "Das Sicherheitszertifikat wird beim ersten Mal geholt – das kann 1–2 Minuten dauern …",
    httpsOk: "{0} ist erreichbar ✓",
    httpsError: "{0} antwortet noch nicht. Häufige Ursachen: DNS-Rebind-Schutz im Router (Schritt 6), dieses Gerät ist nicht im Heimnetz, oder das Zertifikat braucht noch etwas. Später mit „Erneut prüfen“ testen.",
    httpsOff: "Keine HTTPS-Adresse eingerichtet (Schritt DuckDNS).",
    t_finished: "Geschafft! 🎉",
    finishedText: "pinn. ist eingerichtet. Öffne pinn. ab jetzt über diese Adresse und speichere sie auf allen Handys (siehe „Apps & Geräte“). Als Nächstes legst du in der Familienverwaltung deine erste Familie an.",
    checkAgain: "Erneut prüfen", toManagement: "Zur Familienverwaltung",
  };
  T.en = {
    title: "Setup", loading: "Loading setup …",
    next: "Next", back: "Back", skip: "Skip", later: "Later", close: "Close",
    check: "Check", checking: "Checking …", saving: "Saving …", copy: "Copy", copied: "Copied ✓",
    guide: "Step-by-step guide", optional: "optional", advanced: "Advanced", show: "Show",
    savedSecret: "saved: ••••{0}", leaveEmpty: "leave empty = unchanged", fromEnv: "Value from the .env or docker-compose.yaml",
    remove: "Remove", willBeRemoved: "will be removed when saving", removeQuestion: "Remove this saved value?",
    step: "Step {0} of {1}", fieldError: "Please check “{0}”.", error: "That didn't work.", ok: "OK ✓",
    networkError: "No connection to pinn. – please make sure you are on your home network.",
    folderMissing: "The “konfig” folder is missing on the NAS. Please use the new docker-compose.yaml and run the pinn-setup.sh script (or “docker compose up -d”). Without this folder the setup cannot save anything.",
    folderReadOnly: "The “konfig” folder is read-only – please run pinn-setup.sh again.",
    serverMissing: "setupwizard.pb.js and pinn-setupwizard.js (pb_hooks) are still missing on the server.",
    detected: "Detected from the address bar: {0}", yourAddress: "Your pinn. address:", ph_sub: "e.g. smith-family",
    L_PORT: "HTTPS port", h_port: "Only change this if you changed port 8443 in the docker-compose.yaml.",
    requiredInfo: "Only the steps for your address are required. You can skip everything else and come back any time: Main admin → Setup.",
    serverOk: "pinn. is running and can save the settings ✓",
    alreadyDone: "Setup has already been completed. You can check and change everything – apply it at the end with “Save & start”.",
    pleaseChoose: "Please choose an option (or “Skip”).",
    skipRequired: "Without this step, HTTPS, push notifications and the home screen app won't work. Skip anyway?",
    requiredMissing: "Please fill in the fields – or tap “Skip”.",
    saveAndStart: "Save & start", new: "new", notSet: "not set up", doneShort: "done", open: "open",
    setUp: "set up", off: "off",

    t_language: "Welcome to pinn. 👋",
    i_language: "Choose the language for the setup. It will also be used for pinn. on this device – every profile can pick its own language later.",

    t_start: "What you need",
    i_start: "pinn. will be fully set up in about 20–30 minutes. Each step is saved when you tap “Next” – so you can stop at any time and continue where you left off.",
    l_start: [
      "Access to your router (for a FRITZ!Box: the password on the bottom of the box or your own)",
      "this device on your home network (Wi-Fi) – a computer is easiest, but a phone works too",
      "a Google, GitHub or Reddit account for the free DuckDNS service",
      "optional: a Google account for Android calendars and the AI",
    ],

    t_address: "How do you want to open pinn.?",
    i_address: "For push notifications, the home screen app and Google, pinn. needs an address with https://.",
    c_dd: "Free address from DuckDNS", c_dd_d: "Recommended if you don't have an address of your own yet. The next steps guide you through it.",
    c_own: "I already have my own address", c_own_d: "With your own domain and HTTPS, for example through Caddy, Nginx Proxy Manager, Traefik or Cloudflare. You don't need DuckDNS then.",
    h_own: "Exactly as you open pinn. in the browser, with https:// and the port if needed.",
    ownError: "{0} doesn't answer on this device. Check that your proxy forwards to http://<NAS-IP>:8090 and that the certificate is valid.",
    c_own_remote: "Not needed, my address also works on the go",

    t_network: "Home network: NAS address",
    i_network: "pinn. needs to know the address of your NAS on your home network. So that this address never changes, the router reserves it permanently.",
    L_NAS_IP: "IP address of the NAS",
    g_network: [
      "Look at your browser's address bar: if it shows something like `http://192.168.178.20:8090`, the number before the colon is already the NAS's IP address.",
      "Otherwise check your FRITZ!Box: open [fritz.box](http://fritz.box) in the browser and log in with the FRITZ!Box password.",
      "On the left open “Home Network” → “Network” → tab “Network Connections”.",
      "Find your NAS in the list (usually “UGREEN…” or “DXP…”) and tap the pencil (edit) on the right.",
      "Note the IPv4 address and tick “Always assign this network device the same IPv4 address” → “Apply”.",
      "Other routers: look for “Home network”, “LAN” or “DHCP” – it's often called “reserve address” or “static IP”. In the UGREEN app you'll find the address under Control Panel → Network.",
    ],

    t_duckdns: "Your address with HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS is a free service that gives pinn. a fixed address including a security certificate. pinn. needs it for push notifications, the home screen app and Google sign-in. No port forwarding is required – pinn. stays invisible from the outside.",
    L_DUCKDNS_SUBDOMAIN: "Subdomain (any name you like)", L_DUCKDNS_TOKEN: "DuckDNS token", L_PINN_ADRESSE: "pinn. address",
    g_duckdns: [
      "Open [duckdns.org](https://www.duckdns.org).",
      "Sign in at the top right with one of the offered accounts (e.g. Google, GitHub or Reddit) – DuckDNS has no password of its own.",
      "Type a name into the “sub domain” field, e.g. `smith-family` (lowercase letters, digits and hyphens only), and tap “add domain”. If the name is taken, try another one.",
      "At the top of the page you'll see your “token” – a long string with hyphens. Select and copy it.",
      "Paste subdomain and token here and tap “Check”. pinn. registers your NAS's address with DuckDNS itself – you don't need to change the “current ip” field on the website.",
      "The token is like a password – don't share it. If that happened: tap “recreate token” on duckdns.org and enter the new token here.",
    ],
    test_duckdns_ok: "DuckDNS accepted the address ✓ – {0} now points to your NAS ({1}).",
    test_duckdns_rejected: "DuckDNS refused. Please check subdomain and token – the subdomain must exist in your DuckDNS account.",
    test_duckdns_network: "duckdns.org cannot be reached from the NAS. Does the NAS have internet access?",
    test_duckdns_missing: "Please enter subdomain and token.",
    test_duckdns_invalid: "Subdomain or token don't look right.",
    test_duckdns_ip_missing: "Please enter the NAS's IP address in the “Home network” step first.",

    t_rebind: "Router: DNS rebind protection",
    i_rebind: "Your pinn. address points to a device on your home network. Many routers – including the FRITZ!Box – block this for protection. Then pinn. won't open via the address. An exception for exactly this address solves it:",
    g_rebind: [
      "Open [fritz.box](http://fritz.box) and log in.",
      "“Home Network” → “Network” → tab “Network Settings”.",
      "Scroll all the way down and expand “additional settings”.",
      "In the “DNS Rebind Protection” section, enter this line under “Host name exceptions”: `{SUB}.duckdns.org`",
      "Tap “Apply” and – if the FRITZ!Box asks – confirm on the box.",
      "Other routers: search the settings for “DNS rebind” and enter the same address as an exception. If there's no such setting, there's usually nothing to do.",
    ],
    rebindDone: "Done – the exception has been added",

    t_remote: "Use on the go (VPN)",
    i_remote: "pinn. is deliberately not open to the internet. On the go, the phone connects securely to your home via VPN – as if you were on your Wi-Fi. How would you like to do this?",
    c_wg: "FRITZ!Box with WireGuard", c_wg_d: "Recommended if you have a FRITZ!Box with FRITZ!OS 7.50 or later. Free, no additional account needed.",
    c_ts: "Tailscale", c_ts_d: "For other routers – or if WireGuard doesn't work (e.g. with DS-Lite connections). Requires a free account at tailscale.com.",
    c_none: "Only at home", c_none_d: "Use pinn. on your home Wi-Fi only. Can be added at any time.",
    L_TS_AUTHKEY: "Tailscale key (auth key)",
    g_wireguard: [
      "Open [fritz.box](http://fritz.box) and log in. Under “System” → “Update” it must say FRITZ!OS 7.50 or later (update there if not).",
      "“Internet” → “Permit Access” → tab “VPN (WireGuard)” → “Add connection”.",
      "Choose “Simplified setup (recommended)” → “Next”. When asked whether a single device should be connected, choose “Yes”.",
      "Enter a name for the phone (e.g. `Anna's phone`) → “Finish”. If the FRITZ!Box asks for confirmation: press a button on the box or confirm on the phone.",
      "If the FRITZ!Box asks for a MyFRITZ! account: set it up for free – that's how the phone finds your box on the go.",
      "A QR code appears. Install the “WireGuard” app on the phone: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "In the WireGuard app tap “+” → “Scan from QR code” (iPhone: “Create from QR code”) → scan the code on the screen → give it a name → allow adding the VPN configuration.",
      "Test: turn off Wi-Fi on the phone, switch WireGuard on and open {ADDRESS}.",
      "Repeat the steps from “Add connection” for every other phone – each device gets its own connection.",
    ],
    wgOnlyPinnTitle: "Allow only pinn. (e.g. for relatives)",
    wgOnlyPinn: "If a device should only reach pinn. via the VPN and not your whole home network: in the WireGuard app tap the connection → “Edit” → under “Allowed IPs” replace everything with `{NAS_IP}/32, {ROUTER_IP}/32` → “Save”. The second address is the router (for name resolution). Note: the restriction applies on that device.",
    wgDsLite: "Doesn't work on the go? Some connections (DS-Lite, common with cable and fibre) have no IPv4 address of their own – then WireGuard only works if the phone has IPv6 on the go. Use Tailscale in that case.",
    g_tailscale: [
      "Open [login.tailscale.com](https://login.tailscale.com/start) and create a free account (e.g. sign in with Google, Microsoft or Apple).",
      "In the admin console, “Settings” at the top → “Keys” on the left → “Generate auth key…”.",
      "Keep the defaults → “Generate key” → copy the key (starts with `tskey-auth-`) and paste it above.",
      "Tap “Next”. The “tailscale” container on the NAS uses it to sign in within a minute.",
      "Back in the Tailscale admin console: tab “Machines” → on the device “pinn” tap “…” → “Edit route settings…” → tick `{NAS_IP}/32` → “Save”.",
      "Also on “pinn” under “…” → choose “Disable key expiry” – otherwise the NAS has to sign in again every 180 days.",
      "Install the “Tailscale” app on every phone ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) and sign in with the same account. Invite relatives under “Users” in the admin console.",
      "Test: turn off Wi-Fi on the phone, connect Tailscale and open {ADDRESS}.",
    ],
    noRemote: "No problem – pinn. then works on your home Wi-Fi. You can add remote access any time under Main admin → Setup.",

    t_google: "Google: Android calendars & contacts",
    i_google: "Optional. Needed if you want to see Google calendars (Android) or birthdays from Google contacts in pinn. It's set up once for the whole server – afterwards each person signs in to pinn. with their own Google account. Nothing to do here for iPhone/iCloud.",
    googleNeedsHttps: "Google needs the HTTPS address from the “DuckDNS” step.",
    L_REDIRECT: "Redirect URI (for the Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Client ID", L_PINN_GOOGLE_CLIENT_SECRET: "Client secret",
    g_google: [
      "Open [console.cloud.google.com](https://console.cloud.google.com) and sign in with a Google account (accept the terms of service the first time).",
      "Tap the project picker at the top → “New project” → name `pinn` → “Create”. Then select the project “pinn” at the top.",
      "Enable three APIs – open each one and tap “Enable”: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Open [Google Auth Platform](https://console.cloud.google.com/auth/overview) → “Get started”: app name `pinn.`, support email = your address → audience “External” → contact email → agree → “Create”.",
      "On the left “Audience” → “Publish app” → confirm. Important: in “Testing” status every Google connection expires after 7 days.",
      "On the left “Clients” → “Create client” → application type “Web application”, name `pinn.`.",
      "Under “Authorized redirect URIs” → “Add URI” and paste exactly this address: `{REDIRECT}` → “Create”.",
      "Copy client ID and client secret, paste them here and tap “Check”. (Google shows the secret only once – otherwise use “Add secret” on the client.)",
      "When connecting later, Google shows “Google hasn't verified this app”. That's normal for your private app: “Advanced” → “Go to pinn.”.",
    ],
    test_google_ok: "Google knows this client ✓",
    test_google_uri: "Client ID and secret are correct, but the redirect URI is missing in the client: {0}",
    test_google_invalid: "Google doesn't recognise this client ID or secret – please copy them again.",
    test_google_network: "Google cannot be reached from the NAS.",
    test_google_missing: "Please enter client ID and client secret.",

    t_ai: "AI for recipes (Google Gemini)",
    i_ai: "Optional. The AI reads recipes from text, photos, PDFs and links much better and finds your waste collection calendar. The key is free and stays on the NAS – the apps never talk to Google directly.",
    L_PINN_GEMINI_KEY: "Gemini API key", L_PINN_GEMINI_MODELL: "Fixed model",
    h_model: "Empty = the current Flash model automatically.",
    g_ai: [
      "Open [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and sign in with a Google account.",
      "Tap “Create API key”. If Google asks for a project, choose the project “pinn” from the previous step or create a new one.",
      "Copy the key (usually starts with `AIza` or `AQ.`), paste it here and tap “Check”.",
      "Good to know: on the free tier, Google may use the submitted recipe texts to improve its services.",
    ],
    test_gemini_ok: "Key is valid ✓",
    test_gemini_invalid: "Google rejects the key – please copy it again.",
    test_gemini_blocked: "The key is blocked for the Gemini API. Please create a new key in AI Studio.",
    test_gemini_network: "Google cannot be reached from the NAS.",
    test_gemini_missing: "Please enter the key.",

    t_location: "Location (Family → live locations)",
    i_location: "Optional. Phones share their location directly in pinn. – nothing to enter here. The “traccar” container is only needed for GPS trackers with a SIM card.",
    l_location: [
      "Location sharing works directly in pinn. (Family → Location). To keep sending while pinn. is closed, install the “Traccar Client” app – it sends straight to pinn.",
      "pinn. later shows the server address and device ID for each person under Family → ⚙︎ Location.",
      "On the go, the phone needs the VPN from the “Use on the go” step.",
      "GPS trackers with a SIM card (e.g. on a dog collar) send from the mobile network – this requires port forwarding in the router. pinn. shows the instructions when you add the tracker.",
    ],
    appTraccar: "“Traccar Client” app:",
    h_traccar: "Only fill in if you already created an account in Traccar yourself. Empty = pinn. creates one itself.",
    L_PINN_TRACCAR_EMAIL: "Traccar email", L_PINN_TRACCAR_PASSWORT: "Traccar password",
    test_traccar_ok: "Traccar is running ✓",
    test_traccar_unreachable: "The “traccar” container is not running – not needed for phones. Only for GPS trackers: add COMPOSE_PROFILES=tracker to the .env file.",

    t_ha: "Smart home: Home Assistant",
    i_ha: "Optional. Where does your Home Assistant run?",
    c_ha_none: "No Home Assistant",
    c_ha_device: "On a separate device", c_ha_device_d: "e.g. Raspberry Pi or Home Assistant Green.",
    c_ha_vm: "As a virtual machine on this NAS", c_ha_vm_d: "Then pinn. sets up a small network detour – otherwise the NAS can't reach the VM.",
    haDeviceInfo: "Nothing to enter here. Each family sets up the connection in pinn. under Settings → Smart home.",
    L_HA_IP: "IP address of Home Assistant", L_HILFS_IP: "Free helper address", L_NAS_NETZWERKKARTE: "NAS network interface",
    h_interface: "“auto” = pinn. detects the network interface itself.",
    g_ha: [
      "IP of Home Assistant: in Home Assistant “Settings” → “System” → “Network” – or find the device “homeassistant” in the FRITZ!Box under “Home Network” → “Network”. Also tick “always assign the same IPv4 address” there.",
      "Helper address: an address on your home network that no device uses and the router never hands out. In the FRITZ!Box, “Home Network” → “Network” → “Network Settings” → “IPv4 settings” shows the range the router hands out (e.g. .20 to .200). Pick an address above it, e.g. `{SUGGESTION}`.",
      "Tap “Next” – the “ha-netz” container sets up the detour within a minute. “Check” shows whether pinn. can reach Home Assistant.",
      "Each family enters the Home Assistant access token later in pinn. under Settings → Smart home.",
    ],
    haActive: "Detour active via {0} (helper address {1}) ✓", haWaiting: "The detour is waiting for the settings.", haError: "The detour could not be set up (network interface: {0}).",
    test_homeassistant_ok: "Home Assistant is reachable ✓",
    test_homeassistant_unreachable: "Home Assistant is not reachable (yet). After “Next”, wait up to a minute and check again.",
    test_homeassistant_missing: "Please enter Home Assistant's IP address.",

    t_apps: "Apps & devices",
    i_apps: "Almost done! This is what family members need on their phones:",
    a_home_t: "pinn. on the home screen (for everyone)",
    a_home: [
      "iPhone/iPad: open {ADDRESS} in Safari → share icon (square with arrow) → “Add to Home Screen” → “Add”. Only this way do push notifications work (iOS 16.4 or later).",
      "Android: open {ADDRESS} in Chrome → ⋮ at the top right → “Install app” or “Add to Home screen”.",
      "Always use the https address – not the address with :8090.",
    ],
    a_vpn: "For on the go – setup see step “Use on the go”:",
    a_traccar: "Only for location tracking:",
    a_icloud_t: "iCloud calendar (iPhone)",
    a_icloud: "Each family connects its iCloud calendar itself in pinn. under Settings → Calendar. This needs an app-specific password: [account.apple.com](https://account.apple.com) → “Sign-In and Security” → “App-Specific Passwords” → “+” → name `pinn.` → enter the displayed password (xxxx-xxxx-xxxx-xxxx) in pinn.",
    a_push_t: "Push notifications",
    a_push: "Each person turns them on in pinn. under Settings → Notifications → “Activate on this device” – on iPhone only in the app from the home screen.",

    t_summary: "Summary",
    i_summary: "Check the details. With “Save & start”, pinn. applies everything and restarts briefly once (about 10–20 seconds).",
    S_ADDRESS: "Address", S_REBIND: "DNS rebind exception", S_REMOTE: "On the go", S_AI: "AI", S_LOCATION: "Location",
    L_PINN_PUSH_KONTAKT: "Contact for push services",
    h_push: "Apple and Google require a contact address (email) for push notifications. Empty = pinn. uses its own address.",
    L_PINN_CALDAV_HOSTS: "Allowed CalDAV servers",
    h_caldav: "Only for your own calendar servers (Baïkal, Radicale, Nextcloud …). Separate addresses with spaces, e.g. dav.example.org. Without HTTPS only home-network addresses with http:// in front, e.g. http://192.168.1.20:5232. Empty = CalDAV off.",
    restart: "pinn. is restarting …", restartOk: "restarted ✓", restartError: "pinn. isn't responding. Please reload in a minute or two.",
    checkingHttps: "Checking HTTPS …", checkingAll: "Checking everything …",
    certificateTakes: "The security certificate is fetched the first time – this can take 1–2 minutes …",
    httpsOk: "{0} is reachable ✓",
    httpsError: "{0} isn't responding yet. Common causes: DNS rebind protection in the router (step 6), this device isn't on the home network, or the certificate needs a little longer. Test later with “Check again”.",
    httpsOff: "No HTTPS address set up (DuckDNS step).",
    t_finished: "Done! 🎉",
    finishedText: "pinn. is set up. From now on open pinn. via this address and save it on all phones (see “Apps & devices”). Next, create your first family in the family management.",
    checkAgain: "Check again", toManagement: "To family management",
  };
  T.fr = {
    title: "Configuration", loading: "Chargement de la configuration …",
    next: "Suivant", back: "Retour", skip: "Passer", later: "Plus tard", close: "Fermer",
    check: "Vérifier", checking: "Vérification …", saving: "Enregistrement …", copy: "Copier", copied: "Copié ✓",
    guide: "Guide pas à pas", optional: "facultatif", advanced: "Avancé", show: "Afficher",
    savedSecret: "enregistré : ••••{0}", leaveEmpty: "laisser vide = inchangé", fromEnv: "Valeur issue du .env ou du docker-compose.yaml",
    remove: "Supprimer", willBeRemoved: "sera supprimé à l'enregistrement", removeQuestion: "Supprimer cette valeur enregistrée ?",
    step: "Étape {0} sur {1}", fieldError: "Veuillez vérifier « {0} ».", error: "Cela n'a pas fonctionné.", ok: "OK ✓",
    networkError: "Pas de connexion à pinn. – vérifiez que vous êtes sur le réseau domestique.",
    folderMissing: "Le dossier « konfig » est absent du NAS. Utilisez le nouveau docker-compose.yaml et lancez le script pinn-setup.sh (ou « docker compose up -d »). Sans ce dossier, la configuration ne peut rien enregistrer.",
    folderReadOnly: "Le dossier « konfig » est en lecture seule – relancez pinn-setup.sh.",
    serverMissing: "setupwizard.pb.js et pinn-setupwizard.js (pb_hooks) manquent encore sur le serveur.",
    detected: "Détecté dans la barre d'adresse : {0}", yourAddress: "Votre adresse pinn. :", ph_sub: "p. ex. famille-martin",
    L_PORT: "Port HTTPS", h_port: "À modifier uniquement si vous avez changé le port 8443 dans le docker-compose.yaml.",
    requiredInfo: "Seules les étapes concernant votre adresse sont obligatoires. Tout le reste peut être passé et repris à tout moment : Administrateur principal → Configuration.",
    serverOk: "pinn. fonctionne et peut enregistrer les réglages ✓",
    alreadyDone: "La configuration est déjà terminée. Vous pouvez tout vérifier et modifier – puis valider à la fin avec « Enregistrer et démarrer ».",
    pleaseChoose: "Veuillez choisir une option (ou « Passer »).",
    skipRequired: "Sans cette étape, HTTPS, les notifications push et l'app sur l'écran d'accueil ne fonctionnent pas. Passer quand même ?",
    requiredMissing: "Veuillez remplir les champs – ou « Passer ».",
    saveAndStart: "Enregistrer et démarrer", new: "nouveau", notSet: "non configuré", doneShort: "fait", open: "à faire",
    setUp: "configuré", off: "désactivé",

    t_language: "Bienvenue dans pinn. 👋",
    i_language: "Choisissez la langue de la configuration. Elle s'appliquera aussi à pinn. sur cet appareil – chaque profil pourra choisir sa propre langue plus tard.",

    t_start: "Ce dont vous avez besoin",
    i_start: "En 20 à 30 minutes environ, pinn. est entièrement configuré. Chaque étape est enregistrée en touchant « Suivant » – vous pouvez donc vous arrêter à tout moment et reprendre au même endroit.",
    l_start: [
      "l'accès à votre box/routeur (pour une FRITZ!Box : le mot de passe sous la box ou le vôtre)",
      "cet appareil sur le réseau domestique (Wi-Fi) – un ordinateur est le plus simple, mais un téléphone convient aussi",
      "un compte Google, GitHub ou Reddit pour le service gratuit DuckDNS",
      "facultatif : un compte Google pour les agendas Android et l'IA",
    ],

    t_address: "Comment voulez-vous ouvrir pinn. ?",
    i_address: "Pour les notifications push, l'app sur l'écran d'accueil et Google, pinn. a besoin d'une adresse en https://.",
    c_dd: "Adresse gratuite via DuckDNS", c_dd_d: "Recommandé si vous n'avez pas encore votre propre adresse. Les étapes suivantes vous guident.",
    c_own: "J'ai déjà ma propre adresse", c_own_d: "Avec votre propre domaine et HTTPS, par exemple via Caddy, Nginx Proxy Manager, Traefik ou Cloudflare. DuckDNS n'est alors pas nécessaire.",
    h_own: "Exactement comme vous ouvrez pinn. dans le navigateur, avec https:// et le port si nécessaire.",
    ownError: "{0} ne répond pas sur cet appareil. Vérifiez que votre proxy redirige vers http://<NAS-IP>:8090 et que le certificat est valide.",
    c_own_remote: "Pas nécessaire, mon adresse fonctionne aussi en déplacement",

    t_network: "Réseau domestique : adresse du NAS",
    i_network: "pinn. doit connaître l'adresse de votre NAS sur le réseau domestique. Pour qu'elle ne change jamais, le routeur la réserve de façon fixe.",
    L_NAS_IP: "Adresse IP du NAS",
    g_network: [
      "Regardez la barre d'adresse de votre navigateur : si elle affiche par exemple `http://192.168.178.20:8090`, le nombre avant les deux-points est déjà l'adresse IP du NAS.",
      "Sinon, vérifiez dans la FRITZ!Box : ouvrez [fritz.box](http://fritz.box) dans le navigateur et connectez-vous avec le mot de passe de la FRITZ!Box.",
      "À gauche, ouvrez « Réseau domestique » → « Réseau » → onglet « Connexions réseau ».",
      "Cherchez votre NAS dans la liste (souvent « UGREEN… » ou « DXP… ») et touchez le crayon (modifier) à droite.",
      "Notez l'adresse IPv4 et cochez « Toujours attribuer la même adresse IPv4 à cet appareil » → « Appliquer ».",
      "Autre routeur : menu « Réseau local », « LAN » ou « DHCP » – on parle souvent de « réserver une adresse » ou d'« IP statique ». Dans l'app UGREEN, l'adresse se trouve sous Panneau de configuration → Réseau.",
    ],

    t_duckdns: "Votre adresse avec HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS est un service gratuit qui donne à pinn. une adresse fixe avec certificat de sécurité. pinn. en a besoin pour les notifications push, l'app sur l'écran d'accueil et la connexion Google. Aucune redirection de port n'est nécessaire – pinn. reste invisible depuis l'extérieur.",
    L_DUCKDNS_SUBDOMAIN: "Sous-domaine (nom au choix)", L_DUCKDNS_TOKEN: "Jeton DuckDNS", L_PINN_ADRESSE: "Adresse de pinn.",
    g_duckdns: [
      "Ouvrez [duckdns.org](https://www.duckdns.org).",
      "Connectez-vous en haut à droite avec l'un des comptes proposés (p. ex. Google, GitHub ou Reddit) – DuckDNS n'a pas de mot de passe propre.",
      "Saisissez un nom dans le champ « sub domain », p. ex. `famille-martin` (minuscules, chiffres et tirets uniquement), puis touchez « add domain ». Si le nom est pris, essayez-en un autre.",
      "En haut de la page figure votre « token » – une longue chaîne avec des tirets. Sélectionnez-la et copiez-la.",
      "Collez ici le sous-domaine et le jeton puis touchez « Vérifier ». pinn. inscrit lui-même l'adresse de votre NAS chez DuckDNS – inutile de modifier le champ « current ip » sur le site.",
      "Le jeton est comme un mot de passe – ne le partagez pas. Si c'est arrivé : touchez « recreate token » sur duckdns.org et saisissez le nouveau jeton ici.",
    ],
    test_duckdns_ok: "DuckDNS a enregistré l'adresse ✓ – {0} pointe désormais vers votre NAS ({1}).",
    test_duckdns_rejected: "DuckDNS refuse. Vérifiez le sous-domaine et le jeton – le sous-domaine doit exister dans votre compte DuckDNS.",
    test_duckdns_network: "duckdns.org est injoignable depuis le NAS. Le NAS a-t-il accès à Internet ?",
    test_duckdns_missing: "Veuillez saisir le sous-domaine et le jeton.",
    test_duckdns_invalid: "Le sous-domaine ou le jeton semble incorrect.",
    test_duckdns_ip_missing: "Veuillez d'abord saisir l'adresse IP du NAS à l'étape « Réseau domestique ».",

    t_rebind: "Routeur : protection DNS rebind",
    i_rebind: "Votre adresse pinn. pointe vers un appareil de votre réseau domestique. Beaucoup de routeurs – dont la FRITZ!Box – le bloquent par sécurité. pinn. ne s'ouvre alors pas via l'adresse. Une exception pour cette adresse précise règle le problème :",
    g_rebind: [
      "Ouvrez [fritz.box](http://fritz.box) et connectez-vous.",
      "« Réseau domestique » → « Réseau » → onglet « Paramètres réseau ».",
      "Faites défiler tout en bas et dépliez « autres paramètres ».",
      "Dans la section « Protection DNS rebind », saisissez cette ligne sous « Exceptions de noms d'hôte » : `{SUB}.duckdns.org`",
      "Touchez « Appliquer » et – si la FRITZ!Box le demande – confirmez sur la box.",
      "Autre routeur : cherchez « DNS rebind » dans les paramètres et saisissez la même adresse comme exception. S'il n'y a pas de tel réglage, il n'y a généralement rien à faire.",
    ],
    rebindDone: "Fait – l'exception est enregistrée",

    t_remote: "Utiliser en déplacement (VPN)",
    i_remote: "pinn. n'est volontairement pas ouvert sur Internet. En déplacement, le téléphone se connecte en toute sécurité à votre domicile via VPN – comme si vous étiez sur votre Wi-Fi. Comment souhaitez-vous procéder ?",
    c_wg: "FRITZ!Box avec WireGuard", c_wg_d: "Recommandé si vous avez une FRITZ!Box avec FRITZ!OS 7.50 ou plus récent. Gratuit, aucun autre compte nécessaire.",
    c_ts: "Tailscale", c_ts_d: "Pour les autres routeurs – ou si WireGuard ne fonctionne pas (p. ex. connexions DS-Lite). Nécessite un compte gratuit sur tailscale.com.",
    c_none: "Seulement à la maison", c_none_d: "Utiliser pinn. uniquement sur votre Wi-Fi. Peut être ajouté à tout moment.",
    L_TS_AUTHKEY: "Clé Tailscale (auth key)",
    g_wireguard: [
      "Ouvrez [fritz.box](http://fritz.box) et connectez-vous. Sous « Système » → « Mise à jour », FRITZ!OS 7.50 ou plus récent doit être indiqué (sinon mettez à jour).",
      "« Internet » → « Partages » → onglet « VPN (WireGuard) » → « Ajouter une connexion ».",
      "Choisissez « Configuration simplifiée (recommandée) » → « Suivant ». À la question de connecter un seul appareil, répondez « Oui ».",
      "Saisissez un nom pour le téléphone (p. ex. `Téléphone Anna`) → « Terminer ». Si la FRITZ!Box demande une confirmation : appuyez sur une touche de la box ou confirmez au téléphone.",
      "Si la FRITZ!Box demande un compte MyFRITZ! : créez-le gratuitement – c'est ainsi que le téléphone retrouve votre box en déplacement.",
      "Un code QR s'affiche. Installez l'app « WireGuard » sur le téléphone : [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "Dans l'app WireGuard, touchez « + » → « Scanner un code QR » (iPhone : « Créer à partir d'un code QR ») → scannez le code à l'écran → donnez un nom → autorisez l'ajout de la configuration VPN.",
      "Test : désactivez le Wi-Fi du téléphone, activez WireGuard et ouvrez {ADDRESS}.",
      "Répétez les étapes à partir de « Ajouter une connexion » pour chaque autre téléphone – chaque appareil a sa propre connexion.",
    ],
    wgOnlyPinnTitle: "N'autoriser que pinn. (p. ex. pour des proches)",
    wgOnlyPinn: "Si un appareil ne doit atteindre que pinn. via le VPN et non tout votre réseau : dans l'app WireGuard, touchez la connexion → « Modifier » → sous « IP autorisées », remplacez tout par `{NAS_IP}/32, {ROUTER_IP}/32` → « Enregistrer ». La seconde adresse est le routeur (pour la résolution des noms). Remarque : la restriction s'applique sur cet appareil.",
    wgDsLite: "Cela ne marche pas en déplacement ? Certaines connexions (DS-Lite, fréquent sur câble et fibre) n'ont pas d'adresse IPv4 propre – WireGuard ne fonctionne alors que si le téléphone dispose d'IPv6. Dans ce cas, utilisez Tailscale.",
    g_tailscale: [
      "Ouvrez [login.tailscale.com](https://login.tailscale.com/start) et créez un compte gratuit (p. ex. connexion avec Google, Microsoft ou Apple).",
      "Dans la console, « Settings » en haut → « Keys » à gauche → « Generate auth key… ».",
      "Gardez les réglages par défaut → « Generate key » → copiez la clé (commence par `tskey-auth-`) et collez-la ci-dessus.",
      "Touchez « Suivant ». Le conteneur « tailscale » du NAS s'en sert pour se connecter en moins d'une minute.",
      "De retour dans la console Tailscale : onglet « Machines » → sur l'appareil « pinn », touchez « … » → « Edit route settings… » → cochez `{NAS_IP}/32` → « Save ».",
      "Toujours sur « pinn », sous « … » → choisissez « Disable key expiry » – sinon le NAS doit se reconnecter tous les 180 jours.",
      "Installez l'app « Tailscale » sur chaque téléphone ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) et connectez-vous avec le même compte. Invitez des proches sous « Users » dans la console.",
      "Test : désactivez le Wi-Fi du téléphone, connectez Tailscale et ouvrez {ADDRESS}.",
    ],
    noRemote: "Pas de souci – pinn. fonctionne alors sur votre Wi-Fi. Vous pouvez ajouter l'accès à distance à tout moment sous Administrateur principal → Configuration.",

    t_google: "Google : agendas Android et contacts",
    i_google: "Facultatif. Nécessaire pour voir dans pinn. des agendas Google (Android) ou les anniversaires des contacts Google. Se configure une seule fois pour tout le serveur – ensuite chacun se connecte dans pinn. avec son propre compte Google. Rien à faire ici pour iPhone/iCloud.",
    googleNeedsHttps: "Google a besoin de l'adresse HTTPS de l'étape « DuckDNS ».",
    L_REDIRECT: "URI de redirection (pour la Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "ID client", L_PINN_GOOGLE_CLIENT_SECRET: "Code secret du client",
    g_google: [
      "Ouvrez [console.cloud.google.com](https://console.cloud.google.com) et connectez-vous avec un compte Google (acceptez les conditions d'utilisation la première fois).",
      "Touchez le sélecteur de projet en haut → « Nouveau projet » → nom `pinn` → « Créer ». Sélectionnez ensuite le projet « pinn » en haut.",
      "Activez trois API – ouvrez chacune et touchez « Activer » : [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Ouvrez [Google Auth Platform](https://console.cloud.google.com/auth/overview) → « Commencer » : nom de l'app `pinn.`, e-mail d'assistance = votre adresse → audience « Externe » → e-mail de contact → accepter → « Créer ».",
      "À gauche « Audience » → « Publier l'application » → confirmer. Important : en statut « Test », chaque connexion Google expire au bout de 7 jours.",
      "À gauche « Clients » → « Créer un client » → type d'application « Application Web », nom `pinn.`.",
      "Sous « URI de redirection autorisés » → « Ajouter un URI » et collez exactement cette adresse : `{REDIRECT}` → « Créer ».",
      "Copiez l'ID client et le code secret, collez-les ici et touchez « Vérifier ». (Google n'affiche le code secret qu'une fois – sinon « Ajouter un code secret » sur le client.)",
      "Lors de la connexion, Google affichera « Google n'a pas validé cette application ». C'est normal pour votre app privée : « Paramètres avancés » → « Accéder à pinn. ».",
    ],
    test_google_ok: "Google connaît ce client ✓",
    test_google_uri: "L'ID client et le code secret sont corrects, mais l'URI de redirection manque dans le client : {0}",
    test_google_invalid: "Google ne reconnaît pas cet ID client ou ce code secret – veuillez les copier à nouveau.",
    test_google_network: "Google est injoignable depuis le NAS.",
    test_google_missing: "Veuillez saisir l'ID client et le code secret.",

    t_ai: "IA pour les recettes (Google Gemini)",
    i_ai: "Facultatif. L'IA lit bien mieux les recettes à partir de textes, photos, PDF et liens, et trouve votre calendrier de collecte des déchets. La clé est gratuite et reste sur le NAS – les apps ne communiquent jamais directement avec Google.",
    L_PINN_GEMINI_KEY: "Clé API Gemini", L_PINN_GEMINI_MODELL: "Modèle fixe",
    h_model: "Vide = automatiquement le modèle Flash actuel.",
    g_ai: [
      "Ouvrez [aistudio.google.com/apikey](https://aistudio.google.com/apikey) et connectez-vous avec un compte Google.",
      "Touchez « Créer une clé API » (Create API key). Si Google demande un projet, choisissez le projet « pinn » de l'étape précédente ou créez-en un.",
      "Copiez la clé (commence généralement par `AIza` ou `AQ.`), collez-la ici et touchez « Vérifier ».",
      "Bon à savoir : avec l'offre gratuite, Google peut utiliser les textes de recettes transmis pour améliorer ses services.",
    ],
    test_gemini_ok: "Clé valide ✓",
    test_gemini_invalid: "Google refuse la clé – veuillez la copier à nouveau.",
    test_gemini_blocked: "La clé est bloquée pour l'API Gemini. Créez une nouvelle clé dans AI Studio.",
    test_gemini_network: "Google est injoignable depuis le NAS.",
    test_gemini_missing: "Veuillez saisir la clé.",

    t_location: "Localisation (Famille → positions en direct)",
    i_location: "Facultatif. Les téléphones partagent leur position directement dans pinn. – rien à saisir ici. Le conteneur « traccar » n'est nécessaire que pour les traceurs GPS avec carte SIM.",
    l_location: [
      "Le partage de position se fait directement dans pinn. (Famille → Localisation). Pour continuer à envoyer quand pinn. est fermé, installez l'app « Traccar Client » – elle envoie directement à pinn.",
      "pinn. affichera plus tard l'adresse du serveur et l'ID de l'appareil pour chaque personne sous Famille → ⚙︎ Localisation.",
      "En déplacement, le téléphone a besoin du VPN de l'étape « Utiliser en déplacement ».",
      "Les traceurs GPS avec carte SIM (p. ex. sur un collier de chien) émettent depuis le réseau mobile – il faut alors une redirection de port dans le routeur. pinn. affiche le guide lors de l'ajout du traceur.",
    ],
    appTraccar: "App « Traccar Client » :",
    h_traccar: "À remplir uniquement si vous avez déjà créé vous-même un compte dans Traccar. Vide = pinn. en crée un.",
    L_PINN_TRACCAR_EMAIL: "E-mail Traccar", L_PINN_TRACCAR_PASSWORT: "Mot de passe Traccar",
    test_traccar_ok: "Traccar fonctionne ✓",
    test_traccar_unreachable: "Le conteneur « traccar » ne tourne pas – inutile pour les téléphones. Seulement pour les traceurs GPS : ajoutez COMPOSE_PROFILES=tracker dans le fichier .env.",

    t_ha: "Maison connectée : Home Assistant",
    i_ha: "Facultatif. Où fonctionne votre Home Assistant ?",
    c_ha_none: "Pas de Home Assistant",
    c_ha_device: "Sur un appareil séparé", c_ha_device_d: "p. ex. Raspberry Pi ou Home Assistant Green.",
    c_ha_vm: "En machine virtuelle sur ce NAS", c_ha_vm_d: "pinn. met alors en place un petit détour réseau – sinon le NAS ne peut pas joindre la VM.",
    haDeviceInfo: "Rien à saisir ici. Chaque famille configure la connexion dans pinn. sous Réglages → Maison connectée.",
    L_HA_IP: "Adresse IP de Home Assistant", L_HILFS_IP: "Adresse auxiliaire libre", L_NAS_NETZWERKKARTE: "Interface réseau du NAS",
    h_interface: "« auto » = pinn. détecte l'interface réseau lui-même.",
    g_ha: [
      "IP de Home Assistant : dans Home Assistant « Paramètres » → « Système » → « Réseau » – ou cherchez l'appareil « homeassistant » dans la FRITZ!Box sous « Réseau domestique » → « Réseau ». Cochez-y aussi « toujours attribuer la même adresse IPv4 ».",
      "Adresse auxiliaire : une adresse du réseau domestique qu'aucun appareil n'utilise et que le routeur n'attribue jamais. Dans la FRITZ!Box, « Réseau domestique » → « Réseau » → « Paramètres réseau » → « Paramètres IPv4 » indique la plage attribuée (p. ex. .20 à .200). Prenez une adresse au-dessus, p. ex. `{SUGGESTION}`.",
      "Touchez « Suivant » – le conteneur « ha-netz » met en place le détour en moins d'une minute. « Vérifier » indique si pinn. joint Home Assistant.",
      "Chaque famille saisit plus tard le jeton d'accès Home Assistant dans pinn. sous Réglages → Maison connectée.",
    ],
    haActive: "Détour actif via {0} (adresse auxiliaire {1}) ✓", haWaiting: "Le détour attend les réglages.", haError: "Le détour n'a pas pu être mis en place (interface : {0}).",
    test_homeassistant_ok: "Home Assistant est joignable ✓",
    test_homeassistant_unreachable: "Home Assistant n'est pas (encore) joignable. Après « Suivant », attendez jusqu'à une minute et vérifiez à nouveau.",
    test_homeassistant_missing: "Veuillez saisir l'adresse IP de Home Assistant.",

    t_apps: "Apps et appareils",
    i_apps: "Presque fini ! Voici ce dont les membres de la famille ont besoin sur leur téléphone :",
    a_home_t: "pinn. sur l'écran d'accueil (pour tous)",
    a_home: [
      "iPhone/iPad : ouvrez {ADDRESS} dans Safari → icône Partager (carré avec flèche) → « Sur l'écran d'accueil » → « Ajouter ». C'est la seule façon de recevoir les notifications push (iOS 16.4 ou plus récent).",
      "Android : ouvrez {ADDRESS} dans Chrome → ⋮ en haut à droite → « Installer l'application » ou « Ajouter à l'écran d'accueil ».",
      "Utilisez toujours l'adresse https – pas l'adresse avec :8090.",
    ],
    a_vpn: "Pour les déplacements – configuration à l'étape « Utiliser en déplacement » :",
    a_traccar: "Uniquement pour la localisation :",
    a_icloud_t: "Agenda iCloud (iPhone)",
    a_icloud: "Chaque famille connecte elle-même son agenda iCloud dans pinn. sous Réglages → Agenda. Il faut pour cela un mot de passe pour app : [account.apple.com](https://account.apple.com) → « Connexion et sécurité » → « Mots de passe pour app » → « + » → nom `pinn.` → saisissez le mot de passe affiché (xxxx-xxxx-xxxx-xxxx) dans pinn.",
    a_push_t: "Notifications push",
    a_push: "Chaque personne les active dans pinn. sous Réglages → Notifications → « Activer sur cet appareil » – sur iPhone uniquement dans l'app de l'écran d'accueil.",

    t_summary: "Récapitulatif",
    i_summary: "Vérifiez les informations. Avec « Enregistrer et démarrer », pinn. applique tout et redémarre brièvement une fois (environ 10 à 20 secondes).",
    S_ADDRESS: "Adresse", S_REBIND: "Exception DNS rebind", S_REMOTE: "En déplacement", S_AI: "IA", S_LOCATION: "Localisation",
    L_PINN_PUSH_KONTAKT: "Contact pour les services push",
    h_push: "Apple et Google exigent une adresse de contact (e-mail) pour les notifications push. Vide = pinn. utilise sa propre adresse.",
    L_PINN_CALDAV_HOSTS: "Serveurs CalDAV autorisés",
    h_caldav: "Uniquement pour vos propres serveurs d’agenda (Baïkal, Radicale, Nextcloud …). Séparer les adresses par des espaces, p. ex. dav.example.org. Sans HTTPS, seulement des adresses du réseau domestique précédées de http://, p. ex. http://192.168.1.20:5232. Vide = CalDAV désactivé.",
    restart: "pinn. redémarre …", restartOk: "redémarré ✓", restartError: "pinn. ne répond pas. Rechargez dans une à deux minutes.",
    checkingHttps: "Vérification de HTTPS …", checkingAll: "Vérification de l'ensemble …",
    certificateTakes: "Le certificat de sécurité est obtenu la première fois – cela peut prendre 1 à 2 minutes …",
    httpsOk: "{0} est joignable ✓",
    httpsError: "{0} ne répond pas encore. Causes fréquentes : protection DNS rebind du routeur (étape 6), cet appareil n'est pas sur le réseau domestique, ou le certificat a besoin d'un peu plus de temps. Testez plus tard avec « Vérifier à nouveau ».",
    httpsOff: "Aucune adresse HTTPS configurée (étape DuckDNS).",
    t_finished: "C'est fait ! 🎉",
    finishedText: "pinn. est configuré. Ouvrez désormais pinn. via cette adresse et enregistrez-la sur tous les téléphones (voir « Apps et appareils »). Ensuite, créez votre première famille dans la gestion des familles.",
    checkAgain: "Vérifier à nouveau", toManagement: "Vers la gestion des familles",
  };
  T.es = {
    title: "Configuración", loading: "Cargando la configuración …",
    next: "Siguiente", back: "Atrás", skip: "Omitir", later: "Más tarde", close: "Cerrar",
    check: "Comprobar", checking: "Comprobando …", saving: "Guardando …", copy: "Copiar", copied: "Copiado ✓",
    guide: "Guía paso a paso", optional: "opcional", advanced: "Avanzado", show: "Mostrar",
    savedSecret: "guardado: ••••{0}", leaveEmpty: "dejar vacío = sin cambios", fromEnv: "Valor del .env o del docker-compose.yaml",
    remove: "Eliminar", willBeRemoved: "se eliminará al guardar", removeQuestion: "¿Eliminar este valor guardado?",
    step: "Paso {0} de {1}", fieldError: "Revisa «{0}».", error: "No ha funcionado.", ok: "Correcto ✓",
    networkError: "Sin conexión con pinn. – comprueba que estás en la red de casa.",
    folderMissing: "Falta la carpeta «konfig» en el NAS. Usa el nuevo docker-compose.yaml y ejecuta el script pinn-setup.sh (o «docker compose up -d»). Sin esta carpeta, la configuración no puede guardar nada.",
    folderReadOnly: "La carpeta «konfig» es de solo lectura – vuelve a ejecutar pinn-setup.sh.",
    serverMissing: "Todavía faltan setupwizard.pb.js y pinn-setupwizard.js (pb_hooks) en el servidor.",
    detected: "Detectado en la barra de direcciones: {0}", yourAddress: "Tu dirección de pinn.:", ph_sub: "p. ej. familia-garcia",
    L_PORT: "Puerto HTTPS", h_port: "Cámbialo solo si has cambiado el puerto 8443 en el docker-compose.yaml.",
    requiredInfo: "Solo son obligatorios los pasos de tu dirección. Todo lo demás puedes omitirlo y completarlo cuando quieras: Administrador principal → Configuración.",
    serverOk: "pinn. funciona y puede guardar los ajustes ✓",
    alreadyDone: "La configuración ya se completó. Puedes revisarlo y cambiarlo todo – y aplicarlo al final con «Guardar e iniciar».",
    pleaseChoose: "Elige una opción (u «Omitir»).",
    skipRequired: "Sin este paso no funcionarán HTTPS, las notificaciones push ni la app en la pantalla de inicio. ¿Omitir de todos modos?",
    requiredMissing: "Rellena los campos – o pulsa «Omitir».",
    saveAndStart: "Guardar e iniciar", new: "nuevo", notSet: "sin configurar", doneShort: "hecho", open: "pendiente",
    setUp: "configurado", off: "desactivado",

    t_language: "Bienvenido a pinn. 👋",
    i_language: "Elige el idioma de la configuración. También se usará para pinn. en este dispositivo – cada perfil podrá elegir su propio idioma más adelante.",

    t_start: "Lo que necesitas",
    i_start: "En unos 20–30 minutos pinn. estará listo. Cada paso se guarda al pulsar «Siguiente», así que puedes parar en cualquier momento y continuar en el mismo punto.",
    l_start: [
      "acceso a tu router (en una FRITZ!Box: la contraseña de la parte inferior o la tuya propia)",
      "este dispositivo en la red de casa (Wi-Fi) – lo más fácil es un ordenador, pero un móvil también sirve",
      "una cuenta de Google, GitHub o Reddit para el servicio gratuito DuckDNS",
      "opcional: una cuenta de Google para calendarios de Android y la IA",
    ],

    t_address: "¿Cómo quieres abrir pinn.?",
    i_address: "Para las notificaciones push, la app en la pantalla de inicio y Google, pinn. necesita una dirección con https://.",
    c_dd: "Dirección gratuita con DuckDNS", c_dd_d: "Recomendado si aún no tienes una dirección propia. Los siguientes pasos te guían.",
    c_own: "Ya tengo mi propia dirección", c_own_d: "Con tu propio dominio y HTTPS, por ejemplo mediante Caddy, Nginx Proxy Manager, Traefik o Cloudflare. Entonces no necesitas DuckDNS.",
    h_own: "Exactamente como abres pinn. en el navegador, con https:// y el puerto si hace falta.",
    ownError: "{0} no responde en este dispositivo. Comprueba que tu proxy redirige a http://<NAS-IP>:8090 y que el certificado es válido.",
    c_own_remote: "No hace falta, mi dirección también funciona fuera de casa",

    t_network: "Red de casa: dirección del NAS",
    i_network: "pinn. necesita saber en qué dirección de tu red está el NAS. Para que nunca cambie, el router la reserva de forma fija.",
    L_NAS_IP: "Dirección IP del NAS",
    g_network: [
      "Mira la barra de direcciones del navegador: si aparece algo como `http://192.168.178.20:8090`, el número antes de los dos puntos ya es la IP del NAS.",
      "Si no, mira en la FRITZ!Box: abre [fritz.box](http://fritz.box) en el navegador e inicia sesión con la contraseña de la FRITZ!Box.",
      "A la izquierda abre «Red doméstica» → «Red» → pestaña «Conexiones de red».",
      "Busca tu NAS en la lista (normalmente «UGREEN…» o «DXP…») y pulsa el lápiz (editar) a la derecha.",
      "Anota la dirección IPv4 y marca «Asignar siempre la misma dirección IPv4 a este dispositivo» → «Aplicar».",
      "Otro router: busca «Red local», «LAN» o «DHCP» – suele llamarse «reservar dirección» o «IP estática». En la app de UGREEN la dirección está en Panel de control → Red.",
    ],

    t_duckdns: "Tu dirección con HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS es un servicio gratuito que da a pinn. una dirección fija con certificado de seguridad. pinn. lo necesita para las notificaciones push, la app en la pantalla de inicio y el inicio de sesión de Google. No hace falta abrir puertos en el router – pinn. sigue siendo invisible desde fuera.",
    L_DUCKDNS_SUBDOMAIN: "Subdominio (nombre a elegir)", L_DUCKDNS_TOKEN: "Token de DuckDNS", L_PINN_ADRESSE: "Dirección de pinn.",
    g_duckdns: [
      "Abre [duckdns.org](https://www.duckdns.org).",
      "Arriba a la derecha, inicia sesión con una de las cuentas ofrecidas (p. ej. Google, GitHub o Reddit) – DuckDNS no tiene contraseña propia.",
      "Escribe un nombre en el campo «sub domain», p. ej. `familia-garcia` (solo minúsculas, números y guiones), y pulsa «add domain». Si el nombre está ocupado, prueba otro.",
      "Arriba en la página aparece tu «token»: una cadena larga con guiones. Selecciónala y cópiala.",
      "Pega aquí el subdominio y el token y pulsa «Comprobar». pinn. registra él mismo la dirección del NAS en DuckDNS – no hace falta cambiar el campo «current ip» de la web.",
      "El token es como una contraseña: no lo compartas. Si ha ocurrido: pulsa «recreate token» en duckdns.org e introduce aquí el nuevo token.",
    ],
    test_duckdns_ok: "DuckDNS ha aceptado la dirección ✓ – {0} apunta ahora a tu NAS ({1}).",
    test_duckdns_rejected: "DuckDNS lo rechaza. Revisa el subdominio y el token – el subdominio debe existir en tu cuenta de DuckDNS.",
    test_duckdns_network: "No se puede acceder a duckdns.org desde el NAS. ¿Tiene Internet el NAS?",
    test_duckdns_missing: "Introduce el subdominio y el token.",
    test_duckdns_invalid: "El subdominio o el token no parecen correctos.",
    test_duckdns_ip_missing: "Introduce primero la IP del NAS en el paso «Red de casa».",

    t_rebind: "Router: protección DNS rebind",
    i_rebind: "Tu dirección de pinn. apunta a un dispositivo de tu red de casa. Muchos routers – también la FRITZ!Box – lo bloquean por seguridad. Entonces pinn. no se abre con la dirección. Una excepción para exactamente esta dirección lo soluciona:",
    g_rebind: [
      "Abre [fritz.box](http://fritz.box) e inicia sesión.",
      "«Red doméstica» → «Red» → pestaña «Ajustes de red».",
      "Desplázate hasta abajo y despliega «otros ajustes».",
      "En la sección «Protección DNS rebind», introduce esta línea en «Excepciones de nombres de host»: `{SUB}.duckdns.org`",
      "Pulsa «Aplicar» y – si la FRITZ!Box lo pide – confírmalo en la caja.",
      "Otro router: busca «DNS rebind» en los ajustes e introduce la misma dirección como excepción. Si no existe ese ajuste, normalmente no hay que hacer nada.",
    ],
    rebindDone: "Hecho – la excepción está añadida",

    t_remote: "Usar fuera de casa (VPN)",
    i_remote: "pinn. no está abierto a Internet a propósito. Fuera de casa, el móvil se conecta de forma segura a tu hogar mediante VPN – como si estuvieras en tu Wi-Fi. ¿Cómo quieres hacerlo?",
    c_wg: "FRITZ!Box con WireGuard", c_wg_d: "Recomendado si tienes una FRITZ!Box con FRITZ!OS 7.50 o posterior. Gratis, sin cuentas adicionales.",
    c_ts: "Tailscale", c_ts_d: "Para otros routers – o si WireGuard no funciona (p. ej. con conexiones DS-Lite). Necesita una cuenta gratuita en tailscale.com.",
    c_none: "Solo en casa", c_none_d: "Usar pinn. solo en el Wi-Fi de casa. Se puede añadir en cualquier momento.",
    L_TS_AUTHKEY: "Clave de Tailscale (auth key)",
    g_wireguard: [
      "Abre [fritz.box](http://fritz.box) e inicia sesión. En «Sistema» → «Actualización» debe figurar FRITZ!OS 7.50 o posterior (si no, actualiza allí).",
      "«Internet» → «Permitir acceso» → pestaña «VPN (WireGuard)» → «Añadir conexión».",
      "Elige «Configuración simplificada (recomendada)» → «Siguiente». Cuando pregunte si se conectará un único dispositivo, elige «Sí».",
      "Escribe un nombre para el móvil (p. ej. `Móvil Ana`) → «Finalizar». Si la FRITZ!Box pide confirmación: pulsa un botón de la caja o confirma por teléfono.",
      "Si la FRITZ!Box pide una cuenta MyFRITZ!: créala gratis – así el móvil encuentra tu caja fuera de casa.",
      "Aparece un código QR. Instala la app «WireGuard» en el móvil: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "En la app WireGuard pulsa «+» → «Escanear código QR» (iPhone: «Crear desde código QR») → escanea el código de la pantalla → ponle un nombre → permite añadir la configuración VPN.",
      "Prueba: desactiva el Wi-Fi del móvil, activa WireGuard y abre {ADDRESS}.",
      "Repite los pasos desde «Añadir conexión» para cada móvil – cada dispositivo tiene su propia conexión.",
    ],
    wgOnlyPinnTitle: "Permitir solo pinn. (p. ej. para familiares)",
    wgOnlyPinn: "Si un dispositivo solo debe llegar a pinn. por la VPN y no a toda tu red: en la app WireGuard pulsa la conexión → «Editar» → en «IP permitidas» sustituye todo por `{NAS_IP}/32, {ROUTER_IP}/32` → «Guardar». La segunda dirección es el router (para resolver nombres). Nota: la restricción se aplica en ese dispositivo.",
    wgDsLite: "¿No funciona fuera de casa? Algunas conexiones (DS-Lite, habitual en cable y fibra) no tienen dirección IPv4 propia – entonces WireGuard solo funciona si el móvil tiene IPv6. En ese caso usa Tailscale.",
    g_tailscale: [
      "Abre [login.tailscale.com](https://login.tailscale.com/start) y crea una cuenta gratuita (p. ej. con Google, Microsoft o Apple).",
      "En la consola, «Settings» arriba → «Keys» a la izquierda → «Generate auth key…».",
      "Deja los valores por defecto → «Generate key» → copia la clave (empieza por `tskey-auth-`) y pégala arriba.",
      "Pulsa «Siguiente». El contenedor «tailscale» del NAS la usa para conectarse en menos de un minuto.",
      "De vuelta en la consola de Tailscale: pestaña «Machines» → en el dispositivo «pinn» pulsa «…» → «Edit route settings…» → marca `{NAS_IP}/32` → «Save».",
      "También en «pinn», en «…» → elige «Disable key expiry» – si no, el NAS tendrá que volver a conectarse cada 180 días.",
      "Instala la app «Tailscale» en cada móvil ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) e inicia sesión con la misma cuenta. Invita a familiares en «Users» de la consola.",
      "Prueba: desactiva el Wi-Fi del móvil, conecta Tailscale y abre {ADDRESS}.",
    ],
    noRemote: "Sin problema – pinn. funciona entonces en el Wi-Fi de casa. Puedes añadir el acceso remoto cuando quieras en Administrador principal → Configuración.",

    t_google: "Google: calendarios de Android y contactos",
    i_google: "Opcional. Necesario si queréis ver en pinn. calendarios de Google (Android) o cumpleaños de los contactos de Google. Se configura una vez para todo el servidor – después cada persona inicia sesión en pinn. con su propia cuenta de Google. Para iPhone/iCloud no hay que hacer nada aquí.",
    googleNeedsHttps: "Google necesita la dirección HTTPS del paso «DuckDNS».",
    L_REDIRECT: "URI de redirección (para Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "ID de cliente", L_PINN_GOOGLE_CLIENT_SECRET: "Secreto del cliente",
    g_google: [
      "Abre [console.cloud.google.com](https://console.cloud.google.com) e inicia sesión con una cuenta de Google (la primera vez, acepta las condiciones).",
      "Pulsa el selector de proyectos arriba → «Proyecto nuevo» → nombre `pinn` → «Crear». Después selecciona arriba el proyecto «pinn».",
      "Activa tres API – abre cada una y pulsa «Habilitar»: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Abre [Google Auth Platform](https://console.cloud.google.com/auth/overview) → «Comenzar»: nombre de la app `pinn.`, correo de asistencia = tu dirección → público «Externo» → correo de contacto → aceptar → «Crear».",
      "A la izquierda «Público» → «Publicar app» → confirmar. Importante: en estado «Prueba», cada conexión de Google caduca a los 7 días.",
      "A la izquierda «Clientes» → «Crear cliente» → tipo de aplicación «Aplicación web», nombre `pinn.`.",
      "En «URI de redireccionamiento autorizados» → «Agregar URI» y pega exactamente esta dirección: `{REDIRECT}` → «Crear».",
      "Copia el ID de cliente y el secreto, pégalos aquí y pulsa «Comprobar». (Google muestra el secreto solo una vez – si no, «Agregar secreto» en el cliente.)",
      "Al conectar más adelante, Google mostrará «Google no ha verificado esta aplicación». Es normal en tu app privada: «Configuración avanzada» → «Ir a pinn.».",
    ],
    test_google_ok: "Google reconoce este cliente ✓",
    test_google_uri: "El ID de cliente y el secreto son correctos, pero falta la URI de redirección en el cliente: {0}",
    test_google_invalid: "Google no reconoce este ID de cliente o secreto – cópialos de nuevo.",
    test_google_network: "No se puede acceder a Google desde el NAS.",
    test_google_missing: "Introduce el ID de cliente y el secreto.",

    t_ai: "IA para recetas (Google Gemini)",
    i_ai: "Opcional. La IA lee mucho mejor las recetas de textos, fotos, PDF y enlaces, y encuentra vuestro calendario de recogida de basura. La clave es gratuita y se queda en el NAS – las apps nunca hablan directamente con Google.",
    L_PINN_GEMINI_KEY: "Clave API de Gemini", L_PINN_GEMINI_MODELL: "Modelo fijo",
    h_model: "Vacío = automáticamente el modelo Flash actual.",
    g_ai: [
      "Abre [aistudio.google.com/apikey](https://aistudio.google.com/apikey) e inicia sesión con una cuenta de Google.",
      "Pulsa «Crear clave de API» (Create API key). Si Google pide un proyecto, elige el proyecto «pinn» del paso anterior o crea uno nuevo.",
      "Copia la clave (suele empezar por `AIza` o `AQ.`), pégala aquí y pulsa «Comprobar».",
      "Bueno saberlo: en el nivel gratuito, Google puede usar los textos de recetas enviados para mejorar sus servicios.",
    ],
    test_gemini_ok: "Clave válida ✓",
    test_gemini_invalid: "Google rechaza la clave – cópiala de nuevo.",
    test_gemini_blocked: "La clave está bloqueada para la API de Gemini. Crea una clave nueva en AI Studio.",
    test_gemini_network: "No se puede acceder a Google desde el NAS.",
    test_gemini_missing: "Introduce la clave.",

    t_location: "Localización (Familia → ubicaciones en directo)",
    i_location: "Opcional. Los móviles comparten su ubicación directamente en pinn. – aquí no hay que introducir nada. El contenedor «traccar» solo hace falta para localizadores GPS con tarjeta SIM.",
    l_location: [
      "Compartir la ubicación funciona directamente en pinn. (Familia → Localización). Para seguir enviando con pinn. cerrado, instala la app «Traccar Client»: envía directamente a pinn.",
      "pinn. mostrará más adelante la dirección del servidor y el ID del dispositivo de cada persona en Familia → ⚙︎ Localización.",
      "Fuera de casa, el móvil necesita la VPN del paso «Usar fuera de casa».",
      "Los localizadores GPS con tarjeta SIM (p. ej. en el collar del perro) envían desde la red móvil – para eso hace falta abrir un puerto en el router. pinn. muestra la guía al añadir el localizador.",
    ],
    appTraccar: "App «Traccar Client»:",
    h_traccar: "Rellénalo solo si ya creaste tú mismo una cuenta en Traccar. Vacío = pinn. crea una.",
    L_PINN_TRACCAR_EMAIL: "Correo de Traccar", L_PINN_TRACCAR_PASSWORT: "Contraseña de Traccar",
    test_traccar_ok: "Traccar funciona ✓",
    test_traccar_unreachable: "El contenedor «traccar» no está en marcha – no hace falta para los móviles. Solo para localizadores GPS: añade COMPOSE_PROFILES=tracker al archivo .env.",

    t_ha: "Hogar inteligente: Home Assistant",
    i_ha: "Opcional. ¿Dónde funciona vuestro Home Assistant?",
    c_ha_none: "Sin Home Assistant",
    c_ha_device: "En un dispositivo propio", c_ha_device_d: "p. ej. Raspberry Pi o Home Assistant Green.",
    c_ha_vm: "Como máquina virtual en este NAS", c_ha_vm_d: "pinn. configura entonces un pequeño desvío de red – si no, el NAS no llega a la VM.",
    haDeviceInfo: "Aquí no hay que introducir nada. Cada familia configura la conexión en pinn. en Ajustes → Hogar inteligente.",
    L_HA_IP: "Dirección IP de Home Assistant", L_HILFS_IP: "Dirección auxiliar libre", L_NAS_NETZWERKKARTE: "Interfaz de red del NAS",
    h_interface: "«auto» = pinn. detecta la interfaz de red solo.",
    g_ha: [
      "IP de Home Assistant: en Home Assistant «Ajustes» → «Sistema» → «Red» – o busca el dispositivo «homeassistant» en la FRITZ!Box en «Red doméstica» → «Red». Marca allí también «asignar siempre la misma dirección IPv4».",
      "Dirección auxiliar: una dirección de la red de casa que ningún dispositivo use y que el router nunca asigne. En la FRITZ!Box, «Red doméstica» → «Red» → «Ajustes de red» → «Ajustes IPv4» muestra el rango que asigna el router (p. ej. .20 a .200). Elige una dirección por encima, p. ej. `{SUGGESTION}`.",
      "Pulsa «Siguiente» – el contenedor «ha-netz» configura el desvío en menos de un minuto. «Comprobar» muestra si pinn. llega a Home Assistant.",
      "Cada familia introduce más tarde el token de acceso de Home Assistant en pinn. en Ajustes → Hogar inteligente.",
    ],
    haActive: "Desvío activo por {0} (dirección auxiliar {1}) ✓", haWaiting: "El desvío espera los ajustes.", haError: "No se pudo configurar el desvío (interfaz: {0}).",
    test_homeassistant_ok: "Home Assistant está accesible ✓",
    test_homeassistant_unreachable: "Home Assistant no está accesible (todavía). Tras «Siguiente», espera hasta un minuto y vuelve a comprobar.",
    test_homeassistant_missing: "Introduce la dirección IP de Home Assistant.",

    t_apps: "Apps y dispositivos",
    i_apps: "¡Casi listo! Esto es lo que necesitan los miembros de la familia en sus móviles:",
    a_home_t: "pinn. en la pantalla de inicio (para todos)",
    a_home: [
      "iPhone/iPad: abre {ADDRESS} en Safari → icono Compartir (cuadrado con flecha) → «Añadir a pantalla de inicio» → «Añadir». Solo así llegan las notificaciones push (iOS 16.4 o posterior).",
      "Android: abre {ADDRESS} en Chrome → ⋮ arriba a la derecha → «Instalar aplicación» o «Añadir a pantalla de inicio».",
      "Usa siempre la dirección https – no la dirección con :8090.",
    ],
    a_vpn: "Para fuera de casa – configuración en el paso «Usar fuera de casa»:",
    a_traccar: "Solo para la localización:",
    a_icloud_t: "Calendario de iCloud (iPhone)",
    a_icloud: "Cada familia conecta su calendario de iCloud en pinn. en Ajustes → Calendario. Para ello hace falta una contraseña específica de app: [account.apple.com](https://account.apple.com) → «Inicio de sesión y seguridad» → «Contraseñas específicas de app» → «+» → nombre `pinn.` → introduce la contraseña mostrada (xxxx-xxxx-xxxx-xxxx) en pinn.",
    a_push_t: "Notificaciones push",
    a_push: "Cada persona las activa en pinn. en Ajustes → Notificaciones → «Activar en este dispositivo» – en iPhone solo desde la app de la pantalla de inicio.",

    t_summary: "Resumen",
    i_summary: "Revisa los datos. Con «Guardar e iniciar», pinn. lo aplica todo y se reinicia brevemente una vez (unos 10–20 segundos).",
    S_ADDRESS: "Dirección", S_REBIND: "Excepción DNS rebind", S_REMOTE: "Fuera de casa", S_AI: "IA", S_LOCATION: "Localización",
    L_PINN_PUSH_KONTAKT: "Contacto para servicios push",
    h_push: "Apple y Google exigen una dirección de contacto (correo) para las notificaciones push. Vacío = pinn. usa su propia dirección.",
    L_PINN_CALDAV_HOSTS: "Servidores CalDAV permitidos",
    h_caldav: "Solo para tus propios servidores de calendario (Baïkal, Radicale, Nextcloud …). Separa las direcciones con espacios, p. ej. dav.example.org. Sin HTTPS, solo direcciones de la red doméstica con http:// delante, p. ej. http://192.168.1.20:5232. Vacío = CalDAV desactivado.",
    restart: "pinn. se está reiniciando …", restartOk: "reiniciado ✓", restartError: "pinn. no responde. Recarga dentro de uno o dos minutos.",
    checkingHttps: "Comprobando HTTPS …", checkingAll: "Comprobando todo …",
    certificateTakes: "El certificado de seguridad se obtiene la primera vez – puede tardar 1–2 minutos …",
    httpsOk: "{0} está accesible ✓",
    httpsError: "{0} todavía no responde. Causas habituales: protección DNS rebind del router (paso 6), este dispositivo no está en la red de casa o el certificado necesita algo más de tiempo. Prueba más tarde con «Comprobar de nuevo».",
    httpsOff: "No hay dirección HTTPS configurada (paso DuckDNS).",
    t_finished: "¡Listo! 🎉",
    finishedText: "pinn. está configurado. A partir de ahora abre pinn. con esta dirección y guárdala en todos los móviles (ver «Apps y dispositivos»). Después, crea tu primera familia en la gestión de familias.",
    checkAgain: "Comprobar de nuevo", toManagement: "A la gestión de familias",
  };
  T.it = {
    title: "Configurazione",
    loading: "Caricamento della configurazione …",
    next: "Avanti",
    back: "Indietro",
    skip: "Salta",
    later: "Più tardi",
    close: "Chiudi",
    check: "Verifica",
    checking: "Verifica in corso …",
    saving: "Salvataggio …",
    copy: "Copia",
    copied: "Copiato ✓",
    guide: "Guida passo passo",
    optional: "facoltativo",
    advanced: "Avanzate",
    show: "Mostra",
    savedSecret: "salvato: ••••{0}",
    leaveEmpty: "lascia vuoto = invariato",
    fromEnv: "Valore dal file .env o da docker-compose.yaml",
    remove: "Rimuovi",
    willBeRemoved: "verrà rimosso al salvataggio",
    removeQuestion: "Rimuovere questo valore salvato?",
    step: "Passo {0} di {1}",
    fieldError: "Controlla «{0}».",
    error: "Non ha funzionato.",
    ok: "OK ✓",
    networkError: "Nessuna connessione a pinn.: assicurati di essere nella rete di casa.",
    folderMissing: "La cartella «konfig» manca sul NAS. Usa il nuovo docker-compose.yaml ed esegui lo script pinn-setup.sh (oppure «docker compose up -d»). Senza questa cartella la configurazione non può salvare nulla.",
    folderReadOnly: "La cartella «konfig» è in sola lettura: esegui di nuovo pinn-setup.sh.",
    serverMissing: "Sul server mancano ancora setupwizard.pb.js e pinn-setupwizard.js (pb_hooks).",
    detected: "Rilevato dalla barra degli indirizzi: {0}",
    yourAddress: "Il tuo indirizzo pinn.:",
    ph_sub: "ad es. famiglia-rossi",
    L_PORT: "Porta HTTPS",
    h_port: "Cambiala solo se hai modificato la porta 8443 in docker-compose.yaml.",
    requiredInfo: "Sono obbligatori solo i passi per il tuo indirizzo. Tutto il resto puoi saltarlo e recuperarlo in qualsiasi momento: Amministratore principale → Configurazione.",
    serverOk: "pinn. è in esecuzione e può salvare le impostazioni ✓",
    alreadyDone: "La configurazione è già stata completata. Puoi controllare e modificare tutto: alla fine applica con «Salva e avvia».",
    pleaseChoose: "Scegli un’opzione (oppure «Salta»).",
    skipRequired: "Senza questo passo, HTTPS, le notifiche push e l’app nella schermata Home non funzionano. Saltare comunque?",
    requiredMissing: "Compila i campi oppure tocca «Salta».",
    saveAndStart: "Salva e avvia",
    new: "nuovo",
    notSet: "non configurato",
    doneShort: "fatto",
    open: "aperto",
    setUp: "configurato",
    off: "spento",
    t_language: "Benvenuto in pinn. 👋",
    i_language: "Scegli la lingua per la configurazione. Vale poi anche per pinn. su questo dispositivo: ogni profilo potrà scegliere la propria lingua in seguito.",
    t_start: "Cosa ti serve",
    i_start: "In circa 20–30 minuti pinn. è configurato del tutto. Ogni passo viene salvato quando tocchi «Avanti»: puoi interrompere in qualsiasi momento e riprendere da dove eri.",
    l_start: [
      "Accesso al tuo router (per una FRITZ!Box: la password sul retro del dispositivo o la tua)",
      "questo dispositivo nella rete di casa (Wi-Fi): un computer è più comodo, ma va bene anche un telefono",
      "un account Google, GitHub o Reddit per il servizio gratuito DuckDNS",
      "facoltativo: un account Google per i calendari Android e l’IA",
    ],
    t_address: "Come vuoi aprire pinn.?",
    i_address: "Per le notifiche push, l’app nella schermata Home e Google, pinn. ha bisogno di un indirizzo con https://.",
    c_dd: "Indirizzo gratuito con DuckDNS", c_dd_d: "Consigliato se non hai ancora un indirizzo tuo. I prossimi passi ti guidano.",
    c_own: "Ho già un mio indirizzo", c_own_d: "Con il tuo dominio e HTTPS, per esempio tramite Caddy, Nginx Proxy Manager, Traefik o Cloudflare. In questo caso DuckDNS non serve.",
    h_own: "Esattamente come apri pinn. nel browser, con https:// e la porta se necessaria.",
    ownError: "{0} non risponde su questo dispositivo. Controlla che il tuo proxy inoltri a http://<NAS-IP>:8090 e che il certificato sia valido.",
    c_own_remote: "Non serve, il mio indirizzo funziona anche fuori casa",

    t_network: "Rete domestica: indirizzo del NAS",
    i_network: "pinn. deve sapere a quale indirizzo si trova il tuo NAS nella rete di casa. Perché questo indirizzo non cambi mai, il router lo riserva in modo permanente.",
    L_NAS_IP: "Indirizzo IP del NAS",
    g_network: [
      "Guarda la barra degli indirizzi del browser: se c’è qualcosa come `http://192.168.178.20:8090`, il numero prima dei due punti è già l’indirizzo IP del NAS.",
      "Altrimenti controlla nella FRITZ!Box: apri [fritz.box](http://fritz.box) nel browser e accedi con la password della FRITZ!Box.",
      "A sinistra apri «Rete domestica» → «Rete» → scheda «Connessioni di rete».",
      "Cerca il tuo NAS nell’elenco (di solito «UGREEN…» o «DXP…») e tocca la matita (Modifica) a destra.",
      "Annota l’indirizzo IPv4 e spunta «Assegna sempre lo stesso indirizzo IPv4 a questo dispositivo di rete» → «Applica».",
      "Altri router: cerca «Rete domestica», «LAN» o «DHCP»: spesso si chiama «riserva indirizzo» o «IP statico». Nell’app UGREEN l’indirizzo si trova in Pannello di controllo → Rete.",
    ],
    t_duckdns: "Il tuo indirizzo con HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS è un servizio gratuito che dà a pinn. un indirizzo fisso con certificato di sicurezza. pinn. ne ha bisogno per le notifiche push, l’app nella schermata Home e l’accesso con Google. Non serve alcun port forwarding: pinn. resta invisibile dall’esterno.",
    L_DUCKDNS_SUBDOMAIN: "Sottodominio (il nome che vuoi)",
    L_DUCKDNS_TOKEN: "Token DuckDNS",
    L_PINN_ADRESSE: "Indirizzo di pinn.",
    g_duckdns: [
      "Apri [duckdns.org](https://www.duckdns.org).",
      "In alto a destra accedi con uno degli account proposti (ad es. Google, GitHub o Reddit): DuckDNS non ha una password propria.",
      "Scrivi un nome nel campo «sub domain», ad es. `rossi-famiglia` (solo lettere minuscole, cifre e trattini) e tocca «add domain». Se il nome è già preso, provane un altro.",
      "In cima alla pagina vedi il tuo «token»: una lunga stringa con trattini. Selezionala e copiala.",
      "Incolla qui sottodominio e token e tocca «Verifica». pinn. registra da solo l’indirizzo del tuo NAS su DuckDNS: non devi modificare il campo «current ip» sul sito.",
      "Il token è come una password: non condividerlo. Se è successo, tocca «recreate token» su duckdns.org e inserisci qui il nuovo token.",
    ],
    test_duckdns_ok: "DuckDNS ha accettato l’indirizzo ✓: {0} ora punta al tuo NAS ({1}).",
    test_duckdns_rejected: "DuckDNS ha rifiutato. Controlla sottodominio e token: il sottodominio deve esistere nel tuo account DuckDNS.",
    test_duckdns_network: "duckdns.org non è raggiungibile dal NAS. Il NAS ha accesso a internet?",
    test_duckdns_missing: "Inserisci sottodominio e token.",
    test_duckdns_invalid: "Sottodominio o token non sembrano corretti.",
    test_duckdns_ip_missing: "Inserisci prima l’indirizzo IP del NAS nel passo «Rete domestica».",
    t_rebind: "Router: protezione DNS rebind",
    i_rebind: "Il tuo indirizzo pinn. punta a un dispositivo della rete di casa. Molti router, FRITZ!Box compresa, lo bloccano per protezione: allora pinn. non si apre tramite l’indirizzo. Basta un’eccezione proprio per questo indirizzo:",
    g_rebind: [
      "Apri [fritz.box](http://fritz.box) e accedi.",
      "«Rete domestica» → «Rete» → scheda «Impostazioni di rete».",
      "Scorri fino in fondo ed espandi «altre impostazioni».",
      "Nella sezione «Protezione DNS Rebind» inserisci questa riga in «Eccezioni per nomi host»: `{SUB}.duckdns.org`",
      "Tocca «Applica» e, se la FRITZ!Box lo chiede, conferma sul dispositivo.",
      "Altri router: cerca nelle impostazioni «DNS rebind» e inserisci lo stesso indirizzo come eccezione. Se non c’è una voce del genere, di solito non c’è nulla da fare.",
    ],
    rebindDone: "Fatto: l’eccezione è stata aggiunta",
    t_remote: "Uso fuori casa (VPN)",
    i_remote: "pinn. non è volutamente aperto a internet. Fuori casa il telefono si collega in modo sicuro a casa tramite VPN, come se fossi nel tuo Wi-Fi. Come vuoi farlo?",
    c_wg: "FRITZ!Box con WireGuard",
    c_wg_d: "Consigliato se hai una FRITZ!Box con FRITZ!OS 7.50 o successivo. Gratuito, non serve un altro account.",
    c_ts: "Tailscale",
    c_ts_d: "Per altri router, o se WireGuard non funziona (ad es. con connessioni DS-Lite). Richiede un account gratuito su tailscale.com.",
    c_none: "Solo a casa",
    c_none_d: "Usa pinn. solo nel Wi-Fi di casa. Si può aggiungere in qualsiasi momento.",
    L_TS_AUTHKEY: "Chiave Tailscale (auth key)",
    g_wireguard: [
      "Apri [fritz.box](http://fritz.box) e accedi. In «Sistema» → «Aggiornamento» deve esserci FRITZ!OS 7.50 o successivo (altrimenti aggiorna lì).",
      "«Internet» → «Abilitazioni» → scheda «VPN (WireGuard)» → «Aggiungi connessione».",
      "Scegli «Configurazione semplificata (consigliata)» → «Avanti». Quando chiede se collegare un singolo dispositivo, scegli «Sì».",
      "Inserisci un nome per il telefono (ad es. `Telefono di Anna`) → «Fine». Se la FRITZ!Box chiede conferma: premi un tasto sul dispositivo o conferma sul telefono.",
      "Se la FRITZ!Box chiede un account MyFRITZ!: configuralo gratuitamente, così il telefono trova la tua box fuori casa.",
      "Compare un codice QR. Installa l’app «WireGuard» sul telefono: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "Nell’app WireGuard tocca «+» → «Scansiona da codice QR» (iPhone: «Crea da codice QR») → inquadra il codice sullo schermo → dagli un nome → consenti di aggiungere la configurazione VPN.",
      "Prova: spegni il Wi-Fi sul telefono, attiva WireGuard e apri {ADDRESS}.",
      "Ripeti i passi da «Aggiungi connessione» per ogni altro telefono: ogni dispositivo ha la sua connessione.",
    ],
    wgOnlyPinnTitle: "Consenti solo pinn. (ad es. per i parenti)",
    wgOnlyPinn: "Se un dispositivo deve raggiungere tramite VPN solo pinn. e non tutta la rete di casa: nell’app WireGuard tocca la connessione → «Modifica» → in «IP consentiti» sostituisci tutto con `{NAS_IP}/32, {ROUTER_IP}/32` → «Salva». Il secondo indirizzo è il router (per la risoluzione dei nomi). Attenzione: la limitazione vale su quel dispositivo.",
    wgDsLite: "Non funziona fuori casa? Alcune connessioni (DS-Lite, comuni con cavo e fibra) non hanno un indirizzo IPv4 proprio: allora WireGuard funziona solo se il telefono ha IPv6 fuori casa. In quel caso usa Tailscale.",
    g_tailscale: [
      "Apri [login.tailscale.com](https://login.tailscale.com/start) e crea un account gratuito (ad es. accedendo con Google, Microsoft o Apple).",
      "Nella console di amministrazione: in alto «Settings» → a sinistra «Keys» → «Generate auth key…».",
      "Lascia le impostazioni predefinite → «Generate key» → copia la chiave (inizia con `tskey-auth-`) e incollala qui sopra.",
      "Tocca «Avanti». Il container «tailscale» sul NAS la usa per accedere entro un minuto.",
      "Di nuovo nella console di amministrazione Tailscale: scheda «Machines» → sul dispositivo «pinn» tocca «…» → «Edit route settings…» → spunta `{NAS_IP}/32` → «Save».",
      "Sempre su «pinn», sotto «…» → scegli «Disable key expiry»: altrimenti il NAS deve riaccedere ogni 180 giorni.",
      "Installa l’app «Tailscale» su ogni telefono ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) e accedi con lo stesso account. Invita i parenti in «Users» nella console di amministrazione.",
      "Prova: spegni il Wi-Fi sul telefono, collega Tailscale e apri {ADDRESS}.",
    ],
    noRemote: "Nessun problema: pinn. funziona allora nel Wi-Fi di casa. Puoi aggiungere l’accesso remoto in qualsiasi momento da Amministratore principale → Configurazione.",
    t_google: "Google: calendari e contatti Android",
    i_google: "Facoltativo. Serve se vuoi vedere in pinn. i calendari Google (Android) o i compleanni dei contatti Google. Si configura una volta per tutto il server: poi ognuno accede a pinn. con il proprio account Google. Per iPhone/iCloud qui non c’è nulla da fare.",
    googleNeedsHttps: "Google richiede l’indirizzo HTTPS del passo «DuckDNS».",
    L_REDIRECT: "URI di reindirizzamento (per la Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "ID client",
    L_PINN_GOOGLE_CLIENT_SECRET: "Segreto client",
    g_google: [
      "Apri [console.cloud.google.com](https://console.cloud.google.com) e accedi con un account Google (la prima volta accetta le condizioni d’uso).",
      "Tocca il selettore di progetto in alto → «Nuovo progetto» → nome `pinn` → «Crea». Poi seleziona in alto il progetto «pinn».",
      "Attiva tre API: apri ciascuna e tocca «Abilita»: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Apri [Google Auth Platform](https://console.cloud.google.com/auth/overview) → «Inizia»: nome app `pinn.`, e-mail di supporto = il tuo indirizzo → pubblico «Esterno» → e-mail di contatto → accetta → «Crea».",
      "A sinistra «Pubblico» → «Pubblica app» → conferma. Importante: nello stato «Testing» ogni collegamento Google scade dopo 7 giorni.",
      "A sinistra «Client» → «Crea client» → tipo di applicazione «Applicazione web», nome `pinn.`.",
      "In «URI di reindirizzamento autorizzati» → «Aggiungi URI» e incolla esattamente questo indirizzo: `{REDIRECT}` → «Crea».",
      "Copia ID client e segreto client, incollali qui e tocca «Verifica». (Google mostra il segreto una sola volta: altrimenti usa «Aggiungi segreto» sul client.)",
      "Al momento del collegamento Google mostra «Google non ha verificato questa app». È normale per la tua app privata: «Avanzate» → «Vai a pinn.».",
    ],
    test_google_ok: "Google riconosce questo client ✓",
    test_google_uri: "ID client e segreto sono corretti, ma nel client manca l’URI di reindirizzamento: {0}",
    test_google_invalid: "Google non riconosce questo ID client o segreto: copiali di nuovo.",
    test_google_network: "Google non è raggiungibile dal NAS.",
    test_google_missing: "Inserisci ID client e segreto client.",
    t_ai: "IA per le ricette (Google Gemini)",
    i_ai: "Facoltativo. L’IA legge molto meglio le ricette da testo, foto, PDF e link e trova il tuo calendario della raccolta rifiuti. La chiave è gratuita e resta sul NAS: le app non parlano mai direttamente con Google.",
    L_PINN_GEMINI_KEY: "Chiave API Gemini",
    L_PINN_GEMINI_MODELL: "Modello fisso",
    h_model: "Vuoto = automaticamente il modello Flash attuale.",
    g_ai: [
      "Apri [aistudio.google.com/apikey](https://aistudio.google.com/apikey) e accedi con un account Google.",
      "Tocca «Create API key». Se Google chiede un progetto, scegli il progetto «pinn» del passo precedente oppure creane uno nuovo.",
      "Copia la chiave (di solito inizia con `AIza` o `AQ.`), incollala qui e tocca «Verifica».",
      "Da sapere: nel piano gratuito Google può usare i testi delle ricette inviate per migliorare i propri servizi.",
    ],
    test_gemini_ok: "La chiave è valida ✓",
    test_gemini_invalid: "Google rifiuta la chiave: copiala di nuovo.",
    test_gemini_blocked: "La chiave è bloccata per l’API Gemini. Crea una nuova chiave in AI Studio.",
    test_gemini_network: "Google non è raggiungibile dal NAS.",
    test_gemini_missing: "Inserisci la chiave.",
    t_location: "Posizione (Famiglia → posizioni in tempo reale)",
    i_location: "Facoltativo. I telefoni condividono la posizione direttamente in pinn.: qui non c’è nulla da inserire. Il container «traccar» serve solo per i localizzatori GPS con SIM.",
    l_location: [
      "La condivisione della posizione funziona direttamente in pinn. (Famiglia → Posizione). Per continuare a inviarla anche con pinn. chiuso, installa l’app «Traccar Client»: invia direttamente a pinn.",
      "pinn. mostra poi l’indirizzo del server e l’ID del dispositivo di ciascuna persona in Famiglia → ⚙︎ Posizione.",
      "Fuori casa il telefono ha bisogno della VPN del passo «Uso fuori casa».",
      "I localizzatori GPS con SIM (ad es. sul collare di un cane) inviano dalla rete mobile: serve il port forwarding nel router. pinn. mostra le istruzioni quando aggiungi il localizzatore.",
    ],
    appTraccar: "App «Traccar Client»:",
    h_traccar: "Compila solo se hai già creato tu un account in Traccar. Vuoto = pinn. ne crea uno da solo.",
    L_PINN_TRACCAR_EMAIL: "E-mail Traccar",
    L_PINN_TRACCAR_PASSWORT: "Password Traccar",
    test_traccar_ok: "Traccar è in esecuzione ✓",
    test_traccar_unreachable: "Il container «traccar» non è in esecuzione: per i telefoni non serve. Solo per i localizzatori GPS: aggiungi COMPOSE_PROFILES=tracker al file .env.",
    t_ha: "Smart home: Home Assistant",
    i_ha: "Facoltativo. Dove gira il tuo Home Assistant?",
    c_ha_none: "Nessun Home Assistant",
    c_ha_device: "Su un dispositivo separato",
    c_ha_device_d: "ad es. Raspberry Pi o Home Assistant Green.",
    c_ha_vm: "Come macchina virtuale su questo NAS",
    c_ha_vm_d: "Allora pinn. configura una piccola deviazione di rete: altrimenti il NAS non raggiunge la VM.",
    haDeviceInfo: "Qui non c’è nulla da inserire. Ogni famiglia configura il collegamento in pinn. da Impostazioni → Smart home.",
    L_HA_IP: "Indirizzo IP di Home Assistant",
    L_HILFS_IP: "Indirizzo ausiliario libero",
    L_NAS_NETZWERKKARTE: "Interfaccia di rete del NAS",
    h_interface: "«auto» = pinn. riconosce da solo l’interfaccia di rete.",
    g_ha: [
      "IP di Home Assistant: in Home Assistant «Impostazioni» → «Sistema» → «Rete», oppure trova il dispositivo «homeassistant» nella FRITZ!Box in «Rete domestica» → «Rete». Anche lì spunta «assegna sempre lo stesso indirizzo IPv4».",
      "Indirizzo ausiliario: un indirizzo della rete di casa che nessun dispositivo usa e che il router non assegna mai. Nella FRITZ!Box, «Rete domestica» → «Rete» → «Impostazioni di rete» → «Impostazioni IPv4» mostra l’intervallo assegnato dal router (ad es. da .20 a .200). Scegli un indirizzo sopra, ad es. `{SUGGESTION}`.",
      "Tocca «Avanti»: il container «ha-netz» configura la deviazione entro un minuto. «Verifica» mostra se pinn. raggiunge Home Assistant.",
      "Ogni famiglia inserisce il token di accesso di Home Assistant più tardi in pinn., da Impostazioni → Smart home.",
    ],
    haActive: "Deviazione attiva tramite {0} (indirizzo ausiliario {1}) ✓",
    haWaiting: "La deviazione è in attesa delle impostazioni.",
    haError: "Non è stato possibile configurare la deviazione (interfaccia di rete: {0}).",
    test_homeassistant_ok: "Home Assistant è raggiungibile ✓",
    test_homeassistant_unreachable: "Home Assistant non è (ancora) raggiungibile. Dopo «Avanti» attendi fino a un minuto e verifica di nuovo.",
    test_homeassistant_missing: "Inserisci l’indirizzo IP di Home Assistant.",
    t_apps: "App e dispositivi",
    i_apps: "Quasi fatto! Ecco cosa serve ai familiari sui loro telefoni:",
    a_home_t: "pinn. nella schermata Home (per tutti)",
    a_home: [
      "iPhone/iPad: apri {ADDRESS} in Safari → icona di condivisione (quadrato con freccia) → «Aggiungi a Home» → «Aggiungi». Solo così funzionano le notifiche push (iOS 16.4 o successivo).",
      "Android: apri {ADDRESS} in Chrome → ⋮ in alto a destra → «Installa app» o «Aggiungi a schermata Home».",
      "Usa sempre l’indirizzo https, non quello con :8090.",
    ],
    a_vpn: "Per l’uso fuori casa: configurazione al passo «Uso fuori casa»:",
    a_traccar: "Solo per il rilevamento della posizione:",
    a_icloud_t: "Calendario iCloud (iPhone)",
    a_icloud: "Ogni famiglia collega da sola il proprio calendario iCloud in pinn., da Impostazioni → Calendario. Serve una password specifica per l’app: [account.apple.com](https://account.apple.com) → «Accesso e sicurezza» → «Password specifiche per le app» → «+» → nome `pinn.` → inserisci in pinn. la password mostrata (xxxx-xxxx-xxxx-xxxx).",
    a_push_t: "Notifiche push",
    a_push: "Ognuno le attiva in pinn. da Impostazioni → Notifiche → «Attiva su questo dispositivo»; su iPhone solo nell’app dalla schermata Home.",
    t_summary: "Riepilogo",
    i_summary: "Controlla i dettagli. Con «Salva e avvia» pinn. applica tutto e si riavvia brevemente una volta (circa 10–20 secondi).",
    S_ADDRESS: "Indirizzo",
    S_REBIND: "Eccezione DNS rebind",
    S_REMOTE: "Fuori casa",
    S_AI: "IA",
    S_LOCATION: "Posizione",
    L_PINN_PUSH_KONTAKT: "Contatto per i servizi push",
    h_push: "Apple e Google richiedono un indirizzo di contatto (e-mail) per le notifiche push. Vuoto = pinn. usa un indirizzo proprio.",
    L_PINN_CALDAV_HOSTS: "Server CalDAV consentiti",
    h_caldav: "Solo per i tuoi server di calendario (Baïkal, Radicale, Nextcloud …). Separa gli indirizzi con spazi, ad es. dav.example.org. Senza HTTPS solo indirizzi della rete domestica preceduti da http://, ad es. http://192.168.1.20:5232. Vuoto = CalDAV disattivato.",
    restart: "pinn. si sta riavviando …",
    restartOk: "riavviato ✓",
    restartError: "pinn. non risponde. Ricarica tra un minuto o due.",
    checkingHttps: "Verifica HTTPS in corso …",
    checkingAll: "Verifica di tutto in corso …",
    certificateTakes: "Il certificato di sicurezza viene richiesto la prima volta: può volerci 1–2 minuti …",
    httpsOk: "{0} è raggiungibile ✓",
    httpsError: "{0} non risponde ancora. Cause frequenti: la protezione DNS rebind nel router (passo 6), questo dispositivo non è nella rete di casa oppure il certificato impiega ancora un po’. Riprova più tardi con «Verifica di nuovo».",
    httpsOff: "Nessun indirizzo HTTPS configurato (passo DuckDNS).",
    t_finished: "Fatto! 🎉",
    finishedText: "pinn. è configurato. D’ora in poi apri pinn. da questo indirizzo e salvalo su tutti i telefoni (vedi «App e dispositivi»). Poi crea la tua prima famiglia nella gestione famiglie.",
    checkAgain: "Verifica di nuovo",
    toManagement: "Alla gestione famiglie",
  };
  T.pt = {
    title: "Configuração",
    loading: "Carregando a configuração …",
    next: "Avançar",
    back: "Voltar",
    skip: "Pular",
    later: "Mais tarde",
    close: "Fechar",
    check: "Verificar",
    checking: "Verificando …",
    saving: "Salvando …",
    copy: "Copiar",
    copied: "Copiado ✓",
    guide: "Guia passo a passo",
    optional: "opcional",
    advanced: "Avançado",
    show: "Mostrar",
    savedSecret: "salvo: ••••{0}",
    leaveEmpty: "deixe em branco = inalterado",
    fromEnv: "Valor do .env ou do docker-compose.yaml",
    remove: "Remover",
    willBeRemoved: "será removido ao salvar",
    removeQuestion: "Remover este valor salvo?",
    step: "Passo {0} de {1}",
    fieldError: "Verifique “{0}”.",
    error: "Não deu certo.",
    ok: "OK ✓",
    networkError: "Sem conexão com o pinn. – verifique se você está na rede de casa.",
    folderMissing: "A pasta “konfig” não existe no NAS. Use o novo docker-compose.yaml e execute o script pinn-setup.sh (ou “docker compose up -d”). Sem essa pasta, a configuração não consegue salvar nada.",
    folderReadOnly: "A pasta “konfig” é somente leitura – execute o pinn-setup.sh de novo.",
    serverMissing: "Ainda faltam setupwizard.pb.js e pinn-setupwizard.js (pb_hooks) no servidor.",
    detected: "Detectado na barra de endereço: {0}",
    yourAddress: "O seu endereço do pinn.:",
    ph_sub: "ex.: familia-silva",
    L_PORT: "Porta HTTPS",
    h_port: "Só altere se você mudou a porta 8443 no docker-compose.yaml.",
    requiredInfo: "Só os passos do seu endereço são obrigatórios. Você pode pular o resto e voltar quando quiser: Administrador principal → Configuração.",
    serverOk: "O pinn. está em execução e consegue salvar as configurações ✓",
    alreadyDone: "A configuração já foi concluída. Você pode conferir e alterar tudo – no fim, aplique com “Salvar e iniciar”.",
    pleaseChoose: "Escolha uma opção (ou “Pular”).",
    skipRequired: "Sem este passo, HTTPS, notificações push e o app na tela de início não funcionam. Pular mesmo assim?",
    requiredMissing: "Preencha os campos – ou toque em “Pular”.",
    saveAndStart: "Salvar e iniciar",
    new: "novo",
    notSet: "não configurado",
    doneShort: "feito",
    open: "em aberto",
    setUp: "configurado",
    off: "desligado",
    t_language: "Bem-vindo ao pinn. 👋",
    i_language: "Escolha o idioma para a configuração. Depois ele também vale para o pinn. neste aparelho – cada perfil poderá escolher o seu próprio idioma mais tarde.",
    t_start: "O que você precisa",
    i_start: "Em cerca de 20–30 minutos o pinn. estará totalmente configurado. Cada passo é salvo quando você toca em “Avançar” – assim você pode parar a qualquer momento e continuar de onde parou.",
    l_start: [
      "Acesso ao seu roteador (numa FRITZ!Box: a senha na parte de baixo do aparelho ou a sua própria)",
      "este aparelho na rede de casa (Wi-Fi) – um computador é o mais fácil, mas um celular também serve",
      "uma conta do Google, GitHub ou Reddit para o serviço gratuito DuckDNS",
      "opcional: uma conta do Google para os calendários do Android e a IA",
    ],
    t_address: "Como você quer abrir o pinn.?",
    i_address: "Para notificações push, o app na tela de início e o Google, o pinn. precisa de um endereço com https://.",
    c_dd: "Endereço gratuito com DuckDNS", c_dd_d: "Recomendado se você ainda não tem um endereço próprio. Os próximos passos orientam você.",
    c_own: "Já tenho meu próprio endereço", c_own_d: "Com seu próprio domínio e HTTPS, por exemplo com Caddy, Nginx Proxy Manager, Traefik ou Cloudflare. Nesse caso você não precisa do DuckDNS.",
    h_own: "Exatamente como você abre o pinn. no navegador, com https:// e a porta, se necessário.",
    ownError: "{0} não responde neste dispositivo. Verifique se o seu proxy encaminha para http://<NAS-IP>:8090 e se o certificado é válido.",
    c_own_remote: "Não preciso, meu endereço também funciona fora de casa",

    t_network: "Rede doméstica: endereço do NAS",
    i_network: "O pinn. precisa saber em qual endereço o seu NAS está na rede de casa. Para que esse endereço nunca mude, o roteador o reserva de forma permanente.",
    L_NAS_IP: "Endereço IP do NAS",
    g_network: [
      "Olhe a barra de endereço do navegador: se aparecer algo como `http://192.168.178.20:8090`, o número antes dos dois pontos já é o endereço IP do NAS.",
      "Caso contrário, confira na FRITZ!Box: abra [fritz.box](http://fritz.box) no navegador e entre com a senha da FRITZ!Box.",
      "À esquerda, abra “Rede doméstica” → “Rede” → aba “Conexões de rede”.",
      "Procure o seu NAS na lista (geralmente “UGREEN…” ou “DXP…”) e toque no lápis (editar) à direita.",
      "Anote o endereço IPv4 e marque “Sempre atribuir o mesmo endereço IPv4 a este dispositivo de rede” → “Aplicar”.",
      "Outros roteadores: procure “Rede doméstica”, “LAN” ou “DHCP” – geralmente se chama “reservar endereço” ou “IP estático”. No app da UGREEN, o endereço fica em Painel de controle → Rede.",
    ],
    t_duckdns: "O seu endereço com HTTPS (DuckDNS)",
    i_duckdns: "O DuckDNS é um serviço gratuito que dá ao pinn. um endereço fixo com certificado de segurança. O pinn. precisa dele para notificações push, para o app na tela de início e para o login com o Google. Não é preciso redirecionar portas – o pinn. continua invisível de fora.",
    L_DUCKDNS_SUBDOMAIN: "Subdomínio (o nome que quiser)",
    L_DUCKDNS_TOKEN: "Token do DuckDNS",
    L_PINN_ADRESSE: "Endereço do pinn.",
    g_duckdns: [
      "Abra [duckdns.org](https://www.duckdns.org).",
      "No canto superior direito, entre com uma das contas oferecidas (por exemplo, Google, GitHub ou Reddit) – o DuckDNS não tem senha própria.",
      "Digite um nome no campo “sub domain”, por exemplo `familia-silva` (só letras minúsculas, números e hifens) e toque em “add domain”. Se o nome já estiver em uso, tente outro.",
      "No topo da página você verá o seu “token” – uma sequência longa com hifens. Selecione e copie.",
      "Cole aqui o subdomínio e o token e toque em “Verificar”. O pinn. registra sozinho o endereço do seu NAS no DuckDNS – você não precisa mexer no campo “current ip” do site.",
      "O token é como uma senha – não o compartilhe. Se isso aconteceu, toque em “recreate token” em duckdns.org e informe aqui o novo token.",
    ],
    test_duckdns_ok: "O DuckDNS aceitou o endereço ✓ – {0} agora aponta para o seu NAS ({1}).",
    test_duckdns_rejected: "O DuckDNS recusou. Verifique o subdomínio e o token – o subdomínio precisa existir na sua conta do DuckDNS.",
    test_duckdns_network: "Não é possível acessar duckdns.org a partir do NAS. O NAS tem acesso à internet?",
    test_duckdns_missing: "Informe o subdomínio e o token.",
    test_duckdns_invalid: "O subdomínio ou o token não parecem corretos.",
    test_duckdns_ip_missing: "Informe primeiro o endereço IP do NAS na etapa “Rede doméstica”.",
    t_rebind: "Roteador: proteção contra DNS rebind",
    i_rebind: "O seu endereço do pinn. aponta para um aparelho da rede de casa. Muitos roteadores – inclusive a FRITZ!Box – bloqueiam isso por proteção. Aí o pinn. não abre pelo endereço. Uma exceção justamente para esse endereço resolve:",
    g_rebind: [
      "Abra [fritz.box](http://fritz.box) e entre.",
      "“Rede doméstica” → “Rede” → aba “Configurações de rede”.",
      "Role até o fim e expanda “configurações adicionais”.",
      "Na seção “Proteção contra DNS Rebind”, digite esta linha em “Exceções de nome de host”: `{SUB}.duckdns.org`",
      "Toque em “Aplicar” e – se a FRITZ!Box pedir – confirme no aparelho.",
      "Outros roteadores: procure “DNS rebind” nas configurações e informe o mesmo endereço como exceção. Se não houver essa opção, geralmente não há nada a fazer.",
    ],
    rebindDone: "Pronto – a exceção foi adicionada",
    t_remote: "Uso fora de casa (VPN)",
    i_remote: "O pinn. propositalmente não fica aberto para a internet. Fora de casa, o celular se conecta com segurança à sua casa por VPN – como se você estivesse no seu Wi-Fi. Como você quer fazer isso?",
    c_wg: "FRITZ!Box com WireGuard",
    c_wg_d: "Recomendado se você tem uma FRITZ!Box com FRITZ!OS 7.50 ou superior. Gratuito, sem precisar de outra conta.",
    c_ts: "Tailscale",
    c_ts_d: "Para outros roteadores – ou se o WireGuard não funcionar (por exemplo, em conexões DS-Lite). Requer uma conta gratuita em tailscale.com.",
    c_none: "Só em casa",
    c_none_d: "Use o pinn. só no Wi-Fi de casa. Dá para adicionar a qualquer momento.",
    L_TS_AUTHKEY: "Chave do Tailscale (auth key)",
    g_wireguard: [
      "Abra [fritz.box](http://fritz.box) e entre. Em “Sistema” → “Atualização” deve constar FRITZ!OS 7.50 ou superior (se não, atualize ali).",
      "“Internet” → “Liberações” → aba “VPN (WireGuard)” → “Adicionar conexão”.",
      "Escolha “Configuração simplificada (recomendada)” → “Avançar”. Quando perguntar se um único aparelho deve ser conectado, escolha “Sim”.",
      "Digite um nome para o celular (por exemplo, `Celular da Ana`) → “Concluir”. Se a FRITZ!Box pedir confirmação: aperte um botão no aparelho ou confirme no celular.",
      "Se a FRITZ!Box pedir uma conta MyFRITZ!, crie-a gratuitamente – é assim que o celular encontra a sua box fora de casa.",
      "Aparece um código QR. Instale o app “WireGuard” no celular: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "No app WireGuard, toque em “+” → “Ler de código QR” (iPhone: “Criar a partir de código QR”) → escaneie o código na tela → dê um nome → permita adicionar a configuração de VPN.",
      "Teste: desligue o Wi-Fi do celular, ative o WireGuard e abra {ADDRESS}.",
      "Repita os passos a partir de “Adicionar conexão” para cada outro celular – cada aparelho tem a sua própria conexão.",
    ],
    wgOnlyPinnTitle: "Permitir só o pinn. (por exemplo, para parentes)",
    wgOnlyPinn: "Se um aparelho deve alcançar só o pinn. pela VPN e não toda a rede de casa: no app WireGuard, toque na conexão → “Editar” → em “IPs permitidos” substitua tudo por `{NAS_IP}/32, {ROUTER_IP}/32` → “Salvar”. O segundo endereço é o roteador (para resolução de nomes). Atenção: a restrição vale nesse aparelho.",
    wgDsLite: "Não funciona fora de casa? Algumas conexões (DS-Lite, comuns em cabo e fibra) não têm endereço IPv4 próprio – nesse caso o WireGuard só funciona se o celular tiver IPv6 fora de casa. Use o Tailscale nesse caso.",
    g_tailscale: [
      "Abra [login.tailscale.com](https://login.tailscale.com/start) e crie uma conta gratuita (por exemplo, entrando com Google, Microsoft ou Apple).",
      "No console de administração: “Settings” no topo → “Keys” à esquerda → “Generate auth key…”.",
      "Mantenha o padrão → “Generate key” → copie a chave (começa com `tskey-auth-`) e cole acima.",
      "Toque em “Avançar”. O contêiner “tailscale” no NAS a usa para entrar em até um minuto.",
      "De volta ao console de administração do Tailscale: aba “Machines” → no aparelho “pinn”, toque em “…” → “Edit route settings…” → marque `{NAS_IP}/32` → “Save”.",
      "Ainda em “pinn”, em “…” → escolha “Disable key expiry” – senão o NAS precisa entrar de novo a cada 180 dias.",
      "Instale o app “Tailscale” em cada celular ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) e entre com a mesma conta. Convide parentes em “Users” no console de administração.",
      "Teste: desligue o Wi-Fi do celular, conecte o Tailscale e abra {ADDRESS}.",
    ],
    noRemote: "Sem problema – o pinn. funciona então no Wi-Fi de casa. Você pode adicionar o acesso remoto a qualquer momento em Administrador principal → Configuração.",
    t_google: "Google: calendários e contatos do Android",
    i_google: "Opcional. Necessário se você quiser ver no pinn. calendários do Google (Android) ou aniversários dos contatos do Google. É configurado uma vez para todo o servidor – depois cada pessoa entra no pinn. com a própria conta do Google. Para iPhone/iCloud não há nada a fazer aqui.",
    googleNeedsHttps: "O Google exige o endereço HTTPS da etapa “DuckDNS”.",
    L_REDIRECT: "URI de redirecionamento (para o Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "ID do cliente",
    L_PINN_GOOGLE_CLIENT_SECRET: "Chave secreta do cliente",
    g_google: [
      "Abra [console.cloud.google.com](https://console.cloud.google.com) e entre com uma conta do Google (na primeira vez, aceite os termos de uso).",
      "Toque no seletor de projeto no topo → “Novo projeto” → nome `pinn` → “Criar”. Depois selecione o projeto “pinn” no topo.",
      "Ative três APIs – abra cada uma e toque em “Ativar”: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Abra a [Google Auth Platform](https://console.cloud.google.com/auth/overview) → “Começar”: nome do app `pinn.`, e-mail de suporte = o seu endereço → público “Externo” → e-mail de contato → concorde → “Criar”.",
      "À esquerda, “Público” → “Publicar app” → confirme. Importante: no status “Testing”, toda conexão com o Google expira após 7 dias.",
      "À esquerda, “Clientes” → “Criar cliente” → tipo de aplicativo “Aplicativo da Web”, nome `pinn.`.",
      "Em “URIs de redirecionamento autorizados” → “Adicionar URI” e cole exatamente este endereço: `{REDIRECT}` → “Criar”.",
      "Copie o ID do cliente e a chave secreta, cole aqui e toque em “Verificar”. (O Google mostra a chave secreta só uma vez – senão, use “Adicionar chave secreta” no cliente.)",
      "Ao conectar mais tarde, o Google mostra “O Google não verificou este app”. Isso é normal para o seu app particular: “Avançado” → “Acessar pinn.”.",
    ],
    test_google_ok: "O Google reconhece este cliente ✓",
    test_google_uri: "O ID do cliente e a chave secreta estão corretos, mas o URI de redirecionamento não consta no cliente: {0}",
    test_google_invalid: "O Google não reconhece este ID do cliente ou esta chave secreta – copie de novo.",
    test_google_network: "Não é possível acessar o Google a partir do NAS.",
    test_google_missing: "Informe o ID do cliente e a chave secreta do cliente.",
    t_ai: "IA para receitas (Google Gemini)",
    i_ai: "Opcional. A IA lê muito melhor receitas a partir de texto, fotos, PDFs e links e encontra o seu calendário de coleta de lixo. A chave é gratuita e fica no NAS – os apps nunca falam diretamente com o Google.",
    L_PINN_GEMINI_KEY: "Chave de API do Gemini",
    L_PINN_GEMINI_MODELL: "Modelo fixo",
    h_model: "Vazio = automaticamente o modelo Flash atual.",
    g_ai: [
      "Abra [aistudio.google.com/apikey](https://aistudio.google.com/apikey) e entre com uma conta do Google.",
      "Toque em “Create API key”. Se o Google pedir um projeto, escolha o projeto “pinn” da etapa anterior ou crie um novo.",
      "Copie a chave (geralmente começa com `AIza` ou `AQ.`), cole aqui e toque em “Verificar”.",
      "Bom saber: no plano gratuito, o Google pode usar os textos de receitas enviados para melhorar seus serviços.",
    ],
    test_gemini_ok: "A chave é válida ✓",
    test_gemini_invalid: "O Google rejeita a chave – copie de novo.",
    test_gemini_blocked: "A chave está bloqueada para a API do Gemini. Crie uma nova chave no AI Studio.",
    test_gemini_network: "Não é possível acessar o Google a partir do NAS.",
    test_gemini_missing: "Informe a chave.",
    t_location: "Localização (Família → localizações ao vivo)",
    i_location: "Opcional. Os celulares compartilham a localização diretamente no pinn. – não há nada para informar aqui. O contêiner “traccar” só é necessário para rastreadores GPS com chip SIM.",
    l_location: [
      "O compartilhamento de localização funciona direto no pinn. (Família → Localização). Para continuar enviando com o pinn. fechado, instale o app “Traccar Client” – ele envia direto para o pinn.",
      "Depois, o pinn. mostra o endereço do servidor e o ID do dispositivo de cada pessoa em Família → ⚙︎ Localização.",
      "Fora de casa, o celular precisa da VPN da etapa “Uso fora de casa”.",
      "Rastreadores GPS com chip SIM (por exemplo, na coleira de um cachorro) enviam pela rede móvel – isso exige redirecionamento de portas no roteador. O pinn. mostra as instruções ao adicionar o rastreador.",
    ],
    appTraccar: "App “Traccar Client”:",
    h_traccar: "Preencha só se você mesmo já criou uma conta no Traccar. Vazio = o pinn. cria uma sozinho.",
    L_PINN_TRACCAR_EMAIL: "E-mail do Traccar",
    L_PINN_TRACCAR_PASSWORT: "Senha do Traccar",
    test_traccar_ok: "O Traccar está em execução ✓",
    test_traccar_unreachable: "O contêiner “traccar” não está em execução – não é necessário para celulares. Só para rastreadores GPS: adicione COMPOSE_PROFILES=tracker ao arquivo .env.",
    t_ha: "Casa inteligente: Home Assistant",
    i_ha: "Opcional. Onde o seu Home Assistant está rodando?",
    c_ha_none: "Sem Home Assistant",
    c_ha_device: "Em um aparelho separado",
    c_ha_device_d: "por exemplo, Raspberry Pi ou Home Assistant Green.",
    c_ha_vm: "Como máquina virtual neste NAS",
    c_ha_vm_d: "Aí o pinn. configura um pequeno desvio de rede – senão o NAS não alcança a VM.",
    haDeviceInfo: "Não há nada para informar aqui. Cada família configura a conexão no pinn. em Ajustes → Casa inteligente.",
    L_HA_IP: "Endereço IP do Home Assistant",
    L_HILFS_IP: "Endereço auxiliar livre",
    L_NAS_NETZWERKKARTE: "Interface de rede do NAS",
    h_interface: "“auto” = o pinn. detecta sozinho a interface de rede.",
    g_ha: [
      "IP do Home Assistant: no Home Assistant, “Configurações” → “Sistema” → “Rede” – ou encontre o aparelho “homeassistant” na FRITZ!Box em “Rede doméstica” → “Rede”. Lá também marque “sempre atribuir o mesmo endereço IPv4”.",
      "Endereço auxiliar: um endereço da sua rede de casa que nenhum aparelho usa e que o roteador nunca distribui. Na FRITZ!Box, “Rede doméstica” → “Rede” → “Configurações de rede” → “Configurações de IPv4” mostra a faixa distribuída pelo roteador (por exemplo, de .20 a .200). Escolha um endereço acima dela, por exemplo `{SUGGESTION}`.",
      "Toque em “Avançar” – o contêiner “ha-netz” configura o desvio em até um minuto. “Verificar” mostra se o pinn. alcança o Home Assistant.",
      "Cada família informa o token de acesso do Home Assistant mais tarde no pinn., em Ajustes → Casa inteligente.",
    ],
    haActive: "Desvio ativo via {0} (endereço auxiliar {1}) ✓",
    haWaiting: "O desvio está aguardando as configurações.",
    haError: "Não foi possível configurar o desvio (interface de rede: {0}).",
    test_homeassistant_ok: "O Home Assistant está acessível ✓",
    test_homeassistant_unreachable: "O Home Assistant (ainda) não está acessível. Depois de “Avançar”, espere até um minuto e verifique de novo.",
    test_homeassistant_missing: "Informe o endereço IP do Home Assistant.",
    t_apps: "Apps e aparelhos",
    i_apps: "Quase pronto! Isto é o que os membros da família precisam nos celulares:",
    a_home_t: "pinn. na tela de início (para todos)",
    a_home: [
      "iPhone/iPad: abra {ADDRESS} no Safari → ícone de compartilhar (quadrado com seta) → “Adicionar à Tela de Início” → “Adicionar”. Só assim as notificações push funcionam (iOS 16.4 ou superior).",
      "Android: abra {ADDRESS} no Chrome → ⋮ no canto superior direito → “Instalar app” ou “Adicionar à tela inicial”.",
      "Use sempre o endereço https – não o endereço com :8090.",
    ],
    a_vpn: "Para uso fora de casa – configuração na etapa “Uso fora de casa”:",
    a_traccar: "Só para o rastreamento de localização:",
    a_icloud_t: "Calendário do iCloud (iPhone)",
    a_icloud: "Cada família conecta sozinha o seu calendário do iCloud no pinn., em Ajustes → Calendário. Isso exige uma senha específica de app: [account.apple.com](https://account.apple.com) → “Login e Segurança” → “Senhas Específicas de App” → “+” → nome `pinn.` → informe no pinn. a senha exibida (xxxx-xxxx-xxxx-xxxx).",
    a_push_t: "Notificações push",
    a_push: "Cada pessoa as ativa no pinn. em Ajustes → Notificações → “Ativar neste aparelho” – no iPhone, só no app da tela de início.",
    t_summary: "Resumo",
    i_summary: "Confira os detalhes. Com “Salvar e iniciar”, o pinn. aplica tudo e reinicia brevemente uma vez (cerca de 10–20 segundos).",
    S_ADDRESS: "Endereço",
    S_REBIND: "Exceção de DNS rebind",
    S_REMOTE: "Fora de casa",
    S_AI: "IA",
    S_LOCATION: "Localização",
    L_PINN_PUSH_KONTAKT: "Contato para os serviços de push",
    h_push: "A Apple e o Google exigem um endereço de contato (e-mail) para notificações push. Vazio = o pinn. usa um endereço próprio.",
    L_PINN_CALDAV_HOSTS: "Servidores CalDAV permitidos",
    h_caldav: "Só para os teus próprios servidores de calendário (Baïkal, Radicale, Nextcloud …). Separa os endereços com espaços, p. ex. dav.example.org. Sem HTTPS, só endereços da rede doméstica com http:// à frente, p. ex. http://192.168.1.20:5232. Vazio = CalDAV desligado.",
    restart: "O pinn. está reiniciando …",
    restartOk: "reiniciado ✓",
    restartError: "O pinn. não está respondendo. Recarregue em um ou dois minutos.",
    checkingHttps: "Verificando HTTPS …",
    checkingAll: "Verificando tudo …",
    certificateTakes: "O certificado de segurança é obtido na primeira vez – isso pode levar 1–2 minutos …",
    httpsOk: "{0} está acessível ✓",
    httpsError: "{0} ainda não responde. Causas comuns: a proteção contra DNS rebind no roteador (passo 6), este aparelho não está na rede de casa ou o certificado precisa de mais um tempinho. Teste depois com “Verificar de novo”.",
    httpsOff: "Nenhum endereço HTTPS configurado (etapa DuckDNS).",
    t_finished: "Pronto! 🎉",
    finishedText: "O pinn. está configurado. A partir de agora, abra o pinn. por este endereço e salve-o em todos os celulares (veja “Apps e aparelhos”). Em seguida, crie a sua primeira família no gerenciamento de famílias.",
    checkAgain: "Verificar de novo",
    toManagement: "Ir para o gerenciamento de famílias",
  };
  T.zh = {
    title: "设置向导",
    loading: "正在加载设置向导 …",
    next: "下一步",
    back: "返回",
    skip: "跳过",
    later: "稍后",
    close: "关闭",
    check: "检查",
    checking: "正在检查 …",
    saving: "正在保存 …",
    copy: "复制",
    copied: "已复制 ✓",
    guide: "分步指南",
    optional: "可选",
    advanced: "高级",
    show: "显示",
    savedSecret: "已保存：••••{0}",
    leaveEmpty: "留空 = 不变",
    fromEnv: "来自 .env 或 docker-compose.yaml 的值",
    remove: "移除",
    willBeRemoved: "保存时会被移除",
    removeQuestion: "要移除这个已保存的值吗？",
    step: "第 {0} 步，共 {1} 步",
    fieldError: "请检查“{0}”。",
    error: "没成功。",
    ok: "没问题 ✓",
    networkError: "没有连接到 pinn.——请确认你在家庭网络中。",
    folderMissing: "NAS 上缺少“konfig”文件夹。请使用新的 docker-compose.yaml 并运行脚本 pinn-setup.sh（或“docker compose up -d”）。没有这个文件夹，设置向导无法保存任何内容。",
    folderReadOnly: "“konfig”文件夹是只读的——请再次运行 pinn-setup.sh。",
    serverMissing: "服务器上仍缺少 setupwizard.pb.js 和 pinn-setupwizard.js（pb_hooks）。",
    detected: "从地址栏识别到：{0}",
    yourAddress: "你的 pinn. 地址：",
    ph_sub: "例如 wang-family",
    L_PORT: "HTTPS 端口",
    h_port: "只有在你修改了 docker-compose.yaml 中的 8443 端口时才需要更改。",
    requiredInfo: "只有与你的地址相关的步骤是必填的。其他都可以跳过，之后随时补上：主管理员 → 设置向导。",
    serverOk: "pinn. 正在运行，可以保存设置 ✓",
    alreadyDone: "设置已经完成。你可以检查和更改一切——最后用“保存并启动”来应用。",
    pleaseChoose: "请选择一个选项（或点“跳过”）。",
    skipRequired: "没有这一步，HTTPS、推送通知和主屏幕上的应用都无法使用。仍要跳过吗？",
    requiredMissing: "请填写这些字段——或点按“跳过”。",
    saveAndStart: "保存并启动",
    new: "新",
    notSet: "未设置",
    doneShort: "已完成",
    open: "未完成",
    setUp: "已设置",
    off: "关闭",
    t_language: "欢迎使用 pinn. 👋",
    i_language: "请选择设置向导使用的语言。之后它也会用于此设备上的 pinn.——每个个人资料以后都可以选择自己的语言。",
    t_start: "你需要准备什么",
    i_start: "大约 20–30 分钟就能完成 pinn. 的全部设置。每一步在你点按“下一步”时都会被保存——所以你可以随时中断，之后从同一处继续。",
    l_start: [
      "能够登录你的路由器（FRITZ!Box：设备底部的密码或你自己设置的密码）",
      "此设备已连接到家庭网络（Wi-Fi）——用电脑最方便，手机也可以",
      "一个 Google、GitHub 或 Reddit 账号，用于免费的 DuckDNS 服务",
      "可选：一个 Google 账号，用于 Android 日历和 AI",
    ],
    t_address: "你想如何打开 pinn.？",
    i_address: "推送通知、主屏幕应用和 Google 都需要 pinn. 有一个 https:// 地址。",
    c_dd: "通过 DuckDNS 获取免费地址", c_dd_d: "如果你还没有自己的地址，推荐选这个。接下来的步骤会一步步带你完成。",
    c_own: "我已经有自己的地址", c_own_d: "使用你自己的域名和 HTTPS，例如通过 Caddy、Nginx Proxy Manager、Traefik 或 Cloudflare。这样就不需要 DuckDNS。",
    h_own: "与你在浏览器中打开 pinn. 的地址完全一致，包含 https://，必要时加上端口。",
    ownError: "{0} 在此设备上没有响应。请检查代理是否转发到 http://<NAS-IP>:8090，以及证书是否有效。",
    c_own_remote: "不需要，我的地址在外面也能用",

    t_network: "家庭网络：NAS 的地址",
    i_network: "pinn. 需要知道你的 NAS 在家庭网络中的地址。为了让这个地址永远不变，路由器会把它固定下来。",
    L_NAS_IP: "NAS 的 IP 地址",
    g_network: [
      "看一下浏览器的地址栏：如果显示类似 `http://192.168.178.20:8090`，冒号前面的数字就是 NAS 的 IP 地址。",
      "否则请在 FRITZ!Box 中查看：在浏览器中打开 [fritz.box](http://fritz.box)，用 FRITZ!Box 的密码登录。",
      "在左侧打开“家庭网络”→“网络”→选项卡“网络连接”。",
      "在列表中找到你的 NAS（通常是“UGREEN…”或“DXP…”），点按右侧的铅笔（编辑）。",
      "记下 IPv4 地址，并勾选“始终为此网络设备分配相同的 IPv4 地址”→“应用”。",
      "其他路由器：查找“家庭网络”“LAN”或“DHCP”——通常叫“预留地址”或“静态 IP”。在 UGREEN 应用中，地址位于“控制面板 → 网络”。",
    ],
    t_duckdns: "你的 HTTPS 地址（DuckDNS）",
    i_duckdns: "DuckDNS 是一项免费服务，它为 pinn. 提供固定地址和安全证书。pinn. 需要它来实现推送通知、主屏幕应用和 Google 登录。不需要端口转发——pinn. 从外部仍然是不可见的。",
    L_DUCKDNS_SUBDOMAIN: "子域名（任意名称）",
    L_DUCKDNS_TOKEN: "DuckDNS 令牌",
    L_PINN_ADRESSE: "pinn. 地址",
    g_duckdns: [
      "打开 [duckdns.org](https://www.duckdns.org)。",
      "在右上角用提供的账号之一登录（例如 Google、GitHub 或 Reddit）——DuckDNS 没有自己的密码。",
      "在“sub domain”字段中输入一个名称，例如 `wang-family`（只能用小写字母、数字和连字符），然后点按“add domain”。如果名称已被占用，换一个试试。",
      "页面顶部会显示你的“token”——一长串带连字符的字符。选中并复制它。",
      "把子域名和令牌粘贴到这里，然后点按“检查”。pinn. 会自己把你的 NAS 地址注册到 DuckDNS——你不需要修改网站上的“current ip”字段。",
      "令牌就像密码——不要分享。如果已经泄露，请在 duckdns.org 上点按“recreate token”，并在这里输入新的令牌。",
    ],
    test_duckdns_ok: "DuckDNS 已接受该地址 ✓——{0} 现在指向你的 NAS（{1}）。",
    test_duckdns_rejected: "DuckDNS 拒绝了。请检查子域名和令牌——该子域名必须存在于你的 DuckDNS 账号中。",
    test_duckdns_network: "NAS 无法访问 duckdns.org。NAS 能上网吗？",
    test_duckdns_missing: "请输入子域名和令牌。",
    test_duckdns_invalid: "子域名或令牌看起来不对。",
    test_duckdns_ip_missing: "请先在“家庭网络”步骤中输入 NAS 的 IP 地址。",
    t_rebind: "路由器：DNS 重绑定保护",
    i_rebind: "你的 pinn. 地址指向家庭网络中的一台设备。许多路由器——包括 FRITZ!Box——出于保护会阻止这种情况，这样 pinn. 就无法通过该地址打开。为这个地址单独设置例外即可解决：",
    g_rebind: [
      "打开 [fritz.box](http://fritz.box) 并登录。",
      "“家庭网络”→“网络”→选项卡“网络设置”。",
      "滚动到最底部，展开“其他设置”。",
      "在“DNS 重绑定保护”部分，在“主机名例外”中输入这一行：`{SUB}.duckdns.org`",
      "点按“应用”，如果 FRITZ!Box 要求，请在设备上确认。",
      "其他路由器：在设置中查找“DNS rebind”，并把同一地址作为例外输入。如果没有这样的设置，通常什么都不用做。",
    ],
    rebindDone: "完成——例外已添加",
    t_remote: "外出使用（VPN）",
    i_remote: "pinn. 有意不对互联网开放。外出时，手机通过 VPN 安全地连接回家——就像你在自己的 Wi-Fi 里一样。你想怎么做？",
    c_wg: "FRITZ!Box 搭配 WireGuard",
    c_wg_d: "如果你有运行 FRITZ!OS 7.50 或更高版本的 FRITZ!Box，推荐使用。免费，不需要额外账号。",
    c_ts: "Tailscale",
    c_ts_d: "适用于其他路由器——或 WireGuard 无法使用时（例如 DS-Lite 线路）。需要在 tailscale.com 注册一个免费账号。",
    c_none: "仅在家使用",
    c_none_d: "只在家里的 Wi-Fi 中使用 pinn.。随时可以补充设置。",
    L_TS_AUTHKEY: "Tailscale 密钥（auth key）",
    g_wireguard: [
      "打开 [fritz.box](http://fritz.box) 并登录。在“系统”→“更新”中必须是 FRITZ!OS 7.50 或更高版本（否则请在那里更新）。",
      "“互联网”→“授权访问”→选项卡“VPN（WireGuard）”→“添加连接”。",
      "选择“简化设置（推荐）”→“下一步”。当询问是否连接单个设备时，选择“是”。",
      "为手机输入一个名称（例如 `安娜的手机`）→“完成”。如果 FRITZ!Box 要求确认：按一下设备上的按钮，或在手机上确认。",
      "如果 FRITZ!Box 要求 MyFRITZ! 账号：免费注册一个——手机外出时就靠它找到你的路由器。",
      "屏幕上会出现一个二维码。在手机上安装“WireGuard”应用：[iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android)。",
      "在 WireGuard 应用中点按“+”→“扫描二维码”（iPhone：“从二维码创建”）→扫描屏幕上的二维码→起个名字→允许添加 VPN 配置。",
      "测试：关闭手机的 Wi-Fi，打开 WireGuard，然后访问 {ADDRESS}。",
      "对其他每部手机，从“添加连接”开始重复这些步骤——每台设备都有自己的连接。",
    ],
    wgOnlyPinnTitle: "仅允许访问 pinn.（例如给亲戚）",
    wgOnlyPinn: "如果某台设备通过 VPN 只应访问 pinn.，而不是整个家庭网络：在 WireGuard 应用中点按该连接→“编辑”→在“允许的 IP”中把全部内容替换为 `{NAS_IP}/32, {ROUTER_IP}/32`→“保存”。第二个地址是路由器（用于域名解析）。注意：该限制只在这台设备上生效。",
    wgDsLite: "外出时无法使用？有些线路（DS-Lite，常见于有线和光纤）没有自己的 IPv4 地址——这时只有手机在外面有 IPv6，WireGuard 才能工作。这种情况请使用 Tailscale。",
    g_tailscale: [
      "打开 [login.tailscale.com](https://login.tailscale.com/start) 并创建一个免费账号（例如用 Google、Microsoft 或 Apple 登录）。",
      "在管理控制台中：顶部“Settings”→左侧“Keys”→“Generate auth key…”。",
      "保持默认设置→“Generate key”→复制密钥（以 `tskey-auth-` 开头）并粘贴到上面。",
      "点按“下一步”。NAS 上的“tailscale”容器会用它在一分钟内登录。",
      "回到 Tailscale 管理控制台：选项卡“Machines”→在设备“pinn”上点按“…”→“Edit route settings…”→勾选 `{NAS_IP}/32`→“Save”。",
      "同样在“pinn”上，点“…”→选择“Disable key expiry”——否则 NAS 每 180 天需要重新登录。",
      "在每部手机上安装“Tailscale”应用（[iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)），并用同一个账号登录。在管理控制台的“Users”中邀请亲戚。",
      "测试：关闭手机的 Wi-Fi，连接 Tailscale，然后访问 {ADDRESS}。",
    ],
    noRemote: "没问题——这样 pinn. 在家里的 Wi-Fi 中就能使用。你随时可以在“主管理员 → 设置向导”中补充远程访问。",
    t_google: "Google：Android 日历与联系人",
    i_google: "可选。如果你想在 pinn. 中查看 Google 日历（Android）或 Google 联系人的生日，就需要它。整个服务器只需设置一次——之后每个人用自己的 Google 账号登录 pinn.。iPhone/iCloud 在这里不需要做任何事。",
    googleNeedsHttps: "Google 需要“DuckDNS”步骤中的 HTTPS 地址。",
    L_REDIRECT: "重定向 URI（用于 Google Cloud Console）",
    L_PINN_GOOGLE_CLIENT_ID: "客户端 ID",
    L_PINN_GOOGLE_CLIENT_SECRET: "客户端密钥",
    g_google: [
      "打开 [console.cloud.google.com](https://console.cloud.google.com) 并用 Google 账号登录（第一次请接受服务条款）。",
      "点按顶部的项目选择器→“新建项目”→名称 `pinn`→“创建”。然后在顶部选择项目“pinn”。",
      "启用三个 API——逐个打开并点按“启用”：[Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com)。",
      "打开 [Google Auth Platform](https://console.cloud.google.com/auth/overview)→“开始”：应用名称 `pinn.`，支持电子邮件 = 你的邮箱→受众“外部”→联系邮箱→同意→“创建”。",
      "在左侧“受众”→“发布应用”→确认。重要：处于“Testing”状态时，每个 Google 连接 7 天后就会失效。",
      "在左侧“客户端”→“创建客户端”→应用类型“Web 应用”，名称 `pinn.`。",
      "在“已获授权的重定向 URI”下→“添加 URI”，并原样粘贴这个地址：`{REDIRECT}`→“创建”。",
      "复制客户端 ID 和客户端密钥，粘贴到这里并点按“检查”。（Google 只显示一次密钥——否则请在客户端上使用“添加密钥”。）",
      "之后连接时，Google 会显示“Google 尚未验证此应用”。这对你的私人应用来说是正常的：“高级”→“前往 pinn.”。",
    ],
    test_google_ok: "Google 认得这个客户端 ✓",
    test_google_uri: "客户端 ID 和密钥是对的，但客户端中缺少重定向 URI：{0}",
    test_google_invalid: "Google 不认识这个客户端 ID 或密钥——请重新复制。",
    test_google_network: "NAS 无法访问 Google。",
    test_google_missing: "请输入客户端 ID 和客户端密钥。",
    t_ai: "食谱 AI（Google Gemini）",
    i_ai: "可选。AI 能更好地从文本、照片、PDF 和链接中读取食谱，还能找到你的垃圾回收日历。密钥是免费的，并保存在 NAS 上——这些应用从不直接与 Google 通信。",
    L_PINN_GEMINI_KEY: "Gemini API 密钥",
    L_PINN_GEMINI_MODELL: "固定模型",
    h_model: "留空 = 自动使用当前的 Flash 模型。",
    g_ai: [
      "打开 [aistudio.google.com/apikey](https://aistudio.google.com/apikey) 并用 Google 账号登录。",
      "点按“Create API key”。如果 Google 要求选择项目，请选择上一步的项目“pinn”或新建一个。",
      "复制密钥（通常以 `AIza` 或 `AQ.` 开头），粘贴到这里并点按“检查”。",
      "提示：在免费套餐中，Google 可能会使用提交的食谱文本来改进其服务。",
    ],
    test_gemini_ok: "密钥有效 ✓",
    test_gemini_invalid: "Google 拒绝了这个密钥——请重新复制。",
    test_gemini_blocked: "该密钥已被 Gemini API 封锁。请在 AI Studio 中创建新密钥。",
    test_gemini_network: "NAS 无法访问 Google。",
    test_gemini_missing: "请输入密钥。",
    t_location: "定位（家庭 → 实时位置）",
    i_location: "可选。手机直接在 pinn. 中共享位置——这里不需要输入任何内容。“traccar”容器只有带 SIM 卡的 GPS 追踪器才需要。",
    l_location: [
      "位置共享直接在 pinn. 中就能用（家庭 → 位置）。要在 pinn. 关闭时也继续发送，请安装“Traccar Client”应用——它会直接发送给 pinn.。",
      "之后 pinn. 会在“家庭 → ⚙︎ 位置”中显示每个人的服务器地址和设备 ID。",
      "外出时，手机需要“外出使用”步骤中的 VPN。",
      "带 SIM 卡的 GPS 追踪器（例如戴在狗项圈上）通过移动网络发送——这需要在路由器中设置端口转发。添加追踪器时，pinn. 会显示说明。",
    ],
    appTraccar: "“Traccar Client”应用：",
    h_traccar: "只有在你已经自己在 Traccar 中创建过账号时才需要填写。留空 = pinn. 自己创建一个。",
    L_PINN_TRACCAR_EMAIL: "Traccar 电子邮件",
    L_PINN_TRACCAR_PASSWORT: "Traccar 密码",
    test_traccar_ok: "Traccar 正在运行 ✓",
    test_traccar_unreachable: "“traccar”容器没有运行——手机不需要它。只有 GPS 追踪器才需要：在 .env 文件中添加 COMPOSE_PROFILES=tracker。",
    t_ha: "智能家居：Home Assistant",
    i_ha: "可选。你的 Home Assistant 运行在哪里？",
    c_ha_none: "没有 Home Assistant",
    c_ha_device: "在单独的设备上",
    c_ha_device_d: "例如 Raspberry Pi 或 Home Assistant Green。",
    c_ha_vm: "作为此 NAS 上的虚拟机",
    c_ha_vm_d: "这时 pinn. 会设置一个小小的网络绕行——否则 NAS 无法访问这台虚拟机。",
    haDeviceInfo: "这里不需要输入任何内容。每个家庭在 pinn. 的“设置 → 智能家居”中自行设置连接。",
    L_HA_IP: "Home Assistant 的 IP 地址",
    L_HILFS_IP: "空闲的辅助地址",
    L_NAS_NETZWERKKARTE: "NAS 的网络接口",
    h_interface: "“auto”= pinn. 自动识别网络接口。",
    g_ha: [
      "Home Assistant 的 IP：在 Home Assistant 中“设置”→“系统”→“网络”，或在 FRITZ!Box 的“家庭网络”→“网络”中找到设备“homeassistant”。同样要勾选“始终分配相同的 IPv4 地址”。",
      "辅助地址：家庭网络中没有任何设备使用、路由器也从不分配的一个地址。在 FRITZ!Box 中，“家庭网络”→“网络”→“网络设置”→“IPv4 设置”会显示路由器分配的范围（例如 .20 到 .200）。选一个高于该范围的地址，例如 `{SUGGESTION}`。",
      "点按“下一步”——“ha-netz”容器会在一分钟内设置好绕行。“检查”会显示 pinn. 能否访问 Home Assistant。",
      "每个家庭之后在 pinn. 的“设置 → 智能家居”中输入 Home Assistant 的访问令牌。",
    ],
    haActive: "已通过 {0} 启用绕行（辅助地址 {1}）✓",
    haWaiting: "绕行正在等待设置。",
    haError: "无法设置绕行（网络接口：{0}）。",
    test_homeassistant_ok: "可以访问 Home Assistant ✓",
    test_homeassistant_unreachable: "（暂时）无法访问 Home Assistant。点“下一步”后请等待最多一分钟，再检查一次。",
    test_homeassistant_missing: "请输入 Home Assistant 的 IP 地址。",
    t_apps: "应用与设备",
    i_apps: "快完成了！家庭成员的手机上需要做这些：",
    a_home_t: "把 pinn. 放到主屏幕上（每个人）",
    a_home: [
      "iPhone/iPad：在 Safari 中打开 {ADDRESS}→点按分享图标（带箭头的方框）→“添加到主屏幕”→“添加”。只有这样推送通知才有效（需 iOS 16.4 或更高版本）。",
      "Android：在 Chrome 中打开 {ADDRESS}→右上角 ⋮→“安装应用”或“添加到主屏幕”。",
      "始终使用 https 地址——不要用带 :8090 的地址。",
    ],
    a_vpn: "外出使用——设置见“外出使用”步骤：",
    a_traccar: "仅用于位置追踪：",
    a_icloud_t: "iCloud 日历（iPhone）",
    a_icloud: "每个家庭自己在 pinn. 的“设置 → 日历”中连接自己的 iCloud 日历。这需要一个应用专用密码：[account.apple.com](https://account.apple.com)→“登录与安全”→“应用专用密码”→“+”→名称 `pinn.`→把显示的密码（xxxx-xxxx-xxxx-xxxx）输入到 pinn. 中。",
    a_push_t: "推送通知",
    a_push: "每个人在 pinn. 的“设置 → 通知 → 在此设备上启用”中打开它们——在 iPhone 上只能在主屏幕上的应用里操作。",
    t_summary: "总结",
    i_summary: "请检查详情。点按“保存并启动”后，pinn. 会应用一切并短暂重启一次（约 10–20 秒）。",
    S_ADDRESS: "地址",
    S_REBIND: "DNS 重绑定例外",
    S_REMOTE: "外出使用",
    S_AI: "AI",
    S_LOCATION: "定位",
    L_PINN_PUSH_KONTAKT: "推送服务联系方式",
    h_push: "Apple 和 Google 要求推送通知提供一个联系地址（电子邮件）。留空 = pinn. 使用它自己的地址。",
    L_PINN_CALDAV_HOSTS: "允许的 CalDAV 服务器",
    h_caldav: "仅用于你自己的日历服务器（Baïkal、Radicale、Nextcloud …）。地址之间用空格分隔，例如 dav.example.org。不使用 HTTPS 时，只允许前面带 http:// 的家庭网络地址，例如 http://192.168.1.20:5232。留空 = 关闭 CalDAV。",
    restart: "pinn. 正在重启 …",
    restartOk: "已重启 ✓",
    restartError: "pinn. 没有响应。请在一两分钟后重新加载。",
    checkingHttps: "正在检查 HTTPS …",
    checkingAll: "正在检查全部 …",
    certificateTakes: "安全证书首次需要获取——这可能需要 1–2 分钟 …",
    httpsOk: "可以访问 {0} ✓",
    httpsError: "{0} 暂时还没有响应。常见原因：路由器中的 DNS 重绑定保护（第 6 步）、此设备不在家庭网络中，或证书还需要一点时间。稍后用“再次检查”再试。",
    httpsOff: "没有设置 HTTPS 地址（DuckDNS 步骤）。",
    t_finished: "完成！🎉",
    finishedText: "pinn. 已设置完成。从现在起，请通过这个地址打开 pinn.，并把它保存到所有手机上（见“应用与设备”）。接下来，在家庭管理中创建你的第一个家庭。",
    checkAgain: "再次检查",
    toManagement: "前往家庭管理",
  };
  T.ja = {
    title: "初期設定", loading: "初期設定を読み込み中 …",
    next: "次へ", back: "戻る", skip: "スキップ", later: "あとで", close: "閉じる",
    check: "確認", checking: "確認中 …", saving: "保存中 …", copy: "コピー", copied: "コピーしました ✓",
    guide: "手順ガイド", optional: "任意", advanced: "詳細設定", show: "表示",
    savedSecret: "保存済み：••••{0}", leaveEmpty: "空欄のまま = 変更なし", fromEnv: ".env または docker-compose.yaml の値",
    remove: "削除", willBeRemoved: "保存時に削除されます", removeQuestion: "この保存済みの値を削除しますか？",
    step: "ステップ {0} / {1}", fieldError: "「{0}」を確認してください。", error: "うまくいきませんでした。", ok: "OK ✓",
    networkError: "pinn. に接続できません。自宅のネットワークにつながっているか確認してください。",
    folderMissing: "NAS に「konfig」フォルダがありません。新しい docker-compose.yaml を使い、pinn-setup.sh スクリプトを実行してください（または「docker compose up -d」）。このフォルダがないと初期設定は何も保存できません。",
    folderReadOnly: "「konfig」フォルダが読み取り専用です。もう一度 pinn-setup.sh を実行してください。",
    serverMissing: "サーバーに setupwizard.pb.js と pinn-setupwizard.js（pb_hooks）がまだありません。",
    detected: "アドレスバーから検出：{0}", yourAddress: "あなたの pinn. のアドレス：", ph_sub: "例：yamada-family",
    L_PORT: "HTTPS ポート", h_port: "docker-compose.yaml でポート 8443 を変更した場合のみ変更してください。",
    requiredInfo: "必須なのはアドレスに関するステップだけです。それ以外はスキップして、いつでも戻ってこられます：メイン管理者 → 初期設定。",
    serverOk: "pinn. は動作中で、設定を保存できます ✓",
    alreadyDone: "初期設定はすでに完了しています。すべて確認・変更でき、最後に「保存して開始」で反映します。",
    pleaseChoose: "いずれかを選んでください（または「スキップ」）。",
    skipRequired: "このステップがないと、HTTPS、プッシュ通知、ホーム画面のアプリが使えません。それでもスキップしますか？",
    requiredMissing: "項目を入力してください。または「スキップ」をタップしてください。",
    saveAndStart: "保存して開始", new: "新規", notSet: "未設定", doneShort: "完了", open: "未完了",
    setUp: "設定済み", off: "オフ",

    t_language: "pinn. へようこそ 👋",
    i_language: "初期設定の言語を選んでください。この端末の pinn. でも使われます。各プロフィールはあとで自分の言語を選べます。",

    t_start: "必要なもの",
    i_start: "pinn. の初期設定は約20～30分で完了します。「次へ」をタップするたびに保存されるので、いつでも中断して続きから再開できます。",
    l_start: [
      "ルーターへのアクセス（FRITZ!Box の場合：本体底面のパスワード、または自分で設定したパスワード）",
      "自宅のネットワーク（Wi-Fi）につながったこの端末 – パソコンが一番簡単ですが、スマートフォンでも大丈夫です",
      "無料サービス DuckDNS 用の Google、GitHub または Reddit のアカウント",
      "任意：Android のカレンダーと AI 用の Google アカウント",
    ],

    t_address: "pinn. をどのアドレスで開きますか？",
    i_address: "プッシュ通知、ホーム画面のアプリ、Google を使うには、https:// で始まるアドレスが必要です。",
    c_dd: "DuckDNS の無料アドレス", c_dd_d: "自分のアドレスをまだ持っていない場合におすすめです。次のステップで順番に案内します。",
    c_own: "自分のアドレスをすでに持っている", c_own_d: "自分のドメインと HTTPS を使います（例：Caddy、Nginx Proxy Manager、Traefik、Cloudflare）。この場合 DuckDNS は不要です。",
    h_own: "ブラウザで pinn. を開くときのアドレスをそのまま入力してください。https:// と、必要ならポートも付けます。",
    ownError: "{0} がこの端末で応答しません。プロキシが http://<NAS-IP>:8090 に転送しているか、証明書が有効か確認してください。",
    c_own_remote: "不要（自分のアドレスは外出先でも使える）",

    t_network: "ホームネットワーク：NAS のアドレス",
    i_network: "pinn. は自宅のネットワーク内での NAS のアドレスを知る必要があります。このアドレスが変わらないよう、ルーターで固定で割り当てます。",
    L_NAS_IP: "NAS の IP アドレス",
    g_network: [
      "ブラウザのアドレスバーを見てください。`http://192.168.178.20:8090` のように表示されていれば、コロンの前の数字がすでに NAS の IP アドレスです。",
      "そうでなければ FRITZ!Box で確認します：ブラウザで [fritz.box](http://fritz.box) を開き、FRITZ!Box のパスワードでログインします。",
      "左側で「Home Network」→「Network」→ タブ「Network Connections」を開きます。",
      "一覧から NAS（たいてい「UGREEN…」または「DXP…」）を探し、右側の鉛筆（編集）をタップします。",
      "IPv4 アドレスをメモし、「Always assign this network device the same IPv4 address」にチェックを入れて →「Apply」。",
      "ほかのルーター：「ホームネットワーク」「LAN」「DHCP」を探してください。多くは「アドレスの予約」や「固定 IP」と呼ばれています。UGREEN アプリでは コントロールパネル → ネットワーク でアドレスを確認できます。",
    ],

    t_duckdns: "HTTPS 付きのアドレス（DuckDNS）",
    i_duckdns: "DuckDNS は、pinn. に証明書付きの固定アドレスを無料で提供するサービスです。pinn. はプッシュ通知、ホーム画面のアプリ、Google サインインにこれを必要とします。ポート開放は不要で、pinn. は外部から見えないままです。",
    L_DUCKDNS_SUBDOMAIN: "サブドメイン（好きな名前）", L_DUCKDNS_TOKEN: "DuckDNS トークン", L_PINN_ADRESSE: "pinn. のアドレス",
    g_duckdns: [
      "[duckdns.org](https://www.duckdns.org) を開きます。",
      "右上で、表示されているアカウント（例：Google、GitHub、Reddit）のいずれかでサインインします。DuckDNS には独自のパスワードはありません。",
      "「sub domain」欄に名前を入力し（例：`yamada-family`。小文字、数字、ハイフンのみ）、「add domain」をタップします。使われている名前なら別の名前を試してください。",
      "ページ上部に「token」が表示されます。ハイフン入りの長い文字列です。選択してコピーします。",
      "サブドメインとトークンをここに貼り付けて「確認」をタップします。pinn. が NAS のアドレスを DuckDNS に自動で登録するので、ウェブサイトの「current ip」欄を変更する必要はありません。",
      "トークンはパスワードと同じです。人に教えないでください。もし知られてしまったら、duckdns.org で「recreate token」をタップし、新しいトークンをここに入力してください。",
    ],
    test_duckdns_ok: "DuckDNS がアドレスを受け付けました ✓ – {0} はあなたの NAS（{1}）を指しています。",
    test_duckdns_rejected: "DuckDNS に拒否されました。サブドメインとトークンを確認してください。サブドメインはあなたの DuckDNS アカウントに存在している必要があります。",
    test_duckdns_network: "NAS から duckdns.org に接続できません。NAS はインターネットにつながっていますか？",
    test_duckdns_missing: "サブドメインとトークンを入力してください。",
    test_duckdns_invalid: "サブドメインまたはトークンの形式が正しくないようです。",
    test_duckdns_ip_missing: "先に「ホームネットワーク」のステップで NAS の IP アドレスを入力してください。",

    t_rebind: "ルーター：DNS リバインディング保護",
    i_rebind: "あなたの pinn. のアドレスは自宅のネットワーク内の機器を指しています。多くのルーター（FRITZ!Box を含む）は保護のためにこれをブロックします。その場合、そのアドレスでは pinn. が開きません。このアドレスだけを例外にすれば解決します：",
    g_rebind: [
      "[fritz.box](http://fritz.box) を開いてログインします。",
      "「Home Network」→「Network」→ タブ「Network Settings」。",
      "いちばん下までスクロールし、「additional settings」を開きます。",
      "「DNS Rebind Protection」の欄で、「Host name exceptions」に次の行を入力します：`{SUB}.duckdns.org`",
      "「Apply」をタップし、FRITZ!Box に求められたら本体で確認します。",
      "ほかのルーター：設定で「DNS rebind」を探し、同じアドレスを例外として入力します。そのような設定がなければ、たいてい何もする必要はありません。",
    ],
    rebindDone: "完了 – 例外を追加しました",

    t_remote: "外出先で使う（VPN）",
    i_remote: "pinn. はあえてインターネットに公開していません。外出先ではスマートフォンが VPN で安全に自宅へ接続し、自宅の Wi-Fi にいるのと同じように使えます。どの方法にしますか？",
    c_wg: "WireGuard 対応の FRITZ!Box", c_wg_d: "FRITZ!OS 7.50 以降の FRITZ!Box をお持ちならおすすめです。無料で、追加のアカウントは不要です。",
    c_ts: "Tailscale", c_ts_d: "ほかのルーターの場合、または WireGuard が使えない場合（例：DS-Lite 回線）。tailscale.com の無料アカウントが必要です。",
    c_none: "自宅だけで使う", c_none_d: "pinn. を自宅の Wi-Fi でのみ使います。あとからいつでも追加できます。",
    L_TS_AUTHKEY: "Tailscale キー（auth key）",
    g_wireguard: [
      "[fritz.box](http://fritz.box) を開いてログインします。「System」→「Update」で FRITZ!OS 7.50 以降になっている必要があります（なっていなければそこで更新します）。",
      "「Internet」→「Permit Access」→ タブ「VPN (WireGuard)」→「Add connection」。",
      "「Simplified setup (recommended)」→「Next」を選びます。1台の端末を接続するか聞かれたら「Yes」を選びます。",
      "スマートフォンの名前を入力し（例：`花子のスマホ`）→「Finish」。FRITZ!Box に確認を求められたら、本体のボタンを押すか電話で確認します。",
      "FRITZ!Box が MyFRITZ! アカウントを求めたら、無料で作成してください。外出先のスマートフォンはこれで自宅のルーターを見つけます。",
      "QR コードが表示されます。スマートフォンに「WireGuard」アプリをインストールします：[iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android)。",
      "WireGuard アプリで「+」→「QR コードから作成」→ 画面のコードを読み取り → 名前を付けて → VPN 構成の追加を許可します。",
      "テスト：スマートフォンの Wi-Fi をオフにし、WireGuard をオンにして {ADDRESS} を開きます。",
      "ほかのスマートフォンごとに「Add connection」から同じ手順を繰り返します。端末ごとに専用の接続になります。",
    ],
    wgOnlyPinnTitle: "pinn. だけを許可する（例：親戚用）",
    wgOnlyPinn: "ある端末が VPN で自宅のネットワーク全体ではなく pinn. だけにアクセスするようにしたい場合：WireGuard アプリで接続をタップ →「編集」→「許可された IP」の内容をすべて `{NAS_IP}/32, {ROUTER_IP}/32` に置き換え →「保存」。2つ目のアドレスはルーターです（名前解決用）。注意：この制限はその端末の設定です。",
    wgDsLite: "外出先でつながりませんか？一部の回線（ケーブルや光回線に多い DS-Lite）には専用の IPv4 アドレスがありません。その場合 WireGuard は、外出先のスマートフォンに IPv6 があるときだけ使えます。そのときは Tailscale を使ってください。",
    g_tailscale: [
      "[login.tailscale.com](https://login.tailscale.com/start) を開き、無料アカウントを作成します（例：Google、Microsoft、Apple でサインイン）。",
      "管理コンソールで、上部の「Settings」→ 左側の「Keys」→「Generate auth key…」。",
      "既定値のまま →「Generate key」→ キー（`tskey-auth-` で始まる）をコピーして上に貼り付けます。",
      "「次へ」をタップします。NAS の「tailscale」コンテナが1分以内にこのキーでサインインします。",
      "Tailscale 管理コンソールに戻り：タブ「Machines」→ 端末「pinn」の「…」→「Edit route settings…」→ `{NAS_IP}/32` にチェック →「Save」。",
      "同じく「pinn」の「…」で「Disable key expiry」を選びます。そうしないと NAS は180日ごとにサインインし直す必要があります。",
      "すべてのスマートフォンに「Tailscale」アプリをインストールし（[iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)）、同じアカウントでサインインします。親戚は管理コンソールの「Users」から招待します。",
      "テスト：スマートフォンの Wi-Fi をオフにし、Tailscale を接続して {ADDRESS} を開きます。",
    ],
    noRemote: "問題ありません。pinn. は自宅の Wi-Fi で動作します。外出先からのアクセスは、メイン管理者 → 初期設定 からいつでも追加できます。",

    t_google: "Google：Android のカレンダーと連絡先",
    i_google: "任意。Google カレンダー（Android）や Google の連絡先の誕生日を pinn. で表示したい場合に必要です。サーバー全体で一度だけ設定し、その後は各自が自分の Google アカウントで pinn. にサインインします。iPhone/iCloud の場合はここで何もする必要はありません。",
    googleNeedsHttps: "Google には「DuckDNS」ステップの HTTPS アドレスが必要です。",
    L_REDIRECT: "リダイレクト URI（Google Cloud Console 用）",
    L_PINN_GOOGLE_CLIENT_ID: "クライアント ID", L_PINN_GOOGLE_CLIENT_SECRET: "クライアント シークレット",
    g_google: [
      "[console.cloud.google.com](https://console.cloud.google.com) を開き、Google アカウントでサインインします（初回は利用規約に同意します）。",
      "上部のプロジェクト選択をタップ →「新しいプロジェクト」→ 名前 `pinn` →「作成」。そのあと上部でプロジェクト「pinn」を選びます。",
      "3つの API を有効にします。それぞれを開いて「有効にする」をタップ：[Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com)。",
      "[Google Auth Platform](https://console.cloud.google.com/auth/overview) を開く →「開始」：アプリ名 `pinn.`、サポートメール = あなたのアドレス → 対象「外部」→ 連絡先メール → 同意 →「作成」。",
      "左側の「対象」→「アプリを公開」→ 確認。重要：「テスト」状態のままだと、Google の接続はすべて7日で切れます。",
      "左側の「クライアント」→「クライアントを作成」→ アプリケーションの種類「ウェブ アプリケーション」、名前 `pinn.`。",
      "「承認済みのリダイレクト URI」→「URI を追加」で、このアドレスをそのまま貼り付けます：`{REDIRECT}` →「作成」。",
      "クライアント ID とクライアント シークレットをコピーしてここに貼り付け、「確認」をタップします。（シークレットは一度しか表示されません。見逃した場合はクライアントで「シークレットを追加」を使います。）",
      "あとで接続するとき、Google に「このアプリは Google で確認されていません」と表示されます。個人用のアプリでは正常です：「詳細」→「pinn.（安全ではないページ）に移動」。",
    ],
    test_google_ok: "Google はこのクライアントを認識しています ✓",
    test_google_uri: "クライアント ID とシークレットは正しいですが、クライアントにリダイレクト URI がありません：{0}",
    test_google_invalid: "Google はこのクライアント ID またはシークレットを認識しません。もう一度コピーしてください。",
    test_google_network: "NAS から Google に接続できません。",
    test_google_missing: "クライアント ID とクライアント シークレットを入力してください。",

    t_ai: "レシピ用 AI（Google Gemini）",
    i_ai: "任意。AI はテキスト、写真、PDF、リンクからレシピをずっと上手に読み取り、ごみ収集カレンダーも見つけてくれます。キーは無料で NAS 上に保存され、アプリが直接 Google とやり取りすることはありません。",
    L_PINN_GEMINI_KEY: "Gemini API キー", L_PINN_GEMINI_MODELL: "固定モデル",
    h_model: "空欄 = 最新の Flash モデルを自動で使用。",
    g_ai: [
      "[aistudio.google.com/apikey](https://aistudio.google.com/apikey) を開き、Google アカウントでサインインします。",
      "「API キーを作成」をタップします。プロジェクトを聞かれたら、前のステップのプロジェクト「pinn」を選ぶか新しく作成します。",
      "キー（たいてい `AIza` または `AQ.` で始まる）をコピーしてここに貼り付け、「確認」をタップします。",
      "ご参考：無料枠では、送信したレシピのテキストが Google のサービス改善に使われることがあります。",
    ],
    test_gemini_ok: "キーは有効です ✓",
    test_gemini_invalid: "Google がキーを拒否しました。もう一度コピーしてください。",
    test_gemini_blocked: "このキーは Gemini API で使用できません。AI Studio で新しいキーを作成してください。",
    test_gemini_network: "NAS から Google に接続できません。",
    test_gemini_missing: "キーを入力してください。",

    t_location: "位置情報（家族 → リアルタイムの位置）",
    i_location: "任意。スマートフォンは pinn. で直接位置を共有します。ここで入力するものはありません。「traccar」コンテナが必要なのは、SIM カード付きの GPS トラッカーを使う場合だけです。",
    l_location: [
      "位置の共有は pinn. で直接使えます（家族 → 位置情報）。pinn. を閉じていても送信を続けるには「Traccar Client」アプリをインストールします。位置は pinn. に直接送られます。",
      "サーバーアドレスと端末 ID は、あとで pinn. の 家族 → ⚙︎ 位置情報 で各自に表示されます。",
      "外出先では、スマートフォンに「外出先で使う」ステップの VPN が必要です。",
      "SIM カード付きの GPS トラッカー（例：犬の首輪）はモバイル回線から送信するため、ルーターでポート開放が必要です。トラッカーを追加するときに pinn. が手順を表示します。",
    ],
    appTraccar: "「Traccar Client」アプリ：",
    h_traccar: "Traccar ですでに自分でアカウントを作成した場合のみ入力してください。空欄 = pinn. が自動で作成します。",
    L_PINN_TRACCAR_EMAIL: "Traccar のメールアドレス", L_PINN_TRACCAR_PASSWORT: "Traccar のパスワード",
    test_traccar_ok: "Traccar は動作中です ✓",
    test_traccar_unreachable: "「traccar」コンテナが動作していません。スマートフォンだけなら不要です。GPS トラッカーを使う場合のみ、.env ファイルに COMPOSE_PROFILES=tracker を追加してください。",

    t_ha: "スマートホーム：Home Assistant",
    i_ha: "任意。Home Assistant はどこで動いていますか？",
    c_ha_none: "Home Assistant なし",
    c_ha_device: "別の機器で", c_ha_device_d: "例：Raspberry Pi や Home Assistant Green。",
    c_ha_vm: "この NAS の仮想マシンとして", c_ha_vm_d: "その場合、pinn. が小さなネットワークの迂回路を設定します。そうしないと NAS から VM に接続できません。",
    haDeviceInfo: "ここで入力するものはありません。各家族が pinn. の 設定 → スマートホーム で接続を設定します。",
    L_HA_IP: "Home Assistant の IP アドレス", L_HILFS_IP: "空いている補助アドレス", L_NAS_NETZWERKKARTE: "NAS のネットワークインターフェース",
    h_interface: "「auto」= pinn. がネットワークインターフェースを自動で検出します。",
    g_ha: [
      "Home Assistant の IP：Home Assistant の「設定」→「システム」→「ネットワーク」、または FRITZ!Box の「Home Network」→「Network」で機器「homeassistant」を探します。そこで「常に同じ IPv4 アドレスを割り当てる」にもチェックを入れます。",
      "補助アドレス：自宅のネットワークで、どの機器も使っておらず、ルーターも割り当てないアドレスです。FRITZ!Box では「Home Network」→「Network」→「Network Settings」→「IPv4 settings」で、ルーターが割り当てる範囲（例：.20 ～ .200）がわかります。その範囲より上のアドレスを選びます（例：`{SUGGESTION}`）。",
      "「次へ」をタップすると、「ha-netz」コンテナが1分以内に迂回路を設定します。「確認」で pinn. から Home Assistant に接続できるかがわかります。",
      "Home Assistant のアクセストークンは、各家族があとで pinn. の 設定 → スマートホーム で入力します。",
    ],
    haActive: "{0} 経由の迂回路が有効です（補助アドレス {1}）✓", haWaiting: "迂回路は設定を待っています。", haError: "迂回路を設定できませんでした（ネットワークインターフェース：{0}）。",
    test_homeassistant_ok: "Home Assistant に接続できます ✓",
    test_homeassistant_unreachable: "Home Assistant に（まだ）接続できません。「次へ」のあと1分ほど待ってからもう一度確認してください。",
    test_homeassistant_missing: "Home Assistant の IP アドレスを入力してください。",

    t_apps: "アプリと端末",
    i_apps: "もうすぐ完了です！家族のスマートフォンに必要なもの：",
    a_home_t: "ホーム画面の pinn.（全員）",
    a_home: [
      "iPhone/iPad：Safari で {ADDRESS} を開く → 共有アイコン（矢印付きの四角）→「ホーム画面に追加」→「追加」。プッシュ通知はこの方法でのみ使えます（iOS 16.4 以降）。",
      "Android：Chrome で {ADDRESS} を開く → 右上の ⋮ →「アプリをインストール」または「ホーム画面に追加」。",
      "必ず https のアドレスを使ってください。:8090 付きのアドレスではありません。",
    ],
    a_vpn: "外出先用 – 設定は「外出先で使う」ステップを参照：",
    a_traccar: "位置情報を使う場合のみ：",
    a_icloud_t: "iCloud カレンダー（iPhone）",
    a_icloud: "各家族が pinn. の 設定 → カレンダー で自分の iCloud カレンダーを接続します。それには App 用パスワードが必要です：[account.apple.com](https://account.apple.com) →「サインインとセキュリティ」→「App 用パスワード」→「+」→ 名前 `pinn.` → 表示されたパスワード（xxxx-xxxx-xxxx-xxxx）を pinn. に入力します。",
    a_push_t: "プッシュ通知",
    a_push: "各自が pinn. の 設定 → 通知 →「この端末で有効にする」でオンにします。iPhone ではホーム画面のアプリからのみ可能です。",

    t_summary: "まとめ",
    i_summary: "内容を確認してください。「保存して開始」で pinn. がすべてを反映し、一度だけ短く再起動します（約10～20秒）。",
    S_ADDRESS: "アドレス", S_REBIND: "DNS リバインディングの例外", S_REMOTE: "外出先", S_AI: "AI", S_LOCATION: "位置情報",
    L_PINN_PUSH_KONTAKT: "プッシュサービス用の連絡先",
    h_push: "Apple と Google は、プッシュ通知に連絡先アドレス（メール）を求めます。空欄 = pinn. が自分のアドレスを使います。",
    L_PINN_CALDAV_HOSTS: "許可する CalDAV サーバー",
    h_caldav: "自分で運用するカレンダーサーバー（Baïkal、Radicale、Nextcloud …）用です。アドレスはスペースで区切ります（例: dav.example.org）。HTTPS なしは、先頭に http:// を付けた家庭内ネットワークのアドレスだけ（例: http://192.168.1.20:5232）。空欄 = CalDAV オフ。",
    restart: "pinn. を再起動中 …", restartOk: "再起動しました ✓", restartError: "pinn. が応答しません。1～2分後に再読み込みしてください。",
    checkingHttps: "HTTPS を確認中 …", checkingAll: "すべて確認中 …",
    certificateTakes: "初回はセキュリティ証明書を取得します。1～2分かかることがあります …",
    httpsOk: "{0} に接続できます ✓",
    httpsError: "{0} がまだ応答しません。よくある原因：ルーターの DNS リバインディング保護（ステップ6）、この端末が自宅のネットワークにない、または証明書の取得にもう少し時間がかかっている。あとで「もう一度確認」で試してください。",
    httpsOff: "HTTPS アドレスが設定されていません（DuckDNS のステップ）。",
    t_finished: "完了！🎉",
    finishedText: "pinn. の設定が完了しました。これからはこのアドレスで pinn. を開き、すべてのスマートフォンに保存してください（「アプリと端末」を参照）。次に、家族の管理で最初の家族を作成しましょう。",
    checkAgain: "もう一度確認", toManagement: "家族の管理へ",
  };
  T.ko = {
    title: "초기 설정", loading: "초기 설정을 불러오는 중 …",
    next: "다음", back: "뒤로", skip: "건너뛰기", later: "나중에", close: "닫기",
    check: "확인", checking: "확인 중 …", saving: "저장 중 …", copy: "복사", copied: "복사됨 ✓",
    guide: "단계별 안내", optional: "선택", advanced: "고급", show: "보기",
    savedSecret: "저장됨: ••••{0}", leaveEmpty: "비워 두면 = 변경 없음", fromEnv: ".env 또는 docker-compose.yaml의 값",
    remove: "삭제", willBeRemoved: "저장할 때 삭제돼요", removeQuestion: "저장된 이 값을 삭제할까요?",
    step: "{1}단계 중 {0}단계", fieldError: "“{0}”을(를) 확인해 주세요.", error: "잘 되지 않았어요.", ok: "확인 ✓",
    networkError: "pinn.에 연결할 수 없어요. 집 네트워크에 연결되어 있는지 확인해 주세요.",
    folderMissing: "NAS에 “konfig” 폴더가 없어요. 새 docker-compose.yaml을 사용하고 pinn-setup.sh 스크립트를 실행해 주세요(또는 “docker compose up -d”). 이 폴더가 없으면 초기 설정이 아무것도 저장할 수 없어요.",
    folderReadOnly: "“konfig” 폴더가 읽기 전용이에요. pinn-setup.sh를 다시 실행해 주세요.",
    serverMissing: "서버에 setupwizard.pb.js와 pinn-setupwizard.js(pb_hooks)가 아직 없어요.",
    detected: "주소 표시줄에서 감지됨: {0}", yourAddress: "내 pinn. 주소:", ph_sub: "예: kim-family",
    L_PORT: "HTTPS 포트", h_port: "docker-compose.yaml에서 포트 8443을 바꾼 경우에만 변경하세요.",
    requiredInfo: "필수는 주소 관련 단계뿐이에요. 나머지는 건너뛰고 언제든 다시 올 수 있어요: 메인 관리자 → 초기 설정.",
    serverOk: "pinn.이 실행 중이며 설정을 저장할 수 있어요 ✓",
    alreadyDone: "초기 설정이 이미 완료됐어요. 모든 항목을 확인하고 바꿀 수 있으며, 마지막에 “저장하고 시작”으로 적용해요.",
    pleaseChoose: "옵션을 하나 선택해 주세요(또는 “건너뛰기”).",
    skipRequired: "이 단계 없이는 HTTPS, 푸시 알림, 홈 화면 앱이 작동하지 않아요. 그래도 건너뛸까요?",
    requiredMissing: "항목을 입력하거나 “건너뛰기”를 탭해 주세요.",
    saveAndStart: "저장하고 시작", new: "새로", notSet: "설정 안 됨", doneShort: "완료", open: "미완료",
    setUp: "설정됨", off: "꺼짐",

    t_language: "pinn.에 오신 걸 환영해요 👋",
    i_language: "초기 설정 언어를 선택하세요. 이 기기의 pinn.에도 사용돼요. 각 프로필은 나중에 자기 언어를 고를 수 있어요.",

    t_start: "필요한 것",
    i_start: "pinn. 설정은 약 20~30분이면 끝나요. “다음”을 탭할 때마다 저장되니 언제든 멈췄다가 이어서 할 수 있어요.",
    l_start: [
      "공유기 접속 정보(FRITZ!Box라면 본체 바닥의 비밀번호 또는 직접 정한 비밀번호)",
      "집 네트워크(Wi-Fi)에 연결된 이 기기 – 컴퓨터가 가장 편하지만 휴대폰도 괜찮아요",
      "무료 서비스 DuckDNS용 Google, GitHub 또는 Reddit 계정",
      "선택: Android 캘린더와 AI용 Google 계정",
    ],

    t_address: "pinn.을 어떤 주소로 열까요?",
    i_address: "푸시 알림, 홈 화면 앱, Google을 쓰려면 https://로 시작하는 주소가 필요해요.",
    c_dd: "DuckDNS 무료 주소", c_dd_d: "아직 내 주소가 없다면 추천해요. 다음 단계에서 차근차근 안내해요.",
    c_own: "이미 내 주소가 있어요", c_own_d: "내 도메인과 HTTPS를 사용해요. 예: Caddy, Nginx Proxy Manager, Traefik, Cloudflare. 이 경우 DuckDNS는 필요 없어요.",
    h_own: "브라우저에서 pinn.을 여는 주소 그대로 입력하세요. https://와 필요하면 포트까지 포함해요.",
    ownError: "{0}이(가) 이 기기에서 응답하지 않아요. 프록시가 http://<NAS-IP>:8090으로 전달하는지, 인증서가 유효한지 확인하세요.",
    c_own_remote: "필요 없어요. 내 주소는 밖에서도 돼요",

    t_network: "홈 네트워크: NAS 주소",
    i_network: "pinn.은 집 네트워크에서 NAS의 주소를 알아야 해요. 이 주소가 바뀌지 않도록 공유기에서 고정으로 예약해요.",
    L_NAS_IP: "NAS의 IP 주소",
    g_network: [
      "브라우저 주소 표시줄을 보세요. `http://192.168.178.20:8090`처럼 보이면 콜론 앞의 숫자가 바로 NAS의 IP 주소예요.",
      "아니라면 FRITZ!Box에서 확인해요: 브라우저에서 [fritz.box](http://fritz.box)를 열고 FRITZ!Box 비밀번호로 로그인하세요.",
      "왼쪽에서 “Home Network” → “Network” → 탭 “Network Connections”를 여세요.",
      "목록에서 NAS(보통 “UGREEN…” 또는 “DXP…”)를 찾아 오른쪽 연필(편집)을 탭하세요.",
      "IPv4 주소를 메모하고 “Always assign this network device the same IPv4 address”에 체크 → “Apply”.",
      "다른 공유기: “홈 네트워크”, “LAN”, “DHCP”를 찾아보세요. 보통 “주소 예약” 또는 “고정 IP”라고 해요. UGREEN 앱에서는 제어판 → 네트워크에서 주소를 볼 수 있어요.",
    ],

    t_duckdns: "HTTPS 주소(DuckDNS)",
    i_duckdns: "DuckDNS는 pinn.에 보안 인증서가 포함된 고정 주소를 무료로 주는 서비스예요. pinn.은 푸시 알림, 홈 화면 앱, Google 로그인에 이것이 필요해요. 포트 포워딩은 필요 없고 pinn.은 외부에서 보이지 않아요.",
    L_DUCKDNS_SUBDOMAIN: "서브도메인(원하는 이름)", L_DUCKDNS_TOKEN: "DuckDNS 토큰", L_PINN_ADRESSE: "pinn. 주소",
    g_duckdns: [
      "[duckdns.org](https://www.duckdns.org)를 여세요.",
      "오른쪽 위에서 제공되는 계정(예: Google, GitHub, Reddit) 중 하나로 로그인하세요. DuckDNS에는 자체 비밀번호가 없어요.",
      "“sub domain” 칸에 이름을 입력하고(예: `kim-family`, 소문자·숫자·하이픈만) “add domain”을 탭하세요. 이미 쓰이는 이름이면 다른 이름을 시도하세요.",
      "페이지 위쪽에 “token”이 보여요 – 하이픈이 들어간 긴 문자열이에요. 선택해서 복사하세요.",
      "서브도메인과 토큰을 여기에 붙여 넣고 “확인”을 탭하세요. pinn.이 NAS 주소를 DuckDNS에 직접 등록하니 웹사이트의 “current ip” 칸은 바꿀 필요가 없어요.",
      "토큰은 비밀번호와 같아요. 다른 사람과 공유하지 마세요. 그런 일이 생기면 duckdns.org에서 “recreate token”을 탭하고 새 토큰을 여기에 입력하세요.",
    ],
    test_duckdns_ok: "DuckDNS가 주소를 받아들였어요 ✓ – {0}이(가) 이제 내 NAS({1})를 가리켜요.",
    test_duckdns_rejected: "DuckDNS가 거부했어요. 서브도메인과 토큰을 확인하세요. 서브도메인이 DuckDNS 계정에 있어야 해요.",
    test_duckdns_network: "NAS에서 duckdns.org에 연결할 수 없어요. NAS가 인터넷에 연결되어 있나요?",
    test_duckdns_missing: "서브도메인과 토큰을 입력하세요.",
    test_duckdns_invalid: "서브도메인이나 토큰 형식이 올바르지 않아 보여요.",
    test_duckdns_ip_missing: "먼저 “홈 네트워크” 단계에서 NAS의 IP 주소를 입력하세요.",

    t_rebind: "공유기: DNS 리바인딩 보호",
    i_rebind: "pinn. 주소는 집 네트워크 안의 기기를 가리켜요. FRITZ!Box를 포함한 많은 공유기가 보호를 위해 이를 막아요. 그러면 이 주소로 pinn.이 열리지 않아요. 바로 이 주소만 예외로 두면 해결돼요:",
    g_rebind: [
      "[fritz.box](http://fritz.box)를 열고 로그인하세요.",
      "“Home Network” → “Network” → 탭 “Network Settings”.",
      "맨 아래까지 스크롤하고 “additional settings”를 펼치세요.",
      "“DNS Rebind Protection” 항목의 “Host name exceptions”에 이 줄을 입력하세요: `{SUB}.duckdns.org`",
      "“Apply”를 탭하고, FRITZ!Box가 요청하면 본체에서 확인하세요.",
      "다른 공유기: 설정에서 “DNS rebind”를 찾아 같은 주소를 예외로 입력하세요. 그런 설정이 없으면 보통 할 일이 없어요.",
    ],
    rebindDone: "완료 – 예외를 추가했어요",

    t_remote: "외출 중 사용(VPN)",
    i_remote: "pinn.은 일부러 인터넷에 공개하지 않아요. 외출 중에는 휴대폰이 VPN으로 집에 안전하게 연결돼 집 Wi-Fi에 있는 것처럼 쓸 수 있어요. 어떤 방법으로 할까요?",
    c_wg: "WireGuard를 지원하는 FRITZ!Box", c_wg_d: "FRITZ!OS 7.50 이상의 FRITZ!Box가 있다면 추천해요. 무료이고 추가 계정이 필요 없어요.",
    c_ts: "Tailscale", c_ts_d: "다른 공유기를 쓰거나 WireGuard가 안 될 때(예: DS-Lite 회선). tailscale.com 무료 계정이 필요해요.",
    c_none: "집에서만 사용", c_none_d: "pinn.을 집 Wi-Fi에서만 사용해요. 언제든 나중에 추가할 수 있어요.",
    L_TS_AUTHKEY: "Tailscale 키(auth key)",
    g_wireguard: [
      "[fritz.box](http://fritz.box)를 열고 로그인하세요. “System” → “Update”에서 FRITZ!OS 7.50 이상이어야 해요(아니면 거기서 업데이트하세요).",
      "“Internet” → “Permit Access” → 탭 “VPN (WireGuard)” → “Add connection”.",
      "“Simplified setup (recommended)” → “Next”를 선택하세요. 기기 한 대를 연결할지 물으면 “Yes”를 선택하세요.",
      "휴대폰 이름을 입력하고(예: `지민의 휴대폰`) → “Finish”. FRITZ!Box가 확인을 요청하면 본체 버튼을 누르거나 전화로 확인하세요.",
      "FRITZ!Box가 MyFRITZ! 계정을 요청하면 무료로 만드세요. 외출 중인 휴대폰은 이것으로 집 공유기를 찾아요.",
      "QR 코드가 나타나요. 휴대폰에 “WireGuard” 앱을 설치하세요: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "WireGuard 앱에서 “+” → “QR 코드 스캔”(iPhone: “QR 코드로 생성”) → 화면의 코드를 스캔 → 이름 입력 → VPN 구성 추가를 허용하세요.",
      "테스트: 휴대폰의 Wi-Fi를 끄고 WireGuard를 켠 다음 {ADDRESS}를 여세요.",
      "다른 휴대폰마다 “Add connection”부터 같은 단계를 반복하세요. 기기마다 연결이 따로 생겨요.",
    ],
    wgOnlyPinnTitle: "pinn.만 허용(예: 친척용)",
    wgOnlyPinn: "어떤 기기가 VPN으로 집 네트워크 전체가 아니라 pinn.에만 접속하게 하려면: WireGuard 앱에서 연결을 탭 → “편집” → “허용된 IP”의 내용을 모두 `{NAS_IP}/32, {ROUTER_IP}/32`로 바꾸기 → “저장”. 두 번째 주소는 공유기예요(이름 확인용). 참고: 이 제한은 그 기기에서 적용돼요.",
    wgDsLite: "외출 중에 연결이 안 되나요? 일부 회선(케이블·광랜에 흔한 DS-Lite)에는 자체 IPv4 주소가 없어요. 그러면 WireGuard는 외출 중 휴대폰에 IPv6가 있을 때만 작동해요. 이럴 땐 Tailscale을 쓰세요.",
    g_tailscale: [
      "[login.tailscale.com](https://login.tailscale.com/start)을 열고 무료 계정을 만드세요(예: Google, Microsoft, Apple로 로그인).",
      "관리 콘솔에서 위쪽 “Settings” → 왼쪽 “Keys” → “Generate auth key…”.",
      "기본값 그대로 → “Generate key” → 키(`tskey-auth-`로 시작)를 복사해 위에 붙여 넣으세요.",
      "“다음”을 탭하세요. NAS의 “tailscale” 컨테이너가 1분 안에 이 키로 로그인해요.",
      "Tailscale 관리 콘솔로 돌아가서: 탭 “Machines” → 기기 “pinn”의 “…” → “Edit route settings…” → `{NAS_IP}/32` 체크 → “Save”.",
      "“pinn”의 “…”에서 “Disable key expiry”도 선택하세요. 그러지 않으면 NAS가 180일마다 다시 로그인해야 해요.",
      "모든 휴대폰에 “Tailscale” 앱을 설치하고([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) 같은 계정으로 로그인하세요. 친척은 관리 콘솔의 “Users”에서 초대하세요.",
      "테스트: 휴대폰의 Wi-Fi를 끄고 Tailscale을 연결한 다음 {ADDRESS}를 여세요.",
    ],
    noRemote: "괜찮아요. pinn.은 집 Wi-Fi에서 작동해요. 외부 접속은 메인 관리자 → 초기 설정에서 언제든 추가할 수 있어요.",

    t_google: "Google: Android 캘린더와 연락처",
    i_google: "선택. pinn.에서 Google 캘린더(Android)나 Google 연락처의 생일을 보고 싶을 때 필요해요. 서버 전체에 한 번만 설정하고, 그다음에는 각자 자기 Google 계정으로 pinn.에 로그인해요. iPhone/iCloud라면 여기서 할 일이 없어요.",
    googleNeedsHttps: "Google에는 “DuckDNS” 단계의 HTTPS 주소가 필요해요.",
    L_REDIRECT: "리디렉션 URI(Google Cloud Console용)",
    L_PINN_GOOGLE_CLIENT_ID: "클라이언트 ID", L_PINN_GOOGLE_CLIENT_SECRET: "클라이언트 보안 비밀",
    g_google: [
      "[console.cloud.google.com](https://console.cloud.google.com)을 열고 Google 계정으로 로그인하세요(처음에는 서비스 약관에 동의).",
      "위쪽 프로젝트 선택기를 탭 → “새 프로젝트” → 이름 `pinn` → “만들기”. 그다음 위쪽에서 프로젝트 “pinn”을 선택하세요.",
      "API 세 개를 사용 설정하세요. 각각 열어서 “사용”을 탭: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "[Google Auth Platform](https://console.cloud.google.com/auth/overview) 열기 → “시작하기”: 앱 이름 `pinn.`, 지원 이메일 = 내 주소 → 대상 “외부” → 연락처 이메일 → 동의 → “만들기”.",
      "왼쪽 “대상” → “앱 게시” → 확인. 중요: “테스트” 상태에서는 모든 Google 연결이 7일 후에 끊겨요.",
      "왼쪽 “클라이언트” → “클라이언트 만들기” → 애플리케이션 유형 “웹 애플리케이션”, 이름 `pinn.`.",
      "“승인된 리디렉션 URI” → “URI 추가”에 이 주소를 그대로 붙여 넣으세요: `{REDIRECT}` → “만들기”.",
      "클라이언트 ID와 보안 비밀을 복사해 여기에 붙여 넣고 “확인”을 탭하세요. (보안 비밀은 한 번만 표시돼요. 놓쳤다면 클라이언트에서 “보안 비밀 추가”를 쓰세요.)",
      "나중에 연결할 때 Google이 “Google에서 확인하지 않은 앱”이라고 표시해요. 개인용 앱이라 정상이에요: “고급” → “pinn.(으)로 이동”.",
    ],
    test_google_ok: "Google이 이 클라이언트를 알고 있어요 ✓",
    test_google_uri: "클라이언트 ID와 보안 비밀은 맞지만 클라이언트에 리디렉션 URI가 없어요: {0}",
    test_google_invalid: "Google이 이 클라이언트 ID나 보안 비밀을 인식하지 못해요. 다시 복사해 주세요.",
    test_google_network: "NAS에서 Google에 연결할 수 없어요.",
    test_google_missing: "클라이언트 ID와 클라이언트 보안 비밀을 입력하세요.",

    t_ai: "레시피용 AI(Google Gemini)",
    i_ai: "선택. AI는 텍스트, 사진, PDF, 링크에서 레시피를 훨씬 잘 읽고 쓰레기 수거 캘린더도 찾아 줘요. 키는 무료이고 NAS에만 저장되며, 앱이 Google과 직접 통신하지 않아요.",
    L_PINN_GEMINI_KEY: "Gemini API 키", L_PINN_GEMINI_MODELL: "고정 모델",
    h_model: "비워 두면 = 최신 Flash 모델을 자동으로 사용.",
    g_ai: [
      "[aistudio.google.com/apikey](https://aistudio.google.com/apikey)를 열고 Google 계정으로 로그인하세요.",
      "“API 키 만들기”를 탭하세요. 프로젝트를 물으면 이전 단계의 프로젝트 “pinn”을 고르거나 새로 만드세요.",
      "키(보통 `AIza` 또는 `AQ.`로 시작)를 복사해 여기에 붙여 넣고 “확인”을 탭하세요.",
      "참고: 무료 등급에서는 보낸 레시피 텍스트가 Google 서비스 개선에 쓰일 수 있어요.",
    ],
    test_gemini_ok: "키가 유효해요 ✓",
    test_gemini_invalid: "Google이 키를 거부했어요. 다시 복사해 주세요.",
    test_gemini_blocked: "이 키는 Gemini API에 사용할 수 없어요. AI Studio에서 새 키를 만드세요.",
    test_gemini_network: "NAS에서 Google에 연결할 수 없어요.",
    test_gemini_missing: "키를 입력하세요.",

    t_location: "위치(가족 → 실시간 위치)",
    i_location: "선택. 휴대폰은 pinn.에서 직접 위치를 공유해요 – 여기서 입력할 것은 없어요. “traccar” 컨테이너는 SIM 카드가 있는 GPS 추적기에만 필요해요.",
    l_location: [
      "위치 공유는 pinn.에서 바로 돼요(가족 → 위치). pinn.을 닫아도 계속 보내려면 “Traccar Client” 앱을 설치하세요 – pinn.으로 바로 보내요.",
      "서버 주소와 기기 ID는 나중에 pinn.의 가족 → ⚙︎ 위치에서 사람마다 보여 줘요.",
      "외출 중에는 휴대폰에 “외출 중 사용” 단계의 VPN이 필요해요.",
      "SIM 카드가 있는 GPS 추적기(예: 강아지 목걸이)는 모바일 네트워크로 보내므로 공유기에서 포트 포워딩이 필요해요. 추적기를 추가할 때 pinn.이 안내를 보여 줘요.",
    ],
    appTraccar: "“Traccar Client” 앱:",
    h_traccar: "Traccar에서 이미 직접 계정을 만든 경우에만 입력하세요. 비워 두면 = pinn.이 직접 만들어요.",
    L_PINN_TRACCAR_EMAIL: "Traccar 이메일", L_PINN_TRACCAR_PASSWORT: "Traccar 비밀번호",
    test_traccar_ok: "Traccar가 실행 중이에요 ✓",
    test_traccar_unreachable: "“traccar” 컨테이너가 실행 중이 아니에요 – 휴대폰에는 필요 없어요. GPS 추적기를 쓸 때만 .env 파일에 COMPOSE_PROFILES=tracker를 추가하세요.",

    t_ha: "스마트홈: Home Assistant",
    i_ha: "선택. Home Assistant는 어디에서 실행되나요?",
    c_ha_none: "Home Assistant 없음",
    c_ha_device: "별도 기기에서", c_ha_device_d: "예: Raspberry Pi 또는 Home Assistant Green.",
    c_ha_vm: "이 NAS의 가상 머신으로", c_ha_vm_d: "그러면 pinn.이 작은 네트워크 우회로를 설정해요. 그러지 않으면 NAS가 VM에 연결할 수 없어요.",
    haDeviceInfo: "여기서 입력할 것은 없어요. 각 가족이 pinn.의 설정 → 스마트홈에서 연결을 설정해요.",
    L_HA_IP: "Home Assistant의 IP 주소", L_HILFS_IP: "비어 있는 보조 주소", L_NAS_NETZWERKKARTE: "NAS 네트워크 인터페이스",
    h_interface: "“auto” = pinn.이 네트워크 인터페이스를 직접 찾아요.",
    g_ha: [
      "Home Assistant의 IP: Home Assistant의 “설정” → “시스템” → “네트워크”, 또는 FRITZ!Box의 “Home Network” → “Network”에서 기기 “homeassistant”를 찾으세요. 거기서 “항상 같은 IPv4 주소 할당”에도 체크하세요.",
      "보조 주소: 집 네트워크에서 어떤 기기도 쓰지 않고 공유기도 나눠 주지 않는 주소예요. FRITZ!Box의 “Home Network” → “Network” → “Network Settings” → “IPv4 settings”에서 공유기가 나눠 주는 범위(예: .20~.200)를 볼 수 있어요. 그보다 위의 주소를 고르세요(예: `{SUGGESTION}`).",
      "“다음”을 탭하면 “ha-netz” 컨테이너가 1분 안에 우회로를 설정해요. “확인”으로 pinn.이 Home Assistant에 연결되는지 볼 수 있어요.",
      "Home Assistant 액세스 토큰은 각 가족이 나중에 pinn.의 설정 → 스마트홈에서 입력해요.",
    ],
    haActive: "{0}을(를) 통한 우회로가 활성화됐어요(보조 주소 {1}) ✓", haWaiting: "우회로가 설정을 기다리고 있어요.", haError: "우회로를 설정하지 못했어요(네트워크 인터페이스: {0}).",
    test_homeassistant_ok: "Home Assistant에 연결돼요 ✓",
    test_homeassistant_unreachable: "Home Assistant에 (아직) 연결되지 않아요. “다음” 후 1분 정도 기다렸다가 다시 확인하세요.",
    test_homeassistant_missing: "Home Assistant의 IP 주소를 입력하세요.",

    t_apps: "앱과 기기",
    i_apps: "거의 다 됐어요! 가족이 휴대폰에 필요한 것:",
    a_home_t: "홈 화면의 pinn.(모두)",
    a_home: [
      "iPhone/iPad: Safari에서 {ADDRESS} 열기 → 공유 아이콘(화살표가 있는 사각형) → “홈 화면에 추가” → “추가”. 이 방법으로만 푸시 알림이 작동해요(iOS 16.4 이상).",
      "Android: Chrome에서 {ADDRESS} 열기 → 오른쪽 위 ⋮ → “앱 설치” 또는 “홈 화면에 추가”.",
      "항상 https 주소를 쓰세요 – :8090이 붙은 주소가 아니에요.",
    ],
    a_vpn: "외출 중 사용 – 설정은 “외출 중 사용” 단계 참고:",
    a_traccar: "위치 추적에만 필요:",
    a_icloud_t: "iCloud 캘린더(iPhone)",
    a_icloud: "각 가족이 pinn.의 설정 → 캘린더에서 직접 iCloud 캘린더를 연결해요. 앱 암호가 필요해요: [account.apple.com](https://account.apple.com) → “로그인 및 보안” → “앱 암호” → “+” → 이름 `pinn.` → 표시된 암호(xxxx-xxxx-xxxx-xxxx)를 pinn.에 입력.",
    a_push_t: "푸시 알림",
    a_push: "각자 pinn.의 설정 → 알림 → “이 기기에서 켜기”로 켜요. iPhone에서는 홈 화면 앱에서만 가능해요.",

    t_summary: "요약",
    i_summary: "내용을 확인하세요. “저장하고 시작”을 누르면 pinn.이 모두 적용하고 한 번 짧게 다시 시작해요(약 10~20초).",
    S_ADDRESS: "주소", S_REBIND: "DNS 리바인딩 예외", S_REMOTE: "외출 중", S_AI: "AI", S_LOCATION: "위치",
    L_PINN_PUSH_KONTAKT: "푸시 서비스용 연락처",
    h_push: "Apple과 Google은 푸시 알림에 연락처 주소(이메일)를 요구해요. 비워 두면 = pinn.이 자기 주소를 써요.",
    L_PINN_CALDAV_HOSTS: "허용할 CalDAV 서버",
    h_caldav: "직접 운영하는 캘린더 서버(Baïkal, Radicale, Nextcloud …)에만 해당해요. 주소는 공백으로 구분해요. 예: dav.example.org. HTTPS가 없으면 앞에 http://를 붙인 가정 네트워크 주소만 돼요. 예: http://192.168.1.20:5232. 비워 두면 = CalDAV 꺼짐.",
    restart: "pinn.을 다시 시작하는 중 …", restartOk: "다시 시작됨 ✓", restartError: "pinn.이 응답하지 않아요. 1~2분 후 새로 고침해 주세요.",
    checkingHttps: "HTTPS 확인 중 …", checkingAll: "모두 확인 중 …",
    certificateTakes: "처음에는 보안 인증서를 받아 와요 – 1~2분 걸릴 수 있어요 …",
    httpsOk: "{0}에 연결돼요 ✓",
    httpsError: "{0}이(가) 아직 응답하지 않아요. 흔한 원인: 공유기의 DNS 리바인딩 보호(6단계), 이 기기가 집 네트워크에 없음, 또는 인증서에 시간이 조금 더 걸림. 나중에 “다시 확인”으로 시도하세요.",
    httpsOff: "HTTPS 주소가 설정되지 않았어요(DuckDNS 단계).",
    t_finished: "완료! 🎉",
    finishedText: "pinn. 설정이 끝났어요. 이제부터 이 주소로 pinn.을 열고 모든 휴대폰에 저장하세요(“앱과 기기” 참고). 다음으로 가족 관리에서 첫 가족을 만드세요.",
    checkAgain: "다시 확인", toManagement: "가족 관리로",
  };
  T.ru = {
    title: "Настройка", loading: "Загрузка настройки …",
    next: "Далее", back: "Назад", skip: "Пропустить", later: "Позже", close: "Закрыть",
    check: "Проверить", checking: "Проверка …", saving: "Сохранение …", copy: "Копировать", copied: "Скопировано ✓",
    guide: "Пошаговая инструкция", optional: "необязательно", advanced: "Дополнительно", show: "Показать",
    savedSecret: "сохранено: ••••{0}", leaveEmpty: "оставить пустым = без изменений", fromEnv: "Значение из .env или docker-compose.yaml",
    remove: "Удалить", willBeRemoved: "будет удалено при сохранении", removeQuestion: "Удалить это сохранённое значение?",
    step: "Шаг {0} из {1}", fieldError: "Пожалуйста, проверьте «{0}».", error: "Не получилось.", ok: "В порядке ✓",
    networkError: "Нет связи с pinn. – пожалуйста, убедитесь, что вы в домашней сети.",
    folderMissing: "На NAS нет папки «konfig». Пожалуйста, используйте новый docker-compose.yaml и запустите скрипт pinn-setup.sh (или «docker compose up -d»). Без этой папки настройка ничего не сможет сохранить.",
    folderReadOnly: "Папка «konfig» защищена от записи – пожалуйста, снова запустите pinn-setup.sh.",
    serverMissing: "На сервере ещё нет setupwizard.pb.js и pinn-setupwizard.js (pb_hooks).",
    detected: "Определено по адресной строке: {0}", yourAddress: "Ваш адрес pinn.:", ph_sub: "например, semya-ivanovy",
    L_PORT: "Порт HTTPS", h_port: "Меняйте, только если вы изменили порт 8443 в docker-compose.yaml.",
    requiredInfo: "Обязательны только шаги, связанные с вашим адресом. Всё остальное можно пропустить и сделать в любое время позже: Главный администратор → Настройка.",
    serverOk: "pinn. работает и может сохранять настройки ✓",
    alreadyDone: "Настройка уже завершена. Вы можете всё проверить и изменить – в конце примените через «Сохранить и запустить».",
    pleaseChoose: "Пожалуйста, выберите вариант (или «Пропустить»).",
    skipRequired: "Без этого шага не будут работать HTTPS, push-уведомления и приложение на главном экране. Всё равно пропустить?",
    requiredMissing: "Пожалуйста, заполните поля – или нажмите «Пропустить».",
    saveAndStart: "Сохранить и запустить", new: "новое", notSet: "не настроено", doneShort: "готово", open: "открыто",
    setUp: "настроено", off: "выкл.",

    t_language: "Добро пожаловать в pinn. 👋",
    i_language: "Выберите язык настройки. Он также будет использоваться для pinn. на этом устройстве – позже каждый профиль может выбрать свой язык.",

    t_start: "Что понадобится",
    i_start: "Полная настройка pinn. занимает около 20–30 минут. Каждый шаг сохраняется при нажатии «Далее» – можно прерваться в любой момент и продолжить с того же места.",
    l_start: [
      "Доступ к роутеру (у FRITZ!Box: пароль на нижней стороне устройства или ваш собственный)",
      "это устройство в домашней сети (Wi-Fi) – проще всего с компьютера, но подойдёт и телефон",
      "аккаунт Google, GitHub или Reddit для бесплатного сервиса DuckDNS",
      "необязательно: аккаунт Google для календарей Android и ИИ",
    ],

    t_address: "Как вы хотите открывать pinn.?",
    i_address: "Для push-уведомлений, приложения на главном экране и Google нужен адрес с https://.",
    c_dd: "Бесплатный адрес через DuckDNS", c_dd_d: "Рекомендуется, если своего адреса ещё нет. Следующие шаги всё объяснят.",
    c_own: "У меня уже есть свой адрес", c_own_d: "Со своим доменом и HTTPS, например через Caddy, Nginx Proxy Manager, Traefik или Cloudflare. Тогда DuckDNS не нужен.",
    h_own: "Точно так, как вы открываете pinn. в браузере: с https:// и портом, если он нужен.",
    ownError: "{0} не отвечает на этом устройстве. Проверьте, что прокси перенаправляет на http://<NAS-IP>:8090 и что сертификат действителен.",
    c_own_remote: "Не нужно, мой адрес работает и вне дома",

    t_network: "Домашняя сеть: адрес NAS",
    i_network: "pinn. должен знать адрес вашего NAS в домашней сети. Чтобы этот адрес никогда не менялся, роутер закрепляет его навсегда.",
    L_NAS_IP: "IP-адрес NAS",
    g_network: [
      "Посмотрите на адресную строку браузера: если там что-то вроде `http://192.168.178.20:8090`, то число перед двоеточием – это уже IP-адрес NAS.",
      "Иначе посмотрите в FRITZ!Box: откройте в браузере [fritz.box](http://fritz.box) и войдите с паролем FRITZ!Box.",
      "Слева откройте «Home Network» → «Network» → вкладка «Network Connections».",
      "Найдите в списке свой NAS (обычно «UGREEN…» или «DXP…») и нажмите справа на карандаш (изменить).",
      "Запишите IPv4-адрес и отметьте «Always assign this network device the same IPv4 address» → «Apply».",
      "Другие роутеры: ищите «Домашняя сеть», «LAN» или «DHCP» – часто это называется «резервирование адреса» или «статический IP». В приложении UGREEN адрес находится в разделе Панель управления → Сеть.",
    ],

    t_duckdns: "Ваш адрес с HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS – бесплатный сервис, который даёт pinn. постоянный адрес вместе с сертификатом безопасности. pinn. нужен он для push-уведомлений, приложения на главном экране и входа через Google. Проброс портов не нужен – снаружи pinn. остаётся невидимым.",
    L_DUCKDNS_SUBDOMAIN: "Поддомен (любое имя)", L_DUCKDNS_TOKEN: "Токен DuckDNS", L_PINN_ADRESSE: "Адрес pinn.",
    g_duckdns: [
      "Откройте [duckdns.org](https://www.duckdns.org).",
      "Войдите справа вверху через один из предложенных аккаунтов (например, Google, GitHub или Reddit) – своего пароля у DuckDNS нет.",
      "Введите имя в поле «sub domain», например `semya-ivanovy` (только латинские строчные буквы, цифры и дефисы), и нажмите «add domain». Если имя занято, попробуйте другое.",
      "Вверху страницы вы увидите свой «token» – длинную строку с дефисами. Выделите и скопируйте её.",
      "Вставьте сюда поддомен и токен и нажмите «Проверить». pinn. сам сообщает DuckDNS адрес вашего NAS – поле «current ip» на сайте менять не нужно.",
      "Токен – как пароль: никому его не передавайте. Если это всё же случилось: нажмите на duckdns.org «recreate token» и введите здесь новый токен.",
    ],
    test_duckdns_ok: "DuckDNS принял адрес ✓ – {0} теперь указывает на ваш NAS ({1}).",
    test_duckdns_rejected: "DuckDNS отказал. Пожалуйста, проверьте поддомен и токен – поддомен должен существовать в вашем аккаунте DuckDNS.",
    test_duckdns_network: "duckdns.org недоступен с NAS. Есть ли у NAS доступ в интернет?",
    test_duckdns_missing: "Пожалуйста, введите поддомен и токен.",
    test_duckdns_invalid: "Поддомен или токен выглядят неправильно.",
    test_duckdns_ip_missing: "Пожалуйста, сначала введите IP-адрес NAS на шаге «Домашняя сеть».",

    t_rebind: "Роутер: защита от DNS rebind",
    i_rebind: "Ваш адрес pinn. указывает на устройство в домашней сети. Многие роутеры – в том числе FRITZ!Box – блокируют это для защиты. Тогда pinn. не откроется по этому адресу. Помогает исключение ровно для этого адреса:",
    g_rebind: [
      "Откройте [fritz.box](http://fritz.box) и войдите.",
      "«Home Network» → «Network» → вкладка «Network Settings».",
      "Прокрутите в самый низ и раскройте «additional settings».",
      "В разделе «DNS Rebind Protection» в поле «Host name exceptions» введите эту строку: `{SUB}.duckdns.org`",
      "Нажмите «Apply» и – если FRITZ!Box попросит – подтвердите на устройстве.",
      "Другие роутеры: найдите в настройках «DNS rebind» и внесите тот же адрес как исключение. Если такой настройки нет, обычно ничего делать не нужно.",
    ],
    rebindDone: "Готово – исключение добавлено",

    t_remote: "Вне дома (VPN)",
    i_remote: "pinn. намеренно не открыт в интернет. Вне дома телефон безопасно подключается к дому через VPN – как будто вы в своей сети Wi-Fi. Как вы хотите это сделать?",
    c_wg: "FRITZ!Box с WireGuard", c_wg_d: "Рекомендуется, если у вас FRITZ!Box с FRITZ!OS 7.50 или новее. Бесплатно, дополнительный аккаунт не нужен.",
    c_ts: "Tailscale", c_ts_d: "Для других роутеров – или если WireGuard не работает (например, при подключении DS-Lite). Нужен бесплатный аккаунт на tailscale.com.",
    c_none: "Только дома", c_none_d: "Использовать pinn. только в домашней сети Wi-Fi. Можно добавить в любое время.",
    L_TS_AUTHKEY: "Ключ Tailscale (auth key)",
    g_wireguard: [
      "Откройте [fritz.box](http://fritz.box) и войдите. В разделе «System» → «Update» должно быть указано FRITZ!OS 7.50 или новее (если нет – обновите там).",
      "«Internet» → «Permit Access» → вкладка «VPN (WireGuard)» → «Add connection».",
      "Выберите «Simplified setup (recommended)» → «Next». На вопрос, нужно ли подключить отдельное устройство, ответьте «Yes».",
      "Введите имя телефона (например, `Телефон Анны`) → «Finish». Если FRITZ!Box просит подтверждение: нажмите кнопку на устройстве или подтвердите на телефоне.",
      "Если FRITZ!Box просит аккаунт MyFRITZ!: создайте его бесплатно – так телефон найдёт ваш роутер вне дома.",
      "Появится QR-код. Установите на телефон приложение «WireGuard»: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "В приложении WireGuard нажмите «+» → «Scan from QR code» (iPhone: «Create from QR code») → отсканируйте код с экрана → дайте имя → разрешите добавить конфигурацию VPN.",
      "Проверка: выключите на телефоне Wi-Fi, включите WireGuard и откройте {ADDRESS}.",
      "Повторите шаги начиная с «Add connection» для каждого другого телефона – каждому устройству своё подключение.",
    ],
    wgOnlyPinnTitle: "Разрешить только pinn. (например, для родственников)",
    wgOnlyPinn: "Если устройство через VPN должно видеть только pinn., а не всю домашнюю сеть: в приложении WireGuard нажмите на подключение → «Edit» → в «Allowed IPs» замените всё на `{NAS_IP}/32, {ROUTER_IP}/32` → «Save». Второй адрес – это роутер (для разрешения имён). Учтите: ограничение действует на этом устройстве.",
    wgDsLite: "Вне дома не работает? У некоторых подключений (DS-Lite, часто у кабельных и оптоволоконных) нет собственного IPv4-адреса – тогда WireGuard работает, только если у телефона вне дома есть IPv6. В этом случае используйте Tailscale.",
    g_tailscale: [
      "Откройте [login.tailscale.com](https://login.tailscale.com/start) и создайте бесплатный аккаунт (например, вход через Google, Microsoft или Apple).",
      "В консоли администратора вверху «Settings» → слева «Keys» → «Generate auth key…».",
      "Оставьте настройки по умолчанию → «Generate key» → скопируйте ключ (начинается с `tskey-auth-`) и вставьте его выше.",
      "Нажмите «Далее». Контейнер «tailscale» на NAS войдёт с ним в течение минуты.",
      "Снова в консоли Tailscale: вкладка «Machines» → у устройства «pinn» нажмите «…» → «Edit route settings…» → отметьте `{NAS_IP}/32` → «Save».",
      "Там же у «pinn» в «…» выберите «Disable key expiry» – иначе NAS придётся входить заново каждые 180 дней.",
      "Установите приложение «Tailscale» на каждый телефон ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) и войдите с тем же аккаунтом. Родственников пригласите в консоли в разделе «Users».",
      "Проверка: выключите на телефоне Wi-Fi, подключите Tailscale и откройте {ADDRESS}.",
    ],
    noRemote: "Не страшно – тогда pinn. работает в домашней сети Wi-Fi. Удалённый доступ можно добавить в любое время: Главный администратор → Настройка.",

    t_google: "Google: календари и контакты Android",
    i_google: "Необязательно. Нужно, если вы хотите видеть в pinn. календари Google (Android) или дни рождения из контактов Google. Настраивается один раз для всего сервера – затем каждый входит в pinn. со своим аккаунтом Google. Для iPhone/iCloud здесь делать ничего не нужно.",
    googleNeedsHttps: "Google нужен HTTPS-адрес из шага «DuckDNS».",
    L_REDIRECT: "Redirect URI (для Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Client ID", L_PINN_GOOGLE_CLIENT_SECRET: "Client secret",
    g_google: [
      "Откройте [console.cloud.google.com](https://console.cloud.google.com) и войдите с аккаунтом Google (в первый раз примите условия использования).",
      "Нажмите вверху на выбор проекта → «Новый проект» → имя `pinn` → «Создать». Затем выберите вверху проект «pinn».",
      "Включите три API – откройте каждый и нажмите «Включить»: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Откройте [Google Auth Platform](https://console.cloud.google.com/auth/overview) → «Начать»: название приложения `pinn.`, email поддержки = ваш адрес → аудитория «Внешние» → контактный email → согласиться → «Создать».",
      "Слева «Аудитория» → «Опубликовать приложение» → подтвердить. Важно: в статусе «Тестирование» каждое подключение Google истекает через 7 дней.",
      "Слева «Клиенты» → «Создать клиента» → тип приложения «Веб-приложение», имя `pinn.`.",
      "В «Разрешённые URI перенаправления» → «Добавить URI» и вставьте ровно этот адрес: `{REDIRECT}` → «Создать».",
      "Скопируйте Client ID и Client secret, вставьте их сюда и нажмите «Проверить». (Google показывает секрет только один раз – иначе используйте «Добавить секрет» у клиента.)",
      "При подключении Google позже покажет «Google не проверил это приложение». Для вашего частного приложения это нормально: «Дополнительные настройки» → «Перейти на страницу pinn.».",
    ],
    test_google_ok: "Google знает этого клиента ✓",
    test_google_uri: "Client ID и секрет верны, но у клиента нет redirect URI: {0}",
    test_google_invalid: "Google не узнаёт этот Client ID или секрет – пожалуйста, скопируйте их ещё раз.",
    test_google_network: "Google недоступен с NAS.",
    test_google_missing: "Пожалуйста, введите Client ID и Client secret.",

    t_ai: "ИИ для рецептов (Google Gemini)",
    i_ai: "Необязательно. ИИ гораздо лучше считывает рецепты из текста, фотографий, PDF и ссылок и находит ваш календарь вывоза мусора. Ключ бесплатный и остаётся на NAS – приложения никогда не обращаются к Google напрямую.",
    L_PINN_GEMINI_KEY: "API-ключ Gemini", L_PINN_GEMINI_MODELL: "Фиксированная модель",
    h_model: "Пусто = автоматически текущая модель Flash.",
    g_ai: [
      "Откройте [aistudio.google.com/apikey](https://aistudio.google.com/apikey) и войдите с аккаунтом Google.",
      "Нажмите «Create API key». Если Google спросит проект, выберите проект «pinn» из предыдущего шага или создайте новый.",
      "Скопируйте ключ (обычно начинается с `AIza` или `AQ.`), вставьте его сюда и нажмите «Проверить».",
      "Полезно знать: в бесплатном тарифе Google может использовать отправленные тексты рецептов для улучшения своих сервисов.",
    ],
    test_gemini_ok: "Ключ действителен ✓",
    test_gemini_invalid: "Google отклоняет ключ – пожалуйста, скопируйте его ещё раз.",
    test_gemini_blocked: "Ключ заблокирован для Gemini API. Пожалуйста, создайте новый ключ в AI Studio.",
    test_gemini_network: "Google недоступен с NAS.",
    test_gemini_missing: "Пожалуйста, введите ключ.",

    t_location: "Геолокация (Семья → местоположение)",
    i_location: "Необязательно. Телефоны передают местоположение прямо в pinn. – здесь ничего вводить не нужно. Контейнер «traccar» нужен только для GPS-трекеров с SIM-картой.",
    l_location: [
      "Передача местоположения работает прямо в pinn. (Семья → Геолокация). Чтобы отправлять данные и при закрытом pinn., установите приложение «Traccar Client» – оно отправляет прямо в pinn.",
      "Позже pinn. покажет адрес сервера и ID устройства для каждого человека в разделе Семья → ⚙︎ Геолокация.",
      "Вне дома телефону нужен VPN из шага «Вне дома».",
      "GPS-трекеры с SIM-картой (например, на ошейнике собаки) отправляют данные из мобильной сети – для этого нужен проброс порта в роутере. pinn. покажет инструкцию при добавлении трекера.",
    ],
    appTraccar: "Приложение «Traccar Client»:",
    h_traccar: "Заполняйте, только если вы уже сами создали аккаунт в Traccar. Пусто = pinn. создаст его сам.",
    L_PINN_TRACCAR_EMAIL: "Email Traccar", L_PINN_TRACCAR_PASSWORT: "Пароль Traccar",
    test_traccar_ok: "Traccar работает ✓",
    test_traccar_unreachable: "Контейнер «traccar» не запущен – для телефонов он не нужен. Только для GPS-трекеров: добавьте в файл .env строку COMPOSE_PROFILES=tracker.",

    t_ha: "Умный дом: Home Assistant",
    i_ha: "Необязательно. Где работает ваш Home Assistant?",
    c_ha_none: "Без Home Assistant",
    c_ha_device: "На отдельном устройстве", c_ha_device_d: "например, Raspberry Pi или Home Assistant Green.",
    c_ha_vm: "Как виртуальная машина на этом NAS", c_ha_vm_d: "Тогда pinn. настроит небольшой сетевой обход – иначе NAS не достучится до ВМ.",
    haDeviceInfo: "Здесь ничего вводить не нужно. Каждая семья настраивает подключение в pinn. в разделе Настройки → Умный дом.",
    L_HA_IP: "IP-адрес Home Assistant", L_HILFS_IP: "Свободный вспомогательный адрес", L_NAS_NETZWERKKARTE: "Сетевой интерфейс NAS",
    h_interface: "«auto» = pinn. сам определит сетевой интерфейс.",
    g_ha: [
      "IP Home Assistant: в Home Assistant «Настройки» → «Система» → «Сеть» – или найдите устройство «homeassistant» в FRITZ!Box в разделе «Home Network» → «Network». Там же отметьте «always assign the same IPv4 address».",
      "Вспомогательный адрес: адрес в домашней сети, который не использует ни одно устройство и который роутер никогда не выдаёт. В FRITZ!Box в «Home Network» → «Network» → «Network Settings» → «IPv4 settings» виден диапазон, который выдаёт роутер (например, от .20 до .200). Выберите адрес выше него, например `{SUGGESTION}`.",
      "Нажмите «Далее» – контейнер «ha-netz» настроит обход в течение минуты. «Проверить» покажет, достучится ли pinn. до Home Assistant.",
      "Токен доступа Home Assistant каждая семья вводит позже в pinn. в разделе Настройки → Умный дом.",
    ],
    haActive: "Обход активен через {0} (вспомогательный адрес {1}) ✓", haWaiting: "Обход ждёт настроек.", haError: "Не удалось настроить обход (сетевой интерфейс: {0}).",
    test_homeassistant_ok: "Home Assistant доступен ✓",
    test_homeassistant_unreachable: "Home Assistant (пока) недоступен. После «Далее» подождите до минуты и проверьте снова.",
    test_homeassistant_missing: "Пожалуйста, введите IP-адрес Home Assistant.",

    t_apps: "Приложения и устройства",
    i_apps: "Почти готово! Вот что нужно членам семьи на телефонах:",
    a_home_t: "pinn. на главном экране (для всех)",
    a_home: [
      "iPhone/iPad: откройте {ADDRESS} в Safari → значок «Поделиться» (квадрат со стрелкой) → «На экран «Домой»» → «Добавить». Только так работают push-уведомления (iOS 16.4 или новее).",
      "Android: откройте {ADDRESS} в Chrome → ⋮ справа вверху → «Установить приложение» или «Добавить на главный экран».",
      "Всегда используйте адрес https – не адрес с :8090.",
    ],
    a_vpn: "Для использования вне дома – настройка в шаге «Вне дома»:",
    a_traccar: "Только для геолокации:",
    a_icloud_t: "Календарь iCloud (iPhone)",
    a_icloud: "Каждая семья сама подключает свой календарь iCloud в pinn. в разделе Настройки → Календарь. Для этого нужен пароль приложения: [account.apple.com](https://account.apple.com) → «Вход и безопасность» → «Пароли приложений» → «+» → имя `pinn.` → введите показанный пароль (xxxx-xxxx-xxxx-xxxx) в pinn.",
    a_push_t: "Push-уведомления",
    a_push: "Каждый включает их в pinn. в разделе Настройки → Уведомления → «Включить на этом устройстве» – на iPhone только в приложении с главного экрана.",

    t_summary: "Итог",
    i_summary: "Проверьте данные. По кнопке «Сохранить и запустить» pinn. применит всё и один раз ненадолго перезапустится (примерно 10–20 секунд).",
    S_ADDRESS: "Адрес", S_REBIND: "Исключение DNS rebind", S_REMOTE: "Вне дома", S_AI: "ИИ", S_LOCATION: "Геолокация",
    L_PINN_PUSH_KONTAKT: "Контакт для push-сервисов",
    h_push: "Apple и Google требуют контактный адрес (email) для push-уведомлений. Пусто = pinn. использует свой адрес.",
    L_PINN_CALDAV_HOSTS: "Разрешённые серверы CalDAV",
    h_caldav: "Только для собственных серверов календаря (Baïkal, Radicale, Nextcloud …). Адреса разделяйте пробелами, например dav.example.org. Без HTTPS — только адреса домашней сети с http:// в начале, например http://192.168.1.20:5232. Пусто = CalDAV выключен.",
    restart: "pinn. перезапускается …", restartOk: "перезапущен ✓", restartError: "pinn. не отвечает. Пожалуйста, перезагрузите страницу через минуту-другую.",
    checkingHttps: "Проверка HTTPS …", checkingAll: "Проверка всего …",
    certificateTakes: "Сертификат безопасности запрашивается в первый раз – это может занять 1–2 минуты …",
    httpsOk: "{0} доступен ✓",
    httpsError: "{0} пока не отвечает. Частые причины: защита от DNS rebind в роутере (шаг 6), это устройство не в домашней сети, или сертификату нужно чуть больше времени. Проверьте позже через «Проверить снова».",
    httpsOff: "HTTPS-адрес не настроен (шаг DuckDNS).",
    t_finished: "Готово! 🎉",
    finishedText: "pinn. настроен. Теперь открывайте pinn. по этому адресу и сохраните его на всех телефонах (см. «Приложения и устройства»). Затем создайте первую семью в управлении семьями.",
    checkAgain: "Проверить снова", toManagement: "К управлению семьями",
  };

  // Dutch (since 1.123.11, enabled in the app since 1.123.12)
  T.nl = {
    title: "Installatie", loading: "Installatie wordt geladen …",
    next: "Volgende", back: "Terug", skip: "Overslaan", later: "Later", close: "Sluiten",
    check: "Controleren", checking: "Controleren …", saving: "Opslaan …", copy: "Kopiëren", copied: "Gekopieerd ✓",
    guide: "Stap-voor-stap-handleiding", optional: "optioneel", advanced: "Geavanceerd", show: "Tonen",
    savedSecret: "opgeslagen: ••••{0}", leaveEmpty: "leeg laten = ongewijzigd", fromEnv: "Waarde uit de .env of docker-compose.yaml",
    remove: "Verwijderen", willBeRemoved: "wordt bij het opslaan verwijderd", removeQuestion: "Deze opgeslagen waarde verwijderen?",
    step: "Stap {0} van {1}", fieldError: "Controleer “{0}”.", error: "Dat is niet gelukt.", ok: "In orde ✓",
    networkError: "Geen verbinding met pinn. – controleer of je op je thuisnetwerk zit.",
    folderMissing: "De map “konfig” ontbreekt op de NAS. Gebruik de nieuwe docker-compose.yaml en start het script pinn-setup.sh (of “docker compose up -d”). Zonder deze map kan de installatie niets opslaan.",
    folderReadOnly: "De map “konfig” is alleen-lezen – start pinn-setup.sh opnieuw.",
    serverMissing: "Op de server ontbreken nog setupwizard.pb.js en pinn-setupwizard.js (pb_hooks).",
    detected: "Herkend uit de adresbalk: {0}", yourAddress: "Jouw pinn.-adres:", ph_sub: "bijv. familie-jansen",
    L_PORT: "HTTPS-poort", h_port: "Wijzig dit alleen als je poort 8443 in de docker-compose.yaml hebt aangepast.",
    requiredInfo: "Alleen de stappen voor je adres zijn verplicht. Al het andere kun je overslaan en altijd later doen: hoofdbeheerder → Installatie.",
    serverOk: "pinn. draait en kan de instellingen opslaan ✓",
    alreadyDone: "De installatie is al afgerond. Je kunt alles controleren en wijzigen – bevestig het aan het eind met “Opslaan & starten”.",
    pleaseChoose: "Kies een mogelijkheid (of “Overslaan”).",
    skipRequired: "Zonder deze stap werken HTTPS, pushmeldingen en de app op het beginscherm niet. Toch overslaan?",
    requiredMissing: "Vul de velden in – of kies “Overslaan”.",
    saveAndStart: "Opslaan & starten", new: "nieuw", notSet: "niet ingesteld", doneShort: "klaar", open: "open",
    setUp: "ingesteld", off: "uit",

    t_language: "Welkom bij pinn. 👋",
    i_language: "Kies de taal voor de installatie. Die geldt daarna ook voor pinn. op dit apparaat – elk profiel kan later zijn eigen taal kiezen.",

    t_start: "Wat je nodig hebt",
    i_start: "pinn. is in ongeveer 20–30 minuten helemaal ingesteld. Elke stap wordt opgeslagen zodra je op “Volgende” tikt – je kunt dus op elk moment stoppen en later verdergaan waar je gebleven was.",
    l_start: [
      "Toegang tot je router (bij een FRITZ!Box: het wachtwoord onder op de box of je eigen wachtwoord)",
      "dit apparaat op je thuisnetwerk (wifi) – een computer is het makkelijkst, maar een telefoon werkt ook",
      "een Google-, GitHub- of Reddit-account voor de gratis dienst DuckDNS",
      "optioneel: een Google-account voor Android-agenda’s en de AI",
    ],

    t_address: "Hoe wil je pinn. openen?",
    i_address: "Voor pushmeldingen, de app op het beginscherm en Google heeft pinn. een adres met https:// nodig.",
    c_dd: "Gratis adres via DuckDNS", c_dd_d: "Aanbevolen als je nog geen eigen adres hebt. De volgende stappen helpen je op weg.",
    c_own: "Ik heb al een eigen adres", c_own_d: "Met je eigen domein en HTTPS, bijvoorbeeld via Caddy, Nginx Proxy Manager, Traefik of Cloudflare. DuckDNS heb je dan niet nodig.",
    h_own: "Precies zoals je pinn. in de browser opent, met https:// en de poort als dat nodig is.",
    ownError: "{0} reageert niet op dit apparaat. Controleer of je proxy doorstuurt naar http://<NAS-IP>:8090 en of het certificaat geldig is.",
    c_own_remote: "Niet nodig, mijn adres werkt ook onderweg",

    t_network: "Thuisnetwerk: adres van de NAS",
    i_network: "pinn. moet het adres van je NAS op je thuisnetwerk kennen. Zodat dit adres nooit verandert, reserveert de router het blijvend.",
    L_NAS_IP: "IP-adres van de NAS",
    g_network: [
      "Kijk in de adresbalk van je browser: staat daar iets als `http://192.168.178.20:8090`, dan is het getal vóór de dubbele punt al het IP-adres van de NAS.",
      "Anders kijk je in je FRITZ!Box: open [fritz.box](http://fritz.box) in de browser en log in met het FRITZ!Box-wachtwoord.",
      "Open links “Thuisnetwerk” → “Netwerk” → tabblad “Netwerkverbindingen”.",
      "Zoek je NAS in de lijst (meestal “UGREEN…” of “DXP…”) en tik rechts op het potlood (bewerken).",
      "Noteer het IPv4-adres en vink “Dit netwerkapparaat altijd hetzelfde IPv4-adres toewijzen” aan → “Toepassen”.",
      "Andere routers: zoek naar “Thuisnetwerk”, “LAN” of “DHCP” – vaak heet het “adres reserveren” of “vast IP-adres”. In de UGREEN-app vind je het adres onder Configuratiescherm → Netwerk.",
    ],

    t_duckdns: "Jouw adres met HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS is een gratis dienst die pinn. een vast adres met beveiligingscertificaat geeft. pinn. heeft dit nodig voor pushmeldingen, de app op het beginscherm en inloggen met Google. Poorten openzetten in de router is niet nodig – pinn. blijft van buitenaf onzichtbaar.",
    L_DUCKDNS_SUBDOMAIN: "Subdomein (een naam naar keuze)", L_DUCKDNS_TOKEN: "DuckDNS-token", L_PINN_ADRESSE: "pinn.-adres",
    g_duckdns: [
      "Open [duckdns.org](https://www.duckdns.org).",
      "Log rechtsboven in met een van de aangeboden accounts (bijv. Google, GitHub of Reddit) – DuckDNS heeft geen eigen wachtwoord.",
      "Typ een naam in het veld “sub domain”, bijv. `familie-jansen` (alleen kleine letters, cijfers en streepjes), en tik op “add domain”. Is de naam al vergeven, probeer dan een andere.",
      "Bovenaan de pagina zie je je “token” – een lange reeks met streepjes. Selecteer en kopieer die.",
      "Plak subdomein en token hier en tik op “Controleren”. pinn. meldt het adres van je NAS zelf bij DuckDNS aan – het veld “current ip” op de website hoef je niet te wijzigen.",
      "Het token is net een wachtwoord – deel het niet. Is dat toch gebeurd: tik op duckdns.org op “recreate token” en vul hier het nieuwe token in.",
    ],
    test_duckdns_ok: "DuckDNS heeft het adres geaccepteerd ✓ – {0} wijst nu naar je NAS ({1}).",
    test_duckdns_rejected: "DuckDNS weigerde. Controleer subdomein en token – het subdomein moet in je DuckDNS-account bestaan.",
    test_duckdns_network: "duckdns.org is vanaf de NAS niet bereikbaar. Heeft de NAS internettoegang?",
    test_duckdns_missing: "Vul subdomein en token in.",
    test_duckdns_invalid: "Subdomein of token lijkt niet te kloppen.",
    test_duckdns_ip_missing: "Vul eerst in de stap “Thuisnetwerk” het IP-adres van de NAS in.",

    t_rebind: "Router: DNS-rebind-bescherming",
    i_rebind: "Je pinn.-adres wijst naar een apparaat op je thuisnetwerk. Veel routers – ook de FRITZ!Box – blokkeren dat ter bescherming. Dan opent pinn. niet via het adres. Een uitzondering voor precies dit adres lost dat op:",
    g_rebind: [
      "Open [fritz.box](http://fritz.box) en log in.",
      "“Thuisnetwerk” → “Netwerk” → tabblad “Netwerkinstellingen”.",
      "Scrol helemaal naar beneden en klap “Extra instellingen” open.",
      "Vul bij “DNS-rebind-bescherming” onder “Hostnaamuitzonderingen” deze regel in: `{SUB}.duckdns.org`",
      "Tik op “Toepassen” en bevestig – als de FRITZ!Box erom vraagt – op de box.",
      "Andere routers: zoek in de instellingen naar “DNS rebind” en voer hetzelfde adres in als uitzondering. Bestaat zo’n instelling niet, dan hoef je meestal niets te doen.",
    ],
    rebindDone: "Klaar – de uitzondering is toegevoegd",

    t_remote: "Onderweg gebruiken (VPN)",
    i_remote: "pinn. staat bewust niet open naar internet. Onderweg maakt de telefoon via VPN een veilige verbinding met je huis – alsof je op je wifi zit. Hoe wil je dat doen?",
    c_wg: "FRITZ!Box met WireGuard", c_wg_d: "Aanbevolen met een FRITZ!Box met FRITZ!OS 7.50 of nieuwer. Gratis, geen extra account nodig.",
    c_ts: "Tailscale", c_ts_d: "Voor andere routers – of als WireGuard niet werkt (bijv. bij DS-Lite-aansluitingen). Vereist een gratis account op tailscale.com.",
    c_none: "Alleen thuis", c_none_d: "pinn. alleen op je thuiswifi gebruiken. Is altijd later toe te voegen.",
    L_TS_AUTHKEY: "Tailscale-sleutel (auth key)",
    g_wireguard: [
      "Open [fritz.box](http://fritz.box) en log in. Onder “Systeem” → “Update” moet FRITZ!OS 7.50 of nieuwer staan (update anders eerst).",
      "“Internet” → “Toegang toestaan” → tabblad “VPN (WireGuard)” → “Verbinding toevoegen”.",
      "Kies “Vereenvoudigde instelling (aanbevolen)” → “Volgende”. Op de vraag of één apparaat moet worden verbonden kies je “Ja”.",
      "Geef de telefoon een naam (bijv. `Telefoon van Anna`) → “Voltooien”. Vraagt de FRITZ!Box om bevestiging: druk op een knop op de box of bevestig op de telefoon.",
      "Vraagt de FRITZ!Box om een MyFRITZ!-account: maak die gratis aan – zo vindt de telefoon je box onderweg.",
      "Er verschijnt een QR-code. Installeer de app “WireGuard” op de telefoon: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "Tik in de WireGuard-app op “+” → “Scan from QR code” (iPhone: “Create from QR code”) → scan de code op het scherm → geef de verbinding een naam → sta toe dat de VPN-configuratie wordt toegevoegd.",
      "Test: zet wifi op de telefoon uit, zet WireGuard aan en open {ADDRESS}.",
      "Herhaal de stappen vanaf “Verbinding toevoegen” voor elke andere telefoon – elk apparaat krijgt zijn eigen verbinding.",
    ],
    wgOnlyPinnTitle: "Alleen pinn. toestaan (bijv. voor familieleden)",
    wgOnlyPinn: "Moet een apparaat via de VPN alleen pinn. kunnen bereiken en niet je hele thuisnetwerk: tik in de WireGuard-app op de verbinding → “Bewerken” → vervang onder “Allowed IPs” alles door `{NAS_IP}/32, {ROUTER_IP}/32` → “Opslaan”. Het tweede adres is de router (voor naamomzetting). Let op: de beperking geldt op dat apparaat.",
    wgDsLite: "Werkt het onderweg niet? Sommige aansluitingen (DS-Lite, gangbaar bij kabel en glasvezel) hebben geen eigen IPv4-adres – dan werkt WireGuard alleen als de telefoon onderweg IPv6 heeft. Gebruik in dat geval Tailscale.",
    g_tailscale: [
      "Open [login.tailscale.com](https://login.tailscale.com/start) en maak een gratis account aan (bijv. inloggen met Google, Microsoft of Apple).",
      "Kies in de beheerconsole bovenaan “Settings” → links “Keys” → “Generate auth key…”.",
      "Laat de standaardwaarden staan → “Generate key” → kopieer de sleutel (begint met `tskey-auth-`) en plak die hierboven.",
      "Tik op “Volgende”. De container “tailscale” op de NAS gebruikt de sleutel om binnen een minuut in te loggen.",
      "Terug in de Tailscale-beheerconsole: tabblad “Machines” → tik bij het apparaat “pinn” op “…” → “Edit route settings…” → vink `{NAS_IP}/32` aan → “Save”.",
      "Kies bij “pinn” onder “…” ook “Disable key expiry” – anders moet de NAS elke 180 dagen opnieuw inloggen.",
      "Installeer de app “Tailscale” op elke telefoon ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) en log in met hetzelfde account. Nodig familieleden uit onder “Users” in de beheerconsole.",
      "Test: zet wifi op de telefoon uit, maak verbinding met Tailscale en open {ADDRESS}.",
    ],
    noRemote: "Geen probleem – pinn. werkt dan op je thuiswifi. Toegang van buitenaf kun je altijd toevoegen onder hoofdbeheerder → Installatie.",

    t_google: "Google: Android-agenda’s & contacten",
    i_google: "Optioneel. Nodig als je Google-agenda’s (Android) of verjaardagen uit Google-contacten in pinn. wilt zien. Dit wordt één keer voor de hele server ingesteld – daarna logt ieder met zijn eigen Google-account in bij pinn. Voor iPhone/iCloud hoef je hier niets te doen.",
    googleNeedsHttps: "Google heeft het HTTPS-adres uit de stap “DuckDNS” nodig.",
    L_REDIRECT: "Redirect-URI (voor de Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Client-ID", L_PINN_GOOGLE_CLIENT_SECRET: "Client secret",
    g_google: [
      "Open [console.cloud.google.com](https://console.cloud.google.com) en log in met een Google-account (accepteer de eerste keer de gebruiksvoorwaarden).",
      "Tik bovenaan op de projectkiezer → “Nieuw project” → naam `pinn` → “Maken”. Selecteer daarna bovenaan het project “pinn”.",
      "Schakel drie API’s in – open ze stuk voor stuk en tik op “Inschakelen”: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Open [Google Auth Platform](https://console.cloud.google.com/auth/overview) → “Aan de slag”: appnaam `pinn.`, e-mailadres voor ondersteuning = jouw adres → doelgroep “Extern” → contact-e-mailadres → akkoord → “Maken”.",
      "Kies links “Doelgroep” → “App publiceren” → bevestig. Belangrijk: in de status “Testen” verloopt elke Google-verbinding na 7 dagen.",
      "Kies links “Clients” → “Client maken” → toepassingstype “Webtoepassing”, naam `pinn.`.",
      "Kies onder “Geautoriseerde omleidings-URI’s” → “URI toevoegen” en plak precies dit adres: `{REDIRECT}` → “Maken”.",
      "Kopieer client-ID en client secret, plak ze hier en tik op “Controleren”. (Google toont het secret maar één keer – gebruik anders “Secret toevoegen” bij de client.)",
      "Bij het later verbinden toont Google “Google heeft deze app niet geverifieerd”. Dat is normaal voor je eigen privé-app: “Geavanceerd” → “Doorgaan naar pinn.”.",
    ],
    test_google_ok: "Google kent deze client ✓",
    test_google_uri: "Client-ID en secret kloppen, maar de redirect-URI ontbreekt in de client: {0}",
    test_google_invalid: "Google herkent deze client-ID of dit secret niet – kopieer ze opnieuw.",
    test_google_network: "Google is vanaf de NAS niet bereikbaar.",
    test_google_missing: "Vul client-ID en client secret in.",

    t_ai: "AI voor recepten (Google Gemini)",
    i_ai: "Optioneel. De AI leest recepten uit tekst, foto’s, pdf’s en links veel beter uit en vindt je afvalkalender. De sleutel is gratis en blijft op de NAS – de apps praten nooit rechtstreeks met Google.",
    L_PINN_GEMINI_KEY: "Gemini-API-sleutel", L_PINN_GEMINI_MODELL: "Vast model",
    h_model: "Leeg = automatisch het actuele Flash-model.",
    g_ai: [
      "Open [aistudio.google.com/apikey](https://aistudio.google.com/apikey) en log in met een Google-account.",
      "Tik op “Create API key”. Vraagt Google om een project, kies dan het project “pinn” uit de vorige stap of maak een nieuw project aan.",
      "Kopieer de sleutel (begint meestal met `AIza` of `AQ.`), plak die hier en tik op “Controleren”.",
      "Goed om te weten: in de gratis variant mag Google de ingestuurde receptteksten gebruiken om zijn diensten te verbeteren.",
    ],
    test_gemini_ok: "Sleutel is geldig ✓",
    test_gemini_invalid: "Google weigert de sleutel – kopieer hem opnieuw.",
    test_gemini_blocked: "De sleutel is geblokkeerd voor de Gemini-API. Maak in AI Studio een nieuwe sleutel aan.",
    test_gemini_network: "Google is vanaf de NAS niet bereikbaar.",
    test_gemini_missing: "Vul de sleutel in.",

    t_location: "Locatie (Gezin → live locaties)",
    i_location: "Optioneel. Telefoons delen hun locatie rechtstreeks in pinn. – hier hoef je niets in te vullen. De container “traccar” is alleen nodig voor gps-trackers met een simkaart.",
    l_location: [
      "Locatie delen werkt rechtstreeks in pinn. (Gezin → Locatie). Wil je blijven doorsturen terwijl pinn. gesloten is, installeer dan de app “Traccar Client” – die stuurt rechtstreeks naar pinn.",
      "pinn. toont later per persoon het serveradres en de apparaat-ID onder Gezin → ⚙︎ Locatie.",
      "Onderweg heeft de telefoon de VPN uit de stap “Onderweg gebruiken” nodig.",
      "Gps-trackers met een simkaart (bijv. aan een hondenhalsband) sturen via het mobiele netwerk – dat vereist poortdoorsturing in de router. pinn. toont de instructies zodra je de tracker toevoegt.",
    ],
    appTraccar: "App “Traccar Client”:",
    h_traccar: "Alleen invullen als je zelf al een account in Traccar hebt aangemaakt. Leeg = pinn. maakt er zelf een.",
    L_PINN_TRACCAR_EMAIL: "Traccar-e-mailadres", L_PINN_TRACCAR_PASSWORT: "Traccar-wachtwoord",
    test_traccar_ok: "Traccar draait ✓",
    test_traccar_unreachable: "De container “traccar” draait niet – voor telefoons is die niet nodig. Alleen voor gps-trackers: voeg COMPOSE_PROFILES=tracker toe aan het bestand .env.",

    t_ha: "Smart home: Home Assistant",
    i_ha: "Optioneel. Waar draait je Home Assistant?",
    c_ha_none: "Geen Home Assistant",
    c_ha_device: "Op een apart apparaat", c_ha_device_d: "bijv. Raspberry Pi of Home Assistant Green.",
    c_ha_vm: "Als virtuele machine op deze NAS", c_ha_vm_d: "Dan richt pinn. een kleine netwerkomweg in – anders kan de NAS de VM niet bereiken.",
    haDeviceInfo: "Hier hoef je niets in te vullen. Elk gezin stelt de verbinding in pinn. in onder Instellingen → Smart home.",
    L_HA_IP: "IP-adres van Home Assistant", L_HILFS_IP: "Vrij hulpadres", L_NAS_NETZWERKKARTE: "Netwerkinterface van de NAS",
    h_interface: "“auto” = pinn. herkent de netwerkinterface zelf.",
    g_ha: [
      "IP van Home Assistant: in Home Assistant “Instellingen” → “Systeem” → “Netwerk” – of zoek het apparaat “homeassistant” in de FRITZ!Box onder “Thuisnetwerk” → “Netwerk”. Vink daar ook “altijd hetzelfde IPv4-adres toewijzen” aan.",
      "Hulpadres: een adres op je thuisnetwerk dat geen enkel apparaat gebruikt en dat de router nooit uitdeelt. In de FRITZ!Box toont “Thuisnetwerk” → “Netwerk” → “Netwerkinstellingen” → “IPv4-instellingen” het bereik dat de router uitdeelt (bijv. .20 tot .200). Kies een adres erboven, bijv. `{SUGGESTION}`.",
      "Tik op “Volgende” – de container “ha-netz” richt de omweg binnen een minuut in. “Controleren” toont of pinn. Home Assistant kan bereiken.",
      "Elk gezin voert het toegangstoken van Home Assistant later in pinn. in onder Instellingen → Smart home.",
    ],
    haActive: "Omweg actief via {0} (hulpadres {1}) ✓", haWaiting: "De omweg wacht op de instellingen.", haError: "De omweg kon niet worden ingericht (netwerkinterface: {0}).",
    test_homeassistant_ok: "Home Assistant is bereikbaar ✓",
    test_homeassistant_unreachable: "Home Assistant is (nog) niet bereikbaar. Wacht na “Volgende” maximaal een minuut en controleer opnieuw.",
    test_homeassistant_missing: "Vul het IP-adres van Home Assistant in.",

    t_apps: "Apps & apparaten",
    i_apps: "Bijna klaar! Dit hebben gezinsleden nodig op hun telefoon:",
    a_home_t: "pinn. op het beginscherm (voor iedereen)",
    a_home: [
      "iPhone/iPad: open {ADDRESS} in Safari → deelicoon (vierkant met pijl) → “Zet op beginscherm” → “Voeg toe”. Alleen zo werken pushmeldingen (iOS 16.4 of nieuwer).",
      "Android: open {ADDRESS} in Chrome → ⋮ rechtsboven → “App installeren” of “Toevoegen aan startscherm”.",
      "Gebruik altijd het https-adres – niet het adres met :8090.",
    ],
    a_vpn: "Voor onderweg – instellen zie stap “Onderweg gebruiken”:",
    a_traccar: "Alleen voor locatiebepaling:",
    a_icloud_t: "iCloud-agenda (iPhone)",
    a_icloud: "Elk gezin koppelt zijn iCloud-agenda zelf in pinn. onder Instellingen → Agenda. Hiervoor is een app-specifiek wachtwoord nodig: [account.apple.com](https://account.apple.com) → “Inloggen en beveiliging” → “App-specifieke wachtwoorden” → “+” → naam `pinn.` → voer het getoonde wachtwoord (xxxx-xxxx-xxxx-xxxx) in pinn. in.",
    a_push_t: "Pushmeldingen",
    a_push: "Ieder schakelt ze zelf in pinn. in onder Instellingen → Meldingen → “Op dit apparaat activeren” – op de iPhone alleen in de app vanaf het beginscherm.",

    t_summary: "Samenvatting",
    i_summary: "Controleer de gegevens. Met “Opslaan & starten” past pinn. alles toe en start één keer kort opnieuw op (ongeveer 10–20 seconden).",
    S_ADDRESS: "Adres", S_REBIND: "DNS-rebind-uitzondering", S_REMOTE: "Onderweg", S_AI: "AI", S_LOCATION: "Locatie",
    L_PINN_PUSH_KONTAKT: "Contactadres voor pushdiensten",
    h_push: "Apple en Google vereisen voor pushmeldingen een contactadres (e-mail). Leeg = pinn. gebruikt een eigen adres.",
    L_PINN_CALDAV_HOSTS: "Toegestane CalDAV-servers",
    h_caldav: "Alleen voor je eigen agendaservers (Baïkal, Radicale, Nextcloud …). Adressen scheiden met spaties, bijv. dav.example.org. Zonder HTTPS alleen thuisnetwerkadressen met http:// ervoor, bijv. http://192.168.1.20:5232. Leeg = CalDAV uit.",
    restart: "pinn. start opnieuw op …", restartOk: "opnieuw opgestart ✓", restartError: "pinn. reageert niet. Laad de pagina over een minuut of twee opnieuw.",
    checkingHttps: "HTTPS controleren …", checkingAll: "Alles controleren …",
    certificateTakes: "Het beveiligingscertificaat wordt de eerste keer opgehaald – dat kan 1–2 minuten duren …",
    httpsOk: "{0} is bereikbaar ✓",
    httpsError: "{0} reageert nog niet. Vaak voorkomende oorzaken: DNS-rebind-bescherming in de router (stap 6), dit apparaat zit niet op het thuisnetwerk, of het certificaat heeft nog even nodig. Test later opnieuw met “Opnieuw controleren”.",
    httpsOff: "Geen HTTPS-adres ingesteld (stap DuckDNS).",
    t_finished: "Gelukt! 🎉",
    finishedText: "pinn. is ingesteld. Open pinn. voortaan via dit adres en bewaar het op alle telefoons (zie “Apps & apparaten”). Maak daarna in het gezinsbeheer je eerste gezin aan.",
    checkAgain: "Opnieuw controleren", toManagement: "Naar gezinsbeheer",
  };

  // Turkish (since 1.130.12, enabled in the app since 1.131.0)
  T.tr = {
    title: "Kurulum", loading: "Kurulum yükleniyor …",
    next: "İleri", back: "Geri", skip: "Atla", later: "Sonra", close: "Kapat",
    check: "Kontrol et", checking: "Kontrol ediliyor …", saving: "Kaydediliyor …", copy: "Kopyala", copied: "Kopyalandı ✓",
    guide: "Adım adım kılavuz", optional: "isteğe bağlı", advanced: "Gelişmiş", show: "Göster",
    savedSecret: "kayıtlı: ••••{0}", leaveEmpty: "boş bırak = değişmez", fromEnv: ".env veya docker-compose.yaml dosyasındaki değer",
    remove: "Kaldır", willBeRemoved: "kaydederken kaldırılacak", removeQuestion: "Bu kayıtlı değer kaldırılsın mı?",
    step: "Adım {0} / {1}", fieldError: "Lütfen “{0}” alanını kontrol et.", error: "Olmadı.", ok: "Tamam ✓",
    networkError: "pinn. ile bağlantı yok – lütfen ev ağında olduğundan emin ol.",
    folderMissing: "NAS'ta “konfig” klasörü yok. Lütfen yeni docker-compose.yaml dosyasını kullan ve pinn-setup.sh betiğini çalıştır (veya “docker compose up -d”). Bu klasör olmadan kurulum hiçbir şeyi kaydedemez.",
    folderReadOnly: "“konfig” klasörü salt okunur – lütfen pinn-setup.sh betiğini yeniden çalıştır.",
    serverMissing: "setupwizard.pb.js ve pinn-setupwizard.js (pb_hooks) sunucuda hâlâ eksik.",
    detected: "Adres çubuğundan algılandı: {0}", yourAddress: "pinn. adresin:", ph_sub: "örn. yilmaz-ailesi",
    L_PORT: "HTTPS bağlantı noktası", h_port: "Bunu yalnızca docker-compose.yaml içindeki 8443 numaralı bağlantı noktasını değiştirdiysen değiştir.",
    requiredInfo: "Yalnızca adresinle ilgili adımlar zorunludur. Diğer her şeyi atlayıp istediğin zaman geri dönebilirsin: Ana yönetici → Kurulum.",
    serverOk: "pinn. çalışıyor ve ayarları kaydedebiliyor ✓",
    alreadyDone: "Kurulum zaten tamamlandı. Her şeyi kontrol edip değiştirebilirsin – en sonda “Kaydet ve başlat” ile uygula.",
    pleaseChoose: "Lütfen bir seçenek seç (veya “Atla”).",
    skipRequired: "Bu adım olmadan HTTPS, anlık bildirimler ve ana ekran uygulaması çalışmaz. Yine de atlansın mı?",
    requiredMissing: "Lütfen alanları doldur – ya da “Atla” düğmesine dokun.",
    saveAndStart: "Kaydet ve başlat", new: "yeni", notSet: "kurulmadı", doneShort: "tamam", open: "açık",
    setUp: "kuruldu", off: "kapalı",

    t_language: "pinn.'e hoş geldin 👋",
    i_language: "Kurulum için dili seç. Bu dil, bu cihazdaki pinn. için de kullanılır – her profil daha sonra kendi dilini seçebilir.",

    t_start: "İhtiyacın olanlar",
    i_start: "pinn. yaklaşık 20–30 dakikada tamamen kurulur. Her adım “İleri” düğmesine dokunduğunda kaydedilir – yani istediğin zaman durup kaldığın yerden devam edebilirsin.",
    l_start: [
      "Yönlendiricine erişim (FRITZ!Box için: kutunun altındaki şifre veya kendi şifren)",
      "ev ağına (Wi-Fi) bağlı bu cihaz – en kolayı bilgisayar, ama telefon da olur",
      "ücretsiz DuckDNS hizmeti için bir Google, GitHub veya Reddit hesabı",
      "isteğe bağlı: Android takvimleri ve yapay zekâ için bir Google hesabı",
    ],

    t_address: "pinn.'i nasıl açmak istiyorsun?",
    i_address: "Anlık bildirimler, ana ekran uygulaması ve Google için pinn.'in https:// ile başlayan bir adrese ihtiyacı var.",
    c_dd: "DuckDNS ile ücretsiz adres", c_dd_d: "Henüz kendi adresin yoksa önerilir. Sonraki adımlar sana yol gösterir.",
    c_own: "Zaten kendi adresim var", c_own_d: "Kendi alan adın ve HTTPS ile, örneğin Caddy, Nginx Proxy Manager, Traefik veya Cloudflare üzerinden. Bu durumda DuckDNS gerekmez.",
    h_own: "pinn.'i tarayıcıda açtığın adresin aynısı: https:// ve gerekiyorsa port ile.",
    ownError: "{0} bu cihazda yanıt vermiyor. Proxy'nin http://<NAS-IP>:8090 adresine yönlendirdiğini ve sertifikanın geçerli olduğunu kontrol et.",
    c_own_remote: "Gerek yok, adresim dışarıda da çalışıyor",

    t_network: "Ev ağı: NAS adresi",
    i_network: "pinn.'in ev ağındaki NAS adresini bilmesi gerekir. Bu adres hiç değişmesin diye yönlendirici onu kalıcı olarak ayırır.",
    L_NAS_IP: "NAS'ın IP adresi",
    g_network: [
      "Tarayıcının adres çubuğuna bak: `http://192.168.178.20:8090` gibi bir şey görüyorsan, iki nokta üst üstenin önündeki sayı zaten NAS'ın IP adresidir.",
      "Aksi halde FRITZ!Box'ına bak: tarayıcıda [fritz.box](http://fritz.box) adresini aç ve FRITZ!Box şifresiyle giriş yap.",
      "Solda “Ev Ağı” → “Ağ” → “Ağ Bağlantıları” sekmesini aç.",
      "Listede NAS'ını bul (genelde “UGREEN…” veya “DXP…”) ve sağdaki kalem simgesine (düzenle) dokun.",
      "IPv4 adresini not al ve “Bu ağ cihazına her zaman aynı IPv4 adresini ata” kutusunu işaretle → “Uygula”.",
      "Diğer yönlendiriciler: “Ev ağı”, “LAN” veya “DHCP” bölümüne bak – genelde “adres ayır” veya “sabit IP” denir. UGREEN uygulamasında adresi Denetim Masası → Ağ altında bulursun.",
    ],

    t_duckdns: "HTTPS'li adresin (DuckDNS)",
    i_duckdns: "DuckDNS, pinn.'e güvenlik sertifikasıyla birlikte sabit bir adres veren ücretsiz bir hizmettir. pinn. buna anlık bildirimler, ana ekran uygulaması ve Google ile giriş için ihtiyaç duyar. Bağlantı noktası yönlendirmesi gerekmez – pinn. dışarıdan görünmez kalır.",
    L_DUCKDNS_SUBDOMAIN: "Alt alan adı (istediğin bir ad)", L_DUCKDNS_TOKEN: "DuckDNS belirteci (token)", L_PINN_ADRESSE: "pinn. adresi",
    g_duckdns: [
      "[duckdns.org](https://www.duckdns.org) adresini aç.",
      "Sağ üstten sunulan hesaplardan biriyle giriş yap (örn. Google, GitHub veya Reddit) – DuckDNS'in kendi şifresi yoktur.",
      "“sub domain” alanına bir ad yaz, örn. `yilmaz-ailesi` (yalnızca küçük harf, rakam ve tire) ve “add domain” düğmesine dokun. Ad alınmışsa başka bir tane dene.",
      "Sayfanın en üstünde “token” değerini göreceksin – tirelerle ayrılmış uzun bir metin. Seçip kopyala.",
      "Alt alan adını ve belirteci buraya yapıştır ve “Kontrol et” düğmesine dokun. pinn., NAS'ının adresini DuckDNS'e kendisi kaydeder – web sitesindeki “current ip” alanını değiştirmen gerekmez.",
      "Belirteç bir şifre gibidir – kimseyle paylaşma. Paylaştıysan: duckdns.org'da “recreate token” düğmesine dokun ve yeni belirteci buraya gir.",
    ],
    test_duckdns_ok: "DuckDNS adresi kabul etti ✓ – {0} artık NAS'ına ({1}) yönleniyor.",
    test_duckdns_rejected: "DuckDNS reddetti. Lütfen alt alan adını ve belirteci kontrol et – alt alan adı DuckDNS hesabında bulunmalı.",
    test_duckdns_network: "duckdns.org'a NAS'tan ulaşılamıyor. NAS'ın internet erişimi var mı?",
    test_duckdns_missing: "Lütfen alt alan adını ve belirteci gir.",
    test_duckdns_invalid: "Alt alan adı veya belirteç doğru görünmüyor.",
    test_duckdns_ip_missing: "Lütfen önce “Ev ağı” adımında NAS'ın IP adresini gir.",

    t_rebind: "Yönlendirici: DNS rebind koruması",
    i_rebind: "pinn. adresin ev ağındaki bir cihazı gösterir. FRITZ!Box dahil birçok yönlendirici bunu koruma amacıyla engeller. O zaman pinn. bu adres üzerinden açılmaz. Tam olarak bu adres için bir istisna tanımlamak sorunu çözer:",
    g_rebind: [
      "[fritz.box](http://fritz.box) adresini aç ve giriş yap.",
      "“Ev Ağı” → “Ağ” → “Ağ Ayarları” sekmesi.",
      "En alta kadar kaydır ve “ek ayarlar” bölümünü aç.",
      "“DNS Rebind Koruması” bölümünde, “Ana bilgisayar adı istisnaları” altına şu satırı gir: `{SUB}.duckdns.org`",
      "“Uygula” düğmesine dokun ve – FRITZ!Box isterse – kutu üzerinden onayla.",
      "Diğer yönlendiriciler: ayarlarda “DNS rebind” ara ve aynı adresi istisna olarak gir. Böyle bir ayar yoksa genelde yapılacak bir şey yoktur.",
    ],
    rebindDone: "Tamam – istisna eklendi",

    t_remote: "Dışarıdayken kullan (VPN)",
    i_remote: "pinn. bilerek internete açık değildir. Dışarıdayken telefon, sanki Wi-Fi'ndaymış gibi VPN üzerinden eve güvenli şekilde bağlanır. Bunu nasıl yapmak istersin?",
    c_wg: "WireGuard'lı FRITZ!Box", c_wg_d: "FRITZ!OS 7.50 veya daha yenisini kullanan bir FRITZ!Box'ın varsa önerilir. Ücretsiz, ek hesap gerekmez.",
    c_ts: "Tailscale", c_ts_d: "Diğer yönlendiriciler için – veya WireGuard çalışmazsa (örn. DS-Lite bağlantılarında). tailscale.com'da ücretsiz bir hesap gerekir.",
    c_none: "Yalnızca evde", c_none_d: "pinn.'i yalnızca ev Wi-Fi ağında kullan. İstediğin zaman eklenebilir.",
    L_TS_AUTHKEY: "Tailscale anahtarı (auth key)",
    g_wireguard: [
      "[fritz.box](http://fritz.box) adresini aç ve giriş yap. “Sistem” → “Güncelleme” altında FRITZ!OS 7.50 veya daha yenisi yazmalı (yazmıyorsa oradan güncelle).",
      "“İnternet” → “Erişime İzin Ver” → “VPN (WireGuard)” sekmesi → “Bağlantı ekle”.",
      "“Basitleştirilmiş kurulum (önerilir)” seçeneğini seç → “İleri”. Tek bir cihazın bağlanıp bağlanmayacağı sorulunca “Evet” seç.",
      "Telefon için bir ad gir (örn. `Ayşe'nin telefonu`) → “Bitir”. FRITZ!Box onay isterse: kutudaki bir tuşa bas veya telefonda onayla.",
      "FRITZ!Box bir MyFRITZ! hesabı isterse: ücretsiz kur – telefon, dışarıdayken kutunu böyle bulur.",
      "Bir QR kod belirir. Telefona “WireGuard” uygulamasını kur: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "WireGuard uygulamasında “+” → “QR koddan tara” (iPhone: “QR koddan oluştur”) öğesine dokun → ekrandaki kodu tara → bir ad ver → VPN yapılandırmasının eklenmesine izin ver.",
      "Test: telefonda Wi-Fi'ı kapat, WireGuard'ı aç ve {ADDRESS} adresini aç.",
      "Diğer her telefon için “Bağlantı ekle” adımından itibaren aynı adımları tekrarla – her cihaz kendi bağlantısını alır.",
    ],
    wgOnlyPinnTitle: "Yalnızca pinn.'e izin ver (örn. akrabalar için)",
    wgOnlyPinn: "Bir cihaz VPN üzerinden tüm ev ağına değil yalnızca pinn.'e ulaşsın istiyorsan: WireGuard uygulamasında bağlantıya dokun → “Düzenle” → “İzin verilen IP'ler” altındaki her şeyi `{NAS_IP}/32, {ROUTER_IP}/32` ile değiştir → “Kaydet”. İkinci adres yönlendiricidir (ad çözümlemesi için). Not: kısıtlama o cihazda geçerlidir.",
    wgDsLite: "Dışarıdayken çalışmıyor mu? Bazı bağlantıların (DS-Lite; kablo ve fiberde yaygın) kendine ait IPv4 adresi yoktur – o zaman WireGuard yalnızca telefonun dışarıdayken IPv6'sı varsa çalışır. Bu durumda Tailscale kullan.",
    g_tailscale: [
      "[login.tailscale.com](https://login.tailscale.com/start) adresini aç ve ücretsiz bir hesap oluştur (örn. Google, Microsoft veya Apple ile giriş yap).",
      "Yönetim konsolunda üstten “Settings” → solda “Keys” → “Generate auth key…”.",
      "Varsayılan ayarları değiştirme → “Generate key” → anahtarı (`tskey-auth-` ile başlar) kopyala ve yukarıya yapıştır.",
      "“İleri” düğmesine dokun. NAS'taki “tailscale” kapsayıcısı bir dakika içinde bununla oturum açar.",
      "Tailscale yönetim konsoluna geri dön: “Machines” sekmesi → “pinn” cihazında “…” düğmesine dokun → “Edit route settings…” → `{NAS_IP}/32` kutusunu işaretle → “Save”.",
      "Yine “pinn” cihazında “…” altından “Disable key expiry” seç – aksi halde NAS her 180 günde bir yeniden oturum açmak zorunda kalır.",
      "Her telefona “Tailscale” uygulamasını kur ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) ve aynı hesapla giriş yap. Akrabalarını yönetim konsolunda “Users” altından davet et.",
      "Test: telefonda Wi-Fi'ı kapat, Tailscale'e bağlan ve {ADDRESS} adresini aç.",
    ],
    noRemote: "Sorun değil – pinn. o zaman ev Wi-Fi ağında çalışır. Uzaktan erişimi istediğin zaman Ana yönetici → Kurulum altından ekleyebilirsin.",

    t_google: "Google: Android takvimleri ve kişiler",
    i_google: "İsteğe bağlı. pinn.'de Google takvimlerini (Android) veya Google Kişiler'deki doğum günlerini görmek istiyorsan gerekir. Tüm sunucu için bir kez kurulur – sonrasında herkes pinn.'e kendi Google hesabıyla giriş yapar. iPhone/iCloud için burada yapılacak bir şey yok.",
    googleNeedsHttps: "Google, “DuckDNS” adımındaki HTTPS adresine ihtiyaç duyar.",
    L_REDIRECT: "Yönlendirme URI'si (Google Cloud Console için)",
    L_PINN_GOOGLE_CLIENT_ID: "İstemci kimliği (Client ID)", L_PINN_GOOGLE_CLIENT_SECRET: "İstemci gizli anahtarı (Client secret)",
    g_google: [
      "[console.cloud.google.com](https://console.cloud.google.com) adresini aç ve bir Google hesabıyla giriş yap (ilk seferde hizmet şartlarını kabul et).",
      "Üstteki proje seçiciye dokun → “Yeni proje” → adı `pinn` → “Oluştur”. Sonra üstten “pinn” projesini seç.",
      "Üç API'yi etkinleştir – her birini aç ve “Etkinleştir” düğmesine dokun: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "[Google Auth Platform](https://console.cloud.google.com/auth/overview) sayfasını aç → “Başlayın”: uygulama adı `pinn.`, destek e-postası = senin adresin → kitle “Harici” → iletişim e-postası → kabul et → “Oluştur”.",
      "Solda “Kitle” → “Uygulamayı yayınla” → onayla. Önemli: “Test” durumunda her Google bağlantısı 7 gün sonra sona erer.",
      "Solda “İstemciler” → “İstemci oluştur” → uygulama türü “Web uygulaması”, ad `pinn.`.",
      "“Yetkili yönlendirme URI'leri” altında “URI ekle” düğmesine dokun ve tam olarak şu adresi yapıştır: `{REDIRECT}` → “Oluştur”.",
      "İstemci kimliğini ve gizli anahtarı kopyala, buraya yapıştır ve “Kontrol et” düğmesine dokun. (Google gizli anahtarı yalnızca bir kez gösterir – aksi halde istemcide “Gizli anahtar ekle” seçeneğini kullan.)",
      "Daha sonra bağlanırken Google “Google bu uygulamayı doğrulamadı” der. Kendi özel uygulaman için bu normaldir: “Gelişmiş” → “pinn. uygulamasına git”.",
    ],
    test_google_ok: "Google bu istemciyi tanıyor ✓",
    test_google_uri: "İstemci kimliği ve gizli anahtar doğru, ancak yönlendirme URI'si istemcide eksik: {0}",
    test_google_invalid: "Google bu istemci kimliğini veya gizli anahtarı tanımıyor – lütfen tekrar kopyala.",
    test_google_network: "Google'a NAS'tan ulaşılamıyor.",
    test_google_missing: "Lütfen istemci kimliğini ve gizli anahtarı gir.",

    t_ai: "Tarifler için yapay zekâ (Google Gemini)",
    i_ai: "İsteğe bağlı. Yapay zekâ; metinlerden, fotoğraflardan, PDF'lerden ve bağlantılardan tarifleri çok daha iyi okur ve atık toplama takvimini bulur. Anahtar ücretsizdir ve NAS'ta kalır – uygulamalar Google ile hiçbir zaman doğrudan konuşmaz.",
    L_PINN_GEMINI_KEY: "Gemini API anahtarı", L_PINN_GEMINI_MODELL: "Sabit model",
    h_model: "Boş = otomatik olarak güncel Flash modeli.",
    g_ai: [
      "[aistudio.google.com/apikey](https://aistudio.google.com/apikey) adresini aç ve bir Google hesabıyla giriş yap.",
      "“Create API key” düğmesine dokun. Google bir proje sorarsa önceki adımdaki “pinn” projesini seç veya yeni bir tane oluştur.",
      "Anahtarı kopyala (genelde `AIza` veya `AQ.` ile başlar), buraya yapıştır ve “Kontrol et” düğmesine dokun.",
      "Bilmekte fayda var: ücretsiz kullanımda Google, gönderilen tarif metinlerini hizmetlerini geliştirmek için kullanabilir.",
    ],
    test_gemini_ok: "Anahtar geçerli ✓",
    test_gemini_invalid: "Google anahtarı reddediyor – lütfen tekrar kopyala.",
    test_gemini_blocked: "Anahtar Gemini API için engellenmiş. Lütfen AI Studio'da yeni bir anahtar oluştur.",
    test_gemini_network: "Google'a NAS'tan ulaşılamıyor.",
    test_gemini_missing: "Lütfen anahtarı gir.",

    t_location: "Konum (Aile → canlı konumlar)",
    i_location: "İsteğe bağlı. Telefonlar konumlarını doğrudan pinn.'de paylaşır – burada girilecek bir şey yok. “traccar” kapsayıcısı yalnızca SIM kartlı GPS izleyiciler için gerekir.",
    l_location: [
      "Konum paylaşımı doğrudan pinn.'de çalışır (Aile → Konum). pinn. kapalıyken de göndermeye devam etmesi için “Traccar Client” uygulamasını kur – doğrudan pinn.'e gönderir.",
      "pinn. daha sonra her kişi için sunucu adresini ve cihaz kimliğini Aile → ⚙︎ Konum altında gösterir.",
      "Dışarıdayken telefonun “Dışarıdayken kullan” adımındaki VPN'e ihtiyacı vardır.",
      "SIM kartlı GPS izleyiciler (örn. köpek tasmasında) mobil ağdan gönderir – bunun için yönlendiricide bağlantı noktası yönlendirmesi gerekir. pinn., izleyiciyi eklediğinde kılavuzu gösterir.",
    ],
    appTraccar: "“Traccar Client” uygulaması:",
    h_traccar: "Yalnızca Traccar'da kendin bir hesap oluşturduysan doldur. Boş = pinn. kendisi bir tane oluşturur.",
    L_PINN_TRACCAR_EMAIL: "Traccar e-postası", L_PINN_TRACCAR_PASSWORT: "Traccar şifresi",
    test_traccar_ok: "Traccar çalışıyor ✓",
    test_traccar_unreachable: "“traccar” kapsayıcısı çalışmıyor – telefonlar için gerekmez. Yalnızca GPS izleyiciler için: .env dosyasına COMPOSE_PROFILES=tracker ekle.",

    t_ha: "Akıllı ev: Home Assistant",
    i_ha: "İsteğe bağlı. Home Assistant'ın nerede çalışıyor?",
    c_ha_none: "Home Assistant yok",
    c_ha_device: "Ayrı bir cihazda", c_ha_device_d: "örn. Raspberry Pi veya Home Assistant Green.",
    c_ha_vm: "Bu NAS'ta sanal makine olarak", c_ha_vm_d: "O zaman pinn. küçük bir ağ dolambacı kurar – aksi halde NAS sanal makineye ulaşamaz.",
    haDeviceInfo: "Burada girilecek bir şey yok. Her aile bağlantıyı pinn.'de Ayarlar → Akıllı ev altından kurar.",
    L_HA_IP: "Home Assistant'ın IP adresi", L_HILFS_IP: "Boş yardımcı adres", L_NAS_NETZWERKKARTE: "NAS ağ arayüzü",
    h_interface: "“auto” = pinn. ağ arayüzünü kendisi algılar.",
    g_ha: [
      "Home Assistant'ın IP'si: Home Assistant'ta “Ayarlar” → “Sistem” → “Ağ” – veya FRITZ!Box'ta “Ev Ağı” → “Ağ” altında “homeassistant” cihazını bul. Orada ayrıca “her zaman aynı IPv4 adresini ata” kutusunu işaretle.",
      "Yardımcı adres: ev ağında hiçbir cihazın kullanmadığı ve yönlendiricinin hiç dağıtmadığı bir adres. FRITZ!Box'ta “Ev Ağı” → “Ağ” → “Ağ Ayarları” → “IPv4 ayarları” altında yönlendiricinin dağıttığı aralık görünür (örn. .20 ile .200 arası). Bunun üzerinde bir adres seç, örn. `{SUGGESTION}`.",
      "“İleri” düğmesine dokun – “ha-netz” kapsayıcısı dolambacı bir dakika içinde kurar. “Kontrol et”, pinn.'in Home Assistant'a ulaşıp ulaşamadığını gösterir.",
      "Her aile Home Assistant erişim belirtecini daha sonra pinn.'de Ayarlar → Akıllı ev altında girer.",
    ],
    haActive: "Dolambaç etkin: {0} üzerinden (yardımcı adres: {1}) ✓", haWaiting: "Dolambaç ayarları bekliyor.", haError: "Dolambaç kurulamadı (ağ arayüzü: {0}).",
    test_homeassistant_ok: "Home Assistant'a ulaşılabiliyor ✓",
    test_homeassistant_unreachable: "Home Assistant'a (henüz) ulaşılamıyor. “İleri” düğmesinden sonra bir dakikaya kadar bekle ve tekrar kontrol et.",
    test_homeassistant_missing: "Lütfen Home Assistant'ın IP adresini gir.",

    t_apps: "Uygulamalar ve cihazlar",
    i_apps: "Neredeyse bitti! Aile üyelerinin telefonlarında şunlar gerekir:",
    a_home_t: "Ana ekranda pinn. (herkes için)",
    a_home: [
      "iPhone/iPad: Safari'de {ADDRESS} adresini aç → paylaş simgesi (oklu kare) → “Ana Ekrana Ekle” → “Ekle”. Anlık bildirimler yalnızca bu şekilde çalışır (iOS 16.4 veya üzeri).",
      "Android: Chrome'da {ADDRESS} adresini aç → sağ üstteki ⋮ → “Uygulamayı yükle” veya “Ana ekrana ekle”.",
      "Her zaman https adresini kullan – :8090 içeren adresi değil.",
    ],
    a_vpn: "Dışarıdayken için – kurulum için “Dışarıdayken kullan” adımına bak:",
    a_traccar: "Yalnızca konum takibi için:",
    a_icloud_t: "iCloud takvimi (iPhone)",
    a_icloud: "Her aile iCloud takvimini pinn.'de Ayarlar → Takvim altından kendisi bağlar. Bunun için uygulamaya özel bir şifre gerekir: [account.apple.com](https://account.apple.com) → “Oturum Açma ve Güvenlik” → “Uygulamaya Özel Şifreler” → “+” → ad `pinn.` → görüntülenen şifreyi (xxxx-xxxx-xxxx-xxxx) pinn.'e gir.",
    a_push_t: "Anlık bildirimler",
    a_push: "Her kişi bunları pinn.'de Ayarlar → Bildirimler → “Bu cihazda etkinleştir” altından açar – iPhone'da yalnızca ana ekrandaki uygulamada.",

    t_summary: "Özet",
    i_summary: "Ayrıntıları kontrol et. “Kaydet ve başlat” ile pinn. her şeyi uygular ve bir kez kısaca yeniden başlar (yaklaşık 10–20 saniye).",
    S_ADDRESS: "Adres", S_REBIND: "DNS rebind istisnası", S_REMOTE: "Dışarıdayken", S_AI: "Yapay zekâ", S_LOCATION: "Konum",
    L_PINN_PUSH_KONTAKT: "Anlık bildirim hizmetleri için iletişim",
    h_push: "Apple ve Google, anlık bildirimler için bir iletişim adresi (e-posta) ister. Boş = pinn. kendi adresini kullanır.",
    L_PINN_CALDAV_HOSTS: "İzin verilen CalDAV sunucuları",
    h_caldav: "Yalnızca kendi takvim sunucuların için (Baïkal, Radicale, Nextcloud …). Adresleri boşlukla ayır, ör. dav.example.org. HTTPS olmadan yalnızca başında http:// olan ev ağı adresleri, ör. http://192.168.1.20:5232. Boş = CalDAV kapalı.",
    restart: "pinn. yeniden başlıyor …", restartOk: "yeniden başladı ✓", restartError: "pinn. yanıt vermiyor. Lütfen bir iki dakika sonra sayfayı yenile.",
    checkingHttps: "HTTPS kontrol ediliyor …", checkingAll: "Her şey kontrol ediliyor …",
    certificateTakes: "Güvenlik sertifikası ilk seferde alınır – bu 1–2 dakika sürebilir …",
    httpsOk: "Ulaşılabiliyor: {0} ✓",
    httpsError: "Henüz yanıt vermiyor: {0}. Sık nedenler: yönlendiricideki DNS rebind koruması (6. adım), bu cihazın ev ağında olmaması veya sertifikanın biraz daha zamana ihtiyaç duyması. Daha sonra “Tekrar kontrol et” ile dene.",
    httpsOff: "HTTPS adresi kurulmadı (DuckDNS adımı).",
    t_finished: "Tamam! 🎉",
    finishedText: "pinn. kuruldu. Bundan sonra pinn.'i bu adresten aç ve tüm telefonlara kaydet (“Uygulamalar ve cihazlar” adımına bak). Ardından aile yönetiminde ilk aileni oluştur.",
    checkAgain: "Tekrar kontrol et", toManagement: "Aile yönetimine git",
  };

  // Polish (since 1.132.17, enabled in the app since 1.133.0)
  T.pl = {
    title: "Konfiguracja", loading: "Ładowanie konfiguracji …",
    next: "Dalej", back: "Wstecz", skip: "Pomiń", later: "Później", close: "Zamknij",
    check: "Sprawdź", checking: "Sprawdzanie …", saving: "Zapisywanie …", copy: "Kopiuj", copied: "Skopiowano ✓",
    guide: "Instrukcja krok po kroku", optional: "opcjonalnie", advanced: "Zaawansowane", show: "Pokaż",
    savedSecret: "zapisano: ••••{0}", leaveEmpty: "puste = bez zmian", fromEnv: "wartość z pliku .env lub docker-compose.yaml",
    remove: "Usuń", willBeRemoved: "zostanie usunięte przy zapisie", removeQuestion: "Usunąć tę zapisaną wartość?",
    step: "Krok {0} z {1}", fieldError: "Sprawdź pole „{0}”.", error: "Nie udało się.", ok: "Gotowe ✓",
    networkError: "Brak połączenia z pinn. – upewnij się, że jesteś w sieci domowej.",
    folderMissing: "Na NAS-ie brakuje folderu „konfig”. Użyj nowego pliku docker-compose.yaml i uruchom skrypt pinn-setup.sh (albo „docker compose up -d”). Bez tego folderu konfiguracja niczego nie zapisze.",
    folderReadOnly: "Folder „konfig” jest tylko do odczytu – uruchom ponownie skrypt pinn-setup.sh.",
    serverMissing: "Na serwerze nadal brakuje plików setupwizard.pb.js i pinn-setupwizard.js (pb_hooks).",
    detected: "Rozpoznano z paska adresu: {0}", yourAddress: "Twój adres pinn.:", ph_sub: "np. rodzina-kowalskich",
    L_PORT: "Port HTTPS", h_port: "Zmieniaj tylko wtedy, gdy port 8443 w pliku docker-compose.yaml jest inny.",
    requiredInfo: "Obowiązkowe są tylko kroki dotyczące twojego adresu. Resztę możesz pominąć i wrócić w dowolnej chwili: Główny administrator → Konfiguracja.",
    serverOk: "pinn. działa i może zapisywać ustawienia ✓",
    alreadyDone: "Konfiguracja jest już zakończona. Możesz wszystko sprawdzić i zmienić – na końcu zastosuj zmiany przyciskiem „Zapisz i uruchom”.",
    pleaseChoose: "Wybierz opcję (albo „Pomiń”).",
    skipRequired: "Bez tego kroku nie będą działać HTTPS, powiadomienia push ani aplikacja na ekranie głównym. Pominąć mimo to?",
    requiredMissing: "Wypełnij pola – albo dotknij „Pomiń”.",
    saveAndStart: "Zapisz i uruchom", new: "nowe", notSet: "nie skonfigurowano", doneShort: "gotowe", open: "do zrobienia",
    setUp: "skonfigurowano", off: "wyłączone",

    t_language: "Witaj w pinn. 👋",
    i_language: "Wybierz język konfiguracji. Będzie on też używany w pinn. na tym urządzeniu – każdy profil może później wybrać własny język.",

    t_start: "Czego potrzebujesz",
    i_start: "Pełna konfiguracja pinn. zajmuje ok. 20–30 minut. Każdy krok zapisuje się po dotknięciu „Dalej” – możesz więc przerwać w dowolnej chwili i wrócić w to samo miejsce.",
    l_start: [
      "dostęp do routera (w FRITZ!Box: hasło z dołu urządzenia albo własne hasło)",
      "to urządzenie połączone z siecią domową (Wi-Fi) – najwygodniej komputer, ale telefon też się nada",
      "konto Google, GitHub lub Reddit do bezpłatnej usługi DuckDNS",
      "opcjonalnie: konto Google do kalendarzy Androida i sztucznej inteligencji",
    ],

    t_address: "Jak chcesz otwierać pinn.?",
    i_address: "Do powiadomień push, aplikacji na ekranie głównym i Google pinn. potrzebuje adresu z https://.",
    c_dd: "Bezpłatny adres z DuckDNS", c_dd_d: "Zalecane, jeśli nie masz jeszcze własnego adresu. Kolejne kroki poprowadzą cię dalej.",
    c_own: "Mam już własny adres", c_own_d: "Z własną domeną i HTTPS, na przykład przez Caddy, Nginx Proxy Manager, Traefik lub Cloudflare. DuckDNS nie jest wtedy potrzebny.",
    h_own: "Dokładnie tak, jak otwierasz pinn. w przeglądarce, z https:// i portem, jeśli jest potrzebny.",
    ownError: "{0} nie odpowiada na tym urządzeniu. Sprawdź, czy proxy przekierowuje na http://<NAS-IP>:8090 i czy certyfikat jest ważny.",
    c_own_remote: "Niepotrzebne, mój adres działa też poza domem",

    t_network: "Sieć domowa: adres NAS-a",
    i_network: "pinn. musi znać adres NAS-a w sieci domowej. Router rezerwuje go na stałe, żeby nigdy się nie zmieniał.",
    L_NAS_IP: "Adres IP NAS-a",
    g_network: [
      "Spójrz na pasek adresu przeglądarki: jeśli widzisz coś w rodzaju `http://192.168.178.20:8090`, liczba przed dwukropkiem jest już adresem IP NAS-a.",
      "W przeciwnym razie zajrzyj do FRITZ!Box: otwórz w przeglądarce [fritz.box](http://fritz.box) i zaloguj się hasłem FRITZ!Box.",
      "Po lewej otwórz „Sieć domowa” → „Sieć” → zakładka „Połączenia sieciowe”.",
      "Znajdź NAS-a na liście (zwykle „UGREEN…” lub „DXP…”) i dotknij ikony ołówka (edytuj) po prawej.",
      "Zanotuj adres IPv4 i zaznacz „Zawsze przypisuj temu urządzeniu sieciowemu ten sam adres IPv4” → „Zastosuj”.",
      "Inne routery: poszukaj w sekcji „Sieć domowa”, „LAN” lub „DHCP” – zwykle nazywa się to „rezerwacja adresu” albo „stały adres IP”. W aplikacji UGREEN adres znajdziesz w Panelu sterowania → Sieć.",
    ],

    t_duckdns: "Twój adres z HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS to bezpłatna usługa, która daje pinn. stały adres wraz z certyfikatem bezpieczeństwa. pinn. potrzebuje go do powiadomień push, aplikacji na ekranie głównym i logowania przez Google. Nie trzeba przekierowywać portów – pinn. pozostaje niewidoczny z zewnątrz.",
    L_DUCKDNS_SUBDOMAIN: "Subdomena (dowolna nazwa)", L_DUCKDNS_TOKEN: "Token DuckDNS", L_PINN_ADRESSE: "Adres pinn.",
    g_duckdns: [
      "Otwórz [duckdns.org](https://www.duckdns.org).",
      "Zaloguj się jednym z kont widocznych w prawym górnym rogu (np. Google, GitHub lub Reddit) – DuckDNS nie ma własnego hasła.",
      "W polu „sub domain” wpisz nazwę, np. `rodzina-kowalskich` (tylko małe litery, cyfry i myślniki) i dotknij „add domain”. Jeśli nazwa jest zajęta, spróbuj innej.",
      "Na samej górze strony zobaczysz „token” – długi ciąg znaków rozdzielony myślnikami. Zaznacz go i skopiuj.",
      "Wklej tutaj subdomenę i token, a potem dotknij „Sprawdź”. pinn. sam zapisze w DuckDNS adres Twojego NAS-a – nie musisz zmieniać pola „current ip” na stronie.",
      "Token jest jak hasło – nie udostępniaj go nikomu. Jeśli jednak trafił w niepowołane ręce: dotknij na duckdns.org „recreate token” i wpisz tu nowy token.",
    ],
    test_duckdns_ok: "DuckDNS zaakceptował adres ✓ – {0} wskazuje teraz na Twój NAS ({1}).",
    test_duckdns_rejected: "DuckDNS odrzucił dane. Sprawdź subdomenę i token – subdomena musi istnieć na koncie DuckDNS.",
    test_duckdns_network: "NAS nie może połączyć się z duckdns.org. Czy NAS ma dostęp do internetu?",
    test_duckdns_missing: "Wpisz subdomenę i token.",
    test_duckdns_invalid: "Subdomena lub token wyglądają na nieprawidłowe.",
    test_duckdns_ip_missing: "Najpierw wpisz adres IP NAS-a w kroku „Sieć domowa”.",

    t_rebind: "Router: ochrona przed DNS rebind",
    i_rebind: "Twój adres pinn. wskazuje urządzenie w sieci domowej. Wiele routerów, w tym FRITZ!Box, blokuje to ze względów bezpieczeństwa. Wtedy pinn. nie otworzy się pod tym adresem. Rozwiązaniem jest wyjątek dokładnie dla tego adresu:",
    g_rebind: [
      "Otwórz [fritz.box](http://fritz.box) i zaloguj się.",
      "„Sieć domowa” → „Sieć” → zakładka „Ustawienia sieciowe”.",
      "Przewiń na sam dół i otwórz „Dodatkowe ustawienia”.",
      "W sekcji „Ochrona przed DNS rebind” w polu „Wyjątki nazw hostów” wpisz ten wiersz: `{SUB}.duckdns.org`",
      "Dotknij „Zastosuj” i – jeśli FRITZ!Box o to poprosi – potwierdź na urządzeniu.",
      "Inne routery: poszukaj w ustawieniach „DNS rebind” i dodaj ten sam adres jako wyjątek. Jeśli takiego ustawienia nie ma, zwykle nic nie trzeba robić.",
    ],
    rebindDone: "Gotowe – wyjątek dodany",

    t_remote: "Korzystanie poza domem (VPN)",
    i_remote: "pinn. celowo nie jest dostępny z internetu. Poza domem telefon łączy się z domem bezpiecznie przez VPN – tak, jakby był w Twoim Wi-Fi. Jak chcesz to zrobić?",
    c_wg: "FRITZ!Box z WireGuard", c_wg_d: "Polecane, jeśli masz FRITZ!Box z FRITZ!OS 7.50 lub nowszym. Bezpłatne, bez dodatkowego konta.",
    c_ts: "Tailscale", c_ts_d: "Dla innych routerów – albo gdy WireGuard nie działa (np. przy łączach DS-Lite). Wymaga bezpłatnego konta na tailscale.com.",
    c_none: "Tylko w domu", c_none_d: "Używaj pinn. tylko w domowej sieci Wi-Fi. Można dodać w każdej chwili.",
    L_TS_AUTHKEY: "Klucz Tailscale (auth key)",
    g_wireguard: [
      "Otwórz [fritz.box](http://fritz.box) i zaloguj się. W „System” → „Aktualizacja” powinna być wersja FRITZ!OS 7.50 lub nowsza (jeśli nie, zaktualizuj ją tam).",
      "„Internet” → „Dostęp zezwalający” → zakładka „VPN (WireGuard)” → „Dodaj połączenie”.",
      "Wybierz „Uproszczona konfiguracja (zalecana)” → „Dalej”. Na pytanie, czy łączy się pojedyncze urządzenie, odpowiedz „Tak”.",
      "Wpisz nazwę telefonu (np. `Telefon Ani`) → „Zakończ”. Jeśli FRITZ!Box poprosi o potwierdzenie: naciśnij przycisk na urządzeniu albo potwierdź na telefonie.",
      "Jeśli FRITZ!Box zażąda konta MyFRITZ!: załóż je bezpłatnie – dzięki niemu telefon znajdzie Twoje urządzenie poza domem.",
      "Pojawi się kod QR. Zainstaluj na telefonie aplikację „WireGuard”: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "W aplikacji WireGuard dotknij „+” → „Skanuj kod QR” (iPhone: „Utwórz z kodu QR”) → zeskanuj kod z ekranu → nadaj nazwę → zezwól na dodanie konfiguracji VPN.",
      "Test: wyłącz Wi-Fi w telefonie, włącz WireGuard i otwórz {ADDRESS}.",
      "Dla każdego kolejnego telefonu powtórz kroki od „Dodaj połączenie” – każde urządzenie dostaje własne połączenie.",
    ],
    wgOnlyPinnTitle: "Zezwól tylko na pinn. (np. dla krewnych)",
    wgOnlyPinn: "Jeśli urządzenie ma docierać przez VPN tylko do pinn., a nie do całej sieci domowej: w aplikacji WireGuard dotknij połączenia → „Edytuj” → w polu „Dozwolone adresy IP” zastąp wszystko tym: `{NAS_IP}/32, {ROUTER_IP}/32` → „Zapisz”. Drugi adres to router (do rozpoznawania nazw). Uwaga: ograniczenie dotyczy tylko tego urządzenia.",
    wgDsLite: "Nie działa poza domem? Niektóre łącza (DS-Lite; często w kablówce i światłowodzie) nie mają własnego adresu IPv4 – wtedy WireGuard działa tylko wtedy, gdy telefon ma poza domem IPv6. W takim przypadku użyj Tailscale.",
    g_tailscale: [
      "Otwórz [login.tailscale.com](https://login.tailscale.com/start) i załóż bezpłatne konto (np. logując się przez Google, Microsoft lub Apple).",
      "W konsoli administracyjnej wybierz u góry „Settings” → po lewej „Keys” → „Generate auth key…”.",
      "Nie zmieniaj ustawień domyślnych → „Generate key” → skopiuj klucz (zaczyna się od `tskey-auth-`) i wklej go powyżej.",
      "Dotknij „Dalej”. Kontener „tailscale” na NAS-ie zaloguje się tym kluczem w ciągu minuty.",
      "Wróć do konsoli Tailscale: zakładka „Machines” → przy urządzeniu „pinn” dotknij „…” → „Edit route settings…” → zaznacz `{NAS_IP}/32` → „Save”.",
      "Przy urządzeniu „pinn” wybierz też w „…” opcję „Disable key expiry” – w przeciwnym razie NAS musiałby logować się ponownie co 180 dni.",
      "Zainstaluj na każdym telefonie aplikację „Tailscale” ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) i zaloguj się tym samym kontem. Krewnych zaproś w konsoli w sekcji „Users”.",
      "Test: wyłącz Wi-Fi w telefonie, połącz się z Tailscale i otwórz {ADDRESS}.",
    ],
    noRemote: "W porządku – pinn. działa wtedy w domowej sieci Wi-Fi. Dostęp z zewnątrz możesz dodać w każdej chwili w: Główny administrator → Konfiguracja.",

    t_google: "Google: kalendarze Androida i kontakty",
    i_google: "Opcjonalnie. Potrzebne, jeśli chcesz widzieć w pinn. kalendarze Google (Android) albo urodziny z Kontaktów Google. Konfiguruje się raz dla całego serwera – potem każdy loguje się do pinn. własnym kontem Google. Dla iPhone'a i iCloud nie trzeba tu nic robić.",
    googleNeedsHttps: "Google wymaga adresu HTTPS z kroku „DuckDNS”.",
    L_REDIRECT: "URI przekierowania (dla Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Identyfikator klienta (Client ID)", L_PINN_GOOGLE_CLIENT_SECRET: "Tajny klucz klienta (Client secret)",
    g_google: [
      "Otwórz [console.cloud.google.com](https://console.cloud.google.com) i zaloguj się kontem Google (za pierwszym razem zaakceptuj regulamin).",
      "Dotknij selektora projektu u góry → „Nowy projekt” → nazwa `pinn` → „Utwórz”. Potem wybierz u góry projekt „pinn”.",
      "Włącz trzy API – otwórz każde i dotknij „Włącz”: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Otwórz [Google Auth Platform](https://console.cloud.google.com/auth/overview) → „Rozpocznij”: nazwa aplikacji `pinn.`, adres e-mail pomocy = Twój adres → odbiorcy „Zewnętrzni” → adres e-mail kontaktowy → zaakceptuj → „Utwórz”.",
      "Po lewej „Odbiorcy” → „Opublikuj aplikację” → potwierdź. Ważne: w stanie „Testowanie” każde połączenie z Google wygasa po 7 dniach.",
      "Po lewej „Klienci” → „Utwórz klienta” → typ aplikacji „Aplikacja internetowa”, nazwa `pinn.`.",
      "W sekcji „Autoryzowane identyfikatory URI przekierowania” dotknij „Dodaj URI” i wklej dokładnie ten adres: `{REDIRECT}` → „Utwórz”.",
      "Skopiuj identyfikator klienta i tajny klucz, wklej je tutaj i dotknij „Sprawdź”. (Google pokazuje tajny klucz tylko raz – w razie potrzeby użyj w kliencie opcji „Dodaj tajny klucz”.)",
      "Przy późniejszym łączeniu Google napisze „Google nie zweryfikowało tej aplikacji”. Dla Twojej własnej aplikacji to normalne: „Zaawansowane” → „Przejdź do pinn.”.",
    ],
    test_google_ok: "Google rozpoznaje tego klienta ✓",
    test_google_uri: "Identyfikator klienta i tajny klucz są poprawne, ale w kliencie brakuje URI przekierowania: {0}",
    test_google_invalid: "Google nie rozpoznaje tego identyfikatora klienta lub tajnego klucza – skopiuj je ponownie.",
    test_google_network: "NAS nie może połączyć się z Google.",
    test_google_missing: "Wpisz identyfikator klienta i tajny klucz.",

    t_ai: "Sztuczna inteligencja do przepisów (Google Gemini)",
    i_ai: "Opcjonalnie. Sztuczna inteligencja znacznie lepiej odczytuje przepisy z tekstów, zdjęć, plików PDF i linków oraz znajduje kalendarz odpadów. Klucz jest bezpłatny i zostaje na NAS-ie – aplikacje nigdy nie łączą się z Google bezpośrednio.",
    L_PINN_GEMINI_KEY: "Klucz API Gemini", L_PINN_GEMINI_MODELL: "Stały model",
    h_model: "Puste = automatycznie aktualny model Flash.",
    g_ai: [
      "Otwórz [aistudio.google.com/apikey](https://aistudio.google.com/apikey) i zaloguj się kontem Google.",
      "Dotknij „Create API key”. Jeśli Google zapyta o projekt, wybierz projekt „pinn” z poprzedniego kroku albo utwórz nowy.",
      "Skopiuj klucz (zwykle zaczyna się od `AIza` lub `AQ.`), wklej go tutaj i dotknij „Sprawdź”.",
      "Warto wiedzieć: w bezpłatnym użyciu Google może wykorzystywać przesyłane teksty przepisów do ulepszania swoich usług.",
    ],
    test_gemini_ok: "Klucz jest ważny ✓",
    test_gemini_invalid: "Google odrzuca klucz – skopiuj go ponownie.",
    test_gemini_blocked: "Klucz jest zablokowany dla API Gemini. Utwórz nowy klucz w AI Studio.",
    test_gemini_network: "NAS nie może połączyć się z Google.",
    test_gemini_missing: "Wpisz klucz.",

    t_location: "Lokalizacja (Rodzina → lokalizacje na żywo)",
    i_location: "Opcjonalnie. Telefony udostępniają swoją lokalizację bezpośrednio w pinn. – nic tu nie trzeba wpisywać. Kontener „traccar” jest potrzebny tylko dla lokalizatorów GPS z kartą SIM.",
    l_location: [
      "Udostępnianie lokalizacji działa bezpośrednio w pinn. (Rodzina → Lokalizacja). Aby wysyłanie trwało także przy zamkniętym pinn., zainstaluj aplikację „Traccar Client” – wysyła dane wprost do pinn.",
      "pinn. pokaże później dla każdej osoby adres serwera i identyfikator urządzenia w: Rodzina → ⚙︎ Lokalizacja.",
      "Poza domem telefon potrzebuje VPN z kroku „Korzystanie poza domem”.",
      "Lokalizatory GPS z kartą SIM (np. na obroży psa) wysyłają dane przez sieć komórkową – wymaga to przekierowania portów na routerze. pinn. pokaże instrukcję przy dodawaniu lokalizatora.",
    ],
    appTraccar: "Aplikacja „Traccar Client”:",
    h_traccar: "Wypełnij tylko wtedy, gdy samodzielnie założono konto w Traccar. Puste = pinn. utworzy je sam.",
    L_PINN_TRACCAR_EMAIL: "E-mail Traccar", L_PINN_TRACCAR_PASSWORT: "Hasło Traccar",
    test_traccar_ok: "Traccar działa ✓",
    test_traccar_unreachable: "Kontener „traccar” nie działa – dla telefonów nie jest potrzebny. Tylko dla lokalizatorów GPS: dodaj do pliku .env wiersz COMPOSE_PROFILES=tracker.",

    t_ha: "Inteligentny dom: Home Assistant",
    i_ha: "Opcjonalnie. Gdzie działa Twój Home Assistant?",
    c_ha_none: "Nie mam Home Assistant",
    c_ha_device: "Na osobnym urządzeniu", c_ha_device_d: "np. Raspberry Pi lub Home Assistant Green.",
    c_ha_vm: "Jako maszyna wirtualna na tym NAS-ie", c_ha_vm_d: "Wtedy pinn. tworzy mały objazd sieciowy – w przeciwnym razie NAS nie dosięgnie maszyny wirtualnej.",
    haDeviceInfo: "Nie trzeba tu nic wpisywać. Każda rodzina konfiguruje połączenie w pinn. w: Ustawienia → Inteligentny dom.",
    L_HA_IP: "Adres IP Home Assistant", L_HILFS_IP: "Wolny adres pomocniczy", L_NAS_NETZWERKKARTE: "Interfejs sieciowy NAS-a",
    h_interface: "„auto” = pinn. sam rozpozna interfejs sieciowy.",
    g_ha: [
      "IP Home Assistant: w Home Assistant „Ustawienia” → „System” → „Sieć” – albo w FRITZ!Box w „Sieć domowa” → „Sieć” znajdź urządzenie „homeassistant”. Zaznacz tam też „zawsze przypisuj ten sam adres IPv4”.",
      "Adres pomocniczy: adres w sieci domowej, którego nie używa żadne urządzenie i którego router nigdy nie przydziela. W FRITZ!Box zakres przydzielany przez router widać w „Sieć domowa” → „Sieć” → „Ustawienia sieciowe” → „Ustawienia IPv4” (np. od .20 do .200). Wybierz adres powyżej tego zakresu, np. `{SUGGESTION}`.",
      "Dotknij „Dalej” – kontener „ha-netz” skonfiguruje objazd w ciągu minuty. „Sprawdź” pokaże, czy pinn. łączy się z Home Assistant.",
      "Token dostępu do Home Assistant każda rodzina wpisze później w pinn. w: Ustawienia → Inteligentny dom.",
    ],
    haActive: "Objazd aktywny: przez {0} (adres pomocniczy: {1}) ✓", haWaiting: "Ustawienia objazdu oczekują na zastosowanie.", haError: "Nie udało się skonfigurować objazdu (interfejs sieciowy: {0}).",
    test_homeassistant_ok: "Home Assistant jest osiągalny ✓",
    test_homeassistant_unreachable: "Home Assistant jest (jeszcze) nieosiągalny. Po „Dalej” poczekaj do minuty i sprawdź ponownie.",
    test_homeassistant_missing: "Wpisz adres IP Home Assistant.",

    t_apps: "Aplikacje i urządzenia",
    i_apps: "Prawie gotowe! Na telefonach członków rodziny potrzebne są:",
    a_home_t: "pinn. na ekranie głównym (dla wszystkich)",
    a_home: [
      "iPhone/iPad: otwórz {ADDRESS} w Safari → ikona udostępniania (kwadrat ze strzałką) → „Dodaj do ekranu początkowego” → „Dodaj”. Powiadomienia push działają tylko w ten sposób (iOS 16.4 lub nowszy).",
      "Android: otwórz {ADDRESS} w Chrome → ⋮ w prawym górnym rogu → „Zainstaluj aplikację” albo „Dodaj do ekranu głównego”.",
      "Zawsze używaj adresu https – nie adresu z :8090.",
    ],
    a_vpn: "Poza domem – instrukcja w kroku „Korzystanie poza domem”:",
    a_traccar: "Tylko do śledzenia lokalizacji:",
    a_icloud_t: "Kalendarz iCloud (iPhone)",
    a_icloud: "Każda rodzina łączy swój kalendarz iCloud samodzielnie w pinn. w: Ustawienia → Kalendarz. Potrzebne jest do tego hasło aplikacji: [account.apple.com](https://account.apple.com) → „Logowanie i bezpieczeństwo” → „Hasła aplikacji” → „+” → nazwa `pinn.` → wyświetlone hasło (xxxx-xxxx-xxxx-xxxx) wpisz w pinn.",
    a_push_t: "Powiadomienia push",
    a_push: "Każda osoba włącza je w pinn. w: Ustawienia → Powiadomienia → „Włącz na tym urządzeniu” – na iPhonie tylko w aplikacji z ekranu głównego.",

    t_summary: "Podsumowanie",
    i_summary: "Sprawdź szczegóły. Po „Zapisz i uruchom” pinn. zastosuje wszystko i na krótko uruchomi się ponownie (ok. 10–20 sekund).",
    S_ADDRESS: "Adres", S_REBIND: "Wyjątek DNS rebind", S_REMOTE: "Poza domem", S_AI: "Sztuczna inteligencja", S_LOCATION: "Lokalizacja",
    L_PINN_PUSH_KONTAKT: "Kontakt dla usług powiadomień push",
    h_push: "Apple i Google wymagają adresu kontaktowego (e-mail) dla powiadomień push. Puste = pinn. użyje własnego adresu.",
    L_PINN_CALDAV_HOSTS: "Dozwolone serwery CalDAV",
    h_caldav: "Tylko dla własnych serwerów kalendarza (Baïkal, Radicale, Nextcloud …). Adresy oddzielaj spacjami, np. dav.example.org. Bez HTTPS tylko adresy sieci domowej z http:// na początku, np. http://192.168.1.20:5232. Puste = CalDAV wyłączony.",
    restart: "pinn. uruchamia się ponownie …", restartOk: "uruchomiono ponownie ✓", restartError: "pinn. nie odpowiada. Odśwież stronę po minucie lub dwóch.",
    checkingHttps: "Sprawdzanie HTTPS …", checkingAll: "Sprawdzanie wszystkiego …",
    certificateTakes: "Certyfikat bezpieczeństwa jest pobierany za pierwszym razem – może to potrwać 1–2 minuty …",
    httpsOk: "Osiągalny: {0} ✓",
    httpsError: "Jeszcze nie odpowiada: {0}. Częste przyczyny: ochrona przed DNS rebind w routerze (krok 6), urządzenie poza siecią domową albo certyfikat potrzebuje jeszcze chwili. Spróbuj później przez „Sprawdź ponownie”.",
    httpsOff: "Adres HTTPS nie został skonfigurowany (krok DuckDNS).",
    t_finished: "Gotowe! 🎉",
    finishedText: "pinn. jest skonfigurowany. Od teraz otwieraj pinn. pod tym adresem i zapisz go na wszystkich telefonach (zobacz krok „Aplikacje i urządzenia”). Następnie utwórz w zarządzaniu rodzinami swoją pierwszą rodzinę.",
    checkAgain: "Sprawdź ponownie", toManagement: "Przejdź do zarządzania rodzinami",
  };
  T.cs = {
    title: "Nastavení", loading: "Načítá se nastavení …",
    next: "Další", back: "Zpět", skip: "Přeskočit", later: "Později", close: "Zavřít",
    check: "Ověřit", checking: "Ověřuje se …", saving: "Ukládá se …", copy: "Kopírovat", copied: "Zkopírováno ✓",
    guide: "Návod krok za krokem", optional: "volitelné", advanced: "Pokročilé", show: "Zobrazit",
    savedSecret: "uloženo: ••••{0}", leaveEmpty: "nech prázdné = beze změny", fromEnv: "Hodnota ze souboru .env nebo docker-compose.yaml",
    remove: "Odebrat", willBeRemoved: "bude odebráno při uložení", removeQuestion: "Odebrat tuto uloženou hodnotu?",
    step: "Krok {0} z {1}", fieldError: "Zkontroluj prosím „{0}“.", error: "To se nepovedlo.", ok: "V pořádku ✓",
    networkError: "Žádné spojení s pinn. – ujisti se prosím, že jsi v domácí síti.",
    folderMissing: "Na NAS chybí složka „konfig“. Použij prosím nový docker-compose.yaml a spusť skript pinn-setup.sh (nebo „docker compose up -d“). Bez této složky nelze nastavení uložit.",
    folderReadOnly: "Složka „konfig“ je jen pro čtení – spusť prosím znovu pinn-setup.sh.",
    serverMissing: "Na serveru stále chybí setupwizard.pb.js a pinn-setupwizard.js (pb_hooks).",
    detected: "Rozpoznáno z adresního řádku: {0}", yourAddress: "Tvá adresa pinn.:", ph_sub: "např. rodina-novakova",
    L_PORT: "Port HTTPS", h_port: "Měň jen tehdy, pokud jsi v docker-compose.yaml změnil(a) port 8443.",
    requiredInfo: "Povinné jsou jen kroky k tvé adrese. Vše ostatní můžeš přeskočit a kdykoli se vrátit: Hlavní správce → Nastavení.",
    serverOk: "pinn. běží a může ukládat nastavení ✓",
    alreadyDone: "Nastavení už bylo dokončeno. Můžeš vše zkontrolovat a změnit – na konci to použij tlačítkem „Uložit a spustit“.",
    pleaseChoose: "Vyber prosím možnost (nebo „Přeskočit“).",
    skipRequired: "Bez tohoto kroku nebudou fungovat HTTPS, push oznámení a aplikace na ploše. Přesto přeskočit?",
    requiredMissing: "Vyplň prosím pole – nebo klepni na „Přeskočit“.",
    saveAndStart: "Uložit a spustit", new: "nové", notSet: "nenastaveno", doneShort: "hotovo", open: "otevřeno",
    setUp: "nastaveno", off: "vypnuto",

    t_language: "Vítej v pinn. 👋",
    i_language: "Vyber jazyk nastavení. Použije se i pro pinn. na tomto zařízení – každý profil si později může zvolit vlastní jazyk.",

    t_start: "Co budeš potřebovat",
    i_start: "pinn. bude plně nastaveno za zhruba 20–30 minut. Každý krok se uloží, když klepneš na „Další“ – můžeš tedy kdykoli přestat a pokračovat tam, kde jsi skončil(a).",
    l_start: [
      "přístup k routeru (u FRITZ!Box: heslo na spodní straně krabičky nebo tvé vlastní)",
      "toto zařízení v domácí síti (Wi-Fi) – nejjednodušší je počítač, ale funguje i telefon",
      "účet Google, GitHub nebo Reddit pro bezplatnou službu DuckDNS",
      "volitelně: účet Google pro kalendáře Android a AI",
    ],

    t_address: "Jak chceš pinn. otevírat?",
    i_address: "Pro push oznámení, aplikaci na ploše a Google potřebuje pinn. adresu s https://.",
    c_dd: "Bezplatná adresa přes DuckDNS", c_dd_d: "Doporučeno, pokud ještě nemáš vlastní adresu. Další kroky tě provedou.",
    c_own: "Už mám vlastní adresu", c_own_d: "S vlastní doménou a HTTPS, například přes Caddy, Nginx Proxy Manager, Traefik nebo Cloudflare. DuckDNS pak nepotřebuješ.",
    h_own: "Přesně tak, jak pinn. otevíráš v prohlížeči, s https:// a případně portem.",
    ownError: "{0} na tomto zařízení neodpovídá. Zkontroluj, zda proxy přesměrovává na http://<NAS-IP>:8090 a zda je certifikát platný.",
    c_own_remote: "Není potřeba, moje adresa funguje i mimo domov",

    t_network: "Domácí síť: adresa NAS",
    i_network: "pinn. potřebuje znát adresu tvého NAS v domácí síti. Aby se tato adresa nikdy nezměnila, router ji trvale rezervuje.",
    L_NAS_IP: "IP adresa NAS",
    g_network: [
      "Podívej se do adresního řádku prohlížeče: pokud tam vidíš něco jako `http://192.168.178.20:8090`, číslo před dvojtečkou už je IP adresa NAS.",
      "Jinak se podívej do své FRITZ!Box: v prohlížeči otevři [fritz.box](http://fritz.box) a přihlas se heslem FRITZ!Box.",
      "Vlevo otevři „Domácí síť“ → „Síť“ → karta „Síťová připojení“.",
      "V seznamu najdi svůj NAS (obvykle „UGREEN…“ nebo „DXP…“) a vpravo klepni na tužku (upravit).",
      "Poznamenej si adresu IPv4 a zaškrtni „Tomuto síťovému zařízení vždy přidělit stejnou adresu IPv4“ → „Použít“.",
      "Jiné routery: hledej „Domácí síť“, „LAN“ nebo „DHCP“ – často se tomu říká „rezervace adresy“ nebo „statická IP“. V aplikaci UGREEN najdeš adresu v části Ovládací panel → Síť.",
    ],

    t_duckdns: "Tvá adresa s HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS je bezplatná služba, která dá pinn. pevnou adresu včetně bezpečnostního certifikátu. pinn. ji potřebuje pro push oznámení, aplikaci na ploše a přihlášení přes Google. Není potřeba přesměrování portů – pinn. zůstává zvenčí neviditelné.",
    L_DUCKDNS_SUBDOMAIN: "Subdoména (libovolný název)", L_DUCKDNS_TOKEN: "Token DuckDNS", L_PINN_ADRESSE: "Adresa pinn.",
    g_duckdns: [
      "Otevři [duckdns.org](https://www.duckdns.org).",
      "Vpravo nahoře se přihlas jedním z nabízených účtů (např. Google, GitHub nebo Reddit) – DuckDNS nemá vlastní heslo.",
      "Do pole „sub domain“ napiš název, např. `rodina-novakova` (jen malá písmena, číslice a pomlčky), a klepni na „add domain“. Pokud je název obsazený, zkus jiný.",
      "Nahoře na stránce uvidíš svůj „token“ – dlouhý řetězec s pomlčkami. Označ ho a zkopíruj.",
      "Vlož sem subdoménu a token a klepni na „Ověřit“. Adresu tvého NAS zaregistruje u DuckDNS pinn. samo – pole „current ip“ na webu měnit nemusíš.",
      "Token je jako heslo – nesdílej ho. Pokud se to stalo: na duckdns.org klepni na „recreate token“ a nový token zadej sem.",
    ],
    test_duckdns_ok: "DuckDNS adresu přijal ✓ – {0} teď ukazuje na tvůj NAS ({1}).",
    test_duckdns_rejected: "DuckDNS odmítl. Zkontroluj prosím subdoménu a token – subdoména musí existovat ve tvém účtu DuckDNS.",
    test_duckdns_network: "Z NAS nelze dosáhnout na duckdns.org. Má NAS přístup k internetu?",
    test_duckdns_missing: "Zadej prosím subdoménu a token.",
    test_duckdns_invalid: "Subdoména nebo token nevypadají správně.",
    test_duckdns_ip_missing: "Nejdřív zadej IP adresu NAS v kroku „Domácí síť“.",

    t_rebind: "Router: ochrana DNS rebind",
    i_rebind: "Tvá adresa pinn. ukazuje na zařízení v domácí síti. Mnoho routerů – včetně FRITZ!Box – to z ochranných důvodů blokuje. Pak se pinn. přes adresu neotevře. Pomůže výjimka právě pro tuto adresu:",
    g_rebind: [
      "Otevři [fritz.box](http://fritz.box) a přihlas se.",
      "„Domácí síť“ → „Síť“ → karta „Nastavení sítě“.",
      "Přejdi úplně dolů a rozbal „Další nastavení“.",
      "V části „Ochrana DNS rebind“ zadej do „Výjimky názvů hostitelů“ tento řádek: `{SUB}.duckdns.org`",
      "Klepni na „Použít“ a – pokud se FRITZ!Box zeptá – potvrď na krabičce.",
      "Jiné routery: v nastavení hledej „DNS rebind“ a zadej stejnou adresu jako výjimku. Pokud takové nastavení není, obvykle není co dělat.",
    ],
    rebindDone: "Hotovo – výjimka byla přidána",

    t_remote: "Používání na cestách (VPN)",
    i_remote: "pinn. záměrně není otevřeno do internetu. Na cestách se telefon bezpečně připojí domů přes VPN – jako bys byl(a) na své Wi-Fi. Jak to chceš udělat?",
    c_wg: "FRITZ!Box s WireGuard", c_wg_d: "Doporučeno, pokud máš FRITZ!Box s FRITZ!OS 7.50 nebo novějším. Zdarma, bez dalšího účtu.",
    c_ts: "Tailscale", c_ts_d: "Pro jiné routery – nebo pokud WireGuard nefunguje (např. u připojení DS-Lite). Vyžaduje bezplatný účet na tailscale.com.",
    c_none: "Jen doma", c_none_d: "Používat pinn. jen na domácí Wi-Fi. Lze kdykoli doplnit.",
    L_TS_AUTHKEY: "Klíč Tailscale (auth key)",
    g_wireguard: [
      "Otevři [fritz.box](http://fritz.box) a přihlas se. V části „Systém“ → „Aktualizace“ musí být FRITZ!OS 7.50 nebo novější (jinak tam aktualizuj).",
      "„Internet“ → „Povolit přístup“ → karta „VPN (WireGuard)“ → „Přidat připojení“.",
      "Vyber „Zjednodušené nastavení (doporučeno)“ → „Další“. Na otázku, zda se má připojit jedno zařízení, vyber „Ano“.",
      "Zadej název telefonu (např. `Telefon Anny`) → „Dokončit“. Pokud FRITZ!Box žádá o potvrzení: stiskni tlačítko na krabičce nebo potvrď na telefonu.",
      "Pokud FRITZ!Box žádá o účet MyFRITZ!: zřiď si ho zdarma – díky němu telefon na cestách najde tvou krabičku.",
      "Zobrazí se QR kód. Na telefon nainstaluj aplikaci „WireGuard“: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "V aplikaci WireGuard klepni na „+“ → „Naskenovat QR kód“ (iPhone: „Vytvořit z QR kódu“) → naskenuj kód na obrazovce → pojmenuj ho → povol přidání konfigurace VPN.",
      "Test: na telefonu vypni Wi-Fi, zapni WireGuard a otevři {ADDRESS}.",
      "Postup od „Přidat připojení“ zopakuj pro každý další telefon – každé zařízení má vlastní připojení.",
    ],
    wgOnlyPinnTitle: "Povolit jen pinn. (např. pro příbuzné)",
    wgOnlyPinn: "Pokud má zařízení přes VPN dosáhnout jen na pinn., a ne na celou domácí síť: v aplikaci WireGuard klepni na připojení → „Upravit“ → u „Povolené IP“ vše nahraď za `{NAS_IP}/32, {ROUTER_IP}/32` → „Uložit“. Druhá adresa je router (pro překlad názvů). Pozor: omezení platí na onom zařízení.",
    wgDsLite: "Na cestách to nefunguje? Některá připojení (DS-Lite, běžné u kabelu a optiky) nemají vlastní adresu IPv4 – WireGuard pak funguje, jen když má telefon na cestách IPv6. V takovém případě použij Tailscale.",
    g_tailscale: [
      "Otevři [login.tailscale.com](https://login.tailscale.com/start) a vytvoř bezplatný účet (např. přihlášením přes Google, Microsoft nebo Apple).",
      "V administrační konzoli nahoře „Settings“ → vlevo „Keys“ → „Generate auth key…“.",
      "Ponech výchozí nastavení → „Generate key“ → zkopíruj klíč (začíná `tskey-auth-`) a vlož ho výše.",
      "Klepni na „Další“. Kontejner „tailscale“ na NAS se jím do minuty přihlásí.",
      "Zpět v administrační konzoli Tailscale: karta „Machines“ → u zařízení „pinn“ klepni na „…“ → „Edit route settings…“ → zaškrtni `{NAS_IP}/32` → „Save“.",
      "Také u „pinn“ pod „…“ → vyber „Disable key expiry“ – jinak se NAS musí každých 180 dní znovu přihlašovat.",
      "Na každý telefon nainstaluj aplikaci „Tailscale“ ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) a přihlas se stejným účtem. Příbuzné pozveš v administrační konzoli v části „Users“.",
      "Test: na telefonu vypni Wi-Fi, připoj Tailscale a otevři {ADDRESS}.",
    ],
    noRemote: "Žádný problém – pinn. pak funguje na tvé domácí Wi-Fi. Vzdálený přístup můžeš kdykoli doplnit v části Hlavní správce → Nastavení.",

    t_google: "Google: kalendáře a kontakty Android",
    i_google: "Volitelné. Potřebné, pokud chceš v pinn. vidět kalendáře Google (Android) nebo narozeniny z kontaktů Google. Nastavuje se jednou pro celý server – poté se každý do pinn. přihlásí vlastním účtem Google. Pro iPhone/iCloud tu není co dělat.",
    googleNeedsHttps: "Google potřebuje adresu HTTPS z kroku „DuckDNS“.",
    L_REDIRECT: "Přesměrovací URI (pro Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "ID klienta", L_PINN_GOOGLE_CLIENT_SECRET: "Tajný klíč klienta",
    g_google: [
      "Otevři [console.cloud.google.com](https://console.cloud.google.com) a přihlas se účtem Google (poprvé přijmi podmínky použití).",
      "Nahoře klepni na výběr projektu → „Nový projekt“ → název `pinn` → „Vytvořit“. Potom nahoře vyber projekt „pinn“.",
      "Zapni tři rozhraní API – každé otevři a klepni na „Povolit“: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Otevři [Google Auth Platform](https://console.cloud.google.com/auth/overview) → „Začínáme“: název aplikace `pinn.`, e-mail podpory = tvá adresa → publikum „Externí“ → kontaktní e-mail → souhlas → „Vytvořit“.",
      "Vlevo „Publikum“ → „Publikovat aplikaci“ → potvrď. Důležité: ve stavu „Testování“ vyprší každé propojení s Googlem po 7 dnech.",
      "Vlevo „Klienti“ → „Vytvořit klienta“ → typ aplikace „Webová aplikace“, název `pinn.`.",
      "U „Autorizované přesměrovací URI“ → „Přidat URI“ a vlož přesně tuto adresu: `{REDIRECT}` → „Vytvořit“.",
      "Zkopíruj ID klienta a tajný klíč klienta, vlož je sem a klepni na „Ověřit“. (Google zobrazí tajný klíč jen jednou – jinak u klienta použij „Přidat tajný klíč“.)",
      "Při pozdějším připojení Google zobrazí „Google tuto aplikaci neověřil“. U tvé soukromé aplikace je to normální: „Pokročilé“ → „Přejít na pinn.“.",
    ],
    test_google_ok: "Google tohoto klienta zná ✓",
    test_google_uri: "ID klienta a tajný klíč jsou správné, ale v klientovi chybí přesměrovací URI: {0}",
    test_google_invalid: "Google toto ID klienta nebo tajný klíč nezná – zkopíruj je prosím znovu.",
    test_google_network: "Z NAS nelze dosáhnout na Google.",
    test_google_missing: "Zadej prosím ID klienta a tajný klíč klienta.",

    t_ai: "AI pro recepty (Google Gemini)",
    i_ai: "Volitelné. AI čte recepty z textu, fotek, PDF a odkazů mnohem lépe a najde tvůj kalendář svozu odpadu. Klíč je zdarma a zůstává na NAS – aplikace s Googlem nikdy nekomunikují přímo.",
    L_PINN_GEMINI_KEY: "Klíč API Gemini", L_PINN_GEMINI_MODELL: "Pevný model",
    h_model: "Prázdné = automaticky aktuální model Flash.",
    g_ai: [
      "Otevři [aistudio.google.com/apikey](https://aistudio.google.com/apikey) a přihlas se účtem Google.",
      "Klepni na „Create API key“. Pokud se Google zeptá na projekt, vyber projekt „pinn“ z předchozího kroku nebo vytvoř nový.",
      "Zkopíruj klíč (obvykle začíná `AIza` nebo `AQ.`), vlož ho sem a klepni na „Ověřit“.",
      "Dobré vědět: v bezplatné variantě smí Google odeslané texty receptů používat ke zlepšování svých služeb.",
    ],
    test_gemini_ok: "Klíč je platný ✓",
    test_gemini_invalid: "Google klíč odmítá – zkopíruj ho prosím znovu.",
    test_gemini_blocked: "Klíč je pro API Gemini zablokován. Vytvoř prosím v AI Studiu nový klíč.",
    test_gemini_network: "Z NAS nelze dosáhnout na Google.",
    test_gemini_missing: "Zadej prosím klíč.",

    t_location: "Poloha (Rodina → živé polohy)",
    i_location: "Volitelné. Telefony sdílejí polohu přímo v pinn. – tady není co zadávat. Kontejner „traccar“ je potřeba jen pro GPS lokátory s kartou SIM.",
    l_location: [
      "Sdílení polohy funguje přímo v pinn. (Rodina → Poloha). Aby se poloha odesílala i při zavřeném pinn., nainstaluj aplikaci „Traccar Client“ – odesílá přímo do pinn.",
      "pinn. později zobrazí adresu serveru a ID zařízení pro každou osobu v části Rodina → ⚙︎ Poloha.",
      "Na cestách potřebuje telefon VPN z kroku „Používání na cestách“.",
      "GPS lokátory s kartou SIM (např. na obojku psa) odesílají z mobilní sítě – to vyžaduje přesměrování portů v routeru. pinn. ukáže návod při přidání lokátoru.",
    ],
    appTraccar: "Aplikace „Traccar Client“:",
    h_traccar: "Vyplň jen tehdy, pokud sis v Traccaru už sám (sama) vytvořil(a) účet. Prázdné = pinn. si ho vytvoří samo.",
    L_PINN_TRACCAR_EMAIL: "E-mail Traccar", L_PINN_TRACCAR_PASSWORT: "Heslo Traccar",
    test_traccar_ok: "Traccar běží ✓",
    test_traccar_unreachable: "Kontejner „traccar“ neběží – pro telefony není potřeba. Jen pro GPS lokátory: přidej do souboru .env COMPOSE_PROFILES=tracker.",

    t_ha: "Chytrá domácnost: Home Assistant",
    i_ha: "Volitelné. Kde běží tvůj Home Assistant?",
    c_ha_none: "Žádný Home Assistant",
    c_ha_device: "Na samostatném zařízení", c_ha_device_d: "např. Raspberry Pi nebo Home Assistant Green.",
    c_ha_vm: "Jako virtuální stroj na tomto NAS", c_ha_vm_d: "Pak pinn. zřídí malou síťovou oklikou – jinak NAS na virtuální stroj nedosáhne.",
    haDeviceInfo: "Tady není co zadávat. Každá rodina nastaví připojení v pinn. v části Nastavení → Chytrá domácnost.",
    L_HA_IP: "IP adresa Home Assistant", L_HILFS_IP: "Volná pomocná adresa", L_NAS_NETZWERKKARTE: "Síťové rozhraní NAS",
    h_interface: "„auto“ = pinn. síťové rozhraní rozpozná samo.",
    g_ha: [
      "IP Home Assistant: v Home Assistant „Nastavení“ → „Systém“ → „Síť“ – nebo najdi zařízení „homeassistant“ ve FRITZ!Box v části „Domácí síť“ → „Síť“. Také tam zaškrtni „vždy přidělit stejnou adresu IPv4“.",
      "Pomocná adresa: adresa v domácí síti, kterou nepoužívá žádné zařízení a router ji nikdy nepřiděluje. Ve FRITZ!Box ukáže „Domácí síť“ → „Síť“ → „Nastavení sítě“ → „Nastavení IPv4“ rozsah, který router přiděluje (např. .20 až .200). Vyber adresu nad ním, např. `{SUGGESTION}`.",
      "Klepni na „Další“ – kontejner „ha-netz“ okliku zřídí do minuty. „Ověřit“ ukáže, zda pinn. na Home Assistant dosáhne.",
      "Každá rodina zadá přístupový token Home Assistant později v pinn. v části Nastavení → Chytrá domácnost.",
    ],
    haActive: "Oklika aktivní přes {0} (pomocná adresa {1}) ✓", haWaiting: "Oklika čeká na nastavení.", haError: "Okliku se nepodařilo zřídit (síťové rozhraní: {0}).",
    test_homeassistant_ok: "Home Assistant je dosažitelný ✓",
    test_homeassistant_unreachable: "Home Assistant není (zatím) dosažitelný. Po „Další“ počkej až minutu a ověř znovu.",
    test_homeassistant_missing: "Zadej prosím IP adresu Home Assistant.",

    t_apps: "Aplikace a zařízení",
    i_apps: "Skoro hotovo! Tohle členové rodiny potřebují na svých telefonech:",
    a_home_t: "pinn. na ploše (pro všechny)",
    a_home: [
      "iPhone/iPad: otevři {ADDRESS} v Safari → ikona sdílení (čtverec se šipkou) → „Přidat na plochu“ → „Přidat“. Jen takto fungují push oznámení (iOS 16.4 nebo novější).",
      "Android: otevři {ADDRESS} v Chrome → ⋮ vpravo nahoře → „Nainstalovat aplikaci“ nebo „Přidat na plochu“.",
      "Vždy používej adresu https – ne adresu s :8090.",
    ],
    a_vpn: "Pro cesty – nastavení viz krok „Používání na cestách“:",
    a_traccar: "Jen pro sledování polohy:",
    a_icloud_t: "Kalendář iCloud (iPhone)",
    a_icloud: "Každá rodina si kalendář iCloud připojí sama v pinn. v části Nastavení → Kalendář. K tomu je potřeba heslo pro konkrétní aplikaci: [account.apple.com](https://account.apple.com) → „Přihlášení a zabezpečení“ → „Hesla pro konkrétní aplikace“ → „+“ → název `pinn.` → zobrazené heslo (xxxx-xxxx-xxxx-xxxx) zadej v pinn.",
    a_push_t: "Push oznámení",
    a_push: "Každý je zapne v pinn. v části Nastavení → Oznámení → „Aktivovat na tomto zařízení“ – na iPhonu jen v aplikaci z plochy.",

    t_summary: "Shrnutí",
    i_summary: "Zkontroluj podrobnosti. Tlačítkem „Uložit a spustit“ pinn. vše použije a jednou krátce restartuje (asi 10–20 sekund).",
    S_ADDRESS: "Adresa", S_REBIND: "Výjimka DNS rebind", S_REMOTE: "Na cestách", S_AI: "AI", S_LOCATION: "Poloha",
    L_PINN_PUSH_KONTAKT: "Kontakt pro push služby",
    h_push: "Apple a Google vyžadují pro push oznámení kontaktní adresu (e-mail). Prázdné = pinn. použije vlastní adresu.",
    L_PINN_CALDAV_HOSTS: "Povolené servery CalDAV",
    h_caldav: "Jen pro vlastní kalendářové servery (Baïkal, Radicale, Nextcloud …). Adresy oddělujte mezerami, např. dav.example.org. Bez HTTPS jen adresy domácí sítě s http:// na začátku, např. http://192.168.1.20:5232. Prázdné = CalDAV vypnutý.",
    restart: "pinn. se restartuje …", restartOk: "restartováno ✓", restartError: "pinn. neodpovídá. Načti stránku prosím znovu za minutu nebo dvě.",
    checkingHttps: "Ověřuje se HTTPS …", checkingAll: "Ověřuje se vše …",
    certificateTakes: "Bezpečnostní certifikát se poprvé stahuje – může to trvat 1–2 minuty …",
    httpsOk: "{0} je dosažitelné ✓",
    httpsError: "{0} zatím neodpovídá. Časté příčiny: ochrana DNS rebind v routeru (krok 6), toto zařízení není v domácí síti, nebo certifikát potřebuje trochu víc času. Vyzkoušej později přes „Ověřit znovu“.",
    httpsOff: "Není nastavena žádná adresa HTTPS (krok DuckDNS).",
    t_finished: "Hotovo! 🎉",
    finishedText: "pinn. je nastaveno. Od teď otevírej pinn. přes tuto adresu a ulož ji na všechny telefony (viz „Aplikace a zařízení“). Dále ve správě rodiny vytvoř svou první rodinu.",
    checkAgain: "Ověřit znovu", toManagement: "Ke správě rodiny",
  };

  // Swedish (since 1.156.0)
  T.sv = {
    title: "Inställning", loading: "Inställningen laddas …",
    next: "Nästa", back: "Tillbaka", skip: "Hoppa över", later: "Senare", close: "Stäng",
    check: "Kontrollera", checking: "Kontrollerar …", saving: "Sparar …", copy: "Kopiera", copied: "Kopierat ✓",
    guide: "Steg-för-steg-guide", optional: "valfritt", advanced: "Avancerat", show: "Visa",
    savedSecret: "sparat: ••••{0}", leaveEmpty: "lämna tomt = oförändrat", fromEnv: "Värde från .env eller docker-compose.yaml",
    remove: "Ta bort", willBeRemoved: "tas bort vid sparande", removeQuestion: "Ta bort det här sparade värdet?",
    step: "Steg {0} av {1}", fieldError: "Kontrollera ”{0}”.", error: "Det fungerade inte.", ok: "OK ✓",
    networkError: "Ingen anslutning till pinn. – se till att du är på ditt hemnätverk.",
    folderMissing: "Mappen ”konfig” saknas på NAS. Använd den nya docker-compose.yaml och kör skriptet pinn-setup.sh (eller ”docker compose up -d”). Utan den här mappen kan inställningen inte spara något.",
    folderReadOnly: "Mappen ”konfig” är skrivskyddad – kör pinn-setup.sh igen.",
    serverMissing: "setupwizard.pb.js och pinn-setupwizard.js (pb_hooks) saknas fortfarande på servern.",
    detected: "Hittad i adressfältet: {0}", yourAddress: "Din pinn.-adress:", ph_sub: "t.ex. svensson",
    L_PORT: "HTTPS-port", h_port: "Ändra bara om du har ändrat port 8443 i docker-compose.yaml.",
    requiredInfo: "Bara stegen för din adress är obligatoriska. Du kan hoppa över allt annat och komma tillbaka när som helst: Huvudadministratör → Inställning.",
    serverOk: "pinn. körs och kan spara inställningarna ✓",
    alreadyDone: "Inställningen är redan slutförd. Du kan kontrollera och ändra allt – tillämpa det i slutet med ”Spara och starta”.",
    pleaseChoose: "Välj ett alternativ (eller ”Hoppa över”).",
    skipRequired: "Utan det här steget fungerar inte HTTPS, push-notiser och appen på hemskärmen. Hoppa över ändå?",
    requiredMissing: "Fyll i fälten – eller tryck på ”Hoppa över”.",
    saveAndStart: "Spara och starta", new: "ny", notSet: "inte inställd", doneShort: "klart", open: "öppen",
    setUp: "inställd", off: "av",

    t_language: "Välkommen till pinn. 👋",
    i_language: "Välj språk för inställningen. Det används också för pinn. på den här enheten – varje profil kan senare välja sitt eget språk.",

    t_start: "Det här behöver du",
    i_start: "pinn. är helt inställt på ungefär 20–30 minuter. Varje steg sparas när du trycker på ”Nästa” – du kan alltså avbryta när som helst och fortsätta där du slutade.",
    l_start: [
      "Åtkomst till din router (för en FRITZ!Box: lösenordet på undersidan av lådan eller ditt eget)",
      "den här enheten på ditt hemnätverk (Wi-Fi) – en dator är enklast, men en telefon fungerar också",
      "ett Google-, GitHub- eller Reddit-konto för den kostnadsfria tjänsten DuckDNS",
      "valfritt: ett Google-konto för Android-kalendrar och AI",
    ],

    t_address: "Hur vill du öppna pinn.?",
    i_address: "För push-notiser, appen på hemskärmen och Google behöver pinn. en adress med https://.",
    c_dd: "Gratis adress via DuckDNS", c_dd_d: "Rekommenderas om du inte har en egen adress ännu. Nästa steg visar hur du gör.",
    c_own: "Jag har redan en egen adress", c_own_d: "Med egen domän och HTTPS, till exempel via Caddy, Nginx Proxy Manager, Traefik eller Cloudflare. Då behöver du inte DuckDNS.",
    h_own: "Precis som du öppnar pinn. i webbläsaren, med https:// och port om det behövs.",
    ownError: "{0} svarar inte på den här enheten. Kontrollera att din proxy skickar vidare till http://<NAS-IP>:8090 och att certifikatet är giltigt.",
    c_own_remote: "Behövs inte, min adress fungerar även på språng",

    t_network: "Hemnätverk: NAS-adress",
    i_network: "pinn. behöver känna till adressen till din NAS på hemnätverket. För att den adressen aldrig ska ändras reserverar routern den permanent.",
    L_NAS_IP: "NAS:ens IP-adress",
    g_network: [
      "Titta i webbläsarens adressfält: visar det något som `http://192.168.178.20:8090` är talet före kolonet redan NAS:ens IP-adress.",
      "Annars, kontrollera din FRITZ!Box: öppna [fritz.box](http://fritz.box) i webbläsaren och logga in med FRITZ!Box-lösenordet.",
      "Öppna till vänster ”Home Network” → ”Network” → fliken ”Network Connections”.",
      "Hitta din NAS i listan (oftast ”UGREEN…” eller ”DXP…”) och tryck på pennan (redigera) till höger.",
      "Anteckna IPv4-adressen och bocka i ”Always assign this network device the same IPv4 address” → ”Apply”.",
      "Andra routrar: leta efter ”Hemnätverk”, ”LAN” eller ”DHCP” – ofta heter det ”reservera adress” eller ”statisk IP”. I UGREEN-appen hittar du adressen under Kontrollpanelen → Nätverk.",
    ],

    t_duckdns: "Din adress med HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS är en kostnadsfri tjänst som ger pinn. en fast adress inklusive ett säkerhetscertifikat. pinn. behöver det för push-notiser, hemskärmsappen och Google-inloggning. Ingen portvidarebefordran behövs – pinn. förblir osynligt utifrån.",
    L_DUCKDNS_SUBDOMAIN: "Underdomän (valfritt namn)", L_DUCKDNS_TOKEN: "DuckDNS-token", L_PINN_ADRESSE: "pinn.-adress",
    g_duckdns: [
      "Öppna [duckdns.org](https://www.duckdns.org).",
      "Logga in uppe till höger med ett av de erbjudna kontona (t.ex. Google, GitHub eller Reddit) – DuckDNS har inget eget lösenord.",
      "Skriv ett namn i fältet ”sub domain”, t.ex. `svensson` (bara små bokstäver, siffror och bindestreck), och tryck på ”add domain”. Är namnet upptaget, prova ett annat.",
      "Överst på sidan ser du din ”token” – en lång sträng med bindestreck. Markera och kopiera den.",
      "Klistra in underdomän och token här och tryck på ”Kontrollera”. pinn. registrerar din NAS:s adress hos DuckDNS själv – du behöver inte ändra fältet ”current ip” på webbplatsen.",
      "Token är som ett lösenord – dela den inte. Om det har hänt: tryck på ”recreate token” på duckdns.org och ange den nya token här.",
    ],
    test_duckdns_ok: "DuckDNS godkände adressen ✓ – {0} pekar nu på din NAS ({1}).",
    test_duckdns_rejected: "DuckDNS nekade. Kontrollera underdomän och token – underdomänen måste finnas i ditt DuckDNS-konto.",
    test_duckdns_network: "duckdns.org kan inte nås från NAS. Har NAS internetåtkomst?",
    test_duckdns_missing: "Ange underdomän och token.",
    test_duckdns_invalid: "Underdomän eller token ser inte rätt ut.",
    test_duckdns_ip_missing: "Ange först NAS:ens IP-adress i steget ”Hemnätverk”.",

    t_rebind: "Router: DNS-rebind-skydd",
    i_rebind: "Din pinn.-adress pekar på en enhet på ditt hemnätverk. Många routrar – inklusive FRITZ!Box – blockerar detta som skydd. Då öppnas inte pinn. via adressen. Ett undantag för just den här adressen löser det:",
    g_rebind: [
      "Öppna [fritz.box](http://fritz.box) och logga in.",
      "”Home Network” → ”Network” → fliken ”Network Settings”.",
      "Scrolla längst ned och öppna ”additional settings”.",
      "I avsnittet ”DNS Rebind Protection” anger du den här raden under ”Host name exceptions”: `{SUB}.duckdns.org`",
      "Tryck på ”Apply” och – om FRITZ!Box frågar – bekräfta på lådan.",
      "Andra routrar: sök i inställningarna efter ”DNS rebind” och ange samma adress som undantag. Finns ingen sådan inställning behöver du oftast inte göra något.",
    ],
    rebindDone: "Klart – undantaget har lagts till",

    t_remote: "Använd på resa (VPN)",
    i_remote: "pinn. är medvetet inte öppet mot internet. På resa ansluter telefonen säkert till ditt hem via VPN – som om du var på ditt Wi-Fi. Hur vill du göra det?",
    c_wg: "FRITZ!Box med WireGuard", c_wg_d: "Rekommenderas om du har en FRITZ!Box med FRITZ!OS 7.50 eller senare. Kostnadsfritt, inget extra konto behövs.",
    c_ts: "Tailscale", c_ts_d: "För andra routrar – eller om WireGuard inte fungerar (t.ex. med DS-Lite-anslutningar). Kräver ett kostnadsfritt konto på tailscale.com.",
    c_none: "Bara hemma", c_none_d: "Använd pinn. bara på ditt hem-Wi-Fi. Kan läggas till när som helst.",
    L_TS_AUTHKEY: "Tailscale-nyckel (auth key)",
    g_wireguard: [
      "Öppna [fritz.box](http://fritz.box) och logga in. Under ”System” → ”Update” måste det stå FRITZ!OS 7.50 eller senare (uppdatera där om inte).",
      "”Internet” → ”Permit Access” → fliken ”VPN (WireGuard)” → ”Add connection”.",
      "Välj ”Simplified setup (recommended)” → ”Next”. På frågan om en enskild enhet ska anslutas väljer du ”Yes”.",
      "Ange ett namn för telefonen (t.ex. `Annas telefon`) → ”Finish”. Om FRITZ!Box ber om bekräftelse: tryck på en knapp på lådan eller bekräfta på telefonen.",
      "Om FRITZ!Box frågar efter ett MyFRITZ!-konto: skapa det kostnadsfritt – så hittar telefonen din låda på resa.",
      "En QR-kod visas. Installera appen ”WireGuard” på telefonen: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "I WireGuard-appen trycker du på ”+” → ”Scan from QR code” (iPhone: ”Create from QR code”) → skanna koden på skärmen → ge den ett namn → tillåt att VPN-konfigurationen läggs till.",
      "Test: stäng av Wi-Fi på telefonen, slå på WireGuard och öppna {ADDRESS}.",
      "Upprepa stegen från ”Add connection” för varje annan telefon – varje enhet får sin egen anslutning.",
    ],
    wgOnlyPinnTitle: "Tillåt bara pinn. (t.ex. för släktingar)",
    wgOnlyPinn: "Om en enhet bara ska nå pinn. via VPN och inte hela ditt hemnätverk: tryck i WireGuard-appen på anslutningen → ”Edit” → under ”Allowed IPs” ersätter du allt med `{NAS_IP}/32, {ROUTER_IP}/32` → ”Save”. Den andra adressen är routern (för namnuppslag). Obs: begränsningen gäller på den enheten.",
    wgDsLite: "Fungerar det inte på resa? Vissa anslutningar (DS-Lite, vanligt med kabel och fiber) har ingen egen IPv4-adress – då fungerar WireGuard bara om telefonen har IPv6 på resa. Använd i så fall Tailscale.",
    g_tailscale: [
      "Öppna [login.tailscale.com](https://login.tailscale.com/start) och skapa ett kostnadsfritt konto (t.ex. logga in med Google, Microsoft eller Apple).",
      "I administrationskonsolen, ”Settings” överst → ”Keys” till vänster → ”Generate auth key…”.",
      "Behåll standardvärdena → ”Generate key” → kopiera nyckeln (börjar med `tskey-auth-`) och klistra in den ovan.",
      "Tryck på ”Nästa”. Containern ”tailscale” på NAS använder den för att logga in inom en minut.",
      "Tillbaka i Tailscales administrationskonsol: fliken ”Machines” → på enheten ”pinn” tryck på ”…” → ”Edit route settings…” → bocka i `{NAS_IP}/32` → ”Save”.",
      "Också på ”pinn” under ”…” → välj ”Disable key expiry” – annars måste NAS logga in igen var 180:e dag.",
      "Installera appen ”Tailscale” på varje telefon ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) och logga in med samma konto. Bjud in släktingar under ”Users” i administrationskonsolen.",
      "Test: stäng av Wi-Fi på telefonen, anslut Tailscale och öppna {ADDRESS}.",
    ],
    noRemote: "Ingen fara – pinn. fungerar då på ditt hem-Wi-Fi. Du kan lägga till fjärråtkomst när som helst under Huvudadministratör → Inställning.",

    t_google: "Google: Android-kalendrar och kontakter",
    i_google: "Valfritt. Behövs om du vill se Google-kalendrar (Android) eller födelsedagar från Google-kontakter i pinn. Det ställs in en gång för hela servern – därefter loggar varje person in i pinn. med sitt eget Google-konto. Inget att göra här för iPhone/iCloud.",
    googleNeedsHttps: "Google behöver HTTPS-adressen från steget ”DuckDNS”.",
    L_REDIRECT: "Redirect URI (för Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Klient-ID", L_PINN_GOOGLE_CLIENT_SECRET: "Klienthemlighet",
    g_google: [
      "Öppna [console.cloud.google.com](https://console.cloud.google.com) och logga in med ett Google-konto (godkänn användarvillkoren första gången).",
      "Tryck på projektväljaren överst → ”New project” → namn `pinn` → ”Create”. Välj sedan projektet ”pinn” överst.",
      "Aktivera tre API:er – öppna var och en och tryck på ”Enable”: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Öppna [Google Auth Platform](https://console.cloud.google.com/auth/overview) → ”Get started”: appnamn `pinn.`, supportadress = din adress → målgrupp ”External” → kontaktadress → godkänn → ”Create”.",
      "Till vänster ”Audience” → ”Publish app” → bekräfta. Viktigt: i statusen ”Testing” upphör varje Google-anslutning efter 7 dagar.",
      "Till vänster ”Clients” → ”Create client” → programtyp ”Web application”, namn `pinn.`.",
      "Under ”Authorized redirect URIs” → ”Add URI” och klistra in exakt den här adressen: `{REDIRECT}` → ”Create”.",
      "Kopiera klient-ID och klienthemlighet, klistra in dem här och tryck på ”Kontrollera”. (Google visar hemligheten bara en gång – annars använd ”Add secret” på klienten.)",
      "När du ansluter senare visar Google ”Google hasn't verified this app”. Det är normalt för din privata app: ”Advanced” → ”Go to pinn.”.",
    ],
    test_google_ok: "Google känner igen den här klienten ✓",
    test_google_uri: "Klient-ID och hemlighet är rätt, men redirect-URI:n saknas i klienten: {0}",
    test_google_invalid: "Google känner inte igen det här klient-ID:t eller hemligheten – kopiera dem igen.",
    test_google_network: "Google kan inte nås från NAS.",
    test_google_missing: "Ange klient-ID och klienthemlighet.",

    t_ai: "AI för recept (Google Gemini)",
    i_ai: "Valfritt. AI läser recept från text, foton, PDF-filer och länkar mycket bättre och hittar din sopkalender. Nyckeln är kostnadsfri och stannar på NAS – apparna pratar aldrig direkt med Google.",
    L_PINN_GEMINI_KEY: "Gemini API-nyckel", L_PINN_GEMINI_MODELL: "Fast modell",
    h_model: "Tomt = den aktuella Flash-modellen automatiskt.",
    g_ai: [
      "Öppna [aistudio.google.com/apikey](https://aistudio.google.com/apikey) och logga in med ett Google-konto.",
      "Tryck på ”Create API key”. Om Google frågar efter ett projekt, välj projektet ”pinn” från föregående steg eller skapa ett nytt.",
      "Kopiera nyckeln (börjar oftast med `AIza` eller `AQ.`), klistra in den här och tryck på ”Kontrollera”.",
      "Bra att veta: i den kostnadsfria nivån kan Google använda de skickade recepttexterna för att förbättra sina tjänster.",
    ],
    test_gemini_ok: "Nyckeln är giltig ✓",
    test_gemini_invalid: "Google avvisar nyckeln – kopiera den igen.",
    test_gemini_blocked: "Nyckeln är spärrad för Gemini API. Skapa en ny nyckel i AI Studio.",
    test_gemini_network: "Google kan inte nås från NAS.",
    test_gemini_missing: "Ange nyckeln.",

    t_location: "Position (Familj → live-positioner)",
    i_location: "Valfritt. Telefoner delar sin position direkt i pinn. – inget att ange här. Containern ”traccar” behövs bara för GPS-spårare med SIM-kort.",
    l_location: [
      "Positionsdelning fungerar direkt i pinn. (Familj → Position). För att fortsätta skicka medan pinn. är stängt, installera appen ”Traccar Client” – den skickar direkt till pinn.",
      "pinn. visar senare serveradressen och enhets-ID för varje person under Familj → ⚙︎ Position.",
      "På resa behöver telefonen VPN från steget ”Använd på resa”.",
      "GPS-spårare med SIM-kort (t.ex. på ett hundhalsband) skickar via mobilnätet – det kräver portvidarebefordran i routern. pinn. visar instruktionerna när du lägger till spåraren.",
    ],
    appTraccar: "Appen ”Traccar Client”:",
    h_traccar: "Fyll bara i om du redan har skapat ett konto i Traccar själv. Tomt = pinn. skapar ett själv.",
    L_PINN_TRACCAR_EMAIL: "Traccar-e-post", L_PINN_TRACCAR_PASSWORT: "Traccar-lösenord",
    test_traccar_ok: "Traccar körs ✓",
    test_traccar_unreachable: "Containern ”traccar” körs inte – behövs inte för telefoner. Bara för GPS-spårare: lägg till COMPOSE_PROFILES=tracker i filen .env.",

    t_ha: "Smarta hem: Home Assistant",
    i_ha: "Valfritt. Var körs din Home Assistant?",
    c_ha_none: "Ingen Home Assistant",
    c_ha_device: "På en separat enhet", c_ha_device_d: "t.ex. Raspberry Pi eller Home Assistant Green.",
    c_ha_vm: "Som virtuell maskin på den här NAS", c_ha_vm_d: "Då ställer pinn. in en liten nätverksomväg – annars når NAS inte den virtuella maskinen.",
    haDeviceInfo: "Inget att ange här. Varje familj ställer in anslutningen i pinn. under Inställningar → Smarta hem.",
    L_HA_IP: "Home Assistants IP-adress", L_HILFS_IP: "Ledig hjälpadress", L_NAS_NETZWERKKARTE: "NAS:ens nätverkskort",
    h_interface: "”auto” = pinn. hittar nätverkskortet själv.",
    g_ha: [
      "Home Assistants IP: i Home Assistant ”Settings” → ”System” → ”Network” – eller hitta enheten ”homeassistant” i FRITZ!Box under ”Home Network” → ”Network”. Bocka också i ”always assign the same IPv4 address” där.",
      "Hjälpadress: en adress på ditt hemnätverk som ingen enhet använder och som routern aldrig delar ut. I FRITZ!Box visar ”Home Network” → ”Network” → ”Network Settings” → ”IPv4 settings” intervallet som routern delar ut (t.ex. .20 till .200). Välj en adress ovanför det, t.ex. `{SUGGESTION}`.",
      "Tryck på ”Nästa” – containern ”ha-netz” ställer in omvägen inom en minut. ”Kontrollera” visar om pinn. kan nå Home Assistant.",
      "Varje familj anger Home Assistants åtkomsttoken senare i pinn. under Inställningar → Smarta hem.",
    ],
    haActive: "Omväg aktiv via {0} (hjälpadress {1}) ✓", haWaiting: "Omvägen väntar på inställningarna.", haError: "Omvägen kunde inte ställas in (nätverkskort: {0}).",
    test_homeassistant_ok: "Home Assistant kan nås ✓",
    test_homeassistant_unreachable: "Home Assistant kan inte nås (än). Efter ”Nästa”, vänta upp till en minut och kontrollera igen.",
    test_homeassistant_missing: "Ange Home Assistants IP-adress.",

    t_apps: "Appar och enheter",
    i_apps: "Nästan klart! Det här behöver familjemedlemmarna på sina telefoner:",
    a_home_t: "pinn. på hemskärmen (för alla)",
    a_home: [
      "iPhone/iPad: öppna {ADDRESS} i Safari → delningsikonen (fyrkant med pil) → ”Lägg till på hemskärmen” → ”Lägg till”. Bara så fungerar push-notiser (iOS 16.4 eller senare).",
      "Android: öppna {ADDRESS} i Chrome → ⋮ uppe till höger → ”Installera app” eller ”Lägg till på startskärmen”.",
      "Använd alltid https-adressen – inte adressen med :8090.",
    ],
    a_vpn: "För på resa – inställning, se steget ”Använd på resa”:",
    a_traccar: "Bara för positionsspårning:",
    a_icloud_t: "iCloud-kalender (iPhone)",
    a_icloud: "Varje familj ansluter sin iCloud-kalender själv i pinn. under Inställningar → Kalender. Det kräver ett appspecifikt lösenord: [account.apple.com](https://account.apple.com) → ”Inloggning och säkerhet” → ”Appspecifika lösenord” → ”+” → namn `pinn.` → ange det visade lösenordet (xxxx-xxxx-xxxx-xxxx) i pinn.",
    a_push_t: "Push-notiser",
    a_push: "Var och en slår på dem i pinn. under Inställningar → Notiser → ”Aktivera på den här enheten” – på iPhone bara i appen från hemskärmen.",

    t_summary: "Sammanfattning",
    i_summary: "Kontrollera uppgifterna. Med ”Spara och starta” tillämpar pinn. allt och startar om en gång kort (cirka 10–20 sekunder).",
    S_ADDRESS: "Adress", S_REBIND: "DNS-rebind-undantag", S_REMOTE: "På resa", S_AI: "AI", S_LOCATION: "Position",
    L_PINN_PUSH_KONTAKT: "Kontakt för push-tjänster",
    h_push: "Apple och Google kräver en kontaktadress (e-post) för push-notiser. Tomt = pinn. använder sin egen adress.",
    L_PINN_CALDAV_HOSTS: "Tillåtna CalDAV-servrar",
    h_caldav: "Bara för egna kalenderservrar (Baïkal, Radicale, Nextcloud …). Skilj adresserna åt med mellanslag, t.ex. dav.example.org. Utan HTTPS bara hemnätverksadresser med http:// framför, t.ex. http://192.168.1.20:5232. Tomt = CalDAV av.",
    restart: "pinn. startar om …", restartOk: "omstartat ✓", restartError: "pinn. svarar inte. Ladda om om en minut eller två.",
    checkingHttps: "Kontrollerar HTTPS …", checkingAll: "Kontrollerar allt …",
    certificateTakes: "Säkerhetscertifikatet hämtas första gången – det kan ta 1–2 minuter …",
    httpsOk: "{0} kan nås ✓",
    httpsError: "{0} svarar inte än. Vanliga orsaker: DNS-rebind-skydd i routern (steg 6), den här enheten är inte på hemnätverket eller certifikatet behöver lite längre tid. Testa senare med ”Kontrollera igen”.",
    httpsOff: "Ingen HTTPS-adress inställd (steget DuckDNS).",
    t_finished: "Klart! 🎉",
    finishedText: "pinn. är inställt. Från och med nu öppnar du pinn. via den här adressen och sparar den på alla telefoner (se ”Appar och enheter”). Skapa sedan din första familj i familjehanteringen.",
    checkAgain: "Kontrollera igen", toManagement: "Till familjehanteringen",
  };

  // Danish (since 1.157.0)
  T.da = {
    title: "Opsætning", loading: "Opsætningen indlæses …",
    next: "Næste", back: "Tilbage", skip: "Spring over", later: "Senere", close: "Luk",
    check: "Kontrollér", checking: "Kontrollerer …", saving: "Gemmer …", copy: "Kopiér", copied: "Kopieret ✓",
    guide: "Trin-for-trin-vejledning", optional: "valgfrit", advanced: "Avanceret", show: "Vis",
    savedSecret: "gemt: ••••{0}", leaveEmpty: "lad feltet stå tomt = uændret", fromEnv: "Værdi fra .env eller docker-compose.yaml",
    remove: "Fjern", willBeRemoved: "fjernes ved gemning", removeQuestion: "Fjern denne gemte værdi?",
    step: "Trin {0} af {1}", fieldError: "Kontrollér »{0}«.", error: "Det virkede ikke.", ok: "OK ✓",
    networkError: "Ingen forbindelse til pinn. – sørg for, at du er på dit hjemmenetværk.",
    folderMissing: "Mappen »konfig« mangler på din NAS. Brug den nye docker-compose.yaml, og kør scriptet pinn-setup.sh (eller »docker compose up -d«). Uden denne mappe kan opsætningen ikke gemme noget.",
    folderReadOnly: "Mappen »konfig« er skrivebeskyttet – kør pinn-setup.sh igen.",
    serverMissing: "setupwizard.pb.js og pinn-setupwizard.js (pb_hooks) mangler stadig på serveren.",
    detected: "Fundet i adresselinjen: {0}", yourAddress: "Din pinn.-adresse:", ph_sub: "fx hansen",
    L_PORT: "HTTPS-port", h_port: "Skift den kun, hvis du har ændret port 8443 i docker-compose.yaml.",
    requiredInfo: "Kun trinnene til din adresse er obligatoriske. Alt andet kan du springe over og vende tilbage til når som helst: Hovedadministrator → Opsætning.",
    serverOk: "pinn. kører og kan gemme indstillingerne ✓",
    alreadyDone: "Opsætningen er allerede gennemført. Du kan kontrollere og ændre alt – anvend det til sidst med »Gem og start«.",
    pleaseChoose: "Vælg en mulighed (eller »Spring over«).",
    skipRequired: "Uden dette trin virker HTTPS, push-beskeder og appen på hjemmeskærmen ikke. Spring alligevel over?",
    requiredMissing: "Udfyld felterne – eller tryk på »Spring over«.",
    saveAndStart: "Gem og start", new: "ny", notSet: "ikke angivet", doneShort: "færdig", open: "åben",
    setUp: "opsat", off: "fra",

    t_language: "Velkommen til pinn. 👋",
    i_language: "Vælg sprog til opsætningen. Det bruges også til pinn. på denne enhed – hver profil kan senere vælge sit eget sprog.",

    t_start: "Det skal du bruge",
    i_start: "pinn. er sat helt op på cirka 20–30 minutter. Hvert trin gemmes, når du trykker på »Næste« – du kan altså afbryde når som helst og fortsætte, hvor du slap.",
    l_start: [
      "Adgang til din router (til en FRITZ!Box: adgangskoden på undersiden af boksen eller din egen)",
      "denne enhed på dit hjemmenetværk (Wi-Fi) – en computer er nemmest, men en telefon virker også",
      "en Google-, GitHub- eller Reddit-konto til den gratis tjeneste DuckDNS",
      "valgfrit: en Google-konto til Android-kalendere og AI",
    ],

    t_address: "Hvordan vil du åbne pinn.?",
    i_address: "Til push-beskeder, appen på hjemmeskærmen og Google skal pinn. bruge en adresse med https://.",
    c_dd: "Gratis adresse via DuckDNS", c_dd_d: "Anbefales, hvis du ikke har din egen adresse endnu. De næste trin viser dig hvordan.",
    c_own: "Jeg har allerede min egen adresse", c_own_d: "Med dit eget domæne og HTTPS, for eksempel via Caddy, Nginx Proxy Manager, Traefik eller Cloudflare. Så har du ikke brug for DuckDNS.",
    h_own: "Præcis som du åbner pinn. i browseren, med https:// og port, hvis det er nødvendigt.",
    ownError: "{0} svarer ikke på denne enhed. Tjek, at din proxy sender videre til http://<NAS-IP>:8090, og at certifikatet er gyldigt.",
    c_own_remote: "Ikke nødvendigt, min adresse virker også på farten",

    t_network: "Hjemmenetværk: NAS-adresse",
    i_network: "pinn. skal kende adressen på din NAS på hjemmenetværket. For at adressen aldrig ændrer sig, reserverer routeren den permanent.",
    L_NAS_IP: "NAS'ens IP-adresse",
    g_network: [
      "Kig i browserens adresselinje: Viser den fx `http://192.168.178.20:8090`, er tallet før kolonet allerede NAS'ens IP-adresse.",
      "Ellers kan du kigge i din FRITZ!Box: Åbn [fritz.box](http://fritz.box) i browseren, og log ind med FRITZ!Box-adgangskoden.",
      "Åbn til venstre »Home Network« → »Network« → fanen »Network Connections«.",
      "Find din NAS på listen (som regel »UGREEN…« eller »DXP…«), og tryk på blyanten (rediger) til højre.",
      "Notér IPv4-adressen, og sæt flueben ved »Always assign this network device the same IPv4 address« → »Apply«.",
      "Andre routere: Led efter »Hjemmenetværk«, »LAN« eller »DHCP« – ofte hedder det »reserver adresse« eller »statisk IP«. I UGREEN-appen finder du adressen under Kontrolpanel → Netværk.",
    ],

    t_duckdns: "Din adresse med HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS er en gratis tjeneste, der giver pinn. en fast adresse inklusive et sikkerhedscertifikat. pinn. skal bruge det til push-beskeder, appen på hjemmeskærmen og Google-login. Ingen portvideresendelse er nødvendig – pinn. forbliver usynlig udefra.",
    L_DUCKDNS_SUBDOMAIN: "Underdomæne (valgfrit navn)", L_DUCKDNS_TOKEN: "DuckDNS-token", L_PINN_ADRESSE: "pinn.-adresse",
    g_duckdns: [
      "Åbn [duckdns.org](https://www.duckdns.org).",
      "Log ind øverst til højre med en af de tilbudte konti (fx Google, GitHub eller Reddit) – DuckDNS har ingen egen adgangskode.",
      "Skriv et navn i feltet »sub domain«, fx `hansen` (kun små bogstaver, tal og bindestreger), og tryk på »add domain«. Er navnet optaget, så prøv et andet.",
      "Øverst på siden ser du dit »token« – en lang streng med bindestreger. Markér og kopiér det.",
      "Indsæt underdomæne og token her, og tryk på »Kontrollér«. pinn. registrerer selv din NAS's adresse hos DuckDNS – du skal ikke ændre feltet »current ip« på hjemmesiden.",
      "Tokenet er som en adgangskode – del det ikke. Hvis det er sket: Tryk på »recreate token« på duckdns.org, og indtast det nye token her.",
    ],
    test_duckdns_ok: "DuckDNS godkendte adressen ✓ – {0} peger nu på din NAS ({1}).",
    test_duckdns_rejected: "DuckDNS afviste det. Kontrollér underdomæne og token – underdomænet skal findes i din DuckDNS-konto.",
    test_duckdns_network: "duckdns.org kan ikke nås fra NAS'en. Har NAS'en internetadgang?",
    test_duckdns_missing: "Indtast underdomæne og token.",
    test_duckdns_invalid: "Underdomæne eller token ser ikke rigtigt ud.",
    test_duckdns_ip_missing: "Indtast først NAS'ens IP-adresse i trinnet »Hjemmenetværk«.",

    t_rebind: "Router: DNS-rebind-beskyttelse",
    i_rebind: "Din pinn.-adresse peger på en enhed på dit hjemmenetværk. Mange routere – også FRITZ!Box – blokerer det som beskyttelse. Så åbner pinn. ikke via adressen. En undtagelse for netop denne adresse løser det:",
    g_rebind: [
      "Åbn [fritz.box](http://fritz.box), og log ind.",
      "»Home Network« → »Network« → fanen »Network Settings«.",
      "Rul helt ned, og åbn »additional settings«.",
      "I afsnittet »DNS Rebind Protection« skriver du denne linje under »Host name exceptions«: `{SUB}.duckdns.org`",
      "Tryk på »Apply«, og – hvis FRITZ!Box spørger – bekræft på boksen.",
      "Andre routere: Søg i indstillingerne efter »DNS rebind«, og angiv samme adresse som undtagelse. Findes den indstilling ikke, behøver du som regel ikke gøre noget.",
    ],
    rebindDone: "Færdig – undtagelsen er tilføjet",

    t_remote: "Brug på farten (VPN)",
    i_remote: "pinn. er bevidst ikke åbent mod internettet. På farten forbinder telefonen sikkert til dit hjem via VPN – som om du var på dit Wi-Fi. Hvordan vil du gøre det?",
    c_wg: "FRITZ!Box med WireGuard", c_wg_d: "Anbefales, hvis du har en FRITZ!Box med FRITZ!OS 7.50 eller nyere. Gratis, ingen ekstra konto nødvendig.",
    c_ts: "Tailscale", c_ts_d: "Til andre routere – eller hvis WireGuard ikke virker (fx ved DS-Lite-forbindelser). Kræver en gratis konto på tailscale.com.",
    c_none: "Kun derhjemme", c_none_d: "Brug kun pinn. på dit Wi-Fi derhjemme. Kan tilføjes når som helst.",
    L_TS_AUTHKEY: "Tailscale-nøgle (auth key)",
    g_wireguard: [
      "Åbn [fritz.box](http://fritz.box), og log ind. Under »System« → »Update« skal der stå FRITZ!OS 7.50 eller nyere (opdatér dér, hvis ikke).",
      "»Internet« → »Permit Access« → fanen »VPN (WireGuard)« → »Add connection«.",
      "Vælg »Simplified setup (recommended)« → »Next«. Til spørgsmålet om en enkelt enhed skal forbindes, vælger du »Yes«.",
      "Giv telefonen et navn (fx `Annes telefon`) → »Finish«. Hvis FRITZ!Box beder om bekræftelse: Tryk på en knap på boksen, eller bekræft på telefonen.",
      "Hvis FRITZ!Box spørger efter en MyFRITZ!-konto: Opret den gratis – så finder telefonen din boks på farten.",
      "Der vises en QR-kode. Installér appen »WireGuard« på telefonen: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "I WireGuard-appen trykker du på »+« → »Scan from QR code« (iPhone: »Create from QR code«) → scan koden på skærmen → giv den et navn → tillad, at VPN-konfigurationen tilføjes.",
      "Test: Slå Wi-Fi fra på telefonen, slå WireGuard til, og åbn {ADDRESS}.",
      "Gentag trinnene fra »Add connection« for hver anden telefon – hver enhed får sin egen forbindelse.",
    ],
    wgOnlyPinnTitle: "Tillad kun pinn. (fx til pårørende)",
    wgOnlyPinn: "Hvis en enhed kun skal nå pinn. via VPN og ikke hele dit hjemmenetværk: Tryk i WireGuard-appen på forbindelsen → »Edit« → under »Allowed IPs« erstatter du alt med `{NAS_IP}/32, {ROUTER_IP}/32` → »Save«. Den anden adresse er routeren (til navneopslag). Bemærk: Begrænsningen gælder på den enhed.",
    wgDsLite: "Virker det ikke på farten? Nogle forbindelser (DS-Lite, almindeligt ved kabel og fiber) har ingen egen IPv4-adresse – så virker WireGuard kun, hvis telefonen har IPv6 på farten. Brug i så fald Tailscale.",
    g_tailscale: [
      "Åbn [login.tailscale.com](https://login.tailscale.com/start), og opret en gratis konto (fx log ind med Google, Microsoft eller Apple).",
      "I administrationskonsollen: »Settings« øverst → »Keys« til venstre → »Generate auth key…«.",
      "Behold standardværdierne → »Generate key« → kopiér nøglen (begynder med `tskey-auth-`), og indsæt den ovenfor.",
      "Tryk på »Næste«. Containeren »tailscale« på NAS'en bruger den til at logge ind inden for et minut.",
      "Tilbage i Tailscales administrationskonsol: fanen »Machines« → ved enheden »pinn« tryk på »…« → »Edit route settings…« → sæt flueben ved `{NAS_IP}/32` → »Save«.",
      "Også ved »pinn« under »…« → vælg »Disable key expiry« – ellers skal NAS'en logge ind igen hver 180. dag.",
      "Installér appen »Tailscale« på hver telefon ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)), og log ind med samme konto. Inviter pårørende under »Users« i administrationskonsollen.",
      "Test: Slå Wi-Fi fra på telefonen, opret forbindelse til Tailscale, og åbn {ADDRESS}.",
    ],
    noRemote: "Ingen fare – pinn. virker så på dit Wi-Fi derhjemme. Du kan tilføje fjernadgang når som helst under Hovedadministrator → Opsætning.",

    t_google: "Google: Android-kalendere og kontakter",
    i_google: "Valgfrit. Er nødvendigt, hvis du vil se Google-kalendere (Android) eller fødselsdage fra Google-kontakter i pinn. Det opsættes én gang for hele serveren – derefter logger hver person ind i pinn. med sin egen Google-konto. Intet at gøre her til iPhone/iCloud.",
    googleNeedsHttps: "Google skal bruge HTTPS-adressen fra trinnet »DuckDNS«.",
    L_REDIRECT: "Redirect URI (til Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Klient-id", L_PINN_GOOGLE_CLIENT_SECRET: "Klienthemmelighed",
    g_google: [
      "Åbn [console.cloud.google.com](https://console.cloud.google.com), og log ind med en Google-konto (godkend vilkårene første gang).",
      "Tryk på projektvælgeren øverst → »New project« → navn `pinn` → »Create«. Vælg derefter projektet »pinn« øverst.",
      "Aktivér tre API'er – åbn hver af dem, og tryk på »Enable«: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Åbn [Google Auth Platform](https://console.cloud.google.com/auth/overview) → »Get started«: appnavn `pinn.`, supportadresse = din adresse → målgruppe »External« → kontaktadresse → acceptér → »Create«.",
      "Til venstre »Audience« → »Publish app« → bekræft. Vigtigt: I status »Testing« udløber hver Google-forbindelse efter 7 dage.",
      "Til venstre »Clients« → »Create client« → programtype »Web application«, navn `pinn.`.",
      "Under »Authorized redirect URIs« → »Add URI«, og indsæt præcis denne adresse: `{REDIRECT}` → »Create«.",
      "Kopiér klient-id og klienthemmelighed, indsæt dem her, og tryk på »Kontrollér«. (Google viser hemmeligheden kun én gang – ellers brug »Add secret« på klienten.)",
      "Når du senere opretter forbindelse, viser Google »Google hasn't verified this app«. Det er normalt for din private app: »Advanced« → »Go to pinn.«.",
    ],
    test_google_ok: "Google genkender denne klient ✓",
    test_google_uri: "Klient-id og hemmelighed er rigtige, men redirect-URI'en mangler i klienten: {0}",
    test_google_invalid: "Google genkender ikke dette klient-id eller denne hemmelighed – kopiér dem igen.",
    test_google_network: "Google kan ikke nås fra NAS'en.",
    test_google_missing: "Indtast klient-id og klienthemmelighed.",

    t_ai: "AI til opskrifter (Google Gemini)",
    i_ai: "Valgfrit. AI læser opskrifter fra tekst, fotos, PDF-filer og links meget bedre og finder din skraldekalender. Nøglen er gratis og bliver på NAS'en – apps taler aldrig direkte med Google.",
    L_PINN_GEMINI_KEY: "Gemini API-nøgle", L_PINN_GEMINI_MODELL: "Fast model",
    h_model: "Tomt = den aktuelle Flash-model automatisk.",
    g_ai: [
      "Åbn [aistudio.google.com/apikey](https://aistudio.google.com/apikey), og log ind med en Google-konto.",
      "Tryk på »Create API key«. Hvis Google spørger efter et projekt, så vælg projektet »pinn« fra forrige trin, eller opret et nyt.",
      "Kopiér nøglen (begynder oftest med `AIza` eller `AQ.`), indsæt den her, og tryk på »Kontrollér«.",
      "Godt at vide: I den gratis version kan Google bruge de sendte opskrifttekster til at forbedre sine tjenester.",
    ],
    test_gemini_ok: "Nøglen er gyldig ✓",
    test_gemini_invalid: "Google afviser nøglen – kopiér den igen.",
    test_gemini_blocked: "Nøglen er spærret for Gemini API. Opret en ny nøgle i AI Studio.",
    test_gemini_network: "Google kan ikke nås fra NAS'en.",
    test_gemini_missing: "Indtast nøglen.",

    t_location: "Position (Familie → live-positioner)",
    i_location: "Valgfrit. Telefoner deler deres position direkte i pinn. – intet at angive her. Containeren »traccar« skal kun bruges til GPS-trackere med SIM-kort.",
    l_location: [
      "Positionsdeling virker direkte i pinn. (Familie → Position). For at blive ved med at sende, mens pinn. er lukket, kan du installere appen »Traccar Client« – den sender direkte til pinn.",
      "pinn. viser senere serveradressen og enheds-id'et for hver person under Familie → ⚙︎ Position.",
      "På farten skal telefonen bruge VPN fra trinnet »Brug på farten«.",
      "GPS-trackere med SIM-kort (fx på et hundehalsbånd) sender via mobilnettet – det kræver portvideresendelse i routeren. pinn. viser vejledningen, når du tilføjer trackeren.",
    ],
    appTraccar: "Appen »Traccar Client«:",
    h_traccar: "Udfyld kun, hvis du allerede selv har oprettet en konto i Traccar. Tomt = pinn. opretter selv en.",
    L_PINN_TRACCAR_EMAIL: "Traccar-e-mail", L_PINN_TRACCAR_PASSWORT: "Traccar-adgangskode",
    test_traccar_ok: "Traccar kører ✓",
    test_traccar_unreachable: "Containeren »traccar« kører ikke – den skal ikke bruges til telefoner. Kun til GPS-trackere: Tilføj COMPOSE_PROFILES=tracker i filen .env.",

    t_ha: "Smart home: Home Assistant",
    i_ha: "Valgfrit. Hvor kører din Home Assistant?",
    c_ha_none: "Ingen Home Assistant",
    c_ha_device: "På en separat enhed", c_ha_device_d: "fx Raspberry Pi eller Home Assistant Green.",
    c_ha_vm: "Som virtuel maskine på denne NAS", c_ha_vm_d: "Så opsætter pinn. en lille netværksomvej – ellers når NAS'en ikke den virtuelle maskine.",
    haDeviceInfo: "Intet at angive her. Hver familie opsætter forbindelsen i pinn. under Indstillinger → Smart home.",
    L_HA_IP: "Home Assistants IP-adresse", L_HILFS_IP: "Ledig hjælpeadresse", L_NAS_NETZWERKKARTE: "NAS'ens netværkskort",
    h_interface: "»auto« = pinn. finder selv netværkskortet.",
    g_ha: [
      "Home Assistants IP: I Home Assistant »Settings« → »System« → »Network« – eller find enheden »homeassistant« i FRITZ!Box under »Home Network« → »Network«. Sæt også dér flueben ved »always assign the same IPv4 address«.",
      "Hjælpeadresse: en adresse på dit hjemmenetværk, som ingen enhed bruger, og som routeren aldrig uddeler. I FRITZ!Box viser »Home Network« → »Network« → »Network Settings« → »IPv4 settings« det område, routeren uddeler (fx .20 til .200). Vælg en adresse over det, fx `{SUGGESTION}`.",
      "Tryk på »Næste« – containeren »ha-netz« opsætter omvejen inden for et minut. »Kontrollér« viser, om pinn. kan nå Home Assistant.",
      "Hver familie indtaster senere Home Assistants adgangstoken i pinn. under Indstillinger → Smart home.",
    ],
    haActive: "Omvej aktiv via {0} (hjælpeadresse {1}) ✓", haWaiting: "Omvejen venter på indstillingerne.", haError: "Omvejen kunne ikke opsættes (netværkskort: {0}).",
    test_homeassistant_ok: "Home Assistant kan nås ✓",
    test_homeassistant_unreachable: "Home Assistant kan ikke nås (endnu). Efter »Næste« skal du vente op til et minut og kontrollere igen.",
    test_homeassistant_missing: "Indtast Home Assistants IP-adresse.",

    t_apps: "Apps og enheder",
    i_apps: "Næsten færdig! Det skal familiemedlemmerne bruge på deres telefoner:",
    a_home_t: "pinn. på hjemmeskærmen (til alle)",
    a_home: [
      "iPhone/iPad: Åbn {ADDRESS} i Safari → delingsikonet (firkant med pil) → »Føj til hjemmeskærm« → »Tilføj«. Kun sådan virker push-beskeder (iOS 16.4 eller nyere).",
      "Android: Åbn {ADDRESS} i Chrome → ⋮ øverst til højre → »Installér app« eller »Føj til startskærm«.",
      "Brug altid https-adressen – ikke adressen med :8090.",
    ],
    a_vpn: "Til på farten – opsætning, se trinnet »Brug på farten«:",
    a_traccar: "Kun til positionssporing:",
    a_icloud_t: "iCloud-kalender (iPhone)",
    a_icloud: "Hver familie forbinder selv sin iCloud-kalender i pinn. under Indstillinger → Kalender. Det kræver en app-specifik adgangskode: [account.apple.com](https://account.apple.com) → »Log ind og sikkerhed« → »App-specifikke adgangskoder« → »+« → navn `pinn.` → indtast den viste adgangskode (xxxx-xxxx-xxxx-xxxx) i pinn.",
    a_push_t: "Push-beskeder",
    a_push: "Alle slår dem til i pinn. under Indstillinger → Beskeder → »Aktivér på denne enhed« – på iPhone kun i appen fra hjemmeskærmen.",

    t_summary: "Oversigt",
    i_summary: "Kontrollér oplysningerne. Med »Gem og start« anvender pinn. alt og genstarter én gang kort (cirka 10–20 sekunder).",
    S_ADDRESS: "Adresse", S_REBIND: "DNS-rebind-undtagelse", S_REMOTE: "På farten", S_AI: "AI", S_LOCATION: "Position",
    L_PINN_PUSH_KONTAKT: "Kontakt til push-tjenester",
    h_push: "Apple og Google kræver en kontaktadresse (e-mail) til push-beskeder. Tomt = pinn. bruger sin egen adresse.",
    L_PINN_CALDAV_HOSTS: "Tilladte CalDAV-servere",
    h_caldav: "Kun til egne kalenderservere (Baïkal, Radicale, Nextcloud …). Adskil adresserne med mellemrum, fx dav.example.org. Uden HTTPS kun adresser i hjemmenetværket med http:// foran, fx http://192.168.1.20:5232. Tomt = CalDAV slået fra.",
    restart: "pinn. genstarter …", restartOk: "genstartet ✓", restartError: "pinn. svarer ikke. Genindlæs om et minut eller to.",
    checkingHttps: "Kontrollerer HTTPS …", checkingAll: "Kontrollerer alt …",
    certificateTakes: "Sikkerhedscertifikatet hentes første gang – det kan tage 1–2 minutter …",
    httpsOk: "{0} kan nås ✓",
    httpsError: "{0} svarer ikke endnu. Almindelige årsager: DNS-rebind-beskyttelse i routeren (trin 6), denne enhed er ikke på hjemmenetværket, eller certifikatet skal have lidt længere tid. Prøv senere med »Kontrollér igen«.",
    httpsOff: "Ingen HTTPS-adresse angivet (trinnet DuckDNS).",
    t_finished: "Færdig! 🎉",
    finishedText: "pinn. er sat op. Fra nu af åbner du pinn. via denne adresse og gemmer den på alle telefoner (se »Apps og enheder«). Opret derefter din første familie i familieadministrationen.",
    checkAgain: "Kontrollér igen", toManagement: "Til familieadministrationen",
  };

  // Norwegian Bokmål (since 1.158.0)
  T.nb = {
    title: "Oppsett", loading: "Oppsettet lastes …",
    next: "Neste", back: "Tilbake", skip: "Hopp over", later: "Senere", close: "Lukk",
    check: "Kontroller", checking: "Kontrollerer …", saving: "Lagrer …", copy: "Kopier", copied: "Kopiert ✓",
    guide: "Steg-for-steg-veiledning", optional: "valgfritt", advanced: "Avansert", show: "Vis",
    savedSecret: "lagret: ••••{0}", leaveEmpty: "la feltet stå tomt = uendret", fromEnv: "Verdi fra .env eller docker-compose.yaml",
    remove: "Fjern", willBeRemoved: "fjernes ved lagring", removeQuestion: "Fjerne denne lagrede verdien?",
    step: "Trinn {0} av {1}", fieldError: "Kontroller «{0}».", error: "Det fungerte ikke.", ok: "OK ✓",
    networkError: "Ingen forbindelse til pinn. – sørg for at du er på hjemmenettverket ditt.",
    folderMissing: "Mappen «konfig» mangler på NAS-en din. Bruk den nye docker-compose.yaml, og kjør skriptet pinn-setup.sh (eller «docker compose up -d»). Uten denne mappen kan oppsettet ikke lagre noe.",
    folderReadOnly: "Mappen «konfig» er skrivebeskyttet – kjør pinn-setup.sh på nytt.",
    serverMissing: "setupwizard.pb.js og pinn-setupwizard.js (pb_hooks) mangler fortsatt på serveren.",
    detected: "Funnet i adressefeltet: {0}", yourAddress: "Din pinn.-adresse:", ph_sub: "f.eks. hansen",
    L_PORT: "HTTPS-port", h_port: "Endre den bare hvis du har endret port 8443 i docker-compose.yaml.",
    requiredInfo: "Bare trinnene for adressen din er obligatoriske. Alt annet kan du hoppe over og komme tilbake til når som helst: Hovedadministrator → Oppsett.",
    serverOk: "pinn. kjører og kan lagre innstillingene ✓",
    alreadyDone: "Oppsettet er allerede gjennomført. Du kan kontrollere og endre alt – ta det i bruk til slutt med «Lagre og start».",
    pleaseChoose: "Velg et alternativ (eller «Hopp over»).",
    skipRequired: "Uten dette trinnet fungerer ikke HTTPS, push-varsler og appen på hjemmeskjermen. Hoppe over likevel?",
    requiredMissing: "Fyll ut feltene – eller trykk på «Hopp over».",
    saveAndStart: "Lagre og start", new: "ny", notSet: "ikke angitt", doneShort: "ferdig", open: "åpen",
    setUp: "satt opp", off: "av",

    t_language: "Velkommen til pinn. 👋",
    i_language: "Velg språk for oppsettet. Det brukes også for pinn. på denne enheten – hver profil kan senere velge sitt eget språk.",

    t_start: "Dette trenger du",
    i_start: "pinn. er ferdig satt opp på omtrent 20–30 minutter. Hvert trinn lagres når du trykker på «Neste» – du kan altså avbryte når som helst og fortsette der du slapp.",
    l_start: [
      "tilgang til ruteren din (for en FRITZ!Box: passordet på undersiden av boksen eller ditt eget)",
      "denne enheten på hjemmenettverket (Wi-Fi) – en datamaskin er enklest, men en telefon fungerer også",
      "en Google-, GitHub- eller Reddit-konto til den gratis tjenesten DuckDNS",
      "valgfritt: en Google-konto til Android-kalendere og AI",
    ],

    t_address: "Hvordan vil du åpne pinn.?",
    i_address: "For push-varsler, appen på hjemmeskjermen og Google trenger pinn. en adresse med https://.",
    c_dd: "Gratis adresse via DuckDNS", c_dd_d: "Anbefales hvis du ikke har en egen adresse ennå. De neste trinnene viser deg hvordan.",
    c_own: "Jeg har allerede en egen adresse", c_own_d: "Med eget domene og HTTPS, for eksempel via Caddy, Nginx Proxy Manager, Traefik eller Cloudflare. Da trenger du ikke DuckDNS.",
    h_own: "Akkurat slik du åpner pinn. i nettleseren, med https:// og port om nødvendig.",
    ownError: "{0} svarer ikke på denne enheten. Sjekk at proxyen din videresender til http://<NAS-IP>:8090, og at sertifikatet er gyldig.",
    c_own_remote: "Ikke nødvendig, adressen min virker også på farten",

    t_network: "Hjemmenettverk: NAS-adresse",
    i_network: "pinn. må kjenne adressen til NAS-en din på hjemmenettverket. For at adressen aldri skal endre seg, reserverer ruteren den permanent.",
    L_NAS_IP: "NAS-ens IP-adresse",
    g_network: [
      "Se i nettleserens adressefelt: Står det for eksempel `http://192.168.178.20:8090`, er tallet før kolonet allerede NAS-ens IP-adresse.",
      "Ellers kan du se i FRITZ!Box-en din: Åpne [fritz.box](http://fritz.box) i nettleseren, og logg inn med FRITZ!Box-passordet.",
      "Åpne til venstre «Home Network» → «Network» → fanen «Network Connections».",
      "Finn NAS-en din i listen (som regel «UGREEN…» eller «DXP…»), og trykk på blyanten (rediger) til høyre.",
      "Noter IPv4-adressen, og huk av ved «Always assign this network device the same IPv4 address» → «Apply».",
      "Andre rutere: Se etter «Hjemmenettverk», «LAN» eller «DHCP» – ofte heter det «reserver adresse» eller «statisk IP». I UGREEN-appen finner du adressen under Kontrollpanel → Nettverk.",
    ],

    t_duckdns: "Adressen din med HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS er en gratis tjeneste som gir pinn. en fast adresse med sikkerhetssertifikat. pinn. trenger det til push-varsler, appen på hjemmeskjermen og Google-innlogging. Ingen portviderekobling er nødvendig – pinn. forblir usynlig utenfra.",
    L_DUCKDNS_SUBDOMAIN: "Underdomene (valgfritt navn)", L_DUCKDNS_TOKEN: "DuckDNS-token", L_PINN_ADRESSE: "pinn.-adresse",
    g_duckdns: [
      "Åpne [duckdns.org](https://www.duckdns.org).",
      "Logg inn øverst til høyre med en av kontoene som tilbys (for eksempel Google, GitHub eller Reddit) – DuckDNS har ikke eget passord.",
      "Skriv et navn i feltet «sub domain», for eksempel `hansen` (bare små bokstaver, tall og bindestreker), og trykk på «add domain». Er navnet opptatt, prøv et annet.",
      "Øverst på siden ser du «token» – en lang tegnrekke med bindestreker. Marker og kopier den.",
      "Lim inn underdomene og token her, og trykk på «Kontroller». pinn. registrerer selv adressen til NAS-en din hos DuckDNS – du skal ikke endre feltet «current ip» på nettsiden.",
      "Token er som et passord – ikke del det. Hvis det har skjedd: Trykk på «recreate token» på duckdns.org, og skriv inn det nye tokenet her.",
    ],
    test_duckdns_ok: "DuckDNS godtok adressen ✓ – {0} peker nå til NAS-en din ({1}).",
    test_duckdns_rejected: "DuckDNS avviste det. Kontroller underdomene og token – underdomenet må finnes i DuckDNS-kontoen din.",
    test_duckdns_network: "duckdns.org kan ikke nås fra NAS-en. Har NAS-en internettilgang?",
    test_duckdns_missing: "Skriv inn underdomene og token.",
    test_duckdns_invalid: "Underdomene eller token ser ikke riktig ut.",
    test_duckdns_ip_missing: "Skriv først inn NAS-ens IP-adresse i trinnet «Hjemmenettverk».",

    t_rebind: "Ruter: DNS-rebind-beskyttelse",
    i_rebind: "pinn.-adressen din peker til en enhet på hjemmenettverket ditt. Mange rutere – også FRITZ!Box – blokkerer det som beskyttelse. Da åpnes ikke pinn. via adressen. Et unntak for akkurat denne adressen løser det:",
    g_rebind: [
      "Åpne [fritz.box](http://fritz.box), og logg inn.",
      "«Home Network» → «Network» → fanen «Network Settings».",
      "Bla helt ned, og åpne «additional settings».",
      "I avsnittet «DNS Rebind Protection» skriver du denne linjen under «Host name exceptions»: `{SUB}.duckdns.org`",
      "Trykk på «Apply», og – hvis FRITZ!Box spør – bekreft på boksen.",
      "Andre rutere: Søk i innstillingene etter «DNS rebind», og oppgi samme adresse som unntak. Finnes ikke innstillingen, trenger du som regel ikke gjøre noe.",
    ],
    rebindDone: "Ferdig – unntaket er lagt til",

    t_remote: "Bruk på farten (VPN)",
    i_remote: "pinn. er bevisst ikke åpent mot internett. På farten kobler telefonen seg sikkert til hjemmet ditt via VPN – som om du var på Wi-Fi-et ditt. Hvordan vil du gjøre det?",
    c_wg: "FRITZ!Box med WireGuard", c_wg_d: "Anbefales hvis du har en FRITZ!Box med FRITZ!OS 7.50 eller nyere. Gratis, ingen ekstra konto nødvendig.",
    c_ts: "Tailscale", c_ts_d: "For andre rutere – eller hvis WireGuard ikke fungerer (for eksempel ved DS-Lite-tilkoblinger). Krever en gratis konto på tailscale.com.",
    c_none: "Bare hjemme", c_none_d: "Bruk pinn. bare på Wi-Fi-et ditt hjemme. Kan legges til når som helst.",
    L_TS_AUTHKEY: "Tailscale-nøkkel (auth key)",
    g_wireguard: [
      "Åpne [fritz.box](http://fritz.box), og logg inn. Under «System» → «Update» skal det stå FRITZ!OS 7.50 eller nyere (oppdater der hvis ikke).",
      "«Internet» → «Permit Access» → fanen «VPN (WireGuard)» → «Add connection».",
      "Velg «Simplified setup (recommended)» → «Next». På spørsmålet om en enkelt enhet skal kobles til, velger du «Yes».",
      "Gi telefonen et navn (for eksempel `Annes telefon`) → «Finish». Hvis FRITZ!Box ber om bekreftelse: Trykk på en knapp på boksen, eller bekreft på telefonen.",
      "Hvis FRITZ!Box spør etter en MyFRITZ!-konto: Opprett den gratis – da finner telefonen boksen din på farten.",
      "Det vises en QR-kode. Installer appen «WireGuard» på telefonen: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "I WireGuard-appen trykker du på «+» → «Scan from QR code» (iPhone: «Create from QR code») → skann koden på skjermen → gi den et navn → tillat at VPN-konfigurasjonen legges til.",
      "Test: Slå av Wi-Fi på telefonen, slå på WireGuard, og åpne {ADDRESS}.",
      "Gjenta trinnene fra «Add connection» for hver andre telefon – hver enhet får sin egen forbindelse.",
    ],
    wgOnlyPinnTitle: "Tillat bare pinn. (for eksempel for pårørende)",
    wgOnlyPinn: "Hvis en enhet bare skal nå pinn. via VPN og ikke hele hjemmenettverket ditt: Trykk i WireGuard-appen på forbindelsen → «Edit» → under «Allowed IPs» erstatter du alt med `{NAS_IP}/32, {ROUTER_IP}/32` → «Save». Den andre adressen er ruteren (for navneoppslag). Merk: Begrensningen gjelder på den enheten.",
    wgDsLite: "Fungerer det ikke på farten? Noen tilkoblinger (DS-Lite, vanlig ved kabel og fiber) har ingen egen IPv4-adresse – da fungerer WireGuard bare hvis telefonen har IPv6 på farten. Bruk i så fall Tailscale.",
    g_tailscale: [
      "Åpne [login.tailscale.com](https://login.tailscale.com/start), og opprett en gratis konto (for eksempel logg inn med Google, Microsoft eller Apple).",
      "I administrasjonskonsollen: «Settings» øverst → «Keys» til venstre → «Generate auth key…».",
      "Behold standardverdiene → «Generate key» → kopier nøkkelen (begynner med `tskey-auth-`), og lim den inn ovenfor.",
      "Trykk på «Neste». Containeren «tailscale» på NAS-en bruker den til å logge inn i løpet av et minutt.",
      "Tilbake i Tailscales administrasjonskonsoll: fanen «Machines» → ved enheten «pinn» trykk på «…» → «Edit route settings…» → huk av ved `{NAS_IP}/32` → «Save».",
      "Også ved «pinn» under «…» → velg «Disable key expiry» – ellers må NAS-en logge inn på nytt hver 180. dag.",
      "Installer appen «Tailscale» på hver telefon ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)), og logg inn med samme konto. Inviter pårørende under «Users» i administrasjonskonsollen.",
      "Test: Slå av Wi-Fi på telefonen, koble til Tailscale, og åpne {ADDRESS}.",
    ],
    noRemote: "Ingen fare – pinn. fungerer da på Wi-Fi-et ditt hjemme. Du kan legge til fjerntilgang når som helst under Hovedadministrator → Oppsett.",

    t_google: "Google: Android-kalendere og kontakter",
    i_google: "Valgfritt. Er nødvendig hvis du vil se Google-kalendere (Android) eller bursdager fra Google-kontakter i pinn. Det settes opp én gang for hele serveren – deretter logger hver person inn i pinn. med sin egen Google-konto. Ingenting å gjøre her for iPhone/iCloud.",
    googleNeedsHttps: "Google trenger HTTPS-adressen fra trinnet «DuckDNS».",
    L_REDIRECT: "Redirect URI (for Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Klient-ID", L_PINN_GOOGLE_CLIENT_SECRET: "Klienthemmelighet",
    g_google: [
      "Åpne [console.cloud.google.com](https://console.cloud.google.com), og logg inn med en Google-konto (godta vilkårene første gang).",
      "Trykk på prosjektvelgeren øverst → «New project» → navn `pinn` → «Create». Velg deretter prosjektet «pinn» øverst.",
      "Aktiver tre API-er – åpne hver av dem, og trykk på «Enable»: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Åpne [Google Auth Platform](https://console.cloud.google.com/auth/overview) → «Get started»: appnavn `pinn.`, støtteadresse = adressen din → målgruppe «External» → kontaktadresse → godta → «Create».",
      "Til venstre «Audience» → «Publish app» → bekreft. Viktig: I status «Testing» utløper hver Google-tilkobling etter 7 dager.",
      "Til venstre «Clients» → «Create client» → apptype «Web application», navn `pinn.`.",
      "Under «Authorized redirect URIs» → «Add URI», og lim inn nøyaktig denne adressen: `{REDIRECT}` → «Create».",
      "Kopier klient-ID og klienthemmelighet, lim dem inn her, og trykk på «Kontroller». (Google viser hemmeligheten bare én gang – ellers bruk «Add secret» på klienten.)",
      "Når du senere kobler til, viser Google «Google hasn't verified this app». Det er normalt for din private app: «Advanced» → «Go to pinn.».",
    ],
    test_google_ok: "Google gjenkjenner denne klienten ✓",
    test_google_uri: "Klient-ID og hemmelighet er riktige, men redirect-URI-en mangler i klienten: {0}",
    test_google_invalid: "Google gjenkjenner ikke denne klient-ID-en eller hemmeligheten – kopier dem på nytt.",
    test_google_network: "Google kan ikke nås fra NAS-en.",
    test_google_missing: "Skriv inn klient-ID og klienthemmelighet.",

    t_ai: "AI for oppskrifter (Google Gemini)",
    i_ai: "Valgfritt. AI leser oppskrifter fra tekst, bilder, PDF-filer og lenker mye bedre og finner avfallskalenderen din. Nøkkelen er gratis og blir på NAS-en – appene snakker aldri direkte med Google.",
    L_PINN_GEMINI_KEY: "Gemini API-nøkkel", L_PINN_GEMINI_MODELL: "Fast modell",
    h_model: "Tomt = den aktuelle Flash-modellen automatisk.",
    g_ai: [
      "Åpne [aistudio.google.com/apikey](https://aistudio.google.com/apikey), og logg inn med en Google-konto.",
      "Trykk på «Create API key». Hvis Google spør etter et prosjekt, velg prosjektet «pinn» fra forrige trinn, eller opprett et nytt.",
      "Kopier nøkkelen (begynner oftest med `AIza` eller `AQ.`), lim den inn her, og trykk på «Kontroller».",
      "Greit å vite: I den gratis versjonen kan Google bruke de sendte oppskriftstekstene til å forbedre tjenestene sine.",
    ],
    test_gemini_ok: "Nøkkelen er gyldig ✓",
    test_gemini_invalid: "Google avviser nøkkelen – kopier den på nytt.",
    test_gemini_blocked: "Nøkkelen er sperret for Gemini API. Opprett en ny nøkkel i AI Studio.",
    test_gemini_network: "Google kan ikke nås fra NAS-en.",
    test_gemini_missing: "Skriv inn nøkkelen.",

    t_location: "Posisjon (Familie → live-posisjoner)",
    i_location: "Valgfritt. Telefoner deler posisjonen sin direkte i pinn. – ingenting å angi her. Containeren «traccar» trengs bare for GPS-sporere med SIM-kort.",
    l_location: [
      "Posisjonsdeling fungerer direkte i pinn. (Familie → Posisjon). For å fortsette å sende mens pinn. er lukket, kan du installere appen «Traccar Client» – den sender direkte til pinn.",
      "pinn. viser senere serveradressen og enhets-ID-en for hver person under Familie → ⚙︎ Posisjon.",
      "På farten må telefonen bruke VPN fra trinnet «Bruk på farten».",
      "GPS-sporere med SIM-kort (for eksempel på et hundehalsbånd) sender via mobilnettet – det krever portviderekobling i ruteren. pinn. viser veiledningen når du legger til sporeren.",
    ],
    appTraccar: "Appen «Traccar Client»:",
    h_traccar: "Fyll ut bare hvis du allerede har opprettet en konto i Traccar selv. Tomt = pinn. oppretter en selv.",
    L_PINN_TRACCAR_EMAIL: "Traccar-e-post", L_PINN_TRACCAR_PASSWORT: "Traccar-passord",
    test_traccar_ok: "Traccar kjører ✓",
    test_traccar_unreachable: "Containeren «traccar» kjører ikke – den trengs ikke for telefoner. Bare for GPS-sporere: Legg til COMPOSE_PROFILES=tracker i filen .env.",

    t_ha: "Smarthus: Home Assistant",
    i_ha: "Valgfritt. Hvor kjører Home Assistant hos deg?",
    c_ha_none: "Ingen Home Assistant",
    c_ha_device: "På en egen enhet", c_ha_device_d: "for eksempel Raspberry Pi eller Home Assistant Green.",
    c_ha_vm: "Som virtuell maskin på denne NAS-en", c_ha_vm_d: "Da setter pinn. opp en liten nettverksomvei – ellers når ikke NAS-en den virtuelle maskinen.",
    haDeviceInfo: "Ingenting å angi her. Hver familie setter opp tilkoblingen i pinn. under Innstillinger → Smarthus.",
    L_HA_IP: "Home Assistants IP-adresse", L_HILFS_IP: "Ledig hjelpeadresse", L_NAS_NETZWERKKARTE: "NAS-ens nettverkskort",
    h_interface: "«auto» = pinn. finner nettverkskortet selv.",
    g_ha: [
      "Home Assistants IP: I Home Assistant «Settings» → «System» → «Network» – eller finn enheten «homeassistant» i FRITZ!Box under «Home Network» → «Network». Huk også der av ved «always assign the same IPv4 address».",
      "Hjelpeadresse: en adresse på hjemmenettverket ditt som ingen enhet bruker, og som ruteren aldri deler ut. I FRITZ!Box viser «Home Network» → «Network» → «Network Settings» → «IPv4 settings» området ruteren deler ut (for eksempel .20 til .200). Velg en adresse over det, for eksempel `{SUGGESTION}`.",
      "Trykk på «Neste» – containeren «ha-netz» setter opp omveien i løpet av et minutt. «Kontroller» viser om pinn. kan nå Home Assistant.",
      "Hver familie skriver senere inn Home Assistants tilgangstoken i pinn. under Innstillinger → Smarthus.",
    ],
    haActive: "Omvei aktiv via {0} (hjelpeadresse {1}) ✓", haWaiting: "Omveien venter på innstillingene.", haError: "Omveien kunne ikke settes opp (nettverkskort: {0}).",
    test_homeassistant_ok: "Home Assistant kan nås ✓",
    test_homeassistant_unreachable: "Home Assistant kan ikke nås (ennå). Etter «Neste» venter du i opptil et minutt og kontrollerer på nytt.",
    test_homeassistant_missing: "Skriv inn Home Assistants IP-adresse.",

    t_apps: "Apper og enheter",
    i_apps: "Nesten ferdig! Dette trenger familiemedlemmene på telefonene sine:",
    a_home_t: "pinn. på hjemmeskjermen (for alle)",
    a_home: [
      "iPhone/iPad: Åpne {ADDRESS} i Safari → delingsikonet (firkant med pil) → «Legg til på Hjem-skjerm» → «Legg til». Bare slik fungerer push-varsler (iOS 16.4 eller nyere).",
      "Android: Åpne {ADDRESS} i Chrome → ⋮ øverst til høyre → «Installer app» eller «Legg til på startskjermen».",
      "Bruk alltid https-adressen – ikke adressen med :8090.",
    ],
    a_vpn: "For på farten – oppsett, se trinnet «Bruk på farten»:",
    a_traccar: "Bare for posisjonssporing:",
    a_icloud_t: "iCloud-kalender (iPhone)",
    a_icloud: "Hver familie kobler selv til iCloud-kalenderen sin i pinn. under Innstillinger → Kalender. Det krever et appspesifikt passord: [account.apple.com](https://account.apple.com) → «Pålogging og sikkerhet» → «Appspesifikke passord» → «+» → navn `pinn.` → skriv inn passordet som vises (xxxx-xxxx-xxxx-xxxx) i pinn.",
    a_push_t: "Push-varsler",
    a_push: "Alle slår dem på i pinn. under Innstillinger → Varsler → «Aktiver på denne enheten» – på iPhone bare i appen fra hjemmeskjermen.",

    t_summary: "Oversikt",
    i_summary: "Kontroller opplysningene. Med «Lagre og start» tar pinn. i bruk alt og starter på nytt én gang kort (omtrent 10–20 sekunder).",
    S_ADDRESS: "Adresse", S_REBIND: "DNS-rebind-unntak", S_REMOTE: "På farten", S_AI: "AI", S_LOCATION: "Posisjon",
    L_PINN_PUSH_KONTAKT: "Kontakt for push-tjenester",
    h_push: "Apple og Google krever en kontaktadresse (e-post) for push-varsler. Tomt = pinn. bruker sin egen adresse.",
    L_PINN_CALDAV_HOSTS: "Tillatte CalDAV-servere",
    h_caldav: "Bare for egne kalenderservere (Baïkal, Radicale, Nextcloud …). Skill adressene med mellomrom, f.eks. dav.example.org. Uten HTTPS bare adresser i hjemmenettet med http:// foran, f.eks. http://192.168.1.20:5232. Tomt = CalDAV av.",
    restart: "pinn. starter på nytt …", restartOk: "startet på nytt ✓", restartError: "pinn. svarer ikke. Last inn på nytt om et minutt eller to.",
    checkingHttps: "Kontrollerer HTTPS …", checkingAll: "Kontrollerer alt …",
    certificateTakes: "Sikkerhetssertifikatet hentes første gang – det kan ta 1–2 minutter …",
    httpsOk: "{0} kan nås ✓",
    httpsError: "{0} svarer ikke ennå. Vanlige årsaker: DNS-rebind-beskyttelse i ruteren (trinn 6), denne enheten er ikke på hjemmenettverket, eller sertifikatet trenger litt lengre tid. Prøv senere med «Kontroller på nytt».",
    httpsOff: "Ingen HTTPS-adresse angitt (trinnet DuckDNS).",
    t_finished: "Ferdig! 🎉",
    finishedText: "pinn. er satt opp. Fra nå av åpner du pinn. via denne adressen og lagrer den på alle telefoner (se «Apper og enheter»). Opprett deretter din første familie i familieadministrasjonen.",
    checkAgain: "Kontroller på nytt", toManagement: "Til familieadministrasjonen",
  };

  // Finnish (since 1.159.0)
  T.fi = {
    title: "Käyttöönotto", loading: "Käyttöönottoa ladataan …",
    next: "Seuraava", back: "Takaisin", skip: "Ohita", later: "Myöhemmin", close: "Sulje",
    check: "Tarkista", checking: "Tarkistetaan …", saving: "Tallennetaan …", copy: "Kopioi", copied: "Kopioitu ✓",
    guide: "Vaiheittainen ohje", optional: "valinnainen", advanced: "Lisäasetukset", show: "Näytä",
    savedSecret: "tallennettu: ••••{0}", leaveEmpty: "tyhjä kenttä = ei muutosta", fromEnv: "Arvo tiedostosta .env tai docker-compose.yaml",
    remove: "Poista", willBeRemoved: "poistetaan tallennettaessa", removeQuestion: "Poistetaanko tämä tallennettu arvo?",
    step: "Vaihe {0} / {1}", fieldError: "Tarkista ”{0}”.", error: "Se ei onnistunut.", ok: "OK ✓",
    networkError: "Ei yhteyttä pinn.:iin – varmista, että olet kotiverkossasi.",
    folderMissing: "NAS-laitteeltasi puuttuu kansio ”konfig”. Käytä uutta docker-compose.yaml-tiedostoa ja suorita skripti pinn-setup.sh (tai ”docker compose up -d”). Ilman tätä kansiota käyttöönotto ei voi tallentaa mitään.",
    folderReadOnly: "Kansio ”konfig” on kirjoitussuojattu – suorita pinn-setup.sh uudelleen.",
    serverMissing: "Tiedostot setupwizard.pb.js ja pinn-setupwizard.js (pb_hooks) puuttuvat vielä palvelimelta.",
    detected: "Löytyi osoiterivistä: {0}", yourAddress: "pinn.-osoitteesi:", ph_sub: "esim. virtanen",
    L_PORT: "HTTPS-portti", h_port: "Muuta vain, jos olet muuttanut portin 8443 tiedostossa docker-compose.yaml.",
    requiredInfo: "Vain osoitteeseesi liittyvät vaiheet ovat pakollisia. Kaiken muun voit ohittaa ja palata siihen milloin tahansa: Pääylläpitäjä → Käyttöönotto.",
    serverOk: "pinn. on käynnissä ja voi tallentaa asetukset ✓",
    alreadyDone: "Käyttöönotto on jo tehty. Voit tarkistaa ja muuttaa kaiken – ota muutokset lopuksi käyttöön painikkeella ”Tallenna ja käynnistä”.",
    pleaseChoose: "Valitse vaihtoehto (tai ”Ohita”).",
    skipRequired: "Ilman tätä vaihetta HTTPS, push-ilmoitukset ja kotinäytön sovellus eivät toimi. Ohitetaanko silti?",
    requiredMissing: "Täytä kentät – tai napauta ”Ohita”.",
    saveAndStart: "Tallenna ja käynnistä", new: "uusi", notSet: "ei asetettu", doneShort: "valmis", open: "avoin",
    setUp: "otettu käyttöön", off: "pois",

    t_language: "Tervetuloa pinn.:iin 👋",
    i_language: "Valitse käyttöönoton kieli. Sitä käytetään myös pinn.:ssä tällä laitteella – jokainen profiili voi myöhemmin valita oman kielensä.",

    t_start: "Tarvitset nämä",
    i_start: "pinn. on valmis käyttöön noin 20–30 minuutissa. Jokainen vaihe tallentuu, kun napautat ”Seuraava” – voit siis keskeyttää milloin tahansa ja jatkaa siitä, mihin jäit.",
    l_start: [
      "pääsy reitittimeesi (FRITZ!Boxissa: laitteen pohjassa oleva salasana tai oma salasanasi)",
      "tämä laite kotiverkossa (Wi-Fi) – tietokone on helpoin, mutta puhelinkin käy",
      "Google-, GitHub- tai Reddit-tili ilmaista DuckDNS-palvelua varten",
      "valinnaisesti: Google-tili Android-kalentereita ja tekoälyä varten",
    ],

    t_address: "Miten haluat avata pinn.:n?",
    i_address: "Push-ilmoituksia, kotinäytön sovellusta ja Googlea varten pinn. tarvitsee osoitteen, joka alkaa https://.",
    c_dd: "Ilmainen osoite DuckDNS:stä", c_dd_d: "Suositellaan, jos sinulla ei vielä ole omaa osoitetta. Seuraavat vaiheet opastavat sinua.",
    c_own: "Minulla on jo oma osoite", c_own_d: "Omalla verkkotunnuksella ja HTTPS:llä, esimerkiksi Caddyn, Nginx Proxy Managerin, Traefikin tai Cloudflaren kautta. Silloin et tarvitse DuckDNS:ää.",
    h_own: "Täsmälleen niin kuin avaat pinn.:n selaimessa, mukana https:// ja tarvittaessa portti.",
    ownError: "{0} ei vastaa tällä laitteella. Tarkista, että välityspalvelin ohjaa osoitteeseen http://<NAS-IP>:8090 ja että varmenne on voimassa.",
    c_own_remote: "Ei tarvita, osoitteeni toimii myös muualla",

    t_network: "Kotiverkko: NAS-osoite",
    i_network: "pinn.:n täytyy tuntea NAS-laitteesi osoite kotiverkossa. Jotta osoite ei koskaan muutu, reititin varaa sen pysyvästi.",
    L_NAS_IP: "NAS-laitteen IP-osoite",
    g_network: [
      "Katso selaimen osoiteriviä: jos siinä lukee esimerkiksi `http://192.168.178.20:8090`, kaksoispistettä edeltävä luku on jo NAS-laitteesi IP-osoite.",
      "Muuten katso FRITZ!Boxistasi: avaa [fritz.box](http://fritz.box) selaimessa ja kirjaudu sisään FRITZ!Boxin salasanalla.",
      "Avaa vasemmalta ”Home Network” → ”Network” → välilehti ”Network Connections”.",
      "Etsi NAS-laitteesi luettelosta (yleensä ”UGREEN…” tai ”DXP…”) ja napauta oikealla kynää (muokkaa).",
      "Kirjoita IPv4-osoite muistiin ja rastita ”Always assign this network device the same IPv4 address” → ”Apply”.",
      "Muut reitittimet: etsi kohtaa ”Kotiverkko”, ”LAN” tai ”DHCP” – usein se on nimeltään ”varaa osoite” tai ”kiinteä IP”. UGREEN-sovelluksessa osoite löytyy kohdasta Ohjauspaneeli → Verkko.",
    ],

    t_duckdns: "Osoitteesi HTTPS:llä (DuckDNS)",
    i_duckdns: "DuckDNS on ilmainen palvelu, joka antaa pinn.:lle kiinteän osoitteen ja suojausvarmenteen. pinn. tarvitsee sitä push-ilmoituksiin, kotinäytön sovellukseen ja Google-kirjautumiseen. Porttiohjausta ei tarvita – pinn. pysyy ulkopuolelta näkymättömänä.",
    L_DUCKDNS_SUBDOMAIN: "Aliverkkotunnus (vapaavalintainen nimi)", L_DUCKDNS_TOKEN: "DuckDNS-token", L_PINN_ADRESSE: "pinn.-osoite",
    g_duckdns: [
      "Avaa [duckdns.org](https://www.duckdns.org).",
      "Kirjaudu oikealta ylhäältä jollakin tarjotuista tileistä (esimerkiksi Google, GitHub tai Reddit) – DuckDNS:llä ei ole omaa salasanaa.",
      "Kirjoita kenttään ”sub domain” nimi, esimerkiksi `virtanen` (vain pieniä kirjaimia, numeroita ja yhdysmerkkejä), ja napauta ”add domain”. Jos nimi on jo varattu, kokeile toista.",
      "Sivun yläreunassa näkyy ”token” – pitkä merkkijono yhdysmerkkeineen. Valitse ja kopioi se.",
      "Liitä aliverkkotunnus ja token tähän ja napauta ”Tarkista”. pinn. rekisteröi NAS-laitteesi osoitteen itse DuckDNS:ään – sinun ei pidä muuttaa verkkosivun kenttää ”current ip”.",
      "Token on kuin salasana – älä jaa sitä. Jos niin on käynyt: napauta duckdns.org:ssa ”recreate token” ja kirjoita uusi token tähän.",
    ],
    test_duckdns_ok: "DuckDNS hyväksyi osoitteen ✓ – {0} osoittaa nyt NAS-laitteeseesi ({1}).",
    test_duckdns_rejected: "DuckDNS hylkäsi sen. Tarkista aliverkkotunnus ja token – aliverkkotunnuksen on oltava DuckDNS-tililläsi.",
    test_duckdns_network: "duckdns.org ei ole tavoitettavissa NAS-laitteelta. Onko NAS-laitteella internetyhteys?",
    test_duckdns_missing: "Kirjoita aliverkkotunnus ja token.",
    test_duckdns_invalid: "Aliverkkotunnus tai token ei näytä oikealta.",
    test_duckdns_ip_missing: "Kirjoita ensin NAS-laitteen IP-osoite vaiheeseen ”Kotiverkko”.",

    t_rebind: "Reititin: DNS-rebind-suojaus",
    i_rebind: "pinn.-osoitteesi osoittaa kotiverkkosi laitteeseen. Monet reitittimet – myös FRITZ!Box – estävät sen suojaustoimena. Silloin pinn. ei avaudu osoitteella. Poikkeus juuri tälle osoitteelle ratkaisee asian:",
    g_rebind: [
      "Avaa [fritz.box](http://fritz.box) ja kirjaudu sisään.",
      "”Home Network” → ”Network” → välilehti ”Network Settings”.",
      "Vieritä aivan alas ja avaa ”additional settings”.",
      "Kirjoita kohdassa ”DNS Rebind Protection” tämä rivi kenttään ”Host name exceptions”: `{SUB}.duckdns.org`",
      "Napauta ”Apply” ja – jos FRITZ!Box kysyy – vahvista laitteella.",
      "Muut reitittimet: etsi asetuksista ”DNS rebind” ja lisää sama osoite poikkeukseksi. Jos asetusta ei ole, sinun ei yleensä tarvitse tehdä mitään.",
    ],
    rebindDone: "Valmis – poikkeus on lisätty",

    t_remote: "Käyttö matkalla (VPN)",
    i_remote: "pinn.:iä ei tarkoituksella avata internetiin. Matkalla puhelin yhdistää turvallisesti kotiisi VPN:n kautta – ikään kuin olisit Wi-Fi-verkossasi. Miten haluat tehdä sen?",
    c_wg: "FRITZ!Box ja WireGuard", c_wg_d: "Suositus, jos sinulla on FRITZ!Box, jossa on FRITZ!OS 7.50 tai uudempi. Ilmainen, ei lisätiliä.",
    c_ts: "Tailscale", c_ts_d: "Muille reitittimille – tai jos WireGuard ei toimi (esimerkiksi DS-Lite-liittymillä). Vaatii ilmaisen tilin osoitteessa tailscale.com.",
    c_none: "Vain kotona", c_none_d: "Käytä pinn.:iä vain kotona Wi-Fi-verkossasi. Voidaan lisätä milloin tahansa.",
    L_TS_AUTHKEY: "Tailscale-avain (auth key)",
    g_wireguard: [
      "Avaa [fritz.box](http://fritz.box) ja kirjaudu sisään. Kohdassa ”System” → ”Update” pitäisi lukea FRITZ!OS 7.50 tai uudempi (päivitä siellä tarvittaessa).",
      "”Internet” → ”Permit Access” → välilehti ”VPN (WireGuard)” → ”Add connection”.",
      "Valitse ”Simplified setup (recommended)” → ”Next”. Kysymykseen, yhdistetäänkö yksittäinen laite, vastaa ”Yes”.",
      "Anna puhelimelle nimi (esimerkiksi `Annan puhelin`) → ”Finish”. Jos FRITZ!Box pyytää vahvistusta: paina laitteen painiketta tai vahvista puhelimella.",
      "Jos FRITZ!Box kysyy MyFRITZ!-tiliä: luo se ilmaiseksi – silloin puhelin löytää laitteesi matkalla.",
      "Näkyviin tulee QR-koodi. Asenna puhelimeen sovellus ”WireGuard”: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "Napauta WireGuard-sovelluksessa ”+” → ”Scan from QR code” (iPhone: ”Create from QR code”) → skannaa näytön koodi → anna nimi → salli VPN-määrityksen lisääminen.",
      "Testi: kytke puhelimen Wi-Fi pois, kytke WireGuard päälle ja avaa {ADDRESS}.",
      "Toista vaiheet kohdasta ”Add connection” jokaiselle muulle puhelimelle – jokainen laite saa oman yhteytensä.",
    ],
    wgOnlyPinnTitle: "Salli vain pinn. (esimerkiksi omaisille)",
    wgOnlyPinn: "Jos laitteen on määrä tavoittaa VPN:llä vain pinn., ei koko kotiverkkoasi: napauta WireGuard-sovelluksessa yhteyttä → ”Edit” → korvaa kohdassa ”Allowed IPs” kaikki arvolla `{NAS_IP}/32, {ROUTER_IP}/32` → ”Save”. Toinen osoite on reititin (nimihakuja varten). Huomaa: rajoitus koskee kyseistä laitetta.",
    wgDsLite: "Eikö se toimi matkalla? Joillakin liittymillä (DS-Lite, yleinen kaapeli- ja kuituyhteyksissä) ei ole omaa IPv4-osoitetta – silloin WireGuard toimii vain, jos puhelimella on matkalla IPv6. Käytä siinä tapauksessa Tailscalea.",
    g_tailscale: [
      "Avaa [login.tailscale.com](https://login.tailscale.com/start) ja luo ilmainen tili (esimerkiksi kirjautumalla Googlella, Microsoftilla tai Applella).",
      "Hallintakonsolissa: ”Settings” ylhäällä → ”Keys” vasemmalla → ”Generate auth key…”.",
      "Pidä oletusarvot → ”Generate key” → kopioi avain (alkaa `tskey-auth-`) ja liitä se yllä olevaan kenttään.",
      "Napauta ”Seuraava”. NAS-laitteen kontti ”tailscale” käyttää sitä kirjautumiseen minuutin kuluessa.",
      "Takaisin Tailscalen hallintakonsoliin: välilehti ”Machines” → laitteen ”pinn” kohdalla napauta ”…” → ”Edit route settings…” → rastita `{NAS_IP}/32` → ”Save”.",
      "Myös kohdassa ”pinn” valikosta ”…” → valitse ”Disable key expiry” – muuten NAS-laitteen on kirjauduttava uudelleen 180 päivän välein.",
      "Asenna sovellus ”Tailscale” jokaiseen puhelimeen ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) ja kirjaudu samalla tilillä. Kutsu omaiset hallintakonsolin kohdasta ”Users”.",
      "Testi: kytke puhelimen Wi-Fi pois, yhdistä Tailscale ja avaa {ADDRESS}.",
    ],
    noRemote: "Ei hätää – silloin pinn. toimii kotona Wi-Fi-verkossasi. Voit lisätä etäyhteyden milloin tahansa kohdassa Pääylläpitäjä → Käyttöönotto.",

    t_google: "Google: Android-kalenterit ja yhteystiedot",
    i_google: "Valinnainen. Tarvitaan, jos haluat nähdä Google-kalenterit (Android) tai Google-yhteystietojen syntymäpäivät pinn.:ssä. Tämä asetetaan kerran koko palvelimelle – sen jälkeen jokainen henkilö kirjautuu pinn.:iin omalla Google-tilillään. iPhonella/iCloudilla ei tarvitse tehdä mitään.",
    googleNeedsHttps: "Google tarvitsee HTTPS-osoitteen vaiheesta ”DuckDNS”.",
    L_REDIRECT: "Redirect URI (Google Cloud Consolea varten)",
    L_PINN_GOOGLE_CLIENT_ID: "Asiakastunnus", L_PINN_GOOGLE_CLIENT_SECRET: "Asiakassalaisuus",
    g_google: [
      "Avaa [console.cloud.google.com](https://console.cloud.google.com) ja kirjaudu sisään Google-tilillä (hyväksy ehdot ensimmäisellä kerralla).",
      "Napauta ylhäällä projektinvalitsinta → ”New project” → nimi `pinn` → ”Create”. Valitse sen jälkeen ylhäältä projekti ”pinn”.",
      "Ota käyttöön kolme rajapintaa – avaa jokainen ja napauta ”Enable”: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Avaa [Google Auth Platform](https://console.cloud.google.com/auth/overview) → ”Get started”: sovelluksen nimi `pinn.`, tukiosoite = osoitteesi → kohdeyleisö ”External” → yhteysosoite → hyväksy → ”Create”.",
      "Vasemmalta ”Audience” → ”Publish app” → vahvista. Tärkeää: tilassa ”Testing” jokainen Google-yhteys vanhenee 7 päivän kuluttua.",
      "Vasemmalta ”Clients” → ”Create client” → sovellustyyppi ”Web application”, nimi `pinn.`.",
      "Kohdassa ”Authorized redirect URIs” → ”Add URI” ja liitä täsmälleen tämä osoite: `{REDIRECT}` → ”Create”.",
      "Kopioi asiakastunnus ja asiakassalaisuus, liitä ne tähän ja napauta ”Tarkista”. (Google näyttää salaisuuden vain kerran – muuten käytä asiakkaan kohdassa ”Add secret”.)",
      "Kun myöhemmin yhdistät, Google näyttää ”Google hasn't verified this app”. Se on normaalia yksityiselle sovelluksellesi: ”Advanced” → ”Go to pinn.”.",
    ],
    test_google_ok: "Google tunnistaa tämän asiakkaan ✓",
    test_google_uri: "Asiakastunnus ja salaisuus ovat oikein, mutta asiakkaasta puuttuu redirect-URI: {0}",
    test_google_invalid: "Google ei tunnista tätä asiakastunnusta tai salaisuutta – kopioi ne uudelleen.",
    test_google_network: "Google ei ole tavoitettavissa NAS-laitteelta.",
    test_google_missing: "Kirjoita asiakastunnus ja asiakassalaisuus.",

    t_ai: "Tekoäly resepteille (Google Gemini)",
    i_ai: "Valinnainen. Tekoäly lukee reseptit tekstistä, kuvista, PDF-tiedostoista ja linkeistä paljon paremmin ja löytää jätekalenterisi. Avain on ilmainen ja pysyy NAS-laitteella – sovellukset eivät koskaan puhu suoraan Googlen kanssa.",
    L_PINN_GEMINI_KEY: "Gemini API -avain", L_PINN_GEMINI_MODELL: "Kiinteä malli",
    h_model: "Tyhjä = nykyinen Flash-malli automaattisesti.",
    g_ai: [
      "Avaa [aistudio.google.com/apikey](https://aistudio.google.com/apikey) ja kirjaudu sisään Google-tilillä.",
      "Napauta ”Create API key”. Jos Google kysyy projektia, valitse edellisen vaiheen projekti ”pinn” tai luo uusi.",
      "Kopioi avain (alkaa yleensä `AIza` tai `AQ.`), liitä se tähän ja napauta ”Tarkista”.",
      "Hyvä tietää: ilmaisessa versiossa Google voi käyttää lähetettyjä reseptitekstejä palveluidensa parantamiseen.",
    ],
    test_gemini_ok: "Avain on kelvollinen ✓",
    test_gemini_invalid: "Google hylkää avaimen – kopioi se uudelleen.",
    test_gemini_blocked: "Avain on estetty Gemini API:lle. Luo uusi avain AI Studiossa.",
    test_gemini_network: "Google ei ole tavoitettavissa NAS-laitteelta.",
    test_gemini_missing: "Kirjoita avain.",

    t_location: "Sijainti (Perhe → reaaliaikaiset sijainnit)",
    i_location: "Valinnainen. Puhelimet jakavat sijaintinsa suoraan pinn.:ssä – tässä ei tarvitse antaa mitään. Konttia ”traccar” tarvitaan vain SIM-korttia käyttäville GPS-seuraimille.",
    l_location: [
      "Sijainnin jako toimii suoraan pinn.:ssä (Perhe → Sijainti). Jotta lähetys jatkuu pinn.:n ollessa suljettuna, voit asentaa sovelluksen ”Traccar Client” – se lähettää suoraan pinn.:iin.",
      "pinn. näyttää myöhemmin palvelinosoitteen ja laitetunnuksen jokaiselle henkilölle kohdassa Perhe → ⚙︎ Sijainti.",
      "Matkalla puhelimen on käytettävä VPN:ää vaiheesta ”Käyttö matkalla”.",
      "SIM-korttia käyttävät GPS-seuraimet (esimerkiksi koiran pannassa) lähettävät matkapuhelinverkon kautta – se vaatii porttiohjauksen reitittimessä. pinn. näyttää ohjeen, kun lisäät seuraimen.",
    ],
    appTraccar: "Sovellus ”Traccar Client”:",
    h_traccar: "Täytä vain, jos olet jo luonut tilin Traccarissa itse. Tyhjä = pinn. luo sellaisen itse.",
    L_PINN_TRACCAR_EMAIL: "Traccar-sähköposti", L_PINN_TRACCAR_PASSWORT: "Traccar-salasana",
    test_traccar_ok: "Traccar on käynnissä ✓",
    test_traccar_unreachable: "Kontti ”traccar” ei ole käynnissä – sitä ei tarvita puhelimille. Vain GPS-seuraimia varten: lisää tiedostoon .env rivi COMPOSE_PROFILES=tracker.",

    t_ha: "Älykoti: Home Assistant",
    i_ha: "Valinnainen. Missä Home Assistant pyörii luonasi?",
    c_ha_none: "Ei Home Assistantia",
    c_ha_device: "Erillisellä laitteella", c_ha_device_d: "esimerkiksi Raspberry Pi tai Home Assistant Green.",
    c_ha_vm: "Virtuaalikoneena tällä NAS-laitteella", c_ha_vm_d: "Silloin pinn. rakentaa pienen verkkokiertotien – muuten NAS ei tavoita virtuaalikonetta.",
    haDeviceInfo: "Tässä ei tarvitse antaa mitään. Jokainen perhe määrittää yhteyden pinn.:ssä kohdassa Asetukset → Älykoti.",
    L_HA_IP: "Home Assistantin IP-osoite", L_HILFS_IP: "Vapaa apuosoite", L_NAS_NETZWERKKARTE: "NAS-laitteen verkkokortti",
    h_interface: "”auto” = pinn. löytää verkkokortin itse.",
    g_ha: [
      "Home Assistantin IP: Home Assistantissa ”Settings” → ”System” → ”Network” – tai etsi FRITZ!Boxista laite ”homeassistant” kohdasta ”Home Network” → ”Network”. Rastita sielläkin ”always assign the same IPv4 address”.",
      "Apuosoite: kotiverkkosi osoite, jota mikään laite ei käytä ja jota reititin ei koskaan jaa. FRITZ!Boxissa ”Home Network” → ”Network” → ”Network Settings” → ”IPv4 settings” näyttää alueen, jonka reititin jakaa (esimerkiksi .20–.200). Valitse osoite sen yläpuolelta, esimerkiksi `{SUGGESTION}`.",
      "Napauta ”Seuraava” – kontti ”ha-netz” rakentaa kiertotien minuutin kuluessa. ”Tarkista” näyttää, tavoittaako pinn. Home Assistantin.",
      "Jokainen perhe kirjoittaa Home Assistantin käyttöoikeustunnuksen myöhemmin pinn.:ssä kohdassa Asetukset → Älykoti.",
    ],
    haActive: "Kiertotie käytössä liitännän {0} kautta (apuosoite {1}) ✓", haWaiting: "Kiertotie odottaa asetuksia.", haError: "Kiertotietä ei voitu rakentaa (verkkokortti: {0}).",
    test_homeassistant_ok: "Home Assistant on tavoitettavissa ✓",
    test_homeassistant_unreachable: "Home Assistant ei ole tavoitettavissa (vielä). Odota ”Seuraava”-painalluksen jälkeen enintään minuutti ja tarkista uudelleen.",
    test_homeassistant_missing: "Kirjoita Home Assistantin IP-osoite.",

    t_apps: "Sovellukset ja laitteet",
    i_apps: "Melkein valmista! Näitä perheenjäsenet tarvitsevat puhelimiinsa:",
    a_home_t: "pinn. kotinäytöllä (kaikille)",
    a_home: [
      "iPhone/iPad: avaa {ADDRESS} Safarissa → jakokuvake (neliö ja nuoli) → ”Lisää Koti-valikkoon” → ”Lisää”. Vain näin push-ilmoitukset toimivat (iOS 16.4 tai uudempi).",
      "Android: avaa {ADDRESS} Chromessa → ⋮ oikealta ylhäältä → ”Asenna sovellus” tai ”Lisää aloitusnäyttöön”.",
      "Käytä aina https-osoitetta – ei osoitetta, jossa on :8090.",
    ],
    a_vpn: "Matkalla käyttöä varten – käyttöönotto, katso vaihe ”Käyttö matkalla”:",
    a_traccar: "Vain sijainnin seurantaa varten:",
    a_icloud_t: "iCloud-kalenteri (iPhone)",
    a_icloud: "Jokainen perhe yhdistää iCloud-kalenterinsa itse pinn.:ssä kohdassa Asetukset → Kalenteri. Se vaatii sovelluskohtaisen salasanan: [account.apple.com](https://account.apple.com) → ”Kirjautuminen ja turvallisuus” → ”Sovelluskohtaiset salasanat” → ”+” → nimi `pinn.` → kirjoita näkyviin tuleva salasana (xxxx-xxxx-xxxx-xxxx) pinn.:iin.",
    a_push_t: "Push-ilmoitukset",
    a_push: "Jokainen ottaa ne käyttöön pinn.:ssä kohdassa Asetukset → Ilmoitukset → ”Ota käyttöön tällä laitteella” – iPhonessa vain kotinäytön sovelluksessa.",

    t_summary: "Yhteenveto",
    i_summary: "Tarkista tiedot. Painikkeella ”Tallenna ja käynnistä” pinn. ottaa kaiken käyttöön ja käynnistyy kerran lyhyesti uudelleen (noin 10–20 sekuntia).",
    S_ADDRESS: "Osoite", S_REBIND: "DNS-rebind-poikkeus", S_REMOTE: "Matkalla", S_AI: "Tekoäly", S_LOCATION: "Sijainti",
    L_PINN_PUSH_KONTAKT: "Yhteystieto push-palveluille",
    h_push: "Apple ja Google vaativat push-ilmoituksille yhteysosoitteen (sähköposti). Tyhjä = pinn. käyttää omaa osoitettaan.",
    L_PINN_CALDAV_HOSTS: "Sallitut CalDAV-palvelimet",
    h_caldav: "Vain omille kalenteripalvelimille (Baïkal, Radicale, Nextcloud …). Erota osoitteet välilyönnein, esim. dav.example.org. Ilman HTTPS:ää vain kotiverkon osoitteet, joiden edessä on http://, esim. http://192.168.1.20:5232. Tyhjä = CalDAV pois.",
    restart: "pinn. käynnistyy uudelleen …", restartOk: "käynnistetty uudelleen ✓", restartError: "pinn. ei vastaa. Lataa sivu uudelleen minuutin tai kahden kuluttua.",
    checkingHttps: "Tarkistetaan HTTPS:ää …", checkingAll: "Tarkistetaan kaikki …",
    certificateTakes: "Suojausvarmenne haetaan ensimmäisellä kerralla – se voi kestää 1–2 minuuttia …",
    httpsOk: "{0} on tavoitettavissa ✓",
    httpsError: "{0} ei vastaa vielä. Tavallisia syitä: reitittimen DNS-rebind-suojaus (vaihe 6), tämä laite ei ole kotiverkossa tai varmenne tarvitsee hieman enemmän aikaa. Yritä myöhemmin uudelleen painikkeella ”Tarkista uudelleen”.",
    httpsOff: "HTTPS-osoitetta ei ole annettu (vaihe DuckDNS).",
    t_finished: "Valmis! 🎉",
    finishedText: "pinn. on otettu käyttöön. Tästä lähtien avaat pinn.:n tällä osoitteella ja tallennat sen kaikkiin puhelimiin (katso ”Sovellukset ja laitteet”). Luo sen jälkeen ensimmäinen perheesi perhehallinnassa.",
    checkAgain: "Tarkista uudelleen", toManagement: "Perhehallintaan",
  };

  // Hungarian (since 1.160.0)
  T.hu = {
    title: "Beüzemelés", loading: "A beüzemelés betöltése …",
    next: "Tovább", back: "Vissza", skip: "Kihagyás", later: "Később", close: "Bezárás",
    check: "Ellenőrzés", checking: "Ellenőrzés folyamatban …", saving: "Mentés folyamatban …", copy: "Másolás", copied: "Másolva ✓",
    guide: "Lépésenkénti útmutató", optional: "nem kötelező", advanced: "Speciális beállítások", show: "Megjelenítés",
    savedSecret: "mentve: ••••{0}", leaveEmpty: "üres mező = nincs változás", fromEnv: "Érték a .env vagy a docker-compose.yaml fájlból",
    remove: "Eltávolítás", willBeRemoved: "mentéskor eltávolításra kerül", removeQuestion: "Eltávolítod ezt a mentett értéket?",
    step: "{0}. lépés / {1}", fieldError: "Kérjük, ellenőrizd a(z) „{0}” mezőt.", error: "Ez nem sikerült.", ok: "OK ✓",
    networkError: "A pinn. nem érhető el – győződj meg róla, hogy az otthoni hálózatodban vagy.",
    folderMissing: "A NAS-odon hiányzik a „konfig” mappa. Használd az új docker-compose.yaml fájlt, és futtasd a pinn-setup.sh szkriptet (vagy a „docker compose up -d” parancsot). E mappa nélkül a beüzemelés nem tud semmit menteni.",
    folderReadOnly: "A „konfig” mappa írásvédett – kérjük, futtasd újra a pinn-setup.sh szkriptet.",
    serverMissing: "Az setupwizard.pb.js és a pinn-setupwizard.js (pb_hooks) fájlok még hiányoznak a szerverről.",
    detected: "A címsorban található: {0}", yourAddress: "A pinn.-címed:", ph_sub: "pl. kovacs",
    L_PORT: "HTTPS-port", h_port: "Csak akkor módosítsd, ha a docker-compose.yaml fájlban megváltoztattad a 8443-as portot.",
    requiredInfo: "Csak a címedhez tartozó lépések kötelezőek. Minden mást kihagyhatsz, és bármikor pótolhatod: Főadminisztrátor → Beüzemelés.",
    serverOk: "A pinn. fut, és menteni tudja a beállításokat ✓",
    alreadyDone: "A beüzemelés már megtörtént. Mindent ellenőrizhetsz és módosíthatsz – a módosításokat végül a „Mentés és indítás” gombbal léptetheted életbe.",
    pleaseChoose: "Kérjük, válassz egy lehetőséget (vagy a „Kihagyás” gombot).",
    skipRequired: "E lépés nélkül a HTTPS, a push-értesítések és a kezdőképernyős alkalmazás nem működik. Mégis kihagyod?",
    requiredMissing: "Kérjük, töltsd ki a mezőket – vagy koppints a „Kihagyás” gombra.",
    saveAndStart: "Mentés és indítás", new: "új", notSet: "nincs beállítva", doneShort: "kész", open: "nyitott",
    setUp: "beüzemelve", off: "ki",

    t_language: "Üdvözöl a pinn. 👋",
    i_language: "Válaszd ki a beüzemelés nyelvét. A pinn. is ezt használja ezen az eszközön – minden profil később maga is választhat nyelvet.",

    t_start: "Ezekre lesz szükséged",
    i_start: "A pinn. kb. 20–30 perc alatt üzemkész. Minden lépés a „Tovább” gomb megérintésekor mentésre kerül – így bármikor megszakíthatod, és ott folytathatod, ahol abbahagytad.",
    l_start: [
      "hozzáférés az útválasztódhoz (FRITZ!Box esetén: az eszköz alján lévő jelszó vagy a saját jelszavad)",
      "ez az eszköz az otthoni hálózatban (Wi-Fi) – számítógéppel a legkönnyebb, de telefonnal is megy",
      "Google-, GitHub- vagy Reddit-fiók az ingyenes DuckDNS-szolgáltatáshoz",
      "opcionálisan: Google-fiók az Android-naptárakhoz és az MI-hez",
    ],

    t_address: "Hogyan szeretnéd megnyitni a pinn.-t?",
    i_address: "A push-értesítésekhez, a kezdőképernyős alkalmazáshoz és a Google-hoz a pinn.-nek https:// címre van szüksége.",
    c_dd: "Ingyenes cím a DuckDNS-szel", c_dd_d: "Akkor ajánlott, ha még nincs saját címed. A következő lépések végigvezetnek rajta.",
    c_own: "Már van saját címem", c_own_d: "Saját domainnel és HTTPS-sel, például Caddy, Nginx Proxy Manager, Traefik vagy Cloudflare segítségével. Ekkor nincs szükség DuckDNS-re.",
    h_own: "Pontosan úgy, ahogy a pinn.-t a böngészőben megnyitod, https://-sel és szükség esetén porttal.",
    ownError: "{0} nem válaszol ezen az eszközön. Ellenőrizd, hogy a proxy a http://<NAS-IP>:8090 címre továbbít-e, és érvényes-e a tanúsítvány.",
    c_own_remote: "Nem kell, a címem útközben is működik",

    t_network: "Otthoni hálózat: a NAS címe",
    i_network: "A pinn.-nek ismernie kell a NAS-od címét az otthoni hálózatban. Hogy ez a cím soha ne változzon, az útválasztó tartósan lefoglalja.",
    L_NAS_IP: "A NAS IP-címe",
    g_network: [
      "Nézd meg a böngésző címsorát: ha ott például `http://192.168.178.20:8090` áll, akkor a kettőspont előtti szám már a NAS-od IP-címe.",
      "Egyébként nézd meg a FRITZ!Boxodban: nyisd meg a [fritz.box](http://fritz.box) oldalt a böngészőben, és jelentkezz be a FRITZ!Box jelszavával.",
      "Balra nyisd meg a „Home Network” → „Network” menüt → „Network Connections” fül.",
      "Keresd meg a NAS-odat a listában (általában „UGREEN…” vagy „DXP…”), és jobbra koppints a ceruzára (szerkesztés).",
      "Jegyezd fel az IPv4-címet, és jelöld be az „Always assign this network device the same IPv4 address” lehetőséget → „Apply”.",
      "Más útválasztók: keresd a „Otthoni hálózat”, „LAN” vagy „DHCP” részt – gyakran „cím lefoglalása” vagy „fix IP” a neve. Az UGREEN alkalmazásban a cím a Vezérlőpult → Hálózat alatt található.",
    ],

    t_duckdns: "A címed HTTPS-sel (DuckDNS)",
    i_duckdns: "A DuckDNS egy ingyenes szolgáltatás, amely a pinn.-nek fix címet és védelmi tanúsítványt ad. A pinn.-nek erre van szüksége a push-értesítésekhez, a kezdőképernyős alkalmazáshoz és a Google-bejelentkezéshez. Portátirányításra nincs szükség – a pinn. kívülről láthatatlan marad.",
    L_DUCKDNS_SUBDOMAIN: "Aldomain (szabadon választott név)", L_DUCKDNS_TOKEN: "DuckDNS-token", L_PINN_ADRESSE: "pinn.-cím",
    g_duckdns: [
      "Nyisd meg a [duckdns.org](https://www.duckdns.org) oldalt.",
      "Jobb felül jelentkezz be az egyik felkínált fiókkal (például Google, GitHub vagy Reddit) – a DuckDNS-nek nincs saját jelszava.",
      "A „sub domain” mezőbe írj be egy nevet, például `kovacs` (csak kisbetűk, számok és kötőjelek), majd koppints az „add domain” gombra. Ha a név már foglalt, próbálj másikat.",
      "Az oldal tetején megjelenik a „token” – egy hosszú, kötőjeles karakterlánc. Jelöld ki és másold ki.",
      "Illeszd be ide az aldomaint és a tokent, majd koppints az „Ellenőrzés” gombra. A pinn. maga regisztrálja a NAS-od címét a DuckDNS-nél – a weboldal „current ip” mezőjét neked nem kell módosítanod.",
      "A token olyan, mint egy jelszó – ne oszd meg. Ha mégis megtörtént: koppints a duckdns.org-on a „recreate token” gombra, és írd be ide az új tokent.",
    ],
    test_duckdns_ok: "A DuckDNS elfogadta a címet ✓ – a(z) {0} mostantól a NAS-odra mutat ({1}).",
    test_duckdns_rejected: "A DuckDNS elutasította. Ellenőrizd az aldomaint és a tokent – az aldomainnek a DuckDNS-fiókodhoz kell tartoznia.",
    test_duckdns_network: "A duckdns.org nem érhető el a NAS-ról. Van internetkapcsolata a NAS-nak?",
    test_duckdns_missing: "Kérjük, add meg az aldomaint és a tokent.",
    test_duckdns_invalid: "Az aldomain vagy a token nem tűnik helyesnek.",
    test_duckdns_ip_missing: "Kérjük, előbb add meg a NAS IP-címét az „Otthoni hálózat” lépésben.",

    t_rebind: "Útválasztó: DNS-rebind-védelem",
    i_rebind: "A pinn.-címed az otthoni hálózatod egy eszközére mutat. Sok útválasztó – a FRITZ!Box is – védelmi intézkedésként megakadályozza ezt. Ilyenkor a pinn. nem nyílik meg a címen. Egy kivétel pontosan erre a címre megoldja a problémát:",
    g_rebind: [
      "Nyisd meg a [fritz.box](http://fritz.box) oldalt, és jelentkezz be.",
      "„Home Network” → „Network” → „Network Settings” fül.",
      "Görgess egészen le, és nyisd meg az „additional settings” részt.",
      "A „DNS Rebind Protection” alatt írd be ezt a sort a „Host name exceptions” mezőbe: `{SUB}.duckdns.org`",
      "Koppints az „Apply” gombra, és – ha a FRITZ!Box kéri – erősítsd meg az eszközön.",
      "Más útválasztók: keresd a beállításokban a „DNS rebind” részt, és add hozzá ugyanezt a címet kivételként. Ha nincs ilyen beállítás, általában nem kell semmit tenned.",
    ],
    rebindDone: "Kész – a kivétel hozzáadva",

    t_remote: "Használat útközben (VPN)",
    i_remote: "A pinn.-t szándékosan nem tesszük elérhetővé az interneten. Útközben a telefon VPN-en keresztül biztonságosan csatlakozik az otthonodhoz – mintha a Wi-Fi-hálózatodban lennél. Hogyan szeretnéd megoldani?",
    c_wg: "FRITZ!Box és WireGuard", c_wg_d: "Ajánlott, ha FRITZ!Boxod van FRITZ!OS 7.50 vagy újabb verzióval. Ingyenes, nem kell hozzá további fiók.",
    c_ts: "Tailscale", c_ts_d: "Más útválasztókhoz – vagy ha a WireGuard nem működik (például DS-Lite előfizetésnél). Ingyenes fiókot igényel a tailscale.com oldalon.",
    c_none: "Csak otthon", c_none_d: "A pinn.-t csak otthon használod a Wi-Fi-hálózatodban. Bármikor pótolható.",
    L_TS_AUTHKEY: "Tailscale-kulcs (auth key)",
    g_wireguard: [
      "Nyisd meg a [fritz.box](http://fritz.box) oldalt, és jelentkezz be. A „System” → „Update” alatt FRITZ!OS 7.50 vagy újabbnak kell szerepelnie (szükség esetén frissíts ott).",
      "„Internet” → „Permit Access” → „VPN (WireGuard)” fül → „Add connection”.",
      "Válaszd a „Simplified setup (recommended)” lehetőséget → „Next”. Arra a kérdésre, hogy egyetlen eszközt kötsz-e be, válaszolj „Yes”.",
      "Adj nevet a telefonnak (például `Péter telefonja`) → „Finish”. Ha a FRITZ!Box megerősítést kér: nyomd meg a készülék gombját, vagy erősítsd meg a telefonnal.",
      "Ha a FRITZ!Box MyFRITZ!-fiókot kér: hozd létre ingyen – így a telefon útközben megtalálja az eszközödet.",
      "Megjelenik egy QR-kód. Telepítsd a telefonra a „WireGuard” alkalmazást: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "A WireGuard alkalmazásban koppints a „+” gombra → „Scan from QR code” (iPhone: „Create from QR code”) → olvasd be a képernyőn lévő kódot → adj nevet → engedélyezd a VPN-konfiguráció hozzáadását.",
      "Teszt: kapcsold ki a telefon Wi-Fi-jét, kapcsold be a WireGuardot, és nyisd meg ezt: {ADDRESS}.",
      "Ismételd meg a lépéseket az „Add connection” résztől minden további telefonnál – minden eszköz saját kapcsolatot kap.",
    ],
    wgOnlyPinnTitle: "Csak a pinn. engedélyezése (például rokonoknak)",
    wgOnlyPinn: "Ha egy eszköz a VPN-en keresztül csak a pinn.-t érheti el, nem az egész otthoni hálózatodat: a WireGuard alkalmazásban koppints a kapcsolatra → „Edit” → az „Allowed IPs” alatt cserélj le mindent erre: `{NAS_IP}/32, {ROUTER_IP}/32` → „Save”. A második cím az útválasztó (a névfeloldáshoz). Figyelem: a korlátozás az adott eszközre vonatkozik.",
    wgDsLite: "Útközben nem működik? Egyes előfizetéseknél (DS-Lite, elterjedt a kábeles és az optikai internetnél) nincs saját IPv4-cím – ilyenkor a WireGuard csak akkor működik, ha a telefonnak útközben van IPv6-ja. Ebben az esetben használd a Tailscale-t.",
    g_tailscale: [
      "Nyisd meg a [login.tailscale.com](https://login.tailscale.com/start) oldalt, és hozz létre egy ingyenes fiókot (például Google-, Microsoft- vagy Apple-bejelentkezéssel).",
      "Az adminisztrációs felületen: fent „Settings” → balra „Keys” → „Generate auth key…”.",
      "Hagyd meg az alapértékeket → „Generate key” → másold ki a kulcsot (`tskey-auth-` kezdetű), és illeszd be a fenti mezőbe.",
      "Koppints a „Tovább” gombra. A NAS „tailscale” konténere egy percen belül ezzel jelentkezik be.",
      "Vissza a Tailscale adminisztrációs felületére: „Machines” fül → a „pinn” eszköznél koppints a „…” gombra → „Edit route settings…” → jelöld be ezt: `{NAS_IP}/32` → „Save”.",
      "A „pinn” eszköznél is a „…” menüben válaszd a „Disable key expiry” lehetőséget – különben a NAS-nak 180 naponta újra be kell jelentkeznie.",
      "Telepítsd a „Tailscale” alkalmazást minden telefonra ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)), és jelentkezz be ugyanazzal a fiókkal. A rokonokat az adminisztrációs felület „Users” részénél hívhatod meg.",
      "Teszt: kapcsold ki a telefon Wi-Fi-jét, csatlakozz a Tailscale-lel, és nyisd meg ezt: {ADDRESS}.",
    ],
    noRemote: "Semmi gond – ilyenkor a pinn. otthon, a Wi-Fi-hálózatodban működik. A távoli elérést bármikor pótolhatod a Főadminisztrátor → Beüzemelés alatt.",

    t_google: "Google: Android-naptárak és névjegyek",
    i_google: "Nem kötelező. Akkor van rá szükség, ha a Google-naptárakat (Android) vagy a Google-névjegyek születésnapjait látni szeretnéd a pinn.-ben. Ezt egyszer kell beállítani az egész szerverre – utána mindenki a saját Google-fiókjával jelentkezik be a pinn.-ben. iPhone-on/iCloudnál nincs mit tenni.",
    googleNeedsHttps: "A Google-nek HTTPS-címre van szüksége a „DuckDNS” lépésből.",
    L_REDIRECT: "Redirect URI (a Google Cloud Consolehoz)",
    L_PINN_GOOGLE_CLIENT_ID: "Ügyfélazonosító", L_PINN_GOOGLE_CLIENT_SECRET: "Ügyféltitok",
    g_google: [
      "Nyisd meg a [console.cloud.google.com](https://console.cloud.google.com) oldalt, és jelentkezz be Google-fiókkal (első alkalommal fogadd el a feltételeket).",
      "Fent koppints a projektválasztóra → „New project” → név: `pinn` → „Create”. Ezután fent válaszd ki a „pinn” projektet.",
      "Kapcsold be a három felületet – nyisd meg mindegyiket, és koppints az „Enable” gombra: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Nyisd meg a [Google Auth Platform](https://console.cloud.google.com/auth/overview) oldalt → „Get started”: az alkalmazás neve `pinn.`, támogatási cím = a saját címed → célközönség: „External” → elérhetőségi cím → elfogadás → „Create”.",
      "Balra „Audience” → „Publish app” → megerősítés. Fontos: „Testing” állapotban minden Google-kapcsolat 7 nap után lejár.",
      "Balra „Clients” → „Create client” → alkalmazástípus: „Web application”, név: `pinn.`.",
      "Az „Authorized redirect URIs” alatt → „Add URI”, és illeszd be pontosan ezt a címet: `{REDIRECT}` → „Create”.",
      "Másold ki az ügyfélazonosítót és az ügyféltitkot, illeszd be ide, és koppints az „Ellenőrzés” gombra. (A Google a titkot csak egyszer mutatja – egyébként használd az ügyfélnél az „Add secret” lehetőséget.)",
      "Amikor később csatlakozol, a Google a „Google hasn't verified this app” üzenetet mutatja. Ez a saját, privát alkalmazásodnál normális: „Advanced” → „Go to pinn.”.",
    ],
    test_google_ok: "A Google felismeri ezt az ügyfelet ✓",
    test_google_uri: "Az ügyfélazonosító és a titok helyes, de az ügyfélből hiányzik a redirect URI: {0}",
    test_google_invalid: "A Google nem ismeri fel ezt az ügyfélazonosítót vagy titkot – másold ki őket újra.",
    test_google_network: "A Google nem érhető el a NAS-ról.",
    test_google_missing: "Kérjük, add meg az ügyfélazonosítót és az ügyféltitkot.",

    t_ai: "MI a receptekhez (Google Gemini)",
    i_ai: "Nem kötelező. Az MI sokkal jobban olvassa be a recepteket szövegből, képekből, PDF-fájlokból és hivatkozásokból, és megtalálja a hulladéknaptáradat. A kulcs ingyenes, és a NAS-on marad – az alkalmazások soha nem beszélnek közvetlenül a Google-lel.",
    L_PINN_GEMINI_KEY: "Gemini API-kulcs", L_PINN_GEMINI_MODELL: "Rögzített modell",
    h_model: "Üres = automatikusan az aktuális Flash modell.",
    g_ai: [
      "Nyisd meg az [aistudio.google.com/apikey](https://aistudio.google.com/apikey) oldalt, és jelentkezz be Google-fiókkal.",
      "Koppints a „Create API key” gombra. Ha a Google projektet kér, válaszd az előző lépés „pinn” projektjét, vagy hozz létre újat.",
      "Másold ki a kulcsot (általában `AIza` vagy `AQ.` kezdetű), illeszd be ide, és koppints az „Ellenőrzés” gombra.",
      "Jó tudni: az ingyenes változatban a Google a beküldött receptszövegeket szolgáltatásai fejlesztésére használhatja.",
    ],
    test_gemini_ok: "A kulcs érvényes ✓",
    test_gemini_invalid: "A Google elutasítja a kulcsot – másold ki újra.",
    test_gemini_blocked: "A kulcs le van tiltva a Gemini API-hoz. Hozz létre új kulcsot az AI Studióban.",
    test_gemini_network: "A Google nem érhető el a NAS-ról.",
    test_gemini_missing: "Kérjük, add meg a kulcsot.",

    t_location: "Helyzet (Család → élő helyzetek)",
    i_location: "Nem kötelező. A telefonok közvetlenül a pinn.-ben osztják meg a helyzetüket – ehhez itt nem kell semmit megadni. A „traccar” konténerre csak a SIM-kártyás GPS-nyomkövetőkhöz van szükség.",
    l_location: [
      "A helyzetmegosztás közvetlenül a pinn.-ben működik (Család → Helyzet). Hogy a küldés a pinn. bezárt állapotában is folytatódjon, telepítheted a „Traccar Client” alkalmazást – az közvetlenül a pinn.-nek küld.",
      "A pinn. később minden személynél megmutatja a szervercímet és az eszközazonosítót a Család → ⚙︎ Helyzet alatt.",
      "Útközben a telefonnak a VPN-t kell használnia az „Használat útközben” lépésből.",
      "A SIM-kártyás GPS-nyomkövetők (például a kutya nyakörvében) a mobilhálózaton küldenek – ehhez portátirányítás kell az útválasztón. A pinn. megmutatja az útmutatót, amikor hozzáadsz egy nyomkövetőt.",
    ],
    appTraccar: "A „Traccar Client” alkalmazás:",
    h_traccar: "Csak akkor töltsd ki, ha a Traccarban már magad hoztál létre fiókot. Üres = a pinn. maga hoz létre egyet.",
    L_PINN_TRACCAR_EMAIL: "Traccar e-mail", L_PINN_TRACCAR_PASSWORT: "Traccar jelszó",
    test_traccar_ok: "A Traccar fut ✓",
    test_traccar_unreachable: "A „traccar” konténer nem fut – telefonokhoz nincs rá szükség. Csak GPS-nyomkövetőkhöz: add hozzá a .env fájlhoz a COMPOSE_PROFILES=tracker sort.",

    t_ha: "Okosotthon: Home Assistant",
    i_ha: "Nem kötelező. Hol fut nálad a Home Assistant?",
    c_ha_none: "Nincs Home Assistant",
    c_ha_device: "Külön eszközön", c_ha_device_d: "például Raspberry Pi vagy Home Assistant Green.",
    c_ha_vm: "Virtuális gépként ezen a NAS-on", c_ha_vm_d: "Ilyenkor a pinn. egy kis hálózati kerülőutat épít – különben a NAS nem éri el a virtuális gépet.",
    haDeviceInfo: "Itt nem kell semmit megadni. Minden család a pinn.-ben állítja be a kapcsolatot a Beállítások → Okosotthon alatt.",
    L_HA_IP: "A Home Assistant IP-címe", L_HILFS_IP: "Szabad segédcím", L_NAS_NETZWERKKARTE: "A NAS hálózati kártyája",
    h_interface: "„auto” = a pinn. maga találja meg a hálózati kártyát.",
    g_ha: [
      "A Home Assistant IP-címe: a Home Assistantban „Settings” → „System” → „Network” – vagy keresd a FRITZ!Boxban a „homeassistant” eszközt a „Home Network” → „Network” alatt. Ott is jelöld be az „always assign the same IPv4 address” lehetőséget.",
      "Segédcím: az otthoni hálózatod egy címe, amelyet egyetlen eszköz sem használ, és amelyet az útválasztó soha nem oszt ki. A FRITZ!Boxban a „Home Network” → „Network” → „Network Settings” → „IPv4 settings” mutatja az útválasztó által kiosztott tartományt (például .20–.200). Válassz egy címet ezen a tartományon felül, például `{SUGGESTION}`.",
      "Koppints a „Tovább” gombra – a „ha-netz” konténer egy percen belül felépíti a kerülőutat. Az „Ellenőrzés” megmutatja, eléri-e a pinn. a Home Assistantot.",
      "Minden család később a pinn.-ben írja be a Home Assistant hozzáférési tokenjét a Beállítások → Okosotthon alatt.",
    ],
    haActive: "A kerülőút aktív a(z) {0} csatolón keresztül (segédcím: {1}) ✓", haWaiting: "A kerülőút a beállításokra vár.", haError: "A kerülőutat nem sikerült felépíteni (hálózati kártya: {0}).",
    test_homeassistant_ok: "A Home Assistant elérhető ✓",
    test_homeassistant_unreachable: "A Home Assistant (még) nem érhető el. A „Tovább” megérintése után várj legfeljebb egy percet, és ellenőrizd újra.",
    test_homeassistant_missing: "Kérjük, add meg a Home Assistant IP-címét.",

    t_apps: "Alkalmazások és eszközök",
    i_apps: "Szinte kész! Ezekre lesz szükségük a családtagoknak a telefonjukon:",
    a_home_t: "pinn. a kezdőképernyőn (mindenkinek)",
    a_home: [
      "iPhone/iPad: nyisd meg a(z) {ADDRESS} címet a Safariban → megosztás ikon (négyzet nyíllal) → „Hozzáadás a Főképernyőhöz” → „Hozzáadás”. Csak így működnek a push-értesítések (iOS 16.4 vagy újabb).",
      "Android: nyisd meg a(z) {ADDRESS} címet a Chrome-ban → ⋮ jobb felül → „Alkalmazás telepítése” vagy „Hozzáadás a kezdőképernyőhöz”.",
      "Mindig a https-címet használd – nem a :8090-es címet.",
    ],
    a_vpn: "Az útközbeni használathoz – beüzemelés, lásd az „Használat útközben” lépést:",
    a_traccar: "Csak a helykövetéshez:",
    a_icloud_t: "iCloud-naptár (iPhone)",
    a_icloud: "Minden család maga csatlakoztatja az iCloud-naptárát a pinn.-ben a Beállítások → Naptár alatt. Ehhez alkalmazásspecifikus jelszó kell: [account.apple.com](https://account.apple.com) → „Bejelentkezés és biztonság” → „Alkalmazásspecifikus jelszavak” → „+” → név: `pinn.` → a megjelenő jelszót (xxxx-xxxx-xxxx-xxxx) írd be a pinn.-be.",
    a_push_t: "Push-értesítések",
    a_push: "Mindenki maga kapcsolja be a pinn.-ben a Beállítások → Értesítések → „Bekapcsolás ezen az eszközön” alatt – iPhone-on csak a kezdőképernyős alkalmazásban.",

    t_summary: "Összefoglalás",
    i_summary: "Ellenőrizd az adatokat. A „Mentés és indítás” gombbal a pinn. mindent életbe léptet, és egyszer röviden újraindul (kb. 10–20 másodperc).",
    S_ADDRESS: "Cím", S_REBIND: "DNS-rebind-kivétel", S_REMOTE: "Útközben", S_AI: "MI", S_LOCATION: "Helyzet",
    L_PINN_PUSH_KONTAKT: "Elérhetőség a push-szolgáltatásokhoz",
    h_push: "Az Apple és a Google a push-értesítésekhez elérhetőségi címet (e-mailt) kér. Üres = a pinn. a saját címét használja.",
    L_PINN_CALDAV_HOSTS: "Engedélyezett CalDAV-szerverek",
    h_caldav: "Csak saját naptárszerverekhez (Baïkal, Radicale, Nextcloud …). A címeket szóközzel válaszd el, pl. dav.example.org. HTTPS nélkül csak otthoni hálózati címek http:// előtaggal, pl. http://192.168.1.20:5232. Üres = CalDAV kikapcsolva.",
    restart: "A pinn. újraindul …", restartOk: "újraindítva ✓", restartError: "A pinn. nem válaszol. Egy-két perc múlva töltsd újra az oldalt.",
    checkingHttps: "A HTTPS ellenőrzése …", checkingAll: "Minden ellenőrzése …",
    certificateTakes: "A védelmi tanúsítványt első alkalommal kérjük le – ez 1–2 percig tarthat …",
    httpsOk: "A(z) {0} elérhető ✓",
    httpsError: "A(z) {0} még nem válaszol. Szokásos okok: az útválasztó DNS-rebind-védelme (6. lépés), ez az eszköz nincs az otthoni hálózatban, vagy a tanúsítványnak egy kis idő kell. Próbáld újra később az „Ellenőrzés újra” gombbal.",
    httpsOff: "Nincs megadott HTTPS-cím (DuckDNS lépés).",
    t_finished: "Kész! 🎉",
    finishedText: "A pinn. beüzemelése megtörtént. Mostantól ezen a címen nyitod meg a pinn.-t, és ezt mented el minden telefonra (lásd „Alkalmazások és eszközök”). Ezután hozd létre az első családodat a családkezelésben.",
    checkAgain: "Ellenőrzés újra", toManagement: "A családkezeléshez",
  };

  T.uk = {
    title: "Конфігурація", loading: "Завантаження конфігурації …",
    next: "Далі", back: "Назад", skip: "Пропустити", later: "Пізніше", close: "Закрити",
    check: "Перевірити", checking: "Перевірка …", saving: "Збереження …", copy: "Копіювати", copied: "Скопійовано ✓",
    guide: "Покрокова інструкція", optional: "необов’язково", advanced: "Додатково", show: "Показати",
    savedSecret: "збережено: ••••{0}", leaveEmpty: "залиш порожнім = без змін", fromEnv: "Значення з .env або docker-compose.yaml",
    remove: "Видалити", willBeRemoved: "буде видалено під час збереження", removeQuestion: "Видалити це збережене значення?",
    step: "Крок {0} з {1}", fieldError: "Будь ласка, перевір «{0}».", error: "Не вийшло.", ok: "Усе гаразд ✓",
    networkError: "Немає зв’язку з pinn. – будь ласка, переконайся, що ти в домашній мережі.",
    folderMissing: "На NAS немає теки «konfig». Будь ласка, використай новий docker-compose.yaml і запусти скрипт pinn-setup.sh (або «docker compose up -d»). Без цієї теки конфігурація нічого не зможе зберегти.",
    folderReadOnly: "Тека «konfig» захищена від запису – будь ласка, ще раз запусти pinn-setup.sh.",
    serverMissing: "На сервері ще немає setupwizard.pb.js і pinn-setupwizard.js (pb_hooks).",
    detected: "Визначено за адресним рядком: {0}", yourAddress: "Твоя адреса pinn.:", ph_sub: "наприклад, rodyna-kovalenko",
    L_PORT: "Порт HTTPS", h_port: "Змінюй, лише якщо ти змінив(-ла) порт 8443 у docker-compose.yaml.",
    requiredInfo: "Обов’язкові лише кроки, що стосуються твоєї адреси. Усе інше можна пропустити й наздогнати будь-коли пізніше: Головний адміністратор → Конфігурація.",
    serverOk: "pinn. працює й може зберігати налаштування ✓",
    alreadyDone: "Конфігурацію вже завершено. Ти можеш усе перевірити й змінити – наприкінці застосуй через «Зберегти й запустити».",
    pleaseChoose: "Будь ласка, обери варіант (або «Пропустити»).",
    skipRequired: "Без цього кроку не працюватимуть HTTPS, push-сповіщення та застосунок на головному екрані. Усе одно пропустити?",
    requiredMissing: "Будь ласка, заповни поля – або натисни «Пропустити».",
    saveAndStart: "Зберегти й запустити", new: "нове", notSet: "не налаштовано", doneShort: "готово", open: "відкрито",
    setUp: "налаштовано", off: "вимк.",

    t_language: "Ласкаво просимо до pinn. 👋",
    i_language: "Обери мову конфігурації. Вона також використовуватиметься для pinn. на цьому пристрої – згодом кожен профіль зможе обрати власну мову.",

    t_start: "Що знадобиться",
    i_start: "Повна конфігурація pinn. займає приблизно 20–30 хвилин. Кожен крок зберігається, коли ти натискаєш «Далі», – тож можна зупинитися будь-коли й продовжити з того самого місця.",
    l_start: [
      "Доступ до роутера (для FRITZ!Box: пароль на нижній стороні пристрою або твій власний)",
      "цей пристрій у домашній мережі (Wi-Fi) – найпростіше з комп’ютера, але підійде й телефон",
      "обліковий запис Google, GitHub або Reddit для безкоштовного сервісу DuckDNS",
      "необов’язково: обліковий запис Google для календарів Android і ШІ",
    ],

    t_address: "Як ти хочеш відкривати pinn.?",
    i_address: "Для push-сповіщень, застосунку на головному екрані та Google pinn. потрібна адреса з https://.",
    c_dd: "Безкоштовна адреса через DuckDNS", c_dd_d: "Рекомендовано, якщо власної адреси ще немає. Наступні кроки все пояснять.",
    c_own: "У мене вже є власна адреса", c_own_d: "Із власним доменом і HTTPS, наприклад через Caddy, Nginx Proxy Manager, Traefik або Cloudflare. Тоді DuckDNS не потрібен.",
    h_own: "Точно так, як ти відкриваєш pinn. у браузері: з https:// і портом, якщо він потрібен.",
    ownError: "{0} не відповідає на цьому пристрої. Перевір, чи проксі переспрямовує на http://<NAS-IP>:8090 і чи дійсний сертифікат.",
    c_own_remote: "Не потрібно, моя адреса працює і поза домом",

    t_network: "Домашня мережа: адреса NAS",
    i_network: "pinn. має знати адресу твого NAS у домашній мережі. Щоб ця адреса ніколи не змінювалася, роутер закріплює її назавжди.",
    L_NAS_IP: "IP-адреса NAS",
    g_network: [
      "Подивись на адресний рядок браузера: якщо там щось на кшталт `http://192.168.178.20:8090`, то число перед двокрапкою – це вже IP-адреса NAS.",
      "Інакше зазирни у FRITZ!Box: відкрий у браузері [fritz.box](http://fritz.box) і увійди з паролем FRITZ!Box.",
      "Ліворуч відкрий «Home Network» → «Network» → вкладка «Network Connections».",
      "Знайди у списку свій NAS (зазвичай «UGREEN…» або «DXP…») і натисни праворуч на олівець (змінити).",
      "Запиши адресу IPv4 і познач «Always assign this network device the same IPv4 address» → «Apply».",
      "Інші роутери: шукай «Домашня мережа», «LAN» або «DHCP» – часто це називається «резервування адреси» або «статична IP-адреса». У застосунку UGREEN адресу можна знайти в розділі Панель керування → Мережа.",
    ],

    t_duckdns: "Твоя адреса з HTTPS (DuckDNS)",
    i_duckdns: "DuckDNS – безкоштовний сервіс, який дає pinn. постійну адресу разом із сертифікатом безпеки. pinn. потрібна вона для push-сповіщень, застосунку на головному екрані та входу через Google. Пересилання портів не потрібне – ззовні pinn. залишається невидимим.",
    L_DUCKDNS_SUBDOMAIN: "Піддомен (будь-яка назва)", L_DUCKDNS_TOKEN: "Токен DuckDNS", L_PINN_ADRESSE: "Адреса pinn.",
    g_duckdns: [
      "Відкрий [duckdns.org](https://www.duckdns.org).",
      "Увійди праворуч угорі через один із запропонованих облікових записів (наприклад, Google, GitHub або Reddit) – власного пароля у DuckDNS немає.",
      "Введи назву в поле «sub domain», наприклад `rodyna-kovalenko` (лише латинські малі літери, цифри та дефіси), і натисни «add domain». Якщо назва зайнята, спробуй іншу.",
      "Угорі сторінки ти побачиш свій «token» – довгий рядок із дефісами. Виділи й скопіюй його.",
      "Встав сюди піддомен і токен та натисни «Перевірити». pinn. сам повідомляє DuckDNS адресу твого NAS – поле «current ip» на сайті змінювати не потрібно.",
      "Токен – як пароль: нікому його не передавай. Якщо це все ж сталося: натисни на duckdns.org «recreate token» і введи тут новий токен.",
    ],
    test_duckdns_ok: "DuckDNS прийняв адресу ✓ – {0} тепер вказує на твій NAS ({1}).",
    test_duckdns_rejected: "DuckDNS відмовив. Будь ласка, перевір піддомен і токен – піддомен має існувати у твоєму обліковому записі DuckDNS.",
    test_duckdns_network: "duckdns.org недоступний з NAS. Чи є в NAS доступ до інтернету?",
    test_duckdns_missing: "Будь ласка, введи піддомен і токен.",
    test_duckdns_invalid: "Піддомен або токен виглядають неправильно.",
    test_duckdns_ip_missing: "Будь ласка, спершу введи IP-адресу NAS на кроці «Домашня мережа».",

    t_rebind: "Роутер: захист від DNS rebind",
    i_rebind: "Твоя адреса pinn. вказує на пристрій у домашній мережі. Багато роутерів – зокрема FRITZ!Box – блокують це для захисту. Тоді pinn. не відкриється за цією адресою. Допомагає виняток саме для цієї адреси:",
    g_rebind: [
      "Відкрий [fritz.box](http://fritz.box) і увійди.",
      "«Home Network» → «Network» → вкладка «Network Settings».",
      "Прокрути на самий низ і розгорни «additional settings».",
      "У розділі «DNS Rebind Protection» у полі «Host name exceptions» введи цей рядок: `{SUB}.duckdns.org`",
      "Натисни «Apply» і – якщо FRITZ!Box попросить – підтвердь на пристрої.",
      "Інші роутери: знайди в налаштуваннях «DNS rebind» і внеси ту саму адресу як виняток. Якщо такого налаштування немає, зазвичай нічого робити не потрібно.",
    ],
    rebindDone: "Готово – виняток додано",

    t_remote: "Поза домом (VPN)",
    i_remote: "pinn. навмисно не відкритий в інтернет. Поза домом телефон безпечно підключається до дому через VPN – так, ніби ти у своїй мережі Wi-Fi. Як ти хочеш це зробити?",
    c_wg: "FRITZ!Box з WireGuard", c_wg_d: "Рекомендовано, якщо в тебе FRITZ!Box із FRITZ!OS 7.50 або новішою. Безкоштовно, додатковий обліковий запис не потрібен.",
    c_ts: "Tailscale", c_ts_d: "Для інших роутерів – або якщо WireGuard не працює (наприклад, у разі підключення DS-Lite). Потрібен безкоштовний обліковий запис на tailscale.com.",
    c_none: "Лише вдома", c_none_d: "Користуватися pinn. лише в домашній мережі Wi-Fi. Можна додати будь-коли.",
    L_TS_AUTHKEY: "Ключ Tailscale (auth key)",
    g_wireguard: [
      "Відкрий [fritz.box](http://fritz.box) і увійди. У розділі «System» → «Update» має бути вказано FRITZ!OS 7.50 або новішу (якщо ні – онови там).",
      "«Internet» → «Permit Access» → вкладка «VPN (WireGuard)» → «Add connection».",
      "Обери «Simplified setup (recommended)» → «Next». На запитання, чи потрібно підключити окремий пристрій, відповідай «Yes».",
      "Введи назву телефону (наприклад, `Телефон Анни`) → «Finish». Якщо FRITZ!Box просить підтвердження: натисни кнопку на пристрої або підтвердь на телефоні.",
      "Якщо FRITZ!Box просить обліковий запис MyFRITZ!: створи його безкоштовно – так телефон знайде твій роутер поза домом.",
      "З’явиться QR-код. Встанови на телефон застосунок «WireGuard»: [iPhone](https://apps.apple.com/app/wireguard/id1441195209) · [Android](https://play.google.com/store/apps/details?id=com.wireguard.android).",
      "У застосунку WireGuard натисни «+» → «Scan from QR code» (iPhone: «Create from QR code») → скануй код на екрані → дай назву → дозволь додати конфігурацію VPN.",
      "Перевірка: вимкни на телефоні Wi-Fi, увімкни WireGuard і відкрий {ADDRESS}.",
      "Повтори кроки починаючи з «Add connection» для кожного іншого телефона – кожному пристрою своє підключення.",
    ],
    wgOnlyPinnTitle: "Дозволити лише pinn. (наприклад, для родичів)",
    wgOnlyPinn: "Якщо пристрій через VPN має бачити лише pinn., а не всю домашню мережу: у застосунку WireGuard натисни на підключення → «Edit» → у «Allowed IPs» заміни все на `{NAS_IP}/32, {ROUTER_IP}/32` → «Save». Друга адреса – це роутер (для розпізнавання імен). Зауваж: обмеження діє на цьому пристрої.",
    wgDsLite: "Поза домом не працює? У деяких підключень (DS-Lite, часто в кабельних і оптоволоконних) немає власної адреси IPv4 – тоді WireGuard працює, лише якщо в телефона поза домом є IPv6. У такому разі скористайся Tailscale.",
    g_tailscale: [
      "Відкрий [login.tailscale.com](https://login.tailscale.com/start) і створи безкоштовний обліковий запис (наприклад, вхід через Google, Microsoft або Apple).",
      "У консолі адміністратора угорі «Settings» → ліворуч «Keys» → «Generate auth key…».",
      "Залиш налаштування за замовчуванням → «Generate key» → скопіюй ключ (починається з `tskey-auth-`) і встав його вище.",
      "Натисни «Далі». Контейнер «tailscale» на NAS увійде з ним протягом хвилини.",
      "Знову в консолі Tailscale: вкладка «Machines» → у пристрою «pinn» натисни «…» → «Edit route settings…» → познач `{NAS_IP}/32` → «Save».",
      "Там само в «pinn» у «…» обери «Disable key expiry» – інакше NAS доведеться входити заново кожні 180 днів.",
      "Встанови застосунок «Tailscale» на кожен телефон ([iPhone](https://apps.apple.com/app/tailscale/id1470499037) · [Android](https://play.google.com/store/apps/details?id=com.tailscale.ipn)) і увійди з тим самим обліковим записом. Родичів запроси в консолі в розділі «Users».",
      "Перевірка: вимкни на телефоні Wi-Fi, підключи Tailscale і відкрий {ADDRESS}.",
    ],
    noRemote: "Нічого страшного – pinn. тоді працює у твоїй домашній мережі Wi-Fi. Віддалений доступ можна додати будь-коли: Головний адміністратор → Конфігурація.",

    t_google: "Google: календарі та контакти Android",
    i_google: "Необов’язково. Потрібно, якщо ти хочеш бачити в pinn. календарі Google (Android) або дні народження з контактів Google. Налаштовується один раз для всього сервера – потім кожен входить у pinn. зі своїм обліковим записом Google. Для iPhone/iCloud тут нічого робити не треба.",
    googleNeedsHttps: "Для Google потрібна адреса HTTPS із кроку «DuckDNS».",
    L_REDIRECT: "URI перенаправлення (для Google Cloud Console)",
    L_PINN_GOOGLE_CLIENT_ID: "Client ID", L_PINN_GOOGLE_CLIENT_SECRET: "Client secret",
    g_google: [
      "Відкрий [console.cloud.google.com](https://console.cloud.google.com) і увійди з обліковим записом Google (під час першого разу прийми умови використання).",
      "Натисни вибір проєкту вгорі → «Новий проєкт» → назва `pinn` → «Створити». Потім вгорі обери проєкт «pinn».",
      "Увімкни три API – відкрий кожен і натисни «Увімкнути»: [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) · [CalDAV API](https://console.cloud.google.com/apis/library/caldav.googleapis.com) · [People API](https://console.cloud.google.com/apis/library/people.googleapis.com).",
      "Відкрий [Google Auth Platform](https://console.cloud.google.com/auth/overview) → «Почати»: назва застосунку `pinn.`, адреса підтримки = твоя адреса → аудиторія «Зовнішня» → контактна адреса → погодься → «Створити».",
      "Ліворуч «Аудиторія» → «Опублікувати застосунок» → підтверди. Важливо: у статусі «Тестування» кожне підключення Google спливає через 7 днів.",
      "Ліворуч «Клієнти» → «Створити клієнт» → тип застосунку «Вебзастосунок», назва `pinn.`.",
      "У «Авторизовані URI перенаправлення» → «Додати URI» і встав точно цю адресу: `{REDIRECT}` → «Створити».",
      "Скопіюй ідентифікатор клієнта й секрет клієнта, встав їх сюди та натисни «Перевірити». (Google показує секрет лише один раз – інакше скористайся «Додати секрет» у клієнта.)",
      "Під час пізнішого підключення Google покаже «Google не перевірила цей застосунок». Для твого приватного застосунку це нормально: «Додатково» → «Перейти до pinn.».",
    ],
    test_google_ok: "Google знає цього клієнта ✓",
    test_google_uri: "Client ID і секрет правильні, але в клієнті бракує URI перенаправлення: {0}",
    test_google_invalid: "Google не розпізнає цей Client ID або секрет – будь ласка, скопіюй їх ще раз.",
    test_google_network: "Google недоступний з NAS.",
    test_google_missing: "Будь ласка, введи Client ID і Client secret.",

    t_ai: "ШІ для рецептів (Google Gemini)",
    i_ai: "Необов’язково. ШІ набагато краще зчитує рецепти з тексту, фото, PDF і посилань та знаходить твій календар вивезення сміття. Ключ безкоштовний і залишається на NAS – застосунки ніколи не звертаються до Google напряму.",
    L_PINN_GEMINI_KEY: "Ключ API Gemini", L_PINN_GEMINI_MODELL: "Фіксована модель",
    h_model: "Порожньо = автоматично актуальна модель Flash.",
    g_ai: [
      "Відкрий [aistudio.google.com/apikey](https://aistudio.google.com/apikey) і увійди з обліковим записом Google.",
      "Натисни «Створити ключ API». Якщо Google запитає проєкт, обери проєкт «pinn» з попереднього кроку або створи новий.",
      "Скопіюй ключ (зазвичай починається з `AIza` або `AQ.`), встав його сюди та натисни «Перевірити».",
      "Корисно знати: на безкоштовному тарифі Google може використовувати надіслані тексти рецептів для вдосконалення своїх сервісів.",
    ],
    test_gemini_ok: "Ключ дійсний ✓",
    test_gemini_invalid: "Google відхиляє ключ – будь ласка, скопіюй його ще раз.",
    test_gemini_blocked: "Ключ заблоковано для API Gemini. Будь ласка, створи новий ключ в AI Studio.",
    test_gemini_network: "Google недоступний з NAS.",
    test_gemini_missing: "Будь ласка, введи ключ.",

    t_location: "Місцезнаходження (Сім’я → геопозиція наживо)",
    i_location: "Необов’язково. Телефони діляться місцезнаходженням безпосередньо в pinn. – тут нічого вводити не треба. Контейнер «traccar» потрібен лише для GPS-трекерів із SIM-карткою.",
    l_location: [
      "Передавання місцезнаходження працює безпосередньо в pinn. (Сім’я → Місцезнаходження). Щоб воно передавалося й тоді, коли pinn. закрито, встанови застосунок «Traccar Client» – він надсилає дані прямо в pinn.",
      "Згодом pinn. покаже адресу сервера та ID пристрою для кожної людини в розділі Сім’я → ⚙︎ Місцезнаходження.",
      "Поза домом телефону потрібен VPN із кроку «Поза домом».",
      "GPS-трекери із SIM-карткою (наприклад, на нашийнику собаки) передають дані з мобільної мережі – для цього потрібне пересилання портів на роутері. pinn. покаже інструкцію, коли ти додаси трекер.",
    ],
    appTraccar: "Застосунок «Traccar Client»:",
    h_traccar: "Заповнюй лише тоді, коли ти вже сам(-а) створив(-ла) обліковий запис у Traccar. Порожньо = pinn. створить його сам.",
    L_PINN_TRACCAR_EMAIL: "Е-пошта Traccar", L_PINN_TRACCAR_PASSWORT: "Пароль Traccar",
    test_traccar_ok: "Traccar працює ✓",
    test_traccar_unreachable: "Контейнер «traccar» не запущено – для телефонів він не потрібен. Лише для GPS-трекерів: додай COMPOSE_PROFILES=tracker у файл .env.",

    t_ha: "Розумний дім: Home Assistant",
    i_ha: "Необов’язково. Де працює твій Home Assistant?",
    c_ha_none: "Немає Home Assistant",
    c_ha_device: "На окремому пристрої", c_ha_device_d: "наприклад, Raspberry Pi або Home Assistant Green.",
    c_ha_vm: "Як віртуальна машина на цьому NAS", c_ha_vm_d: "Тоді pinn. налаштує невеликий мережевий обхід – інакше NAS не зможе дістатися до віртуальної машини.",
    haDeviceInfo: "Тут нічого вводити не треба. Кожна сім’я налаштовує підключення в pinn. у розділі Налаштування → Розумний дім.",
    L_HA_IP: "IP-адреса Home Assistant", L_HILFS_IP: "Вільна допоміжна адреса", L_NAS_NETZWERKKARTE: "Мережевий інтерфейс NAS",
    h_interface: "«auto» = pinn. сам визначає мережевий інтерфейс.",
    g_ha: [
      "IP Home Assistant: у Home Assistant «Налаштування» → «Система» → «Мережа» – або знайди пристрій «homeassistant» у FRITZ!Box у «Home Network» → «Network». Там само познач «always assign the same IPv4 address».",
      "Допоміжна адреса: адреса у твоїй домашній мережі, яку не використовує жоден пристрій і яку роутер ніколи не видає. У FRITZ!Box «Home Network» → «Network» → «Network Settings» → «IPv4 settings» показує діапазон, який видає роутер (наприклад, від .20 до .200). Обери адресу вище нього, наприклад `{SUGGESTION}`.",
      "Натисни «Далі» – контейнер «ha-netz» налаштує обхід протягом хвилини. «Перевірити» покаже, чи може pinn. дістатися до Home Assistant.",
      "Токен доступу до Home Assistant кожна сім’я вводить пізніше в pinn. у розділі Налаштування → Розумний дім.",
    ],
    haActive: "Обхід активний через {0} (допоміжна адреса {1}) ✓", haWaiting: "Обхід чекає на налаштування.", haError: "Не вдалося налаштувати обхід (мережевий інтерфейс: {0}).",
    test_homeassistant_ok: "Home Assistant доступний ✓",
    test_homeassistant_unreachable: "Home Assistant (поки що) недоступний. Після «Далі» зачекай до хвилини й перевір ще раз.",
    test_homeassistant_missing: "Будь ласка, введи IP-адресу Home Assistant.",

    t_apps: "Застосунки та пристрої",
    i_apps: "Майже готово! Ось що потрібно членам сім’ї на їхніх телефонах:",
    a_home_t: "pinn. на головному екрані (для всіх)",
    a_home: [
      "iPhone/iPad: відкрий {ADDRESS} у Safari → значок «Поділитися» (квадрат зі стрілкою) → «На початковий екран» → «Додати». Лише так працюють push-сповіщення (iOS 16.4 або новіша).",
      "Android: відкрий {ADDRESS} у Chrome → ⋮ праворуч угорі → «Установити застосунок» або «Додати на головний екран».",
      "Завжди використовуй адресу https – а не адресу з :8090.",
    ],
    a_vpn: "Для використання поза домом – налаштування дивись на кроці «Поза домом»:",
    a_traccar: "Лише для відстеження місцезнаходження:",
    a_icloud_t: "Календар iCloud (iPhone)",
    a_icloud: "Кожна сім’я сама підключає свій календар iCloud в pinn. у розділі Налаштування → Календар. Для цього потрібен пароль для програм: [account.apple.com](https://account.apple.com) → «Вхід і безпека» → «Паролі для програм» → «+» → назва `pinn.` → введи показаний пароль (xxxx-xxxx-xxxx-xxxx) в pinn.",
    a_push_t: "Push-сповіщення",
    a_push: "Кожен вмикає їх в pinn. у розділі Налаштування → Сповіщення → «Активувати на цьому пристрої» – на iPhone лише в застосунку з головного екрана.",

    t_summary: "Підсумок",
    i_summary: "Перевір подробиці. Після «Зберегти й запустити» pinn. застосує все й коротко перезапуститься один раз (приблизно 10–20 секунд).",
    S_ADDRESS: "Адреса", S_REBIND: "Виняток DNS rebind", S_REMOTE: "Поза домом", S_AI: "ШІ", S_LOCATION: "Місцезнаходження",
    L_PINN_PUSH_KONTAKT: "Контакт для push-сервісів",
    h_push: "Apple і Google вимагають контактну адресу (е-пошту) для push-сповіщень. Порожньо = pinn. використовує власну адресу.",
    L_PINN_CALDAV_HOSTS: "Дозволені сервери CalDAV",
    h_caldav: "Лише для власних серверів календаря (Baïkal, Radicale, Nextcloud …). Адреси розділяй пробілами, наприклад dav.example.org. Без HTTPS — лише адреси домашньої мережі з http:// на початку, наприклад http://192.168.1.20:5232. Порожньо = CalDAV вимкнено.",
    restart: "pinn. перезапускається …", restartOk: "перезапущено ✓", restartError: "pinn. не відповідає. Будь ласка, перезавантаж сторінку за хвилину-дві.",
    checkingHttps: "Перевірка HTTPS …", checkingAll: "Перевірка всього …",
    certificateTakes: "Сертифікат безпеки завантажується вперше – це може тривати 1–2 хвилини …",
    httpsOk: "{0} доступний ✓",
    httpsError: "{0} ще не відповідає. Типові причини: захист від DNS rebind у роутері (крок 6), цей пристрій не в домашній мережі або сертифікату потрібно трохи більше часу. Перевір пізніше через «Перевірити ще раз».",
    httpsOff: "Адресу HTTPS не налаштовано (крок DuckDNS).",
    t_finished: "Готово! 🎉",
    finishedText: "pinn. налаштовано. Відтепер відкривай pinn. за цією адресою й збережи її на всіх телефонах (див. «Застосунки та пристрої»). Далі створи свою першу сім’ю в керуванні сім’ями.",
    checkAgain: "Перевірити ще раз", toManagement: "До керування сім’ями",
  };

  // Steps for DuckDNS only (home network, DuckDNS, DNS rebind) are left out with an address of one's own (since 2.1.0,
  // e.g. an existing reverse proxy): refreshSteps(). They all come after the choice, so the current step keeps its number.
  var ALL_STEPS = [
    { id: 'language' },
    { id: 'start' },
    { id: 'address', keys: ['PINN_ADRESSE'], required: true },
    { id: 'network', duck: true, keys: ['NAS_IP'], required: true },
    { id: 'duckdns', duck: true, keys: ['DUCKDNS_SUBDOMAIN', 'DUCKDNS_TOKEN', 'PINN_ADRESSE'], required: true },
    { id: 'rebind', duck: true },
    { id: 'remote', keys: ['TS_AUTHKEY', 'NAS_IP'] },
    { id: 'google', keys: ['PINN_GOOGLE_CLIENT_ID', 'PINN_GOOGLE_CLIENT_SECRET'], optional: true },
    { id: 'ai', keys: ['PINN_GEMINI_KEY', 'PINN_GEMINI_MODELL'], optional: true },
    { id: 'location', keys: ['PINN_TRACCAR_EMAIL', 'PINN_TRACCAR_PASSWORT'], optional: true },
    { id: 'homeassistant', keys: ['HA_IP', 'HILFS_IP', 'NAS_NETZWERKKARTE'], optional: true },
    { id: 'apps' },
    { id: 'done', keys: ['PINN_PUSH_KONTAKT', 'PINN_CALDAV_HOSTS'] },
  ];
  var STEPS = ALL_STEPS;
  var SECRET = { DUCKDNS_TOKEN: 1, PINN_GOOGLE_CLIENT_SECRET: 1, PINN_GEMINI_KEY: 1, PINN_TRACCAR_PASSWORT: 1, TS_AUTHKEY: 1 };
  var LS_STEP = 'pinn.setup.step';
  var SS_LATER = 'pinn.setup.later';

  var S = {
    lang: 'de', step: 0, maxStep: 0, status: null, meta: {}, clear: {}, tests: {},
    busy: false, opts: {}, root: null, done: false, msg: null, port: '8443',
  };

  /* ---------- Helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(s, args) {
    return String(s).replace(/\{(\d+)\}/g, function (m, i) { return args[i] != null ? args[i] : m; });
  }
  function t(key) {
    var args = Array.prototype.slice.call(arguments, 1);
    var d = T[S.lang] || T.de;
    var s = d[key];
    if (s == null) s = T.de[key];
    if (s == null) return key;
    return fmt(s, args);
  }
  function list(key) {
    var d = T[S.lang] || T.de;
    var a = d[key] || T.de[key] || [];
    return Array.isArray(a) ? a : [a];
  }
  function fieldValue(key) {
    var f = S.status && S.status.fields && S.status.fields[key];
    return f || {};
  }
  function inputVal(key) {
    var el = S.root && S.root.querySelector('[data-key="' + key + '"]');
    return el ? String(el.value || '').trim() : null;
  }
  // current (possibly just typed) value of a normal field
  function cur(key) {
    var v = inputVal(key);
    if (v !== null) return v;
    if (S.draft && Object.prototype.hasOwnProperty.call(S.draft, key)) return S.draft[key];
    return fieldValue(key).value || '';
  }
  // Address of one's own: "https://" in front, nothing behind the host (and port)
  function ownAddress() { return S.meta.address === 'own'; }
  function cleanAddress(v) {
    var m = /^(?:https?:\/\/)?([^\/\s]+)/i.exec(String(v || '').trim());
    return m ? 'https://' + m[1].toLowerCase() : '';
  }
  function refreshSteps() {
    STEPS = ALL_STEPS.filter(function (s) { return !(s.duck && ownAddress()); });
    S.maxStep = Math.min(S.maxStep, STEPS.length - 1);
  }
  // This page already runs over HTTPS (a proxy in front of pinn.): its address
  function httpsOrigin() { return location.protocol === 'https:' ? location.origin : ''; }
  function hostIp() {
    var h = location.hostname || '';
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(h) ? h : '';
  }
  function nasIp() { return cur('NAS_IP') || hostIp(); }
  function routerIp() {
    var ip = nasIp();
    return ip ? ip.replace(/\.\d+$/, '.1') : '192.168.178.1';
  }
  function helperSuggestion() {
    var ip = nasIp();
    return ip ? ip.replace(/\.\d+$/, '.250') : '192.168.178.250';
  }
  function sub() {
    var v = cur('DUCKDNS_SUBDOMAIN').toLowerCase().replace(/^https?:\/\//, '').replace(/\.duckdns\.org.*$/, '').replace(/[\/:].*$/, '');
    return v;
  }
  function portOff(adr) {
    var m = /:(\d{2,5})$/.exec(String(adr || ''));
    return m ? m[1] : '';
  }
  function address() {
    if (ownAddress()) return cleanAddress(cur('PINN_ADRESSE'));
    var s = sub();
    if (s) return 'https://' + s + '.duckdns.org' + (S.port && S.port !== '443' ? ':' + S.port : '');
    return fieldValue('PINN_ADRESSE').value || '';
  }
  function redirectUri() {
    var a = address();
    return (a || 'https://…') + '/api/pinn/google/callback';
  }
  function ctx() {
    var s = sub();
    return {
      NAS_IP: nasIp() || '192.168.178.x',
      ROUTER_IP: routerIp(),
      SUB: s || 'name',
      ADDRESS: address() || 'https://name.duckdns.org:8443',
      REDIRECT: redirectUri(),
      SUGGESTION: helperSuggestion(),
    };
  }
  // Text with placeholders {NAS_IP}, links [Text](https://…) and code `…` (tap = copy)
  function rich(s) {
    var c = ctx();
    var out = esc(s);
    out = out.replace(/\{([A-Z_]+)\}/g, function (m, k) { return c[k] != null ? esc(c[k]) : m; });
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    out = out.replace(/`([^`]+)`/g, function (m, code) {
      return '<span class="ps-code" data-copy="' + code + '" title="' + esc(t('copy')) + '">' + code + '</span>';
    });
    return out;
  }
  function ol(key) {
    return '<ol class="ps-ol">' + list(key).map(function (s) { return '<li>' + rich(s) + '</li>'; }).join('') + '</ol>';
  }
  function guide(key, open) {
    return '<details class="ps-guide"' + (open ? ' open' : '') + '><summary>' + esc(t('guide')) + '</summary>' + ol(key) + '</details>';
  }
  function msg(kind, html) {
    return '<div class="ps-msg ' + kind + '">' + html + '</div>';
  }
  function copyBox(value) {
    return '<div class="ps-copybox"><span class="ps-copyval">' + esc(value) + '</span>' +
      '<button type="button" class="ps-btn2 ps-small" data-copy="' + esc(value) + '">' + esc(t('copy')) + '</button></div>';
  }
  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = t('copied');
      setTimeout(function () { btn.textContent = old; }, 1400);
    };
    try {
      if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); }); return; }
    } catch (e) { /* continue */ }
    fallbackCopy(text); done();
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    } catch (e) { /* ignore */ }
  }

  /* ---------- Server ---------- */
  function api(url, opts) {
    var f = S.opts.apiFetch || window.fetch.bind(window);
    return f(url, opts || {}).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) {
          var e = new Error(body.error || ('HTTP ' + res.status));
          e.code = body.code || ''; e.field = body.field || '';
          throw e;
        }
        return body;
      });
    }, function () {
      var e = new Error(t('networkError')); e.code = 'network'; throw e;
    });
  }
  function post(url, payload) {
    return api(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}) });
  }
  function loadStatus() {
    return api('/api/pinn/setup', { cache: 'no-store' }).then(function (st) {
      S.status = st;
      S.meta = Object.assign({}, st.meta || {}, S.meta);
      if (!S.meta.homeAssistant && fieldValue('HA_IP').value) S.meta.homeAssistant = 'vm';
      if (!S.meta.remoteAccess && fieldValue('TS_AUTHKEY').isSet) S.meta.remoteAccess = 'tailscale';
      if (!S.meta.address) {
        var a = fieldValue('PINN_ADRESSE').value || httpsOrigin();
        if (fieldValue('DUCKDNS_SUBDOMAIN').value || fieldValue('DUCKDNS_TOKEN').isSet || /\.duckdns\.org(:\d+)?$/i.test(a)) S.meta.address = 'duckdns';
        else if (a) S.meta.address = 'own';
      }
      refreshSteps();
      var p = portOff(fieldValue('PINN_ADRESSE').value);
      if (p) S.port = p; else S.port = st.portDefault || '8443';
      return st;
    });
  }

  /* ---------- Collect the values of the current step ---------- */
  function collect(step) {
    var values = {};
    (step.keys || []).forEach(function (k) {
      var v = inputVal(k);
      if (SECRET[k]) {
        if (S.clear[k]) values[k] = '';
        else if (v) values[k] = v;
        else values[k] = null; // unchanged
      } else if (v !== null) {
        values[k] = v;
      }
    });
    if (step.id === 'address') {
      values = ownAddress() ? { PINN_ADRESSE: cleanAddress(inputVal('PINN_ADRESSE')) } : {};
    }
    if (step.id === 'duckdns') {
      var p = S.root.querySelector('#ps_port');
      if (p) S.port = String(p.value || '').replace(/\D/g, '') || '8443';
      values.PINN_ADRESSE = address();
    }
    if (step.id === 'remote' && S.meta.remoteAccess !== 'tailscale') {
      if (fieldValue('TS_AUTHKEY').isSet) values.TS_AUTHKEY = '';
      else delete values.TS_AUTHKEY;
    }
    if (step.id === 'homeassistant' && S.meta.homeAssistant !== 'vm') {
      values = {};
      if (fieldValue('HA_IP').value) values.HA_IP = '';
    }
    return values;
  }
  function metaFor(step) {
    // details of the set-up (English keys and choices since 2.0.0, stage F2c)
    var m = { language: S.lang };
    if (step.id === 'address') m.address = S.meta.address || '';
    if (step.id === 'rebind') m.rebind = S.meta.rebind || '';
    if (step.id === 'remote') m.remoteAccess = S.meta.remoteAccess || '';
    if (step.id === 'homeassistant') m.homeAssistant = S.meta.homeAssistant || '';
    return m;
  }
  function requiredMissing(step, values) {
    if (step.id === 'address') return ownAddress() && !values.PINN_ADRESSE;
    if (step.id === 'network') return !values.NAS_IP;
    if (step.id === 'duckdns') {
      return !values.DUCKDNS_SUBDOMAIN || !(values.DUCKDNS_TOKEN || (fieldValue('DUCKDNS_TOKEN').isSet && !S.clear.DUCKDNS_TOKEN));
    }
    return false;
  }
  function markErr(key) {
    if (!S.root) return;
    S.root.querySelectorAll('.ps-inwrap.err').forEach(function (el) { el.classList.remove('err'); });
    var el = key && S.root.querySelector('[data-key="' + key + '"]');
    if (el && el.parentNode) { el.parentNode.classList.add('err'); try { el.focus(); } catch (e) { /* ignore */ } }
  }
  function errText(e) {
    if (e.code === 'invalid' && e.field) return t('fieldError', t('L_' + e.field));
    if (e.code === 'folder_missing') return t('folderMissing');
    if (e.code === 'network') return t('networkError');
    return e.message || t('error');
  }

  /* ---------- Fields ---------- */
  function field(key, o) {
    o = o || {};
    var f = fieldValue(key);
    var secret = !!SECRET[key];
    var val = '';
    if (!secret) {
      if (S.draft && Object.prototype.hasOwnProperty.call(S.draft, key)) val = S.draft[key];
      else val = f.value || o.vorschlag || '';
    }
    var ph = o.ph || '';
    if (secret && f.isSet && !S.clear[key]) ph = t('savedSecret', f.end);
    var h = '<label class="ps-label" for="ps_' + key + '">' + esc(t('L_' + key)) +
      (o.optional ? ' <span class="ps-opt">· ' + esc(t('optional')) + '</span>' : '') + '</label>';
    h += '<div class="ps-inwrap">' +
      '<input id="ps_' + key + '" data-key="' + key + '" class="ps-input" type="' + (secret ? 'password' : 'text') + '"' +
      ' autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"' +
      (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') +
      ' value="' + esc(val) + '" placeholder="' + esc(ph) + '">' +
      (o.suffix ? '<span class="ps-suffix">' + esc(o.suffix) + '</span>' : '') +
      (secret ? '<button type="button" class="ps-eye" data-eye="' + key + '" aria-label="' + esc(t('show')) + '">👁</button>' : '') +
      '</div>';
    var hints = [];
    if (f.source === 'env') hints.push(esc(t('fromEnv')));
    if (secret && f.isSet && !S.clear[key]) hints.push(esc(t('leaveEmpty')) + ' · <button type="button" class="ps-link" data-clear="' + key + '">' + esc(t('remove')) + '</button>');
    if (secret && S.clear[key]) hints.push(esc(t('willBeRemoved')));
    if (o.hint) hints.push(o.hint);
    if (hints.length) h += '<p class="ps-hint">' + hints.join(' · ') + '</p>';
    return h;
  }
  function testBtn(kind) {
    var r = S.tests[kind];
    var h = '<div class="ps-testrow"><button type="button" class="ps-btn2" data-test="' + kind + '">' +
      esc(r === 'running' ? t('checking') : t('check')) + '</button></div>';
    if (r && r !== 'running') h += testMsg(kind, r);
    return h;
  }
  function testMsg(kind, r) {
    var key = 'test_' + kind + '_' + (r.code || 'network');
    var text = t(key, r.address || r.redirect || '', r.ip || '');
    if (text === key) text = r.ok ? t('ok') : t('error');
    if (r.details && !r.ok && r.code === 'network') text += ' <span class="ps-dim">(' + esc(r.details) + ')</span>';
    return msg(r.ok ? 'ok' : 'err', text);
  }
  function choice(group, value, title, desc) {
    var on = S.meta[group] === value;
    return '<button type="button" class="ps-choice' + (on ? ' on' : '') + '" data-choice="' + group + '" data-value="' + value + '">' +
      '<span class="ps-radio">' + (on ? '●' : '○') + '</span><span><b>' + esc(title) + '</b>' +
      (desc ? '<br><span class="ps-dim">' + rich(desc) + '</span>' : '') + '</span></button>';
  }
  function storeLinks(key) {
    var L = {
      wireguard: ['https://apps.apple.com/app/wireguard/id1441195209', 'https://play.google.com/store/apps/details?id=com.wireguard.android'],
      tailscale: ['https://apps.apple.com/app/tailscale/id1470499037', 'https://play.google.com/store/apps/details?id=com.tailscale.ipn'],
      traccar: ['https://apps.apple.com/app/traccar-client/id843156974', 'https://play.google.com/store/apps/details?id=org.traccar.client'],
    }[key];
    return '<span class="ps-stores"><a href="' + L[0] + '" target="_blank" rel="noopener">iPhone</a> · <a href="' + L[1] + '" target="_blank" rel="noopener">Android</a></span>';
  }

  /* ---------- Steps ---------- */
  var R = {};
  R.language = function () {
    var langs = (window.PINN_LANGUAGES || []).slice();
    var order = { de: 0, en: 1, fr: 2, es: 3, it: 4, pt: 5, zh: 6, ja: 7, ko: 8, ru: 9, nl: 10, tr: 11, pl: 12, uk: 13, cs: 14, sv: 15, da: 16, nb: 17, fi: 18, hu: 19 };
    // Hidden languages only if they are enabled on this device for testing (PINN_I18N.find)
    var I = window.PINN_I18N;
    langs = langs.filter(function (l) { return order[l.code] != null && (!l.hidden || (I && I.find && I.find(l.code))); })
      .sort(function (a, b) { return order[a.code] - order[b.code]; });
    var h = '<h2 class="ps-h">' + esc(t('t_language')) + '</h2><p class="ps-p">' + esc(t('i_language')) + '</p><div class="ps-langs">';
    langs.forEach(function (l) {
      h += '<button type="button" class="ps-lang' + (S.lang === l.code ? ' on' : '') + '" data-lang="' + l.code + '">' + (l.flag || '') + '<span>' + esc(l.name) + '</span></button>';
    });
    return h + '</div>';
  };
  R.start = function () {
    var st = S.status || {};
    var h = '<h2 class="ps-h">' + esc(t('t_start')) + '</h2><p class="ps-p">' + esc(t('i_start')) + '</p>';
    h += '<ul class="ps-ul">' + list('l_start').map(function (s) { return '<li>' + rich(s) + '</li>'; }).join('') + '</ul>';
    h += msg('info', esc(t('requiredInfo')));
    if (st.folders === 'ok') h += msg('ok', esc(t('serverOk')));
    else h += msg('err', esc(st.folders === 'missing' ? t('folderMissing') : t('folderReadOnly')));
    if (st.finished) h += msg('info', esc(t('alreadyDone')));
    return h;
  };
  R.address = function () {
    var v = S.meta.address || '';
    var h = '<h2 class="ps-h">' + esc(t('t_address')) + '</h2><p class="ps-p">' + esc(t('i_address')) + '</p>';
    h += choice('address', 'duckdns', t('c_dd'), t('c_dd_d'));
    h += choice('address', 'own', t('c_own'), t('c_own_d'));
    if (v === 'own') {
      h += field('PINN_ADRESSE', { ph: 'https://pinn.example.org', inputmode: 'url', vorschlag: httpsOrigin(), hint: esc(t('h_own')) });
      var r = S.tests.address;
      h += '<div class="ps-testrow"><button type="button" class="ps-btn2" data-test="address">' + esc(r === 'running' ? t('checking') : t('check')) + '</button></div>';
      if (r && r !== 'running') h += msg(r.ok ? 'ok' : 'err', esc(t(r.ok ? 'httpsOk' : 'ownError', r.address)));
    }
    return h;
  };
  R.network = function () {
    var ip = hostIp();
    var h = '<h2 class="ps-h">' + esc(t('t_network')) + '</h2><p class="ps-p">' + esc(t('i_network')) + '</p>';
    h += field('NAS_IP', { ph: '192.168.178.20', inputmode: 'decimal', vorschlag: ip, hint: ip ? esc(t('detected', ip)) : '' });
    return h + guide('g_network', !fieldValue('NAS_IP').value);
  };
  R.duckdns = function () {
    var h = '<h2 class="ps-h">' + esc(t('t_duckdns')) + '</h2><p class="ps-p">' + esc(t('i_duckdns')) + '</p>';
    h += field('DUCKDNS_SUBDOMAIN', { ph: t('ph_sub'), suffix: '.duckdns.org' });
    h += field('DUCKDNS_TOKEN', { ph: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' });
    h += '<p class="ps-hint" id="ps_adr">' + esc(t('yourAddress')) + ' <b>' + esc(address() || '–') + '</b></p>';
    h += testBtn('duckdns');
    h += '<details class="ps-adv"><summary>' + esc(t('advanced')) + '</summary>' +
      '<label class="ps-label" for="ps_port">' + esc(t('L_PORT')) + '</label>' +
      '<div class="ps-inwrap"><input id="ps_port" class="ps-input" inputmode="numeric" value="' + esc(S.port) + '"></div>' +
      '<p class="ps-hint">' + esc(t('h_port')) + '</p></details>';
    return h + guide('g_duckdns', !fieldValue('DUCKDNS_TOKEN').isSet);
  };
  R.rebind = function () {
    var h = '<h2 class="ps-h">' + esc(t('t_rebind')) + '</h2><p class="ps-p">' + esc(t('i_rebind')) + '</p>';
    h += copyBox((sub() || 'name') + '.duckdns.org');
    h += guide('g_rebind', true);
    h += '<label class="ps-check"><input type="checkbox" id="ps_rebind"' + (S.meta.rebind === 'yes' ? ' checked' : '') + '> ' + esc(t('rebindDone')) + '</label>';
    return h;
  };
  R.remote = function () {
    var v = S.meta.remoteAccess || '';
    var h = '<h2 class="ps-h">' + esc(t('t_remote')) + '</h2><p class="ps-p">' + esc(t('i_remote')) + '</p>';
    h += choice('remoteAccess', 'wireguard', t('c_wg'), t('c_wg_d'));
    h += choice('remoteAccess', 'tailscale', t('c_ts'), t('c_ts_d'));
    h += choice('remoteAccess', 'none', ownAddress() ? t('c_own_remote') : t('c_none'), ownAddress() ? '' : t('c_none_d'));
    if (v === 'wireguard') {
      h += guide('g_wireguard', true);
      h += '<div class="ps-box"><b>' + esc(t('wgOnlyPinnTitle')) + '</b><p>' + rich(t('wgOnlyPinn')) + '</p></div>';
      h += msg('info', rich(t('wgDsLite')));
    } else if (v === 'tailscale') {
      if (ownAddress()) h += field('NAS_IP', { ph: '192.168.178.20', inputmode: 'decimal', vorschlag: hostIp() });
      h += field('TS_AUTHKEY', { ph: 'tskey-auth-…' });
      h += guide('g_tailscale', true);
    } else if (v === 'none' && !ownAddress()) {
      h += msg('info', esc(t('noRemote')));
    }
    return h;
  };
  R.google = function () {
    var h = '<h2 class="ps-h">' + esc(t('t_google')) + '</h2><p class="ps-p">' + esc(t('i_google')) + '</p>';
    if (!address()) h += msg('err', esc(t('googleNeedsHttps')));
    h += '<label class="ps-label">' + esc(t('L_REDIRECT')) + '</label>' + copyBox(redirectUri());
    h += field('PINN_GOOGLE_CLIENT_ID', { ph: '123456789-abc….apps.googleusercontent.com' });
    h += field('PINN_GOOGLE_CLIENT_SECRET', { ph: 'GOCSPX-…' });
    h += testBtn('google');
    return h + guide('g_google', !fieldValue('PINN_GOOGLE_CLIENT_ID').value);
  };
  R.ai = function () {
    var h = '<h2 class="ps-h">' + esc(t('t_ai')) + '</h2><p class="ps-p">' + esc(t('i_ai')) + '</p>';
    h += field('PINN_GEMINI_KEY', { ph: 'AIza… / AQ.…' });
    h += testBtn('gemini');
    h += '<details class="ps-adv"><summary>' + esc(t('advanced')) + '</summary>' +
      field('PINN_GEMINI_MODELL', { ph: 'gemini-2.5-flash', optional: true, hint: esc(t('h_model')) }) + '</details>';
    return h + guide('g_ai', !fieldValue('PINN_GEMINI_KEY').isSet);
  };
  R.location = function () {
    var h = '<h2 class="ps-h">' + esc(t('t_location')) + '</h2><p class="ps-p">' + esc(t('i_location')) + '</p>';
    var r = S.tests.traccar;
    if (!r) { setTimeout(function () { runTest('traccar'); }, 50); h += msg('info', esc(t('checking'))); }
    else if (r === 'running') h += msg('info', esc(t('checking')));
    else h += r.ok ? testMsg('traccar', r) : msg('info', esc(t('test_traccar_unreachable')));
    h += '<ul class="ps-ul">' + list('l_location').map(function (s) { return '<li>' + rich(s) + '</li>'; }).join('') + '</ul>';
    h += '<p class="ps-hint">' + esc(t('appTraccar')) + ' ' + storeLinks('traccar') + '</p>';
    h += '<details class="ps-adv"><summary>' + esc(t('advanced')) + '</summary><p class="ps-hint">' + esc(t('h_traccar')) + '</p>' +
      field('PINN_TRACCAR_EMAIL', { optional: true, inputmode: 'email' }) + field('PINN_TRACCAR_PASSWORT', { optional: true }) + '</details>';
    return h;
  };
  R.homeassistant = function () {
    var v = S.meta.homeAssistant || '';
    var h = '<h2 class="ps-h">' + esc(t('t_ha')) + '</h2><p class="ps-p">' + esc(t('i_ha')) + '</p>';
    h += choice('homeAssistant', 'none', t('c_ha_none'), '');
    h += choice('homeAssistant', 'device', t('c_ha_device'), t('c_ha_device_d'));
    h += choice('homeAssistant', 'vm', t('c_ha_vm'), t('c_ha_vm_d'));
    if (v === 'vm') {
      h += field('HA_IP', { ph: '192.168.178.30', inputmode: 'decimal' });
      h += field('HILFS_IP', { ph: helperSuggestion(), inputmode: 'decimal', vorschlag: helperSuggestion() });
      h += '<details class="ps-adv"><summary>' + esc(t('advanced')) + '</summary>' +
        field('NAS_NETZWERKKARTE', { vorschlag: 'auto', hint: esc(t('h_interface')) }) + '</details>';
      var hs = S.status && S.status.haNetwork;
      if (hs && hs.state) {
        var txt = hs.state === 'aktiv' ? t('haActive', hs.interface, hs.helperIp) : (hs.state === 'wartet' ? t('haWaiting') : t('haError', hs.interface || '?'));
        h += msg(hs.state === 'aktiv' ? 'ok' : (hs.state === 'wartet' ? 'info' : 'err'), esc(txt));
      }
      h += testBtn('homeassistant');
      h += guide('g_ha', !fieldValue('HA_IP').value);
    } else if (v === 'device') {
      h += msg('info', esc(t('haDeviceInfo')));
    }
    return h;
  };
  R.apps = function () {
    var v = S.meta.remoteAccess || '';
    var h = '<h2 class="ps-h">' + esc(t('t_apps')) + '</h2><p class="ps-p">' + esc(t('i_apps')) + '</p>';
    h += '<div class="ps-box"><b>📱 ' + esc(t('a_home_t')) + '</b>' + ol('a_home') + '</div>';
    if (v === 'wireguard') h += '<div class="ps-box"><b>🔐 WireGuard</b><p>' + esc(t('a_vpn')) + ' ' + storeLinks('wireguard') + '</p></div>';
    if (v === 'tailscale') h += '<div class="ps-box"><b>🔐 Tailscale</b><p>' + esc(t('a_vpn')) + ' ' + storeLinks('tailscale') + '</p></div>';
    h += '<div class="ps-box"><b>📍 Traccar Client</b> <span class="ps-opt">· ' + esc(t('optional')) + '</span><p>' + esc(t('a_traccar')) + ' ' + storeLinks('traccar') + '</p></div>';
    h += '<div class="ps-box"><b>🍎 ' + esc(t('a_icloud_t')) + '</b><p>' + rich(t('a_icloud')) + '</p></div>';
    h += '<div class="ps-box"><b>🔔 ' + esc(t('a_push_t')) + '</b><p>' + rich(t('a_push')) + '</p></div>';
    return h;
  };
  function sumRow(label, value, state) {
    var icon = state === 'ok' ? '✓' : (state === 'off' ? '–' : (state === 'err' ? '!' : ''));
    return '<div class="ps-row"><span class="ps-rl">' + esc(label) + '</span><span class="ps-rv">' + (icon ? '<i class="ps-ic ' + state + '">' + icon + '</i> ' : '') + value + '</span></div>';
  }
  function secretText(key) {
    if (S.clear[key]) return esc(t('willBeRemoved'));
    var v = inputVal(key);
    if (v) return '•••• ' + esc(v.slice(-4)) + ' <span class="ps-dim">(' + esc(t('new')) + ')</span>';
    var f = fieldValue(key);
    return f.isSet ? '•••• ' + esc(f.end) : '<span class="ps-dim">' + esc(t('notSet')) + '</span>';
  }
  R.done = function () {
    if (S.done) return renderDone();
    var st = S.status || {};
    var F = function (k) { return fieldValue(k); };
    var h = '<h2 class="ps-h">' + esc(t('t_summary')) + '</h2><p class="ps-p">' + esc(t('i_summary')) + '</p><div class="ps-sum">';
    h += sumRow(t('S_ADDRESS'), F('PINN_ADRESSE').value ? esc(F('PINN_ADRESSE').value) : '<span class="ps-dim">' + esc(t('notSet')) + '</span>', F('PINN_ADRESSE').value ? 'ok' : 'err');
    if (!ownAddress()) {
    h += sumRow(t('L_NAS_IP'), esc(F('NAS_IP').value || '–'), F('NAS_IP').value ? 'ok' : 'err');
    h += sumRow('DuckDNS', F('DUCKDNS_TOKEN').isSet ? esc((F('DUCKDNS_SUBDOMAIN').value || '') + '.duckdns.org') : '<span class="ps-dim">' + esc(t('notSet')) + '</span>', F('DUCKDNS_TOKEN').isSet ? 'ok' : 'err');
    h += sumRow(t('S_REBIND'), esc(S.meta.rebind === 'yes' ? t('doneShort') : t('open')), S.meta.rebind === 'yes' ? 'ok' : 'off');
    }
    var fz = S.meta.remoteAccess;
    h += sumRow(t('S_REMOTE'), esc(fz === 'wireguard' ? t('c_wg') : fz === 'tailscale' ? t('c_ts') : fz === 'none' ? t(ownAddress() ? 'c_own_remote' : 'c_none') : t('open')), fz && fz !== 'none' ? 'ok' : 'off');
    h += sumRow('Google', F('PINN_GOOGLE_CLIENT_ID').value ? esc(t('setUp')) : esc(t('off')), F('PINN_GOOGLE_CLIENT_ID').value ? 'ok' : 'off');
    h += sumRow(t('S_AI'), F('PINN_GEMINI_KEY').isSet ? secretText('PINN_GEMINI_KEY') : esc(t('off')), F('PINN_GEMINI_KEY').isSet ? 'ok' : 'off');
    var ha = S.meta.homeAssistant;
    h += sumRow('Home Assistant', esc(ha === 'vm' ? (F('HA_IP').value || '?') + ' (VM)' : ha === 'device' ? t('c_ha_device') : t('off')), ha === 'vm' || ha === 'device' ? 'ok' : 'off');
    h += '</div>';
    h += '<details class="ps-adv"><summary>' + esc(t('advanced')) + '</summary>' +
      field('PINN_PUSH_KONTAKT', { optional: true, inputmode: 'email', ph: 'name@example.com', hint: esc(t('h_push')) }) +
      field('PINN_CALDAV_HOSTS', { optional: true, inputmode: 'url', ph: 'dav.example.org', hint: esc(t('h_caldav')) }) + '</details>';
    if (st.folders !== 'ok') h += msg('err', esc(t('folderMissing')));
    if (S.msg) h += S.msg;
    return h;
  };
  function renderDone() {
    var a = fieldValue('PINN_ADRESSE').value || address();
    var h = '<h2 class="ps-h">' + esc(t('t_finished')) + '</h2>';
    h += '<div class="ps-sum">' + (S.checks || []).map(function (c) { return sumRow(c.label, c.text, c.state); }).join('') + '</div>';
    if (S.checksBusy) h += msg('info', esc(S.checksBusy));
    else {
      h += '<p class="ps-p" style="margin-top:1rem">' + rich(t('finishedText')) + '</p>';
      if (a) h += copyBox(a);
    }
    return h;
  }

  /* ---------- Check ---------- */
  // Address of one's own: asked by this device, as the phones will do it later
  function testOwnAddress() {
    var a = address();
    if (!a) { flash(t('requiredMissing')); markErr('PINN_ADRESSE'); return; }
    S.tests.address = 'running';
    render(true);
    fetchTimeout(a + '/api/health', 10000).then(function (r) { return r.ok; }, function () { return false; }).then(function (ok) {
      S.tests.address = { ok: ok, address: a };
      render(true);
    });
  }
  function runTest(kind) {
    if (S.tests[kind] === 'running') return;
    if (kind === 'address') { testOwnAddress(); return; }
    var step = STEPS[S.step];
    var values = collect(step);
    S.tests[kind] = 'running';
    render(true);
    post('/api/pinn/setup/test', { kind: kind, values: values }).then(function (r) {
      S.tests[kind] = r || { ok: false, code: 'network' };
      if (r && r.field) markErr(r.field);
    }, function (e) {
      S.tests[kind] = { ok: false, code: 'network', details: e.message };
    }).then(function () { render(true); });
  }

  /* ---------- Save & continue ---------- */
  function saveStep(step) {
    var values = collect(step);
    var meta = metaFor(step);
    var hasValues = Object.keys(values).some(function (k) { return values[k] !== null; });
    if (!hasValues && step.id !== 'rebind' && step.id !== 'remote' && step.id !== 'homeassistant' && step.id !== 'language' && step.id !== 'address') {
      return Promise.resolve();
    }
    return post('/api/pinn/setup/save', { values: values, meta: meta }).then(function (st) {
      S.status = st;
      S.clear = {};
      S.draft = null;
    });
  }
  function go(delta, skip) {
    if (S.busy) return;
    var step = STEPS[S.step];
    var next = Math.max(0, Math.min(STEPS.length - 1, S.step + delta));
    if (delta < 0) { keepDraft(); S.step = next; render(); return; }
    if (step.id === 'remote' && !S.meta.remoteAccess && !skip) { flash(t('pleaseChoose')); return; }
    if (step.id === 'address' && !S.meta.address && !skip) { flash(t('pleaseChoose')); return; }
    if (skip) {
      if (step.required && !httpsOrigin() && !window.confirm(t('skipRequired'))) return;
      S.step = next; S.maxStep = Math.max(S.maxStep, next); keepDraft(); render(); return;
    }
    var values = collect(step);
    if (step.required && requiredMissing(step, values)) {
      flash(t('requiredMissing'));
      markErr(step.id === 'address' ? 'PINN_ADRESSE' : step.id === 'network' ? 'NAS_IP' : (!values.DUCKDNS_SUBDOMAIN ? 'DUCKDNS_SUBDOMAIN' : 'DUCKDNS_TOKEN'));
      return;
    }
    S.busy = true;
    setNavBusy(true);
    saveStep(step).then(function () {
      S.busy = false;
      S.step = next;
      S.maxStep = Math.max(S.maxStep, next);
      try { localStorage.setItem(LS_STEP, String(S.step)); } catch (e) { /* ignore */ }
      render();
    }, function (e) {
      S.busy = false;
      setNavBusy(false);
      if (e.field) markErr(e.field);
      flash(errText(e));
    });
  }
  function keepDraft() {
    // Do not lose typed values that are not saved yet when paging back
    var step = STEPS[S.step];
    S.draft = S.draft || {};
    (step.keys || []).forEach(function (k) {
      if (SECRET[k]) return;
      var v = inputVal(k);
      if (v !== null) S.draft[k] = v;
    });
  }
  function flash(text) {
    var el = S.root && S.root.querySelector('#ps_flash');
    if (!el) return;
    el.innerHTML = msg('err', esc(text));
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ }
  }
  function setNavBusy(on) {
    var b = S.root && S.root.querySelector('[data-nav="next"]');
    if (b) { b.disabled = on; b.textContent = on ? t('saving') : (S.step === STEPS.length - 1 ? t('saveAndStart') : t('next')); }
  }

  /* ---------- Finish ---------- */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function fetchTimeout(url, ms) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { try { ctrl && ctrl.abort(); } catch (e) { /* ignore */ } }, ms);
    return fetch(url, { cache: 'no-store', mode: 'cors', signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
      clearTimeout(timer); return r;
    }, function (e) { clearTimeout(timer); throw e; });
  }
  function waitForServer() {
    var start = Date.now();
    var loop = function () {
      if (Date.now() - start > 120000) return Promise.resolve(false);
      return fetchTimeout('/api/health', 4000).then(function (r) { return r.ok; }, function () { return false; }).then(function (ok) {
        if (ok) return true;
        return sleep(1500).then(loop);
      });
    };
    return sleep(4500).then(loop);
  }
  function checkHttps(addr) {
    if (!addr) return Promise.resolve(false);
    if (location.origin === addr) return Promise.resolve(true);
    var tries = 0;
    var loop = function () {
      tries++;
      return fetchTimeout(addr + '/api/health', 8000).then(function (r) { return r.ok; }, function () { return false; }).then(function (ok) {
        if (ok || tries >= 12) return ok;
        if (tries === 2) { S.checksBusy = t('certificateTakes'); render(true); }
        return sleep(10000).then(loop);
      });
    };
    return loop();
  }
  function finish() {
    if (S.busy) return;
    var step = STEPS[S.step];
    var values = collect(step);
    S.busy = true;
    setNavBusy(true);
    post('/api/pinn/setup/finish', { values: values, meta: { language: S.lang } }).then(function (st) {
      S.status = st;
      S.done = true;
      S.checks = [];
      S.checksBusy = st.restart ? t('restart') : t('checkingAll');
      render();
      return (st.restart ? waitForServer() : Promise.resolve(true)).then(function (up) {
        if (!up) { S.checks.push({ label: 'pinn.', text: esc(t('restartError')), state: 'err' }); return; }
        if (st.restart) S.checks.push({ label: 'pinn.', text: esc(t('restartOk')), state: 'ok' });
        return loadStatus().catch(function () { return S.status; }).then(runChecks);
      });
    }, function (e) {
      S.busy = false;
      setNavBusy(false);
      if (e.field) markErr(e.field);
      flash(errText(e));
    }).then(function () {
      S.busy = false;
      S.checksBusy = '';
      try { localStorage.removeItem(LS_STEP); } catch (e) { /* ignore */ }
      if (S.done) render();
    });
  }
  function runChecks() {
    var addr = fieldValue('PINN_ADRESSE').value;
    S.checksBusy = t('checkingHttps'); render(true);
    return checkHttps(addr).then(function (ok) {
      S.checks.push({ label: 'HTTPS', text: ok ? esc(t('httpsOk', addr)) : esc(addr ? t(ownAddress() ? 'ownError' : 'httpsError', addr) : t('httpsOff')), state: ok ? 'ok' : (addr ? 'err' : 'off') });
      S.checksBusy = t('checkingAll'); render(true);
      var jobs = [];
      if (fieldValue('PINN_GOOGLE_CLIENT_ID').value) jobs.push(['google', 'Google']);
      if (fieldValue('PINN_GEMINI_KEY').isSet) jobs.push(['gemini', t('S_AI')]);
      if (S.meta.homeAssistant === 'vm' && fieldValue('HA_IP').value) jobs.push(['homeassistant', 'Home Assistant']);
      var chain = Promise.resolve();
      jobs.forEach(function (j) {
        chain = chain.then(function () {
          return post('/api/pinn/setup/test', { kind: j[0], values: {} }).then(function (r) { return r; }, function (e) { return { ok: false, code: 'network', details: e.message }; }).then(function (r) {
            var key = 'test_' + j[0] + '_' + (r.code || 'network');
            var txt = t(key, r.address || r.redirect || '', r.ip || '');
            if (txt === key) txt = r.ok ? t('ok') : t('error');
            S.checks.push({ label: j[1], text: txt, state: r.ok ? 'ok' : 'err' });
            render(true);
          });
        });
      });
      return chain;
    });
  }

  /* ---------- Rendering ---------- */
  var CSS = '' +
    '#setupScreen{z-index:405;background:var(--c-paper,#FFFBFB);color:#25231F;font-family:Inter,system-ui,-apple-system,sans-serif}' +
    'html.dark #setupScreen{background:#16181a;color:#ECE9E4}' +
    '#setupScreen .pinn-auth-inner{padding-top:calc(env(safe-area-inset-top,0px) + 1.25rem)}' +
    '.ps-wrap{width:100%;max-width:560px}' +
    '.ps-top{display:flex;align-items:center;justify-content:space-between;gap:.75rem;margin-bottom:.8rem}' +
    '.ps-brand{font-weight:700;font-size:1.05rem;letter-spacing:-.01em}.ps-brand span{opacity:.45;font-weight:500}' +
    '.ps-close{border:1px solid rgba(37,35,31,.15);border-radius:.55rem;padding:.4rem .75rem;font-size:.78rem;background:transparent;color:inherit;cursor:pointer}' +
    'html.dark .ps-close,html.dark .ps-btn2{border-color:rgba(255,255,255,.18)}' +
    '.ps-bar{height:5px;border-radius:5px;background:rgba(37,35,31,.08);overflow:hidden}' +
    'html.dark .ps-bar{background:rgba(255,255,255,.1)}' +
    '.ps-bar>i{display:block;height:100%;background:var(--c-pine,#00374A);border-radius:5px;transition:width .35s ease}' +
    'html.dark .ps-bar>i{background:#5fa8c2}' +
    '.ps-dots{display:flex;gap:4px;margin:.55rem 0 1rem;flex-wrap:wrap}' +
    '.ps-dot{width:22px;height:22px;border-radius:50%;border:0;font-size:.62rem;font-weight:600;background:rgba(37,35,31,.07);color:inherit;opacity:.55;cursor:pointer;padding:0}' +
    '.ps-dot.done{background:color-mix(in srgb,var(--c-pine,#00374A) 18%,transparent);opacity:.9}' +
    '.ps-dot.on{background:var(--c-pine,#00374A);color:#fff;opacity:1}' +
    '.ps-dot:disabled{cursor:default}' +
    '.ps-card{border:1px solid rgba(37,35,31,.1);border-radius:1.1rem;padding:1.15rem;background:rgba(255,255,255,.65);box-shadow:0 2px 14px rgba(37,35,31,.04)}' +
    'html.dark .ps-card{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.1)}' +
    '.ps-h{font-size:1.35rem;font-weight:650;margin:0 0 .4rem;line-height:1.25}' +
    '.ps-p{font-size:.9rem;line-height:1.55;opacity:.82;margin:0 0 .9rem}' +
    '.ps-ul{margin:.2rem 0 .8rem;padding-left:1.15rem;font-size:.88rem;line-height:1.55}.ps-ul li{margin-bottom:.3rem}' +
    '.ps-label{display:block;font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;opacity:.6;margin:.9rem 0 .3rem}' +
    '.ps-opt{text-transform:none;letter-spacing:0;opacity:.75;font-weight:400}' +
    '.ps-inwrap{display:flex;align-items:center;border:1px solid rgba(37,35,31,.18);border-radius:.65rem;background:#fff;overflow:hidden}' +
    'html.dark .ps-inwrap{background:#212427;border-color:rgba(255,255,255,.16)}' +
    '.ps-inwrap:focus-within{border-color:var(--c-pine,#00374A);box-shadow:0 0 0 3px color-mix(in srgb,var(--c-pine,#00374A) 14%,transparent)}' +
    '.ps-inwrap.err{border-color:#e5484d;box-shadow:0 0 0 3px rgba(229,72,77,.15)}' +
    '.ps-input{flex:1;min-width:0;border:0;outline:0;padding:.65rem .75rem;font-size:16px;background:transparent;color:inherit;font-family:inherit}' +
    '.ps-suffix{padding:0 .75rem 0 0;font-size:.88rem;opacity:.5;white-space:nowrap}' +
    '.ps-eye{border:0;background:transparent;padding:0 .75rem;font-size:1rem;cursor:pointer;opacity:.55}' +
    '.ps-hint{font-size:.76rem;opacity:.65;margin:.35rem 0 0;line-height:1.45}' +
    '.ps-link{border:0;background:none;padding:0;color:#c0392b;font-size:inherit;text-decoration:underline;cursor:pointer}' +
    '.ps-btn{border:0;border-radius:.7rem;padding:.7rem 1.1rem;font-size:.9rem;font-weight:600;background:var(--c-pine,#00374A);color:#fff;cursor:pointer;font-family:inherit}' +
    '.ps-btn:disabled{opacity:.55;cursor:default}' +
    '.ps-btn2{border:1px solid rgba(37,35,31,.18);border-radius:.7rem;padding:.6rem 1rem;font-size:.85rem;font-weight:500;background:transparent;color:inherit;cursor:pointer;font-family:inherit}' +
    '.ps-small{padding:.35rem .7rem;font-size:.75rem;border-radius:.55rem;white-space:nowrap}' +
    '.ps-nav{display:flex;gap:.5rem;margin-top:1.2rem;align-items:center;flex-wrap:wrap}.ps-nav .ps-btn{margin-left:auto}' +
    '.ps-testrow{margin-top:.8rem}' +
    '.ps-guide,.ps-adv{margin-top:1rem;border-top:1px dashed rgba(37,35,31,.16);padding-top:.8rem}' +
    'html.dark .ps-guide,html.dark .ps-adv{border-color:rgba(255,255,255,.15)}' +
    '.ps-guide summary,.ps-adv summary{cursor:pointer;font-weight:600;font-size:.86rem;color:var(--c-pine,#00374A);list-style-position:inside}' +
    '.ps-adv summary{font-weight:500;opacity:.8}' +
    'html.dark .ps-guide summary,html.dark .ps-adv summary{color:#8cc6da}' +
    '.ps-ol{margin:.7rem 0 0;padding-left:1.35rem;font-size:.87rem;line-height:1.58}.ps-ol li{margin-bottom:.55rem;padding-left:.15rem}' +
    '.ps-ol a,.ps-p a,.ps-box a,.ps-dim a,.ps-ul a,.ps-msg a{color:var(--c-pine,#00374A);font-weight:600}' +
    'html.dark .ps-ol a,html.dark .ps-box a,html.dark .ps-ul a,html.dark .ps-msg a,html.dark .ps-dim a{color:#8cc6da}' +
    '.ps-code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.82em;background:rgba(37,35,31,.07);border-radius:.35rem;padding:.08rem .38rem;cursor:pointer;word-break:break-all}' +
    'html.dark .ps-code{background:rgba(255,255,255,.1)}' +
    '.ps-copybox{display:flex;gap:.5rem;align-items:center;border:1px dashed rgba(37,35,31,.2);border-radius:.65rem;padding:.5rem .6rem;margin:.3rem 0 .4rem}' +
    '.ps-copyval{flex:1;min-width:0;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.8rem;word-break:break-all}' +
    '.ps-msg{font-size:.83rem;border-radius:.65rem;padding:.6rem .75rem;margin-top:.75rem;line-height:1.45}' +
    '.ps-msg.ok{background:rgba(46,160,67,.12);color:#1d6f33}.ps-msg.err{background:rgba(229,72,77,.11);color:#a8232a}.ps-msg.info{background:color-mix(in srgb,var(--c-pine,#00374A) 8%,transparent)}' +
    'html.dark .ps-msg.ok{color:#7fd896}html.dark .ps-msg.err{color:#ff9a9e}' +
    '.ps-box{border:1px solid rgba(37,35,31,.1);border-radius:.8rem;padding:.75rem .85rem;margin-top:.7rem;font-size:.86rem;line-height:1.5}' +
    'html.dark .ps-box{border-color:rgba(255,255,255,.12)}.ps-box p{margin:.35rem 0 0}.ps-box .ps-ol{margin-top:.4rem}' +
    '.ps-choice{display:flex;gap:.6rem;align-items:flex-start;width:100%;text-align:left;border:1.5px solid rgba(37,35,31,.12);border-radius:.85rem;padding:.75rem .85rem;margin-bottom:.5rem;background:transparent;color:inherit;cursor:pointer;font-size:.88rem;line-height:1.45;font-family:inherit}' +
    'html.dark .ps-choice{border-color:rgba(255,255,255,.14)}' +
    '.ps-choice.on{border-color:var(--c-pine,#00374A);background:color-mix(in srgb,var(--c-pine,#00374A) 7%,transparent)}' +
    '.ps-radio{font-size:1rem;line-height:1.3;color:var(--c-pine,#00374A)}html.dark .ps-radio{color:#8cc6da}' +
    '.ps-dim{opacity:.65;font-size:.92em}' +
    '.ps-langs{display:grid;grid-template-columns:1fr 1fr;gap:.6rem}' +
    '.ps-lang{display:flex;align-items:center;gap:.6rem;border:1.5px solid rgba(37,35,31,.12);border-radius:.85rem;padding:.8rem .9rem;background:transparent;color:inherit;font-size:.95rem;font-weight:500;cursor:pointer;font-family:inherit}' +
    'html.dark .ps-lang{border-color:rgba(255,255,255,.14)}' +
    '.ps-lang.on{border-color:var(--c-pine,#00374A);background:color-mix(in srgb,var(--c-pine,#00374A) 7%,transparent)}' +
    '.ps-lang svg{width:30px;height:20px;border-radius:3px;flex-shrink:0;box-shadow:0 0 0 1px rgba(0,0,0,.08)}' +
    '.ps-check{display:flex;align-items:center;gap:.55rem;margin-top:1rem;font-size:.9rem;font-weight:500;cursor:pointer}.ps-check input{width:20px;height:20px}' +
    '.ps-sum{border:1px solid rgba(37,35,31,.1);border-radius:.8rem;overflow:hidden;margin-top:.4rem}' +
    'html.dark .ps-sum{border-color:rgba(255,255,255,.12)}' +
    '.ps-row{display:flex;justify-content:space-between;gap:.8rem;padding:.55rem .75rem;font-size:.84rem;border-top:1px solid rgba(37,35,31,.07)}.ps-row:first-child{border-top:0}' +
    'html.dark .ps-row{border-color:rgba(255,255,255,.08)}' +
    '.ps-rl{opacity:.65;flex-shrink:0}.ps-rv{text-align:right;word-break:break-word}' +
    '.ps-ic{font-style:normal;font-weight:700;display:inline-block;width:1.1em;text-align:center}.ps-ic.ok{color:#2ea043}.ps-ic.err{color:#e5484d}.ps-ic.off{opacity:.45}' +
    '.ps-stores a{white-space:nowrap}' +
    '#ps_flash:empty{display:none}';

  function ensureRoot() {
    if (!document.getElementById('ps-style')) {
      var st = document.createElement('style');
      st.id = 'ps-style';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    var root = document.getElementById('setupScreen');
    if (!root) {
      root = document.createElement('div');
      root.id = 'setupScreen';
      root.className = 'pinn-auth-screen';
      root.setAttribute('data-no-i18n', '');
      root.setAttribute('data-no-term', '');
      root.setAttribute('translate', 'no');
      root.innerHTML = '<div class="pinn-auth-inner"><div class="ps-wrap" id="ps_wrap"></div></div>';
      document.body.appendChild(root);
      root.addEventListener('click', onClick);
      root.addEventListener('input', onInput);
      root.addEventListener('change', onChange);
    }
    root.classList.remove('hidden');
    S.root = root;
    return root;
  }

  function render(keepScroll) {
    if (!S.root) return;
    var wrap = S.root.querySelector('#ps_wrap');
    var scroll = S.root.scrollTop;
    // Do not lose typed values when redrawing (e.g. after "Check")
    var typed = {};
    S.root.querySelectorAll('[data-key]').forEach(function (el) { typed[el.getAttribute('data-key')] = el.value; });
    var portEl = S.root.querySelector('#ps_port');
    if (portEl) S.port = String(portEl.value || '').replace(/\D/g, '') || S.port;
    var step = STEPS[S.step];
    var total = STEPS.length;
    var pct = Math.round((S.step / (total - 1)) * 100);
    var h = '<div class="ps-top"><div class="ps-brand">pinn. <span>· ' + esc(t('title')) + '</span></div>' +
      '<button type="button" class="ps-close" data-nav="close">' + esc(S.done && !S.checksBusy ? t('close') : t('later')) + '</button></div>';
    h += '<div class="ps-bar"><i style="width:' + pct + '%"></i></div><div class="ps-dots">';
    STEPS.forEach(function (s, i) {
      var cls = i === S.step ? ' on' : (i <= S.maxStep ? ' done' : '');
      h += '<button type="button" class="ps-dot' + cls + '" data-jump="' + i + '"' + (i > S.maxStep || S.done ? ' disabled' : '') + ' aria-label="' + esc(t('step', i + 1, total)) + '">' + (i + 1) + '</button>';
    });
    h += '</div><div class="ps-card">' + R[step.id]() + '<div id="ps_flash"></div>';
    if (!S.done) {
      h += '<div class="ps-nav">';
      if (S.step > 0) h += '<button type="button" class="ps-btn2" data-nav="back">' + esc(t('back')) + '</button>';
      if (step.optional || step.required || step.id === 'rebind' || step.id === 'remote') h += '<button type="button" class="ps-btn2" data-nav="skip">' + esc(t('skip')) + '</button>';
      h += '<button type="button" class="ps-btn" data-nav="next">' + esc(S.step === total - 1 ? t('saveAndStart') : t('next')) + '</button></div>';
    } else if (!S.checksBusy) {
      h += '<div class="ps-nav"><button type="button" class="ps-btn2" data-nav="again">' + esc(t('checkAgain')) + '</button>' +
        '<button type="button" class="ps-btn" data-nav="close">' + esc(t('toManagement')) + '</button></div>';
    }
    h += '</div><p class="ps-hint" style="text-align:center;margin-top:1rem">' + esc(t('step', S.step + 1, total)) + '</p>';
    wrap.innerHTML = h;
    Object.keys(typed).forEach(function (k) {
      var el = S.root.querySelector('[data-key="' + k + '"]');
      if (el && typed[k] != null) el.value = typed[k];
    });
    if (keepScroll) S.root.scrollTop = scroll;
    else S.root.scrollTop = 0;
  }

  function onClick(ev) {
    var el = ev.target.closest('button, .ps-code, a');
    if (!el || !S.root.contains(el)) return;
    if (el.tagName === 'A') return; // links open normally
    if (el.classList.contains('ps-code')) { copyText(el.getAttribute('data-copy') || el.textContent, null); el.style.outline = '2px solid #2ea043'; setTimeout(function () { el.style.outline = ''; }, 700); return; }
    var d = el.dataset || {};
    if (d.copy != null) { copyText(d.copy, el); return; }
    if (d.lang) {
      S.lang = d.lang;
      try { window.PINN_I18N && window.PINN_I18N.switchTo(d.lang, true); } catch (e) { /* ignore */ }
      render(true); return;
    }
    if (d.choice) { keepDraft(); S.meta[d.choice] = d.value; if (d.choice === 'address') refreshSteps(); render(true); return; }
    if (d.eye) { var inp = S.root.querySelector('[data-key="' + d.eye + '"]'); if (inp) inp.type = inp.type === 'password' ? 'text' : 'password'; return; }
    if (d.clear) { if (window.confirm(t('removeQuestion'))) { S.clear[d.clear] = true; render(true); } return; }
    if (d.test) { runTest(d.test); return; }
    if (d.jump != null) { var j = Number(d.jump); if (j <= S.maxStep) { keepDraft(); S.step = j; render(); } return; }
    if (d.nav === 'next') { if (S.step === STEPS.length - 1) finish(); else go(1); return; }
    if (d.nav === 'back') { go(-1); return; }
    if (d.nav === 'skip') { go(1, true); return; }
    if (d.nav === 'again') { S.checks = []; S.checksBusy = t('checkingAll'); render(); runChecks().then(function () { S.checksBusy = ''; render(); }); return; }
    if (d.nav === 'close') { close(); return; }
  }
  function onInput(ev) {
    var k = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-key');
    if (k && ev.target.parentNode) ev.target.parentNode.classList.remove('err');
    if (k === 'DUCKDNS_SUBDOMAIN' || ev.target.id === 'ps_port') {
      if (ev.target.id === 'ps_port') S.port = String(ev.target.value || '').replace(/\D/g, '') || '8443';
      var a = S.root.querySelector('#ps_adr b');
      if (a) a.textContent = address() || '–';
    }
    if (k && S.tests && STEPS[S.step]) {
      // after a change the old check result no longer applies
      var kind = { PINN_ADRESSE: 'address', DUCKDNS_SUBDOMAIN: 'duckdns', DUCKDNS_TOKEN: 'duckdns', PINN_GOOGLE_CLIENT_ID: 'google', PINN_GOOGLE_CLIENT_SECRET: 'google', PINN_GEMINI_KEY: 'gemini', HA_IP: 'homeassistant' }[k];
      if (kind && S.tests[kind] && S.tests[kind] !== 'running') delete S.tests[kind];
    }
  }
  function onChange(ev) {
    if (ev.target && ev.target.id === 'ps_rebind') S.meta.rebind = ev.target.checked ? 'yes' : '';
  }

  function close() {
    if (S.busy && !S.done) return;
    if (!S.done) { try { sessionStorage.setItem(SS_LATER, '1'); } catch (e) { /* ignore */ } }
    if (S.root) S.root.classList.add('hidden');
    var cb = S.opts.onClose;
    var langChanged = window.PINN_I18N && window.PINN_I18N.current !== S.lang;
    if (langChanged) { try { window.PINN_I18N.switchTo(S.lang); return; } catch (e) { /* continue */ } }
    if (typeof cb === 'function') { try { cb({ fertig: S.done }); } catch (e) { /* ignore */ } }
  }

  function open(opts) {
    S.opts = opts || {};
    var cur0 = (window.PINN_I18N && window.PINN_I18N.current) || 'en';
    S.lang = LANGS.indexOf(cur0) !== -1 ? cur0 : 'en';
    S.done = false; S.checks = []; S.tests = {}; S.clear = {}; S.draft = null; S.msg = null; S.busy = false;
    ensureRoot();
    S.root.querySelector('#ps_wrap').innerHTML = '<div class="ps-card"><p class="ps-p">' + esc(t('loading')) + '</p></div>';
    return loadStatus().then(function (st) {
      if (LANGS.indexOf(cur0) === -1 && st.meta && LANGS.indexOf(st.meta.language) !== -1) S.lang = st.meta.language;
      var saved = 0;
      try { saved = Number(localStorage.getItem(LS_STEP) || 0); } catch (e) { saved = 0; }
      if (st.finished && !S.opts.resume) saved = 0;
      S.step = Math.max(0, Math.min(STEPS.length - 1, saved || 0));
      S.maxStep = st.finished ? STEPS.length - 1 : Math.max(S.step, saved || 0);
      render();
    }, function (e) {
      S.root.querySelector('#ps_wrap').innerHTML = '<div class="ps-card"><h2 class="ps-h">' + esc(t('title')) + '</h2>' +
        msg('err', esc(e.code === 'network' ? t('networkError') : (/404/.test(e.message) ? t('serverMissing') : e.message))) +
        '<div class="ps-nav"><button type="button" class="ps-btn" data-nav="close">' + esc(t('close')) + '</button></div></div>';
    });
  }

  // For index.html: query the status (e.g. for the notice for the main admin)
  function status(apiFetch) {
    S.opts.apiFetch = apiFetch || S.opts.apiFetch;
    return api('/api/pinn/setup', { cache: 'no-store' });
  }

  window.PinnSetup = { open: open, status: status, laterThisSession: function () { try { return sessionStorage.getItem(SS_LATER) === '1'; } catch (e) { return false; } } };
})();
