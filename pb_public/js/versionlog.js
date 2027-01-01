/* pinn. – Version log (js/versionlog.js)
   Part of the app code that used to be a single block in index.html. Classic script, no build step:
   it is loaded right after the inline script of index.html and before the other files in js/
   (the load order is listed at the bottom of index.html and in pinn-setup.sh).
   Contents: the version log PINN_CHANGELOG (Settings → Updates, also used for the "What's new" notes in
   js/notices.js) and its display as a terminal (openChangelogTerminal, commands, boot animation).
   Languages: German (PINN_CHANGELOG) and English (pb_public/i18n/versionlog.en.js, loaded on demand) only –
   every other app language shows English. A NEW ENTRY needs its English text in that file as well.
   NEW VERSION: add the entry at the top of PINN_CHANGELOG in THIS file; the version number itself is set in
   src/version.txt (src/build.js writes it into APP_VERSION of pb_public/index.html). */

/* ==========================================================
   Version log (changelog) – shown as a terminal
   ----------------------------------------------------------
   MAINTENANCE: with every new version add an entry at the top and raise the version in src/version.txt
   (then run  node src/build.js).
   - Patch versions (e.g. 0.62.1, 0.62.2) are summarised in the entry of their version (0.62).
   - Bigger updates: short bullet points per new feature.
   - Only small things/bug fixes: one summarising bullet point (type 'fix').
   - An entry: { v, date, title, points: [[type, text], …] } – type: 'new' = new feature (+), 'info' = change (~),
     'fix' = correction (*); recap: true (instead of date) = entries before the version log, summarised from the project history.
   - Until 2.0.0 the fields were German ({ v, datum, titel, punkte, rueckblick }, type 'neu'): changelogEntry() still
     reads that form, e.g. from add-ons that bring their own log.
   ========================================================== */
const PINN_CHANGELOG = [
  {
    v: '2.11', date: '01.01.2027', title: 'Neue Familienseite und Gesundheit',
    points: [
      ['new', 'Die Familienseite ist neu: Oben wählst du eine Person, darunter liegen ihre Kacheln, zum Beispiel Gesundheit, Schule, Standort und Notfallpass. Unter „Alle“ stehen die ganze Familie, „Wer ist wo?“, der Notfall und die Trinkziele von heute.'],
      ['new', 'Jeder stellt seine Kacheln selbst zusammen und legt fest, wer sie sieht: nur man selbst, die Erwachsenen oder alle. Was für Kinder gilt, sehen die Erwachsenen immer.'],
      ['new', 'Lange auf eine Person drücken öffnet dasselbe Fenster wie die Familien-Kachel der Übersicht.'],
      ['new', 'Neue Banner für jede Person: fünf gezeichnete Bilder, in denen sich etwas bewegt, ein eigenes Foto zum Verschieben und Vergrößern oder schlicht in der Farbe aus dem Profil.'],
      ['new', 'Gesundheit: Der Trinkbalken steht aufrecht, füllt sich mit Wasser und zeigt, wie viel du bis jetzt getrunken haben solltest. Daneben liegen deine drei häufigsten Getränke. Jede Kachel hat ein Zahnrad mit ihren Einstellungen.'],
      ['new', 'Gesundheit: Erwachsene können einzelne Werte für die anderen Erwachsenen freigeben und sich gegenseitig anfeuern. Kinder sehen diese Werte nie.'],
      ['info', 'Ans Trinken wird nur noch erinnert, wenn du hinter deinem Plan liegst.'],
      ['info', 'Add-ons können eigene Kacheln auf die Familienseite bringen.']
    ]
  },
  {
    v: '2.10', date: '31.12.2026', title: 'Zwei-Faktor-Anmeldung und mehr Sicherheit',
    points: [
      ['new', 'Zwei-Faktor-Anmeldung, freiwillig für jedes Profil: Einstellungen → Mein Profil. Auf neuen Geräten fragt pinn. nach dem Passwort zusätzlich nach einem Code aus einer Authenticator-App. Dazu gibt es Ersatzcodes, und ein Admin kann sie ausschalten, wenn ein Handy verloren geht.'],
      ['fix', 'Mitteilungen und der Start ohne Verbindung ließen sich seit 2.2.0 auf neu eingerichteten Geräten nicht mehr einschalten. Das geht wieder.'],
      ['info', 'Die Schriften kommen jetzt von pinn. selbst und nicht mehr von Google.'],
      ['info', 'Mehr Schutz für alle, die pinn. aus dem Internet erreichbar machen: Der Browser führt nur noch Code von pinn. aus, fremde Webseiten können keine Antworten lesen, und zu viele Anfragen von einer Adresse werden gebremst. Das Heimnetz ist davon nicht betroffen.'],
      ['fix', 'Eine ungenutzte Standard-Tabelle der Datenbank ist gesperrt und der Zwischenspeicher der Karte begrenzt. PocketBase und die Grundlage der Container sind auf einem aktuellen Stand.'],
      ['fix', 'Fehlermeldungen beim Anmelden erscheinen in der Sprache der App statt auf Englisch.'],
      ['info', '2.10.1: In den Einstellungen öffnen „Zwei-Faktor-Anmeldung“ und „Passwort ändern“ direkt ihr Fenster. „Abmelden“ wird beim ersten Tippen rot, das zweite Tippen meldet ab. Danach fragt pinn. auf diesem Gerät wieder nach dem Code.'],
      ['fix', '2.10.1: Das Abmelden bleibt nicht mehr hängen, wenn der Browser nicht antwortet. Ist die KI beim Einlesen eines Rezepts nicht erreichbar, nennt pinn. den Grund.']
    ]
  },
  {
    v: '2.9', date: '28.12.2026', title: 'Rückgängig, Papierkorb, Schnelleingabe',
    points: [
      ['new', 'Löschen ohne Nachfrage: Statt „Wirklich löschen?“ erscheint unten kurz „Rückgängig“. Das gilt für Aufgaben, Termine, Listen, Vorrat, Einkauf, Räume, Buchungen, Dokumente und Rezepte.'],
      ['new', 'Papierkorb unter Einstellungen → Mein Profil: Gelöschtes lässt sich 30 Tage lang zurückholen. Jeder sieht die eigenen Einträge, Admins auch die der anderen, außer den privaten. Gelöschte Rezepte bleiben jetzt ebenfalls 30 statt 7 Tage.'],
      ['new', 'Schnelleingabe: „Zahnarzt Max Dienstag 15 Uhr“ tippen, pinn. macht einen Termin oder eine Aufgabe daraus. Es gibt sie als Kachel auf der Übersicht und oben in den Fenstern für Termine und Aufgaben, in allen Sprachen und ohne KI.'],
      ['new', 'Kalender: Auf eine freie Zeit tippen legt dort einen Termin an. Termine lassen sich verschieben, mit der Maus direkt, mit dem Finger nach kurzem Halten. In Timeline und Split View geht das auch zu einer anderen Person.'],
      ['new', 'pinn. warnt beim Eintragen, wenn jemand schon einen anderen Termin hat. Bei Terminen von Kindern gibt es dazu „Bringt“ und „Holt ab“: pinn. prüft, ob die Person Zeit hat, und sagt ihr Bescheid.'],
      ['new', 'Aufgaben: Teilschritte zum Abhaken, ein Foto und „Auf morgen“ mit einem Tipp.'],
      ['new', 'Ruhezeit unter Einstellungen → Benachrichtigungen: Mitteilungen warten bis zum Ende der Ruhezeit und kommen dann als eine. SOS und Warnungen vor Rauch, Gas und Wasser kommen immer sofort, ebenso Erinnerungen mit eigener Uhrzeit.'],
      ['new', 'Neue Mitglieder per QR-Code einladen: Code scannen, eigenes Passwort wählen, fertig. Der Code gilt 48 Stunden und nur einmal.'],
      ['info', 'Wiederkehrende Termine, Reisen, volle Einkaufslisten und Verträge fragen vor dem Löschen weiter nach, weil daran mehr hängt. Zurückholen lassen sie sich trotzdem.'],
      ['fix', '2.9.1: Mit der Menüleiste am unteren Rand war das Eingabefeld in den Listen und im Chat verdeckt. Es steht jetzt direkt über der Leiste.'],
    ],
  },
  {
    v: '2.8', date: '28.12.2026', title: 'Herunterziehen zum Aktualisieren, Standort für Add-ons',
    points: [
      ['new', 'Am Handy und Tablet oben auf einer Seite herunterziehen: pinn. lädt alles neu, was dort steht. Die Kalender von iCloud, Google und CalDAV werden dabei sofort abgeglichen. Danke an nachomagic für die Idee.'],
      ['new', 'Übersicht und Kalender merken sich auf jedem Gerät die zuletzt gewählte Ansicht, also Tag, Woche, Monat oder Jahr und Kalender, Liste, Timeline oder Split View. Am Handy startet der Kalender damit nicht mehr immer mit dem Tag.'],
      ['info', 'Die Einstellung „Standard-Ansicht für Termine“ gibt es nicht mehr. Was dort eingestellt war, gilt weiter, bis du im Kalender eine andere Ansicht wählst.'],
      ['new', 'Standort für Add-ons: Jede Person entscheidet für jedes Add-on selbst, ob es den eigenen Standort bekommt, und wird einmal gefragt. Ohne Zustimmung bekommt es nichts, auch wenn du mit der Familie teilst. Ein Add-on, das nur für dich selbst gedacht ist, kann den Standort auch bekommen, ohne dass die Familie ihn sieht. Für Kinder legen die Eltern es fest oder überlassen es dem Kind. Dafür braucht es Ortung 2.1.0. Danke an Blacky25 für den Vorschlag.'],
      ['new', 'Einstellungen → Familie → Ortung: Hier steht jetzt alles, was man bei der Ortung einstellen kann, also eigener Standort, Add-ons, Orte und Geräte. Das Zahnrad unter Familie → Ortung führt direkt dorthin.'],
      ['new', 'Karte im Vollbild: Der Knopf mit den zwei Pfeilen öffnet sie, das ✕ oben schließt sie. Verfolgen, Spur und Personen stehen dabei oben über der Karte. Die Stecknadel 📍 springt zurück zu den aktuellen Standorten.'],
      ['new', '2.8.1: In der Übersicht steht das Datum jetzt ausgeschrieben als Überschrift über dem Kalender. Ein neuer Knopf darunter schaltet zwischen Tag, Woche, Monat und Jahr um, auch am Handy.'],
      ['fix', '2.8.1: Woche am Handy: Timeline und Split View werden wieder als solche gezeigt, die Liste gibt es nur noch bei den Ansichten Kalender und Liste.'],
      ['info', '2.8.1: Samstage sind im Kalender leicht grau, Sonntage leicht blau hinterlegt.']
    ],
  },
  {
    v: '2.7', date: '27.12.2026', title: 'Google Kalender ohne Ablauf, Filter für Listen',
    points: [
      ['new', 'Google Kalender: Mit einem Dienstkonto bleibt die Verbindung bestehen, statt nach 7 Tagen zu enden. Unter Einstellungen → Kalender → Kalender hinzufügen → Google steht eine Anleitung Schritt für Schritt. Wer schon verbunden ist, kann dort wechseln, die Kalender bleiben dabei in pinn. Danke an nachomagic für die Idee.'],
      ['new', 'Geschenklisten: Wer etwas schenkt, lässt sich jetzt auch als Name eintippen, zum Beispiel Oma. pinn. schlägt beim Tippen passende Namen vor.'],
      ['new', 'Listen: Filter lassen sich kombinieren. Bei Geschenken nach Schenkenden, Beschenkten und Stand, auch in der Übersicht „Wer schenkt was“ über alle Listen. Bei Packlisten, Checklisten und Ideen nach Bereich und offen oder erledigt. Danke an nachomagic für den Vorschlag.'],
      ['info', 'Die Google-Anmeldung läuft für bestehende Verbindungen weiter. Neu braucht man sie nur noch für Google-Kontakte.'],
      ['fix', 'Add-ons aus einer ZIP, die in alle Sprachen übersetzt sind, waren nur in englischen Profilen zu sehen. Jetzt erscheinen sie überall, auch die schon hochgeladenen. Danke an Blacky25 für die Meldung.'],
      ['new', '2.7.1: Andere Add-ons können jetzt die geteilten Standorte aus dem Add-on „Ortung“ nutzen. pinn. zeigt das vor dem Einschalten an, und wer seinen Standort nicht teilt, bleibt unsichtbar. Dafür braucht es Ortung 2.0.1. Danke an Blacky25 für den Vorschlag.'],
      ['fix', '2.7.1: Die Wochenvorschau zeigt jetzt die geplanten Einnahmen und Ausgaben der kommenden Woche samt Saldo, auch einzelne Buchungen mit einem Datum in der Zukunft. Vorher stand dort nur die Summe der letzten Woche, oft also 0.']
    ],
  },
  {
    v: '2.6', date: '27.12.2026', title: 'Add-ons aus der Community',
    points: [
      ['new', 'Add-ons aus der Community haben jetzt feste Regeln: Unter Einstellungen → Add-ons steht, von wem sie sind („Garden by …“), für welche Sprachen und Länder sie gemacht sind, und ein Link zur Diskussion auf GitHub. Eingespielt werden sie als ZIP.'],
      ['new', 'Ist ein Add-on nur für bestimmte Sprachen oder Länder gemacht, bleibt es in anderen Profilen ausgeblendet. Unter Einstellungen → Add-ons kann jeder für sich alle anzeigen lassen. Wer kein Admin ist, sieht den Schalter, sobald es ein solches Add-on gibt.'],
      ['new', 'Für alle, die selbst ein Add-on bauen: Das Werkzeug pinn-addon.js legt das Grundgerüst an, prüft es und packt die ZIP. Es liegt auf GitHub im Ordner addons.'],
      ['info', 'pinn. prüft Community-Add-ons beim Hochladen: Englische Texte müssen dabei sein, Texte und Daten dürfen sich nicht mit denen von pinn. überschneiden. Kommt ein Add-on mit gleicher ID von jemand anderem, fragt pinn. nach.']
    ],
  },
  {
    v: '2.5', date: '26.12.2026', title: 'Neues Logo',
    points: [
      ['new', 'pinn. hat ein neues Logo: ein Kalender mit dem Schriftzug „pinn.“ – als App-Symbol, im Browser-Tab, bei den Mitteilungen, auf der Anmeldeseite und oben neben dem Familiennamen (hell und dunkel).'],
      ['info', 'Das Symbol auf dem Startbildschirm ändert sich nicht von selbst: pinn. dort einmal entfernen und neu hinzufügen.'],
      ['fix', '2.5.1: Das Detailfenster eines Termins ragt nicht mehr unten aus dem Bildschirm. Ist es höher als der Bildschirm, kann man darin scrollen. Danke an Blacky25 für die Meldung.']
    ],
  },
  {
    v: '2.4', date: '26.12.2026', title: 'Kontakte: das Adressbuch der Familie',
    points: [
      ['new', 'Neues Add-on „Kontakte“ (Einstellungen → Add-ons): Jeder wählt selbst, welche Kontakte aus iCloud, Google, CardDAV oder einer Datei dazukommen. Mit mehreren Nummern und Adressen je Person, Suche nach Doppelten, Allergien und Geschenkideen. Am Tablet zeigt ein QR-Code die Nummer zum Anrufen.'],
      ['new', 'Kontakte: Notfallnummern stehen unter dem SOS-Knopf. Beim Notfallpass, bei Haustieren und im Termin schlägt pinn. beim Tippen passende Kontakte vor, Termine bekommen einen Knopf „Route“.'],
      ['new', 'Kontakte: Auf Wunsch schreiben Erwachsene Kontakte der Familie auch in ihr eigenes Konto. Ein Admin kann statt des pinn.-Adressbuchs auch sein eigenes Konto als Familienadressbuch nehmen.'],
      ['new', '2.4.1: Die Kachel „Geburtstage“ zeigt jetzt die Geburtstage der Familienmitglieder (Geburtsdatum aus dem Notfallpass), auch ohne verbundenes Konto.'],
      ['info', '2.4.1: pinn. liest selbst keine Geburtstage mehr aus iCloud- oder Google-Kontakten. Dafür gibt es das Add-on „Kontakte“, dort stehen jetzt auch die Einstellungen der Kachel. Unter Einstellungen → Kalender entfällt der Abschnitt „Geburtstage“.'],
      ['fix', 'Google-Konto der Familie: Beim Verbinden kam eine Fehlermeldung, obwohl es geklappt hatte. Und „Daten zurückholen“ bei Add-ons ließ einzelne Einträge aus.'],
    ],
  },
  {
    v: '2.3', date: '25.12.2026', title: 'Kalender „Nur ansehen“',
    points: [
      ['new', 'Kalender lassen sich auf „Nur ansehen“ stellen: Einstellungen → Kalender → Bearbeiten. Alle sehen ihn weiter, aber niemand kann darin von Hand Termine anlegen, ändern oder löschen. Umstellen kann das nur, wer den Kalender angelegt hat. Danke an Blacky25 für den Vorschlag.'],
      ['info', 'Add-ons wie der Dienstplan oder die Arzttermine aus Baby schreiben weiter in solche Kalender.'],
    ],
  },
  {
    v: '2.2', date: '25.12.2026', title: 'Home Assistant als Hausbild, Kategorien je Laden',
    points: [
      ['new', 'Home Assistant 2.1.0: Über den Räumen steht jetzt dein Haus. Fenster leuchten mit dem Licht, Tür, Garage, Rollläden und Roboter bewegen sich mit, Tag, Nacht und Wetter stimmen. Antippen öffnet den Raum oder das Gerät.'],
      ['new', 'Home Assistant 2.1.0: Solaranlage, Windrad, Speicher, Wallbox, Wärmepumpe und Stromnetz mit aktuellen Werten. pinn. erkennt die Sensoren selbst, unter ⚙️ lassen sie sich ändern.'],
      ['new', 'Home Assistant 2.1.0: Warnungen bei Rauch, Gas und Wasser. Auf Wunsch auch bei der Türklingel, bei offenen Fenstern während die Heizung läuft und wenn niemand zu Hause ist, aber noch etwas offen oder an ist. Dazu eine Wandansicht fürs Tablet, eine Kachel für die Übersicht und dein eigenes Dashboard aus Home Assistant.'],
      ['new', 'Einkauf: Jeder Laden kann eine eigene Reihenfolge der Kategorien bekommen. Du findest sie beim Bearbeiten der Liste. Ohne eigene Reihenfolge gilt weiter die aus den Einstellungen.'],
      ['info', 'Hilfe: Das Kapitel „Add-ons“ erklärt jetzt Rechte, eigene Add-ons als ZIP und den Weg zurück zur vorigen Version.'],
    ],
  },
  {
    v: '2.1', date: '25.12.2026', title: 'Kalender für ausgewählte Personen',
    points: [
      ['new', 'Kalender lassen sich jetzt auch nur mit bestimmten Personen teilen: Unter Einstellungen → Kalender gibt es neben „Für mich“ und „Familie“ die Spalte „Auswahl“. Wer angetippt ist, sieht den Kalender und kann Termine eintragen. Alle anderen sehen nichts davon, auch Familien-Admins nicht.'],
      ['new', 'Änderungen aus iCloud, Google und CalDAV holt pinn. jetzt auch beim Öffnen der App, nicht mehr nur alle 15 Minuten.'],
      ['new', 'Einrichtung: Wer schon eine eigene Adresse mit HTTPS hat, trägt sie einfach ein. DuckDNS und die Schritte für den Router entfallen dann. „Überspringen“ ist jetzt ein richtiger Knopf, und der Hinweis zu fehlendem HTTPS erscheint nur noch, wenn es wirklich fehlt.'],
      ['new', 'Docker: Mit PUID und PGID läuft pinn. auf Wunsch nicht mehr als root. Ohne diese Angaben bleibt alles wie bisher.'],
      ['info', 'Läuft die Verbindung zu Google jede Woche ab, erklärt pinn. jetzt den Grund. Sprache & Widgets 2.0.1 kennt die Kalender für ausgewählte Personen.'],
    ],
  },
  {
    v: '2.0', date: '13.12.2026', title: 'pinn. 2.0: Der Code spricht jetzt Englisch',
    points: [
      ['info', 'Für Entwickler: Alle Funktionen, Variablen und Konstanten im Code haben jetzt englische Namen. So finden sich alle leichter zurecht, die mithelfen wollen. Danke für den Vorschlag auf GitHub. In der App ändert sich nichts.'],
      ['info', 'Neue Datei MIGRATION-2.0.md (anfangs GLOSSARY.md): Sie zeigt, welcher alte Name zu welchem neuen geworden ist. Alte Namen in der App werden auf die neuen umgeleitet. Selbst gebaute Add-ons mit eigenem Server-Teil müssen trotzdem angepasst werden, die Datei zeigt, was zu tun ist.'],
      ['new', 'Meldungen des Servers erscheinen in der Sprache der App – zum Beispiel bei Anmeldung, Profilen, Familien-Dashboard, Kassen, Kalendern, Müllkalender, Smarthome, Aufgaben, Geburtstagen, Dokumenten, Datenexport, Sicherungen und Updates. Bisher kamen viele davon nur auf Deutsch. Auch Mitteilungen aufs Handy (zum Beispiel SOS) und Sicherheitswarnungen kommen jetzt vollständig in deiner Sprache.'],
      ['info', 'Auch die Dateien von pinn. heißen jetzt englisch, zum Beispiel js/tasks.js statt js/aufgaben.js und pinn-maintenance.sh statt pinn-wartung.sh. Das Update räumt die alten Dateien auf. Die alten Pfade der Server-Module und pinn-wartung.sh leiten weiter, damit ältere Add-ons und Container laufen.'],
      ['info', 'Auch die Datenbank hat jetzt englische Namen, zum Beispiel „tasks“ statt „aufgaben“ und „family“ statt „familie“ – ebenso die Bereiche, gespeicherte Werte wie Rollen und die Einstellungen darin. Das Update stellt alles beim ersten Start um, deine Daten bleiben erhalten. Gespeicherte Bilder von Rezepten werden weiter gefunden.'],
      ['info', 'Auch die Server-Adressen sind jetzt englisch, zum Beispiel /api/pinn/tasks statt /api/pinn/aufgaben. Die alten Adressen funktionieren weiter und antworten wie bisher – für App-Fenster, die beim Update noch offen sind, für ältere Add-ons und für eingerichtete Kurzbefehle oder Kalender-Abos.'],
      ['info', 'Automatische Haushaltsaufgaben (zum Beispiel „Restmüll rausbringen“) und Namen, die pinn. selbst vergibt (zum Beispiel „Haushaltskasse“), werden jetzt auf Englisch gespeichert und in jeder Sprache übersetzt angezeigt. Bestehende Aufgaben werden weiter erkannt, nichts kommt doppelt.'],
      ['info', 'Für Entwickler: Auch die Antworten des Servers und die Anfragen der App nutzen jetzt englische Namen, zum Beispiel „list“ statt „liste“ und „error“ statt „fehler“ – ebenso die Adress-Parameter (?family= statt ?familie=) und Kopfzeilen. Ältere Add-ons bekommen die bisherigen Namen weiter mitgeliefert. Die KI (Gemini) bekommt ihre Anweisungen jetzt durchgehend auf Englisch. Die Anleitung zur Apple-Automation nennt jetzt die Schlüssel „actions“, „shortcut“ und „input“; bereits eingerichtete Kurzbefehle laufen unverändert weiter.'],
      ['info', 'Auch was pinn. auf deinem Gerät speichert, heißt jetzt englisch – zum Beispiel Sprache, Menü-Sperre, Entsperren, Zwischenspeicher und noch nicht gesendete Änderungen. Beim ersten Start zieht die App alles einmal um, nichts geht verloren.'],
      ['info', 'Auch feste Werte in deinen Daten sind jetzt englisch, zum Beispiel Müllarten, Wochentage, Mahlzeiten, Vorrats-Kategorien und Lagerorte, Läden, Finanz-, Vertrags- und Dokument-Kategorien, Depots, Belohnungen der Kinder, die Hinweise in der Glocke und die Links in Mitteilungen. Das Update stellt sie beim ersten Start um. Ältere Sicherungen und Datenexporte werden weiter verstanden.'],
      ['info', 'Auch Sicherungen, Updates, der Datenexport und die Einrichtung arbeiten jetzt mit englischen Namen. Neue Sicherungen heißen zum Beispiel …_manual statt …_manuell, der Export legt die Ordner data/ und files/ an, die Einrichtung speichert in konfig/setup.json. Ältere Sicherungen, Exporte und Einstellungen werden weiter erkannt, auch während des Updates.'],
      ['info', 'Auch deine persönlichen Einstellungen (Sprache, Region, Währung, Notrufnummern, automatischer Dunkelmodus), die Zeiten der Kinderseite, die Gerätetypen im Smarthome und die automatisch angelegten Verträge werden jetzt englisch gespeichert. Das Update stellt sie beim ersten Start um, ältere Sicherungen werden weiter verstanden.'],
      ['info', 'Auch die Dateien, die pinn. neben der Datenbank ablegt (Merker für Mitteilungen, Zeitzonen, Geburtstage, Kalender, Kartenkacheln, Ferien), heißen jetzt englisch, ebenso das Geräte-Cookie und die Namen der Datenbank-Indizes. Das Update übernimmt alles beim ersten Start, niemand wird abgemeldet, keine Mitteilung kommt doppelt. Der Schlüssel für Apple- und Google-Zugänge bleibt zusätzlich unter dem alten Namen als Reserve liegen.'],
      ['info', 'Für Entwickler: Auch die Namen der Seiten sind jetzt englisch (zum Beispiel „lists“ statt „einkauf“, „finance“ statt „finanzen“), ebenso die Kacheln der Übersicht, die Shortcuts, die Reiter der Finanzen und die Schritte der Einrichtung. Deine Menüleiste, Kachel-Reihenfolge, Shortcuts, Gast-Sperren, Menü-Sperren und Links aus Widgets bleiben erhalten – das Update stellt sie beim ersten Start um.'],
      ['info', 'Für Entwickler: Auch die Element-IDs, CSS-Klassen und internen Werte der App sind jetzt englisch (zum Beispiel „wasteCard“ statt „muellCard“, „fund-row“ statt „kasse-row“). Add-ons, die Elemente der App über ihre alten Namen suchen, brauchen ein Update. Die Gruppen der Einstellungen für Add-on-Karten (zum Beispiel „alltag“) werden weiter verstanden.'],
      ['info', 'Für Entwickler: Auch die Textschlüssel der Übersetzungen sind jetzt englisch (zum Beispiel „help.ch.overview“ statt „help.ch.uebersicht“, „std.unit.piece“ statt „std.unit.stueck“), ebenso die Texte von Einrichtung und Datenexport und das Format des Versions-Logs. Im Terminal des Versions-Logs heißen die Befehle jetzt nur noch englisch, zum Beispiel „list“ und „latest“. Was sich geändert hat, steht in GLOSSARY.md.'],
      ['fix', 'Kleinigkeiten: Die Müll-Termine auf dem Familien-Dashboard zeigen jetzt die Farbe der Müllart. „Falsche PIN“, „Falsches Passwort“ und die Passwort-Regeln erscheinen in der Sprache der App. Beim eigenen Banner-Foto verschiebt der Regler die Vorschau wieder sofort. Eine neu angelegte Haushaltskasse bekommt wieder ihr Symbol und ihre Farbe. Hinweise zu neuen Dokumenten erreichen keine Gäste mehr. Termine aus einem verbundenen Apple-Kalender werden in den Termin-Details wieder als solche erkannt.'],
      ['fix', '2.0.1: Nach dem Update auf 2.0.0 ließ sich niemand mehr anmelden („Diese Familie gibt es nicht“, auch der Hauptadmin nicht), weil die Datenbank beim ersten Start nicht auf die neuen Namen umgestellt wurde. Das passiert jetzt beim nächsten Start, deine Daten waren nie weg. Außerdem richtet eine neue Installation die Ablage für Vertragsdokumente wieder richtig ein.'],
      ['info', '2.0.2: Die Add-ons bekommen englische Namen, zum Beispiel „polls“ statt „abstimmung“. Den Anfang machen Terminabstimmung, Ausleihe und Jahresrückblick in Version 2.0.0, die übrigen folgen. pinn. ersetzt die alten Fassungen selbst durch die neuen – eingeschaltet oder ausgeschaltet wie vorher, deine Daten bleiben. Unter Einstellungen → Add-ons steht bei Add-ons, die noch nicht an pinn. 2.0 angepasst sind, ein Hinweis.'],
      ['info', '2.0.2 für Entwickler: Katalog jetzt addons/catalog.json, das Manifest nennt mit „former“ die frühere ID und umbenannte Sammlungen. Der Zustand der Add-ons liegt jetzt unter pb_data/pinn_addons, die Manifeste unter pb_hooks/addons. Kleinigkeiten: Restliche deutsche Server-Protokollzeilen sind jetzt englisch, Add-on-Kapitel der Hilfe stehen wieder vor „Suche“.'],
      ['info', '2.0.3: Weitere Add-ons auf pinn. 2.0 umgestellt – Chat, Dienstplan (heißt jetzt „shifts“), Gesundheit („health“) und Baby, je in Version 2.0.0. pinn. holt sie selbst, auch wenn „Automatisch aktuell halten“ aus ist, und benennt ihre Daten um, ohne etwas zu verlieren. Ältere Chat-Nachrichten bleiben lesbar.'],
      ['info', '2.0.3 für Entwickler: Neue Tabelle MIGRATION-2.0.md (dazu migration-2.0.json) zeigt alles, was zu was geworden ist – für eigene Add-ons. Kleinigkeiten: Notrufnummern im Code englisch, Fehler „Kalender nicht gefunden“ mit Code, Schnellfenster der Gesundheit öffnen wieder, Einstellungs-Karten von Add-ons (z. B. Dienstplan) gibt es auch für Mitglieder ohne Admin-Rechte.'],
      ['info', '2.0.4: Weitere Add-ons auf pinn. 2.0 umgestellt – Sprache & Widgets („voice“), Sicherheit („security“), Pinnwand („board“) und Kinderseite & Sterne („kids“), je in Version 2.0.0. Persönliche Sprach-Links, Siri-Kurzbefehle und Widgets funktionieren unverändert weiter, Zettel, Fotos, Gruppen und Sterne bleiben. Einträge von Add-ons in der Glocke (z. B. neue Zettel) werden wieder angezeigt.'],
      ['info', '2.0.4 für Entwickler: Tageszeiten der Kinderaufgaben und Push-Kennungen der Pinnwand sind jetzt englisch (Schema-Schritt 12 schreibt gespeicherte Werte um). Kleinigkeiten: Taschengeld-Belohnungen der Sterne werden wieder gebucht, Statuskachel der Sicherheit aktualisiert sich wieder, Glocken-Symbole für Pinnwand, Gesundheit, Sicherheit, Abstimmung und Ausleihe.'],
      ['info', '2.0.4: Vier weitere Add-ons auf pinn. 2.0 umgestellt – Ortung („location“), Fahrzeuge („vehicles“), Schule & Kita („school“) und Home Assistant, je in Version 2.0.0. Geräte, Orte, Spuren, Läden, Fahrzeuge, Fahrtenbuch, Stundenpläne und Räume bleiben. In „Traccar Client“ musst du nichts ändern, die eingetragene Adresse gilt weiter.'],
      ['fix', '2.0.4: Das Foto von Stundenplan oder Elternbrief füllt das Formular wieder aus (brach seit 2.0.0 mit einem Fehler ab). Gesperrte Bereiche blenden ihre Shortcuts wieder aus. Kleinigkeiten: Push-Mitteilungen zum geteilten Standort kommen in deiner Sprache, Fehlermeldungen der Ortung ebenfalls, der Laden der Essensplanung wird beim Ankommen wieder erkannt.'],
      ['info', '2.0.4 für Entwickler: gespeicherte Werte von Schule, Fahrzeugen und Ortung sind englisch (Schema-Schritt 13), Adressen /api/pinn/location/… und /api/pinn/whereareyou; die alten gelten weiter.'],
      ['info', '2.0.4: Die letzten beiden Add-ons sind auf pinn. 2.0 umgestellt – Haustiere („pets“) und Zuhause („home“), je in Version 2.0.0. Damit sind alle 17 Add-ons umgestellt. Tiere, Tagebuch, Wohnungen, Rechnungen, Mängel, Zähler, Pflanzen und Wartungsplan bleiben.'],
      ['fix', '2.0.4: Erinnerungen für Haustiere (Vorsorge, Geburtstag, Futterautomat) kommen wieder. Kleinigkeiten: Die Seite Zuhause aktualisiert sich wieder nach Änderungen an Dokumenten, Verträgen und Kassen, Müll- und Abwassergebühren bekommen wieder ihren Vertrag, Energie, Versicherung und Kredit stehen in der Kostenübersicht in der richtigen Gruppe, und Nebenkosten zählen dort auch mit, wenn die Miete einen Vertrag hat.'],
      ['info', '2.0.4 für Entwickler: gespeicherte Werte von Haustieren und Zuhause sind englisch (Schema-Schritt 14, Links „home:“ statt „haus:“), ebenso die Zustände von Verträgen (active, cancelled, ended) und homeSunTimes (sunrise, sunset).'],
      ['fix', '2.0.4: Eigene Kalender zeigen ihre Farbe wieder im Kalender. Hochgeladene Kündigungsbestätigungen haken die Kündigung im Vertrag wieder ab. Add-ons, die andere Add-ons brauchen, lassen sich nach der Rückfrage wieder ein- und ausschalten. Kleinigkeiten: Das Familien-Dashboard auf demselben Gerät neu einzurichten legt kein zweites Gerät mehr an, nur lesbare Kalender sind in der Auswahl wieder gekennzeichnet, behobene Mängel erscheinen im Chat nicht mehr zur Auswahl, falscher Hinweis auf eine fehlende Datei beim Installieren entfernt.'],
      ['info', '2.0.4 für Entwickler: Aufgeräumt. GLOSSARY.md ist weg, alles steht in MIGRATION-2.0.md, jetzt auch die Schlüssel in gespeicherten Daten und im Gerätespeicher. Anleitungen für Mitwirkende und Add-ons sind auf dem Stand von 2.0. Die letzten deutschen Werte in den Daten sind englisch (Schema-Schritt 15), Rollen in der Server-Schnittstelle für Add-ons ebenfalls. Setup-Skript und Prüfungen nutzen englische Namen.'],
      ['fix', '2.0.5: Private Add-ons, die du als ZIP hochlädst, benennen ihre Daten beim Umstieg auf pinn. 2.0 jetzt auch um. Bisher ging das nur bei Add-ons aus dem Katalog, die alten Einträge fehlten dann in der neuen Version. Wer schon hochgeladen hat: pinn. holt es nach dem Update selbst nach, solange in der neuen Version noch nichts eingetragen ist. Eine private ZIP mit neuer Add-on-ID ersetzt jetzt die alte Fassung.'],
      ['info', '2.0.5: Richtiggestellt: Selbst gebaute Add-ons für pinn. 1.x laufen auf 2.0 nicht alle von allein weiter. Wer eins mit eigenem Server-Teil hat, passt es selbst an. MIGRATION-2.0.md beschreibt das jetzt Schritt für Schritt, auch mit Hilfe einer KI. Die 17 Add-ons aus dem Katalog sind fertig umgestellt.'],
      ['fix', '2.0.6: Einkaufsliste: Selbst gewählte Kategorien von Artikeln gelten wieder. Seit dem Update auf 2.0 hat pinn. sie nicht mehr erkannt. Nur wer einen Artikel seitdem mit „Automatisch“ neu gespeichert hat, muss die Kategorie noch einmal wählen.'],
      ['new', '2.0.6: Die Einkaufsliste erkennt die Kategorie jetzt in allen 20 Sprachen der App, bisher ging das nur auf Deutsch. Auch bei Zutaten aus dem Essensplan lässt sich die Kategorie jetzt ändern: Zutat lange drücken und auswählen. pinn. merkt sie sich für die ganze Familie.'],
    ],
  },
  {
    v: '1.192', date: '11.12.2026', title: 'pinn. öffnet sich für Add-on-Entwickler',
    points: [
      ['new', 'Add-ons können eigene Knöpfe für die Menüleiste unten anbieten, zum Beispiel ein Kurzfenster. Du wählst sie unter Einstellungen → Menüleiste wie ein Menü, sie stehen auch unter „Mehr“. Add-ons können außerdem eine Zahl oder einen Punkt an ihren Menüpunkt setzen.'],
      ['new', 'Add-ons, die auf anderen Add-ons aufbauen: pinn. lädt die Grundlage zuerst und fragt beim Einschalten, ob sie mit eingeschaltet werden soll. Schaltest du eine Grundlage aus, fragt pinn., ob die darauf aufbauenden Add-ons mit ausgehen.'],
      ['new', 'Vor dem Einschalten zeigt pinn., was ein Add-on darf, zum Beispiel Aufgaben anlegen oder Mitteilungen senden. Fehler in Add-ons landen mit Namen im Fehlerprotokoll (Bereich „Add-ons“). Eigene Add-ons zum Ausprobieren lädst du unter Einstellungen → Add-ons als ZIP hoch.'],
      ['info', 'Für Entwickler: feste Schnittstelle zum Kern (pinnAddon.api im Browser, pinn-schnittstelle.js auf dem Server) mit Ereignissen wie „Aufgabe erledigt“ oder „Artikel abgehakt“ (Schnittstelle 12).'],
      ['fix', 'Kleinigkeiten: Bei Geburtstagen von heute schien „Ausblenden“ durch und überdeckte „Heute“. Das Finanz-Symbol zeigt jetzt die eingestellte Währung im Kreis. Schalter und Rollläden aus Home Assistant haben ihr Symbol.'],
      ['new', '1.192.1: Per ZIP lassen sich installierte Add-ons jetzt auch aktualisieren oder reparieren. pinn. vergleicht vorher und zeigt, was sich ändert. Die vorherige Version bleibt als Sicherung, mit „Zurück zu Version …“ springst du zurück. Add-ons von GitHub bleiben dabei mit GitHub verbunden.'],
      ['fix', '1.192.2: Ausgeschaltete Add-ons mit eigenem Bereich (z. B. Schule & Kita, Haustiere) zeigen nach „Daten löschen“ nicht mehr „Noch 1 Eintrag vorhanden“, leere Bereiche zählen nicht mehr mit. Auf Android-Tablets im Querformat schließt sich in der installierten App die Tastatur nicht mehr sofort, weil die Seite beim Tippen nicht mehr neu aufgebaut wird.'],
    ],
  },
  {
    v: '1.191', date: '09.12.2026', title: 'Baby: Baden, Aktivitäten, Meilensteine, Warnungen und Kinderzimmer',
    points: [
      ['new', 'Baby 1.2.0: Neue Reiter „Baden“, „Aktivitäten“ und „Meilensteine“. Baden mit einem Tipp (Vollbad, Waschen, Abwischen, mit Seife oder Shampoo), Aktivitäten mit Stoppuhr oder nachtragen, Meilensteine mit Vorschlägen und dem Alter des Kindes dazu. Alle drei lassen sich je Kind ein- und ausschalten.'],
      ['new', 'Baby 1.2.0: Im Reiter „Medizin“ gibt es jetzt Gaben: Name, Dosis, Einheit und ein Mindestabstand. „Gabe“ trägt dieselbe Medizin mit einem Tipp noch einmal ein und zeigt, ab wann die nächste Gabe frühestens möglich ist. Der Abstand erinnert nur, er sperrt nichts.'],
      ['new', 'Baby 1.2.0: Warnschwellen je Kind (zum Beispiel „seit 4 Stunden nicht gefüttert“, „seit 4 Stunden keine neue Windel“). Die Warnung erscheint auf der Übersicht und als Mitteilung. Solange das Kind schläft, gibt es keine Fütterungswarnung.'],
      ['new', 'Baby 1.2.0: Mitteilung, wenn jemand anderes etwas einträgt oder ein Schlaf beginnt oder endet. Jede Person stellt im Kind-Popup selbst ein, was sie bekommen möchte.'],
      ['new', 'Baby 1.2.0: Kinderzimmer-Ansicht für die Nacht: dunkel, große Uhr, große Knöpfe für Fütterung, Abpumpen, Windel und Schlaf, der Bildschirm bleibt an. Sie öffnet sich mit einem Tipp auf das Familienmitglied, das mit dem Baby verknüpft ist. Danach brauchst du die privaten Add-ons „Baby+“ und „Kinderzimmer“ nicht mehr.'],
      ['info', 'Für Entwickler: Add-ons können die Kinderseite eines Familienmitglieds übernehmen (Schnittstelle 11, Dienste „kidpage.*“).'],
    ],
  },
  {
    v: '1.190', date: '09.12.2026', title: 'Arzttermine fürs Baby',
    points: [
      ['new', 'Baby 1.1.0: Neuer Reiter „Medizin“. Ärzte des Kindes mit Telefon und Adresse, dazu Arzttermine mit Anlass. Wer bringt und wer abholt, wählst du aus der Familie oder tippst einen Namen ein, z. B. Oma. Der Termin landet im Familienkalender beim Kind und bei allen, die bringen oder abholen. „Medikamentengabe öffnen“ führt zur Gesundheitsseite des Kindes, „Zurück“ wieder zum Baby.'],
      ['new', 'Kalender: Überlappende Termine liegen jetzt übereinander statt schmal nebeneinander. Der spätere Termin rückt ein Stück nach rechts. Beginnen beide fast gleichzeitig, rutscht sein Text eine Zeile tiefer, damit beide Titel lesbar bleiben.'],
      ['new', 'Dienstplan 2.2.0: In den Einstellungen wählst du, in welcher Ansicht sich der Dienstplan öffnet (Tag, Woche, Monat oder Jahr). Vorausgewählt ist Monat.'],
      ['new', 'Schule & Kita 1.2.0: Bringen und Abholen geht jetzt mit mehreren Personen, auch mit Namen ohne Profil wie Oma.'],
      ['fix', 'Baby: Die Uhrzeiten über dem Ring öffnen das Rädchen wieder mit der eingetragenen Zeit statt mit 00:00. Steht dort noch nichts, ist die aktuelle Uhrzeit vorausgewählt.'],
      ['info', 'Für Entwickler: Kalender-Seiten von Add-ons wählen ihre Startansicht, und Add-ons schreiben Termine mit eigener UID in einen Kalender der Familie (Schnittstelle 10).'],
    ],
  },
  {
    v: '1.189', date: '09.12.2026', title: 'Dienstplan im Alltag',
    points: [
      ['new', 'Dienstplan 2.1.0: Am Handy steht der Kalender oben und die Dienste unten. Die Dienstleiste lässt sich aufklappen – eingeklappt siehst du nur die Dienste als farbige Symbol-Knöpfe (seitlich scrollbar), dazu ＋, Anpassen, Rotation und ⚙️ für die Einstellungen. „Zurück“ aus den Einstellungen führt wieder in den Dienstplan.'],
      ['new', 'Dienstplan: Im Kalender stellst du mit zwei Schiebern ein, ob das Symbol erscheint und ob Kürzel oder der ausgeschriebene Name. Dienste über Mitternacht stehen jetzt nur am Starttag – auf Wunsch an beiden Tagen. Die Jahresansicht färbt die Tage in der Dienstfarbe (bei „Alle“ mit Punkten der anderen).'],
      ['new', 'Dienstplan: Der Kurzbefehl öffnet ein kleines Fenster mit den Schichten von heute und morgen; darunter trägst du deine Schicht für heute, morgen oder übermorgen ein. Wird ein Dienst geändert, wählst du, ob vergangene, künftige, beide oder nur neue Einträge die Änderung übernehmen.'],
      ['info', 'Lädt ein Add-on (Einschalten oder Aktualisieren), zeigt ein Fenster mit Rädchen die Schritte, bis pinn. nach dem Neustart wieder da ist.'],
      ['fix', 'Kleinigkeiten: Pfeile ‹ › neben „Heute“ jetzt auch am Handy; Baby und Kalender-Seiten reichen bis ganz nach unten (rutscht die Menüleiste weg, wächst der Kalender nach); Frei und Krank haben ihr Symbol; im Dienstplan kein Essen mehr in Woche, Monat und Jahr.'],
    ],
  },
  {
    v: '1.188', date: '08.12.2026', title: 'Dienstplan als Add-on',
    points: [
      ['new', 'Neu: Add-on „Dienstplan“ mit eigenem Menüpunkt. Die Seite ist der pinn.-Kalender mit allen Ansichten (Tag, Woche, Monat, Jahr, Timeline, Split View), nur mit Diensten. Dienste mit Symbol, Farbe und Zeiten legst du im Fenster an, Standard-Dienste gibt es mit einem Tipp. Dienst wählen und Tage antippen trägt ein. Die Rotation wiederholt einen Rhythmus bis zu 365 Tage. Dazu kommen die Stunden des Monats und „Gemeinsam frei“. Die erste Fassung hat ein pinn.-Nutzer gebaut und geteilt – danke!'],
      ['new', 'Neu: Der Knopf 🕒 neben dem Ansicht-Knopf blendet die Dienste im Kalender bei der richtigen Person ein, als Symbol, Kürzel oder beides. Unter Einstellungen → Kalender & Alltag → Kalender → Dienstplan legst du fest, mit wem du deinen Plan teilst, und in welchen Kalender (iCloud, Google, CalDAV oder neuer pinn.-Kalender) deine Dienste zusätzlich eingetragen werden.'],
      ['info', 'Rädchen: Beim Baby-Schlaf startet ein neuer Schlaf jetzt bei der aktuellen Uhrzeit statt bei der Zeit des letzten Schlafs (Baby 1.0.3). Vorhandene Einträge öffnen weiter mit ihrer eigenen Zeit.'],
      ['info', 'Für Entwickler: Add-ons können eine Kalender-Seite haben und eigene Einträge und Ebenen-Knöpfe im Kalender anbieten (Schnittstelle 8).'],
      ['new', '1.188.1: Schule & Kita (Add-on 1.1.0): Ein Kind kann jetzt mehrere Einträge haben – Schule, Kita, Hort/Betreuung oder Kurs/Verein, jeder mit eigenem Plan, eigenen Zeiten und eigenem Bringen & Abholen. Hausaufgaben, Elternbriefe und Schließtage ordnest du mit „Gehört zu“ zu. Neu ist auch die A/B-Woche für Stundenpläne, die jede Woche wechseln. Die Karte „Heute / Morgen“ zeigt eine Zeile je Eintrag.'],
      ['fix', '1.188.1: Seiten wie Aufgaben, Einkauf, Familie oder Dienstplan reichen wieder bis ganz nach unten – nach dem Besuch der Übersicht blieb mit der Menüleiste unten ein leerer Streifen. Dienstplan 2.0.1: Neue Dienste und Einträge verschwanden sofort wieder, und übernommene Pläne des alten Add-ons wurden nach einer Minute geleert. Behoben – danke für die genaue Meldung aus der Community. Geleerte Pläne werden beim nächsten Start einmal aus den alten Dateien wiederhergestellt.'],
    ],
  },
  {
    v: '1.187', date: '08.12.2026', title: 'Kalender bis zum Boden, Monat in Timeline und Split View',
    points: [
      ['new', 'Neu: Timeline und Split View gibt es jetzt auch für den ganzen Monat. In der Split View stehen die Tage untereinander, in der Timeline nebeneinander. Man scrollt bis zum 31., beim Öffnen steht heute vorne. Ein Tippen auf einen Tag öffnet ihn in derselben Ansicht.'],
      ['info', 'Neue Termine beginnen jetzt zur aktuellen Uhrzeit, aufgerundet auf 5 Minuten (z. B. 11:27 → 11:30 bis 12:30). Vorher standen sie immer auf 09:00. Ein leeres Feld öffnet das Rädchen ebenso bei „jetzt“, ein ausgefülltes Feld mit seinem Wert. Der Knopf „Jetzt“ nimmt die genaue Uhrzeit.'],
      ['fix', 'Der Kalender in der Übersicht reicht jetzt bis ganz nach unten, auch mit der Menüleiste: Er endet direkt über der Leiste statt mit einem leeren Streifen. Eine Zeile mit vielen Einträgen macht die anderen Zeilen nicht mehr genauso hoch, die Mahlzeiten bleiben sichtbar.'],
    ],
  },
  {
    v: '1.186', date: '07.12.2026', title: 'Medaillen, Müll-Hinweis und Baby-Kurzbefehle',
    points: [
      ['new', 'Neu: Serien & Medaillen. Wer mehrere Tage am Stück alle Aufgaben des Tages erledigt, bekommt eine Medaille – nach 3, 7, 30, 100, 200 und 300 Tagen, nach einem Jahr und dann alle 100 Tage, mit Animation, dem Symbol des Bereichs und der Zahl der Tage. Mit den Add-ons zählen auch Trinkziel, Medikamente und die Routinen der Kinder. Ein- und ausschalten pro Profil unter Einstellungen → Darstellung → Serien & Medaillen.'],
      ['new', 'Neu: Das Familien-Dashboard zeigt auf der Profilauswahl, welche Tonnen heute und morgen abgeholt werden (Einstellungen → Verwaltung → Dashboard, abschaltbar).'],
      ['new', 'Neu: Wecker im Kochmodus stellt man mit dem Rädchen ein (Stunden, Minuten, Sekunden – auch eintippen). Klingelt einer, erscheint oben ein Banner mit ×; der Wecker vibriert, wo das Gerät es kann, und klingelt auf dem iPhone auch im Stumm-Modus (Safari 16.4 oder neuer).'],
      ['new', 'Neu: Baby-Add-on – ein Kurzbefehl je Bereich (Schlaf, Füttern, Windeln, Wachstum, Bauchlage, Temperatur, Notiz) mit kleinem Schnellfenster.'],
      ['info', 'Hilfe und Tutorial überarbeitet, mit neuem Kapitel „Add-ons“. Die Einstellungs-Menüs sehen aus wie die Kacheln der Aufgaben, der gewählte Bereich hat links innen einen blauen Balken. Admins finden ihre geschützten Einstellungen jetzt auch über die globale Suche.'],
      ['info', 'Überall die neue Schrift: Die alte Serifenschrift ist aus pinn. verschwunden (Kalenderzahlen, Überschriften).'],
      ['fix', 'Kleinigkeiten: Das geplante Essen steht am Tag nebeneinander und rutscht ganz an den unteren Rand, oben und unten blitzt das nächste Feld hervor; das Rädchen öffnet auf dem Handy nicht mehr zusätzlich die Eingabe des Geräts; eine halb ausgefüllte Terminabstimmung fragt auch beim Tippen daneben, bevor sie verworfen wird.'],
    ],
  },
  {
    v: '1.185', date: '06.12.2026', title: 'Timeline und Split View im Kalender',
    points: [
      ['new', 'Neu: Der Kalender hat zwei weitere Ansichten. Die Timeline zeigt jede Person in einer eigenen Zeile, die Zeit läuft von links nach rechts. Die Split View zeigt jede Person in einer eigenen Spalte. Termine ohne Person und Termine für alle stehen bei „Alle“. Eine rote Linie zeigt die aktuelle Uhrzeit und läuft mit.'],
      ['new', 'Neu: Über der Timeline steht ein Feld „Jetzt“ und „Als Nächstes“ mit den laufenden und den nächsten Terminen – auf dem Handy höchstens zwei, auf Tablet und PC höchstens drei, der Rest als „+ weitere“.'],
      ['info', 'Der Knopf oben rechts im Kalender schaltet jetzt durch Kalender, Liste, Timeline und Split View – jede Ansicht mit eigenem Symbol und eigener Farbe. Auf Tablet und PC gibt es beide Ansichten auch für die Woche (Personen × Tage), auf dem Handy für den Tag. Unter Einstellungen → Darstellung lassen sich alle vier als Standard wählen.'],
      ['new', '1.185.1: Datum und Uhrzeit stellt man überall mit einem Rädchen ein (wie beim Wecker) – oben steht der Wert und lässt sich auch eintippen. Die Terminabstimmung steckt jetzt im Fenster „+ Termin“: oben schaltet ein Regler zwischen „Neuer Termin“ und „Terminabstimmung“, die Zahl offener Abstimmungen steht am „+“. Die Mahlzeiten liegen in allen Ansichten unten am Kalender, als blaue Balken mit gut sichtbaren Symbolen; nach zwei Mahlzeiten wird gescrollt, und die Mahlzeit der aktuellen Tageszeit steht von selbst oben. Die Timeline zeigt jeden Termin mit vollem Titel. Kleinigkeiten: die Wochenansicht als Liste reicht bis zum Boden, die Fehlermeldungen der Terminabstimmung sind übersetzt, und die Zeile „Zugewiesen:“ in den Termin-Notizen steht in der Sprache des Profils (alle Sprachen werden erkannt).'],
    ],
  },
  {
    v: '1.184', date: '06.12.2026', title: 'Neue Einstellungen und Zurück-Taste',
    points: [
      ['new', 'Neu: Die Einstellungen haben ein Menü – Mein Profil, Darstellung, Startseite, Benachrichtigungen, Familie, Kalender & Alltag, Haus & Technik, Verwaltung sowie Hilfe & Info, jeweils mit Zwischenüberschriften. Ein Tipp öffnet genau die passende Einstellung, oben findet die Suche jede Einstellung, und der Dunkelmodus lässt sich direkt in der Liste schalten. Auf dem PC und dem Tablet steht das Menü links daneben. Die Vorlage dafür hat ein pinn.-Nutzer als eigenes Add-on gebaut und geteilt – danke!'],
      ['new', 'Neu: Die Zurück-Taste des Handys und des Browsers schließt zuerst ein offenes Fenster, dann das Seitenmenü, geht in den Einstellungen eine Ebene zurück und danach zur vorherigen Seite. Auf der Übersicht verlässt sie pinn. wie gewohnt. Auch diese Idee stammt aus einem geteilten Add-on der Community – danke!'],
      ['info', 'Für Add-ons: Eigene Einstellungs-Karten können angeben, in welchem Bereich des Menüs sie stehen und unter welchen Suchwörtern man sie findet; Add-ons können außerdem eigene Ebenen für die Zurück-Taste anmelden (Schnittstelle Version 7).'],
    ],
  },
  {
    v: '1.183', date: '06.12.2026', title: 'Aufgeräumt',
    points: [
      ['info', 'Aufgeräumt: Die letzten Stile von Chat, Fahrzeugen, Gesundheit, Haustieren, Kinderseite, Ortung sowie Schule & Kita lagen noch in pinn. selbst und sind jetzt in den Add-ons. pinn. wird dadurch etwas kleiner, und wer ein Add-on ausschaltet, lädt seine Stile nicht mehr mit. Die passenden Add-on-Versionen (1.0.1) holt pinn. nach dem Update von selbst – auch wenn „Automatisch aktuell halten“ aus ist.'],
      ['info', 'Kleinigkeiten: Die READMEs kennzeichnen Funktionen, die Add-ons sind, mit 🔌 und nennen beim Datenschutz auch die automatischen Add-on-Updates.'],
    ],
  },
  {
    v: '1.182', date: '05.12.2026', title: 'Eigener Kalender-Server (CalDAV)',
    points: [
      ['new', 'Neu: Kalender vom eigenen CalDAV-Server – z. B. Baïkal, Radicale oder Nextcloud. Unter Einstellungen → Kalender → Kalender hinzufügen gibt es neben iCloud und Google jetzt „CalDAV“: Serveradresse, Benutzername und Passwort eintragen, dann je Kalender „Für mich“ oder „Familie“ anhaken. Termine kommen alle 15 Minuten (und bei „Jetzt aktualisieren“) in pinn. an; Anlegen, Ändern und Löschen gehen direkt an den Server. Jedes Profil kann ein eigenes CalDAV-Konto verbinden.'],
      ['info', 'Sicher von Anfang an: pinn. spricht nur Server an, die der Hauptadmin in der Einrichtung unter „Erweitert“ freigibt („Erlaubte CalDAV-Server“, oder PINN_CALDAV_HOSTS in der .env) – ohne Eintrag bleibt CalDAV aus. Nur HTTPS; ohne HTTPS nur Heimnetz-Adressen, die ausdrücklich mit http:// in der Liste stehen. Das Passwort liegt verschlüsselt nur auf eurem NAS. Anmeldung mit „Basic“ oder „Digest“ – Baïkal läuft ohne Umstellen. pinn. lädt Termine nur, wenn sich im Kalender etwas geändert hat.'],
      ['fix', '1.182.1: CalDAV fand bei manchen Installationen keinen Server („Unter dieser Adresse wurde kein CalDAV-Server gefunden“), weil pinn. die Antworten des Servers als leer las. Behoben – danke für den Hinweis aus der Community. Baïkal, Radicale, Nextcloud & Co. werden jetzt gefunden.'],
    ],
  },
  {
    v: '1.181', date: '05.12.2026', title: 'Menüleiste unten',
    points: [
      ['new', 'Neu: eine Menüleiste am unteren Bildschirmrand mit 3 bis 5 Menüs, die jede Person selbst zusammenstellt (Einstellungen → Menüleiste). Einstellbar je Profil: an/aus, auf welchen Geräten (Handy, Tablet, PC) und ob sie die Seitenleiste ergänzt oder ersetzt. Beim Ersetzen verschwindet der ☰-Knopf und „Mehr“ öffnet alle Menüs – auch die der Add-ons –, die Einstellungen und die Suche.'],
      ['info', 'Auf dem Handy ist die Leiste nach dem Update eingeschaltet und zeigt zunächst nur „Einrichten“ – ein Tipp darauf führt direkt in die Einstellungen. Sie gleitet beim Herunterscrollen weg, kommt beim Hochscrollen zurück, verdeckt am Seitenende nichts und verschwindet, solange die Tastatur offen ist. Gäste, Kindersicherung und Menüsperre gelten wie in der Seitenleiste; Zahlen wie ungelesene Chats stehen am Symbol.'],
    ],
  },
  {
    v: '1.180', date: '05.12.2026', title: 'Sicherheit wird ein Add-on',
    points: [
      ['new', 'Sicherheit ist jetzt ein Add-on (Stufe 4 der Aufteilung, Teil 5 – damit ist Stufe 4 fertig): die Kachel „Sicherheit“ in der Übersicht mit dem Zusperr-Knopf, die Leiste unten am Familien-Dashboard, Einstellungen → Admin → Sicherheit mit den Gruppen aus Home Assistant und der Abend-Check per Push. Wer es nicht braucht, schaltet es unter „Einstellungen → Add-ons“ aus – dann verschwinden Kachel, Leiste und Karte.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update wird das Add-on gleich mit eingerichtet und bleibt eingeschaltet. Gruppen und Einstellungen bleiben gespeichert, auch wenn das Add-on aus ist, die Kachel behält ihren Platz in der Übersicht. Die Smart-Home-Anbindung an Home Assistant bleibt fest in pinn., ebenso die Warnungen bei verdächtigen Anmeldeversuchen.'],
      ['fix', 'Kacheln von Add-ons erscheinen sofort mit Inhalt, wenn sie in der Übersicht sichtbar werden – vorher konnte eine später auftauchende Kachel bis zum nächsten Auffrischen leer bleiben.'],
    ],
  },
  {
    v: '1.179', date: '05.12.2026', title: 'Zuhause wird ein Add-on',
    points: [
      ['new', 'Zuhause ist jetzt ein Add-on (Stufe 4 der Aufteilung, Teil 4): das Menü „Zuhause“ mit Wohnungen und Häusern, Mängeln, Kosten & Renovierung, Zählern, Wartungsplan, Garten & Pflanzen, Schlüsseln und Dokumenten sowie der Kurzbefehl „Pflanzen“. Wer es nicht braucht, schaltet es unter „Einstellungen → Add-ons“ aus – dann verschwinden das Menü, der Kurzbefehl und die Wartungs-Karte auf der Haushaltsseite, und es werden keine neuen Wartungs-Aufgaben mehr angelegt.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update wird das Add-on gleich mit eingerichtet und bleibt eingeschaltet. Alle Daten bleiben gespeichert, auch wenn das Add-on aus ist. Wohnort, Wetter und Ferien (Einstellungen → Zuhause), die Smart-Home-Anbindung und die Verträge der Fixkosten unter Finanzen bleiben fest in pinn.'],
      ['new', 'Neu: Die Suche findet jetzt auch Wohnungen, offene Mängel, Zähler, Wartungen und Pflanzen. Die Trennlinie am Ende des Menüs verschwindet, wenn darunter nichts mehr steht.'],
    ],
  },
  {
    v: '1.178', date: '03.12.2026', title: 'Gesundheit wird ein Add-on',
    points: [
      ['new', 'Gesundheit ist jetzt ein Add-on (Stufe 4 der Aufteilung, Teil 3): die Gesundheitsseite jeder Person mit allen Bausteinen (Trinken, Medikamente mit Vorrat, Impfungen, Arzttermine, Vorsorge …), die Kurzbefehle Trinken, Händewaschen und Medikamente und die Erinnerungen per Push. Wer es nicht braucht, schaltet es unter „Einstellungen → Add-ons“ aus – dann heißt der Reiter auf der Familienseite wieder „Notfall“.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update wird das Add-on gleich mit eingerichtet und bleibt eingeschaltet. Alle Gesundheitsdaten bleiben gespeichert, auch wenn das Add-on aus ist. Notfallpass und Notrufnummern bleiben fest in pinn., ebenso die Reiseapotheke in den Packlisten (ohne Add-on mit der Grundausstattung).'],
      ['new', 'Neu: Die Suche findet jetzt auch Medikamente, Impfungen, Arzttermine und Vorsorge-Untersuchungen. Kurzbefehle von Add-ons stehen jetzt bei ihrer Gruppe statt am Ende der Kachel.'],
    ],
  },
  {
    v: '1.177', date: '03.12.2026', title: 'Kinderseite und Sterne werden ein Add-on',
    points: [
      ['new', 'Die Kinderseite ist jetzt ein Add-on „Kinderseite & Sterne“ (Stufe 4 der Aufteilung, Teil 2): die bunte Aufgaben-Seite, „Aufgaben & Tageszeiten bearbeiten“ und Sterne & Belohnungen. Wer sie nicht braucht, schaltet sie unter „Einstellungen → Add-ons“ aus – dann verschwinden der Bereich „Kinderseite“ im Mitglieder-Fenster, der Fortschritt in der Familienkachel und die Sterne unter Finanzen → Taschengeld.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update wird das Add-on gleich mit eingerichtet und bleibt eingeschaltet. Aufgaben, Häkchen, Sterne und Belohnungen bleiben gespeichert, auch wenn das Add-on aus ist. Das Taschengeld bleibt fest unter Finanzen, Kinderschutz und Kindersicherung bleiben fest in pinn.'],
      ['info', 'Sicherheit: Ist das Add-on aus (oder lädt es noch), sieht ein Profil „nur Kinderseite“ nicht die App, sondern den Hinweis „Die Kinderseite ist gerade ausgeschaltet – frag bitte deine Eltern“. Ein Admin kann das Kind unter Einstellungen → Familienmitglieder auf „Kind“ umstellen.'],
      ['fix', 'Behoben: Eine Änderung gleich nach dem Öffnen der App (zum Beispiel das erste Häkchen auf der Kinderseite) wurde manchmal nicht gespeichert und war auf den anderen Geräten nicht zu sehen.'],
    ],
  },
  {
    v: '1.176', date: '03.12.2026', title: 'Ausleihe und Terminabstimmung werden Add-ons',
    points: [
      ['new', 'Ausleihe und Terminabstimmung sind jetzt zwei eigene Add-ons (Stufe 4 der Aufteilung, Teil 1). Wer sie nicht braucht, schaltet sie unter „Einstellungen → Add-ons“ aus – dann verschwinden der Reiter „Ausleihe“ in den Listen bzw. der Knopf 📊 im Kalender, und es kommen keine Erinnerungen mehr.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update werden beide Add-ons gleich mit eingerichtet und bleiben eingeschaltet. Alle Einträge und Abstimmungen bleiben, ausgeschaltet bleiben die Daten gespeichert. Wunsch- und Geschenklisten bleiben fest in pinn. (sie gehören zu den Listen wie Pack- und Checklisten).'],
      ['new', 'Neu: Ausgeliehene Dinge und Terminabstimmungen findet jetzt auch die Suche. Für Add-ons: eigene Reiter in den Listen und ein Signal, wenn der Kalender neu gezeichnet wird.'],
      ['fix', 'Ausleihe: Fehlte beim Speichern eine Angabe, stand statt eines Hinweises nur ein interner Textschlüssel im Fenster. Behoben, in allen 20 Sprachen.'],
    ],
  },
  {
    v: '1.175', date: '02.12.2026', title: 'Ortung wird ein Add-on, SOS bleibt in pinn.',
    points: [
      ['new', 'Die Ortung ist jetzt ein Add-on (Stufe 3 der Aufteilung, Teil 3): Familienkarte, Orte, Geräte, „Ich bin unterwegs nach Hause“, „Wo bist du?“ und die Adressen der Läden. Wer sie nicht braucht, schaltet sie unter „Einstellungen → Add-ons“ aus – dann verschwinden der Reiter „Ortung“, die Standorte in Familienkachel und Profilen und der Kurzbefehl „Unterwegs“.'],
      ['info', 'SOS bleibt fest in pinn. und funktioniert auch ohne das Add-on: Der SOS-Knopf steht dann unter Familie → Übersicht und im Kurzbefehl „SOS“ und sendet den Standort des Browsers mit. Ein Hilferuf aus „Traccar Client“ oder von einem GPS-Tracker kommt auch bei ausgeschalteter Ortung an.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update wird das Add-on gleich mit eingerichtet und bleibt eingeschaltet. Geräte, Orte, Läden, Freigaben und laufende Heimwege bleiben, ebenso der Kurzbefehl „Unterwegs“ an seinem Platz.'],
      ['new', 'Für Add-ons: Unter dem SOS-Knopf gibt es jetzt einen Platz, den Add-ons füllen dürfen – zum Beispiel mit Notfallnummern aus den Kontakten (Anregung aus der Community). Die Anleitung für Entwickler auf GitHub erklärt, wie es geht.'],
    ],
  },
  {
    v: '1.174', date: '30.11.2026', title: 'Fahrzeuge werden ein Add-on, Dashboard lädt nicht mehr ständig neu',
    points: [
      ['new', 'Fahrzeuge sind jetzt ein Add-on (Stufe 3 der Aufteilung, Teil 2). Wer keine Fahrzeuge braucht, schaltet sie unter „Einstellungen → Add-ons“ aus – dann verschwinden Menüpunkt, Suche und die Fahrzeug-Auswahl in Dokumenten und Verträgen.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update wird das Add-on gleich mit eingerichtet und bleibt eingeschaltet. Fahrzeuge, Fahrtenbuch, Buchungen, Dokumente und automatische Aufgaben bleiben; ausgeschaltet bleiben die Daten in den Finanzen gespeichert.'],
      ['info', 'Dokumente bleiben im Kern von pinn.: Verträge, Zuhause, Fahrzeuge und der Chat legen ihre Dateien dort ab. Für Mitwirkende: die gemeinsamen Fenster und Formular-Bausteine liegen jetzt in einer eigenen Datei, und eine neue Anleitung im Ordner „addons“ auf GitHub erklärt, wie man eigene Add-ons baut.'],
      ['fix', 'Das Familien-Dashboard am PC lud die Seite seit 1.172 ununterbrochen neu (die Add-ons fragten schon in der Profilauswahl Daten ab). Behoben – zusätzlich fragt die Gesundheit nach einem Fehler nicht mehr sofort erneut beim Server nach.'],
    ],
  },
  {
    v: '1.173', date: '30.11.2026', title: 'Eigene Banner, Schule & Kita und Haustiere werden Add-ons',
    points: [
      ['new', 'Eigene Banner: Oben auf den Seiten von Fahrzeugen, Zuhause, Gesundheit, Haustieren und im Profil jeder Person sitzt jetzt ein kleiner Bild-Knopf. Damit wählt ihr pro Banner „Standard“, ein eigenes Foto (mit verschiebbarem Ausschnitt) oder – bei Gesundheit und Haustieren – den bewegten Banner früherer Versionen („Klassisch“). Die Wahl gilt für die ganze Familie und lässt sich jederzeit auf Standard zurückstellen.'],
      ['new', 'Schule & Kita und Haustiere sind jetzt Add-ons (Stufe 3 der Aufteilung, Teil 1). Sie lassen sich unter „Einstellungen → Add-ons“ einzeln ausschalten – dann verschwinden Reiter, Karten, Kurzbefehl und Erinnerungen.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update werden beide Add-ons gleich mit eingerichtet und bleiben eingeschaltet. Stundenpläne, Hausaufgaben, Elternbriefe, Tiere, Tagebuch und Erinnerungen bleiben, ebenso der Kurzbefehl „Haustiere“ an seinem Platz.'],
      ['fix', 'Menüpunkte von Add-ons leuchten beim Überfahren mit der Maus jetzt genauso auf wie die anderen Menüpunkte.'],
    ],
  },
  {
    v: '1.172', date: '30.11.2026', title: 'Pinnwand, Chat, Jahresrückblick und Sprachsteuerung werden Add-ons',
    points: [
      ['new', 'Vier Bereiche sind jetzt Add-ons, die sich unter „Einstellungen → Add-ons“ einzeln ein- und ausschalten lassen: Pinnwand, Chat, Jahresrückblick sowie Sprachsteuerung & Widgets (Siri, Android, Widgets, Apple Watch). Wer etwas davon nicht braucht, schaltet es aus – Menü, Kacheln, Kurzbefehle und Einstellungen dazu verschwinden.'],
      ['info', 'Wer pinn. schon nutzt, verliert nichts: Beim Update werden die vier Add-ons gleich mit eingerichtet und bleiben eingeschaltet, alle Zettel, Chats, Fotos und Sprach-Links bleiben. Menüreihenfolge, Kacheln und Kurzbefehle bleiben, wie sie waren. Neue Installationen wählen die Add-ons selbst aus.'],
      ['info', 'Ausgeschaltet heißt nur ausgeblendet: Die Daten bleiben gespeichert und sind nach dem Einschalten sofort wieder da. Löschen geht nur über „Daten löschen“ – mit Sicherung.'],
      ['info', 'Für Mitwirkende: Die Add-on-Schnittstelle kann jetzt mehr (Start, neue Daten, Dienste wie „im Chat besprechen“, eigene Seiten im Ausblick, Einträge der Glocke, eigene Texte in allen 20 Sprachen). Die Prüfungen auf GitHub prüfen auch die Texte und Kommentare der Add-ons.'],
    ],
  },
  {
    v: '1.171', date: '29.11.2026', title: 'Add-ons: ein- und ausschalten, automatisch aktuell halten',
    points: [
      ['new', 'Neue Karte „Einstellungen → Add-ons“ (nur Admins, gilt für die ganze Installation): alle verfügbaren Add-ons auf einen Blick, ausgeschaltete grau. Pro Add-on ein Schalter, „automatisch aktuell halten“ und „Jetzt aktualisieren“. Add-ons kommen geprüft von GitHub (jede Datei mit Prüfsumme), pinn. startet danach einmal von selbst neu.'],
      ['new', 'Ausschalten fragt „Behalten oder löschen?“ (Behalten ist vorgewählt). Daten löschen fragt ein zweites Mal und legt vorher eine Sicherung an, die sich auf der Karte wiederherstellen lässt. Ausgeschaltete Add-ons mit Daten zeigen einen Hinweis und „Daten löschen“.'],
      ['info', 'Add-ons fügen sich überall ein wie eingebaute Seiten: Menü, Kacheln der Übersicht, Kurzbefehle, Suche, Glocke, Einstellungen, Menüsperre, Abhaken mit Eingabe, Links aus Push-Nachrichten, Datenexport und Hilfe.'],
      ['info', 'Bestehende Installationen behalten alles, was sie haben: Add-ons, die schon von Hand installiert sind, übernimmt pinn. eingeschaltet – nichts geht verloren. Finanzen, Küche und E-Bons bleiben fester Teil von pinn.'],
      ['fix', 'Kleinigkeiten: Zutaten mit Einheit „von“ werden beim Essensplan sauberer erkannt (Hinweis der Code-Prüfung von GitHub behoben).'],
    ],
  },
  {
    v: '1.170', date: '27.11.2026', title: 'Rezepte: Kochmodus, Bewertungen, Preis pro Portion und mehr',
    points: [
      ['new', 'Kochmodus: ein Schritt pro Seite in großer Schrift, der Bildschirm bleibt an. Zutaten zum Abhaken (Portionen umstellbar), unter jedem Schritt die Zutaten, die er braucht, Zeiten im Text („20 Min.“) als Wecker – mehrere gleichzeitig, auch nach dem Schließen. Freihändig per Sprache („weiter“, „zurück“, „Wecker 10 Minuten“) und mit Vorlesen. Wischen oder Pfeiltasten blättern.'],
      ['new', 'Bewertung pro Person mit Sternen (auch für Kinder ohne Handy), „Kinder mögen’s“; beliebte Rezepte kommen bei „Woche aus dem Vorrat“ etwas früher. Eigene Notizen am Rezept, auch im Kochmodus sichtbar.'],
      ['new', 'Ernährung: vegetarisch, vegan, glutenfrei, laktosefrei, ohne Nüsse – geschätzt aus den Zutaten oder selbst festgelegt; Hinweis, wenn jemand laut Notfallpass etwas nicht verträgt. Filter „Für alle verträglich“.'],
      ['new', 'Preis pro Portion aus den Preisen deiner E-Bons (mit Aufschlüsselung je Zutat), Sammlungen wie „Weihnachten“, Kochverlauf („3× gekocht · zuletzt am …“), Reste einplanen ohne doppelten Einkauf. Neue Sortierungen: beste Bewertung, lange nicht gekocht, günstigste.'],
      ['new', 'Teilen & Drucken: ganze Seite oder Karteikarte (A6), als Text oder als Datei mit Bild, die ein anderer pinn.-Haushalt mit ⤓ übernimmt.'],
      ['new', 'Mengen in allen 20 Sprachen: Löffel, Tassen, Gläser, Prisen, Zehen, Bund, Dosen, Päckchen, Unzen, Pfund, dl und mehr – „2 cups“, „2 c. à s.“, „1 ч. л.“, „大さじ1“, „1큰술“, „鸡蛋 2个“. Beim Umrechnen bleibt die Einheit des Rezepts stehen („2 EL“ wird zu „3 EL“), auf der Einkaufsliste werden Löffel und Tassen in ml zusammengezählt. Auch „nach Geschmack“ und Zwischenüberschriften („For the sauce“, „【タレ】“) werden in allen Sprachen erkannt.'],
    ],
  },
  {
    v: '1.169', date: '26.11.2026', title: 'E-Bon einlesen: Einkauf, Vorrat und Finanzen in einem Schritt',
    points: [
      ['new', 'E-Bon einlesen: In Listen → Einkauf (und in jeder Einkaufsliste) liest 🧾 den PDF-Kassenbon von REWE, dm, Lidl, ALDI, EDEKA, Rossmann & Co. direkt auf dem Gerät. Pinn. hakt die passenden Einträge der Einkaufsliste ab, bucht die Mengen auf Wunsch in den Vorrat (bei jedem Bon wählbar, Kiloware in kg) und trägt den Einkauf mit allen Artikeln in Finanzen ein.'],
      ['info', 'Abweichende Schreibweisen wie „KART. DRILLINGE“ oder „BIO H-MILCH 3,8%“ werden erkannt. Unsichere Treffer sind mit „Bitte prüfen“ markiert, jeder Artikel lässt sich antippen und von Hand zuordnen – pinn. merkt sich das und ordnet beim nächsten Bon selbst richtig zu.'],
      ['info', 'Bonus-Guthaben, PAYBACK-Punkte und Ähnliches werden nie abgezogen, sondern nur in die Notiz der Buchung geschrieben. Echte Coupons auf dem Bon (z. B. bei dm) zählen mit, Pfand und Leergut zählen beim Betrag, landen aber nicht auf Listen oder im Vorrat.'],
      ['new', 'Später prüfen: Ein Bon bleibt 48 Stunden oben in der Einkaufsübersicht. „Jetzt buchen, später prüfen“ bucht sofort und lässt das Abhaken offen; ein übernommener Bon lässt sich in dieser Zeit noch korrigieren, ohne doppelt zu buchen. Derselbe Bon wird kein zweites Mal eingelesen.'],
      ['new', '1.169.1: E-Bons in allen App-Sprachen – pinn. kennt jetzt die Wörter für Summe, Zahlung, Pfand, Rabatt und Bonuspunkte in allen 20 Sprachen, Beträge mit Komma oder Punkt, Währungen ohne Cent (Yen, Won, Forint), Datumsangaben in jeder Reihenfolge und Läden aus vielen Ländern (Tesco, Carrefour, Mercadona, Albert Heijn, Biedronka, Пятёрочка, Migros, ICA, ローソン, 이마트 …). Namen in Kyrillisch, Chinesisch, Japanisch und Koreanisch werden mit der Einkaufsliste verglichen; Punkte anderer Bonusprogramme stehen wörtlich in der Notiz.'],
    ],
  },
  {
    v: '1.168', date: '26.11.2026', title: 'Bereiche sperren, mehr Abhaken mit Eingabe, Reiseapotheke, Woche aus dem Vorrat',
    points: [
      ['new', 'Einzelne Bereiche sperren: Unter Einstellungen → Entsperren & Sperren → Menüs sperren lassen sich jetzt auch einzelne Bereiche wählen – in Familie Schule, Haustiere, Ortung und Gesundheit, in Finanzen Ausgaben, Sparen, Taschengeld und Verträge, in Zuhause Mängel, Kosten, Zähler, Wartung und Garten. Das Menü bleibt offen, nur der gesperrte Bereich zeigt ein Schloss und öffnet mit Face ID/Fingerabdruck oder PIN. Gesundheit sperrt auch den Notfallpass im Profil, Schule auch die Schulkarten.'],
      ['info', 'Gesperrtes bleibt auch woanders verborgen: Kacheln der Übersicht, Kurzbefehle, die Suche und die Aktivitäten unter der Glocke zeigen nichts aus gesperrten Menüs oder Bereichen (z. B. keine Kündigungsfristen bei gesperrten Verträgen). SOS bleibt immer da.'],
      ['new', 'Abhaken mit Eingabe – weitere Fälle: Wartungen mit Kosten (Heizung, Dachrinne, Feuerlöscher, Mäher-Service, eigene) fragen nach Kosten und Notiz; das Versicherungskennzeichen nach neuem Kennzeichen und Kosten; Impfung und Tierarzt bei Haustieren nach Tag, Kosten und Notiz; Elternbriefe mit Betrag fragen „Bezahlt?“ und buchen auf Wunsch in Finanzen. Ausweise & Co. mit Ablaufdatum haben „Erneuert – neues Ablaufdatum“, Kündigungsfristen auf der Übersicht fragen „Kündigen / Läuft weiter / Öffnen“.'],
      ['new', 'Listen: Langes Drücken auf einen Eintrag öffnet „Als wichtig markieren / Bearbeiten“ (Einkauf und alle anderen Listen). Im Filter lässt sich „Wichtiges oben“ einschalten – wichtige Einträge stehen dann gesammelt ganz oben (Einstellung dieses Geräts).'],
      ['new', 'Reiseapotheke: In jeder Packliste stellt „💊 Reiseapotheke“ die regelmäßigen Medikamente der Familie mit der Menge für die Reise zusammen – reicht der Vorrat nicht, wird der Eintrag wichtig – plus die übliche Grundausstattung.'],
      ['new', 'Woche aus dem Vorrat: Im Fenster „Essen planen“ schlägt „🥫 Woche aus dem Vorrat vorschlagen“ für die freien Tage der nächsten Woche Rezepte vor, für die schon viel im Vorrat ist – was bald abläuft, zuerst. ↻ tauscht ein Rezept, „Einplanen“ übernimmt die Auswahl.'],
    ],
  },
  {
    v: '1.167', date: '26.11.2026', title: 'Abhaken mit Eingabe, Wichtig in allen Listen',
    points: [
      ['new', 'Aufgaben mit eigener Eingabe: Wer „Winterreifen aufziehen“, die HU oder die Inspektion abhakt, bekommt jetzt ein kurzes Fenster nur dafür – welche Reifen jetzt drauf sind bzw. Ergebnis und nächste HU, dazu Datum, Kilometerstand und auf Wunsch die Kosten. Speichern hakt die Aufgabe ab und bringt das Fahrzeug auf den neuen Stand. Dasselbe Fenster öffnet „Erledigt“ unter Fahrzeuge; „Mehr Angaben …“ führt zum ausführlichen Eintrag. Auch „Zählerstände ablesen“ öffnet beim Abhaken die Ablesung, und „Rezept holen“ fragt nach der neuen Packung, damit der Medikamentenvorrat wieder stimmt. „Nur abhaken“ geht weiterhin.'],
      ['new', 'Wichtig und Filter jetzt in allen Listen: Packlisten, Geschenke, Wunschlisten, Checklisten und Ideen kennen den Haken „Wichtig“ (rot, Hinweis oben, rotes Zeichen auf der Karte). Der Filter bietet Wichtig, bei Geschenken „Noch besorgen“ und „Noch verschenken“, bei fremden Wunschlisten „Noch frei“ und „Von mir“. Auch die gemeinsame Ansicht eines geplanten Einkaufs mit mehreren Läden hat jetzt Hinweis und Filter.'],
      ['info', 'KI-Fotos in deiner Sprache: Hinweise beim Ablesen von Zählern und Packungen, Stundenpläne (Fächer) und Elternbriefe (Titel, Zusammenfassung, Schließtage) kommen jetzt in der Sprache der App statt immer auf Deutsch – ein deutscher Elternbrief wird so z. B. auf Ukrainisch zusammengefasst. Fehlermeldungen der KI sind ebenfalls übersetzt.'],
      ['fix', 'Rezepte am PC/Tablet: Nach einem Besuch der Übersicht stand die Rezepte-Seite nur in der rechten Hälfte und war unten abgeschnitten – jetzt wieder über die volle Breite und Höhe (das galt auch für Aufgaben).'],
    ],
  },
  {
    v: '1.166', date: '25.11.2026', title: 'Familiendaten aufgeräumt',
    points: [
      ['info', 'Unter der Haube: Alle Familiendaten liegen jetzt nur noch in ihren eigenen Bereichen (Rezepte, Einkauf, Aufgaben, Mitglieder, Einstellungen …). Der alte große Familien-Datensatz wird beim Update aufgelöst – vorher wird eine Sicherung angelegt, es geht nichts verloren. Laden, Speichern und der Abgleich zwischen den Geräten sind dadurch schlanker.'],
      ['fix', 'Die Übergangslösung für sehr alte App-Versionen (vor 1.104) ist entfernt. Neue Familien starten direkt mit ihren Bereichen. Im Datenexport stehen die Familiendaten jetzt mit ihrem richtigen Namen („Kalender, Listen, Rezepte, Mitglieder & Einstellungen“).'],
    ],
  },
  {
    v: '1.165', date: '24.11.2026', title: 'Einkaufslisten: Wichtiges markieren und filtern',
    points: [
      ['new', 'Wichtig markieren: Im Fenster beim Hinzufügen (oder lange auf einen Eintrag drücken) gibt es den Haken „Wichtig“. Der Eintrag wird rot, bleibt aber an seinem Platz. Oben auf der Liste erscheint ein Hinweis – antippen zeigt nur die wichtigen Dinge. In der Übersicht zeigt ein rotes Zeichen, auf welcher Liste etwas Wichtiges steht.'],
      ['new', 'Filter neben „Alle abhaken“: Wichtig, Knapp (im Vorrat fast aufgebraucht), Vorrat und Essensplan, jeweils mit Anzahl. „Alle abhaken“ gilt dann nur für das, was gerade zu sehen ist.'],
      ['fix', 'Kurzbefehle: „Rückgängig“ zeigt ein schlichtes Symbol statt eines Emojis.'],
      ['fix', '1.165.1: Sicherheitsprüfung: Profile „nur Kinderseite“ dürfen auch auf dem Server nur noch, was die Kinderseite braucht (vom Taschengeld nur das eigene). Der Familien-Datensatz lässt sich nicht mehr über die Schnittstelle löschen. Rezept- und Müllkalender-Links prüfen jetzt, wohin eine Adresse wirklich zeigt, und folgen keinen Weiterleitungen ins Heimnetz. Neue Prüfung „Zugang von außen“ (Admin → System). Neue Geräte-IDs bei der Ortung brauchen mindestens 8 Zeichen. pinn. lässt sich nicht mehr in fremde Seiten einbetten (Ausnahmen über PINN_EINBETTEN).'],
    ],
  },
  {
    v: '1.164', date: '23.11.2026', title: 'Einstellungen und Profil zusammengelegt',
    points: [
      ['fix', '1.164.1: Rezepte mit KI: Ein Rezept bleibt in der Sprache, in der es geschrieben ist (z. B. ein niederländisches Rezept bleibt niederländisch) und wird nicht mehr automatisch ins Deutsche übersetzt. Wer eine andere Sprache möchte, schreibt das einfach dazu (z. B. „auf Deutsch übersetzen“). Ist die Sprache nicht erkennbar, nimmt pinn. die App-Sprache. Maße und Ofentemperatur richten sich nach der Region (Einstellungen → Sprache & Region).'],
      ['new', '1.164.0: Einstellungen und Profil zusammengelegt: Es gibt nur noch das Zahnrad im Menü. Oben steht „Angemeldet als“ (immer offen, am iPad/PC über die ganze Breite) mit Passwort, Abmelden und den angemeldeten Geräten zum Aufklappen. Benachrichtigungen sind jetzt eine eigene Karte wie alle anderen Einstellungen. Gäste sehen nur „Angemeldet als“.'],
      ['new', '1.164.0: „Entsperren & Sperren“: PIN, Face ID / Touch ID, „pinn. sperren“ und „Menüs sperren“ in einer Karte. Es gibt nur noch eine PIN – die PIN vom Familien-Dashboard gilt auch für gesperrte Menüs und zum Entsperren von pinn. beim Öffnen (jetzt auch ohne Face ID). Eine eigene PIN der Menüsperre entfällt; ein schon eingerichtetes Face ID wird übernommen.'],
      ['new', '1.164.0: Neue Karte „Admin“ (nur für Admins) mit Profile verwalten, Sicherheit, System und Dashboard. Unter Dashboard: Dashboard-Geräte (mit „dieses Gerät“), Hintergrund, Aufgaben und Chats sowie „Gäste“ – dort führt „Gast hinzufügen“ direkt zu Profile verwalten und öffnet das Gast-Fenster. System sehen nur noch Admins.'],
    ],
  },
  {
    v: '1.163', date: '22.11.2026', title: 'Terminabstimmung, Ausleihliste, Import-Abgleich',
    points: [
      ['new', '1.163.2: Längenmaße je nach Region: Einstellungen → Sprache & Region hat jetzt „Längenmaße“ (Automatisch / Metrisch / Imperial). In den USA, Großbritannien u. a. werden Entfernungen, Tempo, Wind, Regen, Körpergröße und Genauigkeit in Meilen, Fuß, mph, Zoll bzw. ft/in angezeigt. Gespeichert wird weiter metrisch. Auch Fahrzeuge: Kilometerstand, Service, Rechner und Kosten pro Strecke in Meilen. Neu daneben: „Gewichte, Flüssigkeiten, Flächen“ (Automatisch / Metrisch / USA / Großbritannien): Gewicht in lb, Getränke in fl oz, Tanken in Gallonen (USA; in Großbritannien weiter Liter), Verbrauch in mpg, Wohnfläche in ft². Bestehende Einträge werden mit umgerechnet, gespeichert wird weiter metrisch.'],
      ['fix', '1.163.2: Finanzen: Im Verlaufs-Diagramm steht die Summe nur noch über dem ausgewählten Balken – nebeneinander waren die Zahlen nicht lesbar. Die Beträge der anderen Balken erscheinen weiter beim Antippen bzw. als Hinweistext.'],
      ['fix', '1.163.1: Übersicht auf Tablet und PC: Die Kacheln neben dem Kalender überlappen sich nicht mehr. Sie liegen jetzt alle untereinander in einer Spalte, die sich hoch und runter scrollen lässt. Jede Kachel hat eine Maximalhöhe; ist der Inhalt länger, scrollt er innerhalb der Kachel.'],
      ['fix', '1.163.1: Handy: Der Rand von Slidern und Untermenü-Leisten verschwand erst nach einem Klick (z. B. auf die Glocke). Jetzt laufen sie sofort beim Öffnen der Seite bis zum Bildschirmrand.'],
      ['fix', '1.163.0: Einstellungen → Müllabfuhr-Kalender: Die roten Hinweise (z. B. Datei leer, Link ungültig, KI nicht erreichbar) erscheinen jetzt in der App-Sprache statt auf Deutsch.'],
      ['fix', '1.163.0: Kurzbefehle: Die Einstellung „eine Reihe / mehrere Reihen“ blieb nicht erhalten und sprang nach Abmelden oder längerer Pause auf „mehrere“ zurück – sie wird jetzt dauerhaft im Profil gespeichert.'],
      ['fix', '1.163.0: Handy: Untermenü-Leisten und Slider (Apps/Kurzbefehle, Pinnwand, Familie, Rezepte) laufen jetzt bis zum Bildschirmrand statt am Seitenrand abgeschnitten zu werden.'],
      ['fix', '1.163.0: Handy: Die Glocke sitzt jetzt fest am rechten Rand der Kopfzeile. Tablet/PC: Datum und Uhrzeit zeigen Temperatur und UV-Index nur noch, wenn die Wetter-Kachel in den Übersichts-Einstellungen eingeschaltet ist (auch auf der Profilauswahl).'],
      ['fix', '1.163.0: Pfeile an den Menüleisten springen jetzt eintragsweise und nie über den ersten bzw. letzten Eintrag hinaus – am Ende bleibt keine leere Fläche mehr (beide Richtungen).'],
      ['new', '1.163.0: Terminabstimmung im Kalender: Mit dem 📊-Knopf oben im Kalender einen Termin mit mehreren Terminvorschlägen anlegen und Profile einladen. Jedes Profil antwortet je Vorschlag mit Ja, Nein oder Vielleicht (auch stellvertretend für Kinder und Profile ohne Handy). Der beliebteste Vorschlag wird hervorgehoben; wer angelegt hat, legt den Termin fest und übernimmt ihn mit einem Tipp als fertigen Kalendereintrag. Per Push: neue Abstimmung, alle haben geantwortet, Termin steht. Am Kalender-Knopf zeigt ein Zähler, wo noch deine Antwort fehlt.'],
      ['new', '1.163.0: Ausleihliste: Neuer Reiter „Ausleihe“ unter Listen. Notieren, wer was von wem hat (innerhalb der Familie/WG oder von Dritten, z. B. Arbeitskollegen), seit wann, Rückgabe bis und Notiz. Knopf „Zurückbekommen“ schließt den Eintrag ab; Einträge können privat (nur für dich sichtbar) bleiben. Erinnerungen per Push am Tag vor der Rückgabe, am Fälligkeitstag und danach wiederholt (täglich, alle 3 Tage oder wöchentlich), bis es zurück ist.'],
      ['new', '1.163.0: Bankdatei-Import mit Abgleich: Im selben Fenster lässt sich ein Zeitraum der Datei wählen. Passt ein Betrag zu einer schon eingetragenen oder geplanten Buchung (gleicher Betrag, ±7 Tage), steht die Zeile unter „Bitte prüfen“ mit der vorhandenen Buchung daneben – je Zeile „Eintragen“ oder „Ignorieren“, oder alle auf einmal.'],
    ],
  },
  {
    v: '1.162', date: '21.11.2026', title: 'Menüsperre, ruhige Banner, Pfeile an Menüleisten',
    points: [
      ['new', '1.162.0: Menüs sperren: Unter Einstellungen → „Menüs sperren“ lassen sich einzelne Menüs (z. B. Finanzen, Dokumente, Chat) mit Face ID / Fingerabdruck oder einer eigenen PIN schützen – je Gerät und Profil. Wieder gesperrt wird sofort beim Verlassen des Menüs oder nach 1, 5 oder 15 Minuten. Änderungen verlangen vorher das Entsperren; bei vergessener PIN hilft „Mit Passwort anmelden“.'],
      ['new', '1.162.0: Neue Banner für Gesundheit und Haustiere: ruhig, modern und im pinn.-Stil (Farbverlauf, feine Linien-Symbole), ohne hüpfende Figuren. Jede Tierart hat ihr eigenes Banner (Hund, Katze, Kaninchen, Meerschweinchen/Hamster, Vogel, Fisch, Reptil, Pferd, Sonstiges); die Liste zeigt die Tierarten der Familie.'],
      ['new', '1.162.0: Buchungen aus Bankdatei importieren: In Finanzen (Reiter Ausgaben) neben „+ Buchung“ die Datei einer Bank (CSV, z. B. ING-Umsatzanzeige) wählen – Einnahmen und Ausgaben werden erkannt, Kategorien vorgeschlagen (aus früheren Buchungen und Stichwörtern) und lassen sich vor dem Import ändern. Bereits importierte Buchungen werden nicht doppelt angelegt.'],
      ['new', '1.162.0: Pfeile an allen Menüleisten, die seitlich weiterlaufen (z. B. Familie, Zuhause, Finanzen, Listen) – wie im Business-Modul. Sie erscheinen nur, wo es in der Richtung weitergeht.'],
      ['info', '1.162.0: Sicherheit: Kameras sind grün, wenn mindestens eine an ist, und rot, wenn alle aus sind. Die übrigen Farben wurden geprüft und bleiben (offen / nicht abgeschlossen = Gelb, Rauch / Wasser / Alarm = Rot, Bewegung = Grau-Blau).'],
      ['fix', '1.162.0: Das Zahnrad-Symbol sieht jetzt wie ein Zahnrad aus (vorher wie eine Sonne).'],
      ['info', '1.162.0 geändert: js/menuesperre.js, js/tabpfeile.js, js/banner.js, js/buchungsimport.js, css/tabpfeile.css, css/banner.css (alle neu), js/ansichten.js, js/einstellungen.js, js/gesundheit.js, js/familie.js, js/symbole.js, js/sicherheit.js, css/sicherheit.css, css/gesundheit.css, css/haustierewetter.css, pb_hooks/pinn-sicherheit.js, teile/seiten/einstellungen.html, i18n/*.i18n.js, pinn-setup.sh, js/sprachen.js, versionslog'],
    ],
  },
  {
    v: '1.161', date: '19.11.2026', title: 'Aus dem Vorrat kochen, Medikamentenvorrat',
    points: [
      ['new', '1.161.0: Medikamentenvorrat: Unter Familie → Gesundheit → Medikamente kann zu jedem Mittel ein Vorrat geführt werden. Die Menge wird von Hand eingetragen oder die Packung per Foto eingelesen (KI, falls eingerichtet). pinn. zieht die geplanten Einnahmen selbst ab, zeigt, wie lange es reicht, und warnt per Push rechtzeitig – bei Rezeptpflicht früher (14 Tage), sonst 7 Tage vorher.'],
      ['new', '1.161.0: Medikamente bei Bedarf (Hausapotheke) mit Knopf „Genommen“, Haltbarkeit der angebrochenen Packung mit Warnung, „Neue Packung“-Knopf und optionale Verknüpfung mit dem Vorrat (Mengen gleichen sich in beide Richtungen ab; nicht rezeptpflichtige Mittel landen bei knappem Bestand automatisch auf der Einkaufsliste, rezeptpflichtige nicht).'],
      ['new', '1.161.0: Barcode-Scan einer Packung (Foto vom Code): EAN-Codes werden wie im Vorrat online nachgeschlagen (Name, Menge), PZN und Haltbarkeit liest der Browser, wo er es kann; eine bekannte Packung füllt den ganzen Eintrag aus. Wird ein rezeptpflichtiges Mittel knapp, entsteht automatisch die Aufgabe „Rezept holen“.'],
      ['new', '1.161.0: Seite Rezepte: neuer Streifen „Aus dem Vorrat kochen“ mit den besten Treffern aus Rezepten und Vorrat.'],
      ['info', '1.161.0: „Was kochen?“ im Vorrat verfeinert: Rezepte, die bald ablaufende Zutaten verbrauchen, stehen vorn („Zuerst verbrauchen“), neuer Filter „Schnell“, Hinweise „diese Woche geplant“ und „vor … Tagen gekocht“.'],
      ['info', '1.161.0 geändert: js/gesundheit.js, js/vorrat2.js, js/rezepte.js, teile/seiten/rezepte.html, teile/popups/vorrat.html, css/finanzen.css, pb_hooks/pinn-gesundheit.js, pb_hooks/pinn-ki.js, pb_hooks/ki.pb.js, i18n/*.i18n.js, README*.md, js/sprachen.js, versionslog'],
    ],
  },
  {
    v: '1.160', date: '18.11.2026', title: 'Ungarisch',
    points: [
      ['new', '1.160.0: Ungarisch (Magyar) ist als neue App-Sprache dabei – alle rund 7.500 Texte der App, der Einrichtungs-Assistent, der Datenexport, die Push-Nachrichten vom Server (inklusive Wochenvorschau, Geburtstage, Haustiere, Chat und Notfall) und die ungarische Notrufnummer (112 für alle). Auch die WG-Variante („háztartás“, „lakótárs“) gibt es, samt ungarischer Endungen und Pluralregeln. Auswählbar unter Einstellungen → Sprache und Region.'],
      ['info', '1.160.0: Hinweis: Die Übersetzung wurde nicht von Muttersprachlern geprüft – Verbesserungsvorschläge gerne als GitHub-Issue. Die Sprachsteuerung per Siri/Android („Hey Siri, pinn“) versteht Ungarisch noch nicht und antwortet auf Englisch.'],
      ['info', '1.160.0: Neue README.hu.md (kurze ungarische Einführung), Sprachleiste in allen READMEs um Ungarisch ergänzt.'],
      ['info', '1.160.0 geändert: i18n/hu.i18n.js (neu), README.hu.md (neu), js/sprachen.js, js/textkern.js, js/einrichten.js, js/exportieren.js, einrichtung.js, datenexport.js, js/versionslog.js, i18n/versionslog.en.js, pb_hooks/pinn-textkern.js, pinn-pushtext.js, pinn-chat.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-wobistdu.js, pinn-packliste.js, pinn-aufgaben.js, pinn-einrichtung.js, .github/scripts (i18n-keys.js, check-hooks.js), src/version.txt, index.html, alle READMEs.'],
      ['fix', '1.160.1: Zwei Stellen waren noch nicht übersetzt: die Dokument-Kategorien (z. B. „Kaufbelege & Garantie“) und „ausgezahlt“ unter Finanzen → Taschengeld. Beides erscheint jetzt überall in der App-Sprache.'],
      ['info', '1.160.1 geändert: js/dokumente.js, js/sparen.js, js/chatmedien.js, js/fahrzeuge.js, js/listen.js, js/zuhause.js, i18n/*.i18n.js (neuer Schlüssel depot.paidOut), README (alle Sprachen).'],
      ['fix', '1.160.2: Push-Mitteilungen schalten sich nach einem Update nicht mehr auf dem Gerät ab: Das Gerät meldet sich selbst wieder an (auch am iPhone, sobald die neue Version übernommen ist), und jeder Weckruf zeigt immer eine Nachricht – sonst hebt iOS die Anmeldung auf.'],
      ['fix', '1.160.2: Mitteilungen: Die Karte unter Einstellungen → Mein Konto bleibt jetzt vollständig, auch wenn der Server kurz nicht antwortet (letzte Einstellungen und Knöpfe bleiben sichtbar, neuer Versuch nach wenigen Sekunden). „Wie hast du geschlafen?“ öffnet beim Antippen der Push-Nachricht direkt ein kleines Fenster unten mit den drei Gesichtern. Shortcut-Symbole im Dunkelmodus wieder farbig, aber mit weniger Sättigung.'],
      ['info', '1.160.2 geändert: js/mitteilungen.js, js/gesundheit.js, css/dunkelfarbe.css, pb_hooks/pinn-gesundheit.js, pb_hooks/sw.pb.js, README (alle Sprachen).'],
    ],
  },
  {
    v: '1.159', date: '18.11.2026', title: 'Finnisch',
    points: [
      ['new', '1.159.0: Finnisch (Suomi) ist als neue App-Sprache dabei – alle rund 7.500 Texte der App, der Einrichtungs-Assistent, der Datenexport, die Push-Nachrichten vom Server (inklusive Wochenvorschau, Geburtstage, Haustiere, Chat und Notfall) und die finnische Notrufnummer (112 für alle). Auch die WG-Variante („kotitalous“, „asukas“) gibt es, samt finnischer Fallendungen und Pluralregeln. Auswählbar unter Einstellungen → Sprache und Region.'],
      ['info', '1.159.0: Hinweis: Die Übersetzung wurde nicht von Muttersprachlern geprüft – Verbesserungsvorschläge gerne als GitHub-Issue. Die Sprachsteuerung per Siri/Android („Hey Siri, pinn“) versteht Finnisch noch nicht und antwortet auf Englisch.'],
      ['info', '1.159.0: Neue README.fi.md (kurze finnische Einführung), Sprachleiste in allen READMEs um Finnisch ergänzt.'],
      ['info', '1.159.0 geändert: i18n/fi.i18n.js (neu), README.fi.md (neu), js/sprachen.js, js/textkern.js, js/einrichten.js, js/exportieren.js, einrichtung.js, datenexport.js, js/versionslog.js, i18n/versionslog.en.js, pb_hooks/pinn-textkern.js, pinn-pushtext.js, pinn-chat.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-wobistdu.js, pinn-packliste.js, pinn-aufgaben.js, pinn-einrichtung.js, .github/scripts (i18n-keys.js, check-hooks.js), src/version.txt, index.html, alle READMEs.'],
    ],
  },
  {
    v: '1.158', date: '18.11.2026', title: 'Norwegisch',
    points: [
      ['new', '1.158.0: Norwegisch (Norsk, Bokmål) ist als neue App-Sprache dabei – alle rund 7.500 Texte der App, der Einrichtungs-Assistent, der Datenexport, die Push-Nachrichten vom Server (inklusive Wochenvorschau, Geburtstage, Haustiere, Chat und Notfall) und die norwegische Notrufnummer (112 für alle). Auch die WG-Variante („husstand“, „bofelle“) gibt es. Auswählbar unter Einstellungen → Sprache und Region.'],
      ['info', '1.158.0: Hinweis: Die Übersetzung wurde nicht von Muttersprachlern geprüft – Verbesserungsvorschläge gerne als GitHub-Issue. Die Sprachsteuerung per Siri/Android („Hey Siri, pinn“) versteht Norwegisch noch nicht und antwortet auf Englisch.'],
      ['info', '1.158.0: Neue README.nb.md (kurze norwegische Einführung), Sprachleiste in allen READMEs um Norwegisch ergänzt.'],
      ['info', '1.158.0 geändert: i18n/nb.i18n.js (neu), README.nb.md (neu), js/sprachen.js, js/textkern.js, js/einrichten.js, js/exportieren.js, einrichtung.js, datenexport.js, js/versionslog.js, i18n/versionslog.en.js, pb_hooks/pinn-textkern.js, pinn-pushtext.js, pinn-chat.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-wobistdu.js, pinn-packliste.js, pinn-aufgaben.js, pinn-einrichtung.js, .github/scripts (i18n-keys.js, check-hooks.js), src/version.txt, index.html, alle READMEs.'],
    ],
  },
  {
    v: '1.157', date: '18.11.2026', title: 'Dänisch',
    points: [
      ['new', '1.157.0: Dänisch (Dansk) ist als neue App-Sprache dabei – alle rund 7.500 Texte der App, der Einrichtungs-Assistent, der Datenexport, die Push-Nachrichten vom Server (inklusive Wochenvorschau, Geburtstage, Haustiere, Chat und Notfall) und die dänische Notrufnummer (112 für alle). Auch die WG-Variante („husstand“, „bofælle“) gibt es. Auswählbar unter Einstellungen → Sprache und Region.'],
      ['info', '1.157.0: Hinweis: Die Übersetzung wurde nicht von Muttersprachlern geprüft – Verbesserungsvorschläge gerne als GitHub-Issue. Die Sprachsteuerung per Siri/Android („Hey Siri, pinn“) versteht Dänisch noch nicht und antwortet auf Englisch.'],
      ['info', '1.157.0: Neue README.da.md (kurze dänische Einführung), Sprachleiste in allen READMEs um Dänisch ergänzt.'],
      ['info', '1.157.0 geändert: i18n/da.i18n.js (neu), README.da.md (neu), js/sprachen.js, js/textkern.js, js/einrichten.js, js/exportieren.js, einrichtung.js, datenexport.js, js/versionslog.js, i18n/versionslog.en.js, pb_hooks/pinn-textkern.js, pinn-pushtext.js, pinn-chat.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-wobistdu.js, pinn-packliste.js, pinn-aufgaben.js, pinn-einrichtung.js, .github/scripts (i18n-keys.js, check-hooks.js), src/version.txt, index.html, alle READMEs.'],
    ],
  },
  {
    v: '1.156', date: '18.11.2026', title: 'Schwedisch',
    points: [
      ['new', '1.156.0: Schwedisch (Svenska) ist als neue App-Sprache dabei – alle rund 7.500 Texte der App, der Einrichtungs-Assistent, der Datenexport, die Push-Nachrichten vom Server (inklusive Wochenvorschau, Geburtstage, Haustiere, Chat und Notfall) und die schwedischen Notrufnummern (112 für alle). Auch die WG-Variante („hushåll“, „medboende“) gibt es. Auswählbar unter Einstellungen → Sprache und Region.'],
      ['info', '1.156.0: Hinweis: Die Übersetzung wurde nicht von Muttersprachlern geprüft – Verbesserungsvorschläge gerne als GitHub-Issue. Die Sprachsteuerung per Siri/Android („Hey Siri, pinn“) versteht Schwedisch noch nicht und antwortet auf Englisch.'],
      ['info', '1.156.0: Neue README.sv.md (kurze schwedische Einführung), Sprachleiste in allen READMEs um Schwedisch ergänzt.'],
      ['info', '1.156.0 geändert: i18n/sv.i18n.js (neu), README.sv.md (neu), js/sprachen.js, js/textkern.js, js/einrichten.js, js/exportieren.js, einrichtung.js, datenexport.js, js/versionslog.js, i18n/versionslog.en.js, pb_hooks/pinn-textkern.js, pinn-pushtext.js, pinn-chat.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-wobistdu.js, pinn-packliste.js, pinn-aufgaben.js, pinn-einrichtung.js, .github/scripts (i18n-keys.js, check-hooks.js), src/version.txt, index.html, alle READMEs.'],
    ],
  },
  {
    v: '1.155', date: '18.11.2026', title: 'Tschechisch',
    points: [
      ['new', '1.155.0: Tschechisch (Čeština) ist als neue App-Sprache dabei – alle rund 7.500 Texte der App, der Einrichtungs-Assistent, der Datenexport, die Push-Nachrichten vom Server (inklusive Wochenvorschau, Geburtstage, Haustiere, Chat und Notfall) und die tschechischen Notrufnummern (112, Polizei 158, Rettung 155, Feuerwehr 150). Auch die WG-Variante („společná domácnost“, „spolubydlící“) gibt es. Auswählbar unter Einstellungen → Sprache und Region.'],
      ['info', '1.155.0: Hinweis: Die Übersetzung wurde nicht von Muttersprachlern geprüft – Verbesserungsvorschläge gerne als GitHub-Issue. Die Sprachsteuerung per Siri/Android („Hey Siri, pinn“) versteht Tschechisch noch nicht und antwortet auf Englisch.'],
      ['info', '1.155.0: Neue README.cs.md (kurze tschechische Einführung), Sprachleiste in allen READMEs um Tschechisch ergänzt.'],
      ['info', '1.155.0 geändert: i18n/cs.i18n.js (neu), README.cs.md (neu), js/sprachen.js, js/textkern.js, js/einrichten.js, js/exportieren.js, einrichtung.js, datenexport.js, js/versionslog.js, i18n/versionslog.en.js, pb_hooks/pinn-textkern.js, pinn-pushtext.js, pinn-chat.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-wobistdu.js, pinn-packliste.js, pinn-aufgaben.js, pinn-einrichtung.js, .github/scripts (i18n-keys.js, check-hooks.js), src/version.txt, index.html, alle READMEs.'],
    ],
  },
  {
    v: '1.154', date: '18.11.2026', title: 'Sicherheitsfix für Kalender-Adressen',
    points: [
      ['fix', '1.154.0: Sicherheit: Kalender-Adressen werden jetzt geprüft. Wenn ein Termin in iCloud oder Google gelöscht, geändert oder gelesen wird, nutzt der Server die Zugangsdaten des Familien-Kalenders und darf sie nur an die Server von Apple und Google schicken – eine fremde oder ins Heimnetz zeigende Adresse wird abgelehnt. Vorher hätte ein angemeldetes Profil mit einer manipulierten Anfrage die Zugangsdaten an einen beliebigen anderen Server schicken können. Bestehende Kalender funktionieren unverändert.'],
      ['info', '1.154.0 geändert: pb_hooks/calendar-sync.js, js/versionslog.js, js/sprachen.js, i18n/versionslog.en.js, src/version.txt, index.html, alle READMEs.'],
    ],
  },
  {
    v: '1.153', date: '17.11.2026', title: 'Sicherheit aus Home Assistant',
    points: [
      ['new', 'Sicherheit: Admins der Familie fassen unter Einstellungen → Sicherheit Geräte aus Home Assistant zu Gruppen zusammen – Fenster & Türen, Türschlösser, Kameras, Garagentor & Rollläden, Rauch- & Wassermelder, Alarmanlage und Bewegungsmelder. Gruppe benennen, Symbol wählen, passende Sensoren abhaken (pinn. schlägt sie nach Art vor).'],
      ['new', 'Sicherheitsleiste unten auf dem Familien-Dashboard: je Gruppe ein Feld mit Symbol und Ampelpunkt – z. B. „Alles zu“, „Fenster Küche ist offen“, „1 Kamera ist an“, „Alle Kameras sind aus“ oder rot „Alarm: Flur“. Aktualisiert sich alle 30 Sekunden, nur Anzeige.'],
      ['new', 'Neue Kachel „Sicherheit“ in der Übersicht (standardmäßig ganz unten, verschiebbar unter Einstellungen → Übersicht). Erwachsene können dort ein offenes Türschloss zusperren – aufsperren geht aus pinn. heraus nie, Kinder und Gäste sehen keinen Knopf.'],
      ['new', 'Abend-Check: Zu einer selbst gewählten Uhrzeit bekommen alle Admins eine Mitteilung, wenn in einer Gruppe mit 🌙 noch etwas offen, nicht abgeschlossen oder die Alarmanlage unscharf ist (Zeitzone des jeweiligen Geräts). Ist alles zu, kommt nichts.'],
      ['fix', 'Dunkelmodus: Die Knöpfe unter dem Titel einer Aufgabe (Smarthome-Start, Zähler ablesen …) waren blau auf blau – jetzt gut lesbar in Gold.'],
      ['info', '1.153.0 geändert: pb_hooks/pinn-sicherheit.js (neu), sicherheit.pb.js (neu), pinn-smarthome.js, pinn-schema.js, js/sicherheit.js (neu), css/sicherheit.css (neu), js/uebersicht.js, js/profilauswahl.js, js/einstellungen.js, js/versionslog.js, js/sprachen.js, css/dunkelfarbe.css, i18n/ (alle Sprachen, 77 neue Texte), i18n/versionslog.en.js, pinn-setup.sh, src/ (Einstellungen, Kacheln, Dashboard, neues Popup), src/version.txt, index.html, alle READMEs.'],
      ['new', '1.153.1: Gesundheit hat fünf neue Bausteine – Sonnencreme (heutiger UV-Wert am Wohnort, Erinnerung nur an Sonnentagen ab UV 3), Schlaf (Schlafenszeit mit Erinnerung 30 Minuten vorher, morgens „Wie hast du geschlafen?“ mit drei Gesichtern, letzte 7 Nächte), Obst & Gemüse (Portionen-Zähler mit Tagesziel, Erinnerung nur wenn noch etwas fehlt), Zecken-Check (April bis Oktober, abends abhaken) und Vorsorge (Zahnarzt, Check-up, Augenarzt … mit Intervall; für Kinder die U-Untersuchungen nach Alter). Bei Kindern gehen die Erinnerungen wie gewohnt auch an die Eltern.'],
      ['new', '1.153.1: Im eigenen Profil steht „Ich“ statt des eigenen Namens – im Kalender-Filter, bei Aufgaben, in der Familie, der Übersicht, bei Listen und überall sonst; in Sätzen passend gebeugt („von mir“, „für mich“). Gespeichertes, der Notfallpass und Sätze über andere behalten den echten Namen.'],
      ['fix', '1.153.1: Kleinigkeiten – Pfeil bei „Vor einer Wiederherstellung“ als Linien-Symbol statt Emoji; neues Felgen-Symbol (Reifen, breiter Felgenrand, Speichen innen); gelbe Hinweistexte (z. B. bei der Dashboard-PIN) im Dunkelmodus im selben Gold wie der Rest.'],
      ['info', '1.153.1 geändert: pb_hooks/pinn-gesundheit.js, js/gesundheit.js, css/gesundheit.css, js/mitglieder.js, js/symbole.js, css/dunkelfarbe.css, js/aufgaben.js, js/termine.js, js/listen.js, js/sparen.js, js/vertraege.js, js/familie.js, js/hinweise.js, js/kassen.js, js/zuhause.js, js/dokumente.js, js/fahrzeuge.js, js/ausblick.js, js/sterne.js, js/vorrat2.js, js/versionslog.js, js/sprachen.js, i18n/ (alle Sprachen), i18n/versionslog.en.js, src/version.txt, index.html, alle READMEs.'],
      ['fix', '1.153.2: Einrichtungs-Assistent: Die neuen Google-Gemini-Schlüssel, die mit „AQ.“ beginnen (sie enthalten einen Punkt), werden angenommen – vorher meldete „Prüfen“ „gültig“, „Weiter“ lehnte den Schlüssel aber ab. Der Status eines Familienmitglieds („unterwegs“, „zuletzt“) erscheint jetzt in der gewählten Sprache statt immer auf Deutsch. Das Fehlerprotokoll zeigt seine Meldungen für Deutsch auf Deutsch, für alle anderen Sprachen auf Englisch.'],
      ['info', '1.153.2 geändert: pb_hooks/pinn-einrichtung.js, pb_hooks/pinn-protokoll.js, pb_hooks/protokoll.pb.js, einrichtung.js, js/fehlerprotokoll.js, js/familie.js, js/familienkachel.js, js/versionslog.js, js/sprachen.js, i18n/ (alle Sprachen, 2 neue Texte), i18n/versionslog.en.js, src/version.txt, index.html, alle READMEs.'],
    ],
  },
  {
    v: '1.152', date: '17.11.2026', title: 'Eigener Reverse Proxy statt Tailscale',
    points: [
      ['new', 'Zugriff aus dem Internet über einen eigenen Reverse Proxy (z. B. Nginx Proxy Manager, Traefik oder Cloudflare Tunnel) statt Tailscale: Der Proxy leitet an http://<NAS-IP>:8090 weiter, die Familie öffnet pinn. unter der eigenen Adresse – ohne VPN-App. Anleitung in der README unter „Zugriff aus dem Internet mit eigenem Reverse Proxy“.'],
      ['new', 'Echte Besucher-Adresse: pinn. glaubt die vom Proxy weitergereichte Adresse (X-Forwarded-For) nur noch, wenn die Anfrage wirklich von einem vertrauten Proxy kommt (Heimnetz, Docker, Tailscale; mit PINN_PROXY_NETZE anpassbar, z. B. „cloudflare“). So lässt sich die Sperre nach vielen falschen Passwörtern nicht mehr durch gefälschte Adressen umgehen; bei IPv6 zählt das ganze /64-Netz.'],
      ['new', 'Schutz bei Zugriff aus dem Internet: Die PocketBase-Verwaltung (/_/) und PocketBases eigene Anmeldewege sind nur noch im Heimnetz erreichbar, das Start-Passwort „Admin“ funktioniert von außen nicht, und wer viele unbekannte Geräte-IDs an die Ortung schickt, wird eine Stunde lang ignoriert. Im Heimnetz und über Tailscale/WireGuard ändert sich nichts.'],
      ['new', 'Sicherheitswarnungen: Versucht jemand, eine Sperre zu umgehen oder etwas zu erraten (viele falsche Passwörter oder PINs, Start-Passwort aus dem Internet, PocketBase-Verwaltung, fremde Tracker-IDs, ungültige Zugangsschlüssel), bekommen die Admins zusätzlich zur Sperre eine Push-Mitteilung „🚨 Sicherheitswarnung“ mit Adresse, Heimnetz oder Internet und Gerät. Alle Angaben (Browser-Kennung, Sprache, Proxy, Anfrage, Ziel, Versuche, Link zum Nachschlagen der Adresse) stehen im Fehlerprotokoll unter dem neuen Bereich „Sicherheit“ – ein Tippen auf die Mitteilung öffnet ihn. Familien-Sachen gehen an die Admins der Familie und den Hauptadmin, den ganzen Server Betreffendes an alle Admins (ohne Familien- und Profilnamen). Höchstens eine Mitteilung pro Stunde und Adresse.'],
      ['info', '1.152.0 geändert: pb_hooks/pinn-netz.js (neu), netz.pb.js (neu), pinn-alarm.js (neu), pinn-sitzungen.js, benutzer.pb.js, dashboard.pb.js, zuhause.pb.js, sprache.pb.js, smarthome.pb.js, pinn-ortung.js, pinn-protokoll.js, pinn-pushtext.js, js/anmeldemaske.js, js/fehlerprotokoll.js, js/hinweise.js, js/appstart.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen, 14 neue Texte), i18n/versionslog.en.js, .github/scripts/check-hooks.js, docker/docker-compose.portainer.yaml, env.txt, src/version.txt, index.html, alle READMEs.'],
      ['fix', '1.152.1: Wiederherstellen einer Sicherung geht wieder – es brach immer bei „Sicherung prüfen“ ab (egal ob nur Daten oder alles), weil die Sicherung des jetzigen Stands direkt davor beim Aufräumen den Namen der gewählten Sicherung überschrieb. Die dabei entstandenen Sicherungen „Vor einer Wiederherstellung“ sind harmlos und werden von selbst aufgeräumt. Geändert: pinn-wartung.sh (der Container „wartung“ startet nach dem Update von selbst neu).'],
      ['fix', '1.152.1: Portainer-Stack – Sicherungen gehen jetzt wirklich: Ein Teil von 1.151.0 fehlte im Repository, der Dienst „wartung“ hatte nichts zum Starten. Jetzt steckt das Sicherungs-Skript im Image und findet den pinn-Container des Stacks selbst; nächtliche Sicherung, „Jetzt sichern“ und „Wiederherstellen“ (Daten und Einrichtung) gehen wie bei der Skript-Installation, Updates bleiben in Portainer. Geändert: pinn-wartung.sh, docker/Dockerfile, .github/workflows/image.yml, pinn-system.js, js/sicherungen.js, js/serverzugriff.js, i18n/ (1 neuer Text).'],
    ],
  },
  {
    v: '1.151', date: '17.11.2026', title: 'Portainer-Stack mit fertigem Image',
    points: [
      ['new', 'pinn. lässt sich jetzt ohne SSH und ohne Setup-Skript über die Portainer-Stack-Oberfläche installieren: Stacks → Add stack → Web editor → Inhalt von docker/docker-compose.portainer.yaml einfügen → Deploy. Danach wie gewohnt http://<NAS-IP>:8090 öffnen und den Einrichtungsassistenten durchgehen.'],
      ['new', 'Bei jedem Release baut GitHub ein fertiges Image (amd64 und arm64) und veröffentlicht es unter ghcr.io/pinn-shost/pinn – mit Volumes statt Ordnern und ohne feste Container-Namen. Damit gibt es keinen Konflikt mehr mit einem schon vorhandenen Tailscale-Container; läuft Tailscale schon auf dem NAS, wird der Block „tailscale“ im Stack einfach gelöscht.'],
      ['info', 'Update im Stack: Stacks → dein Stack → Editor → „Update the stack“ mit eingeschaltetem „Re-pull image and redeploy“. Enthalten sind pinn., Caddy/DuckDNS (HTTPS), Tailscale und der Dienst „wartung“ für Sicherungen.'],
      ['new', 'Sicherungen im Portainer-Stack: Der Dienst „wartung“ sichert jede Nacht (7 Tage + 4 Wochen) und steckt hinter „Jetzt sichern“ und „Wiederherstellen“ unter Einstellungen → System. Die Sicherungen liegen im Volume „backups“ oder – mit der Variable PINN_BACKUP_DIR – in einem NAS-Ordner. Updates per Knopf gibt es im Image-Betrieb nicht (auch die automatische Aktualisierung ist aus): die macht Portainer.'],
      ['new', 'Traccar (GPS-Tracker mit SIM-Karte) und der Umweg zu Home Assistant (VM auf dem NAS) sind als auskommentierte Blöcke am Ende der Stack-Datei vorbereitet: einfach das „#“ davor entfernen und den Stack aktualisieren.'],
      ['info', '1.151.0 Läuft pinn. als Image, zeigt „Sicherungen & Updates“ den Hinweis auf Portainer; Sicherungen und Wiederherstellen laufen über den Dienst „wartung“ (nur pb_data und konfig – die App selbst steckt im Image).'],
      ['info', '1.151.0 geändert: docker/ (neu: Dockerfile, entrypoint.sh, fetch-libs.sh, docker-compose.portainer.yaml), .github/workflows/image.yml (neu), pinn-wartung.sh, pb_hooks/pinn-system.js, js/sicherungen.js, js/sprachen.js, js/versionslog.js, i18n/ (de, en, fr, es, it, pt, zh, ja, ko, nl, ru, tr, pl, uk, versionslog.en.js), src/ (Version), index.html, alle READMEs. Kein Eingriff in bestehende Installationen.'],
    ],
  },
  {
    v: '1.150', date: '13.11.2026', title: 'Zeiten in deiner Region, Shortcuts mit Schnellfenstern',
    points: [
      ['new', 'Erinnerungen zur richtigen Uhrzeit: pinn. rechnet die Erinnerungen jetzt in der Zeitzone deines Geräts – mit der Sommer- und Winterzeit deiner Region. Du musst nichts einstellen: Dein Gerät meldet dem Server still seine Zeitzone, auch nach einem Umzug oder auf Reisen. Gilt jetzt für die Erinnerungen der Gesundheitsseite (Medikamente & Vitamine, Trinken, Hände waschen): Jede Person bekommt sie nach ihrer eigenen Uhr. Alle künftigen Erinnerungen nutzen dieselbe Uhr.'],
      ['info', 'Noch nach mitteleuropäischer Zeit: die älteren Erinnerungen (Geburtstage, Haustiere, Packliste, Vorrat, Verträge, Dokumente, Wochenvorschau u. a.) – sie folgen in einer der nächsten Versionen.'],
      ['new', 'Shortcuts: Eine neue Kachel auf der Übersicht zeigt App-Symbole, die direkt zur Funktion führen – Trinken (mit „750 / 2000 ml“), Hände waschen (ein Tipp zählt +1), Medikamente, Einkauf, neue Aufgabe, neuer Termin, Zettel, Chat, Heute kochen, Putzplan, Pflanzen, Haustiere, Vorrat, Ausgabe erfassen, Einnahme erfassen, Finanzen, SOS und Unterwegs. Jede App hat ein eigenes Symbol im gleichen App-Stil.'],
      ['info', 'Einstellen: Unter Einstellungen → Übersicht gibt es „Shortcuts“ zum Aufklappen. Dort schaltest du die Apps ein, die auf der Übersicht erscheinen sollen. Die Auswahl gilt nur für dein Profil, auf allen deinen Geräten. Ohne gewählte App bleibt die Kachel ausgeblendet; Reihenfolge und Ein/Aus der Kachel stellst du wie bei den anderen Kacheln ein.'],
      ['new', 'Schnellfenster: Langes Drücken auf einen Shortcut (am Computer: Rechtsklick) öffnet ein kleines Fenster für genau diese Funktion mit den wichtigsten Aktionen. Ein kurzer Tipp öffnet die Funktion wie bisher. Das Fenster bleibt nach einer Aktion offen – mehrere Dinge nacheinander sind möglich.'],
      ['new', 'Trinken: Getränk und Menge wählen wie auf der Gesundheitsseite, dazu Fortschritt und Hinweis. „Rückgängig“ nimmt den letzten Eintrag zurück – 10 Minuten lang; danach ist der Knopf ausgegraut und verschwindet nach Ablauf der 10 Minuten ganz. Hände waschen: Plus und Minus mit der Zahl von heute. Medikamente: heutige Einnahmen abhaken.'],
      ['new', 'Einkauf: Liste wählen, Artikel eintippen und hinzufügen, offene Artikel abhaken. Aufgabe und Putzplan: heutige Aufgaben abhaken, neue Aufgabe anlegen. Termin: Termine von heute, neuer Termin. Heute kochen: Gerichte von heute als gekocht markieren, Rezept öffnen, Essen planen. Zettel: Text eintippen und anpinnen.'],
      ['new', 'Haustiere: Fütterungen abhaken oder „Gefüttert“. Vorrat: was fast leer ist oder bald abläuft. Pflanzen: Schnellwahl der Seiten in Zuhause. Ausgabe und Einnahme: Betrag, Zweck und Kategorie eintippen und speichern – über den normalen Speicherweg (Kassen, Budget-Hinweis). Finanzen, Chat: Schnellwahl. SOS mit Countdown zum Abbrechen (schließt du das Fenster, wird abgebrochen); Unterwegs ein- und ausschalten und den Standort einmal senden.'],
      ['info', 'Wer was sieht: Gesundheits-Apps, SOS und Unterwegs nicht für Gäste; Finanz-Apps nur mit Zugriff auf Finanzen; bei Kindersperre gelten die gewohnten Sperren.'],
      ['info', 'Geändert: pb_hooks/pinn-zeit.js, pb_hooks/zeit.pb.js, js/zeit.js, js/kurzbefehle.js, js/kurzfenster.js, css/kurzbefehle.css (alle neu), pb_hooks/pinn-gesundheit.js, js/appstart.js, js/uebersicht.js, js/uebersichteinstellungen.js, js/ansichten.js, js/design.js, js/gesundheit.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen), i18n/versionslog.en.js, src/ (Version, rahmen.html, teile/seiten/kacheln.html, einstellungen.html), index.html, pinn-setup.sh, alle READMEs. Enthält 1.149.1.'],
      ['fix', '1.150.1 Shortcuts im eigenen Menüpunkt: Die Auswahl der Apps steht jetzt unter Einstellungen → Shortcuts. Vorher klappte beim Öffnen von „Shortcuts“ die Übersicht-Einstellung zu, und die Seite ließ sich nicht mehr scrollen. Unter Einstellungen → Übersicht schaltest du die Kachel wie jede andere ein oder aus („Apps wählen“ führt zur Auswahl). Solange du noch nichts gewählt hast, zeigt die Kachel eine Standardauswahl (Trinken, Einkauf, Aufgabe, Termin, Heute kochen, Zettel, Ausgabe, Putzplan); ist keine App gewählt, bietet sie „Apps wählen“ an, statt zu verschwinden.'],
      ['info', '1.150.1 geändert: js/kurzbefehle.js, css/kurzbefehle.css, js/uebersicht.js, js/uebersichteinstellungen.js, js/design.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen), i18n/versionslog.en.js, src/ (Version, teile/seiten/einstellungen.html, kacheln.html), index.html, alle READMEs. Kein Server-Teil.'],
      ['fix', '1.150.2 Shortcuts bleiben auf der Übersicht: Ein Tipp auf Trinken, Medikamente, Einkauf, Heute kochen, Putzplan, Haustiere, Vorrat, SOS und Unterwegs öffnet jetzt das Fenster unten, statt zur Seite zu springen – dort klickst du dich durch, und ein kurzer Hinweis unten sagt, was passiert ist (z. B. „✓ Milch abgehakt“). Aufgabe, Termin, Zettel, Ausgabe und Einnahme öffnen wie bisher ihr Fenster, Hände waschen zählt +1. Nur Chat, Finanzen und Pflanzen sind einfache Links zur Seite; „Öffnen ›“ im Fenster führt immer zur ganzen Seite. Behoben: Nach dem Wechsel auf eine andere Seite (z. B. Rezepte oder Einkauf) stand unten noch die Kachel „Shortcuts“.'],
      ['new', '1.150.2 Eine oder mehrere Reihen: Unter Einstellungen → Shortcuts wählst du für das Handy und für Tablet & Computer getrennt die Darstellung der Kachel. „Eine Reihe“ zeigt die Shortcuts nebeneinander – zur Seite wischen, um die übrigen zu sehen. „Mehrere Reihen“ füllt alle deine Shortcuts nach unten auf (wie bisher).'],
      ['info', '1.150.2 geändert: js/kurzbefehle.js, js/kurzfenster.js, css/kurzbefehle.css, js/uebersicht.js, js/design.js, js/ansichten.js, js/rezepte.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen, 11 neue Texte), i18n/versionslog.en.js, src/ (Version, teile/seiten/einstellungen.html, kacheln.html), index.html, alle READMEs. Enthält 1.150.1. Kein Server-Teil.'],
      ['new', '1.150.3 Alle Erinnerungen nach deiner Uhr: Geburtstage, Haustiere, Packliste, Vorrat (Haltbarkeit), Verträge, Dokumente, Wochenvorschau, Monatsausblick und Jahresrückblick, Termin-Erinnerungen, Tagesübersicht, Aufgaben- und Müll-Erinnerung, Pinnwand-Zettel, Sprachsteuerung, Smarthome und die Ortungs-Meldungen rechnen jetzt in der Zeitzone deines Geräts (mit Sommer- und Winterzeit deiner Region) statt fest in Mitteleuropäischer Zeit. Nichts einzustellen. Persönliche Hinweise richten sich nach der jeweiligen Person, Hinweise für die ganze Familie (z. B. Packliste, Vorrat, Verträge, Dokumente, Pinnwand, Müll) nach der Zeitzone eines Familien-Admins.'],
      ['new', '1.150.3 Eltern erinnern mit: Bei Kindern bekommen auch die Eltern (alle Erwachsenen der Familie) die Erinnerung zum Trinken, zu Medikamenten und zum Händewaschen – mit dem Namen des Kindes vor dem Titel. Hat das Kind kein eigenes Profil, erreicht die Erinnerung nur die Eltern. In den Erinnerungs-Einstellungen der Gesundheitsseite gibt es dafür pro Kind den Schalter „Eltern auch erinnern“ (Standard: an).'],
      ['fix', '1.150.3 Shortcuts ohne Überschrift: Die Kachel auf der Übersicht zeigt nur noch die Apps, getrennt durch die Linie – ohne die Überschrift „Shortcuts“.'],
      ['info', '1.150.3 geändert: pb_hooks/pinn-zeit.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-packliste.js, pinn-vorrat.js, pinn-vertraege.js, pinn-dokumente.js, pinn-ausblick.js, pinn-pinnwand.js, pinn-aufgaben.js, pinn-push.js, pinn-smarthome.js, pinn-sprache.js, pinn-ortung.js, pinn-gesundheit.js, js/gesundheit.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen, 1 neuer Text), i18n/versionslog.en.js, src/ (Version, teile/seiten/kacheln.html), index.html, alle READMEs. Enthält 1.150.2.'],
      ['fix', '1.150.4 Benachrichtigungen bleiben nach Updates an: Der Server legte bei einem kurzen Lesefehler seiner Push-Schlüsseldatei (das kann während eines Updates passieren) einfach einen neuen Schlüssel an – damit waren alle Geräte abgemeldet und Push musste überall neu eingeschaltet werden. Der Schlüssel wird jetzt nie mehr ersetzt, solange er vorhanden ist, sicher gespeichert und zusätzlich als Sicherungskopie aufbewahrt. Beim Zusammenführen doppelter Geräte geht eine funktionierende Push-Anmeldung nicht mehr verloren.'],
      ['new', '1.150.4 Ein Tipp genügt: Hat ein Gerät seine Push-Anmeldung trotzdem einmal verloren (z. B. hat iOS sie zurückgesetzt), meldet pinn. sich beim Start von selbst wieder an. Geht das nicht ohne dich, erscheint unten „Benachrichtigungen auf diesem Gerät wurden zurückgesetzt“ mit „Wieder einschalten“ – kein Umweg über die Einstellungen. Der Server merkt sich pro Gerät, ob Benachrichtigungen an waren.'],
      ['info', '1.150.4 geändert: pb_hooks/pinn-push.js, pb_hooks/push.pb.js, pb_hooks/pinn-sitzungen.js, js/mitteilungen.js, js/appstart.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen, 3 neue Texte), i18n/versionslog.en.js, src/version.txt, index.html.'],
      ['new', '1.150.5 Neues Banner bei Gesundheit: Oben auf der Gesundheitsseite und auf der Seite jeder Person ist wieder ein Banner – mit Wasser, das mit dem Getrunkenen des Tages steigt, aufsteigenden Bläschen, Herzschlag-Linie mit schlagendem Herz und schwebenden Dingen (Tablette, Apfel, Seife, Blatt), nachts mit Sternen. Auf der Übersicht zeigt es, wie viele ihr Trinkziel erreicht haben und wie viele Medikamente genommen sind.'],
      ['info', '1.150.5 Trinken aufgeräumt: Unter „Getrunken“ gibt es jetzt ein aufklappbares Feld „Einstellungen“. Darin stehen das Tagesziel (änderbar), die heute schon getrunkenen Getränke (zum Löschen) und die Erinnerung. Zugeklappt siehst du daneben kurz Ziel und Anzahl. Der Shortcut „Heute kochen“ heißt jetzt „Kochen“.'],
      ['info', '1.150.5 Entsperren mit Face ID startet nicht mehr von selbst, sondern erst mit dem Knopf – so springt Face ID direkt an, ohne das Apple-Fenster „Passkey verwenden“. Der Knopf sitzt jetzt groß unten, mit dem Daumen gut erreichbar.'],
      ['info', '1.150.5 geändert: js/gesundheit.js, css/gesundheit.css, js/entsperren.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen, 2 neue Texte, „Kochen“), i18n/versionslog.en.js, src/version.txt, index.html.'],
      ['fix', '1.150.6 Face ID entsperrt wieder von selbst: Beim Öffnen von pinn. fragt die Sperre wieder von allein nach Face ID, wie vor 1.150.5. iOS zeigt vor Face ID immer sein eigenes Fenster „Passkey verwenden“ – das lässt sich aus einer Web-App nicht überspringen, auch nicht mit dem Knopf. Der Knopf hatte deshalb nur einen zweiten Tipp verlangt. Der große Knopf unten bleibt, falls du das Fenster wegwischst.'],
      ['info', '1.150.6 geändert: js/entsperren.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/version.txt, index.html, alle READMEs. Kein Server-Teil.'],
      ['new', '1.150.7 Eigene Wetter-Symbole: Statt der Apple-Emojis hat die Wetter-Anzeige jetzt eigene, schlichte Linien-Symbole im Stil der Shortcuts – Sonne, Mond, Wolken, Nebel, Regen, Schnee, Gewitter, Wind, UV, Sonnenaufgang, Wasser, Thermometer und die Kleidungs-Tipps (Schirm, Mütze, Jacke, kurze Hose, Sonnencreme). Sonne und Blitz sind in Senf gehalten, alles andere nimmt die Textfarbe – im Dunkelmodus wechseln sie mit. Gilt für die Wetter-Ansicht, die Wetter-Kachel, die Kopfzeile, die Uhr am Dashboard, die Wochenvorschau und die Urlaubs-Karten. Nachts zeigt die Stundenvorhersage Mond statt Sonne.'],
      ['new', '1.150.7 Eigene Symbole in der ganzen App: Rund 150 schlichte Linien-Symbole im gleichen Stil ersetzen jetzt überall die Apple-Emojis – Sterne, Haken, Warnungen, Orte, Geschenke, Uhr, Kalender, Schloss, Post, Werkzeug, Gesundheit, Haus, Geld, Wetter und mehr. Sie nehmen die Textfarbe an (Dunkelmodus inklusive), Blitz, Funken und Ähnliches sind in Senf.'],
      ['info', '1.150.7 Als Emoji bleiben: Tiere, Essen, Kleidung, Pflanzen, Fahrzeuge, Sport und Spielzeug (die man selbst auswählt), Profilbilder, Chat-Texte, Eingabefelder und Push-Nachrichten. Das Reise-Symbol einer Packliste und die Gartenhinweise bei Zuhause zeigen jetzt ebenfalls die neuen Symbole, gespeichert wird weiterhin das Emoji.'],
      ['info', '1.150.7 geändert: js/symbole.js (neu), js/wetterlogos.js und css/wetterlogos.css, js/familie.js, js/grundlagen.js, js/profilauswahl.js, js/wetterkachel.js, js/ausblick.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/ (Version, rahmen.html), pinn-setup.sh, index.html, alle READMEs. Enthält 1.150.6. Kein Server-Teil.'],
      ['new', '1.150.8 Symbole vervollständigt: Fast alle Emojis der App sind jetzt durch eigene Symbole ersetzt – auch Essen, Haushalt, Fahrzeuge, Pflanzen, Kleidung, Spielzeug und Sport (Räume bei Haushalt, Müll-Arten, Fahrzeug-Arten, Garten, Wecker, Kalender-Umschalter, Countdown auf der Pinnwand u. a.). Tiere und Profilbilder bleiben Emojis.'],
      ['new', '1.150.8 Kategorie-Symbole aus der App: Bei den Kategorien in Finanzen, Verträge, Dokumente und Vorrat wählst du das Symbol jetzt aus rund 150 fertigen Symbolen statt mit der Emoji-Tastatur. Gleiche Kategorien haben überall dasselbe Symbol (z. B. Auto & Mobilität, Gesundheit, Lebensmittel); bestehende Kategorien mit dem alten Standard-Symbol werden angepasst.'],
      ['new', '1.150.8 Neue Banner-Fahrzeuge: In den Szenen von Zuhause und Fahrzeuge fahren jetzt eigene bunte Fahrzeuge (Limousine, Kleinwagen, SUV, Taxi, Transporter, Bus, Lkw, Fahrrad, Motorrad, Roller, Tretroller, Flugzeug) statt der Emojis. Das Gesundheits-Banner bekommt etwas Farbe.'],
      ['fix', '1.150.8 Kleinigkeiten: Wetter „Jetzt“ ohne gestrichelten Rand (grau wie morgen und übermorgen), Uhr und Wetter am Dashboard in der App-Schrift, Symbol der Essensplanungs-Liste auch im hellen Modus weiß, Symbole sitzen auf der Textlinie (Frühstück, Mittag, Abend nicht mehr tiefgestellt).'],
      ['info', '1.150.8 geändert: js/szenen.js und js/symbolwahl.js (neu), js/symbole.js, css/wetterlogos.css, js/zustand.js, js/zuhause.js, js/fahrzeuge.js, js/gesundheit.js, js/finanzen.js, js/vertraege.js, js/dokumente.js, js/vorrat.js, js/vorrat2.js, js/einkauf.js, js/profilauswahl.js, js/haushalt.js, js/einkaufseingabe.js, js/familie.js, css/dashboard.css, css/uebersicht.css, css/gesundheit.css, i18n/ (Symbol-Beschriftung), src/ (Version, rahmen.html), pinn-setup.sh, index.html, alle READMEs. Kein Server-Teil.'],
      ['new', '1.150.9 Farbe bei den Symbolen: Am Tag sind die Symbole jetzt leicht ausgemalt (weiße Flächen, Sonne gelb, Regen blau, Auto rot, Werkzeug grau, Pflanzen grün …) – im gleichen Linien-Stil. Der Dunkelmodus und Symbole auf farbigen Flächen bleiben unverändert.'],
      ['new', '1.150.9 Fahrzeug-Symbole: Beim Fahrzeug wählst du statt des Auto-Emojis ein Linien-Symbol (Limousine, SUV, Taxi, Transporter, Pick-up, Sportwagen, Traktor, Wohnwagen, Motorrad, Fahrrad, E-Bike, Roller, Flugzeug, Schiff …). Firmenlogos von Marken gibt es nicht.'],
      ['new', '1.150.9 Pflanzen-Symbole: Bei Pflanzen (Zuhause) wählst du das Symbol aus der App – mit neuen Symbolen für Kaktus, Palme, Tulpe, Sonnenblume, Rose, Lavendel, Kleeblatt, Pilz, Tomate, Erdbeere, Mais und Chili.'],
      ['new', '1.150.9 Lichtschein im Banner: Die Fahrzeuge in den Bannern von Fahrzeuge und Zuhause leuchten nachts nur noch vorne leicht gelblich und hinten rot; tagsüber gibt es keinen Schein.'],
      ['info', '1.150.9 geändert: js/symbole2.js (neu), css/symbolfarbe.css (neu), js/symbole.js, js/wetterlogos.js, js/symbolwahl.js, js/fahrzeuge.js, js/zuhause.js, js/dokumente.js, css/fahrzeuge.css, src/ (Version, rahmen.html), pinn-setup.sh, index.html, alle READMEs. Kein Server-Teil.'],
      ['new', '1.150.10 Dunkelmodus: Blaue Schrift ist jetzt Gold (angemeldete Geräte, Listen, „Einkauf planen“, „auf der Liste“, ausgewählte Felder), ebenso die Haken beim Abhaken (Tiere füttern, Gesundheit, Aufgaben, Listen). Die Balken bei Haushalt haben die Raumfarbe, der Hinweis im Chat und „gelöscht“-Hinweise sind lesbar und abgesetzt, die Büroklammer ist weiß, „Kündbar bis“, „Im Blick“ und die Texte darunter sind gut lesbar.'],
      ['new', '1.150.10 Noch mehr Symbole statt Emoji: Profilbilder (Baby, Junge, Mädchen, Mann, Frau, Opa, Oma), Familie und WG sowie Tiere (Hund, Katze, Kaninchen, Hamster, Vogel, Küken, Fisch, Pferd, Schildkröte, Schlange) – auch bei Kliniktasche, Geschenkliste „Ostern“, Checkliste und Finanz-Kategorien. In Auswahllisten (z. B. Kategorie beim neuen Vertrag) steht nur der Text, weil dort keine Symbole möglich sind.'],
      ['new', '1.150.10 Neuer Haustiere-Banner: Bunte Tiere (Hund, Katze, Kaninchen, Hamster, Vogel, Pferd, Schildkröte, Schmetterling, Eule) laufen über die Wiese – passend zu den Tieren der Familie.'],
      ['new', '1.150.10 Tier-Tagebuch: Eine abgehakte Vorsorge (z. B. Impfung) erscheint jetzt im Tagebuch. Mit dem × dort nimmst du ein versehentliches Abhaken zurück – die Vorsorge hat dann wieder ihren alten Termin.'],
      ['info', '1.150.10 geändert: css/dunkelfarbe.css und js/symbole3.js (neu), js/symbole.js, js/szenen.js, js/familie.js, js/haushalt.js, css/symbolfarbe.css, css/haustierewetter.css, js/sprachen.js, js/versionslog.js, i18n/ (de, en, fr, es, it, pt, zh, ja, ko, nl, ru, tr, pl, uk, versionslog.en.js), src/ (Version, rahmen.html), pinn-setup.sh, index.html, alle READMEs. Kein Server-Teil.'],
      ['fix', '1.150.11 Symbole und Kleinigkeiten: „Haare kämmen“ auf der Kinderseite hat ein eigenes Symbol (Kamm). Bei Finanzen → Depot (und bei Sparzielen) steht neben dem Namen kein Emoji-Feld mehr – das Symbol wählst du in der Reihe darunter. In den Auswahllisten für Kassen (z. B. beim neuen Vertrag) erscheinen Haushalts- und Familienkasse ohne Emoji, nur mit Namen. Das Werkzeug ist jetzt ein Maulschlüssel. „Menüs für Gäste“ in den Einstellungen zeigt das Symbol der zwei Personen (wie der Knopf zurück zum Dashboard) statt des Affen. Ein Tipp auf das Logo neben dem Familiennamen oben führt wieder zur Übersicht. Die Karte „Benachrichtigungen“ (Einstellungen → Mein Konto) wird jetzt zuerst gefüllt, damit „Auf diesem Gerät aktivieren“ immer erscheint. Im Dunkelmodus sind die Shortcut-Symbole grau; im Hellmodus bleiben sie farbig.'],
      ['info', '1.150.11 geändert: js/symbole.js, js/symbole3.js, js/ansichten.js, js/konto.js, css/dunkelfarbe.css, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/ (Version, teile/popups/sparen.html, teile/seiten/konto.html), index.html, alle READMEs. Kein Server-Teil.'],
    ],
  },
  {
    v: '1.149', date: '13.11.2026', title: 'Gesundheit – Trinken, Medikamente und Notfallpass',
    points: [
      ['new', 'Gesundheit unter Familie: Der Reiter „Notfall“ heißt jetzt „Gesundheit“, ebenso der Knopf in der Familien-Übersicht. Jede Person hat eine eigene Gesundheitsseite aus Bausteinen (wie bei Zuhause): Trinken, Medikamente & Vitamine, Hände waschen, Werte (Gewicht, Blutdruck, Puls), Impfungen und Arzttermine – jeder schaltet ein, was er braucht.'],
      ['new', 'Trinken: Tagesziel wählen und auf „Getrunken“ tippen – erst das Getränk (Wasser, Saft, Kaffee, Tee, Milch, Limo & Schorle), dann die Menge als mehr oder weniger volles Glas. pinn. zählt mit und sagt, wie viel bis zum Ziel noch fehlt, wie viel das pro Stunde ist und ob du im Plan liegst.'],
      ['new', 'Medikamente & Vitamine mit Uhrzeiten und täglichem Abhaken; Hände waschen zählt mit; Werte, Impfungen (mit Auffrisch-Termin) und Arzttermine lassen sich eintragen.'],
      ['info', 'Notfallpass: steckt jetzt in der Gesundheitsseite und wird mit einem Haken eingeschaltet – ist er noch leer, öffnet sich gleich das Formular. Alles bisher Eingetragene bleibt erhalten und ist weiter für die ganze Familie sichtbar, auch offline. Ausschalten blendet ihn nur aus.'],
      ['info', 'Wer was sieht: Gesundheitsdaten sieht nur die Person selbst, bei Kindern (Kindersperre, Kinderseite oder unter 18) auch die Erwachsenen. Sie liegen in einer eigenen, geschützten Sammlung auf dem Server.'],
      ['info', 'Geändert: js/gesundheit.js, css/gesundheit.css, pb_hooks/gesundheit.pb.js, pb_hooks/pinn-gesundheit.js (alle neu), pb_hooks/pinn-schema.js, js/familie.js, js/serverzugriff.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen), i18n/versionslog.en.js, src/ (Version, rahmen.html, teile/seiten/familie.html), index.html, pinn-setup.sh, alle READMEs. Enthält 1.148.2.'],
      ['new', '1.149.1 Push-Erinnerungen: Auf der Gesundheitsseite lässt sich bei Trinken, Medikamenten & Vitaminen und Hände waschen eine Erinnerung einschalten. Medikamente kommen zur eingetragenen Uhrzeit, Trinken im gewählten Abstand zwischen zwei Uhrzeiten (mit der noch fehlenden Menge; keine Meldung, wenn das Ziel erreicht ist oder du gerade getrunken hast), Hände waschen zu festen Uhrzeiten.'],
      ['info', '1.149.1 Wer die Erinnerung bekommt: nur die Person selbst, auf ihren eigenen Geräten (dort müssen Benachrichtigungen eingeschaltet sein). Tippen auf die Meldung öffnet die Gesundheitsseite – beim Trinken gleich das Trink-Popup.'],
      ['info', 'Geändert (1.149.1): pb_hooks/pinn-gesundheit.js, pb_hooks/gesundheit.pb.js, js/gesundheit.js, css/gesundheit.css, js/hinweise.js, js/fortsetzen.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen), i18n/versionslog.en.js, src/ (Version), index.html, alle READMEs. Enthält 1.149.0.'],
    ],
  },
  {
    v: '1.148', date: '12.11.2026', title: 'Weiter, wo du aufgehört hast',
    points: [
      ['new', 'Familien-Dashboard: Öffnest du dein Profil nach einer Pause wieder mit der PIN, landest du dort, wo du aufgehört hast – nicht mehr auf der Übersicht. Ein offenes Rezept ist wieder offen, mit der eingestellten Personenzahl und an der Stelle, bis zu der du gelesen hast.'],
      ['new', 'Gemerkt werden außerdem die Seite (z. B. Listen, Aufgaben, Finanzen), die geöffnete Liste, der Reiter in Zuhause und bei Fahrzeugen und auf dem Handy der Reiter der Übersicht. Jedes Profil hat seinen eigenen Platz.'],
      ['info', 'Das gilt, solange die App geöffnet bleibt (auch im Hintergrund) und höchstens 12 Stunden. Nach dem Schließen der App, nach „Abmelden“ auf dem eigenen Gerät oder über einen Link aus einer Benachrichtigung startest du wie gewohnt. Auch auf dem eigenen Gerät bleibt die Seite jetzt erhalten, wenn die App neu lädt (z. B. nach einem Update).'],
      ['info', 'Geändert: js/fortsetzen.js (neu), js/appstart.js, js/dashboard.js, js/anmeldung.js, js/rezepte.js, js/sprachen.js, js/versionslog.js, src/ (Version, rahmen.html), index.html, pinn-setup.sh, i18n/versionslog.en.js, alle READMEs. Kein Server-Teil.'],
      ['fix', '1.148.1: Familien-Dashboard – nach „Zur Profilauswahl“ und der PIN ist ein offenes Rezept jetzt wieder offen. Behoben: Beim ersten Bildschirm-Wechsel nach dem Start (z. B. wenn das iPad die App wieder zeigt) wurde die Seite neu aufgebaut und das Rezept geschlossen. Beendet iOS die App, während das Dashboard auf der Profilauswahl wartet, bleibt die Notiz auf dem Dashboard jetzt trotzdem erhalten (höchstens 12 Stunden), und ein übrig gebliebener Zusatz in der Adresse verhindert das Weitermachen nicht mehr. Dreht man das iPad, bleibt ein offenes Rezept offen.'],
      ['info', '1.148.1 geändert: js/fortsetzen.js, js/ansichten.js, js/appstart.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/ (Version), index.html, alle READMEs. Kein Server-Teil.'],
      ['fix', '1.148.2: Familien-Dashboard – meldest du dich auf einem Dashboard-Gerät über „Mit Passwort anmelden“ mit einem Profil einer anderen Familie an, ist das jetzt eine ganz normale Sitzung: der Dashboard-Knopf oben fehlt und „Abmelden“ beendet sie. Vorher führte der Knopf zurück zum Dashboard der ersten Familie. In den Einstellungen steht jetzt dort, dass das Gerät das Dashboard einer anderen Familie ist (pro Gerät gibt es nur ein Dashboard).'],
      ['info', '1.148.2 geändert: js/dashboard.js, js/anmeldung.js, js/profilauswahl.js, js/dashboardkonto.js, js/sprachen.js, js/versionslog.js, i18n/ (alle Sprachen, neuer Text), i18n/versionslog.en.js, src/ (Version, teile/seiten/konto.html), index.html, alle READMEs. Kein Server-Teil.'],
    ],
  },
  {
    v: '1.147', date: '11.11.2026', title: 'Face ID & Fingerabdruck, Geräte richtig erkannt, Widget mit Haus & Garten, Jahreszeiten nach Wunsch',
    points: [
      ['new', 'Face ID, Touch ID und Fingerabdruck: Unter Konto lässt sich pinn. pro Gerät sperren. Beim Öffnen und nach einer Pause (sofort, 1, 5 oder 15 Minuten) fragt das Handy nach Gesicht oder Finger – auf iPhone und iPad, Android und Computern mit Touch ID oder Windows Hello. Das Gerät prüft selbst, pinn. sieht davon nichts. Klappt es nicht, meldest du dich mit dem Passwort neu an. Nicht auf dem Familien-Dashboard und nicht für Gäste.'],
      ['new', 'Angemeldete Geräte zeigen das richtige Gerät: Die App meldet bei jedem Start Name und Art des Geräts (Handy, Tablet, Computer) – statt „Browser“ mit Laptop-Symbol steht dort jetzt z. B. „iPhone · App“ mit Handy-Symbol. Jeder Eintrag hat eine kurze ID zum Unterscheiden, und mit ✏️ gibst du einem Gerät einen eigenen Namen.'],
      ['fix', 'Geräte, die Benachrichtigungen bekommen, aber nicht in der Liste standen (z. B. ein älterer Mac-Login), erscheinen jetzt als „Nur Benachrichtigungen“ und lassen sich dort entfernen.'],
      ['new', 'Widget: offene Aufgaben mit leerem Kreis, erledigte mit Haken. Neue Auswahl „Haus & Garten“ – die Aufgaben aus dem Wartungsplan (z. B. Rauchmelder, Dachrinne, Hecke) erscheinen im Widget, auch schon vor dem Fälligkeitstag mit Datum. Skript dafür einmal neu kopieren.'],
      ['new', 'Jahreszeiten: Unter Darstellung → Jahreszeiten (zum Aufklappen) gibt es die Knöpfe „Winter“ und „Weihnachten“. Im Fenster dazu wählst du den Zeitraum selbst (voreingestellt 1. Dezember – 6. Januar bzw. 1. – 26. Dezember) und schaltest einzelne Teile an oder aus: Schnee auf Schrift, Logo und Kacheln, Schneefall über den ganzen Bildschirm, Winterlandschaft auf dem Dashboard, Lichterkette, Weihnachtsmann, Mütze, Stechpalme und Bäumchen. Gilt für dein Profil auf allen Geräten.'],
      ['info', 'Einstellungen: „Sprachsteuerung“ heißt jetzt „Sprachsteuerung & Widgets“, die drei Anleitungen (iPhone, Android, Widgets) sind beim Öffnen zugeklappt.'],
      ['info', 'Geändert: js/entsperren.js (neu), js/geraete.js, js/verbindung.js, js/mitteilungen.js, js/konto.js, js/sprachsteuerung.js, js/winterzeit.js, css/winterzeit.css, js/design.js, js/sprachen.js, js/versionslog.js, pb_hooks/pinn-sitzungen.js, pb_hooks/sitzungen.pb.js, pb_hooks/pinn-sprache.js, pb_hooks/sprache.pb.js, src/ (Konto, Einstellungen, neues Fenster „Jahreszeiten“, Liste der Skripte, Version), index.html, pinn-setup.sh, i18n/ (45 neue Texte in allen vierzehn Sprachen), i18n/versionslog.en.js, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
      ['fix', '1.147.1: Angemeldete Geräte erscheinen nicht mehr doppelt – ein Gerät, das sich zweimal gleichzeitig angemeldet hat (z. B. das Familien-Dashboard am Mac), steht jetzt einmal in der Liste, zählt einmal, und „Abmelden“ entfernt es ganz. „Nur Benachrichtigungen“ entfällt: Eine übrig gebliebene Benachrichtigungs-Adresse eines Geräts, das schon angemeldet ist, wird automatisch entfernt, damit nichts doppelt ankommt. Unter „Sprachsteuerung & Widgets“ steht der persönliche Link jetzt direkt in den Feldern „Siri-Kurzbefehl“ und „Android“ statt in der Gesamtübersicht.'],
      ['info', '1.147.1 geändert: js/geraete.js, js/sprachsteuerung.js, js/sprachen.js, js/versionslog.js, pb_hooks/pinn-sitzungen.js, src/ (Version), index.html, i18n/ (4 Texte entfernt, alle Sprachen), i18n/versionslog.en.js, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
    ],
  },
  {
    v: '1.146', date: '10.11.2026', title: 'Schnee passend zu jeder Überschrift, Update-Uhrzeit nach Region',
    points: [
      ['new', 'Schnee nach Maß: Der Schnee auf den Überschriften wird jetzt für jede Überschrift einzeln gezeichnet. pinn. misst jeden Buchstaben der ersten Zeile in der echten Schrift – der Schnee liegt direkt auf den Buchstaben (auf hohen höher, auf kleinen tiefer), hat Klumpen und hier und da einen Tropfen, lässt die Lücken zwischen Wörtern frei und spart Emoji aus. Nichts wird in die Länge gezogen, und es klappt in jeder Sprache und Schrift. Die Stechpalme sitzt jetzt auf dem Schnee am Ende des ersten Wortes.'],
      ['new', 'Automatische Updates nach Region: Die eingestellte Uhrzeit gilt jetzt in der Zeitzone des Geräts, auf dem sie gespeichert wird (Sommer- und Winterzeit inklusive), nicht mehr fest in deutscher Zeit. Unter der Uhrzeit steht, welche Zeitzone gilt. Bestehende Einstellungen übernehmen die Zeitzone beim nächsten Öffnen der Einstellungen.'],
      ['fix', 'Gesperrtes Dashboard und Anmeldung laden eine neue Version von selbst: Bisher lief auf einem iPad mit gesperrtem Dashboard nach einem (automatischen) Update die alte Version weiter, weil der Update-Hinweis hinter dem Dashboard lag. Jetzt lädt pinn. etwa eine Minute nach dem Update neu, wenn gerade niemand tippt; in der geöffneten App erscheint wie bisher nur der Hinweis. Außerdem zeigt die App „wartet“, wenn zur Update-Zeit gerade eine Sicherung läuft, und der Server schreibt jedes Ergebnis ins Protokoll.'],
      ['info', 'Geändert: js/winterzeit.js, css/winterzeit.css, js/versionspruefung.js, js/sicherungen.js, js/sprachen.js, js/versionslog.js, pb_hooks/pinn-system.js, pb_hooks/system.pb.js, src/ (System-Fenster, Version), index.html, i18n/ (2 neue Texte in allen vierzehn Sprachen), i18n/versionslog.en.js, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
      ['new', '1.146.1: Schnee wie echter Schnee – statt einer Decke pro Wort liegt der Schnee jetzt auf jedem einzelnen Buchstaben, nur ganz oben: eine Schicht auf flachen Kanten (oberer Balken von B oder L, die beiden oberen Enden vom K), ein Klecks in der Mitte von Rundungen (O), nichts an steilen Seiten, am Fuß des L oder in den Lücken. Emoji bleiben frei. Auch der Familienname in der Kopfzeile bekommt Schnee, der sich anpasst, wenn der Name geändert wird.'],
      ['new', '1.146.1: Winter auf dem Familien-Dashboard – Schnee auf Familienname, Uhrzeit und Temperatur, eine Schneehaube auf jeder Kachel (jede etwas anders, mit überhängenden Tropfen) und unten eine kleine Winterlandschaft mit Tannen, Schneemann und Häuschen.'],
      ['info', '1.146.1: Der Weihnachtsmann fliegt nur noch halb so oft (alle 10–18 Minuten, an Heiligabend alle 4–6). Geändert: js/winterzeit.js, css/winterzeit.css, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/ (Version), index.html, alle READMEs. Kein Server-Teil.'],
    ],
  },
  {
    v: '1.145', date: '10.11.2026', title: 'Winter- und Weihnachtsdesign',
    points: [
      ['new', 'Winterdesign vom 1. Dezember bis 6. Januar: Schnee auf dem pinn.-Logo, auf den Überschriften und unten in der Seitenleiste, dazu ein kurzer Schneeschauer beim Öffnen der App und nach einer längeren Pause. Tippe aufs Logo, dann schneit es noch einmal.'],
      ['new', 'Weihnachtsextras bis zum 26. Dezember: Lichterkette unter der Kopfzeile, Weihnachtsmütze auf dem Logo, Stechpalme an den Überschriften und an der Glocke, ein kleiner Tannenbaum in der Seitenleiste – und ab und zu fliegt der Weihnachtsmann mit Schlitten und Rentieren oben durchs Bild (an Heiligabend öfter).'],
      ['info', 'Kommt und geht von selbst, ist standardmäßig an und lässt sich unter Einstellungen → Darstellung pro Profil ausschalten; „Vorschau“ zeigt es jederzeit eine Minute lang. Akkuschonend: Bewegung nur für kurze Zeit, nichts im Ruhemodus, im Hintergrund oder bei „Bewegung reduzieren“. Das Design ist eine eigene Schicht und verschiebt nichts – neue Funktionen bleiben unberührt.'],
      ['info', 'Neu: js/winterzeit.js, css/winterzeit.css. Geändert: js/design.js, js/sprachen.js, js/versionslog.js, src/ (Logo, Einstellungen, Version), pinn-setup.sh, index.html, i18n/ (3 neue Texte in allen vierzehn Sprachen), i18n/versionslog.en.js, alle READMEs. Kein Server-Teil.'],
    ],
  },
  {
    v: '1.144', date: '10.11.2026', title: 'Dashboard: ungelesene Chats und offene Aufgaben unter jeder Person',
    points: [
      ['new', 'Zwei Zahlen unter jeder Person: Auf der Profilauswahl des Familien-Dashboards (iPad) steht unter dem Namen eine Sprechblase mit der Zahl der ungelesenen Chat-Nachrichten und ein Haken mit der Zahl der offenen, fälligen Aufgaben – sichtbar ohne Anmeldung. Bei 0 verschwindet das Feld, über 9 steht 9⁺; die Zahlen werden jede Minute aufgefrischt.'],
      ['new', 'Standardmäßig an (in 1.143.0 war es aus und zeigte nur Aufgaben); ein Admin kann es unter Konto → „Aufgaben und Chats auf dem Dashboard“ ausschalten. Gezählt wird wie hinter „Chat“ im Menü: stummgeschaltete Chats nicht, als ungelesen markierte Chats als eins. Gäste und Kinder mit „nur Kinderseite“ zeigen keine Chat-Zahl.'],
      ['info', 'Geändert: pb_hooks/pinn-chat.js (neu unreadCountsForFamily), pinn-dashboard.js, dashboard.pb.js, pinn-bereiche.js, js/profilauswahl.js, js/dashboardkonto.js, js/zustand.js, js/speichern.js, js/familiensync.js, css/dashboard.css, js/sprachen.js, js/versionslog.js, i18n/ (1 neuer und 4 geänderte Texte in allen vierzehn Sprachen), i18n/versionslog.en.js, src/ (Version, Konto-Seite), index.html, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
      ['fix', '1.144.1: Automatische Updates liefen nicht zur eingestellten Uhrzeit: Der Server rechnete in UTC statt in deutscher Zeit und war damit ein bis zwei Stunden daneben; auch „Nächste Prüfung“ zeigte eine falsche Uhrzeit. Jetzt gilt die Uhrzeit wie bei allen anderen Erinnerungen (Sommer- und Winterzeit inklusive). Geändert: pb_hooks/pinn-system.js, .github/scripts/check-hooks.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/ (Version), index.html, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
      ['fix', '1.144.2: Automatische Updates lassen sich jetzt auch für heute einplanen: Liegt die gewählte Uhrzeit noch in der Zukunft, prüft pinn. noch am selben Tag – auch wenn heute schon geprüft wurde. So lässt sich eine neue Einstellung gleich ausprobieren. Eine Uhrzeit, die beim Speichern schon vorbei ist, gilt erst ab morgen; „Nächste Prüfung“ zeigt das richtig an. Geändert: pb_hooks/pinn-system.js, .github/scripts/check-hooks.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/ (Version), index.html, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
    ],
  },
  {
    v: '1.143', date: '09.11.2026', title: 'Dashboard: offene Aufgaben unter dem Profilbild und Chat am iPad',
    points: [
      ['new', 'Zahl der offenen Aufgaben unter dem Profilbild: Auf der Profilauswahl des Familien-Dashboards (iPad) zeigt pinn. unter dem Bild jeder Person die Zahl ihrer offenen, fälligen Aufgaben – wie die Zahl am App-Symbol auf dem iPhone (rot, verschwindet bei 0, wird jede Minute aufgefrischt). Ein Admin schaltet das unter Konto → „Offene Aufgaben auf dem Dashboard“ ein; es gilt für alle Dashboards der Familie. Gäste zeigen keine Zahl.'],
      ['new', 'Chat auf dem Dashboard: Wer sein Profil auf dem Familien-Dashboard mit der PIN geöffnet hat, kann jetzt auch den Chat nutzen (Gäste und Kinder mit „nur Kinderseite“ weiterhin nicht). Beim ersten Mal auf dem Gerät fragt der Chat wie überall nach dem Wiederherstellungscode, danach bleibt der Schlüssel auf dem Gerät; beim Zurückgehen zur Profilauswahl wird der Chat geschlossen.'],
      ['info', 'Server: Die Zahl rechnet der Server mit derselben Regel wie für das App-Symbol (pb_hooks/pinn-push.js, neu openTaskCountsForFamily).'],
      ['info', 'Geändert: pb_hooks/pinn-push.js, pinn-dashboard.js, dashboard.pb.js, pinn-bereiche.js, js/profilauswahl.js, js/dashboard.js, js/dashboardkonto.js, js/konto.js, js/zustand.js, js/speichern.js, js/familiensync.js, css/dashboard.css, js/sprachen.js, js/versionslog.js, i18n/ (5 neue Texte in allen vierzehn Sprachen), i18n/versionslog.en.js, src/ (Version, Konto-Seite), index.html, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
    ],
  },
  {
    v: '1.142', date: '09.11.2026', title: 'Jahresrückblick: Ausgaben, gekochte Gerichte und Urlaube',
    points: [
      ['new', 'Jahresrückblick: Am 28. Dezember ab 18 Uhr (und jederzeit unter Einstellungen → Ausblick) zeigt pinn. dein Jahr auf einen Blick – Ausgaben mit Monatsbalken, Kategorien und größter Einzelausgabe, gekochte Gerichte mit den Lieblingsgerichten und alle Urlaube mit den Reisetagen. Mit den Pfeilen oben blätterst du zu früheren Jahren.'],
      ['new', 'Wie bei Wochenvorschau und Monatsausblick: ein Hinweis oben (bis 10. Januar) und eine Push-Nachricht, die du in den Einstellungen abschalten kannst. Ausgaben siehst du nur mit Zugriff auf die Finanzen; Gäste bekommen keine Push-Nachricht.'],
      ['info', 'Was zählt: Ausgaben ohne Sparen (das steht extra), „gekocht“ = im Essensplan abgehakt, Urlaube = Packlisten mit Ziel und Zeitraum, nur bereits begonnene und nur die Tage im jeweiligen Jahr.'],
      ['info', 'Geändert: pb_hooks/pinn-ausblick.js und ausblick.pb.js (Push am 28. Dezember, „gesehen“ und Schalter für das Jahr), js/ausblick.js, js/hinweise.js (Link ?ausblick=jahr), css/hinweise.css, js/sprachen.js, i18n/ (32 neue und geänderte Texte in allen vierzehn Sprachen), i18n/versionslog.en.js, js/versionslog.js, src/ (Version, Einstellungen), index.html, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
      ['info', '1.142.1: Wer eine Packliste mit Ziel und Zeitraum löscht, bekommt jetzt einen Hinweis: Die Reise verschwindet damit auch aus dem Kalender und aus dem Jahresrückblick. Geändert: js/listen.js, js/sprachen.js, js/versionslog.js, i18n/ (ein neuer Text in allen vierzehn Sprachen), i18n/versionslog.en.js, src/ (Version), index.html, alle READMEs. Kein Server-Teil.'],
      ['new', '1.142.2: Der Jahresrückblick bekommt vier Ergänzungen: Einnahmen und Saldo bei den Ausgaben, eine Karte „Termine & Aufgaben“ (Zahl der Termine, terminreichster Monat, erledigte Aufgaben – davon Haushalt), eine Karte „Geburtstage“ (gefeierte Geburtstage aus den verbundenen Kontakten, besondere wie 18 und runde Zehner) und kleine Pinnwand-Fotos bei jedem Urlaub (Fotos, die während der Reise eingestellt wurden). Erledigte Aufgaben zählt jetzt der Server, weil sie sonst nach ein bis zwei Tagen gelöscht werden – für dieses Jahr beginnt die Zählung am Tag des Updates. Geändert: pb_hooks/pinn-ausblick.js, pinn-aufgaben.js, ausblick.pb.js, js/ausblick.js, css/hinweise.css, js/sprachen.js, js/versionslog.js, i18n/ (14 neue und ein geänderter Text in allen vierzehn Sprachen), i18n/versionslog.en.js, src/ (Version), index.html, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
    ],
  },
  {
    v: '1.141', date: '09.11.2026', title: 'Widgets: Aufgaben im Apple-Stil, abhakbar, und ein Schnellzugriff-Widget',
    points: [
      ['new', 'Widget im Stil von Apple Aufgaben: dunkelgrauer Hintergrund, große weiße Schrift, runde Kreise. Abgehakte Aufgaben rutschen nach unten, werden grau und der Kreis füllt sich. Tippen auf eine Aufgabe im mittleren oder großen Widget hakt sie auch in pinn. ab (iOS öffnet dafür kurz Scriptable).'],
      ['new', 'Widget getrennt wählbar: In den Einstellungen unter „Sprachsteuerung“ → „Widgets & Apple Watch“ hakst du Termine von heute, Aufgaben (ohne Haushalt) und Haushaltsaufgaben an. Beides zusammen ergibt „Aufgaben mit Haushalt“. Dann „Widget-Skript kopieren“ und in Scriptable einfügen – für jedes Widget ein eigenes Skript.'],
      ['new', 'Schnellzugriff-Widget: drei Kacheln nebeneinander – Listen (Einkaufswagen), Finanzen (mit dem Währungszeichen deiner Region) und Aufgaben. Ein Tipp öffnet die Seite in pinn. Das geschieht in Safari, nicht in der installierten App (iOS erlaubt keinen Sprung in die App); melde dich dort einmal an.'],
      ['info', 'Die Einkaufslisten sind nicht mehr im Widget (Einkauf abschließen geht ohnehin nur in der App). Der Kurzbefehl für die Apple Watch kennt weiter „einkauf“ und zusätzlich „aufgaben“ und „haushalt“.'],
      ['info', 'Geändert: pb_hooks/pinn-sprache.js und sprache.pb.js (neue Abfrage POST /api/pinn/widget/abhaken, heute abgehakte Aufgaben bleiben in der Liste), js/sprachsteuerung.js, js/appstart.js (Link ?seite=einkauf|finanzen|aufgaben), js/sprachen.js, i18n/ (neue und geänderte Texte in allen vierzehn Sprachen), i18n/versionslog.en.js, js/versionslog.js, src/ (Version), index.html, .github/scripts/check-hooks.js, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu. Wer schon ein Widget-Skript nutzt: neu kopieren und in Scriptable ersetzen.'],
      ['info', '1.141.2: Die Widgets nutzen jetzt das Gold der App statt Grün, offene Aufgaben zeigen einen Haken statt eines Kreises, und die Kacheln des Schnellzugriff-Widgets sind etwas kleiner (nichts berührt mehr den Rand) und moderner: runder goldener Kreis mit dem Symbol, feiner Rand, dunkler Verlauf. Ein Tipp öffnet pinn. weiter in Safari – iOS lässt keinen Sprung in die installierte App zu. Geändert: js/sprachsteuerung.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/ (Version), index.html, alle READMEs. Kein Server-Teil. Beide Skripte neu kopieren und in Scriptable ersetzen.'],
    ],
  },
  {
    v: '1.140', date: '08.11.2026', title: 'Widgets & Apple Watch: Termine, Aufgaben und Einkauf auf dem Home-Bildschirm und an der Uhr',
    points: [
      ['new', 'Widgets auf dem iPhone: In den Einstellungen unter „Sprachsteuerung“ gibt es jetzt „Widgets & Apple Watch“. Mit der kostenlosen App Scriptable zeigt ein Widget auf dem Home- oder Sperrbildschirm die heutigen Termine, offene Aufgaben und die Zahl der Einkaufs-Einträge. Das fertige Skript kopierst du mit einem Tippen.'],
      ['new', 'Apple Watch: Mit einem Kurzbefehl („Inhalte von URL abrufen“ → „Ergebnis anzeigen“, „Auf Apple Watch anzeigen“) siehst du heute, morgen, die Einkaufsliste oder alles auf der Uhr – oder lässt es dir vorlesen. Die Anleitung steht Schritt für Schritt in der App.'],
      ['info', 'Es ist derselbe geheime Link wie bei Siri und nur zum Lesen; Gäste haben ihn nicht. Texte kommen in der Sprache des Profils (alle vierzehn Sprachen).'],
      ['info', 'Geändert: pb_hooks/pinn-sprache.js und sprache.pb.js (neue Abfrage /api/pinn/widget), js/sprachsteuerung.js, i18n/ (16 neue Texte, Untertitel geändert, in allen vierzehn Sprachen), i18n/versionslog.en.js, src/ (index.html, Einstellungen), js/versionslog.js, alle READMEs. Server-Teil: Hooks einspielen, PocketBase startet neu.'],
    ],
  },
  {
    v: '1.139', date: '08.11.2026', title: 'Geschenkplaner: wer schenkt was – ohne dass der Beschenkte es sieht',
    points: [
      ['new', 'Übersicht „Wer schenkt was“: Auf dem Reiter „Geschenke“ zeigt pinn. jetzt alles Geplante pro Person – Geschenkideen aus deinen Listen und die reservierten Wünsche der anderen – mit Termin, Stand, Schenkendem und Summe. Tippst du auf eine Zeile, öffnet sich die Liste. Wer etwas bekommen soll, sieht es dort nie.'],
      ['new', 'Vor den Beschenkten verstecken: In einer Geschenkliste (nicht privat) wählst du „Verstecken vor“ – diese Personen sehen die Liste nicht. So können mehrere gemeinsam planen, z. B. die Eltern für die Kinder. Ein Geschenk, das für dich selbst eingetragen ist, siehst du ebenfalls nie. Wie bei privaten Listen gilt das für die Ansicht in der App; es ist keine Verschlüsselung.'],
      ['new', 'Wer schenkt es? Bei jedem Geschenk wählst du, wer es schenkt („Noch offen“ ist möglich). Das steht am Geschenk und in der Übersicht.'],
      ['new', 'Sammelgeschenke: Bei einem schon reservierten Wunsch auf der Wunschliste eines anderen tippst du auf „Ich mache mit“. Alle, die mitmachen, werden angezeigt (nicht dem Wünschenden); gibt der erste die Reservierung auf, übernimmt der Nächste.'],
      ['info', 'Geändert: js/listen.js, css/listen.css, js/sprachen.js, js/versionslog.js, i18n/ (12 neue Texte, Einleitung der Geschenklisten geändert, in allen vierzehn Sprachen), i18n/versionslog.en.js, src/ (index.html, Popup Listen), alle READMEs. Kein Server-Teil, PocketBase muss nicht neu starten.'],
    ],
  },
  {
    v: '1.138', date: '08.11.2026', title: 'Dunkelmodus nach Uhrzeit oder Sonnenuntergang, automatische Updates, mehrere Fütterungszeiten, Tiere-Banner',
    points: [
      ['new', 'Automatischer Dunkelmodus: Unter Einstellungen → Darstellung stellst du ein, dass pinn. nach Uhrzeit (z. B. 20:00 bis 07:00) oder von Sonnenuntergang bis Sonnenaufgang auf Dunkel umschaltet. Die Sonnenzeiten werden auf dem Gerät für die Wohnadresse der Familie (sonst den Wetterort) berechnet – ohne Standortfreigabe. Schaltest du den Dunkelmodus von Hand um, gilt das bis zum nächsten automatischen Wechsel. Die Einstellung gehört zu deinem Profil und gilt auf allen Geräten.'],
      ['new', 'Automatische Updates: Unter Einstellungen → System → Sicherungen & Updates schaltest du ein, dass pinn. zu einer festen Uhrzeit, täglich oder einmal pro Woche (Wochentag wählbar), nach einer neuen Version sucht, zuerst eine Sicherung anlegt und dann das Update installiert. Vorabversionen werden nie automatisch installiert; schlägt die Sicherung fehl, wird nichts installiert. Ergebnis und nächster Termin stehen im selben Fenster, Fehler im Fehlerprotokoll. Nur für Admins, die Updates installieren dürfen.'],
      ['new', 'Tiere: Mehrere Fütterungszeiten pro Tier: Im Tier-Editor fügst du beliebig viele Zeiten (bis zu 12) mit Zeitwähler und optionaler Notiz zu Menge oder Futter hinzu (z. B. „1 Tasse Trockenfutter“). Die Notiz erscheint am Fütterungs-Knopf und in der Futter-Karte. Neues Banner auf der Tiere-Seite: eine Wiese mit Zaun, an der die Tiere deiner Familie vorbeilaufen – nachts mit Sternen.'],
      ['info', 'Geändert: js/dunkelzeit.js (neu), js/design.js, js/familie.js, css/haustierewetter.css, js/einstellungen.js, js/sicherungen.js, js/sprachen.js, js/versionslog.js, i18n/ (19 neue Texte in allen vierzehn Sprachen), i18n/versionslog.en.js, src/ (index.html), pinn-setup.sh, pb_hooks/pinn-system.js und pb_hooks/system.pb.js (Server-Teil: Hooks ersetzen, PocketBase startet neu), .github/scripts/check-hooks.js, alle READMEs.'],
    ],
  },
  {
    v: '1.137', date: '08.11.2026', title: 'Sprachsteuerung auf Türkisch, Polnisch und Ukrainisch',
    points: [
      ['new', 'Die Sprachsteuerung („Hey Siri, pinn“, auf Android HTTP Shortcuts) versteht jetzt auch Türkisch, Polnisch und Ukrainisch und antwortet in der Sprache deines Profils: auf die Einkaufsliste setzen (mit Menge und Geschäft), Liste vorlesen, Aufgabe anlegen („Erinnere mich morgen an den Müll“) und sagen, was heute oder morgen ansteht. Damit antwortet Siri bei Ukrainisch nicht mehr auf Englisch. Alle vierzehn App-Sprachen sind jetzt auch für die Sprachsteuerung da.'],
      ['info', 'Geändert: pb_hooks/pinn-sprache.js (Server-Teil: Hook ersetzen, PocketBase startet neu), js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, src/ (index.html), .github/scripts/check-hooks.js, alle READMEs. Die Einrichtung des Kurzbefehls bleibt unverändert.'],
    ],
  },
  {
    v: '1.136', date: '08.11.2026', title: 'Ukrainisch freigeschaltet',
    points: [
      ['new', 'Ukrainisch ist jetzt für alle da: In Einstellungen → Sprache & Region lässt sich Українська wählen; bei ukrainischer Browsersprache stellt pinn. es automatisch ein. Alle 6994 Texte der App, die Push-Nachrichten des Servers, der Einrichtungs-Assistent und der Datenexport sind auf Ukrainisch. Für die Ukraine gelten die Notrufnummern 102, 103, 101 und 112. pinn. spricht damit vierzehn Sprachen.'],
      ['info', 'Geändert: js/sprachen.js (Ukrainisch nicht mehr versteckt), js/versionslog.js, i18n/versionslog.en.js, alle READMEs (Sprachliste, „vierzehn Sprachen“, Hinweis in README.uk.md entfernt). Server-Teil der Gesamtversion seit 1.134.0: pinn-textkern.js und zehn weitere Hooks (Hooks ersetzen, PocketBase startet neu). Siri antwortet bei Ukrainisch zunächst auf Englisch.'],
    ],
  },
  {
    v: '1.135', date: '07.11.2026', title: 'Ukrainisch in Vorbereitung',
    points: [
      ['info', '1.135.0: Ukrainisch wird als weitere App-Sprache vorbereitet und Schritt für Schritt übersetzt. Zuerst sind Rahmen, Anmeldung, Navigation und alle Einstellungen dran (507 von 6994 Texten). Die Sprache ist noch versteckt und kann noch nicht gewählt werden – in der App ändert sich für dich nichts.'],
      ['info', '1.135.1: Ukrainisch Etappe 2 – Konto, Geräte, Fehlerprotokoll sowie Sicherungen & Updates (insgesamt 879 von 6994 Texten).'],
      ['info', '1.135.2: Ukrainisch Etappe 3 – Kalender, Aufgaben, Haushalt, Übersicht, Wetter, Suche und Feiertage (insgesamt 1369 von 6994 Texten).'],
      ['info', '1.135.3: Ukrainisch Etappe 4 – Einkauf, Vorrat, Essensplan, Kategorien und Einheiten (insgesamt 1816 von 6994 Texten).'],
      ['info', '1.135.4: Ukrainisch Etappe 5 – Rezepte und die Standardnamen (insgesamt 2109 von 6994 Texten).'],
      ['info', '1.135.5: Ukrainisch Etappe 6 – Listen mit allen Vorlagen (insgesamt 2670 von 6994 Texten).'],
      ['info', '1.135.6: Ukrainisch Etappe 7 – Finanzen, Kassen, Taschengeld, Sterne und Kinderseite (insgesamt 3123 von 6994 Texten).'],
      ['info', '1.135.7: Ukrainisch Etappe 8 – Verträge und Depots (insgesamt 3640 von 6994 Texten).'],
      ['info', '1.135.8: Ukrainisch Etappe 9 – Zuhause, erster Teil (Adressen, Zähler, Miete, Mängel, Schlüssel, Fixkosten, Gartenpflanzen) (insgesamt 3965 von 6994 Texten).'],
      ['info', '1.135.9: Ukrainisch Etappe 10 – Zuhause, zweiter Teil (Wartungsplan, Zähler, Pflanzen, Miete, Kauf und Finanzierung, Wetterhinweise) (insgesamt 4290 von 6994 Texten).'],
      ['info', '1.135.10: Ukrainisch Etappe 11 – Fahrzeuge (Tanken & Laden, Verbrauch, Werkstatt, Reifen, HU/Service, Versicherungskennzeichen, Rechner) (insgesamt 4760 von 6994 Texten).'],
      ['info', '1.135.11: Ukrainisch Etappe 12 – Smart Home, Dokumente und PDF-Auslesen (insgesamt 5208 von 6994 Texten).'],
      ['info', '1.135.12: Ukrainisch Etappe 13 – Meldungen (Aktivitäten, Weg nach Hause, SOS) und Chat, erster Teil (insgesamt 5508 von 6994 Texten).'],
      ['info', '1.135.13: Ukrainisch Etappe 14 – Chat (Rest), Haustiere und Orte (Standortfreigabe, GPS-Tracker) (insgesamt 5958 von 6994 Texten).'],
      ['info', '1.135.14: Ukrainisch Etappe 15 – Schule & Kita, Familie (Notfallkarten, Standorte) und Pinnwand (insgesamt 6404 von 6994 Texten).'],
      ['info', '1.135.15: Ukrainisch Etappe 16 – Ausblick, Hilfe & Tutorial, Familienkachel, Mitglieder, Meldungen des Servers, SOS, Sprachsteuerung und die restlichen kleinen Bereiche (insgesamt 6847 von 6994 Texten).'],
      ['info', '1.135.16: Ukrainisch Etappe 17 – Push-Texte der Benachrichtigungen und Server-Hooks – damit sind alle 6994 Texte übersetzt (insgesamt 6994 von 6994 Texten).'],
      ['info', '1.135.17: Ukrainisch Etappe 18 – Einrichtungs-Assistent und Datenexport auf Ukrainisch, kurze README.uk.md, ukrainische Notrufnummern geprüft. Die Sprache bleibt bis zur Freischaltung versteckt.'],
    ],
  },
  {
    v: '1.134', date: '07.11.2026', title: 'Dashboard: Profilbilder, Erwachsen oder Kind',
    points: [
      ['new', 'Familienmitglieder: Unter Einstellungen → Familienmitglieder wählst du für jedes Mitglied „Erwachsen“ oder „Kind“. Ein Kind hat die Kindersicherung (wie bisher mit Passwort und PIN). Mit „Nur Kinderseite“ sieht das Kind nur noch seine Kinderseite – am Dashboard öffnet sie sich mit einem Tipp, ohne Passwort und ohne PIN; schließen führt zurück zur Profilauswahl, auf dem eigenen Gerät zum Abmelden.'],
      ['fix', 'Dashboard: Die Profilbilder erscheinen wieder in den Kreisen (sie wurden seit dem Umzug der Mitglieder in eigene Bereiche nicht mehr gefunden), die Kacheln um die Bilder sind leicht durchsichtig, damit der Hintergrund durchscheint.'],
      ['info', 'Hinweis: Mitglieder, bei denen die Kinderseite schon eingeschaltet war, gelten automatisch als „Kind – nur Kinderseite“. Wer weiter die ganze App nutzen soll, bekommt in den Einstellungen „Kind“ ohne „Nur Kinderseite“ oder „Erwachsen“. Geändert: pb_hooks/pinn-dashboard.js, pb_hooks/dashboard.pb.js (Server), dazu App-Dateien.'],
    ],
  },
  {
    v: '1.133', date: '07.11.2026', title: 'Polnisch freigeschaltet',
    points: [
      ['new', 'Polnisch ist jetzt für alle da: In Einstellungen → Sprache & Region lässt sich Polski wählen; bei polnischer Browsersprache stellt pinn. es automatisch ein. Alle 6989 Texte der App, die Push-Nachrichten des Servers, der Einrichtungs-Assistent und der Datenexport sind auf Polnisch. Für Polen gelten die Notrufnummern 112, 997, 998 und 999. pinn. spricht damit dreizehn Sprachen.'],
      ['info', 'Geändert: js/sprachen.js (Polnisch nicht mehr versteckt), js/versionslog.js, i18n/versionslog.en.js, alle READMEs (Sprachliste, „dreizehn Sprachen“); nur Kommentare: einrichtung.js, datenexport.js, js/einrichten.js, js/exportieren.js. Kein Server-Teil. Siri antwortet bei Polnisch zunächst auf Englisch.'],
    ],
  },
  {
    v: '1.132', date: '07.11.2026', title: 'Polnisch in Vorbereitung',
    points: [
      ['info', '1.132.0: Polnisch wird als weitere App-Sprache vorbereitet und Schritt für Schritt übersetzt. Zuerst sind Rahmen, Anmeldung, Navigation, alle Einstellungen dran (503 von 6989 Texten). Die Sprache ist noch versteckt und kann noch nicht gewählt werden – in der App ändert sich für dich nichts.'],
      ['info', '1.132.1: Polnisch Etappe 2 – Konto, Geräte, Fehlerprotokoll sowie Sicherungen & Updates (insgesamt 875 von 6989 Texten).'],
      ['info', '1.132.2: Polnisch Etappe 3 – Kalender, Aufgaben, Haushalt, Übersicht, Wetter, Suche und Feiertage (insgesamt 1365 von 6989 Texten).'],
      ['info', '1.132.3: Polnisch Etappe 4 – alle Listen (Packlisten, Wunschlisten, Geschenke, Checklisten, Vorlagen); insgesamt 1926 von 6989 Texten.'],
      ['info', '1.132.4: Polnisch Etappe 5 – Einkauf, Vorrat, Essensplan, Kategorien und Einheiten; insgesamt 2373 von 6989 Texten.'],
      ['info', '1.132.5: Polnisch Etappe 6 – Rezepte und Standardnamen (Kategorien, Orte, Einheiten, Rollen, Abfallarten); insgesamt 2666 von 6989 Texten.'],
      ['info', '1.132.6: Polnisch Etappe 7 – Finanzen, Kassen, Taschengeld, Sterne und Kinderseite; insgesamt 3118 von 6989 Texten.'],
      ['info', '1.132.7: Polnisch Etappe 8 – Verträge und Depots; insgesamt 3635 von 6989 Texten.'],
      ['info', '1.132.8: Polnisch Etappe 9 – Zuhause, erste Hälfte (Miete und Kauf, Zähler, Mängel, Schlüssel, Garten); insgesamt 3965 von 6989 Texten.'],
      ['info', '1.132.9: Polnisch Etappe 10 – Zuhause, zweite Hälfte (Wartungsplan, Pflanzen und Rasen, Renovierung, Vermietung, Steuertipps); insgesamt 4285 von 6989 Texten.'],
      ['info', '1.132.10: Polnisch Etappe 11 – Fahrzeuge (Tanken und Laden, Werkstatt, HU, Reifen, Versicherung, Rechner); insgesamt 4755 von 6989 Texten.'],
      ['info', '1.132.11: Polnisch Etappe 12 – Dokumente, PDF-Lesen, Haustiere sowie Schule & Kita; insgesamt 5326 von 6989 Texten.'],
      ['info', '1.132.12: Polnisch Etappe 13 – Familie, Mitglieder, Familienkachel, Ortung, SOS und „Wo bist du?“; insgesamt 5779 von 6989 Texten.'],
      ['info', '1.132.13: Polnisch Etappe 14 – Pinnwand, Chat und Glocke; insgesamt 6283 von 6989 Texten.'],
      ['info', '1.132.14: Polnisch Etappe 15 – Smarthome, Ausblick, Hilfe & Tutorial und Sprachsteuerung; insgesamt 6727 von 6989 Texten.'],
      ['info', '1.132.15: Polnisch Etappe 16 – übrige kleine Bereiche (Server-Meldungen, Bundesländer, Reihum, Wiederholung, Avatare, Offline-Hinweise); insgesamt 6842 von 6989 Texten.'],
      ['info', '1.132.16: Polnisch Etappe 17 – Push-Texte (damit sind alle 6989 Texte übersetzt) und Server-Hooks (Sprachlisten, Land PL, Texte, Mehrzahl- und WG-Regeln). Server-Teil: Hooks ersetzen.'],
      ['info', '1.132.17: Polnisch Etappe 18 – Einrichtungs-Assistent, Datenexport und Einrichtungs-Hinweise auf der Anmeldeseite; dazu eine kurze polnische README. Die Sprache ist noch versteckt – in der App ändert sich für dich nichts.'],
    ],
  },
  {
    v: '1.131', date: '07.11.2026', title: 'Türkisch freigeschaltet',
    points: [
      ['new', 'Türkisch ist jetzt für alle da: In Einstellungen → Sprache & Region lässt sich Türkçe wählen; bei türkischer Browsersprache stellt pinn. es automatisch ein. Alle 6989 Texte der App, die Push-Nachrichten des Servers, der Einrichtungs-Assistent und der Datenexport sind auf Türkisch. Für die Türkei gilt die Notrufnummer 112. pinn. spricht damit zwölf Sprachen.'],
      ['info', 'Geändert: js/sprachen.js (Türkisch nicht mehr versteckt), js/versionslog.js, i18n/versionslog.en.js, alle READMEs (Sprachliste, „zwölf Sprachen“); nur Kommentare: js/einrichten.js, js/exportieren.js, einrichtung.js, datenexport.js. Kein Server-Teil.'],
    ],
  },
  {
    v: '1.130', date: '07.11.2026', title: 'Türkisch in Vorbereitung',
    points: [
      ['info', '1.130.0: Türkisch wird als weitere App-Sprache vorbereitet und Schritt für Schritt übersetzt. Zuerst sind Rahmen, Anmeldung, Navigation, alle Einstellungen dran (503 von 6989 Texten). Die Sprache ist noch versteckt und noch nicht wählbar – an der App ändert sich für dich nichts.'],
      ['info', '1.130.1: Türkisch Etappe 2 – Konto, Geräte, Fehlerprotokoll sowie Sicherungen & Updates (insgesamt 875 von 6989 Texten). Außerdem „Dashboard“ im Türkischen durchgehend als „Gösterge paneli“ (die Pinnwand heißt „Pano“).'],
      ['info', '1.130.2: Türkisch Etappe 3 – Kalender, Aufgaben, Haushalt, Übersicht, Wetter, Suche und Feiertage (insgesamt 1365 von 6989 Texten).'],
      ['info', '1.130.3: Türkisch Etappe 4 – alle Listen (Packlisten, Wunschlisten, Geschenke, Checklisten, Vorlagen); insgesamt 1926 von 6989 Texten.'],
      ['info', '1.130.4: Türkisch Etappe 5 – Einkauf, Vorrat, Essensplan, Kategorien, Einheiten und Standardnamen; insgesamt 2489 von 6989 Texten.'],
      ['info', '1.130.5: Türkisch Etappe 6 – Rezepte, Finanzen, Kassen, Depots, Verträge, Taschengeld, Sterne und Kinderseite; insgesamt 3635 von 6989 Texten.'],
      ['info', '1.130.6: Türkisch Etappe 7 – Zuhause (Miete und Kauf, Zähler, Mängel, Schlüssel, Wartung, Garten und Pflanzen); insgesamt 4285 von 6989 Texten.'],
      ['info', '1.130.7: Türkisch Etappe 8 – Fahrzeuge, Dokumente und PDF-Einlesen; insgesamt 4944 von 6989 Texten.'],
      ['info', '1.130.8: Türkisch Etappe 9 – Haustiere, Schule und Kita, Familienmitglieder, Ortung, SOS und Familienkachel; insgesamt 5779 von 6989 Texten.'],
      ['info', '1.130.9: Türkisch Etappe 10 – Benachrichtigungen, Pinnwand, Chat sowie Wochen- und Monatsausblick; insgesamt 6373 von 6989 Texten.'],
      ['info', '1.130.10: Türkisch Etappe 11 – Hilfe und Einführung, Smart Home, Sprachsteuerung und die restlichen App-Texte (alles außer den Push-Nachrichten); insgesamt 6842 von 6989 Texten.'],
      ['info', '1.130.11: Türkisch Etappe 12 – Push-Nachrichten und Server-Texte; damit sind alle 6989 Texte übersetzt. Server-Teil: Push-Texte und Sprachlisten der Hooks.'],
      ['info', '1.130.12: Türkisch Etappe 13 – Einrichtungs-Assistent und Datenexport sowie eine Kurz-README auf Türkisch; Notrufnummer für die Türkei geprüft. Server-Teil: Sprachliste der Einrichtung.'],
    ],
  },
  {
    v: '1.129', date: '07.11.2026', title: 'Englische Kommentare in allen Dateien',
    points: [
      ['fix', '1.129.2: Sicherheitshinweis aus der Code-Prüfung behoben – die Kommentar-Prüfung erkennt HTML-Kommentare und Skript-Bereiche jetzt ohne anfällige Suchmuster. An der App ändert sich nichts.'],
      ['fix', '1.129.1 behoben: Eine im Chat geteilte Abstimmung, die auch auf der Pinnwand steht, erschien bei den anderen etwa 20 Sekunden lang als „Die Umfrage wurde gelöscht“. Jetzt steht dort kurz „Wird mit der Pinnwand abgeglichen …“, und die Abstimmung erscheint nach wenigen Sekunden.'],
      ['fix', '1.129.1 behoben: Fotos im Chat sind schon vor dem Öffnen scharf – die Vorschau ist doppelt so groß, und sobald ein Foto sichtbar wird, lädt pinn. das eigentliche Bild nach (auch bei älteren Nachrichten).'],
      ['info', '1.129.1: Letzte deutsche Kommentare umgestellt; eine neue automatische Prüfung achtet künftig darauf, dass alle Kommentare Englisch bleiben.'],
      ['info', 'Alle Code-Kommentare im Projekt sind jetzt durchgehend Englisch: Server-Teile (pb_hooks), Installations- und Wartungsskripte, docker-compose.yaml, die .env-Vorlage, die Caddyfile und die App-Dateien. An der App, ihren Texten und ihrem Verhalten ändert sich nichts.'],
    ],
  },
  {
    v: '1.128', date: '05.11.2026', title: 'Sprachsteuerung in allen App-Sprachen',
    points: [
      ['new', 'Sprachsteuerung (Siri, „HTTP Shortcuts“) versteht jetzt alle elf App-Sprachen: neu dazu kommen Niederländisch, Italienisch, Portugiesisch, Chinesisch, Japanisch und Koreanisch. Einkaufsliste ergänzen, Liste vorlesen, Aufgabe anlegen und „Was steht heute an?“ – die Antwort kommt in der Sprache des Profils. Ein neuer Kurzbefehl ist nicht nötig, der bestehende Link funktioniert weiter.'],
      ['new', 'Beispiele: „Zet melk en eieren op het boodschappenlijstje“, „Aggiungi latte e uova alla lista della spesa“, „Adicione leite e ovos à lista de compras“, „把牛奶和鸡蛋加到购物清单“, „買い物リストに牛乳と卵を追加して“, „장보기 목록에 우유랑 달걀 추가해 줘“.'],
      ['fix', 'Sprachsteuerung: typografische Apostrophe aus dem Diktat („c’è“) werden erkannt, Satzzeichen am Ende (auch 。！？) stören nicht mehr, und Mengen wie „2 Decken“ werden nicht mehr als „2 de“ + „cken“ zerlegt.'],
      ['info', 'Der Hinweis unter „Was pinn. versteht“ nennt jetzt alle App-Sprachen.'],
    ],
  },
  {
    v: '1.127', date: '05.11.2026', title: 'Chat – Ende-zu-Ende verschlüsselt, mit Fotos und Videos',
    points: [
      ['fix', '1.127.6 behoben: Gelöschte Chat-Nachrichten verschwinden nicht mehr spurlos – an ihrer Stelle steht „Diese Nachricht wurde gelöscht“, bei einer Abstimmung „Die Umfrage wurde gelöscht“ (auch wenn sie auf der Pinnwand gelöscht wurde); eine Karte zu einem gelöschten Pinnwand-Eintrag sagt das ebenfalls. Sicherheit: die drei Codescanner-Meldungen in der Foto- und Video-Vorschau des Chats endgültig geschlossen.'],
      ['new', '1.127.5: Finanzen im Chat – Ausgaben, Einnahmen, Daueraufträge und Sparpositionen haben im Fenster einen Chat-Knopf (💬): Chat wählen, der Eintrag kommt als Karte an, ein Tipp darauf öffnet ihn wieder.'],
      ['fix', '1.127.5 behoben: Chat-Abstimmungen, die auch auf der Pinnwand stehen, werden bei allen nach etwa 10 Sekunden aktualisiert (vorher bis zu einer Minute). Sicherheit: drei Codescanner-Meldungen in der Foto- und Video-Vorschau des Chats geschlossen.'],
      ['info', '1.127.5 geändert: Der Knopf „Im Chat besprechen“ heißt überall nur noch „Chat“.'],
      ['new', '1.127.4: Sprachnachrichten – Mikrofon-Knopf statt Senden-Knopf, solange nichts getippt ist: antippen, sprechen, absenden (bis 5 Minuten). Mit Wellenform, Abspielen/Pause, 1×/1,5×/2× und Antippen der Wellenform zum Springen. Wie Fotos Ende-zu-Ende verschlüsselt.'],
      ['new', 'Der Büroklammer-Knopf öffnet jetzt ein Menü: Foto/Video, PDF-Dokument, Standort, Abstimmung. PDFs (bis 20 MB) lassen sich öffnen, teilen, speichern und in pinn. ablegen.'],
      ['new', 'Standort senden: mit Kartenvorschau und Beschriftung (liegt der Standort in einem gespeicherten Ort der Ortung, z. B. „Zuhause“, wird der Name vorgeschlagen). Antippen zeigt die Karte; „Auf der Ortungskarte zeigen“ öffnet Familie → Ortung mit einer Markierung, „In Karten-App öffnen“ startet die Navigation.'],
      ['new', 'Abstimmungen im Chat: Frage und bis zu 8 Antworten, auf Wunsch mehrere Antworten pro Person. Mit dem Haken „Auch auf der Pinnwand zeigen“ entsteht zugleich eine Pinnwand-Umfrage – abgestimmt wird hier oder dort, das Ergebnis ist überall gleich.'],
      ['new', 'Suche im Chat (Lupe oben): durchsucht Texte, Dateinamen, Standorte und Abstimmungen; die Pfeile springen von Treffer zu Treffer.'],
      ['new', 'Stummschalten pro Chat (8 Stunden, 1 Woche, immer): keine Benachrichtigung, und der Chat zählt nicht in der Zahl hinter „Chat“ im Menü. Ersteller und Admins können eine Gruppe auflösen.'],
      ['new', 'Verschlüsselung abwählbar: Admins schalten die Ende-zu-Ende-Verschlüsselung unter „Chat-Sicherheit“ für die ganze Familie aus. Dann zeigen Benachrichtigungen den Text (Android bei Fotos auch eine Vorschau), ein Wiederherstellungscode ist nicht nötig. Standard bleibt: verschlüsselt.'],
      ['new', '„Im Chat besprechen“ (💬) jetzt auch bei Termin, Dokument und Fahrzeug.'],
      ['fix', 'Behoben: „In pinn. ablegen“ öffnete sich unter dem Foto; die Chat-Überschriften haben dieselbe Schrift wie der Rest der App; die Zahl hinter „Chat“ im Menü wird zuverlässiger aktualisiert (alle 20 Sekunden, beim Zurückkehren in die App und bei neuer Benachrichtigung).'],
      ['new', '1.127.3: Eigene Gruppen im Chat – über den neuen Personen-Knopf neben dem Schild eine Gruppe benennen und ankreuzen, wer dabei sein soll; die Leute sind sofort drin, eine Einladung ist nicht nötig. Ersteller und Admins ändern Name, Mitglieder und Bild, jeder kann die Gruppe verlassen. Wer später dazukommt, liest nur neuere Nachrichten.'],
      ['new', 'Reihenfolge nach der neuesten Nachricht (gesendet oder empfangen); Chats lassen sich anpinnen und bleiben dann oben. Einen Chat nach links wischen zeigt zwei Knöpfe: Anpinnen/Lösen und Als gelesen/ungelesen markieren, je nach Zustand (am Computer: ⋯-Knopf oder Rechtsklick). Ein als ungelesen markierter Chat zeigt einen Punkt, bis man ihn öffnet; Pins und Markierungen gelten auf allen Geräten.'],
      ['new', 'Bild des Familienchats: der Familien-Admin tippt im geöffneten Chat auf das Bild und wählt ein Foto, rund zugeschnitten wie beim Profilbild; ebenso Ersteller und Admins für das Gruppenbild. Namen und Bilder von Gruppen sind nicht Ende-zu-Ende verschlüsselt (der Server braucht die Mitglieder für die Schlüssel), die Nachrichten bleiben es.'],
      ['new', '1.127.2: „Im Chat besprechen“ (💬) bei jeder Aufgabe, in jedem Pinnwand-Zettel und in jedem Vertrag (z. B. bei einer anstehenden Kündigungsfrist): Familienchat oder eine Person wählen, der Chat öffnet sich mit dem Eintrag als Karte in der Eingabezeile – ein paar Worte dazuschreiben oder einfach abschicken. Ein Tipp auf die Karte in der Nachricht öffnet den Eintrag (die Aufgabe blinkt kurz in der Liste); gibt es ihn nicht mehr oder fehlt der Zugriff, sagt eine kurze Meldung das. Die Karte ist wie der Text Ende-zu-Ende verschlüsselt.'],
      ['new', '1.127.1: Fotos und Videos im Chat – Büroklammer-Knopf, Vorschau mit Beschriftung. Wie bei WhatsApp entscheidest du jedes Mal selbst mit dem HD-Knopf: Standard verkleinert Fotos (ca. 0,3 MB statt mehrerer MB), HD sendet das Original (Fotos bis 20 MB, Videos bis 50 MB). Videos werden verkleinert, wo das Gerät es kann, sonst geht das Original raus.'],
      ['new', 'Auch Fotos und Videos sind Ende-zu-Ende verschlüsselt (eigener Schlüssel je Datei; der NAS sieht weder Bild noch Dateinamen). Ansicht direkt im Chat mit Vollbild, Teilen (WhatsApp, E-Mail …) und Speichern auf dem Gerät.'],
      ['new', '„In pinn. ablegen“: ein Foto als Dokument speichern oder gleich einer Immobilie, einem Mangel oder einem Fahrzeug zuordnen (z. B. Schaden in der Wohnung → Mangel). Videos lassen sich teilen und speichern, aber nicht als Dokument ablegen.'],
      ['new', 'Automatisches Löschen: Admins stellen unter „Chat-Sicherheit“ ein, nach wie vielen Tagen Nachrichten und/oder Fotos und Videos nachts für alle gelöscht werden (Standard: nie). Dort steht auch, wie viel Platz Fotos und Videos belegen.'],
      ['new', 'Familienchat und private Chats zwischen einzelnen Familienmitgliedern – im Menü unter „Chat“, im Look eines Messengers und in den Farben von pinn. Antworten auf einzelne Nachrichten, Links zum Antippen, Datumstrenner, Ungelesen-Zähler im Menü und in der Chatliste.'],
      ['new', 'Ende-zu-Ende verschlüsselt: Nachrichten werden auf dem Gerät verschlüsselt und können nur von den Personen im Chat gelesen werden – der Server (dein NAS) sieht nur, wer wann schreibt, nie den Inhalt. Beim ersten Öffnen entsteht ein Schlüssel und ein Wiederherstellungscode, mit dem du den Chat auf einem neuen Gerät entsperrst. Über „Chat-Sicherheit“ vergleicht ihr Sicherheitsnummern; ändert sich ein Schlüssel, stoppt das Senden, bis die neue Nummer akzeptiert ist.'],
      ['new', 'Haken wie im Messenger: ein Haken = ist auf dem Server gelandet, zwei Haken (farbig) = gelesen. Im Familienchat erst, wenn alle gelesen haben; wer „gelesen von“ wissen will, tippt auf die Nachricht. Lesebestätigungen lassen sich ausschalten.'],
      ['new', 'Push für neue Nachrichten („💬 Name – Neue Nachricht“; der Text selbst bleibt geheim, weil der Server ihn nicht lesen kann), einstellbar unter Konto → Benachrichtigungen → Chat. Ein Tipp auf die Mitteilung öffnet den richtigen Chat.'],
      ['info', 'Vorbereitet für den nächsten Schritt: Nachrichten können einen Bezug tragen (Aufgabe, Pinnwand-Zettel, Kündigung …), der als Karte in der Nachricht erscheint – pinnChat.compose(Chat, Bezug). Nicht für Gäste und nicht auf dem Dashboard.'],
      ['info', 'Geändert: index.html, js/chat.js (neu), css/chat.css (neu), js/ansichten.js, js/appstart.js, js/hinweise.js, js/dashboard.js, js/zustand.js, js/mitteilungen.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, alle i18n/*.i18n.js, pinn-setup.sh, src/ und alle READMEs. Server-Teil: pb_hooks/chat.pb.js (neu), pb_hooks/pinn-chat.js (neu), pb_hooks/pinn-push.js, pb_hooks/pinn-schema.js – beim Update die Hooks mit austauschen; zwei neue Sammlungen werden beim Start automatisch angelegt.'],
      ['info', 'Geändert in 1.127.1: js/chatmedien.js (neu), css/chat.css, js/chat.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, alle i18n/*.i18n.js, pinn-setup.sh, src/ und alle READMEs. Server-Teil: pb_hooks/chat.pb.js und pb_hooks/pinn-chat.js – die Hooks mit austauschen; zwei weitere Sammlungen werden beim Start automatisch angelegt.'],
      ['info', 'Geändert in 1.127.2: js/chat.js, css/chat.css, js/aufgaben.js, js/pinnwand.js, js/vertraege.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, alle i18n/*.i18n.js, index.html, src/ und alle READMEs. Kein Server-Teil.'],
      ['info', 'Geändert in 1.127.3: js/chatgruppen.js (neu), js/chat.js, css/chat.css, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, alle i18n/*.i18n.js, index.html, pinn-setup.sh, src/ und alle READMEs. Server-Teil: pb_hooks/chat.pb.js und pb_hooks/pinn-chat.js – die Hooks mit austauschen (drei neue Sammlungen entstehen automatisch).'],
      ['info', 'Geändert in 1.127.4: js/chatextras.js und js/chatstimme.js (neu), js/chat.js, js/chatmedien.js, js/chatgruppen.js, js/familie.js, js/pinnwand.js, js/termindetails.js, js/dokumente.js, js/fahrzeuge.js, js/hinweise.js, css/chat.css, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, alle i18n/*.i18n.js, pinn-setup.sh, src/ und alle READMEs. Server-Teil: pb_hooks/chat.pb.js, pinn-chat.js, pinn-push.js und sw.pb.js – die Hooks mit austauschen; einige Felder werden beim Start automatisch ergänzt.'],
    ],
  },
  {
    v: '1.126', date: '04.11.2026', title: 'Kennzeichen nach Land',
    points: [
      ['new', 'Kennzeichen sehen jetzt aus wie im jeweiligen Land: In der EU zeigt der blaue Streifen den Sternenkreis mit der Länderkennung (D, A, NL, F, I, DK …), dazu die passenden Farben – gelb in den Niederlanden und Luxemburg, rote Umrandung in Dänemark, rote Schrift in Belgien, rot-weiß-rote Ränder in Österreich, Streifen rechts in Frankreich, Italien und Portugal.'],
      ['new', 'Auch außerhalb der EU und weltweit: u. a. Großbritannien, Schweiz, Norwegen, Türkei, Ukraine, USA, Kanada, Mexiko, Brasilien, Argentinien, Israel, Indien, China, Japan, Korea, Singapur, Australien und Neuseeland – 67 Länder insgesamt – alle Länder, die unter Sprache & Region wählbar sind.'],
      ['new', 'Automatisch nach dem Land unter Einstellungen → Sprache & Region. Beim Fahrzeug lässt sich unter „Kennzeichen-Stil“ ein anderes Land oder „Neutral“ wählen – mit Vorschau und passendem Beispiel im Eingabefeld. Ländernamen in allen App-Sprachen.'],
      ['info', 'Geändert: index.html, js/kennzeichen.js (neu), js/fahrzeuge.js, css/fahrzeuge.css, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, alle i18n/*.i18n.js, pinn-setup.sh und alle READMEs. Kein Server-Teil.'],
    ],
  },
  {
    v: '1.125', date: '04.11.2026', title: 'Tutorial, Tagesübersicht & Kennzeichen',
    points: [
      ['info', 'Tutorial überarbeitet: Der Knopf „Zeig mir“ heißt jetzt „Unterbrechen“. Der zweite Schritt öffnet das Menü ☰ und erklärt es (die Leiste unten am Handy gibt es nicht mehr), der letzte verweist auf die Hilfe-Seite und die GitHub-Diskussionen für Fragen an den Entwickler.'],
      ['new', 'Push-Tagesübersicht: Unter Konto → Benachrichtigungen lässt sich wählen, ob Haushaltsaufgaben in der Tagesübersicht mitgeschickt werden (Standard: ja, wie bisher).'],
      ['info', 'Kennzeichen bei Fahrzeugen: Im blauen Streifen steht statt „D“ jetzt der EU-Sternenkreis. Kennzeichen für andere Regionen folgen.'],
      ['info', 'Aufgeräumt: nicht mehr genutzter Code der alten Handy-Leiste entfernt. Geändert: index.html, js/ und css/ (hilfe, ansichten, mitteilungen, fahrzeuge u. a.), alle i18n/*.i18n.js, i18n/versionslog.en.js, am Server pb_hooks/pinn-push.js und die READMEs.'],
    ],
  },
  {
    v: '1.124', date: '03.11.2026', title: 'Hilfe & Tutorial',
    points: [
      ['new', 'Hilfe-Seite mit kurzen Anleitungen zu jedem Menüpunkt – wahlweise als schneller Durchlauf („Kurz“) oder ausführlich („Ausführlich“) erklärt. Zu finden unter Einstellungen → Hilfe & Tutorial und über die Suche.'],
      ['new', 'Tutorial für die ersten Schritte: startet für neue Profile einmal von selbst, bleibt unter Einstellungen → Hilfe & Tutorial jederzeit abrufbar und führt in sieben kurzen Schritten durch die wichtigsten Seiten.'],
      ['new', 'Die Suche zeigt Hilfe-Treffer in einem eigenen Bereich „Hilfe“, deutlich getrennt von den eigenen Einträgen (Termine, Dokumente, Rezepte …).'],
      ['info', 'Alle Hilfetexte und das Tutorial gibt es in allen elf Sprachen.'],
      ['info', 'Geändert: index.html, js/hilfe.js (neu), css/hilfe.css (neu), js/listen.js, js/appstart.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, alle i18n/*.i18n.js, pinn-setup.sh und alle READMEs. Nur Dateien im Repository, kein Server-Teil.'],
    ],
  },
  {
    v: '1.123', date: '01.11.2026', title: 'Niederländisch – erste Etappe',
    points: [
      ['new', 'Niederländisch kommt: pinn. wird Schritt für Schritt ins Niederländische übersetzt. Den Anfang machen Anmeldung, Dashboard, Menü, Hauptadmin-Seite und alle Einstellungen (504 von 6722 Texten). Die Sprache bleibt versteckt, bis alles übersetzt ist – zum Ausprobieren auf einem Gerät freischaltbar; noch fehlende Texte erscheinen dann auf Englisch'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/textkern.js, js/versionslog.js, i18n/nl.i18n.js (neu), i18n/versionslog.en.js, am Server pb_hooks/pinn-textkern.js (Mehrzahlregel) und für Mitwirkende .github/scripts/i18n-keys.js (Begriffe für Wohngemeinschaften auf Niederländisch) und alle READMEs.'],
      ['info', '1.123.1: Niederländisch, zweite Etappe – Konto (Profile, PIN, Dashboard-Gerät, Gäste, Benachrichtigungen), Geräte & Anmeldung, Fehlerprotokoll und Sicherungen & Updates sind übersetzt (874 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.2: Niederländisch, dritte Etappe – Kalender (Termine, Kalender-Konten, Feiertage, Schulferien, Müllabfuhr), Essensplan, Aufgaben, Haushalt, Übersicht (Familienkacheln, Geburtstage), Wetter und Suche sind übersetzt (1545 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.3: Niederländisch, vierte Etappe – Listen (Packen, Geschenke, Wünsche, Checklisten, Ideen samt allen Vorlagen), Einkauf (Einkaufslisten, Einkauf abschließen, Sonderlisten, Hauptladen), Vorrat (mit Scannen und „Was kann ich kochen?“) und Rezepte (mit Import, öffentlichen Rezepten und Papierkorb) sind übersetzt (2656 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.4: Niederländisch, fünfte Etappe – Finanzen (Budget, Kategorien, wiederkehrende Buchungen, Taschengeld, Export), Kassen (mit Ausgaben teilen und Verrechnen), Depots (mit Import, Sparplänen und Sparzielen), Verträge (mit Kündigungsschreiben und Fristen) und der Wochen- und Monatsausblick sind übersetzt (3614 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.5: Niederländisch, sechste Etappe – Familie (Notfallpass, Live-Standorte, „Ich bin unterwegs nach Hause“, Karte & Orte), Familienmitglieder, Kinderseite, Sterne und Belohnungen, Haustiere (mit Vorsorge, Gassi-Runden und Tiersitter-Infos), Schule & Kita (Stundenplan, Hausaufgaben, Elternbriefe, Schließtage), Ortung (Orte, Läden, Traccar, GPS-Tracker), SOS und „Wo bist du?“ sind übersetzt (4507 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.6: Niederländisch, siebte Etappe – Zuhause (Mieten, Besitzen und Vermieten, Mängel samt Mängelanzeige an den Vermieter, Zähler mit Ablesen per Foto und Prognose, Fixkosten und Kredit, Renovierung und Projekte, Wartungsplan, Garten und Pflanzen mit dem Gartenjahr, Schlüssel) ist übersetzt (5157 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.7: Niederländisch, achte Etappe – Fahrzeuge (Autos, E-Autos, Motorräder, E-Bikes und Fahrräder mit Tanken & Laden, Verbrauch, Werkstatt, Reifen, HU- und Service-Terminen, Versicherungskennzeichen, Rechnern und Kostensaldo) und Smarthome (Geräte und Aktionen über Apple Kurzbefehle oder Home Assistant, Saugroboter und Mähroboter, Automatisierung) sind übersetzt (5881 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.8: Niederländisch, neunte Etappe – Glocke (Meldungen, Einkaufsrunden ohne Ausgaben, „Auf dem Weg nach Hause“ mit SOS-Alarm und Anruf-Knöpfen, Neuigkeiten), Dokumente (Fristen, Garantie, Erinnerungen, Sichtbarkeit, Kategorien, Dateien und Offline-Warteschlange) und Pinnwand (Notizen, Listen, Fotos, Umfragen, Danke und Countdowns, Archiv) sind übersetzt (6352 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.9: Niederländisch, zehnte Etappe – Standardnamen (Kategorien für Finanzen, Verträge, Dokumente, Vorrat, Rezepte und Putzen, Orte, Rollen, Küchengeräte, Mülltonnen und Mengeneinheiten), Sprachsteuerung (Siri-Kurzbefehl und Android), das Auslesen von PDFs und Belegen, die Meldungen des Servers und die Einheiten sind übersetzt (6575 von 6722 Texten). Die Sprache bleibt weiter versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js und alle READMEs.'],
      ['info', '1.123.10: Niederländisch, elfte Etappe – die Mitteilungen (Push) sind übersetzt: Aufgaben und Termine, Pinnwand, Verträge, Dokumente, Vorrat, Orte und „Auf dem Weg nach Hause“, SOS, Müll, Einkauf, Ausgleiche, Tagesübersicht und App-Updates (6722 von 6722 Texten). Der Server sendet Mitteilungen jetzt auch auf Niederländisch. Die Sprache bleibt weiter versteckt – es fehlen nur noch der Einrichtungs-Assistent und die Datenexport-Texte. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/nl.i18n.js, i18n/versionslog.en.js, auf dem Server pb_hooks/pinn-pushtext.js und alle READMEs.'],
      ['info', '1.123.11: Niederländisch, zwölfte Etappe – der Einrichtungs-Assistent (Schritt-für-Schritt-Anleitungen für Heimnetz, DuckDNS, Router, VPN, Google, KI, Ortung, Home Assistant und Apps) und der Datenexport (ZIP mit allen Daten, Dokumenten und Bildern) sind übersetzt, ebenso die Hinweise zur Einrichtung für den Hauptadmin. Der Server nimmt Niederländisch jetzt auch bei der Einrichtung an. Die Sprache bleibt noch versteckt – als Nächstes wird sie freigeschaltet. Geändert: index.html, js/sprachen.js, js/versionslog.js, js/einrichten.js, js/exportieren.js, einrichtung.js, datenexport.js, i18n/versionslog.en.js, auf dem Server pb_hooks/pinn-einrichtung.js und alle READMEs.'],
      ['new', '1.123.12: Niederländisch ist freigeschaltet – ab sofort unter Einstellungen → Sprache & Region wählbar (alle 6722 Texte, auch Einrichtungs-Assistent, Datenexport und Mitteilungen). Wer sein Gerät auf Niederländisch eingestellt hat, bekommt die App automatisch auf Niederländisch. Der Server sendet jetzt auch Wochenvorschau, Finanz-Ausblick, Geburtstage, Haustier-Erinnerungen, Laden-Hinweise, „Wo bist du?“-Nachrichten, Packlisten-Vorschläge und Belohnungs-Anfragen auf Niederländisch (Länder Niederlande, Suriname, Aruba, Curaçao, Sint Maarten). Die Sprachsteuerung (Siri) antwortet auf Niederländisch noch auf Englisch. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, einrichtung.js, datenexport.js, js/einrichten.js, js/exportieren.js, auf dem Server pb_hooks/pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-wobistdu.js, pinn-packliste.js, pinn-aufgaben.js und alle READMEs (neu: README.nl.md).'],
    ],
  },
  {
    v: '1.122', date: '01.11.2026', title: 'Aufräumen im Hintergrund',
    points: [
      ['fix', 'Pflanzen mit Smarthome-Aktion (Zuhause → Garten & Pflanzen): Der Server liest sie jetzt aus den Kassen, wo sie seit der Einführung der Kassen liegen. Vorher suchte er im alten Familien-Datensatz, sodass die automatische Bewässerung und das Mähen per Home Assistant sie übersehen konnten.'],
      ['info', 'Aufgeräumt: Die alten Ansichts-Einstellungen aus der Zeit vor der Trennung in Desktop und Handy wurden einmalig in die Einstellungen übernommen und aus dem alten Familien-Datensatz entfernt. Vorher legt der Server eine Sicherung in pb_data/pinn_umzug ab (30 Tage). Sichtbar ändert sich nichts.'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/speichern.js, js/versionslog.js, i18n/versionslog.en.js, pb_hooks/pinn-bereiche.js, pinn-schema.js, pinn-kassen.js, pinn-smarthome.js und alle READMEs.'],
      ['fix', '1.122.1: Sicherheit – Fundstellen des GitHub-Codescanners behoben: Texte aus Eingabefeldern (Namen, Avatare, Reaktionen, Fotoadressen) werden überall sicher in die Seite eingesetzt, auch in Anführungszeichen; der Zwischenspeicher der Geburtstage liegt nicht mehr im Klartext in localStorage; neue Termine bekommen ihre Kennung aus dem sicheren Zufallsgenerator; die Google-Prüfung der Kalender-Freigabe, die Erkennung von Einkaufs-Nachrichten und das Zusammenführen alter Daten sind abgesichert. Das Aussehen ändert sich nicht.'],
      ['info', '1.122.1 geändert: index.html, js/grundlagen.js, js/mitglieder.js, js/pinnwand.js, js/sprachen.js, js/einkaufseingabe.js, js/geburtstage.js, js/versionslog.js, i18n/versionslog.en.js, pb_hooks/pinn-kalender.js, calendar-sync.js, pinn-google.js, pinn-ki.js, pinn-bereiche.js, pinn-kassen.js, .github/scripts/common.js, check-hooks.js und alle READMEs.'],
      ['fix', '1.122.2: Sicherheit – letzte Meldung des GitHub-Codescanners behoben: der ungenutzte Weg, Markup aus den Sprachdateien in die Seite einzusetzen (data-tk-html), ist entfernt; Texte aus den Sprachdateien werden nur noch als reiner Text gesetzt. Sichtbar ändert sich nichts.'],
      ['info', '1.122.2 geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js und alle READMEs.'],
    ],
  },
  {
    v: '1.121', date: '01.11.2026', title: 'Russisch freigeschaltet',
    points: [
      ['new', 'Русский ist jetzt für alle da: In Einstellungen → Sprache & Region lässt sich Russisch wählen. Alle 6.722 Texte der App, die Push-Mitteilungen des Servers, der Einrichtungs-Assistent und der Datenexport sind auf Russisch.'],
      ['new', 'Region Russland (Rubel, Notrufnummern 102/103/101/112) und russische Einheitenzeichen (км, л, мм, кг, кВт·ч, км/ч) bei Fahrzeugen, Zuhause, Familie, Wetter und Hinweisen. Ein Konto mit Land Russland bekommt Push-Mitteilungen automatisch auf Russisch.'],
      ['new', 'Sprachsteuerung versteht jetzt auch Russisch („Добавь молоко и яйца в список покупок“, „Напомни завтра вынести мусор“, „Что в списке покупок?“, „Что запланировано на сегодня?“) und antwortet auf Russisch.'],
      ['fix', 'Kleinigkeiten: Die Sprachsteuerung erkennt doppelte Einträge jetzt auch bei kyrillischen Namen richtig; der Hinweis „Auch auf …“ unter der Sprachsteuerung nennt Russisch.'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/region.js, js/fahrzeuge.js, js/familie.js, js/hinweise.js, js/zuhause.js, js/sprachsteuerung.js, js/versionslog.js, einrichtung.js, alle zehn Sprachdateien in i18n/, i18n/versionslog.en.js, am Server pb_hooks/pinn-sprache.js, -ausblick.js, -familie-geburtstag.js, -haustiere.js, -ortung.js, -wobistdu.js.'],
      ['info', '1.121.1: Mehr Screenshots in der Projektbeschreibung auf GitHub – ein aufklappbarer Bereich „Weitere Screenshots“ mit Zuhause, Aufgaben, Fahrzeugen, Vorrat scannen und der Wochenvorschau, in allen Sprach-READMEs. Die App selbst bleibt unverändert. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.120', date: '30.10.2026', title: 'Russisch – erste Etappe',
    points: [
      ['new', 'Russisch kommt: pinn. wird Schritt für Schritt ins Russische übersetzt. Den Anfang machen Anmeldung, Dashboard, Menü, Hauptadmin-Seite und alle Einstellungen sowie der Einrichtungs-Assistent und der Datenexport. Die Sprache bleibt versteckt, bis alles übersetzt ist – zum Ausprobieren auf einem Gerät freischaltbar; noch fehlende Texte erscheinen dann auf Englisch'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/einrichten.js, js/exportieren.js, js/versionslog.js, einrichtung.js, datenexport.js, i18n/ru.i18n.js (neu), i18n/versionslog.en.js, am Server pb_hooks/pinn-einrichtung.js (Russisch als Sprache der Einrichtung) und für Mitwirkende .github/ (i18n-keys.js mit „todo“ und „lang“, check-keys.js zeigt den Fortschritt einer versteckten Sprache)'],
      ['info', '1.120.1: Russisch, zweite Etappe – Konto (Passwort, PIN, Profile, Gäste, Mitteilungen, Familien-Dashboard), Geräte & Anmeldung, Fehlerprotokoll sowie Sicherungen & Updates sind jetzt auf Russisch (874 von 6714 Texten); die Sprache bleibt versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/ru.i18n.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
      ['info', '1.120.2: Russisch, dritte Etappe – Kalender (Termine, Kalender hinzufügen, iCloud/Google), Aufgaben, Haushalt samt Reihum, Essensplan, Übersicht mit Kacheln, Wetter und Urlaubswetter, Feiertage und Schulferien, Suche und Profilbilder sind jetzt auf Russisch (1545 von 6714 Texten); die Sprache bleibt versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/ru.i18n.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
      ['info', '1.120.3: Russisch, vierte Etappe – Listen (Packen, Geschenke, Wünsche, Checklisten, Ideen samt aller Vorlagen), Einkauf, Vorrat mit Scanner und „Was kann ich kochen?“ sowie Rezepte mit Import, öffentlichen Rezepten und Papierkorb sind jetzt auf Russisch (2656 von 6714 Texten); die Sprache bleibt versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/ru.i18n.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
      ['info', '1.120.4: Russisch, fünfte Etappe – Finanzen (Ausgaben, Einnahmen, Budget, Kategorien, wiederkehrende Buchungen, Auswertung), Kassen mit Aufteilen und Abrechnen, Depot (Positionen, Sparpläne, Import aus CSV/PDF, Kurse), Verträge (Laufzeit, Kündigung samt Kündigungsschreiben, Erinnerungen, Dokumente) und Taschengeld sind jetzt auf Russisch (3524 von 6714 Texten); die Sprache bleibt versteckt. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/ru.i18n.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
      ['info', '1.120.5: Russisch, sechste Etappe – Familienbereich (Notfallpässe, Familienübersicht mit Live-Standorten, „Ich bin auf dem Heimweg“), Haustiere (Profil, Füttern, Gassi, Vorsorge und Impfungen, Vermisstenplakat, Tiersitter), Schule & Kita (Stundenplan, Hausaufgaben, Elternbriefe, Schließtage, KI-Lesen), Ortung (Teilen, Orte, Geschäfte, GPS-Tracker, SOS), Kinderseite mit Sterne-Belohnungen, Familienmitglieder, SOS und „Wo bist du?“ sind jetzt auf Russisch (4417 von 6713 Texten); die Sprache bleibt versteckt. Behoben (alle Sprachen): „Wo bist du?“ zeigte außerhalb von Deutsch den falschen Namen, „in … Tagen“ bei Haustieren und „holt“ im Schultag waren fest eingebaut. Geändert: index.html, js/sprachen.js, js/familie.js, js/familienkachel.js, js/wobistdu.js, js/versionslog.js, i18n/*.i18n.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
      ['info', '1.120.6: Russisch, siebte Etappe – Zuhause (Wohnungen und Häuser mit Miete, Eigentum und Vermietung, Mängel samt Mängelanzeige an den Vermieter, Zähler mit Ablesen per Foto und Prognose, Fixkosten und Kredit, Renovierung und Projekte, Wartungsplan, Garten und Pflanzen mit Gartenjahr, Schlüssel) und Dokumente (Fristen, Garantie und Gewährleistung, Erinnerungen, mehrseitige Dokumente, Offline-Ablage) sind jetzt auf Russisch (5230 von 6715 Texten); die Sprache bleibt versteckt. Behoben (alle Sprachen): „archiviert“ bei Fahrzeugen im Dokumentenformular, „Nr.“ und „zuletzt“ bei Zählern und Wartungen sowie „vom“ im automatischen Dokumenttitel waren fest eingebaut. Geändert: index.html, js/sprachen.js, js/dokumente.js, js/zuhause.js, js/versionslog.js, i18n/*.i18n.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
      ['info', '1.120.7: Russisch, achte Etappe – Fahrzeuge (Fahrzeugliste und Details, Tanken, Laden, Werkstatt, Reifensätze mit Alter und Profil, TÜV- und Wartungsfristen, Versicherungskennzeichen, Rechner für Elektro oder Verbrenner, Autogas, Fahrrad statt Auto, Umweg zur günstigeren Tankstelle) und Smarthome (Geräte, Aktionen, Apple-Kurzbefehle, Home Assistant, Automatik, Räume des Saugroboters) sind jetzt auf Russisch (5954 von 6716 Texten); die Sprache bleibt versteckt. Behoben (alle Sprachen): „gespart“ und „drauf“ im Umweg-Rechner, „zuletzt“ im Kilometerstand-Feld und „optional“ in zwei Feldern waren fest eingebaut. Geändert: index.html, js/sprachen.js, js/fahrzeuge.js, js/versionslog.js, i18n/*.i18n.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
      ['info', '1.120.8: Russisch, neunte Etappe – Glocke (Familien-Aktivität, Heimwege, Einkäufe, SOS), Pinnwand (Notizen, Listen, Umfragen, Countdowns, Danke, Fotos, Archiv), Ausblick (Wochenvorschau und Finanz-Ausblick), Sprachsteuerung (Siri-Kurzbefehl, HTTP Shortcuts), Lesen von PDFs und Kassenbons, die Namen der Standard-Kategorien, Lagerorte, Einheiten, Geräte, Kassen und Müllarten sowie die Meldungen des Servers sind jetzt auf Russisch (6565 von 6712 Texten); die Sprache bleibt versteckt. Verbessert (alle Sprachen): die kleinen Zähler in der Wochenvorschau („3 Termine“, „2 Aufgaben“ …) sind jetzt ganze Texte mit eigenen Mehrzahlformen. Geändert: index.html, js/sprachen.js, js/ausblick.js, js/versionslog.js, i18n/*.i18n.js, i18n/versionslog.en.js – am Server ändert sich nichts'],
      ['info', '1.120.9: Russisch, zehnte Etappe – alle Push-Mitteilungen des Servers sind jetzt auf Russisch (Tagesübersicht, Termine, Aufgaben, Belohnungs-Anfragen, Geburtstage, Haustiere, Einkaufstouren, SOS, Ortung, „Wo bist du?“, Packlisten, Wochenvorschau und Finanz-Ausblick, Pinnwand, Dokumente, Verträge, Vorrat – auch mit den WG-Begriffen); damit ist Russisch vollständig (6712 von 6712 Texten) und bleibt noch versteckt. Der Server schickt Push-Mitteilungen jetzt auf Russisch, bisher bekam ein russisches Profil Englisch. Geändert: index.html, js/sprachen.js, js/versionslog.js, i18n/ru.i18n.js, i18n/versionslog.en.js, am Server pb_hooks/pinn-pushtext.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-wobistdu.js, pinn-packliste.js, pinn-aufgaben.js und für Mitwirkende .github/ (check-hooks.js mit russischen Tests)'],
    ],
  },
  {
    v: '1.119', date: '30.10.2026', title: 'Übersetzungen mit Text-Schlüsseln: Pinnwand und die letzten Bereiche',
    points: [
      ['info', 'Pinnwand (Zettel, Listen, Umfragen, Fotos, Danke, Countdown, Archiv und Antworten), Wochen- und Monatsausblick, Sprachsteuerung samt Anleitung für iPhone und Android, die Familien-Verwaltung des Hauptadmins, Profilbild-Zuschnitt und Dashboard-Hintergrund holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG'],
      ['fix', 'Kleinigkeiten: Meldungen ohne Verbindung, „Anmeldung abgelaufen“, Hinweise der Kindersicherung, Gerätenamen unter „Geräte & Anmeldung“, Avatar-Namen und die Startprüfung („pinn. kann nicht starten“, jetzt auf Englisch) folgen der eingestellten Sprache; die Kindersicherung erkennt Löschen-Knöpfe jetzt in jeder Sprache; Stimmen, Countdown-Tage und „+ 2 weitere“ auf der Pinnwand stehen in richtiger Einzahl oder Mehrzahl, das Datum im Format der Sprache'],
      ['info', 'Geändert: index.html, js/pinnwand.js, js/ausblick.js, js/sprachsteuerung.js, js/familienverwalten.js, js/profilbild.js, js/dashboardhintergrund.js, js/offline.js, js/dashboard.js, js/verbindung.js und 17 weitere Dateien in js/, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
      ['info', '1.119.1: Vorgegebene Namen erscheinen in der eingestellten Sprache – Kategorien von Rezepten, Vorrat, Einkauf, Dokumenten, Finanzen und Verträgen, Lagerorte, Küchengeräte, Einheiten wie „Dose“ oder „Packung“ (in Einzahl und Mehrzahl), „Haushaltskasse“ und die Titel der automatischen Haushalts-Aufgaben. Gespeichert bleibt alles wie bisher; umbenannte und eigene Namen bleiben, wie sie sind'],
      ['info', '1.119.1: Meldungen vom Server (z. B. „Profil nicht gefunden“, Hinweise zu Sicherungen, Updates und Geräten) erscheinen in der eingestellten Sprache'],
      ['info', '1.119.1: Das Versions-Log gibt es nur noch auf Deutsch und Englisch – alle anderen Sprachen zeigen Englisch, ältere Einträge ohne Übersetzung bleiben deutsch. Der englische Teil lädt erst beim Öffnen; auch das Terminal spricht Deutsch oder Englisch'],
      ['info', '1.119.1 geändert: index.html, js/standardnamen.js (neu), i18n/versionslog.en.js (neu), js/serverzugriff.js, js/versionslog.js, js/hinweise.js und 22 weitere Dateien in js/, alle Sprachdateien in i18n/, pinn-setup.sh – am Server ändert sich nichts'],
      ['fix', '1.119.2: Vorrat-Scanner – wird pinn. über http://… statt über die HTTPS-Adresse geöffnet, gibt der Browser die Live-Kamera nicht frei (auf iPhone und iPad nie). Der Scanner sagt das jetzt klar und bietet „📷 Barcode fotografieren“ an: Foto aufnehmen, pinn. liest den Barcode daraus – das geht auch, wenn die Kamera blockiert ist oder nicht startet'],
      ['info', '1.119.2 geändert: index.html, js/vorrat2.js, js/sprachen.js, js/versionslog.js, i18n/versionslog.en.js, alle Sprachdateien in i18n/ und für Mitwirkende .github/scripts/check-keys.js – am Server ändert sich nichts'],
      ['info', '1.119.3: Aufgeräumt – die alten Wörterbücher (Ordner lang/) und der alte Übersetzer sind weg. Alle Texte kommen jetzt direkt aus den Sprachdateien in i18n/: die App startet schneller und braucht weniger Speicher. Beim Update werden die alten Dateien nach _alt/ verschoben'],
      ['fix', '1.119.3: Kleinigkeiten – Datum und Uhrzeit auf der Startseite, im Dashboard, in der Wochenanzeige, bei Finanzen und unter „Zuhause“ stehen direkt im Format der Sprache; „Gespeichert“ beim Wochen- und Monatsausblick ist übersetzt; als WG zeigen Menü, Übersichtskachel und Einstellungen das WG-Symbol 🧑‍🤝‍🧑; selbst geschriebene Texte (z. B. „Hallo Familie“ auf der Pinnwand) werden als WG nicht mehr verändert'],
      ['info', '1.119.3 geändert: index.html, js/sprachen.js, js/zustand.js, js/uebersicht.js, js/familie.js, js/listen.js, js/sterne.js, js/ausblick.js, js/grundlagen.js, js/profilauswahl.js, js/wohnort.js, js/finanzen.js, js/einstellungen.js, js/smarthome.js, js/versionslog.js, i18n/versionslog.en.js, pinn-setup.sh und für Mitwirkende .github/ (check-lang.js, translate.js und der Workflow „Translate“ entfallen) – entfernt: pb_public/lang/; am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.118', date: '29.10.2026', title: 'Fahrenheit und Übersetzungs-Feinschliff',
    points: [
      ['new', 'Sprache & Region: neue Einstellung „Temperatur“ – automatisch passend zum Land (USA in °F, sonst °C) oder von Hand Celsius bzw. Fahrenheit; gilt für Wetter-Kachel, Kopfzeile, Wetter-Ansicht, Urlaubswetter, Wochenvorschau und Garten-Tipps'],
      ['new', 'Übersicht: Kündigungsfristen lassen sich wie Geburtstage zur Seite wischen und ausblenden – zurückholen unter Einstellungen → Übersicht'],
      ['fix', 'Übersetzungen: Kacheln Wetter, Geburtstage („wird 30“) und Kündigungsfristen („1 steht an“), Depot („eingezahlt“, „entnommen“, importierte Käufe und Verkäufe), Reifen-Aufgaben (Lagerort, „Aus pinn. → Fahrzeuge“), „Zugewiesen:“ in Termin-Notizen, Urlaubswetter der Packliste und Aufgaben in der Wochenvorschau; Wochen- und Monatsausblick jetzt auch auf Japanisch und Koreanisch'],
      ['info', 'Geändert: index.html und 21 Dateien in js/ (u. a. region.js, sprache.js, wetterkachel.js, geburtstage.js, vertraege.js, sparen.js, ausblick.js), alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
      ['new', '1.118.1: Admins, die Updates installieren dürfen, bekommen je neuer pinn.-Version eine Push-Nachricht (Schalter unter Konto → Benachrichtigungen) und eine Karte in der Glocke, die jeden Tag wiederkommt, bis das Update installiert ist; ein Tipp darauf öffnet Einstellungen → System mit dem Update-Popup'],
      ['info', '1.118.1 geändert: index.html, js/sicherungen.js, js/mitteilungen.js, js/hinweise.js, js/appstart.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien und am Server system.pb.js, pinn-system.js, pinn-hinweise.js, pinn-push.js, pinn-pushtext.js'],
      ['new', '1.118.2: Einkaufsliste – Nachricht (z. B. aus WhatsApp) ins Eingabefeld einfügen: ein Popup zeigt die erkannten Artikel mit Menge, grüne Hinweise zeigen Vorrat, Essensplanung und was schon auf der Liste steht; auch mehrere Artikel mit Komma getippt'],
      ['info', '1.118.2: Vorrats-Artikel auf der Einkaufsliste mit dem Hinweis „Vorrat“ unter dem Namen (wie die Essensplanung); ohne eigenen Laden landen sie beim Stammladen statt auf der Essensplanungs-Liste'],
      ['fix', '1.118.2: Plus/Minus richtet sich nach der Menge – 30 ml minus ergibt 20 ml statt 50 ml'],
      ['info', '1.118.2 geändert: index.html, js/einkauf.js, js/einkaufseingabe.js, js/einkaufslisten.js, js/vorrat.js, css/listen.css, js/sprachen.js, js/versionslog.js, alle Sprachdateien – am Server ändert sich nichts'],
      ['new', '1.118.3: Rezepte – Löschen fragt vorher nach und legt das Rezept 7 Tage in den Papierkorb (unten in der Rezeptliste, auf allen Geräten der Familie): wiederherstellen samt geplanter Mahlzeiten oder endgültig löschen'],
      ['new', '1.118.3: „Diese Woche geplant“ – lange auf eine Mahlzeit drücken zeigt Optionen: Rezept ansehen, Rezept bearbeiten, verschieben oder ändern (Tag, Mahlzeit, Portionen, anderes Rezept), noch einmal planen, als gekocht markieren, aus der Essensplanung entfernen'],
      ['info', '1.118.3 geändert: index.html, js/rezepte.js, js/rezeptaktionen.js (neu), js/essenplanen.js, js/zustand.js, js/speichern.js, js/familiensync.js, css/basis.css, js/sprachen.js, js/versionslog.js, alle Sprachdateien, pinn-setup.sh und am Server pinn-bereiche.js, pinn-hinweise.js'],
      ['new', '1.118.4: Sicherheit – sobald die Familie ein Dashboard hat, braucht jedes Profil eine PIN: wer noch keine hat, meldet sich am Dashboard einmal mit dem Passwort an (🔑 am Profilbild) und legt direkt danach die PIN fest; auf den eigenen Geräten kommt die PIN-Eingabe gleich nach dem Start. Gäste öffnen weiter mit einem Tipp'],
      ['fix', '1.118.4: Übersicht am Handy – nach dem Zurückkommen aus einem Rezept war der Kalender in der Listenansicht so hoch „aufgeklappt“ wie die Zeitleiste'],
      ['info', '1.118.4 geändert: index.html, js/profilauswahl.js, js/pineingabe.js, js/dashboardkonto.js, js/appstart.js, js/uebersicht.js, css/dashboard.css, js/sprachen.js, js/versionslog.js, alle Sprachdateien und am Server dashboard.pb.js, pinn-dashboard.js'],
    ],
  },
  {
    v: '1.117', date: '29.10.2026', title: 'Übersetzungen mit Text-Schlüsseln: Glocke und Push-Nachrichten',
    points: [
      ['info', 'Die Glocke (Heimweg, offene Einkäufe, Neuigkeiten der Familie) und der Hinweis „Gehst du einkaufen?“ holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG. „Gehst du einkaufen?“ gibt es damit auch auf Japanisch und Koreanisch'],
      ['info', 'Push-Nachrichten vom Server: Die Übersetzungen stehen nicht mehr im Server-Code, sondern kommen aus denselben Sprachdateien wie die App (pb_public/i18n) – mit Einzahl, Mehrzahl und WG-Begriffen wie in der App'],
      ['fix', 'Kleinigkeiten: Auf Englisch heißt es jetzt „Fit winter tyres“ statt „Fit Winter tyres“ (ebenso bei Sommerreifen und in den anderen Sprachen); in der Glocke stehen Datum und Uhrzeit im Format der eingestellten Sprache und Zahlen wie „1 Artikel“ in richtiger Einzahl oder Mehrzahl; doppelte Anführungszeichen in japanischen Hinweisen sind weg'],
      ['info', 'Geändert: index.html, js/hinweise.js, js/fahrzeuge.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ sowie am Server pb_hooks/pinn-pushtext.js'],
    ],
  },
  {
    v: '1.116', date: '25.10.2026', title: 'Übersetzungen mit Text-Schlüsseln: Familie, Ortung, Kinderseite, Zuhause, Fahrzeuge und Dokumente',
    points: [
      ['info', 'Familie mit Übersicht, Notfallpässen, Ortung („Mein Standort“, Orte, Anleitung für „Traccar Client“), SOS und Heimweg, Schule & Kita, Haustiere und Urlaubswetter sowie die Kinderseite mit Sternen und Belohnungen, die Kachel „Familienmitglieder“ und „Wo bist du?“ holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG'],
      ['new', 'Neue Einträge in der eingestellten Sprache: Vorschläge für Kinder-Aufgaben, Schulfächer und die Packliste „Urlaub mit …“ für Haustiere entstehen in der Sprache, die gerade eingestellt ist'],
      ['fix', 'Kleinigkeiten: Rund 150 Texte, die bisher auch in anderen Sprachen deutsch blieben (z. B. „Dauerhaft senden“, die Anleitung für „Traccar Client“, der SOS-Countdown, „Gassi · 7 Tage“), sind jetzt übersetzt; Datum und Uhrzeit stehen im Format der eingestellten Sprache; Alter, Minuten und Tage in richtiger Einzahl und Mehrzahl'],
      ['info', 'Geändert: index.html, js/familie.js, js/familienkachel.js, js/kinderseite.js, js/kinderroutine.js, js/sterne.js, js/wobistdu.js, js/mitglied.js, js/mitglieder.js, js/geburtstagsfeier.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
      ['info', '1.116.1: Zuhause (auch die Smarthome-Meldungen), Fahrzeuge, Dokumente und der Rezept-Import aus PDF, Foto und KI holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen und als WG'],
      ['fix', '1.116.1 Kleinigkeiten: Mängelanzeige an den Vermieter, Wetter-Tipps für Pflanzen, Zähler-Prognose, Fahrzeug-Rechner und Fristen sind jetzt in jeder Sprache ganze Sätze; Monatsnamen folgen der eingestellten Sprache; Zahlen wie „1 Tag“ oder „2 Zutaten“ stehen in richtiger Einzahl oder Mehrzahl'],
      ['info', '1.116.1 geändert: index.html, js/zuhause.js, js/fahrzeuge.js, js/dokumente.js, js/pdflesen.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.115', date: '25.10.2026', title: 'Übersetzungen mit Text-Schlüsseln: Finanzen, Kassen und Verträge',
    points: [
      ['info', 'Finanzen mit Ausgaben, Budget, Auswertung und Verlauf, Kassen samt „Einkauf abschließen“ und „Wer schuldet wem“, Verträge mit Fristen und Kündigungsschreiben, Sparen mit Depots und Import sowie das Taschengeld holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG'],
      ['fix', 'Kleinigkeiten: Datum, Wochentage und Monatsnamen in den Finanzen stehen im Format der eingestellten Sprache; Texte wie „Vergleich zur Vorwoche“ oder „Neue regelmäßige Ausgabe“ sind jetzt in jeder Sprache ganze Sätze; Zahlen wie „1 Buchung“ oder „1 Person“ stehen in der richtigen Einzahl oder Mehrzahl'],
      ['info', 'Geändert: index.html, js/finanzen.js, js/kassen.js, js/vertraege.js, js/sparen.js, js/vorrat2.js, js/pdflesen.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.114', date: '25.10.2026', title: 'Übersetzungen mit Text-Schlüsseln: Listen, Vorrat und Rezepte',
    points: [
      ['info', 'Listen (Einkauf, Packen, Geschenke, Wünsche, Checklisten, Ideen), Vorrat mit Scannen und „Was kann ich kochen?“, Rezepte, Essen planen und die Suche holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG'],
      ['new', 'Vorlagen in jeder Sprache: Eine neue Liste aus einer Vorlage (Urlaub, Krankenhaus, Geburt, Party …) entsteht in der eingestellten Sprache, Läden wie Apotheke, Bäckerei oder Metzgerei heißen passend'],
      ['fix', 'Kleinigkeiten: Datum und Preise stehen in Listen, Vorrat und Rezepten im Format der eingestellten Region; die Rezept-Erkennung findet Zutaten und Zubereitung auch unter Überschriften in den anderen Sprachen; Zahlen wie „1 Rezept“ oder „1 Eintrag“ in richtiger Einzahl und Mehrzahl'],
      ['info', 'Geändert: index.html, js/einkauf.js, js/einkaufslisten.js, js/einkaufseingabe.js, js/listen.js, js/vorrat.js, js/vorrat2.js, js/rezepte.js, js/rezeptdialog.js, js/rezeptmengen.js, js/rezeptbild.js, js/rezeptbilder.js, js/rezeptparser.js, js/essenplanen.js, js/einstellungen.js, js/hinweise.js, js/finanzen.js, js/bedienzustand.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.113', date: '24.10.2026', title: 'Übersetzungen mit Text-Schlüsseln: Kalender, Aufgaben und Haushalt',
    points: [
      ['info', 'Kalender (Tag, Woche, Monat, Jahr), Termin-Popup, Aufgaben, Haushalt mit Räumen, Mülleimern, Reinigungen und „Wer macht wie viel?“ holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG. Wochentage, Monatsnamen und Datum stehen im Format der eingestellten Sprache'],
      ['fix', 'Kleinigkeiten: „Alle [n] Wochen“ in der Termin-Wiederholung, „Keine“ und „Bis“ stehen jetzt in jeder Sprache richtig; Feiertage zeigen das Datum im Format der eingestellten Sprache; Zahlen wie „3 Aufgaben angelegt“ oder „1 erledigt“ in richtiger Einzahl und Mehrzahl'],
      ['info', '1.113.1: Kalender-Einstellungen (iCloud- und Google-Konten, eigene Kalender, Müllkalender, Zuhause-Adresse, Feiertage) und Smarthome (Geräte, Apple-Kurzbefehle, Home Assistant, Saugroboter) holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG'],
      ['fix', '1.113.1: Kleinigkeiten: Bundesländer, Datum und Uhrzeit stehen in den Kalender- und Smarthome-Einstellungen im Format der eingestellten Sprache; Vorschläge für neue Smarthome-Geräte (Name und Aktionen) erscheinen in der eingestellten Sprache, Saugroboter-Modus und Mähroboter-Befehl werden dabei sicher erkannt; Zahlen wie „1 Gerät“ oder „1 Raum“ in richtiger Einzahl und Mehrzahl'],
      ['info', '1.113.1 geändert: index.html, js/kalenderkonto.js, js/smarthome.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
      ['info', 'Geändert: index.html, js/kalenderansicht.js, js/termine.js, js/termindetails.js, js/kalenderquellen.js, js/kalenderdatei.js, js/feiertage.js, js/muellkalender.js, js/aufgaben.js, js/aufgabendaten.js, js/aufgabenextras.js, js/haushalt.js, js/reihum.js, js/zustand.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.112', date: '23.10.2026', title: 'Übersetzungen mit Text-Schlüsseln: Rahmen, Anmeldung und Einstellungen',
    points: [
      ['info', 'Anmeldung, Hauptadmin, Familien-Dashboard, Menü, Kopfzeile, Suche und die ganze Einstellungen-Seite holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG. An der Bedienung ändert sich nichts'],
      ['fix', 'Kleinigkeiten: Die Zahl der Kontakte mit Geburtstag, der Hinweis auf Mitglieder ohne Profil und Texte für Bildschirmleser (z. B. „Menü öffnen/schließen“) stehen jetzt in jeder Sprache richtig – Einzahl und Mehrzahl inklusive'],
      ['info', '1.112.1: Konto, Geräteverwaltung, Sicherungen & Updates und das Fehlerprotokoll holen ihre Texte jetzt über Text-Schlüssel – in allen neun Sprachen, auch als WG. Zahlen stehen in jeder Sprache in der richtigen Einzahl oder Mehrzahl (z. B. „1 offener Fehler“, „3 Sicherungen“)'],
      ['fix', '1.112.1: Kleinigkeiten: Die Sperrzeit nach falschen Passwörtern im Geräte-Popup hat keinen doppelten Punkt mehr, die Dashboard-Geräte zeigen das Datum im Format der eingestellten Sprache und die Rollen „Admin“, „Mitglied“ und „Gast“ stehen überall übersetzt'],
      ['info', '1.112.1 geändert: index.html, js/konto.js, js/profilverwaltung.js, js/dashboard.js, js/dashboardkonto.js, js/dashboardsitzung.js, js/mitteilungen.js, js/geraete.js, js/fehlerprotokoll.js, js/sicherungen.js, js/speichern.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/anmeldemaske.js, js/anmeldung.js, js/hauptadminseite.js, js/profilauswahl.js, js/pineingabe.js, js/verbindung.js, js/zustand.js, js/ansichten.js, js/einstellungen.js, js/uebersichteinstellungen.js, js/versionslog.js, alle Sprachdateien in i18n/ und lang/ – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.111', date: '23.10.2026', title: 'Übersetzungen mit Text-Schlüsseln (Fundament)',
    points: [
      ['new', 'Fundament für Übersetzungen mit Text-Schlüsseln: Texte werden über einen festen Namen abgerufen statt über den deutschen Originaltext. Jede Sprache hat dafür eine eigene Datei (pb_public/i18n), Deutsch eingeschlossen. Als Erstes nutzt Einstellungen → Sprache & Region die neuen Schlüssel – alles andere läuft wie bisher'],
      ['new', 'Mehrzahl in jeder Sprache richtig: Eine gemeinsame Regeltabelle für App und Server kennt auch Sprachen mit mehreren Mehrzahlformen. Russisch ist damit vorbereitet, aber noch nicht wählbar'],
      ['info', 'Für Mitwirkende: Das neue Werkzeug .github/scripts/i18n-keys.js übernimmt vorhandene Übersetzungen unter einen Schlüssel, die neue Prüfung check-keys.js kontrolliert alle Sprachen – Anleitung in CONTRIBUTING.md'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/sprache.js, js/versionslog.js, js/textkern.js (neu), alle Sprachdateien in lang/ und i18n/ (neu), pinn-setup.sh sowie am Server pb_hooks/pinn-textkern.js (neu) und sw.pb.js'],
    ],
  },
  {
    v: '1.110', date: '23.10.2026', title: 'Datenbank mit Schema-Version',
    points: [
      ['new', 'Die Datenbank hat jetzt eine Schema-Version: Alle Einrichtungsschritte des Servers stehen an einer Stelle und laufen beim Start in fester Reihenfolge. Einmalige Umbauten bekommen eine Nummer, laufen genau einmal und werden in der Datenbank vermerkt – an der Bedienung ändert sich nichts'],
      ['info', 'Klappt ein Einrichtungsschritt nicht, steht er jetzt im Fehlerprotokoll (vorher nur im Docker-Log). Läuft eine ältere pinn.-Version auf einer neueren Datenbank, bleibt die Datenbank unverändert und es gibt eine Warnung. Fehlerberichte an GitHub nennen die Schema-Version mit'],
      ['info', 'Geändert: index.html, js/sicherungen.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien sowie am Server pb_hooks/pinn-schema.js und schema.pb.js (neu), pinn-system.js und 26 Start-Dateien (*.pb.js)'],
    ],
  },
  {
    v: '1.109', date: '23.10.2026', title: 'Aufgaben, Haushalt und Kalender-Auswahl in eigenen Datensätzen',
    points: [
      ['info', 'Aufgaben, der Haushalt (Räume, Putzpläne, Mülleimer, Putz-Kategorien, Smart-Home-Geräte) und die Kalender-Auswahl liegen jetzt in eigenen Datensätzen auf dem Server. Damit ist der Umzug der Familiendaten abgeschlossen – an der Bedienung ändert sich nichts'],
      ['info', 'Wie bei 1.104–1.108: vor dem Umzug eine Sicherung je Familie (pb_data/pinn_umzug, 30 Tage), Geräte mit älterer App sehen weiter alles. Apple-ID und App-Passwort gelangen nie in die Kalender-Auswahl oder die Sicherung'],
      ['fix', 'Speichern wartet jetzt, bis alle Teile auf dem Server sind: Nach dem Ändern einer Haushaltsregel oder der Kalender-Auswahl arbeitet der Server sofort mit dem neuen Stand. Ältere Geräte setzen Einstellungen wie „Erledigte Aufgaben: Sofort“ oder einen ausgeschalteten Dunkelmodus nicht mehr zurück'],
      ['info', 'Geändert: index.html, js/bereiche.js, js/familiensync.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien sowie am Server pb_hooks/pinn-bereiche.js, pinn-smarthome.js, calendar-sync.js und save_family_data.pb.js'],
    ],
  },
  {
    v: '1.108', date: '23.10.2026', title: 'Familienmitglieder, Notfallpässe und Einstellungen in eigenen Datensätzen',
    points: [
      ['info', 'Familienmitglieder, Notfallpässe und die Familien-Einstellungen (Name, Familie/WG, Kategorien, Küchengeräte, Menüs) liegen jetzt in eigenen Datensätzen auf dem Server. Jeder Teil wird für sich gespeichert und abgeglichen – an der Bedienung ändert sich nichts'],
      ['info', 'Wie bei 1.104–1.106: vor dem Umzug eine Sicherung je Familie (pb_data/pinn_umzug, 30 Tage), Geräte mit älterer App sehen weiter alles. Neue oder gelöschte Profile ändern die Mitglieder direkt im neuen Datensatz; Gäste können die Gast-Menüs weiterhin nicht ändern'],
      ['info', 'Geändert: index.html, js/bereiche.js, js/familiensync.js, js/profilverwaltung.js, js/sprachen.js, js/versionslog.js, alle Sprachdateien sowie am Server pb_hooks/pinn-bereiche.js, bereiche.pb.js, pinn-benutzer.js, save_family_data.pb.js, pinn-pushtext.js und calendar-sync.js'],
    ],
  },
  {
    v: '1.107.4', date: '23.10.2026', title: 'Japanisch und Koreanisch vollständig: Einrichtung, Datenexport und Push-Nachrichten',
    points: [
      ['new', 'Japanisch und Koreanisch gibt es jetzt auch im Einrichtungsassistenten, in den Dateien des Datenexports und in den Push-Nachrichten vom Server – dort erschien bisher Englisch'],
      ['info', 'Damit sind alle neun Sprachen vollständig. Die Sprachsteuerung (Siri/Android) versteht weiterhin Deutsch, Englisch, Französisch und Spanisch'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/einrichten.js, js/exportieren.js, js/versionslog.js, einrichtung.js, datenexport.js, alle Sprachdateien sowie am Server pb_hooks/pinn-pushtext.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-packliste.js, pinn-aufgaben.js, pinn-wobistdu.js und pinn-einrichtung.js'],
    ],
  },
  {
    v: '1.107.3', date: '23.10.2026', title: 'Neue Sprachen: Japanisch und Koreanisch',
    points: [
      ['new', 'Neue Sprachen Japanisch und Koreanisch (Einstellungen → Sprache) – die ganze App ist übersetzt, auch die Wochen- und Monatsvorschau'],
      ['info', 'Noch nicht auf Japanisch und Koreanisch: der Einrichtungsassistent, die Dateien des Datenexports und die Push-Nachrichten vom Server – dort erscheint vorerst Englisch'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/hinweise.js, js/versionslog.js, neue Dateien lang/ja.js und lang/ko.js sowie die Sprachdateien en, fr, es, it, pt und zh – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.107.2', date: '22.10.2026', title: 'Neue Sprachen vollständig: Einrichtung, Datenexport und Push-Nachrichten',
    points: [
      ['new', 'Italienisch, Portugiesisch und Chinesisch gibt es jetzt auch im Einrichtungsassistenten, in den Dateien des Datenexports und in den Push-Nachrichten vom Server – dort erschien bisher Englisch'],
      ['info', 'Die Sprachsteuerung (Siri/Android) versteht weiterhin Deutsch, Englisch, Französisch und Spanisch'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/versionslog.js, einrichtung.js, datenexport.js, die Sprachdateien en, fr, es, it, pt und zh sowie am Server pb_hooks/pinn-pushtext.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-packliste.js, pinn-aufgaben.js, pinn-wobistdu.js und pinn-einrichtung.js'],
    ],
  },
  {
    v: '1.107.1', date: '22.10.2026', title: 'Neue Sprachen: Portugiesisch und Chinesisch',
    points: [
      ['new', 'Neue Sprachen Portugiesisch (Brasilien) und Chinesisch (vereinfacht) (Einstellungen → Sprache) – die ganze App ist übersetzt, auch die Wochen- und Monatsvorschau'],
      ['info', 'Noch nicht auf Portugiesisch und Chinesisch: der Einrichtungsassistent, die Dateien des Datenexports und die Push-Nachrichten vom Server – dort erscheint vorerst Englisch'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/ausblick.js, js/einrichten.js, js/exportieren.js, js/hinweise.js, js/versionslog.js, neue Dateien lang/pt.js und lang/zh.js sowie die Sprachdateien en, fr, es und it – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.107', date: '22.10.2026', title: 'Neue Sprache: Italienisch',
    points: [
      ['new', 'Neue Sprache Italienisch (Einstellungen → Sprache) – die ganze App ist übersetzt, auch die Wochen- und Monatsvorschau'],
      ['info', 'Noch nicht auf Italienisch: der Einrichtungsassistent, die Dateien des Datenexports und die Push-Nachrichten vom Server – dort erscheint vorerst Englisch'],
      ['info', 'Für Mitwirkende: neue Prüfung für Sprachdateien (.github/scripts/check-lang.js) und ein Werkzeug, das mit der Claude-API neue Sprachen übersetzt (.github/scripts/translate.js, Workflow „Translate“)'],
      ['info', 'Geändert: index.html, js/sprachen.js, js/ausblick.js, js/einrichten.js, js/exportieren.js, js/hinweise.js, js/versionslog.js, neue Datei lang/it.js, die Sprachdateien en, fr und es sowie am Server pb_hooks/pinn-pushtext.js, pinn-ausblick.js, pinn-familie-geburtstag.js, pinn-haustiere.js, pinn-ortung.js, pinn-sprache.js und pinn-wobistdu.js'],
    ],
  },
  {
    v: '1.106', date: '22.10.2026', title: 'Pinnwand, Listen, Schule & Kita, Haustiere und Wartungsplan in eigenen Datensätzen',
    points: [
      ['info', 'Pinnwand, die Listen (Packen, Geschenke, Wünsche, Checklisten, Ideen samt Vorlagen), Schule & Kita, Haustiere und der Wartungsplan unter Zuhause liegen jetzt in eigenen Datensätzen auf dem Server. Jeder Teil wird für sich gespeichert und abgeglichen – an der Bedienung ändert sich nichts'],
      ['info', 'Wie bei 1.104/1.105: vor dem Umzug eine Sicherung je Familie (pb_data/pinn_umzug, 30 Tage), Geräte mit älterer App sehen weiter alles. Alle Server-Funktionen (Erinnerungen, Pinnwand-Nachrichten und -Fotos, Haustiere, Packlisten, Haushaltsaufgaben) lesen die Familiendaten jetzt samt aller Bereiche'],
      ['info', 'Geändert: index.html, js/versionslog.js sowie am Server pb_hooks/pinn-bereiche.js, pb_hooks/pinn-benutzer.js, pb_hooks/save_family_data.pb.js, pb_hooks/pinn-sprache.js und pb_hooks/pinn-vorrat.js'],
    ],
  },
  {
    v: '1.105', date: '22.10.2026', title: 'Einkauf und Vorrat in eigenen Datensätzen',
    points: [
      ['info', 'Einkaufslisten (mit Läden, geplanten Einkäufen und Sortierung) und der Vorrat liegen jetzt ebenfalls in eigenen Datensätzen auf dem Server. Wenn mehrere im Laden gleichzeitig abhaken oder etwas auf die Liste setzen, wird nur noch die Einkaufsliste abgeglichen – nicht mehr alle Familiendaten. An der Bedienung ändert sich nichts'],
      ['info', 'Wie bei 1.104: vor dem Umzug eine Sicherung je Familie (pb_data/pinn_umzug, 30 Tage), Geräte mit älterer App sehen weiter alles. Sprachsteuerung („setz Milch auf die Liste“), die Glocke und die Erinnerung ans Mindesthaltbarkeitsdatum arbeiten mit den neuen Datensätzen'],
      ['info', 'Geändert: index.html, js/bereiche.js, js/familiensync.js, js/versionslog.js sowie am Server pb_hooks/pinn-bereiche.js, pb_hooks/save_family_data.pb.js, pb_hooks/pinn-sprache.js und pb_hooks/pinn-vorrat.js'],
    ],
  },
  {
    v: '1.104', date: '22.10.2026', title: 'Rezepte und Essensplan in eigenen Datensätzen',
    points: [
      ['info', 'Rezepte (mit Favoriten und Kategorien) und der Essensplan liegen jetzt in eigenen Datensätzen auf dem Server statt im großen Familien-Datenblock. Jeder Teil wird für sich gespeichert und abgeglichen – zwei Handys, die an Verschiedenem arbeiten, kommen sich nicht mehr in die Quere, und ein neuer Einkaufsartikel schickt nicht mehr alle Rezepte mit. An der Bedienung ändert sich nichts'],
      ['info', 'Sicherer Umzug: Vor dem Umzug sichert pinn. die Daten jeder Familie (pb_data/pinn_umzug, 30 Tage); klappt das nicht, wird nichts umgezogen. Ältere Geräte sehen bis zu ihrem Update weiter alles, und was sie schicken, wird ergänzt – nie gelöscht'],
      ['info', 'Geändert: index.html, neu js/bereiche.js, js/familiensync.js, js/anmeldung.js, js/sicherungen.js, js/versionslog.js, pinn-setup.sh sowie am Server pb_hooks/save_family_data.pb.js, pb_hooks/pinn-push.js und neu pb_hooks/bereiche.pb.js und pb_hooks/pinn-bereiche.js'],
    ],
  },
  {
    v: '1.103', date: '21.10.2026', title: 'Fehlerbehebungen: Glocke, Geburtstage, Saugroboter, Profilbilder',
    points: [
      ['fix', 'Glocke: Ein Tipp auf eine Karte öffnet wieder die passende Stelle (z. B. „Eure Woche ist da“, Einkäufe, Aufgaben, Termine) – seit der Aufteilung des App-Codes passierte dabei nichts'],
      ['fix', 'Geburtstage: Das eigene iCloud-Konto aus Einstellungen → Kalender zählt jetzt auch für die Geburtstage (nur für das eigene Profil, die Kontakte bleiben privat) – vorher hieß es „kein Konto verbunden“, obwohl die Kalender liefen'],
      ['fix', 'Saugroboter (Home Assistant): Ein Auftrag läuft nicht mehr doppelt, wenn der Roboter vor dem Wischen lange den Mopp wäscht. Meldet der Roboter einen Fehler (z. B. Tür zu), wird der Auftrag abgebrochen statt wiederholt und als Hinweis in den Smarthome-Einstellungen angezeigt; weitere Aufträge warten, bis er wieder in der Station ist'],
      ['fix', 'Kleinigkeiten: Profilbilder unter Familie und im Notfallpass zeigen denselben Ausschnitt wie überall sonst (vor allem iPhone/iPad) · Zuhause → „Im Blick“ nennt die Pflanzen, die wirklich dran sind, und was zu tun ist – statt immer „Pflanzen & Rasen – Gießen, Mähen oder Düngen“; Pflanzen außerhalb ihrer Saison bleiben pausiert'],
      ['fix', '1.103.1: Saugroboter – fährt er nach dem Start gleich wieder in die Station (Weg nicht frei, Tür zu) oder meldet einen Fehler, schickt pinn. ihn nicht mehr erneut los: Der Auftrag wird abgebrochen, wartende Aufträge für dieses Gerät entfallen und heute startet nichts mehr automatisch – ein Start per Knopf geht weiterhin. Nur wenn die Station beim Start noch beschäftigt war, gibt es genau einen zweiten Versuch'],
      ['info', 'Geändert: index.html (Versionsnummer), js/hinweise.js, js/zuhause.js, js/geburtstage.js, js/uebersichteinstellungen.js, js/kalenderkonto.js, js/versionslog.js, css/notfall.css, Sprachdateien en/fr/es sowie am Server pb_hooks/pinn-smarthome.js, pb_hooks/pinn-geburtstage.js und pb_hooks/geburtstage.pb.js'],
    ],
  },
  {
    v: '1.102', date: '21.10.2026', title: 'Automatische Prüfungen auf GitHub',
    points: [
      ['new', 'Für Mitwirkende: Bei jeder Änderung auf GitHub prüft eine GitHub Action automatisch, ob die index.html zu den Dateien in src/ passt, ob alle Skripte fehlerfrei lesbar sind (App, Sprachdateien, Server-Hooks, Shell-Skripte), ob kein globaler Name doppelt vergeben ist und ob die Server-Hooks sauber laden (Routen und Zeitpläne eindeutig, benutzte Funktionen vorhanden) – dazu Tests für die Update-Erkennung. Dieselben Prüfungen laufen am eigenen Rechner mit node .github/scripts/check-all.js'],
      ['new', 'Zusätzlich startet die Action einen echten PocketBase-Server (dieselbe Version wie auf dem NAS) mit leerer Datenbank und ruft jede Server-Route einmal auf'],
      ['new', 'Neue Anleitung für Mitwirkende (.github/CONTRIBUTING.md, Englisch und Deutsch): Aufbau des Repositorys, Regeln, Prüfungen und Ablauf eines Pull Requests'],
      ['new', '1.102.1: Beim Installieren und Aktualisieren räumt pinn-setup.sh jetzt alte Dateien auf, die frühere Versionen angelegt haben und die die App nicht mehr braucht – zuerst js/push.js (seit 1.95.1 durch js/mitteilungen.js ersetzt). Sie werden nach _alt/<Datum>/ verschoben, nicht gelöscht; Daten bleiben unberührt. Eine neue Prüfung auf GitHub stellt sicher, dass nie eine Datei auf der Liste steht, die die App noch lädt'],
      ['info', 'Geändert: index.html (nur die Versionsnummer), js/versionslog.js und pinn-setup.sh – an der Bedienung und am Server ändert sich nichts. Die alte, seit 1.95.1 unbenutzte Datei js/push.js ist aus dem Repository entfernt'],
    ],
  },
  {
    v: '1.101', date: '20.10.2026', title: 'App-Code wird aufgeteilt (Schritt 3, Teil 6: Seiten-HTML)',
    points: [
      ['info', 'Für Mitwirkende: Das HTML der App-Seite liegt jetzt in kleinen Dateien unter src/ – ein Rahmen (src/rahmen.html) und 53 Teile unter src/teile/ (Anmeldung, Seiten, Popups). Das Bauskript src/build.js setzt daraus vor jedem Release pb_public/index.html zusammen; die fertige Datei liegt weiter im Paket, auf dem NAS wird nichts gebaut'],
      ['info', 'Die Versionsnummer steht nur noch in src/version.txt, die Dateilisten der Startprüfung füllt das Bauskript selbst aus. Mit  node src/build.js --check  lässt sich prüfen, ob index.html und src/ zusammenpassen'],
      ['info', 'Die Kommentare in der index.html sind jetzt auf Englisch – an Aussehen und Bedienung ändert sich nichts'],
      ['info', 'Geändert: index.html, neuer Ordner src/, js/versionslog.js und pinn-setup.sh (räumt src/ nach der Installation aus dem entpackten Release-Ordner weg) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.100', date: '20.10.2026', title: 'App-Code wird aufgeteilt (Schritt 3, Teil 5: Sprachen)',
    points: [
      ['info', 'Für Mitwirkende: Die Sprachumschaltung (Übersetzung der angezeigten Texte, WG-Bezeichnungen, Laden der Sprachdatei) liegt jetzt in der eigenen Datei js/sprachen.js. Die index.html lädt sie an derselben Stelle im Kopf der Seite – sie läuft weiterhin, bevor irgendetwas angezeigt wird, an der Bedienung ändert sich nichts'],
      ['info', 'Die Sprachdateien en, fr und es verweisen in ihrem Kopf jetzt auf js/sprachen.js (Kommentare auf Englisch, Übersetzungen unverändert)'],
      ['info', 'Erste Version mit dreistelliger Nummer: die Update-Erkennung in der App und auf dem Server erkennt 1.100.0 richtig als neuer als 1.99.0'],
      ['info', 'Geändert: index.html, neue Datei js/sprachen.js, js/versionslog.js, lang/en.js, lang/fr.js, lang/es.js und pinn-setup.sh – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.99', date: '19.10.2026', title: 'App-Code wird aufgeteilt (Schritt 3, Teil 4: Ruhemodus und Region)',
    points: [
      ['info', 'Für Mitwirkende: Der Ruhemodus (Energiesparen) und die Region (Land, Währung, Zahlenformat, Notrufnummern) liegen jetzt in den eigenen Dateien js/ruhemodus.js und js/region.js. Die index.html lädt sie an derselben Stelle im Kopf der Seite – sie laufen weiterhin vor allem anderen, an der Bedienung ändert sich nichts'],
      ['info', 'Geändert: index.html, 2 neue Dateien in js/, js/versionslog.js und pinn-setup.sh – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.98', date: '19.10.2026', title: 'App-Code wird aufgeteilt (Schritt 3, Teil 3: letzte Gestaltungsblöcke)',
    points: [
      ['info', 'Für Mitwirkende: Die vier kleinen Gestaltungsblöcke der index.html liegen jetzt ebenfalls in pb_public/css/ – ergaenzung.css (Ergänzung zu vendor/pinn.css), energiesparen.css (Ruhemodus), terminal.css (Versions-Log) und glocke.css (Glocke mit Hinweisen). Die index.html bindet sie an derselben Stelle ein und enthält keine eigene Gestaltung mehr – am Aussehen ändert sich nichts'],
      ['info', 'Die Startprüfung wartet bei den beiden Dateien am Seitenende, bis der Browser sie geladen hat, und meldet sie erst dann als fehlend'],
      ['info', 'Geändert: index.html, 4 neue Dateien in css/, js/versionslog.js und pinn-setup.sh – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.97', date: '19.10.2026', title: 'App-Code wird aufgeteilt (Schritt 3, Teil 2: Gestaltung)',
    points: [
      ['info', 'Für Mitwirkende: Die übrige Gestaltung der App liegt jetzt nach Themen in 19 Dateien im Ordner pb_public/css/ (z. B. basis.css, mobil.css, finanzen.css, pinnwand.css). Die index.html bindet sie an derselben Stelle ein – am Aussehen ändert sich nichts'],
      ['info', 'Der Browser kann die Gestaltung jetzt getrennt zwischenspeichern; offline hält der Hintergrunddienst alle Dateien aus css/ vor, und die Startprüfung meldet eine fehlende Datei'],
      ['info', 'Geändert: index.html, 19 neue Dateien in css/, js/versionslog.js und pinn-setup.sh – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.96', date: '19.10.2026', title: 'App-Code wird aufgeteilt (Schritt 3, Teil 1: Gestaltung)',
    points: [
      ['info', 'Für Mitwirkende: Die Gestaltung von Haustieren, Wetter-Ansicht und Urlaubswetter liegt jetzt in der eigenen Datei pb_public/css/haustierewetter.css. Die index.html bindet sie an derselben Stelle ein – am Aussehen ändert sich nichts'],
      ['info', 'Offline-Start: Der Hintergrunddienst (Service Worker) hält jetzt auch die Dateien im neuen Ordner css/ auf dem Gerät vor, und die Startprüfung meldet eine fehlende CSS-Datei'],
      ['info', 'Geändert: index.html, css/haustierewetter.css (neu), js/versionslog.js, pinn-setup.sh und am Server pb_hooks/sw.pb.js (PocketBase startet beim Update einmal neu)'],
    ],
  },
  {
    v: '1.95.1', date: '19.10.2026', title: 'Startfehler „js/push.js“ behoben',
    points: [
      ['fix', 'Die Datei für die Push-Benachrichtigungen heißt jetzt js/mitteilungen.js (vorher js/push.js): Werbeblocker und DNS-Filter sperren Dateien mit „push“ im Namen häufig, dann startete pinn. nicht'],
      ['info', 'Nur App-Dateien geändert (index.html, js/mitteilungen.js neu, js/versionslog.js, pinn-setup.sh) – am Server ändert sich nichts. Die alte Datei js/push.js darf auf dem NAS gelöscht werden'],
    ],
  },
  {
    v: '1.95', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 51)',
    points: [
      ['info', 'Für Mitwirkende: Uhr, Datums-Helfer und kleine Grundfunktionen liegen jetzt in pb_public/js/grundlagen.js, das allgemeine Verhalten der Popups (Nachfragen vor dem Schließen, öffnen immer oben) in js/popups.js. In der index.html stehen nur noch wenige Zeilen Code. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, zwei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.94', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 50)',
    points: [
      ['info', 'Für Mitwirkende: die PocketBase-Verbindung mit Geräte-Kennung und Fern-Abmeldung liegt jetzt in pb_public/js/verbindung.js, das angemeldete Profil, seine Rolle und die Profile der Familie in js/benutzer.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, zwei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.93', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 49)',
    points: [
      ['info', 'Für Mitwirkende: die Push-Benachrichtigungen liegen jetzt in pb_public/js/push.js, der Server-Zugriff mit Anmeldung (apiFetch) in js/serverzugriff.js, die Tastatur-Anpassung für Eingabefelder in js/tastatur.js und die Anmeldemaske mit den gespeicherten Familien in js/anmeldemaske.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, vier neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.92', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 48)',
    points: [
      ['info', 'Für Mitwirkende: das Familien-Dashboard liegt jetzt in sechs eigenen Dateien – pb_public/js/dashboard.js (Grundlagen, Gäste und Kindersicherung), js/dashboardhintergrund.js (Hintergrund der Profilauswahl), js/profilauswahl.js (Profilauswahl mit Uhr und Wetter), js/pineingabe.js (PIN-Eingabe), js/dashboardsitzung.js (Rückkehr nach Inaktivität, Einschränkungen für Gäste und Kinder) und js/dashboardkonto.js (Dashboard-Einstellungen im Konto, Gastkonto). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, sechs neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.91', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 47)',
    points: [
      ['info', 'Für Mitwirkende: das Laden und Öffnen des Einrichtungs-Assistenten liegt jetzt in pb_public/js/einrichten.js und die Familienverwaltung des Hauptadmins in js/familienverwalten.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, zwei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.90', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 46)',
    points: [
      ['info', 'Für Mitwirkende: der Datenexport liegt jetzt in pb_public/js/exportieren.js, die Hauptadmin-Startseite in js/hauptadminseite.js, Anmelden und Abmelden in js/anmeldung.js, die Konto-Einstellungen mit „Passwort ändern“ in js/konto.js und „Profil verwalten“ in js/profilverwaltung.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, fünf neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.89', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 45)',
    points: [
      ['info', 'Für Mitwirkende: die Grundwerte und Familiendaten-Variablen liegen jetzt in pb_public/js/zustand.js, der Bedienzustand (Ansicht, Kalender, offene Fenster) in js/bedienzustand.js, Rezeptbilder (verkleinern, hochladen, Bildausschnitt) in js/rezeptbilder.js und das Zusammenführen der Familiendaten in js/zusammenfuehren.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, vier neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.88', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 44)',
    points: [
      ['info', 'Für Mitwirkende: das Speichern ohne gegenseitiges Überschreiben (ausstehende Änderungen, Zwischenspeicher, Datenstand übernehmen) liegt jetzt in pb_public/js/speichern.js, das persönliche Design je Profil in js/design.js und die Einstellungen „Sprache & Region“ in js/sprache.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, drei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.87', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 43)',
    points: [
      ['info', 'Für Mitwirkende: die Übersicht liegt jetzt in acht eigenen Dateien – pb_public/js/uebersicht.js (Kacheln und Raster), js/familienkachel.js (Familienmitglieder-Kachel mit Schnellaktionen), js/wobistdu.js („Wo bist du?“), js/geburtstagsfeier.js (Geburtstags-Animation), js/wetterkachel.js (Wetter-Kachel und Wetter oben), js/geburtstage.js (Geburtstags-Kachel), js/uebersichteinstellungen.js (Einstellungen → Übersicht) und js/familiensync.js (Familiendaten laden, speichern und abgleichen). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, acht neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.86', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 42)',
    points: [
      ['info', 'Für Mitwirkende: der Apple-Kalender-Import liegt jetzt in drei Dateien – pb_public/js/kalenderquellen.js (Kalender-Quellen, Namen, Farben, Sortierung, eigene Kalender), js/icsparser.js (Kalenderdatei lesen, Serien und mehrtägige Termine aufklappen) und js/zeitleiste.js (überlappende Termine nebeneinander). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, drei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.85', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 41)',
    points: [
      ['info', 'Für Mitwirkende: die Termin-Details per Langdruck (Popover, Kalender-Link, Löschen) liegen jetzt in pb_public/js/termindetails.js, das Laden der Kalenderdatei vom Server (kalender.ics, Status) in js/kalenderdatei.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, zwei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.84', date: '18.10.2026', title: 'App-Code wird aufgeteilt (Teil 40)',
    points: [
      ['info', 'Für Mitwirkende: das Zuhause der Familie samt Sonnenauf-/-untergang liegt jetzt in pb_public/js/wohnort.js, Feiertage und Schulferien im Kalender in js/feiertage.js, der Müllkalender in js/muellkalender.js und das Wetter (Abruf, Vorschau) in js/wetter.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, vier neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.83', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 39)',
    points: [
      ['info', 'Für Mitwirkende: die Familienmitglieder (Zuweisung an Termine, Farbbalken, Mitglieder-Leiste und Filter) liegen jetzt in pb_public/js/mitglieder.js, die Profilbilder (Verkleinern, Zuschneiden, Foto wählen und entfernen) in js/profilbild.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, zwei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.82', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 38)',
    points: [
      ['info', 'Für Mitwirkende: das Fenster für Familienmitglieder (Bearbeiten-Recht, Anmeldung mit Profil, Farbe, Anzeige und Speichern) liegt jetzt in einer eigenen Datei (pb_public/js/mitglied.js). Die allgemeinen Popup-Helfer bleiben in der index.html, weil sie dort schon beim Laden gebraucht werden. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/mitglied.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.81', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 37)',
    points: [
      ['info', 'Für Mitwirkende: die Kinderseite (Einstellungen, Tageszeiten, die Seite selbst mit Ton, Konfetti und Abhaken) liegt jetzt in pb_public/js/kinderseite.js, der Abschnitt „Kinderseite“ im Mitglied-Fenster und das Fenster „Aufgaben & Tageszeiten bearbeiten“ in js/kinderroutine.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, zwei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.80', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 36)',
    points: [
      ['info', 'Für Mitwirkende: Sterne und Belohnungen der Kinderseite (Sterne-Zähler, Belohnungs-Laden, Bestätigung durch die Eltern, Sterne unter Finanzen → Taschengeld und das Fenster „Belohnungen bearbeiten“) liegen jetzt in einer eigenen Datei (pb_public/js/sterne.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/sterne.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.79', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 35)',
    points: [
      ['info', 'Für Mitwirkende: die Kalender-Ansichten (Tag, Woche, Monat, Jahr, Essen per Ziehen und Umschalter) liegen jetzt in pb_public/js/kalenderansicht.js, das Fenster zum Planen einer Mahlzeit in js/essenplanen.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, zwei neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.78', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 34)',
    points: [
      ['info', 'Für Mitwirkende: das Rezept-Fenster liegt jetzt in eigenen Dateien – pb_public/js/rezeptparser.js (Text-Auswerter), js/rezeptdialog.js (Fenster, Analyse, Auswahl, Speichern), js/rezeptbild.js (Bildausschnitt) und js/rezeptmengen.js (Zeiten, Mengen, Umrechnung, Überschriften). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, vier neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.77', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 33)',
    points: [
      ['info', 'Für Mitwirkende: der Einkauf liegt jetzt in drei eigenen Dateien – pb_public/js/einkauf.js (Zutaten zusammenrechnen, Kategorien, Läden, Stammladen, Sonderlisten), js/einkaufslisten.js (Übersicht, Zeilen, Fenster und Einstellungen → Einkauf) und js/einkaufseingabe.js (Eingabeleiste, Vorschläge, Mengen-Fenster, Tastatur, Kopieren und Teilen) –, die Rezeptliste mit Favoriten, öffentlichen Rezepten, Wochen-Slider und Rezept-Detailseite in js/rezepte.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, vier neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.76', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 32)',
    points: [
      ['info', 'Für Mitwirkende: die Offline-Warteschlange für Aufgaben und Termine samt Zwischenspeicher liegt jetzt in pb_public/js/offline.js, die Extra-Erinnerung per Push und die Aufgaben mit eigener Eingabe in js/aufgabenextras.js, die Zahl am App-Symbol in js/appbadge.js und die Reisen im Kalender in js/reisen.js. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, vier neue Dateien in js/ und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.75', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 31)',
    points: [
      ['info', 'Für Mitwirkende: das Laden der Aufgaben vom NAS (zwischengespeicherter Stand, Offline-Warteschlange, Zuweisung und Datumsanzeige) liegt jetzt in einer eigenen Datei (pb_public/js/aufgabendaten.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/aufgabendaten.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.74', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 30)',
    points: [
      ['info', 'Für Mitwirkende: die Haushalt-Seite – Räume, Reinigungen und Mülleimer mit ihren Fenstern sowie die Pflege der Haushaltsaufgaben (neu erzeugen, löschen, aufräumen, Animation) – liegt jetzt in einer eigenen Datei (pb_public/js/haushalt.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/haushalt.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.73', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 29)',
    points: [
      ['info', 'Für Mitwirkende: „Reihum verteilen“ bei Reinigungen und Mülleimern und die Karte „Wer macht wie viel?“ auf der Haushalt-Seite liegen jetzt in einer eigenen Datei (pb_public/js/reihum.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/reihum.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.72', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 28)',
    points: [
      ['info', 'Für Mitwirkende: die Aufgabenliste, das Abhaken (inklusive Feier-Animation, geplanter Einkauf und Smarthome-Aktion) und das Aufgaben-Fenster zum Anlegen und Bearbeiten liegen jetzt in einer eigenen Datei (pb_public/js/aufgaben.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/aufgaben.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.71', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 27)',
    points: [
      ['info', 'Für Mitwirkende: das Smarthome – Geräte mit Aktionen über Apple-Kurzbefehle oder Home Assistant, Start-Knöpfe an Aufgaben, Automatik, Einstellungen → Smarthome, Geräte-Editor und Saugroboter-Raumreinigung – liegt jetzt in einer eigenen Datei (pb_public/js/smarthome.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/smarthome.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.70', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 26)',
    points: [
      ['info', 'Für Mitwirkende: die Einstellungen zur Sprachsteuerung (persönlicher Link, erneuern, ausschalten, Testsatz) liegen jetzt in einer eigenen Datei (pb_public/js/sprachsteuerung.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/sprachsteuerung.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.69', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 25)',
    points: [
      ['info', 'Für Mitwirkende: das Formular zum Anlegen und Bearbeiten von Terminen – Beginn/Ende, ganztägig, Wiederholung, Zuweisung, Kalenderauswahl, Erinnerung und das Speichern (auch offline) – liegt jetzt in einer eigenen Datei (pb_public/js/termine.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/termine.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.68', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 24)',
    points: [
      ['info', 'Für Mitwirkende: Seitenmenü, Seitenwechsel, die Menüleiste am Handy mit ausziehbarem Fach, die Erkennung von Handy/Tablet und Hoch-/Querformat sowie das Wischen im Kalender liegen jetzt in einer eigenen Datei (pb_public/js/ansichten.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/ansichten.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.67', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 23)',
    points: [
      ['info', 'Für Mitwirkende: die Update-Erkennung – Hinweis „Es gibt eine neuere Version dieser App“, Anzeige der installierten Version und die GitHub-Links in den Einstellungen – liegt jetzt in einer eigenen Datei (pb_public/js/versionspruefung.js). Die Versionsnummer selbst (APP_VERSION) bleibt in der index.html, weil der Server sie dort ausliest. An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/versionspruefung.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.66', date: '17.10.2026', title: 'Vorabversionen zum Testen',
    points: [
      ['new', 'Einstellungen → System → Sicherungen & Updates: neuer Bereich „🧪 Entwickler: Vorabversionen testen“. Normale Updates werden wie bisher nur für fertige Versionen angezeigt; hier kann man zusätzlich gezielt nach einer Vorabversion (Pre-Release auf GitHub) suchen und sie installieren – mit Hinweisen auf das Risiko, einer Bestätigung und wie bei jedem Update einer automatischen Sicherung vorher'],
      ['new', 'Läuft eine Vorabversion, steht das oben bei den Updates – mit Link, um Fehler auf GitHub zu melden. Sobald die fertige Version erscheint, wird sie ganz normal als Update angeboten'],
      ['info', 'Für Mitwirkende: Sicherungen & Updates liegen jetzt in einer eigenen Datei (pb_public/js/sicherungen.js); Server: pinn-system.js und system.pb.js (Kommentare jetzt Englisch), pinn-wartung.sh nimmt jetzt auch Versionsnummern wie v1.67.0-beta.1 an'],
    ],
  },
  {
    v: '1.65', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 21)',
    points: [
      ['info', 'Für Mitwirkende: die Geräteverwaltung – angemeldete Geräte, Abmelden einzeln oder überall und „Sperre aufheben“ – liegt jetzt in einer eigenen Datei (pb_public/js/geraete.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/geraete.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.64', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 20)',
    points: [
      ['info', 'Für Mitwirkende: das Fehlerprotokoll für Admins, der Knopf „Auf Update prüfen“ und das Aufklappen der Einstellungen (immer nur ein Abschnitt offen) liegen jetzt in einer eigenen Datei (pb_public/js/fehlerprotokoll.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html, js/fehlerprotokoll.js und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.63', date: '17.10.2026', title: 'App-Code wird aufgeteilt (Teil 19)',
    points: [
      ['info', 'Für Mitwirkende: das Versions-Log – alle Einträge und die Anzeige als Terminal – liegt jetzt in einer eigenen Datei (pb_public/js/versionslog.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html und js/versionslog.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.62', date: '16.10.2026', title: 'Smarthome im Garten, Futterautomat & Urlaub im Kalender',
    points: [
      ['new', 'Smarthome: neue Gerätearten Mähroboter, Bewässerung und Futterautomat (Home Assistant). Unter Zuhause → Garten lassen sich Rasen und Pflanzen mit einem Gerät verknüpfen: Start-Knopf (z. B. Extra-Mähzeit) und Automatik zur Uhrzeit – bei Regen wird nicht gegossen und nicht gemäht, die Bewässerung schaltet nach der eingestellten Dauer selbst ab'],
      ['new', 'Haustiere: Futterautomat mit Auffüll-Erinnerung – nach Tagen oder über einen Füllstand-Sensor aus Home Assistant (Push, sobald er fast leer ist)'],
      ['new', 'Kalender: Urlaube aus den Packlisten (Ziel und Zeitraum) stehen jetzt im Kalender. Antippen öffnet die Packliste, langes Drücken zeigt Packliste und Urlaubswetter'],
      ['new', 'Packliste anbieten: Steht ein Urlaub, eine Dienstreise o. Ä. im Kalender (auch vacation, vacances, viaje …), kommt 14 Tage vorher eine Push mit Hinweis in der Glocke – ein Tipp legt die Packliste mit Termin und Zeitraum an'],
      ['fix', 'Saugroboter: Eingereihte Aufträge gingen verloren, wenn die Station noch wusch, absaugte oder trocknete. Jetzt startet der nächste Auftrag direkt im Anschluss – noch auf dem Rückweg, ohne Umweg über die Station – und wird wiederholt, falls der Roboter ihn nicht annimmt'],
      ['fix', 'Handy: Zahlen in „Neues Zuhause“ (Grunderwerbsteuer, Notar & Grundbuch, Makler) und in den Kosten der Verträge passen jetzt in ihre Felder, ohne verschobene Texte oder Umbrüche mitten in der Zahl'],
    ],
  },
  {
    v: '1.61', date: '16.10.2026', title: 'Mehr Platz in der Übersicht',
    points: [
      ['info', 'iPad und Computer: Das Wetter steht jetzt oben rechts neben Datum und Uhrzeit – das aktuelle Wetter mit UV-Wert, dazu heute, morgen und übermorgen. Ein Tipp darauf öffnet wie bisher die Wetter-Ansicht. So haben Kalender, Essen und Aufgaben in der Übersicht mehr Platz'],
      ['info', 'iPad und Computer: Die geplanten Mahlzeiten in der Übersicht sind etwas kleiner, das Bild etwa so groß wie ein Tag beim Wetter'],
      ['new', 'Essen: neue Mahlzeit Frühstück. Im Kalender steht statt „Mittag“ oder „Abend“ nur noch ein Symbol vor dem Essen (🌅 Frühstück, ☀️ Mittag, 🌙 Abend) – das spart Platz'],
      ['info', 'Aufgaben: Der Zähler zeigt jetzt erledigte und alle angezeigten Aufgaben, z. B. 3/8. Am iPad und Computer steht er klein direkt neben der Überschrift'],
      ['fix', 'Kalender: „+ Essen hinzufügen“ heißt jetzt kurz „+ Essen“, und „Ganztägig“ ragt nicht mehr in die Termine'],
      ['fix', '1.61.2: Sprachsteuerung – der Kurzbefehl meldete immer „Fehler 400: Something went wrong while processing your request“. Behoben: Siri bzw. „HTTP Shortcuts“ bekommen jetzt wieder die Antwort zum Vorlesen (Server: sprache.pb.js)'],
    ],
  },
  {
    v: '1.60', date: '15.10.2026', title: 'App-Code wird aufgeteilt (Teil 18)',
    points: [
      ['info', 'Für Mitwirkende: die Einstellungen – Wohnform (Familie oder WG), Familienmitglieder, Kategorien auf den Seiten, Standardansicht, Farben, Dunkelmodus und Zurücksetzen – liegen jetzt in einer eigenen Datei (pb_public/js/einstellungen.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html und js/einstellungen.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.59', date: '15.10.2026', title: 'App-Code wird aufgeteilt (Teil 17)',
    points: [
      ['info', 'Für Mitwirkende: Einstellungen → Zuhause, Müllkalender, Google- und Apple-Kalender-Konto sowie „Kalender hinzufügen“ liegen jetzt in einer eigenen Datei (pb_public/js/kalenderkonto.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html und js/kalenderkonto.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.58', date: '15.10.2026', title: 'App-Code wird aufgeteilt (Teil 16)',
    points: [
      ['info', 'Für Mitwirkende: Finanzen – Ausgaben & Einnahmen, Haushaltsbudget, Kategorien, regelmäßige Buchungen und das Popup für Ausgaben – liegt jetzt in einer eigenen Datei (pb_public/js/finanzen.js). An der Bedienung ändert sich nichts'],
      ['info', 'Nur App-Dateien geändert (index.html und js/finanzen.js) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.57', date: '15.10.2026', title: 'Aufgaben: Erinnerungen & direkte Eingabe',
    points: [
      ['new', 'Extra-Erinnerung per Push: beim Anlegen oder Bearbeiten einer Aufgabe und bei allen Regeln, die Aufgaben automatisch anlegen (Reinigung, Mülleimer, Wartung, Gartenjahr, Fahrzeuge), gibt es einen Haken mit Uhrzeit – am Fälligkeitstag kommt dann eine Push an die Zuständigen'],
      ['new', '„Zählerstände ablesen“: Antippen der Aufgabe öffnet direkt das Eintragen, bei mehreren Zählern einer nach dem anderen. Sind alle Stände eingetragen, hakt sich die Aufgabe selbst ab – auch wenn sie unter Zuhause eingetragen werden'],
      ['new', 'Fahrzeug-Aufgaben (HU, Inspektion, Reifenwechsel, Versicherungskennzeichen, Fristen) öffnen beim Antippen direkt das passende Eintragen und haken sich nach dem Speichern selbst ab'],
      ['fix', 'Zuhause: Überfällige Wartungen in der Übersicht führen jetzt zur Eingabe bzw. zur Aufgabe mit „✓ Erledigt“ statt zum Wartungsplan; im Wartungsplan gibt es dafür einen eigenen Knopf'],
      ['fix', 'Zwei gleich benannte Wartungen (z. B. im Gartenjahr) teilten sich ihre Aufgabe – beim Bearbeiten ging dadurch u. a. die Fälligkeit durcheinander. Gleiche Namen bekommen jetzt automatisch eine Nummer, z. B. „Rasen düngen (2)“; vorhandene Doppelte werden einmalig repariert'],
      ['info', 'App- und Server-Dateien geändert – das neue Feld für die Erinnerung legt der Server beim Start selbst an'],
    ],
  },
  {
    v: '1.56', date: '15.10.2026', title: 'Neue Grafiken & Profilbild zuschneiden',
    points: [
      ['new', 'Profilbild zuschneiden: direkt nach der Fotoauswahl öffnet sich ein Kreis mit dem Ausschnitt (außen herum weiß-durchsichtig) – verschieben, mit Regler oder zwei Fingern zoomen und übernehmen. Gilt für Familienmitglieder und Haustiere; gespeichert wird genau dieser Kreis, darum sieht das Bild überall gleich aus'],
      ['new', 'Fahrzeuge: im Kopf der Fahrzeugseite fährt jetzt eine Straßenszene vorbei – Hügel in der Fahrzeugfarbe, Bäume und Laternen, Gegenverkehr und Überholer, tagsüber mit Sonne und Wolken, nachts mit Mond, Sternen und leuchtenden Laternen. Bei Fahrrad, E-Bike und E-Scooter sind auch Räder unterwegs'],
      ['fix', 'Familienmitglieder: der Fortschrittsring der Kinder und das Leuchten bei SOS und Geburtstag werden oben nicht mehr abgeschnitten'],
      ['fix', 'Konto: das Profilbild in der Kopfkarte zeigt jetzt denselben Ausschnitt wie überall sonst'],
      ['fix', 'App-Symbol: neu erstellt – im Browser-Tab und auf dem Home-Bildschirm füllt das Logo jetzt das ganze Symbol aus, ohne weißen Rand oder weiße Ecken. Auf iPhone und iPad erscheint es nach dem erneuten Hinzufügen zum Home-Bildschirm'],
      ['info', 'Nur App-Dateien geändert (index.html, js/fahrzeuge.js, js/familie.js, Symbole und Sprachdateien en/fr/es) – am Server ändert sich nichts'],
    ],
  },
  {
    v: '1.55', date: '13.10.2026', title: 'App-Code wird aufgeteilt (Teil 15)',
    points: [
      ['info', 'Für Mitwirkende: Kassen – Haushaltskasse, eigene Kasse, gemeinsame Kassen, Aufteilen & „Wer schuldet wem“, Ausgleich, Einkauf in eine Kasse buchen und der Umschalter in Finanzen und Fahrzeuge – liegt jetzt in einer eigenen Datei (pb_public/js/kassen.js). An der Bedienung ändert sich nichts'],
      ['fix', '1.55.1: Mitteilungen kommen jetzt zuverlässig in der eingestellten Sprache an – pinn. trägt die Sprache dieses Geräts im Profil nach, falls dort noch keine steht. Dadurch werden auch „Morgen ist Müllabfuhr“, Tagesübersicht, Wochenvorschau, Geburtstage und Co. in Push und Glocke übersetzt; bereits gespeicherte Müll-Hinweise in der Glocke werden ebenfalls übersetzt'],
      ['fix', '1.55.1: „Morgen ist Müllabfuhr“ öffnet die Aufgabe – im Bearbeiten-Fenster gibt es jetzt den Knopf „✓ Erledigt“ zum direkten Abhaken'],
      ['fix', '1.55.1: Haushalt – „Reinigung“ und „Aufräumen“ sind nicht mehr fest vorgegeben. Neue Familien legen ihre Kategorien beim ersten Anlegen einer Reinigung selbst an (Namen eintippen und speichern genügt). Bestehende Kategorien bleiben erhalten, nur ungenutzte Standard-Kategorien verschwinden von selbst'],
      ['info', 'Nur App-Dateien geändert (index.html und Sprachdateien en/fr/es) – am Server ändert sich nichts'],
      ['fix', '1.55.2: Geänderte Sprachdateien kommen nach einem Update jetzt sofort auf allen Geräten an – vorher nutzten Geräte noch die alte, zwischengespeicherte Datei, dadurch fehlten z. B. die Übersetzungen der Müll-Hinweise in der Glocke'],
    ],
  },
  {
    v: '1.54', date: '12.10.2026', title: 'App-Code wird aufgeteilt (Teil 14)',
    points: [
      ['info', 'Für Mitwirkende: Vorrat – Artikel mit Bestand, Einheiten (Einzahl/Mehrzahl), Filter und Suche, Abgleich mit den Einkaufslisten sowie die Fenster für Artikel, Lagerorte und Kategorien – liegt jetzt in einer eigenen Datei (pb_public/js/vorrat.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.53', date: '12.10.2026', title: 'App-Code wird aufgeteilt (Teil 13)',
    points: [
      ['info', 'Für Mitwirkende: Vorrat 2.0 – Mindesthaltbarkeit, Barcode-Scanner, „Was kann ich kochen?“, Einkauf planen und Einkauf erledigt, das Fenster „Finanzen einrichten“ und der CSV-Export – liegt jetzt in einer eigenen Datei (pb_public/js/vorrat2.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.52', date: '12.10.2026', title: 'App-Code wird aufgeteilt (Teil 12)',
    points: [
      ['info', 'Für Mitwirkende: Sparen und Taschengeld – Depots, Sparziele und ETFs mit Kursen, Import von Depot-Umsätzen aus CSV und PDF sowie Taschengeld und Guthaben der Kinder samt aller Fenster – liegen jetzt in einer eigenen Datei (pb_public/js/sparen.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.51', date: '12.10.2026', title: 'App-Code wird aufgeteilt (Teil 11)',
    points: [
      ['info', 'Für Mitwirkende: Die Verträge – Liste, Kündigungsfristen, Kündigen, Kategorien, automatische Verknüpfung mit Haus und Fahrzeugen, Dokumente und Belege sowie die Verdrahtung der Finanzen-Seite – liegen jetzt in einer eigenen Datei (pb_public/js/vertraege.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.50', date: '12.10.2026', title: 'App-Code wird aufgeteilt (Teil 10)',
    points: [
      ['info', 'Für Mitwirkende: Die Fahrzeuge – Autos, Motorräder, Wohnmobile, Anhänger, E-Scooter, E-Bikes und Fahrräder mit Liste, Bilanz, Rechnern, Verlauf, Hinweisen und automatischen Aufgaben sowie der Verknüpfung mit Dokumenten – liegen jetzt in einer eigenen Datei (pb_public/js/fahrzeuge.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.49', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 9)',
    points: [
      ['info', 'Für Mitwirkende: Das Haus – Mieten, Eigentum und Vermietung mit Übersicht, Mängeln, Kosten und Sanierung, Zählern mit Prognose, Wartungsplan sowie Garten und Pflanzen – liegt jetzt in einer eigenen Datei (pb_public/js/zuhause.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.48', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 8)',
    points: [
      ['info', 'Für Mitwirkende: Die Dokumente – Liste, Ausgang für offline gespeicherte Dokumente, Fristen, Datei- und Bildbetrachter, Anlegen und Bearbeiten, Kategorien und Sichtbarkeit – liegen jetzt in einer eigenen Datei (pb_public/js/dokumente.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.47', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 7)',
    points: [
      ['info', 'Für Mitwirkende: Das Auslesen von PDFs und Fotos – Rechnungen und Belege für Dokumente und Ausgaben, Rezepte aus PDF, Foto (Texterkennung) und mit KI – liegt jetzt in einer eigenen Datei (pb_public/js/pdflesen.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.46', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 6)',
    points: [
      ['info', 'Für Mitwirkende: Der App-Start (bootApp) – Anmeldung prüfen, Familiendaten laden, erste Ansicht öffnen und die Hintergrund-Abfragen starten – liegt jetzt in einer eigenen Datei (pb_public/js/appstart.js). An der Bedienung ändert sich nichts'],
      ['info', 'GitHub: Die Projektseite zeigt jetzt auch Screenshots vom Handy (Übersicht, Kalender, Essen, Listen, Finanzen, Kinder)'],
    ],
  },
  {
    v: '1.45', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 5)',
    points: [
      ['info', 'Für Mitwirkende: Die Pinnwand – Zettel, Listen, Fotos, Umfragen, Danke-Zettel, Countdowns, Archiv und das Verschieben der Zettel – liegt jetzt in einer eigenen Datei (pb_public/js/pinnwand.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.44', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 4b)',
    points: [
      ['info', 'Für Mitwirkende: Die Kindersicherung sichert die sechs Bearbeiten-Fenster (Aufgabe anlegen und bearbeiten, Termin, Essen, Pinnwand, Kinder-Routine) jetzt erst ab, wenn alle App-Dateien geladen sind. So bleibt sie auch dann lückenlos, wenn eines dieser Fenster später in eine eigene Datei unter pb_public/js wandert. An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.43', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 4)',
    points: [
      ['info', 'Für Mitwirkende: Die Listen – Packen, Geschenke, Wünsche, Checklisten und Ideen – sowie die globale Suche liegen jetzt in einer eigenen Datei (pb_public/js/listen.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.42', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 3)',
    points: [
      ['info', 'Für Mitwirkende: Der Bereich Familie – Notfallpässe, Ortung mit Karte, SOS, Schule & Kita, Haustiere sowie die Wetter-Ansicht mit Urlaubswetter – liegt jetzt in einer eigenen Datei (pb_public/js/familie.js). An der Bedienung ändert sich nichts'],
      ['info', 'GitHub: Die Projektseite gibt es jetzt auf Englisch, Deutsch, Spanisch und Französisch, mit Screenshots von Dashboard und iPad-Übersicht'],
    ],
  },
  {
    v: '1.41', date: '11.10.2026', title: 'App-Code wird aufgeteilt (Teil 2)',
    points: [
      ['info', 'Für Mitwirkende: Glocke, Heimweg, Einkaufs-Hinweis („Gehst du einkaufen?“) und die Läden mit Adresse liegen jetzt in einer eigenen Datei (pb_public/js/hinweise.js). An der Bedienung ändert sich nichts'],
    ],
  },
  {
    v: '1.40', date: '10.10.2026', title: 'App-Code wird aufgeteilt (Teil 1)',
    points: [
      ['info', 'Für Mitwirkende: Der Programmcode der App wird Schritt für Schritt aus der großen index.html in einzelne Dateien unter pb_public/js aufgeteilt – ohne Build-Schritt, an der Bedienung ändert sich nichts. Den Anfang macht der Ausblick (Wochenvorschau & Monatsausblick)'],
      ['info', 'Offline-Start: Der Service Worker (sw.pb.js) hält die neuen App-Dateien auf dem Gerät vor. Fehlt eine davon auf dem NAS, zeigt die Startprüfung einen klaren Hinweis statt einer leeren Seite'],
    ],
  },
  {
    v: '1.39', date: '10.10.2026', title: 'Neue Projektstruktur für Mitwirkende',
    points: [
      ['info', 'Aufgeräumtes Projekt auf GitHub: Die Dateien liegen dort jetzt genau so, wie sie auf dem NAS installiert werden (pb_hooks, pb_public, caddy). So finden sich Mitwirkende sofort zurecht – an der App selbst ändert sich nichts'],
      ['info', 'Installation & Update: pinn-setup.sh übernimmt die Ordner aus dem Release eins zu eins, ersetzte Dateien landen wie gewohnt in _alt. Der Update-Knopf erkennt das neue Paket (pinn-wartung.sh), einzelne lose Dateien werden weiterhin einsortiert'],
    ],
  },
  {
    v: '1.38', date: '10.10.2026', title: 'Zuhause, Vermietung, Garten & Sprachsteuerung',
    points: [
      ['new', 'Aus „Haus“ wird „Zuhause“ – mit eigener bewegter Szene statt Straße: Haus mit Garten, Zaun und Vögeln, Stadt mit Bahn, Taxi, Auto, Fahrrad und Flugzeug für Wohnungen, Garage mit Einfahrt. Nach Sonnenuntergang Nacht mit Mond, Sternen und Licht in den Fenstern'],
      ['new', 'Vermietung: neben Miete und Eigentum jetzt auch „Vermietet“ – Mieter mit Kontakt, Kaltmiete, Nebenkosten und Stellplatz als regelmäßige Einnahme in Finanzen, Kaution, Mietart, Kauf & Kredit. Kacheln für Mieteinnahmen, Überschuss und Brutto-Rendite, Hinweise zu Nebenkostenabrechnung und möglicher Mieterhöhung, Mieteinnahmen im Reiter Kosten'],
      ['new', 'Neue Arten: Garage / Stellplatz und Mehrfamilienhaus'],
      ['new', 'Bausteine je Zuhause: Mängel, Kosten, Zähler, Wartung, Garten & Pflanzen und Schlüssel einzeln hinzufügen oder entfernen – die Reiter passen sich an'],
      ['new', 'Garten & Pflanzen: Zimmer-, Balkon- und Gartenpflanzen mit Gieß- und Düngeplan, Rasen mähen in der Saison, „💧 Gegossen“ mit einem Tipp. Regen zählt draußen als gegossen, bei Hitze kommt das Gießen öfter, Frost-Warnung für Kübel. Gartenjahr (Obstbäume, Hecke, Laub, Winterquartier …) als Aufgaben und ein Gartenkalender: was jetzt gesät, gepflanzt und geerntet wird'],
      ['new', 'Schlüssel: welche Schlüssel es gibt, wie viele und wer sie hat'],
      ['new', 'Sprachsteuerung (Einstellungen → Sprachsteuerung): „Hey Siri, pinn“ – Sachen auf die Einkaufsliste setzen, die Liste vorlesen lassen, Aufgaben anlegen und fragen, was heute oder morgen ansteht. Mit Anleitung für den Kurzbefehl und für Android, in allen vier Sprachen'],
      ['info', 'Einkaufsliste & Vorrat: Einheiten automatisch in Einzahl oder Mehrzahl (1 Dose · 2 Dosen, Packung/Packungen, Glas/Gläser – auch „Dose(n)“ wird verstanden). Am Handy zeigt die Einkaufsliste bei Vorrats-Artikeln nur die Zahl, Gewicht und Menge (g, kg, ml, l …) bleiben stehen'],
      ['fix', 'Das Symbol im Kopf (z. B. der Schlüssel) verdeckte bei Zuhause und Fahrzeugen die erste Kachel – sitzt jetzt am Farbband'],
      ['info', 'Server: neu sprache.pb.js und pinn-sprache.js, angepasst pinn-zuhause.js (Regenmenge der letzten zwei Tage); Sprachdateien en/fr/es ergänzt'],
      ['fix', '1.38.1: Mehr Sicherheit bei der Installation – die Bibliotheken für PDF-Import und Foto-Texterkennung werden nur noch in fest eingetragenen Versionen geladen (pdf.js 4.10.38, Tesseract 5.1.1) statt „neueste 4.x/5.x“. Ihre Prüfsummen werden auf dem NAS festgehalten und bei jedem Update geprüft; verändert sich eine Datei unbemerkt, warnt das Setup (pinn-setup.sh)'],
    ],
  },
  {
    v: '1.37', date: '10.10.2026', title: 'Haustiere, 14-Tage-Wetter & Urlaubswetter',
    points: [
      ['new', 'Familie → Haustiere: eigener Reiter für Hund, Katze, Kaninchen & Co. – Steckbrief mit Foto, Rasse, Alter, Chip- und Heimtierausweis-Nummer, Tierarzt und Tiernotdienst zum Anrufen'],
      ['new', 'Heute: Fütterungszeiten zum Abhaken (wer hat wann gefüttert), Gassi-Runden mit Dauer und wer unterwegs war, Medikamente „gegeben“, Dienstplan „Wer ist dran?“ für jeden Wochentag – mit „Reihum verteilen“'],
      ['new', 'Gesundheit & Vorsorge: Impfungen, Wurmkur, Floh- & Zeckenschutz, Krallen, Zähne, Stall/Aquarium – mit Vorschlägen je Tierart, Fälligkeit und „✓ Erledigt“. Push-Erinnerung 3 Tage vorher, am Tag selbst und wöchentlich, solange überfällig; Geburtstag des Tiers mit Push'],
      ['new', 'Gewichtsverlauf als Diagramm, Futter mit Verknüpfung zum Vorrat und „Auf die Einkaufsliste“, GPS-Tracker aus der Ortung, Gassi-Wochenstatistik mit 🏆, Tagebuch der letzten Tage'],
      ['new', 'Für den Tiersitter: Steckbrief mit Futter, Gassi, Medikamenten, Eigenheiten und Telefonnummern zum Kopieren oder Teilen · Vermisst-Plakat zum Drucken · Packliste „Urlaub mit Haustier“ · Regenbogenbrücke 🌈 für verstorbene Tiere'],
      ['new', 'Haustiere auch in der Kachel „Familienmitglieder“, im Reiter „Notfall“, in der Suche und in der Wochenvorschau (fällige Vorsorge, Geburtstage). Tiere, die bisher als Familienmitglied angelegt waren, lassen sich mit einem Tipp übernehmen'],
      ['new', 'Wetter-Kachel antippen: 14 Tage Vorschau (ab Tag 8 als Tendenz markiert). Jeder Tag mit Details – gefühlte Temperatur, Wind & Böen mit Richtung, UV-Index, Sonnenstunden, Regenmenge, Sonnenauf- und -untergang, Stundenverlauf und Tipps, was man anzieht'],
      ['new', 'Urlaubswetter: Packlisten bekommen Reiseziel (Vorschläge beim Tippen) und Zeitraum – die Tageszahl rechnet sich daraus. Die Packliste zeigt das Wetter am Urlaubsort, die Wetter-Kachel die anstehende Reise, die Wetter-Ansicht einen eigenen Reiter je Urlaub mit Wassertemperatur am Meer'],
      ['new', 'Mehr als 16 Tage vorher: Erfahrungswerte (Ø derselben Tage der letzten drei Jahre), danach automatisch die echte Vorhersage. Pack-Tipps passend zum Wetter (Regenjacke, Sonnencreme, Badesachen …) mit einem Tipp auf die Liste'],
      ['new', 'Wochenvorschau: steht in der Woche ein Urlaub an, kommt das Wetter am Urlaubsort zusammengefasst dazu – Ø Temperaturen, Regentage, Sonne, Wasser und jeder Tag als Symbol'],
      ['info', 'Server: neu haustiere.pb.js und pinn-haustiere.js, angepasst zuhause.pb.js und pinn-zuhause.js (16-Tage-Vorhersage, Stundenverlauf, Urlaubswetter, Erfahrungswerte); Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.36', date: '10.10.2026', title: 'Standort teilen direkt in pinn.',
    points: [
      ['new', 'Familie → Ortung → „Mein Standort“: alles in pinn. steuern – Schalter „Dauerhaft senden“ (Dauer wählbar: 30 Min. bis 24 Std., bis ich zu Hause bin, bis ich es beende; endet von selbst), „Einmalig senden“ (genau dieser Standort, 1 Stunde sichtbar) und ein SOS-Knopf mit 3-Sekunden-Countdown'],
      ['new', 'Geht ohne weitere App und ohne Einrichtung durch einen Admin. Push an die Familie wählbar, bei SOS immer'],
      ['new', 'Live, solange pinn. offen ist: Bei „Dauerhaft senden“ und beim Heimweg schickt pinn. bei Bewegung neue Standorte (ab 50 m, höchstens etwa jede Minute) – im Stehen nichts. pinn. fragt nie von selbst nach dem Standort und sendet nichts zusätzlich, wenn „Traccar Client“ schon liefert'],
      ['info', '„Traccar Client“ nur noch einmal einrichten (Genauigkeit Mittel, Distanz 50 m, Dienst immer an) – sendet direkt an pinn., gesteuert wird in pinn. Ist „Dauerhaft senden“ aus, sieht niemand den Standort und pinn. zeichnet keinen Weg auf'],
      ['info', 'Kein Traccar-Container mehr für Handys: pinn. speichert Standorte und Spur (48 Std.) selbst. Der Container „traccar“ ist nur noch für GPS-Tracker mit SIM-Karte nötig und startet nicht mehr automatisch (COMPOSE_PROFILES=tracker in der .env)'],
      ['info', 'Server: angepasst pinn-ortung.js und ortung.pb.js (neue Routen /standort, /standort-teilen, /standort-einmal), docker-compose.yaml; Einrichtungs-Assistent ohne Traccar-Prüfung'],
    ],
  },
  {
    v: '1.35', date: '09.10.2026', title: 'Wo bist du? & mehr in der Familienkachel',
    points: [
      ['new', '„Wo bist du?“ in den Schnellaktionen einer Person (wenn sie gerade keinen Live-Standort teilt): Sie bekommt eine Push-Nachricht und antwortet mit einem Tipp – einmalig mit ihrem Standort oder kurz („Bin zu Hause“, „Bin gleich da“, „Ruf mich an“ …). Die Antwort kommt als Push zurück und zeigt Karte und Adresse. Offene Fragen erscheinen auch beim nächsten Öffnen von pinn.'],
      ['new', 'Kinder: Sternestand direkt am Bild (⭐ 12), in den Schnellaktionen dazu die Sterne von heute und wartende Wünsche zum Freigeben'],
      ['new', 'Schule & Kita in der Kachel: 📚 mit der Zahl offener Hausaufgaben (rot, wenn bis morgen fällig), ✉️ bei Elternbriefen mit Frist in den nächsten zwei Tagen. In den Schnellaktionen Hausaufgaben direkt abhaken und Elternbriefe öffnen'],
      ['new', 'Heimweg „gleich zu Hause“: Ist jemand höchstens 600 m bzw. etwa 5 Minuten entfernt, leuchtet sein Bild grün mit 🏠 „gleich da“ und pinn. zeigt einmal einen kurzen Hinweis'],
      ['info', 'Server: neu wobistdu.pb.js und pinn-wobistdu.js; Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.34', date: '09.10.2026', title: 'Familienmitglieder zum Antippen & Geburtstage',
    points: [
      ['new', 'Kachel „Familienmitglieder“ zeigt live, was los ist: roter blinkender Punkt bei Live-Standort (verschwindet von selbst, wenn der Standort weg ist), Symbol des Orts (🏠, 🏫 …), 🎂 und goldener Ring am Geburtstag, 🎁 eine Woche vorher, 🚶 mit Entfernung beim Heimweg, roter Ring bei SOS, 🪫 bei fast leerem Akku und bei Kindern ein Fortschrittsring der Kinder-Aufgaben'],
      ['new', 'Tipp auf eine Person öffnet Schnellaktionen: Status und Standort, Termine und Aufgaben von heute, Anrufen, Nachricht, Karte, Heimweg, Aufgabe geben, Zettel oder Danke an die Pinnwand, Profil und Notfallpass. Am eigenen Bild: Standort teilen und „Ich bin unterwegs“. Kinder: Tipp = Kinderseite, gedrückt halten = Schnellaktionen'],
      ['new', 'Geburtstag: Das Geburtstagskind bekommt beim ersten Öffnen am Tag eine Happy-Birthday-Animation (auf allen Geräten nur einmal, Kinder auch auf ihrer Kinderseite). Alle anderen bekommen morgens zur Tagesübersicht eine Push-Nachricht – mit „Gratulieren“ als Zettel an die Pinnwand'],
      ['info', 'Server: neu familie-geburtstag.pb.js und pinn-familie-geburtstag.js (Geburtsdatum aus dem Notfallpass); Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.33', date: '09.10.2026', title: 'Einkaufen in der Nähe',
    points: [
      ['new', 'Im Laden angekommen: Steht auf der Liste des Ladens etwas, kommt die Push-Nachricht „Du bist bei … – gehst du einkaufen?“ mit Link zur Liste – auch ohne geplanten Einkauf. Mehrere Läden in der Nähe kommen in einer gemeinsamen Nachricht'],
      ['new', 'Einkaufs-Hinweis oben (wie beim Heimweg), solange du im Umkreis eines Ladens bist: Antippen öffnet die Liste. Bei zwei Läden teilt sich der Hinweis und zeigt beide, ab drei geht es zur Seite „Listen“. Wer früher am Tag dort war, sieht nichts mehr; × blendet ihn für diesen Besuch aus'],
      ['info', 'Kalender: Ferien, Müllabfuhr und Schule & Kita stehen an jedem Tag ganz oben – in Tag, Woche, Monat und Liste'],
      ['fix', 'Familie → Ortung: Karte verschieben oder zoomen beendet Verfolgen und Spur nicht mehr und springt nicht zur Person zurück – der Knopf ◎ holt sie wieder in die Mitte'],
      ['info', 'Server: angepasst pinn-ortung.js (offene Artikel je Liste, Push in der Sprache des Profils, Läden in der Nähe für den Hinweis)'],
    ],
  },
  {
    v: '1.32', date: '09.10.2026', title: 'Wochenvorschau & Monatsausblick',
    points: [
      ['new', 'Wochenvorschau: jeden Sonntag ab 18 Uhr kommt für jedes Profil einmal ein Hinweis oben und eine Push-Nachricht. Antippen öffnet eine Seite mit allem Wichtigen der Familie für die kommende Woche – Tag für Tag Termine, Aufgaben, Haushalt (auch wer dran ist), Müllabfuhr, Essen, Geburtstage, Feiertage, Schule & Kita und Abbuchungen, dazu Wetter, Ferien, Kündigungsfristen, ablaufender Vorrat und Überfälliges'],
      ['new', 'Kurzer Rückblick auf die letzte Woche: Termine, gekochte Essen, Ausgaben und erledigte Haushaltsaufgaben (mit den Fleißigsten)'],
      ['new', 'Monatsausblick Finanzen am letzten Tag des Monats ab 18 Uhr – je Kasse kurz, wie der Monat gelaufen ist (Einnahmen, Ausgaben, Saldo, Budget, größte Posten), und ausführlich der nächste: geplante Einnahmen, feste Ausgaben, Sparraten, was frei bleibt, Vergleich zum Vormonat, seltene Posten wie Kfz-Steuer und Kündigungsfristen. Nicht für Gäste und Kinder mit Kindersicherung'],
      ['new', 'Einstellungen → Ausblick: beide Seiten jederzeit wieder öffnen, Push je Profil an- und ausschalten. Angesehen bzw. weggeklickt ist der Hinweis auf allen Geräten weg'],
      ['info', 'Server: neu ausblick.pb.js und pinn-ausblick.js (Push in der Sprache des Profils, Merker in pb_data/pinn_ausblick.json); Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.31', date: '09.10.2026', title: 'Müllabfuhr, geplante Ausgaben & Fixkosten',
    points: [
      ['new', 'Müllkalender und Mülleimer sind verknüpft: Steht morgen eine Abholung im Müllkalender, gibt es heute die Aufgabe „… rausbringen“ für den passenden Mülleimer. Nach der Abholung (Abholtag ab 12 Uhr) wird sie automatisch abgehakt und wandert nach unten'],
      ['new', 'Erinnerung am Vortag der Müllabfuhr mit eigener Uhrzeit (Einstellungen → Benachrichtigungen): welche Tonnen und wer dran ist – Kinder bekommen sie nur, wenn sie selbst dran sind'],
      ['new', 'Finanzen: regelmäßige Buchungen ohne Ende werden mindestens zwei Jahre im Voraus als „geplant“ angezeigt – in künftigen Monaten und Jahren und als „noch geplant“ im laufenden Zeitraum. Sie zählen nicht als ausgegeben'],
      ['new', 'Verträge: Miete, Nebenkosten und Heizkosten aus „Haus“ hängen an einem Mietvertrag (Wohnen), Kredit, Gebäudeversicherung und Hausgeld an eigenen Verträgen. Kfz-Steuer, Grundsteuer, Rundfunkbeitrag & Co. landen in der neuen Kategorie „Steuern & Abgaben“ als laufende Fixkosten – ohne Kündigen'],
      ['new', 'Übersicht-Kachel „Familienmitglieder“: alle Avatare nebeneinander, ein Tipp aufs Kind öffnet die Kinderseite (statt übers Bild in der Familienleiste)'],
      ['fix', 'Barcode-Scanner: nur der Rand um den Rahmen ist abgedunkelt, Piepton beim Treffer, der Bildschirm bleibt beim Scannen an · Einstellungen: es bleibt immer nur ein Abschnitt aufgeklappt · Kinderseite ohne Sonnenauf- und -untergang'],
      ['info', 'Server: angepasst pinn-aufgaben.js, pinn-muell.js, pinn-push.js und pinn-pushtext.js; Sprachdateien en/fr/es ergänzt'],
      ['fix', '1.31.2: Profilbild-Upload bringt die App nicht mehr offline – Fotos werden vor dem Speichern verkleinert, zu große Bilder älterer Stände automatisch repariert · Kalender-Liste: Termine aller aktiven Kalender stehen gemeinsam nach Uhrzeit sortiert statt nacheinander je Kalender · Scanner: der dunkle Schleier über dem ganzen Kamerabild ist weg (das Hinweisfeld war unsichtbar, aber immer eingeblendet) · Einstellungen: der geöffnete Abschnitt rutscht jetzt auch an iPad und Computer an den oberen Rand · Schriftzug „Familie“ vor den Personen-Filtern in Kalender und Aufgaben entfernt'],
      ['fix', '1.31.1: Scanner ohne dunklen Schleier über dem Kamerabild am iPhone, Taschenlampe gut sichtbar und mit Rückmeldung, wenn das Gerät sie nicht freigibt · Einstellungen am Handy: der geöffnete Abschnitt rutscht mit der Überschrift an den oberen Rand · Finanzen: Zeitraum-Leiste sauber ausgerichtet (am Handy ‹ Zeitraum › über die volle Breite)'],
    ],
  },
  {
    v: '1.30', date: '09.10.2026', title: 'Vorrat 2.0',
    points: [
      ['new', 'Mindesthaltbarkeit je Vorrats-Artikel: Plakette „läuft morgen ab“, Filter „⏳ Läuft ab“, Sortierung „MHD“ und ein Hinweis oben auf der Vorrat-Seite. Morgens kommt eine Push-Nachricht – einmal vorher (Tage im Regler-Symbol einstellbar) und einmal am Tag selbst; abschaltbar unter Einstellungen → Benachrichtigungen'],
      ['new', 'Barcode-Scan mit der Kamera (📷 auf der Vorrat-Seite) zum Einräumen und Verbrauchen – für Lebensmittel, Drogerie, Haushalts- und Putzmittel und Tierfutter. Produktnamen holt der NAS aus Open Food / Beauty / Products / Pet Food Facts; Unbekanntes benennst du einmal, pinn. merkt sich den Barcode für die ganze Familie. Auch einem vorhandenen Artikel zuordnen, Nummer eintippen und Taschenlampe (Android) gehen'],
      ['new', '„🍳 Was kann ich kochen?“ (Vorrat und Rezepte): gleicht die eigenen Rezepte mit dem Vorrat ab – „Alles da“ und „Fast alles da“, Rezepte mit Ablaufendem zuerst, Mengen werden verglichen. Fehlendes mit einem Tipp auf eine Einkaufsliste, Rezept direkt einplanen'],
      ['fix', '1.30.1: Gescannte Produkte landen in der richtigen Kategorie – Cornflakes, Nudeln & Co. wurden wegen des Oberbegriffs „Pflanzliche Lebensmittel und Getränke“ als Getränke eingestuft. Server: angepasst pinn-vorrat.js'],
      ['info', 'Die Scan-Erkennung steckt direkt in pinn. (kein fremder Code) und die Kamera geht nach 90 Sekunden ohne Treffer und im Hintergrund aus. Server: neu vorrat.pb.js und pinn-vorrat.js, angepasst pinn-push.js und pinn-pushtext.js; Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.29', date: '09.10.2026', title: 'Schule & Kita',
    points: [
      ['new', 'Familie neu aufgebaut mit den Reitern Übersicht, Schule & Kita, Ortung und Notfall. Ein Tipp auf eine Person öffnet jetzt ihr Profil (Standort, Schule bzw. Kita, Notfallpass als Kachel) statt direkt den Notfallpass – aus dem SOS-Popup und dem Reiter „Notfall“ geht der Notfallpass weiterhin sofort auf'],
      ['new', 'Schule & Kita je Kind: Einrichtung, Klasse oder Gruppe, Lehrkraft bzw. Erzieher:in mit Anruf- und Mail-Knopf; Übersicht für heute und morgen'],
      ['new', 'Stundenplan als Raster mit eigenen Stundenzeiten, farbigen Fächern, Räumen und Doppelstunden – oder einfach fotografieren, die KI trägt ihn ein. Für die Kita Betreuungszeiten; für beide, wer an welchem Tag bringt und abholt'],
      ['new', 'Hausaufgaben mit Fach und Frist (automatisch die nächste Stunde des Fachs) – auch auf der Kinderseite zum Abhaken'],
      ['new', 'Elternbriefe mit Frist („unterschreiben bis Freitag“), Betrag und Notiz – auf Wunsch als Aufgabe mit Erinnerung für die Eltern; abgehakt ist abgehakt, in beide Richtungen. Brief fotografieren oder als PDF wählen: die KI liest Titel, Frist, Betrag und enthaltene Schließtage aus'],
      ['new', 'Schließtage (auch mehrtägig) und offene Brief-Fristen erscheinen direkt im Kalender in der Farbe des Kindes'],
      ['info', 'Standorte werden nur noch auf „Übersicht“, „Ortung“ und im Profil laufend abgefragt – das schont Akku und Server. Server: angepasst pinn-ki.js und ki.pb.js (Stundenplan und Elternbrief vom Foto); Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.28', date: '08.10.2026', title: 'Haus',
    points: [
      ['new', 'Neuer Menüpunkt „🏡 Haus“ (unter Fahrzeuge) für Mieter und Eigentümer: Miet- bzw. Kaufvertrag, eingezogen am, Vermieter oder Hausverwaltung, Kaution, Kündigungsfrist, Kaufnebenkosten und Kredit mit Restschuld, Zinsen und Ende der Zinsbindung'],
      ['new', 'Fixkosten (Kaltmiete, Nebenkosten, Hausgeld, Kreditrate, Grundsteuer, Abgaben, Gebäudeversicherung) werden als regelmäßige Buchungen in Finanzen angelegt; Strom, Gas, Internet und Versicherungen aus „Verträge“ lassen sich zuordnen'],
      ['new', 'Mängel mit Fotos, Status, Frist und „bei Einzug vorhanden“ – dazu eine fertige Mängelanzeige zum Kopieren, Teilen oder als E-Mail an den Vermieter'],
      ['new', 'Kosten je Jahr nach Bereichen, Rechnungen für Möbel, Böden, Material und Handwerker (auf Wunsch gleich als Ausgabe gebucht, Beleg unter „Dokumente“ mit Gewährleistung), Nebenkostenabrechnung mit Nachzahlung/Guthaben, Lohnkosten für die Steuer (§ 35a) und ein Sanierungs- bzw. Renovierungsplan mit Budget, Förderung und Ist-Kosten'],
      ['new', 'Zähler für Strom, Gas, Wasser, Wärme, Wärmepumpe und PV: Stand von Hand oder per Foto – die KI liest ab. Prognose über das Jahr (Heizung im Winter, PV im Sommer) mit erwarteter Nachzahlung oder Guthaben und passendem Abschlag'],
      ['new', 'Wartungsplan mit Vorlagen (Rauchmelder testen, Heizung entlüften, Filter wechseln, Dachrinne reinigen, FI-Schalter, Zählerstände …): wird automatisch als Haushalts-Aufgabe angelegt, auf Wunsch reihum, bleibt stehen bis erledigt und zählt ab dem Erledigt-Tag weiter. Übersicht auch auf der Haushalt-Seite'],
      ['info', 'Dokumente aus „Dokumente“ lassen sich mit dem Zuhause, einzelnen Rechnungen und Mängeln verknüpfen; Haus ist wie Finanzen für Gäste und Kindersicherung gesperrt und hängt an der gewählten Kasse'],
      ['info', 'Server: angepasst pinn-aufgaben.js (Wartungsplan), pinn-ki.js und ki.pb.js (Zählerstand vom Foto); Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.27', date: '08.10.2026', title: 'Datenexport',
    points: [
      ['new', 'Einstellungen → System → Daten: „📦 Familie exportieren“ (bzw. „WG exportieren“) – alle Daten als ZIP-Datei mit Dokumenten, Belegen, Rezept- und Pinnwand-Bildern. Vorher zeigt pinn., was enthalten ist und wie groß das ZIP wird; am iPhone über „Teilen → In Dateien sichern“, am Computer direkt in den Download-Ordner'],
      ['new', 'Hauptadmin → Familien: „📦 Export“ je Familie – vollständig inklusive privater Kassen und „Nur für mich“-Kalender, z. B. für den Umzug auf ein anderes NAS'],
      ['info', 'Familien-Admins exportieren nur, was sie auch in der App sehen: Kassen ohne sie als Mitglied und private Kalender anderer bleiben draußen. Nie im Export: Passwörter, PINs, Zugangsdaten zu iCloud, Google und Home Assistant, angemeldete Geräte und Push-Abos'],
      ['info', 'Das ZIP entsteht im Browser – auf dem NAS bleiben keine Zwischendateien. Aufbau: pinn-export.json (Beschreibung), daten/ (JSON je Sammlung), dateien/ (Dokumente und Bilder), dazu eine LIESMICH-Datei'],
      ['info', 'Server: neu export.pb.js und pinn-export.js, neu pb_public/datenexport.js; pinn-setup.sh sortiert datenexport.js ein'],
      ['fix', '1.27.1: Glocke vollständig übersetzt (Englisch, Französisch, Spanisch) – Sätze wie „… hat … angelegt“, Heimwege, „automatisch abgehakt“, Wer schuldet wem, Uhrzeiten und Termin-Daten erscheinen jetzt in der gewählten Sprache; frei eingegebene Namen und Titel bleiben unverändert. Push-Mitteilungen übersetzen jetzt auch mehrere Läden und Ersatznamen wie „Zettel“ oder „Dokument“ (pinn-pushtext.js, Sprachdateien en/fr/es)'],
      ['fix', '1.27.2: Nach Updates erscheinen Geräte nicht mehr doppelt (Geräteverwaltung und Familien-Dashboard erkennen Geräte am Geräte-Cookie bzw. an den Gerätemerkmalen statt an der Netzwerk-Adresse); der Service Worker lädt nur noch die selbst gehosteten Dateien aus /vendor/'],
    ],
  },
  {
    v: '1.26', date: '08.10.2026', title: 'Sterne & faire Haushaltsverteilung',
    points: [
      ['new', 'Kinderseite: Sterne für jede erledigte Aufgabe (je Aufgabe 1–3 ⭐, auf Wunsch Extra-Sterne für „Alles geschafft“). Ein Tipp auf den Sterne-Zähler öffnet die Belohnungen'],
      ['new', 'Sterne eintauschen gegen Taschengeld, Medienzeit oder Wünsche – festgelegt in den Einstellungen des Kindes unter „Belohnungen bearbeiten“. Die Eltern bekommen eine Benachrichtigung und bestätigen auf der Kinderseite oder unter Finanzen → Taschengeld; Taschengeld-Belohnungen landen im Guthaben und als Ausgabe unter „Kinder“, bei „Ablehnen“ gibt es die Sterne zurück'],
      ['new', 'Finanzen → Taschengeld: Sterne-Stand je Kind, offene Wünsche mit OK/Ablehnen und „+ Sterne“ für Extra-Lob oder Korrekturen'],
      ['new', 'Haushalt: Reinigungen und Mülleimer mit mehreren Zuständigen lassen sich „🔄 Reihum“ verteilen – der Reihe nach oder fair (wer zuletzt am wenigsten gemacht hat). Wer eine Aufgabe verpasst, bleibt dran'],
      ['new', 'Haushalt: Karte „⚖️ Wer macht wie viel?“ mit erledigten und verpassten Aufgaben je Person (30 Tage, 90 Tage, 1 Jahr) und wer bei den Reihum-Aufgaben gerade dran ist und danach'],
      ['new', 'Hauptadmin: einzelnen Familien-Admins das Recht für Updates und Wiederherstellung geben („🛟 darf Updates & Wiederherstellung“)'],
      ['fix', 'Verlauf-Diagramme unter Finanzen (Ausgaben und Sparen) springen nicht mehr; Sicherungen & Updates, Geräte und Fehlerprotokoll öffnen sich beim Hauptadmin wieder sichtbar'],
      ['info', 'Server: angepasst aufgaben.pb.js, pinn-aufgaben.js (neue Sammlung „haushalt_verlauf“), system.pb.js, pinn-system.js und benutzer.pb.js; Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.25', date: '08.10.2026', title: 'Geräte & Fehlerprotokoll',
    points: [
      ['new', 'Konto → „Angemeldete Geräte“: alle Geräte, auf denen dein Profil angemeldet ist – mit Name (z. B. „iPhone · App“), zuletzt aktiv, seit wann und ob Push ankommt. Jedes Gerät lässt sich einzeln abmelden, oder alle anderen auf einmal'],
      ['new', 'Ein abgemeldetes Gerät verliert sofort den Zugriff, bekommt keine Benachrichtigungen mehr und löscht beim nächsten Öffnen die pinn.-Daten auf dem Gerät – praktisch, wenn ein Handy verloren geht'],
      ['new', 'Admins: Profile verwalten → „📱 Geräte & Anmeldung“ zeigt die Geräte jedes Profils mit „Überall abmelden“; die Profilliste zeigt Geräteanzahl und gesperrte Profile. Der Hauptadmin hat 📱 bei jedem Profil und „📱 Meine Geräte“'],
      ['new', 'Mehr Schutz bei der Anmeldung: Fehlversuche zählen jetzt auch je Netzwerk-Adresse – auch für unbekannte Familien und Profile (ab 20 in 30 Minuten kurz gesperrt). Wird ein Profil wegen falscher Passwörter gesperrt, bekommen die Admins eine Push-Nachricht und können die Sperre aufheben'],
      ['new', 'Fehlerprotokoll für Admins (Einstellungen → System, als Hauptadmin „🧾 Fehlerprotokoll“): Fehler von Kalender-Sync, Push, Müllkalender und Anmeldung erscheinen in der App statt nur im Docker-Log – gleiche Meldungen zusammengefasst mit Zähler, „wieder ok“, sobald es wieder klappt, Filter, Details zum Kopieren; neue Fehler zeigen eine rote Zahl'],
      ['info', 'Passwort ändern bzw. ein Zurücksetzen durch einen Admin meldet alle anderen Geräte des Profils ab – samt Push'],
      ['info', 'Server: neu sitzungen.pb.js, pinn-sitzungen.js, protokoll.pb.js und pinn-protokoll.js; angepasst benutzer.pb.js, push.pb.js, muell.pb.js, kalender.pb.js, cron_calendar.pb.js, calendar-sync.js, pinn-kalender.js, pinn-push.js, pinn-pushtext.js und pinn-muell.js; Sprachdateien en/fr/es ergänzt. Bisherige Anmeldungen bleiben gültig und erscheinen beim nächsten Öffnen der App in der Geräteliste'],
    ],
  },
  {
    v: '1.24', date: '07.10.2026', title: 'Sicherungen & Updates per Knopf',
    points: [
      ['new', 'Automatische Sicherung jede Nacht um 03:30 Uhr auf dem NAS – rotierend: alle Sicherungen der letzten 7 Tage, danach 4 Wochen lang eine pro Woche; vor jedem Update und jeder Wiederherstellung zusätzlich automatisch'],
      ['new', 'Einstellungen → System → „Sicherungen & Wiederherstellung“ (als Hauptadmin „🛟 Sicherungen & Updates“): alle Sicherungen mit Datum und Größe, „Jetzt sichern“ und Wiederherstellen per Knopf – nur die Daten oder alles. Der jetzige Stand wird vorher gesichert; startet pinn. mit der Sicherung nicht, kommt der alte Stand von selbst zurück'],
      ['new', 'Updates per Knopf: pinn. sucht auf GitHub nach neuen Versionen, zeigt die Release-Notizen und spielt das Update samt Sicherung ein – ganz ohne SSH. Eine neue Version erscheint als Hinweis unter Einstellungen → System'],
      ['info', 'Wiederherstellen und Updates betreffen den ganzen Server: das darf der Hauptadmin, bei nur einer Familie auch deren Admins. Der Fortschritt bleibt sichtbar, während pinn. neu startet'],
      ['info', 'Server: neuer Container „wartung“ (ersetzt „backup“, Skript pinn-wartung.sh), neu system.pb.js und pinn-system.js; docker-compose.yaml (Ordner wartung), pinn-setup.sh (lädt neue Hooks mit einem Neustart) und pinn-pocketbase-update.sh angepasst – einmalig sudo sh pinn-setup.sh ausführen'],
    ],
  },
  {
    v: '1.23', date: '07.10.2026', title: 'Einkaufsliste neu sortiert',
    points: [
      ['new', 'Einkaufsliste nach Kategorien (Obst & Gemüse, Milch & Käse, Tiefkühl …): Artikel werden automatisch zugeordnet, eine falsch erkannte Kategorie lässt sich im Artikel-Popup ändern und wird fürs nächste Mal gemerkt'],
      ['new', 'Einstellungen → Einkauf: Reihenfolge der Kategorien mit ▲/▼ festlegen – z. B. so, wie man durch den Laden geht'],
      ['new', 'Plus/Minus direkt neben der Menge jedes Artikels; Antippen streicht den Artikel durch und schiebt ihn nach unten zu „Abgehakt“'],
      ['info', 'Einkaufslisten im Stil der übrigen Listen: größere Zeilen wie Knöpfe, Karten statt Kassenzettel'],
      ['new', 'Finanzen: bei einer bestehenden einmaligen Ausgabe lässt sich nachträglich eine Wiederholung einrichten – die Buchung bleibt die erste, danach wird regelmäßig weitergebucht'],
      ['fix', 'Beim Drehen des Handys bleibt die geöffnete Liste offen; das „+“ zum Hinzufügen von Familienmitgliedern im Kalender ist entfallen (Mitglieder legt man unter Einstellungen an)'],
    ],
  },
  {
    v: '1.22', date: '07.10.2026', title: 'Push für Android',
    points: [
      ['new', 'Push-Benachrichtigungen auf Android-Handys (Chrome, Samsung Internet, Edge, Firefox): wie am iPhone unter Einstellungen → Benachrichtigungen „Auf diesem Gerät aktivieren“ – mit allen Erinnerungen, Pinnwand, SOS und Glocke'],
      ['new', 'pinn. lässt sich auf Android als App installieren („📲 pinn. als App installieren“ bzw. Chrome-Menü ⋮) – mit eigenen App-Symbolen und einfarbigem Symbol in der Statusleiste'],
      ['info', 'Weckrufe an Android gehen mit hoher Priorität raus, damit Erinnerungen auch im Energiesparmodus pünktlich kommen; Meldungen mit gleichem Thema melden sich erneut statt still ersetzt zu werden; Android-spezifische Hinweise bei blockierten Mitteilungen, In-App-Browsern und Akku-Einschränkungen'],
      ['fix', 'pinn-setup.sh nimmt jetzt auch den Ordner aus der Release-ZIP (z. B. pinn-1.22.1) an und lässt sich direkt aus dem entpackten Ordner starten (sudo sh pinn-*/pinn-setup.sh) – vorher fehlte das Skript bei einer Neuinstallation im Projektordner'],
      ['fix', 'Neue Familien starten ohne Beispiel-Mitglieder: Jedes vom Hauptadmin angelegte Profil (auch der Familien-Admin) erscheint sofort als Familienmitglied mit seinem Namen und ist verknüpft; gelöschte Profile verschwinden mit ihrem Mitglied, bereits angelegte Familien werden automatisch repariert (auch die weiteren Profile, nicht nur der Familien-Admin); neue Mitglieder starten mit den Standard-Einstellungen, jeder bearbeitet sich selbst, der Admin alle, Kinder nur der Admin'],
    ],
  },
  {
    v: '1.21', date: '07.10.2026', title: 'pinn. auf GitHub',
    points: [
      ['new', 'Einstellungen → GitHub: Link zur Projektseite, Fehler melden oder Ideen vorschlagen und ein dezenter, freiwilliger Unterstützen-Bereich (Ko-fi, Buy Me a Coffee) – für Kinderprofile ausgeblendet'],
      ['info', 'Veröffentlicht als Open Source (MIT-Lizenz) unter github.com/pinn-shost/pinn: README, Lizenz und Installationsanleitung; pinn-setup.sh nimmt jetzt auch den entpackten GitHub-Ordner (pinn-main) an und lädt bei einer Neuinstallation fehlende Bibliotheken für PDF-Import und Foto-Texterkennung selbst nach'],
      ['info', 'docker-compose.yaml mit neutralen Vorgaben (keine festen IP-Adressen und keine DuckDNS-Subdomain mehr) – alles kommt aus dem Einrichtungs-Assistenten'],
    ],
  },
  {
    v: '1.20', date: '06.10.2026', title: 'Einrichtungs-Assistent',
    points: [
      ['new', 'Einrichtungs-Assistent für den Hauptadmin in Deutsch, Englisch, Französisch und Spanisch (Sprachwahl gleich zu Beginn): Heimnetz, DuckDNS mit HTTPS, DNS-Rebind-Ausnahme, unterwegs per WireGuard (FRITZ!Box) oder Tailscale, Google, KI, Ortung, Home Assistant und Apps – jeder Schritt mit Schritt-für-Schritt-Anleitung und „Prüfen“'],
      ['new', 'Startet nach der ersten Anmeldung als Hauptadmin von selbst und ist später unter Hauptadmin → ⚙︎ Einrichtung erreichbar; bei einer neuen Installation zeigt die Anmeldemaske den Weg dorthin'],
      ['new', 'Zugangsdaten landen im Ordner konfig auf dem NAS (nur für root lesbar) – die .env muss nicht mehr von Hand bearbeitet werden. pinn. übernimmt sie mit einem kurzen Neustart, Caddy, DuckDNS, der Home-Assistant-Umweg und Tailscale stellen sich von selbst um'],
      ['new', 'Skript pinn-setup.sh: sortiert alle heruntergeladenen Dateien an die richtige Stelle, legt fehlende Ordner an und startet pinn. – für die Erstinstallation und jedes Update'],
      ['info', 'Server: neu einrichtung.pb.js und pinn-einrichtung.js; docker-compose.yaml (Ordner konfig, Port 8090 im Heimnetz, optionaler Tailscale-Container, Backup inkl. konfig), Caddyfile und env.txt angepasst'],
    ],
  },
  {
    v: '1.19', date: '06.10.2026', title: 'WG überall',
    points: [
      ['new', 'Push-Nachrichten vom Server kommen in der Sprache des Profils (Deutsch, Englisch, Französisch, Spanisch) und passend zur Wohnform – z. B. „Deine WG wurde alarmiert“ beim SOS; gilt für Handy und Glocke'],
      ['new', 'Hauptadmin: beim Anlegen Familie oder WG wählbar, die Liste zeigt die Wohnform jeder Familie'],
      ['new', 'Anmeldung: nach Eingabe des Namens zeigt Schritt 2 „WG“ statt „Familie“, wenn es eine WG ist'],
      ['new', 'In einer WG sind Kindersicherung, Kinderseite, Taschengeld, Junior-Depots und die Kinder-Benachrichtigungen ausgeblendet – schon Eingerichtetes bleibt sichtbar und bearbeitbar'],
      ['info', 'Server: neue Datei pinn-pushtext.js (Übersetzungen der Push-Texte), angepasst pinn-push.js, push.pb.js, sw.pb.js und benutzer.pb.js; Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.18', date: '06.10.2026', title: 'Familie oder WG',
    points: [
      ['new', 'Wohnform wählbar (Einstellungen → Familienmitglieder): Familie oder WG – gilt für alle Profile und Geräte'],
      ['new', 'Als WG passt pinn. alle Texte an: aus der Familie wird die WG, aus Familienmitgliedern werden Mitbewohner, Familienkalender heißt WG-Kalender usw. – in allen Sprachen (flatshare/flatmates, colocation/colocataires, piso compartido/compañeros de piso)'],
      ['info', 'Die Daten bleiben gleich; beim Umstellen lädt pinn. einmal neu. Anmeldung, Hauptadmin und Versions-Log bleiben unverändert; in einer WG wird der Name nicht als Nachname an die Mitglieder gehängt'],
    ],
  },
  {
    v: '1.17', date: '06.10.2026', title: 'Sprache & Region',
    points: [
      ['new', 'Einstellungen → Sprache & Region: neben der Sprache jetzt Land, Währung und Zahlenformat – je Profil auf allen Geräten'],
      ['new', 'Alle gängigen Währungen; Beträge erscheinen wie im Land üblich – Währungszeichen davor oder dahinter, Komma oder Punkt (z. B. 1.234,56 €, $1,234.56, CHF 1’234.56). Eingaben verstehen Komma und Punkt, gerechnet wird weiter genau wie bisher'],
      ['new', 'Notrufnummern je Land (Polizei, Rettung, Feuerwehr) – im Notfallpass, im SOS-Popup, bei „Ich bin unterwegs“ und im SOS-Push'],
      ['info', 'Server: pinn-ortung.js (Notrufnummern im SOS-Push je Empfänger) und pinn-finanzen.js (Betrag im Ausgleich-Push in der Währung des Empfängers); Sprachdateien en/fr/es ergänzt'],
    ],
  },
  {
    v: '1.16', date: '06.10.2026', title: 'Français & Español',
    points: [
      ['new', 'Neue Sprachen Französisch und Spanisch (Einstellungen → Sprache), je eine eigene kleine Datei unter pb_public/lang/'],
      ['new', 'Übersetzung deutlich vollständiger: Haushalt und Kategorien, Listen und Unterlisten, Saugroboter (Saugen/Wischen, Dropdowns), Notfallpass, Live-Standort mit Verfolgen und Spur, Rezepte („Planen“), Vorrat, Finanzen, Kassen, Verträge, Dokumente und die automatischen Fahrzeug-Aufgaben (z. B. Winterreifen aufziehen)'],
      ['info', 'Texte mit Symbolen davor („🧹 Reinigung“) und zusammengesetzte Texte („… · …“) werden jetzt Teil für Teil übersetzt; Gruppen in Dropdowns ebenfalls'],
      ['info', 'Kategorie-Namen in den Einstellungen erscheinen übersetzt – gespeichert wird nur, was jemand selbst ändert'],
      ['fix', 'Bei Fahrzeugen hieß „Laden“ im Englischen „Shop“ statt „Charging“; neue Saugroboter-Aktionen bekommen ihren Namen in der gewählten Sprache'],
    ],
  },
  {
    v: '1.15', date: '06.10.2026', title: 'Sprachen: English',
    points: [
      ['new', 'pinn. spricht Englisch: Einstellungen → Sprache, Auswahl per Dropdown mit Flagge, Übernahme mit „Speichern“ – gilt pro Profil auf allen Geräten'],
      ['new', 'Englisch ist der Standard; ist das Gerät auf Deutsch gestellt, startet pinn. auf Deutsch, bis im Profil etwas anderes gespeichert ist'],
      ['info', 'Jede Sprache ist eine eigene kleine Datei (pb_public/lang/en.js) und wird nur geladen, wenn sie gewählt ist – Deutsch lädt nichts nach; weitere Sprachen: Datei ergänzen und eine Zeile in PINN_LANGUAGES'],
      ['info', 'Server: sw.pb.js hält die Sprachdatei für den Offline-Start vor; der Versions-Log bleibt deutsch'],
    ],
  },
  {
    v: '1.14', date: '06.10.2026', title: 'Glocke: alles im Blick',
    points: [
      ['new', 'Jede Push-Nachricht steht jetzt auch unter der 🔔 Glocke („Für dich“) – auch wenn sie auf dem Gerät nicht ankam. Terminerinnerungen und Tagesübersicht verschwinden dort wieder, wenn sie vorbei sind'],
      ['new', 'Die Glocke meldet viel mehr: abgehakte und entfernte Artikel, umbenannte und gelöschte Listen, erledigte Aufgaben, neue Vorrats-Artikel, Pinnwand-Zettel und Antworten, neue Familienmitglieder und geänderte Notfallpässe'],
      ['new', 'Finanzen in der Glocke: wer wo eingekauft und wie viel ausgegeben hat, Tanken & Co. aus „Fahrzeuge“, Ausgleiche, neue Verträge und Fahrzeuge – bei geteilten Kassen direkt darunter, wer wem noch etwas schuldet. Sieht nur, wer zur Kasse gehört'],
      ['new', 'Neue Dokumente erscheinen bei allen, die das Dokument sehen dürfen'],
      ['new', 'Alles ist verlinkt: Antippen öffnet genau die Aufgabe, den Termin, die Liste, das Rezept, die Buchung, den Vertrag, das Fahrzeug, das Dokument, den Zettel oder das Familienmitglied; Neuerungen öffnen das Versions-Log'],
      ['info', 'Push-Nachrichten führen jetzt direkt zur passenden Stelle – auch wenn pinn. schon offen ist; Doppeltes (persönliche Nachricht und Familien-Hinweis zur selben Sache) erscheint nur einmal'],
      ['info', 'Server: hinweise.pb.js, pinn-hinweise.js, pinn-push.js, pinn-finanzen.js, pinn-kassen.js, aufgaben.pb.js und sw.pb.js – die Sammlung „hinweise“ ergänzt ihre neuen Felder selbst'],
    ],
  },
  {
    v: '1.13', date: '06.10.2026', title: 'Sicherheit & Datenschutz',
    points: [
      ['new', 'Anmeldung gegen Durchprobieren geschützt: nach 5 falschen Passwörtern ist das Profil kurz gesperrt (30 Sekunden, bei weiteren Fehlversuchen länger, höchstens 15 Minuten)'],
      ['info', 'DuckDNS-Token steht nicht mehr in der docker-compose.yaml, sondern nur noch in der .env (DUCKDNS_TOKEN)'],
      ['info', 'Traccar-Weboberfläche und OsmAnd-Port sind nur noch auf dem NAS selbst erreichbar; Positionen kommen weiter über pinn.'],
      ['info', 'Backups (enthalten .env und Schlüssel) sind nur noch für root lesbar'],
      ['fix', 'Persönliche Beispieldaten (Namen, Domain) aus Platzhaltern und Hinweisen entfernt'],
    ],
  },
  {
    v: '1.12', date: '06.10.2026', title: 'Kindersicherung: nur eigene Aufgaben',
    points: [
      ['new', 'Profile mit Kindersicherung sehen bei den Aufgaben nur noch ihre eigenen (und die an „Alle“) – auch in Suche, Glocke und App-Badge'],
      ['new', 'Kindersicherung sperrt jetzt auch Hinzufügen und Bearbeiten überall (Termine, Essen, Rezepte, Aufgaben, Haushalt, Pinnwand, Listen, Vorrat, Orte, Notfallpass): die Knöpfe sind ausgeblendet, Bearbeiten-Fenster lassen sich nicht speichern'],
      ['new', 'Einstellungen sind mit Kindersicherung nur noch zum Ansehen da; Abhaken, Favoriten, Heimweg und SOS gehen weiterhin'],
    ],
  },
  {
    v: '1.11', date: '05.10.2026', title: 'Menü sperrt die Seite',
    points: [
      ['info', 'Ist das Menü geöffnet, lässt sich die Seite dahinter nicht mehr bedienen (keine Buttons, Felder, Tab-Leiste, kein Scrollen) – ein Tipp darauf schiebt Menü und Seite nur wieder nach links'],
      ['fix', 'Tipp neben das offene Menü schließt es jetzt zuverlässig (auch auf dem iPhone)'],
    ],
  },
  {
    v: '1.10', date: '05.10.2026', title: 'Kalender-Einstellungen neu',
    points: [
      ['new', 'Einstellungen → Kalender startet leer, nur mit „+ Kalender hinzufügen“: mit dem eigenen iCloud- oder Google-Konto anmelden und die Kalender daraus in zwei Spalten anhaken – „Für mich“ oder „Familie“; der Umschalter „Nur für mich / Ganze Familie“ entfällt'],
      ['new', 'Jedes Profil sieht dieselbe Maske mit seinem eigenen Konto; Familienkalender der anderen erscheinen nur als Hinweis, über welches Konto sie kommen (unkenntlich, z. B. m**l@g***l.com)'],
      ['fix', 'Google ist in der Maske immer anwählbar; fehlt auf dem Server der Google-Zugang, kann ein Admin Client-ID und Clientschlüssel direkt in pinn. hinterlegen (Weiterleitungs-URI wird angezeigt)'],
      ['info', 'Die bisherige Familienverbindung erscheint nur noch, solange dort Kalender ausgewählt sind; „Jetzt aktualisieren“ gleicht auch die Familienkalender aus den Konten der anderen ab'],
      ['info', 'Server: aktualisiert kalender.pb.js, pinn-kalender.js, pinn-kalender-konten.js, pinn-google.js (Sammlung „google_client“ legt sich bei Bedarf an) und trigger_sync.pb.js'],
    ],
  },
  {
    v: '1.9', date: '05.10.2026', title: 'Eigene Kalender mit iCloud & Google',
    points: [
      ['new', 'Kalender „Nur für mich“ lassen sich mit einem Kalender aus dem eigenen iCloud- oder Google-Konto verknüpfen (Einstellungen → Kalender → Eigene Kalender → Neuer Kalender → „Termine speichern in“) – die Termine liegen dann dort und erscheinen auch auf dem eigenen Handy'],
      ['new', 'Persönliche Konten je Profil: Apple-ID mit App-spezifischem Passwort bzw. Anmeldung bei Google; nur das eigene Profil sieht sie, die Familienkalender bleiben unberührt. Trennen entfernt die verknüpften Kalender nur aus pinn.'],
      ['new', 'Anlegen, Bearbeiten, Löschen und Verschieben (auch zwischen Familien-, pinn.- und verknüpften Kalendern) gehen direkt zu iCloud/Google; Änderungen von dort kommen alle 15 Minuten oder mit „Jetzt aktualisieren“; nur lesbare Google-Kalender werden angezeigt, aber nicht zum Anlegen angeboten'],
      ['info', 'Server: neu pinn-kalender-konten.js (Sammlung „kalender_konten“ wird beim Start angelegt); aktualisiert kalender.pb.js, pinn-kalender.js, calendar-sync.js, pinn-google.js, google_credentials.pb.js und trigger_sync.pb.js'],
    ],
  },
  {
    v: '1.8', date: '05.10.2026', title: 'Eigene Kalender',
    points: [
      ['new', 'Einstellungen → Kalender → Eigene Kalender: jedes Profil legt beliebig viele Kalender an – „Nur für mich“ (sieht nur das eigene Profil) oder „Ganze Familie“ (geteilt, zusätzlich zu den Familienkalendern aus iCloud/Google), mit Name und Farbe'],
      ['new', 'Termine in eigenen Kalendern liegen auf dem pinn.-Server: anlegen, bearbeiten, löschen und offline vormerken wie gewohnt, auch zwischen iCloud/Google und eigenen Kalendern verschieben; die Kalenderauswahl beim Termin ist nach Familienkalender, Geteilte Kalender und Nur für mich gruppiert'],
      ['new', 'Push-Erinnerungen und Tagesübersicht berücksichtigen eigene Kalender – private Termine nur für ihr Profil, ohne Glocke und Pushs an die Familie'],
      ['info', 'Schulferien und Müllabfuhr erscheinen im Kalender kleiner als normale Termine und stehen hinter ihnen'],
      ['info', 'Server: neu kalender.pb.js + pinn-kalender.js (Sammlungen „kalender_eigene“ und „kalender_termine“ werden beim Start angelegt); aktualisiert benutzer.pb.js, create_/update_/delete_calendar_event.pb.js, get_calendar_event_raw.pb.js und pinn-push.js'],
    ],
  },
  {
    v: '1.7', date: '05.10.2026', title: 'Saugroboter nach Räumen',
    points: [
      ['new', 'Saugroboter über Home Assistant (z. B. Roborock Qrevo): Roboter wählen, pinn. lädt die Räume aus seiner Karte. Aktion „Raumreinigung“ mit Räumen und Modus Saugen, Saugen & Wischen oder Wischen'],
      ['new', 'Je Aktion Saugstärke, Wassermenge, Wischmodus und Durchgänge; pinn. stellt sie vor dem Start ein (Saugen: Wasser aus, Wischen: Saugen aus)'],
      ['new', '„Raum der Aufgabe“: eine Aktion für alle Räume – nimmt den Raum der Haushalt-Reinigung und zeigt, welche Räume in der Karte passen'],
      ['info', 'Geräte-Popup zeigt Akku, Zustand und alle Sensoren des Roboters; Status-Entität auch aus Sensoren wählbar. Server: pinn-smarthome.js und smarthome.pb.js aktualisiert'],
    ],
  },
  {
    v: '1.6.1', date: '05.10.2026', title: 'Home Assistant leichter verbinden',
    points: [
      ['fix', 'Adresse ohne http:// und ohne Port wird akzeptiert – pinn. probiert Port 8123, Port 80 und https selbst durch und merkt sich die passende Variante'],
      ['fix', 'Token darf mit „Bearer“ bzw. „Authorization: Bearer“ davor oder mit Zeilenumbrüchen eingefügt werden'],
      ['info', 'Klare Meldungen: „Token abgelehnt“ (Home Assistant gefunden), „nicht erreichbar“ mit allen probierten Adressen und Hinweis, dass .local-Namen im Server nicht funktionieren'],
    ],
  },
  {
    v: '1.6', date: '05.10.2026', title: 'Home Assistant',
    points: [
      ['new', 'Smarthome mit Home Assistant: Verbindung mit Adresse und langlebigem Token (bleibt auf dem Server). Der pinn.-Server ruft die Dienste selbst auf – Knöpfe funktionieren auf allen Geräten, auch Android'],
      ['new', 'Geräte wählen „Apple Kurzbefehle“ oder „Home Assistant“; bei Home Assistant Entität und Dienst aus der Liste, für Lichter Farbe und Helligkeit, optional Zusatzdaten (JSON). Skripte bekommen den Raumnamen als Variable „raum“'],
      ['new', 'Status-Entität (z. B. der Saugroboter): weitere Aktionen desselben Geräts warten, bis es wirklich fertig ist. Per Knopf gestartete Aktionen werden eingereiht, wenn das Gerät noch beschäftigt ist'],
      ['new', 'Automatik und „Beim Abhaken“ über Home Assistant laufen auf dem Server (jede Minute) – ohne Kurzbefehl auf dem Handy'],
      ['new', 'Einstellungen → Smarthome (zusätzlich zum Haus-Symbol im Haushalt), Popup mit Reitern Geräte | Apple Kurzbefehle | Home Assistant'],
    ],
  },
  {
    v: '1.5', date: '04.10.2026', title: 'Smarthome nacheinander',
    points: [
      ['new', 'Aktionen haben eine Dauer in Minuten (Smarthome → Gerät): solange ist das Gerät belegt, weitere Aktionen desselben Geräts warten und starten über die Automatik danach – z. B. erst Wohnzimmer saugen, dann Küche wischen'],
      ['new', 'Bei gleicher Uhrzeit gilt die Reihenfolge der Räume auf der Haushalt-Seite; per Knopf gestartete Aktionen belegen das Gerät ebenfalls'],
      ['info', 'Automatik zeigt belegte Geräte und listet die nötigen Uhrzeiten inkl. Folgezeiten. Server: pinn-smarthome.js und smarthome.pb.js aktualisiert'],
    ],
  },
  {
    v: '1.4', date: '04.10.2026', title: 'Smarthome-Automatik',
    points: [
      ['new', 'Smarthome → Automatik: ein Kurzbefehl „pinn Automatik“ holt sich zu festen Uhrzeiten (iOS-Automation), was laufen soll – z. B. Saugroboter um 10 Uhr oder Müll-LED am Vorabend der Abholung. Einrichtung mit geheimem Link, Uhrzeiten-Übersicht und Anleitung im Popup'],
      ['new', 'Reinigungen und Mülleimer: „Automatisch starten“ mit Uhrzeit, optional danach automatisch abhaken; die Aufgabe zeigt „⏱ startet automatisch um …“'],
      ['info', 'Per Knopf gestartete Aktionen werden gemeldet und von der Automatik nicht wiederholt; „Beim Abhaken“ holt die Automatik nach, wenn auf einem Gerät ohne Kurzbefehle abgehakt wurde. Server: neu smarthome.pb.js + pinn-smarthome.js (Sammlung „smarthome_zugaenge“ wird beim Start angelegt)'],
    ],
  },
  {
    v: '1.3', date: '04.10.2026', title: 'Smarthome im Haushalt',
    points: [
      ['new', 'Haushalt: neues Haus-Symbol oben für Smarthome-Geräte (Saugroboter, Licht/LED, Steckdose, Lautsprecher, Sonstiges) mit eigenen Aktionen, die jeweils einen Apple-Kurzbefehl starten – mit Test-Knopf'],
      ['new', 'Reinigungen und Mülleimer lassen sich mit Aktionen verknüpfen: die Aufgabe bekommt Start-Knöpfe (z. B. Saugen, Wischen oder beides); nach der Rückkehr fragt pinn., ob die Aufgabe abgehakt werden soll'],
      ['new', '„Beim Abhaken“: startet zusätzlich eine Aktion, sobald die Aufgabe erledigt ist (z. B. Erinnerungs-LED aus). Der Raumname wird als Eingabe an den Kurzbefehl übergeben'],
    ],
  },
  {
    v: '1.2', date: '04.10.2026', title: 'Gäste in Kassen',
    points: [
      ['new', 'Kassen: Gäste ohne Profil hinzufügen (Kasse einstellen → „Gäste ohne Profil“) – z. B. Freunde im Urlaub. Sie zählen beim Aufteilen wie Mitglieder, sehen die Kasse aber nicht'],
      ['new', 'Gäste lassen sich bei „Bezahlt von“, „Aufteilen auf“ und beim Ausgleichen auswählen; „Wer schuldet wem“ rechnet sie mit ein'],
      ['info', 'Entfernte Gäste behalten in alten Buchungen ihren Namen. Server: pinn-kassen.js ergänzt (neues Feld „gaeste“ wird beim Start angelegt)'],
    ],
  },
  {
    v: '1.1', date: '04.10.2026', title: 'Kassen neu gedacht',
    points: [
      ['new', 'Finanzen → Ausgaben und Sparen starten leer mit einem großen Hinweis: zuerst eine Kasse anlegen und wählen, wer dazugehört („Alle“ / „Nur ich“ / einzelne Personen – z. B. Kinder ausschließen oder alle aus der WG einladen). Sparen ohne Depot zeigt „Erstes Depot anlegen“'],
      ['new', 'Verträge und Dokumente gehören zu einer Kasse: beim Anlegen wählbar, nur Kassenmitglieder sehen sie (samt Dateien und Erinnerungen). Ohne Auswahl landen sie bei „Familie (alle)“ – sichtbar für alle Profile außer Gästen und Kindersicherung'],
      ['info', 'Keine automatisch angelegten Kassen mehr; leere alte Haushalts- und eigene Kassen werden beim Serverstart entfernt. Kassen lassen sich von ihrem Besitzer löschen (Dokumente bleiben dann nur für ihn sichtbar)'],
      ['fix', 'Kassen-Popup lag hinter den Finanz-Einstellungen (Button wirkte tot); beim Laden der Kassen zeigt pinn. jetzt den echten Fehlergrund statt nur „Kassen konnten nicht geladen werden“; Server antwortet robuster; neu „Fehlerdetails“ prüft das Laden Schritt für Schritt (1.1.1)'],
      ['fix', 'Ursache für „Kassen nicht erreichbar – Something went wrong“ behoben: Die Kassen-Routen auf dem Server nutzten Hilfsfunktionen, die PocketBase im Handler nicht sieht (1.1.2)'],
    ],
  },
  {
    v: '1.0', date: '04.10.2026', title: 'Müllkalender',
    points: [
      ['new', 'Einstellungen → Kalender → Müllkalender: Die KI sucht mit eurer Zuhause-Adresse (oder einer von Hand eingegebenen) die iCal-Datei eures Entsorgers; der pinn.-Server lädt jeden gefundenen Link selbst herunter, prüft ihn und zeigt nur echte Kalender mit den nächsten Abfuhrterminen zum Übernehmen'],
      ['new', 'Abfuhrtermine erscheinen ganztägig im Kalender – farbig je Müllart (Restmüll, Bio, Papier, Gelber Sack …); einzelne Müllarten oder der ganze Müllkalender lassen sich für die Familie ausblenden'],
      ['info', 'Genau ein Müllkalender je Familie: ein neu übernommener ersetzt den bisherigen. Ohne Treffer gibt es die Seiten des Entsorgers zum Selbst-Herunterladen; Link einfügen oder .ics-Datei hochladen geht auch ohne KI'],
      ['info', 'Kalender mit Link prüft der Server jede Woche selbst auf neue Termine (fürs nächste Jahr); ändern dürfen nur Admins, offline bleiben die Termine auf dem Gerät'],
      ['info', 'Server: neue Dateien pb_hooks/muell.pb.js und pinn-muell.js (nutzt den vorhandenen Gemini-Schlüssel PINN_GEMINI_KEY)'],
    ],
  },
  {
    v: '0.99', date: '04.10.2026', title: 'Energiesparen',
    points: [
      ['new', 'Ruhemodus: nach 3 Minuten ohne Bedienung (am Mac/PC nach 1 Minute, wenn ein anderes Fenster vorne ist) fragt pinn. den Server höchstens alle 5 Minuten ab und pausiert Dauer-Animationen (SOS ausgenommen) – jede Berührung oder Eingabe weckt pinn. sofort und holt alles nach'],
      ['info', 'Im Hintergrund (anderer Tab, App nicht offen) laufen keine Abfragen mehr; beim Zurückkehren wird Verpasstes einmal nachgeholt. Push-Nachrichten kommen weiterhin sofort'],
      ['fix', 'Kalender und Aufgaben werden nur noch neu gezeichnet, wenn sich wirklich etwas geändert hat (statt jede Minute); Ortungskarte im Ruhemodus jede Minute statt alle 8–15 Sekunden; bei „Bewegung reduzieren“ im System keine Dauer-Animationen'],
    ],
  },
  {
    v: '0.98', date: '03.10.2026', title: 'Kassen & private Dokumente',
    points: [
      ['new', 'Kassen: Finanzen lassen sich aufteilen – die Haushaltskasse (Standard), eine eigene Kasse für jedes Profil und beliebig viele gemeinsame Kassen (z. B. WG, Urlaub, Paar). Oben in Finanzen und Fahrzeuge wechselt man die Kasse'],
      ['new', 'Jede Kasse hat eigene Buchungen, Budget, Kategorien, Sparen, Taschengeld, Verträge, Fahrzeuge und Belege – wer kein Mitglied ist, sieht nichts davon (auch nicht über den Server). So planen z. B. Jugendliche ihre eigenen Finanzen ohne Zugriff auf die der Eltern'],
      ['new', 'Mitglieder je Kasse einstellbar: Haushaltskasse für alle Profile oder nur ausgewählte (Admins), eigene Kasse mit ausgewählten Personen teilen, gemeinsame Kassen anlegen, verlassen oder löschen; Push, wenn man hinzugefügt wird'],
      ['new', '„Ausgaben aufteilen – wer schuldet wem“: Bezahlt von + Aufteilen auf je Buchung (auch regelmäßige, z. B. Miete), Übersicht der Salden mit „Ausgleichen“; Ausgleiche zählen nicht als Ausgabe, die Person bekommt eine Push-Nachricht'],
      ['new', 'Einkaufen für WGs: Einkaufslisten lassen sich einer Kasse zuordnen (Listen → Liste bearbeiten). Beim Abschließen wird in diese Kasse gebucht und auf die Mitglieder aufgeteilt; ein privater Anteil („Davon nur für mich“) landet in der eigenen Kasse'],
      ['info', 'Beim Update ziehen alle bisherigen Finanzdaten, Buchungen und Belege in die Haushaltskasse – für alle Profile wie bisher. Wer etwas trennen möchte, stellt die Mitglieder in der Kasse um (⚙︎ im Kassen-Umschalter)'],
      ['fix', 'Kassen-Auswahl als schlichte Zeile unter der Überschrift (Finanzen, Fahrzeuge) statt Knopf daneben – zusätzlich unter „Finanzen einrichten“ → Kassen; zeigt an, wenn der Server die Kassen nicht liefert'],
      ['fix', 'Wiederherstellung ergänzt jetzt auch regelmäßige Buchungen mit älteren IDs; alle geretteten Altdaten werden dauerhaft aufbewahrt und beim Start erneut abgeglichen'],
      ['fix', 'Umzug in die Kassen: Fehlende Finanzdaten (z. B. Fahrzeuge, Verträge) werden aus dem alten Familien-Datensatz und aus älteren Zwischenständen der Geräte automatisch ergänzt; doppelt angelegte Kassen werden zusammengelegt'],
      ['new', 'Tages-Sicherung je Kasse: In den Kassen-Einstellungen lässt sich Fehlendes vom Stand vor der ersten Änderung des Tages zurückholen'],
      ['new', 'Dokumente: „Sichtbar für“ – ganze Familie, nur ich oder ausgewählte Personen; private Dokumente (mit 🔒) samt Dateien und Erinnerungen bekommt vom Server nur, wer dabei ist'],
      ['info', 'Server: neu kassen.pb.js und pinn-kassen.js; ersetzt finanzen.pb.js, pinn-finanzen.js, save_family_data.pb.js, pinn-vertraege.js (Kündigungs-Erinnerungen nur an Mitglieder der Kasse) und pinn-dokumente.js'],
    ],
  },
  {
    v: '0.97', date: '03.10.2026', title: 'Rezeptbild-Ausschnitt',
    points: [
      ['new', 'Rezeptbild zuschneiden: beim Bearbeiten eines Rezepts lässt sich das Bild im Rahmen verschieben und zoomen (Ziehen, Regler, zwei Finger bzw. Trackpad, am Mac auch Pfeiltasten und +/−) – der Rahmen bleibt immer ganz ausgefüllt; der Ausschnitt gilt oben im Rezept, in Liste, Slidern und Vorschaubildern und wird auch bei öffentlichen Rezepten mitgeteilt'],
      ['fix', 'Rezepte öffnen am Mac wieder oben statt ganz unten auf der Seite'],
      ['info', 'Server: pinn-rezepte.js ersetzt (Ausschnitt für öffentliche Rezepte, zusätzliche unbeschnittene Miniatur für Rezeptbilder)'],
    ],
  },
  {
    v: '0.96', date: '03.10.2026', title: 'Glocke aufgeräumt & Feinschliff',
    points: [
      ['info', 'Glocke: Meldungen derselben Person zur selben Sache am selben Tag erscheinen als ein Hinweis – z. B. mehrere Heimwege an einem Tag (mit den weiteren Uhrzeiten darunter) oder mehrmals Artikel auf derselben Liste; der Link zum Versions-Log ist aus der Glocke entfernt (weiter unter Einstellungen → Updates)'],
      ['fix', 'Einstellungen am PC/iPad: nach dem Auf- und Zuklappen einer Einstellung sind die beiden Spalten wieder gleichmäßig verteilt – jede Karte bleibt in ihrer Spalte; Datums- und Zeitfelder in Popups (z. B. Ausgabe) auf dem iPhone nicht mehr gequetscht und ohne Überlappung mit dem Nachbarfeld'],
    ],
  },
  {
    v: '0.95', date: '03.10.2026', title: 'Glocke: Familie & Alle löschen',
    points: [
      ['new', 'Neu in der Familie: unter der 🔔 Glocke erscheint, was die anderen eintragen – neue Artikel auf Einkaufslisten, neue Listen und Einträge (Packen, Checklisten, Ideen, eigene Wünsche), geplante Essen, neue Rezepte, Aufgaben und Termine; Antippen öffnet die passende Seite. Mehrere Änderungen werden zusammengefasst („Anna hat 5 Artikel auf Rewe gesetzt“), Geschenkelisten und private Listen erscheinen nie'],
      ['new', '„Alle löschen“ oben in der Glocke: die Karten gleiten nacheinander nach links hinaus, bis die Liste leer ist'],
      ['fix', 'Wischen zum Entfernen klappt jetzt zuverlässig – ein kurzer Schubs reicht, die Liste scrollt dabei nicht mehr mit; ein langer Familienname schiebt die Glocke nicht mehr aus dem Bild (der Name läuft dahinter weiter)'],
      ['info', 'Server: neu hinweise.pb.js und pinn-hinweise.js (Sammlung „hinweise“ legt sich selbst an); ersetzt save_family_data.pb.js, aufgaben.pb.js und create_calendar_event.pb.js'],
    ],
  },
  {
    v: '0.94', date: '03.10.2026', title: 'SOS & Ankunft nicht mehr doppelt',
    points: [
      ['fix', 'Ein Hilferuf kommt nur noch einmal an: kam die Meldung gleichzeitig über Traccar Client und die Traccar-Prüfung, wiederholte das Handy sie bei schlechtem Netz oder reichte sie später nach, entstand teils ein zweiter Alarm bzw. das SOS-Popup ging erneut auf – auch nach der Entwarnung'],
      ['fix', '„Ist zu Hause angekommen“ kommt nur noch einmal: keine zweite Meldung nach der Heimweg-Ankunft, ungenaue Standorte im Haus lösen kein „verlassen“ und erneutes „angekommen“ mehr aus, gleiche Meldung frühestens nach 10 Minuten wieder'],
      ['fix', 'Banner: das × entfernt alles auf einmal (laufende Heimwege und Ankünfte), angesehene Ankünfte verschwinden beim Schließen des Popups, die Ankunfts-Nachricht öffnet das Popup direkt'],
      ['info', 'Server: pinn-ortung.js ersetzt (Sperre gegen gleichzeitiges Speichern, Zeitplan läuft nie doppelt)'],
    ],
  },
  {
    v: '0.93', date: '03.10.2026', title: 'Hinweise wegwischen',
    points: [
      ['new', 'Hinweise unter der 🔔 Glocke lassen sich entfernen: auf dem Handy die Karte einfach zur Seite wischen, am Computer über das × oben rechts an jeder Karte'],
      ['info', 'Neuerungen und Heimwege verschwinden nur auf diesem Gerät; ein offener Einkauf wird nach kurzer Rückfrage ohne Beträge abgeschlossen (wie „Ohne Beträge“)'],
      ['info', 'Ein weggewischter laufender Heimweg erscheint wieder, sobald die Person angekommen ist'],
    ],
  },
  {
    v: '0.92', date: '03.10.2026', title: 'SOS-Knopf auf dem Heimweg',
    points: [
      ['new', 'Wer „Ich bin unterwegs nach Hause“ nutzt, hat im eigenen Heimweg-Popup einen großen roten SOS-Knopf: Antippen startet einen 3-Sekunden-Countdown (nochmal tippen bricht ab), dann geht derselbe Alarm an die ganze Familie wie aus „Traccar Client“ – mit Standort, Adresse und Uhrzeit, danach öffnet sich das SOS-Popup'],
      ['info', 'Standort kommt aus Traccar; ist der Standort für pinn. im Browser schon erlaubt, wird zusätzlich der aktuelle Handy-Standort mitgeschickt (keine neue Rückfrage). Klappt das Senden nicht, bietet pinn. direkt den Anruf bei 110 an'],
      ['info', 'Server: pinn-ortung.js und ortung.pb.js ersetzt (neue Route /api/pinn/ortung/sos-ausloesen)'],
    ],
  },
  {
    v: '0.91', date: '03.10.2026', title: 'Läden mit mehreren Adressen',
    points: [
      ['new', 'Ein Laden kann mehrere Adressen bekommen (z. B. zwei Rewe-Märkte): unter Listen → Liste bearbeiten „+ Weitere Adresse (Filiale)“ – bis zu 10 Filialen je Einkaufsliste, jede einzeln entfernbar'],
      ['info', 'Der geplante Einkauf wird abgehakt, sobald jemand eine Weile in irgendeiner Filiale war; Erinnerung und Push gelten für alle Filialen gemeinsam. Unter Familie → 📍 Orte erscheint jede Filiale einzeln (Umkreis je Filiale einstellbar)'],
      ['info', 'Server: pinn-ortung.js und ortung.pb.js ersetzt (neue Route /api/pinn/ortung/laden)'],
    ],
  },
  {
    v: '0.90', date: '03.10.2026', title: 'Heimweg-Hinweis',
    points: [
      ['new', '„Ich bin unterwegs nach Hause“: oben erscheint für die ganze Familie ein Hinweis – antippen öffnet ein Popup mit Karte, aktuellem Standort, Adresse, Uhrzeit und Entfernung bis Zuhause; Anrufen oder Nachricht je Person, auch wenn mehrere gleichzeitig unterwegs sind'],
      ['new', 'Wer selbst unterwegs ist, bekommt den Hinweis ebenfalls – mit den Handynummern der Familie (und den eigenen Notfallkontakten), Notruf 110 und „Heimweg beenden“; 110/112 für die anderen gibt es erst bei einem SOS'],
      ['new', '„Schließen“ lässt den Hinweis stehen, das × entfernt ihn; über die 🔔 Glocke sind laufende und gerade beendete Heimwege jederzeit aufrufbar. Beim Ankommen zeigt der Hinweis kurz „ist zu Hause angekommen“'],
      ['info', 'Server: pinn-ortung.js und ortung.pb.js ersetzt (Heimwege kommen mit der SOS-Abfrage, Push-Nachricht öffnet direkt das Popup)'],
    ],
  },
  {
    v: '0.89', date: '03.10.2026', title: 'SOS-Hilferuf',
    points: [
      ['new', 'SOS aus der App „Traccar Client“ (bzw. vom SOS-Knopf eines GPS-Trackers): sofort Push an alle Familienmitglieder – bleibt stehen, bis jemand reagiert, und vibriert lang; die Person selbst bekommt eine Bestätigung'],
      ['new', 'Warn-Popup in pinn. mit aktuellem Standort auf der Karte (Kreis = Genauigkeit), Adresse, Uhrzeit und Genauigkeit in Klammern – aktualisiert sich alle 5 Sekunden; Knöpfe zum Anrufen der Person sowie 110 und 112, Navigation und „Adresse kopieren“'],
      ['new', 'Entwarnung für alle per Knopf (mit Push), roter Hinweis oben, solange ein SOS läuft; Person und Kartenmarke unter Familie rot markiert'],
      ['new', 'Notfallpass: Feld „Eigene Handynummer“ (bei Tieren Nummer am Tracker) für den Anruf aus dem SOS-Popup'],
      ['info', 'Server: pinn-ortung.js, ortung.pb.js (neue Routen /api/pinn/ortung/sos und /sos-ende) und sw.pb.js ersetzt; der Hilferuf kommt auch an, wenn Traccar gerade nicht läuft'],
      ['fix', '0.89.1: SOS wird jetzt in jeder Form erkannt, die Traccar Client schickt (auch verschachtelt oder als Text verpackt), zusätzlich über den Alarm an der letzten Position in Traccar; unter ⚙︎ Ortung „SOS-Test an mich“ und „Letzte Meldungen der Handys“ (zeigt, ob der SOS ankam)'],
    ],
  },
  {
    v: '0.88', date: '02.10.2026', title: 'App-Badge',
    points: [
      ['new', 'Zahl am App-Symbol: zeigt deine offenen Aufgaben, die bis jetzt fällig sind – jede neue oder dir zugewiesene Aufgabe +1, Abhaken −1; Aufgaben mit Zeitfenster zählen erst ab Beginn'],
      ['info', 'Bei geschlossener App aktualisiert sich die Zahl mit jeder Push-Meldung (Server liefert die Zahl mit); beim Abmelden verschwindet sie. iPhone/iPad: nur in der Home-Bildschirm-App mit erlaubten Mitteilungen'],
    ],
  },
  {
    v: '0.87', date: '02.10.2026', title: 'Läden mit Adresse & Glocke',
    points: [
      ['new', 'Einkaufslisten bekommen eine Adresse: unter Listen → Liste bearbeiten den Laden suchen (Vorschläge schon beim Tippen) – er erscheint unter Familie → 📍 Orte als eigener Bereich „Läden“ und auf der Karte'],
      ['new', 'Wer mit geteiltem Standort eine einstellbare Zeit im Laden ist (Standard 10 Minuten), dem hakt pinn. den geplanten Einkauf („Einkauf planen“) automatisch ab – bei mehreren Läden, sobald alle besucht sind'],
      ['new', 'Push je Laden wählbar: „Betrag eintragen“ nach dem Abhaken, Erinnerung an die Einkaufsliste beim Ankommen (nur wenn dort ein Einkauf geplant ist) und Meldung an die Familie bei Ankunft'],
      ['new', 'Glocke rechts neben dem Familiennamen: Einkäufe, deren Ausgaben noch fehlen, lassen sich dort nachträglich eintragen oder ohne Beträge abschließen; dazu die Neuerungen jeder neuen Version'],
      ['info', 'Beim nächsten Öffnen der App (und nach längerer Pause) erscheint ein Hinweis, solange Ausgaben eines erledigten Einkaufs fehlen – auch wenn das Buchungs-Popup einfach geschlossen wurde'],
      ['info', 'Server: pinn-ortung.js und ortung.pb.js ersetzt (Läden, Verweildauer, neue Route /api/pinn/ortung/einkaeufe); Adressen werden ohne Verbindung vorgemerkt und nachgereicht'],
    ],
  },
  {
    v: '0.86', date: '02.10.2026', title: 'Pinnwand: Zettel verschieben',
    points: [
      ['new', 'Zettel auf der Pinnwand frei umhängen wie die Apps am iPhone: lange auf einen Zettel drücken (oder oben „Anordnen“), alle Zettel wackeln, ziehen und loslassen – die anderen weichen live aus; Tipp auf eine freie Stelle oder „Fertig“ beendet'],
      ['info', 'Gespeichert wird nur die Reihenfolge – jedes Gerät verteilt die Zettel selbst auf seine Spalten (Handy 2, iPad 3–4, Computer mehr), daher keine Lücken oder Überlappungen; die Reihenfolge ist für die ganze Familie gleich und klappt auch offline'],
      ['info', 'Neue Zettel erscheinen weiterhin oben, Angeheftete bleiben ganz oben; wichtige Zettel rutschen nicht mehr automatisch nach vorn'],
      ['info', 'Menü: „Familie“ steht jetzt bei Kalender und Aufgaben'],
    ],
  },
  {
    v: '0.85', date: '02.10.2026', title: 'Einstellungen & Konto im neuen Look',
    points: [
      ['info', 'Einstellungen und Konto im selben Aufbau wie die übrigen Seiten: Kopfzeile oben, darunter Karten mit Symbol und kurzer Beschreibung – im Querformat am iPad zweispaltig'],
      ['new', 'Konto: Kopfkarte mit Profilbild, Name und Familie; Benachrichtigungen, Dashboard-PIN, Dashboard-Gerät und (für Admins) Profile, Gäste-Menüs, Dashboard-Hintergrund und -Geräte als eigene Karten'],
      ['info', 'Synchronisierung, Updates und Daten zu einem Abschnitt „System“ zusammengefasst'],
      ['info', 'Feiertage & Schulferien von Zuhause nach Einstellungen → Kalender verschoben – ohne festgelegtes Zuhause erscheint dort ein Hinweis mit Knopf „Zuhause angeben“'],
      ['info', 'Seitenleiste (Hamburger-Menü) scrollt, wenn das Fenster zu niedrig ist – Konto, Einstellungen und Suche bleiben unten stehen; das aufgezogene Menüband am Handy scrollt ebenfalls'],
    ],
  },
  {
    v: '0.84', date: '02.10.2026', title: 'Zuhause statt ständiger Standortabfrage',
    points: [
      ['new', 'Einstellungen → Zuhause (je Familie, auf dem NAS gespeichert): Adresse eintippen mit Vorschlägen schon beim Tippen oder einmalig „Aktuellen Standort übernehmen“ – nur dann fragt das Handy nach dem Standort'],
      ['info', 'pinn. fragt beim Start nicht mehr nach dem Standort: Das Wetter kommt nur noch vom Zuhause der Familie, abgerufen über den eigenen Server; Adresssuche ebenfalls über den Server, die App spricht keine fremden Server mehr an'],
      ['new', 'Kalender: gesetzliche Feiertage und Schulferien eures Bundeslands (aus der Adresse erkannt, änderbar), je einzeln abschaltbar; Feiertage auch offline'],
      ['new', 'Sonnenauf- und -untergang in der Wetter-Kachel und auf der Kinderseite; „Abends“ kann auf Wunsch schon mit dem Sonnenuntergang beginnen, wenn es früher dunkel wird'],
      ['info', 'Familie/Ortung: Ort „Zuhause“ entsteht automatisch mit Push bei Ankunft und Verlassen und folgt der Adresse aus den Einstellungen; die Karte startet zentriert auf Zuhause'],
      ['info', 'Server: neue Dateien pb_hooks/zuhause.pb.js und pinn-zuhause.js, pinn-ortung.js erweitert'],
    ],
  },
  {
    v: '0.83', date: '01.10.2026', title: 'Familie: Notfallpass & Ortung',
    points: [
      ['new', 'Neuer Menüpunkt „Familie“ (unter Fahrzeuge): alle Mitglieder mit Bild und Namen, dahinter je ein Notfallpass – Blutgruppe, Allergien, Medikamente, Krankenkasse, Hausarzt, Notfallkontakte zum Antippen, 112-Knopf; für Haustiere mit Chipnummer und Tierarzt; offline lesbar'],
      ['new', 'Ortung über Traccar auf dem NAS (neuer Container): Handys mit der App „Traccar Client“ (iPhone und Android, auch im Hintergrund) und GPS-Tracker, z. B. für den Hund'],
      ['new', 'Eine gemeinsame Karte für alle: Live-Standorte blinken rot, Personen ein-/ausblenden, verfolgen, Spur der letzten Stunden, Akkustand, Adresse und Navigation'],
      ['new', 'Bekannte Orte (Zuhause, Schule …) mit Push bei Ankunft oder Verlassen; „Ich bin unterwegs nach Hause“ benachrichtigt die Familie und endet beim Ankommen automatisch'],
      ['info', 'Standort teilen kann jeder für sich ein- und ausschalten; Geräte und Einrichtungsanleitung verwalten die Admins unter ⚙︎ Ortung. Gäste sehen nur die Notfallpässe'],
      ['info', 'Die Karte zeichnet pinn. selbst – Kacheln und Adresssuche laufen über den eigenen Server'],
    ],
  },
  {
    v: '0.82', date: '01.10.2026', title: 'Kalender-Ansichten, Aufgaben & Kindersicherung',
    points: [
      ['fix', 'Woche, Monat und Jahr im Kalender wieder da – die Monatsansicht brach bei Terminen ohne Uhrzeit ab, am Handy war der Umschalter ausgeblendet'],
      ['info', 'Kalender am Handy: statt der Pfeile ein Umschalter Tag | Woche | Monat | Jahr; vor und zurück per Wischen – jetzt in jeder Ansicht'],
      ['new', 'Woche am Handy als Tagesliste untereinander, Monat mit farbigen Termin-Punkten, Jahr kompakter'],
      ['info', 'Geburtstage-Einstellungen liegen jetzt unter Einstellungen → Kalender'],
      ['new', 'Geburtstage in der Übersicht wie am iPhone nach links wischen zum Ausblenden (am Computer ×); unter Einstellungen → Kalender wieder einblenden'],
      ['info', 'Wetter-Kacheln kleiner – am Handy 3 Tage, am iPad und Computer die ganze Woche'],
      ['info', 'Aufgaben und Haushalt zusammengelegt: ein Menüpunkt „Aufgaben“ mit Umschalter oben; Haushalt-Favoriten werden automatisch umgestellt'],
      ['new', 'Kindersicherung je Familienmitglied (Einstellungen → Familienmitglieder): kein Löschen, kein Zugriff auf Finanzen, Dokumente, Fahrzeuge und Kündigungsfristen'],
    ],
  },
  {
    v: '0.81', date: '01.10.2026', title: 'Listen: Packen, Geschenke, Wünsche & mehr',
    points: [
      ['info', 'Menüpunkt „Einkauf“ heißt jetzt „Listen“ – oben ein Umschalter: Einkauf (wie bisher), Packen, Geschenke, Wünsche, Checklisten und Ideen'],
      ['new', 'Packlisten aus Vorlagen: Sommer-, Winter- & Skiurlaub, Wochenende, Camping, Krankenhaus, Kliniktasche zur Geburt, Party, Kindergeburtstag, Wickeltasche, Wandern, Schwimmbad, Geschäftsreise – Kleidung & Co. pro Person, Anzahl nach Reisetagen, Haus-Check vor der Abfahrt'],
      ['new', 'Packliste: Filter je Person, Fortschrittsbalken, Countdown bis zur Abreise, Gepacktes ausblenden, Haken zurücksetzen zum Wiederverwenden; was fehlt, mit „🛒 Fehlt – einkaufen“ direkt auf eine Einkaufsliste'],
      ['new', 'Geschenke: Ideen je Empfänger mit Preis, Link und Stand (Idee → besorgt → verpackt → verschenkt), Summen, Vorlagen für Weihnachten, Ostern, Muttertag u. a. und für anstehende Geburtstage; auf Wunsch nur für dich sichtbar'],
      ['new', 'Wunschzettel je Familienmitglied: die anderen reservieren, was sie besorgen – wer sich etwas wünscht, sieht das nicht; eigene Reservierungen erscheinen unter Geschenke'],
      ['new', 'Checklisten (Umzug, Baby-Erstausstattung, Schulstart, Haus-Check, Weihnachtsvorbereitung) und Ideenlisten (Ausflüge, Filme, Bücher, Restaurants …); jede Liste lässt sich als eigene Vorlage speichern'],
      ['info', 'Alles liegt im Familien-Datensatz auf dem NAS, funktioniert offline und wird nachgereicht; mehrere Zeilen einfügen legt mehrere Einträge an; die Suche findet auch Listen und Einträge'],
    ],
  },
  {
    v: '0.80', date: '01.10.2026', title: 'Rezepte mit KI (Google Gemini)',
    points: [
      ['new', 'Rezept-Popup: Haken „✨ Mit KI auswerten“ – Text, Fotos (auch mehrere Screenshots) und PDFs werden von Google Gemini gelesen und sauber in Titel, Zutaten („200 g Spaghetti“), Zubereitung, Portionen und Zeiten sortiert; Kategorien und Küchengeräte werden passend aus den eigenen vorgeschlagen'],
      ['new', 'Rezept-Links: Adresse einer Rezeptseite ins Textfeld einfügen – der Server lädt die Seite, die KI übernimmt das Rezept samt Bild; fremdsprachige Rezepte werden übersetzt, cups/oz/°F umgerechnet'],
      ['info', 'Die App spricht nur mit dem eigenen Server, der Schlüssel liegt nur dort (.env: PINN_GEMINI_KEY, optional PINN_GEMINI_MODELL); ohne Schlüssel, ohne Verbindung oder bei Fehlern wertet pinn. wie bisher selbst auf dem Gerät aus; Haken wird je Gerät gemerkt'],
      ['fix', '0.80.1: Hinweis „Zutat ohne Mengenangabe“ erscheint nicht mehr bei Zutaten, die üblicherweise ohne Menge stehen (Salz, Pfeffer, „nach Belieben“, „zum Braten“ …); Zwischenüberschriften wie „Für die Marinade“ werden auch ohne Doppelpunkt erkannt'],
      ['fix', '0.80.2: Rezept-Links zeigen bei Problemen den echten Grund (z. B. Gemini ausgelastet, Kontingent aufgebraucht, Seite blockt, Haken aus) statt eines allgemeinen Hinweises; der Server versucht es bei ausgelastetem Gemini automatisch erneut bzw. mit dem nächsten Modell und lädt blockierte Rezeptseiten ein zweites Mal'],
    ],
  },
  {
    v: '0.79', date: '01.10.2026', title: 'Geburtstage aus Google-Kontakten',
    points: [
      ['new', 'Geburtstage kommen jetzt auch aus den Google-Kontakten (Android) – über dasselbe Google-Konto wie der Kalender, zusammen mit den iCloud-Kontakten in einer Liste; doppelte Personen erscheinen nur einmal'],
      ['info', 'Die Google-Anmeldung fragt zusätzlich nach Lesezugriff auf die Kontakte (nur Name und Geburtstag werden übernommen); bereits verbundene Konten einmal „Neu verbinden“, im Google-Cloud-Projekt die „People API“ aktivieren'],
      ['info', 'Einstellungen → Übersicht zeigt, wie viele Geburtstage aus iCloud und aus Google stammen; schlägt eine Quelle fehl, bleibt ihr letzter Stand erhalten; nach Verbinden/Trennen eines Kontos wird sofort neu abgeglichen'],
    ],
  },
  {
    v: '0.78', date: '01.10.2026', title: 'Google-Kalender für Android',
    points: [
      ['new', 'Kalender von Android-Handys: unter Einstellungen → Kalender → Bearbeiten „Mit Google verbinden“ – jede Familie mit ihrem eigenen Google-Konto, zusätzlich zu oder statt iCloud'],
      ['new', 'Google-Kalender stehen mit „(Google)“ in derselben Kalenderliste: auswählen, Farbe vergeben, Termine anlegen, bearbeiten und löschen – mit Wiederholung, Erinnerung, Zuweisung und Push wie bei iCloud, auch offline vorgemerkt'],
      ['new', 'Termine lassen sich beim Bearbeiten auch zwischen iCloud- und Google-Kalendern verschieben'],
      ['info', 'Anmeldung direkt bei Google, gespeichert wird nur ein verschlüsselter Zugangsschlüssel in der gesperrten Server-Sammlung „google_zugaenge“; einmalige Server-Einrichtung über PINN_GOOGLE_CLIENT_ID / PINN_GOOGLE_CLIENT_SECRET in der .env'],
      ['info', 'Texte wie „In iCloud anlegen“ heißen jetzt neutral „Im Kalender anlegen“; Familienübersicht des Hauptadmins zeigt auch verbundene Google-Kalender'],
    ],
  },
  {
    v: '0.77', date: '01.10.2026', title: 'Globale Suche',
    points: [
      ['new', 'Lupe im Menü unten neben Konto und Einstellungen: öffnet unten eine Suchleiste wie beim Einkauf – schon beim Tippen erscheinen Vorschläge, der beste direkt über dem Feld'],
      ['new', 'Durchsucht Menüpunkte, Einstellungen, Termine, Aufgaben, Rezepte (auch nach Zutaten), Einkaufslisten und -artikel, Vorrat, Pinnwand, Dokumente, Verträge, Buchungen, Fahrzeuge, Räume, Familienmitglieder und Geburtstage'],
      ['new', 'Antippen öffnet direkt die passende Seite mit dem Eintrag – Termin im Tageskalender, Rezept, Vertrag, Dokument usw.; Gäste finden nur, was sie sehen dürfen'],
      ['info', 'Groß-/Kleinschreibung und Umlaute egal, mehrere Wörter möglich; am Computer Strg/⌘ + K, Pfeiltasten und Enter'],
    ],
  },
  {
    v: '0.76', date: '01.10.2026', title: 'Fahrzeugdokumente in Dokumente',
    points: [
      ['new', 'Am Fahrzeug hochgeladene Dokumente landen automatisch unter „Dokumente“ in der passenden Kategorie (Auto & Fahrzeuge, Kaufbelege, Versicherungen, Steuern) – Titel, Halter, Datum, Aussteller, Kennzeichen/FIN/HSN/TSN, km-Stand, Kaufdatum, Preis, Gewährleistung, nächste HU und Erinnerung sind schon ausgefüllt'],
      ['new', 'Verknüpfung in beide Richtungen: im Dokument-Popup unter „Fahrzeug“ zuordnen (auch mehrere), im Dokument „beim Fahrzeug öffnen“, beim Fahrzeug „In Dokumente ›“; Suche findet Dokumente auch über Fahrzeugname und Kennzeichen'],
      ['new', 'PDFs erkennen das Fahrzeug am Kennzeichen oder an der FIN; HU-Bericht trägt die nächste HU am Fahrzeug ein, Kaufvertrag ergänzt fehlendes Kaufdatum und Kaufpreis'],
      ['new', 'Neue Dokumentarten am Fahrzeug: Versicherungsschein/eVB (Versicherungskennzeichen mit Ablauf Ende Februar) und Kfz-Steuerbescheid'],
      ['info', 'Fahrzeugdokumente lassen sich jetzt auch offline ablegen; ältere Fahrzeugdokumente aus Finanzen werden automatisch nach „Dokumente“ übernommen'],
    ],
  },
  {
    v: '0.75', date: '30.09.2026', title: 'Fahrzeuge',
    points: [
      ['new', 'Neuer Menüpunkt „Fahrzeuge“ (ganz unten): Autos, Motorräder, Wohnmobile, Anhänger, E-Scooter, E-Bikes und Fahrräder – mit Kennzeichen, Farbe, Halter, Kauf, Wert und Fahrzeugdaten (FIN, HSN/TSN)'],
      ['new', 'Alle Antriebe: Benzin, Diesel (mit AdBlue), Hybrid, Plug-in-Hybrid, Elektro, Autogas (LPG), Erdgas (CNG) und Wasserstoff'],
      ['new', 'Verlauf: Tanken, Laden (zuhause/öffentlich/Arbeit), Wartung, Reparatur, Reifen, HU, Pflege, Parken & Maut, Zubehör, km-Stand – Menge × Preis wird automatisch gerechnet, auf Wunsch gleich als Ausgabe in Finanzen gebucht, Belege als Foto oder PDF'],
      ['new', 'Verbrauch nach der Volltank-Methode mit Diagramm, Energiekosten je 100 km, Vollkosten je km, Kosten pro Monat und hochgerechnete Fahrleistung'],
      ['new', 'Versicherung, Leasing & Co. aus Finanzen → Verträge einem Fahrzeug zuordnen (auch direkt im Vertrag); Kfz-Steuer als jährliche Buchung; Fahrzeugdokumente hochladen oder aus „Dokumente“ verknüpfen'],
      ['new', 'Bilanz: alle Kosten nach Jahr, 12 Monaten oder gesamt – aufgeteilt nach Energie, Werkstatt, Reifen, Versicherung, Steuer und Wertverlust, mit Monatsbalken, Fahrzeugvergleich und CO₂'],
      ['new', 'Hinweise für HU/TÜV, Inspektion (Zeit und km), Reifenwechsel „von O bis O“, Profiltiefe, Reifenalter, Versicherungskennzeichen und eigene Fristen – mit automatischen Aufgaben für die zuständige Person; „Erledigt“ trägt die nächste Frist ein und hakt die Aufgabe ab'],
      ['new', 'Rechner: Fahrtkosten pro Person, Elektro oder Verbrenner, lohnt sich Autogas, Rad statt Auto und Umweg zur günstigeren Tankstelle'],
      ['info', 'Offline-fähig und für Gastkonten gesperrt; auf dem Server wird pinn-finanzen.js ersetzt (Zuordnung „fahrzeug:“ bei Ausgaben)'],
      ['fix', '0.75.1: HU-Termin, nächste HU und Erstzulassung als zwei Zahlenfelder Monat / Jahr mit festem Schrägstrich – bequem mit der Nummern-Tastatur, Cursor springt automatisch ins Jahr'],
    ],
  },
  {
    v: '0.74', date: '29.09.2026', title: 'Rezept vom Foto',
    points: [
      ['new', 'Rezepte: „Foto einlesen“ im Rezept-Popup – Kochbuch, Zeitschrift, Rezeptkarte oder Screenshot fotografieren; Titel, Zutaten, Zubereitung, Portionen und Zeiten werden erkannt, bis zu 6 Fotos für mehrseitige Rezepte'],
      ['info', 'Texterkennung läuft komplett auf dem Gerät (Tesseract, selbst gehostet unter pb_public/vendor/tesseract/), Fotos verlassen das Gerät nicht'],
      ['fix', '0.74.1: Foto-Auswertung deutlich verbessert – Screenshots in beliebiger Reihenfolge, Überlappungen werden erkannt, Statusleiste/Webadresse/„Merken“-Bereich ignoriert, Überschriften wie „Anleitungen“ und Zwischenüberschriften („Für die Brühe“) erkannt, Mengen wie „4.5-6“ bleiben erhalten'],
      ['fix', '0.74.2: PDF-Import nutzt dieselbe verbesserte Auswertung (Kopf-/Fußzeilen je Seite nur einmal); eingescannte PDFs ohne Text werden jetzt per Texterkennung gelesen'],
    ],
  },
  {
    v: '0.73', date: '29.09.2026', title: 'Gekocht-Button',
    points: [
      ['new', 'Essen „Diese Woche geplant“: Häkchen oben links im Bild markiert eine Mahlzeit nach Rückfrage „schon gekocht?“ – sie verschwindet dann aus dem Slider, bleibt aber im Kalender; wird sie verschoben, taucht sie wieder auf'],
    ],
  },
  {
    v: '0.72', date: '29.09.2026', title: 'Pinnwand',
    points: [
      ['new', 'Neuer Menüpunkt „Pinnwand“ direkt unter der Übersicht: Zettel der Familie im Kork-Look – Notiz, abhakbare Liste, Foto, Umfrage, Dankeschön und Countdown („noch 12 Tage bis zum Urlaub“)'],
      ['new', 'Schnell-Zettel oben auf der Pinnwand; Zettel für bestimmte Personen („für dich“ zum Abhaken), anheften, als wichtig markieren, Farbe wählen, Erinnerung per Push und automatisch abnehmen (Archiv, nach 30 Tagen gelöscht)'],
      ['new', 'Reaktionen mit Emojis, Antworten wie im Chat, Abstimmen mit Balken und Gesichtern, „NEU“-Markierung und Zähler im Menü; Fotos geschützt auf dem NAS, offline vorgemerkt und später hochgeladen'],
      ['new', 'Push-Nachrichten nach Bedarf (Einstellungen → Benachrichtigungen → Pinnwand): Zettel an mich, alle neuen Zettel, Antworten/Reaktionen, Erinnerungen'],
      ['new', 'Übersicht-Kachel „Pinnwand“ mit den wichtigsten Zetteln, sobald etwas angepinnt ist; für Gäste über „Menüs für Gäste“ ausblendbar'],
      ['fix', 'Dokumente-Menü samt Funktionen und Verknüpfungen (0.70) sowie das automatische Auslesen von PDFs bei Dokumenten, Belegen und Rezepten (0.71) waren beim Pinnwand-Update verloren gegangen – jetzt wieder vollständig dabei'],
    ],
  },
  {
    v: '0.71', date: '29.09.2026', title: 'PDFs automatisch auslesen',
    points: [
      ['new', 'Dokumente: Rechnung als PDF hinzufügen füllt leere Felder automatisch – Titel, Kategorie, Datum, Händler/Aussteller, Kaufdatum, Preis, Gewährleistung, Herstellergarantie, „gültig bis“ und die Rechnungsnummer als Notiz'],
      ['new', 'Finanzen: PDF-Beleg an einer neuen Ausgabe übernimmt Betrag, Beschreibung, Datum und Laden'],
      ['new', 'Rezepte: „PDF einlesen“ im Rezept-Popup erkennt Titel, Zutaten, Zubereitung, Portionen sowie Vorbereitungs- und Kochzeit'],
      ['info', 'Nutzt denselben PDF-Leser wie der Depot-Import, alles läuft auf dem Gerät; eingescannte PDFs ohne Textebene lassen sich nicht auslesen'],
    ],
  },
  {
    v: '0.70', date: '29.09.2026', title: 'Dokumente',
    points: [
      ['new', 'Neuer Menüpunkt „Dokumente“ (unter Finanzen): Arztbriefe, Kaufbelege, Ausweise, Policen, Zeugnisse … als Foto oder PDF ablegen – bis zu 20 Seiten je Dokument, direkt mit der Kamera oder aus den Dateien'],
      ['new', 'Kategorien wie Gesundheit, Kaufbelege & Garantie, Ausweise & Urkunden, Versicherungen, Wohnen, Auto, Steuern & Behörden, Schule & Zeugnisse u. v. m. – direkt auf der Seite verwaltbar (Regler-Symbol); Filter nach Kategorie und Person, Suche, Sortierung nach Kategorie, Datum oder A–Z'],
      ['new', 'Kauf & Garantie: Kaufdatum, Preis und Händler; die gesetzliche Gewährleistung (2 Jahre) wird automatisch eingetragen, Herstellergarantie wählbar – für Gewährleistungsansprüche immer griffbereit'],
      ['new', 'Ablaufdaten (Ausweis, Pass, Führerschein, TÜV, Impfung …) mit Push-Erinnerung 7 bis 90 Tage vorher; oben „Fristen im Blick“, sobald etwas ansteht'],
      ['new', 'Seiten im Vollbild ansehen und durchwischen, Dokument teilen (z. B. an Versicherung oder Arzt); Vertragsdokumente und Belege aus Finanzen über den Filter „Aus Finanzen“'],
      ['info', 'Funktioniert auch offline: neue Dokumente samt Fotos werden auf dem Gerät vorgehalten und automatisch hochgeladen; für Gastkonten gesperrt; neue Server-Dateien dokumente.pb.js und pinn-dokumente.js'],
    ],
  },
  {
    v: '0.69', date: '29.09.2026', title: 'Verträge',
    points: [
      ['new', 'Finanzen → Verträge: alle Verträge der Familie an einem Ort – Versicherungen, Strom, Internet, Handy, Streaming, Fitnessstudio … mit Anbieter, Inhaber, Kunden- und Vertragsnummer, Kontakt und Notiz'],
      ['new', 'Kosten mit Rhythmus (wöchentlich bis jährlich) werden automatisch als regelmäßige Ausgabe gebucht und zählen im Budget; bestehende regelmäßige Ausgaben lassen sich als Vertrag übernehmen, Preisänderungen mit „ab wann?“'],
      ['new', 'Laufzeit, Verlängerung und Kündigungsfrist: pinn. berechnet, bis wann gekündigt werden muss – mit Push-Erinnerung (7 bis 90 Tage vorher, optional nochmal 3 Tage vorher) an ausgewählte Erwachsene und eigener Erinnerung'],
      ['new', 'Kündigen mit fertigem Kündigungsschreiben (kopieren oder per E-Mail); nach der Kündigung endet die Abbuchung automatisch zum Vertragsende'],
      ['new', 'Dokumente zu Verträgen (Vertrag, Rechnung, Kündigung, Bestätigung …) und Belege zu einzelnen Ausgaben – als PDF oder Foto, geschützt auf dem NAS'],
      ['new', 'Vertrags-Kategorien direkt auf der Seite verwalten (Regler-Symbol), Filter nach Status, Kategorie, Fälligkeit und Suche; Übersicht-Kachel „Kündigungsfristen“, sobald etwas ansteht'],
    ],
  },
  {
    v: '0.68', date: '28.09.2026', title: 'Budget aus Einnahmen & Sparraten',
    points: [
      ['new', 'Haushaltsbudget = Summe der Einnahmen im Zeitraum (regelmäßige wie das Gehalt zählen schon vor der Buchung), in den Finanz-Einstellungen pro Monat um einen festen Betrag erhöh- oder verringerbar'],
      ['new', 'Sparrate direkt an der Position (z. B. am ETF): Betrag, Rhythmus und Ausführungstag – wird dann im Depot angerechnet und in den Ausgaben unter „Sparen“ abgebucht; laufende Sparrate auf der Positions-Karte sichtbar'],
      ['new', 'Geänderter Betrag einer Sparrate oder regelmäßigen Buchung gilt standardmäßig ab heute – mit Abfrage, ob rückwirkend ab einem Datum oder für alle bisherigen Buchungen'],
      ['fix', 'Aus einer Ausgabe eine Einnahme gemacht (oder umgekehrt): bei regelmäßigen Buchungen wurden bisherige Buchungen nicht mit umgerechnet – jetzt ist „für alle“ vorausgewählt'],
    ],
  },
  {
    v: '0.67', date: '28.09.2026', title: 'Depots & Junior-Depots',
    points: [
      ['new', 'Sparen mit mehreren Depots: oben die Gesamtübersicht, darunter jedes Depot als Karte mit Wert, Gewinn/Verlust und kleinem Verlauf – antippen öffnet das Depot mit allen gewohnten Daten'],
      ['new', 'Junior-Depots für Kinder mit Zuordnung zum Kind; je Depot Name, Symbol, Farbe und Bank/Broker'],
      ['new', 'Positionen je Depot: ETF, Aktie, Fonds, Derivat/Zertifikat, Anleihe, sonstiges Wertpapier (Kurs über die ISIN) oder klassisches Sparziel'],
      ['new', 'Buchungen der Kategorie „Sparen“: erst Depot, dann Position wählen; Depot-Import landet im gewählten Depot'],
      ['info', 'Welche Depots in die Gesamtübersicht einfließen, entscheidet jedes Profil selbst („Auswahl“) – gilt auf allen Geräten'],
      ['info', 'Bisherige Sparziele und ETFs liegen im Hauptdepot „Depot“ (umbenennbar); Server-Datei pinn-finanzen.js aktualisiert'],
    ],
  },
  {
    v: '0.66', date: '28.09.2026', title: 'Kategorien direkt auf den Seiten',
    points: [
      ['info', 'Kategorien aus den Einstellungen auf die jeweilige Seite umgezogen: Regler-Symbol oben rechts wie beim Vorrat – Rezept-Kategorien & Küchengeräte auf der Rezepte-Seite, Haushalt-Kategorien auf der Haushalt-Seite'],
      ['new', 'Einträge direkt umbenennen, ein-/ausschalten und löschen; verwendete Einträge werden vorher verschoben'],
      ['new', 'Rezepte: Suche, Favoriten-Schalter und Dropdowns für Sortierung, Kategorie und Küchengerät'],
      ['new', 'Haushalt: Dropdown-Filter nach Raum und Kategorie (inkl. Mülleimer)'],
      ['fix', 'Menü: Die Seite wird beim Öffnen der Seitenleiste nicht mehr gestaucht, sondern nach rechts aus dem Bild geschoben'],
    ],
  },
  {
    v: '0.65', date: '28.09.2026', title: 'Persönliche Übersicht, Wetter & Geburtstage',
    points: [
      ['new', 'Übersicht persönlich anpassbar (Einstellungen → Übersicht): Reihenfolge der Kacheln per Pfeil, jede Kachel ein- oder ausblendbar – gilt je Profil auf allen Geräten'],
      ['new', 'Kachel „Wetter“: Vorschau für heute und die nächsten zwei Tage mit Höchst-/Tiefstwert und Regenwahrscheinlichkeit, auch offline mit dem letzten Stand'],
      ['new', 'Kachel „Geburtstage“: anstehende Geburtstage aus den iCloud-Kontakten der Familie (gleiche Apple-ID wie der Kalender), mit Alter und Tagen bis zum Geburtstag'],
      ['new', 'Geburtstage wahlweise für 7, 14, 30 oder 60 Tage; Kachel auf Wunsch nur sichtbar, wenn tatsächlich ein Geburtstag ansteht'],
      ['info', 'Kontakte werden einmal täglich nachts abgeglichen, dazu auf Knopfdruck; gespeichert werden nur Name und Geburtsdatum'],
      ['info', 'Im Querformat steht der Kalender je nach Reihenfolge links oder rechts, die übrigen Kacheln daneben untereinander'],
    ],
  },
  {
    v: '0.64', date: '28.09.2026', title: 'Favoriten, persönliches Design, PDF-Import',
    points: [
      ['new', 'Rezepte per Herz im Rezeptbild favorisieren – in der Liste, auf der Detailseite und bei öffentlichen Rezepten; Favoriten gelten je Familie'],
      ['new', 'Fester Filter „Favoriten“ in der Rezeptliste, kombinierbar mit den Kategorien'],
      ['info', 'Neue Rezepte sind standardmäßig öffentlich geteilt (Haken lässt sich entfernen)'],
      ['new', 'Versions-Log als Retro-Terminal unter Einstellungen → Updates, mit Befehlen und Schnellbefehlen; Tipp auf die Versionsnummer in der Seitenleiste öffnet es direkt'],
      ['info', 'Design (Farben, Dunkelmodus, Standard-Ansichten) gilt jetzt je Profil und wird geräteübergreifend gespeichert'],
      ['new', 'Depot-Import liest jetzt auch PDF-Dateien (z. B. ING-Depotumsätze)'],
      ['info', 'Kein Code mehr von fremden Servern: Tailwind, PocketBase-Client und pdf.js kommen aus pb_public/vendor/'],
      ['info', 'Startprüfung: fehlt eine Datei in vendor/, zeigt pinn. einen Hinweis statt einer leeren Seite'],
    ],
  },
  {
    v: '0.57 – 0.63', recap: true, title: 'Vorrat & smarter Einkauf',
    points: [
      ['new', 'Neuer Bereich „Vorrat“: Kategorien, Lagerorte, Filter und Mindestbestand – fällt ein Artikel darunter, landet er automatisch auf der Einkaufsliste'],
      ['new', 'Vorrats-Artikel können auf mehreren Läden-Listen stehen; einmal abgehakt, verschwinden sie überall'],
      ['new', '„Einkauf planen“: Aufgabe mit Auswahl der Läden, beim Abhaken Betrag je Laden → direkt in Finanzen gebucht'],
      ['new', 'Gekaufte Vorrats-Artikel werden zurückgebucht; nicht Gekauftes bleibt auf der Liste („Alles eingekauft?“)'],
      ['new', 'Stammladen: Zutaten der Essensplanung landen manuell, gespiegelt oder direkt auf dieser Liste'],
      ['new', 'Sonderlisten: Zutaten mit Stichwörtern (z. B. Hack) gehen auf eine andere Liste, etwa zur Metzgerei'],
      ['fix', 'Diverse kleine Korrekturen und Layout-Verbesserungen'],
    ],
  },
  {
    v: '0.51 – 0.56', recap: true, title: 'Sparen, Taschengeld & ETFs',
    points: [
      ['new', 'Finanzen mit Umschalter Ausgaben / Sparen / Taschengeld und wiederkehrenden Buchungen (wöchentlich bis jährlich)'],
      ['new', 'Taschengeld optional auf der Kinderseite anzeigbar'],
      ['new', 'ETF-Depot: aktuelle Kurse, Wertentwicklung aus den Einzahlungen, Import von Depot-Umsätzen'],
      ['fix', 'Kleinere Fehlerbehebungen rund um Finanzen und Import'],
    ],
  },
  {
    v: '0.45 – 0.50', recap: true, title: 'Offline, Dashboard & Gäste',
    points: [
      ['new', 'Offline-Modus: Aufgaben und Termine auch ohne Verbindung anlegen – wird später automatisch nachgetragen'],
      ['new', 'iPad-Dashboard mit den Profilen der Familie, optional mit PIN; Kinderprofil öffnet direkt die Aufgaben'],
      ['new', 'Gastkonto: Finanzen & Einstellungen gesperrt, weitere Menüs vom Admin ausblendbar'],
      ['fix', 'Stabilitäts- und Sync-Verbesserungen'],
    ],
  },
  {
    v: '0.39 – 0.44', recap: true, title: 'Finanzen & Kinderseite',
    points: [
      ['new', 'Neuer Bereich „Finanzen“: Kategorien, Haushaltsbudget, Balkendiagramm und Auswertung nach Woche/Monat/Jahr'],
      ['new', 'Einkauf abschließen mit Betrag statt nur Artikel zu löschen'],
      ['new', 'Animierte Kinderseite: Tagesaufgaben passend zur Tageszeit zum Abhaken, täglicher Neustart'],
      ['fix', 'Diverse Kleinigkeiten und Bugfixes'],
    ],
  },
  {
    v: '0.33 – 0.38', recap: true, title: 'Mehrere Familien',
    points: [
      ['new', 'pinn. unterstützt mehrere Familien – angelegt vom Hauptadmin, je Familie eigene Admins'],
      ['new', 'Anmeldung: Familie wählen (auf dem Gerät gemerkt), dann Name und Passwort'],
      ['new', 'Rezepte familienübergreifend teilen per Haken „öffentlich“'],
      ['new', 'Eigener iCloud-Kalender je Familie, Zugangsdaten geschützt auf dem Server'],
      ['fix', 'Kleinere Korrekturen'],
    ],
  },
  {
    v: '0.27 – 0.32', recap: true, title: 'Aufgaben auf dem NAS & persönliche Push',
    points: [
      ['new', 'Aufgaben liegen direkt auf dem NAS statt im Apple-Kalender; Erledigtes wird nach spätestens 2 Tagen aufgeräumt'],
      ['new', 'Familienmitglieder sind mit Benutzern verknüpft'],
      ['new', 'Push-Benachrichtigungen persönlich je Benutzer'],
      ['fix', 'Diverse Bugfixes'],
    ],
  },
  {
    v: '0.21 – 0.26', recap: true, title: 'Login, HTTPS & Push',
    points: [
      ['new', 'Anmeldung mit Profilen und Benutzernamen, „Angemeldet bleiben“, Passwort ändern, Abmelden'],
      ['new', 'HTTPS-Zugang über Caddy und DuckDNS'],
      ['new', 'Push-Benachrichtigungen'],
      ['fix', 'Kleinere Fehlerbehebungen'],
    ],
  },
  {
    v: '0.16 – 0.20', recap: true, title: 'Performance & Stabilität',
    points: [
      ['info', 'Rezeptbilder als eigene Dateien mit Vorschaubildern statt im Familien-Datensatz'],
      ['fix', 'Kalender-Sync deutlich CPU-schonender, kein Sync mehr beim Serverstart'],
      ['fix', 'Keine Neustart-Schleifen des Servers mehr'],
    ],
  },
  {
    v: '0.11 – 0.15', recap: true, title: 'Haushalt & Design',
    points: [
      ['new', 'Bereich „Haushalt“: Raum-Reinigungen erzeugen automatisch Aufgaben'],
      ['new', 'Design-Einstellungen: eigene Farben, Dunkelmodus, bis zu 4 Favoriten im Menü'],
      ['fix', 'Kleinigkeiten und Bugfixes'],
    ],
  },
  {
    v: '0.6 – 0.10', recap: true, title: 'Einkauf & Aufgaben',
    points: [
      ['new', 'Einkaufsliste aus den geplanten Rezepten eines Zeitraums'],
      ['new', 'Aufgaben über einen eigenen Aufgaben-Kalender'],
      ['new', 'Update-Erkennung mit Hinweis-Banner'],
    ],
  },
  {
    v: '0.1 – 0.5', recap: true, title: 'Der Anfang',
    points: [
      ['new', 'pinn. entsteht: Kalender mit iCloud-Sync, Essensplanung und Rezepte'],
      ['info', 'Selbst gehostet mit PocketBase auf dem NAS, als Web-App für den Home-Bildschirm'],
    ],
  },
];

/* ---------- Language of the version log (since 1.119.1) ----------
   The version log exists in German and English only: German for German, English for every other language.
   The English texts live in pb_public/i18n/versionlog.en.js (loaded only when the log or the news in the bell
   are shown): PINN_CHANGELOG_EN = { '<version>': { t: title, p: [point, …] } } in the order of PINN_CHANGELOG;
   a missing text (older entries) shows the German original. The terminal texts are in CHANGELOG_UI. */
function changelogLang() { return (window.PINN_I18N && PINN_I18N.current === 'de') ? 'de' : 'en'; }
let changelogEnPromise = null;
function changelogLoadEnglish() {
  if (changelogLang() === 'de' || window.PINN_CHANGELOG_EN) return Promise.resolve();
  if (!changelogEnPromise) {
    changelogEnPromise = new Promise(res => {
      const sc = document.createElement('script');
      sc.src = 'i18n/versionlog.en.js?v=' + encodeURIComponent(APP_VERSION);
      sc.onload = () => res();
      sc.onerror = () => { changelogEnPromise = null; res(); };   // offline: German for now, try again later
      document.head.appendChild(sc);
    });
  }
  return changelogEnPromise;
}
// An entry in the current form (former German fields and the type 'neu' are taken as well)
function changelogEntry(e) {
  e = e || {};
  const points = (e.points || e.punkte || []).map(([type, text]) => [type === 'neu' ? 'new' : type, text]);
  return { v: String(e.v || ''), date: e.date || e.datum || '', title: e.title || e.titel || '', points, recap: !!(e.recap || e.rueckblick) };
}
// Title and points of an entry in the language of the log
function changelogText(e) {
  e = changelogEntry(e);
  const en = changelogLang() === 'en' && window.PINN_CHANGELOG_EN ? window.PINN_CHANGELOG_EN[e.v] : null;
  if (!en) return { title: e.title, points: e.points };
  return { title: en.t || e.title, points: e.points.map(([type, text], i) => [type, (en.p && en.p[i]) || text]) };
}
const CHANGELOG_UI = {
  de: {
    dialog: 'Versions-Log', close: 'Schließen', skip: '▸ tippen zum überspringen', placeholder: 'befehl eingeben …', inputLabel: 'Terminal-Befehl',
    chipLatest: 'latest', chipList: 'list', retro: 'rückblick', guest: 'gast', family: 'familie', memTest: 'speichertest', connect: 'verbinde mit nas',
    loading: 'lade changelog', found: 'einträge gefunden', legend: 'legende:', new: 'neu', changed: 'geändert', fixed: 'behoben',
    retroNote: 'einträge mit „rückblick“ fassen die versionen vor dem log zusammen.', type: 'tippe', forCommands: 'für befehle.',
    commands: 'verfügbare befehle', installed: 'installiert: ', notFound: 'version „{v}“ nicht gefunden.', local: 'lokal',
    versions: 'versionen', entries: 'einträge', resolution: 'auflösung', network: 'netz', niceTry: 'netter versuch.',
    reported: 'dieser vorfall wird der familie gemeldet.', hello: 'hallo', denied: 'zugriff verweigert.', history: 'die geschichte bleibt, wie sie ist.',
    unknown: 'befehl nicht gefunden: ', typeDash: '– tippe', locale: 'de-DE',
    help: [['help', 'diese hilfe'], ['latest', 'aktuellste version anzeigen'], ['list', 'alle versionen kurz auflisten'], ['log', 'komplettes changelog'],
      ['v 0.xx', 'eine bestimmte version anzeigen'], ['neofetch', 'systeminfo'], ['whoami / date', 'wer & wann'], ['clear', 'bildschirm leeren'], ['exit', 'terminal schließen']],
  },
  en: {
    dialog: 'Version log', close: 'Close', skip: '▸ tap to skip', placeholder: 'enter command …', inputLabel: 'Terminal command',
    chipLatest: 'latest', chipList: 'list', retro: 'review', guest: 'guest', family: 'family', memTest: 'memory test', connect: 'connecting to nas',
    loading: 'loading changelog', found: 'entries found', legend: 'legend:', new: 'new', changed: 'changed', fixed: 'fixed',
    retroNote: 'entries marked “review” summarise the versions before the log.', type: 'type', forCommands: 'for commands.',
    commands: 'available commands', installed: 'installed: ', notFound: 'version “{v}” not found.', local: 'local',
    versions: 'versions', entries: 'entries', resolution: 'resolution', network: 'network', niceTry: 'nice try.',
    reported: 'this incident will be reported to the family.', hello: 'hello', denied: 'access denied.', history: 'history stays as it is.',
    unknown: 'command not found: ', typeDash: '– type', locale: 'en-GB',
    help: [['help', 'this help'], ['latest', 'show the newest version'], ['list', 'list all versions briefly'], ['log', 'complete changelog'],
      ['v 0.xx', 'show a certain version'], ['neofetch', 'system info'], ['whoami / date', 'who & when'], ['clear', 'clear the screen'], ['exit', 'close the terminal']],
  },
};
function clT(key) { return CHANGELOG_UI[changelogLang()][key]; }
// Static texts of the terminal (src/parts/versionlog.html keeps the English ones)
function changelogApplyLang() {
  const set = (id, attr, val) => { const el = document.getElementById(id); if (el) { if (attr) el.setAttribute(attr, val); else el.textContent = val; } };
  set('changelogTerminal', 'aria-label', clT('dialog'));
  set('changelogTermDot', 'aria-label', clT('close'));
  set('changelogTermClose', 'aria-label', clT('close'));
  set('changelogTermSkip', '', clT('skip'));
  set('changelogTermInput', 'placeholder', clT('placeholder'));
  set('changelogTermInput', 'aria-label', clT('inputLabel'));
  document.querySelectorAll('#changelogTermChips .term-chip').forEach(b => {
    if (b.dataset.cmd === 'latest') b.textContent = clT('chipLatest');
    if (b.dataset.cmd === 'list') b.textContent = clT('chipList');
  });
}

const changelogTerm = {
  run: 0,          // Run number: closing/restarting cancels old animations
  fast: false,     // true = skip the animation
  history: [],
  histPos: 0,
  inited: false,
  booting: false,
  bootPromise: null,
};

function termEsc(t) {
  return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function termUserName() {
  try {
    const u = currentUser();
    const n = (u && (u.username || u.name)) || clT('guest');
    return String(n).toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9äöüß._-]/g, '') || clT('guest');
  } catch (e) { return clT('guest'); }
}
function termPromptHtml() {
  return `<span class="t-prompt-user">${termEsc(termUserName())}@pinn</span><span class="t-dim">:</span><span class="t-prompt-path">~/changelog</span><span class="t-dim">$</span>`;
}
function termScreen() { return document.getElementById('changelogTermScreen'); }
function termScrollDown() { const s = termScreen(); if (s) s.scrollTop = s.scrollHeight; }
function termSleep(ms, runId) {
  if (changelogTerm.fast || ms <= 0) return Promise.resolve(runId === changelogTerm.run);
  return new Promise(res => setTimeout(() => res(runId === changelogTerm.run), ms));
}
function termLine(html, cls) {
  const div = document.createElement('div');
  div.className = 't-line' + (cls ? ' ' + cls : '');
  div.innerHTML = html == null ? '' : html;
  termScreen().appendChild(div);
  termScrollDown();
  return div;
}
async function termType(el, text, runId, speed) {
  for (let i = 0; i < text.length; i++) {
    if (runId !== changelogTerm.run) return false;
    if (changelogTerm.fast) { el.textContent += text.slice(i); break; }
    el.textContent += text[i];
    termScrollDown();
    await termSleep(speed || 28, runId);
  }
  return runId === changelogTerm.run;
}
// "Type" a command with prompt
async function termEcho(cmd, runId, animate) {
  const line = termLine(termPromptHtml() + ' <span class="t-white"></span>');
  const target = line.querySelector('.t-white');
  if (animate) return termType(target, cmd, runId, 38);
  target.textContent = cmd;
  return true;
}

function termEntryNodes(e) {
  const nodes = [];
  e = changelogEntry(e);
  const L = changelogText(e);
  const head = document.createElement('div');
  head.className = 't-ver';
  head.innerHTML = `<span class="t-ver-num${e.recap ? ' retro' : ''}">v${termEsc(e.v)}</span><span class="t-ver-rule"></span><span class="t-ver-date">${e.recap ? termEsc(clT('retro')) : termEsc(e.date)}</span>`;
  nodes.push(head);
  const title = document.createElement('div');
  title.className = 't-ver-title';
  title.textContent = '» ' + L.title;
  nodes.push(title);
  const sym = { new: '+', fix: '*', info: '~' };
  L.points.forEach(([type, text]) => {
    const it = document.createElement('div');
    it.className = 't-item';
    it.innerHTML = `<span class="t-sym ${sym[type] ? type : ''}">${sym[type] || '-'}</span><span>${termEsc(text)}</span>`;
    nodes.push(it);
  });
  return nodes;
}
async function termPrintEntries(entries, runId) {
  for (const e of entries) {
    for (const n of termEntryNodes(e)) {
      if (runId !== changelogTerm.run) return false;
      termScreen().appendChild(n);
      termScrollDown();
      if (!(await termSleep(45, runId))) return false;
    }
  }
  return true;
}
function termFindEntry(q) {
  const s = String(q || '').trim().replace(/^v/i, '');
  if (!s) return null;
  const toNum = x => { const m = String(x).match(/^(\d+)\.(\d+)/); return m ? [Number(m[1]), Number(m[2])] : null; };
  const n = toNum(s);
  if (!n) return null;
  return PINN_CHANGELOG.find(e => {
    const parts = e.v.split('–').map(x => toNum(x.trim())).filter(Boolean);
    if (!parts.length) return false;
    const lo = parts[0], hi = parts[parts.length - 1];
    const val = n[0] * 1000 + n[1];
    return val >= lo[0] * 1000 + lo[1] && val <= hi[0] * 1000 + hi[1];
  }) || null;
}

async function termBoot() {
  changelogTerm.booting = true;
  try { await termBootSequence(); } finally { changelogTerm.booting = false; }
}
async function termBootSequence() {
  const runId = ++changelogTerm.run;
  const skip = document.getElementById('changelogTermSkip');
  if (skip) skip.style.display = changelogTerm.fast ? 'none' : '';
  termScreen().innerHTML = '';

  const boot = [
    ['<span class="t-dim">pinn. BIOS v' + termEsc(APP_VERSION) + ' · (c) ' + termEsc(clT('family')) + '</span>', 90],
    ['<span class="t-dim">' + termEsc((clT('memTest') + ' ').padEnd(21, '.')) + ' </span><span class="t-ok">OK</span>', 110],
    ['<span class="t-dim">' + termEsc((clT('connect') + ' ').padEnd(21, '.')) + ' </span><span class="t-ok">OK</span>', 110],
    ['<span class="t-dim">pocketbase ........... </span><span class="t-ok">OK</span>', 110],
  ];
  for (const [html, ms] of boot) {
    termLine(html);
    if (!(await termSleep(ms, runId))) return;
  }
  // Progress bar
  const bar = termLine('');
  const total = 20;
  for (let i = 0; i <= total; i++) {
    if (runId !== changelogTerm.run) return;
    bar.innerHTML = `<span class="t-dim">${termEsc(clT('loading'))} </span><span class="t-bar">[${'█'.repeat(i)}${'░'.repeat(total - i)}]</span> <span class="t-amber">${Math.round(i / total * 100)}%</span>`;
    if (!(await termSleep(22, runId))) return;
  }
  termLine('<span class="t-ok">[ OK ]</span> <span class="t-dim">' + PINN_CHANGELOG.length + ' ' + termEsc(clT('found')) + '</span>');
  termLine('');
  if (!(await termSleep(150, runId))) return;
  if (!(await termEcho('cat CHANGELOG', runId, true))) return;
  if (!(await termSleep(180, runId))) return;
  termLine('');
  if (!(await termPrintEntries(PINN_CHANGELOG, runId))) return;
  termLine('');
  termLine(`<span class="t-dim">${termEsc(clT('legend'))} </span><span class="t-sym new">+</span><span class="t-dim"> ${termEsc(clT('new'))}  </span><span class="t-sym info">~</span><span class="t-dim"> ${termEsc(clT('changed'))}  </span><span class="t-sym fix">*</span><span class="t-dim"> ${termEsc(clT('fixed'))}</span>`);
  termLine(`<span class="t-dim">${termEsc(clT('retroNote'))}</span>`);
  termLine(`<span class="t-dim">${termEsc(clT('type'))} </span><span class="t-cyan">help</span><span class="t-dim"> ${termEsc(clT('forCommands'))}</span>`);
  termLine('');
  termBootDone();
}
function termBootDone() {
  changelogTerm.fast = true;
  const skip = document.getElementById('changelogTermSkip');
  if (skip) skip.style.display = 'none';
}


async function termRun(raw) {
  const cmdLine = String(raw || '').trim();
  // If the boot sequence is still running: finish it instantly, then run the command
  if (changelogTerm.booting && changelogTerm.bootPromise) {
    changelogTerm.fast = true;
    await changelogTerm.bootPromise;
  }
  termBootDone();
  const runId = ++changelogTerm.run;
  await termEcho(cmdLine, runId, false);
  if (!cmdLine) return;
  const [cmd, ...args] = cmdLine.split(/\s+/);
  const c = cmd.toLowerCase();
  const arg = args.join(' ');

  if (c === 'help' || c === '?') {
    termLine(`<span class="t-white t-bold">${termEsc(clT('commands'))}</span>`);
    clT('help').forEach(([k, d]) => termLine(`  <span class="t-cyan">${termEsc(k.padEnd(14, ' '))}</span><span class="t-dim">${termEsc(d)}</span>`));
  } else if (c === 'latest' || c === 'new') {
    await termPrintEntries([PINN_CHANGELOG[0]], runId);
  } else if (c === 'list' || c === 'ls') {
    PINN_CHANGELOG.forEach(e => termLine(`<span class="${changelogEntry(e).recap ? 't-dim' : 't-amber'}">v${termEsc(e.v).padEnd(12, ' ')}</span><span class="t-white">${termEsc(changelogText(e).title)}</span>`));
  } else if (c === 'log' || c === 'cat' || c === 'changelog') {
    await termPrintEntries(PINN_CHANGELOG, runId);
  } else if (c === 'v' || c === 'version' || c === 'show' || /^v?\d+\.\d+/.test(c)) {
    const q = /^v?\d+\.\d+/.test(c) ? c : arg;
    if (!q) { termLine(`<span class="t-dim">${termEsc(clT('installed'))}</span><span class="t-amber">v${termEsc(APP_VERSION)}</span>`); }
    else {
      const e = termFindEntry(q);
      if (e) await termPrintEntries([e], runId);
      else termLine(`<span class="t-red">${termEsc(clT('notFound').replace('{v}', q))}</span> <span class="t-dim">${termEsc(clT('type'))}</span> <span class="t-cyan">${termEsc(clT('chipList'))}</span>`);
    }
  } else if (c === 'clear' || c === 'cls') {
    termScreen().innerHTML = '';
    return;
  } else if (c === 'exit' || c === 'quit' || c === 'q' || c === 'logout') {
    termLine('<span class="t-dim">logout</span>');
    setTimeout(closeChangelogTerminal, 250);
    return;
  } else if (c === 'whoami') {
    termLine(`<span class="t-white">${termEsc(termUserName())}</span>`);
  } else if (c === 'date') {
    termLine(`<span class="t-white">${termEsc(new Date().toLocaleString(clT('locale'), { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</span>`);
  } else if (c === 'neofetch') {
    termLine([
      '       _                ',
      ' _ __ (_)_ __  _ __     ',
      "| '_ \\| | '_ \\| '_ \\    ",
      '| |_) | | | | | | | |_  ',
      '| .__/|_|_| |_|_| |_(_) ',
      '|_|                     ',
    ].map(termEsc).join('\n'), 't-ascii t-ok');
    const online = navigator.onLine ? '<span class="t-ok">online</span>' : '<span class="t-amber">offline</span>';
    const info = [
      ['os', 'pinn. v' + APP_VERSION],
      ['host', location.host || clT('local')],
      ['backend', 'PocketBase @ NAS'],
      ['user', termUserName()],
      [clT('versions'), String(PINN_CHANGELOG.length) + ' ' + clT('entries')],
      [clT('resolution'), `${window.innerWidth}×${window.innerHeight}`],
    ];
    info.forEach(([k, v]) => termLine(`<span class="t-cyan t-bold">${termEsc(k.padEnd(10, ' '))}</span><span class="t-white">${termEsc(v)}</span>`));
    termLine(`<span class="t-cyan t-bold">${termEsc(clT('network').padEnd(10, ' '))}</span>${online}`);
  } else if (c === 'sudo') {
    termLine(`<span class="t-red">${termEsc(clT('niceTry'))}</span> <span class="t-dim">${termEsc(clT('reported'))}</span>`);
  } else if (c === 'echo') {
    termLine(`<span class="t-white">${termEsc(arg)}</span>`);
  } else if (c === 'hi' || c === 'hello') {
    termLine(`<span class="t-white">${termEsc(clT('hello'))} ${termEsc(termUserName())} 👋</span>`);
  } else if (c === 'rm') {
    termLine(`<span class="t-red">${termEsc(clT('denied'))}</span> <span class="t-dim">${termEsc(clT('history'))}</span>`);
  } else {
    termLine(`<span class="t-red">${termEsc(clT('unknown'))}${termEsc(cmd)}</span> <span class="t-dim">${termEsc(clT('typeDash'))}</span> <span class="t-cyan">help</span>`);
  }
  termLine('');
}

function initChangelogTerminal() {
  if (changelogTerm.inited) return;
  changelogTerm.inited = true;
  const input = document.getElementById('changelogTermInput');
  const screen = termScreen();
  document.getElementById('changelogTermClose').addEventListener('click', closeChangelogTerminal);
  document.getElementById('changelogTermDot').addEventListener('click', closeChangelogTerminal);
  // Tapping the screen skips the boot animation
  screen.addEventListener('click', () => { if (!changelogTerm.fast) changelogTerm.fast = true; });
  document.getElementById('changelogTermChips').addEventListener('click', (ev) => {
    const b = ev.target.closest('.term-chip');
    if (!b) return;
    termRun(b.dataset.cmd);
  });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      const val = input.value;
      input.value = '';
      if (val.trim()) { changelogTerm.history.push(val.trim()); }
      changelogTerm.histPos = changelogTerm.history.length;
      termRun(val);
    } else if (ev.key === 'ArrowUp') {
      if (!changelogTerm.history.length) return;
      ev.preventDefault();
      changelogTerm.histPos = Math.max(0, changelogTerm.histPos - 1);
      input.value = changelogTerm.history[changelogTerm.histPos] || '';
    } else if (ev.key === 'ArrowDown') {
      if (!changelogTerm.history.length) return;
      ev.preventDefault();
      changelogTerm.histPos = Math.min(changelogTerm.history.length, changelogTerm.histPos + 1);
      input.value = changelogTerm.history[changelogTerm.histPos] || '';
    }
  });
  // Keep the end of the log visible when the keyboard opens/closes
  input.addEventListener('focus', () => [100, 350, 700].forEach(ms => setTimeout(termScrollDown, ms)));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => {
    if (!document.getElementById('changelogTerminal').classList.contains('hidden')) termScrollDown();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !document.getElementById('changelogTerminal').classList.contains('hidden')) closeChangelogTerminal();
  });
}

function openChangelogTerminal() {
  initChangelogTerminal();
  changelogApplyLang();
  const overlay = document.getElementById('changelogTerminal');
  document.getElementById('changelogTermPrompt').innerHTML = `<span class="t-prompt-user">${termEsc(termUserName())}@pinn</span><span class="t-dim">$</span>`;
  document.getElementById('changelogTermTitle').textContent = `${termUserName()}@pinn: ~/changelog`;
  overlay.classList.remove('hidden', 'term-off');
  void overlay.offsetWidth; // Restart the animation
  overlay.classList.add('term-on');
  changelogTerm.histPos = changelogTerm.history.length;
  // Small delay so the boot sequence starts after the switch-on effect
  changelogTerm.fast = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const delay = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380;
  changelogTerm.booting = true;
  // English texts are loaded first (only once, at most until the switch-on effect is over)
  changelogTerm.bootPromise = Promise.all([changelogLoadEnglish(), new Promise(res => setTimeout(res, delay))]).then(() => termBoot()).catch(() => {});
}
function closeChangelogTerminal() {
  const overlay = document.getElementById('changelogTerminal');
  if (!overlay || overlay.classList.contains('hidden')) return;
  changelogTerm.run++; // Stop running animations
  const input = document.getElementById('changelogTermInput');
  if (input) { input.value = ''; input.blur(); }
  overlay.classList.remove('term-on');
  overlay.classList.add('term-off');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => {
    overlay.classList.add('hidden');
    overlay.classList.remove('term-off');
    termScreen().innerHTML = '';
  }, reduce ? 0 : 320);
}

document.getElementById('openChangelogBtn').addEventListener('click', openChangelogTerminal);
(function () {
  const sideBtn = document.getElementById('sidebarVersionBtn');
  if (!sideBtn) return;
  sideBtn.addEventListener('click', openChangelogTerminal);
  sideBtn.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openChangelogTerminal(); } });
})();

// Marks this file as loaded – the start check in index.html reports missing app files
(window.PINN_PARTS = window.PINN_PARTS || []).push('versionlog');
